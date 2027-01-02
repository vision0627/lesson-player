// Website only. Keeps the reader's large files on the device, and sends the two headers that allow threads.
const KEEP = 'reader-1';
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k != KEEP) await caches.delete(k); await clients.claim() })()));
addEventListener('fetch', e => {
  const q = e.request, u = new URL(q.url); if (q.method != 'GET' || u.origin != location.origin || u.search == '?get') return; // ?get: reader.js puts that file away itself
  e.respondWith((async () => {
    const big = u.pathname.includes('/omr/'); let r = big && await (await caches.open(KEEP)).match(u.pathname);
    if (!r) { r = await fetch(q.url, { cache: big ? 'default' : 'no-cache', credentials: 'same-origin' }); // small files: always ask for the newest
      if (big && r.status == 200) { const c = r.clone(); e.waitUntil(caches.open(KEEP).then(k => k.put(u.pathname, c)).catch(() => { })) } }
    if (!r.status || r.type == 'opaque') return r; const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin');
    return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
  })());
});
