// Exercise actual hit targets after reflow. A nonzero rectangle alone does
// not tell us whether a clipped number or an answer can receive a click.
'use strict';
const assert=require('node:assert/strict');

module.exports=async function reflow(browser,scope){
  for(const [skill,strict] of [['reading',true],['listening',false],['reading',false]]){
    const ctx=await browser.newContext({viewport:{width:1024,height:768},permissions:[],reducedMotion:'reduce'});
    const reading=skill==='reading',n=reading?7:8;
    if(!reading)await ctx.addInitScript(()=>{
      const voice={name:'Test',lang:'en-GB',voiceURI:'local',localService:true};
      let sample=true;
      Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class{constructor(text){this.text=text}}});
      Object.defineProperty(window,'speechSynthesis',{value:{
        getVoices:()=>[voice],cancel(){},speak(u){
          u.onstart?.();
          if(sample){sample=false;setTimeout(()=>u.onend?.(),240)}
        }
      }});
    });
    const p=await ctx.newPage(),errors=[];
    p.setDefaultTimeout(7000);
    p.on('pageerror',e=>errors.push(e.message));
    const click=s=>p.locator(s).click();
    const state=()=>p.evaluate(async()=>JSON.parse(await nativeCall('load')).active);
    const settle=()=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
    const resize=async(width,height)=>{await p.setViewportSize({width,height});await settle()};
    const visible=async selector=>assert.ok(await p.locator(selector).evaluate(e=>{
      const r=e.getBoundingClientRect(),pane=e.closest('.navcells,#right');
      const v=pane?pane.getBoundingClientRect():{left:0,top:0,right:innerWidth,bottom:innerHeight};
      return r.width>0&&r.height>0&&r.left>=v.left-0.5&&r.right<=v.right+0.5&&
        r.top>=v.top-0.5&&r.bottom<=v.bottom+0.5&&e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),skill+' '+selector+' at '+p.viewportSize().width);
    try{
      await p.goto(scope);await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
      await ctx.setOffline(true);await p.reload();
      await click(strict?'[data-mode=strict]':'[data-mode=practice]');
      await click('[data-start='+skill+']');
      if(!reading)await click('#soundcheck');
      await click('#begin:enabled');
      if(reading&&!strict){
        await click('[data-part="2"]');await click('[data-nav="40"]');await click('#pause');
        await p.locator('#resume').waitFor();await resize(320,640);await click('#resume');
        await visible('[data-nav="40"].here');
        assert.deepEqual(errors,[]);
        continue;
      }
      await click('[data-nav="'+n+'"]');
      const field='[data-q="'+n+'"] input';
      await p.locator(field).fill('pencil');await settle();
      const first=await state();
      for(const [w,h] of [[768,1024],[390,844],[844,390],[500,720],[501,720],[320,640]]){
        await resize(w,h);
        for(const s of ['.navcells .here',field,'#notes','#check','#next'])await visible(s);
        assert.ok(await p.locator(field).evaluate(e=>e===document.activeElement));
        if(!reading)for(const s of ['#submit','#replay','#volume'])await visible(s);
      }
      if(reading){
        assert.equal(await p.locator('#submit,#pause,#replay').count(),0);
        // Deliberately read elsewhere with the text field still focused.
        const pane=p.locator('#right');
        await pane.evaluate(e=>{e.scrollTop=0});await settle();await resize(375,812);
        assert.equal(await pane.evaluate(e=>e.scrollTop),0);
        await resize(1024,768);await click('[data-part="2"]');await click('[data-nav="35"]');
        await resize(320,640);await visible('.here.range');
        await resize(1024,768);await p.locator('[data-nav="39"]').focus();await p.keyboard.press('Tab');
        await resize(320,640);await visible('[data-nav="40"]:focus');
        assert.equal(await p.locator('.navcells .here').getAttribute('data-nav'),'35');
        const strip=p.locator('.navcells');
        await strip.evaluate(e=>{e.scrollLeft=0});await settle();await resize(320,700);
        assert.equal(await strip.evaluate(e=>e.scrollLeft),0);
      }
      const end=await state();
      assert.equal(end.deadline,first.deadline);
      assert.equal(end.answers[n],'pencil');
      assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  }
  console.log('PASS offline Reading and Listening rotation, focus, grouped questions and deliberate scrolling');
};
