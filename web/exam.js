// OIRP desktop assessment surface. All author-controlled strings go through text nodes or UI.h.
(() => {
  'use strict';
  const {$,$$,h,icon,toast,clock,dialog,modal,ask}=UI;
  const names={listening:'Listening',reading:'Reading',writing:'Writing'};
  function loadTracks(paper){
    if(window.oirpWeb && paper.listening[0]?.audio?.startsWith('audio/'))return window.browserTracks();
    return Promise.all(paper.listening.map(({audio},i)=>new Promise((resolve,reject)=>{
      const player=new Audio();
      const fail=()=>{clearTimeout(timeout);reject(Error('Audio for Part '+(i+1)+' could not be decoded. Check the local recording.'))};
      const timeout=setTimeout(fail,18000);
      player.preload='auto';
      player.onerror=fail;
      player.onloadedmetadata=()=>{
        if(!Number.isFinite(player.duration)||player.duration<=0)return fail();
        clearTimeout(timeout);player.onloadedmetadata=null;player.onerror=null;
        resolve(player);
      };
      player.src=audio;player.load();
    })));
  }
  function illustration(task){
    if(task.chart && task.figure)return illustration({chart:task.chart})+illustration({figure:task.figure});
    if(task.chart){
      const columns=globalThis.WritingChart?.(task.chart);
      if(columns)return columns;
      const c=task.chart, values=c.series.flatMap(s=>s.values);
      const max=Math.max(1,...values),min=Math.min(0,...values),domain=max-min;
      const colours=['#366696','#dd9144','#46976d','#b7748c','#8b8b46','#585281'];
      return `<figure class="graph"><figcaption>${h(c.title)}</figcaption>
        <div class="g-key">${c.series.map((s,i)=>`<span><i style="background:${colours[i%6]}"></i>${h(s.name)}</span>`).join('')}</div>
        ${c.labels.map((label,j)=>`<div class="g-row"><span>${h(label)}</span><div class="bars">${c.series.map((s,i)=>{
          const x=s.values[j];
          return `<div class="bar" style="margin-left:${(Math.min(0,x)-min)*92/domain}%;width:${Math.abs(x)*92/domain}%;background:${colours[i%6]}"><span aria-label="${h(s.name)}">${x}</span></div>`
        }).join('')}</div></div>`).join('')}
        <small>${h(c.unit)}</small></figure>`;
    }
    if(!task.figure)return '';
    return task.figure.startsWith('data:image/png;base64,')?`<img class="figure" alt="Task diagram" src="${h(task.figure)}">`:`<pre>${h(task.figure)}</pre>`;
  }

  function start({root,awaitPlay=false,session,paper,tracks=[],prefs,save,finish,abandon,tr}){
    let s=session,notes,oldTime,clip='',index=-1,closed=false,broken=false,lastSave=0;
    let playback=0,motion=null,warning=0,boundaryPending=false;
    const strict=s.mode==='strict', events=new AbortController();
    const listen=(target,name,fn,capture=false)=>target.addEventListener(name,fn,{signal:events.signal,capture});
    const writing=()=>s.section==='writing', listening=()=>s.section==='listening';
    const sequence=()=>paper[s.section];
    const numbers=i=>writing()?[i+1]:sequence()[i].groups.flatMap(g=>g.items.map(q=>q.n));
    const answered=()=>writing()?new Set([1,2].filter(n=>s.answers[n]?.trim())):Core.answeredSet(sequence(),s.answers);
    const opts=()=>`<span class="device" title="Local session" role="img" aria-label="Local session">${icon('local',22)}</span><button aria-label="Help" title="Help" id="help">${icon('bell',24)}</button><button aria-label="Options" title="Options" id="options">${icon('menu',26)}</button><button aria-label="Notes" title="Notes" id="notes">${icon('writing',24)}</button>`;
    // Use elapsed and wall time so a sleeping computer or a clock adjustment
    // cannot return time within a strict attempt. Only a practice pause extends the deadline.
    const base=Math.max(Date.now(),s.lastSeen||0),monotonic=performance.now();
    let latest=base;
    function now(){
      if(!strict)return Date.now();
      latest=Math.max(latest,Date.now(),base+performance.now()-monotonic);
      return latest;
    }
    const store=()=>{s.lastSeen=now();boundaryPending=false;save(s)};
    const active=()=>!awaitPlay&&!closed&&s.status==='active'&&s.pausedAt===null&&now()<s.deadline;
    // Only a direct jump moves the answer pane. Typing, Tab and wheel input
    // take priority over every pending frame. The exam clock never awaits it.
    const reduceMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)');
    function settleJump(complete=false){
      if(!motion)return;
      cancelAnimationFrame(motion.frame);
      if(complete===true&&motion.pane.isConnected)motion.pane.scrollTop=motion.to;
      motion=null;
    }
    function scrollAnswer(pane,to){
      settleJump();
      const field=document.activeElement;
      if(reduceMotion?.matches||document.hidden||!window.requestAnimationFrame){
        pane.scrollTop=to;return;
      }
      // For a remote text field the demo first reveals the focused input, then
      // aligns the question. Never fly through several screens of dense text.
      if(pane.contains(field)&&field.matches('input[type=text],select')&&Math.abs(to-pane.scrollTop)>pane.clientHeight){
        const box=field.getBoundingClientRect(),view=pane.getBoundingClientRect();
        pane.scrollTop+=box.top-view.top-(pane.clientHeight-box.height)/2;
      }
      const from=pane.scrollTop;
      if(Math.abs(from-to)<2||Math.abs(from-to)>pane.clientHeight*1.5){
        pane.scrollTop=to;return;
      }
      const start=performance.now(),move={pane,to,frame:0};
      motion=move;
      function step(stamp){
        if(move!==motion)return;
        if(!pane.isConnected||!active()||dialog.open){settleJump();return}
        const t=Math.min(1,Math.max(0,(stamp-start)/500));
        const eased=t<.5?4*t*t*t:1-4*(1-t)**3;
        pane.scrollTop=from+(to-from)*eased;
        if(t<1)move.frame=requestAnimationFrame(step);
        else motion=null;
      }
      move.frame=requestAnimationFrame(step);
    }
    for(const event of ['pointerdown','touchstart','wheel','keydown','focusin','input','dragstart']){
      listen(document,event,()=>settleJump(),true);
    }
    listen(window,'resize',()=>settleJump(true));
    if(reduceMotion?.addEventListener)listen(reduceMotion,'change',()=>settleJump(true));
    function updateFlag(){
      const el=$('#flag');el.classList.toggle('on',s.flags.includes(s.focus));
      el.setAttribute('aria-pressed',String(s.flags.includes(s.focus)));
      el.title='Flag for review · '+s.focus;
    }
    function position(n){
      if(writing())return n-1;
      return sequence().findIndex((p,i)=>numbers(i).includes(n));
    }
    function nav(){
      const done=answered();
      const html=sequence().map((p,i)=>{
        const ns=numbers(i),selected=s.part===i;
        const written=writing()&&done.has(i+1),flagged=ns.some(n=>s.flags.includes(n));
        const progress=selected||written?'':`<span>${ns.filter(n=>done.has(n)).length} of ${ns.length}</span>`;
        const status=writing()?` aria-label="Part ${i+1}, ${written?'answered':'unanswered'}${flagged?', flagged':''}"`:'';
        const label=`<button data-part="${i}" class="tablabel${written?' written':''}" aria-current="${selected}"${status}>${written?icon('tick',16):''}Part ${i+1}${progress}${!selected&&flagged?icon('flag',13):''}</button>`;
        return `<div class="parttab ${selected?'expanded':''}">${label}${selected&&!writing()?`<div class="navcells">${ns.map(n=>`<button data-nav="${n}" class="number ${s.focus===n?'here':''} ${s.flags.includes(n)?'flagged':''} ${done.has(n)?'answered':''}" aria-current="${s.focus===n}" aria-label="${writing()?'Task':'Question'} ${n}${done.has(n)?', answered':''}${s.flags.includes(n)?', flagged':''}">${n}</button>`).join('')}</div>`:''}</div>`;
      }).join('');
      const container=$('#sections');
      if(container.innerHTML!==html){
        const focused=container.contains(document.activeElement)?document.activeElement.dataset:null;
        container.innerHTML=html;
        // Preserve the keyboard's place even if the active part was rebuilt.
        if(focused){
          const selector=focused.nav!=null?'[data-nav="'+focused.nav+'"]':'[data-part="'+focused.part+'"]';
          ($(selector,container)||$('.expanded .tablabel',container))?.focus({preventScroll:true});
        }
      }
      $('#prev').disabled=s.focus===1;
      $('#next').disabled=s.focus===(writing()?2:40);
      updateFlag();
      const cells=$('.navcells'),here=cells&&$('.here',cells);
      if(here&&cells.scrollWidth>cells.clientWidth)cells.scrollLeft=here.offsetLeft-cells.clientWidth/2;
    }
    function selected(n){if(active()&&n!==s.focus){s.focus=n;nav();store()}}
    function changeBatch(pane,entries){
      // A drop swap is one action. Never publish a half-applied swap or let
      // events from an expired pane write to the next section.
      if(closed||pane!==$('#right'))return false;
      if(!active()){tick();return false}
      for(const [n,value] of entries)s.answers[n]=value;
      nav();store();return true;
    }
    function rememberScroll(){
      s.scroll[s.part]=[$('#left')?.scrollTop||0,$('#right').scrollTop];
    }
    // Let the existing checkpoints persist the open part too. Scrolling
    // never issues its own save or moves focus back to the active question.
    listen(root,'scroll',e=>{
      if(e.target.id==='left'||e.target.id==='right')rememberScroll();
    },true);
    function go(n,focus=true){
      if(!active()){tick();return}
      settleJump();
      const target=position(n);
      if(target<0||target>=sequence().length)return;
      if(s.part!==target){
        rememberScroll();
        s.part=target;s.focus=n;part();
      }else{ s.focus=n;nav() }
      if(writing()){
        if(focus)$('#essay').focus();
      }else if(focus)Questions.focus($('#right'),n,scrollAnswer);
      else Questions.mark($('#right'),n);
      store();
    }
    function split(){
      const bar=$('#divider'),container=$('#area');
      const resize=width=>{
        s.split=Math.min(72,Math.max(28,width));
        container.style.setProperty('--split',s.split+'%');bar.setAttribute('aria-valuenow',Math.round(s.split));
      };
      resize(s.split||50);
      bar.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0)return;
        e.preventDefault();bar.focus({preventScroll:true});bar.setPointerCapture(e.pointerId);
      };
      bar.onpointermove=e=>{if(bar.hasPointerCapture(e.pointerId)){
        const box=container.getBoundingClientRect(); resize((e.clientX-box.left)*100/box.width);
      }};
      bar.onlostpointercapture=()=>{if(!closed&&bar.isConnected)store()};
      bar.ondblclick=()=>{resize(50);store()};
      bar.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();resize(s.split+(e.key==='ArrowLeft'?-3:3));store()}};
    }
    function part(){
      settleJump();notes?.destroy();
      const area=$('#area'),p=sequence()[s.part],ns=numbers(s.part);
      $('#section-name').textContent='Part '+(s.part+1);
      $('#instruction').textContent=writing()?`You should spend about ${s.part?40:20} minutes on this task. Write at least ${p.min} words.`:
        `${listening()?'Listen and answer':'Read the text and answer'} questions ${ns[0]}–${ns.at(-1)}.`;
      const div=`<div id="divider" role="separator" tabindex="0" aria-orientation="vertical" aria-label="Resize panes" aria-valuemin="28" aria-valuemax="72"><span>${icon('divider',22)}</span></div>`;
      const title=`<h2 data-annotate>${h(p.title)}</h2>`;
      const passage=(p.paragraphs||[]).map(a=>`<p>${a.label?`<b>${h(a.label)}&nbsp;&nbsp;</b>`:''}<span data-annotate>${h(a.text)}</span></p>`).join('');
      area.classList.toggle('solo',listening());
      if(writing()){
        const t=s.part+1;
        area.innerHTML=`<article id="left" class="pane writing-task">${p.prompt.split(/\n\n+/).filter(v=>!/^You should spend about (?:20|40) minutes on this task\.$|^Write at least (?:150|250) words\.$/i.test(v.trim())).map(v=>`<p data-annotate>${h(v)}</p>`).join('')}${illustration(p)}</article>${div}
          <div id="right" class="pane essaybox"><textarea id="essay" aria-label="Task ${t} answer" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" maxlength="60000"></textarea><div id="count"></div></div>`;
        const input=$('#essay');input.value=s.answers[t]||'';
        const count=()=>{
          $('#count').textContent='Words: '+Core.writingCount(input.value);
          const top=input.scrollTop;
          input.style.height='auto';
          input.style.height=Math.max(193,input.scrollHeight+2)+'px';
          input.scrollTop=top;
        };
        const pane=$('#right');
        count();input.oninput=()=>{if(changeBatch(pane,[[t,input.value]]))count()};
      }else{
        area.innerHTML=`${listening()?'':`<article id="left" class="pane passage">${title}${passage}</article>${div}`}<div id="right" class="pane answers"></div>`;
        const pane=$('#right');
        const batch=entries=>changeBatch(pane,entries);
        Questions.render(pane,p,s.answers,(n,value)=>batch([[n,value]]),
          n=>{if(pane===$('#right'))selected(n)},batch);
        Questions.mark(pane,s.focus);
      }
      if(!listening())split();
      const side=$('#side');side.hidden=true;
      notes=Annotations.mount({area,side,marks:(s.marks[s.part]??={}),save:store,tr});
      if(s.scroll[s.part]){
        if($('#left'))$('#left').scrollTop=s.scroll[s.part][0];
        $('#right').scrollTop=s.scroll[s.part][1];
      }
      nav();
    }
    function review(){
      const done=answered();
      modal(`<h2>Review your answers</h2><p>${done.size} of ${writing()?2:40} answered &nbsp; · &nbsp; ${s.flags.length} flagged</p>
        ${sequence().map((p,i)=>`<h3>Part ${i+1}</h3><div class="review-cells">${numbers(i).map(n=>`<button class="number ${s.flags.includes(n)?'flagged':''} ${done.has(n)?'answered':''}" data-jump="${n}">${n}</button>`).join('')}</div>`).join('')}
        <p class="muted">Underlined numbers have an answer. Circles mark questions for review.</p>
        <div class="actions"><button class="primary" data-close>Back to test</button></div>`,'wide');
      $$('[data-jump]',dialog).forEach(b=>b.onclick=()=>{dialog.close();go(+b.dataset.jump)});
    }
    function style(){
      $('#exam').dataset.contrast=prefs.contrast||'normal';
      $('#exam').style.setProperty('--size',[16,19,22][prefs.font||0]+'px');
    }
    function options(sub=''){
      if(typeof sub!=='string')sub='';
      const contrast=sub==='contrast';
      const choices=contrast?[['normal','Black on white'],['inverse','White on black'],['yellow','Yellow on black']]:
        [[0,'Regular'],[1,'Large'],[2,'Extra large']];
      const current=contrast?prefs.contrast:prefs.font;
      const row=(id,label,symbol)=>`<button id="${id}">${symbol}${label}${icon('chevron',21)}</button>`;
      modal(`<div class="optbar">${sub?`<button id="optBack">${icon('left',23)} Options</button>`:''}
        <h1 tabindex="-1">${sub?(contrast?'Contrast':'Text size'):'Options'}</h1>
        <button data-close title="Back to test" aria-label="Close">${icon('close',30)}</button></div>
        <div class="optlist ${sub?'submenu':''}">${sub?choices.map(([key,label])=>`<button data-choice="${key}" aria-pressed="${current===key}">${icon('tick',26)}${label}</button>`).join(''):
          row('submission','Go to submission page',icon('send',26))+row('contrast','Contrast',icon('contrast',26))+row('fontsize','Text size','<b aria-hidden="true">Aa</b>')+
          '<button id="leave">Abandon attempt</button>'}</div>`,'exam-options');
      dialog.dataset.contrast=prefs.contrast;
      $('.optbar h1',dialog).focus({preventScroll:true});
      if(sub){
        $('#optBack').onclick=()=>options();
        $$('[data-choice]',dialog).forEach(b=>b.onclick=()=>{
          if(contrast)prefs.contrast=b.dataset.choice;else prefs.font=+b.dataset.choice;
          style();store();options(sub);$('[aria-pressed="true"]',dialog).focus();
        });
      }else{
        $('#submission').onclick=review;
        $('#contrast').onclick=()=>options('contrast');$('#fontsize').onclick=()=>options('font');
        $('#leave').onclick=discard;
      }
    }
    async function discard(){
      const before=s.index;
      dialog.close();
      const yes=await ask('Abandon this attempt?','Your answers for this attempt will be discarded. You cannot return to it.','Abandon','Keep working');
      if(closed||before!==s.index)return;
      if(s.pausedAt===null&&!active()){tick();return}
      if(yes){stop();abandon()}
    }
    function help(){
      modal(`<h2>Test help</h2><p>${writing()?'Use either task tab to switch between essays. The two tasks share one hour. Task 2 has twice the weight of Task 1.':'Choose a number at the bottom to move to a question. Tab moves between fields. Use Shift + Tab to move back. Drag a label or choose it from its drop-down list.'}</p>
        <p>Select text to highlight, underline or add a note. Use the flag for a question you want to check. The tick opens an overview.</p>
        <p>${strict?'The timer keeps running. Answers are submitted automatically at zero. You can copy and paste within this section.':'You can pause, resume or finish this practice section early.'}</p>
        ${listening()?'<p>Audio includes time to read the questions. You have two minutes to check your answers after the final recording.</p>':''}
        <div class="actions"><button class="primary" data-close>Back to test</button></div>`);
    }
    function pause(){
      if(strict||closed)return;
      s=Session.pause(s,now());
      if(s.pausedAt===null)return;
      stopAudio();store();
      modal(`<h2>Practice paused</h2><p>Time remaining &nbsp; ${clock(Session.remaining(s))}</p><div class="actions"><button class="light" id="exitPaused">Abandon</button><button class="primary" id="resume">Resume</button></div>`);
      dialog.oncancel=e=>e.preventDefault();
      $('#resume').onclick=()=>{s=Session.resume(s,now());dialog.close();store();tick()};
      $('#exitPaused').onclick=async()=>{await discard();if(!closed)pause()};
    }
    function stopAudio(){
      playback++;
      tracks.forEach(a=>{a.onerror=null;a.pause()});index=-1;
    }
    function failure(i,token){
      if(token!==playback||broken||closed||!listening()||!active()||Session.locate(s,now()).index!==i)return;
      broken=true;s.brokenPart=i;stopAudio();
      s.interruptions.push('Audio interrupted. Recording timeline continued.');
      toast('Audio interrupted. The clock continues. This attempt will be marked as interrupted.',8500);
      store();
    }
    const audioTolerance=1.75;
    function checkAudioBoundary({index:next,offset},at){
      // Inspect the outgoing player before stopAudio or catchUp discards it.
      // A resume starts without an outgoing player. A failed one was logged already.
      if(!strict||broken||index<0||index>=next)return;
      const prior=tracks[index],checking=next===s.lengths.length;
      // A single stall can cut the tail of one part and the start of another.
      // Time spent checking answers is silent and never counts as missed audio.
      const tail=prior.ended?0:Math.max(0,s.lengths[index]-prior.currentTime);
      const gap=(Number.isFinite(tail)?tail:0)+(checking?0:offset);
      if(next===index+1&&gap<=audioTolerance)return;
      const target=checking?'the answer check':'Part '+(next+1);
      s.interruptions.push('Audio gap between Part '+(index+1)+' and '+target+'.');
      // A part change or section submission normally saves this same tick.
      // Also checkpoint when the user is browsing another part or checking answers.
      lastSave=at;boundaryPending=true;
    }
    function sound(at,cursor){
      if(!listening()||s.pausedAt!==null||closed)return;
      const i=cursor.index;
      const audio=tracks[i];
      const status=$('#soundstatus');
      if(i===4){
        if(index!==4){stopAudio();index=4;status.textContent='Check your answers';toast('You have two minutes to check your answers.')}
        return;
      }
      if(s.brokenPart===i){broken=true;status.textContent='Audio interrupted';return}
      if(!audio){failure(i,playback);status.textContent='Audio unavailable';return}
      if(index!==i){
        const before=index;
        stopAudio();index=i;broken=false;
        if(before>=0&&before<4&&s.part===before&&i!==before)go(numbers(i)[0],false);
        status.textContent='Audio · Part '+(i+1);
        // Pausing can reject a pending play() after a new track has started.
        const token=playback,failed=()=>failure(i,token);
        audio.onerror=failed;
        audio.volume=prefs.volume??0.8;
        try{
          audio.currentTime=Math.max(0,cursor.offset);
          audio.play().catch(failed);
        }catch{failed()}
      }else if(!broken&&!audio.seeking&&!audio.ended&&cursor.offset-audio.currentTime>audioTolerance){
        // Recovery seeks forward only, preserving the single-play restriction.
        const token=playback;
        try{
          audio.currentTime=cursor.offset;
          if(audio.paused)audio.play().catch(()=>failure(i,token));
        }catch{failure(i,token);return}
        if(!s.interruptions.includes('Audio resynchronised after interruption.')){
          s.interruptions.push('Audio resynchronised after interruption.');
          // Preserve the interruption even if the app closes before the next checkpoint.
          lastSave=at;store();
          toast('Audio resumed at the current test time.');
        }
      }
    }
    function replay(){
      if(strict||!active())return;
      const elapsed=s.lengths.slice(0,s.part).reduce((a,b)=>a+b,0);
      s.sectionStartedAt=now()-elapsed*1000;s.deadline=s.sectionStartedAt+s.duration*1000;
      delete s.brokenPart;broken=false;stopAudio();store();tick();
    }
    function build(){
      oldTime=undefined;warning=0;clip='';
      root.innerHTML=`<section id="exam" data-skill="${s.section}" lang="en" aria-label="${names[s.section]} test">
        <header class="examhead">
          <div class="taker"><b>OIRP</b><div><strong>Test taker ID: 0001</strong>
          <div class="timer"><time id="time"></time> remaining<span id="time-alert" role="status"></span></div></div></div>
          <div class="topcontrols">${listening()?`<label class="volume">${icon('volume',19)}<input id="volume" aria-label="Volume" type="range" min="0" max="100" value="${Math.round(100*(prefs.volume??0.8))}"></label>`:''}${opts()}</div>
        </header>
        ${strict?'':`<div class="practicebar"><strong>Practice</strong><button id="pause">${icon('pause',16)} Pause</button>${listening()?`<button id="replay">${icon('replay',16)} Replay part</button>`:''}<button id="submit">Finish section ${icon('tick',17)}</button></div>`}
        <div class="instruction"><div><b id="section-name"></b><span id="instruction"></span></div><div id="soundstatus"></div>
        <button id="flag" aria-label="Flag for review">${icon('flag',20)}<span>Review</span></button></div>
        <div class="workarea"><div id="area"></div><aside id="side" hidden></aside></div>
        <div class="arrows"><button id="prev" aria-label="Previous">${icon('left',31)}</button><button id="next" aria-label="Next">${icon('right',31)}</button></div>
        <footer class="examfoot"><nav id="sections" aria-label="Question navigation"></nav><button id="check" title="Review your answers" aria-label="Review your answers">${icon('tick',30)}</button></footer>
      </section>`;
      style();part();
      $('#notes').onclick=()=>notes.toggle();
      $('#check').onclick=review;$('#options').onclick=options;$('#help').onclick=help;
      $('#flag').onclick=()=>{if(!active())return;
        s.flags=s.flags.includes(s.focus)?s.flags.filter(x=>x!==s.focus):[...s.flags,s.focus];
        nav();store();
      };
      $('#prev').onclick=()=>go(s.focus-1);
      $('#next').onclick=()=>go(s.focus+1);
      $('#sections').onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        if(b.dataset.part!=null)go(numbers(+b.dataset.part)[0],false);else go(+b.dataset.nav);
      };
      if(listening())$('#volume').oninput=e=>{
        prefs.volume=+e.target.value/100;tracks.forEach(t=>t.volume=prefs.volume);store();
      };
      if(!strict){
        $('#pause').onclick=pause;
        if(listening())$('#replay').onclick=replay;
        $('#submit').onclick=async()=>{
          const before=s.index;
          if(await ask('Finish this section?',`${answered().size} of ${writing()?2:40} answered. This section will be locked.`,'Finish')&&before===s.index&&!closed)transition(Session.advance(s,now()));
        };
      }
    }
    function stop(){
      closed=true;settleJump();events.abort();clearInterval(timer);notes?.destroy();stopAudio();
      if(dialog.open)dialog.close();
      nativeCall('setStrict',{value:false}).catch(()=>{});
    }
    function transition(next){
      if(closed||next===s)return;
      if(dialog.open)dialog.close();
      settleJump();stopAudio();notes?.destroy();notes=null;s=next;
      if(s.status==='complete'){stop();finish(s);return}
      build();store();toast('Your previous answers have been submitted. '+names[s.section]+' has started.',1800);tick();
    }
    function tick(){
      if(awaitPlay||closed||s.pausedAt!==null)return;
      const at=now(),cursor=listening()?Session.locate(s,at):null;
      if(cursor)checkAudioBoundary(cursor,at);
      const next=Session.catchUp(s,at);
      if(next!==s){transition(next);return}
      const left=Math.ceil(Session.remaining(s,at));
      const time=$('#time');
      if(left!==oldTime){
        time.textContent=clock(left);
        time.parentElement.classList.toggle('urgent',left<=300);
        // A busy or hidden renderer may skip the exact second. Keep only
        // the unexpired part of a warning, without replaying it later.
        const crossed=!listening()&&[600,300].find(n=>oldTime>n&&left<=n&&left>n-3);
        if(crossed){
          warning=crossed;
          $('#time-alert').textContent=crossed/60+' minutes remaining';
          time.parentElement.classList.add('blink');
        }else if(warning&&left<=warning-3){
          warning=0;
          time.parentElement.classList.remove('blink');
          $('#time-alert').textContent='';
        }
        oldTime=left;
      }
      if(!broken)sound(at,cursor);
      else if(listening()){
        $('#soundstatus').textContent='Audio interrupted';
        if(cursor.index!==s.brokenPart&&s.brokenPart!=null){broken=false;sound(at,cursor)}
      }
      if(boundaryPending||at-lastSave>5000){lastSave=at;store()}
    }
    function guard(e){
      if(!active()&&!dialog.contains(e.target)){
        e.preventDefault();e.stopImmediatePropagation();tick();return;
      }
      if(!strict)return;
      if(e.type==='keydown'&&(e.metaKey||e.ctrlKey)&&['f','g','p','s','r','l','+','-'].includes(e.key.toLowerCase()))e.preventDefault();
      if(e.type==='copy'||e.type==='cut'){
        const t=e.target;
        clip=typeof t.selectionStart==='number'?t.value.substring(t.selectionStart,t.selectionEnd):window.getSelection()?.toString()||'';
      }
      if(e.type==='paste'&&(!clip||e.clipboardData?.getData('text/plain')!==clip)){
        e.preventDefault();toast('Only text copied within this section can be pasted.');
      }
      if(e.type==='drop'&&!(e.dataTransfer?.types||[]).includes('application/x-oirp-answer')){
        e.preventDefault();e.stopImmediatePropagation();
      }
      if(e.type==='beforeinput'&&['insertReplacementText','insertFromDrop'].includes(e.inputType))e.preventDefault();
    }
    if(strict&&s.pausedAt!==null)s.pausedAt=null;
    const timer=setInterval(tick,200);
    listen(document,'visibilitychange',()=>{if(document.hidden)settleJump(true);tick()});
    listen(window,'focus',tick);
    if(strict)listen(window,'oirp-clock',tick);
    listen(window,'blur',()=>{if(strict&&!awaitPlay){s.losses++;store()}});
    for(const name of ['keydown','copy','cut','paste','beforeinput','drop'])listen(document,name,guard,true);
    build();
    if(awaitPlay){
      $('#time').textContent=clock(s.duration);
      modal(`${icon('listening',108)}<p>You are about to start the Listening test. The recording will play once.</p>
        <p>Click Play when you are ready to begin.</p><button id="play-once">${icon('play',22)} Play</button>`,'exam-play');
      dialog.oncancel=e=>e.preventDefault();
      $('#play-once').onclick=()=>{
        const at=now(); s.startedAt=s.sectionStartedAt=at;s.deadline=at+s.duration*1000;
        awaitPlay=false;dialog.close();store();tick();
      };
      return;
    }
    store();
    if(s.pausedAt!==null)pause();else tick();
  }
  globalThis.Exam={loadTracks,start};
})();
