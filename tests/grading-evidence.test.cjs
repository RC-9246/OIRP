'use strict';
// Synthetic replies and PCM only. No microphone, storage, or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const [first,second] = require('../calibration/blind.json');
require('../web/core.js');
require('../web/grader.js');
const {speaking,clips} = require('../docs/scoring/samples.cjs');
const reviewer = {slot:'primary',endpoint:'http://localhost/v1/chat/completions',model:'fixture',audio:true};
const criteria = (codes,evidence,band=7) => Object.fromEntries(codes.map(code=>[code,{
  evidence,band,confidence:'medium',reason:'Check the sample.',next:'Compare the marked words.'
}]));
const reply = tasks => async()=>JSON.stringify({choices:[{message:{content:JSON.stringify({tasks})}}]});
function writing(answer,band=1,confidence='medium'){
  const input = {type:'writing',track:'Academic',prompts:[first,second],answers:[answer,second.answer]};
  const report = criteria(['TA','CC','LR','GRA'],answer.slice(0,30).trim(),band);
  report.TA.confidence = confidence;
  return Grader.grade(input,[reviewer],reply([
    {criteria:report},{criteria:criteria(['TR','CC','LR','GRA'],'some town')}
  ]));
}
test('punctuation, digits or a response without any Latin letters are not a short English attempt',async()=>{
  for(const [answer,band] of [['!!!',1],['123.45',1],['图书馆',1],['海港有新设施。 '.repeat(23),7]]){
    const r=await writing(answer,band);
    assert.equal(r.estimate,null);
    assert.equal(r.reviews[0].tasks[0].mean,null);
    assert.equal(r.reviews[0].tasks[1].mean,7);
  }
  for(const answer of ['I','30% more visits.','A café grew.','Port 港口 closed.']){
    assert.equal((await writing(answer)).estimate,5);
  }
});
test('an explicit unrecognised confidence label cannot produce a rating',async()=>{
  for (const confidence of ['unknown','',null,0,'low']){
    const result=await writing(first.answer,7,confidence);
    assert.equal(result.estimate,null);
    assert.equal(result.reviews[0].tasks[0].criteria.TA.band,null);
    assert.equal(result.reviews[0].tasks[1].mean,7);
  }
  for(const confidence of ['medium','HIGH']) assert.equal((await writing(first.answer,7,confidence)).estimate,7);
});

function pcm(channels=1){
  const rate=16000,frames=10*rate,bytes=frames*2*channels,b=Buffer.alloc(bytes+44);
  b.write('RIFF'); b.writeUInt32LE(36+bytes,4); b.write('WAVEfmt ',8); b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20); b.writeUInt16LE(channels,22); b.writeUInt32LE(rate,24);
  b.writeUInt32LE(rate*2*channels,28); b.writeUInt16LE(2*channels,32); b.writeUInt16LE(16,34);
  b.write('data',36); b.writeUInt32LE(bytes,40);
  // Silence in [4,6). In stereo only the right channel contains a signal.
  for(let frame=0;frame<frames;frame++) if(frame<4*rate || frame>=6*rate){
    b.writeInt16LE(frame%2 ? -4000 : 4000,44+2*(frame*channels+channels-1));
  }
  return b.toString('base64');
}
function spoken(channels,start,end){
  const input={type:'speaking',prompts:{},transcript:'',clips:[1,2,3].map(part=>({part,base64:pcm(channels)}))};
  const scores=criteria(['FC','LR','GRA','P'],'Synthetic phrase.');
  for(const [index,c] of Object.values(scores).entries()) Object.assign(c,{clip:index%3+1,start:1,end:3});
  Object.assign(scores.P,{start,end});
  return Grader.grade(input,[reviewer],reply([{criteria:scores}]));
}
test('silent and out-of-range citations are withheld even in a partly audible clip',async()=>{
  for(const [start,end] of [[4,6],[4.6,5.2],[9.8,10.05],[10.01,10.05]]){
    const r=await spoken(1,start,end);
    assert.equal(r.estimate,null);
    assert.equal(r.reviews[0].tasks[0].criteria.P.band,null);
    assert.equal(r.reviews[0].tasks[0].criteria.FC.band,7);
  }
});
test('an audible citation can reach the final frame and may use either stereo channel',async()=>{
  for(const channels of [1,2]){
    const r=await spoken(channels,6,10);
    assert.equal(r.estimate,7);
    assert.equal(r.reviews[0].tasks[0].criteria.P.end,10);
    assert.doesNotMatch(JSON.stringify(r),/UklG|signalMask/);
  }
});

// The synthetic clips exercise evidence matching only. They contain no speech.
function interview(evidence='a quiet square by the river') {
  const scores=criteria(['FC','LR','GRA','P'],evidence);
  for(const [index,c] of Object.values(scores).entries()){
    const part=index%3+1;
    Object.assign(c,{part,clip:part,start:1,end:3});
  }
  return {task:1,criteria:scores,errors:[]};
}
const listen=(task,overrides={})=>Grader.grade({...speaking,clips:clips(),...overrides},[reviewer],reply([task]));
test('audio evidence must match any supplied transcript, with an explicit audio-only retry path',async()=>{
  const task=interview('An unrelated quotation');
  const mismatch=await listen(task);
  assert.equal(mismatch.estimate,null);
  assert.ok(Object.values(mismatch.reviews[0].tasks[0].criteria).every(c=>c.band===null));
  assert.match(Grader.render(mismatch),/check the transcript or request an audio-only review/i);
  assert.doesNotMatch(Grader.render(mismatch),/An unrelated quotation/);
  for(const transcript of ['',undefined,'  '])assert.equal((await listen(task,{transcript})).estimate,7);
  const partial=interview();
  partial.criteria.P.evidence='An unrelated quotation';
  const result=await listen(partial,{lang:'zh'});
  assert.equal(result.estimate,null);
  assert.equal(result.reviews[0].tasks[0].criteria.P.band,null);
  assert.equal(result.reviews[0].tasks[0].criteria.LR.band,7);
  assert.match(Grader.render(result),/转写稿.*仅用录音/);
  assert.equal((await listen(interview('a   quiet square\nby the river'))).estimate,7);
});
test('audio corrections require a retained citation even when the phrase occurs in the transcript',async()=>{
  const task=interview();
  const supported={original:'quiet square',revision:'peaceful square',why:'Synthetic test correction.'};
  task.errors=[supported,{...supported,original:'I walk on most evenings'}];
  const result=await listen(task);
  assert.equal(result.estimate,7);
  assert.deepEqual(result.reviews[0].tasks[0].errors,[supported]);
  assert.match(Grader.render(result),/unsupported correction/);
  task.criteria.P.evidence='I walk on most evenings';
  task.criteria.P.start=4; task.criteria.P.end=6; // Silent interval, unusable as evidence.
  assert.deepEqual((await listen(task)).reviews[0].tasks[0].errors,[supported]);
  task.criteria.P.start=1; task.criteria.P.end=3;
  assert.deepEqual((await listen(task,{transcript:''})).reviews[0].tasks[0].errors,task.errors);
});
test('a fabricated suffix cannot disappear at the evidence or correction character limit',async()=>{
  const transcript='word '.repeat(79)+'words';
  const task=interview(transcript);
  const original=transcript.slice(0,350)+'invented';
  task.errors=[{original,revision:'A test revision',why:'A test explanation.'}];
  assert.equal((await listen(task,{transcript})).estimate,7);
  task.criteria.FC.evidence+=' invented';
  const result=await listen(task,{transcript});
  assert.equal(result.estimate,null);
  assert.deepEqual(result.reviews[0].tasks[0].errors,[]);
});
