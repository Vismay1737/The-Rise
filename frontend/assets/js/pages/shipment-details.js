import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, riskBadge, statusBadge, provenanceBadge, formatDateTime } from '../../../components/badges.js';
import { initShipmentMap, plotRouteAndPoints } from '../map.js';
import { getQueryParam, showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  await mountAppShell({
    user,
    isDemo: false,
    activePage: 'shipments.html',
    title: 'Shipment Details',
    subtitle: 'End-to-end operational overview, AI shelf-life state, GPS trajectory, and event timeline.'
  });

  const alertEl = document.getElementById('detail-alert');
  let shipmentId = getQueryParam('id');

  async function resolveShipmentId() {
    if (shipmentId) return shipmentId;
    const listRes = await apiRequest('/api/shipments?limit=1');
    return listRes.data?.[0]?._id || null;
  }

  async function loadDetails() {
    shipmentId = await resolveShipmentId();
    if (!shipmentId) {
      showAlert(alertEl, 'No shipments found.', 'warn');
      return;
    }

    const [detailRes, timelineRes] = await Promise.all([
      apiRequest(`/api/shipments/${shipmentId}`),
      apiRequest(`/api/shipments/${shipmentId}/timeline`)
    ]);

    const { shipment: s, latestLocation, latestPrediction, latestRecommendation, openAlertsCount } =
      detailRes.data;

    document.getElementById('quick-links').innerHTML = `
      <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./monitoring.html?id=${s._id}">Live Monitoring</a>
      <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./predictions.html?id=${s._id}">AI Predictions &amp; VoI</a>
      <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./routing.html?id=${s._id}">Freshness Routing</a>
      <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./pricing.html?id=${s._id}">Dynamic Pricing</a>
      <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./records.html?id=${s._id}">Verify Hash Chain</a>
      <a class="cs-btn cs-btn-sm" href="./trust-report.html?id=${s._id}">Shipment Trust Report</a>
    `;

    document.getElementById('summary-card').innerHTML = `
      <div class="cs-card-header">
        <h2 class="cs-card-title">${escapeHtml(s.shipmentCode)} — ${escapeHtml(s.commodityName)}</h2>
        ${statusBadge(s.status)}
      </div>
      <div class="cs-meta-row"><span>Quantity</span><span>${s.quantity} ${escapeHtml(s.unit)}</span></div>
      <div class="cs-meta-row"><span>Monitoring Mode</span><span><span class="cs-badge cs-badge-info">${escapeHtml(s.monitoringMode)}</span></span></div>
      <div class="cs-meta-row"><span>Target Temp</span><span>${s.storageConfig.targetTempC}°C</span></div>
      <div class="cs-meta-row"><span>Origin</span><span>${escapeHtml(s.origin.name)}</span></div>
      <div class="cs-meta-row"><span>Destination</span><span>${escapeHtml(s.destination.name)}</span></div>
      <div class="cs-meta-row"><span>Expected Arrival</span><span>${formatDateTime(s.expectedArrivalAt)} (Delay: ${s.delayMinutes}m)</span></div>
      <div class="cs-meta-row"><span>Open Alerts</span><span>${openAlertsCount}</span></div>
    `;

    if (latestPrediction) {
      document.getElementById('prediction-card').innerHTML = `
        <div class="cs-card-header">
          <h2 class="cs-card-title">AI Shelf-Life &amp; Risk Estimate</h2>
          ${riskBadge(latestPrediction.spoilageRisk)}
        </div>
        <div class="cs-meta-row"><span>Est. Remaining Shelf Life</span><strong>${latestPrediction.remainingShelfLifeHours} h (${latestPrediction.uncertaintyHours.lower}–${latestPrediction.uncertaintyHours.upper} h)</strong></div>
        <div class="cs-meta-row"><span>Confidence / Source</span><span>${escapeHtml(latestPrediction.confidence)} · ${provenanceBadge(latestPrediction.dataSource)}</span></div>
        <div class="cs-meta-row"><span>Model</span><span>${escapeHtml(latestPrediction.modelType)}</span></div>
        <div class="cs-meta-row"><span>Recommended Action</span><span>${escapeHtml(latestRecommendation?.recommendedAction || latestPrediction.recommendedAction)}</span></div>
        <div class="cs-alert cs-alert-warn" style="margin-top:0.75rem;margin-bottom:0;font-size:0.78rem;">
          ${escapeHtml(latestPrediction.foodSafetyDisclaimer)}
        </div>
      `;
    } else {
      document.getElementById('prediction-card').innerHTML =
        '<div class="cs-empty">No AI prediction generated yet. Click "Run AI Prediction Now".</div>';
    }

    document.getElementById('upd-status').value = s.status;
    document.getElementById('upd-delay').value = s.delayMinutes || 0;

    if (latestLocation) {
      document.getElementById('loc-source-badge').innerHTML = provenanceBadge(latestLocation.locationSource);
    }

    const map = initShipmentMap('detail-map');
    plotRouteAndPoints(map, {
      origin: s.origin,
      destination: s.destination,
      locations: timelineRes.data.locations || []
    });

    const events = timelineRes.data.events || [];
    document.getElementById('timeline-box').innerHTML = events.length
      ? `<table class="cs-table">
          <thead><tr><th>#</th><th>Event Type</th><th>Provenance</th><th>Integrity</th><th>Timestamp</th><th>Hash</th></tr></thead>
          <tbody>
            ${events
              .map(
                (e) => `
              <tr>
                <td>${e.sequenceNumber}</td>
                <td><strong>${escapeHtml(e.eventType)}</strong></td>
                <td>${provenanceBadge(e.provenance)}</td>
                <td>${statusBadge(e.status)}</td>
                <td>${formatDateTime(e.timestamp)}</td>
                <td class="cs-mono">${escapeHtml(e.currentEventHash.slice(0, 16))}…</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<div class="cs-empty">No events logged yet.</div>';
  }

  document.getElementById('status-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiRequest(`/api/shipments/${shipmentId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: document.getElementById('upd-status').value,
          delayMinutes: Number(document.getElementById('upd-delay').value)
        })
      });
      showAlert(alertEl, 'Shipment updated and event appended to secure chain.', 'ok');
      loadDetails();
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  document.getElementById('run-ai-btn').addEventListener('click', async () => {
    try {
      await apiRequest('/api/predictions', {
        method: 'POST',
        body: JSON.stringify({ shipmentId })
      });
      showAlert(alertEl, 'AI shelf-life and risk prediction refreshed.', 'ok');
      loadDetails();
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  loadDetails().catch((err) => showAlert(alertEl, err.message, 'error'));
}
