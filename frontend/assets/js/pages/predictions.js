import { getActiveUser, fetchShipments, fetchReadingsForShipment } from '../data-service.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, riskBadge, provenanceBadge } from '../../../components/badges.js';
import { renderLineChart } from '../charts.js';
import { getQueryParam } from '../ui.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'predictions.html',
  title: 'AI Freshness & Shelf-Life Predictions',
  subtitle: 'Physics-grounded remaining shelf life, uncertainty intervals, and decision support.'
});

const { shipments } = await fetchShipments();
const selectEl = document.getElementById('pred-ship-select');
selectEl.innerHTML = shipments
  .map((s) => `<option value="${escapeHtml(s.shipmentCode)}">${escapeHtml(s.shipmentCode)} — ${escapeHtml(s.commodityName)}</option>`)
  .join('');

const qCode = getQueryParam('code');
if (qCode && shipments.some((s) => s.shipmentCode === qCode)) selectEl.value = qCode;

async function renderPrediction() {
  const s = shipments.find((item) => item.shipmentCode === selectEl.value) || shipments[0];
  if (!s) return;

  const { readings, summary } = await fetchReadingsForShipment(s);
  const rem = s.latestRemainingShelfLifeHours ?? 36;
  const base = s.baselineShelfLifeHours || 96;
  const relErr = s.monitoringMode === 'sensorless' ? 0.28 : 0.14;
  const low = Math.max(0, Math.round(rem * (1 - relErr)));
  const high = Math.min(base, Math.round(rem * (1 + relErr)));
  const confidence = s.monitoringMode === 'sensorless' ? 'LOW' : summary.excursionCount > 2 ? 'MEDIUM' : 'HIGH';

  document.getElementById('pred-overview').innerHTML = `
    <div class="cs-card-header">
      <h2 class="cs-card-title">Freshness Overview — ${escapeHtml(s.shipmentCode)}</h2>
      ${riskBadge(s.currentRiskLevel)}
    </div>
    <div class="cs-kpi-value" style="margin-bottom:0.25rem;">${rem} hours remaining</div>
    <div style="font-size:0.8rem;color:var(--cs-text-secondary);margin-bottom:0.85rem;">
      Uncertainty Interval: <strong>${low} – ${high} hrs</strong> · Confidence: <strong>${confidence}</strong>
    </div>
    <div class="cs-meta-row"><span>Commodity Profile</span><span>${escapeHtml(s.commodityName)} (${s.targetTempRange?.min ?? 0}–${s.targetTempRange?.max ?? 13}°C)</span></div>
    <div class="cs-meta-row"><span>Data Provenance</span><span>${provenanceBadge(s.monitoringMode === 'sensorless' ? 'EXTERNAL_ESTIMATE' : 'IOT_SIMULATED')}</span></div>
    <div class="cs-alert cs-alert-warn" style="margin-top:0.8rem;font-size:0.76rem;">
      Quality degradation estimate only. Do NOT use AI freshness predictions alone to certify food safety.
    </div>
  `;

  const urgent = ['HIGH', 'CRITICAL'].includes(s.currentRiskLevel);
  const actionTitle = urgent
    ? 'Recommended Action: Prioritize Delivery'
    : s.currentRiskLevel === 'MODERATE'
      ? 'Recommended Action: Inspect Cargo at Checkpoint'
      : 'Recommended Action: Continue Standard Monitoring';
  const reason = urgent
    ? 'Elevated temperature exposure and transit delay may accelerate quality degradation.'
    : s.currentRiskLevel === 'MODERATE'
      ? 'Estimated thermal exposure exceeds target envelope; verify internal cargo temperature.'
      : 'Thermal trajectory and humidity remain within target commodity profile.';

  document.getElementById('pred-action-card').innerHTML = `
    <div class="cs-card-header">
      <h2 class="cs-card-title">${actionTitle}</h2>
      <span class="cs-badge ${urgent ? 'cs-badge-err' : 'cs-badge-ok'}">${urgent ? 'HIGH URGENCY' : 'ROUTINE'}</span>
    </div>
    <p style="margin:0 0 0.75rem;font-size:0.86rem;color:var(--cs-text-primary);"><strong>Reason:</strong> ${reason}</p>
    <div class="cs-meta-row"><span>Supporting Factors</span><span>${summary.excursionCount} excursion(s), ${s.delayMinutes || 0}m delay</span></div>
    <div class="cs-meta-row"><span>Confidence</span><span>${confidence}</span></div>
    <div class="cs-meta-row"><span>Next Step</span><span>${urgent ? 'Alert fleet driver & reserve nearest cold storage' : 'Maintain current cooling setpoint'}</span></div>
    <div class="cs-row" style="margin-top:0.85rem;">
      <a class="cs-btn cs-btn-sm" href="./routing.html">Compare Routes</a>
      <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./marketplace.html">Find Cold Storage</a>
    </div>
  `;

  // Shelf-life decay & uncertainty chart
  const labels = ['T-6h', 'T-4h', 'T-2h', 'Now', '+4h', '+8h', '+12h'];
  const decayStep = urgent ? 6.5 : 2.5;
  const estCurve = [rem + decayStep * 3, rem + decayStep * 2, rem + decayStep, rem, Math.max(0, rem - decayStep), Math.max(0, rem - decayStep * 2), Math.max(0, rem - decayStep * 3)];

  renderLineChart(document.getElementById('pred-chart'), {
    labels,
    yLabel: 'Remaining Hours',
    datasets: [
      { label: 'Estimated Remaining Shelf Life (h)', data: estCurve, borderColor: '#20D6B0', backgroundColor: 'rgba(32,214,176,0.12)', fill: true, tension: 0.3 },
      { label: 'Upper Uncertainty Bound', data: estCurve.map((v) => Math.min(base, Math.round(v * (1 + relErr)))), borderColor: '#65D99A', borderDash: [4, 4], pointRadius: 0 },
      { label: 'Lower Uncertainty Bound', data: estCurve.map((v) => Math.max(0, Math.round(v * (1 - relErr)))), borderColor: '#FFB547', borderDash: [4, 4], pointRadius: 0 }
    ]
  });

  const factors = [
    { name: 'Temperature Exposure', val: `${s.currentTempC ?? '—'}°C`, note: `${summary.excursionCount} excursion intervals`, accent: summary.excursionCount ? 'accent-red' : 'accent-green' },
    { name: 'Humidity', val: `${s.currentHumidityPct ?? '—'}%`, note: 'Moisture stress check', accent: 'accent-teal' },
    { name: 'Transportation Delay', val: `${s.delayMinutes || 0} min`, note: 'Added thermal dwell time', accent: (s.delayMinutes || 0) > 30 ? 'accent-amber' : 'accent-green' },
    { name: 'Commodity Sensitivity', val: s.commodityName === 'Fresh Fish' ? 'High (Q10=3.0)' : 'Moderate', note: `Baseline ${base}h`, accent: 'accent-amber' },
    { name: 'Historical Conditions', val: `${readings.length} samples`, note: s.monitoringMode === 'sensorless' ? 'Weather fallback' : 'Continuous log', accent: 'accent-teal' }
  ];

  document.getElementById('pred-factors-grid').innerHTML = factors
    .map(
      (f) => `
    <article class="cs-card cs-kpi-card ${f.accent}">
      <span class="cs-kpi-label">${f.name}</span>
      <div class="cs-kpi-value" style="font-size:1.25rem;">${escapeHtml(f.val)}</div>
      <div style="font-size:0.75rem;color:var(--cs-text-secondary);">${escapeHtml(f.note)}</div>
    </article>`
    )
    .join('');
}

selectEl.addEventListener('change', renderPrediction);
renderPrediction();
