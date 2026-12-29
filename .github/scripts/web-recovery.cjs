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
    await press(page,'#history');
    for (const width of [320,390]) {
      await page.setViewportSize({width,height:690});
      for (const lang of ['en','zh']) {
        if(!await page.evaluate(lang=>document.documentElement.lang.startsWith(lang),lang))
          await press(page,'#lang');
        const row=page.locator('.historyrow').first();
        const fits=await row.evaluate(el=>{
          const box=node=>node.getBoundingClientRect();
          const mark=el.querySelector('.historymarks span');
          // Keep the skill name and its score together on one line.
          return box(mark).height<=box(mark.querySelector('b')).height*1.5 &&
            box(el.querySelector('[data-delete]')).right<=box(el).right+1 &&
            document.documentElement.scrollWidth<=innerWidth;
        });
        assert.ok(fits,'History mark or delete button does not fit at '+width+'px in '+lang);
      }
    }
    console.log('PASS compact history rows keep marks and delete actions in view in English and Chinese');
  } finally { await fresh.close(); }
  const practice=await profile();
  try {
    const page=await open(practice);
    await press(page,'[data-mode="practice"]');
    const deadline=await write(page);
    await page.waitForFunction(()=>navigator.serviceWorker.controller&&document.documentElement.dataset.oirpCache==='ready');
    await press(page,'#flag');
    // Simulate a single failed disk commit on a real session transaction.
    // The host must acknowledge a retry before the page can be reloaded.
    await page.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,key){
        const request=put.apply(this,arguments);
        if(key==='session'&&JSON.parse(value).active?.pausedAt){
          IDBObjectStore.prototype.put=put;
          this.transaction.abort();
        }
        return request;
      };
    });
    await press(page,'#pause');
    await page.locator('#pause-save[data-state=failed]').waitFor();
    assert.equal((await storage(page)).pausedAt,null);
    assert.equal(await page.evaluate(()=>document.activeElement.id),'retry-pause');
    assert.equal(await page.locator('#toast').isVisible(),false);
    await page.keyboard.press('Enter');
    await page.locator('#pause-save[data-state=saved]').waitFor();
    const paused=await storage(page);
    assert.equal(paused.deadline,deadline);
    assert.ok(paused.pausedAt&&paused.flags.includes(2));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'resume');
    await practice.setOffline(true);
    await page.reload();
    await page.locator('#pause-save[data-state=saved]').waitFor();
    const reopened=await storage(page);
    assert.equal(reopened.pausedAt,paused.pausedAt);
    assert.equal(reopened.deadline,deadline);
    assert.deepEqual(reopened.answers,{1:first,2:second});
    assert.deepEqual(reopened.flags,[2]);
    await press(page,'#resume');
    assert.equal((await storage(page)).pausedAt,null);
    assert.equal(await page.locator('#essay').inputValue(),second);
    console.log('PASS failed IndexedDB pause, keyboard retry, offline reopen and resume with both essays and flag');
  } finally { await practice.close(); }
  const removal=await profile();
  try {
    const page=await open(removal);
    const deadline=await write(page);
    await press(page,'#flag');
    await page.waitForFunction(()=>navigator.serviceWorker.controller&&document.documentElement.dataset.oirpCache==='ready');
    await removal.setOffline(true);
    async function abortRemoval(){
      await page.evaluate(()=>{
        const put=IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put=function(value,key){
          const request=put.apply(this,arguments);
          if(key==='session'&&JSON.parse(value).active===null){
            IDBObjectStore.prototype.put=put;
            this.transaction.abort();
          }
          return request;
        };
      });
      await press(page,'#options');await press(page,'#leave');await press(page,'#affirm');
      await page.locator('#retry-discard:enabled,[data-start=reading]').first().waitFor();
      assert.equal(await page.locator('[data-start]').count(),0,'failed removal exposed a new test');
      assert.equal(await page.evaluate(()=>document.activeElement.id),'retry-discard');
      assert.deepEqual((await storage(page)).flags,[2]);
    }
    await abortRemoval();
    await press(page,'#reopen-saved');
    await verify(page,deadline);
    await page.setViewportSize({width:390,height:740});
    await abortRemoval();
    assert.equal(await page.locator('#toast').isVisible(),false);
    await page.keyboard.press('Enter');
    await page.locator(writing).waitFor();
    assert.equal(await storage(page),null);
    assert.equal(await page.locator('#toast').isVisible(),false);
    console.log('PASS offline discard, two aborted writes, original deadline, both essays, flag and keyboard retry');
  } finally { await removal.close(); }
  const submitted=await profile();
  try {
    const page=await open(submitted);
    const deadline=await write(page);
    await page.waitForFunction(()=>navigator.serviceWorker.controller&&document.documentElement.dataset.oirpCache==='ready');
    await submitted.setOffline(true);
    // Fail both the last editor checkpoint and the final transaction in a
    // disposable origin. The previous draft must not be reported as current.
    const final=second+' This final line must survive.';
    const read=()=>page.evaluate(async()=>JSON.parse(await nativeCall('load')));
    await page.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,key){
        const request=put.apply(this,arguments);
        if(key==='session')this.transaction.abort();
        return request;
      };
      window.restoreResultWrites=()=>{IDBObjectStore.prototype.put=put};
    });
    await page.locator('#essay').fill(final);
    await page.locator('#toast[data-source=exam-save]').waitFor();
    await page.clock.setFixedTime(new Date(deadline+1000));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await page.locator('#result-save[data-state=failed]').waitFor();
    const old=await read();
    assert.equal(old.active.answers[2],second);
    assert.equal(old.history.length,0);
    assert.equal(await page.locator('#essay').count(),0);
    assert.ok(await page.locator('[data-rv-export]').isEnabled());
    await press(page,'#history');
    await page.locator('[data-record="0"] [data-result-notice]').waitFor();
    assert.match(await page.locator('[data-result-notice]').innerText(),/not saved/i);
    await page.setViewportSize({width:390,height:790});
    await press(page,'#lang');
    await page.locator('#result-save[data-state=failed]').waitFor();
    assert.match(await page.locator('[data-result-notice]').innerText(),/未保存/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.evaluate(()=>window.restoreResultWrites());
    await press(page,'#retry-result');
    await page.locator('#result-save[data-state=saved]').waitFor();
    await page.reload();
    await press(page,'#history');
    const saved=await read();
    assert.equal(saved.active,null);
    assert.equal(saved.history.length,1);
    assert.equal(saved.history[0].results[0].expired,true);
    assert.deepEqual(saved.history[0].results[0].answers,{1:first,2:final});
    // Deleting the row also needs a successful storage acknowledgement.
    await page.evaluate(()=>{
      const put=IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put=function(value,key){
        const request=put.apply(this,arguments);
        if(key==='session'&&JSON.parse(value).history.length===0){
          IDBObjectStore.prototype.put=put;
          this.transaction.abort();
        }
        return request;
      };
    });
    await press(page,'[data-delete]');await press(page,'#affirm');
    await page.waitForFunction(()=>document.querySelector('[data-delete-notice]')?.textContent.includes('未删除'));
    assert.equal((await read()).history.length,1);
    assert.equal(await page.locator('[data-record]').isEnabled(),true);
    await press(page,'[data-delete]');await press(page,'#affirm');
    await page.locator('#toDesk').waitFor();
    await page.reload();
    await press(page,'#history');
    await page.locator('#toDesk').waitFor();
    assert.equal((await read()).history.length,0);
    console.log('PASS offline timed result, failed checkpoint, retry, bilingual history and delete after storage acknowledgement');
  } finally { await submitted.close(); }
  assert.equal(preflight.length,count);
  assert.deepEqual(errors,[]);
  console.log('PASS separate profile, AI settings, unchecking, Cancel and Escape without sending');
};
