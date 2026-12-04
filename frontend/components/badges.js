export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function riskBadge(risk) {
  const map = {
    LOW: ['cs-badge-ok', 'LOW RISK'],
    MODERATE: ['cs-badge-warn', 'MODERATE RISK'],
    HIGH: ['cs-badge-err', 'HIGH RISK'],
    CRITICAL: ['cs-badge-err', 'CRITICAL'],
    UNKNOWN: ['cs-badge-muted', 'UNKNOWN']
  };
  const [cls, text] = map[risk] || ['cs-badge-muted', risk || 'UNKNOWN'];
  return `<span class="cs-badge ${cls}">${escapeHtml(text)}</span>`;
}

export function provenanceBadge(source) {
  const labels = {
    IOT_MEASURED: ['cs-badge-ok', 'Live Sensor Data'],
    IOT_SIMULATED: ['cs-badge-sim', 'Simulated Sensor Data'],
    EXTERNAL_ESTIMATE: ['cs-badge-teal', 'External Env. Estimate'],
    SIMULATED_FALLBACK: ['cs-badge-sim', 'Simulated Env. Fallback'],
    AI_PREDICTION: ['cs-badge-teal', 'AI Estimate (Not Safety Cert)'],
    AI_GENERATED: ['cs-badge-teal', 'AI Estimate'],
    VERIFIED_SYSTEM: ['cs-badge-ok', 'Verified'],
    GPS_MEASURED: ['cs-badge-ok', 'Live GPS'],
    GPS_SIMULATED: ['cs-badge-sim', 'Simulated GPS'],
    ROUTE_INTERPOLATED: ['cs-badge-teal', 'Route Estimate'],
    DEMO_DATA: ['cs-badge-sim', 'Demo Data']
  };
  const [cls, text] = labels[source] || ['cs-badge-muted', source || 'Unknown'];
  return `<span class="cs-badge ${cls}">${escapeHtml(text)}</span>`;
}

export function statusBadge(status) {
  const map = {
    created: 'cs-badge-muted',
    in_transit: 'cs-badge-teal',
    delayed: 'cs-badge-warn',
    at_storage: 'cs-badge-ok',
    completed: 'cs-badge-ok',
    delivered: 'cs-badge-ok',
    cancelled: 'cs-badge-muted',
    approved: 'cs-badge-ok',
    APPROVED: 'cs-badge-ok',
    APPROVED_SIMULATED: 'cs-badge-ok',
    COMPLETED_SIMULATED: 'cs-badge-ok',
    OUTCOME_LOGGED: 'cs-badge-ok',
    rescued_demo: 'cs-badge-ok',
    pending: 'cs-badge-warn',
    PENDING_APPROVAL: 'cs-badge-warn',
    PROPOSED: 'cs-badge-warn',
    rescue_recommended: 'cs-badge-warn',
    storage_requested: 'cs-badge-teal',
    rejected: 'cs-badge-err',
    REJECTED: 'cs-badge-err',
    VERIFIED: 'cs-badge-ok',
    VALID: 'cs-badge-ok',
    UNVERIFIED: 'cs-badge-warn',
    MODIFIED_RECORD: 'cs-badge-err',
    BROKEN_HASH_CHAIN: 'cs-badge-err',
    INVALID_SIGNATURE: 'cs-badge-err'
  };
  return `<span class="cs-badge ${map[status] || 'cs-badge-muted'}">${escapeHtml(String(status || '').replaceAll('_', ' '))}</span>`;
}

export function formatDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
