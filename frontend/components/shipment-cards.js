import { escapeHtml, riskBadge, statusBadge, formatDateTime } from './badges.js';
import { commodityGlyph } from './icons.js';

export function renderShipmentCard(s) {
  const risk = s.currentRiskLevel || 'LOW';
  const statusTheme =
    risk === 'CRITICAL' || risk === 'HIGH'
      ? 'status-critical'
      : risk === 'MODERATE'
        ? 'status-warning'
        : s.monitoringMode === 'sensorless'
          ? 'status-monitoring'
          : 'status-healthy';

  const remH = s.latestRemainingShelfLifeHours ?? 48;
  const baseH = s.baselineShelfLifeHours || 96;
  const pct = Math.max(8, Math.min(100, Math.round((remH / baseH) * 100)));
  const barColor =
    risk === 'CRITICAL' || risk === 'HIGH'
      ? 'var(--cs-critical-red)'
      : risk === 'MODERATE'
        ? 'var(--cs-warning-amber)'
        : 'var(--cs-freshness-green)';

  const tempDisplay =
    s.currentTempC !== undefined
      ? `${s.currentTempC}°C`
      : s.storageConfig?.targetTempC !== undefined
        ? `Target ${s.storageConfig.targetTempC}°C`
        : '—';

  const originName = s.origin?.name || 'Origin';
  const destName = s.destination?.name || 'Destination';

  return `
    <article class="cs-shipment-card ${statusTheme}" data-shipment-id="${escapeHtml(s._id)}" data-code="${escapeHtml(s.shipmentCode)}">
      <div class="cs-ship-card-head">
        <div class="cs-row">
          <span class="cs-code-pill">${escapeHtml(s.shipmentCode)}</span>
          ${statusBadge(s.status)}
        </div>
        ${riskBadge(risk)}
      </div>

      <div class="cs-ship-visual">
        <div class="cs-row" style="gap:0.7rem;flex:1;min-width:0;">
          ${commodityGlyph(s.commodityName)}
          <div style="min-width:0;">
            <div style="font-weight:700;font-size:0.94rem;color:var(--cs-text-primary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
              ${escapeHtml(s.commodityName)}
            </div>
            <div style="font-size:0.76rem;color:var(--cs-text-secondary);">
              ${escapeHtml(s.quantity?.toLocaleString?.() || s.quantity)} ${escapeHtml(s.unit)}
            </div>
          </div>
        </div>
        <div style="text-align:right;flex-shrink:0;">
          <div style="font-family:var(--cs-font-mono);font-size:0.92rem;font-weight:700;color:var(--cs-text-primary);">${escapeHtml(tempDisplay)}</div>
          <div style="font-size:0.68rem;color:var(--cs-text-secondary);">${s.monitoringMode === 'sensorless' ? 'Env. Est.' : 'Sensor Temp'}</div>
        </div>
      </div>

      <div>
        <div class="cs-row" style="justify-content:space-between;margin-bottom:0.35rem;font-size:0.78rem;">
          <span style="color:var(--cs-text-secondary);">Est. Remaining Shelf Life</span>
          <strong style="color:var(--cs-text-primary);">${remH} hrs</strong>
        </div>
        <div class="cs-shelf-bar-track">
          <div class="cs-shelf-bar-fill" style="width:${pct}%;background:${barColor};"></div>
        </div>
      </div>

      <div style="font-size:0.76rem;color:var(--cs-text-secondary);display:flex;justify-content:space-between;gap:0.5rem;">
        <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(originName)} &rarr; ${escapeHtml(destName)}</span>
        <span style="flex-shrink:0;">${formatDateTime(s.updatedAt)}</span>
      </div>
    </article>
  `;
}
