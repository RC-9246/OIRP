// Executed as an async function body by the isolated, debug-only Swift suite.
// The tested UI runs the production app code. Only this test moves the clock.
const $=selector=>document.querySelector(selector);
const click=s=>{if(!$(s)||$(s).disabled)throw Error('Cannot click '+s);$(s).click()};
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const assert=(ok,note)=>{if(!ok)throw Error(note)};
const until=async (predicate,description)=>{
  for(let i=0;i<220;++i){if(predicate())return;await wait(45)}
  throw Error('Timeout '+description+' '+document.body.innerText.slice(0,340));
};
const seen=sel=>until(()=>$(sel),sel);
const host=window.nativeCall;
const checks=[];
const layout={viewport:[innerWidth,innerHeight,devicePixelRatio]};
const snapshot=async name=>{
  if (!name.startsWith('speaking')) await wait(160);
  if(['listening','reading','writing','notes','options','large','map','play'].includes(name)){
    if(['reading','notes','large'].includes(name)&&matchMedia('(min-width:1101px) and (min-height:541px)').matches){
      // Use live edges so this also checks Notes, large type and fractional sizes.
      const pane=$('#right').getBoundingClientRect(),footer=$('.examfoot').getBoundingClientRect();
      const grip=$('#divider span').getBoundingClientRect();
      assert(Math.abs(pane.bottom-footer.top)<=1,name+' reading pane must reach the footer');
      const lowerEdge=matchMedia('(max-height:680px)').matches?footer.bottom:footer.top;
      assert(Math.abs(grip.top+grip.height/2-(pane.top+lowerEdge)/2-2)<=1,name+' divider position');
    }
    const boxes=layout[name]={};
    for(const selector of ['.examhead','.taker strong','#help','#options','#notes','.instruction','#section-name','#instruction','#left h2','#left p','#divider','#divider span','.q-range','#essay','#count','.arrows #prev','#next','.examfoot','.navcells .number','#check','#side:not([hidden])','.optbar h1','#submission','#contrast','#play-once']){
      const el=$(selector);
      if(!el)continue;
      const {x,y,width,height}=el.getBoundingClientRect();
      boxes[selector]=[x,y,width,height].map(Math.round);
    }
  }
  await host('snapshot',{name});checks.push(name)};
const field=(s,value)=>{const el=$(s);el.focus();el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}))};
const day=Date.now;let shift=0;
const jump=async ms=>{shift+=ms;document.dispatchEvent(new Event('visibilitychange'));await wait(140)};
Date.now=()=>day()+shift;
let audios=[],samples=[];
const mediaPlay=HTMLMediaElement.prototype.play;
HTMLMediaElement.prototype.play=function(){
  this.muted=true;
  if(!audios.includes(this))audios.push(this);
  return mediaPlay.call(this);
};
window.nativeCall=async(op,params={})=>{
  if(['ai','record','keySet','stopRecord'].includes(op))throw Error('Disallowed during UI test');
  if(op==='speak'){samples.push(params.volumePercent);return true}
  return host(op,params);
};
await seen('[data-start="full"]');
click('#licence');
await until(()=>$('#licence-text')?.textContent.includes('GNU GENERAL PUBLIC LICENSE'),'offline licence');
assert($('#licence-text').textContent.includes('WebView2-exception.txt'),'section 7 notice');
click('#dialog [data-close]');
click('[data-mode="strict"]');await snapshot('home');
assert(window.Core && window.Speaking && window.Grader && window.Review,'missing script');
click('#ai');await snapshot('settings');click('[data-close]');
click('#lang');await snapshot('chinese');click('#lang');
click('[data-start="full"]');await snapshot('login');click('#confirm-id');await snapshot('instructions');
field('#sound-volume','0');click('#soundcheck');await seen('#soundcheck:enabled');
assert($('#begin').disabled&&!samples.length,'muted listening must not start');
field('#sound-volume','37');click('#soundcheck');await seen('#begin:enabled');
assert(samples.length===1&&samples[0]===37,'headphone check must use the selected volume');
click('#begin');
await seen('#play-once');await snapshot('play');assert(!audios.length,'early playback');click('#play-once');await until(()=>audios[0]?.currentTime>0.06&&!audios[0].paused,'audio playback');
assert(Math.abs(audios[0].volume-.37)<.001,'test volume differs from the sample');
assert(!$('#pause')&&!$('#submit')&&!$('#replay'),'Strict controls');
assert($('#time').textContent.startsWith('32:'),'32 minute listening');
field('[data-q="1"] input','Kelton');click('#flag');await snapshot('listening');
const first=audios[0],position=first.currentTime;
click('[data-part="1"]');click('[data-nav="16"]');await wait(540);await snapshot('map');assert($('.examhead').getBoundingClientRect().top===0,'map moved header');
assert(!first.paused&&first.currentTime>=position&&!audios[1],'navigating changed the track');
click('[data-nav="14"]');
const multi=document.querySelectorAll('[data-q="14"] input');
assert(multi.length>2,'multiple choice');multi[1].click();multi[2].click();
click('[data-part="0"]');
assert($('[data-nav="1"]').classList.contains('flagged'),'lost flag');
click('#check');await snapshot('review');click('[data-jump="1"]');
for(let i=1;i<=3;i++){
  await jump(450000);
  await until(()=>audios[i]?.currentTime>0&&!audios[i].paused,'track '+(i+1));
  assert(audios[i-1].paused,'overlapping tracks');
}
await jump(450000);
assert(audios.every(a=>a.paused),'track running in review');
assert($('#soundstatus').textContent.includes('Check'),'review phase');
await snapshot('listening-check');
await jump(120000);await seen('.passage');
layout.motion=await measureExamMotion({passive:oirpTestPassive});
click('[data-nav="7"]');field('[data-q="7"] input','pencil');
click('[data-nav="1"]');$('#right').scrollTop=0;
await wait(1900);await snapshot('reading');
const rng=document.createRange();
rng.setStart($('[data-w="5"]').firstChild,0);
rng.setEnd($('[data-w="10"]').firstChild,1);
getSelection().removeAllRanges();getSelection().addRange(rng);
$('[data-w="10"]').dispatchEvent(new MouseEvent('mouseup',{bubbles:true}));
await seen('[data-annotation="highlight"]');click('[data-annotation="highlight"]');
assert($('.an-highlight'),'highlight');
click('#notes');field('[data-note-scratch]','Check the timing reference.');await snapshot('notes');
click('#notes');click('[data-nav="4"]');await wait(540);await snapshot('diagram');
click('[data-part="1"]');await snapshot('matching');
click('[data-part="0"]');assert($('.an-highlight'),'remount highlight');
assert($('[data-q="7"] input').value==='pencil','lost input');
click('#options');await snapshot('options');click('#contrast');click('[data-choice="yellow"]');
click('#optBack');click('#fontsize');click('[data-choice="1"]');click('[data-close]');
assert($('#exam').dataset.contrast==='yellow'&&getComputedStyle($('.instruction')).fontSize==='19px','Options did not apply');await snapshot('contrast');
click('#options');click('#contrast');click('[data-choice="normal"]');click('[data-close]');
assert($('#exam').dataset.contrast==='normal'&&getComputedStyle($('.instruction')).fontSize==='19px','Large normal setting');
await snapshot('large');
click('#options');click('#contrast');click('[data-choice="normal"]');click('#optBack');
click('#fontsize');click('[data-choice="0"]');click('[data-close]');
await jump(3600000);await seen('#essay');await wait(1900);await snapshot('writing');
field('#essay','The chart shows a long-term trend.');
assert($('#count').textContent==='Words: 6','word count');
assert($('#essay').spellcheck===false,'spell check active');
click('#next');assert(!$('#essay').value,'writing pages mixed');
field('#essay','This is a separate response.');await snapshot('writing-two');
click('#prev');assert($('#essay').value.startsWith('The chart'),'Task 1 lost');
click('#help');await jump(3600000);await seen('[data-rv-skill="writing"]');
assert(!$('#dialog').open,'deadline left dialog open');
await snapshot('results');
let record=JSON.parse(await host('load')).history[0];
assert(record.results.length===3&&record.results.every(o=>o.expired),'deadline chain');
assert(record.results[0].report.raw===2&&record.results[1].report.raw===1,'objective scores');
assert(record.results[2].answers[2].startsWith('This is'),'writing lost');
click('#home');click('[data-mode="practice"]');click('[data-start="reading"]');
click('#begin');await seen('#pause');click('#pause');await jump(3700000);click('#resume');
assert($('#time').textContent.startsWith('60:')||$('#time').textContent.startsWith('59:'),'pause drift');
click('#submit');click('#affirm');await seen('[data-rv-skill="reading"]');
click('#home');click('[data-mode="strict"]');click('[data-start="writing"]');click('#begin');
await seen('#essay');field('#essay','Keep my answer');click('#options');click('#leave');await wait(140);
click('#dialog [data-close]');await wait(100);assert($('#essay').value==='Keep my answer','abandon cancelled');
click('#options');click('#leave');await wait(140);click('#affirm');await seen('[data-start="writing"]');
assert(!JSON.parse(await host('load')).active,'abandon retained active');
click('#papers');click('[data-paper="2"]');
assert($('#papers').textContent.includes('Bellhaven'),'GT choice');
click('[data-start="writing"]');click('#begin');await seen('#essay');
assert($('#left').textContent.includes('Dear Sam,'),'GT letter missing');
click('#options');click('#leave');await wait(140);click('#affirm');await seen('#papers');
click('#papers');click('[data-paper="0"]');
assert($('#papers').textContent.includes('Harbour'),'Academic re-selection');
// Suppress only the JS interval for one timed attempt. No focus/visibility
// event or manual submit can advance it. A native clock pulse must do so.
const interval=window.setInterval;
let suppressed=0, pulses=0;
const countPulse=()=>{pulses++};
window.addEventListener('oirp-clock',countPulse);
window.setInterval=(fn,ms,...args)=>ms===200?(suppressed++,0):interval(fn,ms,...args);
click('[data-start="writing"]');click('#begin');await seen('#essay');
window.setInterval=interval;
field('#essay','Retain this response on the deadline.');
shift+=3600100;
await seen('[data-rv-skill="writing"]');
window.removeEventListener('oirp-clock',countPulse);
assert(pulses>0&&suppressed===1,'native clock fallback did not run');
record=JSON.parse(await host('load')).history[0];
assert(record.results[0].expired&&record.results[0].answers[1].startsWith('Retain'),'native clock lock');
click('#home');
await captureSpeaking($('#app'),snapshot);
await host('finishTest',{data:'PASS actual WebKit entry, four decoded media tracks, accelerated strict LRW and practice; simulated speaking device. Screens: '+checks.join(', ')+'\n'+JSON.stringify(layout)});
