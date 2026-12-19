import { formatElapsed } from './dom.mjs';
import { renderSlideCanvas } from './studio.mjs';

export function createPresenter({
  get,
  signal,
  state,
  getMarkdown,
  audienceWindow,
  onStepChange,
  onSelectSlide,
  onToggleBlackout,
  onOpenOverview,
  onBroadcastSync,
  onRestoreFocus
}) {
  const view = get('present');
  const audienceBar = get('audience-bar');
  const audienceBarParent = audienceBar.parentNode;
  const audienceBarNext = audienceBar.nextSibling;
  const stageWrap = get('present-stage-wrap');
  const presentCanvas = get('present-canvas');
  const nextCanvas = get('next-canvas');
  const laserDot = get('laser-dot');
  const blackoutVeil = get('blackout-veil');

  let active = false;
  let mode = 'stage'; // 'stage' | 'console'
  let laserActive = false;
  let notesScale = 1;
  let timerStartedAt = Date.now();
  let timerPausedAt = null;
  let timerAccumulated = 0;
  let timerInterval;
  let touchStartX = null;

  let channel = null;
  let audienceId = '';
  let lastBroadcastMarkdown;
  let lastNotesHtml;
  let suppressClickUntil = 0;

  function broadcast(force = false) {
    if (!channel || !active) return;
    const markdown = getMarkdown();
    const updateDeck = force || lastBroadcastMarkdown !== markdown;
    channel.postMessage({
      kind: 'sync',
      ...(updateDeck ? { markdown } : {}),
      slideIndex: state.slideIndex,
      stepIndex: state.stepIndex,
      blackout: state.blackout
    });
    lastBroadcastMarkdown = markdown;
  }

  function elapsedMs() {
    if (timerPausedAt !== null) return timerAccumulated;
    return timerAccumulated + (Date.now() - timerStartedAt);
  }

  function syncTimerDisplay() {
    get('present-timer').textContent = formatElapsed(elapsedMs());
    get('timer-toggle').textContent = timerPausedAt !== null ? 'Resume' : 'Pause';
  }

  function startTimerClock() {
    clearInterval(timerInterval);
    syncTimerDisplay();
    timerInterval = setInterval(syncTimerDisplay, 1000);
  }

  function render() {
    if (!active) return;
    const { deck, slideIndex, stepIndex, blackout } = state;
    const slide = deck.slides[slideIndex] || deck.slides[0];
    if (!slide) return;

    view.dataset.presentMode = mode;
    const slideChanged = presentCanvas.dataset.slideIndex !== String(slideIndex);
    presentCanvas.dataset.slideIndex = String(slideIndex);
    const transition = deck.meta.transition;
    if (slideChanged && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      presentCanvas.getAnimations().forEach(animation => animation.cancel());
      if (transition === 'fade') presentCanvas.animate([{ opacity: 0 }, { opacity: 1 }], 180);
      if (transition === 'slide') {
        presentCanvas.animate([{ opacity: 0, transform: 'translateX(12px)' }, { opacity: 1, transform: 'none' }], 200);
      }
    }
    get('present-mode-btn').querySelector('span').textContent = mode === 'console' ? 'Stage' : 'Console';

    renderSlideCanvas(presentCanvas, slide, deck, { stepIndex });
    get('present-counter').textContent = `${String(slideIndex + 1).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`;
    get('present-title').textContent = slide.title;
    get('present-prev').disabled = slideIndex === 0 && stepIndex === 0;
    get('present-next').disabled = slideIndex >= deck.slides.length - 1 && stepIndex >= slide.stepCount;

    const nextSlide = deck.slides[slideIndex + 1];
    if (nextSlide) {
      get('next-frame').hidden = false;
      if (mode === 'console') renderSlideCanvas(nextCanvas, nextSlide, deck, { showAllSteps: true });
    } else {
      get('next-frame').hidden = true;
    }

    const notesEl = get('console-notes');
    notesEl.style.fontSize = `${notesScale}rem`;
    if (mode === 'console' && lastNotesHtml !== slide.notesHtml) {
      notesEl.innerHTML = slide.notesHtml || '<p class="md-slides-muted">No speaker notes for this slide.</p>';
      lastNotesHtml = slide.notesHtml;
    }

    blackoutVeil.hidden = !blackout;
    get('blackout-btn').setAttribute('aria-pressed', String(blackout));
    get('laser-btn').setAttribute('aria-pressed', String(laserActive));
    stageWrap.classList.toggle('has-laser', laserActive);
    if (!laserActive) laserDot.hidden = true;

    broadcast();
  }

  function open({ consoleMode = false, fullscreen = false } = {}) {
    const wasActive = active;
    active = true;
    mode = consoleMode ? 'console' : 'stage';
    view.hidden = false;
    view.prepend(audienceBar);
    document.body.dataset.presenting = 'true';
    if (!wasActive) {
      timerStartedAt = Date.now();
      timerPausedAt = null;
      timerAccumulated = 0;
      startTimerClock();
      view.focus({ preventScroll: true });
    }
    render();
    onBroadcastSync?.();
    if (fullscreen && !document.fullscreenElement) {
      void view.requestFullscreen?.().catch(() => {});
    }
  }

  function close() {
    if (!active) return;
    active = false;
    laserActive = false;
    view.hidden = true;
    audienceBarParent.insertBefore(audienceBar, audienceBarNext);
    delete document.body.dataset.presenting;
    clearInterval(timerInterval);
    if (document.fullscreenElement === view) {
      void document.exitFullscreen?.().catch(() => {});
    }
    onRestoreFocus();
  }

  function toggleMode() {
    mode = mode === 'console' ? 'stage' : 'console';
    render();
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) void document.exitFullscreen?.().catch(() => {});
    else void view.requestFullscreen?.().catch(() => {});
  }

  function openAudiencePopup() {
    if (audienceWindow || typeof BroadcastChannel !== 'function') return;
    if (!channel) {
      audienceId = Array.from(crypto.getRandomValues(new Uint32Array(4)), word => word.toString(16).padStart(8, '0')).join('');
      channel = new BroadcastChannel('md-slides-audience-' + audienceId);
      channel.addEventListener('message', ({ data }) => {
        if (data?.kind === 'request-sync') broadcast(true);
      });
    }
    const url = new URL(window.location.href);
    url.hash = new URLSearchParams({ window: 'audience', id: audienceId }).toString();
    window.open(url.href, 'md-slides-audience-' + audienceId, 'noopener,width=1280,height=760');
  }

  get('popout-btn').hidden = audienceWindow || typeof BroadcastChannel !== 'function';
  signal.addEventListener('abort', () => {
    clearInterval(timerInterval);
    channel?.close();
  }, { once: true });

  get('present-mode-btn').addEventListener('click', toggleMode, { signal });
  get('popout-btn').addEventListener('click', openAudiencePopup, { signal });
  get('fs-btn').addEventListener('click', toggleFullscreen, { signal });
  get('exit-present').addEventListener('click', close, { signal });
  get('present-prev').addEventListener('click', () => onStepChange(-1), { signal });
  get('present-next').addEventListener('click', () => onStepChange(1), { signal });
  get('blackout-btn').addEventListener('click', onToggleBlackout, { signal });
  blackoutVeil.addEventListener('click', onToggleBlackout, { signal });
  get('laser-btn').addEventListener('click', () => {
    laserActive = !laserActive;
    render();
  }, { signal });

  get('timer-toggle').addEventListener('click', () => {
    if (timerPausedAt !== null) {
      timerStartedAt = Date.now();
      timerPausedAt = null;
    } else {
      timerAccumulated += Date.now() - timerStartedAt;
      timerPausedAt = Date.now();
    }
    syncTimerDisplay();
  }, { signal });
  get('timer-reset').addEventListener('click', () => {
    timerAccumulated = 0;
    timerStartedAt = Date.now();
    timerPausedAt = null;
    syncTimerDisplay();
  }, { signal });
  get('notes-smaller').addEventListener('click', () => {
    notesScale = Math.max(0.8, Number((notesScale - 0.1).toFixed(2)));
    get('console-notes').style.fontSize = `${notesScale}rem`;
  }, { signal });
  get('notes-larger').addEventListener('click', () => {
    notesScale = Math.min(1.8, Number((notesScale + 0.1).toFixed(2)));
    get('console-notes').style.fontSize = `${notesScale}rem`;
  }, { signal });

  stageWrap.addEventListener('pointermove', event => {
    if (!laserActive || !active) return;
    const rect = stageWrap.getBoundingClientRect();
    laserDot.hidden = false;
    laserDot.style.left = `${event.clientX - rect.left}px`;
    laserDot.style.top = `${event.clientY - rect.top}px`;
  }, { signal });
  stageWrap.addEventListener('pointerleave', () => {
    laserDot.hidden = true;
  }, { signal });

  stageWrap.addEventListener('click', event => {
    if (!active || laserActive || performance.now() < suppressClickUntil || event.target.closest('a, button')) return;
    const rect = stageWrap.getBoundingClientRect();
    if (event.clientX - rect.left < rect.width * 0.25) onStepChange(-1);
    else onStepChange(1);
  }, { signal });

  stageWrap.addEventListener('touchstart', event => {
    touchStartX = event.touches?.[0]?.clientX ?? null;
  }, { passive: true, signal });
  stageWrap.addEventListener('touchend', event => {
    if (touchStartX === null) return;
    const endX = event.changedTouches?.[0]?.clientX ?? touchStartX;
    const dx = endX - touchStartX;
    touchStartX = null;
    if (Math.abs(dx) > 48) {
      suppressClickUntil = performance.now() + 500;
      onStepChange(dx < 0 ? 1 : -1);
    }
  }, { passive: true, signal });

  stageWrap.addEventListener('touchcancel', () => { touchStartX = null; }, { signal });

  window.addEventListener('keydown', event => {
    if (!active || event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (event.target.closest?.('input, textarea, select, [contenteditable="true"]')) return;
    if (event.target.closest?.('button, a') && (event.key === ' ' || event.key === 'Enter')) return;
    if (event.key === 'Escape') {
      if (state.blackout) onToggleBlackout();
      else close();
      return;
    }
    if (event.key === 'ArrowRight' || event.key === ' ' || event.key === 'Enter' || event.key === 'PageDown') {
      event.preventDefault();
      onStepChange(1);
    } else if (event.key === 'ArrowLeft' || event.key === 'Backspace' || event.key === 'PageUp') {
      event.preventDefault();
      onStepChange(-1);
    } else if (event.key === 'Home') {
      onSelectSlide(0, { stepIndex: 0 });
    } else if (event.key === 'End') {
      const last = state.deck.slides.length - 1;
      onSelectSlide(last, { stepIndex: state.deck.slides[last]?.stepCount || 0 });
    } else if (event.key.toLowerCase() === 'p' || event.key.toLowerCase() === 's') {
      toggleMode();
    } else if (event.key.toLowerCase() === 'b' || event.key === '.') {
      onToggleBlackout();
    } else if (event.key.toLowerCase() === 'l') {
      laserActive = !laserActive;
      render();
    } else if (event.key.toLowerCase() === 'f') {
      toggleFullscreen();
    } else if (event.key.toLowerCase() === 'g') {
      onOpenOverview();
    }
  }, { signal });

  return {
    isActive: () => active,
    open,
    close,
    render
  };
}
