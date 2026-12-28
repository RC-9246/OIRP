'use strict';
const { test }=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
let JSDOM;
try { ({JSDOM}=require('jsdom')); }
catch (e) { if (e.code!=='MODULE_NOT_FOUND'||!e.message.startsWith("Cannot find module 'jsdom'")) throw e; }
const domTest=(name,fn)=>test(name,{skip:!JSDOM&&'install jsdom for editor checks'},fn);
const code=file=>fs.readFileSync(path.join(__dirname,'../web/'+file+'.js'),'utf8');
const tick=()=>new Promise(r=>setImmediate(r));
function setup(t,{zh=false,original=false,onSave,sourceDesk,media,draft}={}){
  const {window:w}=new JSDOM('<main></main>',{runScripts:'outside-only'});
  t.after(()=>w.close());
  for(const file of ['core','drafts','ui','editor']) w.eval(code(file));
  if(original){
    for(const file of ['listening','reading','speaking']) w.eval(code(file));
    draft={version:1,id:'harbour-01',title:'Harbour',track:'Academic',listening:w.LISTENING,reading:w.READING,writing:w.WRITING,speaking:w.Speaking.paper};
  }
  const root=w.document.querySelector('main');
  const input=w.Drafts.parse(draft||w.Drafts.blank());
  const saved=[],cancelled=[];
  w.PaperMedia=media;
  w.SourceDesk=sourceDesk;
  const editor=w.PaperEditor.open({root,draft:input,tr:(en,cn)=>zh?cn:en,
    onSave: onSave||(async d=>saved.push(d)),onCancel:()=>cancelled.push(true)});
  const all=s=>[...root.querySelectorAll(s)],el=(s,n=0)=>{const element=all(s)[n];assert.ok(element,'missing '+s+' @'+n);return element};
  const field=(name,n=0)=>el('[data-ed-field="'+name+'"]',n);
  const tab=name=>el('[data-ed-tab="'+name+'"]').click();
  const action=(name,index=0)=>{const btn=el('[data-ed-action="'+name+'"]',index);assert.ok(!btn.disabled,name);btn.click()};
  const fill=(name,value,index=0)=>{
    const f=field(name,index);f.value=value;f.dispatchEvent(new w.Event(f.tagName==='SELECT'?'change':'input',{bubbles:true}));
  };
  return {w,root,editor,saved,input,cancelled,all,el,field,tab,action,fill};
}

domTest('new writing paper, local source references and editable chart retain exact values',async t=>{
  const {w,input,editor,saved,action,tab,fill,field}=setup(t,{zh:true});
  fill('title','Bridge survey');fill('id','local-1');fill('track','General Training');
  tab('writing'); action('add-skill');fill('prompt','Write a letter to the survey team.');
  action('add-chart');fill('chart-title','River survey');fill('unit','%');
  fill('chart-label','Winter');fill('series-name','On foot');fill('chart-value','-0.25');
  action('add-label');fill('chart-label','Spring',1);fill('chart-value','33.75',1);
  action('part',1);fill('prompt','Discuss both points of view.');
  tab('sources');action('add-source');fill('ref','writing.1');fill('page','2');fill('note','Local worksheet');
  action('add-missing');fill('missing','Check the chart scale');
  tab('writing');action('part',0);assert.equal(field('prompt').value,'Write a letter to the survey team.');
  assert.equal(editor.isDirty(),true);action('save');await tick();
  assert.equal(saved.length,1);assert.equal(saved[0].paper.writing.length,2);
  assert.deepEqual([...saved[0].paper.writing[0].chart.series[0].values],[-.25,33.75]);
  assert.equal(saved[0].paper.writing[1].min,250);
  assert.equal(saved[0].sources[0].page,'2');assert.equal(saved[0].missing.length,1);
  w.Core.validateSkill(saved[0].paper,'writing');assert.equal(input.paper.title,'');assert.equal(input.paper.writing,undefined);
  assert.equal(editor.isDirty(),false);
});
domTest('nineteen question types, keyed answers, source labels and manual numbering',async t=>{
  const {saved,el,action,fill,tab,field}=setup(t);
  fill('title','Short exercise');fill('id','reading-local');tab('reading');action('add-skill');
  fill('part-title','Weekend tickets');fill('paragraph','Tickets are valid on Saturday only.');
  action('add-group');assert.equal([...field('kind').options].filter(o=>o.value).length,19);
  fill('kind','tfng');fill('instruction','Choose the correct answer.');action('add-question');
  fill('prompt','Tickets can be used on Sunday.');fill('n','3');fill('key','FALSE');
  action('add-question');fill('prompt','Tickets are valid for children.',1);
  assert.equal(field('key',1).value,'');
  fill('key','NOT GIVEN',1);
  action('renumber');action('confirm');await tick();
  assert.equal(field('n').value,'1');
  action('add-group');fill('kind','short');fill('instruction','One word only.');fill('limit','1');
  action('add-question');fill('prompt','On which day are tickets valid?');fill('key','Saturday\nSat');
  action('save');await tick();
  assert.equal(saved.length,1);
  const groups=saved[0].paper.reading[0].groups;
  assert.equal(groups[0].items[0].n,1);
  assert.deepEqual([...groups[0].items[1].key],['NOT GIVEN']);
  assert.deepEqual([...groups[1].items[0].key],['Saturday','Sat']);
  assert.equal(el('[data-ed-tab="reading"]').getAttribute('aria-pressed'),'true');
});
domTest('renumber swaps question and key references once, preserving printed page notes and gap explanations',async t=>{
  const items=[{n:2,row:['Boatyard','___'],key:['salt']},{n:3,row:['Garden','___'],key:[]}];
  const groups=[{kind:'short',items:[{n:1}]},{kind:'table',columns:['Site','Material'],items}];
  const fixed=['reading.part1','reading.part1.title','reading.30.key','reading.3.key.extra','reading.2 note',
    'listening.3.key','speaking.intro.2','writing.2','image:map'];
  const refs=['reading.2','reading.2.key','reading.3','reading.3.key','reading.3.key',...fixed];
  const sources=refs.map((ref,i)=>({ref,page:String(i+1),note:'Printed as '+ref}));
  const prose=['Check reading.3.key','image:map — see reading.3','reading.2 is printed on page 3',
    'reading.3.key.extra — query','reading.30.key — check','listening.3.key — check'];
  const draft={format:'oirp-draft',version:1,paper:{version:1,id:'garden',title:'Garden',track:'Academic',
    reading:[{groups}]},sources,missing:['reading.3.key — page 3, reading.3.key','reading.2: check row 2','reading.2.key',...prose]};
  const {saved,action,tab,el}=setup(t,{draft});
  tab('reading');action('group',1);action('move-question',1);action('renumber');action('confirm');await tick();
  action('save');await tick();
  const out=JSON.parse(JSON.stringify(saved[0]));
  assert.deepEqual(out.paper.reading[0].groups[1].items,[{...items[1],n:2},{...items[0],n:3}]);
  const expected=['reading.3','reading.3.key','reading.2','reading.2.key','reading.2.key',...fixed];
  assert.deepEqual(out.sources,sources.map((src,i)=>({...src,ref:expected[i]})));
  assert.deepEqual(out.missing,['reading.2.key — page 3, reading.3.key','reading.3: check row 2','reading.3.key',...prose]);
  assert.match(el('.pe-item .pe-note').textContent,/reading\.2\.key · 4 · Printed as reading\.3\.key/);
});
domTest('renumber leaves duplicate old numbers unresolved across parts and remaps unique listening gaps',async t=>{
  const listening=[[7],[7,1]].map(numbers=>({groups:[{kind:'note',items:numbers.map(n=>({n}))}]}));
  const refs=['listening.7','listening.7.key','listening.1','listening.1.key','listening.part1','reading.1'];
  const draft={format:'oirp-draft',version:1,paper:{version:1,id:'sound',title:'Sound',track:'Academic',listening},
    sources:refs.map(ref=>({ref,page:'1',note:''})),missing:refs.map(ref=>ref+'：原稿待核对')};
  const {saved,action,tab}=setup(t,{zh:true,draft});
  tab('listening');action('renumber');action('confirm');await tick();action('save');await tick();
  const out=JSON.parse(JSON.stringify(saved[0]));
  const expected=['listening.7','listening.7.key','listening.3','listening.3.key','listening.part1','reading.1'];
  assert.deepEqual(out.sources.map(src=>src.ref),expected);
  assert.deepEqual(out.missing,expected.map(ref=>ref+'：原稿待核对'));
});
domTest('confirmed cancel and rejected save preserve draft without changing original',async t=>{
  const {editor,input,cancelled,action,field,fill,root}=setup(t,{onSave:async()=>{throw Error('Disk full')}});
  fill('title','Working copy');action('save');await tick();
  assert.match(root.textContent,/Disk full/);assert.equal(editor.isDirty(),true);
  action('cancel');action('keep');await tick();
  assert.equal(cancelled.length,0);assert.equal(field('title').value,'Working copy');assert.equal(input.paper.title,'');
  action('cancel');action('confirm');await tick();assert.equal(cancelled.length,1);
});
domTest('opening an original complete template and visiting all views does not rewrite answers',async t=>{
  const {input,saved,action,tab,field}=setup(t,{original:true});
  for(const name of ['listening','reading','writing','speaking','sources','paper'])tab(name);
  assert.equal(field('title').value,'Harbour');action('save');await tick();
  assert.deepEqual(JSON.parse(JSON.stringify(saved[0])),JSON.parse(JSON.stringify(input)));
});
domTest('source desk cancellation discards its clone and accepted edits stay editable',async t=>{
  let entry;
  const {action,tab,fill,field,saved}=setup(t,{sourceDesk:{open(o){entry=o}}});
  fill('title','Practice');fill('id','local-2');
  action('source');entry.draft.paper.title='Discard';entry.onCancel();
  assert.equal(field('title').value,'Practice');tab('speaking');action('add-skill');
  action('source');assert.equal(entry.skill,'speaking');
  entry.draft.paper.speaking.card='Describe a local journey.';entry.onDone(entry.draft);
  assert.equal(field('card').value,'Describe a local journey.');
  fill('intro','Where do you live?\nHow long have you lived there?');
  fill('follow','Would you go back?');fill('discussion','What makes a city walkable?');
  action('save');await tick();assert.equal(saved[0].paper.speaking.intro.length,2);
});

domTest('local WAV replacement and swapping preserve pairings and never make placeholder requests',async t=>{
  const data='data:audio/wav;base64,'+Buffer.from('RIFF....WAVE....................').toString('base64');
  let fail=false;
  const media={async read(_file,kind){
    assert.equal(kind,'audio');
    if(fail)throw Error('Invalid audio');
    return {data,duration:2};
  }};
  const {w,tab,action,fill,all,el,saved,field}=setup(t,{media});
  const file=async()=>{
    const picker=el('[data-ed-file="audio"]');
    Object.defineProperty(picker,'files',{value:[new w.File(['synthetic'],'a.wav')]});
    picker.dispatchEvent(new w.Event('change'));await tick();
  };
  tab('listening');action('add-skill');fill('audio-reference','audio/part1.wav');
  assert.equal(all('audio').length,0);
  action('part',1);await file();assert.equal(el('audio').getAttribute('src'),data);
  fail=true;await file();assert.equal(el('audio').getAttribute('src'),data);
  assert.match(el('.pe-drop [role="alert"]').textContent,/Invalid audio/);
  fill('swap-audio','0');action('confirm');await tick();
  assert.equal(field('audio-reference').value,'audio/part2.wav');assert.equal(all('audio').length,0);
  action('save');await tick();
  assert.equal(saved[0].paper.listening[0].audio,data);assert.equal(saved[0].paper.listening[1].audio,'audio/part2.wav');
});
domTest('review focuses the affected field and preserves author-provided notes in Chinese UI',async t=>{
  const {w,tab,action,fill,all,field,root}=setup(t,{zh:true});
  fill('id','reading-1');fill('title','Workshop');
  tab('reading');action('add-skill');action('part',1);action('add-group');fill('kind','single');
  fill('options','North\nSouth');action('add-question');fill('prompt','Which end?');
  tab('sources');action('add-missing');fill('missing','Add text.');
  action('check');
  assert.match(root.textContent,/待核对/);assert.match(root.textContent,/Add text\./);
  const jump=all('[data-ed-action="jump"]').find(b=>b.textContent.includes('reading[1].groups[0].items[0].key'));
  assert.ok(jump);jump.click();
  assert.equal(w.document.activeElement,field('key'));
  assert.equal(field('key').value,'');fill('key','B');
  fill('options','North\nSouth\nSouthwest');
  assert.equal(field('key').value,'B');
  assert.equal(field('key').options.length,4);
});
domTest('invalid plain text never turns into markup or persistent data, shortcut save is single-flight',async t=>{
  let calls=0,finish;
  const {w,action,fill,all,root,editor}=setup(t,{onSave:()=>{calls++;return new Promise(r=>finish=r)}});
  fill('title','<img src=x>');action('save');await tick();
  assert.equal(calls,0);assert.equal(all('img').length,0);assert.equal(editor.isDirty(),true);
  fill('title','Original paper');
  const save=()=>root.querySelector('.pe').dispatchEvent(new w.KeyboardEvent('keydown',{key:'s',metaKey:true,cancelable:true}));
  save();save();assert.equal(calls,1);assert.equal(await editor.requestClose(),false);
  finish();await tick();assert.equal(editor.isDirty(),false);
  editor.destroy();assert.equal(root.childElementCount,0);
  assert.equal(w.dispatchEvent(new w.Event('beforeunload',{cancelable:true})),true);
});
domTest('table cells, multi-answer questions and sparse imported parts round trip without guessed keys',async t=>{
  const draft={format:'oirp-draft',version:1,paper:{version:1,id:'draft-2',title:'Festival',track:'Academic',
    reading:[{title:'Tent sites',groups:[{kind:'table',figure:'image:map',items:[{n:1}]}]}]},sources:[],missing:[]};
  const {saved,action,fill,tab,field,all,w}=setup(t,{draft});
  tab('reading');assert.equal(all('img').length,0);
  fill('columns','Place\nDay');field('columns').dispatchEvent(new w.Event('change',{bubbles:true}));
  fill('row','Hill\n___');fill('prompt','On which day?');fill('key','Monday');
  action('add-group');fill('kind','multi');fill('options','Torch\nCup\nApron');fill('pick','2');
  action('add-question');fill('key','A');action('add-question');assert.equal(field('key',1).value,'');fill('key','C',1);
  action('add-part');fill('part-title','Other sites');action('save');await tick();
  const [part,next]=saved[0].paper.reading;
  assert.equal(next.title,'Other sites');
  assert.deepEqual([...part.groups[0].items[0].row],['Hill','___']);
  assert.equal(part.groups[0].figure,'image:map');
  assert.equal(part.groups[1].pick,2);assert.equal(part.groups[1].items[1].key[0],'C');
});
domTest('all v1 question families expose editable answer fields with correct choice codes',async t=>{
  const textTypes=['form','note','table','flow','summary','sentence','short','diagram','map'];
  const bankTypes=['single','multi','headings','information','features','endings','matching','select'];
  const groups=[...textTypes,...bankTypes,'tfng','ynng'].map((kind,i)=>({
    kind,items:[{n:i+1,prompt:'Field '+(i+1),key:[]}],
    ...(bankTypes.includes(kind)?{options:['Hill','Pond']}:{}),
    ...(kind==='multi'?{pick:2}:{}),
    ...(kind==='table'?{columns:['Name','Place']}:{}),
  }));
  const draft={format:'oirp-draft',version:1,paper:{version:1,id:'original-3',title:'Landscape',track:'Academic',
    reading:[{title:'Routes',groups}]},sources:[],missing:[]};
  const {action,fill,tab,field,saved}=setup(t,{draft});
  tab('reading');
  for (const [index,g] of groups.entries()){
    action('group',index);
    assert.equal(field('kind').value,g.kind);
    const key=field('key');assert.equal(key.value,'');
    if(textTypes.includes(g.kind)){assert.equal(key.tagName,'TEXTAREA');fill('key','valley');continue}
    const codes={headings:['i','ii'],tfng:['TRUE','FALSE','NOT GIVEN'],ynng:['YES','NO','NOT GIVEN']}[g.kind]||['A','B'];
    assert.deepEqual([...key.options].slice(1).map(o=>o.value),codes);
    fill('key',codes[1]);
  }
  action('save');await tick();
  assert.equal(saved[0].paper.reading[0].groups.filter(g=>g.items[0].key.length===1).length,19);
});
domTest('a host dismount releases dirty state protection and cancels stale source callbacks',async t=>{
  let source;
  const {editor,root,w,fill,action}=setup(t,{sourceDesk:{open(o){source=o}}});
  fill('title','Unfinished');action('source');
  const unload=()=>w.dispatchEvent(new w.Event('beforeunload',{cancelable:true}));
  assert.equal(unload(),false);
  root.replaceChildren('Library');await tick();
  source.onDone(source.draft);assert.equal(root.textContent,'Library');
  assert.equal(unload(),true);assert.equal(await editor.requestClose(),false);
});
