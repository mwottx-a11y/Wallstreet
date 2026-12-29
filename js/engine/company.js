// Companies as businesses: weekly operations, quarterly closes, and the financing decisions that
// management makes when nobody interesting is in charge.
import { IND } from '../data/industries.js';
import { CEO_TRAITS } from '../data/people.js';
import { rnd, rndn, chance, rrange, clamp, sig, sum, money, pct, spct, px as fpx, DAYS_YR, DAYS_QTR, fmtQtr } from './util.js';
import { H } from './hooks.js';
import { news, inbox } from './news.js';
import { cash, ent, isCo, income, addDebt, reduceDebt, drawDebt, removeDebt, payHolders, debtsOf, totalDebt, publicFloat, retireShares, issueShares, root, groupStake, moveShares, cpnOf, paidTo, owedBy, payOwed } from './ledger.js';
import { trueEbitda, coRev, hqCost, spread, estEbitda, capital, hazard, repriceDebt, shadowNotch, RATINGS, isIG, yld, annuity, waterfall, defaultEV, portMV, RANK, segEV, equityValue, toll, EASE, tide, push, growX, spendOn, heal, informed } from './valuation.js';
import { genDocs, assignLenders, depLife, newCeo } from './state.js';
import { done, sway, dealt, placing, soldBack, takeBack, unknocked, BACK } from './sway.js';

export const TAX = .25;
// Shared with the forecasting code so that projections and the engine cannot drift apart.
export const GROW = { ind: .70, infl: .60 }; // pass-through of industry growth and inflation into revenue
export const LEND = { cap: .125, capPriv: .145, ltv: .85, ltvPriv: .80 }; // the most a lender will charge, and lend against
// How a business answers to the people running it. Overhead is measured as a share of the industry's normal margin.
//   base   what an ordinary company carries beyond what a lean one would      squeeze  extra margin while cuts are under way: hiring frozen, bills late
//   trim   how fast a full-strength programme removes it, a year               creep    how fast it grows back towards what this management lives with
//   lead   how fast a management that lives with less gets there unasked      flesh    quality lost a year to cuts that find overhead
//   bone   and to cuts that find none                                         bill     severance and leases, per dollar of yearly saving
export const OVERHEAD = { base: .12, squeeze: .06, trim: 1.1, creep: .12, lead: .35, flesh: .03, bone: .13, bill: .8 };
export const SKILL = .05; // margin that comes with an able chief executive
export const OUTLOOK = { sd: .25, k: .45, pull: .028 }; // expected growth: news each year (times industry volatility), how fast it fades, and what quality is worth
const W = 1 / 52;
export const fatOf = (co) => co.fat ?? OVERHEAD.base; // saves from before overhead was counted carry the ordinary amount
export const fatNorm = (co, ceo = co.ceo) => clamp(OVERHEAD.base - .09 * (ceo.skill || 0) - .04 * (ceo.cost || 0) + .03 * (spread(co) - 1) + (co.lax || 0), .01, .4); // what this management would settle at
export function fatStep(co, mg, dt, fat = fatOf(co), ceo = co.ceo) { const n = fatNorm(co, ceo), O = OVERHEAD, up = n > fat; return clamp(fat + ((n - fat) * (up ? O.creep * (1 - mg.cost) : O.lead) - mg.cost * O.trim * fat) * dt, 0, .6); }
export const cutBill = (segs, mg, dt, fat) => (mg.cost > 0 ? OVERHEAD.bill * mg.cost * OVERHEAD.trim * fat * dt * sum(segs, (s) => s.rev * IND[s.ind].mgn) : 0); // what a programme costs while it runs
export function mixFat(A, segsB, fatB) { const w = (L) => sum(L, (s) => s.rev * IND[s.ind].mgn), a = w(A.segs), b = w(segsB); return a + b > 0 ? (fatOf(A) * a + fatB * b) / (a + b) : fatOf(A); } // businesses bring their overheads with them. Call before the divisions are added
// Being listed costs money that has nothing to do with the business: a second set of auditors, the exchange, directors' insurance, people to talk to analysts. Every listed margin has
// it in already. A company taken off the exchange stops paying as the contracts run out, and pays again from the day it is sold back to the public. It hardly depends on size, so it
// weighs on small companies most.
//   share   of the trade's normal margin, up to `rev` of revenue ($mm a year); from there on it falls with revenue to the power `pow`
export const LISTED = { share: .03, rev: 200, pow: .6 };
export const listing = (co) => LISTED.share * Math.min(1, (LISTED.rev / Math.max(coRev(co), 1)) ** LISTED.pow);
export const listingBill = (co) => listing(co) * sum(co.segs, (s) => s.rev * IND[s.ind].mgn); // $mm a year
export const borne = (co, fat = fatOf(co)) => fat - (co.status === 'private' ? listing(co) : 0); // what runMargin should count against it
export function relist(co) { const x = listing(co); for (const s of co.segs) s.mgn -= x * IND[s.ind].mgn; } // the exchange, the auditors and the insurers are paid from the first day, and whoever buys the shares knows
export const wound = (fat) => OVERHEAD.flesh + OVERHEAD.bone * Math.max(0, 1 - fat / OVERHEAD.base); // quality a full-strength programme costs in a year
export const drift = (q, mg, ceo, fat) => (mg.capex - 1) * .035 + (mg.rnd - 1) * .05 + ceo.skill * .012 - mg.cost * wound(fat) + (.5 - q) * .03; // quality, per year
export const runMargin = (I, q, tide, mg, ceo, fat) => I.mgn * (.72 + .56 * q) * (1 + tide + ceo.skill * SKILL) + I.mgn * (OVERHEAD.base - fat + mg.cost * OVERHEAD.squeeze) - (mg.rnd - 1) * .02; // tide: the economy's part. Commodities come on top
export const runGrowth = (mg, ceo) => { const cx = mg.capex - 1; return cx * (cx > 0 ? .030 : .055) + ceo.grow * .012 - mg.cost * .018; };

// ---------- weekly operations ----------
export function opsWeekly(S, co) {
  const m = S.mac, g = co.mg, ceo = co.ceo; let rev = 0, e = 0, cx = 0;
  const infl = clamp(m.infl, -.02, .1), bust = co.status === 'ch11' ? 1 : 0, bill = cutBill(co.segs, g, W, fatOf(co)), fat = co.fat = fatStep(co, g, W), load = borne(co, fat), lift = runGrowth(g, ceo);
  for (const s of co.segs) {
    const I = IND[s.ind], x = S.ind[s.ind], z = rndn(S), z2 = rndn(S), idio = (.10 + I.vol * .26 + (1 - s.q) * .05) * Math.sqrt(W);
    const grow = I.g * GROW.ind + infl * GROW.infl + I.cyc * (m.gdp - .021) * 1.6 + x.g + s.g + lift - bust * .09;
    s.rev *= Math.max(.9, 1 + grow * W + z * idio * .35);
    s.g += ((s.q - .5) * OUTLOOK.pull - s.g) * OUTLOOK.k * W; // the news in it arrives daily: outlookDaily
    const t = runMargin(I, s.q, tide(S, s.ind), g, ceo, load) + push(S, s.ind) - bust * I.mgn * .12 - spendOn(s); // the market sees the last two coming: valuation.js ahead
    const dn = I.mgn * .30 * idio * z2;
    s.mgn += (t - s.mgn) * EASE + dn; s.mgn = clamp(s.mgn, -.5, .82); heal(s); if (bust && co.pv) s.dent = (s.dent || 0) + I.mgn * .12 * EASE;
    s.q = clamp(s.q + (drift(s.q, g, ceo, fat) - bust * .04) * W + rndn(S) * .035 * Math.sqrt(W), .03, .98);
    const kept = (z * idio * .35 + dn / Math.max(.03, s.mgn)) * .8 * (s.rev / Math.max(1, coRev(co))); co.hid += kept - kept * kept; // less its own square, which leaves the market right on average: earnings are a ratio to the estimate, and ratios favour the upside
    rev += s.rev * W; e += s.rev * s.mgn * W; cx += s.rev * I.cap * W;
  }
  if (bill > 0) { cash(S, co.id, -bill, 'ops'); co.qx.one -= bill; }
  co.hid = clamp(co.hid * .985, -.45, .45);
  e -= rev * hqCost(co);
  co.ac.cx = (co.ac.cx ?? cx * g.capex * co.ac.wk) + cx * g.capex; co.ac.rev += rev; co.ac.ebitda += e; co.ac.wk++; // cx: capital spending is owed by the week it was ordered in, not by the policy on the day the books close
}

// Contracts won and lost, products that catch on: what the market expects a business to grow by moves every day, the price
// moves with it (valuation.js segMult), and the revenue follows over the next few years.
export function outlookDaily(S, co) {
  const own = followed(S, co), v0 = own ? hoped(co) : 0; for (const s of co.segs) s.g += OUTLOOK.sd * IND[s.ind].vol * Math.sqrt(1 / DAYS_YR) * rndn(S);
  if (!own) { if (co.fc) delete co.fc; return; } co.fc = (co.fc || 0) + Math.log(hoped(co) / v0); if (S.day % 5 !== 4) return; const x = co.fc; delete co.fc; if (Math.abs(x) >= NOTED(co)) forecasts(S, co, x);
}
// Most of what moves one company's shares is that, and until somebody says so a holder sees a price fall for no reason. So at the end of a week in which it
// was large, the wire reports it, for the companies the player has a stake in or has asked to watch. Everybody else's would bury the page.
const hoped = (co) => sum(co.segs, (s) => s.rev * Math.max(s.mgn, .01) * growX(s.g)); // what the business is worth, as far as expected growth goes
const NOTED = (co) => Math.max(.035, .16 * IND[co.ind].vol); // a week in fifteen or so
const followed = (S, co) => co.status === 'public' && (S.watch.includes(co.id) || !!S.ents.P.port.eq[co.id] || Object.keys(co.holders).some((k) => S.cos[k]?.ctrl === 'P'));
const WIRE = { 1: [['Analysts raise growth forecasts for {co}', 'Orders are better than they had thought.'], ['Forecasters warm to {co}', 'Customers are staying, and bringing others.'], ['{co} is expected to grow faster', 'Several houses have moved their numbers in the same week, which they describe as independent work.']],
  '-1': [['Analysts trim growth forecasts for {co}', 'Orders are softer than they had thought.'], ['Forecasters cool on {co}', 'Customers are taking longer to sign, and some are not signing.'], ['{co} is expected to grow more slowly', 'Several houses have cut their numbers in the same week, which they describe as independent work.']] };
function forecasts(S, co, x) { // no templates and no draw: the world must not turn on whether the player is looking
  const up = x > 0, [hl, why] = WIRE[up ? 1 : -1][(S.day + co.id.charCodeAt(0) + co.id.length) % 3]; news(S, up ? 'outlook_up' : 'outlook_down', {}, { hl: hl.replace('{co}', co.name), body: `${why} The change ${up ? 'adds' : 'takes'} about ${pct(Math.abs(Math.exp(x) - 1), 0)} ${up ? 'to' : 'off'} what the business is worth, and this week’s price has it already. The accounts will take a year or two to show it.`, cos: [co.id], imp: 1, tone: up ? 1 : -1 });
}

// ---------- borrowing ----------
const swp = (S, T) => yld(S, T * .55) * .5 + yld(S, T) * .5;
export const effCpn = cpnOf;
export const cashYield = (S) => Math.max(0, S.mac.short - .004); // what a treasurer earns on the company's cash, credited daily by sim.js
// Price a hypothetical new tranche given the capital structure that would result.
// spec: {kind, rank, amt, T (years), fix, replaces:[debtIds], use:'cash'|'out', silo, priv}
export function quoteDebt(S, co, spec) {
  const k = capital(S, co), rep = new Set(spec.replaces || []), keep = debtsOf(S, co).filter((d) => !rep.has(d.id) && d.face > 0);
  const old = sum([...rep], (i) => S.debts[i]?.face || 0), use = spec.use || 'cash', T = Math.max(1, spec.T || 7), rank = spec.rank ?? RANK.UN, amt = Math.max(0, spec.amt);
  const D1 = sum(keep, (d) => d.face) + amt, V1 = k.V + (use === 'cash' ? amt - old : 0), nd = { id: '_new', name: 'New', rank, face: amt, claimX: spec.claimX || 1, silo: spec.silo || null, guar: spec.guar ?? null };
  const h = hazard(S, V1, D1, k.vol, Math.max(co.liq, use === 'cash' && amt > old * 1.05 ? 1.2 : co.liq));
  const wf = waterfall(S, co, { ev: defaultEV(k.EV, D1, V1), cash: 0, admin: k.EV * .03, debts: [...keep, nd] }), R = wf.rec._new ?? .4;
  const e = estEbitda(co), lev = D1 / Math.max(e, 1e-6), secLev = sum([...keep, nd].filter((d) => d.rank < 40), (d) => d.face) / Math.max(e, 1e-6);
  const r = yld(S, T) + (rank < 40 ? .0045 : .006) * S.mac.cr + (co.small ? .006 : 0) + (spec.priv ? .018 : 0) + toll(S, h, R), a = annuity(r + h, T);
  let all = (1 - Math.exp(-(r + h) * T) - Math.min(R, 1) * h * a) / a + .0015;
  const cpn = spec.fix === false ? Math.ceil((all - swp(S, T)) * 800) / 800 : Math.ceil(all * 800) / 800;
  let why = null; const cap = spec.priv ? LEND.capPriv : LEND.cap;
  if (amt <= 0) why = 'Nothing to raise.';
  else if (co.status === 'ch11') why = 'In chapter 11: only DIP financing, with court approval.';
  else if (all > cap) why = `The market would want ${pct(all)}. That is a no.`;
  else if (lev > Math.max(8.5, IND[co.ind].lev * 2.4) && D1 > V1 * .3) why = `That would be ${lev > 40 ? 'an absurd number of' : lev.toFixed(1)} turns of EBITDA. Nobody will underwrite it.`;
  else if (D1 > V1 * (spec.priv ? LEND.ltvPriv : LEND.ltv)) why = 'Lenders see no equity cushion beneath them.';
  else if (S.mac.cr > 2.5 && h > .035 && !spec.priv) why = 'The high-yield window is shut.';
  else if (e <= 0 && D1 > V1 * .25) why = 'No EBITDA to lend against.';
  const fee = (h < .012 ? .006 : h < .04 ? .0175 : .025) + (spec.priv ? .01 : 0);
  return { ok: !why, why, cpn: Math.max(cpn, .0075), all, spread: all - yld(S, T), h, rec: R, lev, secLev, fee, D1, V1, amt, T, rank, ltv: D1 / Math.max(V1, 1e-6) };
}
export function issueDebt(S, co, spec, q = null) { // executes a quote; cash arrives net of fees
  q ||= quoteDebt(S, co, spec); if (!q.ok && !spec.force) return null;
  const fix = spec.fix !== false, mat = S.day + Math.round(q.T * DAYS_YR), yr = +S.start.slice(0, 4) + Math.floor(mat / DAYS_YR), kind = spec.kind || (fix ? 'NOTE' : 'TL');
  const nm = spec.name || `${spec.priv ? 'Private Credit ' : ''}${{ TL: q.rank < 30 ? 'Term Loan B' : q.rank < 40 ? 'Second Lien Term Loan' : 'Unsecured Term Loan', NOTE: q.rank < 30 ? 'Senior Secured Notes' : q.rank < 40 ? 'Second Lien Notes' : q.rank < 50 ? 'Senior Notes' : 'Subordinated Notes', CONV: 'Convertible Notes', RCF: 'Revolver' }[kind]} due ${yr}`;
  const D = addDebt(S, co, { kind, name: nm, rank: q.rank, face: spec.amt, mat, fix, cpn: q.cpn, amort: kind === 'TL' ? .01 : 0, callDay: S.day + (kind === 'NOTE' ? 520 : 130), callPrem: kind === 'NOTE' ? .03 : .01, docs: genDocs(S, co, kind, spec.docs), holders: spec.holders || assignLenders(S, kind, spec.amt), silo: spec.silo || null, guar: spec.guar ?? null, claimX: spec.claimX || 1, conv: spec.conv || null, px: 1 });
  cash(S, co.id, spec.amt, 'debt'); cash(S, co.id, -spec.amt * q.fee, 'fee'); co.qx.fee += spec.amt * q.fee;
  for (const kk in D.holders) if (ent(S, kk)) cash(S, kk, -D.holders[kk], isCo(S, kk) ? 'inv' : 'trade');
  return D;
}
export function callCost(S, D) { const c = S.day < D.callDay ? D.callPrem + (D.callDay - S.day) / DAYS_YR * .03 : D.kind === 'NOTE' ? D.callPrem * clamp(1 - (S.day - D.callDay) / 520, 0, 1) : 0; return S.day > D.mat - 130 ? 0 : c; }
export const liquidity = (S, co) => co.cash + sum(debtsOf(S, co), (d) => (d.kind === 'RCF' ? Math.max(0, d.commit - d.face) : 0));
export const minCash = (co) => coRev(co) * .012 + .3;

export function fcfRun(S, co, e = trueEbitda(co)) { // annualised free cash flow at the current run rate, after interest. e: that run rate, if it is not the company itself that asks
  const cx = sum(co.segs, (s) => s.rev * IND[s.ind].cap) * co.mg.capex, it = sum(debtsOf(S, co), (d) => (d.pik ? 0 : d.face * effCpn(S, d))), da = co.ppe / depLife(co.ind);
  return e - cx - it - Math.max(0, (e - da - it) * TAX);
}
export function refreshLiquidity(S, co) { // coverage of the next year's needs by available cash
  const need = sum(debtsOf(S, co), (d) => (d.mat - S.day < DAYS_YR ? d.face : d.face * d.amort)) + Math.max(0, -fcfRun(S, co, estEbitda(co))); // creditors go by what they believe it earns, and so does the price
  let have = Math.max(0, co.cash) + sum(debtsOf(S, co), (d) => (d.kind === 'RCF' && d.mat - S.day > 130 ? Math.max(0, d.commit - d.face) : 0));
  if (need > 0 && co.h < .05) have += need * .9 * clamp(1.4 - S.mac.cr * .25, .3, 1); // decent credits are expected to roll
  co.liq = need > .01 ? clamp(have / need, 0, 5) : 5;
}

// ---------- quarterly close ----------
export function closeQuarter(S, co) {
  const A = co.ac, k = A.wk > 0 ? 13 / A.wk : 1, rev = A.rev * k, ebitda = A.ebitda * k, sup = Math.exp(co.hid);
  const est = ebitda > 0 ? ebitda / sup : ebitda / (2 - sup); // the estimate that makes the reported surprise exactly what the headline and the price say it was
  const ds = debtsOf(S, co), q0 = co.q[co.q.length - 1];
  const da = Math.min(co.ppe, sum(co.segs, (s) => s.rev * IND[s.ind].da) * .25 * .4 + co.ppe / depLife(co.ind) * .25 * .6) + co.intang * .004;
  // interest, for the days each tranche has been outstanding since it was last paid
  let int = 0, pik = 0; const due = [], stub = owedBy(co);
  for (const D of ds) { const c = D.face * effCpn(S, D) * Math.max(0, S.day - paidTo(S, D, DAYS_QTR)) / DAYS_YR + (D.kind === 'RCF' ? Math.max(0, D.commit - D.face) * .00125 : 0); int += c; if (D.pik) pik += c; due.push([D, c]); }
  const intInc = A.ci ?? Math.max(0, co.cash) * cashYield(S) * A.wk / 52;
  const st = co.status === 'ch11';
  if (st) { int = 0; pik = 0; for (const x of due) { if (x[0].rank < 10) int += x[1]; else x[1] = 0; } } // automatic stay: only the DIP is current
  int += stub; // interest on paper redeemed or exchanged during the quarter
  // tax: 80% NOL limit, 163(j)-style cap on interest at 30% of EBITDA, dividends-received deduction
  const dedInt = Math.min(int, Math.max(0, ebitda) * .30 + intInc + co.qx.int), ebt = ebitda - da - int + intInc + co.qx.int + co.qx.div + co.qx.inv + co.qx.one - co.qx.fee;
  const base = ebt + (int - dedInt) - co.qx.div * .5; let taxable = base;
  if (base < 0) co.nol += -base; else { const u = Math.min(co.nol, base * .8); co.nol -= u; taxable = base - u; }
  const tax = Math.max(0, taxable) * TAX, ni = ebt - tax;
  // cash
  const nwT = sum(co.segs, (s) => s.rev * IND[s.ind].nwc), dn = (nwT - co.nwc) * .5; co.nwc += dn;
  const capex = (A.cx != null ? A.cx * k : sum(co.segs, (s) => s.rev * IND[s.ind].cap) * .25 * co.mg.capex) * (co.liq < .8 ? .6 : 1);
  cash(S, co.id, ebitda - dn + intInc, 'ops'); cash(S, co.id, -tax, 'tax'); cash(S, co.id, -capex, 'capex');
  if (co.taxDue) { co.otherL -= Math.min(co.taxDue, co.otherL); co.taxDue = 0; } // the tax on divisions sold since the last close, which the line above has just paid
  co.ppe += capex - Math.min(co.ppe, da - co.intang * .004); co.intang *= .996;
  let missed = 0;
  if (stub > 0) { if (co.cash < stub) for (const R of ds) if (R.kind === 'RCF' && !st && co.cash < stub + minCash(co)) drawDebt(S, R, stub + minCash(co) - co.cash); const f = clamp(co.cash / stub, 0, 1); missed += stub * (1 - f); payOwed(S, co, f); }
  for (const [D, c] of due) {
    D.ad = S.day; if (c <= 0) continue; // missed interest is an arrear from here on, tracked in co.dis.arr
    if (D.pik) { const f = 1 + c / Math.max(D.face, 1e-9); for (const h in D.holders) { D.holders[h] *= f; const p = ent(S, h)?.port.debt[D.id]; if (p) { p.q = D.holders[h]; } } D.face *= f; continue; }
    if (co.cash < c) for (const R of ds) if (R.kind === 'RCF' && co.cash < c + minCash(co)) drawDebt(S, R, c + minCash(co) - co.cash);
    if (co.cash < c - 1e-6) { missed += c; continue; }
    cash(S, co.id, -c, 'int'); payHolders(S, D, c);
  }
  const lastEps = q0?.eps;
  const rec = { d: S.day, rev, ebitda, est, da, int, inc: intInc + co.qx.int + co.qx.div, gain: co.qx.inv, one: co.qx.one - co.qx.fee, ebt, tax, ni, sh: co.shares, eps: ni / co.shares, capex, dnwc: dn, segs: co.segs.map((s) => ({ n: s.name, i: s.ind, rev: sig(s.rev / 4, 4), e: sig(s.rev * s.mgn / 4, 4) })) };
  // surprise: what the market believed versus what happened. The reveal *is* the price reaction.
  const surp = co.hid; co.hid = co.pv && !informed(S, co) ? co.hid * .8 - .004 + rndn(S) * .03 : rndn(S) * .012; // a private company reports to nobody, so nobody finds out; the book goes on flattering it by about two per cent
  const qx0 = { ...co.qx }; // whatever financing() now spends on fees belongs to the next quarter's income statement, and its tax
  if (co.status !== 'ch11') { if (!co.mg.manual) financing(S, co, missed); else if (missed) distress(S, co, 'missed', missed); }
  if (co.cash < 0 && co.status !== 'ch11' && co.status !== 'dead') for (const R of debtsOf(S, co)) if (R.kind === 'RCF' && co.cash < 0) drawDebt(S, R, minCash(co) - co.cash);
  // book it
  const f = co.cf; Object.assign(rec, { cfo: (f.ops || 0) + (f.tax || 0) + (f.int || 0) + (f.fee || 0), cfx: f.capex || 0, acq: f.ma || 0, inv: f.inv || 0, div: f.div || 0, bb: f.bb || 0, eqi: f.eqiss || 0, dbt: f.debt || 0, oth: f.other || 0 });
  const D1 = totalDebt(S, co), iv = portMV(S, co), next = { int: 0, div: 0, inv: 0, one: 0, fee: 0 }; for (const kk in co.qx) next[kk] = co.qx[kk] - (qx0[kk] || 0);
  const pre = next.fee - next.one; // paid at the close, expensed next quarter: a prepayment until then
  Object.assign(rec, { cash: co.cash, nwc: co.nwc + pre, ppe: co.ppe, intang: co.intang, invst: iv, debt: D1, otherL: co.otherL, eq: co.cash + co.nwc + pre + co.ppe + co.intang + iv - D1 - co.otherL, px: co.px, rat: co.rat });
  for (const kk in rec) if (typeof rec[kk] === 'number' && kk !== 'd' && kk !== 'rat') rec[kk] = sig(rec[kk], 6);
  co.q.push(rec); if (co.q.length > 44) co.q.shift();
  co.cf = {}; co.qx = next; co.ac = { rev: 0, ebitda: 0, cx: 0, wk: 0, ci: 0 };
  // ratings move a notch at a time
  if (co.status !== 'ch11') {
    const t = shadowNotch(S, co), was = co.rat, mv = Math.abs(t - was) > 1 || chance(S, .35) ? Math.sign(t - was) * (Math.abs(t - was) > 5 ? 2 : 1) : 0;
    if (mv) { co.rat = clamp(was + mv, 0, 19); const tk = { co: co.name, t: co.id, val: RATINGS[co.rat] }; if (isIG(was) && !isIG(co.rat)) news(S, 'fallen_angel', tk, { cos: [co.id], imp: 2 }); else if (co.px * co.shares > 4000 || totalDebt(S, co) > 1500) news(S, mv > 0 ? 'downgrade' : 'upgrade', tk, { cos: [co.id], imp: 1 }); }
  }
  // the wire
  if (co.status === 'public') {
    const tk = { co: co.name, t: co.id, pct: pct(Math.abs(Math.exp(surp) - 1), 0), val: fpx(rec.eps), ceo: co.ceo.name }, big = co.px * co.shares > 15000 ? 2 : 1;
    if (surp > .05) news(S, 'earnings_beat', tk, { cos: [co.id], imp: big }); else if (surp < -.05) news(S, 'earnings_miss', tk, { cos: [co.id], imp: big }); else if (big > 1 && chance(S, .4)) news(S, 'earnings_inline', tk, { cos: [co.id], imp: 0 });
    co.sent += clamp(surp * .25, -.05, .05); // drift: guidance tends to follow the print
  }
  H.onReport?.(S, co, rec, surp);
  return rec;
}

// ---------- routine management ----------
export function distress(S, co, why, unpaid = 0) { // idempotent: starts (or continues) a grace period
  if (co.status === 'ch11' || co.status === 'dead') return;
  if (co.dis && unpaid > 0) co.dis.arr = (co.dis.arr || 0) + unpaid;
  if (!co.dis) { co.dis = { d: S.day, why, ...(unpaid > 0 ? { arr: unpaid } : {}) }; if (why === 'missed') news(S, 'missed_coupon', { co: co.name, amt: money(totalDebt(S, co)) }, { cos: [co.id], imp: 2, facts: { able: unpaid > 0 && co.cash >= unpaid } }); }
  if (H.onDistress) H.onDistress(S, co, why); else fallbackRestructure(S, co);
}
export const balloting = (co) => !!co.sol && co.sol.res?.ok !== false; // votes on a prepackaged plan are out, or in and carried: the plan is paid from what is in the bank, so nothing falling due meanwhile is paid or refinanced
export function financing(S, co, missed = 0) {
  const pc = root(S, co.id) === 'P', ds = debtsOf(S, co), rcf = ds.find((d) => d.kind === 'RCF'), mc = minCash(co), run = fcfRun(S, co);
  const ig = co.h < .015, reserve = mc * 2 + (co.tag === 'cash' ? trueEbitda(co) * 1.5 : 0) + Math.max(0, -run) * .5;
  // 1. cover shortfalls: revolver, then term debt, then equity
  if (co.cash < mc) {
    let need = mc * 2 - co.cash; if (rcf) need -= drawDebt(S, rcf, need);
    if (co.cash < mc) raiseEmergency(S, co, mc * 3 - co.cash);
  }
  if (missed > 0 || co.cash < 0) return distress(S, co, 'missed', missed);
  if (co.dis && !(co.dis.arr > 1e-6) && co.cash > mc && !ds.some((d) => d.mat - S.day < 65)) co.dis = null;
  // 2. mandatory amortisation
  for (const D of ds) if (D.amort && D.face > 0 && co.cash > D.face * D.amort / 4 + mc) reduceDebt(S, D, D.face * D.amort / 4, 1);
  // 3. maturities: refinance early if possible, late if necessary
  for (const D of balloting(co) ? [] : debtsOf(S, co)) {
    const left = D.mat - S.day; if (left > 400 || co.debt.indexOf(D.id) < 0) continue;
    if (D.kind === 'RCF') { if (co.h < .10 || left < 80) { const ok = co.h < .22 && S.mac.cr < 4; if (ok) { D.mat = S.day + 1170; D.name = `Revolver due ${+S.start.slice(0, 4) + Math.floor(D.mat / DAYS_YR)}`; D.docs = { ...genDocs(S, co, 'RCF'), cov: D.docs.cov }; D.commit = Math.max(D.face, Math.min(D.commit * 1.4, Math.max(trueEbitda(co) * .7, D.commit * .8))); cash(S, co.id, -D.commit * .004, 'fee'); co.qx.fee += D.commit * .004; } else if (left < 66) { if (co.cash - D.face > mc) { if (D.face > 0) reduceDebt(S, D, D.face, 1); removeDebt(S, D); } else return distress(S, co, 'maturity'); } } continue; }
    if (co.cash > D.face * 1.02 + reserve) { reduceDebt(S, D, D.face, 1); continue; }
    if (left > 300 && !ig && chance(S, .4)) continue;
    const pay = Math.max(0, Math.min(co.cash - reserve, D.face * .3)), amt = D.face - pay, T = clamp(rrange(S, 5, 8), 3, 10);
    let sp = { kind: D.kind === 'CONV' ? 'NOTE' : D.kind, rank: D.rank, amt, T, fix: D.fix, replaces: [D.id], use: 'out' }, q = quoteDebt(S, co, sp);
    if (!q.ok) { sp = { ...sp, kind: 'TL', fix: false, priv: true, T: 5, rank: Math.min(D.rank, RANK.L2) }; q = quoteDebt(S, co, sp); }
    if (q.ok) { const N = issueDebt(S, co, sp, q); reduceDebt(S, D, D.face, 1); if (amt > 400) news(S, 'refi', { co: co.name, amt: money(amt), val: pct(q.all) }, { cos: [co.id], imp: 1 }); }
    else if (left < 135) return distress(S, co, 'maturity');
  }
  // 4. sweep the revolver. Not in default or with ballots out on a plan: what is in the bank then is what the cure, or the plan, is paid from
  const held = co.dis || co.sol; if (!held && rcf && S.debts[rcf.id] && rcf.face > 0 && co.cash > reserve) reduceDebt(S, rcf, Math.min(rcf.face, co.cash - reserve), 1);
  // 5. dividends: smoothed toward a payout target, protected until they cannot be
  const last = co.q.slice(-3), niA = (sum(last, (x) => x.ni)) * (4 / Math.max(1, last.length)), tgt = Math.max(0, niA) * co.mg.pay / co.shares;
  if (co.div > 0 && (run < co.div * co.shares * .55 && co.cash < reserve * 1.6 || co.h > .12 || held)) { const cut = co.h > .12 || run < 0 || held ? co.div : co.div * .5; declare(S, co, sig(co.div - cut, 3), { x: HEARD.cut }); if (co.px * co.shares > 800) news(S, 'div_cut', { co: co.name, pct: pct(cut / (co.div + cut), 0), val: fpx(co.div) }, { cos: [co.id], imp: 1 }); }
  else if (!held && last.length >= 3 && S.day % 260 < 65 && tgt > co.div * 1.04 && run > tgt * co.shares && co.h < .06) { const nd = sig(co.div + (tgt - co.div) * .5, 3), was = co.div; declare(S, co, nd, { quiet: true }); if (co.px * co.shares > 1500) news(S, was > 0 ? 'div_raise' : 'div_init', { co: co.name, pct: pct(nd / Math.max(was, 1e-6) - 1, 0), val: fpx(nd) }, { cos: [co.id], imp: 0, facts: { first: !hasPaid(co) } }); }
  if (held || co.pv && co.deal) return; if (co.div > 0) payDividend(S, co, co.div / 4); // a private company that has been sold is handed over as it was signed for: it pays nothing out and borrows nothing before the closing
  // 6. surplus: paydown when over target, buybacks when under. Healthy, under-levered companies re-lever.
  // Loans inside their call protection are left alone, and a stressed company keeps cash against what falls due within
  // two years: a rescue loan that repaid itself at par the next quarter was never a rescue.
  const due = co.h > .03 ? sum(debtsOf(S, co), (d) => (d.mat - S.day < DAYS_YR * 2 ? d.face : 0)) : 0;
  const e = Math.max(estEbitda(co), .01), lev = totalDebt(S, co) / e, spare = co.cash - reserve * 1.3 - due;
  if (spare > coRev(co) * .01) {
    if (lev > co.mg.lev * 1.1 || co.h > .03) { let x = spare * .7; for (const D of debtsOf(S, co).filter((d) => d.kind === 'TL' && S.day >= d.callDay).sort((a, b) => effCpn(S, b) - effCpn(S, a))) { if (x <= 0) break; const p = 1 + callCost(S, D); x -= reduceDebt(S, D, x / p, p) * p; } }
    else if (co.mg.bb > .05 && co.status === 'public' && !co.deal) { const amt = Math.min(spare * co.mg.bb, co.px * publicFloat(co) * .025); buyback(S, co, amt, true); }
  }
  const lbo = co.tag === 'lbo';
  if (lev < co.mg.lev * (lbo ? .9 : .78) && co.h < (lbo ? .06 : .025) && S.mac.cr < 1.5 && e > 5 && !co.deal && chance(S, (lbo ? .3 : .2) * clamp(1.6 - S.mac.cr * .6, .2, 1.2))) { // recapitalise back up to target: this is where future distress comes from
    const amt = Math.min((co.mg.lev * 1.05 - lev) * e, co.px * co.shares * (lbo ? .4 : .2)); const sp = { kind: ig || co.small ? 'NOTE' : 'TL', fix: ig || co.small, rank: ig ? RANK.UN : RANK.L1, amt, T: rrange(S, 6, 10) };
    if (co.small && amt < 60) { sp.kind = 'TL'; sp.fix = false; } const q = quoteDebt(S, co, sp);
    const lie = co.ctrl === 'P' && S.flags.evt?.rot?.[co.id]?.told; // its accounts are false and he knows: no new money (inside.js unsigned). What falls due is still rolled over
    if (amt > 3 && q.ok && !lie && q.all < (lbo ? .12 : .095)) { issueDebt(S, co, sp, q); if (amt > 700) news(S, 'debt_issue', { co: co.name, amt: money(amt), val: pct(q.all) }, { cos: [co.id], imp: 1, facts: { notes: sp.kind === 'NOTE' } }); if (lbo && chance(S, .6)) payDividend(S, co, amt * .85 / co.shares); else if (co.status === 'public') buyback(S, co, Math.min(amt * .7, co.px * publicFloat(co) * .08), true); }
  }
}
// ---------- the regular dividend ----------
// Shareholders judge a change against the dividend they were last told of, and not against the last position of somebody's dial. One announcement a quarter counts: what is said later in the same
// quarter replaces it, so a cut taken back is no cut, and a cut made in steps too small to notice is noticed when they add up.
//   co.did.div = { at: day of the announcement that counts, or of the first small change towards one, ref: the dividend before it, pay: the payout ratio before it, told: the dividend they expect now, x (see sway.js) }
export const HEARD = { cut: -.02, rise: .005, part: .05, cents: .005 };
export function heard(S, co, div) { // {ref, x (what it is to the value of the business, in all), told, fresh (an earlier announcement of this quarter is being replaced)}. Pure
  const r = co.did?.div, fresh = !!r && S.day - r.at < DAYS_QTR, ref = r ? (fresh ? r.ref : r.told) : co.div, x = co.status !== 'public' || Math.abs(div - ref) <= ref * HEARD.part + HEARD.cents ? 0 : div < ref ? HEARD.cut : HEARD.rise; return { ref, x, told: x ? div : ref, fresh };
}
// Sets it. pay: the payout ratio in force before. quiet: a rise nobody was surprised by. x: what the market makes of it, when management says more than the figure does. Returns how far it moved the business
export function declare(S, co, div, { pay = co.mg.pay, quiet = false, x = null } = {}) {
  const h = heard(S, co, div), r = co.did?.div, y = x ?? (quiet ? Math.min(0, h.fresh ? h.x : 0) : h.x), said = quiet || x != null; if (r && !h.fresh) co.did = { ...co.did, div: { ...r, x: 0 } }; const x0 = done(S, co, 'div').x; co.div = div;
  if (y || said || h.fresh || !r) sway(S, co, 'div', y, { at: h.fresh && !(y && !r.x) ? r.at : said && !y ? -DAYS_YR : S.day, ref: h.ref, pay: h.fresh ? r.pay : pay, told: said ? div : h.told }); return y - x0;
}
// routine: what management does with the surplus every quarter. It is worked through the quarter and expected, so it does not push the
// shares on the day the books close: a price that rose whenever a company reported would only pay whoever knew the date.
export function buyback(S, co, amt, routine = false) {
  if (S.day - (co.did?.auction?.d ?? -999) < BACK.rest) return 0; const p = unknocked(S, co) * 1.006, fl = publicFloat(co), n0 = co.shares, q = Math.min(amt / p, fl * (routine ? BACK.most : onOffer(S, co))); if (q <= 0) return 0;
  retireShares(S, co, q, p); if (!routine) { dealt(S, co, Math.log(co.shares / n0)); takeBack(S, co, q / fl); } if (amt > 1500 || amt > co.px * co.shares * .04) news(S, 'buyback', { co: co.name, amt: money(amt) }, { cos: [co.id], imp: 1 }); return q;
}
export const onOffer = (S, co) => Math.max(0, 1 - (1 - BACK.most) / (1 - soldBack(S, co))); // the part of the float the open market will still supply. Holders who have sold to the company lately have sold
export const hasPaid = (co) => !!co.paid || co.q.some((q) => q.div < 0); // has it ever paid a dividend? The quarters reach back eleven years, co.paid further
export function payDividend(S, co, dps) {
  const tot = dps * co.shares; if (tot <= 0) return 0; co.paid = true;
  cash(S, co.id, -tot, 'div');
  for (const k in co.holders) income(S, k, co.holders[k] * dps, 'div');
  for (const k in S.ents) { const p = S.ents[k].port.eq[co.id]; if (p && p.q < 0) cash(S, k, p.q * dps, 'fee'); }
  co.px = Math.max(.01, co.px - dps); return tot;
}
export function raiseEmergency(S, co, need) {
  if (need <= 0) return true;
  for (const sp of [{ kind: 'TL', fix: false, rank: RANK.L1, amt: need * 1.3, T: 5 }, { kind: 'TL', fix: false, rank: RANK.L1, amt: need * 1.3, T: 4, priv: true }]) { const q = quoteDebt(S, co, sp); if (q.ok) { issueDebt(S, co, sp, q); return true; } }
  const mc = co.px * co.shares;
  if (co.status === 'public' && need < mc * .35 && co.px > .4 && !co.deal) { if (root(S, co.id) === 'P') { askOwner(S, co, need); return false; } seo(S, co, need * 1.2); return true; }
  return false;
}
// New shares can cost a controller control, so where there is one who reads letters, the bank asks. Until it is answered the company is short.
function askOwner(S, co, need) {
  if (S.inbox.some((m) => m.tag === 'shares' && m.co === co.id && S.day - m.d < 30)) return;
  const amt = sig(need * 1.2, 3), { p, q } = placing(S, co, amt), g = groupStake(S, 'P', co), after = g * co.shares / (co.shares + q);
  inbox(S, { from: `The treasurer of ${co.name}`, subj: `${co.name} needs ${money(need)}`, kind: 'event', tag: 'shares', co: co.id, cos: [co.id], exp: S.day + 20,
    body: `${co.name} is ${money(need)} short and no lender will quote. A bank would place ${money(amt)} of new shares at about ${fpx(p)}, against ${fpx(co.px)} on the screen. Your group owns ${pct(g)} and would own ${pct(after)} afterwards${g > .5 && after <= .5 ? ', which is no longer control' : ''}.\n\nNothing is sold unless you say so. If the money does not come from there it has to come from somewhere else, or the bill goes unpaid.`,
    acts: [{ label: `Sell ${money(amt)} of new shares`, act: { type: 'mg.issue', co: co.id, how: 'seo', amt } }, { label: 'See what else can be done', act: { type: 'ui.go', to: ['empire', co.id] } }] });
}
export function seo(S, co, amt, disc = null) { // follow-on offering to the public
  const { d, p, q, dn } = placing(S, co, amt, disc), who = root(S, co.id); // who ordered it, since it may cost him control
  issueShares(S, co, q, p, 'PUB', .045); dealt(S, co, dn, who); co.px = p; news(S, 'offering', { co: co.name, amt: money(amt), px: fpx(p), pct: pct(d, 0) }, { cos: [co.id], imp: amt > 150 ? 2 : 1, facts: { how: 'placing' } }); return { q, p };
}
// Last resort if no restructuring module is loaded: lenders swap into equity.
export function fallbackRestructure(S, co) {
  const e = Math.max(trueEbitda(co), 0), keep = e * 2; for (const D of debtsOf(S, co)) removeDebt(S, D);
  for (const k of Object.keys(co.holders)) moveShares(S, k, co, -co.holders[k], 0); for (const k in S.ents) { const p = S.ents[k].port.eq[co.id]; if (p) moveShares(S, k, co, -p.q, 0); }
  co.shares = sig(co.shares, 4); co.dis = null; co.cash = Math.max(co.cash, minCash(co) * 2); addDebt(S, co, { kind: 'TL', name: 'Exit Term Loan', rank: 20, face: Math.max(1, keep), mat: S.day + 1300, fix: false, cpn: .06, docs: genDocs(S, co, 'TL'), holders: assignLenders(S, 'TL', Math.max(1, keep)) }); co.ctrl = null; S.flags.fallbacks = (S.flags.fallbacks || 0) + 1;
}
