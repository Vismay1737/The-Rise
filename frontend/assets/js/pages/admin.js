import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../../components/shell.js';
import { escapeHtml, formatDateTime } from '../../../components/badges.js';
import { showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'admin.html',
    title: 'Administrator Console',
    subtitle: 'Manage users, commodity degradation profiles, security audit logs, and system health.'
  });

  const alertEl = document.getElementById('admin-alert');
  if (user.role !== 'admin') {
    showAlert(alertEl, 'Administrator role required for this console.', 'error');
  } else {
    async function loadAdmin() {
      const [healthRes, comRes, usersRes, auditRes] = await Promise.all([
        apiRequest('/api/admin/health'),
        apiRequest('/api/commodities'),
        apiRequest('/api/users'),
        apiRequest('/api/admin/audit-logs?limit=25')
      ]);

      const h = healthRes.data;
      document.getElementById('admin-health').innerHTML = `
        <div class="cs-row">
          <span class="cs-badge cs-badge-ok">Backend: ${escapeHtml(h.backend)}</span>
          <span class="cs-badge ${h.database.connected ? 'cs-badge-ok' : 'cs-badge-err'}">DB: ${escapeHtml(h.database.mode)}</span>
          <span class="cs-badge ${h.aiService.reachable ? 'cs-badge-ok' : 'cs-badge-err'}">AI Service: ${h.aiService.reachable ? 'reachable' : 'unreachable'}</span>
        </div>`;

      document.getElementById('commodities-table').innerHTML = `
        <table class="cs-table">
          <thead><tr><th>Commodity</th><th>Category</th><th>Target Temp</th><th>Shelf Life</th><th>Q10</th><th>Warning / Critical</th><th>Status</th></tr></thead>
          <tbody>
            ${comRes.data
              .map(
                (c) => `
              <tr>
                <td><strong>${escapeHtml(c.name)}</strong><div style="font-size:0.75rem;color:var(--cs-text-muted);">${escapeHtml(c.variety)}</div></td>
                <td>${escapeHtml(c.category)}</td>
                <td>${c.recommendedTempRange.min}–${c.recommendedTempRange.max}°C</td>
                <td>${c.baselineShelfLifeHours}h</td>
                <td>${c.q10Factor}</td>
                <td>${c.excursionThresholds.warningTempC}°C / ${c.excursionThresholds.criticalTempC}°C</td>
                <td><span class="cs-badge ${c.isIllustrativeDefault ? 'cs-badge-warn' : 'cs-badge-ok'}">${c.isIllustrativeDefault ? 'Illustrative Default' : 'Validated'}</span></td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`;

      document.getElementById('users-table').innerHTML = `
        <table class="cs-table">
          <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Organization</th><th>Active</th></tr></thead>
          <tbody>
            ${usersRes.data
              .map(
                (u) => `
              <tr>
                <td>${escapeHtml(u.name)}</td>
                <td>${escapeHtml(u.email)}</td>
                <td>
                  <select class="cs-select role-sel" data-id="${u.id}" style="width:auto;">
                    ${['farmer', 'transporter', 'warehouse_operator', 'admin']
                      .map((r) => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r}</option>`)
                      .join('')}
                  </select>
                </td>
                <td>${escapeHtml(u.organization)}</td>
                <td>
                  <button class="cs-btn cs-btn-secondary cs-btn-sm toggle-active" data-id="${u.id}" data-next="${!u.isActive}" type="button">
                    ${u.isActive ? 'Active (Disable)' : 'Disabled (Enable)'}
                  </button>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`;

      document.querySelectorAll('.role-sel').forEach((sel) => {
        sel.addEventListener('change', async () => {
          await apiRequest(`/api/users/${sel.dataset.id}/role`, {
            method: 'PATCH',
            body: JSON.stringify({ role: sel.value })
          });
          showAlert(alertEl, 'User role updated.', 'ok');
        });
      });

      document.querySelectorAll('.toggle-active').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await apiRequest(`/api/users/${btn.dataset.id}/status`, {
            method: 'PATCH',
            body: JSON.stringify({ isActive: btn.dataset.next === 'true' })
          });
          loadAdmin();
        });
      });

      document.getElementById('audit-table').innerHTML = `
        <table class="cs-table">
          <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Resource</th></tr></thead>
          <tbody>
            ${auditRes.data
              .map(
                (l) => `
              <tr>
                <td>${formatDateTime(l.createdAt)}</td>
                <td>${escapeHtml(l.actorId?.email || l.actorRole)}</td>
                <td class="cs-mono">${escapeHtml(l.action)}</td>
                <td>${escapeHtml(l.resourceType)} (${escapeHtml(l.resourceId)})</td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`;
    }

    loadAdmin().catch((err) => showAlert(alertEl, err.message, 'error'));
  }
}
