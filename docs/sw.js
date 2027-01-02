// Written by scripts/build-sw.mjs
const CACHE = 'checkmate-65cd0c175eaa';
const FILES = ["_next/static/_4eB7hlleEPa2BQa1x6hJ/_buildManifest.js","_next/static/_4eB7hlleEPa2BQa1x6hJ/_clientMiddlewareManifest.js","_next/static/_4eB7hlleEPa2BQa1x6hJ/_ssgManifest.js","_next/static/chunks/02enk8tw1z9o8.js","_next/static/chunks/03hjpkqojt5l_.css","_next/static/chunks/0cz1d0mv5g_q7.js","_next/static/chunks/0m_1fu9ejcq4x.css","_next/static/chunks/0p3bnury_or28.js","_next/static/chunks/0uyl-6artxdov.js","_next/static/chunks/12zzghlqdi8c5.js","_next/static/chunks/191hfb4xkap27.js","_next/static/chunks/1_lv49vzfjeds.js","_next/static/chunks/1cenuuvizoqc1.js","_next/static/chunks/1r45e5rp4zlvu.css","_next/static/chunks/1sr-mi-gtol_5.js","_next/static/chunks/1w998bag4a2ul.js","_next/static/chunks/2-p_zyuy3hk23.js","_next/static/chunks/2572es3nkoq5t.js","_next/static/chunks/2u1m_-yf28p11.js","_next/static/chunks/2v44quus7nftv.js","_next/static/chunks/307-1xx-sod8s.js","_next/static/chunks/3l80bzwrh2alh.js","_next/static/chunks/turbopack-0znjeals8b32f.js","_next/static/chunks/turbopack-12cdrf62anvcx.js","_next/static/chunks/turbopack-3yx0m5sw5yt_x.js","_next/static/chunks/turbopack-worker-1hrsqshz0gfey.js","_next/static/media/archivo.p.1hhtg_21w01jw.woff2","_next/static/media/marhey_arabic.0x6-fu1ze-0t0.woff2","_next/static/media/vazirmatn_arabic.0tzxgo2fuaf-x.woff2","_next/static/media/vision.worker.3x117njgvwlqi.ts","_next/static/media/watch.worker.0b0brp6c5kaff.ts","data/drills.json","data/example.jpg","data/openings.json","data/puzzles.json","data/signs.bin","data/squares.bin","engine/stockfish-19-lite-single.js","engine/stockfish-19-lite-single.wasm","icon-192.png","icon-512.png","icon-mask.png","icon.svg","index.html","manifest.webmanifest"];
const HOME = new URL('index.html', registration.scope).href;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(new URL(f, registration.scope), { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('checkmate-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // Another app on the phone shares pictures with this one. They wait here until the page takes them, and go nowhere else.
  if (e.request.method === 'POST' && url.pathname === new URL('share', registration.scope).pathname) {
    e.respondWith(e.request.formData().then(async (form) => {
      const c = await caches.open('checkmate.shared');
      await Promise.all(form.getAll('pictures').map((f, i) => c.put(new URL('shared/' + i, registration.scope), new Response(f))));
      return Response.redirect(new URL('./#/scan/shared', registration.scope).href, 303);
    }).catch(() => Response.redirect(registration.scope, 303)));
    return;
  }
  if (e.request.method !== 'GET' || !url.href.startsWith(registration.scope)) return;
  // The page itself comes from the network when there is one, so an update shows at the next visit.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(HOME)));
  // Rebuilt, because a stored answer carries its own address, and a worker reads its settings from the address it was asked with.
  else e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => (hit ? new Response(hit.body, hit) : fetch(e.request))));
});
