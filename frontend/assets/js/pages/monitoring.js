import { getActiveUser, fetchShipments, fetchReadingsForShipment } from '../data-service.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, provenanceBadge, statusBadge, formatDateTime } from '../../../components/badges.js';
import { iconSvg } from '../../../components/icons.js';
import { renderLineChart } from '../charts.js';
import { getQueryParam } from '../ui.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'monitoring.html',
  title: 'Live Monitoring',
  subtitle: 'Sensor telemetry, thermal threshold bands, cooling recovery, and provenance separation.'
});

const { shipments } = await fetchShipments();
const selectEl = document.getElementById('mon-ship-select');
selectEl.innerHTML = shipments
  .map((s) => `<option value="${escapeHtml(s.shipmentCode)}">${escapeHtml(s.shipmentCode)} — ${escapeHtml(s.commodityName)} (${escapeHtml(s.monitoringMode)})</option>`)
  .join('');

const qCode = getQueryParam('code');
if (qCode && shipments.some((s) => s.shipmentCode === qCode)) selectEl.value = qCode;

async function renderMonitoring() {
  const s = shipments.find((item) => item.shipmentCode === selectEl.value) || shipments[0];
  if (!s) return;

  const { readings, summary } = await fetchReadingsForShipment(s);
  const latest = readings[readings.length - 1];
  const provSource =
    s.monitoringMode === 'sensorless'
      ? 'EXTERNAL_ESTIMATE'
      : latest?.dataSource || s.dataSource || 'IOT_SIMULATED';

  document.getElementById('mon-status-badges').innerHTML = `
    ${statusBadge(s.status)}
    <span class="cs-badge cs-badge-muted">${escapeHtml(s.currentLocation?.label || s.origin?.name)}</span>
  `;
  document.getElementById('mon-provenance-pill').innerHTML = provenanceBadge(provSource);
  document.getElementById('mon-temp-badge').innerHTML = provenanceBadge(provSource);
  document.getElementById('mon-hum-badge').innerHTML = provenanceBadge(provSource);

  const curTemp = latest?.temperatureC ?? s.currentTempC ?? '—';
  const curHum = latest?.humidityPct ?? s.currentHumidityPct ?? '—';

  document.getElementById('mon-sensor-cards').innerHTML = `
    <article class="cs-card cs-kpi-card accent-red">
      <div class="cs-kpi-head"><span class="cs-kpi-label">${s.monitoringMode === 'sensorless' ? 'Est. Exposure Temp' : 'Temperature'}</span><span class="cs-kpi-icon">${iconSvg('monitoring', 15)}</span></div>
      <div class="cs-kpi-value">${curTemp}°C</div>
      <div class="cs-kpi-foot"><span>Target ${s.targetTempRange?.min ?? 0}–${s.targetTempRange?.max ?? 13}°C</span></div>
    </article>
    <article class="cs-card cs-kpi-card accent-teal">
      <div class="cs-kpi-head"><span class="cs-kpi-label">Humidity</span><span class="cs-kpi-icon">${iconSvg('droplets', 15)}</span></div>
      <div class="cs-kpi-value">${curHum}%</div>
      <div class="cs-kpi-foot"><span>${s.monitoringMode === 'sensorless' ? 'Ambient estimate' : 'DHT22 RH'}</span></div>
    </article>
    <article class="cs-card cs-kpi-card accent-green">
      <div class="cs-kpi-head"><span class="cs-kpi-label">Sensor Connectivity</span><span class="cs-kpi-icon">${iconSvg('cpu', 15)}</span></div>
      <div class="cs-kpi-value" style="font-size:1.35rem;text-transform:capitalize;">${escapeHtml(summary.connectivity)}</div>
      <div class="cs-kpi-foot"><span>Mode: ${escapeHtml(s.monitoringMode)}</span></div>
    </article>
    <article class="cs-card cs-kpi-card">
      <div class="cs-kpi-head"><span class="cs-kpi-label">Last Reading</span><span class="cs-kpi-icon">${iconSvg('clock', 15)}</span></div>
      <div class="cs-kpi-value" style="font-size:1.05rem;">${formatDateTime(summary.lastReceivedAt || s.updatedAt)}</div>
      <div class="cs-kpi-foot"><span>${readings.length} samples</span></div>
    </article>
    <article class="cs-card cs-kpi-card ${summary.excursionCount ? 'accent-amber' : 'accent-green'}">
      <div class="cs-kpi-head"><span class="cs-kpi-label">Excursion Count</span><span class="cs-kpi-icon">${iconSvg('alerts', 15)}</span></div>
      <div class="cs-kpi-value" style="color:${summary.excursionCount ? 'var(--cs-warning-amber)' : 'var(--cs-freshness-green)'}">${summary.excursionCount}</div>
      <div class="cs-kpi-foot"><span>${summary.doorOpenCount} door event(s)</span></div>
    </article>
  `;

  const minOpt = s.targetTempRange?.min ?? 10;
  const maxOpt = s.targetTempRange?.max ?? 13;
  document.getElementById('mon-temp-band-label').textContent = `Recommended Band: ${minOpt}°C – ${maxOpt}°C`;

  const labels = readings.map((r) => new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));

  renderLineChart(document.getElementById('mon-temp-chart'), {
    labels,
    yLabel: 'Temp (°C)',
    datasets: [
      {
        label: s.monitoringMode === 'sensorless' ? 'Estimated Exposure (°C)' : 'Cargo Temperature (°C)',
        data: readings.map((r) => r.temperatureC),
        borderColor: '#FF626B',
        backgroundColor: 'rgba(255, 98, 107, 0.14)',
        tension: 0.28,
        fill: true
      },
      { label: `Upper Threshold (${maxOpt}°C)`, data: readings.map(() => maxOpt), borderColor: '#FFB547', borderDash: [5, 5], pointRadius: 0 },
      { label: `Lower Threshold (${minOpt}°C)`, data: readings.map(() => minOpt), borderColor: '#65D99A', borderDash: [5, 5], pointRadius: 0 }
    ]
  });

  renderLineChart(document.getElementById('mon-hum-chart'), {
    labels,
    yLabel: 'Humidity (%)',
    datasets: [
      {
        label: 'Relative Humidity (%)',
        data: readings.map((r) => r.humidityPct ?? 85),
        borderColor: '#20D6B0',
        backgroundColor: 'rgba(32, 214, 176, 0.12)',
        tension: 0.28,
        fill: true
      }
    ]
  });

  const recStatus = summary.coolingRecoveryStatus || 'STABLE';
  document.getElementById('mon-cooler-card').innerHTML = `
    <div class="cs-card-header">
      <h2 class="cs-card-title">Estimated Cooling Recovery Indicator</h2>
      <span class="cs-badge ${recStatus === 'STABLE' ? 'cs-badge-ok' : 'cs-badge-warn'}">${escapeHtml(recStatus)}</span>
    </div>
    <div class="cs-meta-row"><span>Recovery Trend</span><strong>${recStatus === 'RECOVERING' ? 'Pulling down toward setpoint' : 'Maintaining target envelope'}</strong></div>
    <div class="cs-meta-row"><span>Door-Open Events</span><span>${summary.doorOpenCount}</span></div>
    <div class="cs-meta-row"><span>Data Provenance</span><span>${provenanceBadge(provSource)}</span></div>
    <div class="cs-alert cs-alert-info" style="margin-top:0.75rem;font-size:0.77rem;">
      ${
        s.monitoringMode === 'sensorless'
          ? 'Sensorless Mode: External weather estimates are NOT internal cargo temperature measurements.'
          : 'Estimated cooling-performance indicator derived from cargo temperature telemetry; not direct compressor telemetry.'
      }
    </div>
  `;

  document.getElementById('mon-timeline').innerHTML = [...readings]
    .reverse()
    .map(
      (r) => `
    <div class="cs-timeline-item">
      <span class="cs-timeline-dot" style="background:${r.temperatureC > maxOpt ? 'var(--cs-critical-red)' : 'var(--cs-freshness-green)'};"></span>
      <div style="flex:1;">
        <div class="cs-row" style="justify-content:space-between;">
          <strong style="font-size:0.81rem;">${r.temperatureC}°C · ${r.humidityPct ?? '—'}% RH ${r.doorOpen ? '(Door Open)' : ''}</strong>
          <span style="font-size:0.72rem;color:var(--cs-text-muted);">${formatDateTime(r.recordedAt)}</span>
        </div>
        <div style="margin-top:0.2rem;">${provenanceBadge(r.dataSource)}</div>
      </div>
    </div>`
    )
    .join('');
}

selectEl.addEventListener('change', renderMonitoring);
document.getElementById('mon-refresh-btn').addEventListener('click', renderMonitoring);
renderMonitoring();
setInterval(() => {
  if (!document.hidden) renderMonitoring();
}, 10000);
