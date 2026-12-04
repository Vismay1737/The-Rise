import { getActiveUser, fetchShipments } from '../data-service.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, riskBadge, formatDateTime } from '../../../components/badges.js';
import { initShipmentMap, plotRouteAndPoints } from '../map.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'routing.html',
  title: 'Route Intelligence',
  subtitle: 'Compare corridor travel time, ambient exposure, and expected freshness impact.'
});

const { shipments } = await fetchShipments();
const selectEl = document.getElementById('rt-ship-select');
selectEl.innerHTML = shipments
  .map((s) => `<option value="${escapeHtml(s.shipmentCode)}">${escapeHtml(s.shipmentCode)} — ${escapeHtml(s.commodityName)}</option>`)
  .join('');

const map = initShipmentMap('rt-map');

function renderRouting() {
  const s = shipments.find((item) => item.shipmentCode === selectEl.value) || shipments[0];
  if (!s) return;

  document.getElementById('rt-eta-badge').textContent = `ETA: ${formatDateTime(s.expectedArrivalAt)}`;

  const pts = s.currentLocation ? [s.origin, s.currentLocation, s.destination] : [];
  plotRouteAndPoints(map, { origin: s.origin, destination: s.destination, locations: pts, color: '#20D6B0', clear: true });

  document.getElementById('rt-summary-card').innerHTML = `
    <div class="cs-card-header">
      <h2 class="cs-card-title">Active Route Telemetry — ${escapeHtml(s.shipmentCode)}</h2>
      ${riskBadge(s.currentRiskLevel)}
    </div>
    <div class="cs-meta-row"><span>Origin</span><span>${escapeHtml(s.origin?.name)}</span></div>
    <div class="cs-meta-row"><span>Current Position</span><span>${escapeHtml(s.currentLocation?.label || 'En route')}</span></div>
    <div class="cs-meta-row"><span>Destination</span><span>${escapeHtml(s.destination?.name)}</span></div>
    <div class="cs-meta-row"><span>Transit Delay</span><span>${s.delayMinutes || 0} min</span></div>
    <div class="cs-meta-row"><span>Est. Remaining Shelf Life</span><strong>${s.latestRemainingShelfLifeHours ?? '—'} hrs</strong></div>
    <div class="cs-alert cs-alert-info" style="margin-top:0.85rem;font-size:0.76rem;">
      Simulated route alternatives shown below. Do not represent simulated corridors as live traffic feeds.
    </div>
  `;

  const candidates = [
    {
      name: 'Cooler Express Corridor',
      recommended: true,
      duration: '3.2 hrs',
      distance: '198 km',
      envRisk: 'LOW',
      freshnessLoss: '-2.1 hrs',
      note: 'Shaded coastal highway with minimal congestion delay'
    },
    {
      name: 'Direct Highway US-101',
      recommended: false,
      duration: '4.4 hrs',
      distance: '176 km',
      envRisk: 'HIGH',
      freshnessLoss: '-8.6 hrs',
      note: 'Shortest distance, but +75 min heat & congestion dwell'
    },
    {
      name: 'Cold-Hub Relay (San Jose)',
      recommended: false,
      duration: '4.1 hrs',
      distance: '212 km',
      envRisk: 'MODERATE',
      freshnessLoss: '-3.4 hrs',
      note: 'Allows mid-route cold-storage cross-docking if needed'
    }
  ];

  document.getElementById('rt-cards-grid').innerHTML = candidates
    .map(
      (c) => `
    <article class="cs-card" style="border-top:3px solid ${c.recommended ? 'var(--cs-primary-green)' : 'var(--cs-border-strong)'};">
      <div class="cs-card-header">
        <h3 class="cs-card-title" style="font-size:0.9rem;">${escapeHtml(c.name)}</h3>
        ${c.recommended ? '<span class="cs-badge cs-badge-ok">Recommended</span>' : '<span class="cs-badge cs-badge-sim">Simulated</span>'}
      </div>
      <div class="cs-meta-row"><span>Est. Travel Time</span><strong>${c.duration}</strong></div>
      <div class="cs-meta-row"><span>Distance</span><span>${c.distance}</span></div>
      <div class="cs-meta-row"><span>Environmental Risk</span><span>${riskBadge(c.envRisk)}</span></div>
      <div class="cs-meta-row"><span>Freshness Impact Est.</span><strong style="color:${c.recommended ? 'var(--cs-freshness-green)' : 'var(--cs-warning-amber)'}">${c.freshnessLoss}</strong></div>
      <div style="font-size:0.76rem;color:var(--cs-text-secondary);margin-top:0.65rem;">${escapeHtml(c.note)}</div>
    </article>`
    )
    .join('');
}

selectEl.addEventListener('change', renderRouting);
renderRouting();
