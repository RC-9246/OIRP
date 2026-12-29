// Entry-point integration with real UI, in-memory host and test-only clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
let JSDOM;
try { ({JSDOM}=require('jsdom')); } catch {}
const web = path.resolve(__dirname,'../web');
async function start(t,restore){
  const html = fs.readFileSync(path.join(web,'index.html'),'utf8');
  const dom=new JSDOM(html,{runScripts:'outside-only',url:'https://oirp.local/',pretendToBeVisual:true});
  const w=dom.window;
  t.after(()=>w.close());
  const $=selector=>w.document.querySelector(selector);
  const click=selector=>{const el=$(selector);assert.ok(el,'Missing '+selector);el.click()};
  let data='',now=Date.now();
  const ops=[],library=new Map();
  w.TextEncoder=TextEncoder;
  Object.defineProperty(w,'crypto',{value:require('node:crypto').webcrypto});
  w.Date.now=()=>now;
  w.scrollTo=()=>{};
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(value){this.returnValue=value;this.open=false;this.dispatchEvent(new w.Event('close'))};
  w.oirpHost=async(op,params)=>{
    ops.push(op);
    if(op==='load')return data;
    if(op==='loadPaper')return '';
    if(op==='loadLibrary')return library.get(params.id)??'';
    if(op==='saveLibrary'){
      if(params.data)library.set(params.id,params.data);else library.delete(params.id);
    }
    if(op==='save'){
      if(restore?.pauseWrite&&JSON.parse(params.data).active?.pausedAt&&!restore.pauseWrite())return false;
      data=params.data;
    }
    return true;
  };
  for(const script of w.document.querySelectorAll('script[src]')){
    if(restore&&script.getAttribute('src')==='app.js'){
      const active=w.Session.create('full',restore.mode||'strict',Array(4).fill(450),now-restore.elapsed);
      if(restore.paused)active.pausedAt=now;
      if(restore.plan)active.speechPlan=restore.plan;
      Object.assign(active,{skill:'full',paperKey:'builtin',title:'Harbour',track:'Academic',answers:{1:'Kelton'},flags:[1]});
      data=JSON.stringify({prefs:{mode:'strict'},active,history:[]});
      w.oirpWeb=true;
      w.browserTracks=restore.load;
      restore.setup?.(w,active);
    }
    w.eval(fs.readFileSync(path.join(web,script.getAttribute('src')),'utf8'));
  }
  const wait=async(sel)=>{for(let i=0;i<100;++i){if($(sel))return;await new Promise(r=>setTimeout(r,15))}assert.fail('Timed out waiting for '+sel+' '+$('#app').textContent.slice(0,150))};
  await wait(restore?'#exam, #retry':'[data-start="full"]');
  return {w,$,click,wait,ops,state:()=>JSON.parse(data),jump:ms=>now+=ms};
}
test('desktop navigation and strict writing deadline survive a lost timer tick',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,ops,jump,state}=await start(t);
  click('[data-start="writing"]');click('#begin');await wait('#essay');
  assert.equal($('#pause'),null);
  assert.equal($('#essay').getAttribute('spellcheck'),'false');
  $('#essay').value='A well-known event';$('#essay').dispatchEvent(new w.Event('input'));
  assert.match($('#count').textContent,/3/);
  click('#next');assert.equal($('#essay').value,'');
  click('#prev');assert.equal($('#essay').value,'A well-known event');
  jump(3600001);w.document.dispatchEvent(new w.Event('visibilitychange'));await wait('[data-rv-skill="writing"]');
  assert.equal(state().history[0].results[0].expired,true);assert.ok(!ops.includes('ai'));
});
test('strict review retains the deadline and expires without a confirmation or a double submission',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,jump,state}=await start(t);
  click('[data-start="writing"]');click('#begin');await wait('#essay');
  $('#essay').value='First essay';$('#essay').dispatchEvent(new w.Event('input'));
  click('#flag');click('#check');
  assert.ok($('#review-page'));assert.equal($('#dialog').open,false);
  const deadline=state().active.deadline;
  assert.equal($('[data-jump="1"]').getAttribute('aria-label'),'Task 1, answered, flagged');
  click('#prev');assert.equal($('#essay').value,'');
  $('#essay').value='Second essay';$('#essay').dispatchEvent(new w.Event('input'));
  click('#next');assert.ok($('#review-page'));
  assert.equal(state().active.deadline,deadline);
  jump(3601000);w.document.dispatchEvent(new w.Event('visibilitychange'));
  await wait('[data-rv-skill="writing"]');
  assert.equal($('#review-page'),null);assert.equal(state().history.length,1);
  assert.deepEqual(state().history[0].results[0].answers,{1:'First essay',2:'Second essay'});
  assert.deepEqual(state().history[0].results[0].flags,[1]);
});
test('reading flags, answers and practice-only pause are independent',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,jump,state}=await start(t);
  click('[data-mode="practice"]');click('[data-start="reading"]');click('#begin');await wait('#pause');
  click('[data-nav="7"]');const inp=$('[data-q="7"] input');inp.value='pencil';inp.dispatchEvent(new w.Event('input'));
  click('#flag');click('[data-part="1"]');click('[data-part="0"]');
  assert.equal($('[data-q="7"] input').value,'pencil');
  assert.ok($('[data-nav="7"]').classList.contains('flagged'));
  click('#pause');await wait('#resume:not([hidden])');jump(4000000);w.document.dispatchEvent(new w.Event('visibilitychange'));click('#resume');
  assert.equal($('#time').textContent.trim(),'60:00');
  click('#submit');click('#affirm');await wait('[data-rv-skill="reading"]');
  assert.equal(state().history[0].results[0].report.raw,1);
});

// Delay a single host response at the selection boundary. No timers stand in
// for the commit, and no part of the library is substituted in the renderer.
async function pendingChoice(ui,{reject=false,delayReply=false}={}){
  const {w,click,wait}=ui;
  const host=w.oirpHost;
  let notify,release;
  const submitted=new Promise(resolve=>{notify=resolve});
  const gate=new Promise(resolve=>{release=resolve});
  w.oirpHost=async(op,params)=>{
    if(op!=='save'||!JSON.parse(params.data).prefs.custom)return host(op,params);
    w.oirpHost=host;
    if(delayReply)await host(op,params);
    notify();
    await gate;
    if(delayReply)return true;
    if(reject)throw Error('Synthetic storage failure.');
    return host(op,params);
  };
  click('[data-lib=choose]');await wait('dialog[open] #affirm');click('#affirm');
  await submitted;
  return release;
}

async function singleWriting(ui){
  ui.click('#library');ui.click('[data-lib=try]');ui.click('[data-ed-action=save]');
  await ui.wait('[data-lib=choose]');
}

test('the desk publishes a paper choice only after a successful save and permits retry',{skip:!JSDOM},async t=>{
  const ui=await start(t),{click,wait,$,state}=ui;
  click('[data-mode=practice]');click('#lang');
  const previous=state();
  await singleWriting(ui);
  const fail=await pendingChoice(ui,{reject:true});
  assert.equal($('#resume-review'),null);
  assert.deepEqual(state(),previous);
  fail();await wait('#toast:not([hidden])');
  assert.match($('#toast').textContent,/保存失败/);
  assert.deepEqual(state(),previous);
  await wait('[data-lib=choose]:enabled');
  const commit=await pendingChoice(ui);
  assert.equal($('#resume-review'),null);
  commit();await wait('#resume-review');
  const current=state();
  assert.match(current.importId,/^p-[a-f0-9]{32}$/);
  assert.ok(current.prefs.custom&&current.prefs.lang==='zh'&&current.prefs.mode==='practice');
  assert.equal($('[data-mode=strict]').disabled,true);
  click('[data-start=writing]');click('#begin');await wait('#essay');
  assert.equal(state().active.paperKey,current.importId);
});

test('switching only the library language retains the confirmed paper across a delayed reply',{skip:!JSDOM},async t=>{
  const ui=await start(t),{click,wait,$,w,state}=ui;
  click('[data-mode=practice]');
  await singleWriting(ui);
  const respond=await pendingChoice(ui,{delayReply:true});
  click('#lang');
  assert.equal(w.document.documentElement.lang,'zh-CN');
  assert.equal($('#resume-review'),null);
  respond();await wait('#resume-review');
  assert.match($('#papers').textContent,/Lending Shed/);
  assert.equal(state().prefs.lang,'zh');
  assert.ok(state().prefs.custom);
  assert.equal(state().prefs.mode,'practice');
  assert.equal($('[data-mode=strict]').disabled,true);
});

test('switching language while storage fails keeps the previous paper and localises retry',{skip:!JSDOM},async t=>{
  const ui=await start(t),{click,wait,$,state}=ui;
  click('[data-mode=practice]');
  await singleWriting(ui);
  const fail=await pendingChoice(ui,{reject:true});
  click('#lang');fail();await wait('#toast:not([hidden])');
  assert.match($('#toast').textContent,/保存失败/);
  assert.equal(state().prefs.lang,'zh');
  assert.ok(!state().prefs.custom&&!state().importId);
  click('[data-lib=choose]');await wait('dialog[open] #affirm');
  assert.match($('#affirm').textContent,/已核对/);
  click('#affirm');await wait('#resume-review');
  assert.ok(state().prefs.custom);
  assert.equal(state().prefs.lang,'zh');
});

test('Home cannot show a stale paper between commitment and host acknowledgement',{skip:!JSDOM},async t=>{
  const ui=await start(t),{click,wait,$,state}=ui;
  click('[data-mode=practice]');
  await singleWriting(ui);
  const respond=await pendingChoice(ui,{delayReply:true});
  assert.ok(state().prefs.custom);
  click('#home');
  assert.equal($('#papers'),null);
  assert.equal($('[data-start]'),null);
  respond();await wait('#resume-review');
  assert.match($('#papers').textContent,/Lending Shed/);
  click('[data-start=writing]');click('#begin');await wait('#essay');
  assert.equal(state().active.paperKey,state().importId);
});

test('the last explicit navigation during a save takes precedence over the desk',{skip:!JSDOM},async t=>{
  const ui=await start(t),{click,wait,$,state}=ui;
  click('[data-mode=practice]');
  await singleWriting(ui);
  const commit=await pendingChoice(ui);
  click('#home');click('#lang');click('#history');
  commit();await wait('.historylist');
  assert.equal($('#papers'),null);
  assert.equal(state().prefs.lang,'zh');
  assert.ok(state().prefs.custom);
  click('#home');
  assert.match($('#papers').textContent,/Lending Shed/);
});

test('a missing reply releases navigation and a late reply cannot replace a fresh exam',{skip:!JSDOM},async t=>{
  const ui=await start(t),{click,wait,$,w,state}=ui;
  click('[data-mode=practice]');
  await singleWriting(ui);
  const schedule=w.setTimeout.bind(w);
  let expire;
  w.setTimeout=(fn,ms,...args)=>{
    if(ms===15000){expire=fn;return 0}
    return schedule(fn,ms,...args);
  };
  const respond=await pendingChoice(ui,{delayReply:true});
  click('#lang');click('#home');
  expire();await wait('#papers');
  assert.match($('#toast').textContent,/保存超时/);
  assert.match($('#papers').textContent,/Harbour/);
  click('[data-start=writing]');click('#begin');await wait('#essay');
  const before=state(),writes=ui.ops.filter(op=>op==='save').length;
  assert.equal(before.active.paperKey,'builtin');
  assert.equal(before.prefs.lang,'zh');
  respond();await new Promise(resolve=>setImmediate(resolve));
  assert.ok($('#essay'));
  assert.deepEqual(state(),before);
  assert.equal(ui.ops.filter(op=>op==='save').length,writes);
});

// Run the desktop preflight without an output device or microphone.
async function desktopAudio(t){
  const ui=await start(t),{w}=ui;
  const host=w.oirpHost,samples=[],played=[];
  w.Audio=class{
    duration=450;currentTime=0;paused=true;
    load(){this.onloadedmetadata()}
    play(){this.paused=false;played.push(this.volume);return Promise.resolve()}
    pause(){this.paused=true}
  };
  w.oirpHost=async(op,params)=>{
    if(op!=='speak')return host(op,params);
    samples.push(params.volumePercent);
    return true;
  };
  return {...ui,samples,played};
}

test('desktop headphones respect a stored mute and require a fresh sample at the selected test volume',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state,samples,played}=await desktopAudio(t);
  const adjust=(selector,value)=>{
    const control=$(selector);control.value=value;control.dispatchEvent(new w.Event('input'));
  };
  click('[data-mode=practice]');click('[data-start=listening]');click('#soundcheck');
  await wait('#begin:enabled');click('#begin');await wait('#volume');
  adjust('#volume','0');
  click('#options');click('#leave');click('#affirm');await wait('[data-start=full]');
  assert.equal(state().prefs.volume,0);
  click('[data-mode=strict]');click('[data-start=full]');click('#confirm-id');
  click('#soundcheck');await flushResult();
  assert.ok($('#begin').disabled,'an earlier mute must not pass the headphone check');
  assert.match($('#soundlabel').textContent,/muted/);
  assert.equal($('#sound-volume').value,'0');
  assert.equal(samples.length,1);
  adjust('#sound-volume','24');assert.ok($('#begin').disabled);
  click('#soundcheck');await wait('#begin:enabled');
  adjust('#sound-volume','37');assert.ok($('#begin').disabled);
  click('#soundcheck');await wait('#begin:enabled');
  assert.deepEqual(samples,[80,24,37]);
  click('#begin');await wait('#play-once');
  assert.deepEqual(played,[.8],'no exam audio before Play');
  click('#play-once');await flushResult();
  assert.deepEqual(played,[.8,.37]);assert.equal(state().prefs.volume,.37);
});

test('desktop headphones require a completed fallback tone and close it on cancellation',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,ops}=await desktopAudio(t);
  let current,resumable=false,osc,gain;
  w.AudioContext=class{
    constructor(){this.state='suspended';this.currentTime=0;current=this}
    async resume(){if(resumable)this.state='running'}
    createGain(){return {gain:gain={},connect(){}}}
    createOscillator(){return osc={frequency:{},connect:v=>v,start(){},stop(){}}}
    async close(){this.state='closed'}
  };
  const host=w.oirpHost;
  w.oirpHost=async(op,params)=>op==='speak'?false:host(op,params);
  click('[data-start=listening]');click('#soundcheck');await flushResult();
  assert.ok($('#begin').disabled,'a suspended context cannot play the sample');
  assert.equal(current.state,'closed');assert.match($('#soundlabel').textContent,/failed/i);
  resumable=true;
  for(const [status,elapsed] of [['running',0],['suspended',.7],['running',.7]]){
    click('#soundcheck');await flushResult();
    assert.ok($('#sound-volume').disabled&&$('#begin').disabled);
    assert.equal(gain.value,.075*.8);
    current.currentTime=elapsed;current.state=status;osc.onended();
    await wait('#soundcheck:enabled');assert.equal(current.state,'closed');
    assert.equal($('#begin').disabled,status!=='running'||elapsed===0);
  }
  assert.match($('#soundlabel').textContent,/tone/i);
  click('#soundcheck');await flushResult();
  click('#lang');await flushResult();
  assert.equal(current.state,'closed');assert.ok($('#begin').disabled);
  resumable=false;click('#soundcheck');await flushResult();
  assert.match($('#soundlabel').textContent,/试音未完成/);assert.ok($('#begin').disabled);
  assert.ok(!ops.includes('setStrict'));
});

test('desktop headphones time out a stalled tone without playing a late sample',{skip:!JSDOM},async t=>{
  const {w,$,click}=await desktopAudio(t);
  let expire,release,closed=false,started=false;
  const host=w.oirpHost,timer=w.setTimeout.bind(w);
  w.oirpHost=async(op,params)=>op==='speak'?false:host(op,params);
  w.setTimeout=(fn,ms,...args)=>ms===5000?(expire=fn,0):timer(fn,ms,...args);
  w.AudioContext=class{
    state='suspended';
    resume(){return new Promise(resolve=>{release=()=>{this.state='running';resolve()}})}
    createGain(){started=true}
    async close(){closed=true}
  };
  click('[data-start=listening]');click('#soundcheck');await flushResult();
  assert.ok($('#soundcheck').disabled);
  expire();await flushResult();assert.ok(closed);
  assert.ok(!$('#soundcheck').disabled&&$('#begin').disabled);
  release();await flushResult();
  assert.ok(!started&&$('#begin').disabled);
});

test('Web headphones recover from late voice discovery and never start during a repeat sample',{skip:!JSDOM},async t=>{
  const {w,$,click,wait}=await start(t);
  w.oirpWeb=true;
  let loads=0;
  const voice={name:'Local narrator',lang:'en-IE',localService:true};
  w.browserTracks=async()=>{
    if(!loads++)throw Error('No voice yet.');
    return Array.from({length:4},()=>({duration:450,firstVoice:voice}));
  };
  const spoken=[],host=w.oirpHost;
  let release;
  w.oirpHost=async(op,params)=>{
    if(op!=='speak')return host(op,params);
    spoken.push(params.sample);
    return new Promise(resolve=>{release=resolve});
  };
  click('[data-start="listening"]');
  await new Promise(resolve=>setImmediate(resolve));
  assert.match($('#soundlabel').textContent,/local English voice/);
  assert.ok($('#begin').disabled);
  click('#soundcheck');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(loads,2);
  assert.equal(spoken[0].voice,voice);
  assert.equal(spoken[0].volume,.8);
  release(true);await wait('#begin:enabled');
  click('#soundcheck');
  assert.ok($('#begin').disabled&&$('#sound-volume').disabled);
  click('#begin');
  assert.equal($('#play-once'),null);
  release(false);await wait('#soundcheck:enabled');
  assert.ok($('#begin').disabled);
  const volume=$('#sound-volume');
  volume.value='0';volume.dispatchEvent(new w.Event('input'));
  click('#soundcheck');
  assert.match($('#soundlabel').textContent,/muted/);
  assert.equal(spoken.length,2);
  volume.value='32';volume.dispatchEvent(new w.Event('input'));
  click('#soundcheck');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(spoken[2].volume,.32);
  assert.equal(loads,3);
  release(true);await wait('#begin:enabled');
  volume.value='0';volume.dispatchEvent(new w.Event('input'));
  assert.ok($('#begin').disabled);
});

for(const mode of ['strict','practice'])test('new Web '+mode+' listening persists its speech plan after the headphone check',{skip:!JSDOM},async t=>{
  const {w,click,wait,state}=await start(t);
  if(mode==='practice')click('[data-mode=practice]');
  w.oirpWeb=true;
  w.browserTracks=async plan=>{
    assert.equal(plan,undefined);
    return Array.from({length:4},()=>({
      speechPlan:2,firstVoice:{name:'Daniel',localService:true,lang:'en-GB'},
      currentTime:0,duration:450,paused:true,restoreProgress(){},
      play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true}
    }));
  };
  click('[data-start="listening"]');await wait('#soundcheck:enabled');
  click('#soundcheck');await wait('#begin:enabled');click('#begin');
  if(mode==='strict'){await wait('#play-once');click('#play-once')}
  await wait('#exam');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(state().active.speechPlan,2);
  assert.equal(state().active.mode,mode);
});

test('Web strict recovery and retries keep the attempt speech plan across upgrades',{skip:!JSDOM},async t=>{
  for(const plan of [undefined,2]){
    const seen=[];
    const {wait,click}=await start(t,{elapsed:12000,plan,load:async version=>{
      seen.push(version);throw Error('Missing voice');
    }});
    await wait('#retry-audio');click('#retry-audio');await wait('#retry-audio');
    assert.deepEqual(seen,[plan??1,plan??1]);
  }
});

test('a strict answer check reopens without a voice and transitions on schedule',{skip:!JSDOM},async t=>{
  let loads=0;
  const {w,$,state,jump,wait}=await start(t,{elapsed:1820000,load:async()=>{loads++;throw Error('Missing voice')}});
  assert.equal(loads,0);
  assert.equal($('#soundstatus').textContent,'Check your answers');
  assert.equal($('#time').textContent,'01:40');
  assert.equal($('[data-q="1"] input').value,'Kelton');
  const deadline=state().active.deadline;
  jump(100100);w.dispatchEvent(new w.Event('focus'));await wait('[data-skill=reading]');
  assert.equal(state().active.deadline,deadline+3600000);
  assert.equal(state().active.results[0].answers[1],'Kelton');
  assert.deepEqual(state().active.results[0].flags,[1]);
});

test('an unavailable narrator never blocks the strict paper, even if retry finishes in Reading',{skip:!JSDOM},async t=>{
  let loads=0,release;
  const {w,$,state,click,wait,jump}=await start(t,{elapsed:12000,load:async()=>{
    if(!loads++)throw Error('Unavailable voice');
    return new Promise(resolve=>{release=resolve});
  }});
  assert.ok($('#exam'));
  await wait('#retry-audio');
  assert.equal($('#retry,#discard,#pause,#replay'),null);
  const deadline=state().active.deadline;
  assert.match(state().active.interruptions.join(' '),/Audio unavailable/);
  $('[data-q="1"] input').value='edited';
  $('[data-q="1"] input').dispatchEvent(new w.Event('input'));
  click('#retry-audio');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(loads,2);assert.equal($('#retry-audio'),null);
  jump(1800000);w.dispatchEvent(new w.Event('focus'));
  assert.equal($('#soundstatus').textContent,'Check your answers');
  jump(109000);w.dispatchEvent(new w.Event('focus'));await wait('[data-skill=reading]');
  let plays=0;
  release(Array.from({length:4},()=>({duration:450,play(){plays++},pause(){}})));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(plays,0);
  assert.equal(state().active.deadline,deadline+3600000);
  assert.equal(state().active.results[0].answers[1],'edited');
  assert.equal(state().active.results[0].elapsed,1920);
  assert.equal($('#retry-audio,#enable-audio'),null);
});

test('retrying strict track loading seeks into the live part without resetting time',{skip:!JSDOM},async t=>{
  let loads=0;const plays=[];
  const {w,$,click,wait,state,jump}=await start(t,{elapsed:448000,load:async()=>{
    if(!loads++)throw Error('Unavailable voice');
    return Array.from({length:4},(_,i)=>({duration:450,play(){this.paused=false;plays.push([i,this.currentTime])},pause(){this.paused=true}}));
  }});
  assert.ok($('#exam'));await wait('#retry-audio');const deadline=state().active.deadline;
  jump(5000);w.dispatchEvent(new w.Event('focus'));click('#retry-audio');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(plays.length,1);assert.equal(plays[0][0],1);
  assert.ok(Math.abs(plays[0][1]-3)<.2);
  assert.equal(state().active.deadline,deadline);
  assert.equal($('#soundstatus').textContent,'Audio · Part 2');
  assert.equal($('#section-name').textContent,'Part 2');
  assert.equal(state().active.part,1);
  assert.equal($('#retry-audio,#pause,#replay'),null);
});

test('speech loading completed after pagehide cannot start a stale attempt',{skip:!JSDOM},async t=>{
  let release,starts=0;
  const {w,state,jump}=await start(t,{elapsed:12000,load:()=>new Promise(r=>{release=r})});
  const prior=state();
  w.dispatchEvent(new w.Event('pagehide'));
  release(Array.from({length:4},()=>({duration:450,pause(){},play(){starts++}})));
  await new Promise(resolve=>setImmediate(resolve));
  jump(450000);w.dispatchEvent(new w.Event('focus'));
  assert.equal(starts,0);
  assert.deepEqual(state(),prior);
});

for(const paused of [false,true])test('restored practice answer check needs no voice until explicit replay, paused='+paused,{skip:!JSDOM},async t=>{
  let loads=0,plays=0;
  const {w,$,click,wait,state}=await start(t,{mode:'practice',plan:2,elapsed:1820000,paused,
    load:async plan=>{
      assert.equal(plan,2);
      if(!loads++)throw Error('Missing voice');
      return Array.from({length:4},()=>({duration:450,currentTime:0,paused:true,pause(){this.paused=true},
        play(){this.paused=false;plays++}}));
    }});
  assert.equal(loads,0);
  if(paused){await wait('#resume:not([hidden])');click('#resume')}
  await wait('#replay');
  assert.equal($('#time').textContent,'01:40');
  assert.equal($('[data-q="1"] input').value,'Kelton');
  const deadline=state().active.deadline;
  click('#replay');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(loads,1);assert.equal(plays,0);
  assert.equal(state().active.deadline,deadline);
  assert.equal($('#soundstatus').textContent,'Check your answers');
  click('#replay');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(loads,2);assert.equal(plays,1);
  assert.equal($('#soundstatus').textContent,'Audio · Part 1');
  assert.equal($('#time').textContent,'32:00');
  assert.equal(state().active.answers[1],'Kelton');
  w.dispatchEvent(new w.Event('pagehide'));
});

test('a denied, failed or silent replay preserves the practice review time until playback starts',{skip:!JSDOM},async t=>{
  for(const error of ['NotAllowedError','Error','async voice failure','timeout']){
    let current,starts=0;
    const ui=await start(t,{mode:'practice',plan:2,elapsed:1820000,load:async()=>Array.from({length:4},()=>({
      currentTime:0,duration:450,paused:true,onvoicestart:null,
      play(){
        current=this;starts++;this.paused=false;
        if(starts===1&&['Error','NotAllowedError'].includes(error))
          return Promise.reject(Object.assign(Error('denied'),{name:error}));
      },pause(){this.paused=true}
    }))});
    const {w,$,click,state,jump}=ui,deadline=state().active.deadline;
    click('#replay');await new Promise(resolve=>setImmediate(resolve));
    if(error==='async voice failure')current.onerror(Error('synthesis failure'));
    if(error==='timeout'){jump(12500);w.dispatchEvent(new w.Event('focus'))}
    assert.equal(state().active.deadline,deadline,error);
    assert.equal($('#soundstatus').textContent,'Check your answers');
    assert.equal($('#replay').disabled,false);
    click('#replay');await new Promise(resolve=>setImmediate(resolve));
    assert.equal(state().active.deadline,deadline);
    assert.equal($('#replay').disabled,true);
    current.onvoicestart();
    assert.equal($('#replay').disabled,false);
    assert.equal($('#time').textContent,'32:00');
    assert.equal(state().active.answers[1],'Kelton');
    assert.equal(starts,2);
  }
});

test('a pending practice load uses the latest explicit replay target or cancels it when browsing away',{skip:!JSDOM},async t=>{
  for(const scenario of ['cold','latest','left','expired','paused']){
    let release;const plays=[];
    const {w,click,state,jump}=await start(t,{mode:'practice',plan:2,elapsed:scenario==='cold'?22000:1820000,
      load:()=>new Promise(r=>{release=r})});
    const deadline=state().active.deadline;
    click('#replay');
    if(scenario==='latest'||scenario==='left'){
      click('[data-part="1"]');click('#replay');
      if(scenario==='left')click('[data-part="0"]');
    }
    if(scenario==='expired')jump(100005);
    if(scenario==='paused')click('#pause');
    release(Array.from({length:4},(_,i)=>({duration:450,currentTime:0,
      play(){this.paused=false;plays.push([i,this.currentTime])},pause(){this.paused=true}})));
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(plays,scenario==='latest'?[[1,0]]:scenario==='cold'?[[0,0]]:[],scenario);
    if(scenario==='left'||scenario==='paused')assert.equal(state().active.deadline,deadline);
    if(scenario==='expired'){
      const saved=state().active;
      assert.equal(saved.section,'reading');
      assert.equal(saved.deadline,deadline+3600000);
      assert.equal(saved.results.length,1);
      assert.equal(saved.results[0].answers[1],'Kelton');
    }
    w.dispatchEvent(new w.Event('pagehide'));
  }
});

test('Web practice waits for the pause transaction and flags failed persistence inside the modal',{skip:!JSDOM},async t=>{
  for(const accepted of [true,false]){
    const {w,$,click,wait,state}=await start(t);
    w.oirpWeb=true;
    click('[data-mode=practice]');click('[data-start=reading]');click('#begin');
    await wait('.passage');
    const host=w.oirpHost;
    let finish;
    w.oirpHost=(op,x)=>{
      if(op==='save'&&JSON.parse(x.data).active?.pausedAt){
        return new Promise(resolve=>{finish=()=>resolve(accepted?host(op,x):false)});
      }
      return host(op,x);
    };
    const deadline=state().active.deadline;
    click('#pause');
    assert.equal($('#resume').hidden,true);
    assert.match($('#pause-save').textContent,/Saving/);
    assert.equal(state().active.pausedAt,null);
    finish();await new Promise(resolve=>setImmediate(resolve));
    assert.equal($('#resume').hidden,false);
    if(accepted){
      assert.ok(state().active.pausedAt);
      assert.equal($('#pause-save').dataset.state,'saved');
      assert.match($('#pause-save').textContent,/saved on this device/);
    }else{
      assert.equal(state().active.pausedAt,null);
      assert.match($('#pause-save').textContent,/Keep this window open/);
    }
    click('#resume');
    assert.equal(state().active.deadline,deadline);
  }
});

for(const platform of ['mac','windows','web']){
  test(platform+' practice retries the same paused answer and flag without resuming time',{skip:!JSDOM},async t=>{
    const {w,$,click,wait,state,jump}=await start(t);
    w.oirpWeb=platform==='web';w.oirpWindows=platform==='windows';
    const zh=platform==='windows';
    if(zh)click('#lang');
    click('[data-mode=practice]');click('[data-start=writing]');click('#begin');
    await wait('#essay');
    $('#essay').value='Keep the first answer.';$('#essay').dispatchEvent(new w.Event('input'));click('#flag');
    const initial=state().active,host=w.oirpHost;
    const calls=[];let accept;
    w.oirpHost=(op,x)=>{
      if(op==='save'&&JSON.parse(x.data).active?.pausedAt){
        calls.push(JSON.parse(x.data).active);
        if(calls.length===1)return Promise.reject(Error('Local storage unavailable'));
        return new Promise(r=>{accept=()=>r(host(op,x))});
      }
      return host(op,x);
    };
    jump(1500);click('#pause');await new Promise(r=>setImmediate(r));
    assert.equal($('#pause-save')?.dataset.state,'failed');
    assert.equal($('#pause-save').getAttribute('role'),'status');
    assert.match($('#pause-save').textContent,zh?/未保存/:/not saved/);
    assert.equal($('#toast').hidden,true);
    assert.equal(state().active.pausedAt,null);
    assert.equal($('#resume').hidden,false);
    assert.equal($('#retry-pause').hidden,false);
    assert.notEqual(w.document.activeElement.id,'exitPaused');
    jump(4000000);
    click('#retry-pause');
    assert.equal($('#pause-save').dataset.state,'saving');
    assert.ok($('#retry-pause').hidden&&$('#resume').hidden);
    click('#retry-pause');
    assert.equal(calls.length,2);
    assert.equal(calls[0].pausedAt,calls[1].pausedAt);
    assert.equal(calls[0].deadline,calls[1].deadline);
    accept();await new Promise(r=>setImmediate(r));
    assert.equal($('#pause-save').dataset.state,'saved');
    assert.match($('#pause-save').textContent,zh?/已保存/:/saved/);
    assert.ok($('#retry-pause').hidden&&!$('#resume').hidden);
    assert.equal(state().active.pausedAt,initial.startedAt+1500);
    assert.deepEqual(state().active.answers,initial.answers);
    assert.deepEqual(state().active.flags,[1]);
    click('#resume');
    assert.equal($('#essay').value,'Keep the first answer.');
    assert.equal(state().active.deadline,initial.deadline+4000000);
    assert.equal(state().active.pausedAt,null);
    assert.equal(state().history.length,0);
  });
}

test('a delayed pause can unblock Resume, then settle without writing into a newer dialog',{skip:!JSDOM},async t=>{
  const {w,$,click,wait}=await start(t);
  click('[data-mode=practice]');click('[data-start=reading]');click('#begin');await wait('.passage');
  const host=w.oirpHost,timeout=w.setTimeout.bind(w);
  let expire,release;
  w.setTimeout=(callback,ms,...args)=>{
    if(ms===4000){expire=callback;return 1e6}
    return timeout(callback,ms,...args);
  };
  let requests=0;
  w.oirpHost=(op,x)=>{
    if(op==='save'&&JSON.parse(x.data).active?.pausedAt&&++requests===1){
      return new Promise(r=>{release=()=>r(false)});
    }
    return host(op,x);
  };
  click('#pause');
  assert.equal($('#pause-save')?.dataset.state,'saving');
  assert.ok($('#resume').hidden);
  expire();
  assert.equal($('#pause-save').dataset.state,'pending');
  assert.equal($('#retry-pause').hidden,true);
  assert.equal($('#resume').hidden,false);
  click('#resume');click('#pause');await new Promise(r=>setImmediate(r));
  assert.equal($('#pause-save').dataset.state,'saved');
  release();await new Promise(r=>setImmediate(r));
  assert.equal($('#pause-save').dataset.state,'saved');
  assert.equal($('#toast').hidden,true);
  assert.ok($('#retry-pause').hidden);
});

test('reopening paused practice sends a single acknowledged save and stays paused through a cancelled exit',{skip:!JSDOM},async t=>{
  let writes=0,loads=0;
  const {w,$,click,wait,state,jump}=await start(t,{mode:'practice',paused:true,elapsed:5000,
    pauseWrite:()=>++writes!==1,load:async()=>{loads++;return []}});
  await wait('#resume:not([hidden])');
  assert.equal(writes,1);
  assert.equal($('#pause-save').dataset.state,'failed');
  const initial=state().active;
  assert.equal($('#toast').hidden,true);
  click('#retry-pause');await wait('#pause-save[data-state=saved]');
  jump(180000);
  click('#exitPaused');await wait('#affirm');
  const cancel=$('[data-close]');cancel.click();$('#dialog').close();
  await wait('#pause-save[data-state=saved]');
  assert.equal(state().active.pausedAt,initial.pausedAt);
  assert.equal(state().active.deadline,initial.deadline);
  assert.deepEqual(state().active.answers,initial.answers);
  assert.equal(loads,0);
  assert.equal($('#dialog').open,true);
  assert.notEqual(w.document.activeElement.id,'exitPaused');
});

for(const replacement of [false,true]){
  test('retry retires just the earlier session warning, other message='+replacement,{skip:!JSDOM},async t=>{
    const {w,$,click,wait,state}=await start(t);
    click('[data-mode=practice]');click('[data-start=writing]');click('#begin');await wait('#essay');
    const host=w.oirpHost;
    w.oirpHost=(op,x)=>op==='save'?Promise.resolve(false):host(op,x);
    $('#essay').value='A local essay.';$('#essay').dispatchEvent(new w.Event('input'));
    await wait('#toast:not([hidden])');
    assert.match($('#toast').textContent,/Local save failed/);
    click('#pause');await wait('#pause-save[data-state=failed]');
    if(replacement)w.UI.toast('Unrelated update.');
    w.oirpHost=host;click('#retry-pause');await wait('#pause-save[data-state=saved]');
    assert.equal($('#toast').hidden,!replacement);
    if(replacement)assert.equal($('#toast').textContent,'Unrelated update.');
    assert.equal(state().active.answers[1],'A local essay.');
  });
}

test('cancelling a pending pause exit reuses the same in-flight save',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state}=await start(t);
  click('[data-mode=practice]');click('[data-start=reading]');click('#begin');await wait('#pause');
  const host=w.oirpHost;
  let finish,count=0;
  w.oirpHost=(op,x)=>{
    if(op==='save'&&JSON.parse(x.data).active?.pausedAt){
      count++;
      return new Promise(resolve=>{finish=()=>resolve(host(op,x))});
    }
    return host(op,x);
  };
  click('#pause');click('#exitPaused');await wait('#affirm');
  click('[data-close]');await wait('#exitPaused');
  assert.equal(count,1);
  assert.equal($('#pause-save').dataset.state,'saving');
  finish();await wait('#pause-save[data-state=saved]');
  assert.ok(state().active.pausedAt);
  assert.equal($('#resume').hidden,false);
});

test('a rejected write cannot silently discard a paused session or return to the desk',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state}=await start(t);
  click('#lang');click('[data-mode=practice]');click('[data-start=reading]');click('#begin');await wait('#pause');
  click('#flag');click('#pause');await wait('#pause-save[data-state=saved]');
  const original=state().active,host=w.oirpHost;
  let cleared=0;
  w.oirpHost=(op,x)=>{
    if(op==='save'&&JSON.parse(x.data).active===null&&++cleared===1)return Promise.resolve(false);
    return host(op,x);
  };
  click('#exitPaused');await wait('#affirm');click('#affirm');await new Promise(r=>setImmediate(r));
  assert.equal($('[data-start=reading]'),null);
  assert.equal($('#dialog').open,true);
  assert.match($('#dialog').textContent,/未能放弃/);
  assert.deepEqual(state().active,original);
  assert.equal($('#toast').hidden,true);
  click('#exitPaused');await wait('#affirm');click('#affirm');await wait('[data-start=reading]');
  assert.equal(cleared,2);
  assert.equal(state().active,null);
  assert.equal(state().history.length,0);
});

test('keeping a practice during a slow discard waits for the ordered replacement write',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state}=await start(t);
  click('[data-mode=practice]');click('[data-start=writing]');click('#begin');await wait('#essay');
  $('#essay').value='A second chance.';$('#essay').dispatchEvent(new w.Event('input'));
  click('#pause');await wait('#pause-save[data-state=saved]');
  const original=state().active,host=w.oirpHost,commits=[];
  w.oirpHost=(op,x)=>op==='save'?new Promise(resolve=>{
    commits.push(()=>resolve(host(op,x)));
  }):host(op,x);
  click('#exitPaused');await wait('#affirm');click('#affirm');await wait('#keep-paused');
  assert.equal(commits.length,1);
  click('#keep-paused');await wait('#pause-save[data-state=saving]');
  assert.equal(commits.length,1,'the replacement waits for the removal receipt');
  commits[0]();await new Promise(r=>setImmediate(r));
  assert.equal(commits.length,2);
  assert.equal(state().active,null);
  assert.equal($('#pause-save').dataset.state,'saving');
  assert.equal($('[data-start=writing]'),null);
  commits[1]();await wait('#pause-save[data-state=saved]');
  assert.equal(state().active.pausedAt,original.pausedAt);
  assert.deepEqual(state().active.answers,original.answers);
  assert.equal(state().active.deadline,original.deadline);
});

async function endWriting(ui,{practice=false}={}) {
  const {click,wait,w,jump}=ui;
  if(practice){click('#submit');click('#affirm')}
  else {jump(3600001);w.document.dispatchEvent(new w.Event('visibilitychange'))}
  await wait('[data-rv-skill="writing"]');
}
const flushResult=()=>new Promise(r=>setImmediate(r));

test('expired writing stays exportable and visibly unsaved across history and language until retry succeeds',{skip:!JSDOM},async t=>{
  const ui=await start(t),{w,$,click,wait,state,ops}=ui;
  click('[data-start=writing]');click('#begin');await wait('#essay');
  const type=text=>{$('#essay').value=text;$('#essay').dispatchEvent(new w.Event('input'))};
  type('Early draft');
  const host=w.oirpHost;
  let download;
  w.oirpHost=async(op,params)=>{
    if(op==='save')return false;
    if(op==='export'){download=JSON.parse(params.data);return true}
    return host(op,params);
  };
  type('Final text written in time.');
  await endWriting(ui);await flushResult();
  assert.equal(state().active.answers[1],'Early draft');
  assert.equal(state().history.length,0);
  assert.equal($('#result-save')?.dataset.state,'failed');
  assert.match($('#result-save').textContent,/not saved/i);
  assert.equal($('#essay'),null);
  click('[data-rv-export]');await flushResult();
  assert.equal(download.results[0].answers[1],'Final text written in time.');
  click('#allResults');click('#lang');await flushResult();
  assert.match($('[data-record="0"] [data-result-notice]').textContent,/未保存/);
  assert.match($('#retry-result').textContent,/重试/);
  click('[data-record="0"]');
  assert.equal($('#result-save').dataset.state,'failed');
  w.oirpHost=host;
  click('#retry-result');await flushResult();
  assert.equal($('#result-save').dataset.state,'saved');
  assert.equal(state().active,null);
  assert.equal(state().history.length,1);
  assert.equal(state().history[0].results[0].answers[1],'Final text written in time.');
  assert.equal(state().history[0].results[0].expired,true);
  assert.equal(ops.includes('ai'),false);
  click('#history');
  assert.equal($('[data-result-notice]').textContent,'');
});

test('a delayed practice result can be exported, retries only once and cannot be undone by an old failure',{skip:!JSDOM},async t=>{
  const ui=await start(t),{w,$,click,wait,state}=ui;
  click('[data-mode=practice]');click('[data-start=writing]');click('#begin');await wait('#essay');
  const host=w.oirpHost,timeout=w.setTimeout,commits=[];
  let slow;
  w.setTimeout=(fn,ms,...args)=>ms===4000?(slow=fn,0):timeout(fn,ms,...args);
  w.oirpHost=(op,params)=>op==='save'?new Promise(resolve=>{
    commits.push(ok=>resolve(ok?host(op,params):false));
  }):host(op,params);
  await endWriting(ui,{practice:true});
  assert.equal($('#result-save')?.dataset.state,'saving');
  assert.equal(commits.length,1);
  assert.equal(state().history.length,0);
  slow();
  assert.equal($('#result-save').dataset.state,'pending');
  assert.equal($('[data-rv-export]').disabled,false);
  click('#lang');await flushResult();
  assert.equal(commits.length,2);
  commits[1](false);await flushResult();
  assert.equal($('#result-save').dataset.state,'failed');
  click('#retry-result');click('#retry-result');
  assert.equal(commits.length,3);
  commits[2](true);await flushResult();
  commits[0](false);await flushResult();
  assert.equal(state().history.length,1);
  assert.equal($('#result-save').dataset.state,'saved');
  assert.equal($('#retry-result').hidden,true);
  assert.equal($('#toast').hidden,true);
});

test('a speaking result can be retried without recording again, committing audio or invoking a model',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state,ops}=await start(t);
  const host=w.oirpHost;
  let runs=0;
  w.Speaking={...w.Speaking,start({finish}){
    runs++;
    finish({duration:725,recorded:525,clips:[{base64:'synthetic-marker'}]});
  }};
  click('[data-start=speaking]');
  w.oirpHost=async(op,params)=>op==='save'?false:host(op,params);
  click('#begin');await wait('[data-rv-skill=speaking]');await flushResult();
  assert.equal($('#result-save')?.dataset.state,'failed');
  assert.equal(await w.oirpHost('load'),'');
  w.oirpHost=host;
  click('#retry-result');await flushResult();
  assert.equal($('#result-save').dataset.state,'saved');
  assert.equal(runs,1);
  assert.equal(state().history[0].results[0].recorded,525);
  assert.doesNotMatch(JSON.stringify(state()),/synthetic-marker|base64/);
  assert.equal(ops.includes('ai'),false);
});

test('a late LRW save cannot confirm a subsequently appended speaking result',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state,jump,ops}=await start(t,{elapsed:9120000-60000});
  await wait('#essay');
  const host=w.oirpHost;
  let acknowledge;
  w.oirpHost=async(op,params)=>{
    if(op!=='save')return host(op,params);
    const snapshot=JSON.parse(params.data);
    if(!snapshot.history.length)return host(op,params);
    if(snapshot.history[0].results.length===4)return false;
    await host(op,params);
    return new Promise(resolve=>{acknowledge=resolve});
  };
  jump(61000);w.document.dispatchEvent(new w.Event('visibilitychange'));
  await wait('[data-rv-speak]');await flushResult();
  assert.equal(state().history[0].results.length,3);
  w.Speaking={...w.Speaking,start({finish}){finish({duration:702,recorded:580,clips:[]})}};
  click('[data-rv-speak]');click('#begin');await wait('[data-rv-skill=speaking]');await flushResult();
  assert.equal($('#result-save').dataset.state,'failed');
  acknowledge(true);await flushResult();
  assert.equal($('#result-save').dataset.state,'failed');
  w.oirpHost=host;
  click('#retry-result');await flushResult();
  assert.equal(state().history.length,1);
  assert.deepEqual(state().history[0].results.map(item=>item.skill),['listening','reading','writing','speaking']);
  assert.equal(ops.includes('ai'),false);
});

test('failed history deletion keeps the correct result and in-memory clips until a confirmed retry',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state}=await start(t);
  const host=w.oirpHost;
  w.Speaking={...w.Speaking,start({finish}){
    finish({duration:710,recorded:550,clips:[{prompt:'Local sample',part:1,base64:'private-fixture'}]});
  }};
  click('[data-start=speaking]');click('#begin');await wait('[data-rv-wav]');
  click('#history');
  w.oirpHost=async(op,params)=>op==='save'?false:host(op,params);
  click('[data-delete="0"]');click('#affirm');await flushResult();
  assert.equal(state().history.length,1);
  assert.match($('[data-delete-notice]')?.textContent||'',/not deleted/i);
  click('[data-record="0"]');await wait('[data-rv-wav]');
  assert.equal($('[data-rv-wav]').disabled,false);
  w.oirpHost=host;
  click('#history');click('#lang');await flushResult();
  assert.match($('[data-delete-notice]').textContent,/未删除/);
  click('[data-delete="0"]');click('#affirm');await wait('#toDesk');
  assert.equal(state().history.length,0);
  assert.equal($('[data-record]'),null);
});

test('a delayed delete remains pending across navigation and cannot be undone by a language save',{skip:!JSDOM},async t=>{
  const ui=await start(t),{w,$,click,wait,jump,state}=ui;
  click('[data-mode=practice]');
  for(const name of ['First answer','Second answer']){
    click('[data-start=writing]');click('#begin');await wait('#essay');
    $('#essay').value=name;$('#essay').dispatchEvent(new w.Event('input'));
    await endWriting(ui,{practice:true});
    click('#home');jump(10000);
  }
  const host=w.oirpHost;
  let release,requests=0;
  w.oirpHost=(op,params)=>{
    if(op==='save'&&++requests===1)return new Promise(resolve=>{release=()=>resolve(host(op,params))});
    return host(op,params);
  };
  click('#history');click('[data-delete="0"]');click('#affirm');await flushResult();
  assert.equal(state().history.length,2);
  assert.equal($('[data-record="0"]').disabled,true);
  assert.equal($('[data-delete="0"]').disabled,true);
  click('#lang');await flushResult();
  assert.equal(requests,1);
  assert.match($('[data-delete-notice]').textContent,/正在删除/);
  click('#home');release();await flushResult();
  assert.ok($('[data-start=writing]'));
  assert.equal(state().prefs.lang,'zh');
  assert.equal(state().history.length,1);
  assert.equal(state().history[0].results[0].answers[1],'First answer');
  click('#history');assert.equal(w.document.querySelectorAll('[data-record]').length,1);
  assert.equal($('[data-record="0"]').disabled,false);
  assert.equal($('[data-delete-notice]').textContent,'');
});

test('deleting the last unconfirmed result does not leave a stale retry or preserve a prior active version',{skip:!JSDOM},async t=>{
  const ui=await start(t),{w,$,click,wait,state}=ui;
  click('[data-mode=practice]');click('[data-start=writing]');click('#begin');await wait('#essay');
  const host=w.oirpHost;
  w.oirpHost=async(op,params)=>op==='save'?false:host(op,params);
  await endWriting(ui,{practice:true});await flushResult();
  assert.equal($('#result-save').dataset.state,'failed');
  w.oirpHost=host;
  click('#history');click('[data-delete="0"]');click('#affirm');await wait('#toDesk');
  assert.equal($('#result-save').hidden,true);
  assert.equal(state().active,null);
  assert.equal(state().history.length,0);
});

async function delayDelete(ui){
  const {w,click,wait}=ui;
  click('#history');
  const host=w.oirpHost;
  let settle;
  w.oirpHost=(op,params)=>{
    if(op==='save'&&!settle)return new Promise(resolve=>{
      settle=ok=>resolve(ok?host(op,params):false);
    });
    return host(op,params);
  };
  click('[data-delete="0"]');click('#affirm');await flushResult();
  assert.ok(settle);
  return async ok=>{settle(ok);await flushResult()};
}

test('a slow history change cannot start a second timer behind a cancelled or translated instruction screen',{skip:!JSDOM},async t=>{
  const ui=await start(t),{w,$,click,wait,jump,state,ops}=ui;
  click('[data-start=writing]');click('#begin');await wait('#essay');
  await endWriting(ui);
  const release=await delayDelete(ui),modeRequests=ops.filter(x=>x==='setStrict').length;
  click('#home');click('[data-start=writing]');click('#begin');
  assert.equal($('#begin').disabled,true);
  assert.match($('#start-status').textContent,/history/i);
  click('#cancel');click('[data-start=reading]');click('#lang');click('#begin');
  assert.equal($('#begin').disabled,true);
  assert.match($('#start-status').textContent,/成绩/);
  jump(73000);await release(true);
  assert.equal(ops.filter(x=>x==='setStrict').length,modeRequests);
  assert.equal(state().active,null);
  assert.equal($('#begin').disabled,false);
  click('#begin');click('#begin');await wait('#exam');
  assert.equal(state().active.section,'reading');
  assert.equal(state().active.deadline-w.Date.now(),3600000);
  assert.equal(ops.filter(x=>x==='setStrict').length,modeRequests+1);
  jump(3600001);w.document.dispatchEvent(new w.Event('visibilitychange'));await flushResult();
  assert.deepEqual(state().history.map(r=>r.skill),['reading']);
});

test('a deletion failure is visible off the history list and stays on the original row',{skip:!JSDOM},async t=>{
  const ui=await start(t),{$,click,wait,state}=ui;
  click('[data-start=writing]');click('#begin');await wait('#essay');await endWriting(ui);
  const release=await delayDelete(ui);
  click('#lang');click('#home');await release(false);
  assert.equal(state().history.length,1);
  assert.match($('#toast').textContent,/未删除/);
  assert.equal($('#toast').hidden,false);
  click('#history');
  assert.match($('[data-delete-notice]').textContent,/未删除/);
});

test('a delayed deletion keeps keyboard focus on the surviving attempt, not the old index',{skip:!JSDOM},async t=>{
  const ui=await start(t),{w,$,click,wait,jump}=ui;
  click('[data-mode=practice]');
  for(let i=0;i<3;i++){
    click('[data-start=writing]');click('#begin');await wait('#essay');
    await endWriting(ui,{practice:true});click('#home');jump(1000);
  }
  const release=await delayDelete(ui);
  $('[data-record="2"]').focus();
  await release(true);
  assert.equal(w.document.activeElement,$('[data-record="1"]'));
});

test('a slow native strict-mode reply can be cancelled, with no hidden timer or duplicate attempt',{skip:!JSDOM},async t=>{
  const ui=await start(t),{w,$,click,wait,jump,state}=ui;
  const host=w.oirpHost,entered=[];
  let release;
  w.oirpHost=(op,params)=>{
    if(op==='setStrict'&&params.value&&!release)return new Promise(resolve=>{release=()=>resolve(true)});
    if(op==='save'&&JSON.parse(params.data).active)entered.push(JSON.parse(params.data).active.section);
    return host(op,params);
  };
  click('[data-start=writing]');click('#begin');click('#cancel');
  click('[data-start=reading]');click('#begin');await wait('#exam');
  jump(73000);release();await flushResult();
  assert.equal($('#essay'),null);
  assert.equal(state().active.section,'reading');
  assert.ok(!entered.includes('writing'));
  jump(3600000);w.document.dispatchEvent(new w.Event('visibilitychange'));await flushResult();
  assert.deepEqual(state().history.map(r=>r.skill),['reading']);
});

test('an unconfirmed test mode is retryable and startup latency does not cost writing time',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state,jump}=await start(t);
  let calls=0,release;
  const host=w.oirpHost;
  w.oirpHost=(op,params)=>{
    if(op==='setStrict'&&params.value){
      if(!calls++)return Promise.reject(Error('Simulated mode refusal'));
      return new Promise(resolve=>{release=()=>resolve(true)});
    }
    return host(op,params);
  };
  click('[data-start=writing]');click('#begin');await flushResult();
  assert.match($('#start-status').textContent,/could not start/i);
  assert.equal($('#begin').disabled,false);
  assert.equal($('#exam'),null);
  click('#begin');jump(73000);
  release();await wait('#essay');
  assert.equal(state().active.deadline-w.Date.now(),3600000);
  assert.equal(calls,2);
});

test('a lost local voice can be replaced without replaying saved cues or resetting the exam',{skip:!JSDOM},async t=>{
  for(const mode of ['strict','practice']){
    const plays=[],restores=[],plans=[];let lost;
    const {w,$,state,jump,click}=await start(t,{mode,elapsed:12500,plan:2,load:async plan=>{
      plans.push(plan);
      if(plans.length===2)throw Error('No English voice yet');
      return Array.from({length:4},(_,i)=>({
        duration:450,currentTime:0,speechPlan:plan,
        pause(){this.paused=true},
        restoreProgress(mark){restores.push(mark.completed)},
        play(){this.paused=false;plays.push([i,this.currentTime]);lost=this}
      }));
    }});
    const focus=()=>w.dispatchEvent(new w.Event('focus'));
    const settle=async()=>{await new Promise(resolve=>setImmediate(resolve));focus()};
    await settle();
    const {deadline,interruptions}=state().active;
    lost.oncue({completed:1,silentUntil:12.5});
    lost.onerror(Error('Voice removed'));await settle();
    const retry=$('#retry-audio');
    assert.ok(retry,mode);retry.focus();jump(3000);focus();
    assert.equal(w.document.activeElement,retry);
    assert.equal(plans.length,1);
    click('#retry-audio');await settle();
    assert.ok($('#retry-audio'));
    assert.equal(plays.length,1);
    assert.deepEqual(state().active.interruptions,[...interruptions,'Audio interrupted. Recording timeline continued.']);
    jump(1500);click('#retry-audio');await settle();retry.click();
    assert.deepEqual(plans,[2,2,2]);assert.deepEqual(restores,[1]);
    assert.equal(plays.length,2);assert.equal(plays[1][0],0);
    assert.ok(Math.abs(plays[1][1]-17)<.25);
    assert.equal($('#retry-audio,#enable-audio'),null);
    lost.oncue({completed:2,silentUntil:17});await settle();
    const result=state().active;
    assert.equal(result.deadline,deadline);assert.equal(result.speechProgress.completed,2);
    assert.equal(result.answers[1],'Kelton');assert.deepEqual(result.flags,[1]);
    assert.equal(result.brokenPart,undefined);
  }
});

test('a stale local voice retry cannot replace the next part or interrupt the answer check',{skip:!JSDOM},async t=>{
  for(const part of [0,3]){
    let loads=0,active;
    const played=[];
    const {w,$,jump}=await start(t,{elapsed:(part+1)*450000-1000,load:async()=>{
      loads++;
      return Array.from({length:4},(_,i)=>({
        duration:450,restoreProgress(){},currentTime:0,
        pause(){this.paused=true},play(){this.paused=false;active=this;played.push(i)}
      }));
    }});
    await new Promise(r=>setImmediate(r));
    active.onerror(Error('Engine stopped'));w.dispatchEvent(new w.Event('focus'));
    const retry=$('#retry-audio');assert.ok(retry);
    jump(1200);retry.click();w.dispatchEvent(new w.Event('focus'));
    assert.equal(loads,1);assert.equal($('#retry-audio'),null);
    assert.deepEqual(played,part===0?[0,1]:[3]);
    if(part===3)assert.equal($('#soundstatus').textContent,'Check your answers');
  }
});


test('word hints are scoped to one strict attempt, speech plan and part', {skip:!JSDOM},async t=>{
  const key='oirp:speech-position';
  for(const kind of ['same','otherStart','otherPart','otherPlan','differentDeadline','practice','corrupt','blocked','deniedWrite']){
    const marks=[];let audio;
    const {w,state,jump}=await start(t,{mode:kind==='practice'?'practice':'strict',elapsed:2000,plan:2,setup(w,a){
      if(kind==='deniedWrite'){
        Object.defineProperty(w,'sessionStorage',{value:{getItem(){return null},setItem(){throw Error('quota exceeded')}}});
        return;
      }
      if(kind==='blocked'){
        Object.defineProperty(w,'sessionStorage',{get(){throw Error('storage disabled')}});
        return;
      }
      const entry=[a.sectionStartedAt+(kind==='otherStart'?1:0),a.deadline+(kind==='differentDeadline'?1:0),
        kind==='otherPart'?1:0,kind==='otherPlan'?1:2,0,8];
      w.sessionStorage.setItem(key,kind==='corrupt'?'{broken':JSON.stringify(entry));
    },load:async()=>Array.from({length:4},()=>({
      speechPlan:2,restoreProgress(){},duration:450,currentTime:0,paused:true,
      advanceToWord(m){marks.push([m.part,m.plan,m.cue,m.word])},
      play(){audio=this;this.paused=false},pause(){this.paused=true}
    }))});
    await new Promise(r=>setImmediate(r));
    assert.ok(audio&&!audio.paused,kind);
    assert.deepEqual(marks,kind==='same'?[[0,2,0,8]]:[],kind);
    const a=state().active;
    if(kind!=='blocked')assert.equal(w.sessionStorage.getItem(key),null,kind);
    if(kind==='otherPart'){
      jump(450000);w.dispatchEvent(new w.Event('focus'));
      assert.deepEqual(marks,[],'a marker for a future part must not affect the handoff');
    }
    audio.wordMark={plan:2,cue:0,word:9};
    w.dispatchEvent(new w.Event('pagehide'));
    assert.equal(audio.paused,true,kind);
    if(kind==='blocked'||kind==='deniedWrite')continue;
    const written=w.sessionStorage.getItem(key);
    assert.deepEqual(JSON.parse(written),kind==='practice'?null:[a.sectionStartedAt,a.deadline,kind==='otherPart'?1:0,2,0,9],kind);
  }
});

test('strict restoration is announced only on success and ends with that sitting',{skip:!JSDOM},async t=>{
  const denied=await start(t,{elapsed:1930000,setup(w){
    const host=w.oirpHost;
    w.oirpHost=(op,p)=>op==='setStrict'?Promise.resolve(false):host(op,p);
  }});
  assert.ok(denied.$('#retry'));
  assert.ok(denied.$('#toast').hidden,'never announce a rejected restore');
  const {click,wait,$}=await start(t,{elapsed:1930000});
  assert.match($('#toast').textContent,/Resumed/);
  assert.equal($('#toast').hidden,false);
  click('#options');click('#leave');click('[data-close]');await flushResult();
  assert.ok($('#exam'));
  click('#options');click('#leave');click('#affirm');await wait('[data-start=writing]');
  assert.equal($('#toast').hidden,true);
  click('[data-start=writing]');click('#begin');await wait('#essay');
  assert.equal($('#toast').hidden,true);
});

test('expiry immediately after recovery removes the old notice and retains the result',{skip:!JSDOM},async t=>{
  const {w,$,wait,state,jump}=await start(t,{elapsed:9119500});
  assert.ok($('#essay'));assert.equal($('#toast').hidden,false);
  jump(510);w.document.dispatchEvent(new w.Event('visibilitychange'));await wait('[data-rv-skill="writing"]');
  assert.equal($('#toast').hidden,true);
  assert.equal(state().history.length,1);
});

for(const mode of ['strict','practice'])test('active '+mode+' exit awaits storage, preserves the old checkpoint on failure and retries once',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state}=await start(t);
  if(mode==='practice'){click('#lang');click('[data-mode="practice"]')}
  click('[data-start=writing]');click('#begin');await wait('#essay');
  $('#essay').value='The saved text.';$('#essay').dispatchEvent(new w.Event('input'));
  click('#flag');await flushResult();
  const original=state(),host=w.oirpHost;
  let finish,clears=0;
  w.oirpHost=(op,p)=>{
    if(op==='save'&&JSON.parse(p.data).active===null&&++clears===1)
      return new Promise(ok=>{finish=ok});
    return host(op,p);
  };
  click('#options');click('#leave');click('#affirm');await flushResult();
  assert.equal(clears,1);
  assert.equal($('[data-start]'),null,'do not offer a fresh test before storage replies');
  assert.ok($('#discard-status'));
  finish(false);await wait('#retry-discard:enabled');
  assert.equal(w.document.activeElement.id,'retry-discard');
  assert.match($('#discard-status').textContent,mode==='strict'?/could not|not confirmed/i:/未能|未确认/);
  assert.deepEqual(state(),original);
  click('#retry-discard');await wait('[data-start=writing]');
  assert.equal(clears,2);assert.equal(state().active,null);assert.deepEqual(state().history,[]);
});

test('an interrupted attempt cannot be silently discarded from the recovery screen',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state}=await start(t,{elapsed:1930000,setup(w){
    const host=w.oirpHost;
    w.oirpHost=(op,p)=>op==='setStrict'?Promise.resolve(false):host(op,p);
  }});
  const original=state(),host=w.oirpHost;
  let clears=0;
  w.oirpHost=(op,p)=>op==='save'&&++clears===1?Promise.reject(Error('disk error')):host(op,p);
  click('#discard');click('#affirm');await flushResult();
  assert.equal($('[data-start]'),null);assert.ok($('#retry-discard:enabled'));
  assert.deepEqual(state(),original);
  click('#retry-discard');await wait('[data-start=writing]');
  assert.equal(clears,2);assert.equal(state().active,null);assert.deepEqual(state().history,[]);
});

for(const mode of ['strict','practice'])test('confirmed '+mode+' discard dismisses a late save failure from that attempt only',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state}=await start(t);
  if(mode==='practice')click('[data-mode="practice"]');
  click('[data-start=writing]');click('#begin');await wait('#essay');
  const host=w.oirpHost;
  let rejectInput,clear;
  w.oirpHost=(op,p)=>{
    if(op!=='save')return host(op,p);
    if(!JSON.parse(p.data).active)return new Promise(resolve=>{clear=()=>resolve(host(op,p))});
    return new Promise(resolve=>{rejectInput=()=>resolve(false)});
  };
  $('#essay').value='One last edit.';$('#essay').dispatchEvent(new w.Event('input'));
  click('#options');click('#leave');click('#affirm');await flushResult();
  rejectInput();await flushResult();
  assert.equal($('#toast').hidden,false);
  clear();await wait('[data-start=reading]');
  assert.equal($('#toast').hidden,true);
  assert.equal(state().active,null);
});

test('a slow discard offers a reload without enabling another write or reporting success',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state}=await start(t);
  click('[data-start=reading]');click('#begin');await wait('#exam');
  const host=w.oirpHost,timeout=w.setTimeout.bind(w);
  let delay,finish,clears=0;
  w.setTimeout=(fn,ms,...args)=>ms===4000?(delay=fn,0):timeout(fn,ms,...args);
  w.oirpHost=(op,p)=>{
    if(op!=='save'||JSON.parse(p.data).active)return host(op,p);
    clears++;
    return new Promise(resolve=>{finish=()=>resolve(host(op,p))});
  };
  click('#options');click('#leave');click('#affirm');await flushResult();
  delay();
  assert.ok(state().active);
  assert.equal($('#retry-discard').disabled,true);
  assert.equal($('#reopen-saved').hidden,false);
  assert.equal($('#reopen-saved').disabled,false);
  assert.equal($('[data-start]'),null);
  assert.equal(clears,1);
  w.UI.toast('An unrelated notice',10000,'library');
  finish();await wait('[data-start=reading]');
  assert.equal(state().active,null);assert.equal(clears,1);
  assert.equal($('#toast').textContent,'An unrelated notice');
  assert.equal($('#toast').hidden,false);
});

for(const confirm of [true,false])test('a deadline during interrupted recovery wins over '+(confirm?'discard':'cancel'),{skip:!JSDOM},async t=>{
  const {w,$,click,wait,state,jump}=await start(t,{elapsed:9119000,setup(w){
    const host=w.oirpHost;
    w.oirpHost=(op,p)=>op==='setStrict'?Promise.resolve(false):host(op,p);
  }});
  click('#discard');jump(1010);
  click(confirm?'#affirm':'[data-close]');await flushResult();
  assert.equal(state().history.length,1);
  assert.equal(state().active,null);
  assert.deepEqual(state().history[0].results.map(r=>[r.skill,r.expired]),[['listening',true],['reading',true],['writing',true]]);
  assert.ok($('[data-rv-skill="writing"]'));
  w.dispatchEvent(new w.Event('blur'));await flushResult();
  assert.equal(state().history.length,1);
});

test('a failed first render releases strict mode and cannot resurrect discarded answers on blur',{skip:!JSDOM},async t=>{
  const strict=[];
  const {w,$,click,wait,state}=await start(t,{elapsed:1930000,setup(w){
    const host=w.oirpHost;
    w.oirpHost=async(op,p)=>{
      if(op==='setStrict')strict.push(p.value);
      if(op!=='load')return host(op,p);
      const saved=JSON.parse(await host(op,p));
      saved.active=w.Session.catchUp(saved.active);
      saved.active.flags=null;
      return JSON.stringify(saved);
    };
  }});
  assert.ok($('#discard'));
  click('#discard');click('#affirm');await wait('[data-start=reading]');
  assert.equal(state().active,null);
  w.dispatchEvent(new w.Event('blur'));await flushResult();
  assert.deepEqual(strict,[true,false]);
  assert.equal(state().active,null);
});

test('a recovery confirmation does not discard the next section when reading expires',{skip:!JSDOM},async t=>{
  const {w,click,state,jump,$}=await start(t,{elapsed:5519000,setup(w){
    const host=w.oirpHost;
    w.oirpHost=(op,p)=>op==='setStrict'?Promise.resolve(false):host(op,p);
  }});
  const started=state().active.startedAt;
  click('#discard');jump(1010);click('#affirm');await flushResult();
  assert.equal(state().active.section,'writing');
  assert.equal(state().active.deadline,started+9120000);
  assert.deepEqual(state().active.results.map(r=>r.skill),['listening','reading']);
  assert.equal(w.document.activeElement,$('#retry'));
  assert.equal(state().history.length,0);
});

test('unusable saved listening lengths do not leave the host in strict mode',{skip:!JSDOM},async t=>{
  const strict=[];
  const {click,wait,state}=await start(t,{elapsed:2000,setup(w){
    const host=w.oirpHost;
    w.oirpHost=async(op,p)=>{
      if(op==='setStrict')strict.push(p.value);
      if(op!=='load')return host(op,p);
      const saved=JSON.parse(await host(op,p));
      saved.active.lastSeen=w.Date.now();
      saved.active.lengths=null;
      return JSON.stringify(saved);
    };
  }});
  click('#discard');click('#affirm');await wait('[data-start=writing]');
  assert.deepEqual(strict,[true,false]);
  assert.equal(state().active,null);
});

test('desktop headphone checks recover from a missing native reply and ignore stale callbacks',{skip:!JSDOM},async t=>{
  const {w,$,click,ops}=await desktopAudio(t);
  let finishes=[],stops=0;
  const host=w.oirpHost,timer=w.setTimeout.bind(w),timeouts=[];
  w.setTimeout=(fn,ms,...args)=>ms===15000?(timeouts.push(fn),0):timer(fn,ms,...args);
  w.oirpHost=async(op,p)=>{
    if(op==='speak')return new Promise(resolve=>finishes.push(resolve));
    if(op==='stopSpeech')stops++;
    return host(op,p);
  };
  click('[data-start=listening]');click('#soundcheck');await flushResult();
  assert.ok($('#sound-volume').disabled&&$('#begin').disabled);
  assert.equal(timeouts.length,1);
  timeouts[0]();await flushResult();
  assert.equal(stops,1);
  assert.ok(!$('#sound-volume').disabled&&!$('#soundcheck').disabled&&$('#begin').disabled);
  assert.match($('#soundlabel').textContent,/retry/i);
  click('#soundcheck');await flushResult();
  finishes[0](true);await flushResult();
  assert.ok($('#soundcheck').disabled&&$('#begin').disabled);
  click('#lang');await flushResult();assert.equal(stops,2);
  click('#soundcheck');await flushResult();
  timeouts[1]();finishes[1](true);await flushResult();
  assert.equal(stops,2);
  assert.ok($('#soundcheck').disabled&&$('#begin').disabled);
  finishes[2](true);await flushResult();
  assert.ok(!$('#begin').disabled);assert.ok(!ops.includes('setStrict'));
});

for(const windows of [false,true])test('missing built-in desktop audio explains local recovery before the clock, Windows='+windows,{skip:!JSDOM},async t=>{
  const {w,$,click,ops}=await desktopAudio(t);
  w.oirpWindows=windows;
  w.Audio=class{load(){this.onerror()}};
  click('[data-start=listening]');await flushResult();
  assert.match($('#soundlabel').textContent,windows?/reopen OIRP/i:/Install-macOS.command/);
  click('#lang');await flushResult();
  assert.match($('#soundlabel').textContent,/英语语音/);
  click('#soundcheck');await flushResult();
  assert.ok($('#begin').disabled&&!ops.includes('setStrict'));
  click('#cancel');click('[data-start=reading]');assert.ok(!$('#begin').disabled);
});
