import { escapeHtml, highlightCode } from './highlight.mjs';

export function fenceAt(line, open = '') {
  const match = line.trim().match(/^(`{3,}|~{3,})(.*)$/);
  if (!match) return open;
  if (!open) return match[1];
  return match[1][0] === open[0] && match[1].length >= open.length && !match[2].trim()
    ? ''
    : open;
}

const pausePattern = /^<!--\s*(?:pause|\.?step)\s*-->$/i;
const containerPattern = /^:::\s*([a-zA-Z0-9_-]+)(?:\s+(.*))?$/;

export function sanitizeUrl(rawUrl, { allowImages = false } = {}) {
  const value = String(rawUrl || '').trim();
  if (!value) return '';
  if (value.startsWith('#') || value.startsWith('/') || value.startsWith('./') || value.startsWith('../')) {
    return value;
  }
  if (allowImages && (value.startsWith('data:image/') || value.startsWith('blob:') || value.startsWith('asset:'))) {
    return value;
  }
  try {
    const parsed = new URL(value, 'https://example.invalid');
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return value;
    }
  } catch {
    return '';
  }
  return '';
}

function parseImageAlt(rawAlt) {
  const parts = String(rawAlt || '').split('|').map(s => s.trim());
  const alt = parts[0] || '';
  const attrs = [];
  for (const mod of parts.slice(1)) {
    const widthMatch = mod.match(/^w(?:idth)?=(\d{1,3}(?:%|px))$/i);
    if (widthMatch) attrs.push(`style="width:${escapeHtml(widthMatch[1])}"`);
    else if (mod === 'cover' || mod === 'contain' || mod === 'left' || mod === 'right' || mod === 'center') {
      attrs.push(`data-fit="${escapeHtml(mod)}"`);
    }
  }
  return { alt, extraAttrs: attrs.length ? ' ' + attrs.join(' ') : '' };
}

export function renderInline(text, options = {}) {
  const tokens = [];
  const input = String(text ?? '').replaceAll('\u0000', '\uFFFD');
  const stash = html => {
    tokens.push(html);
    return '\u0000' + (tokens.length - 1) + '\u0000';
  };

  let plain = input.replace(/(!?)\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"([^"\n]*)")?\)|\x60([^\x60\n]+)\x60|<kbd>([^<\n]{1,40})<\/kbd>|\[\[([^\]\n]{1,40})\]\]/g,
    (match, image, label, href, title, code, key, bracketKey) => {
      if (code !== undefined) return stash('<code>' + escapeHtml(code) + '</code>');
      if (key !== undefined || bracketKey !== undefined) {
        return stash('<kbd>' + escapeHtml(key ?? bracketKey) + '</kbd>');
      }
      if (!image) {
        const safe = sanitizeUrl(href);
        const labelHtml = renderInline(label, options);
        if (!safe) return stash(labelHtml);
        const titleAttr = title ? ' title="' + escapeHtml(title) + '"' : '';
        const external = /^(?:https?:)?\/\//i.test(safe) ? ' target="_blank" rel="noopener noreferrer"' : '';
        return stash('<a href="' + escapeHtml(safe) + '"' + titleAttr + external + '>' + labelHtml + '</a>');
      }
      const { alt, extraAttrs } = parseImageAlt(label);
      const safe = sanitizeUrl(options.resolveAsset?.(href) ?? href, { allowImages: true });
      if (!safe) return stash(escapeHtml(alt));
      return stash('<img src="' + escapeHtml(safe) + '" alt="' + escapeHtml(alt) + '" loading="lazy"' + extraAttrs + '>');
    });

  plain = escapeHtml(plain);
  plain = plain.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
  plain = plain.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  plain = plain.replace(/\*\*([^*\n]+)\*\*|__([^_\n]+)__/g, (_, a, b) => '<strong>' + (a ?? b) + '</strong>');
  plain = plain.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)|(^|[^_\w])_([^_\n]+)_(?!_)/g, (_, p1, a, p2, b) => (p1 ?? p2 ?? '') + '<em>' + (a ?? b) + '</em>');
  plain = plain.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  return plain.replace(/\u0000(\d+)\u0000/g, (_, idx) => tokens[Number(idx)]);
}

function isTableSeparator(line) {
  const trimmed = line.trim();
  if (!trimmed.includes('|')) return false;
  const cells = splitTableRow(trimmed);
  return cells.length > 0 && cells.every(cell => /^:?-{2,}:?$/.test(cell));
}

function splitTableRow(line) {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1);
  return trimmed.split('|').map(cell => cell.trim());
}

function parseTableAlignments(line) {
  return splitTableRow(line).map(cell => {
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) return 'center';
    if (right) return 'right';
    return 'left';
  });
}

function renderKpiBlock(lines, options) {
  const cards = [];
  for (const raw of lines) {
    const trimmed = raw.trim().replace(/^[-*]\s+/, '');
    if (!trimmed) continue;
    const parts = trimmed.split('|').map(p => p.trim());
    const value = renderInline(parts[0] || '', options);
    const label = parts[1] ? renderInline(parts[1], options) : '';
    const detail = parts[2] ? renderInline(parts[2], options) : '';
    cards.push(
      `<div class="md-kpi-card"><div class="md-kpi-value">${value}</div>${label ? `<div class="md-kpi-label">${label}</div>` : ''}${detail ? `<div class="md-kpi-detail">${detail}</div>` : ''}</div>`
    );
  }
  return `<div class="md-kpi-grid">${cards.join('')}</div>`;
}

export function renderMarkdown(source, options = {}) {
  const state = options._stepState || { count: 0 };
  const lines = String(source ?? '').replace(/\r\n?/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  function stepAttr() {
    return state.count > 0 ? ` data-step="${state.count}"` : '';
  }

  function wrapStep(html) {
    if (state.count === 0) return html;
    return html.replace(/^<([a-zA-Z0-9-]+)/, `<$1 data-step="${state.count}"`);
  }

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (pausePattern.test(trimmed)) {
      state.count += 1;
      i += 1;
      continue;
    }

    if (trimmed.startsWith('<!--')) {
      while (i < lines.length && !lines[i].includes('-->')) i += 1;
      i += 1;
      continue;
    }

    const fenceMatch = trimmed.match(/^(`{3,}|~{3,})(.*)$/);
    if (fenceMatch) {
      const fence = fenceMatch[1];
      const info = fenceMatch[2].trim();
      const langMatch = info.match(/^([a-zA-Z0-9_-]+)?(.*)$/);
      const lang = langMatch?.[1] || '';
      const titleMatch = info.match(/title=(?:"([^"]+)"|'([^']+)')/);
      const title = titleMatch ? (titleMatch[1] || titleMatch[2]) : '';
      const codeLines = [];
      i += 1;
      while (i < lines.length && fenceAt(lines[i], fence)) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      const codeText = codeLines.join('\n');
      const highlighted = highlightCode(codeText, lang);
      const headerLabel = title || lang;
      const headerHtml = headerLabel
        ? `<div class="md-code-head"><span>${escapeHtml(headerLabel)}</span>${title && lang ? `<span>${escapeHtml(lang)}</span>` : ''}</div>`
        : '';
      blocks.push(`<div class="md-code-block"${stepAttr()}>${headerHtml}<pre><code class="lang-${escapeHtml(lang || 'plain')}">${highlighted}</code></pre></div>`);
      continue;
    }

    const containerMatch = trimmed.match(containerPattern);
    if (containerMatch) {
      const kind = containerMatch[1].toLowerCase();
      const label = (containerMatch[2] || '').trim();
      const innerLines = [];
      const containerStep = stepAttr();
      let fence = '';
      let depth = 1;
      i += 1;
      while (i < lines.length && depth > 0) {
        const cur = lines[i].trim();
        const wasFenced = Boolean(fence);
        fence = fenceAt(cur, fence);
        if (wasFenced || fence) {
          innerLines.push(lines[i]);
        } else if (containerPattern.test(cur)) {
          depth += 1;
          innerLines.push(lines[i]);
        } else if (cur === ':::') {
          depth -= 1;
          if (depth > 0) innerLines.push(lines[i]);
        } else {
          innerLines.push(lines[i]);
        }
        i += 1;
      }
      if (kind === 'kpi') {
        blocks.push(wrapStep(renderKpiBlock(innerLines, options)));
      } else if (kind === 'columns' || kind === 'cols') {
        const innerHtml = renderMarkdown(innerLines.join('\n'), { ...options, _stepState: state });
        blocks.push(`<div class="md-columns"${containerStep}>${innerHtml}</div>`);
      } else if (kind === 'col' || kind === 'column') {
        const innerHtml = renderMarkdown(innerLines.join('\n'), { ...options, _stepState: state });
        blocks.push(`<div class="md-col"${containerStep}>${innerHtml}</div>`);
      } else {
        const tone = ['note', 'tip', 'warn', 'warning', 'important', 'card'].includes(kind) ? kind : 'card';
        const heading = label || (tone !== 'card' ? tone.toUpperCase() : '');
        const innerHtml = renderMarkdown(innerLines.join('\n'), { ...options, _stepState: state });
        blocks.push(`<div class="md-callout md-callout-${escapeHtml(tone)}"${containerStep}>${heading ? `<div class="md-callout-title">${renderInline(heading, options)}</div>` : ''}${innerHtml}</div>`);
      }
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      blocks.push(`<h${level}${stepAttr()}>${renderInline(headingMatch[2], options)}</h${level}>`);
      i += 1;
      continue;
    }

    if (/^(?:\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(`<hr${stepAttr()}>`);
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteStep = stepAttr();
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      const alertMatch = quoteLines[0]?.match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/i);
      if (alertMatch) {
        const tone = alertMatch[1].toLowerCase();
        const body = renderMarkdown(quoteLines.slice(1).join('\n'), { ...options, _stepState: state });
        blocks.push(`<div class="md-callout md-callout-${tone}"${quoteStep}><div class="md-callout-title">${escapeHtml(alertMatch[1].toUpperCase())}</div>${body}</div>`);
      } else {
        const body = renderMarkdown(quoteLines.join('\n'), { ...options, _stepState: state });
        blocks.push(`<blockquote${quoteStep}>${body}</blockquote>`);
      }
      continue;
    }

    if (trimmed.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableRow(lines[i]);
      const aligns = parseTableAlignments(lines[i + 1]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      const thead = `<thead><tr>${headers.map((h, idx) => `<th style="text-align:${aligns[idx] || 'left'}">${renderInline(h, options)}</th>`).join('')}</tr></thead>`;
      const tbody = rows.length
        ? `<tbody>${rows.map(row => `<tr>${headers.map((_, idx) => `<td style="text-align:${aligns[idx] || 'left'}">${renderInline(row[idx] ?? '', options)}</td>`).join('')}</tr>`).join('')}</tbody>`
        : '';
      blocks.push(`<div class="md-table-wrap"${stepAttr()}><table>${thead}${tbody}</table></div>`);
      continue;
    }

    const listMatch = line.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
    if (listMatch) {
      const listBlocks = [];
      while (i < lines.length) {
        const cur = lines[i];
        const m = cur.match(/^(\s*)([-*+]|\d+\.)\s+(.*)$/);
        if (!m) break;
        const indent = m[1].length;
        const ordered = /\d+\./.test(m[2]);
        let itemText = m[3];
        let itemStep = state.count;
        if (/<!--\s*\.?(?:step|fragment)\s*-->$/i.test(itemText)) {
          itemText = itemText.replace(/<!--\s*\.?(?:step|fragment)\s*-->$/i, '').trim();
          state.count += 1;
          itemStep = state.count;
        }
        listBlocks.push({ indent, ordered, text: itemText, step: itemStep });
        i += 1;
      }
      blocks.push(renderListItems(listBlocks, options));
      continue;
    }

    const paraLines = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (!curTrim) break;
      if (paraLines.length && (
        /^(?:```|~~~|>|\*{3,}$|_{3,}$|<!--)/.test(curTrim) ||
        /^#{1,6}\s+\S/.test(cur) || containerPattern.test(curTrim)
      )) break;
      if (/^\s*(?:[-*+]|\d+\.)\s+/.test(cur)) break;
      if (curTrim.includes('|') && i + 1 < lines.length && isTableSeparator(lines[i + 1])) break;
      paraLines.push(curTrim);
      i += 1;
    }
    const paraText = paraLines.join(' ');
    const imgOnly = paraText.match(/^!\[([^\]]*)\]\(([^)\s]+(?:\s+"[^"]*")?)\)$/);
    if (imgOnly) {
      blocks.push(`<figure class="md-figure"${stepAttr()}>${renderInline(paraText, options)}</figure>`);
    } else {
      blocks.push(`<p${stepAttr()}>${renderInline(paraText, options)}</p>`);
    }
  }

  return blocks.join('\n');
}

function renderListItems(items, options) {
  let html = '';
  const stack = [];
  for (const item of items) {
    const tag = item.ordered ? 'ol' : 'ul';
    while (stack.length && stack[stack.length - 1].indent > item.indent) {
      const popped = stack.pop();
      html += `</li></${popped.tag}>`;
    }
    if (!stack.length || item.indent > stack[stack.length - 1].indent) {
      html += `<${tag}>`;
      stack.push({ tag, indent: item.indent });
    } else if (stack[stack.length - 1].tag !== tag) {
      const popped = stack.pop();
      html += `</li></${popped.tag}><${tag}>`;
      stack.push({ tag, indent: item.indent });
    } else {
      html += '</li>';
    }
    const task = item.text.match(/^\[([ xX])\]\s+(.*)$/);
    const stepAttr = item.step > 0 ? ` data-step="${item.step}"` : '';
    if (task) {
      const checked = task[1].toLowerCase() === 'x';
      html += `<li class="md-task-item"${stepAttr}><span class="md-checkbox" data-checked="${checked}" aria-hidden="true">${checked ? '✓' : ''}</span><span>${renderInline(task[2], options)}</span>`;
    } else {
      html += `<li${stepAttr}>${renderInline(item.text, options)}`;
    }
  }
  while (stack.length) {
    const popped = stack.pop();
    html += `</li></${popped.tag}>`;
  }
  return html;
}
