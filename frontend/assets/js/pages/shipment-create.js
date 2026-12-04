import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  await mountAppShell({
    user,
    isDemo: false,
    activePage: 'shipment-create.html',
    title: 'Register New Shipment',
    subtitle: 'Configure commodity profile, Karnataka route coordinates, and IoT or sensorless monitoring mode.'
  });

  const alertEl = document.getElementById('create-alert');
  if (!['farmer', 'admin'].includes(user.role)) {
    showAlert(alertEl, 'Only farmers and administrators can register shipments.', 'warn');
  }

  // Default expected arrival 12 hours ahead
  const eta = new Date(Date.now() + 12 * 3600 * 1000);
  eta.setMinutes(eta.getMinutes() - eta.getTimezoneOffset());
  document.getElementById('expectedArrivalAt').value = eta.toISOString().slice(0, 16);

  const comSelect = document.getElementById('commodityProfileId');
  const noteEl = document.getElementById('commodity-note');
  const targetTempEl = document.getElementById('targetTempC');
  const varietyEl = document.getElementById('variety');
  let commodities = [];

  function syncCommodityDefaults() {
    const selected = commodities.find((c) => c._id === comSelect.value);
    if (!selected) return;
    targetTempEl.value = selected.referenceTempC;
    varietyEl.value = selected.variety;
    noteEl.textContent = `${selected.calibrationNote} Optimal: ${selected.recommendedTempRange.min}–${selected.recommendedTempRange.max}°C, baseline ${selected.baselineShelfLifeHours}h.`;
  }

  try {
    const [comRes, transRes, devRes] = await Promise.all([
      apiRequest('/api/commodities'),
      apiRequest('/api/users/transporters').catch(() => ({ data: [] })),
      apiRequest('/api/devices').catch(() => ({ data: [] }))
    ]);

    commodities = comRes.data || [];
    comSelect.innerHTML = commodities
      .map((c) => `<option value="${c._id}">${c.name} (${c.category}) — ${c.variety}</option>`)
      .join('');
    syncCommodityDefaults();
    comSelect.addEventListener('change', syncCommodityDefaults);

    const transSelect = document.getElementById('transporterId');
    for (const t of transRes.data || []) {
      transSelect.innerHTML += `<option value="${t.id}">${t.name} (${t.organization || t.email})</option>`;
    }

    const devSelect = document.getElementById('deviceId');
    for (const d of devRes.data || []) {
      devSelect.innerHTML += `<option value="${d._id}">${d.deviceId} (${d.isSimulatedDevice ? 'SIMULATED' : 'HARDWARE'})</option>`;
    }
  } catch (err) {
    showAlert(alertEl, err.message, 'error');
  }

  const modeSelect = document.getElementById('monitoringMode');
  const deviceGroup = document.getElementById('device-group');
  modeSelect.addEventListener('change', () => {
    deviceGroup.style.display = modeSelect.value === 'iot' ? 'block' : 'none';
  });

  document.getElementById('create-shipment-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = document.getElementById('create-btn');
    btn.disabled = true;
    try {
      const res = await apiRequest('/api/shipments', {
        method: 'POST',
        body: JSON.stringify({
          commodityProfileId: comSelect.value,
          variety: varietyEl.value.trim(),
          quantity: Number(document.getElementById('quantity').value),
          unit: document.getElementById('unit').value,
          origin: {
            name: document.getElementById('originName').value.trim(),
            lat: Number(document.getElementById('originLat').value),
            lng: Number(document.getElementById('originLng').value)
          },
          destination: {
            name: document.getElementById('destName').value.trim(),
            lat: Number(document.getElementById('destLat').value),
            lng: Number(document.getElementById('destLng').value)
          },
          expectedArrivalAt: new Date(document.getElementById('expectedArrivalAt').value).toISOString(),
          transporterId: document.getElementById('transporterId').value || null,
          monitoringMode: modeSelect.value,
          deviceId: modeSelect.value === 'iot' ? document.getElementById('deviceId').value || null : null,
          storageConfig: { targetTempC: Number(targetTempEl.value) },
          baselinePricePerUnit: Number(document.getElementById('baselinePricePerUnit').value),
          notes: document.getElementById('notes').value.trim()
        })
      });
      window.location.href = `./shipment-details.html?id=${res.data._id}`;
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
      btn.disabled = false;
    }
  });
}
