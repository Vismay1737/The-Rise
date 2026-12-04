import { getActiveUser, fetchFacilities, fetchStorageRequests, getDemoState, isLiveSession } from '../data-service.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, riskBadge, statusBadge, formatDateTime } from '../../../components/badges.js';
import { openModal, closeModal } from '../../../components/modals.js';
import { iconSvg } from '../../../components/icons.js';
import { showAlert, getQueryParam } from '../ui.js';

const { user, isDemo } = await getActiveUser();
let search = '';
let activeTab = getQueryParam('tab') === 'storage' ? 'storage' : 'lots';
let dashData = null;

await mountAppShell({
  user,
  isDemo,
  activePage: 'marketplace.html',
  title: 'Freshness Rescue Marketplace',
  subtitle: 'Sell & divert near-expiry perishables before spoilage — with dynamic rescue pricing, nearby buyer matching, and food-safety holds.',
  onSearch: (q) => {
    search = q.toLowerCase();
    renderAllViews();
  }
});

const alertEl = document.getElementById('mkt-alert');
const urgencyEl = document.getElementById('m-urgency');
const lotSearchEl = document.getElementById('m-search');

function switchTab(tab) {
  activeTab = tab;
  document.getElementById('tab-lots').style.display = tab === 'lots' ? '' : 'none';
  document.getElementById('tab-buyers').style.display = tab === 'buyers' ? '' : 'none';
  document.getElementById('tab-storage').style.display = tab === 'storage' ? '' : 'none';
  document.getElementById('mkt-lot-filters').style.display = tab === 'lots' ? '' : 'none';
  document.getElementById('mkt-storage-filters').style.display = tab === 'storage' ? '' : 'none';

  document.querySelectorAll('.mkt-tab-btn').forEach((btn) => {
    const isSel = btn.dataset.tab === tab;
    btn.className = isSel ? 'cs-btn cs-btn-sm mkt-tab-btn' : 'cs-btn cs-btn-secondary cs-btn-sm mkt-tab-btn';
  });
}

document.querySelectorAll('.mkt-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

async function loadMarketplaceData() {
  try {
    const res = await apiRequest('/api/decisions/dashboard');
    dashData = res.data;
  } catch (err) {
    showAlert(alertEl, `Unable to fetch live clearance lots (${err.message}).`, 'warn');
  }
}

function renderMarketplaceKpis() {
  const lots = dashData?.shipmentDecisions || [];
  const buyers = dashData?.nearbyBuyers || [];
  const nearExpiryLots = lots.filter(
    (s) => ['HIGH', 'CRITICAL', 'MODERATE'].includes(s.riskLevel) || s.status === 'rescued_demo'
  );
  const safeClearanceValue = nearExpiryLots
    .filter((s) => !s.foodSafetyHold && s.status !== 'rescued_demo')
    .reduce((sum, s) => sum + Math.max(s.sellEarlyRecoveryInr || 0, s.bestBuyer?.netRecoveryInr || 0), 0);
  const heldCount = lots.filter((s) => s.foodSafetyHold).length;
  const openBuyers = buyers.filter((b) => b.marketStatus !== 'DEMO_FULL').length;

  document.getElementById('mkt-kpis').innerHTML = `
    <article class="cs-card cs-kpi-card accent-amber">
      <span class="cs-kpi-label">Near-Expiry / Verge Lots</span>
      <div class="cs-kpi-value">${nearExpiryLots.length}</div>
      <span class="cs-kpi-foot">Active clearance &amp; rescue candidates</span>
    </article>
    <article class="cs-card cs-kpi-card accent-green">
      <span class="cs-kpi-label">Safe Clearance Recovery</span>
      <div class="cs-kpi-value" style="color:var(--cs-freshness-green);">₹${safeClearanceValue.toLocaleString()}</div>
      <span class="cs-badge cs-badge-teal">DISCOUNTED EST.</span>
    </article>
    <article class="cs-card cs-kpi-card accent-red">
      <span class="cs-kpi-label">Food-Safety Held Lots</span>
      <div class="cs-kpi-value" style="color:var(--cs-critical-red);">${heldCount}</div>
      <span class="cs-kpi-foot">Blocked from retail human consumption</span>
    </article>
    <article class="cs-card cs-kpi-card accent-teal">
      <span class="cs-kpi-label">Active Rescue Buyers</span>
      <div class="cs-kpi-value">${openBuyers}</div>
      <span class="cs-kpi-foot">Ready processors &amp; wholesale yards</span>
    </article>
  `;
}

function urgencyScore(lot) {
  if (lot.foodSafetyHold) return 5;
  if (lot.status === 'rescued_demo') return 0;
  if (lot.riskLevel === 'CRITICAL') return 4;
  if (lot.riskLevel === 'HIGH') return 3;
  if (lot.riskLevel === 'MODERATE') return 2;
  return 1;
}

function renderNearExpiryLots() {
  const lots = [...(dashData?.shipmentDecisions || [])].sort((a, b) => urgencyScore(b) - urgencyScore(a));
  const mode = urgencyEl.value;
  const q = (lotSearchEl.value.trim() || search).toLowerCase();

  const filtered = lots.filter((s) => {
    if (mode === 'urgent' && !['HIGH', 'CRITICAL'].includes(s.riskLevel)) return false;
    if (mode === 'at_risk' && s.riskLevel === 'LOW' && s.status !== 'rescued_demo') return false;
    if (q && !`${s.shipmentCode} ${s.commodityName} ${s.originName} ${s.destinationName}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const grid = document.getElementById('mkt-lots-grid');
  grid.innerHTML = filtered.length
    ? filtered
        .map((s) => {
          const isSold = s.status === 'rescued_demo';
          const isHold = Boolean(s.foodSafetyHold);
          const discountPerUnit = s.bestBuyer?.pricePerUnit
            ? s.bestBuyer.pricePerUnit
            : s.quantity && s.sellEarlyRevenueInr
              ? Math.round(s.sellEarlyRevenueInr / s.quantity)
              : Math.round((s.baselinePricePerUnit || 30) * 0.78);
          const hasDiscount = s.baselinePricePerUnit > 0 && discountPerUnit < s.baselinePricePerUnit;
          const discountPct = hasDiscount
            ? Math.max(5, Math.round((1 - discountPerUnit / s.baselinePricePerUnit) * 100))
            : 0;
          const estNet = Math.max(s.sellEarlyRecoveryInr || 0, s.bestBuyer?.netRecoveryInr || 0);

          const statusTag = isSold
            ? '<span class="cs-badge cs-badge-ok">SOLD / RESCUED</span>'
            : isHold
              ? '<span class="cs-badge cs-badge-danger">FOOD SAFETY HOLD</span>'
              : riskBadge(s.riskLevel);

          return `
        <article class="cs-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:0.85rem;${isHold ? 'border-color:rgba(240,86,93,0.45);' : isSold ? 'border-color:rgba(101,217,154,0.35);' : ''}">
          <div>
            <div class="cs-card-header" style="margin-bottom:0.5rem;">
              <div>
                <span class="cs-code-pill">${escapeHtml(s.shipmentCode)}</span>
                <h3 class="cs-card-title" style="margin-top:0.35rem;">${escapeHtml(s.commodityName)} (${s.quantity} ${escapeHtml(s.unit)})</h3>
              </div>
              ${statusTag}
            </div>

            ${
              isHold
                ? `<div class="cs-alert cs-alert-error" style="margin-bottom:0.65rem;font-size:0.74rem;padding:0.5rem 0.65rem;">
                    <strong>NOT FOR DIRECT HUMAN SALE:</strong> Critical thermal excursion breached limits. Route only to qualified QA inspection / non-food byproduct disposition.
                  </div>`
                : isSold
                  ? `<div class="cs-alert cs-alert-ok" style="margin-bottom:0.65rem;font-size:0.74rem;padding:0.5rem 0.65rem;">
                      <strong>CLEARANCE COMPLETED:</strong> Successfully diverted before expiry.
                    </div>`
                  : `<div style="padding:0.55rem 0.7rem;border-radius:var(--cs-radius-sm);background:var(--cs-bg-secondary);border:1px solid var(--cs-border);margin-bottom:0.65rem;display:flex;justify-content:space-between;align-items:center;">
                      <div>
                        <div style="font-size:0.68rem;color:var(--cs-text-secondary);">Rescue Clearance Offer</div>
                        <div style="font-size:1.05rem;font-weight:700;color:var(--cs-primary-green);">₹${discountPerUnit}/${escapeHtml(s.unit)} ${hasDiscount ? `<span style="font-size:0.72rem;color:var(--cs-text-secondary);text-decoration:line-through;">₹${s.baselinePricePerUnit}</span>` : ''}</div>
                      </div>
                      <span class="cs-badge ${hasDiscount ? 'cs-badge-warn' : 'cs-badge-ok'}">${hasDiscount ? `-${discountPct}% URGENCY` : 'READY BUYER BID'}</span>
                    </div>`
            }

            <div class="cs-meta-row"><span>Remaining Shelf Life</span><strong style="color:${s.remainingShelfLifeHours <= 12 ? 'var(--cs-critical-red)' : 'var(--cs-warning-amber)'};">${s.remainingShelfLifeHours}h (${escapeHtml(s.freshnessTrend || 'STABLE')})</strong></div>
            <div class="cs-meta-row"><span>Spoilage Risk %</span><strong>${s.spoilageProbabilityPct ?? '—'}%</strong></div>
            <div class="cs-meta-row"><span>Best Matched Buyer</span><strong>${escapeHtml(s.bestBuyer ? `${s.bestBuyer.buyerName} (${s.bestBuyer.distanceKm} km)` : `${s.nearbyBuyersCount} compatible`)}</strong></div>
            <div class="cs-meta-row"><span>Est. Net Recovery</span><strong style="color:var(--cs-freshness-green);">₹${estNet.toLocaleString()}</strong></div>
            <div style="font-size:0.72rem;color:var(--cs-text-secondary);margin-top:0.45rem;">Route: ${escapeHtml(s.originName || 'Coastal Origin')} &rarr; ${escapeHtml(s.destinationName || 'Regional Yard')}</div>
          </div>

          <div class="cs-row" style="justify-content:space-between;gap:0.5rem;">
            <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./decisions.html?code=${encodeURIComponent(s.shipmentCode)}">Full Decision View</a>
            ${
              isHold
                ? `<button class="cs-btn cs-btn-danger cs-btn-sm lot-sell-btn" data-code="${escapeHtml(s.shipmentCode)}" data-hold="1" type="button">QA / Non-Food Disposition</button>`
                : isSold
                  ? `<span class="cs-badge cs-badge-ok">Diversion Logged</span>`
                  : `<button class="cs-btn cs-btn-sm lot-sell-btn" data-code="${escapeHtml(s.shipmentCode)}" data-hold="0" type="button">Match Buyer &amp; Sell</button>`
            }
          </div>
        </article>`;
        })
        .join('')
    : '<div class="cs-card cs-empty" style="grid-column:1/-1;">No lots match your search/urgency filter. Try selecting "All Active Corridor Lots".</div>';

  grid.querySelectorAll('.lot-sell-btn').forEach((btn) => {
    btn.addEventListener('click', () => openRescueSaleModal(btn.dataset.code, btn.dataset.hold === '1'));
  });
}

async function openRescueSaleModal(shipmentCode, isHold) {
  try {
    const res = await apiRequest(`/api/decisions/shipment/${encodeURIComponent(shipmentCode)}`);
    const a = res.data;
    const s = a.shipment;
    const buyers = a.nearbyBuyers || [];

    if (isHold) {
      openModal(
        `Food-Safety Hold — ${s.shipmentCode} (${s.commodityName})`,
        `<div class="cs-alert cs-alert-error" style="margin-bottom:0.85rem;font-size:0.78rem;">
          <strong>MANDATORY SAFETY GUARDRAIL:</strong> This lot exceeded critical thermal limits (${a.dataQuality?.maxTempC ?? 'high excursion'}). Selling for human consumption is disabled. Route to QA inspection or non-food byproduct/composting disposition.
        </div>
        <div class="cs-meta-row"><span>Quantity at Risk</span><strong>${s.quantity} ${escapeHtml(s.unit)}</strong></div>
        <div class="cs-meta-row"><span>Est. Safe Disposition Action</span><strong>${escapeHtml(a.topRecommendation?.title || 'Manual Quality Inspection')}</strong></div>
        <div class="cs-row" style="justify-content:flex-end;margin-top:0.85rem;gap:0.5rem;">
          <button class="cs-btn cs-btn-danger cs-btn-sm" id="modal-qa-submit" type="button">Log QA Hold / Non-Food Disposition</button>
        </div>`,
        () => {
          document.getElementById('modal-qa-submit').addEventListener('click', async () => {
            if (!isLiveSession()) {
              closeModal();
              showAlert(alertEl, 'Please sign in first (bottom-left Sign In button) to submit a QA disposition decision.', 'warn');
              return;
            }
            try {
              await apiRequest(`/api/decisions/shipment/${encodeURIComponent(s.shipmentCode)}/approve`, {
                method: 'POST',
                body: JSON.stringify({
                  actionCode: 'REQUEST_MANUAL_QUALITY_INSPECTION',
                  decisionStatus: 'APPROVED',
                  targetName: 'QA Inspector / Non-Food Disposition',
                  notes: 'Flagged in Freshness Rescue Marketplace due to critical thermal hold.'
                })
              });
              closeModal();
              showAlert(alertEl, `${s.shipmentCode} routed to Mandatory QA Inspection & Non-Food Disposition.`, 'ok');
              await refreshMarketplace();
            } catch (err) {
              showAlert(alertEl, err.message, 'error');
            }
          });
        }
      );
      return;
    }

    openModal(
      `Clearance Sale & Buyer Match — ${s.shipmentCode} (${s.commodityName}, ${s.quantity} ${s.unit})`,
      `<div style="font-size:0.78rem;color:var(--cs-text-secondary);margin-bottom:0.75rem;">
        Select a compatible nearby demo buyer below to divert &amp; sell this lot before quality expires (Est. remaining life: <strong>${a.prediction.remainingShelfLifeHours}h</strong>).
      </div>
      ${
        buyers.length
          ? `<div class="cs-stack" style="gap:0.55rem;max-height:330px;overflow:auto;">
              ${buyers
                .map(
                  (b) => `
                <div class="cs-card-elevated" style="padding:0.7rem;">
                  <div class="cs-row" style="justify-content:space-between;">
                    <div>
                      <strong>[DEMO] ${escapeHtml(b.buyerName)}</strong>
                      <div style="font-size:0.72rem;color:var(--cs-text-secondary);">${escapeHtml(b.city)} · ${escapeHtml(b.category || b.buyerType || 'Wholesale')} · ${b.distanceKm} km (~${b.estimatedArrivalHours}h ETA)</div>
                    </div>
                    <div style="text-align:right;">
                      <strong style="color:var(--cs-freshness-green);">₹${(b.netRecoveryInr || 0).toLocaleString()} net</strong>
                      <div style="font-size:0.71rem;color:var(--cs-text-secondary);">@ ₹${b.illustrativePricePerUnit ?? b.illustrativePricePerKg ?? '—'}/${escapeHtml(s.unit)}</div>
                    </div>
                  </div>
                  <div class="cs-row" style="justify-content:space-between;margin-top:0.5rem;">
                    <span style="font-size:0.71rem;color:var(--cs-text-secondary);">Capacity: ${b.availableCapacityKg} kg · Transport: ₹${b.transportCostInr ?? b.estimatedTransportCostInr ?? 0}</span>
                    <button class="cs-btn cs-btn-sm confirm-buyer-btn" data-buyer="${escapeHtml(b.buyerName)}" type="button">Sell / Divert Here</button>
                  </div>
                </div>`
                )
                .join('')}
            </div>`
          : `<div class="cs-empty">No nearby buyers matched capacity/ETA bounds. You can still trigger Early Clearance from Decision Intelligence.</div>`
      }`,
      () => {
        document.querySelectorAll('.confirm-buyer-btn').forEach((cBtn) => {
          cBtn.addEventListener('click', async () => {
            if (!isLiveSession()) {
              closeModal();
              showAlert(alertEl, 'Please sign in first (bottom-left Sign In button) to approve a rescue clearance sale.', 'warn');
              return;
            }
            try {
              await apiRequest(`/api/decisions/shipment/${encodeURIComponent(s.shipmentCode)}/approve`, {
                method: 'POST',
                body: JSON.stringify({
                  actionCode: 'FIND_NEARBY_BUYERS',
                  decisionStatus: 'APPROVED',
                  targetName: cBtn.dataset.buyer,
                  notes: 'Sold via Freshness Rescue Marketplace early clearance.'
                })
              });
              closeModal();
              showAlert(alertEl, `Clearance diversion approved for ${s.shipmentCode} -> ${cBtn.dataset.buyer}.`, 'ok');
              await refreshMarketplace();
            } catch (err) {
              showAlert(alertEl, err.message, 'error');
            }
          });
        });
      }
    );
  } catch (err) {
    showAlert(alertEl, `Could not load buyer matches (${err.message}).`, 'error');
  }
}

function renderTransactionsTable() {
  const outcomes = dashData?.recentDecisions || [];
  const summary = dashData?.outcomeEvaluation || {};
  document.getElementById('mkt-tx-badge').textContent = `${summary.trackedCount || 0} Verified Outcomes`;

  document.getElementById('mkt-tx-table').innerHTML = outcomes.length
    ? `<table class="cs-table" style="font-size:0.77rem;">
        <thead><tr><th>Lot</th><th>Commodity</th><th>Buyer / Disposition</th><th>Action</th><th>Recovered / Discarded</th><th>Reported Net Recovery</th></tr></thead>
        <tbody>
          ${outcomes
            .map((o) => {
              const isBad = String(o.actualActionTaken || '').startsWith('BAD EXAMPLE') || Boolean(o.foodSafetyFlagged);
              return `
              <tr>
                <td><span class="cs-code-pill">${escapeHtml(o.shipmentCode)}</span></td>
                <td>${escapeHtml(o.commodityName)}</td>
                <td>${escapeHtml(o.selectedTargetName || 'Regional Clearance')}</td>
                <td>${isBad ? '<span class="cs-badge cs-badge-danger">LOSS / HOLD</span>' : '<span class="cs-badge cs-badge-ok">RESCUED / SOLD</span>'}</td>
                <td>${o.quantityRecovered !== null && o.quantityRecovered !== undefined ? `${o.quantityRecovered} kept · ${o.quantityDiscarded} lost` : 'Pending'}</td>
                <td>${o.actualNetRecoveryInr !== null && o.actualNetRecoveryInr !== undefined ? `<strong>₹${o.actualNetRecoveryInr.toLocaleString()}</strong>` : `Est. ₹${(o.estimatedRecoveryInr || 0).toLocaleString()}`}</td>
              </tr>`;
            })
            .join('')}
        </tbody>
      </table>`
    : '<div class="cs-empty">No clearance sales or disposition outcomes recorded yet.</div>';
}

function renderBuyersDirectory() {
  const buyers = dashData?.nearbyBuyers || [];
  document.getElementById('mkt-buyers-table').innerHTML = buyers.length
    ? `<table class="cs-table" style="font-size:0.78rem;">
        <thead><tr><th>Buyer (Fictional Demo)</th><th>City</th><th>Category</th><th>Accepted Commodities</th><th>Available Cap.</th><th>Illustrative Bid</th><th>Status</th></tr></thead>
        <tbody>
          ${buyers
            .map(
              (b) => `
            <tr>
              <td><strong>${escapeHtml(b.buyerName)}</strong></td>
              <td>${escapeHtml(b.city)}</td>
              <td>${escapeHtml(b.category || b.buyerType || 'RESCUE_BUYER')}</td>
              <td>${escapeHtml((b.acceptedCommodities || []).join(', '))}</td>
              <td>${b.availableCapacityKg} kg</td>
              <td><strong>₹${b.illustrativePricePerKg ?? b.illustrativePricePerUnit ?? '—'}/kg</strong></td>
              <td><span class="cs-badge ${b.marketStatus === 'DEMO_FULL' ? 'cs-badge-err' : 'cs-badge-ok'}">${escapeHtml(b.marketStatus || 'DEMO_AVAILABLE')}</span></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : '<div class="cs-empty">No synthetic rescue buyers loaded.</div>';
}

async function renderFacilities() {
  const facilities = await fetchFacilities();
  const city = document.getElementById('f-city').value.trim().toLowerCase();
  const com = document.getElementById('f-com').value.trim().toLowerCase();
  const cap = Number(document.getElementById('f-cap').value || 0);

  const filtered = facilities.filter((f) => {
    if (city && !(f.location?.city || '').toLowerCase().includes(city)) return false;
    if (com && !(f.supportedCommodities || []).some((c) => c.toLowerCase().includes(com))) return false;
    if (cap && (f.availableCapacityMt || 0) < cap) return false;
    if (search && !`${f.name} ${f.location?.city} ${(f.supportedCommodities || []).join(' ')}`.toLowerCase().includes(search)) return false;
    return true;
  });

  const grid = document.getElementById('facilities-grid');
  grid.innerHTML = filtered.length
    ? filtered
        .map(
          (f) => `
      <article class="cs-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:0.85rem;">
        <div>
          <div style="height:86px;border-radius:var(--cs-radius-sm);background:var(--cs-bg-secondary);border:1px solid var(--cs-border);display:flex;align-items:center;justify-content:space-between;padding:0.85rem 1rem;margin-bottom:0.85rem;">
            <div style="color:var(--cs-primary-green);">${iconSvg('coldStorage', 28)}</div>
            <div style="text-align:right;">
              <div style="font-family:var(--cs-font-mono);font-weight:700;font-size:1rem;">${f.temperatureRange?.min}–${f.temperatureRange?.max}°C</div>
              <div style="font-size:0.7rem;color:var(--cs-text-secondary);">${escapeHtml(f.storageType)}</div>
            </div>
          </div>
          <div class="cs-card-header" style="margin-bottom:0.45rem;">
            <h3 class="cs-card-title">${escapeHtml(f.name)}</h3>
            <span class="cs-badge ${f.isAvailable ? 'cs-badge-ok' : 'cs-badge-err'}">${f.isAvailable ? 'Available' : 'Full'}</span>
          </div>
          <div class="cs-meta-row"><span>Location</span><span>${escapeHtml(f.location?.city)}</span></div>
          <div class="cs-meta-row"><span>Available Capacity</span><strong>${f.availableCapacityMt} / ${f.totalCapacityMt} MT</strong></div>
          <div class="cs-meta-row"><span>Rate</span><strong>₹${f.rentalPricePerMtDay} / MT / day</strong></div>
          <div style="font-size:0.75rem;color:var(--cs-text-secondary);margin-top:0.5rem;">
            Supports: ${escapeHtml((f.supportedCommodities || []).join(', '))}
          </div>
        </div>
        <div class="cs-row" style="justify-content:space-between;">
          <button class="cs-btn cs-btn-secondary cs-btn-sm fac-detail-btn" data-id="${escapeHtml(f._id)}" type="button">Facility Details</button>
          <button class="cs-btn cs-btn-sm fac-req-btn" data-id="${escapeHtml(f._id)}" ${f.isAvailable ? '' : 'disabled'} type="button">Request Storage</button>
        </div>
      </article>`
        )
        .join('')
    : '<div class="cs-card cs-empty" style="grid-column:1/-1;">No cold-storage facilities match your filters.</div>';

  grid.querySelectorAll('.fac-detail-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = facilities.find((item) => item._id === btn.dataset.id);
      if (!f) return;
      openModal(
        f.name,
        `<div class="cs-meta-row"><span>Address</span><span>${escapeHtml(f.location?.address)}, ${escapeHtml(f.location?.city)}</span></div>
         <div class="cs-meta-row"><span>Storage Type</span><span>${escapeHtml(f.storageType)}</span></div>
         <div class="cs-meta-row"><span>Temperature Band</span><span>${f.temperatureRange?.min}–${f.temperatureRange?.max}°C</span></div>
         <div class="cs-meta-row"><span>Available Capacity</span><strong>${f.availableCapacityMt} MT</strong></div>
         <div class="cs-meta-row"><span>Contact</span><span>${escapeHtml(f.contactInfo?.phone || '—')} · ${escapeHtml(f.contactInfo?.email || '—')}</span></div>`
      );
    });
  });

  grid.querySelectorAll('.fac-req-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = facilities.find((item) => item._id === btn.dataset.id);
      if (!f) return;
      openModal(
        `Request Storage — ${f.name}`,
        `<form id="req-storage-form">
          <div class="cs-form-group"><label class="cs-label">Commodity</label><input class="cs-input" id="r-com" value="${escapeHtml(f.supportedCommodities[0] || 'Tomato')}" required /></div>
          <div class="cs-form-group"><label class="cs-label">Capacity Needed (MT, max ${f.availableCapacityMt})</label><input class="cs-input" id="r-cap" type="number" step="0.1" min="0.1" max="${f.availableCapacityMt}" value="2" required /></div>
          <div class="cs-form-group"><label class="cs-label">Duration (days)</label><input class="cs-input" id="r-days" type="number" min="1" value="3" required /></div>
          <button class="cs-btn" type="submit">Submit Storage Request</button>
        </form>`,
        () => {
          document.getElementById('req-storage-form').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const payload = {
              commodityName: document.getElementById('r-com').value.trim(),
              requestedCapacityMt: Number(document.getElementById('r-cap').value),
              startDate: new Date().toISOString(),
              durationDays: Number(document.getElementById('r-days').value)
            };
            if (isLiveSession() && !f._id.startsWith('fac-')) {
              await apiRequest(`/api/storage/${f._id}/requests`, { method: 'POST', body: JSON.stringify(payload) });
            } else {
              getDemoState().requests.unshift({
                _id: `req-${Date.now()}`,
                facilityName: f.name,
                ...payload,
                status: 'pending',
                createdAt: new Date().toISOString()
              });
            }
            closeModal();
            showAlert(alertEl, `Storage request submitted for ${f.name}.`, 'ok');
            renderRequests();
          });
        }
      );
    });
  });
}

async function renderRequests() {
  const list = await fetchStorageRequests();
  document.getElementById('requests-table').innerHTML = list.length
    ? `<table class="cs-table">
        <thead><tr><th>Facility</th><th>Commodity</th><th>Capacity</th><th>Duration</th><th>Status</th><th>Requested</th></tr></thead>
        <tbody>
          ${list
            .map(
              (r) => `
            <tr>
              <td><strong>${escapeHtml(r.facilityName || r.facilityId?.name || 'Facility')}</strong></td>
              <td>${escapeHtml(r.commodityName)}</td>
              <td>${r.requestedCapacityMt} MT</td>
              <td>${r.durationDays} days</td>
              <td>${statusBadge(r.status)}</td>
              <td>${formatDateTime(r.createdAt)}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : '<div class="cs-empty">No storage requests submitted yet.</div>';
}

function renderAllViews() {
  renderMarketplaceKpis();
  renderNearExpiryLots();
  renderTransactionsTable();
  renderBuyersDirectory();
}

async function refreshMarketplace() {
  await loadMarketplaceData();
  renderAllViews();
}

urgencyEl.addEventListener('change', renderNearExpiryLots);
lotSearchEl.addEventListener('input', renderNearExpiryLots);
document.getElementById('m-refresh').addEventListener('click', refreshMarketplace);
document.getElementById('f-apply').addEventListener('click', renderFacilities);

switchTab(activeTab);
await refreshMarketplace();
renderFacilities();
renderRequests();
