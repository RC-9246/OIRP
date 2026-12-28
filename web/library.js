// Local library and human verification. No network or AI provider is needed.
(() => {
  'use strict';
  const {h,icon,ask,toast,dialog,modal,clock}=UI;
  const skills=Core.fields.skills;
  const pairs={listening:['Listening','听力'],reading:['Reading','阅读'],writing:['Writing','写作'],speaking:['Speaking','口语']};

  // Check the contents of every embedded media object before storing it.
  // Data references in a draft can remain unresolved until the editor pairs them.
  async function inspectMedia(paper){
    const tracks=await PaperMedia.inspectTracks(paper.listening),pictures=[];
    async function checkImage(item,path){
      if(!item.figure?.startsWith('data:'))return;
      const size=await PaperMedia.inspect(item.figure,'image');
      pictures.push({path,data:item.figure,...size});
    }
    for(const name of ['listening','reading']){
      for(const [i,part] of (paper[name]||[]).entries()){
        for(const [j,group] of (part.groups||[]).entries())await checkImage(group,name+'.'+(i+1)+'.'+(j+1));
      }
    }
    for(const [i,task] of (paper.writing||[]).entries())await checkImage(task,'writing.'+(i+1));
    const duration=tracks.reduce((sum,t)=>sum+t.duration,0);
    let timing=false;
    if(tracks.length===4){
      try{Session.create('listening','strict',tracks.map(t=>t.duration));timing=true}catch{}
    }
    return {tracks,pictures,duration,timing};
  }

  function trackWarnings(issues,t){
    if(!issues.length)return '';
    return `<div class="lib-problem" role="alert">${issues.map(issue=>
      `<p data-media-issue="${h(issue.type)}"><strong>${h(PaperMedia.trackMessage(issue,t))}</strong></p>`).join('')}
      <p>${PaperMedia.blocksPractice(issues)?t('Replace the affected tracks in the editor to practise Listening. Check the new revision before using exam mode.',
        '请到编辑器更换有问题的音轨后再练习听力。使用严格考试前需核对新版本。'):
        t('You can still practise Listening. The recording is unchanged.','可继续单科听力练习。原音轨保持不变。')}</p></div>`;
  }

  function open({root,shelf,tr:t,selected,onSelect,onChange,onRemove,onEdit,notice='',migrationPending=false,file}){
    const $=q=>root.querySelector(q), all=q=>[...root.querySelectorAll(q)];
    const label=k=>t(...pairs[k]);
    const title=d=>h(d.title||t('Untitled paper','未命名试卷'));
    const warn=e=>LocalText.error(e,t);
    const cancel=t('Cancel','取消'),back=t('All papers','全部试卷');
    const rb=(action,text,css='light')=>`<button type="button" class="${css}" data-lib="${action}">${text}</button>`;
    const date=x=>new Date(x).toLocaleDateString(t('en-GB','zh-CN'));
    const atDesk=t('Use paper','选择试卷'),review=t('Check paper','核对试卷');
    const unavailable=()=>!root.isConnected;
    let busy=false;
    const action=(button,fn)=>async()=>{
      if(!button||button.disabled||busy||unavailable())return;
      busy=true;button.disabled=true;
      try{await fn()}catch(error){if(!unavailable())errorBox(warn(error))}
      finally{busy=false;button.disabled=false}
    };
    function bind(key,fn){
      const button=$('[data-lib="'+key+'"]');
      if(button)button.onclick=action(button,fn);
    }
    function errorBox(text){
      const box=$('[data-lib-error]');
      if(!box){toast(text,8500);return}
      box.hidden=false;box.textContent=text;box.focus();
    }
    function wait(text){
      const d=modal(`<h2>${text}</h2><p role="status">${t('Checking this copy on your device…','正在本机核对这份试卷…')}</p>`);
      d.oncancel=e=>e.preventDefault();
    }
    const errorLine='<p tabindex="-1" class="lib-problem" data-lib-error role="alert" hidden></p>';
    const checked=entry=>entry.approved?t('Previously checked','已核对'):entry.complete?t('Needs review','待核对'):t('Draft','草稿');
    const chip=(entry,blocked=false)=>`<span class="lib-tag ${entry.approved&&!blocked?'lib-approved':''}">${blocked?t('Replace audio','待更换音轨'):checked(entry)}</span>`;
    function list(){
      if(unavailable())return;
      const entries=shelf.list().sort((a,b)=>b.updated-a.updated);
      root.innerHTML=`<div class="lib-top"><div><h1>${t('Paper library','本地题库')}</h1><p>${t('Your files and revisions stay on this device. Only use material you own or have permission to use.','试卷和修订记录保存在本机。请仅使用原创或合法授权的材料。')}</p></div>
        <div class="lib-actions">${rb('import',icon('upload',17)+t('Import JSON','导入 JSON'))}${rb('new',icon('writing',17)+t('Create paper','新建试卷'),'primary')}</div></div>
        ${errorLine}${migrationPending?rb('fallback',t('Export original v1 file','导出原始 v1 文件')):''}${notice?`<p class="lib-problem">${h(notice)}</p>`:''}
        <div class="lib-tools lib-convert">
        <div><h2>${icon('spark',19)} ${t('Turn a PDF into a paper with your AI','用自己的 AI 把 PDF 整理成试卷')}</h2>
        <p>${t('No API key needed. OIRP does not upload your PDF. Only share files you have permission to use with the AI you choose.','无需 API 密钥，OIRP 不会上传 PDF。请确认有权把所选材料交给该 AI 处理。')}</p></div>
        <ol>
          <li><strong>${t('Copy the prompt','复制提示词')}</strong><p>${t('Or download the prompt and format guide in one text file.','也可下载含提示词和格式规范的文本包。')}</p></li>
          <li><strong>${t('Attach the PDF in your AI chat','在自己的 AI 对话中上传 PDF')}</strong><p>${t('Include the matching answer key. For scans, choose a tool that can read images and perform OCR.','请附上对应答案页。处理扫描件时，选择支持读图和 OCR 的 AI。')}</p></li>
          <li><strong>${t('Import the JSON here','在这里导入 JSON')}</strong><p>${t('Use Import JSON above. Check each page, resolve missing items and pair audio and pictures on this device.','点击上方「导入 JSON」，逐页核对并补齐缺项，在本机配对音频和图片。')}</p></li>
        </ol>
        <div class="lib-actions">${rb('copy-en',t('Copy AI prompt · EN','复制 AI 编卷提示词 · 英文'))}${rb('copy-zh',t('Copy AI prompt · 中文','复制 AI 编卷提示词 · 中文'))}${rb('pack',icon('download',16)+t('Download prompt pack (.txt)','下载提示词包（.txt）'))}</div>
        <details><summary>${t('Draft v1 · Schema, examples and instructions','草稿 v1 · 格式、示例和说明')}</summary><div class="lib-actions">${rb('schema',t('JSON Schema','JSON 格式定义'))}${rb('single',t('Single section','单科示例'))}${rb('full',t('Four sections','四科示例'))}${rb('text-en','English .txt')}${rb('text-zh','中文 .txt')}</div></details></div>
        <div class="lib-subhead"><h2>${t('My papers','我的试卷')} <small>${entries.length}</small></h2><span>${t('Prefer manual entry? Create paper → PDF &amp; text opens a local reference without OCR.','也可在「新建试卷 → PDF 与文本」中对照原件手动录入。本机工具不含 OCR。')}</span></div>
        <div class="lib-papers">${entries.map((entry,i)=>`<article class="lib-row" data-lib-row="${i}">
          <div><h3>${title(entry)} ${entry.key===selected?icon('tick',17):''}</h3>
          <p>${h(entry.track)} · v${entry.revision} · ${date(entry.updated)} &nbsp; ${chip(entry)}</p>
          <p>${entry.skills.map(label).join(' · ')||t('No complete sections','尚无完整单科')}</p></div>
          <div class="lib-actions">${entry.skills.length?rb('choose',atDesk,'primary'):''}${rb('review',review)}${rb('edit',t('Edit','编辑'))}${rb('manage',t('Manage','管理'),'lib-link')}</div>
        </article>`).join('')||`<div class="lib-empty">${icon('reading',31)}<h3>${t('Start with a section or a whole paper','从单科或整套试卷开始')}</h3><p>${t('Type questions, open a local PDF or text file, or try a sample draft.','可手动编题、打开本地 PDF 或文本文件，也可以先试用一份草稿。')}</p>
        <div class="lib-actions">${rb('try',t('Try a writing draft','试用写作草稿'))}</div></div>`}</div>
        <input data-lib-file type="file" accept=".json,application/json" hidden>`;
      const pick=$('[data-lib-file]');
      bind('fallback',async()=>{
        const data=await nativeCall('loadPaper');
        if(data)await download('OIRP-legacy-v1.json',data);
      });
      bind('import',()=>{pick.onchange=normal;pick.click()});
      function normal(){const f=pick.files[0];pick.value='';importFile(f)}
      pick.onchange=normal;
      pick.oncancel=()=>{pick.onchange=normal};
      bind('new',()=>edit(Drafts.blank()));
      bind('try',()=>edit(Authoring.example('single')));
      for(const lang of ['en','zh']){
        bind('copy-'+lang,()=>copy(lang));
        bind('text-'+lang,()=>download('OIRP-authoring-'+lang+'.txt',Authoring.prompt(lang)));
      }
      bind('pack',()=>download('OIRP-prompt-pack-v1-'+t('en','zh-CN')+'.txt',Authoring.pack(t('en','zh'))));
      bind('schema',()=>download('OIRP-draft-v1-schema.json',Authoring.schema));
      for(const kind of ['single','full'])bind(kind,()=>download('OIRP-draft-'+kind+'.json',Authoring.example(kind)));
      all('[data-lib-row]').forEach((row,i)=>{
        const entry=entries[i];
        const wire=(key,fn)=>{
          const button=row.querySelector('[data-lib="'+key+'"]');
          if(button)button.onclick=action(button,fn);
        };
        wire('choose',async()=>select(entry,await load(entry)));
        wire('review',async()=>details(entry,await load(entry)));
        wire('edit',async()=>edit(await load(entry),entry));
        wire('manage',()=>manage(entry));
      });
    }
    async function download(name,value){
      const data=typeof value==='string'?value:JSON.stringify(value,null,2);
      if(await nativeCall('exportPaper',{name,data}))toast(t('Export prepared.','导出文件已准备好。'));
    }
    async function copy(lang){
      const value=Authoring.prompt(lang);
      try{
        if(!navigator.clipboard?.writeText)throw Error();
        await navigator.clipboard.writeText(value);
        toast(t('AI paper prompt copied. Only share authorised files.','编卷提示词已复制。请仅分享已获授权的文件。'));return;
      }catch{}
      if(unavailable())return;
      const d=modal(`<h2>${t('Copy the AI paper prompt','复制 AI 编卷提示词')}</h2><textarea readonly class="lib-text" aria-label="${t('Prompt','提示词')}"></textarea><div class="actions"><button data-close class="light">${t('Close','关闭')}</button></div>`);
      const box=d.querySelector('textarea');box.value=value;box.focus();box.select();
      try{if(document.execCommand('copy')){d.close();toast(t('Copied.','已复制。'))}}catch{}
    }
    async function load(entry){
      const draft=await shelf.get(entry.key);
      if(!draft||unavailable())throw Error('Missing or changed local paper revision. Import a verified copy.');
      return draft;
    }
    async function select(entry,draft){
      if(!entry.skills.length||unavailable())return;
      if(entry.skills.some(k=>Core.bankIssue(draft.paper,k))){
        const checked=Drafts.inspect(draft);
        if(!checked.skills.length)return details(entry,draft);
        entry={...entry,skills:checked.skills,approved:false,complete:false};
      }
      const issues=PaperMedia.trackIssues(draft.paper.listening);
      if(PaperMedia.blocksPractice(issues)&&entry.skills.every(k=>k==='listening'))return details(entry,draft);
      if((!entry.approved||issues.length)&&!await ask(t('Practise checked sections?','练习已核对的单科？'),
        trackWarnings(issues,t)+t('This copy is for practice only. Check its questions, answer keys and media against your originals before you start.','这份试卷仅限单科练习。开始前，请对照原始材料核对题目、答案和媒体。'),
        t('Checked · Use for practice','已核对，选择练习'),cancel))return;
      if(!unavailable())await onSelect(entry,draft.paper);
    }
    function edit(draft,entry=null){
      if(unavailable())return;
      onEdit({draft,onSave:async value=>{
        const meta=await inspectMedia(value.paper);
        const updated=entry?await shelf.update(entry.key,value):await shelf.add(value);
        await onChange(updated,entry,value.paper);
        return {entry:updated,draft:value,meta};
      }});
    }
    async function importFile(f,previous=null){
      if(!f||unavailable())return;
      if(!f.size||f.size>160*1024**2)return errorBox(t('Choose a non-empty JSON file up to 160 MiB.','请选择非空且不超过 160 MiB 的 JSON 文件。'));
      if(!await ask(previous?t('Import a new revision?','导入新版本？'):t('Open an authorised paper?','打开已授权的试卷？'),
        `<p>${h(f.name)}</p>${t('Use only your own or licensed materials. Review the local preview before saving.','只使用原创或合法获授权的材料，保存前请核对本地预览。')}${previous?`<p>${title(previous)} · ${t('Earlier revisions stay linked to past results.','旧版本仍与历史成绩关联。')}</p>`:''}`,t('Preview','预览'),cancel))return;
      wait(t('Opening paper','正在打开试卷'));
      try{
        let value;
        try{value=JSON.parse((await f.text()).replace(/^\uFEFF/,''))}
        catch{dialog.close();errorBox(t('Cannot read this JSON. Export a single object without comments or Markdown.','无法读取 JSON。请导出单个对象，移除注释和 Markdown 标记。'));return}
        const draft=Drafts.parse(value);
        const meta=await inspectMedia(draft.paper);
        dialog.close();await details(null,draft,meta,previous);
      }catch(e){dialog.close();errorBox(warn(e))}
    }
    function manage(entry){
      const d=modal(`<h2>${title(entry)}</h2><p>v${entry.revision} · ${h(entry.track)}</p>
        <label class="lib-field">${t('Name in this library','本地显示名称')}<input maxlength="300" value="${title(entry)}" id="lib-title"></label>
        <div class="lib-actions">${rb('rename',t('Rename','重命名'),'primary')}${rb('update',t('Import revision','导入新版本'))}</div>
        <p>${t('Drafts include source notes and attached media. Paper v1 includes the complete paper, answer keys and media. Past answers are never included.','草稿包含来源备注与附件。试卷 v1 包含完整试卷、答案和媒体。两者均不含作答记录。')}</p>
        <div class="lib-actions">${rb('export',t('Export draft','导出草稿'))}${entry.complete?rb('v1',t('Export paper v1','导出试卷 v1')):''}</div>
        <div class="actions">${rb('delete',t('Delete paper','删除试卷'),'light danger')}<button class="light" data-close>${t('Close','关闭')}</button></div>`);
      const wire=(key,fn)=>{
        const b=d.querySelector('[data-lib="'+key+'"]');
        if(b)b.onclick=action(b,async()=>{d.close();await fn()});
      };
      const name=d.querySelector('#lib-title');
      wire('rename',async()=>{await shelf.rename(entry.key,name.value);list()});
      wire('update',()=>{
        const pick=$('[data-lib-file]');
        pick.onchange=()=>{const f=pick.files[0];pick.value='';list();importFile(f,entry)};
        pick.click();
      });
      wire('export',async()=>download('OIRP-draft-v1.json',await load(entry)));
      wire('v1',async()=>download('OIRP-paper-v1.json',Core.validate((await load(entry)).paper)));
      wire('delete',async()=>{
        if(!await ask(t('Delete all revisions?','删除该卷的所有版本？'),
          `<p>${title(entry)}</p>${t('Export a copy first if needed. Past scores and answers stay in Results. You will lose the original questions for reviewing those attempts.','如需保留试卷，请先导出。历史成绩和作答将保留，但无法再用对应原题复评。')}`,
          t('Delete all revisions','删除全部版本'),cancel))return;
        wait(t('Removing paper','正在移除试卷'));
        let pending;
        try{
          const result=await shelf.remove(entry.key);
          pending=result.pending;
          await onRemove(result.removed);
        }finally{dialog.close()}
        list();
        if(pending)errorBox(t('Removed from the library. File cleanup will retry next time.','已从题库移除，下次启动会重试清理文件。'));
      });
    }
    function pages(p){
      const line=text=>text?`<p>${h(text)}</p>`:'';
      const options=(bank,kind)=>bank?line(bank.map((s,i)=>Questions.code(kind,i)+' · '+s).join('   /   ')):'';
      const block=(heading,content)=>`<details class="lib-section"><summary>${heading}</summary><div>${content}</div>
        <label><input type="checkbox" data-lib-checked> ${t('I checked this part against my source','已对照原始材料核对这部分内容')}</label></details>`;
      const lr=['listening','reading'].map(name=>(p[name]||[]).map((part,i)=>
        block(label(name)+' '+(i+1)+' &nbsp; '+h(part.title),(part.paragraphs||[]).map(row=>line([row.label,row.text].filter(Boolean).join(' '))).join('')+
        (part.groups||[]).map(g=>`<h4>${h(g.kind)} · ${h(g.title)} ${g.limit?'≤ '+g.limit+' '+t('words','词'):''} ${g.pick?t('Select ','选择 ')+g.pick:''}</h4>
          ${line(g.instruction)}${line(g.columns?.join(' | '))}${options(g.options,g.kind)}
          ${g.figure&&!g.figure.startsWith('data:')?line(g.figure):''}
          ${(g.items||[]).map(q=>`<div class="lib-q"><b>${h(q.n??'—')}</b><div>${h(q.prompt)}${line(q.row?.join(' | '))}${options(q.options,g.kind)}${line(q.explanation)}</div><strong>${h(q.key?.join(' / ')||t('Missing answer','缺答案'))}</strong></div>`).join('')}`).join(''))
        ).join('')).join('');
      const writing=(p.writing||[]).map((task,i)=>block(label('writing')+' '+(i+1)+' · '+(task.min||'—')+' '+t('words','词'),
        line(task.prompt)+(task.chart?line(task.chart.title)+line(task.chart.unit)+line(task.chart.labels?.join(' / '))+
          (task.chart.series||[]).map(row=>line(row.name+' · '+(row.values||[]).join(' / '))).join(''):'')+
        (task.figure&&!task.figure.startsWith('data:')?line(task.figure):''))).join('');
      const sp=p.speaking;
      return lr+writing+(!sp?'':block(label('speaking')+' · 1–3',
        '<h4>1</h4>'+(sp.intro||[]).map(line).join('')+'<h4>2</h4>'+line(sp.card)+(sp.follow||[]).map(line).join('')+
        '<h4>3</h4>'+(sp.discussion||[]).map(line).join('')));
    }
    async function details(entry,draft,meta,previous=null){
      if(!meta){
        wait(t('Checking attachments','正在检查附件'));
        try{meta=await inspectMedia(draft.paper)}finally{dialog.close()}
      }
      if(unavailable())return;
      const {tracks,pictures,duration,timing}=meta;
      const {skills:valid,issues,complete}=Drafts.inspect(draft),p=draft.paper;
      if(entry?.complete&&!complete)entry={...entry,approved:false,complete:false};
      const audioIssues=PaperMedia.trackIssues(p.listening);
      const ready=valid.filter(k=>k!=='listening'||!PaperMedia.blocksPractice(audioIssues));
      const canApprove=complete&&timing&&!audioIssues.length&&entry&&!entry.approved;
      const fromDraft=i=>/^missing\[\d+\]$/.test(i.path);
      const validation=issues.filter(i=>!fromDraft(i)),notes=issues.filter(fromDraft);
      const problemList=(items,heading,help='')=>items.length?`
        <h3>${heading}</h3>${help?'<p>'+help+'</p>':''}
        <ul>${items.map(i=>{
          const source=fromDraft(i)&&draft.missing[+i.path.slice(8,-1)];
          return `<li><code>${h(i.path)}</code> · ${h(source||warn(i.message))}</li>`;
        }).join('')}</ul>`:'';
      root.innerHTML=`<div class="lib-top"><div><button class="inline" data-lib="back">${icon('left',16)} ${back}</button>
        <h1>${title(p)}</h1><p>${h(p.track)} &nbsp; ${entry?'v'+entry.revision+' '+chip(entry,audioIssues.length>0):t('Preview · not saved','预览 · 未保存')}</p></div>
        <div class="lib-actions">${rb('edit',t('Edit paper','编辑试卷'))}${entry?(ready.length?rb('choose',atDesk,'primary'):''):rb('store',previous?t('Save revision','保存为新版本'):t('Save to library','保存到题库'),'primary')}</div></div>
        ${errorLine}
        <div class="lib-tools"><div><h2>${ready.length?t('Ready for practice','可练习的单科'):t('No sections ready for practice','暂无可练习的完整单科')}</h2>
          <p>${ready.map(label).join(' · ')||t('Open the editor to complete a section.','请在编辑器中补齐至少一个单科。')}</p></div>
        <p>${t('Exam mode requires four complete sections, 28–32 minutes of audio, no unresolved items and your review.','严格考试需四科齐全、音轨总时长 28–32 分钟、解决全部待补项并经本人核对。')}</p></div>
        ${trackWarnings(audioIssues,t)}
        ${issues.length?`<details open class="lib-problem"><summary>${t('Items to resolve','待补项')} · ${issues.length}</summary>
          ${problemList(validation,t('Current validation issues','当前校验问题'))}
          ${problemList(notes,t('Draft notes to verify','草稿中的待核对事项'),
            t('Pairing a file keeps these notes. Check each item against the source before removing it in the editor.',
              '配对文件后仍会保留这些记录。请逐项对照原件核实，再到编辑器中移除已解决的记录。'))}
        </details>`:''}
        ${draft.sources.length?`<details class="lib-section"><summary>${t('Source references','来源记录')} · ${draft.sources.length}</summary>${draft.sources.map(s=>`<p>${h(s.ref)} · ${t('Page','页码')} ${h(s.page)} · ${h(s.note)}</p>`).join('')}</details>`:''}
        ${tracks.length||pictures.length?`<div class="lib-media"><h2>${t('Media','媒体')} ${tracks.length?'· '+clock(duration):''}</h2>
          ${tracks.length===4&&!timing?`<p class="lib-problem">${t('Track length allows practice only.','音轨总时长仅适用于练习。')}</p>`:''}
          <p>${t('Include preview time in the tracks. Leave out the final two minutes for checking. OIRP adds them after Part 4.','录音应包含题目预读时间。请排除最后两分钟的核对时间，OIRP 会在第 4 段后单独计时。')}</p>
          <div class="lib-tracks">${tracks.map(a=>`<label>${label('listening')} ${a.part} · ${clock(a.duration)} <audio controls preload="metadata"></audio></label>`).join('')}</div>
          ${pictures.map(p=>`<details><summary>${h(p.path)} · ${p.width} × ${p.height}</summary><img alt="${h(p.path)}"></details>`).join('')}</div>`:''}
        <h2 class="lib-review-title">${t('Compare questions and answers','核对试题与答案')}</h2>
        ${pages(p)}
        ${canApprove?`<div class="lib-approve"><label><input type="checkbox" data-lib-checked> ${t('I checked sources, rights, keys, figures, track order and timing. Part 4 excludes the final two minutes for checking.','已核对来源、授权、答案、插图、音轨顺序和时长。第 4 段不含最后两分钟核对时间。')}</label><div class="lib-actions">
          <span data-lib-progress role="status"></span>${rb('approve',t('Approve for exam mode','确认用于严格考试'),'primary')}</div></div>`:''}`;
      all('.lib-media audio').forEach((el,i)=>el.src=tracks[i].data);
      all('.lib-media img').forEach((el,i)=>el.src=pictures[i].data);
      function silence(){for(const el of all('.lib-media audio'))if(!el.paused)el.pause()}
      for(const el of all('.lib-media audio'))el.onplay=()=>all('.lib-media audio').filter(x=>x!==el&&!x.paused).forEach(x=>x.pause());
      if(canApprove){
        const checks=all('[data-lib-checked]'),b=$('[data-lib="approve"]');
        const update=()=>{
          const count=checks.filter(c=>c.checked).length;
          b.disabled=count!==checks.length;
          $('[data-lib-progress]').textContent=count+' / '+checks.length+' '+t('checked','已核对');
        };
        checks.forEach(c=>c.onchange=update);update();
        bind('approve',async()=>{
          if(!checks.every(c=>c.checked)||!timing||!complete)return;
          silence();
          const approved=await shelf.approve(entry.key,p.listening);
          if(!unavailable())await onSelect(approved,p);
        });
      }else all('[data-lib-checked]').forEach(c=>c.parentElement.remove());
      bind('back',()=>{silence();list()});
      bind('edit',()=>{silence();edit(draft,entry||previous)});
      bind('choose',()=>{silence();return select(entry,draft)});
      bind('store',async()=>{
        silence();wait(t('Saving a local copy','正在保存本地副本'));
        let added;
        try{
          added=previous?await shelf.update(previous.key,draft):await shelf.add(draft);
          await onChange(added,previous,p);
        }finally{dialog.close()}
        await details(added,draft,meta);
      });
      window.scrollTo(0,0);
    }
    list();
    if(file)importFile(file);
    return {details};
  }

  globalThis.PaperLibrary=Object.freeze({open,inspectMedia,trackWarnings});
})();
