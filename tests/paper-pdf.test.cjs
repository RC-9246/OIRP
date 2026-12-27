'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const {createHash} = require('node:crypto');
const {version,integrity,pins} = require('../tools/paper-pdf.cjs');
const read = name=>fs.readFileSync(path.resolve(__dirname,'..',name),'utf8').replaceAll('\r\n','\n');
const digest = text=>createHash('sha256').update(text).digest('hex');
const chunks=['paper-pdf-data0.js','paper-pdf-data1.js'];
const expected=[
  '64aa8ec209bf84401f08e9d290599ec9463a092125ffe3d8da467d8b9f5f78d3',
  'a2be6b7d1e62d4d2f86325a14c58bd13457ccd77f20676eb4ffb2336d167ec7c'
];
test('Pinned, text-only PDF.js assets and Apache notices survive packaging',()=>{
  const license=read('licenses/pdfjs-dist.txt');
  assert.equal(digest(license),pins.LICENSE);
  const room={};
  for(const [index,name] of chunks.entries()){
    const text=read('web/'+name);
    assert.equal(digest(text),expected[index]);
    assert(text.includes(license)&&text.includes(version)&&text.includes(integrity));
    vm.runInNewContext(text,room);
  }
  const source=room.oirpPdfSource0+room.oirpPdfSource1;
  assert.equal(source.split('@licstart').length,3);
  assert.doesNotMatch(source,/\bimport\(|\beval\(|\bnew Function\(/);
  new vm.Script(source);
});

// Exercise host cancellation deterministically. The real renderer and visual
// pixel checks run in tests/paper-pdf-flow.js, not in this worker test double.
function host({available=true,stalled=false,badScript=false}={}) {
  const info={loaded:[],timers:new Set(),terminated:0,revoked:0};
  const room={
    Blob,File,ArrayBuffer,Uint8Array,
    URL:{
      createObjectURL:blob=>{info.code=blob;return 'blob:local-only'},
      revokeObjectURL:url=>{assert.equal(url,'blob:local-only');info.revoked++}
    },
    document:{
      createElement:name=>{assert.equal(name,'script');return {remove(){}}},
      head:{append(script){
        const index=chunks.indexOf(script.src);
        assert(index!==-1);
        info.loaded.push(script.src);
        if (badScript) {script.onerror();return}
        room['oirpPdfSource'+index]='/* test double */';
        script.onload();
      }}
    },
    setTimeout(callback,delay) {
      info.timers.add(callback);
      info.delay=delay;
      return callback;
    },
    clearTimeout(id){info.timers.delete(id)}
  };
  if(available)room.Worker=class{
    constructor(url){assert.equal(url,'blob:local-only')}
    postMessage(data,transfer){
      if(data.bytes) {
        assert.equal(transfer[0],data.bytes.buffer);
        info.received=data.bytes;
        if(!stalled)queueMicrotask(()=>this.onmessage({data:{count:2}}));
      }
    }
    terminate(){info.terminated++}
  };
  vm.runInNewContext(read('web/paper-pdf.js'),room);
  return {...room.PaperPDF,info};
}
const envelope=()=>new File(['%PDF-1.7\nexample-marker\n%%EOF\n'],'untrusted-name.pdf');
test('Local limits and PDF file checks run before any parser script is loaded',async()=>{
  const {open,info,limits}=host();
  await assert.rejects(open(new File(['not PDF'],'document.htm')),{code:'FILE'});
  await assert.rejects(open(new File(['%PDF-1.7'],'bad.pdf')),{code:'FORMAT'});
  await assert.rejects(open(new File(['<html>\n%%EOF'],'bad.pdf')),{code:'FORMAT'});
  await assert.rejects(open(new File([],'empty.pdf')),{code:'SIZE'});
  await assert.rejects(open(new File([new Uint8Array(limits.bytes+1)],'big.pdf')),{code:'SIZE'});
  assert.deepEqual(info.loaded,[]);
  assert.equal(info.timers.size,0);
  await assert.rejects(host({available:false}).open(envelope()),{code:'UNSUPPORTED'});
  await assert.rejects(host({badScript:true}).open(envelope()),{code:'UNSUPPORTED'});
});
test('Only fixed code enters the worker. Timeout kills an in-flight page and releases its URL',async()=>{
  const {open,info,limits}=host();
  const doc=await open(envelope());
  assert.deepEqual(info.loaded,chunks);
  assert.match(Buffer.from(info.received).toString(),/example-marker/);
  assert.doesNotMatch(await info.code.text(),/example-marker|untrusted-name/);
  assert.equal(info.revoked,1);
  const first=doc.page(1);
  await assert.rejects(doc.page(2),{code:'BUSY'});
  assert.equal(info.delay,limits.ms);
  assert.equal(info.timers.size,1);
  for (const fire of info.timers) fire();
  await assert.rejects(first,{code:'TIMEOUT'});
  await assert.rejects(doc.page(1),{code:'CLOSED'});
  doc.close();
  assert.equal(info.terminated,1);
  assert.equal(info.revoked,1);
  assert.equal(info.timers.size,0);
});
test('Opening timeout revokes the worker URL even when the parser sends nothing',async()=>{
  const {open,info}=host({stalled:true});
  const pending=open(envelope());
  await new Promise(resolve=>setImmediate(resolve));
  assert(info.received);
  for (const fire of info.timers) fire();
  await assert.rejects(pending,{code:'TIMEOUT'});
  assert.equal(info.terminated,1);
  assert.equal(info.revoked,1);
  assert.equal(info.timers.size,0);
});
