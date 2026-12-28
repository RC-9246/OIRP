'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
let JSDOM;
try { ({JSDOM}=require('jsdom')); }
catch (err) { if (err.code!=='MODULE_NOT_FOUND'||!err.message.startsWith("Cannot find module 'jsdom'")) throw err; }
const check=(name,run)=>test(name,{skip:!JSDOM&&'install jsdom@26.1.0 for DOM checks'},run);
require('../web/core.js');
require('../web/reading.js');
require('../web/listening.js');
require('../web/questions.js');

const summary=READING[1].groups.find(g=>g.kind==='summary');
const endings=READING[2].groups.find(g=>g.kind==='endings');
const features=READING[1].groups.find(g=>g.kind==='information');
function setup(t,group=summary,{original=true,answers={},accept=true}={}){
  const {window}=new JSDOM('<main></main>');
  t.after(()=>window.close());
  const root=window.document.querySelector('main'),find=s=>root.querySelector(s);
  const calls=[];
  const batch=entries=>{
    calls.push(entries);
    if(!accept)return false;
    Object.assign(answers,Object.fromEntries(entries));
    return true;
  };
  const render=()=>Questions.render(root,{groups:[group]},answers,(n,v)=>batch([[n,v]]),null,batch,{original});
  render();
  function emit(node,type){return node.dispatchEvent(new window.Event(type,{bubbles:true,cancelable:true}))}
  const key=(node,key)=>{node.focus();node.dispatchEvent(new window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}))};
  const drag=(node,target)=>{
    if(emit(node,'dragstart')){emit(target,'dragover');emit(target,'drop')}
    emit(node,'dragend');
  };
  const cell=n=>find('[data-q="'+n+'"] .q-drop');
  const grip=n=>cell(n).querySelector('.q-grip'),select=n=>cell(n).querySelector('select');
  const chip=i=>root.querySelectorAll('.q-chip')[i];
  const choose=(n,value)=>{select(n).value=value;emit(select(n),'change')};
  return {root,find,calls,answers,render,key,drag,cell,grip,select,chip,choose,emit,window};
}
for(const group of [summary,endings]){
  check(group.kind+' moves replace an occupied slot, preserving originals and committing once',t=>{
    const {drag,chip,cell,grip,calls,select,render,find,answers}=setup(t,group);
    const n=group.items[0].n;
    drag(chip(0),cell(n));drag(chip(1),cell(n+1));
    assert.equal(chip(0).draggable,false);
    assert.equal(select(n+1).querySelector('[value="A"]').disabled,true);
    drag(chip(0),cell(n+2));
    assert.equal(calls.length,2);
    drag(grip(n),cell(n+1));
    assert.deepEqual(calls[2],[[n,''],[n+1,'A']]);
    assert.equal(chip(1).draggable,true);
    render();
    assert.equal(select(n).value,'');assert.equal(select(n+1).value,'A');
    assert.equal(chip(0).draggable,false);
    drag(grip(n+1),find('.q-bank'));
    assert.equal(chip(0).draggable,true);
    assert.deepEqual(answers,{[n]:'',[n+1]:''});
  });
}
check('arrows skip assigned slots, retain focus on a moved token and return to the bank at the edge',t=>{
  const {key,chip,grip,answers,window,select,calls}=setup(t,summary,{answers:{25:'B'}});
  key(chip(0),'ArrowRight');assert.equal(answers[24],'A');
  assert.equal(window.document.activeElement,grip(24));
  key(grip(24),'ArrowDown');assert.deepEqual(answers,{24:'',25:'B',26:'A'});
  assert.equal(window.document.activeElement,grip(26));
  key(grip(26),'ArrowRight');assert.equal(answers[26],'');
  assert.equal(window.document.activeElement,chip(0));
  key(chip(0),'ArrowUp');assert.equal(answers[26],'A');
  key(chip(2),'ArrowRight');assert.equal(answers[24],'C');
  key(chip(3),'ArrowLeft');assert.equal(calls.length,5);
  key(grip(26),'Delete');assert.equal(answers[26],'');
  key(grip(24),'Backspace');assert.equal(answers[24],'');
  key(select(24),'ArrowRight');assert.equal(answers[24],'');
  assert.equal(answers[25],'B');
});
check('a rejected move, expiry and detached token never change a choice, tab stop or feedback',t=>{
  const {select,grip,key,drag,render,cell,chip,calls,answers,choose,find}=setup(t,summary,{answers:{24:'C'},accept:false});
  key(chip(0),'ArrowRight');drag(grip(24),cell(25));choose(24,'B');
  assert.equal(select(24).value,'C');assert.equal(select(25).value,'');
  const old=chip(0);render();key(old,'ArrowRight');
  assert.equal(calls.length,3);
  assert.equal(chip(0).draggable,true);
  assert.deepEqual(answers,{24:'C'});assert.equal(find('[role=status]').textContent,'');
});
check('old duplicates survive a read, can be corrected individually and cannot be multiplied', t=>{
  const {answers,select,chip,choose,key,calls}=setup(t,summary,{answers:{24:'B',25:'B'}});
  assert.equal(calls.length,0);assert.equal(select(24).value,'B');assert.equal(select(25).value,'B');
  choose(26,'B');assert.equal(select(26).value,'');assert.equal(calls.length,0);
  key(select(24),'Delete');assert.equal(chip(1).draggable,false);
  choose(25,'A');assert.equal(chip(1).draggable,true);
  choose(26,'B');assert.deepEqual(answers,{24:'',25:'A',26:'B'});
});
check('explicitly limited banks prevent another copy by dropdown or drag without evicting earlier work',t=>{
  for(const part of [LISTENING[1],LISTENING[2]]){
    const group=part.groups.find(g=>g.instruction.includes('once only'));
    const n=group.items[0].n;
    const {choose,chip,drag,cell,select,answers,key}=setup(t,group,{original:false});
    choose(n,'A');drag(chip(0),cell(n+1));choose(n+2,'A');
    assert.deepEqual(answers,{[n]:'A'});assert.equal(select(n+2).value,'');
    key(select(n),'Backspace');drag(chip(0),cell(n+1));assert.equal(answers[n+1],'A');
  }
});
check('reusable features and unmarked custom v1 banks keep independent repeated choices',t=>{
  for(const group of [features,summary,endings]){
    const {choose,drag,chip,cell,select}=setup(t,group,{original:group===features});
    const n=group.items[0].n;
    choose(n,'A');drag(chip(0),cell(n+1));
    assert.equal(select(n).value,'A');assert.equal(select(n+1).value,'A');
  }
});
check('token order stays stable for annotations and no control uses answer keys',t=>{
  const group={...summary,items:summary.items.map(({n,prompt})=>({n,prompt,get key(){throw Error('answer key read')}}))};
  const words=root=>Array.from(root.querySelectorAll('[data-annotate]'),e=>e.textContent);
  const original=setup(t,group),legacy=setup(t,group,{original:false});
  original.choose(24,'F');
  assert.deepEqual(words(original.root),words(legacy.root));
});
check('letter-only word banks retain v1 note positions, even for empty and restored answers',t=>{
  for(const options of [['A','B','C'],['Paragraph A','Paragraph B','Paragraph C']]){
    const prompt='First answer ___';
    const items=summary.items.map((q,i)=>({...q,prompt:i?q.prompt:prompt}));
    const group={...summary,instruction:'Complete the summary. Use each letter once only.',options,items};
    const {root}=setup(t,group,{original:false,answers:{24:'A'}});
    const blocks=Array.from(root.querySelectorAll('[data-annotate]'),e=>e.textContent);
    assert(blocks.includes('First answer '));assert(!blocks.some(word=>options.includes(word)));
  }
});
