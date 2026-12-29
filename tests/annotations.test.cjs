'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
let JSDOM;
try { JSDOM = require('jsdom').JSDOM; }
catch (error) { if (error.code !== 'MODULE_NOT_FOUND' || !error.message.startsWith("Cannot find module 'jsdom'")) throw error; }
const check=(name,fn)=>test(name,{skip:!JSDOM && 'install jsdom@26.1.0 to run DOM tests'},fn);

function setup(t,marks={},chinese=false) {
  const dom=new JSDOM('<main><div id="area"><p data-annotate>one   two\nthree</p><div data-annotate><input value="answer"></div><label><input type="radio"><span data-annotate>four five</span></label><p data-annotate>six seven</p></div><aside hidden></aside></main><dialog id="dialog"></dialog>',{runScripts:'outside-only'});
  const w=dom.window,d=w.document,$=sel=>d.querySelector(sel), area=$('#area'),side=$('aside');
  t.after(()=>w.close());
  for (const name of ['ui','words','annotations']) w.eval(fs.readFileSync(path.join(__dirname,'../web',name+'.js'),'utf8'));
  w.Range.prototype.getBoundingClientRect=()=>({left:1,top:2,bottom:26,width:112,height:24});
  const word=i=>$('[data-w="'+i+'"]');
  const fire=(el,event,props={})=>el.dispatchEvent(new w.MouseEvent(event,{cancelable:true,bubbles:true,...props}));
  const select=(i,j=i)=>{
    const r=d.createRange(); r.setStart(word(i).firstChild,0); r.setEnd(word(j).firstChild,word(j).textContent.length);
    const sel=w.getSelection(); sel.removeAllRanges(); sel.addRange(r);
    fire(word(j),'mouseup');
  };
  const action=name=>$('[data-annotation="'+name+'"]').click();
  let saves=0;
  const mount=()=>w.Annotations.mount({area,side,marks,tr:(a,b)=>chinese?b:a,save:()=>saves++});
  const originalInput=$('input'), ui=mount();
  return {w,d,$,area,side,marks,word,select,fire,mount,ui,action,originalInput,saves:()=>saves};
}
check('stable cross-block tokens keep whitespace and form nodes intact, merge, clear and restore marks',t=>{
  const {area,word,select,$,action,marks,mount,ui,saves,originalInput}=setup(t);
  assert.equal($('p').textContent,'one   two\nthree');
  assert.equal(area.querySelectorAll('[data-w]').length,7);
  assert.equal($('input'),originalInput);
  select(0,1);action('highlight');select(1,3);action('highlight');
  assert.equal(marks.highlights.length,1);
  assert.equal(marks.highlights[0].end,3);
  select(3,5);action('underline');assert.equal(saves(),3);
  assert.ok(word(2).classList.contains('an-highlight'));
  ui.destroy();
  const again=mount();
  assert.ok(word(3).classList.contains('an-underline'));assert.ok(word(3).classList.contains('an-highlight'));
  assert.equal(area.querySelectorAll('[data-w] [data-w]').length,0);
  select(1);action('clear');assert.equal(marks.highlights.length,0);
  assert.equal(marks.underlines.length,1);assert.equal($('input').value,'answer');
  assert.equal(saves(),4);
  again.destroy();
});
check('context action adds a note, edit persists and quote navigates, no HTML injection on remount',t=>{
  const {w,word,fire,$,action,ui,side,marks,saves,select}=setup(t,{},true);
  select(2,3);assert.equal(fire(word(3),'contextmenu'),false);action('note');
  assert.equal(side.hidden,false);assert.ok(side.textContent.includes('笔记'));
  const editor=$('[data-note-editor]');
  assert.equal(w.document.activeElement,editor);
  for(const attr of ['autocorrect','autocomplete','autocapitalize']) assert.equal(editor.getAttribute(attr),'off');
  assert.equal(editor.getAttribute('spellcheck'),'false');
  const attack='<img src=x onerror=alert(1)>';
  editor.value=attack;fire(editor,'input');
  assert.equal(saves(),2);assert.equal(marks.notes[0].text,attack);
  ui.close();assert.equal(side.hidden,true);ui.toggle();
  assert.equal($('[data-note-editor]').value,attack);assert.equal($('img'),null);
  let jump=false;word(2).scrollIntoView=()=>jump=true;
  $('[data-jump-note]').click();assert.ok(jump);
  $('[data-remove-note]').click();assert.equal(marks.notes.length,0);
  assert.equal(word(3).classList.contains('an-note'),false);
  ui.destroy();assert.equal(side.hidden,true);
});
check('selection preserves radio choices, a normal label click works, Escape and teardown detach menu',t=>{
  const {w,word,fire,select,$,area,ui}=setup(t);
  select(3,4);word(4).click();assert.equal($('input[type="radio"]').checked,false);
  assert.ok($('[data-annotation="note"]'));
  w.document.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal($('[data-annotation="note"]'),null);
  w.getSelection().removeAllRanges();word(4).click();assert.equal($('input[type="radio"]').checked,true);
  select(0,1);fire(area,'scroll');assert.equal($('[data-annotation="note"]'),null);
  ui.destroy();assert.equal(fire($('p'),'contextmenu'),true);
  assert.ok(!area.querySelector('[data-annotation]'));
});
check('side-only scratch note is stored independently and ranges crossing into other panels are ignored',t=>{
  const {w,d,ui,side,$,word,fire,marks}=setup(t);
  ui.toggle();const scratch=$('[data-note-scratch]');
  scratch.value='planning';fire(scratch,'input');assert.equal(marks.scratch,'planning');ui.toggle();
  assert.equal(side.hidden,true);ui.toggle();assert.equal($('[data-note-scratch]').value,'planning');
  const r=d.createRange();r.setStart(word(2).firstChild,0);r.setEnd(side,1);
  const sel=w.getSelection();sel.removeAllRanges();sel.addRange(r);fire(word(2),'mouseup');
  assert.equal($('[data-annotation]'),null);
  ui.destroy();
});
check('the entire paper keeps all eighty controls and callbacks while annotations are mounted',t=>{
  const {w,d,area,side,ui,select,action}=setup(t);
  ui.destroy();
  for(const name of ['reading','listening','questions'])w.eval(fs.readFileSync(path.join(__dirname,'../web',name+'.js'),'utf8'));
  let addressed=0;
  for(const part of [...w.LISTENING,...w.READING]){
    const marks={},responses={}, pane=d.createElement('div');
    area.replaceChildren(pane);
    w.Questions.render(pane,part,responses,(n,value)=>responses[n]=value);
    const controls=[...area.querySelectorAll('input,select')];
    const before=area.textContent;
    const controller=w.Annotations.mount({area,side,marks,save(){}});
    select(0,1);action('underline');
    for(const g of part.groups) for(const item of g.items) {
      assert.ok(w.Questions.focus(pane,item.n));
      assert.ok(controls.includes(d.activeElement));
      addressed++;
    }
    const node=controls[0];
    if(node.tagName==='SELECT'){
      node.selectedIndex=1;
      node.dispatchEvent(new w.Event('change'));
    } else if(node.type==='text') {
      node.value='text';
      node.dispatchEvent(new w.Event('input'));
    } else node.click();
    assert.ok(Object.keys(responses).length>0);
    controller.destroy();
    assert.deepEqual(controls,[...area.querySelectorAll('input,select')]);
    // Dynamic labels such as "1 of 2 selected" may have changed, but the
    // instructions must be preserved verbatim across the two operations.
    assert.ok(before.includes(part.groups[0].instruction));
    assert.ok(area.textContent.includes(part.groups[0].instruction));
  }
  assert.equal(addressed,80);
});
check('whitespace-boundary selection uses only intersecting words and stale note offsets are discarded',t=>{
  const {w,d,$,word,fire,marks,action}=setup(t,{highlights:[{start:-1,end:500000000}],notes:[{start:300,end:301,text:'old'}]});
  assert.equal(marks.highlights.length,0);assert.equal(marks.notes.length,0);
  const r=d.createRange(); r.setStart($('[data-an-space]').firstChild,1);r.setEnd(word(2).firstChild,2);
  const sel=w.getSelection();sel.removeAllRanges();sel.addRange(r);fire(word(2),'mouseup');action('highlight');
  assert.equal(marks.highlights[0].start,1); assert.equal(marks.highlights[0].end,2);
});

check('Clear all is scoped, confirmed, and cannot change notes, responses or a part left during confirmation',async t=>{
  const {w,marks,select,action,originalInput,ui,saves}=setup(t,{scratch:'keep',notes:[{start:0,end:1,text:'keep this'}]});
  select(0);action('highlight');select(2);action('underline');
  const before=saves();
  w.UI.ask=async()=>false;
  select(5);action('clear-all');await Promise.resolve();
  assert.equal(saves(),before);assert.equal(marks.highlights.length,1);assert.equal(marks.underlines.length,1);
  w.UI.ask=async()=>true;
  select(3);action('clear-all');await new Promise(r=>setImmediate(r));
  assert.equal(marks.highlights.length+marks.underlines.length,0);assert.equal(saves(),before+1);
  assert.equal(marks.notes[0].text,'keep this');assert.equal(marks.scratch,'keep');assert.equal(originalInput.value,'answer');
  select(1);action('highlight');select(2);action('clear-all');ui.destroy();await new Promise(r=>setImmediate(r));
  assert.equal(marks.highlights.length,1);
});

check('right click anchors four actions and disables unavailable clearing without changing the inline toolbar',t=>{
  const {word,$,fire,select,action,marks}=setup(t);
  select(1);assert.ok($('[data-annotation="underline"]'));
  const open=(i,x=98,y=120)=>fire(word(i),'contextmenu',{button:2,clientX:x,clientY:y});
  assert.equal(open(1),false);
  fire(word(1),'mouseup',{button:2});
  const box=$('.an-context');
  assert.equal(box.style.left,'98px');assert.equal(box.style.top,'120px');
  assert.deepEqual([...box.children].map(e=>e.textContent),['Highlight','Notes','Clear','Clear all']);
  assert.ok(box.children[2].disabled&&box.children[3].disabled);
  action('highlight');
  open(2);assert.ok($('[data-annotation="clear"]').disabled);assert.equal($('[data-annotation="clear-all"]').disabled,false);
  open(1,9999,9999);assert.equal($('[data-annotation="clear"]').disabled,false);
  assert.ok(parseInt($('.an-context').style.left)<1024&&parseInt($('.an-context').style.top)<768);
  action('clear');assert.equal(marks.highlights.length,0);
});

check('overlay notes keep focus visible, preserve text and release the outside target on navigation',t=>{
  const {w,d,ui,area,side,$,marks,originalInput,fire}=setup(t);
  const resize=width=>{w.innerWidth=width;w.dispatchEvent(new w.Event('resize'))};
  const button=d.createElement('button');button.id='notes';area.before(button);
  resize(850);button.focus();ui.toggle();
  assert.equal(d.activeElement,$('.an-head button'));
  assert.equal(button.getAttribute('aria-expanded'),'true');
  const scratch=$('[data-note-scratch]');
  scratch.focus();scratch.value='Visible';fire(scratch,'input');
  resize(849);assert.equal(d.activeElement,scratch);
  d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal(side.hidden,true);assert.equal(d.activeElement,button);
  assert.equal(button.getAttribute('aria-expanded'),'false');
  ui.toggle();assert.equal($('[data-note-scratch]').value,'Visible');
  originalInput.focus();
  assert.equal(side.hidden,true);assert.equal(d.activeElement,originalInput);
  ui.toggle();fire(originalInput,'pointerdown');
  assert.equal(side.hidden,true);assert.equal(marks.scratch,'Visible');
  resize(851);button.focus();ui.toggle();originalInput.focus();fire(originalInput,'pointerdown');
  assert.equal(side.hidden,false);assert.equal(d.activeElement,originalInput);
  resize(850);assert.equal(side.hidden,true);assert.equal(d.activeElement,originalInput);
  ui.toggle();$('.an-head button').click();assert.equal(d.activeElement,button);
  ui.destroy();
});

check('a note selection or deletion never moves overlay focus to a hidden answer',t=>{
  const {w,d,ui,side,$,select,action,marks}=setup(t);
  w.innerWidth=810;
  select(2);action('note');
  assert.equal(d.activeElement,$('[data-note-editor]'));
  $('[data-jump-note]').click();assert.equal(side.hidden,true);
  ui.toggle();$('[data-remove-note]').click();
  assert.equal(marks.notes.length,0);
  assert.equal(d.activeElement,$('.an-head button'));
  ui.destroy();
});

check('wide notes retain keyboard focus when the current card is removed',t=>{
  const {w,d,ui,side,area,$,marks}=setup(t,{
    scratch:'keep',notes:[{start:0,end:0,text:'first'},{start:1,end:1,text:'second'},{start:2,end:2,text:'third'}]
  });
  w.innerWidth=1280;
  const button=d.createElement('button');button.id='notes';area.before(button);
  const remove=i=>{
    const target=side.querySelectorAll('[data-remove-note]')[i];
    target.focus();target.click();
    assert.ok(side.contains(d.activeElement));
  };
  button.focus();ui.toggle();
  assert.equal(d.activeElement,button,'opening with the pointer must not pull focus into the card');
  remove(1);
  assert.equal(d.activeElement.value,'third');
  assert.deepEqual(marks.notes.map(n=>n.text),['first','third']);
  remove(1);
  assert.equal(d.activeElement.value,'first');
  remove(0);
  assert.equal(d.activeElement,$('[data-note-scratch]'));
  assert.equal(d.activeElement.value,'keep');
  d.dispatchEvent(new w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal(side.hidden,true);assert.equal(d.activeElement,button);
});
