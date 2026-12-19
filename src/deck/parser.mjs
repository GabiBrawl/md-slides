import { escapeHtml } from './highlight.mjs';
import { fenceAt, renderMarkdown, sanitizeUrl } from './markdown.mjs';
import { layouts, resolveRatio, resolveTheme, resolveTransition } from './themes.mjs';

function parseFrontmatter(lines) {
  const meta = {
    title: 'Untitled Deck',
    author: '',
    theme: 'obsidian',
    ratio: '16:9',
    transition: 'cut',
    footer: ''
  };
  if (lines[0]?.trim() !== '---') return { meta, startLine: 0, frontmatterEnd: -1 };

  let endIndex = -1;
  for (let i = 1; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (trimmed === '---') {
      endIndex = i;
      break;
    }
    if (trimmed === '' || trimmed.startsWith('#')) continue;
    if (!/^[a-zA-Z0-9_-]+\s*:/.test(trimmed)) return { meta, startLine: 0, frontmatterEnd: -1 };
  }
  if (endIndex === -1) return { meta, startLine: 0, frontmatterEnd: -1 };

  for (let i = 1; i < endIndex; i += 1) {
    const match = lines[i].match(/^\s*([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const val = match[2].trim().replace(/^["']|["']$/g, '');
    if (key === 'title' && val) meta.title = val;
    else if (key === 'author') meta.author = val;
    else if (key === 'theme') meta.theme = resolveTheme(val).id;
    else if (key === 'ratio' || key === 'aspect') meta.ratio = resolveRatio(val).id;
    else if (key === 'transition') meta.transition = resolveTransition(val).id;
    else if (key === 'footer') meta.footer = val;
  }
  return { meta, startLine: endIndex + 1, frontmatterEnd: endIndex };
}

function splitSlides(lines, startLine) {
  const chunks = [];
  let current = [];
  let slideStart = startLine;
  let fence = '';
  let inComment = false;

  for (let i = startLine; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (inComment || (!fence && trimmed.startsWith('<!--'))) {
      inComment = !trimmed.includes('-->');
      current.push(line);
      continue;
    }
    fence = fenceAt(line, fence);
    if (!fence && trimmed === '---') {
      chunks.push({ lines: current, lineStart: slideStart + 1, lineEnd: i });
      current = [];
      slideStart = i + 1;
    } else {
      current.push(line);
    }
  }
  chunks.push({ lines: current, lineStart: slideStart + 1, lineEnd: lines.length });
  const nonEmpty = chunks.filter(chunk => chunk.lines.some(line => line.trim()));
  return nonEmpty.length ? nonEmpty : [chunks[0]];
}

function extractDirectivesAndNotes(rawText) {
  const directives = Object.create(null);
  const commentNotes = [];
  let fence = '';
  const bodyLines = [];
  const noteLines = [];
  let inNotes = false;
  let inComment = false;

  const lines = rawText.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    if (!inNotes && (inComment || (!fence && trimmed.startsWith('<!--')))) {
      inComment = !trimmed.includes('-->');
      bodyLines.push(line);
      continue;
    }
    fence = fenceAt(line, fence);

    if (!fence && !inNotes && trimmed === '???') {
      inNotes = true;
      continue;
    }
    if (inNotes) {
      noteLines.push(line);
      continue;
    }
    bodyLines.push(line);
  }

  const outLines = [];
  fence = '';
  for (let i = 0; i < bodyLines.length; i += 1) {
    const line = bodyLines[i];
    const trimmed = line.trim();
    fence = fenceAt(line, fence);
    if (!fence && trimmed === '<!-- -->') continue;
    if (!fence && trimmed.startsWith('<!--') && !/^<!--\s*(?:pause|\.?step)\s*-->$/i.test(trimmed)) {
      let comment = trimmed;
      while (!comment.includes('-->') && i + 1 < bodyLines.length) {
        i += 1;
        comment += '\n' + bodyLines[i];
      }
      const inner = comment.replace(/^<!--/, '').replace(/-->$/, '').trim();
      const notesMatch = inner.match(/^notes?\s*:\s*([\s\S]*)$/i);
      if (notesMatch) {
        commentNotes.push(notesMatch[1].trim());
        continue;
      }
      let matchedAny = false;
      for (const entry of inner.split(/\n|;/)) {
        const kv = entry.match(/^\s*([a-zA-Z0-9_-]+)\s*:\s*(.+?)\s*$/);
        if (kv) {
          directives[kv[1].toLowerCase()] = kv[2];
          matchedAny = true;
        }
      }
      if (matchedAny) continue;
      outLines.push(comment);
      continue;
    }
    outLines.push(line);
  }

  const notes = [noteLines.join('\n').trim(), ...commentNotes].filter(Boolean).join('\n\n');
  return { body: outLines.join('\n').trim(), notes, directives };
}

function splitColumnsOutsideFence(body) {
  const lines = body.split('\n');
  const cols = [];
  let current = [];
  let fence = '';
  let hasSplit = false;

  for (const line of lines) {
    const trimmed = line.trim();
    fence = fenceAt(line, fence);
    if (!fence && trimmed === '|||') {
      hasSplit = true;
      cols.push(current.join('\n').trim());
      current = [];
    } else {
      current.push(line);
    }
  }
  cols.push(current.join('\n').trim());
  return hasSplit ? cols : null;
}

function inferTitle(body) {
  const heading = body.match(/^#{1,3}\s+(.+)$/m);
  if (heading) return heading[1].replace(/[*_`~]/g, '').trim();
  const firstLine = body.split('\n').find(l => l.trim() && !l.trim().startsWith('<!--') && !l.trim().startsWith(':::'));
  if (firstLine) return firstLine.replace(/[#*_`>|-]/g, '').trim().slice(0, 48);
  return '';
}

const slideParseCache = new Map();
const MAX_SLIDE_CACHE = 240;

function parseSlideCore(raw, meta, options = {}) {
  const canCache = raw.length <= 32_768 && !options.resolveAsset;
  const cacheKey = canCache ? `${meta.theme}\0${raw}` : '';
  if (cacheKey && slideParseCache.has(cacheKey)) {
    const cached = slideParseCache.get(cacheKey);
    slideParseCache.delete(cacheKey);
    slideParseCache.set(cacheKey, cached);
    return cached;
  }

  const { body, notes, directives } = extractDirectivesAndNotes(raw);
  const requestedLayout = (directives.layout || '').toLowerCase();
  const layout = layouts.includes(requestedLayout) ? requestedLayout : 'default';
  const theme = directives.theme ? resolveTheme(directives.theme).id : meta.theme;
  const align = ['left', 'center', 'right'].includes((directives.align || '').toLowerCase())
    ? directives.align.toLowerCase()
    : '';
  const bgRaw = (directives.bg || directives.background || '').trim();
  const stepState = { count: 0 };
  const colParts = splitColumnsOutsideFence(body);

  let html = '';
  if (colParts && (layout === 'split' || layout === 'cols-2' || layout === 'cols-3' || layout === 'default')) {
    const colLayout = layout === 'default' ? (colParts.length >= 3 ? 'cols-3' : 'split') : layout;
    html = `<div class="md-slide-grid md-slide-grid-${escapeHtml(colLayout)}">${colParts
      .map(part => `<div class="md-col">${renderMarkdown(part, { ...options, _stepState: stepState })}</div>`)
      .join('')}</div>`;
  } else {
    html = renderMarkdown(body, { ...options, _stepState: stepState });
  }

  const notesHtml = notes ? renderMarkdown(notes, options) : '';
  const title = inferTitle(body);

  let styleAttr = '';
  if (bgRaw) {
    if (/^(?:#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|(?:rgb|hsl)a?\([\d.,%+\-/\s]+\))$/i.test(bgRaw)) {
      styleAttr = `--slide-bg:${bgRaw};`;
    } else {
      const safeBg = sanitizeUrl(options.resolveAsset ? options.resolveAsset(bgRaw) : bgRaw, { allowImages: true });
      const cssUrl = safeBg.replace(/['"\\\u0000-\u001f]/g, char => '\\' + char.charCodeAt(0).toString(16) + ' ');
      if (cssUrl) styleAttr = `background-image:linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url('${cssUrl}');background-size:cover;background-position:center;`;
    }
  }

  const parsed = {
    raw,
    body,
    notes,
    notesHtml,
    directives,
    layout: colParts && layout === 'default' ? (colParts.length >= 3 ? 'cols-3' : 'split') : layout,
    theme,
    align,
    backgroundStyle: styleAttr,
    html,
    title,
    stepCount: stepState.count
  };

  if (cacheKey) {
    if (slideParseCache.size >= MAX_SLIDE_CACHE) {
      const oldestKey = slideParseCache.keys().next().value;
      slideParseCache.delete(oldestKey);
    }
    slideParseCache.set(cacheKey, parsed);
  }
  return parsed;
}

export function parseDeck(markdown, options = {}) {
  const normalized = String(markdown ?? '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const { meta, startLine, frontmatterEnd } = parseFrontmatter(lines);
  const chunks = splitSlides(lines, startLine);

  const slides = chunks.map((chunk, index) => {
    const raw = chunk.lines.join('\n');
    const core = parseSlideCore(raw, meta, options);
    return {
      index,
      number: index + 1,
      ...core,
      title: core.title || `Slide ${index + 1}`,
      lineStart: chunk.lineStart,
      lineEnd: chunk.lineEnd
    };
  });

  return {
    meta,
    frontmatterEnd,
    slides
  };
}

export function slideAtLine(deck, lineNumber) {
  if (!deck?.slides?.length) return 0;
  const line = Math.max(1, Number(lineNumber) || 1);
  for (let i = 0; i < deck.slides.length; i += 1) {
    if (line <= deck.slides[i].lineEnd) return i;
  }
  return deck.slides.length - 1;
}

export function updateFrontmatter(markdown, updates) {
  const normalized = String(markdown ?? '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const { meta, frontmatterEnd } = parseFrontmatter(lines);
  if (frontmatterEnd >= 0) {
    const pending = new Map(Object.entries(updates));
    const frontmatter = lines.slice(1, frontmatterEnd).map(line => {
      const match = line.match(/^(\s*)([a-zA-Z0-9_-]+)(\s*:\s*)/);
      if (!match) return line;
      const key = match[2].toLowerCase() === 'aspect' ? 'ratio' : match[2].toLowerCase();
      if (!(key in updates)) return line;
      pending.delete(key);
      return match[0] + updates[key];
    });
    for (const [key, value] of pending) frontmatter.push(key + ': ' + value);
    return [lines[0], ...frontmatter, ...lines.slice(frontmatterEnd)].join('\n');
  }
  const merged = { ...meta, ...updates };
  const fmLines = [
    '---',
    `title: ${merged.title}`,
    ...(merged.author ? [`author: ${merged.author}`] : []),
    `theme: ${merged.theme}`,
    `ratio: ${merged.ratio}`,
    `transition: ${merged.transition}`,
    ...(merged.footer ? [`footer: ${merged.footer}`] : []),
    '---'
  ];
  const rest = ['', ...lines];
  return [...fmLines, ...rest].join('\n');
}

export function rebuildDeckFromSlides(markdown, rawSlides) {
  const normalized = String(markdown ?? '').replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const { startLine, frontmatterEnd } = parseFrontmatter(lines);
  const head = frontmatterEnd >= 0 ? lines.slice(0, startLine).join('\n') + '\n' : '';
  const body = rawSlides.map(raw => standaloneSlide(raw) || '<!-- -->').join('\n\n---\n\n');
  return `${head}\n${body}\n`.replace(/^\n+/, '');
}

export function serializeEditedDeck(markdown, originalDeck, editedDeck) {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const chunks = [];
  let offset = 0;
  for (let index = 0; index < originalDeck.slides.length; index += 1) {
    const before = originalDeck.slides[index];
    const after = editedDeck.slides[index];
    chunks.push(lines.slice(offset, before.lineStart - 1).join('\n') + (offset < before.lineStart - 1 ? '\n' : '') + after.raw);
    offset = before.lineEnd;
  }
  return chunks.concat(lines.slice(offset)).join('\n');
}

function standaloneSlide(text) {
  const clean = String(text ?? '').replace(/^\n+|\n+$/g, '');
  if (!/(?:`{3}|~{3}|<!--|---)/.test(clean)) return clean;
  let fence = '';
  let inComment = false;
  const lines = clean.split('\n').map(line => {
    const trimmed = line.trim();
    if (inComment || (!fence && trimmed.startsWith('<!--'))) {
      inComment = !trimmed.includes('-->');
      return line;
    }
    fence = fenceAt(line, fence);
    return !fence && trimmed === '---' ? '***' : line;
  });
  if (fence) lines.push(fence);
  if (inComment) lines.push('-->');
  return lines.join('\n');
}

export function serializeSlideRaw(directives = {}, body = '', notes = '', deckTheme = 'obsidian') {
  const commentLines = [];
  const layout = String(directives.layout || 'default').toLowerCase();
  if (layout && layout !== 'default') {
    commentLines.push(`<!-- layout: ${layout} -->`);
  }
  const theme = String(directives.theme || '').toLowerCase();
  if (theme && theme !== deckTheme) {
    commentLines.push(`<!-- theme: ${theme} -->`);
  }
  for (const [key, value] of Object.entries(directives)) {
    const k = key.toLowerCase();
    if (k === 'layout' || k === 'theme' || !value) continue;
    commentLines.push(`<!-- ${k}: ${value} -->`);
  }

  const parts = [];
  if (commentLines.length) parts.push(commentLines.join('\n'));
  const cleanBody = standaloneSlide(String(body ?? '').trimEnd());
  if (cleanBody) parts.push(cleanBody);
  const cleanNotes = standaloneSlide(String(notes ?? '').trim());
  if (cleanNotes) parts.push(`???\n${cleanNotes}`);
  return parts.join('\n\n') || '<!-- -->';
}

function buildPatchedSlideMeta(current, patch, deckTheme) {
  const nextDirectives = { ...current.directives };
  if ('layout' in patch) {
    if (!patch.layout || patch.layout === 'default') delete nextDirectives.layout;
    else nextDirectives.layout = patch.layout;
  }
  if ('theme' in patch) {
    if (!patch.theme || patch.theme === 'inherit' || patch.theme === deckTheme) {
      delete nextDirectives.theme;
    } else {
      nextDirectives.theme = patch.theme;
    }
  }
  const nextBody = 'body' in patch ? patch.body : current.body;
  const nextNotes = 'notes' in patch ? patch.notes : current.notes;
  return serializeSlideRaw(nextDirectives, nextBody, nextNotes, deckTheme);
}

export function updateSlideInDeck(markdown, slideIndex, patch = {}) {
  const deck = parseDeck(markdown);
  const rawSlides = deck.slides.map(s => s.raw);
  const current = deck.slides[slideIndex];
  if (!current) return markdown;

  rawSlides[slideIndex] = buildPatchedSlideMeta(current, patch, deck.meta.theme);
  return rebuildDeckFromSlides(markdown, rawSlides);
}

export function patchSlideInDeck(deck, markdown, slideIndex, patch = {}, options = {}) {
  const patched = patchSlideInMemory(deck, slideIndex, patch, options);
  const nextMd = patched && patched !== deck
    ? serializeEditedDeck(markdown, deck, patched)
    : markdown;
  return { markdown: nextMd, deck: parseDeck(nextMd, options) };
}

export function patchSlideInMemory(deck, slideIndex, patch = {}, options = {}) {
  const current = deck?.slides?.[slideIndex];
  if (!current) return deck;
  const nextRaw = buildPatchedSlideMeta(current, patch, deck.meta.theme);
  if (nextRaw === current.raw) return deck;

  const oldLineCount = current.lineEnd - current.lineStart + 1;
  const newLineCount = nextRaw.split('\n').length;
  const delta = newLineCount - oldLineCount;
  const core = parseSlideCore(nextRaw, deck.meta, options);
  const nextSlides = deck.slides.slice();
  nextSlides[slideIndex] = {
    index: slideIndex,
    number: slideIndex + 1,
    ...core,
    title: core.title || `Slide ${slideIndex + 1}`,
    lineStart: current.lineStart,
    lineEnd: current.lineStart + newLineCount - 1
  };
  if (delta !== 0) {
    for (let idx = slideIndex + 1; idx < nextSlides.length; idx += 1) {
      const slide = nextSlides[idx];
      nextSlides[idx] = {
        ...slide,
        lineStart: slide.lineStart + delta,
        lineEnd: slide.lineEnd + delta
      };
    }
  }
  return {
    meta: deck.meta,
    frontmatterEnd: deck.frontmatterEnd,
    slides: nextSlides
  };
}
