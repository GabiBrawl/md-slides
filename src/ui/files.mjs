import { exportUrl } from './constants.mjs';
import { downloadBlob, slugify } from './dom.mjs';
import { resolveRatio, themeStyleVars } from '../deck/themes.mjs';

export function createFileManager({
  get,
  getMarkdown,
  getDeck,
  loadMarkdown,
  insertAtCursor,
  onSaved,
  report
}) {
  let activeHandle = null;
  let activeFileName = '';
  let documentId = 0;
  let saving = false;

  function resetDocument(markdown, fileName = '', handle = null) {
    documentId += 1;
    activeHandle = handle;
    setFileName(fileName);
    loadMarkdown(markdown, { fileName });
  }

  function setFileName(name) {
    activeFileName = name || '';
    const badge = get('file-name');
    if (badge) {
      badge.textContent = activeFileName || 'draft.md';
      badge.title = activeHandle ? 'Linked file' : 'Browser draft';
    }
  }

  function getFileName() {
    return activeFileName;
  }

  async function openMarkdownFile() {
    if (typeof window.showOpenFilePicker === 'function') {
      try {
        const [handle] = await window.showOpenFilePicker({
          types: [{ description: 'Markdown decks', accept: { 'text/markdown': ['.md', '.markdown', '.txt'] } }],
          multiple: false
        });
        if (!handle) return;
        const file = await handle.getFile();
        const text = await file.text();
        resetDocument(text, file.name, handle);
        report(`Opened ${file.name}`, 'success');
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    const input = get('file-input');
    input.value = '';
    input.click();
  }

  async function handleFileInputChange(file) {
    if (!file) return;
    try {
      const text = await file.text();
      resetDocument(text, file.name);
      report(`Opened ${file.name}`, 'success');
    } catch {
      report('Could not read the Markdown file', 'error');
    }
  }

  async function writeMarkdown(handle, markdown) {
    const writable = await handle.createWritable();
    try {
      await writable.write(markdown);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => {});
      throw error;
    }
  }

  async function saveMarkdownFile({ saveAs = false } = {}) {
    if (saving) return;
    saving = true;
    const savedDocument = documentId;
    try {
      const markdown = getMarkdown();
      const deck = getDeck();
      const suggested = activeFileName || slugify(deck?.meta?.title) + '.md';

      if (!saveAs && activeHandle && typeof activeHandle.createWritable === 'function') {
        try {
          await writeMarkdown(activeHandle, markdown);
          report('Saved ' + suggested, 'success');
          return;
        } catch {
          downloadBlob(suggested, markdown, 'text/markdown;charset=utf-8');
          report('Could not write to the linked file. Downloaded ' + suggested, 'warning');
          return;
        }
      }

      if (typeof window.showSaveFilePicker === 'function') {
        try {
          const handle = await window.showSaveFilePicker({
            suggestedName: suggested,
            types: [{ description: 'Markdown deck', accept: { 'text/markdown': ['.md'] } }]
          });
          await writeMarkdown(handle, markdown);
          if (savedDocument === documentId) {
            activeHandle = handle;
            setFileName(handle.name);
            onSaved();
          }
          report('Saved ' + handle.name, 'success');
          return;
        } catch (error) {
          if (error?.name === 'AbortError') return;
        }
      }

      downloadBlob(suggested, markdown, 'text/markdown;charset=utf-8');
      if (savedDocument === documentId) {
        setFileName(suggested);
        onSaved();
      }
      report('Downloaded ' + suggested, 'success');
    } catch {
      report('Could not save the Markdown file', 'error');
    } finally {
      saving = false;
    }
  }

  function readImageAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onabort = reader.onerror = () => reject(new Error('Could not read image'));
      reader.readAsDataURL(file);
    });
  }

  async function importDroppedFiles(fileList) {
    const files = [...(fileList || [])];
    if (!files.length) return;
    const deckFile = files.find(file => /\.(md|markdown|txt)$/i.test(file.name) || /^text\/(?:markdown|plain)$/.test(file.type));
    if (deckFile) await handleFileInputChange(deckFile);
    const targetDocument = documentId;
    const images = [];
    for (const file of files) {
      const format = file.name.match(/\.(png|jpe?g|gif|webp|svg|avif|bmp|ico)$/i)?.[1].toLowerCase();
      if (!file.type.startsWith('image/') && !format) continue;
      try {
        const mime = { jpg: 'jpeg', svg: 'svg+xml', ico: 'x-icon' }[format] || format;
        const image = file.type.startsWith('image/') ? file : file.slice(0, file.size, 'image/' + mime);
        const dataUrl = await readImageAsDataUrl(image);
        const label = file.name.replace(/\.[^.]+$/, '').replace(/[\[\]|\r\n]/g, ' ');
        images.push('![' + label + '|w=80%](' + dataUrl + ')');
      } catch {
        report('Could not read ' + file.name, 'error');
      }
    }
    if (images.length && targetDocument === documentId) {
      insertAtCursor('\n\n' + images.join('\n\n') + '\n');
      report(images.length === 1 ? 'Embedded image in Markdown' : 'Embedded images in Markdown', 'success');
    }
  }

  async function exportStandaloneHtml() {
    try {
      const deck = getDeck();
      const { buildStandaloneHtml } = await import(exportUrl);
      const html = buildStandaloneHtml(deck);
      const filename = `${slugify(deck.meta.title)}.html`;
      downloadBlob(filename, html, 'text/html;charset=utf-8');
      report(`Exported ${filename}`, 'success');
    } catch {
      report('Could not export the HTML deck', 'error');
    }
  }

  function printPdfDeck() {
    const deck = getDeck();
    const ratio = resolveRatio(deck.meta.ratio);
    const printHost = get('print-deck');
    const styleEl = get('print-page-style');
    styleEl.textContent = `@page { size: ${ratio.width}px ${ratio.height}px; margin: 0; }`;

    printHost.innerHTML = '';
    const footerLeft = deck.meta.footer || deck.meta.title || '';
    deck.slides.forEach(slide => {
      const section = document.createElement('section');
      section.className = 'md-slide-canvas md-print-slide';
      section.dataset.layout = slide.layout;
      section.dataset.theme = slide.theme;
      if (slide.align) section.dataset.align = slide.align;
      section.setAttribute('style', `${themeStyleVars(slide.theme)};${slide.backgroundStyle}`);
      section.innerHTML = `
        <div class="md-slide-body">${slide.html}</div>
        <footer class="md-slide-foot">
          <span></span>
          <span>${String(slide.number).padStart(2, '0')} / ${String(deck.slides.length).padStart(2, '0')}</span>
        </footer>
      `;
      section.querySelector('.md-slide-foot span:first-child').textContent = footerLeft;
      printHost.append(section);
    });
    window.print();
  }

  return {
    resetDocument,
    setFileName,
    getFileName,
    openMarkdownFile,
    handleFileInputChange,
    saveMarkdownFile,
    importDroppedFiles,
    exportStandaloneHtml,
    printPdfDeck
  };
}
