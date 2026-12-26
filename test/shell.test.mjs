// The shell without a browser: saves, navigation, sheets, toasts, the service worker and the style sheet's promises.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs'; import vm from 'node:vm'; import { fileURLToPath } from 'node:url';
import { install, fakeIDB } from './fake-dom.mjs';
const root = fileURLToPath(new URL('..', import.meta.url)), read = (f) => fs.readFileSync(root + f, 'utf8'), nap = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const DOM = install({ phone: true }), idb = fakeIDB(); globalThis.indexedDB = idb.indexedDB;
const glass = { height: 700, offsetTop: 0, scale: 1, L: {}, addEventListener(t, f) { (this.L[t] ||= []).push(f); }, say(t, o) { Object.assign(this, o); (this.L[t] || []).forEach((f) => f()); } }; globalThis.visualViewport = glass; // what a phone leaves visible, keyboard and all
const store = await import('../js/ui/store.js'), kit = await import('../js/ui/kit.js'); await import('../js/ui/app.js'); const { newGame, step } = await import('../js/engine/index.js'); 
const { G } = kit, $ = (s) => document.querySelector(s), all = (s) => document.querySelectorAll(s);
const until = async (f, why) => { for (let i = 0; i < 2000; i++) { DOM.crank(); if (f()) return; await nap(2); } assert.fail('never happened: ' + why); }, settle = async () => { for (let i = 0; i < 12; i++) { DOM.crank(); await nap(3); } };
const button = (t, at = document.body) => { const b = at.querySelectorAll('button').find((x) => x.textContent.includes(t)); assert.ok(b, `a button saying "${t}"`); return b; }, sheet = () => $('#modal .dlg'), title = () => $('#modal h2')?.textContent || null, body = () => $('#modal .body').textContent;
const flush = async () => { document.hidden = true; DOM.emit('visibilitychange'); document.hidden = false; await nap(60); await settle(); }; // putting the phone down saves at once
const shut = async () => { while (sheet()) { $('#modal .x').click(); await settle(); } }, names = () => [...idb.data.meta.values()].map((m) => `${m.slot} ${m.name} ${m.day}`).sort();
const begin = async (o) => { G.start(newGame({ scenario: 'bust', difficulty: 'heir', ...o }), true); await nap(300); await settle(); await shut(); }; // no prologue: this is about the shell

// ---------- the shelf ----------
const M = (slot, cid, day, at = day) => ({ slot, cid, day, at, name: cid, date: 'd' + day, nw: 1 });
test('a save may only be written over by the same career, no earlier', () => { assert.ok(store.continues(M('auto', 'a', 10), M('', 'a', 10))); assert.ok(!store.continues(M('auto', 'a', 10), M('', 'a', 9))); assert.ok(!store.continues(M('auto', 'a', 10), M('', 'b', 99))); assert.ok(!store.continues({ day: 1 }, M('', undefined, 2)), 'two saves without an id are never assumed to match'); });
test('the shelf keeps one copy per career and drops the least played', () => {
  assert.deepEqual(store.shelve([], M('auto', 'a', 5)), { slot: 'prev1', clear: [], drop: null }); assert.equal(store.shelve([M('prev1', 'a', 3), M('prev2', 'b', 9)], M('auto', 'a', 5)).slot, 'prev1'); assert.equal(store.shelve([M('prev1', 'a', 30)], M('auto', 'a', 5)).slot, 'prev2', 'a later position of the same career is not lost to an earlier one');
  assert.deepEqual(store.shelve([M('prev1', 'a', 300), M('prev2', 'b', 20), M('prev3', 'c', 900)], M('auto', 'd', 5), M('', 'c', 900)), { slot: 'prev3', clear: [], drop: null }, 'a game taken off the shelf to be played leaves its place to the one it replaces');
  const full = [M('prev1', 'a', 300), M('prev2', 'b', 20), M('prev3', 'c', 900)], x = store.shelve(full, M('auto', 'd', 5)); assert.equal(x.slot, 'prev2'); assert.equal(x.drop.cid, 'b'); assert.equal(store.displaced([M('auto', 'd', 5), ...full]).cid, 'b'); assert.equal(store.displaced(full), null);
});

// ---------- careers and saves, through the real shell ----------
test('leaving a career lists it, and the next one shelves it instead of destroying it', async () => {
  await until(() => $('.titlepage'), 'the front page'); assert.ok(!all('button').some((b) => /Continue/.test(b.textContent))); button('Saved games');
  // an autosave written by the first edition: no career id anywhere
  await begin({ name: 'First Career', seed: 'aa' }); assert.ok(G.S.flags.cid); const S = G.S, old = structuredClone(S); delete old.flags.cid; idb.data.saves.set('auto', old); idb.data.meta.set('auto', { slot: 'auto', name: 'Old Hand', date: '1 Jan 2009', nw: 1, day: 0, at: 1, v: 1 }); G.time.dirtySave = true;
  await G.quit(); assert.equal(G.view.id, 'title'); assert.deepEqual(names(), ['auto First Career 0', 'prev1 Old Hand 0']); assert.match(button('Continue').textContent, /First Career/);
  // the start button reads the store when pressed: a stale list must not hide the warning
  G.saves = []; DOM.crank(); button('Ring the opening bell').click(); await until(sheet, 'the warning'); assert.match(body(), /First Career, .*Earlier games/); button('Cancel').click(); await settle();
  G.newGame({ name: 'Second Career', seed: 'bb', scenario: 'bust', difficulty: 'heir' }); assert.equal(G.view.id, 'loading'); G.newGame({ name: 'Twice', seed: 'cc' }); G.rerender(); DOM.crank(); assert.ok(!$('.titlepage'), 'nothing redraws the front page over the progress bar'); assert.match($('#app').textContent, /Printing the back numbers/);
  await until(() => G.view.id === 'desk', 'the second career'); assert.equal(G.S.opts.name, 'Second Career'); await flush(); assert.deepEqual(names(), ['auto Second Career 260', 'prev1 Old Hand 0', 'prev2 First Career 0']);
  assert.equal((await store.load('prev2')).seed, 'aa'); await shut();
});
test('loading or saving asks first when a position would be given up, and only then', async () => {
  await G.saveTo('slot1'); const d1 = G.S.day; for (let i = 0; i < 12; i++) step(G.S); G.time.dirtySave = true;
  G.menu(); await until(() => /Second Career/.test(body()), 'the list'); const slot = (n) => all('#modal .slot').find((x) => x.textContent.includes(n));
  button('Load', slot('Slot 1')).click(); await until(() => /Go back/.test(title()), 'the question'); assert.match(body(), /kept under Earlier games/); button('Load it').click(); await until(() => G.S.day === d1 && !sheet(), 'the earlier position'); assert.equal(G.view.id, 'desk');
  await flush(); assert.ok(names().includes('auto Second Career 260') && names().some((x) => /^prev\d Second Career 272$/.test(x)), 'the later position went to the shelf: ' + names());
  G.menu(); await until(() => /Second Career/.test(body()), 'the list'); button('Save here', slot('Slot 1')).click(); await settle(); assert.equal(title(), 'Game', 'saving the same career over itself needs no question');
  idb.data.meta.set('slot1', { ...idb.data.meta.get('slot1'), cid: 'other', name: 'Somebody Else' }); await shut(); G.menu(); await until(() => /Somebody Else/.test(body()), 'the other career'); button('Save here', slot('Slot 1')).click(); await settle(); assert.equal(title(), 'Replace this save?'); assert.match(body(), /Somebody Else/); await shut(); assert.equal(idb.data.meta.get('slot1').cid, 'other'); assert.ok(!DOM.H.left, 'closing two sheets at once never walks out of the page');
});
test('a refused save is announced, held, and destroys nothing', async () => {
  const kept = names(); idb.full = true; G.S.flags.cid = 'fresh'; G.time.dirtySave = true; assert.equal(await store.save('auto', G.S, { name: 'Third', day: G.S.day }), false); assert.deepEqual(names(), kept, 'the transaction left the old autosave alone');
  assert.equal(await G.saveTo('slot2'), false); assert.ok(!$('#notice').hidden); assert.match($('#notice').textContent, /not keeping saves.*Save to a file/); const l = await store.list(); assert.ok(l.some((m) => m.slot === 'mem:slot2' && m.mem) && l.some((m) => m.slot === 'auto')); assert.equal((await store.load('mem:slot2')).seed, G.S.seed);
  idb.full = false; assert.equal(await G.saveTo('slot2'), true); assert.ok($('#notice').hidden); assert.ok(!(await store.list()).some((m) => m.slot === 'mem:slot2')); await store.remove('mem:auto');
});
test('a save survives the trip through text, and a broken one says so', async () => {
  const t = await store.pack(G.S); assert.match(t, /^CL1:/); assert.deepEqual(await store.unpack(' ' + t.slice(0, 500) + '\r\n' + t.slice(500) + '\n'), JSON.parse(JSON.stringify(G.S))); assert.equal((await store.unpack('CL0:' + JSON.stringify(G.S))).day, G.S.day);
  await assert.rejects(store.unpack(t.slice(0, 5000)), /damaged or incomplete/); await assert.rejects(store.unpack('Dear Sir'), /does not look like/); await assert.rejects(store.unpack('CL0:' + JSON.stringify({ ...G.S, v: 99 })), /incompatible/);
});

// ---------- acting, moving about ----------
test('an action whose sheet can no longer be drawn still lets its caller close it', async () => {
  const err = console.error, said = []; console.error = (e) => said.push(e); let possible = true, closed = 0; kit.modal({ title: 'File', body: () => { if (!possible) throw new Error('no longer possible'); return kit.h('p', 'Preview'); }, foot: (close) => [kit.btn('File it', () => { possible = false; const r = G.act({ type: 'watch.toggle', co: G.S.order[0] }); assert.ok(r.ok); closed++; close(); })] }); await settle(); button('File it').click(); await settle(); assert.equal(closed, 1); assert.equal(sheet(), null); assert.deepEqual(said, [], 'the sheet is closed before it would be redrawn');
  possible = true; kit.modal({ title: 'File', body: () => { if (!possible) throw new Error('x'); return kit.h('p', 'Preview'); } }); possible = false; kit.drawModal(); console.error = err; assert.match(body(), /failed to print/); await shut();
});
test('the section buttons return to what was open there, never to a company that is gone', async () => {
  const T = G.S.order.find((i) => G.S.cos[i].status === 'public'), tab = (n) => { all('#dock .tab')[n].click(); DOM.crank(); }; G.go('company', T); tab(2); assert.equal(G.view.id, 'deals'); tab(1); assert.deepEqual([G.view.id, G.view.p], ['company', T]);
  G.go('credit', null, { tab: 'gov' }); tab(0); tab(1); assert.deepEqual([G.view.id, G.view.x], ['credit', { tab: 'gov' }]); G.go('company', T); tab(2); const st = G.S.cos[T].status; G.S.cos[T].status = 'dead'; tab(1); G.S.cos[T].status = st; assert.equal(G.view.id, 'stocks'); tab(1); assert.equal(G.view.id, 'stocks'); G.go('desk');
});
test('a finished mission is announced once, badged on every phone control, and collected', async () => {
  $('#toasts').replaceChildren(); const T = G.S.order.find((i) => G.S.cos[i].status === 'public'), r = G.act({ type: 'eq.trade', co: T, q: .01 }); assert.ok(r.ok, r.msg); const t = $('#toasts button.toast'); assert.match(t.textContent, /^Mission complete: .*Collect \$/); await settle();
  assert.match(all('#dock .tab')[3].textContent, /More1/); assert.equal(all('#dock .tab')[3].getAttribute('aria-label'), 'More, 1 waiting'); G.act({ type: 'watch.toggle', co: T }); assert.equal(all('#toasts button.toast').length, 1, 'said once');
  all('#dock .tab')[3].click(); await settle(); assert.match(all('#modal .tile').find((x) => /Career/.test(x.textContent)).textContent, /Career1/); await shut(); t.click(); DOM.crank(); assert.deepEqual([G.view.id, G.view.p], ['career', 'missions']); assert.match(all('#sub button').at(-1).textContent, /Career1/);
  G.act({ type: 'goal.claim', id: 'stake' }); DOM.crank(); assert.equal(all('#dock .tab')[3].textContent, 'More'); G.go('desk');
});
test('the links that lead a new player to a first trade are buttons, as large as a finger', () => {
  G.go('desk'); DOM.crank(); const small = all('#main a').filter((e) => e.classList.contains('sm') && !e.closest('.wire')).map((e) => e.textContent); assert.deepEqual(small, []);
  for (const t of ['All goals', 'Go', 'Take me there']) { const b = all('#main button').find((x) => x.textContent === t); assert.ok(b?.classList.contains('xs'), t); } const css = read('css/app.css'), finger = css.slice(css.indexOf('@media(max-width:820px),(pointer:coarse)')); assert.ok(+/\.btn\.xs\{min-height:(\d+)px/.exec(finger)[1] >= 34);
  all('#main button').find((x) => x.textContent === 'All goals').click(); DOM.crank(); assert.equal(G.view.id, 'career'); G.go('desk');
});
test('Enter in the search box opens one page and nothing else', async () => {
  G.palette(); await settle(); const T = G.S.order[8], i = $('#pal'); i.value = T; i.fire('input'); const e = i.fire('keydown', { key: 'Enter' }); assert.ok(e.defaultPrevented, 'the same key press must not land on whatever regains focus'); await settle(); assert.deepEqual([G.view.id, G.view.p, sheet()], ['company', T, null]);
});
test('a finished career opens on its obituary and the clock says why it will not run', async () => {
  G.menu(); await settle(); button('Retire and file').click(); await settle(); assert.deepEqual([G.view.id, G.view.p], ['career', 'record']); assert.ok(G.act({ type: 'game.retire' }).ok); G.go('desk'); $('#toasts').replaceChildren(); $('#dock .go').click(); assert.equal(G.time.speed, 0); assert.equal(G.view.id, 'over'); assert.match($('#toasts').textContent, /ended/); G.go('desk'); G.skip('qtr'); assert.equal(G.time.skip, null); assert.equal(G.view.id, 'over');
  G.start(JSON.parse(JSON.stringify(G.S))); assert.equal(G.view.id, 'over'); assert.ok(G.act({ type: 'game.continue' }).ok); G.setSpeed(1); assert.equal(G.time.speed, 1); G.setSpeed(0);
});

// ---------- the small layer ----------
test('links, rows and column heads that act on a click can be reached and pressed from the keyboard', () => {
  let n = 0; const f = () => { n++; }; for (const e of [kit.h('a', { onclick: f }, 'x'), kit.h('tr.l', { onclick: f }), kit.h('th', { onclick: f })]) { assert.equal(e.getAttribute('tabindex'), '0'); e.fire('keydown', { key: 'Enter' }); } assert.equal(n, 3); assert.equal(kit.h('a', { onclick: f }).getAttribute('role'), 'link');
  assert.equal(kit.h('a', { href: '#x', onclick: f }).getAttribute('tabindex'), null); assert.equal(kit.h('a', { onclick: f, tabindex: -1 }).getAttribute('tabindex'), '-1'); assert.equal(kit.h('tr').getAttribute('tabindex'), null); assert.ok(!all('#tape a').some((a) => a.getAttribute('tabindex') !== '-1'), 'the hidden tape is not a hundred tab stops');
});
test('an open sheet holds the focus and the page behind it is inert', async () => {
  const from = $('#dock .go'); from.focus(); kit.modal({ title: 'One', body: () => kit.h('input', { id: 'q' }) }); await nap(40); assert.equal($('#app').inert, true); assert.equal(document.activeElement, sheet(), 'on a touch screen the sheet itself, so no keyboard pops up'); kit.modal({ title: 'Two', body: () => 'x' }); await nap(40); kit.closeModal(); assert.equal(document.activeElement, sheet()); kit.closeModal(); assert.equal($('#app').inert, false); assert.equal(document.activeElement, from); await settle(); assert.equal(history.state?.sheet || 0, 0);
});
test('a sheet stands on the keyboard, follows a page pushed up under it, and comes down with it', async () => {
  // the fake lays nothing out, so the box is worked out here the way the style sheet does it: the foot rises by --kb
  const el = $('#modal'), at = (k) => parseFloat(el.style[k] || 0), box = el.getBoundingClientRect; let glassFoot = 700; el.getBoundingClientRect = () => (el.classList.contains('on') ? { top: 0, bottom: glassFoot - at('--kb') } : { top: 0, bottom: 0 });
  try {
    glass.say('resize', { height: 400 }); assert.equal(at('--kb'), 0, 'nothing is open'); glass.say('resize', { height: 700 }); G.palette(); await settle(); assert.ok(sheet().classList.contains('tall'), 'the list under the field changes as one types, so the sheet keeps its height'); assert.equal(at('--kb'), 0);
    glass.say('resize', { height: 380 }); assert.deepEqual([at('--kb'), at('--pan')], [320, 0]); glass.say('scroll', { offsetTop: 150 }); assert.deepEqual([at('--kb'), at('--pan')], [170, 150], 'the browser has pushed the page up by 150 to show the field'); const i = $('#pal'); i.value = 'x'; i.fire('input'); assert.deepEqual([at('--kb'), at('--pan')], [170, 150]); assert.ok(el.classList.contains('kb'));
    glass.say('resize', { height: 700, offsetTop: 0 }); assert.deepEqual([at('--kb'), at('--pan')], [0, 0]); glass.say('resize', { height: 380 }); assert.equal(at('--kb'), 320); await shut(); assert.deepEqual([at('--kb'), at('--pan'), el.classList.contains('kb')], [0, 0, false], 'a closed sheet leaves nothing behind');
    // the installed app: the box is 59 taller than the page iOS admits to, which is no keyboard. And two fingers are no keyboard either
    glassFoot = 759; glass.say('resize', { height: 700 }); G.palette(); await settle(); glass.say('scroll', {}); assert.equal(at('--kb'), 0); glass.say('resize', { height: 380 }); assert.equal(at('--kb'), 379); glass.say('resize', { height: 350, scale: 2 }); assert.equal(at('--kb'), 0);
  } finally { el.getBoundingClientRect = box; glass.say('resize', { height: 700, offsetTop: 0, scale: 1 }); await shut(); }
  const css = read('css/app.css').replace(/\/\*[\s\S]*?\*\//g, ''), phone = css.slice(css.indexOf('@media(max-width:820px),(max-height:480px)')); assert.match(css, /#modal\{position:fixed;inset:0 0 var\(--kb,0px\);/); assert.match(phone, /#modal\{padding:var\(--pan,0px\) 0 0;/); assert.match(phone, /\.dlg\.tall\{height:92%\}/);
});
test('a toast is gone in six seconds on a phone, whatever it has to say', (t) => { t.mock.timers.enable({ apis: ['setTimeout'] }); $('#toasts').replaceChildren(); kit.toast('A very long account. '.repeat(30)); kit.toast('Short.'); t.mock.timers.tick(5900); assert.equal(all('.toast').length, 1); t.mock.timers.tick(200); assert.equal(all('.toast').length, 0); });

// ---------- style sheet ----------
const css = read('css/app.css'), tokens = (s) => Object.fromEntries([...s.matchAll(/(--[\w-]+):((?:[^;{}()]|\([^()]*\))+)/g)].map((m) => [m[1], m[2].trim()])), light = tokens(css.slice(css.indexOf(':root{'), css.indexOf('@supports'))), dual = tokens(css.slice(css.indexOf('@supports'), css.indexOf(':root[data-theme')));
test('browsers without light-dark() get the whole light theme, and it matches', () => {
  assert.ok(Object.keys(dual).length > 30); for (const k in dual) assert.equal(light[k], dual[k].replace(/light-dark\(([^,]+),[^)]+\)/g, '$1'), k); assert.ok(!Object.values(light).some((v) => v.includes('light-dark'))); assert.ok(!/light-dark/.test(css.slice(css.indexOf(':root[data-theme'))), 'rules use tokens, never light-dark() directly');
});
test('small text and the focus ring meet AA in both themes', () => {
  const hex = (h) => (h.length === 4 ? '#' + [...h.slice(1)].map((c) => c + c).join('') : h), lum = (h) => { const c = [1, 3, 5].map((i) => parseInt(hex(h).slice(i, i + 2), 16) / 255).map((x) => (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }, cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const dark = Object.fromEntries(Object.entries({ ...light, ...dual }).map(([k, v]) => [k, /^light-dark\([^,]+,([^)]+)\)$/.exec(v)?.[1] || v])); for (const [n, T] of [['light', light], ['dark', dark]]) { for (const f of ['ink', 'ink2', 'ink3', 'up', 'down', 'warn']) for (const b of ['bg', 'panel', 'raise', 'sunk']) assert.ok(cr(T['--' + f], T['--' + b]) >= 4.5, `${n} ${f} on ${b}: ${cr(T['--' + f], T['--' + b]).toFixed(2)}`); for (const b of ['bg', 'panel', 'raise', 'sunk']) assert.ok(cr(T['--focus'], T['--' + b]) >= 3); for (const b of ['board', 'board2']) assert.ok(cr(T['--board-ink'], T['--' + b]) >= 4.5); }
  assert.match(css, /#top,#tape,#dock,#rail[^{]*\{--focus:var\(--board-ink\)\}/);
});
test('the script and the style sheet agree on what a phone is', () => { const q = /mqDock = matchMedia\('([^']+)'\)/.exec(read('js/ui/app.js'))[1]; assert.ok(css.includes(`@media${q}{`), q); assert.match(q, /max-height:480px\) and \(pointer:coarse/); });

// ---------- offline ----------
test('one visit is enough to play offline, from / or from the installed app, and a stalled line counts as offline', async () => {
  const H = {}, disk = new Map(), O = 'https://x.test/', abs = (u) => new URL(typeof u === 'string' ? u : u.url, O).href; let net = 'up', asked = []; const cache = { match: async (u, o) => disk.get(o?.ignoreSearch ? abs(u).split('?')[0] : abs(u)), put: async (u, r) => { disk.set(abs(u), r); }, keys: async () => [...disk.keys()] };
  const reply = (u) => ({ ok: true, from: 'net', body: abs(u), clone() { return { ...this, from: 'cache' }; } }), fetch = (u, o) => { asked.push(abs(u)); return net === 'up' ? Promise.resolve(reply(u)) : net === 'down' ? Promise.reject(new Error('offline')) : new Promise((_, no) => o?.signal?.addEventListener('abort', () => no(new Error('aborted')))); };
  const self = { addEventListener: (t, f) => { H[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } }; vm.runInNewContext(read('sw.js').replace('WAIT = 3000', 'WAIT = 30'), { self, caches: { open: async () => cache }, fetch, location: { href: O + 'sw.js', origin: O.slice(0, -1) }, URL, Response: { error: () => ({ error: true }) }, AbortController, setTimeout, Promise, Set, Array });
  const wait = async (t, e = {}) => { let p; H[t]({ ...e, waitUntil: (x) => { p = x; } }); await p; }, get = (u, mode, id) => { let p; H.fetch({ request: { method: 'GET', url: O + u, mode }, clientId: mode ? '' : id, resultingClientId: mode ? id : '', respondWith: (x) => { p = x; } }); return p; };
  await wait('install'); await wait('activate'); assert.ok(disk.has(O) && disk.has(O + 'index.html')); for (const f of [...disk.keys()]) assert.ok(f === O || fs.existsSync(root + f.slice(O.length)), f + ' exists'); await wait('message', { data: { keep: [O + 'js/ui/kit.js', 'https://elsewhere.test/a.js'] } }); assert.ok(disk.has(O + 'js/ui/kit.js') && !disk.has('https://elsewhere.test/a.js'));
  assert.equal((await get('', 'navigate', 'a')).from, 'net'); assert.equal((await get('js/ui/kit.js', undefined, 'a')).from, 'net');
  net = 'down'; for (const u of ['', 'index.html', 'index.html?source=pwa', 'anything']) assert.ok((await get(u, 'navigate', 'b')).ok, u); assert.ok((await get('js/ui/kit.js', undefined, 'b')).ok); assert.ok((await get('nowhere.js', undefined, 'b')).error);
  net = 'stalled'; assert.ok((await get('', 'navigate', 'c')).ok); net = 'up'; asked = []; await get('js/ui/kit.js', undefined, 'c'); assert.deepEqual(asked, [], 'a page opened from the cache takes its modules from there too, so versions never mix');
});
test('the manifest and the page point at files that exist', () => { const m = JSON.parse(read('manifest.webmanifest')); for (const f of [m.start_url, ...m.icons.map((i) => i.src), ...[...read('index.html').matchAll(/(?:href|src)="([^":]+)"/g)].map((x) => x[1])]) assert.ok(fs.existsSync(root + f), f); });
test('the installed app fills the screen of an iPhone, and the haze iOS lays over the top has the colour of the header and nothing to blur', () => { const css = read('css/app.css').replace(/\/\*[\s\S]*?\*\//g, ''), page = read('index.html');
  assert.match(page, /<div id="cap"[^>]*><\/div>\s*<div id="app">/); const cap = /#cap\{([^}]*)\}/.exec(css)[1]; for (const r of [/position:fixed/, /top:0/, /left:0/, /right:0/, /height:env\(safe-area-inset-top/, /background:var\(--board\)/]) assert.match(cap, r); assert.doesNotMatch(cap, /pointer-events|backdrop-filter|opacity/);
  assert.match(css, /@media\(display-mode:standalone\)\{html,body\{height:100vh\}/, '100% and 100dvh leave out the status bar'); assert.match(css, /\.homeapp,\.homeapp body\{height:100vh\}/); assert.match(read('js/ui/app.js'), /navigator\.standalone\) document\.documentElement\.classList\.add\('homeapp'\)/);
  assert.match(css, /\.homeapp,\.homeapp body\{background:var\(--board\)\}\.homeapp #app\{background:var\(--bg\)\}/, 'iOS tints the haze with the background of the page'); assert.match(css, /html,body\{background:var\(--board\)\}#app\{background:var\(--bg\)\}/); assert.equal(css.match(/--haze:min\(env\(safe-area-inset-top,0px\),36px\)/g).length, 2);
  for (const m of css.matchAll(/#top\{[^}]*safe-area-inset-top[^}]*\}/g)) assert.match(m[0], /--haze/); assert.match(css, /#dock\{grid-area:dock;[^}]*position:relative;z-index:5/, 'iOS stacks a scrolling page above an unplaced dock and cuts the go button'); });
test('a game begun under the old charge for side lines keeps its prices, its loans get their right names, and a new game is not touched', async () => {
  const E = await import('../js/engine/index.js'), V = await import('../js/engine/valuation.js'), S = E.newGame({ seed: 'carry', scenario: 'modern', years: 0 }), D = Object.values(S.debts).find((d) => d.kind === 'TL'); const X = JSON.parse(JSON.stringify(S)); X.debts[D.id].rank = 40; X.debts[D.id].name = 'Second Lien Term Loan due 2031'; delete X.flags.named; const x0 = X.order.map((i) => X.cos[i]).filter((c) => c.segs.length > 1), add = x0.map((c) => V.carryOver(X, c)), s0 = x0.map((c) => c.sent);
  assert.ok(add.some((a) => a > .03) && add.some((a) => a < -.03) && add.every((a) => Math.abs(a) < .5)); const Z = JSON.parse(JSON.stringify(X)); Z.flags.named = 1; E.step(X); E.step(Z); assert.equal(X.debts[D.id].name, 'Unsecured Term Loan due 2031'); x0.forEach((c, i) => assert.ok(Math.abs(X.cos[c.id].sent - Z.cos[c.id].sent - add[i]) < .01 * Math.abs(add[i]) + 1e-9, c.id)); assert.deepEqual(E.audit(X), []);
});
test('the strips a phone cannot do without are not layers that iOS can lose', () => { const css = read('css/app.css').replace(/\/\*[\s\S]*?\*\//g, ''), phone = css.slice(css.indexOf('@media(max-width:820px),(max-height:480px)')); // the ticker, sections, tabs and buttons went blank on an iPhone while everything that does not scroll sideways stayed
  assert.doesNotMatch(css, /will-change|@keyframes tape/); for (const s of ['#sub:not([hidden])', '.acts']) { const r = phone.slice(phone.indexOf(s + '{')); assert.doesNotMatch(r.slice(0, r.indexOf('}')), /overflow-x|nowrap/, s); } assert.match(css, /\.tabs\{flex-wrap:wrap;overflow:visible/); assert.match(css, /\.mend \*\{overflow-x:clip!important\}/); });
