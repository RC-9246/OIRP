// Real Web Audio graph using a locally generated stream. No physical input.
'use strict';
const assert=require('node:assert/strict');
module.exports=async function checkSpeaking(browser,scope) {
  const page=await browser.newPage({viewport:{width:1280,height:800},permissions:[],serviceWorkers:'block'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',route=>{
    if(route.request().url().startsWith(scope))return route.continue();
    errors.push('Unexpected request');
    return route.abort();
  });
  try {
    await page.addInitScript(()=>{
      Object.defineProperty(navigator.mediaDevices,'getUserMedia',{value:async()=>{
        const context=window.testSource=new AudioContext({sampleRate:48000});
        await context.resume();
        const output=context.createMediaStreamDestination();
        const gain=context.createGain();gain.gain.value=.075;gain.connect(output);
        const osc=context.createOscillator();osc.frequency.value=277;osc.connect(gain);osc.start();
        window.testTrack=output.stream.getAudioTracks()[0];
        return output.stream;
      }});
      const play=HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play=function(){this.muted=true;return play.apply(this,arguments)};
    });
    await page.goto(scope);
    await page.locator('[data-start=speaking]').click();
    await page.evaluate(()=>{
      const host=window.nativeCall,interval=window.setInterval;
      const stats=window.testStats={starts:0,stops:0,suppressed:0};
      window.setInterval=function(fn,ms,...args){
        if(ms===125){stats.suppressed++;return 0;}
        return interval(fn,ms,...args);
      };
      window.nativeCall=async(op,data)=>{
        if(!['record','level','stopRecord','save','load'].includes(op))throw Error('Unexpected operation '+op);
        const res=await host(op,data);
        // Let the audio processor finish before the UI thinks the check ends.
        if(op==='record'){
          stats.starts++;stats.check=data.check;
          await new Promise(done=>setTimeout(done,450));
        }
        if(op==='stopRecord'){stats.stops++;stats.bytes=atob(res).length;}
        return res;
      };
    });
    await page.locator('#begin').click();
    await page.waitForSelector('[data-stage=check]');
    await page.waitForSelector('[data-stage=review]',{timeout:15500});
    const stats=await page.evaluate(async()=>{
      await testSource.close();return {...testStats,track:testTrack.readyState};
    });
    assert.deepEqual(stats,{starts:1,stops:1,suppressed:1,check:true,bytes:256044,track:'ended'});
    await page.locator('[data-sp=listen]').click();
    await page.waitForSelector('[data-sp=start]:enabled');
    await page.locator('[data-sp=exit]').click();
    await page.waitForSelector('[data-start=speaking]');
    assert.deepEqual(errors,[]);
    console.log('PASS Speaking preflight with a delayed acknowledgement, suspended UI interval and eight-second PCM limit');
  } finally {
    await page.close();
  }
};
