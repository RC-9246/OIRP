// The Web build ships original dialogue only. Synthesis stays on this device.
(() => {
  'use strict';
  const PART=450, RESERVE=1.5;
  let owner=null;
  // The host restores the saved exam deadline when the page is reopened.
  globalThis.addEventListener?.('pagehide',()=>owner?.pause());
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const installed=v=>v?.localService===true && /^en(?:[-_]|$)/i.test(v.lang);

  async function localVoices(engine){
    if(!engine||typeof globalThis.SpeechSynthesisUtterance!=='function')
      throw Error('Local speech synthesis is unavailable. Import a paper with recorded audio.');
    const read=()=>engine.getVoices().filter(installed);
    let voices=read();
    if(!voices.length)voices=await new Promise((resolve,reject)=>{
      function done(){
        clearTimeout(timer);
        engine.removeEventListener?.('voiceschanged',check);
      }
      function check(final=false){
        try{
          const list=read();
          if(list.length){ done();resolve(list) }
          else if(final===true){
            done();
            reject(Error('Install a local English voice or import a paper with recorded audio. Online voices are disabled.'));
          }
        }catch(error){done();reject(error)}
      }
      const timer=setTimeout(()=>check(true),2500);
      engine.addEventListener?.('voiceschanged',check);
      check();
    });
    // Prefer separate voices for the two people in the conversations.
    const cast={}, available=voices.slice();
    for(const [speaker,locale] of Object.entries({Daniel:'GB',Karen:'AU',Moira:'IE',Samantha:'US'})){
      const pool=available.length?available:voices;
      const choice=pool.find(v=>v.name.includes(speaker))||
        pool.find(v=>v.lang.toUpperCase().endsWith(locale))||pool[0];
      cast[speaker]=choice;
      if(available.length)available.splice(available.indexOf(choice),1);
    }
    return cast;
  }

  // Bound utterance size for engines that stall on long paragraphs. Attach the
  // authored silence to the end of each line, never to an internal break.
  function cues(lines,cast){
    if(!Array.isArray(lines)||!lines.length)throw Error('Missing Web listening dialogue.');
    const list=[];
    for(const {text,speaker,gap} of lines){
      if(!text?.trim()||!Object.hasOwn(cast,speaker)||!Number.isFinite(gap)||gap<0||gap>30)
        throw Error('Invalid Web listening dialogue.');
      const words=text.trim().split(/\s+/);
      while(words.length){
        let n=Math.min(24,words.length);
        while(n>1&&words.slice(0,n).join(' ').length>170)n--;
        if(n<words.length){
          for(let k=n;k>=Math.ceil(n/2);k--){
            if(/[.!?;:]$/.test(words[k-1])){n=k;break}
          }
        }
        // One-voice installations still need distinguishable conversation turns.
        const pitch=cast.Daniel===cast.Karen?({Daniel:.91,Karen:1.08,Samantha:1.05,Moira:1})[speaker]:1;
        list.push({words:words.splice(0,n),voice:cast[speaker],pitch,gap:words.length?0:gap});
      }
    }
    let count=0,silence=0;
    for(let i=list.length-1;i>=0;i--){
      const c=list[i];
      c.remaining=count+=c.words.length;
      c.gaps=silence+=c.gap;
    }
    if(silence>=PART-RESERVE)throw Error('Invalid Web listening dialogue duration.');
    const seconds=(PART-silence)/count;
    let at=0;
    for(const c of list){
      c.start=at;c.end=at+=c.words.length*seconds;
      at+=c.gap;
    }
    return list;
  }

  function makeTrack(engine,list){
    const pace=new Map();
    let offset=0, wall=0, monotonic=0, volume=1, running=false;
    let index=0, word=0, waitUntil=0, current=null, timer, guard;
    function time(){
      const elapsed=running?Math.max(0,Date.now()-wall,performance.now()-monotonic)/1000:0;
      return Math.min(PART,offset+elapsed);
    }
    // On a fresh page there is no retained engine state. Seek to a word on
    // the estimated script timeline. Live practice pauses retain the real cue.
    function seek(t){
      index=0;word=0;waitUntil=0;
      while(index<list.length&&list[index].end<=t)index++;
      const cue=list[index];
      if(!cue){waitUntil=PART;return}
      if(t<cue.start)waitUntil=cue.start;
      else word=Math.min(cue.words.length-1,Math.floor((t-cue.start)/(cue.end-cue.start)*cue.words.length));
    }
    function stop(){
      if(!running)return;
      offset=time();running=false;
      clearTimeout(guard);clearTimeout(timer);
      owner=null;
      if(current){
        const speaking=current;current=null;
        const fraction=(offset-speaking.start)/speaking.target;
        word+=speaking.boundary??clamp(Math.floor(fraction*speaking.count),0,speaking.count-1);
        try{engine.cancel()}catch{
          track.onerror?.(Error('Local speech could not be stopped.'));
        }
      }
    }
    function fail(reason){
      if(!running)return;
      stop();
      track.onerror?.(Error('Local speech interrupted: '+reason));
    }
    function next(){
      try{advance()}catch(error){fail(error.message)}
    }
    function advance(){
      if(!running)return;
      const at=time();
      if(at>=PART){
        if(index<list.length)return fail('recording deadline reached');
        stop();return;
      }
      if(waitUntil>at+.0001||index===list.length){
        const to=index===list.length?PART:waitUntil;
        timer=setTimeout(next,Math.max(1,(to-at)*1000));
        return;
      }
      const c=list[index], words=c.words.slice(word);
      // A voice can disappear mid-test. A stale selection can trigger browser
      // fallback, so confirm the current local voice before every utterance.
      const activeVoice=engine.getVoices().find(v=>installed(v)&&v.lang===c.voice.lang&&
        v.name===c.voice.name&&v.voiceURI===c.voice.voiceURI);
      if(!activeVoice)return fail('local English voice no longer available');
      const u=new SpeechSynthesisUtterance(words.join(' '));
      u.voice=activeVoice;u.lang=activeVoice.lang;u.volume=volume;u.pitch=c.pitch;
      if(!installed(u.voice))return fail('cannot select an offline voice');
      // Use the actual cost per word measured for this local voice. Preserve
      // subsequent gaps, with a small reserve for the final engine callback.
      const seconds=(PART-at-c.gaps-RESERVE)/(c.remaining-word);
      const target=Math.max(.2,seconds*words.length);
      u.rate=clamp((pace.get(c.voice)??60/170)*words.length/target,.62,1.85);
      current={u,start:at,count:words.length,target};
      u.onboundary=e=>{
        if(current?.u!==u||e.name!=='word'||!Number.isInteger(e.charIndex))return;
        current.boundary=clamp(u.text.slice(0,e.charIndex).trim().split(/\s+/).filter(Boolean).length,0,words.length-1);
      };
      u.onerror=e=>{if(current?.u===u)fail(e.error||'voice unavailable')};
      u.onend=()=>{
        if(current?.u!==u)return;
        clearTimeout(timer);
        current=null;
        const end=time(),elapsed=end-at;
        if(elapsed<.05||end>=PART)return fail('invalid speech duration');
        const observed=clamp(elapsed*u.rate/words.length,.16,.9);
        pace.set(c.voice,.65*(pace.get(c.voice)??observed)+.35*observed);
        index++;word=0;
        if(index===list.length&&end+c.gap>PART+.001)return fail('the voice exceeded its time budget');
        waitUntil=end+c.gap;
        next();
      };
      timer=setTimeout(()=>fail('local voice did not respond'),Math.max(12000,target*2600+4000));
      engine.speak(u);
    }
    function start(){
      if(owner&&owner!==track)owner.pause();
      if(offset>=PART||running)return;
      running=true;owner=track;wall=Date.now();monotonic=performance.now();
      guard=setTimeout(()=>{
        if(index<list.length)fail('local voice missed the playback deadline');
      },Math.max(0,(PART-offset-.5)*1000));
      next();
    }
    const track={
      duration:PART, seeking:false, onerror:null,
      // A headphone check must exercise the same local narrator as the first cue.
      get firstVoice(){return list[0].voice},
      get paused(){return !running},
      get ended(){return time()>=PART},
      get volume(){return volume},
      set volume(value){if(Number.isFinite(value))volume=clamp(value,0,1)},
      get currentTime(){return time()},
      set currentTime(value){
        if(!Number.isFinite(value))throw TypeError('Invalid listening position.');
        const t=clamp(value,0,PART),resume=running;
        stop();
        if(t===0||Math.abs(t-offset)>.05)seek(t);
        offset=t;
        if(resume)start();
      },
      pause:stop,
      async play(){start();if(!running&&offset<PART)throw Error('Local speech failed to start.')}
    };
    return track;
  }
  globalThis.browserTracks=async()=>{
    const script=globalThis.OIRPScript;
    if(!Array.isArray(script)||script.length!==4)throw Error('Missing Web listening script.');
    const engine=globalThis.speechSynthesis,cast=await localVoices(engine);
    return script.map(part=>makeTrack(engine,cues(part,cast)));
  };
})();
