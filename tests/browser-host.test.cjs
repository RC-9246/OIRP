// Browser bridge acceptance checks. No microphone, persistent credentials or external network.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const read = name => fs.readFileSync(path.join(__dirname,'..','browser',name),'utf8');
const profile = {slot:'primary',endpoint:'https://example.invalid/v1/chat/completions'};
const body = JSON.stringify({model:'sample',messages:[{role:'user',content:'Original sample'}]});

function browser(options={}) {
  const events = new EventTarget(), calls = [];
  const sandbox = {
    isSecureContext:true, navigator:{onLine:true}, URL, Blob, TextEncoder, TextDecoder,
    Response, AbortController, Uint8Array, Float32Array, atob, btoa,
    setTimeout, clearTimeout, addEventListener:events.addEventListener.bind(events),
    removeEventListener:events.removeEventListener.bind(events),
    fetch:async (...args)=>{calls.push(args);return new Response('{"choices":[]}')},
    ...options
  };
  sandbox.window=sandbox;
  vm.runInNewContext(read('host.js'),sandbox);
  assert.equal(sandbox.oirpWeb,true);
  return {call:sandbox.oirpHost,events,calls,sandbox};
}

// Minimal, asynchronous transaction double. Aborted writes never commit.
function storage() {
  const rows = new Map();
  let busy=false;
  const db={
    puts:[],
    createObjectStore(){},
    transaction(){
      assert.equal(busy,false,'overlapping transaction');
      busy=true;
      const tx = {objectStore:()=>({
        put:(value,id)=>{
          db.puts.push([id,value instanceof Blob?'blob':typeof value]);
          return run(()=>rows.set(id,value));
        },
        get:id=>run(()=>rows.get(id)),
        delete:id=>run(()=>rows.delete(id))
      })};
      function run(action){
        const request={};
        setImmediate(()=>{
          busy=false;
          if(db.fail){
            const fail=db.fail;
            db.fail=false;
            request.error=tx.error=typeof fail==='function'?fail():null;
            tx.onabort();
            return;
          }
          request.result=action();
          request.onsuccess?.();
          tx.oncomplete();
        });
        return request;
      }
      return tx;
    }
  };
  return {db,rows,indexedDB:{open(){
    const request={result:db};
    setImmediate(()=>{request.onupgradeneeded?.();request.onsuccess();});
    return request;
  }}};
}

test('Web saves in order, survives reload and a failed commit, separates imported material',async()=>{
  const {rows,indexedDB,db}=storage(), {call,calls}=browser({indexedDB});
  assert.equal(await call('load'),'');
  const data=JSON.stringify({prefs:{},history:[],active:{lastSeen:91,deadline:123}});
  const paper=JSON.stringify({id:'custom',key:['sample answer']});
  await Promise.all([call('save',{data:'{}'}),call('save',{data}),call('savePaper',{data:paper})]);
  const reloaded=browser({indexedDB}).call;
  assert.equal(await reloaded('load'),data);
  assert.equal(await reloaded('loadPaper'),paper);
  db.fail=true;
  await assert.rejects(reloaded('save',{data:'{"invalid":true}'}));
  assert.equal(await reloaded('load'),data);
  await assert.rejects(call('save',{data:'{}!'}));
  await call('savePaper',{data:''});
  assert.equal(await reloaded('loadPaper'),'');
  assert.equal(rows.size,1);
  assert.equal(calls.length,0);
});

test('Large Unicode papers use one UTF-8 Blob and reload after a failed replacement',async()=>{
  const {rows,indexedDB,db}=storage(), {call}=browser({indexedDB});
  const previous=JSON.stringify({title:'Legacy paper'});
  rows.set('paper',previous);
  assert.equal(await call('loadPaper'),previous);
  const data=JSON.stringify({title:'原创卷',audio:'A'.repeat(8*1024*1024)});
  await call('savePaper',{data});
  assert.ok(rows.get('paper') instanceof Blob);
  assert.equal(rows.get('paper').size,Buffer.byteLength(data));
  db.fail=true;
  await assert.rejects(call('savePaper',{data:previous}));
  const reload=browser({indexedDB}).call;
  assert.equal(await reload('loadPaper'),data);
  await reload('savePaper',{data:''});
  assert.equal(await reload('loadPaper'),'');
  assert.equal(rows.size,0);
});

const paperA='p-'+'1234567890abcdef'.repeat(2), paperB='p-'+'b'.repeat(32);
const example=JSON.stringify({title:'原创试卷',key:['Blue'],version:1});
const blobFailure={name:'UnknownError',message:'Error preparing Blob/File data to be stored in object store'};

test('WebKit Blob preparation failure retries the same paper as text once, before queued operations',async()=>{
  const {indexedDB,db}=storage(), {call,calls}=browser({indexedDB});
  const data=JSON.stringify({title:'原创试卷',audio:'A'.repeat(8*1024**2)});
  for(const [op,read,id] of [['savePaper','loadPaper','paper'],['saveLibrary','loadLibrary','library:'+paperA]]){
    db.puts.length=0;
    db.fail=()=>blobFailure;
    const [saved,loaded]=await Promise.all([call(op,{id:paperA,data}),call(read,{id:paperA})]);
    assert.equal(saved,true);
    assert.equal(loaded===data,true);
    assert.deepEqual(db.puts,[[id,'blob'],[id,'string']]);
  }
  assert.equal(calls.length,0);
});

test('WebKit retry is limited to the exact Blob failure and preserves the last committed paper',async()=>{
  const {indexedDB,db}=storage(), {call}=browser({indexedDB});
  const data=JSON.stringify({audio:'A'.repeat(8*1024**2)});
  await call('saveLibrary',{id:paperA,data:example});
  for(const failure of [{...blobFailure,name:'QuotaExceededError'},{...blobFailure,name:'NotAllowedError'},
    {...blobFailure,message:'Unrelated error'},null]){
    db.puts.length=0;
    db.fail=()=>failure;
    await assert.rejects(call('saveLibrary',{id:paperA,data}),/storage failed/);
    assert.equal(db.puts.length,1);
  }
  db.puts.length=0;
  db.fail=()=>{db.fail=()=>blobFailure; return blobFailure;};
  await assert.rejects(call('saveLibrary',{id:paperA,data}),/storage failed/);
  assert.equal(db.puts.length,2);
  assert.equal(await call('loadLibrary',{id:paperA}),example);
  db.puts.length=0;
  db.fail=()=>blobFailure;
  await assert.rejects(call('saveLibrary',{id:'index',data:'[]'}),/storage failed/);
  assert.equal(db.puts.length,1);
});

test('WebKit retry is cancelled on strict mode or loss of page ownership',async()=>{
  const data=JSON.stringify({audio:'A'.repeat(8*1024**2)});
  for(const op of ['savePaper','saveLibrary']){
    const {indexedDB,db,rows}=storage(), {call,events}=browser({indexedDB});
    db.fail=()=>{call('setStrict',{value:true}); return blobFailure;};
    await assert.rejects(call(op,{id:paperA,data}),/timed/);
    assert.equal(db.puts.length,1);
    await call('setStrict',{value:false});
    db.fail=()=>{events.dispatchEvent(new Event('pagehide')); return blobFailure;};
    await assert.rejects(call(op,{id:paperA,data}),/page has closed/);
    assert.equal(db.puts.length,2);
    assert.equal(rows.size,0);
  }
});

test('Library revisions and index survive reload independently of the legacy paper and session',async()=>{
  const {rows,indexedDB,db}=storage(), {call,calls}=browser({indexedDB});
  const old='{"title":"Legacy paper"}', session='{"history":[]}', index=JSON.stringify([paperA,paperB]);
  await call('save',{data:session});
  await call('savePaper',{data:old});
  assert.equal(await call('loadLibrary',{id:'index'}),'');
  const large=JSON.stringify({title:'音频',audio:'x'.repeat(8*1024**2)});
  const results=await Promise.all([call('saveLibrary',{id:paperA,data:example}),
    call('saveLibrary',{id:paperB,data:large}),call('saveLibrary',{id:'index',data:index})]);
  assert.deepEqual(results,[true,true,true]);
  assert.equal(rows.size,5);
  assert.equal([...rows.values()].filter(v=>v instanceof Blob && v.size===Buffer.byteLength(large)).length,1);
  const reload=browser({indexedDB}).call;
  assert.equal(await reload('loadLibrary',{id:'index'}),index);
  assert.equal(await reload('loadLibrary',{id:paperA}),example);
  assert.equal(await reload('loadLibrary',{id:paperB}),large);
  db.fail=true;
  await assert.rejects(reload('saveLibrary',{id:paperA,data:'{}'}),/storage failed/);
  assert.equal(await reload('loadLibrary',{id:paperA}),example);
  await assert.rejects(reload('saveLibrary',{id:'index',data:'{'}));
  assert.equal(await reload('loadLibrary',{id:'index'}),index);
  assert.equal(await reload('saveLibrary',{id:paperB,data:''}),true);
  assert.equal(await reload('loadLibrary',{id:paperB}),'');
  assert.equal(await reload('loadLibrary',{id:paperA}),example);
  assert.equal(await reload('saveLibrary',{id:'index',data:''}),true);
  assert.equal(await reload('loadLibrary',{id:paperA}),example);
  assert.equal(await reload('loadPaper'),old);
  assert.equal(await reload('load'),session);
  assert.equal(calls.length,0);
});

test('Library validates IDs, UTF-8 index limits and stored byte counts without changing other documents',async()=>{
  const {rows,indexedDB}=storage(),{call}=browser({indexedDB});
  for(const id of [undefined,null,1,{},[paperA],'','paper','session','constructor','../index','Index',
    'index\n',paperA+'0',paperA.slice(0,-1),paperA.toUpperCase(),'p-'+'x'.repeat(32)]){
    for(const op of ['saveLibrary','loadLibrary'])await assert.rejects(call(op,{id,data:example}),/library/i);
  }
  assert.equal(rows.size,0);
  const MiB=1024**2;
  const limit='"'+'纸'.repeat(Math.floor((4*MiB-2)/3))+'  "';
  assert.equal(Buffer.byteLength(limit),4*MiB);
  await call('saveLibrary',{id:'index',data:limit});
  await assert.rejects(call('saveLibrary',{id:'index',data:limit+' '}),/4 MiB/);
  assert.equal(await call('loadLibrary',{id:'index'}),limit);
  await assert.rejects(call('saveLibrary',{id:paperA,data:42}));
  await assert.rejects(call('saveLibrary',{id:paperA,data:'invalid JSON'}));
  await assert.rejects(call('saveLibrary',{id:paperA,data:' '.repeat(160*MiB+1)}),/160 MiB/);
  const [key]=rows.keys();
  rows.set(key,new Blob([limit+' ']));
  await assert.rejects(call('loadLibrary',{id:'index'}),/4 MiB/);
  rows.set(key,{wrong:true});
  await assert.rejects(call('loadLibrary',{id:'index'}));
  assert.equal(await call('saveLibrary',{id:'index',data:'[]'}),true);
});

test('Library observes tab ownership and rejects reads or mutations during a timed test',async()=>{
  const {indexedDB,rows}=storage();
  const blocked=browser({indexedDB,navigator:{locks:{request:async(name,options,callback)=>{
    assert.equal(name,'OIRP-Web:local');
    assert.equal(options.ifAvailable,true);
    return callback(null);
  }}}}).call;
  for(const op of ['loadLibrary','saveLibrary'])
    await assert.rejects(blocked(op,{id:paperA,data:example}),/another tab/);
  assert.equal(rows.size,0);
  const {call}=browser({indexedDB});
  const pending=call('saveLibrary',{id:paperA,data:example});
  const checked=assert.rejects(pending,/timed/);
  await call('setStrict',{value:true});
  await checked;
  for(const op of ['loadLibrary','saveLibrary','exportPaper'])
    await assert.rejects(call(op,{id:paperA,data:example,name:'test.json'}),/timed/);
  await call('setStrict',{value:false});
  assert.equal(await call('loadLibrary',{id:paperA}),'');
  assert.equal(await call('saveLibrary',{id:paperA,data:example}),true);
});

test('Library downloads text or JSON as UTF-8 with a safe filename and does not send a request',async()=>{
  const clicks=[],blobs=[],revoked=[];
  const {call,calls}=browser({
    URL:{createObjectURL:file=>{blobs.push(file);return 'blob:local'+blobs.length},
      revokeObjectURL:url=>revoked.push(url)},
    document:{createElement:()=>({click(){clicks.push(this.download)},remove(){}}),body:{append(){}}},
    setTimeout:callback=>callback()
  });
  for(const name of ['../paper.json','paper.json.html','test.wav','file.txt\n','a/b.txt','a\\b.json','.json'])
    await assert.rejects(call('exportPaper',{name,data:example}));
  await assert.rejects(call('exportPaper',{name:'sample.txt',data:[]}));
  await assert.rejects(call('exportPaper',{name:'sample.txt',data:' '.repeat(160*1024**2+1)}));
  await assert.rejects(call('exportPaper',{name:'sample.json',data:example,base64:true}));
  assert.equal(await call('exportPaper',{name:'OIRP-example.json',data:example}),true);
  assert.equal(await call('exportPaper',{name:'OIRP-zh_CN.txt',data:'请只整理原创内容。'}),true);
  assert.deepEqual(clicks,['OIRP-example.json','OIRP-zh_CN.txt']);
  assert.match(blobs[0].type,/^application\/json/);
  assert.match(blobs[1].type,/^text\/plain/);
  assert.equal(await blobs[0].text(),example);
  assert.equal(await blobs[1].text(),'请只整理原创内容。');
  assert.deepEqual(revoked,['blob:local1','blob:local2']);
  assert.equal(calls.length,0);
});

test('Strict guard and tab-only credentials, with one exact recipient per slot',async()=>{
  const {call,calls,events}=browser();
  const key='dummy-test-value';
  await call('keySet',{...profile,key});
  assert.equal(await call('keyHas',profile),true);
  assert.equal(await call('keyHas',{...profile,slot:'secondary'}),false);
  assert.equal(calls.length,0);
  await assert.rejects(call('ai',{...profile,endpoint:profile.endpoint+'/',body,useStored:true}));
  await call('setStrict',{value:true});
  const close=new Event('beforeunload',{cancelable:true});
  events.dispatchEvent(close);
  assert.ok(close.defaultPrevented);
  for (const op of ['ai','keySet','keyHas','savePaper','export'])
    await assert.rejects(call(op,{...profile,body,key}),/timed/);
  assert.equal(calls.length,0);
  await call('setStrict',{value:false});
  assert.equal(await call('ai',{...profile,body,useStored:true}),'{"choices":[]}');
  const [address,request]=calls[0];
  assert.equal(address,profile.endpoint);
  assert.equal(request.headers.Authorization,'Bearer '+key);
  assert.equal(request.body,body);
  for(const [field,value] of Object.entries({credentials:'omit',method:'POST',mode:'cors',
    redirect:'error',cache:'no-store',referrerPolicy:'no-referrer'}))assert.equal(request[field],value);
  events.dispatchEvent(new Event('pagehide'));
  assert.equal(await call('keyHas',profile),false);
  await assert.rejects(call('ai',{...profile,body,useStored:true}));
});

test('Web rejects invalid recipients and request shapes before network access',async()=>{
  const {call,calls}=browser();
  for (const endpoint of ['http://example.invalid/chat','http://127.1/','http://localhost:0/',
    'https://a:b@example.invalid/','https://example.invalid/?','https://example.invalid/#',
    'https://example.invalid/a\\b','data:text/plain,test','http://127.0.0.1.evil.invalid/'])
    await assert.rejects(call('ai',{...profile,endpoint,body}));
  for(const override of [{key:'key\rinjection'},{body:'[]'},{body:'{"model":"x","messages":[]}'},{slot:'other'}])
    await assert.rejects(call('ai',{...profile,body,...override}));
  assert.equal(calls.length,0);
  const offline=browser({navigator:{onLine:false}});
  await assert.rejects(offline.call('ai',{...profile,body}),/offline/i);
  assert.equal(offline.calls.length,0);
  await offline.call('ai',{...profile,endpoint:'http://[::1]:1234/chat',body});
  assert.equal(offline.calls[0][1].headers.Authorization,undefined);
});

test('Transport errors, echoes, cancelled requests and oversized responses are withheld',async()=>{
  const key='dummy-test-value';
  for(const fetch of [async()=>{throw Error(key)},async()=>new Response(key,{status:400}),
    async()=>new Response('{"message":"dummy-test-value"}'),
    async()=>new Response('{"message":"dummy-test-\\u0076alue"}'),
    async()=>new Response('{"choices":[]}',{headers:{'content-length':String(9*1024**2)}})]){
    await assert.rejects(browser({fetch}).call('ai',{...profile,body,key}),e=>!e.message.includes(key));
  }
  const {call}=browser({fetch:async(_url,{signal})=>new Promise((_,reject)=>
    signal.addEventListener('abort',()=>reject(Error('network aborted'))))});
  const pending=call('ai',{...profile,body});
  await call('setStrict',{value:true});
  await assert.rejects(pending);
});

test('Examiner uses local English only, waits for playback and can be cancelled',async()=>{
  const voices=[{lang:'en-GB',localService:false},{lang:'zh-CN',localService:true},{lang:'en-US',localService:true}];
  let now=0,utterance;
  const {call}=browser({performance:{now:()=>now},speechSynthesis:{
    getVoices:()=>voices,speak:value=>{utterance=value},cancel(){}
  },SpeechSynthesisUtterance:class{constructor(text){this.text=text;}}});
  const speaking=call('speak',{text:'Check headphones.'});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(utterance.voice,voices[2]);
  now+=1800;
  utterance.onend();
  assert.equal(await speaking,true);
  const again=call('speak',{text:'Done.'});
  const late=utterance.onend;
  await call('stopSpeech');
  assert.equal(await again,false);
  const next=call('speak',{text:'Thanks.'});
  late(); // An old completion cannot advance or cancel the new prompt.
  now+=160;
  utterance.onend();
  assert.equal(await next,true);
  voices.pop();
  await assert.rejects(call('speak',{text:'No cloud.'}));
});

test('Examiner rejects empty playback even after a clock jump or a delayed voice start',async()=>{
  let now=0,wall=0,u;
  const {call}=browser({performance:{now:()=>now},Date:{now:()=>wall},speechSynthesis:{
    getVoices:()=>[{lang:'en-US',localService:true}],speak:value=>{u=value},cancel(){}
  },SpeechSynthesisUtterance:class{}});
  await call('setStrict',{value:true});
  const say=()=>call('speak',{text:'What do you like about it?'});
  const silent=say();
  wall+=5000;
  u.onend();
  await assert.rejects(silent,/offline English voice/);
  const queued=say();
  now+=1800;
  u.onstart();
  u.onend();
  await assert.rejects(queued,/offline English voice/);
  const spoken=say();
  u.onstart();
  now+=180;
  wall-=10000;
  u.onstart(); // A duplicate event must not reset the first start.
  const end=u.onend;
  end();
  end();
  assert.equal(await spoken,true);
});

test('Microphone rejects unsafe context before capture',async()=>{
  let opened=false;
  const {call}=browser({isSecureContext:false,navigator:{mediaDevices:{getUserMedia(){opened=true}}}});
  await assert.rejects(call('record'));
  assert.equal(opened,false);
});

test('Worklet batches PCM, flushes the last partial block and never monitors mic output',()=>{
  let Processor;
  const received=[];
  vm.runInNewContext(read('pcm-worker.js'),{
    AudioWorkletProcessor:class{constructor(){this.port={postMessage:v=>received.push(v)}}},
    registerProcessor:(name,type)=>{Processor=type}, Float32Array
  });
  const capture=new Processor(), silence=new Float32Array(128);
  for(let i=0;i<19;i++)capture.process([[new Float32Array(128).fill(0.25)]],[[silence]]);
  capture.port.onmessage({data:'stop'});
  assert.equal(received.pop(),'done');
  assert.equal(received.reduce((sum,a)=>sum+a.length,0),19*128);
  assert.ok(received.every(a=>a.every(v=>v===0.25)));
  assert.ok(silence.every(v=>v===0));
});

test('Browser state drops temporary credentials, flags and audio while preserving essays',async()=>{
  const {indexedDB,rows}=storage();
  const {call}=browser({indexedDB});
  const key='synthetic-placeholder';
  const state={history:[{answers:['An original response.'],clips:[{base64:'private fixture'}]}],
    prefs:{profiles:[{...profile,key,useStored:true}],secret:key,apiKey:key}};
  await call('save',{data:JSON.stringify(state)});
  const value=await call('load');
  assert.ok(!value.includes(key) && !value.includes('private fixture'));
  assert.deepEqual(JSON.parse(value),{history:[{answers:['An original response.']}],
    prefs:{profiles:[{...profile,useStored:false}]}});
  assert.deepEqual([...rows.values()],[value]);
});

function device(hz=16000) {
  const track={readyState:'live',stop(){this.readyState='ended'}};
  const stream={getTracks:()=>[track],getAudioTracks:()=>[track]};
  const microphone={};
  const navigator={mediaDevices:{getUserMedia:async()=>stream}};
  class AudioContext {
    constructor(){this.state='running';this.sampleRate=hz;this.audioWorklet={
      addModule:async path=>assert.equal(path,'./pcm-worker.js')
    }}
    async resume(){}
    async close(){microphone.closed=true}
    createMediaStreamSource(){return {connect(){},disconnect(){}}}
  }
  class AudioWorkletNode {
    constructor(context,name,config){
      assert.equal(name,'oirp-capture');
      assert.equal(config.channelCount,1);
      microphone.options=config.processorOptions;
      this.port={postMessage:value=>{
        assert.equal(value,'stop');
        this.port.onmessage({data:'done'});
      },close(){}};
      microphone.feed=buffer=>this.port.onmessage({data:buffer});
      microphone.error=()=>this.onprocessorerror?.();
    }
    connect(){}
    disconnect(){}
  }
  // Deterministic sample-rate stand-in exercises the 48 kHz conversion path.
  // Signal fidelity of a browser's own resampler requires a real device test.
  class OfflineAudioContext {
    constructor(channels,count,rate){
      assert.equal(channels,1);
      assert.equal(rate,16000);
      this.count=count;
    }
    createBufferSource(){return {connect(){},start(){}}}
    createBuffer(channels,count,rate){
      assert.equal(channels,1);
      assert.equal(rate,hz);
      return {copyToChannel:data=>{this.input=data}};
    }
    async startRendering(){
      return {getChannelData:()=>Float32Array.from({length:this.count},(_,i)=>this.input[i*3])};
    }
  }
  return {...browser({AudioWorkletNode,AudioContext,OfflineAudioContext,navigator}),microphone,track};
}

test('Mono 16-bit WAV round-trip through the shared grading parser at 16 and 48 kHz input',async()=>{
  const scope={atob};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','web','grader.js'),'utf8'),scope);
  for (const rate of [16000,48000]) {
    const {call,track,microphone}=device(rate);
    await call('record');
    await assert.rejects(call('record'));
    microphone.feed(Float32Array.from({length:rate},(_,i)=>i%2===0?-1:0.5));
    assert.ok(Math.abs(await call('level')-Math.sqrt(0.625))<1e-6);
    const base64=await call('stopRecord'), buffer=Buffer.from(base64,'base64');
    assert.equal(buffer.length,32044);
    assert.equal(buffer.readUInt16LE(22),1);
    assert.equal(buffer.readUInt32LE(24),16000);
    assert.equal(buffer.readUInt16LE(34),16);
    assert.equal(buffer.readInt16LE(44),-32768);
    assert.equal(buffer.readInt16LE(46),16384);
    const preview=scope.Grader.preview({type:'speaking',clips:[{part:1,base64}]},{audio:true});
    assert.equal(preview.clips,1);
    assert.equal(preview.bytes,32044);
    assert.equal(track.readyState,'ended');
    assert.equal(microphone.closed,true);
    assert.equal(await call('level'),0);
  }
});

test('Missing samples, muted microphone and page close do not produce fake recordings',async()=>{
  for(const mode of ['empty','muted','close']){
    const {call,microphone,events,track}=device();
    await call('record');
    if(mode==='muted')microphone.feed(new Float32Array(2048));
    if(mode==='close')events.dispatchEvent(new Event('pagehide'));
    await assert.rejects(call('stopRecord'));
    assert.equal(track.readyState,'ended');
    assert.equal(microphone.closed,true);
  }
});

test('Only a local WAV or JSON download can be requested',async()=>{
  let blob, link;
  const {call,calls}=browser({
    URL:{createObjectURL:value=>{blob=value;return 'blob:local'},revokeObjectURL(){}},
    document:{createElement(){return link={click(){this.clicked=true},remove(){}}},
      body:{append(){}}}, setTimeout:callback=>callback()
  });
  await assert.rejects(call('export',{name:'../../other.json',data:'{}',base64:false}));
  await assert.rejects(call('export',{name:'script.html',data:'{}',base64:false}));
  assert.equal(await call('export',{name:'OIRP-results.json',data:'{}',base64:false}),true);
  assert.equal(link.clicked,true);
  assert.equal(link.download,'OIRP-results.json');
  assert.equal(await blob.text(),'{}');
  assert.equal(await call('export',{name:'OIRP-clip-1.wav',data:btoa('RIFF'),base64:true}),true);
  assert.equal(await blob.text(),'RIFF');
  assert.equal(calls.length,0);
});

test('Bridge sends a real loopback POST and refuses a real redirect without retrying',async t=>{
  // Node fetch exercises HTTP behavior. Only a browser can enforce actual CORS.
  const http=require('node:http');
  const received=[];
  const server=http.createServer(async(req,res)=>{
    let data='';
    for await(const chunk of req)data+=chunk;
    received.push({path:req.url,method:req.method,auth:req.headers.authorization,data});
    if(req.url==='/moved'){
      res.writeHead(307,{Location:'/never-follow'});
      res.end();
    } else {
      res.writeHead(200,{'Content-Type':'application/json'});
      res.end('{"choices":[]}');
    }
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections()}));
  const base='http://127.0.0.1:'+server.address().port;
  const {call}=browser({fetch});
  assert.equal(await call('ai',{...profile,endpoint:base+'/review',body,key:'synthetic-temporary'}),'{"choices":[]}');
  await assert.rejects(call('ai',{...profile,endpoint:base+'/moved',body}));
  assert.deepEqual(received,[
    {path:'/review',method:'POST',auth:'Bearer synthetic-temporary',data:body},
    {path:'/moved',method:'POST',auth:undefined,data:body}
  ]);
});

test('Committed full-test snapshots resume at elapsed time and expire across multiple sections',async()=>{
  const scope={};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','web','session.js'),'utf8'),scope);
  const {Session}=scope;
  const {indexedDB}=storage();
  const {call}=browser({indexedDB});
  const start=5000;
  const active=Session.create('full','strict',[450,450,450,450],start);
  active.answers[1]='marina';
  active.marks[1]={note:'Review this answer.'};
  await call('setStrict',{value:true});
  await call('save',{data:JSON.stringify({active,prefs:{},history:[]})});
  const snapshot=JSON.parse(await browser({indexedDB}).call('load')).active;
  const resumed=Session.catchUp(snapshot,start+600000);
  assert.equal(resumed.deadline,start+1920000);
  assert.equal(Session.locate(resumed,start+600000).offset,150);
  assert.equal(Session.locate(resumed,start+600000).index,1);
  const finished=Session.catchUp(resumed,start+9200000);
  assert.equal(finished.status,'complete');
  assert.equal(finished.results.length,3);
  assert.ok(finished.results.every(result=>result.expired));
  assert.equal(finished.results[0].answers[1],'marina');
  assert.equal(finished.results[0].marks[1].note,'Review this answer.');
  assert.equal(finished.results[2].completedAt,start+9120000);
});

test('a Web listening sample requires the selected local narrator, app volume and real elapsed time',async()=>{
  const narrator={name:'Local IE',voiceURI:'device-ie',lang:'en-IE',localService:true};
  let now=0,utterance;
  const {call}=browser({performance:{now:()=>now},Date:{now:()=>now},speechSynthesis:{
    getVoices:()=>[{lang:'en-US',localService:true},{...narrator,localService:false},{...narrator}],
    speak:u=>{utterance=u},cancel(){}
  },SpeechSynthesisUtterance:class{constructor(text){this.text=text}}});
  const params={text:'This is the headphone check.',sample:{voice:narrator,volume:.32}};
  const first=call('speak',params);
  assert.equal(utterance.voice.voiceURI,'device-ie');
  assert.equal(utterance.voice.localService,true);
  assert.equal(utterance.volume,.32);
  utterance.onend();
  await assert.rejects(first);
  const again=call('speak',params);
  now+=1800;utterance.onend();
  assert.equal(await again,true);
  await assert.rejects(call('speak',{...params,sample:{voice:narrator,volume:0}}));
});

test('an imported Web paper requires a completed audio check, including after a suspended context',async()=>{
  let context,osc;
  class AudioContext{
    constructor(){this.state='suspended';this.currentTime=0;context=this}
    async resume(){this.state='running'}
    createGain(){return {gain:{},connect(){}}}
    createOscillator(){return osc={frequency:{},connect:v=>v,start(){},stop(){}}}
    async close(){this.state='closed'}
  }
  const {call}=browser({AudioContext});
  const test=async(status,elapsed)=>{
    const request=call('checkTone',{volume:.6});
    await new Promise(resolve=>setImmediate(resolve));
    assert.equal(context.state,'running');
    context.state=status;context.currentTime=elapsed;
    osc.onended();
    const result=await request;
    assert.equal(context.state,'closed');
    return result;
  };
  assert.equal(await test('suspended',.7),false);
  assert.equal(await test('running',0),false);
  assert.equal(await test('running',.7),true);
  const cancelled=call('checkTone',{volume:.7});
  await call('stopSpeech');
  assert.equal(await cancelled,false);
  const denied=browser({AudioContext:class{constructor(){throw Error('audio unavailable')}}});
  assert.equal(await denied.call('checkTone',{volume:.7}),false);
  const blocked=browser({AudioContext:class extends AudioContext{async resume(){throw Error('blocked')}}});
  assert.equal(await blocked.call('checkTone',{volume:.7}),false);
  assert.equal(context.state,'closed');
});

test('the audio processor caps only the sound check even if its UI interval is suspended',()=>{
  for(const rate of [16000,44100,48000]) for(const check of [true,false]) {
    let Processor;
    const blocks=[];
    vm.runInNewContext(read('pcm-worker.js'),{
      sampleRate:rate,
      AudioWorkletProcessor:class{constructor(){this.port={postMessage:v=>blocks.push(v)}}},
      registerProcessor:(name,type)=>{Processor=type},Float32Array
    });
    const processor=new Processor({processorOptions:{check}});
    const quantum=new Float32Array(128).fill(0.0625);
    const output=new Float32Array(128);
    const total=9*rate;
    for(let n=0;n<total;n+=128) processor.process([[quantum.subarray(0,Math.min(128,total-n))]],[[output]]);
    if(check)assert.equal(blocks.at(-1),'done');
    else assert.notEqual(blocks.at(-1),'done');
    processor.port.onmessage({data:'stop'});
    assert.equal(blocks.pop(),'done');
    assert.equal(blocks.reduce((n,a)=>n+a.length,0),check?8*rate:total);
    assert.ok(output.every(s=>s===0));
  }
});

test('completed sample releases the stream before a delayed UI read and cannot be read twice',async()=>{
  const {call,track,microphone}=device(16000);
  await call('record',{check:true});
  assert.equal(microphone.options.check,true);
  const block=new Float32Array(16000).fill(0.125);
  for(let i=0;i<8;i++)microphone.feed(block);
  microphone.feed('done');
  assert.equal(track.readyState,'ended');
  assert.equal(microphone.closed,true);
  assert.equal(await call('level'),0);
  track.onended?.();microphone.error();
  microphone.feed(block);
  assert.equal(Buffer.from(await call('stopRecord'),'base64').length,256044);
  await assert.rejects(call('stopRecord'));
});

test('page exit discards an already stopped sound check and clears all retained samples',async()=>{
  const {call,microphone,events}=device();
  await call('record',{check:true});
  microphone.feed(new Float32Array(1024).fill(.1));microphone.feed('done');
  events.dispatchEvent(new Event('pagehide'));
  await assert.rejects(call('stopRecord'));
});
