export function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

export function showAlert(el, message, type = 'error') {
  if (!el) return;
  el.hidden = false;
  el.className = `cs-alert cs-alert-${type}`;
  el.textContent = message;
}

export function clearAlert(el) {
  if (!el) return;
  el.hidden = true;
  el.textContent = '';
}
