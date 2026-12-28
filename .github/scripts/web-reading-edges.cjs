// Reading boundary controls on the packaged, offline client. No submitted paper.
'use strict';
const assert=require('node:assert/strict');

module.exports=async function readingEdges(browser,scope){
  for(const [width,height] of [[1280,800],[810,501]]){
    const ctx=await browser.newContext({viewport:{width,height},permissions:[],reducedMotion:'reduce'});
    const p=await ctx.newPage(), errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(6000);
    const el=s=>p.locator(s), click=s=>el(s).click();
    const current=()=>p.evaluate(async()=>JSON.parse(await nativeCall('load')).active);
    const focus=()=>p.evaluate(()=>document.activeElement.id);
    const number=()=>el('.navcells .here').innerText();
    const offsets=()=>p.evaluate(()=>['#left','#right'].map(s=>document.querySelector(s).scrollTop));
    const bg=s=>el(s).evaluate(e=>getComputedStyle(e).backgroundColor);
    try{
      await p.goto(scope);await click('[data-start=reading]');await click('#begin');
      await el('.passage').waitFor();
      const initial=await current();
      assert.equal(initial.mode,'strict');
      await ctx.setOffline(true);
      if(width===1280)await tabClearance(p,width,height);
      await overlayNotes(p,width,height);
      for(const n of [13,26]){
        const part=n/13;
        await click('[data-part="'+part+'"]');
        await p.evaluate(()=>{document.querySelector('#left').scrollTop=201;document.querySelector('#right').scrollTop=415});
        assert.deepEqual(await offsets(),[201,415]);
        await click('[data-part="'+(part-1)+'"]');
        await click('[data-nav="'+n+'"]');
        await el('#next').press('Enter');
        assert.equal(await number(),String(n+1));
        assert.equal(await focus(),'next');
        const edge=await offsets();
        assert.equal(edge[0],0);
        if(width===1280)assert.equal(edge[1],0);
        const visible=await el('[data-q="'+(n+1)+'"] input,[data-q="'+(n+1)+'"] select').first().evaluate(e=>{
          const box=e.getBoundingClientRect(),pane=document.querySelector('#right').getBoundingClientRect();
          return box.top>=pane.top&&box.bottom<=pane.bottom&&box.width>0;
        });
        assert(visible,'first answer is visible after crossing at '+width+' px to '+(n+1));
        await click('#prev');
        assert.equal(await number(),String(n));
        assert.equal(await focus(),'prev');
        assert.equal((await offsets())[0],0);
        await click('[data-part="'+part+'"]');
        assert.deepEqual(await offsets(),[201,edge[1]]);
      }
      await click('[data-nav="40"]');
      const field=el('[data-q="40"] input[value="YES"]');
      await field.check();
      await click('#flag');
      await field.focus();await p.keyboard.press('Tab');
      assert.equal(await focus(),'prev');
      await p.keyboard.press('Tab');
      assert.equal(await focus(),'next');
      assert.equal(await bg('#prev'),'rgb(76, 76, 76)');
      assert.equal(await bg('#next'),'rgb(0, 0, 0)');
      await p.keyboard.press('Enter');
      await el('#review-page').waitFor();
      assert.equal(await focus(),'review-back');
      assert.equal(await bg('#next'),'rgb(221, 221, 221)');
      assert.equal(await el('#next').isDisabled(),true);
      assert.equal(await el('[data-jump="40"].answered.flagged').count(),1);
      assert.equal(await el('#submit,#pause,#replay').count(),0);
      await click('#prev');
      assert.equal(await number(),'40');
      assert.equal(await focus(),'prev');
      assert.equal(await field.isChecked(),true);
      await click('#check');
      assert.equal(await focus(),'check');
      assert.equal(await bg('#check'),'rgb(38, 38, 38)');
      await p.mouse.move(3,3);
      assert.equal(await bg('#check'),'rgb(51, 51, 51)');
      await p.keyboard.press('Escape');
      assert.equal(await el('#review-page').count(),0);
      const resumed=await current();
      assert.equal(resumed.deadline,initial.deadline);
      assert.equal(resumed.answers[40],'YES');
      assert.deepEqual(resumed.flags,[40]);
      assert.equal(resumed.results.length,0);
      if(width===1280){
        await readingTargets(p);
        const after=await current();
        assert.equal(after.deadline,initial.deadline);
        assert.deepEqual(after.answers,resumed.answers);
        assert.deepEqual(after.flags,resumed.flags);
      }
      assert.deepEqual(errors,[]);
    }finally{await ctx.close()}
  }
  console.log('PASS offline Reading notes, overlay focus, passage boundaries, final keyboard review, previous, bookmarks and unchanged strict clock');
};

// Native Tab traversal can leave the end of an inline answer behind
// the floating Previous button, even when the whole field is inside its pane.
async function tabClearance(p,width,height){
  await p.setViewportSize({width:1280,height:940});
  const target=p.locator('[data-q="10"] input');
  for(const [from,key] of [[9,'Tab'],[11,'Shift+Tab']]){
    await p.locator('[data-q="'+from+'"] input').focus();
    const before=await target.evaluate(field=>{
      const right=document.querySelector('#right'),left=document.querySelector('#left');
      const arrows=document.querySelector('.arrows').getBoundingClientRect();
      const b=field.getBoundingClientRect();
      left.scrollTop=89;
      right.scrollTop+=b.top-arrows.top-6;
      return [left.scrollTop,arrows.x,arrows.y];
    });
    await p.keyboard.press(key);
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    const view=await target.evaluate(field=>{
      const a=document.querySelector('.arrows').getBoundingClientRect(),b=field.getBoundingClientRect();
      const pane=document.querySelector('#right').getBoundingClientRect();
      return {fixed:[document.querySelector('#left').scrollTop,a.x,a.y],
        focused:field===document.activeElement,
        clear:b.top>=pane.top&&b.bottom<=pane.bottom&&(b.right<=a.left||b.bottom<=a.top||b.top>=a.bottom)};
    });
    assert.deepEqual(view.fixed,before,'Tab must not move the passage or arrows');
    assert.ok(view.focused&&view.clear,key+' must uncover the whole focused answer');
  }
  await p.evaluate(()=>{for(const id of ['left','right'])document.getElementById(id).scrollTop=0});
  await p.setViewportSize({width,height});
}

async function overlayNotes(p,width,height) {
  const click=s=>p.locator(s).click();
  const shown=()=>p.locator('#side').isVisible();
  const visibleFocus=()=>p.evaluate(()=>{
    const f=document.activeElement,b=f.getBoundingClientRect();
    return b.width>0&&b.height>0&&f.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2));
  });
  await click('#notes');
  if(width>850){
    assert.ok(await shown());
    await click('[data-nav="1"]');
    assert.ok(await shown(),'wide notes stay beside the exam');
    await click('#notes');return;
  }
  assert.ok(await visibleFocus(),'opening notes must not leave focus behind the panel');
  await p.keyboard.press('Tab');
  assert.ok(await p.locator('[data-note-scratch]').evaluate(n=>n===document.activeElement));
  await p.keyboard.type('Test');await p.keyboard.press('Space');
  assert.equal(await p.locator('#flag').getAttribute('aria-pressed'),'false');
  await p.keyboard.press('Escape');
  assert.ok(!await shown());assert.ok(await p.locator('#notes').evaluate(n=>n===document.activeElement));
  await click('#divider');
  for(let i=0;i<8;i++)await p.keyboard.press('ArrowRight');
  await click('#notes');
  assert.equal(await p.locator('[data-note-scratch]').inputValue(),'Test ');
  await click('[data-nav="1"]');
  assert.ok(!await shown(),'the overlay must uncover the focused answer');
  assert.ok(await visibleFocus());
  assert.equal(await p.locator('#right input:checked').count(),0);
  await p.setViewportSize({width:851,height});
  await click('#notes');await click('[data-nav="1"]');assert.ok(await shown());
  await p.setViewportSize({width:850,height});
  await p.locator('#side').waitFor({state:'hidden'});
  assert.ok(await visibleFocus());
  await p.setViewportSize({width,height});
  await click('#divider');
  for(let i=0;i<8;i++)await p.keyboard.press('ArrowLeft');
}

// Keep the grip aligned to the public short-window layout without extending
// the scrollable controls under the footer. The reference and fonts vary by OS.
async function readingTargets(p){
  const click=s=>p.locator(s).click();
  await p.setViewportSize({width:1220,height:576});
  await click('[data-part="0"]');
  const boxes=await p.evaluate(()=>['.instruction','#divider span','#right','#next','.examfoot'].map(s=>{
    const {x,y,width,height}=document.querySelector(s).getBoundingClientRect();
    return {x,y,width,height};
  }));
  const [notice,grip,pane,next,footer]=boxes;
  assert.equal(notice.x,16);assert.equal(notice.y,72);
  assert.ok(Math.abs(notice.height-72)<=4,'two-line Reading instructions');
  assert.ok(Math.abs(grip.y-352)<=3,'short-window divider grip');
  assert.ok(next.y>=footer.y&&pane.y+pane.height<=footer.y+1,'keep the short answer pane clear');
  await p.setViewportSize({width:1427,height:904});
  await click('[data-part="1"]');await click('[data-nav="18"]');
  const lastColumn=await p.evaluate(()=>{
    const r=s=>document.querySelector(s).getBoundingClientRect();
    return [r('.q-match-frame').right,r('.arrows').left];
  });
  assert.ok(lastColumn[0]<lastColumn[1],'rightmost radio buttons must stay clear of arrows');
  await click('[data-part="2"]');await click('[data-nav="34"]');
  assert.equal(await p.evaluate(()=>{
    document.querySelector('[data-nav="35"]').click();
    return document.activeElement.dataset.nav;
  }),'35','a range must not leave focus on the previous field');
}
