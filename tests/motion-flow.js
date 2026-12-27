// Runs inside an isolated real browser or WebKit. No production test hooks.
async function measureExamMotion() {
  const el = q => document.querySelector(q);
  const ensure = (ok,why) => { if(!ok)throw Error('Motion check: '+why); };
  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const pane=el('#right'), left=el('#left'), baseline=left.scrollTop;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label=el('.q-choice'), field=el('[data-q="8"] input');
  ensure(getComputedStyle(label).transitionDuration===(reduced?'0s':'0.2s'),'choice duration');
  ensure(getComputedStyle(el('#options')).transitionDuration===(reduced?'0s':'0.1s'),'header idle duration');
  const top=el('.examhead').getBoundingClientRect().top;
  const readings=[];
  const t0=performance.now();
  el('[data-nav="8"]').click();
  ensure(document.activeElement===field,'immediate answer focus');
  ensure(getComputedStyle(field).transitionDuration===(reduced?'0s':'0.1s'),'field duration');
  for(let i=0;i<62;i++){
    const ms=Math.round(performance.now()-t0);
    const y=Math.round(field.getBoundingClientRect().top-pane.getBoundingClientRect().top);
    if(!readings.length||y!==readings.at(-1)[1])readings.push([ms,y]);
    if(ms>720&&Math.abs(y-2)<=1)break;
    await wait(20);
  }
  ensure(Math.abs(readings.at(-1)[1]-2)<=1,'answer stops at pane inset');
  ensure(!reduced||readings.length===1,'reduced motion has no intermediate frames');
  ensure(el('.examhead').getBoundingClientRect().top===top && left.scrollTop===baseline,'fixed header and passage');
  el('[data-nav="1"]').click();
  await wait(660);
  ensure(pane.scrollTop<=1,'home position');
  el('#options').click();
  ensure(document.activeElement===el('.optbar h1'),'options title');
  el('#dialog [data-close]').click();
  ensure(!el('#dialog').open,'options dismissed');
  return {reduced,viewport:[innerWidth,innerHeight],rightPane:readings,leftDelta:left.scrollTop-baseline};
}
