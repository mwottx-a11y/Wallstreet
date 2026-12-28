// The shell: clock, routing, saves, search, tape. Screens live in ./screens and only render.
import { prologue, step, act } from '../engine/index.js';
import { account, netWorth } from '../engine/market.js';
import { groupOf } from '../engine/ledger.js';
import { yld } from '../engine/valuation.js';
import { fmtDate, fmtQtr, money, spct, px, pct, DAYS_QTR } from '../engine/util.js';
import { CODEX, codexLookup } from '../data/codex.js';
import { CMD, IND } from '../data/industries.js';
import * as career from '../engine/career.js';
import { h, G, morph, local, btn, ic, modal, closeModal, drawModal, modalOpen, toast, paintAll, showTip, hideTip, chg, select, empty, touch, confirmBox, setPolish, setAsker, sheetBack, backPending, seg } from './kit.js';
import * as store from './store.js';
import { snd, play } from './sound.js';
import { sealHtml } from './parts.js';
import { SCREENS, NAV, FOLD } from './screens/index.js';
import { ensure } from '../engine/muni.js';
import { ISSUERS, ISSUER, LAW } from '../data/munis.js';
import { linkify, related, selfKey } from './links.js';
import { open as openPrivate, isQuiet } from '../engine/priv.js';
import { filled } from './screens/options.js';
import { openLesson, lessonBtn } from './screens/learn.js';
import { placeAsk, askSheet } from './explain.js';
import * as coach from './coach.js';
import { findLessons, lessonsOn } from '../learn/index.js';

if (navigator.standalone) document.documentElement.classList.add('homeapp'); // opened from an iPhone's home screen, see css/app.css
const $ = (id) => document.getElementById(id), app = $('app'), live = () => G.S && V.id !== 'title' && V.id !== 'loading'; // live: a game is on screen
const V = (G.view = { id: 'title', p: null, x: null }), T = { speed: 0, acc: 0, last: 0, draw: 0, skip: null, dirtySave: false, saved: 0, known: new Set(), due: 0 };
G.time = T; G.play = play; G.snd = snd;

// ---------- navigation ----------
// The address bar follows the screen. If a closing sheet is still unwinding its history entry, wait for it.
function address() { if (backPending()) return void setTimeout(address, 30); const hs = hashOf(V.id, V.p); if (location.hash !== hs) try { if (at < 1) history.replaceState({ n: at, k: deep }, '', hs); else { deep++; history.state?.sheet ? history.replaceState({ n: at, k: deep }, '', hs) : history.pushState({ n: at, k: deep }, '', hs); } } catch { location.hash = hs; } }
const hashOf = (id, p) => '#' + id + (p && typeof p !== 'object' ? '-' + String(p).replace(/[^\w]/g, '-') : '');
// The trail is every page looked at, in order, with how far down it was; each has a history entry that carries its number, so the button at the top, the browser's own
// and a swipe from the edge of a phone all walk the same way. A page opened again with another view of it (same address) is one stop.
let trail = [], at = -1; const spot = () => { const m = $('main'); if (m && trail[at] && V.id === trail[at].id) trail[at].y = m.scrollTop; };
function land(id, p, x, y = 0) { if (modalOpen()) closeModal(true); V.id = id; V.p = p; V.x = x; hideTip(); const g = section(id, p); if (g != null) lastIn[g] = [id, p, x]; if (y == null) return; render(true); const m = $('main'), to = () => { if (V.id === id && V.p === p) m?.scrollTo(0, y); }; to(); if (y) requestAnimationFrame(() => requestAnimationFrame(to)); } // charts are drawn a frame later and push the page down
const OPEN = new Set(['company', 'private', 'codex', 'news', 'inbox']), quietly = (id, p, x) => (OPEN.has(id) ? null : [p, x?.co].find((k) => isQuiet(G.S, k)) ?? null); // a private company nobody has a hand in has one page, wherever the player was going with it
G.go = (id, p = null, x = null, push = true) => { if (!SCREENS[id]) id = 'desk'; const k = quietly(id, p, x); if (k) { id = 'company'; p = G.S.debts[k]?.co || k; x = null; } spot(); const t = { id, p, x, y: 0 }; if (!push || (at >= 0 && hashOf(id, p) === hashOf(trail[at].id, trail[at].p))) trail[at = Math.max(at, 0)] = t; else { trail.length = ++at; trail.push(t); } land(id, p, x, null); if (push) address(); land(id, p, x); };
const revisit = (n) => { spot(); at = n; const t = trail[n]; if (t.id === 'deals' && G.S.cos[t.p]) t.x = { back: true }; land(t.id, t.p, t.x, t.y || 0); }; // a bid room opens its sheet on arrival, but not on the way back
// The browser moves first and says when it has; where it cannot, or has nothing of ours behind it, the trail moves alone. The trail decides which page it is: two quick changes of page may share one entry.
let want = null, deep = 0; const arrive = () => { const n = want; want = null; if (V.id === 'title' || !trail[n]) return; revisit(n); try { if (!history.state?.sheet) history.replaceState({ n, k: deep }, '', hashOf(V.id, V.p)); } catch { /* sandboxed frame */ } };
G.back = () => { if (at < 1) return G.go('desk'); if (want != null) return; want = at - 1; if (!(history.state?.k > 0)) return arrive(); try { history.back(); } catch { /* sandboxed frame */ } setTimeout(() => { if (want != null) arrive(); }, 220); };
const nameOfPage = G.nameOf = (t) => { if (/^ind-/.test(t.p || '')) return IND[t.p.slice(4)]?.name || 'Stocks'; if (t.id === 'codex' && t.p) return codexLookup(t.p)?.term || 'Codex'; if (t.id === 'munis') return ISSUER[t.p]?.name || ISSUER[G.S.muni?.bd[t.p]?.is]?.name || (/^k\d/.test(t.p || '') && ISSUER[[...(G.S.muni?.cases || []), ...(G.S.muni?.done || [])].find((c) => c.id === t.p)?.is]?.name) || 'Municipal bonds'; const S = G.S, k = typeof t.p === 'string' ? t.p : null, c = S.cos[k] || S.cos[S.debts[k]?.co] || S.cos[S.deals.find((d) => d.id === k)?.tgt]; return c ? (t.id === 'company' ? c.name : `${SCREENS[t.id].nav}, ${c.name}`) : S.ents[k]?.name && k !== 'P' ? S.ents[k].name : SCREENS[t.id].nav || 'the last page'; };
let lastIn = {}; const GROUP = {}; NAV.forEach(([, ids], i) => ids.forEach((x) => { GROUP[x] = i; })); GROUP.company = 1; const section = (id, p) => (id === 'company' && G.S?.cos[p]?.pv ? GROUP.private : GROUP[id]); // a private company is found under Raiding
// lastIn: the page last open in each section, with what it was showing
function resume(i) { const [id, p, x] = lastIn[i] || [], c = G.S.cos[p], home = NAV[i][1][0]; if (!id || c?.status === 'dead' || (id === 'company' && !c)) return G.go(home); G.go(id, id === 'deals' && c ? null : p, x); } // a bid room opens its sheet on arrival, so go back to the list instead
function fromHash() { if (location.hash === hashOf(V.id, V.p)) return; const m = /^#([a-z]+)(?:-([\w-]+))?$/.exec(location.hash); if (G.S && V.id !== 'loading' && m && SCREENS[m[1]]) G.go(m[1], m[2] || null, null, false); }
addEventListener('popstate', () => { if (sheetBack()) return; const n = history.state?.n, t = trail[n]; deep = history.state?.k || 0; if (want != null) return arrive(); if (t && live() && hashOf(t.id, t.p) === location.hash) { if (n !== at) revisit(n); } else fromHash(); }); addEventListener('hashchange', fromHash);

// ---------- actions ----------
G.as = () => (G.S.flags.as && (G.S.flags.as === 'P' || G.S.cos[G.S.flags.as]?.ctrl === 'P') ? G.S.flags.as : 'P');
G.act = (a, o = {}) => { const r = act(G.S, a); if (!o.quiet || !r.ok) toast(r.msg || (r.ok ? 'Done.' : 'That did not work.'), r.ok); play(r.ok ? (o.sound || 'till') : 'thud'); T.dirtySave = true; missions(); if (r.nav) G.go(r.nav.view, r.nav.co || r.nav.id || null); else { render(); queueMicrotask(() => { if (modalOpen()) drawModal(); }); } return r; }; // the sheet is redrawn after the caller has had the chance to close it: its preview may no longer be possible
// Missions are judged weekly by the engine, but a purchase can finish one on the spot, so look after every action and every week.
function missions(quiet) {
  const done = career.goalState(G.S).missions.filter((m) => m.done), due = done.filter((m) => !m.claimed), fresh = due.filter((m) => !T.known.has(m.id)); T.due = due.length; T.known = new Set(done.map((m) => m.id)); if (quiet || !fresh.length || G.S.over) return;
  toast((fresh.length > 1 ? fresh.length + ' missions complete: ' : 'Mission complete: ') + fresh.map((m) => m.title).join('; ') + '.', true, { go: () => G.go('career', 'missions'), more: `Collect ${money(fresh.reduce((a, m) => a + m.reward.cash, 0))}`, ms: 6000 }); play('fanfare');
}

// ---------- the clock ----------
const PACE = [0, 900, 260, 55]; // ms per trading day
const ended = () => { if (!G.S.over) return false; T.speed = 0; T.skip = null; if (V.id !== 'over') G.go('over'); toast(`This career has ended, so the clock is stopped.${G.S.over.canContinue ? ' The sandbox is still open.' : ''}`, false); return true; };
G.setSpeed = (n) => { if (n && ended()) return; T.speed = n; T.skip = null; T.acc = 0; render(); };
G.skip = (kind) => { if (ended()) return; const S = G.S, d = S.day; T.skip = kind === 'week' ? d - (d % 5) + 5 : kind === 'qtr' ? d - (d % DAYS_QTR) + DAYS_QTR : d + 260; T.speed = 0; render(); };
const letters = () => G.S.inbox.filter((m) => !m.read && !m.done).length;
function day() { const S = G.S, n0 = S.inbox.length, last = S.inbox[n0 - 1]?.id; step(S); const i = S.inbox.findIndex((m) => m.id === last), fresh = S.inbox.slice(i + 1); T.dirtySave = true; if (S.day % 5 === 0) missions(); if (S.flags.capAsk && !S.over && !fresh.some((m) => m.pause !== false) && filled(S)) { T.speed = 0; T.skip = null; return false; }
  if (S.over && !T.overSeen) { T.overSeen = true; T.speed = 0; T.skip = null; play('bell'); G.go('over'); return false; }
  if (fresh.length) { const p = fresh.find((m) => m.pause !== false); play('letter'); if (p) { T.speed = 0; T.skip = null; toastLetter(p); return false; } } return true; }
const toastLetter = (m) => toast(m.subj, true, { from: m.from, more: 'Clock stopped. Open letter', go: () => G.openLetter(m.id), ms: 6000 });
function frame(t) {
  requestAnimationFrame(frame); const S = G.S; if (!live()) { T.last = t; return; }
  const dt = Math.min(250, t - T.last); T.last = t; if (modalOpen() || (!T.speed && !T.skip)) { if (T.dirtySave && t - T.saved > (T.unsaved ? 90000 : 20000)) autosave(t); return; }
  const t0 = performance.now(); let moved = false;
  if (T.skip) { while (T.skip && S.day < T.skip && performance.now() - t0 < 26) { moved = true; if (!day()) break; } if (T.skip && S.day >= T.skip) { T.skip = null; play('bell'); } }
  else { T.acc += dt; const p = PACE[T.speed]; while (T.acc >= p && performance.now() - t0 < 26) { T.acc -= p; moved = true; if (!day()) break; } if (T.acc > p * 6) T.acc = 0; }
  if (moved && (t - T.draw > Math.max(T.speed === 1 ? 60 : 210, cost * 5) || (!T.speed && !T.skip))) { T.draw = t; render(); }
  const q = Math.floor(S.day / DAYS_QTR); if (T.asq !== q) { T.asq = q; autosave(t); } // a frame may cover several days, so compare quarters
}

// ---------- saves ----------
const meta = (S) => ({ name: S.opts.name, date: fmtDate(S), nw: netWorth(S, 'P'), day: S.day, scenario: S.opts.scenario, difficulty: S.opts.difficulty, cid: store.careerId(S), over: !!S.over });
const relist = async () => (G.saves = await store.list());
function autosave(t = performance.now()) { // resolves true when the game on screen is safe in this browser
  if (!G.S || !T.dirtySave) return T.job || Promise.resolve(true); T.saved = t; T.dirtySave = false; return (T.job = store.save('auto', G.S, meta(G.S)).then((ok) => { refused(!ok); if (!ok) T.dirtySave = true; relist(); return ok; })); }
G.saveTo = async (slot) => { const ok = await store.save(slot, G.S, meta(G.S)); refused(!ok); await relist(); toast(ok ? 'Saved in this browser.' : 'This browser refused the save. It is held until the page closes; save to a file to keep it.', ok); return ok; };
function refused(x) { if (!x && !T.persist) { T.persist = true; navigator.storage?.persist?.().catch(() => {}); } if (!!T.unsaved === x) return; T.unsaved = x; T.hush = false; drawNotice(); } // the first good save asks the browser not to evict it
addEventListener('visibilitychange', () => { if (document.hidden) autosave(); }); addEventListener('pagehide', () => autosave());

// ---------- starting ----------
G.start = (S, fresh) => { if (fresh) (S.flags ||= {}).cid ||= Date.now().toString(36) + Math.floor(Math.random() * 1e9).toString(36); G.S = S; T.speed = 0; T.skip = null; T.overSeen = !!S.over; T.dirtySave = true; T.subAt = null; T.asq = Math.floor(S.day / DAYS_QTR); lastIn = {}; trail = []; at = -1; want = null; if (!S.over) { openPrivate(S); ensure(S); } // the two markets without a tape, before anything is drawn. The towns second: some of their employers are private
  missions(true); shell(); G.go(S.over ? 'over' : 'desk'); setTimeout(autosave, 1500); if (S.over) return; play('bell'); if (fresh) setTimeout(() => SCREENS.desk.welcome?.(), 250); };
const interval = (title, ...kids) => { V.id = 'loading'; T.speed = 0; T.skip = null; app.className = ''; app.style.display = 'block'; app.replaceChildren(h('div', { style: { padding: '22vh 24px', maxWidth: '520px', margin: '0 auto', textAlign: 'center' }, role: 'status' }, h('h1', title), ...kids)); document.title = 'Covenant Lite'; }; // nothing else draws or starts while V.id is 'loading'
G.newGame = (o) => { // simulate the year before day one in slices, with an honest progress bar
  if (V.id === 'loading') return; const g = prologue(o), bar = h('i', { style: { width: '0%' } }), q = h('span.mut', '');
  interval('Printing the back numbers', h('p.mut', { style: { margin: '10px auto 18px' } }, 'A year of prices, results and grudges, so you have something to read.'), h('div.bar', { style: { background: 'var(--panel)' } }, bar), h('p.sm.mt', q));
  const go = () => { const t0 = performance.now(); let r; try { do r = g.next(); while (!r.done && performance.now() - t0 < 40); } catch (e) { console.error(e); G.front(); return toast('The presses jammed before the opening bell. Try another world seed.', false); } if (r.done) return G.start(r.value, true); bar.style.width = r.value * 100 + '%'; q.textContent = ['First quarter', 'Second quarter', 'Third quarter', 'Fourth quarter'][Math.min(3, Math.floor(r.value * 4))]; setTimeout(go, 0); }; setTimeout(go, 30); };
G.front = () => { V.id = 'title'; V.p = V.x = null; app.className = ''; app.replaceChildren(); render(true); };
G.quit = async () => { if (V.id === 'loading') return; interval('Filing the papers'); try { await autosave(); await relist(); } finally { G.front(); } }; // save, then read the list, then draw the page that shows it

// ---------- rendering ----------
G.rerender = () => { render(); if (modalOpen()) drawModal(); };
let raf = 0, cost = 0; // cost: smoothed ms per repaint; slow devices repaint less often, the simulation keeps its pace
function render(now) { if (now) { cancelAnimationFrame(raf); raf = 0; paint(); return; } raf ||= requestAnimationFrame(() => { raf = 0; paint(); }); }
function paint() { const t0 = performance.now(); paint1(); cost = cost * .7 + (performance.now() - t0) * .3; }
function paint1() {
  if (V.id === 'loading') return; const now = G.S?.pv?.was?.[V.p]; if (now) V.p = now; // a private company that was floated has a ticker now
  if (V.id === 'title') { const n = h('div.titlepage', SCREENS.title.render()); if (app.firstChild?.className === 'titlepage') morph(app.firstChild, n); else { app.style.display = 'block'; app.style.overflow = 'auto'; app.replaceChildren(n); } paintAll(app); return; }
  if (!$('main')) shell(); drawTop(); if (phoneShell()) { drawDock(); drawSub(); } else { drawRail(); $('sub').hidden = true; } drawTape(); document.body.classList.toggle('running', !!(T.speed || T.skip));
  const s = SCREENS[V.id], key = V.id + ':' + (V.p || ''), n = h('div.screen', { key }); try { n.append(s.render(V.p, V.x)); const more = related(V.id, V.p, V.x); if (more) n.append(more); linkify(n, selfKey(V.id, V.p)); placeAsk(n, V.id, V.p, V.x); const c = coach.card(); if (c) n.replaceChildren(c, ...n.childNodes); } catch (e) { console.error(e); n.append(h('div.panel', empty('This page failed to print', String(e?.message || e), btn('Back to the desk', () => G.go('desk'))))); }
  const m = $('main'); if (m.firstChild) morph(m.firstChild, n); else m.append(n); paintAll(m);
}
function shell() {
  app.style.display = ''; app.style.overflow = ''; app.replaceChildren(h('header', { id: 'top' }), h('div', { id: 'tape', 'aria-hidden': 'true' }), h('div', { id: 'notice', role: 'alert', hidden: true }), h('nav', { id: 'rail', 'aria-label': 'Sections' }), h('nav', { id: 'sub', 'aria-label': 'Pages in this section' }), h('main', { id: 'main', tabindex: -1 }), h('nav', { id: 'dock', 'aria-label': 'Sections and clock' })); drawNotice();
}
function drawNotice() { // stays until a save succeeds or the player dismisses it
  const el = $('notice'), on = !!T.unsaved && !T.hush; if (!el) return; el.hidden = !on; el.replaceChildren(...(on ? [h('span', 'This browser is not keeping saves. What is not in a file goes when the page closes.'), btn('Save to a file', () => { G.setSpeed(0); toFile((m) => { $('toasts').replaceChildren(); toast(m); }); }, { c: 'xs' }), h('button.shut', { type: 'button', 'aria-label': 'Dismiss', onclick: () => { T.hush = true; drawNotice(); } }, ic('close', 16))] : []));
}
// What is waiting on each page: letters, bids to answer, votes, motions, rewards. One source for the rail, the dock, the chips and the More sheet.
const waiting = (id) => (id === 'inbox' ? letters() : id === 'career' ? T.due : SCREENS[id].count?.(G.S)) || 0, waitingIn = (i) => NAV[i][1].reduce((n, id) => n + waiting(id), 0), badge = (n) => n > 0 && h('span.badge', n);
function drawTop() {
  const S = G.S, a = account(S, G.as()), P = account(S, 'P'), nwd = S.ents.P.nwd || [], prev = nwd[nwd.length - 2] || P.nw, own = groupOf(S, 'P'), n = letters(), as = G.as(), run = T.speed || T.skip;
  const el = h('header', { id: 'top' },
    at > 0 && h('button.ib.back', { type: 'button', key: 'back', title: `Back to ${nameOfPage(trail[at - 1])}`, 'aria-label': `Back to ${nameOfPage(trail[at - 1])}`, onclick: G.back }, ic('back', 22)),
    h('button.mast', { type: 'button', onclick: () => G.go('desk') }, 'Covenant Lite'),
    h('button.date', { type: 'button', 'aria-label': `${fmtDate(S)}, today’s paper`, onclick: () => G.go('news') }, h('b', fmtDate(S)), h('span', fmtQtr(S))),
    h('div.clock.hide-s', { role: 'group', 'aria-label': 'Clock' }, [['pause', 0, 'Pause (space)'], ['play', 1, 'One day at a time'], ['fast', 2, 'Four days a second'], ['faster', 3, 'A quarter in four seconds']].map(([i, s, t]) => h('button', { type: 'button', title: t, 'aria-label': t, 'aria-pressed': String(!T.skip && T.speed === s), onclick: () => G.setSpeed(s) }, ic(i, 16))),
      h('button.hide-s', { type: 'button', title: 'Run to Friday', onclick: () => G.skip('week') }, 'Week'), h('button', { type: 'button', title: 'Run to quarter end, stopping for letters', onclick: () => G.skip('qtr') }, 'Quarter')),
    h('div.sp'),
    h('button.fig', { type: 'button', title: 'Your book, projected', onclick: () => G.go('lab', 'P') }, h('small', 'Net worth'), h('b', money(P.nw)), ' ', h('span.sm', { class: P.nw >= prev ? 'up' : 'down' }, spct(prev ? P.nw / prev - 1 : 0, 2))),
    h('div.fig.hide-s.cash', h('small', as === 'P' ? (a.cash < 0 ? 'Margin loan' : 'Cash') : S.cos[as].id + ' cash'), h('b', money(a.cash))),
    own.length > 0 && h('div.hide-s', select([['P', `Acting as yourself`], ...own.map((c) => [c, `Acting as ${S.cos[c].name}`])], as, (v) => { S.flags.as = v; render(); }, { id: 'act-as', label: 'Acting as' })),
    h('button.ib', { type: 'button', title: 'Find anything (/)', 'aria-label': 'Search', onclick: palette }, ic('search', 20)),
    h('button.ib', { type: 'button', title: 'Letters', 'aria-label': `Inbox, ${n} unread`, onclick: () => G.go('inbox') }, ic('envelope', 20), badge(n)),
    h('button.ib.hide-s', { type: 'button', title: 'Save, load, options', 'aria-label': 'Menu', onclick: menu }, ic('gear', 20)));
  morph($('top'), el); document.title = run ? `${fmtDate(S)} · Covenant Lite` : 'Covenant Lite';
}
function drawRail() {
  const b = (id) => { const s = SCREENS[id], n = waiting(id); return h('button', { type: 'button', title: s.nav, 'aria-label': s.nav, 'aria-current': V.id === id ? 'page' : null, onclick: () => G.go(id) }, ic(s.icon, 20), h('span', s.nav), n > 0 && h('i.n', { style: { fontStyle: 'normal' } }, n)); };
  morph($('rail'), h('nav', { id: 'rail', 'aria-label': 'Sections' }, NAV.map(([g, ids]) => [g && h('div.grp', g), ids.map(b)])));
}
// ---------- the phone shell: section tabs with the clock under your thumb ----------
const mqDock = matchMedia('(max-width:820px),(max-height:480px) and (pointer:coarse)'), phoneShell = () => mqDock.matches; mqDock.addEventListener?.('change', () => render());
function drawDock() {
  const g = section(V.id, V.p), run = !!(T.speed || T.skip), tab = (label, icon, on, fn, n) => h('button.tab', { type: 'button', 'aria-label': n > 0 ? `${label}, ${n} waiting` : label, 'aria-current': on ? 'page' : null, onclick: fn }, ic(icon, 22), h('span', label), badge(n)), to = (i) => () => (g === i ? G.go(NAV[i][1][0]) : resume(i));
  morph($('dock'), h('nav', { id: 'dock', 'aria-label': 'Sections and clock' },
    run && h('div.strip', { key: 'strip' }, seg([[1, 'Slow'], [2, 'Brisk'], [3, 'Fast']], T.skip ? 0 : T.speed, (v) => { T.last1 = v; G.setSpeed(v); }, { label: 'Speed' }), h('button.btn.xs', { type: 'button', onclick: () => G.skip('week') }, 'To Friday'), h('button.btn.xs', { type: 'button', onclick: () => G.skip('qtr') }, 'To quarter end')),
    h('div.tabs5', tab('Desk', 'desk', g === 0, to(0), waitingIn(0)), tab('Markets', 'chart', g === 1, to(1), waitingIn(1)), h('button.go', { type: 'button', 'aria-label': run ? 'Stop the clock' : 'Run the clock', 'aria-pressed': String(run), onclick: () => G.setSpeed(run ? 0 : T.last1 || 2) }, ic(run ? 'pause' : 'play', 26)), tab('Raiding', 'castle', g === 2, to(2), waitingIn(2)), tab('More', 'menu', g > 2, more, waitingIn(3) + waitingIn(4)))));
}
function drawSub() { const g = section(V.id, V.p), on = V.id === 'company' && G.S.cos[V.p]?.pv ? 'private' : FOLD[V.id] || V.id, ids = g != null && g !== 3 && g !== 4 ? NAV[g][1] : g != null ? [...NAV[3][1], ...NAV[4][1]] : []; const el = $('sub'); morph(el, h('nav', { id: 'sub', 'aria-label': 'Pages in this section', hidden: !ids.length }, ids.filter((i) => !FOLD[i]).map((i) => h('button', { type: 'button', 'aria-current': on === i ? 'page' : null, onclick: () => G.go(i) }, SCREENS[i].nav, badge(waiting(i) + ids.reduce((n, k) => n + (FOLD[k] === i ? waiting(k) : 0), 0))))));
  if (T.subAt !== V.id) { T.subAt = V.id; const on = el.querySelector('[aria-current]'); on && el.scrollTo({ left: on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2 }); } }
function more() { const S = G.S, own = groupOf(S, 'P'), it = (i) => h('button.tile', { type: 'button', onclick: () => { closeModal(true); G.go(i); } }, ic(SCREENS[i].icon, 24), h('span', SCREENS[i].nav), badge(waiting(i))); modal({ title: 'More', body: () => h('div.col', h('button.btn.lg', { type: 'button', onclick: () => { closeModal(); palette(); } }, ic('search', 18), 'Find a company, rival or term'), own.length > 0 && h('label.f', 'Acting as', select([['P', 'Yourself'], ...own.map((c) => [c, S.cos[c].name])], G.as(), (v) => { S.flags.as = v; G.rerender(); }, { id: 'act-as2' })), NAV.map(([g, ids]) => h('div', h('div.sm.mut.mb', g || 'Home'), h('div.tiles', ids.map(it)))), h('button.btn', { type: 'button', onclick: () => { closeModal(); menu(); } }, ic('gear', 18), 'Save, load, sound')) }); }
let tapeSet = null, tapeDay = -99, tapeX = 0, tapeT = 0, tapeW = 0; const still = matchMedia('(prefers-reduced-motion:reduce)');
function rollTape(t) { // 45 px a second, thirty times a second. Its own width is measured now and then, since prices change length
  requestAnimationFrame(rollTape); const dt = t - tapeT; if (dt < 32) return; tapeT = t; const r = live() && !modalOpen() && !still.matches && !document.hidden && $('tape')?.firstChild; if (!r?.style || dt > 1000) return;
  if (!tapeW || Math.floor(t / 4000) !== Math.floor((t - dt) / 4000)) tapeW = r.offsetWidth / 2; if (tapeW > 0) { tapeX = (tapeX + dt * .045) % tapeW; r.style.transform = `translateX(${-tapeX.toFixed(1)}px)`; }
}
// iOS keeps what scrolls sideways in layers of its own and has been seen to lose them, on coming back to the app or after the keyboard. Taking the scrolling away for a frame makes it build them again.
const phoneOS = navigator.standalone || /iP(hone|ad|od)/.test(navigator.userAgent); let mending = 0;
function mend() { if (!phoneOS || mending || !live()) return; mending = 1; const e = document.documentElement; try { if (visualViewport?.offsetTop || scrollY) scrollTo(0, 0); } catch { /* no viewport to put right */ } const L = [...document.querySelectorAll('#main *')].filter((x) => x.scrollWidth > x.clientWidth + 1 && x.scrollLeft).map((x) => [x, x.scrollLeft]); e.classList.add('mend'); requestAnimationFrame(() => requestAnimationFrame(() => { e.classList.remove('mend'); for (const [x, l] of L) x.scrollLeft = l; mending = 0; })); }
addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(mend, 60); }); addEventListener('pageshow', () => setTimeout(mend, 60)); addEventListener('focus', () => setTimeout(mend, 60)); G.mend = mend;
function drawTape() {
  const S = G.S; if (!tapeSet || S.day - tapeDay > 21 || tapeSet.S !== S) { const own = Object.keys(S.ents.P.port.eq), all = S.order.filter((i) => S.cos[i].status === 'public'), big = [...all].sort((a, b) => S.cos[b].px * S.cos[b].shares - S.cos[a].px * S.cos[a].shares).slice(0, 24), mv = [...all].sort((a, b) => Math.abs(S.cos[b].px / S.cos[b].p0 - 1) - Math.abs(S.cos[a].px / S.cos[a].p0 - 1)).slice(0, 14); tapeSet = { S, ids: [...new Set([...own, ...S.watch, ...mv, ...big])].slice(0, 46) }; tapeDay = S.day; }
  const it = (nm, p, c, go) => h('a', { onclick: go, tabindex: -1 }, h('b', nm), p + ' ', h('span', { class: c >= 0 ? 'up' : 'down' }, spct(c, 2)));
  const one = () => [it('INDEX', S.idx.toFixed(1), S.idxR || 0, () => G.go('stocks')), it('10Y', pct(yld(S, 10), 2), 0, () => G.go('credit')), ...tapeSet.ids.filter((i) => S.cos[i] && S.cos[i].status !== 'dead' && !S.cos[i].pv).map((i) => it(i, px(S.cos[i].px), S.cos[i].px / S.cos[i].p0 - 1, () => G.go('company', i))), ...['CL', 'GC', 'HG', 'ZC'].map((c) => it(CMD[c].name.toUpperCase(), px(S.cmd[c].px), S.cmd[c].p0 ? S.cmd[c].px / S.cmd[c].p0 - 1 : 0, () => G.go('commodities', c)))];
  morph($('tape'), h('div', { id: 'tape', 'aria-hidden': 'true' }, h('div.run', { style: { transform: `translateX(${-tapeX}px)` } }, one(), one())));
}

// ---------- search ----------
function palette() {
  const st = { q: '' }, S = G.S; const hits = () => { const q = st.q.trim().toLowerCase(); if (!q) return NAV.flatMap(([, ids]) => ids).slice(0, 14).map((i) => ({ k: SCREENS[i].nav, d: 'Section', go: () => G.go(i) })); const o = [];
    for (const i of S.order) { const c = S.cos[i]; if (c.status === 'dead') continue; const a = i.toLowerCase(), b = c.name.toLowerCase(), s = a === q ? 0 : a.startsWith(q) ? 1 : b.startsWith(q) ? 2 : b.includes(q) ? 3 : 9; if (s < 9) o.push({ s, k: `${c.name}`, d: `${i} · ${px(c.px)} · ${money(c.px * c.shares)}`, art: sealHtml(c.id, 26), go: () => G.go('company', i) }); }
    for (const i of S.pv?.order || []) { const c = S.cos[i], b = c.name.toLowerCase(), s = b.startsWith(q) ? 2 : b.includes(q) ? 3 : 9; if (s < 9) o.push({ s, k: c.name, d: `Private · ${IND[c.ind].name}`, art: sealHtml(i, 26), go: () => G.go('company', i) }); }
    for (const e of Object.values(S.ents)) if (e.kind === 'raider' && e.name.toLowerCase().includes(q)) o.push({ s: 2, k: e.name, d: 'Rival', go: () => G.go('rivals', e.id) }); for (const s of Object.values(SCREENS)) if (s.nav?.toLowerCase().includes(q)) o.push({ s: 1, k: s.nav, d: 'Section', go: () => G.go(s.id) }); for (const I of ISSUERS) if (S.muni && (I.name.toLowerCase().includes(q) || I.id.toLowerCase() === q || LAW[I.st].name.toLowerCase().startsWith(q))) o.push({ s: 3, k: I.name, d: 'Municipal bonds', go: () => G.go('munis', I.id) }); if (S.muni && q.length > 2 && ('municipal bonds'.includes(q) || 'exempt bonds'.startsWith(q))) o.push({ s: 1, k: 'Municipal bonds', d: 'Section', go: () => G.go('munis') }); for (const { l, s } of findLessons(q)) o.push({ s: [1.5, 2.4, 3.5][s] ?? 3.6, k: l.title, d: 'Lesson: ' + l.line, go: () => openLesson(l.id) }); for (const c of CODEX) { const t = c.term.toLowerCase(); if (t.includes(q) || c.aka?.some((x) => x.toLowerCase() === q)) o.push({ s: t.startsWith(q) ? 2.5 : 4, k: c.term, d: 'Codex: ' + c.s, go: () => G.go('codex', c.id) }); } return o.sort((a, b) => a.s - b.s).slice(0, 14); };
  const pick = (x) => { closeModal(true); x.go(); };
  modal({ title: 'Find a company, town, rival, section or term', size: 'tall', keyboard: true, body: () => h('div', h('input', { type: 'search', id: 'pal', placeholder: 'Name, ticker, or “cramdown”', autofocus: true, value: st.q, autocomplete: 'off', oninput: (e) => { st.q = e.target.value; drawModal(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); const x = hits()[0]; if (x) pick(x); } } }), h('table.mt', h('tbody', hits().map((x) => h('tr.l', { onclick: () => pick(x) }, h('td', h('div.nm', x.art && h('span', { html: x.art }), h('b', x.k))), h('td.mut', x.d)))))) });
}
G.palette = palette; G.menu = menu; G.learn = openLesson;

// ---------- menu ----------
// Loading swaps the game on screen for another. The one on screen is saved first; if that gives something up, ask, and say what.
G.offer = (S) => {
  const n = meta(S), m = live() ? meta(G.S) : null, L = G.saves || [], a = m || store.auto(L), leaves = a && !store.continues(a, n), out = leaves && store.displaced(L, n), go = async () => { await autosave(); if (modalOpen()) closeModal(true); G.start(S); toast('Loaded.'); }; if (!leaves || (!m && !out)) return go();
  confirmBox(!m ? `Load ${n.name}?` : m.cid === n.cid ? `Go back to ${n.date}?` : `Leave ${m.name} for ${n.name}?`, [m ? `You are at ${m.date}, worth ${money(m.nw)}. The save is from ${n.date}, worth ${money(n.nw)}.` : `It takes over the autosave from ${store.label(a)}.`, T.unsaved ? 'This browser is not keeping saves, so the position you leave lasts only until the page closes.' : `${m ? 'The position you leave' : 'That game'} is kept under Earlier games.`, out && `The shelf is full, so ${store.label(out)} comes off it for good.`].filter(Boolean).join(' '), 'Load it', go);
};
const kb = (t) => (t.length > 1e6 ? (t.length / 1048576).toFixed(1) + ' MB' : Math.round(t.length / 1024) + ' KB');
let parcel = null; // a packed save waiting for a second tap, when packing outlasted the browser's patience for the first
const stage = () => [G.S.day, G.S.nid, G.S.ents.P.cash].join('|');
async function toFile(say) {
  let f = parcel; parcel = null; if (!f || f.S !== G.S || f.at !== stage()) { say('Packing the game.'); let t; try { t = await store.pack(G.S); } catch { return say('This device ran out of room while packing the game.'); } const m = meta(G.S); f = { S: G.S, at: stage(), size: kb(t), file: new File([t], `Covenant Lite, ${m.name}, ${m.date}.txt`.replace(/[^\w ,.-]/g, ''), { type: 'text/plain' }) }; }
  if (!f.tried && touch() && navigator.canShare?.({ files: [f.file] })) { try { await navigator.share({ files: [f.file] }); return say(`Handed over, ${f.size}.`); } catch (e) { if (e.name === 'AbortError') return say('Nothing was saved: the share sheet was closed.'); f.tried = e.name !== 'NotAllowedError' || f.asked; f.asked = true; parcel = f; return say(f.tried ? 'Sharing is not allowed here. Tap once more to download it.' : `Packed, ${f.size}. Tap once more to choose where it goes.`); } }
  const u = URL.createObjectURL(f.file), a = h('a', { href: u, download: f.file.name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); say(`Sent to your downloads as ${f.file.name}, ${f.size}. If nothing arrives, copy it as text instead.`);
}
async function toClipboard(say) { say('Packing the game.'); let n = 0; const t = store.pack(G.S).then((x) => { n = x; return x; }); try { if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) await navigator.clipboard.write([new ClipboardItem({ 'text/plain': t.then((x) => new Blob([x], { type: 'text/plain' })) })]); else await navigator.clipboard.writeText(await t); say(`Copied ${kb(n)}.`); } catch { say(`The clipboard refused ${kb(await t)}. Save to a file instead.`); } } // the write starts inside the tap; the text follows
const { SLOTS, PREV } = store, HELD = { auto: 'Autosave', ...Object.fromEntries([...SLOTS.map((s, i) => [s, 'Slot ' + (i + 1)]), ...PREV.map((s) => [s, 'Earlier games'])]) };
function menu() { // in a game: everything. On the front page: only what can be loaded.
  const st = { saves: G.saves || null, code: '', msg: '' }, on = live(), say = (m) => { st.msg = m; if (modalOpen()) drawModal(); }, list = () => relist().then((l) => { st.saves = l; if (modalOpen()) drawModal(); }); list();
  const take = async (text) => { try { G.offer(await store.unpack(await text)); } catch (e) { say(e.message); } }, load = async (m) => { const S = await store.load(m.slot); S ? G.offer(S) : (toast('That save has gone missing.', false), list()); };
  const keep = (slot, m) => { const go = () => G.saveTo(slot).then(list), now = meta(G.S), twin = m && st.saves.find((x) => x.slot !== slot && !x.mem && store.continues(m, x)); !m || store.continues(m, now) ? go() : confirmBox('Replace this save?', `The slot holds ${store.label(m)}. Saving here replaces it with ${store.label(now)}. ${twin ? `The same game is also held under ${HELD[twin.slot]}, at ${twin.date}.` : 'There is no other copy in this browser.'}`, 'Replace it', go, 'sell'); };
  const row = (n, slot, m, text = m ? store.label(m) : 'Empty') => h('div.slot', { key: slot }, h('div', h('b', n), h('div.sm.mut', text)), h('div.row.gap6', on && SLOTS.includes(slot) && btn('Save here', () => keep(slot, m), { c: 'xs' }), m && btn('Load', () => load(m), { c: 'xs', aria: `Load ${m.name}, ${m.date}` })));
  modal({ title: on ? 'Game' : 'Saved games', body: () => { const L = st.saves || [], at = (s) => L.find((m) => m.slot === s), prev = L.filter((m) => PREV.includes(m.slot)), mem = L.filter((m) => m.mem); return h('div.col',
    h('h3', on ? 'Save and load' : 'In this browser'), T.unsaved || (store.status.blocked && !on) ? h('div.note.warn', 'This browser is not keeping saves. A private window or a full disk will do that. Use a file.') : null,
    h('div.slots', (at('auto') || (on && !mem.some((m) => m.slot === 'mem:auto'))) && row('Autosave', 'auto', at('auto')), SLOTS.filter((s) => on || at(s)).map((s) => row(HELD[s], s, at(s))), mem.map((m) => row(HELD[m.slot.slice(4)] + ', until the page closes', m.slot, m))), !on && !L.length && h('p.mut', 'Nothing yet. A save from another phone or computer can be loaded below.'),
    prev.length > 0 && h('div', h('h3', 'Earlier games'), h('p.mut.sm', { style: { margin: '4px 0 0' } }, 'When a different game takes over the autosave, the old one is put here. The shelf holds three; the least played goes first.')), prev.length > 0 && h('div.slots', prev.map((m) => row(m.name, m.slot, m, `${m.date}, ${money(m.nw)}`))),
    h('h3', 'Move a game between machines'), h('div.row', on && btn('Save to a file', () => toFile(say), { ic: 'save' }), btn('Load from a file', () => $('savefile').click(), { ic: 'folder' }), on && btn('Copy as text', () => toClipboard(say), { ic: 'copy' })),
    h('input', { type: 'file', id: 'savefile', hidden: true, accept: '.txt,.text,text/plain', 'aria-label': 'Save file', onchange: (e) => { const f = e.target.files[0]; if (!f) return; f.size > 8e7 ? say('That file is too large to be a save.') : (say('Reading the file.'), take(f.text())); } }), st.msg && h('p.sm', { role: 'status' }, st.msg),
    h('details', { key: 'paste' }, h('summary', 'Paste a save copied as text'), st.code.length > 2000 ? h('div.note.mt', { key: 'big' }, `${kb(st.code)} pasted. `, h('a', { onclick: () => { st.code = ''; drawModal(); } }, 'Clear it')) : h('textarea.mt', { key: 'box', rows: 3, id: 'savecode', value: st.code, 'aria-label': 'Save as text', placeholder: 'It starts with CL1:', onpaste: (e) => { const t = e.clipboardData?.getData('text') || ''; if (t.length > 2000) { e.preventDefault(); st.code = t; st.msg = ''; drawModal(); } }, oninput: (e) => { st.code = e.target.value; if (st.code.length > 2000) drawModal(); } }), h('div.row.mt', btn('Load pasted save', () => take(st.code)))),
    on && h('hr'), on && h('div.row', btn(snd.on ? 'Sound is on' : 'Sound is off', () => { snd.on = !snd.on; try { localStorage.setItem('cl-snd', snd.on ? '1' : '0'); } catch { /* no storage */ } drawModal(); }, { ic: snd.on ? 'sound' : 'mute' }), G.S.over ? btn('Read the obituary', () => { closeModal(true); G.go('over'); }) : btn('Retire and file the obituary', () => { closeModal(true); G.go('career', 'record'); }), h('div.sp'), btn('Leave to the front page', () => { closeModal(true); G.quit(); }))); } });
}

// ---------- keys, hover terms ----------
addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalOpen()) { closeModal(); return; } if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) || e.metaKey && e.key !== 'k' || e.altKey || !live()) return; if (e.key === 'Enter' && document.activeElement?.dataset?.term) { hideTip(); G.showTerm(document.activeElement.dataset.term); return; } if (e.key === '/' || ((e.metaKey || e.ctrlKey) && e.key === 'k')) { e.preventDefault(); if (!modalOpen()) palette(); return; } if (modalOpen() || e.ctrlKey) return; if (e.key === 'Backspace') { e.preventDefault(); G.back(); return; } if (e.key === ' ' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); G.setSpeed(T.speed || T.skip ? 0 : 1); } else if ('123'.includes(e.key)) G.setSpeed(+e.key); else if (e.key === '0') G.setSpeed(0); });
const tipFor = (t, x, y) => { if (t.dataset.term) { const c = codexLookup(t.dataset.term); if (c) showTip(h('div', h('b', c.term), h('div', c.s), h('div.dim', 'Click for the full entry')), x, y); } else if (t.dataset.tip) showTip(h('div', t.dataset.tip), x, y); };
document.addEventListener('pointerover', (e) => { const t = e.target.closest?.('[data-term],[data-tip]'); if (t && e.pointerType !== 'touch') tipFor(t, e.clientX, e.clientY); }); document.addEventListener('pointerout', (e) => { if (e.target.closest?.('[data-term],[data-tip]')) hideTip(); });
document.addEventListener('focusin', (e) => { const t = e.target.closest?.('[data-term]'); if (t && t.matches(':focus-visible')) { const r = t.getBoundingClientRect(); tipFor(t, r.left, r.bottom); } }); document.addEventListener('focusout', hideTip);
document.addEventListener('click', (e) => { const t = e.target.closest?.('[data-term]'); if (t && G.S) { e.preventDefault(); e.stopPropagation(); hideTip(); G.showTerm(t.dataset.term); } }, true);
G.showTerm = (id) => { const c = codexLookup(id); if (!c) return; modal({ title: c.term, size: 'slim', body: () => h('div', h('p.serif', { style: { fontSize: '16px' } }, c.l), c.see?.length > 0 && h('div.row.gap6.mt', c.see.map((s) => { const k = codexLookup(s); return k && btn(k.term, () => { closeModal(); G.showTerm(s); }, { c: 'xs' }); })), lessonsOn(c.id).length > 0 && h('div.row.gap6.mt', h('span.sm.mut', 'Lesson'), lessonsOn(c.id).slice(0, 2).map((l) => lessonBtn(l, () => { closeModal(); openLesson(l.id); })))), foot: (close) => [btn('Close', close), btn('Open in the codex', () => G.go('codex', c.id), { c: 'pri' })] }); };

// ---------- boot ----------
setPolish((d, m) => { linkify(d); coach.inSheet(d, m); }); setAsker(askSheet);
try { snd.on = localStorage.getItem('cl-snd') !== '0'; } catch { /* no storage */ }
globalThis.CL = G; // console access for the curious
if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {}); // offline play when self-hosted. The worker finds out for itself what the page is made of
try { history.scrollRestoration = 'manual'; } catch { /* sandboxed frame */ } // the trail knows how far down each page was; the browser would only guess
relist().then(() => { render(true); requestAnimationFrame(frame); requestAnimationFrame(rollTape); });
