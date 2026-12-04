import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml, riskBadge, provenanceBadge, formatDateTime } from '../../components/badges.js';
import { showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'alerts.html',
    title: 'Risk & Excursion Alerts',
    subtitle: 'Monitor and acknowledge thermal excursions, door-open events, and spoilage risk alerts.'
  });

  const banner = document.getElementById('alerts-banner');
  const tableEl = document.getElementById('alerts-table');
  const sevEl = document.getElementById('sev-filter');
  const ackEl = document.getElementById('ack-filter');

  async function loadAlerts() {
    const params = new URLSearchParams();
    if (sevEl.value) params.set('severity', sevEl.value);
    if (ackEl.value) params.set('acknowledged', ackEl.value);

    const res = await apiRequest(`/api/alerts?${params.toString()}`);
    const list = res.data || [];
    if (!list.length) {
      tableEl.innerHTML = '<div class="cs-empty">No alerts match the current filters.</div>';
      return;
    }

    tableEl.innerHTML = `
      <table class="cs-table">
        <thead><tr><th>Shipment</th><th>Severity</th><th>Alert</th><th>Source</th><th>Time</th><th>Status</th><th></th></tr></thead>
        <tbody>
          ${list
            .map(
              (a) => `
            <tr>
              <td class="cs-mono">${escapeHtml(a.shipmentId?.shipmentCode || '—')}</td>
              <td>${riskBadge(a.severity === 'WARNING' ? 'MODERATE' : a.severity)}</td>
              <td><strong>${escapeHtml(a.title)}</strong><div style="font-size:0.8rem;color:var(--cs-text-secondary);">${escapeHtml(a.message)}</div></td>
              <td>${provenanceBadge(a.dataSource)}</td>
              <td>${formatDateTime(a.createdAt)}</td>
              <td>${a.acknowledged ? `<span class="cs-badge cs-badge-ok">Ack by ${escapeHtml(a.acknowledgedBy?.name || 'User')}</span>` : '<span class="cs-badge cs-badge-warn">Open</span>'}</td>
              <td>${a.acknowledged ? '' : `<button class="cs-btn cs-btn-sm ack-btn" data-id="${a._id}" type="button">Acknowledge</button>`}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;

    document.querySelectorAll('.ack-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiRequest(`/api/alerts/${btn.dataset.id}/acknowledge`, { method: 'PATCH' });
          showAlert(banner, 'Alert acknowledged and logged to shipment chain.', 'ok');
          loadAlerts();
        } catch (err) {
          showAlert(banner, err.message, 'error');
        }
      });
    });
  }

  [sevEl, ackEl].forEach((el) => el.addEventListener('change', loadAlerts));
  loadAlerts().catch((err) => showAlert(banner, err.message, 'error'));
}
