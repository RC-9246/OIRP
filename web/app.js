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
    return key&&shelf.list().find(e=>e.key===key);
  };
  const warning=()=>libraryNotice==='pending'?tr('Some deleted files await cleanup on restart.','部分已删除文件将在下次启动时重试清理。'):libraryNotice?LocalText.error(libraryNotice,tr):'';
  const recordings=new Map();
  const tr=(en,zh)=>prefs.lang==='zh'?zh:en;
  const localised=()=>document.documentElement.lang=prefs.lang==='zh'?'zh-CN':'en';
  const names={full:['Full test','全科模拟'],listening:['Listening','听力'],reading:['Reading','阅读'],writing:['Writing','写作'],speaking:['Speaking','口语']};
  const label=name=>tr(...names[name]);
  const mode=m=>m==='strict'?tr('Exam mode','严格考试'):tr('Practice','练习模式');
  const date=stamp=>new Date(stamp).toLocaleString(prefs.lang==='zh'?'zh-CN':'en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
  const paperKey=()=>paper===builtin?'builtin':paper===general?general.id:state.importId;
  let latestSave,selecting;
  function save(snapshot=state){
    // Audio, in-memory credentials and imported paper bytes are never part of a session.
    const data=JSON.stringify(snapshot,(k,v)=>['key','apiKey','secret','base64','clips'].includes(k)?undefined:v);
    const failed=()=>{toast(tr('Local save failed. Keep this window open.','本地保存失败，请保持窗口开启。'),10000);return false};
    latestSave=nativeCall('save',{data}).then(ok=>ok===true||failed(),failed);
    return latestSave;
  }
  const brand=()=>`<button class="brand" id="brand" aria-label="Home">${logo}<b>OIRP</b><span>Open IELTS Replica Project</span></button>`;
  async function showLicence(){
    const d=modal(`<h2>${tr('About OIRP','关于 OIRP')}</h2>
      <p>© 2026 OIRP contributors · GPL-3.0-only</p>
      <p>${tr('You may modify and redistribute OIRP under GNU GPL version 3 only. It comes without warranty to the extent permitted by law.',
        '你可以依 GNU GPL 第 3 版修改及再分发 OIRP，仅适用该版本。在法律允许的范围内不提供担保。')}</p>
      <p>${tr('The section 7 permission covers only the specified unmodified Microsoft WebView2 components. Find the matching source and build scripts under Source code on the same release.',
        '第 7 条附加许可仅适用于指定的微软原版 WebView2 组件。在发行页同一标签的 Source code 中可获取对应源码与构建脚本。')}</p>
      <details><summary>${tr('Full licence and notices','许可全文与归属声明')}</summary>
        <pre id="licence-text" tabindex="0">${tr('Loading…','正在读取…')}</pre></details>
      <div class="actions"><button class="light" data-close>${tr('Close','关闭')}</button></div>`, 'wide');
    const out=$('#licence-text',d);
    try{
      const text=await nativeCall('licences');
      if(!text?.includes('GNU GENERAL PUBLIC LICENSE'))throw Error();
      out.textContent=text;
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
      </div></header><div class="stage ${section}">${body}</div>
      <footer class="foot"><span>${tr('Independent, unofficial IELTS practice simulator. Not affiliated with the IELTS owners.','独立非官方雅思模拟器，与雅思考试主办方无隶属关系。')}</span>
        <button type="button" class="inline" id="licence">${tr('About &amp; licence','关于与许可')} · GPL-3.0-only</button>
        <span>${icon('lock',14)} ${tr('Stored on this device','仅保存在本机')}</span></footer></div>`;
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
    const strict=prefs.mode==='strict',chosen=paper===builtin||paper===general;
    const entry=chosen?null:currentEntry(),verified=chosen||entry?.approved;
    const available=k=>chosen||(entry?.skills.includes(k)&&(!strict||verified));
    const meta={
      listening:tr('4 parts · 40 questions','4 部分 · 40 题'),
      reading:paper.track==='General Training'?tr('3 sections · 40 questions','3 部分 · 40 题'):tr('3 passages · 40 questions','3 篇阅读 · 40 题'),
      writing:tr('2 tasks · 150 & 250 words','2 篇作文 · 150 / 250 词'),
      speaking:tr('3 parts · Recorded','3 部分 · 录音面试')
    };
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
        <div><h2>${tr('Individual practice only','仅限单科练习')}</h2>
        <p>${tr('Review a complete four-section paper in your library to unlock exam mode.','请在题库中核对完整的四科试卷，核对后可使用严格考试模式。')}</p></div>
        <button class="light" id="resume-review">${tr('Review in library','去题库核对')}</button></article>`}
      <div class="dividerlabel"><h2>${tr('Individual sections','单科模拟')}</h2><span>${strict?tr('Timed · Auto-submit · No replay','限时 · 自动交卷 · 禁用回放'):tr('Flexible timing · Replay enabled','可暂停 · 允许回放')}</span></div>
      <div class="tiles">${Object.keys(meta).map((k,i)=>!available(k)?'':`<button class="tile" data-start="${k}"><div><span class="skill-icon">${icon(k,25)}</span><span class="duration">${[chosen?'32':'≈32','60','60','11–14'][i]} ${tr('min','分钟')}</span></div><div class="skname">${label(k)} ${icon('right',19)}</div><small>${meta[k]}</small></button>`).join('')}</div>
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
      else if(!currentEntry()?.approved)prefs.mode='practice';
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
        const choice={custom:true,mode:entry.approved?'strict':'practice'},initialLang=prefs.lang;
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
  function history(){
    ++version;historySource=null;
    page(`<div class="page-title"><h1>${tr('Results','成绩记录')}</h1><span>${tr('Recent attempts on this device','本机最近的考试记录')}</span></div>
      <div class="card historylist">${state.history.length?state.history.map((item,i)=>`<div class="historyrow">
      <button data-record="${i}"><span class="skill-icon">${icon(item.skill==='full'?'grid':item.skill)}</span><div><b>${label(item.skill)} · ${h(item.title)}</b><small>${mode(item.mode)} · ${date(item.startedAt)}</small></div>
      <div class="historymarks">${item.results.map(r=>`<span>${label(r.skill)} <b>${r.report?r.report.raw+'/40':item.reviews?.[r.skill]?.estimate??'—'}</b></span>`).join('')}</div>${icon('right')}</button>
      <button class="quiet" aria-label="${tr('Delete','删除')}" data-delete="${i}">${icon('close',17)}</button></div>`).join(''):
        `<div class="empty">${icon('clockback',36)}<h2>${tr('No attempts yet','尚无考试记录')}</h2><button class="primary" id="toDesk">${tr('Choose a test','选择考试')}</button></div>`}</div>`,'history');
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
      if(!await ask(tr('Delete this attempt?','删除这次作答？'),tr('This removes its answers, notes and estimates from this device.','本机保存的答案、笔记和评分将一并删除。'),tr('Delete','删除'),tr('Cancel','取消')))return;
      const [item]=state.history.splice(+b.dataset.delete,1);recordings.delete(item.startedAt);save();history();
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
    $('#ai').onclick=Review.show({root:$('#review'),record,paper:source,prefs,save,tr,back:history,clips:recordings.get(record.startedAt)||[],startSpeaking});
  }
  function completed(s){
    state.active=null;
    const source=getPaper(s);
    for(const r of s.results)if(['listening','reading'].includes(r.skill)&&source)r.report=Core.score(source[r.skill],r.answers,r.skill,source.track);
    const record={skill:s.skill,title:s.title,paperKey:s.paperKey,track:s.track,mode:s.mode,results:s.results,startedAt:s.startedAt,interruptions:s.interruptions,losses:s.losses};
    state.history.unshift(record);save();showResult(record);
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
        recordings.set(record.startedAt,clips);save();showResult(record);
        if(previous)$('[data-rv-skill="speaking"]')?.click();
      }
    });
  }
  function instructions(skill,previous=null,identified=false){
    if(!previous&&paper===imported){
      const entry=currentEntry();
      if(!entry || (skill==='full'||prefs.mode==='strict')&&(!entry.approved||!entry.complete)
        || skill!=='full'&&!entry.skills.includes(skill)){library();return}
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
    let ready=!listening,heard=!listening;
    page(`<div class="intro card">
      <button id="cancel" class="inline">${icon('left',16)} ${tr('Back','返回')}</button>
      <div class="introinfo">${h(source.track)} &nbsp; / &nbsp; ${h(source.title)} &nbsp; / &nbsp; ${mode(m)}</div>
      <h1>${label(skill)} ${tr('instructions','说明')}</h1>
      ${(skill==='full'?['listening','reading','writing']:[skill]).map(name=>`<div class="rule">${icon(name,24)}<div><strong>${label(name)}</strong><p>${details[name]}</p></div></div>`).join('')}
      <div class="rulebox">${speaking?tr('Microphone access is used for a sound check and local recording. Clips are kept in memory until you quit. Save any clips you want from Results. Nothing is uploaded automatically.','需要麦克风权限以试音和本地录音。录音仅保留至退出应用，可在成绩页另存。不会自动上传。'):
        strict?tr('The timer continues if you leave. At zero your answers lock automatically. No pause, replay or external paste.','离开窗口或退出后计时继续。到时自动锁卷，不允许暂停、重播或从外部粘贴。'):tr('Practice mode allows pausing and early submission. Listening can be replayed.','练习模式可以暂停、提前提交和回放听力。')}
        ${skill==='full'?tr(' There are no breaks between these sections. Speaking is a separate session.',' 笔试三科连续进行，口语单独安排。'):''}</div>
      ${needsVoice?`<div class="rulebox">${tr('Web uses an installed English voice. Timing varies by device. Volume changes take effect from the next phrase. For fixed audio, use the desktop app or import recordings.','网页版使用本机英语语音，语速与时间因设备而异。音量从下一短句生效。需固定音轨请用桌面版或导入录音。')}</div>`:''}
      ${webSound?`<label class="audio-test" style="flex-wrap:wrap;gap:8px"><span>${tr('Test volume','考试音量')}</span>
        <input id="sound-volume" type="range" min="0" max="100" value="${Math.round((prefs.volume??.8)*100)}"></label>`:''}
      ${listening?`<div class="audio-test" ${webSound?'style="flex-wrap:wrap;gap:10px"':''}><button id="soundcheck" class="light">${icon('volume',18)} ${tr('Check headphones','耳机试音')}</button>
        <span id="soundlabel" role="status"></span></div>`:''}
      <div class="actions"><button id="begin" class="primary" ${listening?'disabled':''}>${speaking?tr('Allow microphone & check audio','允许使用麦克风并试音'):tr('Start test','开始考试')} ${icon('right',18)}</button></div>
    </div>`,'instructions',true);
    const cancel=()=>{nativeCall('stopSpeech').catch(()=>{});previous?showResult(previous):home()};
    $('#cancel').onclick=cancel;$('#brand').onclick=cancel;
    $('#lang').onclick=()=>{
      if(webSound)nativeCall('stopSpeech').catch(()=>{});
      prefs.lang=prefs.lang==='zh'?'en':'zh';save();instructions(skill,previous,true);
    };
    if(listening){
      const volume=$('#sound-volume'),button=$('#soundcheck'),status=$('#soundlabel');
      const voiceHelp=tr('Could not use a local English voice. Install one or check audio access, then retry. You can also import recordings.',
        '浏览器无法使用本地英语语音。请安装英语语音或检查声音权限，再次试音。也可导入含录音的试卷。');
      const audioHelp=tr('Sound check failed. Allow audio in this tab, check your headphones and retry.',
        '试音未完成。请允许此标签页播放声音，检查耳机后重试。');
      let loading,problem='';
      const update=()=>{
        if(stamp!==version)return;
        $('#begin').disabled=!(ready&&heard);
        if(volume?.value==='0')status.textContent=tr('OIRP is muted. Raise the test volume, then check again.','考试声音已静音。请提高上方考试音量后重新试音。');
        else if(problem)status.textContent=problem;
        else if(!ready)status.textContent=needsVoice?tr('Checking for a local English voice…','正在检查本地英语语音…'):tr('Checking the four audio files…','正在检查四段音轨…');
        else if(button.disabled)status.textContent=tr('Playing the sample…','正在播放试音材料…');
        else if(heard)status.textContent=webSound?tr('Start only if you heard the sample clearly. Otherwise check your headphones and retry.','听清试音后再开始。若未听清，请检查耳机后重新试音。'):tr('Ready. The test audio will play when you start.','试音完成，开始考试后播放正式音轨。');
        else status.textContent=tr('Play the sample to check your sound.','请先播放试音材料。');
      };
      const load=()=>{
        if(loading)return loading;
        problem='';update();
        loading=Exam.loadTracks(source).then(list=>{
          if(stamp!==version)return;
          Session.create(skill,m,list.map(t=>t.duration));tracks=list;ready=true;
        }).catch(e=>{
          problem=needsVoice?voiceHelp:LocalText.error(e,tr);
        }).finally(()=>{loading=null;update()});
        return loading;
      };
      load();
      if(volume)volume.oninput=()=>{prefs.volume=+volume.value/100;heard=false;update()};
      button.onclick=async()=>{
        if(button.disabled||stamp!==version)return;
        heard=false;button.disabled=true;problem='';
        if(volume)volume.disabled=true;
        update();
        try{
          if(volume?.value==='0')return;
          if(!ready)await load();
          if(!ready||stamp!==version)return;
          const level=prefs.volume??.8;
          if(webSound&&!needsVoice){
            heard=await nativeCall('checkTone',{volume:level})===true;
            if(!heard)problem=audioHelp;
          }else{
            const params={text:'This is the headphone check. Adjust your volume until you hear these words clearly.'};
            if(needsVoice)params.sample={voice:tracks[0].firstVoice,volume:level};
            const success=await nativeCall('speak',params);
            if(success===false||(needsVoice&&success!==true))throw Error('Sound check failed.');
            heard=true;
          }
        }catch{
          if(stamp!==version)return;
          if(webSound){
            problem=needsVoice?voiceHelp:audioHelp;
            if(needsVoice)ready=false; // Rebuild the cast on the next user gesture.
          }else{
            try{
              const ac=new AudioContext(),osc=ac.createOscillator(),gain=ac.createGain();
              gain.gain.value=0.075;osc.frequency.value=520;osc.connect(gain).connect(ac.destination);osc.start();
              osc.stop(ac.currentTime+0.7);osc.onended=()=>ac.close();heard=true;
            }catch{problem=audioHelp}
          }
        }finally{
          if(stamp===version){
            button.disabled=false;
            if(volume)volume.disabled=false;
            update();
            if(!heard&&document.activeElement===document.body)button.focus({preventScroll:true});
          }
        }
      };
    }
    $('#begin').onclick=async e=>{
      if(!ready||!heard||stamp!==version)return;
      e.currentTarget.disabled=true;
      if(speaking){++version;openSpeaking(previous);return}
      const s=Session.create(skill,m,tracks.map(a=>a.duration));
      Object.assign(s,{skill,paperKey:paperKey(),title:source.title,track:source.track});
      await begin(s,source,listening&&strict);
    };
  }
  async function begin(s,source,awaitPlay=false){
    ++version;
    await nativeCall('setStrict',{value:s.mode==='strict'});
    if(!awaitPlay){state.active=s;await save()}
    window.scrollTo(0,0);
    Exam.start({root,awaitPlay,session:s,paper:source,prefs,tracks,tr,finish:completed,
      save:current=>{state.active=current;save()},
      abandon:()=>{state.active=null;save();home()}});
  }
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
        if(original)source=Core.validate(JSON.parse(original));
      }
      if(source)historySource={paperKey:key,paper:source};
    }
    if(!source)throw Error('The local paper for this attempt is unavailable.');
    const attempt=Session.catchUp(state.active,Math.max(Date.now(),state.active.lastSeen||0));
    if(attempt.status==='complete'){completed(attempt);return}
    if(attempt.mode==='strict'){
      attempt.interruptions.push('App reopened. The original deadline was retained.');
      toast(tr('Resumed at the current test time.','已按原定考试时间恢复进度。'));
    }
    if(attempt.section==='listening')tracks=await Exam.loadTracks(source);
    await begin(attempt,source);
  }
  init().catch(e=>{
    root.innerHTML=`<div class="intro card"><h1>OIRP</h1><p>${h(LocalText.error(e,tr))}</p><button class="light" id="retry">${tr('Retry','重试')}</button> ${state.active?`<button class="light" id="discard">${tr('Discard interrupted attempt','放弃中断的考试')}</button>`:''}</div>`;
    $('#retry').onclick=()=>location.reload();
    if($('#discard'))$('#discard').onclick=async()=>{if(await ask(tr('Discard interrupted attempt?','放弃中断的考试？'),tr('Only this unfinished test will be removed.','仅移除这次未完成的考试。'),tr('Discard','放弃考试'),tr('Cancel','取消'))){state.active=null;await save();home()}};
  });
})();
