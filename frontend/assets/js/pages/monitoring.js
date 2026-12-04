import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml, provenanceBadge, formatDateTime } from '../../components/badges.js';
import { renderLineChart } from '../charts.js';
import { getQueryParam, showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'monitoring.html',
    title: 'IoT & Sensorless Monitoring',
    subtitle: 'Strict separation between measured/simulated IoT telemetry and external weather exposure estimates.'
  });

  const alertEl = document.getElementById('mon-alert');
  const selectEl = document.getElementById('shipment-select');

  async function init() {
    const listRes = await apiRequest('/api/shipments');
    const shipments = listRes.data || [];
    if (!shipments.length) {
      showAlert(alertEl, 'No shipments available to monitor.', 'warn');
      return;
    }

    selectEl.innerHTML = shipments
      .map((s) => `<option value="${s._id}">${s.shipmentCode} — ${s.commodityName} (${s.monitoringMode})</option>`)
      .join('');

    const qId = getQueryParam('id');
    if (qId && shipments.some((s) => s._id === qId)) {
      selectEl.value = qId;
    }

    await loadMonitoring(selectEl.value);
  }

  async function loadMonitoring(shipmentId) {
    const [readRes, envRes] = await Promise.all([
      apiRequest(`/api/shipments/${shipmentId}/readings`),
      apiRequest(`/api/shipments/${shipmentId}/environment`)
    ]);

    const { summary, readings } = readRes.data;
    const latest = readings[readings.length - 1];

    document.getElementById('mon-kpis').innerHTML = `
      <article class="cs-card cs-kpi-card"><div class="cs-kpi-top"><span class="cs-kpi-label">Latest IoT Temp</span></div><div class="cs-kpi-value">${latest ? `${latest.temperatureC}°C` : 'N/A'}</div></article>
      <article class="cs-card cs-kpi-card accent-green"><div class="cs-kpi-top"><span class="cs-kpi-label">Connectivity</span></div><div class="cs-kpi-value" style="font-size:1.3rem;">${escapeHtml(summary.connectivity)}</div></article>
      <article class="cs-card cs-kpi-card accent-amber"><div class="cs-kpi-top"><span class="cs-kpi-label">Cooling Recovery</span></div><div class="cs-kpi-value" style="font-size:1.2rem;">${escapeHtml(summary.coolingRecoveryStatus)}</div></article>
      <article class="cs-card cs-kpi-card accent-red"><div class="cs-kpi-top"><span class="cs-kpi-label">Excursions / Door Opens</span></div><div class="cs-kpi-value">${summary.excursionCount} / ${summary.doorOpenCount}</div></article>
    `;

    document.getElementById('iot-source-badge').innerHTML = latest
      ? provenanceBadge(latest.dataSource)
      : '<span class="cs-badge cs-badge-muted">NO IOT READINGS</span>';

    if (readings.length) {
      renderLineChart(document.getElementById('iot-chart'), {
        labels: readings.map((r) => new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
        yLabel: '°C / % RH',
        datasets: [
          {
            label: 'Temperature (°C)',
            data: readings.map((r) => r.temperatureC),
            borderColor: '#f87171',
            backgroundColor: 'rgba(248, 113, 113, 0.12)',
            tension: 0.28,
            fill: true
          },
          {
            label: 'Humidity (%)',
            data: readings.map((r) => r.humidityPct),
            borderColor: '#38bdf8',
            tension: 0.28
          }
        ]
      });
    }

    document.getElementById('readings-table').innerHTML = readings.length
      ? `<table class="cs-table">
          <thead><tr><th>Timestamp</th><th>Temp</th><th>Humidity</th><th>Door Open</th><th>Source</th></tr></thead>
          <tbody>
            ${[...readings]
              .reverse()
              .slice(0, 20)
              .map(
                (r) => `
              <tr>
                <td>${formatDateTime(r.recordedAt)}</td>
                <td><strong>${r.temperatureC}°C</strong></td>
                <td>${r.humidityPct ?? '—'}%</td>
                <td>${r.doorOpen === true ? '<span class="cs-badge cs-badge-warn">OPEN</span>' : 'Closed'}</td>
                <td>${provenanceBadge(r.dataSource)}</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`
      : '<div class="cs-empty">No IoT sensor readings recorded for this shipment.</div>';

    const envList = envRes.data.estimates || [];
    document.getElementById('env-panel').innerHTML = envList.length
      ? `
        <div class="cs-alert cs-alert-info" style="font-size:0.8rem;">${escapeHtml(envRes.data.disclaimer)}</div>
        ${[...envList]
          .reverse()
          .slice(0, 5)
          .map(
            (e) => `
          <div class="cs-meta-row" style="flex-direction:column;gap:0.25rem;">
            <div class="cs-row" style="justify-content:space-between;">
              <strong>Ambient: ${e.ambientTempC}°C → Est. Cargo Exposure: ${e.estimatedCargoExposureTempC}°C</strong>
              ${provenanceBadge(e.dataSource)}
            </div>
            <div style="font-size:0.8rem;color:var(--cs-text-secondary);">
              ${escapeHtml(e.weatherCondition)} · Delay ${e.trafficDelayMinutes}m · ${formatDateTime(e.recordedAt)}
            </div>
          </div>`
          )
          .join('')}`
      : '<div class="cs-empty">No sensorless weather estimates fetched yet. Click "Fetch Sensorless Weather Estimate".</div>';
  }

  selectEl.addEventListener('change', () => loadMonitoring(selectEl.value));
  document.getElementById('refresh-mon-btn').addEventListener('click', () => loadMonitoring(selectEl.value));
  document.getElementById('refresh-wx-btn').addEventListener('click', async () => {
    try {
      await apiRequest(`/api/shipments/${selectEl.value}/environment/refresh`, { method: 'POST' });
      showAlert(alertEl, 'External weather estimate and sensorless exposure prediction updated.', 'ok');
      loadMonitoring(selectEl.value);
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  init().catch((err) => showAlert(alertEl, err.message, 'error'));
}
