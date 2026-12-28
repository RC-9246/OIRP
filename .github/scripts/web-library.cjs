// Run only against an isolated, local copy of the generated application.
// Test material below is original. No account, provider, or real microphone.
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

module.exports=async function webLibrary(browser,scope){
  await incompleteDraft(browser,scope);
  const ctx=await browser.newContext({viewport:{width:1180,height:770},acceptDownloads:true});
  const page=await ctx.newPage(),errors=[];
  const shot=async name=>{
    if(process.env.OIRP_QA_SCREENS)await page.screenshot({path:path.join(process.env.OIRP_QA_SCREENS,name+'.png')});
  };
  ctx.on('request',req=>{
    if(/^https?:/.test(req.url())&&(!req.url().startsWith(scope)||req.method()!=='GET'))errors.push('unexpected request');
  });
  page.on('pageerror',error=>errors.push(error.message));
  const el=q=>page.locator(q),click=q=>el(q).click(),wait=q=>el(q).waitFor();
  const action=key=>'[data-lib="'+key+'"]';
  const lib=key=>click(action(key));
  const first=key=>click('[data-lib-row="0"] '+action(key));
  const saved=()=>page.evaluate(async()=>JSON.parse(await nativeCall('load')));
  const file=(data,name='sample.json')=>({name,mimeType:'application/json',
    buffer:Buffer.from(typeof data==='string'?data:JSON.stringify(data))});
  const download=async sel=>{
    const [out]=await Promise.all([page.waitForEvent('download'),click(sel)]);
    const text=fs.readFileSync(await out.path(),'utf8');
    return out.suggestedFilename().endsWith('.json')?JSON.parse(text):text;
  };
  async function checkFit(){
    for(const [width,height] of [[810,501],[390,740],[1180,770]]){
      await page.setViewportSize({width,height});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'library overflow '+width);
    }
  }
  page.setDefaultTimeout(18000);
  try{
    await page.goto(scope);
    await wait('#library');
    await page.evaluate(async()=>{await navigator.serviceWorker.ready});
    await ctx.setOffline(true);
    await page.reload();await wait('#library');
    await shot('home');
    await click('#library');await checkFit();
    await shot('library-empty');
    for(const lang of ['en','zh']){
      if(lang==='zh')await click('#lang');
      await wait(action('pack'));
      const directions=el('.lib-convert ol li');
      assert.equal(await directions.count(),3);
      assert.match(await directions.nth(1).innerText(),/PDF/);
      assert.match(await directions.nth(2).innerText(),/JSON/);
      const text=await download(action('pack'));
      assert.equal(text,await page.evaluate(lang=>Authoring.pack(lang),lang));
      assert.deepEqual(JSON.parse(text.trim().split('\n').at(-1)),await page.evaluate(()=>Authoring.schema));
      if(lang==='zh'){await checkFit();await click('#lang');}
    }
    await click('.lib-tools summary');
    const draft=await download(action('single'));
    assert.equal(draft.format,'oirp-draft');
    assert.equal(draft.paper.track,'General Training');
    assert.equal((await download(action('schema'))).$schema,'https://json-schema.org/draft/2020-12/schema');
    for(const lang of ['en','zh']){
      const actual=await download(action('text-'+lang));
      assert.equal(actual,await page.evaluate(lang=>Authoring.prompt(lang),lang));
    }
    await el('[data-lib-file]').setInputFiles(file('{broken'));
    await click('#affirm');await wait('[data-lib-error]:not([hidden])');
    assert.equal(await el('[data-lib-row]').count(),0);
    await el('[data-lib-file]').setInputFiles(file(draft));await click('#affirm');await wait(action('store'));
    assert.equal(await el(action('approve')).count(),0);
    await lib('store');await wait(action('choose'));await lib('choose');await click('#affirm');
    await wait('#resume-review');
    assert.equal(await el('[data-start]').count(),1);
    assert.equal(await el('[data-mode=strict]').isDisabled(),true);
    const answers=[
      'Dear neighbour, I am writing to invite you to visit the new sailing club this weekend. The open day includes a free meal and an introduction to small boats.',
      'Public parks improve the lives of nearby residents. In particular, children use these open spaces to meet other families after school and to learn about nature.'
    ];
    await click('[data-start=writing]');await click('#begin');
    await el('#essay').fill(answers[0]);await click('#next');await el('#essay').fill(answers[1]);
    await click('#submit');await click('#affirm');await wait('[data-rv-manual]');
    await click('[data-rv-manual]');await wait('[data-mr-copy=en]:enabled');
    await shot('manual-review');await click('[data-mr-options] summary');
    const request=await download('[data-mr-download=json]');
    assert.ok(JSON.stringify(request).includes(answers[1]));
    assert.deepEqual(request.recordings,[]);
    assert.doesNotMatch(JSON.stringify(request),/apiKey|profiles|secret|endpoint|p-[0-9a-f]{32}/);
    const reply=await download('[data-mr-download=example]');
    reply.tasks.forEach(({criteria},i)=>Object.values(criteria).forEach(c=>Object.assign(c,{
      band:i?7:6,confidence:'medium',evidence:answers[i].split(' ').slice(0,4).join(' '),
      reason:'Test criterion with an exact quote.',next:'Add a supporting detail.'
    })));
    await el('[data-mr-result]').fill(JSON.stringify({...reply,binding:'0'.repeat(64)}));
    await click('[data-mr-check]');await wait('[data-mr-error]:not(:empty)');
    assert.equal((await saved()).history[0].reviews?.writing,undefined);
    await el('[data-mr-file]').setInputFiles(file(reply));
    await page.waitForFunction(value=>JSON.parse(document.querySelector('[data-mr-result]').value||'{}').binding===value,reply.binding);
    await click('[data-mr-check]');await wait('[data-mr-apply]:enabled');
    assert.match(await el('[data-mr-summary]').innerText(),/6\.5/);
    await click('[data-mr-apply]');await el('[data-mr-pane]').waitFor({state:'detached'});await wait('#review .report');
    const mark=(await saved()).history[0].reviews.writing;
    assert.equal(mark.estimate,6.5);assert.equal(mark.source,'external');
    await page.reload();await wait('#resume-review');await click('#library');await first('edit');
    await el('[data-ed-field=title]').fill('Second revision');
    await click('[data-ed-tab=writing]');await shot('editor');
    await el('[data-ed-field=prompt]').first().fill('Describe a local repair workshop.');
    await click('[data-ed-action=save]');await wait(action('choose'));
    assert.match(await el('#shelf').innerText(),/v2/);
    await lib('back');await first('manage');
    await el('#lib-title').fill('My writing set');await lib('rename');
    await page.getByText('My writing set',{exact:false}).first().waitFor();
    await first('manage');const revision=await download(action('export'));
    assert.equal(revision.paper.title,'Second revision');
    assert.equal(revision.paper.writing[0].prompt,'Describe a local repair workshop.');
    assert.doesNotMatch(JSON.stringify(revision),/Dear neighbour|estimat[e]|Test criterion/);
    await click('#history');await click('[data-record="0"]');
    await wait('#review .report');assert.match(await el('#review .report').innerText(),/6\.5/);
    await click('[data-rv-manual]');await wait('[data-mr-copy=en]:enabled');
    await click('[data-mr-options] summary');
    const old=await download('[data-mr-download=json]');
    assert.equal(old.example.binding,reply.binding);
    assert.ok(!JSON.stringify(old).includes(revision.paper.writing[0].prompt));
    await page.keyboard.press('Escape');await click('#library');
    await el('[data-lib-file]').setInputFiles(file(revision));await click('#affirm');await lib('store');
    await wait(action('choose'));await lib('back');assert.equal(await el('[data-lib-row]').count(),2);
    // The test desk must not announce a selection before the session commit.
    // No host read, animation wait or extra interaction before this reload.
    await first('choose');await click('#affirm');await wait('#resume-review');
    await page.reload();await wait('#resume-review');
    assert.match(await el('#papers').innerText(),/Second revision/);
    const selected=await saved();
    assert.ok(selected.prefs.custom&&selected.prefs.mode==='practice'&&!selected.active);
    assert.notEqual(selected.importId,selected.history[0].paperKey);
    assert.deepEqual(selected.history[0].reviews.writing,mark);
    await click('#library');
    await first('manage');await lib('delete');await click('dialog[open] [data-close]');
    assert.equal(await el('[data-lib-row]').count(),2);
    await first('manage');await lib('delete');await click('#affirm');
    await page.waitForFunction(()=>document.querySelectorAll('[data-lib-row]').length===1);
    await checkFit();
    if(process.env.OIRP_QA_SCREENS)await el('#toast').waitFor({state:'hidden'});
    await shot('library');
    await fullPaper(page,ctx);
    console.log('PASS Complete v1 import, all 80 answers, review gates, export, migration, restart and strict launch');
    assert.deepEqual(errors,[]);
    console.log('PASS Offline graphical library, bilingual exports, v1 draft revision, per-attempt grading and immutable history');
  }finally{await ctx.close()}
};

// Keep these deliberately unfinished papers out of the history and migration tests.
async function incompleteDraft(browser,scope){
  const ctx=await browser.newContext(),errors=[];
  try{
    const page=await ctx.newPage();
    page.setDefaultTimeout(18000);
    page.on('pageerror',error=>errors.push(error.message));
    await ctx.route(/^https?:/,route=>{
      const req=route.request();
      if(req.method()==='GET'&&req.url().startsWith(scope))return route.continue();
      errors.push('unexpected request');return route.abort();
    });
    const el=q=>page.locator(q),click=q=>el(q).click();
    const blocked=async zh=>{
      assert.equal(await el('.lib-tools h2').innerText(),zh?'暂无可练习的完整单科':'No sections ready for practice');
      assert.equal(await el('[data-lib=choose],[data-lib=approve]').count(),0);
    };
    await page.goto(scope);
    await page.waitForFunction(()=>document.documentElement.dataset.oirpCache==='ready'&&navigator.serviceWorker.controller);
    await ctx.setOffline(true);await page.reload();await click('#library');
    // The bundled writing example is complete enough for practice.
    await click('[data-lib=try]');await click('[data-ed-action=save]');await el('[data-lib=choose]').waitFor();
    assert.equal(await el('.lib-tools h2').innerText(),'Ready for practice');
    await click('[data-lib=back]');
    await click('[data-lib=new]');await click('[data-ed-action=save]');await el('.lib-tag').waitFor();
    await blocked(false);await click('[data-lib=back]');

    const draft={format:'oirp-draft',version:1,sources:[],
      missing:['reading.1.key — verify the answer sheet','image:pond — check the sketch on page 2'],
      paper:{version:1,id:'pond',title:'The new pond',track:'Academic',reading:[{
        title:'Pond survey',paragraphs:[{text:'A team counted frogs at the pond in June.'}],
        groups:[{kind:'short',instruction:'Write one word.',limit:1,figure:'image:pond',
          items:[{n:1,prompt:'Which animals did the team count?',key:[]}]}]
      }]}};
    async function review(paired,zh=false){
      await el('details.lib-problem').waitFor();await blocked(zh);
      assert.deepEqual(await el('.lib-problem h3').allInnerTexts(),zh?
        ['当前校验问题','草稿中的待核对事项']:['Current validation issues','Draft notes to verify']);
      const lists=el('.lib-problem ul');
      assert.equal(await lists.count(),2);
      const paths=await lists.first().locator('code').allInnerTexts();
      assert.ok(!paths.some(path=>path.startsWith('missing[')));
      assert.ok(paths.includes('reading[0].groups[0].items[0].key'));
      assert.equal(paths.includes('reading[0].groups[0].figure'),!paired);
      const notes=await lists.last().innerText();
      for(const note of draft.missing)assert.ok(notes.includes(note),note);
      await click('.lib-section summary');
      assert.equal(await el('.lib-q strong').innerText(),zh?'缺答案':'Missing answer');
      if(paired){
        await click('.lib-media summary');
        assert.deepEqual(await el('.lib-media img').evaluate(async img=>{
          await img.decode();return [img.naturalWidth,img.naturalHeight];
        }),[32,16]);
      }
    }
    await el('[data-lib-file]').setInputFiles({name:'pond.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(draft))});
    await click('#affirm');await click('[data-lib=store]');await el('.lib-tag').waitFor();
    await review(false);
    await click('[data-lib=edit]');await click('[data-ed-tab=reading]');
    const png=await page.evaluate(()=>{
      const canvas=document.createElement('canvas');canvas.width=32;canvas.height=16;
      const pen=canvas.getContext('2d');pen.fillStyle='#4087ad';pen.fillRect(2,2,28,12);
      return canvas.toDataURL('image/png').split(',')[1];
    });
    await el('[data-ed-path="reading[0].groups[0].figure"] [data-ed-file=image]').setInputFiles({
      name:'pond.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')
    });
    await el('img.pe-preview').waitFor();await click('[data-ed-action=save]');await review(true);
    await page.reload();await click('#library');await el('[data-lib=new]').waitFor();await click('#lang');
    await el('[data-lib-row]').filter({hasText:draft.paper.title}).locator('[data-lib=review]').click();
    await review(true,true);
    assert.deepEqual(errors,[]);
    console.log('PASS Offline blank and incomplete drafts, PNG pairing, missing key and review notes across reload (EN/ZH)');
  }finally{await ctx.close()}
}

// 450 s unsigned 8-bit PCM. Part 0 is digital silence. Each real part has a
// different short, low-amplitude, balanced pulse every second. Never play it.
function pcmTrack(part,tail=0){
  const rate=8000,size=(450+tail)*rate;
  const wav=Buffer.alloc(size+44,128);
  wav.write('RIFF');wav.writeUInt32LE(size+36,4);wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate,28);
  wav.writeUInt16LE(1,32);wav.writeUInt16LE(8,34);
  wav.write('data',36);wav.writeUInt32LE(size,40);
  const width=part*4;
  if(width)for(let p=44;p<44+450*rate;p+=rate){
    wav.fill(130,p,p+width);
    wav.fill(126,p+width,p+2*width);
  }
  return wav;
}

async function fullPaper(page,ctx){
  const go=selector=>page.locator(selector).click();
  const ready=selector=>page.locator(selector).waitFor({timeout:45000});
  const candidate=JSON.parse(fs.readFileSync('docs/authoring/example-full.json','utf8')).paper;
  candidate.title='Original audio fixture';
  candidate.writing[0].figure='The percentages are rounded to whole numbers.';
  const track=n=>'data:audio/wav;base64,'+pcmTrack(n).toString('base64');
  candidate.listening.forEach((part,i)=>part.audio=track(i+1));
  // Keep the intended v1 output untouched. Import one faulty copy and repair
  // the audio in the editor, keeping all 80 questions fixed.
  const listening=candidate.listening.slice();
  listening[1]={...listening[1],audio:track(0)};
  const localFile={name:'original-v1.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...candidate,listening}))};
  await page.locator('[data-lib-file]').setInputFiles(localFile);
  await go('#affirm');await ready('[data-lib=store]');
  assert.equal(await page.locator('.lib-q').count(),80);
  assert.equal(await page.locator('.lib-media audio').count(),4);
  assert.match(await page.locator('.lib-media').innerText(),/30:00/);
  assert.ok(await page.locator('#shelf [data-media-issue=silent]').isVisible(),'silent track flagged before saving');
  const previews=page.locator('.lib-media audio');
  assert.deepEqual(await previews.evaluateAll(items=>items.map(a=>a.preload)),Array(4).fill('metadata'));
  await page.waitForFunction(()=>[...document.querySelectorAll('.lib-media audio')].every(a=>a.duration===450));
  assert.ok(await previews.evaluateAll(items=>items.every(a=>a.paused&&a.currentTime===0)));
  const approve=page.locator('[data-lib=approve]');
  async function blockedBy(issue){
    await ready('[data-lib=choose]');
    assert.equal(await page.locator('.lib-tag').innerText(),'Replace audio');
    assert.equal(await page.locator('.lib-tools div p').innerText(),'Reading · Writing · Speaking');
    assert.equal(await approve.count(),0);
    assert.equal(await page.locator('[data-lib-checked]').count(),0);
    const warning=page.locator('#shelf [data-media-issue]');
    assert.equal(await warning.count(),1);
    assert.ok(await warning.isVisible());
    assert.equal(await warning.getAttribute('data-media-issue'),issue);
    const text=await warning.innerText();
    assert.match(text,/Part 2\b/);
    if(issue==='duplicate')assert.match(text,/Part 3\b/);
  }
  async function replaceTrack(part,source,tail=0){
    await go('[data-lib=edit]');await go('[data-ed-tab=listening]');
    await page.locator('[data-ed-action=part]').nth(part-1).click();
    await page.locator('[data-ed-path="listening['+(part-1)+'].audio"] [data-ed-file=audio]').setInputFiles({
      name:'part-'+part+'.wav',mimeType:'audio/wav',buffer:pcmTrack(source,tail)
    });
    await ready('.pe-dirty');await go('[data-ed-action=save]');
  }
  await go('[data-lib=store]');await blockedBy('silent');
  await go('[data-lib=choose]');await ready('dialog[open] [data-media-issue=silent]');
  await go('#affirm');await ready('#resume-review');
  assert.ok(await page.locator('.lib-banner [data-media-issue=silent]').isVisible());
  assert.ok(await page.locator('[data-mode=strict]').isDisabled());
  assert.equal(await page.locator('[data-start=full]').count(),0);
  assert.equal(await page.locator('[data-start=listening]').count(),0);
  await go('[data-start=reading]');await go('#begin');await ready('#pause');
  await go('#submit');await go('#affirm');await ready('#review');
  assert.match(await page.locator('.page-title h1').innerText(),/Reading · Original audio fixture/);
  await go('#home');await go('#resume-review');await ready('#shelf [data-media-issue=silent]');
  await replaceTrack(2,3);await blockedBy('duplicate');
  await replaceTrack(2,2);await ready('[data-lib=approve]');
  assert.equal(await page.locator('.lib-tools div p').innerText(),'Listening · Reading · Writing · Speaking');
  assert.equal(await page.locator('.lib-tag').innerText(),'Needs review');
  assert.equal(await page.locator('#shelf [data-media-issue]').count(),0);
  console.log('PASS Silent and duplicate tracks block exam approval, reading practice works, replacing Part 2 restores review');
  await replaceTrack(4,4,120);await ready('#shelf [data-media-issue=review]');
  assert.match(await page.locator('.lib-media').innerText(),/32:00/);
  assert.match(await page.locator('.lib-tools div p').innerText(),/Listening/);
  assert.equal(await approve.count(),0);
  await go('[data-lib=choose]');await ready('dialog[open] [data-media-issue=review]');
  await go('#affirm');await ready('#resume-review');
  assert.ok(await page.locator('[data-mode=strict]').isDisabled());
  assert.ok(await page.locator('[data-start=listening]').isVisible());
  await go('#resume-review');await ready('#shelf [data-media-issue=review]');
  await replaceTrack(4,4);await ready('[data-lib=approve]');
  assert.equal(await page.locator('#shelf [data-media-issue]').count(),0);
  assert.match(await page.locator('.lib-media').innerText(),/30:00/);
  assert.match(await page.locator('.lib-approve').innerText(),/Part 4 excludes/);
  console.log('PASS Part 4 review tail blocks strict only, replacing it restores the original duration');
  assert.ok(await approve.isDisabled());
  const checks=page.locator('[data-lib-checked]');
  assert.equal(await checks.count(),11);
  for(const section of await page.locator('details.lib-section').all()){
    await section.locator('summary').click();
    await section.locator('[data-lib-checked]').check();
  }
  assert.ok(await approve.isDisabled());
  await checks.last().check();await approve.click();
  await ready('[data-start=full]');await go('[data-start=full]');await ready('#confirm-id');
  await go('#cancel');await go('#library');
  await go('[data-lib-row="0"] [data-lib=manage]');
  const [out]=await Promise.all([page.waitForEvent('download'),go('[data-lib=v1]')]);
  const roundtrip=JSON.parse(fs.readFileSync(await out.path(),'utf8'));
  assert.ok(require('node:util').isDeepStrictEqual(roundtrip,candidate),'paper changed on export');
  await page.reload();await ready('[data-start=full]');
  assert.match(await page.locator('#papers').innerText(),/Original audio fixture/);
  await go('[data-start=writing]');await go('#begin');await ready('#essay');
  assert.equal(await page.locator('#pause').count(),0);
  assert.equal(await page.locator('#left svg[role=img]').count(),1);
  assert.match(await page.locator('#left').innerText(),/percentages are rounded/);
  assert.equal(await page.evaluate(async()=>{
    try{await nativeCall('loadLibrary',{id:'index'});return false}catch{return true}
  }),true);
  // Migrate the old, one-file format in a second isolated profile.
  const data=JSON.stringify(candidate);
  const other=await ctx.browser().newContext();
  try{
    const old=await other.newPage();await old.goto(page.url());await old.waitForSelector('#library');
    await old.evaluate(async value=>{
      await nativeCall('savePaper',{data:value});
      await nativeCall('save',{data:JSON.stringify({
        prefs:{lang:'en',custom:true,mode:'strict'},history:[],active:null,importId:'custom-145'
      })});
    },data);
    await old.evaluate(async()=>{await navigator.serviceWorker.ready});await other.setOffline(true);
    await old.reload();await old.waitForSelector('#resume-review',{timeout:45000});
    assert.ok(await old.locator('[data-mode=strict]').isDisabled());
    await old.reload();await old.click('#library');await old.waitForSelector('[data-lib-row]');
    assert.equal(await old.locator('[data-lib-row]').count(),1);
    assert.ok(await old.evaluate(async raw=>(await nativeCall('loadPaper'))===raw,data));
  }finally{await other.close()}
}
