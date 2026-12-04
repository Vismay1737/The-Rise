import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml, statusBadge, provenanceBadge, formatDateTime } from '../../components/badges.js';
import { getQueryParam, showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'records.html',
    title: 'Tamper-Evident Shipment Records',
    subtitle: 'SHA-256 hash chaining and Ed25519 digital signature verification.'
  });

  const alertEl = document.getElementById('rec-alert');
  const selectEl = document.getElementById('shipment-select');

  async function loadRecords(verify = false) {
    const id = selectEl.value;
    document.getElementById('trust-link').href = `./trust-report.html?id=${id}`;
    const res = await apiRequest(`/api/shipments/${id}/records${verify ? '/verify' : ''}`, {
      method: verify ? 'POST' : 'GET'
    });
    const v = res.data;

    document.getElementById('verify-summary').innerHTML = `
      <div class="cs-card-header">
        <h2 class="cs-card-title">Cryptographic Chain Verification Summary</h2>
        <span class="cs-badge ${v.isChainIntact ? 'cs-badge-ok' : 'cs-badge-err'}">
          ${v.isChainIntact ? 'CHAIN INTACT & SIGNATURES VALID' : 'INTEGRITY ISSUE DETECTED'}
        </span>
      </div>
      <div class="cs-grid-4" style="margin-bottom:0.75rem;">
        <div><div class="cs-kpi-label">Total Events</div><strong>${v.totalEvents}</strong></div>
        <div><div class="cs-kpi-label">Valid</div><strong style="color:var(--cs-green-400);">${v.validCount}</strong></div>
        <div><div class="cs-kpi-label">Modified / Broken</div><strong style="color:var(--cs-red-400);">${v.modifiedCount + v.brokenChainCount}</strong></div>
        <div><div class="cs-kpi-label">Invalid Signatures</div><strong style="color:var(--cs-red-400);">${v.invalidSignatureCount}</strong></div>
      </div>
      <div class="cs-alert cs-alert-info" style="margin-bottom:0;font-size:0.8rem;">
        <strong>Trust Assumptions &amp; Limitations:</strong> ${escapeHtml(v.trustAssumptions.join(' '))}
      </div>
    `;

    document.getElementById('records-table').innerHTML = v.records.length
      ? `<table class="cs-table">
          <thead><tr><th>Seq</th><th>Event Type</th><th>Provenance</th><th>Status</th><th>Timestamp</th><th>Previous Hash</th><th>Current Hash</th></tr></thead>
          <tbody>
            ${v.records
              .map(
                (r) => `
              <tr>
                <td>${r.sequenceNumber}</td>
                <td><strong>${escapeHtml(r.eventType)}</strong></td>
                <td>${provenanceBadge(r.provenance)}</td>
                <td>${statusBadge(r.status)}</td>
                <td>${formatDateTime(r.timestamp)}</td>
                <td class="cs-mono">${escapeHtml(r.previousEventHash.slice(0, 14))}…</td>
                <td class="cs-mono">${escapeHtml(r.currentEventHash.slice(0, 14))}…</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<div class="cs-empty">No events recorded.</div>';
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
    await loadRecords(false);
  }

  selectEl.addEventListener('change', () => loadRecords(false));
  document.getElementById('verify-btn').addEventListener('click', () => loadRecords(true));
  init().catch((err) => showAlert(alertEl, err.message, 'error'));
}
