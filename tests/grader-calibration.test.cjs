'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {agreement, benchmark, shortAudit}=require('../calibration/bench.cjs');
test('records complete, blind criterion-level agreement separately from official accuracy',()=>{
  const r=agreement();
  assert.equal(r.scripts,3);
  assert.equal(r.pairedCriteria,12);
  assert.equal(r.identicalCriteria,11);
  assert.equal(r.maxCriterionGap,1);
  assert.equal(r.meanAbsoluteCriterionDifference,1/12);
});
test('benchmarks only supplied reference IDs, reports missingness and rejects duplicate or invalid scores',()=>{
  const result=benchmark([{id:'W1A-A',estimate:5.5},{id:'W1A-B',estimate:5},{id:'S01',estimate:null}]);
  assert.equal(result.writing.scored,2);assert.equal(result.writing.available,12);
  assert.equal(result.writing.mae,.75);assert.equal(result.writing.bias,-.25);
  assert.equal(result.speaking.mae,null);assert.equal(result.speaking.abstained,1);
  assert.throws(()=>benchmark([{id:'S01',estimate:1},{id:'S01',estimate:4}]));
  assert.throws(()=>benchmark([{id:'S99',estimate:5}]));
  assert.throws(()=>benchmark([{id:'S01',estimate:9.5}]));
});
test('genuine very short English attempts enforce the published 1-band ceiling and blanks remain incomplete',async()=>{
  const results=await shortAudit();
  assert.equal(results.cases,4);assert.equal(results.passed,4);
});
