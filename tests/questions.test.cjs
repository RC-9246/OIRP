'use strict';
// Optional test-only dependency. The application and its native builds do not use jsdom.
// npm install --no-save --ignore-scripts jsdom@26.1.0
const { test } = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { require.resolve('jsdom'); JSDOM = require('jsdom').JSDOM; }
catch (e) { if (e.code !== 'MODULE_NOT_FOUND' || !e.message.startsWith("Cannot find module 'jsdom'")) throw e; }
const domTest = (name, fn) => test(name, {skip: !JSDOM && 'install jsdom@26.1.0 for DOM checks'}, fn);
require('../web/reading.js');
require('../web/listening.js');
require('../web/core.js');
require('../web/questions.js');

function setup(part, answers = {}) {
  const {window} = new JSDOM('<main></main>');
  const document = window.document, root = document.querySelector('main');
  const events = [];
  const render = () => Questions.render(root, part, answers,
    (n, answer) => { answers[n] = answer; }, n => events.push(n));
  render();
  const find = selector => root.querySelector(selector);
  const fire = (element, type, fields) => {
    const event = new window.Event(type, {bubbles:true, cancelable:true});
    Object.assign(event, fields);
    element.dispatchEvent(event);
    return event;
  };
  const send = (sel, text, type = 'input') => {
    const element = find(sel);
    element.focus(); element.value = text; fire(element, type);
  };
  return {root, window, document, find, answers, events, fire, send, render};
}
domTest('all eighty original questions are addressable, focusable and safe to annotate', () => {
  for (const part of [...LISTENING, ...READING]) {
    const {root, document, events, find} = setup(part);
    assert.ok(find('[data-annotate]'));
    for (const span of root.querySelectorAll('[data-annotate]')) {
      assert.equal(span.childElementCount, 0);
      const token = document.createElement('span');
      token.textContent = span.textContent;
      span.replaceChildren(token);
    }
    for (const {n} of part.groups.flatMap(g => g.items)) {
      assert.ok(find('[data-q="'+n+'"]'), 'missing '+n);
      assert.ok(Questions.focus(root,n));
      assert.ok(['INPUT','SELECT'].includes(document.activeElement.tagName), 'no control for '+n);
      assert.equal(events.at(-1),n, 'wrong focus for '+n);
      assert.ok(find('[data-q="'+n+'"].current'), 'active marker for '+n);
    }
    assert.equal(Questions.focus(root,41),false);
  }
});
domTest('fill every original control, remount and score both papers deterministically', () => {
  for (const [parts,type] of [[LISTENING,'listening'],[READING,'reading']]) {
    const answers = {};
    for (const part of parts) {
      const {root,find,fire,render} = setup(part,answers);
      for (const g of part.groups) for (const q of g.items) {
        const n=g.kind==='multi'?g.items[0].n:q.n, key=q.key[0];
        const control=find('[data-q="'+n+'"] input[value="'+key+'"]:not([type="text"])') ||
          find('[data-q="'+n+'"] input[type="text"], [data-q="'+n+'"] select');
        assert.ok(control, 'missing '+q.n);
        if (['checkbox','radio'].includes(control.type)) control.click();
        else { control.value=key; fire(control, control.tagName==='SELECT'?'change':'input'); }
      }
      render();
      for (const input of root.querySelectorAll('input[type="text"], select')) assert.ok(input.value);
      for (const box of root.querySelectorAll('[role="radiogroup"]')) assert.ok(box.querySelector(':checked'));
    }
    assert.equal(Core.score(parts,answers,type,'Academic').raw,40);
  }
});
domTest('form and table have real inputs; no correction, guessing or markup expansion', () => {
  const {find,send,answers,render,root}=setup(LISTENING[0]);
  const first=find('input');
  for (const [attr,value] of Object.entries({spellcheck:'false',autocomplete:'off',autocorrect:'off',autocapitalize:'off'}))
    assert.equal(first.getAttribute(attr),value);
  assert.equal(root.querySelectorAll('table tbody tr').length,5);
  send('input','<i>Keelton</i>'); send('table input','Mill'); render();
  assert.equal(find('input').value,'<i>Keelton</i>');assert.equal(answers[6],'Mill');
  assert.equal(find('i'),null);
});
domTest('choose TWO respects its cap, retains distinct letters and allows a replacement', () => {
  const {root,answers,render}=setup(LISTENING[1]);
  const boxes=[...root.querySelectorAll('input[type=checkbox]')];
  for(const k of [0,2,3])boxes[k].click();
  assert.deepEqual(answers[14],['A','C']);assert.equal(answers[15],undefined);
  assert.equal(boxes[3].checked,false);boxes[0].click();boxes[3].click();
  assert.deepEqual(answers[14],['C','D']);render();
  assert.equal(root.querySelectorAll('input[type=checkbox]:checked').length,2);
});
domTest('native choices can be cleared from the keyboard and a dropdown can return to blank', () => {
  const {find,answers,fire,send}=setup(LISTENING[1]);
  const option=find('input[type=radio]');
  option.click(); assert.equal(answers[11],'A');
  fire(option,'keydown',{key:'Delete'}); assert.equal(answers[11],'');assert.equal(option.checked,false);
  send('select','H','change');assert.equal(answers[16],'H');
  send('select','','change');assert.equal(answers[16],'');
});
domTest('drag from a bank, swap two occupied slots, drop to clear, reject outside data', () => {
  const {find,answers,fire,send}=setup(READING[1]);
  const a=find('[data-q="14"] .q-drop'), b=find('[data-q="15"] .q-drop');
  const bank=find('.q-bank'), first=bank.querySelector('[draggable="true"]');
  const dataTransfer={setData(){},getData(){return 'external';}};
  const drag=(from,to)=>{
    fire(from,'dragstart',{dataTransfer}); fire(to,'dragover',{dataTransfer});
    fire(to,'drop',{dataTransfer});fire(from,'dragend',{dataTransfer});
  };
  fire(a,'drop',{dataTransfer});assert.equal(answers[14],undefined);
  drag(first,a);assert.equal(answers[14],'i');
  send('[data-q="15"] select','ii','change');
  drag(a.querySelector('[draggable="true"]'),b);
  assert.equal(answers[14],'ii');assert.equal(answers[15],'i');
  drag(b.querySelector('[draggable="true"]'),bank);
  assert.equal(answers[15],'');
  drag(first,find('[data-q="18"] .q-drop'));assert.equal(answers[18],undefined);
});
domTest('all imported strings are inert; an item-level select includes full option labels', () => {
  const malicious='<img src=x onerror=alert(1)>';
  const {root,find,answers,send}=setup({groups:[{kind:'select',title:malicious,instruction:malicious,
    figure:'https://invalid.example/foo',items:[{n:1,prompt:malicious+' ___!',options:[malicious,'one & two']}]}]});
  assert.equal(find('img, script, iframe, link, a'),null);
  assert.ok(root.textContent.includes(malicious));assert.ok(find('select').textContent.includes('one & two'));
  send('select','B','change');assert.equal(answers[1],'B');
});
domTest('original map and equipment drawings scale, use no links and preserve a text equivalent', () => {
  for (const [part, labels] of [[LISTENING[1],['A','B','C','D','E','F','G','H','Main gate','Office','Jetty','Lawn','You are here']],
                                  [READING[0],['4','5','6','pen','toothed wheel','float','well']]]) {
    const {find} = setup(part);
    const svg = find('svg[role="img"]');
    assert.ok(svg);
    assert.ok(svg.getAttribute('viewBox'));
    assert.ok(svg.getAttribute('aria-label').includes(part.groups.find(g=>g.figure).figure));
    assert.equal(svg.querySelector('[href], image, use, script, foreignObject'),null);
    for (const label of labels) assert.ok([...svg.querySelectorAll('text')].some(t=>t.textContent === label),label);
    const clone = structuredClone(part);
    clone.groups.find(g=>g.figure).figure += '\nModified legend';
    const other=setup(clone);
    assert.equal(other.find('svg'),null);
    assert.ok(other.find('pre').textContent.endsWith('Modified legend'));
    const renumbered = structuredClone(part);
    renumbered.groups.find(g=>g.figure).items[0].n += 1;
    assert.equal(setup(renumbered).find('svg'),null, 'renumbered items do not get an unrelated drawing');
  }
});
domTest('map geometry agrees with the ranger directions for all five locations', () => {
  const {find} = setup(LISTENING[1]);
  const map = find('svg[role="img"]');
  const point = label => {
    const text = [...map.querySelectorAll('text')].find(t=>t.textContent===label);
    return {x:Number(text.getAttribute('x')),y:Number(text.getAttribute('y'))};
  };
  const [racks,shelter,workshop,hide,water] = LISTENING[1].groups.find(g=>g.kind==='map').items.map(q=>point(q.key[0]));
  const gate=point('Main gate'), office=point('Office'), lawn=point('Lawn'), jetty=point('Jetty');
  assert.ok(gate.x===racks.x && gate.y>racks.y && racks.y>lawn.y);
  assert.ok(shelter.x<lawn.x && shelter.y===lawn.y);
  assert.ok(workshop.x===office.x && workshop.y===racks.y && office.y>workshop.y);
  assert.ok(hide.x>jetty.x && hide.y<lawn.y);
  assert.ok(water.x===hide.x && water.x===workshop.x && water.y===shelter.y && water.x>lawn.x);
  assert.equal(water.y, (hide.y+workshop.y)/2);
});
domTest('each numbered marker in a multi-select range can be activated directly', () => {
  const {find,events}=setup(LISTENING[1]);
  find('[data-q="15"]').click();
  assert.equal(events.at(-1),15);
  find('[data-q="14"] .q-no').click();
  assert.equal(events.at(-1),14);
});
domTest('navigation scrolls just the answer pane, without moving the page', () => {
  const {window,root,find,document}=setup(READING[0]);
  window.HTMLElement.prototype.scrollIntoView=()=>assert.fail('page scroll is not a question-navigation operation');
  Object.defineProperty(root,'clientHeight',{value:425});
  root.getBoundingClientRect=()=>({top:160,bottom:585});
  const q=find('[data-q="8"]');
  q.getBoundingClientRect=()=>({top:700-root.scrollTop,bottom:736-root.scrollTop});
  const input=q.querySelector('input');
  assert.ok(Questions.focus(root,8));
  assert.equal(document.activeElement,input);
  assert.ok(root.scrollTop>0 && q.getBoundingClientRect().bottom<=585);
  const top=root.scrollTop;
  Questions.focus(root,8);
  assert.equal(root.scrollTop,top);
  const first=find('[data-q="1"]');
  first.getBoundingClientRect=()=>({top:280-root.scrollTop,bottom:450-root.scrollTop});
  first.closest('.q-group').getBoundingClientRect=()=>({top:172-root.scrollTop});
  Questions.focus(root,1);
  assert.equal(root.scrollTop,0);
});
domTest('blank numbers are placeholders, never recorded text or duplicated labels', () => {
  for(const part of [...LISTENING,...READING]){
    const {root,find,answers}=setup(part);
    for(const field of root.querySelectorAll('input[type=text]')){
      const row=field.closest('[data-q]');
      assert.equal(field.placeholder,row.dataset.q);
      assert.equal(field.value,'');
      assert.ok(field.getAttribute('aria-label').startsWith('Question '+field.placeholder+'.'));
      assert.equal(row.querySelector('.q-no'),null);
      Questions.focus(root,Number(field.placeholder));
      assert.equal(find('input[aria-current=true]'),field);
    }
    assert.deepEqual(answers,{});
  }
});
domTest('instruction emphasis uses plain annotatable text leaves',()=>{
  for(const [part,expected] of [[READING[0],'NOT GIVEN'],[READING[2],'YES'],[LISTENING[0],'ONE WORD OR A NUMBER']]){
    const {root}=setup(part);
    const instructions=[...root.querySelectorAll('.q-instruction')];
    assert.deepEqual(instructions.map(node=>node.textContent),part.groups.map(g=>g.instruction));
    assert.ok(instructions.some(node=>[...node.querySelectorAll('strong[data-annotate]')].some(strong=>strong.textContent===expected)));
  }
});
