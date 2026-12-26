// Municipal bonds: real places, invented finances. Issuers' money, what their bonds are worth, and the dealer he buys them from. What happens to one that cannot pay is in c9.js.
//
//   the economy, crude, employers' sales and overheads -> act (what comes in) -> balance and reserves -> score (0 best, 21 worst) -> price
//
// Everything lives in S.muni, with a generator and a counter of its own, and nothing outside it is written until the player deals, so a world with this module and one without are the same world.
// Nothing hidden is read, and nothing hidden is kept: a surprise is drawn on the day it is published. mark() is the only place a price is set and has no dice in it: run twice, it changes nothing.
import { rnd, rndn, chance, pick, clamp, hash, sig, sum, money, pct, cents, ncdf, fmtMY, fmtDate, dateOf, DAYS_YR, DAYS_QTR } from './util.js';
import { H } from './hooks.js';
import { ent, isCo, cash, income, controls, moveMuni, retireMuni, issueMuni, muniBasis, muniGain } from './ledger.js';
import { yld, annuity, coRev } from './valuation.js';
import { fatOf } from './company.js';
import { account, buyingPower, PTAX } from './market.js';
import { fillTpl, fits, inbox } from './news.js';
import { ISSUERS, ISSUER, LAW, PLEDGE, HEADLINES, LETTERS, theName } from '../data/munis.js';
import * as legal from './legal.js';
import './derivs.js'; // sets H.before and H.after, which are chained below
import * as c9 from './c9.js';

export const K = {
  ratio: [[0, .60], [2, .62], [5, .64], [10, .68], [20, .83], [30, .88]], cr: .011, push: .0030, sp: .0009, ex: .20, crp: .7, // the curve, and what a notch costs
  luck: .030, fade: .35, ds: .068, audit: .012, // how far a year strays from plan, and how fast it comes back; debt service as a share of what is owed; the auditors' surprise
  haz: .33, top: 1.1, mid: 15.9, wid: 1.1, court: .98, disc: .13, // the toss between par and the plan, and what doubt and waiting take off a claim nobody pays interest on
  tide: .1, // how far that follows the credit market. No further: a claim is also low in a slump because the town is, and that comes back
  wall: 16, cant: 13.5, // who finds nobody to lend it the money to repay a bond that falls due, and who cannot sell a cheaper one to call it with
  PEN: .90, GUC: .15, pv: .115, // the pension and everybody else, against PLEDGE[..].lam; what a town can pay on old promises, as a share of a year's revenue
};
export const isState = (I) => I.id === I.st && I.id !== 'PR';
const lawOf = (I) => LAW[I.st];
export const authOf = (I) => I.auth || (isState(I) ? 'state' : lawOf(I).auth);
export const lienOn = (I, pl) => I.k === 'T' && !isState(I) && !!lawOf(I).on?.includes(pl); // a statutory lien for a local general obligation bond
export const RATED = 9.5; // investment grade is a score under this
const YL = (S, d) => Math.max((d - S.day) / DAYS_YR, .02);

// ---------- a generator of its own ----------
// M is handed to rnd() where S would be. Shared code that draws or numbers something (a suit, a letter) runs inside own(), which lends the world M's generator and counter and takes them back.
export function own(S, f) {
  if (H.lent) throw new Error(`the ${H.lent} stream is in place: neither half runs inside the other, and this one not inside itself`); const M = S.muni, r = S.rng, n = S.nid; S.rng = M.rng; S.nid = M.nid; H.lent = 'municipal';
  try { return f(M); } finally { M.rng = S.rng; M.nid = S.nid; S.rng = r; S.nid = n; H.lent = null; }
}
// The wire of this market. It stays here, because S.news is capped and feeds the paper; the pages that print a wire read both.
const tidy = (s) => { const t = s.replace(/([a-z,:;] )The /g, '$1the ').replace(/([.?!]\s+)the /g, '$1The '); return (t.charAt(0).toUpperCase() + t.slice(1)).trimEnd(); }; // short names begin with an article of their own
export function wireM(S, key, I, tok = {}, o = {}) {
  const M = S.muni, L = HEADLINES[key].filter((t) => fits(t, o.facts)), t = L[Math.floor(rnd(M) * L.length)], T = { is: I?.sh, name: I && theName(I), w: I?.w, raise: I?.k === 'E' ? 'charges' : 'taxes', ...tok }, up = tidy;
  M.news.push({ id: 'n' + ++M.nid, d: S.day, key, is: I?.id || null, hl: up(fillTpl(t.h, T)), body: fillTpl(t.b, T), cos: [], imp: o.imp ?? 1, tone: o.tone ?? 0 }); if (M.news.length > 160) M.news.splice(0, M.news.length - 160);
}
export const letter = (S, key, tok, o = {}) => own(S, () => { const L = LETTERS[key]; inbox(S, { from: L.from, subj: tidy(fillTpl(L.subj, tok)), body: tidy(fillTpl(L.body, tok)), kind: 'muni', pause: false, ...o }); });

// ---------- the companies in a town ----------
// Sales in real terms and overheads, both of which are in the accounts. Of a private company he does not run (co.pv) only what is announced counts, because the rest is a secret he can pay to know.
const lead = (co) => co.segs.reduce((a, s) => (!a || s.rev > a.rev ? s : a), null);
const past = (S, id) => (S.flags.ma?.past || []).findLast((p) => p.tgt === id && p.out !== 'dead')?.by, sold = (S, id) => S.news.findLast((n) => n.key === 'asset_sale' && n.cos[0] === id && S.day - n.d < 3 && n.cos[1])?.cos[1];
const wound = (S, id) => S.cases.some((c) => c.co === id && /liquid|convert/.test(c.outcome || '')) || S.news.some((n) => n.key === 'liquidation' && n.cos[0] === id) || !!S.cos[id]?.pv && S.cos[id].pv.gone?.how !== 'sold'; // a private company that a competitor bought goes on, under a name nobody publishes
function seek(S, e) { // the company and division that have the works today, and whether that is news
  const c = S.cos[e.co], on = c && c.status !== 'dead', s = on && c.segs.find((x) => x.id === e.sg); if (s) return [c, s, false];
  for (const id of S.order) { const k = S.cos[id], t = k !== c && k.status !== 'dead' && k.segs.find((x) => x.id === e.sg); if (t) return [k, t, true]; }
  const t = on && c.segs.find((x) => x.ind === e.ind && x.rev >= .9 * e.r); if (t) return [c, t, true]; // folded into a sister division
  const b = S.cos[on ? sold(S, e.co) : past(S, e.co)], u = b && b.status !== 'dead' && b.segs.find((x) => x.ind === e.ind); return u ? [b, u, true] : null;
}
// A petition by a private company he does not run is news too, and little of it: it goes on working, and how badly it does is still nobody's business. .97 keeps what he might have learnt of it under an
// agreement from paying for two turns of the dealer, even in a town with a year or two of money left, where a larger step is worth seven points.
const inCourt = (c) => c.status === 'ch11' || c.pv?.hurt?.stage === 'court';
// What a case took off comes back over two years and not on the day it ends. The day is printed on the court's page weeks before, and a town with a year of money left would be worth half as much again that morning.
const back = (S, e) => (e.fd == null ? 1 : 1 - (1 - e.f) * Math.max(0, 1 - (S.day - e.fd) / (2 * DAYS_YR))); // f: what the court took off it. fd: the last day it was seen there
function works(S, M, e) { // how busy they are, 1 being the day the market opened. Mends the record when they change hands, so that nothing jumps by the change alone
  if (!e.gone) {
    const f = seek(S, e); if (f) {
      const [c, s, moved] = f, open = !c.pv || c.ctrl === 'P', fat = open ? fatOf(c) : 0, now = inCourt(c), was = e.c ? e.f : back(S, e), k = !now ? back(S, e) : e.c ? e.f : open ? .85 : .97; // what the petition takes is settled on the day it is filed, whoever has it afterwards
      if (moved || open !== !!e.o || open && s.rev > e.r * 1.08) Object.assign(e, { co: c.id, sg: s.id, ind: s.ind, a0: e.a / was, r0: s.rev, f0: fat, p0: M.pi, o: open ? 1 : 0 }); // rev: a bolt-on elsewhere is not growth here
      e.r = s.rev; e.c = now ? 1 : 0; if (now) { e.f = k; e.fd = S.day; } e.m = c.ctrl === 'P' ? 1 : 0; e.a = clamp(e.a0 * (open ? Math.pow(s.rev / (e.r0 * M.pi / e.p0), .8) * (1 - e.f0 + fat) : 1) * k, 0, 1.6); return;
    }
    e.gone = wound(S, e.co) ? 'closed' : 'private'; e.gd = S.day; e.a1 = e.a; e.c = 0;
  }
  if (e.gone === 'closed') e.a = e.a1 * (.25 + .1875 * Math.min(1, (S.day - e.gd) / (3 * DAYS_YR))); // others move in, a quarter of what was lost in three years
}
// j: the people a division of that size employs, or as many of them as the town has room for: the largest of these companies would fill it several times over.
export const jobs = (e, a = e.a) => Math.max(10, Math.round(e.j * a / 10) * 10);

// ---------- money in, money out ----------
const pension = (I, p) => I.L * (.055 + (1 - p) / 18);
export const relief = (I, x) => clamp(1.20 - x.dn, 0, x.lev * x.dsc * Math.max(0, x.room - x.adj)); // raises the covenant will compel. All public, so the price knows them
function score(S, M, x) {
  const I = ISSUER[x.id], T = I.k === 'T', up = T && I.id !== I.st && M.is[I.st]; let ea = 0; for (const e of x.emp) ea += e.w * (e.a - 1);
  x.act = 1 + 1.25 * I.b * S.mac.gap + (T ? .8 : 1) * ea + x.x + x.gl + .5 * (I.oil || 0) * clamp(S.cmd.CL.x, -1, 1) - (up ? .1 * Math.max(0, 1 - up.act) : 0); // the last: a state in trouble sends less home
  x.rr = x.res / x.rev; let burn;
  if (T) { const d = pension(I, x.pf) - pension(I, x.pf0); x.fxn = x.fx + d; x.bal = x.act - 1 + x.adj - d - sum(M.ab, (a) => (a.is === x.id && a.to > S.day ? a.amt / x.rev : 0)); burn = -x.bal; }
  else { x.dn = x.dsc * (1 + (x.act - 1 + x.adj) * x.lev); burn = (1 - x.dn) * x.ds / x.rev; }
  x.yrs = burn > 0 ? Math.min(99, (x.rr + .02 + 1.5 * Math.max(0, x.room - x.adj)) / burn) : 99; const run = 9 * clamp(1 - x.yrs / 3, 0, 1);
  const s = T ? x.q + 26 * (x.fxn - .06) - 13 * (Math.min(x.rr, .35) - .15) - 38 * clamp(x.bal, -.12, .04) + run : x.q + 11.6 - 13.5 * Math.log(clamp(x.dn + (x.pend ? .64 : .5) * relief(I, x), .55, 3)) - 5 * (Math.min(x.rr, 1) - .4) + run;
  x.s = clamp(s, 0, isState(I) ? 15 : 21);
}
// Who gets what if it stopped paying today, in cents: bonds by pledge, the unfunded pension, and everybody else (section 9).
export function estimate(S, M, x, L = bondsOf(M, x.id)) {
  const I = ISSUER[x.id], C = {}, vw = x.view || 1; /* once a plan is on file, the town's own long-range forecast */ for (const b of L) if (!b.esc && !b.stub) (C[b.pl] ||= { claim: 0, est: 1 }).claim += b.f;
  if (I.k === 'E') { const c = C.REV || C.COP; if (c) c.est = clamp(K.ds * x.dn * (1 + .5 * Math.max(0, x.room - x.adj)) * .93 * annuity(.062, 30) * vw, .12, 1); return C; }
  C.PEN = { claim: I.L * Math.max(0, 1 - x.pf) * x.rev }; C.GUC = { claim: .5 * x.rev }; const lam = (k) => (k === 'PEN' ? K.PEN : k === 'GUC' ? K.GUC : PLEDGE[k].lam), top = (k) => lienOn(I, k);
  let pv = K.pv * x.rev * annuity(.06, 30) * clamp(x.act, .7, 1.1), W = 0; for (const k in C) if (top(k)) pv -= C[k].claim; else W += C[k].claim * lam(k); const th = clamp(pv / Math.max(W, 1e-9), .35, 1.3);
  for (const k in C) C[k].est = top(k) ? 1 : k === 'STX' ? clamp(.86 * clamp(x.act, .6, 1.1) * vw, .3, 1) : clamp(lam(k) * th * vw, .03, 1); return C;
}

// ---------- prices ----------
export const ratio = (T) => { const L = K.ratio; for (let i = 1; i < L.length; i++) if (T <= L[i][0]) { const [a, p] = L[i - 1], [b, q] = L[i]; return p + (q - p) * (T - a) / (b - a); } return L.at(-1)[1]; };
export const aaa = (S, M, T) => Math.max(.0008, ratio(T) * yld(S, T) + (K.cr * (S.mac.cr ** .6 - 1) + M.rho) * (1 - Math.exp(-T / 2.5))); // what the best of them pay
const spr = (S, s, T) => K.sp * Math.exp(K.ex * s) * S.mac.cr ** K.crp * (.45 + .55 * Math.min(1, T / 10));
const hazard = (S, s) => (s > 1 ? .0045 * Math.exp(.32 * (s - 8)) * (.5 + .5 * S.mac.cr ** .7) : .0004); // a year
export const LAM = (S, s) => Math.min(K.top, S.mac.cr ** .25 * K.haz * Math.log(1 + Math.exp((s - K.mid) / K.wid)));
const safe = (I, b) => !!(I.psf || b.esc); // guaranteed by a state's school fund, or paid from Treasuries in escrow
export const grade = (x, b) => (safe(ISSUER[x.id], b) ? 0 : x.s);
const flat = (c, y, T) => c * annuity(y, T) + Math.exp(-y * T);
function yieldAt(S, M, x, b, T) { const I = ISSUER[x.id], s = safe(I, b) ? 0 : clamp(Math.min(13.5, x.s) + PLEDGE[b.pl].d - (lienOn(I, b.pl) ? .5 : 0), 0, 21); return (b.tx ? yld(S, T) + .004 * S.mac.cr : aaa(S, M, T)) + spr(S, s, T); }
function payAt(S, M, x, b, est, T) { // worth to somebody who waits T years, allowing for the chance that it stops first
  const g = grade(x, b), h = hazard(S, clamp(Math.min(13.5, g) + (safe(ISSUER[x.id], b) ? 0 : PLEDGE[b.pl].d * .5), 0, 21)), y = yieldAt(S, M, x, b, T); return [flat(b.cpn, y + h, T) + h * est * annuity(y + h, T), y];
}
// The chance that it stops before this bond is repaid. Within a year of maturity there is less time to stop in, and one more way to: a town in that state cannot borrow to repay it, and that is the day a real one stops.
const lent = (x) => { const I = ISSUER[x.id]; return isState(I) || !!I.psf || x.s < K.wall; }, toss = (S, x, b) => { const g = grade(x, b), I = ISSUER[x.id]; if (g < 8) return 0; const T = b.esc ? 1 : Math.min(1, YL(S, b.mat)); return 1 - Math.exp(-LAM(S, g) * T) * (1 - (T < 1 && !isState(I) ? (1 - T) * ncdf((g - K.wall) / (.05 + 2 * Math.sqrt(T))) : 0)); };
const REC = .8, recOf = (x, b, E) => REC * (grade(x, b) > 7 ? E?.[b.pl]?.est ?? .6 : .6);
export const waiting = (S, v, left) => K.court * v * Math.exp(-K.disc * (1 - .5 * clamp((v - .9) / .1, 0, 1)) * S.mac.cr ** K.tide * Math.max(0, left)); // one that is good for all it is owed has only to be waited for, and is not marked down for doubt as well
const fix = (x, n) => Math.round(x * n) / n; // sig() goes by way of a string, and this is done a hundred times a day
function reprice(S, M, x, b, E) {
  const c = x.st > 2 && !b.esc ? M.cases.find((k) => k.is === x.id) : null; if (b.stop) { b.px = fix(c9.priceIn(S, x, b, c, E?.[b.pl]?.est ?? .5), 1e6); b.y = 0; b.T = 0; return; }
  const r = recOf(x, b, E), T = b.esc ? YL(S, b.call) : YL(S, b.mat); let [p, y] = payAt(S, M, x, b, r, T), t = T; if (b.call && !b.esc && p > 1) { const Tc = Math.max((b.call - S.day) / DAYS_YR, .1), [q, z] = payAt(S, M, x, b, r, Tc); if (q < p) { p = q; y = z; t = Tc; } }
  const Q = toss(S, x, b); b.px = fix(c ? c9.priceIn(S, x, b, c, E?.[b.pl]?.est ?? .5) : (1 - Q) * p + Q * r * 1.06, 1e6); b.y = fix(y, 1e6); b.T = fix(t, 1e3);
}
export const bondsOf = (M, id) => { const L = []; for (const k in M.bd) if (M.bd[k].is === id) L.push(M.bd[k]); return L; };
export function mark(S, M = S.muni) {
  const by = {}; for (const k in M.bd) (by[M.bd[k].is] ||= []).push(M.bd[k]);
  for (const id in M.is) { const x = M.is[id], L = by[id] || []; for (const e of x.emp) works(S, M, e); score(S, M, x); const E = x.s > 7 || x.st > 2 ? estimate(S, M, x, L) : null, c = x.st > 2 && M.cases.find((k) => k.is === id); if (c) for (const k in E) Object.assign(c.est[k] ||= {}, E[k]); for (const b of L) reprice(S, M, x, b, E); }
  return M;
}
// A copy marked in another world: V is S with a macro, or companies, of somebody else's choosing. For the Lab and the risk desk.
export function view(V, M = V.muni, rho = M.rho) { const is = {}, bd = {}; for (const k in M.is) is[k] = { ...M.is[k], emp: M.is[k].emp.map((e) => ({ ...e })) }; for (const k in M.bd) bd[k] = { ...M.bd[k] }; const N = { ...M, rho, is, bd, cases: M.cases.map((c) => { const est = {}; for (const k in c.est) est[k] = { ...c.est[k] }; return { ...c, est }; }) }; return mark({ ...V, muni: N }, N); }
// One bond along a path of a forecast: a function of the years from here and the economy then, returning price and score. The issuer's luck fades and its drift goes on, as in the engine; the raises and
// surpluses of the quarters between are left out. Copies are made once, because it is asked thousands of times.
export function pather(S, b) {
  const M0 = S.muni, x = M0.is[b.is], I = ISSUER[b.is], y = { ...x }, c = { ...b }, V = { day: S.day, mac: { ...S.mac }, cmd: S.cmd }, M = V.muni = { ...M0, is: { ...M0.is, [b.is]: y } }, L = bondsOf(M0, b.is);
  return (t, mac) => { Object.assign(V.mac, mac); V.day = S.day + t * DAYS_YR; y.x = x.x * Math.exp(-K.fade * t); y.gl = x.gl + (I.g || 0) * t; M.rho = M0.rho * Math.exp(-3 * t); score(V, M, y); reprice(V, M, y, c, y.s > 7 || c.stop ? estimate(V, M, y, L) : null); return [c.px, y.s]; };
}

// What an issuer has the day it starts again, and what a bond that is left as it was will be worth that day, with the interest it missed paid up (section 1124).
export const afresh = (x) => { const T = ISSUER[x.id].k === 'T'; return { adj: 0, gl: 0, x: T ? Math.max(x.x, 0) + .6 * Math.max(0, 1 - x.act) : 0, res: (T ? .08 : .4) * x.rev, room: T ? .06 : .08, ...(T ? { fx: Math.min(x.fx, .17), pf: Math.max(x.pf, .6), pf0: Math.max(x.pf, .6) } : { dsc: 1.35 }) }; };
export function cured(S, x, b) { const M = S.muni, y = { ...x, ...afresh(x), st: 0 }, k = { ...b }; delete k.stop; delete y.view; score(S, M, y); reprice(S, M, y, k, y.s > 7 ? estimate(S, M, y) : null); return k.px + (b.miss || 0); }

// ---------- the week, the quarter, the year ----------
function week(S, M) {
  const dt = 1 / 52, up = S.idx / M.i0 - 1, ret = (Number.isFinite(up) ? up : 0) + .02 * dt; M.i0 = S.idx; M.pi *= Math.exp(S.mac.infl * dt); // the index leaves dividends out
  M.fl = clamp(M.fl * .945 + .225 * clamp(22 * M.rw - 4.8 * Math.max(0, S.mac.cr - M.cr0), -1.6, .7) + .16 * rndn(M), -5, 2); M.cr0 = S.mac.cr; M.rw = 0;
  if (M.fl < -3) for (const k in M.bd) { const h = M.bd[k].h; if (h.F13 > .01) { const f = h.F13 * .1; h.F13 -= f; h.ST = (h.ST || 0) + f; } } // the fund that owns what yields has to pay out like the rest
  if (M.fl < -3 && !M.pan) { M.pan = 1; wireM(S, 'm_panic', null, {}, { imp: 2, tone: -1 }); } else if (M.fl > -1) M.pan = 0;
  ISSUERS.forEach((I, n) => {
    const x = M.is[I.id]; if (!x) return; x.x += -K.fade * x.x * dt + K.luck * Math.sqrt(dt) * rndn(M); x.gl += (I.g || 0) * dt; if (I.k === 'T') x.pf = clamp(x.pf + .55 * ret * x.pf - .068 * x.pf * dt + .02 * (1 - x.pf) * dt, .05, 1.3);
    if (x.st > 2 && x.st < 6) return; const to = rated(x); if ((S.day / 5 + n) % 4 === 0 && to !== x.rat && chance(M, .35)) { const d = Math.sign(to - x.rat), was = x.rat; x.rat += d; const cross = (was > 9) !== (x.rat > 9); wireM(S, d > 0 ? 'm_downgrade' : 'm_upgrade', I, { rat: RATE[x.rat] }, { imp: cross ? 1 : 0, tone: -d, facts: { cross } }); }
    if (x.st === 6 && S.day - x.since > 3 * DAYS_YR) { x.st = 0; x.since = S.day; }
    if (x.st === 6) return; const law = lawOf(I), low = !isState(I) && !I.auth && law.watch;
    if (x.st < 2 && low && (x.s >= 15.5 || x.yrs < 1 / 6)) { x.st = 2; x.since = S.day; if (!x.ov) { x.ov = 1; x.room += .02; x.res += .04 * x.rev; const t = { law: law.watch, amt: money(.04 * x.rev) }; wireM(S, 'm_oversight', I, t, { imp: 2, tone: -1 }); wireM(S, 'm_stateloan', I, t); } }
    else if (x.st === 2 ? x.s < 12 : x.s >= 12 !== (x.st === 1)) { x.st = x.s >= 12 ? 1 : 0; x.since = S.day; }
  });
}
export const rated = (x) => Math.min(20, Math.round(x.s)); // what the figures suggest. D is for those who have stopped, and they are not rated by the figures
export const RATE = ['AAA', 'AA+', 'AA', 'AA-', 'A+', 'A', 'A-', 'BBB+', 'BBB', 'BBB-', 'BB+', 'BB', 'BB-', 'B+', 'B', 'B-', 'CCC+', 'CCC', 'CCC-', 'CC', 'C', 'D'];
function quarter(S, M) { // a State, and schools whose bonds a State guarantees, muddle through
  for (const id in M.is) {
    const x = M.is[id], I = ISSUER[id], left = x.room - x.adj; if (x.st > 2 && x.st < 6) continue; let out = false;
    if (I.k === 'T') {
      x.res = Math.min(x.res + x.bal * x.rev / 4, x.rev * .45); if (x.bal < -.004 && left > 0) x.adj += Math.min(left, -x.bal * .17); else if (x.bal > .02) x.adj -= Math.min(x.bal - .02, .02) * .25; // a quarter of the excess goes back to the voters
      if (isState(I) || I.psf) { x.res = Math.max(x.res, -.04 * x.rev); if (x.res < 0) x.adj = Math.max(x.adj, Math.min(x.room + .03, x.adj + .01)); } else out = x.res < -.03 * x.rev && x.adj >= x.room - .002 && x.bal < -.01;
    } else { x.res = Math.min(x.res + (x.dn - 1) * x.ds / 4 - (x.dn > 1.35 ? (x.dn - 1) * x.ds * .2 : 0), x.rev * 1.1); if (x.dn < 1.2 && left > 0) x.adj += Math.min(left, .02 * (1.25 - x.dn) / .25); out = x.res < 0 && x.dn < 1; }
    if (out) c9.openCase(S, x);
  }
}
function audited(S, M) { // each issuer's accounts come out once a year, on a day of its own
  ISSUERS.forEach((I, k) => { const x = M.is[I.id]; if (!x || S.day % DAYS_YR !== 13 * k % DAYS_YR || x.st > 2 && x.st < 6) return; const z = K.audit * rndn(M); x.res += z * x.rev; x.x += z / 2; x.aud = { d: S.day, z: sig(z, 3) }; if (Math.abs(z) > .015) wireM(S, 'm_accounts', I, { amt: money(Math.abs(z) * x.rev), pct: pct(Math.abs(z)) }, { tone: Math.sign(z), facts: { good: z > 0 } }); });
}

// ---------- bonds coming and going ----------
export const bondName = (S, b, long = true) => `${long ? `${ISSUER[b.is].name} ` : ''}${pct(b.cpn, 2)} of ${dateOf(S, b.mat).getUTCFullYear()}`;
// The coupon at which a new bond is worth par today, to the nearest eighth.
function atPar(S, M, x, b) { const E = x.s > 7 ? estimate(S, M, x) : null, T = YL(S, b.mat), [p] = payAt(S, M, x, b, recOf(x, b, E), T), [q] = payAt(S, M, x, { ...b, cpn: b.cpn + .01 }, recOf(x, b, E), T); return Math.max(.01, Math.round((b.cpn + .01 * (1 - p) / (q - p)) * 800) / 800); }
export function floatNew(S, M, x, pl, f, { T = 20, call = 10, cpn } = {}) { // sold to the market the day it is needed, and on offer at the screen price like any other
  const s = { id: x.id + ++x.n, is: x.id, pl, f, cpn: .04, mat: S.day + T * DAYS_YR, call: call ? S.day + call * DAYS_YR : 0, iss: S.day }; if (pl === 'POB') s.tx = 1; s.cpn = cpn ?? atPar(S, M, x, { ...s, h: {} }); const b = issueMuni(S, s); reprice(S, M, x, b, x.s > 7 ? estimate(S, M, x) : null); return b;
}
const note = (S, key, I, b, q) => letter(S, key, { is: I.sh, name: theName(I), held: money(q), bond: bondName(S, b, false), w: I.w }, { is: I.id });
function due(S, M) { // interest by the day, then whatever falls due or is called
  const P = S.ents.P.port.muni; for (const k in P) { const b = M.bd[k]; const f = b && c9.paying(S, b, b.stop && c9.caseOf(S, b.is)); if (f > 0) income(S, 'P', P[k].q * b.cpn * f / DAYS_YR, b.tx ? 'ord' : 'ex'); }
  for (const k of Object.keys(M.bd)) { // miss: interest missed, which a plan that leaves a class alone must make good
    const b = M.bd[k]; if (b.stop) { if (!b.stub) b.miss = fix((b.miss || 0) + (1 - c9.paying(S, b, c9.caseOf(S, b.is))) * b.cpn / DAYS_YR, 1e8); continue; } const x = M.is[b.is], end = b.mat <= S.day || b.esc && b.call <= S.day, called = !end && (x.st < 3 || x.st > 5) && b.call && b.call <= S.day && S.day % 5 === 0 && grade(x, b) < K.cant && payAt(S, M, x, b, recOf(x, b, null), YL(S, b.mat))[0] > 1.01; if (!end && !called) continue;
    if (end && !b.esc && (x.st < 3 || x.st > 5) && !lent(x)) { c9.openCase(S, x, b); continue; }
    const I = ISSUER[b.is], q = P?.[k]?.q || 0, f = b.f; if (called) wireM(S, 'm_call', I, { bond: `${pct(b.cpn, 2)} bonds`, amt: money(f) }, { imp: 0 }); if (q > 0) note(S, b.esc ? 'esc' : called ? 'call' : 'paid', I, b, q); retireMuni(S, b, f, 1); if (x.st < 4 || x.st > 5) floatNew(S, M, x, b.pl, f);
  }
}

// ---------- opening ----------
// In G.start for a game new or old; in the first daily when there is no interface. Never in the prologue, which would hand over a market a year old.
export function ensure(S) {
  if (S.muni || S.over || S.flags.prologue) return S.muni; const y = dateOf(S).getUTCFullYear();
  const M = S.muni = { v: 1, rng: hash(`${S.seed}|muni|${S.opts?.scenario}`), nid: 7e6, d0: S.day, pi: 1, rho: 0, fl: 0, rw: 0, cr0: S.mac.cr, i0: S.idx, ix: 100, hy: 100, hist: { d: [], ix: [], r10: [], rho: [], hy: [] }, ex: { y, inc: 0, dis: 0 }, is: {}, bd: {}, cases: [], done: [], ab: [], ask: {}, tr: [], news: [], lock: {} };
  const jig = (v, s) => v * Math.exp(s * rndn(M));
  for (const I of ISSUERS) {
    const x = M.is[I.id] = { id: I.id, x: 0, gl: 0, adj: 0, act: 1, rev: I.rev, res: jig(I.res, .10) * I.rev, room: jig(I.room, .10), q: I.q + .4 * rndn(M), st: 0, since: S.day, n: 0, emp: [], h: [] };
    if (I.k === 'E') { x.dsc = jig(I.dsc, .03); x.ds = K.ds * sum(I.bonds, (b) => b[1]); x.lev = clamp(I.rev / (x.dsc * x.ds), 1, 3.2); } else { x.pf = x.pf0 = I.pf; x.fx = I.fx; }
    for (const [co, w] of I.emp) { const c = S.cos[co], s = c && lead(c); if (!s) continue; const e = { co, sg: s.id, ind: s.ind, w, r: s.rev, a: 1, a0: 1, f0: 0, j: Math.min(2.4 * s.rev, 70 * w * I.rev) }, f = seek(S, e); if (!f) continue; const [k, t] = f, open = !k.pv || k.ctrl === 'P'; Object.assign(e, { co: k.id, sg: t.id, ind: t.ind, r: t.rev, r0: t.rev, p0: 1, f0: open ? fatOf(k) : 0, o: open ? 1 : 0 }); x.emp.push(e); }
  }
  for (const I of ISSUERS) for (const [pl, f, T, esc] of I.bonds) { const x = M.is[I.id], b = { id: I.id + ++x.n, is: I.id, pl, f, cpn: .04, mat: S.day + Math.round(T * DAYS_YR * (.85 + .3 * rnd(M))), call: 0, iss: S.day }; if (pl === 'POB') b.tx = 1; if (esc) b.esc = 1; issueMuni(S, b); }
  mark(S, M); for (const k in M.bd) { const b = M.bd[k], x = M.is[b.is], T = (b.mat - S.day) / DAYS_YR; b.call = b.esc ? S.day + Math.round(DAYS_YR * (2 + 3 * rnd(M))) : T > 10.5 ? S.day + Math.round(DAYS_YR * (2 + 7 * rnd(M))) : 0; b.cpn = Math.max(.02, Math.round((Math.max(yieldAt(S, M, x, b, T), .03) + .004 * rnd(M) + (T > 9 ? .006 : 0)) * 400) / 400); b.iss = b.call && !b.esc ? b.call - 10 * DAYS_YR : S.day - Math.round(DAYS_YR * (1 + 4 * rnd(M))); }
  mark(S, M); for (const id in M.is) { const x = M.is[id]; x.rat = rated(x); x.st = x.s >= 12 ? 1 : 0; x.h.push(sig(x.s, 3)); } for (const k in M.bd) M.bd[k].w.push(sig(M.bd[k].px, 4));
  const h = S.hist, H0 = M.hist, n = h.d.length; for (let i = Math.max(0, n - 520); i < n; i++) { H0.d.push(h.d[i]); H0.r10.push(sig(Math.max(.0008, K.ratio[3][1] * h.y10[i] + K.cr * (h.cr[i] ** .6 - 1)), 4)); H0.ix.push(null); H0.hy.push(null); H0.rho.push(0); } // what the ratio would have been
  c9.funds(S); c9.seed(S); return M;
}

// ---------- the day ----------
// Nobody goes looking for a market he has not been told of, and the offer of the first day closes in a month. Only in a new game; an old hand has the card on the desk. Written on the private counter, like every letter here.
function hello(S) {
  const M = S.muni; if (S.day !== M.d0 + 1 || M.d0 > (S.flags.t0 || 0) + 1) return; const o = M.cases.find((c) => c.stage === 'offer'), k = M.cases.find((c) => c !== o), sh = (c) => ISSUER[c.is].sh, mid = (c) => (/, /.test(sh(c)) ? sh(c) + ',' : sh(c)); if (!o || !k) return; const date = fmtDate(S, o.next).replace(/ \d{4}$/, '');
  own(S, () => { inbox(S, { from: 'Octavia Brandreth, restructuring counsel', kind: 'note', subj: `${[o, k].every((c) => ISSUER[c.is].k === 'T') ? 'Two towns' : 'Two municipalities'} in trouble, and one wants an answer by ${date}`, pause: false, acts: [{ label: `The offer from ${sh(o).replace(/^The /, 'the ')}`, act: { type: 'ui.go', to: ['munis', o.id] } }, { label: `The case of ${sh(k).replace(/^The /, 'the ')}`, act: { type: 'ui.go', to: ['munis', k.id] } }],
    body: `${mid(o)} has run out of money and offers its bondholders less than they are owed. The answer is wanted by ${date}. ${mid(k)} has gone further, into chapter 9, where there is no sale and no liquidation, and creditors have a vote and not much else.\n\nYou hold nothing in either yet. Both sets of bonds can be bought, and a third of a class is a voice. The page is called Munis and is under Markets, after Credit. The other bonds on it pay, which is most of what can be said for them.` }); });
}
function daily(S) {
  if (!S.muni) { ensure(S); return; } if (!S.muni.seeded) { c9.funds(S); c9.seed(S); } hello(S);
  const M = S.muni, wk = S.day % 5 === 0, mine = his(M), was = {}, fin = (k) => { const b = M.bd[k]; return b.stop ? 2 : M.is[b.is].s < RATED ? 0 : 1; }; for (const k in M.bd) was[k] = [M.bd[k].px, fin(k), M.bd[k].f];
  if (wk) { week(S, M); mark(S, M); } if (S.day % DAYS_QTR === 0) quarter(S, M); audited(S, M); due(S, M); c9.cases(S); M.rho += (-K.push * M.fl - M.rho) * .25; const mv = [0, 0], r = [0, 0]; closeOut(S, false, mine);
  for (const k in was) { const b = M.bd[k], [p, g, f] = was[k]; if (!b || g > 1) continue; const w = g ? Math.min(f * p, 500) : f * p; mv[g] += w; r[g] += w * ((b.px + (b.stop ? 0 : b.cpn / DAYS_YR)) / p - 1); }
  const a = mv[0] ? r[0] / mv[0] : 0; M.rw += a; M.ix *= 1 + a; M.hy *= 1 + (mv[1] ? r[1] / mv[1] : 0);
  if (M.tr.length && S.day - M.tr[0].d > 65) M.tr = M.tr.filter((t) => S.day - t.d <= 65);
  if (!wk) return; const h = M.hist, put = (k, v, n = 4) => { h[k].push(sig(v, n)); if (h[k].length > 520) h[k].shift(); }, r10 = aaa(S, M, 10) / yld(S, 10); put('d', S.day, 6); put('ix', M.ix, 5); put('hy', M.hy, 5); put('rho', M.rho); put('r10', aaa(S, M, 10));
  for (const k in M.bd) { const w = M.bd[k].w; w.push(sig(M.bd[k].px, 4)); if (w.length > 104) w.shift(); } for (const k in M.is) { const w = M.is[k].h; w.push(sig(M.is[k].s, 3)); if (w.length > 104) w.shift(); }
  if (r10 > .92 && !M.cheap) { M.cheap = 1; wireM(S, 'm_ratio', null, { pct: pct(r10, 0), a: pct(aaa(S, M, 10), 2), b: pct(yld(S, 10), 2) }); } else if (r10 < .8) M.cheap = 0;
}
function yearly(S) { // the tax year ends with everybody else's
  const M = S.muni; if (!M) return; const x = M.ex; if (x.dis > .05 && !M.told) { M.told = 1; letter(S, 'jan', { dis: money(x.dis) }); } M.ex = { y: dateOf(S, S.day + 1).getUTCFullYear(), inc: 0, dis: 0, last: { y: x.y, inc: x.inc, dis: x.dis } };
}

// ---------- what he does to a town he has dealt in ----------
// mark(), and then the question whether a company he runs has just moved a town whose bonds he traded in the last quarter. His own plan is nobody else's business until he deals on it.
// act: this is the end of a decision of his, so whatever changed was his doing. Otherwise only a filing, a closing or a sale counts, and not a bad week.
const his = (M) => (M.tr.length ? Object.entries(M.is).flatMap(([id, x]) => (M.tr.some((t) => t.is === id && !t.u) ? x.emp.filter((e) => e.m).map((e) => ({ id, e, a: e.a, c: e.c, g: e.gone, co: e.co })) : [])) : []);
function closeOut(S, act, was) {
  mark(S); for (const { id, e, a, c, g, co } of was) if (Math.abs(e.a - a) > .01 && (act || e.c !== c || e.gone !== g || e.co !== co)) after(S, id, e, a, co);
}
function after(S, id, e, a, co) {
  const M = S.muni, x = M.is[id], I = ISSUER[id], y = { ...x, emp: x.emp.map((k) => (k === e ? { ...k, a } : k)) }; score(S, M, y); const L = bondsOf(M, id), E = estimate(S, M, y, L), dv = {}; let top = 0; for (const b of L) { const c = { ...b }; reprice(S, M, y, c, E); dv[b.id] = b.px - c.px; top = Math.max(top, Math.abs(dv[b.id])); }
  if (top <= .01) return; let G = 0, buy = 0, amt = 0; for (const t of M.tr) { const v = t.is === id && !t.u && dv[t.b] ? t.f * dv[t.b] : 0; if (v > 0) { t.u = 1; G += v; amt += Math.abs(t.f) * t.px; buy += t.f; } } if (!(G > .02)) return;
  const name = S.cos[co]?.name || 'a company you ran', sd = buy > 0 ? 1 : -1, pts = .7 * (2 + 3 * Math.log2(1 + G)) * clamp(top / .08, .3, 1.8); // as reviewTrades has it
  own(S, () => { legal.addHeat(S, 'P', pts, `well-timed ${sd > 0 ? 'purchases' : 'sales'} of ${I.sh} bonds`); const P = S.ents.P; (P.susp ||= []).push({ d: S.day, co: null, is: id, name: `${I.name} bonds`, sd, amt: sig(amt, 4), profit: sig(G, 4), r: sig(sd * top, 3), sev: .7, why: ['control'], pts: sig(pts, 3) }); if (P.susp.length > 16) P.susp.shift();
    legal.fileSuit(S, { kind: 'claim', plf: 'ST', who: sd > 0 ? 'Holders who sold' : 'Holders who bought', dft: 'P', amt: 3 * G, merit: .55, title: `Holders of ${I.name} bonds v. ${S.ents.P.name}`, src: name }); });
}
// Every decision of his ends in a mark, if it changed anything about an employer. One that was refused changed nothing, and leaves this market as it was too.
const sight = (S) => { let k = ''; for (const id in S.muni.is) for (const e of S.muni.is[id].emp) { const c = S.cos[e.co]; if (c) k += `${c.status}${c.ctrl === 'P'}${c.segs.length}|${coRev(c)}|${fatOf(c)};`; } return k; };
const first = H.before, last = H.after; H.before = (S) => { const w = first?.(S) || {}; if (S.muni) w.towns = sight(S); return w; }; H.after = (S, was) => { last?.(S, was); if (was.towns != null && was.towns !== sight(S)) closeOut(S, true, his(S.muni)); };

// ---------- yields ----------
export function yieldFor(c, p, T, end = 1) { // price falls and flattens as yield rises, so Newton's steps from below never overshoot
  let y = -.02; for (let i = 0; i < 60; i++) { const e = Math.exp(-y * T), A = annuity(y, T), d = c * (Math.abs(y) < 1e-6 ? T * T / 2 : (A - T * e) / y) + T * end * e, z = (c * A + end * e - p) / d; y += z; if (Math.abs(z) < 1e-12) break; } return y;
}
export function worst(S, b, p = b.px) { // the lower of the yields to the call and to the end. to: the day it is reckoned to
  if (b.stop) return { y: null, to: b.mat, T: YL(S, b.mat), call: false }; const Tm = YL(S, b.mat), a = { y: yieldFor(b.cpn, p, Tm), to: b.mat, T: Tm, call: false }; if (!b.call) return a; const T = Math.max(YL(S, b.call), .1), c = { y: yieldFor(b.cpn, p, T), to: Math.max(b.call, S.day), T, call: true }; return b.esc || c.y < a.y ? c : a;
}
// What is left after his tax, a year, bought at p and held to that day; and what a taxed bond would have to pay to leave as much.
export function afterTax(S, b, p = b.px) {
  const w = worst(S, b, p); if (w.y == null) return { ...w, net: null, tey: null }; const disc = Math.max(0, 1 - p), ord = disc >= .0025 * Math.floor(YL(S, b.mat)), rate = ord || w.T < 1 ? PTAX.ord : PTAX.lt, c = b.tx ? b.cpn * (1 - PTAX.ord) : b.cpn, end = 1 - rate * disc + (b.tx && p > 1 ? PTAX.lt * (p - 1) : 0), net = disc || b.tx ? yieldFor(c, p, w.T, end) : w.y;
  return { ...w, net, tey: net / (1 - PTAX.ord), ord: disc > 0 && ord };
}
export const duration = (b) => { if (b.stop || !b.T) return 0; const y = Math.max(b.y, 1e-4), T = b.T, e = Math.exp(-y * T), A = (1 - e) / y; return (b.cpn * (A - T * e) / y + T * e) / Math.max(flat(b.cpn, y, T), .05); };

// ---------- the dealer ----------
const waits = (S, b) => { const c = b.stop && c9.caseOf(S, b.is); return !!c && c9.asking(c) && !!c.est[b.pl]?.ask; };
const tally = (S, b) => (b.tb ? b.tb * (waits(S, b) ? 1 : Math.pow(.97, S.day - b.td)) : 0); // what he has bought less what he has sold lately, $m of face, forgotten at 3% a day. Not while an offer is open: whoever has not sold then is waiting for its answer
export const recount = (S, b) => { if (b.tb) { b.tb = tally(S, b); b.td = S.day; } }; // on the day that changes, so that nothing jumps
const shove = (z, n) => .06 * (Math.max(0, z + n) ** 2 - Math.max(0, z) ** 2); // what n more costs him past the mark, times the size of the issue: a function of the tally alone, so forty slices pay what one order does. Coming back the other way is not rewarded
export function halfSpread(S, b, face) { const M = S.muni, s = grade(M.is[b.is], b), n = Math.abs(face); return clamp((.0015 + .001 * Math.min(b.T || YL(S, b.mat), 30) / 10 + .03 * (1 - Math.min(b.px, 1)) + (n < .1 ? .0125 : n < 1 ? .004 : 0) + (s >= RATED ? .004 : 0)) * (1 + Math.min(2, Math.max(0, M.rho) / .0025)), .0015, .04); }
export function onOffer(S, b) { const M = S.muni, k = b.stop ? .30 : M.rho > .0025 ? .15 : .10, fund = sum(Object.keys(b.h).filter((h) => h[0] === 'F'), (h) => b.h[h]); return Math.max(0, Math.min(k * b.f - Math.max(0, tally(S, b)), .85 * (b.h.ST || 0) + .5 * fund)); }
export const held = (S, b) => S.ents.P.port.muni?.[b.id]?.q || 0;
export function muniReq(S, b, more = 0) { // what the broker wants held against it
  const x = S.muni.is[b.is], s = grade(x, b); if (b.stop || s >= 17) return 1; const r = s < RATED ? .12 + .0065 * duration(b) : s < 13.5 ? .35 : .60, q = (b.h.P || 0) + more; return Math.min(1, r * clamp(Math.sqrt(S.mac.cr), 1, 1.7) * (q > .1 * b.f ? 1.5 : 1));
}
H.muniReq = muniReq;
export const reqToBuy = (S, b) => clamp(1.25 * muniReq(S, b), .25, 1);
// Every number the ticket shows, and the refusal if there is one. Pure. face: signed, $m.
export function previewMuni(S, { b: id, face, as = 'P', broker } = {}) {
  const M = S.muni, b = typeof id === 'string' && M && Object.hasOwn(M.bd, id) ? M.bd[id] : null, no = (msg) => ({ ...out, ok: false, msg }); let out = {}; if (!b) return no('No such bond.');
  const x = M.is[b.is], I = ISSUER[b.is], have = held(S, b), avail = onOffer(S, b); out = { b: id, have, avail, bp: 0, face: 0 };
  if (as !== 'P') return no(isCo(S, as) ? 'The board’s policy for idle cash is bills. At a 25% rate an exempt bond pays it less than a Treasury does.' : 'These are held by people who pay tax, and you are the only one here.');
  if (typeof face !== 'number' || !isFinite(face) || !face) return no('State a face amount.'); const side = Math.sign(face), n = Math.abs(face), z = tally(S, b);
  if (side < 0 && n > have * (1 + 1e-9) + 1e-9) return { ...no(have > 0 ? `You hold ${money(have)}. Nobody lends these to be sold short.` : 'You do not own any, and nobody lends these to be sold short.'), face };
  if (n < .005 && !(side < 0 && n >= have - 1e-9)) return { ...no('They come in pieces of $5,000.'), face };
  const f = side < 0 ? Math.min(n, have) : n, half = halfSpread(S, b, f), slip = shove(side > 0 ? z : -z, f) / f / b.f, avg = b.px * (1 + side * (half + slip)), cost = side * f * avg, bp = buyingPower(S, 'P', b), W = afterTax(S, b, avg), tsy = yld(S, W.T), cls = bondsOf(M, b.is).filter((k) => k.pl === b.pl), cf = sum(cls, (k) => k.f), mine = sum(cls, (k) => held(S, k));
  out = { ...out, face: side * f, avg, cost, half, slip, bp, y: W.y, to: W.to, call: W.call, net: W.net, tey: W.tey, tsy, tsyNet: tsy * (1 - PTAX.ord), req: muniReq(S, b, side * f), share0: mine / cf, share1: (mine + side * f) / cf, cls: cf, lock: M.lock[b.is] || null, est: b.stop ? expects(M, b) : null };
  if (side > 0) { const e = S.ents.P, prem = Math.max(0, avg - 1); out.tax = prem > 0 ? { premium: prem * f, a: b.tx ? 0 : prem * f / Math.max(YL(S, b.call > S.day ? b.call : b.mat), 1), lost: !b.tx } : { discount: (1 - avg) * f, ord: W.ord ?? 1 - avg >= .0025 * Math.floor(YL(S, b.mat)) }; const loan = Math.max(0, cost - e.cash), ex = exempts(S) + (b.tx ? 0 : f * b.px); out.loan = loan; out.dis = loan > 0 ? Math.min(1, ex / loan) : 0; }
  else { const p = S.ents.P.port.muni[id], t = muniGain(S, b, p, f, avg); out.tax = { gain: t.gain, ord: t.ord, cap: t.cap, long: S.day - p.day >= DAYS_YR, due: Math.max(0, t.ord * PTAX.ord + t.cap * (S.day - p.day >= DAYS_YR ? PTAX.lt : PTAX.st)) }; }
  if (out.lock && out.lock.till > S.day && !broker) return no(out.lock.why); if (b.stub && side > 0) return no('The few of these that are left are held by people waiting to be bought out.'); if (side > 0 && f > avail + 1e-9) return no(avail > .01 ? `Dealers can find ${money(avail)} of this today. More comes loose as holders hear that there is a buyer.` : 'Nobody is offering any more of this for the moment.');
  if (side > 0 && cost > bp + 1e-6) return no(`Not enough buying power: need ${money(cost)}, have ${money(bp)}.`); return { ...out, ok: true, msg: '' };
}
export const expects = (M, b) => { const c = M.cases.find((k) => k.is === b.is), e = c?.est[b.pl]?.est; return e == null ? null : c9.worth(c, b.pl, e); }; // what counsel thinks a class that is not being paid will get
export const exempts = (S) => { const P = S.ents.P.port.muni; let v = 0; for (const k in P) { const b = S.muni?.bd[k]; if (b && !b.tx) v += P[k].q * b.px; } return v; };
export function tradeMuni(S, a) {
  const p = previewMuni(S, a); if (!p.ok) return { ok: false, msg: p.msg }; const M = S.muni, b = M.bd[a.b], I = ISSUER[b.is], f = Math.abs(p.face), z = tally(S, b);
  if (p.face > 0) { const src = Object.keys(b.h).filter((k) => k === 'ST' || k[0] === 'F').sort((i, j) => (i === 'ST' ? -1 : j === 'ST' ? 1 : b.h[j] - b.h[i])); let left = f; for (const k of src) { const t = Math.min(left, b.h[k] * (k === 'ST' ? .85 : .5)); if (t > 0) { moveMuni(S, k, 'P', b, t, p.avg); left -= t; } if (left < 1e-9) break; } } else moveMuni(S, 'P', 'ST', b, f, p.avg);
  cash(S, 'P', -p.cost, 'trade'); b.tb = z + p.face; b.td = S.day; c9.heed(S, b); M.tr.push({ d: S.day, b: b.id, is: b.is, f: p.face, px: p.avg }); const y = p.y == null ? '' : `, to yield ${pct(p.y, 2)}${p.call ? ` to the call in ${dateOf(S, p.to).getUTCFullYear()}` : ''}${b.tx ? '' : `, worth ${pct(p.tey, 2)} to somebody taxed as you are`}`;
  return { ok: true, q: p.face, avg: p.avg, cost: p.cost, msg: p.face > 0 ? `Bought ${money(f)} of ${bondName(S, b)} at ${cents2(p.avg)}${y}.` : `Sold ${money(f)} of ${bondName(S, b)} at ${cents2(p.avg)}, for ${money(-p.cost)}. ${Math.abs(p.tax.gain) < .0005 ? 'No gain and no loss.' : p.tax.gain > 0 ? `A gain of ${money(p.tax.gain)}${p.tax.ord > .0005 ? `, ${p.tax.ord > p.tax.gain * .995 ? 'all' : money(p.tax.ord)} of it taxed as income` : ''}.` : `A loss of ${money(-p.tax.gain)}.`}` };
}
export const cents2 = (p) => (p * 100).toFixed(2);
H.sellMuni = (S, id, q) => tradeMuni(S, { b: id, face: -Math.min(q, S.ents.P.port.muni?.[id]?.q || 0), broker: 1 });

export default { daily, yearly, actions: { 'muni.trade': { run: (S, { broker, ...a }) => tradeMuni(S, a) }, ...c9.actions } };
