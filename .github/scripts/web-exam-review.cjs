// Verify the review screen without contacting a provider or changing a deadline.
'use strict';
const assert=require('node:assert/strict');

module.exports=async function reviewEntry(browser,scope){
  for(const skill of ['reading','writing']){
    const ctx=await browser.newContext({viewport:{width:1280,height:800}});
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(err.message));
    p.setDefaultTimeout(8000);
    const el=s=>p.locator(s),click=s=>el(s).click();
    const current=()=>p.evaluate(async()=>JSON.parse(await nativeCall('load')).active);
    const setting=async(name,value)=>{
      await click('#options');await click('#'+name);
      await click('[data-choice="'+value+'"]');await click('#dialog [data-close]');
    };
    try{
      await p.goto(scope);await click('[data-start='+skill+']');await click('#begin');
      const reading=skill==='reading',n=reading?7:1,word=reading?'pencil':'An original test response.';
      const input=el(reading?'[data-q="7"] input':'#essay');
      if(reading)await click('[data-nav="7"]');
      await input.fill(word);await click('#flag');
      const previous=await current();
      await click('#check');
      assert.equal(await el('#review-page').count(),1,'Review is a separate screen');
      assert.equal(await el('#dialog[open],#pause,#replay,#submit').count(),0);
      assert.equal(await el('#sections .expanded').count(),0);
      assert(await el('#time').isVisible());
      assert.equal(await el('#check').getAttribute('aria-pressed'),'true');
      assert.equal(await el('[data-jump]').count(),reading?40:2);
      const item=el('[data-jump="'+n+'"]');
      assert.match(await item.getAttribute('aria-label'),new RegExp(n+', answered, flagged'));
      assert.match(await el('[data-jump="2"]').getAttribute('aria-label'),/unanswered/);
      const right=await el('#review-back').boundingBox();
      assert(Math.abs(right.x+right.width-1044)<=1 && Math.abs(right.y-79)<=1);
      await click('#prev');
      assert.equal(await el('#section-name').innerText(),reading?'Part 3':'Part 2');
      if(!reading){
        await click('#next');
        assert.equal(await el('#review-page').count(),1);
      }else await click('#check');
      await click('[data-part="0"]');
      assert.equal(await el('#review-page').count(),0);
      assert.equal(await input.inputValue(),word);
      await setting('contrast','yellow');await setting('fontsize','2');
      await click('#options');await click('#submission');
      for(const [width,height] of [[1280,800],[810,501],[446,265]]){
        await p.setViewportSize({width,height});
        await item.scrollIntoViewIfNeeded();
        const view=await item.evaluate(b=>{
          const page=document.querySelector('#review-page'),style=getComputedStyle(b);
          return [style.color,style.fontSize,style.borderColor,page.scrollWidth<=page.clientWidth+1,
            document.documentElement.scrollWidth<=innerWidth,!!document.querySelector('dialog[open]')];
        });
        assert.deepEqual(view,['rgb(255, 235, 39)','22px','rgb(255, 235, 39)',true,true,false]);
      }
      await item.press('Enter');
      assert.equal(await el('#review-page').count(),0);
      assert.equal(await input.inputValue(),word);
      await click('#check');await p.keyboard.press('Escape');
      assert.equal(await el('#review-page').count(),0);
      const after=await current();
      assert.equal(after.deadline,previous.deadline);
      assert.deepEqual(after.answers,previous.answers);
      assert.deepEqual(after.flags,[n]);
      assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  }
  console.log('PASS review page keeps the deadline, task tabs, flags, contrast, text size and keyboard access');
};
