// Offline play: the network when it answers, the last good copy when it does not. The page posts the list of files it used
// (end of js/ui/app.js), so one visit fills the cache and no file list has to be generated.
const C = 'covenant-lite', WAIT = 3000, SHELL = ['./', 'index.html', 'css/app.css', 'js/ui/app.js', 'manifest.webmanifest', 'assets/icon-180.png', 'assets/icon-192.png'], offline = new Set();
const mine = (u) => new URL(u, location.href).origin === location.origin;
const keep = async (urls, again) => { const c = await caches.open(C); await Promise.allSettled(urls.filter(mine).map(async (u) => { if (!again && (await c.match(u))) return; const r = await fetch(u); if (r.ok) await c.put(u, r); })); };
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(keep(SHELL, true)); });
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => { if (Array.isArray(e.data?.keep)) e.waitUntil(keep(e.data.keep)); });
self.addEventListener('fetch', (e) => {
  const q = e.request; if (q.method !== 'GET' || !mine(q.url)) return; const nav = q.mode === 'navigate', page = nav ? e.resultingClientId : e.clientId;
  e.respondWith((async () => {
    const c = await caches.open(C), copy = async () => (await c.match(q, { ignoreSearch: true })) || (nav && ((await c.match('./')) || (await c.match('index.html')))) || null;
    if (!nav && offline.has(page)) { const r = await copy(); if (r) return r; } // a page opened from the cache takes all its files from there, never half and half
    const stop = new AbortController(), net = fetch(q, { cache: 'no-cache', signal: stop.signal }).then((r) => { if (r.ok) c.put(q, r.clone()).catch(() => {}); return r; });
    if (!nav) return net.catch(async () => (await copy()) || Response.error());
    const r = await Promise.race([net.catch(() => null), new Promise((ok) => setTimeout(ok, WAIT))]); if (r) return r; // a connection that stalls counts as none, if there is a copy
    const old = await copy(); if (!old) return net.catch(() => Response.error()); stop.abort(); net.catch(() => {}); offline.add(page); return old;
  })());
});
