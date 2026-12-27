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
      else {assert.equal(marker,'!');calls.set(id,JSON.parse(data));}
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
