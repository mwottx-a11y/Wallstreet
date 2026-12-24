// Bankruptcy court. Owns H.onDistress and everything between the petition and the effective date.
//
//   distress -> grace period -> petition -> DIP -> committee -> challenge -> valuation -> { plan | 363 sale | chapter 7 }
//
// Three functions carry the law. dist() asks the core waterfall() what each class is entitled to at a
// given value; evalPlan() asks what a plan actually gives it; planTests() compares the two under section
// 1129. Everything else is calendar, votes and invoices. See docs/CH11_MODEL.md for the simplifications.
import { IND } from '../data/industries.js';
import { FIRMS } from '../data/people.js';
import { rnd, rndn, rrange, rint, chance, pick, clamp, lerp, sig, sum, money, pct, px as fpx, cents, mult, ncdf, hash, fmtDate } from './util.js';
import { H } from './hooks.js';
import { news, inbox } from './news.js';
import { ent as entity, isCo, nameOf, cash, income, uid, root, debtsOf, totalDebt, addDebt, moveDebt, reduceDebt, drawDebt, removeDebt, payHolders, moveShares, wipeEquity, cashOutEquity, refreshControl, publicFloat, groupStake, pos } from './ledger.js';
import { waterfall, marketEV, estEbitda, trueEbitda, coRev, capital, equityValue, bsCall0, rankName, segEV, fundEV, portMV } from './valuation.js';
import { genDocs, assignLenders, newCeo } from './state.js';
import { minCash, effCpn, quoteDebt, issueDebt } from './company.js';
import { account, priceCompany, tradeEq, tradeDebt, tradeGov } from './market.js';
import { absorb, killCompany, settleNew, segBook, goPublic } from './corp.js';
import * as lmt from './lmt.js';
import * as deals from './deals.js';
import * as legal from './legal.js';

const COUNSEL = 'Octavia Brandreth, restructuring counsel';
const GRACE = 22;          // trading days in a thirty-day grace period
const RIDE = .25;          // share of trade and other liabilities assumed and paid in the ordinary course (critical vendors, cures)
const TILL = .04;          // lowest spread at which a court will say replacement paper is worth its face
const EVOL = .5;           // equity volatility used to value plan warrants
const ok = (msg, x = {}) => ({ ok: true, msg, ...x }), no = (msg, x = {}) => ({ ok: false, msg, ...x });
const fin = (x) => typeof x === 'number' && isFinite(x);
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------- the bench ----------
// val: weight given to the junior creditors' valuation; chal: sympathy for committee challenges;
// roll: most roll-up tolerated per dollar of new money; pace: multiplier on the calendar; excl: readiness to end exclusivity.
export const JUDGES = [
  { name: 'Hon. Perpetua Lindqvist-Oyelaran', city: 'Wilmington', lean: 'debtor', val: .28, chal: -.05, roll: 1.5, pace: .95, excl: .22, blurb: 'Believes in reorganisation the way others believe in the sea. Has never denied a first-day motion and has read all of them.' },
  { name: 'Hon. Barnaby Achterstraat', city: 'Wilmington', lean: 'text', val: .38, chal: .04, roll: 1, pace: 1.1, excl: .32, blurb: 'Reads the statute aloud. Where the statute is silent, so is he, for some time.' },
  { name: 'Hon. Marguerite Desrochers-Quaye', city: 'Houston', lean: 'speed', val: .30, chal: -.08, roll: 2, pace: .78, excl: .25, blurb: 'Confirmed a plan in nineteen hours once and regards the other eighteen as avoidable.' },
  { name: 'Hon. Thaddeus Wrenfield', city: 'Houston', lean: 'lender', val: .20, chal: -.10, roll: 2, pace: .9, excl: .18, blurb: 'Thinks a lien is a promise and a committee is a cost. Both opinions are published.' },
  { name: 'Hon. Ingeborg Castellanos', city: 'New York', lean: 'creditor', val: .46, chal: .10, roll: .75, pace: 1.12, excl: .40, blurb: 'Asks the committee to speak first and the debtor to explain. Keeps a fee examiner and lets him off the lead.' },
  { name: 'Hon. Desmond Pellegrew', city: 'New York', lean: 'valuation', val: .50, chal: .03, roll: 1, pace: 1.2, excl: .33, blurb: 'Once wrote 141 pages on a terminal multiple. Experts lower their voices in his corridor.' },
  { name: 'Hon. Oluwaseun Tarrant', city: 'Newark', lean: 'creditor', val: .42, chal: .08, roll: 1, pace: 1, excl: .36, blurb: 'Counts heads before dollars. Trade creditors from three states have asked to be transferred to her.' },
  { name: 'Hon. Lionel Vanterpool', city: 'Richmond', lean: 'speed', val: .32, chal: -.02, roll: 1.5, pace: .82, excl: .24, blurb: 'Starts at eight, ends at four, and has never seen the need for a second auction.' },
  { name: 'Hon. Cressida Montague-Bello', city: 'Dallas', lean: 'equity', val: .56, chal: .02, roll: 1, pace: 1.05, excl: .38, blurb: 'Has a weakness for owners who turn up in person. Lenders describe the weakness as expensive.' },
  { name: 'Hon. Rufus Applethwaite', city: 'Chicago', lean: 'debtor', val: .34, chal: 0, roll: 1.25, pace: 1.05, excl: .28, blurb: 'Encourages the parties to settle, then encourages them again, then sets the trial for a Friday.' },
];
export const STAGES = { first: 'First days', case: 'Administration', plan: 'Plan on file', vote: 'Solicitation', confirm: 'Confirmed, awaiting effective date', sale: 'Sale process', closed: 'Closed' };
const VENDORS = ['Ormolu Fastener Company', 'Thrupp & Daughter Freight', 'Quayside Pallet and Crate', 'Pemberwick Retail Properties', 'Hexham Industrial Gases', 'Allied Uniform and Linen', 'Marchbanks Print Works', 'Saltmarsh Staffing', 'The Pension Guaranty Trust', 'Copperfield Logistics', 'Greyfriars Utilities', 'Dovecote Packaging'];
const SPONSORS = ['Harbinger Lane Partners', 'Ninth Meridian Equity', 'Foxglove Capital Partners', 'Bright Anchor Equity', 'Stonecrop Buyout Partners', 'Larch & Lintel'];

// ---------- lookups ----------
export const caseOf = (S, coId) => S.cases.find((c) => c.co === coId && !c.outcome) || null;
export const caseById = (S, id) => S.cases.find((c) => c.id === id) || null;
const live = (S, id) => { const c = caseById(S, id); return c && !c.outcome && S.cos[c.co]?.status === 'ch11' ? c : null; };
const mine = (S, k) => root(S, k) === 'P';                                  // the player or anything the player controls
const heldBy = (S, D, r) => { let s = 0; for (const k in D.holders) if (root(S, k) === r) s += D.holders[k]; return s; };
const avail = (S, eid) => (isCo(S, eid) ? Math.max(0, S.cos[eid].cash - (H.derivMargin?.(S, S.cos[eid]) || 0)) : S.ents[eid]?.kind === 'credit' ? 1e9 : Math.max(0, account(S, eid).excess)); // nothing bought in court is marginable
const catFor = (S, k) => (isCo(S, k) ? 'inv' : 'trade');
const impOf = (c) => (c.D0 > 5000 ? 3 : c.D0 > 700 ? 2 : 1);
const log = (S, c, t) => { c.log.push({ d: S.day, t }); if (c.log.length > 60) c.log.shift(); };
function wire(S, c, key, tok = {}, o = {}) { return news(S, key, { co: c.name, city: c.court.city, ...tok }, { cos: [c.co], imp: impOf(c), ...o }); }
function at(S, c, days, ev, label, arg = null) { // the docket: every pending event is a deadline the player can see
  c.deadlines = c.deadlines.filter((x) => x.ev !== ev || ev === 'lit' || ev === 'setl');
  c.deadlines.push({ day: S.day + Math.max(1, Math.round(days)), label, ev, arg }); c.deadlines.sort((a, b) => a.day - b.day); c.next = c.deadlines[0].day;
}
const strike = (c, ...evs) => { c.deadlines = c.deadlines.filter((x) => !evs.includes(x.ev)); };
const pending = (c, ev) => c.deadlines.find((x) => x.ev === ev);

// ---------- the estate ----------
const feeRun = (c, ev) => Math.min(.5 * Math.pow(c.D0 / 100, .75), .0045 * ev);        // professional fees per month, all sides, paid by the estate
const succFee = (c) => .2 + .006 * c.D0;                                               // success and exit fees, paid on the effective date
const rideOf = (c, co) => (c.noRide ? 0 : RIDE * (co.otherL || 0));                    // a trustee assumes nothing
const NAMES = { R10: 'Super-priority first-out claims', R12: 'Super-priority second-out claims', R14: 'Super-priority third-out claims', R20: 'First lien claims', R30: 'Second lien claims', R40: 'Senior notes claims', R50: 'Subordinated claims' };
// Classes follow the capital structure: one per lien rank, with structurally senior silo lenders and
// double-dip claims classified apart because their legal rights differ. Trade sits beside the notes at
// the same priority, which is where unfair discrimination arguments come from.
const keyOf = (D) => (D.kind === 'DIP' || D.rank < 10 ? 'DIP' : D.tc ? 'GUC' : `R${D.rank}${D.silo ? '@' + D.silo : ''}${D.claimX > 1 ? 'x' + D.claimX : ''}`); // tc: an assigned trade claim
export function classesOf(S, c) {
  const co = S.cos[c.co], m = {};
  for (const D of debtsOf(S, co)) {
    if (D.face <= 1e-9) continue;
    const key = keyOf(D), dip = key === 'DIP';
    const k = m[key] ||= {
      key, rank: dip ? 0 : D.rank, silo: D.silo || null,
      name: dip ? 'DIP and administrative claims' : D.silo ? `${co.silos?.[D.silo]?.name || 'Unrestricted subsidiary'} lender claims` : (NAMES['R' + D.rank] || rankName(D.rank) + ' claims') + (D.claimX > 1 ? ' (double-dip)' : ''), debts: [], claim: 0,
      other: 0
    };
    k.debts.push(D.id); k.claim += D.face;
  }
  const g = Math.max(0, (co.otherL || 0) - rideOf(c, co));
  if (g > 1e-6 || m.GUC) { const k = m.GUC ||= { key: 'GUC', rank: 40, silo: null, debts: [], claim: 0, other: 0 }; k.name = 'General unsecured claims'; k.other = g; k.claim += g; }
  const out = Object.values(m).sort((a, b) => a.rank - b.rank || (a.key === 'GUC') - (b.key === 'GUC') || b.claim - a.claim);
  out.push({ key: 'EQ', rank: 99, silo: null, name: 'Existing equity interests', debts: [], claim: 0, other: 0 });
  let n = 0; for (const k of out) k.n = k.key === 'DIP' ? 0 : ++n;
  return out;
}
const unsecured = (k) => k.rank >= 40 && k.rank < 50;
function give(cs, out, amt) { // pro rata by claim, capped at par, surplus recycled; returns what is left
  for (let i = 0; i < 8 && amt > 1e-9; i++) {
    const open = cs.filter((k) => k.claim - out[k.key] > 1e-9), W = sum(open, (k) => k.claim); if (!W) break; let used = 0;
    for (const k of open) { const x = Math.min(k.claim - out[k.key], amt * k.claim / W); out[k.key] += x; used += x; }
    amt -= used; if (used < 1e-9) break;
  }
  return amt;
}
// Entitlements in dollars by class at enterprise value V, from the core waterfall. Two court-made
// adjustments sit on top: c.pot, a carve-out the secured lenders agreed to give unsecured creditors in a
// settlement, and c.av, avoidance recoveries, which are not anybody's collateral.
export function dist(S, c, V, o = {}) {
  const co = S.cos[c.co], cs = o.cs || classesOf(S, c), av = o.av ?? Math.min(c.av || 0, Math.max(0, co.cash)), ride = rideOf(c, co), g = Math.max(0, (co.otherL || 0) - ride);
  const pool = Math.max(0, co.cash) - av + Math.max(0, portMV(S, co));
  const wf = waterfall(S, co, { ev: Math.max(0, V), cash: pool, admin: (o.admin ?? succFee(c) + ride) + Math.max(0, -co.cash), other: o.other ?? g, unenc: o.unenc ?? null, debts: o.debts || null });
  const got = {}; for (const r of wf.rows) got[r.id] = r.got;
  const out = {}; for (const k of cs) out[k.key] = sum(k.debts, (i) => got[i] || 0) + (k.key === 'GUC' ? (wf.guc || 0) * k.other : 0);
  out.EQ = wf.eq;
  // A junior DIP loan is behind the first lien on collateral, but its superpriority claim (364(c)(1)) is ahead of everyone unsecured.
  const dip = cs.find((k) => k.key === 'DIP'); let owed = dip ? dip.claim - out.DIP : 0;
  for (const tier of [cs.filter((k) => k.key === 'EQ'), cs.filter((k) => k.rank >= 50 && k.rank < 99), cs.filter(unsecured)]) { const have = sum(tier, (k) => out[k.key]), take = Math.min(Math.max(0, owed), have); if (take <= 1e-9) continue; for (const k of tier) out[k.key] *= 1 - take / have; out.DIP += take; owed -= take; }
  const pot = o.pot ?? c.pot ?? 0, uns = cs.filter(unsecured);
  if (pot > 0) { const sec = cs.filter((k) => k.rank >= 10 && k.rank < 40), have = sum(sec, (k) => out[k.key]), take = Math.min(pot, have * .5); if (take > 0) { const back = give(uns, out, take), f = (take - back) / have; for (const k of sec) out[k.key] *= 1 - f; } }
  if (av > 0) out.EQ += give(cs.filter((k) => k.rank >= 50 && k.rank < 99), out, give(uns, out, av));
  out.admin = wf.admin; return out;
}
export const recovery = (S, c, debtId, V = base(S, c)) => { const cs = classesOf(S, c), k = cs.find((x) => x.debts.includes(debtId)); return k ? dist(S, c, V, { cs })[k.key] / k.claim : 0; }; // fraction of face, for one tranche
const recs = (cs, d) => { const r = {}; for (const k of cs) r[k.key] = k.claim > 0 ? d[k.key] / k.claim : 0; return r; };

// ---------- valuation ----------
const base = (S, c) => marketEV(S, S.cos[c.co]);
const courtK = (c) => { const v = c.valuation, w = clamp(c.court.judge.val + (c.tilt || 0), .05, .9); return v?.kc ?? lerp(v?.kd ?? .96, v?.ku ?? 1.22, w); };
export function viewEV(S, c, who = 'court') { // what each side's expert says the business is worth today
  const v = c.valuation, b = base(S, c);
  return b * (who === 'court' ? courtK(c) : who === 'ucc' ? v?.ku ?? 1.22 : who === 'market' ? 1 : who === 'plan' ? lerp(v?.kd ?? .96, courtK(c), .7) : v?.kd ?? .96); // 'plan': where a debtor that has talked to its creditors ends up
}
// Chapter 7 value: hard assets and receivables at auction-room prices plus a little for the brand.
export function liquidation(S, co) {
  const rows = co.segs.map((s) => { const b = segBook(co, s), ev = Math.max(0, segEV(S, s)); return { seg: s.name, ev, v: clamp(.16 * ev + .34 * b.ppe + .45 * Math.max(0, b.nwc), .10 * ev, .68 * ev) }; });
  const ev = marketEV(S, co), gross = Math.min(.7 * ev, sum(rows, (r) => r.v) * clamp(1.05 - .06 * S.mac.cr, .75, 1.02) * Math.pow(clamp(ev / Math.max(fundEV(S, co), 1e-6), .2, 1.2), .7)); // when nobody wants the business, few want its forklifts
  return { gross, trustee: gross * .06 + .1, net: gross * .94, rows };
}
export const liquidationValue = (S, co) => { co = typeof co === 'string' ? S.cos[co] : co; return co && co.status !== 'dead' ? liquidation(S, co).gross : 0; };
const dist7 = (S, c, cs) => { const co = S.cos[c.co], L = liquidation(S, co); return dist(S, c, L.gross, { cs, admin: L.trustee, pot: 0, other: co.otherL || 0 }); };
export function fulcrumOf(S, c, V = viewEV(S, c)) { // the class where value runs out
  const cs = classesOf(S, c).filter((k) => k.key !== 'DIP' && k.key !== 'EQ'), r = recs(cs, dist(S, c, V, {}));
  return (cs.find((k) => r[k.key] < .995 && r[k.key] > .02) || cs.find((k) => r[k.key] < .995) || { key: 'EQ' }).key;
}

// ---------- plans ----------
// plan = { by, as, ev, exit:{amt,cpn,T}, tb:{cpn,T}, tr:{KEY:{cash,debt,eq,war,rein}}, war:{k,T}, rights:{amt,disc,to,backstop,fee}|null, mip, nv:{by,amt,test,max}|null, trap:[keys] }
//   cash/debt in $m for the class; eq and war are fractions of the new common before dilution by the rights
//   offering, backstop fee and new value; rein leaves the class unimpaired. Coupons are spreads over the policy rate.
const T0 = () => ({ cash: 0, debt: 0, eq: 0, war: 0, rein: false });
const paperSpread = (S, D, V) => sig((TILL + .07 * Math.max(0, D / Math.max(V, 1e-6) - .3)) * (.8 + .2 * clamp(S.mac.cr, .8, 2.5)), 4);
function facts(S, c, cs) { const co = S.cos[c.co]; return { co, inv: Math.max(0, portMV(S, co)), dip: cs.find((k) => k.key === 'DIP')?.claim || 0, succ: succFee(c), ride: rideOf(c, co) }; }

export function planTemplate(S, c, by = 'debtor', o = {}) {
  if (typeof c === 'string') c = caseById(S, c);
  const cs = classesOf(S, c), F = facts(S, c, cs), co = F.co, V = o.ev ?? viewEV(S, c, by === 'ucc' ? 'ucc' : 'plan'), ent = dist(S, c, V, { cs }), e = Math.max(0, estEbitda(co));
  const cap = e > 0 ? Math.min(clamp(IND[co.ind].lev * .85, 1.2, 4.2) * e, .5 * V) : .18 * V, tr = {}, left = { ...ent };
  for (const k of cs) if (k.key !== 'DIP') tr[k.key] = T0();
  let need = F.dip + F.succ + minCash(co) * 2.5 - co.cash;
  if (tr.GUC && o.ride) { tr.GUC.rein = true; left.GUC = 0; }                             // prepackaged cases leave trade alone, because trade can stop delivering
  else if (tr.GUC && ent.GUC > 0 && ent.GUC < .04 * V) { tr.GUC.cash = ent.GUC; left.GUC = 0; need += ent.GUC; }
  let nv = null;
  if (by === 'equity' || o.nv) { nv = { by: o.nvBy || c.owner, amt: sig(o.nv || .12 * V, 4), test: !!o.test }; nv.max = sig(nv.amt * 1.25, 4); need -= nv.amt; }
  let X = Math.max(0, need), R = 0, spare = Math.max(0, -need);
  if (o.rights !== false && X > .75 * cap) { R = Math.min(X - .6 * cap, .3 * V); X -= R; }   // too much debt at exit: sell shares instead
  let room = Math.max(0, cap - X), wide = Math.max(room, .62 * V - X);
  const covered = (k) => k.claim > 0 && ent[k.key] > k.claim * .995;                       // classes owed payment in full are offered paper first; the fulcrum takes what room is left
  for (const k of [...cs].sort((a, b) => covered(b) - covered(a))) {
    if (k.key === 'DIP' || k.key === 'EQ' || !(left[k.key] > 0)) continue; const t = tr[k.key], whole = covered(k);
    const x = Math.min(spare, left[k.key]); t.cash += x; spare -= x; left[k.key] -= x;
    const lim = whole ? wide : room, mat = Math.min(...k.debts.map((i) => S.debts[i].mat)) - S.day;
    if (whole && !x && k.debts.length && !k.other && mat > 520 && k.claim <= lim && k.debts.every((i) => S.debts[i].kind !== 'RCF')) { t.rein = true; left[k.key] = 0; room -= k.claim; wide -= k.claim; continue; }
    if (k.debts.length || whole) { const d = Math.min(left[k.key], Math.max(0, lim)); t.debt = d; left[k.key] -= d; room -= d; wide -= d; }
  }
  const eqs = cs.filter((k) => k.key !== 'DIP' && left[k.key] > 1e-6), W = sum(eqs, (k) => left[k.key]);
  if (W > 1e-6) for (const k of eqs) tr[k.key].eq = left[k.key] / W;
  else { const j = ent.EQ > 0 ? 'EQ' : [...cs].reverse().find((k) => k.key !== 'EQ' && k.key !== 'DIP' && ent[k.key] > 0)?.key || 'EQ'; tr[j].eq = 1; }
  // A small tip for the first class out of the money, forfeited if it votes no. Cheaper than a valuation trial.
  const trap = [];
  if (o.tip !== false && by !== 'ucc' && W > 0) {
    const out = cs.filter((k) => k.key !== 'EQ' && k.key !== 'DIP' && !tr[k.key].rein && ent[k.key] < .02 * k.claim), rk = out[0]?.rank;
    for (const k of out) if (k.rank === rk) { trap.push(k.key); }
    const tip = trap.length ? (o.tipSize ?? .02) : 0; for (const k of eqs) tr[k.key].eq *= 1 - tip;
    const Q = sum(cs.filter((k) => trap.includes(k.key)), (k) => k.claim); for (const k of cs) if (trap.includes(k.key)) { tr[k.key].eq = tip * k.claim / Q; tr[k.key].war = .05 * k.claim / Q; }
  }
  const D = X + sum(cs, (k) => (tr[k.key]?.debt || 0) + (tr[k.key]?.rein && k.debts.length ? k.claim : 0)), cpn = sig(paperSpread(S, D, V) + .003, 3);              // struck a little wide, so that it is still worth par on the day
  const to = [...cs].filter((k) => k.key !== 'DIP' && k.key !== 'EQ').sort((a, b) => tr[b.key].eq - tr[a.key].eq)[0];
  const plan = { by, as: o.as || null, ev: V, exit: { amt: X, cpn, T: 5 }, tb: { cpn, T: 5 }, tr, war: { k: 1.5, T: 4 }, rights: R > 1e-6 && to ? { amt: R, disc: .25, to: to.key, backstop: topHolder(S, to), fee: .08 } : null, mip: .08, nv, trap };
  return plan;
}
const topHolder = (S, k, not = 'P') => { const m = {}; for (const i of k.debts) { const h = S.debts[i].holders; for (const e in h) if (S.ents[e]?.kind === 'credit' && e !== not) m[e] = (m[e] || 0) + h[e]; } return Object.keys(m).sort((a, b) => m[b] - m[a])[0] || null; };

// Tidies a plan from the outside world. Returns {plan} or {err}.
function normPlan(S, c, p) {
  if (!p || typeof p !== 'object' || !p.tr || typeof p.tr !== 'object') return { err: 'That is not a plan. A plan says who gets what.' };
  const cs = classesOf(S, c), bad = []; const n = (x, d, lo, hi) => { if (x == null) return d; if (!fin(x)) { bad.push(1); return d; } return clamp(x, lo, hi); };
  const q = {
    by: typeof p.by === 'string' ? p.by : 'P', as: null, ev: n(p.ev, viewEV(S, c, 'debtor'), 1e-3, 1e8), exit: { amt: n(p.exit?.amt, 0, 0, 1e8), cpn: n(p.exit?.cpn, .05, 0, .2), T: n(p.exit?.T, 5, 1, 10) },
    tb: { cpn: n(p.tb?.cpn, .05, 0, .2), T: n(p.tb?.T, 5, 1, 12) }, tr: {}, war: { k: n(p.war?.k, 1.5, .5, 10), T: n(p.war?.T, 4, 1, 7) }, rights: null, mip: n(p.mip, .08, 0, .15), nv: null, trap: []
  };
  for (const k of cs) { if (k.key === 'DIP') continue; const t = p.tr[k.key] || {}; q.tr[k.key] = { cash: n(t.cash, 0, 0, 1e8), debt: n(t.debt, 0, 0, 1e8), eq: n(t.eq, 0, 0, 1), war: n(t.war, 0, 0, .3), rein: !!t.rein && k.key !== 'EQ' }; if (q.tr[k.key].rein) Object.assign(q.tr[k.key], { cash: 0, debt: 0, eq: 0, war: 0 }); }
  if (p.rights && n(p.rights.amt, 0, 0, 1e8) > 0) {
    const to = q.tr[p.rights.to] ? p.rights.to : null; if (!to || to === 'EQ') return { err: 'The rights offering has to be offered to an impaired creditor class.' };
    const b = p.rights.backstop, fund = !entity(S, b) || !mine(S, b); if (fund && (n(p.rights.disc, .25, 0, .6) < .1 || q.ev > viewEV(S, c, 'ucc') * 1.02)) return { err: 'No fund will backstop that. They want at least a 10% discount and a plan value they can repeat aloud.' };
    q.rights = { amt: p.rights.amt, disc: n(p.rights.disc, .25, 0, .6), to, backstop: entity(S, b) ? b : topHolder(S, cs.find((k) => k.key === to)), fee: n(p.rights.fee, .08, 0, .2) };
  }
  if (p.nv && n(p.nv.amt, 0, 0, 1e8) > 0) { if (!entity(S, p.nv.by) || !mine(S, p.nv.by)) return { err: 'New value has to come from somebody, and you may only volunteer yourself.' }; q.nv = { by: p.nv.by, amt: p.nv.amt, test: !!p.nv.test, max: Math.max(p.nv.amt, n(p.nv.max, 0, 0, 1e8)) }; }
  if (Array.isArray(p.trap)) q.trap = p.trap.filter((k) => q.tr[k] && k !== 'EQ');
  const s = sum(Object.values(q.tr), (t) => t.eq);
  if (bad.length) return { err: 'Some of those figures are not figures.' };
  if (s > 0 && Math.abs(s - 1) > .02) return { err: `The new equity adds up to ${pct(s, 0)}. It is customary to stop at 100%.` };
  if (s > 0) for (const k in q.tr) q.tr[k].eq /= s; else if (!q.rights && !q.nv) return { err: 'Nobody has been given the company. Somebody has to own it.' };
  return { plan: q };
}

// What the plan is worth to each class if the business is worth V. Share counts are fixed at the
// plan's own value; V then decides whether that was generous.
export function evalPlan(S, c, p, V = p.ev, cs = classesOf(S, c)) {
  const F = facts(S, c, cs), co = F.co, R = p.rights?.amt || 0, N = p.nv?.amt || 0; let out = 0, tb = 0, rein = 0, trade = 0, w = 0;
  for (const k of cs) { const t = p.tr[k.key]; if (!t) continue; if (t.rein) { rein += k.claim - k.other; trade += k.other; } else { out += t.cash; tb += t.debt; w += t.war; } }
  const keep = co.cash + p.exit.amt + R + N - F.dip - F.succ - out, D = p.exit.amt + tb + rein;
  const inner = (V) => { const ltv = D / Math.max(V, 1e-6), fair = paperSpread(S, D, V), dpx = clamp(1 - Math.max(0, ltv - .65) * .9 - Math.max(0, fair - p.tb.cpn) * Math.min(p.tb.T, 5) * .8, .3, 1); const E = V + F.inv + keep - p.exit.amt - tb * dpx - rein - trade - F.ride; return { E, dpx, ltv }; };
  const at0 = inner(p.ev), E0 = Math.max(at0.E, 1e-6), z = inner(V), E = Math.max(z.E, 0);
  let f = p.rights ? R / ((1 - p.rights.disc) * E0) : 0, bk = p.rights ? f * p.rights.fee : 0, nv = p.nv ? p.nv.share ?? N / E0 : 0; const tot = f + bk + nv; if (tot > .98) { f *= .98 / tot; bk *= .98 / tot; nv *= .98 / tot; }
  const unit = w > 0 && E > 0 ? bsCall0(E, p.war.k * E0, EVOL * Math.sqrt(p.war.T)) : 0, W = Math.min(w * unit, E), eqVal = E - W, dil = 1 - f - bk - nv, cls = {};
  for (const k of cs) {
    const t = p.tr[k.key]; if (!t) continue; const sh = t.eq * dil, rv = p.rights?.to === k.key ? Math.max(0, f * eqVal - R) : 0;
    const parts = { cash: t.cash, debt: t.debt * z.dpx, eq: sh * eqVal, war: w > 0 ? W * t.war / w : 0, rights: rv, rein: t.rein ? k.claim : 0 }, value = sum(Object.values(parts));
    cls[k.key] = { value, rec: k.claim > 0 ? value / k.claim : 0, share: sh, parts };
  }
  return { V, E: z.E, eqVal, keep, D, ltv: z.ltv, dpx: z.dpx, cls, f, bk, nv, dil, backstopFee: bk * eqVal, nvGain: nv * eqVal - N, admin: F.dip + F.succ + F.ride, total: V + F.inv + co.cash, E0: at0.E };
}

// ---------- voting ----------
// Section 1126(c): two thirds in amount and more than half in number of the claims that vote.
// Each holder compares the plan with what it thinks litigation would bring, at its own idea of value.
const impaired = (k, t) => !!t && !t.rein && !(k.claim > 0 && t.cash >= k.claim * .9999);
function opinion(S, c, p, k, cs, cache) {
  const b = base(S, c), r0 = cache.r0 ||= recs(cs, dist(S, c, b, { cs })), ku = c.valuation?.ku ?? 1.22, r = r0[k.key], m = r > .97 ? .98 : r > .4 ? 1.03 : lerp(ku, 1.03, r / .4), key = m.toFixed(3);
  const z = cache[key] ||= { alt: recs(cs, dist(S, c, b * m, { cs })), ev: evalPlan(S, c, p, b * m, cs) };
  const got = z.ev.cls[k.key], eqp = got.value > 0 ? (got.parts.eq + got.parts.war) / got.value : 0;
  return { got: got.rec, alt: z.alt[k.key], eqp, u: got.rec - z.alt[k.key] * .95 + (p.trap.includes(k.key) ? .035 : 0) + .02 };
}
export function tally(S, c, p, k, cs = classesOf(S, c), rng = null, cache = {}) {
  const t = p.tr[k.key]; if (!t) return null;
  const pid = p.id || 'draft', ev0 = cache.own ||= evalPlan(S, c, p, p.ev, cs), v0 = ev0.cls[k.key].value;
  if (k.key === 'EQ') return v0 > 1e-6 ? { deemed: null, accept: true, prob: .9, yesA: 1, noA: 0, yesN: 1, noN: 0, pA: 1, pN: 1, rows: [], outside: false } : { deemed: 'reject', accept: false, prob: 0, yesA: 0, noA: 0, yesN: 0, noN: 0, pA: 0, pN: 0, rows: [], outside: false };
  if (!impaired(k, t)) return { deemed: 'accept', accept: true, prob: 1, yesA: 0, noA: 0, yesN: 0, noN: 0, pA: 1, pN: 1, rows: [], outside: false };
  if (v0 <= k.claim * 1e-5) return { deemed: 'reject', accept: false, prob: 0, yesA: 0, noA: 0, yesN: 0, noN: 0, pA: 0, pN: 0, rows: [], outside: false };
  const op = opinion(S, c, p, k, cs, cache), hold = {}, rows = []; let st = k.other;
  for (const i of k.debts) { const h = S.debts[i].holders; for (const e in h) if (e === 'ST') st += h[e]; else { const r = mine(S, e) ? 'P' : e; hold[r] = (hold[r] || 0) + h[e]; } }
  for (const e in hold) {
    const x = S.ents[e] || {}, ins = !!c.owner && (e === c.owner || root(S, e) === c.owner); let y;
    if (e === 'P') { const v = c.votes?.[pid]?.[k.key]; if (v == null) { rows.push({ id: e, name: nameOf(S, e), face: hold[e], n: 1, yes: null, ins }); continue; } y = v ? 1 : 0; }
    else if (ins) y = p.by === 'debtor' || p.by === 'equity' ? 1 : 0;
    else { const u = op.u + (x.coop ?? .4) * .03 - (x.lit ?? .3) * .025 - (x.par ?? .3) * .045 * op.eqp + .015 * c.fails; y = rng ? (u + .035 * rndn(rng) > 0 ? 1 : 0) : ncdf(u / .035); }
    rows.push({ id: e, name: nameOf(S, e), face: hold[e], n: 1, yes: y, ins });
  }
  if (st > 1e-6) { const pub = k.key === 'GUC', y = clamp(ncdf((op.u + .01) / .05) + (rng ? .07 * rndn(rng) : 0), 0, 1); rows.push({ id: 'ST', name: pub ? 'Trade creditors' : 'Dispersed holders', face: st * (pub ? .4 : .55), n: clamp(Math.round(st / (pub ? 1.5 : 15)), 4, 90), yes: y, ins: false, turnout: pub ? .4 : .55 }); }
  const add = (rs) => {
    const v = rs.filter((r) => r.yes != null), A = sum(v, (r) => r.face), Nn = sum(v, (r) => r.n), yA = sum(v, (r) => r.face * r.yes), yN = sum(v, (r) => r.n * r.yes);
    return { yesA: yA, noA: A - yA, yesN: yN, noN: Nn - yN, pA: A > 0 ? yA / A : 0, pN: Nn > 0 ? yN / Nn : 0, any: A > 0, accept: A > 0 && yA / A >= 2 / 3 - 1e-9 && yN / Nn > .5 };
  };
  const all = add(rows), arm = add(rows.filter((r) => !r.ins)), A = all.yesA + all.noA, sd = A > 0 ? Math.sqrt(sum(rows, (r) => (r.yes == null || r.id === 'ST' ? 0 : r.face * r.face * r.yes * (1 - r.yes)))) / A + .03 : 1;
  return { deemed: null, ...all, accept: all.any ? all.accept : true, silent: !all.any, prob: all.any ? ncdf((all.pA - 2 / 3) / sd) : 1, needA: A * 2 / 3, rows, outside: arm.accept, op }; // outside: accepted without counting insiders, per 1129(a)(10)
}
const poll = (S, c, p, cs, rng) => { const v = {}, cache = {}; for (const k of cs) if (k.key !== 'DIP') v[k.key] = tally(S, c, p, k, cs, rng, cache); return v; };
function springTrap(p, votes) { // a class that turns down its tip does not get its tip
  const lost = p.trap.filter((k) => votes[k] && !votes[k].accept && !votes[k].deemed); if (!lost.length) return p;
  const q = JSON.parse(JSON.stringify(p)); let s = 0; for (const k of lost) { q.tr[k].eq = q.tr[k].war = 0; votes[k].deemed = 'reject'; } for (const k in q.tr) s += q.tr[k].eq;
  if (s > 0) for (const k in q.tr) q.tr[k].eq /= s; q.trap = q.trap.filter((k) => !lost.includes(k)); return q;
}

// ---------- section 1129 ----------
export function planTests(S, c, p, V, votes, cs = classesOf(S, c)) {
  const co = S.cos[c.co], ev = evalPlan(S, c, p, V, cs), ent = dist(S, c, V, { cs }), l7 = dist7(S, c, cs), issues = [], e = estEbitda(co), nm = (k) => `Class ${k.n} (${k.name})`;
  const hit = (code, cls, t) => issues.push({ code, cls, t }), voters = cs.filter((k) => p.tr[k.key]);
  // secured value: rerun the waterfall with an enormous unsecured claim, so that deficiency claims recover nothing
  const sec = dist(S, c, V, { cs, other: 1e13, pot: c.pot || 0, av: 0 });
  // 1129(a)(11) feasibility
  const rate = S.mac.short + Math.max(p.exit.cpn, p.tb.cpn), intr = ev.D * rate, lev = e > 0 ? ev.D / e : ev.D > 0 ? 99 : 0, cov = intr > 0 ? e / intr : 99, mc = minCash(co), lim = Math.max(IND[co.ind].lev * 1.6, 5.5);
  if (ev.keep < mc * .8) hit('cash', null, `Sources fall short of uses: the company would emerge with ${money(ev.keep)} of cash and needs about ${money(mc)}.`);
  if (ev.D > 0 && (lev > lim || ev.ltv > .85)) hit('feas', null, `Leverage of ${mult(lev)} on emergence invites a second visit. The court wants less than ${mult(lim)} and some equity.`);
  if (ev.D > 0 && cov < 1.2) hit('feas', null, `EBITDA covers interest ${mult(Math.max(cov, 0))}. Feasibility means more than hope.`);
  if (p.exit.amt > 0 && p.exit.cpn < paperSpread(S, ev.D, V) * .8) hit('feas', null, `No lender has offered exit financing at ${pct(p.exit.cpn, 2)} over the policy rate. The market is nearer ${pct(paperSpread(S, ev.D, V), 2)}.`);
  if (ev.E <= 0) hit('feas', null, 'At this valuation the new equity is worth nothing.');
  for (const k of voters) if (p.tr[k.key].rein && k.debts.some((i) => S.debts[i].mat < S.day + 130)) hit('rein', k.key, `${nm(k)} cannot be reinstated: the debt has matured or is about to.`);
  // 1129(a)(7) best interests: every impaired holder does at least as well as in chapter 7
  for (const k of voters) { if (k.key === 'EQ' || !impaired(k, p.tr[k.key])) continue; const a = ev.cls[k.key].rec, b = l7[k.key] / k.claim; if (a < b - .015) hit('bi', k.key, `${nm(k)} would get ${cents(b)} cents in chapter 7 and ${cents(a)} here. That fails best interests.`); }
  // 1129(a)(10): one impaired class, insiders not counted
  const imp = voters.filter((k) => k.key !== 'EQ' && impaired(k, p.tr[k.key])), yes = imp.filter((k) => votes[k.key]?.accept && votes[k.key].outside);
  if (imp.length && !yes.length) hit('a10', null, 'No impaired class has accepted once insiders are set aside. There is nobody to cram down with.');
  // 1129(b) for each dissenting class
  const dis = voters.filter((k) => votes[k.key] && !votes[k.key].accept), tolV = .002 * V;
  for (const i of dis) {
    const a = ev.cls[i.key], full = i.key !== 'EQ' && a.rec >= .985;
    if (!full && a.value < ent[i.key] - Math.max(.015 * i.claim, tolV)) hit('short', i.key, `On the court's valuation ${nm(i)} is entitled to ${money(ent[i.key])} and is offered ${money(a.value)}.`);
    if (i.key !== 'EQ' && i.rank < 40) {
      const hard = a.parts.cash + a.parts.debt + a.parts.rein, s = Math.min(i.claim, sec[i.key]);
      if (s > .01 * i.claim && hard < s * .985) hit('secured', i.key, `${nm(i)} votes no and holds ${money(s)} of collateral value. A secured class can be crammed with cash or notes, not with ${money(a.parts.eq)} of shares it does not want.`);
      if (p.tr[i.key].debt > 0 && p.tb.cpn < TILL * .95) hit('till', i.key, `Replacement notes at ${pct(p.tb.cpn, 2)} over the policy rate are not worth their face. The formula starts nearer ${pct(TILL, 1)}.`);
    }
    for (const j of voters) {
      if (j === i || j.key === 'DIP') continue; const b = ev.cls[j.key];
      if (j.rank > i.rank && !full && b.value > ent[j.key] + Math.max(tolV * .5, .003 * j.claim)) hit('apr', i.key, `Absolute priority: ${nm(j)} receives ${money(b.value)} while ${nm(i)}, which is senior and has not agreed, is not paid in full.`);
      if (j.rank === i.rank && j.key !== 'EQ' && i.key !== 'EQ' && (b.rec - ent[j.key] / j.claim) - (a.rec - ent[i.key] / i.claim) > .10) hit('discrim', i.key, `Unfair discrimination: ${nm(j)} recovers ${cents(b.rec)} cents and ${nm(i)}, of equal rank, ${cents(a.rec)}.`);
      if (j.rank < i.rank && !full && j.claim > 0 && b.rec > 1.02) hit('over', i.key, `${nm(j)} would recover ${pct(b.rec, 0)} of its claim on the court's valuation. Senior creditors may be paid in full, not better than full.`);
    }
    if (p.nv && root(S, p.nv.by) === c.owner && i.rank < 99 && !full) {
      if (!p.nv.test && !c.excl.ended) hit('nv', i.key, 'New value from the old owner has to be exposed to the market while exclusivity is in force. Offer it to other bidders.');
      else if (ev.nvGain > .1 * p.nv.amt) hit('nv', i.key, `The old owner would pay ${money(p.nv.amt)} for shares worth ${money(p.nv.amt + ev.nvGain)}. That is not new value; it is old equity in a hat.`);
    }
  }
  const seen = new Set(), list = issues.filter((x) => { const k = x.code + x.t; return seen.has(k) ? false : seen.add(k); });
  return { ok: !list.length, issues: list, dissent: dis.map((k) => k.key), accepted: yes.map((k) => k.key), lev, cov, keep: ev.keep, minCash: mc, limLev: lim, ev, ent, l7 };
}
// Who owns the company afterwards.
function ownersOf(S, c, p, cs, ev) {
  const m = {}, put = (k, x) => { if (x > 0) m[k] = (m[k] || 0) + x; };
  for (const k of cs) { const x = ev.cls[k.key]?.share || 0; if (k.key === 'DIP' || !(x > 0)) continue; if (k.key === 'EQ') { spreadOld(S, c, x, put); continue; } for (const i of k.debts) { const h = S.debts[i].holders; for (const e in h) put(e === 'ST' ? 'PUB' : e, x * h[e] / k.claim); } put('PUB', x * k.other / k.claim); }
  if (p.nv) put(p.nv.by, ev.nv);
  if (p.rights) { const subs = subscribers(S, c, p, cs); for (const e in subs) put(e, ev.f * subs[e]); put(p.rights.backstop || 'PUB', ev.bk); }
  const g = 1 - p.mip; for (const k in m) m[k] *= g; if (p.mip) m.MIP = p.mip; return m;
}
function spreadOld(S, c, x, put) { const co = S.cos[c.co]; let l = 0; for (const h in co.holders) { put(h, x * co.holders[h] / co.shares); l += co.holders[h]; } put('PUB', x * Math.max(0, co.shares - l) / co.shares); }
function subscribers(S, c, p, cs) { // tracked funds take up their rights, the player elects, dispersed holders are 80% awake; the backstop buys the rest
  const k = cs.find((x) => x.key === p.rights.to), m = {}; let took = 0; if (!k) return { [p.rights.backstop || 'PUB']: 1 };
  for (const i of k.debts) { const h = S.debts[i].holders; for (const e in h) { const f = h[e] / k.claim, y = e === 'ST' ? .8 : mine(S, e) ? (c.rightsYes ? 1 : 0) : 1; if (!y) continue; const id = e === 'ST' ? 'PUB' : e; m[id] = (m[id] || 0) + f * y; took += f * y; } }
  if (k.other) { m.PUB = (m.PUB || 0) + .8 * k.other / k.claim; took += .8 * k.other / k.claim; }
  const b = p.rights.backstop || 'PUB'; if (1 - took > 1e-9) m[b] = (m[b] || 0) + 1 - took; return m;
}

// The preview behind every plan screen: recoveries, votes, floors, cramdown analysis, ownership. Pure.
export function previewPlan(S, caseId, plan = null) {
  const c = caseById(S, caseId); if (!c) return { ok: false, why: 'No such case.' };
  if (S.cos[c.co]?.status !== 'ch11') return { ok: false, why: 'The case is closed. The binders have been shredded.' };
  let p = typeof plan === 'string' ? c.plans.find((x) => x.id === plan) : plan;
  if (p) { const on = c.plans.find((x) => x.id === p.id), q = on && JSON.stringify(on) === JSON.stringify(p) ? { plan: on } : normPlan(S, c, p); if (q.err) return { ok: false, why: q.err }; p = q.plan; } else p = planTemplate(S, c, c.owner === 'P' || !c.excl.ended ? 'debtor' : 'P');
  const cs = classesOf(S, c), V = viewEV(S, c), votes = poll(S, c, p, cs, null), q = springTrap(p, votes), t = planTests(S, c, q, V, votes, cs), own = evalPlan(S, c, p, p.ev, cs), mk = evalPlan(S, c, p, base(S, c), cs), co = S.cos[c.co];
  // a class is pivotal if its rejection alone would sink an otherwise confirmable plan
  let odds = t.ok ? 1 : .04;
  if (t.ok) for (const k of cs) { const v = votes[k.key]; if (!v || v.deemed || v.silent) continue; const flip = { ...votes, [k.key]: { ...v, accept: false, outside: false } }; v.pivotal = !planTests(S, c, springTrap(p, flip), V, flip, cs).ok; if (v.pivotal) odds *= v.prob; }
  if (t.ok) odds *= .94;
  const om = ownersOf(S, c, p, cs, own), you = sum(Object.keys(om).filter((k) => mine(S, k)), (k) => om[k]);
  const classes = cs.map((k) => {
    const tr = p.tr[k.key], v = votes[k.key], x = own.cls[k.key], y = k.debts.length ? sum(k.debts, (i) => heldBy(S, S.debts[i], 'P')) : 0;
    if (k.key === 'DIP') return { key: k.key, n: 0, name: k.name, rank: 0, claim: k.claim, impaired: false, deemed: 'accept', treatment: 'Paid in full in cash on the effective date', value: k.claim, rec: 1, recCourt: 1, floor: 1, yours: y, votes: null };
    return { key: k.key, n: k.n, name: k.name, rank: k.rank, claim: k.claim, impaired: k.key === 'EQ' || impaired(k, tr), deemed: v.deemed, treatment: describe(k, tr, own, p), tr, value: x.value, parts: x.parts, share: x.share, rec: x.rec, recCourt: t.ev.cls[k.key].rec, recMarket: mk.cls[k.key].rec, entitled: k.claim > 0 ? t.ent[k.key] / k.claim : null, entitledAmt: t.ent[k.key], floor: k.claim > 0 ? t.l7[k.key] / k.claim : 0, floorOk: k.key === 'EQ' || !impaired(k, tr) || t.ev.cls[k.key].rec >= t.l7[k.key] / k.claim - .015, yours: k.key === 'EQ' ? groupStake(S, 'P', co) : y,
      votes: v.deemed ? null : { yesAmt: v.yesA, noAmt: v.noA, yesN: v.yesN, noN: v.noN, pctAmt: v.pA, pctNum: v.pN, needAmt: 2 / 3, needNum: .5, accept: v.accept, prob: v.prob, pivotal: !!v.pivotal, holders: v.rows.map((r) => ({ id: r.id, name: r.name, face: r.face, yes: r.yes, insider: r.ins })) } };
  });
  const cram = t.issues.filter((x) => ['short', 'secured', 'till', 'apr', 'discrim', 'over', 'nv', 'a10'].includes(x.code)), F = facts(S, c, cs), Xf = p.exit.amt;
  return { ok: true, plan: p, classes, fulcrum: fulcrumOf(S, c, p.ev), fulcrumCourt: fulcrumOf(S, c, V), ev: p.ev, evCourt: V, evMarket: base(S, c), confirmable: t.ok, odds, issues: t.issues, consensual: !t.dissent.length, dissent: t.dissent,
    cramdown: { needed: t.dissent.length > 0, ok: !cram.length, issues: cram }, best: { ok: !t.issues.some((x) => x.code === 'bi'), issues: t.issues.filter((x) => x.code === 'bi') },
    feasible: { ok: !t.issues.some((x) => ['cash', 'feas', 'rein'].includes(x.code)), lev: t.lev, limLev: t.limLev, cov: t.cov, cash: t.keep, minCash: t.minCash, issues: t.issues.filter((x) => ['cash', 'feas', 'rein'].includes(x.code)) },
    own: Object.keys(om).sort((a, b) => om[b] - om[a]).map((k) => ({ id: k, name: k === 'MIP' ? 'Management incentive plan' : nameOf(S, k), pct: om[k] })), you, youControl: you > .5, lev: t.lev, exitDebt: own.D, equity: own.E, equityCourt: t.ev.E,
    sources: [['Balance-sheet cash', co.cash], ['Exit facility', Xf], ['Rights offering', p.rights?.amt || 0], ['New value', p.nv?.amt || 0]].filter((x) => x[1]).map(([k, v]) => ({ k, v })), uses: [['DIP repayment', F.dip], ['Professional and exit fees', F.succ], ['Cash to creditors', sum(Object.values(p.tr), (x) => (x.rein ? 0 : x.cash))], ['Cash kept in the business', own.keep]].filter((x) => x[1]).map(([k, v]) => ({ k, v })),
    distributable: own.total - own.admin, distributed: sum(Object.values(own.cls), (x) => x.value) + own.backstopFee, liq: liquidation(S, co).gross };
}
function describe(k, t, ev, p) {
  if (t.rein) return k.key === 'GUC' ? 'Unimpaired: paid in the ordinary course' : 'Reinstated on existing terms'; const x = ev.cls[k.key], a = [];
  if (t.cash > .005) a.push(`${money(t.cash)} cash`); if (t.debt > .005) a.push(`${money(t.debt)} of new first lien notes`); if (x.share > 1e-4) a.push(`${pct(x.share)} of the new equity`);
  if (t.war > 0) a.push(`warrants for ${pct(t.war)}${p.trap.includes(k.key) ? ', if the class accepts' : ''}`); if (p.rights?.to === k.key) a.push(`rights to buy ${money(p.rights.amt)} of shares at a ${pct(p.rights.disc, 0)} discount`);
  return a.length ? cap1(a.join(', ')) : 'Nothing; deemed to reject';
}

// ---------- filing ----------
const pickJudge = (S, city) => { const l = JUDGES.filter((j) => j.city === city); return pick(S, l.length ? l : JUDGES); };
function dipNeed(S, c) { // new money for thirteen weeks and change: vendors on cash terms, advisers, operating burn
  const co = S.cos[c.co], ev = base(S, c), run = trueEbitda(co) - sum(co.segs, (s) => s.rev * IND[s.ind].cap) * co.mg.capex, n = minCash(co) * 2.5 + coRev(co) * .012 + Math.max(0, feeRun(c, ev) * 12 - run) - co.cash;
  return n < .012 * ev ? 0 : sig(Math.min(n, .14 * ev), 3);
}
export function previewFile(S, coId, type = 'free-fall') {
  const co = S.cos[coId]; if (!co || co.status === 'dead') return { ok: false, why: 'No such company.' };
  if (co.status === 'ch11') return { ok: false, why: `${co.name} is already in chapter 11. Once is usually enough.` };
  const c = blankCase(S, co, type), cs = classesOf(S, c), V = base(S, c), d = dist(S, c, V, { cs }), l7 = dist7(S, c, cs), r = recs(cs, d), D = totalDebt(S, co), k = capital(S, co);
  const solvent = !co.dis && k.V > 1.55 * k.D && co.liq > 1.2, p = planTemplate(S, c, 'debtor', { ride: type === 'prepack' }), votes = poll(S, c, p, cs, null), t = planTests(S, c, springTrap(p, votes), viewEV(S, c), votes, cs), supp = type === 'prepack' || type === 'prenegotiated';
  let why = null; if (!TYPES[type]) why = 'The court recognises four kinds of filing: free-fall, prenegotiated, prepack and 363.'; else if (!cs.some((x) => x.debts.length)) why = 'There is no debt to restructure.';
  else if (solvent) why = `${co.name} is solvent and current. The petition would be dismissed as a bad-faith filing, with remarks.`;
  else if (supp && !(t.ok && t.accepted.length)) why = 'There is no plan the impaired creditors would sign today. File without one.';
  const T = TYPES[type] || TYPES['free-fall'];
  return {
    ok: !why, why, ev: V, debt: D, liq: liquidation(S, co).gross, months: T.months, fees: feeRun(c, V) * (T.months[0] + T.months[1]) / 2 + succFee(c), dip: dipNeed(S, c), fulcrum: fulcrumOf(S, c, V), equity: d.EQ, plan: p,
    classes: cs.filter((x) => x.key !== 'DIP').map((x) => ({ key: x.key, n: x.n, name: x.name, claim: x.claim, rec: x.key === 'EQ' ? null : r[x.key], value: d[x.key], floor: x.claim ? l7[x.key] / x.claim : 0 })),
    courts: [...new Set(JUDGES.map((j) => j.city))].map((city) => ({ city, judges: JUDGES.filter((j) => j.city === city) }))
  };
}
const TYPES = { prepack: { months: [1.5, 2.5], label: 'Prepackaged' }, prenegotiated: { months: [4, 6], label: 'Prenegotiated' }, 363: { months: [3, 4], label: 'Section 363 sale' }, 'free-fall': { months: [9, 18], label: 'Free-fall' } };
export { TYPES as CASE_TYPES };
function blankCase(S, co, type) {
  return {
    id: null, co: co.id, name: co.name, d0: S.day, stage: 'first', type, was: co.status, by: 'company', owner: co.ctrl || null, D0: totalDebt(S, co), px0: co.px, ev0: marketEV(S, co), court: { city: 'Wilmington', judge: { ...JUDGES[1] } }, need: 0,
    offers: [], pick: null, dip: null, ucc: null, valuation: null, tilt: 0, plans: [], plan: null, votes: {}, draft: null, want: null, bids: [], sale: null, challenge: null, pot: 0, av: 0, excl: { end: S.day + 87, ended: false, ext: 0 }, fees: 0,
    fails: 0, log: [], next: null, deadlines: [], outcome: null, result: null, sent: {}, tries: {}
  };
}
export function fileCh11(S, co, o = {}) {
  co = typeof co === 'string' ? S.cos[co] : co;
  if (!co || co.status === 'dead') return no('There is nothing left to reorganise.'); if (co.status === 'ch11') return no(`${co.name} is already in chapter 11.`);
  if (co.deal) { deals.dropDeal?.(S, co.deal, `${co.name} filed for chapter 11`); if (co.deal && !S.deals.some((d) => d.id === co.deal)) co.deal = null; }
  for (const d of S.deals.filter((x) => x.by === co.id)) deals.dropDeal?.(S, d.id, 'the bidder filed for chapter 11');
  if (co.status === 'dead') return no('There is nothing left to reorganise.');
  const j = pickJudge(S, o.city), type = TYPES[o.type] ? o.type : 'free-fall', c = blankCase(S, co, type); c.id = uid(S, 'K'); c.court = { city: j.city, judge: { ...j } }; c.by = o.by || 'company';
  S.cases.push(c); S.orders = S.orders.filter((x) => x.eid !== co.id);
  co.status = 'ch11'; co.div = 0; co.rat = 20; co.ch = (co.ch || 0) + 1; co.dis ||= { d: S.day, why: o.why || 'filing' }; co.boardBy = null; co.ctrl = null; co.ctrlDay = S.day; // the owner keeps its shares and its case (c.owner); the estate stops taking its instructions
  for (const id of S.order) if (S.cos[id].holders[co.id]) refreshControl(S, S.cos[id]);
  for (const D of debtsOf(S, co)) if (D.kind === 'RCF') { D.commit = D.face; if (D.face < 1e-6) removeDebt(S, D); }  // undrawn commitments terminate on default
  if (type !== 'prepack') { const x = Math.min(.03 * coRev(co), Math.max(0, co.cash) * .6); co.nwc += x; cash(S, co.id, -x, 'ops'); }                      // vendors move to cash in advance; it comes back as working capital normalises
  c.need = dipNeed(S, c); if (type !== 'prepack' || c.need > 0) c.offers = dipOffers(S, c);
  priceCompany(S, co); H.onCreditEvent?.(S, co, 'bankruptcy');
  wire(S, c, 'ch11_file', { amt: money(c.D0) }); log(S, c, `${c.by === 'creditors' ? 'Creditors file an involuntary petition against' : 'Voluntary petition by'} ${co.name} in ${j.city}, before ${j.name}. ${TYPES[type].label}. Funded debt ${money(c.D0)}.`);
  const pc = j.pace, dipDay = type === 'prepack' ? 4 : rint(S, 9, 13); at(S, c, dipDay, 'dip', 'Final DIP hearing');
  if (type === 'prepack') { const own = o.plan ? normPlan(S, c, o.plan).plan : null; c.plans = [{ ...(own || planTemplate(S, c, 'debtor', { ride: true })), id: 'A', by: 'debtor', d: S.day, live: true, ...(own ? {} : { auto: { ride: true }, basis: 'plan' }) }]; c.stage = 'vote'; at(S, c, rint(S, 28, 36) * pc, 'count', 'Combined hearing on disclosure statement and plan'); }
  else {
    at(S, c, dipDay + rint(S, 3, 7), 'ucc', 'Formation of the unsecured creditors’ committee'); at(S, c, 87, 'excl', 'Exclusivity ends');
    if (type === '363') { c.stage = 'sale'; c.sale = newSale(S); at(S, c, rint(S, 17, 22), 'stalk', 'Stalking horse and bid procedures'); at(S, c, rint(S, 52, 60) * pc, 'auction', 'Auction'); }
    else if (type === 'prenegotiated') at(S, c, rint(S, 38, 52) * pc, 'plan', 'Plan and disclosure statement due');
    else at(S, c, rint(S, 105, 145) * pc, 'path', 'Debtor to choose between a plan and a sale');
  }
  petitionLetter(S, c); if (type === 'prepack') ballots(S, c); return ok(`${co.name} has filed for chapter 11 in ${j.city}. ${j.name} presiding.`, { case: c.id });
}

// ---------- the player's place at the table ----------
export function stakeOf(S, c) { // which chairs the player occupies
  const co = S.cos[c.co], claims = {}; let face = 0, dip = 0;
  for (const D of debtsOf(S, co)) { const f = heldBy(S, D, 'P'); if (f <= 1e-6) continue; if (D.kind === 'DIP') dip += f; else { face += f; const k = keyOf(D); claims[k] = (claims[k] || 0) + f; } }
  const eq = groupStake(S, 'P', co), short = (S.ents.P.port.eq[co.id]?.q || 0) < 0;
  return { owner: c.owner === 'P', claims, face, dip, eq, short, committee: !!c.ucc?.player, bidder: c.bids.some((b) => mine(S, b.by)) || !!c.sale?.cur && mine(S, c.sale.cur.by), any: c.owner === 'P' || face > 0 || dip > 0 || eq > .0005 || short || !!c.ucc?.player || c.bids.some((b) => mine(S, b.by)) };
}
const interested = (S, c) => stakeOf(S, c).any || S.watch.includes(c.co);
function letter(S, c, k, m) { if (k && c.sent[k]) return null; if (k) c.sent[k] = S.day; return inbox(S, { from: COUNSEL, cos: [c.co], kind: 'ch11', case: c.id, ...m }); }
function shut(S, c, tag = null) { for (const m of S.inbox) if (m.case === c.id && !m.done && (!tag || m.tag === tag)) { m.done = true; m.lapsed = true; } } // decisions whose moment has passed
function petitionLetter(S, c) {
  const x = stakeOf(S, c), j = c.court.judge; if (!x.any && !S.watch.includes(c.co)) return;
  const cs = classesOf(S, c), d = dist(S, c, base(S, c), { cs }), r = recs(cs, d), f = cs.find((k) => k.key === fulcrumOf(S, c, base(S, c)));
  const say = x.owner ? `You are now debtor in possession, which is to say you still have the keys and now need permission to use them. Your shares sit behind ${money(sum(cs, (k) => k.claim))} of claims.` : x.face > 0 ? `You hold ${money(x.face)} of claims. Collection is stayed; voting is not.` : x.eq > 0 ? `You hold ${pct(x.eq)} of the shares, which are now an option on other people’s optimism.` : 'You have no position in this. You could acquire one.';
  const acts = []; if (x.owner && c.offers.length) for (const o of c.offers.slice(0, 3)) acts.push({ label: `Take the DIP from ${o.name}: ${money(o.amt)} at S+${Math.round(o.spread * 1e4)}, ${o.roll ? `${o.roll}:1 roll-up` : 'no roll-up'}`, act: { type: 'ch.dip', case: c.id, pick: o.id } });
  if (!x.owner && x.any && c.need > 0) {
    const t = [true, false].map((prime) => previewDip(S, c.id, { prime, spread: prime ? .085 : .105, roll: prime ? 1 : 0 })).find((q) => q.ok);
    if (t) acts.push({
      label: `Offer the DIP yourself: ${money(t.terms.amt)} at S+${Math.round(t.terms.spread * 1e4)}, ${t.terms.prime ? 'priming' : 'junior to the first lien'}`,
      act: { type: 'ch.dip', case: c.id, amt: t.terms.amt, spread: t.terms.spread, fee: t.terms.fee, roll: t.terms.roll, prime: t.terms.prime }, tone: 'good'
    });
  }
  letter(S, c, 'petition', {
    tag: 'dip', subj: `${c.name} has filed for chapter 11`,
    body: `${j.name} has the case in ${c.court.city}. ${j.blurb}\n\n${say}\n\nAt today’s value of ${money(base(S, c))} the money runs out in ${f ? f.name.toLowerCase() : 'nobody’s class, which is unusual'}${f && f.claim ? `, at ${cents(r[f.key])} cents` : ''}.${x.owner && acts.length ? ' The company needs a DIP loan. If you express no view, the court will be shown the cheapest offer.' : c.need ? ` The company wants ${money(c.need)} of DIP money, and the hearing is on ${fmtDate(S, pending(c, 'dip')?.day || S.day)}. You may offer it.` : ''}`,
    acts, exp: acts.length ? pending(c, 'dip')?.day : null, pause: x.any
  });
}

// ---------- DIP financing ----------
function secTop(S, c) { const cs = classesOf(S, c).filter((k) => k.rank >= 10 && k.rank < 40 && !k.silo); return cs[0] || null; }
function dipOffers(S, c) {
  if (!(c.need > 0)) return [];
  const top = secTop(S, c), out = [], ev = base(S, c), T = S.mac.cr, big = {};
  if (top) for (const i of top.debts) for (const e in S.debts[i].holders) if (S.ents[e]?.kind === 'credit') big[e] = (big[e] || 0) + S.debts[i].holders[e];
  const grp = Object.keys(big).sort((a, b) => big[b] - big[a]).slice(0, 3), mk = (o) => out.push({ id: 'd' + (out.length + 1), amt: c.need, ...o });
  if (grp.length) {
    const W = sum(grp, (k) => big[k]), lenders = {}; for (const k of grp) lenders[k] = big[k] / W;
    mk({ by: grp[0], name: `${nameOf(S, grp[0])} and the first lien group`, spread: sig(.075 + .012 * T + rrange(S, 0, .01), 3), fee: .03, roll: sig(Math.min(W / c.need, rrange(S, 1, 2.2)), 2), prime: true, mile: rint(S, 85, 110), lenders });
  } // the incumbent's defensive DIP: cheap to say yes to, expensive to live with
  const cover = top ? ev / (top.claim + c.need) : 9, third = Object.values(S.ents).filter((e) => e.kind === 'credit' && ['distressed', 'private'].includes(e.fk) && !grp.includes(e.id));
  for (const f of [pick(S, third), pick(S, third)]) if (f && !out.some((o) => o.by === f.id) && (cover > 1 || !top)) {
    const prime = !top || cover > 1.35; mk({ by: f.id, name: f.name, amt: sig(c.need * rrange(S, .85, 1.1), 3), spread: sig((prime ? .085 : .105) + .015 * T + rrange(S, 0, .015), 3), fee: sig(prime ? .035 : .05, 3), roll: 0, prime, mile: rint(S, 130, 180), lenders: { [f.id]: 1 } });
  }
  return out;
}
const dipScore = (S, c, o) => o.spread + o.fee + .035 * o.roll + (o.mile < 90 ? .015 : 0) + (o.amt < c.need * .8 ? .10 * (1 - o.amt / c.need) : 0) + (o.prime && o.contested ? .05 : 0); // all-in cost, in rate terms, as the debtor's adviser would add it up
function trimDip(c, o) { // what the judge will sign
  const q = { ...o }, notes = [], j = c.court.judge;
  if (q.roll > j.roll) { notes.push(`roll-up cut from ${q.roll}:1 to ${j.roll}:1`); q.roll = j.roll; } if (q.spread > .13) { notes.push('margin cut to 1,300 bp'); q.spread = .13; } if (q.fee > .05) { notes.push('fees cut to 5%'); q.fee = .05; } if (q.mile < 60) { notes.push('milestones stretched to sixty trading days'); q.mile = 60; }
  return { o: q, notes };
}
export function previewDip(S, caseId, t = {}) { // a would-be lender's view of its own terms
  const c = caseById(S, caseId); if (!c || c.outcome) return { ok: false, why: 'No such case.' }; if (c.dip || c.stage === 'closed' || !pending(c, 'dip')) return { ok: false, why: 'The DIP hearing has been and gone.' };
  const as = t.as || 'P', amt = t.amt ?? c.need, o = { by: as, name: nameOf(S, as), amt, spread: t.spread ?? .10, fee: t.fee ?? .03, roll: t.roll ?? 0, prime: t.prime !== false, mile: Math.round(t.mile ?? 110), lenders: { [as]: 1 } };
  if (![amt, o.spread, o.fee, o.roll, o.mile].every(fin) || amt <= 0 || o.spread < 0 || o.fee < 0 || o.roll < 0) return { ok: false, why: 'Those are not loan terms.' };
  if (!(c.need > 0)) return { ok: false, why: `${c.name} has enough cash to run the case on its lenders’ collateral. It is not borrowing.` };
  const top = secTop(S, c), ev = base(S, c), own = top ? sum(top.debts, (i) => heldBy(S, S.debts[i], 'P')) : 0, consent = !top || own > top.claim * .5, cover = top ? ev / (top.claim + amt) : 9, { o: q, notes } = trimDip(c, o); let why = null;
  if (amt > .2 * ev) why = `The court will not let ${money(amt)} in front of a business worth ${money(ev)}.`; else if (amt < c.need * .5) why = `The company needs ${money(c.need)}. Half measures are for exit financing.`;
  else if (q.prime && !consent && cover < 1.35) why = `The first lien lenders object to being primed, and with value covering them only ${mult(cover, 2)} there is no adequate protection to offer. Lend junior, or buy half the class.`;
  else if (amt > avail(S, as) + 1e-6) why = `You would need ${money(amt)} in hand and have ${money(avail(S, as))}.`;
  if (!why && q.roll > 0) { const m = top ? sum(top.debts, (i) => S.debts[i].holders[as] || 0) / amt : 0; if (m < 1e-6) { q.roll = 0; notes.push('nothing to roll up: you hold no first lien debt'); } else if (q.roll > m) { q.roll = sig(m, 3); notes.push('roll-up limited to what you hold'); } }
  const sc = dipScore(S, c, { ...q, contested: !consent }), best = Math.min(...c.offers.filter((x) => x.by !== as).map((x) => dipScore(S, c, x)), 9), y = S.mac.short + q.spread + q.fee;
  if (!why && c.owner === 'P' && sc > best + .01) why = 'You are lending to your own company, so the court applies heightened scrutiny. Your terms have to match the outside offers, and do not.';
  const L = liquidationValue(S, S.cos[c.co]), ahead = q.prime ? 0 : sum(classesOf(S, c).filter((k) => k.rank >= 10 && k.rank < 25), (k) => k.claim);
  return { ok: !why, why, terms: q, notes, floor: clamp((L - ahead) / (amt * (1 + q.roll)), 0, 1), need: c.need, consent, cover, score: sc, best, wins: sc <= best + 1e-9, yield: y, income: amt * (q.spread + S.mac.short + q.fee), rolled: q.roll * amt, offers: c.offers.map((x) => ({ ...x, score: dipScore(S, c, x) })) };
}
function fundDip(S, c, o) {
  const co = S.cos[c.co], { o: q, notes } = trimDip(c, o), hold = {}; for (const k in q.lenders) { hold[k] = q.amt * q.lenders[k]; cash(S, k, -hold[k], catFor(S, k)); }
  const D = addDebt(S, co, { kind: 'DIP', name: 'DIP Term Loan', rank: q.prime ? 0 : 25, face: q.amt, commit: q.amt, fix: false, cpn: q.spread, mat: S.day + 390, docs: genDocs(S, co, 'DIP'), holders: hold, px: 1 }), fee = q.amt * q.fee;
  cash(S, co.id, q.amt, 'debt'); cash(S, co.id, -fee, 'fee'); co.qx.fee += fee; payHolders(S, D, fee);
  let rolled = 0, R = null; const top = secTop(S, c);
  if (q.roll > 0 && top) { // prepetition loans held by the DIP lenders are exchanged for DIP loans
    const rh = {}; let cost = 0;
    for (const k in q.lenders) {
      let want = q.roll * q.amt * q.lenders[k];
      for (const i of top.debts) {
        const T = S.debts[i]; if (!T || want <= 1e-9) continue; const f = Math.min(want, T.holders[k] || 0); if (f <= 0) continue; const p = T.px; moveDebt(S, k, null, T, f, p); T.face -= f; if (T.kind === 'RCF') T.commit = T.face;
        rh[k] = (rh[k] || 0) + f; rolled += f; cost += f * p; want -= f; if (T.face < 1e-6) removeDebt(S, T);
      }
    }
    if (rolled > 0) { R = addDebt(S, co, { kind: 'DIP', name: 'DIP Roll-Up Loans', rank: q.prime ? 1 : 25, face: rolled, commit: rolled, fix: false, cpn: q.spread, mat: D.mat, docs: { ...D.docs }, holders: rh, px: cost / rolled }); }
  }
  c.dip = { id: D.id, rollId: R?.id || null, by: q.by, name: q.name, amt: q.amt, roll: rolled, spread: q.spread, fee: q.fee, prime: q.prime, mile: S.day + q.mile, notes, d: S.day, upsized: 0, lenders: q.lenders };
  if (!['prepack', '363'].includes(c.type)) at(S, c, q.mile, 'mile', 'DIP milestone: plan or sale motion on file');
  wire(S, c, 'ch11_dip', { who: q.name, amt: money(q.amt) }); log(S, c, `DIP approved: ${money(q.amt)} from ${q.name} at S+${Math.round(q.spread * 1e4)}${rolled ? `, rolling up ${money(rolled)}` : ''}${q.prime ? '' : ', junior to the first lien'}.${notes.length ? ' The judge had notes: ' + notes.join('; ') + '.' : ''}`);
  snapHold(S, c); return D;
}
function lateDip(S, c, amt) { // somebody has to pay the lawyers: existing DIP lenders, or the first lien group, once
  const n = c.dip?.upsized || 0, ev = base(S, c), cs = classesOf(S, c), dip = cs.find((k) => k.key === 'DIP')?.claim || 0; if (n >= 2 || dip + amt > .42 * ev) return false;
  if (c.dip) {
    const D = S.debts[c.dip.id]; if (!D) return false; const len = c.dip.lenders, p = Object.keys(len).some((k) => mine(S, k)); if (p && avail(S, Object.keys(len)[0]) < amt) return false; D.commit += amt; D.lenders = len;
    drawDebt(S, D, amt); c.dip.amt += amt; c.dip.upsized = n + 1; log(S, c, `DIP upsized by ${money(amt)}. The budget had been described as conservative.`); snapHold(S, c); return true;
  }
  c.need = amt; const o = dipOffers(S, c)[0]; if (!o) return false; fundDip(S, c, { ...o, roll: Math.min(o.roll, .5) }); c.dip.upsized = 1; return true;
}

// ---------- committee and challenges ----------
function snapHold(S, c) { if (c.ucc?.player) c.ucc.snap = stakeOf(S, c).face; }
function formCommittee(S, c) {
  const co = S.cos[c.co], add = coRev(co) * (['RETL', 'REST', 'LEIS', 'AIRL', 'HOSP'].includes(co.ind) ? rrange(S, .015, .04) : rrange(S, .002, .01)); co.otherL += add; log(S, c, `Leases and contracts rejected. Landlords and counterparties file ${money(add)} of damages claims.`);
  const cs = classesOf(S, c), uns = cs.filter((k) => unsecured(k) || (k.rank >= 50 && k.rank < 99)), pool = sum(uns, (k) => k.claim), m = {}, members = []; if (pool < .5) { log(S, c, 'Nobody unsecured could be found to sit on a committee.'); return; }
  let st = 0; for (const k of uns) for (const i of k.debts) for (const e in S.debts[i].holders) { const f = S.debts[i].holders[e]; if (e === 'ST') st += f; else { const r = mine(S, e) ? 'P' : e; m[r] = (m[r] || 0) + f; } }
  const mineF = m.P || 0; delete m.P; for (const e of Object.keys(m).sort((a, b) => m[b] - m[a]).slice(0, 3)) members.push({ id: e, name: nameOf(S, e), claim: m[e], kind: 'fund' });
  if (st > 0) members.push({ id: null, name: 'Indenture trustee for the notes', claim: st, kind: 'trustee' }); const g = cs.find((k) => k.key === 'GUC')?.other || 0, h = hash(c.id + c.co);
  for (let i = 0; i < 3 && g > 0; i++) members.push({ id: null, name: VENDORS[(h + i * 5) % VENDORS.length], claim: g * [.09, .06, .04][i], kind: 'trade' });
  c.ucc = { d: S.day, members, pool, counsel: pick(S, FIRMS.law), fa: pick(S, FIRMS.fa), player: false, invited: c.owner !== 'P' && mineF > 0 && (mineF >= pool * .05 || mineF > (members[2]?.claim ?? 0)), snap: null };
  wire(S, c, 'ch11_ucc', { amt: money(pool) }); log(S, c, `Committee of ${members.length} appointed for ${money(pool)} of unsecured claims. ${c.ucc.counsel} and ${c.ucc.fa} retained, at the estate’s expense.`);
  parToDistressed(S, c); buildChallenge(S, c); const dl = pending(c, 'count') ? 25 : 55; at(S, c, dl, 'chal', 'Challenge deadline: liens and prior transactions'); at(S, c, 14, 'inv', 'Committee counsel reports on its investigation');
  if (c.ucc.invited) letter(S, c, 'ucc', {
    tag: 'ucc', subj: `A seat on the ${c.name} creditors’ committee`,
    body: `You hold ${money(mineF)} of unsecured claims, enough for the United States Trustee to ask. The estate pays for counsel (${c.ucc.counsel}) and you help decide which liens to attack. In exchange you owe a duty to every unsecured creditor, and may not trade ${c.name} debt while you serve.\n\nIf you do not reply by ${fmtDate(S, S.day + 8)} the seat goes to somebody with more pallets.`,
    acts: [{ label: 'Accept the seat', act: { type: 'ch.committee', case: c.id, join: true }, tone: 'good' }, { label: 'Decline and stay free to trade', act: { type: 'ch.committee', case: c.id, join: false } }], exp: S.day + 8
  });
}
function parToDistressed(S, c) { // par lenders do not enjoy court; the fulcrum migrates to people who do
  const k = classesOf(S, c).find((x) => x.key === fulcrumOf(S, c, base(S, c))); if (!k?.debts.length) return; const buyers = Object.values(S.ents).filter((e) => e.kind === 'credit' && e.fk === 'distressed'), b = [pick(S, buyers), pick(S, buyers)];
  for (const i of k.debts) {
    const D = S.debts[i]; if (!D || D.kind === 'RCF') continue;
    for (const e of Object.keys(D.holders)) if (S.ents[e]?.kind === 'credit' && S.ents[e].par > .6 && chance(S, .6)) { const f = D.holders[e] * rrange(S, .3, .8), to = pick(S, b); if (to.id === e) continue; moveDebt(S, e, to.id, D, f, D.px); cash(S, e, f * D.px, 'trade'); cash(S, to.id, -f * D.px, 'trade'); }
  }
}
const uncsOf = (cs, d) => sum(cs.filter((k) => k.rank >= 40 && k.rank < 99), (k) => d[k.key]);
const priorLmt = (S, co) => [].concat(co.lmt || []).filter((x) => fin(x?.d) && S.day - x.d <= 520 && !['ae', 'buyback', 'd4e'].includes(x.kind)).pop() || null; // nobody sues over an extension
function priorPay(S, co, c) { // [{d, amt, to, k}] (k scales the odds) dividends and recaps, insiders and public apart: from manage.js's ledger if it kept one, else off the cash-flow statements
  const m = {}, add = (d, amt, to, k) => { const x = m[to || 'PUB'] ||= { d, amt: 0, to: to && to !== 'PUB' && entity(S, to) ? to : null, w: 0 }; x.d = Math.max(x.d, d); x.amt += amt; x.w += amt * k; }, ledger = [].concat(co.legalFT || []).filter((x) => fin(x?.d) && x.amt > 0 && S.day - x.d <= 1040);
  if (ledger.length) for (const x of ledger) add(x.d, x.amt, x.to ?? c.owner, { sound: .25, thin: .8, unsafe: 1.25, insolvent: 1.5 }[x.grade] ?? 1);
  else {
    const q = co.q.filter((r) => S.day - r.d <= 520 && r.debt + r.otherL > .6 * r.sh * r.px); let who = null, s = .1;
    for (const k in co.holders) if (co.holders[k] / co.shares > s) { s = co.holders[k] / co.shares; who = k; } for (const r of q) { const a = -Math.min(0, r.div || 0) - Math.min(0, r.bb || 0); if (a > 0) { if (who) add(r.d, a * s, who, .9); add(r.d, a * (who ? 1 - s : 1), 'PUB', .9); } }
  }
  return Object.values(m).filter((x) => x.amt > Math.max(.3, .008 * c.D0)).sort((a, b) => (b.to != null) - (a.to != null) || b.amt - a.amt).slice(0, 2).map((x) => ({ ...x, k: x.w / x.amt }));
}
const reDebts = (S, co) => debtsOf(S, co).map((D) => (D.kind !== 'DIP' && D.rank >= 10 && D.rank < 20 || D.silo ? { ...D, rank: Math.max(20, D.rank), silo: null, guar: null } : D)); // the structure with the last transaction undone
function buildChallenge(S, c) {
  const co = S.cos[c.co], cs = classesOf(S, c), b = base(S, c), now = uncsOf(cs, dist(S, c, b, { cs })), items = [], j = c.court.judge, top = secTop(S, c), cost = (v) => sig(clamp(v * .05, .1, .004 * c.D0 + .3), 2);
  const add = (kind, x) => { const p = clamp(x.p + j.chal, .02, .9); items.push({ id: 'c' + (items.length + 1), kind, st: 'open', amt: 0, def: null, res: null, ...x, p, merit: sig(clamp(p + rndn(S) * .10, .03, .92), 2), val: sig(x.val, 4), cost: cost(x.val) }); };
  if (top && chance(S, .55)) {
    const x = rrange(S, .06, .28), u = Math.min(.7, (co.unenc || .08) + x), val = uncsOf(cs, dist(S, c, b, { cs, unenc: u })) - now;
    if (val > .02 * c.D0 * .1) add('lien', {
      title: pick(S, ['Unperfected liens on foreign equity and deposit accounts', 'A financing statement filed against a name the company no longer uses', 'Mortgages never recorded on three properties', 'Commercial tort claims omitted from the collateral description']),
      law: 'Section 544(a): the estate’s strong-arm power over unperfected liens', p: rrange(S, .12, .6), val, amt: x, defName: 'Prepetition first lien lenders'
    });
  }
  const L = priorLmt(S, co);
  if (L || debtsOf(S, co).some((D) => D.kind !== 'DIP' && D.rank >= 10 && D.rank < 20 && S.day - D.issued <= 520)) {
    const val = Math.max(uncsOf(cs, dist(S, c, b, { cs, debts: reDebts(S, co) })) - now, .01 * c.D0);
    add('lmt', { title: `Unwinding the ${(lmt.LMT_KINDS?.[L?.kind] || 'liability-management transaction').toLowerCase()}`, law: 'Sections 544 and 548, and the sacred rights in the credit agreement', p: rrange(S, .15, .45), val, defName: 'The participating lenders' });
  }
  for (const f of priorPay(S, co, c)) { // 546(e) protects payments made through a broker, which is how the public is always paid
    const two = S.day - f.d <= 520, p = (two ? rrange(S, .3, .6) : rrange(S, .12, .3)) * f.k * (f.to ? 1 : .3);
    add('ft', {
      title: `${money(f.amt)} paid to ${f.to ? nameOf(S, f.to) : 'public shareholders'} ${two ? 'within two years of' : 'before'} the petition`,
      law: (two ? 'Section 548: constructive fraudulent transfer, two-year look-back' : 'Section 544(b) and state voidable-transactions law, four-year look-back') + (f.to ? '' : '. Expect a section 546(e) safe-harbour defence'), p, val: f.amt,
      amt: f.amt, def: f.to, defName: f.to ? nameOf(S, f.to) : 'Former shareholders'
    });
  }
  if (c.owner) for (const D of debtsOf(S, co)) {
    const h = heldBy(S, D, c.owner); if (D.kind === 'DIP' || h < D.face * .9 || h < .1) continue;
    const val = Math.max(0, uncsOf(cs, dist(S, c, b, { cs, debts: debtsOf(S, co).map((x) => (x === D ? { ...x, rank: 50 } : x)) })) - now + (D.rank >= 40 ? h * .1 : 0));
    if (val > .05) add('insider', { title: `Recharacterising ${nameOf(S, c.owner)}’s ${D.name} as equity`, law: 'Sections 105 and 510(c): recharacterisation and equitable subordination', p: rrange(S, .3, .55), val, amt: h, debt: D.id, def: c.owner, defName: nameOf(S, c.owner) });
    break;
  }
  const pf = coRev(co) * rrange(S, .001, .006); if (pf > .2) add('pref', { title: `Payments to suppliers in the ninety days before the petition`, law: 'Section 547: preferences, less new value and ordinary-course defences', p: rrange(S, .25, .5), val: pf, amt: pf, defName: 'Assorted vendors' });
  c.challenge = { deadline: S.day + 55, items, filed: 0 };
}
const secHolder = (S, c) => { const t = secTop(S, c); return t ? sum(t.debts, (i) => heldBy(S, S.debts[i], 'P')) / t.claim : 0; };
const defends = (S, c, it) => (it.def ? mine(S, it.def) : (it.kind === 'lien' || it.kind === 'lmt') && secHolder(S, c) > .25);
const fairDeal = (it) => it.p * .75 + it.merit * .25;                                   // where rational parties meet
function investigate(S, c) { // committee counsel's report: file, or let it go
  if (!c.challenge) return; const list = c.challenge.items.filter((i) => i.st === 'open'), worth = list.filter((i) => i.merit * i.val > i.cost * 1.6);
  if (c.ucc?.player && list.length) letter(S, c, 'inv', {
    tag: 'inv', subj: `Committee report: what might be challenged at ${c.name}`,
    body: `${c.ucc.counsel} has finished reading.\n\n${list.map((i) => `${i.title}. Worth about ${money(i.val)} to unsecured creditors if it succeeds; counsel puts that at ${pct(i.merit, 0)}. ${i.law}.`).join('\n\n')}\n\nThe challenge period closes on ${fmtDate(S, pending(c, 'chal')?.day ?? S.day)}. Absent your view the committee will follow counsel’s.`,
    acts: worth.slice(0, 3).map((i) => ({ label: `Challenge: ${i.title.slice(0, 60)}`, act: { type: 'ch.challenge', case: c.id, item: i.id }, tone: 'good' })), exp: S.day + 6
  });
  at(S, c, c.ucc?.player ? 7 : 1, 'fileall', 'Committee decides what to litigate');
}
function fileItem(S, c, it) { // the complaint; a settlement window follows, then trial
  it.st = 'filed'; it.d = S.day; c.challenge.filed++; const co = S.cos[c.co]; cash(S, co.id, -it.cost, 'fee'); co.qx.fee += it.cost;
  wire(S, c, 'ch11_challenge', {}, { hl: `Committee sues at ${c.name}`, body: `${it.title}. The unsecured creditors put the claim at ${money(it.val)}; ${it.defName.toLowerCase().startsWith('the ') ? it.defName.toLowerCase() : it.defName} put it at nothing. ${cap1(it.law)}.`, imp: Math.max(1, impOf(c) - 1), tone: -1 });
  log(S, c, `Committee challenge filed: ${it.title}.`);
  at(S, c, rint(S, 18, 26), 'setl', `Settlement talks: ${KIND[it.kind]}`, it.id); at(S, c, rint(S, 58, 85) * c.court.judge.pace, 'lit', `Trial: ${KIND[it.kind]}`, it.id);
  if (defends(S, c, it)) {
    const x = sig(it.val * fairDeal(it) * 1.05, 3);
    letter(S, c, 'def' + it.id, {
      tag: 'def' + it.id, subj: `The ${c.name} committee is suing ${it.def ? 'you' : 'your lien group'}`,
      body: `${it.title}. ${it.law}. The committee values it at ${money(it.val)} and we would put their chances at ${pct(it.merit, 0)}.\n\nA settlement near ${money(x)} would probably be approved. ${it.def ? 'It would be paid in cash to the estate.' : 'It would come out of the first lien’s recovery, not your pocket directly.'} Or we can go to trial and find out.`,
      acts: [{ label: `Settle for ${money(x)}`, act: { type: 'ch.settle', case: c.id, item: it.id, amt: x } }, { label: 'Fight it', act: { type: 'ch.settle', case: c.id, item: it.id, amt: 0 }, tone: 'bad' }], exp: S.day + 18
    });
  }
}
const KIND = { lien: 'lien challenge', lmt: 'liability-management challenge', ft: 'fraudulent-transfer claim', insider: 'insider claim', pref: 'preference claims' };
function settleItem(S, c, it, amt) { // Rule 9019: above the lowest point in the range of reasonableness
  it.st = 'settled'; it.res = amt; collect(S, c, it, amt); shut(S, c, 'def' + it.id); c.deadlines = c.deadlines.filter((x) => x.arg !== it.id);
  wire(S, c, 'ch11_settle', {}, { hl: `${c.name} committee settles for ${money(amt)}`, body: `The ${KIND[it.kind]} is resolved with ${money(amt)} set aside for unsecured creditors. The court found it fair, equitable and the end of the matter.`, imp: Math.max(1, impOf(c) - 1) });
  log(S, c, `${cap1(KIND[it.kind])} settled: ${money(amt)} for unsecured creditors.`);
}
function collect(S, c, it, amt) {
  if (it.kind === 'lien' || it.kind === 'lmt' || (it.kind === 'insider' && S.debts[it.debt]?.rank < 40)) { c.pot = (c.pot || 0) + amt; return; } // a carve-out from collateral, not a cheque
  if (it.def && entity(S, it.def)) cash(S, it.def, -amt, isCo(S, it.def) ? 'other' : 'deal'); cash(S, c.co, amt, 'other'); c.av = (c.av || 0) + amt;
}
function tryItem(S, c, it) { // judgment
  const co = S.cos[c.co], won = chance(S, it.p); it.st = won ? 'won' : 'lost'; shut(S, c, 'def' + it.id);
  if (won) {
    if (it.kind === 'lien') co.unenc = Math.min(.7, (co.unenc ?? .08) + it.amt);
    else if (it.kind === 'lmt') { for (const D of debtsOf(S, co)) { if (D.kind === 'DIP') continue; if (D.rank >= 10 && D.rank < 20) D.rank = 20; if (D.silo) { D.silo = null; D.guar = null; if (D.rank < 20) D.rank = 20; } } for (const s of co.segs) s.silo = null; co.silos = {}; }
    else if (it.kind === 'insider') { const D = S.debts[it.debt]; if (D) D.rank = 50; }
    else { it.res = sig(it.amt * rrange(S, .6, 1), 4); collect(S, c, it, it.res); }
  }
  wire(S, c, 'ch11_ruling', {}, {
    hl: won ? `Court sides with ${c.name} committee` : `${c.name} committee loses its challenge`,
    body: won ? `${c.court.judge.name} ruled for the unsecured creditors on the ${KIND[it.kind]}${it.res ? `, awarding ${money(it.res)}` : ''}. The defendants are considering an appeal, a phrase that costs nothing.` : `${c.court.judge.name} found for the defendants on the ${KIND[it.kind]}. The committee’s lawyers will be paid for the attempt.`,
    imp: Math.max(1, impOf(c) - 1), tone: won ? 1 : -1
  });
  log(S, c, `${cap1(KIND[it.kind])}: ${won ? 'judgment for the committee' : 'judgment for the defendants'}.`);
  if (defends(S, c, it) || c.ucc?.player) letter(S, c, null, {
    subj: `Judgment: ${c.name} ${KIND[it.kind]}`,
    body: won ? `The committee won.${it.res ? ` ${money(it.res)} goes to the estate.` : ' The liens or ranks concerned have been corrected, which is the court’s word for it.'}` : 'The committee lost. The estate has paid for the experience.',
    pause: false
  });
}

// ---------- the docket: one handler per event ----------
const EV = {
  dip(S, c) {
    shut(S, c, 'dip'); const can = (o) => S.ents[o.by]?.kind === 'credit' || avail(S, o.by) >= o.amt - 1e-6, l = c.offers.filter(can).sort((a, b) => dipScore(S, c, a) - dipScore(S, c, b)), o = l.find((x) => x.id === c.pick) || l[0];
    if (c.stage === 'first') c.stage = 'case'; if (!(c.need > 0) || !o) { log(S, c, c.need > 0 ? 'No DIP lender appeared. The company will run on its own cash, for as long as it has any.' : 'The company will use its lenders’ cash collateral by consent. No DIP loan is needed.'); return; }
    fundDip(S, c, o);
    if (mine(S, o.by)) letter(S, c, 'dipwon', {
      subj: `Your DIP loan to ${c.name} is approved`,
      body: `${money(c.dip.amt)} is funded at S+${Math.round(c.dip.spread * 1e4)}${c.dip.roll ? `, with ${money(c.dip.roll)} of your prepetition loans rolled up behind it` : ''}. ${c.dip.notes.length ? `The judge made changes: ${c.dip.notes.join('; ')}.` : 'The judge made no changes, which suggests you could have asked for more.'} A plan or sale motion is due by ${fmtDate(S, c.dip.mile)}; if it is late, the remedy is yours.`,
      pause: false
    });
  },
  ucc: (S, c) => formCommittee(S, c),
  inv: (S, c) => investigate(S, c),
  fileall(S, c) { shut(S, c, 'inv'); for (const i of c.challenge.items) if (i.st === 'open' && !i.held && i.merit * i.val > i.cost * 1.6) fileItem(S, c, i); },
  chal(S, c) { for (const i of c.challenge?.items || []) if (i.st === 'open') i.st = 'lapsed'; log(S, c, 'Challenge period closes. Remaining liens and releases are now beyond argument.'); },
  setl(S, c, id) { const i = c.challenge?.items.find((x) => x.id === id); if (i?.st === 'filed' && !defends(S, c, i) && !c.ucc?.player && chance(S, .72)) settleItem(S, c, i, sig(i.val * clamp(fairDeal(i) * rrange(S, .8, 1.15), .05, .9), 3)); },
  lit(S, c, id) { const i = c.challenge?.items.find((x) => x.id === id); if (i?.st === 'filed') tryItem(S, c, i); },
  excl(S, c) { // section 1121: 120 days, extendable for cause, never beyond eighteen months
    if (c.excl.ended) return; if (['plan', 'vote', 'sale'].includes(c.stage)) return at(S, c, 40, 'excl', 'Exclusivity ends');
    if (c.excl.ext < 4 && !c.fails && chance(S, .92 - c.excl.ext * .12)) { c.excl.ext++; c.excl.end = S.day + 65; at(S, c, 65, 'excl', 'Exclusivity ends'); log(S, c, `Exclusivity extended to ${fmtDate(S, c.excl.end)} for cause. The cause was that the debtor asked.`); return; } endExclusivity(S, c, 'It was allowed to lapse.');
  },
  mile(S, c) { // the lender's milestone
    if (['plan', 'vote', 'confirm', 'sale'].includes(c.stage) || !c.dip) return; const you = Object.keys(c.dip.lenders).some((k) => mine(S, k));
    if (you) {
      at(S, c, 8, 'mile2', 'DIP default remedies');
      letter(S, c, 'mile', {
        tag: 'mile', subj: `${c.name} has missed your DIP milestone`,
        body: `There is no plan and no sale motion on file. You may waive the default for a fee of ${money(c.dip.amt * .01)}, or enforce it and require a sale of the company. If you say nothing the court will assume you are a reasonable person and extend it for nothing.`,
        acts: [{ label: 'Extend, for a 1% fee', act: { type: 'ch.extend', case: c.id, yes: true }, tone: 'good' }, { label: 'Enforce: send it to auction', act: { type: 'ch.extend', case: c.id, yes: false }, tone: 'bad' }], exp: S.day + 8
      });
      return;
    }
    if (c.owner !== 'P' && chance(S, .3)) { log(S, c, `Milestone missed. ${c.dip.name} require a sale process.`); startSale(S, c, 'the DIP lenders lost patience'); } else { const f = c.dip.amt * .005; feeToDip(S, c, f); log(S, c, `Milestone extended for a fee of ${money(f)}.`); }
  },
  mile2(S, c) { shut(S, c, 'mile'); },
  path(S, c) { choosePath(S, c); },
  plan(S, c) {
    if (c.stage === 'sale' || c.stage === 'confirm') return; shut(S, c, 'path'); const late = c.fails > 0, junior = late && c.excl.ended && c.owner !== 'P' && chance(S, .4);
    valueTrial(S, c); if (c.draft) { const p = normPlan(S, c, c.draft).plan; c.draft = null; if (p) return filePlan(S, c, p, 'debtor'); }
    const by = junior ? 'ucc' : 'debtor', o = junior ? { tip: false } : late ? { tipSize: .035 } : {}, basis = late ? 'court' : 'plan'; filePlan(S, c, Object.assign(planTemplate(S, c, 'debtor', { ...o, ev: viewEV(S, c, basis) }), { auto: o, basis }), by);
  },
  vote(S, c) { openVote(S, c); },
  count(S, c) { countVotes(S, c); },
  eff(S, c) { emerge(S, c); },
  stalk: (S, c) => nameStalk(S, c),
  auction: (S, c) => runAuction(S, c),
  close: (S, c) => closeSale(S, c),
  liq: (S, c) => liquidate(S, c),
};
function feeToDip(S, c, f) { const D = S.debts[c.dip.id]; if (!D) return; cash(S, c.co, -f, 'fee'); S.cos[c.co].qx.fee += f; payHolders(S, D, f); }
function endExclusivity(S, c, why) {
  c.excl.ended = true; strike(c, 'excl'); log(S, c, `Exclusivity is over. ${why} Any party in interest may file a plan.`); wire(S, c, 'ch11_excl', {}, { hl: `${c.name} loses the exclusive right to propose a plan`, body: 'Creditors may now file their own. Several had one ready.', imp: Math.max(1, impOf(c) - 1) });
  const x = stakeOf(S, c);
  if (x.face > .05 * c.D0 && x.owner === false) letter(S, c, 'excl', {
    subj: `You may now propose a plan for ${c.name}`,
    body: `Exclusivity has ended and you hold ${money(x.face)} of claims. A competing plan needs one impaired class to accept it, and a judge to prefer it. We have a draft that gives each class what the law says and not much more.`,
    acts: [{ label: 'File the standard plan in your name', act: { type: 'ch.plan', case: c.id } }], exp: S.day + 25, pause: false
  });
}
function choosePath(S, c) {
  shut(S, c, 'path'); const co = S.cos[c.co]; if (['sale', 'confirm', 'vote', 'plan'].includes(c.stage)) return;
  if (c.owner === 'P' && !c.want && !c.sent.path) { // the debtor's one real decision, with a default
    at(S, c, 8, 'path', 'Debtor to choose between a plan and a sale'); const V = viewEV(S, c, 'debtor'), pv = previewPlan(S, c.id, planTemplate(S, c, 'debtor')), nv = sig(.12 * V, 3);
    letter(S, c, 'path', {
      tag: 'path', subj: `${c.name}: plan, sale or surrender`,
      body: `The value question has to be answered. On our number, ${money(V)}, value breaks in ${pv.classes.find((k) => k.key === pv.fulcrum)?.name.toLowerCase() || 'the equity'}, and a standard plan would ${pv.confirmable ? `probably be confirmed (${pct(pv.odds, 0)})` : 'meet objections'}.\n\nYou can propose that plan and lose the shares; put in about ${money(nv)} of new money and keep some, subject to a market test; or sell the business and let the waterfall decide. Without instructions we file the plan on ${fmtDate(S, S.day + 8)}. The plan screen will let you draft your own.`,
      acts: [{ label: 'File the standard plan', act: { type: 'ch.convert', case: c.id, to: 'plan' } }, { label: `New-value plan: contribute ${money(nv)}`, act: { type: 'ch.plan', case: c.id, template: 'equity' }, tone: 'good' }, { label: 'Run a section 363 sale', act: { type: 'ch.convert', case: c.id, to: '363' } }, { label: 'Convert to chapter 7', act: { type: 'ch.convert', case: c.id, to: '7' }, tone: 'bad' }],
      exp: S.day + 8
    });
    return;
  }
  // Chapter 7 is for businesses worth little more running than broken up. Everyone else tries a plan first, then an auction.
  const e = trueEbitda(co), q = sum(co.segs, (s) => s.q * s.rev) / coRev(co), g = liquidationValue(S, co) / Math.max(base(S, c), 1e-6), doom = clamp((.06 + (e <= 0 ? .45 : 0) + (co.small ? .05 : 0) + (q < .3 ? .07 : 0) + clamp((g - .42) * .9, 0, .25) + (S.mac.cr > 1.8 ? .04 : 0) + (c.fails ? .05 : 0)) * (c.D0 > 400 ? .6 : 1), .02, .8);
  const want = c.want || (c.owner === 'P' ? 'plan' : null) || (chance(S, doom) ? '7' : c.fails > 1 || chance(S, .2) ? '363' : 'plan');
  if (want === '7') toSeven(S, c, `${e <= 0 ? 'The business loses money before anyone is paid interest' : g > .45 ? 'The business is worth little more alive than in pieces' : 'No plan has a sponsor and no sale has a buyer'}. Conversion to chapter 7 is ordered.`);
  else if (want === '363') startSale(S, c, 'the company chose a sale'); else at(S, c, 1, 'plan', 'Plan and disclosure statement due');
}
function valueTrial(S, c) { // the experts exchange reports: same business, different businesses
  if (c.valuation && c.fails === 0) return; const b = base(S, c); if (!c.valuation) c.valuation = { d: S.day, kd: sig(rrange(S, .90, 1.0), 3), ku: sig(rrange(S, 1.12, 1.38), 3), kc: null };
  const v = c.valuation; v.base = b; v.debtor = b * v.kd; v.ucc = b * v.ku; v.court = v.kc ? b * v.kc : null; if (!c.fails) log(S, c, `Valuation reports exchanged. The debtor says ${money(v.debtor)}; the committee says ${money(v.ucc)}. Both experts were very sure.`);
}
function filePlan(S, c, p, by, as = null) {
  p.id = String.fromCharCode(65 + (c.planN = (c.planN || 0) + 1) - 1); p.by = by; p.as = as; p.d = S.day; c.plans = by === 'debtor' ? [p, ...c.plans.filter((x) => x.by !== 'debtor' && x.live)] : [...c.plans.filter((x) => x.by !== by && x.live), p]; p.live = true;
  const cs = classesOf(S, c), om = ownersOf(S, c, p, cs, evalPlan(S, c, p, p.ev, cs)), top = Object.keys(om).filter((k) => k !== 'PUB' && k !== 'MIP').sort((a, b) => om[b] - om[a])[0], conv = sum(cs, (k) => (k.debts.length && p.tr[k.key]?.eq > 0 ? k.claim - p.tr[k.key].cash - p.tr[k.key].debt : 0));
  wire(S, c, 'ch11_plan', { who: top ? nameOf(S, top) : 'The senior lenders', amt: money(conv) }); log(S, c, `Plan ${p.id} filed by ${by === 'debtor' ? 'the debtor' : by === 'ucc' ? 'junior creditors' : nameOf(S, as || by)} at a plan value of ${money(p.ev)}.`);
  if (c.stage === 'plan' && (pending(c, 'vote')?.day ?? 0) >= S.day + 8) return;
  if (c.stage !== 'vote') {
    c.stage = 'plan'; const pc = c.court.judge.pace; at(S, c, (c.fails ? 14 : 27) * pc, 'vote', 'Disclosure statement hearing'); strike(c, 'path', 'plan', 'mile', 'mile2');
  } else { const d = pending(c, 'count'); if (d && d.day < S.day + 14) at(S, c, 14, 'count', 'Voting deadline and confirmation hearing'); }
}
function openVote(S, c) {
  if (!c.plans.length) return at(S, c, 1, 'plan', 'Plan and disclosure statement due'); c.stage = 'vote';
  c.plans = c.plans.map((p) => (p.auto && Math.abs(viewEV(S, c, p.basis) / p.ev - 1) > .02 ? { ...planTemplate(S, c, p.basis === 'ucc' ? 'ucc' : 'debtor', { ...p.auto, ev: viewEV(S, c, p.basis) }), id: p.id, by: p.by, as: p.as, d: p.d, live: true, auto: p.auto, basis: p.basis } : p));    // counsel's drafts are conformed to current value before they go out
  log(S, c, 'Disclosure statement approved as containing adequate information. Ballots are out.'); at(S, c, rint(S, 20, 26) * c.court.judge.pace, 'count', 'Voting deadline and confirmation hearing');
  if (c.excl.ended && !c.plans.some((p) => p.by !== 'debtor') && chance(S, c.owner === 'P' ? .45 : .2)) filePlan(S, c, Object.assign(planTemplate(S, c, 'ucc'), { auto: {}, basis: 'ucc' }), 'ucc');
  ballots(S, c);
}
function ballots(S, c, round = '') {
  const x = stakeOf(S, c), cs = classesOf(S, c); if (!Object.keys(x.claims).length) return;
  for (const p of c.plans) {
    const ev = evalPlan(S, c, p, p.ev, cs), l = cs.filter((k) => x.claims[k.key] && impaired(k, p.tr[k.key])); if (!l.length) continue; const k = l.sort((a, b) => x.claims[b.key] - x.claims[a.key])[0], ent = dist(S, c, viewEV(S, c), { cs }), z = ev.cls[k.key], acts = [];
    for (const q of l.slice(0, 2)) acts.push({ label: `${l.length > 1 ? q.name + ': a' : 'A'}ccept`, act: { type: 'ch.vote', case: c.id, plan: p.id, cls: q.key, yes: true }, tone: 'good' }, { label: `${l.length > 1 ? q.name + ': r' : 'R'}eject`, act: { type: 'ch.vote', case: c.id, plan: p.id, cls: q.key, yes: false }, tone: 'bad' });
    if (p.rights && x.claims[p.rights.to]) acts.push({ label: 'Take up your share of the rights offering', act: { type: 'ch.rights', case: c.id, yes: true } });
    letter(S, c, 'vote' + p.id + round, {
      tag: 'vote', subj: `Your ballot on the ${c.name} plan`,
      body: `${p.by === 'debtor' ? 'The debtor' : p.by === 'ucc' ? 'The junior creditors' : nameOf(S, p.as || p.by)} offers ${k.name.toLowerCase()} the following: ${describe(k, p.tr[k.key], ev, p).toLowerCase()}. On the plan’s own value that is ${cents(z.rec)} cents. On our guess at the court’s value the class is entitled to ${cents(ent[k.key] / k.claim)}.\n\nYou hold ${money(x.claims[k.key])} of the ${money(k.claim)} class. A third in amount blocks it. Ballots are counted on ${fmtDate(S, pending(c, 'count')?.day ?? S.day)}; silence is not a vote.`,
      acts, exp: pending(c, 'count')?.day ?? null
    });
  }
}
function countVotes(S, c) {
  shut(S, c, 'vote'); valueTrial(S, c); const v = c.valuation; if (!v.kc) v.kc = sig(clamp(courtK(c) * (1 + .03 * rndn(S)), v.kd * .97, v.ku * 1.02), 4); v.court = base(S, c) * v.kc; const V = v.court, cs = classesOf(S, c);
  const res = c.plans.map((p0) => { const p = newValueTest(S, c, p0, V, cs), votes = poll(S, c, p, cs, S), q = springTrap(p, votes), t = planTests(S, c, q, V, votes, cs); return { p: q, votes, t, like: sum(cs, (k) => votes[k.key]?.yesA || 0) }; });
  for (const r of res) r.p.result = { ok: r.t.ok, issues: r.t.issues.slice(0, 6), votes: Object.fromEntries(Object.entries(r.votes).map(([k, x]) => [k, { deemed: x.deemed, accept: x.accept, pA: sig(x.pA, 3), pN: sig(x.pN, 3) }])) };
  c.plans = res.map((r) => r.p); const win = res.filter((r) => r.t.ok).sort((a, b) => b.like - a.like || (a.p.by === 'debtor' ? -1 : 1))[0], judge = c.court.judge.name; log(S, c, `The court values the business at ${money(V)}.`);
  if (win) {
    c.plan = win.p; c.stage = 'confirm'; const cram = win.t.dissent.filter((k) => k !== 'EQ'), dis = cs.filter((k) => cram.includes(k.key)).map((k) => k.name.toLowerCase()); c.cram = cram; strike(c, 'excl', 'chal', 'setl', 'lit', 'mile', 'mile2', 'fileall', 'inv');
    for (const i of c.challenge?.items || []) if (i.st === 'open' || i.st === 'filed') i.st = 'released'; at(S, c, rint(S, 6, 11), 'eff', 'Effective date');
    const who = win.p.rights?.backstop ? nameOf(S, win.p.rights.backstop) : nameOf(S, topOwner(S, c, win.p, cs)); if (cram.length) wire(S, c, 'ch11_cramdown', { who });
    else wire(S, c, 'ch11_confirm', {}, { hl: `${c.name} plan confirmed`, body: `Every class entitled to vote said yes. ${judge} thanked the parties and looked for the catch.`, tone: 1 });
    log(S, c, cram.length ? `Plan ${win.p.id} confirmed over the dissent of ${dis.join(' and ')}.` : `Plan ${win.p.id} confirmed by consent.`); return;
  }
  const d = res.find((r) => r.p.auto && !r.t.issues.some((x) => !['short', 'over', 'discrim', 'apr'].includes(x.code))); // only the arithmetic is wrong, and now everyone knows the number
  if (d && !c.tries.amend) {
    c.tries.amend = 1; const p = d.p; c.plans = [{ ...planTemplate(S, c, 'debtor', { ...p.auto, ev: V }), id: p.id, by: p.by, as: p.as, d: S.day, live: true, auto: p.auto, basis: 'court' }];
    log(S, c, `Plan ${p.id} is amended on the record to the court’s number and goes back out for an expedited vote.`); at(S, c, 13, 'count', 'Re-solicitation deadline and continued hearing'); return ballots(S, c, 'r');
  }
  c.fails++; c.stage = 'case'; const why = res[0]?.t.issues[0]?.t || 'There was no plan to confirm.'; for (const p of c.plans) p.live = false; wire(S, c, 'ch11_denied', {}, { hl: `Judge declines to confirm ${c.name} plan`, body: `${judge} found the plan wanting. ${why}`, tone: -1 }); log(S, c, `Confirmation denied. ${why}`);
  if (!c.excl.ended && chance(S, .55)) endExclusivity(S, c, 'The judge had seen enough of the debtor’s work.');
  if (c.fails >= 3) { startSale(S, c, 'three plans failed'); return; } if (c.fails === 2 && c.owner !== 'P') return choosePath(S, c); at(S, c, 25, 'plan', 'Amended plan due');
  if (c.owner === 'P') letter(S, c, 'deny' + c.fails, {
    tag: 'path', subj: `The ${c.name} plan was not confirmed`,
    body: `${why}\n\nWe can file an amended plan built on the court’s own valuation of ${money(V)}, or you can call an auction. The amended plan goes in on ${fmtDate(S, S.day + 25)} unless you say otherwise.`,
    acts: [{ label: 'Amend at the court’s number', act: { type: 'ch.convert', case: c.id, to: 'plan' }, tone: 'good' }, { label: 'Amend, with new money from you', act: { type: 'ch.plan', case: c.id, template: 'equity' } }, { label: 'Sell the business instead', act: { type: 'ch.convert', case: c.id, to: '363' } }],
    exp: S.day + 24
  });
}
const topOwner = (S, c, p, cs) => { const om = ownersOf(S, c, p, cs, evalPlan(S, c, p, p.ev, cs)); return Object.keys(om).filter((k) => k !== 'MIP').sort((a, b) => (b !== 'PUB') - (a !== 'PUB') || om[b] - om[a])[0] || 'PUB'; };
function newValueTest(S, c, p, V, cs) { // the market test after LaSalle: same stake, open to anyone, so if it is cheap somebody notices
  if (!p.nv?.test || p.nv.share) return p; const ev = evalPlan(S, c, p, V, cs), cheap = ev.nvGain / p.nv.amt; if (cheap < .08 || !chance(S, clamp(cheap * 2, .1, .85))) return p;
  const f = pick(S, Object.values(S.ents).filter((e) => e.kind === 'credit' && e.fk === 'distressed')), bid = sig(p.nv.amt * (1 + clamp(cheap * .7, .04, .35)), 4), was = p.nv.by, holds = (p.nv.max || 0) >= bid && avail(S, was) >= bid, q = JSON.parse(JSON.stringify(p));
  q.nv = { ...p.nv, by: holds ? was : f.id, amt: bid, share: ev.nv }; log(S, c, `New-value stake exposed to the market. ${f.name} went to ${money(bid)}; ${holds ? `${nameOf(S, was)} matched it and kept the shares` : `${nameOf(S, was)} did not follow`}.`);
  if (mine(S, was)) letter(S, c, null, {
    subj: holds ? `You kept your stake in ${c.name}, at a price` : `You were outbid for ${c.name}`, pause: false,
    body: holds ? `The market test found a market. ${f.name} bid ${money(bid)} for the shares and we matched it, inside the limit you gave us. The judge is satisfied that the price is real, which was the point.` : `The market test worked, which is the trouble with market tests. ${f.name} will put in ${money(bid)} and take the shares you had reserved for yourself.`
  });
  return q;
}

// ---------- extinguishing the old, issuing the new ----------
function cancelClass(S, c, k, value, each) { // pays one class pro rata by claim and extinguishes its debt at the recovery actually received
  const r = k.claim > 0 ? value / k.claim : 0;
  for (const i of k.debts) { const D = S.debts[i]; if (!D) continue; for (const h of Object.keys(D.holders)) { const f = D.holders[h]; each(h, f / k.claim); moveDebt(S, h, null, D, f, r); } D.face = 0; removeDebt(S, D); }
  if (k.other) each(null, k.other / k.claim);
}
function cancelEquity(S, co, value, kind = 'cancelled') { // the old common goes, at whatever it recovered per share
  const p = Math.max(0, value) / co.shares; H.onDelist?.(S, co, { kind, px: p }); S.orders = S.orders.filter((o) => o.co !== co.id);
  if (p > 0) { for (const k of Object.keys(co.holders)) moveShares(S, k, co, -co.holders[k], p); for (const k in S.ents) { const x = S.ents[k].port.eq[co.id]; if (x?.q < 0) { cash(S, k, x.q * p, 'trade'); moveShares(S, k, co, -x.q, p); } } }
  wipeEquity(S, co);
}
const yr = (S, d) => +S.start.slice(0, 4) + Math.floor(d / 260);
function newLoan(S, co, name, amt, cpn, T, holders) { // exit documents close the doors the last deal used
  const mat = S.day + Math.round(T * 260);
  return addDebt(S, co, { kind: 'TL', name: `${name} due ${yr(S, mat)}`, rank: 20, face: amt, fix: false, cpn, mat, amort: .01, callDay: S.day + 130, callPrem: .01, docs: genDocs(S, co, 'TL', { antiSub: true, jc: true, chewy: true, prs: 'aff', buy: 'dutch' }), holders, px: 1 });
}
const lend = (S, holders) => { for (const k in holders) if (entity(S, k)) cash(S, k, -holders[k], catFor(S, k)); };  // lenders wire the money; the caller credits whoever receives it
function issueNew(S, co, N, alloc, px) { // alloc: fraction by entity; whatever is not allocated is public float
  co.shares = N; for (const k in alloc) { if (k === 'PUB' || k === 'MIP' || !entity(S, k) || !(alloc[k] > 1e-9)) continue; const q = alloc[k] * N; moveShares(S, k, co, q, px); }
}
function freshStart(S, c, lev, ride) { // section 1141, and what the consultants call a new beginning
  const co = S.cos[c.co], codi = Math.max(0, c.D0 - totalDebt(S, co)), e = Math.max(trueEbitda(co), 0), I = IND[co.ind];
  co.otherL = ride; co.nol = Math.max(co.nol * .2, (co.nol - .5 * codi) * .6);            // attribute reduction under 108(b), then a section 382 haircut
  Object.assign(co, { dis: null, deal: null, liq: 3, flow: 0, sent: clamp(co.sent * .4, -.2, .15), hid: 0, div: 0, relist: S.day, unenc: rrange(S, .04, .1), lmt: [], legalFT: [], boardBy: null, ctrl: null, lmtTry: S.day, silos: {} });
  if (['lbo', 'zombie', 'family', 'activist'].includes(co.tag)) co.tag = null; Object.assign(co.mg, { lev: clamp(Math.min(co.mg.lev, lev * 1.1, I.lev), .3, 5), bb: Math.min(co.mg.bb, .2), manual: false, auto: true });
  for (const s of co.segs) { s.silo = null; s.q = clamp(s.q + .05, .05, .95); s.g += .01; }                    // rejected leases, closed sites, one fewer headquarters
  if (chance(S, .5)) { const was = co.ceo.name; co.ceo = newCeo(S); news(S, 'ceo_in', { co: co.name, ceo: co.ceo.name }, { cos: [co.id], imp: 1 }); log(S, c, `${co.ceo.name} replaces ${was} as chief executive.`); }
  const commit = sig(Math.max(e * .6, coRev(co) * .04), 3), mat = S.day + 1170, docs = genDocs(S, co, 'RCF', { antiSub: true, jc: true, cov: { max: sig(Math.max(lev * 1.4 + .5, 3.5), 2), spring: false } });
  addDebt(S, co, { kind: 'RCF', name: `Exit Revolver due ${yr(S, mat)}`, rank: 20, commit, fix: false, cpn: .035, mat, docs, lenders: assignLenders(S, 'RCF', commit) });
}
function relist(S, co, status) {
  co.status = status; const k = capital(S, co); co.px = co.p0 = Math.max(.01, equityValue(k.V, k.D, k.vol) / co.shares); co.adv = Math.max(1e-4, publicFloat(co) * .006); settleNew(S, co);
  refreshControl(S, co); for (const id of S.order) if (S.cos[id].holders[co.id]) refreshControl(S, S.cos[id]);
}
const label = (S, k) => (k === 'MIP' ? 'Management incentive plan' : nameOf(S, k));
// The effective date. `sale` is a credit bid dressed as a plan: the lenders take the equity, cash claims are paid, nobody votes.
function emerge(S, c, sale = null) {
  const co = S.cos[c.co], p = sale || c.plan, cs = classesOf(S, c), mc = minCash(co), ev0 = evalPlan(S, c, p, p.ev, cs); let ev = ev0;
  if (ev.keep < mc) { // cash has burned since the hearing: upsize the exit loan, if anyone will
    const x = mc * 1.5 - ev.keep; if ((ev.D + x) / Math.max(base(S, c), 1e-6) > .85) { c.fails++; log(S, c, 'The exit lenders looked at the cash and withdrew. The plan cannot go effective.'); c.stage = 'case'; return startSale(S, c, 'the exit financing fell away'); }
    p.exit.amt += x; ev = evalPlan(S, c, p, p.ev, cs);
  }
  const fund = Object.values(S.ents).find((e) => e.fk === 'distressed');
  if (p.nv && avail(S, p.nv.by) < p.nv.amt) { log(S, c, `${nameOf(S, p.nv.by)} did not have the ${money(p.nv.amt)}. New value has to be new, and also value. ${fund.name} took the stake.`); p.nv.by = fund.id; }
  let subs = {}; if (p.rights) { subs = subscribers(S, c, p, cs); if (Object.keys(subs).some((k) => mine(S, k) && avail(S, k) < p.rights.amt * subs[k])) { c.rightsYes = false; if (mine(S, p.rights.backstop || 'ST')) p.rights.backstop = fund.id; subs = subscribers(S, c, p, cs); } }
  const you = stakeOf(S, c), own = ownersOf(S, c, p, cs, ev), D0 = totalDebt(S, co), N = sig(Math.max(1, ev.E / rrange(S, 11, 27)), 4), ppx = Math.max(ev.eqVal, 1e-6) / N, rec = [], war = {}, tb = {}; let ride = rideOf(c, co);
  if (p.exit.amt > 1e-6) { const h = assignLenders(S, 'TL', p.exit.amt); newLoan(S, co, 'Exit Term Loan', p.exit.amt, p.exit.cpn, p.exit.T, h); lend(S, h); cash(S, co.id, p.exit.amt, 'debt'); }
  if (p.nv) { cash(S, p.nv.by, -p.nv.amt, catFor(S, p.nv.by)); cash(S, co.id, p.nv.amt, 'eqiss'); }
  if (p.rights) { for (const k in subs) if (entity(S, k)) cash(S, k, -p.rights.amt * subs[k], catFor(S, k)); cash(S, co.id, p.rights.amt, 'eqiss'); }
  for (const D of debtsOf(S, co)) if (D.kind === 'DIP') reduceDebt(S, D, D.face, 1); const succ = succFee(c); cash(S, co.id, -succ, 'fee'); c.fees += succ;
  for (const k of cs) {
    if (k.key === 'DIP' || k.key === 'EQ') continue; const t = p.tr[k.key], z = ev.cls[k.key]; rec.push({ key: k.key, n: k.n, name: k.name, claim: k.claim, rec: z.rec, value: z.value, parts: z.parts });
    if (t.rein) { ride += k.other; for (const i of k.debts) if (S.debts[i].kind === 'RCF') S.debts[i].commit = S.debts[i].face; continue; }
    if (t.cash > 0) cash(S, co.id, -t.cash, 'debt');
    cancelClass(S, c, k, z.value, (h, w) => { const e = h && entity(S, h), to = e ? h : 'ST', sh = e ? h : 'PUB'; if (e && t.cash > 0) cash(S, h, t.cash * w, catFor(S, h)); if (t.debt > 0) tb[to] = (tb[to] || 0) + t.debt * w; if (t.war > 0) war[sh] = (war[sh] || 0) + t.war * w; });
  }
  const T = sum(Object.values(tb)); if (T > 1e-6) newLoan(S, co, 'Takeback Term Loan', T, p.tb.cpn, p.tb.T, tb);
  const eqV = ev.cls.EQ.value; rec.push({ key: 'EQ', n: cs.length, name: 'Existing equity interests', claim: 0, rec: null, value: eqV });
  cancelEquity(S, co, eqV); issueNew(S, co, N, own, ppx); freshStart(S, c, ev.D / Math.max(estEbitda(co), 1e-6), ride); relist(S, co, 'public');
  if (Object.keys(war).length) c.warrants = Object.keys(war).map((k) => ({ by: k, q: war[k] * N, k: sig(p.war.k * ppx, 4), exp: S.day + Math.round(p.war.T * 260) }));
  const list = Object.keys(own).sort((a, b) => own[b] - own[a]).map((k) => ({ id: k, name: label(S, k), pct: own[k] })), top = list.find((x) => x.id !== 'PUB' && x.id !== 'MIP')?.name || 'the former creditors', D1 = totalDebt(S, co);
  if (sale) wire(S, c, 'ch11_sale363', { who: sale.name, amt: money(sale.amt) }); else wire(S, c, 'ch11_exit', { who: top, amt: money(Math.max(0, D0 - D1)) });
  log(S, c, `${sale ? 'Credit bid closes' : 'Plan effective'}. Debt falls from ${money(D0)} to ${money(D1)}; new shares open at ${fpx(co.px)}.`);
  finish(S, c, sale ? 'sold' : 'emerged', { d: S.day, ev: p.ev, rec, own: list, debt: D1, lev: D1 / Math.max(estEbitda(co), 1e-6), px: co.px, shares: N, by: sale ? sale.name : top, price: sale?.amt ?? null }, you);
}
function finish(S, c, outcome, result, you) {
  c.outcome = outcome; c.result = result; c.stage = 'closed'; c.d1 = S.day; c.deadlines = []; c.next = null; shut(S, c); c.offers = []; c.plans = c.plan ? [c.plan] : []; if (c.sale) delete c.sale.res; if (S.flags.ucc) delete S.flags.ucc[c.co];
  if (you?.any) {
    const co = S.cos[c.co], q = pos(S, 'P', c.co), say = [outcome === 'emerged' ? 'The plan is effective.' : outcome === 'sold' ? `The sale to ${result.by} has closed at ${money(result.price)}.` : 'The estate has been liquidated.'];
    for (const x of result.rec) if (you.claims[x.key]) say.push(`${x.name} recovered ${cents(x.rec)} cents.`); if (you.dip > 0) say.push(`Your ${money(you.dip)} of DIP loans ${outcome === 'emerged' ? 'was repaid in cash' : 'was paid first, as far as the money went'}.`);
    if (you.eq > 0) say.push(result.rec.some((x) => x.key === 'EQ' && x.value > 0) ? 'The old shares recovered something, which is rare enough to frame.' : 'The old shares were cancelled. They had been cheap for a reason.');
    if (q > 0 && co.status !== 'dead') say.push(`You now own ${pct(q / co.shares)} of the reorganised company${co.ctrl === 'P' ? ' and control it. The liabilities went to other people and the building stayed' : ''}.`);
    letter(S, c, null, { subj: `${c.name}: how it ended`, pause: false, body: say.join(' ') });
  }
  const done = S.cases.filter((x) => x.outcome && !x.warrants); if (done.length > 90) { const drop = new Set(done.slice(0, done.length - 90).map((x) => x.id)); S.cases = S.cases.filter((x) => !drop.has(x.id)); }
}

// ---------- section 363 ----------
const topClaim = (S, c) => secTop(S, c)?.claim || 0;
const cashDue = (S, c) => (classesOf(S, c).find((k) => k.key === 'DIP')?.claim || 0) + succFee(c) + (c.pot || 0); // what a credit bidder must still find in real money
const floorBid = (S, c) => { const s = c.sale; return s?.cur ? s.cur.amt + Math.max(.1, .01 * s.cur.amt) + (s.cur.stalk ? s.fee : 0) : liquidationValue(S, S.cos[c.co]) * 1.02; }; // the first overbid must also cover the break-up fee
const acqDebt = (S, co, amt) => Math.max(0, Math.min(.45 * amt, 3.5 * estEbitda(co)));             // what lenders will advance a buyer against the business
const newSale = (S) => ({ d0: S.day, stalk: null, fee: 0, cur: null, round: 0, res: null, win: null, last: null });
function startSale(S, c, why) {
  if (c.stage === 'sale' || c.stage === 'confirm') return; c.stage = 'sale'; c.sale = newSale(S); c.plans = []; c.plan = null; shut(S, c, 'path'); shut(S, c, 'vote'); shut(S, c, 'mile'); strike(c, 'plan', 'vote', 'count', 'path', 'mile', 'mile2');
  log(S, c, `Sale process begins: ${why}.`); at(S, c, 8, 'stalk', 'Stalking horse and bid procedures'); at(S, c, rint(S, 40, 50) * c.court.judge.pace, 'auction', 'Auction');
}
const loanFor = (B, amt) => (B.rat <= 9 ? { kind: 'NOTE', rank: 40, fix: true, amt, T: 8 } : { kind: 'TL', rank: 20, fix: false, amt, T: 7 });
const canPay = (S, B, amt) => { const short = amt + minCash(B) * 2.5 - B.cash; return short <= 0 || quoteDebt(S, B, loanFor(B, short)).ok; };
function suitors(S, c) { // who turns up, and the most each would pay. Reservation prices are not for display.
  const co = S.cos[c.co], b = base(S, c), heat = clamp(1.03 - .07 * (S.mac.cr - 1), .78, 1.06), out = [], q = sum(co.segs, (s) => s.q * s.rev) / coRev(co), draw = clamp(.40 + .5 * q + (trueEbitda(co) > 0 ? .1 : -.25), .1, .95), top = secTop(S, c), L = liquidationValue(S, co), due = cashDue(S, c);
  const strat = S.order.map((i) => S.cos[i]).filter((x) => x.status === 'public' && x.ctrl !== 'P' && !x.deal && !x.dis && x.h < .03 && x.px * x.shares > b * 1.2 && x.segs.some((s) => s.ind === co.ind)).sort((x, y) => x.px * x.shares - y.px * y.shares);
  for (const x of strat.slice(0, 8)) { if (out.length >= 3 || !chance(S, draw * .45)) continue; if (deals.antitrustRisk?.(S, x.id, co.id)?.level === 'high') continue; const max = b * heat * rrange(S, .84, 1.12); if (max > L && canPay(S, x, max)) out.push({ by: x.id, name: x.name, kind: 'cash', max, debt: 0 }); }
  for (const id in S.ents) {
    const r = S.ents[id]; if (r.kind !== 'raider' || !chance(S, draw * (r.likes?.includes(co.ind) ? .5 : .16))) continue; const max = b * heat * rrange(S, .72, .98), debt = acqDebt(S, co, max) / max; if (max > L && avail(S, id) * .8 > max * (1 - debt)) out.push({ by: id, name: r.name, kind: 'cash', max, debt });
  }
  if (chance(S, draw * .75)) { const max = b * heat * rrange(S, .70, .96); if (max > L) out.push({ by: 'SPN', name: pick(S, SPONSORS), kind: 'cash', max, debt: .45 }); }
  if (top && secHolder(S, c) <= .5 && due < .55 * b) { const max = Math.min(top.claim + due, b * rrange(S, .80, .93)); if (max > L && chance(S, .55 + .35 * clamp(top.claim / b, 0, 1))) out.push({ by: 'LENDERS', name: `The first lien lenders, led by ${nameOf(S, topHolder(S, top) || 'ST')}`, kind: 'credit', max, debt: 0 }); }
  return out;
}
const bidOf = (S, r, amt, x = {}) => ({ by: r.by, name: r.name, amt: sig(amt, 5), kind: r.kind, debt: r.debt || 0, d: S.day, ...x });
function nameStalk(S, c) {
  const s = c.sale; if (!s) return; s.res = suitors(S, c); const l = [...s.res].sort((a, b) => b.max - a.max)[0], amt = l ? Math.min(l.max, Math.max(liquidationValue(S, S.cos[c.co]) * 1.02, l.max * rrange(S, .80, .90))) : 0;
  if (l && (!s.cur || amt > s.cur.amt * 1.05)) s.cur = bidOf(S, l, amt);
  if (!s.cur) log(S, c, 'No stalking horse came forward. The auction will be naked, in the technical sense.');
  else {
    s.cur.stalk = true; s.stalk = { ...s.cur }; s.fee = s.cur.kind === 'cash' ? sig(s.cur.amt * .03, 3) : 0; if (!c.bids.some((b) => b.by === s.cur.by && b.amt === s.cur.amt)) c.bids.push({ ...s.cur });
    wire(S, c, 'ch11_bid', { who: s.cur.name, amt: money(s.cur.amt) });
    log(S, c, `${s.cur.name} ${s.cur.name.startsWith('The ') ? 'are' : 'is'} stalking horse at ${money(s.cur.amt)}${s.cur.kind === 'credit' ? ', by credit bid' : `, with ${money(s.fee)} of bid protection`}.`);
  }
  if (interested(S, c)) saleLetter(S, c);
}
function saleLetter(S, c) {
  const s = c.sale, m = sig(floorBid(S, c) * 1.001, 4), lead = secHolder(S, c) > .5, yours = s.cur && mine(S, s.cur.by), face = topClaim(S, c) + cashDue(S, c), acts = yours ? [] : [{ label: `Bid ${money(m)} in cash`, act: { type: 'ch.bid', case: c.id, amt: m, kind: 'cash' } }];
  if (lead && !yours && m <= face) acts.push({ label: `Credit bid ${money(m)}`, act: { type: 'ch.bid', case: c.id, amt: m, kind: 'credit' } });
  letter(S, c, 'sale', {
    tag: 'bid', subj: `${c.name} is for sale, free and clear`,
    body: `${yours ? `You hold the floor at ${money(s.cur.amt)}.` : s.cur ? `${s.cur.name} opened the bidding at ${money(s.cur.amt)}.` : 'Nobody has bid.'} We value the business at about ${money(base(S, c))}; broken up it would fetch ${money(liquidationValue(S, S.cos[c.co]))}. The next bid must be at least ${money(m)}. The winner takes the assets without the debts.${lead ? ` You control the first lien and may bid the debt itself, up to ${money(face)} including cash for the DIP and the bills.` : ''}\n\nThe auction is on ${fmtDate(S, pending(c, 'auction')?.day ?? S.day)}.`,
    acts, exp: pending(c, 'auction')?.day ?? null, pause: stakeOf(S, c).any
  });
}
export function previewBid(S, caseId, t = {}) {
  const c = live(S, caseId); if (!c) return { ok: false, why: 'Nothing is for sale there.' };
  const co = S.cos[c.co], as = t.as || 'P', kind = t.kind === 'credit' ? 'credit' : 'cash', b = base(S, c), cur = c.sale?.cur || null, need = floorBid(S, c), amt = t.amt ?? sig(need * 1.001, 4);
  if (!fin(amt) || amt <= 0) return { ok: false, why: 'A bid has to be a number, and more than nothing.' }; if (!entity(S, as)) return { ok: false, why: 'Nobody by that name.' };
  const loan = kind === 'cash' && !isCo(S, as) && fin(t.debt) ? Math.min(clamp(t.debt, 0, .45) * amt, acqDebt(S, co, amt)) : 0, top = secTop(S, c), ctl = secHolder(S, c), due = cashDue(S, c), cs = classesOf(S, c), cashIn = kind === 'credit' ? 0 : amt - loan; let why = null;
  if (c.stage === 'confirm') why = 'A plan has been confirmed. The assets are spoken for.'; else if (as === co.id) why = 'A company cannot buy itself out of bankruptcy.'; else if (c.sale?.win) why = 'The hammer has fallen.';
  else if (cur && root(S, cur.by) === root(S, as)) why = 'You already hold the high bid. Raising yourself is generous, and unnecessary.';
  else if (amt < need - 1e-6) why = `The next bid has to be at least ${money(need)}${cur?.stalk && c.sale.fee ? `, to cover the ${money(c.sale.fee)} break-up fee` : ''}.`;
  else if (c.stage !== 'sale' && amt < b * .95) why = `${c.name} is not for sale at that price. An offer near ${money(b * .95)} would get the board to run a process.`;
  else if (kind === 'credit' && !top) why = 'There is no secured debt to bid.'; else if (kind === 'credit' && ctl <= .5) why = `You hold ${pct(ctl)} of the first lien class. Directing the agent to credit bid takes more than half.`;
  else if (kind === 'credit' && amt > top.claim + due + 1e-6) why = `A credit bid stops at the face of the debt plus the cash the estate is owed first: ${money(top.claim + due)}.`;
  else if (cashIn > avail(S, as) + 1e-6) why = `You would need ${money(cashIn)} and have ${money(avail(S, as))}.`;
  const r = recs(cs, dist(S, c, amt, { cs, admin: succFee(c) + .01 * amt }));
  return {
    ok: !why, why, amt, min: need, kind, cash: cashIn, loan, ev: b, liq: liquidationValue(S, co), discount: 1 - amt / b, breakup: c.sale?.fee || 0, face: top?.claim || 0, control: ctl, cashDue: due, stalking: !c.sale?.stalk,
    multiple: amt / Math.max(estEbitda(co), 1e-6), classes: cs.filter((k) => k.key !== 'EQ').map((k) => ({ key: k.key, n: k.n, name: k.name, claim: k.claim, rec: r[k.key] }))
  };
}
function runAuction(S, c) { // ascending: rivals compete until the second-highest reservation price is passed
  const s = c.sale; if (!s) return choosePath(S, c); s.res ||= suitors(S, c); shut(S, c, 'bid');
  for (let i = 0; i < 60; i++) {
    const need = floorBid(S, c), l = s.res.filter((r) => r.by !== s.cur?.by && r.max >= need); if (!l.length) break; const r = pick(S, l), you = s.cur && mine(S, s.cur.by);
    s.cur = bidOf(S, r, Math.min(r.max, need * rrange(S, 1.001, 1.03))); c.bids.push({ ...s.cur }); if (c.bids.length > 30) c.bids.splice(1, 1);
    if (you && s.round < 6) { // the player is in the room, so the clock runs in rounds
      s.round++; const m = sig(floorBid(S, c) * 1.001, 5), L = s.last || {}; at(S, c, 2, 'auction', `Auction, round ${s.round + 1}`);
      letter(S, c, null, {
        tag: 'bid', subj: `Outbid: ${c.name} at ${money(s.cur.amt)}`,
        body: `${s.cur.name} went to ${money(s.cur.amt)}. The next increment is ${money(m)}. We value the business at about ${money(base(S, c))}. You have two days, and the auctioneer has a train.`,
        acts: [{ label: `Raise to ${money(m)}`, act: { type: 'ch.bid', case: c.id, amt: m, kind: L.kind || 'cash', debt: L.debt || 0, as: L.as || 'P' }, tone: 'good' }, { label: 'Let it go', act: { type: 'ch.bid', case: c.id, pass: true } }],
        exp: S.day + 2
      });
      return;
    }
  }
  if (s.cur) { s.win = { ...s.cur }; log(S, c, `${s.cur.name} win${s.cur.name.startsWith('The ') ? '' : 's'} at ${money(s.cur.amt)}${s.cur.kind === 'credit' ? ', by credit bid' : ''}.`); return at(S, c, rint(S, 4, 7), 'close', 'Sale hearing and closing'); }
  c.tries.naked = (c.tries.naked || 0) + 1; if (c.tries.naked < 2 && trueEbitda(S.cos[c.co]) > 0) { log(S, c, 'The auction closed without a bid. The court allows one more attempt.'); s.res = null; return at(S, c, 25, 'auction', 'Second auction'); }
  toSeven(S, c, 'The auction closed without a bid. The case is converted to chapter 7.');
}
const toSeven = (S, c, why) => { shut(S, c); c.stage = 'case'; c.deadlines = []; c.plans = []; c.plan = null; wire(S, c, 'ch11_liquidate', { amt: money(c.D0) }); log(S, c, why); at(S, c, 14, 'liq', 'Chapter 7 distribution'); };
function sellPort(S, co) { // the estate turns its investments into money before anyone divides it
  for (const k of Object.keys(co.port.eq)) { if (co.port.eq[k]) tradeEq(S, co.id, k, -co.port.eq[k].q); const t = S.cos[k], q = co.port.eq[k]?.q; if (q) { moveShares(S, co.id, t, -q, t.px * .8); cash(S, co.id, q * t.px * .8, 'inv'); refreshControl(S, t); } }
  for (const k of Object.keys(co.port.debt)) { if (S.debts[k]) tradeDebt(S, co.id, k, -co.port.debt[k].q); const q = co.port.debt[k]?.q; if (q) { const D = S.debts[k]; moveDebt(S, co.id, 'ST', D, q, D.px); cash(S, co.id, q * D.px, 'inv'); } }
  for (const k of Object.keys(co.port.gov)) tradeGov(S, co.id, k, -co.port.gov[k].q);
}
function payOut(S, c, V, admin) { // proceeds V arrive and go down the waterfall: DIP, liens, unencumbered value, juniors, and occasionally shareholders
  const co = S.cos[c.co], cs = classesOf(S, c), owed = Math.max(0, -co.cash), d = dist(S, c, V, { cs, admin }), rec = []; cash(S, co.id, V, 'ma');
  for (const k of cs) { if (k.key === 'EQ') continue; const v = d[k.key]; cancelClass(S, c, k, v, (h, w) => { if (h && entity(S, h)) cash(S, h, v * w, catFor(S, h)); }); cash(S, co.id, -v, 'debt'); if (k.key !== 'DIP' || k.claim) rec.push({ key: k.key, n: k.n, name: k.name, claim: k.claim, rec: v / k.claim, value: v }); }
  const eq = d.EQ > 1e-9 ? d.EQ : 0, px = eq / co.shares; if (eq) { cashOutEquity(S, co, px); cash(S, co.id, -eq, 'ma'); } rec.push({ key: 'EQ', n: cs.length, name: 'Existing equity interests', claim: 0, rec: null, value: eq });
  const adm = Math.max(0, d.admin - owed); cash(S, co.id, -adm, 'fee'); c.fees += adm; return { rec, px, eq };
}
function closeSale(S, c) {
  const s = c.sale, w = s?.win, co = S.cos[c.co]; if (!w) return runAuction(S, c);
  const again = (why) => { log(S, c, why); s.res = (s.res || []).filter((r) => r.by !== w.by); s.win = s.cur = null; s.fee = 0; s.round = 9; at(S, c, 6, 'auction', 'Reopened auction'); };
  if (w.kind === 'credit') {
    const top = secTop(S, c), cs = classesOf(S, c), F = facts(S, c, cs), tr = {}, V = base(S, c), free = {}; if (!top) return again('The credit bidder’s liens are no longer there to bid.');
    for (const k of cs) { free[k.key] = 0; if (k.key !== 'DIP') tr[k.key] = T0(); } tr[top.key].eq = 1; give(cs.filter(unsecured), free, (c.pot || 0) + Math.min(c.av || 0, Math.max(0, co.cash))); for (const k in tr) tr[k].cash = free[k];
    const ent = dist(S, c, V, { cs }); for (const k of cs) if (k.silo) tr[k.key].debt = ent[k.key];             // structurally senior lenders are not the bidders' to cancel; they take new notes for their collateral
    const X = Math.max(0, F.dip + F.succ + sum(Object.values(free)) + minCash(co) * 2 - co.cash), cpn = paperSpread(S, X, V); if (X > .75 * V) return again('The lenders could bid their debt but could not find the cash for the DIP.');
    return emerge(S, c, { by: 'sale', name: w.name, amt: w.amt, ev: V, exit: { amt: X, cpn, T: 5 }, tb: { cpn, T: 5 }, tr, war: { k: 1.5, T: 4 }, rights: null, mip: .06, nv: null, trap: [] });
  }
  const B = S.cos[w.by], loan = B ? 0 : Math.min((w.debt || 0) * w.amt, acqDebt(S, co, w.amt)), cost = w.amt - loan, you = stakeOf(S, c);
  if (B && !['public', 'private'].includes(B.status)) return again(`${w.name} is in no condition to close.`);
  if (B && !mine(S, w.by)) { const short = cost + minCash(B) - B.cash; if (short > 0) { const sp = loanFor(B, short), q = quoteDebt(S, B, sp); if (!q.ok) return again(`${w.name}’s financing fell away.`); issueDebt(S, B, sp, q); } }
  else if (S.ents[w.by]?.kind !== 'block' && avail(S, w.by) < cost - 1e-6) {
    if (mine(S, w.by)) letter(S, c, null, { subj: `Your bid for ${c.name} failed to close`, body: `You promised ${money(cost)} and have ${money(avail(S, w.by))}. The judge used the word “disappointed”. The auction reopens without you.`, pause: false }); return again(`${w.name} could not produce the money.`);
  }
  sellPort(S, co); cash(S, w.by, -cost, B ? 'ma' : 'deal'); const h = loan > 0 ? assignLenders(S, 'TL', loan) : {}; lend(S, h);
  const fee = s.stalk && s.stalk.by !== w.by ? s.fee : 0, ride = rideOf(c, co), o = payOut(S, c, w.amt, succFee(c) + fee + .01 * w.amt); if (fee && entity(S, s.stalk.by)) cash(S, s.stalk.by, fee, isCo(S, s.stalk.by) ? 'other' : 'deal');
  const x = { d: S.day, ev: w.amt, price: w.amt, by: w.name, rec: o.rec, own: [{ id: w.by, name: w.name, pct: 1 }], debt: 0 }; co.otherL = ride;
  wire(S, c, 'ch11_sale363', { who: w.name, amt: money(w.amt) }); log(S, c, `Sale to ${w.name} closes at ${money(w.amt)}, free and clear.`);
  if (B) { absorb(S, B, co, w.amt); co.segs = co.segs.map((x) => ({ ...x })); killCompany(S, co, { kind: 'cancelled', px: o.px }); return finish(S, c, 'sold', x, you); }
  cancelEquity(S, co, o.eq); const N = sig(Math.max(1, cost / 10), 4); if (loan > 0) newLoan(S, co, 'Acquisition Term Loan', loan, paperSpread(S, loan, w.amt), 6, h);
  issueNew(S, co, N, { [w.by]: 1 }, cost / N); freshStart(S, c, loan / Math.max(estEbitda(co), 1e-6), ride); const R = debtsOf(S, co).find((D) => D.kind === 'RCF'); if (co.cash < minCash(co) * 2) drawDebt(S, R, minCash(co) * 2 - co.cash);
  relist(S, co, 'private'); if (w.by === 'SPN') { co.tag = 'lbo'; co.sponsor = w.name; co.ipoFrom = S.day + rint(S, 390, 910); } Object.assign(x, { px: co.px, shares: N, debt: totalDebt(S, co) }); finish(S, c, 'sold', x, you);
}

// ---------- chapter 7 ----------
function liquidate(S, c) {
  const co = S.cos[c.co], you = stakeOf(S, c); sellPort(S, co); c.noRide = true; const L = liquidation(S, co), o = payOut(S, c, L.gross, L.trustee);
  log(S, c, `The trustee distributes ${money(L.gross)}. ${o.rec.filter((r) => r.claim > 0).map((r) => `${r.name}: ${cents(r.rec)}`).join('; ')}.`);
  killCompany(S, co, { kind: 'liquidated', px: o.px }); finish(S, c, 'liquidated', { d: S.day, ev: L.gross, price: L.gross, rec: o.rec, own: [], by: null }, you);
}

// ---------- the clock ----------
function tick(S, c) {
  const co = S.cos[c.co];
  if (!co || co.status !== 'ch11') { c.outcome = 'overtaken'; c.stage = 'closed'; c.d1 = S.day; c.deadlines = []; c.next = null; c.offers = []; c.result = { d: S.day, rec: [], own: [], by: null }; shut(S, c); if (S.flags.ucc) delete S.flags.ucc[c.co]; return; } // somebody else resolved it
  for (let i = 0; i < 8 && !c.outcome; i++) { const x = c.deadlines.find((y) => y.day <= S.day); if (!x) break; c.deadlines.splice(c.deadlines.indexOf(x), 1); EV[x.ev]?.(S, c, x.arg); }
  if (c.outcome) return;
  if (!c.deadlines.some((x) => ['path', 'plan', 'vote', 'count', 'eff', 'stalk', 'auction', 'close', 'liq'].includes(x.ev))) at(S, c, 5, 'path', 'Status conference');   // no case waits for ever
  if (S.day - c.d0 > 560 && !['confirm', 'sale'].includes(c.stage) && !pending(c, 'liq')) startSale(S, c, 'the court has run out of patience'); if (S.day - c.d0 > 760 && !pending(c, 'liq') && c.stage !== 'confirm') toSeven(S, c, 'After three years the court converts the case to chapter 7.');
  c.next = c.deadlines[0]?.day ?? null;
}
function caseWeekly(S, c) {
  const co = S.cos[c.co], f = feeRun(c, base(S, c)) * 12 / 52; cash(S, co.id, -f, 'fee'); co.qx.fee += f; c.fees += f; co.sent *= .985;                                              // the shock wears off slowly
  for (const D of debtsOf(S, co)) if (D.kind === 'DIP' && D.rank >= 10) { const i = D.face * effCpn(S, D) / 52; if (co.cash > i) { cash(S, co.id, -i, 'int'); payHolders(S, D, i); } }    // the core keeps first-ranking DIPs current; junior ones are serviced here
  if (co.cash < minCash(co) * .35 && !['confirm'].includes(c.stage) && !pending(c, 'liq') && !pending(c, 'close') && !pending(c, 'dip')) {
    if (lateDip(S, c, sig(Math.max(minCash(co) * 2 - co.cash, c.need * .4), 3))) return; if (co.cash > -minCash(co) * 3) { if (c.stage !== 'sale') startSale(S, c, 'the money is running out'); } else toSeven(S, c, 'The estate cannot pay its own bills. Administrative insolvency ends the case.');
  }
}
function guardCommittee(S, c) { // a member who trades has a problem, and the committee has a vacancy
  const f = stakeOf(S, c).face, was = c.ucc.snap; if (was == null || Math.abs(f - was) < .001 * Math.max(1, was)) return; const fine = Math.max(.5, .15 * Math.abs(f - was)); c.ucc.player = false; c.ucc.members = c.ucc.members.filter((m) => m.id !== 'P'); if (S.flags.ucc) delete S.flags.ucc[c.co];
  cash(S, 'P', -fine, 'fee'); cash(S, c.co, fine, 'other'); c.av = (c.av || 0) + fine; legal.addHeat?.(S, 'P', 12, `Traded ${c.name} debt while on its creditors’ committee`); log(S, c, `A committee member traded in the debtor’s debt and has been removed. ${money(fine)} disgorged.`);
  letter(S, c, null, { subj: `You are off the ${c.name} committee`, body: `You traded ${c.name} debt while holding its secrets. The United States Trustee has removed you, the court has ordered ${money(fine)} disgorged, and the regulator has asked for a copy of the transcript.` });
}
function warrantsDaily(S, c) { // net share settlement at expiry, or early if the company is being bought. No Black-Scholes protection was negotiated.
  const co = S.cos[c.co]; if (!co || co.status !== 'public') { if (!co || co.status !== 'private') c.warrants = null; return; }
  if (!co.deal && S.day < c.warrants[0].exp) return; let n = 0;
  for (const w of c.warrants) {
    if (co.px <= w.k) continue; const q = w.q * (1 - w.k / co.px); co.shares += q; n += q; if (entity(S, w.by)) moveShares(S, w.by, co, q, 0);
    if (w.by === 'P') letter(S, c, null, { subj: `Your ${c.name} warrants paid`, body: `Struck at ${fpx(w.k)}, settled at ${fpx(co.px)}: ${sig(q, 3)}m shares for a piece of paper everyone described as decorative.`, pause: false });
  }
  if (n || S.day >= c.warrants[0].exp) { c.warrants = null; if (n) refreshControl(S, co); }
}
function creditorSelldown(S) { // funds that were handed shares are not shareholders by temperament; sponsors eventually float what they bought
  for (const c of S.cases) {
    if (!c.outcome || !c.result?.own?.length) continue; const co = S.cos[c.co], age = S.day - c.d1; if (!co || age > 1600) continue;
    if (co.status === 'public' && age > 60 && !co.deal) for (const o of c.result.own) { const q = co.holders[o.id]; if (S.ents[o.id]?.kind !== 'credit' || !q) continue; const x = Math.min(q, Math.max(co.adv * .5, co.shares * .0025)); if (publicFloat(co) + x < co.shares * 1.0001) tradeEq(S, o.id, co.id, -x); }
    if (co.status === 'private' && co.ipoFrom && S.day > co.ipoFrom && S.mac.cr < 1.4 && S.mac.vix < 26 && co.h < .06 && co.ctrl === 'SPN' && !co.deal && chance(S, .06)) {
      const px = clamp(co.px * .92, .5, 400), q = co.holders.SPN * .35; goPublic(S, co, co.shares * .08, 'SPN', q, px); co.ipoFrom = null; news(S, 'ipo', { co: co.name, t: co.id, amt: money((co.shares * .08 + q) * px), px: fpx(px), ind: IND[co.ind].name.toLowerCase() }, { cos: [co.id], imp: 1 });
    }
  }
}

// ---------- distress outside court ----------
// What, precisely, has the company failed to do? null means it is current.
export function defaultState(S, co) {
  let near = null;
  for (const D of debtsOf(S, co)) {
    if (D.face <= 1e-6) continue; const left = D.mat - S.day; if (left <= 0) return { kind: 'maturity', debt: D.id, name: D.name, face: D.face, amt: Math.max(0, D.face + minCash(co) * .5 - co.cash), left };
    if (left <= 135 && (!near || left < near.left)) near = { kind: 'looming', debt: D.id, name: D.name, face: D.face, amt: Math.max(0, D.face + minCash(co) - co.cash), left };
  }
  const a = co.dis?.arr || 0; if (a > 1e-6 || co.cash < -1e-6) return { kind: 'missed', arr: a, amt: Math.max(0, a + minCash(co) - co.cash) };
  return near;
}
function arrears(S, co) { // the quarter's coupons less what closeQuarter managed to pay before calling distress()
  const due = sum(debtsOf(S, co), (D) => (D.pik || D.issued === S.day ? 0 : D.face * effCpn(S, D) / 4)), paid = -Math.min(0, co.cf.int || 0); return due > 0 ? clamp(due - paid, due * .05, due) : 0;
}
function cure(S, co) { // overdue interest is paid, pro rata, and everybody pretends
  const a = Math.min(co.dis.arr || 0, Math.max(0, co.cash)), ds = debtsOf(S, co).filter((D) => D.face > 0 && !D.pik), W = sum(ds, (D) => D.face * effCpn(S, D)); if (a > 0 && W > 0) { cash(S, co.id, -a, 'int'); for (const D of ds) payHolders(S, D, a * D.face * effCpn(S, D) / W); } co.dis = null;
}
export function previewForbear(S, coId) { // would the holders of the defaulted debt give it more time?
  const co = S.cos[coId]; if (!co || co.status === 'dead' || co.status === 'ch11') return { ok: false, why: 'There is nobody to forbear.' }; const st = defaultState(S, co); if (!st) return { ok: false, why: `${co.name} is current. Lenders do not forbear from being paid.` };
  if (co.fbDay != null && S.day - co.fbDay < 390) return { ok: false, why: 'They forbore recently. Once is patience; twice is a policy.', st };
  const D = S.debts[st.debt] || [...debtsOf(S, co)].filter((x) => x.face > 0).sort((a, b) => a.rank - b.rank)[0]; if (!D) return { ok: false, why: 'There is no debt in default.', st };
  const wf = waterfall(S, co, { ev: marketEV(S, co), cash: Math.max(0, co.cash) }), r = wf.rec[D.id] ?? 0, cushion = wf.eq / Math.max(D.face, 1); let yes = 0;
  for (const h in D.holders) { const x = S.ents[h], u = mine(S, h) ? .6 : (r - .93) * 1.6 + Math.min(.12, cushion * .25) + ((x?.coop ?? .5) - .5) * .25 - ((x?.aggr ?? .3) - .3) * .22; if (u > 0) yes += D.holders[h]; } const fee = D.face * .01, months = st.kind === 'missed' ? 3 : 12;
  return {
    ok: yes / D.face > .5 && co.cash > fee, why: co.cash <= fee ? `There is not even ${money(fee)} for the fee.` : yes / D.face > .5 ? null : `Holders of ${pct(yes / D.face)} of the ${D.name} would agree. The document asks for more than half.`, st,
    debt: D.id, name: D.name, yes: yes / D.face, need: .5, fee, months, until: S.day + (st.kind === 'missed' ? 65 : 260), bump: .01
  };
}
function forbear(S, co) {
  const f = previewForbear(S, co.id); if (!f.ok) return no(f.why); const D = S.debts[f.debt]; cash(S, co.id, -f.fee, 'fee'); co.qx.fee += f.fee; payHolders(S, D, f.fee); co.fbDay = S.day; D.cpn += f.bump;
  if (f.st.kind === 'missed') co.dis.until = f.until; else { D.mat = Math.max(D.mat, f.until); D.name = D.name.replace(/\d{4}$/, String(yr(S, D.mat))); if (!defaultState(S, co)) co.dis = null; }
  news(S, 'waiver', { co: co.name, amt: money(D.face) }, { cos: [co.id], imp: 1 }); return ok(`Holders of the ${f.name} agree to wait ${f.months} months for ${money(f.fee)} and another hundred basis points.`, { until: f.until });
}
function fileType(S, co, why) { // companies that see the wall coming negotiate before they file
  const r = rnd(S), m = why !== 'missed', t = r < (m ? .28 : .08) ? 'prepack' : r < (m ? .58 : .34) ? 'prenegotiated' : r < (m ? .74 : .58) ? '363' : 'free-fall'; if (t !== 'prepack' && t !== 'prenegotiated') return t;
  return previewFile(S, co.id, t).ok ? t : 'free-fall';
}
function distressLetter(S, co, st, late) {
  const k = capital(S, co), acts = [{ label: 'Open the liability-management lab', act: { type: 'ch.lab', co: co.id } }], f = previewForbear(S, co.id), pre = previewFile(S, co.id, 'prenegotiated'), need = sig(st.amt * 1.02 + .01, 4);
  if (need > .01 && avail(S, 'P') >= need) acts.push({ label: `Inject ${money(need)} of equity`, act: { type: 'cap.contribute', co: co.id, amt: need }, tone: 'good' });
  if (f.ok) acts.push({ label: `Ask for forbearance: ${money(f.fee)} fee`, act: { type: 'ch.forbear', co: co.id } });
  acts.push({ label: pre.ok ? 'File with a prenegotiated plan' : 'File for chapter 11', act: { type: 'ch.file', co: co.id, kind: pre.ok ? 'prenegotiated' : 'free-fall' }, tone: 'bad' }, { label: late ? 'Do nothing and use the grace period' : 'Do nothing for now', act: { type: 'ch.wait', co: co.id } });
  inbox(S, {
    from: COUNSEL, cos: [co.id], kind: 'distress', co: co.id, subj: late ? `${co.name} is in default` : `${co.name} cannot refinance`,
    body: `${st.kind === 'missed' ? `${co.name} has missed ${st.arr > 0 ? money(st.arr) + ' of interest' : 'payments it could not cover'}.` : late ? `The ${st.name} has matured and ${money(st.face)} was not paid.` : `The ${st.name}, ${money(st.face)}, matures on ${fmtDate(S, S.day + st.left)} and no lender will quote on it.`} The company owes ${money(k.D)} against a business worth ${money(k.EV)}, and has ${money(co.cash)} in the bank.\n\n${late ? `There is a thirty-day grace period. After ${fmtDate(S, S.day + GRACE)} creditors will file for us, and their choice of court will not be ours.` : 'There is still time to do this on purpose. A maturity is the one appointment nobody can say they were not told about.'}`,
    acts, exp: late ? S.day + GRACE : null
  });
}
H.onDistress = (S, co, why) => {
  if (co.status === 'ch11' || co.status === 'dead') return; co.dis ||= { d: S.day, why }; const x = co.dis; if (why === 'missed' && x.arr == null) x.arr = arrears(S, co);
  if (root(S, co.id) === 'P' || x.tried) return; x.tried = 1;                              // the player's letters come from sweep(), once per stage of default
  if (!(co.lmtCh != null && S.day - co.lmtCh < 390) && !lmt.lmtActive?.(S, co.id)) { co.lmtCh = S.day; lmt.aiLmt?.(S, co); }   // one attempt at a deal every eighteen months
};
const cover = (S, co) => { const k = capital(S, co); return k.D > 0 ? k.V / k.D : 9; };
function strategic(S) { // each quarter, a board whose debt is worth far more than its company may stop pretending
  for (const id of [...S.order]) {
    const co = S.cos[id]; if (!['public', 'private'].includes(co.status) || co.dis || co.deal || !(co.h > .2) || root(S, id) === 'P' || lmt.lmtActive?.(S, id) || S.day - (co.relist ?? -999) < 390) continue;
    const v = cover(S, co); if (v < .88 && co.liq < 2.5 && chance(S, .05 + .5 * (.88 - v) + (co.liq < 1 ? .06 : 0))) { co.dis = { d: S.day, why: 'filing' }; fileCh11(S, co, { type: fileType(S, co, 'maturity'), why: 'overleveraged' }); }
  }
}
function sweep(S) { // daily pass over companies in distress: cured, waiting, or out of time
  for (const id of [...S.order]) {
    const co = S.cos[id], x = co.dis; if (!x || co.status === 'ch11' || co.status === 'dead') continue; const st = defaultState(S, co), P = root(S, id) === 'P';
    if (!st) { if (['missed', 'maturity', 'filing'].includes(x.why) || S.day - x.d > 65) co.dis = null; continue; }
    if (st.kind === 'looming') { // a maturity nobody will refinance: the player is warned; other boards, if they are underwater, file before the day rather than on it
      if (P) { if (!x.warned) { x.warned = S.day; distressLetter(S, co, st, false); } }
      else if (st.left < 95 && !lmt.lmtActive?.(S, id) && S.day - x.d > 15 && cover(S, co) < .95 && chance(S, .03)) fileCh11(S, co, { type: fileType(S, co, 'maturity'), why: 'maturity' });
      continue;
    }
    if (st.kind === 'missed' && co.cash >= (x.arr || 0) + minCash(co) * .5) { cure(S, co); continue; } const R = S.debts[st.debt]; if (R?.kind === 'RCF' && co.cash >= R.face + minCash(co) * .5) { reduceDebt(S, R, R.face, 1); removeDebt(S, R); continue; }
    if (x.def == null) { x.def = S.day; if (P) distressLetter(S, co, st, true); else x.file = S.day + (lmt.lmtActive?.(S, id) ? GRACE : st.kind === 'maturity' ? rint(S, 3, 12) : rint(S, 12, GRACE)); }
    if (x.until > S.day || (S.day - x.def < 130 && lmt.lmtActive?.(S, id))) continue;
    if (P) { if (S.day - x.def >= GRACE) { fileCh11(S, co, { type: 'free-fall', by: 'creditors', why: st.kind }); } continue; }
    if (S.day < x.file || (cover(S, co) > 1.15 && forbear(S, co).ok)) continue; fileCh11(S, co, { type: fileType(S, co, x.why), why: st.kind });
  }
}

// ---------- a view for the interface ----------
export function chairs(S, c) { const x = stakeOf(S, c), a = []; if (x.owner) a.push('owner'); if (x.face > 0) a.push('creditor'); if (x.dip > 0) a.push('dip'); if (x.committee) a.push('committee'); if (x.bidder) a.push('bidder'); if (x.eq > .0005) a.push('equity'); if (x.short) a.push('short'); return a; }
export function caseView(S, caseId) { // everything a case page shows, computed in one pure call
  const c = caseById(S, caseId); if (!c) return null;
  const co = S.cos[c.co], open = !c.outcome && co?.status === 'ch11', out = {
    id: c.id, co: c.co, name: c.name, type: c.type, typeLabel: TYPES[c.type].label, stage: c.stage, stageLabel: STAGES[c.stage], open, outcome: c.outcome, court: c.court, days: (c.d1 ?? S.day) - c.d0, log: c.log,
    deadlines: c.deadlines.map((x) => ({ day: x.day, label: x.label })), result: c.result, fees: c.fees, chairs: open ? chairs(S, c) : []
  };
  if (!open) return out;
  const cs = classesOf(S, c), v = { market: base(S, c), debtor: viewEV(S, c, 'debtor'), ucc: viewEV(S, c, 'ucc'), court: viewEV(S, c), decided: !!c.valuation?.kc, exchanged: !!c.valuation }, st = stakeOf(S, c), rr = {}, dd = {};
  for (const k of ['market', 'debtor', 'ucc', 'court']) { dd[k] = dist(S, c, v[k], { cs }); rr[k] = recs(cs, dd[k]); } const l7 = recs(cs, dist7(S, c, cs));
  return { ...out, valuation: v, liq: liquidation(S, co), fulcrum: fulcrumOf(S, c), fulcrumDebtor: fulcrumOf(S, c, v.debtor), fulcrumUcc: fulcrumOf(S, c, v.ucc), pot: c.pot || 0, avoidance: c.av || 0, stake: st, monthlyFees: feeRun(c, v.market), cash: co.cash,
    classes: cs.map((k) => ({
      key: k.key, n: k.n, name: k.name, rank: k.rank, claim: k.claim, debts: k.debts, rec: k.key === 'EQ' ? null : { market: rr.market[k.key], debtor: rr.debtor[k.key], ucc: rr.ucc[k.key], court: rr.court[k.key], liq: l7[k.key] },
      value: dd.market[k.key], yours: k.key === 'EQ' ? st.eq : k.key === 'DIP' ? st.dip : st.claims[k.key] || 0, blocking: k.claim > 0 && (st.claims[k.key] || 0) / k.claim > 1 / 3
    })),
    need: c.need, offers: c.offers.map((o) => ({ ...o, score: dipScore(S, c, o) })), dip: c.dip, ucc: c.ucc, challenge: c.challenge && { deadline: pending(c, 'chal')?.day ?? c.challenge.deadline, items: c.challenge.items.map(({ p, ...i }) => ({ ...i, label: KIND[i.kind], yours: defends(S, c, i), exp: i.merit * i.val })) }, plans: c.plans, exclusivity: { ...c.excl, odds: exclOdds(S, c) }, sale: c.sale && { stalk: c.sale.stalk, fee: c.sale.fee, cur: c.sale.cur, win: c.sale.win, round: c.sale.round, min: floorBid(S, c) }, bids: c.bids, votes: c.votes, fails: c.fails };
}

// ---------- motions ----------
const exclOdds = (S, c) => clamp(c.court.judge.excl + (S.day - c.d0) / 900 + c.fails * .25 + (secHolder(S, c) > .5 ? .08 : 0), .05, .92);
export function previewExclusivity(S, caseId) {
  const c = live(S, caseId); if (!c) return { ok: false, why: 'No such case.' }; const x = stakeOf(S, c), cost = sig(clamp(.0012 * c.D0, .15, 6), 2); let why = null; if (c.excl.ended) why = 'Exclusivity has already ended.';
  else if (['sale', 'confirm'].includes(c.stage)) why = 'It is too late for that to matter.'; else if (x.owner) why = 'You would be moving against yourself.';
  else if (x.face < .02 * c.D0) why = 'You need a real claim to be heard. Two percent of the debt would do.'; else if (S.day - (c.tries.excl ?? -99) < 40) why = 'The judge ruled on this recently and has a memory.';
  else if (avail(S, 'P') < cost) why = `The motion costs ${money(cost)}.`; return { ok: !why, why, odds: exclOdds(S, c), cost };
}
export function previewConvert(S, caseId, to = '7') {
  const c = live(S, caseId); if (!c) return { ok: false, why: 'No such case.' }; to = String(to); const x = stakeOf(S, c), co = S.cos[c.co], cs = classesOf(S, c), r = recs(cs, dist7(S, c, cs)); let why = null, odds = 1, cost = 0;
  if (!['7', '363', 'plan'].includes(to)) why = 'A case can become a plan, a 363 sale or a chapter 7.'; else if (c.stage === 'confirm') why = 'A plan is confirmed. The moment has passed.';
  else if (pending(c, 'liq')) why = 'The case is already on its way to chapter 7.'; else if (to === '363' && c.stage === 'sale') why = 'There is a sale process already.';
  else if (to === 'plan' && !x.owner) why = 'Only the debtor can choose that. Creditors file plans.'; else if (to === 'plan' && c.sale?.cur) why = 'There is a bid on the table. The buyer has rights and a lawyer.';
  if (!why && !x.owner) {
    cost = sig(clamp(.001 * c.D0, .1, 5), 2); const late = c.dip && S.day > c.dip.mile && x.dip > 0;
    odds = clamp((to === '363' ? .22 : .10) + (S.day - c.d0) / 1300 + c.fails * .2 + (trueEbitda(co) <= 0 ? .25 : 0) + (co.cash < minCash(co) ? .15 : 0) + (late ? .5 : 0) + Math.min(.15, x.face / Math.max(c.D0, 1) * .4), .03, .95);
    if (x.face + x.dip < .05 * c.D0) why = 'The court hears motions from creditors with something at stake. Five percent of the debt would do.';
    else if (S.day - (c.tries.conv ?? -99) < 45) why = 'You asked recently. The answer has not aged.'; else if (avail(S, 'P') < cost) why = `The motion costs ${money(cost)}.`;
  }
  return { ok: !why, why, to, odds, cost, liq: liquidation(S, co), classes: cs.filter((k) => k.claim > 0).map((k) => ({ key: k.key, name: k.name, claim: k.claim, rec: r[k.key] })) };
}
export function previewClaims(S, caseId, amt) { // trade creditors sell for cash now; Rule 3001(e) covers the paperwork
  const c = live(S, caseId); if (!c) return { ok: false, why: 'No such case.' }; const cs = classesOf(S, c), k = cs.find((x) => x.key === 'GUC'), r = recs(cs, dist(S, c, base(S, c), { cs })).GUC || 0, have = (k?.other || 0) * .6;
  amt = amt ?? sig(have * .5, 3); if (!fin(amt) || amt <= 0) return { ok: false, why: 'Buy how much?' };
  const q = Math.min(amt, have), px = clamp(r * (.62 + .22 * q / Math.max(have, 1e-6)), .015, .97), cost = q * px; let why = null; if (have < .01) why = 'The trade creditors have nothing left to sell.';
  else if (['confirm'].includes(c.stage)) why = 'The record date has passed.'; else if (c.ucc?.player) why = 'You sit on the committee. You may not buy claims from the people you represent.';
  else if (cost > avail(S, 'P')) why = `You would need ${money(cost)}.`;
  return { ok: !why, why, amt: q, px, cost, available: have, rec: r, share: q / Math.max(k?.claim || 0, 1e-6) };
}
export function previewSettle(S, caseId, item, amt) {
  const c = live(S, caseId), i = c?.challenge?.items.find((x) => x.id === item); if (!i) return { ok: false, why: 'No such claim.' }; const def = defends(S, c, i), com = !!c.ucc?.player, fair = i.val * fairDeal(i); let why = null;
  if (!['open', 'filed'].includes(i.st)) why = 'That claim is resolved.'; else if (!def && !com) why = 'You are neither the defendant nor the committee.'; else if (amt != null && (!fin(amt) || amt < 0)) why = 'That is not an offer.';
  return { ok: !why, why, item: i.id, side: def ? 'defendant' : 'committee', val: i.val, merit: i.merit, exp: i.merit * i.val, ask: sig((def ? fair * .95 : fair * 1.02), 3), cash: i.def ? 'defendant' : 'collateral' };
}
export function previewExpert(S, caseId, side, spend) {
  const c = live(S, caseId); if (!c) return { ok: false, why: 'No such case.' }; const sg = side === 'low' ? -1 : 1, unit = .0015 * c.D0 + .2; spend = spend ?? sig(unit, 2);
  if (!fin(spend) || spend <= 0) return { ok: false, why: 'Experts expect to be paid.' };
  const d = sg * .16 * (1 - Math.exp(-spend / unit)) * Math.max(0, 1 - Math.abs(c.tilt || 0) / .25), t = { ...c, tilt: clamp((c.tilt || 0) + d, -.25, .25) }; let why = null;
  if (c.valuation?.kc) why = 'The court has already found a value. It does not take returns.'; else if (!stakeOf(S, c).any) why = 'You have no standing in this case.';
  else if (['confirm', 'sale'].includes(c.stage)) why = 'There is no valuation trial left to win.'; else if (avail(S, 'P') < spend) why = 'You cannot afford the expert.'; const b = base(S, c);
  return { ok: !why, why, spend, side: sg < 0 ? 'low' : 'high', tilt: t.tilt, before: b * courtK(c), after: b * courtK(t), fulcrumBefore: fulcrumOf(S, c, b * courtK(c)), fulcrumAfter: fulcrumOf(S, c, b * courtK(t)) };
}

// ---------- decisions ----------
const need = (S, a) => live(S, a.case);
const GONE = () => no('That case is closed, or never was.');
const actions = {
  'ch.lab': { run: (S, a) => (S.cos[a.co] ? ok('Counsel has the credit agreement open at the definitions.', { nav: { view: 'lmt', co: a.co } }) : no('No such company.')) },
  'ch.wait': { run(S, a) { const co = S.cos[a.co]; if (!co || co.ctrl !== 'P') return no('You do not control that company.'); if (!co.dis) return no(`${co.name} is not in default. There is nothing to wait for.`); return ok(co.dis.def != null ? `The grace period runs to ${fmtDate(S, co.dis.def + GRACE)}. The creditors have it in their diaries too.` : 'Noted. The maturity date has not been told.'); } },
  'ch.forbear': { run(S, a) { const co = S.cos[a.co]; if (!co || co.ctrl !== 'P') return no('You do not control that company.'); return forbear(S, co); } },
  'ch.file': { run(S, a) { // debtor's petition, or an involuntary one by a creditor of a company in default
    const co = S.cos[a.co]; if (!co || co.status === 'dead') return no('No such company.'); if (co.status === 'ch11') return no(`${co.name} is already in chapter 11.`); const type = String(a.kind ?? a.mode ?? 'free-fall');
    if (a.city && !JUDGES.some((j) => j.city === a.city)) return no('There is no bankruptcy court of note there.');
    if (co.ctrl === 'P') { const f = previewFile(S, co.id, type); return f.ok ? fileCh11(S, co, { type, city: a.city, plan: type === 'prepack' ? a.plan && !normPlan(S, blankCase(S, co, type), a.plan).err ? a.plan : null : null }) : no(f.why); }
    const st = co.dis && defaultState(S, co), mineU = sum(debtsOf(S, co), (D) => heldBy(S, D, 'P') * (1 - (D.rank < 40 ? D.rec ?? 1 : 0)));
    if (!st || st.kind === 'looming') return no(`${co.name} is paying its debts as they fall due, which is a complete defence.`); if (mineU < .02) return no('An involuntary petition needs unsecured claims. You have none.');
    return fileCh11(S, co, { type: 'free-fall', by: 'creditors', city: a.city });
  } },
  'ch.dip': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); if (c.dip || !pending(c, 'dip')) return no('The DIP hearing has been and gone.');
    if (a.pick != null) {
      if (c.owner !== 'P') return no('Only the debtor chooses its lender.'); const o = c.offers.find((x) => x.id === a.pick); if (!o) return no('That offer is not on the table.'); c.pick = o.id; shut(S, c, 'dip'); return ok(`${o.name} it is, subject to the judge: ${money(o.amt)} at S+${Math.round(o.spread * 1e4)}.`);
    }
    const f = previewDip(S, c.id, a); if (!f.ok) return no(f.why); c.offers = c.offers.filter((x) => x.by !== a.as); const id = 'p' + (c.offerN = (c.offerN || 0) + 1); c.offers.push({ id, ...f.terms }); if (c.owner === 'P') c.pick = id;
    log(S, c, `${nameOf(S, a.as)} offers a DIP of ${money(f.terms.amt)}.`);
    return ok(f.wins || c.owner === 'P' ? `Your offer of ${money(f.terms.amt)} leads. The hearing is on ${fmtDate(S, pending(c, 'dip').day)}.` : `Your offer is on file, but a rival’s is cheaper all in. The debtor has a duty to notice.`, { offer: id, notes: f.notes });
  } },
  'ch.extend': { run(S, a) {
    const c = need(S, a); if (!c?.dip) return GONE(); if (!Object.keys(c.dip.lenders).some((k) => mine(S, k))) return no('It is not your milestone.');
    if (S.day < c.dip.mile || ['sale', 'confirm', 'vote', 'plan'].includes(c.stage)) return no('There is no milestone default to enforce.'); if (!pending(c, 'mile2')) return no('You have already dealt with that default.');
    shut(S, c, 'mile'); strike(c, 'mile2');
    if (a.yes) { const f = c.dip.amt * .01; feeToDip(S, c, f); c.dip.mile = S.day + 65; at(S, c, 65, 'mile', 'DIP milestone: plan or sale motion on file'); return ok(`Extended by three months for ${money(f)}.`); } startSale(S, c, 'the DIP lender enforced its milestone'); return ok(`${c.name} goes to auction.`);
  } },
  'ch.committee': { run(S, a) {
    const c = need(S, a); if (!c?.ucc) return c ? no('No committee has been appointed.') : GONE(); shut(S, c, 'ucc');
    if (!a.join) {
      if (c.ucc.player) { c.ucc.player = false; c.ucc.members = c.ucc.members.filter((m) => m.id !== 'P'); if (S.flags.ucc) delete S.flags.ucc[c.co]; return ok('You have resigned. The information you learned did not resign with you; mind how you trade.'); } c.ucc.invited = false; return ok('Declined. You remain free to trade.');
    }
    if (c.ucc.player) return no('You are already serving.'); if (!c.ucc.invited) return no('The seat was not offered, or has been filled.'); c.ucc.player = true;
    c.ucc.members.unshift({ id: 'P', name: S.ents.P.name, claim: stakeOf(S, c).face, kind: 'fund' }); snapHold(S, c); (S.flags.ucc ||= {})[c.co] = c.id; log(S, c, `${S.ents.P.name} joins the committee.`);
    return ok(`You are on the committee. Until you leave it, you may not trade ${c.name} debt.`);
  } },
  'ch.challenge': { run(S, a) {
    const c = need(S, a); if (!c?.challenge) return c ? no('There is no committee, so there is no committee investigation.') : GONE(); if (!c.ucc?.player) return no('Standing to bring that belongs to the committee. Join it.');
    const i = c.challenge.items.find((x) => x.id === a.item); if (!i) return no('No such claim.'); if (i.st !== 'open') return no('That one is already filed, settled or lost.');
    if (!pending(c, 'chal')) return no('The challenge period has closed.');
    if (a.drop) { i.held = true; return ok('The committee will leave that one alone.'); } fileItem(S, c, i); return ok(`Complaint filed: ${i.title}. The estate is paying ${money(i.cost)} for it.`);
  } },
  'ch.settle': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); const f = previewSettle(S, c.id, a.item, a.amt); if (!f.ok) return no(f.why); const i = c.challenge.items.find((x) => x.id === a.item), amt = a.amt ?? f.ask;
    if (f.side === 'defendant') {
      shut(S, c, 'def' + i.id); if (!(amt > 0)) return ok('We go to trial. Counsel has cleared a wall of her office.');
      if (amt < i.val * fairDeal(i) * .93) return no(`The committee will not take ${money(amt)}. They would listen at ${money(f.ask)}.`, { ask: f.ask });
      if (i.def && avail(S, i.def) < amt) return no(`${nameOf(S, i.def)} does not have ${money(amt)}.`);
    }
    else if (!(amt > 0)) return no('A settlement for nothing is a dismissal.'); else if (amt > i.val * fairDeal(i) * 1.06) return no(`The defendants decline ${money(amt)}. They would sign at ${money(f.ask)}.`, { ask: f.ask });
    settleItem(S, c, i, amt); return ok(`Settled at ${money(amt)}, with releases for everyone who attended.`);
  } },
  'ch.expert': { run(S, a) { const c = need(S, a); if (!c) return GONE(); const f = previewExpert(S, c.id, a.side, a.spend); if (!f.ok) return no(f.why); cash(S, 'P', -f.spend, 'fee'); c.tilt = f.tilt; log(S, c, `${S.ents.P.name} files an expert report arguing for a ${f.side === 'low' ? 'lower' : 'higher'} valuation.`); return ok(`The report runs to 190 pages and moves the likely finding from ${money(f.before)} to ${money(f.after)}.`); } },
  'ch.claims': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); const f = previewClaims(S, c.id, a.amt); if (!f.ok) return no(f.why); const co = S.cos[c.co]; let D = debtsOf(S, co).find((d) => d.tc && d.holders.P); co.otherL -= f.amt; const g = co.otherL; // bought claims become a tranche so that they can vote, trade and be paid
    co.otherL = g;
    if (D) { D.face += f.amt; D.holders.ST = (D.holders.ST || 0) + f.amt; moveDebt(S, 'ST', 'P', D, f.amt, f.px); } else D = addDebt(S, co, { kind: 'NOTE', name: 'Assigned Trade Claims', rank: 40, face: f.amt, commit: f.amt, fix: true, cpn: 0, mat: S.day + 1300, tc: true, holders: { P: f.amt }, px: f.px, docs: {} });
    cash(S, 'P', -f.cost, 'trade'); return ok(`Bought ${money(f.amt)} of trade claims at ${cents(f.px)}. ${f.amt > 5 ? 'Forty vendors' : 'A few vendors'} have been paid something, which is more than they expected.`, { debt: D.id });
  } },
  'ch.plan': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); if (['sale', 'confirm'].includes(c.stage)) return no(c.stage === 'sale' ? 'The company is being sold. A plan can divide the proceeds, but the waterfall does that already.' : 'A plan has been confirmed.'); if (pending(c, 'liq')) return no('The case is being converted.');
    if ((c.tries.plans || 0) >= 5) return no('The judge has read five of your drafts and has asked for a rest.'); const own = c.owner === 'P', x = stakeOf(S, c);
    if (!own && !c.excl.ended) return no(`The debtor has the exclusive right to propose a plan until ${fmtDate(S, c.excl.end)}. You may move to end it.`);
    if (!own && x.face < .01 * c.D0) return no('A plan proponent needs a claim, not just a view.');
    const f = a.plan ? normPlan(S, c, a.plan) : { plan: planTemplate(S, c, own ? (a.template === 'equity' ? 'equity' : 'debtor') : 'debtor', { nvBy: 'P', test: !c.excl.ended }) }; if (f.err) return no(f.err);
    if (f.plan.nv && mine(S, f.plan.nv.by) && avail(S, f.plan.nv.by) < f.plan.nv.amt) return no(`The plan has you contributing ${money(f.plan.nv.amt)}. You have ${money(avail(S, f.plan.nv.by))}.`);
    c.tries.plans = (c.tries.plans || 0) + 1; const early = c.stage === 'first' || S.day - c.d0 < 25;
    if (own && early) { c.draft = f.plan; c.want = 'plan'; shut(S, c, 'path'); at(S, c, Math.max(2, 26 - (S.day - c.d0)), 'plan', 'Plan and disclosure statement due'); return ok('Drafted. It will be filed once the first-day dust settles.'); } valueTrial(S, c);
    shut(S, c, 'path'); strike(c, 'path', 'plan'); if (own) c.want = 'plan'; filePlan(S, c, f.plan, own ? 'debtor' : 'P', a.as);
    return ok(`Plan ${f.plan.id} is on file. ${own ? 'The disclosure statement discloses what it must.' : 'The debtor has expressed surprise, in writing.'}`, { plan: f.plan.id });
  } },
  'ch.vote': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); if (c.stage !== 'vote') return no('No ballots are out.'); const p = a.plan ? c.plans.find((x) => x.id === a.plan) : c.plans[0]; if (!p) return no('No such plan.');
    const x = stakeOf(S, c), cs = classesOf(S, c), keys = a.cls ? [a.cls] : Object.keys(x.claims); if (a.cls && !x.claims[a.cls]) return no('You hold nothing in that class.');
    const l = keys.filter((k) => cs.some((q) => q.key === k && p.tr[k] && impaired(q, p.tr[k]))); if (!l.length) return no('Your class is unimpaired and presumed to be delighted.');
    const v = ((c.votes ||= {})[p.id] ||= {}); for (const k of l) v[k] = !!a.yes; return ok(`Ballot cast: ${a.yes ? 'accept' : 'reject'} plan ${p.id}, ${l.map((k) => cs.find((q) => q.key === k).name.toLowerCase()).join(' and ')}.`);
  } },
  'ch.rights': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); const p = c.plans.find((x) => x.rights) || (c.plan?.rights ? c.plan : null); if (!p) return no('No rights offering is on file.');
    const k = classesOf(S, c).find((q) => q.key === p.rights.to), f = (stakeOf(S, c).claims[p.rights.to] || 0) / (k?.claim || 1), amt = f * p.rights.amt; if (!(f > 0)) return no('The rights belong to another class.');
    if (a.yes === false) { c.rightsYes = false; return ok('Declined. The backstop party thanks you.'); } if (avail(S, 'P') < amt) return no(`Your share is ${money(amt)}. You have ${money(avail(S, 'P'))}.`);
    c.rightsYes = true; return ok(`You will take up ${money(amt)} of new shares at a ${pct(p.rights.disc, 0)} discount to plan value.`);
  } },
  'ch.bid': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); if (a.pass) { shut(S, c, 'bid'); return ok('Paddle down. There will be other companies.'); } const f = previewBid(S, c.id, a); if (!f.ok) return no(f.why); const you = a.as;
    if (c.stage !== 'sale') startSale(S, c, `${nameOf(S, you)} made an offer the board could not ignore`); const s = c.sale;
    s.cur = { by: you, name: nameOf(S, you), amt: f.amt, kind: f.kind, debt: f.loan / f.amt, d: S.day }; s.last = { as: you, kind: f.kind, debt: f.loan / f.amt }; c.bids.push({ ...s.cur }); shut(S, c, 'bid');
    wire(S, c, 'ch11_bid', { who: s.cur.name, amt: money(f.amt) }); log(S, c, `${s.cur.name} bids ${money(f.amt)}${f.kind === 'credit' ? ' of its own debt' : ''}.`);
    return ok(`Bid entered: ${money(f.amt)}${f.kind === 'credit' ? ', in debt rather than dollars' : ''}. The auction is on ${fmtDate(S, pending(c, 'auction').day)}.`);
  } },
  'ch.exclusivity': { run(S, a) { const c = need(S, a); if (!c) return GONE(); const f = previewExclusivity(S, c.id); if (!f.ok) return no(f.why); cash(S, 'P', -f.cost, 'fee'); c.tries.excl = S.day; if (chance(S, f.odds)) { endExclusivity(S, c, 'The court found cause.'); return ok('Exclusivity is terminated. You may file a plan of your own.'); } log(S, c, 'Motion to terminate exclusivity denied.'); return ok('Denied. The debtor keeps its monopoly on optimism for now.', { granted: false }); } },
  'ch.convert': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); const f = previewConvert(S, c.id, a.to); if (!f.ok) return no(f.why); shut(S, c, 'path');
    if (f.cost) { cash(S, 'P', -f.cost, 'fee'); c.tries.conv = S.day; if (!chance(S, f.odds)) { log(S, c, `Motion to ${f.to === '7' ? 'convert to chapter 7' : 'compel a sale'} denied.`); return ok('Motion denied. The judge would like the parties to keep talking.', { granted: false }); } }
    if (f.to === '363') {
      c.want = '363'; startSale(S, c, f.cost ? 'a creditor asked and the court agreed' : 'the owner chose a sale'); return ok('A sale process is under way.');
    } if (f.to === '7') { toSeven(S, c, f.cost ? 'The case is converted to chapter 7 on a creditor’s motion.' : 'The debtor converts its case to chapter 7.'); return ok(`${c.name} will be liquidated. A trustee has been given the keys.`); }
    c.want = 'plan';
    if (c.stage === 'sale') { c.stage = 'case'; c.sale = null; strike(c, 'stalk', 'auction', 'close'); shut(S, c, 'bid'); } if (!['plan', 'vote'].includes(c.stage)) { strike(c, 'path'); at(S, c, Math.max(2, 26 - (S.day - c.d0)), 'plan', 'Plan and disclosure statement due'); } return ok('We are drafting. It will be long.');
  } },
};

export default {
  actions,
  daily(S) {
    sweep(S);
    for (const c of [...S.cases]) {
      if (c.outcome) { if (c.warrants) warrantsDaily(S, c); continue; } if (c.next != null && S.day >= c.next || S.cos[c.co]?.status !== 'ch11') tick(S, c); if (c.outcome) continue; if (c.ucc?.player) guardCommittee(S, c);
      for (const i of S.cos[c.co].debt) { const D = S.debts[i]; if (D.kind === 'DIP') { D.px = clamp(D.rec, .05, 1); D.ytm = effCpn(S, D); } } // a DIP that will be paid in full in cash is worth its face
    }
  },
  quarterly: (S) => strategic(S),
  weekly(S) { for (const c of [...S.cases]) if (!c.outcome && S.cos[c.co]?.status === 'ch11') caseWeekly(S, c); creditorSelldown(S); },
};
