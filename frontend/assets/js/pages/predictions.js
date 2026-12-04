import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml, riskBadge, provenanceBadge, formatDateTime } from '../../components/badges.js';
import { getQueryParam, showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'predictions.html',
    title: 'AI Shelf-Life & Decision Support',
    subtitle: 'Physics-based Q10/Arrhenius degradation, Value of Information (VoI), and estimated cooler health.'
  });

  const alertEl = document.getElementById('pred-alert');
  const selectEl = document.getElementById('shipment-select');

  async function init() {
    const res = await apiRequest('/api/shipments');
    const list = res.data || [];
    if (!list.length) {
      showAlert(alertEl, 'No shipments found.', 'warn');
      return;
    }
    selectEl.innerHTML = list
      .map((s) => `<option value="${s._id}">${s.shipmentCode} — ${s.commodityName} (${s.monitoringMode})</option>`)
      .join('');
    const qId = getQueryParam('id');
    if (qId && list.some((s) => s._id === qId)) selectEl.value = qId;
    await loadShipmentIntel(selectEl.value);
  }

  async function loadShipmentIntel(id) {
    const [predRes, voiRes, coolerRes] = await Promise.all([
      apiRequest(`/api/shipments/${id}/predictions`),
      apiRequest(`/api/shipments/${id}/voi`),
      apiRequest(`/api/shipments/${id}/cooler-health`)
    ]);

    const preds = predRes.data || [];
    const latest = preds[0];
    const voi = voiRes.data;
    const cooler = coolerRes.data;

    document.getElementById('latest-pred-card').innerHTML = latest
      ? `
      <div class="cs-card-header"><h2 class="cs-card-title">Shelf-Life Forecast</h2>${riskBadge(latest.spoilageRisk)}</div>
      <div class="cs-kpi-value">${latest.remainingShelfLifeHours} h</div>
      <div style="font-size:0.82rem;color:var(--cs-text-secondary);margin-bottom:0.6rem;">
        Interval: ${latest.uncertaintyHours.lower}–${latest.uncertaintyHours.upper} h · Confidence: <strong>${escapeHtml(latest.confidence)}</strong>
      </div>
      <div class="cs-meta-row"><span>Model</span><span>${escapeHtml(latest.modelType)}</span></div>
      <div class="cs-meta-row"><span>Data Source</span><span>${provenanceBadge(latest.dataSource)}</span></div>
      <div class="cs-meta-row"><span>Factors</span><span>${escapeHtml(latest.mainFactors.join('; '))}</span></div>
      <div class="cs-alert cs-alert-warn" style="margin-top:0.75rem;margin-bottom:0;font-size:0.76rem;">
        ${escapeHtml(latest.foodSafetyDisclaimer)}
      </div>`
      : '<div class="cs-empty">No prediction yet.</div>';

    document.getElementById('voi-card').innerHTML = `
      <div class="cs-card-header"><h2 class="cs-card-title">Value of Information (VoI)</h2>${riskBadge(voi.inspectionPriority === 'HIGH' ? 'HIGH' : voi.inspectionPriority === 'MEDIUM' ? 'MODERATE' : 'LOW')}</div>
      <div class="cs-meta-row"><span>Uncertainty Width</span><span>${voi.currentUncertaintyHours} h</span></div>
      <div class="cs-meta-row"><span>Suggested Check</span><span>${escapeHtml(voi.suggestedMeasurement)}</span></div>
      <div class="cs-meta-row"><span>Expected Improvement</span><span>${escapeHtml(voi.expectedDecisionImprovement)}</span></div>
      <div class="cs-meta-row"><span>Missing Info</span><span>${escapeHtml((voi.missingInfo || []).join(', ') || 'None')}</span></div>
    `;

    document.getElementById('cooler-card').innerHTML = `
      <div class="cs-card-header"><h2 class="cs-card-title">Est. Cooler Health</h2><span class="cs-badge cs-badge-info">${escapeHtml(cooler.status)}</span></div>
      <div class="cs-meta-row"><span>Warning Events</span><span>${cooler.warningEvents ?? 0}</span></div>
      <div class="cs-meta-row"><span>Avg Recovery</span><span>${cooler.avgRecoveryMinutes != null ? `${cooler.avgRecoveryMinutes} min` : 'N/A'}</span></div>
      <div class="cs-meta-row"><span>Guidance</span><span>${escapeHtml(cooler.maintenanceRecommendation)}</span></div>
      <div style="font-size:0.75rem;color:var(--cs-text-muted);margin-top:0.6rem;">
        Estimated cooling-performance indicator derived from cargo telemetry; not direct compressor telemetry.
      </div>
    `;

    document.getElementById('pred-history').innerHTML = preds.length
      ? `<table class="cs-table">
          <thead><tr><th>Time</th><th>Remaining</th><th>Uncertainty</th><th>Risk</th><th>Confidence</th><th>Source</th><th>Action</th></tr></thead>
          <tbody>
            ${preds
              .map(
                (p) => `
              <tr>
                <td>${formatDateTime(p.createdAt)}</td>
                <td><strong>${p.remainingShelfLifeHours} h</strong></td>
                <td>${p.uncertaintyHours.lower}–${p.uncertaintyHours.upper} h</td>
                <td>${riskBadge(p.spoilageRisk)}</td>
                <td>${escapeHtml(p.confidence)}</td>
                <td>${provenanceBadge(p.dataSource)}</td>
                <td>${escapeHtml(p.recommendedAction)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<div class="cs-empty">No prediction runs recorded.</div>';
  }

  selectEl.addEventListener('change', () => loadShipmentIntel(selectEl.value));
  document.getElementById('run-pred-btn').addEventListener('click', async () => {
    try {
      await apiRequest('/api/predictions', {
        method: 'POST',
        body: JSON.stringify({ shipmentId: selectEl.value })
      });
      showAlert(alertEl, 'AI prediction completed.', 'ok');
      loadShipmentIntel(selectEl.value);
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  init().catch((err) => showAlert(alertEl, err.message, 'error'));
}
