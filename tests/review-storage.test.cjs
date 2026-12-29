'use strict';
// Exercise the real application coordinator, results page and both skill
// reports with a delayed local store. Only synthetic materials leave the view.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
let JSDOM;
try{({JSDOM}=require('jsdom'))}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e}
const check=(name,fn)=>test(name,{skip:!JSDOM},fn);
const turn=()=>new Promise(r=>setImmediate(r));
const files=path.resolve(__dirname,'../web');
const source=name=>fs.readFileSync(path.join(files,name),'utf8');
const [a,b]=require('../calibration/blind.json');
const transcript='We visit the market on Monday to buy local fruit.';
async function start(t){
  const {window:w}=new JSDOM(source('index.html'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://oirp.local/'});
  t.after(()=>w.close());
  const find=s=>w.document.querySelector(s),click=s=>{assert.ok(find(s),s);find(s).click()};
  w.TextEncoder=TextEncoder;w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  const profile={slot:'primary',endpoint:'https://example.invalid/v1/chat/completions',model:'example',audio:false};
  const record={skill:'full',paperKey:'builtin',title:'Harbour',track:'Academic',mode:'practice',startedAt:1,results:[
    {skill:'writing',answers:{1:a.answer,2:b.answer},elapsed:3600},{skill:'speaking',answers:{},elapsed:660}
  ]};
  const state={prefs:{aiEnabled:true,profiles:[profile]},active:null,history:[record]};
  let stored=JSON.stringify(state),nextGate=null,requestCount=0;
  const writes=[],exports=[];
  w.oirpHost=async(op,params)=>{
    if(op==='load')return stored;
    if(op==='loadPaper'||op==='loadLibrary')return '';
    if(op==='export'){exports.push(JSON.parse(params.data));return true}
    if(op==='save'){
      writes.push(JSON.parse(params.data));
      if(nextGate){const gate=nextGate;nextGate=null;if(!await gate)return false}
      stored=params.data;return true;
    }
    if(op==='ai'){
      const speech=params.body.includes(transcript);
      const band=speech?6:7+requestCount;
      requestCount++;
      const tasks=(speech?[['LR','GRA']]:[['TA','CC','LR','GRA'],['TR','CC','LR','GRA']]).map((keys,i)=>({
        criteria:Object.fromEntries(keys.map(key=>[key,{band,evidence:speech?'the market on Monday':i?'some town':'annual attendance',
          reason:'A clear observation.',next:'Explain this contrast.'}]))
      }));
      return JSON.stringify({choices:[{message:{content:JSON.stringify({tasks})}}]});
    }
    throw Error('Unexpected host call '+op);
  };
  for(const script of w.document.querySelectorAll('script[src]'))w.eval(source(script.getAttribute('src')));
  const settle=async()=>{for(let i=0;i<4;i++)await turn()};
  await settle();click('#history');click('[data-record="0"]');
  const send=async()=>{click('[data-rv-grade]');click('[data-rv-send]');await settle()};
  const delay=()=>{let resolve;nextGate=new Promise(r=>{resolve=r});return resolve};
  return {w,find,click,send,delay,settle,writes,exports,stored:()=>JSON.parse(stored),requests:()=>requestCount};
}

check('a failed reassessment stays out of exports, language writes and a concurrent speaking save',async t=>{
  const {w,find,click,send,delay,settle,writes,exports,stored,requests}=await start(t);
  await send();
  assert.equal(stored().history[0].reviews.writing.estimate,7);
  const done=delay();
  await send();
  assert.equal(writes.at(-1).history[0].reviews.writing.estimate,8);
  click('#lang');click('[data-rv-export]');await settle();
  assert.equal(exports[0].reviews.writing.estimate,7);
  assert.equal(find('[data-rv-skill=writing] strong').textContent,'7.0');
  click('[data-rv-skill=speaking]');
  const field=find('[data-rv-transcript]');field.value=transcript;field.dispatchEvent(new w.Event('input'));
  await send();
  assert.equal(requests(),3);
  done(false);await settle();
  assert.equal(stored().prefs.lang,'zh');
  assert.equal(stored().history[0].reviews.writing.estimate,7);
  assert.equal(stored().history[0].reviews.speaking.reviews[0].tasks[0].criteria.LR.band,6);
  assert.ok(writes.slice(2).every(s=>s.history[0].reviews.writing.estimate===7));
  click('[data-rv-skill=writing]');
  assert.match(find('[data-rv-update]').textContent,/未保存/);
  click('[data-rv-retry-save]');await settle();
  assert.equal(requests(),3);
  assert.equal(stored().history[0].reviews.writing.estimate,8);
  assert.equal(stored().history[0].reviews.speaking.reviews[0].tasks[0].criteria.LR.band,6);
  assert.equal(find('[data-rv-update]'),null);
});

check('a first review survives a failed local save and retries with no second provider request',async t=>{
  const {click,find,send,delay,settle,stored,requests}=await start(t);
  const done=delay();
  await send();
  done(false);await settle();
  assert.equal(stored().history[0].reviews,undefined);
  assert.match(find('[data-rv-update]').textContent,/not saved/i);
  assert.doesNotMatch(find('[data-rv-update]').textContent,/previous review/i);
  assert.match(find('[data-rv-update]').textContent,/7\.0/);
  click('[data-rv-retry-save]');await settle();
  assert.equal(stored().history[0].reviews.writing.estimate,7);
  assert.equal(find('[data-rv-update]'),null);
  assert.ok(find('#toast').hidden||!find('#toast').textContent.includes('save failed'));
  assert.equal(requests(),1);
});

check('an accepted save publishes once before any later settings snapshots',async t=>{
  const {click,send,delay,settle,writes,stored}=await start(t);
  const done=delay();
  await send();click('#lang');done(true);await settle();
  assert.equal(writes.length,2);
  assert.equal(stored().prefs.lang,'zh');
  assert.equal(stored().history[0].reviews.writing.estimate,7);
});

check('the results list updates a committed band without replacing the focused row',async t=>{
  const {click,find,send,delay,settle}=await start(t);
  await send();
  const done=delay();
  await send();click('#allResults');
  const row=find('[data-record="0"]');row.focus();
  assert.equal(row.querySelector('.historymarks b').textContent,'7');
  done(true);await settle();
  assert.equal(row.querySelector('.historymarks b').textContent,'8');
  assert.equal(row.ownerDocument.activeElement,row);
});

check('an off-screen save failure follows its attempt through history and a language switch until local retry',async t=>{
  const {find,click,send,delay,settle,requests,stored}=await start(t);
  await send();
  const done=delay();await send();click('#allResults');
  const row=find('[data-record="0"]');row.focus();
  done(false);await settle();
  assert.match(row.textContent,/Writing.*not saved/i);
  assert.equal(row.ownerDocument.activeElement,row);
  assert.equal(row.querySelector('[data-grade=writing]').textContent,'7');
  click('#lang');await settle();
  assert.match(find('[data-record="0"]').textContent,/写作.*未保存/);
  click('[data-record="0"]');click('[data-rv-skill=speaking]');
  assert.match(find('[data-rv-skill=writing]').textContent,/未保存/);
  click('[data-rv-skill=writing]');click('[data-rv-retry-save]');await settle();
  click('#allResults');
  assert.doesNotMatch(find('[data-record="0"]').textContent,/未保存/);
  assert.equal(requests(),2);
  assert.equal(stored().history[0].reviews.writing.estimate,8);
});

check('a late composition event during a local retry marks the earlier speaking feedback as older',async t=>{
  const {w,find,click,send,delay,settle,requests}=await start(t);
  click('[data-rv-skill=speaking]');
  const edit=value=>{
    const field=find('[data-rv-transcript]');
    field.value=value;field.dispatchEvent(new w.Event('input'));
  };
  edit(transcript);
  const fail=delay();await send();fail(false);await settle();
  const done=delay();click('[data-rv-retry-save]');await settle();
  edit('My new answer.');
  done(true);await settle();
  assert.equal(requests(),1);
  assert.equal(find('[data-rv-older]').hidden,false);
  assert.equal(find('[data-rv-transcript]').value,'My new answer.');
});

for(const mode of ['strict','practice','paused'])check('late scoring cannot restore a discarded '+mode+' attempt',async t=>{
  const {w,find,click,send,settle,stored,writes,delay}=await start(t);
  const host=w.oirpHost;
  let release;
  // Defer one synthetic provider reply. Model the host's ordered writes,
  // including an outstanding deletion when feedback arrives.
  let tail=Promise.resolve();
  w.oirpHost=(op,params)=>{
    if(op==='ai')return new Promise(resolve=>{release=()=>resolve(host(op,params))});
    if(op==='save')return tail=tail.then(()=>host(op,params));
    if(op==='setStrict')return Promise.resolve(true);
    return host(op,params);
  };
  await send();
  click('#home');
  if(mode!=='strict')click('[data-mode=practice]');
  click('[data-start=writing]');click('#begin');await settle();
  find('#essay').value='Discard this draft.';
  find('#essay').dispatchEvent(new w.Event('input'));
  if(mode==='paused')click('#pause');
  await settle();
  assert.equal(stored().active.answers[1],'Discard this draft.');
  const clear=delay();
  if(mode==='paused')click('#exitPaused');
  else {click('#options');click('#leave')}
  click('#affirm');await settle();
  assert.equal(writes.at(-1).active,null);
  release();await settle();
  clear(true);await settle();
  assert.ok(find('[data-start=writing]'));
  assert.equal(stored().history[0].reviews.writing.estimate,7);
  assert.equal(stored().active,null,'the next launch must not recover the discarded draft');
  assert.ok(writes.slice(-2).every(s=>s.active===null));
});

check('keeping a paused draft cancels a discard queued behind an earlier rating',async t=>{
  const {w,find,click,send,settle,stored,writes,delay}=await start(t);
  const host=w.oirpHost;
  let release;
  w.oirpHost=(op,p)=>{
    if(op==='ai')return new Promise(resolve=>{release=()=>resolve(host(op,p))});
    if(op==='setStrict')return Promise.resolve(true);
    return host(op,p);
  };
  await send();click('#home');click('[data-mode=practice]');
  click('[data-start=writing]');click('#begin');await settle();
  find('#essay').value='Keep this draft.';
  find('#essay').dispatchEvent(new w.Event('input'));
  click('#pause');await settle();
  const saved=stored().active;
  const rating=delay();release();await settle();
  assert.equal(writes.at(-1).history[0].reviews.writing.estimate,7);
  const before=writes.length;
  click('#exitPaused');click('#affirm');await settle();
  click('#keep-paused');await settle();
  // Even if saving the retained pause now fails, the old receipt is real.
  w.oirpHost=(op,p)=>op==='save'&&JSON.parse(p.data).active?Promise.resolve(false):host(op,p);
  rating(true);await settle();
  assert.equal(find('#pause-save').dataset.state,'failed');
  assert.equal(writes.length,before,'a cancelled delete must never reach storage');
  assert.deepEqual(stored().active,saved);
  assert.equal(stored().history[0].reviews.writing.estimate,7);
});
