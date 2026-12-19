import { escapeHtml } from './highlight.mjs';
import { resolveRatio, themeStyleVars } from './themes.mjs';

export function buildStandaloneHtml(deck) {
  const ratio = resolveRatio(deck.meta.ratio);
  const title = escapeHtml(deck.meta.title || 'MD Slides Deck');
  const slidesJson = JSON.stringify(deck.slides.map(s => ({
    title: s.title,
    stepCount: s.stepCount,
    notesHtml: s.notesHtml
  }))).replaceAll('<', '\\u003c');

  const slideNodes = deck.slides.map((s, idx) => {
    const vars = themeStyleVars(s.theme);
    const alignAttr = s.align ? ` data-align="${escapeHtml(s.align)}"` : '';
    const footerLeft = escapeHtml(deck.meta.footer || deck.meta.title || '');
    const counter = `${String(s.number).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}`;
    return `<section class="slide" data-index="${idx}" data-layout="${escapeHtml(s.layout)}" data-theme="${escapeHtml(s.theme)}"${alignAttr} style="${vars};${escapeHtml(s.backgroundStyle)}"${idx === 0 ? '' : ' hidden'}>
  <div class="slide-body">${s.html}</div>
  <footer class="slide-foot"><span>${footerLeft}</span><span>${counter}</span></footer>
</section>`;
  }).join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title}</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    html, body { margin: 0; height: 100%; background: #050505; color: #e8e4d8; font: 16px/1.45 system-ui, sans-serif; overflow: hidden; }
    .deck { height: 100dvh; display: grid; grid-template-rows: minmax(0, 1fr) auto; }
    .viewport { display: grid; place-items: center; padding: clamp(8px, 2vw, 24px); min-height: 0; }
    .stage { position: relative; width: min(100%, calc((100dvh - 70px) * ${ratio.width} / ${ratio.height})); aspect-ratio: ${ratio.css}; border: 1px solid rgba(232,228,216,.28); overflow: hidden; background: #0a0a0a; }
    .slide { position: absolute; inset: 0; display: grid; grid-template-rows: minmax(0, 1fr) auto; padding: 5.5% 6.5% 3.5%; background: var(--slide-bg); color: var(--slide-ink); container-type: size; }
    .slide[hidden] { display: none; }
    .slide-body { min-height: 0; overflow: auto; display: flex; flex-direction: column; justify-content: flex-start; gap: 0.9em; font-size: clamp(14px, 2.2cqw, 28px); }
    .slide[data-layout="title"] .slide-body,
    .slide[data-layout="center"] .slide-body,
    .slide[data-layout="quote"] .slide-body { justify-content: center; text-align: center; align-items: center; }
    .slide[data-layout="title"] h1 { font-size: 2.35em; letter-spacing: -.02em; }
    .slide[data-align="center"] .slide-body { text-align: center; align-items: center; }
    .slide[data-align="right"] .slide-body { text-align: right; align-items: flex-end; }
    .slide h1, .slide h2, .slide h3 { margin: 0; line-height: 1.12; color: var(--slide-ink); }
    .slide h1 { font-size: 1.85em; }
    .slide h2 { font-size: 1.35em; color: var(--slide-accent); }
    .slide h3 { font-size: 1.1em; }
    .slide p, .slide ul, .slide ol { margin: 0; }
    .slide ul, .slide ol { padding-left: 1.35em; display: grid; gap: .38em; }
    .slide li::marker { color: var(--slide-accent); }
    .slide a { color: var(--slide-accent); text-underline-offset: .18em; }
    .slide code { font-family: ui-monospace, monospace; background: var(--slide-code-bg); padding: .08em .32em; border: 1px solid var(--slide-stroke); font-size: .86em; }
    .slide kbd { font-family: ui-monospace, monospace; border: 1px solid var(--slide-stroke); border-bottom-width: 2px; padding: .05em .35em; font-size: .82em; background: var(--slide-surface); }
    .slide mark { background: color-mix(in srgb, var(--slide-accent) 28%, transparent); color: var(--slide-ink); padding: 0 .2em; }
    .slide blockquote { margin: 0; padding: .6em 1em; border-left: 3px solid var(--slide-accent); background: var(--slide-surface); font-size: 1.05em; }
    .md-code-block { border: 1px solid var(--slide-stroke); background: var(--slide-code-bg); overflow: hidden; text-align: left; width: 100%; }
    .md-code-head { display: flex; justify-content: space-between; padding: .35em .75em; border-bottom: 1px solid var(--slide-stroke); color: var(--slide-muted); font: .72em/1.2 ui-monospace, monospace; text-transform: uppercase; letter-spacing: .08em; }
    .md-code-block pre { margin: 0; padding: .75em .9em; overflow: auto; font: .78em/1.45 ui-monospace, monospace; }
    .md-code-block pre code { background: none; border: 0; padding: 0; font-size: inherit; }
    .tok-keyword { color: var(--slide-accent); font-weight: 600; }
    .tok-string { color: var(--slide-secondary); }
    .tok-comment { color: var(--slide-muted); font-style: italic; }
    .tok-number, .tok-type { color: #93c5fd; }
    .tok-fn { color: var(--slide-ink); font-weight: 600; }
    .tok-attr { color: var(--slide-accent); }
    .tok-tag { color: var(--slide-secondary); }
    .md-columns, .md-slide-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); gap: 1.1em; width: 100%; align-items: start; }
    .md-slide-grid-cols-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .md-col { display: grid; gap: .6em; min-width: 0; }
    .md-callout { border: 1px solid var(--slide-stroke); border-left: 3px solid var(--slide-accent); background: var(--slide-surface); padding: .7em .95em; display: grid; gap: .35em; text-align: left; }
    .md-callout-tip { border-left-color: var(--slide-secondary); }
    .md-callout-warn, .md-callout-warning { border-left-color: var(--slide-danger); }
    .md-callout-title { font: 700 .74em/1.2 ui-monospace, monospace; letter-spacing: .08em; color: var(--slide-accent); }
    .md-kpi-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: .8em; width: 100%; }
    .md-kpi-card { border: 1px solid var(--slide-stroke); background: var(--slide-surface); padding: .8em; display: grid; gap: .25em; }
    .md-kpi-value { font-size: 1.65em; font-weight: 700; color: var(--slide-accent); line-height: 1.1; }
    .md-kpi-label { font: .72em/1.25 ui-monospace, monospace; text-transform: uppercase; letter-spacing: .07em; color: var(--slide-ink); }
    .md-kpi-detail { font-size: .75em; color: var(--slide-muted); }
    .md-table-wrap { width: 100%; overflow: auto; }
    table { width: 100%; border-collapse: collapse; font-size: .84em; }
    th, td { padding: .45em .65em; border: 1px solid var(--slide-stroke); }
    th { background: var(--slide-surface); font-family: ui-monospace, monospace; text-transform: uppercase; font-size: .85em; letter-spacing: .06em; }
    .slide img { max-width: 100%; max-height: 55cqh; object-fit: contain; border: 1px solid var(--slide-stroke); }
    .md-figure { margin: 0; display: grid; place-items: center; }
    .slide-foot { display: flex; justify-content: space-between; align-items: center; padding-top: .8em; border-top: 1px solid var(--slide-stroke); color: var(--slide-muted); font: .72rem/1.2 ui-monospace, monospace; letter-spacing: .08em; text-transform: uppercase; }
    [data-step].step-hidden { visibility: hidden; }
    .hud { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 14px; border-top: 1px solid rgba(232,228,216,.24); background: #0a0a0a; font: .8rem/1.2 ui-monospace, monospace; }
    .hud-actions { display: flex; flex-wrap: wrap; gap: 8px; }
    #status { overflow-wrap: anywhere; min-width: 0; }
    button { min-height: 36px; padding: 4px 12px; border: 1px solid #e8e4d8; border-radius: 0; background: #0a0a0a; color: #e8e4d8; font: inherit; text-transform: uppercase; letter-spacing: .08em; cursor: pointer; }
    button:hover { background: #e8e4d8; color: #0a0a0a; }
    .notes-drawer { position: fixed; inset: auto 16px 58px 16px; max-height: 32dvh; overflow: auto; border: 1px solid #ffab07; background: #0a0a0a; padding: 12px 16px; font-size: .92rem; }
    .blackout { position: fixed; inset: 0; background: #000; z-index: 50; display: grid; place-items: center; color: #666; font: .8rem ui-monospace, monospace; }
    .blackout[hidden], .notes-drawer[hidden] { display: none; }
    @media print {
      @page { size: ${ratio.width}px ${ratio.height}px; margin: 0; }
      html, body { overflow: visible; height: auto; }
      .hud, .notes-drawer, .blackout { display: none !important; }
      .deck { display: block; height: auto; }
      .viewport { padding: 0; display: block; }
      .stage { width: 100%; height: auto; border: 0; overflow: visible; }
      .slide { position: relative; display: grid !important; page-break-after: always; break-after: page; width: 100vw; height: 100vh; print-color-adjust: exact; }
      .slide:last-child { break-after: auto; }
      .step-hidden { visibility: visible !important; }
    }
  </style>
</head>
<body>
  <div class="deck">
    <main class="viewport">
      <div class="stage" id="stage">${slideNodes}</div>
    </main>
    <div class="hud">
      <span id="status">${title}</span>
      <div class="hud-actions">
        <button id="prev">Prev</button>
        <button id="next">Next</button>
        <button id="notes-btn">Notes</button>
        <button id="fs-btn">Fullscreen</button>
      </div>
    </div>
  </div>
  <aside class="notes-drawer" id="notes" hidden></aside>
  <div class="blackout" id="blackout" hidden>BLACKOUT — PRESS B OR ESC</div>
  <script>
    const slidesData = ${slidesJson};
    const stage = document.getElementById('stage');
    const slideEls = [...stage.querySelectorAll('.slide')];
    const statusEl = document.getElementById('status');
    const notesEl = document.getElementById('notes');
    const blackoutEl = document.getElementById('blackout');
    let index = 0;
    let step = 0;

    let previousIndex = -1;
    function sync() {
      if (previousIndex !== index) {
        if (previousIndex >= 0) slideEls[previousIndex].hidden = true;
        slideEls[index].hidden = false;
        previousIndex = index;
      }
      slideEls[index].querySelectorAll('[data-step]').forEach(node => {
        node.classList.toggle('step-hidden', Number(node.dataset.step) > step);
      });
      const current = slidesData[index];
      statusEl.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(slidesData.length).padStart(2, '0') + ' · ' + current.title;
      notesEl.innerHTML = current.notesHtml || '<p>No speaker notes for this slide.</p>';
    }

    function next() {
      const maxStep = slidesData[index].stepCount || 0;
      if (step < maxStep) { step += 1; sync(); return; }
      if (index < slidesData.length - 1) { index += 1; step = 0; sync(); }
    }

    function prev() {
      if (step > 0) { step -= 1; sync(); return; }
      if (index > 0) { index -= 1; step = slidesData[index].stepCount || 0; sync(); }
    }

    document.getElementById('next').onclick = next;
    document.getElementById('prev').onclick = prev;
    document.getElementById('notes-btn').onclick = () => { notesEl.hidden = !notesEl.hidden; };
    document.getElementById('fs-btn').onclick = () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else document.documentElement.requestFullscreen?.().catch(() => {});
    };
    window.addEventListener('keydown', e => {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
      if (e.target.closest?.('button, a') && (e.key === ' ' || e.key === 'Enter')) return;
      if (e.key === 'Escape' && !blackoutEl.hidden) { blackoutEl.hidden = true; return; }
      if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'Enter' || e.key === 'PageDown') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft' || e.key === 'Backspace' || e.key === 'PageUp') { e.preventDefault(); prev(); }
      else if (e.key === 'Home') { index = 0; step = 0; sync(); }
      else if (e.key === 'End') { index = slidesData.length - 1; step = slidesData[index].stepCount || 0; sync(); }
      else if (e.key.toLowerCase() === 'n') { notesEl.hidden = !notesEl.hidden; }
      else if (e.key.toLowerCase() === 'b' || e.key === '.') { blackoutEl.hidden = !blackoutEl.hidden; }
      else if (e.key.toLowerCase() === 'f') {
        if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
        else document.documentElement.requestFullscreen?.().catch(() => {});
      }
    });
    sync();
  </script>
</body>
</html>`;
}
