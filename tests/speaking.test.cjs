// Replays the speaking controller with a virtual wall clock and synthetic bridge.
// No hardware access, API calls, recorded voices, or browser dependencies.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../web/speaking.js'), 'utf8');

function rig({strict = true, denied = false, failVoice = false, stuckVoice = false, voiceDelay = 0,
              recordDelay = 0, failSave = false, play, lock, permission, level = () => 0.1, prompts} = {}) {
  const listeners = {}, timers = new Map(), log = [], finished = [], views = [];
  let count = 0, now = 0, recording = false, serial = 0, exited = 0, openedAt = 0;
  const elements = {};
  const hostWindow = new EventTarget();
  const root = {
    ownerDocument: Object.assign(new EventTarget(),{defaultView:hostWindow}),
    set innerHTML(text) { this.html = text; views.push(text); },
    get innerHTML() { return this.html; },
    querySelector(selector) { return elements[selector] ||= {style:{}, value:'', textContent:'', focus() {}, setAttribute() {}}; },
    addEventListener(name, f) { listeners[name] = f; },
    removeEventListener(name) { delete listeners[name]; },
    contains() { return true; }
  };
  const bridge = async (op, params = {}) => {
    log.push([op, now, params]);
    if (op === 'setStrict' && params.value && lock) return lock();
    if (op === 'level') return level(now, now-openedAt);
    if (op === 'record') {
      if (permission) await permission();
      if (denied) throw new Error('permission denied');
      assert.equal(recording, false, 'Two simultaneous recordings');
      if (serial > 0) now += recordDelay;
      openedAt = now;
      recording = true; return true;
    }
    if (op === 'stopRecord') {
      assert.equal(recording, true, 'No active recording');
      recording = false;
      if (failSave && serial > 0) throw new Error('recording failed');
      // Unique, opaque test payloads stand in for native WAV data.
      return Buffer.from('RIFF' + (++serial) + '|' + '0'.repeat(1000)).toString('base64');
    }
    if (op === 'speak' && stuckVoice) return new Promise(() => {});
    if (op === 'speak' && failVoice) throw new Error('no voice');
    if (op === 'speak') {
      assert.equal(recording, false, 'examiner voice leaked into recording');
      now += voiceDelay;
    }
    return true;
  };
  const context = {
    Date: {now: () => now},
    setInterval(fn) { timers.set(++count, fn); return count; },
    clearInterval(n) { timers.delete(n); },
    Audio: class {
      constructor(src) { this.src = src; }
      async play() { log.push(['listen', now, this.src]); if (play) return play(); }
      pause() {} removeAttribute() {} load() {}
    }
  };
  vm.runInNewContext(source, context);
  const controller = context.Speaking.start({root, strict, lang:'en',
    prompts: prompts || context.Speaking.paper, call:bridge,
    finish: r => finished.push(r), exit: () => exited++});
  const settle = async () => { for (let n=0;n<30;n++) await Promise.resolve(); };
  async function step(ms = 250) {
    now += ms;
    for (const callback of [...timers.values()]) callback();
    await settle();
  }
  async function click(action) {
    assert.match(root.html, new RegExp('data-sp="' + action + '"'), action + ' must exist on screen');
    const node = {dataset:{sp:action}, disabled:false};
    listeners.click({target: {closest: () => node}});
    await settle();
  }
  async function check() {
    await settle(); await step(3000); await click('stop-check'); await click('listen');
    await click('start');
  }
  function ended(sampleId) {
    const event = Object.assign(new Event('oirp-sample-ended'),{detail:{sampleId}});
    hostWindow.dispatchEvent(event);
  }
  function pulse() {
    const detail={};
    hostWindow.dispatchEvent(Object.assign(new Event('oirp-clock'),{detail}));
    return detail.nextIn;
  }
  return {root, views, log, elements, ended, pulse, timers, finished, step, click, settle, check, controller,
    get recording() {return recording;}, get now() {return now;},
    get exited() {return exited;}, paper:context.Speaking.paper};
}

test('strict interview runs to completion once, without preflight audio or examiner voice', async () => {
  const sim = rig();
  await sim.check();
  assert.equal(sim.log.filter(e => e[0] === 'listen').length, 1);
  const start = sim.now;
  let prepAt = null, talkAt = null;
  while (!sim.finished.length && sim.now < 900000) {
    if (sim.root.html.includes('data-stage="prepare"')) prepAt ??= sim.now;
    if (sim.root.html.includes('data-stage="talk"')) talkAt ??= sim.now;
    assert.doesNotMatch(sim.root.html, /data-sp="(repeat|skip|next|pause|unrecorded|listen)"/);
    await sim.step();
  }
  assert.equal(sim.finished.length, 1);
  const result = sim.finished[0];
  assert.equal(talkAt - prepAt, 60000);
  assert.ok((sim.now - start) >= 660000 && (sim.now - start) <= 840000);
  const longTurn = result.clips.find(c => c.prompt === sim.paper.card);
  assert.ok(longTurn);
  const talkStop = sim.log.find(e => e[0] === 'stopRecord' && e[1] > talkAt);
  assert.equal(talkStop[1] - talkAt, 120000);
  assert.deepEqual([...new Set(result.clips.map(c => c.part))], [1,2,3]);
  assert.ok(result.clips.length >= 12);
  assert.ok(result.clips.every(c => !Buffer.from(c.base64, 'base64').toString().startsWith('RIFF1|')));
  assert.equal(sim.recording, false);
  assert.deepEqual(sim.log.filter(e => e[0] === 'setStrict').map(e => e[2].value), [true, false]);
  await sim.step(2000000);
  assert.equal(sim.finished.length, 1);
  assert.equal(sim.timers.size, 0);
});

test('refused microphone never unlocks a strict attempt, permits unrecorded practice', async () => {
  const strict = rig({denied:true}); await strict.settle();
  assert.doesNotMatch(strict.root.html, /data-sp="unrecorded"/);
  await strict.click('retry'); await strict.click('exit');
  assert.equal(strict.exited, 1); assert.equal(strict.timers.size, 0);
  const practice = rig({strict:false, denied:true}); await practice.settle();
  await practice.click('unrecorded');
  await practice.click('repeat');
  assert.equal(practice.log.filter(e => e[0] === 'speak').length, 2);
  await practice.click('next');
  assert.equal(practice.log.filter(e => e[0] === 'speak').length, 3);
  await practice.controller.destroy();
  assert.equal(practice.timers.size, 0);
  assert.equal(practice.finished.length, 0);
});

test('native speech failure does not start an answer in strict mode', async () => {
  const sim = rig({failVoice:true});
  await sim.check();
  assert.equal(sim.recording, false);
  assert.equal(sim.finished.length, 0);
  assert.match(sim.root.html, /voice/i);
  await sim.click('exit');
  assert.equal(sim.timers.size,0);
});

test('silence after active speech advances early, silence alone does not', async () => {
  const sim = rig({level:t => t < 9500 ? 0.06 : 0.0001});
  const quiet = rig({level:() => 0});
  await sim.check(); await quiet.check();
  for (let n=0;n<66;n++) { await sim.step(); await quiet.step(); }
  assert.ok(sim.log.filter(e => e[0] === 'speak').length >= 2);
  assert.equal(quiet.log.filter(e => e[0] === 'speak').length,1);
  await sim.controller.destroy(); await quiet.controller.destroy();
  assert.equal(sim.recording || quiet.recording,false);
});

test('abandon confirmation keeps the exam clock running and clears capture', async () => {
  const sim = rig();
  await sim.check(); await sim.click('leave');
  await sim.step(40000);
  assert.ok(sim.log.filter(e => e[0] === 'speak').length >= 2);
  await sim.click('discard');
  assert.equal(sim.recording,false);
  assert.equal(sim.exited,1);
  assert.equal(sim.timers.size,0);
  assert.equal(sim.finished.length,0);
});

test('untrusted question text is never interpreted as markup', async () => {
  const sim = rig({strict:false,prompts:{intro:['<img src=x onerror=bad()>'], card:'Card',
    discussion:['Discussion'], follow:['Follow']}});
  await sim.check();
  assert.doesNotMatch(sim.root.html, /<img/);
  assert.match(sim.root.html, /&lt;img/);
  await sim.controller.destroy();
});

test('a long suspension interrupts the attempt instead of providing additional time', async () => {
  const sim = rig();
  await sim.check();
  await sim.step(900000);
  assert.match(sim.root.html,/data-stage="interrupted"/);
  assert.equal(sim.recording,false);
  assert.equal(sim.finished.length,0);
  assert.equal(sim.log.filter(e => e[0]==='setStrict').at(-1)[2].value,false);
  await sim.click('exit');
  assert.equal(sim.exited,1);
});

test('strict interview shows a stable part countdown across examiner and answer', async () => {
  const sim = rig();
  await sim.check();
  assert.match(sim.root.html, /<time data-timer>04:30/);
  await sim.step(27000);
  assert.match(sim.root.html, /<time data-timer>04:03/);
  await sim.controller.destroy();
});

test('a stalled examiner cannot silently skip a question or mark a completed attempt', async () => {
  const sim = rig({stuckVoice:true});
  await sim.check();
  await sim.step(27000);
  assert.equal(sim.log.filter(e => e[0] === 'speak').length,1);
  assert.ok(sim.log.some(e => e[0] === 'stopSpeech'));
  assert.match(sim.root.html,/data-stage="interrupted"/);
  assert.equal(sim.recording,false);
  assert.equal(sim.finished.length,0);
  await sim.click('exit');
  assert.equal(sim.exited,1);
});

test('a voice completion racing a late timer cannot silently skip the question', async () => {
  const sim = rig({voiceDelay:27001});
  await sim.check();
  assert.match(sim.root.html,/data-stage="interrupted"/);
  assert.equal(sim.log.filter(e => e[0] === 'speak').length, 1);
  assert.equal(sim.log.filter(e => e[0] === 'record').length, 1, 'only preflight');
  assert.equal(sim.finished.length, 0);
  assert.equal(sim.log.filter(e => e[0]==='setStrict').at(-1)[2].value, false);
  await sim.click('exit');
});

test('a microphone opened after the answer deadline interrupts and releases the recorder', async () => {
  const sim = rig({recordDelay:28000});
  await sim.check();
  assert.match(sim.root.html,/data-stage="interrupted"/);
  assert.equal(sim.log.filter(e => e[0] === 'record').length,2,'preflight and first turn');
  assert.equal(sim.recording,false);
  assert.equal(sim.finished.length,0);
  assert.equal(sim.log.filter(e => e[0]==='setStrict').at(-1)[2].value, false);
  await sim.click('exit');
});

test('failure to finalise a recording never submits an incomplete interview', async () => {
  const sim = rig({failSave:true});
  await sim.check();
  await sim.step(27000);
  assert.match(sim.root.html,/data-stage="interrupted"/);
  assert.equal(sim.log.filter(e => e[0] === 'speak').length, 1);
  assert.equal(sim.recording,false);
  assert.equal(sim.finished.length,0);
  await sim.click('exit');
});

test('the two-minute long turn starts after the microphone is ready', async () => {
  const sim = rig({recordDelay:1000});
  await sim.check();
  while (!sim.root.html.includes('data-stage="talk"') && sim.now < 450000) await sim.step(250);
  assert.match(sim.root.html,/data-stage="talk"/);
  const ready = sim.now;
  assert.equal(sim.recording,true);
  while (sim.root.html.includes('data-stage="talk"') && sim.now-ready < 130000) await sim.step(250);
  const stopped = sim.log.find(e => e[0]==='stopRecord' && e[1] > ready);
  assert.equal(stopped[1] - ready,120000);
  await sim.controller.destroy();
  assert.equal(sim.recording,false);
});

test('short voiced answers preserve the three-minute second part and a full one-minute long turn', async () => {
  const sim = rig({level:(_,elapsed) => elapsed<=2000 ? 0.1 : 0});
  await sim.check();
  const firstP2 = () => sim.log.find(e => e[0]==='speak' && e[2].text.startsWith('Now I'));
  const firstP3 = () => sim.log.find(e => e[0]==='speak' && e[2].text===sim.paper.discussion[0]);
  let talkAt;
  while (!firstP3() && sim.now < 650000) {
    if (sim.root.html.includes('data-stage="talk"')) talkAt ??= sim.now;
    await sim.step(250);
  }
  const p2 = firstP3()[1] - firstP2()[1];
  assert.ok(p2 >= 180000 && p2 <= 240000, 'Part 2 lasted ' + p2 + ' ms');
  const stopAt = sim.log.find(e => e[0]==='stopRecord' && e[1] > talkAt)[1];
  assert.equal(stopAt-talkAt,60000);
  await sim.controller.destroy();
});

test('practice can complete a full unrecorded interview without synthesising clips', async () => {
  const sim = rig({strict:false,denied:true});
  await sim.settle();
  await sim.click('unrecorded');
  let steps = 0;
  while (!sim.finished.length && ++steps <= 22) await sim.click('next');
  assert.equal(sim.finished.length,1);
  assert.equal(sim.finished[0].recorded,false);
  assert.equal(sim.finished[0].clips.length,0);
  assert.equal(sim.log.filter(e => e[0] === 'stopRecord').length,0);
  assert.equal(sim.log.filter(e => e[0] === 'record').length,1);
  assert.equal(sim.timers.size,0);
});

function deferred() {
  let resolve,reject;
  const promise = new Promise((yes,no) => {resolve=yes; reject=no;});
  return {promise,resolve,reject};
}

test('replaying a failed test clip clears the old message only on successful playback', async () => {
  let count = 0;
  const sim = rig({play:async()=>{ if (!count++) throw Error('offline device'); }});
  await sim.settle(); await sim.click('stop-check'); await sim.click('listen');
  const notice = sim.elements['[data-listen-status]'];
  assert.match(notice.textContent,/Playback failed/);
  await sim.click('start');
  assert.equal(sim.log.some(e=>e[0]==='speak'),false);
  await sim.click('listen');
  assert.match(notice.textContent,/hear yourself clearly/);
  await sim.click('start');
  assert.equal(sim.log.filter(e=>e[0]==='speak').length,1);
  await sim.controller.destroy();
});

test('an outdated playback rejection cannot replace a newer playback or a replacement check', async () => {
  const a=deferred(),b=deferred(); const pending=[a,b];
  const sim=rig({play:()=>pending.shift().promise});
  await sim.settle();await sim.click('stop-check');await sim.click('listen');await sim.click('listen');
  b.resolve();await sim.settle();a.reject(Error('replaced'));await sim.settle();
  assert.doesNotMatch(sim.elements['[data-listen-status]']?.textContent||'',/Playback failed/);
  assert.equal(sim.elements['[data-sp="start"]'].disabled,false);
  await sim.click('retry');await sim.click('stop-check');await sim.click('start');
  assert.equal(sim.log.some(e=>e[0]==='setStrict'),false);
  await sim.controller.destroy();
});

test('back cancels a pending strict interview even if the host confirms later', async () => {
  const ready = deferred();
  const sim = rig({lock:()=>ready.promise});
  await sim.check();
  assert.match(sim.root.html,/data-stage="starting"/);
  await sim.click('exit');
  assert.match(sim.root.html,/data-stage="closing"/);
  assert.equal(sim.timers.size,0);
  ready.resolve(true);await sim.settle();
  assert.equal(sim.exited,1);
  assert.equal(sim.recording,false);
  assert.equal(sim.finished.length,0);
  assert.deepEqual(sim.log.filter(e=>e[0]==='setStrict').map(e=>e[2].value),[true,false]);
  assert.equal(sim.log.filter(e=>e[0]==='record').length,1);
  assert.equal(sim.log.some(e=>e[0]==='speak'),false);
});

test('a negative or failed host acknowledgement allows explicit retry before the clock starts', async () => {
  for(const fail of [false,true]) {
    let first=true;
    const sim=rig({lock:async()=>{if(!first)return true;first=false;if(fail)throw Error('busy');return false;}});
    await sim.check();
    assert.match(sim.root.html,/data-stage="start-error"/);
    assert.doesNotMatch(sim.root.html,/Recording interrupted/);
    assert.equal(sim.log.some(e=>e[0]==='speak'),false);
    assert.equal(sim.recording,false);
    await sim.step(40000);
    await sim.click('start');
    assert.match(sim.root.html,/data-stage="answer"/);
    assert.match(sim.root.html,/04:30/);
    await sim.controller.destroy();
    assert.deepEqual(sim.log.filter(e=>e[0]==='setStrict').map(e=>e[2].value),[true,false,true,false]);
  }
});

test('back shows a pending permission cancellation and discards a late grant exactly once', async () => {
  const p=deferred(),sim=rig({permission:()=>p.promise});
  await sim.settle();await sim.click('exit');
  assert.match(sim.root.html,/data-stage="closing"/);
  assert.match(sim.root.html,/permission/i);
  assert.equal(sim.timers.size,0);
  p.resolve();await sim.settle();
  assert.equal(sim.exited,1);
  assert.equal(sim.recording,false);
  assert.deepEqual(sim.log.map(e=>e[0]),['record','stopRecord']);
  assert.equal(sim.finished.length,0);
});

test('only the current device sample can complete a check without a UI deadline tick',async()=>{
  for(const strict of [true,false]){
    const sim=rig({strict});
    await sim.settle();
    const first=sim.log.find(e=>e[0]==='record')[2].sampleId;
    assert.ok(Number.isSafeInteger(first)&&first>0);
    await sim.step(7999);sim.ended(first);await sim.settle();
    assert.match(sim.root.html,/data-stage="review"/);
    await sim.click('retry');
    const second=sim.log.filter(e=>e[0]==='record').at(-1)[2].sampleId;
    assert.notEqual(second,first);
    sim.ended(first);sim.ended(null);await sim.settle();
    assert.match(sim.root.html,/data-stage="check"/);
    sim.ended(second);sim.ended(second);await sim.settle();
    assert.equal(sim.log.filter(e=>e[0]==='stopRecord').length,2);
    await sim.click('listen');await sim.click('start');
    sim.ended(second);await sim.settle();
    assert.match(sim.root.html,/data-stage="answer"/);
    assert.equal(sim.recording,true);
    assert.deepEqual(Object.keys(sim.log.filter(e=>e[0]==='record').at(-1)[2]),[]);
    await sim.controller.destroy();
  }
});

test('sample completion before the UI receives a delayed record acknowledgement is retained',async()=>{
  const p=deferred(),sim=rig({permission:()=>p.promise});
  await sim.settle();
  const id=sim.log.find(e=>e[0]==='record')[2].sampleId;
  await sim.step(8500);sim.ended(id);p.resolve(true);await sim.settle();
  assert.match(sim.root.html,/data-stage="review"/);
  assert.equal(sim.recording,false);
  assert.equal(sim.log.filter(e=>e[0]==='stopRecord').length,1);
  await sim.controller.destroy();
});

test('the native timer only shortens its final interval and never ends a turn early',async()=>{
  const sim=rig();
  await sim.check();
  assert.equal(sim.pulse(),undefined);
  await sim.step(26000);
  assert.equal(sim.pulse(),undefined);
  await sim.step(123);
  assert.equal(sim.pulse(),0.877);
  assert.equal(sim.recording,true);
  await sim.step(876);
  assert.equal(sim.pulse(),0.001);
  assert.equal(sim.log.filter(e=>e[0]==='speak').length,1);
  await sim.step(1);
  assert.equal(sim.pulse(),undefined);
  assert.equal(sim.log.filter(e=>e[0]==='speak').length,2);
  await sim.controller.destroy();
  assert.equal(sim.pulse(),undefined);
});
