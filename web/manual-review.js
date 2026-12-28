// The manual workflow receives only the selected skill. Credentials, API settings,
// other attempts and unrelated answers are deliberately outside this module.
(() => {
  'use strict';
  const {$,$$,h,icon,modal}=UI;
  const limit=256*1024;
  class LocalIssue extends Error {}

  // OIRP records PCM16. Read the chunks instead of assuming a 44-byte header
  // (AVAudioRecorder may add metadata). Preserve every frame, including silence.
  function interview(recordings,wavs) {
    let rate=0,channels=0,size=0;
    const frames=[];
    for(const rec of recordings){
      const data=atob(wavs[rec.position-1]);
      const u16=i=>data.charCodeAt(i)+256*data.charCodeAt(i+1);
      const u32=i=>u16(i)+65536*u16(i+2);
      if(data.length!==rec.bytes||data.slice(0,4)!=='RIFF'||data.slice(8,12)!=='WAVE')throw Error();
      let hz=0,count=0,pcm;
      for(let i=12;i+8<=data.length;){
        const type=data.slice(i,i+4),n=u32(i+4);
        i+=8;
        if(i+n>data.length)throw Error();
        if(type==='fmt '&&n>=16){
          if(u16(i+14)!==16||!(u16(i)===1||u16(i)===65534&&n>=40&&u16(i+24)===1))throw Error();
          count=u16(i+2);hz=u32(i+4);
        }else if(type==='data'){pcm=data.slice(i,i+n);break;}
        i+=n+n%2;
      }
      if(!pcm||![1,2].includes(count)||hz<8000||hz>96000||pcm.length%(count*2)||
          (rate&&(hz!==rate||channels!==count))||Math.abs(rec.offset-size/(hz*count*2))>0.00001)throw Error();
      rate=hz;channels=count;size+=pcm.length;
      frames.push(pcm);
    }
    if(!size||size>40500000)throw Error();
    const u16=n=>String.fromCharCode(n&255,(n>>>8)&255);
    const u32=n=>u16(n)+u16(n>>>16);
    const header='RIFF'+u32(36+size)+'WAVEfmt '+u32(16)+u16(1)+u16(channels)+u32(rate)+
      u32(rate*channels*2)+u16(channels*2)+u16(16)+'data'+u32(size);
    return btoa(header+frames.join(''));
  }

  function open({input,tr:t,attemptId,paperKey,current,hasPrior,hasEstimate,onTranscript,apply}){
    const first=input(),speaking=first.type==='speaking',lang=first.lang==='zh'?'zh':'en';
    const explain=e=>e instanceof LocalIssue?e.message:
      globalThis.LocalText?.error(e,t)||e?.message||t('Check the selected file and try again.','请检查所选文件并重试。');
    const hasAudio=speaking&&first.clips.some(c=>c?.base64);
    const skill=speaking?t('Speaking','口语'):t('Writing','写作');
    const d=modal(`<div class="rv-config mr" data-mr-pane>
      <div class="rv-flex"><h2 id="mr-title">${skill} · ${t('Manual AI review','手动 AI 评分')}</h2>
        <button data-close aria-label="${t('Close','关闭')}">${icon('close')}</button></div>
      <p class="rv-note">${icon('lock',18)}${t('No API key needed. OIRP uploads nothing. Only share your work with a service you trust.',
        '无需 API 密钥。OIRP 不会上传内容。请只将有权分享的材料交给可信的服务。')}</p>
      <section><h3><span>1</span>${t('Copy a prompt for your AI','复制提示词给你的 AI')}</h3>
      ${speaking?`<div class="mr-modes" role="group" aria-label="${t('Review material','评分材料')}">
        <button data-mr-mode="text" aria-pressed="true">${t('Transcript only','仅转写稿')}</button>
        <button data-mr-mode="audio" aria-pressed="false" ${hasAudio?'':'disabled'}>${t('With recordings','使用录音')}</button></div>
        <p data-mr-hint></p>
        <label class="rv-check" hidden data-mr-optin><input type="checkbox" data-mr-include>${t('Include my transcript as well','同时附上转写稿')}</label>
        <p class="rv-mini" hidden data-mr-quote>${t('Every audio quote must also match this transcript. Leave it out if it is approximate.',
          '录音引语也须与转写稿一致。转写不准确时请取消勾选。')}</p>
        <label data-mr-words>${t('Transcript for this attempt','本次口试的转写稿')}
          <textarea data-mr-transcript rows="3" maxlength="50000" spellcheck="false"
            placeholder="${t('Paste your own words here. This draft stays in memory only.','请粘贴本人作答。转写稿只保留在内存中。')}"></textarea></label>`:
        `<p>${t('Includes both tasks, chart data or text, your two answers and the scoring criteria. Images are omitted. Task 2 counts twice.',
          '包含两道题、图表数据或文字、两份作答及评分标准。图片不随提示词导出。任务 2 权重为任务 1 的两倍。')}</p>`}
      <div class="rv-group mr-copy">
        <button class="primary" lang="en" data-mr-copy="en" disabled>Copy English prompt</button>
        <button class="light" lang="zh-CN" data-mr-copy="zh" disabled>复制中文提示词</button>
      </div>
      <div data-mr-audio hidden></div>
      <details data-mr-options><summary>${t('Preview and download files','预览与下载文件')}</summary>
        <div class="rv-flex"><label>${t('Prompt language','提示词语言')}
          <select data-mr-lang><option value="en">English</option><option value="zh">简体中文</option></select></label>
          <div class="rv-group">
            <button data-mr-download="txt" disabled>${t('Prompt .txt','提示词 .txt')}</button>
            <button data-mr-download="json" disabled>${t('Request .json','评分请求 .json')}</button>
          </div>
        </div>
        <textarea data-mr-preview aria-label="${t('Full prompt','完整提示词')}" readonly rows="5" spellcheck="false"></textarea>
        <div class="rv-group">
          <button data-mr-download="example" disabled>${t('Response template v1','评分模板 v1')}</button>
          <button data-mr-download="schema">${t('Response schema v1','评分格式规范 v1')}</button>
        </div>
        <p class="rv-mini">${t('The template is a blank example. The request contains your answers. Audio is always saved separately.',
          '模板是未评分的示例。评分请求包含本人作答。音频始终另存为 WAV 文件。')}</p>
      </details>
      <p data-mr-status role="status" aria-live="polite"></p>
      </section>
      <section><div class="rv-flex"><h3><span>2</span>${t('Check the AI response','校验 AI 评分')}</h3>
        <button class="light" data-mr-choose>${icon('upload',16)}${t('Open JSON file','打开 JSON 文件')}</button>
        <input hidden type="file" data-mr-file accept=".json,application/json"></div>
        <p id="mr-instructions">${t('Paste the JSON returned for this prompt or open a file up to 256 KiB. OIRP checks the answer match and calculates the estimate locally.',
          '粘贴对应提示词返回的 JSON，或打开不超过 256 KiB 的文件。OIRP 会在本地匹配作答并计算估分。')}</p>
        <textarea data-mr-result rows="4" maxlength="${limit+1}" aria-label="${t('AI response JSON','AI 返回的 JSON')}" aria-describedby="mr-instructions mr-error"
          placeholder='{"format":"oirp-review","version":1,…}' spellcheck="false" autocomplete="off"></textarea>
        <p id="mr-error" class="rv-error" data-mr-error role="alert"></p>
        <div data-mr-summary hidden></div>
        <div class="rv-flex mr-bottom"><span class="rv-mini">${t('Unofficial practice estimate','仅供练习，非官方估分')}</span>
          <div class="rv-group"><button class="light" data-mr-cancel>${t('Cancel','取消')}</button>
            <button class="primary" data-mr-check disabled>${t('Check JSON','校验 JSON')}</button>
            <button class="primary" data-mr-apply aria-describedby="mr-estimate" hidden>${hasPrior?t('Replace feedback','替换原评分'):t('Save feedback','保存评分')}</button></div>
        </div>
      </section>
    </div>`,'rv-dialog mr-dialog');
    const pane=$('[data-mr-pane]',d),get=s=>$(s,pane),all=s=>$$(s,pane);
    const transcript=get('[data-mr-transcript]'),include=get('[data-mr-include]'),preview=get('[data-mr-preview]');
    const result=get('[data-mr-result]'),file=get('[data-mr-file]'),summary=get('[data-mr-summary]');
    const check=get('[data-mr-check]'),save=get('[data-mr-apply]'),choose=get('[data-mr-choose]');
    const status=get('[data-mr-status]'),problem=get('[data-mr-error]'),language=get('[data-mr-lang]');
    d.setAttribute('aria-labelledby','mr-title');
    let mode='text',packet=null,wavs=[],timer,revision=0,edits=0,checked=null,saving=false;
    const mounted=()=>d.open&&d.contains(pane);
    const live=()=>mounted()&&current();
    const cleanup=()=>{
      // showModal can run before a previous dialog's close event is dispatched.
      if(mounted())return;
      clearTimeout(timer);revision++;edits++;packet=null;wavs=[];checked=null;
      if(d.contains(pane))pane.remove();
      if(!d.querySelector('[data-mr-pane]')&&d.getAttribute('aria-labelledby')==='mr-title')d.removeAttribute('aria-labelledby');
      d.removeEventListener('close',cleanup);
    };
    d.addEventListener('close',cleanup);
    get('[data-mr-cancel]').onclick=()=>d.close();
    function message(text,error=false){
      status.textContent=text;
      status.className=error?'rv-error':'rv-mini';
    }
    function error(text=''){
      problem.textContent=text;
      result.setAttribute('aria-invalid',text?'true':'false');
    }
    function reset(){
      edits++;
      checked=null;
      error();
      summary.hidden=true;summary.replaceChildren();
      save.hidden=true;check.hidden=false;
      check.disabled=!packet||!result.value.trim();
    }
    function showPrompt(){
      for(const btn of all('[data-mr-copy]'))btn.className=btn.dataset.mrCopy===language.value?'primary':'light';
      preview.lang=language.value;
      preview.value=packet?ManualGrades.prompt(packet,language.value):'';
    }
    language.value=lang;
    language.onchange=showPrompt;
    function material(){
      const data=input();
      if(!speaking)return data;
      // Explicit audio opt-in. A typed transcript is excluded from audio packets
      // unless the user asks for both. Text review never receives audio.
      return {...data,clips:mode==='audio'?data.clips:[],
        transcript:mode==='text'||include.checked?data.transcript:''};
    }
    const prepare=data=>ManualGrades.prepare(data,{lang,mode,attemptId,paperKey});
    function showAudio(){
      const box=get('[data-mr-audio]');
      box.hidden=!packet?.recordings?.length;
      box.replaceChildren();
      if(box.hidden)return;
      box.innerHTML=`<div class="rv-group">
        <button class="light" data-mr-wav="all">${t('Save interview WAV','导出整场 WAV')}</button>
        <span class="rv-mini">${packet.recordings.length} ${t('clips in order','段录音，按顺序合并')}</span>
        </div><details><summary>${t('Save individual clips','单独导出片段')}</summary><div class="rv-group">
        ${packet.recordings.map(r=>`<button class="light" data-mr-wav="${Number(r.position)}" title="${h(r.prompt)}">
          ${t('Clip ','片段 ')}${Number(r.position)} · ${Number(r.seconds).toFixed(1)}s${r.clip===null?t(' · quiet',' · 静音'):''}</button>`).join('')}
        </div></details>`;
      for(const btn of all('[data-mr-wav]'))btn.onclick=()=>download(btn,()=>{
        const pos=btn.dataset.mrWav;
        if(pos==='all')return {name:'OIRP-interview.wav',data:interview(packet.recordings,wavs),base64:true};
        const rec=packet.recordings.find(r=>r.position===Number(pos));
        return {name:rec.file,data:wavs[rec.position-1],base64:true};
      });
    }
    function refresh(delay=0){
      const id=++revision;
      clearTimeout(timer);
      packet=null;wavs=[];
      showAudio();showPrompt();reset();
      const actions=all('[data-mr-copy],[data-mr-download]:not([data-mr-download="schema"])');
      for(const btn of actions)btn.disabled=true;
      if(speaking){
        const audio=mode==='audio';
        for(const b of all('[data-mr-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mrMode===mode));
        get('[data-mr-optin]').hidden=!audio;
        get('[data-mr-quote]').hidden=!audio||!include.checked;
        get('[data-mr-words]').hidden=audio&&!include.checked;
        get('[data-mr-hint]').textContent=audio?
          t('The prompt includes questions and clip timings. Attach the full WAV or all clips separately to an AI that can hear them. Import before leaving this session.',
            '提示词包含题目和片段时间。请另将整场 WAV 或全部片段交给可听取音频的 AI，并在离开本次会话前导入评分。'):
          t('Questions and transcript only. Vocabulary and grammar can be reviewed. Fluency, pronunciation and the overall band require recordings.',
            '仅含题目和转写稿，只能评估词汇和语法。流利度、发音及总分需要录音。')+
            (hasAudio?'':t(' No recordings remain for this attempt.',' 本次作答暂无可用录音。'));
        if((!audio||include.checked)&&!transcript.value.trim()){
          message(t('Add a transcript to prepare the prompt.','请填写转写稿以生成提示词。'));return;
        }
      }
      message(t('Preparing locally…','正在本地准备…'));
      const build=async()=>{
        if(!live()||id!==revision)return;
        const data=material();
        try{
          const next=await prepare(data);
          if(!live()||id!==revision)return;
          packet=next;wavs=data.clips?.map(c=>c?.base64)||[];
          showPrompt();showAudio();
          for(const btn of actions)btn.disabled=false;
          check.disabled=!result.value.trim();
          message('');
        }catch(e){
          if(live()&&id===revision)message(explain(e),true);
        }
      };
      if(delay)timer=setTimeout(build,delay);else build();
    }
    if(speaking){
      transcript.value=first.transcript;
      transcript.oninput=()=>{
        if(!live()||saving)return;
        onTranscript(transcript.value);
        refresh(120);
      };
      include.onchange=()=>{if(live()&&!saving)refresh();};
      for(const b of all('[data-mr-mode]'))b.onclick=()=>{
        if(!live()||saving||b.dataset.mrMode===mode)return;
        mode=b.dataset.mrMode;refresh();
      };
    }

    for(const btn of all('[data-mr-copy]'))btn.onclick=async()=>{
      if(!live()||!packet||saving)return;
      const id=revision;
      language.value=btn.dataset.mrCopy;
      showPrompt();
      const text=preview.value;
      let copied=false;
      try{
        // Start within the click to retain user activation in Safari/WebView.
        await navigator.clipboard.writeText(text);
        copied=true;
      }catch{
        if(!live()||id!==revision||preview.value!==text)return;
        const options=get('[data-mr-options]'),open=options.open;
        options.open=true;preview.focus();preview.select();
        try{copied=document.execCommand('copy')===true;}catch{/* Leave the prompt selected. */}
        if(copied){options.open=open;btn.focus();}
      }
      if(live()&&id===revision&&preview.value===text)message(copied?
        mode==='audio'?t('Prompt copied. Attach the WAV separately.','已复制提示词，请另附 WAV 文件。'):
        t('Prompt and answers copied. Paste into your AI.','提示词与作答已复制，请粘贴到自己的 AI。'):
        t('Clipboard unavailable. Use ⌘C or Ctrl+C to copy the selected prompt.','剪贴板不可用。请按 ⌘C 或 Ctrl+C 复制选中的提示词。'),!copied);
    };

    async function download(btn,make){
      if(!live()||saving||btn.disabled)return;
      const id=revision;
      btn.disabled=true;
      try{
        const payload=make();
        const success=await nativeCall(payload.base64?'export':'exportPaper',payload);
        if(live()&&id===revision)message(!success?t('Export cancelled.','已取消导出。'):window.oirpWeb?
          t('Download requested. Check your browser’s downloads.','已请求下载，请查看浏览器下载列表。'):
          t('Saved locally.','已保存到本机。'));
      }catch{
        if(live()&&id===revision)message(btn.dataset.mrWav==='all'?
          t('Could not save one WAV. Try saving the individual clips.','无法导出整场 WAV，请尝试逐段导出。'):
          t('Export failed. Try a different location.','导出失败，请尝试其他保存位置。'),true);
      }finally{
        if(mounted()&&(id===revision||btn.dataset.mrDownload==='schema'))btn.disabled=false;
      }
    }
    for(const btn of all('[data-mr-download]'))btn.onclick=()=>download(btn,()=>{
      const kind=btn.dataset.mrDownload;
      const json=(name,value)=>({name:'OIRP-'+name+'.json',data:JSON.stringify(value,null,2)});
      if(kind==='schema')return json('review-schema-v1',ManualGrades.schema);
      const example=ManualGrades.example(packet,language.value);
      if(kind==='example')return json('review-example-v1',example);
      const name=packet.skill+'-'+mode+'-'+language.value;
      if(kind==='txt')return {name:'OIRP-'+name+'.txt',data:preview.value};
      return json(name+'-request-v1',{...packet,lang:language.value,prompt:preview.value,example});
    });

    const oversized=t('Use a JSON response up to 256 KiB.','请使用不超过 256 KiB 的评分 JSON。');
    function parse(value){
      if(value.length>limit||new TextEncoder().encode(value).length>limit)throw new LocalIssue(oversized);
      // Some chat clients copy the Markdown fence. Accept a single full block,
      // never search arbitrary prose for the first JSON object.
      const raw=value.trim(),fence=/^```(?:json)?[ \t]*\r?\n/i.exec(raw);
      try{return JSON.parse(fence&&raw.endsWith('```')?raw.slice(fence[0].length,-3):raw);}
      catch{throw new LocalIssue(t('Paste one complete JSON response. Remove commentary and check the quotes and commas.',
        '请粘贴完整的 JSON 评分，删除额外说明并检查引号和逗号。'));}
    }
    result.oninput=reset;
    choose.onclick=()=>file.click();
    file.onchange=async()=>{
      const selected=file.files?.[0];
      file.value='';
      if(!selected||!live()||saving)return;
      reset();
      const pending=edits;
      if(selected.size>limit){error(oversized);return;}
      try{
        const text=new TextDecoder('utf-8',{fatal:true}).decode(await selected.arrayBuffer());
        if(!live()||edits!==pending||saving)return;
        result.value=text;
        reset();
        if(!text.trim())error(t('This file is empty. Choose the AI response.','文件为空，请选择 AI 返回的评分。'));
      }catch{
        if(live()&&edits===pending)error(t('Choose a UTF-8 JSON file and try again.','请选择 UTF-8 编码的 JSON 文件后重试。'));
      }
    };
    async function verify(){
      // A response never supplies its own request or trusted facts. Bind to
      // freshly read answers again before both preview and final application.
      const parsed=parse(result.value);
      const latest=await prepare(material());
      return ManualGrades.validate(latest,parsed);
    }
    const rated=report=>report.reviews.some(r=>r.tasks.some(task=>
      Object.values(task.criteria).some(c=>Number.isFinite(c.band)&&c.evidence)));
    const losesEstimate=report=>hasEstimate&&!Number.isFinite(report.estimate);
    function describe(report){
      const usable=rated(report),confirm=usable&&losesEstimate(report);
      const band=Number.isFinite(report.estimate)?report.estimate.toFixed(1):t('Partial feedback only','仅有部分反馈');
      summary.innerHTML=`<strong id="mr-estimate">${t('External AI or tutor · ','外部 AI 或人工评分 · ')}${h(band)}</strong>
        <p role="status">${!usable?t('No verified ratings. Paste a completed response with evidence to save feedback.','没有通过核验的单项评分。请粘贴包含评分依据的完整回复，再保存反馈。'):
        hasPrior?t('Saving will replace the existing feedback for this skill.','保存后将替换本科目已有的评分。'):
        t('Save this feedback with the current attempt.','保存到当前作答的成绩记录中。')}</p>
        ${usable?`<p class="rv-mini">${t('Quotations and edits are saved and exported with the result. A short answer may be quoted in full.','评分引文和改写将随成绩保存和导出，短答可能被全文引用。')}</p>`:''}
        ${confirm?`<label class="rv-check"><input type="checkbox" data-mr-replace-partial>${t('Replace my saved estimate with partial feedback and no overall score for this skill.','我确认用部分反馈替换已有估分，替换后此科目将无总分。')}</label>`:''}
        <details><summary>${t('Inspect scores and evidence','查看评分与依据')}</summary>${Grader.render(report)}</details>`;
      summary.hidden=false;check.hidden=true;save.hidden=false;
      save.disabled=!usable||confirm;
      const accept=get('[data-mr-replace-partial]');
      if(accept)accept.onchange=()=>{save.disabled=!accept.checked};
      (accept||(usable?save:summary.querySelector('summary'))).focus();
    }
    check.onclick=async()=>{
      if(!live()||!packet||saving||check.disabled)return;
      reset();check.disabled=true;
      const pending=edits,raw=result.value;
      try{
        const report=await verify();
        if(!live()||pending!==edits||raw!==result.value)return;
        checked=rated(report)?raw:null;
        describe(report);
      }catch(e){
        if(live()&&pending===edits)error(explain(e));
      }finally{
        if(mounted()&&pending===edits)check.disabled=!packet||!result.value.trim();
      }
    };
    save.onclick=async()=>{
      if(!live()||!packet||saving||save.disabled||checked===null||checked!==result.value)return;
      saving=true;save.disabled=true;
      const pending=edits;
      const controls=all('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled)');
      for(const field of controls)field.disabled=true;
      d.oncancel=e=>e.preventDefault();
      try{
        const report=await verify();
        if(!live()||edits!==pending||result.value!==checked)return;
        if(!rated(report)||(losesEstimate(report)&&!get('[data-mr-replace-partial]')?.checked))return;
        if(!await apply(report))throw new LocalIssue(t('Could not save locally. Check your storage and try again.',
          '本地保存失败，请检查存储空间后重试。'));
        if(mounted())d.close();
      }catch(e){
        if(mounted()){reset();error(explain(e));}
      }finally{
        if(mounted()){
          d.oncancel=null;
          for(const field of controls)field.disabled=false;
          save.disabled=false;
        }
        saving=false;
      }
    };
    refresh();
    return d;
  }
  globalThis.ManualReview=Object.freeze({open});
})();
