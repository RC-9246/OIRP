const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const exercise = fs.readFileSync(path.join(__dirname,'motion-flow.js'),'utf8');

// Exercise the same probe as the browser and isolated WebKit test. These
// deliberately inconsistent fixtures must fail even without a visible window.
function run({passive=false,host=true,pseudo=host,active=true,reduced=false,
  duration=reduced?'0s':host?'0.1s':'0.2s',wrap=false,offset=2,
  left=40,bottom,home=0,resize=false,lose=false}={}) {
  let ms=0;
  const rect=(top,height,x=0,width=300)=>({top,bottom:top+height,left:x,right:x+width,height,width});
  const pane={clientHeight:360,clientWidth:380,getBoundingClientRect:()=>rect(90,360,0,380),scrollTop:0};
  const input={
    matches:s=>s===':focus' && pseudo && !(lose && ms>0),
    getBoundingClientRect:()=>({...rect(90+offset+(wrap?36:0),22,left,102),...(bottom==null?{}:{bottom})})
  };
  const first={
    getBoundingClientRect:()=>rect(90+(home?2:125),180),
    closest:s=>s==='.q-group'?{getBoundingClientRect:()=>rect(resize?-145:122,600)}:null
  };
  const nodes={'#right':pane,'#left':{scrollTop:17},'.q-choice':{},'#options':{click:()=>{doc.activeElement=nodes['.optbar h1']}},
    '.examhead':{getBoundingClientRect:()=>rect(0,56)},'[data-q="8"] input':input,
    '[data-q="8"]':{getBoundingClientRect:()=>rect(90+(wrap?offset:offset-4),72)},
    '[data-q="1"]':first,'[data-nav="8"]':{click(){doc.activeElement=active?input:null}},
    '[data-nav="1"]':{click(){pane.scrollTop=home;doc.activeElement=null}},
    '.optbar h1':{},'#dialog [data-close]':{click(){}},'#dialog':{open:false}};
  const doc={querySelector:q=>nodes[q],hasFocus:()=>host && !(lose && ms>0),visibilityState:'visible'};
  const scope={document:doc,innerWidth:810,innerHeight:501,matchMedia:()=>({matches:reduced}),
    getComputedStyle:el=>({transitionDuration:el===input?duration:reduced?'0s':el===nodes['.q-choice']?'0.2s':'0.1s'}),
    performance:{now:()=>ms},setTimeout:(done,n)=>{ms+=n;done()}};
  return vm.runInNewContext('('+exercise+'\n)',scope)({passive});
}

test('motion distinguishes the active answer from focus in a passive Mac window',async()=>{
  for(const reduced of [true,false]){
    for(const host of [true,false]){
      const result=await run({passive:!host,host,reduced});
      assert.equal(result.focus.immediate.document,host);
      assert.equal(result.focus.settled.pseudo,host);
      assert.equal(result.focus.immediate.duration,reduced?'0s':host?'0.1s':'0.2s');
      await assert.rejects(run({passive:true,host,reduced,pseudo:!host}),/focus/);
      await assert.rejects(run({passive:true,host,reduced,active:false}),/active|focus/);
      await assert.rejects(run({passive:true,host,reduced,duration:reduced?'0.1s':host?'0.2s':'0.1s'}),/duration/);
    }
  }
  await assert.rejects(run({host:false}),/foreground/);
  await assert.rejects(run({lose:true}),/foreground/);
});

test('motion records a wrapped prompt but still requires visible input, exact stops and a valid return',async()=>{
  for(const wrap of [false,true]){
    const report=await run({wrap});
    assert.equal(report.alignment,wrap?'row':'field');
    await assert.rejects(run({wrap,offset:8}),/inset/);
    await assert.rejects(run({wrap,left:-3}),/visible/);
    await assert.rejects(run({wrap,bottom:470}),/visible/);
  }
  await assert.rejects(run({home:163}),/home/);
  await run({home:163,resize:true});
});
