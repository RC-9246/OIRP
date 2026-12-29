'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const dialogue = require('../tools/listening.json');
const source = fs.readFileSync(require.resolve('../browser/speech-tracks.js'), 'utf8');

function simulation({voices, script=dialogue, speed=170, engineMode='normal'}={}) {
  let time=0, counter=0, active, audioTimer;
  const timers=new Map(), listeners=new Set(), spoken=[];
  const after=(action,ms)=>{ timers.set(++counter,{at:time+Math.max(0,ms),action}); return counter };
  const clear=id=>timers.delete(id);
  function advance(delta){
    const end=time+delta;
    for(let i=0;;i++){
      if(i>20000)throw Error('Runaway timer');
      const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next||next[1].at>end)break;
      time=next[1].at;clear(next[0]);next[1].action();
    }
    time=end;
  }
  const installed=['Daniel','Karen','Moira','Samantha'].map((name,i)=>({
    name,lang:['en-GB','en-AU','en-IE','en-US'][i],localService:true
  }));
  const unavailable=[{name:'Cloud',lang:'en',localService:false},{lang:'en-US',name:'Unknown'},
    {name:'Local',lang:'fr',localService:true}];
  const engine={
    getVoices:()=>voices??[...unavailable,...installed],
    addEventListener:(name,fn)=>{assert.equal(name,'voiceschanged');listeners.add(fn)},
    removeEventListener:(name,fn)=>listeners.delete(fn),
    speak(u){
      assert.ok(!active,'Voice overlap');
      if(engineMode==='throw')throw Error('Disabled');
      active=u;
      const entry={u,start:time};
      spoken.push(entry);
      if(engineMode==='hang')return;
      const wpm=typeof speed==='function'?speed(u):speed;
      const elapsed=60000*u.text.split(/\s+/).length/(wpm*u.rate)+75;
      audioTimer=after(()=>{
        entry.end=time;active=undefined;
        if(engineMode==='reject')u.onerror({error:'not-allowed'});
        else u.onend({elapsedTime:elapsed/1000});
      },elapsed);
    },
    cancel(){
      if(!active)return;
      clear(audioTimer);const previous=active;active=undefined;
      // Speech events can be delivered after cancellation and a subsequent play.
      after(()=>previous.onerror?.({error:'canceled'}),1);
    }
  };
  const ctx={
    Date:{now:()=>time},performance:{now:()=>time},setTimeout:after,clearTimeout:clear,
    addEventListener:(name,fn)=>{ctx['on'+name]=fn},
    speechSynthesis:engine,SpeechSynthesisUtterance:class{ constructor(text){this.text=text} },
    OIRPScript:script
  };
  ctx.window=ctx;
  vm.runInNewContext(source,ctx);
  return {ctx,advance,elapseWithoutTimers:ms=>{time+=ms},spoken,engine,unavailable,installed,listeners,
    load:plan=>ctx.browserTracks(plan),publish:list=>{voices=list;for(const fn of listeners)fn()},
    active:()=>active,pending:()=>timers.size};
}

test('Only explicitly installed English voices qualify, including delayed discovery',async()=>{
  const s=simulation({voices:[]});
  const tracks=s.load();
  s.publish(s.unavailable);
  s.advance(120);
  assert.equal(s.listeners.size,1);
  s.publish([...s.unavailable,{name:'Local English',localService:true,lang:'en_GB'}]);
  await (await tracks)[0].play();
  assert.equal(s.active().voice.name,'Local English');
  assert.equal(s.listeners.size,0);
  const timeout=simulation({voices:s.unavailable});
  const error=assert.rejects(timeout.load(),/English/);
  timeout.advance(6000);await error;
  assert.equal(timeout.listeners.size,0);
  assert.equal(timeout.spoken.length,0);
  delete s.ctx.speechSynthesis;
  await assert.rejects(s.load(),/voice|speech/i);
  await assert.rejects(simulation({script:[[]]}).load(),/script|dialogue/i);
});

for(const profile of [130,210,'mixed'])test('Four full parts, authored silences and complete dialogue at '+profile+' wpm',async()=>{
  const s=simulation({speed:profile==='mixed'?u=>({Daniel:153,Karen:170,Moira:183,Samantha:210})[u.voice.name]:profile});
  const tracks=await s.load();
  assert.equal(tracks.length,4);
  for(const [i,track] of tracks.entries()){
    const errors=[];
    track.onerror=err=>errors.push(err.message);
    track.volume=.61;
    const first=s.spoken.length;
    assert.equal(track.duration,450);
    assert.ok(track.paused&&!track.ended&&!track.seeking);
    await track.play();
    assert.equal(track.firstVoice,s.active().voice);
    s.advance(450000);
    assert.deepEqual(errors,[]);
    assert.equal(track.currentTime,450);
    assert.ok(track.ended&&track.paused&&track.speechComplete);
    const entries=s.spoken.slice(first);
    let j=0;
    for(const line of dialogue[i]){
      let text='';
      while(text.length<line.text.length){
        const {u,end}=entries[j++];
        assert.ok(end);
        assert.equal(u.voice.name,line.speaker);
        assert.equal(u.volume,.61);
        assert.ok(u.text.length<=180);
        text+=(text?' ':'')+u.text;
      }
      assert.equal(text,line.text);
      const gap=(entries[j]?.start??(i+1)*450000)-entries[j-1].end;
      // Part four closes with a separate 2-minute review announcement
      // after the third 30-second gap, then a short 1.2-second tail.
      if(j===entries.length)assert.ok(gap>=line.gap*1000-1&&gap<=line.gap*1000+4500,'check gap '+gap);
      else assert.ok(Math.abs(gap-line.gap*1000)<1,'authored gap '+gap);
    }
    assert.equal(entries.length,j);
    assert.equal(s.pending(),0);
  }
});

test('Practice pause freezes audio and gap clocks, replay restores start, competing tracks never overlap',async()=>{
  const s=simulation();
  const [a,b]=await s.load();
  const errors=[];a.onerror=b.onerror=err=>errors.push(err.message);
  await a.play();await a.play();s.advance(2300);
  assert.equal(a.currentTime,2.3);assert.equal(s.spoken.length,1);
  a.pause();s.advance(5000);
  assert.equal(a.currentTime,2.3);assert.ok(!s.active());
  a.currentTime=2.3;await a.play();
  assert.ok(!s.active().text.startsWith('Welcome'));
  a.volume=.4;
  while(s.active()||s.spoken.length<3||!s.spoken.at(-1).u.text.endsWith('five.')){
    assert.ok(a.currentTime<50&&!a.paused,'first review pause did not start');
    s.advance(50);
  }
  const gapStart=s.spoken.at(-1).end;
  s.advance(10000);
  const paused=a.currentTime;
  a.pause();s.advance(60000);a.currentTime=paused;await a.play();s.advance(19000);
  assert.ok(!s.active());
  s.advance(1000);assert.ok(s.active());
  assert.equal(s.active().volume,.4);
  assert.ok(Math.abs(s.spoken.at(-1).start-gapStart-90000)<1);
  await b.play();s.advance(100);
  assert.ok(a.paused&&!b.paused);
  b.pause();a.currentTime=0;await a.play();s.advance(100);
  assert.ok(s.active().text.startsWith('Welcome'));
  a.pause();s.advance(1000);
  assert.deepEqual(errors,[]);
  assert.equal(s.pending(),0);
});

test('Forward restore respects review silence and never replays the introduction',async()=>{
  const s=simulation();const [a]=await s.load();
  a.currentTime=240;await a.play();s.advance(32000);
  assert.ok(s.spoken.length&&!s.spoken.some(e=>e.u.text.includes('Welcome')));
  a.currentTime=430;const n=s.spoken.length;s.advance(20000);
  assert.equal(s.spoken.length,n);
  assert.ok(a.ended);
});

test('Disappearing local voices must never fall back to an online voice',async()=>{
  const s=simulation();const [a]=await s.load();
  const errors=[];a.onerror=e=>errors.push(e.message);
  await a.play();
  s.publish(s.installed.map(v=>({...v,localService:false})));
  s.advance(18000);
  assert.equal(s.spoken.length,1);
  assert.match(errors[0],/local English voice/);
  assert.ok(a.paused&&!s.active());
  assert.equal(s.pending(),0);
});

test('Leaving the page releases the current voice and all pending timers',async()=>{
  const s=simulation();const [a]=await s.load();
  await a.play();
  s.advance(1200);
  s.ctx.onpagehide();
  s.advance(30000);
  assert.equal(a.currentTime,1.2);
  assert.ok(a.paused&&!s.active());
  assert.equal(s.pending(),0);
});

test('Explicit synthesis failure and hung engines are not accepted as playback',async()=>{
  for(const engineMode of ['reject','hang','throw']){
    const s=simulation({engineMode});const [a]=await s.load();
    const errors=[];a.onerror=e=>errors.push(e.message);
    try{await a.play()}catch(e){errors.push(e.message)}
    s.advance(60000);
    assert.ok(errors.length>0&&errors.every(Boolean),engineMode);
    assert.ok(a.paused&&!a.ended&&!s.active());
    assert.equal(s.pending(),0);
  }
});

test('a suspended event loop cannot make a hung cue count as delivered',async()=>{
  const s=simulation({engineMode:'hang'}),[a]=await s.load();
  await a.play();
  s.elapseWithoutTimers(450050);
  assert.equal(a.ended,true);
  assert.equal(a.speechComplete,false);
  a.pause();s.advance(10);
  assert.equal(s.pending(),0);
});

test('browser speech distinguishes denied permission from a failed engine',async()=>{
  const s=simulation({engineMode:'reject'}),[a]=await s.load();
  const errors=[];a.onerror=e=>errors.push(e.name);
  await a.play();s.advance(30000);
  assert.deepEqual(errors,['NotAllowedError']);
  assert.ok(a.paused&&!s.active());
});

test('the confirmed speech cursor protects completed cues and real silence on a fresh page',async()=>{
  const script=Array.from({length:4},()=>Array.from({length:75},(_,i)=>({
    text:Array(15).fill('cue'+i).join(' '),speaker:'Daniel',gap:.3
  })));
  for(const [speed,elapsed] of [[210,5000],[130,30000]]){
    const s=simulation({speed,script}),[a]=await s.load();
    let mark;
    a.oncue=value=>{mark={...value}};
    await a.play();s.advance(elapsed);
    assert.ok(mark&&mark.completed>0);
    assert.equal(Object.keys(mark).sort().join(','),'completed,silentUntil');
    const current=s.active().text.split(' ')[0];
    a.pause();
    const fresh=simulation({speed,script}),[b]=await fresh.load();
    b.currentTime=elapsed/1000;
    b.restoreProgress(mark);
    await b.play();
    assert.equal(fresh.active().text.split(' ')[0],current);
    assert.equal(b.currentTime,elapsed/1000);
    const silence=simulation({speed,script}),[c]=await silence.load();
    c.currentTime=mark.silentUntil-.2;c.restoreProgress(mark);await c.play();
    silence.advance(150);assert.ok(!silence.active());
    silence.advance(60);assert.ok(silence.active().text.startsWith('cue'+mark.completed+' '));
  }
  const bad=simulation({script}),[d]=await bad.load();
  for(const mark of [null,{completed:99,silentUntil:1},{completed:2,silentUntil:NaN},
    {completed:2.1,silentUntil:1},{completed:1,silentUntil:451}])d.restoreProgress(mark);
  await d.play();
  assert.ok(bad.active().text.startsWith('cue0 '));
});

test('new speech uses bounded phrases without isolating the ends of the original lines',async()=>{
  const s=simulation();
  let weak=0;
  for(const [i,t] of (await s.load()).entries()){
    const start=s.spoken.length;
    await t.play();s.advance(450000);
    const phrases=s.spoken.slice(start).map(({u})=>u.text);
    for(const line of dialogue[i]){
      let rest=line.text;
      while(rest){
        const phrase=phrases.shift();
        assert.ok(phrase&&rest.startsWith(phrase));
        const n=phrase.split(' ').length;
        assert.ok(n<=24&&phrase.length<=170);
        if(phrase!==line.text)assert.ok(n>=4,'fragment: '+phrase);
        rest=rest.slice(phrase.length).trimStart();
        if(rest&&!/[.!?;:,–—][”’]?$/.test(phrase)){
          weak++;
          assert.match(rest,/^(that|where|which|when|who|before)\b/i);
        }
      }
    }
    assert.equal(phrases.length,0);
    assert.equal(t.speechPlan,2);
  }
  assert.ok(weak<=2);
  await assert.rejects(s.load(73),/version/i);
  const bad=simulation({script:Array(4).fill([{speaker:'Daniel',text:'A'.repeat(171),gap:0}])});
  await assert.rejects(bad.load(),/dialogue/i);
});

test('a saved cue index denotes the same text across a reload, including unversioned exams',async()=>{
  // Fingerprints from 00f6f09. A completed index is relative to its original breakpoints.
  const hashes=['7b6141d3b3e2734ff0c66bfeb8c4b68d556380e2945bbbb74ccf806360ed5000',
    '5012c6ed4020bd37b28b4ffe2cb30f014a21935c1a59d03aa473a524a7f713d4',
    '3cb106be140e22f19969c89c874fc665700208f86e8596926f614789bf601fe2',
    '5f4be9ac1646a9f12662201501d5d1b53438f336d8f0e8f0e85182e549b8b0f0'];
  for(const plan of [1,2]){
    const s=simulation(),tracks=await s.load(plan);
    for(const [i,t] of tracks.entries()){
      const start=s.spoken.length,marks=[];
      t.oncue=m=>marks.push(m);
      await t.play();s.advance(450000);
      const text=s.spoken.slice(start).map(({u})=>u.text);
      if(plan===1)assert.equal(require('node:crypto').createHash('sha256').update(JSON.stringify(text)).digest('hex'),hashes[i]);
      assert.equal(t.speechPlan,plan);
      const fresh=simulation(),reopened=(await fresh.load(t.speechPlan))[i];
      for(const index of [2,Math.floor(marks.length/2),marks.length-1]){
        const mark=marks[index-1];
        reopened.currentTime=mark.silentUntil;
        reopened.restoreProgress(mark);
        await reopened.play();
        assert.equal(fresh.active().text,text[index]);
        reopened.pause();
      }
    }
  }
});

test('only the current utterance may confirm the start of a practice replay',async()=>{
  const s=simulation(),[track]=await s.load();
  let events=0;
  track.onvoicestart=()=>{events++};
  await track.play();const stale=s.active();track.pause();
  track.currentTime=0;await track.play();const active=s.active();
  assert.notEqual(stale,active);
  assert.equal(events,0);
  stale.onstart();assert.equal(events,0);
  active.onstart();active.onboundary({name:'word',charIndex:0});
  s.advance(49);assert.equal(events,0);
  s.advance(1);assert.equal(events,1);
  track.pause();
});

test('queue latency cannot turn a missing or implausibly short spoken cue into saved progress',async()=>{
  for(const duration of [0,20,49]){
    const s=simulation({engineMode:'hang'}),[a]=await s.load();
    const errors=[],marks=[];
    let confirmed=0;
    a.onerror=e=>errors.push(e);a.oncue=m=>marks.push(m);a.onvoicestart=()=>confirmed++;
    await a.play();const first=s.active();
    s.advance(160);first.onstart();s.advance(duration);first.onend({elapsedTime:0});
    s.advance(15000);
    assert.equal(errors.length,1);assert.equal(errors[0].stalled,true);assert.equal(confirmed,0);
    assert.equal(marks.length,0);assert.equal(a.speechComplete,false);
    assert.equal(a.paused,true);assert.equal(s.spoken.length,1);
    assert.equal(s.pending(),0);
  }
});

test('an optional late word boundary is not the beginning of a spoken cue',async()=>{
  for(const started of [false,true]){
    const s=simulation({engineMode:'hang'}),[a]=await s.load();
    const errors=[],marks=[];let n=0;
    a.onerror=e=>errors.push(e);a.oncue=m=>marks.push(m);a.onvoicestart=()=>n++;
    await a.play();const first=s.active();
    s.advance(160);if(started)first.onstart();
    s.advance(680);first.onboundary({name:'word',charIndex:2});
    if(started)first.onstart();
    s.advance(5);s.engine.cancel();first.onend({elapsedTime:.685});
    assert.equal(errors.length,0);assert.equal(marks[0].completed,1);assert.equal(n,1);
    a.pause();
  }
});

test('a replacement narrator can advance to the last observed word, but cannot rewind or change speech plans',async()=>{
  for(const plan of [1,2]){
    const s=simulation({engineMode:'hang'});
    const [original]=await s.load(plan);await original.play();
    const line=s.active(),words=line.text.split(' ');
    s.advance(1920);
    const boundary=i=>line.onboundary({name:'word',charIndex:words.slice(0,i).join(' ').length+1});
    boundary(6);boundary(4);
    line.onerror({error:'voice-unavailable'});
    const mark=original.wordMark;
    assert.deepEqual({...mark},{plan,cue:0,word:6});
    s.publish(s.installed.filter(v=>v.name!==line.voice.name));
    const [next]=await s.load(plan);next.currentTime=2.12;
    next.advanceToWord(mark);await next.play();
    assert.notEqual(s.active().voice.name,line.voice.name);
    assert.equal(s.active().text,words.slice(6).join(' '));next.pause();
    const [later]=await s.load(plan);later.currentTime=4.5;
    later.advanceToWord(mark);await later.play();
    assert.ok(s.active().text.split(' ').length<words.length-6);later.pause();
    const [fresh]=await s.load(plan);
    for(const m of [{...mark,plan:3-plan},{...mark,cue:-1},{...mark,word:1e8},{...mark,cue:2.5}]){
      fresh.advanceToWord(m);
    }
    await fresh.play();assert.equal(s.active().text,line.text);fresh.pause();
  }
});
