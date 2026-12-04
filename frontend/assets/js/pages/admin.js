import { getToken, clearSession } from '../auth.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { renderDemoControlBar } from '../../../components/demo-bar.js';
import { escapeHtml, formatDateTime, riskBadge, statusBadge, provenanceBadge } from '../../../components/badges.js';
import { showAlert } from '../ui.js';

let user = null;
if (getToken()) {
  try {
    const me = await apiRequest('/api/auth/me');
    user = me.data.user;
    localStorage.setItem('cs_user', JSON.stringify(user));
  } catch {
    clearSession();
  }
}

await mountAppShell({
  user: user || { name: 'Guest', role: 'guest' },
  isDemo: !user,
  activePage: 'admin.html',
  title: 'Administrator & Simulation Console',
  subtitle: 'Manage demo simulation controls, fault injection, users, commodity profiles, and audit logs.'
});

const alertEl = document.getElementById('admin-alert');
if (!user || user.role !== 'admin') {
  showAlert(
    alertEl,
    !user
      ? 'Administrator authentication required. Sign in as admin@coldsight.demo via Sign In to access System Health, Simulation Controls, User Governance, and Audit Logs.'
      : 'Administrator role required for this console.',
    'error'
  );
  const simCard = document.getElementById('admin-sim-card');
  if (simCard) simCard.hidden = true;
  ['commodities-table', 'users-table', 'audit-table'].forEach((id) => {
    const sec = document.getElementById(id)?.closest('section');
    if (sec) sec.hidden = true;
  });
  document.getElementById('admin-health').innerHTML = `
    <div class="cs-row" style="justify-content:space-between;">
      <span style="font-size:0.84rem;color:var(--cs-text-secondary);">Restricted to authenticated Administrator accounts.</span>
      <div class="cs-row">
        <a class="cs-btn cs-btn-sm" href="./login.html">Open Sign In</a>
        <a class="cs-btn cs-btn-secondary cs-btn-sm" href="./demo.html">Open Live Demo Engine</a>
      </div>
    </div>`;
} else {
    async function loadSimulationPanel() {
      const [statusRes, dashRes] = await Promise.all([
        apiRequest('/api/demo/status'),
        apiRequest('/api/demo/dashboard')
      ]);

      const st = statusRes.data;
      const dash = dashRes.data;
      document.getElementById('sim-status-strip').innerHTML = `
        <span class="cs-badge ${st.running && !st.paused ? 'cs-badge-ok' : 'cs-badge-warn'}">State: ${st.running && !st.paused ? 'RUNNING' : st.paused ? 'PAUSED' : 'IDLE'}</span>
        <span class="cs-badge cs-badge-teal">Speed: ${st.speedMultiplier}x (${st.intervalMs}ms)</span>
        <span class="cs-badge">Ticks: #${st.tickCount || 0}</span>
        <span class="cs-badge">Demo Shipments: ${dash.shipments.length}</span>
        <span class="cs-badge">Simulated Devices: ${dash.metrics.activeSimulatedIotDevices}</span>
      `;

      document.getElementById('sim-shipments-table').innerHTML = `
        <table class="cs-table">
          <thead>
            <tr>
              <th>Code</th>
              <th>Commodity</th>
              <th>Status</th>
              <th>Risk</th>
              <th>Est. Quality Life</th>
              <th>Mode / Provenance</th>
              <th>Control</th>
            </tr>
          </thead>
          <tbody>
            ${dash.shipments
              .map(
                (s) => `
              <tr>
                <td><span class="cs-code-pill">${escapeHtml(s.shipmentCode)}</span></td>
                <td><strong>${escapeHtml(s.commodityName)}</strong> (${s.quantity} ${escapeHtml(s.unit)})</td>
                <td>${statusBadge(s.status)}</td>
                <td>${riskBadge(s.currentRiskLevel)}</td>
                <td>${s.latestRemainingShelfLifeHours ?? '—'} h</td>
                <td>${provenanceBadge(s.monitoringMode === 'sensorless' ? 'EXTERNAL_ESTIMATE' : 'IOT_SIMULATED')}</td>
                <td>
                  <button
                    class="cs-btn cs-btn-secondary cs-btn-sm admin-toggle-mode"
                    data-id="${s._id}"
                    data-next="${s.monitoringMode === 'iot' ? 'sensorless' : 'iot'}"
                    type="button"
                  >
                    Switch to ${s.monitoringMode === 'iot' ? 'Sensorless' : 'IoT'}
                  </button>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>`;

      document.querySelectorAll('.admin-toggle-mode').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await apiRequest(`/api/demo/shipments/${btn.dataset.id}/mode`, {
              method: 'POST',
              body: JSON.stringify({ monitoringMode: btn.dataset.next })
            });
            showAlert(alertEl, `Updated shipment monitoring mode to ${btn.dataset.next.toUpperCase()}.`, 'ok');
            await refreshSimulationControls();
          } catch (err) {
            showAlert(alertEl, err.message, 'error');
          }
        });
      });
    }

    async function refreshSimulationControls() {
      await renderDemoControlBar(document.getElementById('admin-demo-bar'), refreshSimulationControls);
      await loadSimulationPanel();
    }

    document.querySelectorAll('.sim-inject-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          const ev = btn.dataset.event;
          await apiRequest('/api/demo/step', {
            method: 'POST',
            body: JSON.stringify({ injectEvent: ev })
          });
          showAlert(alertEl, `Injected simulation event: ${ev}.`, ev === 'recovery' ? 'ok' : 'warn');
          await refreshSimulationControls();
        } catch (err) {
          showAlert(alertEl, err.message, 'error');
        }
      });
    });

    document.getElementById('sim-create-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const commodityName = document.getElementById('sim-commodity').value;
        const monitoringMode = document.getElementById('sim-mode').value;
        const excursionMode = document.getElementById('sim-excursion').checked;
        const res = await apiRequest('/api/demo/scenario', {
          method: 'POST',
          body: JSON.stringify({ commodityName, monitoringMode, excursionMode })
        });
        showAlert(alertEl, `Generated demo scenario ${res.data.shipmentCode} (${commodityName}).`, 'ok');
        await refreshSimulationControls();
      } catch (err) {
        showAlert(alertEl, err.message, 'error');
      }
    });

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

    await Promise.all([refreshSimulationControls(), loadAdmin()]);
}
