// SPDX-License-Identifier: GPL-3.0-only
// WebView2 linking permission for the Windows build: ../licenses/WebView2-exception.txt
// Local application coordinator. No session or paper is sent to a remote service here.
(() => {
  'use strict';
  const {$,$$,h,icon,logo,dialog,toast,ask,modal}=UI;
  const root=$('#app');
  if (window.webkit?.messageHandlers?.oirp && !window.oirpWeb && !window.oirpWindows)
    document.documentElement.classList.add('native-mac');
  const builtin={version:1,id:'harbour-01',title:'Harbour',track:'Academic',
    listening:LISTENING,reading:READING,writing:WRITING,speaking:Speaking.paper};
  if(window.oirpWindows)builtin.listening.forEach(p=>p.audio=p.audio.replace(/\.m4a$/,'.wav'));
  const general=Bellhaven(builtin);
  const defaults={mode:'strict',lang:'en',font:0,contrast:'normal',volume:0.8,aiEnabled:false};
  let state={prefs:{...defaults},history:[],active:null},prefs=state.prefs,paper=builtin,imported=null,tracks=[],version=0;
  const shelf=PaperShelf.create((...args)=>nativeCall(...args));
  let libraryNotice='',historySource=null,migrationPending=false;
  const legacy=value=>typeof value==='string'&&/^custom-[a-zA-Z0-9_-]{1,80}$/.test(value);
  const currentEntry=()=>{
    const key=shelf.find(state.importId)?.key;
    const entry=key&&shelf.list().find(e=>e.key===key);
    if(!entry||!imported)return entry;
    // Older shelf indices may predate the one-use preflight.
    const skills=entry.skills.filter(k=>!Core.bankIssue(imported,k));
    return skills.length===entry.skills.length?entry:{...entry,skills,complete:false,approved:false};
  };
  const warning=()=>libraryNotice==='pending'?tr('Some deleted files await cleanup on restart.','部分已删除文件将在下次启动时重试清理。'):libraryNotice?LocalText.error(libraryNotice,tr):'';
  const recordings=new WeakMap(),removals=new Map();
  const tr=(en,zh)=>prefs.lang==='zh'?zh:en;
  const localised=()=>document.documentElement.lang=prefs.lang==='zh'?'zh-CN':'en';
  const names={full:['Full test','全科模拟'],listening:['Listening','听力'],reading:['Reading','阅读'],writing:['Writing','写作'],speaking:['Speaking','口语']};
  const label=name=>tr(...names[name]);
  const mode=m=>m==='strict'?tr('Exam mode','严格考试'):tr('Practice','练习模式');
  const date=stamp=>new Date(stamp).toLocaleString(prefs.lang==='zh'?'zh-CN':'en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const paperKey=()=>paper===builtin?'builtin':paper===general?general.id:state.importId;
  let latestSave,selecting,historyWrite,practiceWrite=0,practiceReply=0;
  // Only the host knows whether a finished attempt reached disk. Track the
  // results array by identity so a review's shallow copy can also confirm it.
  // No receipt, timer, recording or provider state is added to the session.
  const resultWrites=new Map();
  function paintResultSave(confirmed=false){
    const panel=$('#result-save');
    if(!panel)return;
    const all=Array.from(resultWrites.values());
    const phase=['failed','pending','saving'].find(key=>all.some(job=>job.phase===key))||
      (confirmed?'saved':'');
    const labels={
      failed:tr('Result not saved. Keep this window open. Retry or export your answers from Results.','成绩未保存。请保持窗口开启，重试保存或在成绩记录中导出答案。'),
      pending:tr('Save not confirmed yet. Keep this window open. You can still export your answers.','尚未确认保存。请保持窗口开启，仍可导出答案。'),
      saving:tr('Saving results on this device…','正在本机保存成绩…'),
      saved:tr('Results saved on this device. Recordings are separate.','成绩已保存在本机。录音需另行导出。')
    };
    panel.dataset.state=phase;
    panel.hidden=!phase;
    $('#result-save-text').textContent=labels[phase]||'';
    const retry=$('#retry-result');
    retry.hidden=retry.disabled=phase!=='failed';
    $('#local-storage').hidden=all.length>0;
    for(const node of $$('[data-result-notice]')){
      const record=state.history[+node.closest('[data-record]').dataset.record];
      const job=resultWrites.get(record?.results);
      node.textContent=!job?'':job.phase==='failed'?tr('Not saved','未保存'):
        job.phase==='pending'?tr('Save unconfirmed','尚未确认保存'):tr('Saving…','保存中…');
    }
  }
  function saveResult(record){
    if(record){
      const old=resultWrites.get(record.results);
      if(old)clearTimeout(old.timer);
      resultWrites.set(record.results,{phase:'new',sequence:0});
      const notice=$('#toast[data-source="exam-save"], #toast[data-source="practice-save"]');
      if(notice)notice.hidden=true;
    }else if(!Array.from(resultWrites.values()).some(job=>job.phase==='failed'))return;
    for(const job of resultWrites.values()){
      if(job.phase!=='new'&&job.phase!=='failed')continue;
      job.phase='saving';
      job.timer=setTimeout(()=>{
        job.phase='pending';job.notify=true;paintResultSave();
      },4000);
    }
    paintResultSave();
    save(state,{inlineError:true});
  }
  function watchResults(snapshot){
    if(!resultWrites.size)return;
    const batch=[];
    for(const {results} of snapshot.history){
      const job=resultWrites.get(results);
      if(job)batch.push({results,job,sequence:++job.sequence});
    }
    if(!batch.length)return;
    return ok=>{
      let changed=false,confirmed=false;
      for(const {results,job,sequence} of batch){
        // A newer finish (e.g. optional speaking) replaces the receipt.
        // A stale failure cannot undo a successful retry.
        if(resultWrites.get(results)!==job||(!ok&&job.sequence!==sequence))continue;
        clearTimeout(job.timer);
        if(ok){resultWrites.delete(results);confirmed ||= job.notify}
        else {job.phase='failed';job.notify=true}
        changed=true;
      }
      if(changed)paintResultSave(confirmed);
    };
  }
  function write(snapshot,{inlineError=false}={}){
    // Audio, in-memory credentials and imported paper bytes are never part of a session.
    const data=JSON.stringify(snapshot,(k,v)=>['key','apiKey','secret','base64','clips'].includes(k)?undefined:v);
    const receipt=watchResults(snapshot),attempt=snapshot.active;
    const practice=attempt?.mode==='practice';
    const paused=practice&&snapshot.active.pausedAt!=null;
    const order=practice?++practiceWrite:0;
    const settled=ok=>{
      receipt?.(ok);
      // Only an acknowledged pause supersedes the warning for earlier input
      // in that practice. Saving preferences must not hide a failed paper switch.
      if(practice&&order<practiceReply)return ok;
      if(practice)practiceReply=order;
      if(ok&&paused){
        const warning=$('#toast[data-source="practice-save"]');
        if(warning)warning.hidden=true;
      }
      if(!ok&&!inlineError&&(attempt?state.active===attempt:!receipt||snapshot!==state)){
        toast(tr('Local save failed. Keep this window open.','本地保存失败，请保持窗口开启。'),
          10000,practice?'practice-save':attempt?'exam-save':'');
      }
      return ok;
    };
    return nativeCall('save',{data}).then(ok=>settled(ok===true),()=>settled(false));
  }
  function save(snapshot=state,options){
    // A preference change must not race a pending review or deletion.
    // Serialize its snapshot after the history mutation settles.
    latestSave=historyWrite?historyWrite.then(()=>write(snapshot,options)):write(snapshot,options);
    return latestSave;
  }
  function commitHistory(commit){
    const pending=(historyWrite||Promise.resolve()).then(commit).catch(()=>false);
    historyWrite=latestSave=pending;
    pending.then(()=>{if(historyWrite===pending)historyWrite=null});
    return pending;
  }
  function saveReview(record,skill,report,current){
    const commit=async()=>{
      if(!state.history.includes(record)||!current())return false;
      const reviews={...record.reviews,[skill]:report};
      const history=state.history.map(item=>item===record?{...record,reviews}:item);
      // Keep the tentative result out of the live object, other skills,
      // language remounts and exports until the host acknowledges the write.
      if(!await write({...state,history},{inlineError:true}))return false;
      record.reviews=reviews;
      const index=state.history.indexOf(record);
      const badge=$('.historylist [data-record="'+index+'"] [data-grade="'+skill+'"]');
      if(badge)badge.textContent=report.estimate??'—';
      return true;
    };
    return commitHistory(commit);
  }
  const brand=()=>`<button class="brand" id="brand" aria-label="Home">${logo}<b>OIRP</b><span>Open IELTS Replica Project</span></button>`;
  async function showLicence(){
    const d=modal(`<h2>${tr('About OIRP','关于 OIRP')}</h2>
      <p>© 2026 OIRP contributors · GPL-3.0-only</p>
      <p>${tr('You may modify and redistribute OIRP under GNU GPL version 3 only. It comes without warranty to the extent permitted by law.',
        '你可以依 GNU GPL 第 3 版修改及再分发 OIRP，仅适用该版本。在法律允许的范围内不提供担保。')}</p>
      <p>${tr('The section 7 permission covers only the specified unmodified Microsoft WebView2 components.',
        '第 7 条附加许可仅适用于指定的微软原版 WebView2 组件。')}</p>
      <p id="build-source">${tr('For published builds, see the source link in the notices or Source code on the same release. For local builds, request the matching OIRP-source.zip with build scripts from the distributor.',
        '发布版请查看归属声明内的源码链接或同一标签的 Source code。本地构建请向分发者索取包含构建脚本的对应 OIRP-source.zip。')}</p>
      <details><summary>${tr('Full licence and notices','许可全文与归属声明')}</summary>
        <pre id="licence-text" tabindex="0">${tr('Loading…','正在读取…')}</pre></details>
      <div class="actions"><button class="light" data-close>${tr('Close','关闭')}</button></div>`, 'wide');
    const out=$('#licence-text',d);
    try{
      const text=await nativeCall('licences');
      if(!text?.includes('GNU GENERAL PUBLIC LICENSE'))throw Error();
      out.textContent=text;
      const local=/OIRP-source\.zip · Git [a-f0-9]{40} · SHA-256 [a-f0-9]{64}\b/.exec(text);
      if(local)$('#build-source',d).textContent=tr('Matching local source and build scripts','配套的本地源码与构建脚本')+'\n'+local[0];
    }catch{
      out.textContent=tr('Open LICENSE and NOTICE.md in the desktop kit, or app/licences.txt in the Web kit.',
        '请查看桌面安装包中的 LICENSE 与 NOTICE.md，或 Web 包中的 app/licences.txt。');
    }
  }
  function page(body,section='home',minimal=false){
    if(dialog.open)dialog.close();
    localised();window.scrollTo(0,0);
    root.innerHTML=`<div class="shell"><header class="top"><div class="topin">${brand()}
        ${minimal?'':`<nav class="nav-main"><button id="home" class="${section==='home'?'current':''}">${tr('Test desk','考试首页')}</button><button id="library" class="${section==='library'?'current':''}">${tr('Library','题库')}</button><button id="history" class="${section==='history'?'current':''}">${tr('Results','成绩记录')}</button></nav>`}
        <div class="top-right"><button class="quiet" id="lang">${tr('中文','English')}</button>${minimal?'':`<button class="quiet" id="ai">${icon('adjust',18)} ${tr('AI settings','AI 设置')}</button>`}</div>
      </div></header>
      <div id="result-save" hidden><span id="result-save-text" role="status"></span>
        <button class="light" id="retry-result" hidden>${tr('Retry save','重试保存')}</button></div>
      <div class="stage ${section}">${body}</div>
      <footer class="foot"><span>${tr('Independent, unofficial IELTS practice simulator. Not affiliated with the IELTS owners.','独立非官方雅思模拟器，与雅思考试主办方无隶属关系。')}</span>
        <button type="button" class="inline" id="licence">${tr('About &amp; licence','关于与许可')} · GPL-3.0-only</button>
        <span id="local-storage">${icon('lock',14)} ${tr('Stored on this device','仅保存在本机')}</span></footer></div>`;
    $('#retry-result').onclick=()=>saveResult();
    paintResultSave();
    // A confirmed choice owns the desk until storage replies. Remember the
    // last destination, while still translating the library immediately.
    const navigate=go=>()=>{if(selecting)selecting.next=go;else go()};
    $('#brand').onclick=navigate(home);
    $('#licence').onclick=showLicence;
    if(!minimal){
      $('#home').onclick=navigate(home);
      $('#library').onclick=navigate(()=>library());
      $('#history').onclick=navigate(history);
      $('#ai').onclick=navigate(()=>Review.settings({prefs,save,tr,done:()=>{}}));
    }
    $('#lang').onclick=()=>{
      prefs.lang=prefs.lang==='zh'?'en':'zh';
      if(!selecting)save();
      if(section==='history')history();else if(section==='library')library();else home();
    };
  }
  function home(){
    ++version;tracks=[];historySource=null;
    const chosen=paper===builtin||paper===general;
    const audioIssues=chosen?[]:PaperMedia.trackIssues(paper.listening);
    const entry=chosen?null:currentEntry(),verified=chosen||(entry?.approved&&!audioIssues.length);
    if(!verified)prefs.mode='practice';
    const strict=prefs.mode==='strict';
    const available=k=>chosen||(entry?.skills.includes(k)&&(!strict||verified)&&(k!=='listening'||!PaperMedia.blocksPractice(audioIssues)));
    const meta={
      listening:tr('4 parts · 40 questions','4 部分 · 40 题'),
      reading:paper.track==='General Training'?tr('3 sections · 40 questions','3 部分 · 40 题'):tr('3 passages · 40 questions','3 篇阅读 · 40 题'),
      writing:tr('2 tasks · 150 & 250 words','2 篇作文 · 150 / 250 词'),
      speaking:tr('3 parts · Recorded','3 部分 · 录音面试')
    };
    const sections=Object.keys(meta).filter(available);
    const minutes={listening:chosen?'32':'≈32',reading:'60',writing:'60',speaking:'11–14'};
    page(`<div class="deskbar"><div class="paperpicker">
        <button id="papers">${icon('reading',18)} ${h(paper.track)} <span> / </span> <b>${h(entry?.title||paper.title)}</b> ${icon('down',15)}</button>
        <button id="import">${icon('upload',16)} ${tr('Import paper','导入试卷')}</button></div>
        <div class="switch" role="group" aria-label="Mode"><button data-mode="strict" aria-pressed="${strict}" ${verified?'':'disabled'}>${mode('strict')}</button><button data-mode="practice" aria-pressed="${!strict}">${mode('practice')}</button></div>
      </div>
      ${window.oirpWeb&&verified?`<p class="screen-tip">${icon('local',18)} ${tr('A computer works best for the full test. On a phone, try a section in landscape.','全科模拟推荐电脑，手机可横屏试做单科。')}</p>`:''}
      ${verified?`<article class="hero">
        <div class="landscape" aria-hidden="true"></div>
        <div class="hero-body">
          <div class="eyebrow">${h(paper.track)} &nbsp; / &nbsp; ${paper===general?tr('Bellhaven pilot','Bellhaven 试用卷'):chosen?tr('Original test 01','原创试卷 01'):tr('Imported paper','自备试卷')}</div>
          <h1>${strict?tr('Full mock test','全真模拟考试'):tr('Full practice test','全科练习')}</h1>
          <p>${strict?tr('Listening, Reading and Writing run in sequence. Take the recorded Speaking interview separately.','听力、阅读、写作连续计时，到时自动提交。录音口试可在笔试前后单独参加。'):tr('Pause between questions, replay audio and finish sections early. Speaking is available separately.','可以暂停、回放听力或提前交卷。录音口试可单独练习。')}</p>
          <div class="startrow"><button class="start" data-start="full">${tr('Start full test','开始全科模拟')} ${icon('right',19)}</button>
          <span>${icon('clock',17)} ${chosen?tr('2 hr 32 min','2 小时 32 分'):tr('Audio + 122 min','听力音轨 + 122 分钟')}</span></div>
        </div>
      </article>`:`<article class="lib-banner">
        <div><h2>${sections.length?tr('Individual practice only','仅限单科练习'):tr('No sections ready for practice','暂无可练习的完整单科')}</h2>
        ${audioIssues.length?PaperLibrary.trackWarnings(audioIssues,tr):`<p>${tr('Review a complete four-section paper in your library to unlock exam mode.','请在题库中核对完整的四科试卷，核对后可使用严格考试模式。')}</p>`}</div>
        <button class="light" id="resume-review">${tr('Review in library','去题库核对')}</button></article>`}
      ${sections.length?`<div class="dividerlabel"><h2>${tr('Individual sections','单科模拟')}</h2><span>${strict?tr('Timed · Auto-submit · No replay','限时 · 自动交卷 · 禁用回放'):tr('Flexible timing · Replay enabled','可暂停 · 允许回放')}</span></div>
      <div class="tiles">${sections.map(k=>`<button class="tile" data-start="${k}"><div><span class="skill-icon">${icon(k,25)}</span><span class="duration">${minutes[k]} ${tr('min','分钟')}</span></div><div class="skname">${label(k)} ${icon('right',19)}</div><small>${meta[k]}</small></button>`).join('')}</div>`:''}
      <div class="assistline">${icon('info',16)} ${tr('Independent, unofficial IELTS practice simulator. No account required. AI review needs your permission.','独立非官方雅思模拟器，无需账号。AI 估分可选，发送内容前会单独确认。')}</div>
      <input id="paperFile" type="file" accept=".json,application/json" hidden>`);
    $$('[data-mode]').forEach(b=>b.onclick=e=>{
      prefs.mode=b.dataset.mode;save();home();
      if(window.oirpWeb&&e.detail===0)$('[data-mode][aria-pressed=true]').focus({preventScroll:true});
    });
    $$('[data-start]').forEach(b=>b.onclick=()=>instructions(b.dataset.start));
    $('#import').onclick=()=>$('#paperFile').click();
    $('#paperFile').onchange=e=>{if(e.target.files[0])library(e.target.files[0])};
    if($('#resume-review'))$('#resume-review').onclick=()=>library(null,null,entry);
    $('#papers').onclick=choosePaper;
  }
  function choosePaper(){
    const choices=[builtin,currentEntry()?.skills.length?imported:null,general];
    modal(`<h2>${tr('Test papers','选择试卷')}</h2><p class="muted">${tr('Harbour and Bellhaven share Listening and Speaking. Bellhaven has new General Training reading and writing tasks. Neither paper is standardised.','两套原创卷共用听力和口语。Bellhaven 另含培训类阅读和写作。试卷难度未经标准化。')}</p>
      ${choices.map((p,i)=>!p?'':`<button class="choice" data-paper="${i}"><strong>${h(i===1?currentEntry()?.title:p.title)}</strong>${h(p.track)} ${p===paper?icon('tick'):''}</button>`).join('')}
      <div class="actions"><button class="light" id="allPapers">${tr('Library','题库')}</button><button class="light" data-close>${tr('Close','关闭')}</button><button class="primary" id="fromFile">${tr('Import paper','导入试卷')}</button></div>`);
    $$('[data-paper]').forEach(b=>b.onclick=()=>{
      paper=choices[Number(b.dataset.paper)];
      prefs.custom=paper===imported;
      if(!prefs.custom)prefs.general=paper===general;
      else if(!currentEntry()?.approved||PaperMedia.trackIssues(paper.listening).length)prefs.mode='practice';
      save();home();
    });
    $('#fromFile').onclick=()=>{dialog.close();$('#paperFile').click()};
    $('#allPapers').onclick=()=>library();
  }
  function library(file,preview,reviewEntry){
    ++version;historySource=null;tracks=[];
    page('<div id="shelf"></div>','library');
    if(selecting)$('#shelf').inert=true;
    const panel=PaperLibrary.open({root:$('#shelf'),shelf,tr,file,notice:warning(),migrationPending,selected:prefs.custom?currentEntry()?.key:null,
      onSelect:async(entry,value)=>{
        if(selecting)return;
        selecting={};$('#shelf').inert=true;
        const verified=entry.approved&&!PaperMedia.trackIssues(value.listening).length;
        const choice={custom:true,mode:verified?'strict':'practice'},initialLang=prefs.lang;
        let timer,committed=false;
        const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),15000)});
        try{
          for(;;){
            const lang=prefs.lang;
            const pending=save({...state,importId:entry.key,prefs:{...prefs,...choice}});
            const ok=await Promise.race([pending,deadline]);
            if(ok===null){
              // Queue the last confirmed state after an unacknowledged write.
              save();toast(tr('Save timed out. Check the selected paper before starting.','保存超时。开始前请核对已选试卷。'),10000);
              break;
            }
            if(!ok){if(!committed&&initialLang!==prefs.lang)save();break}
            // Rebase on concurrent saves. A language change must never write
            // the previous paper over an already committed selection.
            if(pending!==latestSave)continue;
            imported=paper=value;state.importId=entry.key;Object.assign(prefs,choice);
            committed=true;
            if(lang===prefs.lang)break;
          }
        }finally{
          clearTimeout(timer);
          const {next}=selecting;selecting=null;$('#shelf').inert=false;
          if(next)next();else if(committed)home();
        }
      },
      onRemove:async keys=>{
        if(!keys.includes(state.importId))return;
        if(prefs.custom)paper=prefs.general?general:builtin;
        imported=null;prefs.custom=false;state.importId=null;await save();
      },
      onChange:async(entry,previous)=>{
        if(!previous||shelf.find(state.importId)?.key!==previous.key)return;
        // A new revision is unreviewed. Never inherit the previous approval.
        if(prefs.custom)paper=prefs.general?general:builtin;
        imported=null;prefs.custom=false;state.importId=null;await save();
      },
      onEdit:({draft,onSave})=>{
        ++version;
        root.innerHTML='<div id="paper-editor"></div>';window.scrollTo(0,0);
        PaperEditor.open({root:$('#paper-editor'),draft,tr,onCancel:()=>library(),
          onSave:async value=>{const result=await onSave(value);library(null,result)}});
      }
    });
    if(preview)panel.details(preview.entry,preview.draft,preview.meta);
    if(reviewEntry){
      const stamp=version;
      shelf.get(reviewEntry.key).then(draft=>{
        if(stamp===version&&draft)return panel.details(reviewEntry,draft);
      }).catch(e=>toast(LocalText.error(e,tr),8500));
    }
  }
  function unsavedReview(record){
    const skills=record.results.filter(row=>Review.needsSave(record,row.skill)).map(row=>label(row.skill));
    return skills.length?skills.join(' · ')+tr(' · New review not saved. Open to retry.',' · 新评分未保存，点开可重试。'):'';
  }
  function updateReviewNotice(record){
    const notice=$('.historylist [data-record="'+state.history.indexOf(record)+'"] [data-review-notice]');
    if(notice)notice.textContent=unsavedReview(record);
  }
  function history(){
    ++version;historySource=null;
    page(`<div class="page-title"><h1>${tr('Results','成绩记录')}</h1><span>${tr('Recent attempts on this device','本机最近的考试记录')}</span></div>
      <div class="card historylist"></div>`,'history');
    renderHistory();
  }
  const historyRows=new WeakMap();
  function renderHistory(){
    const list=$('.historylist');
    if(!list)return;
    const prior=$('#toast[data-source="history-delete"]');
    if(prior)prior.hidden=true;
    const focused=document.activeElement;
    const owner=historyRows.get(focused?.closest('.historyrow'));
    const deleteFocus=focused?.hasAttribute('data-delete');
    list.innerHTML=`${state.history.length?state.history.map((item,i)=>`<div class="historyrow">
      <button data-record="${i}"><span class="skill-icon">${icon(item.skill==='full'?'grid':item.skill)}</span><div><b>${label(item.skill)} · ${h(item.title)}</b><small>${mode(item.mode)} · ${date(item.startedAt)}</small><small role="status" data-delete-notice></small><small data-result-notice></small><small role="status" data-review-notice>${h(unsavedReview(item))}</small></div>
      <div class="historymarks">${item.results.map(r=>`<span>${label(r.skill)} <b data-grade="${h(r.skill)}">${r.report?r.report.raw+'/40':item.reviews?.[r.skill]?.estimate??'—'}</b></span>`).join('')}</div>${icon('right')}</button>
      <button class="quiet" aria-label="${tr('Delete','删除')}" data-delete="${i}">${icon('close',17)}</button></div>`).join(''):
        `<div class="empty">${icon('clockback',36)}<h2>${tr('No attempts yet','尚无考试记录')}</h2><button class="primary" id="toDesk">${tr('Choose a test','选择考试')}</button></div>`}`;
    paintResultSave();
    for(const row of $$('.historyrow')){
      const open=$('[data-record]',row),remove=$('[data-delete]',row);
      const record=state.history[+open.dataset.record];
      historyRows.set(row,record);
      const status=removals.get(record);
      open.disabled=remove.disabled=status==='pending';
      if(record===owner&&!open.disabled)(deleteFocus?remove:open).focus({preventScroll:true});
      $('[data-delete-notice]',row).textContent=status==='pending'?tr('Deleting…','正在删除…'):
        status==='failed'?tr('Not deleted. Try deleting again.','未删除。请重试删除。'):'';
    }
    if($('#toDesk'))$('#toDesk').onclick=home;
    $$('[data-record]').forEach(b=>b.onclick=async()=>{
      const record=state.history[+b.dataset.record],stamp=++version;
      if(!getPaper(record))try{
        const value=await shelf.get(record.paperKey);
        if(stamp!==version||!state.history.includes(record))return;
        if(value)historySource={paperKey:record.paperKey,paper:value.paper};
      }catch(e){toast(LocalText.error(e,tr),8500)}
      if(stamp===version&&state.history.includes(record))showResult(record);
    });
    $$('[data-delete]').forEach(b=>b.onclick=async()=>{
      const item=state.history[+b.dataset.delete];
      if(!item||removals.get(item)==='pending')return;
      if(!await ask(tr('Delete this attempt?','删除这次作答？'),tr('This removes its answers, notes and estimates from this device.','本机保存的答案、笔记和评分将一并删除。'),tr('Delete','删除'),tr('Cancel','取消')))return;
      if(!state.history.includes(item)||removals.get(item)==='pending')return;
      ++version;
      removals.set(item,'pending');
      renderHistory();
      const removed=await commitHistory(async()=>{
        const history=state.history.filter(record=>record!==item);
        if(!await write({...state,history},{inlineError:true}))return false;
        // Preserve the array shared with queued snapshots. Only remove the
        // confirmed object, even if another row has been added in the meantime.
        const index=state.history.indexOf(item);
        if(index>=0)state.history.splice(index,1);
        recordings.delete(item);
        clearTimeout(resultWrites.get(item.results)?.timer);
        resultWrites.delete(item.results);
        return true;
      });
      if(removed)removals.delete(item);
      else removals.set(item,'failed');
      if($('.historylist'))renderHistory();
      else {
        paintResultSave();
        if(!removed&&$('.shell'))toast(tr('Attempt not deleted. Open Results to retry.',
          '成绩未删除。请在成绩记录中重试。'),10000,'history-delete');
      }
    });
  }
  function getPaper(record){return record.paperKey==='builtin'?builtin:record.paperKey===general.id?general:record.paperKey&&record.paperKey===state.importId&&imported?imported:historySource&&historySource.paperKey===record.paperKey?historySource.paper:null}
  function showResult(record){
    ++version;
    const source=getPaper(record);
    page(`<div class="page-title"><div><button id="allResults" class="inline">${icon('left',16)} ${tr('Results','成绩记录')}</button>
      <h1>${label(record.skill)} · ${h(record.title)}</h1></div><span>${mode(record.mode)} · ${date(record.startedAt)}</span></div><div id="review"></div>`,'result');
    $('#allResults').onclick=history;
    $('#lang').onclick=()=>{prefs.lang=prefs.lang==='zh'?'en':'zh';save();showResult(record)};
    const startSpeaking=record.skill==='full'&&source?()=>instructions('speaking',record):undefined;
    $('#ai').onclick=Review.show({root:$('#review'),record,paper:source,prefs,save,saveReview,tr,back:history,clips:recordings.get(record)||[],startSpeaking,onReviewChange:updateReviewNotice});
  }
  function endResumeNotice(){
    const notice=$('#toast[data-source="exam-resume"]');
    if(notice)notice.hidden=true;
  }
  function completed(s){
    endResumeNotice();
    state.active=null;
    const source=getPaper(s);
    for(const r of s.results)if(['listening','reading'].includes(r.skill)&&source)r.report=Core.score(source[r.skill],r.answers,r.skill,source.track);
    const record={skill:s.skill,title:s.title,paperKey:s.paperKey,track:s.track,mode:s.mode,results:s.results,startedAt:s.startedAt,interruptions:s.interruptions,losses:s.losses};
    state.history.unshift(record);saveResult(record);showResult(record);
  }
  function openSpeaking(previous){
    const p=previous?getPaper(previous):paper;
    const selectedMode=previous?.mode||prefs.mode;
    const startedAt=Date.now();
    Speaking.start({root,prompts:p.speaking,strict:selectedMode==='strict',lang:prefs.lang,call:nativeCall,
      exit:()=>previous?showResult(previous):home(),
      finish:({clips,duration,recorded})=>{
        const record=previous||{skill:'speaking',mode:selectedMode,paperKey:paperKey(),title:p.title,track:p.track,results:[],startedAt,interruptions:[]};
        record.results.push({skill:'speaking',elapsed:duration,recorded,answers:{}});
        if(!previous)state.history.unshift(record);
        recordings.set(record,clips);saveResult(record);showResult(record);
        if(previous)$('[data-rv-skill="speaking"]')?.click();
      }
    });
  }
  function instructions(skill,previous=null,identified=false){
    if(!previous&&paper===imported){
      const entry=currentEntry();
      if(!entry || (skill==='full'||prefs.mode==='strict')&&(!entry.approved||!entry.complete)
        || skill!=='full'&&!entry.skills.includes(skill)){library();return}
      // Older revisions can carry approval from before audio preflight. Guard
      // new starts only. Active attempts must keep their original deadline.
      const issues=PaperMedia.trackIssues(paper.listening);
      if((skill==='full'||prefs.mode==='strict')?issues.length:
        skill==='listening'&&PaperMedia.blocksPractice(issues)){home();return}
    }
    if(skill==='full'&&prefs.mode==='strict'&&!identified){
      ++version;
      page(`<div class="intro card"><button id="cancel" class="inline">${icon('left',16)} ${tr('Back','返回')}</button>
        <div class="introinfo">OIRP &nbsp; / &nbsp; ${tr('Practice login','模拟登录')}</div>
        <h1>${tr('Check your details','核对模拟考生信息')}</h1>
        <div class="rule"><div><strong>Test taker ID</strong><p>0001</p></div></div>
        <div class="rule"><div><strong>Test</strong><p>${h(paper.track)} · ${h(paper.title)}</p></div></div>
        <div class="rulebox">${tr('Use these fictional test details for this rehearsal. No password or real identity is required.','请使用以上虚构考生资料进行模拟。无需输入真实身份信息或密码。')}</div>
        <div class="actions"><button id="confirm-id" class="primary">${tr('My details are correct','确认资料无误')} ${icon('right',18)}</button></div></div>`,'instructions',true);
      $('#cancel').onclick=home;
      $('#confirm-id').onclick=()=>instructions(skill,previous,true);
      $('#lang').onclick=()=>{prefs.lang=prefs.lang==='zh'?'en':'zh';save();instructions(skill,previous)};
      return;
    }
    const stamp=++version;
    const source=previous?getPaper(previous):paper;
    const m=previous?.mode||prefs.mode;
    const strict=m==='strict',listening=skill==='listening'||skill==='full',speaking=skill==='speaking';
    const details={
      listening:tr('Answer 40 questions in four parts. Reading time is included in the recording. You have two minutes at the end to check your answers.','四部分共 40 题，预读时间已包含在音轨里。音轨结束后有 2 分钟检查答案。'),
      reading:source.track==='General Training'?
        tr('Answer 40 questions in three sections covering everyday situations, work and a longer text. The 60 minutes include answer entry.','三部分共 40 题，包括日常生活、工作材料和一篇长文。60 分钟包含填写答案的时间。'):
        tr('Answer 40 questions across three passages in 60 minutes. There is no extra time to transfer answers.','三篇文章共 40 题，限时 60 分钟，没有额外誊写时间。'),
      writing:tr('Write at least 150 words for Task 1 and 250 for Task 2 in 60 minutes. Task 2 carries twice the weight of Task 1.','两题共用 60 分钟，第一题至少 150 词，第二题至少 250 词，后者权重为前者的两倍。'),
      speaking:tr('An offline scripted examiner leads a three-part interview. Use a made-up name. Prepare for one minute, then speak for up to two minutes in Part 2.','本地合成考官主持三阶段口试，请用化名。第二部分有 1 分钟准备时间，随后可陈述 1 至 2 分钟。')
    };
    const needsVoice=window.oirpWeb&&listening&&(source===builtin||source===general);
    const webSound=window.oirpWeb&&listening;
    let ready=!listening,heard=!listening,cancelTone,cancelPrompt;
    if(listening&&(!Number.isFinite(prefs.volume)||prefs.volume<0||prefs.volume>1))prefs.volume=0;
    page(`<div class="intro card">
      <button id="cancel" class="inline">${icon('left',16)} ${tr('Back','返回')}</button>
      <div class="introinfo">${h(source.track)} &nbsp; / &nbsp; ${h(source.title)} &nbsp; / &nbsp; ${mode(m)}</div>
      <h1>${label(skill)} ${tr('instructions','说明')}</h1>
      ${(skill==='full'?['listening','reading','writing']:[skill]).map(name=>`<div class="rule">${icon(name,24)}<div><strong>${label(name)}</strong><p>${details[name]}</p></div></div>`).join('')}
      <div class="rulebox">${speaking?tr('Microphone access is used for a sound check and local recording. Clips are kept in memory until you quit. Save any clips you want from Results. Nothing is uploaded automatically.','需要麦克风权限以试音和本地录音。录音仅保留至退出应用，可在成绩页另存。不会自动上传。'):
        strict?tr('The timer continues if you leave. At zero your answers lock automatically. No pause, replay or external paste.','离开窗口或退出后计时继续。到时自动锁卷，不允许暂停、重播或从外部粘贴。'):tr('Practice mode allows pausing and early submission. Listening can be replayed.','练习模式可以暂停、提前提交和回放听力。')}
        ${skill==='full'?tr(' There are no breaks between these sections. Speaking is a separate session.',' 笔试三科连续进行，口语单独安排。'):''}</div>
      ${needsVoice?`<div class="rulebox">${tr('Web uses an installed English voice. Timing varies by device. Volume changes take effect from the next phrase. For fixed audio, use the desktop app or import recordings.','网页版使用本机英语语音，语速与时间因设备而异。音量从下一短句生效。需固定音轨请用桌面版或导入录音。')}</div>`:''}
      ${listening?`<label class="audio-test" style="flex-wrap:wrap;gap:8px"><span>${tr('Test volume','考试音量')}</span>
        <input id="sound-volume" type="range" min="0" max="100" value="${Math.round((prefs.volume??.8)*100)}"></label>`:''}
      ${listening?`<div class="audio-test" style="flex-wrap:wrap;gap:10px"><button id="soundcheck" class="light">${icon('volume',18)} ${tr('Check headphones','耳机试音')}</button>
        <span id="soundlabel" role="status"></span></div>`:''}
      <p id="start-status" class="muted" role="status" hidden></p>
      <div class="actions"><button id="begin" class="primary" ${listening?'disabled':''}>${speaking?tr('Allow microphone & check audio','允许使用麦克风并试音'):tr('Start test','开始考试')} ${icon('right',18)}</button></div>
    </div>`,'instructions',true);
    let starting=false;
    const updateStart=()=>{ $('#begin').disabled=starting||!!historyWrite||!ready||!heard };
    // A pending history transaction must not start or charge for a new
    // test. Finishing the transaction only enables the user's start button.
    function historyReady(){
      if(stamp!==version)return;
      const note=$('#start-status');
      note.hidden=!historyWrite;
      note.textContent=historyWrite?tr('Updating results history. The test clock has not started.',
        '正在更新成绩记录，考试尚未开始计时。'):'';
      updateStart();
      historyWrite?.then(historyReady);
    }
    historyReady();
    const cancelStart=()=>{
      if(!starting)return;
      starting=false;
      nativeCall('setStrict',{value:false}).catch(()=>{});
    };
    const stopSample=()=>{cancelPrompt?.();cancelTone?.();nativeCall('stopSpeech').catch(()=>{})};
    const cancel=()=>{cancelStart();stopSample();previous?showResult(previous):home()};
    $('#cancel').onclick=cancel;$('#brand').onclick=cancel;
    $('#lang').onclick=()=>{
      cancelStart();
      if(listening)stopSample();
      prefs.lang=prefs.lang==='zh'?'en':'zh';save();instructions(skill,previous,true);
    };
    if(listening){
      const volume=$('#sound-volume'),button=$('#soundcheck'),status=$('#soundlabel');
      const voiceHelp=tr('Could not use a local English voice. Install one or check audio access, then retry. You can also import recordings.',
        '浏览器无法使用本地英语语音。请安装英语语音或检查声音权限，再次试音。也可导入含录音的试卷。');
      const audioHelp=webSound?tr('Sound check failed. Allow audio in this tab, check your headphones and retry.',
        '试音未完成。请允许此标签页播放声音，检查耳机后重试。'):
        tr('Sound check failed. Check your audio output and headphones, then retry.','试音未完成。请检查声音输出和耳机后重试。');
      const bundledDesktop=!webSound&&(source===builtin||source===general);
      const repair=window.oirpWindows?
        tr('Built-in audio is unavailable. Check your English desktop voice and free space, then reopen OIRP. You can also import a paper with recordings.',
           '内置听力不可用。请检查本机英语语音和可用空间后重开 OIRP，也可以导入带录音的试卷。'):
        tr('Built-in audio is unavailable. Check the four English voices and free space, then run Install-macOS.command again. You can also import a paper with recordings.',
           '内置听力不可用。请检查四种英语语音和可用空间后重新运行 Install-macOS.command，也可以导入带录音的试卷。');
      let loading,problem='',tone=false;
      const update=()=>{
        if(stamp!==version)return;
        updateStart();
        if(volume.value==='0')status.textContent=tr('OIRP is muted. Raise the test volume, then check again.','考试声音已静音。请提高上方考试音量后重新试音。');
        else if(problem)status.textContent=problem;
        else if(!ready)status.textContent=needsVoice?tr('Checking for a local English voice…','正在检查本地英语语音…'):tr('Checking the four audio files…','正在检查四段音轨…');
        else if(button.disabled)status.textContent=tr('Playing the sample…','正在播放试音材料…');
        else if(heard&&tone)status.textContent=tr('The voice was unavailable. Start only if you heard the test tone clearly.','语音不可用。请确认听清提示音后再开始。');
        else if(heard)status.textContent=tr('Start only if you heard the sample clearly. Otherwise check your headphones and retry.','听清试音后再开始。若未听清，请检查耳机后重新试音。');
        else status.textContent=tr('Play the sample to check your sound.','请先播放试音材料。');
      };
      const load=()=>{
        if(loading)return loading;
        problem='';update();
        loading=Exam.loadTracks(source).then(list=>{
          if(stamp!==version)return;
          Session.create(skill,m,list.map(t=>t.duration));tracks=list;ready=true;
        }).catch(e=>{
          problem=needsVoice?voiceHelp:bundledDesktop?repair:LocalText.error(e,tr);
        }).finally(()=>{loading=null;update()});
        return loading;
      };
      // Desktop papers have fixed audio. If the system voice is unavailable,
      // check the output path without playing any of the test itself.
      async function desktopSample(params){
        // A missing native completion must not lock the preflight. Scope the
        // timeout to this sample so a late reply cannot stop a later one.
        let timer;
        const interrupted=new Promise(resolve=>{
          const cancel=()=>resolve(null);
          cancelPrompt=cancel;
          timer=setTimeout(()=>{
            if(cancelPrompt!==cancel)return;
            cancel();
            nativeCall('stopSpeech').catch(()=>{});
          },15000);
        });
        try{return await Promise.race([nativeCall('speak',params),interrupted])}
        finally{cancelPrompt=null;clearTimeout(timer)}
      }
      function desktopTone(level){
        return new Promise(resolve=>{
          let context,osc,done=false;
          const finish=ok=>{
            if(done)return;
            done=true;clearTimeout(timer);cancelTone=null;
            if(osc)osc.onended=null;
            try{context?.close().catch(()=>{})}catch{}
            resolve(ok);
          };
          cancelTone=()=>finish(false);
          const timer=setTimeout(cancelTone,5000);
          try{
            context=new AudioContext();
            const play=()=>{
              if(done)return;
              if(context.state!=='running')return finish(false);
              const gain=context.createGain(),at=context.currentTime;
              osc=context.createOscillator();
              gain.gain.value=.075*level;osc.frequency.value=520;
              osc.connect(gain).connect(context.destination);
              osc.onended=()=>finish(context.state==='running'&&context.currentTime-at>=.6);
              osc.start();osc.stop(at+.7);
            };
            if(context.state==='running')play();
            else context.resume().then(play).catch(cancelTone);
          }catch{finish(false)}
        });
      }
      load();
      volume.oninput=()=>{prefs.volume=+volume.value/100;heard=false;update()};
      button.onclick=async()=>{
        if(button.disabled||stamp!==version)return;
        heard=tone=false;button.disabled=volume.disabled=true;problem='';
        update();
        try{
          if(volume.value==='0')return;
          if(!ready)await load();
          if(!ready||stamp!==version)return;
          const level=prefs.volume??.8;
          if(webSound&&!needsVoice){
            heard=await nativeCall('checkTone',{volume:level})===true;
            if(!heard)problem=audioHelp;
          }else{
            const params={text:'This is the headphone check. Adjust your volume until you hear these words clearly.'};
            if(needsVoice)params.sample={voice:tracks[0].firstVoice,volume:level};
            else params.volumePercent=+volume.value;
            const result=webSound?await nativeCall('speak',params):await desktopSample(params);
            if(result===null){problem=audioHelp;return}
            if(result!==true)throw Error('Sound check failed.');
            heard=true;
          }
        }catch{
          if(stamp!==version)return;
          if(webSound){
            problem=needsVoice?voiceHelp:audioHelp;
            if(needsVoice)ready=false; // Rebuild the cast on the next user gesture.
          }else{
            tone=true;
            heard=await desktopTone(prefs.volume);
            if(!heard)problem=audioHelp;
          }
        }finally{
          if(stamp===version){
            button.disabled=volume.disabled=false;
            update();
            if(!heard&&document.activeElement===document.body)button.focus({preventScroll:true});
          }
        }
      };
    }
    $('#begin').onclick=async()=>{
      if(!ready||!heard||starting||stamp!==version)return;
      if(historyWrite){historyReady();return}
      if(speaking){++version;openSpeaking(previous);return}
      starting=true;updateStart();
      const audioControls=$$('#soundcheck,#sound-volume');
      for(const control of audioControls)control.disabled=true;
      const waiting=setTimeout(()=>{
        if(stamp!==version||!starting)return;
        const note=$('#start-status');
        note.textContent=tr('Getting ready. The clock has not started.','正在准备，尚未计时。');
        note.hidden=false;
      },600);
      const enabled=await nativeCall('setStrict',{value:strict}).catch(()=>false);
      clearTimeout(waiting);
      if(stamp!==version||!starting)return;
      if(!enabled){
        for(const control of audioControls)control.disabled=false;
        cancelStart();updateStart();
        const note=$('#start-status');
        note.textContent=tr('Could not start the test. The clock has not started. Try again.',
          '无法启动考试，尚未计时。请重试。');
        note.hidden=false;
        return;
      }
      const s=Session.create(skill,m,tracks.map(a=>a.duration));
      if(listening&&tracks[0]?.speechPlan)s.speechPlan=tracks[0].speechPlan;
      Object.assign(s,{skill,paperKey:paperKey(),title:source.title,track:source.track});
      begin(s,source,listening&&strict);
    };
  }
  function begin(s,source,awaitPlay=false){
    ++version;
    // Exam.start owns the first checkpoint, including restored pauses.
    // Waiting on a second write here would charge time behind instructions.
    if(!awaitPlay)state.active=s;
    window.scrollTo(0,0);
    Exam.start({root,awaitPlay,session:s,paper:source,original:source===builtin||source===general,prefs,tracks,tr,finish:completed,
      save:(current,options)=>{state.active=current;return save(state,options)},
      clearPause:removeAttempt,
      abandon:discardAttempt});
  }
  function removeAttempt(kept=()=>false){
    // A late review of a previous sitting also saves the current attempt.
    // Commit the removal and update memory before the next review can write.
    return commitHistory(async()=>{
      if(kept())return false;
      if(!await write({...state,active:null},{inlineError:true}))return false;
      if(!kept())state.active=null;
      return true;
    });
  }
  async function discardAttempt(alreadySaved=false){
    endResumeNotice();
    // A paused practice has its own acknowledgement and recovery controls.
    // Otherwise keep the desk closed until removal really reaches storage.
    if(!alreadySaved){
      localised();
      root.innerHTML=`<div class="stage"><div class="intro card">
        <h1>${tr('Discard attempt','放弃本次作答')}</h1>
        <p id="discard-status" role="status" tabindex="-1"></p>
        <div class="actions">
          <button id="reopen-saved" class="light">${tr('Reload saved data','重新加载本机记录')}</button>
          <button id="retry-discard" class="primary">${tr('Retry discard','重试放弃')}</button>
        </div></div></div>`;
      const note=$('#discard-status'),retry=$('#retry-discard'),reload=$('#reopen-saved');
      retry.hidden=retry.disabled=reload.hidden=reload.disabled=true;
      note.textContent=tr('Removing this attempt from this device…','正在移除本机上的这次作答…');
      note.focus();
      reload.onclick=()=>location.reload();
      const pending=setTimeout(()=>{
        note.textContent=tr('Removal is still pending. Wait, or reload to check the last save. A timed test keeps its original deadline.',
          '仍在等待本机存储确认。可以继续等待，或重新加载以核对保存状态。计时考试仍按原定时间结束。');
        reload.hidden=reload.disabled=false;
      },4000);
      const ok=await removeAttempt();
      clearTimeout(pending);
      if(!ok){
        note.textContent=tr('Could not confirm removal. Retry or reload the last save. Timed tests keep their original deadline.',
          '未能确认移除。请重试或重新加载上次保存的记录。计时考试仍按原定时间结束。');
        retry.hidden=retry.disabled=reload.hidden=reload.disabled=false;
        retry.onclick=()=>{if(retry.isConnected)discardAttempt()};
        retry.focus();
        return;
      }
    }
    // An older edit can fail while the confirmed removal is in flight.
    // Keep its warning until acknowledgement and leave other notices alone.
    const notice=$('#toast[data-source="exam-save"], #toast[data-source="practice-save"]');
    if(notice)notice.hidden=true;
    home();
  }
  let restoring;
  async function init(){
    const raw=await nativeCall('load');
    if(raw){
      const loaded=JSON.parse(raw);
      if(!Array.isArray(loaded.history)||!loaded.prefs)throw Error('Unrecognised session format.');
      state=loaded;prefs=state.prefs={...defaults,...state.prefs};
    }
    try{
      const alias=legacy(state.legacyImportId)?state.legacyImportId:state.importId;
      const index=await shelf.init(alias);
      if(index.migrationError){
        migrationPending=true;libraryNotice=index.migrationError;
        // A new selection may replace importId before the next migration retry.
        if(legacy(alias))state.legacyImportId=alias;
      }else if(index.migrated)delete state.legacyImportId;
      if(index.pending.length)libraryNotice='pending';
      const entry=currentEntry();
      if(entry&&entry.skills.length){
        imported=(await shelf.get(entry.key))?.paper||null;
        if(prefs.custom&&!entry.approved)prefs.mode='practice';
      }
    }catch(e){libraryNotice=e;if(legacy(state.importId))state.legacyImportId=state.importId}
    if(libraryNotice)toast(warning(),9000);
    paper=prefs.custom&&imported?imported:prefs.general?general:builtin;
    if(!state.active){home();return}
    let source=getPaper(state.active);
    if(!source){
      const key=state.active.paperKey;
      const revision=await shelf.get(key).catch(()=>null);
      if(revision)source=revision.paper;
      else if((key===state.importId||key===state.legacyImportId)&&legacy(key)){
        // A legacy interrupted exam must remain recoverable even on a full disk.
        const original=await nativeCall('loadPaper');
        if(original)source=Core.readV1(JSON.parse(original));
      }
      if(source)historySource={paperKey:key,paper:source};
    }
    if(!source)throw Error('The local paper for this attempt is unavailable.');
    const attempt=Session.catchUp(state.active,Math.max(Date.now(),state.active.lastSeen||0));
    if(attempt.mode==='strict')attempt.interruptions.push('App reopened. The original deadline was retained.');
    if(attempt.status==='complete'){completed(attempt);return}
    // A check period and a paused paper do not need a decoder. The active
    // exam owns recovery so a late load cannot outlive the sitting.
    restoring=attempt;
    if(!await nativeCall('setStrict',{value:attempt.mode==='strict'}))throw Error('Could not restore the test mode.');
    begin(attempt,source);
    restoring=null;
    if(state.active===attempt&&attempt.mode==='strict'&&attempt.section!=='listening'&&$('#toast').hidden)
      toast(tr('Resumed at the current test time.','已按原定考试时间恢复进度。'),4500,'exam-resume');
  }
  init().catch(e=>{
    root.innerHTML=`<div class="intro card"><h1>OIRP</h1><p>${h(LocalText.error(e,tr))}</p><button class="light" id="retry">${tr('Retry','重试')}</button> ${state.active?`<button class="light" id="discard">${tr('Discard interrupted attempt','放弃中断的考试')}</button>`:''}</div>`;
    $('#retry').onclick=()=>location.reload();
    if($('#discard'))$('#discard').onclick=async()=>{
      const confirmed=await ask(tr('Discard interrupted attempt?','放弃中断的考试？'),
        tr('Only this unfinished test will be removed.','仅移除这次未完成的考试。'),
        tr('Discard','放弃考试'),tr('Cancel','取消'));
      // Match the live exam when the original deadline passes while the
      // recovery page or its confirmation is open. Do not discard a later
      // section based on a decision made about the previous one.
      if(restoring&&restoring.pausedAt===null&&Date.now()>=restoring.deadline){
        let next;
        try{next=Session.catchUp(restoring,Date.now())}
        catch{
          // A damaged snapshot may not be submittable. Keep Retry and
          // still allow an explicit removal without inventing a result.
          if(confirmed)await discardAttempt();
          return;
        }
        if(next.status==='complete'){completed(next);return}
        state.active=restoring=next;
        save();
        $('#retry').focus();
        toast(tr('The previous section has ended. Retry to continue at the original test time.',
          '上一部分已结束。请重试以按原定考试时间继续。'),9000);
        return;
      }
      if(confirmed)await discardAttempt();
    };
  });
})();
