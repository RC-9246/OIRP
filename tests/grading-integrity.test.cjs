'use strict';
// Synthetic text and PCM only. The callback replaces the provider entirely.
const test=require('node:test');
const assert=require('node:assert/strict');
const {writing,options,writingReply,speaking,clips}=require('../docs/scoring/samples.cjs');
const M=globalThis.ManualGrades;
const profile={slot:'primary',model:'fixture',endpoint:'http://localhost/v1',audio:true};
const response=d=>({choices:[{message:{content:JSON.stringify({tasks:d.tasks})}}]});
const automatic=(input,d)=>Grader.grade(input,[profile],async()=>JSON.stringify(response(d)));
const audioOptions={...options,mode:'audio'};

test('explicit failures override otherwise usable content, omitted optional metadata stays compatible',async()=>{
  const d=writingReply(await M.prepare(writing,options));
  const run=(raw,lang='en')=>Grader.grade({...writing,lang},[profile],async()=>JSON.stringify(raw));
  assert.equal((await run(response(d))).estimate,5.5);
  const ok=response(d);
  ok.error=null;
  ok.choices[0].finish_reason='stop';
  ok.choices[0].message.refusal=null;
  assert.equal((await run(ok)).estimate,5.5);
  for(const change of [
    ...['length','content_filter','error','tool_calls',null].map(reason=>r=>r.choices[0].finish_reason=reason),
    r=>r.choices[0].message.refusal='private detail',r=>r.error={message:'private detail'},
    r=>r.choices[0].error='private detail',r=>r.choices[0].message.error='private detail'
  ]){
    const raw=structuredClone(ok);
    change(raw);
    for(const lang of ['en','zh']){
      const out=await run(raw,lang);
      assert.equal(out.estimate,null);
      assert.deepEqual(out.reviews[0].tasks,[]);
      assert.match(out.reviews[0].error,lang==='en'?/No score was used/:/未使用任何分数/);
      assert.doesNotMatch(JSON.stringify(out),/private detail/);
    }
  }
  const pair=await Grader.grade(writing,[profile,{...profile,slot:'secondary',model:'other'}],
    async(_,p)=>JSON.stringify(p.slot==='primary'?ok:{...ok,error:{message:'private detail'}}));
  assert.equal(pair.estimate,null);
  assert.deepEqual(pair.reviews.map(r=>r.estimate),[5.5,null]);
});

const extended={...writing,answers:[writing.answers[0]+
  " I don't know a well-known writer. I can’t recall the exact date. At 10:30 we paid 12.34 for 1,500 figures. A-b c.",writing.answers[1]]};
test('source tokens govern complete evidence words, including numbers and contractions',async()=>{
  const p=await M.prepare(extended,options),d=writingReply(p);
  for(const quote of ['12.34','1,500','10:30','t know','t recall','known writer','At 10','34 for','A-b c']){
    d.tasks[0].criteria.TA.evidence=quote;
    await assert.rejects(M.validate(p,d),/complete words/,quote);
    const out=await automatic(extended,d);
    assert.equal(out.estimate,null,quote);
    assert.equal(out.reviews[0].tasks[0].criteria.CC.band,6);
  }
  for(const quote of ['well-known writer',"don't know",'can’t recall','At 10:30','12.34 for','t know a well-known']){
    d.tasks[0].criteria.TA.evidence=quote;
    for(const r of [await M.validate(p,d),await automatic(extended,d)])assert.equal(r.estimate,5.5,quote);
  }
});

test('corrections may target an entire word, number or punctuation, never a fragment',async()=>{
  const p=await M.prepare(extended,options),d=writingReply(p);
  const change=original=>({original,revision:'25',why:'Check the corresponding figure.'});
  for(const original of ['20','20 visits','12','34','10','t','known','ark']){
    d.tasks[0].errors=[change(original)];
    await assert.rejects(M.validate(p,d),/correction/,original);
    const out=await automatic(extended,d);
    assert.equal(out.estimate,5.5);
    assert.deepEqual(out.reviews[0].tasks[0].errors,[],original);
    assert.match(Grader.render(out),/unsupported correction/);
  }
  for(const original of ['120','30','120 visits','12.34','10:30','Hill','well-known',"don't",',','.']){
    d.tasks[0].errors=[change(original)];
    for(const r of [await M.validate(p,d),await automatic(extended,d)])
      assert.deepEqual(r.reviews[0].tasks[0].errors,d.tasks[0].errors,original);
  }
});

// The examples provide 8 kHz mono WAV headers. Rebuild the data chunk in
// interleaved PCM16 to exercise independent channel offsets and signal masks.
function interview(channels,sample,transcript=''){
  const list=clips().map(c=>{
    const base=Buffer.from(c.base64,'base64'),frames=(base.length-44)/2;
    const b=Buffer.alloc(44+frames*2*channels);
    base.copy(b,0,0,44);
    b.writeUInt32LE(b.length-8,4);b.writeUInt16LE(channels,22);
    b.writeUInt32LE(16000*channels,28);b.writeUInt16LE(2*channels,32);b.writeUInt32LE(b.length-44,40);
    for(let i=0;i<frames;i++)for(let ch=0;ch<channels;ch++)
      b.writeInt16LE(sample(i,ch,c.part),44+2*(i*channels+ch));
    return {...c,base64:b.toString('base64')};
  });
  return {...speaking,transcript,clips:list};
}
function audioReply(p,evidence='calm roads'){
  const d=M.example(p);
  for(const [i,c] of Object.values(d.tasks[0].criteria).entries()){
    const part=i%3+1;
    Object.assign(c,{band:6,confidence:'medium',part,clip:part,start:1,end:2,evidence,
      reason:'The phrase is clear.',next:'Practise longer sentences.'});
  }
  return d;
}
const offset=(_i,ch,part)=>ch?-2400:600+part*100;
const wave=i=>i%16<8?2000:-2000;

test('flat offsets are quiet in mono and stereo even if the channels disagree',async()=>{
  for(const channels of [1,2]){
    const input=interview(channels,offset);
    await assert.rejects(M.prepare(input,audioOptions),/No usable audio/);
    let called=false;
    await assert.rejects(Grader.grade(input,[profile],async()=>{called=true;}),/No usable audio/);
    assert.equal(called,false);
  }
});

test('a flat interval surrounded by signal cannot support an audio citation',async()=>{
  for(const channels of [1,2]){
    const input=interview(channels,(i,ch,part)=>offset(i,ch,part)+(i>=7999&&i<=16003?0:wave(i)));
    const p=await M.prepare(input,audioOptions),d=audioReply(p);
    await assert.rejects(M.validate(p,d),/start.*end/);
    assert.equal((await automatic(input,d)).estimate,null);
    for(const c of Object.values(d.tasks[0].criteria))Object.assign(c,{start:2.2,end:3});
    for(const r of [await M.validate(p,d),await automatic(input,d)])assert.equal(r.estimate,6);
  }
});

test('either stereo channel can carry signal and sparse impulses cannot activate an entire window',async()=>{
  for(const active of [0,1]){
    const input=interview(2,(i,ch,part)=>offset(i,ch,part)+(ch===active?wave(i):0));
    const p=await M.prepare(input,audioOptions),d=audioReply(p);
    for(const r of [await M.validate(p,d),await automatic(input,d)])assert.equal(r.estimate,6);
  }
  for(const sample of [i=>i%160===0?32000:1000,i=>i%160<2?32000:0]){
    const clicks=interview(1,sample);
    const p=await M.prepare(clicks,audioOptions),d=audioReply(p);
    await assert.rejects(M.validate(p,d),/start.*end/);
    assert.equal((await automatic(clicks,d)).estimate,null);
  }
});

test('audio corrections also require full words in a retained quote and the supplied transcript',async()=>{
  for(const transcript of ['','We counted 120 visitors yesterday.','We counted 120 visitors yesterday and 20 today.']){
    const input=interview(1,wave,transcript),p=await M.prepare(input,audioOptions);
    const d=audioReply(p,transcript?'20 visitors yesterday':'120 visitors yesterday');
    d.tasks[0].errors=[{original:'20',revision:'25',why:'Check this figure.'}];
    await assert.rejects(M.validate(p,d),/correction/);
    const r=await automatic(input,d);
    assert.equal(r.estimate,6);
    assert.deepEqual(r.reviews[0].tasks[0].errors,[]);
  }
});
