import { mountAuthoring } from './authoring.mjs';
import { slideTemplates } from './constants.mjs';
import { patchSlideInDeck, patchSlideInMemory, rebuildDeckFromSlides, slideAtLine, updateFrontmatter } from '../deck/parser.mjs';
import { resolveRatio, themeStyleVars } from '../deck/themes.mjs';

const MINI_VIRTUAL_SCALE = 0.375;
const canvasState = new WeakMap();
const miniScaleCache = new WeakMap();

export function renderSlideCanvas(canvas, slide, deck, { stepIndex = 0, showAllSteps = false } = {}) {
  if (!canvas || !slide || !deck) return;
  const ratio = resolveRatio(deck.meta.ratio);
  const footerLeft = deck.meta.footer || deck.meta.title || '';
  const deckLength = deck.slides.length;
  const counter = `${String(slide.number).padStart(2, '0')} / ${String(deckLength).padStart(2, '0')}`;
  const shellKey = `${slide.layout}\0${slide.theme}\0${slide.align}\0${ratio.css}\0${slide.backgroundStyle}\0${footerLeft}`;
  let current = canvasState.get(canvas);

  if (!current || current.shellKey !== shellKey || canvas.childElementCount < 2) {
    canvas.dataset.layout = slide.layout;
    canvas.dataset.theme = slide.theme;
    if (slide.align) canvas.dataset.align = slide.align;
    else delete canvas.dataset.align;
    canvas.setAttribute('style', `${themeStyleVars(slide.theme)};${slide.backgroundStyle};aspect-ratio:${ratio.css};`);

    canvas.innerHTML = `
      <div class="md-slide-body">${slide.html}</div>
      <footer class="md-slide-foot">
        <span class="md-slide-foot-title"></span>
        <span class="md-slide-foot-count"></span>
      </footer>
    `;
    const footTitle = canvas.querySelector('.md-slide-foot-title');
    const footCount = canvas.querySelector('.md-slide-foot-count');
    footTitle.textContent = footerLeft;
    footCount.textContent = counter;
    current = { shellKey, html: slide.html, counter, footCount, stepKey: null };
    canvasState.set(canvas, current);
  } else {
    if (current.html !== slide.html) {
      canvas.firstElementChild.innerHTML = slide.html;
      current.html = slide.html;
      current.stepKey = null;
    }
    if (current.counter !== counter) {
      current.footCount.textContent = counter;
      current.counter = counter;
    }
  }

  const nextStepKey = showAllSteps || slide.stepCount === 0 ? 'all' : String(stepIndex);
  if (current.stepKey !== nextStepKey) {
    if (slide.stepCount > 0) {
      const steps = canvas.querySelectorAll('[data-step]');
      for (const el of steps) {
        el.classList.toggle('step-hidden', !showAllSteps && Number(el.dataset.step) > stepIndex);
      }
    }
    current.stepKey = nextStepKey;
  }
}

export function scaleMiniStages(container, ratio) {
  if (!container || !ratio) return;
  const box = container.querySelector('.md-slides-mini-box');
  if (!box) return;
  const width = box.clientWidth;
  if (!width) return;

  const cached = miniScaleCache.get(container);
  if (cached && cached.width === width && cached.ratioCss === ratio.css) return;

  const vw = Math.round(ratio.width * MINI_VIRTUAL_SCALE);
  const vh = Math.round(ratio.height * MINI_VIRTUAL_SCALE);
  const scale = width / vw;

  container.style.setProperty('--mini-ratio', ratio.css);
  container.style.setProperty('--mini-w', `${vw}px`);
  container.style.setProperty('--mini-h', `${vh}px`);
  container.style.setProperty('--mini-scale', scale.toFixed(5));
  miniScaleCache.set(container, { width, ratioCss: ratio.css });
}

function createMiniCard(className) {
  const card = document.createElement('button');
  card.type = 'button';
  card.className = className;

  const metaRow = document.createElement('div');
  metaRow.className = 'md-slides-thumb-meta';
  const numSpan = document.createElement('span');
  numSpan.className = 'md-slides-thumb-num';
  const titleSpan = document.createElement('span');
  titleSpan.className = 'md-slides-thumb-title';
  const noteTag = document.createElement('span');
  noteTag.className = 'md-slides-thumb-note';
  noteTag.textContent = 'N';
  noteTag.title = 'Has speaker notes';
  noteTag.hidden = true;
  metaRow.append(numSpan, titleSpan, noteTag);

  const box = document.createElement('div');
  box.inert = true;
  box.setAttribute('aria-hidden', 'true');
  box.className = 'md-slides-mini-box';
  const inner = document.createElement('div');
  inner.className = 'md-slides-mini-inner';
  const canvas = document.createElement('div');
  canvas.className = 'md-slide-canvas';
  inner.append(canvas);
  box.append(inner);

  card.append(metaRow, box);
  return { card, numSpan, titleSpan, noteTag, canvas, renderKey: '' };
}

export function createStudio({
  root,
  get,
  signal,
  state,
  getMarkdown,
  onMarkdownChange,
  onFlushPending,
  onSelectSlide,
  onStepChange,
  onOpenConsole,
  onStartPresent,
  files,
  modal,
  storage,
  report
}) {
  const editor = get('editor');
  const refreshSyntax = mountAuthoring(root, editor, signal);
  const notesEditor = get('notes-editor');
  const notesDrawer = get('notes-drawer');
  const notesToggleBtn = get('notes-toggle');
  const modeSlideBtn = get('mode-slide');
  const modeFullBtn = get('mode-full');
  const slidePropsBar = get('slide-controls-bar');
  const layoutSelect = get('layout-select');
  const slideThemeSelect = get('slide-theme-select');
  const thumbsEl = get('thumbs');
  const overviewGrid = get('overview-grid');
  const previewCanvas = get('preview-canvas');
  const thumbRefs = new WeakMap();
  const overviewRefs = new WeakMap();
  let prefs = storage.loadPrefs();
  let editorMode = prefs.editorMode === 'full' ? 'full' : 'slide';
  let studioPreviewSteps = false;
  let syncFromCursorLock = false;
  let lastSelectedThumbIdx = -1;
  let lastSyncedSlideIdx = -1;
  let lastCursorKey = '';
  let lastPreviewMetaKey = '';
  let lastEditorCount = '';
  let scaleFrame = 0;

  function scheduleScale(container, ratio) {
    if (scaleFrame) cancelAnimationFrame(scaleFrame);
    scaleFrame = requestAnimationFrame(() => {
      scaleFrame = 0;
      scaleMiniStages(container, ratio);
    });
  }

  function applyPrefs() {
    root.dataset.editorMode = editorMode;
    modeSlideBtn.setAttribute('aria-selected', String(editorMode === 'slide'));
    modeFullBtn.setAttribute('aria-selected', String(editorMode === 'full'));
    slidePropsBar.hidden = editorMode !== 'slide';
    notesDrawer.hidden = editorMode !== 'slide';
    notesEditor.hidden = !prefs.showNotes;
    notesToggleBtn.textContent = prefs.showNotes ? 'Hide' : 'Show';
    notesToggleBtn.setAttribute('aria-expanded', String(prefs.showNotes));

    root.dataset.mobileTab = prefs.mobileTab || 'editor';
    root.querySelectorAll('[data-slides-mobile-tab]').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.slidesMobileTab === root.dataset.mobileTab));
    });
  }

  function syncEditorFromState({ force = false } = {}) {
    const slide = state.deck.slides[state.slideIndex] || state.deck.slides[0];
    if (!slide) return;
    if (editorMode === 'slide') {
      if (force || document.activeElement !== editor || lastSyncedSlideIdx !== state.slideIndex) {
        editor.value = slide.body;
      }
      if (force || document.activeElement !== notesEditor || lastSyncedSlideIdx !== state.slideIndex) {
        notesEditor.value = slide.notes;
      }
      layoutSelect.value = slide.layout || 'default';
      slideThemeSelect.value = slide.directives?.theme ? slide.theme : 'inherit';
    } else if (force || document.activeElement !== editor) {
      editor.value = getMarkdown();
    }
    refreshSyntax();
    lastSyncedSlideIdx = state.slideIndex;
    updateCursorLabel({ allowSelectSlide: false });
  }

  function renderMetaControls() {
    const { meta } = state.deck;
    get('theme-select').value = meta.theme;
    get('ratio-select').value = meta.ratio;
    get('transition-select').value = meta.transition;
    const countStr = String(state.deck.slides.length);
    if (lastEditorCount !== countStr) {
      get('count').textContent = countStr;
      lastEditorCount = countStr;
    }

    const slide = state.deck.slides[state.slideIndex] || state.deck.slides[0];
    if (slide && editorMode === 'slide') {
      layoutSelect.value = slide.layout || 'default';
      slideThemeSelect.value = slide.directives?.theme ? slide.theme : 'inherit';
    }
  }

  function renderThumbnails({ onlyIndex = null } = {}) {
    const { deck, slideIndex } = state;
    const ratio = resolveRatio(deck.meta.ratio);
    const deckKey = `${deck.meta.theme}|${deck.meta.ratio}|${deck.meta.footer}|${deck.meta.title}`;
    const prevCached = miniScaleCache.get(thumbsEl);
    const needsScale = !prevCached || prevCached.ratioCss !== ratio.css || thumbsEl.children.length === 0;

    if (onlyIndex !== null && thumbsEl.children.length === deck.slides.length) {
      const slide = deck.slides[onlyIndex];
      const card = thumbsEl.children[onlyIndex];
      const ref = card ? thumbRefs.get(card) : null;
      if (slide && ref) {
        const nextKey = `${deckKey}\0${slide.raw}`;
        if (ref.renderKey !== nextKey) {
          ref.renderKey = nextKey;
          ref.titleSpan.textContent = slide.title;
          ref.noteTag.hidden = !slide.notes;
          renderSlideCanvas(ref.canvas, slide, deck, { showAllSteps: true });
        }
      }
      return;
    }

    const oldCards = [...thumbsEl.children];
    const pool = new Map();
    const used = new Set();
    for (let i = 0; i < oldCards.length; i += 1) {
      const el = oldCards[i];
      const ref = thumbRefs.get(el);
      if (ref?.renderKey) {
        let arr = pool.get(ref.renderKey);
        if (!arr) { arr = []; pool.set(ref.renderKey, arr); }
        arr.push(el);
      }
    }

    const desired = new Array(deck.slides.length);
    for (let idx = 0; idx < deck.slides.length; idx += 1) {
      const slide = deck.slides[idx];
      const nextKey = `${deckKey}\0${slide.raw}`;
      const existingAtIdx = oldCards[idx];
      const existingRef = existingAtIdx ? thumbRefs.get(existingAtIdx) : null;
      if (existingAtIdx && !used.has(existingAtIdx) && existingRef?.renderKey === nextKey) {
        desired[idx] = existingAtIdx;
        used.add(existingAtIdx);
        continue;
      }
      const list = pool.get(nextKey);
      let picked = null;
      while (list?.length) {
        const candidate = list.shift();
        if (!used.has(candidate)) {
          picked = candidate;
          used.add(candidate);
          break;
        }
      }
      desired[idx] = picked;
    }

    const spare = oldCards.filter(el => !used.has(el));
    for (let idx = 0; idx < deck.slides.length; idx += 1) {
      const slide = deck.slides[idx];
      const nextKey = `${deckKey}\0${slide.raw}`;
      let card = desired[idx];
      let ref = card ? thumbRefs.get(card) : null;
      if (!card) {
        card = spare.pop() || null;
        ref = card ? thumbRefs.get(card) : null;
      }
      if (!ref) {
        ref = createMiniCard('md-slides-thumb');
        card = ref.card;
        card.setAttribute('role', 'option');
        thumbRefs.set(card, ref);
      }
      desired[idx] = card;

      const idxStr = String(idx);
      if (card.dataset.index !== idxStr) card.dataset.index = idxStr;
      const tabIndex = idx === slideIndex ? 0 : -1;
      if (card.tabIndex !== tabIndex) card.tabIndex = tabIndex;
      const selected = String(idx === slideIndex);
      if (card.getAttribute('aria-selected') !== selected) {
        card.setAttribute('aria-selected', selected);
      }
      const numStr = String(idx + 1).padStart(2, '0');
      if (ref.numStr !== numStr) {
        ref.numStr = numStr;
        ref.numSpan.textContent = numStr;
      }
      const changed = ref.renderKey !== nextKey;
      if (changed) {
        ref.renderKey = nextKey;
        ref.titleSpan.textContent = slide.title;
        ref.noteTag.hidden = !slide.notes;
      }
      // A move or length change also invalidates the miniature footer.
      const position = slide.number + '/' + deck.slides.length;
      if (changed || ref.position !== position) {
        renderSlideCanvas(ref.canvas, slide, deck, { showAllSteps: true });
        ref.position = position;
      }
    }

    for (const extra of spare) extra.remove();
    for (let idx = 0; idx < desired.length; idx += 1) {
      const card = desired[idx];
      if (thumbsEl.children[idx] !== card) {
        thumbsEl.insertBefore(card, thumbsEl.children[idx] || null);
      }
    }
    if (lastSelectedThumbIdx !== slideIndex) revealSelection();
    lastSelectedThumbIdx = slideIndex;

    if (needsScale) {
      if (thumbsEl.clientWidth > 0) scaleMiniStages(thumbsEl, ratio);
      else scheduleScale(thumbsEl, ratio);
    }
  }

  function revealSelection() {
    requestAnimationFrame(() => {
      if (!signal.aborted) thumbsEl.children[state.slideIndex]?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    });
  }

  function renderPreview() {
    const { deck, slideIndex, stepIndex } = state;
    const slide = deck.slides[slideIndex] || deck.slides[0];
    if (!slide) return;

    if (lastSyncedSlideIdx !== slideIndex) {
      studioPreviewSteps = false;
      syncEditorFromState({ force: true });
    }

    const showAllSteps = !studioPreviewSteps || slide.stepCount === 0;
    renderSlideCanvas(previewCanvas, slide, deck, { stepIndex, showAllSteps });

    const previewMetaKey = `${slideIndex}|${deck.slides.length}|${stepIndex}|${slide.stepCount}|${studioPreviewSteps}`;
    if (lastPreviewMetaKey !== previewMetaKey) {
      lastPreviewMetaKey = previewMetaKey;
      get('counter').textContent = `${String(slideIndex + 1).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`;
      get('prev').disabled = studioPreviewSteps ? (slideIndex === 0 && stepIndex === 0) : slideIndex === 0;
      get('next').disabled = studioPreviewSteps
        ? (slideIndex >= deck.slides.length - 1 && stepIndex >= slide.stepCount)
        : slideIndex >= deck.slides.length - 1;

      const stepPill = get('step-pill');
      if (slide.stepCount > 0) {
        stepPill.hidden = false;
        stepPill.setAttribute('aria-pressed', String(studioPreviewSteps));
        stepPill.textContent = studioPreviewSteps
          ? `Step ${stepIndex}/${slide.stepCount} · Show All`
          : `${slide.stepCount} Steps · Preview`;
      } else {
        stepPill.hidden = true;
      }

      const canReorder = deck.slides.length > 1;
      get('move-up').disabled = slideIndex === 0;
      get('move-down').disabled = slideIndex >= deck.slides.length - 1;
      get('del-slide').disabled = !canReorder;
    }

    if (lastSelectedThumbIdx !== slideIndex) {
      if (lastSelectedThumbIdx >= 0 && thumbsEl.children[lastSelectedThumbIdx]) {
        thumbsEl.children[lastSelectedThumbIdx].setAttribute('aria-selected', 'false');
        thumbsEl.children[lastSelectedThumbIdx].tabIndex = -1;
      }
      if (thumbsEl.children[slideIndex]) {
        thumbsEl.children[slideIndex].setAttribute('aria-selected', 'true');
        thumbsEl.children[slideIndex].tabIndex = 0;
      }
      lastSelectedThumbIdx = slideIndex;
      revealSelection();
    }
  }

  function renderOverviewGrid() {
    const { deck, slideIndex } = state;
    const ratio = resolveRatio(deck.meta.ratio);
    const deckKey = `${deck.meta.theme}|${deck.meta.ratio}|${deck.meta.footer}|${deck.meta.title}|${deck.slides.length}`;

    for (let idx = 0; idx < deck.slides.length; idx += 1) {
      const slide = deck.slides[idx];
      let item = overviewGrid.children[idx];
      let ref = item ? overviewRefs.get(item) : null;
      if (!ref) {
        ref = createMiniCard('md-slides-overview-card');
        item = ref.card;
        ref.noteTag.remove();
        overviewRefs.set(item, ref);
        overviewGrid.append(item);
      }

      item.dataset.index = String(idx);
      if (idx === slideIndex) item.dataset.current = 'true';
      else delete item.dataset.current;

      const nextKey = `${deckKey}\0${idx}\0${slide.raw}`;
      if (ref.renderKey !== nextKey) {
        ref.renderKey = nextKey;
        ref.numSpan.textContent = String(idx + 1).padStart(2, '0');
        ref.titleSpan.textContent = slide.title;
        renderSlideCanvas(ref.canvas, slide, deck, { showAllSteps: true });
      }
    }

    while (overviewGrid.children.length > deck.slides.length) {
      overviewGrid.lastElementChild.remove();
    }

    requestAnimationFrame(() => scaleMiniStages(overviewGrid, ratio));
  }

  function scrollEditorToSlide(idx) {
    const slide = state.deck.slides[idx];
    if (!slide) return;
    if (editorMode === 'slide') {
      syncEditorFromState({ force: true });
      return;
    }
    const lines = editor.value.split('\n');
    let offset = 0;
    for (let i = 0; i < Math.min(slide.lineStart - 1, lines.length); i += 1) {
      offset += lines[i].length + 1;
    }
    syncFromCursorLock = true;
    editor.focus();
    editor.setSelectionRange(offset, offset);
    const ratio = offset / Math.max(1, editor.value.length);
    editor.scrollTop = Math.max(0, ratio * editor.scrollHeight - editor.clientHeight * 0.25);
    updateCursorLabel({ allowSelectSlide: false });
    setTimeout(() => { syncFromCursorLock = false; }, 40);
  }

  function updateCursorLabel({ allowSelectSlide = true } = {}) {
    const pos = editor.selectionStart || 0;
    const text = editor.value;
    const cursorKey = `${editorMode}|${state.slideIndex}|${state.deck.slides.length}|${pos}|${text.length}`;
    if (editorMode === 'slide' && cursorKey === lastCursorKey && allowSelectSlide) return;
    lastCursorKey = cursorKey;
    let line = 1;
    for (let i = text.indexOf('\n'); i !== -1 && i < pos; i = text.indexOf('\n', i + 1)) {
      line += 1;
    }
    if (editorMode === 'slide') {
      const slide = state.deck.slides[state.slideIndex];
      const stepLabel = slide?.stepCount ? ` · ${slide.stepCount} steps` : '';
      const nextLabel = `Slide ${state.slideIndex + 1} of ${state.deck.slides.length} · Line ${line}${stepLabel}`;
      const el = get('cursor-info');
      if (el.textContent !== nextLabel) el.textContent = nextLabel;
      return;
    }
    const idx = slideAtLine(state.deck, line);
    const nextLabel = `Slide ${idx + 1} · Line ${line}`;
    const el = get('cursor-info');
    if (el.textContent !== nextLabel) el.textContent = nextLabel;
    if (allowSelectSlide && !syncFromCursorLock && idx !== state.slideIndex) {
      onSelectSlide(idx, { scrollToEditor: false });
    }
  }

  function composeDeckFromCurrentEditor() {
    if (editorMode === 'full') return editor.value;
    const deck = patchSlideInMemory(state.deck, state.slideIndex, {
      body: editor.value,
      notes: notesEditor.value
    });
    return { deck, dirtyMarkdown: true };
  }

  function insertAtCursor(snippet) {
    const start = editor.selectionStart ?? editor.value.length;
    const end = editor.selectionEnd ?? start;
    const nextVal = editor.value.slice(0, start) + snippet + editor.value.slice(end);
    editor.value = nextVal;
    refreshSyntax();
    const cursor = start + snippet.length;
    editor.focus();
    editor.setSelectionRange(cursor, cursor);
    onMarkdownChange(composeDeckFromCurrentEditor(), { immediate: true });
    updateCursorLabel({ allowSelectSlide: false });
  }

  function addSlide() {
    onFlushPending?.({ render: false });
    const kind = get('template-select').value;
    const template = slideTemplates[kind] || slideTemplates.bullets;
    const rawSlides = state.deck.slides.map(s => s.raw);
    const nextIndex = state.slideIndex + 1;
    rawSlides.splice(nextIndex, 0, template);
    const nextMd = rebuildDeckFromSlides(getMarkdown(), rawSlides);
    onMarkdownChange(nextMd, { immediate: true, nextSlideIndex: nextIndex });
    if (editorMode === 'full') scrollEditorToSlide(nextIndex);
  }

  function duplicateCurrentSlide() {
    onFlushPending?.({ render: false });
    const rawSlides = state.deck.slides.map(s => s.raw);
    const current = rawSlides[state.slideIndex];
    if (current === undefined) return;
    const nextIndex = state.slideIndex + 1;
    rawSlides.splice(nextIndex, 0, current);
    const nextMd = rebuildDeckFromSlides(getMarkdown(), rawSlides);
    onMarkdownChange(nextMd, { immediate: true, nextSlideIndex: nextIndex });
    if (editorMode === 'full') scrollEditorToSlide(nextIndex);
    report('Duplicated slide', 'info');
  }

  function moveCurrentSlide(delta) {
    onFlushPending?.({ render: false });
    const target = state.slideIndex + delta;
    const rawSlides = state.deck.slides.map(s => s.raw);
    if (target < 0 || target >= rawSlides.length) return;
    const [item] = rawSlides.splice(state.slideIndex, 1);
    rawSlides.splice(target, 0, item);
    const nextMd = rebuildDeckFromSlides(getMarkdown(), rawSlides);
    onMarkdownChange(nextMd, { immediate: true, nextSlideIndex: target });
    if (editorMode === 'full') scrollEditorToSlide(target);
  }

  function deleteCurrentSlide() {
    onFlushPending?.({ render: false });
    const rawSlides = state.deck.slides.map(s => s.raw);
    if (rawSlides.length <= 1) return;
    rawSlides.splice(state.slideIndex, 1);
    const nextMd = rebuildDeckFromSlides(getMarkdown(), rawSlides);
    const nextIdx = Math.min(state.slideIndex, rawSlides.length - 1);
    onMarkdownChange(nextMd, { immediate: true, nextSlideIndex: nextIdx });
    if (editorMode === 'full') scrollEditorToSlide(nextIdx);
    report('Removed slide', 'info');
  }

  function setEditorMode(nextMode) {
    if (editorMode === nextMode) return;
    onFlushPending?.();
    editorMode = nextMode;
    prefs.editorMode = nextMode;
    storage.savePrefs(prefs);
    applyPrefs();
    if (nextMode === 'full') {
      onMarkdownChange(getMarkdown(), { immediate: true });
      scrollEditorToSlide(state.slideIndex);
    } else {
      syncEditorFromState({ force: true });
    }
  }

  // Event delegation for thumbnail rail & overview grid
  thumbsEl.addEventListener('click', event => {
    const card = event.target.closest('.md-slides-thumb');
    if (!card || !thumbsEl.contains(card)) return;
    const idx = Number(card.dataset.index);
    if (Number.isInteger(idx)) onSelectSlide(idx, { scrollToEditor: true });
  }, { signal });

  thumbsEl.addEventListener('keydown', event => {
    const card = event.target.closest('.md-slides-thumb');
    if (!card) return;
    const index = Number(card.dataset.index);
    const last = thumbsEl.children.length - 1;
    const target = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: last }[event.key];
    if (!Number.isInteger(target)) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(last, target));
    onSelectSlide(next);
    thumbsEl.children[next].focus();
  }, { signal });

  overviewGrid.addEventListener('click', event => {
    const card = event.target.closest('.md-slides-overview-card');
    if (!card || !overviewGrid.contains(card)) return;
    const idx = Number(card.dataset.index);
    if (Number.isInteger(idx)) {
      onSelectSlide(idx, { scrollToEditor: true });
      modal.closeModal();
    }
  }, { signal });

  // Mode toggle & slide properties
  modeSlideBtn.addEventListener('click', () => setEditorMode('slide'), { signal });
  modeFullBtn.addEventListener('click', () => setEditorMode('full'), { signal });

  layoutSelect.addEventListener('change', () => {
    onFlushPending?.();
    const patched = patchSlideInDeck(state.deck, getMarkdown(), state.slideIndex, { layout: layoutSelect.value });
    onMarkdownChange(patched, { immediate: true });
  }, { signal });

  slideThemeSelect.addEventListener('change', () => {
    onFlushPending?.();
    const patched = patchSlideInDeck(state.deck, getMarkdown(), state.slideIndex, { theme: slideThemeSelect.value });
    onMarkdownChange(patched, { immediate: true });
  }, { signal });

  // Editor & notes input (deferred to rAF inside app.js for zero input lag)
  editor.addEventListener('input', () => {
    onMarkdownChange(() => composeDeckFromCurrentEditor(), { immediate: false });
    updateCursorLabel({ allowSelectSlide: false });
  }, { signal });
  notesEditor.addEventListener('input', () => {
    onMarkdownChange(() => composeDeckFromCurrentEditor(), { immediate: false });
  }, { signal });

  editor.addEventListener('click', () => updateCursorLabel({ allowSelectSlide: true }), { signal });
  editor.addEventListener('keyup', () => {
    onFlushPending?.();
    updateCursorLabel({ allowSelectSlide: true });
  }, { signal });
  editor.addEventListener('keydown', event => {
    if (event.altKey && event.key === ']') {
      event.preventDefault();
      insertAtCursor('  ');
    }
  }, { signal });

  root.querySelectorAll('[data-insert]').forEach(btn => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.insert;
      const snippets = {
        split: '\n\nLeft column\n\n|||\n\nRight column\n',
        columns: '\n::: columns\n::: col\nLeft column\n:::\n::: col\nRight column\n:::\n:::\n',
        kpi: '\n::: kpi\n99.9% | Uptime | Detail\n42 ms | Latency | Detail\n:::\n',
        code: '\n```js title="snippet.js"\nconsole.log("hello slides");\n```\n',
        table: '\n| Column A | Column B |\n| :--- | :--- |\n| Value 1 | Value 2 |\n',
        pause: '\n<!-- pause -->\n',
        image: '\n![Image description|w=75%](https://placehold.co/960x540/141412/ffab07?text=Image)\n'
      };
      insertAtCursor(snippets[kind] || '');
    }, { signal });
  });

  // Drag-and-drop .md or images
  const dropzone = get('dropzone');
  const overlay = get('drop-overlay');
  let dragDepth = 0;
  dropzone.addEventListener('dragenter', event => {
    event.preventDefault();
    dragDepth += 1;
    overlay.hidden = false;
  }, { signal });
  dropzone.addEventListener('dragover', event => {
    event.preventDefault();
  }, { signal });
  dropzone.addEventListener('dragleave', () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) overlay.hidden = true;
  }, { signal });
  dropzone.addEventListener('drop', event => {
    event.preventDefault();
    dragDepth = 0;
    overlay.hidden = true;
    void files.importDroppedFiles(event.dataTransfer?.files);
  }, { signal });

  get('theme-select').addEventListener('change', event => {
    onFlushPending?.();
    const nextMd = updateFrontmatter(getMarkdown(), { theme: event.target.value });
    onMarkdownChange(nextMd, { immediate: true });
    if (editorMode === 'full') syncEditorFromState({ force: true });
  }, { signal });
  get('ratio-select').addEventListener('change', event => {
    onFlushPending?.();
    const nextMd = updateFrontmatter(getMarkdown(), { ratio: event.target.value });
    onMarkdownChange(nextMd, { immediate: true });
    if (editorMode === 'full') syncEditorFromState({ force: true });
  }, { signal });
  get('transition-select').addEventListener('change', event => {
    onFlushPending?.();
    const nextMd = updateFrontmatter(getMarkdown(), { transition: event.target.value });
    onMarkdownChange(nextMd, { immediate: true });
    if (editorMode === 'full') syncEditorFromState({ force: true });
  }, { signal });

  get('add-slide').addEventListener('click', addSlide, { signal });
  get('dup-slide').addEventListener('click', duplicateCurrentSlide, { signal });
  get('move-up').addEventListener('click', () => moveCurrentSlide(-1), { signal });
  get('move-down').addEventListener('click', () => moveCurrentSlide(1), { signal });
  get('del-slide').addEventListener('click', deleteCurrentSlide, { signal });

  get('prev').addEventListener('click', () => {
    if (studioPreviewSteps) onStepChange(-1);
    else onSelectSlide(state.slideIndex - 1, { scrollToEditor: false });
  }, { signal });
  get('next').addEventListener('click', () => {
    if (studioPreviewSteps) onStepChange(1);
    else onSelectSlide(state.slideIndex + 1, { scrollToEditor: false });
  }, { signal });
  get('step-pill').addEventListener('click', () => {
    studioPreviewSteps = !studioPreviewSteps;
    if (studioPreviewSteps) onSelectSlide(state.slideIndex, { stepIndex: 0, scrollToEditor: false });
    else renderPreview();
  }, { signal });

  notesToggleBtn.addEventListener('click', () => {
    prefs.showNotes = !prefs.showNotes;
    storage.savePrefs(prefs);
    applyPrefs();
  }, { signal });
  get('console-btn').addEventListener('click', onOpenConsole, { signal });
  get('present-btn').addEventListener('click', onStartPresent, { signal });

  root.querySelectorAll('[data-slides-mobile-tab]').forEach(btn => {
    btn.addEventListener('click', () => {
      prefs.mobileTab = btn.dataset.slidesMobileTab;
      storage.savePrefs(prefs);
      applyPrefs();
      if (prefs.mobileTab === 'slides') {
        scheduleScale(thumbsEl, resolveRatio(state.deck.meta.ratio));
      }
    }, { signal });
  });

  const workspace = get('workspace');
  workspace.addEventListener('change', () => {
    root.dataset.workspace = workspace.value;
    if (workspace.value === 'write') editor.focus();
  }, { signal });

  const ro = new ResizeObserver(entries => {
    const ratio = resolveRatio(state.deck.meta.ratio);
    for (const entry of entries) {
      if (entry.target === thumbsEl) scaleMiniStages(thumbsEl, ratio);
      else if (entry.target === overviewGrid && modal.getActiveModal() === 'overview') {
        scaleMiniStages(overviewGrid, ratio);
      }
    }
  });
  ro.observe(thumbsEl);
  ro.observe(overviewGrid);
  signal.addEventListener('abort', () => {
    ro.disconnect();
    if (scaleFrame) cancelAnimationFrame(scaleFrame);
  }, { once: true });

  applyPrefs();

  return {
    setEditorValue() {
      syncEditorFromState({ force: true });
    },
    renderAll() {
      renderMetaControls();
      renderThumbnails();
      renderPreview();
      if (modal.getActiveModal() === 'overview') renderOverviewGrid();
    },
    renderMetaControls,
    renderThumbnails,
    renderPreview,
    renderOverviewGrid,
    scrollEditorToSlide,
    insertAtCursor
  };
}
