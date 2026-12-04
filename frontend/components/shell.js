import { escapeHtml } from './badges.js';
import { iconSvg } from './icons.js';
import { logoutAndRedirect } from '../assets/js/auth.js';

const NAV_ITEMS = [
  { section: 'Operations', icon: 'dashboard', label: 'Dashboard', href: 'dashboard.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Operations', icon: 'shipments', label: 'Shipments', href: 'shipments.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Operations', icon: 'create', label: 'Create Shipment', href: 'shipment-create.html', roles: ['farmer', 'admin'] },
  { section: 'Monitoring & AI', icon: 'monitoring', label: 'Live Monitoring', href: 'monitoring.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Monitoring & AI', icon: 'predictions', label: 'AI Predictions', href: 'predictions.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Monitoring & AI', icon: 'alerts', label: 'Alerts Center', href: 'alerts.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Logistics & Value', icon: 'routing', label: 'Freshness Routing', href: 'routing.html', roles: ['farmer', 'transporter', 'admin'] },
  { section: 'Logistics & Value', icon: 'pricing', label: 'Dynamic Pricing', href: 'pricing.html', roles: ['farmer', 'admin'] },
  { section: 'Logistics & Value', icon: 'marketplace', label: 'Cold Marketplace', href: 'marketplace.html', roles: ['farmer', 'warehouse_operator', 'admin'] },
  { section: 'Trust & Insights', icon: 'records', label: 'Secure Records', href: 'records.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Trust & Insights', icon: 'trust', label: 'Trust Reports', href: 'trust-report.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Trust & Insights', icon: 'analytics', label: 'Analytics', href: 'analytics.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Account', icon: 'profile', label: 'Profile', href: 'profile.html', roles: ['farmer', 'transporter', 'warehouse_operator', 'admin'] },
  { section: 'Account', icon: 'admin', label: 'Admin Panel', href: 'admin.html', roles: ['admin'] }
];

function initials(name) {
  return String(name || 'CS')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

export function renderAppShell({ user, activePage, title, subtitle = '' }) {
  const topbar = document.getElementById('topbar');
  const sidebar = document.getElementById('sidebar');
  const headerEl = document.getElementById('page-header');

  if (topbar) {
    topbar.innerHTML = `
      <div class="cs-row">
        <button id="menu-toggle-btn" class="cs-menu-toggle" type="button">Menu</button>
        <a class="cs-brand" href="./dashboard.html">
          <span class="cs-brand-mark">CS</span>
          <span>
            <span class="cs-brand-title">COLD SIGHT</span>
            <span class="cs-brand-tagline">See the Risk. Save the Freshness.</span>
          </span>
        </a>
      </div>
      <div class="cs-row">
        ${
          user
            ? `<span class="cs-badge cs-badge-ok"><span class="cs-dot"></span>${escapeHtml(user.role.replace('_', ' '))}</span>
               <span class="cs-user-chip">
                 <span class="cs-avatar">${escapeHtml(initials(user.name))}</span>
                 <span style="font-size:0.83rem;font-weight:600;color:#e2e8f0;">${escapeHtml(user.name)}</span>
               </span>
               <button id="logout-btn" class="cs-btn cs-btn-secondary cs-btn-sm" type="button">Logout</button>`
            : `<a href="./login.html" class="cs-btn cs-btn-sm">Sign In</a>`
        }
      </div>
    `;
    document.getElementById('logout-btn')?.addEventListener('click', logoutAndRedirect);
    document.getElementById('menu-toggle-btn')?.addEventListener('click', () => {
      sidebar?.classList.toggle('open');
    });
  }

  if (sidebar && user) {
    let lastSection = '';
    const html = [];
    for (const item of NAV_ITEMS) {
      if (!item.roles.includes(user.role)) continue;
      if (item.section !== lastSection) {
        lastSection = item.section;
        html.push(`<div class="cs-nav-section">${escapeHtml(item.section)}</div>`);
      }
      const isActive = activePage === item.href ? 'active' : '';
      html.push(
        `<a class="cs-nav-link ${isActive}" href="./${item.href}">${iconSvg(item.icon, 16)}<span>${escapeHtml(item.label)}</span></a>`
      );
    }
    sidebar.innerHTML = html.join('');
  }

  if (headerEl && title) {
    headerEl.innerHTML = `
      <div>
        <h1>${escapeHtml(title)}</h1>
        ${subtitle ? `<p class="cs-page-subtitle">${escapeHtml(subtitle)}</p>` : ''}
      </div>
    `;
  }
}
