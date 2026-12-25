// The tape: daily price formation, order execution with price impact, worked orders, margin.
import { IND } from '../data/industries.js';
import { rnd, rndn, chance, clamp, sig, sum, money, pct, px as fpx, shs, DAYS_YR, DAYS_QTR } from './util.js';
import { H } from './hooks.js';
import { news, inbox } from './news.js';
import { ent, isCo, cash, moveShares, moveDebt, publicFloat, pos, refreshControl, realize, debtsOf, root, uid, groupStake, controls, accrued, accruedTo } from './ledger.js';
import { capital, equityValue, hazard, repriceDebt, debtPx, debtYield, waterfall, assetVol, portMV, yld, isIG, duration } from './valuation.js';
import { refreshLiquidity, outlookDaily } from './company.js';

export const WORKED = .16; // lasting share of impact when an order is spread through the day by a patient broker
export const COMM = .0004; // commission and half-spread floor, fraction of notional
// How far a price strays from the business. Sentiment is a share of industry volatility a year and fades at k a year;
// order flow is a daily amount with a memory of `days`.
export const TAPE = { sent: .28, k: .5, flow: .002, thin: 1.3, days: 55 };

// ---------- daily marks ----------
export function priceCompany(S, co) {
  const k = capital(S, co); co.ev = k.EV; co.v = k.V;
  if (co.status === 'ch11') { // equity is an out-of-the-money option on a plan
    const wf = waterfall(S, co, { ev: k.EV * .95, cash: co.cash, admin: k.EV * .05 }); co.h = 1; repriceDebt(S, co, k);
    const opt = Math.max(wf.eq * .8, equityValue(k.V, k.D * 1.08, k.vol) * .16); co.p0 = co.px; co.px = Math.max(.01, opt / co.shares * Math.exp(co.flow)); co.flow = co.flow * .97 + rndn(S) * .03; return;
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
    co.pd.push(sig(co.px, 5)); if (co.pd.length > 196) co.pd.shift();
    if (S.day % 5 === 4) { co.pw.push(sig(co.px, 4)); if (co.pw.length > 780) co.pw.shift(); for (const i of co.debt) { const D = S.debts[i]; if (D) { D.hist.push(sig(D.px, 4)); if (D.hist.length > 260) D.hist.shift(); } } }
  }
  const r = den ? num / den : 0; S.idx0 = S.idx; S.idx *= 1 + r; S.idxR = r;
  if (r < -.045) news(S, r < -.08 ? 'crash' : 'market_down', { val: pct(-r) }, { imp: 3 }); else if (r > .045) news(S, 'rally', { val: pct(r) }, { imp: 2 });
}

// ---------- executing trades ----------
export const cap = (co) => co.px * co.shares;
// Price concession after x shares have changed hands in one direction today. Cumulative within the
// day, so slicing an order into crumbs before lunch costs the same as sending it whole.
// A stock with an agreed price on it trades like a bill, with arbitrageurs on both sides: the likelier the deal, the calmer.
const pinned = (S, co) => { const d = co.deal && S.deals.find((x) => x.id === co.deal); return d && d.kind !== 'proxy' && d.odds > 0 ? 1 - .75 * Math.min(1, d.odds) : 1; };
const conc = (S, co, x, buy) => { const s = assetVol(S, co) * 1.5 / Math.sqrt(DAYS_YR) * pinned(S, co), fl = x / Math.max(publicFloat(co), 1e-6); return .75 * s * Math.sqrt(x / Math.max(co.adv, 1e-6)) + (buy ? .22 * fl * fl + .06 * fl : .10 * fl); };
const today = (S, co, buy) => (co.tf?.d === S.day ? (buy ? co.tf.b : co.tf.s) : 0);
export function impact(S, co, q) { const b = q > 0, x = today(S, co, b); return clamp(conc(S, co, x + Math.abs(q), b) - conc(S, co, x, b), 0, .65); } // extra concession for the next q shares
// Most of the concession fades. What stays on the screen after the order is done: the move a ticket or a toast should quote.
export const moved = (im, side = 1, worked = false) => Math.exp(Math.sign(side) * im * (worked ? WORKED : .75)) - 1;
export function quoteEq(S, co, q) {
  const d = Math.sign(q), b = q > 0, n = Math.abs(q), x = today(S, co, b), im = impact(S, co, q), sp = (co.small ? .004 : .0012) * pinned(S, co);
  // average along the path from x to x+n, measured from the current price, which already carries the lasting part of x
  const avg = co.px * (1 + d * (im * .62 + clamp(conc(S, co, x, b), 0, .65) * .25 + sp));
  return { avg, impact: im, notional: n * avg, fee: n * avg * COMM, days: n / Math.max(co.adv, 1e-9), maxBuy: publicFloat(co) };
}
export function tradeEq(S, eid, coId, q, opts = {}) { // q>0 buy, q<0 sell. Allows shorts for people only.
  const co = S.cos[coId], e = ent(S, eid); if (!co || !e || !q || !isFinite(q)) return { ok: false, msg: 'No such trade.' };
  if (co.status === 'dead' || co.status === 'private') return { ok: false, msg: `${co.name} does not trade.` };
  const have = pos(S, eid, coId);
  if (eid === coId) return { ok: false, msg: 'A company buys its own stock through a buyback, not a trade.' };
  if (q > 0) { const mx = publicFloat(co); if (mx < 1e-6) return { ok: false, msg: 'There is no float left to buy.' }; q = Math.min(q, mx * .98); }
  if (q < 0 && have + q < -1e-9) { if (isCo(S, eid)) return { ok: false, msg: 'Companies may not sell short.' }; const lend = publicFloat(co) * .35 - (co.short || 0); if (-(have + q) > Math.max(0, lend) + Math.max(0, -have)) return { ok: false, msg: `No borrow: only ${sig(Math.max(0, lend), 3)}m shares can be located.` }; }
  const Q = quoteEq(S, co, q); if (opts.limit && (q > 0 ? Q.avg > opts.limit : Q.avg < opts.limit)) return { ok: false, msg: 'Away from your limit.' };
  const cost = q * Q.avg, fee = Math.abs(cost) * COMM;
  if (q > 0 && !opts.force && cost + fee > buyingPower(S, eid, co) + 1e-6) return { ok: false, msg: `Not enough buying power: need ${money(cost)}, have ${money(buyingPower(S, eid, co))}.` };
  const gain = moveShares(S, eid, co, q, Q.avg); cash(S, eid, -cost - fee, isCo(S, eid) ? 'inv' : 'trade');
  if (co.tf?.d !== S.day) co.tf = { d: S.day, b: 0, s: 0 }; co.tf[q > 0 ? 'b' : 's'] += Math.abs(q);
  const mv = moved(Q.impact, q, opts.worked); co.flow += Math.log1p(mv); co.px *= 1 + mv;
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
  if (face > 0) {
    const forSale = sum(Object.keys(D.holders).filter((k) => k !== eid && (k === 'ST' || S.ents[k]?.kind === 'credit')), (k) => D.holders[k] * (k === 'ST' ? .85 : .55)); face = Math.min(face, forSale); if (face < 1e-6) return { ok: false, msg: 'No one is offering.' };
    const frac = face / D.face, avg = D.px * (1 + ds + .10 * frac * (2 - Math.min(D.px, 1))), ai = accrued(S, D), cost = face * avg; if (!opts.force && cost + face * ai > buyingPower(S, eid, D) + 1e-6) return { ok: false, msg: `Not enough buying power: need ${money(cost + face * ai)}.` };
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
  for (const o of [...S.orders]) {
    const co = S.cos[o.co], drop = (why) => { S.orders = S.orders.filter((x) => x !== o); o.end = why; if (o.eid === 'P' || root(S, o.eid) === 'P') S.log.push({ d: S.day, t: `${o.side > 0 ? 'Buy' : 'Sell'} order in ${co?.name || o.co} ${why}: ${sig(o.done, 4)}m of ${sig(o.q, 4)}m shares at ${o.done ? fpx(o.cost / o.done) : 'n/a'}.` }); };
    if (!co || co.status === 'dead' || co.status === 'private') { drop('cancelled'); continue; } if (S.day > o.exp) { drop('expired'); continue; }
    if (o.limit && (o.side > 0 ? co.px > o.limit : co.px < o.limit) || o.side < 0 && ownBid(S, o.eid, o.co)) continue; // a sell order waits while its owner is bidding for the company
    let q = Math.min(o.q - o.done, co.vol * o.part); if (o.side > 0 && publicFloat(co) < q * 1.02) q = publicFloat(co) * .5; if (o.side < 0 && !o.short) q = Math.min(q, Math.max(0, pos(S, o.eid, o.co)));
    if (o.side > 0 && q > 1e-7) { q = Math.min(q, (H.buyRoom?.(S, o.eid, co) ?? Infinity) + Math.max(0, -pos(S, o.eid, o.co))); if (q < 1e-7) continue; } // resting at the antitrust line until the waiting period ends
    if (q < 1e-7) { drop(o.done ? 'finished early' : 'cancelled'); continue; }
    const r = tradeEq(S, o.eid, o.co, o.side * q, { worked: true }); if (!r.ok) { drop(`stopped (${r.msg})`); continue; }
    o.done += Math.abs(r.q); o.cost += Math.abs(r.q) * r.avg; if (o.done >= o.q * .9999) drop('filled');
  }
}

// ---------- margin ----------
// Requirement by asset. People may borrow against marketable assets; companies may not (they have
// lenders for that), so for a company buying power is simply its free cash.
export function eqReq(S, co, q) { // maintenance fraction for a stock position
  let r = .27 + clamp((assetVol(S, co) - .18) * .9, 0, .3); if (co.px < 5) r += .15; if (co.px < 1.5 || co.status === 'ch11') r = 1; if (Math.abs(q) / co.shares > .1) r = Math.max(r, .5); if (co.status === 'private') r = 1; return Math.min(1, q < 0 ? r + .12 : r);
}
const debtReq = (S, D) => { const co = S.cos[D.co]; return co.status === 'ch11' || D.px < .6 ? .65 : isIG(co.rat) ? .14 : D.px < .85 ? .45 : .28; };
export function account(S, eid) { // snapshot: assets, loan, requirement, excess, buying power base
  const e = ent(S, eid), P = e.port; let eqL = 0, eqS = 0, debt = 0, gov = 0, req = 0;
  for (const k in P.eq) { const co = S.cos[k]; if (!co) continue; const v = P.eq[k].q * co.px; if (v >= 0) eqL += v; else eqS += v; req += Math.abs(v) * eqReq(S, co, P.eq[k].q); }
  for (const k in P.debt) { const D = S.debts[k]; if (!D) continue; const v = P.debt[k].q * D.px; debt += v; req += v * debtReq(S, D); }
  for (const k in P.gov) { const g = S.govs[k]; if (!g) continue; const v = P.gov[k].q * g.px; gov += v; req += v * clamp(.01 + g.T * .0025, .01, .08); }
  const accr = accruedTo(S, eid), deriv = H.derivMV?.(S, e) || 0, dreq = H.derivMargin?.(S, e) || 0, tax = accruedTax(S, eid, accr); req += dreq; debt += accr; // interest earned but not yet paid is an asset, and is taxed like the coupon it will become
  const equity = e.cash + eqL + eqS + debt + gov + deriv;
  return { cash: e.cash, eqL, eqS, debt, accr, gov, deriv, dreq, equity, req, excess: equity - req - tax, tax, nw: equity - tax, loan: Math.max(0, -e.cash) };
}
export const netWorth = (S, eid) => account(S, eid).nw;
export function buyingPower(S, eid, asset = null) {
  const e = ent(S, eid); if (!e) return 0;
  if (isCo(S, eid)) return Math.max(0, e.cash - (H.derivMargin?.(S, e) || 0));
  if (e.kind === 'credit') return 1e9;
  const a = account(S, eid), sh = asset?.shares ? Math.max(0, -pos(S, eid, asset.id)) * asset.px : 0; if (sh > 0) return sh * 1.3 + Math.max(0, a.excess + sh * eqReq(S, asset, -1)) / Math.max(.5, eqReq(S, asset, 1)) * .98; // buying back a short frees its requirement, so a margin call never stands in the way
  if (a.excess <= 0) return Math.max(0, Math.min(e.cash, a.excess));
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
  if (eid === 'P' && did.length) inbox(S, { from: 'Prime brokerage', subj: 'We have closed some of your positions', kind: 'margin', body: `The call went unanswered, so we ${did.join('; ')}. The account is ${account(S, eid).excess >= 0 ? 'back above its requirement' : 'still short, and we shall go on tomorrow'}.` });
  if (eid === 'P' && n) S.log.push({ d: S.day, t: `Prime broker sold down ${n} position${n > 1 ? 's' : ''} to meet a margin call.` });
}
