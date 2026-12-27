#!/usr/bin/env node
'use strict';
// No networking, provider credentials or candidate media. Run from any directory.
const fs = require('node:fs');
const scripts = require('./blind.json');
const observed = require('./blind-ratings.json');
const references = require('./official-labels.json');
require('../web/core.js');
require('../web/grader.js');
const avg=xs=>xs.length ? xs.reduce((n,x)=>n+x,0)/xs.length : null;
const half=x=>Math.round(x*2)/2;
const valid=x=>Number.isFinite(x) && x>=0 && x<=9 && Number.isInteger(2*x);

function agreement() {
  const diffs=[],tasks=[];
  for (const {id} of scripts) {
    const bands=observed.reviews.map(r=>r[id].bands);
    if (bands.length!==2 || bands.some(a=>a.length!==4 || !a.every(valid))) throw Error('Invalid blind review');
    for(let i=0;i<4;i++) diffs.push(Math.abs(bands[0][i]-bands[1][i]));
    const means=bands.map(avg);
    tasks.push({id,means,illustrativeBands:means.map(half)});
  }
  return {scripts:tasks.length,pairedCriteria:diffs.length,identicalCriteria:diffs.filter(x=>x===0).length,
    meanAbsoluteCriterionDifference:avg(diffs),maxCriterionGap:Math.max(...diffs),tasks};
}
function benchmark(rows) {
  if (!Array.isArray(rows)) throw Error('Provide an array of ID and estimate pairs.');
  const known=new Set(Object.values(references).flatMap(x=>x.labels.map(row=>row.id)));
  const scored=new Map();
  for (const {id,estimate} of rows) {
    if (!known.has(id) || scored.has(id) || !(estimate===null || valid(estimate))) throw Error('Unknown ID, duplicate or invalid estimate.');
    scored.set(id,estimate);
  }
  const result={};
  for(const [skill,reference] of Object.entries(references)) {
    const errors=[];
    let abstained=0;
    for(const {id,band} of reference.labels) {
      if(!scored.has(id))continue;
      if(scored.get(id)===null) {abstained++;continue;}
      errors.push(scored.get(id)-band);
    }
    result[skill]={available:reference.labels.length,scored:errors.length,abstained,
      missing:reference.labels.length-errors.length-abstained,mae:avg(errors.map(Math.abs)),
      bias:avg(errors),withinHalf:avg(errors.map(x=>Number(Math.abs(x)<=0.5)))};
  }
  return result;
}
async function shortAudit() {
  const attempts=['Visits to Port increased.','I prefer a street where families can meet safely.'];
  const input={type:'writing',track:'Academic',prompts:scripts.slice(0,2),answers:attempts};
  const profiles=[{slot:'primary',model:'rule-audit',endpoint:'http://localhost/v1/chat/completions'}];
  const rows=[];
  for(const [name,responseBands,answers,expected] of [
    ['Two short attempts',[1,1],attempts,1],
    ['Contradiction in Task 1',[6,1],attempts,null],
    ['Contradiction in Task 2',[1,7],attempts,null],
    ['Absent Task 2',[1,1],[attempts[0],''],null]
  ]) {
    // A fixed synthetic reply tests the gate. It never measures model accuracy.
    const tasks=[['TA','CC','LR','GRA'],['TR','CC','LR','GRA']].map((keys,i)=>({
      criteria:Object.fromEntries(keys.map(k=>[k,{band:responseBands[i],evidence:attempts[i],
        reason:'Only one short assertion is available.',next:'Develop the point with a comparison.'}]))
    }));
    const reply=async()=>JSON.stringify({choices:[{message:{content:JSON.stringify({tasks})}}]});
    const {estimate}=await globalThis.Grader.grade({...input,answers},profiles,reply);
    rows.push({name,expected,actual:estimate,pass:estimate===expected});
  }
  return {cases:rows.length,passed:rows.filter(r=>r.pass).length,rows};
}
module.exports={agreement,benchmark,shortAudit};
if(require.main===module) (async()=>{
  const source=process.argv[2];
  const evaluations=source?JSON.parse(fs.readFileSync(source,'utf8')):[];
  const audit=await shortAudit();
  console.log(JSON.stringify({scope:'Local audit only. No providers contacted.',shortRule:audit,
    independentAgreement:agreement(),officialComparisons:benchmark(evaluations)},null,2));
  if(audit.passed!==audit.cases)process.exitCode=1;
})().catch(e=>{console.error(e.message);process.exitCode=1;});
