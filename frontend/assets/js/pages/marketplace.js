import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { renderAppShell } from '../../components/shell.js';
import { escapeHtml, statusBadge, formatDateTime } from '../../components/badges.js';
import { showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  renderAppShell({
    user,
    activePage: 'marketplace.html',
    title: 'Cold-Storage Rental Marketplace',
    subtitle: 'Discover available cold-storage capacity and manage facility booking requests.'
  });

  const alertEl = document.getElementById('mkt-alert');
  if (['warehouse_operator', 'admin'].includes(user.role)) {
    document.getElementById('operator-panel').hidden = false;
  }

  async function loadFacilities() {
    const params = new URLSearchParams();
    const city = document.getElementById('f-city').value.trim();
    const com = document.getElementById('f-com').value.trim();
    const cap = document.getElementById('f-cap').value;
    if (city) params.set('city', city);
    if (com) params.set('commodity', com);
    if (cap) params.set('minCapacity', cap);

    const res = await apiRequest(`/api/storage?${params.toString()}`);
    const list = res.data || [];
    const grid = document.getElementById('facilities-grid');

    if (!list.length) {
      grid.innerHTML = '<div class="cs-card cs-empty">No facilities match your criteria.</div>';
      return;
    }

    grid.innerHTML = list
      .map(
        (f) => `
      <article class="cs-card">
        <div class="cs-card-header">
          <h2 class="cs-card-title">${escapeHtml(f.name)}</h2>
          <span class="cs-badge ${f.isAvailable ? 'cs-badge-ok' : 'cs-badge-err'}">${f.isAvailable ? 'Available' : 'Full'}</span>
        </div>
        <div class="cs-meta-row"><span>Location</span><span>${escapeHtml(f.location.city)} — ${escapeHtml(f.location.address)}</span></div>
        <div class="cs-meta-row"><span>Storage Type / Temp</span><span>${escapeHtml(f.storageType)} (${f.temperatureRange.min}–${f.temperatureRange.max}°C)</span></div>
        <div class="cs-meta-row"><span>Available Capacity</span><strong>${f.availableCapacityMt} / ${f.totalCapacityMt} MT</strong></div>
        <div class="cs-meta-row"><span>Rate</span><span>$${f.rentalPricePerMtDay} / MT / day</span></div>
        <div class="cs-meta-row"><span>Commodities</span><span>${escapeHtml(f.supportedCommodities.join(', '))}</span></div>
        ${
          ['farmer', 'admin'].includes(user.role) && f.isAvailable
            ? `<form class="book-form cs-row" data-id="${f._id}" style="margin-top:0.85rem;">
                 <input name="commodityName" class="cs-input" style="width:125px;" value="${escapeHtml(f.supportedCommodities[0] || 'Tomato')}" required />
                 <input name="requestedCapacityMt" class="cs-input" type="number" step="0.1" min="0.1" max="${f.availableCapacityMt}" value="1" style="width:85px;" required />
                 <input name="durationDays" class="cs-input" type="number" min="1" value="3" style="width:70px;" required />
                 <button class="cs-btn cs-btn-sm" type="submit">Request Space</button>
               </form>`
            : ''
        }
      </article>`
      )
      .join('');

    document.querySelectorAll('.book-form').forEach((form) => {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          await apiRequest(`/api/storage/${form.dataset.id}/requests`, {
            method: 'POST',
            body: JSON.stringify({
              commodityName: form.commodityName.value.trim(),
              requestedCapacityMt: Number(form.requestedCapacityMt.value),
              startDate: new Date().toISOString(),
              durationDays: Number(form.durationDays.value)
            })
          });
          showAlert(alertEl, 'Storage rental request submitted.', 'ok');
          loadRequests();
        } catch (err) {
          showAlert(alertEl, err.message, 'error');
        }
      });
    });
  }

  async function loadRequests() {
    const res = await apiRequest('/api/storage/requests');
    const list = res.data || [];
    const el = document.getElementById('requests-table');
    if (!list.length) {
      el.innerHTML = '<div class="cs-empty">No storage rental requests found.</div>';
      return;
    }

    el.innerHTML = `
      <table class="cs-table">
        <thead><tr><th>Facility</th><th>Farmer</th><th>Commodity</th><th>Capacity</th><th>Duration</th><th>Status</th><th>Date</th><th>Action</th></tr></thead>
        <tbody>
          ${list
            .map(
              (r) => `
            <tr>
              <td>${escapeHtml(r.facilityId?.name || '—')}</td>
              <td>${escapeHtml(r.farmerId?.name || '—')}</td>
              <td>${escapeHtml(r.commodityName)}</td>
              <td>${r.requestedCapacityMt} MT</td>
              <td>${r.durationDays} days</td>
              <td>${statusBadge(r.status)}</td>
              <td>${formatDateTime(r.createdAt)}</td>
              <td>
                ${
                  r.status === 'pending' && ['warehouse_operator', 'admin'].includes(user.role)
                    ? `<div class="cs-row">
                         <button class="cs-btn cs-btn-sm req-act" data-id="${r._id}" data-status="approved" type="button">Approve</button>
                         <button class="cs-btn cs-btn-danger cs-btn-sm req-act" data-id="${r._id}" data-status="rejected" type="button">Reject</button>
                       </div>`
                    : ''
                }
              </td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;

    document.querySelectorAll('.req-act').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await apiRequest(`/api/storage/requests/${btn.dataset.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: btn.dataset.status })
          });
          showAlert(alertEl, `Request ${btn.dataset.status}.`, 'ok');
          loadFacilities();
          loadRequests();
        } catch (err) {
          showAlert(alertEl, err.message, 'error');
        }
      });
    });
  }

  document.getElementById('fac-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      const cap = Number(document.getElementById('fac-cap').value);
      await apiRequest('/api/storage', {
        method: 'POST',
        body: JSON.stringify({
          name: document.getElementById('fac-name').value.trim(),
          location: {
            city: document.getElementById('fac-city').value.trim(),
            address: document.getElementById('fac-addr').value.trim(),
            lat: 37.5,
            lng: -122.0
          },
          supportedCommodities: document
            .getElementById('fac-coms')
            .value.split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          temperatureRange: { min: 0, max: 14 },
          totalCapacityMt: cap,
          availableCapacityMt: cap,
          rentalPricePerMtDay: Number(document.getElementById('fac-price').value)
        })
      });
      showAlert(alertEl, 'Cold-storage facility listed.', 'ok');
      e.target.reset();
      loadFacilities();
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  document.getElementById('f-btn').addEventListener('click', loadFacilities);
  Promise.all([loadFacilities(), loadRequests()]).catch((err) => showAlert(alertEl, err.message, 'error'));
}
