export function ensureModalRoot() {
  let root = document.getElementById('cs-modal-backdrop');
  if (!root) {
    root = document.createElement('div');
    root.id = 'cs-modal-backdrop';
    root.className = 'cs-modal-backdrop';
    root.innerHTML = '<div id="cs-modal-content" class="cs-modal" role="dialog" aria-modal="true"></div>';
    document.body.appendChild(root);
    root.addEventListener('click', (e) => {
      if (e.target === root) closeModal();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal();
    });
  }
  return root;
}

export function openModal(title, bodyHtml, onMount) {
  const root = ensureModalRoot();
  const box = document.getElementById('cs-modal-content');
  box.innerHTML = `
    <div class="cs-card-header" style="margin-bottom:1rem;">
      <h2 class="cs-card-title" style="font-size:1.05rem;">${title}</h2>
      <button id="cs-modal-close" class="cs-btn cs-btn-ghost cs-btn-sm" type="button">Close</button>
    </div>
    <div>${bodyHtml}</div>
  `;
  root.classList.add('open');
  document.getElementById('cs-modal-close').addEventListener('click', closeModal);
  if (typeof onMount === 'function') onMount(box);
}

export function closeModal() {
  const root = document.getElementById('cs-modal-backdrop');
  if (root) root.classList.remove('open');
}
