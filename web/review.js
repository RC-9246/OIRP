// OIRP · completed attempts only. The native host owns all persistent credentials.
(() => {
  'use strict';
  const {$, $$, h, icon, clock, toast, modal} = UI;
  const slots=['primary','secondary'];
  const names={listening:['Listening','听力'],reading:['Reading','阅读'],writing:['Writing','写作'],speaking:['Speaking','口语']};
  const presets=[
    ['LM Studio','http://127.0.0.1:1234/v1/chat/completions'],
    ['Ollama','http://127.0.0.1:11434/v1/chat/completions']
  ];
  const local = host => ['localhost','127.0.0.1','[::1]'].includes(host);
  const asBand = x => Number.isFinite(x) && x>=0 && x<=9 ? x.toFixed(1) : '—';
  const checked = x => x ? ' checked' : '';
  const memory = new Map();
  // The browser may keep a closed page alive in its back/forward cache.
  window.addEventListener('pagehide',()=>{
    if(!window.oirpWeb)return;
    memory.clear();
    for(const input of $$('[data-rv-profile] [name=secret]'))input.value='';
  });
  function acceptable(endpoint) {
    if (!/^https?:\/\/[!-~]+$/.test(endpoint) || /[\\?#@]/.test(endpoint)) return false;
    try {
      const u=new URL(endpoint);
      // Do not classify nonstandard decimal spellings as loopback.
      return u.href===endpoint && u.port!=='0' && (local(u.hostname)||u.protocol==='https:');
    } catch {return false;}
  }
  function settings({prefs,save,tr:t,done}) {
    const previous = slots.map(slot => prefs.profiles?.find(p=>p.slot===slot));
    const web = !!window.oirpWeb;
    const keyStore = window.oirpWindows ? 'Windows DPAPI' : 'macOS Keychain';
    const profile = (slot,i) => {
      const p=previous[i] || {};
      return `<section data-rv-profile="${slot}">
        <div class="rv-flex">
          <h3>${i?t('Second reviewer','复校模型'):t('Primary reviewer','主评分模型')}</h3>
          <div class="rv-presets">${presets.map(([label],n)=>`<button data-rv-preset="${n}">${label}</button>`).join('')}</div>
        </div>
        <label>${t('Full Chat Completions endpoint','完整 Chat Completions 接口地址')}
          <input type="url" name="endpoint" maxlength="4096" autocomplete="off" spellcheck="false"
            value="${h(p.endpoint || presets[0][1])}" placeholder="https://…/v1/chat/completions">
        </label>
        <div class="rv-pair">
          <label>${t('Model ID','模型 ID')}
            <input name="model" type="text" maxlength="200" placeholder="${t('Name used by the server','服务端使用的模型名')}" autocomplete="off" spellcheck="false" value="${h(p.model)}">
          </label>
          <label>${t('API key · optional','API 密钥 · 可选')}
            <input name="secret" type="password" autocomplete="${web?'off':'new-password'}" spellcheck="false" maxlength="8192" placeholder="${t('No key','无密钥')}">
          </label>
        </div>
        <div class="rv-flex">
          ${web?`<span class="rv-mini">${t('Key held in this tab only','密钥仅保留在当前标签页内存中')}</span>`:
            `<label class="rv-check"><input type="checkbox" name="remember" checked>
              ${t('Save a new key in ','将新密钥保存在 ')}${keyStore}</label>`}
          <button data-rv-clear aria-pressed="false">${t('Clear key','清除密钥')}</button>
        </div>
        <label class="rv-check"><input type="checkbox" name="audio"${checked(p.audio)}>
          ${t('This model accepts WAV input for speaking reviews.','此模型可用 WAV 录音评估口语。')}</label>
        <span class="rv-mini" data-rv-key-status role="status"></span>
      </section>`;
    };
    const dialog=modal(`<div class="rv-config">
      <div class="rv-flex"><h2>${t('AI feedback','AI 评分')}</h2><button data-close aria-label="${t('Close','关闭')}">${icon('close')}</button></div>
      <p>${t('Choose an OpenAI-compatible local server or HTTPS service. Saving these settings sends nothing. You approve every review separately.','可用兼容 OpenAI 的本地服务或 HTTPS 接口。保存设置不会向模型发出请求，每次评分均需单独确认。')}</p>
      <label class="rv-check rv-switch"><input type="checkbox" data-rv-enable${checked(prefs.aiEnabled)}>
        ${t('Enable optional reviews','启用可选评分')}</label>
      <div data-rv-fields>
        ${web?`<p class="rv-note" data-rv-web>${icon('lock',17)}
          ${t('Use your own local model or a short-lived token intended for browsers. Refreshing clears the token. Your chosen endpoint must allow this site through CORS. Only the endpoints you approve receive your answers.',
          '请使用自己的本机模型，或专供浏览器使用的临时令牌。刷新页面后令牌即清除。接口需通过 CORS 允许本站访问，作答只会发往你确认的接口。')}</p>`:''}
        ${profile('primary',0)}
        <label class="rv-check rv-switch"><input type="checkbox" data-rv-double${checked(previous[1])}>
          ${t('Compare two independent reviews','启用第二个模型独立复校')}</label>
        ${profile('secondary',1)}
        <p class="rv-mini">${t('Use the exact API path. Never put keys in the address or model ID. A different URL cannot use a previous key.','请填写完整路径，切勿把密钥填入网址或模型名。更换地址后不会沿用原密钥。')} ${web?'':t('Unsaved keys expire when you quit.','不保存的密钥在退出应用后失效。')}</p>
      </div>
      <div data-rv-off class="rv-note">${icon('lock',17)}${t('Offline mode. You can still check listening and reading, read your essays and replay recordings.','离线模式下仍可批改听读、查看作文与回放本次录音。')}</div>
      <div class="rv-actions">
        <p class="rv-error" data-rv-error role="alert"></p>
        <div class="actions">
          <button class="light" data-close>${t('Cancel','取消')}</button>
          <button class="primary" data-rv-save>${t('Save settings','保存设置')}</button>
        </div>
      </div>
    </div>`,'rv-dialog');
    const get=s=>$(s,dialog);
    const fields=$$('[data-rv-profile]',dialog);
    const enabled=get('[data-rv-enable]'),double=get('[data-rv-double]');
    const refresh=()=>{
      get('[data-rv-fields]').hidden=!enabled.checked;
      get('[data-rv-off]').hidden=enabled.checked;
      fields[1].hidden=!double.checked;
    };
    enabled.onchange=double.onchange=refresh; refresh();
    const cleanup=()=>{
      if(dialog.open&&dialog.contains(fields[0]))return;
      dialog.removeEventListener('close',cleanup);
      for(const node of fields)$('[name=secret]',node).value='';
    };
    dialog.addEventListener('close',cleanup);
    fields.forEach((node,i)=>{
      const slot=slots[i];
      const url=$('[name=endpoint]',node),key=$('[name=secret]',node);
      const clear=$('[data-rv-clear]',node),status=$('[data-rv-key-status]',node);
      function update(){
        const willClear=clear.getAttribute('aria-pressed')==='true';
        const previousKey=!web && previous[i]?.endpoint===url.value.trim() && previous[i]?.useStored;
        const temp=memory.get(slot)?.endpoint===url.value.trim();
        clear.textContent=willClear?t('Undo clear','撤销清除'):t('Clear key','清除密钥');
        status.textContent=willClear?(web?t('Saving clears the token from this tab.','保存后将清除本标签页中的令牌。'):
          t('The stored key will be removed on save.','保存后会删除已存密钥。')):'';
        key.placeholder=willClear?t('Key cleared','已清除'):
          temp?t('In memory · leave blank to keep','仅本次使用，留空保留'):
          previousKey?t('Saved · leave blank to keep','已安全保存，留空保留'):t('No key','无密钥');
      }
      clear.onclick=()=>{
        key.value='';
        clear.setAttribute('aria-pressed',String(clear.getAttribute('aria-pressed')!=='true'));
        update();
      };
      key.oninput=()=>{clear.setAttribute('aria-pressed','false');update();};
      url.oninput=()=>{key.value='';update();};
      for(const b of $$('[data-rv-preset]',node))b.onclick=()=>{
        url.value=presets[Number(b.dataset.rvPreset)][1];url.oninput();
        $('[name=model]',node).focus();
      };
      update();
    });
    const submit=get('[data-rv-save]'),error=get('[data-rv-error]');
    submit.onclick=async()=>{
      if(submit.disabled)return;
      const active=enabled.checked;
      const count=double.checked?2:1;
      const list=[];
      const actions=[];
      const invalid=t('Use a complete HTTPS or loopback URL without credentials or query strings, and enter a model ID.','请填写完整的 HTTPS 或本地回环地址和模型名，网址不得含凭据或查询参数。');
      error.textContent='';
      if(active)for(const [i,node] of fields.slice(0,count).entries()){
        const slot=slots[i],read=name=>$('[name='+name+']',node);
        const endpoint=read('endpoint').value.trim(),model=read('model').value.trim(),key=read('secret').value.trim();
        const clear=$('[data-rv-clear]',node).getAttribute('aria-pressed')==='true';
        const remember=!web && read('remember').checked;
        if(!acceptable(endpoint)||!model||/[\r\n]/.test(model)){
          error.textContent=invalid; return;
        }
        if(key&&(!/^[!-~]+$/.test(key)||endpoint.includes(key)||model.includes(key))){
          error.textContent=t('Check the API key. Keep it separate from the URL and model ID.','请检查密钥，并将它与网址和模型名分开填写。');return;
        }
        if(list.some(p=>p.endpoint.replace(/\/$/,'')===endpoint.replace(/\/$/,'')&&p.model===model)){
          error.textContent=t('Choose a different model or URL for the second review.','复校需要不同的模型或服务地址。');return;
        }
        const profile={slot,endpoint,model,audio:read('audio').checked,useStored:false};
        list.push(profile);actions.push({profile,key,clear,remember});
      }
      // Explicitly requested deletions must work even if the associated reviewer is switched off.
      for(const [i,node] of fields.entries()){
        if((!active||i>=count)&&$('[data-rv-clear]',node).getAttribute('aria-pressed')==='true')
          actions.push({profile:{slot:slots[i],endpoint:previous[i]?.endpoint||presets[0][1]},clear:true});
      }
      const controls=$$('input,button',dialog);
      controls.forEach(c=>c.disabled=true);
      dialog.oncancel=e=>e.preventDefault();
      try{
        for(const {profile,key,clear,remember} of actions){
          const {slot,endpoint}=profile;
          if(web){
            if(clear||memory.get(slot)?.endpoint!==endpoint)memory.delete(slot);
            if(key&&!clear)memory.set(slot,{endpoint,key});
          } else if(clear||key&&remember){
            await nativeCall('keySet',{slot,endpoint,key:clear?'':key});
            memory.delete(slot);
            profile.useStored=!clear;
          } else if(key){
            memory.set(slot,{endpoint,key});
          } else if(memory.get(slot)?.endpoint!==endpoint) {
            memory.delete(slot);
            profile.useStored=!!(await nativeCall('keyHas',{slot,endpoint}));
          }
        }
        if(web){
          for(const slot of slots)if(!list.some(p=>p.slot===slot))memory.delete(slot);
          for(const p of previous)if(p)p.useStored=false;
        }
        if(active)prefs.profiles=list;
        else for(const {profile} of actions){
          const p=previous.find(p=>p?.slot===profile.slot);if(p)p.useStored=false;
        }
        prefs.aiEnabled=active;
        await save();
        // The close event is queued. Refresh synchronously so the next
        // interaction sees the settings that were just committed.
        dialog.close();
        cleanup();
        done?.();
      }catch{
        error.textContent=web?t('Could not save settings in this browser. Check site storage permissions.','浏览器无法保存设置，请检查本站的存储权限。'):
          t('Settings could not be saved. Check local storage or try a session-only key.','设置未能保存。请检查本机安全存储权限，或仅在本次使用密钥。');
      }finally{
        controls.forEach(c=>c.disabled=false);
        dialog.oncancel=null;
      }
    };
    return dialog;
  }

  function consent(input,profiles,t,onSend,replacing=false) {
    const writing=input.type==='writing';
    const options=profiles.map(p=>{
      try{
        if(!acceptable(p.endpoint))throw Error(t('Check this endpoint in settings.','请在设置中核对接口地址。'));
        const preview=Grader.preview(input,p);
        return {p,preview};
      }catch(err){return {p,error:err.message};}
    });
    const body=options.map(({p,preview,error},i)=>{
      const host=preview?new URL(p.endpoint).hostname:'';
      const text=writing?t('Both task prompts, chart data or text, word counts and your two answers. Images are withheld.','两道题目、图表数据或文字、字数和两份作文。图片不会发送。'):
        (preview?.mode==='audio'?t('Interview questions and WAV recordings','口试题目与 WAV 录音')+
          ' · '+preview.clips+t(' clips',' 段')+' · '+(preview.bytes/1048576).toFixed(2)+' MiB'+(input.transcript.trim()?t(' plus your transcript','，另含转写稿'):''):
          t('Interview questions and transcript only. Pronunciation and timed fluency cannot be rated.','只发送口试题目和转写稿，不能评估发音和实际流利度。'));
      return `<section><label class="rv-check"><input type="checkbox" data-rv-recipient="${i}" ${error?'disabled':'checked'}>
        <b>${h(p.model)}</b> <span class="rv-mini">${host?(local(host)?t('Local','本地'):t('Remote','远程')):''}</span></label>
        <code>${h(p.endpoint)}</code>
        ${error?`<p class="rv-error">${h(error)}</p>`:`<p>${text}</p>
          <details><summary>${t('Scoring instructions','评分提示词')}</summary>
            <pre>${h(Grader.prompt(input.type,input.lang,preview.mode))}</pre></details>`}
        </section>`;
    }).join('');
    const d=modal(`<div class="rv-config">
      <h2>${t('Review what will be sent','确认发送内容')}</h2>
      <p>${t('Only selected services receive your work and scoring instructions. They may log requests or charge your account. Choose services you trust.','只有勾选的服务会收到上述科目的材料和评分提示词。服务商可能记录请求并收费，请仅选择可信的服务。')}</p>
      ${body}
      <p class="rv-mini">${t('Quotations and edits are saved and exported with the result. A short answer may be quoted in full.','评分引文和改写将随成绩保存和导出，短答可能被全文引用。')}</p>
      ${replacing?`<p class="rv-error">${t('A successful review will replace your current feedback for this section. An incomplete review cannot replace a saved estimate. Export your results first to keep both.','复评成功后将替换本科目已有的反馈。复评不完整时会保留已有估分。如需保留两份，请先导出成绩。')}</p>`:''}
      <div class="rv-actions"><p class="rv-mini">${t('The estimate is saved with this attempt. No automatic retries.','估分将保存在本次记录中。失败后不会自动重试。')}</p>
      <div class="actions"><button class="light" data-close>${t('Cancel','取消')}</button>
      <button class="primary" data-rv-send>${t('Send for review','发送并评分')}</button></div></div></div>`,'rv-dialog');
    const send=$('[data-rv-send]',d);
    const selected=()=>$$('[data-rv-recipient]:checked:not(:disabled)',d).map(b=>options[Number(b.dataset.rvRecipient)].p);
    const update=()=>{send.disabled=!selected().length;};
    $$('[data-rv-recipient]',d).forEach(b=>b.onchange=update);update();
    send.onclick=()=>{
      const recipients=selected();
      if(send.disabled||!recipients.length)return;
      send.disabled=true;
      d.close();
      onSend(recipients);
    };
  }

  // Deliberate whitelist. Settings, audio, notes and unsaved transcripts stay outside this file.
  function documentFor(record) {
    const {mode,startedAt,title}=record;
    const results=record.results.map(({skill,elapsed,expired,answers={},report})=>{
      const row={skill,elapsed,expired,answers:{}};
      for(const [n,value] of Object.entries(answers)){
        if(!/^(?:[1-9]|[1-3][0-9]|40)$/.test(n))continue;
        if(typeof value==='string')row.answers[n]=value;
        else if(Array.isArray(value))row.answers[n]=value.filter(s=>typeof s==='string');
      }
      if(report){
        const {raw,total,band}=report;
        row.report={raw,total,band,questions:report.questions.map(({n,part,given,expected,correct,blank,explanation})=>
          ({n,part,given,expected,correct,blank,explanation}))};
      }
      return row;
    });
    return JSON.stringify({format:'oirp-result-v1',mode,startedAt,title,results,reviews:record.reviews||{}},
      (k,v)=>/^(?:apiKey|key|base64|endpoint|secret|profiles|clips|recordings|token|authorization)$/i.test(k)?undefined:v,2);
  }

  function objective(entry,partSet,t) {
    const {report}=entry;
    if(!report)return `<p>${t('No answer key is available.','当前没有可用的答案。')}</p>`;
    const prompts=new Map();
    for(const part of partSet||[])for(const group of part.groups){
      for(const item of group.items)prompts.set(item.n,item.prompt||group.title||group.instruction);
    }
    const byPart=new Map();
    for(const q of report.questions) {
      if(!byPart.has(q.part))byPart.set(q.part,[]);
      byPart.get(q.part).push(q);
    }
    const tables=[...byPart].map(([part,questions])=>{
      const rows=questions.map(q=>`<tr data-rv-item="${q.correct?'correct':q.blank?'blank':'missed'}">
        <td class="rv-no">${h(q.n)}</td>
        <td>${h(prompts.get(q.n))}${q.explanation?`<small>${h(q.explanation)}</small>`:''}</td>
        <td>${q.blank?'—':h(q.given)}</td><td>${h(q.expected)}</td>
        <td class="rv-mark">${q.correct?t('Correct','正确'):q.blank?t('Blank','未答'):t('Incorrect','答错')}</td></tr>`).join('');
      return `<details class="rv-part" open>
        <summary>${t('Part ','第 ')}${h(part)}${t('',' 部分')} <span>${questions.filter(q=>q.correct).length} / ${questions.length}</span></summary>
        <table><thead><tr><th scope="col">#</th><th scope="col">${t('Question and evidence','问题与依据')}</th>
          <th scope="col">${t('Your answer','你的答案')}</th><th scope="col">${t('Answer key','参考答案')}</th><th scope="col">${t('Result','结果')}</th>
        </tr></thead><tbody>${rows}</tbody></table></details>`;
    }).join('');
    return `<div class="rv-flex rv-toolbar"><p>${t('Each correct answer earns one point. Band conversions vary by paper.','答对每题得一分。不同试卷的分数换算略有差异。')}</p>
        <label class="rv-check"><input type="checkbox" data-rv-missed>${t('Missed only','只看错题及未答题')}</label>
      </div>${tables}<p data-rv-perfect hidden>${t('All answers correct.','全部回答正确。')}</p>`;
  }

  function essays(entry,tasks,t) {
    return [1,2].map(n=>{
      const response=entry.answers?.[n]||'',count=Core.writingCount(response),task=tasks?.[n-1];
      const chart=task?.chart;
      const figure=!task?.figure?'':task.figure.startsWith('data:image/png;base64,')?
        `<img class="rv-figure" alt="${t('Task diagram','题目插图')}" src="${h(task.figure)}">`:`<pre class="rv-figure">${h(task.figure)}</pre>`;
      const plan=chart?`<table class="rv-chart"><caption>${h(chart.title)} · ${h(chart.unit)}</caption><thead><tr><th></th>
        ${chart.series.map(s=>`<th scope="col">${h(s.name)}</th>`).join('')}</tr></thead><tbody>
        ${chart.labels.map((label,i)=>`<tr><th scope="row">${h(label)}</th>${chart.series.map(s=>`<td>${h(s.values[i])}</td>`).join('')}</tr>`).join('')}
        </tbody></table>`:'';
      return `<article class="rv-essay">
        <div class="rv-flex"><h3>${t('Task ','任务 ')}${n}</h3>
        <span class="rv-count ${count<(n===1?150:250)?'under':''}">${count} ${t('words','词')} · ${n===1?150:250} ${t('minimum','词起')}</span></div>
        ${task?`<details><summary>${t('Task prompt','题目')}</summary><p>${h(task.prompt)}</p>${plan}${figure}</details>`:''}
        <p>${h(response)||t('No response.','未作答。')}</p>
      </article>`;
    }).join('');
  }

  function recordings(clips,transcript,t) {
    const items=clips.map(({prompt,part},i)=>`<div class="rv-clip">
      <div><strong>${t('Clip ','片段 ')}${i+1} · ${t('Part ','第 ')}${h(part)||'—'}${t('',' 部分')}</strong><p>${h(prompt)}</p></div>
      <audio controls preload="none" data-rv-audio="${i}" aria-label="${t('Play clip ','回放片段 ')}${i+1}"></audio>
      <button class="light" data-rv-wav="${i}">${t('Save WAV','导出 WAV')}</button></div>`).join('');
    return `<p class="rv-note">${clips.length?t('Recordings are held in memory for this session. Save any WAV files you want to keep before leaving.','录音仅在本次会话的内存中保留。离开前请将需要保留的片段导出为 WAV。'):
      t('No recordings are available. A transcript supports vocabulary and grammar feedback only.','没有可用录音。仅凭转写稿只能评估词汇与语法。')}</p>
      <label class="rv-transcript">${t('Your transcript · optional','口语转写稿 · 可选')}
        <textarea data-rv-transcript rows="4" maxlength="50000" spellcheck="false" placeholder="${t('Type or paste your own words for a text review. The draft stays in memory until you quit or reload.','可输入或粘贴你说的话，用于文本评分。草稿只保留在内存中，退出或刷新后清除。')}">${h(transcript)}</textarea>
      </label>${items}`;
  }

  // Older attempts store the English event text. Translate exact matches
  // only at render time so a language change never rewrites the history.
  const interruptions=new Map([
    ['App reopened. The original deadline was retained.','重新打开应用后，考试截止时间保持不变。'],
    ['Audio interrupted. Recording timeline continued.','音频中断，播放进度仍按原时间推进。'],
    ['Audio resynchronised after interruption.','音频中断后已按考试进度重新同步。'],
    ['Audio unavailable after reopening. The clock continued.','重新打开应用后无法加载音频，考试继续计时。']
  ]);
  for(let i=1;i<=4;i++){
    const part='第 '+i+' 部分';
    interruptions.set('Playback permission required in Part '+i+'. The clock continued.',part+'需要播放权限，考试继续计时。');
    interruptions.set('Playback gap in Part '+i+'.',part+'的音频有缺失。');
    interruptions.set('Playback stalled in Part '+i+'. The clock continued.',part+'播放卡住，考试继续计时。');
    interruptions.set('Audio paused unexpectedly in Part '+i+'. The clock continued.',part+'意外暂停，考试继续计时。');
    interruptions.set('Audio gap between Part '+i+' and the answer check.',part+'与检查答案阶段之间出现音频中断。');
    for(let j=i+1;j<=4;j++){
      interruptions.set('Audio gap between Part '+i+' and Part '+j+'.',part+'与第 '+j+' 部分之间出现音频中断。');
    }
  }

  // UI state belongs to this in-memory attempt only. Never include draft
  // transcripts, request callbacks or the active tab in saved/exported data.
  const sessions=new WeakMap();
  // Keep the unsaved report in the current session. Expose only its state
  // to the results list, never the tentative score or evidence.
  const needsSave=(record,skill)=>!!sessions.get(record)?.updates.get(skill)?.retry;
  function show({root,record,paper,prefs,save,saveReview,tr:t,back,clips=[],startSpeaking,onReviewChange}) {
    const results=record.results;
    clips=Array.isArray(clips)?clips:[];
    if(!sessions.has(record))sessions.set(record,{selected:results[0]?.skill,transcript:'',busy:new Map(),updates:new Map()});
    const session=sessions.get(record),busy=session.busy,scores=new Map();
    let {selected}=session;
    for(const row of results){
      if(!row.report && ['listening','reading'].includes(row.skill) && paper?.[row.skill]){
        row.report=Core.score(paper[row.skill],row.answers,row.skill,paper.track);
      }
    }
    const page=document.createElement('div');
    page.className='rv';
    root.replaceChildren(page);
    const get=s=>$(s,page);
    const saveFile=async payload=>{
      try{
        if(await nativeCall('export',payload))toast(window.oirpWeb?
          t('Download requested. Check your browser’s downloads.','已请求下载，请查看浏览器的下载列表。'):
          t('Saved locally.','文件已保存到本地。'));
      }
      catch{toast(t('Could not export this file. Try another location.','导出失败，请尝试其他保存位置。'));}
    };
    function header(){
      scores.clear();
      for(const row of results){
        scores.set(row.skill,row.report?.band ?? record.reviews?.[row.skill]?.estimate);
      }
      const all=Object.keys(names).map(k=>scores.get(k));
      const overall=all.every(n=>asBand(n)!=='—') ? Math.round(all.reduce((a,b)=>a+b,0)/2)/2 : null;
      const cards=results.map(({skill,report,elapsed,answers})=>{
        const score=scores.get(skill);
        const meta=report?`${report.raw} / ${report.total} ${t('correct','题正确')}`:
          skill==='writing'?`${Core.writingCount(answers?.[1])} + ${Core.writingCount(answers?.[2])} ${t('words','词')}`:
          `${clock(Number(elapsed)||0)} · ${clips.length} ${t('clips','段录音')}`;
        return `<button data-rv-skill="${h(skill)}" aria-pressed="${selected===skill}">
          <span>${icon(skill,18)} ${t(...names[skill])}</span>
          <strong>${asBand(score)}</strong><small>${meta}</small>
          ${needsSave(record,skill)?`<small data-rv-unsaved role="status">${t('New review not saved','新评分未保存')}</small>`:''}
        </button>`;
      }).join('');
      const alert=record.interruptions?.length?`<p class="rv-error">${t('Interruptions during this attempt may affect the result.','本次模拟曾中断，结果可能受到影响。')} ${record.interruptions.map(x=>h(t(x,interruptions.get(x)??x))).join(' · ')}</p>`:'';
      const speak=typeof startSpeaking==='function'&&!scores.has('speaking');
      get('[data-rv-summary]').innerHTML=`<div class="rv-flex rv-top">
        <div>${overall===null?`<strong>${t('Practice estimates','练习估分')}</strong>`:
          `<strong data-rv-overall>${t('Overall estimate','总分估算')} · ${asBand(overall)}</strong>`}
          <p>${t('Unofficial results. A dash means no reliable band is available.','非官方结果。横线表示尚无可靠的估分。')}</p>
        </div>
        <div class="rv-group">
          ${speak?`<button class="primary" data-rv-speak>${icon('speaking',17)} ${t('Take Speaking','继续口试')}</button>`:''}
          <button class="light" data-rv-export title="${t('Answers and estimates only. No audio or settings.','仅含答案和估分，不包括录音和设置。')}">${t('Export JSON','导出 JSON')}</button>
        </div>
      </div>${alert}<div class="rv-skills">${cards}</div>`;
      for(const b of $$('[data-rv-skill]',page))b.onclick=()=>{
        if(selected===b.dataset.rvSkill)return;
        session.selected=selected=b.dataset.rvSkill;
        header();section();
      };
      get('[data-rv-export]').onclick=()=>saveFile({name:'OIRP-results.json',data:documentFor(record),base64:false});
      if(speak)get('[data-rv-speak]').onclick=()=>startSpeaking();
    }
    const openSettings=()=>settings({prefs,save,tr:t,done:()=>{
      // Keep the current skill, transcript draft and objective filters intact.
      if(page.parentNode===root && (selected==='writing'||selected==='speaking'))section();
    }});
    // Reopening a result while a provider is working must not allow a
    // duplicate submission. Notify the latest mounted view when it completes.
    function refresh(skill){
      if(page.isConnected&&page.parentNode===root){header();if(selected===skill)section();}
    }
    for(const skill of busy.keys())busy.set(skill,refresh);
    function finishUpdate(skill){
      const update=busy.get(skill);
      busy.delete(skill);
      update?.(skill);
      onReviewChange?.(record);
    }
    async function storeFeedback(skill,feedback,current){
      if(!current()){session.updates.set(skill,'changed');return}
      const original=session.transcript;
      let saved=false;
      try{saved=await saveReview(record,skill,feedback,current)}catch{/* Retry locally below. */}
      if(!saved){
        session.updates.set(skill,current()?{feedback,retry:current}:'changed');
        return;
      }
      session.updates.delete(skill);
      if(skill==='speaking')session.older=original!==session.transcript;
    }
    function askForReview(row,input){
      const skill=row.skill,prior=record.reviews?.[skill],key=record.paperKey;
      const current=()=>record.paperKey===key&&record.results.includes(row)&&record.reviews?.[skill]===prior&&
        (skill==='speaking'?input.transcript===session.transcript:
          input.answers.every((answer,i)=>answer===(row.answers?.[i+1]||'')));
      const profiles=prefs.aiEnabled?prefs.profiles?.filter(p=>slots.includes(p.slot)):[];
      if(!profiles?.length)return openSettings();
      consent(input,profiles,t,async recipients=>{
        if(busy.has(skill)||!prefs.aiEnabled||!page.isConnected||page.parentNode!==root||selected!==skill)return;
        if(!current()){session.updates.set(skill,'changed');refresh(skill);return}
        session.updates.delete(skill);
        busy.set(skill,refresh);
        if(selected===skill)section();
        try{
          const chosen=recipients.map(({slot,model,endpoint,audio,useStored})=>{
            const tmp=memory.get(slot),key=tmp?.endpoint===endpoint?tmp.key:undefined;
            return {slot,model,endpoint,audio,useStored:!window.oirpWeb&&useStored,...(key?{key}:{})};
          });
          const feedback=await Grader.grade(input,chosen,nativeCall);
          if(!current()){session.updates.set(skill,'changed');return}
          const usable=r=>!r.error&&r.tasks?.some(task=>Object.values(task.criteria||{}).some(c=>Number.isFinite(c.band)&&c.evidence));
          // A failed provider, a disagreement or missing citations must not
          // remove a saved band. The new evidence is for this view only.
          if(prior&&((Number.isFinite(prior.estimate)&&!Number.isFinite(feedback.estimate))||
            (prior.reviews?.some(r=>!r.error)&&!feedback.reviews.every(usable)))){
            session.updates.set(skill,{feedback});
            return;
          }
          await storeFeedback(skill,feedback,current);
        }catch(error){
          toast(t('Review unavailable.','暂时无法评分。'));
        }finally{
          finishUpdate(skill);
        }
      },!!record.reviews?.[skill]);
    }
    function section(){
      const row=results.find(r=>r.skill===selected);
      const body=get('[data-rv-body]');
      if(!row)return;
      $$('audio',body).forEach(el=>{if(!el.paused)el.pause();});
      if(row.skill==='reading'||row.skill==='listening'){
        body.innerHTML=objective(row,paper?.[row.skill],t);
        const missed=get('[data-rv-missed]');
        if(missed)missed.onchange=()=>{
          for(const el of $$('[data-rv-item="correct"]',body))el.hidden=missed.checked;
          for(const block of $$('.rv-part',body))block.hidden=!$('[data-rv-item]:not([hidden])',block);
          get('[data-rv-perfect]').hidden=!!$('.rv-part:not([hidden])',body);
        };
        return;
      }
      const writing=row.skill==='writing',feedback=record.reviews?.[row.skill];
      const unavailable=!paper?.[row.skill];
      const configured=prefs.aiEnabled&&prefs.profiles?.length;
      const pending=busy.has(row.skill);
      const manual=globalThis.ManualReview&&globalThis.ManualGrades;
      const update=session.updates.get(row.skill);
      const changed=writing?t('The answers changed. Request a new review for the current answers.','作答已更改，请用当前作答重新申请评分。'):
        t('The transcript changed. Request a new review for the current text.','转写稿已更改，请用当前文本重新申请评分。');
      body.innerHTML=`<div class="rv-flex rv-toolbar">
        <div><h3>${t('AI feedback','AI 评分')}</h3><p>${unavailable?t('The original paper is no longer available.','未找到本次作答对应的原试卷。'):
          pending?t('Waiting for the selected reviewers…','正在等待模型返回结果…'):
          !configured&&manual?t('API off. You can still copy a prompt and import feedback.','API 未启用。仍可复制提示词并导入评分。'):
          !configured?t('Off. Your answers stay on this device.','未启用。作答保留在本机。'):
          writing?t('Task 2 carries twice the weight of Task 1.','任务 2 的权重是任务 1 的两倍。'):
          t('Pronunciation and timed fluency require an audio model and recordings.','发音与实际流利度评分需要录音和音频模型。')}</p></div>
        <div class="rv-group">
          <button class="light" data-rv-config>${icon('adjust',17)} ${t('Settings','设置')}</button>
          ${manual?`<button class="${configured?'light':'primary'}" data-rv-manual ${unavailable||pending?'disabled':''}>
            ${icon('note',17)} ${t('Manual review · no key','手动评分 · 免密钥')}</button>`:''}
          <button class="${configured||!manual?'primary':'light'}" data-rv-grade ${unavailable||pending?'disabled':''}>${icon('spark',17)}
            ${configured?t('Request review','申请评分'):manual?t('Set up API','配置 API'):t('Set up AI','配置 AI')}</button>
        </div>
      </div>
      ${!writing&&feedback?`<p data-rv-older role="status" class="rv-error" ${session.older?'':'hidden'}>${t('The saved feedback predates this transcript edit.','下方反馈来自编辑转写稿之前的评分。')}</p>`:''}
      ${update?`<div data-rv-update><p class="rv-error" role="status">${update==='changed'?changed:update.retry?
        t('Not saved. This review is available in this session only. Retry saving without sending another request.','本次复评未保存，仅在本次会话中可见。请重试本地保存，无需重新发送请求。'):
        t('The new review was incomplete. The previous review is shown and remains saved.','本次复评不完整，已保留并显示上次评分。')}</p>
        ${update.retry?`<button class="light" data-rv-retry-save ${pending?'disabled':''}>${t('Retry local save','重试本地保存')}</button>`:''}
        ${update==='changed'?'':`<details ${update.retry?'open':''}><summary>${t('Inspect the unsaved review','查看未保存的复评反馈')}</summary>${Grader.render({...update.feedback,lang:prefs.lang})}</details>`}</div>`:''}
      ${feedback?Grader.render({...feedback,lang:prefs.lang}):''}
      ${writing?essays(row,paper?.writing,t):recordings(clips,session.transcript,t)}`;
      get('[data-rv-config]').onclick=openSettings;
      if(update?.retry)get('[data-rv-retry-save]').onclick=async()=>{
        const skill=row.skill;
        if(busy.has(skill)||session.updates.get(skill)!==update||!page.isConnected||selected!==skill)return;
        busy.set(skill,refresh);section();
        try{await storeFeedback(skill,update.feedback,update.retry)}
        finally{finishUpdate(skill)}
      };
      const input=()=>writing?{type:'writing',lang:prefs.lang,track:paper.track,prompts:paper.writing,
        answers:[row.answers?.[1]||'',row.answers?.[2]||'']}:
        {type:'speaking',lang:prefs.lang,track:paper.track,prompts:paper.speaking,clips,transcript:session.transcript};
      get('[data-rv-grade]').onclick=()=>{
        if(!unavailable&&!busy.has(row.skill))askForReview(row,input());
      };
      function editTranscript(value){
        if(session.transcript===value)return;
        session.transcript=value;
        if(feedback){session.older=true;get('[data-rv-older]').hidden=false}
        session.updates.delete('speaking');get('[data-rv-update]')?.remove();
        get('[data-rv-skill=speaking] [data-rv-unsaved]')?.remove();
      }
      if(manual)get('[data-rv-manual]').onclick=()=>{
        const skill=row.skill;
        const matches=()=>page.isConnected&&page.parentNode===root&&selected===skill&&
          record.results.includes(row)&&record.reviews?.[skill]===feedback;
        const current=()=>matches()&&!busy.has(skill);
        if(unavailable||!current())return;
        ManualReview.open({
          // Older saved papers may predate paperKey. The request also binds
          // the original prompts, exact responses and attempt identifier.
          input,tr:t,attemptId:record.startedAt??record.id,paperKey:record.paperKey??paper.id??'legacy',
          current,hasPrior:!!feedback,hasEstimate:Number.isFinite(feedback?.estimate),
          onTranscript:value=>{
            editTranscript(value);
            get('[data-rv-transcript]').value=value;
          },
          apply:async report=>{
            if(!current())return false;
            busy.set(skill,refresh);
            try{
              if(!await saveReview(record,skill,report,matches))return false;
              session.updates.delete(skill);
              if(!writing)session.older=false;
              return true;
            }catch{return false}
            finally{finishUpdate(skill)}
          }
        });
      };
      if(!writing){
        const field=get('[data-rv-transcript]');
        field.readOnly=pending;
        field.oninput=()=>{if(field.isConnected&&field===get('[data-rv-transcript]'))editTranscript(field.value)};
        for(const audio of $$('[data-rv-audio]',body)){
          const clip=clips[Number(audio.dataset.rvAudio)];
          if(clip.base64)audio.src='data:audio/wav;base64,'+clip.base64;
          audio.onplay=()=>$$('audio',body).forEach(other=>{if(other!==audio&&!other.paused)other.pause();});
        }
        for(const btn of $$('[data-rv-wav]',body))btn.onclick=()=>{
          const index=Number(btn.dataset.rvWav);
          saveFile({name:'OIRP-clip-'+(index+1)+'.wav',data:clips[index].base64,base64:true});
        };
      }
    }
    page.innerHTML='<div data-rv-summary></div><section data-rv-body></section>';
    header();section();
    return openSettings;
  }
  globalThis.Review=Object.freeze({settings,show,needsSave});
})();
