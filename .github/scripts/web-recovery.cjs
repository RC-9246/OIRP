// Additional release checks for a built Web kit, with isolated browser profiles.
// Called by the browser workflow against its two loopback-only HTTP servers.
'use strict';
const assert = require('node:assert/strict');
module.exports = async function checkRecovery(browser,scope,corsOrigin,preflight) {
  const writing = '[data-start="writing"]';
  const press = (page,selector) => page.locator(selector).press('Enter');
  const first = 'The first response has been saved.';
  const second = 'Public parks bring neighbours together.';
  const endpoint = corsOrigin+'/v1/chat/completions';
  const count = preflight.length, errors = [];
  async function profile() {
    const ctx = await browser.newContext({viewport:{width:1280,height:800}});
    ctx.setDefaultTimeout(10000);
    ctx.on('request',request=>{
      const url = new URL(request.url());
      if (url.protocol.startsWith('http') && url.origin !== new URL(scope).origin)
        errors.push('Unexpected non-site request');
    });
    ctx.on('page',p=>{
      p.on('dialog',d=>d.accept());
      p.on('pageerror',e=>errors.push(e.message));
    });
    return ctx;
  }
  async function open(ctx) {
    const page = await ctx.newPage();
    await page.goto(scope);
    await page.locator(writing+',#retry,#essay').first().waitFor();
    return page;
  }
  async function storage(page) {
    return page.evaluate(async()=>JSON.parse(await nativeCall('load')).active);
  }
  async function write(page) {
    await press(page,writing);
    await press(page,'#begin');
    await page.locator('#essay').fill(first);
    await press(page,'#next');
    await page.locator('#essay').fill(second);
    await page.waitForFunction(async answers=>{
      const data = JSON.parse(await nativeCall('load')).active;
      return data?.answers[1]===answers[0] && data.answers[2]===answers[1];
    },[first,second],{polling:50});
    return (await storage(page)).deadline;
  }
  async function verify(page,deadline) {
    await page.locator('#essay').waitFor();
    const record = await storage(page);
    assert.equal(record.deadline,deadline);
    assert.equal(record.answers[1],first);
    assert.equal(record.answers[2],second);
    assert.equal(record.mode,'strict');
  }
  const context = await profile();
  try {
    const tabs = await Promise.all([open(context),open(context)]);
    const owners = await Promise.all(tabs.map(t=>t.locator(writing).count()));
    assert.equal(owners[0]+owners[1],1,'Two simultaneous tabs must have one writer');
    const owner = tabs[owners.indexOf(1)], other = tabs[owners.indexOf(0)];
    await owner.waitForFunction(()=>document.documentElement.dataset.oirpCache==='ready' &&
      navigator.serviceWorker.controller,undefined,{polling:100});
    assert.match(await other.locator('#app').textContent(),/another tab/i);
    const deadline = await write(owner);
    await other.reload();
    await other.locator('#retry').waitFor();
    assert.equal(await other.locator('#essay').count(),0);
    await verify(owner,deadline);
    await context.setOffline(true);
    await owner.close({runBeforeUnload:false});
    await press(other,'#retry');
    await verify(other,deadline);
    await other.reload();
    await verify(other,deadline);
    await other.close();
    const restored = await open(context);
    await verify(restored,deadline);
    console.log('PASS simultaneous tabs, exclusive writing, offline retry, reload and full tab reopen');
  } finally { await context.close(); }

  const fresh = await profile();
  try {
    const page = await open(fresh);
    assert.equal(await page.locator('#essay').count(),0);
    await press(page,'#ai');
    await page.locator('[data-rv-enable]').press('Space');
    await page.locator('[data-rv-profile="primary"] [name="endpoint"]').fill(endpoint);
    await page.locator('[data-rv-profile="primary"] [name="model"]').fill('sample');
    await press(page,'[data-rv-save]');
    await page.locator('dialog').waitFor({state:'hidden'});
    await press(page,'[data-mode="practice"]');
    await write(page);
    await press(page,'#submit');
    await press(page,'#affirm');
    // The global settings button must reflect changes in the current result.
    const grade = page.locator('[data-rv-grade]');
    await grade.waitFor();
    assert.equal((await grade.innerText()).trim(),'Request review');
    assert.equal(await page.locator('[data-rv-manual]:enabled').count(),1);
    for (const label of ['Set up API','Request review']) {
      await press(page,'#ai');
      await page.locator('[data-rv-enable]').press('Space');
      await press(page,'[data-rv-save]');
      await page.locator('dialog').waitFor({state:'hidden'});
      assert.equal((await grade.innerText()).trim(),label);
      assert.equal(await page.locator('[data-rv-manual]:enabled').count(),1);
      assert.equal(await page.locator('[data-rv-send]').count(),0);
    }
    await press(page,'[data-rv-grade]');
    const send = page.locator('[data-rv-send]');
    await send.waitFor();
    assert.ok(await send.isEnabled());
    await page.locator('[data-rv-recipient="0"]').press('Space');
    assert.ok(await send.isDisabled());
    await press(page,'dialog .actions [data-close]');
    await page.locator('dialog').waitFor({state:'hidden'});
    await press(page,'[data-rv-grade]');
    await send.waitFor();
    await page.keyboard.press('Escape');
    await page.locator('dialog').waitFor({state:'hidden'});
    await page.reload();
    await page.locator(writing).waitFor();
  } finally { await fresh.close(); }
  assert.equal(preflight.length,count);
  assert.deepEqual(errors,[]);
  console.log('PASS separate profile, AI settings, unchecking, Cancel and Escape without sending');
};
