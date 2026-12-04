import { escapeHtml, riskBadge, formatDateTime } from './badges.js';
import { iconSvg } from './icons.js';
import { fetchAlerts, acknowledgeAlertItem } from '../assets/js/data-service.js';

export function renderNotificationsBell(container) {
  container.innerHTML = `
    <div style="position:relative;">
      <button id="notif-bell-btn" class="cs-icon-btn" type="button" title="Notifications" aria-label="Notifications">
        ${iconSvg('alerts', 16)}
        <span id="notif-badge" class="cs-notif-count" hidden>0</span>
      </button>
      <div id="notif-popover" class="cs-popover" aria-label="Notifications list"></div>
    </div>
  `;

  const btn = document.getElementById('notif-bell-btn');
  const pop = document.getElementById('notif-popover');
  const badge = document.getElementById('notif-badge');

  async function refresh() {
    const alerts = await fetchAlerts();
    const open = alerts.filter((a) => !a.acknowledged);
    badge.textContent = String(open.length);
    badge.hidden = open.length === 0;

    pop.innerHTML = `
      <div class="cs-row" style="justify-content:space-between;margin-bottom:0.55rem;">
        <strong style="font-size:0.84rem;">Notifications (${open.length} open)</strong>
        <a href="./alerts.html" style="font-size:0.76rem;">View all</a>
      </div>
      ${
        alerts.length
          ? alerts
              .slice(0, 4)
              .map(
                (a) => `
            <div style="padding:0.5rem 0;border-top:1px solid var(--cs-border);font-size:0.78rem;">
              <div class="cs-row" style="justify-content:space-between;margin-bottom:0.2rem;">
                <strong>${escapeHtml(a.shipmentCode || '')}</strong>
                ${riskBadge(a.severity === 'WARNING' ? 'MODERATE' : a.severity)}
              </div>
              <div style="color:var(--cs-text-primary);">${escapeHtml(a.title)}</div>
              <div class="cs-row" style="justify-content:space-between;margin-top:0.25rem;color:var(--cs-text-muted);font-size:0.72rem;">
                <span>${formatDateTime(a.createdAt)}</span>
                ${
                  a.acknowledged
                    ? '<span>Acknowledged</span>'
                    : `<button class="cs-btn cs-btn-secondary cs-btn-sm pop-ack" data-id="${escapeHtml(a._id)}" type="button">Ack</button>`
                }
              </div>
            </div>`
              )
              .join('')
          : '<div class="cs-empty" style="padding:1rem;">No alerts</div>'
      }
    `;

    pop.querySelectorAll('.pop-ack').forEach((ackBtn) => {
      ackBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        await acknowledgeAlertItem(ackBtn.dataset.id);
        refresh();
      });
    });
  }

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    pop.classList.toggle('open');
  });

  document.addEventListener('click', (e) => {
    if (!container.contains(e.target)) pop.classList.remove('open');
  });

  refresh();
}
