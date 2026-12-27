// pages.py substitutes an immutable manifest of public application files.
// Cache entries never come from user requests, imports or provider responses.
'use strict';
const VERSION = "__OIRP_DIGEST__";
const FILES = /*OIRP_FILES*/ {};
const root = self.registration.scope;
const prefix = 'oirp-static:' + root + ':';
const current = prefix + VERSION;
const publicURLs = new Map(Object.entries(FILES).map(([file, integrity]) =>
  [new URL(file, root).href, integrity]));
const index = new URL('index.html', root).href;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(current);
    // A stale 200 response during a rollout must fail the entire installation.
    await cache.addAll([...publicURLs].map(([url, integrity]) => new Request(url, {
      cache: 'reload', credentials: 'omit', redirect: 'error', mode: 'same-origin', integrity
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
  let url = request.url === root ? index : request.url;
  // Shared links can include tracking parameters. Only an exact navigation
  // to our own entry document can reuse its canonical cached response.
  if (request.mode === 'navigate') {
    const entry = new URL(request.url);
    entry.search = '';
    entry.hash = '';
    if (entry.href === root || entry.href === index) url = index;
  }
  if (!publicURLs.has(url)) return;
  event.respondWith((async () => {
    const cached = await (await caches.open(current)).match(url);
    return cached || fetch(request);
  })());
});
