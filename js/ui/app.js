// The shell: clock, routing, saves, search, tape. Screens live in ./screens and only render.
import { startGame, step, act } from '../engine/index.js';
import { account, netWorth } from '../engine/market.js';
import { groupOf } from '../engine/ledger.js';
import { fmtDate, fmtQtr, money, spct, px, pct, DAYS_QTR } from '../engine/util.js';
import { CODEX, codexLookup } from '../data/codex.js';
import { CMD } from '../data/industries.js';
import { h, G, morph, local, btn, ic, modal, closeModal, drawModal, modalOpen, toast, paintAll, showTip, hideTip, chg, table, select, empty } from './kit.js';
import * as store from './store.js';
import { snd, play } from './sound.js';
import { sealHtml } from './parts.js';
import { SCREENS, NAV } from './screens/index.js';

const $ = (id) => document.getElementById(id), app = $('app');
const V = (G.view = { id: 'title', p: null, x: null }), T = { speed: 0, acc: 0, last: 0, draw: 0, skip: null, dirtySave: false, saved: 0 };
G.time = T; G.play = play; G.snd = snd;

// ---------- navigation ----------
G.go = (id, p = null, x = null, push = true) => { if (!SCREENS[id]) id = 'desk'; V.id = id; V.p = p; V.x = x; $('rail')?.classList.remove('open'); hideTip(); const hs = '#' + id + (p ? '-' + String(p).replace(/[^\w]/g, '-') : ''); if (push && location.hash !== hs) try { history.pushState(null, '', hs); } catch { location.hash = hs; } render(true); $('main')?.scrollTo(0, 0); };
function fromHash() { const m = /^#([a-z]+)(?:-([\w-]+))?$/.exec(location.hash); if (G.S && m && SCREENS[m[1]]) G.go(m[1], m[2] || null, null, false); }
addEventListener('popstate', fromHash); addEventListener('hashchange', fromHash);

// ---------- actions ----------
G.as = () => (G.S.flags.as && (G.S.flags.as === 'P' || G.S.cos[G.S.flags.as]?.ctrl === 'P') ? G.S.flags.as : 'P');
G.act = (a, o = {}) => { const r = act(G.S, a); if (!o.quiet || !r.ok) toast(r.msg || (r.ok ? 'Done.' : 'That did not work.'), r.ok); play(r.ok ? (o.sound || 'till') : 'thud'); T.dirtySave = true; render(); return r; };

// ---------- the clock ----------
const PACE = [0, 900, 260, 55]; // ms per trading day
G.setSpeed = (n) => { T.speed = n; T.skip = null; T.acc = 0; render(); };
G.skip = (kind) => { const S = G.S, d = S.day; T.skip = kind === 'week' ? d - (d % 5) + 5 : kind === 'qtr' ? d - (d % DAYS_QTR) + DAYS_QTR : d + 260; T.speed = 0; render(); };
const letters = () => G.S.inbox.filter((m) => !m.read && !m.done).length;
function day() { const S = G.S, n0 = S.inbox.length, last = S.inbox[n0 - 1]?.id; step(S); const i = S.inbox.findIndex((m) => m.id === last), fresh = S.inbox.slice(i + 1); T.dirtySave = true;
  if (S.over && !T.overSeen) { T.overSeen = true; T.speed = 0; T.skip = null; play('bell'); G.go('over'); return false; }
  if (fresh.length) { const p = fresh.find((m) => m.pause !== false); play('letter'); if (p) { T.speed = 0; T.skip = null; toastLetter(p); return false; } } return true; }
function toastLetter(m) { const t = h('div.toast', { onclick: () => { t.remove(); G.openLetter(m.id); } }, h('b', m.from), h('div', m.subj), h('div', { style: { opacity: .75, fontSize: '13px' } }, 'Clock stopped. Open letter')); $('toasts').append(t); setTimeout(() => t.remove(), 9000); }
function frame(t) {
  requestAnimationFrame(frame); const S = G.S; if (!S || V.id === 'title') { T.last = t; return; }
  const dt = Math.min(250, t - T.last); T.last = t; if (modalOpen() || (!T.speed && !T.skip)) { if (T.dirtySave && t - T.saved > 20000) autosave(t); return; }
  const t0 = performance.now(); let moved = false;
  if (T.skip) { while (T.skip && S.day < T.skip && performance.now() - t0 < 26) { moved = true; if (!day()) break; } if (T.skip && S.day >= T.skip) { T.skip = null; play('bell'); } }
  else { T.acc += dt; const p = PACE[T.speed]; while (T.acc >= p && performance.now() - t0 < 26) { T.acc -= p; moved = true; if (!day()) break; } if (T.acc > p * 6) T.acc = 0; }
  if (moved && (t - T.draw > (T.speed === 1 ? 60 : 210) || (!T.speed && !T.skip))) { T.draw = t; render(); }
  if (S.day % DAYS_QTR === 0 && T.asq !== S.day) { T.asq = S.day; autosave(t); }
}
const meta = () => ({ name: G.S.opts.name, date: fmtDate(G.S), nw: netWorth(G.S, 'P'), day: G.S.day, scenario: G.S.opts.scenario, difficulty: G.S.opts.difficulty });
function autosave(t = performance.now()) { if (!G.S || !T.dirtySave) return; T.saved = t; T.dirtySave = false; store.save('auto', G.S, meta()); }
G.saveTo = (slot) => store.save(slot, G.S, meta()).then((ok) => toast(ok ? 'Saved in this browser.' : 'Saved for this session only: browser storage is blocked here.', ok));
addEventListener('visibilitychange', () => { if (document.hidden) autosave(); }); addEventListener('pagehide', () => autosave());

// ---------- starting ----------
G.start = (S, fresh) => { G.S = S; T.speed = 0; T.skip = null; T.overSeen = !!S.over; T.dirtySave = true; shell(); G.go('desk'); play('bell'); if (fresh) setTimeout(() => SCREENS.desk.welcome?.(), 250); };
G.newGame = (o) => { app.replaceChildren(h('div', { style: { padding: '18vh 24px', textAlign: 'center' } }, h('h1', 'Printing the back numbers'), h('p.mut', { style: { margin: '10px auto' } }, 'A year of prices, results and grudges, so you have something to read.'))); setTimeout(() => G.start(startGame(o), true), 40); };
G.quit = () => { autosave(); T.speed = 0; T.skip = null; V.id = 'title'; app.className = ''; app.replaceChildren(); render(true); };

// ---------- rendering ----------
G.rerender = () => { render(); if (modalOpen()) drawModal(); };
let raf = 0; function render(now) { if (now) { cancelAnimationFrame(raf); raf = 0; paint(); return; } raf ||= requestAnimationFrame(() => { raf = 0; paint(); }); }
function paint() {
  if (V.id === 'title') { const n = h('div.titlepage', SCREENS.title.render()); if (app.firstChild?.className === 'titlepage') morph(app.firstChild, n); else { app.style.display = 'block'; app.style.overflow = 'auto'; app.replaceChildren(n); } paintAll(app); return; }
  if (!$('main')) shell(); drawTop(); drawRail(); drawTape();
  const s = SCREENS[V.id], key = V.id + ':' + (V.p || ''), n = h('div.screen', { key }); try { n.append(s.render(V.p, V.x)); } catch (e) { console.error(e); n.append(h('div.panel', empty('This page failed to print', String(e?.message || e), btn('Back to the desk', () => G.go('desk'))))); }
  const m = $('main'); if (m.firstChild) morph(m.firstChild, n); else m.append(n); paintAll(m);
}
function shell() {
  app.style.display = ''; app.style.overflow = ''; app.replaceChildren(h('header', { id: 'top' }), h('div', { id: 'tape', 'aria-hidden': 'true' }), h('nav', { id: 'rail', 'aria-label': 'Sections' }), h('main', { id: 'main', tabindex: -1 }), h('nav', { id: 'tabbar', 'aria-label': 'Sections' }));
}
function drawTop() {
  const S = G.S, a = account(S, G.as()), P = account(S, 'P'), nwd = S.ents.P.nwd || [], prev = nwd[nwd.length - 2] || P.nw, own = groupOf(S, 'P'), n = letters(), as = G.as(), run = T.speed || T.skip;
  const el = h('header', { id: 'top' },
    h('button.mast', { type: 'button', onclick: () => G.go('desk') }, 'Covenant Lite'),
    h('div.date', h('b', fmtDate(S)), h('span', fmtQtr(S))),
    h('div.clock', { role: 'group', 'aria-label': 'Clock' }, [['pause', 0, 'Pause (space)'], ['play', 1, 'One day at a time'], ['fast', 2, 'Four days a second'], ['faster', 3, 'A quarter in four seconds']].map(([i, s, t]) => h('button', { type: 'button', title: t, 'aria-label': t, 'aria-pressed': String(!T.skip && T.speed === s), onclick: () => G.setSpeed(s) }, ic(i, 16))),
      h('button.hide-s', { type: 'button', title: 'Run to Friday', onclick: () => G.skip('week') }, 'Week'), h('button', { type: 'button', title: 'Run to quarter end, stopping for letters', onclick: () => G.skip('qtr') }, 'Quarter')),
    h('div.sp'),
    h('div.fig', h('small', 'Net worth'), h('b', money(P.nw)), ' ', h('span.sm', { class: P.nw >= prev ? 'up' : 'down' }, spct(prev ? P.nw / prev - 1 : 0, 2))),
    h('div.fig.hide-s', h('small', as === 'P' ? (a.cash < 0 ? 'Margin loan' : 'Cash') : S.cos[as].id + ' cash'), h('b', money(a.cash))),
    own.length > 0 && h('div.hide-s', select([['P', `Acting as yourself`], ...own.map((c) => [c, `Acting as ${S.cos[c].name}`])], as, (v) => { S.flags.as = v; render(); }, { id: 'act-as', label: 'Acting as' })),
    h('button.ib', { type: 'button', title: 'Find anything (/)', 'aria-label': 'Search', onclick: palette }, ic('search', 20)),
    h('button.ib', { type: 'button', title: 'Letters', 'aria-label': `Inbox, ${n} unread`, onclick: () => G.go('inbox') }, ic('envelope', 20), n > 0 && h('span.badge', n)),
    h('button.ib', { type: 'button', title: 'Save, load, options', 'aria-label': 'Menu', onclick: menu }, ic('gear', 20)));
  morph($('top'), el); document.title = run ? `${fmtDate(S)} · Covenant Lite` : 'Covenant Lite';
}
function drawRail() {
  const S = G.S, n = letters(); const b = (id) => { const s = SCREENS[id]; return h('button', { type: 'button', title: s.nav, 'aria-label': s.nav, 'aria-current': V.id === id ? 'page' : null, onclick: () => G.go(id) }, ic(s.icon, 20), h('span', s.nav), id === 'inbox' && n > 0 && h('i.n', { style: { fontStyle: 'normal' } }, n), s.count && s.count(S) > 0 && h('i.n', { style: { fontStyle: 'normal' } }, s.count(S))); };
  morph($('rail'), h('nav', { id: 'rail', 'aria-label': 'Sections', class: $('rail').classList.contains('open') ? 'open' : '' }, NAV.map(([g, ids]) => [g && h('div.grp', g), ids.map(b)])));
  morph($('tabbar'), h('nav', { id: 'tabbar', 'aria-label': 'Sections' }, ['desk', 'stocks', 'deals', 'reports'].map((id) => h('button', { type: 'button', 'aria-current': V.id === id ? 'page' : null, onclick: () => G.go(id) }, ic(SCREENS[id].icon, 21), SCREENS[id].nav)), h('button', { type: 'button', onclick: () => $('rail').classList.toggle('open') }, ic('menu', 21), 'More', n > 0 && h('span.badge', { style: { right: '22%' } }, n))));
}
let tapeSet = null, tapeDay = -99; function drawTape() {
  const S = G.S; if (!tapeSet || S.day - tapeDay > 21 || tapeSet.S !== S) { const own = Object.keys(S.ents.P.port.eq), all = S.order.filter((i) => S.cos[i].status === 'public'), big = [...all].sort((a, b) => S.cos[b].px * S.cos[b].shares - S.cos[a].px * S.cos[a].shares).slice(0, 24), mv = [...all].sort((a, b) => Math.abs(S.cos[b].px / S.cos[b].p0 - 1) - Math.abs(S.cos[a].px / S.cos[a].p0 - 1)).slice(0, 14); tapeSet = { S, ids: [...new Set([...own, ...S.watch, ...mv, ...big])].slice(0, 46) }; tapeDay = S.day; }
  const it = (nm, p, c, go) => h('a', { onclick: go }, h('b', nm), p + ' ', h('span', { class: c >= 0 ? 'up' : 'down' }, spct(c, 2)));
  const one = () => [it('INDEX', S.idx.toFixed(1), S.idxR || 0, () => G.go('stocks')), it('10Y', pct(S.govs && S.hist.y10.at(-1) || 0, 2), 0, () => G.go('credit')), ...tapeSet.ids.filter((i) => S.cos[i] && S.cos[i].status !== 'dead').map((i) => it(i, px(S.cos[i].px), S.cos[i].px / S.cos[i].p0 - 1, () => G.go('company', i))), ...['CL', 'GC', 'HG', 'ZC'].map((c) => it(CMD[c].name.toUpperCase(), px(S.cmd[c].px), S.cmd[c].p0 ? S.cmd[c].px / S.cmd[c].p0 - 1 : 0, () => G.go('commodities', c)))];
  morph($('tape'), h('div', { id: 'tape', 'aria-hidden': 'true' }, h('div.run', { style: { '--dur': '150s' } }, one(), one())));
}

// ---------- search ----------
function palette() {
  const st = { q: '' }, S = G.S; const hits = () => { const q = st.q.trim().toLowerCase(); if (!q) return NAV.flatMap(([, ids]) => ids).slice(0, 14).map((i) => ({ k: SCREENS[i].nav, d: 'Section', go: () => G.go(i) })); const o = [];
    for (const i of S.order) { const c = S.cos[i]; if (c.status === 'dead') continue; const a = i.toLowerCase(), b = c.name.toLowerCase(), s = a === q ? 0 : a.startsWith(q) ? 1 : b.startsWith(q) ? 2 : b.includes(q) ? 3 : 9; if (s < 9) o.push({ s, k: `${c.name}`, d: `${i} · ${px(c.px)} · ${money(c.px * c.shares)}`, art: sealHtml(c.id, 26), go: () => G.go('company', i) }); }
    for (const e of Object.values(S.ents)) if (e.kind === 'raider' && e.name.toLowerCase().includes(q)) o.push({ s: 2, k: e.name, d: 'Rival', go: () => G.go('rivals', e.id) }); for (const s of Object.values(SCREENS)) if (s.nav?.toLowerCase().includes(q)) o.push({ s: 1, k: s.nav, d: 'Section', go: () => G.go(s.id) }); for (const c of CODEX) { const t = c.term.toLowerCase(); if (t.includes(q) || c.aka?.some((x) => x.toLowerCase() === q)) o.push({ s: t.startsWith(q) ? 2.5 : 4, k: c.term, d: 'Codex: ' + c.s, go: () => G.go('codex', c.id) }); } return o.sort((a, b) => a.s - b.s).slice(0, 14); };
  const pick = (x) => { closeModal(true); x.go(); };
  modal({ title: 'Find a company, rival, section or term', body: () => h('div', h('input', { type: 'search', id: 'pal', placeholder: 'Name, ticker, or “cramdown”', autofocus: true, value: st.q, autocomplete: 'off', oninput: (e) => { st.q = e.target.value; drawModal(); }, onkeydown: (e) => { if (e.key === 'Enter') { const x = hits()[0]; if (x) pick(x); } } }), h('table.mt', h('tbody', hits().map((x) => h('tr.l', { onclick: () => pick(x) }, h('td', h('div.nm', x.art && h('span', { html: x.art }), h('b', x.k))), h('td.mut', x.d)))))) });
}
G.palette = palette;

// ---------- menu ----------
function menu() {
  const st = { saves: null, code: '', msg: '' }; store.list().then((l) => { st.saves = l; drawModal(); }); const slots = ['slot1', 'slot2', 'slot3'];
  const load = async (s) => { const S = await store.load(s); if (S) { closeModal(true); G.start(S); toast('Loaded.'); } };
  modal({ title: 'Game', body: () => h('div.col',
    h('h3', 'Save and load'), table([{ k: 'n', label: 'Slot' }, { k: 'd', label: 'What' }, { k: 'x', label: '', sort: false }], [...slots.map((s, i) => ['Slot ' + (i + 1), s]), ['Autosave', 'auto']].map(([n, s]) => { const m = st.saves?.find((z) => z.slot === s); return { n, d: m ? `${m.name}, ${m.date}, ${money(m.nw)}` : 'Empty', x: h('div.row.gap6', s !== 'auto' && btn('Save here', () => G.saveTo(s).then(() => store.list().then((l) => { st.saves = l; drawModal(); })), { c: 'xs' }), m && btn('Load', () => load(s), { c: 'xs' })) }; }), { id: 'saves', nosort: true }),
    h('h3', 'Move this game to another machine'), h('p.mut.sm', 'Copy the whole game as text, or paste one here to load it.'), h('textarea', { rows: 3, id: 'savecode', value: st.code, placeholder: 'Paste a save here', oninput: (e) => { st.code = e.target.value; } }),
    h('div.row', btn('Copy save as text', async () => { const t = await store.pack(G.S); try { await navigator.clipboard.writeText(t); st.msg = `Copied ${Math.round(t.length / 1024)} KB.`; } catch { st.code = t; st.msg = 'Clipboard refused; select and copy the text above.'; const a = $('savecode'); if (a) a.value = t; } drawModal(); }, { ic: 'copy' }), btn('Load pasted save', async () => { try { const S = await store.unpack(st.code); closeModal(true); G.start(S); } catch (e) { st.msg = e.message; drawModal(); } }), h('span.mut.sm', st.msg)), h('hr'),
    h('div.row', btn(snd.on ? 'Sound is on' : 'Sound is off', () => { snd.on = !snd.on; try { localStorage.setItem('cl-snd', snd.on ? '1' : '0'); } catch { /* no storage */ } drawModal(); }, { ic: snd.on ? 'sound' : 'mute' }), btn('Retire and file the obituary', () => { closeModal(true); G.go('career'); }), h('div.sp'), btn('Leave to the front page', () => { closeModal(true); G.quit(); }))) });
}

// ---------- keys, hover terms ----------
addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalOpen()) { closeModal(); return; } if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || e.metaKey && e.key !== 'k' || e.altKey || !G.S || V.id === 'title') return; if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) { e.preventDefault(); if (!modalOpen()) palette(); return; } if (modalOpen() || e.ctrlKey) return; if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); G.setSpeed(T.speed || T.skip ? 0 : 1); } else if ('123'.includes(e.key)) G.setSpeed(+e.key); else if (e.key === '0') G.setSpeed(0); });
const tipFor = (t, x, y) => { if (t.dataset.term) { const c = codexLookup(t.dataset.term); if (c) showTip(h('div', h('b', c.term), h('div', c.s), h('div.dim', 'Click for the full entry')), x, y); } else if (t.dataset.tip) showTip(h('div', t.dataset.tip), x, y); };
document.addEventListener('pointerover', (e) => { const t = e.target.closest?.('[data-term],[data-tip]'); if (t) tipFor(t, e.clientX, e.clientY); }); document.addEventListener('pointerout', (e) => { if (e.target.closest?.('[data-term],[data-tip]')) hideTip(); });
document.addEventListener('focusin', (e) => { const t = e.target.closest?.('[data-term]'); if (t && t.matches(':focus-visible')) { const r = t.getBoundingClientRect(); tipFor(t, r.left, r.bottom); } }); document.addEventListener('focusout', hideTip);
document.addEventListener('click', (e) => { const t = e.target.closest?.('[data-term]'); if (t && G.S) { e.preventDefault(); e.stopPropagation(); hideTip(); G.showTerm(t.dataset.term); } }, true);
G.showTerm = (id) => { const c = codexLookup(id); if (!c) return; modal({ title: c.term, size: 'slim', body: () => h('div', h('p.serif', { style: { fontSize: '16px' } }, c.l), c.see?.length > 0 && h('div.row.gap6.mt', c.see.map((s) => { const k = codexLookup(s); return k && btn(k.term, () => { closeModal(); G.showTerm(s); }, { c: 'xs' }); }))) }); };

// ---------- boot ----------
try { snd.on = localStorage.getItem('cl-snd') !== '0'; } catch { /* no storage */ }
globalThis.CL = G; // console access for the curious
store.list().then((l) => { G.saves = l; render(true); requestAnimationFrame(frame); });
