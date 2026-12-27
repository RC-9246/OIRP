'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const scope='https://example.test/subdirectory/app/';
const checksum='sha256-47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=';

function worker() {
  const events={}, requests=[];
  const self={registration:{scope},addEventListener:(name,fn)=>{events[name]=fn}};
  const cache={addAll:async items=>requests.push(...items),match:async url=>url};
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
