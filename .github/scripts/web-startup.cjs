// The first visit has no service worker to keep partial responses out.
'use strict';
const assert = require('node:assert/strict');

module.exports = async function startup(browser, scope) {
  const ctx = await browser.newContext({serviceWorkers:'block', permissions:[],
    viewport:{width:390,height:844}, reducedMotion:'no-preference'});
  try {
    const page = await ctx.newPage();
    page.setDefaultTimeout(7000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let unavailable = 'exam.js', stale = false;
    await page.route(scope+'**', route => {
      const file = route.request().url().slice(scope.length);
      if (file !== unavailable) return route.continue();
      if (stale) return route.fulfill({status:200,contentType:'text/javascript',
        body:'globalThis.Exam = {}; globalThis.staleResponseExecuted = true;'});
      return route.abort('failed');
    });
    async function failure(file, mismatch=false) {
      unavailable=file;
      stale=mismatch;
      await page.goto(scope);
      const report = await page.evaluate(async () => ({
        error:document.getElementById('startup-failed')?.hidden === false,
        started:!!document.querySelector('[data-start], #begin, #exam, #discard'),
        badResponse:!!window.staleResponseExecuted,
        databases:(await indexedDB.databases()).length,
        overflow:document.documentElement.scrollWidth>innerWidth
      }));
      assert.ok(report.error && !report.started && !report.badResponse && !report.overflow,
        file+' '+JSON.stringify(report));
      assert.ok(await page.locator('.opening a').first().isVisible(),'retry must be immediately visible');
      assert.ok(await page.locator('#startup-failed [lang="zh-CN"]').first().isVisible());
      assert.match(await page.locator('#startup-failed').innerText(),/无法|未能|未完整/);
      return report.databases;
    }
    for (const file of ['exam.js','session.js','questions.js','host.js','app.js','exam.css']) {
      assert.equal(await failure(file),0,'no profile I/O during an incomplete start');
    }
    assert.equal(await failure('exam.js',true),0,'stale module must not execute');
    // Even if the launcher itself never arrives, the static HTML must
    // offer a real keyboard-operable link and leave storage alone.
    unavailable='pwa.js';
    stale=false;
    await page.goto(scope);
    assert.ok(await page.locator('.opening a').first().isVisible());
    assert.equal(await page.locator('[data-start]').count(),0);
    assert.equal(await page.evaluate(async ()=>(await indexedDB.databases()).length),0);
    // A reader or translation tool may add its own, unrelated sheet.
    await page.addInitScript(() => {
      document.addEventListener('readystatechange', () => {
        if (document.readyState !== 'interactive') return;
        const extra = document.createElement('link');
        extra.rel = 'stylesheet';
        extra.id = 'unrelated-style';
        document.head.append(extra);
      });
    });
    const retry = async () => {
      unavailable='';
      await page.locator('.opening a').first().press('Enter');
    };
    await retry();
    const reading = page.locator('[data-start="reading"]');
    await reading.waitFor();
    assert.equal(await page.locator('#unrelated-style').count(),1);
    await reading.click();
    await page.locator('#begin').click();
    await page.locator('[data-nav="7"]').click();
    await page.locator('[data-q="7"] input').fill('pencil');
    await page.locator('#flag').click();
    const load = () => page.evaluate(async () => JSON.parse(await nativeCall('load')));
    const saved = await load();
    assert.equal(saved.active.answers[7],'pencil');
    assert.deepEqual(saved.active.flags,[7]);
    assert.ok(saved.active.mode==='strict');
    // An incomplete reopen must not discard a session or charge it a
    // second interruption before the real client can even read it.
    await failure('exam.js');
    assert.deepEqual(await load(),saved);
    await retry();
    await page.locator('#right').waitFor();
    const restored=await load();
    assert.equal(restored.active.deadline,saved.active.deadline);
    assert.equal(restored.active.answers[7],'pencil');
    assert.deepEqual(restored.active.flags,[7]);
    assert.equal(restored.active.interruptions.length,1);
    assert.deepEqual(errors,[]);
    console.log('PASS incomplete first visit, stale script, keyboard retry and interrupted exam recovery');
  } finally {
    await ctx.close();
  }
};
