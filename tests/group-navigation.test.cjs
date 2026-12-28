'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
let JSDOM;
try { ({JSDOM} = require('jsdom')); }
catch (e) { if (e.code !== 'MODULE_NOT_FOUND' || !e.message.startsWith("Cannot find module 'jsdom'")) throw e; }
const check = (name, fn) => test(name, {skip:!JSDOM && 'install jsdom for DOM checks'}, fn);

function group(first,pick=2) {
  return {kind:'multi',title:'Which workshops are open?',instruction:'Choose '+pick+' letters.',
    options:['Fans','Radios','Bicycles','Lamps','Jackets','Desks','Watches'],pick,
    items:Array.from({length:pick},(_,i)=>({n:first+i,prompt:'',key:['ABCDEFG'[i]]}))};
}
function blanks(first,last) {
  return {kind:'short',instruction:'Write one word.',
    items:Array.from({length:last-first+1},(_,i)=>({n:first+i,prompt:'Workshop ___',key:['shed']}))};
}
const section = (...groups) => ({title:'Workshop opening times',paragraphs:[{text:'Original trial passage.'}],groups});
const paper = () => [section(group(1),group(3)),section(blanks(5,20)),section(blanks(21,37),group(38,3))];

function start(t,{skill='reading',parts=paper(),snapshot={}}={}) {
  const {window:w}=new JSDOM('<main></main><dialog id="dialog"></dialog><div id="toast"></div>',{runScripts:'outside-only'});
  t.after(()=>w.close());
  const doc=w.document, find=sel=>doc.querySelector(sel), all=sel=>[...doc.querySelectorAll(sel)];
  const dialog=find('dialog');
  dialog.showModal=()=>{dialog.open=true};
  dialog.close=()=>{dialog.open=false};
  w.oirpHost=async()=>true;
  for(const name of ['ui','core','session','words','listening','reading','questions','annotations','exam']){
    w.eval(fs.readFileSync(path.join(__dirname,'../web',name+'.js'),'utf8'));
  }
  const tracks=Array.from({length:4},()=>({duration:450,currentTime:0,paused:true,
    play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true}}));
  const session=Object.assign(w.Session.create(skill,'strict',tracks.map(a=>a.duration)),snapshot);
  let saved;
  w.Exam.start({root:find('main'),session,tracks,tr:en=>en,prefs:{contrast:'normal',font:0},
    paper:{reading:parts,listening:w.LISTENING},save:s=>{saved=structuredClone(s)}});
  const click=sel=>{const button=find(sel);assert.ok(button,sel);button.focus();button.click()};
  const current=()=>find('.navcells [aria-current=true]').textContent;
  return {w,doc,find,all,click,current,session,saved:()=>saved};
}

check('one range per multi group, but a partial choice still counts in the part and review', t=>{
  const {find,all,click,current,session,w}=start(t);
  assert.deepEqual(all('[data-nav]').map(b=>b.textContent),['1–2','3–4']);
  assert.equal(current(),'1–2');
  const boxes=all('input[type=checkbox]');
  boxes[1].click();
  assert.equal(find('[data-nav="1"]').classList.contains('answered'),false);
  boxes[0].click();
  assert.ok(find('[data-nav="1"].answered'));
  boxes[7].click();
  assert.equal(current(),'3–4');
  assert.equal(find('[data-nav="3"]').classList.contains('answered'),false);
  assert.deepEqual(JSON.parse(JSON.stringify(session.answers)),{1:['A','B'],3:['A']});
  assert.equal(w.Core.score(paper(),session.answers,'reading','Academic').raw,3);
  click('[data-part="1"]');
  assert.equal(find('[data-part="0"] span').textContent,'3 of 4');
  click('#check');
  assert.match(find('#review-page').textContent,/3 of 40 answered/);
  assert.equal(all('[data-jump]').length,40);
  click('[data-jump="4"]');
  assert.equal(current(),'3–4');
  assert.ok(find('[data-q="3"]').contains(w.document.activeElement));
});

check('choose N disables only the unused choices, protects Delete and restores the cap after reload',t=>{
  const {w,all,find,saved}=start(t);
  const boxes=all('[data-q="1"] input');
  boxes[1].click();boxes[5].click();
  assert.deepEqual(boxes.map(b=>b.disabled),[true,false,true,true,true,false,true]);
  assert.equal(find('[data-q="3"] :disabled'),null);
  const before=saved();
  for(const key of ['Delete','Backspace','ArrowRight']){
    boxes[1].dispatchEvent(new w.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));
    assert.equal(boxes[1].checked,true);
    assert.deepEqual(saved().answers[1],['B','F']);
  }
  const restored=start(t,{snapshot:before});
  const next=restored.all('[data-q="1"] input');
  assert.deepEqual(next.map(b=>b.disabled),boxes.map(b=>b.disabled));
  next[5].click();
  assert.ok(next.every(b=>!b.disabled));
  assert.equal(restored.find('[data-nav="1"].answered'),null);
  next[6].click();
  assert.deepEqual(restored.saved().answers[1],['B','G']);
});

check('navigation crosses groups and parts once, with button focus and a final group that opens review', t=>{
  const {find,doc,click,current,saved}=start(t);
  assert.equal(find('#prev').disabled,true);
  click('[data-nav="3"]');
  assert.equal(doc.activeElement,find('[data-nav="3"]'));
  click('#prev');
  assert.equal(current(),'1–2');
  assert.equal(find('#prev').disabled,true);
  click('#next');
  assert.equal(current(),'3–4');
  assert.equal(doc.activeElement,find('#next'));
  click('#next');assert.equal(current(),'5');
  assert.equal(doc.activeElement,find('#next'),'moving to a new passage keeps arrow focus');
  click('#prev');assert.equal(current(),'3–4');
  assert.equal(saved().focus,3);
  click('[data-part="2"]');click('[data-nav="37"]');click('#next');
  assert.equal(current(),'38–40');
  const {deadline}=saved();
  click('#flag');
  assert.ok(!find('#next').disabled);
  click('#next');
  assert.ok(find('#review-page'));
  assert.ok(find('#next').disabled);
  assert.equal(find('#submit'),null);
  assert.deepEqual(saved().flags,[38]);
  assert.equal(saved().deadline,deadline);
  click('#prev');
  assert.equal(current(),'38–40');
  assert.equal(doc.activeElement,find('#prev'));
  click('#prev');assert.equal(current(),'37');
  assert.ok(!find('#next').disabled);
});

check('Listening 14–15 restores legacy flag and member focus without changing its clock or another flag', t=>{
  const ui=start(t,{skill:'listening',snapshot:{part:1,focus:15,flags:[3,15],answers:{14:['B','C']}}});
  const {find,click,current,saved,session}=ui;
  const deadline=session.deadline;
  assert.equal(current(),'14–15');
  assert.ok(find('[data-nav="14"].flagged.answered'));
  assert.equal(find('[data-nav="15"]'),null);
  click('#next');assert.equal(current(),'16');
  click('#prev');assert.equal(current(),'14–15');
  assert.equal(find('#flag').getAttribute('aria-pressed'),'true');
  click('#flag');assert.deepEqual(saved().flags,[3]);
  assert.equal(find('[data-nav="14"].flagged'),null);
  click('#prev');assert.equal(current(),'13');
  click('#next');assert.equal(current(),'14–15');
  click('[data-q="15"]');click('#flag');
  assert.deepEqual(saved().flags,[3,15]);
  assert.deepEqual(saved().answers,{14:['B','C']});
  assert.equal(saved().deadline,deadline);
  assert.equal(saved().interruptions.length,0);
});

check('a 13-mark part with three adjacent pairs has ten stops and keeps all review numbers', t=>{
  const parts=[section(blanks(1,13)),section(blanks(14,17),group(18),group(20),group(22),blanks(24,26)),section(blanks(27,40))];
  const {click,find,all,current}=start(t,{parts});
  click('[data-part="1"]');
  assert.deepEqual(all('[data-nav]').map(b=>b.textContent),['14','15','16','17','18–19','20–21','22–23','24','25','26']);
  click('[data-nav="17"]');
  for(const next of ['18–19','20–21','22–23','24']){
    click('#next');
    assert.equal(current(),next);
  }
  for(const previous of ['22–23','20–21','18–19','17']){
    click('#prev');
    assert.equal(current(),previous);
  }
  click('[data-q="18"] input');
  assert.match(find('[data-nav="18"]').getAttribute('aria-label'),/not attempted/i);
  click('[data-part="2"]');
  assert.equal(find('[data-part="1"] span').textContent,'1 of 13');
  click('#check');click('[data-jump="19"]');
  assert.equal(current(),'18–19');
  click('[data-q="18"] input[value="B"]');
  assert.match(find('[data-nav="18"]').getAttribute('aria-label'),/18–19, attempted/i);
  click('[data-part="0"]');
  assert.equal(find('[data-part="1"] span').textContent,'2 of 13');
});

check('keyboard entry can clear a legacy or tail flag without creating two flags for one range',t=>{
  const ui=start(t,{snapshot:{focus:2,flags:[2,3],answers:{1:['A']}}});
  const {click,find,saved,session}=ui;
  const before=session.deadline;
  click('[data-nav="3"]');
  find('[data-q="1"] input[type="checkbox"]').focus();
  assert.equal(session.focus,1);
  assert.equal(find('#flag').getAttribute('aria-pressed'),'true');
  click('#flag');
  assert.deepEqual(saved().flags,[3]);
  assert.equal(find('[data-nav="1"].flagged'),null);
  assert.equal(saved().deadline,before);
  assert.deepEqual(saved().answers,{1:['A']});
});

check('Reading arrows cross parts without editing, and the last text answer opens review',t=>{
  const parts=[section(blanks(1,13)),section(blanks(14,26)),section(blanks(27,40))];
  const {find,doc,click,current,saved}=start(t,{parts,snapshot:{answers:{40:'desk'},flags:[13,40]}});
  const deadline=saved().deadline;
  for(const n of [13,26]){
    click('[data-nav="'+n+'"]');
    assert.equal(doc.activeElement,find('[data-q="'+n+'"] input'));
    click('#next');assert.equal(current(),String(n+1));
    assert.equal(doc.activeElement,find('#next'));
    click('#prev');assert.equal(current(),String(n));
    assert.equal(doc.activeElement,find('#prev'));
    click('#next');
  }
  click('[data-nav="39"]');click('#next');
  assert.equal(current(),'40');
  assert.equal(doc.activeElement,find('[data-q="40"] input'),'within the part, focus the target field');
  click('#next');
  assert.ok(find('#review-page'));
  assert.equal(find('#review-page [data-jump="40"]').classList.contains('answered'),true);
  assert.ok(find('#next').disabled);
  assert.equal(doc.activeElement,find('#review-back'));
  click('#prev');assert.equal(current(),'40');
  assert.equal(doc.activeElement,find('#prev'));
  assert.equal(find('[data-q="40"] input').value,'desk');
  click('#check');assert.ok(find('#review-page'));
  assert.equal(doc.activeElement,find('#check'));
  click('#check');assert.equal(current(),'40');
  assert.equal(saved().deadline,deadline);
  assert.deepEqual(saved().flags,[13,40]);
  assert.deepEqual(saved().answers,{40:'desk'});
});

check('Listening still ends its numbered navigation at 40 and offers review by the check button',t=>{
  const {find,click,current,saved}=start(t,{skill:'listening',snapshot:{part:3,focus:40}});
  const deadline=saved().deadline;
  assert.equal(current(),'40');
  assert.ok(find('#next').disabled);
  click('#check');assert.ok(find('#review-page'));
  assert.equal(saved().deadline,deadline);
});

check('a non-focusing button activation must not leave a previous answer active behind a range',t=>{
  const parts=[section(blanks(1,2),group(3),blanks(5,13)),section(blanks(14,26)),section(blanks(27,40))];
  const {find,doc,current,click,saved}=start(t,{parts});
  click('[data-nav="2"]');
  const previous=find('[data-q="2"] input');
  assert.equal(doc.activeElement,previous);
  // HTMLElement.click() and some native pointer activations dispatch the
  // action without first focusing the button.
  find('[data-nav="3"]').click();
  assert.equal(current(),'3–4');
  assert.equal(doc.activeElement,find('[data-nav="3"]'));
  click('[data-nav="2"]');
  find('#next').click();assert.equal(doc.activeElement,find('#next'));
  click('[data-nav="5"]');
  find('#prev').click();assert.equal(doc.activeElement,find('#prev'));
  assert.deepEqual(saved().answers,{});
});
