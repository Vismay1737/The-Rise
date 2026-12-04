import { renderSidebar } from './sidebar.js';
import { renderHeader } from './header.js';
import { renderRightIntelligencePanel } from './ai-assistant.js';

export async function mountAppShell({ user, isDemo = false, activePage, title, subtitle = '', onSearch = null }) {
  const sidebarEl = document.getElementById('sidebar');
  const headerEl = document.getElementById('app-header');
  const intelEl = document.getElementById('intel-panel');

  renderSidebar(sidebarEl, { user, activePage });
  renderHeader(headerEl, { title, subtitle, user, isDemo, onSearch });

  // Inject compact global DEMO MODE banner on pages other than demo.html (which renders the full control bar)
  if (activePage !== 'demo.html' && headerEl && !document.getElementById('global-demo-strip')) {
    const strip = document.createElement('div');
    strip.id = 'global-demo-strip';
    strip.style.cssText =
      'display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;padding:0.4rem 0.85rem;margin:0 0 0.5rem;background:var(--cs-bg-card);border:1px solid rgba(32,214,176,0.22);border-radius:var(--cs-radius-sm);font-size:0.75rem;';
    strip.innerHTML = `
      <div class="cs-row" style="gap:0.5rem;">
        <span class="cs-badge cs-badge-sim"><span class="cs-dot"></span>DEMO MODE</span>
        <span style="color:var(--cs-text-secondary);">Synthetic Coastal Karnataka telemetry, buyers &amp; illustrative INR market prices active.</span>
      </div>
      <div class="cs-row" style="gap:0.4rem;">
        <a href="./demo.html" class="cs-btn cs-btn-secondary cs-btn-sm">Live Demo Controls &amp; Rescue Map</a>
      </div>
    `;
    headerEl.insertAdjacentElement('afterend', strip);
  }

  await renderRightIntelligencePanel(intelEl);
}

export function renderAppShell({ user, activePage, title, subtitle = '' }) {
  const sidebarEl = document.getElementById('sidebar');
  const topbarEl = document.getElementById('topbar');
  const headerEl = document.getElementById('app-header') || document.getElementById('page-header');
  renderSidebar(sidebarEl, { user, activePage });
  if (topbarEl && !document.getElementById('app-header')) {
    topbarEl.className = 'cs-header';
    renderHeader(topbarEl, { title, subtitle, user, isDemo: false });
  } else if (headerEl) {
    headerEl.innerHTML = `<div><h1 style="margin:0;font-size:1.15rem;">${title}</h1><p style="margin:0;font-size:0.78rem;color:var(--cs-text-secondary);">${subtitle}</p></div>`;
  }
}
