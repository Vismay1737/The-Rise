import { escapeHtml } from './badges.js';
import { iconSvg } from './icons.js';
import { logoutAndRedirect, getToken } from '../assets/js/auth.js';

const SIDEBAR_GROUPS = [
  {
    label: 'Operations',
    items: [
      { icon: 'dashboard', label: 'Dashboard', href: 'dashboard.html' },
      { icon: 'sparkles', label: 'Decision Intelligence', href: 'decisions.html' },
      { icon: 'cpu', label: 'Live Demo Engine', href: 'demo.html' },
      { icon: 'shipments', label: 'Shipments', href: 'shipments.html' },
      { icon: 'monitoring', label: 'Live Monitoring', href: 'monitoring.html' },
      { icon: 'predictions', label: 'AI Predictions', href: 'predictions.html' },
      { icon: 'alerts', label: 'Alerts', href: 'alerts.html' }
    ]
  },
  {
    label: 'Logistics & Storage',
    items: [
      { icon: 'routing', label: 'Route Intelligence', href: 'routing.html' },
      { icon: 'coldStorage', label: 'Cold Storage', href: 'cold-storage.html' },
      { icon: 'marketplace', label: 'Marketplace', href: 'marketplace.html' }
    ]
  },
  {
    label: 'Trust & Insights',
    items: [
      { icon: 'records', label: 'Secure Records', href: 'records.html' },
      { icon: 'analytics', label: 'Analytics', href: 'analytics.html' },
      { icon: 'cpu', label: 'Admin Console', href: 'admin.html' },
      { icon: 'settings', label: 'Settings', href: 'profile.html' }
    ]
  }
];

function initials(name) {
  return String(name || 'CS')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function renderSidebar(sidebarEl, { user, activePage }) {
  if (!sidebarEl) return;
  const groupsHtml = SIDEBAR_GROUPS.map(
    (g) => `
    <div>
      <div class="cs-nav-group-label">${escapeHtml(g.label)}</div>
      <nav class="cs-nav-list">
        ${g.items
          .map(
            (item) => `
          <a class="cs-nav-link ${activePage === item.href ? 'active' : ''}" href="./${item.href}">
            ${iconSvg(item.icon, 16)}
            <span>${escapeHtml(item.label)}</span>
          </a>`
          )
          .join('')}
      </nav>
    </div>`
  ).join('');

  const loggedIn = Boolean(getToken());
  sidebarEl.innerHTML = `
    <div>
      <a class="cs-brand" href="./dashboard.html">
        <span class="cs-brand-mark">${iconSvg('logo', 18)}</span>
        <span>
          <span class="cs-brand-title">COLD SIGHT</span>
          <span class="cs-brand-tagline">See the Risk. Save the Freshness.</span>
        </span>
      </a>
      ${groupsHtml}
    </div>

    <div class="cs-sidebar-profile">
      <div class="cs-row" style="min-width:0;gap:0.55rem;">
        <span class="cs-avatar">${escapeHtml(initials(user?.name))}</span>
        <div style="min-width:0;">
          <div style="font-size:0.8rem;font-weight:600;color:var(--cs-text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${escapeHtml(user?.name || 'Operations User')}
          </div>
          <div style="font-size:0.69rem;color:var(--cs-text-secondary);text-transform:capitalize;">
            ${escapeHtml((user?.role || 'operator').replace('_', ' '))}
          </div>
        </div>
      </div>
      ${
        loggedIn
          ? `<button id="sidebar-logout" class="cs-btn cs-btn-ghost cs-btn-sm" type="button" title="Sign Out">Exit</button>`
          : `<a class="cs-btn cs-btn-secondary cs-btn-sm" href="./login.html">Sign In</a>`
      }
    </div>
  `;

  document.getElementById('sidebar-logout')?.addEventListener('click', logoutAndRedirect);
}
