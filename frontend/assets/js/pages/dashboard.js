import { getActiveUser, fetchShipments, fetchReadingsForShipment, getDemoActivity } from '../data-service.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, provenanceBadge, formatDateTime } from '../../../components/badges.js';
import { commodityGlyph, sparklineSvg } from '../../../components/icons.js';
import { renderLineChart } from '../charts.js';
import { initShipmentMap, plotRouteAndPoints, fitMapBounds } from '../map.js';

function greetingPrefix() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 18) return 'Good afternoon';
  return 'Good evening';
}

const { user, isDemo } = await getActiveUser();
let allShipments = [];
let searchQuery = '';

await mountAppShell({
  user,
  isDemo,
  activePage: 'dashboard.html',
  title: `${greetingPrefix()}, ${user.name.split(' ')[0]}`,
  subtitle: 'Cold-chain operations overview.',
  onSearch: (q) => {
    searchQuery = q.toLowerCase();
    renderSparkCards();
    renderWatchlist();
  }
});

const shipRes = await fetchShipments();
allShipments = shipRes.shipments;

const atRiskCount = allShipments.filter((s) => ['HIGH', 'CRITICAL', 'MODERATE'].includes(s.currentRiskLevel)).length;
const shelfVals = allShipments.map((s) => s.latestRemainingShelfLifeHours).filter((v) => typeof v === 'number');
const avgShelf = shelfVals.length ? (shelfVals.reduce((a, b) => a + b, 0) / shelfVals.length).toFixed(1) : '0.0';
const iotCount = allShipments.filter((s) => s.monitoringMode === 'iot').length;

document.getElementById('hero-summary').innerHTML = `
  <div>
    <div style="font-size:0.72rem;font-weight:700;letter-spacing:0.08em;color:var(--cs-text-secondary);text-transform:uppercase;margin-bottom:0.25rem;">
      Avg Remaining Shelf Life ${isDemo ? '· Demo Data' : ''}
    </div>
    <div class="cs-hero-figure">${avgShelf}<span class="cs-hero-sub"> hrs</span></div>
  </div>
  <div class="cs-period-strip">
    <div class="cs-period-item">
      <div style="font-size:0.72rem;color:var(--cs-text-secondary);">Active Shipments</div>
      <div style="font-weight:700;font-size:1rem;color:var(--cs-primary-green);">${allShipments.length} &nearr;</div>
    </div>
    <div class="cs-period-item">
      <div style="font-size:0.72rem;color:var(--cs-text-secondary);">At Risk</div>
      <div style="font-weight:700;font-size:1rem;color:${atRiskCount ? 'var(--cs-critical-red)' : 'var(--cs-freshness-green)'};">${atRiskCount} ${atRiskCount ? '&searr;' : '&nearr;'}</div>
    </div>
    <div class="cs-period-item">
      <div style="font-size:0.72rem;color:var(--cs-text-secondary);">IoT Devices</div>
      <div style="font-weight:700;font-size:1rem;color:var(--cs-freshness-green);">${iotCount} online</div>
    </div>
  </div>
`;

const sparkSeriesMap = new Map();
for (const s of allShipments.slice(0, 4)) {
  const { readings } = await fetchReadingsForShipment(s);
  sparkSeriesMap.set(
    s.shipmentCode,
    readings.length ? readings.map((r) => r.temperatureC) : [s.currentTempC || 12, s.currentTempC || 12]
  );
}

function renderSparkCards() {
  const filtered = allShipments.filter(
    (s) =>
      !searchQuery ||
      s.shipmentCode.toLowerCase().includes(searchQuery) ||
      s.commodityName.toLowerCase().includes(searchQuery)
  );
  const grid = document.getElementById('spark-grid');
  grid.innerHTML = filtered
    .slice(0, 4)
    .map((s) => {
      const risk = s.currentRiskLevel || 'LOW';
      const isRisk = risk === 'HIGH' || risk === 'CRITICAL';
      const isMod = risk === 'MODERATE';
      const circleCls = isRisk ? 'cs-trend-down' : isMod ? 'cs-trend-warn' : 'cs-trend-up';
      const arrow = isRisk ? '&searr;' : '&nearr;';
      const strokeColor = isRisk ? '#FF784E' : isMod ? '#FFB547' : '#20D6B0';
      const pts = sparkSeriesMap.get(s.shipmentCode) || [12, 12.4, 11.9, 12.1];
      const tempVal = s.currentTempC !== undefined ? `${s.currentTempC}°C` : `${s.latestRemainingShelfLifeHours ?? '—'}h`;

      return `
      <article class="cs-spark-card" data-code="${escapeHtml(s.shipmentCode)}">
        <div class="cs-row" style="justify-content:space-between;flex-wrap:nowrap;gap:0.45rem;">
          <div class="cs-row" style="gap:0.5rem;flex-wrap:nowrap;min-width:0;flex:1;">
            ${commodityGlyph(s.commodityName)}
            <div style="min-width:0;">
              <div style="font-size:0.82rem;font-weight:700;color:var(--cs-text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(s.commodityName)}</div>
              <div style="font-size:0.7rem;color:var(--cs-text-muted);font-family:var(--cs-font-mono);">${escapeHtml(s.shipmentCode)}</div>
            </div>
          </div>
          <span class="cs-trend-circle ${circleCls}">${arrow}</span>
        </div>

        <div class="cs-row" style="justify-content:space-between;align-items:flex-end;">
          <div>
            <div style="font-size:1.18rem;font-weight:800;font-variant-numeric:tabular-nums;">${escapeHtml(tempVal)}</div>
            <div style="font-size:0.73rem;font-weight:600;color:${strokeColor};">${s.latestRemainingShelfLifeHours ?? '—'}h · ${escapeHtml(risk)}</div>
          </div>
          ${sparklineSvg(pts, strokeColor)}
        </div>
      </article>`;
    })
    .join('');

  grid.querySelectorAll('.cs-spark-card').forEach((card) => {
    card.addEventListener('click', () => {
      window.location.href = `./monitoring.html?code=${encodeURIComponent(card.dataset.code)}`;
    });
  });
}

function renderWatchlist() {
  const filtered = allShipments.filter(
    (s) =>
      !searchQuery ||
      s.shipmentCode.toLowerCase().includes(searchQuery) ||
      s.commodityName.toLowerCase().includes(searchQuery)
  );
  const panel = document.getElementById('watchlist-panel');
  panel.innerHTML = `
    <div class="cs-row" style="justify-content:space-between;">
      <strong style="font-size:1rem;">Freshness Watchlist</strong>
      <a href="./shipments.html" style="color:#101417;font-size:0.78rem;font-weight:700;">All &rarr;</a>
    </div>
    <div>
      ${filtered
        .slice(0, 4)
        .map((s) => {
          const base = s.baselineShelfLifeHours || 96;
          const rem = s.latestRemainingShelfLifeHours ?? 48;
          const pct = Math.min(100, Math.round((rem / base) * 100));
          const neg = ['HIGH', 'CRITICAL'].includes(s.currentRiskLevel);
          return `
          <a href="./monitoring.html?code=${encodeURIComponent(s.shipmentCode)}" class="cs-highlight-row" style="color:#101417;">
            <div class="cs-row" style="gap:0.55rem;">
              <span style="width:30px;height:30px;border-radius:50%;background:#101417;color:#F2DF74;font-family:var(--cs-font-mono);font-size:0.68rem;font-weight:700;display:grid;place-items:center;">${escapeHtml(s.shipmentCode.slice(-4))}</span>
              <div>
                <div style="font-weight:700;font-size:0.84rem;">${escapeHtml(s.commodityName)}</div>
                <div style="font-size:0.7rem;opacity:0.72;">${escapeHtml(s.quantity)} ${escapeHtml(s.unit)}</div>
              </div>
            </div>
            <div style="text-align:right;">
              <div style="font-weight:800;font-size:0.86rem;">${pct}%</div>
              <span class="cs-dark-pill ${neg ? 'neg' : ''}">${rem}h ${neg ? 'RISK' : 'OK'}</span>
            </div>
          </a>`;
        })
        .join('')}
    </div>
  `;
}

renderSparkCards();
renderWatchlist();

// Focal Telemetry Charts
const focal = allShipments.find((s) => s.shipmentCode === 'CS-1025') || allShipments[0];
const { readings } = focal ? await fetchReadingsForShipment(focal) : { readings: [] };

function drawCharts(tf) {
  const sliceCount = tf === 'all' ? readings.length : Math.min(readings.length, Number(tf) + 1);
  const subset = readings.slice(-sliceCount);
  const labels = subset.map((r) => new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  const maxOpt = focal?.targetTempRange?.max ?? 13;
  const minOpt = focal?.targetTempRange?.min ?? 10;

  document.getElementById('chart-sub-label').textContent = `${focal?.shipmentCode || ''} · ${focal?.commodityName || ''} (Target ${minOpt}–${maxOpt}°C)`;
  document.getElementById('dash-temp-source').innerHTML = subset.length ? provenanceBadge(subset[subset.length - 1].dataSource) : '';

  renderLineChart(document.getElementById('temp-chart'), {
    labels,
    yLabel: 'Temp (°C)',
    datasets: [
      {
        label: 'Cargo Temp (°C)',
        data: subset.map((r) => r.temperatureC),
        borderColor: '#F2DF74',
        backgroundColor: 'rgba(242, 223, 116, 0.14)',
        tension: 0.35,
        fill: true,
        pointRadius: 3
      },
      { label: `Max (${maxOpt}°C)`, data: subset.map(() => maxOpt), borderColor: '#FF626B', borderDash: [5, 5], pointRadius: 0 },
      { label: `Min (${minOpt}°C)`, data: subset.map(() => minOpt), borderColor: '#65D99A', borderDash: [5, 5], pointRadius: 0 }
    ]
  });

  renderLineChart(document.getElementById('humidity-chart'), {
    labels,
    yLabel: 'Humidity (%)',
    datasets: [
      {
        label: 'Relative Humidity (%)',
        data: subset.map((r) => r.humidityPct ?? 85),
        borderColor: '#20D6B0',
        backgroundColor: 'rgba(32, 214, 176, 0.14)',
        tension: 0.35,
        fill: true,
        pointRadius: 3
      }
    ]
  });
}

drawCharts('all');
document.querySelectorAll('#chart-tf-tabs .cs-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#chart-tf-tabs .cs-tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    drawCharts(btn.dataset.tf);
  });
});

// Map
const map = initShipmentMap('dash-map');
if (map) {
  const bounds = [];
  for (const s of allShipments) {
    const color =
      s.currentRiskLevel === 'HIGH' || s.currentRiskLevel === 'CRITICAL'
        ? '#FF626B'
        : s.currentRiskLevel === 'MODERATE'
          ? '#FFB547'
          : '#20D6B0';
    const pts = s.currentLocation ? [s.origin, s.currentLocation, s.destination] : [];
    bounds.push(...plotRouteAndPoints(map, { origin: s.origin, destination: s.destination, locations: pts, color }));
  }
  fitMapBounds(map, bounds, 24);
}

// Secondary Panel Tabs (Humidity vs Activity)
const activity = getDemoActivity();
const toneColors = { red: 'var(--cs-critical-red)', amber: 'var(--cs-warning-amber)', green: 'var(--cs-freshness-green)', teal: 'var(--cs-primary-green)' };
document.getElementById('activity-view').innerHTML = activity
  .map(
    (item) => `
  <div class="cs-timeline-item">
    <span class="cs-timeline-dot" style="background:${toneColors[item.tone] || 'var(--cs-primary-green)'};"></span>
    <div style="flex:1;min-width:0;">
      <div class="cs-row" style="justify-content:space-between;">
        <strong style="font-size:0.8rem;">${escapeHtml(item.type)}</strong>
        <span style="font-size:0.7rem;color:var(--cs-text-muted);">${formatDateTime(item.time)}</span>
      </div>
      <div style="font-size:0.75rem;color:var(--cs-text-secondary);">${escapeHtml(item.detail)}</div>
    </div>
  </div>`
  )
  .join('');

document.querySelectorAll('#sec-panel-tabs .cs-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#sec-panel-tabs .cs-tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    const isHum = btn.dataset.tab === 'humidity';
    document.getElementById('humidity-view').hidden = !isHum;
    document.getElementById('activity-view').hidden = isHum;
    document.getElementById('sec-panel-title').textContent = isHum ? 'Relative Humidity Telemetry' : 'Recent Cold-Chain Activity';
  });
});
