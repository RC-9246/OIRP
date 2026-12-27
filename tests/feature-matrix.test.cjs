'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({JSDOM} = require('jsdom')); }
catch (err) { if (err.code !== 'MODULE_NOT_FOUND' || !err.message.startsWith("Cannot find module 'jsdom'")) throw err; }
const check = (name, run) => test(name, {skip: !JSDOM && 'install jsdom@26.1.0 for DOM checks'}, run);
require('../web/listening.js');
require('../web/reading.js');
require('../web/bellhaven.js');
require('../web/questions.js');

const harbour = READING[1].groups.find(g=>g.kind==='features');
function setup(t, group=harbour, answers={}, accept=true) {
  const {window} = new JSDOM('<main></main>');
  t.after(()=>window.close());
  const root = window.document.querySelector('main');
  const find = sel=>root.querySelector(sel);
  const radio = (n,value)=>find('[data-q="'+n+'"] input[value="'+value+'"]');
  const changes = [], activated = [];
  const render = ()=>Questions.render(root,{groups:[group]},answers,(n,v)=>{
    changes.push([n,v]);
    if (!accept) return false;
    answers[n]=v;
  },n=>activated.push(n));
  const key = (key,shiftKey=false)=>window.document.activeElement.dispatchEvent(
    new window.KeyboardEvent('keydown',{key,shiftKey,bubbles:true,cancelable:true}));
  render();
  return {root,find,radio,changes,activated,answers,render,key,document:window.document};
}

check('Harbour matches allow repeated columns, save letters, resume and clear row by row',t=>{
  const {root,radio,changes,activated,answers,render,key,document}=setup(t);
  assert.equal(root.querySelectorAll('.q-match-grid input[type=radio]').length,9);
  assert.equal(root.querySelectorAll('.q-match-key tbody tr').length,3);
  radio(21,'A').closest('label').click();
  radio(21,'A').click();
  radio(21,'C').click();
  radio(22,'C').click();
  assert.deepEqual(changes,[[21,'A'],[21,'C'],[22,'C']]);
  assert.deepEqual(answers,{21:'C',22:'C'});
  assert.deepEqual(activated,[21,22]);
  render();
  Questions.focus(root,21);
  assert.equal(document.activeElement,radio(21,'C'));
  assert.equal(root.querySelector('[aria-current]').textContent,'21');
  assert.equal(key('Delete'),false);
  assert.equal(radio(21,'C').checked,false);
  assert.equal(radio(22,'C').checked,true);
  assert.deepEqual(answers,{21:'',22:'C'});
});

check('Tab crosses cells and rows without choosing a new answer or trapping focus',t=>{
  const {root,radio,changes,document,key}=setup(t,harbour,{21:'B'});
  Questions.focus(root,21);
  assert.equal(key('Tab'),false);
  assert.equal(document.activeElement,radio(21,'C'));
  assert.equal(key('Tab'),false);
  assert.equal(document.activeElement,radio(22,'A'));
  assert.equal(key('Tab',true),false);
  assert.equal(document.activeElement,radio(21,'C'));
  radio(21,'A').focus();
  assert.equal(key('Tab',true),true);
  radio(23,'C').focus();
  assert.equal(key('Tab'),true);
  assert.equal(radio(21,'B').checked,true);
  assert.deepEqual(changes,[]);
});

check('rejected answers and events from a previous render cannot update a new attempt',t=>{
  const {root,radio,render,changes,key}=setup(t,harbour,{21:'B'},false);
  const obsolete=radio(21,'A');
  obsolete.click();
  assert.equal(radio(21,'B').checked,true);
  Questions.focus(root,21);
  key('Backspace');
  assert.equal(radio(21,'B').checked,true);
  render();
  obsolete.click();
  root.remove();
  radio(21,'C').click();
  assert.deepEqual(changes,[[21,'A'],[21,'']]);
});

check('five-column key and prompts retain the bank layout’s annotation order as plain text',t=>{
  const group={...harbour,options:[...harbour.options,'New option','<img src=x>']};
  const {root,find,radio}=setup(t,group);
  assert.equal(root.querySelectorAll('.q-match-grid thead th[scope=col]').length,5);
  assert.equal(find('img,select,.q-bank'),null);
  assert.match(radio(21,'E').getAttribute('aria-label'),/Question 21.*E <img src=x>/);
  const leaves=[...root.querySelectorAll('[data-annotate]')];
  assert.ok(leaves.every(el=>!el.childElementCount));
  assert.deepEqual(leaves.map(el=>el.textContent),
    [group.instruction, group.title, ...group.options, ...group.items.map(q=>q.prompt)]);
});

check('Bellhaven, gaps, item-level choices and other matching types keep their original controls',t=>{
  const pilot=Bellhaven({listening:LISTENING}).reading[0].groups[0];
  assert.equal(pilot.kind,'features');
  assert.ok(pilot.options.length>5);
  const overrides=harbour.items.map(q=>({...q,options:harbour.options}));
  for (const group of [pilot,{...harbour,items:[{n:1,prompt:'Place ___ here'}]},
    {...harbour,options:undefined,items:overrides},{...harbour,kind:'headings'}]) {
    const {find,root}=setup(t,group);
    assert.equal(find('.q-match'),null);
    assert.equal(root.querySelectorAll('select').length,group.items.length);
    if (group.options) assert.ok(find('.q-bank'));
  }
});
