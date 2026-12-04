import { getActiveUser, isLiveSession } from '../data-service.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { renderDemoControlBar } from '../../../components/demo-bar.js';
import { escapeHtml, riskBadge, statusBadge, provenanceBadge } from '../../../components/badges.js';
import { renderLineChart, renderBarChart, renderDoughnutChart } from '../charts.js';
import { initShipmentMap, clearMapOverlays, addMapMarker, addMapPolyline, fitMapBounds } from '../map.js';
import { showAlert } from '../ui.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'demo.html',
  title: 'Live Demo & Freshness Rescue Engine',
  subtitle: 'End-to-end Coastal Karnataka simulation: Monitor → Predict → Detect → Discover Buyers → Approve → Redirect.'
});

const alertEl = document.getElementById('demo-alert');
let map = initShipmentMap('demo-market-map', [13.12, 74.88], 9);
let selectedRescueShipmentId = null;
let cachedData = null;

async function refreshAll() {
  try {
    const res = await apiRequest('/api/demo/dashboard');
    cachedData = res.data;
    renderMetrics(cachedData.metrics);
    renderScenarios(cachedData.shipments);
    renderMarketPrices(cachedData.marketPrices);
    renderCharts(cachedData.charts);
    renderMap();

    if (!selectedRescueShipmentId) {
      const target =
        cachedData.shipments.find((s) => s.shipmentCode === 'CS-1003') ||
        cachedData.shipments.find((s) => s.rescueEligible) ||
        cachedData.shipments[0];
      selectedRescueShipmentId = target?._id;
    }
    if (selectedRescueShipmentId) {
      await loadRescuePanel(selectedRescueShipmentId);
    }
  } catch (err) {
    showAlert(alertEl, `Unable to load live demo API (${err.message}). Ensure backend is running.`, 'warn');
  }
}

function renderMetrics(m) {
  document.getElementById('demo-kpis').innerHTML = `
    <article class="cs-card cs-kpi-card accent-teal"><span class="cs-kpi-label">Total Active Shipments</span><div class="cs-kpi-value">${m.totalActiveShipments}</div><span class="cs-badge cs-badge-sim">DEMO DATA</span></article>
    <article class="cs-card cs-kpi-card accent-red"><span class="cs-kpi-label">Shipments at Risk</span><div class="cs-kpi-value" style="color:var(--cs-critical-red);">${m.shipmentsAtRisk}</div><span class="cs-kpi-foot">HIGH / CRITICAL</span></article>
    <article class="cs-card cs-kpi-card accent-red"><span class="cs-kpi-label">Critical Temp Events</span><div class="cs-kpi-value">${m.criticalTempEvents}</div><span class="cs-kpi-foot">Logged excursions</span></article>
    <article class="cs-card cs-kpi-card accent-green"><span class="cs-kpi-label">Simulated IoT Devices</span><div class="cs-kpi-value">${m.activeSimulatedIotDevices}</div><span class="cs-badge cs-badge-sim">SIMULATED SENSOR</span></article>
    <article class="cs-card cs-kpi-card accent-amber"><span class="cs-kpi-label">Rescue Recommendations</span><div class="cs-kpi-value">${m.freshnessRescueRecommendations}</div><span class="cs-kpi-foot">Compatible markets</span></article>
    <article class="cs-card cs-kpi-card accent-green"><span class="cs-kpi-label">Potential Recovery Value</span><div class="cs-kpi-value">₹${m.potentialRecoveryValueInr.toLocaleString()}</div><span class="cs-badge cs-badge-teal">ILLUSTRATIVE</span></article>
    <article class="cs-card cs-kpi-card"><span class="cs-kpi-label">Total Quantity Monitored</span><div class="cs-kpi-value">${m.totalQuantityMonitored.toLocaleString()}</div><span class="cs-kpi-foot">kg / litres</span></article>
    <article class="cs-card cs-kpi-card accent-green"><span class="cs-kpi-label">Est. Food Loss Avoided</span><div class="cs-kpi-value">${m.estimatedFoodLossAvoidedKg} kg</div><span class="cs-badge cs-badge-sim">SIMULATED</span></article>
  `;
}

function renderScenarios(shipments) {
  document.getElementById('demo-scenarios-grid').innerHTML = shipments
    .map(
      (s) => `
    <article class="cs-card" style="display:flex;flex-direction:column;gap:0.55rem;">
      <div class="cs-row" style="justify-content:space-between;">
        <span class="cs-code-pill">${escapeHtml(s.shipmentCode)}</span>
        ${riskBadge(s.currentRiskLevel)}
      </div>
      <div>
        <div style="font-weight:700;font-size:0.95rem;">${escapeHtml(s.commodityName)} · ${s.quantity} ${escapeHtml(s.unit)}</div>
        <div style="font-size:0.75rem;color:var(--cs-text-secondary);margin-top:0.2rem;min-height:2.1rem;">
          ${escapeHtml(s.origin.name)} &rarr; ${escapeHtml(s.destination.name)}
        </div>
      </div>
      <div class="cs-row">
        ${statusBadge(s.status)}
        ${provenanceBadge(s.monitoringMode === 'sensorless' ? 'EXTERNAL_ESTIMATE' : 'IOT_SIMULATED')}
      </div>
      <div class="cs-meta-row" style="padding:0.35rem 0;">
        <span>Setpoint Target</span>
        <strong>${s.storageConfig?.targetTempC ?? '—'}°C</strong>
      </div>
      <div class="cs-meta-row" style="padding:0.35rem 0;">
        <span>Est. Quality Life</span>
        <strong>${s.latestRemainingShelfLifeHours ?? '—'} h</strong>
      </div>
      <div class="cs-row" style="justify-content:space-between;margin-top:auto;padding-top:0.25rem;">
        <button class="cs-btn cs-btn-secondary cs-btn-sm eval-rescue-btn" data-id="${s._id}" type="button">Rescue / Inspect</button>
        <button class="cs-btn cs-btn-ghost cs-btn-sm toggle-mode-btn" data-id="${s._id}" data-next="${s.monitoringMode === 'iot' ? 'sensorless' : 'iot'}" type="button">
          Switch to ${s.monitoringMode === 'iot' ? 'Sensorless' : 'IoT'}
        </button>
      </div>
    </article>`
    )
    .join('');

  document.querySelectorAll('.eval-rescue-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRescueShipmentId = btn.dataset.id;
      loadRescuePanel(selectedRescueShipmentId);
    });
  });

  document.querySelectorAll('.toggle-mode-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await apiRequest(`/api/demo/shipments/${btn.dataset.id}/mode`, {
        method: 'POST',
        body: JSON.stringify({ monitoringMode: btn.dataset.next })
      });
      showAlert(alertEl, `Switched monitoring mode to ${btn.dataset.next.toUpperCase()}.`, 'ok');
      refreshAll();
    });
  });
}

async function loadRescuePanel(shipmentId) {
  const res = await apiRequest(`/api/demo/rescue/${shipmentId}`);
  const d = res.data;
  const s = d.shipment;

  document.getElementById('rescue-panel').innerHTML = `
    <div class="cs-card-header">
      <h2 class="cs-card-title">Freshness Rescue — ${escapeHtml(s.shipmentCode)} (${escapeHtml(s.commodityName)})</h2>
      <span class="cs-badge cs-badge-sim">SIMULATED TRANSACTION</span>
    </div>
    <p style="margin:0 0 0.7rem;font-size:0.78rem;color:var(--cs-text-secondary);">${escapeHtml(d.disclaimer)}</p>
    ${
      d.offers.length
        ? `<div class="cs-stack" style="gap:0.6rem;">
            ${d.offers
              .map(
                (o) => `
              <div class="cs-card-elevated">
                <div class="cs-row" style="justify-content:space-between;">
                  <strong>${escapeHtml(o.buyerName)}</strong>
                  ${statusBadge(o.status)}
                </div>
                <div style="font-size:0.76rem;color:var(--cs-text-secondary);margin-top:0.25rem;">
                  Distance: ${o.distanceKm} km · ETA: ${o.estimatedArrivalHours}h (Window: ${o.remainingQualityWindowHours}h) · Quality Loss: ${o.expectedQualityLossPct}%
                </div>
                <div class="cs-row" style="justify-content:space-between;margin-top:0.45rem;">
                  <span style="font-size:0.8rem;">Illustrative Price: <strong>₹${o.illustrativePricePerUnit}/${escapeHtml(o.unit)}</strong> · Recovery Value: <strong style="color:var(--cs-freshness-green);">₹${o.potentialRecoveryValue.toLocaleString()}</strong></span>
                  ${
                    ['DISCOVERED', 'PENDING_APPROVAL'].includes(o.status)
                      ? `<button class="cs-btn cs-btn-sm approve-offer-btn" data-ship="${s._id}" data-offer="${o._id}" type="button">Approve &amp; Redirect</button>`
                      : o.status === 'APPROVED_SIMULATED'
                        ? `<button class="cs-btn cs-btn-sm complete-rescue-btn" data-ship="${s._id}" type="button">Confirm Simulated Delivery</button>`
                        : ''
                  }
                </div>
              </div>`
              )
              .join('')}
          </div>`
        : '<div class="cs-empty">No feasible rescue offers (or shipment is healthy/completed).</div>'
    }
  `;

  document.querySelectorAll('.approve-offer-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!isLiveSession()) {
        showAlert(alertEl, 'Please sign in as farmer@coldsight.demo (or admin) on Login page to approve rescue transactions.', 'warn');
        return;
      }
      try {
        await apiRequest(`/api/demo/rescue/${btn.dataset.ship}/approve`, {
          method: 'POST',
          body: JSON.stringify({ offerId: btn.dataset.offer })
        });
        showAlert(alertEl, 'Simulated rescue approved and shipment destination redirected!', 'ok');
        refreshAll();
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  });

  document.querySelectorAll('.complete-rescue-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiRequest(`/api/demo/rescue/${btn.dataset.ship}/complete`, { method: 'POST' });
        showAlert(alertEl, 'Simulated rescue delivery confirmed (RESCUED - DEMO).', 'ok');
        refreshAll();
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });
  });
}

function renderMarketPrices(prices) {
  document.getElementById('market-prices-panel').innerHTML = `
    <div class="cs-card-header">
      <h2 class="cs-card-title">Illustrative Market Price Engine (INR)</h2>
      <span class="cs-badge cs-badge-teal">ILLUSTRATIVE MARKET PRICE</span>
    </div>
    <p style="margin:0 0 0.7rem;font-size:0.77rem;color:var(--cs-warning-amber);">
      Synthetic demonstration ranges only — actual purchasing prices require verified buyer quotations.
    </p>
    <div class="cs-table-wrap" style="overflow-x:hidden;">
      <table class="cs-table" style="font-size:0.74rem;width:100%;table-layout:fixed;">
        <thead><tr><th style="width:32%;padding:0.45rem 0.4rem;">Commodity</th><th style="width:27%;padding:0.45rem 0.4rem;">Range</th><th style="width:26%;padding:0.45rem 0.4rem;">Now (Prev)</th><th style="width:15%;padding:0.45rem 0.4rem;text-align:right;">Disc.</th></tr></thead>
        <tbody>
          ${prices
            .map(
              (p) => `
            <tr>
              <td style="padding:0.45rem 0.4rem;word-break:break-word;"><strong>${escapeHtml(p.commodity)}</strong></td>
              <td class="cs-mono" style="padding:0.45rem 0.4rem;white-space:nowrap;">₹${p.minPrice}–${p.maxPrice}/${p.unit === 'litres' ? 'L' : escapeHtml(p.unit)}</td>
              <td style="padding:0.45rem 0.4rem;white-space:nowrap;"><strong>₹${p.currentIllustrativePrice}</strong> <span style="color:var(--cs-text-secondary);font-size:0.68rem;">(₹${p.previousIllustrativePrice})</span></td>
              <td style="padding:0.45rem 0.4rem;color:var(--cs-warning-amber);white-space:nowrap;text-align:right;">-${p.suggestedRecoveryDiscountPct}%</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>
  `;
}

function renderMap() {
  if (!cachedData || !map) return;
  clearMapOverlays(map);

  const fCom = document.getElementById('map-f-com').value.toLowerCase();
  const fCat = document.getElementById('map-f-cat').value;
  const fCap = Number(document.getElementById('map-f-cap').value || 0);
  const fAvail = document.getElementById('map-f-avail').checked;
  const bounds = [];

  // Shipments & vehicles
  for (const s of cachedData.shipments) {
    const loc = s.latestLocation || s.origin;
    const color = ['HIGH', 'CRITICAL'].includes(s.currentRiskLevel) ? '#FF626B' : '#20D6B0';
    addMapPolyline(map, [[s.origin.lat, s.origin.lng], [s.destination.lat, s.destination.lng]], {
      color,
      width: 2.5,
      dashed: true
    });
    addMapMarker(map, loc.lat, loc.lng, {
      color,
      radius: 8,
      border: '#090b0d',
      popupHtml: `<b>[SIMULATED GPS] ${escapeHtml(s.shipmentCode)}</b><br/>${escapeHtml(s.commodityName)} (${escapeHtml(s.currentRiskLevel)})`
    });
    bounds.push([s.origin.lat, s.origin.lng], [s.destination.lat, s.destination.lng], [loc.lat, loc.lng]);
  }

  // Fictional Buyers
  const buyers = cachedData.buyers.filter((b) => {
    if (fCom && !b.acceptedCommodities.some((c) => c.toLowerCase().includes(fCom))) return false;
    if (fCat && b.category !== fCat) return false;
    if (fCap && b.availableCapacityKg < fCap) return false;
    if (fAvail && b.marketStatus === 'DEMO_FULL') return false;
    return true;
  });

  for (const b of buyers) {
    addMapMarker(map, b.latitude, b.longitude, {
      color: '#65D99A',
      radius: 6,
      border: '#101719',
      popupHtml: `<b>[FICTIONAL DEMO BUYER] ${escapeHtml(b.buyerName)}</b><br/>${escapeHtml(b.city)} · Cap: ${b.availableCapacityKg} kg · ₹${b.illustrativePricePerKg}/kg`
    });
    bounds.push([b.latitude, b.longitude]);
  }

  // Cold Storage Facilities
  for (const f of cachedData.facilities) {
    addMapMarker(map, f.location.lat, f.location.lng, {
      color: '#F2DF74',
      radius: 7,
      border: '#101719',
      popupHtml: `<b>[DEMO COLD STORAGE] ${escapeHtml(f.name)}</b><br/>Avail: ${f.availableCapacityMt} MT (${f.temperatureRange.min}–${f.temperatureRange.max}°C)`
    });
    bounds.push([f.location.lat, f.location.lng]);
  }

  fitMapBounds(map, bounds, 28);
}

function renderCharts(ch) {
  const readings = ch.readings.slice(-30);
  const labels = readings.map((r) => new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

  renderLineChart(document.getElementById('c-temp'), {
    labels,
    yLabel: '°C',
    datasets: [{ label: 'Simulated Sensor Temp (°C)', data: readings.map((r) => r.temperatureC), borderColor: '#FF626B', backgroundColor: 'rgba(255,98,107,0.14)', fill: true, tension: 0.3 }]
  });

  renderLineChart(document.getElementById('c-hum'), {
    labels,
    yLabel: '% RH',
    datasets: [{ label: 'Simulated Humidity (%)', data: readings.map((r) => r.humidityPct ?? 85), borderColor: '#20D6B0', backgroundColor: 'rgba(32,214,176,0.14)', fill: true, tension: 0.3 }]
  });

  renderBarChart(document.getElementById('c-shelf'), {
    labels: ch.remainingShelfLife.map((x) => x.shipmentCode),
    data: ch.remainingShelfLife.map((x) => x.hours),
    colors: ch.remainingShelfLife.map((x) => (x.risk === 'CRITICAL' || x.risk === 'HIGH' ? '#FF626B' : x.risk === 'MODERATE' ? '#FFB547' : '#65D99A'))
  });

  renderDoughnutChart(document.getElementById('c-risk'), {
    labels: Object.keys(ch.riskDistribution),
    data: Object.values(ch.riskDistribution),
    colors: ['#65D99A', '#FFB547', '#FF784E', '#FF626B']
  });

  renderBarChart(document.getElementById('c-rescue'), {
    labels: ch.rescueRecommendations.map((r) => r.shipmentCode),
    data: ch.rescueRecommendations.map((r) => r.potentialRecoveryValue),
    colors: ['#20D6B0', '#65D99A', '#F2DF74']
  });

  renderBarChart(document.getElementById('c-com'), {
    labels: Object.keys(ch.commodityQuantity),
    data: Object.values(ch.commodityQuantity),
    colors: ['#20D6B0', '#65D99A', '#FFB547', '#F2DF74', '#FF626B', '#9AAEAA']
  });

  const offerRows = (cachedData?.offers || []).slice(0, 8);
  renderBarChart(document.getElementById('c-offers'), {
    labels: offerRows.map((o) => `${o.buyerName.replace(' (Demo)', '')} (${o.status})`),
    data: offerRows.map((o) => o.potentialRecoveryValue || 0),
    colors: offerRows.map((o) => (o.status === 'COMPLETED_SIMULATED' ? '#65D99A' : o.status === 'REJECTED_NOT_FEASIBLE' ? '#FF626B' : '#20D6B0'))
  });
}

['map-f-com', 'map-f-cat', 'map-f-cap', 'map-f-avail'].forEach((id) => {
  document.getElementById(id).addEventListener('change', renderMap);
});

document.getElementById('inject-excursion-btn').addEventListener('click', async () => {
  await apiRequest('/api/demo/step', { method: 'POST', body: JSON.stringify({ injectEvent: 'excursion' }) });
  showAlert(alertEl, 'Simulated thermal excursion tick applied.', 'warn');
  refreshAll();
});

document.getElementById('inject-recovery-btn').addEventListener('click', async () => {
  await apiRequest('/api/demo/step', { method: 'POST', body: JSON.stringify({ injectEvent: 'recovery' }) });
  showAlert(alertEl, 'Simulated cooling recovery tick applied.', 'ok');
  refreshAll();
});

await renderDemoControlBar(document.getElementById('demo-bar-slot'), refreshAll);
await refreshAll();
