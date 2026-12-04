import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, statusBadge, riskBadge, formatDateTime } from '../../../components/badges.js';
import { getQueryParam, showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  await mountAppShell({
    user,
    isDemo: false,
    activePage: 'trust-report.html',
    title: 'Shipment Trust Report',
    subtitle: 'Auditable breakdown of verified events, sensor data provenance, external estimates, and AI predictions.'
  });

  const alertEl = document.getElementById('tr-alert');
  const selectEl = document.getElementById('shipment-select');

  async function loadReport() {
    const res = await apiRequest(`/api/shipments/${selectEl.value}/trust-report`);
    const r = res.data;
    const s = r.shipment;
    const p = r.provenanceSummary;
    const v = r.verification;

    document.getElementById('report-body').innerHTML = `
      <section class="cs-card">
        <div class="cs-card-header">
          <h2 class="cs-card-title">1. Shipment &amp; Provenance Integrity</h2>
          <span class="cs-badge ${v.isChainIntact ? 'cs-badge-ok' : 'cs-badge-err'}">${v.isChainIntact ? 'HASH CHAIN & SIGNATURES VERIFIED' : 'VERIFICATION FAILED'}</span>
        </div>
        <div class="cs-grid-2">
          <div>
            <div class="cs-meta-row"><span>Shipment Code</span><strong class="cs-mono">${escapeHtml(s.shipmentCode)}</strong></div>
            <div class="cs-meta-row"><span>Commodity</span><span>${escapeHtml(s.commodityName)} (${escapeHtml(s.variety)})</span></div>
            <div class="cs-meta-row"><span>Monitoring Mode</span><span>${escapeHtml(r.monitoringMode)}</span></div>
            <div class="cs-meta-row"><span>Route</span><span>${escapeHtml(s.origin.name)} → ${escapeHtml(s.destination.name)}</span></div>
          </div>
          <div>
            <div class="cs-meta-row"><span>Verified System Events</span><strong>${p.verifiedSystemEvents}</strong></div>
            <div class="cs-meta-row"><span>Unverified / Tampered Events</span><strong style="color:${p.unverifiedOrTamperedEvents ? 'var(--cs-red-400)' : 'inherit'}">${p.unverifiedOrTamperedEvents}</strong></div>
            <div class="cs-meta-row"><span>Measured IoT Readings</span><span>${p.measuredIotReadings}</span></div>
            <div class="cs-meta-row"><span>Simulated IoT Readings</span><span>${p.simulatedIotReadings}</span></div>
            <div class="cs-meta-row"><span>External Weather Estimates</span><span>${p.externalWeatherEstimates}</span></div>
            <div class="cs-meta-row"><span>AI-Generated Predictions</span><span>${p.aiGeneratedPredictions}</span></div>
          </div>
        </div>
      </section>

      <section class="cs-card">
        <div class="cs-card-header"><h2 class="cs-card-title">2. Thermal &amp; Alert Summary</h2></div>
        <div class="cs-meta-row"><span>Sensor Readings Available</span><span>${r.sensorAvailability.hasReadings ? `${r.sensorAvailability.readingCount} samples (Min ${r.sensorAvailability.minTempC}°C / Avg ${r.sensorAvailability.avgTempC}°C / Max ${r.sensorAvailability.maxTempC}°C)` : 'None (Sensorless or pending)'}</span></div>
        <div class="cs-meta-row"><span>Alerts Triggered</span><span>${r.alertHistory.length}</span></div>
        <div class="cs-meta-row"><span>Latest Prediction</span><span>${r.predictionHistory[0] ? `${r.predictionHistory[0].remainingShelfLifeHours}h remaining (${riskBadge(r.predictionHistory[0].spoilageRisk)})` : 'None'}</span></div>
      </section>

      <section class="cs-card">
        <div class="cs-card-header"><h2 class="cs-card-title">3. Signed Event History (${v.verificationKeyId})</h2></div>
        <div class="cs-table-wrap">
          <table class="cs-table">
            <thead><tr><th>#</th><th>Event</th><th>Provenance</th><th>Verification</th><th>Timestamp</th><th>SHA-256 Hash</th></tr></thead>
            <tbody>
              ${v.records
                .map(
                  (e) => `
                <tr>
                  <td>${e.sequenceNumber}</td>
                  <td>${escapeHtml(e.eventType)}</td>
                  <td>${escapeHtml(e.provenance)}</td>
                  <td>${statusBadge(e.status)}</td>
                  <td>${formatDateTime(e.timestamp)}</td>
                  <td class="cs-mono">${escapeHtml(e.currentEventHash)}</td>
                </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
    `;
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
    await loadReport();
  }

  selectEl.addEventListener('change', loadReport);
  document.getElementById('print-btn').addEventListener('click', () => window.print());
  init().catch((err) => showAlert(alertEl, err.message, 'error'));
}
