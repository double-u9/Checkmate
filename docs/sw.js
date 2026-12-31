// Written by scripts/build-sw.mjs
const CACHE = 'checkmate-1098238e8b4f';
const FILES = ["_next/static/bDmkuNUEZAagAtYhwbNWn/_buildManifest.js","_next/static/bDmkuNUEZAagAtYhwbNWn/_clientMiddlewareManifest.js","_next/static/bDmkuNUEZAagAtYhwbNWn/_ssgManifest.js","_next/static/chunks/0cz1d0mv5g_q7.js","_next/static/chunks/0pa0f0jb4z3ex.css","_next/static/chunks/0uyl-6artxdov.js","_next/static/chunks/12zzghlqdi8c5.js","_next/static/chunks/1w998bag4a2ul.js","_next/static/chunks/1wxh3w3tigqcn.js","_next/static/chunks/2572es3nkoq5t.js","_next/static/chunks/2zgjte0x-mbmg.js","_next/static/chunks/34r1cgfcipqbo.js","_next/static/chunks/3aerdh49ecq6t.js","_next/static/chunks/3r_tnnxuyc66h.css","_next/static/chunks/44mbifpot8mis.js","_next/static/chunks/turbopack-21rqznpxefv6d.js","_next/static/chunks/turbopack-3yx0m5sw5yt_x.js","_next/static/chunks/turbopack-worker-1hrsqshz0gfey.js","_next/static/media/archivo-s.p.1hhtg_21w01jw.woff2","_next/static/media/vision.worker.3x117njgvwlqi.ts","data/example.jpg","data/openings.json","data/puzzles.json","data/squares.bin","engine/stockfish-19-lite-single.js","engine/stockfish-19-lite-single.wasm","icon-192.png","icon-512.png","icon-mask.png","icon.svg","index.html","manifest.webmanifest"];
const HOME = new URL('index.html', registration.scope).href;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(new URL(f, registration.scope), { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('checkmate-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(registration.scope)) return;
  // The page itself comes from the network when there is one, so an update shows at the next visit.
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).catch(() => caches.match(HOME)));
  // Rebuilt, because a stored answer carries its own address, and a worker reads its settings from the address it was asked with.
  else e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => (hit ? new Response(hit.body, hit) : fetch(e.request))));
});
