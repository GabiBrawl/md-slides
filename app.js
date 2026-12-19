import { parseDeck, serializeEditedDeck } from './src/deck/parser.mjs';
import { sampleDeck } from './src/deck/sample-deck.mjs';
import { createFileManager } from './src/ui/files.mjs';
import { createModal } from './src/ui/modal.mjs';
import { createStorage } from './src/ui/storage.mjs';
import { createStudio } from './src/ui/studio.mjs';
import { render } from './src/ui/template.mjs';
import { createToasts } from './src/ui/toasts.mjs';

function mount(container) {
  const events = new AbortController();
  const { signal } = events;
  const root = container.querySelector('[data-slides-root]');
  const get = name => root.querySelector(`[data-slides-${name}]`);

  const storage = createStorage();
  const toasts = createToasts({ get });
  const modal = createModal({ get, signal });

  const initialDraft = storage.loadDraft();
  const initialMd = initialDraft?.markdown ?? sampleDeck;

  const state = {
    markdown: initialMd,
    deck: null,
    slideIndex: Math.max(0, Number.isInteger(initialDraft?.activeSlide) ? initialDraft.activeSlide : 0),
    stepIndex: 0,
    blackout: false
  };

  let originalDeck = null;
  let localView = null;
  const audienceWindow = new URLSearchParams(window.location.hash.slice(1)).get('window') === 'audience';
  let studio;
  let presenter = null;
  let presenterPromise = null;
  let remoteUi = null;
  let remoteUiPromise = null;

  function getMarkdown() {
    if (originalDeck) {
      state.markdown = serializeEditedDeck(state.markdown, originalDeck, state.deck);
      originalDeck = null;
    }
    return state.markdown;
  }

  function clampPosition() {
    if (state.slideIndex >= state.deck.slides.length) {
      state.slideIndex = Math.max(0, state.deck.slides.length - 1);
    }
    const maxStep = state.deck.slides[state.slideIndex]?.stepCount || 0;
    if (state.stepIndex > maxStep) state.stepIndex = maxStep;
  }

  const files = createFileManager({
    get,
    getMarkdown: () => {
      flushPendingInput({ render: false });
      return getMarkdown();
    },
    getDeck: () => {
      flushPendingInput({ render: false });
      return state.deck;
    },
    loadMarkdown: (md = sampleDeck, { fileName = '' } = {}) => {
      clearPendingEdits();
      pendingDraft = false;
      originalDeck = null;
      state.markdown = md;
      state.deck = parseDeck(md);
      state.slideIndex = 0;
      state.stepIndex = 0;
      state.blackout = false;
      studio.setEditorValue(md);
      studio.renderAll();
      if (presenter?.isActive()) presenter.render();
      persistDraft({ markdown: md, fileName, activeSlide: 0 });
      remoteUi?.notifyHostDeck();
    },
    insertAtCursor: snippet => studio.insertAtCursor(snippet),
    onSaved: () => scheduleDraftSave(),
    report: toasts.report
  });

  if (initialDraft?.fileName) files.setFileName(initialDraft.fileName);

  function reparse(markdown) {
    originalDeck = null;
    state.markdown = markdown;
    state.deck = parseDeck(markdown);
    clampPosition();
  }

  function ensurePresenter() {
    if (presenter) return Promise.resolve(presenter);
    if (!presenterPromise) {
      presenterPromise = import('./src/ui/presenter.mjs').then(({ createPresenter }) => {
        if (!presenter) {
          presenter = createPresenter({
            get,
            signal,
            state,
            onStepChange: stepChange,
            getMarkdown: getSyncMarkdown,
            audienceWindow,
            onSelectSlide: selectSlide,
            onToggleBlackout: toggleBlackout,
            onOpenOverview: () => openOverview(get('overview-btn')),
            onBroadcastSync: () => remoteUi?.notifyHostState(),
            onRestoreFocus: () => get('present-btn').focus({ preventScroll: true })
          });
        }
        return presenter;
      }).catch(error => {
        presenterPromise = null;
        throw error;
      });
    }
    return presenterPromise;
  }

  async function openPresenter(opts) {
    flushPendingInput({ render: false });
    try {
      const inst = await ensurePresenter();
      if (!signal.aborted) inst.open(opts);
    } catch {
      toasts.report('Could not load presentation mode. Reload the page and try again.', 'error');
    }
  }

  function ensureRemoteUi() {
    if (remoteUi) return Promise.resolve(remoteUi);
    if (!remoteUiPromise) {
      remoteUiPromise = import('./src/ui/remote-ui.mjs').then(({ createRemoteUi }) => {
        if (!remoteUi) {
          remoteUi = createRemoteUi({
            get,
            signal,
            state,
            getMarkdown: getSyncMarkdown,
            onStepChange: stepChange,
            onSelectSlide: selectSlide,
            onToggleBlackout: toggleBlackout,
            onApplyRemoteDeck: (md, pos) => {
              if (!localView) {
                flushPendingInput();
                flushDraft();
                localView = { markdown: getMarkdown(), slideIndex: state.slideIndex };
              }
              showSyncedDeck(md, pos);
            },
            onLeaveRemote: () => {
              if (!localView) return;
              const { markdown, slideIndex } = localView;
              localView = null;
              presenter?.close();
              showSyncedDeck(markdown, { index: slideIndex, step: 0, blackout: false });
            },
            onOpenOverview: () => openOverview(get('clicker-grid')),
            onStartAudienceStage: () => {
              if (!presenter?.isActive()) void openPresenter({ consoleMode: false, fullscreen: false });
            },
            modal,
            report: toasts.report
          });
          modal.setHooks({
            onStopScanner: remoteUi.stopScanner,
            onCloseRemote: remoteUi.stopScanner
          });
        }
        return remoteUi;
      }).catch(error => {
        remoteUiPromise = null;
        throw error;
      });
    }
    return remoteUiPromise;
  }

  function selectSlide(index, { stepIndex = 0, blackout, scrollToEditor = false, fromRemote = false } = {}) {
    flushPendingInput({ render: false });
    if (remoteUi?.getRole() === 'remote' && !fromRemote) {
      remoteUi.sendRemoteGoto(index);
      return;
    }
    if (!fromRemote && remoteUi?.getRole() === 'audience' && index !== state.slideIndex) {
      remoteUi.onLocalNavigation();
    }
    const clamped = Math.max(0, Math.min(Number.isInteger(index) ? index : 0, state.deck.slides.length - 1));
    const maxStep = state.deck.slides[clamped]?.stepCount || 0;
    state.slideIndex = clamped;
    state.stepIndex = Math.max(0, Math.min(Number.isInteger(stepIndex) ? stepIndex : 0, maxStep));
    if (typeof blackout === 'boolean') state.blackout = blackout;
    studio.renderPreview();
    if (scrollToEditor) studio.scrollEditorToSlide(clamped);
    if (presenter?.isActive()) presenter.render();
    if (!fromRemote) scheduleDraftSave();
    if (remoteUi) {
      if (!fromRemote) remoteUi.notifyHostState();
      else remoteUi.renderClicker();
    }
  }

  function stepChange(delta) {
    if (!delta) return;
    if (remoteUi?.getRole() === 'remote') {
      remoteUi.sendRemoteStep(delta);
      return;
    }
    remoteUi?.onLocalNavigation();
    flushPendingInput();
    const currentSlide = state.deck.slides[state.slideIndex];
    const maxStep = currentSlide?.stepCount || 0;
    if (delta > 0) {
      if (state.stepIndex < maxStep) {
        selectSlide(state.slideIndex, { stepIndex: state.stepIndex + 1 });
        return;
      }
      if (state.slideIndex < state.deck.slides.length - 1) {
        selectSlide(state.slideIndex + 1, { stepIndex: 0 });
      }
    } else {
      if (state.stepIndex > 0) {
        selectSlide(state.slideIndex, { stepIndex: state.stepIndex - 1 });
        return;
      }
      if (state.slideIndex > 0) {
        const prevIdx = state.slideIndex - 1;
        const prevMax = state.deck.slides[prevIdx]?.stepCount || 0;
        selectSlide(prevIdx, { stepIndex: prevMax });
      }
    }
  }

  function toggleBlackout() {
    if (remoteUi?.getRole() === 'remote') {
      remoteUi.sendRemoteBlackout();
      return;
    }
    state.blackout = !state.blackout;
    if (presenter?.isActive()) presenter.render();
    remoteUi?.notifyHostState();
  }

  let previewScheduled = false;
  let previewFrame = 0;
  let pendingInputResolver = null;
  let thumbTimer = 0;
  let redrawAllThumbs = false;
  const dirtyThumbnails = new Set();
  let draftTimer = 0;
  let pendingDraft = false;

  function applyResolvedChange(payload) {
    if (payload == null) return;
    if (typeof payload === 'object') {
      if (payload.dirtyMarkdown && payload.deck) {
        if (state.deck === payload.deck) return;
        originalDeck ??= state.deck;
        state.deck = payload.deck;
        clampPosition();
        return;
      }
      if (typeof payload.markdown === 'string' && payload.deck) {
        state.markdown = payload.markdown;
        state.deck = payload.deck;
        originalDeck = null;
        clampPosition();
        return;
      }
    } else if (typeof payload === 'string') {
      reparse(payload);
    }
  }

  function flushPendingInput({ render = true } = {}) {
    if (!pendingInputResolver) return;
    const resolve = pendingInputResolver;
    pendingInputResolver = null;
    previewScheduled = false;
    if (previewFrame) {
      cancelAnimationFrame(previewFrame);
      previewFrame = 0;
    }
    const changedSlide = state.slideIndex;
    const payload = resolve();
    applyResolvedChange(payload);
    if (payload?.dirtyMarkdown) dirtyThumbnails.add(changedSlide);
    else redrawAllThumbs = true;
    if (render) {
      studio.renderMetaControls();
      studio.renderPreview();
      if (presenter?.isActive()) presenter.render();
    }
  }

  function scheduleDraftSave() {
    pendingDraft = true;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(flushDraft, 350);
  }

  function clearPendingEdits() {
    previewScheduled = false;
    if (previewFrame) {
      cancelAnimationFrame(previewFrame);
      previewFrame = 0;
    }
    pendingInputResolver = null;
    redrawAllThumbs = false;
    dirtyThumbnails.clear();
    clearTimeout(thumbTimer);
    clearTimeout(draftTimer);
    thumbTimer = 0;
    draftTimer = 0;
  }

  let draftWarningSent = false;

  function persistDraft(draft) {
    if (audienceWindow || localView) return;
    const saved = storage.saveDraft(draft);
    if (!saved && !draftWarningSent) {
      toasts.report('Browser draft could not be saved. Use Save to keep your changes.', 'warning');
    }
    draftWarningSent = !saved;
  }

  function flushDraft() {
    if (!pendingDraft) return;
    flushPendingInput();
    pendingDraft = false;
    clearTimeout(draftTimer);
    draftTimer = 0;
    persistDraft({ markdown: getMarkdown(), fileName: files.getFileName(), activeSlide: state.slideIndex });
  }

  function getSyncMarkdown() {
    flushPendingInput({ render: false });
    return getMarkdown();
  }

  function showSyncedDeck(markdown, { index, step, blackout }) {
    if (markdown !== state.markdown || originalDeck) {
      clearPendingEdits();
      reparse(markdown);
      studio.setEditorValue();
      studio.renderAll();
    }
    selectSlide(index, { stepIndex: step, blackout, fromRemote: true });
  }

  function reportRemoteError() {
    toasts.report('Could not load live sharing. Reload the page and try again.', 'error');
  }

  function openOverview(trigger) {
    modal.openModal('overview', trigger, 'Slide Overview');
    studio.renderOverviewGrid();
  }

  reparse(initialMd);

  studio = createStudio({
    root,
    get,
    signal,
    state,
    getMarkdown,
    onMarkdownChange: (nextPayload, { immediate = false, nextSlideIndex } = {}) => {
      if (immediate) {
        clearPendingEdits();
        pendingDraft = false;
        const resolved = typeof nextPayload === 'function' ? nextPayload() : nextPayload;
        applyResolvedChange(resolved);
        if (typeof nextSlideIndex === 'number') {
          state.slideIndex = Math.max(0, Math.min(nextSlideIndex, state.deck.slides.length - 1));
          state.stepIndex = 0;
          studio.setEditorValue();
        }
        studio.renderAll();
        if (presenter?.isActive()) presenter.render();
        persistDraft({ markdown: getMarkdown(), fileName: files.getFileName(), activeSlide: state.slideIndex });
        remoteUi?.notifyHostDeck();
        return;
      }

      pendingInputResolver = typeof nextPayload === 'function' ? nextPayload : () => nextPayload;
      const isSlideMode = root.dataset.editorMode === 'slide';
      if (isSlideMode) {
        if (!previewScheduled) {
          previewScheduled = true;
          queueMicrotask(() => {
            if (previewScheduled) flushPendingInput({ render: true });
          });
        }
      } else if (!previewFrame) {
        previewFrame = requestAnimationFrame(() => {
          previewFrame = 0;
          flushPendingInput({ render: true });
        });
      }

      clearTimeout(thumbTimer);
      thumbTimer = setTimeout(() => {
        thumbTimer = 0;
        flushPendingInput({ render: true });
        if (redrawAllThumbs) studio.renderThumbnails();
        else for (const index of dirtyThumbnails) studio.renderThumbnails({ onlyIndex: index });
        redrawAllThumbs = false;
        dirtyThumbnails.clear();
        if (modal.getActiveModal() === 'overview') studio.renderOverviewGrid();
        remoteUi?.notifyHostDeck();
      }, 140);

      scheduleDraftSave();
    },
    onFlushPending: flushPendingInput,
    onSelectSlide: selectSlide,
    onStepChange: stepChange,
    onOpenConsole: () => { void openPresenter({ consoleMode: true }); },
    onStartPresent: () => { void openPresenter({ consoleMode: false, fullscreen: true }); },
    files,
    modal,
    storage,
    report: toasts.report
  });

  // Top bar & modal actions
  get('open').addEventListener('click', () => { void files.openMarkdownFile(); }, { signal });
  get('file-input').addEventListener('change', event => {
    void files.handleFileInputChange(event.target.files?.[0]);
  }, { signal });
  function saveLocalDeck() {
    if (audienceWindow || localView) {
      toasts.report('Return to your studio to save your deck.', 'info');
      return;
    }
    void files.saveMarkdownFile();
  }

  get('save').addEventListener('click', saveLocalDeck, { signal });
  get('export-btn').addEventListener('click', e => modal.openModal('export', e.currentTarget, 'Export & Deck Actions'), { signal });
  get('overview-btn').addEventListener('click', e => openOverview(e.currentTarget), { signal });
  get('remote-btn').addEventListener('click', e => {
    const trigger = e.currentTarget;
    modal.openModal('remote', trigger, 'QR Remote & Audience Sync');
    void ensureRemoteUi().catch(reportRemoteError);
  }, { signal });
  get('help-btn').addEventListener('click', e => modal.openModal('help', e.currentTarget, 'Markdown & Shortcuts'), { signal });

  get('export-html').addEventListener('click', () => {
    void files.exportStandaloneHtml();
    modal.closeModal();
  }, { signal });
  get('export-pdf').addEventListener('click', () => {
    modal.closeModal(false);
    files.printPdfDeck();
  }, { signal });
  get('copy-md').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(getSyncMarkdown());
      toasts.report('Copied Markdown to clipboard', 'success');
      modal.closeModal();
    } catch {
      toasts.report('Could not copy Markdown to the clipboard', 'error');
    }
  }, { signal });
  get('load-sample').addEventListener('click', () => {
    files.resetDocument();
    modal.closeModal();
    toasts.report('Loaded sample deck', 'info');
  }, { signal });
  get('new-deck').addEventListener('click', () => {
    const blank = '---\ntitle: New Presentation\ntheme: obsidian\nratio: 16:9\ntransition: cut\n---\n\n<!-- layout: title -->\n\n# New Presentation\n\n## Subtitle\n\n---\n\n## Slide Two\n- Point one\n- Point two\n';
    files.resetDocument(blank);
    modal.closeModal();
  }, { signal });

  get('audience-fs').addEventListener('click', () => {
    if (!presenter?.isActive()) void openPresenter({ consoleMode: false, fullscreen: true });
    else if (!document.fullscreenElement) void get('present').requestFullscreen?.().catch(() => {});
  }, { signal });

  // Global keyboard shortcuts
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.isComposing || event.altKey) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault();
      saveLocalDeck();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      void openPresenter({ consoleMode: false, fullscreen: true });
      return;
    }
    if (event.ctrlKey || event.metaKey || presenter?.isActive() || modal.getActiveModal() !== 'none') return;
    const tag = document.activeElement?.tagName;
    if (tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT') return;
    if (event.key.toLowerCase() === 'p') {
      event.preventDefault();
      void openPresenter({ consoleMode: true });
    } else if (event.key.toLowerCase() === 'g') {
      event.preventDefault();
      openOverview(get('overview-btn'));
    }
  }, { signal });

  studio.setEditorValue(initialMd);
  studio.renderAll();

  const scheduleIdleTasks = () => {
    if (signal.aborted) return;
    void ensurePresenter().catch(() => {});
    void import('./src/ui/sw-updates.mjs').then(({ createSwUpdates }) => {
      if (!signal.aborted) void createSwUpdates({ toasts, signal }).init();
    });
  };
  if (typeof requestIdleCallback === 'function') {
    const idleId = requestIdleCallback(scheduleIdleTasks, { timeout: 2500 });
    signal.addEventListener('abort', () => cancelIdleCallback(idleId), { once: true });
  } else {
    const idleTimer = setTimeout(scheduleIdleTasks, 1500);
    signal.addEventListener('abort', () => clearTimeout(idleTimer), { once: true });
  }

  // Check special hash modes: #window=audience, #follow=..., #remote=...
  const hash = window.location.hash;
  if (audienceWindow) {
    void openPresenter({ consoleMode: false, fullscreen: false });
    if (typeof BroadcastChannel === 'function') {
      const id = new URLSearchParams(hash.slice(1)).get('id');
      const ch = new BroadcastChannel('md-slides-audience-' + id);
      ch.addEventListener('message', ({ data }) => {
        if (data?.kind === 'sync') {
          showSyncedDeck(typeof data.markdown === 'string' ? data.markdown : state.markdown, {
            index: data.slideIndex,
            step: data.stepIndex,
            blackout: Boolean(data.blackout)
          });
        }
      });
      ch.postMessage({ kind: 'request-sync' });
      signal.addEventListener('abort', () => ch.close(), { once: true });
    }
  } else if (hash.startsWith('#follow=') || hash.startsWith('#remote=')) {
    void Promise.all([import('./src/p2p/share.mjs'), ensureRemoteUi()]).then(([{ parseShareHash }, ui]) => {
      const share = parseShareHash(hash);
      if (share && !signal.aborted) void ui.joinRemote(share);
    }).catch(reportRemoteError);
  }

  return event => {
    flushDraft();
    if (event.persisted) return;
    clearPendingEdits();
    events.abort();
    void remoteUi?.stopSession();
  };
}

const container = document.getElementById('slides');
container.innerHTML = render();
const cleanup = mount(container);
window.addEventListener('pagehide', cleanup);
