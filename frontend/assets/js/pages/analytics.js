import { getActiveUser, fetchShipments, fetchFacilities } from '../data-service.js';
import { mountAppShell } from '../../../components/shell.js';
import { iconSvg } from '../../../components/icons.js';
import { renderLineChart, renderBarChart, renderDoughnutChart } from '../charts.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'analytics.html',
  title: 'Enterprise Analytics',
  subtitle: 'Fleet freshness performance, spoilage-risk distribution, excursions, and storage utilization.'
});

const [{ shipments }, facilities] = await Promise.all([fetchShipments(), fetchFacilities()]);
let currentRange = '7d';

function renderAnalytics() {
  const totalCap = facilities.reduce((s, f) => s + (f.totalCapacityMt || 0), 0);
  const availCap = facilities.reduce((s, f) => s + (f.availableCapacityMt || 0), 0);
  const usedCap = Math.max(0, totalCap - availCap);

  const shelfVals = shipments.map((s) => s.latestRemainingShelfLifeHours).filter((v) => typeof v === 'number');
  const avgShelf = shelfVals.length ? (shelfVals.reduce((a, b) => a + b, 0) / shelfVals.length).toFixed(1) : '0';
  const completed = shipments.filter((s) => s.status === 'completed').length;
  const excursions = shipments.filter((s) => ['HIGH', 'CRITICAL', 'MODERATE'].includes(s.currentRiskLevel)).length;

  document.getElementById('an-kpis').innerHTML = `
    <article class="cs-card cs-kpi-card accent-teal">
      <div class="cs-kpi-head"><span class="cs-kpi-label">Total Shipments (${currentRange})</span><span class="cs-kpi-icon">${iconSvg('shipments', 16)}</span></div>
      <div class="cs-kpi-value">${shipments.length}</div>
      <div class="cs-kpi-foot"><span>${completed} completed</span></div>
    </article>
    <article class="cs-card cs-kpi-card accent-green">
      <div class="cs-kpi-head"><span class="cs-kpi-label">Avg Est. Shelf Life</span><span class="cs-kpi-icon">${iconSvg('clock', 16)}</span></div>
      <div class="cs-kpi-value">${avgShelf}h</div>
      <div class="cs-kpi-foot"><span>Across active commodities</span></div>
    </article>
    <article class="cs-card cs-kpi-card accent-amber">
      <div class="cs-kpi-head"><span class="cs-kpi-label">Excursion Shipments</span><span class="cs-kpi-icon">${iconSvg('alerts', 16)}</span></div>
      <div class="cs-kpi-value">${excursions}</div>
      <div class="cs-kpi-foot"><span>Require monitoring/action</span></div>
    </article>
    <article class="cs-card cs-kpi-card accent-teal">
      <div class="cs-kpi-head"><span class="cs-kpi-label">Storage Utilization</span><span class="cs-kpi-icon">${iconSvg('coldStorage', 16)}</span></div>
      <div class="cs-kpi-value">${totalCap ? Math.round((usedCap / totalCap) * 100) : 0}%</div>
      <div class="cs-kpi-foot"><span>${usedCap.toFixed(1)} / ${totalCap.toFixed(1)} MT</span></div>
    </article>
  `;

  const mult = currentRange === '90d' ? 4 : currentRange === '30d' ? 2 : 1;
  renderLineChart(document.getElementById('an-line-chart'), {
    labels: ['P1', 'P2', 'P3', 'P4', 'P5', 'P6'],
    yLabel: 'Shipments',
    datasets: [
      { label: 'Shipment Volume', data: [4, 6, 5, 8, 7, 9].map((v) => v * mult), borderColor: '#20D6B0', backgroundColor: 'rgba(32,214,176,0.12)', fill: true, tension: 0.3 },
      { label: 'Temp Excursions', data: [1, 2, 1, 3, 1, 2].map((v) => v * mult), borderColor: '#FFB547', tension: 0.3 }
    ]
  });

  const riskCounts = { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0 };
  const comCounts = {};
  for (const s of shipments) {
    riskCounts[s.currentRiskLevel] = (riskCounts[s.currentRiskLevel] || 0) + 1;
    comCounts[s.commodityName] = (comCounts[s.commodityName] || 0) + 1;
  }

  renderBarChart(document.getElementById('an-bar-chart'), {
    labels: Object.keys(riskCounts),
    data: Object.values(riskCounts),
    label: 'Shipments',
    colors: ['#65D99A', '#FFB547', '#FF626B', '#FF626B']
  });

  renderDoughnutChart(document.getElementById('an-com-chart'), {
    labels: Object.keys(comCounts),
    data: Object.values(comCounts),
    colors: ['#20D6B0', '#65D99A', '#FFB547', '#FF626B', '#9AAEAA']
  });

  renderDoughnutChart(document.getElementById('an-store-chart'), {
    labels: ['Used (MT)', 'Available (MT)'],
    data: [usedCap, availCap],
    colors: ['#243438', '#20D6B0']
  });
}

document.querySelectorAll('#an-time-tabs .cs-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#an-time-tabs .cs-tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentRange = btn.dataset.range;
    renderAnalytics();
  });
});

function triggerDownload(filename, content, mime) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

document.getElementById('dl-csv-btn').addEventListener('click', () => {
  const rows = [
    'ShipmentCode,Commodity,Quantity,Unit,Mode,Status,Risk,RemainingShelfLifeHours',
    ...shipments.map((s) => `${s.shipmentCode},"${s.commodityName}",${s.quantity},${s.unit},${s.monitoringMode},${s.status},${s.currentRiskLevel},${s.latestRemainingShelfLifeHours ?? ''}`)
  ];
  triggerDownload('cold-sight-analytics.csv', rows.join('\n'), 'text/csv');
});

document.getElementById('dl-json-btn').addEventListener('click', () => {
  triggerDownload('cold-sight-analytics.json', JSON.stringify({ generatedAt: new Date().toISOString(), shipments }, null, 2), 'application/json');
});

renderAnalytics();
