// Word indices come from the MIT adaptation in words.js. Persist only offsets
// and user text, never a DOM tree, HTML selection or live Range.
(() => {
  'use strict';

  function mount({area,side,marks,save,tr=(en)=>en}) {
    const {icon,$,$$,h}=UI;
    const controller=new AbortController(), {signal}=controller;
    const listen=(node,type,fn,capture=false)=>node.addEventListener(type,fn,{capture,signal});
    const words=[], gaps=[];
    // Text leaves only. Never rebuild an ancestor of an input, option or figure.
    const blocks=$$('[data-annotate]',area).filter(el=>
      !el.closest('input,textarea,button,select,svg,[contenteditable="true"]') &&
      [...el.children].every(node=>node.matches('span[data-w],span[data-an-space]')));
    const stream=Words.tokenize(blocks.map(el=>({text:el.textContent})));
    stream.paragraphs.forEach(({tokens},i)=>{
      const fragment=document.createDocumentFragment();
      let previous=-1;
      for (const token of tokens) {
        if (token.space && previous<0) { fragment.append(token.text);continue; }
        const node=document.createElement('span');
        node.textContent=token.text;
        if (token.space) { node.dataset.anSpace='';gaps[previous]=node; }
        else {
          node.dataset.w=String(token.index);
          words[token.index]=node;
          previous=token.index;
        }
        fragment.append(node);
      }
      blocks[i].replaceChildren(fragment);
    });
    const valid=r=>r && Number.isInteger(r.start) && Number.isInteger(r.end) &&
      r.start>=0 && r.end>=r.start && r.end<words.length;
    for (const type of ['highlights','underlines','notes']) {
      marks[type]=Array.isArray(marks[type])?marks[type].filter(valid):[];
    }
    function paint() {
      for(const [type,style] of [['highlights','an-highlight'],['underlines','an-underline'],['notes','an-note']]){
        const coverage=Words.coverageSet(marks[type]);
        words.forEach((node,i)=>{
          node.classList.toggle(style,coverage.has(i));
          gaps[i]?.classList.toggle(style,coverage.has(i) && coverage.has(i+1));
        });
      }
    }
    paint();

    let popup=null;
    side.classList.add('annotation-side');
    const dismiss=()=>{popup?.remove();popup=null;};
    function close(){dismiss();side.hidden=true;}
    const quote=({start,end})=>{
      const sample=words.slice(start,Math.min(end+1,start+24)).map(w=>w.textContent).join(' ');
      return sample.slice(0,160)+(sample.length>160||end-start>=24?'…':'');
    };
    function open(note=null) {
      if(signal.aborted)return;
      dismiss();
      side.hidden=false;
      side.replaceChildren();
      const heading=document.createElement('div');
      heading.className='an-head';
      heading.innerHTML='<strong>'+h(tr('Notes','笔记'))+'</strong><button type="button" aria-label="'+
        h(tr('Close notes','关闭笔记'))+'">'+icon('close',18)+'</button>';
      $('button',heading).onclick=close;
      side.append(heading);
      const list=document.createElement('div');
      list.className='an-list';
      side.append(list);

      function editor(owner,key,label){
        const node=document.createElement('textarea');
        node.rows=3;
        node.setAttribute('aria-label',label);
        node.setAttribute('spellcheck','false');
        for(const attr of ['autocomplete','autocorrect','autocapitalize'])node.setAttribute(attr,'off');
        node.placeholder=tr('Write a note…','输入笔记…');
        node.value=owner[key]||'';
        node.oninput=()=>{owner[key]=node.value;save();};
        node.ondrop=e=>e.preventDefault();
        return node;
      }
      const scratch=editor(marks,'scratch',tr('General notes for this part','本部分笔记'));
      scratch.dataset.noteScratch='';
      list.append(scratch);
      if(!marks.notes.length){
        const hint=document.createElement('p');
        hint.textContent=tr('Select text in the test to attach a note.','在试题中选中文字即可添加关联笔记。');
        list.append(hint);
      }
      let chosen=null;
      for (const item of marks.notes) {
        const box=document.createElement('div');
        box.className='an-card';
        const jump=document.createElement('button');
        jump.type='button';
        jump.dataset.jumpNote='';
        jump.textContent=quote(item);
        jump.title=tr('Show in test','在试题中定位');
        jump.onclick=()=>words[item.start].scrollIntoView?.({block:'center',inline:'nearest'});
        const input=editor(item,'text',jump.textContent);
        input.dataset.noteEditor='';
        const remove=document.createElement('button');
        remove.type='button';
        remove.dataset.removeNote='';
        remove.textContent=tr('Delete note','删除笔记');
        remove.onclick=()=>{
          marks.notes=marks.notes.filter(n=>n!==item);
          paint();save();open();
        };
        box.append(jump,input,remove);
        list.append(box);
        if (item===note) chosen=input;
      }
      if(chosen){
        chosen.focus({preventScroll:true});
        chosen.closest('.an-card').scrollIntoView?.({block:'nearest'});
      }
    }

    function selection() {
      const sel=window.getSelection();
      if(!sel?.rangeCount||sel.isCollapsed)return null;
      const r=sel.getRangeAt(0);
      if (!area.contains(r.commonAncestorContainer)||!sel.toString().trim()) return null;
      const match=Words.readSelection(area);
      if (match && valid(match))return match;
      // Dragging from a space, or double-clicking in WebKit, can put an
      // endpoint in a whitespace sibling. Clamp it to the first/last word.
      const covered=words.filter(node=>r.intersectsNode(node.firstChild) &&
        !(node.firstChild===r.startContainer&&r.startOffset===node.textContent.length) &&
        !(node.firstChild===r.endContainer&&r.endOffset===0));
      if(!covered.length)return null;
      return {start:Number(covered[0].dataset.w), end:Number(covered.at(-1).dataset.w),rect:r.getBoundingClientRect()};
    }
    function show({start,end,rect}) {
      dismiss();
      const contains=a=>a.end>=start && a.start<=end;
      const note=marks.notes.find(contains);
      const toolbar=document.createElement('div');
      popup=toolbar;
      toolbar.className='an-tools';
      toolbar.setAttribute('role','group');
      toolbar.setAttribute('aria-label',tr('Selected text','已选文字'));
      toolbar.onmousedown=e=>e.preventDefault();
      function action(key,label,fn){
        const button=document.createElement('button');
        button.type='button';
        button.dataset.annotation=key;
        button.textContent=label;
        button.onclick=()=>{
          dismiss();Words.clearSelection();
          fn();
          paint();save();
        };
        toolbar.append(button);
      }
      action('highlight',tr('Highlight','高亮'),()=>marks.highlights=Words.addHighlight(marks.highlights,start,end));
      action('underline',tr('Underline','下划线'),()=>marks.underlines=Words.addHighlight(marks.underlines,start,end));
      action('note',note?tr('Edit note','编辑笔记'):tr('Add note','添加笔记'),()=>{
        const target=note||{start,end,text:''};
        if(!note)marks.notes.push(target);
        open(target);
      });
      if (marks.highlights.some(contains)||marks.underlines.some(contains)){
        action('clear',tr('Clear marks','清除标记'),()=>{
          for(const key of ['highlights','underlines']) marks[key]=marks[key].filter(a=>!contains(a));
        });
      }
      area.append(toolbar);
      const pad=8;
      const x=rect.left+rect.width/2-toolbar.offsetWidth/2;
      const y=rect.top-toolbar.offsetHeight-pad;
      toolbar.style.left=Math.max(pad,Math.min(x,window.innerWidth-toolbar.offsetWidth-pad))+'px';
      toolbar.style.top=Math.max(pad,y>pad?y:Math.min(rect.bottom+pad,window.innerHeight-toolbar.offsetHeight-pad))+'px';
    }

    const interactive=element=>element.closest('input,select,textarea,button,[contenteditable="true"],.an-tools');
    const selected=e=>{
      if(interactive(e.target))return;
      const range=selection();
      if(range)show(range);
    };
    listen(area,'mouseup',selected);
    listen(area,'keyup',e=>{if(e.shiftKey)selected(e);});
    listen(area,'click',e=>{
      // Label activation after a drag would change a radio or checkbox answer.
      if(popup && !interactive(e.target) && e.target.closest('label') && selection()) e.preventDefault();
    },true);
    listen(area,'contextmenu',e=>{
      if(interactive(e.target))return;
      const range=selection();
      const node=e.target.closest('[data-w]');
      if(!range&&!node)return;
      e.preventDefault();
      show(range||{start:Number(node.dataset.w),end:Number(node.dataset.w),rect:node.getBoundingClientRect()});
    });
    listen(document,'pointerdown',e=>{if(popup&&!popup.contains(e.target))dismiss();},true);
    listen(area,'scroll',dismiss,true);
    listen(window,'resize',dismiss);
    listen(document,'keydown',e=>{
      if(e.key==='Escape'&&!document.querySelector('dialog[open]')){
        if(popup)dismiss();
        else if(!side.hidden)close();
      }
    });
    return {
      toggle(){if(side.hidden)open();else close();},
      close,
      destroy(){
        controller.abort();
        close();side.replaceChildren();
        side.classList.remove('annotation-side');
        for(const block of blocks)block.textContent=block.textContent;
      }
    };
  }
  globalThis.Annotations=Object.freeze({mount});
})();
