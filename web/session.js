// Adapted from Richienv/ielts-studio web/src/engine.ts (MIT).
// Copyright (c) 2026 Open Lingua. See licenses/ielts-studio-MIT.txt.
(() => {
  'use strict';
  const blank=()=>({answers:{}, flags:[], marks:{}, part:0, focus:1, pausedAt:null, scroll:{}, passageBookmarks:{}});
  function create(skill,mode,lengths=[],at=Date.now()){
    const sequence=skill==='full'?['listening','reading','writing']:[skill];
    const section=sequence[0];
    if(!['strict','practice'].includes(mode)||!['listening','reading','writing'].includes(section)) throw Error('Unknown session');
    if(section==='listening'){
      if(lengths.length!==4 || lengths.some(n=>!Number.isFinite(n)||n<=0||n>3600)) throw Error('Cannot read four listening tracks.');
      const audio=lengths.reduce((x,y)=>x+y,0);
      if(mode==='strict'&&(audio<1679||audio>1921)) throw Error('Strict mode needs 28–32 minutes of audio, including reading time. Use practice for shorter recordings.');
    }
    const duration=section==='listening'?lengths.reduce((x,y)=>x+y,0)+120:3600;
    return {...blank(),bankVersion:1,mode,sequence,index:0,section,startedAt:at,sectionStartedAt:at,
      duration,deadline:at+duration*1000,results:[],status:'active',lengths,losses:0,interruptions:[]};
  }
  function remaining(s,now=Date.now()){
    return Math.min(s.duration, Math.max(0,(s.deadline-(s.pausedAt??now))/1000));
  }
  function locate(s,at=Date.now()){
    let offset=s.duration-remaining(s,at);
    for(const [index,d] of s.lengths.entries()){
      if(offset<d)return {index,offset};
      offset-=d;
    }
    return {index:4,offset};
  }
  function pause(s,at=Date.now()){
    return s.mode==='practice'&&s.status==='active'&&s.pausedAt===null&&at<s.deadline?{...s,pausedAt:at}:s;
  }
  function resume(s,at=Date.now()){
    if(s.mode!=='practice'||s.pausedAt===null)return s;
    const delta=Math.max(0,at-s.pausedAt);
    return {...s,pausedAt:null,deadline:s.deadline+delta,sectionStartedAt:s.sectionStartedAt+delta};
  }
  function advance(s,at=Date.now()){
    if(s.status!=='active'||(s.mode==='strict'&&at<s.deadline))return s;
    const expired=s.pausedAt===null&&at>=s.deadline;
    const finish=expired?s.deadline:(s.pausedAt??at);
    const result={skill:s.section,answers:{...s.answers},flags:[...s.flags],marks:s.marks,
      elapsed:Math.min(s.duration,Math.max(0,(finish-s.sectionStartedAt)/1000)),completedAt:finish,expired};
    const results=[...s.results,result];
    if(s.index===s.sequence.length-1)return {...s,status:'complete',results,pausedAt:null};
    const index=s.index+1, duration=3600;
    return {...s,...blank(),index,section:s.sequence[index],results,sectionStartedAt:finish,deadline:finish+duration*1000,duration};
  }
  function catchUp(s,at=Date.now()){
    let next=s;
    while(next.status==='active'&&next.pausedAt===null&&at>=next.deadline)next=advance(next,at);
    return next;
  }
  globalThis.Session=Object.freeze({create,remaining,locate,pause,resume,advance,catchUp});
})();
