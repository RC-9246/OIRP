'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('../web/core.js');
require('../web/drafts.js');
require('../web/paper-media.js');
require('../web/shelf.js');
require('../web/listening.js');
require('../web/reading.js');
const {PaperShelf,Drafts,LISTENING,READING,WRITING}=globalThis;

// Original OIRP questions and synthetic, short, distinct PCM fixtures. Audio
// duration and playback checks are the responsibility of the import UI.
function sample(title='An original test') {
  const wav=Buffer.alloc(364);
  wav.write('RIFF'); wav.writeUInt32LE(356,4); wav.write('WAVEfmt ',8);
  wav.writeUInt32LE(16,16); wav.writeUInt16LE(1,20); wav.writeUInt16LE(1,22);
  wav.writeUInt32LE(16000,24); wav.writeUInt32LE(32000,28);
  wav.writeUInt16LE(2,32); wav.writeUInt16LE(16,34);
  wav.write('data',36); wav.writeUInt32LE(320,40);
  const track=i=>{
    wav.writeInt16LE(i,44);
    return 'data:audio/wav;base64,'+wav.toString('base64');
  };
  return structuredClone({version:1,id:'original-paper',title,track:'Academic',
    listening:LISTENING.map((part,i)=>({...part,audio:track(i+1)})),reading:READING,writing:WRITING,
    speaking:{intro:['What do you enjoy?'],card:'Describe a public garden.',
      follow:['When did you go?'],discussion:['Who looks after gardens?']}});
}

function local(legacy='') {
  const records=new Map();
  const api={records,legacy,strict:false,events:[],before:null,after:null};
  api.call=async(op,params={})=>{
    if(api.strict) throw Error('Timed test');
    const {id,data}=params;
    api.events.push({op,id,delete:data===''});
    if(op.endsWith('Library')) assert.match(id,/^(?:index|p-[a-f0-9]{32})$/);
    api.before?.(op,params);
    let result;
    switch(op) {
      case 'loadLibrary': result=records.get(id)??''; break;
      case 'saveLibrary':
        assert.equal(typeof data,'string');
        if(data) {JSON.parse(data);records.set(id,data)} else records.delete(id);
        result=true; break;
      case 'loadPaper': result=api.legacy; break;
      case 'savePaper': assert.equal(data,'');api.legacy='';result=true;break;
      default: assert.fail('Unexpected bridge operation '+op);
    }
    api.after?.(op,params);
    return result;
  };
  api.open=()=>PaperShelf.create(api.call);
  api.index=()=>JSON.parse(records.get('index'));
  return api;
}

test('separate imports, immutable revision history, local approval and display alias survive restart',async()=>{
  const host=local(), shelf=host.open();
  assert.deepEqual((await shelf.init()).active,[]);
  const first=sample();
  const entry=await shelf.add(first);
  assert.match(entry.key,/^p-[0-9a-f]{32}$/);
  assert.equal(entry.complete,true);
  assert.equal(entry.approved,false);
  assert.deepEqual(entry.skills,['listening','reading','writing','speaking']);
  const unchanged=host.records.get(entry.key);
  const second=await shelf.add(first);
  assert.notEqual(second.key,entry.key);
  assert.equal((await shelf.approve(entry.key)).approved,true);
  const renamed=await shelf.rename(entry.key,'  试卷一  ');
  assert.equal(renamed.title,'试卷一');
  assert.equal(renamed.approved,true);
  assert.equal(host.records.get(entry.key),unchanged);
  const changed=sample('Corrected edition');
  changed.speaking.card='Describe a station.';
  const edition=await shelf.update(entry.key,changed);
  assert.equal(edition.title,'试卷一');
  assert.equal(edition.revision,2);
  assert.equal(edition.previous,entry.key);
  assert.equal(edition.root,entry.key);
  assert.equal(edition.approved,false);
  await assert.rejects(shelf.approve(entry.key),/latest/);
  await assert.rejects(shelf.update(entry.key,first),/latest/);
  await assert.rejects(shelf.remove(entry.key),/latest/);
  await assert.rejects(shelf.rename(entry.key,'stale'),/latest/);
  const restored=host.open();
  const snapshot=await restored.init();
  assert.equal(snapshot.entries.length,3);
  assert.deepEqual(snapshot.active,[edition.key,second.key]);
  assert.deepEqual(restored.list(),[edition,second]);
  assert.deepEqual(await restored.get(entry.key),Drafts.parse(first));
  assert.deepEqual(await restored.get(edition.key),Drafts.parse(changed));
  assert.equal(restored.find(entry.key).approved,true);
  assert.equal(host.records.get(entry.key),unchanged);
  assert.ok((await restored.approve(edition.key)).approved);
  assert.equal((await restored.update(edition.key,changed)).approved,false);
});

test('stored audio decides approval, while repairs preserve blocked revisions and their answer keys',async()=>{
  const shelf=local().open(),paper=sample();
  const reviewed=sample().listening;
  assert.deepEqual(PaperMedia.trackIssues(reviewed),[]);
  const silent=Buffer.from(paper.listening[1].audio.split(',')[1],'base64');
  silent.writeInt16LE(0,44);
  paper.listening[1].audio='data:audio/wav;base64,'+silent.toString('base64');
  const bad=await shelf.add(paper);
  assert.equal(bad.complete,true);
  await assert.rejects(shelf.approve(bad.key,reviewed),/Part 2.*silent/);
  assert.equal(shelf.find(bad.key).approved,false);
  const revised=sample();
  revised.listening[1].audio=revised.listening[2].audio;
  const duplicate=await shelf.update(bad.key,revised);
  await assert.rejects(shelf.approve(duplicate.key),/Part 2.*Part 3.*identical/);
  assert.equal(shelf.find(duplicate.key).approved,false);
  const fixed=await shelf.update(duplicate.key,sample());
  assert.equal((await shelf.approve(fixed.key,reviewed)).approved,true);
  assert.deepEqual((await shelf.get(bad.key)).paper,paper);
  assert.deepEqual((await shelf.get(duplicate.key)).paper,revised);
  assert.deepEqual((await shelf.get(fixed.key)).paper,sample());
});

test('partial and blank drafts remain editable, cannot be approved and carry no imported trust',async()=>{
  const host=local(), shelf=host.open(), draft=Drafts.blank();
  const blank=await shelf.add(draft);
  assert.equal(blank.title,'Untitled paper');
  assert.deepEqual(await shelf.get(blank.key),draft);
  Object.assign(draft.paper,{id:'local',title:'Writing only',writing:WRITING,track:'General Training'});
  draft.sources.push({ref:'Task 1',page:'4',note:'Synthetic fixture'});
  draft.missing.push('Listening is not included.');
  const save=shelf.update(blank.key,draft);
  draft.paper.title='Late edit';
  const part=await save;
  assert.equal(part.title,'Writing only');
  assert.deepEqual(part.skills,['writing']);
  assert.equal(part.complete,false);
  await assert.rejects(shelf.approve(part.key),/every section/);
  const saved=await shelf.get(part.key);
  assert.deepEqual(saved.sources,draft.sources);
  assert.deepEqual(saved.missing,draft.missing);
  await assert.rejects(shelf.add({...saved,approved:true}),/unsupported/);
  await assert.rejects(shelf.update(part.key,{...saved,paper:{...saved.paper,id:'../../file'}}));
  const snapshot=await shelf.init();
  snapshot.entries[1].approved=true;
  shelf.find(part.key).skills.push('reading');
  shelf.list()[0].title='Different';
  saved.paper.title='Changed after reading';
  assert.deepEqual(shelf.find(part.key),part);
  assert.equal((await shelf.get(part.key)).paper.title,part.title);
  const complete=Drafts.parse(sample());
  complete.missing.push('Check the source first.');
  const unresolved=await shelf.update(part.key,complete);
  assert.equal(unresolved.complete,false);
  await assert.rejects(shelf.approve(unresolved.key));
});

test('v1 migration is idempotent, preserves history on update and never resurrects a deleted paper',async()=>{
  const legacy=JSON.stringify(sample()), alias='custom-1749837464123';
  const host=local(legacy), shelf=host.open();
  const index=await shelf.init(alias), first=index.legacyKey;
  assert.ok(first);
  assert.equal(host.legacy,legacy);
  assert.equal(shelf.find(alias).key,first);
  assert.equal(shelf.find(alias).approved,false);
  assert.deepEqual((await shelf.get(alias)).paper,sample());
  assert.equal((await shelf.init('custom-111')).legacyKey,first);
  assert.equal(shelf.find('custom-111'),null);
  const edition=await shelf.update(first,sample('Newer'));
  const other=await shelf.add(sample('Independent'));
  const restored=host.open();
  await restored.init(edition.key);
  assert.deepEqual(restored.list(),[edition,other]);
  assert.equal((await restored.get(alias)).paper.title,sample().title);
  assert.equal((await restored.get(edition.key)).paper.title,'Newer');
  assert.deepEqual(await restored.remove(edition.key),{removed:[first,edition.key,alias],pending:false});
  assert.equal(host.legacy,'');
  assert.equal(host.records.has(first),false);
  assert.equal(host.records.has(edition.key),false);
  assert.equal(restored.find(alias),null);
  assert.equal(await restored.get(first),null);
  host.legacy=legacy;
  assert.equal((await restored.init(alias)).legacyKey,null);
  assert.deepEqual(restored.list(),[other]);
  assert.equal(host.legacy,legacy);
});

test('migration survives invalid data and quota failure, preserves unrelated legacy replacements',async()=>{
  const host=local('{bad private content'), shelf=host.open();
  const failed=await shelf.init('custom-3');
  assert.match(failed.migrationError,/migrate/);
  assert.doesNotMatch(failed.migrationError,/private/);
  assert.equal(host.records.size,0);
  assert.equal(host.legacy,'{bad private content');
  const legacy=JSON.stringify(sample());
  host.legacy=legacy;
  host.before=(op,{id})=>{if(op==='saveLibrary' && id!=='index') throw Error('Quota')};
  assert.match((await shelf.init('custom-3')).migrationError,/migrate/);
  assert.equal(host.legacy,legacy);
  assert.deepEqual(shelf.list(),[]);
  host.before=null;
  const {legacyKey}=await shelf.init('custom-3');
  assert.ok(legacyKey);
  assert.equal(shelf.find('custom-3').key,legacyKey);
  const changed=JSON.stringify(sample('New old-format data'));
  host.legacy=changed;
  await shelf.remove(legacyKey);
  assert.equal(host.legacy,changed);
  assert.deepEqual((await shelf.init('custom-3')).active,[]);
});

test('body failure and interrupted activation keep existing answers associated with the approved revision',async()=>{
  const host=local(), shelf=host.open();
  const original=await shelf.add(sample());
  await shelf.approve(original.key);
  for(const stage of ['reserve','body','activate']) {
    host.before=(op,{id,data})=>{
      if(op!=='saveLibrary' || !data) return;
      if(id==='index' && stage==='reserve' && JSON.parse(data).pending.length) throw Error('Quota');
      if(id!=='index' && stage==='body') throw Error('Quota');
      if(id==='index' && stage==='activate' && JSON.parse(data).entries.length>1) throw Error('Quota');
    };
    await assert.rejects(shelf.update(original.key,sample('Uncommitted')),/Quota/);
    host.before=null;
    assert.deepEqual([...host.records.keys()].sort(),[original.key,'index'].sort());
    assert.equal(shelf.list()[0].approved,true);
    assert.equal(shelf.list()[0].key,original.key);
    assert.deepEqual((await shelf.get(original.key)).paper,sample());
  }
  host.after=(op,{id})=>{if(op==='saveLibrary' && id==='index') throw Error('Lost acknowledgement')};
  assert.equal((await shelf.update(original.key,sample('Committed'))).revision,2);
  assert.equal(host.index().entries.length,2);
});

test('recovery removes staged bodies after a simulated crash and keeps committed bodies',async()=>{
  const host=local(), shelf=host.open();
  const first=await shelf.add(sample());
  let down=false;
  host.before=()=>{if(down) throw Error('Disconnected')};
  host.after=(op,{id})=>{if(op==='saveLibrary' && id!=='index') down=true};
  await assert.rejects(shelf.update(first.key,sample('Incomplete write')),/Disconnected/);
  assert.equal(host.index().pending.length,1);
  assert.ok(host.records.has(host.index().pending[0]));
  down=false;host.after=null;
  const reopened=host.open();
  assert.deepEqual((await reopened.init()).pending,[]);
  assert.equal(host.records.size,2);
  assert.deepEqual(reopened.list(),[first]);
  host.after=(op,{id,data})=>{
    if(op==='saveLibrary' && id==='index' && JSON.parse(data).entries.length===2) down=true;
  };
  await assert.rejects(shelf.update(first.key,sample('Committed before crash')),/Disconnected/);
  down=false;host.after=null;
  const recovered=await reopened.init();
  assert.equal(recovered.entries.length,2);
  assert.equal((await reopened.get(recovered.active[0])).paper.title,'Committed before crash');
  assert.deepEqual((await reopened.get(first.key)).paper,sample());
});

test('interrupted deletion retries physical cleanup and never detaches unrelated revisions',async()=>{
  const host=local(JSON.stringify(sample())), shelf=host.open();
  const key=(await shelf.init('custom-5')).legacyKey;
  const other=await shelf.add(sample('Other paper'));
  host.before=(op,{id,data})=>{
    if(op==='savePaper' || (op==='saveLibrary' && id===key && data==='')) throw Error('Unavailable');
  };
  const result=await shelf.remove(key);
  assert.equal(result.pending,true);
  assert.deepEqual(host.index().pending,[key]);
  assert.equal(await shelf.get('custom-5'),null);
  assert.deepEqual(shelf.list(),[other]);
  assert.ok(host.legacy && host.records.get(key));
  host.before=null;
  const restored=host.open();
  assert.deepEqual((await restored.init('custom-5')).pending,[]);
  assert.equal(host.legacy,'');
  assert.equal(host.records.has(key),false);
  assert.deepEqual(restored.list(),[other]);
});

test('concurrent instances preserve disjoint writes and reject stale updates, including after host refusal',async()=>{
  const host=local(), a=host.open(), b=host.open();
  await Promise.all([a.init(),b.init()]);
  const [one,two]=await Promise.all([a.add(sample('One')),b.add(sample('Two'))]);
  const [edit,stale,alias]=await Promise.allSettled([
    b.update(one.key,sample('Current')),a.update(one.key,sample('Stale')),a.rename(two.key,'Renamed')]);
  assert.equal(edit.status,'fulfilled');
  assert.equal(stale.status,'rejected');
  assert.match(stale.reason.message,/latest/);
  assert.equal(alias.status,'fulfilled');
  host.strict=true;
  await assert.rejects(a.add(sample()),/Timed test/);
  await assert.rejects(a.get(one.key),/Timed test/);
  await assert.rejects(a.remove(two.key),/Timed test/);
  host.strict=false;
  const status=await b.init();
  assert.deepEqual(status.active,[edit.value.key,two.key]);
  assert.equal(status.entries.length,3);
  assert.deepEqual(b.list(),[edit.value,alias.value]);
});

test('invalid IDs, bad aliases, damaged indexes and changed content fail closed',async()=>{
  const host=local(), shelf=host.open();
  const entry=await shelf.add(sample());
  for(const key of ['../../paper','index','__proto__','custom-../x',entry.key+'/file',null,{},[entry.key]]) {
    assert.equal(shelf.find(key),null);
    assert.equal(await shelf.get(key),null);
    await assert.rejects(shelf.remove(key),/latest/);
  }
  assert.equal(host.events.some(e=>e.id && ![entry.key,'index'].includes(e.id)),false);
  for(const title of ['','  ','a'.repeat(301),'<script>x</script>','https://example.org','A\nB','a\u202E']) {
    await assert.rejects(shelf.rename(entry.key,title),/title/);
  }
  const raw=host.records.get('index');
  for(const modify of [
    i=>i.pending.push('../paper'), i=>i.pending.push(entry.key),
    i=>i.active.push(entry.key), i=>i.entries[0].previous=entry.key,
    i=>i.entries[0].revision=0,i=>i.entries[0].key='../../other',i=>i.entries[0].approved='true',
    i=>i.entries[0].title='<img src=x>',i=>i.legacyKey=entry.key
  ]) {
    const index=JSON.parse(raw);modify(index);host.records.set('index',JSON.stringify(index));
    const before=host.events.length;
    await assert.rejects(shelf.init(),/Invalid local paper index/);
    assert.equal(host.events.length-before,1);
    assert.ok(host.records.has(entry.key));
  }
  host.records.set('index','{');
  await assert.rejects(shelf.add(sample()),/index/);
  host.records.set('index','文'.repeat(1_500_000));
  await assert.rejects(shelf.init(),/4 MiB/);
  host.records.set('index',raw);
  host.records.set(entry.key,JSON.stringify(Drafts.parse(sample('A different paper'))));
  await assert.rejects(shelf.approve(entry.key),/changed/);
  await assert.rejects(shelf.get(entry.key),/changed/);
  assert.equal(shelf.find(entry.key).approved,false);
  host.records.delete(entry.key);
  await assert.rejects(shelf.get(entry.key),/Missing/);
});
