import { getActiveUser, fetchShipments, getDemoRecords, isLiveSession } from '../data-service.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, statusBadge, formatDateTime } from '../../../components/badges.js';
import { showAlert } from '../ui.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'records.html',
  title: 'Secure Shipment Records',
  subtitle: 'Tamper-evident SHA-256 hash-chained events and Ed25519 signature verification.'
});

const { shipments } = await fetchShipments();
const selectEl = document.getElementById('rec-ship-select');
selectEl.innerHTML = shipments
  .map((s) => `<option value="${escapeHtml(s._id)}" data-code="${escapeHtml(s.shipmentCode)}">${escapeHtml(s.shipmentCode)} — ${escapeHtml(s.commodityName)}</option>`)
  .join('');

const alertEl = document.getElementById('rec-alert');
let currentRecords = [];

async function loadRecords(verifyRemote = false) {
  const opt = selectEl.options[selectEl.selectedIndex];
  const shipId = selectEl.value;
  const code = opt?.dataset?.code || 'CS-1024';

  if (isLiveSession() && !shipId.startsWith('ship-')) {
    try {
      const res = await apiRequest(`/api/shipments/${shipId}/records${verifyRemote ? '/verify' : ''}`, {
        method: verifyRemote ? 'POST' : 'GET'
      });
      currentRecords = (res.data.records || []).map((r) => ({
        ...r,
        shipmentCode: code,
        actor: r.actorRole || 'system',
        signatureStatus: r.status === 'VALID' ? 'VERIFIED' : r.status
      }));
      renderView(code, res.data.isChainIntact);
      return;
    } catch {
      // fallback
    }
  }

  currentRecords = getDemoRecords(code).map((r) => ({ ...r, shipmentCode: code }));
  const intact = currentRecords.every((r) => r.status === 'VERIFIED');
  renderView(code, intact);
}

function renderView(code, intact) {
  const validCount = currentRecords.filter((r) => r.status === 'VERIFIED' || r.status === 'VALID').length;
  const failCount = currentRecords.length - validCount;

  document.getElementById('verify-summary').innerHTML = `
    <div class="cs-card-header" style="margin-bottom:0.65rem;">
      <h2 class="cs-card-title">Integrity Verification — ${escapeHtml(code)}</h2>
      <span class="cs-badge ${intact ? 'cs-badge-ok' : 'cs-badge-err'}">
        ${intact ? 'VERIFIED: HASH CHAIN & SIGNATURES INTACT' : 'VERIFICATION FAILED: TAMPERING DETECTED'}
      </span>
    </div>
    <div class="cs-grid-3">
      <div class="cs-meta-row"><span>Total Records</span><strong>${currentRecords.length}</strong></div>
      <div class="cs-meta-row"><span>Verified</span><strong style="color:var(--cs-freshness-green);">${validCount}</strong></div>
      <div class="cs-meta-row"><span>Modified / Invalid</span><strong style="color:${failCount ? 'var(--cs-critical-red)' : 'var(--cs-text-primary)'};">${failCount}</strong></div>
    </div>
  `;

  document.getElementById('chain-timeline').innerHTML = currentRecords
    .map((r) => {
      const ok = r.status === 'VERIFIED' || r.status === 'VALID';
      return `
      <div class="cs-timeline-item">
        <span class="cs-timeline-dot" style="background:${ok ? 'var(--cs-freshness-green)' : 'var(--cs-critical-red)'};"></span>
        <div style="flex:1;min-width:0;">
          <div class="cs-row" style="justify-content:space-between;">
            <strong style="font-size:0.82rem;">#${r.sequenceNumber} · ${escapeHtml(r.eventType)}</strong>
            ${statusBadge(r.status)}
          </div>
          <div class="cs-mono" style="color:var(--cs-text-secondary);margin-top:0.15rem;">
            Prev: ${escapeHtml((r.previousEventHash || '').slice(0, 14))}… &rarr; Curr: ${escapeHtml((r.currentEventHash || '').slice(0, 14))}…
          </div>
        </div>
      </div>`;
    })
    .join('');

  document.getElementById('records-table').innerHTML = `
    <table class="cs-table">
      <thead><tr><th>Shipment ID</th><th>Record ID</th><th>Timestamp</th><th>Event Type</th><th>Actor</th><th>Previous Hash</th><th>Current Hash</th><th>Signature</th></tr></thead>
      <tbody>
        ${currentRecords
          .map(
            (r) => `
          <tr>
            <td><span class="cs-code-pill">${escapeHtml(r.shipmentCode)}</span></td>
            <td class="cs-mono">${escapeHtml(r.eventId)}</td>
            <td>${formatDateTime(r.timestamp)}</td>
            <td><strong>${escapeHtml(r.eventType)}</strong></td>
            <td>${escapeHtml(r.actor || 'SYSTEM')}</td>
            <td class="cs-mono">${escapeHtml((r.previousEventHash || '').slice(0, 12))}…</td>
            <td class="cs-mono">${escapeHtml((r.currentEventHash || '').slice(0, 12))}…</td>
            <td>${statusBadge(r.signatureStatus || r.status)}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
  `;
}

selectEl.addEventListener('change', () => loadRecords(false));
document.getElementById('verify-integrity-btn').addEventListener('click', async () => {
  await loadRecords(true);
  const intact = currentRecords.every((r) => r.status === 'VERIFIED' || r.status === 'VALID');
  showAlert(alertEl, intact ? 'All event hashes and Ed25519 signatures verified.' : 'Chain integrity violation detected!', intact ? 'ok' : 'error');
});

document.getElementById('sim-tamper-btn').addEventListener('click', () => {
  if (!currentRecords.length) return;
  const code = selectEl.options[selectEl.selectedIndex]?.dataset?.code || 'CS-1024';
  currentRecords = currentRecords.map((r, idx) =>
    idx === 0 ? { ...r, status: 'MODIFIED_RECORD', signatureStatus: 'INVALID_SIGNATURE' } : r
  );
  renderView(code, false);
  showAlert(alertEl, 'Simulated tampering on Record #1: hash mismatch & invalid signature flagged.', 'error');
});

loadRecords(false);
