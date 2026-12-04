import { getActiveUser, fetchAlerts, acknowledgeAlertItem } from '../data-service.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, riskBadge, provenanceBadge, formatDateTime } from '../../../components/badges.js';
import { showAlert } from '../ui.js';

const { user, isDemo } = await getActiveUser();
let activeCategory = 'ALL';
let search = '';

await mountAppShell({
  user,
  isDemo,
  activePage: 'alerts.html',
  title: 'Alert Management',
  subtitle: 'Review, prioritize, and acknowledge thermal excursions and risk alerts.',
  onSearch: (q) => {
    search = q.toLowerCase();
    renderAlerts();
  }
});

const banner = document.getElementById('alerts-banner');

async function renderAlerts() {
  const alerts = await fetchAlerts();
  const filtered = alerts.filter((a) => {
    if (activeCategory === 'RESOLVED' && !a.acknowledged) return false;
    if (activeCategory !== 'ALL' && activeCategory !== 'RESOLVED') {
      if (a.acknowledged || a.severity !== activeCategory) return false;
    }
    if (search) {
      const hay = `${a.title} ${a.shipmentCode} ${a.message}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  document.getElementById('alerts-count').textContent = `${filtered.length} alert(s)`;
  const grid = document.getElementById('alerts-grid');

  if (!filtered.length) {
    grid.innerHTML = '<div class="cs-card cs-empty">No alerts in this category.</div>';
    return;
  }

  grid.innerHTML = filtered
    .map((a) => {
      const borderColor = a.acknowledged
        ? 'var(--cs-border)'
        : a.severity === 'CRITICAL'
          ? 'var(--cs-critical-red)'
          : a.severity === 'WARNING'
            ? 'var(--cs-warning-amber)'
            : 'var(--cs-primary-green)';

      return `
      <article class="cs-card" style="border-left:3px solid ${borderColor};">
        <div class="cs-card-header" style="margin-bottom:0.55rem;">
          <div class="cs-row">
            <span class="cs-code-pill">${escapeHtml(a.shipmentCode)}</span>
            <strong style="font-size:0.94rem;">${escapeHtml(a.title)}</strong>
          </div>
          <div class="cs-row">
            ${provenanceBadge(a.dataSource)}
            ${riskBadge(a.severity === 'WARNING' ? 'MODERATE' : a.severity)}
          </div>
        </div>
        <p style="margin:0 0 0.65rem;font-size:0.84rem;color:var(--cs-text-secondary);">${escapeHtml(a.message)}</p>
        <div class="cs-row" style="justify-content:space-between;">
          <div style="font-size:0.78rem;color:var(--cs-text-primary);">
            <strong style="color:var(--cs-primary-green);">Recommended Action:</strong> ${escapeHtml(a.recommendedAction || 'Inspect shipment')}
            <span style="color:var(--cs-text-muted);margin-left:0.65rem;">${formatDateTime(a.createdAt)}</span>
          </div>
          ${
            a.acknowledged
              ? '<span class="cs-badge cs-badge-ok">Resolved</span>'
              : `<button class="cs-btn cs-btn-secondary cs-btn-sm ack-btn" data-id="${escapeHtml(a._id)}" type="button">Acknowledge</button>`
          }
        </div>
      </article>`;
    })
    .join('');

  grid.querySelectorAll('.ack-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await acknowledgeAlertItem(btn.dataset.id);
      showAlert(banner, 'Alert acknowledged.', 'ok');
      renderAlerts();
    });
  });
}

document.querySelectorAll('#alert-cat-tabs .cs-tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#alert-cat-tabs .cs-tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeCategory = btn.dataset.cat;
    renderAlerts();
  });
});

renderAlerts();
