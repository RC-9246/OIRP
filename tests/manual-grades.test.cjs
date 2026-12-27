'use strict';
// Synthetic answer and PCM fixtures only. No network, storage or device access.
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const {writing,speaking,clips,pcm,options,writingReply,textReply,examples}=require('../docs/scoring/samples.cjs');
const M=globalThis.ManualGrades;
const copy=x=>structuredClone(x);
const request=(input=writing,overrides={})=>M.prepare(input,{...options,...overrides});
const voice=(list=clips(),overrides={})=>request({...speaking,transcript:'',clips:list},{mode:'audio',...overrides});
function audioReply(packet) {
  // Synthetic fixtures exercise only the matching and arithmetic logic.
  // These arbitrary tokens and scores never claim to assess human speech.
  const reply=M.example(packet);
  for(const [i,c] of Object.values(reply.tasks[0].criteria).entries()){
    const rec=packet.recordings.filter(r=>r.clip)[i%packet.recordings.filter(r=>r.clip).length];
    Object.assign(c,{band:6.5,confidence:'medium',evidence:'fixture '+i,reason:'Test signal.',
      next:'Revisit the clip.',part:rec.part,clip:rec.clip,start:1,end:3});
  }
  return reply;
}
const report=async(packet,reply)=>M.validate(packet,reply);
const criterion=(result,code,index=0)=>result.reviews[0].tasks[index].criteria[code];

test('the public JSON schema and examples regenerate from original synthetic material',async()=>{
  for(const [name,value] of Object.entries(await examples())){
    assert.deepStrictEqual(require('../docs/scoring/'+name),value);
  }
  assert.equal(M.schema.$schema,'https://json-schema.org/draft/2020-12/schema');
  assert.equal(M.schema.oneOf.length,3);
  const w=await request(),s=await request(speaking),a=await request({...speaking,transcript:'',clips:clips()},{mode:'audio'});
  assert.equal((await report(w,require('../docs/scoring/writing-v1.json'))).estimate,5.5);
  assert.equal((await report(s,require('../docs/scoring/speaking-text-v1.json'))).estimate,null);
  assert.equal((await report(a,require('../docs/scoring/speaking-audio-v1.json'))).estimate,null);
});

test('one answer packet, two independent prompt languages, no profile, history, answer key or hidden image leaks',async()=>{
  const x=copy(writing);
  const secret='DO-NOT-INCLUDE-THIS-SENTINEL';
  x.profile={key:secret,endpoint:'https://example.invalid',model:secret};
  x.history=[{answers:[secret]}];x.results=[secret];x.prompts[0].answer=secret;
  x.prompts[1].figure='data:image/png;base64,'+secret;
  x.prompts[0].chart.series[0].extra=secret;
  x.prompts[0].chart.metadata=secret;
  const opts={paperKey:'PRIVATE-PAPER-ID',attemptId:1749000003087};
  const en=await request(x,opts),zh=await request(x,{...opts,lang:'zh'});
  assert.match(en.binding,/^[a-f0-9]{64}$/);
  assert.equal(zh.binding,en.binding);
  assert.equal(M.prompt(en,'zh'),zh.prompt);
  assert.equal(M.prompt(zh,'en'),en.prompt);
  assert.match(en.prompt,/JSON response template/);assert.match(zh.prompt,/评分|评定/);
  assert.match(zh.prompt,/培训类书信/);assert.match(en.prompt,/General Training letter/);
  assert.doesNotMatch(JSON.stringify([en,zh]),/SENTINEL|PRIVATE-PAPER-ID|1749000003087|example\.invalid|data:image|signalMask|base64/);
  for(const p of [en,zh]){
    assert.equal(p.format,'oirp-review-request');
    assert.ok(Object.isFrozen(p.material.tasks[0].chart.series[0].values));
    assert.deepEqual(p.material.tasks.map(task=>task.answer),x.answers);
    assert.deepEqual(p.material.tasks[0].chart,writing.prompts[0].chart);
    assert.ok(p.prompt.includes(JSON.stringify(p.material)));
    assert.ok(p.prompt.includes(JSON.stringify(p.example)));
    assert.ok(!Object.isFrozen(x.prompts[0].chart.labels));
  }
  assert.equal((await report(zh,writingReply(en))).estimate,5.5);
  assert.match(Grader.render(await report(zh,writingReply(en))),/手动导入.*非官方/);
});

test('binding rejects stale attempts, papers, tracks, questions, figures, table cells, answer bytes and copied requests',async()=>{
  const packet=await request(),reply=writingReply(packet);
  assert.equal((await request(copy(writing))).binding,packet.binding);
  const changed=[await request(writing,{paperKey:'new-paper'}),await request(writing,{attemptId:'different-attempt'})];
  for(const mutate of [
    x=>x.track='General Training',x=>x.prompts[0].prompt+='?',x=>x.prompts[1].figure='data:image/png;base64,AAAA',
    x=>x.prompts[0].chart.series[0].values[0]++,x=>x.answers[0]+=' ',x=>x.answers.reverse()
  ]){
    const x=copy(writing);mutate(x);changed.push(await request(x));
  }
  for(const p of changed)await assert.rejects(report(p,reply),/does not match/);
  await assert.rejects(report(copy(packet),reply),/selected local result/);
  await assert.rejects(request(writing,{attemptId:''}),/saved result/);
  await assert.rejects(request(writing,{paperKey:null}),/saved result/);
  await assert.rejects(request(writing,{mode:'audio'}));
  await assert.rejects(request(writing,{mode:'automatic'}));
});

test('manual review shares automatic assessment, retains unrounded means and rounds once after weighting 1:2',async()=>{
  const p=await request(),reply=writingReply(p);
  const [first,second]=reply.tasks;
  for(const c of Object.values(first.criteria))c.band=6;
  for(const c of Object.values(second.criteria))c.band=7;
  first.criteria.TA.band=7;
  second.criteria.LR.band=6;
  const result=await report(p,reply);
  const auto=await Grader.grade(writing,[{slot:'primary',model:'fixture',endpoint:'http://localhost/v1'}],
    async()=>JSON.stringify({choices:[{message:{content:JSON.stringify({tasks:reply.tasks})}}]}));
  assert.deepEqual(result.reviews[0].tasks.map(task=>task.mean),[6.25,6.75]);
  assert.equal(result.estimate,6.5);
  assert.equal(result.estimate,auto.estimate);
  assert.equal(result.source,'external');
  assert.equal(result.reviews[0].mode,'text');
  assert.equal(result.binding,p.binding);
  assert.equal(criterion(result,'LR').confidence,'medium');
  assert.equal(result.reviews[0].tasks[1].errors[0].original,second.errors[0].original);
  const html=Grader.render(JSON.parse(JSON.stringify(result)));
  assert.match(html,/Manually imported external feedback/);assert.match(html,/Confidence medium/);
  assert.match(html,/the bench near our market allows/);
  assert.doesNotMatch(Grader.render(auto),/Manually imported/);
});

test('malformed responses, unsupported totals, task mix-ups, false evidence and bad corrections are retryable errors',async()=>{
  const p=await request();
  const invalid=[
    x=>x.version=2,x=>x.version='1',x=>x.format='oirp-review-request',x=>x.skill='speaking',x=>x.mode='audio',
    x=>delete x.binding,x=>x.binding='0'.repeat(64),x=>x.estimate=9,x=>x.tasks.reverse(),x=>x.tasks.pop(),
    x=>x.tasks[1].task='2',x=>x.tasks[0].mean=9,x=>delete x.tasks[0].criteria.CC,x=>x.tasks[0].criteria.P={},
    x=>x.tasks[1].criteria.TR.evidence=writing.answers[0],x=>x.tasks[0].criteria.TA.evidence='Weekend visits in Larkford',x=>x.tasks[0].criteria.TA.evidence='.',
    x=>x.tasks[1].errors[0].original='a fabricated correction',x=>x.tasks[1].errors[0].revision=x.tasks[1].errors[0].original,
    x=>x.tasks[1].errors[0].why=' ',x=>x.tasks[0].errors=Array(4).fill(x.tasks[1].errors[0]),
    x=>x.tasks[0].criteria.TA.reason='z'.repeat(1201),x=>x.tasks[0].criteria.TA.next='',
    x=>x.tasks[0].criteria.TA.clip=3,x=>x.tasks[0].criteria.TA.confidence='likely',
    x=>x.tasks[0].criteria.TA.band=null,x=>x.tasks[0].criteria.TA.confidence=null,
    x=>Object.defineProperty(x,'__proto__',{value:{},enumerable:true}),
    ...['6',NaN,Infinity,0,6.1,9.5,false].map(value=>x=>x.tasks[0].criteria.TA.band=value)
  ];
  for(const change of invalid){
    const d=writingReply(p);change(d);
    await assert.rejects(report(p,d),Error,String(change));
  }
  for(const bad of [[],null,'{}',{},1,undefined])await assert.rejects(report(p,bad));
  const good=writingReply(p);
  good.tasks[0].criteria.TA.reason='Check this comparison. <img src=x onerror="bad()">';
  const result=await report(p,good);
  assert.match(Grader.render(result),/&lt;img/);
  assert.doesNotMatch(Grader.render(result),/<img/);
  assert.equal(result.estimate,5.5);
});

test('missing, low-confidence, too-short, image-only, duplicated and non-English answers cannot force a writing total',async()=>{
  const p=await request(),low=writingReply(p);
  low.tasks[1].criteria.TR.confidence='low';
  const blocked=await report(p,low);
  assert.equal(blocked.estimate,null);
  assert.equal(criterion(blocked,'TR',1).band,null);
  assert.equal(criterion(blocked,'TR',1).confidence,'low');
  const partial=writingReply(p);
  partial.tasks[0].criteria.TA=M.example(p).tasks[0].criteria.TA;
  partial.tasks[0].criteria.TA.reason='No chart available.';
  const limited=await report(p,partial);
  assert.equal(limited.estimate,null);
  assert.equal(limited.reviews[0].tasks[1].mean,5.5);
  assert.equal(criterion(limited,'TA').reason,'No chart available.');
  for(const answer of ['Only a few words.','港口。',writing.answers[1],writing.prompts[0].prompt,'']){
    const changed=await request({...writing,answers:[answer,writing.answers[1]]});
    const reply=writingReply(changed);
    if(!answer)reply.tasks[0]=M.example(changed).tasks[0];
    else for(const c of Object.values(reply.tasks[0].criteria))c.evidence=answer;
    if(answer==='港口。'){
      await assert.rejects(report(changed,reply),/complete words/);
      continue;
    }
    const reviewed=await report(changed,reply);
    assert.equal(reviewed.estimate,null);
    assert.equal(reviewed.reviews[0].tasks[0].mean,null);
  }
  const image=copy(writing);delete image.prompts[0].chart;
  image.prompts[0].figure='data:image/png;base64,TEST';
  const w=await request(image);
  assert.equal(criterion(await report(w,writingReply(w)),'TA').band,null);
  await assert.rejects(request({...writing,answers:['','']}));
});

test('transcript mode ignores attached audio and can never award pronunciation, timed fluency or an interview band',async()=>{
  const poison={...speaking,get clips(){throw new Error('No audio should be accessed');}};
  const p=await request(poison);
  assert.deepEqual(p.recordings,[]);
  assert.equal(p.binding,(await request({...speaking,clips:clips()})).binding);
  assert.match(p.prompt,/FC and P must remain null/);
  assert.match(M.prompt(p,'zh'),/不得推断发音/);
  assert.doesNotMatch(JSON.stringify(p),/UklG|sha256|\.wav/);
  const d=textReply(p),result=await report(p,d);
  assert.equal(result.estimate,null);
  for(const code of ['LR','GRA'])assert.equal(criterion(result,code).band,6);
  for(const code of ['FC','P']){
    assert.equal(criterion(result,code).band,null);
    const bad=copy(d);bad.tasks[0].criteria[code]={...bad.tasks[0].criteria.LR};
    await assert.rejects(report(p,bad),/transcript cannot support/);
  }
  const bad=copy(d);bad.tasks[0].criteria.GRA.evidence='This was never said.';
  await assert.rejects(report(p,bad),/contiguous/);
  await assert.rejects(request({...speaking,transcript:' ',clips:clips()}),/transcript/);
  const changed=await request({...speaking,transcript:speaking.transcript+' '});
  await assert.rejects(report(changed,d),/does not match/);
});

test('the audio manifest maps usable IDs to original positions and exact offsets including quiet intervals',async()=>{
  const list=clips();
  list.splice(1,0,{part:1,prompt:'A quiet answer',base64:pcm(0.123125,{quiet:true})});
  const p=await voice(list),records=p.recordings;
  assert.deepEqual(records.map(r=>r.clip),[1,null,2,3]);
  assert.deepEqual(records.map(r=>r.position),[1,2,3,4]);
  assert.deepEqual(records.map(r=>r.offset),[0,11,11.123125,22.123125]);
  assert.equal(records[2].file,'OIRP-clip-3.wav');
  for(const r of records){
    const raw=Buffer.from(list[r.position-1].base64,'base64');
    assert.equal(r.bytes,raw.length);assert.equal(r.sha256,createHash('sha256').update(raw).digest('hex'));
    assert.equal(r.seconds,(raw.length-44)/16000);
  }
  assert.match(p.prompt,/OIRP-interview\.wav/);
  assert.match(M.prompt(p,'zh'),/减去对应的 offset/);
  assert.doesNotMatch(JSON.stringify(p),/UklG|signalMask|base64/);
  assert.equal((await voice(list,{lang:'zh'})).binding,p.binding);
  const d=audioReply(p),result=await report(p,d);
  assert.equal(result.estimate,6.5);
  assert.equal(criterion(result,'LR').clip,3);
  assert.equal(criterion(result,'LR').part,2);
  assert.match(Grader.render(result),/Part 2 · Clip 3/);
  assert.doesNotMatch(JSON.stringify(result),/UklG|signalMask|base64/);
  const saved=JSON.parse(JSON.stringify(d));
  assert.equal((await report(await voice(copy(list)),saved)).estimate,6.5);
  for(const mutate of [
    xs=>xs[0].base64=pcm(11,{shift:3}),xs=>xs[1].base64=pcm(0.124,{quiet:true}),
    xs=>xs[3].prompt+=' changed',xs=>xs[2].part=1,xs=>xs.reverse()
  ]){
    const changed=copy(list);mutate(changed);
    await assert.rejects(report(await voice(changed),saved),/does not match/);
  }
});

test('real PCM, matching clip, matching part and non-silent in-range intervals are required for audio citations',async()=>{
  for(const list of [[],[{part:1,base64:''}],[{part:2,base64:'AAAB'}],[{base64:pcm()}],
    [{part:1,base64:pcm(2,{quiet:true})}],[...clips(),{part:3,base64:'invalid'}]]){
    await assert.rejects(voice(list));
  }
  const p=await voice(),d=audioReply(p);
  for(const issue of [{part:3},{part:'1'},{clip:0},{clip:8},{clip:'1'},{start:4,end:6},{start:-1},
    {start:1,end:1},{end:11.001},{start:'2'},{end:NaN},{end:Infinity},{evidence:' '},{start:null}]){
    const bad=copy(d);Object.assign(bad.tasks[0].criteria.P,issue);
    await assert.rejects(report(p,bad));
  }
  const c=d.tasks[0].criteria.P;
  c.start=6;c.end=11;
  assert.equal((await report(p,d)).estimate,6.5);
  d.tasks[0].errors=[{original:'fixture 3',revision:'test 3',why:'Mechanical check only.'}];
  assert.equal((await report(p,d)).reviews[0].tasks[0].errors.length,1);
  d.tasks[0].errors[0].original='uncited speech';
  await assert.rejects(report(p,d),/cited audio/);
});

test('brief, partial or unevenly evidenced recordings do not yield any interview total',async()=>{
  for(const list of [clips().slice(0,2),clips().map(c=>({...c,base64:pcm(3)})),clips()]){
    const p=await voice(list),d=audioReply(p);
    if(list.length===3&&p.recordings[0].seconds===11)for(const c of Object.values(d.tasks[0].criteria)){
      c.part=1;c.clip=1;
    }
    const r=await report(p,d);
    assert.equal(r.estimate,null);assert.equal(r.reviews[0].estimate,null);assert.equal(r.reviews[0].tasks[0].mean,null);
    assert.equal(criterion(r,'LR').band,6.5);
  }
});

test('optional transcript and audio must agree on the quoted words and both are bound to the request',async()=>{
  const list=clips(),audio=await voice(list);
  const both=await request({...speaking,clips:list},{mode:'audio'});
  assert.notEqual(audio.binding,both.binding);
  const reply=audioReply(both);
  await assert.rejects(report(both,reply),/attached transcript/);
  const words=['walk on most evenings','a quiet square','benches would make parks','walk on most evenings'];
  for(const [i,c] of Object.values(reply.tasks[0].criteria).entries())c.evidence=words[i];
  const result=await report(both,reply);
  assert.equal(result.estimate,6.5);
  assert.match(Grader.render(result),/Listen again to verify/);
  await assert.rejects(report(audio,reply),/does not match/);
});

test('inconsistent headers and non-PCM samples are rejected while metadata and valid extensible PCM survive',async()=>{
  const bytes=Buffer.from(pcm(2),'base64');
  const wrap=buf=>voice([{part:2,base64:buf.toString('base64')}]);
  for(const offset of [4,20,24,28,32,34,40]){
    const bad=Buffer.from(bytes);bad[offset]^=1;
    await assert.rejects(wrap(bad),/supported PCM/);
  }
  const metadata=Buffer.from('JUNK\x03\x00\x00\x00abc\x00','binary');
  const extra=Buffer.concat([bytes.subarray(0,36),metadata,bytes.subarray(36)]);
  extra.writeUInt32LE(extra.length-8,4);
  assert.equal((await wrap(extra)).recordings[0].seconds,2);
  const extension=Buffer.from([22,0,16,0,4,0,0,0,1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113]);
  const wide=Buffer.concat([bytes.subarray(0,36),extension,bytes.subarray(36)]);
  wide.writeUInt32LE(wide.length-8,4);wide.writeUInt32LE(40,16);wide.writeUInt16LE(65534,20);
  assert.equal((await wrap(wide)).recordings[0].seconds,2);
  wide[44]=3;
  await assert.rejects(wrap(wide),/supported PCM/);
});

test('the bundled original Writing and Speaking papers pass the same request path',async()=>{
  require('../web/reading.js');require('../web/speaking.js');
  const w=await request({...writing,prompts:globalThis.WRITING});
  const s=await request({...speaking,prompts:globalThis.Speaking.paper});
  assert.deepEqual(w.material.tasks.map(t=>t.prompt),globalThis.WRITING.map(t=>t.prompt));
  assert.deepEqual(w.material.tasks[0].chart,globalThis.WRITING[0].chart);
  assert.deepEqual(s.material.questions,globalThis.Speaking.paper);
  assert.doesNotMatch(JSON.stringify(w),/Barlow Quay/);
});

test('changing locale translates system labels and warnings without rewriting external feedback',async()=>{
  for(const lang of ['en','zh']){
    const p=await request(writing,{lang}),r=await report(p,writingReply(p));
    const stored=JSON.parse(JSON.stringify(r));
    const en=Grader.render({...stored,lang:'en'}),zh=Grader.render({...stored,lang:'zh'});
    assert.match(en,/External AI or tutor/);assert.match(en,/under the recommended minimum/);
    assert.match(zh,/外部 AI 或人工评分/);assert.match(zh,/未达到要求字数/);
    assert.doesNotMatch(zh,/External AI or tutor|under the recommended minimum/);
    assert.match(zh,/The comparison is correct/);
  }
});

test('replay the three frozen General Training and transcript reviews through the v1 importer',async()=>{
  const {items,scores}=require('../calibration/held-out.json');
  const [letter,essay,spoken]=items,track='General Training';
  const w=await request({type:'writing',track,prompts:[letter,essay],answers:[letter.answer,essay.answer]});
  const s=await request({type:'speaking',track,prompts:{card:spoken.prompt},transcript:spoken.answer});
  assert.equal(w.material.track,track);assert.equal(s.material.track,track);
  for(let i=0;i<3;i++){
    const replay=(packet,selected)=>{
      const d=M.example(packet);
      for(const [j,item] of selected.entries()){
        for(const row of scores.filter(r=>r.id===item.id)){
          if(row.bands[i]===null)continue;
          d.tasks[j].criteria[row.key]={band:row.bands[i],confidence:'medium',evidence:row.excerpts[i],
            reason:'Replaying a recorded sample for a calculation test.',next:'Compare the cited passage.'};
        }
      }
      return report(packet,d);
    };
    const written=await replay(w,[letter,essay]),speech=await replay(s,[spoken]);
    assert.equal(written.estimate,[7,7,7.5][i]);
    assert.equal(written.reviews[0].tasks[0].mean,9);
    assert.equal(written.reviews[0].tasks[1].mean,[6,6.25,6.5][i]);
    assert.equal(speech.estimate,null);
    assert.equal(criterion(speech,'FC').band,null);assert.equal(criterion(speech,'P').band,null);
    assert.equal(criterion(speech,'LR').band,[8,8,9][i]);
    assert.equal(criterion(speech,'GRA').band,[8,9,9][i]);
  }
});

test('without Web Crypto matching fails visibly and never silently weakens the fingerprint',async()=>{
  const vm=require('node:vm'),fs=require('node:fs');
  const context=vm.createContext({TextEncoder});
  for(const file of ['grader','manual-grades']){
    vm.runInContext(fs.readFileSync(require.resolve('../web/'+file+'.js'),'utf8'),context);
  }
  await assert.rejects(context.ManualGrades.prepare(writing,options),/Web Crypto/);
});

// Reproduce the same reviewer input through the manual and automatic paths.
// The supplied response is returned in memory. No HTTP client is involved.
const automatic=(input,reply)=>Grader.grade(input,[
  {slot:'primary',model:'offline-fixture',endpoint:'http://localhost/v1',audio:reply.mode==='audio'}
],async()=>JSON.stringify({choices:[{message:{content:JSON.stringify({tasks:reply.tasks})}}]}));
const interviewInput=list=>({...speaking,transcript:'',clips:list});
function sparse(activeFrames,durations=[11,11,11]) {
  return clips().map((clip,i)=>{
    const data=Buffer.from(pcm(durations[i],{quiet:true}),'base64');
    for(let j=0;j<activeFrames[i];j++)data.writeInt16LE(j%2?4000:-4000,44+j*2);
    return {...clip,base64:data.toString('base64')};
  });
}
const rateAll=(reply,fields)=>{
  for(const task of reply.tasks)for(const c of Object.values(task.criteria))Object.assign(c,fields);
  return reply;
};

test('reject 401 active frames in each 11-second WAV and sub-millisecond citations on either path',async()=>{
  for(const [list,end] of [[sparse([401,401,401]),0.0001],[sparse([401,401,401]),0.5],
    [clips(),0.0001],[clips(),0.499],[sparse([1199,1199,1199]),0.5],[sparse([1200,1200,1200]),3]]){
    const p=await voice(list),d=rateAll(audioReply(p),{start:0,end,band:9});
    await assert.rejects(report(p,d),/start.*end/);
    const api=await automatic(interviewInput(list),d);
    assert.equal(api.estimate,null);
    assert.equal(criterion(api,'P').band,null);
    assert.doesNotMatch(Grader.render(api),/0\.0–0\.0/);
  }
  const boundary=sparse([1200,1200,1200]),p=await voice(boundary),d=rateAll(audioReply(p),{start:0,end:0.5});
  for(const r of [await report(p,d),await automatic(interviewInput(boundary),d)]){
    assert.equal(criterion(r,'P').band,6.5);
    assert.equal(r.estimate,null); // The clip is audible, the interview is under-evidenced.
  }
});

test('all three parts need meaningful signal, sufficient total signal and coverage in the verified citations',async()=>{
  const frames=values=>values.map(v=>v*8000);
  for(const [list,expected] of [
    [sparse(frames([2,2,2])),null], // under ten seconds of active signal overall
    [sparse(frames([1.99,5,5])),null], // one part has under two seconds of signal
    [sparse(frames([2,5,5]),[25,11,11]),null], // one part has under ten percent active frames
    [sparse(frames([2,3,5])),6.5] // inclusive boundary
  ]){
    const p=await voice(list),d=rateAll(audioReply(p),{start:0,end:0.5});
    for(const r of [await report(p,d),await automatic(interviewInput(list),d)]){
      assert.equal(r.estimate,expected);
      assert.equal(r.reviews[0].tasks[0].mean,expected);
      if(expected===null)assert.match(Grader.render(r),/Too little audible material/);
      assert.doesNotMatch(JSON.stringify(r),/activeSeconds|signalMask/);
    }
  }
  const list=clips(),p=await voice(list);
  const onePart=rateAll(audioReply(p),{band:9,part:1,clip:1});
  for(const r of [await report(p,onePart),await automatic(interviewInput(list),onePart)]){
    assert.equal(r.estimate,null);assert.equal(r.reviews[0].tasks[0].mean,null);
    assert.match(Grader.render(r),/citations do not cover all three parts/);
  }
  const wrong=audioReply(p);wrong.tasks[0].criteria.GRA.part=1;
  await assert.rejects(report(p,wrong),/clip.*part/);
  const r=await automatic(interviewInput(list),wrong);
  assert.equal(r.estimate,null);assert.equal(criterion(r,'GRA').band,null);
  assert.match(Grader.prompt('speaking','en','audio'),/cover Parts 1, 2 and 3/);
});

test('full-length essays cannot earn a rating from isolated letters, word fragments or vacuous explanations',async()=>{
  const [first,,second]=require('../calibration/blind.json');
  const input={type:'writing',track:'Academic',prompts:[first,second],answers:[first.answer,second.answer]};
  const p=await request(input);
  assert.ok(p.material.tasks[0].wordCount>=150&&p.material.tasks[1].wordCount>=250);
  const d=writingReply(p);
  d.tasks[1].errors=[];
  for(const [i,task] of d.tasks.entries())for(const c of Object.values(task.criteria)){
    Object.assign(c,{band:9,evidence:i?'a useful shortcut':'annual attendance',
      reason:'The comparison is clear.',next:'Add another specific example.'});
  }
  assert.equal((await report(p,d)).estimate,9);
  for(const fields of [{evidence:'e',reason:'A',next:'B'},{evidence:'e'},{reason:'A'},{next:'B'},
    {reason:'........'},{next:'letter'},{reason:'a a a a a a a a'},{reason:'<img src=x>'},{next:'好好好好'}]){
    const bad=rateAll(copy(d),fields);
    await assert.rejects(report(p,bad),/evidence|reason|next/);
    const r=await automatic(input,bad);
    assert.equal(r.estimate,null);
    for(const task of r.reviews[0].tasks)assert.ok(Object.values(task.criteria).every(c=>c.band===null));
  }
  const clipped=copy(d);clipped.tasks[0].criteria.TA.evidence='nual attend';
  await assert.rejects(report(p,clipped),/complete words/);
  assert.equal((await automatic(input,clipped)).estimate,null);
});

test('a targeted one-word spelling correction and a genuine one-word Band 1 answer remain valid',async()=>{
  const first=writing.answers[0].replace('popular','populer');
  const input={...writing,answers:[first,writing.answers[1]]},p=await request(input);
  const d=writingReply(p);
  d.tasks[0].criteria.LR.evidence='the more populer site';
  d.tasks[0].errors=[{original:'populer',revision:'popular',why:'The final syllable is spelled with an a.'}];
  rateAll(d,{reason:'比较清楚',next:'补充数据'});
  for(const r of [await report(p,d),await automatic(input,d)]){
    assert.equal(r.estimate,5.5);
    assert.equal(r.reviews[0].tasks[0].errors[0].original,'populer');
  }
  const tiny={...writing,answers:['I',writing.answers[1]]},short=await request(tiny);
  const attempted=writingReply(short);
  for(const c of Object.values(attempted.tasks[0].criteria))Object.assign(c,{band:1,evidence:'I'});
  for(const r of [await report(short,attempted),await automatic(tiny,attempted)]){
    assert.equal(r.reviews[0].tasks[0].mean,1);
  }
});
