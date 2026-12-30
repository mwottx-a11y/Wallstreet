// The tape: daily price formation, order execution with price impact, worked orders, margin.
import { IND } from '../data/industries.js';
import { rnd, rndn, chance, clamp, sig, sum, money, pct, px as fpx, shs, DAYS_YR, DAYS_QTR } from './util.js';
import { H } from './hooks.js';
import { news, inbox } from './news.js';
import { ent, isCo, cash, moveShares, moveDebt, publicFloat, pos, refreshControl, realize, debtsOf, root, uid, groupOf, groupStake, controls, accrued, accruedTo } from './ledger.js';
import { capital, equityValue, hazard, repriceDebt, debtPx, debtYield, waterfall, assetVol, portMV, yld, isIG, duration, worth, carry, oldPx, askOf } from './valuation.js';
import { refreshLiquidity, outlookDaily } from './company.js';

export const WORKED = .16; // lasting share of impact when an order is spread through the day by a patient broker
export const COMM = .0004; // commission and half-spread floor, fraction of notional
// How far a price strays from the business. Sentiment is a share of industry volatility a year and fades at k a year;
// order flow is a daily amount with a memory of `days`.
export const TAPE = { sent: .21, k: .35, flow: .002, thin: 1.3, days: 55 };

// ---------- daily marks ----------
export function priceCompany(S, co) {
  const k = capital(S, co); co.ev = k.EV; co.v = k.V;
  if (co.status === 'ch11') { // equity is an out-of-the-money option on a plan
    const wf = waterfall(S, co, { ev: k.EV * .95, cash: co.cash, admin: k.EV * .05 }); co.h = 1; const o = repriceDebt(S, co, k);
    const opt = Math.max(wf.eq * .8, equityValue(k.V, k.D * 1.08, k.vol) * .16); co.p0 = co.px; co.px = Math.max(.01, opt / co.shares * Math.exp(co.flow)); co.flow = co.flow * .97 + rndn(S) * .03; if (o?.fixed && !co.pv) co.px = oldPx(co, o); return;
  }
  const wk = S.day % 5 === co.rd % 5; if (wk) refreshLiquidity(S, co);
  co.h = hazard(S, k.V, k.D, k.vol, co.liq);
  const E = Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015), I = IND[co.ind];
  co.flow = co.flow * (1 - 1 / TAPE.days) + (co.status === 'public' ? rndn(S) * TAPE.flow * (co.small ? TAPE.thin : 1) : 0);
  let p = E / co.shares * Math.exp(co.flow); if (H.dealPx) p = H.dealPx(S, co, p);
  co.p0 = co.px; co.px = Math.max(.01, p);
  // Who recovers what is worked out weekly, unless default is close or the player runs the place. The price moves every day, with the curve, with spreads and with the odds of default.
  if (wk || root(S, co.id) === 'P' || co.h > .12 || co.liq < 1 && co.debt.some((i) => S.debts[i]?.mat - S.day < DAYS_YR)) repriceDebt(S, co, k);
  else for (const i of co.debt) { const D = S.debts[i]; if (!D) continue; D.h = D.mat - S.day < DAYS_YR && co.liq > 1.3 ? co.h * .5 : co.h; D.px = debtPx(S, D, D.h, D.rec ?? .9); D.ytm = debtYield(S, D); }
}
export function sentDaily(S, co) { const v = IND[co.ind].vol, vf = Math.sqrt(S.mac.vix / 17), d = 1 / DAYS_YR; co.sent = clamp(co.sent * (1 - TAPE.k * d) + TAPE.sent * v * vf * Math.sqrt(d) * rndn(S), -1.3, 1.1); }

export function marketDaily(S) {
  let num = 0, den = 0;
  for (const id of S.order) {
    const co = S.cos[id]; if (co.status === 'dead') continue;
    outlookDaily(S, co); if (co.status !== 'ch11') sentDaily(S, co);
    const c0 = co.px * co.shares, p0 = co.px; priceCompany(S, co);
    if (co.status === 'public') { num += c0 * (co.px / p0 - 1); den += c0; }
    const vol = co.adv = co.adv * .97 + .03 * publicFloat(co) * .0052 * (1 + Math.min(6, Math.abs(co.px / p0 - 1) * 30)) * (1 + Math.min(2, co.dealV || 0));
    co.vol = vol * (.6 + .8 * rnd(S));
    if (co.mem && S.day - co.mem.d > DAYS_YR) delete co.mem; // nobody remembers a year back
    co.pd.push(sig(co.px, 5)); if (co.pd.length > 196) co.pd.shift();
    if (S.day % 5 === 4) { co.pw.push(sig(co.px, 4)); if (co.pw.length > 780) co.pw.shift(); for (const i of co.debt) { const D = S.debts[i]; if (D) { D.hist.push(sig(D.px, 4)); if (D.hist.length > 260) D.hist.shift(); } } }
  }
  const r = den ? num / den : 0; S.idx0 = S.idx; S.idx *= 1 + r; S.idxR = r;
  if (r < -.045) news(S, r < -.08 ? 'crash' : 'market_down', { val: pct(-r) }, { imp: 3 }); else if (r > .045) news(S, 'rally', { val: pct(r) }, { imp: 2 });
}

// ---------- executing trades ----------
export const cap = (co) => co.px * co.shares;
// A stock with an agreed price on it trades like a bill, with arbitrageurs on both sides: the likelier the deal, the calmer.
const pinned = (S, co) => { const d = co.deal && S.deals.find((x) => x.id === co.deal); return d && d.kind !== 'proxy' && d.odds > 0 ? 1 - .75 * Math.min(1, d.odds) : 1; };
const conc = (S, co, x, buy) => { const s = assetVol(S, co) * 1.5 / Math.sqrt(DAYS_YR) * pinned(S, co), fl = x / Math.max(publicFloat(co), 1e-6); return .75 * s * Math.sqrt(x / Math.max(co.adv, 1e-6)) + (buy ? .22 * fl * fl + .06 * fl : .10 * fl); };
// One tally of buying and one of selling per stock, and everything adds to it: shares, options at their delta, the hedge behind a swap, every leg of one ticket. What the next order pays
// depends on what has already gone through, so cutting an order into crumbs costs what sending it whole costs. co.tf is the day's, and is gone in the morning. co.mem is the player's
// group's, which the market does not forget overnight: {d: the day it was last written; b, s: shares bought and sold, fading by a tenth a day; pb, ps: what they left in the price (log),
// fading as order flow does; u: shares held times what the group's own later trading has added to them; k: shares traded in blocks;
// c: what a company it runs has done to its own price (sway.js), up or down; n: the part of c that is news, which is in co.sent and not in co.flow}.
export const LAST = 1 - 1 / TAPE.days; const KEEP = .9, NONE = { b: 0, s: 0, pb: 0, ps: 0, u: 0, k: 0, c: 0, n: 0 }, mine = (S, eid) => eid === 'P' || root(S, eid) === 'P';
const older = (m, n) => { const f = KEEP ** n, g = LAST ** n; return { b: m.b * f, s: m.s * f, pb: m.pb * g, ps: m.ps * g, u: m.u * g, k: m.k * f, c: (m.c || 0) * g, n: (m.n || 0) * g }; }, memory = (S, co) => (co.mem ? older(co.mem, S.day - co.mem.d) : NONE);
export const held = (S, co) => { let q = pos(S, 'P', co.id); for (const id of groupOf(S, 'P')) q += pos(S, id, co.id); return q + (H.synthetic?.(S, co) || 0); }; // the player's group in shares: owned or short, by swap, and in options at their delta
export const lean = (S, co) => { const m = memory(S, co); return m.pb - m.ps + m.c; }; // how far the group's own trading, and what its company did, holds the price up or down at the moment (log)
export const stirred = (S, co) => memory(S, co).c; // the company's part of that
export const stir = (S, co, push, who, news = false) => { if (push && mine(S, who)) { const m = memory(S, co); co.mem = { ...m, d: S.day, c: m.c + push, n: m.n + (news ? push : 0) }; } }; // a company the group runs has moved its own price
// The next n shares in one direction. im: the concession they add. wait: what earlier orders have added that is not in the price on the screen, and has to be met again. own: a group
// getting out finds that buyers look through whatever its own later trading did for the shares it already had, and nobody trades with it at a price its company has just moved its way. done: shares taken by earlier legs of the same ticket.
function depth(S, co, q, m, Q, { done = 0, worked = false, desk = false } = {}) { // desk: a contract being closed, from which the derivatives desk takes what the company did by itself (undone)
  const b = q > 0, n = Math.abs(q), t = co.tf?.d === S.day ? (b ? co.tf.b : co.tf.s) : 0, y = b ? m.b : m.s, x = t + y + done, c = (z) => clamp(conc(S, co, z, b), 0, .65), im = clamp(conc(S, co, x + n, b) - conc(S, co, x, b), 0, .65);
  const own = m.u > 0 && Q * q < 0 ? Math.min(m.u / Math.abs(Q), Math.max(0, Math.sign(Q) * (m.pb - m.ps))) * Math.min(1, Math.abs(Q) / n) : 0, co_ = desk ? 0 : Math.max(0, b ? -m.c : m.c);
  return { im, own: own + co_, wait: Math.max(c(x) * .25, worked || m === NONE && !done ? 0 : c(x) - (c(t + y) - c(y)) * .75 - (b ? m.pb : m.ps)) };
}
const after = (m, q, push, Q, begun = 0) => ({ b: m.b + Math.max(0, q), s: m.s + Math.max(0, -q), pb: m.pb + Math.max(0, push), ps: m.ps + Math.max(0, -push), k: m.k, c: m.c, n: m.n, u: Q * q < 0 ? m.u * Math.max(0, 1 - Math.abs(q / Q)) : m.u + Math.max(0, push * Math.sign(Q) * Math.max(0, Math.abs(Q) - begun)) }); // Q: held before. begun: how much of it this same order has bought on earlier days, which is one purchase and not a lift to an earlier one
// Books q shares bought (or sold) on the tape, and the lasting move they made. Call it once the position and the price have changed.
export function traded(S, co, q, push, eid, { Q = null, begun = 0 } = {}) { // Q: what the group held before, if more than this has changed since
  if (!q) return; if (mine(S, eid)) { co.mem = { d: S.day, ...after(memory(S, co), q, push, Q ?? held(S, co) - q, begun) }; return; }
  if (co.tf?.d !== S.day) co.tf = { d: S.day, b: 0, s: 0 }; co.tf[q > 0 ? 'b' : 's'] += Math.abs(q);
}
// A block changes hands off the screen, so it is not in the way of the next order, but the print is news, once: a full one takes 1% of the company, and cutting a block up prints no more.
export function printed(S, co, q, off, eid) {
  if (!mine(S, eid)) return; const m = memory(S, co), full = (z) => Math.min(1, z / (.01 * co.shares)), push = clamp(off * .12, -.03, .03) * (full(m.k + Math.abs(q)) - full(m.k)), Q = held(S, co) - q, x = after(m, q, push, Q);
  co.flow += push; co.mem = { d: S.day, ...x, b: m.b, s: m.s, k: m.k + Math.abs(q), u: x.u + (Q * q < 0 ? Math.max(0, push * (Q + q)) : 0) };
}
// The price a contract that gains when the shares rise (side 1) or fall (-1) is settled against in cash: the market, less what the group's own later trading did for it. gone(): and that much of it is spent.
// px, ago: or another price, that of so many days back, when more of the lift was still in it.
export const unlifted = (S, eid, co, side, px = co.px, ago = 0) => { if (!co.mem || !mine(S, eid)) return px; const m = memory(S, co), Q = held(S, co), x = Q * side > 0 ? Math.min(m.u / Math.abs(Q), Math.max(0, side * (m.pb - m.ps))) / LAST ** ago : 0; return x > .0025 ? px * Math.exp(-side * x) : px; };
// What he decides can also move order flow in ways no tally has: the premium that goes home when he calls off an offer, a greenmailer paid. That is no reason to trade shares with him at another price, but it is
// one more thing a contract is not paid for. co.own: {d, x} what is left of it in the price (log). untold() is measured before and after his every decision (sim.js act).
// doings(): that, and what his companies did. since0(): the part of it a contract was opened at, on the side it gains from (what stood the other way it paid for). undone(): how much has gone its way since.
export const untold = (S, co) => { const m = memory(S, co); return co.flow - (m.pb - m.ps) - (m.c - m.n); };
export const ownPush = (S, co) => (co.own ? co.own.x * LAST ** (S.day - co.own.d) : 0);
export const nudge = (S, co, x) => { if (Math.abs(x) > 1e-4) co.own = { d: S.day, x: ownPush(S, co) + x }; };
export const doings = (S, co) => ownPush(S, co) + stirred(S, co), since0 = (S, co, side) => { const c = stirred(S, co); return ownPush(S, co) + (c * side > 0 ? c : 0); };
export const undone = (S, eid, co, side, a0 = 0) => { const x = mine(S, eid) ? doings(S, co) - a0 : 0; return x * side > .0025 ? x : 0; };
export const gone = (S, eid, co, Q) => { if (co.mem && mine(S, eid) && Q) { const m = memory(S, co); co.mem = { d: S.day, ...m, u: m.u * clamp(held(S, co) / Q, 0, 1) }; } };
export const meet = (S, co, q, eid = 'P', o) => { const m = memory(S, co), us = co.mem && mine(S, eid); return depth(S, co, q, us || !m.c ? m : { ...m, c: 0 }, us ? held(S, co) : 0, o); };
export const impact = (S, co, q, worked = false) => { const b = q > 0, m = worked ? NONE : memory(S, co), x = (co.tf?.d === S.day ? (b ? co.tf.b : co.tf.s) : 0) + (b ? m.b : m.s); return clamp(conc(S, co, x + Math.abs(q), b) - conc(S, co, x, b), 0, .65); }; // extra concession for the next q shares. worked: for moved(), a day's slice of a worked order leans on the price as the day's volume alone would have it
// Most of the concession fades. What stays on the screen after the order is done: the move a ticket or a toast should quote.
export const moved = (im, side = 1, worked = false) => Math.exp(Math.sign(side) * im * (worked ? WORKED : .75)) - 1;
const toll = (S, co, x) => x.im * .62 + x.wait + x.own + (co.small ? .004 : .0012) * pinned(S, co); // average along the path, measured from the price on the screen
export function quoteEq(S, co, q, eid = 'P', o) { // own: how much of the gap to the screen is the group's own lifting of what it held (or, for a short, pushing down)
  const n = Math.abs(q), x = meet(S, co, q, eid, o), avg = co.px * Math.max(.05, 1 + Math.sign(q) * toll(S, co, x));
  return { avg, impact: x.im, own: x.own, notional: n * avg, fee: n * avg * COMM, days: n / Math.max(co.adv, 1e-9), maxBuy: publicFloat(co) };
}
export const actWhy = (x) => (x ? `What companies you run have done lately has moved the price ${pct(Math.abs(x), 1)} your way, and that will wear off. The desk does not pay for it.` : '');
export const ownWhy = (own, side) => (own > .0025 ? `The group's own later ${side > 0 ? 'buying' : 'selling'} has moved the price ${pct(own, 1)} its way, counting what the company did on its orders. Whoever takes the other side looks through that and does not pay for it.` : ''); // side: 1 for getting out of a long position, -1 out of a short one
// What a worked order should cost: the same pricing walked forward a day at a time, with order flow fading as it does. Pure.
export function workPath(S, co, side, q, part = .2) {
  const day = Math.max(co.adv * part, 1e-9), n = Math.max(1, Math.ceil(q / day - 1e-9)), c = { ...co, tf: null }; let m = memory(S, co), Q = held(S, co), flow = co.flow, cost = 0;
  for (let d = 0; d < Math.min(n, 1040); d++) {
    m = older(m, 1); flow *= LAST; const z = side * (d === n - 1 ? q - (n - 1) * day : Math.min(day, q)), x = depth(S, c, z, m, Q, { worked: true }), px = co.px * Math.exp(flow - co.flow);
    cost += Math.abs(z) * px * (1 + side * toll(S, c, x)); const push = side * impact(S, c, z, true) * WORKED; flow += push; m = after(m, z, push, Q, d * day); Q += z;
  }
  return { days: n, avg: cost / Math.min(q, day * 1040), cost, slice: Math.min(day, q) };
}
export function tradeEq(S, eid, coId, q, opts = {}) { // q>0 buy, q<0 sell. Allows shorts for people only.
  const co = S.cos[coId], e = ent(S, eid); if (!co || !e || !q || !isFinite(q)) return { ok: false, msg: 'No such trade.' };
  if (co.status === 'dead' || co.status === 'private') return { ok: false, msg: `${co.name} does not trade.` };
  const have = pos(S, eid, coId);
  if (eid === coId) return { ok: false, msg: 'A company buys its own stock through a buyback, not a trade.' };
  if (q > 0) { const mx = publicFloat(co); if (mx < 1e-6) return { ok: false, msg: 'There is no float left to buy.' }; q = Math.min(q, mx * .98); }
  if (q < 0 && have + q < -1e-9) { if (isCo(S, eid)) return { ok: false, msg: 'Companies may not sell short.' }; const lend = publicFloat(co) * .35 - (co.short || 0); if (-(have + q) > Math.max(0, lend) + Math.max(0, -have)) return { ok: false, msg: `No borrow: only ${sig(Math.max(0, lend), 3)}m shares can be located.` }; }
  const Q = quoteEq(S, co, q, eid, opts); if (opts.limit && (q > 0 ? Q.avg > opts.limit : Q.avg < opts.limit)) return { ok: false, msg: 'Away from your limit.' };
  const cost = q * Q.avg, fee = Math.abs(cost) * COMM;
  if (q > 0 && !opts.force && cost + fee > buyingPower(S, eid, co) + 1e-6) return { ok: false, msg: `Not enough buying power: need ${money(cost)}, have ${money(buyingPower(S, eid, co))}.` };
  const gain = moveShares(S, eid, co, q, Q.avg); cash(S, eid, -cost - fee, isCo(S, eid) ? 'inv' : 'trade');
  const mv = moved(opts.worked ? impact(S, co, q, true) : Q.impact, q, opts.worked), push = Math.log1p(mv); co.flow += push; co.px *= 1 + mv; traded(S, co, q, push, eid, opts);
  refreshControl(S, co);
  return { ok: true, q, avg: Q.avg, impact: Q.impact, moved: mv, fee, gain };
}
// A bidder may not sell into the price its own offer made. Returns the open offer eid's group has announced for a
// company, or null if there is none or a rival has topped it, because taking the other side's money is legitimate.
export function ownBid(S, eid, coId) {
  const on = S.deals.filter((d) => d.tgt === coId && d.kind !== 'proxy' && d.announced !== false), g = root(S, eid), v = (d) => (d.cash || 0) + (d.stock ? d.stock.ratio * (S.cos[d.stock.co]?.px || 0) : 0) || d.px || 0;
  const mine = on.filter((d) => d.root === g).sort((a, b) => v(b) - v(a))[0]; return mine && !on.some((d) => d.root !== g && v(d) > v(mine)) ? mine : null;
}
export function tradeDebt(S, eid, debtId, face, opts = {}) { // face>0 buy. avg is the clean price; moveDebt settles ai, the accrued interest that goes with it
  const D = S.debts[debtId], e = ent(S, eid); if (!D || !e || !face) return { ok: false, msg: 'No such bond.' };
  const co = S.cos[D.co], ds = clamp(.0015 + (1 - Math.min(D.px, 1)) * .03 + (D.face < 200 ? .004 : 0), .001, .03);
  if (D.kind === 'RCF') return { ok: false, msg: 'Revolver commitments do not trade.' };
  if (D.pv && co.status !== 'ch11') return { ok: false, msg: 'There is no market in it. The agent will look for somebody, if you ask on its page.' }; // in court it is a claim, and people buy claims
  if (face > 0) {
    const forSale = sum(Object.keys(D.holders).filter((k) => k !== eid && (k === 'ST' || S.ents[k]?.kind === 'credit')), (k) => D.holders[k] * (k === 'ST' ? .85 : .55)); face = Math.min(face, forSale); if (face < 1e-6) return { ok: false, msg: 'No one is offering.' };
    const frac = face / D.face, ask = askOf(S, eid, D), avg = ask * (1 + ds + .10 * frac * (2 - Math.min(ask, 1))), ai = accrued(S, D), cost = face * avg; if (!opts.force && cost + face * ai > buyingPower(S, eid, D) + 1e-6) return { ok: false, msg: `Not enough buying power: need ${money(cost + face * ai)}.` };
    let left = face; const src = Object.keys(D.holders).filter((k) => k !== eid && (k === 'ST' || S.ents[k]?.kind === 'credit')).sort((a, b) => (a === 'ST' ? -1 : b === 'ST' ? 1 : D.holders[b] - D.holders[a]));
    for (const k of src) { const f = Math.min(left, D.holders[k] * (k === 'ST' ? .85 : .55)); if (f <= 0) continue; moveDebt(S, k, eid, D, f, avg); if (ent(S, k)) cash(S, k, f * avg, 'trade'); left -= f; if (left < 1e-9) break; }
    cash(S, eid, -cost, isCo(S, eid) ? 'inv' : 'trade'); D.px *= 1 + .06 * frac; return { ok: true, q: face, avg, ai: face * ai };
  }
  face = Math.min(-face, D.holders[eid] || 0); if (face <= 0) return { ok: false, msg: 'You do not own that.' };
  const frac = face / D.face, avg = D.px * (1 - ds - .12 * frac), ai = accrued(S, D); moveDebt(S, eid, 'ST', D, face, avg); cash(S, eid, face * avg, isCo(S, eid) ? 'inv' : 'trade'); D.px *= 1 - .05 * frac; return { ok: true, q: -face, avg, ai: face * ai };
}
export function tradeGov(S, eid, id, face) {
  const g = S.govs[id], e = ent(S, eid); if (!g || !e || !face) return { ok: false, msg: 'No such issue.' };
  const p = e.port.gov[id], avg = g.px * (1 + Math.sign(face) * .00015);
  if (face > 0) { if (face * avg > buyingPower(S, eid, g) + 1e-6) return { ok: false, msg: 'Not enough buying power.' }; if (p) { p.day = (p.day * p.q + S.day * face) / (p.q + face); p.q += face; p.cost += face * avg; } else e.port.gov[id] = { q: face, cost: face * avg, day: S.day }; }
  else { if (!p) return { ok: false, msg: 'You do not own that.' }; face = -Math.min(-face, p.q); const c = p.cost / p.q; realize(S, eid, -face * (avg - c), S.day - p.day); p.cost += face * c; p.q += face; if (p.q < 1e-9) delete e.port.gov[id]; }
  cash(S, eid, -face * avg, isCo(S, eid) ? 'inv' : 'trade'); return { ok: true, q: face, avg };
}

// ---------- worked orders ----------
export function placeOrder(S, o) { const x = { id: uid(S, 'o'), eid: 'P', co: null, side: 1, q: 0, done: 0, cost: 0, part: .2, limit: null, d: S.day, exp: S.day + 130, ...o }; S.orders.push(x); return x; }
export function ordersDaily(S) {
  const took = {}; // several orders of one group for the same shares split a day's volume between them
  for (const o of [...S.orders]) {
    const co = S.cos[o.co], drop = (why) => { S.orders = S.orders.filter((x) => x !== o); o.end = why; if (o.eid === 'P' || root(S, o.eid) === 'P') S.log.push({ d: S.day, t: `${o.side > 0 ? 'Buy' : 'Sell'} order in ${co?.name || o.co} ${why}: ${sig(o.done, 4)}m of ${sig(o.q, 4)}m shares at ${o.done ? fpx(o.cost / o.done) : 'n/a'}.` }); };
    if (!co || co.status === 'dead' || co.status === 'private') { drop('cancelled'); continue; } if (S.day > o.exp) { drop('expired'); continue; }
    if (o.limit && (o.side > 0 ? co.px > o.limit : co.px < o.limit) || o.side < 0 && ownBid(S, o.eid, o.co)) continue; // a sell order waits while its owner is bidding for the company
    const w = mine(S, o.eid) ? `${o.co}${o.side}` : null; let q = Math.min(o.q - o.done, co.vol * o.part - (took[w] || 0)); if (w && took[w] && q < 1e-7) continue; if (o.side > 0 && publicFloat(co) < q * 1.02) q = publicFloat(co) * .5; if (o.side < 0 && !o.short) q = Math.min(q, Math.max(0, pos(S, o.eid, o.co)));
    if (o.side > 0 && q > 1e-7) { q = Math.min(q, (H.buyRoom?.(S, o.eid, co) ?? Infinity) + Math.max(0, -pos(S, o.eid, o.co))); if (q < 1e-7) continue; } // resting at the antitrust line until the waiting period ends
    if (q < 1e-7) { drop(o.done ? 'finished early' : 'cancelled'); continue; }
    const r = tradeEq(S, o.eid, o.co, o.side * q, { worked: true, begun: o.done }); if (!r.ok) { drop(`stopped (${r.msg})`); continue; }
    if (w) took[w] = (took[w] || 0) + Math.abs(r.q); o.done += Math.abs(r.q); o.cost += Math.abs(r.q) * r.avg; if (o.done >= o.q * .9999) drop('filled');
  }
}

// ---------- margin ----------
// Requirement by asset. People may borrow against marketable assets; companies may not (they have
// lenders for that), so for a company buying power is simply its free cash.
export function eqReq(S, co, q) { // maintenance fraction for a stock position
  let r = .27 + clamp((assetVol(S, co) - .18) * .9, 0, .3); if (co.px < 5) r += .15; if (co.px < 1.5 || co.status === 'ch11') r = 1; if (Math.abs(q) / co.shares > .1) r = Math.max(r, .5); if (co.status === 'private' || co.pv) r = 1; return Math.min(1, q < 0 ? r + .12 : r);
}
const debtReq = (S, D) => { const co = S.cos[D.co]; return D.pv ? 1 : co.status === 'ch11' || D.px < .6 ? .65 : isIG(co.rat) ? .14 : D.px < .85 ? .45 : .28; };
export function account(S, eid) { // snapshot: assets, loan, requirement, excess, buying power base
  const e = ent(S, eid), P = e.port; let eqL = 0, eqS = 0, debt = 0, gov = 0, req = 0;
  for (const k in P.eq) { const co = S.cos[k]; if (!co) continue; const v = P.eq[k].q * (co.pv ? worth(S, e, co) : co.px); if (v >= 0) eqL += v; else eqS += v; req += Math.abs(v) * eqReq(S, co, P.eq[k].q); }
  for (const k in P.debt) { const D = S.debts[k]; if (!D) continue; const v = P.debt[k].q * (D.pv ? carry(S, e, D) : D.px); debt += v; req += v * debtReq(S, D); }
  for (const k in P.gov) { const g = S.govs[k]; if (!g) continue; const v = P.gov[k].q * g.px; gov += v; req += v * clamp(.01 + g.T * .0025, .01, .08); }
  let muni = 0; for (const k in P.muni) { const b = S.muni?.bd[k]; if (!b) continue; const v = P.muni[k].q * b.px; muni += v; req += v * H.muniReq(S, b); }
  const accr = accruedTo(S, eid), deriv = H.derivMV?.(S, e) || 0, dreq = H.derivMargin?.(S, e) || 0, tax = accruedTax(S, eid, accr); req += dreq; debt += accr; // interest earned but not yet paid is an asset, and is taxed like the coupon it will become
  const equity = e.cash + eqL + eqS + debt + gov + muni + deriv;
  return { cash: e.cash, eqL, eqS, debt, accr, gov, muni, deriv, dreq, equity, req, excess: equity - req - tax, tax, nw: equity - tax, loan: Math.max(0, -e.cash) };
}
export const netWorth = (S, eid) => account(S, eid).nw;
export function buyingPower(S, eid, asset = null) {
  const e = ent(S, eid); if (!e) return 0;
  if (isCo(S, eid)) return Math.max(0, e.cash - (H.derivMargin?.(S, e) || 0));
  if (e.kind === 'credit') return 1e9;
  const a = account(S, eid), sh = asset?.shares ? Math.max(0, -pos(S, eid, asset.id)) * asset.px : 0; if (sh > 0) return sh * 1.3 + Math.max(0, a.excess + sh * eqReq(S, asset, -1)) / Math.max(.5, eqReq(S, asset, 1)) * .98; // buying back a short frees its requirement, so a margin call never stands in the way
  if (a.excess <= 0) return Math.max(0, Math.min(e.cash, a.excess));
  if (asset?.pl) return Math.max(0, a.excess / clamp(1.25 * H.muniReq(S, asset), .25, 1) * .98); // a municipal bond
  let r = .5; if (asset?.cpn !== undefined && asset.bench) r = clamp(.01 + asset.T * .0025, .02, .1); else if (asset?.rank !== undefined) r = Math.max(debtReq(S, asset), .2); else if (asset?.shares) r = Math.max(.5, eqReq(S, asset, 1));
  return Math.max(0, a.excess / r * .98);
}
// ---------- personal tax ----------
export const PTAX = { st: .37, lt: .20, ord: .37, div: .20 };
export function accruedTax(S, eid, more = 0) { const t = ent(S, eid)?.tax; if (!t) return 0; let st = t.st, lt = t.lt - (t.carry || 0); if (st < 0) { lt += st; st = 0; } else if (lt < 0) { st += lt; lt = 0; } return Math.max(0, st) * PTAX.st + Math.max(0, lt) * PTAX.lt + Math.max(0, t.ord + more) * PTAX.ord + Math.max(0, t.div) * PTAX.div; }
export function settleTax(S, eid) { // annual, on the last trading day of the year. Losses carry forward, and so does investment interest beyond investment income (section 163(d)), which includes accrued interest bought with a bond
  const e = ent(S, eid), t = e.tax, due = accruedTax(S, eid), net = t.st + t.lt - (t.carry || 0); if (due > 0) cash(S, eid, -due, 'tax'); t.paid += due; e.tax = { st: 0, lt: 0, ord: Math.min(0, t.ord), div: 0, carry: net < 0 ? -net : 0, paid: t.paid, last: due }; return due;
}
export function borrowFee(co, more = 0) { const u = ((co.short || 0) + more) / Math.max(publicFloat(co) + more, 1e-6); return .004 + (u > .1 ? (u - .1) * 1.2 : 0); } // what lenders of the shares charge a year. more: shares about to be sold short, which whoever buys them will lend again
export function carryDaily(S, eid) { // interest on cash balances, stock borrow
  const e = ent(S, eid); if (e.kind === 'credit' || e.kind === 'block') return; const s = S.mac.short, d = 1 / DAYS_YR;
  // Interest on a loan that carries exempt bonds is not deductible (section 265(a)(2)). Exempt bonds pledged for a loan are direct evidence of the purpose (Rev. Proc. 72-18, section 3.03), and in a margin account everything is pledged: the game takes the step from there that every dollar of loan up to their value counts.
  if (e.cash < 0 && e.port.muni) { let v = 0; for (const k in e.port.muni) { const b = S.muni?.bd[k]; if (b && !b.tx) v += e.port.muni[k].q * b.px; } const x = -e.cash * (s + (e.cash < -500 ? .0125 : .02)) * d * Math.min(1, v / -e.cash); e.tax.ord += x; S.muni.ex.dis += x; } // put back, because the line below takes all of it off
  if (e.cash > 0) { const x = e.cash * Math.max(0, s - .003) * d; e.cash += x; e.tax.ord += x; e.cf.int = (e.cf.int || 0) + x; } else if (e.cash < 0) { const x = -e.cash * (s + (e.cash < -500 ? .0125 : .02)) * d; e.cash -= x; e.tax.ord -= x; e.cf.int = (e.cf.int || 0) - x; }
  for (const k in e.port.eq) { const p = e.port.eq[k]; if (p.q < 0) { const co = S.cos[k], x = -p.q * co.px * borrowFee(co) * d; e.cash -= x; e.cf.fee = (e.cf.fee || 0) - x; } }
}
export function marginDaily(S, eid) {
  const e = ent(S, eid), a = account(S, eid); if (a.excess >= 0) { e.mc = null; return; }
  if (!e.mc) { e.mc = { d: S.day, due: S.day + 3 }; if (eid === 'P') { news(S, 'margin_call', { who: e.name, amt: money(-a.excess) }, { imp: 2 }); inbox(S, { from: 'Prime brokerage', subj: `Margin call: ${money(-a.excess)}`, body: `Your account is ${money(-a.excess)} under its maintenance requirement. Post cash or cut positions within three trading days. After that we choose what to sell, and we do not choose well.`, exp: S.day + 3, kind: 'margin' }); } return; }
  if (S.day >= e.mc.due) liquidate(S, eid, -a.excess * 1.15);
}
export function liquidate(S, eid, need) { // broker sells the most liquid things first
  const e = ent(S, eid), did = []; let n = 0;
  for (const k of Object.keys(e.port.gov)) { if (need <= 0) break; const g = S.govs[k], q0 = e.port.gov[k].q; if (tradeGov(S, eid, k, -q0).ok) did.push(`sold ${money(q0)} of the ${g.name}`); need -= g.px * .02; }
  const L = Object.keys(e.port.eq).map((k) => ({ co: S.cos[k], q: e.port.eq[k].q })).filter((x) => x.co.status !== 'private').sort((a, b) => Math.abs(a.q) / a.co.adv - Math.abs(b.q) / b.co.adv);
  for (const x of L) { if (account(S, eid).excess > 0) break; const r = eqReq(S, x.co, x.q), v = Math.abs(x.q) * x.co.px, f = clamp(need / Math.max(v * r, 1e-6), .1, 1); const t = tradeEq(S, eid, x.co.id, -x.q * f, { force: true }); if (t.ok) { n++; need -= v * f * r; did.push(`${t.q > 0 ? 'bought back' : 'sold'} ${shs(Math.abs(t.q))} ${x.co.name} at ${fpx(t.avg)}`); } }
  for (const k of Object.keys(e.port.debt)) { if (account(S, eid).excess > 0) break; const q0 = e.port.debt[k].q, D = S.debts[k]; if (tradeDebt(S, eid, k, -q0).ok) { n++; did.push(`sold ${money(q0)} face of ${S.cos[D.co].name} ${D.name}`); } }
  for (const { k, v } of Object.keys(e.port.muni || {}).map((k) => ({ k, v: e.port.muni[k].q * S.muni.bd[k].px })).sort((x, y) => y.v - x.v)) { if (account(S, eid).excess > 0) break; const r = H.sellMuni(S, k, e.port.muni[k].q); if (r.ok) { n++; did.push(r.msg.split(', for')[0].split('. ')[0].replace(/^Sold/, 'sold')); } }
  if (eid === 'P' && did.length) inbox(S, { from: 'Prime brokerage', subj: 'We have closed some of your positions', kind: 'margin', body: `The call went unanswered, so we ${did.join('; ')}. The account is ${account(S, eid).excess >= 0 ? 'back above its requirement' : 'still short, and we shall go on tomorrow'}.` });
  if (eid === 'P' && n) S.log.push({ d: S.day, t: `Prime broker sold down ${n} position${n > 1 ? 's' : ''} to meet a margin call.` });
}
