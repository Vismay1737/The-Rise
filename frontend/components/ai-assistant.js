import { escapeHtml, riskBadge } from './badges.js';
import { iconSvg } from './icons.js';
import { fetchShipments, fetchAlerts } from '../assets/js/data-service.js';

const SUGGESTED_PROMPTS = [
  'Which shipments are currently at risk?',
  'Why is shipment CS-1025 showing high risk?',
  'Which shipment needs immediate inspection?',
  'Compare the available routes.',
  "Show today's temperature excursions."
];

async function buildAssistantReply(question) {
  const q = question.toLowerCase();
  const [{ shipments }, alerts] = await Promise.all([fetchShipments(), fetchAlerts()]);

  const risky = shipments.filter((s) => ['HIGH', 'CRITICAL', 'MODERATE'].includes(s.currentRiskLevel));
  const highRisk = shipments.filter((s) => ['HIGH', 'CRITICAL'].includes(s.currentRiskLevel));
  const openAlerts = alerts.filter((a) => !a.acknowledged);

  if (q.includes('cs-1025') || q.includes('high risk')) {
    const target = shipments.find((s) => s.shipmentCode === 'CS-1025') || highRisk[0];
    if (target) {
      return `${target.shipmentCode} (${target.commodityName}) is flagged ${target.currentRiskLevel} RISK with ~${target.latestRemainingShelfLifeHours}h estimated shelf life remaining. Current temperature is ${target.currentTempC ?? 'elevated'}°C against a 0–2°C target with a ${target.delayMinutes || 95}-minute transit delay. Recommended action: prioritize delivery or transfer to Karavali Marine Chill Hub (Mangaluru).`;
    }
  }

  if (q.includes('currently at risk') || q.includes('at risk')) {
    if (!risky.length) return 'All tracked shipments are currently within LOW risk thresholds.';
    return `${risky.length} shipment(s) require attention: ${risky
      .map((s) => `${s.shipmentCode} (${s.commodityName}, ${s.currentRiskLevel}, ${s.latestRemainingShelfLifeHours ?? '—'}h est.)`)
      .join('; ')}.`;
  }

  if (q.includes('immediate inspection') || q.includes('inspect')) {
    const sensorlessMod = shipments.find((s) => s.monitoringMode === 'sensorless');
    const urgent = highRisk[0] || sensorlessMod || shipments[0];
    return urgent
      ? `Priority inspection recommended for ${urgent.shipmentCode} (${urgent.commodityName}). ${
          urgent.monitoringMode === 'sensorless'
            ? 'Sensorless mode has high temperature uncertainty — perform a direct handheld probe check.'
            : `Estimated remaining shelf life is ${urgent.latestRemainingShelfLifeHours}h; inspect cooling unit airflow and door seals.`
        }`
      : 'No shipments currently require immediate inspection.';
  }

  if (q.includes('route')) {
    return 'Route Intelligence recommends the Cooler Express Corridor (+12% distance, minimal traffic delay) over Direct Highway heat congestion, saving an estimated 6.5 hours of freshness degradation. Note: simulated route comparison is clearly labelled in Route Intelligence.';
  }

  if (q.includes('excursion') || q.includes('temperature')) {
    const tempAlerts = alerts.filter((a) => a.title.toLowerCase().includes('temp') || a.title.toLowerCase().includes('excursion') || a.title.toLowerCase().includes('heat'));
    if (!tempAlerts.length) return 'No temperature excursion alerts recorded today.';
    return `${tempAlerts.length} thermal event(s) logged: ${tempAlerts
      .slice(0, 3)
      .map((a) => `${a.shipmentCode}: ${a.title}`)
      .join(' | ')}.`;
  }

  return `Summary: ${shipments.length} active shipments tracked, ${highRisk.length} high-risk, ${openAlerts.length} open alerts. Predictions are quality estimates only and do not certify food safety.`;
}

export async function renderRightIntelligencePanel(railEl) {
  if (!railEl) return;
  const [{ shipments }, alerts] = await Promise.all([fetchShipments(), fetchAlerts()]);
  const openAlerts = alerts.filter((a) => !a.acknowledged);
  const topRisk = shipments.find((s) => ['HIGH', 'CRITICAL'].includes(s.currentRiskLevel)) || shipments[0];

  railEl.innerHTML = `
    <div class="cs-card-elevated" style="padding:0.85rem 1rem;">
      <div class="cs-row" style="justify-content:space-between;margin-bottom:0.35rem;">
        <span class="cs-card-title" style="font-size:0.88rem;">${iconSvg('sparkles', 15)} COLD SIGHT Intelligence</span>
        <span class="cs-badge cs-badge-teal">Active</span>
      </div>
      <div style="font-size:0.75rem;color:var(--cs-text-secondary);">
        Decision-support insights derived from telemetry &amp; physics models.
      </div>
    </div>

    <section class="cs-chat-box">
      <div id="ai-chat-messages" class="cs-chat-messages">
        <div class="cs-msg cs-msg-ai">
          Hello. I am <strong>COLD SIGHT Intelligence</strong>. Ask about at-risk cargo, thermal excursions, inspection priority, or route options.
        </div>
      </div>

      <div class="cs-prompt-chips">
        ${SUGGESTED_PROMPTS.map(
          (p) => `<button class="cs-prompt-chip" type="button">${escapeHtml(p)}</button>`
        ).join('')}
      </div>

      <form id="ai-chat-form" class="cs-chat-input-row">
        <input id="ai-chat-input" class="cs-input" style="padding:0.42rem 0.65rem;font-size:0.8rem;" placeholder="Ask about shipments..." required />
        <button class="cs-btn cs-btn-sm" type="submit" aria-label="Send">${iconSvg('send', 14)}</button>
      </form>
    </section>

    <section class="cs-card" style="padding:0.95rem;">
      <div class="cs-card-header" style="margin-bottom:0.6rem;">
        <h3 class="cs-card-title" style="font-size:0.84rem;">Recommended Action</h3>
        ${topRisk ? riskBadge(topRisk.currentRiskLevel) : ''}
      </div>
      <div style="font-size:0.8rem;color:var(--cs-text-primary);font-weight:600;">
        ${
          topRisk && ['HIGH', 'CRITICAL'].includes(topRisk.currentRiskLevel)
            ? `Prioritize ${escapeHtml(topRisk.shipmentCode)} (${escapeHtml(topRisk.commodityName)})`
            : 'Maintain cold-chain setpoints'
        }
      </div>
      <div style="font-size:0.76rem;color:var(--cs-text-secondary);margin-top:0.25rem;">
        ${
          topRisk && ['HIGH', 'CRITICAL'].includes(topRisk.currentRiskLevel)
            ? 'Elevated exposure detected. Inspect cooling unit or allocate cold storage.'
            : 'Active cargo remains within recommended temperature bands.'
        }
      </div>
      <a class="cs-btn cs-btn-secondary cs-btn-sm" style="margin-top:0.65rem;width:100%;" href="./predictions.html">Open AI Predictions</a>
    </section>

    <section class="cs-card" style="padding:0.95rem;">
      <div class="cs-card-header" style="margin-bottom:0.55rem;">
        <h3 class="cs-card-title" style="font-size:0.84rem;">Recent Alerts (${openAlerts.length})</h3>
        <a href="./alerts.html" style="font-size:0.74rem;">All</a>
      </div>
      <div class="cs-stack" style="gap:0.5rem;">
        ${openAlerts
          .slice(0, 3)
          .map(
            (a) => `
          <div style="font-size:0.76rem;padding-bottom:0.45rem;border-bottom:1px solid var(--cs-border);">
            <div class="cs-row" style="justify-content:space-between;">
              <span class="cs-code-pill">${escapeHtml(a.shipmentCode)}</span>
              ${riskBadge(a.severity === 'WARNING' ? 'MODERATE' : a.severity)}
            </div>
            <div style="margin-top:0.2rem;color:var(--cs-text-primary);">${escapeHtml(a.title)}</div>
          </div>`
          )
          .join('') || '<div class="cs-empty" style="padding:0.5rem;">No open alerts</div>'}
      </div>
    </section>

    <section class="cs-card" style="padding:0.9rem;">
      <div class="cs-card-title" style="font-size:0.82rem;margin-bottom:0.45rem;">System Status</div>
      <div class="cs-meta-row" style="font-size:0.76rem;"><span>Physics Engine</span><span class="cs-badge cs-badge-ok">Ready</span></div>
      <div class="cs-meta-row" style="font-size:0.76rem;"><span>Telemetry Stream</span><span class="cs-badge cs-badge-teal">Active</span></div>
      <div class="cs-meta-row" style="font-size:0.76rem;"><span>Ed25519 Ledger</span><span class="cs-badge cs-badge-ok">Enabled</span></div>
    </section>
  `;

  const msgsEl = document.getElementById('ai-chat-messages');
  const inputEl = document.getElementById('ai-chat-input');

  async function sendQuestion(text) {
    if (!text.trim()) return;
    msgsEl.innerHTML += `<div class="cs-msg cs-msg-user">${escapeHtml(text)}</div>`;
    const reply = await buildAssistantReply(text);
    msgsEl.innerHTML += `<div class="cs-msg cs-msg-ai">${escapeHtml(reply)}</div>`;
    msgsEl.scrollTop = msgsEl.scrollHeight;
  }

  railEl.querySelectorAll('.cs-prompt-chip').forEach((chip) => {
    chip.addEventListener('click', () => sendQuestion(chip.textContent));
  });

  document.getElementById('ai-chat-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const val = inputEl.value;
    inputEl.value = '';
    sendQuestion(val);
  });
}
