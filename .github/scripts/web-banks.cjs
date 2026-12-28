// The compact answer pane must show both the current question and its choices.
'use strict';
const assert=require('node:assert/strict');
module.exports=async function bankNavigation(browser,scope){
  for(const gt of [false,true]){
    const ctx=await browser.newContext({viewport:{width:810,height:501},reducedMotion:'reduce'});
    const page=await ctx.newPage(), errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(8000);
    const click=selector=>page.locator(selector).click();
    try{
      await page.goto(scope);
      if(gt){await click('#papers');await click('[data-paper="2"]')}
      await click('[data-start=reading]');await click('#begin');
      await page.locator('#right').waitFor();
      for(const [part,n] of gt?[[0,1],[2,28]]:[[1,14],[1,18],[1,24],[2,31]]){
        await click('[data-part="'+part+'"]');await click('[data-nav="'+n+'"]');
        const view=await page.evaluate(n=>{
          const pane=document.querySelector('#right');
          const q=pane.querySelector('[data-q="'+n+'"] select');
          const chips=[...q.closest('section').querySelectorAll('.q-chip')];
          const r=pane.getBoundingClientRect(),a=document.querySelector('.arrows').getBoundingClientRect();
          const visible=e=>{
            const b=e.getBoundingClientRect();
            return b.top>=r.top&&b.bottom<=Math.min(r.bottom,a.top)&&
              e.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2));
          };
          return {inside:visible(q),focus:document.activeElement===q,
            overflow:document.querySelector('.navcells').scrollWidth-document.querySelector('.navcells').clientWidth,
            count:chips.length,inView:chips.filter(visible).length,left:document.querySelector('#left').scrollTop};
        },n);
        assert(view.focus&&view.inside,'current control '+n);
        assert.equal(view.left,0);
        assert(view.overflow<=1,'compact footer cuts off a digit');
        assert(view.inView>0,'question '+n+' hides the entire list');
        if(n===18||n===1)assert.equal(view.inView,view.count,'the list and question fit together');
      }
      assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  }
  console.log('PASS compact Academic and GT jumps keep the current field and its options in view');
};
