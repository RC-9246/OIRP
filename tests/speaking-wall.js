// Isolated, fresh profile only. Real clock and host storage, no device or provider.
// Device replies are synthetic. This cannot establish voice quality or accuracy.
globalThis.speakingWall = async function speakingWall(checkpoint, snapshot) {
  const $ = selector => document.querySelector(selector);
  const expect = (ok, message) => { if (!ok) throw Error(message); };
  const until = selector => new Promise(resolve => {
    const observer = new MutationObserver(check);
    function check() {
      if ($(selector)) { observer.disconnect(); resolve($(selector)); }
    }
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled']});
    check();
  });
  const click = async selector => (await until(selector + ':not([disabled])')).click();
  const origin = Date.now(), mono = performance.now(), elapsed = () => Date.now()-origin;
  const native = window.nativeCall;
  const trace = {synthetic:true, accelerated:false, stages:[],devices:[],pulses:0,boundaries:[],questions:0,answers:0,failures:[]};
  const {stages,devices,failures} = trace;
  let live = false, checking = false, started = 0, stopped = 0, samplePlayed = 0;
  const silence = new Uint8Array(8044), view = new DataView(silence.buffer);
  function label(i,s) { silence.set(new TextEncoder().encode(s),i); }
  label(0,'RIFF');view.setUint32(4,8036,true);label(8,'WAVEfmt ');
  view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);
  view.setUint32(24,16000,true);view.setUint32(28,32000,true);view.setUint16(32,2,true);
  view.setUint16(34,16,true);label(36,'data');view.setUint32(40,8000,true);
  const wav=btoa(String.fromCharCode(...silence));
  const play=HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play=function(){
    this.muted=true;
    expect(this.src==='data:audio/wav;base64,'+wav, 'Unexpected media');
    samplePlayed++;
    return play.call(this);
  };
  await until('[data-start="speaking"]');
  const old = JSON.parse((await native('load')) || '{}') || {};
  expect(!old.history?.length && !old.active, 'Require an empty profile');
  window.nativeCall = async (op,params={}) => {
    if (op==='level') return 0.08;
    if (op==='record') {
      if (live) failures.push('Overlapping recordings');
      live=true; checking=params.check===true;
      devices.push([elapsed(),checking?'sample-open':'answer-open']);
      if (!checking) trace.answers++;
      if (checking&&!window.oirpWeb) await native('testSampleDeadline',{begin:true,sampleId:params.sampleId});
      return true;
    }
    if(op==='stopRecord'){
      if (!live) failures.push('Unmatched stop');
      devices.push([elapsed(),checking?'sample-close':'answer-close']);
      if (checking&&!window.oirpWeb) await native('testSampleDeadline',{begin:false});
      live=false;checking=false;return wav;
    }
    if (op==='speak') {
      if(live||!started||stopped) failures.push('Examiner overlap or invalid timing');
      trace.questions++;return true;
    }
    if (op==='stopSpeech') return true;
    if (op==='setStrict') {
      const ok=await native(op,params);
      if(ok!==true)failures.push('Mode not acknowledged');
      if(params.value){if(started)failures.push('Duplicate start');started=elapsed();}
      else if(started){if(stopped)failures.push('Duplicate end');stopped=elapsed();}
      return ok;
    }
    if (['load','save','loadLibrary'].includes(op)) return native(op,params);
    failures.push('Unexpected operation '+op);
    throw Error('Unexpected operation '+op);
  };
  const pulse=event=>{
    if(!started||stopped)return;
    trace.pulses++;
    const at=elapsed();
    queueMicrotask(()=>{
      const requested=event.detail?.nextIn;
      if(requested>0&&requested<1) trace.boundaries.push([at,Math.round(requested*1000)]);
    });
  };
  window.addEventListener('oirp-clock',pulse);
  let last=null, log=Promise.resolve();
  const seen=new Set();
  const observe=new MutationObserver(()=>{
    const node=$('[data-stage]');
    if (!node || node===last) return;
    last=node;
    const stage=node.dataset.stage, part=Number($('.sp-current b')?.textContent)||0;
    stages.push([elapsed(),stage,part,document.visibilityState]);
    if ($('[data-sp="next"],[data-sp="repeat"],[data-sp="unrecorded"],[data-sp="pause"]')) failures.push('Practice control in strict mode');
    if(stage==='prepare') $('[data-notes]').value='Synthetic cue';
    if(stage==='talk'&&!$('.sp-note')?.textContent.includes('Synthetic cue')) failures.push('Missing note');
    const data=JSON.stringify({...trace,complete:false});
    const key='part-'+part+'-'+stage;
    log=log.then(()=>checkpoint(data));
    if(['prepare','answer','talk'].includes(stage)&&!seen.has(key)){
      seen.add(key);
      log=log.then(()=>snapshot(key));
    }
  });
  observe.observe($('#app'),{childList:true,subtree:true});
  await click('[data-mode="strict"]');await click('[data-start="speaking"]');await click('#begin');
  await until('[data-stage="check"]');
  // Preflight runs for its full eight seconds. No scripted skip.
  await click('[data-sp="listen"]');await click('[data-sp="start"]');
  await until('[data-rv-skill="speaking"],[data-stage="interrupted"],[data-stage="start-error"]');
  observe.disconnect();window.removeEventListener('oirp-clock',pulse);
  await log;
  const history=JSON.parse(await native('load'))?.history||[];
  const record=history[0],result=record?.results?.[0];
  const when = (stage,part) => stages.find(r=>r[1]===stage&&r[2]===part)?.[0];
  const prep=when('prepare',2),talk=when('talk',2),p3=when('answer',3);
  trace.sample=devices[1]?.[0]-devices[0]?.[0];
  trace.preparation=talk-prep;
  trace.longTurn=devices.find(r=>r[0]>talk && r[1]==='answer-close')?.[0]-talk;
  trace.partMs=[prep-started,p3-prep,stopped-p3];
  trace.total=stopped-started;trace.monotonicDelta=Math.round(performance.now()-mono)-elapsed();
  trace.persisted=result?.elapsed;
  const within=(n,low,high)=>Number.isFinite(n)&&n>=low&&n<=high;
  if(!within(trace.sample,7950,9000)||samplePlayed!==1)failures.push('Sound check');
  if(!within(trace.preparation,59950,61000)||!within(trace.longTurn,119950,121000))failures.push('Part 2 timing');
  if(!within(trace.partMs[0],239950,300500)||!within(trace.partMs[1],179950,240500)||
    !within(trace.partMs[2],239950,300500)||!within(trace.total,660000,840000))failures.push('Interview duration');
  if(live||!started||!stopped||!when('answer',1)||!when('answer',2)||!p3||trace.answers<12) failures.push('Missing phase or unclosed capture');
  if(history.length!==1||record?.mode!=='strict'||result?.skill!=='speaking'||!result.recorded||
    result.elapsed!==Math.round(trace.total/1000)||JSON.stringify(record).includes(wav.slice(0,80)))failures.push('Missing, duplicated or unexpected stored data');
  if(!window.oirpWeb&&!trace.pulses)failures.push('No native deadline pulses');
  trace.complete=true;
  return trace;
};
