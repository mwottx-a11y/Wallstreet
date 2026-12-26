// Offline play, and never two editions at once. A page is made of some ninety files that call one another by name, so half of yesterday's and half of today's is not a game. Whoever opens the page gets a whole
// edition: today's if every file of it arrives in WAIT, otherwise the last whole one there is, and today's is ready the next time. What an edition consists of is read off the files themselves, so no list has to be kept.
const NAME = 'covenant-lite', WAIT = 3000, BASE = new URL('./', location.href).href, HOME = BASE + 'index.html', DONE = BASE + 'whole', seats = new Map(); // NAME alone: the one cache of the releases before this one, which kept each file as it came. seats: which page was given which edition
const FIND = { html: /(?:href|src)="([^":#]+)"/g, js: /(?:^|;)\s*(?:import|export)\b(?:[^'"=();]*\bfrom)?\s*['"](\.[^'"]+)['"]/gm, css: /url\(["']?([^"')]+)["']?\)/g, webmanifest: /"src":"([^"]+)"/g }; // how each kind of file names the others
const named = async (u, r) => { const f = FIND[new URL(u).pathname.split('.').pop()]; return f ? [...(await r.clone().text()).matchAll(f)].map((m) => new URL(m[1], u).href.split(/[?#]/)[0]).filter((x) => x.startsWith(BASE)) : []; };
async function gather(get, old = false) { // Map of every file, from the page outwards, or null if one of them is not to be had. old: what the last releases kept, which may want a picture or a typeface
  const L = new Map(), take = async (u) => { if (L.has(u)) return; L.set(u, null); const r = await get(u); if (!r?.ok) { if (old && /\.(png|woff2|webmanifest)$/.test(u)) return; throw new Error(u); } L.set(u, r); await Promise.all((await named(u, r)).map(take)); };
  try { await take(HOME); return L; } catch { return null; }
}
const read = async (name, u) => (await caches.open(name)).match(u, { ignoreSearch: true });
let sound = null; // whether the old cache is all of one piece: asked once
async function newest() { // the name of the last whole edition kept here
  const L = (await caches.keys()).filter((k) => k.startsWith(NAME + '-')).sort().reverse(); for (const k of L) if (await read(k, DONE)) return k;
  return (await caches.keys()).includes(NAME) && (await (sound ||= gather((u) => read(NAME, u), true))) ? NAME : null;
}
const alike = async (a, b) => { const x = a.headers.get('etag'), y = b.headers.get('etag'); if (x && y) return x === y; const [p, q] = (await Promise.all([a.clone().arrayBuffer(), b.clone().arrayBuffer()])).map((z) => new Uint8Array(z)); return p.length === q.length && p.every((v, i) => v === q[i]); };
const all = async (r) => { if (!r.ok) return r; const h = new Headers(r.headers); for (const k of ['content-encoding', 'content-length']) h.delete(k); return new Response(await r.arrayBuffer(), { status: r.status, headers: h }); }; // to its end, at once: an answer nobody reads keeps its line, there are six of them on some servers, and seven pictures waiting to be put away would stop the rest for ever
let busy = null; // { p, stop, at (when it last heard anything) }: one at a time. One that has heard nothing for WAIT is given up by the next page that is opened, because a stalled line never says that it has
const refresh = () => {
  if (busy && Date.now() - busy.at > WAIT) { busy.stop.abort(); busy = null; } if (busy) return busy.p; const b = busy = { stop: new AbortController(), at: Date.now() }; b.p = look(b).catch(() => null).finally(() => { if (busy === b) busy = null; }); return b.p;
};
async function look(b) { // asks for every file again. The name of the edition the server has today, or null if some of it did not come
  const had = await newest(), c = had && await caches.open(had), got = new Map(), ask = (u) => { if (!got.has(u)) got.set(u, fetch(u, { cache: 'no-cache', signal: b.stop.signal }).then((r) => { b.at = Date.now(); return all(r); }).finally(() => { b.at = Date.now(); })); return got.get(u); };
  if (c) { const U = [...new Set((await c.keys()).map((q) => q.url.split(/[?#]/)[0]))].filter((u) => u !== DONE && u !== BASE), same = await Promise.all(U.map(async (u) => { const r = await ask(u), o = await c.match(u, { ignoreSearch: true }); return r.ok && !!o && alike(o, r); })); if (had !== NAME && same.every(Boolean)) return had; } // all at once, since we know their names
  const L = await gather(ask); if (!L) return null; const name = `${NAME}-${Date.now()}`, n = await caches.open(name); await Promise.all([...L].map(([u, r]) => n.put(u, r.clone()))); await n.put(DONE, new Response('')); // last, so that one cut short is never taken for whole
  for (const k of await caches.keys()) if (k.startsWith(NAME) && k !== name && k !== had) await caches.delete(k); return name; // the one before stays, for a page that is still open
}
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(newest().then((n) => n || refresh())); }); // a phone that has an edition goes on with it at once, whatever the line is doing
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const q = e.request; if (q.method !== 'GET' || new URL(q.url).origin !== location.origin) return; const nav = q.mode === 'navigate', u = q.url.split(/[?#]/)[0], home = u === BASE || u === HOME;
  e.respondWith((async () => {
    const no = () => Response.error(); if (!nav) { const at = seats.get(e.clientId) || await newest(), r = at && await read(at, u); return r || fetch(q).catch(no); }
    const today = refresh(); e.waitUntil(today); if (!home) { const r = await fetch(q).catch(() => null); if (r) return r; }
    const name = (await Promise.race([today, new Promise((ok) => setTimeout(ok, WAIT, null))])) || await newest() || await today; if (!name) return fetch(q).catch(no); // a line that stalls counts as none, if there is a copy
    seats.set(e.resultingClientId, name); return new Response((await (await read(name, HOME)).text()).replace('<html', `<html data-edition="${name}"`), { headers: { 'content-type': 'text/html; charset=utf-8' } }); // index.html looks for the mark
  })());
});
