// Optional wall-clock acceptance. Run only with a new isolated test directory.
// No timestamp substitutions, media seeking, private data or provider calls.
const find=s=>document.querySelector(s);
const wait=ms=>new Promise(done=>setTimeout(done,ms));
const expect=(ok,why)=>{if(!ok)throw Error(why)};
const seen=async(s,limit=30000)=>{
  const end=Date.now()+limit;
  while(!find(s)){expect(Date.now()<end,'Timed out at '+s);await wait(100)}
  return find(s);
};
const click=s=>{const b=find(s);expect(b&&!b.disabled,'Unavailable '+s);b.click()};
const type=(s,v)=>{const f=find(s);f.focus();f.value=v;f.dispatchEvent(new Event('input',{bubbles:true}))};
const native=window.nativeCall;
window.nativeCall=async(op,params)=>{
  if(['ai','record','keySet','export','stopRecord'].includes(op))throw Error('Unexpected operation');
  if(op==='speak')return true; // headphone prompt only
  return native(op,params);
};
const tracks=[],timeline=[],warnings=[],playEvents=[];
// Only the isolated runner that creates its own all-zero WAVs sets this.
const digitalSilence=typeof oirpSilentFixture!=='undefined'&&oirpSilentFixture===true;
const play=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(){
  if(!digitalSilence)this.muted=true;
  if(!tracks.includes(this))tracks.push(this);
  playEvents.push([tracks.indexOf(this)+1,this.playbackRate]);
  return play.call(this);
};
await seen('[data-start="full"]');
click('[data-mode="strict"]');click('[data-start="full"]');click('#confirm-id');
click('#soundcheck');await seen('#begin:enabled');click('#begin');
await seen('#play-once');
const start=Date.now(),elapsed=()=>Date.now()-start;
click('#play-once');
type('[data-q="1"] input','Kelton');click('#flag');
let last='',peak=[],maxGap=0,prev=start,lastCheckpoint=-60000;
const playedRanges=()=>tracks.map(track=>{
  const ranges=track.played;
  return Array.from({length:ranges.length},(_,i)=>[ranges.start(i),ranges.end(i)]);
});
while(!find('[data-rv-skill="writing"]')){
  expect(elapsed()<9160000,'Wall clock exceeded budget');
  const current=Date.now();maxGap=Math.max(maxGap,current-prev);prev=current;
  const skill=find('#exam')?.dataset.skill;
  expect(!find('#submit,#pause,#replay'),'Strict controls changed');
  const key=skill==='listening'?'audio-'+(find('#soundstatus').textContent.includes('Check')?5:tracks.length):skill;
  for(let i=0;i<tracks.length;i++)peak[i]=Math.max(peak[i]||0,tracks[i].currentTime);
  const phaseChanged=key&&last!==key;
  if(phaseChanged){
    timeline.push([key,elapsed()]);last=key;
    if(skill==='reading'){click('[data-nav="7"]');type('[data-q="7"] input','pencil')}
    if(skill==='writing'){
      type('#essay','The chart shows a change in usage.');click('#next');
      type('#essay','Public space can connect neighbours.');
    }
    await native('snapshot',{name:'wall-'+key});
  }
  const alert=find('#time-alert')?.textContent;
  if(alert&&warnings.at(-1)?.[1]!==alert)warnings.push([skill,alert,elapsed()]);
  // A power interruption must not erase hours of observations. This is
  // interim evidence only. Do not copy the session or the candidate's text.
  if(phaseChanged||elapsed()-lastCheckpoint>=60000){
    lastCheckpoint=elapsed();
    const active=JSON.parse(await native('load')).active;
    const partial={complete:false,duration:lastCheckpoint,timeline,warnings,peak,
      played:playedRanges(),maxGap,playEvents,interruptions:active?.interruptions?.length??null};
    await native('clockCheckpoint',{data:JSON.stringify(partial)});
  }
  await wait(300);
}
const duration=elapsed();
maxGap=Math.max(maxGap,start+duration-prev);
timeline.push(['results',duration]);
await wait(500);
const saved=JSON.parse(await native('load')).history[0];
const results=saved.results;
expect(saved.mode==='strict'&&results.length===3&&results.every(r=>r.expired),'Manual submission');
const listening=tracks.reduce((n,a)=>n+a.duration,120);
expect(Math.abs(results[0].elapsed-listening)<.01&&results.slice(1).every(r=>r.elapsed===3600),'Section duration');
expect(results[0].report.raw===1&&results[1].report.raw===1,'Marking');
expect(results[0].flags.includes(1)&&results[0].answers[1]==='Kelton'&&results[1].answers[7]==='pencil','Answers and flag');
expect(results[2].answers[1]==='The chart shows a change in usage.'&&
  results[2].answers[2]==='Public space can connect neighbours.','Writing retention');
const played=playedRanges();
const trace={duration,timeline,warnings,peak,played,maxGap,playEvents,interruptions:saved.interruptions.length};
const failures=realtimeFailures(trace);
const decision=failures.length?'FAIL '+failures.join(', '):digitalSilence?
  'PASS unaccelerated strict LRW timing with digital silence and simulated headphone prompt.':
  'PASS unaccelerated strict LRW timing with muted media and simulated headphone prompt.';
await native('finishTest',{data:decision+'\n'+JSON.stringify(trace)});
