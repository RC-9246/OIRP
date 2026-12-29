// Real Chromium against the built release files, with loopback-only synthetic data.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const {createHash} = require('node:crypto');
const deps = process.env.OIRP_TEST_MODULES || path.resolve('.github/ci/node_modules');
const {chromium} = require(path.resolve(deps, 'playwright-core'));
const site = path.resolve(process.argv[2] || 'dist/site');
const assets = new Map();
const types = {html:'text/html', js:'text/javascript', css:'text/css', txt:'text/plain',
  png:'image/png', svg:'image/svg+xml', webmanifest:'application/manifest+json'};
for (const name of ['index.html','style.css', ...fs.readdirSync(path.join(site,'app')).map(name=>'app/'+name)]) {
  const mime = types[name.split('.').pop()];
  assert(mime, 'Unexpected static asset '+name);
  assets.set('/OIRP/'+name, {mime, data:fs.readFileSync(path.join(site,name))});
}
const server = http.createServer((req,res)=>{
  const asset = assets.get(req.url.endsWith('/') ? req.url + 'index.html' : req.url);
  if (!asset || req.method !== 'GET') {res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':asset.mime,'Cache-Control':'no-store'}).end(asset.data);
});
const preflight = [];
const denied = http.createServer((req,res)=>{
  preflight.push([req.method, req.url]);
  res.writeHead(403).end(); // Deliberately omit CORS permission.
});
async function listen(service) {
  await new Promise((ok,fail)=>service.once('error',fail).listen(0,'127.0.0.1',ok));
  return 'http://127.0.0.1:'+service.address().port;
}
async function checkCache(page, scope) {
  const info = await page.evaluate(async()=>{
    const reg = await navigator.serviceWorker.ready;
    const stores = await caches.keys();
    const paths = {};
    for (const name of stores) {
      const cache = await caches.open(name);
      for (const request of await cache.keys()) {
        const payload = await (await cache.match(request)).arrayBuffer();
        const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',payload));
        paths[request.url] = Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('');
      }
    }
    return {paths,stores,scope:reg.scope};
  });
  assert.equal(info.scope,scope);
  assert.equal(info.stores.length,1);
  assert(info.stores[0].startsWith('oirp-static:'+scope+':'));
  const expected = {};
  for (const [name,asset] of assets) {
    if (name.startsWith('/OIRP/app/') && name !== '/OIRP/app/sw.js')
      expected[new URL(name,scope).href] = createHash('sha256').update(asset.data).digest('hex');
  }
  assert.deepEqual(info.paths,expected);
}
async function test() {
  const origin = await listen(server);
  const corsOrigin = await listen(denied);
  const scope = origin+'/OIRP/app/';
  const options = process.env.OIRP_HEADLESS ? {executablePath:process.env.OIRP_HEADLESS} : {channel:'chrome'};
  const browser = await chromium.launch({...options,headless:true,
    args:['--disable-gpu','--disable-background-timer-throttling','--disable-renderer-backgrounding',
      '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
  try {
    await require('./web-startup.cjs')(browser,scope);
    await require('./web-library.cjs')(browser,scope);
    await require('./web-writing.cjs')(browser,scope);
    await require('./web-exam-review.cjs')(browser,scope);
    await require('./web-reflow.cjs')(browser,scope);
    await require('./web-reading-edges.cjs')(browser,scope);
    await require('./web-banks.cjs')(browser,scope);
    await require('./web-word-bank.cjs')(browser,scope);
    await require('./web-recovery.cjs')(browser,scope,corsOrigin,preflight);
    await require('./web-listening.cjs')(browser,scope);
    await require('./web-speaking.cjs')(browser,scope);
    const context = await browser.newContext({viewport:{width:1280,height:800}});
    const page = await context.newPage();
    const errors = [];
    context.on('request', req=>{
      const url = new URL(req.url());
      if (url.protocol.startsWith('http') && ![origin,corsOrigin].includes(url.origin)) errors.push('non-local request');
    });
    page.on('pageerror',error=>errors.push(error.message));
    page.on('dialog',dialog=>dialog.accept());
    page.on('console',msg=>{
      if (/content security policy/i.test(msg.text())) {errors.push(msg.text());console.warn(msg.text())};
    });
    page.setDefaultTimeout(18000);
    await page.goto(origin+'/OIRP/');
    for (const width of [320,390,1360,1280]) {
      await page.setViewportSize({width,height:860});
      assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),
        'Guide content exceeds the '+width+'px viewport');
    }
    await page.setViewportSize({width:1280,height:800});
    await page.locator('.start a[href="./app/"]').press('Enter');
    await page.locator('[data-start="full"]').waitFor();
    assert.equal(page.url(),scope);
    await page.waitForFunction(()=>document.documentElement.dataset.oirpCache==='ready' && navigator.serviceWorker.controller,undefined,{polling:100});
    assert(await page.evaluate(()=>window.oirpWeb && OIRPScript.length===4 && typeof browserTracks==='function'));
    await checkCache(page,scope);
    await page.locator('#licence').press('Enter');
    await page.locator('#dialog summary').press('Enter');
    await page.waitForFunction(()=>document.querySelector('#licence-text')?.textContent.includes('GNU GENERAL PUBLIC LICENSE'));
    assert.equal(await page.locator('#licence-text').textContent(), assets.get('/OIRP/app/licences.txt').data.toString('utf8'));
    await page.locator('#dialog [data-close]').press('Enter');
    console.log('PASS Browser app startup, legal notices and complete, scoped static cache');

    // A physical high-DPI Windows launch of alpha.1 had only 810 × 501 CSS px.
    for (const [width,height] of [[810,501],[800,500],[972,633],[1280,800]]) {
      await page.setViewportSize({width,height});
      for (const lang of ['en','zh']) {
        if (lang==='zh') await page.locator('#lang').click();
        for (const mode of ['practice','strict']) {
          await page.locator('[data-mode="'+mode+'"]').click();
          const fit=await page.evaluate(()=>{
            const starts=[...document.querySelectorAll('[data-start]')];
            return starts.length===5 && document.documentElement.scrollWidth<=innerWidth &&
              starts.every(s=>{
                const b=s.getBoundingClientRect();
                return b.width>=44 && b.height>=36 && b.top>=0 && b.bottom<=innerHeight &&
                  b.left>=0 && b.right<=innerWidth && s.scrollWidth<=s.clientWidth+1;
              });
          });
          assert(fit, 'Check all five launch buttons at '+[width,height,lang,mode].join('/'));
        }
        if (lang==='zh') await page.locator('#lang').click();
      }
    }
    console.log('PASS All five launch actions visible in both languages and modes at four desktop sizes');

    // Exercise the real AudioWorklet with Chrome's virtual capture device.
    const clip = await page.evaluate(async()=>{
      await nativeCall('record');
      await new Promise(r=>setTimeout(r,1500));
      const wav = atob(await nativeCall('stopRecord'));
      return {magic:wav.slice(0,4),type:wav.slice(8,12),bytes:wav.length,level:await nativeCall('level')};
    });
    assert.equal(clip.magic,'RIFF');
    assert.equal(clip.type,'WAVE');
    assert(clip.bytes>1000);
    assert.equal(clip.level,0);
    console.log('PASS Synthetic microphone and PCM capture');

    const deniedReview = await page.evaluate(async endpoint=>{
      const body = JSON.stringify({model:'test',messages:[{role:'user',content:'synthetic'}]});
      try {await nativeCall('ai',{slot:'primary',endpoint,body});return 'unexpected success'}
      catch(e){return e.message}
    },corsOrigin+'/v1/chat/completions');
    assert.match(deniedReview,/CORS/i);
    assert.deepEqual(preflight,[['OPTIONS','/v1/chat/completions']]);
    console.log('PASS CORS refusal stopped the request before POST');

    const press=selector=>page.locator(selector).press('Enter');
    // A local speech engine can fail after it finishes listing the voices.
    // Neither built-in paper should accept a tone as proof it can speak.
    await page.evaluate(async()=>{
      const host=window.nativeCall, load=window.browserTracks;
      const click=s=>document.querySelector(s).click();
      window.browserTracks=async()=>Array.from({length:4},()=>({duration:450}));
      window.nativeCall=async(op,p)=>op==='speak'?false:host(op,p);
      try{
        for(const id of [0,2]){
          click('#papers');click('[data-paper="'+id+'"]');click('[data-start="listening"]');
          await new Promise(r=>setTimeout(r,40));
          const sound=document.querySelector('#soundcheck'), begin=document.querySelector('#begin');
          if(!document.querySelector('#soundlabel').textContent.includes('Play the sample'))throw Error('Missing tracks');
          await sound.onclick({currentTarget:sound});
          if(!begin.disabled || !document.querySelector('#soundlabel').textContent.includes('local English voice'))
            throw Error('An unavailable speech engine unlocked built-in paper '+id);
          click('#cancel');
        }
      }finally{window.nativeCall=host;window.browserTracks=load}
    });
    console.log('PASS Local speech failure blocks both built-in listening papers');
    await press('#papers');
    await press('[data-paper="2"]');
    await page.waitForFunction(async()=>JSON.parse(await nativeCall('load')).prefs.general);
    await context.setOffline(true);
    await page.reload();
    assert.match(await page.locator('#papers').textContent(),/Bellhaven/);
    await press('[data-start="reading"]');
    await press('#begin');
    await page.locator('.q-item select').first().waitFor();
    for(const [width,height] of [[810,501],[972,633],[1280,800]]){
      await page.setViewportSize({width,height});
      const clear=await page.evaluate(()=>{
        const bar=document.querySelector('.navcells'), end=bar.lastElementChild;
        const arrows=document.querySelector('.arrows').getBoundingClientRect();
        return end.dataset.nav==='14' &&
          end.getBoundingClientRect().right<=bar.getBoundingClientRect().right+1 &&
          [...document.querySelectorAll('.q-item select')].every(q=>{
            const b=q.getBoundingClientRect();
            return b.right<=arrows.left || b.bottom<=arrows.top || b.top>=arrows.bottom;
          });
      });
      assert(clear,'Check the last GT number and the dropdown hit areas at '+width+' CSS px');
    }
    await page.locator('.q-item select').first().selectOption('D');
    await page.waitForFunction(async()=>JSON.parse(await nativeCall('load')).active?.answers[1]==='D');
    await page.reload();
    assert.equal(await page.locator('.q-item select').first().inputValue(),'D');
    await press('#options');await press('#leave');await press('#affirm');
    await press('[data-start="writing"]');await press('#begin');
    await page.locator('#essay').waitFor();
    assert.match(await page.locator('#left').textContent(),/Dear Sam,/);
    // A small effective viewport can result from a high-DPI desktop.
    // Typing and the counter must remain clear of question navigation.
    const textSize = async value=>{
      await press('#options');await press('#fontsize');
      await press('[data-choice="'+value+'"]');await press('#dialog [data-close]');
    };
    await textSize(2);
    await page.locator('#essay').fill('Please keep the receipt. '.repeat(100));
    assert.equal(await page.locator('#count').innerText(),'Words: 400');
    for(const [width,height] of [[972,633],[810,501],[810,425],[598,362],[446,265]]){
      await page.setViewportSize({width,height});
      const clear=await page.evaluate(()=>{
        const rect=s=>document.querySelector(s).getBoundingClientRect();
        const bar=rect('.arrows'),field=rect('#essay'),words=rect('#count');
        return field.height>44 && words.top>=field.bottom-1 && words.bottom<=bar.top+1 &&
          rect('#next').right<=rect('#check').left && rect('#sections').right<=bar.left;
      });
      assert(clear,'Writer and navigation overlap at '+width+' × '+height);
    }
    await page.setViewportSize({width:1280,height:800});
    await press('#next');await press('#prev');
    assert.equal(await page.locator('#count').innerText(),'Words: 400');
    await textSize(0);
    console.log('PASS small and high-DPI writing layouts, extra large type and both tasks');
    await press('#options');await press('#leave');await press('#affirm');
    await press('#papers');await press('[data-paper="0"]');
    assert.match(await page.locator('#papers').textContent(),/Harbour/);
    await page.evaluate(fs.readFileSync('tests/paper-pdf-flow.js','utf8'));
    console.log('PASS Offline PDF text, preview, scan, size limits, cancellation and recovery');
    await context.setOffline(false);
    console.log('PASS General Training offline launch, navigation, reload, letter and return to Academic');

    // A queued close event from Options must never answer the next dialog.
    await press('[data-start="reading"]');
    await press('#begin');
    await page.locator('.passage').waitFor();
    const motion=fs.readFileSync('tests/motion-flow.js','utf8');
    for(const reducedMotion of ['no-preference','reduce']){
      await page.emulateMedia({reducedMotion});
      const result=await page.evaluate('('+motion+'\n)()');
      assert.equal(result.reduced,reducedMotion==='reduce');
      console.log('PASS Browser motion '+JSON.stringify(result));
    }
    await page.emulateMedia({reducedMotion:'no-preference'});
    if(process.env.GITHUB_ACTIONS==='true' && process.env.OIRP_WEB_PREVIEWS==='1'){
      fs.mkdirSync('dist/verification',{recursive:true});
      await page.screenshot({path:'dist/verification/web-reading.png'});
    }
    for (const part of [0,1,2]) {
      await press('[data-part="'+part+'"]');
      const over=await page.locator('.navcells').evaluate(cells=>cells.scrollWidth-cells.clientWidth);
      assert(over<=1, 'Reading footer clipped part '+(part+1)+' at 1280 CSS px');
    }
    console.log('PASS All 40 reading numbers visible within their active part');
    await press('#options');await press('#leave');await press('#affirm');
    await page.locator('[data-start="writing"]').waitFor();
    await press('[data-start="writing"]');
    await press('#begin');
    await page.locator('#essay').fill('Keep this until confirmed.');
    await press('#options');await press('#leave');
    await page.locator('#dialog [data-close]').press('Enter');
    assert.equal(await page.locator('#essay').inputValue(),'Keep this until confirmed.');
    await press('#options');await press('#leave');
    await page.evaluate(()=>new Promise(r=>setTimeout(r,100)));
    await press('#affirm');
    await page.locator('[data-start="writing"]').waitFor({timeout:4000});
    await page.waitForFunction(async()=>!JSON.parse(await nativeCall('load')).active,undefined,{polling:100});
    console.log('PASS Nested confirmation preserves cancellation and honours explicit discard');

    const answer = 'The clock is running during this synthetic test.';
    await page.locator('[data-start="writing"]').press('Enter');
    await page.locator('#begin').press('Enter');
    await page.locator('#essay').fill(answer);
    assert.equal(await page.locator('#pause').count(),0);
    await page.waitForFunction(async value=>JSON.parse(await nativeCall('load')).active?.answers[1]===value,answer,{polling:100});
    const deadline = await page.evaluate(async()=>JSON.parse(await nativeCall('load')).active.deadline);
    assert(Number.isFinite(deadline));
    await context.setOffline(true);
    await page.reload();
    await page.locator('#essay').waitFor();
    assert.equal(await page.locator('#essay').inputValue(),answer);
    const restored = await page.evaluate(async()=>JSON.parse(await nativeCall('load')).active);
    assert.equal(restored.deadline,deadline);
    assert.equal(restored.mode,'strict');
    assert(restored.interruptions.length>0);
    await checkCache(page,scope);
    console.log('PASS Offline reload recovered the exact strict deadline and writing answer');

    // Simulate a prolonged suspension in a disposable browser context.
    await page.clock.setFixedTime(new Date(deadline+1000));
    await page.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await page.locator('[data-rv-skill="writing"]').waitFor();
    await page.waitForFunction(async()=>JSON.parse(await nativeCall('load')).history[0]?.results[0]?.expired,undefined,{polling:100});
    await checkCache(page,scope);
    assert.deepEqual(errors,[]);
    console.log('PASS Offline timed submission and static-only cache after use');
  } finally {await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{
  for (const service of [server,denied]) {service.close(); service.closeAllConnections()}
});
