// macOS integration only: node --test tests/bridge-loopback.test.cjs
// Uses real URLSession and the production grading functions. The two loopback
// reviewers return fixed protocol fixtures. This does not measure accuracy.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const os = require('node:os');
const {execFileSync, execFile} = require('node:child_process');
require('../web/core.js');
require('../web/grader.js');
const examples = require('../calibration/blind.json');

const writing = {
  type:'writing', lang:'en', track:'Academic',
  prompts:[{prompt:examples[0].prompt, figure:JSON.stringify(examples[0].table)}, {prompt:examples[2].prompt}],
  answers:[examples[0].answer,examples[2].answer]
};

function wav(part) {
  // Ten seconds of non-speech PCM test samples. Never opens a microphone.
  const pcm = Buffer.alloc(44 + 16000 * 2 * 10);
  pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length-8,4); pcm.write('WAVEfmt ',8);
  pcm.writeUInt32LE(16,16); pcm.writeUInt16LE(1,20); pcm.writeUInt16LE(1,22);
  pcm.writeUInt32LE(16000,24); pcm.writeUInt32LE(32000,28);
  pcm.writeUInt16LE(2,32); pcm.writeUInt16LE(16,34);
  pcm.write('data',36); pcm.writeUInt32LE(pcm.length-44,40);
  let seed = part;
  for (let i=44;i<pcm.length;i+=2) {
    seed = Math.imul(seed, 1664525) + 1013904223 | 0;
    pcm.writeInt16LE(seed >> 20, i);
  }
  return pcm.toString('base64');
}
const speaking = {
  type:'speaking',lang:'en',prompts:{intro:['What do you enjoy?'],card:'Describe a harbour.'},
  transcript:'I visit the harbour and draw boats when I have a little time.',
  clips:[1,2,3].map(part=>({part,base64:wav(part),prompt:'Practice part '+part}))
};

function fixtureTask(codes,band,evidence,location={}) {
  return {criteria:Object.fromEntries(codes.map(code=>[code,{
    band, confidence:'medium', evidence, reason:'Fixture for '+code, next:'Compare the evidence.', ...location
  }])),errors:[]};
}
function respond(model) {
  const written = model.startsWith('essay');
  const tasks = written ? [
    fixtureTask(['TA','CC','LR','GRA'],5,'annual attendance'),
    fixtureTask(['TR','CC','LR','GRA'],model==='essay-other'?6:8,'a useful shortcut')
  ] : [fixtureTask(['FC','LR','GRA','P'],6,'visit the harbour',{clip:2,start:1,end:2})];
  if (!written) {
    // Four citations jointly cover all three parts. Keep P on clip 2.
    Object.assign(tasks[0].criteria.FC,{clip:1,part:1});
    Object.assign(tasks[0].criteria.GRA,{clip:3,part:3});
  }
  if (model==='essay-bad-evidence') tasks[1].criteria.TR.evidence='Not present in the answer.';
  if (model==='recording-bad-time') tasks[0].criteria.P.end=99;
  return {choices:[{message:{content:JSON.stringify({tasks})}}]};
}
async function reviewer(t,slot,received) {
  const server=http.createServer(async(req,res)=>{
    const chunks=[];
    for await (const chunk of req) chunks.push(chunk);
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
    received.push({slot,body,path:req.url,method:req.method,headers:req.headers});
    if (body.model==='unavailable') {
      res.writeHead(503);return res.end('provider detail should remain private');
    }
    if (body.model==='redirect' && req.url!=='/followed') {
      res.writeHead(307,{location:'/followed'});return res.end();
    }
    res.writeHead(200,{'content-type':'application/json'});
    res.end(JSON.stringify(respond(body.model)));
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>server.close());
  return {slot,endpoint:'http://127.0.0.1:'+server.address().port+'/v1/chat/completions',model:'essay-'+slot};
}

// Building Swift modules from an empty cache can take more than two minutes.
test('Grader to Swift ReviewCall and two isolated HTTP responders',{skip:process.platform!=='darwin',timeout:360000},async t=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'oirp-loopback-'));
  t.after(()=>fs.rmSync(temp,{recursive:true,force:true}));
  const program=path.join(temp,'review-fixture');
  execFileSync('xcrun',['swiftc','-parse-as-library','-swift-version','5','-D','UITEST',
    'mac/Policy.swift','mac/Provider.swift','tests/bridge-loopback.swift','-o',program],
    {cwd:path.resolve(__dirname,'..'),timeout:240000,env:{...process.env,CLANG_MODULE_CACHE_PATH:process.env.CLANG_MODULE_CACHE_PATH || path.join(temp,'modules')}});
  const received=[];
  const a=await reviewer(t,'primary',received), b=await reviewer(t,'secondary',received);
  const call=(op,payload)=>new Promise((resolve,reject)=>{
    assert.equal(op,'ai');
    assert.ok([a,b].some(p=>p.slot===payload.slot && p.endpoint===payload.endpoint));
    const child=execFile(program,[],{
      env:{NO_PROXY:'127.0.0.1',no_proxy:'127.0.0.1'},timeout:12000
    },(error,out)=>{
      if (error) return reject(Error('Native fixture failed'));
      let result;
      try {result=JSON.parse(out)} catch {return reject(Error('Invalid native fixture response'))}
      if (result.error) reject(Error(result.error));
      else resolve(result.response);
    });
    child.stdin.on('error',reject);
    child.stdin.end(JSON.stringify(payload));
  });
  await t.test('two independent requests, correct task weighting, parse and render',async()=>{
    const result=await Grader.grade(writing,[a,b],call);
    assert.equal(result.estimate,7);
    assert.deepEqual(result.reviews.map(r=>r.tasks.map(q=>q.mean)),[[5,8],[5,8]]);
    assert.match(Grader.render(result),/annual attendance/);
    assert.deepEqual(received.map(r=>r.slot).sort(),['primary','secondary']);
    for(const req of received){
      assert.equal(req.path,'/v1/chat/completions');
      assert.equal(req.method,'POST');
      assert.equal(req.headers.authorization,undefined);
      assert.equal(req.headers.cookie,undefined);
      assert.equal(req.headers['content-type'],'application/json');
      assert.equal(req.body.model,'essay-'+req.slot);
      assert.deepEqual(req.body.messages.map(m=>m.role),['system','user']);
      const submitted=JSON.parse(req.body.messages[1].content);
      assert.deepEqual(submitted.tasks.map(q=>q.answer),writing.answers);
      assert.equal(req.body.messages[0].content,Grader.prompt('writing'));
    }
  });
  await t.test('reviewer disagreement and unverified evidence suppress the combined score',async()=>{
    const result=await Grader.grade(writing,[a,{...b,model:'essay-other'}],call);
    assert.deepEqual(result.reviews.map(r=>r.estimate),[7,5.5]);
    assert.equal(result.estimate,null);assert.ok(result.flags.length);
    const invalid=await Grader.grade(writing,[{...a,model:'essay-bad-evidence'}],call);
    assert.equal(invalid.estimate,null);assert.equal(invalid.reviews[0].tasks[1].criteria.TR.band,null);
  });
  await t.test('same input to a transcript reviewer and a WAV reviewer, no modality spill',async()=>{
    const result=await Grader.grade(speaking,[{...a,model:'transcript'},{...b,model:'recording',audio:true}],call);
    const incoming=received.find(r=>r.body.model==='transcript').body.messages[1].content;
    assert.equal(typeof incoming,'string');
    assert.deepEqual(JSON.parse(incoming).recordings,[]);
    assert.equal(JSON.parse(incoming).transcript,speaking.transcript);
    const audio=received.find(r=>r.body.model==='recording').body.messages[1].content;
    assert.deepEqual(JSON.parse(audio[0].text).recordings.map(r=>r.seconds),[10,10,10]);
    assert.equal(audio.length,4);
    for (const [i,clip] of audio.slice(1).entries()) {
      assert.equal(clip.type,'input_audio');assert.equal(clip.input_audio.format,'wav');
      assert.ok(clip.input_audio.data===speaking.clips[i].base64,'WAV clip '+(i+1)+' changed in transit');
    }
    const [text,sound]=result.reviews;
    assert.equal(text.tasks[0].criteria.P.band,null);assert.equal(text.tasks[0].criteria.FC.band,null);
    assert.equal(text.tasks[0].criteria.LR.band,6);assert.equal(text.estimate,null);
    assert.equal(sound.tasks[0].criteria.P.clip,2);assert.equal(sound.estimate,6);
    assert.equal(result.estimate,null);
    const invalid=await Grader.grade(speaking,[{...b,model:'recording-bad-time',audio:true}],call);
    assert.equal(invalid.reviews[0].tasks[0].criteria.P.band,null);assert.equal(invalid.estimate,null);
  });
  await t.test('a provider failure or an attempted redirect is not a completed review',async()=>{
    const at=received.length;
    const result=await Grader.grade(writing,[{...a,model:'unavailable'},{...b,model:'redirect'}],call);
    assert.equal(received.length-at,2);
    assert.ok(received.every(r=>r.path==='/v1/chat/completions'));
    assert.ok(result.reviews.every(r=>r.error && r.estimate===null));
    assert.equal(result.estimate,null);
    assert.ok(!JSON.stringify(result).includes('provider detail'));
  });
});
