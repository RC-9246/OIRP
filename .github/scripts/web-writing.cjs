// Drive the unmodified packaged entry with an original local answer.
'use strict';
const assert=require('node:assert/strict');

module.exports=async function writingLayout(browser,scope){
  const ctx=await browser.newContext({viewport:{width:1280,height:800}});
  const page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(10000);
  const click=selector=>page.locator(selector).click();
  const field=page.locator('#essay');
  const active=()=>page.evaluate(async()=>JSON.parse(await nativeCall('load')).active);
  const measure=()=>field.evaluate(el=>{
    const rect=selector=>document.querySelector(selector).getBoundingClientRect();
    const editor=el.getBoundingClientRect(),counter=rect('#count'),pane=rect('#right');
    const arrow=rect('.arrows'),css=getComputedStyle(el);
    return {height:editor.height,top:editor.top,end:editor.bottom,inner:el.scrollHeight-el.clientHeight,
      font:css.fontSize,border:css.borderColor,padding:css.paddingLeft,shadow:css.boxShadow,
      countTop:counter.top,countBottom:counter.bottom,inset:editor.right-counter.right,
      limit:Math.min(pane.bottom,arrow.top),scroll:document.querySelector('#right').scrollTop,
      focused:document.activeElement.id,position:[el.selectionStart,el.selectionEnd,el.selectionDirection]};
  });
  try{
    await page.goto(scope);
    await click('[data-start=writing]');await click('#begin');await field.waitFor();
    const initial=await measure(),deadline=(await active()).deadline;
    // Nine regular lines, 12px padding and one pixel on each edge.
    assert.equal(initial.font,'16px');
    assert.equal(initial.padding,'12px');
    const line=await field.evaluate(el=>{
      const sample=document.createElement('span');
      sample.style.cssText='position:fixed;visibility:hidden;line-height:normal';
      sample.style.font=getComputedStyle(el).font;
      sample.textContent='Ag';el.after(sample);
      const h=sample.getBoundingClientRect().height;sample.remove();return h;
    });
    assert.equal(initial.height,26+line*9,'nine lines in the host font');
    assert(Math.abs(initial.countTop-initial.end-6.2)<.1 && Math.abs(initial.inset-3.2)<.1);
    const lines=n=>Array.from({length:n},(_,i)=>'Test line '+(i+1)).join('\n');
    // Chromium's last input can still be composing. It need not send
    // another input after it confirms the marked text.
    const client=await ctx.newCDPSession(page);
    const compose=text=>client.send('Input.imeSetComposition',{text,selectionStart:text.length,selectionEnd:text.length});
    const prefix=lines(9+Math.floor((initial.limit-initial.countBottom)/line));
    const addition=' A small café by the station was the most convenient place for us to meet that morning.';
    await field.fill(prefix);
    await compose(' A small cafe');
    await client.send('Input.insertText',{text:addition});
    const committed=await measure();
    assert.equal(await field.inputValue(),prefix+addition);
    assert(committed.countBottom<=committed.limit,'navigation covers word count after committing composed text');
    await compose(' unfinished');
    await compose('');
    assert.equal(await field.inputValue(),prefix+addition);
    assert.equal((await measure()).scroll,committed.scroll);
    await client.detach();
    const misspelling='The new libary opened.';
    await field.fill(misspelling);
    await page.keyboard.type(' Twice.');
    const beforeUndo=await field.inputValue();
    assert.equal(beforeUndo,misspelling+' Twice.');
    await page.keyboard.press('ControlOrMeta+z');
    assert.notEqual(await field.inputValue(),beforeUndo);
    await page.keyboard.press('ControlOrMeta+Shift+z');
    assert.equal(await field.inputValue(),beforeUndo);
    await field.fill('');
    // Replacement of the entire answer may reset scroll. Use actual keys
    // to measure the distance moved as a candidate adds one line at a time.
    await field.fill(lines(21));
    for(let n=22;n<=32;n++){
      await field.press('Enter');
      await page.keyboard.type('Test line '+n);
      const view=await measure();
      const minimum=Math.max(0,initial.countBottom+line*(n-9)-initial.limit);
      assert(view.countTop>=view.end && view.countBottom<=view.limit,'navigation covers word count');
      assert(view.scroll<=Math.ceil(minimum)+1,'unnecessary scroll at line '+n+': '+view.scroll);
    }
    assert.equal(await field.inputValue(),lines(32));
    for(const n of [9,10,12,23,32]){
      await field.fill(lines(n));
      const view=await measure();
      assert.equal(view.height,26+Math.max(n,9)*line);
      assert(view.inner<=1,'text must grow in the answer pane');
      assert(view.countTop>=view.end && view.countBottom<=view.limit,'navigation covers word count');
    }
    const long='Short synthetic line. '.repeat(200);
    await field.fill(long);
    const atBottom=()=>page.evaluate(()=>{
      const r=document.querySelector('#right');
      return r.scrollHeight-r.clientHeight-r.scrollTop<=1;
    });
    assert(await atBottom(),'a large insertion should reveal the end of the answer');
    await field.press('End');await page.keyboard.type(' Added words.');
    const tall=await measure();
    assert(tall.height>900 && tall.inner<=1 && tall.scroll>0 && tall.countBottom<=tall.limit);
    assert.equal(tall.shadow,'none');
    assert.equal(await page.locator('#count').innerText(),'Words: 602');
    // Retain a deliberate bottom position as a new line wraps. When the
    // candidate is reviewing earlier text, leave their position alone.
    await page.evaluate(()=>{const r=document.querySelector('#right');r.scrollTop=r.scrollHeight;});
    await field.press('Enter');
    assert(await atBottom(),
      'the last line moved away from the bottom');
    await field.press('Backspace');
    await field.press('Tab');
    assert.equal((await measure()).focused,'next');
    await field.evaluate(el=>{
      el.focus({preventScroll:true});el.setSelectionRange(738,742,'backward');
      document.querySelector('#right').scrollTop=75;
      document.querySelector('#next').addEventListener('pointerdown',()=>{
        window.scrollBeforeWritingSwitch=document.querySelector('#right').scrollTop;
      },{once:true});
    });
    await click('#next');
    assert.equal(await page.evaluate(()=>window.scrollBeforeWritingSwitch),75);
    assert.equal(await field.inputValue(),'');
    assert.notEqual((await measure()).focused,'essay','do not type into the other answer after navigation');
    await field.fill('A separate second answer.');
    await click('#prev');
    const back=await measure();
    assert.notEqual(back.focused,'essay');
    assert.deepEqual(back.position,[738,742,'backward']);
    assert.equal(back.scroll,75);
    assert.equal(await field.inputValue(),long+' Added words.');
    await page.keyboard.type('No accidental edit');
    assert.equal(await field.inputValue(),long+' Added words.');
    const editMiddle=async compact=>{
      await field.evaluate((el,compact)=>{
        el.focus({preventScroll:true});el.setSelectionRange(738,742,'backward');
        (compact?el:document.querySelector('#right')).scrollTop=75;
      },compact);
      await page.keyboard.type('note');
      const offset=await field.evaluate((el,compact)=>(compact?el:document.querySelector('#right')).scrollTop,compact);
      assert(Math.abs(offset-75)<=1,'editing earlier text moved the answer to '+offset);
      assert.equal((await field.inputValue()).slice(738,742),'note');
    };
    await editMiddle(false);
    await page.locator('#divider').press('ArrowRight');
    await page.waitForFunction(()=>{const a=document.querySelector('#essay');return a.scrollHeight<=a.clientHeight+1;});
    await field.fill('');
    assert.equal((await measure()).height,initial.height);
    assert.equal(await page.locator('#count').innerText(),'Words: 0');
    await page.setViewportSize({width:810,height:501});
    const compact=await measure();
    assert(compact.height>=initial.height-1 && compact.countBottom<=compact.limit);
    await field.fill(long);
    const small=await measure();
    assert(small.inner>200 && small.countTop>=small.end && small.countBottom<=small.limit);
    await field.press('Enter');
    await page.keyboard.type('The last line stays in view.');
    await page.waitForFunction(()=>{
      const el=document.querySelector('#essay');
      return el.scrollHeight-el.clientHeight-el.scrollTop<=parseFloat(getComputedStyle(el).paddingBottom)+1;
    });
    await editMiddle(true);
    await field.fill('');
    await page.setViewportSize({width:1280,height:800});
    await click('[data-part="1"]');
    assert.equal(await field.inputValue(),'A separate second answer.');
    assert.equal((await active()).deadline,deadline);
    assert.deepEqual(errors,[]);
    console.log('PASS writing line growth, visible counter, task focus, selection and deadline');
  }finally{await ctx.close()}
};
