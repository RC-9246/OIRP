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
  return {ctx,advance,spoken,engine,unavailable,installed,listeners,
    load:()=>ctx.browserTracks(),publish:list=>{voices=list;for(const fn of listeners)fn()},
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
    assert.ok(track.ended&&track.paused);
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
