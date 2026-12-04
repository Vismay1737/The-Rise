export function renderNavbar(container, { pageLabel = 'System Foundation' } = {}) {
  container.innerHTML = `
    <header class="cs-topbar">
      <a class="cs-brand" href="./index.html">
        <span class="cs-brand-mark">CS</span>
        <span>
          <span class="cs-brand-title">COLD SIGHT</span>
          <span class="cs-brand-tagline">See the Risk. Save the Freshness.</span>
        </span>
      </a>
      <span class="cs-badge cs-badge-ok">${escapeHtml(pageLabel)}</span>
    </header>
  `;
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
