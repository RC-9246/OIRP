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
function start(t, skill, {elapsed = 0, play, reduced = false, saved, mode = 'strict'} = {}) {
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
  const state = {discarded:false, results:[], onSave:null};
  const session = saved || w.Session.create(skill, mode, tracks.map(a => a.duration), epoch);
  w.Exam.start({
    root:find('main'), session, tracks, tr:en => en,
    paper:{listening:w.LISTENING, reading:w.READING, writing:w.WRITING},
    prefs:{contrast:'normal',font:0},
    save(snapshot) {
      state.saved = structuredClone(snapshot);
      state.onSave?.(state.saved);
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

check('a forward audio correction is checkpointed before the next periodic save', t => {
  const {tracks, refresh, state} = start(t, 'listening');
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
    tracks[i].currentTime = [448.25,450,449.75,450][i];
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
