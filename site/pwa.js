// Only the generated web build registers this worker.
(() => {
  'use strict';
  const status = document.documentElement.dataset;
  const app = document.getElementById('app');
  const supported = globalThis.isSecureContext && 'serviceWorker' in navigator &&
    ['http:', 'https:'].includes(location.protocol);
  const scope = new URL('./', location.href).href;
  const worker = new URL('sw.js', scope).href;
  let attempt = 0;

  // The test desk is rebuilt on navigation and language changes. Keep the
  // warning outside timed tests and never reload someone's work to retry.
  const observer = new MutationObserver(showWarning);
  function showWarning() {
    const bar = app.querySelector('.deskbar');
    if (!bar || status.oirpCache !== 'unavailable' || app.querySelector('#cache-warning')) return;
    const zh = document.documentElement.lang.startsWith('zh');
    const note = document.createElement('div');
    note.className = 'rulebox';
    note.id = 'cache-warning';
    note.setAttribute('role', 'status');
    if (supported) {
      note.textContent = zh ? '离线包尚未就绪。请保持联网，检查网站存储权限和可用空间。' :
        'Offline copy unavailable. Stay online and check site storage permissions and free space.';
      const retry = document.createElement('button');
      retry.className = 'inline';
      retry.type = 'button';
      retry.textContent = zh ? '重试缓存' : 'Retry caching';
      retry.onclick = install;
      note.append(retry);
    } else {
      note.textContent = zh ? '当前无法离线使用。请用支持离线缓存的浏览器，通过 HTTPS 或本机地址打开。' :
        'Offline access needs a browser that supports service workers and an HTTPS or localhost address.';
    }
    bar.before(note);
  }

  function display(state) {
    status.oirpCache = state;
    observer.disconnect();
    document.getElementById('cache-warning')?.remove();
    if (state === 'unavailable') {
      observer.observe(app, {childList:true});
      showWarning();
    }
  }

  async function install() {
    const id = ++attempt;
    display('installing');
    // A stalled connection should not leave the first launch waiting forever.
    // If the original attempt later succeeds, honour it unless the user retried.
    const timeout = setTimeout(() => {
      if (id === attempt) display('unavailable');
    }, 30000);
    try {
      const registration = await navigator.serviceWorker.register(worker, {scope, updateViaCache:'none'});
      const candidate = registration.active || registration.waiting || registration.installing;
      if (registration.scope !== scope || candidate?.scriptURL !== worker) throw Error('No local worker');
      // The ready promise never rejects after a failed initial cache download.
      const activated = await new Promise(resolve => {
        function check() {
          if (!['activated','redundant'].includes(candidate.state)) return;
          candidate.removeEventListener('statechange', check);
          resolve(candidate.state === 'activated');
        }
        candidate.addEventListener('statechange', check);
        check();
      });
      if (id === attempt) display(activated ? 'ready' : 'unavailable');
    } catch {
      if (id === attempt) display('unavailable');
    } finally {
      clearTimeout(timeout);
    }
  }

  if (supported) install();
  else display('unavailable');
})();
