'use strict';
// Synthetic replies and PCM only. No microphone, storage, or network.
const test = require('node:test');
const assert = require('node:assert/strict');
const [first,second] = require('../calibration/blind.json');
require('../web/core.js');
require('../web/grader.js');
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
