'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {execFileSync} = require('node:child_process');
require('../web/core.js');
require('../web/drafts.js');
require('../web/listening.js');
require('../web/reading.js');
require('../web/speaking.js');
require('../web/authoring.js');
const {Authoring,Core,Drafts} = globalThis;
const dir = path.join(__dirname,'../docs/authoring');
const read = name => fs.readFileSync(path.join(dir,name),'utf8').replace(/\r\n/g,'\n');
const download = name => JSON.parse(read(name));
const samples = ['single','full'];
const slots = [1,2,3,4].map(n=>'audio/part'+n+'.m4a');

test('all five authoring downloads match the UI without an input paper or network',()=>{
  execFileSync(process.execPath,[path.resolve(__dirname,'../tools/authoring-examples.cjs'),'--check']);
  for (const scope of samples) assert.deepEqual(download('example-'+scope+'.json'),Authoring.example(scope));
  assert.deepEqual(download('oirp-draft-v1.schema.json'),Authoring.schema);
  assert.equal(read('prompt.en.txt'),Authoring.prompt('en')+'\n');
  assert.equal(read('prompt.zh-CN.txt'),Authoring.prompt('zh')+'\n');
});

test('both language sections link to the same five authoring downloads',()=>{
  const guide=fs.readFileSync(path.resolve(dir,'../authoring.md'),'utf8');
  const sections=guide.split('<a id=').slice(1);
  assert.equal(sections.length,2);
  for (const section of sections) {
    const linked=[...section.matchAll(/\]\(authoring\/([^)]+)\)/g)].map(m=>m[1]).sort();
    assert.deepEqual(linked,['example-full.json','example-single.json','oirp-draft-v1.schema.json','prompt.en.txt','prompt.zh-CN.txt']);
    for (const name of linked) assert(read(name).length>0);
  }
});

test('both prompts contain usable draft syntax, slot names, all kinds and safety instructions',()=>{
  const kinds = Authoring.schema.$defs.group.properties.kind.enum.filter(Boolean);
  assert.equal(kinds.length,19);
  assert.deepEqual(kinds,Core.fields.kinds);
  for (const lang of ['en','zh']) {
    const p=Authoring.prompt(lang);
    const minimal=JSON.parse(p.split('\n').find(line=>line.startsWith('{"format"')));
    assert.deepEqual(Drafts.parse(minimal),Drafts.blank());
    for (const s of [...slots,...kinds,'image:shortId','base64','reading.7.key','NOT GIVEN','General Training','UTF-8']) {
      assert(p.includes(s),lang+' missing '+s);
    }
    assert.doesNotMatch(p,/https?:|data:audio|data:image/iu);
  }
  assert.match(Authoring.prompt('en'),/Do not solve/);
  assert.match(Authoring.prompt('zh'),/不要解题/);
  assert.throws(()=>Authoring.prompt('unsupported'),RangeError);
  assert.throws(()=>Authoring.example('unsupported'),RangeError);
});

test('PDF and scan guidance is self-contained, with a language-specific text pack and exact schema',()=>{
  const instructions={
    en:['original PDF','scans','OCR','multi-column','answer sheet','printed page','merged cells','Do not forward','screenshots','do not guess','independently','missing','audio'],
    zh:['原始 PDF','扫描页','OCR','多栏','答题卡','印刷页码','合并单元格','不要转交','截图','绝不猜题','独立重读','missing','音频']
  };
  for(const [language,terms] of Object.entries(instructions)){
    const plain=Authoring.prompt(language),packed=Authoring.pack(language);
    for(const phrase of terms)assert.ok(plain.toLowerCase().includes(phrase.toLowerCase()),phrase);
    assert.ok(packed.startsWith(plain+'\n\n'));
    assert.deepEqual(JSON.parse(packed.trim().split('\n').at(-1)),download('oirp-draft-v1.schema.json'));
    assert.doesNotMatch(packed,/The Lending Shed|Westford|data:(?:audio|image)\//);
  }
  assert.throws(()=>Authoring.pack('unknown'),RangeError);
});

test('copying a prompt or writing example never reads storage, runtime settings or submitted answers',()=>{
  const sandbox={};
  for (const key of ['localStorage','sessionStorage','document','fetch','navigator','history','answers','settings','paper']) {
    Object.defineProperty(sandbox,key,{get(){throw new Error('Unexpected access to '+key);}});
  }
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../web/authoring.js'),'utf8'),sandbox);
  for (const lang of ['en','zh']) assert.equal(sandbox.Authoring.prompt(lang),Authoring.prompt(lang));
  for (const lang of ['en','zh'])assert.equal(sandbox.Authoring.pack(lang),Authoring.pack(lang));
  assert.equal(JSON.stringify(sandbox.Authoring.example('single')),JSON.stringify(Authoring.example('single')));
  assert.throws(()=>sandbox.Authoring.example('full'),/built-in papers/);
  assert.throws(()=>{Authoring.schema.$defs.paper.properties.title.maxLength=900;},TypeError);
});

test('standalone General Training writing has two usable tasks without fabricated extra skills',()=>{
  const d=Drafts.parse(Authoring.example('single'));
  assert.deepEqual(d.paper.writing.map(task=>task.min),[150,250]);
  assert.equal(d.paper.track,'General Training');
  assert.deepEqual(d.sources.map(s=>s.ref),['writing.1','writing.2']);
  assert.deepEqual(Drafts.inspect(d),{skills:['writing'],issues:[],complete:false});
  assert.throws(()=>Core.validate(d.paper),/listening/);
});

test('full draft preserves original keys, numbering and source references, without an embedded track',()=>{
  const d=Drafts.parse(download('example-full.json'));
  assert.equal(d.paper.track,'Academic');
  assert.deepEqual(d.paper.listening.map(p=>p.audio),slots);
  assert.deepEqual(d.paper.reading,globalThis.READING);
  assert.deepEqual(d.paper.writing,globalThis.WRITING);
  assert.deepEqual(d.paper.speaking,globalThis.Speaking.paper);
  assert.deepEqual(d.paper.listening.map(p=>p.groups),globalThis.LISTENING.map(p=>p.groups));
  for (const skill of ['listening','reading']) {
    const qs=d.paper[skill].flatMap(part=>part.groups.flatMap(g=>g.items));
    assert.deepEqual(qs.map(q=>q.n),Array.from({length:40},(_,i)=>i+1));
    const refs=new Set(d.sources.map(s=>s.ref));
    for (const q of qs) {
      assert(refs.has(skill+'.'+q.n));
      assert(refs.has(skill+'.'+q.n+'.key'));
    }
  }
  assert.doesNotMatch(JSON.stringify(d),/base64,|data:(?:image|audio)|https?:\/\//i);
  assert.equal(Core.validate(d.paper,true),d.paper);
  assert.throws(()=>Core.validate(d.paper),/audio/);
  const review=Drafts.inspect(d);
  assert.equal(review.complete,false);
  assert.deepEqual(review.skills,['reading','writing','speaking']);
  assert.equal(d.missing.length,4);
  for (const [i,slot] of slots.entries()) {
    assert.equal(d.paper.listening[i].audio,slot);
    assert(d.missing[i].startsWith('listening.part'+(i+1)+' '));
    assert(review.issues.some(x=>x.path==='listening['+i+'].audio'));
  }
  d.missing.length=0;
  assert.equal(Drafts.inspect(d).complete,false);
  const fresh=Authoring.example('full');
  fresh.paper.reading[0].groups[0].items[0].key.length=0;
  assert.deepEqual(Authoring.example('full'),download('example-full.json'));
});

test('unknown fields, active content, wrong media slots and unsupported types fail in the local reader',()=>{
  for (const mutate of [
    d=>d.version='1', d=>delete d.sources, d=>d.approved=true, d=>d.paper.id='constructor',
    d=>d.paper.listening[0].audio=slots[1], d=>d.paper.listening[0].audio='../file.wav',
    d=>d.paper.writing[0].prompt='<b>markup</b>', d=>d.sources[0].note='https://invalid.example',
    d=>d.paper.reading[0].groups[0].kind='other', d=>d.paper.reading[0].groups[0].items[0].key=[1]
  ]) {
    const d=Authoring.example('full');
    mutate(d);
    assert.throws(()=>Drafts.parse(d),String(mutate));
  }
});

test('missing answer, explicit image slot and uncertain text stay unresolved after import',()=>{
  const d=Authoring.example('full');
  d.paper.reading[0].groups[0].items[0].key=[];
  d.paper.writing[0].figure='image:westford';
  d.paper.speaking.card='';
  d.missing.push('reading.1.key — no matching key','writing.1 — pair image:westford','speaking.2 — illegible');
  const parsed=Drafts.parse(JSON.parse(JSON.stringify(d)));
  assert.deepEqual(parsed,d);
  assert.deepEqual(Drafts.inspect(parsed).skills,[]);
  assert.throws(()=>Core.validate(parsed.paper,true),/key/);
});

// Optional, test-only. Never load a schema implementation in the app.
let Ajv;
try { Ajv=require('ajv/dist/2020'); }
catch (error) {
  if (error.code!=='MODULE_NOT_FOUND' || !error.message.startsWith("Cannot find module 'ajv/dist/2020'")) throw error;
}
test('JSON Schema 2020-12 accepts both examples and partial text, rejects invalid AI output',
  {skip:!Ajv && 'Use Ajv 8 in the test environment for an independent schema check'},()=>{
    // A partial paper can have fewer entries than the four listening slots.
    const ajv=new Ajv({strict:true,strictTuples:false});
    const valid=ajv.compile(download('oirp-draft-v1.schema.json'));
    for (const scope of samples) assert(valid(Authoring.example(scope)),JSON.stringify(valid.errors));
    const partial=Drafts.blank();
    for (const kind of Core.fields.kinds) {
      partial.paper.reading=[{groups:[{kind,items:[{n:null,prompt:'',key:[]}]}]}];
      assert(valid(partial),kind+' '+JSON.stringify(valid.errors));
      assert.deepEqual(Drafts.parse(partial),partial);
    }
    partial.paper.writing=[{}, {min:250,prompt:'A supplied fragment.'}];
    partial.paper.reading=[{groups:[{kind:'select',items:[{n:12,key:[],prompt:'Which?',options:['One','Two']}]}]}];
    partial.paper.listening=[{audio:slots[0]}];
    partial.paper.writing[0].figure='image:chart_1';
    partial.missing=['reading.12.key — check the answer page'];
    assert(valid(partial),JSON.stringify(valid.errors));
    assert.deepEqual(Drafts.parse(partial),partial);
    for (const change of [
      d=>delete d.missing, d=>delete d.sources[0].page,d=>d.paper.title='T'.repeat(301),
      d=>d.format='paper',d=>d.paper.track='GT',d=>d.paper.reviewer=true,d=>d.paper.id='toString',
      d=>d.paper.writing[0].min=250,d=>d.paper.writing[0].chart.series[0].values[0]='4',
      d=>d.paper.listening[2].audio=slots[1],d=>d.paper.listening[0].audio='data:audio/wav;base64,AAAA',
      d=>d.paper.writing[1].figure='data:image/png;base64,AAAA', d=>d.paper.writing[1].figure='image:../download',
      d=>d.paper.writing[1].figure='image:'+'z'.repeat(65),d=>d.paper.writing[1].figure=' image:wrong',d=>d.sources[0].note='FiLe:///tmp/example',
      d=>d.sources[0].page=2, d=>d.missing=['attach audio/part1.m4a'], d=>d.sources[0].note='\u0082',
      d=>d.missing=['www.invalid.example'],d=>d.sources[0].note='/tmp/file',
      d=>d.sources[0].ref='..\\notes',d=>d.sources[0].note='<<!-- text -->',d=>d.sources[0].note='<script>untrusted</script>',
      d=>d.paper.writing[1].prompt='https://invalid.example',d=>d.missing=['\u202Ehidden'],
      d=>d.paper.reading[0].groups[0].items[0].key=['YES'],d=>d.paper.reading[0].groups[0].items[0].n=41,
      d=>d.paper.reading[0].groups[0].items[0].prompt='___ and ___',
      d=>d.paper.reading[0].groups[0].kind='invented',d=>d.paper.reading[0].groups[0].options=['a','b'],
      d=>d.paper.speaking.extra=true,d=>d.sources=Array(513).fill(d.sources[0])
    ]) {
      const d=Authoring.example('full');
      change(d);
      assert.equal(valid(d),false,String(change));
    }
  });
