// Offline Web entry. Only the voice provider is synthetic. The real sound
// check, cue scheduler, exam clock, recovery button and local saves run.
'use strict';
const assert=require('node:assert/strict');
module.exports=async function listening(browser,scope){
  const ctx=await browser.newContext({viewport:{width:810,height:501},permissions:[]});
  try{
    const errors=[];
    ctx.on('request',r=>{if(/^https?:/.test(r.url())&&!r.url().startsWith(scope))errors.push('unexpected request')});
    await ctx.addInitScript(()=>{
      const voice={name:'Daniel',lang:'en-GB',localService:true,voiceURI:'test-local'};
      const alternate={...voice,name:'Alternate',voiceURI:'test-alternative'};
      const online={...voice,localService:false};
      let local=voice;
      window.voiceCalls=0;
      Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text}}});
      Object.defineProperty(window,'speechSynthesis',{value:{
        getVoices:()=>[online,local],cancel(){},
        speak(u){
          const call=++window.voiceCalls;
          if(u.voice!==local||!u.voice.localService)throw Error('Unexpected test voice');
          // Allow the headphone check. The first exam cue waits in the
          // queue then finishes in the same event turn. A retry succeeds.
          if(performance.getEntriesByType('navigation')[0]?.type==='reload'){
            window.rejoined=u.text;
            u.onstart?.();
          }else if(call===2){
            setTimeout(()=>{u.onstart?.();u.onend?.()},160);
          }else{
            u.onstart?.();
            if(call===4)window.loseVoice=()=>{
              const words=u.text.split(' ');
              const skip=words.slice(0,6).join(' ').length+1;
              window.remaining=u.text.slice(skip);
              u.onboundary({name:'word',charIndex:skip});
              local=alternate;
              u.onerror({error:'synthesis-failed'});
            };
            if(call===5)window.forwardOnly=!!window.remaining&&window.remaining.endsWith(u.text);
            if(call===6)window.interruptMidPhrase=()=>{
              const words=u.text.split(' '),index=Math.min(words.length-1,9);
              const skip=words.slice(0,index).join(' ').length+1;
              u.onboundary({name:'word',charIndex:skip});
              return words.slice(index).join(' ');
            };
            if(call<=3||call===5)setTimeout(()=>u.onend?.(),150);
          }
        }
      }});
    });
    const p=await ctx.newPage();
    p.setDefaultTimeout(12000);p.on('pageerror',e=>errors.push(e.message));
    const click=selector=>p.locator(selector).click();
    async function saved(ready){
      const until=Date.now()+8000;
      do{
        const active=await p.evaluate(async()=>JSON.parse(await nativeCall('load')).active);
        if(active&&ready(active))return active;
        await new Promise(resolve=>setTimeout(resolve,50));
      }while(Date.now()<until);
      throw Error('Listening checkpoint not committed');
    }
    await p.goto(scope);
    await p.waitForFunction(()=>document.documentElement.dataset.oirpCache==='ready'&&navigator.serviceWorker.controller);
    await ctx.setOffline(true);
    await click('[data-start="listening"]');
    await click('#soundcheck');
    await click('#begin:enabled');
    await click('#play-once');
    const action=p.locator('#enable-audio');
    await action.waitFor();
    const before=await saved(a=>a.interruptions?.length===1);
    assert.equal(before.mode,'strict');assert.equal(before.speechProgress,undefined);
    assert.deepEqual(before.interruptions,['Playback stalled in Part 1. The clock continued.']);
    assert.equal(await p.evaluate(()=>window.voiceCalls),2);
    assert.equal(await p.locator('#pause,#submit,#replay').count(),0);
    assert(await action.evaluate(b=>{
      const r=b.getBoundingClientRect();
      return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&
        b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
    }));
    await action.press('Enter');
    const after=await saved(a=>a.speechProgress?.completed>0);
    assert.equal(after.deadline,before.deadline);assert.equal(after.sectionStartedAt,before.sectionStartedAt);
    assert.equal(after.speechProgress.completed,1);assert.deepEqual(after.interruptions,before.interruptions);
    assert.equal(await action.count(),0);assert.deepEqual(errors,[]);
    console.log('PASS Offline Listening rejects an empty queued voice and recovers at the unchanged deadline');
    await p.waitForFunction(()=>!!window.loseVoice);
    await p.evaluate(()=>window.loseVoice());
    const retry=p.locator('#retry-audio');
    await retry.waitFor();
    const lost=await saved(a=>a.brokenPart===0);
    assert.equal(lost.speechProgress.completed,1);
    assert.equal(await p.evaluate(()=>window.voiceCalls),4);
    await retry.press('Enter');
    const restored=await saved(a=>a.speechProgress?.completed===2);
    assert.equal(restored.deadline,before.deadline);assert.equal(restored.sectionStartedAt,before.sectionStartedAt);
    assert.equal(restored.brokenPart,undefined);assert.deepEqual(restored.interruptions,lost.interruptions);
    assert.equal(await p.evaluate(()=>window.forwardOnly),true);
    assert.equal(await retry.count(),0);assert.deepEqual(errors,[]);
    console.log('PASS Offline local voice replacement keeps the cue and strict deadline');
    await p.waitForFunction(()=>!!window.interruptMidPhrase);
    const remaining=await p.evaluate(()=>window.interruptMidPhrase());
    await p.reload();
    await p.waitForFunction(()=>!!window.rejoined);
    const resumed=await p.evaluate(()=>window.rejoined);
    assert(remaining&&resumed&&remaining.endsWith(resumed),'repeated earlier words after reload');
    const current=await saved(a=>a.speechProgress?.completed===2);
    assert.equal(current.deadline,before.deadline);assert.equal(current.sectionStartedAt,before.sectionStartedAt);
    assert.deepEqual(errors,[]);
    console.log('PASS Offline same-tab reload honours the last observed word');
  }finally{await ctx.close()}
};
