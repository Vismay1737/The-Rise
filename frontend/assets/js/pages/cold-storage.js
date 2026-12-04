import { getActiveUser, fetchFacilities } from '../data-service.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml } from '../../../components/badges.js';
import { iconSvg } from '../../../components/icons.js';

const { user, isDemo } = await getActiveUser();
await mountAppShell({
  user,
  isDemo,
  activePage: 'cold-storage.html',
  title: 'Cold Storage Operations',
  subtitle: 'Monitor regional warehouse capacity, thermal zones, and stored commodity compatibility.'
});

const facilities = await fetchFacilities();
const total = facilities.reduce((s, f) => s + (f.totalCapacityMt || 0), 0);
const avail = facilities.reduce((s, f) => s + (f.availableCapacityMt || 0), 0);
const utilPct = total ? Math.round(((total - avail) / total) * 100) : 0;

document.getElementById('cs-kpis').innerHTML = `
  <article class="cs-card cs-kpi-card accent-teal">
    <div class="cs-kpi-head"><span class="cs-kpi-label">Active Cold Facilities</span><span class="cs-kpi-icon">${iconSvg('coldStorage', 16)}</span></div>
    <div class="cs-kpi-value">${facilities.length}</div>
  </article>
  <article class="cs-card cs-kpi-card accent-green">
    <div class="cs-kpi-head"><span class="cs-kpi-label">Available Capacity</span><span class="cs-kpi-icon">${iconSvg('marketplace', 16)}</span></div>
    <div class="cs-kpi-value">${avail.toFixed(1)} MT</div>
  </article>
  <article class="cs-card cs-kpi-card accent-amber">
    <div class="cs-kpi-head"><span class="cs-kpi-label">Fleet Storage Utilization</span><span class="cs-kpi-icon">${iconSvg('analytics', 16)}</span></div>
    <div class="cs-kpi-value">${utilPct}%</div>
  </article>
`;

document.getElementById('cs-table').innerHTML = `
  <table class="cs-table">
    <thead><tr><th>Facility</th><th>City</th><th>Storage Type</th><th>Temp Range</th><th>Available / Total</th><th>Commodities</th><th>Status</th></tr></thead>
    <tbody>
      ${facilities
        .map(
          (f) => `
        <tr>
          <td><strong>${escapeHtml(f.name)}</strong></td>
          <td>${escapeHtml(f.location?.city)}</td>
          <td>${escapeHtml(f.storageType)}</td>
          <td class="cs-mono">${f.temperatureRange?.min}–${f.temperatureRange?.max}°C</td>
          <td><strong>${f.availableCapacityMt}</strong> / ${f.totalCapacityMt} MT</td>
          <td>${escapeHtml((f.supportedCommodities || []).join(', '))}</td>
          <td><span class="cs-badge ${f.isAvailable ? 'cs-badge-ok' : 'cs-badge-err'}">${f.isAvailable ? 'Available' : 'Full'}</span></td>
        </tr>`
        )
        .join('')}
    </tbody>
  </table>
`;
