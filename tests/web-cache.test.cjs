'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const scope='https://example.test/subdirectory/app/';
const checksum='sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=';

function worker({active=null,addAll}={}) {
  const events={}, requests=[];
  const self={registration:{scope,active},addEventListener:(name,fn)=>{events[name]=fn}};
  const cache={addAll:addAll||(async items=>requests.push(...items)),match:async url=>url};
  const manifest={'index.html':checksum,'app.js':checksum};
  const script=source('browser/sw.js').replace('/*OIRP_FILES*/ {}',JSON.stringify(manifest));
  vm.runInNewContext(script,{self,URL,Request,caches:{open:async()=>cache}});
  return {requests,events};
}

test('worker only installs the integrity-bound public manifest without credentials',async()=>{
  const {requests,events}=worker();
  let installing;
  events.install({waitUntil:p=>{installing=p}});
  await installing;
  assert.deepEqual(requests.map(r=>r.url),[scope+'index.html',scope+'app.js']);
  for(const r of requests) {
    assert.equal(r.integrity,checksum);
    assert.equal(r.credentials,'omit');
    assert.equal(r.redirect,'error');
    assert.equal(r.mode,'same-origin');
  }
});

test('first install can reuse fresh HTTP responses but an update still reloads the manifest',async()=>{
  for(const active of [null,{state:'activated'}]){
    const {events,requests}=worker({active});
    let task;
    events.install({waitUntil:p=>{task=p}});
    await task;
    assert.deepEqual(requests.map(r=>r.cache),Array(2).fill(active?'reload':'default'));
  }
});

test('a stale first install retries one whole manifest with fresh requests and the same pins',async()=>{
  const batches=[];
  const {events}=worker({addAll:async requests=>{
    batches.push(Array.from(requests));
    if(batches.length===1)throw new TypeError('old HTTP cache entry');
  }});
  let task;
  events.install({waitUntil:p=>{task=p}});
  await task;
  assert.equal(batches.length,2);
  for(const [i,items] of batches.entries()){
    assert.deepEqual(items.map(r=>r.url),[scope+'index.html',scope+'app.js']);
    for(const r of items){
      assert.equal(r.cache,i===0?'default':'reload');
      assert.equal(r.integrity,checksum);
      assert.equal(r.credentials,'omit');
      assert.equal(r.redirect,'error');
      assert.equal(r.mode,'same-origin');
    }
  }
});

test('an unavailable manifest rejects installation and never replaces a running exam',async()=>{
  for(const active of [null,{state:'activated'}]){
    const modes=[];
    const {events}=worker({active,addAll:async items=>{
      modes.push(items[0].cache);throw new TypeError('not available');
    }});
    let task;
    events.install({waitUntil:p=>{task=p}});
    await assert.rejects(task,/not available/);
    assert.deepEqual(modes,active?['reload']:['default','reload']);
  }
});

test('only app entry navigations can reuse the cached document with a query',async()=>{
  const {events}=worker();
  function lookup(url,mode='navigate',headers={},method='GET'){
    let result;
    events.fetch({request:{url,mode,method,headers:new Headers(headers)},respondWith:p=>{result=p}});
    return result;
  }
  const index=scope+'index.html';
  for(const url of [scope,index,scope+'?from=share',index+'?from=share']){
    assert.equal(await lookup(url),index);
  }
  assert.equal(await lookup(scope+'app.js','same-origin'),scope+'app.js');
  for(const url of [scope+'other?from=share',scope+'app.js?from=share',
      scope+'sub/index.html?x=1',scope.replace('example.test','other.test')+'?from=share']){
    assert.equal(lookup(url),undefined);
  }
  assert.equal(lookup(index+'?x=1','same-origin'),undefined);
  assert.equal(lookup(scope+'?x=1','navigate',{Range:'bytes=1-2'}),undefined);
  assert.equal(lookup(scope+'?x=1','navigate',{Authorization:'example'}),undefined);
  assert.equal(lookup(scope+'?x=1','navigate',{},'POST'),undefined);
});

let JSDOM;
try { ({JSDOM}=require('jsdom')); }
catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;}

test('a failed first install offers translated retries on the desk without reloading answers',
  {skip:!JSDOM},async t=>{
    const dom=new JSDOM('<main id="app"><div class="deskbar"></div></main>',
      {url:scope+'?from=share',runScripts:'outside-only'});
    const {window:w}=dom;
    t.after(()=>w.close());
    const step=()=>new Promise(done=>setImmediate(done));
    let attempt=0;
    const candidate=Object.assign(new w.EventTarget(),{scriptURL:scope+'sw.js',state:'installing'});
    Object.defineProperty(w,'isSecureContext',{value:true});
    Object.defineProperty(w.navigator,'serviceWorker',{value:{
      register:async()=>++attempt===1?{scope,installing:candidate}:
        {scope,active:{...candidate,state:'activated',addEventListener(){},removeEventListener(){}}}
    }});
    const desk=w.document.querySelector('#app');
    const status=w.document.documentElement.dataset;
    const warning=()=>desk.querySelector('#cache-warning');
    w.eval(source('site/pwa.js'));
    await step();
    assert.equal(status.oirpCache,'installing');
    candidate.state='redundant';
    candidate.dispatchEvent(new w.Event('statechange'));
    await step();
    assert.equal(status.oirpCache,'unavailable');
    assert.match(warning().textContent,/Retry/);
    w.document.documentElement.lang='zh-CN';
    desk.innerHTML='<section id="exam"></section>';
    await step();
    assert.equal(warning(),null);
    desk.innerHTML='<div class="deskbar"></div>';
    await step();
    assert.match(warning().textContent,/重试/);
    warning().querySelector('button').click();
    await step();
    assert.equal(status.oirpCache,'ready');
    assert.equal(attempt,2);
    assert.equal(warning(),null);
  });

function updateDesk(t) {
  const dom=new JSDOM('<main id="app"><div class="deskbar"></div></main>',
    {url:scope,runScripts:'outside-only'});
  const {window:w}=dom;
  t.after(()=>w.close());
  const sw=state=>Object.assign(new w.EventTarget(),{scriptURL:scope+'sw.js',state});
  const reg=Object.assign(new w.EventTarget(),{scope,active:sw('activated'),installing:null,waiting:null});
  Object.defineProperty(w,'isSecureContext',{value:true});
  Object.defineProperty(w.navigator,'serviceWorker',{value:{register:async()=>reg}});
  const step=()=>new Promise(done=>setImmediate(done));
  const start=async()=>{w.eval(source('site/pwa.js'));await step()};
  const desk=w.document.querySelector('#app');
  const notice=()=>desk.querySelector('#cache-update');
  const emit=(target,type='statechange')=>target.dispatchEvent(new w.Event(type));
  return {w,sw,reg,desk,notice,start,emit,step,status:w.document.documentElement.dataset};
}

test('an already waiting update is a bilingual desk notice and leaves the offline copy ready',
  {skip:!JSDOM},async t=>{
    const {w,sw,reg,desk,notice,start,step,emit,status}=updateDesk(t);
    reg.waiting=sw('installed');
    await start();
    assert.equal(status.oirpCache,'ready');
    assert.equal(notice()?.getAttribute('role'),'status');
    assert.match(notice().textContent,/finish.*test.*save.*close all OIRP.*tabs.*windows.*reopen/i);
    assert.equal(notice().querySelector('button,a'),null);
    assert.equal(desk.querySelector('#cache-warning'),null);
    for(const id of ['exam','paper-editor','shelf']){
      desk.innerHTML='<section id="'+id+'"></section>';await step();
      assert.equal(notice(),null);
    }
    w.document.documentElement.lang='zh-CN';
    desk.innerHTML='<div class="deskbar"></div>';await step();
    assert.match(notice().textContent,/完成考试.*保存.*关闭所有 OIRP.*标签页.*窗口.*重新打开/);
    reg.active.state='redundant';emit(reg.active);await step();
    assert.equal(notice(),null);
    assert.equal(status.oirpCache,'ready');
  });

test('a later update must actually be waiting, leaves work alone and disappears when superseded',
  {skip:!JSDOM},async t=>{
    const {sw,reg,desk,notice,start,emit,step,status}=updateDesk(t);
    await start();
    assert.equal(notice(),null);
    const failed=reg.installing=sw('installing');
    emit(reg,'updatefound');
    assert.equal(notice(),null);
    reg.installing=null;failed.state='redundant';emit(failed);
    assert.equal(notice(),null);
    assert.equal(status.oirpCache,'ready');
    desk.innerHTML='<textarea id="essay"></textarea>';
    const essay=desk.firstChild;essay.value='Original answer';essay.focus();
    const next=reg.installing=sw('installing');
    emit(reg,'updatefound');
    reg.installing=null;reg.waiting=next;next.state='installed';emit(next);
    await step();
    assert.equal(notice(),null);
    assert.equal(essay.value,'Original answer');
    assert.equal(desk.ownerDocument.activeElement,essay);
    desk.innerHTML='<div class="deskbar"></div>';await step();
    emit(next);emit(reg,'updatefound');await step();
    assert.equal(desk.querySelectorAll('#cache-update').length,1);
    reg.waiting=null;next.state='redundant';emit(next);await step();
    assert.equal(notice(),null);
    assert.equal(status.oirpCache,'ready');
  });

test('first installation and an update still installing on launch are not waiting upgrades',
  {skip:!JSDOM},async t=>{
    const initial=updateDesk(t),first=initial.sw('installed');
    initial.reg.active=null;initial.reg.waiting=first;
    await initial.start();
    assert.equal(initial.status.oirpCache,'installing');
    assert.equal(initial.notice(),null);
    initial.reg.waiting=null;initial.reg.active=first;first.state='activated';initial.emit(first);
    await initial.step();
    assert.equal(initial.status.oirpCache,'ready');
    assert.equal(initial.notice(),null);

    const {reg,sw,start,emit,step,notice,status}=updateDesk(t);
    const pending=reg.installing=sw('installing');
    await start();
    assert.equal(status.oirpCache,'ready');
    assert.equal(notice(),null);
    reg.installing=null;reg.waiting=pending;pending.state='installed';emit(pending);await step();
    assert.ok(notice());
    reg.waiting=null;reg.active=pending;pending.state='activating';emit(pending);await step();
    assert.equal(notice(),null);
    assert.equal(status.oirpCache,'ready');
  });
