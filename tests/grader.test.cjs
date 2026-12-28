'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const [a,b] = require('../calibration/blind.json');
require('../web/grader.js');
const G = globalThis.Grader;
const one = {slot:'primary',model:'mock-a',endpoint:'http://127.0.0.1:11434/v1/chat/completions',key:'test-credential'};
const two = {slot:'secondary',model:'mock-b',endpoint:'https://example.org/v1/chat/completions',useStored:true};
const input = {type:'writing',track:'Academic',prompts:[{prompt:a.prompt,figure:JSON.stringify(a.table),extra:'unrelated-data'},{prompt:b.prompt}],answers:[a.answer,b.answer]};
function model(first=6,second=8) {
  return {tasks:[['TA','CC','LR','GRA'],['TR','CC','LR','GRA']].map((keys,i)=>({
    criteria:Object.fromEntries(keys.map(k=>[k,{band:i?second:first,evidence:i?'some town':'annual attendance',reason:'The meaning is clear here.',next:'Support the conclusion with a figure.'}])),
    errors:i?[{original:'some town',revision:'some towns',why:'The plural is needed.'}]:[]
  }))};
}
const raw = data => JSON.stringify({choices:[{message:{content:JSON.stringify(data)}}]});
const mock = (...args) => async (_,p) => raw(args[p.slot==='primary'?0:1]);
const run = (data,request=input) => G.grade(request,[one],mock(data));
function wav(sec=12,silent=false) {
  const size=32000*sec, b=Buffer.alloc(44+size);
  b.write('RIFF'); b.writeUInt32LE(size+36,4); b.write('WAVEfmt ',8); b.writeUInt32LE(16,16);
  b.writeUInt16LE(1,20); b.writeUInt16LE(1,22); b.writeUInt32LE(16000,24); b.writeUInt32LE(32000,28);
  b.writeUInt16LE(2,32); b.writeUInt16LE(16,34); b.write('data',36); b.writeUInt32LE(size,40);
  if(!silent) for(let i=44;i<b.length;i+=2) b.writeInt16LE(Math.round(6000*Math.sin(i/17)),i);
  return b.toString('base64');
}
const speech={type:'speaking',prompts:{card:'Give a talk',intro:['Why?'],follow:['And?'],discussion:['How?']},
  transcript:'I took my bike.',clips:[1,2,3].map(part=>({part,prompt:'What happened?',base64:wav()}))};
function spoken() {
  return {tasks:[{criteria:Object.fromEntries(['FC','LR','GRA','P'].map((k,i)=>[k,{band:7,evidence:'I took my bike',reason:'I hear clear phrasing.',next:'Vary the phrasing.',clip:i%3+1,part:i%3+1,start:1,end:3}]))}]};
}

test('credentials stay out of model, results and unrelated fields',async()=>{
  const calls=[];
  const result=await G.grade(input,[one,two],async(op,p)=>{assert.equal(op,'ai');calls.push(p);return raw(model())});
  assert.equal(calls.length,2);assert.equal(calls[0].key,one.key);assert.equal(calls[1].key,undefined);
  assert.equal(calls[1].useStored,true);
  assert.ok(calls.every(c=>!c.body.includes(one.key)&&!c.body.includes('unrelated-data')));
  assert.deepEqual(...calls.map(c=>JSON.parse(c.body).messages));
  assert.ok(!JSON.stringify(result).includes(one.key));
  assert.equal(result.estimate,7.5);assert.equal(result.reviews[0].tasks[0].mean,6);
  assert.match(G.render(result),/some towns/);
});
test('weights exact task means before rounding once',async()=>{
  const d=model(6,7); d.tasks[0].criteria.TA.band=7; d.tasks[1].criteria.LR.band=6;
  const r=await run(d); assert.equal(r.estimate,6.5);
  assert.equal(r.reviews[0].tasks[0].mean,6.25); assert.equal(r.reviews[0].tasks[1].mean,6.75);
});
test('explicit task numbers must match the answers in order, legacy unnumbered replies still work',async()=>{
  const d=model();
  assert.equal((await run(d)).estimate,7.5);
  d.tasks[0].task=1; d.tasks[1].task=2;
  assert.equal((await run(d)).estimate,7.5);
  for(const [first,second] of [[2,1],[1,1],['1',2],[1,null]]){
    d.tasks[0].task=first; d.tasks[1].task=second;
    const result=await run(d);
    assert.equal(result.estimate,null);
    assert.deepEqual(result.reviews[0].tasks,[]);
    assert.match(result.reviews[0].error,/task numbers or order/);
  }
  const pair=await G.grade({...input,lang:'zh'},[one,two],mock(model(),d));
  assert.equal(pair.estimate,null);
  assert.equal(pair.reviews[0].estimate,7.5);
  assert.match(pair.reviews[1].error,/编号或顺序/);
});
test('no transmission if any endpoint or model profile is unsafe',async()=>{
  let calls=0; const f=async()=>calls++;
  for(const endpoint of ['file:///tmp/x','http://example.org','https://name:pass@example.com','https://example.org/?secret=x','https://localhost/#x','http://localhost.example.org','http://127.0.0.1@evil.org']){
    await assert.rejects(G.grade(input,[one,{...two,endpoint}],f));
  }
  await assert.rejects(G.grade(input,[],f));
  await assert.rejects(G.grade(input,[one,{...one,slot:'secondary'}],f));
  assert.equal(calls,0);
});
test('model disagreements and missing data never become a single consensus',async()=>{
  const diff=await G.grade(input,[one,two],mock(model(6,8),model(6,6)));
  assert.equal(diff.estimate,null);assert.ok(diff.flags.length);
  const partial=await G.grade(input,[one,two],mock(model(),{tasks:[]}));
  assert.equal(partial.estimate,null);assert.equal(partial.reviews[0].estimate,7.5);
  const err=await G.grade(input,[one],async()=>{throw new Error(one.key)});
  assert.ok(!JSON.stringify(err).includes(one.key));assert.ok(err.reviews[0].error);
});
test('incomplete or fabricated criterion evidence and invalid bands are withheld',async()=>{
  for(const change of [{band:10},{band:'7'},{band:6.1},{band:null},{evidence:'invented text'},{reason:''},{next:''}]){
    const d=model();Object.assign(d.tasks[0].criteria.TA,change);assert.equal((await run(d)).estimate,null);
  }
  const d=model();delete d.tasks[1].criteria.GRA;assert.equal((await run(d)).estimate,null);
  const tiny=await run(model(),{...input,answers:['annual attendance rose.',b.answer]});
  assert.equal(tiny.estimate,null);
  const unverified=await run(model(),{...input,prompts:[{prompt:'Describe the figure',figure:'data:image/png;base64,AAAA'},input.prompts[1]]});
  assert.equal(unverified.estimate,null);
});
test('renderer escapes markup, drops invented corrections and model-supplied fields',async()=>{
  const d=model();d.tasks[0].criteria.LR.reason='Check the meaning. <img src=x onerror=fail()>';d.tasks[1].errors.push({original:'invented',revision:'badfix',why:'Because.'});
  d.apiKey='should-not-be-copied';d.overall=9;
  const r=await run(d);const html=G.render(r);assert.doesNotMatch(html,/<img|badfix|should-not-be-copied/);assert.match(html,/&lt;img/);
  assert.equal(r.estimate,7.5);
});
test('text only forcibly withholds pronunciation, timed fluency and audio bytes',async()=>{
  assert.equal(G.preview(speech,one).mode,'text');
  const r=await G.grade(speech,[one],async(_,p)=>{assert.doesNotMatch(p.body,/input_audio|UklGR/);return raw(spoken())});
  const c=r.reviews[0].tasks[0].criteria;assert.equal(c.P.band,null);assert.equal(c.FC.band,null);assert.equal(c.LR.band,7);assert.equal(r.estimate,null);
  let sent=false;
  await assert.rejects(G.grade({...speech,transcript:''},[one],async()=>{sent=true}));assert.equal(sent,false);
});
test('audio needs real WAV bytes, coverage and a plausible time interval',async()=>{
  const listener={...one,audio:true};
  const v=G.preview(speech,listener);assert.equal(v.mode,'audio');assert.equal(v.clips,3);assert.ok(v.bytes>1e6);
  const r=await G.grade(speech,[listener],async(_,p)=>{
    const content=JSON.parse(p.body).messages[1].content;
    assert.equal(content.filter(x=>x.type==='input_audio'&&x.input_audio.format==='wav').length,3);
    return raw(spoken());
  });
  assert.equal(r.estimate,7);
  const d=spoken();d.tasks[0].criteria.P.end=700;
  assert.equal((await G.grade(speech,[listener],mock(d))).estimate,null);
  const partial={...speech,clips:speech.clips.slice(0,2)};
  assert.equal((await G.grade(partial,[listener],mock(spoken()))).estimate,null);
  for(const base64 of ['AAAA',wav(1,true)]) {
    let sent=false;await assert.rejects(G.grade({...speech,clips:[{base64}]},[listener],async()=>{sent=true}));assert.equal(sent,false);
  }
});

test('prompt examples parse, low confidence is visible and identical or copied essays are withheld',async()=>{
  for (const [type,mode] of [['writing','text'],['speaking','audio'],['speaking','text']]) {
    const schema=JSON.parse(G.prompt(type,'en',mode).match(/Use (\{.+?\})\. Replace/)[1]);
    assert.deepEqual(schema.tasks.map(t=>t.task),type==='writing'?[1,2]:[1]);
    assert.equal(typeof schema.tasks[0].criteria.KEY,'object');assert.ok(Array.isArray(schema.tasks[0].errors));
  }
  const d=model();
  d.tasks[0].criteria.TA.confidence='low';
  const result=await run(d);
  assert.equal(result.estimate,null);assert.match(G.render(result),/low confidence/i);
  const duplicate=model();
  for (const c of Object.values(duplicate.tasks[1].criteria))c.evidence='annual attendance';
  assert.equal((await run(duplicate,{...input,answers:[a.answer,a.answer]})).estimate,null);
  const copy=model();
  for(const c of Object.values(copy.tasks[0].criteria)) c.evidence='annual number';
  const copied=await run(copy,{...input,answers:[a.prompt,b.answer]});
  assert.equal(copied.estimate,null);
  assert.equal(copied.reviews[0].tasks[0].mean,null);
});
test('partial or uncertain answers stay missing instead of becoming zeroes',async()=>{
  const d=model();d.tasks[0].criteria.TA={band:null,reason:'The figure is missing.'};
  const result=await run(d,{...input,lang:'zh'});
  assert.equal(result.estimate,null);assert.equal(result.reviews[0].tasks[1].mean,8);
  assert.match(G.render(result),/The figure is missing/);
  assert.match(G.render(result),/练习估分/);
});
