// Runs inside an isolated real browser or WebKit. No production test hooks.
async function measureExamMotion({passive=false}={}) {
  const el = q => document.querySelector(q);
  const ensure = (ok,why) => { if(!ok)throw Error('Motion check: '+why); };
  const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
  const pane=el('#right'), left=el('#left'), baseline=left.scrollTop;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const label=el('.q-choice'), field=el('[data-q="8"] input'), row=el('[data-q="8"]');
  ensure(getComputedStyle(label).transitionDuration===(reduced?'0s':'0.2s'),'choice duration');
  ensure(getComputedStyle(el('#options')).transitionDuration===(reduced?'0s':'0.1s'),'header idle duration');
  // An ordered-back Mac test window can retain the active element without
  // applying :focus. Normal CI runs still require the window to have focus.
  function checkFocus(phase) {
    const state={active:document.activeElement===field,document:document.hasFocus(),
      pseudo:field.matches(':focus'),duration:getComputedStyle(field).transitionDuration,
      visibility:document.visibilityState};
    const detail=' at '+phase+' '+JSON.stringify(state);
    ensure(state.active,'active answer focus'+detail);
    ensure(passive===true||state.document,'foreground focus'+detail);
    ensure(state.pseudo===state.document,'field focus'+detail);
    ensure(state.duration===(reduced?'0s':state.document?'0.1s':'0.2s'),'field duration'+detail);
    return state;
  }
  function position(){
    const view=pane.getBoundingClientRect(), box=field.getBoundingClientRect(), prompt=row.getBoundingClientRect();
    const wrapped=box.top-prompt.top>=box.height;
    const y=(wrapped?prompt:box).top-view.top;
    return {alignment:wrapped?'row':'field',y,offset:box.top-view.top,
      visible:box.top>=view.top-1&&box.bottom<=view.top+pane.clientHeight+1&&
        box.left>=view.left-1&&box.right<=view.left+pane.clientWidth+1};
  }
  const top=el('.examhead').getBoundingClientRect().top;
  const readings=[];
  const t0=performance.now();
  el('[data-nav="8"]').click();
  const focus={immediate:checkFocus('immediate')};
  for(let i=0;i<62;i++){
    const ms=Math.round(performance.now()-t0);
    const pos=position(), y=Math.round(pos.offset);
    if(!readings.length||y!==readings.at(-1)[1])readings.push([ms,y]);
    if(ms>720&&Math.abs(pos.y-2)<=1)break;
    await wait(20);
  }
  const end=position();
  focus.settled=checkFocus('settled');
  ensure(Math.abs(end.y-2)<=1,'answer stops at pane inset '+JSON.stringify(end));
  ensure(end.visible,'answer fully visible '+JSON.stringify(end));
  ensure(!reduced||readings.length===1,'reduced motion has no intermediate frames');
  ensure(el('.examhead').getBoundingClientRect().top===top && left.scrollTop===baseline,'fixed header and passage');
  el('[data-nav="1"]').click();
  await wait(660);
  // Keep the heading when it fits. In a short window the first question
  // must itself start at the same inset and fit completely in the pane.
  const first=el('[data-q="1"]'), firstBox=first.getBoundingClientRect();
  const heading=first.closest('.q-group').getBoundingClientRect(), view=pane.getBoundingClientRect();
  const fits=firstBox.bottom-heading.top<=pane.clientHeight-12-Math.min(64,pane.clientHeight/4);
  const home={fits,scroll:pane.scrollTop,offset:firstBox.top-view.top,bottom:firstBox.bottom-view.top};
  ensure((fits?Math.abs(home.scroll)<=1:Math.abs(home.offset-2)<=1)&&home.offset>=-1&&
    home.bottom<=pane.clientHeight+1,'home position '+JSON.stringify(home));
  el('#options').click();
  ensure(document.activeElement===el('.optbar h1'),'options title');
  el('#dialog [data-close]').click();
  ensure(!el('#dialog').open,'options dismissed');
  return {reduced,passive,focus,alignment:end.alignment,inset:end.y,home,
    viewport:[innerWidth,innerHeight],rightPane:readings,leftDelta:left.scrollTop-baseline};
}
