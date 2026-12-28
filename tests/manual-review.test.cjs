'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {webcrypto}=require('node:crypto');
const {readFileSync}=require('node:fs');
const path=require('node:path');
let JSDOM;
try { JSDOM=require('jsdom').JSDOM; }
catch(e){if(e.code!=='MODULE_NOT_FOUND'||!e.message.startsWith("Cannot find module 'jsdom'"))throw e;}
const domTest=(name,fn)=>test(name,{skip:!JSDOM&&'install jsdom@26.1.0 for DOM checks'},fn);
const tick=()=>new Promise(resolve=>setTimeout(resolve,5));
async function until(fn){
  for(let i=0;i<200;i++){if(fn())return;await tick();}
  assert.fail('Timed out waiting for '+fn);
}

// Synthetic material only. Exercise the real offline assessor and results view.
const answers=[
  'Local library visits rose steadily from January through April while the number of online loans grew more quickly in the late spring.',
  'Neighbourhood libraries should provide quiet places for students because many of them live in crowded flats where the noise makes studying difficult.'
];
const transcript='I usually travel by bike, particularly in spring when our paths are clear.';
function fixture(t,{lang='en',skill='writing',clips=[]}={}){
  const {window:w}=new JSDOM('<main></main><div id="toast"></div><dialog id="dialog"></dialog>',{runScripts:'outside-only'});
  t.after(()=>w.close());
  const el=s=>w.document.querySelector(s);
  const d=el('dialog');
  d.showModal=()=>d.open=true;
  d.close=()=>{d.open=false;d.dispatchEvent(new w.Event('close'));};
  Object.defineProperty(w,'crypto',{value:webcrypto});
  Object.assign(w,{TextEncoder,TextDecoder,atob,btoa});
  for(const script of ['ui','core','grader','manual-grades','manual-review','review']){
    w.eval(readFileSync(path.join(__dirname,'..','web',script+'.js'),'utf8'));
  }
  const calls=[],copied=[],saves=[];
  Object.defineProperty(w.navigator,'clipboard',{value:{writeText:async text=>copied.push(text)}});
  w.nativeCall=async(op,payload)=>{calls.push([op,payload]);return true;};
  const record={startedAt:1234567890000,paperKey:'local-paper-private-id',mode:'strict',title:'Local title',results:[
    {skill,answers:skill==='writing'?{1:answers[0],2:answers[1]}:{},elapsed:600},
    {skill:'reading',answers:{1:'UNRELATED-ANSWER'},elapsed:300},
  ]};
  const paper={track:'Academic',writing:[{prompt:'Describe local library use.'},{prompt:'Should libraries have quiet rooms?'}],
    speaking:{intro:['How do you travel?'],card:'Describe a journey.',follow:['Where?'],discussion:['What will change?']}};
  const prefs={lang,aiEnabled:false,profiles:[{slot:'primary',endpoint:'https://example.invalid/v1/chat/completions',model:'UNRELATED-MODEL',audio:false}]};
  const options={root:el('main'),record,paper,clips,prefs,tr:(en,zh)=>prefs.lang==='zh'?zh:en,
    save:async(item=record)=>{saves.push(JSON.stringify(item));return true;}};
  options.saveReview=async(item,skill,report,current)=>{
    if(!current())return false;
    const reviews={...item.reviews,[skill]:report};
    if(await options.save({...item,reviews})===false)return false;
    item.reviews=reviews;
    return true;
  };
  const type=(selector,text)=>{
    const field=el(selector);
    field.value=text;
    field.dispatchEvent(new w.Event('input',{bubbles:true}));
  };
  const click=s=>el(s).click();
  const show=()=>w.Review.show(options);
  const ready=()=>until(()=>el('[data-mr-copy="en"]')?.disabled===false);
  const open=async()=>{
    click('[data-rv-manual]');
    if(skill==='writing')await ready();
  };
  const download=async kind=>{
    click('[data-mr-download="'+kind+'"]');await tick();
    const [op,payload]=calls.at(-1);
    assert.equal(op,'exportPaper');
    assert.match(payload.name,/^[A-Za-z0-9_-]{1,150}\.(txt|json)$/);
    return kind==='txt'?payload.data:JSON.parse(payload.data);
  };
  const check=async value=>{
    type('[data-mr-result]',typeof value==='string'?value:JSON.stringify(value));
    click('[data-mr-check]');
    await until(()=>el('[data-mr-error]')?.textContent||!el('[data-mr-summary]')?.hidden);
  };
  const save=async()=>{click('[data-mr-apply]');await until(()=>!d.open||el('[data-mr-error]')?.textContent);};
  return {w,el,d,calls,copied,saves,record,prefs,options,show,open,ready,click,type,download,check,save};
}

const rating=(evidence,band=7)=>({band,confidence:'medium',evidence,reason:'A <b>synthetic</b> explanation.',next:'Give another example.'});
function scored(reply){
  reply.tasks.forEach(({criteria},i)=>{
    for(const c of Object.values(criteria))Object.assign(c,rating(answers[i].split(' ').slice(0,4).join(' '),i?7:6));
  });
  return reply;
}

domTest('keyless bilingual writing prompts and scoped exports do not call any provider',async t=>{
  const {el,calls,copied,record,prefs,saves,show,open,click,download}=fixture(t);
  show();await open();
  assert.equal(calls.length,0);
  for(const lang of ['en','zh']){click('[data-mr-copy="'+lang+'"]');await tick();}
  assert.match(copied[0],/JSON response template/);
  assert.match(copied[1],/JSON 返回模板/);
  for(const text of copied){
    assert.ok(text.includes(answers[0])&&text.includes(answers[1]));
    assert.doesNotMatch(text,/UNRELATED|example\.invalid|local-paper-private-id|1234567890000|Describe a journey/);
  }
  assert.equal(el('[data-mr-preview]').value,copied[1]);
  assert.equal(await download('txt'),copied[1]);
  const request=await download('json');
  assert.equal(request.prompt,copied[1]);
  assert.equal(request.lang,'zh');
  assert.deepEqual(request.recordings,[]);
  assert.deepEqual(await download('example'),request.example);
  assert.equal((await download('schema')).oneOf.length,3);
  assert.ok(calls.every(([op])=>op==='exportPaper'));
  assert.equal(saves.length,0);
  assert.equal(record.reviews,undefined);
  assert.equal(prefs.aiEnabled,false);
});

domTest('manual writing validation precedes explicit save, and correctable errors preserve prior reviews',async t=>{
  const {el,d,record,saves,show,open,download,check,save,click}=fixture(t);
  record.reviews={reading:{estimate:8}};
  show();await open();
  const response=scored(await download('example'));
  await check('```json\n'+JSON.stringify(response)+'\n```');
  assert.equal(el('[data-mr-error]').textContent,'');
  assert.match(el('[data-mr-summary]').textContent,/6\.5/);
  assert.doesNotMatch(el('[data-mr-summary]').innerHTML,/<b>synthetic<\/b>/);
  assert.equal(record.reviews.writing,undefined);
  assert.equal(saves.length,0);
  await save();
  assert.equal(d.open,false);
  assert.equal(el('[data-mr-pane]'),null);
  assert.equal(record.reviews.writing.source,'external');
  assert.equal(record.reviews.writing.estimate,6.5);
  assert.equal(record.reviews.reading.estimate,8);
  assert.match(el('.report').textContent,/Manually imported/);
  assert.match(el('.report').innerHTML,/&lt;b&gt;synthetic/);
  assert.doesNotMatch(saves[0],/response template|oirp-review-request|UNRELATED-MODEL/);
  const prior=record.reviews.writing;
  await open();
  await check('{');
  assert.match(el('[data-mr-error]').textContent,/complete JSON/);
  await check({...response,binding:'0'.repeat(64)});
  assert.match(el('[data-mr-error]').textContent,/binding/);
  const wrong=structuredClone(response);
  wrong.tasks[0].criteria.TA.evidence='Not in this response.';
  await check(wrong);
  assert.match(el('[data-mr-error]').textContent,/TA\.evidence/);
  assert.equal(record.reviews.writing,prior);
  assert.equal(saves.length,1);
  await check(response);
  assert.match(el('[data-mr-apply]').textContent,/Replace/);
  click('[data-close]');
  assert.equal(record.reviews.writing,prior);
  await open();
  await check(response);
  await save();
  assert.equal(saves.length,2);
  assert.notEqual(record.reviews.writing,prior);
});

domTest('changing an answer after preview forces a fresh match and failed saves roll back',async t=>{
  const {el,d,options,record,show,open,download,check,save}=fixture(t);
  const prior={type:'writing',lang:'en',estimate:5,flags:[],reviews:[]};
  record.reviews={writing:prior};
  options.save=async()=>false;
  show();await open();
  const response=scored(await download('example'));
  await check(response);
  record.results[0].answers[1]='A different answer.';
  await save();
  assert.match(el('[data-mr-error]').textContent,/binding/);
  assert.equal(record.reviews.writing,prior);
  record.results[0].answers[1]=answers[0];
  await check(response);
  await save();
  assert.match(el('[data-mr-error]').textContent,/save locally/);
  assert.equal(d.open,true);
  assert.equal(record.reviews.writing,prior);
  assert.equal(el('[data-mr-check]').disabled,false);
});

domTest('Chinese UI, UTF-8 file import, file limits, malformed input and clipboard recovery',async t=>{
  const {w,el,d,calls,copied,show,open,download,click,record,save}=fixture(t,{lang:'zh'});
  w.navigator.clipboard.writeText=async()=>{throw Error('denied');};
  w.document.execCommand=()=>false;
  show();await open();
  assert.match(d.textContent,/手动 AI 评分/);
  click('[data-mr-copy="zh"]');await tick();
  const preview=el('[data-mr-preview]');
  assert.equal(preview.selectionEnd,preview.value.length);
  assert.equal(el('[data-mr-options]').open,true);
  assert.match(el('[data-mr-status]').textContent,/剪贴板/);
  assert.equal(copied.length+calls.length,0);
  const field=el('[data-mr-file]');
  const useFile=async data=>{
    Object.defineProperty(field,'files',{configurable:true,value:[new Blob([data])]});
    await field.onchange();
  };
  await useFile('x'.repeat(256*1024+1));
  assert.match(el('[data-mr-error]').textContent,/256 KiB/);
  await useFile(new Uint8Array([255,255,192]));
  assert.match(el('[data-mr-error]').textContent,/UTF-8/);
  const response=scored(await download('example'));
  await useFile('\ufeff'+JSON.stringify(response));
  assert.equal(el('[data-mr-error]').textContent,'');
  click('[data-mr-check]');
  await until(()=>!el('[data-mr-summary]').hidden);
  await save();
  assert.equal(record.reviews.writing.estimate,6.5);
  assert.match(el('.report').textContent,/外部评分/);
});

domTest('transcript review cannot award timed fluency or pronunciation and keeps draft out of history',async t=>{
  const {record,options,saves,el,open,show,ready,download,type,check,save}=fixture(t,{skill:'speaking'});
  show();await open();
  assert.equal(el('[data-mr-mode="audio"]').disabled,true);
  assert.equal(el('[data-mr-copy="en"]').disabled,true);
  type('[data-mr-transcript]',transcript);
  await ready();
  const request=await download('json');
  assert.equal(request.material.transcript,transcript);
  assert.equal(request.mode,'text');
  assert.doesNotMatch(request.prompt,/library visits|UNRELATED|base64/);
  const reply=request.example,c=reply.tasks[0].criteria;
  c.LR=rating('particularly in spring');c.GRA=rating('I usually travel');
  for(const key of ['P','FC']){
    const invalid=structuredClone(reply);
    invalid.tasks[0].criteria[key]=rating('I usually travel');
    await check(invalid);
    assert.match(el('[data-mr-error]').textContent,/transcript/);
  }
  await check(reply);await save();
  const report=record.reviews.speaking;
  assert.equal(report.estimate,null);
  assert.equal(report.reviews[0].tasks[0].criteria.FC.band,null);
  assert.equal(report.reviews[0].tasks[0].criteria.LR.band,7);
  assert.ok(!saves[0].includes(transcript));
  options.prefs.lang='zh';
  show();
  assert.match(el('.report').textContent,/非官方/);
  assert.equal(el('[data-rv-transcript]').value,transcript);
  assert.match(el('[data-rv-manual]').textContent,/手动/);
});

function pcmWav(tone,{seconds=10,hz=16000,extra=false}={}){
  const raw=Buffer.alloc(seconds*hz*2);
  for(let i=0;i<raw.length;i+=2)raw.writeInt16LE((i%16<8?1:-1)*tone,i);
  const header=Buffer.alloc(extra?56:44);
  header.write('RIFF');
  header.writeUInt32LE(header.length-8+raw.length,4);
  header.write('WAVEfmt ',8);
  header.writeUInt32LE(16,16);
  header.writeUInt16LE(1,20);header.writeUInt16LE(1,22);
  header.writeUInt32LE(hz,24);header.writeUInt32LE(hz*2,28);
  header.writeUInt16LE(2,32);header.writeUInt16LE(16,34);
  if(extra){header.write('JUNK',36);header.writeUInt32LE(3,40);header.write('abc',44);}
  header.write('data',header.length-8);header.writeUInt32LE(raw.length,header.length-4);
  return {base64:Buffer.concat([header,raw]).toString('base64'),raw};
}
domTest('audio is opt-in, WAV exports preserve all frames and the validated report excludes source media',async t=>{
  const samples=[pcmWav(1000),pcmWav(0,{seconds:1,extra:true}),pcmWav(2000),pcmWav(3000)];
  const clips=samples.map(({base64},i)=>({base64,part:[1,1,2,3][i],prompt:'Synthetic prompt '+(i+1)}));
  const {record,saves,el,calls,open,show,ready,download,type,check,save,click}=fixture(t,{skill:'speaking',clips});
  show();type('[data-rv-transcript]',transcript);await open();await ready();
  assert.equal(el('[data-mr-wav]'),null);
  assert.equal(calls.length,0);
  click('[data-mr-mode="audio"]');await ready();
  assert.equal(calls.length,0);
  const request=await download('json');
  assert.equal(request.mode,'audio');
  assert.equal(request.material.transcript,'');
  assert.deepEqual(request.recordings.map(r=>r.offset),[0,10,11,21]);
  assert.deepEqual(request.recordings.map(r=>r.clip),[1,null,2,3]);
  assert.doesNotMatch(JSON.stringify(request),/base64|RIFF|I usually travel/);
  click('[data-mr-wav="all"]');await tick();
  assert.equal(calls.length,2);
  const [op,combined]=calls.at(-1);
  assert.equal(op,'export');
  assert.equal(combined.name,'OIRP-interview.wav');
  assert.equal(combined.base64,true);
  const bin=Buffer.from(combined.data,'base64');
  assert.equal(bin.readUInt32LE(4),bin.length-8);
  assert.equal(bin.readUInt32LE(40),bin.length-44);
  assert.equal(bin.readUInt32LE(24),16000);
  assert.deepEqual(bin.subarray(44),Buffer.concat(samples.map(s=>s.raw)));
  click('[data-mr-wav="3"]');await tick();
  assert.equal(calls.at(-1)[1].name,'OIRP-clip-3.wav');
  assert.equal(calls.at(-1)[1].data,clips[2].base64);
  const reply=request.example;
  Object.values(reply.tasks[0].criteria).forEach((c,i)=>{
    const clip=i%3+1;
    Object.assign(c,rating('Synthetic clip '+clip),{part:clip,clip,start:0.2,end:1.5});
  });
  const stale=structuredClone(reply);
  stale.tasks[0].criteria.FC.end=45;
  await check(stale);assert.match(el('[data-mr-error]').textContent,/start.*end/);
  await check(reply);await save();
  const report=record.reviews.speaking;
  assert.equal(report.estimate,7);
  assert.equal(report.reviews[0].tasks[0].criteria.LR.clip,3);
  assert.doesNotMatch(saves[0],/base64|OIRP-interview\.wav|I usually travel/);
  assert.deepEqual(calls.map(c=>c[0]),['exportPaper','export','export']);
});

domTest('silence never yields an audio prompt and mixed rates still allow individual downloads',async t=>{
  const clips=[{part:1,base64:pcmWav(0,{seconds:1}).base64}];
  const {el,calls,open,show,ready,click,d}=fixture(t,{skill:'speaking',clips});
  show();await open();click('[data-mr-mode="audio"]');
  await until(()=>el('[data-mr-status]').textContent.includes('No usable audio'));
  assert.equal(el('[data-mr-wav]'),null);
  assert.equal(el('[data-mr-copy="en"]').disabled,true);
  d.close();
  clips.push({part:2,base64:pcmWav(800,{seconds:1,hz:8000}).base64});
  await open();click('[data-mr-mode="audio"]');await ready();
  click('[data-mr-wav="all"]');await tick();
  assert.match(el('[data-mr-status]').textContent,/individual clips/);
  assert.equal(calls.length,0);
  click('[data-mr-wav="2"]');await tick();
  assert.equal(calls[0][1].data,clips[1].base64);
});

domTest('closing or remounting results prevents stale callbacks, and an unavailable paper cannot be reviewed',async t=>{
  const {el,options,saves,open,show,download,check,click,d}=fixture(t);
  show();await open();
  const reply=scored(await download('example'));
  await check(reply);
  const old=el('[data-mr-apply]');
  d.close();
  await open();
  d.dispatchEvent(new d.ownerDocument.defaultView.Event('close'));
  assert.equal(d.open,true);
  old.click();await tick();
  assert.equal(saves.length,0);
  await check(reply);
  options.paper=null;
  show();click('[data-mr-apply]');await tick();
  assert.equal(saves.length,0);
  d.close();
  assert.equal(el('[data-rv-manual]').disabled,true);
});

domTest('pending API review locks the manual entry until its own result is available',async t=>{
  const {w,el,prefs,open,show,click}=fixture(t);
  prefs.aiEnabled=true;
  let finish;
  w.nativeCall=async op=>{
    assert.equal(op,'ai');
    await new Promise(resolve=>{finish=resolve;});
    throw Error('HTTP 403');
  };
  show();click('[data-rv-grade]');click('[data-rv-send]');
  await until(()=>finish);
  show();
  assert.equal(el('[data-rv-manual]').disabled,true);
  finish();
  await until(()=>!el('[data-rv-manual]').disabled);
  await open();
  assert.ok(el('[data-mr-preview]').value.includes(answers[0]));
});

domTest('an optional transcript changes the speech binding, and both sources must agree',async t=>{
  const clips=[{part:1,base64:pcmWav(800,{seconds:1}).base64,prompt:'How do you travel?'}];
  const {el,open,show,ready,download,type,check,click}=fixture(t,{skill:'speaking',clips});
  show();type('[data-rv-transcript]',transcript);await open();await ready();
  click('[data-mr-mode="audio"]');await ready();
  const audio=await download('json');
  click('[data-mr-include]');await ready();
  const both=await download('json');
  assert.equal(audio.material.transcript,'');
  assert.equal(both.material.transcript,transcript);
  assert.notEqual(audio.binding,both.binding);
  await check(audio.example);
  assert.match(el('[data-mr-error]').textContent,/binding/);
  const c=both.example.tasks[0].criteria;
  c.LR={...rating('The buses are crowded.'),part:1,clip:1,start:0,end:0.5};
  await check(both.example);
  assert.match(el('[data-mr-error]').textContent,/LR\.evidence/);
  c.LR.evidence='travel by bike';
  await check(both.example);
  assert.equal(el('[data-mr-error]').textContent,'');
  click('[data-mr-mode="text"]');await ready();
  assert.ok(el('[data-mr-summary]').hidden&&el('[data-mr-apply]').hidden);
  assert.equal(el('[data-mr-wav]'),null);
});

domTest('legacy history, oversized pasted JSON, a delayed file read and cancellation never overwrite a newer draft',async t=>{
  const {w,d,el,record,open,show,type,check,click,saves}=fixture(t);
  delete record.paperKey;
  show();await open();
  await check('中'.repeat(90000));
  assert.match(el('[data-mr-error]').textContent,/256 KiB/);
  let finish;
  const field=el('[data-mr-file]');
  Object.defineProperty(field,'files',{value:[{size:4,arrayBuffer:()=>new Promise(resolve=>{finish=resolve;})}]});
  const waiting=field.onchange();
  type('[data-mr-result]','my newer draft');
  finish(new TextEncoder().encode('null'));
  await waiting;
  assert.equal(el('[data-mr-result]').value,'my newer draft');
  w.navigator.clipboard.writeText=async()=>{throw Error();};
  w.document.execCommand=command=>command==='copy';
  click('[data-mr-copy="en"]');await tick();
  assert.match(el('[data-mr-status]').textContent,/copied/);
  assert.equal(el('[data-mr-options]').open,false);
  click('[data-mr-cancel]');
  assert.equal(d.open,false);
  assert.equal(saves.length,0);
  await open();
  assert.equal(el('[data-mr-result]').value,'');
});

domTest('an unchanged response template cannot erase feedback and partial replacement needs explicit consent',async t=>{
  const {el,record,saves,show,open,download,check,save,click,d}=fixture(t);
  show();await open();
  await check(scored(await download('example')));await save();
  const prior=record.reviews.writing;
  assert.equal(prior.estimate,6.5);
  await open();
  const blank=await download('example');
  await check(blank);
  assert.match(el('[data-mr-summary]').textContent,/no verified ratings/i);
  assert.equal(el('[data-mr-apply]').disabled,true);
  el('[data-mr-apply]').click();await tick();
  assert.equal(d.open,true);
  assert.equal(record.reviews.writing,prior);
  assert.equal(saves.length,1);
  blank.tasks[0].criteria.TA=rating('Local library visits rose');
  await check(blank);
  assert.equal(el('[data-mr-apply]').disabled,true);
  click('[data-mr-replace-partial]');
  assert.equal(el('[data-mr-apply]').disabled,false);
  await check(blank);
  assert.equal(el('[data-mr-replace-partial]').checked,false);
  assert.equal(el('[data-mr-apply]').disabled,true);
  assert.equal(record.reviews.writing,prior);
  click('[data-mr-replace-partial]');await save();
  assert.equal(saves.length,2);
  assert.equal(record.reviews.writing.estimate,null);
  assert.equal(record.reviews.writing.reviews[0].tasks[0].criteria.TA.band,7);
});
