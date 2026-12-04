const ICONS = {
  dashboard: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/>',
  shipments: '<path d="M3 7h11v10H3z"/><path d="M14 10h4l3 3v4h-7z"/><circle cx="7.5" cy="18.5" r="1.75"/><circle cx="17.5" cy="18.5" r="1.75"/>',
  create: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M12 8v8M8 12h8"/>',
  monitoring: '<path d="M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0Z"/><path d="M12 11v4"/>',
  predictions: '<path d="M3 17l6-6 4 4 8-8"/><path d="M17 7h4v4"/>',
  alerts: '<path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  routing: '<circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="6" r="2.5"/><path d="M6 15.5V12a4 4 0 0 1 4-4h4a4 4 0 0 0 4-4"/>',
  pricing: '<path d="M12 2v20"/><path d="M17 6.5c0-1.93-2.24-3.5-5-3.5s-5 1.57-5 3.5S9.24 10 12 10s5 1.57 5 3.5S14.76 17 12 17s-5-1.57-5-3.5"/>',
  marketplace: '<path d="M3 9l9-5 9 5v11H3z"/><path d="M9 20v-7h6v7"/>',
  records: '<path d="M12 3l7 3v5c0 4.5-3 8.2-7 9.8C8 19.2 5 15.5 5 11V6z"/><path d="M9 12l2 2 4-4"/>',
  trust: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M9 14l2 2 4-4"/>',
  analytics: '<path d="M4 20V10"/><path d="M10 20V4"/><path d="M16 20v-7"/><path d="M22 20H2"/>',
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>',
  admin: '<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.5" fill="currentColor"/><circle cx="15" cy="17" r="2.5" fill="currentColor"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  sensor: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>'
};

export function iconSvg(name, size = 16, className = '') {
  const path = ICONS[name] || ICONS.dashboard;
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" class="cs-icon ${className}" aria-hidden="true">${path}</svg>`;
}

/**
 * Render a 3D-shaded dark metallic cold-chain pod gauge inspired by industrial container cards.
 */
export function cargoPodSvg({ freshnessPct = 80, statusLabel = 'OK', accent = 'ok' } = {}) {
  const pct = Math.max(8, Math.min(100, Number(freshnessPct) || 50));
  const fillColorMap = {
    ok: ['#10b981', '#065f46'],
    warn: ['#f59e0b', '#92400e'],
    err: ['#ef4444', '#7f1d1d'],
    muted: ['#94a3b8', '#334155']
  };
  const [bright, dark] = fillColorMap[accent] || fillColorMap.ok;
  const bodyH = 66;
  const fillH = Math.round((bodyH * pct) / 100);
  const fillY = 20 + (bodyH - fillH);
  const uid = `pod-${Math.random().toString(36).slice(2, 8)}`;

  return `
    <svg width="96" height="106" viewBox="0 0 96 106" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <defs>
        <linearGradient id="${uid}-shell" x1="16" y1="16" x2="80" y2="16" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="#0b1014"/>
          <stop offset="35%" stop-color="#1f2a33"/>
          <stop offset="100%" stop-color="#0a0e12"/>
        </linearGradient>
        <linearGradient id="${uid}-fill" x1="18" y1="20" x2="78" y2="88" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stop-color="${bright}"/>
          <stop offset="100%" stop-color="${dark}"/>
        </linearGradient>
        <clipPath id="${uid}-clip">
          <rect x="20" y="20" width="56" height="68" rx="10"/>
        </clipPath>
      </defs>

      <!-- Container Cylinder -->
      <rect x="20" y="20" width="56" height="68" rx="10" fill="url(#${uid}-shell)" stroke="rgba(255,255,255,0.18)" stroke-width="1.2"/>
      <!-- Freshness Level Fill -->
      <g clip-path="url(#${uid}-clip)">
        <rect x="20" y="${fillY}" width="56" height="${fillH}" fill="url(#${uid}-fill)" opacity="0.88"/>
        <ellipse cx="48" cy="${fillY}" rx="28" ry="4" fill="${bright}" opacity="0.55"/>
      </g>
      <!-- Top Rim -->
      <ellipse cx="48" cy="20" rx="28" ry="6" fill="#25333e" stroke="rgba(255,255,255,0.28)" stroke-width="1.1"/>
      <ellipse cx="48" cy="20" rx="16" ry="3" fill="#0e161d"/>
      <!-- Center Pill Label -->
      <rect x="25" y="45" width="46" height="19" rx="9.5" fill="#f8fafc" stroke="rgba(0,0,0,0.25)" stroke-width="1"/>
      <text x="48" y="57.5" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="9.5" font-weight="800" fill="#0b1116">${statusLabel}</text>
    </svg>
  `;
}
