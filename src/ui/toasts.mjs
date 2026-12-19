import { button, closeIcon, node, toastAlertIcon, toastInfoIcon, toastSuccessIcon } from './dom.mjs';

function toastVisual(tone) {
  if (tone === 'loading') return '<span class="md-slides-toast-spinner" aria-hidden="true"></span>';
  if (tone === 'success') return toastSuccessIcon;
  if (tone === 'warning' || tone === 'error') return toastAlertIcon;
  return toastInfoIcon;
}

export function createToasts({ get }) {
  const activeToasts = new Map();
  let seq = 0;

  function dismissToast(id, { userDismissed = false } = {}) {
    const entry = activeToasts.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    activeToasts.delete(id);
    if (userDismissed) entry.onDismiss?.();
    const { element } = entry;
    if (!element.isConnected) return;
    element.dataset.closing = 'true';
    element.dataset.open = 'false';
    const cleanup = () => element.remove();
    element.addEventListener('transitionend', cleanup, { once: true });
    setTimeout(cleanup, 260);
  }

  function configureAction(entry, actionLabel, onAction, actionDisabled) {
    entry.onAction = onAction;
    if (!actionLabel || !onAction) {
      entry.action.hidden = true;
      entry.action.disabled = false;
      entry.action.textContent = '';
      return;
    }
    entry.action.hidden = false;
    entry.action.disabled = Boolean(actionDisabled);
    entry.action.textContent = actionLabel;
  }

  function pushToast(message, {
    id,
    tone = 'info',
    duration,
    actionLabel = '',
    onAction,
    actionDisabled = false,
    onDismiss,
    persistent = false
  } = {}) {
    if (!message) {
      if (id) dismissToast(id);
      return;
    }
    const key = id || `toast-${++seq}`;
    const existing = activeToasts.get(key);
    const life = duration ?? (tone === 'loading' ? 0 : tone === 'warning' || tone === 'error' ? 5000 : 3000);
    if (existing) {
      clearTimeout(existing.timer);
      existing.persistent = Boolean(persistent);
      existing.onDismiss = onDismiss;
      existing.element.dataset.tone = tone;
      existing.element.setAttribute('role', tone === 'warning' || tone === 'error' ? 'alert' : 'status');
      existing.icon.innerHTML = toastVisual(tone);
      existing.text.textContent = message;
      configureAction(existing, actionLabel, onAction, actionDisabled);
      existing.timer = life > 0 ? setTimeout(() => dismissToast(key), life) : undefined;
      return;
    }
    while (activeToasts.size >= 3) {
      const oldest = [...activeToasts.entries()].find(([, item]) => !item.persistent)?.[0]
        ?? activeToasts.keys().next().value;
      dismissToast(oldest);
    }
    const element = node('div', 'md-slides-toast');
    element.dataset.tone = tone;
    element.dataset.open = 'false';
    element.setAttribute('role', tone === 'warning' || tone === 'error' ? 'alert' : 'status');
    const icon = node('span', 'md-slides-toast-icon');
    icon.innerHTML = toastVisual(tone);
    const text = node('span', 'md-slides-toast-message', message);
    const actions = node('div', 'md-slides-toast-actions');
    const action = button('', 'md-slides-button md-slides-primary md-slides-toast-action');
    action.hidden = true;
    const close = button('', 'md-slides-toast-close');
    close.innerHTML = closeIcon;
    close.setAttribute('aria-label', 'Dismiss notification');
    close.addEventListener('click', () => dismissToast(key, { userDismissed: true }));
    actions.append(action, close);
    element.append(icon, text, actions);
    get('toasts').append(element);
    requestAnimationFrame(() => {
      if (activeToasts.get(key)?.element === element) element.dataset.open = 'true';
    });
    const timer = life > 0 ? setTimeout(() => dismissToast(key), life) : undefined;
    const entry = { element, icon, text, action, timer, persistent: Boolean(persistent), onAction, onDismiss };
    action.addEventListener('click', () => entry.onAction?.());
    configureAction(entry, actionLabel, onAction, actionDisabled);
    activeToasts.set(key, entry);
  }

  return {
    pushToast,
    dismissToast,
    report: (message, tone = 'info', options = {}) => pushToast(message, { ...options, tone })
  };
}
