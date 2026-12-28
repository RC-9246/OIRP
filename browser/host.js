// Browser implementation of the desktop bridge. Loaded by the Web build only.
(() => {
  'use strict';
  const MiB = 1024 ** 2;
  let strict = false;

  // IndexedDB serialises individual transactions, but each tab holds its own
  // complete snapshot. Take the same origin-wide lock before the first read
  // as well as writes so a second tab cannot start from a stale snapshot.
  let ownership, releaseStore, leaving = false;
  function ownStore() {
    if (leaving) throw Error('This page has closed. Reopen OIRP.');
    if (ownership) return ownership;
    if (!navigator.locks?.request) return; // Older browsers require one tab.
    ownership = new Promise((resolve,reject) => {
      navigator.locks.request('OIRP-Web:local', {ifAvailable:true}, lock => {
        if (!lock || leaving) {
          reject(Error('OIRP is already open in another tab. Return there, or close that tab and choose Retry. 请回到已打开的 OIRP 标签页，或先关闭它再重试。'));
          return;
        }
        return new Promise(release => {
          releaseStore = release;
          resolve();
        });
      }).catch(() => reject(Error('Browser storage is unavailable. Allow site data and retry.')));
    });
    return ownership;
  }

  // Complete saves only on transaction commit. Keep a failed write from
  // poisoning subsequent saves and never silently fall back to volatile data.
  let connection, queue = Promise.resolve();
  function openStore() {
    if (connection) return Promise.resolve(connection);
    return new Promise((resolve,reject) => {
      const request = indexedDB.open('OIRP-Web',1);
      let blocked = false;
      request.onupgradeneeded = () => request.result.createObjectStore('local');
      request.onblocked = request.onerror = () => {
        blocked = true;
        reject(Error('Browser storage is unavailable. Close other OIRP tabs and allow site data.'));
      };
      request.onsuccess = () => {
        const db = request.result;
        if (blocked) { db.close(); return; }
        db.onversionchange = db.onclose = () => {
          db.close();
          if (connection === db) connection = undefined;
        };
        connection = db;
        resolve(db);
      };
    });
  }
  function documentBlob(data,limit,type='application/json') {
    const invalid = () => Error('Invalid document or over '+limit/MiB+' MiB.');
    if (typeof data !== 'string' || data.length > limit || data.isWellFormed?.() === false)
      throw invalid();
    const bytes = new Blob([data],{type});
    if (bytes.size > limit) throw invalid();
    return bytes;
  }
  function checkPaperAccess() {
    if (strict) throw Error('Unavailable during a timed test.');
  }
  async function readLibrary(value,limit) {
    checkPaperAccess();
    if (value === undefined) return '';
    if (value instanceof Blob) {
      if (value.size > limit) throw Error('Stored document exceeds '+limit/MiB+' MiB.');
      value = await value.text();
      checkPaperAccess();
    } else {
      documentBlob(value,limit);
    }
    if (!value) throw Error('Empty library record.');
    return value;
  }
  function store(op, data, record) {
    // Keep the v1 paper and session available until migration is confirmed.
    // The library index and each immutable revision occupy separate records.
    const library = op.endsWith('Library');
    if (library && (typeof record !== 'string' || !/^(?:index|p-[a-f0-9]{32})$/.test(record)))
      throw Error('Invalid library identifier.');
    const id = library ? 'library:'+record : op.endsWith('Paper') ? 'paper' : 'session';
    const limit = (library && record === 'index' ? 4 : 160)*MiB;
    const write = op.startsWith('save');
    const restricted = library || op === 'savePaper';
    const run = queue.then(async () => {
      if (restricted) checkPaperAccess();
      let paperBlob;
      if (write) {
        const bytes = documentBlob(data,limit);
        // Large UTF-16 strings can exceed IndexedDB's per-value transfer limit.
        if (id !== 'session' && bytes.size >= 8*MiB) paperBlob = bytes;
        if (data) {
          if (id !== 'session') {
            try { JSON.parse(data); } catch { throw Error('Invalid paper JSON.'); }
          } else {
            // Exam keys in the paper are legitimate. Session data must not
            // persist tokens, raw microphone clips or in-memory key status.
            const state = JSON.parse(data, (name,value) =>
              /^(?:apiKey|key|secret|authorization|token|base64|clips|recordings)$/i.test(name) ? undefined : value);
            for (const profile of state.prefs?.profiles || []) profile.useStored = false;
            data = JSON.stringify(state);
          }
        }
      }
      async function attempt(blob) {
        await ownStore();
        const db = await openStore();
        if (leaving) throw Error('This page has closed. Reopen OIRP.');
        if (restricted) checkPaperAccess();
        return new Promise((resolve,reject) => {
          const tx = db.transaction('local', write ? 'readwrite' : 'readonly');
          const local = tx.objectStore('local');
          const action = !write ? local.get(id) : data ? local.put(blob ?? data,id) : local.delete(id);
          tx.oncomplete = () => {
            if (library && !write) { resolve(readLibrary(action.result,limit)); return; }
            const result = write ? true : action.result ?? '';
            // Reads also accept a paper saved by a previous release as a string.
            resolve(result instanceof Blob ? result.text() : result);
          };
          tx.onabort = () => {
            // Nonpersistent WebKit stores can reject Blob preparation. Only
            // this specific abort permits one new transaction with the same text.
            if (blob && tx.error?.name === 'UnknownError' &&
                tx.error.message === 'Error preparing Blob/File data to be stored in object store') {
              resolve(false);
              return;
            }
            reject(Error('Local storage failed. Check available space and site permissions.'));
          };
          // Let the browser start committing a session before the next UI
          // turn. Only oncomplete acknowledges durability to the caller.
          if(write && id==='session')tx.commit?.();
        });
      }
      if (paperBlob && await attempt(paperBlob)) return true;
      return attempt();
    });
    queue = run.catch(() => {});
    return run;
  }

  function download({name,data,base64}) {
    if (typeof data !== 'string' || typeof name !== 'string' ||
        !/^[A-Za-z0-9_-]{1,150}\.(json|wav)$/.test(name) || base64 !== name.endsWith('.wav'))
      throw Error('Invalid export.');
    const content = base64 ? Uint8Array.from(atob(data),c=>c.charCodeAt(0)) : data;
    return downloadFile(name,new Blob([content],{type:base64?'audio/wav':'application/json'}));
  }
  function exportPaper({name,data,base64}) {
    if (typeof name !== 'string' || !/^[A-Za-z0-9_-]{1,150}\.(json|txt)$/.test(name) || base64)
      throw Error('Invalid paper export.');
    const json = name.endsWith('.json');
    const file = documentBlob(data,160*MiB,json?'application/json':'text/plain;charset=utf-8');
    if (json) {
      try { JSON.parse(data); } catch { throw Error('Invalid paper JSON.'); }
    }
    return downloadFile(name,file);
  }
  function downloadFile(name,file) {
    const link = document.createElement('a');
    link.download = name;
    link.href = URL.createObjectURL(file);
    try {
      document.body.append(link);
      link.click();
      return true; // Browser decides where or whether to save.
    } finally {
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href),30000);
    }
  }

  // The page's review dialog obtains per-recipient consent before calling ai.
  // No provider request is made for settings, availability or offline checks.
  const keys = new Map(), requests = new Set();
  function recipient({slot,endpoint}) {
    if (!['primary','secondary'].includes(slot) || typeof endpoint !== 'string' ||
        !/^https?:\/\/[!-~]{1,4088}$/.test(endpoint) || /[\\?#@]/.test(endpoint))
      throw Error('Invalid reviewer URL.');
    const url = new URL(endpoint);
    const local = ['localhost','127.0.0.1','[::1]'].includes(url.hostname);
    if (url.href !== endpoint || url.port === '0' || (!local && url.protocol !== 'https:'))
      throw Error('Only HTTPS or exact loopback addresses can be used.');
    return {local, saved:keys.get(slot)?.endpoint === endpoint ? keys.get(slot).key : ''};
  }
  function checkKey(key,endpoint) {
    if (typeof key !== 'string' || !/^[!-~]{0,8192}$/.test(key) || (key && endpoint.includes(key)))
      throw Error('Invalid key.');
  }
  async function readResponse(response,key) {
    const limit = 8*MiB;
    if (!response.ok || response.redirected || Number(response.headers.get('content-length')) > limit)
      throw Error('Review unavailable.');
    const reader = response.body.getReader(), decoder = new TextDecoder('utf-8',{fatal:true});
    let size = 0, text = '';
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw Error('Review too large.');
      text += decoder.decode(value,{stream:true});
    }
    text += decoder.decode();
    // Never surface a provider error body or a directly reflected API key.
    JSON.parse(text,(name,value) => {
      if (key && (name.includes(key) || (typeof value === 'string' && value.includes(key))))
        throw Error('Unsafe provider response.');
      return value;
    });
    return text;
  }
  async function review(params) {
    const {local,saved} = recipient(params);
    const {body,endpoint,useStored} = params;
    if (!window.isSecureContext) throw Error('Use HTTPS or localhost.');
    if (!local && navigator.onLine === false) throw Error('Browser offline. Reconnect and retry.');
    if (useStored && !saved) throw Error('Re-enter the temporary key for this address.');
    const key = useStored ? saved : params.key ?? '';
    checkKey(key,endpoint);
    if (typeof body !== 'string' || body.length > 96*MiB || new Blob([body]).size > 96*MiB)
      throw Error('Maximum request size is 96 MiB.');
    const payload = JSON.parse(body);
    if (typeof payload?.model !== 'string' || !payload.model.trim() ||
        !Array.isArray(payload.messages) || !payload.messages.length ||
        !payload.messages.every(m => m && typeof m === 'object' && !Array.isArray(m)))
      throw Error('Missing model or messages.');
    const headers = {'Content-Type':'application/json',Accept:'application/json'};
    if (key) headers.Authorization = 'Bearer ' + key;
    const controller = new AbortController();
    requests.add(controller);
    const timeout = setTimeout(() => controller.abort(),180000);
    try {
      const response = await fetch(endpoint,{
        method:'POST',headers,body,mode:'cors',credentials:'omit',cache:'no-store',
        redirect:'error',referrerPolicy:'no-referrer',signal:controller.signal
      });
      return await readResponse(response,key);
    } catch {
      throw Error('Review failed. Check network access, CORS, model and temporary key.');
    } finally {
      clearTimeout(timeout);
      controller.abort();
      requests.delete(controller);
    }
  }

  // Explicitly choose an installed English voice. Never invoke the browser's
  // default fallback, which may be backed by a hosted service.
  let stopVoice;
  function speak(text,sample) {
    stopVoice?.();
    const synth = window.speechSynthesis;
    if (!synth || !window.SpeechSynthesisUtterance || typeof text !== 'string' || !text.trim())
      throw Error('Offline voice unavailable.');
    if (sample && (!sample.voice || !(sample.volume > 0 && sample.volume <= 1)))
      throw Error('Offline voice unavailable.');
    return new Promise((resolve,reject) => {
      let timeout, utterance, done = false;
      function finish(result) {
        if (done) return;
        done = true;
        clearTimeout(timeout);
        synth.removeEventListener?.('voiceschanged',start);
        if (utterance) utterance.onstart = utterance.onend = utterance.onerror = null;
        stopVoice = undefined;
        if (result === true) resolve(true);
        else {
          if (utterance) try { synth.cancel(); } catch {}
          if (result === false) resolve(false);
          else reject(Error('Install and enable an offline English voice.'));
        }
      }
      stopVoice = () => finish(false);
      function start() {
        if (utterance || done) return;
        try {
          const match = v => v?.localService === true && /^en(?:[-_]|$)/i.test(v.lang) &&
            (!sample || (v.name === sample.voice.name && v.lang === sample.voice.lang &&
              v.voiceURI === sample.voice.voiceURI));
          const voice = synth.getVoices().find(match);
          if (!voice) return;
          clearTimeout(timeout);
          timeout = setTimeout(() => finish(),sample ? 15000 : 60000);
          utterance = new SpeechSynthesisUtterance(text);
          utterance.voice = voice;
          if (!match(utterance.voice)) return finish();
          utterance.lang = voice.lang;
          if (sample) utterance.volume = sample.volume;
          // A disabled engine can emit an immediate end after waiting in the
          // queue. Exclude that wait when the engine reports a start event.
          const queued = performance.now();
          let started;
          utterance.onstart = () => { started ??= performance.now(); };
          utterance.onend = () => finish(performance.now() - (started ?? queued) >= 50 ? true : undefined);
          utterance.onerror = () => finish();
          synth.speak(utterance);
        } catch { finish(); }
      }
      timeout = setTimeout(() => finish(),2000);
      synth.addEventListener?.('voiceschanged',start);
      start();
      if (!utterance && !synth.addEventListener) finish();
    });
  }

  // A user-provided recording needs no speech engine. Do not reveal its
  // contents during the sound check or accept a suspended audio context.
  function checkTone(volume) {
    stopVoice?.();
    if (!(volume > 0 && volume <= 1)) return false;
    return new Promise(resolve => {
      let context,osc,done=false;
      const finish=ok=>{
        if(done)return;
        done=true;
        clearTimeout(timer);
        stopVoice=undefined;
        if(osc)osc.onended=null;
        try{context?.close().catch(()=>{})}catch{}
        resolve(ok);
      };
      const timer=setTimeout(()=>finish(false),5000);
      stopVoice=()=>finish(false);
      try{
        context=new AudioContext();
        const play=()=>{
          if(done)return;
          if(context.state!=='running')return finish(false);
          const gain=context.createGain(),start=context.currentTime;
          osc=context.createOscillator();
          osc.frequency.value=520;
          gain.gain.value=.075*volume;
          osc.connect(gain).connect(context.destination);
          osc.onended=()=>finish(context.state==='running' && context.currentTime-start>=.6);
          osc.start();
          osc.stop(start+.7);
        };
        if(context.state==='running')play();
        else context.resume().then(play).catch(()=>finish(false));
      }catch{finish(false)}
    });
  }

  const targetRate = 16000;
  async function wav({parts,frames,rate}) {
    if (!frames) throw Error('No microphone samples.');
    const samples = new Float32Array(frames);
    let offset = 0;
    for (const part of parts) { samples.set(part,offset); offset += part.length; }
    let mono = samples;
    if (rate !== targetRate) {
      // Use Web Audio's sample-rate converter with the actual hardware rate.
      const offline = new OfflineAudioContext(1,Math.max(1,Math.round(frames*targetRate/rate)),targetRate);
      const source = offline.createBufferSource();
      source.buffer = offline.createBuffer(1,frames,rate);
      source.buffer.copyToChannel(samples,0);
      source.connect(offline.destination);
      source.start();
      mono = (await offline.startRendering()).getChannelData(0);
    }
    const bytes = new Uint8Array(44 + mono.length*2);
    const view = new DataView(bytes.buffer);
    const tag = (position,s) => bytes.set(new TextEncoder().encode(s),position);
    const u32 = (position,n) => view.setUint32(position,n,true);
    const u16 = (position,n) => view.setUint16(position,n,true);
    tag(0,'RIFF'); u32(4,bytes.length-8); tag(8,'WAVEfmt '); u32(16,16);
    u16(20,1); u16(22,1); u32(24,targetRate); u32(28,targetRate*2);
    u16(32,2); u16(34,16); tag(36,'data'); u32(40,bytes.length-44);
    let hasSignal = false;
    for (let i=0;i<mono.length;i++) {
      const value = Math.max(-1,Math.min(1,mono[i]));
      const pcm = Math.round(value*(value<0?32768:32767));
      if (pcm) hasSignal = true;
      view.setInt16(44+2*i,pcm,true);
    }
    if (!hasSignal) throw Error('Microphone returned digital silence.');
    let binary = '';
    for (let i=0;i<bytes.length;i+=16384)
      binary += String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(binary);
  }

  let mic;
  function disconnectInput(capture) {
    clearTimeout(capture.limit);
    capture.stream?.getTracks().forEach(track => track.stop());
    capture.node?.port.close();
    capture.source?.disconnect();
    capture.node?.disconnect();
    capture.context.close().catch(()=>{});
  }
  function release(capture) {
    if (!capture) return;
    if (mic === capture) mic = undefined;
    if (!capture.buffered) disconnectInput(capture);
    capture.finish?.(false);
  }
  async function record(check, sampleId) {
    if (mic || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia ||
        !window.AudioContext || !window.AudioWorkletNode || !window.OfflineAudioContext)
      throw Error('Recording needs HTTPS or localhost, microphone permission and Web Audio.');
    const context = new AudioContext();
    const capture = mic = {context,parts:[],frames:0,level:0,rate:context.sampleRate};
    try {
      // Start the audio context inside the user gesture. A suspended context
      // can otherwise leave the UI waiting forever after permission is granted.
      const ready = context.resume().then(() => true,() => false);
      capture.stream = await navigator.mediaDevices.getUserMedia({audio:{channelCount:1},video:false});
      if (mic !== capture) throw Error('Cancelled.');
      try {
        const startup = Promise.all([ready,context.audioWorklet.addModule('./pcm-worker.js')]);
        const blocked = new Promise((_,reject) => {
          capture.limit = setTimeout(() => reject(Error('Audio blocked.')),5000);
        });
        const [running] = await Promise.race([startup,blocked]);
        if (!running || mic !== capture || context.state !== 'running') throw Error('Audio blocked.');
      } finally { clearTimeout(capture.limit); }
      const track = capture.stream.getAudioTracks()[0];
      if (!track || track.readyState !== 'live') throw Error('Microphone unavailable.');
      capture.source = context.createMediaStreamSource(capture.stream);
      const node = capture.node = new AudioWorkletNode(context,'oirp-capture',{
        channelCount:1,channelCountMode:'explicit',outputChannelCount:[1],processorOptions:{check}
      });
      node.port.onmessage = ({data}) => {
        if (mic !== capture || capture.buffered) return;
        if (data === 'done') {
          if (capture.finish) capture.finish(true);
          else if (check) {
            // Release the stream even when the UI has not requested the clip.
            // Only this pending check may consume the buffered PCM, once.
            capture.buffered = true;
            capture.level = 0;
            disconnectInput(capture);
            if (Number.isSafeInteger(sampleId) && sampleId > 0)
              window.dispatchEvent(new CustomEvent('oirp-sample-ended',{detail:{sampleId}}));
          }
          return;
        }
        capture.parts.push(data);
        capture.frames += data.length;
        let sum = 0;
        for (const sample of data) sum += sample*sample;
        capture.level = Math.min(1,Math.sqrt(sum/data.length));
      };
      node.onprocessorerror = track.onended = () => { if (!capture.buffered) release(capture); };
      capture.limit = setTimeout(() => release(capture),check ? 10000 : 150000);
      capture.source.connect(node);
      node.connect(context.destination);
      return true;
    } catch {
      release(capture);
      throw Error('Check microphone permission and audio support.');
    }
  }
  async function stopRecord() {
    const capture = mic;
    if (!capture?.node || capture.finish) throw Error('Recording unavailable.');
    if (capture.buffered) {
      mic = undefined;
      return wav(capture);
    }
    try {
      const flushed = await new Promise(resolve => {
        const timer = setTimeout(() => resolve(false),2000);
        capture.finish = ok => { clearTimeout(timer); resolve(ok); };
        capture.node.port.postMessage('stop');
      });
      if (!flushed) throw Error('Microphone interrupted.');
    } finally { release(capture); }
    return wav(capture);
  }

  function warn(event) {
    event.preventDefault();
    event.returnValue = true;
  }
  window.addEventListener('pagehide',() => {
    leaving = true;
    releaseStore?.();
    keys.clear();
    for (const request of requests) request.abort();
    stopVoice?.();
    release(mic);
  });
  window.addEventListener('pageshow',event => {
    // A suspended page can have stale exam time and discarded input devices.
    if (event.persisted) window.location.reload();
  });
  window.oirpWeb = true;
  window.oirpHost = async (op,params={}) => {
    if (strict && ['ai','keySet','keyHas','savePaper','export','loadLibrary','saveLibrary','exportPaper'].includes(op))
      throw Error('Unavailable during a timed test.');
    switch (op) {
      case 'licences': {
        const response = await fetch('./licences.txt', {mode:'same-origin', credentials:'omit', redirect:'error'});
        if (!response.ok) throw Error('Missing local licences.');
        return response.text();
      }
      case 'load': case 'save': case 'loadPaper': case 'savePaper':
      case 'loadLibrary': case 'saveLibrary':
        return store(op,params.data,params.id);
      case 'setStrict':
        if (typeof params.value !== 'boolean') throw Error('Missing mode.');
        strict = params.value;
        if (strict) {
          window.addEventListener('beforeunload',warn);
          for (const request of requests) request.abort();
        } else window.removeEventListener('beforeunload',warn);
        return true;
      case 'export': return download(params);
      case 'exportPaper': return exportPaper(params);
      case 'record': return record(params.check === true, params.sampleId);
      case 'stopRecord': return stopRecord();
      case 'level': return mic?.level ?? 0;
      case 'speak': return speak(params.text,params.sample);
      case 'checkTone': return checkTone(params.volume);
      case 'stopSpeech': stopVoice?.(); return true;
      case 'keyHas': return Boolean(recipient(params).saved);
      case 'keySet':
        recipient(params);
        checkKey(params.key,params.endpoint);
        if (params.key) keys.set(params.slot,{endpoint:params.endpoint,key:params.key});
        else keys.delete(params.slot);
        return true;
      case 'ai': return review(params);
      default: throw Error('Unsupported browser operation.');
    }
  };
})();
