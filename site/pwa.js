// Only the generated web build registers this worker.
(async () => {
  const status = document.documentElement.dataset;
  status.oirpCache = 'unavailable';
  if (!globalThis.isSecureContext || !('serviceWorker' in navigator) ||
      !['http:', 'https:'].includes(location.protocol)) return;
  try {
    status.oirpCache = 'installing';
    const scope = new URL('./', location.href).href;
    const worker = new URL('sw.js', scope).href;
    const registration = await navigator.serviceWorker.register(worker, {scope, updateViaCache:'none'});
    const ready = await navigator.serviceWorker.ready;
    if (registration.scope === scope && ready.scope === scope && ready.active?.scriptURL === worker) {
      status.oirpCache = 'ready';
    } else status.oirpCache = 'unavailable';
  } catch {
    status.oirpCache = 'unavailable';
  }
})();
