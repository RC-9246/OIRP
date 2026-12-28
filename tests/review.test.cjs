'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
let JSDOM;
try { JSDOM = require('jsdom').JSDOM; }
catch (e) { if (e.code !== 'MODULE_NOT_FOUND' || !e.message.startsWith("Cannot find module 'jsdom'")) throw e; }
const domTest = (name, fn) => test(name, {skip:!JSDOM && 'install jsdom@26.1.0 for DOM checks'}, fn);
const tick = () => new Promise(resolve => setImmediate(resolve));
const endpoint = 'https://example.org/v1/chat/completions';
const first = {slot:'primary', endpoint, model:'mock-a', audio:false};
const second = {slot:'secondary',endpoint,model:'mock-b',audio:false};
const [a,b] = require('../calibration/blind.json');
const prompts = [a,b].map(x=>({prompt:x.prompt}));
function fixture() {
  const {window:w} = new JSDOM('<main></main><div id="toast"></div><dialog id="dialog"></dialog>',{runScripts:'outside-only'});
  const el = s => w.document.querySelector(s);
  const d=el('dialog');
  d.showModal=()=>d.open=true;
  d.close=value=>{d.open=false;d.returnValue=value;d.dispatchEvent(new w.Event('close'));};
  for (const name of ['ui','core','grader','review']) {
    w.eval(fs.readFileSync(path.join(__dirname,'..','web',name+'.js'),'utf8'));
  }
  const bridge=w.nativeCall;
  const calls=[],saved=[],store=new Map();
  const record={mode:'strict',title:'Paper',startedAt:1,results:[{skill:'writing',answers:{1:a.answer,2:b.answer},elapsed:3600}]};
  const prefs={lang:'en'};
  const options={root:el('main'),paper:{writing:prompts,speaking:{}},prefs,record,clips:[],tr:x=>x,save:(item=record)=>saved.push(JSON.stringify({prefs,record:item}))};
  options.saveReview=async(item,skill,report,current)=>{
    if(!current())return false;
    const reviews={...item.reviews,[skill]:report};
    if(await options.save({...item,reviews})===false)return false;
    item.reviews=reviews;
    return true;
  };
  w.nativeCall=async(op,payload)=>{
    calls.push([op,payload]);
    if(op==='keySet'){store.set(payload.slot,payload.key?payload.endpoint:null);return true;}
    if(op==='keyHas')return store.get(payload.slot)===payload.endpoint;
    if(op==='export')return true;
    if(op!=='ai')throw new Error(op);
    const tasks=[['TA','CC','LR','GRA'],['TR','CC','LR','GRA']].map((keys,i)=>({
      criteria:Object.fromEntries(keys.map(k=>[k,{band:7,evidence:i?'some town':'annual attendance',reason:'Specific <b>notes</b>.',next:'Support the conclusion.'}]))
    }));
    return JSON.stringify({choices:[{message:{content:JSON.stringify({tasks})}}]});
  };
  const type=(selector,text)=>{const node=el(selector);node.value=text;node.dispatchEvent(new w.Event('input',{bubbles:true}));};
  return {w,el,d,options,record,prefs,calls,saved,type,bridge};
}
domTest('preference writes are local, omit credentials, require a safe URL and support clearing',async t=>{
  const {w,el,d,options,prefs,calls,saved,type}=fixture();t.after(()=>w.close());
  w.Review.settings(options);
  const field=name=>'[data-rv-profile="primary"] [name="'+name+'"]';
  assert.equal(el('[data-rv-enable]').checked,false);
  el('[data-rv-enable]').click();
  type(field('endpoint'),'https://example.org/?key=unsafe');
  type(field('model'),'example');
  type(field('secret'),'synthetic-password');
  el('[data-rv-save]').click();await tick();
  assert.equal(d.open,true);
  assert.ok(!calls.some(([op])=>op==='keySet'));
  type(field('endpoint'),endpoint);type(field('secret'),'synthetic-password');
  el('[data-rv-save]').click();await tick();
  assert.equal(d.open,false);assert.equal(prefs.aiEnabled,true);
  assert.ok(calls.some(([op,p])=>op==='keySet' && p.key==='synthetic-password'));
  assert.equal(prefs.profiles[0].useStored,true);
  assert.doesNotMatch(JSON.stringify(saved),/synthetic-password/);
  assert.ok(!calls.some(([op])=>op==='ai'));
  w.Review.settings(options);await tick();
  assert.equal(el(field('secret')).value,'');
  el('[data-rv-profile="primary"] [data-rv-clear]').click();
  el('[data-rv-save]').click();await tick();
  assert.ok(calls.some(([op,p])=>op==='keySet' && p.key===''));
  assert.equal(prefs.profiles[0].useStored,false);
});
domTest('each estimate needs informed consent, independent providers and a sanitized response',async t=>{
  const {w,el,d,options,prefs,calls,record,saved}=fixture();t.after(()=>w.close());
  Object.assign(prefs,{aiEnabled:true,profiles:[first,second]});
  w.Review.show(options);
  el('[data-rv-grade]').click();await tick();
  assert.equal(d.open,true);assert.match(d.textContent,/example.org/);
  assert.match(d.textContent,/mock-b/);assert.match(d.textContent,/answer/i);
  assert.equal(calls.length,0);d.close();await tick();
  assert.equal(calls.length,0);
  el('[data-rv-grade]').click();await tick();
  el('[data-rv-send]').click();await tick();
  assert.equal(calls.filter(([op])=>op==='ai').length,2);
  assert.equal(record.reviews.writing.estimate,7);assert.ok(saved.length);
  assert.match(el('.report').textContent,/Specific <b>notes<\/b>/);
  assert.doesNotMatch(el('.report').innerHTML,/Specific <b>notes/);
  assert.ok(!el('[data-rv-overall]'));
});
domTest('absent paper cannot grade, objective answers remain inspectable, only an export goes to disk',async t=>{
  const {w,el,options,prefs,calls,record}=fixture();t.after(()=>w.close());
  options.paper=null;
  Object.assign(prefs,{aiEnabled:true,profiles:[first]});
  const report={band:6,raw:23,total:40,questions:[{part:1,n:1,given:'<img src=x>',expected:'cat',explanation:'A small animal',correct:false}]};
  record.results.unshift({skill:'reading',report,answers:{1:'<img src=x>'}});
  record.secret='unrelated';record.results[0].base64='not-to-export';record.clips=[{base64:'not-to-export'}];
  w.Review.show(options);
  assert.match(el('main').textContent,/small animal/);
  assert.equal(el('main img'),null);
  el('[data-rv-skill="writing"]').click();
  assert.ok(!el('[data-rv-grade]')||el('[data-rv-grade]').disabled);
  el('[data-rv-export]').click();await tick();
  assert.equal(calls.length,1);
  const [op,p]=calls[0];assert.equal(op,'export');
  assert.equal(JSON.parse(p.data).results[0].report.raw,23);
  assert.doesNotMatch(p.data,/not-to-export|unrelated|example.org/);
});
domTest('text speaking warns about missing audio, export contains no recordings, no automatic review',async t=>{
  const {w,el,d,options,prefs,calls,record,type}=fixture();t.after(()=>w.close());
  Object.assign(prefs,{aiEnabled:true,profiles:[first]});
  record.results=[{skill:'speaking',answers:{},elapsed:711}];
  options.clips=[{prompt:'Your <name>?',base64:'AAAA',part:1}];
  w.Review.show(options);
  type('[data-rv-transcript]','I borrowed a bike.');
  el('[data-rv-grade]').click();await tick();
  assert.match(d.textContent,/pronunciation/i);assert.equal(calls.length,0);
  el('[data-rv-send]').click();await tick();
  const request=calls.find(([op])=>op==='ai')[1];
  assert.match(request.body,/I borrowed a bike/);assert.doesNotMatch(request.body,/input_audio|AAAA/);
  assert.equal(record.reviews.speaking.estimate,null);
  el('[data-rv-wav]').click();await tick();
  const exp=calls.find(([op])=>op==='export')[1];
  assert.equal(exp.data,'AAAA');assert.equal(exp.base64,true);
});
domTest('overall only with four complete sections, including the quarter-band rounding boundary',t=>{
  const {w,el,options,record}=fixture();t.after(()=>w.close());
  record.results.push({skill:'listening',report:{band:7.5,raw:32,total:40,questions:[]}},
    {skill:'reading',report:{band:7,raw:30,total:40,questions:[]}},{skill:'speaking',answers:{}});
  record.reviews={writing:{type:'writing',estimate:7,flags:[],reviews:[]},speaking:{type:'speaking',estimate:null,flags:[],reviews:[]}};
  w.Review.show(options);assert.equal(el('[data-rv-overall]'),null);
  record.reviews.speaking.estimate=7.5;
  w.Review.show(options);assert.match(el('[data-rv-overall]').textContent,/7.5/);
});
domTest('a session-only credential is never persisted or reused for a changed address',async t=>{
  const {w,el,options,prefs,type,calls,saved}=fixture();t.after(()=>w.close());
  const field=name=>'[data-rv-profile="primary"] [name="'+name+'"]';
  w.Review.settings(options);el('[data-rv-enable]').click();
  type(field('model'),'example');type(field('secret'),'personal-temp');
  el(field('remember')).click();el('[data-rv-save]').click();await tick();
  assert.equal(prefs.profiles[0].useStored,false);
  assert.ok(!calls.some(([op])=>op==='keySet'));
  w.Review.show(options);
  const send=async()=>{el('[data-rv-grade]').click();el('[data-rv-send]').click();await tick();};
  await send();
  assert.equal(calls.find(([op])=>op==='ai')[1].key,'personal-temp');
  el('[data-rv-config]').click();type(field('endpoint'),endpoint);el('[data-rv-save]').click();await tick();
  await send();
  const final=calls.filter(([op])=>op==='ai').at(-1)[1];
  assert.equal(final.endpoint,endpoint);assert.equal(final.key,undefined);
  assert.doesNotMatch(JSON.stringify(saved),/personal-temp/);
});
domTest('a failed second request preserves the previous report and communicates the failed update',async t=>{
  const {w,el,options,prefs,record}=fixture();t.after(()=>w.close());
  Object.assign(prefs,{aiEnabled:true,profiles:[first]});w.Review.show(options);
  const send=async()=>{el('[data-rv-grade]').click();el('[data-rv-send]').click();await tick();};
  await send();assert.equal(record.reviews.writing.estimate,7);
  w.nativeCall=async()=>{throw new Error('HTTP 429');};
  await send();
  assert.equal(record.reviews.writing.estimate,7);
  assert.match(el('main').textContent,/previous review/i);
});
domTest('an incomplete audio reviewer can be left out and unselected endpoints receive nothing',async t=>{
  const {w,el,options,prefs,record,calls,type}=fixture();t.after(()=>w.close());
  Object.assign(prefs,{aiEnabled:true,profiles:[first,{...second,audio:true}]});
  record.results=[{skill:'speaking',answers:{}}];
  options.clips=[{prompt:'Describe a task.',part:1,base64:'AAAA'}];
  w.Review.show(options);
  type('[data-rv-transcript]','A short answer.');
  el('[data-rv-grade]').click();
  assert.ok(el('[data-rv-recipient="1"]').disabled);
  const left=el('[data-rv-recipient="0"]');left.click();
  assert.equal(el('[data-rv-send]').disabled,true);
  left.click();el('[data-rv-send]').click();await tick();
  assert.equal(calls.length,1);assert.equal(calls[0][1].slot,'primary');
});
domTest('web prompts for a browser-safe key, never calls an OS credential operation and sends only after approval',async t=>{
  const {w,el,d,options,prefs,calls,saved,type}=fixture();t.after(()=>w.close());
  w.oirpWeb=true;
  const field=name=>'[data-rv-profile="primary"] [name="'+name+'"]';
  w.Review.settings(options);el('[data-rv-enable]').click();
  assert.equal(el('[name=remember]'),null);
  assert.doesNotMatch(d.textContent,/Keychain|DPAPI/);
  assert.match(d.textContent,/CORS/);
  assert.match(d.textContent,/short-lived/);
  type(field('model'),'web-demo');type(field('secret'),'tab-only-demo');
  el('[data-rv-save]').click();await tick();
  assert.equal(prefs.profiles[0].useStored,false);
  assert.equal(calls.length,0);
  w.Review.show(options);el('[data-rv-grade]').click();
  assert.equal(calls.length,0);
  el('[data-rv-send]').click();await tick();
  assert.equal(calls.length,1);assert.equal(calls[0][1].key,'tab-only-demo');
  el('[data-rv-config]').click();el('[data-rv-profile="primary"] [data-rv-clear]').click();
  el('[data-rv-save]').click();await tick();
  el('[data-rv-grade]').click();el('[data-rv-send]').click();await tick();
  assert.equal(calls.length,2);assert.equal(calls[1][1].key,undefined);
  assert.equal(calls[1][1].useStored,false);
  assert.doesNotMatch(JSON.stringify(saved),/tab-only-demo/);
  el('[data-rv-export]').click();await tick();
  assert.match(el('#toast').textContent,/download requested/i);
  assert.doesNotMatch(el('#toast').textContent,/saved/i);
});
domTest('web ignores an obsolete desktop key reference, clears memory on disable and explains CORS in Chinese',async t=>{
  const {w,el,d,options,prefs,calls,type}=fixture();t.after(()=>w.close());
  w.oirpWeb=true;
  Object.assign(prefs,{aiEnabled:true,lang:'zh',profiles:[{...first,useStored:true}]});
  options.tr=(en,zh)=>zh;
  const send=async()=>{el('[data-rv-grade]').click();el('[data-rv-send]').click();await tick();};
  const save=async()=>{el('[data-rv-save]').click();await tick();};
  w.Review.show(options);await send();
  assert.equal(calls[0][1].useStored,false);
  el('[data-rv-config]').click();
  assert.match(d.textContent,/CORS/);assert.match(d.textContent,/临时/);
  type('[data-rv-profile="primary"] [name=secret]','in-tab');await save();
  el('[data-rv-config]').click();el('[data-rv-enable]').click();await save();
  el('[data-rv-config]').click();el('[data-rv-enable]').click();await save();
  await send();
  assert.equal(calls.length,2);assert.equal(calls[1][1].key,undefined);
  assert.equal(calls[1][1].useStored,false);
  el('[data-rv-export]').click();await tick();
  assert.match(el('#toast').textContent,/下载/);assert.doesNotMatch(el('#toast').textContent,/已保存/);
});
domTest('browser bridge gets one approved request and forgets the token on pagehide',async t=>{
  const {w,el,options,type,bridge,saved}=fixture();t.after(()=>w.close());
  const requests=[];
  w.fetch=async(url,request)=>{requests.push([url,request]);return new Response('{"choices":[]}');};
  w.isSecureContext=true;w.TextDecoder=TextDecoder;w.nativeCall=bridge;
  w.eval(fs.readFileSync(path.join(__dirname,'..','browser','host.js'),'utf8'));
  assert.equal(w.oirpWeb,true);
  const field=name=>'[data-rv-profile="primary"] [name="'+name+'"]';
  w.Review.settings(options);
  el('[data-rv-enable]').click();
  type(field('endpoint'),'http://127.0.0.1:0/v1/chat/completions');
  type(field('model'),'local-example');
  el('[data-rv-save]').click();await tick();assert.ok(el('[data-rv-error]').textContent);
  type(field('endpoint'),endpoint);type(field('secret'),'memory-only-fixture');
  el('[data-rv-save]').click();await tick();
  w.Review.show(options);
  el('[data-rv-grade]').click();
  assert.equal(requests.length,0);
  el('[data-rv-send]').click();await tick();
  assert.equal(requests.length,1);
  const [url,request]=requests[0];
  assert.equal(url,endpoint);assert.equal(request.headers.Authorization,'Bearer memory-only-fixture');
  assert.equal(request.mode,'cors');assert.equal(request.credentials,'omit');
  assert.doesNotMatch(request.body,/memory-only-fixture/);
  w.dispatchEvent(new w.Event('pagehide'));
  el('[data-rv-grade]').click();el('[data-rv-send]').click();await tick();
  assert.equal(requests.length,2);assert.equal(requests[1][1].headers.Authorization,undefined);
  assert.doesNotMatch(JSON.stringify(saved),/memory-only-fixture/);
});

domTest('interruption history follows the result language without changing the original messages',t=>{
  const {w,el,options,record,prefs,saved,calls}=fixture();t.after(()=>w.close());
  record.results=[{skill:'listening',elapsed:1920,report:{raw:20,total:40,band:5.5,questions:[]}}];
  record.interruptions=Object.freeze([
    'App reopened. The original deadline was retained.',
    'Audio interrupted. Recording timeline continued.',
    'Audio resynchronised after interruption.',
    'Audio unavailable after reopening. The clock continued.',
    'Playback permission required in Part 1. The clock continued.',
    'Playback stalled in Part 2. The clock continued.',
    'Audio paused unexpectedly in Part 3. The clock continued.',
    'Playback gap in Part 2.',
    'Audio gap between Part 1 and Part 3.',
    'Audio gap between Part 4 and the answer check.'
  ]);
  const original=JSON.stringify(record);
  for(const lang of ['en','zh','en']){
    prefs.lang=lang;
    w.Review.show({...options,tr:(en,zh)=>lang==='zh'?zh:en});
    const message=el('[data-rv-summary] .rv-error').textContent;
    if(lang==='en')assert.ok(message.endsWith(record.interruptions.join(' · ')));
    else{
      assert.doesNotMatch(message,/[a-z]/i);
      for(const action of ['截止时间','播放进度','重新同步','无法加载音频','第 1 部分需要播放权限',
        '第 2 部分播放卡住','第 3 部分意外暂停','第 2 部分的音频有缺失','第 1 部分与第 3 部分','第 4 部分与检查答案']){
        assert.ok(message.includes(action),action);
      }
    }
    assert.equal(JSON.stringify(record),original);
  }
  assert.deepEqual(saved,[]);assert.deepEqual(calls,[]);
});

domTest('unrecognised interruption details stay literal in both result languages',t=>{
  const {w,el,options,record}=fixture();t.after(()=>w.close());
  record.interruptions=['Audio gap between Part 4 and the answer check. <img src=x> & "old"',
    'Playback stalled in Part 5. The clock continued.','constructor'];
  for(const tr of [en=>en,(_,zh)=>zh]){
    w.Review.show({...options,tr});
    const alert=el('[data-rv-summary] .rv-error');
    assert.ok(alert.textContent.endsWith(record.interruptions.join(' · ')));
    assert.equal(alert.children.length,0);
  }
});

domTest('a result retains its skill and unsaved transcript across language changes only in memory',async t=>{
  const {w,el,options,prefs,record,type,saved,calls}=fixture();t.after(()=>w.close());
  record.results.push({skill:'speaking',elapsed:720,answers:{}});
  w.Review.show(options);
  el('[data-rv-skill="speaking"]').click();
  const draft='An invented transcript that should stay in this session.';
  type('[data-rv-transcript]',draft);
  prefs.lang='zh';
  w.Review.show({...options,tr:(_,zh)=>zh});
  assert.equal(el('[data-rv-skill="speaking"]').getAttribute('aria-pressed'),'true');
  assert.equal(el('[data-rv-transcript]').value,draft);
  assert.match(el('[data-rv-grade]').textContent,/配置 AI/);
  options.save();
  assert.ok(!saved.join('').includes(draft));
  assert.ok(!JSON.stringify(record).includes(draft));
  assert.equal(calls.length,0);
  // A reload creates a new record object with the same timestamp.
  w.Review.show({...options,record:JSON.parse(JSON.stringify(record))});
  el('[data-rv-skill="speaking"]').click();
  assert.equal(el('[data-rv-transcript]').value,'');
});

domTest('reopening a record cannot duplicate an in-flight review and the visible result updates',async t=>{
  const {w,el,d,options,prefs,calls}=fixture();t.after(()=>w.close());
  Object.assign(prefs,{aiEnabled:true,profiles:[first]});
  const real=w.nativeCall;
  let release,requests=0;
  const gate=new Promise(resolve=>{release=resolve;});
  w.nativeCall=async(op,payload)=>{
    if(op==='ai'){requests++;await gate;}
    return real(op,payload);
  };
  w.Review.show(options);
  el('[data-rv-grade]').click();await tick();
  el('[data-rv-send]').click();await tick();
  assert.equal(requests,1);
  options.root.remove();
  const root=w.document.createElement('main');
  w.document.body.append(root);
  w.Review.show({...options,root});
  assert.equal(el('[data-rv-grade]').disabled,true);
  el('[data-rv-grade]').click();await tick();
  assert.equal(d.open,false);assert.equal(requests,1);
  release();await tick();await tick();
  assert.equal(calls.filter(([op])=>op==='ai').length,1);
  assert.equal(el('[data-rv-grade]').disabled,false);
  assert.match(el('.report').textContent,/7\.0/);
});

domTest('a saved setting updates the result before a delayed dialog close event',async t=>{
  const {w,d,el,options,prefs,calls,type}=fixture();t.after(()=>w.close());
  w.oirpWeb=true;
  d.close=()=>{d.open=false;};
  const configure=w.Review.show(options);
  configure();
  el('[data-rv-enable]').click();
  type('[data-rv-profile="primary"] [name="model"]','local-model');
  type('[data-rv-profile="primary"] [name="secret"]','synthetic-test-value');
  el('[data-rv-save]').click();await tick();
  assert.equal(d.open,false);
  assert.equal(prefs.aiEnabled,true);
  assert.match(el('[data-rv-grade]').textContent,/Request review/);
  assert.equal(el('[data-rv-profile="primary"] [name="secret"]').value,'');
  configure();el('[data-rv-enable]').click();
  d.dispatchEvent(new w.Event('close'));
  assert.ok(d.open);
  el('[data-rv-save]').click();await tick();
  assert.match(el('[data-rv-grade]').textContent,/Set up AI/);
  assert.equal(calls.length,0);
});

domTest('an API reply without usable criteria leaves manually imported feedback in place',async t=>{
  const {w,el,d,options,record,prefs}=fixture();t.after(()=>w.close());
  Object.assign(prefs,{aiEnabled:true,profiles:[first]});
  record.reviews={writing:{type:'writing',source:'external',lang:'en',estimate:5.5,flags:[],
    reviews:[{estimate:5.5,mode:'text',flags:[],tasks:[]}]}};
  w.nativeCall=async()=>JSON.stringify({choices:[{message:{content:JSON.stringify({tasks:[{criteria:{}},{criteria:{}}]})}}]});
  w.Review.show(options);el('[data-rv-grade]').click();
  assert.match(d.textContent,/replace your current feedback/);
  el('[data-rv-send]').click();await tick();
  assert.equal(record.reviews.writing.estimate,5.5);
  assert.equal(record.reviews.writing.source,'external');
  assert.match(el('main').textContent,/previous review/i);
});

domTest('an incomplete second opinion stays out of the saved estimate, and retry replaces it only on success',async t=>{
  const {w,el,options,prefs,record,saved}=fixture();t.after(()=>w.close());
  Object.assign(prefs,{aiEnabled:true,profiles:[first]});w.Review.show(options);
  const request=async()=>{el('[data-rv-grade]').click();el('[data-rv-send]').click();await tick();await tick();};
  await request();
  const prior=record.reviews.writing;
  assert.equal(prior.estimate,7);
  const service=w.nativeCall;
  prefs.profiles.push(second);
  w.nativeCall=async(op,payload)=>{
    if(op==='ai'&&payload.body.includes('mock-b'))throw Error('HTTP 503');
    return service(op,payload);
  };
  await request();
  assert.equal(record.reviews.writing,prior);
  assert.equal(saved.length,1);
  assert.equal(prior.reviews.length,1);
  assert.match(el('[data-rv-update]').textContent,/previous review/i);
  assert.match(el('[data-rv-update]').textContent,/503/);
  assert.match(el('[data-rv-update]').textContent,/No combined estimate/);
  assert.match(el('[data-rv-skill="writing"] strong').textContent,/7/);
  w.Review.show({...options,tr:(_,zh)=>zh});
  assert.match(el('[data-rv-update]').textContent,/上次评分/);
  w.nativeCall=service;
  await request();
  assert.equal(record.reviews.writing.reviews.length,2);
  assert.equal(saved.length,2);
  assert.equal(el('[data-rv-update]'),null);
});

domTest('the pending transcript is read-only across remounts and a changed draft cannot inherit stale feedback',async t=>{
  const {w,el,options,prefs,record,type,saved}=fixture();t.after(()=>w.close());
  record.results=[{skill:'speaking',answers:{},elapsed:700}];
  Object.assign(prefs,{aiEnabled:true,profiles:[first]});
  w.Review.show(options);
  const original='I went to the market on Monday and bought some pears.';
  const changed='I often cycle to work when the weather is fine.';
  const reply={tasks:[{criteria:Object.fromEntries(['LR','GRA'].map(key=>[key,{
    evidence:'the market on Monday',band:7,reason:'A specific example.',next:'Explain the contrast.'
  }]))}]};
  let release,requests=0;
  const gate=new Promise(resolve=>{release=resolve;});
  w.nativeCall=async()=>{requests++;await gate;return JSON.stringify({choices:[{message:{content:JSON.stringify(reply)}}]});};
  const request=()=>{el('[data-rv-grade]').click();el('[data-rv-send]').click();};
  type('[data-rv-transcript]',original);
  request();
  assert.ok(el('[data-rv-transcript]').readOnly);
  w.Review.show({...options,tr:(_,zh)=>zh});
  assert.ok(el('[data-rv-transcript]').readOnly);
  // Simulate a queued input event from an IME at the lock boundary.
  type('[data-rv-transcript]',changed);
  release();await tick();await tick();
  assert.equal(requests,1);
  assert.equal(saved.length,0);
  assert.equal(record.reviews,undefined);
  assert.equal(el('[data-rv-transcript]').value,changed);
  assert.equal(el('[data-rv-transcript]').readOnly,false);
  assert.match(el('[data-rv-update]').textContent,/转写稿/);
  assert.doesNotMatch(el('main').textContent,/the market on Monday/);
  type('[data-rv-transcript]',original);
  request();await tick();await tick();
  assert.equal(saved.length,1);
  assert.equal(requests,2);
  assert.match(el('.report').textContent,/the market on Monday/);
  assert.ok(!saved[0].includes(original));
  type('[data-rv-transcript]',changed);
  assert.equal(el('[data-rv-older]').hidden,false);
  assert.ok(!JSON.stringify(record).includes(changed));
});

domTest('mutating an essay while a request is running cannot attach feedback to the changed answer',async t=>{
  const {w,el,options,prefs,record,saved}=fixture();t.after(()=>w.close());
  Object.assign(prefs,{aiEnabled:true,profiles:[first]});w.Review.show(options);
  el('[data-rv-grade]').click();el('[data-rv-send]').click();
  record.results[0].answers[1]='Replacement answer.';
  await tick();await tick();
  assert.equal(saved.length,0);
  assert.equal(record.reviews,undefined);
  assert.match(el('[data-rv-update]').textContent,/answers changed/i);
  assert.equal(el('[data-rv-grade]').disabled,false);
});
