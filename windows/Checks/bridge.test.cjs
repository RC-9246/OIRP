// Exercise the exact pre-document script from the desktop shell with an
// in-memory stand-in for WebView2's two string-message endpoints.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const code=fs.readFileSync(path.join(__dirname,'../Bridge.cs'),'utf8')
  .split('private const string Script="""')[1].split('""";')[0];

function browser(url,embedded=false){
  const parts=new Map(),calls=new Map();
  let receive;
  const ctx=vm.createContext({location:{href:url},chrome:{webview:{
    addEventListener(event,cb){assert.equal(event,'message');receive=cb;},
    postMessage(message){
      const split=message.indexOf(':'),id=Number(message.slice(0,split));
      const marker=message[split+1],chunk=message.slice(split+2);
      assert.ok(chunk.length<=262144 && chunk.isWellFormed());
      const data=(parts.get(id)||'')+chunk;
      if(marker==='+')parts.set(id,data);
      else {
        assert.equal(marker,'!');
        if(data.startsWith('@')){
          const end=data.indexOf('\n');
          assert(end>=1 && end<4096);
          calls.set(id,{...JSON.parse(data.slice(1,end)),document:data.slice(end+1)});
        } else calls.set(id,JSON.parse(data));
      }
    }
  }}});
  ctx.window=ctx.self=ctx;
  ctx.top=embedded?{}:ctx;
  vm.runInContext(code,ctx);
  return {ctx,calls,reply: (id,tag,piece)=>receive({data:id+':'+tag+piece})};
}

test('only the trusted entry document receives the bridge',()=>{
  for(const origin of ['https://example.org/', 'https://oirp.local/file.html', 'about:blank']){
    assert.equal(browser(origin).ctx.oirpHost,undefined);
  }
  assert.equal(browser('https://oirp.local/index.html',true).ctx.oirpHost,undefined);
});
test('the Windows smoke script parses and each failure checkpoint has an approved label',()=>{
  const smoke=fs.readFileSync(path.join(__dirname,'../WindowsSmoke.cs'),'utf8').split('"""')[1];
  const diagnostics=fs.readFileSync(path.join(__dirname,'../SmokeDiagnostics.cs'),'utf8');
  new vm.Script(smoke);
  const labels=Array.from(smoke.matchAll(/window\.oirpSmokeStage='([^']+)';/g),match=>match[1]);
  assert.ok(labels.includes('startup')&&labels.includes('library')&&labels.includes('result'));
  for(const label of [...labels,'track2','track3','track4'])assert.ok(diagnostics.includes('"'+label+'"'));
});
test('library documents preserve UTF-16 boundaries, raw text, empty reads and cancellation',async()=>{
  const {ctx,calls,reply}=browser('https://oirp.local/index.html');
  ctx.document={querySelector:()=>null};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'../../web/ui.js'),'utf8'),ctx);
  const id='p-'+'c'.repeat(32), data=JSON.stringify({title:'卷一📖',source:'"\\📚'.repeat(150000)});
  const save=ctx.nativeCall('saveLibrary',{id,data});
  const load=ctx.nativeCall('loadLibrary',{id});
  const index=ctx.nativeCall('loadLibrary',{id:'index'});
  const download=ctx.nativeCall('exportPaper',{name:'题卷.txt',data:'read\n'+data});
  assert.equal(calls.get(1).document===data,true);
  assert.equal(calls.get(1).id,id);
  assert.equal(calls.get(1).op,'saveLibrary');
  assert.equal(calls.get(2).op,'loadLibrary');
  assert.equal(calls.get(4).document==='read\n'+data,true);
  assert.equal(calls.get(4).name,'题卷.txt');
  reply(2,'+',data.slice(0,5));
  reply(3,'=','');
  reply(1,'!','true');
  reply(2,'=',data.slice(5));
  reply(4,'!','false');
  assert.equal(await save,true);
  assert.equal((await load)===data,true);
  assert.equal(await index,'');
  assert.equal(await download,false);
  const failure=ctx.nativeCall('loadLibrary',{id});
  reply(5,'?','"Invalid library document."');
  await assert.rejects(failure,/Invalid library/);
  for(const payload of [{data:123},{data:'\0'},{data:'\ud800'},{data:'abc',base64:true}]){
    await assert.rejects(ctx.nativeCall('exportPaper',{name:'example.txt',...payload}),/plain document/);
    await assert.rejects(ctx.nativeCall('saveLibrary',{id,...payload}),/plain document/);
  }
  assert.equal(calls.size,5);
});
test('large imports, Unicode, interleaved replies and rejection propagation',async()=>{
  const {ctx,calls,reply}=browser('https://oirp.local/index.html');
  assert.equal(ctx.oirpWindows,true);
  const data='a'.repeat(262134)+'📕'.repeat(380000);
  const p=ctx.oirpHost('savePaper',{data});
  const q=ctx.oirpHost('loadPaper');
  assert.equal(calls.get(1).data,data);
  assert.equal(calls.get(1).op,'savePaper');
  assert.equal(calls.get(2).op,'loadPaper');
  reply(2,'+','"A long ');
  reply(1,'!','true');
  reply(2,'!','answer"');
  assert.equal(await p,true);
  assert.equal(await q,'A long answer');
  const denied=ctx.oirpHost('export',{name:'test.txt'});
  reply(3,'?','"Disabled in strict mode."');
  await assert.rejects(denied,/Disabled in strict mode/);
});
