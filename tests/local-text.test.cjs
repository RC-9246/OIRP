'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
for (const module of ['local-text','core','drafts','shelf','session','grader','manual-grades','paper-media','paper-pdf'])
  require('../web/'+module+'.js');

const {LocalText,Drafts,Session,ManualGrades,PaperShelf,PaperMedia,PaperPDF}=globalThis;
const en=english=>english, zh=(english,chinese)=>chinese;
const error=LocalText.error;
const source=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
function translated(value){
  const english=error(value,en),chinese=error(value,zh);
  assert.notEqual(english,error(null,en),'unrecognized diagnostic '+String(value));
  assert.notEqual(chinese,error(null,zh),'unrecognized diagnostic '+String(value));
  assert.doesNotMatch(english,/[\u3400-\u9fff]/u);
  assert.match(chinese,/[\u3400-\u9fff]/u);
  assert.doesNotMatch(chinese,/请对照模板核对此字段/);
  assert.notEqual(chinese,english);
}

test('paper validation keeps the precise field, item number and limits in each language',()=>{
  const draft=Drafts.blank();
  draft.paper.id='synthetic';draft.paper.title='Unit test';
  draft.paper.reading=Array.from({length:3},()=>({
    title:'A local exercise',paragraphs:[{text:'The clock is blue.'}],
    groups:[{instruction:'Answer briefly.',kind:'short',items:[{n:3,prompt:'What colour?',key:[]}]}]
  }));
  const raw=JSON.stringify(draft);
  const report=Drafts.inspect(draft);
  assert.ok(report.issues.length>=4);
  for(const issue of report.issues) translated(issue.message);
  const at='reading[0].groups[0].items[0].n';
  assert.throws(()=>Core.validateSkill(draft.paper,'reading'),e=>{
    assert.equal(error(e,en),e.message);
    assert.ok(error(e,zh).startsWith(at+' — '));
    assert.match(error(e,zh),/第 1 题.*40/);
    return true;
  });
  assert.equal(JSON.stringify(draft),raw);
  draft.paper.reading[0].groups[0].kind=undefined;
  assert.throws(()=>Drafts.parse(draft),e=>{
    assert.match(error(e,zh),/^reading\[0\]\.groups\[0\]\.kind — .*JSON 值/);
    return true;
  });
  draft.paper.reading[0].groups[0].kind='unlisted';
  assert.throws(()=>Drafts.parse(draft),e=>{
    assert.match(error(e,zh),/^reading\[0\]\.groups\[0\]\.kind — .*题型/u);
    return true;
  });
  for(const message of ['expected 1–120 entries','expected 40 entries','expected an integer from 1 to 250',
    'expected non-empty text up to 24000 characters','expected text up to 100 characters',
    'media header or dimensions do not match image/png','Expected 150 words.','expected 250 words',
    'Attach the audio for part 4.','Audio for Part 2 could not be decoded. Check the local recording.',
    'draft.sources[511].ref — missing field','writing[0].chart.series[2].values[7] — invalid chart value']) {
    translated(message);
    const digits=message.match(/\d+/g)||[];
    assert.deepEqual((error(message,zh).match(/\d+/g)||[]).slice(0,digits.length),digits);
  }
});

test('manual review language can differ from UI language and never changes scoring gates',async()=>{
  const input={type:'writing',track:'Academic',answers:['The number of town halls grew.','A park benefits residents.'],
    prompts:[{prompt:'Summarise the trend.'},{prompt:'Discuss local parks.'}]};
  const packet=await ManualGrades.prepare(input,{attemptId:11,paperKey:'synthetic',lang:'en',mode:'text'});
  const reply=structuredClone(packet.example);
  reply.tasks[1].criteria.TR.band=6.33;
  await assert.rejects(ManualGrades.validate(packet,reply),e=>{
    translated(e);
    assert.match(error(e,zh),/^tasks\[1\]\.criteria\.TR\.band · .*半分/);
    assert.equal(error(e,en),e.message);
    return true;
  });
  reply.binding='0'.repeat(64);
  await assert.rejects(ManualGrades.validate(packet,reply),e=>{
    assert.match(error(e,zh),/^binding \/ skill \/ mode · .*不匹配/);
    return true;
  });
  const speaking=await ManualGrades.prepare({type:'speaking',prompts:{card:'Describe a trip.'},transcript:'The trip was fun.'},
    {attemptId:12,paperKey:'synthetic',lang:'zh',mode:'text'});
  const incoming=structuredClone(speaking.example);
  for(const code of ['P','FC']){
    const c=incoming.tasks[0].criteria[code];
    c.band=6;
    await assert.rejects(ManualGrades.validate(speaking,incoming),e=>{
      translated(e);
      assert.ok(error(e,en).startsWith('tasks[0].criteria.'+code+' · A transcript'));
      assert.equal(error(e,zh),e.message);
      return true;
    });
    c.band=null;
  }
  for(const message of ['tasks[0].criteria.LR.clip / part · Use a non-quiet clip ID from the manifest and its matching part.',
    'tasks[0].criteria.GRA.start / end · Cite a non-silent interval in seconds from the beginning of that clip.',
    'tasks[1].errors[2].why · 请填写不超过 600 字符的非空文本。',
    'tasks[0].criteria.CC.reason · Enter non-empty text up to 1200 characters.',
    'HTTP 429 · Review failed. Check the URL, credentials, model and input limits.',
    'Reviewer returned HTTP 403. Check the endpoint, model and credentials.',
    'Reviewer returned HTTP 404. Check the final endpoint and model.']) translated(message);
});

test('library, PDF, media and strict clock produce localized actionable diagnostics offline',async()=>{
  const shelf=PaperShelf.create(async()=>'{');
  await assert.rejects(shelf.init(),e=>{assert.match(error(e,zh),/题库索引/);return true});
  await assert.rejects(PaperPDF.open(null),e=>{assert.match(error(e,zh),/PDF/);return true});
  await assert.rejects(PaperMedia.inspect('not an audio file','audio'),e=>{assert.match(error(e,zh),/WAV/);return true});
  assert.throws(()=>Session.create('full','strict',[1,1,1,1]),e=>{
    translated(e);
    assert.match(error(e,zh),/28.*32.*练习/);
    return true;
  });
  const ok=Session.create('full','strict',[450,450,450,450],0);
  assert.equal(ok.deadline,1920000);
  for (const message of ['Library record exceeds 4 MiB.','Stored document exceeds 160 MiB.',
    'Invalid document or over 160 MiB.','Review withheld because the provider echoed a credential.']) translated(message);
});

test('macOS, Windows and browser bridge diagnostics have two language choices',()=>{
  // These are the fixed strings surfaced by the native and browser bridges.
  // Computed errors such as status codes are exercised with sample data above.
  const suites=[
    ['mac/',['Policy','Media','Provider','Shell','Library'],'.swift'],
    ['windows/',['DesktopRequest','Policy','Bridge','Provider','LocalFiles','Speech','Microphone','AudioMath'],'.cs'],
    ['browser/',['host','speech-tracks'],'.js'],
    ['web/',['shelf','session'],'.js']
  ];
  for(const [dir,names,extension] of suites){
    const seen=new Set();
    for(const name of names){
      const code=source(dir+name+extension);
      const fixed=/(?:\b(?:Error|TypeError|BridgeError|LocalError)\(|\b(?:reply|callback\?)\(nil, |\b(?:warning|problem|migrationError)\s*[:=]\s*|\?\? )['"]([^'"\r\n]+)['"](?:\)|,|;|\r?\n)/g;
      for (const [,message] of code.matchAll(fixed)) {
        if (!message.includes('\\(')) seen.add(message);
      }
    }
    assert.ok(seen.size>=12,dir);
    for(const message of seen) translated(message);
  }
  const pdf=source('web/paper-pdf.js').split('const messages = {')[1].split('};')[0];
  for(const [,message] of pdf.matchAll(/[A-Z]+:\s*'([^']+)'/g)) translated(message);
});

test('untrusted text, JSON excerpts, credentials, local paths and invented fields are withheld',()=>{
  const secret='syntheticPrivateNote';
  const invalid='{'+secret+'}';
  let syntax;
  try{JSON.parse(invalid)}catch(e){syntax=e}
  assert.match(error(syntax,zh),/JSON/);
  assert.match(error(syntax,en),/JSON/);
  const draft=Drafts.blank();draft.paper[secret]='unknown';
  assert.throws(()=>Drafts.parse(draft),e=>{
    assert.match(error(e,zh),/^draft\.paper — .*字段/);
    assert.ok(!error(e,en).includes(secret));
    return true;
  });
  const cases=[undefined,null,Symbol('test'),Object.create(null),{get message(){throw Error(secret)}},
    syntax,syntax.message,secret,'__proto__','constructor',secret.repeat(50000),
    '服务端信息 '+secret,'/home/'+secret+'/sample.txt','https://example.invalid/'+secret,
    'Unsupported '+secret,'Bearer '+secret,'draft.'+secret+' — expected an object',
    'reading[1].groups[0].title — '+secret,'tasks[0].criteria.P · '+secret,
    'Local speech interrupted: '+secret,'unsupported field '+secret,'HTTP 401 · <div>'+secret+'</div>',
    'Reviewer returned HTTP 404. Check the final endpoint and model. '+secret,
    'Invalid key.\n'+secret,'expected 10 entries<script>'+secret+'</script>'];
  for(const value of cases) for(const tr of [en,zh]) {
    const shown=error(value,tr);
    assert.ok(shown && shown.length<250);
    assert.ok(!shown.includes(secret));
    assert.doesNotMatch(shown,/[<>\r\n]|example\.invalid|__proto__|Bearer/);
  }
  assert.match(error({name:'QuotaExceededError',message:secret},zh),/空间/);
  assert.match(error({name:'NotAllowedError',message:secret},zh),/权限/);
});
