'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
let JSDOM;
try { ({JSDOM}=require('jsdom')); }
catch(e){ if(e.code!=='MODULE_NOT_FOUND'||!e.message.startsWith("Cannot find module 'jsdom'"))throw e; }
const run=(name,fn)=>test('Source desk · '+name,{skip:!JSDOM && 'install jsdom for DOM checks'},fn);
const blank=()=>({format:'oirp-draft',version:1,paper:{version:1,id:'river',title:'Riverside',track:'Academic'},sources:[],missing:[]});
const wait=async(fn)=>{for(let i=0;i<120;i++){if(fn())return;await new Promise(r=>setTimeout(r,5))}throw Error('UI did not settle')};

function mount(t,{draft=blank(),zh=false,skill='reading',part=1}={}){
  const dom=new JSDOM('<main></main>',{runScripts:'outside-only'});
  const w=dom.window;
  t.after(()=>dom.window.close());
  w.TextDecoder=TextDecoder;
  w.fetch=()=>{throw Error('No network permitted')};
  const scripts=fs.existsSync(path.join(__dirname,'../web/drafts.js'))?
    ['ui','core','drafts','local-text','source-desk']:['ui','source-desk'];
  for(const file of scripts){
    w.eval(fs.readFileSync(path.join(__dirname,'../web/'+file+'.js'),'utf8'));
  }
  const root=w.document.querySelector('main');
  let result,abandoned=false;
  w.SourceDesk.open({root,draft,skill,part,tr:(en,cn)=>zh?cn:en,onDone(data){result=data},onCancel(){abandoned=true}});
  const q=k=>root.querySelector('[data-sd="'+k+'"]');
  const set=(k,value)=>{
    const f=q(k); assert.ok(f,k);f.value=value;
    f.dispatchEvent(new w.Event(f.tagName==='SELECT'?'change':'input',{bubbles:true}));
  };
  const click=k=>{assert.ok(q(k),k);q(k).click()};
  const add=(target,text)=>{
    set('target',target);set('input',text);click('review');
    assert.equal(q('apply')?.disabled,false,q('error')?.textContent);
    click('apply');
    assert.equal(q('error').textContent,'');
  };
  const upload=async(file)=>{
    Object.defineProperty(q('file'),'files',{configurable:true,value:[file]});
    q('file').dispatchEvent(new w.Event('change',{bubbles:true}));
    await wait(()=>!q('file').disabled);
  };
  return {w,q,set,click,add,upload,root,draft,done(){click('done');return result},cancelled:()=>abandoned};
}

run('manual selection, source pages, review, undo and untouched original',t=>{
  const {q,click,set,draft,done}=mount(t);
  set('source','Intro\nThe river flows east.\nAnother section.');
  q('source').setSelectionRange(6,27);
  set('pageRef','14');click('transfer');
  assert.equal(q('input').value,'The river flows east.');
  click('review');click('apply');
  assert.equal(draft.paper.reading,undefined);
  click('undo');
  assert.ok(q('done').disabled);
  set('input','The river flows east.\n\nA bridge spans it.');
  click('review');click('apply');
  const out=done();
  assert.equal(out.paper.reading[0].paragraphs.length,2);
  assert.equal(out.sources[0].page,'14');
  assert.equal(out.sources[0].ref,'reading.part1');
  assert.equal(out.sources.length,1);
  assert.equal(draft.sources.length,0);
});

run('adds only explicit items and requires a separate key review',t=>{
  const {set,q,click,add,done}=mount(t);
  set('target','questions');set('kind','short');set('instruction','Write one word.');
  add('questions','1. Which bank?\n2) What speed?');
  set('target','keys');set('input','2: km/h\n1. East | east');
  click('review');assert.ok(q('apply').disabled);
  click('confirmed');click('apply');
  assert.equal(q('error').textContent,'');
  const d=done();const group=d.paper.reading[0].groups[0];
  assert.equal(group.instruction,'Write one word.');
  assert.equal(group.kind,'short');
  assert.deepEqual([...group.items[0].key],['East','east']);
  assert.deepEqual([...group.items[1].key],['km/h']);
  assert.deepEqual(d.sources.map(s=>s.ref).join(','),'reading.1,reading.2,reading.2.key,reading.1.key');
});

run('rejects ambiguous lists without silently inferring text or answers',t=>{
  const {set,q,click,add,done}=mount(t);
  set('target','questions');set('kind','short');
  for(const v of ['Unknown water depth','2. Good?\n2. Again?','0. Not valid','41. Too many','1. OK\nThis is a continuation','1. <b>link</b>','1. https://example.org']){
    set('input',v);click('review');assert.ok(q('error').textContent,v);
  }
  add('questions','1. Where?');
  set('target','keys');set('input','1. East\n2. West');click('review');assert.ok(q('error').textContent);
  set('input','1. East');click('review');click('confirmed');
  set('input','1. West');
  assert.ok(q('apply').hidden||q('apply').disabled||q('apply').closest('[hidden]'));
  click('clear');
  const d=done();
  assert.equal(d.paper.reading[0].groups[0].items[0].key.length,0);
  assert.equal(d.sources.length,1);
});

run('plain text files use actual FileReader with page breaks and reject invalid replacements',async t=>{
  const {w,q,click,upload,root}=mount(t);
  const raw='Page one\f<img src=x onerror="bad"> & 汉字';
  await upload(new w.File([raw],'source.txt'));
  assert.equal(q('source').value,'Page one');
  click('next');await wait(()=>q('source').value.startsWith('<'));
  assert.ok(q('source').readOnly);
  assert.equal(q('pageRef').value,'2');assert.equal(root.querySelectorAll('img[src=x]').length,0);
  for(const f of [new w.File([''],'blank.txt'),new w.File([Uint8Array.from([255,255])],'bad.txt'),
    new w.File(['a\0b'],'binary.txt'),new w.File(['x'],'index.html'),{name:'huge.txt',size:2097153}]){
    await upload(f);assert.ok(q('error').textContent);assert.equal(q('source').value,raw.split('\f')[1]);
  }
  click('prev');await wait(()=>q('source').value==='Page one');
});

run('PDF adapter supports scans, shows page order and closes every opened document',async t=>{
  const {w,q,click,upload,root}=mount(t,{zh:true});
  let closed=0;
  w.PaperPDF={open:async()=>({count:2,async page(n){
    return n===1?{text:'林地测量',preview:''}:{text:'',preview:'https://example.org/blocked.png'};
  },close(){closed++}})};
  await upload(new w.File(['%PDF-'],'scan.pdf'));
  assert.equal(q('source').value,'林地测量');
  click('next');await wait(()=>q('pageRef').value==='2');
  assert.match(root.textContent,/扫描|识别/);
  assert.equal(root.querySelectorAll('img[src]').length,0);
  await upload(new w.File(['%PDF-'],'second.pdf'));assert.equal(closed,1);
  click('cancel');assert.equal(closed,2);
});

run('one skill at a time, preserves numbered positions and unfilled sections',t=>{
  const {set,add,click,done}=mount(t,{skill:'writing',part:2});
  add('prompt','Discuss learning at home.');
  set('skill','speaking');set('part','2');add('card','Describe a visit.');
  add('follow','Who else visited?');
  set('skill','listening');set('part','3');set('target','questions');set('kind','form');
  add('questions','21. Name of place ___');
  click('missing');
  const d=done();
  assert.equal(d.paper.writing[0].prompt,'');
  assert.equal(d.paper.writing[1].prompt,'Discuss learning at home.');
  assert.equal(d.paper.speaking.card,'Describe a visit.');
  assert.equal(d.paper.speaking.follow[0],'Who else visited?');
  assert.equal(d.paper.listening[2].audio,'audio/part3.m4a');
  assert.equal(d.paper.listening[2].groups[0].items[0].n,21);
  assert.equal(d.missing.length,1);
  assert.equal('reading' in d.paper,false);
});

run('cancellation never mutates a previous draft or silently overwrites an existing key',t=>{
  const draft=blank();
  draft.paper.listening=[{title:'Old',groups:[{instruction:'Use words.',kind:'short',items:[{n:1,prompt:'Time?',key:['ten']}]}],audio:'audio/part1.m4a'}];
  const {click,set,q,cancelled}=mount(t,{skill:'listening',draft});
  set('target','keys');set('input','1. seven');click('review');
  assert.ok(q('apply').disabled);assert.match(q('preview').textContent,/ten/);
  click('confirmed');click('apply');click('cancel');
  assert.equal(cancelled(),false);click('discard');assert.ok(cancelled());
  assert.equal(draft.paper.listening[0].groups[0].items[0].key[0],'ten');
});

run('find selects numbered sections only, leaves ambiguous internal lines for human review',t=>{
  const {set,click,q,done}=mount(t);
  set('target','questions');set('kind','single');
  set('source','Heading\n1. First?\nUnnumbered option\n2. Second?\nPage footer');
  click('find');click('transfer');click('review');
  assert.equal(q('input').value,'1. First?\nUnnumbered option\n2. Second?');
  assert.ok(q('error').textContent);
  set('input','1. First?\n2. Second?');set('options','North\nSouth');click('review');click('apply');
  set('target','keys');set('source','Answer sheet\n1: A\n2: B\nPage footer');
  click('find');click('transfer');click('review');
  assert.ok(q('apply').disabled);click('confirmed');click('apply');
  const out=done(),group=out.paper.reading[0].groups[0];
  assert.equal(group.options.join(','),'North,South');
  assert.equal(group.items.map(item=>item.key[0]).join(','),'A,B');
  assert.equal(group.items.map(item=>item.prompt).join(','),'First?,Second?');
});

run('retains staged page on navigation, uses active page for next selection, drops no labelled paragraph',async t=>{
  const draft=blank();
  draft.paper.reading=[{paragraphs:[{text:''}]},{paragraphs:[{label:'A'}]}];
  const {w,upload,click,q,set,add,done}=mount(t,{draft});
  await upload(new w.File(['Old town\fNew town'],'private-name.txt'));
  set('pageRef','v');click('transfer');click('next');
  await wait(()=>q('source').value==='New town');
  assert.equal(q('pageRef').value,'v');
  click('review');click('apply');
  assert.equal(q('pageRef').value,'2');
  set('part','2');add('passage','New town');
  const out=done();
  assert.equal(out.sources.map(s=>s.page).join(','),'v,2');
  assert.ok(!JSON.stringify(out).includes('private-name'));
  assert.equal(out.paper.reading[0].paragraphs.length,1);
  assert.equal(out.paper.reading[1].paragraphs[0].label,'A');
  assert.equal(out.paper.reading[1].paragraphs[1].text,'New town');
});

run('rejection is atomic at source, size, page, number and input limits',async t=>{
  const draft=blank();
  draft.sources=Array.from({length:511},()=>({ref:'reading.part1',page:'1',note:''}));
  const {w,upload,click,q,set,add,done}=mount(t,{draft});
  for(const text of ['new\f'.repeat(200)+'end','x'.repeat(60001)]){
    await upload(new w.File([text],'large.txt'));
    assert.ok(q('error').textContent);assert.equal(q('source').value,'');
  }
  set('target','questions');set('kind','short');
  for(const text of ['1. First\n2. Second','1. First\n3. Third','1.5 metres','1. '+'x'.repeat(3001)]){
    set('input',text);click('review');assert.ok(q('error').textContent);assert.ok(q('done').disabled);
  }
  add('questions','1. One');
  set('skill','listening');set('part','3');set('target','questions');set('kind','short');
  set('input','1. Wrong part');click('review');assert.match(q('error').textContent,/Listening/);
  click('clear');
  const out=done();
  assert.equal(out.sources.length,512);assert.ok(!out.paper.listening);assert.equal(out.paper.reading[0].groups.length,1);
});

run('failed replacement and unmount close in-flight and active PDF readers exactly once',async t=>{
  const {w,q,root,upload}=mount(t);
  const closed=[];let release,ready;
  w.PaperPDF={open:async file=>({count:1,async page(){
    if(file.name==='error.pdf')throw Object.assign(Error('do not expose raw document text'),{code:'TEXT'});
    if(file.name==='pending.pdf')await new Promise(resolve=>{ready=true;release=resolve});
    return {text:'Safe text',preview:''};
  },close(){closed.push(file.name)}})};
  const pdf=name=>new w.File(['%PDF-'],name);
  await upload(pdf('active.pdf'));await upload(pdf('error.pdf'));
  assert.equal(q('source').value,'Safe text');
  assert.match(q('error').textContent,/60,000/);
  assert.deepEqual(closed,['error.pdf']);
  Object.defineProperty(q('file'),'files',{configurable:true,value:[pdf('pending.pdf')]});
  q('file').dispatchEvent(new w.Event('change',{bubbles:true}));
  await wait(()=>ready);root.remove();await wait(()=>closed.length===3);
  release();await new Promise(r=>setTimeout(r,5));
  assert.deepEqual(closed,['error.pdf','active.pdf','pending.pdf']);
});

run('browser paste stops at length limit without truncating a response',t=>{
  const {w,q,set}=mount(t);
  set('input','Keep this answer');
  const paste=new w.Event('paste',{bubbles:true,cancelable:true});
  Object.defineProperty(paste,'clipboardData',{value:{getData:()=> 'x'.repeat(60001)}});
  q('input').dispatchEvent(paste);
  assert.ok(paste.defaultPrevented);assert.equal(q('input').value,'Keep this answer');
  assert.match(q('error').textContent,/60000/);
});

run('a terminated PDF worker keeps the last good page, with recovery by reopening',async t=>{
  const {w,q,click,upload}=mount(t);
  let closed=0;
  w.PaperPDF={open:async()=>({count:2,async page(n){
    if(n===2)throw Object.assign(Error(),{code:'TEXT'});
    return {text:'Last good page',preview:''};
  },close(){closed++}})};
  await upload(new w.File(['%PDF-'],'large.pdf'));
  click('next');await wait(()=>!q('file').disabled);
  assert.match(q('error').textContent,/reopen/);
  assert.ok(q('page').disabled&&q('next').disabled&&q('source').readOnly);
  assert.equal(q('source').value,'Last good page');assert.equal(q('pageRef').value,'1');
  await upload(new w.File(['line 1\fline 2'],'split.txt'));
  assert.equal(closed,1);assert.ok(!q('next').disabled);
  click('next');await wait(()=>q('source').value==='line 2');
});

run('invalid excerpts can be corrected without losing earlier work',t=>{
  const {q,set,click,add,done}=mount(t,{zh:true});
  add('passage','Safe opening paragraph.');
  const denied='River notes www.example.org';
  set('input',denied);click('review');
  assert.match(q('error').textContent,/纯文本/);
  assert.equal(q('input').value,denied);
  assert.ok(q('apply').disabled);
  click('clear');add('passage','Follow-up study.');
  const draft=JSON.stringify(done());
  assert.match(draft,/Safe opening paragraph/);
  assert.match(draft,/Follow-up study/);
  assert.doesNotMatch(draft,/example\.org/);
});
