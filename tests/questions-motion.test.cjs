'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
let JSDOM;
try { ({JSDOM} = require('jsdom')); }
catch (err) { if (err.code !== 'MODULE_NOT_FOUND' || !err.message.startsWith("Cannot find module 'jsdom'")) throw err; }
const check = (name, run) => test(name, {skip: !JSDOM && 'install jsdom@26.1.0 for DOM checks'}, run);
require('../web/listening.js');
require('../web/reading.js');
require('../web/questions.js');

function setup(t, batch) {
  const {window} = new JSDOM('<main></main>');
  t.after(() => window.close());
  const root = window.document.querySelector('main');
  const find = selector => root.querySelector(selector);
  const changes = [], activated = [];
  const render = () => Questions.render(root, LISTENING[1], {16:'A',17:'B'},
    (n,v) => changes.push([n,v]), n => activated.push(n), batch);
  render();
  const event = (node, name) => node.dispatchEvent(new window.Event(name, {bubbles:true,cancelable:true}));
  const start = (from, to) => {
    event(from,'dragstart');
    event(to,'dragover');
    return () => { event(to,'drop'); event(from,'dragend'); };
  };
  const slot = n => find('[data-q="'+n+'"] .q-drop');
  const value = n => slot(n).querySelector('select').value;
  return {window,root,find,changes,activated,render,event,start,slot,value};
}

check('a bank copy, swap, move or clear commits exactly once per drop', t => {
  const batches = [];
  const {find,changes,activated,start,slot,value,event} = setup(t, entries => batches.push(entries));
  const grip = n => slot(n).querySelector('.q-grip');
  start(grip(16),slot(17))();
  assert.deepEqual(batches, [[[16,'B'],[17,'A']]]);
  assert.deepEqual([value(16),value(17)], ['B','A']);
  start(grip(17),slot(18))();
  assert.equal(grip(17).hidden,true);
  assert.equal(grip(18).hidden,false);
  start(grip(18),find('.q-bank'))();
  start(find('.q-chip'),slot(17))();
  assert.deepEqual(batches, [[[16,'B'],[17,'A']],[[17,''],[18,'A']],[[18,'']],[[17,'A']]]);
  assert.deepEqual(activated, [17,18,17]);
  assert.deepEqual([value(16),value(17),value(18)], ['B','A','']);
  assert.deepEqual(changes, []);
  const select = slot(17).querySelector('select');
  select.value = 'D';
  event(select,'change');
  assert.deepEqual(changes, [[17,'D']]);
  assert.equal(batches.length,4);
});

check('a rejected drop does not change any answer, focus, active marker or status', t => {
  const batches = [];
  const {window,root,find,changes,activated,start,slot,value} = setup(t, entries => {
    batches.push(entries);
    return false;
  });
  Questions.focus(root,16);
  const focused = window.document.activeElement;
  const drop = start(slot(16).querySelector('.q-grip'),slot(17));
  assert.ok(find('.q-over'));
  drop();
  assert.deepEqual(batches, [[[16,'B'],[17,'A']]]);
  assert.deepEqual(changes, []);
  assert.deepEqual(activated, [16]);
  assert.deepEqual([value(16),value(17)], ['A','B']);
  assert.equal(window.document.activeElement,focused);
  assert.ok(find('[data-q="16"].current'));
  assert.equal(find('.q-over'),null);
  assert.equal(find('.q-sr').textContent,'');
});

check('a drop started in a previous render cannot write into its replacement', t => {
  const batches = [];
  const {find,changes,activated,start,slot,render,value} = setup(t, entries => batches.push(entries));
  const drop = start(slot(16).querySelector('.q-grip'),slot(17));
  render();
  drop();
  assert.deepEqual(batches,[]);
  assert.deepEqual(changes,[]);
  assert.deepEqual(activated,[]);
  assert.deepEqual([value(16),value(17)],['A','B']);
  assert.equal(find('.q-sr').textContent,'');
});

check('removing an entire answer pane invalidates a pending drag', t => {
  const batches = [];
  const {root,activated,start,slot,value} = setup(t, entries => batches.push(entries));
  const drop = start(slot(16).querySelector('.q-grip'),slot(17));
  root.remove();
  drop();
  assert.deepEqual(batches,[]);
  assert.deepEqual(activated,[]);
  assert.deepEqual([value(16),value(17)],['A','B']);
});

check('navigation delegates a bounded destination even for a visible answer, without scrolling on focus alone', t => {
  const {root,find,window} = setup(t);
  Questions.render(root,READING[0],{},()=>{});
  Object.defineProperties(root,{clientHeight:{value:569},scrollHeight:{value:2000}});
  root.getBoundingClientRect = () => ({top:161});
  root.scrollTop = 400;
  const row = n => find('[data-q="'+n+'"]');
  const position = (node,top,height) => {
    node.getBoundingClientRect = () => ({top,bottom:top+height});
  };
  position(row(8),363,36);
  position(row(8).querySelector('input'),369,22);
  position(row(1),-128,175);
  position(row(1).closest('.q-group'),-207,565);
  const heading = row(7).closest('.q-group');
  assert.equal(heading.querySelector('[data-q]'),row(7));
  position(heading,276,580);
  position(row(7),411,36);
  position(row(9),1680,36);
  const calls = [];
  const scroll = (pane,destination) => { assert.equal(root,pane); calls.push(destination); };
  Questions.focus(root,8,scroll);
  assert.equal(window.document.activeElement,row(8).querySelector('input'));
  assert.equal(root.scrollTop,400);
  assert.deepEqual(calls,[606]);
  row(7).querySelector('input').focus();
  assert.deepEqual(calls,[606]);
  Questions.focus(root,7,scroll);
  Questions.focus(root,9,scroll);
  Questions.focus(root,1,scroll);
  assert.deepEqual(calls,[606,513,1431,0]);
  position(row(8).querySelector('input'),375.25,22.375);
  Questions.focus(root,8,scroll);
  assert.equal(calls.at(-1),612.25);
  position(row(8).querySelector('input'),399.25,22.375);
  Questions.focus(root,8,scroll);
  assert.equal(calls.at(-1),600);
  assert.equal(root.scrollTop,400);
});
