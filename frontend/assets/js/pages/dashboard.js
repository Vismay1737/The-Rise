import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml, riskBadge, statusBadge, formatDateTime, provenanceBadge } from '../../components/badges.js';
import { iconSvg, cargoPodSvg } from '../../components/icons.js';
import { renderLineChart, renderDoughnutChart } from '../charts.js';
import { initShipmentMap } from '../map.js';
import { showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'dashboard.html',
    title: 'Cold-Chain Operations Dashboard',
    subtitle: 'Real-time shipment visibility, AI shelf-life posture, and risk alerts.'
  });

  const alertEl = document.getElementById('dash-alert');
  try {
    const res = await apiRequest('/api/analytics/dashboard');
    const data = res.data;
    const k = data.kpis;

    document.getElementById('kpi-grid').innerHTML = `
      <article class="cs-card cs-kpi-card">
        <div class="cs-kpi-top"><span class="cs-kpi-label">Active Shipments</span><span class="cs-kpi-icon">${iconSvg('shipments', 17)}</span></div>
        <div class="cs-kpi-value">${k.activeShipments}</div>
        <div class="cs-kpi-sub">${k.totalShipments} total tracked</div>
      </article>
      <article class="cs-card cs-kpi-card ${k.shipmentsAtRisk ? 'accent-red' : 'accent-green'}">
        <div class="cs-kpi-top"><span class="cs-kpi-label">Shipments at Risk</span><span class="cs-kpi-icon">${iconSvg('alerts', 17)}</span></div>
        <div class="cs-kpi-value" style="color:${k.shipmentsAtRisk ? 'var(--cs-red-400)' : 'var(--cs-green-400)'}">${k.shipmentsAtRisk}</div>
        <div class="cs-kpi-sub">${k.openAlerts} open alert(s)</div>
      </article>
      <article class="cs-card cs-kpi-card accent-amber">
        <div class="cs-kpi-top"><span class="cs-kpi-label">Avg Est. Shelf Life</span><span class="cs-kpi-icon">${iconSvg('clock', 17)}</span></div>
        <div class="cs-kpi-value">${k.avgRemainingShelfLifeHours}h</div>
        <div class="cs-kpi-sub">Physics Q10 + Arrhenius</div>
      </article>
      <article class="cs-card cs-kpi-card accent-green">
        <div class="cs-kpi-top"><span class="cs-kpi-label">Active IoT Devices</span><span class="cs-kpi-icon">${iconSvg('sensor', 17)}</span></div>
        <div class="cs-kpi-value">${k.activeIotDevices}</div>
        <div class="cs-kpi-sub">Telemetry nodes online</div>
      </article>
    `;

    // Cold-Chain Cargo Pods Grid (Glowing Status Cards)
    const podsEl = document.getElementById('pods-grid');
    if (!data.activeShipmentLocations.length) {
      podsEl.innerHTML = '<div class="cs-card cs-empty">No active cargo pods to display.</div>';
    } else {
      podsEl.innerHTML = data.activeShipmentLocations
        .map((s) => {
          const risk = s.currentRiskLevel || 'UNKNOWN';
          const accent =
            risk === 'CRITICAL' || risk === 'HIGH'
              ? 'err'
              : risk === 'MODERATE'
                ? 'warn'
                : s.monitoringMode === 'sensorless'
                  ? 'muted'
                  : 'ok';
          const remH = s.latestRemainingShelfLifeHours ?? 0;
          const pct = Math.max(12, Math.min(98, Math.round((remH / 240) * 100)));
          const pillText = risk === 'CRITICAL' ? 'CRIT' : `${remH}h`;

          return `
            <a class="cs-pod-card glow-${accent}" href="./shipment-details.html?id=${s._id}" style="text-decoration:none;">
              <div class="cs-pod-top">
                <span>${escapeHtml(s.shipmentCode)}</span>
                <span class="cs-pod-action">&rarr;</span>
              </div>
              ${cargoPodSvg({ freshnessPct: pct, statusLabel: pillText, accent })}
              <div class="cs-pod-title">${escapeHtml(s.commodityName)}</div>
              <div class="cs-pod-meta">${escapeHtml(s.origin.name)} &rarr; ${escapeHtml(s.destination.name)}</div>
              <div class="cs-row" style="justify-content:center;margin-top:0.25rem;">
                ${riskBadge(risk)}
                <span class="cs-badge ${s.monitoringMode === 'sensorless' ? 'cs-badge-info' : 'cs-badge-sim'}">
                  ${escapeHtml(s.monitoringMode === 'sensorless' ? 'SENSORLESS' : 'IOT')}
                </span>
              </div>
            </a>
          `;
        })
        .join('');
    }

    // Map
    const map = initShipmentMap('dash-map');
    if (map && typeof window.L !== 'undefined' && data.activeShipmentLocations.length) {
      const bounds = [];
      for (const s of data.activeShipmentLocations) {
        window.L.polyline(
          [
            [s.origin.lat, s.origin.lng],
            [s.destination.lat, s.destination.lng]
          ],
          { color: s.currentRiskLevel === 'CRITICAL' ? '#f87171' : '#34d399', weight: 3.5 }
        )
          .addTo(map)
          .bindPopup(
            `<b>${escapeHtml(s.shipmentCode)}</b> (${escapeHtml(s.commodityName)})<br/>Risk: ${escapeHtml(
              s.currentRiskLevel
            )} | Est. Shelf Life: ${escapeHtml(s.latestRemainingShelfLifeHours ?? '—')}h`
          );
        bounds.push([s.origin.lat, s.origin.lng], [s.destination.lat, s.destination.lng]);
      }
      if (bounds.length) map.fitBounds(bounds, { padding: [25, 25] });
    }

    // Temperature chart
    const readings = data.recentTemperatureSeries || [];
    if (readings.length) {
      renderLineChart(document.getElementById('temp-chart'), {
        labels: readings.map((r) => new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })),
        yLabel: 'Temperature (°C)',
        datasets: [
          {
            label: 'Sensor Temperature (°C)',
            data: readings.map((r) => r.temperatureC),
            borderColor: '#2dd4bf',
            backgroundColor: 'rgba(45, 212, 191, 0.14)',
            tension: 0.3,
            pointRadius: 3,
            fill: true
          }
        ]
      });
    }

    // Commodity chart
    const comEntries = Object.entries(data.commodityDistribution || {});
    if (comEntries.length) {
      renderDoughnutChart(document.getElementById('commodity-chart'), {
        labels: comEntries.map(([name]) => name),
        data: comEntries.map(([, count]) => count),
        colors: ['#2dd4bf', '#10b981', '#f59e0b', '#38bdf8', '#f87171', '#a78bfa']
      });
    }

    // Alerts
    const alertsEl = document.getElementById('recent-alerts');
    if (!data.recentAlerts.length) {
      alertsEl.innerHTML = '<div class="cs-empty">No recent alerts.</div>';
    } else {
      alertsEl.innerHTML = data.recentAlerts
        .slice(0, 5)
        .map(
          (a) => `
          <div class="cs-meta-row" style="flex-direction:column;align-items:stretch;gap:0.35rem;">
            <div class="cs-row" style="justify-content:space-between;">
              <strong style="font-size:0.86rem;color:var(--cs-white);">${escapeHtml(a.title)}</strong>
              ${riskBadge(a.severity === 'WARNING' ? 'MODERATE' : a.severity)}
            </div>
            <div style="font-size:0.78rem;color:var(--cs-text-secondary);display:flex;gap:0.5rem;align-items:center;flex-wrap:wrap;">
              <span class="cs-code-pill">${escapeHtml(a.shipmentId?.shipmentCode || '')}</span>
              ${provenanceBadge(a.dataSource)}
              <span>${formatDateTime(a.createdAt)}</span>
            </div>
          </div>`
        )
        .join('');
    }

    // Activity table
    const actEl = document.getElementById('activity-table');
    if (!data.activeShipmentLocations.length) {
      actEl.innerHTML = '<div class="cs-empty">No active shipments found.</div>';
    } else {
      actEl.innerHTML = `
        <table class="cs-table">
          <thead>
            <tr><th>Code</th><th>Commodity</th><th>Route</th><th>Mode</th><th>Status</th><th>Risk</th><th>Est. Shelf Life</th><th></th></tr>
          </thead>
          <tbody>
            ${data.activeShipmentLocations
              .map(
                (s) => `
              <tr>
                <td><span class="cs-code-pill">${escapeHtml(s.shipmentCode)}</span></td>
                <td><strong>${escapeHtml(s.commodityName)}</strong></td>
                <td>${escapeHtml(s.origin.name)} &rarr; ${escapeHtml(s.destination.name)}</td>
                <td><span class="cs-badge cs-badge-info">${escapeHtml(s.monitoringMode)}</span></td>
                <td>${statusBadge(s.status)}</td>
                <td>${riskBadge(s.currentRiskLevel)}</td>
                <td><strong>${s.latestRemainingShelfLifeHours ?? '—'} h</strong></td>
                <td><a class="cs-btn cs-btn-secondary cs-btn-sm" href="./shipment-details.html?id=${s._id}">Inspect</a></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`;
    }
  } catch (err) {
    showAlert(alertEl, err.message || 'Failed to load dashboard data', 'error');
  }
}
