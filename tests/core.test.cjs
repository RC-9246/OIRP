'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/core.js');
const {validate, score, answeredSet, navEntries, toBand, words} = globalThis.Core;
const range = n => Array.from({length:n}, (_,i) => i);
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
function wave() {
  const b = Buffer.alloc(46);
  b.write('RIFF'); b.writeUInt32LE(38,4); b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16); b.writeUInt16LE(1,20); b.writeUInt16LE(1,22);
  b.writeUInt32LE(16000,24); b.writeUInt32LE(32000,28); b.writeUInt16LE(2,32);
  b.writeUInt16LE(16,34); b.write('data',36); b.writeUInt32LE(2,40);
  return 'data:audio/wav;base64,'+b.toString('base64');
}
function paper() {
  const mk = (count,start) => ({kind:'form',instruction:'Write ONE WORD ONLY.',limit:1,
    items:range(count).map(i=>({n:start+i,prompt:'City ___',key:['Portland'],explanation:'The city was named.'}))});
  return {version:1,id:'book-1',title:'Offline practice',track:'Academic',
    listening:range(4).map(i=>({title:'Booking',audio:wave(),groups:[mk(10,i*10+1)]})),
    reading:range(3).map(i=>({title:'Cities',paragraphs:[{label:'A',text:'A place in the country.'}],
      groups:[mk(i===2?14:13,i*13+1)]})),
    writing:[{prompt:'Describe this graph.',min:150,chart:{title:'Cities',labels:['A','B'],unit:'%',
      series:[{name:'Changes',values:[10,12]}]}},{prompt:'Discuss these views.',min:250}],
    speaking:{intro:['Where do you work?'],card:'Describe a tool.\nExplain it.',follow:['Why?'],discussion:['Is this useful?']}};
}
const multi = {kind:'multi',instruction:'Choose TWO letters.',title:'Which trains?',pick:2,
  options:['Local','Express','Regional','Other'],items:[{n:1,prompt:'',key:['A']},{n:2,prompt:'',key:['C']}]};
const withMulti = () => {
  const p=paper(),g=p.reading[0].groups;
  g[0].items.splice(0,2); g.unshift(structuredClone(multi));
  return p;
};
test('the complete JSON contract accepts original data unchanged, including inline PNG and GT', () => {
  const p=paper();
  assert.equal(validate(p),p);
  p.track='General Training';
  p.reading[0].groups[0].figure=png;
  assert.equal(validate(p),p);
  assert.equal(validate(withMulti()).version,1);
});
test('a built-in file is trusted only in its own slot and only by explicit opt-in', () => {
  for (const ext of ['m4a','wav']) {
    const p=paper();
    p.listening.forEach((part,i)=>{part.audio='audio/part'+(i+1)+'.'+ext});
    assert.throws(()=>validate(p),/audio/);
    assert.equal(validate(p,true),p);
    p.listening[0].audio='audio/part2.'+ext;
    assert.throws(()=>validate(p,true),/audio/);
    p.listening[0].audio='../audio/part1.'+ext;
    assert.throws(()=>validate(p,true),/audio/);
    assert.throws(()=>validate(p,'true'),/audio/);
  }
});
test('reject invalid structures at the field, including unknown properties and unsafe strings', () => {
  const cases=[
    [p=>p.id='../paper',/id/], [p=>p.version=2,/version/], [p=>p.track='GT',/track/],
    [p=>p.listening.pop(),/listening/], [p=>p.listening[0].groups[0].items.pop(),/listening/],
    [p=>p.reading[2].groups[0].items.pop(),/reading/], [p=>p.reading[1].paragraphs=[],/paragraphs/],
    [p=>p.reading[1].groups[0].items[0].n=1,/\.n/],
    [p=>p.reading[0].groups[0].items[0].key=[],/key/],
    [p=>p.reading[0].groups[0].items[0].key=['too long'],/key/],
    [p=>p.reading[0].groups[0].items[0].key=[' '],/key/],
    [p=>p.reading[0].groups[0].items[0].prompt='two ___ gaps ___',/prompt/],
    [p=>p.reading[0].groups[0].limit=0,/limit/],
    [p=>p.reading[0].groups[0].kind='extra',/kind/],
    [p=>p.writing[0].chart.series[0].values=[1],/values/],
    [p=>p.writing[0].chart.series[0].values[0]=Infinity,/values/],
    [p=>p.writing[1].min=150,/min/],
    [p=>p.title='<img src=x onerror="bad()">',/title/],
    [p=>p.title='https://example.invalid',/title/],
    [p=>p.title='x'.repeat(10000),/title/],
    [p=>p.reading[0].paragraphs[0].text='a\u0000b',/text/],
    [p=>p.speaking.intro=[],/intro/],
    [p=>p.speaking.card='<script>abc</script>',/card/],
    [p=>Object.assign(p,JSON.parse('{"__proto__":{"unsafe":true}}')),/paper/],
    [p=>p.speaking.constructor={},/speaking/],
    [p=>p.writing[1].action='run',/writing/],
    [p=>p.listening[0].audio='data:audio/mp4;base64,%%%==',/audio/],
    [p=>p.listening[1].audio='data:audio/wav;base64,'+Buffer.alloc(128).toString('base64'),/audio/],
    [p=>p.listening[2].audio='file:///private/audio.mp3',/audio/],
    [p=>p.listening[3].audio='https://example.invalid/audio',/audio/],
    [p=>p.reading[1].groups[0].figure='data:image/svg+xml;base64,PGI+',/figure/],
    [p=>p.writing[0].figure='data:image/png;base64,AAAA',/figure/],
    [p=>p.writing[0].figure='//example.invalid/pixel',/figure/],
    [p=>p.writing[0].figure='data:image/png;base64,'+'A'.repeat(5700000),/figure/],
  ];
  for(const [change,expected] of cases){
    const p=paper(); change(p);
    assert.throws(()=>validate(p),expected,String(change));
  }
  assert.throws(()=>validate(null),/paper/);
});
test('enforce pick count and unique valid keys for a multi bank',()=>{
  for(const change of [g=>g.pick=3, g=>g.items[1].key=['A'],g=>g.items[0].key=['B','C'],
    g=>g.items[1].key=['Z'],g=>g.options=['x','y','x'],g=>g.items[0].options=['x','y']]){
    const p=withMulti(); change(p.reading[0].groups[0]);
    assert.throws(()=>validate(p), /reading/);
  }
});
test('headings, yes/no, option banks and table blanks are checked against their keys',()=>{
  const p=paper(),g=p.reading[0].groups[0];
  delete g.limit;
  g.kind='headings'; g.options=['The harbour','The island'];
  g.items.forEach(q=>q.key=['ii']); assert.equal(validate(p),p);
  g.items[0].key=['iii']; assert.throws(()=>validate(p),/key/);
  delete g.options; g.kind='tfng';g.items.forEach(q=>q.key=['NOT GIVEN']); assert.equal(validate(p),p);
  g.items[0].key=['YES']; assert.throws(()=>validate(p),/key/);
  g.kind='ynng'; assert.equal(validate(p),p);
  g.kind='single';g.items.forEach(q=>{q.key=['B'];q.options=['Water','Sky']}); assert.equal(validate(p),p);
  g.kind='table'; g.columns=['Day','Transport'];
  g.items.forEach(q=>{delete q.options;q.key=['bike'];q.prompt='Mode of travel';q.row=['Tuesday','___']});
  assert.equal(validate(p),p);
  g.items[0].row=['___','___'];assert.throws(()=>validate(p),/row/);
  g.items[0].row=['___'];assert.throws(()=>validate(p),/row/);
});
test('strict variants and explicit word limits; no automatic article dropping or spelling correction',()=>{
  const p=paper(),g=p.reading[0].groups[0];
  g.items[0].key=['harbour','harbor'];
  g.items[1].key=['harbour']; g.items[2].key=['O’Connor'];
  g.items[3].key=['green park']; // malformed legacy key, scoring must still enforce limit
  g.items[4].key=['sea-front']; g.items[5].key=['Portland'];
  const r=score(p.reading,{1:'  HARBOR. ',2:'the harbour',3:"o'connor",4:'green park',
    5:'sea‑front',6:'Portlands',7:'\n ',8:'Portland'},'reading','Academic');
  assert.equal(r.raw,4); assert.equal(r.total,40);
  assert.equal(r.questions[0].expected,'harbour / harbor');
  assert.equal(r.questions[0].lenient,true);
  assert.equal(r.questions[0].explanation,'The city was named.');
  assert.deepEqual(r.questions.slice(0,8).map(q=>q.correct),[true,false,true,false,true,false,false,true]);
  assert.equal(r.questions[6].blank,true);
  assert.deepEqual(r.parts,[{part:1,correct:4,total:13},{part:2,correct:0,total:13},{part:3,correct:0,total:14}]);
});
test('multi credit is order-independent, partial, one mark per unique choice and bounded by pick',()=>{
  for(const [given,points] of [[['A','C'],2],[['C','A'],2],[['B','C'],1],[['C'],1],[['A','A'],1],
    [['a','A'],1],[['D','B'],0],[['A','B','C'],0],[[],0],[undefined,0]]) {
    const r=score(withMulti().reading,{1:given},'reading','Academic');
    assert.equal(r.raw,points,JSON.stringify(given));
    assert.equal(r.questions.filter(q=>q.correct).length,points);
    for (const q of r.questions.filter(q=>q.correct)) assert.equal(q.given.toUpperCase(),q.expected);
  }
});
test('progress does not reveal whether answers were right; ranges and parts are 1-based',()=>{
  const parts=withMulti().reading,nav=navEntries(parts);
  assert.equal(nav.length,40); assert.deepEqual(nav[13],{n:14,part:2});
  assert.deepEqual(nav[39],{n:40,part:3});
  assert.deepEqual([...answeredSet(parts,{1:['B','C'],3:'  ',4:'wrong'})],[1,2,4]);
  assert.deepEqual([...answeredSet(parts,{1:['C','C']})],[1]);
  assert.deepEqual([...answeredSet(parts,{1:['A']})],[1]);
});
test('40-point average anchors, monotone bands and no short-set extrapolation',()=>{
  for (const [type,track,marks,bands] of [
    ['listening','Academic',[16,23,30,35],[5,6,7,8]],
    ['listening','General Training',[16,23,30,35],[5,6,7,8]],
    ['reading','Academic',[15,23,30,35],[5,6,7,8]],
    ['reading','General Training',[15,23,30,35],[4,5,6,7]]]) {
    assert.deepEqual(marks.map(raw=>toBand(raw,40,type,track)),bands);
    const all=range(41).map(raw=>toBand(raw,40,type,track));
    assert.equal(all.at(-1),9); assert.equal(all[0],0);
    assert.ok(all.every((x,i)=>x>=0 && x<=9 && x*2===Math.floor(x*2) && (!i||x>=all[i-1])));
    assert.equal(toBand(10,10,type,track),null);
    for(const raw of [-1,41,3.5,NaN])assert.equal(toBand(raw,40,type,track),null);
  }
});
test('writing word count treats hyphenated words, decimals and contractions as single tokens',()=>{
  for (const [s,n] of [['',0],[' , ... !!! $ % ',0],['self-aware 3.5% don’t',3],
    ['1,200 tonnes\n\t9:30',3],['state-of-the-art — “two words”',3],['abcd—another',2],
    ['one/two',2],['co‑operative study',2],['Sunday,Monday',2]]) assert.equal(words(s),n,s);
});
test('ordinary labels that resemble a URL scheme are still plain text',()=>{
  const p=paper();
  p.reading[0].paragraphs[0].text='The authors recorded these data: 12 in May and 24 in June.';
  p.listening[0].groups[0].items[0].prompt='File: ___';
  assert.equal(validate(p),p);
  p.reading[0].paragraphs[0].text='Use the link data:text/html,hidden';
  assert.throws(()=>validate(p),/text/);
});
test('PNG dimensions, base64 padding and audio type are checked before playback',()=>{
  const p=paper();
  const b=Buffer.from(png.split(',')[1],'base64');
  b.writeUInt32BE(50000,16);
  p.writing[0].figure='data:image/png;base64,'+b.toString('base64');
  assert.throws(()=>validate(p),/figure/);
  delete p.writing[0].figure;
  p.listening[0].audio=wave().replace('audio/wav','audio/mpeg');
  assert.throws(()=>validate(p),/audio/);
  p.listening[0].audio=wave().replace(/A==$/,'B==');
  assert.throws(()=>validate(p),/audio/);
});

test('writing display follows whitespace boundaries independently of answer limits',()=>{
  const cases=[['part-time jobs',2],['I’m a co-worker.',3],['… ! ?',3],['10.4% 21 100,200',3],
    ['red/blue grey',2],['城市 一二三',2],['1\t2\n3',3],['three—four five–six',2],['Word.\n\n',1],['  ',0]];
  for(const [sample,expected] of cases)assert.equal(Core.writingCount(sample),expected,sample);
  assert.equal(Core.writingCount(undefined),0);
  assert.equal(words('… ! ?'),0);
  assert.equal(words('red/blue grey'),3);
});
