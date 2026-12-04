import { apiRequest, getApiBaseUrl } from '../api.js';
import { renderNavbar, escapeHtml } from '../../../components/navbar.js';

const navbarEl = document.getElementById('navbar');
const refreshBtn = document.getElementById('refresh-health-btn');
const errorBanner = document.getElementById('error-banner');
const statusGrid = document.getElementById('status-grid');
const apiTargetEl = document.getElementById('api-target');

renderNavbar(navbarEl, { pageLabel: 'Phase 1: Foundation' });
apiTargetEl.textContent = getApiBaseUrl();

function badge(ok, warn = false, text = '') {
  const cls = ok ? 'cs-badge-ok' : warn ? 'cs-badge-warn' : 'cs-badge-err';
  return `<span class="cs-badge ${cls}">${escapeHtml(text)}</span>`;
}

async function loadHealth() {
  refreshBtn.disabled = true;
  refreshBtn.textContent = 'Checking...';
  errorBanner.hidden = true;

  try {
    const result = await apiRequest('/api/health');
    const data = result.data;
    const db = data.dependencies.database;
    const ai = data.dependencies.aiService;

    statusGrid.innerHTML = `
      <article class="cs-card">
        <div class="cs-card-header">
          <h2 class="cs-card-title">Express Backend</h2>
          ${badge(data.status === 'ok', data.status === 'degraded', data.status)}
        </div>
        <div class="cs-meta-row"><span>Service</span><span class="cs-mono">${escapeHtml(data.service)}</span></div>
        <div class="cs-meta-row"><span>Uptime</span><span>${escapeHtml(data.uptimeSeconds)}s</span></div>
        <div class="cs-meta-row"><span>Checked</span><span class="cs-mono">${escapeHtml(data.timestamp)}</span></div>
      </article>

      <article class="cs-card">
        <div class="cs-card-header">
          <h2 class="cs-card-title">MongoDB Persistence</h2>
          ${badge(db.connected && db.mode === 'mongodb', db.connected && db.mode !== 'mongodb', db.state)}
        </div>
        <div class="cs-meta-row"><span>Mode</span><span class="cs-mono">${escapeHtml(db.mode)}</span></div>
        <div class="cs-meta-row"><span>Database</span><span class="cs-mono">${escapeHtml(db.database || 'n/a')}</span></div>
      </article>

      <article class="cs-card">
        <div class="cs-card-header">
          <h2 class="cs-card-title">FastAPI AI Service</h2>
          ${badge(ai.reachable, false, ai.reachable ? 'reachable' : 'unreachable')}
        </div>
        <div class="cs-meta-row"><span>Latency</span><span>${escapeHtml(ai.latencyMs)} ms</span></div>
        <div class="cs-meta-row"><span>Experimental ML</span><span>${escapeHtml(ai.details?.experimentalMlEnabled ?? 'n/a')}</span></div>
        <div class="cs-meta-row"><span>Version</span><span class="cs-mono">${escapeHtml(ai.details?.version || ai.error || 'n/a')}</span></div>
      </article>
    `;
  } catch (err) {
    errorBanner.hidden = false;
    errorBanner.textContent = `Unable to reach backend (${getApiBaseUrl()}/api/health): ${err.message}`;
    statusGrid.innerHTML = '';
  } finally {
    refreshBtn.disabled = false;
    refreshBtn.textContent = 'Refresh Health Check';
  }
}

refreshBtn.addEventListener('click', loadHealth);
loadHealth();
