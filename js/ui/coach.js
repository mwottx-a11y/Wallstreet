// "Do it for real": one step at a time, in a card at the head of the page, and at the head of the ticket while the step is about the ticket. It watches where the player is
// and what he holds, and moves on by itself. It presses nothing, spends nothing, and can be left at any step. The steps are part of each lesson (js/learn).
import { h, G, local, btn, ic, ticketOpen, closeModal, modalOpen } from './kit.js';
import { learned, jot, careerId } from './store.js';
import { LESSON, after } from '../learn/index.js';
import { css } from '../learn/parts.js';
import { idOf } from './explain.js';

// {id, at, cid, held: waiting for the step's sign to go away before it counts again (after Back), base: what was held at the start}. Kept with the device's progress, so
// it outlives the page; it shows only in the career it was started in.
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
  if (!d) return false; const T = ticketOpen(), at = T && (d.sheet || d.when) && (!d.sheet || oneOf(d.sheet, idOf(T))) ? T.at?.() || {} : null; if (d.page && !oneOf(d.page, V.id)) return false; if (d.param && !(typeof d.param === 'function' ? d.param(V.p, S) : d.param === true ? V.p != null : d.param === V.p)) return false; if (d.tab && local(d.tab[0]).tab !== d.tab[1]) return false; if (d.sheet && !(T && oneOf(d.sheet, idOf(T)))) return false; if (d.holds && !grew(S, d.holds, b)) return false; if (d.when && !d.when(S, { page: V.id, param: V.p, at })) return false; return true;
}
const steps = () => LESSON[C.id].coach;
function watch() { // move on past every step whose sign is there
  const c = running(); if (!c) return null; const L = steps(); let at = c.at, held = c.held; while (at < L.length) { let ok = false; try { ok = met(L[at].done); } catch (e) { console.error(e); } if (!ok) { held = false; break; } if (held) break; at++; } if (at !== c.at || held !== !!c.held) { keep({ ...c, at, held }); if (at >= L.length) jot((x) => { x.did[c.id] = 1; }); } return C;
}

// ---------- what the card's buttons do ----------
export function start(id) { const S = G.S; if (!S || S.over || !LESSON[id]?.coach) return false; keep({ id, at: 0, held: false, cid: careerId(S), base: kept(S) }); if (modalOpen()) closeModal(true); G.rerender(); document.getElementById('main')?.scrollTo?.(0, 0); return true; }
export const stop = () => { keep(null); G.rerender(); };
const move = (n, held = false) => { const c = read(); if (!c) return; const at = Math.max(0, Math.min(steps().length, c.at + n)); keep({ ...c, at, held }); if (at >= steps().length) jot((x) => { x.did[c.id] = 1; }); G.rerender(); };
export const next = () => move(1), back = () => move(-1, true), enough = () => move(99); // enough: looked, and did not buy

export function card(where = 'page') { // where: 'page' | the id of the ticket it stands in
  const c = watch(); if (!c || !running()) return null; const l = LESSON[c.id], L = steps(), s = L[c.at], top = (t) => h('div.t', ic('book', 17), h('span.l', t), h('button', { type: 'button', 'aria-label': 'Stop the coach', onclick: stop }, ic('close', 16)));
  if (!s) { if (where !== 'page') return null; const z = after(c.id); return h('section.ln-coach', { key: 'coach', 'aria-label': 'Coach' }, css(), top(l.title), h('p', { role: 'status' }, 'That was the whole of it.'), h('p.w', l.keep), h('div.r', z && btn('Next lesson', () => { stop(); G.learn(z.id); }, { c: 'pri' }), btn('All lessons', () => { stop(); G.go('learn'); }))); }
  if (where !== 'page' && !oneOf(s.in, where)) return null; const S = G.S, txt = (f) => (typeof f === 'function' ? f(S) : f), away = where === 'page' && s.in, there = s.where ? met(s.where) : true, go = where === 'page' && s.go && !met({ page: s.go[0], ...(s.go[2]?.tab && s.done?.tab ? { tab: s.done.tab } : {}) });
  return h('section.ln-coach', { key: 'coach', 'aria-label': 'Coach' }, css(), top(`Step ${c.at + 1} of ${L.length}. ${l.title}`), h('p', { role: 'status' }, txt(s.do)), h('p.w', away ? 'This is done in the ticket. Open it again to go on.' : !there ? 'Go back to that page to go on.' : txt(s.help)),
    h('div.r', go && btn('Take me there', () => G.go(...s.go), { c: 'pri' }), s.tap && there && !away && btn(s.tap, next, { c: 'pri' }), s.done?.holds && btn('Look, and do not buy', () => { if (where !== 'page') closeModal(true); enough(); }), !s.done?.holds && btn('Skip', next), c.at > 0 && btn('Back a step', back, { c: 'ghost' })));
}
export function inSheet(d, m) { if (!m.explain || !running()) return; const k = card(idOf(m.explain)), b = k && d.querySelector('.body'); if (b) b.replaceChildren(k, ...b.childNodes); } // d: a sheet that is about to be shown
