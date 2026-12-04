import { apiRequest } from '../assets/js/api.js';
import { escapeHtml } from './badges.js';

export async function renderDemoControlBar(container, onUpdate = null) {
  if (!container) return;

  let status = { running: false, paused: false, speedMultiplier: 1, tickCount: 0 };
  try {
    const res = await apiRequest('/api/demo/status');
    status = res.data;
  } catch {
    // Backend may be offline in static preview
  }

  container.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.6rem;padding:0.55rem 0.9rem;background:var(--cs-bg-card);border:1px solid rgba(32,214,176,0.28);border-radius:var(--cs-radius-sm);">
      <div class="cs-row" style="gap:0.55rem;">
        <span class="cs-badge cs-badge-sim"><span class="cs-dot"></span>DEMO ENVIRONMENT ACTIVE</span>
        <span id="demo-bar-state" style="font-size:0.75rem;color:var(--cs-text-secondary);">
          ${status.running && !status.paused ? `Running (${status.speedMultiplier}x)` : status.paused ? 'Paused' : 'Ready'} · Tick #${status.tickCount || 0}
        </span>
      </div>
      <div class="cs-row" style="gap:0.4rem;">
        <button id="db-load" class="cs-btn cs-btn-sm" type="button">Start Sim</button>
        <button id="db-pause" class="cs-btn cs-btn-secondary cs-btn-sm" type="button">${status.paused ? 'Resume' : 'Pause'}</button>
        <button id="db-step" class="cs-btn cs-btn-secondary cs-btn-sm" type="button">Step +1</button>
        <select id="db-speed" class="cs-select" style="width:auto;padding:0.26rem 0.5rem;font-size:0.75rem;">
          <option value="1" ${status.speedMultiplier === 1 ? 'selected' : ''}>1x (4s)</option>
          <option value="2" ${status.speedMultiplier === 2 ? 'selected' : ''}>2x (2s)</option>
          <option value="5" ${status.speedMultiplier === 5 ? 'selected' : ''}>5x (0.8s)</option>
        </select>
        <button id="db-new" class="cs-btn cs-btn-secondary cs-btn-sm" type="button">+ Scenario</button>
        <button id="db-reset" class="cs-btn cs-btn-danger cs-btn-sm" type="button">Reset Demo</button>
        <a href="./demo.html" class="cs-btn cs-btn-ghost cs-btn-sm">Demo Hub</a>
      </div>
    </div>
  `;

  async function callAndRefresh(path, body = null) {
    try {
      await apiRequest(path, { method: 'POST', ...(body ? { body: JSON.stringify(body) } : {}) });
      await renderDemoControlBar(container, onUpdate);
      if (typeof onUpdate === 'function') onUpdate();
    } catch (err) {
      document.getElementById('demo-bar-state').textContent = `Demo error: ${escapeHtml(err.message)}`;
    }
  }

  document.getElementById('db-load').addEventListener('click', () => callAndRefresh('/api/demo/load'));
  document.getElementById('db-pause').addEventListener('click', () =>
    callAndRefresh(status.paused ? '/api/demo/resume' : '/api/demo/pause')
  );
  document.getElementById('db-step').addEventListener('click', () => callAndRefresh('/api/demo/step'));
  document.getElementById('db-speed').addEventListener('change', (e) =>
    callAndRefresh('/api/demo/accelerate', { speedMultiplier: Number(e.target.value) })
  );
  document.getElementById('db-new').addEventListener('click', () =>
    callAndRefresh('/api/demo/scenario', { commodityName: 'Mango', excursionMode: true })
  );
  document.getElementById('db-reset').addEventListener('click', () => callAndRefresh('/api/demo/reset'));
}
