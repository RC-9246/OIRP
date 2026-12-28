'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
for (const module of ['core','drafts','listening','reading','speaking','bellhaven']) require('../web/'+module+'.js');
const {Core,Drafts,LISTENING,READING,WRITING,Speaking,Bellhaven}=globalThis;
const {parse,inspect,blank}=Drafts;
const names=['listening','reading','writing','speaking'];
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const meta={version:1,id:'test-1',title:'Original sample',track:'Academic'};
const partial=sections=>({...blank(),paper:{...meta,...sections}});
const template=()=>structuredClone({...meta,listening:LISTENING,reading:READING,writing:WRITING,speaking:Speaking.paper});

// Generated PCM with distinct sample data for the four media slots. The
// validator only checks the container. Device playback is a separate gate.
function wav(i) {
  const b=Buffer.alloc(364);
  b.write('RIFF'); b.writeUInt32LE(b.length-8,4); b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22);
  b.writeUInt32LE(16000,24); b.writeUInt32LE(32000,28);
  b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write('data',36);
  b.writeUInt32LE(b.length-44,40); b.writeInt16LE(i,44);
  return 'data:audio/wav;base64,'+b.toString('base64');
}
function embed(paper) {
  paper.listening.forEach((part,i)=>{part.audio=wav(i);});
  return paper;
}

test('a fresh blank draft is editable, cannot run and contains no default answers',()=>{
  const d=blank();
  assert.deepEqual(d,{format:'oirp-draft',version:1,
    paper:{version:1,id:'',title:'',track:'Academic'},sources:[],missing:[]});
  assert.deepEqual(parse(d),d);
  assert.deepEqual(inspect(d).skills,[]);
  assert.equal(inspect(d).complete,false);
  d.sources.push({ref:'reading.1',page:'2',note:'Source title'});
  d.paper.id='separate';
  assert.equal(blank().sources.length,0);
  assert.equal(blank().paper.id,'');
});

test('Academic and GT v1 CLI templates require all four recordings before strict admission',()=>{
  for (const p of [template(),Bellhaven(template())]) {
    const d=parse(p);
    assert.deepEqual(d.paper,p);
    const result=inspect(d);
    assert.equal(result.complete,false);
    assert.deepEqual(result.skills,names.slice(1));
    assert.deepEqual(result.issues.map(x=>x.path),[0,1,2,3].map(i=>'listening['+i+'].audio'));
    assert.throws(()=>Core.validateSkill(p,'listening',true),/audio/);
    assert.throws(()=>Core.validate(p),/audio/);
    p.listening.forEach((part,i)=>{part.audio='audio/part'+(i+1)+'.wav';});
    assert.deepEqual(inspect(parse(p)).skills,names.slice(1));
    embed(p);
    p.writing[0].figure=png;
    const ready={skills:names,issues:[],complete:true};
    assert.deepEqual(inspect(p),ready);
    assert.deepEqual(inspect(parse(p)),ready);
    assert.equal(Core.validate(p),p);
    const saved=JSON.stringify(parse(p));
    assert.deepEqual(parse(JSON.parse(saved)).paper,p);
  }
});

test('single-skill validation enforces the strict rules on the selected skill and metadata only',()=>{
  const p=embed(template());
  for (const name of names) {
    const d=partial({[name]:p[name]});
    assert.equal(Core.validateSkill(d.paper,name),d.paper);
    assert.deepEqual(inspect(d),{skills:[name],issues:[],complete:false});
    assert.throws(()=>Core.validate(d.paper));
    assert.throws(()=>parse(d.paper));
    d.paper.title='';
    assert.throws(()=>Core.validateSkill(d.paper,name),/title/);
    assert.deepEqual(inspect(d).skills,[]);
  }
  const bad=partial({reading:p.reading,writing:[{prompt:'',min:150}]});
  assert.equal(Core.validateSkill(bad.paper,'reading'),bad.paper);
  assert.throws(()=>Core.validateSkill(bad.paper,'writing'),/writing/);
  assert.deepEqual(inspect(bad).skills,['reading']);
  for (const name of ['constructor','score','__proto__','unknown',null,{},1]) {
    assert.throws(()=>Core.validateSkill(p,name),/skill/);
  }
  assert.throws(()=>Core.validateSkill({...p,reviewed:true},'writing'),/unsupported/);
});

test('partial editor rows keep unknowns explicit and report all missing paths without inventing keys or values',()=>{
  const draft=partial({
    listening:[{audio:[],groups:[],title:''},{audio:'audio/part2.m4a'}],
    reading:[{title:'',paragraphs:[],groups:[{kind:'short',instruction:'',figure:'image:map_1',items:[
      {n:1,prompt:'',key:[]},{n:null,prompt:'',key:null},{n:3,key:''},{}
    ]}]}],
    writing:[{prompt:'',min:150,chart:{title:'',unit:'',labels:['A','B'],series:[{name:'',values:[null,'']}]}},
      {prompt:'Second task only',min:250,figure:''}],
    speaking:{intro:[],card:'',follow:[],discussion:[]}
  });
  draft.sources=[{ref:'reading.1.key',page:'3',note:'Unclear source'},{ref:'writing.2',page:'',note:''}];
  draft.missing=['Check the answer on page 3.'];
  const before=structuredClone(draft);
  const d=parse(draft), items=d.paper.reading[0].groups[0].items;
  assert.deepEqual(items.map(q=>q.key),[[],[],[],undefined]);
  assert.equal(items[1].n,null);
  assert.equal(d.paper.listening[0].audio,null);
  assert.equal(d.paper.writing[1].figure,null);
  assert.deepEqual(d.paper.writing[0].chart.series[0].values,[null,null]);
  const r=inspect(d), paths=new Set(r.issues.map(x=>x.path));
  assert.equal(r.complete,false);
  assert.deepEqual(r.skills,[]);
  for (const at of ['missing[0]','writing[0].prompt','writing[0].chart.series[0].values[0]',
    'writing[1].figure','listening[0].audio','listening[1].audio','reading[0].groups[0].figure',
    'reading[0].groups[0].items[1].n','reading[0].groups[0].items[3].key','speaking.card','speaking.intro']) {
    assert.ok(paths.has(at),at);
  }
  d.sources[0].note='Checked';
  items[0].key.push('authorised correction');
  assert.deepEqual(draft,before);
  assert.deepEqual(parse(d),d);
});

test('all unresolved markers independently block completion, including a text-like figure placeholder',()=>{
  const d=parse(embed(template()));
  d.missing=['Check dates against the source'];
  assert.equal(inspect(d).complete,false);
  assert.equal(inspect(d).issues[0].path,'missing[0]');
  d.missing=[];
  for (const value of ['image:slot-A',null,'',[]]) {
    d.paper.writing[0].figure=value;
    assert.deepEqual(inspect(d).skills,names.filter(name=>name!=='writing'));
    assert.throws(()=>Core.validate(parse(d).paper),/figure/);
    assert.throws(()=>Core.validateSkill(parse(d).paper,'writing'),/figure/);
  }
  d.paper.writing[0].figure='Original map\nA / B\nScale in km/h';
  assert.equal(inspect(d).complete,true);
  d.paper.reading[0].groups[0].figure='image:map_1';
  assert.equal(inspect(d).complete,false);
  d.paper.reading[0].groups[0].figure=png;
  assert.equal(inspect(d).complete,true);
  d.paper.reading[0].groups[0].items[0].key=[];
  assert.deepEqual(inspect(d).skills,['listening','writing','speaking']);
  assert.throws(()=>Core.validateSkill(d.paper,'reading'),/key/);
});

test('draft readiness cannot bypass strict question numbering, item type, keys, prompts or word minima',()=>{
  for (const [name,change] of [
    ['reading',p=>p.reading[0].groups[0].items[0].key=['unknown judgement']],
    ['reading',p=>p.reading[1].groups[0].items[0].n=1],
    ['listening',p=>p.listening[0].groups[0].items.pop()],
    ['listening',p=>p.listening[0].groups[0].items[0].prompt='___ and ___'],
    ['writing',p=>p.writing[1].min=150],
    ['speaking',p=>p.speaking.follow=[' ']]
  ]) {
    const d=parse(embed(template()));
    change(d.paper);
    assert.throws(()=>Core.validateSkill(d.paper,name),undefined,String(change));
    const report=inspect(d);
    assert.equal(report.complete,false);
    assert.deepEqual(report.skills,names.filter(n=>n!==name));
    assert.ok(report.issues.some(i=>i.path.startsWith(name)));
  }
});

test('unsupported versions, extra metadata and non-JSON structures fail without invoking getters',()=>{
  let ran=false;
  for (const change of [
    d=>d.version=2, d=>d.format='oirp-library', d=>d.paper.version='1', d=>delete d.sources,
    d=>delete d.paper.id, d=>d.paper.track='GT', d=>d.paper.id='constructor',
    d=>d.paper.id='paper/name', d=>d.paper.confirmed=true, d=>d.reviewed=true,
    d=>d.sources=[{ref:'reading.1',page:'1',note:'',filename:'secret'}],
    d=>d.sources=[{ref:'x',page:1,note:''}], d=>d.missing=[{}],
    d=>d.paper.listening=[{groups:[{kind:'other'}]}],
    d=>d.paper.reading=[{audio:null}], d=>d.paper.writing=[{chart:[],prompt:''}],
    d=>d.paper.writing=[{figure:undefined}],
    d=>d.paper.writing=[{chart:{series:[{values:[Infinity]}]}}],
    d=>d.paper.writing=[{chart:{series:[{values:['12']} ]}}],
    d=>d.paper.reading=[{paragraphs:[{text:'',html:'hidden'}]}],
    d=>d.paper.speaking=JSON.parse('{"__proto__":{"reviewed":true}}'),
    d=>d.paper.speaking={constructor:{}},d=>d.paper.speaking=new Date(),
    d=>d.paper.listening=Array(2), d=>d.missing.extra=true,
    d=>d.sources=[d], d=>d.paper.writing=[d.paper],
    d=>Object.defineProperty(d,'format',{get(){ran=true; return 'oirp-draft';}}),
    d=>Object.defineProperty(d.missing,0,{enumerable:true,get(){ran=true; return '';}})
  ]) {
    const d=partial({});
    change(d);
    assert.throws(()=>parse(d),undefined,String(change));
    assert.equal(inspect(d).complete,false);
    assert.ok(inspect(d).issues.length);
  }
  assert.equal(ran,false);
  assert.equal({}.reviewed,undefined);
  for (const v of [null,{},[],1,'',false]) assert.throws(()=>parse(v));
});

test('reject links, markup, traversal, non-canonical slots, foreign media and oversized fields',()=>{
  for (const value of ['<script>x</script>','<img src=x>','<script defer','<!--comment-->','a\0b','bad\u202ebidi',
    'https://example.invalid','javascript:open()','ftp://example.invalid','data:text/html,content',
    'file:///tmp/a','../track.wav','folder/recording.wav','/private/probe','C:\\audio\\part1.wav','//example.invalid','www.example.invalid']) {
    const d=partial({speaking:{card:value}});
    assert.throws(()=>parse(d),/speaking.card/,value);
    d.paper.speaking.card='File: ___';
    d.sources.push({ref:'speaking.2',page:'',note:value});
    assert.throws(()=>parse(d),/note/,value);
  }
  for (const value of ['audio/part2.m4a','audio/part1.wav?name','./audio/part1.m4a','audio/part1.mp3',
    '../part1.wav','data:audio/wav;base64,AAAA','data:audio/wav;base64,'+Buffer.alloc(64).toString('base64'),
    'blob:test',png,{},[1]]) {
    assert.throws(()=>parse(partial({listening:[{audio:value}]})),/audio/);
  }
  for (const value of ['image:','image:../a','image:contains spaces','image:'+'a'.repeat(65),
    'images/a.png','audio/part1.m4a','/tmp/x','data:image/svg+xml;base64,PGI+','data:image/png;base64,AAAA',wav(1)]) {
    assert.throws(()=>parse(partial({writing:[{figure:value}]})),/figure/);
  }
  const pngBytes=Buffer.from(png.split(',')[1],'base64');
  pngBytes.writeUInt32BE(9000,16);
  assert.throws(()=>parse(partial({writing:[{figure:'data:image/png;base64,'+pngBytes.toString('base64')}]})),/dimensions/);
  assert.throws(()=>parse(partial({writing:[{figure:'data:image/png;base64,'+'A'.repeat(5700000)}]})),/length/);
});

test('count, text and media budgets apply across the whole envelope before a draft can be stored',()=>{
  const source={ref:'r'.repeat(120),page:'p'.repeat(80),note:'n'.repeat(1200)};
  const d=partial({});
  d.sources=Array(512).fill(source);
  d.missing=Array(512).fill('m'.repeat(500));
  assert.doesNotThrow(()=>parse(d));
  for (const patch of [
    {sources:Array(513).fill(source)}, {missing:Array(513).fill('')},
    {sources:[{...source,ref:source.ref+'x'}]}, {sources:[{...source,page:source.page+'x'}]},
    {sources:[{...source,note:source.note+'x'}]}, {missing:['m'.repeat(501)]}
  ]) assert.throws(()=>parse({...d,...patch}));
  for (const sections of [
    {reading:Array(4).fill({})}, {listening:Array(5).fill({})}, {writing:Array(3).fill({})},
    {speaking:{intro:Array(41).fill('a')}},
    {reading:[{groups:[{items:Array(21).fill({})}]},{groups:[{items:Array(20).fill({})}]}]},
    {reading:[{paragraphs:Array(6).fill({text:'p'.repeat(20000)})}]},
    {writing:[{prompt:'x'.repeat(10001)}]}, {reading:[{groups:[{items:[{key:Array(33).fill('') }]}]}]}
  ]) assert.throws(()=>parse(partial(sections)));
  const part={groups:Array(40).fill({figure:'a'.repeat(24000),options:Array(26).fill('x'.repeat(1000))})};
  assert.throws(()=>parse(partial({reading:Array(3).fill(part),listening:Array(4).fill(part)})),/8 Mi/);
  // Reuse a bounded header fixture to exercise the aggregate budget without
  // allocating 100 MiB of distinct data. No decoder is involved in this test.
  const large=Buffer.alloc(4*1024*1024);
  Buffer.from(png.split(',')[1],'base64').copy(large);
  const g={figure:'data:image/png;base64,'+large.toString('base64')};
  assert.throws(()=>parse(partial({reading:[{groups:Array(24).fill(g)}],writing:[g]})),/96 MiB/);
});

test('IPA and shorthand choices in legacy papers remain text, without accepting file references',()=>{
  const original=embed(template());
  original.writing[0].prompt='Compare options A /B /C in a letter. The word is /bʊk/.';
  const migrated=parse(original);
  assert.equal(migrated.paper.writing[0].prompt,original.writing[0].prompt);
  assert.equal(inspect(migrated).complete,true);
  for(const name of ['/tmp/report','/a/b','./a','../a','C:/paper','/b.wav']){
    original.writing[0].prompt='See '+name;
    assert.throws(()=>parse(original),/plain text/);
  }
});

test('an explicit one-use instruction must be satisfiable before approval, without losing a legacy file',()=>{
  const p=template(), group=p.reading[1].groups.find(g=>g.kind==='summary');
  group.instruction='Complete the summary. Use each letter once only.';
  group.options=['beginning','middle','end'];
  group.items.forEach((q,i)=>{q.key=[['A','A','B'][i]]});
  assert.throws(()=>Core.validateSkill(p,'reading'),/single-use/);
  assert.throws(()=>Core.validate(p,true),/single-use/);
  const record=Drafts.parse(p);
  assert.deepEqual(record.paper,p);
  const issues=Drafts.inspect(record).issues;
  assert(issues.some(i=>i.path.endsWith('.items[1].key')&&i.message.includes('single-use')));
  group.options.pop();
  assert.throws(()=>Core.validateSkill(p,'reading'),/choices for all/);
  group.instruction='Use a letter more than once if necessary.';
  assert.equal(Core.validateSkill(p,'reading'),p);
  group.options.push('end');
  group.items[1].key=['C'];
  group.instruction='Complete the summary. Use each letter once only.';
  assert.equal(Core.validateSkill(p,'reading'),p);
});
