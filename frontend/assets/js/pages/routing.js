import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml, riskBadge } from '../../components/badges.js';
import { getQueryParam, showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'routing.html',
    title: 'Freshness-First Route Optimization',
    subtitle: 'Rank routes by projected shelf-life preservation rather than shortest distance alone.'
  });

  const alertEl = document.getElementById('route-alert');
  const selectEl = document.getElementById('shipment-select');
  const resultEl = document.getElementById('route-result');

  async function compare() {
    const res = await apiRequest('/api/routes/compare', {
      method: 'POST',
      body: JSON.stringify({ shipmentId: selectEl.value })
    });
    const d = res.data;

    resultEl.innerHTML = `
      <div class="cs-card-header">
        <h2 class="cs-card-title">Recommended Route: ${escapeHtml(d.recommendedRoute)}</h2>
        ${d.isSimulatedComparison ? '<span class="cs-badge cs-badge-sim">SIMULATED ROUTE COMPARISON</span>' : '<span class="cs-badge cs-badge-ok">LIVE ROUTING</span>'}
      </div>
      <p style="font-size:0.86rem;color:var(--cs-text-secondary);margin-top:0;">${escapeHtml(d.selectionBasis)}</p>
      <div class="cs-table-wrap">
        <table class="cs-table">
          <thead><tr><th>Route</th><th>Distance</th><th>Total Time</th><th>Est. Cargo Temp</th><th>Freshness Loss</th><th>Projected Remaining</th><th>Arrival Risk</th></tr></thead>
          <tbody>
            ${d.routes
              .map(
                (r) => `
              <tr>
                <td><strong>${escapeHtml(r.routeName)}</strong></td>
                <td>${r.distanceKm} km</td>
                <td>${r.totalDurationHours} h</td>
                <td>${r.estimatedCargoTempC}°C</td>
                <td><strong>${r.freshnessLossHours} h</strong></td>
                <td>${r.projectedRemainingAfterRouteHours} h</td>
                <td>${riskBadge(r.riskOnArrival)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
  }

  async function init() {
    const res = await apiRequest('/api/shipments');
    const list = res.data || [];
    if (!list.length) {
      showAlert(alertEl, 'No shipments found.', 'warn');
      return;
    }
    selectEl.innerHTML = list
      .map((s) => `<option value="${s._id}">${s.shipmentCode} — ${s.commodityName}</option>`)
      .join('');
    const qId = getQueryParam('id');
    if (qId && list.some((s) => s._id === qId)) selectEl.value = qId;
    await compare();
  }

  selectEl.addEventListener('change', compare);
  document.getElementById('compare-btn').addEventListener('click', compare);
  init().catch((err) => showAlert(alertEl, err.message, 'error'));
}
