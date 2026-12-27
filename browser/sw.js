// pages.py substitutes an immutable manifest of public application files.
// Cache entries never come from user requests, imports or provider responses.
'use strict';
const VERSION = "__OIRP_DIGEST__";
const FILES = /*OIRP_FILES*/ [];
const root = self.registration.scope;
const prefix = 'oirp-static:' + root + ':';
const current = prefix + VERSION;
const publicURLs = new Set(FILES.map(file => new URL(file, root).href));
const index = new URL('index.html', root).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(current);
    await cache.addAll([...publicURLs].map(url => new Request(url, {
      cache: 'reload', credentials: 'omit', redirect: 'error', mode: 'same-origin'
    })));
  })());
});

// Use the normal waiting lifecycle. A live exam keeps its current application version.
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== current) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('Authorization') ||
      request.headers.has('Range')) return;
  const url = request.url === root ? index : request.url;
  if (!publicURLs.has(url)) return;
  event.respondWith((async () => {
    const cached = await (await caches.open(current)).match(url);
    return cached || fetch(request);
  })());
});
