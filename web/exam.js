// OIRP desktop assessment surface. All author-controlled strings go through text nodes or UI.h.
(() => {
  'use strict';
  const {$,$$,h,icon,toast,clock,dialog,modal,ask}=UI;
  const names={listening:'Listening',reading:'Reading',writing:'Writing'};
  function loadTracks(paper,attempt){
    if(window.oirpWeb && paper.listening[0]?.audio?.startsWith('audio/')){
      return window.browserTracks(attempt?(attempt.speechPlan??1):undefined);
    }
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

  // The browser host reloads history-cache restores from durable state.
  // Never revive the old player, including a load still awaiting its voice.
  let departed=false;
  window.addEventListener('pagehide',()=>{departed=true},{once:true});
  function start({root,awaitPlay=false,original=false,session,paper,tracks=[],prefs,save,finish,abandon,clearPause,tr}){
    if(departed)return;
    let s=session,notes,oldTime,clip='',index=-1,closed=false,broken=false,lastSave=0;
    let playback=0,pendingPlay=null,blocked=false,loadingAudio=false,seekStarted=0,lastAutoResume=null;
    let replayAfterLoad=null,replayStartedAt=null;
    let correction=null,coverageFrom=0,lastWord=null;
    let motion=null,warning=0,boundaryPending=false,finishing=-1;
    // Keep edit positions local to this sitting. They are never part of a grade.
    const writingPositions=new Map();
    let writingResize,answerResize,stripResize,answerTables=[],layoutSaveAt=Infinity;
    const strict=s.mode==='strict', newListening=awaitPlay, events=new AbortController();
    const listen=(target,name,fn,capture=false)=>target.addEventListener(name,fn,{signal:events.signal,capture});
    const writing=()=>s.section==='writing', listening=()=>s.section==='listening';
    // The selected question pane and the decoder have independent lifetimes.
    // Capture the previous clock position before the first save overwrites it.
    let timelinePart=-1;
    const sequence=()=>paper[s.section];
    const numbers=i=>writing()?[i+1]:sequence()[i].groups.flatMap(g=>g.items.map(q=>q.n));
    const answered=()=>writing()?new Set([1,2].filter(n=>s.answers[n]?.trim())):Core.answeredSet(sequence(),s.answers);
    const opts=()=>`<span class="device" title="Local session" role="img" aria-label="Local session">${icon('local',22)}</span><button aria-label="Help" title="Help" id="help">${icon('bell',24)}</button><button aria-label="Options" title="Options" id="options">${icon('menu',26)}</button><button aria-label="Notes" title="Notes" id="notes" aria-controls="side" aria-expanded="false">${icon('writing',24)}</button>`;
    // Use elapsed and wall time so a sleeping computer or a clock adjustment
    // cannot return time within a strict attempt. Only a practice pause extends the deadline.
    const base=Math.max(Date.now(),s.lastSeen||0),monotonic=performance.now();
    let latest=base;
    function now(){
      if(!strict)return Date.now();
      latest=Math.max(latest,Date.now(),base+performance.now()-monotonic);
      return latest;
    }
    // A full reload replaces the speech engine. At pagehide there may be
    // no time for an IndexedDB write. Carry one numeric position across
    // same-tab reloads, without writing the paper or an answer on each word.
    const wordKey='oirp:speech-position';
    if(window.oirpWeb&&listening()){
      try{
        const raw=sessionStorage.getItem(wordKey);
        if(raw!==null){
          sessionStorage.removeItem(wordKey);
          const entry=JSON.parse(raw);
          const [start,end,part,plan,cue,word]=Array.isArray(entry)&&entry.length===6?entry:[];
          if(strict&&!awaitPlay&&start===s.sectionStartedAt&&end===s.deadline&&plan===(s.speechPlan??1)&&
            part<s.lengths.length&&part===Session.locate(s,now()).index&&
            [cue,word].every(n=>Number.isSafeInteger(n)&&n>=0)){
            lastWord={part,plan,cue,word};
          }
        }
      }catch{/* The durable cue and running clock still work without tab storage. */}
    }
    // IndexedDB can still hold the previous layout when a tab reloads
    // before a coalesced save. Keep only numeric display coordinates, once,
    // for the matching saved revision and viewport. Never carry exam content.
    const viewKey='oirp:pending-view';
    const viewStamp=()=>[s.viewTicket,s.sectionStartedAt,s.deadline,s.lastSeen,
      strict?1:0,listening()?1:0,s.part,s.focus,innerWidth,innerHeight];
    if(window.oirpWeb){
      try{
        // An opaque per-sitting number distinguishes even identical clocks.
        // The paper ID and answers never go into this tab-local handoff.
        if(!Number.isSafeInteger(s.viewTicket))s.viewTicket=crypto.getRandomValues(new Uint32Array(1))[0];
        const raw=sessionStorage.getItem(viewKey);
        if(raw!==null){
          sessionStorage.removeItem(viewKey);
          const row=raw.length<=1024&&JSON.parse(raw),stamp=viewStamp();
          if(Array.isArray(row)&&row.length>=stamp.length+2&&row.length<=stamp.length+42&&
            !writing()&&stamp.every((v,i)=>Number.isFinite(v)&&row[i]===v)){
            const [left,top,...xs]=row.slice(stamp.length);
            if([left,top,...xs].every(n=>Number.isFinite(n)&&n>=0&&n<=33554432))
              s.scroll[s.part]=xs.length?[left,top,xs]:[left,top];
          }
        }
      }catch{/* The existing persistent snapshot remains usable. */}
    }
    function leavePage(){
      if(window.oirpWeb&&Number.isFinite(layoutSaveAt)&&active()){
        try{
          const [left,top,xs=[]]=s.scroll[s.part];
          sessionStorage.setItem(viewKey,JSON.stringify([...viewStamp(),left,top,...xs]));
        }catch{/* Tab storage may be unavailable. Continue shutting down. */}
      }
      if(window.oirpWeb&&strict&&listening()&&active()){
        const mark=tracks[index]?.wordMark;
        const pos=mark?{...mark,part:index}:lastWord;
        if(pos&&pos.part===Session.locate(s,now()).index){
          try{
            sessionStorage.setItem(wordKey,JSON.stringify([s.sectionStartedAt,s.deadline,pos.part,pos.plan,pos.cue,pos.word]));
          }catch{/* Storage can be disabled. Always stop the current player. */}
        }
      }
      stop();
    }
    const store=options=>{s.lastSeen=now();boundaryPending=false;layoutSaveAt=Infinity;return save(s,options)};
    const active=()=>!awaitPlay&&!closed&&s.status==='active'&&s.pausedAt===null&&now()<s.deadline;
    // Only a direct jump animates the answer pane. Typing, Tab and wheel input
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
    // Native Tab scrolling does not account for the floating arrows.
    // Keep focus and the passage still. Only uncover an obscured Reading field.
    let tabPending=false;
    function revealTabField(field){
      if(s.section!=='reading'||!active()||dialog.open||!field.matches('#right input,#right select'))return;
      const pane=$('#right'),arrows=$('.arrows').getBoundingClientRect();
      if(arrows.top>=pane.getBoundingClientRect().bottom)return; // Docked in the footer.
      const box=field.getBoundingClientRect();
      if(box.right>arrows.left&&box.left<arrows.right&&box.bottom>arrows.top&&box.top<arrows.bottom){
        pane.scrollTop+=Math.ceil(box.bottom-arrows.top+5);
      }
    }
    for(const event of ['pointerdown','touchstart','wheel','keydown','focusin','input','dragstart']){
      listen(document,event,e=>{
        settleJump();
        if(tabPending&&event==='focusin')revealTabField(e.target);
        tabPending=event==='keydown'&&e.key==='Tab'&&!e.ctrlKey&&!e.metaKey&&!e.altKey;
      },true);
    }
    listen(document,'keyup',()=>{tabPending=false},true);
    listen(window,'resize',()=>settleJump(true));
    if(reduceMotion?.addEventListener)listen(reduceMotion,'change',()=>settleJump(true));
    // Reflow can push the focused answer outside its pane. Preserve a
    // deliberate scroll away and never pull the passage back to a question.
    function watchAnswers(pane){
      if(!globalThis.ResizeObserver)return;
      let width=pane.clientWidth,height=pane.clientHeight,away=false,columnAway=false;
      const visibleField=()=>{
        const field=document.activeElement;
        return pane.contains(field)&&field.matches('input,select,button,.q-chip,.q-grip')?field:null;
      };
      pane.addEventListener('focusin',()=>{away=columnAway=false});
      pane.addEventListener('scroll',({target})=>{
        if(width!==pane.clientWidth||height!==pane.clientHeight)return;
        const field=visibleField();
        if(!field)return;
        if(target!==pane&&(!answerTables.includes(target)||!target.contains(field)))return;
        const box=field.getBoundingClientRect(),view=target.getBoundingClientRect();
        if(target===pane)away=box.bottom<=view.top||box.top>=view.bottom;
        else columnAway=box.right<=view.left||box.left>=view.right;
      },true);
      answerResize=new ResizeObserver(()=>{
        if(!pane.isConnected||closed||!active()||dialog.open||$('#review-page'))return;
        const narrower=pane.clientWidth<width;
        if(width===pane.clientWidth&&height===pane.clientHeight)return;
        width=pane.clientWidth;height=pane.clientHeight;
        const field=visibleField();
        if(away||!field||motion)return;
        const top=pane.scrollTop;
        const shifted=narrower&&!columnAway&&Questions.revealColumn(field);
        const box=field.getBoundingClientRect(),view=pane.getBoundingClientRect();
        if(box.top<view.top)pane.scrollTop-=Math.ceil(view.top-box.top+5);
        else if(box.bottom>view.bottom)pane.scrollTop+=Math.ceil(box.bottom-view.bottom+5);
        revealTabField(field);
        if(shifted||top!==pane.scrollTop){
          // A saved desktop offset can land several screens above the answer
          // on restart. Coalesce resize corrections on the existing clock.
          rememberScroll();layoutSaveAt=now()+150;
        }
      });
      answerResize.observe(pane);
    }
    // Follow the keyboard when it is browsing the strip independently of
    // the selected question. Height-only changes leave horizontal scroll alone.
    function watchStrip(cells){
      stripResize?.disconnect();
      if(!cells||!globalThis.ResizeObserver)return;
      let width=cells.clientWidth;
      stripResize=new ResizeObserver(()=>{
        // A paused practice can resize behind the modal. Resume does not
        // rebuild the strip, so keep its position current while paused too.
        if(!cells.isConnected||closed||width===cells.clientWidth)return;
        if(s.pausedAt===null&&!active())return;
        width=cells.clientWidth;
        const target=$('[data-nav]:focus',cells)||$('.here',cells);
        if(!target||!width)return;
        const box=target.getBoundingClientRect(),view=cells.getBoundingClientRect();
        if(box.left<view.left)cells.scrollLeft-=Math.ceil(view.left-box.left);
        else if(box.right>view.right)cells.scrollLeft+=Math.ceil(box.right-view.right);
      });
      stripResize.observe(cells);
    }
    function updateFlag(){
      const el=$('#flag'),ns=members(s.focus),flagged=ns.some(n=>s.flags.includes(n));
      el.classList.toggle('on',flagged);
      el.setAttribute('aria-pressed',String(flagged));
      el.title='Flag for review · '+(ns.length>1?ns[0]+'–'+ns.at(-1):s.focus);
    }
    function position(n){
      if(writing())return n-1;
      return sequence().findIndex((p,i)=>numbers(i).includes(n));
    }
    // A choose-N set is one stop on the question strip. Keep each original
    // number for scoring, progress, review jumps and existing saved flags.
    const ranges=new Map();
    const members=n=>ranges.get(n)||[n];
    function numberButton(n,done){
      const ns=members(n);
      if(ns[0]!==n)return '';
      const range=ns.length>1, label=range?n+'–'+ns.at(-1):String(n);
      const here=ns.includes(s.focus),complete=ns.every(m=>done.has(m)),flagged=ns.some(m=>s.flags.includes(m));
      const status=range?(complete?', attempted':', not attempted'):(complete?', answered':'');
      return `<button data-nav="${n}" class="number${range?' range':''}${here?' here':''}${flagged?' flagged':''}${complete?' answered':''}" aria-current="${here}" aria-label="Question ${label}${status}${flagged?', flagged':''}">${label}</button>`;
    }
    function nav(){
      const done=answered(),overview=!!$('#review-page');
      const html=sequence().map((p,i)=>{
        const ns=numbers(i),selected=!overview&&s.part===i;
        const written=writing()&&done.has(i+1),flagged=ns.some(n=>s.flags.includes(n));
        const progress=selected||written?'':`<span>${ns.filter(n=>done.has(n)).length} of ${ns.length}</span>`;
        const status=writing()?` aria-label="Part ${i+1}, ${written?'answered':'unanswered'}${flagged?', flagged':''}"`:'';
        const label=`<button data-part="${i}" class="tablabel${written?' written':''}" aria-current="${selected}"${status}>${written?icon('tick',16):''}Part ${i+1}${progress}${!selected&&flagged?icon('flag',13):''}</button>`;
        return `<div class="parttab ${selected?'expanded':''}">${label}${selected&&!writing()?`<div class="navcells">${ns.map(n=>numberButton(n,done)).join('')}</div>`:''}</div>`;
      }).join('');
      const container=$('#sections');
      if(container.innerHTML!==html){
        const focused=container.contains(document.activeElement)?document.activeElement.dataset:null;
        container.innerHTML=html;
        watchStrip($('.navcells',container));
        // Preserve the keyboard's place even if the active part was rebuilt.
        if(focused){
          const selector=focused.nav!=null?'[data-nav="'+focused.nav+'"]':'[data-part="'+focused.part+'"]';
          ($(selector,container)||$('.expanded .tablabel',container))?.focus({preventScroll:true});
        }
      }
      $('#prev').disabled=!overview&&members(s.focus)[0]===1;
      $('#next').disabled=overview||(listening()&&members(s.focus).at(-1)===40);
      $('#check').setAttribute('aria-pressed',String(overview));
      updateFlag();
      const cells=$('.navcells'),here=cells&&$('.here',cells);
      if(here&&cells.scrollWidth>cells.clientWidth)cells.scrollLeft=here.offsetLeft+(here.offsetWidth-cells.clientWidth)/2;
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
      // A hidden pane reports zero. Listening can switch parts while the
      // overview is open, even if the user never touches navigation.
      if($('#review-page'))return;
      const previous=s.scroll[s.part]?.[2];
      const position=s.scroll[s.part]=[$('#left')?.scrollTop||0,$('#right').scrollTop];
      // Older sessions have just the two pane offsets. Keep table offsets
      // optional and in render order within this immutable paper revision.
      if(answerTables.length){
        // When every column fits, scrollLeft is clamped to zero. Keep
        // the previous narrow position, including a deliberate left edge.
        let tracked=false;
        const columns=answerTables.map((table,i)=>{
          const x=Math.max(0,table.scrollLeft);
          if(x||table.scrollWidth>table.clientWidth){tracked=true;return x}
          if(Number.isFinite(previous?.[i])){tracked=true;return previous[i]}
          return 0;
        });
        if(tracked)position.push(columns);
      }
      if(s.section==='reading'&&s.scroll[s.part][0]>0&&s.passageBookmarks)delete s.passageBookmarks[s.part];
    }
    function restoreScroll(){
      const saved=s.scroll[s.part];
      if(!saved||$('#review-page'))return;
      if($('#left'))$('#left').scrollTop=saved[0];
      const pane=$('#right');
      pane.scrollTop=saved[1];
      if(Array.isArray(saved[2])){
        answerTables.forEach((table,i)=>{
          if(Number.isFinite(saved[2][i]))table.scrollLeft=saved[2][i];
        });
      }else if(answerTables.length){
        // A pre-upgrade snapshot has no horizontal offsets. Uncover only
        // the checked cell in the current, already visible matching row.
        const cell=$('.q-match-grid tr.current input:checked',pane);
        if(!cell)return;
        const box=cell.getBoundingClientRect(),view=pane.getBoundingClientRect();
        if(box.top>=view.top&&box.bottom<=view.bottom&&Questions.revealColumn(cell))rememberScroll();
      }
    }
    // Let the existing checkpoints persist the open part too. Scrolling
    // never issues its own save or moves focus back to the active question.
    listen(root,'scroll',e=>{
      if(e.target.id==='left'||e.target.id==='right'||answerTables.includes(e.target))rememberScroll();
    },true);
    function navigate(n,{arrow=false}={}){
      const group=ranges.get(n);
      // A legacy flag may belong to a later member of the same group.
      const target=group?(group.find(m=>s.flags.includes(m))??group[0]):n;
      // Crossing a passage leaves focus on the arrow. Within a passage
      // text fields still receive immediate focus from either arrow.
      const crossReading=arrow&&s.section==='reading'&&position(target)!==s.part;
      // Some hosts dispatch click without moving focus to its button. A
      // range keeps navigation focus, never the preceding offscreen answer.
      if(crossReading||arrow&&group)$(target<s.focus?'#prev':'#next').focus({preventScroll:true});
      else if(group)$('[data-nav="'+group[0]+'"]')?.focus({preventScroll:true});
      go(target,true,{keepFocus:crossReading||!!group,crossReading});
    }
    function go(n,align=true,{keepFocus=false,crossReading=false}={}){
      if(!active()){tick();return}
      settleJump();
      const target=position(n);
      if(target<0||target>=sequence().length)return;
      if(s.part!==target){
        replayAfterLoad=null;
        if(replayStartedAt!==null)stopAudio();
        rememberScroll();
        if(writing()){
          const el=$('#essay');
          writingPositions.set(s.part,[el.selectionStart,el.selectionEnd,el.selectionDirection,el.scrollTop]);
        }
        if(crossReading){
          // Preserve the earlier passage offset for a later Part-tab visit.
          // A compact pane can still need a jump to reveal the first answer.
          const previous=s.scroll[target]?.[0];
          if(previous)(s.passageBookmarks??={})[target]=previous;
          s.scroll[target]=[0,0];
        }else if(s.section==='reading'&&!align&&s.passageBookmarks?.[target]){
          s.scroll[target]=[s.passageBookmarks[target],s.scroll[target]?.[1]||0];
          delete s.passageBookmarks[target];
        }
        s.part=target;s.focus=n;part();
      }else{ s.focus=n;nav() }
      // Switching writing tasks is navigation. Do not send the next keystroke
      // into another response, or scroll its selection behind the footer.
      if(!writing()){
        if(align)Questions.focus($('#right'),n,scrollAnswer,keepFocus);
        else Questions.mark($('#right'),n);
      }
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
    function writingEditor(t){
      const input=$('#essay'),pane=$('#right'),counter=$('#count');
      const position=writingPositions.get(t-1);
      input.value=s.answers[t]||'';
      // Browsers with field-sizing wrap natively on split, notes and zoom.
      // Keep older WebKit inside the same pane without a second scrollbar.
      const auto=globalThis.CSS?.supports?.('field-sizing','content');
      function size(){
        if(auto||!input.isConnected||!pane.clientWidth)return;
        const top=pane.scrollTop,inner=input.scrollTop;
        input.style.height='auto';
        input.style.height=(input.scrollHeight+2)+'px';
        pane.scrollTop=top;
        input.scrollTop=inner;
      }
      let pinned=false,composition=null;
      const atBottom=()=>input.selectionStart===input.value.length&&pane.scrollTop>0&&
        pane.scrollHeight-pane.scrollTop-pane.clientHeight<=1;
      input.onbeforeinput=()=>{pinned=atBottom()};
      function revealEnd(stick){
        if(input.selectionStart!==input.value.length)return;
        // Compact windows scroll inside the textarea. A WebKit edit can
        // update the caret before revealing it, even with the count visible.
        if(input.scrollHeight-input.clientHeight-input.scrollTop>1)input.scrollTop=input.scrollHeight;
        const bottom=counter.getBoundingClientRect().bottom;
        const covered=bottom-$('.arrows').getBoundingClientRect().top;
        // Reveal only the overlap unless already pinned or a large insertion
        // put the end outside the pane altogether.
        if(stick||bottom>pane.getBoundingClientRect().bottom)pane.scrollTop=pane.scrollHeight;
        else if(covered>0)pane.scrollTop+=Math.ceil(covered);
      }
      function count(editing){
        counter.textContent='Words: '+Core.writingCount(input.value);
        size();
        if(editing)revealEnd(pinned);
        pinned=false;
      }
      input.addEventListener('compositionstart',()=>{
        composition={value:input.value,pinned:atBottom()};
      });
      input.addEventListener('compositionend',()=>{
        // The final input can still be marked as composing. Its answer was
        // already saved. Only reveal a changed, current response.
        const prior=composition;
        composition=null;
        if(prior&&input.value!==prior.value&&pane===$('#right')&&!$('#review-page')&&
           active()&&input.value===s.answers[t])revealEnd(prior.pinned);
      });
      count(false);
      if(position){
        input.setSelectionRange(position[0],position[1],position[2]);
        input.scrollTop=position[3];
      }
      input.oninput=e=>{if(changeBatch(pane,[[t,input.value]]))count(!e.isComposing)};
      if(!auto&&globalThis.ResizeObserver){
        writingResize=new ResizeObserver(size);
        writingResize.observe(pane,{box:'content-box'});
      }
    }
    function part(){
      settleJump();notes?.destroy();writingResize?.disconnect();answerResize?.disconnect();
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
          <div id="right" class="pane essaybox"><textarea id="essay" rows="9" aria-label="Task ${t} answer" spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" maxlength="60000"></textarea><div id="count"></div></div>`;
        writingEditor(t);
      }else{
        area.innerHTML=`${listening()?'':`<article id="left" class="pane passage">${title}${passage}</article>${div}`}<div id="right" class="pane answers"></div>`;
        const pane=$('#right');
        const batch=entries=>changeBatch(pane,entries);
        Questions.render(pane,p,s.answers,(n,value)=>batch([[n,value]]),
          n=>{if(pane===$('#right'))selected(n)},batch,{original,legacy:s.bankVersion!==1});
        Questions.mark(pane,s.focus);
        watchAnswers(pane);
      }
      answerTables=$$('.q-table-wrap',$('#right'));
      if(!listening())split();
      const side=$('#side');side.hidden=true;
      notes=Annotations.mount({area,side,marks:(s.marks[s.part]??={}),save:store,tr});
      restoreScroll();
      nav();
    }
    function closeReview(){
      const page=$('#review-page');
      if(!page)return;
      page.remove();$('#exam').classList.remove('reviewing');
      restoreScroll();nav();
    }
    function backToTest(){
      closeReview();
      $('#check').focus({preventScroll:true});
    }
    function review({fromCheck=false}={}){
      if(!active()){tick();return}
      if(dialog.open)dialog.close();
      if($('#review-page')){ $('#review-back').focus();return }
      settleJump(true);rememberScroll();notes?.close();
      const done=answered();
      const jump=n=>{
        const marked=s.flags.includes(n),has=done.has(n);
        const label=(writing()?'Task ':'Question ')+n+(has?', answered':', unanswered')+(marked?', flagged':'');
        return `<button class="number${marked?' flagged':''}${has?' answered':''}" data-jump="${n}" aria-label="${label}">${n}</button>`;
      };
      // Keep the live header, timer, audio controls and footer. The public demo
      // offers an early exit here. Returning to the test never submits a section.
      const page=document.createElement('section');
      page.id='review-page';
      page.setAttribute('aria-labelledby','review-title');
      page.innerHTML=`<div class="review-band"><div>
        <h2 id="review-title">Review your answers</h2>
        <button id="review-back" aria-label="Back to test">${icon('left',20)}Back</button>
      </div></div>
      <div class="review-list">
        <p>${done.size} of ${writing()?2:40} answered &nbsp; · &nbsp; ${s.flags.length} flagged</p>
        ${sequence().map((p,i)=>`<h3>Part ${i+1}</h3><div class="review-cells">${numbers(i).map(jump).join('')}</div>`).join('')}
        <p>Underlined numbers have an answer. Circles mark questions for review.</p>
      </div>`;
      $('.workarea').after(page);
      $('#exam').classList.add('reviewing');
      nav();
      $('#review-back').onclick=backToTest;
      page.onclick=e=>{
        const item=e.target.closest('[data-jump]');if(!item)return;
        closeReview();go(+item.dataset.jump);
        if(writing())$('#essay')?.focus({preventScroll:true});
      };
      // Keep the footer entry focused. Next becomes disabled on this page,
      // so offer a visible keyboard return target on that path.
      $(fromCheck&&s.section==='reading'?'#check':'#review-back').focus({preventScroll:true});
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
      modal(`<h2>Test help</h2><p>${writing()?'Use either task tab to switch between essays. The two tasks share one hour. Task 2 has twice the weight of Task 1.':'Choose a number at the bottom to move to a question. Tab moves between fields. Use Shift + Tab to move back. Drag a label or use the drop-down list. For a movable word, focus it and use the arrow keys. Delete returns it to the list.'}</p>
        <p>Select text to highlight, underline or add a note. Use the flag for a question you want to check. The tick opens an overview.</p>
        <p>${strict?'The timer keeps running. Answers are submitted automatically at zero. You can copy and paste within this section.':'You can pause, resume or finish this practice section early.'}</p>
        ${listening()?'<p>Audio includes time to read the questions. You have two minutes to check your answers after the final recording.</p>':''}
        <div class="actions"><button class="primary" data-close>Back to test</button></div>`);
    }
    function pause(){
      if(strict||closed)return;
      s=Session.pause(s,now());
      if(s.pausedAt===null)return;
      stopAudio();

      // A confirmation dialog can temporarily replace the pause dialog.
      // Keep the pending write and its outcome attached to this pause.
      const labels={
        saving:tr('Saving pause…','正在保存暂停进度…'),
        saved:tr('Progress saved on this device.','进度已保存在本机。'),
        failed:tr('Progress not saved. Keep this window open and retry.','进度未保存，请保持窗口开启并重试。'),
        pending:tr('Save not confirmed yet. Keep this window open.','尚未确认保存，请保持窗口开启。')
      };
      let state='saving',revision=0,notice,resume,retry;
      function paint(next){
        state=next;
        if(closed||!dialog.open||!notice.isConnected)return;
        notice.dataset.state=state;
        notice.textContent=labels[state];
        retry.hidden=state!=='failed';
        resume.hidden=state==='saving';
        if(document.activeElement===notice&&!resume.hidden)(retry.hidden?resume:retry).focus();
      }
      function persist(){
        // A delayed reply must not change the controls of a later write.
        const id=++revision;
        notice.focus({preventScroll:true});
        paint('saving');
        const timeout=setTimeout(()=>{if(id===revision)paint('pending')},4000);
        const finish=ok=>{
          clearTimeout(timeout);
          if(id===revision)paint(ok===true?'saved':'failed');
        };
        const saving=store({inlineError:true});
        if(saving?.then)saving.then(finish,()=>finish(false));else finish(saving);
      }
      async function leave(){
        const yes=await ask(tr('Abandon this attempt?','放弃本次练习？'),
          tr('Your answers for this attempt will be discarded. You cannot return to it.','本次练习的作答将被丢弃，无法恢复。'),
          tr('Abandon','放弃练习'),tr('Keep working','保留练习'));
        if(closed)return;
        if(!yes){openPause();return}
        modal('<h2>'+tr('Discarding practice…','正在放弃练习…')+'</h2>'+
          '<div class="actions"><button class="light" id="keep-paused">'+tr('Keep practice','保留练习')+'</button></div>');
        dialog.oncancel=e=>e.preventDefault();
        let kept=false;
        const keep=new Promise(resolve=>{$('#keep-paused').onclick=()=>{kept=true;resolve('keep')}});
        const result=await Promise.race([clearPause(()=>kept),keep]);
        if(closed)return;
        if(result===true){stop();abandon(true);return}
        if(result==='keep'){
          // Queue the frozen record after the outstanding removal. Only this
          // new acknowledgement can confirm that it is safe to close.
          state='saving';openPause();persist();
        }else openPause(true);
      }
      function openPause(discardFailed=false){
        const warning=discardFailed?'<p role="alert">'+tr('Could not discard this practice. It is still paused.','未能放弃本次练习，当前仍处于暂停状态。')+'</p>':'';
        modal('<h2>'+tr('Practice paused','练习已暂停')+'</h2>'+
          '<p>'+tr('Time remaining','剩余时间')+' &nbsp; '+clock(Session.remaining(s))+'</p>'+warning+
          '<p id="pause-save" role="status" tabindex="-1" autofocus></p>'+
          '<div class="actions"><button class="light" id="exitPaused">'+tr('Abandon','放弃练习')+'</button>'+
          '<button class="light" id="retry-pause" hidden>'+tr('Retry save','重试保存')+'</button>'+
          '<button class="primary" id="resume" hidden>'+tr('Resume','继续练习')+'</button></div>');
        dialog.oncancel=e=>e.preventDefault();
        notice=$('#pause-save');resume=$('#resume');retry=$('#retry-pause');
        retry.onclick=()=>{if(state==='failed'&&!closed)persist()};
        resume.onclick=()=>{
          if(closed||resume.hidden||!dialog.open||!resume.isConnected)return;
          s=Session.resume(s,now());dialog.close();store();tick();
        };
        $('#exitPaused').onclick=leave;
        notice.focus({preventScroll:true});paint(state);
      }
      openPause();persist();
    }
    function silencePlayer(audio){
      // WebKit can restart an already paused, background player when the
      // window becomes visible. Silence that player before releasing it.
      audio.muted=true;
      audio.onplay=audio.onplaying=()=>{if(!audio.paused)audio.pause()};
    }
    function stopAudio(){
      replayAfterLoad=null;
      if(replayStartedAt!==null){
        replayStartedAt=null;
        if($('#replay'))$('#replay').disabled=false;
      }
      playback++;pendingPlay=null;blocked=false;loadingAudio=false;lastAutoResume=null;
      finishing=-1;correction=null;coverageFrom=0;
      tracks.forEach(a=>{
        a.onerror=null;
        if('onvoicestart' in a)a.onvoicestart=null;
        if(a.restoreProgress)a.oncue=null;
        else if(strict){
          a.onpause=a.onended=null;
          if(a===tracks[index])silencePlayer(a);
        }
        a.pause();
      });index=-1;
    }
    function audioAction(status,id,label,reason){
      // Keep recovery instructions outside the answer pane, including at high DPI.
      status.innerHTML='<span id="audio-reason"></span><button aria-describedby="audio-reason"></button>';
      $('#audio-reason').textContent=reason+' Time continues.';
      const button=status.querySelector('button');
      button.id=id;button.textContent=label;button.title=reason+' Join at the current test time.';
      return button;
    }
    async function reloadAudio(status){
      // The user can answer, navigate and reach the next section while devices
      // are unavailable. No player can start after this section has closed.
      if(loadingAudio)return;
      loadingAudio=true;
      const ticket=++playback;
      status.textContent='Loading audio…';
      let list;
      try{list=await loadTracks(paper,s)}catch{/* Offer a local retry below. */}
      if(ticket!==playback||closed||!listening())return;
      if(!active()){tick();return}
      const replayPart=replayAfterLoad;
      replayAfterLoad=null;
      const checking=Session.locate(s,now()).index===4;
      const valid=list?.length===s.lengths.length&&list.every((a,i)=>Math.abs(a.duration-s.lengths[i])<.25);
      if(checking){
        loadingAudio=false;
        status.textContent='Check your answers';
        if(replayPart===null||replayPart!==s.part){tick();return}
        if(!valid){toast('Replay unavailable. Check your audio and try again.');return}
      }
      if(valid){
        tracks=list;loadingAudio=false;delete s.brokenPart;
        if(replayPart===s.part)replay();else tick();
        return;
      }
      const message='Audio unavailable after reopening. The clock continued.';
      if(s.brokenPart==null&&!s.interruptions.includes(message))s.interruptions.push(message);
      audioAction(status,'retry-audio','Retry audio','Audio unavailable.').onclick=()=>{
        if(ticket!==playback||closed||!listening())return;
        loadingAudio=false;tick();
      };
      store();
    }
    function requireGesture(i,permission){
      // A browser may require a new user gesture after a reload. Leaving
      // the button visible must never freeze time or cause automatic retries.
      const ticket=++playback,audio=tracks[i],status=$('#soundstatus');
      pendingPlay=null;correction=null;blocked=true;
      const muted=audio.muted;
      if(strict&&!audio.restoreProgress)silencePlayer(audio);
      audio.onerror=null;audio.pause();
      const message=(permission?'Playback permission required':'Playback stalled')+
        ' in Part '+(i+1)+'. The clock continued.';
      if(!s.interruptions.includes(message))s.interruptions.push(message);
      const reason=permission?'Playback blocked.':'Playback stalled.';
      audioAction(status,'enable-audio','Enable audio',reason).onclick=()=>{
        if(ticket!==playback||!blocked||!listening()||!active())return;
        const cursor=Session.locate(s,now());
        if(cursor.index!==i){tick();return}
        blocked=false;lastAutoResume=null;status.textContent='Audio · Part '+(i+1);
        if(strict&&!audio.restoreProgress){
          audio.onplay=audio.onplaying=null;
          audio.muted=muted;
        }
        playTrack(i,audio,Math.max(audio.currentTime,cursor.offset));
      };
      store();
    }
    function interrupted(i){
      const status=$('#soundstatus');
      if(!tracks[i]?.restoreProgress){status.textContent='Audio interrupted';return}
      // The original voice may no longer exist. Discover a replacement only
      // on request. Retain the same button and keyboard focus across ticks.
      if(blocked||replayStartedAt!==null)return;
      const ticket=playback;
      blocked=true;
      audioAction(status,'retry-audio','Retry audio','Local voice interrupted.').onclick=()=>{
        if(ticket!==playback||!broken||!listening()||!active())return;
        if(Session.locate(s,now()).index!==i){tick();return}
        stopAudio();tracks=[];broken=false;
        reloadAudio(status);
      };
    }
    function failure(i,token,error){
      if(token!==playback||broken||closed||!listening()||!active()||Session.locate(s,now()).index!==i)return;
      // Only strict retries in this sitting can inherit a word position.
      // A different part, plan or explicit practice replay starts separately.
      if(strict&&tracks[i]?.wordMark)lastWord={...tracks[i].wordMark,part:i};
      const denied=error?.name==='NotAllowedError';
      const speechStall=tracks[i]?.restoreProgress&&error?.stalled;
      if(index===i&&(denied||speechStall||(error?.name==='AbortError'&&tracks[i].paused)))return requireGesture(i,denied);
      broken=true;s.brokenPart=i;stopAudio();
      s.interruptions.push('Audio interrupted. Recording timeline continued.');
      toast('Audio interrupted. The clock continues. This attempt will be marked as interrupted.',8500);
      store();
    }
    function cancelReplay(){
      stopAudio();
      toast('Replay unavailable. Check your audio and try again.');
      tick();
    }
    function playTrack(i,audio,offset){
      // A late rejection from an older play request must not stop a newer one.
      const token=++playback,failed=error=>{
        if(token!==playback)return;
        if(replayStartedAt!==null)cancelReplay();
        else failure(i,token,error);
      };
      const confirmReplay=()=>{
        if(token!==playback||replayStartedAt===null)return;
        if(!active()||s.part!==i){stopAudio();tick();return}
        const position=audio.currentTime;
        if(!Number.isFinite(position)||position<0||position>=s.lengths[i]||
          audio.paused===true||now()-replayStartedAt>=12000){cancelReplay();return}
        const elapsed=s.lengths.slice(0,i).reduce((a,b)=>a+b,0)+position;
        s.sectionStartedAt=now()-elapsed*1000;
        s.deadline=s.sectionStartedAt+s.duration*1000;
        delete s.brokenPart;delete s.speechProgress;
        broken=false;index=timelinePart=i;replayStartedAt=null;
        $('#replay').disabled=false;
        $('#soundstatus').textContent='Audio · Part '+(i+1);
        store();tick();
      };
      const voiceStart=replayStartedAt!==null&&'onvoicestart' in audio;
      if(voiceStart)audio.onvoicestart=confirmReplay;
      audio.onerror=failed;
      try{
        // A practice pause can retain an exact word boundary in memory.
        // Apply a persisted speech cursor only to a fresh practice player.
        const restore=replayStartedAt===null&&offset!==undefined&&(strict||audio.currentTime===0);
        if(offset!==undefined&&(replayStartedAt!==null||audio.ended||audio.currentTime!==offset))audio.currentTime=offset;
        if(strict&&!audio.restoreProgress){
          // A resumed or explicitly rejoined part is only expected to cover
          // the remaining interval. A held-position resume has no new offset.
          if(offset!==undefined)coverageFrom=offset;
          // play() on a player still at its end can implicitly seek to zero.
          if(audio.ended)throw Error('Could not rejoin the recording');
          // Background web views can defer intervals. A real media event can
          // wake the same clock without authorising a replay or extra time.
          audio.onpause=audio.onended=()=>{
            if(token===playback&&(audio.paused||audio.ended))tick();
          };
        }
        if(audio.restoreProgress&&(strict||audio.speechPlan)){
          if(restore&&s.speechProgress?.part===i)audio.restoreProgress(s.speechProgress);
          if(restore&&lastWord?.part===i)audio.advanceToWord?.(lastWord);
          audio.oncue=({completed,silentUntil})=>{
            if(token!==playback||replayStartedAt!==null||!active()||!listening()||Session.locate(s,now()).index!==i)return;
            s.speechProgress={part:i,completed,silentUntil};
            lastSave=now();store();
          };
        }
        seekStarted=now();pendingPlay={from:audio.currentTime,at:seekStarted};
        Promise.resolve(audio.play()).then(()=>{
          if(token!==playback)return;
          pendingPlay=null;
          if(!voiceStart)confirmReplay();
        },failed);
      }catch(error){failed(error)}
    }
    const audioTolerance=1.75;
    // A newly started decoder may take a fraction of a second to deliver
    // its first sample. Keep audio sequential near a normal part change.
    // Bound the TOTAL lag against the original clock, never per recording.
    const handoffLimit=audioTolerance-.25;
    const reachedEnd=(a,i)=>!!a?.played?.length&&!a.restoreProgress&&
      (a.ended||s.lengths[i]-a.currentTime<=.005);
    function completingPart(cursor){
      if(!strict||index<0||cursor.index!==index+1||
         broken||blocked||pendingPlay)return false;
      const prior=tracks[index];
      if(!prior?.played?.length||prior.restoreProgress||prior.ended||prior.paused||
         prior.seeking||prior.readyState<2)return false;
      const left=s.lengths[index]-prior.currentTime;
      if(!(left>0&&left+cursor.offset<=handoffLimit))return false;
      finishing=index;
      return true;
    }
    // A native 'ended' flag says nothing about coverage of the file. Inspect
    // the snapshot once at handoff, allowing 10 ms for range rounding.
    function missingSamples(audio,length){
      if(audio.restoreProgress)return false;
      const ranges=audio.played;
      if(typeof ranges?.start!=='function'||typeof ranges.end!=='function')return false;
      let through=coverageFrom;
      for(let i=0;i<ranges.length;i++){
        if(ranges.start(i)-through>.010)return true;
        through=Math.max(through,ranges.end(i));
      }
      return Math.min(length,audio.duration)-through>.010;
    }
    function checkAudioBoundary({index:next,offset},at){
      // Inspect the outgoing player before stopAudio or catchUp discards it.
      // A resume starts without an outgoing player. A failed one was logged already.
      if(!strict||broken||blocked||index<0||index>=next)return;
      const prior=tracks[index],checking=next===s.lengths.length;
      // A single stall can cut the tail of one part and the start of another.
      // Time spent checking answers is silent and never counts as missed audio.
      const tail=prior.ended?0:Math.max(0,s.lengths[index]-prior.currentTime);
      const gap=(Number.isFinite(tail)?tail:0)+(checking?0:offset);
      // Scheduling tolerance lets a healthy new track start at zero. It
      // must not hide samples discarded when retiring a real media element.
      const cutOff=!prior.restoreProgress&&(!Number.isFinite(tail)||tail>.005);
      if(next===index+1&&!cutOff&&gap<=audioTolerance&&prior.speechComplete!==false){
        if(!missingSamples(prior,s.lengths[index]))return;
        s.interruptions.push('Playback gap in Part '+(index+1)+'.');
      }else{
        const target=checking?'the answer check':'Part '+(next+1);
        s.interruptions.push('Audio gap between Part '+(index+1)+' and '+target+'.');
      }
      // A part change or section submission normally saves this same tick.
      // Also checkpoint when the user is browsing another part or checking answers.
      lastSave=at;boundaryPending=true;
    }
    function sound(at,cursor){
      if(!listening()||s.pausedAt!==null||closed)return;
      if(replayStartedAt!==null){
        if(at-replayStartedAt>=12000)cancelReplay();
        return;
      }
      const i=cursor.index;
      const audio=tracks[i];
      const status=$('#soundstatus');
      if(i===4){
        if(index!==4){
          stopAudio();index=4;status.textContent='Check your answers';
          toast('Check your answers. Time remaining: '+clock(Session.remaining(s,at)));
        }
        return;
      }
      const previous=timelinePart;
      timelinePart=i;
      if(previous>=0&&previous<4&&s.part===previous&&i!==previous)go(numbers(i)[0],false);
      if(!tracks.length){reloadAudio(status);return}
      if(s.brokenPart===i){broken=true;interrupted(i);return}
      if(!audio){failure(i,playback);status.textContent='Audio unavailable';return}
      if(index!==i){
        const before=index;
        // WebKit may reach the final sample, then queue "ended" for a
        // later event turn. Count that as a completed handoff as well.
        const prior=tracks[before];
        const completed=!blocked&&!broken&&reachedEnd(prior,before);
        stopAudio();index=i;broken=false;
        status.textContent='Audio · Part '+(i+1);
        audio.volume=prefs.volume??0.8;
        // Do not seek past the first syllable for ordinary render jitter on
        // a fresh handoff. Reopened attempts still join at elapsed time.
        const fresh=strict&&(before>=0||newListening)&&before+1===i&&
          cursor.offset<=(completed?audioTolerance:.25)&&!audio.restoreProgress;
        playTrack(i,audio,fresh?0:Math.max(0,cursor.offset));
        return;
      }
      if(broken||blocked)return;
      if(audio.ended){
        if(strict&&!audio.restoreProgress&&Math.min(audio.duration,s.lengths[i])-audio.currentTime>.010)
          requireGesture(i,false);
        return;
      }
      if(strict&&audio.paused&&reachedEnd(audio,i))return;
      // A stalled decoder or pending play request may never reject. Wait for
      // ordinary seeking, then require a gesture instead of replaying in a loop.
      if(audio.seeking){
        if(at-seekStarted>audioTolerance*1000)requireGesture(i,false);
        return;
      }
      seekStarted=at;
      // play() sets paused=false before the first sample. A seek here would
      // make our own clock adjustment look like playback progress.
      if(pendingPlay&&audio.currentTime<=pendingPlay.from+.001){
        if(at-pendingPlay.at>audioTolerance*2000)requireGesture(i,false);
        return;
      }
      // A seek can round to a nearby frame. Require sustained forward
      // movement beyond that target before allowing another correction.
      if(correction){
        if(audio.currentTime>correction.from+.1)correction=null;
        else if(at-correction.at>audioTolerance*2000)return requireGesture(i,false);
        else if(!audio.paused)return;
        else if(cursor.offset-audio.currentTime>audioTolerance)return requireGesture(i,false);
        // A real pause immediately after the seek can still resume below.
      }
      if(strict&&audio.paused){
        // An OS policy may immediately pause each successful play(). Never
        // spin between pause and play. Wait for the candidate in that case.
        if(lastAutoResume!==null&&at-lastAutoResume<audioTolerance*1000)return requireGesture(i,false);
        lastAutoResume=at;
      }
      if(cursor.offset-audio.currentTime>audioTolerance){
        // Recovery seeks forward only, preserving the single-play restriction.
        if(!audio.restoreProgress){
          correction={from:cursor.offset,at};
          coverageFrom=cursor.offset;
        }
        if(audio.paused)playTrack(i,audio,cursor.offset);
        else try{audio.currentTime=cursor.offset}catch(error){failure(i,playback,error);return}
        if(!s.interruptions.includes('Audio resynchronised after interruption.')){
          s.interruptions.push('Audio resynchronised after interruption.');
          // Preserve the interruption even if the app closes before the next checkpoint.
          lastSave=at;store();
          toast('Audio resumed at the current test time.');
        }
      }else if(audio.paused){
        // An OS interruption can pause an otherwise healthy player. Resume
        // the held sample promptly instead of waiting for a large drift.
        const message='Audio paused unexpectedly in Part '+(i+1)+'. The clock continued.';
        if(!s.interruptions.includes(message)){
          s.interruptions.push(message);lastSave=at;store();
        }
        playTrack(i,audio);
      }
    }
    function replay(){
      if(strict||!active()||replayStartedAt!==null)return;
      // A request made during discovery follows the latest explicit choice.
      // Browsing to another part, pausing or exiting cancels that request.
      if(!tracks.length){
        replayAfterLoad=s.part;
        if($('#retry-audio'))loadingAudio=false;
        reloadAudio($('#soundstatus'));return;
      }
      stopAudio();
      replayStartedAt=now();
      $('#replay').disabled=true;
      $('#soundstatus').textContent='Starting audio…';
      const audio=tracks[s.part];
      audio.volume=prefs.volume??0.8;
      playTrack(s.part,audio,0);
    }
    function build(){
      ranges.clear();
      if(!writing())for(const part of sequence())for(const group of part.groups){
        if(group.kind!=='multi')continue;
        const ns=group.items.map(q=>q.n);
        for(const n of ns)ranges.set(n,ns);
      }
      oldTime=undefined;warning=0;clip='';
      root.innerHTML=`<section id="exam" data-skill="${s.section}" lang="en" aria-label="${names[s.section]} test">
        <header class="examhead">
          <div class="taker"><b>OIRP</b><div><strong>Test taker ID: 0001</strong>
          <div class="timer"><time id="time"></time> remaining<span id="time-alert" role="status"></span></div></div></div>
          <div class="topcontrols">${listening()?`<label class="volume">${icon('volume',19)}<input id="volume" aria-label="Volume" type="range" min="0" max="100" value="${Math.round(100*(prefs.volume??0.8))}"></label>`:''}${opts()}</div>
        </header>
        ${strict?'':`<div class="practicebar"><strong>Practice</strong><button id="pause">${icon('pause',16)} Pause</button>${listening()?`<button id="replay">${icon('replay',16)} Replay part</button>`:''}<button id="submit">Finish section ${icon('tick',17)}</button></div>`}
        <div class="instruction"><div><b id="section-name"></b><span id="instruction"></span></div><div id="soundstatus" role="status"></div>
        <button id="flag" aria-label="Flag for review">${icon('flag',20)}<span>Review</span></button></div>
        <div class="workarea"><div id="area"></div><aside id="side" hidden></aside></div>
        <div class="arrows"><button id="prev" aria-label="Previous">${icon('left',31)}</button><button id="next" aria-label="Next">${icon('right',31)}</button></div>
        <footer class="examfoot"><nav id="sections" aria-label="Question navigation"></nav><button id="check" title="Review your answers" aria-label="Review your answers">${icon('tick',30)}</button></footer>
      </section>`;
      style();part();
      $('#notes').onclick=e=>notes.toggle(e.detail===0);
      $('#check').onclick=()=>$('#review-page')?backToTest():review({fromCheck:true});$('#options').onclick=options;$('#help').onclick=help;
      $('#flag').onclick=()=>{if(!active())return;
        // A checkbox reached by Tab may refer to the first mark of a range
        // whose flag belongs to another number in an earlier session.
        const ns=members(s.focus);
        s.flags=ns.some(n=>s.flags.includes(n))?s.flags.filter(n=>!ns.includes(n)):[...s.flags,s.focus];
        nav();store();
      };
      $('#prev').onclick=()=>{
        if(!$('#review-page'))return navigate(members(s.focus)[0]-1,{arrow:true});
        closeReview();
        if(s.section==='reading')$('#prev').focus({preventScroll:true});
        go(writing()?2:members(40)[0],true,{keepFocus:true});
      };
      $('#next').onclick=()=>{
        const last=members(s.focus).at(-1);
        if((writing()&&s.part===1)||(s.section==='reading'&&last===40))return review();
        navigate(last+1,{arrow:true});
      };
      $('#sections').onclick=e=>{
        const b=e.target.closest('button');if(!b)return;
        closeReview();
        if(b.dataset.part!=null)go(numbers(+b.dataset.part)[0],false);else navigate(+b.dataset.nav);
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
    function clearWarning(){
      if(!warning)return;
      warning=0;
      $('#time').parentElement.classList.remove('blink');
      $('#time-alert').textContent='';
      const label=$('#dialog-time-alert',dialog);
      if(label){label.textContent='';label.removeAttribute('aria-live')}
    }
    // showModal() makes the header inert. Prime a live region in every
    // running test dialog, including confirmations opened from annotations.
    listen(dialog,'oirp-dialog-open',()=>{
      if(listening())return;
      if(s.pausedAt!==null){clearWarning();return}
      if(warning&&Session.remaining(s,now())<=warning-3)clearWarning();
      const label=document.createElement('span');
      label.id='dialog-time-alert';label.lang='en';label.setAttribute('role','status');
      if(warning){
        // This crossing was already announced. Keep it visible on menu
        // changes without announcing the same warning a second time.
        $('#time-alert').textContent='';
        label.setAttribute('aria-live','off');
        label.textContent=warning/60+' minutes remaining';
      }
      dialog.append(label);
    });
    listen(dialog,'close',()=>{
      // close can be delivered after another submenu has already opened.
      if(!dialog.open)$('#dialog-time-alert',dialog)?.remove();
    });
    function stop(){
      clearWarning();
      closed=true;writingResize?.disconnect();answerResize?.disconnect();stripResize?.disconnect();settleJump();events.abort();clearInterval(timer);notes?.destroy();stopAudio();
      if(dialog.open)dialog.close();
      nativeCall('setStrict',{value:false}).catch(()=>{});
    }
    function transition(next){
      if(closed||next===s)return;
      clearWarning();
      if(dialog.open)dialog.close();
      settleJump();stopAudio();notes?.destroy();notes=null;s=next;
      if(s.status==='complete'){stop();finish(s);return}
      build();store();toast('Your previous answers have been submitted. '+names[s.section]+' has started.',1800);tick();
    }
    function tick(){
      if(awaitPlay||closed||s.pausedAt!==null)return;
      const at=now(),cursor=listening()?Session.locate(s,at):null;
      // Finish an in-flight final phrase under the same bounded allowance
      // as other handoffs. The displayed clock and deadline never stop.
      const finishingAudio=cursor&&completingPart(cursor);
      if(cursor&&!finishingAudio)checkAudioBoundary(cursor,at);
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
          const label=(dialog.open&&$('#dialog-time-alert',dialog))||$('#time-alert');
          label.removeAttribute('aria-live');
          label.textContent=crossed/60+' minutes remaining';
          time.parentElement.classList.add('blink');
        }else if(warning&&left<=warning-3)clearWarning();
        oldTime=left;
      }
      if(!broken&&!finishingAudio)sound(at,cursor);
      else if(broken&&listening()){
        if(cursor.index!==s.brokenPart&&s.brokenPart!=null){broken=false;sound(at,cursor)}
        else interrupted(cursor.index);
      }
      if(boundaryPending||at>=layoutSaveAt||at-lastSave>5000){lastSave=at;store()}
    }
    function guard(e){
      if(!active()&&!dialog.contains(e.target)){
        e.preventDefault();e.stopImmediatePropagation();tick();return;
      }
      if(e.type==='keydown'&&e.key==='Escape'&&!dialog.open&&$('#review-page')){
        e.preventDefault();backToTest();return;
      }
      if(!strict)return;
      if(e.type==='keydown'&&(e.metaKey||e.ctrlKey)&&['f','g','p','s','r','l','+','-'].includes(e.key.toLowerCase()))e.preventDefault();
      if(e.type==='copy'||e.type==='cut'){
        const t=e.target;
        clip=(typeof t.selectionStart==='number'?t.value.substring(t.selectionStart,t.selectionEnd):window.getSelection()?.toString()||'').replace(/\r\n/g,'\n');
      }
      // Native clipboards can serialize a paragraph break as CRLF. Keep
      // whitespace, case and the section boundary intact.
      if(e.type==='paste'&&(!clip||e.clipboardData?.getData('text/plain')?.replace(/\r\n/g,'\n')!==clip)){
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
    listen(window,'pagehide',leavePage);
    listen(window,'focus',tick);
    if(strict)listen(window,'oirp-clock',event=>{
      tick();
      // Let the desktop timer make its next check at the track boundary.
      // It never supplies the clock or controls the selected part.
      if(!event.detail||typeof event.detail!=='object'||!active()||!listening())return;
      const {index:i,offset}=Session.locate(s,now());
      const left=finishing>=0?handoffLimit-offset:s.lengths[i]-offset;
      if(left>0&&left<1)event.detail.nextIn=left;
    });
    listen(window,'blur',()=>{if(strict&&!awaitPlay){s.losses++;store()}});
    for(const name of ['keydown','copy','cut','paste','beforeinput','drop'])listen(document,name,guard,true);
    // A corrupt checkpoint may fail to render after listeners are attached.
    // Release the host and timer before the recovery screen takes over.
    try{
      if(listening()&&Number.isFinite(s.lastSeen))timelinePart=Session.locate(s,s.lastSeen).index;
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
      if(s.pausedAt!==null)pause();else{store();tick()}
    }catch(error){
      stop();
      throw error;
    }
  }
  globalThis.Exam={loadTracks,start};
})();
