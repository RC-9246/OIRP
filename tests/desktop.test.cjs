// Entry-point integration with real UI, in-memory host and test-only clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
let JSDOM;
try { ({JSDOM}=require('jsdom')); } catch {}
const web = path.resolve(__dirname,'../web');
async function start(t){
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
    if(op==='save')data=params.data;
    return true;
  };
  for(const script of w.document.querySelectorAll('script[src]')){
    w.eval(fs.readFileSync(path.join(web,script.getAttribute('src')),'utf8'));
  }
  const wait=async(sel)=>{for(let i=0;i<100;++i){if($(sel))return;await new Promise(r=>setTimeout(r,15))}assert.fail('Timed out waiting for '+sel+' '+$('#app').textContent.slice(0,150))};
  await wait('[data-start="full"]');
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
test('reading flags, answers and practice-only pause are independent',{skip:!JSDOM},async t=>{
  const {w,$,click,wait,jump,state}=await start(t);
  click('[data-mode="practice"]');click('[data-start="reading"]');click('#begin');await wait('#pause');
  click('[data-nav="7"]');const inp=$('[data-q="7"] input');inp.value='pencil';inp.dispatchEvent(new w.Event('input'));
  click('#flag');click('[data-part="1"]');click('[data-part="0"]');
  assert.equal($('[data-q="7"] input').value,'pencil');
  assert.ok($('[data-nav="7"]').classList.contains('flagged'));
  click('#pause');jump(4000000);w.document.dispatchEvent(new w.Event('visibilitychange'));click('#resume');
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
