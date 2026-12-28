'use strict';
// Reproduce the recorded blind judgements. The transport callback is offline.
// Explanations here identify replay data, not fresh model feedback.
const test=require('node:test');
const assert=require('node:assert/strict');
const {writing,speaking,ratings}=require('../calibration/ferry.json');
const {options}=require('../docs/scoring/samples.cjs');
const profiles=['primary','secondary'].map(slot=>({slot,model:'recorded-'+slot,endpoint:'http://localhost/v1'}));
const reply=(tasks,finish='stop')=>JSON.stringify({choices:[{
  finish_reason:finish,message:{content:JSON.stringify({tasks})}
}]});

function replay(packet,column){
  const d=ManualGrades.example(packet);
  for(const [id,key,...pair] of ratings){
    if((id==='C')!==(d.skill==='speaking'))continue;
    const c=d.tasks[id==='B'?1:0].criteria[key];
    const [band,evidence]=pair[column];
    if(band!==null)Object.assign(c,{band,evidence,confidence:'medium',
      reason:'Replayed from an independent blind review.',next:'Inspect the original excerpt in context.'});
  }
  return d;
}

test('blind ferry reviews keep all quoted evidence, abstentions and criterion disagreements',()=>{
  assert.deepEqual(ratings.map(([id,k])=>id+k),
    ['ATA','ACC','ALR','AGRA','BTR','BCC','BLR','BGRA','CFC','CLR','CGRA','CP']);
  const differences=[];
  for(const [id,key,a,b] of ratings){
    const source=({A:writing.answers[0],B:writing.answers[1],C:speaking.transcript})[id];
    for(const [band,quote] of [a,b]){
      if(id==='C'&&['P','FC'].includes(key))assert.deepEqual([band,quote],[null,'']);
      else{
        assert.ok(band>=1&&band<=9&&Number.isInteger(band));
        assert.ok(quote&&source.includes(quote)&&Grader.localReview.evidenceOK(source,quote));
      }
    }
    if(a[0]!==null)differences.push(Math.abs(a[0]-b[0]));
  }
  assert.equal(differences.length,10);
  assert.equal(differences.filter(x=>x===0).length,6);
  assert.equal(Math.max(...differences),1);
});

for(const input of [writing,speaking])test('manual and automatic '+input.type+' preserve the same blind ratings',async()=>{
  const packet=await ManualGrades.prepare(input,options);
  const expected=input===writing?[[5.5,8.75],[5.25,8.5]]:[[null],[null]];
  const drafts=[0,1].map(i=>replay(packet,i));
  const calls=[];
  const combined=await Grader.grade(input,profiles,async(op,request)=>{
    assert.equal(op,'ai');
    calls.push(JSON.parse(request.body).messages);
    return reply(drafts[request.slot==='primary'?0:1].tasks);
  });
  assert.equal(calls.length,2);
  assert.deepEqual(calls[0],calls[1]);
  assert.equal(combined.estimate,input===writing?7.5:null);
  for(const [i,d] of drafts.entries()){
    const manual=await ManualGrades.validate(packet,d);
    const api=combined.reviews[i];
    assert.equal(manual.estimate,input===writing?7.5:null);
    assert.equal(api.estimate,manual.estimate);
    for(const r of [api,manual.reviews[0]]){
      assert.deepEqual(r.tasks.map(t=>t.mean),expected[i]);
      for(const [j,t] of r.tasks.entries())for(const [code,c] of Object.entries(t.criteria))
        assert.equal(c.band,d.tasks[j].criteria[code].band);
    }
  }
});

test('one disputed rating vetoes a close total and an unfinished review cannot win by default',async()=>{
  const packet=await ManualGrades.prepare(writing,options);
  const a=replay(packet,0),b=replay(packet,1);
  const run=finish=>Grader.grade(writing,profiles,async(_,req)=>req.slot==='primary'?reply(a.tasks):reply(b.tasks,finish));
  // Synthetic boundary perturbation, separate from the blind records.
  b.tasks[0].criteria.CC.band=4.5;
  const dispute=await run('stop');
  assert.deepEqual(dispute.reviews.map(r=>r.estimate),[7.5,7.5]);
  assert.equal(dispute.estimate,null);
  assert.match(dispute.flags.join(' '),/1\.5/);
  const refused=await run('content_filter');
  assert.equal(refused.reviews[0].estimate,7.5);
  assert.equal(refused.reviews[1].estimate,null);
  assert.equal(refused.estimate,null);
});

test('quarter-band ties round up once after weighting, with no intermediate task rounding',async()=>{
  const packet=await ManualGrades.prepare(writing,options);
  const d=replay(packet,0);
  for(const [bands,expected] of [
    [[5,5,5,6, 6,6,6,6],6],    // (5.25 + 2 × 6) / 3 = 5.75
    [[5,5,5,5.5, 6,6,6,6],5.5],
    [[5,5,5,6, 6,6,6,7],6],    // rounding both task means first would yield 6.0
    [[5,5,5,5, 6,6,6,7],6],
    [[5,5,5,6, 6,6,6,5],5.5]   // rounding both task means first would yield 6.0
  ]){
    d.tasks.flatMap(t=>Object.values(t.criteria)).forEach((c,i)=>c.band=bands[i]);
    const manual=await ManualGrades.validate(packet,d);
    const api=await Grader.grade(writing,[profiles[0]],async()=>reply(d.tasks));
    assert.equal(manual.estimate,expected);
    assert.equal(api.estimate,expected);
  }
});
