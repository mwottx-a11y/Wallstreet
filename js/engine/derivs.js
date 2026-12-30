// The derivatives desk: options, futures and swaps, with the margin that keeps them honest.
//
// Nothing here has its own theory of value. Equity vol is the model's asset vol levered through the
// same equity-as-an-option used to price the shares; default swaps read the same hazard, recovery and
// toll as the bonds; the interest-rate swap discounts on the Treasury curve; commodity vol is the exact
// average of the one-factor futures curve. So a hedge hedges, and a relative-value trade is one.
//
// Money in $mm. An option's premium is contracts x mult x px / 1e6.
import { CMD, CMD_IDS, IND } from '../data/industries.js';
import { clamp, sig, sum, hash, chance, ncdf, npdf, money, pct, num, px as fpx, bps, cents, fmtMY, fmtDate, DAYS_QTR, DAYS_YR } from './util.js';
import { H } from './hooks.js';
import { news, inbox } from './news.js';
import { ent, isCo, cash, realize, uid, root, nameOf, moveShares, pos, publicFloat, refreshControl, debtsOf, totalDebt, groupOf, groupStake } from './ledger.js';
import { yld, disc, annuity, swapRate, marketEV, assetVol, portMV, equityValue, setDerivMV, defaultEV, waterfall, capital, isIG, toll, unbooked, assetBeta, lasting, AHEAD } from './valuation.js';
import { futPx, lasts, settles, nerve, swing, vixOf, STIR } from './macro.js';
import { account, meet, traded, held as inHand, unlifted, undone, since0, nudge, untold, gone, quoteEq, impact, eqReq, COMM, LAST, TAPE, ownBid } from './market.js';
import { OUTLOOK } from './company.js';
import * as legal from './legal.js';
import * as deals from './deals.js';
import { bump } from './career.js';
import { noteCost, tenderLock } from './trade.js';
import { defaultState } from './ch11.js';
import { trialMove } from './events.js';

const MM = 1e6, VCAP = 6.25, IDX_DIV = .02, TICKET = .65e-6; // $mm per contract, commission. VCAP: a variance swap pays on no more than 2.5 times its strike, squared
const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
export const numOf = (x) => (typeof x === 'number' ? x : typeof x === 'string' && x.trim() ? Number(x) : NaN);
const yrs = (S, day) => Math.max(0, day - S.day) / DAYS_YR;
const no = (msg, more) => ({ ok: false, msg, ...more });
const flow = (S, eid, amt) => cash(S, eid, amt, isCo(S, eid) ? 'inv' : 'trade');
const mine = (S, eid) => eid === 'P' || root(S, eid) === 'P';
const jot = (S, eid, t) => { if (mine(S, eid)) S.log.push({ d: S.day, t }); };
const cnt = (n) => `${num(Math.abs(n))} contract${Math.abs(n) === 1 ? '' : 's'}`;
const live = (e) => e.port.opt.length + e.port.fut.length + e.port.swp.length > 0;
function books(S) { const out = []; for (const k in S.ents) if (live(S.ents[k])) out.push([k, S.ents[k]]); for (const k of S.order) if (live(S.cos[k])) out.push([k, S.cos[k]]); return out; }
const clan = (S, eid) => { const r = root(S, eid); return [r, ...groupOf(S, r).filter((k) => k !== r)].map((k) => ent(S, k)).filter(Boolean); };
const heat = (S, eid, amt, why) => { if (amt > 0) legal.addHeat?.(S, root(S, eid), amt, why); };
// A bidder may not cash in the jump its own offer caused. barred() is the refusal; bidMark() is the price used when a
// contract that gains from the jump comes due in the meantime (a call or a swap it owns, a put it wrote): the market before the offer, if that is lower.
const barred = (S, eid, coId, what) => (ownBid(S, eid, coId) ? no(`Your own offer for ${S.cos[coId].name} is open, and ${what} would be selling into the price it made. Withdraw it first, or wait for somebody to bid more.`) : null);
// preBid(): the same on the day the bid closes. d: the bid, announced or not. Whatever gains from it is settled at the price before it, for the bidder and every company in his group. The public gets the offer.
const preBid = (S, eid, co, d, px) => (d && root(S, eid) === d.root ? Math.min(px, unlifted(S, eid, co, 1, d.p0 || px, S.day - d.d0)) : px);
const bidMark = (S, eid, co) => { const on = S.deals.filter((d) => d.tgt === co.id && d.kind !== 'proxy'), g = root(S, eid); return preBid(S, eid, co, ownBid(S, eid, co.id) || (on.some((d) => d.root !== g && d.announced !== false) ? null : on.find((d) => d.root === g)), co.px); };
export function bidSays(S, eid, coId) { // for the tickets: what an open bid of the group's own does to its contracts. null if there is none, or if somebody has topped it
  const co = S.cos[coId], m = co && bidMark(S, eid, co); return !co || !(m < co.px) || unlifted(S, eid, co, 1) <= m ? null : `Your own offer for ${co.name} is open. Whatever gains from it, a call or a long swap you own or a put you have written, settles at no more than ${fpx(m)}, the price before the offer, whether it runs out first or the offer closes.`;
}
// Nor does a contract settle in cash at a price the group has traded up (or down, for a bet on a fall) since it was opened. side: 1 if it gains when the shares rise.
// a0: what his decisions had put into the price when it was opened (market.js undone).
const cashMark = (S, eid, co, side, a0) => (side > 0 ? Math.min(bidMark(S, eid, co), unlifted(S, eid, co, 1)) : unlifted(S, eid, co, -1)) * Math.exp(-undone(S, eid, co, side, a0));
const markWhy = (S, eid, co, side, a0) => (undone(S, eid, co, side, a0) ? 'the price without what you have lately had the company do' : side > 0 && bidMark(S, eid, co) <= unlifted(S, eid, co, 1) ? `the price before your own offer for ${co.name}` : `the price without the group's own recent ${side > 0 ? 'buying' : 'selling'}`);
const priced = (S, co, px) => ({ ...S, cos: { ...S.cos, [co.id]: { ...co, px } } }); // the same world with one price changed, for the option model
// Taken as a bid closes and before anything moves. px: what the bidder's own contracts that gain from it settle at. owed: what the options he has written are worth with no bid, since he is not let off the time they had to run
H.bidMarks = (S, d) => {
  const co = S.cos[d.tgt], p0 = unlifted(S, d.root, co, 1, d.p0 || co.px, S.day - d.d0), px = (a0) => p0 * Math.exp(-undone(S, d.root, co, 1, a0) / LAST ** (S.day - d.d0)), owed = {};
  for (const e of clan(S, d.root)) for (const o of e.port.opt) if (o.und.t === 'eq' && o.und.id === co.id && o.q < 0) owed[o.id] = optPx({ ...priced(S, { ...co, deal: null }, Math.min(px(o.a0), d.px || p0)), deals: [] }, o); return { px, owed };
};
H.before = (S) => { const f = {}; for (const id of S.order) { const c = S.cos[id]; if (c.status === 'public') f[id] = untold(S, c); } return { f, w: clan(S, 'P').flatMap((e) => e.port.swp.filter((w) => w.kind === 'cds' && root(S, w.co) === 'P').map((w) => [w, swpMV(S, w)])) }; };
H.after = (S, was) => {
  for (const id in was.f) { const c = S.cos[id]; if (c?.status === 'public') nudge(S, c, untold(S, c) - was.f[id]); }
  for (const [w, mv] of was.w) { const x = S.cos[w.co]?.status === 'ch11' ? 0 : swpMV(S, w) - mv; if (x > .001) w.own = { x: ownMV(S, w) + x, T: yrs(S, w.exp) }; } // protection on a company he runs is not paid for what he does to its credit
};
// What protection has made, less what the holder did to the company himself, which it does not pay: for legal.js, which judges it by that and not by the premium.
export const cdsGain = (S, w) => { const x = clan(S, 'P').flatMap((e) => e.port.swp).find((y) => y.id === w.id) || w; return swpMV(S, { ...w, acc: 0 }) - ownMV(S, x); };
const ownMV = (S, w) => (w.own ? w.own.x * Math.min(1, yrs(S, w.exp) / w.own.T) : 0);
// Rule 14e-5: from the announcement until its offer expires, a bidder may buy the shares only through the offer, and an option on them counts as
// the shares. Paragraph (b)(1) lets it exercise options it already owned. A swap is an arrangement with a bank that buys the stock.
const tendering = (S, eid, coId, why) => (tenderLock(S, eid, S.cos[coId]) ? no(`Your tender offer for ${S.cos[coId].name} is open. Until it expires you may buy the shares only through it, and ${why} (Rule 14e-5).`) : null);
const lateOption = (S, eid, o) => { const d = o.q > 0 && S.deals.find((x) => x.kind === 'tender' && x.tgt === o.und.id && x.announced && x.stage === 'open' && x.root === root(S, eid)); return d && o.day > d.d0 ? tendering(S, eid, o.und.id, 'these options were bought after you announced it, so they cannot be exercised either') : null; };
// Shares delivered under a contract are shares acquired: the antitrust filing comes first here too, and a standstill he has signed holds. {hsr, msg} or null.
const antitrust = (S, eid, co, q) => { const pact = deals.pactBar(S, eid, co, q + Math.min(0, pos(S, eid, co.id))); if (pact) return pact; const h = deals.previewHsr(S, eid, co, q + Math.min(0, pos(S, eid, co.id))); return h.held ? { hsr: h, ...no(h.now > h.held * 1e-6 ? `${h.text} Take delivery in two parts, or file first.` : h.text) } : null; };
const inside = (S, eid, coId, amt, side, o) => { if (mine(S, eid)) legal.insiderCheck?.(S, eid, coId, Math.abs(amt), side > 0 ? 'buy' : 'sell', o); }, knew = (S, eid, coId) => (mine(S, eid) ? { pre: legal.insiderView(S, eid, coId) } : null); // knew: before the shares move, because control that comes with a trade tells him nothing in time for it
// Index and commodity contracts are section 1256 property: 60% long-term, 40% short-term, however
// briefly held. Companies fold everything into pre-tax income.
const tax1256 = (S, eid, g) => { if (isCo(S, eid)) realize(S, eid, g); else { realize(S, eid, g * .6, DAYS_YR); realize(S, eid, g * .4, 0); } };
const taxOpt = (S, eid, und, g, held) => (und.t === 'eq' ? realize(S, eid, g, held) : tax1256(S, eid, g));

// ---------- the calendar ----------
// Everything listed expires on a Friday: weeks 4, 8 and 13 of each quarter.
const ROLL = [19, 39, 64];
function monthEnds(S, n) { const out = []; for (let b = S.day - S.day % DAYS_QTR; out.length < n; b += DAYS_QTR) for (const r of ROLL) if (b + r > S.day && out.length < n) out.push(b + r); return out; }
function qtrEnds(S, n) { const out = []; for (let d = S.day - S.day % DAYS_QTR + 64; out.length < n; d += DAYS_QTR) if (d > S.day) out.push(d); return out; }
const merge = (a, b) => [...new Set([...a, ...b])].sort((x, y) => x - y);
export const expiries = (S) => merge(monthEnds(S, 3), qtrEnds(S, 8)); // option expiry days, about two years out
export const futExps = (S) => merge(monthEnds(S, 2), qtrEnds(S, 6));

// ---------- underlyings ----------
export function undOf(S, u) { // canonical {t,id}; accepts a bare ticker, commodity id or 'idx'. null if unknown
  if (typeof u === 'string') u = has(S.cos, u) ? { t: 'eq', id: u } : has(S.cmd, u) ? { t: 'cmd', id: u } : /^(idx|index)$/i.test(u) ? { t: 'idx' } : null;
  if (!u) return null;
  if (u.t === 'idx') return { t: 'idx' };
  if (u.t === 'eq' && has(S.cos, u.id)) return { t: 'eq', id: u.id };
  return u.t === 'cmd' && has(S.cmd, u.id) ? { t: 'cmd', id: u.id } : null;
}
const keyOf = (u) => u.t + ':' + (u.id || '');
export const undName = (S, u) => (u.t === 'eq' ? S.cos[u.id].name : u.t === 'cmd' ? CMD[u.id].name : 'the index');
export const multOf = (u) => (u.t === 'cmd' ? CMD[u.id].size : 100);
export const futMark = (S, c, exp) => (typeof c === 'object' ? futMark(S, c.c, c.exp) : futPx(S, c, yrs(S, exp))); // (S, 'CL', exp) or (S, position)
export const spotOf = (S, u, exp = S.day) => (u.t === 'eq' ? S.cos[u.id].px : u.t === 'idx' ? S.idx : futMark(S, u.id, exp));
function env(S, u, T) { // s, rate, cost of carry, and whether early exercise is allowed
  const r = yld(S, T);
  if (u.t === 'idx') return { s: S.idx, r, b: r - IDX_DIV, amer: false };
  if (u.t === 'cmd') return { s: futPx(S, u.id, T), r, b: 0, amer: true };
  const co = S.cos[u.id], q = co.status === 'ch11' ? 0 : clamp(co.div / Math.max(co.px, .01), 0, .25);
  return { s: co.px, r, b: r - q, amer: true };
}
export const optLabel = (S, o) => `${o.und.t === 'idx' ? 'Index' : undName(S, o.und)} ${fmtMY(S, o.exp)} ${o.und.t === 'idx' ? num(o.k) : fpx(o.k)} ${o.cp === 'C' ? 'call' : 'put'}`;

// ---------- the volatility surface ----------
// What moves a share, added up from what moves the business (macro.js, market.js, company.js) and geared by the debt: the market, its trade, the mood about it, news of its growth, long rates, what it buys or
// sells, and four sets of results a year. The first three come and go with m.vix and the rest do not. eqParts() reads them off the company, eqStir() is the volatility they make over T years from a given m.vix.
const PAID = 1.075; // over the sum of the parts: half of it for accidents, which are not among them, and half for whoever is short
export function eqParts(S, co) {
  const D = totalDebt(S, co), EV = marketEV(S, co), av = assetVol(S, co), V = Math.max(EV + co.cash + unbooked(S, co) + portMV(S, co) - (co.otherL || 0), .02 * EV), E = Math.max(equityValue(V, D, av), V * .0015), sT = av * Math.sqrt(3), d1 = D > 0 ? Math.log(V / D) / sT + sT / 2 : 9, gear = clamp(ncdf(d1) * EV / E, .3, 7);
  const w = co.segs.map((s) => s.rev * IND[s.ind].mgn * IND[s.ind].mult), W = sum(w) || 1, ind = {}, cmd = {}; let news = 0, rs = 0, mix = 0, hhi = 0, vol = 0;
  co.segs.forEach((s, i) => { const I = IND[s.ind], x = w[i] / W; ind[s.ind] = (ind[s.ind] || 0) + x; news += (x * 2.6 * OUTLOOK.sd * I.vol) ** 2; rs += x * I.rs; hhi += x * x; vol += x * I.vol; for (const c in I.cmd) cmd[c] = (cmd[c] || 0) + x * I.cmd[c] / I.mgn * CMD[c].vol * AHEAD.now * lasting(c); }); for (const k in ind) mix += (.1 * ind[k]) ** 2;
  return { gear, lev: clamp(D / V, 0, 1.2), mkt: 1.1 * (.115 * assetBeta(co)) ** 2, mood: mix + (TAPE.sent * IND[co.ind].vol) ** 2, rest: news + (.0074 * rs) ** 2 + sum(Object.values(cmd), (x) => x * x), flow: DAYS_YR * (TAPE.flow * (co.small ? TAPE.thin : 1)) ** 2,
    res: gear * .25 * (.125 + .26 * vol) * hhi ** .2 }; // res: how far a set of results moves the shares (log), as the prices of straddles have to have it
}
export const eqStir = (p, vix, T) => { const n = nerve(vix, T) / .0289; return PAID * Math.sqrt(Math.max(.01, p.gear ** 2 * (p.mkt * n + p.mood * Math.sqrt(n) + p.rest) + p.flow + 4 * p.res ** 2)) * (1 - .06 * (1 - Math.exp(-T))); }; // what strays comes back a little, so a long option is on slightly less
// A stock with a signed deal trades on the spread: most of the vol goes, what is left is break risk.
function dealVol(S, co, atm, T) {
  const d = co.deal && S.deals.find((x) => x.id === co.deal && x.kind !== 'proxy' && x.announced !== false); if (!d) return null; // an unannounced approach must not show up in the options
  const odds = d.odds > 0 && d.odds <= 1 ? d.odds : .75, A = d.stock && has(S.cos, d.stock.co) ? S.cos[d.stock.co] : null, val = A ? (d.cash || 0) + (d.stock.ratio || 0) * A.px : d.px || co.px;
  const gap = clamp(Math.abs(val / Math.max(co.px, .01) - 1), 0, .6), own = Math.max(.07, 1.1 * gap / Math.sqrt(Math.max(T, .12))), tied = A ? eqStir(eqParts(S, A), S.mac.vix, T) * .9 : 0, w = .92 * odds;
  return { atm: Math.min(atm, atm * (1 - w) + Math.hypot(own, tied) * w), skew: .16 * w };
}
// Results land on a known day, and an option that lives through it carries that move (eqParts res) while one that does not is cheaper by as much, so over a whole year it comes out the same. dated(): what the
// calendar does to the vol of an option with T years to run, seen from `day`: 1 if it holds its fair share of results, more if they are close, a little less if there are none before it expires.
const PIN = (S, co) => co.status !== 'public' || co.deal && S.deals.some((x) => x.id === co.deal && x.kind !== 'proxy' && x.announced !== false); // on a stock with a price agreed for it the results hardly matter
export function dated(S, co, T, day = S.day, p = null) {
  if (PIN(S, co)) return 1; p ||= eqParts(S, co); const t = Math.max(T, 1 / DAYS_YR), q = (p.res / eqStir(p, S.mac.vix, t)) ** 2, seen = (d) => Math.floor((d - co.rd) / DAYS_QTR), n = seen(day + Math.round(t * DAYS_YR)) - seen(day); return Math.sqrt(Math.max(.1, 1 - 4 * q) + n * q / t);
}
// A drug trial reports on a day that is printed in the paper, and an option that lives through it carries the jump: how far it usually is (events.js, trialMove), never which way.
export const trialDue = (S, co) => { const t = S.flags.evt?.trials?.[co.id]; return t && t.due > S.day && !PIN(S, co) ? t.due : null; };
// It is one way or the other and seldom nothing, so the far strikes are worth less than a bell curve of the same width would make them: verdict() prices six results and reads the volatility back off the answer.
const FATE = [.62, 1, 1.38], DEAR = 1.05; // small, usual and large studies; and what the desk adds
export const trialJump = (S, co, p = eqParts(S, co)) => Math.min(.8, DEAR * trialMove(co) * p.gear);
const otm = (F, K, w) => { const d = Math.log(F / K) / w + w / 2; return F * ncdf(d) - K * ncdf(d - w); };
function verdict(F, K, T, v, m) { // v: the vol without the trial. m: how far it usually moves the shares
  const w = v * Math.sqrt(T), X = FATE.flatMap((x) => [Math.exp(m * x), Math.exp(-m * x)]), n = sum(X, (x) => x) / X.length, put = K < F ? K - F : 0; let c = 0; for (const x of X) c += otm(F * x / n, K, w) / X.length;
  let lo = w, hi = w + 2.4 * m + .02; for (let i = 0; i < 26; i++) { const q = (lo + hi) / 2; if (otm(F, K, q) + put < c + put) lo = q; else hi = q; } return (lo + hi) / 2 / Math.sqrt(T);
}
export function surface(S, u, T, day = S.day) { // at-the-money-forward vol, skew and smile for one expiry. day: when it is looked at, if not today. base: the vol without the calendar. ordinary: what is left for a day without results
  const t = Math.max(T, 1 / DAYS_YR), e = env(S, u, t), F = e.s * Math.exp(e.b * t);
  if (u.t === 'idx') return { ...e, F, atm: swing(S.mac.vix, t) + STIR.over, skew: .115, smile: .02 };
  if (u.t === 'cmd') return { ...e, F, atm: CMD[u.id].vol * settles(u.id, t) * 1.05, skew: { Energy: .035, Metals: .025, Grains: -.045, Softs: -.04 }[CMD[u.id].grp] ?? .01, smile: .022 }; // how nervous shares are has nothing to do with it
  const co = S.cos[u.id], v = eqParts(S, co), atm = eqStir(v, S.mac.vix, t), d = dealVol(S, co, atm, t);
  const x = dated(S, co, t, day, v), pin = PIN(S, co), j = v.res, due = trialDue(S, co), tj = due > day && due <= day + Math.round(t * DAYS_YR) ? trialJump(S, co, v) : 0; const quiet = clamp((d ? d.atm : atm) * x, .06, 2.5); return { ...e, F, trial: tj, quiet, atm: tj ? verdict(F, F, t, quiet, tj) : quiet, base: d ? d.atm : atm, ordinary: pin ? (d ? d.atm : atm) : atm * Math.sqrt(Math.max(.1, 1 - 4 * (j / atm) ** 2)), jump: pin ? 0 : j, skew: .035 + .13 * v.lev + (d?.skew || 0), smile: .018 };
}
export const calmVol = (S, und, K, T) => { const f = surface(S, undOf(S, und), T); return shape({ ...f, trial: 0, atm: f.quiet ?? f.atm }, K, T); }; // what is left of the vol the day after the trial
const shape = (f, K, T) => { // skew in units of standard deviations, so it steepens in strike as expiry nears
  const t = Math.max(T, 5 / DAYS_YR), v = f.trial ? f.quiet : f.atm, z = clamp(Math.log(Math.max(K, 1e-9) / f.F) / (v * Math.sqrt(t)), -3, 3), iv = clamp(v * (1 - f.skew * z + f.smile * z * z), .04, 3);
  return f.trial ? verdict(f.F, clamp(K, f.F * .05, f.F * 20), Math.max(T, 1 / DAYS_YR), iv, f.trial) : iv;
};
export function ivol(S, und, K, T, day = S.day) { const u = undOf(S, und); return u && K > 0 ? shape(surface(S, u, T, day), K, T) : null; }
export const atmVol = (S, und, T) => { const u = undOf(S, und); return u ? surface(S, u, T).atm : null; };

// ---------- option values ----------
function euro(cp, s, k, T, r, b, v) { // Black-Scholes-Merton with cost of carry; b = 0 is Black-76
  const F = s * Math.exp(b * T), sd = v * Math.sqrt(T), d1 = Math.log(F / k) / sd + sd / 2, d2 = d1 - sd, df = Math.exp(-r * T);
  return cp === 'C' ? df * (F * ncdf(d1) - k * ncdf(d2)) : df * (k * ncdf(-d2) - F * ncdf(-d1));
}
function amCall(s, T, r, b, v) { // Bjerksund-Stensland (1993) with strike 1: exercise at a flat boundary I
  const v2 = v * v, be = .5 - b / v2 + Math.sqrt((b / v2 - .5) ** 2 + 2 * r / v2), Bi = be / (be - 1), B0 = Math.max(1, r / (r - b)), sq = v * Math.sqrt(T);
  const I = B0 + (Bi - B0) * (1 - Math.exp(-(b * T + 2 * sq) * B0 / (Bi - B0))); if (s >= I) return s - 1;
  const phi = (g, h) => { const la = (-r + g * b + .5 * g * (g - 1) * v2) * T, d = -(Math.log(s / h) + (b + (g - .5) * v2) * T) / sq; return Math.exp(la) * s ** g * (ncdf(d) - (I / s) ** (2 * b / v2 + 2 * g - 1) * ncdf(d - 2 * Math.log(I / s) / sq)); };
  const al = (I - 1) * I ** -be;
  return al * s ** be - al * phi(be, I) + phi(1, I) - phi(1, 1) - phi(0, I) + phi(0, 1);
}
export const intrinsic = (cp, s, k) => Math.max(0, cp === 'C' ? s - k : k - s);
export function optVal(cp, s, k, T, r, b, v, amer = true) { // value per unit of the underlying
  const x = intrinsic(cp, s, k); if (T <= 0 || v <= 0) return x; if (k <= 0) return cp === 'C' ? Math.max(0, s - k) : 0; if (s <= 0) return cp === 'P' ? k : 0;
  const e = Math.max(0, euro(cp, s, k, T, r, b, v)); if (!amer) return e;
  // A put is a call on cash paid for in stock: swap spot and strike, r and the carry.
  const early = cp === 'C' ? (b < r - 1e-5 ? k * amCall(s / k, T, r, b, v) : 0) : r > 1e-5 ? s * amCall(k / s, T, r - b, -b, v) : 0;
  return Math.max(e, x, Number.isFinite(early) ? Math.min(early, cp === 'C' ? s : k) : 0);
}
// Per unit: delta, gamma, vega per vol point, theta per trading day, rho per 100 bp.
export function greeksOf(cp, s, k, T, r, b, v, amer = true, fut = false) {
  if (T <= 0) return { delta: cp === 'C' ? +(s > k) : -(s < k), gamma: 0, vega: 0, theta: 0, rho: 0 };
  const val = optVal(cp, s, k, T, r, b, v, amer), e = euro(cp, s, k, T, r, b, v);
  if (val - e > 1e-7 * k) { // early exercise matters: no closed form, so bump and reprice
    const f = (s1, T1 = T, v1 = v, dr = 0) => optVal(cp, s1, k, T1, r + dr, fut ? b : b + dr, v1, amer), h = s * .004, u = f(s + h), d = f(s - h);
    return { delta: (u - d) / (2 * h), gamma: (u - 2 * val + d) / (h * h), vega: f(s, T, v + .005) - f(s, T, v - .005), theta: f(s, Math.max(0, T - 1 / DAYS_YR)) - val, rho: f(s, T, v, .005) - f(s, T, v, -.005) };
  }
  const rt = Math.sqrt(T), d1 = (Math.log(s / k) + (b + v * v / 2) * T) / (v * rt), d2 = d1 - v * rt, eb = Math.exp((b - r) * T), df = Math.exp(-r * T), n1 = npdf(d1), c = cp === 'C' ? 1 : -1;
  return { delta: c * eb * ncdf(c * d1), gamma: eb * n1 / (s * v * rt), vega: s * eb * n1 * rt / 100, theta: (-s * eb * n1 * v / (2 * rt) - c * (b - r) * s * eb * ncdf(c * d1) - c * r * k * df * ncdf(c * d2)) / DAYS_YR, rho: fut ? -T * e / 100 : c * k * T * df * ncdf(c * d2) / 100 };
}

// ---------- corporate actions ----------
// Contracts follow the share through splits and special dividends. Neither has a hook, so the desk
// remembers each referenced company's share count, price and dividends paid, and infers them: only a
// split moves shares and price in inverse proportion. Reads are live, so nobody can trade the gap.
// A spin-off counts as a special dividend worth one new share (the parent reprices as it closes).
const NOADJ = { n: 1, div: 0, special: 0 };
function adj(S, coId) {
  const t = S.flags.otc?.[coId], co = S.cos[coId]; if (!t || !co) return NOADJ;
  const g = co.shares / t.sh, m = g >= 1 ? g : 1 / g, n = m > 1.4 && Math.abs(2 * m - Math.round(2 * m)) < 1e-4 && Math.abs(Math.log(co.px * g / t.px)) < .35 ? g : 1;
  const last = co.q.at(-1), closed = last && last.d > t.d, paid = (closed ? -last.div : 0) - (co.cf.div || 0), div = Math.max(0, paid - t.dv) / co.shares;
  const sp = Math.max(0, div - (closed ? co.div / 4 * 1.01 : 0)); let spun = 0;
  for (let i = S.order.length - 1; i >= 0; i--) { const N = S.cos[S.order[i]]; if (!(N.born >= t.d)) continue; if (N.parent === coId) spun += N.px; } // not in order of birth: a private company that joins the list is old and stands last
  return { n, div: div + spun, special: (sp > .02 * co.px ? sp : 0) + spun };
}
const track = (S, coId) => { const co = S.cos[coId], o = (S.flags.otc ||= {}); if (co) o[coId] = { d: S.day, sh: co.shares, px: co.px, dv: -(co.cf.div || 0), st: co.status, sh0: o[coId]?.st === 'ch11' ? o[coId].sh0 ?? co.shares : co.shares }; };
// o.sq: how much of the price its holder's own squeeze has added (log); o.sqx: the part of that still to unwind once the squeeze is over. Such a call is worth, settles at and sells for what
// it would without the squeeze, since everybody on the other side knows whose squeeze it is.
const terms = (S, o) => { if (o.und.t !== 'eq') return o.sq ? { ...o, k: o.k * Math.exp(o.sq), mult: o.mult * Math.exp(-o.sq) } : o; const a = adj(S, o.und.id); return a.n === 1 && !a.special ? o : { ...o, k: (o.k - a.special) / a.n, mult: o.mult * a.n }; };
function applyActions(S, paid = null) { // paid: a company that has just paid a special dividend, which counts as one however small it is. Otherwise twenty small ones would do what a large one may not
  if (H.lent === 'private') return; // a quiet company is being sold or wound up behind the scenes, with nobody else in the room (priv.js within). Nothing has happened to a listed share, and tidying up now would throw away what everybody's contracts have been adjusted for
  if (!books(S).length) { delete S.flags.otc; return; } const seen = new Set(), A = {}, get = (id) => { seen.add(id); return (A[id] ||= id === paid ? { ...adj(S, id), special: adj(S, id).div } : adj(S, id)); };
  for (const [eid, e] of books(S)) {
    for (const o of e.port.opt) if (o.und.t === 'eq') { const a = get(o.und.id); if (a.n === 1 && !a.special) continue; o.k = sig((o.k - a.special) / a.n, 8); if (a.n > 1 && Number.isInteger(+a.n.toFixed(4))) o.q *= Math.round(a.n); else o.mult *= a.n; o.avg /= a.n; }
    for (const w of e.port.swp) if (w.kind === 'trs') { const a = get(w.co); if (a.div) { const x = w.dir * w.q * a.div * a.n; flow(S, eid, x); realize(S, eid, x, 0); w.divs = (w.divs || 0) + x; } if (a.n !== 1) { w.q *= a.n; w.px0 /= a.n; } } // manufactured dividends pass through at once
  }
  for (const id of Object.keys(S.flags.otc || {})) if (!seen.has(id)) delete S.flags.otc[id];
  for (const id of seen) track(S, id);
}

// A rights issue below the market is part gift: holders of n shares after it are where holders of one were before. Those who hold a contract get no rights, so the contract is adjusted instead, or
// a controller could halve the price with a deep discount, lose nothing on his shares and collect on his puts.
H.onRights = (S, co, n) => {
  if (!(n > 1 + 1e-6)) return; for (const [, e] of books(S)) { for (const o of e.port.opt) if (o.und.t === 'eq' && o.und.id === co.id) { o.k = sig(o.k / n, 8); o.mult *= n; o.avg /= n; } for (const w of e.port.swp) if (w.kind === 'trs' && w.co === co.id) { w.q *= n; w.px0 /= n; } }
  if (S.flags.otc?.[co.id]) track(S, co.id);
};

// ---------- marks ----------
export function optPx(S, o0) { // mid value per unit
  const o = terms(S, o0), T = yrs(S, o.exp); if (o.und.t === 'eq' && !(S.cos[o.und.id]?.shares > 0)) return 0;
  if (T <= 0) return intrinsic(o.cp, spotOf(S, o.und), o.k);
  const f = surface(S, o.und, T); return optVal(o.cp, f.s, o.k, T, f.r, f.b, shape(f, o.k, T), f.amer);
}
export function greeks(S, o0) { // {px, iv, delta, gamma, vega, theta, rho} per unit; vol held at the strike
  const o = terms(S, { ...o0, und: undOf(S, o0.und) }), T = yrs(S, o.exp), f = surface(S, o.und, T), iv = shape(f, o.k, T);
  return { px: optPx(S, o0), iv, ...greeksOf(o.cp, f.s, o.k, T, f.r, f.b, iv, f.amer, o.und.t === 'cmd') };
}
export const optMV = (S, o) => { const t = terms(S, o); return o.q * t.mult * optPx(S, o) / MM; };

// ---------- the listed grid ----------
const nice = (x) => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m < 1.6 ? 1 : m < 3.6 ? 2.5 : m < 7.5 ? 5 : 10) * p; };
export function strikes(S, und, exp) {
  const u = undOf(S, und); if (!u) return []; const T = yrs(S, exp), f = surface(S, u, T), w = clamp(f.atm * Math.sqrt(T), .035, .95), lo = f.F * Math.exp(-1.9 * w), hi = f.F * Math.exp(2 * w), st = Math.max(nice((hi - lo) / 15), u.t === 'eq' ? .5 : 0), out = [];
  for (let n = Math.max(1, Math.ceil(lo / st - 1e-9)); n * st <= hi * 1.0001 && out.length < 40; n++) out.push(+(n * st).toPrecision(8));
  if (!out.length) out.push(+(Math.max(1, Math.round(f.F / st)) * st).toPrecision(8)); return out;
}
export function listed(S, u) { // null if the exchange lists new contracts, otherwise the reason it does not
  if (u.t !== 'eq') return null; const co = S.cos[u.id];
  if (co.status === 'ch11') return `${co.name} is in chapter 11. The exchange permits closing trades only.`;
  if (co.status !== 'public') return `${co.name} is not publicly traded, so nobody lists options on it.`;
  return co.px < 1 || co.px * co.shares < 120 ? `The exchange does not list options on anything as small as ${co.name}.` : null;
}
function openInt(S, u, k, T, f) { // contracts outstanding at this strike: a pure function of size, moneyness and tenor
  const z = Math.log(k / f.F) / (f.atm * Math.sqrt(Math.max(T, .02))), base = u.t === 'eq' ? publicFloat(S.cos[u.id]) * MM / 100 * .011 : u.t === 'cmd' ? CMD[u.id].oi * .07 : 90000;
  return Math.max(10, Math.round(base * Math.exp(-z * z / 2.4) / (1 + 1.6 * T) * (.75 + (hash(keyOf(u) + k) % 50) / 100)));
}
const halfSpread = (S, u, g, mid, s) => { // quoted in vol points, floored at half a tick and capped so wings stay tradeable
  const pts = u.t === 'idx' ? .3 : u.t === 'cmd' ? .6 : S.cos[u.id].small ? 2 : S.cos[u.id].px * S.cos[u.id].shares > 10000 ? .6 : 1.1, tick = u.t === 'cmd' ? s * .0002 : u.t === 'idx' ? .05 : .01;
  return Math.min(Math.max(tick, g.vega * pts), tick + mid * .3);
};
function side(S, u, cp, k, T, f) {
  const iv = shape(f, k, T), px = optVal(cp, f.s, k, T, f.r, f.b, iv, f.amer), g = greeksOf(cp, f.s, k, T, f.r, f.b, iv, f.amer, u.t === 'cmd'), hs = halfSpread(S, u, g, px, f.s);
  return { px, bid: Math.max(0, px - hs), ask: px + hs, iv, ...g, oi: openInt(S, u, k, T, f), itm: intrinsic(cp, f.s, k) > 0 };
}
export function chain(S, und, exp, eid = null) { // strikes held by eid are always shown, even if the grid has moved on
  const u = undOf(S, und); if (!u) return null; exp = expiries(S).includes(+exp) ? +exp : expiries(S)[0];
  const T = yrs(S, exp), f = surface(S, u, T), held = eid ? (ent(S, eid)?.port.opt || []).filter((o) => keyOf(o.und) === keyOf(u) && o.exp === exp) : [];
  const ks = [...new Set([...strikes(S, u, exp), ...held.map((o) => o.k)])].sort((a, b) => a - b);
  return { und: u, name: undName(S, u), exp, T, spot: f.s, fwd: f.F, atm: f.atm, r: f.r, carry: f.b, mult: multOf(u), amer: f.amer, closed: listed(S, u),
    rows: ks.map((k) => ({ k, C: side(S, u, 'C', k, T, f), P: side(S, u, 'P', k, T, f), qC: sum(held.filter((o) => o.k === k && o.cp === 'C'), (o) => o.q), qP: sum(held.filter((o) => o.k === k && o.cp === 'P'), (o) => o.q) })) };
}
export function volSurface(S, und) { // [{exp, T, atm, base, put25, call25, ks, ivs}] for the surface chart. base: without the results calendar
  const u = undOf(S, und); if (!u) return [];
  return expiries(S).map((exp) => { const T = yrs(S, exp), f = surface(S, u, T), sd = f.atm * Math.sqrt(T), at = (z) => shape(f, f.F * Math.exp(z * sd), T), ks = [-2.5, -2, -1.5, -1, -.5, 0, .5, 1, 1.5, 2].map((z) => f.F * Math.exp(z * sd)); return { exp, T, atm: f.atm, base: f.base ?? f.atm, put25: at(-.7), call25: at(.7), ks, ivs: ks.map((k) => shape(f, k, T)) }; });
}

// ---------- margin ----------
// Risk-based, by underlying: revalue options, futures and any covering shares across a scan of prices
// and vols, and require the worst loss. Spreads, collars and covered calls therefore cost what they risk.
const scanRange = (S, u) => { // the move we insist you survive: about ten days at 2.3 sigma for stocks, five for futures
  if (u.t === 'cmd') return clamp(CMD[u.id].vol * .27, .035, .25);
  return clamp(surface(S, u, .1).atm * .46, u.t === 'idx' ? .08 : .12, .75);
};
const SCAN = [[-1, 1], [-.66, 1], [-.33, 1], [0, 1], [.33, 1], [.66, 1], [1, 1], [-2.6, .35], [2.6, .35]]; // [move in ranges, weight]; the outer pair is the gap
function bookRisk(S, u, opts, futs, shares) { // {scan: worst loss, net: options' market value}
  const r = scanRange(S, u), L = opts.map((o0) => { const o = terms(S, o0), T = yrs(S, o.exp), f = surface(S, u, T), iv = shape(f, o.k, T); return { o, T, f, iv, n: o.q * o.mult / MM, p0: optVal(o.cp, f.s, o.k, T, f.r, f.b, iv, false) }; }), s0 = spotOf(S, u);
  const F = futs.map((f) => ({ v: f.q * f.mult / MM * futMark(S, f.c, f.exp), T: yrs(S, f.exp) })), vols = opts.length ? [.88, 1.18] : [1]; let scan = 0;
  for (const [m, w] of SCAN) for (const vb of vols) for (const near of u.t === 'cmd' ? [0, 1] : [0]) { // near: a commodity's curve moves at the front and hardly at the back, which is the risk in a spread between two months
    const at = (T) => Math.max(.02, 1 + m * r * (near ? lasts(u.id, T) : 1)), x = at(0); let d = 0;
    for (const l of L) { const s = l.f.s * at(l.T); d += l.n * (Math.max(optVal(l.o.cp, s, l.o.k, l.T, l.f.r, l.f.b, l.iv * vb, false), intrinsic(l.o.cp, s, l.o.k)) - Math.max(l.p0, intrinsic(l.o.cp, l.f.s, l.o.k))); }
    for (const f of F) d += f.v * (at(f.T) - 1);
    if (shares) d += Math.max(0, shares * s0 * (x - 1)); // shares can cover a short option; their own risk is margined as stock
    scan = Math.max(scan, -d * w);
  }
  let gross = 0, netF = 0, short = 0, net = 0; for (const f of F) { gross += Math.abs(f.v); netF += f.v; }
  for (const l of L) { if (l.n < 0) short -= l.n * l.f.s; net += l.n * l.p0; }
  return { scan: scan + (gross - Math.abs(netF)) * r * .12 + short * .004, net }; // calendar-spread and tail charges
}
export function swapIM(S, w) { // initial margin on one swap
  const T = Math.max(yrs(S, w.exp), .05);
  if (w.kind === 'irs') return w.n * .0075 * Math.min(T, 12) ** .85;
  if (w.kind === 'cds') { const co = S.cos[w.co], a = rpv(S, co, T), s = parCds(S, co, T); return w.dir > 0 ? w.n * clamp(.35 * s * a, .01, .25) : w.n * clamp(.025 + .7 * s * a, .03, 1 - recov(S, co) * .8); }
  if (w.kind === 'cdx') { const s = cdxSpread(S, T, w.names), k = w.names.length / w.n0; return w.n * k * (w.dir > 0 ? .012 : clamp(.02 + .5 * s * annuity(.08, T), .03, .4)); }
  if (w.kind === 'trs') { const co = S.cos[w.co]; return w.q * co.px * clamp(eqReq(S, co, w.dir * w.q) * .7, .2, .8); }
  return w.n * 100 * w.k * (w.dir > 0 ? .3 : w.im ?? .6) * Math.sqrt(clamp(yrs(S, w.exp) / ((w.exp - w.d0) / DAYS_YR), .15, 1)); // w.im: whoever sells variance posts what the contract can lose, since one bad day does it. Contracts from before that was so keep their terms
}
export function derivMargin(S, e) {
  const P = e?.port; if (!P || !(P.opt.length + P.fut.length + P.swp.length)) return 0;
  const co = isCo(S, e.id), B = {}; let m = 0; const at = (u) => (B[keyOf(u)] ||= { u, o: [], f: [] });
  for (const o of P.opt) if (o.und.t !== 'eq' || S.cos[o.und.id]?.shares > 0) at(o.und).o.push(o); for (const f of P.fut) at({ t: 'cmd', id: f.c }).f.push(f);
  for (const k in B) {
    const b = B[k], x = bookRisk(S, b.u, b.o, b.f, b.u.t === 'eq' ? P.eq[b.u.id]?.q || 0 : 0);
    m += co ? Math.max(0, x.scan - x.net) : Math.max(x.scan, x.net); // people: long premium has no loan value. companies: cash collateral for the worst case
  }
  for (const w of P.swp) m += swapIM(S, w) + (co ? Math.max(0, -swpMV(S, w)) : 0);
  return m;
}
export function derivMV(S, e) { // options and swaps at mid, plus futures variation not yet swept
  const P = e?.port; if (!P) return 0; let v = 0;
  for (const o of P.opt) v += optMV(S, o); for (const w of P.swp) v += swpMV(S, w);
  for (const f of P.fut) v += (futMark(S, f.c, f.exp) - f.last) * f.q * f.mult / MM;
  return v;
}
H.derivMV = derivMV; H.derivMargin = derivMargin; setDerivMV(derivMV); H.adjust = applyActions; // a split on a day on which shares were also sold or retired would not look like one
H.synthetic = (S, co) => sum(clan(S, 'P'), (e) => sum(e.port.swp.filter((w) => w.kind === 'trs' && w.co === co.id), (w) => w.dir * w.q * adj(S, co.id).n) + sum(e.port.opt.filter((o) => o.und.t === 'eq' && o.und.id === co.id), (o) => o.q * terms(S, o).mult * greeks(S, o).delta / MM)); // the player's group's stock by swap and by option, in shares
// Free collateral before and after a hypothetical change. port: replacement opt/fut/swp arrays.
function room(S, eid, port, dCash) {
  const e = ent(S, eid); if (e.kind === 'credit') return { before: 1e9, after: 1e9, m0: 0, m1: 0, ok: true };
  const x = { ...e, port: { ...e.port, ...port } }, m0 = derivMargin(S, e), m1 = derivMargin(S, x), co = isCo(S, eid);
  const before = co ? e.cash - m0 : account(S, eid).excess, after = co ? e.cash + dCash - m1 : before + dCash + derivMV(S, x) - derivMV(S, e) - (m1 - m0);
  return { before, after, m0, m1, ok: after >= -1e-9 };
}
const short = (S, eid, R) => (isCo(S, eid) ? `${nameOf(S, eid)} posts cash collateral, and would be ${money(-R.after)} short of it.` : `The margin desk says no: that would leave the account ${money(-R.after)} under requirement.`);

// ---------- options: quoting and trading ----------
const sameOpt = (o, l) => o.exp === l.exp && o.cp === l.cp && Math.abs(o.k - l.k) < 1e-6 * l.k && keyOf(o.und) === keyOf(l.und) && o.mult === l.mult;
const optLimit = (S, u) => (u.t === 'eq' ? publicFloat(S.cos[u.id]) * .25 : u.t === 'cmd' ? CMD[u.id].oi * .5 : 400000); // shares (mm) for stock, contracts otherwise
const optSize = (S, eid, u) => sum(clan(S, eid), (e) => sum(e.port.opt.filter((o) => keyOf(o.und) === keyOf(u)), (o) => Math.abs(o.q) * (u.t === 'eq' ? o.mult / MM : 1)));
// One leg, priced to trade now. leg: {und,cp,k,exp,q} or {id,q} for an existing position. Pure.
export function quoteOpt(S, eid, leg, run = {}) { // run: what earlier legs of the same ticket have taken from a stock, or done to a commodity
  const e = ent(S, eid); if (!e || !leg) return no('No such account.');
  let q = Math.trunc(numOf(leg.q)); const p = leg.id != null ? e.port.opt.find((o) => o.id === leg.id) : null; if (leg.id != null && !p) return no('You hold no such option.');
  const u = p ? p.und : undOf(S, leg.und); if (!u) return no('There is nothing by that name to write an option on.');
  const cp = p ? p.cp : leg.cp, k = p ? p.k : numOf(leg.k), exp = p ? p.exp : numOf(leg.exp), mult = p ? p.mult : multOf(u); if (cp !== 'C' && cp !== 'P') return no('It must be a call or a put.');
  if (!Number.isFinite(q) || q === 0) return no('Options trade in whole contracts, and at least one of them.'); if (!(k > 0) || !Number.isFinite(k)) return no('That is not a strike.');
  const l = { und: u, cp, k, exp, mult }, cur = p || e.port.opt.find((o) => sameOpt(o, l)), had = cur?.q || 0, closing = had !== 0 && Math.sign(q) !== Math.sign(had) && Math.abs(q) <= Math.abs(had);
  if (cur?.sq) l.sq = cur.sq;
  if (u.t === 'eq' && u.id === eid) return no('A company does not trade options on itself. That is what the treasurer is for.');
  if (u.t === 'eq' && q * (cp === 'C' ? 1 : -1) < 0) { const b = barred(S, eid, u.id, cp === 'C' ? 'selling a call' : 'buying a put'); if (b) return b; }
  if (!closing) {
    const tl = u.t === 'eq' && q * (cp === 'C' ? 1 : -1) > 0 && tendering(S, eid, u.id, cp === 'C' ? 'a call counts as the shares it buys' : 'a put you write is a promise to buy them'); if (tl) return tl;
    const why = listed(S, u); if (why) return no(why); if (u.t === 'cmd' && cornering(S, eid, u.id)) return no(`Nobody will make a price in ${CMD[u.id].name} options to the group that ${S.cmd[u.id].pos?.acc > 0 ? 'is cornering' : 'has just cornered'} ${CMD[u.id].name}.`); if (p) return no('Adjusted contracts can only be closed.');
    if (!expiries(S).includes(exp)) return no('That is not a listed expiry.');
    const ks = strikes(S, u, exp), hit = ks.find((x) => Math.abs(x - k) < 1e-6 * k); if (!hit && !cur) { const near = ks.reduce((a, b) => (Math.abs(b - k) < Math.abs(a - k) ? b : a)); return no(`No such strike is listed. The nearest is ${u.t === 'idx' ? num(near, 1) : fpx(near)}.`, { near }); }
    const lim = optLimit(S, u), use = optSize(S, eid, u) + Math.abs(q) * (u.t === 'eq' ? mult / MM : 1); if (use > lim) return no(u.t === 'eq' ? `Position limits: the group may control options on ${sig(lim, 3)}m ${S.cos[u.id].name} shares, a quarter of the float.` : `Position limits stop the group at ${num(lim)} contracts.`);
  }
  const acts = u.t === 'eq' && closing ? undone(S, eid, S.cos[u.id], (cp === 'C' ? 1 : -1) * Math.sign(had), cur.a0) : 0, Z = acts ? priced(S, S.cos[u.id], S.cos[u.id].px * Math.exp(-acts)) : S; // Z: the same, without what his own companies have lately done to the price in his favour
  const T = yrs(S, exp), t = terms(S, l), f = surface(Z, u, T), Q = side(Z, u, cp, t.k, T, f), n = Math.abs(q), d = Math.sign(q), dl = Math.abs(Q.delta);
  // Size moves vol; the dealer's delta hedge moves the underlying, and the bill comes to you.
  // An option that can be exercised this minute is never cheaper than trading the shares it stands for, however little of it is hedged today: that would be a side door out of a big position.
  let slip = Q.vega * 1.8 * (n / Q.oi) ** .6, im = 0, sh = 0, own = 0;
  if (u.t === 'eq') {
    const co = S.cos[u.id], up = cp === 'C' ? 1 : -1, k0 = u.id + d * up, x0 = run[k0] || 0, x = meet(S, co, sh = d * up * dl * n * t.mult / MM, eid, { done: x0, desk: closing }); im = x.im; own = x.own; run[k0] = x0 + Math.abs(sh); slip += dl * f.s * ((im + x.wait) * .45 + x.own);
    if (d > 0 && f.amer) slip = Math.max(slip, up * (quoteEq(S, co, up * n * t.mult / MM, eid, { done: x0 }).avg - t.k) - Q.ask);
  }
  const cur0 = cur && cur.und.t === 'cmd' ? cur : null, v1 = u.t === 'cmd' ? sizeAfter(cur0?.q || 0, cur0 ? optShare(S, cur0) : 0, q, (cp === 'C' ? 1 : -1) * dl / CMD[u.id].oi) : null, W = v1 == null ? null : walk(S, eid, u.id, v1 - (cur0 ? optShare(S, cur0) : 0), run); if (W) slip += dl * f.s * Math.abs(W.m);
  const px = Math.max(d > 0 ? .0001 : 0, (d > 0 ? Q.ask : Q.bid) + d * slip), fee = n * TICKET;
  const z = l.sq ? Math.exp(-l.sq) : 1; return { ...Q, ok: true, und: u, cp, k, exp, mult, T, q, id: p?.id, mid: Q.px * z, px: px * z, slip, hedge: W ? W.x : im * d * (cp === 'C' ? 1 : -1), ...(W ? { v: v1 } : { sh, own, acts, a0: u.t === 'eq' ? since0(S, S.cos[u.id], d * (cp === 'C' ? 1 : -1)) : 0 }), prem: q * px * t.mult / MM, fee, closing, label: optLabel(S, l), had, phys: !!leg.phys };
}
function postOpt(list, S, l) { // pure position update; returns [new list, realised gain or null, position]
  const out = list.map((o) => ({ ...o })); let p = l.id ? out.find((o) => o.id === l.id) : out.find((o) => sameOpt(o, l)), gain = null, held = 0;
  if (!p) out.push(p = { id: l.nid || 'new', und: l.und, cp: l.cp, k: l.k, exp: l.exp, q: 0, avg: 0, mult: l.mult, day: S.day, phys: !!l.phys });
  if (p.q === 0 || Math.sign(p.q) === Math.sign(l.q)) { const a = Math.abs(p.q), b = Math.abs(l.q); p.avg = (p.avg * a + l.px * b) / (a + b); p.day = (p.day * a + S.day * b) / (a + b); if (l.a0 || p.a0) p.a0 = ((p.a0 || 0) * a + (l.a0 || 0) * b) / (a + b); p.q += l.q; if (l.phys) p.phys = true; }
  else { const c = Math.min(Math.abs(l.q), Math.abs(p.q)) * Math.sign(l.q), rest = l.q - c; gain = -c * (l.px - p.avg) * p.mult / MM; held = p.q > 0 ? S.day - p.day : 0; p.q += c; if (rest) Object.assign(p, { q: rest, avg: l.px, day: S.day, a0: l.a0 || 0 }); }
  if (l.v != null) p.v = l.v; return [out.filter((o) => o.q !== 0), gain, held, p];
}
// The dealer buys or sells dq shares, and the price moves by x (log). It is the group's trading all the same, and goes on the same tally.
const hedgeStock = (S, eid, co, dq, x, Q) => { co.flow += x; co.px = Math.max(.01, co.px * Math.exp(x)); traded(S, co, dq, x, eid, { Q }); };
function fillOpts(S, eid, Q) {
  const e = ent(S, eid); let gain = 0, cost = 0; const ps = [];
  for (const l of Q) {
    if (!l.id && !e.port.opt.some((o) => sameOpt(o, l))) l.nid = uid(S, 'op'); if (l.und.t === 'eq' && !S.flags.otc?.[l.und.id]) track(S, l.und.id);
    const [list, g, held, p] = postOpt(e.port.opt, S, l); e.port.opt = list; ps.push(p.id); if (g != null) { taxOpt(S, eid, l.und, g, held); gain += g; }
    flow(S, eid, -l.prem - l.fee); realize(S, eid, -l.fee, 0); cost += l.prem + l.fee;
  }
  const B = {}; for (const l of Q) if (l.und.t === 'cmd') shove(S, eid, l.und.id, l.hedge); else if (l.und.t === 'eq') { const b = (B[l.und.id] ||= { q: [0, 0], x: [0, 0] }), i = +(l.sh < 0); b.q[i] += l.sh; b.x[i] += l.hedge * .4; } // what hedging them does to the underlying
  for (const id in B) { const { q, x } = B[id], co = S.cos[id], Q0 = inHand(S, co) - q[0] - q[1]; for (const i of [0, 1]) if (q[i]) hedgeStock(S, eid, co, q[i], x[i], Q0 + (i ? q[0] : 0)); }
  return { gain, cost, ids: ps };
}
function quoteLegs(S, eid, legs) { // price and margin a whole ticket together, so a spread is judged as a spread
  if (!Array.isArray(legs) || !legs.length) return no('A combination needs at least one leg.'); if (legs.length > 8) return no('Eight legs is the limit. It is also the limit of anyone explaining it.');
  const run = {}, Q = legs.map((l) => quoteOpt(S, eid, l, run)), bad = Q.find((x) => !x.ok); if (bad) return bad;
  let list = ent(S, eid).port.opt; for (const l of Q) [list] = postOpt(list, S, l);
  const dc = -sum(Q, (l) => l.prem + l.fee), R = room(S, eid, { opt: list }, dc), closing = Q.every((l) => l.closing);
  if (!R.ok && !(closing && (!isCo(S, eid) || ent(S, eid).cash + dc >= 0))) return no(short(S, eid, R), { legs: Q, room: R });
  return { ok: true, msg: '', legs: Q, cost: -dc, room: R, margin: R.m1 - R.m0, closing };
}
// Profit and loss of a set of option legs over a price range, on `day` (default: first expiry).
export function payoff(S, legs, o = {}) {
  const u = undOf(S, legs[0]?.und), L = legs.filter((l) => keyOf(undOf(S, l.und)) === keyOf(u)), day = o.day ?? Math.min(...L.map((l) => l.exp)), s0 = spotOf(S, u, day), n = o.n || 61, sd = surface(S, u, Math.max(yrs(S, day), .02)).atm * Math.sqrt(Math.max(yrs(S, day), .02)), lo = o.lo ?? s0 * Math.exp(-2.6 * Math.min(sd, .7)), hi = o.hi ?? s0 * Math.exp(2.6 * Math.min(sd, .7));
  const f = L.map((l) => { const T = Math.max(0, l.exp - day) / DAYS_YR; return { l, T, g: T > 0 ? surface(S, u, T, day) : null }; });
  const at = (x) => sum(f, ({ l, T, g }) => { const m = (l.mult || multOf(u)) * l.q / MM; const v = T > 0 ? optVal(l.cp, x, l.k, T, g.r, g.b, shape({ ...g, F: x * Math.exp(g.b * T) }, l.k, T), g.amer) : intrinsic(l.cp, x, l.k); return m * (v - (l.px ?? l.avg ?? 0)); }) + (o.shares || 0) * (x - s0); // shares (mm): overlay a stock holding, for collars and covered calls
  const pts = []; for (let i = 0; i < n; i++) { const x = lo + (hi - lo) * i / (n - 1); pts.push({ x, v: at(x) }); } return { day, spot: s0, pts, at };
}
export function previewOpt(S, a) { // {as?, legs:[...]} or a single leg's fields. Everything a ticket should show before the button is pressed
  const eid = a.as || 'P', legs = a.legs || [a], Q = quoteLegs(S, eid, legs); if (!Q.legs || Q.legs.some((l) => !l.ok)) return Q;
  const L = Q.legs, one = new Set(L.map((l) => keyOf(l.und))).size === 1, net = (k) => sum(L, (l) => l[k] * l.q * l.mult / MM), out = { ...Q, greeks: { delta: net('delta'), gamma: net('gamma'), vega: net('vega'), theta: net('theta') } }; if (!one) return out;
  const { pts, day, spot, at } = payoff(S, L), up = sum(L, (l) => (l.cp === 'C' ? l.q * l.mult : 0)), all = [at(1e-6), ...L.map((l) => at(l.k)), ...pts.map((p) => p.v)], be = [];
  for (let i = 1; i < pts.length; i++) if (pts[i - 1].v * pts[i].v < 0) be.push(pts[i - 1].x + (pts[i].x - pts[i - 1].x) * pts[i - 1].v / (pts[i - 1].v - pts[i].v));
  const T = Math.max(yrs(S, day), 1 / DAYS_YR), f = surface(S, L[0].und, T), sT = f.atm * Math.sqrt(T); let pop = 0, w = 0; // risk-neutral odds of finishing ahead
  for (let z = -4; z <= 4; z += .05) { const p = npdf(z); w += p; if (at(f.F * Math.exp(z * sT - sT * sT / 2)) > 0) pop += p; }
  return { ...out, day, spot, pts, breakevens: be, maxGain: up > 0 ? null : Math.max(...all), maxLoss: up < 0 ? null : Math.min(...all), pop: pop / w }; // null = unlimited
}
function optTrade(S, a, legs) {
  const Q = quoteLegs(S, a.as, legs); if (!Q.ok) return Q; const r = fillOpts(S, a.as, Q.legs), l = Q.legs[0], n = Math.abs(l.q);
  for (const x of Q.legs) if (x.und.t === 'eq') inside(S, a.as, x.und.id, Math.abs(x.delta * x.q * x.mult * S.cos[x.und.id].px) / MM, x.q * (x.cp === 'C' ? 1 : -1));
  const g = r.gain ? ` Realised ${r.gain >= 0 ? 'gain' : 'loss'} ${money(Math.abs(r.gain))}.` : '', open = ent(S, a.as).port.opt.find((o) => o.id === r.ids[0]);
  const msg = Q.legs.length > 1 ? `Filled ${Q.legs.length} legs for a net ${r.cost >= 0 ? 'debit' : 'credit'} of ${money(Math.abs(r.cost))}.${g}` : `${l.q > 0 ? 'Bought' : 'Sold'} ${cnt(n)} of the ${l.label} at ${fpx(l.px)}, ${l.q > 0 ? 'paying' : 'receiving'} ${money(Math.abs(l.prem))}.${g}${open && open.q < 0 && l.cp === 'C' && !(ent(S, a.as).port.eq[l.und.id]?.q > 0) ? ' A short call has no ceiling; the margin desk has mentioned this to itself.' : ''}`;
  return { ok: true, msg, cost: r.cost, gain: r.gain, ids: r.ids, legs: Q.legs.map((x) => ({ q: x.q, px: x.px, label: x.label })), margin: Q.room.m1, room: Q.room.after };
}

// ---------- exercise and expiry ----------
const settleCash = (S, eid, o, v) => { const e = ent(S, eid), t = terms(S, o), amt = o.q * t.mult * v / MM; flow(S, eid, amt); taxOpt(S, eid, o.und, amt - o.q * o.mult * o.avg / MM, o.q > 0 ? S.day - o.day : 0); e.port.opt = e.port.opt.filter((x) => x !== o); return amt; };
// Deliver n contracts in shares. Buyers source stock from the public float at the strike; sellers may
// only deliver shares they already own. The premium rolls into the cost basis, so no gain is realised.
export function previewExercise(S, eid, o0, n = Math.abs(o0.q)) {
  if (o0.und.t !== 'eq') { // index and commodity options settle in cash: no shares, no stake
    const t = terms(S, o0), c = Math.min(Math.trunc(n) || 0, Math.abs(o0.q)), v = intrinsic(o0.cp, spotOf(S, o0.und, o0.exp), t.k), r = { ok: false, n: c, sh: 0, dir: 0, cash: Math.sign(o0.q) * c * t.mult * v / MM, intrinsic: v, timeValue: Math.max(0, optPx(S, o0) - v), stake: 0 };
    return !(c > 0) ? { ...r, msg: 'At least one contract, and no more than you have.' } : o0.q < 0 ? { ...r, msg: 'That option is yours to worry about, not to exercise.' } : o0.und.t === 'idx' ? { ...r, msg: 'Index options are European. They wait for the day.' } : !(v > 0) ? { ...r, msg: 'Exercising that would be a donation.' } : { ...r, ok: true, msg: '' };
  }
  const co = S.cos[o0.und.id], o = terms(S, o0), per = o.mult / MM, dir = (o.cp === 'C' ? 1 : -1) * Math.sign(o.q), c = Math.min(Math.trunc(n), Math.abs(o.q)), sh = c * per, itm = intrinsic(o.cp, co.px, o.k);
  const rest = dir * sh * (1 - Math.min(1, Math.abs(greeks(S, o0).delta))), push = Math.abs(rest) > 1e-9 ? Math.sign(rest) * impact(S, co, rest) * .4 : 0; // the dealer hedged part of it when the option was dealt, and finds the rest now
  const out = { ok: false, n: c, sh, dir, rest, push, moved: Math.exp(push) - 1, cash: -dir * sh * o.k, intrinsic: itm, timeValue: Math.max(0, optPx(S, o0) - itm), stake: groupStake(S, root(S, eid), co) + dir * sh / co.shares }; if (!(c > 0)) return { ...out, msg: 'At least one contract, and no more than you have.' };
  if (co.status !== 'public' && co.status !== 'ch11') return { ...out, msg: `${co.name} shares are not being delivered to anyone.` };
  if (dir > 0 && sh > publicFloat(co) * .999) return { ...out, msg: `The float is only ${sig(publicFloat(co), 3)}m shares. There is not enough stock to deliver.` };
  const hs = dir > 0 && (lateOption(S, eid, o0) || antitrust(S, eid, co, sh)); if (hs) return { ...out, ...hs };
  if (dir < 0 && pos(S, eid, co.id) < sh - 1e-9) return { ...out, msg: `Delivery takes ${sig(sh, 3)}m shares and ${eid === 'P' ? 'you own' : 'it owns'} ${sig(Math.max(0, pos(S, eid, co.id)), 3)}m.` };
  const e = ent(S, eid), q0 = pos(S, eid, co.id), q1 = q0 + dir * sh, opt = e.port.opt.map((x) => (x.id === o0.id ? { ...x, q: x.q - Math.sign(x.q) * c } : x)).filter((x) => x.q), dReq = isCo(S, eid) ? dir * sh * co.px : Math.abs(q1) * co.px * eqReq(S, co, q1) - Math.abs(q0) * co.px * eqReq(S, co, q0 || 1);
  const R = room(S, eid, { opt }, out.cash + dir * sh * co.px - dReq); return R.ok || dir < 0 ? { ...out, ok: true, room: R } : { ...out, room: R, msg: `Exercise costs ${money(sh * o.k)}. ${short(S, eid, R)}` };
}
function deliver(S, eid, o, n) { // assumes previewExercise said yes
  const e = ent(S, eid), co = S.cos[o.und.id], t = terms(S, o), s = Math.sign(o.q), x = previewExercise(S, eid, o, n), sh = x.dir * x.sh, basis = Math.max(0, t.k + (o.cp === 'C' ? 1 : -1) * o.avg * o.mult / t.mult);
  o.q -= s * x.n; if (!o.q) e.port.opt = e.port.opt.filter((z) => z !== o);
  moveShares(S, eid, co, sh, basis); flow(S, eid, -sh * t.k); if (x.push) hedgeStock(S, eid, co, x.rest, x.push);
  refreshControl(S, co); return x;
}
function expireOptions(S, notes) {
  for (const [eid, e] of books(S)) for (const o of [...e.port.opt]) {
    if (S.day < o.exp) continue; const eq = o.und.t === 'eq', co = eq ? S.cos[o.und.id] : null, side = (o.cp === 'C' ? 1 : -1) * Math.sign(o.q), k = o.und.t === 'cmd' ? terms(S, o).k : o.k, spot = spotOf(S, o.und), lab = optLabel(S, o), n = o.q;
    if (eq && o.phys && intrinsic(o.cp, spot, k) > 0) { const x = previewExercise(S, eid, o); if (x.ok) { const was = knew(S, eid, co.id); deliver(S, eid, o, x.n); notes(eid, `${lab}: ${cnt(n)} settled in ${sig(x.sh, 4)}m shares at ${fpx(o.k)}, against a price of ${fpx(spot)}.`); inside(S, eid, co.id, x.sh * spot, x.dir, was); continue; } notes(eid, `${lab}: could not settle in shares. ${x.msg} Settled in cash instead.`); }
    const s = eq ? cashMark(S, eid, co, side, o.a0) : spot, v = intrinsic(o.cp, s, k), Q = eq && inHand(S, co), amt = settleCash(S, eid, o, v); if (eq) gone(S, eid, co, Q);
    notes(eid, v > 0 ? `${lab}: ${cnt(n)} cash-settled for ${amt >= 0 ? '' : 'a payment of '}${money(Math.abs(amt))}.` : `${lab}: ${cnt(n)} expired worthless${n < 0 ? ', as you had hoped' : ''}.`); if (eq && s !== spot && (v > 0 || intrinsic(o.cp, spot, k) > 0)) notes(eid, `${lab}: settled against ${fpx(s)}, ${markWhy(S, eid, co, side, o.a0)}.`);
  }
}

// ---------- futures ----------
// What a group's own trades do to a commodity. The push depends on what the group holds net in the end, every contract and every option at its delta, as a share
// of open interest, so cutting an order into slices changes nothing. A trade pays for what its push will add to everything the group holds by then, and for whatever
// it did earlier and the price has yet to show. Contracts settle in cash and nobody has to sell them back, so otherwise anyone could push a price up and be paid for it.
const PUSH = .2, REACH = .8; // of a year's volatility, at the whole of the open interest; what is left of a push after each day, delivered over about a week
const pushAt = (c, v) => Math.sign(v) * PUSH * CMD[c].vol * Math.min(Math.abs(v), 1) ** .75;
const shove = (S, eid, c, x) => { if (!x) return; const q = S.cmd[c], r = root(S, eid), w = ((q.own ||= {})[r] ||= { p: 0 }); q.press = (q.press || 0) + x * (1 - REACH); w.p += x; };
const futShare = (S, f) => f.v ?? f.q / futOI(S, f.c, f.exp), optShare = (S, o) => o.v ?? o.q * greeks(S, o).delta / CMD[o.und.id].oi;
const sizeAfter = (q0, v0, q, unit) => (!q0 || Math.sign(q0) === Math.sign(q) ? v0 + q * unit : Math.abs(q) <= Math.abs(q0) ? v0 * (1 + q / q0) : (q0 + q) * unit); // closing takes away what opening put there
const netShare = (S, eid, c) => { const left = (exp) => 1 - REACH ** Math.max(0, exp - S.day); return sum(clan(S, eid), (e) => sum(e.port.fut.filter((f) => f.c === c), (f) => futShare(S, f) * left(f.exp)) + sum(e.port.opt.filter((o) => o.und.t === 'cmd' && o.und.id === c), (o) => optShare(S, o) * left(o.exp))); }; // a contract about to settle will not live to see the push
function walk(S, eid, c, s, run = {}) { // s: signed size of the trade. x: how far it moves the price in the end (log). m: what it pays over the market, or gets under it
  const w = (run[c] ||= { v: netShare(S, eid, c), p: S.cmd[c].own?.[root(S, eid)]?.p || 0 }), v1 = w.v + s, g0 = pushAt(c, w.v), g1 = pushAt(c, v1), x = g1 - g0, m = s ? w.p + (v1 * g1 - w.v * g0) / s - g0 : 0;
  w.v = v1; w.p += x; return { x, m: s > 0 ? Math.max(0, m) : Math.min(0, m) };
}
const futOI = (S, c, exp) => Math.round(CMD[c].oi / (1 + 1.2 * yrs(S, exp)));
const futIM = (S, c, exp) => futMark(S, c, exp) * CMD[c].size / MM * scanRange(S, { t: 'cmd', id: c }); // per contract
const groupFut = (S, eid, c, exp = null) => sum(clan(S, eid), (e) => sum(e.port.fut.filter((f) => f.c === c && (exp == null || f.exp === exp)), (f) => f.q));
export function futList(S, cmdId) {
  if (!has(S.cmd, cmdId)) return []; const C = CMD[cmdId], h = .0003 + 12 / C.oi * .02;
  return futExps(S).map((exp) => {
    const px = futMark(S, cmdId, exp), T = yrs(S, exp), spot = S.cmd[cmdId].px; // roll: annualised yield from holding the contract if spot stands still
    return { c: cmdId, exp, T, label: `${C.name} ${fmtMY(S, exp)}`, px, bid: px * (1 - h), ask: px * (1 + h), oi: futOI(S, cmdId, exp), mult: C.size, notional: px * C.size / MM, margin: futIM(S, cmdId, exp), vol: surface(S, { t: 'cmd', id: cmdId }, T).atm, basis: px / spot - 1, roll: T > .02 ? Math.log(spot / px) / T : 0 };
  });
}
const LIMIT = .65, ACCT = .25; // hard cap and accountability level, share of a contract's open interest
export function quoteFut(S, eid, a) {
  const e = ent(S, eid), c = a?.c, q = Math.trunc(numOf(a?.q)), exp = numOf(a?.exp); if (!e || !has(S.cmd, c)) return no('No such contract.'); if (!Number.isFinite(q) || !q) return no('Futures trade in whole contracts, and at least one of them.');
  const cur = e.port.fut.find((f) => f.c === c && f.exp === exp), had = cur?.q || 0, closing = had !== 0 && Math.sign(q) !== Math.sign(had) && Math.abs(q) <= Math.abs(had); if (!closing && !futExps(S).includes(exp)) return no('That delivery month is not listed.');
  const C = CMD[c], mark = futMark(S, c, exp), oi = futOI(S, c, exp), n = Math.abs(q), d = Math.sign(q), v0 = cur ? futShare(S, cur) : 0, v1 = sizeAfter(had, v0, q, 1 / oi), W = walk(S, eid, c, v1 - v0), px = mark * (1 + d * (.0003 + .24 / C.oi + .05 * C.vol * (n / oi) ** .75) + W.m), after = groupFut(S, eid, c, exp) + q;
  if (!closing && Math.abs(after) > LIMIT * oi) return no(`The exchange will not let one group hold more than ${pct(LIMIT, 0)} of a contract. You would have ${pct(Math.abs(after) / oi, 0)}.`);
  if (!closing && q < 0 && cornering(S, eid, c)) return no(`The exchange takes no new ${C.name} shorts from the group that ${S.cmd[c].pos?.acc > 0 ? 'is cornering it' : 'has just cornered it'}.`);
  const fee = n * 2e-6, slip = n * C.size * Math.abs(px - mark) / MM, x = { id: cur?.id || 'new', c, exp, q: had + q, avg: px, last: mark, mult: C.size, v: v1 };
  const fut = e.port.fut.filter((f) => f !== cur).concat(x.q ? x : []), pend = cur ? (mark - cur.last) * had * C.size / MM : 0, R = room(S, eid, { fut }, pend - slip - fee), out = { c, exp, q, mark, px, push: W.x, v: v1, oi, share: Math.abs(after) / oi, group: after, notional: n * mark * C.size / MM, slip, fee, margin: R.m1 - R.m0, room: R, closing, label: `${C.name} ${fmtMY(S, exp)}` };
  if (!R.ok && !(closing && (!isCo(S, eid) || e.cash + pend - slip - fee >= 0))) return { ...out, ...no(short(S, eid, R)) };
  return { ...out, ok: true, msg: '' };
}
const pickFut = (S, eid, amt) => { flow(S, eid, amt); tax1256(S, eid, amt); }; // variation margin is cash today and taxable gain today
function mark(S, eid, f, px = futMark(S, f.c, f.exp)) { const v = (px - f.last) * f.q * f.mult / MM; f.last = px; if (v) pickFut(S, eid, v); return v; }
function fillFut(S, eid, Q) {
  const e = ent(S, eid); let f = e.port.fut.find((x) => x.c === Q.c && x.exp === Q.exp); if (f) mark(S, eid, f, Q.mark); else e.port.fut.push(f = { id: uid(S, 'fu'), c: Q.c, exp: Q.exp, q: 0, avg: 0, last: Q.mark, mult: CMD[Q.c].size, day: S.day });
  const n0 = f.q, n1 = n0 + Q.q; if (n0 === 0 || Math.sign(n0) === Math.sign(Q.q)) f.avg = (f.avg * Math.abs(n0) + Q.px * Math.abs(Q.q)) / Math.abs(n1); else if (Math.sign(n1) === Math.sign(Q.q)) { f.avg = Q.px; f.day = S.day; }
  f.v = Q.v ?? futShare(S, f) * (n0 ? n1 / n0 : 0); f.q = n1; pickFut(S, eid, -Q.slip - Q.fee); if (!f.q) e.port.fut = e.port.fut.filter((x) => x !== f);
  shove(S, eid, Q.c, Q.push || 0); return f;
}
function futTrade(S, a) {
  const Q = quoteFut(S, a.as, a); if (!Q.ok) return Q; const f = fillFut(S, a.as, Q); if (!a.ai && mine(S, a.as)) bump(S, 'fut');
  if (Q.share > ACCT && !Q.closing) heat(S, a.as, 1, `holds ${pct(Q.share, 0)} of the ${Q.label} contract`);
  return { ok: true, msg: `${Q.q > 0 ? 'Bought' : 'Sold'} ${cnt(Q.q)} of ${Q.label} at ${fpx(Q.px)}, a notional ${money(Q.notional)}. ${f.q ? `Net position ${f.q > 0 ? 'long' : 'short'} ${num(Math.abs(f.q))}; gains and losses settle in cash every evening.` : 'You are flat.'}${Q.share > .4 && Q.group > 0 ? ` The group now holds ${pct(Q.share, 0)} of open interest. The exchange has a word for this.` : Q.share > ACCT ? ` The group is ${pct(Q.share, 0)} of open interest, and exchange surveillance has asked for a telephone number.` : ''}`, px: Q.px, q: Q.q, id: f.q ? f.id : null, margin: Q.room.m1, share: Q.share };
}
function futuresDaily(S, notes) {
  for (const [eid, e] of books(S)) for (const f of [...e.port.fut]) { mark(S, eid, f); if (S.day >= f.exp) { e.port.fut = e.port.fut.filter((x) => x !== f); notes(eid, `${CMD[f.c].name} ${fmtMY(S, f.exp)}: ${cnt(f.q)} ${f.q > 0 ? 'long' : 'short'} settled at ${fpx(f.last)} against ${fpx(f.avg)} paid, ${money((f.last - f.avg) * f.q * f.mult / MM)} over the life of the trade.`); } }
}
// A corner: one group long more than 40% of the front contract as delivery approaches. The shorts pay
// up to get out, surveillance opens a file, and at some point the exchange may simply change the rules.
function corners(S) {
  for (const [, e] of books(S)) for (const o of e.port.opt) if (o.sqx) { const d = o.sqx * (1 - REACH); o.sq -= d; o.sqx = o.sqx < 1e-5 ? 0 : o.sqx - d; if (!o.sqx) delete o.sqx; }
  const roots = {}; for (const [eid, e] of books(S)) for (const f of e.port.fut) if (f.q > 0) (roots[f.c] ||= new Set()).add(root(S, eid));
  for (const c of CMD_IDS) {
    const q = S.cmd[c], p = q.pos || (q.pos = {}); for (const r in q.own) { const w = q.own[r]; w.p = Math.abs(w.p) < 1e-5 ? 0 : w.p * REACH; if (!w.p && !(w.bar > S.day)) delete q.own[r]; }
    if (p.exp && S.day > p.exp) { for (const [, o] of ownCalls(S, p.who, c)) if (o.sq) o.sqx = p.acc * .7; settleDown(S, p.who, c, p.acc * .7); q.pos = {}; continue; } // the squeeze was a queue, not a shortage: most of it unwinds, and with it what the calls were not paid for
    if (!roots[c]) continue; const exp = futExps(S)[0]; if (exp - S.day > 10) continue;
    for (const who of roots[c]) { const share = groupFut(S, who, c, exp) / futOI(S, c, exp); if (share >= .4) squeeze(S, c, who, exp, share); }
  }
}
const ownCalls = (S, who, c) => clan(S, who).flatMap((e) => e.port.opt.filter((o) => o.und.t === 'cmd' && o.und.id === c && o.cp === 'C' && o.q > 0).map((o) => [e, o]));
const settleDown = (S, who, c, x) => { if (!(x > 0)) return; shove(S, who, c, -x); S.cmd[c].own[root(S, who)].bar = S.day + 10; }; // the way down is as foreseeable as the way up, so whoever made it takes no side in it
const cornering = (S, eid, c) => { const p = S.cmd[c].pos, r = root(S, eid); return p?.acc > 0 && S.day <= p.exp && p.who === r || S.cmd[c].own?.[r]?.bar > S.day; };
function squeeze(S, c, who, exp, share) {
  const q = S.cmd[c], C = CMD[c], p = q.pos, month = fmtMY(S, exp);
  if (p.exp !== exp || p.who !== who) {
    Object.assign(p, { who, exp, acc: 0, d: S.day }); news(S, 'cmd_corner', { cmd: C.name, pct: pct(share, 0), px: fpx(q.px) }, { imp: 2 }); heat(S, who, 6 + 12 * (share - .4), `cornering the ${C.name} ${month} contract`);
    if (who === 'P') inbox(S, { from: 'Exchange surveillance', subj: `Your position in ${C.name}`, pause: false, kind: 'corner', body: `Your group is long ${num(groupFut(S, who, c, exp))} ${month} contracts, ${pct(share, 0)} of open interest, with ${exp - S.day} trading days to settlement. The exchange reminds members that prices are supposed to be discovered rather than arranged. It reserves the right to order liquidation, raise margins, or both, and it has exercised that right before.` });
  }
  const lift = C.vol * (share - .3) * .11; p.acc += lift; shove(S, who, c, lift); for (const [, o] of ownCalls(S, who, c)) o.sq = (o.sq || 0) + lift; heat(S, who, .5, `squeezing ${C.name} shorts`);
  if (!chance(S, .08 + .5 * (share - .4))) return;
  const m = futMark(S, c, exp), cut = 1 - ACCT / share; // liquidation only: cut to the accountability level, 2.5% below the market
  for (const e of clan(S, who)) for (const f of [...e.port.fut]) if (f.c === c && f.exp === exp && f.q > 0) { const x = Math.min(f.q, Math.ceil(f.q * cut)); fillFut(S, e.id, { c, exp, q: -x, mark: m, px: m * .975, slip: x * C.size * m * .025 / MM, fee: 0 }); }
  let calls = 0; for (const [e, o] of ownCalls(S, who, c)) { calls += o.q; settleCash(S, e.id, o, optPx(S, o)); } // the calls go in the same order, at a price without the squeeze in it
  settleDown(S, who, c, p.acc * .8); p.acc = 0;
  news(S, 'cmd_corner', {}, { hl: `Exchange orders liquidation in ${C.name}`, body: 'New long positions are barred and the largest holder has been told to become a smaller one. The exchange said the rules had not changed. They had been updated.', imp: 2 });
  if (who === 'P') inbox(S, { from: 'Exchange surveillance', subj: `${C.name}: liquidation only`, kind: 'corner', body: `The board met this morning without you. Your group's ${month} position has been reduced to ${pct(ACCT, 0)} of open interest at two and a half per cent below the market.${calls ? ` Its ${num(calls)} ${C.name} calls have been closed as well, at the price the exchange thinks there would have been without you.` : ''} The members on the other side of the trade voted in favour, having declared their interest.` });
}

// ---------- credit default swaps ----------
const refOb = (S, co) => { // reference obligation: the biggest senior unsecured issue, else the most junior loan that is not subordinated
  const d = debtsOf(S, co).filter((x) => x.face > 1e-6 && x.rank >= 20 && x.rank < 50 && !x.tc); return d.sort((a, b) => (b.rank >= 40) - (a.rank >= 40) || (a.rank >= 40 ? b.face - a.face : b.rank - a.rank || b.face - a.face))[0] || null;
};
const recov = (S, co, D = refOb(S, co)) => clamp(D?.rec ?? .4, .02, .93);
const hz = (co, T) => co.h * clamp(Math.max(T, .25) / 3, .3, 3) ** clamp(.15 - 2 * (co.h - .02), -.12, .15); // healthy curves slope up, distressed ones invert
// Protection on a doubtful name carries the toll its bonds carry, since whoever sells it takes the same risk that few may hold. The bond pays it on
// what the bond costs and the swap on the hundred, so it is converted: what the toll takes off the price of the reference bond, spread over the
// years that company is expected to last. Insured bond and Treasury then earn the same, and the hedge still hedges when the toll moves.
const rpv = (S, co, T) => annuity(yld(S, T) + hz(co, T), T); // a dollar a year until default or the end
function premium(S, co, T) {
  const D = refOb(S, co), R = recov(S, co, D), x = toll(S, co.h, R); if (!(x > 0) || !(T > 0)) return 0; // on its last day a swap has no years left to spread the toll over
  const h = hz(co, T), y = yld(S, T), c = D ? (D.fix ? D.cpn : S.mac.short + D.cpn) : .08, P = (z) => (c + h * R) * annuity(z + h, T) + Math.exp(-(z + h) * T); return (P(y) - P(y + x)) / annuity(y + h, T);
}
const parCds = (S, co, T) => hz(co, T) * (1 - recov(S, co)) * (1 + .03 * (S.mac.cr - 1)) + premium(S, co, T) + .0008; // the loss leg, the toll, and a small basis
export function cdsSpread(S, coId, T = 5) { const co = has(S.cos, coId) ? S.cos[coId] : null; return !co || co.status === 'dead' || co.status === 'ch11' ? null : parCds(S, co, T); }
export const cdsCurve = (S, coId) => { const co = S.cos[coId]; return !co || co.status === 'dead' || co.status === 'ch11' ? [] : [1, 2, 3, 5, 7, 10].map((T) => ({ T, s: parCds(S, co, T), pd: 1 - Math.exp(-hz(co, T) * T) })); };
export const cdsParts = (S, coId, T = 5) => { const s = cdsSpread(S, coId, T), co = S.cos[coId]; return s == null ? null : { s, toll: premium(S, co, Math.max(T, .02)), rec: recov(S, co), h: hz(co, T) }; }; // what the premium pays for: the expected loss, and carrying a name most funds may not
export function cdxNames(S) { // the forty high-yield companies with the most debt
  return S.order.filter((id) => { const c = S.cos[id]; return (c.status === 'public' || c.status === 'private') && !isIG(c.rat) && !c.dis; }).map((id) => [id, totalDebt(S, S.cos[id])]).filter((x) => x[1] > 0).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 40).map((x) => x[0]);
}
const cdxLegs = (S, names, T) => { let loss = 0, ann = 0; for (const id of names) { const co = S.cos[id]; if (!co || co.status === 'dead') continue; const a = rpv(S, co, T); ann += a; loss += a * parCds(S, co, T); } return { loss, rpv: ann }; };
export function cdxSpread(S, T = 5, names = null) { const x = cdxLegs(S, names || cdxNames(S), Math.max(T, .02)); return x.rpv ? x.loss / x.rpv : 0; } // intrinsic: weighted by risky annuity
function auction(S, co, kind) { // recovery fixed at a dealer auction: the cheapest deliverable bond sets it for everyone
  const ds = debtsOf(S, co).filter((d) => d.face > 1e-6 && d.rank >= 20 && d.rank < 50 && !d.tc); if (!ds.length) return .4; // bonds and loans are deliverable, trade claims are not
  if (kind === 'restructuring') return clamp(Math.min(...ds.map((d) => d.px)), .02, 1);
  if (co.status === 'ch11') return clamp(Math.min(...ds.map((d) => d.px)), .01, 1); // in court there is a market in all of it, and the dealers read the same docket
  const k = capital(S, co), ev = defaultEV(k.EV, k.D, k.V), wf = waterfall(S, co, { ev, cash: Math.min(co.cash, ev * .04), admin: ev * .05 });
  return clamp(Math.min(...ds.map((d) => wf.rec[d.id] ?? .4)) * Math.exp(-.126 * S.mac.cr), .01, 1);
}
// Whoever decides whether the company defaults may not collect on the default: its controller when it failed or filed, or
// anyone who controlled it within the previous 130 trading days. In court co.ctrl is empty, so the case remembers.
function ranBy(S, eid, co) {
  const g = root(S, eid), cs = co.status === 'ch11' ? S.cases.filter((x) => x.co === co.id).at(-1) : null;
  return (cs ? cs.owner : co.ctrl) === g || co.was?.who === g && S.day - co.was.d < 130;
}
function creditEvent(S, co, kind) {
  const hit = []; for (const [eid, e] of books(S)) for (const w of e.port.swp) if (w.kind === 'cds' && w.co === co.id || w.kind === 'cdx' && w.names.includes(co.id)) hit.push([eid, e, w]);
  const F = (S.flags.credit ||= {}), was = F[co.id], since = was ? S.day - was.d : 1e9;
  if (was && (was.yes ? since < DAYS_YR && !hit.length : was.kind === kind && since < 90) || !hit.length && totalDebt(S, co) < 1500) return; // already ruled on, or nobody asked
  if (kind === 'restructuring' && !chance(S, .3)) { // since the 2009 protocol most exchanges do not count. Most.
    F[co.id] = { d: S.day, kind, yes: false }; news(S, 'cds_ruling', {}, { hl: `Committee finds no credit event at ${co.name}`, body: 'Fifteen dealers and investors considered whether lenders who had received less than they were owed had suffered a loss. They concluded that it was an amendment.', cos: [co.id], imp: hit.length ? 2 : 1 });
    if (hit.some(([eid]) => mine(S, eid))) inbox(S, { from: 'Derivatives desk', subj: `${co.name}: no credit event`, cos: [co.id], pause: false, kind: 'credit-event', body: `The determinations committee has ruled that the restructuring at ${co.name} does not trigger default swaps. Your contract continues, and so do its premiums. The reasoning runs to nine pages and can be summarised as "no".` });
    return;
  }
  const rec = auction(S, co, kind); F[co.id] = { d: S.day, kind, rec, yes: true }; const made = new Set();
  for (const [eid, e, w] of hit) {
    const own = w.dir > 0 && ranBy(S, eid, co), k = w.kind === 'cds' ? 1 : w.names.filter((x) => x === co.id).length, n = w.kind === 'cds' ? w.n : w.n / w.n0 * k, acc = w.kind === 'cds' ? w.acc : w.acc * k / w.names.length, full = w.dir * n * (1 - rec) + acc, amt = own ? Math.min(full, w.kind === 'cds' ? w.mv - Math.min(ownMV(S, w), Math.max(0, w.mv)) : acc) : full; flow(S, eid, amt); realize(S, eid, amt, 0);
    if (w.kind === 'cds') e.port.swp = e.port.swp.filter((x) => x !== w); else { w.acc -= acc; w.names = w.names.filter((x) => x !== co.id); if (!w.names.length) e.port.swp = e.port.swp.filter((x) => x !== w); }
    const t = `Credit event at ${co.name} (${kind.replace(/-/g, ' ')}): recovery fixed at ${cents(rec)}, ${amt >= 0 ? `${nameOf(S, eid)} receives ${money(amt)}` : `${nameOf(S, eid)} pays ${money(-amt)}`}.${own ? ` The swap was closed at its last mark rather than at ${money(full)}, because the buyer of protection was also the party in charge of the company.` : ''}`; jot(S, eid, t);
    if (own && full - amt > .01) made.add(root(S, eid));
    if (mine(S, eid) && w.kind === 'cds') inbox(S, { from: 'Derivatives desk', subj: `${co.name}: credit event`, body: `${t} ${own ? 'The committee calls this a manufactured credit event. Insuring a building and then controlling the matches is not hedging, and the regulator has been sent a copy of the ruling.' : w.dir > 0 ? 'Protection has now paid out once, which is the only number of times it can.' : 'You sold insurance on a building and the building has made a claim.'}`, cos: [co.id], pause: false, kind: 'credit-event' });
  }
  for (const g of made) heat(S, g, 25, `manufactured a credit event at ${co.name}`);
  news(S, 'cds_event', {}, { hl: `Default swaps on ${co.name} settle at ${cents(rec)}`, body: `Sellers of protection pay ${cents(1 - rec)} on the hundred after a ${kind.replace(/-/g, ' ')} ruling. The auction lasted twenty minutes and was described as orderly by the people who had arranged it.`, cos: [co.id], imp: hit.length ? 2 : 1 });
}
const prevEvent = H.onCreditEvent; H.onCreditEvent = (S, co, kind) => { prevEvent?.(S, co, kind); if (co) creditEvent(S, co, kind); };

// ---------- rates, total return and variance ----------
function coupons(S, exp) { let a = 0; const n = exp - S.day; for (let d = (n - 1) % DAYS_QTR + 1; d <= n; d += DAYS_QTR) a += Math.min(d, DAYS_QTR) / DAYS_YR * disc(S, d / DAYS_YR); return a; } // value of 1.00 a year paid quarterly until exp, accruing from today
export function fairVar(S, T) { // variance strike from the option strip: 2/T times the sum of out-of-the-money options over strike squared
  const t = Math.max(T, 1 / DAYS_YR), f = surface(S, { t: 'idx' }, t), w = f.atm * Math.sqrt(t), n = 56, h = 9 * w / n; let v = 0;
  for (let i = 0; i <= n; i++) { const k = f.F * Math.exp(-5 * w + i * h); v += euro(k < f.F ? 'P' : 'C', f.s, k, t, f.r, f.b, shape(f, k, t)) / k * h * (i === 0 || i === n ? .5 : 1); }
  return 2 * Math.exp(f.r * t) / t * v;
}
export function swpMV(S, w) { // value to the holder, including accruals
  const T = yrs(S, w.exp);
  if (w.kind === 'irs') { const next = ((w.exp - S.day - 1) % DAYS_QTR + 1) / DAYS_YR; return T <= 0 ? w.acc : w.dir * w.n * (1 - disc(S, T) - w.rate * coupons(S, w.exp)) + w.acc * disc(S, next); }
  if (w.kind === 'cds') { const co = S.cos[w.co]; if (!co || co.status === 'dead') return w.acc; if (co.status === 'ch11') return w.dir * w.n * (1 - recov(S, co)) + w.acc; return w.dir * w.n * (parCds(S, co, T) - w.rate) * rpv(S, co, T) + w.acc; }
  if (w.kind === 'cdx') { const x = cdxLegs(S, w.names, Math.max(T, 1e-4)); return w.dir * w.n / w.n0 * (x.loss - w.rate * x.rpv) + w.acc; }
  if (w.kind === 'trs') { const co = S.cos[w.co]; if (!co) return w.acc; const a = adj(S, w.co); return w.dir * w.q * (co.px * a.n - w.px0 + a.div * a.n) + w.acc; }
  const d = w.exp - w.d0, left = Math.max(0, w.exp - S.day); return w.dir * w.n * 100 * (Math.min((w.rv * DAYS_YR + (left ? left * fairVar(S, left / DAYS_YR) : 0)) / d, VCAP * w.k * w.k) - w.k * w.k) / (2 * w.k) * disc(S, T);
}
const DIR = { pay: 1, buy: 1, long: 1, rec: -1, receive: -1, sell: -1, short: -1, 1: 1, '-1': -1 };
const TEN = { irs: [.5, 30], cds: [.5, 10], cdx: [1, 10], trs: [.25, 5], var: [.25, 2] };
export function swapLabel(S, w) {
  const y = `${sig((w.exp - w.d0) / DAYS_YR, 3)}-year`, l = w.dir > 0;
  if (w.kind === 'irs') return `${l ? 'Pay' : 'Receive'} ${pct(w.rate, 2)} fixed on ${money(w.n)}, ${y}`; if (w.kind === 'cds') return `${l ? 'Buy' : 'Sell'} ${money(w.n)} ${y} protection on ${nameOf(S, w.co)} at ${bps(w.rate)}`;
  if (w.kind === 'cdx') return `${l ? 'Buy' : 'Sell'} ${money(w.n)} ${y} high-yield index protection at ${bps(w.rate)}`; if (w.kind === 'trs') return `${l ? 'Long' : 'Short'} total return on ${sig(w.q, 4)}m ${nameOf(S, w.co)} shares from ${fpx(w.px0)}`;
  return `${l ? 'Long' : 'Short'} index variance, strike ${pct(w.k, 1)}, ${money(w.n)} a point`;
}
// spec: {kind, side|dir, n ($mm notional; vega per vol point for var), T (years), co?, q? (mm shares, trs), as?}
export function quoteSwap(S, spec) {
  const eid = spec?.as || 'P', e = ent(S, eid), kind = spec?.kind; if (!e?.port) return no('No such counterparty.'); if (!has(TEN, kind)) return no('The desk quotes interest rates, credit, total return and variance. That is not one of them.');
  const sd = String(spec.side ?? spec.dir), dir = has(DIR, sd) ? DIR[sd] : 0; if (!dir) return no('Say which side you want. The desk will take the other.');
  const T = Math.round(clamp(Number.isFinite(numOf(spec.T)) ? numOf(spec.T) : kind === 'trs' || kind === 'var' ? 1 : 5, 0, 99) * 4) / 4, [lo, hi] = TEN[kind]; if (T < lo || T > hi) return no(`Tenors run from ${lo < 1 ? `${lo * 12} months` : `${lo} years`} to ${hi} years.`);
  const co = has(S.cos, spec.co) ? S.cos[spec.co] : null; let n = numOf(spec.n); const w = { id: 'new', kind, dir, n, T, d0: S.day, exp: S.day + Math.round(T * 4) * DAYS_QTR, acc: 0, mv: 0 }, out = {}; let fee = 0, lim = Infinity, min = 1;
  if (kind === 'cds' || kind === 'trs') {
    if (!co || co.status === 'dead') return no('No such company.'); if (co.id === eid) return no(kind === 'cds' ? 'Nobody will sell a company protection against itself.' : 'A company cannot be long its own total return. It already is.');
    if (co.status === 'ch11') return no(`${co.name} has already filed. The desk admires the thought.`);
  }
  if (kind === 'irs') { const m = swapRate(S, T); Object.assign(out, { mid: m, bid: m - .0001, ask: m + .0001, dv01: n * coupons(S, w.exp) / 1e4, floating: S.mac.short, carry: dir * n * (S.mac.short - m) }); w.rate = m; fee = n * coupons(S, w.exp) * .0001; lim = 25000; }
  if (kind === 'cds') {
    const late = co.dis && defaultState(S, co); if (late && late.kind !== 'looming') return no(`${co.name} is already in default. The desk will quote you the bonds.`); if (co.dis) return no(late ? `The ${late.name} falls due on ${fmtDate(S, S.day + late.left)} and nobody will refinance it. ${co.name} has not defaulted, but the desk will not sell that insurance.` : `${co.name} is talking to its creditors. The desk will not make a price until it has finished.`); if (co.h > .9) return no(`At these levels protection on ${co.name} costs about what it pays. The desk would rather not.`);
    if (dir < 0 && root(S, co.id) === root(S, eid)) return no(`${eid === 'P' ? 'You run' : `The group runs`} ${co.name}. Nobody buys insurance on a house from the person who lives in it.`);
    const G = clan(S, eid), D = totalDebt(S, co) - sum(debtsOf(S, co), (d) => sum(G, (x) => x.port.debt[d.id]?.q || 0)), used = sum(G, (x) => sum(x.port.swp.filter((y) => y.kind === 'cds' && y.co === co.id && y.dir === dir), (y) => y.n)); // what strangers have lent it, and what the group has open already
    const m = parCds(S, co, T), hs = Math.max(.0003, m * .03) * (1 + 2 * (used + n) / Math.max(D, 50)); lim = Math.max(0, D * .75 - used); out.used = used; out.lent = D; if (D < 5) return no(`${co.name} owes ${D < totalDebt(S, co) - .5 ? 'others ' : ''}nothing worth insuring.`); if (lim < min) return no(`The desk has done all it will do on ${co.name}: ${money(used)}, against ${money(D)} it owes to others.`);
    Object.assign(out, { mid: m, bid: Math.max(.0001, m - hs), ask: m + hs, rec: recov(S, co), pd: 1 - Math.exp(-hz(co, T) * T), toll: premium(S, co, T), cs01: n * rpv(S, co, T) / 1e4, payout: n * (1 - recov(S, co)) }); w.co = co.id; w.rate = dir > 0 ? out.ask : out.bid; w.ref = refOb(S, co)?.id || null; out.carry = -dir * n * w.rate; out.own = dir > 0 && ranBy(S, eid, co); if (out.own) out.payout = 0; // a default on the buyer's own watch does not pay out
  }
  if (kind === 'cdx') { const names = cdxNames(S), m = cdxSpread(S, T, names), hs = Math.max(.0004, m * .012); if (names.length < 10) return no('There are not enough high-yield names left to make an index.'); Object.assign(out, { mid: m, bid: m - hs, ask: m + hs, names: names.length, cs01: n * cdxLegs(S, names, T).rpv / names.length / 1e4 }); Object.assign(w, { names, n0: names.length, rate: dir > 0 ? m + hs : m - hs }); out.carry = -dir * n * w.rate; lim = 10000; }
  if (kind === 'trs') {
    if (co.status !== 'public') return no(`${co.name} does not trade, so the desk cannot hedge it.`); let q = numOf(spec.q); if (!(q > 0) && n > 0) q = n / co.px; if (!(q > 0) || !Number.isFinite(q)) return no('State a number of shares or a notional.');
    if (dir > 0 && deals.standstill?.(S, eid, co.id)) return no(`A standstill covers ${co.name}, and counsel says "derivatives" is the fourth word of the definition.`);
    const b = dir < 0 ? barred(S, eid, co.id, 'a short swap') : tendering(S, eid, co.id, 'a swap would have the bank buy them for you'); if (b) return b;
    const fl = publicFloat(co), used = sum(clan(S, eid), (x) => sum(x.port.swp.filter((y) => y.kind === 'trs' && y.co === co.id && y.dir === dir), (y) => y.q)), mx = fl * (dir > 0 ? .3 : .2); if (used + q > mx) return no(`The desk can hedge ${sig(Math.max(0, mx - used), 3)}m more shares of ${co.name}, and no further.`);
    const Q = quoteEq(S, co, dir * q, eid), spr = dir > 0 ? .0075 + (co.small ? .0075 : 0) + .0005 * S.mac.vix / 17 : -(.006 + (co.small ? .01 : 0) + Math.max(0, (co.short || 0) / Math.max(fl, 1e-6) - .1)); Object.assign(w, { co: co.id, q, px0: Q.avg, spr, n: q * Q.avg, ...(since0(S, co, dir) ? { a0: since0(S, co, dir) } : {}) }); n = w.n; fee = n * COMM;
    Object.assign(out, { mid: co.px, bid: quoteEq(S, co, -q, eid).avg, ask: quoteEq(S, co, q, eid).avg, px0: Q.avg, q, impact: Q.impact, rate: S.mac.short + spr, stake: q / co.shares, disclosed: groupStake(S, root(S, eid), co), carry: -dir * n * (S.mac.short + spr) + dir * q * co.div }); min = .25;
  }
  if (kind === 'var') { const m = Math.sqrt(fairVar(S, T)), hs = .004; Object.assign(w, { k: dir > 0 ? m + hs : m - hs, rv: 0, ...(dir < 0 ? { im: (VCAP - 1) / 2 } : {}) }); Object.assign(out, { mid: m, bid: m - hs, ask: m + hs, atm: surface(S, { t: 'idx' }, T).atm, vix: vixOf(S) / 100, maxLoss: dir > 0 ? n * 50 * w.k : n * 100 * (VCAP - 1) * w.k / 2 }); min = .001; lim = 20; }
  if (!(n >= min) || !Number.isFinite(n)) return no(kind === 'var' ? 'Size is in $ millions per volatility point, and starts at a thousandth.' : `The desk starts at ${money(min)}.`); if (n > lim) return no(`The desk stops at ${money(lim)}${kind === 'cds' ? `${out.used > 0 ? ' more' : ''} on ${co.name}, which owes ${money(out.lent)}${out.lent < totalDebt(S, co) - .5 ? ' to others' : ''}` : kind === 'var' ? ' a point' : ''}.`);
  const R = room(S, eid, { swp: [...e.port.swp, w] }, -fee); Object.assign(out, { kind, dir, n, T, exp: w.exp, rate: out.rate ?? w.rate ?? w.k, strike: w.k, fee, margin: swapIM(S, w), room: R, spec: w, label: swapLabel(S, w) }); w.name = out.label; w.notional = n;
  return R.ok ? { ok: true, msg: '', ...out } : { ...out, ...no(short(S, eid, R)) };
}
function swapOpen(S, a) {
  const Q = quoteSwap(S, a); if (!Q.ok) return Q; const w = { ...Q.spec, id: uid(S, 'sw') }, e = ent(S, a.as); if (w.kind === 'trs' && !S.flags.otc?.[w.co]) track(S, w.co);
  e.port.swp.push(w); if (Q.fee) { flow(S, a.as, -Q.fee); realize(S, a.as, -Q.fee, 0); } let more = ''; w.mv = swpMV(S, w);
  if (w.kind === 'trs') { const co = S.cos[w.co]; hedgeStock(S, a.as, co, w.dir * w.q, w.dir * Q.impact * .75); inside(S, a.as, co.id, w.n, w.dir); const own = groupStake(S, root(S, a.as), co), syn = own + w.dir * w.q / co.shares; if (w.dir > 0) more = ` Economic exposure to ${pct(syn, 1)} of the company; registered ownership, ${pct(own, 1)}. Only the second number is anybody else's business${syn >= .05 && own < .05 ? ', for the time being' : ''}.`; }
  if (w.kind === 'cds') { const co = S.cos[w.co]; inside(S, a.as, co.id, w.n * w.rate, -w.dir, { swap: w }); if (w.dir > 0 && root(S, co.id) === root(S, a.as)) { heat(S, a.as, 4, `bought default protection on ${co.name}, which it controls`); more = ' You control this company. Buying insurance on your own house is legal; what follows usually is not. If it defaults while you run it, the swap is closed at its last mark and not paid in full.'; } }
  return { ok: true, msg: `Done. ${swapLabel(S, w)}. Initial margin ${money(Q.margin)}.${more}`, id: w.id, rate: Q.rate, margin: Q.margin };
}
export function previewClose(S, eid, id, force = false) { // what unwinding a swap would pay today. force: a broker is doing it
  const w = ent(S, eid)?.port.swp.find((x) => x.id === id); if (!w) return no('No such swap.'); const T = yrs(S, w.exp), mv = swpMV(S, w); let cost = 0, im = 0, own = 0, acts = 0; const co = w.co ? S.cos[w.co] : null;
  if (w.kind === 'irs') cost = w.n * coupons(S, w.exp) * .0001; if (w.kind === 'cds' && co) { acts = Math.min(ownMV(S, w), Math.max(0, mv)); cost = w.n * Math.max(.0003, parCds(S, co, T) * .03) * rpv(S, co, T) + acts; } if (w.kind === 'cdx') { const x = cdxLegs(S, w.names, T); cost = w.n / w.n0 * Math.max(.0004 * x.rpv, x.loss * .012); } if (w.kind === 'var') cost = w.n * .4 * T / Math.max(T, (w.exp - w.d0) / DAYS_YR);
  if (w.kind === 'trs' && co?.status === 'public') { const Q = quoteEq(S, co, -w.dir * w.q, eid, { desk: true }); acts = undone(S, eid, co, w.dir, w.a0); cost = w.q * Math.abs(Q.avg - co.px) + w.q * co.px * (COMM + Math.abs(1 - Math.exp(-acts))); im = Q.impact; own = Q.own; }
  const out = { ok: true, msg: '', mv, cost, pays: mv - cost, impact: im, own, acts, label: swapLabel(S, w) }, b = !force && w.kind === 'trs' && w.dir > 0 && barred(S, eid, co.id, 'closing the swap'); return b ? { ...out, ...b } : out;
}
function endSwap(S, eid, w, amt) { const e = ent(S, eid); e.port.swp = e.port.swp.filter((x) => x !== w); if (amt) { flow(S, eid, amt); realize(S, eid, amt, 0); } return amt; }
function swapClose(S, a, force = false) {
  const x = previewClose(S, a.as, a.id, force); if (!x.ok) return x; const e = ent(S, a.as), w = e.port.swp.find((y) => y.id === a.id); if (!force && isCo(S, a.as) && e.cash + x.pays < 0) return no(`Unwinding costs ${money(-x.pays)}, which ${e.name} does not have.`);
  if (w.kind === 'cds' && w.own) legal.swapShut(S, w); endSwap(S, a.as, w, x.pays); if (w.kind === 'cds') { const v = knew(S, a.as, w.co); if (v?.pre.sev > 0 && v.pre.why.some((y) => y.till)) inside(S, a.as, w.co, w.n * w.rate, w.dir, { ...v, swap: { ...w, dir: -w.dir, own: undefined } }); } if (w.kind === 'trs') { const co = S.cos[w.co]; if (co.status === 'public') hedgeStock(S, a.as, co, -w.dir * w.q, -w.dir * x.impact * .75); inside(S, a.as, w.co, w.q * co.px, -w.dir); }
  return { ok: true, msg: `${x.label}: unwound, ${x.pays >= 0 ? 'receiving' : 'paying'} ${money(Math.abs(x.pays))}.`, pays: x.pays };
}
export function previewPhysical(S, eid, id) { // settle the swap to market and take (or hand over) the hedge
  const w = ent(S, eid)?.port.swp.find((x) => x.id === id); if (!w || w.kind !== 'trs') return no('No such total return swap.'); const co = S.cos[w.co], q = w.q * adj(S, w.co).n, dq = w.dir * q, mv = swpMV(S, w), own = groupStake(S, root(S, eid), co), out = { co: co.id, q: dq, px: co.px, mv, cost: dq * co.px - mv, own0: own, own1: own + dq / co.shares };
  if (co.status !== 'public') return { ...out, ...no(`${co.name} shares are not being delivered to anyone.`) };
  if (dq > 0 && q > publicFloat(co) * .999) return { ...out, ...no(`The desk's hedge has been lent out from under it: only ${sig(publicFloat(co), 3)}m shares are free.`) };
  const hs = dq > 0 && (tendering(S, eid, co.id, 'taking the bank’s shares would be buying outside it') || antitrust(S, eid, co, dq)); if (hs) return { ...out, ...hs };
  if (dq < 0 && pos(S, eid, co.id) < q - 1e-9) return { ...out, ...no(`Delivery takes ${sig(q, 3)}m shares and you own ${sig(Math.max(0, pos(S, eid, co.id)), 3)}m.`) };
  const e = ent(S, eid), q0 = pos(S, eid, co.id), q1 = q0 + dq, dReq = isCo(S, eid) ? dq * co.px : Math.abs(q1) * co.px * eqReq(S, co, q1) - Math.abs(q0) * co.px * eqReq(S, co, q0 || 1), R = room(S, eid, { swp: e.port.swp.filter((x) => x !== w) }, mv - dReq);
  return R.ok || dq < 0 ? { ...out, ok: true, msg: '', room: R } : { ...out, room: R, ...no(`Taking delivery costs ${money(dq * co.px)}. ${short(S, eid, R)}`) };
}
function trsPhysical(S, a) {
  const x = previewPhysical(S, a.as, a.id); if (!x.ok) return x; const e = ent(S, a.as), w = e.port.swp.find((y) => y.id === a.id), co = S.cos[w.co];
  const was = knew(S, a.as, co.id); if (x.q > 0) noteCost(S, a.as, co, w.px0); endSwap(S, a.as, w, x.mv); moveShares(S, a.as, co, x.q, x.px); flow(S, a.as, -x.q * x.px); refreshControl(S, co); inside(S, a.as, co.id, Math.abs(x.q) * x.px, x.q, was);
  const up = x.own0 < .05 && x.own1 >= .05; if (up) heat(S, a.as, 2, `surfaced with ${pct(x.own1, 1)} of ${co.name} out of a swap`);
  return { ok: true, msg: x.q > 0 ? `Took delivery of ${sig(x.q, 4)}m ${co.name} shares at ${fpx(x.px)}. The group now owns ${pct(x.own1, 1)}, on the register, under its own name.${up ? ' A Schedule 13D is due, and the company is about to have a memorable morning.' : ''}` : `Handed over ${sig(-x.q, 4)}m ${co.name} shares at ${fpx(x.px)} against the short swap.`, q: x.q, px: x.px, own: x.own1 };
}
function swapsDaily(S, notes) {
  for (const [eid, e] of books(S)) for (const w of [...e.port.swp]) {
    const d = 1 / DAYS_YR;
    if (w.kind === 'irs') w.acc += w.dir * w.n * (S.mac.short - w.rate) * d; else if (w.kind === 'cds') w.acc -= w.dir * w.n * w.rate * d; else if (w.kind === 'cdx') w.acc -= w.dir * w.n * w.names.length / w.n0 * w.rate * d;
    else if (w.kind === 'trs') w.acc -= w.dir * w.q * w.px0 * (S.mac.short + w.spr) * d; else w.rv += Math.log(1 + S.idxR) ** 2;
    if (S.day >= w.exp) { const co = w.kind === 'trs' ? S.cos[w.co] : null, s = co && cashMark(S, eid, co, w.dir, w.a0), why = co && s !== co.px ? ` It was settled against ${fpx(s)}, ${markWhy(S, eid, co, w.dir, w.a0)}.` : '', Q = co && inHand(S, co), v = endSwap(S, eid, w, swpMV(S, w) - (co ? w.dir * w.q * (co.px - s) : 0)); if (co) gone(S, eid, co, Q); notes(eid, `${swapLabel(S, w)}: matured, ${v >= 0 ? 'receiving' : 'paying'} ${money(Math.abs(v))}.${why}`); continue; }
    if ((S.day - w.d0) % DAYS_QTR === 0 && w.kind !== 'var') { // quarterly net settlement; a total return swap also resets to market
      let v = w.acc; if (w.kind === 'trs') { const p = S.cos[w.co].px; v += w.dir * w.q * (p - w.px0); w.px0 = p; w.n = w.q * p; } w.acc = 0; w.paid = (w.paid || 0) + v; if (v) { flow(S, eid, v); realize(S, eid, v, 0); }
    }
    if (w.kind === 'cds' && S.debts[w.ref]?.co !== w.co) w.ref = refOb(S, S.cos[w.co])?.id || null; // refinanced away: name the next one, so a merger can find its successor
    w.mv = sig(swpMV(S, w), 7);
  }
}

// ---------- delistings, mergers and other disappearances ----------
// info {kind, px, cash?, conv:{co, ratio}, by?}. px is total value per share unless `cash` is given.
function successor(S, co, info, w) {
  const d = info.deal || co.deal, D = S.deals.find((x) => (d ? x.id === (d.id || d) : x.tgt === co.id && x.d0 > S.day - 520 && isCo(S, x.by))), ref = w?.ref && S.debts[w.ref]?.co;
  for (const id of [ref !== co.id && ref, info.conv?.co, info.by, info.to, info.acq, D?.by]) if (id && id !== co.id && has(S.cos, id) && S.cos[id].status !== 'dead') return S.cos[id]; return null;
}
export function delist(S, co, info = {}) {
  if (!co) return; const gone = info.kind !== 'private', t0 = S.flags.otc?.[co.id]; if (gone && t0) t0.dv = -(co.cf.div || 0); // a liquidating distribution is the settlement price, not also a dividend
  applyActions(S); const A = info.conv?.co && has(S.cos, info.conv.co) && info.conv.co !== co.id && S.cos[info.conv.co].status === 'public' ? S.cos[info.conv.co] : null, ratio = A && info.conv.ratio > 0 ? info.conv.ratio : 0;
  const bust = /bankrupt|ch11|ch7|liquidat|wip|cancel/.test(info.kind || ''), tot = Number.isFinite(info.px) ? Math.max(0, info.px) : bust ? 0 : co.px, c0 = Number.isFinite(info.cash) ? Math.max(0, info.cash) : ratio ? Math.max(0, tot - ratio * A.px) : tot, csh = ratio && c0 < .02 * ratio * A.px ? 0 : c0, val = csh + ratio * (A?.px || 0);
  const bid = info.deal?.root ? info.deal : null, M = bid && (info.marks || H.bidMarks(S, bid)), his = (eid) => bid && root(S, eid) === bid.root;
  const own = (eid, up, a0) => (up < 0 ? val : bid ? (his(eid) ? Math.min(val, M.px(a0)) : val) : info.kind === 'liquidation' && root(S, eid) === co.ctrl ? Math.min(val, unlifted(S, eid, co, 1)) : val), said = (eid, s) => (s < val ? `, the price before ${bid ? 'your own offer' : 'you wound it up'}` : ''); // a controller who breaks the company up is in the bidder's place
  for (const [eid, e] of books(S)) {
    for (const o of [...e.port.opt]) if (o.und.t === 'eq' && o.und.id === co.id) {
      const lab = optLabel(S, o), k1 = (o.k - csh) / (ratio || 1), s = own(eid, (o.cp === 'C' ? 1 : -1) * Math.sign(o.q), o.a0);
      if (ratio && k1 > 0 && A.id !== eid && s === val) { o.und = { t: 'eq', id: A.id }; o.k = sig(k1, 8); o.mult *= ratio; o.avg /= ratio; if (!S.flags.otc?.[A.id]) track(S, A.id); jot(S, eid, `${lab} now delivers ${sig(ratio, 4)} ${A.name} shares${csh ? ` with the cash netted against the strike` : ''}.`); } // the deliverable changes, the contract count does not
      else { const n = o.q, live = his(eid) && n < 0 && M.owed[o.id] || 0, amt = settleCash(S, eid, o, Math.max(live, intrinsic(o.cp, s, o.k))); jot(S, eid, `${lab}: ${cnt(n)} settled at ${fpx(s)}${said(eid, s)}, for ${money(amt)}.`); }
    }
    for (const w of [...e.port.swp]) {
      if (w.kind === 'trs' && w.co === co.id) {
        const s = own(eid, w.dir, w.a0), v = w.dir * w.q * (s - w.px0) + w.acc, on = ratio && A.id !== eid && s === val; if (on) { flow(S, eid, v); realize(S, eid, v, 0); Object.assign(w, { co: A.id, q: w.q * ratio, px0: A.px, acc: 0, n: w.q * ratio * A.px }); if (!S.flags.otc?.[A.id]) track(S, A.id); } else endSwap(S, eid, w, v);
        jot(S, eid, `Total return swap on ${co.name} settled at ${fpx(s)}${said(eid, s)}: ${money(v)}.${on ? ` It continues on ${A.name}.` : ''}`);
      }
      if (w.kind === 'cds' && w.co === co.id && bid && root(S, eid) === bid.root) { const v = Math.min(w.mv, swpMV(S, w)); endSwap(S, eid, w, v); jot(S, eid, `${w.dir > 0 ? 'Protection' : 'Protection sold'} on ${co.name} ended at its last mark, ${money(v)}: whoever buys the company decides what it owes.`); continue; }
      if (!gone || w.kind !== 'cds' && w.kind !== 'cdx') continue; // taken private: still a debtor, still insurable
      if (w.kind === 'cds' && w.co === co.id) { const N = successor(S, co, info, w); if (N && N.id !== eid) { w.co = N.id; w.ref = refOb(S, N)?.id || null; jot(S, eid, `Succession event: protection on ${co.name} now references ${N.name}.`); } else { const v = N ? swpMV(S, w) : w.acc; endSwap(S, eid, w, v); jot(S, eid, `Protection on ${co.name} terminated: ${N ? 'you now own the risk' : 'there is no debt left to insure'}. ${money(v)}.`); } }
      if (w.kind === 'cdx' && w.names.includes(co.id)) { const N = successor(S, co, info, null); w.names = w.names.map((x) => (x === co.id ? N?.id : x)).filter(Boolean); if (!w.names.length) endSwap(S, eid, w, w.acc); }
    }
  }
  if (S.flags.otc) delete S.flags.otc[co.id];
}
const prevDelist = H.onDelist; H.onDelist = (S, co, info) => { prevDelist?.(S, co, info); if (co && info?.kind === 'private') legal.offTape(S, co); if (co && info?.kind !== 'private' && /bankrupt|ch7|ch11|liquidat/.test(info?.kind || '') && debtsOf(S, co).some((d) => d.face > 1e-6)) creditEvent(S, co, 'bankruptcy'); delist(S, co, info || {}); };
function sweep(S) { // catches anything that vanished or defaulted without telling the desk
  for (const L of S.lmts) if (L.stage === 'closed' && L.d1 === S.day - 1 && has(S.cos, L.co) && S.cos[L.co].status !== 'dead') H.onCreditEvent(S, S.cos[L.co], 'restructuring'); // somebody always asks the committee
  const refs = new Set(), debtors = new Set(), was = { ...S.flags.otc }; for (const [eid, e] of books(S)) {
    for (const o of [...e.port.opt]) if (o.und.t === 'eq') { refs.add(o.und.id); if (o.und.id === eid) { const v = optPx(S, o); settleCash(S, eid, o, v); } } // inherited in a merger: options on oneself are closed at the mark
    for (const w of [...e.port.swp]) { if (w.kind === 'cds' || w.kind === 'trs') { if (w.co === eid) { endSwap(S, eid, w, swpMV(S, w)); continue; }
      if (w.kind === 'cds' && w.dir < 0 && root(S, w.co) === root(S, eid)) { const v = Math.min(w.mv, swpMV(S, w)); endSwap(S, eid, w, v); jot(S, eid, `Protection sold on ${nameOf(S, w.co)} ended at its last mark, ${money(v)}: whoever runs the company decides whether it pays.`); continue; } refs.add(w.co); } if (w.kind === 'cds') debtors.add(w.co); if (w.kind === 'cdx') for (const x of w.names) { refs.add(x); debtors.add(x); } }
  }
  for (const id of refs) {
    const co = S.cos[id], t = was[id]; if (!co) continue;
    if (co.status === 'ch11' && debtors.has(id)) creditEvent(S, co, 'bankruptcy'); else if (debtors.has(id) && co.dis?.why === 'missed' && S.day - co.dis.d >= 21) creditEvent(S, co, 'failure-to-pay'); // thirty days' grace, less weekends
    if (co.status === 'dead') delist(S, co, { kind: 'gone', px: 0 }); else if (co.status === 'private') delist(S, co, { kind: 'private', px: co.px });
    else if (t?.st === 'ch11' && co.status === 'public' && Math.abs(co.shares / t.sh0 - 1) > .3) delist(S, co, { kind: 'private', px: 0 }); // reorganised: the old shares were cancelled, the new ones are a different instrument
  }
}

// ---------- margin calls ----------
const freeCol = (S, eid) => (isCo(S, eid) ? ent(S, eid).cash - derivMargin(S, ent(S, eid)) : account(S, eid).excess);
// Close derivatives, worst consumer of collateral first, until the account is square. all: close everything.
export function closeOut(S, eid, all = false) {
  const e = ent(S, eid); let n = 0;
  for (let i = 0; i < 80 && live(e) && (all || freeCol(S, eid) < -1e-9); i++) {
    const P = e.port, c = [...P.opt.map((o) => ['opt', o]), ...P.fut.map((f) => ['fut', f]), ...P.swp.map((w) => ['swp', w])].map(([k, x]) => ({ k, x, r: room(S, eid, { [k]: P[k].filter((y) => y !== x) }, k === 'opt' ? optMV(S, x) : k === 'swp' ? swpMV(S, x) : 0).after })).sort((a, b) => b.r - a.r)[0];
    if (c.k === 'opt') { const q = quoteOpt(S, eid, { id: c.x.id, q: -c.x.q }); if (q.ok) fillOpts(S, eid, [q]); else settleCash(S, eid, c.x, optPx(S, c.x)); }
    else if (c.k === 'fut') { const q = quoteFut(S, eid, { c: c.x.c, exp: c.x.exp, q: -c.x.q }); if (q.mark) fillFut(S, eid, q); else break; }
    else swapClose(S, { as: eid, id: c.x.id }, true); n++;
  }
  return n;
}
function marginWatch(S) {
  const p = ent(S, 'P'); if (p.mc && S.day >= p.mc.due && live(p)) { const n = closeOut(S, 'P'); if (n) jot(S, 'P', `The clearing broker closed ${n} derivative position${n > 1 ? 's' : ''} to meet a margin call.`); }
  for (const id in S.cos) { // companies post cash. A shortfall gets three days, or none at all if the cash is gone
    const co = S.cos[id]; if (!live(co)) continue; const f = freeCol(S, id); if (f >= 0) { delete co.mcd; continue; }
    if (co.cash > 0 && (co.mcd ??= S.day + 3) > S.day) { if (co.mcd === S.day + 3 && mine(S, id)) inbox(S, { from: 'Clearing house', subj: `${co.name}: collateral call for ${money(-f)}`, body: `${co.name} is ${money(-f)} short of the cash its derivatives require. Close something or put money in within three trading days, or the clearing house will close it for you at whatever the price happens to be.`, cos: [id], pause: false, kind: 'margin' }); continue; }
    const n = closeOut(S, id); delete co.mcd; if (n && mine(S, id)) inbox(S, { from: 'Clearing house', subj: `${co.name}: positions closed`, body: `The clearing house closed ${n} position${n > 1 ? 's' : ''} at ${co.name} after an unmet collateral call. A statement is enclosed. It is not long.`, cos: [id], pause: false, kind: 'margin' });
  }
}

// ---------- the daily run ----------
function daily(S) {
  sweep(S); applyActions(S); const lines = [], notes = (eid, t) => { if (!mine(S, eid)) return; S.log.push({ d: S.day, t }); lines.push(eid === 'P' ? t : `${nameOf(S, eid)}: ${t}`); };
  corners(S); futuresDaily(S, notes); expireOptions(S, notes); swapsDaily(S, notes); marginWatch(S);
  if (lines.length) inbox(S, { from: 'Clearing house', subj: `Settlement statement, ${fmtDate(S)}`, body: lines.join('\n'), pause: false, kind: 'statement' });
  if (S.day % 5 === 4) { const h = (S.hist.cdx ||= []); h.push(sig(cdxSpread(S), 4)); if (h.length > 1600) h.shift(); } // aligned with S.hist.d
}

// ---------- reports ----------
export function derivBook(S, eid = 'P') { // every open position with mark, P&L and margin, ready for a table
  const e = ent(S, eid); if (!e) return []; const solo = (k, x) => derivMargin(S, { ...e, port: { eq: {}, debt: {}, gov: {}, opt: [], fut: [], swp: [], [k]: [x] } });
  return [...e.port.opt.map((o) => { const g = greeks(S, o), t = terms(S, o), n = o.q * t.mult / MM; return { id: o.id, kind: 'opt', label: optLabel(S, o), und: o.und, q: o.q, avg: o.avg, mark: g.px, mv: n * g.px, pnl: n * g.px - o.q * o.mult * o.avg / MM, exp: o.exp, days: o.exp - S.day, iv: g.iv, delta: n * g.delta, gamma: n * g.gamma, vega: n * g.vega, theta: n * g.theta, margin: solo('opt', o), phys: !!o.phys, adjusted: o.mult !== multOf(o.und) }; }),
    ...e.port.fut.map((f) => { const m = futMark(S, f.c, f.exp), n = f.q * f.mult / MM; return { id: f.id, kind: 'fut', label: `${CMD[f.c].name} ${fmtMY(S, f.exp)}`, und: { t: 'cmd', id: f.c }, q: f.q, avg: f.avg, mark: m, mv: (m - f.last) * n, notional: n * m, pnl: (m - f.avg) * n, exp: f.exp, days: f.exp - S.day, delta: n, margin: solo('fut', f) }; }),
    ...e.port.swp.map((w) => { const mv = swpMV(S, w); return { id: w.id, kind: w.kind, label: swapLabel(S, w), co: w.co || null, dir: w.dir, n: w.n, q: w.q, rate: w.rate ?? w.k ?? S.mac.short + w.spr, mv, paid: w.paid || 0, pnl: mv + (w.paid || 0) + (w.divs || 0), exp: w.exp, days: w.exp - S.day, margin: solo('swp', w) }; })];
}
export function bookGreeks(S, eid = 'P') { // $mm sensitivities by underlying: a 1% move, its convexity, one vol point, one day
  const e = ent(S, eid), m = {}; if (!e) return []; const at = (u) => (m[keyOf(u)] ||= { und: u, name: undName(S, u), delta1: 0, gamma1: 0, vega: 0, theta: 0 });
  for (const o of e.port.opt) { const g = greeks(S, o), t = terms(S, o), n = o.q * t.mult / MM, s = spotOf(S, o.und, o.exp), x = at(o.und); x.delta1 += n * g.delta * s * .01; x.gamma1 += n * g.gamma * (s * .01) ** 2; x.vega += n * g.vega; x.theta += n * g.theta; }
  for (const f of e.port.fut) at({ t: 'cmd', id: f.c }).delta1 += f.q * f.mult / MM * futMark(S, f.c, f.exp) * .01; for (const w of e.port.swp) if (w.kind === 'trs') at({ t: 'eq', id: w.co }).delta1 += w.dir * w.q * S.cos[w.co].px * .01;
  return Object.values(m);
}
export function hedgeNeeds(S, coId) { // what a sensible treasurer would sell or buy: a year's commodity exposure and the floating debt
  const co = has(S.cos, coId) ? S.cos[coId] : null; if (!co) return null; const x = {}; for (const s of co.segs) for (const c in IND[s.ind].cmd) x[c] = (x[c] || 0) + s.rev * IND[s.ind].cmd[c];
  const cmd = Object.keys(x).map((c) => { const per = S.cmd[c].px * CMD[c].size / MM, held = sum(co.port.fut.filter((f) => f.c === c), (f) => f.q); return { c, name: CMD[c].name, ebitda10: x[c] * .1, contracts: -Math.round(x[c] / per), held }; }).filter((r) => r.contracts).sort((a, b) => Math.abs(b.ebitda10) - Math.abs(a.ebitda10)); // ebitda10: annual EBITDA effect of a 10% rise
  const fl = sum(debtsOf(S, co).filter((d) => !d.fix), (d) => d.face), held = sum(co.port.swp.filter((w) => w.kind === 'irs'), (w) => w.dir * w.n); return { cmd, floating: fl, swapped: held, perPoint: (fl - held) * .01 };
}

const run = (f) => ({ run: (S, a) => (ent(S, a.as)?.port ? f(S, a) : no('No such account.')) });
const held = (S, a) => ent(S, a.as).port.opt.find((o) => o.id === a.id);
export default {
  daily,
  actions: {
    'opt.trade': run((S, a) => optTrade(S, a, [a])),
    'opt.combo': run((S, a) => optTrade(S, a, a.legs)),
    'opt.close': run((S, a) => { const o = held(S, a); if (!o) return no('You hold no such option.'); const n = a.q == null ? Math.abs(o.q) : Math.trunc(Math.abs(numOf(a.q))); return n > 0 && n <= Math.abs(o.q) ? optTrade(S, a, [{ id: o.id, q: -Math.sign(o.q) * n }]) : no('That is not a number of contracts you have.'); }),
    'opt.settle': run((S, a) => { const o = held(S, a); if (!o) return no('You hold no such option.'); if (o.und.t !== 'eq') return no('Index and commodity options settle in cash. Nobody wants the lumber.'); o.phys = !!a.phys; return { ok: true, msg: o.phys ? `${optLabel(S, o)} will settle in shares if it finishes in the money and the account can carry them.` : `${optLabel(S, o)} will settle in cash.` }; }),
    'opt.exercise': run((S, a) => {
      const o = held(S, a), n = a.q == null ? Math.abs(o?.q || 0) : Math.trunc(numOf(a.q)); if (!o) return no('You hold no such option.'); if (o.q < 0) return no('That option is yours to worry about, not to exercise.'); if (!(n > 0) || n > o.q) return no('That is not a number of contracts you have.');
      if (o.und.t === 'idx') return no('Index options are European. They wait for the day.'); const t = terms(S, o), v = intrinsic(o.cp, spotOf(S, o.und, o.exp), t.k); if (!(v > 0)) return no('Exercising that would be a donation.');
      const lab = optLabel(S, o); if (o.und.t === 'cmd') { const part = { ...o, q: n, ...(o.v != null ? { v: o.v * n / o.q } : {}) }; ent(S, a.as).port.opt.push(part); if (o.v != null) o.v *= 1 - n / o.q; o.q -= n; if (!o.q) ent(S, a.as).port.opt = ent(S, a.as).port.opt.filter((x) => x !== o); const amt = settleCash(S, a.as, part, v); return { ok: true, msg: `Exercised ${cnt(n)} of the ${lab} for ${money(amt)}.`, cash: amt }; }
      const x = previewExercise(S, a.as, o, n); if (!x.ok) return no(x.msg); const co = S.cos[o.und.id], px = co.px, was = knew(S, a.as, co.id); deliver(S, a.as, o, n); inside(S, a.as, co.id, x.sh * px, x.dir, was);
      return { ok: true, msg: `Exercised ${cnt(n)}: ${x.dir > 0 ? 'bought' : 'delivered'} ${sig(x.sh, 4)}m ${co.name} shares at ${fpx(t.k)}. The group owns ${pct(x.stake, 1)}.${x.timeValue * x.sh > .01 ? ` That abandoned ${money(x.timeValue * x.sh)} of time value.` : ''}`, sh: x.dir * x.sh, stake: x.stake };
    }),
    'fut.trade': run(futTrade),
    'swp.open': run(swapOpen),
    'swp.close': run((S, a) => swapClose(S, a)),
    'trs.physical': run(trsPhysical),
  },
};
