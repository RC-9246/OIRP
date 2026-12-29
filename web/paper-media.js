// The authoring screen accepts local files or already embedded v1 data.
// No external URLs, playback, microphone, canvas or network permissions are needed.
(() => {
  'use strict';
  const MiB=1024*1024;
  const mimeFor={wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/mp4',mp4:'audio/mp4',png:'image/png'};
  const fileTypes={
    'audio/wav':['audio/wav','audio/wave','audio/x-wav','audio/vnd.wave'],
    'audio/mpeg':['audio/mpeg','audio/mp3','audio/x-mp3','audio/mpeg3','audio/x-mpeg'],
    'audio/mp4':['audio/mp4','audio/m4a','audio/x-m4a','video/mp4'],
    'image/png':['image/png','image/x-png']
  };
  const localise=(en,zh)=>/^zh/i.test(globalThis.document?.documentElement?.lang||'')?zh:en;
  const message=(en,zh)=>new Error(localise(en,zh));
  const badAudio=()=>message('Choose a complete WAV, MP3 or audio-only M4A/MP4 file.','请选择完整的 WAV、MP3 或纯音频 M4A/MP4 文件。');
  const badImage=()=>message('Choose a complete, static PNG image.','请选择完整的静态 PNG 图片。');
  function limits(kind,mime,size){
    if(kind!=='audio'&&kind!=='image')throw message('Choose audio or an image.','请选择音频或图片。');
    const audio=kind==='audio';
    if(!mime?.startsWith(kind+'/')||!Number.isInteger(size)||size<16)throw audio?badAudio():badImage();
    if(size>(audio?32:4)*MiB)throw audio?
      message('Limit each track to 32 MiB. Try mono AAC in M4A.','每段音频上限为 32 MiB。可尝试单声道 AAC 编码的 M4A。'):
      message('Limit each PNG image to 4 MiB.','每张 PNG 上限为 4 MiB。');
  }

  function tag(b,p){
    return String.fromCharCode(b[p],b[p+1],b[p+2],b[p+3]);
  }
  const crcTable=Uint32Array.from({length:256},(_,n)=>{
    for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);
    return n;
  });
  // Some native image decoders accept an image with a damaged IDAT stream.
  // Check the actual scanline boundaries, including all seven Adam7 passes.
  async function scanlines(b,width,height,compressed){
    const depth=b[24],color=b[25],interlace=b[28];
    const channels=[1,0,3,1,2,0,4][color];
    const allowed=[[1,2,4,8,16],[],[8,16],[1,2,4,8],[8,16],[],[8,16]];
    if(!channels||!allowed[color].includes(depth)||b[26]||b[27]||interlace>1)throw badImage();
    if(typeof DecompressionStream!=='function')throw message(
      'PNG validation requires a newer browser or WebView.','请升级浏览器或系统 WebView 以校验 PNG。');
    const rows=[];
    for(const [x,y,dx,dy] of interlace?
        [[0,0,8,8],[4,0,8,8],[0,4,4,8],[2,0,4,4],[0,2,2,4],[1,0,2,2],[0,1,1,2]]:[[0,0,1,1]]){
      if(x>=width)continue;
      const stride=1+Math.ceil(Math.ceil((width-x)/dx)*channels*depth/8);
      for(let top=y;top<height;top+=dy)rows.push(stride);
    }
    // Feed at most 8 KiB at a time. Abort on the first excess expanded byte.
    let part=0,offset=0;
    const input=new ReadableStream({pull(controller){
      if(part===compressed.length){controller.close();return}
      const data=compressed[part];
      controller.enqueue(data.subarray(offset,offset+8192));
      offset+=8192;
      if(offset>=data.length){part++;offset=0}
    }});
    const reader=input.pipeThrough(new DecompressionStream('deflate')).getReader();
    let row=0,column=0,expired=false;
    const timer=setTimeout(()=>{expired=true;reader.cancel().catch(()=>{})},18000);
    try{
      while(true){
        const {done,value}=await reader.read();
        if(done)break;
        for(let i=0;i<value.length;){
          if(row>=rows.length||(!column&&value[i]>4))throw badImage();
          const n=Math.min(rows[row]-column,value.length-i);
          i+=n;column+=n;
          if(column===rows[row]){row++;column=0}
        }
      }
      if(expired||row!==rows.length)throw badImage();
    }catch{
      throw message('The image could not be decoded. Export a new static PNG.','图片解码失败。请重新导出静态 PNG。');
    }finally{
      clearTimeout(timer);
      await reader.cancel().catch(()=>{});
      reader.releaseLock();
    }
  }
  async function png(b,v){
    if(b.length<45||v.getUint32(0)!==0x89504e47||v.getUint32(4)!==0x0d0a1a0a||
      v.getUint32(8)!==13||tag(b,12)!=='IHDR')throw badImage();
    const width=v.getUint32(16),height=v.getUint32(20);
    if(!width||!height||width>8192||height>8192||width*height>16000000)
      throw message('Resize to at most 8,192 px per side and 16 million pixels total.',
        '请将图片缩小至每边不超过 8,192 像素，总计不超过 1,600 万像素。');
    const compressed=[];
    let chunks=0,afterData=false;
    for(let p=8;p+12<=b.length;){
      const size=v.getUint32(p),type=tag(b,p+4),end=p+8+size;
      if(++chunks>16384||end+4>b.length||['acTL','fcTL','fdAT'].includes(type)||(type==='IHDR'&&p!==8))throw badImage();
      let crc=0xffffffff;
      for(let i=p+4;i<end;i++)crc=(crc>>>8)^crcTable[(crc^b[i])&255];
      if((~crc>>>0)!==v.getUint32(end))throw badImage();
      p=end+4;
      if(type==='IDAT'){
        if(afterData)throw badImage();
        if(size)compressed.push(b.subarray(end-size,end));
      }else if(compressed.length)afterData=true;
      if(type==='IEND'){
        if(p!==b.length||size||!compressed.length)throw badImage();
        await scanlines(b,width,height,compressed);
        return {width,height};
      }
    }
    throw badImage();
  }
  // KSDATAFORMAT_SUBTYPE_PCM in the WAV file's mixed-endian GUID layout.
  const pcmSubtype=[1,0,0,0,0,0,16,0,128,0,0,170,0,56,155,113];
  function integerPcm(v,p,size,bits){
    const codec=v.getUint16(p,true);
    if(codec===1)return true;
    if(codec!==0xfffe||size<40)return false;
    const extra=v.getUint16(p+16,true),precision=v.getUint16(p+18,true);
    return extra>=22&&18+extra<=size&&precision>0&&precision<=bits&&
      pcmSubtype.every((byte,i)=>v.getUint8(p+24+i)===byte);
  }
  function wave(b,v){
    if(tag(b,0)!=='RIFF'||tag(b,8)!=='WAVE'||v.getUint32(4,true)+8!==b.length)throw badAudio();
    let format=false,data=false,p=12,chunks=0;
    let pcm=false,silent=true,frame=0,zero=0,reviewBytes=0,review=false;
    while(p+8<=b.length){
      if(++chunks>16384)throw badAudio();
      const type=tag(b,p),size=v.getUint32(p+4,true);p+=8;
      if(size>b.length-p)throw badAudio();
      if(type==='fmt '){
        if(size<16||!v.getUint16(p+2,true)||!v.getUint32(p+4,true))throw badAudio();
        // Only classify unambiguous integer PCM. Leave other encodings to the decoder.
        const bits=v.getUint16(p+14,true);
        frame=v.getUint16(p+12,true);
        pcm=!format&&!data&&[8,16,24,32].includes(bits)&&integerPcm(v,p,size,bits)&&
          frame===v.getUint16(p+2,true)*bits/8&&v.getUint32(p+8,true)===v.getUint32(p+4,true)*frame;
        zero=bits===8?128:0;
        reviewBytes=120*v.getUint32(p+8,true);
        format=true;
      }
      if(type==='data'&&size){
        if(pcm&&size%frame)pcm=false;
        // Ignore padding and metadata. A single changed bit counts as signal.
        // Only infer a trailing interval in one frame-aligned PCM data chunk.
        // Decoders differ on how they join multiple data chunks.
        if(pcm&&silent)for(let i=p;i<p+size;i++)if(b[i]!==zero){silent=false;break}
        review=pcm&&!data&&!silent&&size>reviewBytes;
        if(review)for(let i=p+size-1;i>=p+size-reviewBytes;i--)if(b[i]!==zero){review=false;break}
        data=true;
      }
      p+=size;
      if(p<b.length)p+=size%2;
    }
    if(p!==b.length||!format||!data)throw badAudio();
    return !pcm?null:silent?{silent:true}:review?{review:true}:null;
  }
  function mp3(b){
    let p=0;
    if(tag(b,0).slice(0,3)==='ID3'){
      if(b[3]<2||b[3]>4||b.subarray(6,10).some(n=>n>=128))throw badAudio();
      p=10+b[6]*2097152+b[7]*16384+b[8]*128+b[9];
      if(b[3]===4&&(b[5]&16))p+=10;
      while(p<b.length&&!b[p])p++;
    }
    // Require an MPEG Layer III frame after any ID3v2 header.
    if(p+4>b.length||b[p]!==255||(b[p+1]&0xe6)!==0xe2||
       (b[p+1]&24)===8||(b[p+2]&12)===12||(b[p+2]>>4)===15)throw badAudio();
    const version=(b[p+1]>>3)&3,rateIndex=(b[p+2]>>2)&3;
    const rate=[44100,48000,32000][rateIndex]/(version===3?1:version===2?2:4);
    const bitrates=version===3?[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320]:
      [0,8,16,24,32,40,48,56,64,80,96,112,128,144,160];
    const kbps=bitrates[b[p+2]>>4];
    const size=Math.floor((version===3?144000:72000)*kbps/rate)+((b[p+2]>>1)&1);
    if(!kbps||p+size>b.length)throw badAudio();
  }
  function mp4(b,v){
    // Check container boundaries and reject video and non-local data references.
    let count=0,sound=0,payload=false;
    function boxes(start,end,visit){
      for(let p=start;p<end;){
        if(p+8>end||++count>8192)throw badAudio();
        let size=v.getUint32(p),header=8;
        if(size===1){
          if(p+16>end||v.getUint32(p+8))throw badAudio();
          size=v.getUint32(p+12);header=16;
        }else if(!size)size=end-p;
        if(size<header||p+size>end)throw badAudio();
        visit(tag(b,p+4),p+header,p+size);
        p+=size;
      }
    }
    function reference(type,start,end){
      if(type!=='dref')return;
      if(end-start<8)throw badAudio();
      let refs=0;
      boxes(start+8,end,(name,p,q)=>{
        // Chromium appends a NUL terminator even for a self-contained reference.
        if(name!=='url '||(q-p!==4&&!(q-p===5&&b[p+4]===0))||v.getUint32(p)!==1)throw badAudio();
        refs++;
      });
      if(!refs||refs!==v.getUint32(start+4))throw badAudio();
    }
    function media(type,start,end){
      if(type==='hdlr'){
        if(end-start<12||tag(b,start+8)!=='soun')throw badAudio();
        sound++;
      }else if(type==='minf'){
        boxes(start,end,(name,p,q)=>{if(name==='dinf')boxes(p,q,reference)});
      }
    }
    if(tag(b,4)!=='ftyp')throw badAudio();
    boxes(0,b.length,(name,p,q)=>{
      if(name==='mdat'&&p<q)payload=true;
      if(name==='moov')boxes(p,q,(type,start,end)=>{
        if(type==='rmra'||type==='cmov')throw badAudio();
        if(type==='trak')boxes(start,end,(key,a,z)=>{if(key==='mdia')boxes(a,z,media)});
      });
    });
    if(!sound||!payload)throw badAudio();
  }
  function header(bytes,mime){
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);
    if(mime==='image/png')return png(bytes,view);
    if(mime==='audio/wav')return wave(bytes,view);
    else if(mime==='audio/mpeg')mp3(bytes);
    else mp4(bytes,view);
    return null;
  }

  function probe(data,metadata){
    const audio=data.startsWith('data:audio/');
    const failed=()=>audio?
      message('The track could not be decoded. Check the file or export it as PCM WAV.','音轨解码失败。请检查文件或导出为 PCM WAV。'):
      message('The image could not be decoded. Export a new static PNG.','图片解码失败。请重新导出静态 PNG。');
    return new Promise((resolve,reject)=>{
      let item,finished=false;
      const finish=(error,result)=>{
        if(finished)return;
        finished=true;clearTimeout(timer);
        if(item){
          item.onerror=item.onload=item.onloadeddata=null;
          try{
            if(audio)item.pause();
            item.removeAttribute('src');
            if(audio)item.load();
          }catch{error=failed()}
        }
        if(error)reject(error);else resolve(result);
      };
      const timer=setTimeout(()=>finish(message('Media check timed out. Try another file.','媒体检查超时。请重试或更换文件。')),18000);
      try{
        item=audio?new Audio():new Image();
        item.onerror=()=>finish(failed());
        if(audio){
          item.muted=true;
          item.preload='auto';
          item.onloadeddata=()=>{
            const duration=item.duration;
            if(!Number.isFinite(duration)||duration<=0||duration>3600)
              return finish(message('Each track needs a duration of up to one hour.','每段音轨须有有效时长且不超过一小时。'));
            finish(null,{duration,...metadata});
          };
        }else{
          item.onload=async()=>{
            try{
              if(typeof item.decode==='function')await item.decode();
              if(item.naturalWidth!==metadata.width||item.naturalHeight!==metadata.height)return finish(failed());
              finish(null,metadata);
            }catch{finish(failed())}
          };
        }
        item.src=data;
        if(audio)item.load();
      }catch{finish(failed())}
    });
  }
  function encode(bytes){
    if(typeof bytes.toBase64==='function')return bytes.toBase64();
    // Each full input chunk contains a multiple of three bytes.
    const parts=[];
    for(let i=0;i<bytes.length;i+=12288)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+12288))));
    return parts.join('');
  }
  function decode(s,size){
    const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
    const pad=s.endsWith('==')?2:s.endsWith('=')?1:0;
    const body=s.slice(0,s.length-pad);
    if(/[^A-Za-z0-9+/]/.test(body)||(pad&&(alphabet.indexOf(body.at(-1))&(pad===2?15:3))))
      throw message('Invalid base64. Select the original file again.','Base64 数据无效。请重新选择原文件。');
    if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(s);
    const bytes=new Uint8Array(size);
    for(let i=0;i<s.length;i+=16384){
      const chunk=atob(s.slice(i,i+16384));
      for(let j=0;j<chunk.length;j++)bytes[i/4*3+j]=chunk.charCodeAt(j);
    }
    return bytes;
  }
  function embeddedHeader(data,kind){
    const match=typeof data==='string'&&/^data:(audio\/(?:mp4|mpeg|wav)|image\/png);base64,/.exec(data);
    if(!match)throw kind==='audio'?badAudio():badImage();
    const encoded=data.slice(match[0].length);
    const size=encoded.length/4*3-(encoded.endsWith('==')?2:encoded.endsWith('=')?1:0);
    limits(kind,match[1],size);
    return header(decode(encoded,size),match[1]);
  }
  function waveFlags(data){
    if(typeof data!=='string'||!/^data:audio\/wav(?:[;,]|$)/.test(data))return null;
    return embeddedHeader(data,'audio');
  }
  function isSilentWave(data){return waveFlags(data)?.silent===true}
  async function inspect(data,kind){
    return probe(data,await embeddedHeader(data,kind));
  }
  // Keep only the verdict and a reference to the exact immutable data string.
  // A draft can replace or reorder a part in place. Never trust a paper ID,
  // a saved approval flag or a caller-supplied silence flag as a cache key.
  const checkedTracks=new WeakMap();
  async function inspectTracks(parts=[]){
    const tracks=[];
    for(const [i,part] of parts.entries()){
      const data=part.audio;
      if(!data?.startsWith('data:audio/'))continue;
      const previous=tracks.find(track=>track.data===data);
      const {duration,silent,review}=previous||await inspect(data,'audio');
      checkedTracks.set(part,{data,silent,review});
      tracks.push({part:i+1,duration,data,...(silent?{silent:true}:review?{review:true}:{})});
    }
    return tracks;
  }
  function trackIssues(parts=[],reviewed=[]){
    const issues=[];
    for(const [i,part] of parts.entries()){
      const data=part.audio;
      if(!data?.startsWith('data:audio/')){checkedTracks.delete(part);continue}
      // Drafts.parse accepts only canonical base64 and a matching MIME header,
      // so exact string equality compares every byte, including metadata.
      const first=parts.findIndex(other=>other.audio===data);
      if(first<i)issues.push({type:'duplicate',part:i+1,other:first+1});
      let check=checkedTracks.get(part);
      if(check?.data!==data){
        check=checkedTracks.get(first<i?parts[first]:reviewed?.[i]);
        if(check?.data!==data){
          try{check={data,...waveFlags(data)}}
          catch{check={data,invalid:true}}
        }
        checkedTracks.set(part,check);
      }
      if(check.invalid||check.silent)issues.push({type:check.invalid?'invalid':'silent',part:i+1});
      else if(i===3&&check.review)issues.push({type:'review',part:4});
    }
    return issues;
  }
  // A possible second checking period affects strict timing, not playability.
  const blocksPractice=issues=>issues.some(issue=>issue.type!=='review');
  function trackMessage({type,part,other},t=localise){
    if(type==='review')return t(
      'Part 4 ends with at least two minutes of digital silence. OIRP adds two minutes for checking. Listen to the ending and replace the track without that interval for exam mode.',
      '第 4 段末尾至少有两分钟数字静音。OIRP 会另计两分钟核对时间。请试听结尾，更换为不含这段核对时间的音轨后再核准。');
    if(type==='duplicate')return t(
      'Listening Part '+other+' and Part '+part+' use identical audio files.',
      '听力第 '+other+' 部分和第 '+part+' 部分的音轨完全相同。');
    if(type==='silent')return t('Listening Part '+part+' is entirely silent.','听力第 '+part+' 部分的音轨全程静音。');
    return t('The audio for Listening Part '+part+' is invalid.','听力第 '+part+' 部分的音轨无效。');
  }
  async function read(file,kind){
    if(!(file instanceof Blob))throw message('Choose a local media file.','请选择本机文件。');
    const extension=/\.([a-z0-9]+)$/i.exec(file.name||'')?.[1].toLowerCase();
    const mime=Object.hasOwn(mimeFor,extension)?mimeFor[extension]:undefined;
    limits(kind,mime,file.size);
    if(file.type&&file.type!=='application/octet-stream'&&!fileTypes[mime].includes(file.type))
      throw kind==='audio'?badAudio():badImage();
    let bytes,timer;
    try{
      const limit=new Promise((_,reject)=>{timer=setTimeout(reject,18000)});
      bytes=new Uint8Array(await Promise.race([file.arrayBuffer(),limit]));
      if(bytes.length!==file.size)throw Error();
    }catch{
      throw message('The file could not be read. Choose a local copy.','文件读取失败。请选择本机副本。');
    }finally{clearTimeout(timer)}
    const metadata=await header(bytes,mime);
    const data='data:'+mime+';base64,'+encode(bytes);
    return {data,...await probe(data,metadata)};
  }
  globalThis.PaperMedia=Object.freeze({read,inspect,isSilentWave,inspectTracks,trackIssues,blocksPractice,trackMessage});
})();
