import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml, riskBadge, statusBadge, formatDateTime } from '../../components/badges.js';
import { showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'shipments.html',
    title: 'Shipments Directory',
    subtitle: 'Track active and completed cold-chain shipments across IoT and sensorless modes.'
  });

  if (!['farmer', 'admin'].includes(user.role)) {
    document.getElementById('new-shipment-link').hidden = true;
  }

  const alertEl = document.getElementById('ship-alert');
  const tableEl = document.getElementById('shipments-table');
  const fStatus = document.getElementById('filter-status');
  const fRisk = document.getElementById('filter-risk');
  const fMode = document.getElementById('filter-mode');

  async function loadShipments() {
    const params = new URLSearchParams();
    if (fStatus.value) params.set('status', fStatus.value);
    if (fRisk.value) params.set('risk', fRisk.value);
    if (fMode.value) params.set('mode', fMode.value);

    try {
      const res = await apiRequest(`/api/shipments?${params.toString()}`);
      const list = res.data || [];
      if (!list.length) {
        tableEl.innerHTML = '<div class="cs-empty">No shipments match the selected filters.</div>';
        return;
      }

      tableEl.innerHTML = `
        <table class="cs-table">
          <thead>
            <tr>
              <th>Shipment ID</th>
              <th>Commodity</th>
              <th>Quantity</th>
              <th>Origin → Destination</th>
              <th>Mode</th>
              <th>Status</th>
              <th>Spoilage Risk</th>
              <th>Est. Shelf Life</th>
              <th>ETA</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            ${list
              .map(
                (s) => `
              <tr>
                <td><span class="cs-code-pill">${escapeHtml(s.shipmentCode)}</span></td>
                <td>${escapeHtml(s.commodityName)}<div style="font-size:0.75rem;color:var(--cs-text-muted);">${escapeHtml(s.variety)}</div></td>
                <td>${escapeHtml(s.quantity)} ${escapeHtml(s.unit)}</td>
                <td>${escapeHtml(s.origin.name)} → ${escapeHtml(s.destination.name)}</td>
                <td><span class="cs-badge cs-badge-info">${escapeHtml(s.monitoringMode)}</span></td>
                <td>${statusBadge(s.status)}</td>
                <td>${riskBadge(s.currentRiskLevel)}</td>
                <td>${s.latestRemainingShelfLifeHours ?? '—'} h</td>
                <td>${formatDateTime(s.expectedArrivalAt)}</td>
                <td>
                  <div class="cs-row">
                    <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./shipment-details.html?id=${s._id}">Details</a>
                    <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./monitoring.html?id=${s._id}">Monitor</a>
                  </div>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`;
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  }

  [fStatus, fRisk, fMode].forEach((el) => el.addEventListener('change', loadShipments));
  loadShipments();
}
