'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const zlib=require('node:zlib');
const source=fs.readFileSync(path.join(__dirname,'../web/paper-media.js'),'utf8');

function wav(seconds=1){
  const size=8000*seconds,b=Buffer.alloc(44+size,128);
  b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);
  b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);
  b.writeUInt32LE(8000,24);b.writeUInt32LE(8000,28);
  b.writeUInt16LE(1,32);b.writeUInt16LE(8,34);b.write('data',36);b.writeUInt32LE(size,40);
  return b;
}
function pcmFixture(bits,channels,signal=false,codec=1){
  const chunk=(name,bytes)=>{
    const b=Buffer.alloc(8+bytes.length+(bytes.length%2),0x55);
    b.write(name);b.writeUInt32LE(bytes.length,4);bytes.copy(b,8);
    return b;
  };
  const frame=channels*bits/8,fmt=Buffer.alloc(16);
  fmt.writeUInt16LE(codec);fmt.writeUInt16LE(channels,2);fmt.writeUInt32LE(8000,4);
  fmt.writeUInt32LE(8000*frame,8);fmt.writeUInt16LE(frame,12);fmt.writeUInt16LE(bits,14);
  const samples=Buffer.alloc(3*frame,bits===8?128:0);
  if(signal)samples[samples.length-bits/8]++; // One LSB in the last channel of the final frame.
  const b=Buffer.concat([Buffer.from('RIFF    WAVE'),chunk('fmt ',fmt),
    chunk('JUNK',Buffer.from([1,2,3])),chunk('data',samples),chunk('JUNK',Buffer.from([5]))]);
  b.writeUInt32LE(b.length-8,4);
  return b;
}
// Convert a 16-byte PCM fmt chunk to a Windows WAVEFORMATEXTENSIBLE header.
// Keep the same sound, optional RIFF metadata and padding.
function extensible(b){
  const out=Buffer.concat([b.subarray(0,36),Buffer.alloc(24),b.subarray(36)]);
  out.writeUInt32LE(out.length-8,4);
  out.writeUInt32LE(40,16);out.writeUInt16LE(0xfffe,20);
  out.writeUInt16LE(22,36);out.writeUInt16LE(b.readUInt16LE(34),38);
  out.writeUInt32LE(b.readUInt16LE(22)===1?4:3,40);
  Buffer.from('0100000000001000800000aa00389b71','hex').copy(out,44);
  return out;
}
function png(w=2,h=1,{animated=false,badData=false,raw,interlace=0}={}){
  const chunk=(name,data)=>{
    const b=Buffer.alloc(12+data.length);
    b.writeUInt32BE(data.length,0);b.write(name,4);data.copy(b,8);
    b.writeUInt32BE(zlib.crc32(b.subarray(4,-4)),8+data.length);
    return b;
  };
  const header=Buffer.alloc(13);
  header.writeUInt32BE(w,0);header.writeUInt32BE(h,4);header[8]=8;header[9]=6;header[12]=interlace;
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    animated?chunk('acTL',Buffer.alloc(8)):Buffer.alloc(0),
    chunk('IDAT',badData?Buffer.from('invalid scanline'):zlib.deflateSync(raw||Buffer.from([0,255,255,255,255,175,0,0,255]))),chunk('IEND',Buffer.alloc(0))]);
}
const embed=(mime,data)=>'data:'+mime+';base64,'+data.toString('base64');
function fake({hang=false,broken=false,value=1,lang='en',legacy=false,decode=atob}={}){
  const probes=[];
  class Audio {
    duration=value;
    set src(v){assert.match(v,/^data:audio\/(wav|mp4|mpeg);base64,/);this.source=v}
    load(){
      if(!this.source||hang)return;
      queueMicrotask(()=>broken?this.onerror?.():this.onloadeddata?.());
    }
    pause(){this.paused=true}
    removeAttribute(s){assert.equal(s,'src');this.source=''}
    constructor(){probes.push(this)}
  }
  class Image {
    naturalWidth=2;naturalHeight=1;
    set src(v){
      assert.match(v,/^data:image\/png;base64,/);
      this.source=v;
      if(!hang)queueMicrotask(()=>this.onload?.());
    }
    async decode(){if(broken)throw Error('untrusted decoder details')}
    removeAttribute(s){assert.equal(s,'src');this.source=''}
    constructor(){probes.push(this)}
  }
  class LegacyBytes extends Uint8Array{static fromBase64=undefined;toBase64=undefined}
  const context=vm.createContext({Audio,Image,Blob,File,atob:decode,btoa,ReadableStream,DecompressionStream,
    Uint8Array:legacy?LegacyBytes:Uint8Array,ArrayBuffer,DataView,
    setTimeout:hang?(f=>setTimeout(f,10)):setTimeout,clearTimeout,document:{documentElement:{lang}}});
  vm.runInContext(source,context);
  return {media:context.PaperMedia,probes};
}

test('local WAV and PNG pairs use canonical v1 media types, keep bytes and release probes',async()=>{
  const {media,probes}=fake();
  const a=await media.read(new File([wav()],'Part one.WAV',{type:'audio/x-wav'}),'audio');
  assert.equal(a.duration,1);assert.equal(a.data,embed('audio/wav',wav()));
  const i=await media.read(new File([png()],'Map.PNG'),'image');
  assert.equal(i.width,2);assert.equal(i.height,1);assert.equal(i.data,embed('image/png',png()));
  assert.equal((await media.inspect(a.data,'audio')).duration,1);
  assert.equal((await media.inspect(i.data,'image')).width,2);
  assert.equal(probes.length,4);
  for(const probe of probes)assert.equal(probe.source,'');
});
test('only exact PCM zero gets a silence flag, ignoring RIFF metadata and odd-byte padding',async()=>{
  for(const legacy of [false,true]){
    const {media,probes}=fake({legacy});
    for(const bits of [8,16,24,32])for(const channels of [1,2,3])for(const signal of [false,true]){
      const bytes=pcmFixture(bits,channels,signal),data=embed('audio/wav',bytes);
      const before=probes.length;
      assert.equal(media.isSilentWave(data),!signal);
      assert.equal(probes.length,before);
      const expected=signal?{duration:1}:{duration:1,silent:true};
      assert.deepEqual({...await media.inspect(data,'audio')},expected);
      assert.deepEqual({...await media.read(new File([bytes],'Track.wav'),'audio')},{data,...expected});
    }
  }
});
test('silence check avoids guesses for other codecs and reuses embedded WAV validation',async()=>{
  const {media,probes}=fake();
  for(const input of [null,'','file:///a.wav',embed('image/png',png()),embed('audio/mpeg',silentMp3()),
    embed('audio/mp4',mp4Envelope()),embed('audio/wav',pcmFixture(32,2,false,3))])
    assert.equal(media.isSilentWave(input),false);
  const unsigned=wav();
  unsigned.fill(0,44);
  assert.equal(media.isSilentWave(embed('audio/wav',unsigned)),false);
  assert.throws(()=>media.isSilentWave(embed('audio/wav',wav().subarray(0,-1))),/complete WAV/);
  assert.throws(()=>media.isSilentWave(embed('audio/wav',wav()).slice(0,-3)+'B=='),/base64/);
  assert.equal(probes.length,0);
  const float=embed('audio/wav',pcmFixture(32,2,false,3));
  assert.deepEqual({...await media.inspect(float,'audio')},{duration:1});
});
test('extensible integer PCM has the same silence gate on selection and after reopening',async()=>{
  const {media}=fake();
  for(const bits of [8,16,24,32])for(const channels of [1,2]){
    const b=extensible(pcmFixture(bits,channels));
    if(bits===24)b.writeUInt16LE(20,38); // Valid precision can be below container width.
    const data=embed('audio/wav',b);
    const chosen=await media.read(new File([b],'local.wav',{type:'audio/wav'}),'audio');
    assert.equal(chosen.data,data);assert.equal(chosen.silent,true);
    const issues=media.trackIssues([{audio:data}]);
    assert.deepEqual(Array.from(issues,i=>({...i})),[{type:'silent',part:1}]);
    assert.equal(media.blocksPractice(issues),true);
    assert.equal(media.isSilentWave(embed('audio/wav',extensible(pcmFixture(bits,channels,true)))),false);
  }
});
test('a different subformat, short extension or ambiguous precision never implies integer silence',()=>{
  const {media}=fake();
  const valid=extensible(pcmFixture(32,2));
  for(const [p,n] of [[44,3],[59,0],[36,21],[36,23],[38,0],[38,33],[20,3]]){
    const b=Buffer.from(valid);b[p]=n;
    assert.equal(media.isSilentWave(embed('audio/wav',b)),false,'field at '+p);
  }
  const short=pcmFixture(16,2,false,0xfffe);
  assert.equal(media.isSilentWave(embed('audio/wav',short)),false);
});
test('extensible PCM checks a second review period only on Part 4 and permits practice',async()=>{
  const {media}=fake({value:121});
  const b=extensible(wav(121));b[68+8000-1]=130;
  const audio=embed('audio/wav',b),parts=[{},{},{},{audio}];
  assert.equal(media.trackIssues([{audio}]).length,0);
  assert.equal((await media.inspectTracks(parts))[0].review,true);
  const issues=media.trackIssues(parts);
  assert.deepEqual(Array.from(issues,i=>({...i})),[{type:'review',part:4}]);
  assert.equal(media.blocksPractice(issues),false);
  b[68+8000]=129;parts[3].audio=embed('audio/wav',b);
  assert.equal(media.trackIssues(parts).length,0);
});
test('WAV inspection checks every data chunk and validates the tail even after finding signal',()=>{
  const {media}=fake();
  const first=wav(),bytes=Buffer.concat([first,first.subarray(36)]);
  bytes.writeUInt32LE(bytes.length-8,4);
  assert.equal(media.isSilentWave(embed('audio/wav',bytes)),true);
  bytes[bytes.length-1]--;
  assert.equal(media.isSilentWave(embed('audio/wav',bytes)),false);
  bytes[44]++;
  bytes.writeUInt32LE(8001,first.length+4);
  assert.throws(()=>media.isSilentWave(embed('audio/wav',bytes)),/complete WAV/);
});
test('part checks reuse exact bytes only and refresh after repair, replacement or reordering',async()=>{
  let decoded=0;
  const {media,probes}=fake({legacy:true,lang:'zh-CN',decode:s=>{decoded++;return atob(s)}});
  const silent=embed('audio/wav',pcmFixture(16,1)),signal=embed('audio/wav',pcmFixture(16,1,true));
  const parts=[{audio:'audio/part1.wav'},{audio:silent},{audio:signal},{audio:signal}];
  const tracks=await media.inspectTracks(parts);
  assert.deepEqual(Array.from(tracks,t=>t.part),[2,3,4]);
  assert.equal(tracks[0].silent,true);
  assert.equal(probes.length,2);
  const issues=media.trackIssues(parts);
  assert.deepEqual(Array.from(issues,i=>({...i})),[{type:'silent',part:2},{type:'duplicate',part:4,other:3}]);
  assert.match(media.trackMessage(issues[0]),/第 2 部分.*静音/);
  assert.match(media.trackMessage(issues[1]),/第 3 部分.*第 4 部分.*相同/);
  issues.pop();
  tracks[0].silent=false;
  assert.equal(media.trackIssues(structuredClone(parts),parts).length,2);
  assert.equal(decoded,2,'one decode per distinct WAV, including the saved copy check');
  parts[1].audio=embed('audio/wav',pcmFixture(24,2,true));
  parts[3].audio=embed('audio/wav',pcmFixture(32,2,true));
  assert.equal(media.trackIssues(parts).length,0);
  assert.equal(decoded,4);
  parts.reverse();
  parts[0].audio=silent;
  assert.equal(media.trackIssues(parts)[0].part,1);
  assert.equal(decoded,5);
  parts[0].audio=embed('audio/wav',wav().subarray(0,-5));
  assert.equal(media.trackIssues(parts)[0].type,'invalid');
  assert.equal(probes.length,2);
});
test('preflight handles duplicate compressed files without guessing their loudness or decoding them',()=>{
  const {media,probes}=fake({legacy:true,decode:()=>assert.fail('unexpected base64 decode')});
  for(const data of [embed('audio/mpeg',silentMp3()),embed('audio/mp4',mp4Envelope())]){
    const parts=[{audio:data},{audio:null},{audio:data}];
    assert.deepEqual(Array.from(media.trackIssues(parts),i=>({...i})),[{type:'duplicate',part:3,other:1}]);
  }
  assert.equal(probes.length,0);
});
test('local pairing refuses incorrect types, links, markup, oversized and empty inputs before decoding',async()=>{
  const {media,probes}=fake();
  await assert.rejects(media.read(null,'image'));
  await assert.rejects(media.read(new File([],'map.png'),'image'));
  await assert.rejects(media.read(new File([png()],'script.svg'),'image'));
  await assert.rejects(media.read(new File([png()],'other.png',{type:'image/svg+xml'}),'image'));
  await assert.rejects(media.read(new File([wav()],'Part.mp3'),'audio'));
  await assert.rejects(media.read(new File([Buffer.from('<svg></svg>')],'map.png'),'image'));
  await assert.rejects(media.read(new File([Buffer.alloc(4*1024*1024+1)],'test.png'),'image'),/4 MiB/);
  await assert.rejects(media.read(new File([Buffer.alloc(32*1024*1024+1)],'part.wav'),'audio'),/32 MiB/);
  await assert.rejects(media.read(new File([png()],'file.png'),'other'));
  for(const url of ['https://example.invalid/a','../x','blob:null/test','file:///map.png','data:image/svg+xml;base64,AAAA',null])
    await assert.rejects(media.inspect(url,'image'));
  await assert.rejects(media.inspect(embed('image/png',png()),'audio'));
  await assert.rejects(media.inspect(embed('audio/wav',wav()).replace('base64,','base64,\n'),'audio'));
  assert.equal(probes.length,0);
});
test('static PNG requires bounded dimensions, complete chunks and intact image data',async()=>{
  const {media,probes}=fake(),damaged=png();
  damaged[damaged.length-18]^=1;
  for(const b of [png(8193,1),png(6000,3000),png(2,0),png(2,1,{animated:true}),
    damaged,png().subarray(0,-9),Buffer.concat([png(),Buffer.from('extra')])])
    await assert.rejects(media.inspect(embed('image/png',b),'image'));
  assert.equal(probes.length,0);
});
test('decompressed PNG bounds, row filter and Adam7 passes are checked before display',async()=>{
  const {media,probes}=fake();
  for(const raw of [Buffer.alloc(8),Buffer.alloc(65536),Buffer.alloc(9,5)]){
    await assert.rejects(media.inspect(embed('image/png',png(2,1,{raw})),'image'),/decoded/);
  }
  await assert.rejects(media.inspect(embed('image/png',png(2,1,{badData:true})),'image'),/decoded/);
  assert.equal(probes.length,0);
  const valid=png(2,1,{interlace:1,raw:Buffer.alloc(10)});
  assert.equal((await media.inspect(embed('image/png',valid),'image')).width,2);
});
test('older WebViews can round-trip an audio payload spanning multiple base64 chunks',async()=>{
  const {media}=fake({legacy:true});
  const bytes=wav(42);
  const {data}=await media.read(new File([bytes],'Part 3.wav'),'audio');
  assert.equal(data,embed('audio/wav',bytes));
  assert.equal(media.isSilentWave(data),true);
  assert.deepEqual({...await media.inspect(data,'audio')},{duration:1,silent:true});
});
test('unsupported audio containers and truncated WAV fail before loading the player',async()=>{
  const {media,probes}=fake();
  for(const [type,b] of [['wav',wav().subarray(0,-9)],['wav',Buffer.from('RIFF0000WAVEdata????')],
    ['mpeg',Buffer.from('ID3 an invalid stream')],['mpeg',silentMp3().subarray(0,416)],['mp4',Buffer.from('0000ftyp some text here')]])
    await assert.rejects(media.inspect(embed('audio/'+type,b),'audio'));
  assert.equal(probes.length,0);
});
test('bad decode, timeout and invalid durations reject without exposing native errors',async()=>{
  for(const opts of [{hang:true},{broken:true},{value:NaN},{value:0},{value:3601}]){
    const {media,probes}=fake(opts);
    await assert.rejects(media.inspect(embed('audio/wav',wav()),'audio'));
    if(opts.hang||opts.broken)await assert.rejects(media.inspect(embed('image/png',png()),'image'),e=>!e.message.includes('untrusted'));
    for(const probe of probes)assert.equal(probe.source,'');
  }
  await assert.rejects(fake({lang:'zh-CN'}).media.inspect('file:///not-an-image','image'),/[\u4e00-\u9fff]/u);
});

function silentMp3(){
  // 128 kbps Layer III silent frames, no external samples.
  const frame=Buffer.alloc(417);
  frame.set([0xff,0xfb,0x90,0x64]);
  return Buffer.concat(Array(20).fill(frame));
}
function mp4Envelope(handler='soun',local=1){
  // Structure-only test for the container checks. Native codec coverage is separate.
  function box(type,...payload){
    const bytes=Buffer.concat([Buffer.alloc(8),...payload]);
    bytes.writeUInt32BE(bytes.length,0);bytes.write(type,4);return bytes;
  }
  const hdlr=box('hdlr',Buffer.alloc(8),Buffer.from(handler));
  const dref=box('dref',Buffer.from([0,0,0,0,0,0,0,1]),box('url ',Buffer.from([0,0,0,local])));
  return Buffer.concat([box('ftyp',Buffer.from('M4A ')),box('mdat',Buffer.alloc(16)),
    box('moov',box('trak',box('mdia',hdlr,box('minf',box('dinf',dref)))))]);
}
test('Layer III, ID3 and audio-only local MP4 containers reach the decoder, others fail closed',async()=>{
  const {media,probes}=fake();
  const tagged=Buffer.concat([Buffer.from([73,68,51,4,0,0,0,0,0,2,0,0]),silentMp3()]);
  for(const [name,type,b] of [['a.mp3','audio/mpeg',silentMp3()],['b.mp3','audio/mpeg',tagged],
      ['c.m4a','audio/mp4',mp4Envelope()],['d.mp4','audio/mp4',mp4Envelope()]]){
    const answer=await media.read(new File([b],name,{type}),'audio');
    assert.equal(answer.data,embed(type,b));
  }
  tagged[6]=128;
  await assert.rejects(media.inspect(embed('audio/mpeg',tagged),'audio'));
  for(const b of [mp4Envelope('vide'),mp4Envelope('soun',0),mp4Envelope().subarray(0,-1)])
    await assert.rejects(media.inspect(embed('audio/mp4',b),'audio'));
  const uri=embed('audio/wav',wav());
  assert(uri.endsWith('A=='));
  await assert.rejects(media.inspect(uri.slice(0,-3)+'B==','audio'),/base64/);
  assert.equal(probes.length,4);
});

if(process.env.OIRP_HEADLESS)test('offline Chromium file chooser validates synthetic tracks and PNGs with the application CSP',{timeout:90000},async t=>{
  const deps=process.env.OIRP_TEST_MODULES||path.resolve('.github/ci/node_modules');
  const {chromium}=require(path.resolve(deps,'playwright-core'));
  const csp=fs.readFileSync(path.join(__dirname,'../web/index.html'),'utf8').match(/<meta http-equiv="Content-Security-Policy"[^>]+>/i);
  assert(csp,'The application CSP is required');
  const html='<!doctype html><html lang="en"><head>'+csp[0]+'</head><body>'+
    '<input id="media" type="file"><script src="/paper-media.js"></script></body></html>';
  const server=require('node:http').createServer((req,res)=>{
    if(req.url==='/')res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html);
    else if(req.url==='/paper-media.js')res.writeHead(200,{'Content-Type':'text/javascript; charset=utf-8'}).end(source);
    else res.writeHead(404).end();
  });
  await new Promise((ok,fail)=>server.once('error',fail).listen(0,'127.0.0.1',ok));
  let browser;
  try{
    browser=await chromium.launch({executablePath:process.env.OIRP_HEADLESS,headless:true,
      args:['--mute-audio','--disable-gpu','--disable-background-networking']});
    const context=await browser.newContext();
    const page=await context.newPage();
    const origin='http://127.0.0.1:'+server.address().port;
    const errors=[];
    context.on('request',req=>{if(/^https?:/i.test(req.url())&&new URL(req.url()).origin!==origin)errors.push('Unexpected network request')});
    page.on('pageerror',err=>errors.push(err.message));
    page.on('console',msg=>{if(/content security policy/i.test(msg.text()))errors.push('CSP violation')});
    await page.goto(origin);
    await context.setOffline(true);
    async function choose(name,mimeType,buffer,kind){
      const chooser=page.waitForEvent('filechooser');
      await page.locator('#media').click();
      await (await chooser).setFiles({name,mimeType,buffer});
      return page.evaluate(async kind=>{
        try{
          const {data,...read}=await PaperMedia.read(document.querySelector('#media').files[0],kind);
          const checked=await PaperMedia.inspect(data,kind);
          return {read,checked,mime:data.split(',',1)[0]};
        }catch(e){return {error:e.message}}
      },kind);
    }
    for(const seconds of [1,450]){
      const track=await choose('Part 1.wav','audio/wav',wav(seconds),'audio');
      const info={duration:seconds,silent:true};
      assert.deepEqual(track,{read:info,checked:info,mime:'data:audio/wav;base64'});
    }
    const extended=await choose('Extended.wav','audio/wav',extensible(wav()),'audio');
    const expected={duration:1,silent:true};
    assert.deepEqual(extended,{read:expected,checked:expected,mime:'data:audio/wav;base64'});
    const quiet=wav();quiet[quiet.length-1]++;
    assert.deepEqual(await choose('Quiet.wav','audio/wav',quiet,'audio'),
      {read:{duration:1},checked:{duration:1},mime:'data:audio/wav;base64'});
    const mp3=await choose('Part 2.mp3','audio/mpeg',silentMp3(),'audio');
    assert.equal(mp3.mime,'data:audio/mpeg;base64',mp3.error);
    assert(mp3.read.duration>0.45&&mp3.read.duration<0.65);
    assert.deepEqual(mp3.read,mp3.checked);
    // Only a zero-valued audio node feeds this recorder. No microphone, speaker or permission.
    const m4a=await page.evaluate(async()=>{
      const mimeType='audio/mp4;codecs=mp4a.40.2';
      if(!MediaRecorder.isTypeSupported(mimeType))return null;
      const audio=new AudioContext();
      const silence=audio.createConstantSource();
      const sink=audio.createMediaStreamDestination();
      try{
        silence.offset.value=0;
        silence.connect(sink);
        silence.start();
        await audio.resume();
        const recorder=new MediaRecorder(sink.stream,{mimeType});
        const chunks=[];
        const end=new Promise((ok,fail)=>{
          recorder.ondataavailable=e=>chunks.push(e.data);
          recorder.onerror=()=>fail(Error('AAC encoding failed'));
          recorder.onstop=ok;
        });
        recorder.start();
        await new Promise(resolve=>setTimeout(resolve,600));
        recorder.stop();
        await end;
        return Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer()));
      }finally{
        silence.stop();
        sink.stream.getTracks().forEach(t=>t.stop());
        await audio.close();
      }
    });
    if(m4a){
      const track=await choose('Part 3.m4a','audio/x-m4a',Buffer.from(m4a),'audio');
      assert.equal(track.mime,'data:audio/mp4;base64',track.error);
      assert(track.read.duration>0);
      assert.deepEqual(track.read,track.checked);
      t.diagnostic('AAC M4A native decoding verified');
    }else t.diagnostic('AAC encoder unavailable in this browser, M4A only tested structurally');
    const figure=await choose('Map.png','image/png',png(),'image');
    assert.deepEqual(figure,{read:{width:2,height:1},checked:{width:2,height:1},mime:'data:image/png;base64'});
    const invalid=wav();invalid.writeUInt16LE(0x7777,20);
    assert.match((await choose('Broken.wav','audio/wav',invalid,'audio')).error,/decoded/);
    assert.match((await choose('Broken.png','image/png',png(2,1,{badData:true}),'image')).error,/decoded/);
    assert.match((await choose('Cut.png','image/png',png().subarray(0,-1),'image')).error,/PNG/);
    assert.match((await choose('Other.png','image/png',Buffer.from('<svg>active content</svg>'),'image')).error,/PNG/);
    assert.deepEqual(errors,[]);
  }finally{
    await browser?.close();
    server.close();
  }
});

test('Part 4 flags two minutes of trailing PCM silence without changing audio or treating inner pauses as review',async()=>{
  const {media}=fake({value:570});
  const b=wav(570);
  b[44+450*8000-1]=129;
  const data=embed('audio/wav',b),parts=[{},{},{},{audio:data}];
  const check=()=>Array.from(media.trackIssues(parts),i=>({...i}));
  assert.deepEqual(check(),[{part:4,type:'review'}]);
  const [track]=await media.inspectTracks(parts);
  assert.equal(track.duration,570);assert.equal(track.data,data);
  assert.deepEqual(check(),[{part:4,type:'review'}]);
  assert.equal(media.trackIssues(structuredClone(parts),parts)[0].type,'review');
  [parts[0],parts[3]]=[parts[3],parts[0]];
  assert.deepEqual(check(),[]);
  [parts[0],parts[3]]=[parts[3],parts[0]];
  b[44+450*8000]=127; // One frame under the threshold.
  parts[3].audio=embed('audio/wav',b);
  assert.deepEqual(check(),[]);
  b.fill(128,44);b[44]=130;b[b.length-1]=131;
  parts[3].audio=embed('audio/wav',b);
  assert.deepEqual(check(),[]);
  assert.equal(media.trackIssues([{},{},{},{audio:embed('audio/wav',wav(121))}])[0].type,'silent');
});

test('Part 4 review check counts complete frames across channels and ignores unrelated RIFF chunks',()=>{
  const {media}=fake();
  const rate=8000,bytes=4,n=bytes*(1+120*rate),track=Buffer.alloc(44+n+12);
  wav().copy(track,0,0,44);
  track.writeUInt32LE(track.length-8,4);track.writeUInt16LE(2,22);
  track.writeUInt32LE(rate*bytes,28);track.writeUInt16LE(bytes,32);
  track.writeUInt16LE(16,34);track.writeUInt32LE(n,40);
  track[47]=2;track.write('JUNK',44+n);track.writeUInt32LE(4,48+n);track[55+n]=1;
  const issues=()=>media.trackIssues([{},{},{},{audio:embed('audio/wav',track)}]);
  assert.equal(issues()[0]?.type,'review');
  track[48]=1;
  assert.equal(issues().length,0);
  track[48]=0;track.writeUInt16LE(3,20);
  assert.equal(issues().length,0);
});
