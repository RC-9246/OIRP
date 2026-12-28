'use strict';
const assert=require('node:assert/strict');

module.exports=async function tokens(browser,scope){
  const context=await browser.newContext({viewport:{width:1280,height:800},reducedMotion:'reduce',permissions:[]});
  const page=await context.newPage(),errors=[];
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  try {
    const el=s=>page.locator(s),click=s=>el(s).click();
    const active=()=>page.evaluate(async()=>JSON.parse(await nativeCall('load')).active);
    const field=n=>el('[data-q="'+n+'"] select');
    const box=n=>el('[data-q="'+n+'"] .q-drop');
    const grip=n=>el('[data-q="'+n+'"] .q-grip');
    const key=k=>page.keyboard.press(k);
    await page.goto(scope);await click('[data-start=reading]');await click('#begin');
    await el('#right').waitFor();
    const deadline=(await active()).deadline;
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await context.setOffline(true);
    for(const [part,n] of [[1,24],[2,31]]){
      await click('[data-part="'+part+'"]');await click('[data-nav="'+n+'"]');
      const group=el('.q-tokens:has([data-q="'+n+'"])');
      const source=i=>group.locator('.q-chip').nth(i);
      const check=async wanted=>{
        const data=await active();
        assert.equal(data.deadline,deadline);
        assert.deepEqual(await Promise.all(wanted.map((_,i)=>field(n+i).inputValue())),wanted);
        assert.deepEqual(wanted.map((_,i)=>data.answers[n+i]||''),wanted);
        assert.equal(await el('.q-over,.q-dragging').count(),0);
      };
      await key('ArrowRight');await check(['','','']);
      await source(0).dragTo(box(n));await check(['A','','']);
      assert.equal(await source(0).isVisible(),false);
      await source(1).dragTo(box(n+1));await check(['A','B','']);
      await grip(n).dragTo(box(n+1));await check(['','A','']);
      assert(await source(1).isVisible());
      await grip(n+1).dragTo(source(1));await check(['','','']);
      await source(0).focus();await key('ArrowRight');await check(['A','','']);
      await source(1).focus();await key('ArrowDown');await check(['A','B','']);
      await grip(n).focus();await key('ArrowRight');await check(['','B','A']);
      assert(await grip(n+2).evaluate(node=>node===document.activeElement));
      await key('Backspace');await check(['','B','']);
      await field(n+1).focus();await key('Tab');
      assert(await grip(n+1).evaluate(node=>node===document.activeElement));
      await key('Delete');await check(['','','']);
      if (n===24) {
        await source(2).locator('[data-w]').first().click({button:'right'});
        await click('[data-annotation=note]');
        await el('[data-note-editor]').fill('Original note');
        await click('#notes');
      }
      await field(n).selectOption('C');await check(['C','','']);
      if(n===24)assert(await grip(n).locator('.an-note').isVisible());
      await click('#check');await click('[data-jump="'+n+'"]');await check(['C','','']);
      await page.reload();await field(n).waitFor();await check(['C','','']);
      assert.equal(await source(2).isVisible(),false);
      if(n===24){
        await click('#notes');await click('[data-jump-note]');
        assert(await grip(n).locator('.an-note').isVisible());
        await click('#notes');
        await grip(n).focus();await key('Delete');
        assert(await source(2).locator('.an-note').isVisible());
        await field(n).selectOption('C');
      }
    }
    await click('[data-part="1"]');assert.equal(await field(24).inputValue(),'C');
    assert.deepEqual(errors,[]);
  } finally {await context.close()}
  console.log('PASS offline word banks, pointer replacement, keyboard placement, review, reload and unchanged deadline');
};
