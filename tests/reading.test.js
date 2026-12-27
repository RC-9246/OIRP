// The answer ledger is deliberately independent of the paper's item order/rendering.
const test = require('node:test');
const assert = require('node:assert/strict');
require('../web/reading.js');
const {READING, WRITING} = globalThis;
const groups = READING.flatMap(p=>p.groups);
const items = groups.flatMap(g=>g.items);
const words = s => s.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu) || [];
const ledger = [
  'FALSE','TRUE','NOT GIVEN','chain','counterweight','drum','pencil','envelope','ledger','ferries','glue','newspapers','photographs',
  'v','ii','vii','iv','F','A','G','C','A','B','D','A','F',
  'B','D','A','C','E','C','F','A','B','E','NO','NOT GIVEN','YES','NO'
];
test('Academic Reading length, paragraph references and coverage',()=>{
  assert.equal(READING.length,3);
  assert.deepEqual(READING.map(p=>p.groups.flatMap(g=>g.items).length),[13,13,14]);
  const counts=READING.map(p=>p.paragraphs.reduce((sum,x,i)=>{
    assert.equal(x.label,String.fromCharCode(65+i));
    return sum + words(x.text).length;
  },0));
  const total=counts.reduce((a,b)=>a+b);
  console.log('Passages:',counts,'Total words:',total);
  assert.ok(total>=2150 && total<=2750);
  assert.ok(counts.every(n=>n>=650 && n<=980));
  assert.deepEqual(items.map(i=>i.n),Array.from({length:40},(_,i)=>i+1));
  assert.deepEqual(items.map(i=>i.key[0]),ledger);
  assert.equal(new Set(items.map(i=>i.explanation)).size,40);
  assert.deepEqual([...new Set(groups.map(g=>g.kind))].sort(),['tfng','ynng','single','multi','headings','information','features','endings','summary','sentence','short','flow','diagram'].sort());
});
test('Each key is available to candidates and grounded in a labelled paragraph',()=>{
  for(const p of READING){
    for(const g of p.groups){
      assert.ok(g.instruction.trim().length>15);
      if(g.kind==='multi'){
        assert.equal(g.pick,g.items.length);
        assert.equal(new Set(g.items.map(i=>i.key[0])).size,g.pick);
      }
      for(const i of g.items){
        const label='Q'+i.n;
        const para=p.paragraphs.find(x=>i.explanation.startsWith(x.label+' '));
        assert.ok(para,label+' missing evidence reference');
        assert.ok(i.explanation.length>45,label+' missing reasoning');
        assert.ok(g.kind==='multi'||i.prompt.length>6,label);
        const options = i.options||g.options;
        if(options){
          assert.equal(new Set(options).size,options.length,label);
          const letters=(g.kind==='headings'?['i','ii','iii','iv','v','vi','vii','viii','ix','x']:Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ')).slice(0,options.length);
          assert.equal(i.key.length,1,label);
          assert.ok(letters.includes(i.key[0]),label);
        }else if(g.kind==='tfng'||g.kind==='ynng'){
          assert.ok((g.kind==='tfng'?['TRUE','FALSE','NOT GIVEN']:['YES','NO','NOT GIVEN']).includes(i.key[0]),label);
        }else{
          assert.ok(g.limit>0,label);
          for(const k of i.key){
            assert.ok(para.text.toLowerCase().includes(k.toLowerCase()),label+' answer absent from cited source');
            assert.ok(words(k).length<=g.limit,label);
          }
        }
        if(['flow','diagram','summary','sentence'].includes(g.kind))assert.equal(i.prompt.split('___').length,2,label);
      }
    }
  }
});
test('Writing gives two complete tasks and a consistent grouped chart',()=>{
  assert.deepEqual(WRITING.map(t=>t.min),[150,250]);
  const {labels,series,title,unit}=WRITING[0].chart;
  assert.ok(title && unit && series.length>=2 && labels.length>=4);
  for(const s of series){
    assert.equal(s.values.length,labels.length);
    assert.ok(s.values.every(v=>Number.isFinite(v)&&v>=0));
  }
  for(const t of WRITING) assert.ok(t.prompt.length>=175);
});
test('Integrated scoring preserves question-level evidence and awards each selected letter once',()=>{
  require('../web/core.js');
  const responses=Object.fromEntries(ledger.map((key,index)=>[index+1,key]));
  responses[35]=['E','B']; // reverse the answer-key order
  delete responses[36];
  const report=Core.score(READING,responses,'reading');
  assert.deepEqual(report.parts.map(p=>p.correct),[13,13,14]);
  assert.equal(report.raw,40);
  assert.equal(report.band,9);
  assert.deepEqual(report.questions.map(x=>x.explanation),items.map(x=>x.explanation));
  assert.equal(Core.score(READING,{...responses,35:['B','B']},'reading').raw,39);
  assert.equal(Core.score(READING,{...responses,35:['E','D']},'reading').raw,39);
  assert.equal(Core.score(READING,{...responses,4:'fine chain'},'reading').raw,39);
  assert.equal(Core.score(READING,{...responses,4:'CHAIN'},'reading').raw,40);
  assert.equal(Core.score(READING,{},'reading').raw,0);
});
test('Blind review: credit both one-word names of each object, reject unsupported synonyms',()=>{
  require('../web/core.js');
  const baseline={6:'drum',9:'ledger',37:'NO'};
  const variants={6:'cylinder',9:'volume',37:'NO'};
  const unrelated={6:'roller',9:'diary',37:'NOT GIVEN'};
  assert.equal(Core.score(READING,baseline,'reading').raw,3);
  assert.equal(Core.score(READING,variants,'reading').raw,3);
  assert.equal(Core.score(READING,unrelated,'reading').raw,0);
  assert.doesNotMatch(items[5].prompt,/drum|cylinder/i);
  assert.match(READING[2].paragraphs[6].text,/Most visitors can readily grasp/);
});
