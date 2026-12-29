'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { ({JSDOM} = require('jsdom')); }
catch (error) {
  if (error.code !== 'MODULE_NOT_FOUND' || !error.message.startsWith("Cannot find module 'jsdom'")) throw error;
}
const check = (name, fn) => test(name, {skip:!JSDOM && 'install jsdom@26.1.0 to run DOM tests'}, fn);
const web = file => fs.readFileSync(path.join(__dirname, '../web', file), 'utf8');
const turn = () => new Promise(resolve => setImmediate(resolve));
const TRACK = 450000, LISTENING = TRACK * 4 + 120000, HOUR = 3600000;

// Run the shared UI against the original demo paper, synthetic media and a
// virtual clock. A window focus event is a public way to request catch-up.
function start(t, skill, {elapsed = 0, play, setup, reduced = false, saved, mode = 'strict', original = false} = {}) {
  const {window:w} = new JSDOM('<main></main><dialog id="dialog"></dialog><div id="toast" hidden></div>',
    {runScripts:'outside-only'});
  t.after(() => w.close());
  const doc = w.document, find = selector => doc.querySelector(selector);
  const dialog = find('dialog');
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => {
    if (!dialog.open) return;
    dialog.open = false;
    w.setTimeout(() => dialog.dispatchEvent(new w.Event('close')), 0);
  };
  const epoch = 10000000;
  w.Date.now = () => epoch + elapsed;
  w.performance.now = () => elapsed;
  w.setInterval = () => 1;
  w.matchMedia = () => ({matches:reduced});
  w.oirpHost = async () => true;
  const style = doc.createElement('style');
  style.textContent = web('exam.css');
  doc.head.append(style);
  for (const name of ['ui','core','session','words','listening','reading','questions','annotations','exam']) {
    w.eval(web(name + '.js'));
  }
  const tracks = Array.from({length:4}, (_, i) => ({
    duration:450, currentTime:0, paused:true,
    pause() { this.paused = true; },
    play() { this.paused = false; return play?.(i) ?? Promise.resolve(); }
  }));
  setup?.(tracks,w);
  const state = {discarded:false, results:[], onSave:null};
  const session = saved || w.Session.create(skill, mode, tracks.map(a => a.duration), epoch);
  w.Exam.start({
    root:find('main'), session, tracks, original, tr:en => en,
    paper:{listening:w.LISTENING, reading:w.READING, writing:w.WRITING},
    prefs:{contrast:'normal',font:0},
    save(snapshot) {
      state.saved = structuredClone(snapshot);
      state.onSave?.(state.saved);
      return true;
    },
    abandon() { state.discarded = true; },
    finish(snapshot) { state.results.push(structuredClone(snapshot)); }
  });
  function at(ms) { elapsed = ms; }
  function refresh(ms) { at(ms); w.dispatchEvent(new w.Event('focus')); }
  function send(node, type, props = {}) {
    const event = new w.Event(type, {bubbles:type!=='scroll', cancelable:type!=='scroll'});
    node.dispatchEvent(Object.assign(event, props));
    return event;
  }
  return {doc, find, at, refresh, send, state, tracks};
}

function askToDiscard({find}) {
  find('#options').click();
  find('#leave').click();
  assert.equal(find('dialog').open, true);
  return find('#affirm');
}

check('writing tabs distinguish blank, attempted and flagged tasks without losing answers', t => {
  const {find,send} = start(t, 'writing');
  const enter = text => { const field=find('#essay'); field.value=text; send(field,'input'); };
  assert.equal(find('[data-part="1"] span').textContent,'0 of 1');
  enter('An original response.');
  find('#flag').click();
  find('[data-part="1"]').click();
  assert.equal(find('[data-part="0"].written').getAttribute('aria-label'),'Part 1, answered, flagged');
  assert.equal(find('[data-part="0"] span'),null);
  enter('Second response.');
  find('[data-part="0"]').click();
  assert.equal(find('#essay').value,'An original response.');
  assert.equal(find('[data-part="1"].written').getAttribute('aria-label'),'Part 2, answered');
  enter('   ');
  find('[data-part="1"]').click();
  assert.equal(find('[data-part="0"].written'),null);
  assert.equal(find('[data-part="0"] span').textContent,'0 of 1');
  assert.equal(find('#essay').value,'Second response.');
});

check('writing allows local paste and native undo but refuses external text and automatic replacement in strict mode', t=>{
  const ui=start(t,'writing'),field=ui.find('#essay');
  field.value='A local sentance.';
  ui.send(field,'input');
  field.setSelectionRange(2,7);
  const paste=(target,text)=>ui.send(target,'paste',{clipboardData:{getData:format=>format==='text/plain'?text:''}});
  assert.equal(ui.send(field,'copy').defaultPrevented,false);
  assert.equal(paste(field,'local').defaultPrevented,false);
  assert.equal(paste(field,'other').defaultPrevented,true);
  for(const inputType of ['historyUndo','historyRedo','insertCompositionText']){
    assert.equal(ui.send(field,'beforeinput',{inputType}).defaultPrevented,false);
  }
  assert.equal(ui.send(field,'beforeinput',{inputType:'insertReplacementText'}).defaultPrevented,true);
  ui.find('#next').click();
  assert.equal(paste(ui.find('#essay'),'local').defaultPrevented,false);
  assert.equal(ui.state.saved.answers[1],'A local sentance.');
  const practice=start(t,'writing',{mode:'practice'});
  assert.equal(practice.send(practice.find('#essay'),'paste',{clipboardData:{getData:()=> 'other'}}).defaultPrevented,false);
});

function writingInput(ui) {
  const input=ui.find('#essay'),pane=ui.find('#right');
  const shape={height:754,offset:0};
  Object.defineProperties(pane,{
    scrollHeight:{get:()=>shape.height},
    clientHeight:{value:600},
    scrollTop:{get:()=>shape.offset,set:v=>{shape.offset=Math.max(0,Math.min(v,shape.height-600));}}
  });
  pane.getBoundingClientRect=()=>({bottom:740});
  ui.find('#count').getBoundingClientRect=()=>({bottom:671.25});
  ui.find('.arrows').getBoundingClientRect=()=>({top:660});
  const compose=value=>{
    ui.send(input,'beforeinput',{isComposing:true});
    input.value=value;
    ui.send(input,'input',{isComposing:true});
  };
  return {input,pane,shape,compose};
}

check('writing reveals a confirmed composition once without saving or moving the deadline again', t=>{
  const ui=start(t,'writing');
  const {input,pane,compose}=writingInput(ui);
  let writes=0;
  ui.state.onSave=()=>writes++;
  ui.send(input,'compositionstart');
  compose('A small cafe');
  compose('A small café');
  const {deadline}=ui.state.saved,before=writes;
  assert.equal(pane.scrollTop,0);
  ui.send(input,'compositionend',{data:'café'});
  assert.equal(pane.scrollTop,12);
  ui.send(input,'compositionend',{data:'café'});
  assert.equal(pane.scrollTop,12);
  assert.equal(writes,before);
  assert.equal(ui.state.saved.deadline,deadline);
  assert.equal(ui.state.saved.answers[1],'A small café');
  assert.equal(ui.find('#count').textContent,'Words: 3');
});

check('writing keeps a pinned bottom through composition but cancellation leaves a manual position alone', t=>{
  const ui=start(t,'writing');
  const {input,pane,shape,compose}=writingInput(ui);
  pane.scrollTop=154;
  ui.send(input,'compositionstart');
  compose('One');
  shape.height+=36;
  compose('One more');
  ui.send(input,'compositionend',{data:'One more'});
  assert.equal(pane.scrollTop,190);
  pane.scrollTop=75;
  ui.send(input,'compositionstart');
  compose('One more draft');
  compose('One more');
  ui.send(input,'compositionend',{data:''});
  assert.equal(pane.scrollTop,75);
  assert.equal(ui.state.saved.answers[1],'One more');
});

check('a composition in the middle of the answer or behind review leaves the reading position alone', t=>{
  const ui=start(t,'writing');
  const {input,pane,compose}=writingInput(ui);
  pane.scrollTop=75;
  ui.send(input,'compositionstart');
  compose('A long answer');
  input.setSelectionRange(3,3);
  ui.send(input,'compositionend',{data:'A'});
  assert.equal(pane.scrollTop,75);
  input.setSelectionRange(input.value.length,input.value.length);
  ui.send(input,'compositionstart');
  compose('A long answer finished');
  ui.find('#check').click();
  assert(ui.find('#review-page'));
  ui.send(input,'compositionend',{data:'finished'});
  assert.equal(pane.scrollTop,75);
});

check('composition completion never edits or scrolls a detached writing task or an expired answer', async t=>{
  const ui=start(t,'writing');
  const first=writingInput(ui);
  ui.send(first.input,'compositionstart');
  first.compose('First response');
  ui.find('#next').click();
  const second=writingInput(ui);
  ui.send(first.input,'compositionend',{data:'First response'});
  assert.equal(first.pane.scrollTop,0);
  assert.equal(second.input.value,'');
  ui.send(second.input,'compositionstart');
  second.compose('Second response');
  ui.at(HOUR);
  ui.send(second.input,'compositionend',{data:'Second response'});
  assert.equal(second.pane.scrollTop,0);
  second.input.value='Late change';
  ui.send(second.input,'input');
  await turn();
  assert.equal(ui.state.results.length,1);
  assert.equal(ui.state.results[0].results[0].answers[1],'First response');
  assert.equal(ui.state.results[0].results[0].answers[2],'Second response');
});

check('a confirmed discard before the deadline still exits normally', async t => {
  const ui = start(t, 'writing');
  askToDiscard(ui).click();
  await turn();
  assert.equal(ui.state.discarded, true);
  assert.equal(ui.state.results.length, 0);
});

check('a late discard confirmation cannot erase an expired writing answer', async t => {
  const ui = start(t, 'writing');
  const essay = ui.find('#essay');
  essay.value = 'An original example.';
  ui.send(essay, 'input');
  ui.refresh(HOUR - 50);
  const affirm = askToDiscard(ui);
  ui.at(HOUR + 10);
  affirm.click();
  await turn();
  ui.refresh(HOUR + 250);
  assert.equal(ui.state.discarded, false);
  assert.equal(ui.state.results.length, 1);
  const result = ui.state.results[0].results[0];
  assert.equal(result.expired, true);
  assert.equal(result.answers[1], essay.value);
});

check('a reading discard dialog cannot abandon the next section at expiry', async t => {
  const ui = start(t, 'full');
  ui.refresh(LISTENING + HOUR - 50);
  const affirm = askToDiscard(ui);
  ui.at(LISTENING + HOUR + 10);
  affirm.click();
  await turn();
  ui.refresh(LISTENING + HOUR + 250);
  assert.equal(ui.state.discarded, false);
  assert.equal(ui.state.saved.section, 'writing');
  assert.deepEqual(ui.state.saved.results.map(r => r.skill), ['listening','reading']);
  assert.equal(ui.find('dialog').open, false);
});

// Start moving the first label to an occupied map slot during the review period.
function beginSwap(ui) {
  const {find, send, refresh} = ui;
  refresh(LISTENING - 50);
  find('[data-part="1"]').click();
  for (const [n, code] of [[16,'A'],[17,'B']]) {
    const input = find('[data-q="' + n + '"] select');
    input.value = code;
    send(input, 'change');
  }
  const from = find('[data-q="16"] .q-grip'), to = find('[data-q="17"] .q-drop');
  const dataTransfer = {types:[], setData(type) { this.types.push(type); }};
  send(from, 'dragstart', {dataTransfer});
  assert.ok(send(to, 'dragover', {dataTransfer}).defaultPrevented);
  return () => {
    send(to, 'drop', {dataTransfer});
    send(from, 'dragend', {dataTransfer});
  };
}

function checkReadingStart(ui, expectedListening) {
  ui.refresh(LISTENING + 250);
  const {saved} = ui.state;
  assert.equal(saved.section, 'reading');
  assert.deepEqual(saved.results[0].answers, expectedListening);
  assert.deepEqual(saved.answers, {});
  assert.equal(saved.focus, 1);
  assert.equal(ui.find('[data-nav][aria-current="true"]')?.dataset.nav, '1');
}

check('a late drop cannot write answers or select a question in the next section', t => {
  const ui = start(t, 'full');
  const release = beginSwap(ui);
  ui.at(LISTENING + 10);
  release();
  checkReadingStart(ui, {16:'A',17:'B'});
});

check('one accepted swap stays atomic if saving crosses the deadline', t => {
  const ui = start(t, 'full');
  const release = beginSwap(ui);
  ui.at(LISTENING - 1);
  ui.state.onSave = saved => {
    if (saved.section === 'listening' && saved.answers[16] !== 'A') ui.at(LISTENING + 1);
  };
  release();
  checkReadingStart(ui, {16:'B',17:'A'});
});

check('a track transition preserves a manually selected question and its flag target', t => {
  const {find, doc, tracks, refresh, state} = start(t, 'listening');
  find('[data-part="1"]').click();
  find('[data-nav="16"]').click();
  const control = find('[data-q="16"] select');
  assert.equal(doc.activeElement, control);
  refresh(TRACK + 100);
  assert.equal(tracks[0].paused, true);
  assert.equal(tracks[1].paused, false);
  assert.equal(doc.activeElement, control);
  assert.equal(find('[data-nav][aria-current="true"]')?.dataset.nav, '16');
  find('#flag').click();
  assert.deepEqual(state.saved.flags, [16]);
});

check('activating a focused part tab leaves keyboard focus in the selected part', t => {
  const {find, doc} = start(t, 'reading');
  const part = find('[data-part="1"]');
  part.focus();
  part.click();
  const selected = find('[data-part="1"][aria-current="true"]');
  assert.ok(selected);
  assert.ok(doc.activeElement === selected ||
    doc.activeElement.matches('[data-nav="14"]') ||
    find('[data-q="14"]').contains(doc.activeElement), 'focus must stay on an actionable target');
});

check('restoring at 06:51 does not replay the ten-minute flash', t => {
  const {find, doc} = start(t, 'writing', {elapsed:HOUR - 411000});
  const time = find('#time');
  assert.equal(time.textContent, '06:51');
  const style = doc.defaultView.getComputedStyle(time.parentElement);
  assert.match(style.animation || style.animationName, /^(none|)$/);
});

check('a forward audio correction is checkpointed before the next periodic save', async t => {
  const {tracks, refresh, state} = start(t, 'listening');
  await turn(); // The current player has started, then fallen behind.
  const deadline = state.saved.deadline;
  const writes = [];
  state.onSave = snapshot => writes.push(snapshot);
  refresh(1700);
  assert.equal(writes.length, 0);
  refresh(1900);
  assert.ok(tracks[0].currentTime > 1.8);
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].interruptions, ['Audio resynchronised after interruption.']);
  assert.equal(writes[0].deadline, deadline);
  refresh(3900);
  assert.equal(writes.length, 1);
  assert.equal(state.saved.interruptions.length, 1);
});

check('ordinary handoffs tolerate clock jitter and a late tick during the silent check', t => {
  const {tracks, refresh, state, find} = start(t, 'listening');
  const deadline = state.saved.deadline;
  for (let i=0;i<4;i++) {
    // Delayed scheduling can be harmless only when the outgoing recording
    // actually finished (allow for millisecond rounding in the final sample).
    Object.assign(tracks[i],{currentTime:[449.998,450,449.997,450][i],played:{length:1}});
    refresh((i+1)*TRACK+[0,1750,150,45000][i]);
    assert.equal(tracks[i].paused,true);
    if(i<3)assert.equal(tracks[i+1].paused,false);
  }
  assert.match(find('#soundstatus').textContent,/Check/);
  assert.equal(state.saved.deadline,deadline);
  refresh(LISTENING);
  assert.deepEqual(state.results[0].interruptions,[]);
});

check('a late next cue records one gap without extending time or replaying audio', t => {
  const calls=[];
  const {tracks,refresh,state,find} = start(t,'listening',{play:async i=>{calls.push(i)}});
  const deadline=state.saved.deadline;
  tracks[0].currentTime=450;
  tracks[0].ended=true;
  refresh(TRACK-150);
  const writes=[];
  state.onSave=snapshot=>writes.push(snapshot);
  refresh(TRACK+1900);
  assert.deepEqual(writes.map(s=>s.interruptions),[['Audio gap between Part 1 and Part 2.']]);
  assert.equal(writes[0].deadline,deadline);
  assert.ok(Math.abs(tracks[1].currentTime-1.9)<.001);
  assert.equal(tracks[1].volume,0.8);
  assert.equal(find('#pause,#replay,#submit'),null);
  refresh(TRACK+2100);
  assert.equal(writes.length,1);
  assert.deepEqual(calls,[0,1]);
});

check('an interruption split across a boundary uses one drift allowance',t=>{
  const {tracks,refresh,state}=start(t,'listening');
  tracks[0].currentTime=449;
  refresh(TRACK+900);
  assert.deepEqual(state.saved.interruptions,['Audio gap between Part 1 and Part 2.']);
});

check('a cut-off tail is checkpointed even while browsing another part', t => {
  const {tracks,refresh,state,find}=start(t,'listening');
  find('[data-part="2"]').click();
  tracks[0].currentTime=448;
  refresh(TRACK-1500);
  const writes=[];
  state.onSave=snapshot=>writes.push(snapshot);
  refresh(TRACK+100);
  assert.deepEqual(writes.map(s=>s.interruptions),[['Audio gap between Part 1 and Part 2.']]);
  assert.equal(state.saved.part,2);
  assert.equal(tracks[1].paused,false);
  assert.equal(tracks[2].paused,true);
});

check('a whole skipped part is visible even when the new cue is exactly on time', t => {
  const {tracks,refresh,state}=start(t,'listening');
  tracks[0].currentTime=450;
  refresh(2*TRACK);
  assert.deepEqual(state.saved.interruptions,['Audio gap between Part 1 and Part 3.']);
  assert.deepEqual(tracks.map(a=>a.paused),[true,true,false,true]);
  assert.equal(tracks[2].currentTime,0);
  tracks[2].currentTime=450;
  refresh(4*TRACK);
  assert.deepEqual(state.saved.interruptions,[
    'Audio gap between Part 1 and Part 3.', 'Audio gap between Part 3 and the answer check.'
  ]);
});

check('a missed final tail survives check time, automatic submission and full-test catch-up', t => {
  for(const at of [4*TRACK+50,LISTENING,LISTENING+2*HOUR+1]){
    const {tracks,refresh,state}=start(t,'full');
    for(let i=0;i<3;i++){tracks[i].currentTime=450;refresh((i+1)*TRACK)}
    tracks[3].currentTime=446;
    refresh(4*TRACK-3800);
    refresh(at);
    const expected=['Audio gap between Part 4 and the answer check.'];
    if(at<LISTENING)assert.deepEqual(state.saved.interruptions,expected);
    if(at<=LISTENING){
      refresh(LISTENING);
      assert.equal(state.saved.section,'reading');
      assert.deepEqual(state.saved.interruptions,expected);
    }
    refresh(LISTENING+2*HOUR+2);
    assert.equal(state.results.length,1);
    assert.deepEqual(state.results[0].interruptions,expected);
    assert.deepEqual(state.results[0].results.map(s=>s.elapsed),[1920,3600,3600]);
    assert.ok(state.results[0].results.every(s=>s.expired));
  }
});

check('a rejected track and an initial resume do not acquire a second boundary warning', async t=>{
  const {tracks,refresh,state}=start(t,'listening',{
    play:i=>i===0?Promise.reject(Error('Playback blocked')):Promise.resolve()
  });
  await turn();
  refresh(TRACK+100);
  assert.equal(tracks[1].paused,false);
  assert.deepEqual(state.saved.interruptions,['Audio interrupted. Recording timeline continued.']);
  const resumed=start(t,'listening',{elapsed:2*TRACK+22000});
  assert.deepEqual(resumed.state.saved.interruptions,[]);
  assert.equal(resumed.tracks[2].currentTime,22);
});

check('practice pause, replay and part jumps are not strict audio gaps', t=>{
  const {find,refresh,state}=start(t,'listening',{mode:'practice'});
  find('#pause').click();
  refresh(TRACK+2000);
  find('#resume').click();
  find('[data-part="2"]').click();
  find('#replay').click();
  refresh(3*TRACK+2100);
  assert.deepEqual(state.saved.interruptions,[]);
});

check('a short external pause resumes once from the held position with the same strict deadline',async t=>{
  const {tracks,refresh,state,find}=start(t,'listening');
  const a=tracks[0], deadline=state.saved.deadline;
  await turn();
  let calls=0, allow;
  a.currentTime=10;a.pause();
  a.play=()=>{calls++;return new Promise(resolve=>{allow=()=>{a.paused=false;resolve()}})};
  refresh(10100);refresh(10200);refresh(10400);
  assert.equal(calls,1);
  assert.equal(a.currentTime,10);
  assert.equal(state.saved.deadline,deadline);
  assert.match(state.saved.interruptions[0],/paused unexpectedly/);
  assert.equal(find('#pause,#replay,#enable-audio'),null);
  allow();await turn();refresh(10600);
  assert.equal(calls,1);
  assert.equal(a.paused,false);
  assert.equal(state.saved.interruptions.length,1);
});

check('an autoplay denial requires a gesture and retries only at the current test time',async t=>{
  let calls=0;
  const denied=()=>Object.assign(Error('Blocked'),{name:'NotAllowedError'});
  const {tracks,refresh,find,state}=start(t,'listening',{elapsed:5500,play:()=>{
    if(++calls<=2)return Promise.reject(denied());
  }});
  const deadline=state.saved.deadline;
  await turn();refresh(8800);refresh(10200);
  assert.equal(calls,1);
  assert.equal(state.saved.brokenPart,undefined);
  assert.equal(state.saved.interruptions.length,1);
  const first=find('#enable-audio');
  assert.ok(first);
  assert.equal(first.getAttribute('aria-describedby'),'audio-reason');
  assert.match(find('#audio-reason').textContent,/Playback blocked.*Time continues/);
  assert.equal(find('#toast').hidden,true);
  first.click();await turn();
  assert.equal(calls,2);
  refresh(17600);
  first.click();
  assert.equal(calls,2,'detached retry cannot restart playback');
  find('#enable-audio').click();await turn();
  assert.equal(calls,3);
  assert.ok(Math.abs(tracks[0].currentTime-17.6)<.001);
  assert.equal(tracks[0].paused,false);
  assert.equal(find('#enable-audio,#pause,#replay'),null);
  assert.equal(state.saved.interruptions.length,1);
  assert.equal(state.saved.deadline,deadline);
});

check('a permission gesture cannot restart an expired part or break its successor',async t=>{
  const calls=[];
  const {tracks,at,refresh,find,state}=start(t,'listening',{play:i=>{
    calls.push(i);
    if(!i)return Promise.reject(Object.assign(Error('Blocked'),{name:'NotAllowedError'}));
  }});
  await turn();
  const stale=find('#enable-audio');
  assert.ok(stale);
  at(TRACK+50);stale.click();refresh(TRACK+150);stale.click();
  assert.deepEqual(calls,[0,1]);
  assert.equal(tracks[1].paused,false);
  assert.equal(find('#enable-audio'),null);
  assert.equal(state.saved.interruptions.length,1);
});

check('a wall-clock deadline does not establish completion of the outgoing speech',t=>{
  for(const complete of [false,true]){
    const {tracks,refresh,state}=start(t,'listening');
    Object.assign(tracks[0],{speechComplete:complete,ended:true,currentTime:450});
    refresh(TRACK+50);
    assert.deepEqual(state.saved.interruptions,complete?[]:['Audio gap between Part 1 and Part 2.']);
    assert.equal(tracks[1].paused,false);
  }
});

check('strict speech progress survives reload and cannot cross into the next part',t=>{
  const restores=[];
  const setup=tracks=>tracks.forEach((a,i)=>a.restoreProgress=p=>restores.push([i,p.completed,p.silentUntil]));
  const ui=start(t,'listening',{setup});
  ui.at(4600);
  const done=ui.tracks[0].oncue;
  assert.equal(typeof done,'function');
  done({completed:1,silentUntil:5.3});
  assert.deepEqual(ui.state.saved.speechProgress,{part:0,completed:1,silentUntil:5.3});
  const reloaded=start(t,'listening',{setup,elapsed:5200,saved:ui.state.saved});
  assert.deepEqual(restores,[[0,1,5.3]]);
  reloaded.tracks[0].currentTime=450;
  const stale=reloaded.tracks[0].oncue;
  reloaded.refresh(TRACK+50);
  stale({completed:2,silentUntil:11});
  assert.deepEqual(restores,[[0,1,5.3]]);
  assert.equal(reloaded.state.saved.speechProgress?.completed,1);
  assert.ok(!start(t,'listening',{setup,mode:'practice'}).tracks[0].oncue);
});

check('a pending recovery from the previous track cannot stop the new track', async t => {
  const {tracks, refresh, find} = start(t, 'listening');
  let rejectOld;
  tracks[0].pause();
  tracks[0].currentTime = 446;
  tracks[0].play = () => new Promise((resolve, reject) => { rejectOld = reject; });
  refresh(TRACK - 50);
  assert.equal(typeof rejectOld, 'function');
  refresh(TRACK + 150);
  assert.equal(tracks[1].paused, false);
  rejectOld(Error('Previous track was stopped.'));
  await turn();
  refresh(TRACK + 350);
  assert.equal(tracks[1].paused, false);
  assert.match(find('#soundstatus').textContent, /Part 2/);
});

check('a delayed failure after a track deadline cannot mark the new track interrupted', async t => {
  let rejectFirst;
  const {tracks, at, refresh} = start(t, 'listening', {
    play:i => i === 0 ? new Promise((resolve, reject) => { rejectFirst = reject; }) : Promise.resolve()
  });
  at(TRACK + 10);
  rejectFirst(Error('Delayed first play error.'));
  await turn();
  refresh(TRACK + 150);
  assert.equal(tracks[0].paused, true);
  assert.equal(tracks[1].paused, false);
});

check('a current playback error remains visible and stops the failed track', async t => {
  const {tracks, refresh, find} = start(t, 'listening', {
    play:() => Promise.reject(Error('Synthetic audio device error.'))
  });
  await turn();
  refresh(200);
  assert.equal(tracks[0].paused, true);
  assert.match(find('#soundstatus').textContent, /interrupted/i);
});

check('ten and five minute warnings occur on the boundary, with a readable status', t => {
  const {find,refresh} = start(t, 'reading');
  for (const n of [10,5]) {
    const edge = HOUR - n * 60000;
    refresh(edge-200);
    assert.equal(find('#time-alert').textContent, '');
    refresh(edge);
    assert.ok(find('.timer.blink'));
    assert.equal(find('#time-alert').textContent,n+' minutes remaining');
    refresh(edge+3100);
    assert.equal(find('.timer.blink'), null);
    assert.equal(find('#time-alert').textContent, '');
  }
});

check('active dialogs announce only their own warnings without focus or deadline changes', t => {
  for(const [skill,steps] of [['reading',['#options']],['writing',['#options','#fontsize']],
    ['reading',['#options','#leave']],['writing',['#help']]]){
    const {doc,find,state,refresh}=start(t,skill,{reduced:true});
    const deadline=state.saved.deadline;
    for(const selector of steps)find(selector).click();
    const status=find('dialog[open] [role=status]');
    assert.ok(status,steps.join(' → '));
    if(find('#optBack')){
      // A left and a right inset stretch the back button over the title.
      assert.equal(doc.defaultView.getComputedStyle(find('#optBack')).right,'auto');
    }
    const focus=doc.activeElement;
    for(const n of [10,5]){
      const edge=HOUR-n*60000;
      refresh(edge-1);
      assert.equal(status.textContent,'');
      refresh(edge+1200); // late renderer, still within the warning
      assert.equal(status.textContent,n+' minutes remaining');
      assert.notEqual(status.getAttribute('aria-live'),'off');
      assert.equal(find('#time-alert').textContent,'');
      assert.equal(doc.activeElement,focus);
      assert.equal(state.saved.deadline,deadline);
      refresh(edge+3000);
      assert.equal(status.textContent,'');
    }
  }
});

check('changing dialogs carries a visible warning silently and never replays an expired one', async t => {
  const {doc,find,at,refresh,state}=start(t,'reading');
  const open=()=>find('dialog[open] [role=status]');
  refresh(HOUR-600000);
  assert.equal(find('#time-alert').textContent,'10 minutes remaining');
  for(const selector of ['#options','#contrast','[data-choice=yellow]','#optBack','#leave']){
    find(selector).click();
    assert.equal(find('#time-alert').textContent,'');
    assert.equal(open().textContent,'10 minutes remaining');
    assert.equal(open().getAttribute('aria-live'),'off');
  }
  // Closing a replaced dialog can deliver its close event to the next dialog.
  find('dialog').dispatchEvent(new doc.defaultView.Event('close'));
  refresh(HOUR-597000);
  assert.equal(open().textContent,'');
  refresh(HOUR-300000);
  assert.equal(open().textContent,'5 minutes remaining');
  assert.notEqual(open().getAttribute('aria-live'),'off');
  find('[data-close]').click();
  await new Promise(resolve=>doc.defaultView.setTimeout(resolve,0));
  assert.equal(find('dialog [role=status]'),null);
  assert.equal(find('#time-alert').textContent,'');
  assert.ok(find('.timer.blink'));
  at(HOUR-296900); // open before the next timer pulse
  find('#help').click();
  assert.equal(open().textContent,'');
  refresh(HOUR);
  assert.equal(find('dialog').open,false);
  assert.equal(state.results.length,1);
  assert.equal(state.discarded,false);
});

check('a suspended renderer skips expired modal warnings and practice pause clears the live status', t => {
  const {find,refresh}=start(t,'reading',{mode:'practice'});
  find('#submit').click();
  refresh(HOUR-596900);
  assert.equal(find('dialog [role=status]').textContent,'');
  refresh(HOUR-300000);
  assert.equal(find('dialog [role=status]').textContent,'5 minutes remaining');
  find('[data-close]').click();
  find('#pause').click();
  assert.equal(find('#dialog-time-alert'),null);
  assert.equal(find('dialog [role=status]'),find('#pause-save'));
  assert.equal(find('#pause-save').dataset.state,'saved');
  assert.equal(find('#time-alert').textContent,'');
  assert.equal(find('.timer.blink'),null);
  find('#resume').click();
  assert.equal(find('#time-alert').textContent,'');
});

check('a deadline jump clears an active modal warning and retires the exam listener', t => {
  const {doc,find,refresh,state}=start(t,'writing');
  find('#help').click();
  refresh(HOUR-300000);
  assert.equal(find('dialog [role=status]').textContent,'5 minutes remaining');
  refresh(HOUR);
  assert.equal(state.results.length,1);
  assert.equal(find('dialog').open,false);
  assert.equal(find('dialog [role=status]')?.textContent||'','');
  assert.equal(find('.timer.blink'),null);
  doc.defaultView.UI.modal('<h2>Outside the test</h2>');
  assert.equal(find('dialog [role=status]'),null);
});

check('reopening restores both panes at the last checkpoint even without a part switch', t => {
  const ui = start(t,'reading');
  const deadline = ui.state.saved.deadline;
  ui.find('[data-nav="8"]').click();
  const field = ui.find('[data-q="8"] input');
  field.value = 'sample';
  ui.send(field,'input');
  const previous = ui.state.saved;
  ui.find('#left').scrollTop = 128;
  ui.find('#right').scrollTop = 570;
  ui.send(ui.find('#left'),'scroll');
  ui.send(ui.find('#right'),'scroll');
  assert.equal(ui.state.saved,previous,'scrolling alone must not write to disk');
  ui.refresh(6100);
  const reopen = (snapshot, elapsed) => start(t,'reading',{elapsed, saved:JSON.parse(JSON.stringify(snapshot))});
  const resumed = reopen(ui.state.saved,7200);
  const offsets = page => ['#left','#right'].map(selector=>page.find(selector).scrollTop);
  assert.deepEqual(offsets(resumed),[128,570]);
  assert.equal(resumed.state.saved.focus,8);
  assert.equal(resumed.find('[data-q="8"] input').value,'sample');
  assert.equal(resumed.state.saved.deadline,deadline);
  resumed.find('[data-part="1"]').click();
  assert.deepEqual(offsets(resumed),[0,0]);
  resumed.find('[data-part="0"]').click();
  assert.deepEqual(offsets(resumed),[128,570]);
  resumed.find('#left').scrollTop = 0;
  resumed.find('#right').scrollTop = 64;
  resumed.send(resumed.find('#right'),'scroll');
  resumed.send(resumed.doc.defaultView,'blur');
  assert.deepEqual(offsets(reopen(resumed.state.saved,8100)),[0,64]);
});

function scrollFixture(t,reduced = false) {
  const ui = start(t,'reading',{reduced});
  const {doc,find} = ui, w = doc.defaultView, callbacks = new Map();
  Object.defineProperty(doc,'hidden',{value:false});
  let serial=0;
  w.requestAnimationFrame=fn=>{callbacks.set(++serial,fn);return serial};
  w.cancelAnimationFrame=id=>callbacks.delete(id);
  const pane=find('#right');
  Object.defineProperties(pane,{clientHeight:{value:570},scrollHeight:{value:2200}});
  pane.getBoundingClientRect=()=>({top:161,bottom:731});
  const row=find('[data-q="8"]');
  row.getBoundingClientRect=()=>({top:563-pane.scrollTop,bottom:600-pane.scrollTop});
  row.querySelector('input').getBoundingClientRect=()=>({top:563-pane.scrollTop,bottom:585-pane.scrollTop,height:22});
  function frame(ms) {
    const pending=Array.from(callbacks.values());
    callbacks.clear();
    ui.at(ms);
    for(const fn of pending)fn(ms);
  }
  return {...ui,pane,frame,callbacks};
}

check('Reading uncovers a tabbed field without redirecting focus or scheduling a late jump',t=>{
  const {doc,find,send,pane,callbacks,state}=scrollFixture(t);
  const deadline=state.saved.deadline,first=find('[data-q="9"] input'),answer=find('[data-q="10"] input');
  const arrows={left:1134,right:1248,top:650,bottom:705};
  find('.arrows').getBoundingClientRect=()=>arrows;
  answer.getBoundingClientRect=()=>({left:1034,right:1178,top:659-pane.scrollTop,bottom:681.4-pane.scrollTop});
  find('#left').scrollTop=71;
  for(const action of ['Tab','Shift+Tab','pointerdown','wheel','keyup','other key','docked']){
    first.focus();pane.scrollTop=0;
    send(first,'keydown',{key:action==='other key'?'a':'Tab',shiftKey:action==='Shift+Tab'});
    if(['pointerdown','wheel','keyup'].includes(action))send(first,action);
    if(action==='docked'){
      arrows.top=731;arrows.bottom=784;
      answer.getBoundingClientRect=()=>({left:1034,right:1178,top:728,bottom:750});
    }
    answer.focus();
    assert.equal(pane.scrollTop,['Tab','Shift+Tab'].includes(action)?37:0,action);
    assert.equal(doc.activeElement,answer);
    assert.equal(find('#left').scrollTop,71);
    assert.equal(callbacks.size,0);
    assert.equal(state.saved.deadline,deadline);
  }
});

check('a direct jump focuses now and scrolls the answer pane on a 500 ms cubic curve', t => {
  const {doc,pane,find,frame,callbacks,state} = scrollFixture(t);
  const deadline=state.saved.deadline;
  find('[data-nav="8"]').click();
  assert.equal(doc.activeElement,find('[data-q="8"] input'));
  for(const [ms,y] of [[0,0],[125,25],[250,200],[375,375],[500,400]]){
    frame(ms);
    assert.equal(pane.scrollTop,y);
    assert.equal(find('#left').scrollTop,0);
    assert.equal(state.saved.deadline,deadline);
  }
  assert.equal(callbacks.size,0);
});

check('a wheel, new key or visible field edit can interrupt a jump without a late snap', t => {
  const {find,pane,frame,send,callbacks}=scrollFixture(t);
  let time=0;
  for(const name of ['wheel','keydown','input','pointerdown']){
    pane.scrollTop=0;
    find('[data-nav="8"]').click();
    frame(time+=125);
    assert.equal(pane.scrollTop,25);
    send(pane,name);
    pane.scrollTop=94;
    frame(time+=680);
    assert.equal(pane.scrollTop,94);
    assert.equal(callbacks.size,0);
  }
});

check('reduced motion jumps to the same answer immediately', t => {
  const {pane,find,callbacks} = scrollFixture(t,true);
  find('[data-nav="8"]').click();
  assert.equal(pane.scrollTop,400);
  assert.equal(callbacks.size,0);
});

check('a deadline in mid-scroll locks the paper and cancels further movement', t => {
  const {find,pane,frame,refresh,callbacks,state} = scrollFixture(t);
  refresh(HOUR-200);
  find('[data-nav="8"]').click();
  frame(HOUR-75);
  assert.equal(pane.scrollTop,25);
  refresh(HOUR);
  assert.equal(callbacks.size,0);
  assert.equal(state.results[0].results[0].expired,true);
  frame(HOUR+900);
  assert.equal(pane.scrollTop,25);
});

check('a native clock check picks up a missed warning and locks the deadline exactly once', t => {
  const {doc,find,state,at,send} = start(t,'writing');
  const pulse = ms => { at(ms); send(doc.defaultView,'oirp-clock'); };
  const essay = find('#essay');
  essay.value = 'A saved response.';
  send(essay,'input');
  pulse(HOUR-600100);
  pulse(HOUR-598800);
  assert.equal(find('#time-alert').textContent,'10 minutes remaining');
  pulse(HOUR-596500);
  assert.equal(find('#time-alert').textContent,'');
  pulse(HOUR-240000);
  assert.equal(find('#time-alert').textContent,''); // do not replay stale warnings
  pulse(HOUR);
  pulse(HOUR+2000);
  assert.equal(state.results.length,1);
  assert.equal(state.results[0].results[0].elapsed,3600);
  assert.equal(state.results[0].results[0].answers[1],'A saved response.');
});

check('pending play, stalled seek and a current AbortError allow one forward gesture',async t=>{
  for(const kind of ['pending','seeking','abort']){
    let rejectOld,calls=0;
    const {tracks,refresh,find,state}=start(t,'listening',{play:()=>{
      ++calls;
      if(calls===1&&kind!=='seeking')return new Promise((_,reject)=>{rejectOld=reject});
    }});
    const a=tracks[0],deadline=state.saved.deadline;
    if(kind==='seeking')a.seeking=true;
    else a.pause();
    refresh(100);
    if(kind==='abort')rejectOld(Object.assign(Error('Playback cancelled'),{name:'AbortError'}));
    await turn();refresh(4000);refresh(30000);
    assert.equal(calls,1);
    assert.equal(state.saved.brokenPart,undefined,kind);
    assert.ok(find('#enable-audio'),kind);
    assert.equal(state.saved.interruptions.length,1);
    a.seeking=false;
    find('#enable-audio').click();
    if(kind==='pending')rejectOld(Error('late rejection'));
    await turn();refresh(30200);
    assert.equal(calls,2);
    assert.equal(a.currentTime,30);assert.equal(a.paused,false);
    assert.equal(state.saved.deadline,deadline);
    assert.equal(find('#enable-audio'),null);
  }
});

check('a pending start that reports unpaused cannot manufacture progress via repeated seeks',async t=>{
  let release,calls=0;
  const {tracks,refresh,state,find}=start(t,'listening',{play:()=>{
    if(++calls===1)return new Promise(resolve=>{release=resolve});
  }});
  const a=tracks[0],deadline=state.saved.deadline;
  assert.equal(a.paused,false);
  for(let ms=200;ms<=30000;ms+=200)refresh(ms);
  assert.equal(a.currentTime,0);
  assert.equal(calls,1);
  assert.equal(a.paused,true);
  assert.ok(find('#enable-audio'));
  assert.deepEqual(state.saved.interruptions,['Playback stalled in Part 1. The clock continued.']);
  release();await turn();refresh(30200);
  assert.equal(calls,1);
  find('#enable-audio').click();await turn();
  assert.ok(Math.abs(a.currentTime-30.2)<.001);
  assert.equal(calls,2);assert.equal(state.saved.deadline,deadline);
});

check('native pulses can align the next check to a part boundary without moving its deadline',t=>{
  const {doc,at,send,tracks,state}=start(t,'full');
  const deadline=state.saved.deadline;
  const pulse=ms=>{
    at(ms);
    const detail={};
    send(doc.defaultView,'oirp-clock',{detail});
    return detail.nextIn;
  };
  tracks[0].currentTime=449.38;
  assert.ok(Math.abs(pulse(TRACK-620)-.62)<.001);
  tracks[0].currentTime=450;tracks[0].ended=true;
  assert.equal(pulse(TRACK+42),undefined);
  assert.equal(tracks[1].currentTime,0,'a fresh track must start at its first sample');
  assert.equal(state.saved.deadline,deadline);
  assert.deepEqual(state.saved.interruptions,[]);
  const reopened=start(t,'full',{elapsed:TRACK+42});
  assert.ok(Math.abs(reopened.tracks[1].currentTime-.042)<.001,'reopen must still seek to elapsed time');
});

check('a media pause wakes a throttled test immediately, then repeated failures wait for a gesture',async t=>{
  let plays=0;
  const {tracks,at,find,state,refresh}=start(t,'listening',{play:()=>{plays++}});
  const a=tracks[0],deadline=state.saved.deadline;
  await turn();at(5200);a.currentTime=5;a.pause();
  const stale=a.onpause;
  assert.equal(typeof stale,'function');
  stale();await turn();
  assert.equal(plays,2);
  assert.equal(a.currentTime,5);
  assert.equal(a.paused,false);
  assert.match(state.saved.interruptions[0],/paused unexpectedly/);
  at(5300);a.pause();a.onpause();await turn();
  assert.ok(find('#enable-audio'));
  refresh(12000);stale();
  assert.equal(plays,2);
  find('#enable-audio').click();await turn();
  assert.equal(plays,3);assert.equal(a.currentTime,12);
  assert.equal(state.saved.deadline,deadline);
  a.currentTime=450;a.ended=true;at(TRACK+20);a.onended();
  assert.equal(tracks[1].paused,false);
  stale();await turn();
  assert.equal(a.paused,true);
  assert.equal(plays,4);
});

check('a retired WebKit player cannot become audible beside the new part on foregrounding',t=>{
  const {tracks,refresh,state}=start(t,'listening');
  const first=tracks[0],second=tracks[1],deadline=state.saved.deadline;
  first.currentTime=450;first.ended=true;first.muted=false;second.muted=false;
  refresh(TRACK+20);
  assert.equal(first.muted,true);
  assert.equal(second.muted,false);
  for(const event of ['onplay','onplaying']){
    first.ended=false;first.paused=false;
    first[event]();
    assert.equal(first.paused,true);
    assert.equal(second.paused,false);
    assert.equal(second.currentTime,0);
  }
  assert.equal(state.saved.deadline,deadline);
});

check('a playing media element can finish a short tail without cutting the next intro or extending the check',async t=>{
  const {tracks,refresh,at,state,find}=start(t,'listening');
  const first=tracks[0],deadline=state.saved.deadline;
  await turn();
  Object.assign(first,{readyState:4,currentTime:449.65,played:{length:1}});
  refresh(TRACK+40);
  assert.equal(first.paused,false);
  assert.equal(tracks[1].paused,true);
  at(TRACK+400);
  first.currentTime=450;first.ended=true;first.onended();
  assert.equal(first.paused,true);
  assert.equal(tracks[1].currentTime,0);
  assert.equal(tracks[1].paused,false);
  assert.deepEqual(state.saved.interruptions,[]);
  for(let i=1;i<3;i++){tracks[i].currentTime=450;refresh((i+1)*TRACK)}
  // A natural WKWebView run reached the answer-check boundary here.
  Object.assign(tracks[3],{readyState:4,currentTime:448.748387,played:{length:1}});
  await turn();
  refresh(TRACK*4);
  assert.equal(tracks[3].paused,false);
  assert.match(find('#soundstatus').textContent,/Part 4/);
  at(TRACK*4+1252);
  tracks[3].currentTime=450;tracks[3].ended=true;tracks[3].onended();
  assert.equal(tracks[3].paused,true);
  assert.match(find('#soundstatus').textContent,/Check your answers/);
  assert.match(find('#toast').textContent,/01:59/);
  assert.deepEqual(state.saved.interruptions,[]);
  assert.equal(state.saved.deadline,deadline);
  refresh(LISTENING);
  assert.equal(state.results[0].results[0].completedAt,deadline);
});

check('a stalled final tail is recorded once and never delays submission',async t=>{
  const {tracks,refresh,state,find}=start(t,'listening',{elapsed:3*TRACK});
  await turn();
  Object.assign(tracks[3],{readyState:4,currentTime:449.78,played:{length:1}});
  refresh(4*TRACK);
  assert.equal(tracks[3].paused,false);
  refresh(4*TRACK+1800);
  assert.equal(tracks[3].paused,true);
  assert.match(find('#soundstatus').textContent,/Check your answers/);
  refresh(4*TRACK+2500);
  refresh(LISTENING);
  assert.deepEqual(state.results[0].interruptions,['Audio gap between Part 4 and the answer check.']);
  assert.equal(state.results[0].results[0].elapsed,1920);
});

check('losing a short tail at the decoder handoff limit is recorded even within drift tolerance',async t=>{
  for(const [position,delay,ranges] of [[449.8,1400,true],[448.4,0,true],[449.75,0,false]]){
    const {tracks,refresh,state}=start(t,'listening');
    await turn();
    Object.assign(tracks[0],{readyState:4,currentTime:position,played:ranges?{length:1}:undefined});
    refresh(TRACK+delay);
    assert.ok(tracks[0].paused&&!tracks[1].paused);
    assert.ok(Math.abs(tracks[1].currentTime-delay/1000)<.01);
    refresh(TRACK+delay+100);
    assert.deepEqual(state.saved.interruptions,['Audio gap between Part 1 and Part 2.']);
  }
});

check('a decoder that stalls in the last few frames cannot hold up the next part',async t=>{
  const {tracks,refresh,state}=start(t,'listening');
  await turn();
  const deadline=state.saved.deadline;
  Object.assign(tracks[0],{readyState:4,currentTime:449.85,played:{length:1}});
  refresh(TRACK+10);
  assert.equal(tracks[1].paused,true);
  refresh(TRACK+1900);
  assert.equal(tracks[0].paused,true);
  assert.equal(tracks[1].paused,false);
  assert.ok(Math.abs(tracks[1].currentTime-1.9)<.001);
  assert.deepEqual(state.saved.interruptions,['Audio gap between Part 1 and Part 2.']);
  assert.equal(state.saved.deadline,deadline);
});

check('a delayed boundary pulse or a queued WebKit end cannot replay the preceding part',async t=>{
  for (const early of [true,false]){
    const calls=[];
    const {tracks,at,state}=start(t,'listening',{play:i=>{calls.push(i)}});
    await turn();
    const prior=tracks[0];
    Object.assign(prior,{currentTime:450,readyState:4,played:{length:1},paused:true,ended:false});
    if(early){
      at(TRACK-1);prior.onpause();
      assert.deepEqual(calls,[0]);
    }
    at(TRACK+400);prior.ended=true;prior.onended();
    assert.deepEqual(calls,[0,1]);
    assert.equal(tracks[1].currentTime,0);
    assert.deepEqual(state.saved.interruptions,[]);
  }
});

check('a blocked player stays silent on foregrounding until a valid gesture rejoins the live position',async t=>{
  for (const muted of [false,true]){
    let attempts=0;
    const {tracks,refresh,find,state}=start(t,'listening',{
      setup:items=>{items[0].muted=muted},
      play:()=>{if(!attempts++)return Promise.reject(Object.assign(Error(),{name:'NotAllowedError'}))}
    });
    const deadline=state.saved.deadline,a=tracks[0];
    await turn();refresh(8100);
    assert.equal(a.muted,true);
    for(const kind of ['onplay','onplaying']){
      a.paused=false;a[kind]();assert.equal(a.paused,true);
    }
    find('#enable-audio').click();await turn();
    assert.equal(a.muted,muted);
    assert.equal(a.paused,false);
    assert.ok(Math.abs(a.currentTime-8.1)<.001);
    assert.equal(attempts,2);
    assert.equal(state.saved.deadline,deadline);
  }
});

check('a hidden Listening pane cannot overwrite scroll during an automatic part change in review',t=>{
  const {find,tracks,send,refresh,state}=start(t,'listening');
  const deadline=state.saved.deadline;
  find('[data-nav="8"]').click();
  find('#right').scrollTop=270;
  find('#check').click();
  // A browser reports zero for a pane while display:none is in force.
  find('#right').scrollTop=0;
  send(find('#right'),'scroll');
  tracks[0].currentTime=450;tracks[0].ended=true;
  refresh(TRACK+20);
  assert.ok(find('#review-page'));
  assert.equal(state.saved.part,1);
  assert.deepEqual(state.saved.scroll[0],[0,270]);
  assert.equal(state.saved.deadline,deadline);
  assert.deepEqual(state.saved.interruptions,[]);
  assert.equal(tracks[1].paused,false);
  find('#review-back').click();
  find('[data-part="0"]').click();
  assert.equal(find('#right').scrollTop,270);
  assert.equal(tracks[1].paused,false);
});

for (const action of ['drop','ArrowRight','select','Backspace']) {
  for (const delta of [-1,0]) check('word bank '+action+' at '+delta+' ms relative to expiry is atomic',t=>{
    const ui=start(t,'full',{original:true}),end=LISTENING+HOUR;
    ui.refresh(end-1000);
    ui.find('[data-part="1"]').click();
    assert(ui.find('.q-tokens'));
    for(const [n,value] of [[24,'A'],[25,'B']]){
      const field=ui.find('[data-q="'+n+'"] select');
      field.value=value;ui.send(field,'change');
    }
    const grip=ui.find('[data-q="24"] .q-grip'),select=ui.find('[data-q="24"] select');
    const target=ui.find('[data-q="25"] .q-drop');
    const dataTransfer={types:[],setData(type){this.types.push(type)}};
    if(action==='drop'){
      ui.send(grip,'dragstart',{dataTransfer});
      assert(ui.send(target,'dragover',{dataTransfer}).defaultPrevented);
    }
    ui.at(end+delta);
    // A successful write can itself span the deadline.
    ui.state.onSave=s=>{if(s.section==='reading'&&s.answers[24]!=='A')ui.at(end+1)};
    if(action==='drop'){
      ui.send(target,'drop',{dataTransfer});ui.send(grip,'dragend',{dataTransfer});
    }else if(action==='select'){
      select.value='C';ui.send(select,'change');
    }else ui.send(grip,'keydown',{key:action});
    ui.refresh(end+25);
    const accepted={drop:{24:'',25:'A'},ArrowRight:{24:'',25:'B',26:'A'},
      select:{24:'C',25:'B'},Backspace:{24:'',25:'B'}};
    const verify=()=>{
      const s=ui.state.saved;
      assert.equal(s.section,'writing');assert.equal(s.results.length,2);
      assert.deepEqual(s.results[1].answers,delta===0?{24:'A',25:'B'}:accepted[action]);
      assert.deepEqual(s.answers,{});assert.equal(s.focus,1);
    };
    verify();select.value='D';ui.send(select,'change');ui.send(grip,'keydown',{key:'ArrowLeft'});verify();
  });
}

check('an in-progress paper from before word banks retains its controls and repeated answers through recovery',t=>{
  const prior=start(t,'reading',{original:true});
  prior.find('[data-part="1"]').click();
  const old=prior.state.saved;
  delete old.bankVersion;
  old.answers={24:'A',25:'A'};
  const ui=start(t,'reading',{saved:old,original:true,elapsed:4000});
  assert.equal(ui.find('.q-tokens'),null);
  const fields=n=>ui.find('[data-q="'+n+'"] select');
  assert.equal(fields(24).value,'A');assert.equal(fields(25).value,'A');
  fields(26).value='A';ui.send(fields(26),'change');
  assert.deepEqual(ui.state.saved.answers,{24:'A',25:'A',26:'A'});
  assert.equal(ui.state.saved.deadline,old.deadline);
});

check('reading arrows revisit the start of a passage without losing the Part tab bookmark',t=>{
  const {find,send,state}=start(t,'reading');
  const deadline=state.saved.deadline;
  const offsets=()=>['#left','#right'].map(id=>find(id).scrollTop);
  const scroll=(left,right)=>{
    find('#left').scrollTop=left;find('#right').scrollTop=right;
    send(find('#left'),'scroll');send(find('#right'),'scroll');
  };
  const cross=()=>{
    find('[data-part="0"]').click();
    find('[data-nav="13"]').click();find('#next').click();
    assert.deepEqual(offsets(),[0,0]);
    assert.equal(state.saved.focus,14);
  };
  find('[data-part="1"]').click();scroll(201,846);
  cross();
  find('#prev').click();
  find('[data-part="1"]').click();
  assert.deepEqual(offsets(),[201,0]);
  cross();scroll(133,326);scroll(0,196);
  find('[data-part="0"]').click();find('[data-part="1"]').click();
  assert.deepEqual(offsets(),[0,196],'a new manual scroll supersedes the earlier bookmark');
  assert.equal(state.saved.deadline,deadline);
});

check('last Reading arrow honours the deadline even when the timer callback is late',t=>{
  const {find,at,state,doc}=start(t,'full');
  at(LISTENING);
  doc.defaultView.dispatchEvent(new doc.defaultView.Event('focus'));
  find('[data-part="2"]').click();find('[data-nav="40"]').click();
  const end=LISTENING+HOUR;
  at(end-1);find('#next').click();assert.ok(find('#review-page'));
  assert.equal(state.saved.results.length,1);
  find('#prev').click();at(end);
  find('#next').click();
  assert.equal(find('#review-page'),null);
  assert.ok(find('#essay'));
  assert.equal(state.saved.results.length,2);
  assert.equal(state.saved.results[1].expired,true);
  assert.equal(state.saved.section,'writing');
  assert.equal(state.saved.deadline,state.saved.startedAt+end+HOUR);
});

check('a previous Reading passage stays bookmarked across reload but is absent from submitted answers',t=>{
  const ui=start(t,'reading');
  delete ui.state.saved.passageBookmarks;
  const resume=(saved,elapsed)=>start(t,'reading',{elapsed,saved:JSON.parse(JSON.stringify(saved))});
  const legacy=resume(ui.state.saved,500);
  legacy.find('[data-part="1"]').click();
  legacy.find('#left').scrollTop=201;
  legacy.find('[data-part="0"]').click();
  legacy.find('[data-nav="13"]').click();legacy.find('#next').click();
  assert.equal(legacy.find('#left').scrollTop,0);
  legacy.find('#prev').click();
  const reopened=resume(legacy.state.saved,900);
  reopened.find('[data-part="1"]').click();
  assert.equal(reopened.find('#left').scrollTop,201);
  assert.equal(reopened.state.saved.deadline,ui.state.saved.deadline);
  reopened.refresh(HOUR);
  assert.equal('passageBookmarks' in reopened.state.results[0].results[0],false);
});

check('leaving a page retires the player and its clock even if focus or visibility events arrive later',async t=>{
  let plays=0;
  const u=start(t,'full',{elapsed:12000,play(){plays++}});
  await turn();
  assert.equal(plays,1);
  const old=structuredClone(u.state.saved);
  u.send(u.doc.defaultView,'pagehide');
  assert.equal(u.tracks[0].paused,true);
  u.refresh(15000);u.send(u.doc,'visibilitychange');u.refresh(TRACK+1000);
  assert.equal(plays,1);
  assert.deepEqual(u.state.saved,old);
});

check('a hard playback failure follows the next part only when the candidate was following the recording',async t=>{
  for(const browsing of [false,true]){
    const u=start(t,'full',{elapsed:TRACK-2000});
    await turn();
    const deadline=u.state.saved.deadline;
    if(browsing)u.find('[data-part="2"]').click();
    u.tracks[0].onerror(Error('fixture decoder failed'));
    u.refresh(TRACK+1000);
    assert.equal(u.find('#soundstatus').textContent,'Audio · Part 2');
    assert.equal(u.find('#section-name').textContent,browsing?'Part 3':'Part 2');
    assert.equal(u.state.saved.part,browsing?2:1);
    assert.equal(u.state.saved.deadline,deadline);
    assert.equal(u.tracks[1].paused,false);
    assert.equal(u.state.saved.interruptions.length,1);
  }
});

check('reopening after an audio boundary remembers whether the candidate was following or browsing',t=>{
  for(const browsing of [false,true]){
    const u=start(t,'full',{elapsed:TRACK-2000});
    if(browsing)u.find('[data-part="2"]').click();
    const saved=structuredClone(u.state.saved),deadline=saved.deadline;
    const r=start(t,'full',{elapsed:TRACK+1000,saved});
    assert.equal(r.find('#section-name').textContent,browsing?'Part 3':'Part 2');
    assert.equal(r.state.saved.deadline,deadline);
    assert.equal(r.tracks[1].currentTime,1);
    assert.equal(r.tracks[0].paused,true);
  }
});

check('versioned Web practice restores a confirmed cue once and explicitly replaying clears it',async t=>{
  const restored=[];
  const setup=list=>list.forEach((a,i)=>{
    a.speechPlan=2;a.restoreProgress=mark=>restored.push([i,mark.completed]);
  });
  const u=start(t,'listening',{mode:'practice',setup});
  u.at(4500);
  u.tracks[0].oncue({completed:1,silentUntil:4.9});
  const r=start(t,'listening',{setup,saved:u.state.saved,elapsed:5000});
  assert.deepEqual(restored,[[0,1]]);
  const old=r.tracks[0].oncue;
  r.find('#pause').click();r.refresh(5700);r.find('#resume').click();
  assert.deepEqual(restored,[[0,1]],'in-memory pause keeps the live speech cursor');
  r.find('#replay').click();await turn();
  old({completed:2,silentUntil:8});
  assert.equal(r.state.saved.speechProgress,undefined);
  assert.equal(r.tracks[0].currentTime,0);
  assert.deepEqual(restored,[[0,1]]);
});

check('strict writing accepts platform CRLF for a local paragraph break only',t=>{
  const ui=start(t,'writing'),field=ui.find('#essay');
  field.value='First line.\n\nSecond line. ';
  ui.send(field,'input');field.select();ui.send(field,'copy');
  ui.find('#next').click();
  const target=ui.find('#essay'),paste=text=>ui.send(target,'paste',{clipboardData:{getData:()=>text}}).defaultPrevented;
  assert.equal(paste('First line.\r\n\r\nSecond line. '),false);
  assert.equal(paste('First line.\n\nSecond line. '),false);
  for(const text of ['First line.\r\rSecond line. ','First line.\r\nSecond line. ','First line.\n\nSecond line.',
    'First Line.\r\n\r\nSecond line. ','First line.\n\nSecond line. \n','',undefined])assert.equal(paste(text),true);
  assert.equal(ui.send(target,'paste',{}).defaultPrevented,true);
});

check('a seek is not decoder progress after a resolved start or a partly played pending start',async t=>{
  for(const pending of [false,true]){
    let pos=0,plays=0,release;
    const seeks=[];
    const {refresh,tracks,find,state}=start(t,'listening',{
      play(){
        if(++plays===1&&pending)return new Promise(resolve=>{release=resolve});
      },
      setup:items=>Object.defineProperty(items[0],'currentTime',{
        get:()=>pos,set(value){seeks.push(value);pos=value}
      })
    });
    await turn();
    const player=tracks[0],deadline=state.saved.deadline;
    pos=1;refresh(1000);
    for(let ms=1200;ms<=6000;ms+=200)refresh(ms);
    assert.equal(seeks.length,1);
    assert.equal(find('#enable-audio'),null);
    for(let ms=6200;ms<=15000;ms+=200)refresh(ms);
    assert.equal(seeks.length,1);assert.equal(plays,1);
    assert.equal(player.paused,true);assert.equal(player.muted,true);
    assert.match(find('#soundstatus').textContent,/Playback stalled/);
    assert.deepEqual(state.saved.interruptions,['Audio resynchronised after interruption.',
      'Playback stalled in Part 1. The clock continued.']);
    const button=find('#enable-audio');
    button.click();button.click();release?.();await turn();
    assert.equal(seeks.length,2);assert.equal(plays,2);assert.equal(pos,15);
    assert.equal(find('#enable-audio,#pause,#replay'),null);
    pos=18;refresh(18000);
    assert.equal(state.saved.deadline,deadline);
    assert.equal(plays,2);assert.equal(seeks.length,2);
  }
});

check('decoder progress after correction permits a later recovery and never blocks the next part',async t=>{
  const {tracks,refresh,state,find}=start(t,'listening');await turn();
  const a=tracks[0],deadline=state.saved.deadline;
  a.currentTime=1;refresh(3000);assert.equal(a.currentTime,3);
  a.currentTime=3.3;refresh(3350);refresh(5300);
  assert.ok(a.currentTime>5);assert.equal(find('#enable-audio'),null);
  a.currentTime=450;a.ended=true;refresh(TRACK+50);await turn();
  assert.equal(tracks[1].currentTime,0);assert.equal(tracks[1].paused,false);
  tracks[1].currentTime=12;refresh(TRACK+12020);
  assert.equal(find('#enable-audio'),null);assert.equal(state.saved.deadline,deadline);
  assert.deepEqual(state.saved.interruptions,['Audio resynchronised after interruption.']);
});

check('played ranges expose a lost intro, a middle gap or an early end despite an ended event',async t=>{
  for(const [ranges,resume,gap] of [
    [[[0,125],[136,450]],0,true],[[[0,410]],0,true],[[[.7,450]],0,true],
    [[[0,125],[125.005,450]],0,false],[[[17.5,450]],17500,false],
    [[[17.5,41],[42,450]],17500,true],[[[0,450]],0,false]
  ]){
    const {tracks,refresh,state}=start(t,'listening',{elapsed:resume});await turn();
    const deadline=state.saved.deadline;
    Object.assign(tracks[0],{currentTime:ranges.at(-1)[1],ended:true,paused:true,
      played:{length:ranges.length,start:i=>ranges[i][0],end:i=>ranges[i][1]}});
    refresh(TRACK+100);refresh(TRACK+300);
    assert.deepEqual(state.saved.interruptions,gap?['Playback gap in Part 1.']:[],JSON.stringify(ranges));
    assert.equal(state.saved.deadline,deadline);assert.equal(tracks[1].currentTime,0);
  }
});

check('a known forward correction is not reported twice by the outgoing media ranges',async t=>{
  const {tracks,refresh,state}=start(t,'listening');await turn();
  const first=tracks[0];first.currentTime=1;refresh(3000);
  Object.assign(first,{currentTime:450,ended:true,paused:true,
    played:{length:2,start:i=>[0,3][i],end:i=>[1,450][i]}});
  refresh(TRACK+100);
  assert.deepEqual(state.saved.interruptions,['Audio resynchronised after interruption.']);
});

check('a stalled local narration can rejoin the live clock without marking a cue complete',async t=>{
  const calls=[];
  const {tracks,refresh,state,find}=start(t,'listening',{
    play:i=>{calls.push(i)},setup:items=>{items[0].restoreProgress=()=>{}}
  });await turn();
  const a=tracks[0],deadline=state.saved.deadline;
  refresh(160);a.paused=true;a.onerror(Object.assign(Error('Speech stalled'),{stalled:true}));
  refresh(4700);
  assert.equal(state.saved.speechProgress,undefined);
  assert.deepEqual(state.saved.interruptions,['Playback stalled in Part 1. The clock continued.']);
  find('#enable-audio').click();await turn();
  assert.equal(calls.length,2);assert.ok(Math.abs(a.currentTime-4.7)<.001);
  assert.equal(state.saved.deadline,deadline);
});

check('rounded seeks and a final decoder sample cannot sustain a seek loop in either mode',async t=>{
  for(const mode of ['strict','practice']){
    for(const rounding of [.002,.006,.099]){
      let pos=0,corrections=0;
      const {tracks,refresh,find,state}=start(t,'listening',{mode,setup:items=>{
        Object.defineProperty(items[0],'currentTime',{get:()=>pos,set:v=>{pos=v+rounding;corrections++}});
      }});
      await turn();const deadline=state.saved.deadline;
      pos=1;
      for(let ms=1014;ms<16000;ms+=200)refresh(ms);
      assert.equal(corrections,1);
      assert.equal(tracks[0].paused,true);assert.ok(find('#enable-audio'));
      assert.equal(state.saved.deadline,deadline);
      if(mode==='practice'){
        find('#replay').click();await turn();
        assert.equal(find('#enable-audio'),null);
        assert.equal(tracks[0].paused,false);
      }else assert.equal(find('#replay'),null);
    }
  }
});

check('a pause after a completed forward seek resumes once without another jump',async t=>{
  let plays=0;
  const {tracks,state,find,refresh,at}=start(t,'listening',{play:()=>{plays++}});
  const first=tracks[0],deadline=state.saved.deadline;await turn();
  first.currentTime=1;refresh(3000);
  assert.equal(first.currentTime,3);
  at(3100);first.pause();first.onpause();await turn();
  assert.equal(plays,2);assert.equal(first.paused,false);assert.equal(first.currentTime,3);
  assert.equal(find('#enable-audio'),null);
  at(3300);first.pause();first.onpause();await turn();
  assert.equal(plays,2);assert.ok(find('#enable-audio'));assert.equal(state.saved.deadline,deadline);
});

check('an early media end is visible at once and cannot restart from the beginning',async t=>{
  let calls=0;
  const {tracks,state,find,at,refresh}=start(t,'listening',{play:()=>{calls++}});
  const a=tracks[0],deadline=state.saved.deadline;await turn();
  Object.assign(a,{currentTime:410,ended:true,paused:true,played:{length:1,start:()=>0,end:()=>410}});
  at(410000);a.onended();
  assert.ok(find('#enable-audio'));assert.equal(calls,1);
  assert.deepEqual(state.saved.interruptions,['Playback stalled in Part 1. The clock continued.']);
  refresh(414000);find('#enable-audio').click();await turn();
  // If the seek cannot leave the ended state, never call play at the end.
  assert.equal(calls,1);assert.equal(a.currentTime,414);
  assert.equal(state.saved.deadline,deadline);
  refresh(TRACK+200);assert.equal(calls,2);assert.equal(tracks[1].paused,false);
});

check('a horizontal table offset survives checkpoints without replacing pane positions',t=>{
  const {find,send,state,refresh}=start(t,'reading',{original:true});
  find('[data-part="1"]').click();find('[data-nav="21"]').click();
  const table=find('.q-match-frame'),before=state.saved;
  find('#left').scrollTop=47;find('#right').scrollTop=340;
  table.scrollLeft=78;send(table,'scroll');send(find('#right'),'scroll');
  assert.equal(state.saved,before,'scroll events do not write to storage');
  refresh(6100);
  const saved=JSON.parse(JSON.stringify(state.saved));
  const next=start(t,'reading',{original:true,elapsed:7500,saved});
  assert.equal(next.find('#left').scrollTop,47);
  assert.equal(next.find('#right').scrollTop,340);
  assert.equal(next.find('.q-match-frame').scrollLeft,78);
  assert.equal(next.state.saved.deadline,before.deadline);
  next.find('[data-part="0"]').click();next.find('[data-part="1"]').click();
  assert.equal(next.find('.q-match-frame').scrollLeft,78);
});

check('coalesced layout corrections never defer expiry or commit a retired answer pane',t=>{
  const {doc,find,state,at,refresh}=start(t,'reading',{original:true});
  const resized=new Map();
  doc.defaultView.ResizeObserver=class {
    constructor(callback){this.callback=callback}
    observe(pane){resized.set(pane,this.callback)}
    disconnect(){}
  };
  find('[data-part="1"]').click();
  const pane=find('#right'),field=find('[data-q="21"] input[value="C"]');
  let width=500,changes=0;
  Object.defineProperty(pane,'clientWidth',{get:()=>width});
  pane.getBoundingClientRect=()=>({top:0,bottom:300});
  field.getBoundingClientRect=()=>({left:10,right:23,top:420-pane.scrollTop,bottom:433-pane.scrollTop});
  field.click();field.focus();resized.get(pane)();
  state.onSave=()=>changes++;
  for(const [ms,w] of [[100,360],[200,320]]){
    at(ms);width=w;pane.scrollTop=0;resized.get(pane)();
  }
  refresh(300);assert.equal(changes,0);
  refresh(420);assert.equal(changes,1);
  assert.deepEqual(state.saved.scroll[1],[0,138]);
  assert.equal(state.saved.answers[21],'C');
  refresh(HOUR-30);width=300;pane.scrollTop=0;resized.get(pane)();
  refresh(HOUR);
  const before=changes;
  resized.get(pane)();refresh(HOUR+1000);
  assert.equal(changes,before);assert.equal(state.results.length,1);
  const completed=state.results[0].results[0];
  assert.equal(completed.answers[21],'C');
  assert.equal(completed.completedAt,state.saved.deadline);
});

check('old matching answers reopen in view without overriding an explicit left edge',t=>{
  const original=start(t,'reading',{original:true});
  original.find('[data-part="1"]').click();
  original.find('[data-nav="21"]').click();
  original.find('[data-q="21"] input[value="C"]').click();
  const initial=original.state.saved;
  const reopen=(offset,top=240)=>{
    const saved=structuredClone(initial);
    saved.scroll[1]=[83,460,...offset];
    const ui=start(t,'reading',{original:true,elapsed:3500,saved,setup:(_,w)=>{
      const proto=w.HTMLElement.prototype;
      Object.defineProperty(proto,'clientWidth',{get(){return this.matches('.q-match-frame')?140:160}});
      Object.defineProperty(proto,'scrollWidth',{get(){return this.matches('.q-match-frame')?240:160}});
      proto.getBoundingClientRect=function(){
        if(this.matches('.q-match-frame'))return {left:0,right:140};
        if(this.matches('input:checked'))return {left:195,right:208,top,bottom:top+13};
        return {top:180,bottom:600};
      };
    }});
    assert.equal(ui.find('#left').scrollTop,83);assert.equal(ui.find('#right').scrollTop,460);
    assert.equal(ui.doc.activeElement,ui.doc.body);
    assert.equal(ui.state.saved.deadline,initial.deadline);assert.equal(ui.state.saved.answers[21],'C');
    return ui;
  };
  const legacy=reopen([]);
  assert.equal(legacy.find('.q-match-frame').scrollLeft,72);
  assert.equal(reopen([],720).find('.q-match-frame').scrollLeft,0,'preserve a location away from the question');
  assert.equal(reopen([[0]]).find('.q-match-frame').scrollLeft,0);
  assert.equal(reopen([[45]]).find('.q-match-frame').scrollLeft,45);
  const frame=legacy.find('.q-match-frame');
  frame.scrollLeft=0;legacy.send(frame,'scroll');legacy.refresh(9800);
  assert.deepEqual(legacy.state.saved.scroll[1],[83,460,[0]]);
  // A wide layout clamps scrollLeft to zero. A passage-only scroll in
  // that layout must keep the last deliberate narrow-screen offset.
  for(const offset of [0,45]){
    const wide=reopen([[offset]]),table=wide.find('.q-match-frame');
    Object.defineProperty(table,'clientWidth',{value:240});
    table.scrollLeft=0;
    wide.find('#left').scrollTop=105;
    wide.send(wide.find('#left'),'scroll');wide.refresh(9800);
    assert.deepEqual(wide.state.saved.scroll[1],[105,460,[offset]]);
  }
});

check('an immediate Web reload can carry pending reflow coordinates only to the same saved view',t=>{
  const key='oirp:pending-view',items=new Map(),resized=new Map();
  const setup=(_,w)=>{
    w.oirpWeb=true;
    Object.defineProperty(w,'sessionStorage',{value:{
      getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)
    }});
    w.ResizeObserver=class {
      constructor(callback){this.callback=callback}
      observe(pane){resized.set(pane,this.callback)}
      disconnect(){}
    };
  };
  const {doc,find,state,at,send}=start(t,'reading',{original:true,setup});
  find('[data-part="1"]').click();
  const pane=find('#right'),table=find('.q-match-frame'),field=find('[data-q="21"] input[value="C"]');
  let width=500;
  Object.defineProperty(pane,'clientWidth',{get:()=>width});
  pane.getBoundingClientRect=()=>({top:0,bottom:300});
  field.getBoundingClientRect=()=>({left:10,right:23,top:420-pane.scrollTop,bottom:433-pane.scrollTop});
  field.click();field.focus();resized.get(pane)();
  const saved=structuredClone(state.saved);
  at(50);width=320;pane.scrollTop=0;table.scrollLeft=63;resized.get(pane)();
  send(doc.defaultView,'pagehide');
  const pending=items.get(key);
  assert.ok(pending);
  assert.ok(JSON.parse(pending).every(Number.isFinite),'no paper, note or answer text');
  assert.deepEqual(state.saved,saved);
  const restore=(entry,change=()=>{})=>{
    items.set(key,entry);
    const ui=start(t,'reading',{original:true,elapsed:120,saved:structuredClone(saved),
      setup:(a,w)=>{setup(a,w);change(w)}});
    assert.equal(items.has(key),false);
    assert.equal(ui.state.saved.answers[21],'C');assert.equal(ui.state.saved.deadline,saved.deadline);
    return [ui.find('#right').scrollTop,ui.find('.q-match-frame').scrollLeft];
  };
  assert.deepEqual(restore(pending),[138,63]);
  assert.deepEqual(restore(pending,w=>{w.innerWidth+=1}),[0,0]);
  assert.deepEqual(restore('invalid'),[0,0]);
  assert.deepEqual(restore(pending.slice(0,-1)+',"other"]'),[0,0]);
  const attempt=saved.viewTicket;
  delete saved.viewTicket;
  assert.deepEqual(restore(pending),[0,0],'new sitting with matching clock values');
  saved.viewTicket=attempt;saved.mode='practice';
  assert.deepEqual(restore(pending),[0,0],'mode changed');
  saved.mode='strict';saved.lastSeen++;
  assert.deepEqual(restore(pending),[0,0]);
});
