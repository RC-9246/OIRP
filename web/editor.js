/* OIRP local paper editor. The library owns persistence and review approval. */
(() => {
  'use strict';

  const skills = ['listening','reading','writing','speaking'];
  const partCounts = {listening:4,reading:3,writing:2};
  const types = [
    ['form','Form completion','表格填空'],['note','Note completion','笔记填空'],
    ['table','Table completion','表格补全'],['flow','Flow-chart completion','流程图填空'],
    ['summary','Summary completion','摘要填空'],['sentence','Sentence completion','句子填空'],
    ['short','Short answer','简答'],['diagram','Diagram labels','示意图标注'],['map','Map labels','地图标注'],
    ['single','Single choice','单选'],['multi','Multiple choice · choose several','多选'],
    ['tfng','True / False / Not Given','判断事实（TRUE / FALSE / NOT GIVEN）'],
    ['ynng','Yes / No / Not Given','判断观点（YES / NO / NOT GIVEN）'],
    ['headings','Match headings','匹配标题'],['information','Match information','匹配信息'],
    ['features','Match features','匹配特征'],['endings','Match sentence endings','匹配句尾'],
    ['matching','Matching','配对'],['select','Drop-down selection','下拉选择']
  ];
  const bankTypes = new Set(['single','multi','headings','information','features','endings','matching','select']);
  const judgement = {tfng:['TRUE','FALSE','NOT GIVEN'],ynng:['YES','NO','NOT GIVEN']};
  const numerals = 'i ii iii iv v vi vii viii ix x xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii xxiv xxv xxvi'.split(' ');
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  const lines = value => value.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  const questions = parts => (parts || []).flatMap(p => (p.groups || []).flatMap(g => g.items || []));
  const blankPart = (skill, i) => skill === 'writing' ? {prompt:'',min:i ? 250 : 150}
    : skill === 'listening' ? {title:'',audio:'',groups:[]} : {title:'',paragraphs:[{text:''}],groups:[]};
  function el(tag, cls, ...children) {
    const out = document.createElement(tag);
    if (cls) out.className = cls;
    out.append(...children.flat().filter(x => x != null && x !== false));
    return out;
  }
  const div = (cls,...xs) => el('div',cls,...xs);
  const row = (...xs) => div('pe-row',...xs);
  const stack = (...xs) => div('pe-stack',...xs);
  const bar = (...xs) => div('pe-bar',...xs);
  const hint = text => el('p','pe-hint',text);
  const heading = text => el('h3','pe-heading',text);
  const panel = (...xs) => el('section','pe-panel',...xs);
  const details = (text,...xs) => el('details','pe-details',el('summary','',text),stack(...xs));
  const marked = (node, path) => { node.dataset.edPath = path; return node; };
  function icon(name) {
    const span = el('span','pe-icon');
    // Only fixed icon names from this file reach UI.icon.
    if (globalThis.UI?.icon) span.innerHTML = UI.icon(name,18);
    return span;
  }

  function open({root,draft:input,tr:t=(en)=>en,onSave,onCancel}) {
    let draft = Drafts.parse(input || Drafts.blank()), paper = draft.paper;
    const parts = {listening:0,reading:0,writing:0};
    const groups = {listening:[],reading:[]};
    const names = {paper:t('Paper details','试卷信息'),listening:t('Listening','听力'),reading:t('Reading','阅读'),
      writing:t('Writing','写作'),speaking:t('Speaking','口语'),sources:t('Sources & gaps','来源与待补项')};
    const typeLabels = types.map(([key,en,zh]) => [key,t(en,zh)]);
    const remove = t('Remove','移除'), add = t('Add','添加');
    const unsaved = t('Unsaved changes','有未保存的修改');
    const onePerLine = t('One per line','每行一项');
    let tab='paper', dirty=false, saved=false, busy=false, closed=false, sourceView=null, modal=null;
    let shell, status, message, body, watcher;
    const isDirty = () => dirty || !!sourceView;
    const unload = e => { if (isDirty()) { e.preventDefault(); e.returnValue = true; } };
    window.addEventListener('beforeunload',unload);
    function disposeAudio() {
      shell?.querySelectorAll('audio').forEach(audio => {
        if (!audio.paused) audio.pause();
        audio.removeAttribute('src');
      });
    }
    function destroy() {
      if (closed) return;
      closed = true;
      watcher?.disconnect();
      window.removeEventListener('beforeunload',unload);
      disposeAudio();
      if (modal) modal.finish(false);
      shell?.remove();
      sourceView?.remove();
      sourceView = null;
    }
    function statusText() { return dirty ? unsaved : saved ? t('Saved','已保存') : t('Local draft','本地草稿'); }
    function changed() {
      dirty = true;
      status.textContent = unsaved;
      status.classList.add('pe-dirty');
    }
    function setBusy(value, label='') {
      busy = value;
      shell.inert = value;
      shell.setAttribute('aria-busy',String(value));
      status.textContent = label || statusText();
      if (value) message.hidden = true;
    }
    function fail(error) {
      message.hidden = false;
      message.textContent = globalThis.LocalText?.error(error,t) || error?.message || String(error);
      message.focus();
    }
    function button(action, label, click, cls='', glyph='') {
      const b = el('button','pe-btn '+cls,glyph && icon(glyph),label);
      b.type = 'button'; b.dataset.edAction = action;
      b.addEventListener('click',event => {
        if (!closed && !busy && (!modal || modal.dialog.contains(b))) click(event);
      });
      return b;
    }
    function confirmChange(title, explanation, yes=remove) {
      if (modal) return Promise.resolve(false);
      return new Promise(resolve => {
        const keep = button('keep',t('Cancel','取消'),()=>finish(false));
        const dialog = el('dialog','pe-dialog',heading(title),hint(explanation),row(keep,
          button('confirm',yes,()=>finish(true),'pe-primary')));
        function finish(ok) {
          modal = null;
          if (dialog.open && dialog.close) dialog.close();
          dialog.remove(); resolve(ok && !closed);
        }
        modal = {dialog,finish};
        dialog.setAttribute('aria-label',title);
        dialog.addEventListener('cancel',e=>{e.preventDefault(); finish(false);});
        shell.append(dialog);
        if (dialog.showModal) dialog.showModal(); else dialog.open = true;
        keep.focus();
      });
    }
    async function requestClose() {
      if (closed || busy || modal) return false;
      if (isDirty() && !(await confirmChange(t('Discard changes?','放弃修改？'),
        t('Edits since the last save will be lost.','上次保存后的修改将丢失。'),t('Discard','放弃修改')))) return false;
      destroy(); onCancel(); return true;
    }
    async function save() {
      setBusy(true,t('Saving…','正在保存…'));
      try {
        await onSave(Drafts.parse(draft));
        dirty = false; saved = true;
        status.classList.remove('pe-dirty');
        if (!shell.isConnected) destroy();
      } catch (err) {
        if (!closed) { setBusy(false); fail(err); }
      } finally {
        if (!closed && busy) setBusy(false);
      }
    }
    function source() {
      try {
        const copy = Drafts.parse(draft);
        if (!globalThis.SourceDesk) throw Error(t('Source tools are unavailable.','来源工具不可用。'));
        disposeAudio();
        const view = div('pe-source-view');
        sourceView = view; shell.replaceChildren(view);
        function back(value, error) {
          if (closed || sourceView !== view) return;
          if (value) {
            try { draft = Drafts.parse(value); paper = draft.paper; changed(); }
            catch (err) { error=err; }
          }
          sourceView = null;
          render();
          if (error) fail(error);
        }
        try {
          const result = SourceDesk.open({root:view,draft:copy,tr:t,skill:skills.includes(tab)?tab:undefined,
            part:(parts[tab] || 0)+1,onDone:value=>back(value),onCancel:()=>back()});
          result?.catch?.(err=>back(null,err));
        } catch (err) { back(null,err); }
      } catch (err) { fail(err); }
    }
    function focusPath(path) {
      if (!path) return;
      const nodes = [...body.querySelectorAll('[data-ed-path]')];
      const node = nodes.find(n=>n.dataset.edPath===path) ||
        nodes.find(n=>n.dataset.edPath.startsWith(path+'.') || n.dataset.edPath.startsWith(path+'[')) ||
        nodes.find(n=>path.startsWith(n.dataset.edPath+'['));
      if (!node) return;
      for (let p=node.parentElement;p && p!==body;p=p.parentElement) if (p.tagName==='DETAILS') p.open=true;
      const target = node.matches('input,textarea,select,button') ? node : node.querySelector('input:not([hidden]),textarea,select,button');
      target?.focus();
    }
    function mutate(fn, path) {
      fn(); changed(); render(typeof path==='function'?path():path);
    }
    function discard(action,label,fn,what=label) {
      return button(action,label,async()=>{
        if (await confirmChange(what,t('This removes the selected content from this draft.','将从本草稿中移除所选内容。'))) mutate(fn);
      },'pe-danger');
    }
    // Fields write only when edited. Opening a sparse draft never fills in its missing answers.
    function field(key,label,value,write,{path=key,options,rows,placeholder='',max,min,step,number=false,help}={}) {
      const node = el(options?'select':rows?'textarea':'input','pe-input');
      node.dataset.edField = key;
      marked(node,path);
      if (options) {
        for (const opt of options) {
          const [id,text] = Array.isArray(opt)?opt:[opt,opt];
          node.append(new Option(text,String(id)));
        }
        if (value!=null && ![...node.options].some(o=>o.value===String(value))) {
          node.append(new Option(t('Check value · ','请核对 · ')+value,String(value)));
        }
      } else {
        node.placeholder = placeholder;
        node.autocomplete='off';
        node.setAttribute('autocorrect','off');
        node.setAttribute('autocapitalize','off');
        node.setAttribute('spellcheck','false');
        if (rows) node.rows=rows;
        if (number) {
          node.type='number'; node.step=step || '1';
          if (min!=null) node.min=min;
          if (max!=null) node.max=max;
        } else if (max) node.maxLength=max;
      }
      node.value = value ?? '';
      node.addEventListener(options?'change':'input',()=>{
        if (closed || busy || modal) return;
        const newValue = number ? (Number.isFinite(node.valueAsNumber) ? node.valueAsNumber : null) : node.value;
        changed(); write(newValue);
      });
      return el('label','pe-field',el('span','pe-label',label),node,help && hint(help));
    }
    const text = (obj,key,path,label,opts={})=>field(opts.name||key,label,obj[key],value=>{
      if (opts.optional && (value==='' || value===null)) delete obj[key]; else obj[key]=value;
    },{...opts,path:path?path+'.'+key:key});
    const list = (obj,key,path,label,opts={})=>field(opts.name||key,label,obj[key]?.join('\n'),value=>{
      const values = lines(value);
      if (opts.optional && !values.length) delete obj[key]; else obj[key]=values;
    },{rows:3,placeholder:onePerLine,...opts,path:path+'.'+key});
    const addButton = (name,label,fn,path)=>button('add-'+name,'+ '+label,()=>mutate(fn,path),'pe-add');
    function moveButtons(items,i,kind,after=()=>{}) {
      return [-1,1].map(delta=>{
        const buttonName=delta<0?t('Move up','上移'):t('Move down','下移');
        const b=button('move-'+kind,delta<0?'↑':'↓',()=>mutate(()=>{
          items.splice(i+delta,0,items.splice(i,1)[0]); after(i+delta);
        }),'pe-small');
        b.disabled=!items[i+delta]; b.title=buttonName; b.setAttribute('aria-label',buttonName);
        return b;
      });
    }
    function addSkill(name) {
      tab=name;
      paper[name] = name==='speaking'?{intro:[],card:'',follow:[],discussion:[]}:
        Array.from({length:partCounts[name]},(_,i)=>blankPart(name,i));
      if (name in parts) parts[name]=0;
      if (name in groups) groups[name]=[];
    }
    function metadata() {
      const id = text(paper,'id','',t('Paper ID','试卷编号'),{max:80,placeholder:'bridge-01',
        help:t('Use letters, numbers, dots, hyphens or underscores.','限英文字母、数字、点、连字符或下划线。')});
      const generate = button('generate-id',t('Generate','自动生成'),()=>{
        const bytes = crypto.getRandomValues(new Uint8Array(6));
        mutate(()=>paper.id='paper-'+[...bytes].map(b=>b.toString(16).padStart(2,'0')).join(''),'id');
      },'pe-small');
      const control = id.querySelector('input');
      generate.disabled=!!paper.id;
      control.addEventListener('input',()=>generate.disabled=!!control.value);
      return stack(panel(heading(names.paper),
        text(paper,'title','',t('Title','试卷名称'),{max:300,placeholder:t('Name this paper','为试卷命名')}),
        div('pe-grid',div('pe-id',id,generate),
          text(paper,'track','',t('Test type','考试类别'),{options:[['Academic',t('Academic','学术类（Academic）')],['General Training',t('General Training','培训类（General Training）')]]}))),
        panel(heading(t('Sections','考试科目')),hint(t('Build a single section for practice or prepare all four. Save unfinished work as a draft.',
          '可单独编写练习科目，也可制作完整四科试卷。未完成的内容可以保存为草稿。')),
          div('pe-grid',skills.map(name=>{
            const b=button('open-skill','',()=>{
              if (!paper[name]) mutate(()=>addSkill(name)); else {tab=name; render();}
            },'pe-section');
            b.dataset.edSkill=name;
            b.append(icon(name),el('strong','',names[name]),el('span','pe-trailing',paper[name]?summary(name):add),icon('chevron'));
            return b;
          }))),
        div('pe-note',icon('lock'),hint(t('Use only material you own or have permission to use. Editing and file pairing happen on this device.',
          '仅使用原创或已获授权的材料。编卷与媒体配对均在本机完成。'))));
    }
    const isTrack = value => /^data:audio\/(?:mp4|mpeg|wav);base64,/.test(value);
    function mediaBytes() {
      let bytes=0;
      const count=data=>{
        if (data?.startsWith('data:')) bytes+=(data.length-data.indexOf(',')-1)*.75-(data.endsWith('==')?2:data.endsWith('=')?1:0);
      };
      for (const part of [...paper.listening||[],...paper.reading||[]]) {
        count(part.audio);
        part.groups?.forEach(g=>count(g.figure));
      }
      paper.writing?.forEach(task=>count(task.figure));
      return bytes;
    }
    function media(obj, path, audio=false) {
      const kind=audio?'audio':'image', key=audio?'audio':'figure', value=obj[key];
      const embedded=audio ? isTrack(value) : value?.startsWith('data:image/png;base64,');
      const input=el('input','pe-file');
      const pick=t(audio?'Choose recording':'Choose image',audio?'选择音轨':'选择图片');
      input.type='file'; input.dataset.edFile=kind; input.setAttribute('aria-label',pick);
      input.accept=audio?'.wav,.mp3,.m4a,.mp4,audio/wav,audio/mpeg,audio/mp4':'.png,image/png';
      input.hidden=true;
      const choose=button('choose-'+kind,embedded?t('Replace','替换'):pick,()=>input.click(),'','upload');
      const zone=marked(div('pe-drop',row(input,choose,hint(audio?
        t('Or drop WAV, MP3 or M4A · up to 32 MiB','或拖入 WAV、MP3 或 M4A · 最大 32 MiB'):
        t('Or drop a PNG · up to 4 MiB','或拖入 PNG · 最大 4 MiB')))),path+'.'+key);
      const alert=el('p','pe-error'); alert.hidden=true; alert.setAttribute('role','alert');
      zone.append(alert);
      if (embedded) {
        if (audio) {
          const player=el('audio','pe-audio'), duration=hint(t('Reading duration…','正在读取时长…'));
          player.controls=true; player.preload='metadata'; player.setAttribute('aria-label',t('Preview recording','试听音轨'));
          player.addEventListener('loadedmetadata',()=>{
            const seconds=Math.round(player.duration);
            duration.textContent=Number.isFinite(seconds)?
              t('Duration ','音频时长 ')+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):
              t('Duration unavailable','无法读取时长');
          });
          player.addEventListener('error',()=>duration.textContent=t('Playback failed. Check this recording.','无法播放，请检查音轨。'));
          player.src=value;
          zone.append(player,duration);
        } else {
          const img=el('img','pe-preview');
          img.alt=t('Illustration preview','插图预览'); img.src=value;
          img.addEventListener('error',()=>{alert.hidden=false;alert.textContent=t('Image unavailable','无法预览图片');});
          zone.append(img);
        }
      } else if (audio) zone.append(hint(value?t('Awaiting local file · ','待配对本地文件 · ')+value:t('Recording missing','待添加音轨')));
      else zone.append(text(obj,'figure',path,t('Text figure or image reference','文字图示或图片编号'),{
        optional:true,rows:2,max:24000,placeholder:'image:bridge'}));
      if (Object.hasOwn(obj,key) && (!audio || value)) {
        zone.append(discard('remove-'+kind,audio?t('Clear recording','移除音轨'):t('Remove figure','移除插图'),
          ()=>{ if (audio) obj.audio=null; else delete obj.figure; }));
      }
      async function read(files) {
        if (busy || closed || modal || !files.length) return;
        alert.hidden=true;
        setBusy(true,t('Checking file…','正在验证文件…'));
        try {
          if (files.length!==1) throw Error(t('Select one file at a time.','请一次选择一个文件。'));
          if (!globalThis.PaperMedia) throw Error(t('Media tools are unavailable.','媒体工具不可用。'));
          const {data}=await PaperMedia.read(files[0],kind);
          if (closed) return;
          if (audio?!isTrack(data):!data?.startsWith('data:image/png;base64,')) throw Error(t('Unsupported file.','不支持该文件。'));
          // Check the overall v1 media budget before losing the previous pairing.
          const previous=obj[key], owned=Object.hasOwn(obj,key);
          obj[key]=data;
          if (mediaBytes()>96*1024*1024) {
            if (owned) obj[key]=previous; else delete obj[key];
            throw Error(t('All media together must fit in 96 MiB.','试卷媒体总大小不能超过 96 MiB。'));
          }
          changed(); render(path+'.'+key);
        } catch (err) {
          alert.textContent=globalThis.LocalText?.error(err,t) || err.message || String(err); alert.hidden=false;
        } finally {
          if (!closed && busy) setBusy(false);
          input.value='';
        }
      }
      input.addEventListener('change',()=>read([...input.files]));
      zone.addEventListener('dragover',e=>{e.preventDefault();zone.classList.add('pe-over');});
      zone.addEventListener('dragleave',()=>zone.classList.remove('pe-over'));
      zone.addEventListener('drop',e=>{e.preventDefault();zone.classList.remove('pe-over');read([...e.dataTransfer.files]);});
      return zone;
    }
    function figure(obj,path) {
      const detail=details(t('Illustration','插图'),media(obj,path));
      detail.open=Object.hasOwn(obj,'figure');
      return detail;
    }
    function recording(part,i,path) {
      const options=[['',t('Choose a part…','选择分段…')]];
      paper.listening.forEach((other,j)=>{
        if (j!==i && (isTrack(part.audio) || isTrack(other.audio))) options.push([j,t('Part ','第 ')+(j+1)+t('',' 段')]);
      });
      const box=panel(heading(t('Recording','听力音轨')),media(part,path,true));
      if (!isTrack(part.audio)) {
        const prefix='audio/part'+(i+1);
        box.append(field('audio-reference',t('Unpaired track reference','待配对音轨占位'),part.audio || '',value=>{
          mutate(()=>part.audio=value || null);
        },{options:[['',t('No reference','不指定')],prefix+'.m4a',prefix+'.wav']}));
      }
      if (options.length>1) box.append(field('swap-audio',t('Swap recording with','与其他分段交换音轨'),'',async value=>{
        if (value==='') return;
        const other=paper.listening[Number(value)];
        if (await confirmChange(t('Swap recordings?','交换音轨？'),t('Questions stay in their current parts. Play both recordings to verify the order.',
          '题目将留在原分段。交换后请试听两段音频并核对顺序。'),t('Swap','交换'))) {
          // Unpaired placeholders are tied to the slot number by the v1 reader.
          const relocate=(v,destination)=>isTrack(v)?v:v?.replace(/^audio\/part\d+/, 'audio/part'+(destination+1)) || null;
          mutate(()=>{[part.audio,other.audio]=[relocate(other.audio,i),relocate(part.audio,Number(value))];});
        } else if (!closed) render();
      },{options}));
      return box;
    }
    function passage(part,path) {
      const paragraphs=part.paragraphs || [];
      const box=details(t('Passage','文章')+' · '+paragraphs.length,
        paragraphs.map((para,j)=>{
          const at=path+'.paragraphs['+j+']';
          return div('pe-item',bar(text(para,'label',at,t('Label','段落标签'),{optional:true,max:80,placeholder:t('Optional','选填')}),
            row(...moveButtons(paragraphs,j,'paragraph'),discard('remove-paragraph',remove,()=>{
              paragraphs.splice(j,1);
              if (tab==='listening' && !paragraphs.length) delete part.paragraphs;
            }))),text(para,'text',at,t('Paragraph ','段落 ')+(j+1),{name:'paragraph',rows:4,max:20000}));
        }),
        paragraphs.length<120 && addButton('paragraph',t('Paragraph','段落'),()=>{(part.paragraphs??=[]).push({text:''});},
          ()=>path+'.paragraphs['+(part.paragraphs.length-1)+'].text'));
      box.open=tab==='reading' && !(part.groups?.length);
      return box;
    }
    function answer(q,group,path) {
      const bank=q.options||group.options;
      const codes=judgement[group.kind] || (bank?.length && (group.kind==='headings'?numerals:letters).slice(0,bank.length));
      const label=t('Answer key','正确答案');
      if (codes && (q.key?.length||0)<=1) {
        const options=[['',t('Check source…','待核对…')],...codes.map((c,i)=>[c,
          judgement[group.kind]?c:c+' · '+bank[i]])];
        return field('key',label,q.key?.[0]||'',value=>q.key=value?[value]:[],{path:path+'.key',options});
      }
      return list(q,'key',path,t('Accepted answers','可接受答案'),{rows:2,help:codes?
        t('Keep one valid choice.','请保留一个有效选项。'):t('One exact variant per line.','每行填写一个可接受答案。')});
    }
    function question(group,j,path) {
      const q=group.items[j], at=path+'.items['+j+']';
      const number=text(q,'n',at,t('Number','题号'),{number:true,min:1,max:40});
      const box=div('pe-item',bar(number,row(...moveButtons(group.items,j,'question'),
        discard('remove-question',remove,()=>group.items.splice(j,1),t('Remove question?','移除题目？')))));
      const prompt=text(q,'prompt',at,t('Question','题干'),{rows:2,max:3000,placeholder:group.kind==='multi'?
        t('Optional for multiple choice','多选题可留空'):t('Use ___ for a blank','用 ___ 表示填空处')});
      const key=div('pe-key',answer(q,group,at));
      box.append(div('pe-split',prompt,key));
      if (group.columns?.length || q.row) box.append(list(q,'row',at,t('Table cells','表格单元格'),{optional:true,
        help:t('One cell per line, with a single ___ in the row.','每行输入一格，整行只保留一个 ___。')}));
      const extra=details(t('Options & explanation','单题选项与解析'));
      const content=extra.lastElementChild;
      if (q.options || (!group.options && !judgement[group.kind] && group.kind!=='multi')) {
        const options=list(q,'options',at,t('Choices for this question','本题选项'),{optional:true,name:'item-options',
          help:t('Enter choice text in order. Codes are added automatically.','按原顺序填写选项内容，系统会自动添加编号。')});
        options.addEventListener('input',()=>key.replaceChildren(answer(q,group,at)));
        content.append(options);
      }
      content.append(text(q,'explanation',at,t('Explanation','解析'),{optional:true,rows:2,max:4000}));
      extra.open=!!q.options || !!q.explanation;
      box.append(extra);
      const label=tab+'.'+q.n;
      const refs=draft.sources.filter(({ref})=>q.n && (ref===label || ref===label+'.key'));
      if (refs.length) box.append(div('pe-note',icon('note'),stack(refs.map(ref=>hint([ref.ref,ref.page,ref.note].filter(Boolean).join(' · '))))));
      return box;
    }
    function groupEditor(part,i,j,path) {
      const group=part.groups[j], items=group.items || [];
      const select=field('kind',t('Question type','题型'),group.kind||'',key=>{
        group.kind=key; render(path+'.kind');
      },{options:[['',t('Select a type…','选择题型…')],...typeLabels],path:path+'.kind'});
      const box=panel(bar(heading(t('Group ','题组 ')+(j+1)),row(...moveButtons(part.groups,j,'group',to=>groups[tab][i]=to),
        discard('remove-group',t('Remove group','移除题组'),()=>part.groups.splice(j,1)))),
        div('pe-grid',select,text(group,'title',path,t('Group title','题组标题'),{max:2000,optional:true,placeholder:t('Optional','选填')})),
        text(group,'instruction',path,t('Instructions','答题说明'),{rows:2,max:2000}));
      const opts=div('pe-grid',text(group,'limit',path,t('Word limit','答案字数上限'),{number:true,min:1,max:100,optional:true,
        placeholder:t('No limit','不限')}));
      if (group.kind==='multi' || group.pick!=null) opts.append(text(group,'pick',path,t('Number to choose','需选几项'),{
        number:true,min:2,max:26,optional:true,help:group.kind==='multi'?t('Add one numbered question for each correct choice.','每个正确选项占一个题号。'):
          t('Clear this when leaving multiple choice.','改为其他题型后请清空此处。')}));
      box.append(opts);
      // Always show existing optional fields so imported or retyped groups can be repaired without losing data.
      const refresh=()=>{
        box.querySelectorAll('.pe-key').forEach((node,index)=>node.replaceChildren(answer(items[index],group,path+'.items['+index+']')));
      };
      if (!judgement[group.kind] || group.options) {
        const bank=list(group,'options',path,t('Shared choices','共用选项'),{optional:true,
          help:bankTypes.has(group.kind)?t('One choice per line. Keep the source order and omit the letter codes.','每行一个选项。保留原顺序，省略选项编号。'):
            t('Optional. Clear unused choices when changing question type.','选填。改题型后请清除不再使用的选项。')});
        bank.addEventListener('input',refresh);
        const wrap=details(t('Choice bank','选项库'),bank);
        wrap.open=bankTypes.has(group.kind) || !!group.options;
        box.append(wrap);
      }
      if (group.kind==='table' || group.columns) {
        const columns=list(group,'columns',path,t('Column headings','列标题'),{optional:true});
        columns.addEventListener('change',()=>{
          // Update the cell controls separately so changing focus never swallows a click.
          box.querySelectorAll('.pe-key').forEach((key,index)=>{
            const item=items[index], rowBox=key.closest('.pe-item');
            if (!rowBox.querySelector('[data-ed-field="row"]') && group.columns?.length) {
              rowBox.querySelector('.pe-split').after(list(item,'row',path+'.items['+index+']',t('Table cells','表格单元格'),
                {optional:true,help:t('One cell per line, with a single ___ in the row.','每行输入一格，整行只保留一个 ___。')}));
            }
          });
        });
        box.append(columns);
      }
      box.append(figure(group,path),heading(t('Questions','题目')+' · '+items.length));
      items.forEach((_,k)=>box.append(question(group,k,path)));
      if (questions(paper[tab]).length<40) {
        const add=addButton('question',t('Question','题目'),()=>{
          const used=new Set(questions(paper[tab]).map(q=>q.n));
          let n=tab==='listening'?i*10+1:1;
          while (used.has(n) && n<=40) n++;
          (group.items??=[]).push({n:n<=40?n:null,prompt:'',key:[]});
        },()=>path+'.items['+(group.items.length-1)+'].prompt');
        box.append(marked(add,path+'.items'));
      }
      return box;
    }
    async function renumber() {
      if (!await confirmChange(t('Renumber this section?','为本科目重新编号？'),
        t('Number questions in display order. Source and gap labels for questions and keys follow unique old numbers only. Check duplicate numbers manually.',
          '按显示顺序重新编号。题目和答案的来源及待补项标签只跟随唯一的旧题号，重复题号请手动核对。'),t('Renumber','重新编号'))) return;
      mutate(()=>{
        const sequence=questions(paper[tab]), refs=new Map();
        sequence.forEach((q,i)=>{
          const old=tab+'.'+q.n;
          if (q.n) {
            const next=refs.has(old)?null:tab+'.'+(i+1);
            refs.set(old,next);
            refs.set(old+'.key',next && next+'.key');
          }
          q.n=i+1;
        });
        const remap=ref=>refs.get(ref) || ref;
        draft.sources.forEach(note=>{ note.ref=remap(note.ref); });
        // Only a leading gap label can move. Printed numbers in the explanation stay intact.
        const label=/^(\s*)((?:reading|listening)\.\d+(?:\.key)?)(?=$|\s*[—–:：]|\s+-\s)/;
        draft.missing=draft.missing.map(item=>item.replace(label,(_,space,ref)=>space+remap(ref)));
      });
    }
    function objective(part,i,path) {
      const count=questions([part]).length;
      const box=stack(panel(bar(heading(t('Part ','第 ')+(i+1)+t('',' 部分')),
        hint(t('Questions · ','题数 · ')+count+(tab==='listening'?' / 10':''))),
        text(part,'title',path,t('Part title','分段标题'),{max:300,name:'part-title'}),
        passage(part,path)));
      if (tab==='listening') box.append(recording(part,i,path));
      const items=part.groups||[];
      const idx=groups[tab][i]=Math.min(groups[tab][i]||0,Math.max(0,items.length-1));
      const picker=row(...items.map((group,j)=>{
        const b=button('group',t('Group ','题组 ')+(j+1)+' · '+(group.items?.length||0),
          ()=>{groups[tab][i]=j; render(path+'.groups['+j+'].kind');},'pe-choice');
        b.setAttribute('aria-pressed',String(idx===j));
        b.title=group.title||typeLabels.find(([key])=>key===group.kind)?.[1]||'';
        return b;
      }));
      if (items.length<40) picker.append(marked(addButton('group',t('Group','题组'),()=>{
        groups[tab][i]=(part.groups??=[]).push({kind:'',instruction:'',items:[]})-1;
      },()=>path+'.groups['+groups[tab][i]+'].kind'),path+'.groups'));
      box.append(picker);
      if (items.length) box.append(groupEditor(part,i,idx,path+'.groups['+idx+']'));
      return box;
    }
    function chartEditor(task,path) {
      const chart=task.chart;
      const at=path+'.chart';
      const labels=chart.labels||[], series=chart.series||[];
      const count=Math.max(labels.length,...series.map(s=>s.values?.length || 0));
      const table=el('table','pe-chart');
      const cell=(tag,...content)=>el(tag,'',...content);
      const heads=series.map((s,j)=>cell('th',
        text(s,'name',at+'.series['+j+']',t('Series ','系列 ')+(j+1),{name:'series-name',max:120}),
        discard('remove-series',remove,()=>series.splice(j,1),t('Remove this series?','移除该系列？'))));
      table.append(el('thead','',el('tr','',cell('th',t('Category','类别')),heads,cell('th',''))));
      const tbody=el('tbody','');
      for (let i=0;i<count;i++) {
        const label=field('chart-label',t('Label ','标签 ')+(i+1),labels[i],v=>{
          const list=chart.labels??=[];
          while (list.length<=i) list.push('');
          list[i]=v;
        },{path:at+'.labels['+i+']',max:120});
        const values=series.map((s,j)=>cell('td',field('chart-value',t('Value ','数值 ')+(i+1)+' · '+(j+1),s.values?.[i],v=>{
          const list=s.values??=[];
          while (list.length<=i) list.push(null);
          list[i]=v;
        },{path:at+'.series['+j+'].values['+i+']',number:true,min:-1e15,max:1e15,step:'any'})));
        tbody.append(el('tr','',cell('td',label),values,cell('td',discard('remove-label',remove,()=>{
          labels.splice(i,1); series.forEach(s=>s.values?.splice(i,1));
        },t('Remove this row?','移除本行？')))));
      }
      table.append(tbody);
      return panel(bar(heading(t('Chart data','图表数据')),discard('remove-chart',t('Remove chart','移除图表'),()=>delete task.chart)),
        div('pe-grid',text(chart,'title',at,t('Chart title','图表标题'),{name:'chart-title',max:300}),
          text(chart,'unit',at,t('Unit','单位'),{max:100})),
        chart.unit===undefined && button('no-unit',t('Mark as unitless','标记为无单位'),()=>mutate(()=>chart.unit=''),'pe-small'),
        div('pe-scroll',table),
        row(count<40 && addButton('label',t('Row','行'),()=>{
          chart.labels??=[];
          while (chart.labels.length<=count) chart.labels.push('');
          series.forEach(s=>{
            s.values??=[];
            while (s.values.length<=count) s.values.push(null);
          });
        },at+'.labels['+count+']'),
        series.length<12 && addButton('series',t('Series','系列'),()=>{
          (chart.series??=[]).push({name:'',values:Array(count).fill(null)});
        },at+'.series['+series.length+'].name')));
    }
    function writing(task,i,path) {
      const min=i?250:150;
      const box=stack(panel(bar(heading(t('Task ','任务 ')+(i+1)),hint(t('Minimum ','至少 ')+min+t(' words',' 词'))),
        task.min!==min && marked(button('fix-min',t('Set required minimum','设定规定最低字数'),
          ()=>mutate(()=>task.min=min),'pe-add'),path+'.min'),
        text(task,'prompt',path,t('Writing prompt','写作题目'),{rows:7,max:10000}),
        figure(task,path)));
      if (task.chart) box.append(chartEditor(task,path));
      else box.append(addButton('chart',t('Chart','图表'),()=>{
        task.chart={title:'',unit:'',labels:[''],series:[{name:'',values:[null]}]};
      },path+'.chart.title'));
      return box;
    }
    function speaking() {
      const s=paper.speaking;
      const prompts=(key,label)=>list(s,key,'speaking',label,{rows:4,help:t('One question per line.','每行填写一个问题。')});
      return stack(panel(heading(t('Part 1 · Interview','第一部分 · 访谈')),prompts('intro',t('Opening questions','开场问题'))),
        panel(heading(t('Part 2 · Long turn','第二部分 · 个人陈述')),
          text(s,'card','speaking',t('Cue card','话题卡'),{rows:5,max:4000}),prompts('follow',t('Follow-up questions','追问'))),
        panel(heading(t('Part 3 · Discussion','第三部分 · 讨论')),prompts('discussion',t('Discussion questions','讨论问题'))));
    }
    function section() {
      const data=paper[tab];
      if (!data) return panel(heading(names[tab]),hint({
        listening:t('Four recordings, ten questions in each part.','四段音轨，每段 10 题。'),
        reading:t('Three passages and forty questions.','三篇文章，共 40 题。'),
        writing:t('Two writing tasks with optional illustrations and charts.','两项写作任务，可添加插图和图表。'),
        speaking:t('Interview, cue card, follow-up and discussion questions.','访谈、话题卡、追问和讨论。')
      }[tab]),addButton('skill',names[tab],()=>addSkill(tab)));
      const controls=row();
      const head=bar(heading(names[tab]),controls);
      if (groups[tab]) controls.append(hint(questions(data).length+' / 40'),
        button('renumber',t('Renumber','重新编号'),renumber,'pe-small'));
      controls.append(discard('remove-skill',t('Remove section','移除科目'),()=>{delete paper[tab];},
        t('Remove this entire section?','移除整个科目？')));
      if (tab==='speaking') return stack(head,speaking());
      const i=parts[tab]=Math.min(parts[tab]||0,Math.max(0,data.length-1));
      const partName=tab==='writing'?t('Task ','任务 '):t('Part ','分段 ');
      const picker=row(...data.map((_,j)=>{
        const b=button('part',partName+(j+1),()=>{parts[tab]=j;render(tab+'['+j+']');},'pe-choice');
        b.setAttribute('aria-pressed',String(i===j));
        return b;
      }));
      if (data.length<partCounts[tab]) picker.append(addButton('part',partName+(data.length+1),()=>{
        parts[tab]=data.push(blankPart(tab,data.length))-1;
      }));
      const path=tab+'['+i+']';
      return stack(head,picker,data[i] && (tab==='writing'?writing:objective)(data[i],i,path));
    }
    function sourceNotes() {
      const {sources,missing}=draft;
      const addSource=()=>addButton('source',t('Source','来源'),()=>sources.push({ref:'',page:'',note:''}),
        'sources['+sources.length+'].ref');
      const gaps=panel(bar(heading(t('Unresolved items','待补项')+' · '+missing.length),
        missing.length<512 && addButton('missing',t('Missing item','待补项'),()=>missing.push(''),'missing['+missing.length+']')),
        hint(t('Keep each gap until you have checked it against the source. Unresolved items block the full exam.',
          '核对原始材料前请保留待补项。未解决的待补项会阻止完整考试。')));
      missing.forEach((item,i)=>gaps.append(bar(field('missing',t('Item ','待补项 ')+(i+1),item,v=>missing[i]=v,
        {rows:2,max:500,path:'missing['+i+']'}),discard('remove-missing',t('Resolve','标记已解决'),()=>missing.splice(i,1),
          t('Remove this resolved item?','已核实并移除此项？')))));
      const notes=panel(bar(heading(t('Source references','来源备注')+' · '+sources.length),sources.length<512 && addSource()),
        hint(t('Use a reference such as reading.1 to link a note to a question. Keep page numbers and short text here.',
          '以 reading.1 等编号关联题目，在此记录原始页码与必要摘录。')));
      sources.forEach((src,i)=>{
        const path='sources['+i+']';
        notes.append(div('pe-item',bar(text(src,'ref',path,t('Reference','关联编号'),{max:120,placeholder:'reading.1'}),
          text(src,'page',path,t('Page','页码'),{max:80}),discard('remove-source',remove,()=>sources.splice(i,1))),
          text(src,'note',path,t('Source note','来源备注'),{rows:2,max:1200})));
      });
      if (sources.length>2 && sources.length<512) notes.append(addSource());
      return stack(gaps,notes);
    }
    function jump(path) {
      path=path.replace(/^draft\./,'');
      const match=/^(\w+)(?:\[(\d+)\])?(?:\.groups\[(\d+)\])?/.exec(path);
      if (skills.includes(match?.[1])) {
        tab=match[1];
        if (match[2]) parts[tab]=Number(match[2]);
        if (match[3] && groups[tab]) groups[tab][parts[tab]]=Number(match[3]);
      } else tab=['sources','missing'].includes(match?.[1])?'sources':'paper';
      render(path);
    }
    function review() {
      const report=Drafts.inspect(draft);
      const ready=report.skills.map(s=>names[s]).join(' · ');
      const box=panel(heading(t('Check draft','检查草稿')),
        hint(ready?t('Sections passing format checks · ','格式检查通过 · ')+ready:t('No complete sections yet.','暂无通过格式检查的科目。')),
        hint(t('Open an item to correct it. Check every answer and recording yourself before approval in the library.',
          '点击条目可跳转修改。请在题库中确认前逐一核对答案与音轨。')));
      if (!report.issues.length) {
        box.append(div('pe-note',icon('tick'),t('No format issues found.','未发现格式问题。')));
        return box;
      }
      const translated={
        'Add a paper identifier.':'请填写试卷编号。','Add a title.':'请填写试卷名称。','Add at least one skill.':'请添加至少一个科目。',
        'Add text.':'请填写文字。','Add at least one entry.':'请添加至少一项。','Provide both writing tasks.':'请补全两项写作任务。',
        'Provide 40 questions.':'请补全 40 题。','Provide 10 questions per listening part.':'每段听力应有 10 题。',
        'Check the answer against the source.':'请对照原文核实答案。','Resolve this missing item.':'请核对此待补项。',
        'Attach the image or remove the empty field.':'请配对图片或移除空插图。','Add a numeric value.':'请填写数值。',
        'Provide one value per label.':'每个标签需要一个数值。','Add a unit or an empty string.':'请填写单位或标记为无单位。'
      };
      box.append(heading(t('Needs review','待核对')+' · '+report.issues.length));
      for (const {path,message} of report.issues) {
        const b=button('jump','',()=>jump(path),'pe-issue');
        const desc=Object.hasOwn(translated,message)?translated[message]:message
          .replace(/^Expected question (\d+)\.$/,'题号应为 $1。')
          .replace(/^Expected (\d+) words\.$/,'字数应为 $1。')
          .replace(/^Provide (\d+) parts\.$/,'需要 $1 个分段。')
          .replace(/^Attach the audio for part (\d+)\.$/,'请配对第 $1 段音频。');
        const missing=/^missing\[(\d+)\]$/.exec(path);
        const note=missing && draft.missing[Number(missing[1])];
        const explanation=note || (desc!==message?t(message,desc):globalThis.LocalText?.error(message,t) || message);
        b.append(el('code','',path),el('span','',explanation),icon('chevron'));
        box.append(b);
      }
      return box;
    }
    function summary(key) {
      if (key==='sources') return String(draft.sources.length+draft.missing.length);
      if (!paper[key]) return '';
      if (groups[key]) return questions(paper[key]).length+' / 40';
      if (key==='writing') return paper.writing.filter(x=>x.prompt?.trim()).length+' / 2';
      if (key==='speaking') {
        const s=paper.speaking;
        return [s.intro?.length,s.card?.trim()&&s.follow?.length,s.discussion?.length].filter(Boolean).length+' / 3';
      }
      return '';
    }
    function render(path) {
      if (closed) return;
      disposeAudio();
      status=el('span',dirty?'pe-status pe-dirty':'pe-status',statusText());
      status.setAttribute('role','status');
      message=el('p','pe-error');message.hidden=true;message.setAttribute('role','alert');message.tabIndex=-1;
      const header=div('pe-top',row(button('cancel',t('Back','返回'),requestClose,'pe-back','left'),
        el('h2','pe-title',t('Paper editor','编卷器')),status),
        row(button('source',t('PDF & text','PDF 与文本'),source,'','upload'),
          button('check',t('Check draft','检查草稿'),()=>{tab='review';render();},'','tick'),
          button('save',t('Save draft','保存草稿'),save,'pe-primary')));
      const nav=el('nav','pe-nav');nav.setAttribute('aria-label',t('Paper sections','试卷科目'));
      Object.entries(names).forEach(([name,label])=>{
        const b=button('tab',label,()=>{
          tab=name; render();
          const selected=shell.querySelector('[data-ed-tab][aria-pressed="true"]');
          selected?.focus({preventScroll:true});
          if (body.getBoundingClientRect().top<0) body.scrollIntoView?.({block:'start'});
        },'pe-tab',name==='paper'?'grid':name==='sources'?'note':name);
        b.dataset.edTab=name; b.setAttribute('aria-pressed',String(tab===name));
        const text=summary(name);
        if (text) b.append(el('span','pe-count',text));
        nav.append(b);
      });
      body=div('pe-body');
      body.tabIndex=-1;
      const view=tab==='paper'?metadata:tab==='sources'?sourceNotes:tab==='review'?review:section;
      body.append(view());
      const next=div('pe',header,message,div('pe-main',nav,body));
      // Dropping an unmatched file outside a pairing control must not navigate away from unsaved work.
      for (const name of ['dragover','drop']) next.addEventListener(name,e=>{
        if (e.dataTransfer?.types?.includes('Files')) e.preventDefault();
      });
      next.addEventListener('keydown',e=>{
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==='s' && !e.isComposing) {
          e.preventDefault();
          if (!closed && !busy && !modal && !sourceView) save();
        }
      });
      if (shell) shell.replaceWith(next); else root.replaceChildren(next);
      shell=next;
      if (path) focusPath(path);
    }
    render();
    if (shell.isConnected) {
      watcher=new MutationObserver(()=>{ if (!shell.isConnected) destroy(); });
      watcher.observe(document.documentElement,{childList:true,subtree:true});
    }
    return Object.freeze({isDirty,requestClose,destroy});
  }
  globalThis.PaperEditor=Object.freeze({open});
})();
