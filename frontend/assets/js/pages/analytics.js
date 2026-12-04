import { requireAuth, getToken } from '../auth.js';
import { apiRequest, getApiBaseUrl } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml } from '../../components/badges.js';
import { renderBarChart, renderDoughnutChart } from '../charts.js';
import { showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'analytics.html',
    title: 'Cold-Chain Analytics & Reports',
    subtitle: 'Fleet performance, excursion frequency, spoilage risk distribution, and storage utilization.'
  });

  const alertEl = document.getElementById('an-alert');

  async function loadAnalytics() {
    const [dashRes, shipRes] = await Promise.all([
      apiRequest('/api/analytics/dashboard'),
      apiRequest('/api/analytics/shipments')
    ]);
    const d = dashRes.data;
    const s = shipRes.data;

    document.getElementById('an-kpis').innerHTML = `
      <article class="cs-card"><div class="cs-kpi-label">Total Shipments</div><div class="cs-kpi-value">${s.totalShipments}</div></article>
      <article class="cs-card"><div class="cs-kpi-label">Active / Completed</div><div class="cs-kpi-value">${s.activeShipments} / ${s.completedShipments}</div></article>
      <article class="cs-card"><div class="cs-kpi-label">Excursion Alerts</div><div class="cs-kpi-value">${s.temperatureExcursionCount}</div></article>
      <article class="cs-card"><div class="cs-kpi-label">Avg Shelf Life</div><div class="cs-kpi-value">${d.kpis.avgRemainingShelfLifeHours}h</div></article>
    `;

    const riskEntries = Object.entries(d.riskDistribution || {});
    renderBarChart(document.getElementById('risk-chart'), {
      labels: riskEntries.map(([k]) => k),
      data: riskEntries.map(([, v]) => v),
      label: 'Shipments',
      colors: ['#10b981', '#f59e0b', '#ef4444', '#991b1b', '#94a3b8']
    });

    const st = d.storageUtilization;
    renderDoughnutChart(document.getElementById('storage-chart'), {
      labels: ['Used Capacity (MT)', 'Available Capacity (MT)'],
      data: [st.usedCapacityMt, st.availableCapacityMt],
      colors: ['#0b192c', '#10b981']
    });

    document.getElementById('com-stats').innerHTML = `
      <table class="cs-table">
        <thead><tr><th>Commodity</th><th>Shipments</th><th>Total Qty</th><th>High/Critical Risk</th><th>Avg Est. Shelf Life</th></tr></thead>
        <tbody>
          ${s.commodityStats
            .map(
              (c) => `
            <tr>
              <td><strong>${escapeHtml(c.commodity)}</strong></td>
              <td>${c.shipments}</td>
              <td>${c.totalQuantity}</td>
              <td>${c.highRiskCount}</td>
              <td>${c.avgRemainingShelfLifeHours ?? '—'} h</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;
  }

  async function downloadReport(format) {
    const res = await fetch(`${getApiBaseUrl()}/api/analytics/export?format=${format}`, {
      headers: { Authorization: `Bearer ${getToken()}` }
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `cold-sight-report.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  document.getElementById('export-csv').addEventListener('click', () => downloadReport('csv'));
  document.getElementById('export-json').addEventListener('click', () => downloadReport('json'));
  loadAnalytics().catch((err) => showAlert(alertEl, err.message, 'error'));
}
