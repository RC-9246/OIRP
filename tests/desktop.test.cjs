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
  const ops=[];
  w.Date.now=()=>now;
  w.scrollTo=()=>{};
  w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(value){this.returnValue=value;this.open=false;this.dispatchEvent(new w.Event('close'))};
  w.oirpHost=async(op,params)=>{
    ops.push(op);
    if(op==='load')return data;
    if(op==='loadPaper')return '';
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
