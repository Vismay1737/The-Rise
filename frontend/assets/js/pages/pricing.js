import { requireAuth } from '../auth.js';
import { apiRequest } from '../api.js';
import { mountAppShell } from '../../../components/shell.js';
import { escapeHtml, riskBadge, formatDateTime } from '../../../components/badges.js';
import { getQueryParam, showAlert } from '../ui.js';

const user = await requireAuth();
if (user) {
  await mountAppShell({
    user,
    isDemo: false,
    activePage: 'pricing.html',
    title: 'Dynamic Pricing Decision Support',
    subtitle: 'Suggested commercial price adjustments based on remaining shelf life and spoilage urgency.'
  });

  const alertEl = document.getElementById('price-alert');
  const selectEl = document.getElementById('shipment-select');

  async function loadHistory() {
    const res = await apiRequest(`/api/shipments/${selectEl.value}/pricing`);
    const list = res.data || [];
    const latest = list[0];

    document.getElementById('price-latest').innerHTML = latest
      ? `
      <div class="cs-card-header">
        <h2 class="cs-card-title">Suggested Price Estimate</h2>
        <span class="cs-badge cs-badge-info">Commercial Estimate Only</span>
      </div>
      <div class="cs-kpi-value">₹${latest.suggestedPriceRange.min} – ₹${latest.suggestedPriceRange.max}</div>
      <div class="cs-meta-row"><span>Original Price</span><span>₹${latest.originalPricePerUnit}</span></div>
      <div class="cs-meta-row"><span>Suggested Discount</span><span>${latest.estimatedDiscountPct}%</span></div>
      <div class="cs-meta-row"><span>Sale Urgency</span><span>${riskBadge(latest.urgencyOfSale === 'IMMEDIATE' ? 'CRITICAL' : latest.urgencyOfSale === 'MEDIUM' ? 'MODERATE' : latest.urgencyOfSale)}</span></div>
      <div class="cs-meta-row"><span>Rationale</span><span>${escapeHtml(latest.reason)}</span></div>`
      : '<div class="cs-empty">No pricing suggestions generated yet for this shipment.</div>';

    document.getElementById('price-history').innerHTML = `
      <div class="cs-card-header"><h2 class="cs-card-title">Pricing History</h2></div>
      ${
        list.length
          ? `<table class="cs-table">
              <thead><tr><th>Date</th><th>Suggested Range</th><th>Discount</th><th>Urgency</th></tr></thead>
              <tbody>
                ${list
                  .map(
                    (p) => `
                  <tr>
                    <td>${formatDateTime(p.createdAt)}</td>
                    <td>₹${p.suggestedPriceRange.min} – ₹${p.suggestedPriceRange.max}</td>
                    <td>${p.estimatedDiscountPct}%</td>
                    <td>${escapeHtml(p.urgencyOfSale)}</td>
                  </tr>`
                  )
                  .join('')}
              </tbody>
            </table>`
          : '<div class="cs-empty">Empty</div>'
      }`;
  }

  async function init() {
    const res = await apiRequest('/api/shipments');
    const list = res.data || [];
    if (!list.length) {
      showAlert(alertEl, 'No shipments available.', 'warn');
      return;
    }
    selectEl.innerHTML = list
      .map((s) => `<option value="${s._id}">${s.shipmentCode} — ${s.commodityName}</option>`)
      .join('');
    const qId = getQueryParam('id');
    if (qId && list.some((s) => s._id === qId)) selectEl.value = qId;
    await loadHistory();
  }

  selectEl.addEventListener('change', loadHistory);
  document.getElementById('price-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const refVal = document.getElementById('market-ref').value;
    try {
      await apiRequest('/api/pricing/recommend', {
        method: 'POST',
        body: JSON.stringify({
          shipmentId: selectEl.value,
          marketReferencePrice: refVal ? Number(refVal) : null
        })
      });
      showAlert(alertEl, 'Commercial price suggestion generated.', 'ok');
      loadHistory();
    } catch (err) {
      showAlert(alertEl, err.message, 'error');
    }
  });

  init().catch((err) => showAlert(alertEl, err.message, 'error'));
}
