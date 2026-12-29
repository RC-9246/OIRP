/*
 * OIRP question panes. The grouping of answer ranges, verdict choices and
 * choose-N limit follow aknahin/ielts-on-computer components/questions/GroupView.tsx
 * (2026 Asrafuzzaman Khan Nahin, see licenses/ielts-on-computer-MIT.txt).
 * This native DOM renderer also supports tables, diagrams and movable answers.
 */
(() => {
  'use strict';
  const panes = new WeakMap();
  // A bank choice keeps its original word offsets even when its visible text
  // moves. The source is a size-preserving placeholder until the choice returns.
  const placedLabels = new WeakMap();
  const annotationTarget = block => placedLabels.get(block) || block;
  const roman = 'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii xxiv xxv xxvi'.split(' ');
  const verdicts = {tfng: ['TRUE', 'FALSE', 'NOT GIVEN'], ynng: ['YES', 'NO', 'NOT GIVEN']};
  const code = (kind, index) => kind === 'headings' ? roman[index] : String.fromCharCode(65 + index);
  let serial = 0;

  // Fixed, original figures. Keep exact text and number checks so that a supplied
  // paper with a different legend or numbering is displayed as its author wrote it.
  const parkText = "                   RIVER                    N\n  ~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~~     ↑\n       [A]        JETTY         [B]\n        |           |            |\n  ------+-----------+------------+------\n        |           |            |\n       [C]        LAWN          [D]\n        |           |            |\n  ------+-----------+------------+------\n        |           |            |\n       [E]         [F]          [G]\n        |           |            |\n  ------+-----------+------------+------\n       [H]       MAIN GATE     OFFICE\n                  You are here";
  const recorderText = "            toothed wheel\n                ╭─○─╮\n         4 ───► │   │       pen\n                │   │        ↓\n                │ [ 5 ]   ╭──┬────╮\n                │         │  6    │ ↻\n  water  ~~~[float]~~~    ╰───────╯\n             well          paper on\n                         outer surface";

  function drawing(doc, group) {
    const numbers = group.items.map(q=>q.n).join(',');
    const park = group.kind === 'map' && group.figure === parkText && numbers === '16,17,18,19,20';
    const recorder = group.kind === 'diagram' && group.figure === recorderText && numbers === '4,5,6';
    if (!park && !recorder) return null;

    // Only static geometry and literal labels become SVG elements. The supplied
    // text is retained as the accessible alternative, never interpreted as markup.
    const ns = 'http://www.w3.org/2000/svg';
    const svg = doc.createElementNS(ns,'svg');
    svg.setAttribute('role','img');
    const description = park
      ? 'North is up. Three vertical paths are crossed by three horizontal paths. From north to south the rows are A, jetty, B; C, lawn, D; E, F, G; H, main gate, office.'
      : '4 rises from the float, goes over the toothed wheel and descends to 5. The pen touches the paper on the rotating part marked 6.';
    svg.setAttribute('aria-label',description+'\n'+group.figure);
    svg.setAttribute('viewBox', park ? '0 0 490 360' : '0 0 490 278');
    svg.setAttribute('stroke-linecap','round');
    svg.setAttribute('stroke-linejoin','round');
    svg.setAttribute('stroke-width','1.7');
    svg.setAttribute('stroke','currentColor');
    svg.setAttribute('fill','none');
    function shape(tag, attrs) {
      const node = doc.createElementNS(ns,tag);
      for (const [key,value] of Object.entries(attrs)) node.setAttribute(key,value);
      svg.append(node);
      return node;
    }
    const path = (d, extra={}) => shape('path',{d, ...extra});
    const rect = (x,y,width,height,rx,cls) => shape('rect',{x,y,width,height,rx,class:cls});
    const label = (x,y,value,bold=false) => {
      const node = shape('text',{x,y,dy:'0.34em','text-anchor':'middle',
        'font-size':bold?18:16, 'font-weight':bold?700:400,fill:'currentColor',stroke:'none'});
      node.textContent = value;
    };
    const badge = (x,y,value) => {
      shape('circle',{cx:x,cy:y,r:15,class:'q-fg-paper'});
      label(x,y,value,true);
    };

    if (park) {
      // Crossings lie between the rows of sites. Keep the routes continuous.
      const roads = 'M86 60V318 M232 45V318 M378 60V318 M24 103H438 M24 189H438 M24 275H438';
      path(roads,{'stroke-width':12,opacity:0.7});
      path(roads,{'stroke-width':9,class:'q-fg-road'});
      rect(1,1,488,32,0,'q-fg-water');
      for (const start of [14,279]) {
        for (const y of [11,22]) path('M'+start+' '+y+' q10 -6 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0',
          {'stroke-width':1.1,opacity:0.58});
      }
      rect(198,113,68,66,3,'q-fg-grass');
      label(232,146,'Lawn');
      rect(223,16,18,31,1,'q-fg-paper');
      path('M224 24H240 M224 31H240 M224 38H240');
      label(197,60,'Jetty');
      label(195,16,'River');
      path('M456 97V65 M448 79L456 65L464 79',{'stroke-width':2.5});
      label(456,51,'N',true);
      rect(340,302,76,32,2,'q-fg-paper');
      label(378,318,'Office');
      rect(173,302,118,30,1,'q-fg-paper');
      path('M173 297V336 M291 297V336',{'stroke-width':3});
      label(232,318,'Main gate');
      label(232,346,'You are here');
      for (const [i,[x,y]] of [[86,60],[378,60],[86,146],[378,146],
        [86,232],[232,232],[378,232],[86,318]].entries()) badge(x,y,code('map',i));
    } else {
      // Schematic cross section. Labels 4–6 identify the parts to be named,
      // with no answer keys in the graphic or its alternative text.
      rect(29,205,151,32,0,'q-fg-water');
      path('M29 149V238H180V180 M29 205q9 -5 19 0t19 0t19 0t19 0t19 0t19 0t19 0t18 0');
      label(54,182,'water');
      label(105,255,'well');
      rect(65,193,80,25,11,'q-fg-paper');
      label(105,205,'float');
      const cx=140, cy=72;
      shape('circle',{cx,cy,r:30,class:'q-fg-paper','stroke-width':5,'stroke-linecap':'butt','stroke-dasharray':'4 4.57'});
      shape('circle',{cx,cy,r:27});
      for (const angle of [0,60,120]) {
        path('M114 72H166',{transform:'rotate('+angle+' 140 72)'});
      }
      shape('circle',{cx,cy,r:6,class:'q-fg-paper'});
      label(140,17,'toothed wheel');
      path('M105 193V72a35 35 0 0 1 70 0v53',{'stroke-width':3.3,'stroke-dasharray':'4 4.7'});
      path('M50 117H96 M87 111L96 117L87 123');
      badge(34,117,'4');
      rect(154,125,42,47,4,'q-fg-metal');
      badge(175,148,'5');
      path('M146 72H325V93 M298 93H380 M298 93l8 -5 M298 93l8 5 M380 93l-8 -5 M380 93l-8 5');
      label(341,50,'pen');
      path('M341 61V83 M337 76L341 83L345 76');
      path('M262 126H441a12 43 0 0 1 0 86H262a12 43 0 0 1 0 -86Z',{class:'q-fg-paper'});
      shape('ellipse',{cx:441,cy:169,rx:12,ry:43,class:'q-fg-metal'});
      path('M262 126a12 43 0 0 0 0 86 M273 126a12 43 0 0 0 0 86 M398 126a12 43 0 0 0 0 86',
        {opacity:.65,'stroke-width':1.1});
      path('M267 146H430 M263 192H431 M293 126V212 M317 126V212 M341 126V212 M365 126V212',
        {opacity:.24,'stroke-width':1});
      path('M338 93h6v32l-3 9-3-9Z',{class:'q-fg-paper'});
      path('M341 134l-13 11 5 5-15 4 2 10-31 8 6 7-7 8 13 9-7 12');
      badge(361,170,'6');
      path('M460 146q16 23 0 46 M469 188l-9 4 -1 -10 M310 239l-6 -22 M298 224l6 -7 8 5');
      label(343,251,'paper on outer surface');
    }
    const wrapper = doc.createElement('div');
    wrapper.className = 'q-image q-illustration';
    wrapper.append(svg);
    return wrapper;
  }


  function mark(root, n) {
    const state = panes.get(root);
    n = Number(n);
    const target = state?.questions.get(n);
    if (!target) return false;
    const previous = state.questions.get(state.active);
    if (previous) {
      previous.row.classList.remove('current');
      previous.marker.classList.remove('current');
      previous.marker.removeAttribute('aria-current');
    }
    state.active = n;
    target.row.classList.add('current');
    target.marker.classList.add('current');
    target.marker.setAttribute('aria-current', 'true');
    return true;
  }

  function focus(root, n, scrollTo, keepFocus = false) {
    const state = panes.get(root);
    n = Number(n);
    const target = state?.questions.get(n);
    if (!target) return false;
    const control = target.row.querySelector('input:checked') || target.row.querySelector('input,select');
    if (!control) return false;
    state.activate(n);
    if (!keepFocus) control.focus({preventScroll:true});
    // Restrict all movements to the answer pane and (for wide tables) its
    // horizontal scroller. The passage, toolbar and question strip stay put.
    if (root.clientHeight) {
      const section = target.row.closest('.q-group');
      const pane = root.getBoundingClientRect();
      const top = pane.top + 12;
      const bottom = pane.top + root.clientHeight - Math.min(64,root.clientHeight/4);
      const row = target.row.getBoundingClientRect();
      const start = section.getBoundingClientRect().top;
      const showHeading = section.querySelector('[data-q]') === target.row && row.bottom - start <= bottom - top;
      const box = row.bottom - row.top > bottom - top ? control.getBoundingClientRect() : row;
      const first = showHeading ? start : box.top;
      if (scrollTo) {
        // A direct jump also aligns an already visible question. Keep the
        // group heading with its first answer, and leave a focused field's
        // border visible at the top. Tab navigation skips this path.
        const field = control.getBoundingClientRect();
        const atStart = showHeading && section === root.querySelector('.q-group');
        // Fractional baselines and text size change the first-line offset.
        // Keep the prompt visible when the blank wraps onto a later line.
        const inline = !showHeading && control.classList.contains('q-input') &&
          field.top >= row.top && field.top - row.top < field.bottom - field.top;
        let y = atStart ? 0 : root.scrollTop + (inline ? field.top : first) - pane.top - 2;
        const bank = section.querySelector('.q-bank-list');
        if (bank && control.tagName === 'SELECT') {
          // If the full heading cannot fit, prefer the list and the answer.
          // For a very tall list retain as much as fits above the current row.
          // In compact mode the arrows are docked outside the scroll pane.
          const arrows = root.closest('#exam')?.querySelector('.arrows')?.getBoundingClientRect();
          const floor = Math.min(pane.top + root.clientHeight,
            arrows?.top > pane.top && arrows.left < field.right ? arrows.top : Infinity) - 8;
          const list = bank.getBoundingClientRect();
          const end = box.bottom - box.top <= floor - pane.top - 4 ? box.bottom : field.bottom;
          if (list.top < field.top && (!showHeading || end + root.scrollTop - y > floor)) {
            const anchor = Math.max(list.top - 4, end - (floor - pane.top));
            y = root.scrollTop + Math.min(anchor, field.top - 3) - pane.top;
          } else if (list.top >= field.bottom) {
            // Text tokens come after their blanks. Retain the whole prompt
            // when there is room, and never scroll beyond the focused answer.
            const need = root.scrollTop + list.bottom - (pane.top + root.clientHeight - 4);
            const latest = root.scrollTop + Math.min(box.top,field.top) - pane.top - 2;
            y = Math.max(y,Math.min(need,latest));
          }
        }
        scrollTo(root, Math.max(0, Math.min(y, root.scrollHeight - root.clientHeight)));
      } else if (first < top || showHeading && box.bottom > bottom) {
        root.scrollTop = Math.max(0, root.scrollTop + first - top);
      } else if (box.bottom > bottom) root.scrollTop += box.bottom - bottom;
    }
    revealColumn(control);
    return true;
  }

  // A table can be wider than the answers pane. Align its own scroller
  // without focusing the control or moving the passage or question strip.
  function revealColumn(control) {
    const table = control.closest('.q-table-wrap');
    if (!table || table.scrollWidth <= table.clientWidth) return false;
    const previous = table.scrollLeft;
    const left = table.getBoundingClientRect().left + table.clientLeft;
    const right = left + table.clientWidth, field = control.getBoundingClientRect();
    if (field.left < left) table.scrollLeft -= Math.ceil(left - field.left + 4);
    else if (field.right > right) table.scrollLeft += Math.ceil(field.right - right + 4);
    return table.scrollLeft !== previous;
  }

  function render(root, part, responses, onChange, onActive, changeBatch, {original=false,legacy=false}={}) {
    const doc = root.ownerDocument;
    const id = ++serial;
    const container = el('div', 'q-sheet');
    const state = {
      questions: new Map(), active: null,
      activate(n) {
        if (state.active !== n && mark(root, n)) onActive?.(n);
      }
    };
    panes.set(root, state);
    const mounted = () => container.isConnected && container.parentNode === root && panes.get(root) === state;

    function el(tag, cls, value) {
      const node = doc.createElement(tag);
      if (cls) node.className = cls;
      if (value !== undefined) node.textContent = value;
      return node;
    }
    // The host replaces just these text leaves with stable annotation tokens.
    function text(value, tag = 'span', cls = '') {
      const node = el(tag, cls, value);
      node.dataset.annotate = '';
      return node;
    }
    function instruction(value) {
      const paragraph = el('p','q-instruction');
      const keywords = /\b((?:NO MORE THAN )?(?:ONE|TWO|THREE|FOUR|FIVE)(?: WORDS?)?(?: (?:(?:AND\/)?OR|AND) A NUMBER)?(?: ONLY)?|TRUE|FALSE|NOT GIVEN|YES|NO)\b/g;
      // Split only at explicit words. Each leaf stays eligible for tokenization.
      value.split(keywords).forEach((piece,i)=>{
        if (piece) paragraph.append(text(piece,i%2?'strong':'span'));
      });
      return paragraph;
    }
    function identify(row, items, markers) {
      row.dataset.q = items[0].n;
      for (const [i, {n}] of items.entries()) {
        const marker = markers[i];
        if (i) marker.dataset.q = n;
        if (items.length > 1) marker.addEventListener('click', () => state.activate(n));
        state.questions.set(n, {row, marker});
      }
      const activate = () => {
        if (state.questions.get(state.active)?.row !== row) state.activate(items[0].n);
      };
      row.addEventListener('focusin', activate);
      row.addEventListener('click', activate);
    }

    function multipleChoice(section, g, items) {
      const multi = g.kind === 'multi', q = items[0], n = q.n;
      const verdict = verdicts[g.kind];
      const prompt = multi ? (g.title || items.map(it => it.prompt).filter(Boolean).join(' ')) : q.prompt;
      const options = verdict || q.options || g.options;
      const row = el('div', 'q-item q-choices');
      row.setAttribute('role', multi ? 'group' : 'radiogroup');
      row.setAttribute('aria-label', (multi ? 'Questions ' + n + '–' + items.at(-1).n : 'Question ' + n) + '. ' + prompt);
      const head = el('div', 'q-head');
      const numbers = items.map(item => el('span','q-no',item.n));
      const index = el('span','q-index');
      numbers.forEach((marker,i) => { if (i) index.append('–'); index.append(marker); });
      identify(row, items, numbers);
      head.append(index, text(prompt,'span','q-stem'));
      const list = el('div','q-choices-list' + (verdict ? ' q-verdict' : ''));
      const widgets = [];
      const clear = el('button','q-clear','Clear');
      clear.type = 'button';
      clear.setAttribute('aria-label', 'Clear answer for question ' + n);
      const note = el('span','q-count');
      note.setAttribute('role', 'status');
      const values = () => widgets.filter(input => input.checked).map(input => input.value);
      const update = () => {
        const chosen = values();
        if (multi) {
          for (const input of widgets) input.disabled = !input.checked && chosen.length >= g.pick;
          note.textContent = chosen.length + ' of ' + g.pick + ' selected';
        } else clear.hidden = !chosen.length;
      };
      function reset() {
        for (const input of widgets) input.checked = false;
        onChange(n, multi ? [] : '');
        update();
        widgets[0].focus({preventScroll:true});
      }
      clear.addEventListener('click', reset);
      for (const [i, label] of options.entries()) {
        const value = verdict ? label : code(g.kind, i);
        const line = el('label', 'q-choice');
        const input = el('input');
        input.type = multi ? 'checkbox' : 'radio';
        input.name = 'oirp-' + id + '-' + n;
        input.value = value;
        input.checked = multi ? Array.isArray(responses[n]) && responses[n].includes(value) : responses[n] === value;
        input.autocomplete = 'off';
        line.append(input);
        if (!verdict && label !== value) line.append(el('b','q-letter',value));
        line.append(text(label));
        widgets.push(input);
        list.append(line);
        input.addEventListener('change', () => {
          if (multi && values().length > g.pick) {
            input.checked = false;
            note.textContent = 'Choose up to ' + g.pick + '. Deselect an answer to change it.';
            return;
          }
          onChange(n, multi ? values() : value);
          update();
        });
        input.addEventListener('keydown', event => {
          if (event.key !== 'Delete' && event.key !== 'Backspace') return;
          event.preventDefault();
          // Native checkboxes toggle with Space. Delete must not remove a choice.
          if (!multi) reset();
        });
      }
      if (!multi) head.append(clear);
      row.append(head, list);
      if (multi) row.append(note);
      update();
      section.append(row);
    }

    // A drag is valid only for the local option bank that initiated it. Text or
    // files from the desktop and selections from other groups never become answers.
    function makeBank(section, g) {
      const codes = g.options.map((_, i) => code(g.kind, i));
      const shortLabels = g.options.every((label,i) => label === codes[i] || label === 'Paragraph ' + codes[i]);
      // Only the original papers or an explicit final author instruction opt
      // in. Neither the paper ID nor the correct answers determine availability.
      const explicit = !legacy && globalThis.Core?.singleUse?.(g);
      const tokens = !legacy && (original || explicit) && ['summary','endings'].includes(g.kind);
      const once = tokens || explicit || (!legacy && original && g.kind === 'headings');
      const bank = el('div', 'q-bank' + (shortLabels ? ' q-bank-short' : ''));
      const list = el('div','q-bank-list');
      const slots = new Map(), assigned = new Map(), sources = new Map();
      const status = el('span','q-sr');
      status.setAttribute('role','status');
      const hint = el('div','q-hint',tokens ?
        'Drag a choice or focus it and use the arrow keys. Delete returns it to the list.' :
        'Drag an option to a box or use the drop-down list.');
      if (tokens) {
        section.classList.add('q-tokens');
        hint.classList.add('q-sr');
      }
      bank.append(hint,list,status);
      section.append(bank);
      let dragged = null;
      function stop() {
        dragged = null;
        section.querySelectorAll('.q-over,.q-dragging').forEach(node => node.classList.remove('q-over','q-dragging'));
      }
      const used = value => once && value && [...assigned.values()].includes(value);
      function moveLabel(source,value) {
        const label = source.querySelector('[data-annotate]');
        if (!label) return;
        const owner = [...assigned].find(([,choice]) => choice === value);
        let current = placedLabels.get(label);
        if (!owner) {
          if (current) {
            label.replaceChildren(...current.childNodes);
            placedLabels.delete(label);
          }
          return;
        }
        const grip = slots.get(owner[0]).parentElement.querySelector('.q-grip');
        if (!current) {
          current = el('span','q-placed');
          const copy = label.textContent;
          current.append(...label.childNodes);
          label.textContent = copy;
          placedLabels.set(label,current);
        }
        if (current.parentElement !== grip) grip.replaceChildren(current);
      }
      function refresh() {
        if (!once) return;
        const taken = new Set(assigned.values());
        for (const [value,node] of sources) {
          const free = !taken.has(value);
          node.draggable = free;
          node.classList.toggle('q-used',!free);
          if (tokens) {
            node.tabIndex = free ? 0 : -1;
            moveLabel(node,value);
          }
          node.setAttribute('aria-disabled',String(!free));
        }
        for (const [n,select] of slots) {
          for (const opt of select.options) {
            opt.disabled = Boolean(opt.value && assigned.get(n) !== opt.value && taken.has(opt.value));
          }
        }
      }
      function display(n,value) {
        const control = slots.get(n);
        control.value = value;
        assigned.set(n,control.value);
        const grip = control.parentElement.querySelector('.q-grip');
        grip.hidden = !control.value;
        if (tokens) {
          grip.textContent = control.value ? g.options[codes.indexOf(control.value)] : '';
          grip.setAttribute('aria-label','Question '+n+', '+grip.textContent+'. Arrow keys to move. Delete to return.');
        }
      }
      function place(from,n,value,keyboard=false) {
        if (!mounted() || !value || from === n || (from ? assigned.get(from) !== value : used(value))) return;
        // Commit both changes in one deadline check. Word tokens return
        // displaced choices to the list. The older letter boxes allow swaps.
        const entries = [];
        if (from) entries.push([from, n && !tokens ? assigned.get(n) : '']);
        if (n) entries.push([n, value]);
        if (changeBatch) {
          if (changeBatch(entries) === false) return;
        } else {
          for (const [key,next] of entries) {
            if (!mounted() || onChange(key,next) === false) return;
          }
        }
        if (!mounted()) return;
        for (const [key,next] of entries) display(key,next);
        refresh();
        state.activate(n || from);
        status.textContent = n ? 'Question ' + n + ', ' + value : 'Question ' + from + ' cleared.';
        if (keyboard) {
          const node = n ? slots.get(n).parentElement.querySelector('.q-grip') : sources.get(value);
          // A saved draft may contain the same choice twice. Keep the
          // remaining copy intact and focus the cleared slot in that case.
          (node.tabIndex === 0 ? node : slots.get(from)).focus();
        }
      }
      function keys(node,read) {
        node.tabIndex = 0;
        node.addEventListener('keydown', e => {
          if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
          const {value,from} = read();
          if (!value) return;
          const clear = e.key === 'Delete' || e.key === 'Backspace';
          const reverse = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
          if (!clear && !reverse && e.key !== 'ArrowRight' && e.key !== 'ArrowDown') return;
          e.preventDefault();
          if (clear) {
            if (from) place(from,null,value,true);
            return;
          }
          const order = [...slots.keys()];
          if (reverse) order.reverse();
          const next = order.slice(order.indexOf(from)+1).find(n=>!assigned.get(n));
          if (next || from) place(from,next || null,value,true);
        });
      }
      function source(node, read) {
        node.draggable = true;
        if (tokens) keys(node,read);
        node.addEventListener('dragstart', event => {
          const origin = read();
          if (!mounted() || !origin.value || !node.draggable || (!origin.from && used(origin.value))) {
            stop(); event.preventDefault(); return;
          }
          dragged = origin;
          node.classList.add('q-dragging');
          if (event.dataTransfer) {
            event.dataTransfer.setData('application/x-oirp-answer', dragged.value);
            event.dataTransfer.effectAllowed = dragged.from ? 'move' : 'copy';
          }
        });
        node.addEventListener('dragend',stop);
      }
      function zone(node, n) {
        node.addEventListener('dragover', event => {
          if (!dragged || dragged.from === n) return;
          event.preventDefault();
          if (event.dataTransfer) event.dataTransfer.dropEffect = dragged.from ? 'move' : 'copy';
          node.classList.add('q-over');
        });
        node.addEventListener('dragleave', event => {
          if (!node.contains(event.relatedTarget)) node.classList.remove('q-over');
        });
        node.addEventListener('drop', event => {
          event.preventDefault();
          if (!dragged || dragged.from === n) return;
          const {from,value} = dragged;
          stop();
          place(from,n,value);
        });
      }
      zone(bank, null);
      for (const [i,label] of g.options.entries()) {
        const item = el('div','q-chip');
        if (tokens) {
          if (!shortLabels) item.append(el('b','q-letter',codes[i]));
          item.append(shortLabels ? el('span','',label) : text(label));
          item.setAttribute('aria-label',codes[i]+', '+label+'. Arrow keys to place.');
          item.setAttribute('role','group');
        } else {
          item.append(el('b','q-letter',codes[i]));
          if (!shortLabels) item.append(text(label));
        }
        item.title = tokens ? 'Drag or use the arrow keys' : 'Drag ' + codes[i] + ' to an answer box';
        source(item,() => ({value:codes[i],from:null}));
        sources.set(codes[i],item);
        list.append(item);
      }
      return (select,n) => {
        slots.set(n,select);
        const area = el('span','q-drop');
        const grip = el('span','q-grip',tokens ? '' : '⠿');
        grip.title = tokens ? 'Drag or use the arrow keys. Delete to return.' :
          'Drag to move or swap. Drop back on the list to clear.';
        if (tokens) {
          grip.setAttribute('role','group');
          select.options[0].textContent = String(n);
          for (const opt of select.options) if (opt.value) opt.textContent = opt.title;
          area.append(select,grip);
        } else {
          grip.setAttribute('aria-hidden','true');
          area.append(grip,select);
        }
        source(grip,() => ({from:n, value:assigned.get(n)}));
        zone(area,n);
        display(n,select.value);
        if (slots.size === g.items.length) refresh();
        const commit = next => {
          const before = assigned.get(n);
          if (!mounted() || next === before || used(next) || onChange(n,next) === false || !mounted()) {
            select.value = before;
            return;
          }
          display(n,next);
          refresh();
        };
        select.addEventListener('change', () => commit(select.value));
        select.addEventListener('keydown', e => {
          if (e.isComposing || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
          if (e.key === 'Delete' || e.key === 'Backspace') {
            e.preventDefault(); commit('');
          } else if (tokens && e.key.startsWith('Arrow')) {
            // Only the token itself moves with the arrows. Space still
            // opens the native picker for an empty slot.
            e.preventDefault();
          }
        });
        return area;
      };
    }

    function field(g,q,bank) {
      const options = q.options || g.options;
      const input = el(options?'select':'input', options ? 'q-select' : 'q-input');
      input.setAttribute('aria-label','Question ' + q.n + '. ' + q.prompt.replace('___','blank'));
      input.setAttribute('autocomplete','off');
      input.name = 'oirp-' + id + '-' + q.n;
      if (options) {
        const blank = el('option', '', '—');
        blank.value = '';
        blank.setAttribute('aria-label','No answer');
        input.append(blank);
        for (const [i, label] of options.entries()) {
          const key = code(g.kind, i);
          const full = label === key ? key : key + '  ' + label;
          const item = el('option','', bank ? key : full);
          item.value = key;
          item.setAttribute('aria-label',full);
          item.title = full;
          input.append(item);
        }
        if (!bank) {
          input.classList.add('q-select-wide');
          input.addEventListener('change', () => onChange(q.n, input.value));
        }
      } else {
        input.type = 'text';
        input.placeholder = String(q.n);
        input.setAttribute('autocorrect','off');
        input.setAttribute('autocapitalize','off');
        input.setAttribute('spellcheck','false');
        input.addEventListener('input', () => onChange(q.n, input.value));
        input.addEventListener('drop', e => e.preventDefault());
      }
      input.value = typeof responses[q.n] === 'string' ? responses[q.n] : '';
      return bank ? bank(input,q.n) : input;
    }

    function gap(parent, prompt, control) {
      const [before,after] = prompt.split('___');
      if (before) parent.append(text(before));
      if (after === undefined) parent.append(' ');
      parent.append(control);
      if (after) parent.append(text(after));
    }

    // Short, shared feature lists can be matched one cell at a time.
    // Preserve the old title → option → prompt token order so saved notes
    // and highlights still resolve after updating from the bank layout.
    function featureTable(section,g,range) {
      const letters = g.options.map((_,i)=>code(g.kind,i));
      const short = g.options.every((label,i)=>label===letters[i] || label==='Paragraph '+letters[i]);
      const block = el('div','q-match');
      const legend = el('table','q-match-key');
      legend.setAttribute('aria-label',g.title || 'Options for '+range);
      if (g.title) {
        const title = text(g.title,'th');
        title.colSpan=2;
        legend.createTHead().insertRow().append(title);
      }
      const terms = legend.createTBody();
      for (const [i,label] of g.options.entries()) {
        const item = terms.insertRow();
        const key = el('th','',letters[i]);
        key.scope='row';
        item.append(key,short ? el('td','',label) : text(label,'td'));
      }

      const wrap = el('div','q-table-wrap q-match-frame');
      const table = el('table','q-match-grid');
      table.setAttribute('aria-label',range);
      const header = table.createTHead().insertRow();
      header.insertCell();
      for (const value of letters) {
        const cell=el('th','',value);
        cell.scope='col';
        header.append(cell);
      }
      const rows=table.createTBody(), fields=[];
      for (const {n,prompt} of g.items) {
        const row=rows.insertRow();
        row.className='q-item';
        const marker=el('span','q-no',n);
        const stem=el('th');
        stem.scope='row';
        stem.append(marker,' ',text(prompt));
        row.append(stem);
        identify(row,[{n}],[marker]);

        let selected=responses[n] || '';
        const radios=[];
        function choose(value) {
          if (!mounted()) return;
          if (onChange(n,value)!==false) selected=value;
          for (const radio of radios) radio.checked=radio.value===selected;
        }
        for (const [i,value] of letters.entries()) {
          const label=el('label'), input=el('input');
          input.type='radio';
          input.name='oirp-'+id+'-'+n;
          input.autocomplete='off';
          input.value=value;
          input.checked=value===selected;
          input.setAttribute('aria-label','Question '+n+'. '+prompt+'. '+value+' '+g.options[i]);
          input.title='Delete or Backspace to clear this answer';
          label.append(input);
          row.insertCell().append(label);
          const index=fields.push(input)-1;
          radios.push(input);
          input.addEventListener('change',()=>choose(value));
          input.addEventListener('keydown',event=>{
            if (event.altKey || event.ctrlKey || event.metaKey) return;
            if (event.key==='Delete' || event.key==='Backspace') {
              event.preventDefault();
              choose('');
            } else if (event.key==='Tab') {
              // Arrow keys select a radio; Tab traverses every cell without
              // changing the answer. Native Tab leaves the table at its edges.
              const next=fields[index+(event.shiftKey?-1:1)];
              if (next) { event.preventDefault(); next.focus(); }
            }
          });
        }
      }
      wrap.append(table);
      block.append(legend,wrap);
      section.append(block);
    }

    function completion(section, g) {
      const bank = g.options && makeBank(section, g);
      let area = section;
      if (g.columns) {
        const wrap = el('div','q-table-wrap');
        const table = el('table','q-table');
        const header = table.createTHead().insertRow();
        for (const label of g.columns) {
          const cell = text(label,'th');
          cell.scope = 'col';
          header.append(cell);
        }
        area = table.createTBody();
        wrap.append(table);
        section.append(wrap);
      } else {
        area = el('div','q-lines');
        section.append(area);
      }
      for (const q of g.items) {
        const input = field(g,q,bank);
        // A text blank carries its number inside the box until answered. The
        // input itself then remains the labelled, focusable navigation target.
        const marker = input.tagName==='INPUT' || section.classList.contains('q-tokens') ? input : el('span','q-no',q.n);
        if (g.columns) {
          const row = area.insertRow();
          row.className = 'q-item';
          identify(row,[q],[marker]);
          for (const content of q.row) {
            const cell = row.insertCell();
            if (content.includes('___')) {
              const box = el('span','q-table-answer');
              if (marker !== input) box.append(marker);
              box.append(input);
              gap(cell,content,box);
            } else cell.append(text(content));
          }
        } else {
          const row = el('div','q-item q-line');
          const body = el('div','q-body');
          identify(row,[q],[marker]);
          gap(body,q.prompt,input);
          if (marker !== input) row.append(marker);
          row.append(body);
          area.append(row);
        }
      }
    }

    for (const g of part.groups) {
      const section = el('section','q-group q-kind-' + g.kind);
      const first = g.items[0].n, last = g.items.at(-1).n;
      const range = first === last ? 'Question ' + first : 'Questions ' + first + '–' + last;
      section.setAttribute('aria-label',range);
      section.append(el('h3','q-range',range), instruction(g.instruction));
      const matrix = g.kind==='features' && g.options?.length<=5 &&
        g.items.every(q=>!q.options && !q.prompt.includes('___'));
      if (!matrix && g.title && g.kind !== 'multi') section.append(text(g.title,'h4','q-title'));
      if (g.figure) {
        if (/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(g.figure)) {
          const figure = el('img','q-image');
          figure.alt = g.title || range;
          figure.src = g.figure;
          figure.draggable = false;
          section.append(figure);
        } else section.append(drawing(doc,g) || el('pre','q-figure',g.figure));
      }
      if (matrix) featureTable(section,g,range);
      else if (g.kind === 'multi') multipleChoice(section,g,g.items);
      else if (g.kind === 'single' || verdicts[g.kind]) {
        for (const q of g.items) multipleChoice(section,g,[q]);
      } else completion(section,g);
      container.append(section);
    }
    root.replaceChildren(container);
    // Width follows the longest authored choice. Store in em so that changing
    // text size does not require a second layout pass or a resize listener.
    for (const group of container.querySelectorAll('.q-tokens')) {
      const font = parseFloat(doc.defaultView.getComputedStyle(group).fontSize);
      const width = Math.max(...Array.from(group.querySelectorAll('.q-chip'),el=>el.getBoundingClientRect().width));
      if (font && width) group.style.setProperty('--q-slot',(Math.round(width+1)/font)+'em');
    }
  }

  globalThis.Questions = Object.freeze({render, mark, focus, revealColumn, code, annotationTarget});
})();
