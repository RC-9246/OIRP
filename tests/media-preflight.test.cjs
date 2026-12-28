'use strict';
// Exercise the application entry point with an in-memory preflight-era library.
// No sound, external requests or files outside the original fixtures are needed.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
let JSDOM;
try{({JSDOM}=require('jsdom'))}catch{}
const web=path.join(__dirname,'../web');

async function launch(t,{age,skill='full',mode='strict',onlyListening=false,review=false}={}){
  const source=name=>fs.readFileSync(path.join(web,name),'utf8');
  const dom=new JSDOM(source('index.html'),{runScripts:'outside-only',pretendToBeVisual:true,url:'https://oirp.local/'});
  const w=dom.window,$=s=>w.document.querySelector(s);
  t.after(()=>w.close());
  w.TextEncoder=TextEncoder;
  Object.defineProperty(w,'crypto',{value:require('node:crypto').webcrypto});
  w.scrollTo=w.HTMLElement.prototype.scrollIntoView=()=>{};
  w.HTMLDialogElement.prototype.showModal=function(){this.open=true};
  w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};
  let now=Date.now(),stored='';
  w.Date.now=()=>now;
  const records=new Map();
  w.oirpHost=async(op,{id,data}={})=>{
    if(op==='load')return stored;
    if(op==='save')stored=data;
    if(op==='loadLibrary')return records.get(id)||'';
    if(op==='saveLibrary')records.set(id,data);
    if(op==='loadPaper')return '';
    return true;
  };
  for(const script of w.document.querySelectorAll('script[src]:not([src="app.js"])'))w.eval(source(script.getAttribute('src')));
  const paper=w.JSON.parse(source('../docs/authoring/example-full.json')).paper;
  paper.title='Stored preflight fixture';
  paper.writing[0].figure='The percentages are rounded to whole numbers.';
  // Short synthetic files model a previously approved record. The interrupted
  // clock below comes from its saved session, never from these fixtures.
  const levels=review?[129,130,131,132]:[129,128,131,131];
  for(const [i,level] of levels.entries()){
    const size=320+(review&&i===3?120*8000:0);
    const wav=Buffer.alloc(44+size,128);
    wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
    wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
    wav.writeUInt32LE(8000,24);wav.writeUInt32LE(8000,28);
    wav.writeUInt16LE(1,32);wav.writeUInt16LE(8,34);
    wav.write('data',36);wav.writeUInt32LE(size,40);wav[44]=level;
    paper.listening[i].audio='data:audio/wav;base64,'+wav.toString('base64');
  }
  const shelf=w.PaperShelf.create(w.oirpHost);
  if(onlyListening){
    delete paper.reading;delete paper.writing;delete paper.speaking;
  }
  const {key,complete}=await shelf.add(onlyListening?{format:'oirp-draft',version:1,paper,sources:[],missing:[]}:paper);
  assert.equal(complete,!onlyListening);
  const index=JSON.parse(records.get('index'));
  index.entries[0].approved=complete; // Stored by an older client before these checks existed.
  records.set('index',JSON.stringify(index));
  const original=new Map(records);
  const active=age?Object.assign(w.Session.create(skill,mode,[450,450,450,450],now-age),
    {paperKey:key,skill,track:paper.track,title:paper.title,answers:{1:'Kelton'},flags:[1]}):null;
  stored=JSON.stringify({prefs:{custom:true,mode:'strict'},history:[],active,importId:key});
  const wait=async selector=>{
    for(let i=0;i<100;i++){
      if($(selector))return;
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    assert.fail('Missing '+selector+' '+$('#app').textContent.slice(0,150));
  };
  w.eval(source('app.js'));
  await wait(!active?'#papers':age>=(skill==='full'?9120000:1920000)?'#review':'#exam');
  return {$,wait,click:s=>$(s).click(),state:()=>JSON.parse(stored),key,
    unchanged:()=>assert.deepEqual(records,original),deadline:active?.deadline,
    advance:ms=>{now+=ms;w.dispatchEvent(new w.Event('focus'))}};
}

test('old approval cannot start a new strict session after reload, reselect or a language switch',{skip:!JSDOM},async t=>{
  const {$,click,wait,state,key,unchanged}=await launch(t);
  const blocked=()=>{
    assert.ok($('[data-mode=strict]').disabled);
    assert.equal($('[data-mode=practice]').getAttribute('aria-pressed'),'true');
    assert.equal($('[data-start=full]'),null);
    assert.equal($('[data-start=listening]'),null);
    assert.ok($('[data-start=reading]'));
    assert.ok($('#resume-review'));
  };
  blocked();
  assert.match($('#app [data-media-issue=silent]').textContent,/Part 2.*silent/);
  assert.match($('#app [data-media-issue=duplicate]').textContent,/Part 3.*Part 4.*identical/);
  click('#lang');blocked();
  assert.match($('#app [data-media-issue=silent]').textContent,/第 2 部分.*静音/);
  assert.match($('#app [data-media-issue=duplicate]').textContent,/第 3 部分.*第 4 部分.*相同/);
  // JSDOM has no media decoder. Report the duration of our 320-frame clips
  // for the review screen only. Actual decoding is covered in the Web suite.
  $('#app').ownerDocument.defaultView.Audio=class{
    duration=320/8000;
    load(){if(this.src)queueMicrotask(()=>this.onloadeddata?.())}
    pause(){}
    removeAttribute(){this.src=''}
  };
  click('#resume-review');await wait('#shelf [data-media-issue=silent]');
  assert.match($('.lib-tag').textContent,/待更换音轨/);
  assert.equal($('.lib-tools div p').textContent,'阅读 · 写作 · 口语');
  assert.equal($('#shelf').querySelectorAll('.lib-media audio').length,4);
  assert.equal($('.lib-approved,[data-lib=approve]'),null);
  assert.ok($('[data-lib=edit]'));
  click('#home');blocked();
  click('#papers');click('[data-paper="0"]');click('[data-mode=strict]');
  assert.ok($('[data-start=full]'));
  click('#papers');click('[data-paper="1"]');blocked();
  click('#library');click('[data-lib=choose]');await wait('dialog[open] #affirm');
  assert.match($('dialog [data-media-issue=silent]').textContent,/第 2 部分/);
  click('#affirm');await wait('#resume-review');blocked();
  click('[data-start=reading]');click('#begin');await wait('#pause');
  assert.equal(state().active.mode,'practice');
  assert.equal(state().active.paperKey,key);
  unchanged();
});

test('preflight does not obstruct an interrupted strict paper or move its original deadline',{skip:!JSDOM},async t=>{
  const {$,wait,state,key,deadline,advance,unchanged}=await launch(t,{age:1820000});
  assert.equal($('#soundstatus').textContent,'Check your answers');
  assert.equal($('#pause,#replay,#discard'),null);
  assert.equal(state().active.deadline,deadline);
  assert.equal(state().active.mode,'strict');
  advance(100100);await wait('[data-skill=reading]');
  assert.equal(state().active.deadline,deadline+3600000);
  assert.equal(state().active.paperKey,key);
  assert.deepEqual(state().active.results[0].answers,{1:'Kelton'});
  assert.deepEqual(state().active.results[0].flags,[1]);
  unchanged();
});

test('a listening-only revision that needs replacement audio opens for repair, not practice',{skip:!JSDOM},async t=>{
  const {$,click,wait,unchanged}=await launch(t,{onlyListening:true});
  assert.equal($('[data-start]'),null);
  assert.ok($('#resume-review'));
  $('#app').ownerDocument.defaultView.Audio=class{
    duration=320/8000;
    load(){if(this.src)queueMicrotask(()=>this.onloadeddata?.())}
    pause(){}
    removeAttribute(){this.src=''}
  };
  click('#library');click('[data-lib=choose]');await wait('#shelf [data-media-issue=silent]');
  assert.equal($('dialog[open] #affirm,[data-lib=choose]'),null);
  assert.ok($('[data-lib=edit]'));
  assert.match($('.lib-tools h2').textContent,/No sections ready/);
  unchanged();
});

for(const [skill,mode,age] of [['listening','strict',1920100],['full','strict',9120100],['listening','practice',1920100]]){
  test('a '+mode+' '+skill+' reopen after expiry keeps the deadline, answers and interruption history',{skip:!JSDOM},async t=>{
    const {state,deadline,key,unchanged}=await launch(t,{age,skill,mode});
    const {history,active}=state();
    assert.equal(active,null);
    assert.equal(history.length,1);
    const record=history[0];
    assert.equal(record.paperKey,key);
    assert.deepEqual(record.interruptions,mode==='strict'?['App reopened. The original deadline was retained.']:[]);
    assert.deepEqual(record.results.map(r=>r.completedAt),skill==='full'?[deadline,deadline+3600000,deadline+7200000]:[deadline]);
    assert.ok(record.results.every(r=>r.expired));
    assert.deepEqual(record.results[0].answers,{1:'Kelton'});
    assert.deepEqual(record.results[0].flags,[1]);
    unchanged();
  });
}

for(const onlyListening of [false,true])test('extra review time keeps Part 4 available for practice after reload and reselect '+(onlyListening?'(single)':'(old approval)'),{skip:!JSDOM},async t=>{
  const {$,click,wait,unchanged}=await launch(t,{onlyListening,review:true});
  assert.ok($('[data-mode=strict]').disabled);
  assert.ok($('[data-start=listening]'));
  assert.equal($('[data-start=full]'),null);
  assert.match($('[data-media-issue=review]').textContent,/Part 4.*two minutes/);
  click('#lang');click('#library');click('[data-lib=choose]');await wait('dialog[open] #affirm');
  assert.match($('dialog [data-media-issue=review]').textContent,/第 4 段.*两分钟/);
  click('#affirm');await wait('#resume-review');
  assert.ok($('[data-start=listening]'));
  assert.ok($('[data-mode=strict]').disabled);
  click('[data-start=listening]');await wait('#begin');
  unchanged();
});
