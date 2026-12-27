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
    let s=session,notes,oldTime=Infinity,clip='',index=-1,closed=false,broken=false,lastSave=0;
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
    const store=()=>{s.lastSeen=now();save(s)};
    const active=()=>!awaitPlay&&!closed&&s.status==='active'&&s.pausedAt===null&&now()<s.deadline;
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
        const label=`<button data-part="${i}" class="tablabel" aria-current="${selected}">Part ${i+1}${selected||writing()?'':`<span>${ns.filter(n=>done.has(n)).length} of ${ns.length}</span>`}${!selected&&ns.some(n=>s.flags.includes(n))?icon('flag',13):''}</button>`;
        return `<div class="parttab ${selected?'expanded':''}">${label}${selected&&!writing()?`<div class="navcells">${ns.map(n=>`<button data-nav="${n}" class="number ${s.focus===n?'here':''} ${s.flags.includes(n)?'flagged':''} ${done.has(n)?'answered':''}" aria-current="${s.focus===n}" aria-label="${writing()?'Task':'Question'} ${n}${done.has(n)?', answered':''}${s.flags.includes(n)?', flagged':''}">${n}</button>`).join('')}</div>`:''}</div>`;
      }).join('');
      const container=$('#sections');
      if(container.innerHTML!==html)container.innerHTML=html;
      $('#prev').disabled=s.focus===1;
      $('#next').disabled=s.focus===(writing()?2:40);
      updateFlag();
      const cells=$('.navcells'),here=cells&&$('.here',cells);
      if(here&&cells.scrollWidth>cells.clientWidth)cells.scrollLeft=here.offsetLeft-cells.clientWidth/2;
    }
    function selected(n){if(n!==s.focus){s.focus=n;nav();store()}}
    function change(n,value){
      if(!active()){tick();return}
      s.answers[n]=value;nav();store();
    }
    function go(n,focus=true){
      if(!active())return;
      const target=position(n);
      if(target<0||target>=sequence().length)return;
      if(s.part!==target){
        s.scroll[s.part]=[$('#left')?.scrollTop||0,$('#right').scrollTop];
        s.part=target;s.focus=n;part();
      }else{ s.focus=n;nav() }
      if(writing()){
        if(focus)$('#essay').focus();
      }else if(focus)Questions.focus($('#right'),n);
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
      bar.onpointerdown=e=>{e.preventDefault();bar.setPointerCapture(e.pointerId)};
      bar.onpointermove=e=>{if(bar.hasPointerCapture(e.pointerId)){
        const box=container.getBoundingClientRect(); resize((e.clientX-box.left)*100/box.width);
      }};
      bar.onlostpointercapture=store;
      bar.ondblclick=()=>{resize(50);store()};
      bar.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();resize(s.split+(e.key==='ArrowLeft'?-3:3));store()}};
    }
    function part(){
      notes?.destroy();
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
          $('#count').textContent='Words: '+Core.words(input.value);
          const top=input.scrollTop;
          input.style.height='auto';
          input.style.height=Math.max(193,input.scrollHeight+2)+'px';
          input.scrollTop=top;
        };
        count();input.oninput=()=>{change(t,input.value);count()};
      }else{
        area.innerHTML=`${listening()?'':`<article id="left" class="pane passage">${title}${passage}</article>${div}`}<div id="right" class="pane answers"></div>`;
        Questions.render($('#right'),p,s.answers,change,selected);
        Questions.mark($('#right'),s.focus);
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
        <h1>${sub?(contrast?'Contrast':'Text size'):'Options'}</h1>
        <button data-close title="Back to test" aria-label="Close">${icon('close',30)}</button></div>
        <div class="optlist ${sub?'submenu':''}">${sub?choices.map(([key,label])=>`<button data-choice="${key}" aria-pressed="${current===key}">${icon('tick',26)}${label}</button>`).join(''):
          row('submission','Go to submission page',icon('send',26))+row('contrast','Contrast',icon('contrast',26))+row('fontsize','Text size','<b aria-hidden="true">Aa</b>')+
          '<button id="leave">Abandon attempt</button>'}</div>`,'exam-options');
      dialog.dataset.contrast=prefs.contrast;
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
      dialog.close();
      if(await ask('Abandon this attempt?','Your answers for this attempt will be discarded. You cannot return to it.','Abandon','Keep working')&&!closed){
        stop();abandon();
      }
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
      tracks.forEach(a=>{a.onerror=null;a.pause()});index=-1;
    }
    function failure(){
      if(broken||!listening()||closed)return;
      broken=true;s.brokenPart=Session.locate(s,now()).index;stopAudio();
      s.interruptions.push('Audio interrupted. Recording timeline continued.');
      toast('Audio interrupted. The clock continues. This attempt will be marked as interrupted.',8500);
      store();
    }
    function sound(at){
      if(!listening()||s.pausedAt!==null||closed)return;
      const cursor=Session.locate(s,at),i=cursor.index;
      const audio=tracks[i];
      const status=$('#soundstatus');
      if(i===4){
        if(index!==4){stopAudio();index=4;status.textContent='Check your answers';toast('You have two minutes to check your answers.')}
        return;
      }
      if(s.brokenPart===i){broken=true;status.textContent='Audio interrupted';return}
      if(!audio){failure();status.textContent='Audio unavailable';return}
      if(index!==i){
        const before=index;
        stopAudio();index=i;broken=false;
        if(before>=0&&before<4&&i!==before)go(numbers(i)[0],false);
        status.textContent='Audio · Part '+(i+1);
        audio.onerror=failure;
        audio.volume=prefs.volume??0.8;
        try{
          audio.currentTime=Math.max(0,cursor.offset);
          audio.play().catch(()=>{if(index===i&&s.pausedAt===null&&!closed)failure()});
        }catch{failure()}
      }else if(!broken&&!audio.seeking&&!audio.ended&&cursor.offset-audio.currentTime>1.75){
        // Recovery seeks forward only, preserving the single-play restriction.
        audio.currentTime=cursor.offset;
        if(audio.paused)audio.play().catch(failure);
        if(!s.interruptions.includes('Audio resynchronised after interruption.')){
          s.interruptions.push('Audio resynchronised after interruption.');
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
      oldTime=Infinity;clip='';
      root.innerHTML=`<section id="exam" data-skill="${s.section}" lang="en" aria-label="${names[s.section]} test">
        <header class="examhead">
          <div class="taker"><b>OIRP</b><div><strong>Test taker ID: 0001</strong>
          <div class="timer"><time id="time"></time> remaining</div></div></div>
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
      closed=true;events.abort();clearInterval(timer);notes?.destroy();stopAudio();
      if(dialog.open)dialog.close();
      nativeCall('setStrict',{value:false}).catch(()=>{});
    }
    function transition(next){
      if(closed||next===s)return;
      if(dialog.open)dialog.close();
      stopAudio();notes?.destroy();notes=null;s=next;
      if(s.status==='complete'){stop();finish(s);return}
      build();store();toast('Your previous answers have been submitted. '+names[s.section]+' has started.',1800);tick();
    }
    function tick(){
      if(awaitPlay||closed||s.pausedAt!==null)return;
      const at=now(),next=Session.catchUp(s,at);
      if(next!==s){transition(next);return}
      const left=Math.ceil(Session.remaining(s,at));
      const time=$('#time');
      if(left!==oldTime){
        time.textContent=clock(left);
        time.parentElement.classList.toggle('urgent',left<=300);
        if(!listening()&&((oldTime>600&&left<=600)||(oldTime>300&&left<=300))){
          time.parentElement.classList.remove('blink');void time.offsetWidth;
          time.parentElement.classList.add('blink');
        }
        oldTime=left;
      }
      if(!broken)sound(at);
      else if(listening()){
        $('#soundstatus').textContent='Audio interrupted';
        if(Session.locate(s,at).index!==s.brokenPart&&s.brokenPart!=null){broken=false;sound(at)}
      }
      if(at-lastSave>5000){lastSave=at;store()}
    }
    function guard(e){
      if(!active()&&!dialog.open){e.preventDefault();return}
      if(!strict)return;
      if(e.type==='keydown'&&(e.metaKey||e.ctrlKey)&&['f','g','p','s','r','l','+','-'].includes(e.key.toLowerCase()))e.preventDefault();
      if(e.type==='copy'||e.type==='cut'){
        const t=e.target;
        clip=typeof t.selectionStart==='number'?t.value.substring(t.selectionStart,t.selectionEnd):window.getSelection()?.toString()||'';
      }
      if(e.type==='paste'&&(!clip||e.clipboardData?.getData('text/plain')!==clip)){
        e.preventDefault();toast('Only text copied within this section can be pasted.');
      }
      if(e.type==='drop'&&!(e.dataTransfer?.types||[]).includes('application/x-oirp-answer'))e.preventDefault();
      if(e.type==='beforeinput'&&['insertReplacementText','insertFromDrop'].includes(e.inputType))e.preventDefault();
    }
    if(strict&&s.pausedAt!==null)s.pausedAt=null;
    const timer=setInterval(tick,200);
    listen(document,'visibilitychange',tick);
    listen(window,'focus',tick);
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
