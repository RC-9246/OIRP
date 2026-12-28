// Optional real-time WKWebView diagnostic. The runner supplies four silent WAVs
// with an ordinary 30-minute total and three early handoffs. Do not mute an
// active HTML player here: WebKit treats that differently on visibility changes.
const host=window.nativeCall;
const wait=ms=>new Promise(done=>setTimeout(done,ms));
const find=s=>document.querySelector(s);
const check=(ok,message)=>{if(!ok)throw Error(message)};
async function click(selector){
  const end=Date.now()+12000;
  while(!find(selector)){check(Date.now()<end,'Missing '+selector);await wait(80)}
  const button=find(selector);check(!button.disabled,'Disabled '+selector);button.click();
}
window.nativeCall=(op,params)=>{
  if(op==='speak')return Promise.resolve(true); // Simulated preflight only.
  if(['record','stopRecord','ai','keySet','keyHas'].includes(op))throw Error('Unexpected device or service');
  return host(op,params);
};
const media=[],plays=[],starts=[],visibility=[];
let start;
const elapsed=()=>Date.now()-start;
const original=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(){
  check(/\/audio\/part[1-4]\.wav$/.test(this.src),'Expected test WAV');
  if(!media.includes(this)){
    const part=media.push(this);
    this.addEventListener('playing',()=>starts.push([part,elapsed(),this.muted,this.paused]));
  }
  plays.push([media.indexOf(this)+1,elapsed(),this.currentTime,this.playbackRate]);
  return original.call(this);
};
await click('[data-mode="strict"]');await click('[data-start="full"]');await click('#confirm-id');
await click('#soundcheck');await click('#begin:enabled');
while(!find('#play-once'))await wait(50);
start=Date.now();
document.addEventListener('visibilitychange',()=>visibility.push([elapsed(),document.visibilityState]));
await click('#play-once');
const field=find('[data-q="1"] input');field.value='Kelton';
field.dispatchEvent(new Event('input',{bubbles:true}));await click('#flag');
await wait(1900);
await host('testVisibility',{shown:false});
while(elapsed()<13300)await wait(200);
await host('testVisibility',{shown:true});
while(elapsed()<20000)await wait(200);
const attempt=JSON.parse(await host('load')).active;
const played=media.map(a=>{
  const ranges=a.played;
  return Array.from({length:ranges.length},(_,i)=>[ranges.start(i),ranges.end(i)]);
});
const flags=[];
if(!visibility.some((p,i)=>p[1]==='hidden'&&visibility.slice(i+1).some(q=>q[1]==='visible')))flags.push('visibility');
if(plays.length!==4||plays.some(([part,,offset,rate],i)=>part!==i+1||offset>.01||rate!==1))flags.push('play requests');
const audibleStarts=starts.filter(([, ,muted,paused])=>!muted&&!paused);
if(audibleStarts.length!==4||audibleStarts.some(([part],i)=>part!==i+1))flags.push('unexpected player start');
if(played.length!==4||played.some((ranges,i)=>ranges.length!==1||ranges[0][0]>.01||
   ranges[0][1]<(i===3?.5:attempt.lengths[i]-.05)))flags.push('played ranges');
if(media.some((a,i)=>i<3?(!a.paused||!a.muted):(a.paused||a.muted)))flags.push('player state');
if(attempt.deadline-attempt.startedAt!==1920000||attempt.interruptions.length||
   attempt.answers[1]!=='Kelton'||!attempt.flags.includes(1)||find('#pause,#submit,#replay'))flags.push('attempt');
await host('finishTest',{data:(flags.length?'FAIL '+flags.join(', '):'PASS early handoffs with digital silence')+
  '\n'+JSON.stringify({visibility,plays,starts,played,deadline:attempt.deadline-attempt.startedAt,
    interruptions:attempt.interruptions.length})});
