// "Do it for real": one step at a time, in a card at the head of the page, and at the head of the ticket while the step is about the ticket. It watches where the player is
// and what he holds, and moves on by itself. It presses nothing, spends nothing, and can be left at any step. The steps are part of each lesson (js/learn).
import { h, G, peek, btn, ic, ticketOpen, closeModal, modalOpen, toast } from './kit.js';
import { learned, jot, careerId } from './store.js';
import { LESSON, after } from '../learn/index.js';
import { css } from '../learn/parts.js';
import { idOf } from './explain.js';
import { CMD } from '../data/industries.js';

// {id, at, cid, held: waiting for the step's sign to go away before it counts again (after Back), wait: the same for a ticket opened ahead of its step, base: what was held at the
// start, spot: [page, param] where the last step was met, co: the company it was met at, left: the step whose ticket he has had open, end: the page he was on when it was over}. Kept with the device's progress, so it outlives
// the page; it shows only in the career it was started in.
let C, mine = null; const read = () => { if (C === undefined) C = learned().coach; if (C && (!LESSON[C.id]?.coach || !(C.at >= 0))) C = null; return C; };
const keep = (c) => { C = c; jot((x) => { x.coach = c; }); };
export const running = () => { const c = read(), S = G.S; if (!c || !S || S.over) return null; if (mine?.S !== S) mine = { S, id: careerId(S) }; return c.cid === mine.id ? c : null; };

const HOLD = ['eq', 'debt', 'gov', 'muni'], kept = (S) => { const P = S.ents.P.port, o = {}; for (const k of HOLD) { o[k] = {}; for (const i in P[k] || {}) o[k][i] = P[k][i].q; } for (const k of ['opt', 'fut', 'swp']) o[k] = Object.fromEntries((P[k] || []).map((z) => [z.id, z.q ?? z.n])); o.ord = S.orders.filter((z) => z.eid === 'P').map((z) => z.id); return o; };
function grew(S, kind, b) { // something bought, or sold short, since the coach began. An order left working counts: he has decided
  const P = S.ents.P.port, port = kind === 'short' ? P.eq : P[kind]; if (kind === 'eq' || kind === 'short') { if (S.orders.some((z) => z.eid === 'P' && z.side === (kind === 'eq' ? 1 : -1) && !b.ord?.includes(z.id))) return true; const s = kind === 'eq' ? 1 : -1; return Object.keys(port).some((i) => port[i].q * s > Math.max(0, (b.eq?.[i] || 0) * s) + 1e-9); }
  if (HOLD.includes(kind)) return Object.keys(port || {}).some((i) => port[i].q > (b[kind]?.[i] || 0) + 1e-9); return (port || []).some((z) => !(z.id in (b[kind] || {})) || Math.abs(z.q ?? z.n) > Math.abs(b[kind][z.id]) + 1e-9);
}
const oneOf = (a, v) => (Array.isArray(a) ? a.includes(v) : a === v);
export function met(d, S = G.S, V = G.view, b = C?.base || {}) { // is the sign there? {page, param, tab: [local key, tab], sheet, holds, when(S, {page, param, at})}, all of those given
  if (!d) return false; const T = ticketOpen(), at = T && (d.sheet || d.when) && (!d.sheet || oneOf(d.sheet, idOf(T))) ? T.at?.() || {} : null; if (d.page && !oneOf(d.page, V.id)) return false; if (d.param && !(typeof d.param === 'function' ? d.param(V.p, S) : d.param === true ? V.p != null : d.param === V.p)) return false; if (d.tab && peek(d.tab[0]).tab !== d.tab[1]) return false; if (d.sheet && !(T && oneOf(d.sheet, idOf(T)))) return false; if (d.holds && !grew(S, d.holds, b)) return false; if (d.when && !d.when(S, { page: V.id, param: V.p, at })) return false; return true;
}
const steps = () => LESSON[C.id].coach, sure = (d) => { try { return met(d); } catch (e) { console.error(e); return false; } }, lost = (s, S, p) => { try { return !!s?.over?.(S, p); } catch (e) { console.error(e); return false; } }; // lost: what the step before had found has ended since, so back to that step
function watch() { // move on past every step whose sign is there
  const c = running(); if (!c) return null; const S = G.S, L = steps(), V = G.view, T = ticketOpen(), n = { ...c, held: !!c.held, wait: !!c.wait }, here = () => { n.spot = [V.id, typeof V.p === 'string' ? V.p : null]; if (V.id === 'company' && n.spot[1]) n.co = V.p; };
  while (n.at > 0 && lost(L[n.at], S, n.spot?.[1])) n.at--; while (n.at < L.length) { const s = L[n.at]; if (!sure(s.done)) { n.held = false; break; } if (n.held) break; if (s.done.page) here(); n.at++; }
  const far = L.findLastIndex((s, i) => i > n.at && s.ahead && sure(s.done)), tail = L.findLastIndex((s) => !s.in || s.out), last = L.at(-1).done; // a ticket opened from somewhere else than its step expects, and a trade made without waiting for the last step
  if (far < 0) n.wait = false; else if (!n.wait && !n.held) n.at = far + 1; if (!n.held && n.at > tail && n.at < L.length && last?.holds && sure(last)) n.at = L.length;
  const s = L[n.at]; if (s?.where?.page && sure(s.where)) here(); if (s?.in && T && oneOf(s.in, idOf(T))) n.left = n.at; if (T) shut = s?.done?.holds && s.in && oneOf(s.in, idOf(T)) ? c.id : null; else { if (shut === c.id && s?.done?.holds) tell(); shut = null; }
  if (JSON.stringify([n.at, n.held, n.wait, n.spot, n.co, n.left]) !== JSON.stringify([c.at, !!c.held, !!c.wait, c.spot, c.co, c.left])) keep(n); if (n.at > c.at && n.at >= L.length) { jot((x) => { x.did[c.id] = 1; }); tell(); } return C;
}
let shut = null, telling; // shut: the lesson whose last ticket is open, so that its closing is noticed
function tell() { clearTimeout(telling); telling = setTimeout(() => { const c = running(), m = document.getElementById('main'); if (!c || !(m?.scrollTop > 160)) return; const all = c.at >= steps().length; if (!all && ticketOpen()) return; toast(all ? 'That was the whole of it.' : 'You looked, and left it. That counts.', true, { from: 'The coach', more: 'Tap to go up to the card', go: () => m.scrollTo?.(0, 0) }); }, 0); } // the card stands at the head of a page he may be far down on. Said once, however many things ended at the same time
// ---------- the page a step is about ----------
const TAB = { 'co debt': 'Debt', 'co overview': 'Overview', 'cmd curve': 'Futures', 'cr-tr overview': 'The trade', 'credit gov': 'Treasuries', 'lmt primer': 'Eight ways' };
const named = ([id, p], tab) => `${CMD[p] && id === 'commodities' ? CMD[p].name : G.nameOf({ id, p })}${tab && TAB[tab.join(' ')] ? `, tab ${TAB[tab.join(' ')]}` : ''}`;
function visit([id, p = null, x = null], tab) { G.go(id, p, x && { ...x }); if (tab) { const st = peek(tab[0]); if (Object.keys(st).length) { st.tab = tab[1]; G.rerender(); } } }

// ---------- what the card's buttons do ----------
export function start(id) { const S = G.S; if (!S || S.over || !LESSON[id]?.coach) return false; keep({ id, at: 0, held: false, cid: careerId(S), base: kept(S) }); if (modalOpen()) closeModal(true); G.rerender(); document.getElementById('main')?.scrollTo?.(0, 0); return true; }
export const stop = () => { keep(null); G.rerender(); };
const move = (n, held = false) => { const c = read(); if (!c) return; const at = Math.max(0, Math.min(steps().length, c.at + n)); keep({ ...c, at, held, wait: held }); if (at >= steps().length) jot((x) => { x.did[c.id] = 1; }); G.rerender(); };
export const next = () => move(1), back = () => move(-1, true), enough = () => move(99); // enough: looked, and did not buy

export function card(where = 'page') { // where: 'page' | the id of the ticket it stands in
  const c = watch(); if (!c || !running()) return null; const l = LESSON[c.id], L = steps(), s = L[c.at], top = (t) => h('div.t', ic('book', 17), h('span.l', t), h('button', { type: 'button', 'aria-label': 'Stop the coach', onclick: stop }, ic('close', 16)));
  if (!s) { // over: the closing card, which goes by itself once he has moved on to another page
    if (where !== 'page') return null; if (!modalOpen()) { const here = JSON.stringify([G.view.id, G.view.p ?? null]); if (!c.end) keep({ ...c, end: here }); else if (c.end !== here) { keep(null); return null; } } const z = after(c.id); return h('section.ln-coach', { key: 'coach', 'aria-label': 'Coach' }, css(), top(l.title), h('p', { role: 'status' }, 'That was the whole of it.'), h('p.w', l.keep), h('div.r', z && btn('Next lesson', () => { stop(); G.learn(z.id); }, { c: 'pri' }), btn('All lessons', () => { stop(); G.go('learn'); }))); }
  const box = (say, help, ...b) => h('section.ln-coach', { key: 'coach', 'aria-label': 'Coach' }, css(), top(`Step ${c.at + 1} of ${L.length}. ${l.title}`), h('p', { role: 'status' }, say), h('p.w', help), h('div.r', b)), skip = !s.done?.holds && btn('Skip', next), again = c.at > 0 && btn('Back a step', back, { c: 'ghost' });
  if (where === 'look') return s.done?.page === 'company' || s.where?.page === 'company' ? box('Press Open, at the foot of this sheet.', 'This is a quick look. The next step is on the company’s own page.', skip) : null; // the sheet that a tap on a name opens on Stocks
  const page = where === 'page'; if (!page && !oneOf(s.in, where)) return null; const S = G.S, x = { page, co: S.cos[c.co] ? c.co : null, p: c.spot?.[1] ?? null }, txt = (f) => (typeof f === 'function' ? f(S, x) : f);
  if (page && s.in && !s.out) { // the ticket is shut
    const seen = c.left === c.at, to = c.spot && (c.spot[0] !== G.view.id || c.spot[1] !== (G.view.p ?? null)) && btn(`Back to ${named(c.spot)}`, () => visit(c.spot)); if (seen && s.done?.holds) return box('You looked, and left it. That counts.', 'If you change your mind, open the ticket again.', btn('Finish', enough, { c: 'pri' }), to, again); return box(txt(s.do), 'This is done in the ticket. Open it again to go on.', to, s.done?.holds ? btn(leave(s), enough) : skip, again); }
  const there = s.where ? sure(s.where) : true, go = page && txt(s.go), tab = s.where?.tab, dest = go || (!there && c.spot && s.where?.page && oneOf(s.where.page, c.spot[0]) ? c.spot : null), off = go ? !met({ page: go[0], ...(go[1] ? { param: go[1] } : {}), ...(go[2]?.tab && s.done?.tab ? { tab: s.done.tab } : {}) }) : !there;
  return box(txt(s.do), there ? txt(s.help) : dest ? `Go ${c.spot ? 'back ' : ''}to ${named(dest, tab)}.` : 'Go back to that page to go on.', dest && (off || !there) && btn('Take me there', () => visit(dest, tab), { c: 'pri' }), s.tap && there && btn(s.tap, next, { c: 'pri' }), s.done?.holds ? btn(leave(s), () => { if (page) return enough(); closeModal(true); enough(); tell(); }) : skip, again);
}
const leave = (s) => (s.done.holds === 'short' ? 'Look, and do not sell' : 'Look, and do not buy');
export function inSheet(d, m) { if (!m.explain || !running()) return; const k = card(idOf(m.explain)), b = k && d.querySelector('.body'); if (b) b.replaceChildren(k, ...b.childNodes); } // d: a sheet that is about to be shown
