import { swUrl } from './constants.mjs';

const updateToastId = 'app-update';

export function queryWorkerVersion(worker, timeoutMs = 1000) {
  if (!worker || typeof MessageChannel !== 'function') return Promise.resolve('');
  return new Promise(resolve => {
    const channel = new MessageChannel();
    const finish = version => {
      clearTimeout(timer);
      channel.port1.close();
      resolve(version);
    };
    const timer = setTimeout(() => finish(''), timeoutMs);
    channel.port1.onmessage = ({ data }) => {
      finish(typeof data?.version === 'string' ? data.version : '');
    };
    try {
      worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
    } catch {
      channel.port2.close();
      finish('');
    }
  });
}

export function createSwUpdates({
  toasts,
  signal,
  serviceWorker = globalThis.navigator?.serviceWorker,
  reload = () => window.location.reload()
}) {
  let registration;
  let pendingWorker;
  let pendingVersion = '';
  let dismissedVersion = '';
  let hadController = Boolean(serviceWorker?.controller);
  let refreshRequested = false;
  let applyingUpdate = false;
  let reloaded = false;

  function reloadPage() {
    if (reloaded) return;
    reloaded = true;
    reload();
  }

  function showUpdateToast(busy = applyingUpdate) {
    if (!pendingWorker || (pendingVersion && dismissedVersion === pendingVersion)) return;
    toasts.pushToast('A new version of MD Slides is available.', {
      id: updateToastId,
      tone: 'info',
      duration: 0,
      persistent: true,
      actionLabel: busy ? 'Updating…' : 'Refresh',
      actionDisabled: busy,
      onAction: () => { void applyUpdate(); },
      onDismiss: () => { dismissedVersion = pendingVersion || 'dismissed'; }
    });
  }

  async function notifyWaiting(worker) {
    if (!worker || signal.aborted) return;
    const version = (await queryWorkerVersion(worker)) || worker.scriptURL || 'pending';
    if (signal.aborted) return;
    pendingWorker = worker;
    pendingVersion = version;
    if (dismissedVersion !== version) showUpdateToast(false);
  }

  async function applyUpdate() {
    if (applyingUpdate) return;
    applyingUpdate = true;
    showUpdateToast(true);
    const target = registration?.waiting || pendingWorker;
    if (!target) {
      reloadPage();
      return;
    }
    refreshRequested = true;
    const fallback = setTimeout(() => { if (refreshRequested) reloadPage(); }, 4000);
    signal.addEventListener('abort', () => clearTimeout(fallback), { once: true });
    try {
      target.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      clearTimeout(fallback);
      reloadPage();
    }
  }

  function watchInstalling(worker) {
    if (!worker) return;
    const onStateChange = () => {
      if (worker.state === 'installed' && hadController) {
        void notifyWaiting(registration?.waiting || worker);
      }
    };
    worker.addEventListener('statechange', onStateChange, { signal });
    onStateChange();
  }

  async function init() {
    if (!serviceWorker || typeof serviceWorker.register !== 'function' || signal.aborted) return null;
    serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) {
        hadController = true;
        return;
      }
      if (refreshRequested) reloadPage();
    }, { signal });
    try {
      registration = await serviceWorker.register(swUrl, {
        scope: new URL('./', swUrl).href,
        updateViaCache: 'none'
      });
    } catch {
      return null;
    }
    if (!registration || signal.aborted) return registration;
    if (registration.waiting && hadController) void notifyWaiting(registration.waiting);
    if (registration.installing) watchInstalling(registration.installing);
    registration.addEventListener('updatefound', () => watchInstalling(registration.installing), { signal });
    return registration;
  }

  return { init, applyUpdate };
}
