// The spreadsheet the associates stay up with: buyouts, mergers, break-ups, comparables, capital
// structures, arbitrage and bond arithmetic. Read-only: nothing here mutates S or draws S.rng.
//
// Everything is computed from what the street can see: the consensus run-rate (estEbitda), reported
// quarters, market prices and filed documents. The hidden truth is used only for companies the player
// runs, and bought research only while it is fresh. eyes() is the one place that decides.
import { IND, CMD } from '../data/industries.js';
import { clamp, sum, by, median, sig, money, pct, spct, mult, bps, num, px as fpx, fmtMY, DAYS_YR } from '../engine/util.js';
import { yld, annuity, fwdShort, segEV, segMult, hqCost, congDisc, fundEV, coRev, capital, unbooked, equityValue, hazard, waterfall, fulcrum, debtYield, spreadOf, portMV, isIG, RANK, rankName, RATINGS, EASE, eyes, asKnown, closedBook } from '../engine/valuation.js';
import { debtsOf, totalDebt, nameOf, root, pos, groupStake, accrued, ent, isCo } from '../engine/ledger.js';
import { account, eqReq, workPath } from '../engine/market.js';
import { fillDays, working } from '../engine/trade.js';
import { quoteDebt, effCpn, callCost, minCash, TAX, GROW, cashYield, listingBill } from '../engine/company.js';
import { segBook, pooled } from '../engine/corp.js';
import { depLife } from '../engine/state.js';
import { futPx } from '../engine/macro.js';
import { H } from '../engine/hooks.js';
import * as DEALS from '../engine/deals.js';
import * as DV from '../engine/derivs.js';
import * as CH from '../engine/ch11.js';

// ---------- small tools ----------
const bad = (msg) => ({ ok: false, msg });
export const poss = (n) => (/['’]s$/i.test(n) ? n : n + (/s$/i.test(n) ? '’' : '’s')); // Cap'n Halibut's is already as possessive as it can be
const own = (o, k) => (typeof k === 'string' && Object.hasOwn(o, k) ? o[k] : null);
const sane = (S, id) => { const co = own(S.cos, id); return co && co.status !== 'dead' && !closedBook(S, id) ? co : null; }; // nor a private company whose accounts the player has not been shown
const gone = (S, id) => bad(own(S.cos, id) ? closedBook(S, id) || `${S.cos[id].name} no longer exists, which simplifies the analysis.` : 'No such company.');
// Hostile-input gate: missing keys stay missing, numbers are clamped to a sane range, anything else is null.
const gate = (o, spec) => { const r = {}; if (o != null && typeof o !== 'object') return null;
  for (const k in spec) { const v = o?.[k]; if (v == null || v === '') continue; if (typeof v === 'boolean' || !Number.isFinite(+v)) return null; r[k] = clamp(+v, ...spec[k]); } return r; };
export const quantile = (arr, p) => { if (!arr.length) return null; const a = [...arr].sort((x, y) => x - y), i = p * (a.length - 1), k = Math.floor(i);
  return a[k] + (a[Math.min(k + 1, a.length - 1)] - a[k]) * (i - k); };
export const pctRank = (arr, x) => (arr.length ? (arr.filter((v) => v < x).length + .5 * arr.filter((v) => v === x).length) / arr.length : null);
export function bisect(f, lo, hi, n = 60) { // root of a function that changes sign once on [lo, hi]; null if it does not
  let a = f(lo), b = f(hi); if (!(a * b <= 0)) return null;
  for (let i = 0; i < n; i++) { const m = (lo + hi) / 2, c = f(m); if (a * c <= 0) { hi = m; b = c; } else { lo = m; a = c; } }
  return (lo + hi) / 2;
}
// annual rate; `per` flows a year
export const irr = (flows, per = 1) => { const r = bisect((x) => flows.reduce((s, c, i) => s + c / (1 + x) ** (i / per), 0), -.99, 50, 80); return r == null ? null : r; };

// ---------- what the analyst can see ----------
// Market-implied odds of default within a year: 1 - exp(-h). h is the default intensity that prices the company's
// debt, a price and not a prophecy, so call the result market-implied wherever it is printed and never print h.
// Takes a company, or a bare intensity.
export const pd1 = (x) => (typeof x === 'number' ? 1 - Math.exp(-Math.max(0, x)) : x.status === 'ch11' ? 1 : 1 - Math.exp(-x.h));
export { eyes }; // {ebitda, src, err, pts}. It lives with the valuation code, because the engine's previews need it as much as the reports do
export function ttm(co) { // the last four reported quarters; annualised when there are fewer. null before the first report
  const L = co.q.slice(-4), n = L.length; if (!n) return null; const t = { n, d: L[n - 1].d }, k = 4 / n;
  for (const f of ['rev', 'ebitda', 'est', 'da', 'int', 'inc', 'gain', 'one', 'tax', 'ni', 'capex', 'dnwc', 'cfo', 'div', 'bb', 'eqi']) t[f] = sum(L, (q) => q[f] || 0) * k;
  t.core = t.ni - (t.one + t.gain) * (1 - TAX); // without the write-offs, disposals and other annual one-time events
  t.fcf = t.cfo - t.capex; t.eps = t.ni / co.shares; t.coreEps = t.core / co.shares; return t;
}
const mixOf = (co, f) => sum(co.segs, (s) => f(IND[s.ind], s) * s.rev) / Math.max(coRev(co), 1e-9);
// Annual depreciation at today's plant, by closeQuarter's own formula. The last four quarters mislead for a company that has just bought or sold something.
const daRun = (co) => sum(co.segs, (s) => s.rev * IND[s.ind].da) * .4 + co.ppe / depLife(co.ind) * .6 + co.intang * .016;
const incRun = (S, co) => { let i = Math.max(0, co.cash) * cashYield(S); const P = co.port; for (const k in P.gov) i += P.gov[k].q * (S.govs[k]?.cpn || 0); for (const k in P.debt) { const D = S.debts[k]; if (D && !D.pik && S.cos[D.co].status !== 'ch11') i += P.debt[k].q * effCpn(S, D); } for (const k in P.eq) i += P.eq[k].q * (S.cos[k]?.div || 0); return i; };
const debtInt = (S, co) => sum(debtsOf(S, co), (d) => d.face * effCpn(S, d) + (d.kind === 'RCF' ? Math.max(0, d.commit - d.face) * .005 : 0));
// Net income as closeQuarter reckons it: interest deductible up to 30% of EBITDA plus interest earned. Losses brought forward are left out, being somebody's good fortune and not the business's.
const netOf = (e, da, int, inc) => { const pre = e - da - int + inc, tax = Math.max(0, pre + int - Math.min(int, Math.max(0, e) * .3 + Math.max(0, inc))) * TAX; return { pre, tax, ni: pre - tax }; };
export function facts(S, co) { // the shared fact sheet behind comps, the screener and every report
  const v = eyes(S, co), t = ttm(co), ds = debtsOf(S, co), rev = coRev(co), mcap = co.px * co.shares, debt = sum(ds, (d) => d.face), debtMkt = sum(ds, (d) => d.face * (d.px + accrued(S, d))), // with the interest a buyer would have to pay for
    inv = portMV(S, co) + (H.derivMV?.(S, co) || 0), other = co.otherL || 0, soon = unbooked(S, co); // soon: earned since the last close, less the interest run up on the debt, and not in the bank yet
  // Enterprise value as traded: shares and debt at market, plus other claims, less cash and investments, and less the quarter so far, which the shares are priced with. The interest on the debt is in that already.
  const owe = sum(ds, (d) => d.face * d.px), ev = mcap + owe + other - co.cash - inv - soon, e = v.ebitda, int = debtInt(S, co), da = daRun(co), capex = rev * mixOf(co, (I) => I.cap) * co.mg.capex * (co.liq < .8 ? .6 : 1), inc = incRun(S, co),
    { ni, tax } = netOf(e, da, int, inc), fcf = e - capex - int - tax + inc;
  const y1 = co.q.length >= 5 ? co.q.at(-5) : null, g = y1 && y1.rev > 0 ? co.q.at(-1).rev / y1.rev - 1 : null, pos1 = (a, b) => (b > 1e-9 ? a / b : null);
  return { id: co.id, name: co.name, ind: co.ind, sec: IND[co.ind].sec, src: v.src, px: co.px, shares: co.shares, mcap, debt, debtMkt, owe, soon, cash: co.cash, inv, other, net: debt - co.cash, ev,
      rev, ebitda: e, margin: e / Math.max(rev, 1e-9), da, capex, int, inc, ni, eps: ni / co.shares, fcf, growth: g, ttm: t,
    evx: pos1(ev, e), evs: pos1(ev, rev), pe: pos1(co.px, ni / co.shares), lev: e > 0 ? debt / e : debt > 1e-6 ? 99 : 0, netLev: e > 0 ? (debt - co.cash) / e : debt > co.cash ? 99 : 0,
      cov: int > 1e-6 ? e / int : null, fcfy: fcf / Math.max(mcap, 1e-9), divy: co.div / Math.max(co.px, 1e-9), h: co.h, pd: pd1(co), rat: co.rat };
}

// ---------- quoting debt that does not exist yet ----------
// Each tranche is priced by the engine's own desk with the others already in place, and credit
// committees also count turns, as they do in deals.js.
export function quoteStack(S, co, list, keep = [], post = {}) { // list: [{name, kind, rank, amt, T, fix}]
  const debts = Object.create(S.debts), W = { ...S, debts }, c = { ...co, liq: 3, ...post }, id = (i) => '_t' + i, e = post.ebitda ?? eyes(S, co).ebitda;
  list.forEach((t, i) => { debts[id(i)] = { id: id(i), co: co.id, name: t.name, kind: t.kind, rank: t.rank, face: t.amt, commit: 0, fix: t.fix, cpn: t.cpn ?? .09, amort: 0, issued: S.day,
          mat: S.day + t.T * DAYS_YR, claimX: 1, silo: null, guar: null }; });
  const out = list.map((t, i) => {
    c.debt = [...keep, ...list.map((_, j) => id(j)).filter((_, j) => j !== i)]; let u = t, q = quoteDebt(W, c, { ...t, use: 'out' });
    if (!q.ok) { const alt = { ...t, kind: 'TL', fix: false, priv: true, T: 5, rank: Math.min(t.rank, RANK.L2) }, qa = quoteDebt(W, c, { ...alt, use: 'out' });
      if (qa.ok) { u = { ...alt, name: 'Private credit loan' }; q = qa; } }
    const cpn = t.cpn ?? clamp(q.cpn, 0, u.fix ? .16 : .12); Object.assign(debts[id(i)], { rank: u.rank, fix: u.fix, cpn });
    return { ...u, cpn, allIn: Math.min(q.all, 1), fee: q.fee, ok: q.ok, why: q.why };
  });
  const D = sum(list, (t) => t.amt) + sum(keep, (i) => S.debts[i]?.face || 0), int = sum(out, (t) => t.amt * (t.cpn + (t.fix ? 0 : S.mac.short))) + sum(keep,
      (i) => (S.debts[i] ? S.debts[i].face * effCpn(S, S.debts[i]) : 0)), cap = Math.max(6.75, IND[co.ind].lev * 1.7) * clamp(1.15 - .13 * S.mac.cr, .7, 1.05);
  let why = out.find((t) => !t.ok)?.why || null;
  if (!why && list.length) why = e <= 0 ? 'No EBITDA to lend against.' : D > cap * e ? `Credit committees stop at ${mult(cap)} EBITDA, and this is ${mult(D / e)}.` : int * 1.2 > e ? 'EBITDA would barely cover the interest.' : null;
  return { ok: !why, why, list: out, debt: D, int, lev: e > 0 ? D / e : 99 };
}
function buyoutStack(debt, e) { // loans first, a sliver of second lien, the rest in notes: the same shape the deal desk builds
  const T = (name, kind, rank, amt, yrs, fix) => ({ name, kind, rank, amt, T: yrs, fix, amort: kind === 'TL' ? .01 : 0 }); if (debt < 1e-6) return [];
  const l1 = Math.min(debt, Math.max(debt * .55, 3.75 * e)), rest = debt - l1; if (debt < 60 || rest < debt * .08) return [T('Term loan B', 'TL', RANK.L1, debt, 7, false)];
  const l2 = rest > .8 * e ? rest * .35 : 0; return [T('Term loan B', 'TL', RANK.L1, l1, 7, false), ...(l2 ? [T('Second-lien loan', 'TL', RANK.L2, l2, 8, false)] : []),
      T('Senior notes', 'NOTE', RANK.UN, rest - l2, 8, true)];
}

// ---------- the operating model shared by the buyout and merger pages ----------
// growth: annual revenue growth (first year; the default fades to industry trend). margin: EBITDA margin
// reached in year three. save: run-rate savings, half in year one, preceded by a one-off cost of the same size. quiet: what it stops paying
// for being listed, which costs nothing to stop and reaches the margin as opsWeekly lets it, about two thirds of it in year one.
const trendOf = (co) => mixOf(co, (I) => I.g * GROW.ind) + GROW.infl * .021; // what the engine grows a middling business by, at the inflation it returns to
export function baseGrowth(S, co) { const t = trendOf(co), g = facts(S, co).growth; return g == null ? t : .6 * t + .4 * clamp(g, -.12, .22); }
const FIRST = (() => { const k = -52 * Math.log(1 - EASE); return 1 - (1 - Math.exp(-k)) / k; })();
function operate(S, co, N, { growth, margin, save = 0, quiet = 0 } = {}) {
  const v = eyes(S, co), rev0 = coRev(co), m0 = v.ebitda / Math.max(rev0, 1e-9), trend = trendOf(co), g0 = growth ?? baseGrowth(S, co),
    daR = daRun(co) / Math.max(rev0, 1e-9), cxR = mixOf(co, (I) => I.cap) * co.mg.capex, nwR = mixOf(co, (I) => I.nwc), rows = []; let rev = rev0;
  for (let i = 1; i <= N; i++) { const g = growth ?? trend + (g0 - trend) * Math.max(0, 1 - (i - 1) / 4), was = rev; rev *= 1 + g;
    const m = margin == null ? m0 : m0 + (margin - m0) * Math.min(1, i / 3), sv = save * (i === 1 ? .5 : 1) + quiet * (i === 1 ? FIRST : 1);
    rows.push({ i, rev, g, base: rev * m, save: sv, ebitda: rev * m + sv, margin: m, da: rev * daR, capex: rev * cxR, dnwc: (rev - was) * nwR, once: i === 1 ? save : 0 }); }
  return { v, rev0, m0, rows };
}
function taxOn(e, da, int, box, fees = 0) { // as closeQuarter(): interest deductible to 30% of EBITDA, losses to 80% of income
  const base = e - da - Math.min(int, Math.max(0, e) * .3) - fees; if (base <= 0) { box.nol -= base; return 0; } const u = Math.min(box.nol, base * .8); box.nol -= u;
  return (base - u) * TAX;
}

// ---------- leveraged buyout ----------
const LBO_IN = { entryPremium: [-.6, 5], px: [1e-4, 1e6], lev: [0, 15], leverage: [0, 15], exitMultiple: [.5, 80], exitYear: [1, 10], growth: [-.5, 1], margin: [-.5, .95],
    costSave: [0, 1e6], fees: [0, .15], sweep: [0, 1] };
export const unaffectedPx = (S, co) => (co.deal || co.status === 'private' ? DEALS.unaffected?.(S, co) ?? co.px : co.px);
function calledDebt(S, co, vPx, A = null) { // what a change of control makes the buyer repay, and what the documents let him keep. A: a corporate buyer absorbing the target, whose notes are put only below 101 and only if one of the two is junk
  return debtsOf(S, co).filter((D) => D.face > 1e-9).map((D) => { const keep = !!D.docs?.port || !!A && D.kind === 'NOTE' && (isIG(co.rat) && isIG(A.rat) || D.px >= 1.01),
        k = D.kind === 'CONV' ? Math.max(1, D.conv ? vPx / D.conv.px : 1) : D.kind === 'NOTE' ? 1.01 : D.kind === 'RCF' ? 1 : 1 + callCost(S, D);
      return { id: D.id, name: D.name, rank: D.rank, face: D.face, px: keep ? 0 : k, cost: keep ? 0 : D.face * k, keep }; });
}
// What advisers take on closing: the deal desk's own scale (deals.js), four fifths of it payable at the end.
const advice = (x) => .8 * (DEALS.advisory ? DEALS.advisory(x) : Math.max(.05, x * clamp(.022 - .004 * Math.log10(Math.max(x, 1)), .003, .02)));
const chutes = (co, px) => (co.def.chute ? clamp(.006 * px * co.shares * co.def.chute, .2 * co.def.chute, 90) : 0); // golden parachutes, as deals.js pays them
// o: {entryPremium | px, lev (turns) | tranches:[{name, rank, kind, x (turns) | amt, T, fix, cpn}], exitMultiple, exitYear,
//     growth, margin, costSave ($m run rate), fees (share of EV, by default what the deal desk would charge), sweep (share of spare cash)}. fast skips the grids.
export function lbo(S, coId, o = {}, fast = false) {
  const co = sane(S, coId); if (!co) return gone(S, coId); if (co.status === 'ch11') return bad(`${co.name} is in chapter 11. The court handles exits from here.`);
  const a = gate(o, LBO_IN); if (!a) return bad('Those assumptions are not numbers.');
  const v = eyes(S, co), E0 = v.ebitda; if (!(E0 > 0)) return bad(`${co.name} has no EBITDA. Lenders can multiply, and have.`);
  const N = Math.round(a.exitYear ?? 5), p0 = unaffectedPx(S, co), px = a.px ?? p0 * (1 + (a.entryPremium ?? .3)), sh = co.shares, inv = portMV(S, co), other = co.otherL || 0, soon = unbooked(S, co),
    refi = calledDebt(S, co, px), D0 = sum(refi, (r) => r.face), keep = refi.filter((r) => r.keep), called = sum(refi, (r) => r.cost), rolled = sum(keep, (r) => r.face);
  const claims = D0 + other - co.cash - inv - soon, eqv = px * sh, evIn = eqv + claims, M0 = evIn / E0, Mt = (p0 * sh + claims) / E0, M1 = a.exitMultiple ?? Math.max(Mt, .5),
    spare = Math.max(0, co.cash - minCash(co) * 1.5), cash0 = co.cash - spare, advR = a.fees ?? (advice(eqv) + (co.ctrl === 'P' ? 0 : chutes(co, px))) / Math.max(evIn, 1e-9), rcf = debtsOf(S, co).find((d) => d.kind === 'RCF'), line = rcf ? rcf.commit : E0 * .6;
  // the debt package: explicit tranches, a number of turns, or what the deal desk would propose: 92% of what lenders will write, and at most 72% of the bill
  const custom = Array.isArray(o?.tranches) ? o.tranches : Array.isArray(o?.debt) ? o.debt : null; let list = null, turns = a.lev ?? a.leverage ?? null;
  if (custom) { list = []; for (const t of custom.slice(0, 8)) { const g = gate(t, { x: [0, 15], amt: [0, 1e7], T: [1, 30], cpn: [0, .3], rank: [10, 50], amort: [0, .2] });
      if (!g || (g.x == null && g.amt == null)) return bad('One of the tranches has no size.');
      const kind = t.kind === 'NOTE' ? 'NOTE' : 'TL', rank = g.rank ?? (kind === 'NOTE' ? RANK.UN : RANK.L1);
      if (g.amt ?? g.x * E0) list.push({ name: typeof t.name === 'string' ? t.name.slice(0, 40) : rankName(rank), kind, rank, amt: g.amt ?? g.x * E0, T: g.T ?? 7,
            fix: t.fix ?? kind === 'NOTE', cpn: g.cpn, amort: g.amort ?? (kind === 'TL' ? .01 : 0) }); } }
  const post = { ebitda: E0, cash: cash0 }, pack = (x) => quoteStack(S, co, buyoutStack(Math.max(0, x * E0 - rolled), E0), keep.map((r) => r.id), post),
    room = eqv + called + advR * evIn - spare; let maxLev = null;
  if (!custom && turns == null || !fast) { const f = (x) => { const q = pack(x); return q.ok && x * E0 - rolled <= room * .8 ? 1 : -1; }; let lo = 0, hi = 9;
    if (f(.5) > 0) for (let i = 0; i < 8; i++) { const m = (lo + hi) / 2; if (f(m) > 0) lo = m; else hi = m; } maxLev = lo; if (turns == null) turns = Math.min(lo * .92, (Math.max(0, room * .72) + rolled) / E0); }
  const Q = custom ? quoteStack(S, co, list, keep.map((r) => r.id), post) : pack(turns);
  if (!custom && maxLev === 0 && turns === 0) Object.assign(Q, { ok: false, why: 'No lender will write a package against this company today, so the model is all equity.' });
  const L = Q.list, raised = sum(L, (t) => t.amt), fin = sum(L, (t) => t.amt * t.fee) + (rcf ? rcf.commit * .005 : 0), adv = Math.max(0, advR * evIn), need = eqv + called + adv + fin,
    sponsor = need - raised - spare; if (!(sponsor > need * .01)) return bad(`That is ${money(raised)} of debt for a deal needing ${money(need - spare)}. Somebody has to own the company.`);
  const held = Math.min(pos(S, 'P', co.id), sh), quiet = co.status === 'public' ? listingBill(co) : 0, M = { S, co, E0, N, L, keep, cash0: cash0 + soon, line, other, inv, sweep: a.sweep ?? 1 },
    P = runBuyout(M, operate(S, co, N, { growth: a.growth, margin: a.margin, save: a.costSave || 0, quiet })), out = P.rows[N],
    exit = (m, r = P) => Math.max(0, m * r.rows[N].ebitda - r.rows[N].debt - other + r.rows[N].cash + inv), eq1 = exit(M1),
    ret = (x, y) => (y > 1e-9 ? (Math.max(x, 0) / y) ** (1 / N) - 1 : null);
  // Where the money came from. These add up to the gain exactly; the test suite checks.
  const O = P.op, z = O.rows[N - 1], gain = eq1 - sponsor, nd0 = raised + rolled + other - cash0 - soon - inv, nd1 = out.debt + other - out.cash - inv, ex = out.ebitda,
    cost = called - (D0 - rolled) + adv + fin, why = [['Revenue growth', (z.rev - O.rev0) * O.m0 * M0], ['Margins', z.rev * (z.margin - O.m0) * M0], ['Cost savings', z.save * M0],
      ['Multiple', (M1 - M0) * E0], ['Multiple on the growth', (M1 - M0) * (ex - E0)], ['Debt paid down', nd0 - nd1], ['Fees and premiums', -cost]].filter((x) => Math.abs(x[1]) > 1e-9),
    floor = gain - sum(why, (x) => x[1]); if (Math.abs(floor) > 1e-6 * need) why.push(['Losses left to the lenders', floor]);
  const priceFor = (r) => (eq1 / (1 + r) ** N - called - fin + raised + spare - advR * claims) / (1 + advR) / sh,
    prices = [.15, .2, .25].map((r) => { const x = Math.max(0, priceFor(r)); return { irr: r, px: x, premium: x / p0 - 1 }; });
  const rate = ret(eq1, sponsor), minCov = Math.min(...P.rows.slice(1).map((r) => r.cov)), warn = []; if (Q.why) warn.push(Q.why);
  if (P.broke) warn.push(`The company runs out of money in year ${P.broke}.`); else if (minCov < 1.5) warn.push(`Interest cover falls to ${mult(minCov)}.`);
  if (sponsor / need < .2) warn.push('The equity cheque is thin enough to read through.'); if (eq1 <= 0) warn.push('At exit the lenders own the company in all but name.');
  const uses = [{ k: 'equity', label: `${num(sh, 1)}m shares at ${fpx(px)}`, amt: eqv }, { k: 'refi', label: 'Repay existing debt', amt: called }, { k: 'adv', label: a.fees == null && co.def.chute && co.ctrl !== 'P' ? 'Advisers and parachutes' : 'Advisers', amt: adv },
      { k: 'fin', label: 'Financing fees', amt: fin }].filter((u) => u.amt > 1e-6),
    sources = [...L.map((t) => ({ k: 'debt', label: t.name, amt: t.amt, x: t.amt / E0, cpn: t.cpn, fix: t.fix, allIn: t.allIn, rank: t.rank })),
      ...(spare > 1e-6 ? [{ k: 'cash', label: `${poss(co.name)} own cash`, amt: spare }] : []), { k: 'sponsor', label: 'Sponsor equity', amt: sponsor }];
  const R = { ok: true, co: co.id, name: co.name, src: v.src, assumptions: { px, premium: px / p0 - 1, base: p0, lev: Q.lev, exitMultiple: M1, exitYear: N, growth: O.rows[0].g,
        margin: z.margin, costSave: a.costSave || 0, listing: quiet, fees: advR, sweep: M.sweep }, uses, sources, total: need, sponsor, ownStake: held * px, rolled: keep, refi: refi.filter((r) => !r.keep),
      financeable: Q.ok, why: Q.why, maxLev, entry: { ev: evIn, mult: M0, trading: Mt, lev: Q.lev, ltv: (raised + rolled) / Math.max(evIn, 1e-9), equityPct: sponsor / need,
        cov: Q.int > 0 ? E0 / Q.int : 99, ebitda: E0 },
    schedule: P.rows, broke: P.broke, exit: { ev: M1 * ex, mult: M1, ebitda: ex, netDebt: nd1 - other + inv, lev: ex > 0 ? out.debt / ex : 99, equity: eq1 }, moic: eq1 / sponsor, irr: rate,
      gain, attribution: why.map(([label, value]) => ({ label, value, share: gain ? value / gain : null })), maxPrice: prices, warn };
  if (!fast) R.sens = lboGrids(S, co, R, M, O, { a, N, exit, ret, advR, claims, called, fin, raised, spare, sh, p0, M0, M1, keep, post, E0, custom, turns, quiet });
  R.msg = rate == null ? `${co.name}: no return to speak of.` : `${co.name} at ${fpx(px)}: ${money(sponsor)} of equity becomes ${money(eq1)} in ${N} years, ${mult(eq1 / sponsor)} and ${pct(rate)} a year. ${rate >= .25 ? 'The investment committee will ask what is wrong with it.' : rate >= .18 ? 'That clears the usual hurdle.' : rate >= .08 ? 'The limited partners were hoping for more.' : 'The debt earns more than you do, and sleeps better.'}`;
  return R;
}
function runBuyout({ S, co, L, N, keep, cash0, line, other, sweep }, op) { // interest on opening balances; sweep to the revolver, then loans by rank
  const T = [...L.map((t) => ({ name: t.name, rank: t.rank, fix: t.fix, cpn: t.cpn, loan: t.kind === 'TL', am: (t.amort ?? .01) * t.amt, bal: t.amt })),
      ...keep.map((r) => { const D = S.debts[r.id]; return { name: r.name, rank: D.rank, fix: D.fix, cpn: D.cpn, loan: D.kind === 'TL', am: D.amort * D.face, bal: D.face }; })].sort((x,
        y) => x.rank - y.rank), box = { nol: Math.max(0, co.nol) * .6 }, rows = [], bals = () => Object.fromEntries(T.map((t, i) => [`${i}:${t.name}`, t.bal]));
  const snap = (r, i, rc, cash, x = {}) => { const debt = sum(T, (t) => t.bal) + rc;
    rows.push({ i, label: i ? `Year ${i}` : 'Closing', rev: r.rev, growth: r.g ?? null, ebitda: r.ebitda, margin: r.ebitda / r.rev, int: 0, tax: 0, capex: 0, dnwc: 0, fcf: 0, paid: 0,
          revolver: rc, cash, debt, lev: r.ebitda > 0 ? debt / r.ebitda : 99, netLev: r.ebitda > 0 ? (debt - cash) / r.ebitda : 99, cov: 99, tranches: bals(), ...x }); };
  let cash = cash0, rc = 0, broke = null; const floor = minCash(co); snap({ rev: op.rev0, ebitda: op.v.ebitda }, 0, 0, cash);
  for (const r of op.rows) {
    const f = fwdShort(S, r.i - .5), int = sum(T, (t) => t.bal * (t.cpn + (t.fix ? 0 : f))) + rc * (f + .03) + Math.max(0, line - rc) * .005, tax = taxOn(r.ebitda, r.da, int, box, r.once),
      fcf = r.ebitda - r.once - int - tax - r.capex - r.dnwc, d0 = sum(T, (t) => t.bal) + rc; cash += fcf;
    for (const t of T) { const x = Math.min(t.bal, t.am); t.bal -= x; cash -= x; }
    if (cash < floor) { const x = floor - cash; rc += x; cash += x; if (rc > line + 1e-6 && !broke) broke = r.i; } // past the commitment the model keeps going; the company would not
    let x = Math.max(0, cash - floor) * sweep; const y = Math.min(x, rc); rc -= y; cash -= y; x -= y;
    for (const t of T) if (t.loan && x > 0) { const z = Math.min(x, t.bal); t.bal -= z; cash -= z; x -= z; }
    snap(r, r.i, rc, cash, { int, tax, capex: r.capex, dnwc: r.dnwc, fcf, paid: d0 - sum(T, (t) => t.bal) - rc, cov: int > 1e-9 ? r.ebitda / int : 99 });
  }
  return { rows, broke, op };
}
function lboGrids(S, co, R, M, O, k) {
  const g0 = k.a.growth ?? O.rows[0].g, prem = [-.1, 0, .1, .2, .3, .4, .5], mults = [-2, -1, 0, 1, 2].map((d) => Math.max(1, k.M1 + d)),
    sponsorAt = (px, raised = k.raised, fin = k.fin) => px * k.sh + k.called + fin + Math.max(0, k.advR * (px * k.sh + k.claims)) - raised - k.spare;
  const P = runBuyout(M, O), z1 = prem.map((p) => mults.map((m) => k.ret(k.exit(m, P), sponsorAt(k.p0 * (1 + p))) ?? null)), levs = [2, 3, 4, 5, 6, 7],
    gs = [-.04, -.02, 0, .02, .04].map((d) => g0 + d);
  const out = [{ title: 'IRR: entry premium against exit multiple', rowLabel: 'Premium', colLabel: 'Exit multiple', rows: prem, cols: mults, z: z1, rfmt: 'pct', cfmt: 'mult', fmt: 'pct' }];
  const z2 = levs.map((x) => { const q = quoteStack(S, co, buyoutStack(Math.max(0, x * k.E0 - sum(k.keep, (r) => r.face)), k.E0), k.keep.map((r) => r.id), k.post),
        amt = sum(q.list, (t) => t.amt), sp = sponsorAt(R.assumptions.px, amt, sum(q.list, (t) => t.amt * t.fee));
      return gs.map((g) => { if (sp <= R.total * .02) return null; const r = runBuyout({ ...M, L: q.list }, operate(S, co, k.N, { growth: g, margin: k.a.margin, save: k.a.costSave || 0, quiet: k.quiet }));
          return k.ret(k.exit(k.M1, r), sp); }); });
  out.push({ title: 'IRR: leverage against growth', rowLabel: 'Debt / EBITDA', colLabel: 'Revenue growth', rows: levs, cols: gs, z: z2, rfmt: 'mult', cfmt: 'pct', fmt: 'pct' }); return out;
}
// Every listed company run through the model on standard terms, best return first.
export function lboCandidates(S, n = 20, o = {}) {
  const rows = []; if (!gate(o, LBO_IN)) return rows;
  for (const id of S.order) { const co = S.cos[id]; if (co.status !== 'public' || co.deal || co.h > .15 || (co.ctrl && groupStake(S, co.ctrl, co) > .5) || co.rat < 4) continue;
    const r = lbo(S, id, { entryPremium: .3, ...o }, true); if (!r.ok || r.irr == null || r.entry.lev < 1 || !r.financeable) continue;
    rows.push({ id, name: co.name, ind: co.ind, px: co.px, bid: r.assumptions.px, ev: r.entry.ev, mult: r.entry.mult, lev: r.entry.lev, equity: r.sponsor, cov: r.entry.cov, moic: r.moic,
          irr: r.irr, px20: r.maxPrice[1].px, prem20: r.maxPrice[1].premium, exitLev: r.exit.lev }); }
  return rows.sort(by((r) => -r.irr)).slice(0, n);
}

// ---------- merger ----------
const MRG_IN = { px: [1e-4, 1e6], premium: [-.5, 5], cashPct: [0, 1], debtPct: [0, 1], debt: [0, 1e7], synergies: [-1e6, 1e6], fees: [0, .1] };
// The two run as one company, as absorb() leaves them: same-industry divisions merge, every extra division costs the
// group 1.2% of revenue in head office, plant wears at the buyer's rate and goodwill is written down 0.4% a quarter.
const joined = (A, B) => { const out = []; for (const s of [...A.segs, ...B.segs.map((x) => ({ ...x, silo: null }))]) { const t = !s.silo && out.find((x) => x.ind === s.ind && !x.silo); if (!t) { out.push({ ...s }); continue; }
    const w = t.rev + s.rev; for (const k of ['q', 'g', 'mgn']) t[k] = (t[k] * t.rev + s[k] * s.rev) / w; if (t.dent || s.dent) t.dent = ((t.dent || 0) * t.rev + (s.dent || 0) * s.rev) / w; t.rev = w; } return out; };
// o: {px | premium, cashPct, debtPct (of the price; debt the change of control calls is refinanced on top), debt (total new
// borrowing in $m, instead of debtPct), synergies ($m a year: nothing in the deal delivers them, so the default is none), fees}
export function merger(S, acqId, tgtId, o = {}) {
  const A = sane(S, acqId), B = sane(S, tgtId); if (!A || !B) return gone(S, A ? tgtId : acqId); if (A === B) return bad(`${A.name} already owns itself.`);
  if ([A, B].some((c) => c.status === 'ch11')) return bad('One of them is in chapter 11. That is a different sort of merger.'); const a = gate(o, MRG_IN);
  if (!a) return bad('Those terms are not numbers.');
  const fa = facts(S, A), fb = facts(S, B), p0 = unaffectedPx(S, B), px = a.px ?? p0 * (1 + (a.premium ?? .3)), q = Math.max(0, B.shares - pos(S, A.id, B.id)), eqv = q * px,
    room = Math.max(0, A.cash + B.cash - 2 * minCash(A) - 1.5 * minCash(B)); if (q <= 1e-9) return bad(`${A.name} already owns all of ${B.name}.`);
  const refi = calledDebt(S, B, px, A), due = refi.filter((r) => !r.keep), called = sum(due, (r) => r.cost), saved = sum(due, (r) => r.face * effCpn(S, S.debts[r.id]));
  let cP = a.cashPct ?? (a.debtPct != null ? 0 : clamp(room / eqv, 0, 1)), dP = a.debtPct ?? 0;
  if (a.cashPct == null && a.debtPct == null) dP = A.status !== 'public' ? 1 - cP : Math.min(1 - cP, Math.max(0, 3 * (fa.ebitda + Math.max(0, fb.ebitda)) - fa.debt - fb.debt) / eqv);
  if (cP + dP > 1) { const k = cP + dP; cP /= k; dP /= k; } const sP = Math.max(0, 1 - cP - dP);
  if (sP > 1e-6 && A.status !== 'public') return bad(`${A.name} is not listed. Its shares are not a currency.`);
  const fee = (a.fees ?? .01) * eqv, amt = a.debt != null && a.debtPct == null ? Math.min(a.debt, eqv * (1 - sP) + called + fee) : eqv * dP + called, issued = eqv * sP / A.px, syn = a.synergies ?? 0, ig = isIG(A.rat);
  const list = amt < 1e-6 ? [] : ig || amt < 60 ? [{ name: ig ? 'Senior notes' : 'Term loan', kind: ig ? 'NOTE' : 'TL', rank: ig ? RANK.UN : RANK.L1, amt, T: 8,
        fix: ig }] : [{ name: 'Term loan', kind: 'TL', rank: RANK.L1, amt: amt * .6, T: 7, fix: false },
      { name: 'Senior notes', kind: 'NOTE', rank: RANK.UN, amt: amt * .4, T: 8, fix: true }];
  const fA = asKnown(S, A), fB = asKnown(S, B), segs = joined(fA, fB), keepB = B.debt.filter((i) => !due.some((r) => r.id === i)), spend = Math.max(0, eqv * (1 - sP) + called + fee - amt);
  const Q = quoteStack(S, A, list, [...A.debt, ...keepB], { ...pooled(fA, fB), hid: 0, segs, cash: Math.max(0, A.cash + B.cash - spend), otherL: (A.otherL || 0) + (B.otherL || 0), ebitda: fa.ebitda + fb.ebitda }),
    finFee = sum(Q.list, (t) => t.amt * t.fee), newInt = sum(Q.list, (t) => t.amt * (t.cpn + (t.fix ? 0 : S.mac.short))), cashUse = spend + finFee, lost = cashUse * cashYield(S);
  // the books write intangibles down 0.4% a quarter
  const last = B.q.at(-1), bookB = last ? last.eq : B.cash + B.nwc + B.ppe + B.intang + portMV(S, B) - totalDebt(S, B) - B.otherL, tangible = bookB - (last ? last.intang : B.intang),
    goodwill = px * B.shares - tangible, amort = Math.max(0, goodwill - (last ? last.intang : B.intang)) * .016, wear = B.ppe * .6 * (1 / depLife(A.ind) - 1 / depLife(B.ind));
  const over = (ra, rb) => hqCost({ segs }) * (ra + rb) - hqCost(A) * ra - hqCost(B) * rb;
  const alone = (r, f) => netOf(r.ebitda, r.da, f.int, f.inc).ni, both = (x, y, s) => netOf(x.ebitda + y.ebitda + s - over(x.rev, y.rev), x.da + y.da + amort + wear, fa.int + fb.int - saved + newInt, fa.inc + fb.inc - lost).ni, sh1 = A.shares + issued;
  const line1 = (i, x, y, s) => { const nA = alone(x, fa), pf = both(x, y, s), e0 = nA / A.shares, e1 = pf / sh1; return { i, label: i ? `Year ${i}` : 'Today’s run rate', niA: nA, niB: alone(y, fb), syn: s, over: over(x.rev, y.rev), int: newInt - saved, lost, amort: amort + wear, ni: pf,
      eps0: e0, eps1: e1, acc: e0 > 0 ? e1 / e0 - 1 : null, breakeven: s > 1e-9 || pf < e0 * sh1 ? Math.max(0, bisect((z) => both(x, y, z) - e0 * sh1, 0, Math.max(fa.ebitda + fb.ebitda, 1) * 20, 50) ?? 0) : 0 }; };
  const ops = [A, B].map((c) => operate(S, c, 3).rows), years = [0, 1, 2].map((i) => line1(i + 1, ops[0][i], ops[1][i], syn * [.35, .75, 1][i])), run = line1(0, fa, fb, 0); // run: no growth and no savings, which is what the deal desk quotes
  const line = (k, label, x, y) => ({ k, label, a: x, b: y, pctA: x + y > 0 ? x / (x + y) : null, pctB: x + y > 0 ? y / (x + y) : null }),
    contribution = [line('rev', 'Revenue', fa.rev, fb.rev), line('ebitda', 'EBITDA', fa.ebitda, fb.ebitda), line('ni', 'Net income', run.niA, run.niB),
      line('ev', 'Enterprise value', fa.ev, fb.ev), line('mcap', 'Market value', fa.mcap, p0 * B.shares)], ownB = issued / sh1;
  const eb = fa.ebitda + fb.ebitda - run.over, D1 = fa.debt + fb.debt - sum(due, (r) => r.face) + amt, lev1 = eb > 0 ? D1 / eb : 99, prem = Math.max(0, px - p0) * q, xm = Math.max(3, Math.min(fa.evx ?? 8, 14)),
    synV = syn * xm - Math.abs(syn), anti = DEALS.antitrustRisk?.(S, A.id, B.id) || null, h0 = DEALS.hhi && anti?.ind ? DEALS.hhi(S, anti.ind) : null;
  // what the market takes off for running unlike things together: head office and the discount, by the engine's own valuation
  const overV = fundEV(S, { ...fA, segs }) - fundEV(S, fA) - fundEV(S, fB);
  const costs = fee + finFee + called - sum(due, (r) => r.face), toA = (synV + overV - prem - costs) * (1 - ownB), warn = []; if (cashUse > room + 1e-6 + .02 * eqv) warn.push(`${A.name} and ${B.name} have ${money(room)} between them to spend, not ${money(cashUse)}.`);
  if (Q.why) warn.push(`Financing: ${Q.why}`);
  if (anti?.level === 'high') warn.push(`Concentration in ${anti.name} rises ${num(anti.delta)} points to ${num(anti.hhi1)}. The agencies will presume it unlawful.`);
  if (ownB > .5) warn.push(`The sellers would own ${pct(ownB, 0)} of the combined company, which makes it a sale of ${A.name}.`);
  const y1 = years[0], be = years[1].breakeven;
  return { ok: true, acq: A.id, tgt: B.id, names: [A.name, B.name], px, premium: px / p0 - 1, eqv, ev: px * B.shares + fb.debt + fb.other - fb.cash - fb.inv - fb.soon,
      mult: fb.ebitda > 0 ? (px * B.shares + fb.debt + fb.other - fb.cash - fb.inv - fb.soon) / fb.ebitda : null, pe: fb.ni > 0 ? px * B.shares / fb.ni : null, mix: { cash: cP, debt: dP, stock: sP },
      cash: cashUse, debt: amt, called, refi, issued, ratio: q > 0 ? issued / q : 0, fees: costs, tranches: Q.list, financeable: Q.ok, synergies: syn, years, run, contribution,
      ownership: { a: 1 - ownB, b: ownB }, breakeven: years.map((y) => y.breakeven),
      leverage: { before: fa.lev, target: fb.lev, after: lev1, net: eb > 0 ? (D1 - Math.max(0, fa.cash + fb.cash - cashUse)) / eb : 99,
        cov: newInt + fa.int + fb.int - saved > 0 ? eb / (newInt + fa.int + fb.int - saved) : null }, goodwill, amort, overhead: run.over, antitrust: anti, hhi: h0,
      value: { premium: prem, synergies: synV, overhead: overV, fees: costs, toAcquirer: toA, perShare: toA / A.shares }, warn,
    msg: y1.acc == null ? `${A.name} has no earnings to dilute.` : `At ${fpx(px)} the deal ${y1.acc >= 0 ? 'adds' : 'takes'} ${pct(Math.abs(y1.acc))} ${y1.acc >= 0 ? 'to' : 'from'} ${poss(A.name)} earnings per share in year one. ${be <= 1e-6 ? 'It needs no savings, which has never stopped anyone promising them.' : `By year two it needs ${money(be)} a year of savings to break even, ${syn > 1e-9 ? `against ${money(syn)} assumed` : 'and none arrive with the closing papers'}.`}` };
}

// ---------- break-up ----------
const BRK_IN = { premium: [-.5, 1], stranded: [0, 1], fee: [0, .1] };
export function breakup(S, coId, o = {}) { // sell everything (taxed, at a premium) against spinning it off (untaxed, at the market)
  const co = sane(S, coId); if (!co) return gone(S, coId); const a = gate(o, BRK_IN); if (!a) return bad('Those assumptions are not numbers.');
  const v = eyes(S, co), f = facts(S, co), prem = a.premium ?? clamp(.12 - .10 * (S.mac.cr - 1), 0, .2), fee = a.fee ?? .012, hq = hqCost(co) * f.rev; let gains = 0;
  const parts = co.segs.map((s) => { const I = IND[s.ind], m = s.mgn + v.pts, mv = segEV(S, s, m) * Math.exp(I.beta * S.mac.mkt), book = segBook(co, s).book, e = s.rev * m,
        bid = mv * (1 + prem), tax = Math.max(0, bid - book) * TAX; gains += Math.max(0, bid - book);
      return { id: s.id, name: s.name, ind: s.ind, indName: I.name, rev: s.rev, ebitda: e, margin: m, mult: e > 0 ? mv / e : null, indMult: segMult(S, s), norm: I.mult, mv, bid, book, tax,
          pct: 0, silo: !!s.silo }; }), mvs = sum(parts, (p) => p.mv); for (const p of parts) p.pct = p.mv / Math.max(mvs, 1e-9);
  // half the head office outlives the empire by two years
  const shield = Math.min(co.nol, gains * .8) * TAX, tax = sum(parts, (p) => p.tax) - shield, gross = sum(parts, (p) => p.bid), stranded = hq * (a.stranded ?? .5) * 2,
    call = sum(calledDebt(S, co, co.px), (r) => Math.max(0, r.cost - r.face)), claims = f.debt + f.other - f.cash - f.inv - f.soon;
  const net = Math.max(0, gross - tax - gross * fee - stranded - call - claims), spin = Math.max(0, mvs - stranded - mvs * .01 - claims), ps = net / co.shares, sps = spin / co.shares,
    best = Math.max(ps, sps), one = parts.length < 2;
  const steps = [{ label: 'Divisions at market', v: mvs }, { label: 'Bidders’ premium', v: gross - mvs }, { label: 'Tax on the gains', v: -tax }, { label: 'Bankers', v: -gross * fee },
      { label: 'Stranded head office', v: -stranded }, { label: 'Debt and other claims', v: -(f.debt + f.other + call) }, { label: 'Cash, investments and the quarter so far', v: f.cash + f.inv + f.soon },
      { label: 'Left for shareholders', v: gross - tax - gross * fee - stranded - call - claims, total: true }];
  return { ok: true, co: co.id, name: co.name, src: v.src, single: one, parts: parts.sort(by((p) => -p.mv)), premium: prem, mv: mvs, gross, tax, shield, fees: gross * fee, stranded, claims,
      net, perShare: ps, spin: { equity: spin, perShare: sps, upside: sps / co.px - 1 }, px: co.px, upside: ps / co.px - 1, best: sps > ps ? 'spin' : 'sale', bestPs: best,
      bestUp: best / co.px - 1, discount: mvs > 0 ? 1 - f.ev / mvs : 0, congDisc: congDisc(co), steps,
    msg: one ? `${co.name} is one business. Breaking it up would be called something else.` : `${co.name} trades at ${fpx(co.px)} and comes to ${fpx(best)} a share in pieces, ${spct(best / co.px - 1, 0)}. ${best > co.px * 1.15 ? `The better route is to ${sps > ps ? 'spin the divisions off, since the tax would eat the premium' : 'sell them, tax and all'}.` : best > co.px ? 'The difference would about cover the lawyers.' : 'The whole is worth more than the parts, which management will mention.'}` };
}
export function breakupCandidates(S, n = 20) {
  const rows = []; for (const id of S.order) { const co = S.cos[id]; if (co.status !== 'public' || co.segs.length < 2) continue; const b = breakup(S, id);
    if (b.ok) rows.push({ id, name: co.name, ind: co.ind, segs: co.segs.length, px: co.px, mcap: co.px * co.shares, sale: b.perShare, spin: b.spin.perShare,
          best: b.best === 'spin' ? 'Spin off' : 'Sell', upside: b.bestUp, discount: b.discount, tax: b.tax, ctrl: co.ctrl ? nameOf(S, co.ctrl) : '' }); }
  return rows.sort(by((r) => -r.upside)).slice(0, n);
}

// ---------- comparable companies and precedent deals ----------
export function precedents(S, ind = null, n = 12) { // closed deals, with multiples rebuilt from what the target had reported by then
  const past = DEALS.pastDeals?.(S) || S.flags.ma?.past || [];
  return past.filter((d) => d.out === 'done' && d.kind !== 'proxy' && S.cos[d.tgt]).map((d) => { const B = S.cos[d.tgt], Q = B.q.filter((x) => x.d <= d.d0).slice(-4), z = Q.at(-1);
      if (!z) return null; const i = B.ind, e = sum(Q, (x) => x.ebitda) * 4 / Q.length, r = sum(Q, (x) => x.rev) * 4 / Q.length, ev = d.eqv + z.debt + z.otherL - z.cash - z.invst;
      return { id: d.tgt, name: d.tgtName, by: d.byName, d: d.d1, kind: d.kind, ind: i, sec: IND[i].sec, px: d.px, eqv: d.eqv, ev, premium: d.premium, evx: e > 0 ? ev / e : null,
          evs: r > 0 ? ev / r : null, hostile: !!d.hostile };
      }).filter((x) => x && (!ind || x.ind === ind || x.sec === IND[ind]?.sec)).sort(by((x) => (ind && x.ind === ind ? 0 : 1) * 1e6 - x.d)).slice(0, n);
}
export function comps(S, coId, n = 10) {
  const co = sane(S, coId); if (!co) return gone(S, coId); const f = facts(S, co), sz = (x) => Math.abs(Math.log(Math.max(x.px * x.shares, .1) / Math.max(f.mcap, .1))),
    pool = S.order.map((i) => S.cos[i]).filter((c) => c !== co && c.status === 'public'), k = clamp(Math.round(+n) || 10, 3, 30);
  let set = pool.filter((c) => c.ind === co.ind).sort(by(sz)).slice(0, k), wide = false;
  if (set.length < 4) { wide = true; set = set.concat(pool.filter((c) => c.ind !== co.ind && IND[c.ind].sec === IND[co.ind].sec).sort(by(sz)).slice(0, 6 - set.length)); }
  const rows = set.map((c) => facts(S, c)), KEYS = [['evx', 'EV / EBITDA', 'mult', -1], ['evs', 'EV / revenue', 'mult', -1], ['pe', 'P/E', 'mult', -1], ['growth', 'Growth', 'pct', 1],
      ['margin', 'EBITDA margin', 'pct', 1], ['lev', 'Debt / EBITDA', 'mult', -1], ['fcfy', 'Free cash flow yield', 'pct', 1], ['divy', 'Dividend yield', 'pct', 1]];
  const stats = KEYS.map(([key, label, fmt, good]) => { const v = rows.map((r) => r[key]).filter((x) => x != null && Number.isFinite(x) && x < 90), x = f[key];
      return { key, label, fmt, good, n: v.length, co: x ?? null, lo: quantile(v, .25), mid: v.length ? median(v) : null, hi: quantile(v, .75), rank: x == null ? null : pctRank(v, x) }; }),
    st = Object.fromEntries(stats.map((s) => [s.key, s]));
  const eqOf = (ev) => Math.max(0, ev - Math.max(f.debt, f.owe) - f.other + f.cash + f.inv + f.soon) / co.shares, // creditors are owed par, whatever their paper trades at
    imp = (label, s, base, fn) => (s?.mid != null && base > 0 ? { label, lo: fn(s.lo * base), mid: fn(s.mid * base), hi: fn(s.hi * base) } : null), P = precedents(S, co.ind, 8),
    px = P.map((p) => p.evx).filter((x) => x != null && x > 0 && x < 40), pr = px.length >= 2 ? { lo: quantile(px, .25), mid: median(px), hi: quantile(px, .75) } : null;
  const implied = [imp('EV / EBITDA', st.evx, f.ebitda, eqOf), imp('EV / revenue', st.evs, f.rev * clamp(f.margin / Math.max(st.margin.mid ?? f.margin, .02), .4, 1.6), eqOf),
      imp('P/E', st.pe, f.eps, (x) => x), imp('Precedent deals', pr, f.ebitda, eqOf)].filter(Boolean), fair = implied.slice(0, 3).filter((x) => x.label !== 'Precedent deals'),
    value = fair.length ? sum(fair, (x) => x.mid * (x.label === 'EV / EBITDA' ? 2 : x.label === 'P/E' ? 1 : .5)) / sum(fair,
      (x) => (x.label === 'EV / EBITDA' ? 2 : x.label === 'P/E' ? 1 : .5)) : null;
  const e = st.evx; return { ok: true, co: co.id, name: co.name, self: f, peers: rows.sort(by((r) => -r.mcap)), wide, stats, implied, value,
      upside: value == null ? null : value / co.px - 1, precedents: P, precedentStats: pr,
    msg: e.co == null || e.mid == null ? `${co.name} has no meaningful multiple to compare.` : `${co.name} trades at ${mult(e.co)} EBITDA against ${mult(e.mid)} for ${rows.length} peers. ${Math.abs(e.co / e.mid - 1) < .07 ? 'The market has formed the same opinion of all of them.' : e.co < e.mid ? st.growth.rank != null && st.growth.rank < .35 ? 'It is cheap, and it grows more slowly than most, so perhaps it should be.' : 'It is cheap, and the growth does not explain why.' : st.growth.rank != null && st.growth.rank > .65 ? 'It is dear, and grows faster than most, which is the usual excuse.' : 'It is dear, and the growth does not explain why.'}` };
}

// ---------- capital structure ----------
const NOTCH = (rank, R) => (R > .9 ? (rank < 40 ? -2 : -1) : R > .7 ? -1 : R > .3 ? 0 : R > .1 ? 1 : 2); // recovery notching around the corporate rating
export const trancheRating = (co, D) => (co.status === 'ch11' ? 20 : clamp(co.rat + (isIG(co.rat) ? Math.min(0, NOTCH(D.rank, D.rec)) * .5 : NOTCH(D.rank, D.rec)), 0, 19) | 0);
// Who gets what at a given enterprise value. Outside court: 5% to the professionals and only the cash that would survive the fall.
// In chapter 11 the case page's own arithmetic: its fees, its claims, all the cash in the estate. -> v => {rec: {debt: share of face}, eq, guc, rows}
function divide(S, co, live = debtsOf(S, co).filter((d) => d.face > 1e-9)) {
  const c = co.status === 'ch11' ? CH.caseOf?.(S, co.id) : null; if (!c) return (v) => waterfall(S, co, { ev: v, cash: Math.min(co.cash, v * .04), admin: v * .05, debts: live });
  const cs = CH.classesOf(S, c), rows0 = live.map((d) => ({ id: d.id, name: d.name, rank: d.kind === 'DIP' ? 0 : d.rank, k: cs.find((k) => k.debts.includes(d.id)) })).sort((a, b) => a.rank - b.rank);
  return (v) => { const x = CH.dist(S, c, v, { cs }), rows = rows0.map((r) => ({ id: r.id, name: r.name, rank: r.rank, rec: r.k?.claim > 0 ? clamp(x[r.k.key] / r.k.claim, 0, 1) : 0 })), g = cs.find((k) => k.key === 'GUC'); return { rows, rec: Object.fromEntries(rows.map((r) => [r.id, r.rec])), eq: x.EQ, guc: g?.claim > 0 ? clamp(x.GUC / g.claim, 0, 1) : null }; };
}
export function capTable(S, coId, o = {}) { // o.drawn: share of the revolver assumed drawn by the time it matters
  const co = sane(S, coId); if (!co) return gone(S, coId); const a = gate(o, { drawn: [0, 1], points: [8, 80], top: [.2, 6] }); if (!a) return bad('Those assumptions are not numbers.');
  const f = facts(S, co), e = f.ebitda, ev = capital(S, co).EV, ch = co.status === 'ch11', ds = debtsOf(S, co).map((d) => (d.kind === 'RCF' && a.drawn && !ch ? { ...d,
          face: Math.max(d.face, d.commit * a.drawn) } : d)).sort((x, y) => x.rank - y.rank || x.mat - y.mat), D = sum(ds, (d) => d.face), x = (v) => (e > 0 ? v / e : null);
  let cum = 0, cumM = 0;
  const rows = ds.map((d) => { const from = cum; cum += d.face; cumM += d.face * d.px; const T = (d.mat - S.day) / DAYS_YR;
      return { id: d.id, name: d.name, kind: d.kind, rank: d.rank, rankName: d.silo ? `${rankName(d.rank)}, ring-fenced subsidiary` : rankName(d.rank), silo: d.silo || null, face: d.face,
          commit: d.kind === 'RCF' ? d.commit : null, px: d.px, mv: d.face * d.px, ytm: d.ytm ?? debtYield(S, d), spread: d.face > 0 ? spreadOf(S, d) : null, cpn: d.cpn, fix: d.fix,
          cur: d.fix ? d.cpn : S.mac.short + d.cpn, mat: d.mat, yrs: T, pik: !!d.pik, conv: d.conv?.px || null, rat: trancheRating(co, d), rating: d.kind === 'DIP' ? 'Not rated' : RATINGS[trancheRating(co, d)],
          from: x(from), lev: x(cum), netLev: x(cum - f.cash), create: x(cumM - f.cash), ltv: cum / Math.max(ev + f.cash + f.inv, 1e-9), rec: d.rec,
          holders: Object.keys(d.holders).map((k) => ({ id: k, name: k === 'ST' ? 'Dispersed holders' : nameOf(S, k), face: d.holders[k], pct: d.face > 0 ? d.holders[k] / d.face : 0,
            you: root(S, k) === 'P' })).sort(by((h) => -h.face)).slice(0, 5) }; });
  const live = ds.filter((d) => d.face > 1e-9), at = divide(S, co, live), n = Math.round(a.points ?? 33),
    top = Math.max(ev, D + f.other, 1) * (a.top ?? 1.4), curve = { x: [], series: live.map((d) => ({ id: d.id, name: d.name, rank: d.rank, y: [], v: [] })), equity: [], fulcrum: [] };
  for (let i = 0; i < n; i++) { const v = top * i / (n - 1), w = at(v); curve.x.push(v);
    for (const s of curve.series) { const r = w.rec[s.id] ?? 0; s.y.push(r); s.v.push(r * live.find((d) => d.id === s.id).face); } curve.equity.push(w.eq);
    curve.fulcrum.push(live.length && v > 0 ? fulcrum(w)?.id ?? null : null); }
  const w0 = at(ev), fc = live.length ? fulcrum(w0) : null, breaks = live.map((d) => ({ id: d.id, name: d.name,
          starts: bisect((v) => (at(v).rec[d.id] > .02 ? 1 : -1), top * 1e-4, top * 3, 40), full: bisect((v) => (at(v).rec[d.id] >= .995 ? 1 : -1), top * 1e-4, top * 3, 40) }));
  for (const b of breaks) { b.xStarts = b.starts == null ? null : x(b.starts); b.xFull = b.full == null ? null : x(b.full); }
  const need = breaks.some((b) => b.full == null) ? null : Math.max(0, ...breaks.map((b) => b.full)), secured = sum(live.filter((d) => d.rank < 40), (d) => d.face);
  return { ok: true, co: co.id, name: co.name, court: ch, src: f.src, ebitda: e, ev, evMkt: f.ev, debt: D, cash: f.cash, inv: f.inv, other: f.other, mcap: f.mcap,
      liquidity: f.cash + sum(ds, (d) => (d.kind === 'RCF' ? Math.max(0, d.commit - d.face) : 0)), lev: x(D), secLev: x(secured), cov: f.cov, rows, curve, breaks,
      now: { rec: w0.rec, fulcrum: fc && fc.rec < .995 ? fc.id : null, equity: w0.eq, guc: w0.guc }, fulcrum: fc && fc.rec < .995 ? { id: fc.id, name: fc.name, rec: fc.rec } : null,
    msg: !live.length ? `${co.name} owes nobody anything worth restructuring.` : fc && fc.rec < .995 ? `At ${money(ev)} value breaks in the ${fc.name}, which would recover ${pct(fc.rec, 0)}. ${co.status === 'ch11' ? 'Under most plans those holders become the shareholders.' : 'Whoever owns that owns the conversation.'}` : ch ? `At ${money(ev)} every lender is covered and something is left over, which is rare in chapter 11 and tends to bring out the old shareholders.` : `At ${money(ev)} every lender is covered${e > 0 ? `, ${mult(D / e)} of debt against ${mult(ev / e)} of value` : ''}. ${need == null ? '' : `The enterprise would have to lose ${pct(1 - Math.min(1, need / Math.max(ev, 1e-9)), 0)} of its value before anyone needed a lawyer.`}` };
}
export function distressedCandidates(S, n = 25) { // companies whose creditors should be reading their documents
  const rows = [];
  for (const id of S.order) {
    const co = S.cos[id]; if (co.status === 'dead') continue; const ds = debtsOf(S, co).filter((d) => d.face > .5); if (!ds.length) continue;
    const lo = ds.reduce((m, d) => (d.px < m.px ? d : m)); if (co.status !== 'ch11' && co.h < .06 && lo.px > .8 && !co.dis) continue;
    const f = facts(S, co), ev = capital(S, co).EV, st = CH.defaultState(S, co), wf = divide(S, co)(ev), fc = fulcrum(wf), F = fc && S.debts[fc.id],
      next = Math.min(...ds.map((d) => d.mat));
    rows.push({ id, name: co.name, ind: co.ind, status: co.status === 'ch11' ? 'Chapter 11' : st && st.kind !== 'looming' ? 'In default' : 'Stressed', debt: f.debt, lev: f.lev, cov: f.cov,
          pd: f.pd, minPx: lo.px, minName: lo.name, minId: lo.id, ltv: f.debt / Math.max(ev + f.cash + f.inv, 1e-9), fulcrum: F && fc.rec < .995 ? F.name : null,
          fulcrumId: F && fc.rec < .995 ? F.id : null, fulcrumPx: F && fc.rec < .995 ? F.px : null, fulcrumRec: fc?.rec ?? null, next,
          runway: f.fcf < 0 ? (f.cash + sum(ds, (d) => (d.kind === 'RCF' ? Math.max(0, d.commit - d.face) : 0))) / -f.fcf : null, px: co.px, ytm: lo.ytm });
  }
  return rows.sort(by((r) => r.minPx - (r.status === 'Stressed' ? 0 : .3))).slice(0, n);
}

// ---------- merger arbitrage ----------
export function riskArb(S) { // every announced bid: what the market pays you to wait, and what it costs to be wrong
  return S.deals.filter((d) => d.announced && d.kind !== 'proxy' && S.cos[d.tgt]?.status === 'public').map((d) => {
    const co = S.cos[d.tgt], q = DEALS.dealSpread?.(S, d) || (() => { const v = (d.cash || 0) + (d.stock ? d.stock.ratio * (S.cos[d.stock.co]?.px || 0) : 0),
          days = Math.max(1, (d.exp ?? S.day + 60) - S.day), fall = d.p0 || co.px, g = v / co.px - 1;
        return { offer: v, win: v, px: co.px, gross: g, days, ann: g * DAYS_YR / days, odds: d.odds, implied: v > fall ? clamp((co.px - fall) / (v - fall), 0, 1) : null, fall,
            down: fall / co.px - 1, ev: d.odds * g + (1 - d.odds) * (fall / co.px - 1) }; })();
    return { id: d.id, co: d.tgt, name: co.name, by: d.by, byName: nameOf(S, d.by), kind: d.kind, stage: d.stage, hostile: !!d.hostile, cashPct: d.mixc ?? 1, offer: q.offer, px: co.px,
        gross: q.gross, days: q.days, ann: q.ann, breakPx: q.fall, down: q.down, implied: q.implied, odds: q.odds, edge: q.implied == null ? null : q.odds - q.implied, ev: q.ev,
        hedge: d.stock ? { co: d.stock.co, ratio: d.stock.ratio } : null, yours: root(S, d.by) === 'P', verdict: root(S, d.by) === 'P' ? 'Your own bid' : q.ev > .02 ? 'Paid to wait' : q.ev < -.01 ? 'Paid to leave' : 'Fairly priced' };
  }).sort(by((r) => -r.ev));
}

// ---------- capital-structure arbitrage ----------
// One company, three opinions of its default risk: the share price, the default swap and each bond. The
// structural model turns the first two into a five-year spread; each bond is held against the spread its own
// recovery and liquidity deserve. The hedge ratio is the stock that offsets the protection for a small move.
export function capArb(S, coId, notional = 10) {
  const co = sane(S, coId); if (!co) return gone(S, coId); if (co.status === 'ch11') return bad(`${co.name} is in chapter 11. The swaps have settled and the shares are waiting for a plan, so there is nothing left to compare.`); if (co.status !== 'public') return bad(`${co.name} has no traded shares to compare with its debt.`);
  const k = capital(S, co), T = 5, n = clamp(+notional || 10, .1, 1e5); if (k.D < 5) return bad(`${co.name} owes too little for anyone to have an opinion about it.`);
  const spreadAt = (h) => DV.cdsSpread?.({ ...S, cos: Object.assign(Object.create(S.cos), { [co.id]: { ...co, h } }) }, co.id, T) ?? h * .6, E = co.px * co.shares,
    V = bisect((v) => equityValue(v, k.D, k.vol) - E, k.D * .02, (k.V + E + k.D) * 3) ?? k.V, hE = hazard(S, V, k.D, k.vol, co.liq), sE = spreadAt(hE), sC = spreadAt(co.h);
  const bonds = debtsOf(S, co).filter((d) => d.kind !== 'RCF' && d.face > 1 && !d.conv).map((d) => { const b = bondMath(S, d.id),
        fair = co.h * (1 - d.rec) + (d.rank < 40 ? .0045 : .006) * S.mac.cr + (co.small ? .006 : 0);
      return { id: d.id, name: d.name, rank: d.rank, px: d.px, z: b.z, fair, cheap: b.z - fair, basis: sC - b.z, rec: d.rec, yrs: b.T }; }).sort(by((b) => -b.cheap)),
    a = annuity(yld(S, T) + co.h, T);
  // long protection and long stock: a fall in value pays on one and costs on the other
  const mark = (x) => { const v2 = k.V * (1 + x), h2 = hazard(S, v2, k.D, k.vol, co.liq), s2 = spreadAt(h2),
      e2 = equityValue(v2, k.D, k.vol) / Math.max(equityValue(k.V, k.D, k.vol), 1e-9) - 1; return { x, eq: e2, cds: n * (s2 - sC) * annuity(yld(S, T) + h2, T) }; }, d = mark(-.02),
    shares = d.eq < -1e-9 ? d.cds / (-d.eq * co.px) : 0;
  const gap = sC - sE, rel = gap / Math.max(sE, .002), side = Math.abs(rel) < .15 || Math.abs(gap) < .0008 ? 0 : gap < 0 ? 1 : -1, carry = -side * n * sC + side * shares * co.div,
    grid = [-.4, -.3, -.2, -.1, 0, .1, .2, .3].map((x) => { const m = mark(x), eq = side * shares * co.px * m.eq, cds = side * m.cds; return { x, eq, cds, net: eq + cds }; });
  return { ok: true, co: co.id, name: co.name, T, equity: sE, cds: sC, bonds, gap, rel, h: { equity: hE, cds: co.h },
      hedge: { notional: n, shares, value: shares * co.px, cs01: n * a * 1e-4 }, side, carry, grid,
      legs: side ? [{ label: `${side > 0 ? 'Buy' : 'Sell'} ${money(n)} of five-year protection at ${bps(sC)}`,
          act: { type: 'swp.open', kind: 'cds', side: side > 0 ? 'buy' : 'sell', co: co.id, n, T } },
        { label: `${side > 0 ? 'Buy' : 'Short'} ${num(shares * 1000)}k shares`, act: { type: 'eq.trade', co: co.id, q: side * sig(shares, 4) } }] : [],
    msg: side === 0 ? `The shares and the credit of ${co.name} agree about it: ${bps(sE)} against ${bps(sC)}. There is no argument to profit from.` : side > 0 ? `The shares of ${co.name} imply ${bps(sE)} and the swap costs ${bps(sC)}. Shareholders are the more worried of the two. Buying both is the way to be right without knowing who is.` : `The swap on ${co.name} pays ${bps(sC)} and the shares imply ${bps(sE)}. The lenders are worried and the shareholders have not been told. Sell protection, short the stock, and collect the disagreement.` };
}
export function capArbScan(S, n = 15) { // widest disagreements first
  const rows = []; for (const id of S.order) { const co = S.cos[id]; if (co.status !== 'public' || co.deal || co.dis || co.h > .6 || totalDebt(S, co) < 100) continue;
    const r = capArb(S, id); if (r.ok) rows.push({ id, name: co.name, equity: r.equity, cds: r.cds, gap: r.gap, rel: r.rel, cheap: r.bonds[0]?.cheap ?? null, bond: r.bonds[0]?.name ?? null,
          view: r.side > 0 ? 'Buy protection, buy stock' : r.side < 0 ? 'Sell protection, short stock' : 'Fair' }); }
  return rows.sort(by((r) => -Math.abs(r.gap) * Math.min(1, Math.abs(r.rel)) - (r.view === 'Fair' ? 0 : 100))).slice(0, n); // a trade before a rounding error, however wide
}

// ---------- bonds ----------
// The engine's convention throughout: coupons accrue continuously and yields compound continuously.
const pxAt = (c, y, T, red = 1) => c * annuity(y, T) + red * Math.exp(-y * T);
const yAt = (c, p, T, red = 1) => bisect((y) => pxAt(c, y, T, red) - p, -.9, 10, 60);
// x: a debt id, a Treasury id, or {cpn, T, px} for a bond that exists only in conversation.
export function bondMath(S, x, o = {}) {
  const D = own(S.debts, x), G = own(S.govs, x), sp = x && typeof x === 'object' ? gate(x, { cpn: [0, 1], T: [.02, 60], px: [.001, 10] }) : null;
  if (!D && !G && !(sp && sp.T && sp.px)) return bad('No such bond.'); if (D && closedBook(S, D.co)) return bad(closedBook(S, D.co));
  const co = D && S.cos[D.co], T = Math.max(sp ? sp.T : ((D || G).mat - S.day) / DAYS_YR, .02), p = clamp(+o?.px || (sp || D || G).px, .001, 10), flt = !!D && !D.fix,
    swp = yld(S, T * .55) * .5 + yld(S, T) * .5, c = sp ? sp.cpn || 0 : flt ? swp + D.cpn : (D || G).cpn, y = yAt(c, p, T) ?? 10, dy = 1e-4, P0 = pxAt(c, y, T), up = pxAt(c, y + dy, T),
    dn = pxAt(c, y - dy, T);
  const n = Math.max(2, Math.ceil(T * 4)), dt = T / n, z = bisect((s) => { let v = 0;
      for (let i = 0; i < n; i++) { const t = (i + .5) * dt; v += c * dt * Math.exp(-(yld(S, t) + s) * t); } return v + Math.exp(-(yld(S, T) + s) * T) - p; }, -.9, 40, 60) ?? 0;
  const dur = flt ? Math.min(.25, T) : (dn - up) / (2 * dy * P0), conv = flt ? 0 : (up + dn - 2 * P0) / (dy * dy * P0);
  let ytc = null, worst = { y, day: D || G ? (D || G).mat : S.day + T * DAYS_YR, px: 1, how: 'maturity' };
  if (D && D.callDay != null && D.kind !== 'RCF') for (let d = Math.max(D.callDay, S.day + 65), first = true; d < D.mat - 130; d += 130,
      first = false) { const red = 1 + callCost({ ...S, day: d }, D), yc = yAt(c, p, (d - S.day) / DAYS_YR, red); if (yc == null) continue; if (first) ytc = { y: yc, day: d, px: red };
    if (yc < worst.y - 1e-9) worst = { y: yc, day: d, px: red, how: 'call' }; }
  // hold a year on an unchanged curve
  const hz = Math.min(1, T), T1 = Math.max(T - hz, 0), y1 = y + (T1 > 0 ? yld(S, T1) - yld(S, T) : 0), carry = c * hz, p1 = T1 > .01 ? pxAt(c, y1, T1) : 1,
    pull = (T1 > .01 ? pxAt(c, y, T1) : 1) - p, roll = p1 - p - pull, tot = (carry + pull + roll) / p;
  return { ok: true, id: D?.id || G?.id || null, name: D ? `${co.name} ${D.name}` : G ? G.name : `${pct(c, 2)} bond, ${num(T, 1)} years`, kind: D ? D.kind : G ? 'GOV' : 'SPEC',
      co: co?.id || null, T, cpn: c, float: flt, px: p, y, current: c / p, ytc, ytw: worst.y, worst, dur, macaulay: dur, conv, dv01: dur * p * 1e-4, spread: y - yld(S, T), z,
      parity: D?.conv ? co.px / D.conv.px : null, year: { carry: carry / p, pull: pull / p, roll: roll / p, total: tot,
        breakeven: dur > .3 && T1 > .1 ? (tot - yld(S, hz)) / Math.max(annuity(y1, T1), .05) : null },
      curve: [-.03, -.02, -.01, 0, .01, .02, .03].map((s) => ({ x: s, px: flt ? pxAt(c + s, y + s, T) : pxAt(c, y + s, T), dur: 1 - dur * s, conv: 1 - dur * s + conv * s * s / 2 })),
    msg: `${pct(y, 2)} to maturity${worst.how === 'call' ? `, ${pct(worst.y, 2)} if it is called at the worst moment` : ''}, ${bps(z)} over the Treasury curve. ${flt ? 'It floats, so rates are somebody else’s problem.' : `A hundred basis points moves it about ${pct(dur * .01)}.`}` };
}

// ---------- the Treasury curve as a source of trades ----------
const histRank = (h, f, now) => { const v = h.d.map((_, i) => f(i)).filter(Number.isFinite); return v.length > 12 ? pctRank(v, now) : null; };
export function curveTrades(S) {
  const h = S.hist, s = S.mac.short, y = (T) => yld(S, T), a = (T) => annuity(y(T), T), fwd = (T, t) => (y(T + t) * (T + t) - y(T) * T) / t;
  // carry and roll-down over a quarter, financed at the policy rate
  const pts = [.25, .5, 1, 2, 3, 5, 7, 10, 20, 30].map((T) => { const q = Math.min(.25, T / 2), D = a(T), roll = (y(T) - y(T - q)) * a(Math.max(T - q, .01)), carry = (y(T) - s) * .25;
      return { T, label: T < 1 ? `${T * 12}m` : `${T}y`, y: y(T), fwd1: fwd(T, 1), fwd5: fwd(T, 5), dur: D, carry, roll, cr: carry + roll, cushion: D > .4 ? (carry + roll) / D : null }; });
  // $m face for `dv` $m a basis point; receiving fixed is being long
  const K = { 2: 'y2', 10: 'y10', 30: 'y30', .25: 'y3m' }, at = (T) => pts.find((p) => p.T === T),
    leg = (T, dv, side) => ({ T, side, n: dv / (at(T).dur * 1e-4), dv01: dv, act: T < .5 ? null : { type: 'swp.open', kind: 'irs', side: side > 0 ? 'receive' : 'pay', T,
          n: sig(dv / (at(T).dur * 1e-4), 3) } });
  const slopes = [[.25, 10], [2, 10], [10, 30]].map(([p, q]) => { const v = y(q) - y(p), dv = .01, L = [leg(p, dv, 1), leg(q, dv, -1)], c = sum(L, (l) => l.side * l.n * at(l.T).cr);
      return { id: `${p}s${q}s`, name: `${p < 1 ? '3-month' : `${p}-year`} against ${q}-year`, level: v, pct: histRank(h, (i) => h[K[q]][i] - h[K[p]][i], v),
          steepener: { legs: L, carry: c }, flattener: { legs: L.map((l) => leg(l.T, dv, -l.side)), carry: -c } }; });
  const flies = [[2, 5, 10], [2, 10, 30], [5, 10, 30]].map(([p, q, r]) => { const v = 2 * y(q) - y(p) - y(r), dv = .01, L = [leg(p, dv / 2, -1), leg(q, dv, 1), leg(r, dv / 2, -1)],
        c = sum(L, (l) => l.side * l.n * at(l.T).cr), kn = K[p] && K[q] && K[r], w = kn ? histRank(h, (i) => 2 * h[K[q]][i] - h[K[p]][i] - h[K[r]][i], v) : null;
      return { id: `${p}-${q}-${r}`, name: `${p}-${q}-${r} butterfly`, level: v, pct: w, legs: L, carry: c,
          view: w == null ? (c > 0 ? 'Owning the middle pays you to wait' : 'Owning the middle costs money to hold') : w > .75 ? 'The middle is cheap: buy it against the wings' : w < .25 ? 'The middle is dear: sell it against the wings' : 'The middle is about where it belongs' }; });
  const best = pts.filter((p) => p.T >= 1).reduce((m, p) => (p.cr / p.dur > m.cr / m.dur ? p : m)), slope = y(10) - y(2);
  return { ok: true, points: pts, slopes, flies, best: best.T, forwards: [0, .25, .5, 1, 1.5, 2, 3, 4, 5, 7, 9].map((T) => ({ T, short: fwdShort(S, T), y10: fwd(T || 1e-6, 10) })),
      msg: `The curve runs from ${pct(y(.25), 2)} at three months to ${pct(y(10), 2)} at ten years. ${slope < -.001 ? 'It is inverted, which has an excellent record and a poor sense of timing.' : slope < .004 ? 'It is nearly flat, so nobody is paid to wait.' : 'It slopes upward, as the textbooks insist.'} ${best.cr > 0 ? `The best carry for the risk is at ${best.T} year${best.T > 1 ? 's' : ''}.` : `Every maturity costs money to hold at this policy rate, and ${best.T} years costs least for the risk.`}` };
}

// ---------- futures curves ----------
export function futCurve(S, c) { // roll: annual return to a long if spot never moves
  if (!own(S.cmd, c)) return bad('No such commodity.'); const C = CMD[c], spot = S.cmd[c].px, L = DV.futList?.(S, c),
    rows = (L?.length ? L.map((f) => ({ exp: f.exp, T: f.T, px: f.px, notional: f.notional, margin: f.margin })) : [1, 3, 6, 9, 12,
        18].map((m) => ({ exp: S.day + Math.round(m * DAYS_YR / 12), T: m / 12, px: futPx(S, c, m / 12) }))).filter((f) => f.T > .01).map((f) => ({ ...f, label: fmtMY(S, f.exp),
          basis: f.px / spot - 1, roll: Math.log(spot / f.px) / f.T })); if (!rows.length) return bad('Nothing is listed.');
  rows.forEach((r, i) => { r.spread = i ? r.px - rows[i - 1].px : r.px - spot; r.rollNext = i ? Math.log(rows[i - 1].px / r.px) / Math.max(r.T - rows[i - 1].T, .02) : r.roll; });
  const y1 = rows.reduce((m, r) => (Math.abs(r.T - 1) < Math.abs(m.T - 1) ? r : m)), shape = y1.roll > .015 ? 'backwardation' : y1.roll < -.015 ? 'contango' : 'flat';
  return { ok: true, id: c, name: C.name, unit: C.unit, spot, rows, shape, roll1y: y1.roll, seasonal: !!C.seas,
      msg: `${C.name} is ${shape === 'flat' ? 'flat along the curve' : `in ${shape}`}: a year out it is ${fpx(y1.px)} against ${fpx(spot)} spot. ${shape === 'backwardation' ? `Holding a long earns ${pct(y1.roll)} a year if nothing happens.` : shape === 'contango' ? `Holding a long costs ${pct(-y1.roll)} a year if nothing happens, which it usually does.` : 'Time is, for once, free.'}` };
}

// ---------- a margin account, and the orders that will draw on it ----------
// What an account's own orders have still to do: [{co, q (signed), v (dollars, at what working it should cost, or at its limit), n (shares held or short when it is done)}].
const toDo = (S, eid) => S.orders.flatMap((o) => { const co = S.cos[o.co], left = o.q - o.done, n = pos(S, eid, o.co) + o.side * left; if (o.eid !== eid || !co || !['public', 'ch11'].includes(co.status) || !(left > 1e-9) || o.side < 0 && !o.short && n < 0) return [];
  return [{ co, q: o.side * left, n, v: o.side > 0 ? Math.min(workPath(S, co, 1, left, o.part).cost, o.limit ? left * o.limit : Infinity) : left * co.px }]; });
// What they will still want. cost: the buying. hold: the collateral that and any short selling will tie up. Buying back a short, and selling what is owned, free more than
// they take. A company has no margin account, so for it both are cash. of(bp): how much of the buying power bp that leaves for something new.
export function onOrder(S, eid) {
  const R = { cost: 0, hold: 0, n: 0 }, firm = isCo(S, eid);
  for (const { co, q, v, n } of toDo(S, eid)) { const x = v * clamp(n / q, 0, 1); if (!(x > 1e-9)) continue; R.n++; if (q > 0) R.cost += x; R.hold += x * (firm ? 1 : q > 0 ? Math.max(.5, eqReq(S, co, n)) : eqReq(S, co, n)); }
  const had = !R.n ? 1 : firm ? Math.max(0, ent(S, eid).cash - (H.derivMargin?.(S, ent(S, eid)) || 0)) : account(S, eid).excess; R.of = (bp) => (R.n ? bp * clamp(1 - R.hold / Math.max(had, 1e-9), 0, 1) : bp); return R;
}
// How far things have to go wrong before the broker telephones a person who has just bought dq shares of co (sold, if negative) at px, paid the fee, and moved the
// price to `to`; with `orders`, once everything he has working has filled as well. fall: everything he owns that can fall, shares and company bonds alike, all at once
// and together with whatever he has on them by swap or option (all), and this share by itself (one). rise: the same upwards, for what he is short of. room: the
// collateral to spare before anything moves. The account is worked out afresh at each price by the broker's own rules, so requirements that change with the price are
// in it. Treasuries stay put: they do not fall with shares. null: no fall, or no rise short of fourfold, would do it.
export function brink(S, eid, { co = null, dq = 0, px = co?.px, fee = 0, to = co?.px, orders = false } = {}) {
  const e = ent(S, eid); if (!e?.port || isCo(S, eid) || e.kind === 'credit') return null; const eq = { ...e.port.eq }, P = e.port, put = (id, q) => { const n = (eq[id]?.q || 0) + q; if (Math.abs(n) > 1e-12) eq[id] = { cost: 0, day: S.day, ...eq[id], q: n }; else delete eq[id]; };
  let cash = e.cash, ix = 0; if (co && dq) { put(co.id, dq); cash -= dq * px + fee; } if (orders) for (const o of toDo(S, eid)) { put(o.co.id, o.q); cash -= Math.sign(o.q) * o.v; }
  const ents = { ...S.ents, [eid]: { ...e, cash, port: { ...P, eq } } }, side = { 1: new Set(), [-1]: new Set() }, add = (id, x) => { if (x && S.cos[id]) side[Math.sign(x)].add(id); }, swp = P.swp.filter((w) => w.kind === 'trs');
  for (const k in eq) add(k, eq[k].q); for (const w of swp) if (!eq[w.co]) add(w.co, w.dir); for (const o of P.opt) { const d = o.q * (o.cp === 'C' ? 1 : -1); if (o.und.t === 'idx') ix += d * o.mult; else if (o.und.t === 'eq' && !eq[o.und.id] && !swp.some((w) => w.co === o.und.id)) add(o.und.id, d); }
  const bonds = Object.keys(P.debt).filter((k) => S.debts[k] && P.debt[k].q > 0), left = (names, k, all) => { const X = { ...S, ents, cos: { ...S.cos }, debts: { ...S.debts } }; if (co) X.cos[co.id] = { ...co, px: to }; for (const id of names) X.cos[id] = { ...X.cos[id], px: X.cos[id].px * k };
    if (all) { if (k < 1) for (const id of bonds) X.debts[id] = { ...S.debts[id], px: S.debts[id].px * k }; if (ix * (k - 1) < 0) X.idx = S.idx * k; } return account(X, eid).excess; };
  const first = (names, s, all) => { const max = s < 0 ? .99 : 3, ok = (f) => left(names, 1 + s * f, all) >= 0; let lo = 0, hi = null; if (!ok(0)) return 0; for (const f of [.02, .05, .1, .15, .2, .3, .45, .7, 1]) { if (ok(f * max)) lo = f * max; else { hi = f * max; break; } } if (hi == null) return null; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (ok(m)) lo = m; else hi = m; } return hi; };
  const look = (s) => { const L = [...side[s]], more = s > 0 ? bonds.length : 0, q = co ? eq[co.id]?.q || 0 : 0; return { all: L.length + more ? first(L, -s, true) : null, one: q * s > 0 ? first([co.id], -s, false) : null, n: L.length + more, what: s < 0 ? 'everything you are short of' : more ? 'all your shares and bonds' : 'all your shares' }; };
  return { room: left([], 1, false), fall: look(1), rise: look(-1) };
}
// An order worked over days, as workPath prices it, behind whatever the player's group already has working on the same side of the same shares: those come out of the same
// day's volume, the earliest first, and have moved the price by the time this one gets its turn. ahead: the shares in front of it.
export function orderPath(S, co, side, q, part) {
  const L = working(S, co, side), ahead = sum(L, (x) => x.q), W = workPath(S, co, side, q, part); if (!L.length) return { ...W, ahead };
  const cost = workPath(S, co, side, ahead + q, part).cost - workPath(S, co, side, ahead, part).cost; return { ...W, days: fillDays(co, [...L, { q, part }]).at(-1), cost, avg: cost / q, ahead };
}
