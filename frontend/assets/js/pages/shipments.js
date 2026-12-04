import { getActiveUser, fetchShipments, fetchCommodities, getDemoState, isLiveSession } from '../data-service.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, riskBadge, statusBadge } from '../../../components/badges.js';
import { renderShipmentCard } from '../../../components/shipment-cards.js';
import { openModal, closeModal } from '../../../components/modals.js';
import { showAlert } from '../ui.js';

const { user, isDemo } = await getActiveUser();
let shipments = [];
let commodities = [];
let search = '';
let page = 1;
const pageSize = 6;

await mountAppShell({
  user,
  isDemo,
  activePage: 'shipments.html',
  title: 'Shipment Management',
  subtitle: 'Search, filter, sort, and register cold-chain shipments.',
  onSearch: (q) => {
    search = q.toLowerCase();
    page = 1;
    renderAll();
  }
});

const alertEl = document.getElementById('ship-alert');

async function loadInitial() {
  const [sRes, cRes] = await Promise.all([fetchShipments(), fetchCommodities()]);
  shipments = sRes.shipments;
  commodities = cRes;
  renderAll();
}

function getFilteredSorted() {
  const fStatus = document.getElementById('f-status').value;
  const fRisk = document.getElementById('f-risk').value;
  const fMode = document.getElementById('f-mode').value;
  const sortBy = document.getElementById('sort-by').value;

  const list = shipments.filter((s) => {
    if (fStatus && s.status !== fStatus) return false;
    if (fRisk && s.currentRiskLevel !== fRisk) return false;
    if (fMode && s.monitoringMode !== fMode) return false;
    if (search) {
      const hay = `${s.shipmentCode} ${s.commodityName} ${s.origin?.name} ${s.destination?.name}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  list.sort((a, b) => {
    if (sortBy === 'shelfAsc') return (a.latestRemainingShelfLifeHours ?? 999) - (b.latestRemainingShelfLifeHours ?? 999);
    if (sortBy === 'shelfDesc') return (b.latestRemainingShelfLifeHours ?? 0) - (a.latestRemainingShelfLifeHours ?? 0);
    return String(a.shipmentCode).localeCompare(String(b.shipmentCode));
  });
  return list;
}

function renderAll() {
  const filtered = getFilteredSorted();
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  if (page > totalPages) page = totalPages;
  const slice = filtered.slice((page - 1) * pageSize, page * pageSize);

  document.getElementById('ship-count-label').textContent = `${filtered.length} shipment(s)`;
  document.getElementById('ship-cards-grid').innerHTML = slice.length
    ? slice.slice(0, 3).map(renderShipmentCard).join('')
    : '<div class="cs-card cs-empty" style="grid-column:1/-1;">No matching shipments.</div>';

  document.getElementById('ship-cards-grid').querySelectorAll('.cs-shipment-card').forEach((el) => {
    el.addEventListener('click', () => {
      window.location.href = `./monitoring.html?code=${encodeURIComponent(el.dataset.code)}&id=${encodeURIComponent(el.dataset.shipmentId)}`;
    });
  });

  document.getElementById('shipments-table').innerHTML = slice.length
    ? `<table class="cs-table">
        <thead>
          <tr>
            <th>Shipment ID</th><th>Commodity</th><th>Quantity</th><th>Origin &rarr; Destination</th>
            <th>Transporter</th><th>Mode</th><th>Status</th><th>Risk</th><th>Est. Shelf Life</th><th></th>
          </tr>
        </thead>
        <tbody>
          ${slice
            .map(
              (s) => `
            <tr>
              <td><span class="cs-code-pill">${escapeHtml(s.shipmentCode)}</span></td>
              <td><strong>${escapeHtml(s.commodityName)}</strong></td>
              <td>${escapeHtml(s.quantity)} ${escapeHtml(s.unit)}</td>
              <td>${escapeHtml(s.origin?.name)} &rarr; ${escapeHtml(s.destination?.name)}</td>
              <td>${escapeHtml(s.transporterName || s.transporterId?.name || 'Assigned Fleet')}</td>
              <td><span class="cs-badge ${s.monitoringMode === 'iot' ? 'cs-badge-sim' : 'cs-badge-teal'}">${escapeHtml(s.monitoringMode)}</span></td>
              <td>${statusBadge(s.status)}</td>
              <td>${riskBadge(s.currentRiskLevel)}</td>
              <td><strong>${s.latestRemainingShelfLifeHours ?? '—'} h</strong></td>
              <td><a class="cs-btn cs-btn-secondary cs-btn-sm" href="./monitoring.html?code=${encodeURIComponent(s.shipmentCode)}&id=${encodeURIComponent(s._id)}">Inspect</a></td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`
    : '<div class="cs-empty">No shipments match your filter criteria.</div>';

  document.getElementById('pagination-bar').innerHTML = `
    <button class="cs-btn cs-btn-secondary cs-btn-sm" id="prev-pg" ${page <= 1 ? 'disabled' : ''} type="button">Previous</button>
    <span style="font-size:0.78rem;color:var(--cs-text-secondary);">Page ${page} of ${totalPages}</span>
    <button class="cs-btn cs-btn-secondary cs-btn-sm" id="next-pg" ${page >= totalPages ? 'disabled' : ''} type="button">Next</button>
  `;
  document.getElementById('prev-pg').addEventListener('click', () => { page -= 1; renderAll(); });
  document.getElementById('next-pg').addEventListener('click', () => { page += 1; renderAll(); });
}

document.getElementById('view-hybrid-btn').addEventListener('click', (e) => {
  e.target.classList.add('active');
  document.getElementById('view-table-btn').classList.remove('active');
  document.getElementById('ship-cards-section').hidden = false;
});
document.getElementById('view-table-btn').addEventListener('click', (e) => {
  e.target.classList.add('active');
  document.getElementById('view-hybrid-btn').classList.remove('active');
  document.getElementById('ship-cards-section').hidden = true;
});

['f-status', 'f-risk', 'f-mode', 'sort-by'].forEach((id) => {
  document.getElementById(id).addEventListener('change', () => { page = 1; renderAll(); });
});

document.getElementById('open-create-modal').addEventListener('click', () => {
  const comOpts = commodities
    .map((c) => `<option value="${escapeHtml(c._id)}">${escapeHtml(c.name)} (${c.recommendedTempRange.min}–${c.recommendedTempRange.max}°C)</option>`)
    .join('');

  openModal(
    'Register New Cold-Chain Shipment',
    `<form id="modal-ship-form">
      <div class="cs-grid-2">
        <div class="cs-form-group"><label class="cs-label">Commodity</label><select class="cs-select" id="m-com" required>${comOpts}</select></div>
        <div class="cs-form-group"><label class="cs-label">Monitoring Mode</label><select class="cs-select" id="m-mode"><option value="iot">IoT Sensor Mode</option><option value="sensorless">Sensorless Weather Mode</option></select></div>
        <div class="cs-form-group"><label class="cs-label">Quantity</label><input class="cs-input" id="m-qty" type="number" min="1" value="600" required /></div>
        <div class="cs-form-group"><label class="cs-label">Unit</label><select class="cs-select" id="m-unit"><option value="kg">kg</option><option value="litres">litres</option><option value="MT">MT</option></select></div>
        <div class="cs-form-group"><label class="cs-label">Origin</label><input class="cs-input" id="m-origin" value="Kundapura Farm Belt, Udupi" required /></div>
        <div class="cs-form-group"><label class="cs-label">Destination</label><input class="cs-input" id="m-dest" value="Mangaluru Central Yard, KA" required /></div>
        <div class="cs-form-group"><label class="cs-label">Transporter</label><input class="cs-input" id="m-trans" value="FrostLine Reefer #12" required /></div>
        <div class="cs-form-group"><label class="cs-label">Target Temp (°C)</label><input class="cs-input" id="m-temp" type="number" step="0.5" value="12" required /></div>
      </div>
      <div class="cs-row" style="justify-content:flex-end;margin-top:0.5rem;">
        <button class="cs-btn" type="submit">Create Shipment</button>
      </div>
    </form>`,
    () => {
      document.getElementById('modal-ship-form').addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const selectedCom = commodities.find((c) => c._id === document.getElementById('m-com').value) || commodities[0];
        const qty = Number(document.getElementById('m-qty').value);
        const unit = document.getElementById('m-unit').value;
        const originName = document.getElementById('m-origin').value.trim();
        const destName = document.getElementById('m-dest').value.trim();
        const mode = document.getElementById('m-mode').value;
        const targetTemp = Number(document.getElementById('m-temp').value);

        if (isLiveSession()) {
          try {
            await apiRequest('/api/shipments', {
              method: 'POST',
              body: JSON.stringify({
                commodityProfileId: selectedCom._id,
                quantity: qty,
                unit,
                origin: { name: originName, lat: 13.6316, lng: 74.69 },
                destination: { name: destName, lat: 12.9141, lng: 74.856 },
                expectedArrivalAt: new Date(Date.now() + 10 * 3600000).toISOString(),
                monitoringMode: mode,
                storageConfig: { targetTempC: targetTemp }
              })
            });
            closeModal();
            showAlert(alertEl, 'Shipment registered on backend.', 'ok');
            await loadInitial();
            return;
          } catch (err) {
            showAlert(alertEl, err.message, 'error');
            return;
          }
        }

        const code = `CS-${Math.floor(1030 + Math.random() * 900)}`;
        getDemoState().shipments.unshift({
          _id: `ship-${Date.now()}`,
          shipmentCode: code,
          commodityName: selectedCom.name,
          quantity: qty,
          unit,
          origin: { name: originName, lat: 13.6316, lng: 74.69 },
          destination: { name: destName, lat: 12.9141, lng: 74.856 },
          transporterName: document.getElementById('m-trans').value.trim(),
          monitoringMode: mode,
          status: 'created',
          currentRiskLevel: 'LOW',
          latestRemainingShelfLifeHours: selectedCom.baselineShelfLifeHours,
          baselineShelfLifeHours: selectedCom.baselineShelfLifeHours,
          currentTempC: targetTemp,
          updatedAt: new Date().toISOString()
        });
        closeModal();
        showAlert(alertEl, `Demo shipment ${code} created.`, 'ok');
        await loadInitial();
      });
    }
  );
});

loadInitial();
