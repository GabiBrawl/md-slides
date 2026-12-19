export function createModal({ get, signal }) {
  const dialog = get('dialog');
  const hooks = {};
  let active = 'none';
  let triggerEl;

  function setHooks(next) {
    Object.assign(hooks, next);
  }

  function getActiveModal() {
    return active;
  }

  function openModal(kind, trigger, title) {
    if (active === kind) return false;
    if (active === 'remote') hooks.onCloseRemote?.();
    active = kind;
    triggerEl = trigger;
    get('dialog-title').textContent = title;
    get('export-panel').hidden = kind !== 'export';
    get('overview-panel').hidden = kind !== 'overview';
    get('remote-panel').hidden = kind !== 'remote';
    get('help-panel').hidden = kind !== 'help';
    dialog.dataset.view = kind;
    if (!dialog.open) dialog.showModal();
    return true;
  }

  function closeModal(restoreFocus = true) {
    if (active === 'none') return;
    const prev = active;
    active = 'none';
    if (prev === 'remote') hooks.onStopScanner?.();
    get('export-panel').hidden = true;
    get('overview-panel').hidden = true;
    get('remote-panel').hidden = true;
    get('help-panel').hidden = true;
    dialog.close();
    if (restoreFocus && triggerEl?.isConnected) {
      triggerEl.focus({ preventScroll: true });
    }
    triggerEl = undefined;
  }

  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (
      event.clientY < bounds.top || event.clientY > bounds.bottom ||
      event.clientX < bounds.left || event.clientX > bounds.right
    ) {
      closeModal();
    }
  }, { signal });

  get('dialog-close').addEventListener('click', () => closeModal(), { signal });
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    closeModal();
  }, { signal });

  return {
    setHooks,
    getActiveModal,
    openModal,
    closeModal
  };
}
