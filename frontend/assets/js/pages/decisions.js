import { getActiveUser, isLiveSession } from '../data-service.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, riskBadge, statusBadge, provenanceBadge, formatDateTime } from '../../../components/badges.js';
import { renderBarChart } from '../charts.js';
import { initShipmentMap, clearMapOverlays, addMapMarker, addMapPolyline, fitMapBounds } from '../map.js';
import { openModal, closeModal } from '../../../components/modals.js';
import { showAlert, getQueryParam } from '../ui.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'decisions.html',
  title: 'Decision Intelligence & Loss Optimizer',
  subtitle: 'Monitoring -> Data Quality -> Spoilage AI -> Economic Optimization -> Buyer Discovery -> Outcome Tracking.'
});

const alertEl = document.getElementById('dec-alert');
const selectEl = document.getElementById('dec-ship-select');
const autoToggle = document.getElementById('dec-auto-toggle');
const map = initShipmentMap('dec-map', [13.25, 74.78], 9);

let dashState = null;
let analysisState = null;
let autoTimer = null;

async function loadDashboardAndSelect() {
  const res = await apiRequest('/api/decisions/dashboard');
  dashState = res.data;
  renderKpis(dashState.kpis);

  const list = dashState.shipmentDecisions || [];
  const prevVal = selectEl.value;
  selectEl.innerHTML = list
    .map(
      (s) =>
        `<option value="${escapeHtml(s.shipmentCode)}">${escapeHtml(s.shipmentCode)} — ${escapeHtml(s.commodityName)} (${s.quantity} ${escapeHtml(s.unit)}) · ${escapeHtml(s.riskLevel)}</option>`
    )
    .join('');

  const qCode = getQueryParam('code');
  if (qCode && list.some((s) => s.shipmentCode === qCode)) selectEl.value = qCode;
  else if (prevVal && list.some((s) => s.shipmentCode === prevVal)) selectEl.value = prevVal;
  else if (list.some((s) => s.shipmentCode === 'CS-1001')) selectEl.value = 'CS-1001';

  renderOutcomesTable(dashState.recentDecisions || [], dashState.outcomeEvaluation);
}

async function analyzeSelected(refresh = false) {
  const code = selectEl.value || 'CS-1001';
  const res = await apiRequest(`/api/decisions/shipment/${encodeURIComponent(code)}${refresh ? '?refresh=true' : ''}`);
  analysisState = res.data;

  renderTopAndForecast(analysisState);
  renderDataQuality(analysisState);
  renderEconomics(analysisState.economicComparison);
  renderActionsMatrix(analysisState);
  renderNearbyBuyers(analysisState);
  renderRescueMap(analysisState, dashState?.nearbyBuyers || []);
}

async function refreshAll(refreshAi = false) {
  try {
    const [, simRes] = await Promise.all([
      loadDashboardAndSelect(),
      apiRequest('/api/demo/status').catch(() => null)
    ]);
    await analyzeSelected(refreshAi);
    const tickerEl = document.getElementById('dec-sim-ticker');
    if (tickerEl && simRes?.data) {
      const st = simRes.data;
      tickerEl.textContent = st.running && !st.paused
        ? `Natural Live Sim Active · Tick #${st.tickCount}`
        : `Sim Paused · Tick #${st.tickCount}`;
    }
  } catch (err) {
    showAlert(alertEl, `Unable to load Decision Intelligence API (${err.message}).`, 'warn');
  }
}

function renderKpis(k) {
  document.getElementById('dec-kpis').innerHTML = `
    <article class="cs-card cs-kpi-card accent-teal"><span class="cs-kpi-label">Active Shipments</span><div class="cs-kpi-value">${k.totalActiveShipments}</div><span class="cs-kpi-foot">${k.shipmentsAtRisk} at risk · ${k.criticalAlerts} critical alerts</span></article>
    <article class="cs-card cs-kpi-card accent-red"><span class="cs-kpi-label">Est. Unmitigated Loss</span><div class="cs-kpi-value" style="color:var(--cs-critical-red);">₹${k.estimatedFoodLossInr.toLocaleString()}</div><span class="cs-kpi-foot">~${k.estimatedFoodLossKg} kg degraded quality</span></article>
    <article class="cs-card cs-kpi-card accent-green"><span class="cs-kpi-label">Est. Optimal Net Recovery</span><div class="cs-kpi-value" style="color:var(--cs-freshness-green);">₹${k.estimatedRecoveryValueInr.toLocaleString()}</div><span class="cs-badge cs-badge-teal">ADVISORY ESTIMATE</span></article>
    <article class="cs-card cs-kpi-card accent-amber"><span class="cs-kpi-label">IoT &amp; Data Health</span><div class="cs-kpi-value">${k.avgRemainingShelfLifeHours}h</div><span class="cs-kpi-foot">Avg shelf life · ${k.liveIotOnline} online / ${k.liveIotOffline} offline · ${k.poorDataQualityCount} poor DQ</span></article>
  `;
}

function renderTopAndForecast(a) {
  const s = a.shipment;
  const p = a.prediction;
  const top = a.topRecommendation;

  document.getElementById('dec-top-card').innerHTML = `
    <div class="cs-card-header">
      <h2 class="cs-card-title">Optimal Decision — ${escapeHtml(s.shipmentCode)} (${escapeHtml(s.commodityName)})</h2>
      ${riskBadge(p.spoilageRisk)}
    </div>
    ${
      a.foodSafetyHold
        ? `<div class="cs-alert cs-alert-error" style="margin-bottom:0.75rem;font-size:0.78rem;">
            <strong>FOOD SAFETY HOLD ACTIVE:</strong> Severe thermal exposure detected. Do NOT sell cargo for human consumption until a qualified inspector verifies safety.
          </div>`
        : ''
    }
    <div class="cs-card-elevated" style="margin-bottom:0.75rem;border-color:rgba(32,214,176,0.35);">
      <div class="cs-row" style="justify-content:space-between;">
        <strong style="font-size:0.95rem;color:var(--cs-primary-green);">${escapeHtml(top.title)}</strong>
        <span class="cs-badge cs-badge-ok">Confidence ${top.confidenceScore}%</span>
      </div>
      <p style="margin:0.4rem 0;font-size:0.8rem;color:var(--cs-text-secondary);">${escapeHtml(top.reason)}</p>
      <div class="cs-row" style="justify-content:space-between;font-size:0.78rem;margin-top:0.45rem;">
        <span>Est. Net Recovery: <strong style="color:var(--cs-freshness-green);">₹${top.expectedFinancialRecoveryInr.toLocaleString()}</strong></span>
        <span>Loss Avoided: <strong>₹${top.estimatedLossAvoidedInr.toLocaleString()}</strong></span>
        <span>Op. Cost: <strong>₹${top.additionalOperationalCostInr.toLocaleString()}</strong></span>
      </div>
    </div>
    <div class="cs-meta-row"><span>AI Remaining Shelf Life</span><strong>${p.remainingShelfLifeHours}h (${p.uncertaintyHours?.lower}–${p.uncertaintyHours?.upper}h)</strong></div>
    <div class="cs-meta-row"><span>Spoilage Probability / Trend</span><strong>${p.spoilageProbabilityPct ?? '—'}% · ${escapeHtml(p.freshnessTrend || 'STABLE')}</strong></div>
    <div class="cs-meta-row"><span>Delay / Route</span><span>${s.delayMinutes || 0} min delay · ${escapeHtml(s.origin.name)} &rarr; ${escapeHtml(s.destination.name)}</span></div>
    <div style="margin-top:0.65rem;font-size:0.73rem;color:var(--cs-warning-amber);">${escapeHtml(a.foodSafetyDisclaimer)}</div>
  `;
}

function renderDataQuality(a) {
  const dq = a.dataQuality;
  const gradeColor = dq.grade === 'HIGH' ? 'var(--cs-freshness-green)' : dq.grade === 'DEGRADED' ? 'var(--cs-warning-amber)' : 'var(--cs-critical-red)';
  document.getElementById('dec-dq-card').innerHTML = `
    <div class="cs-card-header">
      <h2 class="cs-card-title">Data Quality &amp; Sensor Reliability</h2>
      <span class="cs-badge" style="color:${gradeColor};border-color:${gradeColor};">${escapeHtml(dq.grade)} (${dq.score}/100)</span>
    </div>
    <div class="cs-meta-row"><span>Data Freshness</span><strong>${escapeHtml(dq.dataFreshness)}</strong></div>
    <div class="cs-meta-row"><span>IoT Device Status</span><span>${escapeHtml(dq.deviceId || 'None')} (${escapeHtml(dq.deviceStatus)})</span></div>
    <div class="cs-meta-row"><span>GPS Fix Status</span><span>${dq.gpsDisconnected ? 'DISCONNECTED / STALE' : 'CONNECTED'}</span></div>
    <div class="cs-meta-row"><span>Telemetry Mode</span><span>${provenanceBadge(a.prediction.dataSource)}</span></div>
    <div style="margin-top:0.75rem;">
      <div style="font-size:0.76rem;font-weight:700;margin-bottom:0.35rem;">Detected Telemetry Issues:</div>
      ${
        dq.issues?.length
          ? `<ul style="margin:0;padding-left:1.15rem;font-size:0.77rem;color:var(--cs-warning-amber);">${dq.issues.map((i) => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`
          : '<div style="font-size:0.77rem;color:var(--cs-freshness-green);">No sensor spikes, communication gaps, stale readings, or GPS dropouts detected.</div>'
      }
    </div>
  `;
}

function renderEconomics(econ) {
  document.getElementById('dec-econ-table').innerHTML = `
    <table class="cs-table" style="font-size:0.77rem;">
      <thead>
        <tr>
          <th>Option</th>
          <th>Revenue</th>
          <th>Transp.</th>
          <th>Storage</th>
          <th>Spoilage Loss</th>
          <th>Net Recovery</th>
          <th>Time</th>
        </tr>
      </thead>
      <tbody>
        ${econ.options
          .map(
            (o) => `
          <tr style="${o.actionCode === econ.bestEconomicAction ? 'background:rgba(32,214,176,0.08);' : ''}">
            <td>
              <strong>${o.optionKey}. ${escapeHtml(o.label)}</strong>
              <div style="font-size:0.7rem;color:var(--cs-text-muted);">${escapeHtml(o.formulaNote)}</div>
            </td>
            <td>₹${o.expectedSellingRevenueInr.toLocaleString()}</td>
            <td>₹${o.transportCostInr.toLocaleString()}</td>
            <td>₹${o.storageCostInr.toLocaleString()}</td>
            <td style="color:var(--cs-critical-red);">₹${o.estimatedSpoilageLossInr.toLocaleString()}</td>
            <td><strong style="color:var(--cs-freshness-green);">₹${o.expectedNetRecoveryInr.toLocaleString()}</strong></td>
            <td>${o.timeRequiredHours}h</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;

  renderBarChart(document.getElementById('dec-econ-chart'), {
    labels: econ.options.map((o) => `${o.optionKey}: ${o.actionCode.replace(/_/g, ' ')}`),
    data: econ.options.map((o) => o.expectedNetRecoveryInr),
    colors: econ.options.map((o) => (o.actionCode === econ.bestEconomicAction ? '#20D6B0' : '#FFB547'))
  });
}

function renderActionsMatrix(a) {
  document.getElementById('dec-actions-grid').innerHTML = a.recommendations
    .map(
      (r) => `
    <div class="cs-card-elevated" style="${r.rank === 1 ? 'border-color:rgba(32,214,176,0.45);' : ''}">
      <div class="cs-row" style="justify-content:space-between;">
        <div class="cs-row">
          <span class="cs-code-pill">#${r.rank}</span>
          <strong>${escapeHtml(r.title)}</strong>
          ${riskBadge(r.riskLevel)}
          ${!r.foodSafetyAllowed ? '<span class="cs-badge cs-badge-err">FOOD SAFETY BLOCKED</span>' : ''}
        </div>
        <span class="cs-badge cs-badge-muted">Conf: ${r.confidenceScore}% · ${escapeHtml(r.dataFreshness)}</span>
      </div>
      <div style="font-size:0.78rem;color:var(--cs-text-secondary);margin-top:0.3rem;">${escapeHtml(r.reason)}</div>
      <div class="cs-row" style="justify-content:space-between;margin-top:0.5rem;">
        <span style="font-size:0.78rem;">
          Recovery: <strong style="color:var(--cs-freshness-green);">₹${r.expectedFinancialRecoveryInr.toLocaleString()}</strong> ·
          Loss Avoided: <strong>₹${r.estimatedLossAvoidedInr.toLocaleString()}</strong> ·
          Cost: <strong>₹${r.additionalOperationalCostInr.toLocaleString()}</strong> ·
          Time: <strong>${r.timeRequiredHours}h</strong>
        </span>
        <div class="cs-row" style="gap:0.4rem;">
          <button
            class="cs-btn cs-btn-sm approve-dec-btn"
            data-code="${escapeHtml(r.actionCode)}"
            data-target="${escapeHtml(r.targetName)}"
            ${!r.foodSafetyAllowed ? 'disabled' : ''}
            type="button"
          >
            Approve
          </button>
          <button class="cs-btn cs-btn-ghost cs-btn-sm reject-dec-btn" data-code="${escapeHtml(r.actionCode)}" type="button">Reject</button>
        </div>
      </div>
    </div>`
    )
    .join('');

  document.querySelectorAll('.approve-dec-btn, .reject-dec-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!isLiveSession()) {
        showAlert(alertEl, 'Please sign in (farmer@coldsight.demo or admin@coldsight.demo) on Login page to approve or reject decisions.', 'warn');
        return;
      }
      const isReject = btn.classList.contains('reject-dec-btn');
      try {
        await apiRequest(`/api/decisions/shipment/${a.shipment._id}/approve`, {
          method: 'POST',
          body: JSON.stringify({
            actionCode: btn.dataset.code,
            decisionStatus: isReject ? 'REJECTED' : 'APPROVED',
            targetName: btn.dataset.target || ''
          })
        });
        showAlert(alertEl, `Decision ${btn.dataset.code} ${isReject ? 'rejected' : 'approved'} and logged to Outcome Tracker & Crypto Ledger.`, isReject ? 'warn' : 'ok');
        refreshAll();
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  });
}

function renderNearbyBuyers(a) {
  const buyers = a.nearbyBuyers || [];
  document.getElementById('dec-buyers-table').innerHTML = buyers.length
    ? `<table class="cs-table" style="font-size:0.75rem;">
        <thead><tr><th>Buyer (Demo)</th><th>City / Dist</th><th>Cap.</th><th>Price</th><th>Transp.</th><th>Est. Net</th></tr></thead>
        <tbody>
          ${buyers
            .map(
              (b) => `
            <tr>
              <td><strong>${escapeHtml(b.buyerName)}</strong><div style="font-size:0.68rem;color:var(--cs-text-muted);">${escapeHtml(b.category)}</div></td>
              <td>${escapeHtml(b.city)} (${b.distanceKm} km)</td>
              <td>${b.availableCapacityKg} kg</td>
              <td>₹${b.illustrativePricePerUnit}/${escapeHtml(a.shipment.unit)}</td>
              <td>₹${(b.transportCostInr || 0).toLocaleString()}</td>
              <td><strong style="color:var(--cs-freshness-green);">₹${(b.netRecoveryInr || b.potentialRecoveryValue).toLocaleString()}</strong></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : `<div class="cs-empty">No feasible nearby buyers matching capacity & quality window (${a.rejectedBuyers?.length || 0} buyers excluded by capacity/window rules).</div>`;
}

function renderRescueMap(a, allBuyers) {
  if (!map || !a?.shipment) return;
  clearMapOverlays(map);

  const s = a.shipment;
  const bounds = [[s.origin.lat, s.origin.lng], [s.destination.lat, s.destination.lng]];
  addMapPolyline(map, [[s.origin.lat, s.origin.lng], [s.destination.lat, s.destination.lng]], {
    color: ['HIGH', 'CRITICAL'].includes(a.prediction.spoilageRisk) ? '#FF626B' : '#20D6B0',
    width: 3,
    dashed: true
  });
  addMapMarker(map, s.origin.lat, s.origin.lng, { color: '#65D99A', radius: 6, popupHtml: `<b>Origin:</b> ${escapeHtml(s.origin.name)}` });
  addMapMarker(map, s.destination.lat, s.destination.lng, { color: '#FFB547', radius: 7, popupHtml: `<b>Dest:</b> ${escapeHtml(s.destination.name)}` });

  const buyers = a.nearbyBuyers?.length ? a.nearbyBuyers : allBuyers.slice(0, 6);
  for (const b of buyers) {
    addMapMarker(map, b.latitude, b.longitude, {
      color: '#20D6B0',
      radius: 6,
      popupHtml: `<b>[FICTIONAL DEMO] ${escapeHtml(b.buyerName)}</b><br/>${escapeHtml(b.city)} · ₹${b.illustrativePricePerUnit || b.illustrativePricePerKg}/kg`
    });
    bounds.push([b.latitude, b.longitude]);
  }
  fitMapBounds(map, bounds, 30);
}

function renderOutcomesTable(outcomes, summary) {
  const goodCount = outcomes.filter((o) => String(o.actualActionTaken || '').startsWith('GOOD RESULT')).length;
  const badCount = outcomes.filter((o) => String(o.actualActionTaken || '').startsWith('BAD EXAMPLE')).length;
  const breakdownLabel = goodCount || badCount ? ` (${goodCount} Good · ${badCount} Bad Examples)` : '';

  document.getElementById('dec-outcome-summary-badge').textContent =
    `${summary?.trackedCount || 0} Tracked${breakdownLabel} · Est Avoided ₹${(summary?.totalEstimatedLossAvoidedInr || 0).toLocaleString()} vs Actual ₹${(summary?.totalActualLossAvoidedInr || 0).toLocaleString()}`;

  document.getElementById('dec-outcomes-table').innerHTML = outcomes.length
    ? `<table class="cs-table" style="font-size:0.77rem;">
        <thead><tr><th>Shipment</th><th>Outcome Type &amp; Action</th><th>Status</th><th>Est. Recovery</th><th>Reported Actual Recovery</th><th>Action</th></tr></thead>
        <tbody>
          ${outcomes
            .map((o) => {
              const actualStr = String(o.actualActionTaken || '');
              const isBad = actualStr.startsWith('BAD EXAMPLE') || Boolean(o.foodSafetyFlagged);
              const isGood = actualStr.startsWith('GOOD RESULT');
              const outcomeTag = isBad
                ? '<span class="cs-badge cs-badge-danger" style="font-size:0.64rem;">LOSS EXAMPLE</span>'
                : isGood
                  ? '<span class="cs-badge cs-badge-ok" style="font-size:0.64rem;">GOOD OUTCOME</span>'
                  : '';
              return `
            <tr>
              <td><span class="cs-code-pill">${escapeHtml(o.shipmentCode)}</span> ${escapeHtml(o.commodityName)}</td>
              <td>
                <div class="cs-row" style="gap:0.35rem;flex-wrap:wrap;">${outcomeTag} <span>${escapeHtml(o.recommendedAction)} &rarr; <strong>${escapeHtml(o.userApprovedAction || 'REJECTED')}</strong></span></div>
                ${actualStr ? `<div style="font-size:0.71rem;color:var(--cs-text-secondary);margin-top:0.2rem;">${escapeHtml(actualStr)}</div>` : ''}
              </td>
              <td>${statusBadge(o.decisionStatus)}</td>
              <td>₹${(o.estimatedRecoveryInr || 0).toLocaleString()}</td>
              <td>${o.actualNetRecoveryInr !== null && o.actualNetRecoveryInr !== undefined ? `<strong>₹${o.actualNetRecoveryInr.toLocaleString()}</strong> (${o.quantityRecovered} recovered, ${o.quantityDiscarded} discarded)` : 'Pending execution'}</td>
              <td>
                ${
                  o.decisionStatus !== 'OUTCOME_LOGGED' && o.decisionStatus !== 'REJECTED'
                    ? `<button class="cs-btn cs-btn-secondary cs-btn-sm log-outcome-btn" data-id="${o._id}" data-qty="${o.quantityOriginal}" type="button">Record Outcome</button>`
                    : '—'
                }
              </td>
            </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
    : '<div class="cs-empty">No approved/rejected decisions logged yet. Approve a decision above to begin tracking real outcomes.</div>';

  document.querySelectorAll('.log-outcome-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!isLiveSession()) {
        showAlert(alertEl, 'Please sign in first to record execution outcomes.', 'warn');
        return;
      }
      openModal(
        'Record Execution Outcome (Estimated vs Reported Actuals)',
        `<form id="outcome-form">
          <div class="cs-grid-2">
            <div class="cs-form-group"><label class="cs-label">Actual Action Taken</label><input class="cs-input" id="out-action" value="Executed rescue / storage diversion" required /></div>
            <div class="cs-form-group"><label class="cs-label">Qty Recovered (kg/L)</label><input class="cs-input" id="out-rec" type="number" step="0.1" min="0" value="${Math.round(Number(btn.dataset.qty) * 0.92)}" required /></div>
            <div class="cs-form-group"><label class="cs-label">Qty Discarded (kg/L)</label><input class="cs-input" id="out-disc" type="number" step="0.1" min="0" value="${Math.round(Number(btn.dataset.qty) * 0.08)}" required /></div>
            <div class="cs-form-group"><label class="cs-label">Actual Selling Price (₹/unit)</label><input class="cs-input" id="out-price" type="number" step="0.5" min="0" value="24" required /></div>
            <div class="cs-form-group"><label class="cs-label">Actual Operational Cost (₹)</label><input class="cs-input" id="out-cost" type="number" step="10" min="0" value="1850" required /></div>
            <div class="cs-form-group"><label class="cs-label">Inspection / QA Notes</label><input class="cs-input" id="out-notes" value="Post-action lot weighed and settled." /></div>
          </div>
          <div class="cs-row" style="justify-content:flex-end;margin-top:0.5rem;">
            <button class="cs-btn" type="submit">Save Reported Outcome</button>
          </div>
        </form>`,
        () => {
          document.getElementById('outcome-form').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            try {
              await apiRequest(`/api/decisions/outcomes/${btn.dataset.id}/record`, {
                method: 'POST',
                body: JSON.stringify({
                  actualActionTaken: document.getElementById('out-action').value.trim(),
                  quantityRecovered: Number(document.getElementById('out-rec').value),
                  quantityDiscarded: Number(document.getElementById('out-disc').value),
                  actualSellingPricePerUnit: Number(document.getElementById('out-price').value),
                  actualOperationalExpensesInr: Number(document.getElementById('out-cost').value),
                  notes: document.getElementById('out-notes').value.trim()
                })
              });
              closeModal();
              showAlert(alertEl, 'Execution outcome saved & audited against predicted estimate.', 'ok');
              refreshAll();
            } catch (err) {
              showAlert(alertEl, err.message, 'error');
            }
          });
        }
      );
    });
  });
}

document.getElementById('dec-reset-btn').addEventListener('click', async () => {
  await apiRequest('/api/demo/reset', { method: 'POST' });
  showAlert(alertEl, 'Demo dataset reset to natural baseline (5 good results + 2 risk examples).', 'ok');
  await refreshAll();
});

selectEl.addEventListener('change', () => analyzeSelected(false));
document.getElementById('dec-refresh-btn').addEventListener('click', () => refreshAll(true));

function syncAutoPolling() {
  if (autoTimer) {
    clearInterval(autoTimer);
    autoTimer = null;
  }
  if (autoToggle.checked) {
    autoTimer = setInterval(() => refreshAll(false), 10000);
  }
}
autoToggle.addEventListener('change', syncAutoPolling);

await refreshAll(false);
syncAutoPolling();
