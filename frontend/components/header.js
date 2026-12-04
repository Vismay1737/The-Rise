import { escapeHtml } from './badges.js';
import { iconSvg } from './icons.js';
import { renderNotificationsBell } from './notifications.js';

export function renderHeader(headerEl, { title, subtitle, user, isDemo, onSearch }) {
  if (!headerEl) return;
  const dateStr = new Date().toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });

  headerEl.innerHTML = `
    <div class="cs-header-left">
      <button id="mobile-menu-btn" class="cs-menu-btn" type="button" aria-label="Toggle Menu">${iconSvg('menu', 18)}</button>
      <div class="cs-header-title">
        <h1>${escapeHtml(title)}</h1>
        <p>${escapeHtml(subtitle)}</p>
      </div>
    </div>

    <div class="cs-header-actions">
      <div class="cs-search-box">
        <span class="cs-search-icon">${iconSvg('search', 14)}</span>
        <input id="global-search-input" type="search" placeholder="Search shipment ID, commodity..." aria-label="Search shipments" />
      </div>
      <span class="cs-badge cs-badge-muted" style="text-transform:none;">${escapeHtml(dateStr)}</span>
      ${isDemo ? '<span class="cs-badge cs-badge-sim">DEMO DATA</span>' : ''}
      <div id="header-notif-slot"></div>
      <button id="toggle-intel-btn" class="cs-icon-btn" type="button" title="Toggle Intelligence Panel" aria-label="Toggle Intelligence Panel">
        ${iconSvg('panelRight', 16)}
      </button>
      <a href="./profile.html" class="cs-avatar" title="${escapeHtml(user?.name || 'Profile')}">${escapeHtml((user?.name || 'U').slice(0, 2).toUpperCase())}</a>
    </div>
  `;

  renderNotificationsBell(document.getElementById('header-notif-slot'));

  document.getElementById('mobile-menu-btn')?.addEventListener('click', () => {
    document.getElementById('sidebar')?.classList.toggle('open');
  });

  document.getElementById('toggle-intel-btn')?.addEventListener('click', () => {
    const layout = document.querySelector('.cs-app-layout');
    if (window.innerWidth <= 1280) {
      layout?.classList.toggle('intel-open-drawer');
    } else {
      layout?.classList.toggle('intel-collapsed');
    }
  });

  const searchInput = document.getElementById('global-search-input');
  searchInput?.addEventListener('input', () => {
    if (typeof onSearch === 'function') {
      onSearch(searchInput.value.trim());
    }
  });
}
