'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {items,scores}=require('../calibration/held-out.json');
require('../web/grader.js');

test('verify every blind GT and transcript excerpt and recalculate reviewer agreement',()=>{
  const rows=scores.filter(s=>s.bands.every(Number.isFinite));
  assert.equal(rows.length,10);
  assert.equal(scores.length,12);
  for(const r of scores){
    const item=items.find(a=>a.id===r.id);
    assert.equal(r.excerpts.length,3);
    assert.equal(r.bands.length,3);
    r.bands.forEach((score,i)=>{
      if(r.key==='FC'||r.key==='P'){
        assert.equal(r.id,'Rowan');
        assert.equal(score,null);
        assert.equal(r.excerpts[i],'');
      }else{
        assert.ok(Number.isInteger(score)&&score>0&&score<=9);
        assert.ok(r.excerpts[i]&&item.answer.includes(r.excerpts[i]));
      }
    });
  }
  assert.equal(rows.filter(s=>new Set(s.bands).size===1).length,6);
  assert.equal(Math.max(...rows.map(r=>Math.max(...r.bands)-Math.min(...r.bands))),1);
});

test('replay fixed practice ratings through the GT weighting and transcript gates without a provider',async()=>{
  const [letter,essay,transcript]=items;
  const writing={type:'writing',track:'General Training',prompts:[letter,essay],answers:[letter.answer,essay.answer]};
  const speaking={type:'speaking',prompts:{},transcript:transcript.answer};
  const reviewer={slot:'primary',model:'offline-replay',endpoint:'https://example.org/v1/chat/completions'};
  for(let i=0;i<3;i++){
    const replay=(...ids)=>async()=>{
      const tasks=ids.map(id=>({criteria:Object.fromEntries(scores.filter(r=>r.id===id).map(r=>
        [r.key,{band:r.bands[i],evidence:r.excerpts[i],reason:'Replaying the recorded criterion for a computation test.',next:'Check the recorded evidence.'}]))}));
      return JSON.stringify({choices:[{message:{content:JSON.stringify({tasks})}}]});
    };
    const w=await Grader.grade(writing,[reviewer],replay('Cedar','Hazel'));
    assert.equal(w.estimate,[7,7,7.5][i]);
    assert.equal(w.reviews[0].tasks[0].mean,9);
    assert.equal(w.reviews[0].tasks[1].mean,[6,6.25,6.5][i]);
    const s=await Grader.grade(speaking,[reviewer],replay('Rowan'));
    assert.equal(s.estimate,null);
    const c=s.reviews[0].tasks[0].criteria;
    assert.equal(c.FC.band,null);
    assert.equal(c.P.band,null);
    assert.equal(c.LR.band,[8,8,9][i]);
    assert.equal(c.GRA.band,[8,9,9][i]);
  }
});
