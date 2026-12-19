export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const keywordsByLang = {
  js: new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'debugger',
    'default', 'delete', 'do', 'else', 'export', 'extends', 'false', 'finally', 'for',
    'from', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new', 'null', 'of',
    'return', 'static', 'super', 'switch', 'this', 'throw', 'true', 'try', 'typeof',
    'undefined', 'var', 'void', 'while', 'with', 'yield', 'interface', 'type', 'enum', 'as'
  ]),
  py: new Set([
    'and', 'as', 'assert', 'async', 'await', 'break', 'class', 'continue', 'def', 'del',
    'elif', 'else', 'except', 'False', 'finally', 'for', 'from', 'global', 'if', 'import',
    'in', 'is', 'lambda', 'None', 'nonlocal', 'not', 'or', 'pass', 'raise', 'return',
    'True', 'try', 'while', 'with', 'yield', 'match', 'case'
  ]),
  sh: new Set([
    'if', 'then', 'else', 'elif', 'fi', 'for', 'in', 'do', 'done', 'while', 'until',
    'case', 'esac', 'function', 'export', 'local', 'return', 'exit', 'true', 'false',
    'echo', 'cd', 'ls', 'git', 'node', 'python', 'npm', 'curl'
  ]),
  rust: new Set([
    'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else', 'enum',
    'extern', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop', 'match', 'mod',
    'move', 'mut', 'pub', 'ref', 'return', 'self', 'Self', 'static', 'struct', 'super',
    'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while'
  ]),
  go: new Set([
    'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else', 'fallthrough',
    'for', 'func', 'go', 'goto', 'if', 'import', 'interface', 'map', 'package', 'range',
    'return', 'select', 'struct', 'switch', 'type', 'var', 'true', 'false', 'nil'
  ]),
  sql: new Set([
    'SELECT', 'FROM', 'WHERE', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'ON', 'GROUP', 'BY',
    'ORDER', 'LIMIT', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE',
    'TABLE', 'INDEX', 'PRIMARY', 'KEY', 'AND', 'OR', 'NOT', 'NULL', 'AS', 'DISTINCT'
  ])
};

const langAliases = {
  javascript: 'js', mjs: 'js', jsx: 'js', ts: 'js', typescript: 'js', tsx: 'js',
  python: 'py', bash: 'sh', shell: 'sh', zsh: 'sh', powershell: 'sh', ps1: 'sh',
  rs: 'rust', golang: 'go', c: 'rust', cpp: 'rust', java: 'rust'
};

function normalizeLang(lang) {
  const key = String(lang || '').trim().toLowerCase();
  return langAliases[key] || key;
}

function span(cls, text) {
  return `<span class="tok-${cls}">${escapeHtml(text)}</span>`;
}

function highlightMarkup(code) {
  let out = '';
  let i = 0;
  while (i < code.length) {
    if (code.startsWith('<!--', i)) {
      const end = code.indexOf('-->', i + 4);
      const stop = end === -1 ? code.length : end + 3;
      out += span('comment', code.slice(i, stop));
      i = stop;
      continue;
    }
    if (code[i] === '<') {
      const match = code.slice(i).match(/^<\/?([a-zA-Z0-9:-]+)([^>]*)>/);
      if (match) {
        const [full, tag, attrs] = match;
        const prefix = full.startsWith('</') ? '&lt;/' : '&lt;';
        const highlightedAttrs = attrs.replace(/([a-zA-Z0-9:-]+)(\s*=\s*)("[^"]*"|'[^']*')/g, (_, k, eq, v) =>
          `${span('attr', k)}${escapeHtml(eq)}${span('string', v)}`
        );
        out += `${span('punct', prefix)}${span('tag', tag)}${highlightedAttrs}${span('punct', '&gt;')}`;
        i += full.length;
        continue;
      }
    }
    out += escapeHtml(code[i]);
    i += 1;
  }
  return out;
}

export function highlightCode(code, language = '') {
  const source = String(code ?? '');
  const lang = normalizeLang(language);
  if (!lang || lang === 'text' || lang === 'txt' || lang === 'plain' || lang === 'ascii') {
    return escapeHtml(source);
  }
  if (lang === 'html' || lang === 'xml' || lang === 'svg') {
    return highlightMarkup(source);
  }

  const keywords = keywordsByLang[lang] || keywordsByLang.js;
  const hashComment = lang === 'py' || lang === 'sh' || lang === 'yaml' || lang === 'yml' || lang === 'toml';
  const sqlComment = lang === 'sql';
  const isSql = lang === 'sql';
  const isCss = lang === 'css';
  const isJson = lang === 'json';

  let out = '';
  let i = 0;

  while (i < source.length) {
    const ch = source[i];
    const two = source.slice(i, i + 2);

    if ((!hashComment && !sqlComment && two === '//') || (hashComment && ch === '#') || (sqlComment && two === '--')) {
      const end = source.indexOf('\n', i);
      const stop = end === -1 ? source.length : end;
      out += span('comment', source.slice(i, stop));
      i = stop;
      continue;
    }

    if (!hashComment && two === '/*') {
      const end = source.indexOf('*/', i + 2);
      const stop = end === -1 ? source.length : end + 2;
      out += span('comment', source.slice(i, stop));
      i = stop;
      continue;
    }

    if (ch === '"' || ch === "'" || (!isJson && !isSql && ch === '`')) {
      let j = i + 1;
      while (j < source.length) {
        if (source[j] === '\\') {
          j += 2;
          continue;
        }
        if (source[j] === ch) {
          j += 1;
          break;
        }
        if (ch !== '`' && source[j] === '\n') break;
        j += 1;
      }
      const token = source.slice(i, j);
      if (isJson && source.slice(j).match(/^\s*:/)) {
        out += span('attr', token);
      } else {
        out += span('string', token);
      }
      i = j;
      continue;
    }

    if (/[0-9]/.test(ch) && (i === 0 || !/[a-zA-Z0-9_$]/.test(source[i - 1]))) {
      const match = source.slice(i).match(/^(?:0x[0-9a-fA-F_]+|0b[01_]+|[0-9][0-9_]*(?:\.[0-9_]+)?(?:[eE][+-]?[0-9]+)?(?:px|rem|em|vh|vw|%|ms|s)?)/);
      if (match) {
        out += span('number', match[0]);
        i += match[0].length;
        continue;
      }
    }

    if (isCss && ch === '-' && source[i + 1] === '-') {
      const match = source.slice(i).match(/^--[a-zA-Z0-9_-]+/);
      if (match) {
        out += span('attr', match[0]);
        i += match[0].length;
        continue;
      }
    }

    if (/[a-zA-Z_$]/.test(ch)) {
      const match = source.slice(i).match(/^[a-zA-Z_$][a-zA-Z0-9_$-]*/);
      if (match) {
        const word = match[0];
        const lookup = isSql ? word.toUpperCase() : word;
        if (isJson && (word === 'true' || word === 'false' || word === 'null')) {
          out += span('keyword', word);
        } else if (!isJson && !isCss && keywords.has(lookup)) {
          out += span('keyword', word);
        } else if (/^[A-Z][A-Za-z0-9_]*$/.test(word) && !isSql) {
          out += span('type', word);
        } else if (source[i + word.length] === '(') {
          out += span('fn', word);
        } else {
          out += escapeHtml(word);
        }
        i += word.length;
        continue;
      }
    }

    if (/[{}()[\].,:;+\-/*=<>!&|?~^%]/.test(ch)) {
      out += span('punct', ch);
      i += 1;
      continue;
    }

    out += escapeHtml(ch);
    i += 1;
  }

  return out;
}
