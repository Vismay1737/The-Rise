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
    LOW: 'cs-badge-ok',
    MODERATE: 'cs-badge-warn',
    HIGH: 'cs-badge-err',
    CRITICAL: 'cs-badge-err',
    UNKNOWN: 'cs-badge-muted'
  };
  return `<span class="cs-badge ${map[risk] || 'cs-badge-muted'}">${escapeHtml(risk || 'UNKNOWN')}</span>`;
}

export function provenanceBadge(source) {
  const labels = {
    IOT_MEASURED: ['cs-badge-ok', 'MEASURED SENSOR'],
    IOT_SIMULATED: ['cs-badge-sim', 'SIMULATED SENSOR'],
    EXTERNAL_ESTIMATE: ['cs-badge-info', 'EXTERNAL ESTIMATE'],
    SIMULATED_FALLBACK: ['cs-badge-sim', 'SIMULATED FALLBACK'],
    AI_PREDICTION: ['cs-badge-info', 'AI PREDICTION'],
    AI_GENERATED: ['cs-badge-info', 'AI GENERATED'],
    VERIFIED_SYSTEM: ['cs-badge-ok', 'VERIFIED RECORD'],
    GPS_MEASURED: ['cs-badge-ok', 'GPS MEASURED'],
    GPS_SIMULATED: ['cs-badge-sim', 'GPS SIMULATED'],
    ROUTE_INTERPOLATED: ['cs-badge-info', 'ROUTE ESTIMATE']
  };
  const [cls, text] = labels[source] || ['cs-badge-muted', source || 'UNKNOWN'];
  return `<span class="cs-badge ${cls}">${escapeHtml(text)}</span>`;
}

export function statusBadge(status) {
  const map = {
    created: 'cs-badge-info',
    in_transit: 'cs-badge-ok',
    delayed: 'cs-badge-warn',
    at_storage: 'cs-badge-info',
    completed: 'cs-badge-ok',
    cancelled: 'cs-badge-muted',
    approved: 'cs-badge-ok',
    pending: 'cs-badge-warn',
    rejected: 'cs-badge-err',
    VALID: 'cs-badge-ok',
    MODIFIED_RECORD: 'cs-badge-err',
    BROKEN_HASH_CHAIN: 'cs-badge-err',
    INVALID_SIGNATURE: 'cs-badge-err'
  };
  return `<span class="cs-badge ${map[status] || 'cs-badge-muted'}">${escapeHtml(status)}</span>`;
}

export function formatDateTime(val) {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toLocaleString();
}
