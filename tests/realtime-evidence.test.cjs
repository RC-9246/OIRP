'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const check=require('./realtime-evidence.cjs');

function baseline(){
  return {
    duration:9120422,maxGap:734,interruptions:0,peak:[449.8,450,449.4,449.7],
    playEvents:[[1,1],[2,1],[3,1],[4,1]],
    played:[[[0,450]],[[0,450]],[[0,450]],[[0,450]]],
    timeline:[['audio-1',32],['audio-2',450102],['audio-3',900170],['audio-4',1350120],
      ['audio-5',1800460],['reading',1920302],['writing',5520411],['results',9120422]],
    warnings:[['reading','10 minutes remaining',4920112],['reading','5 minutes remaining',5220121],
      ['writing','10 minutes remaining',8520272],['writing','5 minutes remaining',8820432]]
  };
}

test('accept complete natural-time evidence within the observation tolerance',()=>{
  assert.deepEqual(check(baseline()),[]);
});
test('reproduce the interrupted WebKit trace even when the final time and four peaks look correct',()=>{
  const run={...baseline(),duration:9121327,maxGap:1614646,interruptions:1,peak:[449.768,450,450,450],
    timeline:[['audio-1',7],['audio-2',450189],['audio-3',901186],['audio-4',1351139],
      ['reading',3053135],['writing',5520466],['results',9121327]]};
  assert.deepEqual(check(run),['interrupted','observation gap','phase sequence']);
});
test('an interruption, missing check period or late transition independently fail',()=>{
  const a=baseline();a.interruptions=1;assert.deepEqual(check(a),['interrupted']);
  const b=baseline();b.timeline.splice(4,1);assert.deepEqual(check(b),['phase sequence']);
  const c=baseline();c.timeline[5][1]+=5000;assert.deepEqual(check(c),['phase sequence']);
  const d=baseline();d.maxGap=5001;assert.deepEqual(check(d),['observation gap']);
});
test('a missing, wrongly attributed or expired warning cannot pass',()=>{
  const a=baseline();a.warnings.shift();assert.deepEqual(check(a),['warnings']);
  const b=baseline();b.warnings[0][0]='writing';assert.deepEqual(check(b),['warnings']);
  const c=baseline();c.warnings[0][2]+=6000;assert.deepEqual(check(c),['warnings']);
});
test('reject partial media, duplicate calls, altered playback rates and non-finite times',()=>{
  const a=baseline();a.peak[3]=100;assert.deepEqual(check(a),['media']);
  const b=baseline();b.playEvents.push([4,1]);assert.deepEqual(check(b),['playback']);
  const c=baseline();c.playEvents[0][1]=1.25;assert.deepEqual(check(c),['playback']);
  const d=baseline();d.timeline[4][1]=NaN;assert.deepEqual(check(d),['phase sequence']);
  const e=baseline();e.duration=Infinity;assert.deepEqual(check(e),['wall time']);
});

test('a high media position cannot substitute for continuous played ranges',()=>{
  const missing=baseline();delete missing.played;
  assert.deepEqual(check(missing),['played ranges']);
  // An internal jump can leave 448.1 seconds played and a peak of 450.
  for(const last of [[],[[0,388],[389.9,450]],[[2.1,450]],[[0.9,450]],[[0,448.748387]],[[0,NaN]],[[0,451]],[[0,450,1]]]){
    const run=baseline();run.peak[3]=450;run.played[3]=last;
    assert.deepEqual(check(run),['played ranges']);
  }
});

// Exercise the script as assembled for WebKit. This fixture only checks the
// reporting path. It never counts as a real clock, browser or audio run.
test('the Mac harness reports failed observations and preserves the trace',async()=>{
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const text=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
  const script='(async()=>{\n'+text('realtime-evidence.cjs')+'\n'+text('realtime-mac.js')+'\n})()';
  const source=new vm.Script(script);
  async function exercise(interruptions,jump=false,silentFixture=false){
    let now=0,result,active=-1;
    const checkpoints=[];
    class Player{
      constructor(){this.duration=450;this.currentTime=0;this.playbackRate=1;this.muted=false}
      get played(){
        const split=jump&&this===players[3];
        return {length:split?2:1,start:i=>i?389.9:0,end:i=>split&&!i?388:this.currentTime};
      }
      play(){return Promise.resolve()}
    }
    const players=Array.from({length:4},()=>new Player());
    const load=JSON.stringify({history:[{mode:'strict',interruptions,results:[
      {expired:true,elapsed:1920,report:{raw:1},flags:[1],answers:{1:'Kelton'}},
      {expired:true,elapsed:3600,report:{raw:1},answers:{7:'pencil'}},
      {expired:true,elapsed:3600,answers:{1:'The chart shows a change in usage.',2:'Public space can connect neighbours.'}}
    ]}]});
    const nativeCall=async(op,arg)=>{
      if(op==='load')return load;
      if(op==='finishTest')result=arg.data;
      if(op==='clockCheckpoint')checkpoints.push(JSON.parse(arg.data));
    };
    function update(){
      const part=Math.floor(now/450000);
      if(part<4&&active!==part){active=part;players[part].play()}
      players.forEach((a,i)=>{a.currentTime=Math.max(0,Math.min(450,now/1000-i*450))});
    }
    const document={querySelector(s){
      if(s==='[data-rv-skill="writing"]')return now>=9120000?{}:null;
      if(s==='#submit,#pause,#replay')return null;
      if(s==='#exam')return {dataset:{skill:now<1920000?'listening':now<5520000?'reading':'writing'}};
      if(s==='#soundstatus')return {textContent:now>=1800000?'Check your answers':'Audio'};
      if(s==='#time-alert'){
        const t=now-(now<5520000?1920000:5520000);
        return {textContent:t>=3000000&&t<3003000?'10 minutes remaining':
          t>=3300000&&t<3303000?'5 minutes remaining':''};
      }
      return {click(){if(s==='#play-once')update()},focus(){},dispatchEvent(){}};
    }};
    await source.runInNewContext({window:{nativeCall},HTMLMediaElement:Player,document,oirpSilentFixture:silentFixture,
      Date:{now:()=>now},Event:class{},setTimeout(fn,ms){now+=ms;update();fn()}});
    assert.ok(checkpoints.length>=152);
    assert.ok(checkpoints.every((p,i)=>!i||p.duration>=checkpoints[i-1].duration));
    const reading=checkpoints.find(p=>p.timeline.at(-1)[0]==='reading');
    assert.equal(reading.played.length,4);
    assert.equal(reading.playEvents.length,4);
    assert.deepEqual(reading.played[3],jump?[[0,388],[389.9,450]]:[[0,450]]);
    assert.ok(!JSON.stringify(checkpoints).includes('Kelton'),'no answers in progress evidence');
    assert.ok(players.every(p=>p.muted===!silentFixture),'only generated digital silence runs without muting');
    assert.equal(checkpoints.at(-1).warnings.length,4);
    return result;
  }
  const good=await exercise([]),bad=await exercise(['simulated interruption']);
  const synthetic=await exercise([],false,true);
  assert.match(synthetic,/^PASS .*digital silence/);
  assert.match(good,/^PASS /);
  assert.match(bad,/^FAIL interrupted\n/);
  const skipped=await exercise([],true);
  assert.match(skipped,/^FAIL played ranges\n/);
  assert.deepEqual(JSON.parse(skipped.split('\n')[1]).played[3],[[0,388],[389.9,450]]);
  const trace=JSON.parse(bad.split('\n')[1]);
  assert.equal(trace.interruptions,1);
  assert.equal(trace.warnings.length,4);
  assert.equal(trace.timeline.length,8);
});
