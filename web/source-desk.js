/* OIRP • Local source review. The editor owns persistence and final paper validation. */
(() => {
  'use strict';
  const pageSize=60000, maxPages=200, maxSources=512, MiB=1024*1024;
  const partCount={reading:3,listening:4,writing:2,speaking:3};
  const kinds={
    form:['Form','表格填空'],note:['Notes','笔记填空'],table:['Table','表格'],flow:['Flow chart','流程图'],
    summary:['Summary','摘要'],sentence:['Sentence completion','完成句子'],short:['Short answer','简答'],
    diagram:['Diagram','示意图'],map:['Map','地图'],single:['Single choice','单选'],multi:['Multiple choice','多选'],
    tfng:['True / False / Not given','正误判断'],ynng:['Yes / No / Not given','观点判断'],
    headings:['Headings','标题匹配'],information:['Information','信息匹配'],features:['Features','特征匹配'],
    endings:['Sentence endings','句尾匹配'],matching:['Matching','匹配'],select:['Dropdown','下拉选择']
  };
  const lines=text=>text.split('\n').map(s=>s.trim()).filter(Boolean);
  const normaliseLines=s=>s.replace(/\r\n?/g,'\n');
  const linePattern=/^(?:Q\s*)?(\d{1,2})(?:[.)：:、．）](?!\d)|\s)\s*(.+)$/iu;
  // Clone JSON containers only. Encoded media strings can be large and are immutable.
  function copy(value){
    if(Array.isArray(value))return value.map(copy);
    if(value && typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,copy(v)]));
    return value;
  }
  function plain(text,max,t){
    if(!text || text.length>max)throw Error(t(`Enter 1–${max} characters per field.`,`每项需填写 1–${max} 个字符。`));
    if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/.test(text) ||
       /<\s*(?:[!/?]\s*)?[a-z][^<>]*>/i.test(text) ||
       /(?:\b(?:https?|ftp|javascript|vbscript|blob|mailto):|\b(?:data|file):\S|(?:^|\s)\/\/[^\s/])/i.test(text)){
      throw Error(t('Use plain text without links, markup or control characters.','请使用纯文本，去掉链接、标记和控制字符。'));
    }
    return text;
  }
  function numbered(text,t){
    const seen=new Set(),rows=lines(text);
    if(rows.length>40)throw Error(t('Select at most 40 numbered lines.','一次最多选择 40 行带编号的内容。'));
    return rows.map((line,i)=>{
      const match=linePattern.exec(line);
      if(!match || !match[2].trim())throw Error(t(`Check line ${i+1}. Use “1. text”, one item per line.`,`请检查第 ${i+1} 行。每行一项，格式为「1. 内容」。`));
      const n=Number(match[1]);
      if(n<1 || n>40 || seen.has(n))throw Error(t(`Check number ${n}. Use each number from 1 to 40 once.`,`请检查题号 ${n}。题号为 1 至 40，不能重复。`));
      seen.add(n);
      return {n,value:match[2].trim()};
    });
  }
  function makePart(skill,n){
    if(skill==='writing')return {prompt:'',min:n===1?150:250};
    if(skill==='listening')return {title:'',groups:[],audio:'audio/part'+n+'.m4a'};
    return {title:'',paragraphs:[],groups:[]};
  }

  // Every proposed change is built on a private copy. Invalid rows, absent keys,
  // insufficient space for citations or cancelling a review leave no partial edits.
  function proposal(current,fields,t){
    const {skill,part,target,kind,text,page,note,instruction,options}=fields;
    const next=copy(current),paper=next.paper,summary=[];
    let confirm=target==='keys';
    plain(page,80,t);
    if(note)plain(note,1200,t);
    plain(text,pageSize,t);
    const cite=ref=>{
      if(next.sources.length>=maxSources)throw Error(t('This draft has reached 512 source references. Consolidate references in the editor.','来源记录已达 512 条，请先在编辑器合并。'));
      next.sources.push({ref,page,note});
    };
    const replace=(obj,key,max,ref)=>{
      if(obj[key]){
        confirm=true;
        summary.push(t('Current','当前内容')+' · '+obj[key]);
      }
      obj[key]=plain(text,max,t);
      summary.push(t('New','新内容')+' · '+text);
      cite(ref);
    };
    if(skill==='speaking'){
      const interview=paper.speaking??={intro:[],card:'',follow:[],discussion:[]};
      if(target==='card')replace(interview,'card',4000,'speaking.card');
      else{
        const entries=interview[target]??=[];
        for(const prompt of lines(text)){
          if(entries.length>=40)throw Error(t('Up to 40 prompts in this field.','本栏最多 40 条问题。'));
          entries.push(plain(prompt,1200,t));
          summary.push(entries.length+'. '+prompt);
          cite('speaking.'+target+'.'+entries.length);
        }
      }
    }else{
      const parts=paper[skill]??=[];
      for(let i=0;i<part;i++)parts[i]??=makePart(skill,i+1);
      const section=parts[part-1],ref=skill+'.part'+part;
      if(target==='prompt')replace(section,'prompt',10000,'writing.'+part);
      else if(target==='title')replace(section,'title',300,ref+'.title');
      else if(target==='passage'){
        const paragraphs=section.paragraphs??=[];
        // Reuse the editor's untouched first line, but keep blank labelled
        // paragraphs from the user's source for later completion.
        if(paragraphs.length===1&&!paragraphs[0].label?.trim()&&!paragraphs[0].text?.trim())paragraphs.pop();
        for(const p of text.split(/\n[ \t]*\n+/).map(s=>s.trim()).filter(Boolean)){
          paragraphs.push({text:plain(p,20000,t)});
          summary.push('¶ '+paragraphs.length+' · '+p);
        }
        if(paragraphs.length>120 || paragraphs.reduce((n,p)=>n+(p.text?.length||0),0)>100000){
          throw Error(t('A passage can contain up to 120 paragraphs and 100,000 characters.','一篇文章最多 120 段，合计不超过 100,000 个字符。'));
        }
        cite(ref);
      }else{
        const rows=numbered(text,t),index=new Map(),groups=section.groups??=[];
        for(const [i,p] of parts.entries()){
          for(const g of p?.groups||[])for(const item of g.items||[]){
            const list=index.get(item.n)||[];
            list.push({part:i+1,item});
            index.set(item.n,list);
          }
        }
        if(target==='questions'){
          if(!Object.hasOwn(kinds,kind))throw Error(t('Choose the question type from your source.','请根据原稿选择题型。'));
          const count=[...index.values()].reduce((sum,items)=>sum+items.length,0);
          if(count+rows.length>40 || groups.length>=40)throw Error(t('Use at most 40 questions or groups per skill.','每个科目最多 40 道题、40 个题组。'));
          if(kind==='multi'&&rows.length>26)throw Error(t('A multiple choice group allows up to 26 choices.','多选题组最多 26 个选项。'));
          if(instruction)plain(instruction,2000,t);
          const group={kind,instruction,items:[]};
          if(options){
            if(kind==='tfng'||kind==='ynng')throw Error(t('Judgement questions already have fixed choices. Clear the options.','判断题使用固定选项，请清空自填选项。'));
            group.options=lines(options).map(s=>plain(s,1000,t));
            if(group.options.length>26)throw Error(t('Use at most 26 options.','最多可填 26 个选项。'));
          }
          if(kind==='multi')group.pick=rows.length;
          if(instruction)summary.push(instruction);
          if(group.options)summary.push(group.options.join(' · '));
          for(const {n,value} of rows){
            if(index.has(n))throw Error(t(`Question ${n} already exists in this skill. Edit it in the paper editor.`,`本科目已存在第 ${n} 题，请在编卷页修改。`));
            if(skill==='listening' && Math.ceil(n/10)!==part)throw Error(t(`Question ${n} belongs in Listening Part ${Math.ceil(n/10)}.`,`第 ${n} 题应放在听力第 ${Math.ceil(n/10)} 部分。`));
            if(group.items.length && n!==group.items.at(-1).n+1)throw Error(t('Use consecutive question numbers within a group. Add separate groups for gaps.','同一题组内的题号须连续，间断处请另建题组。'));
            group.items.push({n,prompt:plain(value,3000,t),key:[]});
            summary.push(n+'. '+value);
            cite(skill+'.'+n);
          }
          groups.push(group);
        }else if(target==='keys'){
          for(const {n,value} of rows){
            const matches=index.get(n);
            if(matches?.length!==1 || matches[0].part!==part)throw Error(t(`Question ${n} must appear exactly once in this skill and belong to the selected part.`,`第 ${n} 题必须位于所选部分，且本科目下只能有一个相同题号。`));
            const item=matches[0].item;
            const answers=value.split('|').map(s=>plain(s.trim(),300,t));
            if(answers.length>32)throw Error(t('Use at most 32 accepted answers per question.','每题最多填写 32 种可接受答案。'));
            summary.push(n+'. '+(item.prompt||t('Missing prompt','缺少题干'))+'\n'+(item.key?.join(' | ')||'—')+' → '+answers.join(' | '));
            item.key=answers;
            cite(skill+'.'+n+'.key');
          }
        }
      }
    }
    return {next,confirm,summary:summary.join('\n')};
  }

  async function localText(file,t){
    const bytes=file.arrayBuffer ? await file.arrayBuffer() : await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=reader.onabort=()=>reject(Error());
      reader.readAsArrayBuffer(file);
    });
    let text;
    try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
    catch{throw Error(t('Save this file as UTF-8 plain text and try again.','请另存为 UTF-8 纯文本后重试。'))}
    if(!text.trim() || /[\u0000-\u0008\u000B\u000E-\u001F\u007F]/.test(text))throw Error(t('Use a non-empty plain text document.','请选择非空的纯文本文件。'));
    const pages=normaliseLines(text).split('\f');
    if(pages.length>maxPages || pages.some(s=>s.length>pageSize))throw Error(t('Split the file into up to 200 pages of 60,000 characters each. Use form feeds between pages.','请拆分文件，每份最多 200 页，单页最多 60,000 字符，用换页符分页。'));
    return {count:pages.length,page:async n=>({text:pages[n-1],preview:''}),close(){}};
  }
  function pdfError(error,t){
    const errors={
      SIZE:['PDF files must be 20 MiB or smaller.','PDF 大小不能超过 20 MiB。'],
      PAGES:['Choose a PDF with 1–200 pages.','请使用 1 至 200 页的 PDF。'],
      TEXT:['This page exceeds 60,000 characters or the text item limit. Split the PDF and reopen it.','本页超过 60,000 字符或文本项上限，请拆分 PDF 后重新打开。'],
      CLOSED:['The reader closed. Reopen the PDF or paste the text.','阅读器已关闭。请重新打开 PDF 或粘贴文字。'],
      PASSWORD:['Choose an unencrypted PDF that you have permission to use.','请选择有权使用且未加密的 PDF。'],
      TIMEOUT:['Reading timed out. Try a smaller file or paste text.','读取超时。请拆分文件或直接粘贴文字。'],
      UNSUPPORTED:['PDF reading is unavailable here. Paste text or open a UTF-8 TXT file.','当前环境无法读取 PDF。请粘贴文字或打开 UTF-8 纯文本文件。'],
      BUSY:['The PDF reader is busy. Try again shortly.','PDF 阅读器繁忙，请稍后重试。']
    };
    return t(...(errors[error?.code] || ['Cannot display this PDF page. Try another page or paste text.','无法显示此 PDF 页面。请换页或粘贴文字。']));
  }

  function open({root,draft,tr:t=en=>en,onDone,onCancel,skill='reading',part=1}){
    const {h,icon}=globalThis.UI;
    const tx=(en,zh)=>h(t(en,zh));
    const btn=(name,label,cls='',ico='')=>`<button type="button" data-sd="${name}" class="sd-btn ${cls}">${ico?icon(ico,16):''}${label}</button>`;
    const select=(name,label)=>`<label>${label}<select data-sd="${name}"></select></label>`;
    const sd=document.createElement('section');
    sd.className='sd-desk';
    sd.innerHTML=`
      <div class="sd-row sd-head">
        <div>
          <h2 tabindex="-1" data-sd="heading">${tx('Review a source','原文校对')}</h2>
          <p>${tx('Use your own or licensed materials. Files stay on this device. Only applied text and references enter the draft.','仅使用自有或获授权的资料。原文件留在本机，只有确认采用的文字和来源记录会进入草稿。')}</p>
        </div>
        ${btn('cancel',tx('Cancel','取消'),'sd-quiet','close')}
      </div>
      <div class="sd-row sd-discard" data-sd="confirmCancel" hidden>
        <b>${tx('Discard the changes made here?','放弃本次原文校对所做的修改？')}</b>
        ${btn('keep',tx('Keep editing','继续编辑'))}${btn('discard',tx('Discard changes','放弃修改'),'sd-warn')}
      </div>
      <div class="sd-columns">
        <div class="sd-pane sd-original">
          <div class="sd-row">
            <h3>${tx('Source','原文')}</h3>
            <span class="sd-fill"></span>
            ${btn('paste',tx('Paste instead','改为粘贴'),'sd-quiet')}
            <label class="sd-btn sd-open">${icon('upload',16)}${tx('Open PDF or TXT','打开 PDF 或 TXT')}<input type="file" data-sd="file" accept=".pdf,.txt,application/pdf,text/plain"></label>
          </div>
          <p data-sd="sourceName"></p>
          <div class="sd-row sd-pages" data-sd="pages" hidden>
            ${btn('prev',tx('Previous','上一页'),'sd-quiet','left')}
            <label>${tx('Page','页码')} <select data-sd="page"></select></label><span data-sd="total"></span>
            ${btn('next',tx('Next','下一页'),'sd-quiet','right')}
            <span class="sd-fill"></span>
            ${btn('view',tx('Page image','原页图像'))}
            ${btn('zoom',tx('Zoom in','放大'))}
          </div>
          <p data-sd="scan" class="sd-hint" hidden></p>
          <div class="sd-image" tabindex="0" data-sd="image" hidden>
            <img data-sd="previewImage" alt="${tx('Selected source page','当前原文页')}">
          </div>
          <textarea data-sd="source" maxlength="60000" spellcheck="false" autocomplete="off" aria-label="${tx('Source text','原文文本')}" placeholder="${tx('Paste text here or open a local file. Select the lines to use, or leave the page unselected to use it all.','在此粘贴文字或打开本机文件。选取需要的文字，不选时将使用整页。')}"></textarea>
          <div class="sd-row">
            <span data-sd="selection" class="sd-fill sd-muted"></span>
            ${btn('find',tx('Select numbered lines','选取编号行'),'sd-quiet')}
            ${btn('transfer',tx('Use text','采用文字'),'sd-accent','right')}
          </div>
        </div>
        <div class="sd-pane">
          <div class="sd-row">
            <h3>${tx('Draft','草稿')}</h3><span class="sd-fill"></span>
            ${btn('missing',tx('Flag missing','标记缺项'),'sd-quiet','flag')}
          </div>
          <div class="sd-target">
            ${select('skill',tx('Skill','科目'))}${select('part',tx('Part','部分'))}${select('target',tx('Field','目标字段'))}
          </div>
          <div class="sd-pair">
            <label>${tx('Source page','原稿页码')}<input data-sd="pageRef" maxlength="80" value="1" autocomplete="off"></label>
            <label>${tx('Source note (optional)','来源备注（可选）')}<input data-sd="note" maxlength="1200" autocomplete="off" placeholder="${tx('e.g. Key, edition 2','例如：第二版答案页')}"></label>
          </div>
          <div data-sd="group" class="sd-group" hidden>
            <div class="sd-pair">
              ${select('kind',tx('Question type','题型'))}
              <label>${tx('Instructions','题目说明')}<input data-sd="instruction" maxlength="2000" autocomplete="off"></label>
            </div>
            <details data-sd="choices">
              <summary>${tx('Shared choices (optional)','共用选项（可选）')}</summary>
              <textarea rows="3" data-sd="options" maxlength="26026" spellcheck="false" aria-label="${tx('One option per line','每行一个选项')}" placeholder="${tx('One choice per line, in source order. Leave out A, B, C labels.','按原文顺序每行一个选项，省略 A、B、C 等编号。')}"></textarea>
            </details>
          </div>
          <p data-sd="hint"></p>
          <textarea rows="5" data-sd="input" maxlength="60000" spellcheck="false" autocomplete="off" aria-label="${tx('Text to review','待校对文本')}" placeholder="${tx('Use selected text or type here. Correct line breaks and numbering before review.','采用选中文字或在此输入。预览前请检查换行与编号。')}"></textarea>
          <div class="sd-row">
            ${btn('clear',tx('Clear text','清空文字'),'sd-quiet')}
            <span class="sd-fill"></span>
            ${btn('review',tx('Review changes','预览修改'),'sd-accent','note')}
          </div>
          <div data-sd="reviewBox" class="sd-review" hidden>
            <b data-sd="reviewTitle"></b>
            <div class="sd-preview" data-sd="preview" tabindex="0"></div>
            <label data-sd="check" class="sd-check">
              <input type="checkbox" data-sd="confirmed">
              <span data-sd="checkLabel"></span>
            </label>
            ${btn('apply',tx('Apply to draft','写入草稿'),'sd-solid','tick')}
          </div>
        </div>
      </div>
      <div role="alert" class="sd-error" data-sd="error"></div>
      <div class="sd-row sd-actions">
        <p class="sd-fill" data-sd="status" role="status"></p>
        ${btn('undo',tx('Undo last','撤销上一步'),'sd-quiet','clockback')}
        ${btn('done',tx('Return with changes','带回修改'),'sd-solid','tick')}
      </div>`;
    root.replaceChildren(sd);
    const ui=Object.fromEntries([...sd.querySelectorAll('[data-sd]')].map(el=>[el.dataset.sd,el]));
    let current=draft,previous=null,pending=null,edits=0;
    let documentFile=null,page=1,busy=false,closed=false,viewer=null;
    let sourceIsPdf=false,fileName='',stagedElsewhere=false,stagedFromFile=false;
    const showError=message=>{
      ui.error.textContent=message;
      if(message)ui.error.scrollIntoView?.({block:'nearest'});
    };
    const choices=(field,list,value)=>{
      field.replaceChildren(...list.map(([v,label])=>new Option(label,v)));
      if(value && list.some(([v])=>String(v)===String(value)))field.value=String(value);
    };
    const skills={reading:t('Reading','阅读'),listening:t('Listening','听力'),writing:t('Writing','写作'),speaking:t('Speaking','口语')};
    const fields={
      passage:t('Passage','文章段落'),title:t('Part title','部分标题'),
      questions:t('Questions','题目'),keys:t('Answer key','答案'),
      prompt:t('Task prompt','写作题干'),intro:t('Interview','访谈问题'),card:t('Cue card','话题卡'),
      follow:t('Follow-ups','简短追问'),discussion:t('Discussion','讨论题')
    };
    const help={
      passage:t('Separate paragraphs with a blank line. New paragraphs are appended.','段落之间空一行。新段落将追加至文末。'),
      title:t('Enter the heading for this part.','输入这一部分的原始标题。'),
      questions:t('Use one group at a time, one question per line, e.g. “1. Where is ___?”. Add keys separately. Check options and figures in the editor.','每次录入一组，每行一题，如「1. Where is ___?」。答案单独录入，请在编卷页核对选项和插图。'),
      keys:t('Use a verified key only. One per line, e.g. “1. East | east”. Separate accepted variants with |. Existing keys for these numbers will be replaced.','仅录入核实过的答案。每行一题，例如「1. East | east」，用 | 分隔可接受的变体。对应题号的旧答案将被替换。'),
      prompt:t('Include the complete task instructions. Add any chart or image in the editor.','完整录入题干和要求，图表或图片请在编卷页添加。'),
      card:t('Include the topic and all points on the cue card.','请保留话题卡上的主题和所有提示。')
    };
    choices(ui.skill,Object.entries(skills),skill);
    choices(ui.kind,[['',t('Choose type','选择题型')],...Object.entries(kinds).map(([v,pair])=>[v,t(...pair)])]);
    function setTarget(){
      ui.group.hidden=ui.target.value!=='questions';
      ui.hint.textContent=help[ui.target.value]||t('Append one examiner prompt per line.','每行追加一个考官问题。');
      selection();
    }
    function setPart(){
      const s=ui.skill.value,n=Number(ui.part.value);
      const targets={reading:['passage','title','questions','keys'],
        listening:['questions','keys','title'],writing:['prompt'],speaking:[['intro'],['card','follow'],['discussion']][n-1]};
      choices(ui.target,targets[s].map(k=>[k,fields[k]]),ui.target.value);
      setTarget();
    }
    function setSkill(n=1){
      const s=ui.skill.value;
      choices(ui.part,Array.from({length:partCount[s]},(_,i)=>[i+1,s==='writing'?t('Task ','任务 ')+(i+1):String(i+1)]),n);
      setPart();
    }
    setSkill(part);
    function invalidate(){
      pending=null;
      ui.reviewBox.hidden=ui.confirmCancel.hidden=true;
      ui.confirmed.checked=false;
      ui.apply.disabled=true;
      ui.preview.textContent='';
      showError('');
      update();
    }
    function update(){
      ui.undo.disabled=!previous||busy||!!ui.input.value.trim();
      ui.done.disabled=!edits||busy||!!ui.input.value.trim();
      ui.review.disabled=!ui.input.value.trim()||busy;
      ui.clear.disabled=!ui.input.value;
      ui.missing.disabled=busy;
      ui.status.textContent=busy?t('Reading locally…','正在本机读取…'):
        ui.input.value.trim()?t('Review and apply this text, or clear it before returning.','请预览并采用文字，或清空后返回。'):
        edits?t(`${edits} applied · Review your draft in the editor before saving.`,`已应用 ${edits} 项修改 · 返回编卷页复核后再保存。`):
        t('Choose a field, then review the text before applying.','选择字段，校对文字后再写入草稿。');
      selection();
    }
    function validDraft(next){
      // Validate on explicit preview and commit. A bad earlier extraction must
      // never trap all the other edits behind a one-step Undo.
      try{return Drafts.parse(next)}
      catch(error){throw Error(globalThis.LocalText?.error(error,t)||error.message)}
    }
    function change(next){
      previous=current;current=next;edits++;
      invalidate();
    }
    function resetStagedSource(){
      if(stagedElsewhere)ui.pageRef.value=String(page);
      if(stagedFromFile)ui.note.value='';
      stagedElsewhere=stagedFromFile=false;
    }
    for(const key of ['skill','part','target','kind','input','pageRef','note','instruction','options']){
      const el=ui[key];
      el.addEventListener(el.tagName==='SELECT'?'change':'input',()=>{
        if(key==='skill')setSkill();
        if(key==='part')setPart();
        if(key==='target')setTarget();
        if(key==='input'&&!ui.input.value.trim())resetStagedSource();
        invalidate();
      });
    }
    ui.clear.onclick=()=>{
      ui.input.value='';
      resetStagedSource();
      invalidate();
      ui.input.focus();
    };
    ui.review.onclick=()=>{
      invalidate();
      const s=ui.skill.value,n=Number(ui.part.value),target=ui.target.value;
      try{
        pending=proposal(current,{
          skill:s,part:n,target,kind:ui.kind.value,text:ui.input.value.trim(),
          page:ui.pageRef.value.trim(),note:ui.note.value.trim(),instruction:ui.instruction.value.trim(),
          options:ui.options.value.trim()
        },t);
        pending.next=validDraft(pending.next);
        ui.reviewTitle.textContent=skills[s]+' '+n+' · '+fields[target]+' · '+t('p. ','第 ')+ui.pageRef.value.trim()+t('',' 页');
        ui.preview.textContent=pending.summary;
        ui.checkLabel.textContent=target==='keys'?
          t('I checked these numbers and answers against my answer key.','我已对照答案页核实这些题号和答案。'):
          t('I checked the new text and want to replace the current text.','我已核实新文本并确认覆盖旧文本。');
        ui.check.hidden=!pending.confirm;
        ui.apply.disabled=pending.confirm;
        ui.reviewBox.hidden=false;
        ui.preview.focus();
      }catch(error){pending=null;showError(error.message)}
    };
    ui.confirmed.onchange=()=>{ui.apply.disabled=!pending || (pending.confirm&&!ui.confirmed.checked)};
    ui.apply.onclick=()=>{
      if(!pending || (pending.confirm&&!ui.confirmed.checked))return;
      const {next}=pending;
      ui.input.value='';
      resetStagedSource();
      if(ui.target.value==='questions'){
        ui.instruction.value=ui.options.value=ui.kind.value='';
        ui.choices.open=false;
      }
      change(next);
      ui.target.focus();
    };
    ui.undo.onclick=()=>{
      if(!previous)return;
      current=previous;previous=null;edits--;
      invalidate();
    };
    ui.missing.onclick=()=>{
      try{
        const ref=plain(ui.pageRef.value.trim(),80,t);
        const flag=skills[ui.skill.value]+' '+ui.part.value+' · '+fields[ui.target.value]+' · '+t('Check page ','请核对原稿第 ')+ref+t('',' 页');
        if(current.missing.includes(flag))throw Error(t('Already flagged for this page.','本页已标记此项。'));
        if(current.missing.length>=maxSources)throw Error(t('Review existing flags in the editor first.','请先回到编卷页处理已有缺项。'));
        change(validDraft({...current,missing:[...current.missing,flag]}));
        ui.status.textContent=t('Marked for review','已标记待核查')+' · '+flag;
      }catch(error){showError(error.message)}
    };

    function selection(){
      const n=ui.source.selectionEnd-ui.source.selectionStart;
      const size=ui.source.value.length;
      ui.selection.textContent=n?t(`${n} selected`,`已选 ${n} 字符`):
        size?t(`Whole page · ${size} characters`,`整页 · ${size} 字符`):t('No text selected','未选取文字');
      ui.transfer.disabled=busy||!size||ui.source.hidden||!!ui.input.value.trim();
      ui.find.hidden=ui.source.hidden||!['questions','keys'].includes(ui.target.value);
      ui.find.disabled=busy||!size;
    }
    // Select the entire span. Intervening unnumbered text remains visible and
    // must be corrected by the user. No lines become answers automatically.
    ui.find.onclick=()=>{
      let start=-1,end=0,offset=0;
      for(const line of ui.source.value.split('\n')){
        const match=linePattern.exec(line.trim());
        if(match&&Number(match[1])>=1&&Number(match[1])<=40){
          if(start<0)start=offset;
          end=offset+line.length;
        }
        offset+=line.length+1;
      }
      if(start<0){showError(t('No numbered lines found. Select or type the text manually.','未检测到编号行，请手动选择或输入文字。'));return}
      showError('');
      ui.source.focus();
      ui.source.setSelectionRange(start,end);
      selection();
    };
    // Native maxlength silently truncates long pastes. Reject the whole
    // operation instead, so an answer or the end of a passage is never lost.
    for(const el of sd.querySelectorAll('[maxlength]')){
      el.addEventListener('paste',event=>{
        if(!event.clipboardData || el.readOnly)return;
        const pasted=normaliseLines(event.clipboardData.getData('text/plain'));
        const total=el.value.length-(el.selectionEnd-el.selectionStart)+pasted.length;
        if(total<=el.maxLength)return;
        event.preventDefault();
        showError(t(`Paste a smaller selection. The field allows ${el.maxLength} characters.`,`请分段粘贴，本栏最多 ${el.maxLength} 字符。`));
      });
    }
    ui.source.oninput=ui.source.onselect=ui.source.onkeyup=ui.source.onmouseup=selection;
    ui.transfer.onclick=()=>{
      const {selectionStart:start,selectionEnd:end,value}=ui.source;
      ui.input.value=(start===end?value:value.slice(start,end)).trim();
      invalidate();
      ui.input.focus();
    };
    function controls(){
      ui.file.disabled=ui.paste.disabled=ui.view.disabled=busy;
      ui.page.disabled=busy||!documentFile;
      ui.prev.disabled=busy||!documentFile||page===1;
      ui.next.disabled=busy||!documentFile||page===documentFile.count;
      ui.source.readOnly=busy||!!documentFile||sourceIsPdf;
      sd.setAttribute('aria-busy',String(busy));
      update();
    }
    function viewImage(show){
      ui.image.hidden=!show;
      ui.source.hidden=show;
      ui.zoom.hidden=!show;
      ui.view.textContent=show?t('Text view','文字视图'):t('Page image','原页图像');
      ui.view.setAttribute('aria-pressed',String(show));
      selection();
    }
    ui.view.onclick=()=>viewImage(ui.image.hidden);
    function setZoom(zoom){
      ui.zoom.setAttribute('aria-pressed',String(zoom));
      ui.zoom.textContent=zoom?t('Fit width','适应宽度'):t('Zoom in','放大');
      ui.image.classList.toggle('sd-zoom',zoom);
    }
    ui.zoom.onclick=()=>setZoom(!ui.image.classList.contains('sd-zoom'));
    function display(n,{text,preview},isNew){
      page=n;
      const pdf=sourceIsPdf,empty=!text.trim();
      // No object URLs, markup, filenames or non-PNG data from a source are mounted.
      const hasImage=pdf&&typeof preview==='string'&&preview.length<24*MiB&&
        /^data:image\/png;base64,iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(preview);
      const keepImage=!isNew&&!ui.image.hidden;
      if(isNew)setZoom(false);
      ui.previewImage.removeAttribute('src');
      if(hasImage)ui.previewImage.src=preview;
      ui.view.hidden=!hasImage;
      ui.image.scrollTop=0;
      ui.source.value=text;
      ui.source.scrollTop=0;
      ui.source.setSelectionRange(0,0);
      if(isNew){
        const total=documentFile?.count||1;
        choices(ui.page,Array.from({length:total},(_,i)=>[i+1,String(i+1)]),n);
        ui.total.textContent='/ '+total;
        ui.pages.hidden=!documentFile || (!pdf&&total===1);
        ui.paste.hidden=!documentFile;
        ui.sourceName.textContent=documentFile?fileName+' · '+(pdf?
          t('Check column order and line breaks against the page.','请对照原页检查分栏顺序和换行。'):
          t('UTF-8 text · Form feeds separate pages.','UTF-8 文本 · 按换页符分页。')):
          t('PDF up to 20 MiB or UTF-8 TXT up to 2 MiB. Up to 200 pages, 60,000 characters per page.','PDF 不超过 20 MiB，UTF-8 TXT 不超过 2 MiB。最多 200 页，单页最多 60,000 字符。');
      }
      ui.page.value=String(page);
      ui.scan.hidden=!(pdf&&(empty||!hasImage));
      if(empty)ui.scan.textContent=(hasImage?
        t('No text layer. This may be a scan.','未提取到文字，可能是扫描件。'):
        t('No text or image preview available. This may be a scan.','无法显示文字或图像，原件可能是扫描件。'))+
        t(' No OCR runs here. Type the content in the draft or paste a transcription you checked.',' 本工具不执行 OCR。请在草稿栏手动输入或粘贴已核实的转录文字。');
      else ui.scan.textContent=t('Page image unavailable. Compare the text with your original file.','暂无原页图像，请自行对照原稿检查文字。');
      if(!ui.input.value.trim()){
        ui.pageRef.value=String(page);
        if(isNew)ui.note.value='';
      }else{
        stagedElsewhere=true;
        if(isNew)stagedFromFile=true;
      }
      viewImage(hasImage && (empty||keepImage));
      controls();
    }
    async function getPage(file,n){
      const result=await file.page(n);
      if(typeof result?.text!=='string')throw Error();
      if(result.text.length>pageSize)throw Object.assign(Error(),{code:'TEXT'});
      return {text:normaliseLines(result.text),preview:result.preview};
    }
    async function navigate(n){
      if(busy||!documentFile||n<1||n>documentFile.count||n===page)return;
      busy=true;controls();showError('');
      try{
        const result=await getPage(documentFile,n);
        if(!closed)display(n,result,false);
      }catch(error){
        if(!closed){
          ui.page.value=String(page);
          // The bounded reader terminates its worker on a size limit or
          // timeout. Keep the last good page readable, with no dead controls.
          if(sourceIsPdf&&['TEXT','TIMEOUT','CLOSED','UNSUPPORTED'].includes(error?.code)){
            documentFile.close();
            documentFile=null;
            ui.sourceName.textContent=t(`Showing the last readable page (${page}). Open a smaller PDF to continue.`,
              `当前保留上次成功读取的第 ${page} 页。请打开较小的 PDF 继续。`);
          }
          showError(pdfError(error,t));
        }
      }finally{busy=false;if(!closed)controls()}
    }
    ui.page.onchange=()=>navigate(Number(ui.page.value));
    ui.prev.onclick=()=>navigate(page-1);
    ui.next.onclick=()=>navigate(page+1);
    ui.file.onchange=async()=>{
      const file=ui.file.files?.[0];
      ui.file.value='';
      if(!file || busy || closed)return;
      busy=true;controls();showError('');
      const pdf=/\.pdf$/i.test(file.name);
      let incoming;
      try{
        if(!pdf&&!/\.txt$/i.test(file.name))throw Error(t('Choose a .txt or .pdf file.','请选择 .txt 或 .pdf 文件。'));
        if(!Number.isSafeInteger(file.size)||file.size<=0||file.size>(pdf?20:2)*MiB){
          showError(t('Choose a non-empty PDF up to 20 MiB or TXT up to 2 MiB.','请选择非空文件，PDF 不超过 20 MiB，TXT 不超过 2 MiB。'));
          return;
        }
        if(pdf&&!globalThis.PaperPDF?.open)throw Object.assign(Error(),{code:'UNSUPPORTED'});
        incoming=pdf?await globalThis.PaperPDF.open(file):await localText(file,t);
        if(closed)return;
        if(!Number.isInteger(incoming.count)||incoming.count<1||incoming.count>maxPages)throw Object.assign(Error(),{code:'PAGES'});
        viewer=incoming;
        const first=await getPage(incoming,1);
        if(closed)return;
        documentFile?.close();
        documentFile=incoming;
        incoming=viewer=null;
        fileName=file.name;sourceIsPdf=pdf;
        display(1,first,true);
      }catch(error){
        if(!closed)showError(pdf?pdfError(error,t):error.message||t('Cannot read this text file.','无法读取文本文件。'));
      }finally{
        if(incoming&&(!closed||!viewer))incoming.close();
        viewer=null;
        busy=false;
        if(!closed)controls();
      }
    };
    ui.paste.onclick=()=>{
      documentFile?.close();
      documentFile=null;sourceIsPdf=false;fileName='';
      display(1,{text:'',preview:''},true);
      showError('');
      ui.source.focus();
    };
    // Also close a PDF if the parent editor navigates away without invoking Cancel.
    function dispose(){
      if(closed)return;
      closed=true;
      watcher.disconnect();
      documentFile?.close();viewer?.close();
      ui.previewImage.removeAttribute('src');
      sd.remove();
    }
    const watcher=new MutationObserver(()=>{if(!sd.isConnected)dispose()});
    if(sd.isConnected)watcher.observe(document.documentElement,{childList:true,subtree:true});
    ui.cancel.onclick=()=>{
      if(!edits&&!ui.input.value.trim()){dispose();onCancel();return}
      ui.confirmCancel.hidden=false;ui.keep.focus();
    };
    ui.keep.onclick=()=>{ui.confirmCancel.hidden=true;ui.cancel.focus()};
    ui.discard.onclick=()=>{dispose();onCancel()};
    ui.done.onclick=()=>{
      if(!edits||ui.input.value.trim()||busy)return;
      try{
        current=validDraft(current);
      }catch(error){showError(error.message);return}
      dispose();onDone(current);
    };
    display(1,{text:'',preview:''},true);
    ui.heading.focus();
    return dispose;
  }
  globalThis.SourceDesk=Object.freeze({open});
})();
