// Colour only. The textarea retains native editing, selection and undo.
export function highlight(source) {
  const escape = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  const paint = (type, text) => '<span class="md-' + type + '">' + text + '</span>';
  let fence = '';
  return source.split('\n').map(line => {
    const safe = escape(line);
    const marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker && !fence) {
      fence = marker[1];
      return paint('mark', safe);
    }
    if (fence) {
      if (line.trim().startsWith(fence) && /^[`~]+$/.test(line.trim())) {
        fence = '';
        return paint('mark', safe);
      }
      return paint('literal', safe);
    }
    if (/^\s*#{1,6}\s/.test(line)) return paint('heading', safe);
    if (/^\s*(?:---$|:::|\|\|\||<!--|\?\?\?)/.test(line)) return paint('mark',safe);
    if (line.length > 2000) return safe;
    return safe.replace(/^\s*(?:[-+*]|\d+\.|&gt;)\s|`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|!?\[[^\[\]]*\]\([^)]*\)|\[\[[^\]]+\]\]/g,
      token => paint(token.startsWith('`') ? 'literal' : 'mark', token));
  }).join('\n');
}

export function mountAuthoring(root, editor, signal) {
  const find = name => root.querySelector('[data-slides-' + name + ']');
  const layer = find('syntax');
  const divider = find('divider');
  const toolbar = root.querySelector('.md-slides-toolbar');
  let previous, composing = false;
  function align() {
    layer.scrollTop = editor.scrollTop;
    layer.scrollLeft = editor.scrollLeft;
  }
  function selection() {
    const selected = editor.selectionStart !== editor.selectionEnd;
    if (toolbar.classList.contains('has-selection') === selected) return;
    toolbar.classList.toggle('has-selection',selected);
    toolbar.setAttribute('aria-label', selected ? 'Format selected text' : 'Insert slide blocks');
  }
  function refresh() {
    selection();
    const value = editor.value;
    if (value === previous) return;
    previous = value;
    // Large decks and embedded image data stay in the native editor.
    const active = !!value && value.length <= 48000 && !composing;
    editor.classList.toggle('syntax-on', active);
    layer.innerHTML = active ? highlight(value) + '\n' : '';
    align();
  }
  editor.addEventListener('scroll', align, {signal});
  editor.addEventListener('input',refresh,{signal});
  editor.addEventListener('selectionchange',selection,{signal});
  editor.addEventListener('select',selection,{signal});
  for (const type of ['compositionstart','compositionend']) {
    editor.addEventListener(type, () => {
      composing = type === 'compositionstart';
      previous = undefined;
      refresh();
    }, {signal});
  }
  const resize = new ResizeObserver(() => {
    layer.style.width = editor.clientWidth + 'px';
    align();
  });
  resize.observe(editor);
  signal.addEventListener('abort',()=>resize.disconnect(),{once:true});

  function format(kind) {
    const start = editor.selectionStart, end = editor.selectionEnd;
    if (start === end) return;
    const text = editor.value.slice(start,end);
    const [left,right] = {bold:['**','**'],italic:['*','*'],code:['`','`'],link:['[','](https://)']}[kind];
    const remove = kind !== 'link' && text.startsWith(left) && text.endsWith(right) && text.length > left.length*2;
    const next = remove ? text.slice(left.length,-right.length) : left + text + right;
    editor.focus();
    if (!document.execCommand('insertText',false,next)) {
      editor.setRangeText(next,start,end,'end');
      editor.dispatchEvent(new Event('input',{bubbles:true}));
    }
    const finish = start + next.length;
    if (kind === 'link') editor.setSelectionRange(finish-9,finish-1);
    else editor.setSelectionRange(start,finish);
    refresh();
  }
  toolbar.querySelectorAll('[data-format]').forEach(button => {
    button.addEventListener('mousedown',e=>e.preventDefault(),{signal});
    button.addEventListener('click',()=>format(button.dataset.format),{signal});
  });
  editor.addEventListener('keydown',e=>{
    if (!(e.ctrlKey || e.metaKey) || e.altKey || e.isComposing || editor.selectionStart === editor.selectionEnd) return;
    const kind = {b:'bold',i:'italic',k:'link'}[e.key.toLowerCase()];
    if (kind) { e.preventDefault(); format(kind); }
  },{signal});

  let percent = 41, bounds;
  function setSplit(value) {
    percent = Math.max(30,Math.min(70,Math.round(value)));
    root.style.setProperty('--write-size',percent + 'fr');
    root.style.setProperty('--preview-size',(100-percent) + 'fr');
    divider.setAttribute('aria-valuenow',percent);
    divider.setAttribute('aria-valuetext',percent + '% requested for editor');
  }
  divider.addEventListener('pointerdown',e=>{
    if (e.button !== 0) return;
    divider.setPointerCapture(e.pointerId);
    const left = find('editor-pane').getBoundingClientRect().left;
    bounds = {left,width:find('stage-pane').getBoundingClientRect().right-left};
  },{signal});
  divider.addEventListener('pointermove',e=>{
    if (bounds && divider.hasPointerCapture(e.pointerId)) setSplit(100*(e.clientX-bounds.left)/bounds.width);
  },{signal});
  divider.addEventListener('lostpointercapture',()=>{ bounds=null; },{signal});
  divider.addEventListener('dblclick',()=>setSplit(41),{signal});
  divider.addEventListener('keydown',e=>{
    const value = {ArrowLeft:percent-2,ArrowRight:percent+2,Home:30,End:70,Enter:41}[e.key];
    if (typeof value === 'number') {e.preventDefault();setSplit(value);}
  },{signal});
  return refresh;
}
