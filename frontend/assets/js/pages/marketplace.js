import { getActiveUser, fetchFacilities, fetchStorageRequests, getDemoState, isLiveSession } from '../data-service.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, statusBadge, formatDateTime } from '../../../components/badges.js';
import { openModal, closeModal } from '../../../components/modals.js';
import { iconSvg } from '../../../components/icons.js';
import { showAlert } from '../ui.js';

const { user, isDemo } = await getActiveUser();
let search = '';

await mountAppShell({
  user,
  isDemo,
  activePage: 'marketplace.html',
  title: 'Cold Storage Marketplace',
  subtitle: 'Browse available refrigerated capacity, inspect specs, and submit storage requests.',
  onSearch: (q) => {
    search = q.toLowerCase();
    renderFacilities();
  }
});

const alertEl = document.getElementById('mkt-alert');

async function renderFacilities() {
  const facilities = await fetchFacilities();
  const city = document.getElementById('f-city').value.trim().toLowerCase();
  const com = document.getElementById('f-com').value.trim().toLowerCase();
  const cap = Number(document.getElementById('f-cap').value || 0);

  const filtered = facilities.filter((f) => {
    if (city && !(f.location?.city || '').toLowerCase().includes(city)) return false;
    if (com && !(f.supportedCommodities || []).some((c) => c.toLowerCase().includes(com))) return false;
    if (cap && (f.availableCapacityMt || 0) < cap) return false;
    if (search && !`${f.name} ${f.location?.city} ${(f.supportedCommodities || []).join(' ')}`.toLowerCase().includes(search)) return false;
    return true;
  });

  const grid = document.getElementById('facilities-grid');
  grid.innerHTML = filtered.length
    ? filtered
        .map(
          (f) => `
      <article class="cs-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:0.85rem;">
        <div>
          <div style="height:86px;border-radius:var(--cs-radius-sm);background:var(--cs-bg-secondary);border:1px solid var(--cs-border);display:flex;align-items:center;justify-content:space-between;padding:0.85rem 1rem;margin-bottom:0.85rem;">
            <div style="color:var(--cs-primary-green);">${iconSvg('coldStorage', 28)}</div>
            <div style="text-align:right;">
              <div style="font-family:var(--cs-font-mono);font-weight:700;font-size:1rem;">${f.temperatureRange?.min}–${f.temperatureRange?.max}°C</div>
              <div style="font-size:0.7rem;color:var(--cs-text-secondary);">${escapeHtml(f.storageType)}</div>
            </div>
          </div>
          <div class="cs-card-header" style="margin-bottom:0.45rem;">
            <h3 class="cs-card-title">${escapeHtml(f.name)}</h3>
            <span class="cs-badge ${f.isAvailable ? 'cs-badge-ok' : 'cs-badge-err'}">${f.isAvailable ? 'Available' : 'Full'}</span>
          </div>
          <div class="cs-meta-row"><span>Location</span><span>${escapeHtml(f.location?.city)}</span></div>
          <div class="cs-meta-row"><span>Available Capacity</span><strong>${f.availableCapacityMt} / ${f.totalCapacityMt} MT</strong></div>
          <div class="cs-meta-row"><span>Rate</span><strong>$${f.rentalPricePerMtDay} / MT / day</strong></div>
          <div style="font-size:0.75rem;color:var(--cs-text-secondary);margin-top:0.5rem;">
            Supports: ${escapeHtml((f.supportedCommodities || []).join(', '))}
          </div>
        </div>

        <div class="cs-row" style="justify-content:space-between;">
          <button class="cs-btn cs-btn-secondary cs-btn-sm fac-detail-btn" data-id="${escapeHtml(f._id)}" type="button">Facility Details</button>
          <button class="cs-btn cs-btn-sm fac-req-btn" data-id="${escapeHtml(f._id)}" ${f.isAvailable ? '' : 'disabled'} type="button">Request Storage</button>
        </div>
      </article>`
        )
        .join('')
    : '<div class="cs-card cs-empty" style="grid-column:1/-1;">No cold-storage facilities match your filters.</div>';

  grid.querySelectorAll('.fac-detail-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = facilities.find((item) => item._id === btn.dataset.id);
      if (!f) return;
      openModal(
        f.name,
        `<div class="cs-meta-row"><span>Address</span><span>${escapeHtml(f.location?.address)}, ${escapeHtml(f.location?.city)}</span></div>
         <div class="cs-meta-row"><span>Storage Type</span><span>${escapeHtml(f.storageType)}</span></div>
         <div class="cs-meta-row"><span>Temperature Band</span><span>${f.temperatureRange?.min}–${f.temperatureRange?.max}°C</span></div>
         <div class="cs-meta-row"><span>Available Capacity</span><strong>${f.availableCapacityMt} MT</strong></div>
         <div class="cs-meta-row"><span>Contact</span><span>${escapeHtml(f.contactInfo?.phone || '—')} · ${escapeHtml(f.contactInfo?.email || '—')}</span></div>`
      );
    });
  });

  grid.querySelectorAll('.fac-req-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const f = facilities.find((item) => item._id === btn.dataset.id);
      if (!f) return;
      openModal(
        `Request Storage — ${f.name}`,
        `<form id="req-storage-form">
          <div class="cs-form-group"><label class="cs-label">Commodity</label><input class="cs-input" id="r-com" value="${escapeHtml(f.supportedCommodities[0] || 'Tomato')}" required /></div>
          <div class="cs-form-group"><label class="cs-label">Capacity Needed (MT, max ${f.availableCapacityMt})</label><input class="cs-input" id="r-cap" type="number" step="0.1" min="0.1" max="${f.availableCapacityMt}" value="2" required /></div>
          <div class="cs-form-group"><label class="cs-label">Duration (days)</label><input class="cs-input" id="r-days" type="number" min="1" value="3" required /></div>
          <button class="cs-btn" type="submit">Submit Storage Request</button>
        </form>`,
        () => {
          document.getElementById('req-storage-form').addEventListener('submit', async (ev) => {
            ev.preventDefault();
            const payload = {
              commodityName: document.getElementById('r-com').value.trim(),
              requestedCapacityMt: Number(document.getElementById('r-cap').value),
              startDate: new Date().toISOString(),
              durationDays: Number(document.getElementById('r-days').value)
            };
            if (isLiveSession() && !f._id.startsWith('fac-')) {
              await apiRequest(`/api/storage/${f._id}/requests`, { method: 'POST', body: JSON.stringify(payload) });
            } else {
              getDemoState().requests.unshift({
                _id: `req-${Date.now()}`,
                facilityName: f.name,
                ...payload,
                status: 'pending',
                createdAt: new Date().toISOString()
              });
            }
            closeModal();
            showAlert(alertEl, `Storage request submitted for ${f.name}.`, 'ok');
            renderRequests();
          });
        }
      );
    });
  });
}

async function renderRequests() {
  const list = await fetchStorageRequests();
  document.getElementById('requests-table').innerHTML = list.length
    ? `<table class="cs-table">
        <thead><tr><th>Facility</th><th>Commodity</th><th>Capacity</th><th>Duration</th><th>Status</th><th>Requested</th></tr></thead>
        <tbody>
          ${list
            .map(
              (r) => `
            <tr>
              <td><strong>${escapeHtml(r.facilityName || r.facilityId?.name || 'Facility')}</strong></td>
              <td>${escapeHtml(r.commodityName)}</td>
              <td>${r.requestedCapacityMt} MT</td>
              <td>${r.durationDays} days</td>
              <td>${statusBadge(r.status)}</td>
              <td>${formatDateTime(r.createdAt)}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : '<div class="cs-empty">No storage requests submitted yet.</div>';
}

document.getElementById('f-apply').addEventListener('click', renderFacilities);
renderFacilities();
renderRequests();
