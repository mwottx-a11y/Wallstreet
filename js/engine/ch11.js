// Bankruptcy court. Owns H.onDistress and everything between the petition and the effective date.
//
//   distress -> (cure period) -> petition -> DIP -> committee -> challenge -> valuation -> { plan | 363 sale | chapter 7 }
//
// Three functions carry the law. dist() asks the core waterfall() what each class is entitled to at a
// given value; evalPlan() asks what a plan actually gives it; planTests() compares the two under section
// 1129. Everything else is calendar, votes and invoices. See docs/CH11_MODEL.md for the simplifications.
import { IND } from '../data/industries.js';
import { FIRMS } from '../data/people.js';
import { HOUSES } from '../data/private.js';
import { rnd, rndn, rrange, rint, chance, pick, clamp, lerp, sig, sum, money, pct, px as fpx, cents, mult, ncdf, hash, mkRng, fmtDate } from './util.js';
import { H } from './hooks.js';
import { news, inbox } from './news.js';
import { ent as entity, isCo, nameOf, cash, income, uid, root, debtsOf, totalDebt, addDebt, moveDebt, reduceDebt, drawDebt, removeDebt, payHolders, moveShares, wipeEquity, cashOutEquity, refreshControl, publicFloat, groupStake, pos, owedBy } from './ledger.js';
import { waterfall, marketEV, estEbitda, trueEbitda, coRev, capital, equityValue, bsCall0, rankName, segEV, segWorth, asSeen, asKnown, street, fundEV, portMV, repriceDebt, setOutlook, oldPx, TOLL } from './valuation.js';
import { genDocs, assignLenders, newCeo } from './state.js';
import { TAX, minCash, effCpn, quoteDebt, issueDebt } from './company.js';
import { account, priceCompany, tradeEq, tradeDebt, tradeGov } from './market.js';
import { absorb, killCompany, settleNew, segBook, goPublic, asListed } from './corp.js';
import * as lmt from './lmt.js';
import * as deals from './deals.js';
import * as legal from './legal.js';
import * as Events from './events.js';

const COUNSEL = 'Octavia Brandreth, restructuring counsel';
const GRACE = 22;          // trading days in thirty calendar days: the usual cure period for a coupon, and about what creditors need to organise over unpaid principal
const LOOKBACK = 520;      // two years: section 548 reaches back this far, and section 546(a) gives the estate as long to sue
const PREF = 65;           // ninety days, for preferences (547)
const INSIDE = 260;        // and a year when the creditor was an insider (547(b)(4)(B))
const SIT = 21.05e-3;      // section 303(b): $21,050 of unsecured claims in all, from three petitioners if there are twelve or more
const RIDE = .25;          // share of trade and other liabilities assumed and paid in the ordinary course (critical vendors, cures)
const TILL = .04;          // lowest spread at which a court will say replacement paper is worth its face
const EVOL = .5;           // equity volatility used to value plan warrants
const ok = (msg, x = {}) => ({ ok: true, msg, ...x }), no = (msg, x = {}) => ({ ok: false, msg, ...x });
const fin = (x) => typeof x === 'number' && isFinite(x);
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
// The rules a case is played by are those of the day it was filed. LAW 2, January 2027: everybody who is owed shares in what the estate recovers, the section 546(e) shelter goes by the kind of payment, a first bidder keeps his
// fee when somebody else defaults, the courts of the Third Circuit rule on that fee, and a credit bid may be limited for cause. A case without the mark is older, and ends as it began. A company taken from an old save files under the new rules.
export const LAW = 2; const fresh = (c) => c.law >= 2, whole = (co, c) => !!co.pv || fresh(c);

// ---------- the bench ----------
// val: weight given to the junior creditors' valuation; chal: sympathy for committee challenges;
// roll: most roll-up tolerated per dollar of new money; pace: multiplier on the calendar; excl: readiness to end exclusivity;
// fee: how often a first bidder is refused a break-up fee, in the two courts that sit in the Third Circuit (feeRule).
export const JUDGES = [
  { name: 'Hon. Perpetua Lindqvist-Oyelaran', city: 'Wilmington', lean: 'debtor', val: .28, chal: -.05, roll: 1.5, pace: .95, excl: .22, fee: .25, blurb: 'Believes in reorganisation the way others believe in the sea. Has never denied a first-day motion and has read all of them.' },
  { name: 'Hon. Barnaby Achterstraat', city: 'Wilmington', lean: 'text', val: .38, chal: .04, roll: 1, pace: 1.1, excl: .32, fee: .55, blurb: 'Reads the statute aloud. Where the statute is silent, so is he, for some time.' },
  { name: 'Hon. Marguerite Desrochers-Quaye', city: 'Houston', lean: 'speed', val: .30, chal: -.08, roll: 2, pace: .78, excl: .25, blurb: 'Confirmed a plan in nineteen hours once and regards the other eighteen as avoidable.' },
  { name: 'Hon. Thaddeus Wrenfield', city: 'Houston', lean: 'lender', val: .20, chal: -.10, roll: 2, pace: .9, excl: .18, blurb: 'Thinks a lien is a promise and a committee is a cost. Both opinions are published.' },
  { name: 'Hon. Ingeborg Castellanos', city: 'New York', lean: 'creditor', val: .46, chal: .10, roll: .75, pace: 1.12, excl: .40, blurb: 'Asks the committee to speak first and the debtor to explain. Keeps a fee examiner and lets him off the lead.' },
  { name: 'Hon. Desmond Pellegrew', city: 'New York', lean: 'valuation', val: .50, chal: .03, roll: 1, pace: 1.2, excl: .33, blurb: 'Once wrote 141 pages on a terminal multiple. Experts lower their voices in his corridor.' },
  { name: 'Hon. Oluwaseun Tarrant', city: 'Newark', lean: 'creditor', val: .42, chal: .08, roll: 1, pace: 1, excl: .36, fee: .4, blurb: 'Counts heads before dollars. Trade creditors from three states have asked to be transferred to her.' },
  { name: 'Hon. Lionel Vanterpool', city: 'Richmond', lean: 'speed', val: .32, chal: -.02, roll: 1.5, pace: .82, excl: .24, blurb: 'Starts at eight, ends at four, and has never seen the need for a second auction.' },
  { name: 'Hon. Cressida Montague-Bello', city: 'Dallas', lean: 'equity', val: .56, chal: .02, roll: 1, pace: 1.05, excl: .38, blurb: 'Has a weakness for owners who turn up in person. Lenders describe the weakness as expensive.' },
  { name: 'Hon. Rufus Applethwaite', city: 'Chicago', lean: 'debtor', val: .34, chal: 0, roll: 1.25, pace: 1.05, excl: .28, blurb: 'Encourages the parties to settle, then encourages them again, then sets the trial for a Friday.' },
];
export const STAGES = { first: 'First days', case: 'Administration', plan: 'Plan on file', vote: 'Solicitation', hearing: 'Voted, awaiting the combined hearing', confirm: 'Confirmed, awaiting effective date', sale: 'Sale process', closed: 'Closed' };
const SPONSORS = HOUSES.slice(6); // funds that buy companies out of court
const VENDORS = ['Ormolu Fastener Company', 'Thrupp & Daughter Freight', 'Quayside Pallet and Crate', 'Pemberwick Retail Properties', 'Hexham Industrial Gases', 'Allied Uniform and Linen', 'Marchbanks Print Works', 'Saltmarsh Staffing', 'The Pension Guaranty Trust', 'Copperfield Logistics', 'Greyfriars Utilities', 'Dovecote Packaging'];

// ---------- lookups ----------
export const caseOf = (S, coId) => S.cases.find((c) => c.co === coId && !c.outcome) || null;
export const caseById = (S, id) => S.cases.find((c) => c.id === id) || (typeof id === 'string' && id.startsWith('pre:') ? preCase(S, id.slice(4)) : null);
const live = (S, id) => { const c = caseById(S, id); return c && !c.outcome && S.cos[c.co]?.status === 'ch11' ? c : null; };
const mine = (S, k) => root(S, k) === 'P';                                  // the player or anything the player controls
const heldBy = (S, D, r) => { let s = 0; for (const k in D.holders) if (root(S, k) === r) s += D.holders[k]; return s; };
const avail = (S, eid) => (isCo(S, eid) ? Math.max(0, S.cos[eid].cash - (H.derivMargin?.(S, S.cos[eid]) || 0)) : S.ents[eid]?.kind === 'credit' ? 1e9 : Math.max(0, account(S, eid).excess)); // nothing bought in court is marginable
const catFor = (S, k) => (isCo(S, k) ? 'inv' : 'trade');
const impOf = (c) => (c.D0 > 5000 ? 3 : c.D0 > 700 ? 2 : 1);
const log = (S, c, t) => { c.log.push({ d: S.day, t }); if (c.log.length > 60) c.log.shift(); };
// What a headline may truthfully say. The newsdesk picks among templates whose claims these support.
export const newsFacts = (c) => ({ type: c.type, rsa: !!c.rsa, balked: !!c.balked, invol: c.by === 'creditors', dip: !!c.dip, prime: !!c.dip?.prime, roll: (c.dip?.roll || 0) > 0, ucc: !!c.ucc });
function wire(S, c, key, tok = {}, o = {}) { return news(S, key, { co: c.name, city: c.court.city, ...tok }, { cos: [c.co], imp: impOf(c), ...o, facts: { ...newsFacts(c), ...o.facts } }); }
function at(S, c, days, ev, label, arg = null) { // the docket: every pending event is a deadline the player can see
  c.deadlines = c.deadlines.filter((x) => x.ev !== ev || ['lit', 'setl', 'r9019'].includes(ev));
  c.deadlines.push({ day: S.day + Math.max(1, Math.round(days)), label, ev, arg }); c.deadlines.sort((a, b) => a.day - b.day); c.next = c.deadlines[0].day;
}
const bidderName = (S, c, b) => { const t = b.by === 'LENDERS' && secTop(S, c), h = t && topHolder(S, t); return h ? nameOf(S, h) : b.name; }; // a headline names whoever leads the lender group
const many = (b) => b.by === 'LENDERS'; // a lender group takes a plural verb. A person called The Player does not
const strike = (c, ...evs) => { c.deadlines = c.deadlines.filter((x) => !evs.includes(x.ev)); };
const pending = (c, ev) => c.deadlines.find((x) => x.ev === ev);

// ---------- the estate ----------
const feeRun = (c, ev) => Math.min(.5 * Math.pow(c.D0 / 100, .75), .0045 * ev);        // professional fees per month, all sides, paid by the estate
const succFee = (c) => .2 + .006 * c.D0;                                               // success and exit fees, paid on the effective date
const rideOf = (c, co) => (c.noRide ? 0 : c.ride != null ? Math.min(c.ride, co.otherL || 0) : RIDE * (co.otherL || 0)); // a trustee assumes nothing. ride: fixed at the petition for a private company, because no buyer takes on what a filing adds (filed)
const NAMES = { R10: 'Super-priority first-out claims', R12: 'Super-priority second-out claims', R14: 'Super-priority third-out claims', R20: 'First lien claims', R30: 'Second lien claims', R40: 'Senior notes claims', R50: 'Subordinated debt claims', R60: 'Recharacterised insider claims' };
// Classes follow the capital structure: one per lien rank, with structurally senior silo lenders and
// double-dip claims classified apart because their legal rights differ. Trade sits beside the notes at
// the same priority, which is where unfair discrimination arguments come from. So does contractually
// subordinated debt (rank 50): against the estate it is one more unsecured claim, and what it collects it
// turns over to the senior notes, not to trade. Only a recharacterised insider loan (rank 60) is truly behind.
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
const unsecured = (k) => k.rank >= 40 && k.rank < 60, subd = (k) => k.rank >= 50 && k.rank < 60, behind = (k) => k.rank >= 60 && k.rank < 99;
const peers = (i, j) => i.rank === j.rank || (i.key === 'GUC' && subd(j)) || (j.key === 'GUC' && subd(i)), junior = (j, i) => j.rank > i.rank && !peers(i, j); // trade is no party to the subordination agreement
function give(cs, out, amt) { // pro rata by claim, capped at par, surplus recycled; returns what is left
  for (let i = 0; i < 8 && amt > 1e-9; i++) {
    const open = cs.filter((k) => k.claim - out[k.key] > 1e-9), W = sum(open, (k) => k.claim); if (!W) break; let used = 0;
    for (const k of open) { const x = Math.min(k.claim - out[k.key], amt * k.claim / W); out[k.key] += x; used += x; }
    amt -= used; if (used < 1e-9) break;
  }
  return amt;
}
function share(cs, out, amt) { // money for unsecured creditors: pro rata, then the subordinated turn theirs over to the senior notes until those are whole; returns what nobody was owed
  const sub = cs.filter(subd), sen = cs.filter((k) => k.rank >= 40 && k.rank < 50 && k.key !== 'GUC'), left = give(cs.filter(unsecured), out, amt), held = sum(sub, (k) => out[k.key]);
  if (held > 1e-9 && sen.length) { const back = give(sen, out, held); for (const k of sub) out[k.key] *= back / held; } return left;
}
// Entitlements in dollars by class at enterprise value V, from the core waterfall. Two court-made
// adjustments sit on top: c.pot, a carve-out the secured lenders agreed to give unsecured creditors in a
// settlement, and c.av, avoidance recoveries, which are not anybody's collateral. o.grant: what a plan gives management, see evalPlan.
export function dist(S, c, V, o = {}) {
  const co = S.cos[c.co], cs = o.cs || classesOf(S, c), av = o.av ?? Math.min(c.av || 0, Math.max(0, co.cash)), ride = rideOf(c, co), g = Math.max(0, (co.otherL || 0) - ride);
  // What an estate recovers is shared by everybody with an unsecured claim, and a secured lender whose collateral falls short has one, for the difference (section 506(a)). Nothing reaches the old shares until he is whole too. The older
  // reckoning, at the end, left him out and could pay an owner back his own dividend. Only listed companies that filed before LAW 2 still use it.
  const all = whole(co, c), avs = av + (o.more || 0), pool = Math.max(0, co.cash) - av + Math.max(0, portMV(S, co)); // more: recoveries somebody else would still have to win
  const wf = waterfall(S, co, { ev: Math.max(0, V), cash: pool, admin: (o.admin ?? succFee(c) + ride) + (o.grant || 0) + Math.max(0, -co.cash), other: o.other ?? g, unenc: o.unenc ?? null, debts: o.debts || null, clear: all ? avs : 0 });
  const got = {}; for (const r of wf.rows) got[r.id] = r.got;
  const out = {}; for (const k of cs) out[k.key] = sum(k.debts, (i) => got[i] || 0) + (k.key === 'GUC' ? (wf.guc || 0) * k.other : 0);
  out.EQ = wf.eq; // a junior DIP loan's superpriority claim (364(c)(1)) over unencumbered value is dealt with in waterfall()
  let pot = o.pot ?? c.pot ?? 0; const sec = cs.filter((k) => k.rank >= 10 && k.rank < 40), carve = (l, amt) => { // l: the classes whose collateral pays for it
    const have = sum(l, (k) => out[k.key]), take = Math.min(amt, have * .5); if (take > 1e-9) { const f = (take - share(cs, out, take)) / have; for (const k of l) out[k.key] *= 1 - f; } };
  if (o.pot == null) for (const x of c.pots || []) { const l = sec.filter((k) => k.debts.some((i) => x.ids.includes(i))); if (l.length) { carve(l, Math.min(x.amt, pot)); pot -= x.amt; } } // the lenders who settle pay for it; the ones they did it to do not
  if (pot > 0) carve(sec, pot);
  if (avs > 0 && !all) out.EQ += give(cs.filter(behind), out, share(cs, out, avs));
  out.admin = wf.admin; return out;
}
export const recovery = (S, c, debtId, V = base(S, c)) => { const cs = classesOf(S, c), k = cs.find((x) => x.debts.includes(debtId)); return k ? dist(S, c, V, { cs })[k.key] / k.claim : 0; }; // fraction of face, for one tranche, by the bare waterfall
export function payout(S, c, debtId, V = base(S, c)) { // the same as a holder would see it: what counsel's plan struck at V gives the tranche once management has its shares, or a sale at that price if one is running
  const cs = classesOf(S, c), k = cs.find((x) => x.debts.includes(debtId)); if (!k) return 0; if (c.stage === 'sale') { const X = closing(S, c), l = classesOf(X.S, X.c), w = c.sale?.win; return dist(X.S, X.c, V, { cs: l, more: X.more, admin: succFee(c) + (w ? breakFee(S, c, w.by) : 0) + .01 * V })[k.key] / k.claim; } const p = c.stage === 'sale' || pending(c, 'liq') ? null : planTemplate(S, c, 'debtor', { ev: V, tip: false }); return dist(S, c, V, { cs, grant: p ? evalPlan(S, c, p, V, cs).grant : 0 })[k.key] / k.claim;
}
const recs = (cs, d) => { const r = {}; for (const k of cs) r[k.key] = k.claim > 0 ? d[k.key] / k.claim : 0; return r; };

// ---------- valuation ----------
const base = (S, c) => marketEV(S, S.cos[c.co]);
// The two experts make up their minds once per bankruptcy, not on the day the reports are exchanged, so a plan previewed
// before anything is filed is judged by the same two numbers afterwards. Asking changes nothing.
function experts(S, c) { if (c.valuation?.kd) return c.valuation; const n = S.cos[c.co]?.ch || 0, r = mkRng(hash(`${S.seed}|experts|${c.co}|${c.id && !c.pre ? n : n + 1}`)); return { kc: null, ...c.valuation, kd: sig(rrange(r, .90, 1.0), 3), ku: sig(rrange(r, 1.12, 1.38), 3) }; }
const courtK = (S, c) => { const v = experts(S, c); return v.kc ?? lerp(v.kd, v.ku, clamp(c.court.judge.val + (c.tilt || 0), .05, .9)); };
export function viewEV(S, c, who = 'court') { // what each side's expert says the business is worth today
  const v = experts(S, c), b = base(S, c);
  return b * (who === 'court' ? courtK(S, c) : who === 'ucc' ? v.ku : who === 'market' ? 1 : who === 'plan' ? (v.kc ?? (dist(S, c, b * courtK(S, c)).EQ > .002 * b ? courtK(S, c) : lerp(v.kd, courtK(S, c), .7))) : v.kd); // 'plan': where a debtor that has talked to its creditors ends up, which is the court's number once there is one, and the court's likely number if the old shares would be owed something at it, because then they vote
}
// Chapter 7 value: hard assets and receivables at auction-room prices plus a little for the brand.
export function liquidation(S, co) {
  const rows = co.segs.map((s) => { const b = segBook(co, s), ev = Math.max(0, segWorth(S, co, s)); return { seg: s.name, ev, v: clamp(.16 * ev + .34 * b.ppe + .45 * Math.max(0, b.nwc), .10 * ev, .68 * ev) }; });
  const ev = marketEV(S, co), gross = Math.min(.7 * ev, sum(rows, (r) => r.v) * clamp(1.05 - .06 * S.mac.cr, .75, 1.02) * Math.pow(clamp(ev / Math.max(fundEV(S, co), 1e-6), .2, 1.2), .7)); // when nobody wants the business, few want its forklifts
  return { gross, trustee: gross * .06 + .1, net: gross * .94, rows };
}
export const liquidationValue = (S, co) => { co = typeof co === 'string' ? S.cos[co] : co; return co && co.status !== 'dead' ? liquidation(S, co).gross : 0; };
const dist7 = (S, c, cs, o = {}) => { const co = S.cos[c.co], L = liquidation(S, co); return dist(S, c, L.gross, { cs, admin: L.trustee, other: co.otherL || 0, ...o }); }; // a settlement the judge has approved binds the trustee as well, so c.pot counts here too
export function fulcrumOf(S, c, V = viewEV(S, c)) { // the class where value runs out
  const cs = classesOf(S, c).filter((k) => k.key !== 'DIP' && k.key !== 'EQ'), r = recs(cs, dist(S, c, V, { pot: 0 })); // before any carve-out: a gift from the seniors does not make them the fulcrum
  return (cs.find((k) => r[k.key] < .995 && r[k.key] > .02) || cs.find((k) => r[k.key] < .995) || { key: 'EQ' }).key;
}

// ---------- plans ----------
// plan = { by, as, ev, exit:{amt,cpn,T}, tb:{cpn,T}, tr:{KEY:{cash,debt,eq,war,rein}}, war:{k,T}, rights:{amt,disc,to,backstop,fee}|null, mip, nv:{by,amt,test,max}|null, trap:[keys] }
//   cash/debt in $m for the class; eq and war are fractions of the new common before dilution by the rights
//   offering, backstop fee and new value; rein leaves the class unimpaired. Coupons are spreads over the policy rate.
const T0 = () => ({ cash: 0, debt: 0, eq: 0, war: 0, rein: false });
const paperSpread = (S, D, V) => sig((TILL + .07 * Math.max(0, D / Math.max(V, 1e-6) - .3)) * (.8 + .2 * clamp(S.mac.cr, .8, 2.5)), 4);
function facts(S, c, cs) { const co = S.cos[c.co]; return { co, inv: Math.max(0, portMV(S, co)), dip: cs.find((k) => k.key === 'DIP')?.claim || 0, succ: succFee(c), ride: rideOf(c, co) }; }

// The standard plan gives each class what the waterfall would. Management's shares are a cost of getting out, like the success fee, so whoever is last
// in line pays for them; what they are worth depends on the plan that grants them, so it is drawn again until the two agree, which takes two or three goes.
export function planTemplate(S, c, by = 'debtor', o = {}) {
  if (typeof c === 'string') c = caseById(S, c); const cs = classesOf(S, c); let p, G = 0;
  for (let i = 0; i < 12; i++) { p = drawPlan(S, c, by, o, cs, G); const g = evalPlan(S, c, p, p.ev, cs).grant; if (Math.abs(g - G) < 1e-8 * p.ev) break; G = g; } return p;
}
function drawPlan(S, c, by, o, cs, grant) {
  const F = facts(S, c, cs), co = F.co, V = o.ev ?? viewEV(S, c, by === 'ucc' && !c.valuation?.kc ? 'ucc' : 'plan'), ent = dist(S, c, V, { cs, grant }), e = Math.max(0, estEbitda(co));
  const cap = e > 0 ? Math.min(clamp(IND[co.ind].lev * .85, 1.2, 4.2) * e, .5 * V) : .18 * V, tr = {}, left = { ...ent };
  for (const k of cs) if (k.key !== 'DIP') tr[k.key] = T0();
  let need = F.dip + F.succ + minCash(co) * 2.5 - co.cash;
  if (tr.GUC && o.ride) { tr.GUC.rein = true; left.GUC = 0; }                             // prepackaged cases leave trade alone, because trade can stop delivering
  else if (tr.GUC && ent.GUC > 0 && ent.GUC < .04 * V) { tr.GUC.cash = ent.GUC; left.GUC = 0; need += ent.GUC; }
  let nv = null;
  if (by === 'equity' || o.nv) { const who = o.nvBy || c.owner; nv = { by: who, amt: sig(o.nv || .12 * V, 4), test: o.test ?? (!!c.owner && root(S, who) === c.owner && !c.excl.ended) }; /* LaSalle: while exclusivity runs, an owner's stake is exposed to the market */ nv.max = sig(nv.amt * 1.25, 4); need -= nv.amt; }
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
  const to = cs.filter((k) => k.key !== 'DIP' && k.key !== 'EQ' && tr[k.key].eq > 1e-9 && !trap.includes(k.key)).sort((a, b) => tr[b.key].eq - tr[a.key].eq)[0]; if (!to) { X += R; R = 0; } // cheap shares for a class that is paid without them would be more than payment in full
  const D = X + sum(cs, (k) => (tr[k.key]?.debt || 0) + (tr[k.key]?.rein && k.debts.length ? k.claim : 0)), cpn = sig(paperSpread(S, D, V) + .003, 3);              // struck a little wide, so that it is still worth par on the day
  const trapped = sum(trap, (k) => tr[k].eq); const plan = { by, as: o.as || null, ev: V, exit: { amt: X, cpn, T: 5 }, tb: { cpn, T: 5 }, tr, war: { k: 1.5, T: 4 }, rights: R > 1e-6 && to ? { amt: R, disc: .25, to: to.key, backstop: topHolder(S, to), fee: .08 } : null, mip: .08, nv, trap, seen: seenBy(c) };
  // A rights offering, warrants and a tip all come out of the same shares, and the discount on the rights is worth money to the class they are offered to. So the
  // shares are dealt by what each class then ends up with: one owed payment in full gets as many as that takes, and those behind it divide the rest as the waterfall would.
  const full = eqs.filter(covered), rest = eqs.filter((k) => !covered(k)); if (full.length && rest.length || plan.rights && eqs.length > 1) {
    const x = evalPlan(S, c, plan, V, cs), pool = x.dil * x.eqVal, RV = plan.rights ? x.cls[plan.rights.to].parts.rights : 0, T = pool * (1 - trapped) + RV, F0 = sum(full, (k) => left[k.key]), L0 = sum(rest, (k) => left[k.key]), a = F0 > 0 ? (L0 > 0 ? Math.min(1, T / F0) : T / F0) : 0, r = L0 > 0 ? Math.max(0, T - a * F0) / L0 : 0;
    const get = eqs.map((k) => Math.max(0, left[k.key] * (full.includes(k) ? a : r) - (plan.rights?.to === k.key ? RV : 0))), all = sum(get); if (all > 1e-9) eqs.forEach((k, i) => { tr[k.key].eq = (1 - trapped) * get[i] / all; });
  }
  if (o.ev == null) { plan.auto = {}; for (const k of ['tip', 'ride', 'test', 'rights', 'tipSize', 'nvBy']) if (o[k] != null) plan.auto[k] = o[k]; if (nv) Object.assign(plan.auto, { nv: nv.amt, nvBy: nv.by, test: nv.test }); plan.basis = by === 'ucc' ? 'ucc' : 'plan'; if (by === 'equity') plan.tpl = 'equity'; } // counsel will conform this draft to current value; one struck at a value somebody chose stays there
  return plan;
}
const seenBy = (c) => ({ av: c.av || 0, pot: c.pot || 0, n: (c.pots || []).length }); // what the estate's lawsuits had brought in when a plan was struck. Later money is passed down on top of it, see passDown
const topHolder = (S, k, not = 'P') => { const m = {}; for (const i of k.debts) { const h = S.debts[i].holders; for (const e in h) if (S.ents[e]?.kind === 'credit' && e !== not) m[e] = (m[e] || 0) + h[e]; } return Object.keys(m).sort((a, b) => m[b] - m[a])[0] || null; };

// Tidies a plan from the outside world. Returns {plan} or {err}.
function normPlan(S, c, p) {
  if (!p || typeof p !== 'object' || !p.tr || typeof p.tr !== 'object') return { err: 'That is not a plan. A plan says who gets what.' };
  const cs = classesOf(S, c), bad = []; const n = (x, d, lo, hi) => { if (x == null) return d; if (!fin(x)) { bad.push(1); return d; } return clamp(x, lo, hi); };
  const q = {
    by: typeof p.by === 'string' ? p.by : 'P', as: null, ev: n(p.ev, viewEV(S, c, 'debtor'), 1e-3, 1e8), exit: { amt: n(p.exit?.amt, 0, 0, 1e8), cpn: n(p.exit?.cpn, .05, 0, .2), T: n(p.exit?.T, 5, 1, 10) },
    tb: { cpn: n(p.tb?.cpn, .05, 0, .2), T: n(p.tb?.T, 5, 1, 12) }, tr: {}, war: { k: n(p.war?.k, 1.5, .5, 10), T: n(p.war?.T, 4, 1, 7) }, rights: null, mip: n(p.mip, .08, 0, .15), nv: null, trap: [], seen: p.seen && ['av', 'pot', 'n'].every((k) => fin(p.seen[k]) && p.seen[k] >= 0) ? { av: Math.min(p.seen.av, c.av || 0), pot: Math.min(p.seen.pot, c.pot || 0), n: Math.min(p.seen.n, (c.pots || []).length) } : seenBy(c)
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
  if (p.auto && typeof p.auto === 'object' && ['plan', 'court', 'ucc'].includes(p.basis)) { q.auto = {}; for (const k of ['tip', 'ride', 'test', 'rights']) if (typeof p.auto[k] === 'boolean') q.auto[k] = p.auto[k]; for (const k of ['tipSize', 'nv']) if (fin(p.auto[k])) q.auto[k] = Math.max(0, p.auto[k]); if (p.auto.nvBy && mine(S, p.auto.nvBy)) q.auto.nvBy = p.auto.nvBy; q.basis = p.basis; if (p.tpl === 'equity') q.tpl = 'equity'; } // counsel's own draft stays counsel's to conform
  if (bad.length) return { err: 'Some of those figures are not figures.' };
  if (s > 0 && Math.abs(s - 1) > .02) return { err: `The new equity adds up to ${pct(s, 0)}. It is customary to stop at 100%.` };
  if (s > 0) for (const k in q.tr) q.tr[k].eq /= s; else if (!q.rights && !q.nv) return { err: 'Nobody has been given the company. Somebody has to own it.' };
  return { plan: q };
}

// What the plan is worth to each class if the business is worth V. Share counts are fixed at the
// plan's own value; V then decides whether that was generous. Management's part (p.mip) comes off the top, here and nowhere else: every
// share fraction this returns is of all the new shares, and with management's they add up to one. The rights offering and new value buy at the
// price a share is worth at plan value, so what they get is what they paid for, and it is the classes that bear the grant. grant is its value.
export function evalPlan(S, c, p, V = p.ev, cs = classesOf(S, c)) {
  const F = facts(S, c, cs), co = F.co, R = p.rights?.amt || 0, N = p.nv?.amt || 0, fee = p.fee || 0; let out = 0, tb = 0, rein = 0, trade = 0, w = 0;
  for (const k of cs) { const t = p.tr[k.key]; if (!t) continue; if (t.rein) { rein += k.claim - k.other; trade += k.other; } else { out += t.cash; tb += t.debt; w += t.war; } }
  const keep = co.cash + p.exit.amt + R + N - F.dip - F.succ - fee - out, D = p.exit.amt + tb + rein;
  const inner = (V) => { const ltv = D / Math.max(V, 1e-6), fair = paperSpread(S, D, V), dpx = clamp(1 - Math.max(0, ltv - .65) * .9 - Math.max(0, fair - p.tb.cpn) * Math.min(p.tb.T, 5) * .8, .3, 1); const E = V + F.inv + keep - p.exit.amt - tb * dpx - rein - trade - F.ride; return { E, dpx, ltv }; };
  const at0 = inner(p.ev), E0 = Math.max(at0.E, 1e-6), z = inner(V), E = Math.max(z.E, 0), warr = (E) => (w > 0 && E > 0 ? Math.min(w * bsCall0(E, p.war.k * E0, EVOL * Math.sqrt(p.war.T)), E) : 0), S0 = Math.max(E0 - warr(E0), 1e-6), mip = p.mip || 0, g = 1 - mip;
  let f = p.rights ? R / ((1 - p.rights.disc) * S0) : 0, bk = p.rights ? f * p.rights.fee : 0, nv = p.nv ? p.nv.share ?? N / S0 : 0; const tot = f + bk + nv, held = sum(Object.values(p.tr), (t) => t.eq), top = held > 1e-9 ? .98 * g : g; if (tot > top || tot > 0 && held <= 1e-9) { f *= top / tot; bk *= top / tot; nv *= top / tot; } // if no class takes shares, those who pay for them have them all
  const W = warr(E), eqVal = E - W, dil = g - f - bk - nv, cls = {};
  for (const k of cs) {
    const t = p.tr[k.key]; if (!t) continue; const sh = t.eq * dil, rv = p.rights?.to === k.key ? Math.max(0, f * eqVal - R) : 0;
    const parts = { cash: t.cash, debt: t.debt * z.dpx, eq: sh * eqVal, war: w > 0 ? W * t.war / w : 0, rights: rv, rein: t.rein ? k.claim : 0 }, value = sum(Object.values(parts));
    cls[k.key] = { value, rec: k.claim > 0 ? value / k.claim : 0, share: sh, parts };
  }
  return { V, E: z.E, eqVal, keep, D, ltv: z.ltv, dpx: z.dpx, cls, f, bk, nv, dil, mip, grant: mip * eqVal, backstopFee: bk * eqVal, nvGain: nv * eqVal - N, admin: F.dip + F.succ + F.ride + fee, total: V + F.inv + co.cash, E0: at0.E };
}

// ---------- the estate's lawsuits, when the case ends before the trial ----------
// A cause of action is property of the estate until it is tried, sold, settled or released, and neither a closing nor a confirmation hearing waits
// for a trial. What is still in litigation that day is settled there, at the fair figure less the cost and the delay of trying it (section
// 1123(b)(3)(A), Rule 9019), and the money goes to the estate, for everybody with an unsecured claim. The one defendant who is not settled with is the player, because nobody has
// asked him: that claim passes to a litigation trust, whose funder advances the same figure against it, and it goes to trial after the case.
const STEPS = .85, TALKS = .72; // TALKS: how often defendants and a committee without the player come to terms when they first meet
const closeAt = (S, c, i) => { const cut = carved(S, i); let x = i.st === 'agreed' ? i.deal.amt : valOf(S, c, i) * fairDeal(S, c, i) * STEPS; if (fresh(c) && i.floor && i.st !== 'agreed' && x <= i.floor * 1.05) x = 1.1 * i.floor; /* a judge who has refused a sum does not approve it the same week: see blessing */ return sig(Math.max(0, Math.min(x, !cut && i.def && entity(S, i.def) && !mine(S, i.def) ? avail(S, i.def) : 1e9)), 3); };
const prefOdds = (f) => (f.recent ? .72 * (f.cov > 1.3 ? .7 : 1) : .47 * clamp(1.9 - f.cov, .25, 1)), prefWorth = (S, c) => (S.cos[c.co].insPref?.length || S.cos[c.co].lmt?.length ? STEPS * sum(insiderPrefs(S, S.cos[c.co], c), (f) => f.net * prefOdds(f)) : 0); // before anybody has sued
function claimsDue(S, c) { // [{amt, ids, cut}] in litigation or signed for, and, until the committee has decided, what it will decide to file. cut: carved out of collateral
  if (!c.challenge) { const x = c.type === 'prepack' ? 0 : prefWorth(S, c); return x > .005 ? [{ amt: x, ids: null, cut: false }] : []; } const deciding = pending(c, 'inv') || pending(c, 'fileall');
  return c.challenge.items.filter((i) => i.st === 'filed' || i.st === 'agreed' || deciding && i.st === 'open' && !i.held && i.merit * i.val > i.cost * 1.6).map((i) => ({ amt: closeAt(S, c, i), ids: i.ids || (i.debt ? [i.debt] : null), cut: carved(S, i) })).filter((x) => x.amt > .005);
}
function expecting(S, c, p = null, l = claimsDue(S, c)) { // the estate as it will stand at the hearing or the closing, those claims turned into money. A shallow copy, for looking at
  const co = S.cos[c.co], cut = l.filter((x) => x.cut), av = sum(l.filter((x) => !x.cut), (x) => x.amt), was = seenBy(c); if (!l.length) return { S, c, p: p && passDown(S, c, p, was), amt: 0 };
  const c2 = { ...c, av: was.av + av, pot: was.pot + sum(cut, (x) => x.amt), pots: [...(c.pots || []), ...cut.filter((x) => x.ids).map(({ amt, ids }) => ({ amt, ids }))] }, S2 = withCo(S, { ...co, cash: co.cash + av }); return { S: S2, c: c2, p: p && passDown(S2, c2, p, was), amt: sum(l, (x) => x.amt) };
}
// Whatever the lawsuits have brought in since a plan was struck belongs to unsecured creditors under that plan too, and not to the people who will
// own the company. Cash is paid out on top of the plan's own terms; a carve-out moves a slice of the paying lenders' treatment across.
function passDown(S, c, p, was = seenBy(c)) {
  const old = p.seen || was, now = seenBy(c), av = now.av - old.av, pot = now.pot - old.pot; if (av < .005 && pot < .005) return p; const cs = classesOf(S, c), co = S.cos[c.co], q = JSON.parse(JSON.stringify(p)), ev = evalPlan(withCo(S, { ...co, cash: co.cash - Math.max(0, av) }), c, p, p.ev, cs); q.seen = now;
  const open = (f) => cs.filter((k) => f(k) && q.tr[k.key] && !q.tr[k.key].rein).map((k) => ({ ...k, claim: Math.max(0, k.claim - ev.cls[k.key].value) })).filter((k) => k.claim > 1e-9), U = open(unsecured), split = (x, u = U) => { const o = Object.fromEntries(u.map((k) => [k.key, 0])); share(u, o, x); return o; }, due = (q.due = { ...(p.due || {}) });
  if (av > .005) { const o = split(av, whole(co, c) ? open((k) => k.rank >= 10 && k.rank < 60).map((k) => (k.rank < 40 ? { ...k, rank: 40 } : k)) : U); // a secured lender who is short has an unsecured claim for the rest: see dist
    for (const k in o) { q.tr[k].cash += o[k]; due[k] = (due[k] || 0) + o[k]; } }
  const l = (c.pots || []).slice(old.n), rest = pot - sum(l, (x) => x.amt); for (const x of rest > .005 ? [...l, { amt: rest, ids: null }] : l) {
    const L = cs.filter((k) => k.rank >= 10 && k.rank < 40 && k.key !== 'DIP' && q.tr[k.key] && !q.tr[k.key].rein && (!x.ids || k.debts.some((i) => x.ids.includes(i))) && ev.cls[k.key].value > 1e-6), have = sum(L, (k) => ev.cls[k.key].value), o = split(Math.min(x.amt, have * .5)), t = sum(Object.values(o)); if (t < 1e-6) continue;
    for (const k of L) for (const f of ['cash', 'debt', 'eq', 'war']) { const y = q.tr[k.key][f] * t / have; q.tr[k.key][f] -= y; for (const u in o) q.tr[u][f] += y * o[u] / t; }
  }
  return q;
}
function closeClaims(S, c, where) {
  const say = [], trust = `The ${c.name} Litigation Trust`;
  for (const i of c.challenge?.items || []) {
    if (i.st !== 'filed') continue; const x = closeAt(S, c, i), you = !!i.def && mine(S, i.def) && !carved(S, i) && S.cos[i.def]?.status !== 'dead', tr = c.deadlines.find((d) => d.ev === 'lit' && d.arg === i.id)?.day ?? S.day + 60, told = c.ucc?.player || defends(S, c, i); delete i.offer; shut(S, c, 'def' + i.id); shut(S, c, 'off' + i.id); c.deadlines = c.deadlines.filter((d) => d.arg !== i.id);
    if (you) {
      const s = legal.fileSuit(S, { plf: 'PUB', who: trust, dft: i.def, co: c.co, amt: i.val, merit: i.p, quoted: i.merit, days: Math.max(20, tr - S.day), title: `${trust} v. ${nameOf(S, i.def)}`, quiet: true }); i.st = 'trust'; i.res = x; i.suit = s?.id ?? null; cash(S, c.co, x, 'other'); c.av = (c.av || 0) + x;
      log(S, c, `${cap1(KIND[i.kind])} against ${nameOf(S, i.def)} passes to a litigation trust ${where}. A funder advances ${fresh(c) ? 'the estate' : 'unsecured creditors'} ${money(x)} against it.`); say.push(`${i.title}. Nothing was signed, so the claim against ${i.def === 'P' ? 'you' : nameOf(S, i.def)} does not end here. It passes to a litigation trust, and ${fresh(c) ? 'the estate has' : 'unsecured creditors have'} been advanced ${money(x)} on the strength of it. The trial is still on ${fmtDate(S, s?.due ?? tr)}, and you can settle before then from the list of your litigation.`);
    } else if (x > .005) { i.st = 'settled'; i.res = x; collect(S, c, i, x); log(S, c, `${cap1(KIND[i.kind])} settled at ${money(x)} ${where}: the trial would have come too late.`); if (told) say.push(`${i.title}. Settled at ${money(x)}, ${carved(S, i) ? 'set aside for unsecured creditors out of those lenders’ recovery' : 'paid to the estate'}, because the trial would have come too late.`); } else i.st = 'released';
  }
  if (say.length) letter(S, c, null, { pause: false, keep: true, subj: `${c.name}: the claims that were not tried in time`, body: say.join('\n\n') });
}
function endOf(S, c) { // the day the case stops waiting for its lawsuits, as far as the calendar shows it
  const x = pending(c, 'close') || pending(c, 'count'); if (x) return { day: x.day, sale: c.stage === 'sale' }; const a = pending(c, 'auction'); if (a) return { day: a.day + 6, sale: true }; const v = pending(c, 'vote'); return v ? { day: Math.round(v.day + 23 * c.court.judge.pace), sale: false } : null;
}
function overtaken(S, c, i) { // null, or what becomes of a claim whose trial would come after that day
  const e = endOf(S, c), t = c.deadlines.find((d) => d.ev === 'lit' && d.arg === i.id)?.day ?? S.day + Math.round(71 * c.court.judge.pace); return e && t >= e.day && ['open', 'filed'].includes(i.st) ? { ...e, trial: t, amt: closeAt(S, c, i), trust: !!i.def && mine(S, i.def) && !carved(S, i) } : null;
}

// ---------- what a company's creditors will probably get ----------
// One estimate, for everybody who prices the paper of a case and for every page that says what it will pay: the loans (repriceDebt), suppliers' claims in court (previewClaims) and before it (tradeClaims), the pieces a
// lender offers (loanPx), and the recoveries on the page. When each had a reckoning of its own, whichever had been left behind was bought.
//   BIDS   what the hammer brings, over what the page says the business is worth: five prices equally likely, measured. NAMED: the same over what it was worth on the day the bidders did their sums, which is the day the first of them is named (sale.at), for a
//          case in which nobody but the player has opened. OPENED: what an opening bid says about the price, because whoever makes it opens at 80% to 90% of the most he would pay: so much of it, so much besides, and five misses equally likely. Fitted on 279 sales
//   PLANS  a case on its way to a plan: v, what the plan turns out to be worth over the same plan at today's value; sold, how many of them are sold in the end after all, and at what (late); pre, how many companies in trouble file with the votes already in, and pay their suppliers
//          in full; turn, trading days from an offer the board cannot ignore to the money. Fitted on some 260 cases that nobody interfered with
//   BACK   what is had back from an owner, over what his creditors hoped for before anybody sued (pv.av)
//   FLAWS  what the lenders give up to the unsecured, on average, for whatever is wrong with their liens, as a share of the business
//   ADDS   what a filing adds to what is owed without security, as a share of the business: see filed
//   LATE   what still comes in between the hammer and the closing, on average, as a share of the business: a quarter's cash, a lawsuit settled for more than it had been put at
//   HAGGLE what the buyer of a supplier's claim keeps for his trouble, until the first bidder is named and from then to the hammer, on top of what any buyer of paper in court asks for the wait. Once the votes are in, or the hammer is down, there is little to be troubled about
const BIDS = [.96, 1.06, 1.12, 1.19, 1.29], NAMED = [1.06, 1.11, 1.14, 1.17, 1.22], OPENED = { of: .84, plus: .325, miss: [-.067, -.021, .004, .024, .06] }, PLANS = { v: 1.05, sold: .25, sealed: .02, late: 1.08, pre: .25, turn: 62 }, BACK = 1.9, FLAWS = .01, ADDS = { fam: [.06, .18], esop: [.06, .18], ven: [.15, .35], any: [.18, .55] }, HAGGLE = { sale: .05, named: .02, plan: .05, votes: .005, hammer: 0 }, LATE = .0025;
// Listed companies had none of this until January 2027. Their paper was priced for the whole of a case as if the money were nine tenths of a year away and the business worth .93 of today's value, whatever the docket said, so whoever bought after the hammer, after a plan was confirmed
// or while the ballots were out had back 20% to 100% more than he had paid in a week or a quarter. The same estimate now serves them, with figures of their own (LISTED), fitted on 686 cases in 52 worlds that nobody interfered with: their auctions bring less than private ones, their
// value slides at first (slide), and what a committee finds is small beside their debts.
//   v: what the new shares open at, over the same plan at that day's value.   turn: trading days to the money by kind of case, for the evening of the petition, before there is a docket.   sold: how many end in a sale after all.   flaws, prefs: as FLAWS, and what suppliers give back
const LISTED = { bids: [.75, .84, .895, .95, 1.035], named: [.765, .865, .915, .96, 1.02], opened: { of: .98, plus: .09, miss: [-.075, -.05, .01, .038, .077] }, turn: { prepack: 45, prenegotiated: 120, 363: 62, 'free-fall': 200 }, sold: { case: .5, prenegotiated: .13, plan: .26, vote: .22, sealed: .04 }, flaws: .004, prefs: .002, v: 1.05, toll: .17 };
const addsOf = (co) => ADDS[co.pv?.own] || ADDS.any;
// A company that has run out of money has run out of other people's first. On the day it files the unsecured pool is no longer what the last accounts say: bills held back for ninety days, the damages of leases it gives up (capped, section 502(b)(6)) and of contracts it breaks (section
// 365(g)), severance and notice pay, customers' deposits. A listed company's accounts carry most of that already, and its cases are left as they were. Families keep fewer rented sites and pay people they meet at church.
function filed(S, c, co) { c.ride = sig(RIDE * (co.otherL || 0), 6); const x = sig(rrange(S, ...addsOf(co)) * base(S, c), 4); co.otherL += x; c.adds = x; log(S, c, `Unpaid bills, severance, and leases and contracts the company will give up add about ${money(x)} of unsecured claims to what the accounts showed.`); }
export const adds = (S, co) => sum(addsOf(co)) / 2 * marketEV(S, co); // before the day, as anybody would guess it
const recMean = (l) => { const o = {}; for (const r of l) for (const k in r) o[k] = (o[k] || 0) + r[k] / l.length; return o; }, blend = (a, b, w) => { const o = {}; for (const k in { ...a, ...b }) o[k] = a[k] == null ? b[k] : b[k] == null ? a[k] : a[k] + (b[k] - a[k]) * w; return o; };
// The estate on the day the money is divided, as far as anybody can say: its lawsuits turned into money, or, until a committee has looked, what such lawsuits usually bring
const unread = (S, c) => { const pv = S.cos[c.co].pv; return !c.challenge && c.type !== 'prepack' && (pv ? !!pending(c, 'ucc') : !c.ucc && S.day - c.d0 < 30); }; // no committee has looked at it yet
const hopes = (S, c) => { const co = S.cos[c.co]; return co.pv ? BACK * (co.pv.av || 0) : dues(S, co, c) + LISTED.prefs * base(S, c); }, faults = (S, c) => (S.cos[c.co].pv ? FLAWS : LISTED.flaws) * base(S, c);
function closing(S, c) { if (!unread(S, c)) return { ...expecting(S, c), more: 0 }; return { ...expecting(S, { ...c, pot: (c.pot || 0) + faults(S, c) }), more: hopes(S, c) }; }
const soldAt = (S, c, X, cs, V, admin) => { const D = V.map((v) => dist(X.S, X.c, v, { cs, more: X.more, admin: admin(v) })); return { l: D.map((d) => recs(cs, d)), eq: sum(D, (d) => d.EQ) / D.length }; }, costs = (S, c, win = null) => (v) => succFee(c) + .01 * v + (win ? breakFee(S, c, win.by) : .005 * v); // what the business earns until then about pays the lawyers. One sale in six pays a first bidder his fee
// What the plan would give each class. A plan somebody else has filed, or whose votes are counted, speaks for itself; one the player drew says only what he would like, and nobody pays for that, so counsel's standard one is read instead
function planned(S, c) {
  const co = S.cos[c.co], b = base(S, c), l = claimsDue(S, c), look = unread(S, c) ? [{ amt: hopes(S, c), ids: null, cut: false }, { amt: faults(S, c), ids: null, cut: true }] : [];
  const on = c.plans.find((x) => x.sealed || c.pre && (c.owner !== 'P' || co.sol?.auto)) || c.plans.find((x) => x.live && x.by !== 'P' && (x.auto || c.owner !== 'P')), p = on || draftPlan(S, c).plan, Y = expecting(S, c, filled(p, classesOf(S, c)), [...l, ...look].filter((x) => x.amt > .005)), cs = classesOf(Y.S, Y.c), e = evalPlan(Y.S, Y.c, Y.p, (co.pv ? PLANS.v : LISTED.v * later(S, c, planDay(S, c))) * b, cs), more = co.pv || on?.sealed ? {} : stretch(Y.S, Y.c, cs, later(S, c, planDay(S, c)) * b, planDay(S, c));
  return { r: Object.fromEntries(cs.map((k) => [k.key, k.key === 'DIP' ? 1 : co.pv || on?.sealed ? e.cls[k.key]?.rec || 0 : clamp((e.cls[k.key]?.rec || 0) + (more[k.key] || 0), 0, 1)])), eq: e.cls.EQ?.value || 0, sealed: !!on?.sealed || !!c.pre };
}
// Value will not stand still until the hearing, and counsel redraws the plan to it. A class at the edge of the money gains more from a good quarter than it loses from a bad one, and one that is nearly whole the other way about: what the spread adds to each, or takes off.
const later = (S, c, days) => slide(S, c, days) * Math.exp(S.cos[c.co].sent * (Math.pow(.985, Math.floor(days / 5)) - 1)); // and the gloom wears off, as ahead() has it
function stretch(S, c, cs, V, days) { const sd = Math.sqrt(drift(S) ** 2 * days + RESULTS * days / 65), at = (v) => recs(cs, dist(S, c, v, { cs })), m = at(V), l = recMean([-1.28, -.524, 0, .524, 1.28].map((z) => at(V * Math.exp(z * sd)))), o = {}; for (const k in m) o[k] = l[k] - m[k]; return o; }
function planDay(S, c) { const pc = c.court.judge.pace; if (c.pre) return pending(c, 'count').day - S.day + 9 + 32 * pc; for (const [ev, more] of [['eff', 0], ['count', 9], ['vote', 9 + 23 * pc], ['plan', 9 + 50 * pc], ['path', 10 + 50 * pc]]) { const x = pending(c, ev); if (x) return x.day - S.day + more; } return S.cos[c.co].pv ? 70 : LISTED.turn[c.type]; } // trading days until a plan pays, as far as the calendar shows it
// {on: 'sale' | 'named' | 'hammer' | 'plan' | 'liq', fixed (what will be paid is known: a price that won, a plan confirmed, a trustee), T (years to the money), price, cls: {class: cents, likely}, sold: {class: cents, if it is sold}, lo, hi (a poor sale, a good one), eq, rec: {loan: cents}, pay: {class: what is paid for it today}, loan: {loan: the same}}. null for a listed company that is not in court. Pure.
// The player's own bid is left out unless all is asked for: he may default on it, and nobody pays for his paper on the strength of what he says he will pay. On the way to a plan the paper is worth the better of the plan and a sale, because anybody can have
// the company sold by offering the board nearly what it is worth. When only the plan was counted, buying the paper and then making the offer was +9 to +43 a year.
export function outlook(S, co, c = null, all = false) {
  if (!co || !co.pv && co.status !== 'ch11') return null; if (S.cos[co.id] !== co) S = withCo(S, co);
  if (co.status !== 'ch11') { const g = co.sol && preCase(S, co.id); if (g) return onPlan(S, co, g); return before(S, co); }
  c ||= S.cases.find((x) => x.co === co.id && !x.outcome); if (!c) return null; const cs = classesOf(S, c), b = base(S, c), pv = !!co.pv;
  if (pending(c, 'liq')) { const d = dist7(S, c, cs); return sure(shape(S, co, 'liq', (pending(c, 'liq').day - S.day) / 260, liquidationValue(S, co), cs, [recs(cs, d)], d.EQ)); }
  if (c.stage === 'confirm' && c.plan) { const F = evalPlan(S, c, c.plan, (pv ? PLANS.v : LISTED.v) * b); return sure(shape(S, co, 'plan', Math.max(0, planDay(S, c)) / 260, b, cs, [Object.fromEntries(cs.map((k) => [k.key, k.key === 'DIP' ? 1 : F.cls[k.key]?.rec || 0]))], F.cls.EQ?.value || 0)); }
  if (c.stage !== 'sale') return onPlan(S, co, c); const s = c.sale || {}, his = (x) => !all && !!x && mine(S, x.by), win = s.win && !his(s.win) ? s.win : null, cur = his(s.cur) ? s.rival || 0 : s.cur?.amt || 0, X = closing(S, c), xs = classesOf(X.S, X.c), e = endOf(S, c); if (win && pv) X.more += LATE * b; const Q = pv ? { bids: BIDS, named: NAMED, opened: OPENED } : LISTED, o = s.stalk && !mine(S, s.stalk.by) && s.at ? Q.opened.plus + Q.opened.of * s.stalk.amt / s.at : 0;
  const V = win ? [win.amt] : (o ? Q.opened.miss.map((x) => o + x) : s.at ? Q.named : Q.bids).map((k) => Math.max(k * (s.at || b), cur)), R = soldAt(S, c, X, xs, V, costs(S, c, win)), lead = win || !his(s.cur) && s.cur; if (!pv && lead?.kind === 'credit') inShares(X, xs, V, R, lead);
  const O = shape(S, co, win ? 'hammer' : s.at ? 'named' : 'sale', Math.max(0, (e?.day ?? S.day + 60) - S.day) / 260, sum(V) / V.length, xs, R.l, R.eq); return win ? sure(O) : O;
}
const sure = (o) => Object.assign(o, { fixed: true });
function inShares(X, cs, V, R, bid) { // lenders who bid their debt are paid in the company, which may be worth more than the debt they cancelled for it. While they hold the high bid somebody else seldom wins: never in 53 sales on the older engine, and in 2 of 7 where the committee may have their bid limited. Then this is a little high, which helps nobody who buys
  const G = secGroup(X.S, X.c, cs).map((k) => k.key); V.forEach((v, i) => { const p = creditPlan(X.S, X.c, { ...bid, amt: v }); if (!p.plan) return; const e = evalPlan(X.S, X.c, p.plan, LISTED.v * p.plan.ev, cs); for (const k of G) R.l[i][k] = e.cls[k].rec; });
}
function before(S, co) { // no case yet. Most of them file and are sold, or as good as; one in four files with the votes in, and pays its suppliers
  const b = marketEV(S, co), x = { ...co, otherL: (co.otherL || 0) + adds(S, co), cash: co.cash - vendorPull(co) }, c = { ...blankCase(S, co, '363'), stage: 'sale', ride: RIDE * (co.otherL || 0), pot: FLAWS * b }, more = BACK * (co.pv.hurt?.av ?? co.pv.av ?? .6 * inPlay(S, co)); S = withCo(S, x);
  const cs = classesOf(S, c), V = BIDS.map((k) => k * b), R = soldAt(S, c, { S, c, more }, cs, V, costs(S, c)), o = shape(S, co, 'sale', 75 / 260, sum(V) / V.length, cs, R.l, R.eq); if (co.ctrl === 'P' || !cs.some((k) => k.key === 'GUC')) return o; return shape(S, co, 'sale', o.T, o.price, cs, R.l, R.eq, { ...o.cls, GUC: o.cls.GUC + (1 - o.cls.GUC) * PLANS.pre });
}
function onPlan(S, co, c) {
  const pv = !!co.pv, T = Math.max(1, planDay(S, c)), b = base(S, c), P = planned(S, c), X = closing(S, c), cs = classesOf(X.S, X.c), at = (V) => soldAt(S, c, X, cs, V, costs(S, c)), was = pv ? 1 : later(S, c, T), V = pv ? BIDS.map((k) => k * b) : LISTED.bids.map((k) => Math.max(k, .955) * b), /* an offer of .955 is what forces a sale, so nothing less can come of one */ R = at(V), late = recMean(at((pv ? BIDS : LISTED.bids).map((k) => k * b * (pv ? PLANS.late : was))).l), L = LISTED.sold, cls = blend(P.r, late, pv ? (P.sealed ? PLANS.sealed : PLANS.sold) : P.sealed ? L.sealed : L[c.stage] ?? (c.type === 'prenegotiated' && !c.fails ? L.prenegotiated : L.case));
  const o = shape(S, co, 'plan', T / 260, sum(V) / V.length, cs, R.l, P.eq, cls); o.sealed = P.sealed; const w = c.tries.naked || c.pre ? 0 : waitFor(S, PLANS.turn / 260, co), sure = P.sealed ? 1 / Math.sqrt(waitFor(S, o.T, co)) : 1; /* half of what is asked for a wait is for the doubt, and with the votes in there is none */ for (const k in o.pay) { const y = o.pay[k] * sure; o.pay[k] = pv ? Math.max(y, (o.sold[k] || 0) * w) : y; /* of a listed company the price leaves out what somebody could make of it by having it sold: he has to find the price, and the paper is a small part of it */ } for (const k of cs) for (const i of k.debts) o.loan[i] = o.pay[k.key]; return o;
}
const FEAR = 1.5, waitFor = (S, T, co) => Math.exp(-(co.pv ? TOLL.court * Math.min(FEAR, S.mac.cr) : LISTED.toll * clamp(S.mac.cr, 1, 1.25)) * T); // what a buyer asks for the wait goes up with the price of credit, but only so far. After the flood that price is over twice the usual, for years, while these cases end as they always do: uncapped, it paid whoever bought 4 to 6 points a year
function shape(S, co, on, T, price, cs, l, eq, cls = null) { const sold = recMean(l), w = waitFor(S, T, co), rec = {}, pay = {}, loan = {}; cls ||= sold; for (const k of cs) { pay[k.key] = (cls[k.key] || 0) * w; for (const i of k.debts) { rec[i] = cls[k.key]; loan[i] = pay[k.key]; } } return { on, T, price, cls, sold, lo: l[0], hi: l.at(-1), eq, rec, pay, loan }; }
setOutlook(outlook); const reprice = (S, co) => { const o = repriceDebt(S, co); if (o?.fixed && !co.pv) co.px = oldPx(co, o); };
export const loanPx = (S, co, D) => { const o = (co.pv?.hurt || co.pv?.called) && co.status !== 'ch11' ? outlook(S, co) : null; return o ? Math.min(D.px, o.loan[D.id] ?? D.px) : D.px; }; // what a piece of a loan changes hands at before anybody has filed. The register's own mark (D.px, while nobody is in it) is older and higher
const claimPx = (o, q, have) => clamp((o.pay.GUC || 0) * (1 - (o.sealed ? HAGGLE.votes : HAGGLE[o.on] ?? HAGGLE.sale) - (o.on === 'hammer' || o.sealed ? .005 : .02) * (1 - q / Math.max(have, 1e-6))), .01, .985); // least when only a few of them are selling

const lateNote = (S, c, i) => { const o = overtaken(S, c, i); return !o ? '' : `${o.sale ? 'The sale should close' : 'The plan should be heard'} about ${fmtDate(S, o.day)}, before any trial. ${o.trust ? `A claim against ${i.def === 'P' ? 'you' : nameOf(S, i.def)} does not end there: it passes to a litigation trust and is tried afterwards.` : `A claim still open that day is settled then, at about ${money(o.amt)}${carved(S, i) ? ' of the defendants’ recovery' : ''}.`}`; };

// ---------- voting ----------
// Section 1126(c): two thirds in amount and more than half in number of the claims that vote.
// Each holder compares the plan with what it thinks litigation would bring, at its own idea of value.
const impaired = (k, t) => !!t && !t.rein && !(k.claim > 0 && t.cash >= k.claim * .9999);
function opinion(S, c, p, k, cs, cache) {
  const b = base(S, c), more = cache.more ??= c.type === 'prepack' ? prefWorth(S, c) : 0 /* nobody sues in a prepack, so whoever signs one weighs it against a case in which somebody would */, r0 = cache.r0 ||= recs(cs, dist(S, c, b, { cs, more })), ku = experts(S, c).ku, r = r0[k.key], m = r > .97 ? .98 : r > .4 ? 1.03 : lerp(ku, 1.03, r / .4), key = m.toFixed(3);
  const z = cache[key] ||= (() => { const ev = evalPlan(S, c, p, b * m, cs); return { ev, alt: recs(cs, dist(S, c, b * m, { cs, more, grant: ev.grant })) }; })(); // any plan would pay management, so the alternative does too
  const got = z.ev.cls[k.key], eqp = got.value > 0 ? (got.parts.eq + got.parts.war) / got.value : 0;
  return { got: got.rec, alt: z.alt[k.key], eqp, u: got.rec - z.alt[k.key] * .95 + (p.trap.includes(k.key) ? .035 : 0) + .02 };
}
// The old shares vote by amount alone: two thirds of those voted (section 1126(d)), and heads are not counted. Whoever holds them compares what the
// plan gives with what the waterfall would, at the value the court is likely to find or at the market's if that is higher, and wants nine tenths
// of it. A class with nothing coming takes any tip; a class in the money is not bought with one. The group of whoever is playing votes as one block.
const gets = (t) => !!t && (t.cash > 1e-9 || t.debt > 1e-9 || t.eq > 1e-9 || t.war > 1e-9);
// The player's ballot: what was cast, else null, for silence is not a vote. A forecast (no rng) of a plan the player is proposing takes it that he will
// vote for it, and the row says so; at the count only what was cast is counted.
const myVote = (S, c, p, key, rng) => { const v = c.votes?.[p.id || 'draft']?.[key]; return v != null ? { yes: +!!v } : !rng && (p.by === 'P' || c.owner === 'P' && ['debtor', 'equity'].includes(p.by)) ? { yes: 1, assumed: true } : { yes: null }; };
function tallyEquity(S, c, p, k, cs, rng, cache) {
  const co = S.cos[c.co], { al, got } = cache.eq ||= (() => { const V = base(S, c) * Math.max(1, courtK(S, c)), ev = evalPlan(S, c, p, V, cs); return { al: dist(S, c, V, { cs, grant: ev.grant }).EQ, got: ev.cls.EQ.value }; })(), r = al > 1e-6 * got ? got / al : 9, rows = [], hold = {}; let st = co.shares;
  for (const h in co.holders) { const id = mine(S, h) ? 'P' : h; hold[id] = (hold[id] || 0) + co.holders[h]; st -= co.holders[h]; }
  for (const h in hold) rows.push({ id: h, name: nameOf(S, h), face: hold[h], n: 1, ins: false, ...(h === 'P' ? myVote(S, c, p, 'EQ', rng) : { yes: rng ? +(r + .05 * rndn(rng) > .9) : ncdf((r - .9) / .05) }) });
  if (st > 1e-6 * co.shares) rows.push({ id: 'ST', name: 'Public shareholders', face: st * .55, n: 1, yes: clamp(ncdf((r - .9) / .05) + (rng ? .07 * rndn(rng) : 0), 0, 1), ins: false, turnout: .55 });
  const v = rows.filter((x) => x.yes != null), A = sum(v, (x) => x.face), yA = sum(v, (x) => x.face * x.yes), any = A > 1e-9 * co.shares, accept = any ? yA / A >= 2 / 3 - 1e-9 : true;
  return { deemed: null, accept, silent: !any, prob: !any ? 1 : rng ? +accept : classOdds(rows, true), yesA: yA, noA: A - yA, yesN: 0, noN: 0, pA: any ? yA / A : 0, pN: null, any, needA: A * 2 / 3, rows, outside: false, op: { got, alt: al } };
}
export function tally(S, c, p, k, cs = classesOf(S, c), rng = null, cache = {}) {
  const t = p.tr[k.key]; if (!t) return null;
  const ev0 = cache.own ||= evalPlan(S, c, p, p.ev, cs), v0 = ev0.cls[k.key].value;
  if (k.key === 'EQ' && gets(t) && v0 > 1e-6) return tallyEquity(S, c, p, k, cs, rng, cache);
  if (k.key !== 'EQ' && !impaired(k, t)) return { deemed: 'accept', accept: true, prob: 1, yesA: 0, noA: 0, yesN: 0, noN: 0, pA: 1, pN: 1, rows: [], outside: false };
  if (k.key === 'EQ' || v0 <= k.claim * 1e-5) return { deemed: 'reject', accept: false, prob: 0, yesA: 0, noA: 0, yesN: 0, noN: 0, pA: 0, pN: 0, rows: [], outside: false };
  const op = opinion(S, c, p, k, cs, cache), hold = {}, rows = []; let st = k.other;
  for (const i of k.debts) { const h = S.debts[i].holders; for (const e in h) if (e === 'ST') st += h[e]; else { const r = mine(S, e) ? 'P' : e; hold[r] = (hold[r] || 0) + h[e]; } }
  for (const e in hold) {
    const x = S.ents[e] || {}, ins = !!c.owner && (e === c.owner || root(S, e) === c.owner); let y;
    if (e === 'P') { rows.push({ id: e, name: nameOf(S, e), face: hold[e], n: 1, ins, ...myVote(S, c, p, k.key, rng) }); continue; }
    else if (ins) y = p.by === 'debtor' || p.by === 'equity' ? 1 : 0;
    else { const u = op.u + (x.coop ?? .4) * .03 - (x.lit ?? .3) * .025 - (x.par ?? .3) * .045 * op.eqp + .015 * c.fails; y = rng ? (u + .035 * rndn(rng) > 0 ? 1 : 0) : ncdf(u / .035); }
    rows.push({ id: e, name: nameOf(S, e), face: hold[e], n: 1, yes: y, ins });
  }
  if (st > 1e-6) { const pub = k.key === 'GUC', y = clamp(ncdf((op.u + .01) / .05) + (rng ? .07 * rndn(rng) : 0), 0, 1); rows.push({ id: 'ST', name: pub ? 'Trade creditors' : 'Dispersed holders', face: st * (pub ? .4 : .55), n: clamp(Math.round(st / (pub ? 1.5 : 15)), 4, 90), yes: y, ins: false, turnout: pub ? .4 : .55 }); }
  const add = (rs) => {
    const v = rs.filter((r) => r.yes != null), A = sum(v, (r) => r.face), Nn = sum(v, (r) => r.n), yA = sum(v, (r) => r.face * r.yes), yN = sum(v, (r) => r.n * r.yes);
    return { yesA: yA, noA: A - yA, yesN: yN, noN: Nn - yN, pA: A > 0 ? yA / A : 0, pN: Nn > 0 ? yN / Nn : 0, any: A > 0, accept: A > 0 && yA / A >= 2 / 3 - 1e-9 && yN / Nn > .5 };
  };
  const all = add(rows), arm = add(rows.filter((r) => !r.ins)), A = all.yesA + all.noA;
  return { deemed: null, ...all, accept: all.any ? all.accept : true, silent: !all.any, prob: !all.any ? 1 : rng ? +all.accept : classOdds(rows), needA: A * 2 / 3, rows, outside: arm.accept, op }; // outside: accepted without counting insiders, per 1129(a)(10)
}
function classOdds(rows, amount = false) { // chance of two thirds in amount and more than half in number (amount: shareholders, whose heads nobody counts), from each holder's own odds and the spread in how the dispersed ones break
  const v = rows.filter((r) => r.yes != null), u = v.filter((r) => r.id !== 'ST' && r.yes > .01 && r.yes < .99).sort((a, b) => b.face - a.face).slice(0, 8), st = v.find((r) => r.id === 'ST'), A = sum(v, (r) => r.face), N = sum(v, (r) => r.n);
  let a0 = 0, n0 = 0, P = 0; for (const r of v) if (r !== st && !u.includes(r)) { a0 += r.face * r.yes; n0 += r.n * r.yes; }
  for (const z of st ? [-1.28, -.524, 0, .524, 1.28] : [0]) { const y = st ? clamp(st.yes + .07 * z, 0, 1) : 0, a1 = a0 + (st ? st.face * y : 0), n1 = n0 + (st ? st.n * y : 0); for (let m = 0; m < 1 << u.length; m++) { let w = 1, a = a1, n = n1; for (let i = 0; i < u.length; i++) if (m >> i & 1) { w *= u[i].yes; a += u[i].face; n += u[i].n; } else w *= 1 - u[i].yes; if (a / A >= 2 / 3 - 1e-9 && (amount || n / N > .5)) P += w; } }
  return st ? P / 5 : P;
}
const poll = (S, c, p, cs, rng) => { const v = {}, cache = {}; for (const k of cs) if (k.key !== 'DIP') v[k.key] = p.sealed?.[k.key] ? { ...p.sealed[k.key] } : tally(S, c, p, k, cs, rng, cache); return v; }; // sealed: counted before the petition, and not to be asked again
const filled = (p, cs) => (cs.every((k) => k.key === 'DIP' || p.tr[k.key]) ? p : { ...p, tr: { ...Object.fromEntries(cs.filter((k) => k.key !== 'DIP').map((k) => [k.key, T0()])), ...p.tr } }); // a judgment can create a class after the plan was drawn: it gets nothing, and may say so
function springTrap(p, votes) { // a class that turns down its tip does not get its tip
  const lost = p.trap.filter((k) => votes[k] && !votes[k].accept && !votes[k].deemed); if (!lost.length) return p;
  const q = JSON.parse(JSON.stringify(p)); let s = 0; for (const k of lost) { q.tr[k].eq = q.tr[k].war = 0; votes[k].deemed = 'reject'; } for (const k in q.tr) s += q.tr[k].eq;
  if (s > 0) for (const k in q.tr) q.tr[k].eq /= s; q.trap = q.trap.filter((k) => !lost.includes(k)); return q;
}

// ---------- section 1129 ----------
export function planTests(S, c, p, V, votes, cs = classesOf(S, c), memo = {}) { // memo: what does not depend on the votes, for callers who try many
  const co = S.cos[c.co], ev = memo[p.trap.join()] ||= evalPlan(S, c, p, V, cs), ent = memo['ent' + p.trap.join()] ||= dist(S, c, V, { cs, grant: ev.grant }), l7 = memo._l7 ||= dist7(S, c, cs, { more: c.type === 'prepack' ? prefWorth(S, c) : 0 }), issues = [], e = estEbitda(co), nm = (k) => `Class ${k.n} (${k.name})`;
  const hit = (code, cls, t) => issues.push({ code, cls, t }), voters = cs.filter((k) => p.tr[k.key]);
  // secured value: rerun the waterfall with an enormous unsecured claim, so that deficiency claims recover nothing
  const sec = memo._sec ||= dist(S, c, V, { cs, other: 1e13, ...(fresh(c) ? {} : { av: 0 }) }); // what was recovered from others is nobody's collateral
  // 1129(a)(11) feasibility
  const rate = S.mac.short + Math.max(p.exit.cpn, p.tb.cpn), intr = ev.D * rate, lev = e > 0 ? ev.D / e : ev.D > 0 ? 99 : 0, cov = intr > 0 ? e / intr : 99, mc = minCash(co), lim = Math.max(IND[co.ind].lev * 1.6, 5.5);
  if (ev.keep < mc * .8) hit('cash', null, `Sources fall short of uses: the company would emerge with ${money(ev.keep)} of cash and needs about ${money(mc)}.`);
  if (ev.D > 0 && (lev > lim || ev.ltv > .85)) hit('feas', null, `Leverage of ${mult(lev)} on emergence invites a second visit. The court wants less than ${mult(lim)} and some equity.`);
  if (ev.D > 0 && cov < 1.2) hit('feas', null, `EBITDA covers interest ${mult(Math.max(cov, 0))}. Feasibility means more than hope.`);
  if (p.exit.amt > 0 && p.exit.cpn < paperSpread(S, ev.D, V) * .8) hit('feas', null, `No lender has offered exit financing at ${pct(p.exit.cpn, 2)} over the policy rate. The market is nearer ${pct(paperSpread(S, ev.D, V), 2)}.`);
  if (ev.E <= 0) hit('feas', null, 'At this valuation the new equity is worth nothing.');
  for (const k of voters) if (p.tr[k.key].rein && k.debts.some((i) => S.debts[i].mat < S.day + 130)) hit('rein', k.key, `${nm(k)} cannot be reinstated: the debt has matured or is about to.`);
  // 1129(a)(7) best interests: every impaired holder does at least as well as in chapter 7
  for (const k of voters) { if (k.key === 'EQ') { const a = ev.cls.EQ.value, b = l7.EQ; if (a < b - Math.max(.015 * b, .002 * V)) hit('bi', 'EQ', `${nm(k)} would get ${money(b)} in chapter 7 and ${money(a)} here. That fails best interests.`); continue; } if (!impaired(k, p.tr[k.key])) continue; const a = ev.cls[k.key].rec, b = l7[k.key] / k.claim; if (a < b - .015) hit('bi', k.key, `${nm(k)} would get ${cents(b)} cents in chapter 7 and ${cents(a)} here. That fails best interests.`); }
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
      if (s > .01 * i.claim && hard < s * .985) { const t = p.tr[i.key], own = a.parts.eq + a.parts.war; hit('secured', i.key, `${nm(i)} votes no and holds ${money(s)} of collateral value. ${t.debt > 0 && t.cash + t.debt + a.parts.rein >= s * .985 ? `The new notes have a face of ${money(t.debt)} and are worth ${money(a.parts.debt)} at this margin and leverage. Raise the margin or cut the debt until they are worth the collateral.` : own > .01 * i.claim ? `A secured class can be crammed with cash or notes, not with ${money(own)} of shares it does not want.` : `It is offered ${money(hard)} of cash and notes, which is less.`}`); }
      if (p.tr[i.key].debt > 0 && p.tb.cpn < TILL * .95) hit('till', i.key, `Replacement notes at ${pct(p.tb.cpn, 2)} over the policy rate are not worth their face. The formula starts nearer ${pct(TILL, 1)}.`);
    }
    for (const j of voters) {
      if (j === i || j.key === 'DIP') continue; const b = ev.cls[j.key];
      if (junior(j, i) && !full && b.value > ent[j.key] + Math.max(tolV * .5, .003 * j.claim)) hit('apr', i.key, `Absolute priority: ${nm(j)} receives ${money(b.value)} while ${nm(i)}, which is senior and has not agreed, is not paid in full.`);
      if (peers(i, j) && j.key !== 'EQ' && i.key !== 'EQ' && (b.rec - ent[j.key] / j.claim) - (a.rec - ent[i.key] / i.claim) > .10) hit('discrim', i.key, `Unfair discrimination: ${nm(j)} recovers ${cents(b.rec)} cents and ${nm(i)}, of equal rank, ${cents(a.rec)}.`);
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
  if (ev.mip) m.MIP = ev.mip; return m;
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
  let c = caseById(S, caseId ?? (typeof plan === 'string' ? plan : null)); if (!c) return { ok: false, why: 'No such case.' };
  if (S.cos[c.co]?.status !== 'ch11' && !c.pre) return { ok: false, why: 'The case is closed. The binders have been shredded.' };
  let p = typeof plan === 'string' ? c.plans.find((x) => x.id === plan) : plan;
  if (p) { const on = c.plans.find((x) => x.id === p.id), q = on && JSON.stringify(on) === JSON.stringify(p) ? { plan: on } : normPlan(S, c, p); if (q.err) return { ok: false, why: q.err }; p = q.plan; } else p = c.pre ? c.plans[0] : draftPlan(S, c).plan;
  const at0 = S, c0 = c, p0 = p; { const X = expecting(S, c, filled(p, classesOf(S, c))); S = X.S; c = X.c; p = X.p; } /* everything below is read off the estate as it will stand at the hearing, its lawsuits resolved */ const cs = classesOf(S, c); const V = viewEV(S, c), votes = poll(S, c, p, cs, null), q = springTrap(p, votes), t = planTests(S, c, q, V, votes, cs), own = evalPlan(S, c, p, p.ev, cs), mk = evalPlan(S, c, p, base(S, c), cs), co = S.cos[c.co], O = planOdds(at0, c0, p0);
  // a class is pivotal if its rejection alone would sink an otherwise confirmable plan
  if (t.ok) for (const k of cs) { const v = votes[k.key]; if (!v || v.deemed || v.silent) continue; const flip = { ...votes, [k.key]: { ...v, accept: false, outside: false } }; v.pivotal = !planTests(S, c, springTrap(p, flip), V, flip, cs).ok; }
  const om = ownersOf(S, c, p, cs, own), you = sum(Object.keys(om).filter((k) => mine(S, k)), (k) => om[k]);
  const classes = cs.map((k) => {
    const tr = p.tr[k.key], v = votes[k.key], x = own.cls[k.key], y = k.debts.length ? sum(k.debts, (i) => heldBy(S, S.debts[i], 'P')) : 0;
    if (k.key === 'DIP') return { key: k.key, n: 0, name: k.name, rank: 0, claim: k.claim, impaired: false, deemed: 'accept', treatment: 'Paid in full in cash on the effective date', value: k.claim, rec: 1, recCourt: 1, floor: 1, yours: y, votes: null };
    return { key: k.key, n: k.n, name: k.name, rank: k.rank, claim: k.claim, impaired: k.key === 'EQ' || impaired(k, tr), deemed: v.deemed, treatment: describe(k, tr, own, p), tr, value: x.value, valueCourt: t.ev.cls[k.key].value, floorAmt: t.l7[k.key], parts: x.parts, share: x.share, rec: x.rec, recCourt: t.ev.cls[k.key].rec, recMarket: mk.cls[k.key].rec, entitled: k.claim > 0 ? t.ent[k.key] / k.claim : null, entitledAmt: t.ent[k.key], floor: k.claim > 0 ? t.l7[k.key] / k.claim : 0, floorOk: k.key === 'EQ' ? !t.issues.some((x) => x.code === 'bi' && x.cls === 'EQ') : !impaired(k, tr) || t.ev.cls[k.key].rec >= t.l7[k.key] / k.claim - .015, yours: k.key === 'EQ' ? groupStake(S, 'P', co) : y,
      votes: v.deemed ? null : { yesAmt: v.yesA, noAmt: v.noA, yesN: v.yesN, noN: v.noN, pctAmt: v.pA, pctNum: v.pN, needAmt: 2 / 3, needNum: k.key === 'EQ' ? null : .5, accept: v.accept, prob: v.prob, pivotal: !!v.pivotal, holders: v.rows.map((r) => ({ id: r.id, name: r.name, face: r.face, yes: r.yes, insider: r.ins, assumed: !!r.assumed })) } };
  });
  const cram = t.issues.filter((x) => ['short', 'secured', 'till', 'apr', 'discrim', 'over', 'nv', 'a10'].includes(x.code)), F = facts(S, c, cs), Xf = p.exit.amt;
  return { ok: true, plan: filled(p0, cs), assumed: Object.values(votes).some((v) => v?.rows?.some((r) => r.assumed)), claims: sum(claimsDue(at0, c0), (x) => x.amt), classes, fulcrum: fulcrumOf(S, c, p.ev), fulcrumCourt: fulcrumOf(S, c, V), ev: p.ev, evCourt: V, evMarket: base(S, c), confirmable: t.ok, odds: O.odds, band: O.band, hearing: O.day, conforms: !!p.auto && !p.sealed, issues: t.issues, consensual: !t.dissent.length, dissent: t.dissent,
    cramdown: { needed: t.dissent.length > 0, ok: !cram.length, issues: cram }, best: { ok: !t.issues.some((x) => x.code === 'bi'), issues: t.issues.filter((x) => x.code === 'bi') },
    feasible: { ok: !t.issues.some((x) => ['cash', 'feas', 'rein'].includes(x.code)), lev: t.lev, limLev: t.limLev, cov: t.cov, cash: t.keep, minCash: t.minCash, issues: t.issues.filter((x) => ['cash', 'feas', 'rein'].includes(x.code)) },
    own: Object.keys(om).sort((a, b) => om[b] - om[a]).map((k) => ({ id: k, name: k === 'MIP' ? 'Management incentive plan' : nameOf(S, k), pct: om[k] })), you, youControl: you > .5, lev: t.lev, exitDebt: own.D, equity: own.E, equityCourt: t.ev.E,
    sources: [['Balance-sheet cash', at0.cos[c.co].cash], ['The estate’s lawsuits', co.cash - at0.cos[c.co].cash], ['Exit facility', Xf], ['Rights offering', p.rights?.amt || 0], ['New value', p.nv?.amt || 0]].filter((x) => x[1]).map(([k, v]) => ({ k, v })), uses: [['DIP repayment', F.dip], ['Professional and exit fees', F.succ], ['Cash to creditors', sum(Object.values(p.tr), (x) => (x.rein ? 0 : x.cash))], ['Cash kept in the business', own.keep]].filter((x) => x[1]).map(([k, v]) => ({ k, v })),
    mip: own.mip, grant: own.grant, rightsWorth: own.f * own.eqVal, distributable: own.total - own.admin - own.grant, distributed: sum(Object.values(own.cls), (x) => x.value) + own.backstopFee, liq: liquidation(S, co).gross };
}
const net8 = (p, on = true) => (on && p.mip > 0 ? `, after management’s ${pct(p.mip, 0)}` : ''); // said wherever a figure with new shares in it might be taken for the gross one
function describe(k, t, ev, p) {
  if (t.rein) return k.key === 'GUC' ? 'Unimpaired: paid in the ordinary course' : 'Reinstated on existing terms'; const x = ev.cls[k.key], a = [], due = p.due?.[k.key] || 0;
  if (t.cash - due > .005) a.push(`${money(t.cash - due)} cash`); if (due > .005) a.push(`${money(due)} from the estate’s lawsuits`); if (t.debt > .005) a.push(`${money(t.debt)} of new first lien notes`); if (x.share > 1e-4) a.push(`${pct(x.share)} of the new equity`);
  if (t.war > 0) a.push(`warrants for ${pct(t.war)}${p.trap.includes(k.key) ? ', if the class accepts' : ''}`); if (p.rights?.to === k.key) a.push(`rights to buy ${money(p.rights.amt)} of shares at a ${pct(p.rights.disc, 0)} discount`);
  return a.length ? cap1(a.join(', ')) : 'Nothing; deemed to reject';
}

// ---------- a plan's chances ----------
// A plan is drawn today and tested weeks from now, against a value nobody has found yet and a bank balance that
// will have changed. So the odds are taken at the hearing: expected cash in the estate, counsel's draft conformed as
// it will be before the ballots go out, and the votes and section 1129 run at nine equally likely values, or fifteen while the
// ballots are still to come. Checked in four economies against 5,234 rulings on plans, and in two against 2,744 on
// prepacks: in every band of the scale what was stated came true to within five points. The table is in docs/CH11_MODEL.md.
const ARITH = ['short', 'over', 'discrim', 'apr'], QN = [-1.593, -.967, -.589, -.282, 0, .282, .589, .967, 1.593]; // objections that amending to the court's number cures; midpoints of nine equal slices of a normal
const drift = (S) => .0095 + .0035 * clamp(S.mac.cr, .7, 3); // standard deviation of a debtor's value over a day, in logs: 1.3% in ordinary credit, 1.75% in bad, measured over 1,300 cases and horizons from a week to a quarter
const RESULTS = .0023, closes = (S, co, a, b) => { let n = 0; for (let d = S.day + Math.floor(a) + 1; d <= S.day + Math.floor(b); d++) if (d % 65 === co.rd) n++; return n; }; // a quarter's results move that value by another 5%, whenever one closes on the way
const withCo = (S, co) => { const cos = Object.create(S.cos); cos[co.id] = co; return { ...S, cos }; }; // S with one company replaced, for looking at. The rest is read through, because copying a thousand companies fifteen times is most of what a preview costs. Do not list its cos, or ask hasOwn of it
function calendar(S, c, draft = false) { // trading days until ballots go out, and until they are counted. draft: a plan not yet on file, whose filing may push the dates back (see filePlan)
  const pc = c.court.judge.pace, ct = pending(c, 'count'), vt = pending(c, 'vote'); if (c.pre) return [0, Math.max(0, ct.day - S.day) + 32 * pc]; if (ct) return [0, Math.max(ct.day - S.day, draft ? 14 : 0)]; if (vt && !(draft && vt.day < S.day + 8)) return [vt.day - S.day, vt.day - S.day + 23 * pc];
  const d = (c.id == null || S.day - c.d0 >= 25 ? 0 : Math.max(2, 26 - (S.day - c.d0))) + Math.round((c.fails ? 14 : 27) * pc); return [d, d + 23 * pc]; // the same rounding as at(), so that filing a plan does not move its hearing
}
function quarter(co, e, it, nwc) { // [cash, working capital] one close brings: a quarter's earnings e, less interest it, tax, investment and what customers and vendors owe each other
  const dn = (sum(co.segs, (s) => s.rev * IND[s.ind].nwc) - nwc) * .5, tx = Math.max(0, e - it - co.ppe * .02); return [e - it - dn - sum(co.segs, (s) => s.rev * IND[s.ind].cap) * .25 * co.mg.capex * (co.liq < .8 ? .6 : 1) - tx * TAX * (co.nol > tx ? .2 : 1), dn];
}
const slide = (S, c, days) => { const run = Math.max(0, S.day - c.d0) / 5, wk = Math.floor(Math.max(0, days) / 5); return Math.exp(-.13 * Math.pow(.945, run) * (1 - Math.pow(.945, wk)) - .0017 * wk); }; // the first shock to sentiment wears off while customers drift away, fastest at the start
export function ahead(S, c, days, m = 1) { // the estate that many days on, if nothing surprising happens and value moves by a factor m. A shallow copy, for looking at
  const co = asSeen(S, S.cos[c.co]); let cash = co.cash, nwc = co.nwc; const sent = co.sent, e = estEbitda(co) / 4, wk = Math.floor(days / 5), it = sum(debtsOf(S, co), (D) => (D.kind === 'DIP' ? D.face * effCpn(S, D) / 4 : 0));
  for (let d = S.day + 1; d <= S.day + days; d++) if (d % 65 === co.rd) { // a quarter closes: earnings arrive, and so does what vendors were holding
    const [x, dn] = quarter(co, e, it, nwc); nwc += dn; cash += x;
  }
  cash -= feeRun(c, base(S, c)) * 12 / 52 * wk; const f = m * slide(S, c, days), v0 = marketEV(S, co), q = { ...co, cash, nwc, segs: co.segs.map((s) => ({ ...s, mgn: s.mgn > 0 ? s.mgn * f : s.mgn })) }; q.sent = sent * Math.pow(.985, wk); // value moves because earnings do, so leverage and interest cover move with it
  q.sent += Math.log(v0 * Math.exp(q.sent - co.sent) * f / Math.max(marketEV(S, q), 1e-9)); return withCo(S, q);
}
// Ballots on a prepack are counted a week after they go out, on that day's value and that day's cash. So the chance that they carry is averaged
// over what a week does to a company in this state: its value moves either way, some of its gloom lifts, and, if a quarter closes in
// between, the coupons are paid and results move the price by another 5%. Measured over some 700 weeks; the odds, over 3,000 counts.
function carryOdds(S, c, p) {
  const co = asSeen(S, S.cos[c.co]), n = Math.max(0, (co.sol?.due ?? S.day + SOLICIT) - S.day); let q = co, v = drift(S) ** 2 * n;
  for (let d = S.day + 1; d <= S.day + n; d++) if (d % 65 === co.rd) { const [x, dn] = quarter(co, estEbitda(co) / 4, sum(debtsOf(S, co), (D) => (D.pik ? 0 : D.face * effCpn(S, D) / 4)), co.nwc); q = { ...co, cash: co.cash + x, nwc: co.nwc + dn }; v += RESULTS; }
  return Math.min(.97, sum(QN, (z) => { const m = Math.exp(z * Math.sqrt(v) - .002 * n * co.sent); return passes(withCo(S, { ...q, segs: q.segs.map((g) => ({ ...g, mgn: g.mgn > 0 ? g.mgn * m : g.mgn })) }), c, p, []).ok; }) / QN.length);
}
// Counsel's drafts are conformed to current value and cash before the ballots go out. Terms the player chose stay as chosen.
const conform = (S, c, p, ev = null) => { if (!p.auto) return p; const by = c.valuation?.kc ? 'court' : p.basis, q = { ...planTemplate(S, c, p.tpl || (p.basis === 'ucc' ? 'ucc' : 'debtor'), { ...p.auto, ev: ev ?? viewEV(S, c, by) }), id: p.id, by: p.by, as: p.as, d: p.d, live: p.live, auto: p.auto, basis: p.basis }; if (p.tpl) q.tpl = p.tpl; if (p.nv) q.nv = { ...p.nv }; return q; };
function outcomes(votes) { // every way the uncertain classes could break, with its probability; class votes are independent once value is known
  const open = Object.keys(votes).filter((k) => { const v = votes[k]; return v && !v.deemed && !v.silent && v.prob > .015 && v.prob < .985; }).sort((a, b) => Math.abs(votes[a].prob - .5) - Math.abs(votes[b].prob - .5)).slice(0, 5), out = [];
  for (let m = 0; m < 1 << open.length; m++) { const vs = {}; let w = 1; for (const k in votes) { const v = votes[k], i = open.indexOf(k); if (!v) continue; if (v.deemed || v.silent) { vs[k] = { ...v }; continue; } const y = i < 0 ? v.prob > .5 : !!(m >> i & 1); if (i >= 0) w *= y ? v.prob : 1 - v.prob; vs[k] = { ...v, accept: y, outside: y && (v.outside || !v.rows.some((r) => r.ins)) }; } out.push({ w, vs }); }
  return out;
}
function passes(S, c, p, keep = null, due = undefined) { // chance that the plan passes at the value and cash of this S, and that it fails on arithmetic alone
  p = filled(p, classesOf(S, c)); if (!c.pre) ({ S, c, p } = expecting(S, c, p, due)); const cs = classesOf(S, c), V = viewEV(S, c), memo = {}; let ok = 0, soft = 0;
  for (const { w, vs } of outcomes(poll(S, c, p, cs, null))) { const was = keep && JSON.stringify(vs), t = planTests(S, c, springTrap(p, vs), V, vs, cs, memo); if (t.ok && (!keep || t.accepted.length)) { ok += w; keep?.push({ w, vs: JSON.parse(was) }); } else if (t.issues.every((x) => ARITH.includes(x.code))) soft += w; }
  return { ok, soft };
}
export function planOdds(S, c, p) { // { odds, day: the hearing, band: [lowest, highest] value found by the court at which the plan would still more likely than not pass }
  if (c.stage === 'confirm') return { odds: 1, day: S.day, band: null, V: viewEV(S, c) }; if (c.pre && !p.sealed) { const sets = [], day = S.day; passes(S, c, p, sets); let odds = 0, band = null; const W = sum(sets, (x) => x.w); for (const { w, vs } of sets) { const o = planOdds(S, c, { ...p, sealed: vs }); odds += w * o.odds; band = o.band || band; } return { odds: clamp(W > 0 ? odds / W * carryOdds(S, c, p) : 0, .01, .97), day: Math.round(calendar(S, c)[1]) + day, band, V: viewEV(S, c) }; } // the ballots have to carry first, and are then fixed
  const due = claimsDue(S, c), [dv, dh] = calendar(S, c, !p.sealed && !c.plans.some((x) => x.id === p.id)), kc = !!c.valuation?.kc, late = p.auto && !p.sealed && dv > 0, v1 = drift(S) ** 2, sd = (a, b, k) => Math.sqrt(v1 * (b - a) + (k ? 0 : .0009) + RESULTS * closes(S, S.cos[c.co], a, b)), s1 = late ? sd(0, dv, true) : 0, s2 = sd(late ? dv : 0, dh, kc), again = p.auto && !c.tries.amend && !c.pre, V0 = viewEV(S, c), band = [null, null], am = {}, Y = late ? [-1.05, 0, 1.05] : [0], Z = late ? [-1.28, -.524, 0, .524, 1.28] : QN, N = Y.length * Z.length; let odds = 0;
  for (const y of Y) {
    const q = late ? conform(ahead(S, c, dv, Math.exp(y * s1)), c, p) : p; // struck at the value of the day the ballots go out, which nobody knows yet either
    for (const z of Z) {
      const x = y * s1 + z * s2, W = ahead(S, c, dh, Math.exp(x)), r = passes(W, c, q, null, due); odds += r.ok / N; if (r.ok > .5) { const v = viewEV(W, c); band[0] = Math.min(band[0] ?? v, v); band[1] = Math.max(band[1] ?? v, v); }
      if (again && r.soft > .02) { // counsel may amend once to the court's number and ask again, at a value like the one that sank the first plan
        const g = Math.round(x / .1); if (am[g] == null) { am[g] = 0; const v = Math.exp(g * .1), a = { ...conform(ahead(S, c, dh, v), { ...c, valuation: { ...(c.valuation || {}), kc: courtK(S, c) } }, p), sealed: null }; for (const y1 of [-.8, .8]) am[g] += passes(ahead(S, c, dh + 13, v * Math.exp(y1 * sd(dh, dh + 13, true))), c, a, null, due).ok / 2; } odds += r.soft * am[g] / N;
      }
    }
  }
  return { odds: clamp(odds, .01, .97), day: S.day + Math.round(dh), band: band[0] == null ? null : band, V: V0 };
}

// ---------- filing ----------
const pickJudge = (S, city) => { const l = JUDGES.filter((j) => j.city === city); return pick(S, l.length ? l : JUDGES); };
const vendorPull = (co) => Math.min(.03 * coRev(co), Math.max(0, co.cash) * .6);        // suppliers move to cash in advance on the news of a petition; it comes back as working capital normalises
function dipNeed(S, c) { // new money for thirteen weeks and change: vendors on cash terms, advisers, operating burn
  const co = S.cos[c.co], ev = base(S, c), run = trueEbitda(co) - sum(co.segs, (s) => s.rev * IND[s.ind].cap) * co.mg.capex, n = minCash(co) * 2.5 + coRev(co) * .012 + Math.max(0, feeRun(c, ev) * 12 - run) - co.cash;
  return n < .012 * ev ? 0 : sig(Math.min(n, .14 * ev), 3);
}
export function previewFile(S, coId, type = 'free-fall', plan = null) { // plan: a draft of the player's own to ballot, for a prepack
  S = street(S, coId); const co = S.cos[coId]; if (!co || co.status === 'dead') return { ok: false, why: 'No such company.' };
  if (co.status === 'ch11') return { ok: false, why: `${co.name} is already in chapter 11. Once is usually enough.` };
  const D = totalDebt(S, co), k = capital(S, co), sol = type === 'prepack' ? co.sol : null; if (type !== 'prepack') { const x = vendorPull(co), o = owedBy(co), more = o > .01; S = { ...S, cos: { ...S.cos, [co.id]: { ...co, cash: co.cash - x, nwc: co.nwc + x, owed: null, ...(more ? { debt: [...co.debt, '_stub'] } : {}) } }, ...(more ? { debts: { ...S.debts, _stub: { ...STUB, id: '_stub', co: co.id, face: o, commit: o, issued: S.day, mat: S.day + 1300, holders: { ST: o }, claimX: 1, h: 1, rec: .4 } } } : {}) }; } // the estate as it will stand on the evening of the petition
  const c = blankCase(S, S.cos[coId], type), cs = classesOf(S, c), V = base(S, c), d = dist(S, c, V, { cs }), l7 = dist7(S, c, cs), r = recs(cs, d);
  const solvent = !co.dis && k.V > 1.55 * k.D && co.liq > 1.2, own = type === 'prepack' && plan && !sol ? normPlan(S, c, plan) : null, p = sol?.plan || own?.plan || planTemplate(S, c, 'debtor', { ride: type === 'prepack' }), votes = poll(S, c, p, cs, null), t = planTests(S, c, springTrap(p, votes), viewEV(S, c), votes, cs), supp = type === 'prepack' || type === 'prenegotiated';
  let why = null; if (!TYPES[type]) why = 'The court recognises four kinds of filing: free-fall, prenegotiated, prepack and 363.'; else if (!cs.some((x) => x.debts.length)) why = 'There is no debt to restructure.';
  else if (solvent) why = `${co.name} is solvent and current. The petition would be dismissed as a bad-faith filing, with remarks.`;
  else if (sol && !sol.res) why = `Ballots on the prepackaged plan are out until ${fmtDate(S, sol.due)}. Nothing is filed before they are counted.`;
  else if (sol && !sol.res.ok) why = `The ballots came back short. ${sol.res.why || 'No impaired class accepted.'} File without a prepackaged plan.`;
  else if (own?.err) why = own.err;
  else if (supp && !sol && !(t.ok && t.accepted.length)) why = own ? `The impaired creditors would not sign that. ${t.issues[0]?.t || ''}`.trim() : `There is no plan the impaired creditors would sign today. ${t.issues[0]?.t ? `${t.issues[0].t} ` : ''}File without one.`;
  else if (type === 'prepack' && !sol && S.day - (co.solDay ?? -999) < 65) why = 'These creditors were balloted a few weeks ago. They remember how it went.';
  const T = TYPES[type] || TYPES['free-fall'];
  return {
    ok: !why, why, type, typeLabel: T.label, solicits: type === 'prepack' && !sol, solicitation: sol ? solView(S, co) : null, ev: V, debt: D, liq: liquidation(S, S.cos[coId]).gross, months: T.months, fees: feeRun(c, V) * (T.months[0] + T.months[1]) / 2 + succFee(c), dip: dipNeed(S, c), fulcrum: fulcrumOf(S, c, V), equity: d.EQ, plan: p,
    classes: cs.filter((x) => x.key !== 'DIP').map((x) => ({ key: x.key, n: x.n, name: x.name, claim: x.claim, rec: x.key === 'EQ' ? null : r[x.key], value: d[x.key], floor: x.claim ? l7[x.key] / x.claim : 0 })),
    repaid: insiderPrefs(S, S.cos[coId], c).map((x) => ({ to: x.to, name: nameOf(S, x.to), amt: x.amt, net: x.net, d: x.d, lien: !!x.lien })), carry: type === 'prepack' && !sol && !why ? carryOdds(S, c, p) : null, courts: [...new Set(JUDGES.map((j) => j.city))].map((city) => ({ city, judges: JUDGES.filter((j) => j.city === city) }))
  };
}
const TYPES = { prepack: { months: [1.5, 2.5], label: 'Prepackaged' }, prenegotiated: { months: [4, 6], label: 'Prenegotiated' }, 363: { months: [3, 4], label: 'Section 363 sale' }, 'free-fall': { months: [9, 18], label: 'Free-fall' } };
export { TYPES as CASE_TYPES };
// Interest still due on paper redeemed or exchanged before the petition is a claim like any other once the stay applies, and joins the
// general unsecured class with its holders' names on it. A prepackaged case leaves trade and small claims alone, and pays it.
const STUB = { kind: 'NOTE', name: 'Unpaid Interest Claims', rank: 40, tc: true, stub: true, fix: true, cpn: 0, docs: {}, px: 0 };
function stubClaims(S, co) {
  const f = owedBy(co), h = {}; for (const k in co.owed) { const id = entity(S, k) && S.cos[k]?.status !== 'dead' ? k : 'ST'; h[id] = (h[id] || 0) + co.owed[k]; } delete co.owed; if (f > .01) addDebt(S, co, { ...STUB, docs: {}, face: f, commit: f, mat: S.day + 1300, holders: h });
}
function blankCase(S, co, type) {
  return {
    id: null, co: co.id, name: co.name, d0: S.day, stage: 'first', type, was: co.status, by: 'company', owner: co.ctrl || null, D0: totalDebt(S, co), px0: co.px, ev0: marketEV(S, co), court: { city: 'Wilmington', judge: { ...JUDGES[1] } }, need: 0,
    offers: [], pick: null, dip: null, ucc: null, valuation: null, tilt: 0, plans: [], plan: null, votes: {}, draft: null, want: null, bids: [], sale: null, challenge: null, pot: 0, av: 0, excl: { end: S.day + 87, ended: false, ext: 0 }, fees: 0,
    fails: 0, log: [], next: null, deadlines: [], outcome: null, result: null, sent: {}, tries: {}, law: LAW
  };
}
export function fileCh11(S, co, o = {}) {
  co = typeof co === 'string' ? S.cos[co] : co;
  if (!co || co.status === 'dead') return no('There is nothing left to reorganise.'); if (co.status === 'ch11') return no(`${co.name} is already in chapter 11.`);
  if (co.deal) { deals.dropDeal?.(S, co.deal, `${co.name} filed for chapter 11`); if (co.deal && !S.deals.some((d) => d.id === co.deal)) co.deal = null; }
  for (const d of S.deals.filter((x) => x.by === co.id)) deals.dropDeal?.(S, d.id, 'the bidder filed for chapter 11');
  if (co.status === 'dead') return no('There is nothing left to reorganise.'); if (S.flags.evt?.rot?.[co.id]?.told) Events.companyEvent(S, co, 'fraud'); // the schedules are sworn, so false accounts that he had been told of come out first (inside.js)
  let type = TYPES[o.type] ? o.type : 'free-fall', note = o.note || null; const vote = type === 'prepack' ? o.sealed || seal(S, co, o.plan) : null; if (vote && !vote.ok) { type = 'prenegotiated'; note = `Creditors were balloted on a prepackaged plan and it did not carry. ${vote.why || ''} The company files without the votes, to negotiate in court.`; } // section 1126(b): no ballots, no prepack
  const j = pickJudge(S, o.city), c = blankCase(S, co, type); delete co.sol; c.id = uid(S, 'K'); c.court = { city: j.city, judge: { ...j } }; c.by = o.by || 'company'; if (vote && !vote.ok) c.balked = true;
  S.cases.push(c); S.orders = S.orders.filter((x) => x.eid !== co.id);
  co.status = 'ch11'; co.div = 0; co.rat = 20; co.ch = (co.ch || 0) + 1; co.dis ||= { d: S.day, why: o.why || 'filing' }; co.boardBy = null; co.ctrl = null; co.ctrlDay = S.day; // the owner keeps its shares and its case (c.owner); the estate stops taking its instructions
  for (const id of S.order) if (S.cos[id].holders[co.id]) refreshControl(S, S.cos[id]);
  for (const D of debtsOf(S, co)) if (D.kind === 'RCF') { D.commit = D.face; if (D.face < 1e-6) removeDebt(S, D); }  // undrawn commitments terminate on default
  if (type !== 'prepack') { if (co.pv) filed(S, c, co); const x = vendorPull(co); co.nwc += x; cash(S, co.id, -x, 'ops'); stubClaims(S, co); }
  c.need = dipNeed(S, c); if (type !== 'prepack' || c.need > 0) c.offers = dipOffers(S, c);
  shutCo(S, co); priceCompany(S, co); H.onCreditEvent?.(S, co, 'bankruptcy');
  if (type === 'prepack' || type === 'prenegotiated' && !c.balked) { const cs = classesOf(S, c).filter((k) => k.rank >= 10 && k.rank < 40), v = vote?.votes || poll(S, c, planTemplate(S, c), classesOf(S, c), null); c.rsa = sum(cs.filter((k) => v[k.key]?.accept && !v[k.key].deemed), (k) => k.claim) > .5 * sum(cs, (k) => k.claim); } // who has signed, for the newspapers
  wire(S, c, c.by === 'creditors' ? 'ch11_invol' : 'ch11_file', { amt: money(c.D0) }, { facts: { offers: c.offers.length > 0 } }); legal.newsBreak?.(S, co.id); log(S, c, `${c.by === 'creditors' ? 'Creditors file an involuntary petition against' : 'Voluntary petition by'} ${co.name} in ${j.city}, before ${j.name}. ${TYPES[type].label}. Funded debt ${money(c.D0)}.${o.with?.length ? ` ${o.with.join(' and ')} joined as petitioners.` : ''}`); if (note) log(S, c, note.trim());
  const pc = j.pace, dipDay = type === 'prepack' ? 4 : rint(S, 9, 13); at(S, c, dipDay, 'dip', 'Final DIP hearing');
  if (type === 'prepack') { // the votes came with the petition; all that is left is one hearing on the disclosure and the plan together
    c.plans = [{ ...vote.plan, id: 'A', by: 'debtor', d: S.day, live: true, sealed: vote.votes, ...(vote.own ? { auto: null } : { auto: { ride: true }, basis: 'plan' }) }]; c.planN = 1; c.votes = { A: { ...vote.cast } }; c.stage = 'hearing'; at(S, c, rint(S, 28, 36) * pc, 'count', 'Combined hearing on disclosure statement and plan');
    log(S, c, `Votes were solicited before the petition (section 1126(b)): ${tallyText(vote.rows)}.`);
  }
  else {
    at(S, c, dipDay + rint(S, 3, 7), 'ucc', 'Formation of the unsecured creditors’ committee'); at(S, c, 87, 'excl', 'Exclusivity ends');
    if (type === '363') { c.stage = 'sale'; c.sale = newSale(S); at(S, c, rint(S, 17, 22), 'stalk', 'Stalking horse and bid procedures'); at(S, c, rint(S, 52, 60) * pc, 'auction', 'Auction'); }
    else if (type === 'prenegotiated') at(S, c, rint(S, 38, 52) * pc, 'plan', 'Plan and disclosure statement due');
    else at(S, c, rint(S, 105, 145) * pc, 'path', 'Debtor to choose between a plan and a sale');
  }
  reprice(S, co); petitionLetter(S, c); const rt = type === 'prepack' && c.plans[0].rights; if (rt && stakeOf(S, c).claims[rt.to]) rightsLetter(S, c, c.plans[0], classesOf(S, c), 'rights'); // the vote is over but the subscription is not
  return ok(`${co.name} has filed for chapter 11 in ${j.city}. ${j.name} presiding.`, { case: c.id });
}

// ---------- a prepackaged case ----------
// co.sol is a solicitation: ballots out for a week, then res, the count. Nothing is filed until the count is known, and
// a petition that follows carries the votes with it (plan.sealed). A company nobody at the table controls files by itself.
const SOLICIT = 5, STALE = 20;
const rnd4 = (v) => ({ deemed: v.deemed || null, accept: !!v.accept, outside: !!v.outside, silent: !!v.silent, prob: +!!v.accept, yesA: sig(v.yesA, 6), noA: sig(v.noA, 6), yesN: sig(v.yesN, 5), noN: sig(v.noN, 5), pA: sig(v.pA, 5), pN: v.pN == null ? null : sig(v.pN, 5), rows: v.rows.map((r) => ({ id: r.id, name: r.name, face: sig(r.face, 6), n: r.n, yes: r.yes == null ? null : sig(r.yes, 4), ins: !!r.ins })) });
const tallyText = (rows) => rows.map((r) => r.silent ? `nobody in ${r.name.toLowerCase()} voted` : `${r.name.toLowerCase()} ${pct(r.pA, 0)} in amount${r.pN == null ? '' : ` and ${pct(r.pN, 0)} in number`}, ${r.accept ? 'accepting' : 'rejecting'}`).join('; ') || 'every class is unimpaired';
function seal(S, co, plan = null, cast = {}) { // the count: funds and dispersed holders vote now, the player's ballot is the one cast
  const c = blankCase(S, co, 'prepack'), cs = classesOf(S, c), p = { ...(plan || planTemplate(S, c, 'debtor', { ride: true })), id: 'A', by: 'debtor' }; c.votes = { A: cast };
  const V = viewEV(S, c), votes = poll(S, c, p, cs, S), t = planTests(S, c, springTrap(p, votes), V, votes, cs), rows = cs.filter((k) => votes[k.key] && !votes[k.key].deemed).map((k) => ({ key: k.key, n: k.n, name: k.name, pA: sig(votes[k.key].pA, 4), pN: votes[k.key].pN == null ? null : sig(votes[k.key].pN, 4), accept: !!votes[k.key].accept, silent: !!votes[k.key].silent }));
  return { d: S.day, ok: t.ok && !!t.accepted.length, own: !!plan, plan: p, cast: { ...cast }, rows, why: t.issues[0]?.t || null, votes: Object.fromEntries(Object.entries(votes).filter(([, v]) => v).map(([k, v]) => [k, rnd4(v)])) };
}
function preCase(S, id) { // a case that does not exist yet, so that ballots and previews can be read the usual way
  const co = S.cos[id], s = co?.sol; if (!s || s.res) return null; return { ...blankCase(S, co, 'prepack'), id: 'pre:' + id, pre: true, stage: 'vote', plans: [s.plan], votes: { [s.plan.id]: s.votes }, deadlines: [{ day: s.due, label: 'Ballots are counted', ev: 'count', arg: null }] };
}
export function solView(S, co) { const s = (typeof co === 'string' ? S.cos[co] : co)?.sol; return s ? { d: s.d, due: s.due, stale: s.due + STALE, own: s.own, city: s.city, case: s.res ? null : s.plan.id, plan: s.plan, votes: s.votes, counted: !!s.res, ok: s.res?.ok ?? null, why: s.res?.why ?? null, rows: s.res?.rows || [] } : null; }
const canVote = (S, co) => { const c = blankCase(S, co, 'prepack'), p = planTemplate(S, c, 'debtor', { ride: true }); return votable(S, c, p).length > 0; };
// The classes whose ballot the player has for this plan: his claims, and his shares if the plan gives the old shares anything. held: $ of claims, or a fraction of the shares.
export function votable(S, c, p) {
  const x = stakeOf(S, c); return classesOf(S, c).filter((k) => (k.key === 'EQ' ? x.eq > 1e-4 && gets(p.tr.EQ) : x.claims[k.key] && impaired(k, p.tr[k.key]))).map((k) => ({ key: k.key, k, held: k.key === 'EQ' ? x.eq : x.claims[k.key] }));
}
function solicit(S, co, o = {}) {
  const g = blankCase(S, co, 'prepack'), own = root(S, co.id) === 'P'; co.sol = { d: S.day, due: S.day + SOLICIT, city: o.city || null, why: o.why || null, own, auto: !o.plan, plan: { ...(o.plan || planTemplate(S, g, 'debtor', { ride: true })), id: 'pre:' + co.id, by: 'debtor', d: S.day, live: true }, votes: {}, res: null }; co.solDay = S.day;
  shutCo(S, co); ballots(S, preCase(S, co.id)); return ok(`Ballots are out on a prepackaged plan for ${co.name}. They are counted on ${fmtDate(S, co.sol.due)}, and nothing is filed before that.`, { solicit: co.sol.due });
}
export const petition = (S, co, o) => (o.type === 'prepack' && canVote(S, co) ? solicit(S, co, o) : fileCh11(S, co, o)); // a board you do not control asks for your vote before it files
function solDaily(S, co) { // true while the ballots are out or the count is fresh
  const s = co.sol, P = root(S, co.id) === 'P'; if (!s) return false;
  if (s.own !== P || S.day > s.due + STALE) {
    delete co.sol; for (const m of S.inbox) if (['sol', 'solres'].includes(m.tag) && m.co === co.id && !m.done) Object.assign(m, { done: true, lapsed: true, result: s.own !== P ? 'The company has changed hands, and its new owner has other plans.' : 'The ballots went stale.' });
    if (s.own !== P) { const by = co.ctrl ? nameOf(S, co.ctrl) : null, x = Object.values(co.holders).length ? groupStake(S, 'P', co) : 0; inbox(S, { from: COUNSEL, cos: [co.id], co: co.id, kind: 'ch11', tag: 'solend', subj: `${co.name}: the ballots count for nothing`, body: P ? `You took control of ${co.name} while its board was collecting votes on a prepackaged plan. The board that asked has gone, so the ballots are void and nothing will be filed on them. What happens next is your decision.` : `You no longer control ${co.name}: you hold ${pct(x)} of the shares${by ? `, and ${by} has the board` : ', and that is not a majority'}. The prepackaged plan was yours to propose, so it goes with the control. ${s.res ? 'The votes were counted and will not be used.' : 'The ballots will not be counted.'} Nothing has been filed.` }); } return false;
  }
  if (!s.res && S.day >= s.due) {
    s.res = seal(S, co, s.plan, s.votes); s.res.own = !s.auto; for (const m of S.inbox) if (m.tag === 'sol' && m.co === co.id && !m.done) Object.assign(m, { done: true, lapsed: true });
    if (!s.own) { const r = s.res; fileCh11(S, co, { type: 'prepack', sealed: r, city: s.city, why: s.why }); return true; }
    const r = s.res, alt = ['prenegotiated', 'free-fall'].find((t) => previewFile(S, co.id, t).ok), acts = r.ok ? [{ label: 'File the petition', act: { type: 'ch.file', co: co.id, kind: 'prepack', ...(s.city ? { city: s.city } : {}) }, tone: 'good' }] : alt ? [{ label: alt === 'free-fall' ? 'File without a plan' : 'File with the terms and no votes', act: { type: 'ch.file', co: co.id, kind: alt }, tone: 'bad' }] : [];
    inbox(S, { from: COUNSEL, cos: [co.id], co: co.id, kind: 'ch11', tag: 'solres', subj: `${co.name}: the ballots are in`, exp: s.due + STALE, acts: [...acts, { label: 'Do not file', act: { type: 'ch.file', co: co.id, kind: 'prepack', drop: true } }],
      body: `${cap1(tallyText(r.rows))}.\n\n${r.ok ? `The plan carries. File now and one hearing is left, on the disclosure statement and the plan together, about six weeks after the petition. No fees have been spent on a case yet; they start the day you file. The ballots go stale on ${fmtDate(S, s.due + STALE)}.` : `The plan does not carry. ${r.why || ''} Nothing has been filed, and nobody outside the room knows. You can file without the votes, or not at all.`}` });
  }
  return S.day <= s.due + SOLICIT;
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
function shut(S, c, tag = null) { for (const m of S.inbox) if (m.case === c.id && !m.done && !m.keep && (!tag || m.tag === tag)) { m.done = true; m.lapsed = true; } } // decisions whose moment has passed
function settled(S, c) { // a ballot or a complaint can be dealt with from the case page: a letter that has nothing left to ask closes itself
  const moot = ({ act: a } = {}) => (a?.type === 'ch.vote' ? c.votes?.[a.plan]?.[a.cls] != null : a?.type === 'ch.rights' ? c.rightsYes != null : a?.type === 'ch.challenge' ? c.challenge?.items.some((i) => i.id === a.item && (i.st !== 'open' || i.held)) : false);
  for (const m of S.inbox) if ((m.case === c.id || c.pre && m.co === c.co) && !m.done && ['vote', 'inv', 'sol'].includes(m.tag) && m.acts?.length && m.acts.every(moot)) Object.assign(m, { done: true, read: true, result: 'Answered from the case page.' });
}
const shutCo = (S, co) => { for (const m of S.inbox) if ((m.kind === 'distress' || m.tag === 'sol' || m.tag === 'solres') && m.co === co.id && !m.done) Object.assign(m, { done: true, read: true, result: 'The petition settled it.' }); }; // the letters about what to do before a petition
function petitionLetter(S, c) {
  const x = stakeOf(S, c), j = c.court.judge; if (!x.any && !S.watch.includes(c.co)) return;
  const cs = classesOf(S, c), d = dist(S, c, base(S, c), { cs }), r = recs(cs, d), f = cs.find((k) => k.key === fulcrumOf(S, c, base(S, c))), o = S.cos[c.co].pv ? outlook(S, S.cos[c.co], c) : null; // of a listed company the letter says where the money runs out, and the page what it is likely to come to
  const came = S.cos[c.co].pv?.step === S.day, say = came ? 'You brought it here. It needs a loan to live on, which the judge can put ahead of the lenders, and then somebody to make the first bid. Both are open to you. Neither is promised to you: others may lend, and others may bid.' : x.owner ? `You are now debtor in possession, which is to say you still have the keys and now need permission to use them. Your shares sit behind ${money(sum(cs, (k) => k.claim))} of claims.` : x.face > 0 ? `You hold ${money(x.face)} of claims. ${c.type === 'prepack' ? 'Collection is stayed, and the votes were counted before the petition.' : 'Collection is stayed; voting is not.'}` : x.eq > 0 ? `You hold ${pct(x.eq)} of the shares, which are now an option on other people’s optimism.` : 'You have no position in this. You could acquire one.';
  const acts = []; if (x.owner && c.offers.length) for (const o of c.offers.slice(0, 3)) acts.push({ label: `Take the DIP from ${o.name}: ${money(o.amt)} at S+${Math.round(o.spread * 1e4)}, ${o.roll ? `${o.roll}:1 roll-up` : 'no roll-up'}`, act: { type: 'ch.dip', case: c.id, pick: o.id } });
  if (!x.owner && (x.any || came) && c.need > 0) {
    const t = [true, false].map((prime) => previewDip(S, c.id, { prime, spread: prime ? .085 : .105, roll: prime ? 1 : 0 })).find((q) => q.ok);
    if (t) acts.push({
      label: `Offer the DIP yourself: ${money(t.terms.amt)} at S+${Math.round(t.terms.spread * 1e4)}, ${t.terms.prime ? 'priming' : 'junior to the first lien'}`,
      act: { type: 'ch.dip', case: c.id, amt: t.terms.amt, spread: t.terms.spread, fee: t.terms.fee, roll: t.terms.roll, prime: t.terms.prime }, tone: 'good'
    });
  }
  letter(S, c, 'petition', {
    tag: 'dip', subj: `${c.name} has filed for chapter 11`,
    body: `${j.name} has the case in ${c.court.city}. ${j.blurb}\n\n${say}\n\n${o ? `${c.adds ? `The filing has added about ${money(c.adds)} to what is owed without security: bills held back, rent on leases it gives up, severance. ` : ''}${c.stage === 'sale' ? `We would guess that the sale brings about ${money(o.price)}. On that the lenders at the front get about` : c.type === 'prepack' ? 'The plan came with the petition, and leaves suppliers alone. By our guess the lenders at the front get about' : 'It may end in a plan or in a sale. By our guess, over both, the lenders at the front get about'} ${Math.round(100 * (o.cls[cs.find((k) => k.rank >= 10 && k.rank < 40)?.key] ?? 1))} cents on the dollar, suppliers and others without security about ${Math.round(100 * (o.cls.GUC || 0))}, and ${x.owner ? 'your shares' : 'the old owner'} ${o.eq > .5 ? `perhaps ${money(o.eq)}` : 'nothing'}.` : `At today’s value of ${money(base(S, c))} the money runs out in ${f ? f.name.toLowerCase() : 'nobody’s class, which is unusual'}${f && f.claim ? `, at ${cents(r[f.key])} cents by the waterfall, before management’s part of any new shares` : ''}.`}${x.owner && acts.length ? ' The company needs a DIP loan. If you express no view, the court will be shown the cheapest offer.' : c.need ? ` The company wants ${money(c.need)} of DIP money, and the hearing is on ${fmtDate(S, pending(c, 'dip')?.day || S.day)}. You may offer it.` : ''}`,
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
    const prime = !top || cover > 1.35; mk({ by: f.id, name: f.name, amt: sig(c.need * rrange(S, .85, 1.1), 3), spread: sig((prime ? .085 : .105) + .015 * T + rrange(S, 0, .015), 3), fee: sig(prime ? .035 : .05, 3), roll: 0, prime, contested: prime && !!top, mile: rint(S, 130, 180), lenders: { [f.id]: 1 } });
  }
  return out;
}
const dipScore = (S, c, o) => o.spread + o.fee + .035 * o.roll + (o.mile < 90 ? .015 : 0) + (o.amt < c.need * .8 ? .10 * (1 - o.amt / c.need) : 0) + (o.prime && o.contested ? .05 : 0); // all-in cost, in rate terms, as the debtor's adviser would add it up
// What new DIP money does to everyone else, assuming it is spent keeping the business alive: dist() rerun with the loan, and any roll-up, in
// place. dip and dip7 are what the new lender collects per dollar at market value and in a chapter 7. Lending behind the first lien is not
// lending last: the loan's superpriority claim reaches value no lien covers before anybody unsecured does (364(c)(1)).
export function dipEffect(S, c, o) {
  const co = S.cos[c.co], cs = classesOf(S, c), b = dist(S, c, base(S, c), { cs }), top = secTop(S, c), ds = debtsOf(S, co).filter((D) => D.face > 0).map((D) => ({ ...D })); let want = Math.min(o.roll || 0, c.court.judge.roll) * o.amt, rolled = 0;
  for (const i of top?.debts || []) { const D = ds.find((x) => x.id === i), f = Math.min(want, D.face); D.face -= f; want -= f; rolled += f; } const more = [['_n', o.amt, 0], ['_r', rolled, 1]].filter((x) => x[1] > 0);
  for (const [id, face, k] of more) ds.push({ id, kind: 'DIP', rank: o.prime ? k : 25, face, silo: null }); const c2 = cs.map((k) => ({ ...k, debts: [...k.debts], claim: k.key === top?.key ? k.claim - rolled : k.claim })); let dip = c2.find((k) => k.key === 'DIP');
  if (!dip) c2.unshift(dip = { key: 'DIP', n: 0, rank: 0, silo: null, name: 'DIP', debts: [], claim: 0, other: 0 }); for (const [id, face] of more) { dip.debts.push(id); dip.claim += face; }
  const debts = ds.filter((D) => D.face > 1e-9), a = dist(S, c, base(S, c), { cs: c2, debts }), a7 = dist7(S, c, c2, { debts });
  return { rolled, dip: a.DIP / dip.claim, dip7: a7.DIP / dip.claim, rows: cs.filter((k) => k.key !== 'DIP').map((k) => { const q = c2.find((x) => x.key === k.key); return { key: k.key, name: k.name, rank: k.rank, before: k.key === 'EQ' ? b.EQ : b[k.key] / k.claim, after: k.key === 'EQ' ? a.EQ : q.claim > 1e-9 ? a[k.key] / q.claim : 1 }; }) };
}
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
  const fx = dipEffect(S, c, q);
  return { ok: !why, why, terms: q, notes, floor: fx.dip7, covered: fx.dip, need: c.need, consent, cover, score: sc, best, wins: sc <= best + 1e-9, yield: y, income: amt * (q.spread + S.mac.short + q.fee), rolled: q.roll * amt, offers: c.offers.map((x) => ({ ...x, score: dipScore(S, c, x) })) };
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
  wire(S, c, 'ch11_dip', { who: q.name, amt: money(q.amt) }, { facts: { prime: top ? !!q.prime : null, ratio: rolled / q.amt, incumbent: Object.keys(q.lenders).some((k) => top?.debts.some((i) => S.debts[i]?.holders[k] > 0) || rolled > 0), mile: q.mile, rivals: c.offers.some((x) => x.by !== q.by) } }); log(S, c, `DIP approved: ${money(q.amt)} from ${q.name} at S+${Math.round(q.spread * 1e4)}${rolled ? `, rolling up ${money(rolled)}` : ''}${q.prime ? '' : ', junior to the first lien'}.${notes.length ? ' The judge had notes: ' + notes.join('; ') + '.' : ''}`);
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
  const co = S.cos[c.co], add = coRev(co) * (['RETL', 'REST', 'LEIS', 'AIRL', 'HOSP'].includes(co.ind) ? rrange(S, .015, .04) : rrange(S, .002, .01)); if (c.adds == null) { co.otherL += add; log(S, c, `Leases and contracts rejected. Landlords and counterparties file ${money(add)} of damages claims.`); }
  const cs = classesOf(S, c), uns = cs.filter(unsecured), pool = sum(uns, (k) => k.claim), m = {}, members = []; if (pool < .5) { log(S, c, 'Nobody unsecured could be found to sit on a committee.'); return; }
  let st = 0; for (const k of uns) for (const i of k.debts) for (const e in S.debts[i].holders) { const f = S.debts[i].holders[e]; if (e === 'ST') st += f; else { const r = mine(S, e) ? 'P' : e; m[r] = (m[r] || 0) + f; } }
  const mineF = m.P || 0; delete m.P; for (const e of Object.keys(m).sort((a, b) => m[b] - m[a]).slice(0, 3)) members.push({ id: e, name: nameOf(S, e), claim: m[e], kind: 'fund' });
  if (st > 0) members.push({ id: null, name: 'Indenture trustee for the notes', claim: st, kind: 'trustee' }); const g = cs.find((k) => k.key === 'GUC')?.other || 0, h = hash(c.id + c.co);
  for (let i = 0; i < 3 && g > 0; i++) members.push({ id: null, name: VENDORS[(h + i * 5) % VENDORS.length], claim: g * [.09, .06, .04][i], kind: 'trade' });
  c.ucc = { d: S.day, members, pool, counsel: pick(S, FIRMS.law), fa: pick(S, FIRMS.fa), player: false, invited: c.owner !== 'P' && mineF > 0 && (mineF >= pool * .05 || mineF > (members[2]?.claim ?? 0)), snap: null };
  wire(S, c, 'ch11_ucc', { amt: money(pool) }, { facts: { members: members.length, trustee: st > 0, trade: members.filter((x) => x.kind === 'trade').length } }); log(S, c, `Committee of ${members.length} appointed for ${money(pool)} of unsecured claims. ${c.ucc.counsel} and ${c.ucc.fa} retained, at the estate’s expense.`);
  parToDistressed(S, c); buildChallenge(S, c); const dl = pending(c, 'count') ? 25 : 55; at(S, c, dl, 'chal', 'Challenge deadline: prepetition lenders’ liens and claims'); at(S, c, 14, 'inv', 'Committee counsel reports on its investigation');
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
const uncsOf = (cs, d) => sum(cs.filter(unsecured), (k) => d[k.key]);
// Section 546(e) shelters settlement payments and transfers in connection with a securities contract, whoever is paid. A buyback is one. A plain dividend is not: Boston Generating, 617 B.R. 442, let one in that was paid as part of a tender, and told the plain
// ones apart. SHELTER: what is left of the odds, by kind; .3 and not nothing, because the debtor has itself to be a financial institution, as the customer of the bank that acts for it in the purchase. The section never bars the federal claim for
// actual intent, 548(a)(1)(A), with its two years: so whoever ran the company and was bought out while it failed most tests of solvency keeps the odds up to INTENT. Without that, emptying it by buyback was three times as safe as by dividend.
const SHELTER = { buyback: .3, recap: .95 }, INTENT = .7, GRADE = { sound: .25, thin: .8, unsafe: 1.25, insolvent: 1.5 };
const gradeOf = (r) => { const low = r.debt >= .8 * (r.debt + r.sh * r.px), thin = !(r.ebitda >= 1.5 * r.int); return low && thin ? 'unsafe' : low || thin ? 'thin' : 'sound'; }; // off the published accounts, where nobody kept a ledger: debt against value, earnings against interest. An ordinary dividend of a company that could pay it is not a fraudulent transfer
function paidOut(S, co, c) { // [{d, amt, to, n, k, bb, bad, div}]: by who was paid, by buyback or not, and by whether two years reach it
  const m = {}, add = (r, amt, to, grade, kind, n) => {
    const near = c.d0 - r <= LOOKBACK, bb = kind === 'buyback', who = to && to !== 'PUB' && entity(S, to) ? to : null, bad = bb && near && !!who && ['unsafe', 'insolvent'].includes(grade), x = m[[n || who || 'PUB', near, bb, bad].join('|')] ||= { d: r, amt: 0, to: who, w: 0, bb, bad, div: false };
    x.d = Math.max(x.d, r); x.amt += amt; x.w += amt * (GRADE[grade] ?? 1) * (bad ? INTENT : SHELTER[kind] ?? 1); if (n) x.n = n; if (['dividend', 'recap'].includes(kind)) x.div = true;
  }, ledger = [].concat(co.legalFT || []).filter((x) => fin(x?.d) && x.amt > 0 && S.day - x.d <= 1040);
  if (ledger.length) for (const x of ledger) add(x.d, x.amt, x.to ?? c.owner, x.grade, x.kind, x.n);
  else {
    let who = null, s = .1; for (const k in co.holders) if (co.holders[k] / co.shares > s) { s = co.holders[k] / co.shares; who = k; } const since = who ? entity(S, who)?.port.eq[co.id]?.day ?? 0 : 0; // section 550 reaches whoever was paid, so a new owner does not answer for the last one's dividends
    for (const r of co.q) { if (S.day - r.d > LOOKBACK || !(r.debt + r.otherL > .6 * r.sh * r.px)) continue; const z = who && r.d >= since ? s : 0, g = gradeOf(r); for (const [a, kind] of [[-Math.min(0, r.div || 0), 'dividend'], [-Math.min(0, r.bb || 0), 'buyback']]) if (a > 0) { if (z) add(r.d, a * z, who, g === 'unsafe' && kind === 'buyback' ? 'thin' : g, kind); add(r.d, a * (1 - z), 'PUB', g, kind); } } // a holder of a tenth is not whoever ran it
  }
  return Object.values(m).filter((x) => x.amt > Math.max(.3, .008 * c.D0)).sort((a, b) => (b.to != null) - (a.to != null) || b.amt - a.amt).slice(0, 4).map((x) => ({ ...x, k: x.w / x.amt }));
}
function priorPay(S, co, c) { if (fresh(c)) return paidOut(S, co, c); // [{d, amt, to, k}] (k scales the odds) dividends and recaps, insiders and public apart: from manage.js's ledger if it kept one, else off the cash-flow statements
  const m = {}, add = (d, amt, to, k, n) => { const x = m[n ? `${n}|${c.d0 - d <= LOOKBACK}` : to || 'PUB'] ||= { d, amt: 0, to: to && to !== 'PUB' && entity(S, to) ? to : null, w: 0 }; x.d = Math.max(x.d, d); x.amt += amt; x.w += amt * k; if (n) x.n = n; }, ledger = [].concat(co.legalFT || []).filter((x) => fin(x?.d) && x.amt > 0 && S.day - x.d <= 1040);
  if (ledger.length) for (const x of ledger) add(x.d, x.amt, x.to ?? c.owner, ({ sound: .25, thin: .8, unsafe: 1.25, insolvent: 1.5 }[x.grade] ?? 1) * (x.n && x.kind === 'recap' ? .95 : 1), x.n); // n: a private company knows its owner by name (priv.js), and what he took in the last two years, which section 548 reaches, is kept apart from what went before
  else {
    const q = co.q.filter((r) => S.day - r.d <= 520 && r.debt + r.otherL > .6 * r.sh * r.px); let who = null, s = .1;
    for (const k in co.holders) if (co.holders[k] / co.shares > s) { s = co.holders[k] / co.shares; who = k; } const since = who ? entity(S, who)?.port.eq[co.id]?.day ?? 0 : 0; // section 550 reaches whoever was paid, so a new owner does not answer for the last one's dividends
    for (const r of q) { const a = -Math.min(0, r.div || 0) - Math.min(0, r.bb || 0), z = who && r.d >= since ? s : 0; if (a > 0) { if (z) add(r.d, a * z, who, .9); add(r.d, a * (1 - z), 'PUB', .9); } }
  }
  return Object.values(m).filter((x) => x.amt > Math.max(.3, .008 * c.D0)).sort((a, b) => (b.to != null) - (a.to != null) || b.amt - a.amt).slice(0, 2).map((x) => ({ ...x, k: x.w / x.amt }));
}
// What a private company's estate may expect to have back of what its owner took out: the middle of the odds buildChallenge draws from, less the cost and the wait. The payments are on its page for anybody to read, so whoever sells a claim on it has reckoned with them.
const dues = (S, co, c) => STEPS * sum(priorPay(S, co, c), (f) => f.amt * Math.min(.9, (c.d0 - f.d <= LOOKBACK ? .45 : .21) * f.k * (fresh(c) || f.to || f.n ? 1 : .3)));
export const inPlay = (S, co) => (co.legalFT?.length ? dues(S, co, blankCase(S, co, 'free-fall')) : 0);
// Old debt repaid early to whoever controlled the company, from the list ledger.js keeps (co.insPref). What comes back revives as a claim (502(h)),
// so the estate is better off by the payment less what that claim would collect at today's value; and there is no preference at all if a
// chapter 7 would have paid it anyway (547(b)(5)). Money lent again afterwards is new value only so far as no good lien secures it (547(c)(4)(A)):
// a loan that came back on a first lien leaves the estate no better off than the repayment did. One entry for each payee.
function insiderPrefs(S, co, c) {
  const m = {}, V = base(S, c), cs = classesOf(S, c), ds = debtsOf(S, co);
  for (const x of co.insPref || []) {
    if (c.d0 - x.d > INSIDE || !(x.amt > 0)) continue; const to = entity(S, x.to) && S.cos[x.to]?.status !== 'dead' ? x.to : entity(S, x.by) ? x.by : null; if (!to) continue;
    const l = [...cs, { key: '_p', rank: x.rank, silo: null, debts: ['_p'], claim: x.amt, other: 0 }], o = { cs: l, debts: [...ds, { id: '_p', kind: 'NOTE', rank: x.rank, silo: null, face: x.amt }] }, r = dist(S, c, V, o)._p / x.amt, r7 = dist7(S, c, l, { debts: o.debts })._p / x.amt; if (r7 > .985) continue;
    const y = m[to] ||= { to, by: x.by, d: x.d, amt: 0, net: 0, cov: 9 }; y.d = Math.max(y.d, x.d); y.amt += x.amt; y.net += x.amt * (1 - r); y.cov = Math.min(y.cov, x.cov ?? 1);
  }
  return Object.values(m).map((y) => { const again = sum(ds, (D) => (D.issued > y.d && D.kind !== 'DIP' && D.rank >= 40 && !D.silo ? sum(Object.keys(D.holders), (h) => (h === y.to || root(S, h) === y.by ? D.holders[h] : 0)) : 0)); return { ...y, net: y.net * Math.max(0, 1 - again / y.amt), recent: c.d0 - y.d <= PREF }; }).concat(lienPrefs(S, co, c)).filter((y) => y.net > .05).sort((a, b) => b.net - a.net);
}
// A lien given to an insider's old notes is a preference to him for the same year. Where nearly all of them were his the lien itself goes (lmtClaims). Where strangers took it as well their part stands
// after ninety days, and he owes what his is worth to him instead: section 550(a) gives the estate the property or its value.
function lienPrefs(S, co, c) {
  const x = c.owner && [].concat(co.lmt || []).filter((x) => x?.kind === 'exchange' && fin(x.d) && c.d0 - x.d > PREF && c.d0 - x.d <= INSIDE && (!x.lit || x.lit === 'void')).pop(); if (!x) return [];
  const ds = debtsOf(S, co), l = ds.filter((D) => x.ids?.includes(D.id) && D.rank < 40), F = sum(l, (D) => D.face), his = (D) => heldBy(S, D, c.owner), amt = sum(l, his), to = S.debts[[].concat(S.lmts?.find((y) => y.id === x.lmt)?.spec?.target || [])[0]]?.rank ?? 40; if (!(amt > .02 * F) || amt >= .9 * F || !(to > l[0].rank)) return [];
  const cs = [...classesOf(S, c), { key: '_p', rank: to, silo: null, debts: ['_p'], claim: 1e-6, other: 0 }], debts = [...ds, { id: '_p', kind: 'NOTE', rank: to, silo: null, face: 1e-6 }], d = dist(S, c, base(S, c), { cs, debts }), d7 = dist7(S, c, cs, { debts }), rec = (o, D) => { const k = cs.find((k) => k.debts.includes(D.id)); return k?.claim > 0 ? Math.min(1, o[k.key] / k.claim) : 0; };
  return d7._p / 1e-6 > .985 ? [] : [{ to: c.owner, by: c.owner, d: x.d, amt, net: sum(l, (D) => his(D) * Math.max(0, rec(d, D) - d._p / 1e-6)), cov: 1, recent: false, lien: true }];
}
// For whoever is about to lend to a company that repaid him within the year.
export function relendNote(S, coId, from, rank) {
  const co = S.cos[coId], r = root(S, from), l = (co?.insPref || []).filter((x) => S.day - x.d <= INSIDE && (x.to === from || x.by === r)); if (!l.length) return null; const amt = sum(l, (x) => x.amt), who = from === 'P' || r === 'P' ? 'your side' : nameOf(S, from);
  return `${co.name} has repaid ${who} ${money(amt)} of older debt within the year. If it files, the estate can sue to have that back (section 547). ${rank < 40 ? 'Lending on a lien does not cure it: only new value that no good lien secures is set off, section 547(c)(4).' : 'Lending again without a lien is new value, and comes off what it could sue for.'}`;
}
const agoOf = (n) => (n <= 1 ? 'on the eve of the petition' : n <= PREF ? `${n} trading days before the petition` : 'within a year of the petition');
// Which past liability-management deals give the *estate* a claim? A drop-down or pari-plus moved assets away from
// it, perhaps for too little (548, 544(b)). An exchange inside ninety days gave liens to old unsecured paper (547).
// An uptier does neither: it rearranges lenders among themselves, and that grievance is the excluded lenders' own
// (Caplin v. Marine Midland), pleaded in lmt.js. A deal a court has already dealt with is left alone; one whose suit was
// merely stayed by the petition ('void') is not. Each entry carries the structure as it would stand after a win.
function lmtClaims(S, co, c) {
  const ds = debtsOf(S, co), had = [].concat(co.lmt || []).filter((x) => fin(x?.d) && c.d0 - x.d <= LOOKBACK && (!x.lit || x.lit === 'void')), out = [], ids = (l) => new Set(l.flatMap((x) => x.ids || []));
  const S1 = ids(had.filter((x) => x.kind === 'dropdown' || x.kind === 'pariplus')), Z = new Set(ds.filter((D) => D.silo && S1.has(D.id)).map((D) => D.silo)), silo = ds.filter((D) => Z.has(D.silo));
  if (silo.length) { const nm = co.silos?.[silo[0].silo]?.name || 'unrestricted subsidiary'; out.push({ how: 'silo', ids: silo.map((D) => D.id), title: `Recovering the assets moved to ${nm}`, law: 'Sections 544(b) and 548: constructive fraudulent transfer. The company got too little for what left', p: [.15, .45], defName: `The ${nm} lenders` }); }
  const his = (x) => { const l = ds.filter((D) => x.ids?.includes(D.id)), F = sum(l, (D) => D.face); return !!c.owner && F > 0 && sum(l, (D) => heldBy(S, D, c.owner)) >= .9 * F; }, ex = had.filter((x) => x.kind === 'exchange' && (c.d0 - x.d <= PREF || c.d0 - x.d <= INSIDE && his(x))).pop(), X = ids(ex ? [ex] : []), nt = ds.filter((D) => X.has(D.id) && D.rank < 40), L = ex && S.lmts?.find((l) => l.id === ex.lmt), to = S.debts[[].concat(L?.spec?.target || [])[0]]?.rank ?? 40, n = ex ? c.d0 - ex.d : 0;
  if (nt.length && to > nt[0].rank) out.push({ how: 'pref', ids: nt.map((D) => D.id), to, title: `Avoiding the liens given to exchanged notes ${n > 1 ? `${n} trading days before` : 'on the eve of'} the petition`, ...(n > PREF ? { law: 'Section 547(b)(4)(B): a preference to an insider, whom the estate can pursue for a year. Old debt of the owner’s was given new security', p: [.25, .5], defName: nameOf(S, c.owner) } : { law: 'Section 547: a preference. Old debt was given new security inside ninety days', p: [.35, .65], defName: 'The exchanging noteholders' }) });
  return out;
}
// The capital structure as it would stand if a claim succeeded. Whoever lent into a drop-down gave value and keeps a
// lien for it (548(c)), so those loans come back as first lien; notes that took a preference go back where they were.
const undone = (S, co, i) => debtsOf(S, co).map((D) => (i.kind === 'insider' ? D.id === i.debt ? { ...D, rank: 60, silo: null, guar: null } : D : !i.ids?.includes(D.id) ? D : i.how === 'pref' ? { ...D, rank: i.to } : { ...D, silo: null, guar: null, rank: Math.max(20, D.rank) }));
function claimValue(S, c, i) { // what everybody else unsecured would gain at today's value. The defendants' own paper is counted in a class of its own
  const co = S.cos[c.co], ids = i.kind === 'lmt' ? i.ids : i.kind === 'insider' ? [i.debt] : [], b = base(S, c); if (!ids || !['lien', 'lmt', 'insider'].includes(i.kind)) return i.val; let l = classesOf(S, c); const U = (o) => uncsOf(l, dist(S, c, b, { cs: l, pot: 0, ...(fresh(c) ? {} : { av: 0 }), ...o }));
  if (ids.length) { l = l.map((k) => { const mv = k.debts.filter((x) => ids.includes(x)); return mv.length ? { ...k, debts: k.debts.filter((x) => !mv.includes(x)), claim: k.claim - sum(mv, (x) => S.debts[x].face) } : k; }).filter((k) => k.key === 'EQ' || k.claim > 1e-9); l.push({ key: 'DEF', rank: 98, silo: null, name: '', debts: ids.filter((x) => S.debts[x]), claim: 1, other: 0 }); }
  return Math.max(0, U(i.kind === 'lien' ? { unenc: Math.min(.7, (co.unenc || .08) + i.amt) } : { debts: undone(S, co, i) }) - U({}));
}
const valOf = (S, c, i) => (i.st === 'open' ? sig(claimValue(S, c, i), 4) : i.val);             // a lien claim is worth what the structure says today, so it moves until it is filed
// Money had back by a lawsuit goes to the estate, and lenders who are short share in it: what of it reaches the unsecured classes, in dollars and in cents on their claims. A slice of the lenders' collateral is theirs alone.
const fetches = (S, c) => (c.stage === 'sale' ? c.sale?.win?.amt ?? outlook(S, S.cos[c.co], c)?.price : null) ?? base(S, c); // what the business brings in: in a sale that is the likely bid, and less than it is worth
export function reach(S, c, i, amt = valOf(S, c, i)) {
  const cs = classesOf(S, c), W = sum(cs.filter(unsecured), (k) => k.claim), V = fetches(S, c), at = (o) => uncsOf(cs, dist(S, c, V, { cs, ...o })), x = i && carved(S, i) ? amt : Math.max(0, at({ more: amt }) - at({})); return { amt: x, cents: W > 0 ? x / W : 0, shared: x < amt - Math.max(.05, .01 * amt) };
}
const wonSoFar = (S, c) => { const co = S.cos[c.co], cs = classesOf(S, c), W = sum(cs.filter(unsecured), (k) => k.claim), V = fetches(S, c), U = (S, c) => uncsOf(cs, dist(S, c, V, { cs })); return W > 0 ? (U(S, c) - U(withCo(S, { ...co, cash: co.cash - Math.min(c.av || 0, Math.max(0, co.cash)) }), { ...c, av: 0, pot: 0, pots: [] })) / W : 0; }; // cents
const worthTo = (S, c, i, x = reach(S, c, i, i.val)) => `${money(i.val)} to ${carved(S, i) || !x.shared ? 'unsecured creditors' : 'the estate'} if it succeeds${x.shared && !carved(S, i) ? `, of which about ${money(x.amt)} reaches the unsecured classes. The secured lenders are short and share in it` : ''}`;
const revalue = (S, c) => { for (const i of c.challenge?.items || []) i.val = valOf(S, c, i); };
const PLAIN = '. A plain dividend has been held outside the section 546(e) safe harbour, and one paid as part of a buyback inside it', lawOf = (f, two) => (f.bad ? 'Section 548, two-year look-back. The section 546(e) safe harbour may cover a buyback, but does not bar the claim of actual intent to hinder, delay or defraud creditors, 548(a)(1)(A), and whoever was paid ran the company while it failed most tests of solvency'
  : (two ? 'Section 548: constructive fraudulent transfer, two-year look-back' : 'Section 544(b) and state voidable-transactions law, four-year look-back') + (f.bb ? '. Expect a section 546(e) safe-harbour defence' : f.div ? PLAIN : ''));
function buildChallenge(S, c) {
  const co = S.cos[c.co], floor = .002 * c.D0, items = [], j = c.court.judge, top = secTop(S, c), cost = (v) => sig(clamp(v * .05, .1, .004 * c.D0 + .3), 2);
  const add = (kind, x) => { const p = clamp(x.p + j.chal, .02, .9); items.push({ id: 'c' + (items.length + 1), kind, st: 'open', amt: 0, def: null, res: null, ...x, p, merit: sig(clamp(p + rndn(S) * .10, .03, .92), 2), val: sig(x.val, 4), cost: cost(x.val) }); };
  if (top && chance(S, .55)) {
    const x = rrange(S, .06, .28), val = claimValue(S, c, { kind: 'lien', amt: x });
    if (val > floor) add('lien', {
      title: pick(S, ['Unperfected liens on foreign equity and deposit accounts', 'A financing statement filed against a name the company no longer uses', 'Mortgages never recorded on three properties', 'Commercial tort claims omitted from the collateral description']),
      law: 'Section 544(a): the estate’s strong-arm power over unperfected liens', p: rrange(S, .12, .6), val, amt: x, defName: 'Prepetition first lien lenders'
    });
  }
  for (const { p, ...x } of lmtClaims(S, co, c)) { const val = claimValue(S, c, { kind: 'lmt', ...x }); if (val > floor) add('lmt', { ...x, p: rrange(S, ...p), val }); }
  for (const f of priorPay(S, co, c)) { // before LAW 2 whatever went to the public was taken to be sheltered by 546(e), and nothing that went to a holder with a name
    const two = c.d0 - f.d <= LOOKBACK, p = (two ? rrange(S, .3, .6) : rrange(S, .12, .3)) * f.k * (fresh(c) || f.to || f.n ? 1 : .3);
    add('ft', {
      title: `${money(f.amt)} ${f.bb ? 'spent buying back shares from' : 'paid to'} ${f.n || (f.to ? nameOf(S, f.to) : 'the shareholders of the day')} ${two ? 'within two years of' : 'before'} the petition`,
      law: fresh(c) ? lawOf(f, two) : (two ? 'Section 548: constructive fraudulent transfer, two-year look-back' : 'Section 544(b) and state voidable-transactions law, four-year look-back') + (f.n ? '. A plain dividend has been held outside section 546(e), and one paid as part of a buyback inside it' : f.to ? '' : '. Expect a section 546(e) safe-harbour defence'), p, val: f.amt,
      amt: f.amt, def: f.to, defName: f.n || (f.to ? nameOf(S, f.to) : 'Former shareholders')
    });
  }
  for (const f of insiderPrefs(S, co, c)) add('ipref', { // insolvency is presumed for ninety days (547(f)). Before that the committee has to prove it, and value over debt that morning is the evidence
    title: f.lien ? `The lien given to ${money(f.amt)} of ${nameOf(S, f.to)}’s old notes ${agoOf(c.d0 - f.d)}` : `${money(f.amt)} of debt repaid to ${nameOf(S, f.to)} ${agoOf(c.d0 - f.d)}`, law: `Section 547(b)(4)(B): a preference to an insider, whom the estate can pursue for a year and not ninety days. ${f.lien ? 'Other holders keep theirs, so it is what the lien is worth to him, section 550(a)' : 'Valued net of the claim that revives when the money comes back, section 502(h)'}`,
    p: f.recent ? rrange(S, .6, .85) * (f.cov > 1.3 ? .7 : 1) : rrange(S, .35, .6) * clamp(1.9 - f.cov, .25, 1), val: f.net, amt: f.net, def: f.to, defName: nameOf(S, f.to)
  });
  if (c.owner) for (const D of debtsOf(S, co)) {
    const h = heldBy(S, D, c.owner); if (D.kind === 'DIP' || D.rank >= 60 || h < D.face * .9 || h < .1) continue; const val = claimValue(S, c, { kind: 'insider', debt: D.id });
    if (val > .05) add('insider', { title: `Recharacterising ${nameOf(S, c.owner)}’s ${D.name} as equity`, law: 'Sections 105 and 510(c): recharacterisation and equitable subordination', p: rrange(S, .3, .55), val, amt: h, debt: D.id, def: c.owner, defName: nameOf(S, c.owner) });
    break;
  }
  const pf = coRev(co) * rrange(S, .001, .006); if (pf > .2) add('pref', { title: `Payments to suppliers in the ninety days before the petition`, law: 'Section 547: preferences, less new value and ordinary-course defences', p: rrange(S, .25, .5), val: pf, amt: pf, defName: 'Assorted vendors' });
  c.challenge = { deadline: S.day + 55, items, filed: 0 };
}
const secGroup = (S, c, cs = classesOf(S, c)) => { const t = secTop(S, c); return t ? cs.filter((k) => k.key !== 'DIP' && !k.silo && k.rank === t.rank) : []; }; // everyone who shares the first lien equally: a double-dip loan is a class of its own with the same lien
const secHolder = (S, c) => { const l = secGroup(S, c).flatMap((k) => k.debts), W = sum(l, (i) => S.debts[i].face); return W > 0 ? sum(l, (i) => heldBy(S, S.debts[i], 'P')) / W : 0; };
const defends = (S, c, it) => (it.def ? mine(S, it.def) : it.ids ? sum(it.ids, (i) => (S.debts[i] ? heldBy(S, S.debts[i], 'P') : 0)) > .25 * sum(it.ids, (i) => S.debts[i]?.face || 0) + 1e-6 : it.kind === 'lien' && secHolder(S, c) > .25);
const lastDay = (S, c, i) => (i.kind === 'lien' || i.kind === 'lmt' ? pending(c, 'chal')?.day ?? null : i.kind === 'insider' ? c.d0 + 760 : c.d0 + LOOKBACK); // the challenge period protects prepetition lenders; avoidance claims have section 546(a)'s two years
const cantSue = (S, c, i) => (i.st !== 'open' ? 'That one is already filed, settled or lost.' : !(lastDay(S, c, i) >= S.day) ? (i.kind === 'lien' || i.kind === 'lmt' ? 'The challenge period for the lenders’ liens has closed.' : 'Section 546 gives the estate two years, and they are up.') : null);
// While a motion to limit their credit bid is on file, and after it is granted, the lenders pay about a quarter more to be rid of a claim against their lien: it is what the motion rests on, and most of what a committee wants from one.
const PRESS = 1.25, press = (S, c, i) => (['heard', 'on'].includes(c.sale?.limit?.st) && ['filed', 'agreed'].includes(i.st) && onFirst(S, c, i) ? PRESS : 1), fairDeal = (S, c, it) => Math.min(it.merit * press(S, c, it), Math.max(it.merit, .95));                                                      // where rational parties meet: nobody at the table knows more about it than counsel does
// What the other side would really sign at is theirs to know: anywhere from 12% under the fair figure to 12% over it, fixed for the life of
// the claim except that every refusal hardens them by a tenth. An offer narrows the range and so does a refusal: i.span is what the letters
// so far have given away, in units of the fair figure.
const SPAN = [.88, 1.12], HARD = .9, fairOf = (S, c, i) => Math.max(1e-9, valOf(S, c, i) * fairDeal(S, c, i)), spanOf = (i) => i.span || SPAN, harder = (side) => (side === 'defendant' ? 1 / HARD : HARD), limitOf = (c, i, side) => lerp(SPAN[0], SPAN[1], hash(`${c.id}|${i.id}|limit`) % 1000 / 999) * harder(side) ** (i.no || 0);
const talkOdds = (i, x, side) => { const [lo, hi] = spanOf(i), w = Math.max(hi - lo, 1e-6); return clamp(side === 'defendant' ? (x - lo) / w : (hi - x) / w, 0, 1); }, at80 = (i, side) => { const [lo, hi] = spanOf(i); return side === 'defendant' ? lo + .8 * (hi - lo) : hi - .8 * (hi - lo); };
// Whoever signs, it binds the estate only when the judge approves it, on twenty-one days' notice (Rules 9019(a) and 2002(a)(3)). The test is
// whether it falls below the lowest point in the range of reasonableness, so nearly every bargain passes. A giveaway does not.
const NOTICE = 15, blessing = (S, c, i, amt) => (i.floor && amt <= i.floor * 1.05 ? .02 : clamp(ncdf((amt / fairOf(S, c, i) - .45) / .12), .02, .98));
function investigate(S, c) { // committee counsel's report: file, or let it go
  if (!c.challenge) return; revalue(S, c); const list = c.challenge.items.filter((i) => i.st === 'open' && i.val > .01), worth = list.filter((i) => i.merit * i.val > i.cost * 1.6);
  if (c.ucc?.player && list.length) letter(S, c, 'inv', {
    tag: 'inv', subj: `Committee report: what might be challenged at ${c.name}`,
    body: `${c.ucc.counsel} has finished reading.\n\n${list.map((i) => `${i.title}. Worth about ${worthTo(S, c, i)}. Counsel puts its chances at ${pct(i.merit, 0)}. ${i.law}.`).join('\n\n')}\n\nAttacks on the lenders’ liens must be filed by ${fmtDate(S, pending(c, 'chal')?.day ?? S.day)}; claims over payments have two years from the petition. Absent your view the committee will follow counsel’s.`,
    acts: worth.slice(0, 3).map((i) => ({ label: `Challenge: ${i.title.slice(0, 60)}`, act: { type: 'ch.challenge', case: c.id, item: i.id }, tone: 'good' })), exp: S.day + 6
  });
  at(S, c, c.ucc?.player ? 7 : 1, 'fileall', 'Committee decides what to litigate');
}
function fileItem(S, c, it) { // the complaint; a settlement window follows, then trial
  it.val = sig(claimValue(S, c, it), 4); it.st = 'filed'; it.d = S.day; if (!c.challenge.filed++) log(S, c, 'The debtor will not bring the estate’s claims itself. The court grants the committee standing to bring them.'); const co = S.cos[c.co]; cash(S, co.id, -it.cost, 'fee'); co.qx.fee += it.cost;
  wire(S, c, 'ch11_challenge', {}, { hl: `Committee sues at ${c.name}`, body: `${it.title}. The unsecured creditors put the claim at ${money(it.val)}; ${it.def ? it.defName : it.defName.charAt(0).toLowerCase() + it.defName.slice(1)} put it at nothing. ${cap1(it.law)}.`, imp: Math.max(1, impOf(c) - 1), tone: -1 });
  log(S, c, `Committee challenge filed: ${it.title}.`);
  at(S, c, rint(S, 18, 26), 'setl', `Settlement talks: ${KIND[it.kind]}`, it.id); at(S, c, rint(S, 58, 85) * c.court.judge.pace, 'lit', `Trial: ${KIND[it.kind]}`, it.id);
  if (defends(S, c, it)) {
    letter(S, c, 'def' + it.id, { tag: 'def' + it.id, subj: `The ${c.name} committee is suing ${it.def ? 'you' : 'your lien group'}`, ...defText(S, c, it), exp: S.day + 18 });
  }
}
function defText(S, c, it) {
  const q = previewSettle(S, c.id, it.id), x = q.ask, both = c.ucc?.player, L = onFirst(S, c, it) && c.sale?.limit;
  return {
    body: `${it.title}. ${it.law}. The committee values it at ${money(it.val)} and we would put their chances at ${pct(it.merit, 0)}.${both ? ' You sit on that committee, so the other members decide this one and you leave the room.' : ''}\n\nWe think they would sign at ${money(x)}, about ${pct(q.odds, 0)} of the time, and the judge would then have to approve it on twenty-one days’ notice. ${it.def ? 'It would be paid in cash to the estate.' : it.ids ? 'It would come out of those lenders’ recovery, not your pocket directly.' : 'It would come out of the first lien’s recovery, not your pocket directly.'} Or we can go to trial and find out.${overtaken(S, c, it) ? ` ${lateNote(S, c, it)}` : ''}${L?.st === 'heard' ? `\n\nThey have also asked for a limit on the first lien’s credit bid, heard on ${fmtDate(S, L.day)}, and want more to settle while that is open. A settlement signed before the hearing takes this ground for it away.` : L?.st === 'on' ? '\n\nThe limit on the first lien’s credit bid stands whatever is settled now, and they want more to settle while it does.' : ''}`,
    acts: [{ label: `Offer ${money(x)}`, act: { type: 'ch.settle', case: c.id, item: it.id, amt: x } }, { label: 'Fight it', act: { type: 'ch.settle', case: c.id, item: it.id, amt: 0 }, tone: 'bad' }]
  };
}
// What a claim against the lien settles for goes up when a limit on the credit bid is asked for, and down again when it is refused. A letter still waiting for an answer is written again that day, or it would offer last week's price.
const requote = (S, c) => { for (const i of c.challenge?.items || []) if (i.st === 'filed') for (const m of S.inbox) if (m.case === c.id && !m.done) { if (m.tag === 'def' + i.id) Object.assign(m, defText(S, c, i)); else if (m.tag === 'off' + i.id && i.offer) Object.assign(m, offText(S, c, i)); } };
const KIND = { lien: 'lien challenge', lmt: 'liability-management challenge', ft: 'fraudulent-transfer claim', ipref: 'insider preference claim', insider: 'insider claim', pref: 'preference claims' };
function offerItem(S, c, it) { // the defendants write to the committee first, and low
  const f = fairOf(S, c, it), can = it.def && entity(S, it.def) ? avail(S, it.def) : 1e9, want = limitOf(c, it, 'committee') * rrange(S, .76, .95) * f, x = sig(Math.min(want, can), 3), all = want > can, [lo, hi] = spanOf(it); if (!(x > 0)) return; it.offer = { amt: x, d: S.day, exp: S.day + 8 };
  if (!all) it.span = [Math.max(lo, x / f / .95), Math.min(hi, x / f / .76)]; if (all || it.span[1] - it.span[0] < .005) it.span = [x / f, Math.max(hi, x / f + .005)];
  if (all) it.offer.all = true; letter(S, c, null, { tag: 'off' + it.id, subj: `An offer to the ${c.name} committee: ${money(x)}`, ...offText(S, c, it), exp: it.offer.exp });
}
function offText(S, c, it) {
  const x = it.offer.amt, all = it.offer.all, f = fairOf(S, c, it), q = previewSettle(S, c.id, it.id, sig(Math.max(at80(it, 'committee') * f, x * 1.03), 3)), tr = c.deadlines.find((d) => d.ev === 'lit' && d.arg === it.id), who = it.def ? it.defName : it.defName.charAt(0).toLowerCase() + it.defName.slice(1);
  return {
    body: `${it.title}. ${cap1(who)} ${it.def ? 'offers' : 'offer'} ${money(x)} to end it, ${carved(S, it) ? 'out of their own recovery and set aside for unsecured creditors' : 'in cash, to the estate'}. The claim is ${money(it.val)} and counsel puts it at ${pct(it.merit, 0)}, so on average a trial is worth ${money(it.merit * it.val)}${tr ? `. It is listed for ${fmtDate(S, tr.day)}` : ''}.${overtaken(S, c, it) ? ` ${lateNote(S, c, it)}` : ''}\n\n${all ? 'It is everything they have.' : `They may go higher. Counsel would answer with ${money(q.amt)}, and thinks they take it ${pct(q.odds, 0)} of the time. If they do not, their offer goes with it, and the next will be lower.`}\n\nWhatever is signed goes to ${c.court.judge.name} under Rule 9019, on twenty-one days’ notice. The offer lapses on ${fmtDate(S, it.offer.exp)}.`,
    acts: [{ label: `Accept ${money(x)}`, act: { type: 'ch.settle', case: c.id, item: it.id, amt: x }, tone: 'good' }, ...(all ? [] : [{ label: `Counter at ${money(q.amt)}`, act: { type: 'ch.settle', case: c.id, item: it.id, amt: q.amt } }]), { label: overtaken(S, c, it) ? 'Refuse it' : 'Refuse, and try it', act: { type: 'ch.settle', case: c.id, item: it.id, amt: 0 }, tone: 'bad' }]
  };
}
const carved = (S, i) => i.kind === 'lien' || i.kind === 'lmt' || (i.kind === 'insider' && S.debts[i.debt]?.rank < 40); // paid out of collateral, not by cheque
function agreeItem(S, c, it, amt) { // signed, and on its way to the judge. The trial waits for the ruling
  it.val = valOf(S, c, it); const tr = c.deadlines.find((x) => x.ev === 'lit' && x.arg === it.id); it.deal = { amt, d: S.day, was: it.st, left: tr ? Math.max(5, tr.day - S.day) : null, ok: blessing(S, c, it, amt) }; it.st = 'agreed'; delete it.offer; shut(S, c, 'def' + it.id); shut(S, c, 'off' + it.id);
  c.deadlines = c.deadlines.filter((x) => x.arg !== it.id); at(S, c, NOTICE, 'r9019', `Settlement hearing (Rule 9019): ${KIND[it.kind]}`, it.id); log(S, c, `${cap1(KIND[it.kind])}: a settlement at ${money(amt)} is signed and noticed for approval.`);
}
function hearDeal(S, c, it) { // the motion to approve. A bargain the judge will not bless leaves the parties where they were
  const { amt, left, was, ok: p } = it.deal, poor = it.def && entity(S, it.def) && avail(S, it.def) < amt - 1e-6, fine = !poor && chance(S, p), told = c.ucc?.player || defends(S, c, it); c.deadlines = c.deadlines.filter((x) => x.arg !== it.id); it.st = was; delete it.deal;
  if (fine) settleItem(S, c, it, amt); else { it.tried = S.day; if (left != null) at(S, c, left, 'lit', `Trial: ${KIND[it.kind]}`, it.id); if (!poor) it.floor = amt; log(S, c, poor ? `${it.defName} could not find the ${money(amt)} it had agreed to pay. The ${KIND[it.kind]} goes on.` : `The court declines to approve ${money(amt)} for the ${KIND[it.kind]}: below the lowest point in the range of reasonableness.`); }
  if (told) letter(S, c, null, { pause: false, subj: `${c.name}: settlement ${fine ? 'approved' : 'not approved'}`, body: fine ? `${c.court.judge.name} approved ${money(amt)} for the ${KIND[it.kind]} as fair and equitable. ${carved(S, it) ? 'It is set aside for unsecured creditors out of the defendants’ recovery.' : 'The estate has been paid.'} Everyone who attended has a release.` : `${poor ? `${it.defName} did not have the ${money(amt)}.` : `${c.court.judge.name} thought ${money(amt)} too little for a claim of ${money(it.val)}, and said the committee had a duty to ask for more.`} ${left != null ? 'The claim goes back on the trial list.' : 'The claim has not been filed yet, and still can be.'}` });
}
const hearDeals = (S, c) => { for (const i of c.challenge?.items || []) if (i.st === 'agreed') hearDeal(S, c, i); }; // a motion still pending is heard with whatever ends the case
function settleItem(S, c, it, amt) {
  it.st = 'settled'; it.res = amt; collect(S, c, it, amt); shut(S, c, 'def' + it.id); shut(S, c, 'off' + it.id); c.deadlines = c.deadlines.filter((x) => x.arg !== it.id);
  wire(S, c, 'ch11_settle', {}, { hl: `${c.name} committee settles for ${money(amt)}`, body: `The ${KIND[it.kind]} ${it.kind === 'pref' ? 'are' : 'is'} resolved with ${money(amt)} ${carved(S, it) || !fresh(c) ? 'set aside for unsecured creditors' : 'paid to the estate'}. The court found it fair, equitable and the end of the matter.`, imp: Math.max(1, impOf(c) - 1) });
  log(S, c, `${cap1(KIND[it.kind])} settled: ${money(amt)} ${carved(S, it) || !fresh(c) ? 'for unsecured creditors' : 'paid to the estate'}.`);
}
function collect(S, c, it, amt) {
  if (carved(S, it)) { c.pot = (c.pot || 0) + amt; const ids = it.ids || (it.debt ? [it.debt] : null); if (ids) (c.pots ||= []).push({ amt, ids }); return; } // a carve-out from collateral, not a cheque
  if (it.def && entity(S, it.def)) cash(S, it.def, -amt, isCo(S, it.def) ? 'other' : 'deal'); cash(S, c.co, amt, 'other'); c.av = (c.av || 0) + amt;
}
function tryItem(S, c, it) { // judgment
  const co = S.cos[c.co], won = chance(S, it.p); it.st = won ? 'won' : 'lost'; delete it.offer; shut(S, c, 'def' + it.id); shut(S, c, 'off' + it.id);
  if (won) {
    if (it.kind === 'lien') co.unenc = Math.min(.7, (co.unenc ?? .08) + it.amt);
    else if (it.kind === 'lmt') for (const D of debtsOf(S, co)) { // only what was challenged is undone. New money in an uptier keeps its place, as docs/LMT_MODEL.md says
      if (it.ids && !it.ids.includes(D.id)) continue; if (it.how === 'pref') { D.rank = it.to; D.name = D.name.replace(/^(New Secured|Second Lien)\b/, 'Unsecured'); continue; }
      if (!D.silo) continue; const z = D.silo; for (const s of co.segs) if (s.silo === z) s.silo = null; delete co.silos[z]; for (const x of debtsOf(S, co)) if (x.silo === z) Object.assign(x, { silo: null, guar: null, rank: Math.max(20, x.rank), name: `Reinstated Secured Term Loan due ${yr(S, x.mat)}` });
    }
    else if (it.kind === 'insider') { const D = S.debts[it.debt]; if (D) Object.assign(D, { rank: 60, silo: null, guar: null }); }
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
    if (c.stage === 'first') c.stage = 'case'; if (!(c.need > 0) || !o) { log(S, c, c.need > 0 ? 'No DIP lender appeared. The company will run on its own cash, for as long as it has any.' : secTop(S, c) ? 'The company will use its lenders’ cash collateral by consent. No DIP loan is needed.' : 'The company has cash of its own and no lien on it. No DIP loan is needed.'); return; }
    fundDip(S, c, o);
    if (mine(S, o.by)) letter(S, c, 'dipwon', {
      subj: `Your DIP loan to ${c.name} is approved`,
      body: `${money(c.dip.amt)} is funded at S+${Math.round(c.dip.spread * 1e4)}${c.dip.roll ? `, with ${money(c.dip.roll)} of your prepetition loans rolled up behind it` : ''}. ${c.dip.notes.length ? `The judge made changes: ${c.dip.notes.join('; ')}.` : 'The judge made no changes, which suggests you could have asked for more.'} A plan or sale motion is due by ${fmtDate(S, c.dip.mile)}; if it is late, the remedy is yours.`,
      pause: false
    });
  },
  ucc: (S, c) => formCommittee(S, c),
  inv: (S, c) => investigate(S, c),
  fileall(S, c) { shut(S, c, 'inv'); for (const i of c.challenge.items) if (i.st === 'open' && !i.held && i.merit * i.val > i.cost * 1.6) fileItem(S, c, i); considerCap(S, c); },
  chal(S, c) { // binds the committee to the lenders' liens and claims, and to nothing else
    let n = 0; for (const i of c.challenge?.items || []) if (i.st === 'open') { if (i.kind === 'lien' || i.kind === 'lmt') i.st = 'lapsed'; else n++; } log(S, c, `Challenge period closes. The prepetition lenders’ liens and claims are now beyond argument.${n ? ' Claims over payments and insiders stay open.' : ''}`);
    if (n) at(S, c, Math.max(1, c.d0 + LOOKBACK - S.day), 'sol', 'Avoidance claims expire (section 546)');
  },
  sol(S, c) { let n = 0; for (const i of c.challenge?.items || []) if (i.st === 'open' && ['ft', 'pref', 'ipref'].includes(i.kind)) { i.st = 'lapsed'; n++; } if (n) log(S, c, 'Two years have passed since the petition. Avoidance claims not yet filed are lost.'); },
  setl(S, c, id) { // the parties meet. Who answers for the committee decides who is written to
    const i = c.challenge?.items.find((x) => x.id === id); if (i?.st !== 'filed' || defends(S, c, i)) return;
    if (c.ucc?.player) { if (!i.offer) offerItem(S, c, i); } else if (chance(S, TALKS)) settleItem(S, c, i, sig(i.val * clamp(fairDeal(S, c, i) * rrange(S, .8, 1.15), .05, .9), 3));
  },
  r9019(S, c, id) { const i = c.challenge?.items.find((x) => x.id === id); if (i?.st === 'agreed') hearDeal(S, c, i); },
  lit(S, c, id) { const i = c.challenge?.items.find((x) => x.id === id); if (i?.st === 'filed') tryItem(S, c, i); },
  excl(S, c) { // section 1121: 120 days, extendable for cause, never beyond eighteen months
    if (c.excl.ended) return; if (['plan', 'vote', 'hearing', 'sale'].includes(c.stage)) return at(S, c, 40, 'excl', 'Exclusivity ends');
    if (c.excl.ext < 4 && !c.fails && chance(S, .92 - c.excl.ext * .12)) { c.excl.ext++; c.excl.end = S.day + 65; at(S, c, 65, 'excl', 'Exclusivity ends'); log(S, c, `Exclusivity extended to ${fmtDate(S, c.excl.end)} for cause. The cause was that the debtor asked.`); return; } endExclusivity(S, c, 'It was allowed to lapse.');
  },
  mile(S, c) { // the lender's milestone
    if (['plan', 'vote', 'hearing', 'confirm', 'sale'].includes(c.stage) || !c.dip) return; const you = Object.keys(c.dip.lenders).some((k) => mine(S, k));
    if (you) {
      at(S, c, 8, 'mile2', 'DIP default remedies');
      letter(S, c, 'mile', {
        tag: 'mile', subj: `${c.name} has missed your DIP milestone`,
        body: `There is no plan and no sale motion on file. You may waive the default for a fee of ${money(c.dip.amt * .01)}, or enforce it and require a sale of the company. If you say nothing the court will assume you are a reasonable person and extend it for nothing.`,
        acts: [{ label: 'Extend, for a 1% fee', act: { type: 'ch.extend', case: c.id, yes: true }, tone: 'good' }, { label: 'Enforce: send it to auction', act: { type: 'ch.extend', case: c.id, yes: false }, tone: 'bad' }], exp: S.day + 8
      });
      return;
    }
    if (c.owner !== 'P' && chance(S, .3)) { log(S, c, `Milestone missed. ${c.dip.name} require${Object.keys(c.dip.lenders).length > 1 ? '' : 's'} a sale process.`); startSale(S, c, 'the DIP lenders lost patience'); } else { const f = c.dip.amt * .005; feeToDip(S, c, f); log(S, c, `Milestone extended for a fee of ${money(f)}.`); }
  },
  mile2(S, c) { shut(S, c, 'mile'); },
  path(S, c) { choosePath(S, c); },
  plan(S, c) {
    if (c.stage === 'sale' || c.stage === 'confirm') return; shut(S, c, 'path'); const late = c.fails > 0, junior = late && c.excl.ended && c.owner !== 'P' && chance(S, .4);
    valueTrial(S, c); if (c.draft) { const d = c.draft, p = d.auto ? conform(S, c, d) : normPlan(S, c, d).plan; c.draft = null; if (p) return filePlan(S, c, p, 'debtor'); }
    if (junior) return filePlan(S, c, Object.assign(planTemplate(S, c, 'debtor', { tip: false, ev: viewEV(S, c, 'court') }), { auto: { tip: false }, basis: 'court' }), 'ucc'); filePlan(S, c, draftPlan(S, c).plan, 'debtor');
  },
  vote(S, c) { openVote(S, c); },
  count(S, c) { countVotes(S, c); },
  eff(S, c) { emerge(S, c); },
  stalk(S, c) { nameStalk(S, c); considerCap(S, c); },
  limit: (S, c) => ruleCap(S, c),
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
// Chapter 7 is for a business that loses money, for one that seeing the case through would cost as much as it is worth over its pieces, and for one
// whose plan was refused and whose auction drew nobody: about what section 1112(b) calls cause. Everyone else tries a plan, then an auction. Returns
// the ground, which is the one that is printed, or null. The bench wants the same one from a creditor who moves to convert.
export function spent(S, c) {
  const co = S.cos[c.co], e = estEbitda(co), V = base(S, c), net = liquidation(S, co).net, run = e - sum(co.segs, (s) => s.rev * IND[s.ind].cap) * co.mg.capex, stay = 3 * feeRun(c, V) + succFee(c) + Math.max(0, -run) / 4; // three months, about what is left of a case when it has to choose
  return e <= 0 ? 'The business loses money before anyone is paid interest' : V - stay <= net ? `The business is worth ${money(V)} and another three months in court would cost ${money(stay)}, which leaves no more than the ${money(net)} the pieces would bring` : c.fails > 0 && c.tries.naked > 0 ? 'The court has refused a plan and an auction has closed without a bid' : null;
}
function choosePath(S, c) {
  shut(S, c, 'path'); const co = S.cos[c.co]; if (['sale', 'confirm', 'vote', 'hearing', 'plan'].includes(c.stage)) return;
  if (c.owner === 'P' && !c.want && !c.sent.path) { // the debtor's one real decision, with a default
    at(S, c, 8, 'path', 'Debtor to choose between a plan and a sale'); const V = viewEV(S, c, 'debtor'), pv = previewPlan(S, c.id, draftPlan(S, c).plan), nv = draftPlan(S, c, { template: 'equity' }).plan.nv.amt;
    letter(S, c, 'path', {
      tag: 'path', subj: `${c.name}: plan, sale or surrender`,
      body: `The value question has to be answered. On our number, ${money(V)}, value breaks in ${pv.classes.find((k) => k.key === pv.fulcrum)?.name.toLowerCase() || 'the equity'}, and a standard plan would ${pv.confirmable ? `probably be confirmed (${pct(pv.odds, 0)})` : 'meet objections'}.\n\nYou can propose that plan${(pv.classes.find((k) => k.key === 'EQ')?.value || 0) > .05 ? `, under which the old shares get about ${money(pv.classes.find((k) => k.key === 'EQ').value)}` : ' and lose the shares'}; put in about ${money(nv)} of new money and keep some, subject to a market test; or sell the business and let the waterfall decide. Without instructions we file the plan on ${fmtDate(S, S.day + 8)}. The plan screen will let you draft your own.`,
      acts: [{ label: 'File the standard plan', act: { type: 'ch.convert', case: c.id, to: 'plan' } }, { label: `New-value plan: contribute ${money(nv)}`, act: { type: 'ch.plan', case: c.id, template: 'equity' }, tone: 'good' }, { label: 'Run a section 363 sale', act: { type: 'ch.convert', case: c.id, to: '363' } }, { label: 'Convert to chapter 7', act: { type: 'ch.convert', case: c.id, to: '7' }, tone: 'bad' }],
      exp: S.day + 8
    });
    return;
  }
  const why = spent(S, c), q = sum(co.segs, (s) => s.q * s.rev) / coRev(co), doom = trueEbitda(co) > 0 ? .85 : clamp((.5 + (co.small ? .05 : 0) + (q < .3 ? .07 : 0) + (S.mac.cr > 1.8 ? .04 : 0) + (c.fails ? .05 : 0)) * (c.D0 > 400 ? .6 : 1), .3, .8); // a loss-maker may still find a buyer who thinks he knows better
  const want = c.want || (c.owner === 'P' ? 'plan' : null) || (why && chance(S, doom) ? '7' : chance(S, c.fails > 1 ? .5 : .2) ? '363' : 'plan');
  if (want === '7') toSeven(S, c, `${why}. The debtor asks to convert, and the case goes to chapter 7.`, 'doomed');
  else if (want === '363') startSale(S, c, c.fails > 1 ? 'two plans have been refused' : 'the company chose a sale'); else at(S, c, 1, 'plan', 'Plan and disclosure statement due');
}
// The plan that would be filed on these instructions, to the last term. ch.plan, the debtor's own counsel and every
// letter that offers one use this, so what is previewed is what is filed. opts: { template: 'equity'|'ucc'|null, plan }.
export function draftPlan(S, c, o = {}) {
  if (typeof c === 'string') c = caseById(S, c); if (!c) return { ok: false, why: 'No such case.' }; if (o.plan) { const n = normPlan(S, c, o.plan); return n.err ? { ok: false, why: n.err } : { ok: true, plan: n.plan, conforms: !!n.plan.auto }; }
  const own = c.owner === 'P', late = c.fails > 0, basis = late ? 'court' : 'plan';
  if (o.template === 'equity' && own) return { ok: true, conforms: true, plan: planTemplate(S, c, 'equity', { nvBy: 'P' }) };
  if (o.template === 'ucc') return { ok: true, conforms: true, plan: planTemplate(S, c, 'ucc', { tip: false }) };
  const auto = late ? { tipSize: .035 } : {}; return { ok: true, conforms: true, plan: Object.assign(planTemplate(S, c, 'debtor', { ...auto, ev: viewEV(S, c, basis) }), { auto, basis }) };
}
function valueTrial(S, c) { // the experts exchange reports: same business, different businesses
  if (c.valuation && c.fails === 0) return; const b = base(S, c); if (!c.valuation) c.valuation = { d: S.day, ...experts(S, c) };
  const v = c.valuation; v.base = b; v.debtor = b * v.kd; v.ucc = b * v.ku; v.court = v.kc ? b * v.kc : null; if (!c.fails) log(S, c, `Valuation reports exchanged. The debtor says ${money(v.debtor)}; the committee says ${money(v.ucc)}. Both experts were very sure.`);
}
function filePlan(S, c, p, by, as = null) {
  p.id = String.fromCharCode(65 + (c.planN = (c.planN || 0) + 1) - 1); p.by = by; p.as = as; p.d = S.day; c.plans = by === 'debtor' ? [p, ...c.plans.filter((x) => x.by !== 'debtor' && x.live)] : [...c.plans.filter((x) => x.by !== by && x.live), p]; p.live = true;
  const cs = classesOf(S, c), om = ownersOf(S, c, p, cs, evalPlan(S, c, p, p.ev, cs)), top = Object.keys(om).filter((k) => k !== 'PUB' && k !== 'MIP').sort((a, b) => om[b] - om[a])[0], conv = sum(cs, (k) => (k.debts.length && p.tr[k.key]?.eq > 0 ? k.claim - p.tr[k.key].cash - p.tr[k.key].debt : 0));
  wire(S, c, 'ch11_plan', { who: top ? nameOf(S, top) : 'Management', amt: money(conv) }, { facts: { eq: conv > .02 * c.D0, by: by === 'debtor' ? 'debtor' : by === 'ucc' ? 'junior' : 'creditor', notes: cs.some((k) => k.rank < 40 && p.tr[k.key]?.debt > 0), warrants: cs.some((k) => p.tr[k.key]?.war > 0), nv: !!p.nv, majority: !!top && om[top] > .5 } }); log(S, c, `Plan ${p.id} filed by ${by === 'debtor' ? 'the debtor' : by === 'ucc' ? 'junior creditors' : nameOf(S, as || by)} at a plan value of ${money(p.ev)}.`);
  if (c.stage === 'plan' && (pending(c, 'vote')?.day ?? 0) >= S.day + 8) return;
  if (c.stage === 'hearing') { c.stage = 'vote'; at(S, c, Math.max(14, (pending(c, 'count')?.day ?? 0) - S.day), 'count', 'Voting deadline and confirmation hearing'); return newBallots(S, c); } // a new plan needs new ballots
  if (c.stage !== 'vote') {
    c.stage = 'plan'; const pc = c.court.judge.pace; at(S, c, (c.fails ? 14 : 27) * pc, 'vote', 'Disclosure statement hearing'); strike(c, 'path', 'plan', 'mile', 'mile2');
  } else { const d = pending(c, 'count'); if (d && d.day < S.day + 14) at(S, c, 14, 'count', 'Voting deadline and confirmation hearing'); newBallots(S, c); }
}
function openVote(S, c) {
  if (!c.plans.length) return at(S, c, 1, 'plan', 'Plan and disclosure statement due'); c.stage = 'vote';
  c.plans = c.plans.map((p) => conform(S, c, p));    // counsel's drafts are conformed to current value and cash before they go out; a plan drawn by hand goes out as drawn
  log(S, c, 'Disclosure statement approved as containing adequate information. Ballots are out.'); at(S, c, rint(S, 20, 26) * c.court.judge.pace, 'count', 'Voting deadline and confirmation hearing');
  if (c.excl.ended && !c.plans.some((p) => p.by !== 'debtor') && chance(S, c.owner === 'P' ? .45 : .2)) filePlan(S, c, planTemplate(S, c, 'ucc'), 'ucc');
  ballots(S, c);
}
function newBallots(S, c) { // letters about a plan that has been replaced ask for a vote nobody will count
  for (const m of S.inbox) if (m.case === c.id && m.tag === 'vote' && !m.done && m.acts.some((a) => a.act?.type === 'ch.vote' && !c.plans.some((p) => p.id === a.act.plan))) Object.assign(m, { done: true, lapsed: true }); ballots(S, c);
}
// A class in which nobody votes. Ruti-Sweetwater, 836 F.2d 1263 (10th Cir. 1988), took it as accepting and so did Tribune, 464 B.R. 126 (Bankr. D.
// Del. 2011); other courts want an actual yes. The engine follows the first two, and has to say so to whoever holds the whole class.
export const SILENT = 'You are the whole class. If you say nothing this court will treat it as having accepted, and the protections of a dissenting class go with it. The courts are split on that, and another might not.';
function ballots(S, c, round = '') { // one ballot for each class: a creditor with claims in three classes votes three times, and may vote three ways
  const x = stakeOf(S, c), cs = classesOf(S, c); if (!Object.keys(x.claims).length && !(x.eq > 1e-4)) return;
  for (const p0 of c.plans) {
    const X = expecting(S, c, filled(p0, cs)), p = X.p, ev = evalPlan(X.S, X.c, p, p.ev, cs), /* with what the estate’s lawsuits should bring by then, as on the plan page */ l = votable(S, c, p).sort((a, b) => (a.key === 'EQ') - (b.key === 'EQ') || b.held - a.held).map((v) => v.k); if (!l.length) continue; const V = viewEV(X.S, X.c), ent = dist(X.S, X.c, V, { cs, grant: evalPlan(X.S, X.c, p, V, cs).grant }), ref = c.pre ? { co: c.co } : { case: c.id }, when = fmtDate(S, pending(c, 'count')?.day ?? S.day), sole = (k) => { const t = tally(S, { ...c, votes: { ...c.votes, [p.id]: { ...(c.votes?.[p.id] || {}), [k.key]: null } } }, p, k, cs); return t?.silent ? ` ${SILENT}` : ''; }, one = l.length > 1 ? ` You have ${l.length} ballots on this plan, one for each class. They need not agree.` : '';
    for (const k of l) {
      const z = ev.cls[k.key], own = l.length > 1 ? `: ${k.key === 'EQ' ? 'the old shares' : k.name.toLowerCase()}` : '', acts = [true, false].map((yes) => ({ label: yes ? 'Accept' : 'Reject', act: { type: 'ch.vote', ...ref, plan: p.id, cls: k.key, yes }, tone: yes ? 'good' : 'bad' }));
      const send = (m) => (c.pre ? inbox(S, { from: COUNSEL, cos: [c.co], co: c.co, kind: 'ch11', ...m, tag: 'sol', subj: `${c.name} wants your vote before it files${own}` }) : letter(S, c, 'vote' + p.id + round + k.key, m));
      send({
        tag: 'vote', subj: `Your ballot on the ${c.name} plan${own}`,
        body: `${c.pre ? `${c.name} has not filed for chapter 11. It is collecting votes on a prepackaged plan first, and none of this is public: trading on it before the petition would be insider dealing.\n\n` : ''}${p.by === 'debtor' ? (c.pre ? 'The company' : 'The debtor') : p.by === 'ucc' ? 'The junior creditors' : nameOf(S, p.as || p.by)} offers ${k.key === 'EQ' ? 'the old shares' : k.name.toLowerCase()} the following: ${describe(k, p.tr[k.key], ev, p).toLowerCase()}. ${k.key === 'EQ' ? `On the plan’s own value that is ${money(z.value)}${net8(p, z.share > 0)}, of which ${money(z.value * x.eq)} is yours. On our guess at the court’s value the shares are entitled to ${money(ent.EQ)}.\n\nYou hold ${pct(x.eq)} of the shares. Shareholders vote by amount and nobody counts heads: two thirds of the shares voted carry the class, so more than a third blocks it. Ballots are counted on ${when}; silence is not a vote.${sole(k)}${one}` : `On the plan’s own value that is ${cents(z.rec)} cents${net8(p, z.share > 0)}. On our guess at the court’s value the class is entitled to ${cents(ent[k.key] / k.claim)}.\n\nYou hold ${money(x.claims[k.key])} of the ${money(k.claim)} class. More than a third in amount blocks it. Ballots are counted on ${when}; silence is not a vote.${sole(k)}${one}`}`,
        acts, exp: pending(c, 'count')?.day ?? null
      });
    }
    if (p.rights && x.claims[p.rights.to] && !c.pre) rightsLetter(S, c, p, cs, 'rights' + p.id + round);
  }
}
function rightsLetter(S, c, p, cs, key) { // a subscription is not a vote: it can be taken up by somebody who rejected the plan
  const R = p.rights, k = cs.find((q) => q.key === R.to), amt = stakeOf(S, c).claims[R.to] / k.claim * R.amt; letter(S, c, key, { tag: 'vote', subj: `Shares on offer in ${c.name}`, body: `The ${c.type === 'prepack' ? 'prepackaged ' : ''}plan lets ${k.name.toLowerCase()} buy ${money(R.amt)} of new shares at a ${pct(R.disc, 0)} discount to plan value. Your part is ${money(amt)}, payable when the plan takes effect. If you say nothing the backstop party takes it, and thanks you.`, acts: [{ label: `Take up ${money(amt)}`, act: { type: 'ch.rights', case: c.id, yes: true }, tone: 'good' }, { label: 'Decline', act: { type: 'ch.rights', case: c.id, yes: false } }], exp: pending(c, 'count')?.day ?? null });
}
function countVotes(S, c) {
  const was = seenBy(c); hearDeals(S, c); closeClaims(S, c, 'at the confirmation hearing'); shut(S, c, 'vote'); valueTrial(S, c); const v = c.valuation; if (!v.kc) v.kc = sig(clamp(courtK(S, c) * (1 + .03 * rndn(S)), v.kd * .97, v.ku * 1.02), 4); v.court = base(S, c) * v.kc; const V = v.court, cs = classesOf(S, c);
  // like: dollars of claims in favour, for choosing between plans that could both be confirmed. Shares are not dollars and stay out of it
  const tests = [], tell = (how) => { for (const n of tests) testLetter(S, c, n, how(n)); }, res = c.plans.map((p0) => { const p = newValueTest(S, c, passDown(S, c, filled(p0, cs), was), V, cs, tests), votes = poll(S, c, p, cs, S), q = springTrap(p, votes), t = planTests(S, c, q, V, votes, cs); return { p: q, votes, t, like: sum(cs, (k) => (k.key === 'EQ' ? 0 : votes[k.key]?.yesA || 0)) }; });
  for (const r of res) r.p.result = { ok: r.t.ok, issues: r.t.issues.slice(0, 6), votes: Object.fromEntries(Object.entries(r.votes).map(([k, x]) => [k, { deemed: x.deemed, accept: x.accept, pA: sig(x.pA, 3), pN: x.pN == null ? null : sig(x.pN, 3) }])) };
  c.plans = res.map((r) => r.p); const win = res.filter((r) => r.t.ok).sort((a, b) => b.like - a.like || (a.p.by === 'debtor' ? -1 : 1))[0], judge = c.court.judge.name; log(S, c, `The court values the business at ${money(V)}.`);
  if (win) {
    c.plan = win.p; c.stage = 'confirm'; const cram = win.t.dissent.filter((k) => k !== 'EQ' || !win.votes.EQ?.deemed), dis = cs.filter((k) => cram.includes(k.key)).map((k) => k.name.toLowerCase()); c.cram = cram; strike(c, 'excl', 'chal', 'sol', 'setl', 'lit', 'mile', 'mile2', 'fileall', 'inv');
    for (const i of c.challenge?.items || []) if (i.st === 'open') i.st = 'released'; at(S, c, rint(S, 6, 11), 'eff', 'Effective date');
    const lead = topOwner(S, c, win.p, cs), who = lead === 'PUB' ? 'Nobody in particular' : nameOf(S, lead), sec = cs.filter((k) => cram.includes(k.key) && k.rank < 40); if (cram.join() === 'EQ') wire(S, c, 'ch11_cramdown', { who }, { hl: `${c.name} plan confirmed over its shareholders`, body: `The old shareholders voted no and will receive what the plan gives them, which ${judge} found to be what the valuation leaves. They had a different valuation.` }); else if (cram.length) wire(S, c, 'ch11_cramdown', { who }, { facts: { secured: sec.length > 0, notes: sec.some((k) => win.p.tr[k.key]?.debt > 0), juniors: cs.some((k) => cram.includes(k.key) && unsecured(k)), nothing: !cs.some((k) => k.rank > Math.max(...cs.filter((x) => cram.includes(x.key)).map((x) => x.rank)) && win.t.ev.cls[k.key]?.value > 1e-6), nv: !!win.p.nv } });
    else wire(S, c, 'ch11_confirm', {}, { hl: `${c.name} plan confirmed`, body: `Every class entitled to vote said yes. ${judge} thanked the parties and looked for the catch.`, tone: 1 });
    log(S, c, cram.length ? `Plan ${win.p.id} confirmed over the dissent of ${dis.join(' and ')}.` : `Plan ${win.p.id} confirmed by consent.`); return tell((n) => (n.plan === win.p.id ? 'won' : 'lost'));
  }
  const d = res.find((r) => r.p.auto && !r.t.issues.some((x) => !['short', 'over', 'discrim', 'apr'].includes(x.code))); // only the arithmetic is wrong, and now everyone knows the number
  if (d && !c.tries.amend) {
    c.tries.amend = 1; const p = d.p; c.stage = 'vote'; if (c.votes) delete c.votes[p.id]; c.plans = [{ ...conform(S, c, p, V), d: S.day, live: true, basis: 'court' }]; // an amended plan needs new ballots, the player's included
    log(S, c, `Plan ${p.id} is amended on the record to the court’s number and goes back out for an expedited vote.`); at(S, c, 13, 'count', 'Re-solicitation deadline and continued hearing'); tell((n) => (n.plan === p.id ? 'again' : 'lost')); return ballots(S, c, 'r');
  }
  c.fails++; c.stage = 'case'; const why = res[0]?.t.issues[0]?.t || 'There was no plan to confirm.'; for (const p of c.plans) p.live = false; wire(S, c, 'ch11_denied', {}, { hl: `Judge declines to confirm ${c.name} plan`, body: `${judge} found the plan wanting. ${why}`, tone: -1 }); log(S, c, `Confirmation denied. ${why}`); tell(() => 'lost');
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
function newValueTest(S, c, p, V, cs, tests = []) { // the market test after LaSalle: same stake, open to anyone, so if it is cheap somebody notices
  if (!p.nv?.test || p.nv.share) return p; const ev = evalPlan(S, c, p, V, cs), cheap = ev.nvGain / p.nv.amt; if (cheap < .08 || !chance(S, clamp(cheap * 2, .1, .85))) return p;
  const f = pick(S, Object.values(S.ents).filter((e) => e.kind === 'credit' && e.fk === 'distressed')), bid = sig(p.nv.amt * (1 + clamp(cheap * .7, .04, .35)), 4), was = p.nv.by, holds = (p.nv.max || 0) >= bid && avail(S, was) >= bid, q = JSON.parse(JSON.stringify(p));
  q.nv = { ...p.nv, by: holds ? was : f.id, amt: bid, share: ev.nv }; log(S, c, `New-value stake exposed to the market. ${f.name} went to ${money(bid)}; ${holds ? `${nameOf(S, was)} matched it` : `${nameOf(S, was)} did not follow`}.`); if (mine(S, was)) tests.push({ plan: p.id, by: f.name, bid, holds }); return q;
}
function testLetter(S, c, n, how) { // the test is held before the hearing, but whether the price was real is a finding, and the judge makes it by confirming the plan or by not
  const bid = `${n.by} bid ${money(n.bid)} for the shares${n.holds ? ' and we matched it, inside the limit you gave us' : ''}.`;
  letter(S, c, null, { pause: false, ...(how === 'won' ? n.holds ? { subj: `You kept your stake in ${c.name}, at a price`, body: `The market test found a market. ${bid} The judge confirmed the plan and is satisfied that the price is real, which was the point. The money is due on the effective date.` }
      : { subj: `You were outbid for ${c.name}`, body: `The market test worked, which is the trouble with market tests. ${n.by} will put in ${money(n.bid)} and take the shares you had reserved for yourself. The plan was confirmed on those terms.` }
    : how === 'again' ? { subj: n.holds ? `${c.name}: you matched the bid, and the plan goes round again` : `${c.name}: outbid, and the plan goes round again`, body: `The market test found a market. ${bid} The judge has not confirmed the plan: it is being amended to the court’s number and voted on again. ${n.holds ? 'If it is confirmed then, you pay the matched price and keep the shares.' : `If it is confirmed then, ${n.by} takes the shares you had reserved for yourself.`}` }
      : { subj: `${c.name}: the market test came to nothing`, body: `The market test found a market. ${bid} It does not matter today, because the plan it belonged to was not confirmed. Nobody pays and nobody takes the shares.` }) });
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
  const co = S.cos[c.co], kept = new Set(debtsOf(S, co).map((D) => D.silo).filter(Boolean)), codi = Math.max(0, c.D0 - totalDebt(S, co)), e = Math.max(trueEbitda(co), 0), I = IND[co.ind];
  co.def.pill = 0; delete co.def.court; deals.newRegister?.(S, co);                      // the rights plan went with the shares it was attached to
  co.otherL = ride; co.nol = Math.max(co.nol * .2, (co.nol - .5 * codi) * .6);            // attribute reduction under 108(b), then a section 382 haircut
  Object.assign(co, { dis: null, deal: null, liq: 3, flow: 0, sent: clamp(co.sent * .4, -.2, .15), hid: 0, div: 0, relist: S.day, unenc: rrange(S, .04, .1), lmt: [], legalFT: [], insPref: [], boardBy: null, ctrl: null, lmtTry: S.day, silos: Object.fromEntries(Object.entries(co.silos || {}).filter(([z]) => kept.has(z))) }); // a reinstated subsidiary loan keeps its collateral: section 1124 leaves its rights unaltered
  if (['lbo', 'zombie', 'family', 'activist'].includes(co.tag)) co.tag = null; Object.assign(co.mg, { lev: clamp(Math.min(co.mg.lev, lev * 1.1, I.lev), .3, 5), bb: Math.min(co.mg.bb, .2), manual: false, auto: true });
  for (const s of co.segs) { if (!kept.has(s.silo)) s.silo = null; s.q = clamp(s.q + .05, .05, .95); s.g += .01; }                    // rejected leases, closed sites, one fewer headquarters
  if (chance(S, .5)) { const was = co.ceo.name; const temp = !!co.ceo.interim; co.ceo = newCeo(S); news(S, 'ceo_in', { co: co.name, ceo: co.ceo.name }, { cos: [co.id], imp: 1, facts: { interim: temp, cutter: co.ceo.cost >= .6 } }); log(S, c, `${co.ceo.name} replaces ${was} as chief executive.`); }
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
    if (k.key === 'DIP' || k.key === 'EQ') continue; const t = p.tr[k.key], z = ev.cls[k.key]; rec.push({ key: k.key, n: k.n, name: k.name, claim: k.claim, rec: z.rec, value: z.value, parts: z.parts, ...(p.used?.[k.key] != null ? { used: p.used[k.key] / k.claim } : {}) });
    if (t.rein) { ride += k.other; for (const i of k.debts) if (S.debts[i].kind === 'RCF') S.debts[i].commit = S.debts[i].face; continue; }
    if (t.cash > 0) cash(S, co.id, -t.cash, 'debt');
    cancelClass(S, c, k, z.value, (h, w) => { const e = h && entity(S, h), to = e ? h : 'ST', sh = e ? h : 'PUB'; if (e && t.cash > 0) cash(S, h, t.cash * w, catFor(S, h)); if (t.debt > 0) tb[to] = (tb[to] || 0) + t.debt * w; if (t.war > 0) war[sh] = (war[sh] || 0) + t.war * w; });
  }
  const T = sum(Object.values(tb)); if (T > 1e-6) newLoan(S, co, 'Takeback Term Loan', T, p.tb.cpn, p.tb.T, tb);
  if (p.fee > 0) { cash(S, co.id, -p.fee, 'fee'); c.fees += p.fee; if (entity(S, c.sale?.stalk?.by)) cash(S, c.sale.stalk.by, p.fee, isCo(S, c.sale.stalk.by) ? 'other' : 'deal'); }
  const eqC = p.tr.EQ?.cash || 0; if (eqC > 1e-9) { cash(S, co.id, -eqC, 'ma'); for (const h in co.holders) if (entity(S, h)) cash(S, h, eqC * co.holders[h] / co.shares, isCo(S, h) ? 'inv' : 'trade'); } // money for the old shares, when a credit bid clears every creditor
  const eqV = ev.cls.EQ.value; rec.push({ key: 'EQ', n: cs.length, name: 'Existing equity interests', claim: 0, rec: null, value: eqV });
  cancelEquity(S, co, eqV); issueNew(S, co, N, own, ppx); freshStart(S, c, ev.D / Math.max(estEbitda(co), 1e-6), ride); relist(S, co, co.pv ? 'private' : 'public'); // a private company comes out as one, and belongs to whoever lent to it
  if (Object.keys(war).length) c.warrants = Object.keys(war).map((k) => ({ by: k, q: war[k] * N, k: sig(p.war.k * ppx, 4), exp: S.day + Math.round(p.war.T * 260) }));
  const list = Object.keys(own).sort((a, b) => own[b] - own[a]).map((k) => ({ id: k, name: label(S, k), pct: own[k] })), top = list.find((x) => x.id !== 'PUB' && x.id !== 'MIP')?.name || 'the former creditors', D1 = totalDebt(S, co);
  if (sale) wire(S, c, 'ch11_sale363', { who: top === 'the former creditors' ? sale.name : top, amt: money(sale.amt) }, { facts: { credit: true, contested: rivals(c), merged: false, bids: c.bids.length, rounds: c.sale?.round || 0 } }); else wire(S, c, 'ch11_exit', { who: top, amt: money(Math.max(0, D0 - D1)) }, { facts: { cut: D0 - D1 > .1 * D0, creditor: list.some((x) => x.name === top) && (!p.nv || top !== nameOf(S, p.nv.by)), majority: (list.find((x) => x.name === top)?.pct || 0) > .5 } });
  log(S, c, `${sale ? 'Credit bid closes' : 'Plan effective'}. Debt falls from ${money(D0)} to ${money(D1)}; new shares open at ${fpx(co.px)}.`);
  finish(S, c, sale ? 'sold' : 'emerged', { d: S.day, ev: p.ev, eq: ev.eqVal, rec, own: list, debt: D1, lev: D1 / Math.max(estEbitda(co), 1e-6), px: co.px, shares: N, by: sale ? sale.name : top, price: sale?.amt ?? null }, you);
}
function finish(S, c, outcome, result, you) {
  c.outcome = outcome; c.result = result; c.stage = 'closed'; c.d1 = S.day; c.deadlines = []; c.next = null; shut(S, c); c.offers = []; c.plans = c.plan ? [c.plan] : []; if (c.sale) delete c.sale.res; if (S.flags.ucc) delete S.flags.ucc[c.co];
  const w = c.sale?.win, fee = outcome === 'sold' && w && fresh(c) ? breakFee(S, c, w.by) : 0, topped = fee > 0 && mine(S, c.sale.stalk.by); if (fee > 0) log(S, c, `${c.sale.stalk.name} ${many(c.sale.stalk) ? 'are' : 'is'} paid ${money(fee)} ${c.sale.exp ? 'of expenses' : 'as a break-up fee'} for having been topped.`);
  if (you?.any || topped) {
    const co = S.cos[c.co], q = pos(S, 'P', c.co), mg = (result.own || []).find((x) => x.id === 'MIP')?.pct, cut = (x) => (mg && x.parts?.eq > 0 ? `, after management’s ${pct(mg, 0)}` : ''), old = result.rec.find((x) => x.key === 'EQ')?.value || 0, eq1 = result.eq > 0 && result.px > 0 && result.shares > 0 ? result.px * result.shares / result.eq : 1, opens = (x) => (x.parts?.eq > 0 && x.claim > 0 && Math.abs(eq1 - 1) > .03 ? `. That is at the plan’s value; at the price the new shares opened at it is ${cents(x.rec + x.parts.eq * (eq1 - 1) / x.claim)}` : ''), say = [outcome === 'emerged' ? 'The plan is effective.' : outcome === 'sold' ? `The sale to ${result.by} has closed at ${money(result.price)}.` : 'The estate has been liquidated.'];
    for (const x of result.rec) if (you?.claims[x.key]) say.push(x.used != null ? `${x.name} cancelled ${cents(x.used)} cents on the dollar to pay the price and took ${x.parts?.cash > .005 ? 'cash and shares' : 'shares'} worth ${cents(x.rec)} at market value${cut(x)}.` : `${x.name} recovered ${cents(x.rec)} cents${cut(x)}${opens(x)}.`); if (you?.dip > 0) say.push(`Your ${money(you.dip)} of DIP loans ${outcome === 'emerged' ? 'was repaid in cash' : 'was paid first, as far as the money went'}.`);
    if (you?.eq > 0) say.push(old > .005 ? `The old shares recovered ${money(old)}${outcome === 'emerged' && mg ? ` in new ones, after management’s ${pct(mg, 0)}` : ''}, and ${money(old * you.eq)} of it is yours. That is rare enough to frame.` : 'The old shares were cancelled. They had been cheap for a reason.');
    if (q > 0 && co.status !== 'dead') say.push(`You now own ${pct(q / co.shares)} of the reorganised company${co.ctrl === 'P' ? ' and control it. The liabilities went to other people and the building stayed' : ''}.`);
    if (topped) say.push(`The estate paid you ${money(fee)} ${c.sale.exp ? 'for your expenses' : 'as your break-up fee'}, for having been topped.`);
    letter(S, c, null, { subj: `${c.name}: how it ended`, pause: false, body: say.join(' ') });
  }
  const done = S.cases.filter((x) => x.outcome && !x.warrants); if (done.length > 90) { const drop = new Set(done.slice(0, done.length - 90).map((x) => x.id)); S.cases = S.cases.filter((x) => !drop.has(x.id)); }
}

// ---------- section 363 ----------
// What a winning credit bid becomes. Section 363(k) lets the lienholders set their claim off against the price, and no more than that: the price
// goes down the waterfall like anybody's, and what it brings to the first lien is debt cancelled instead of money. Everyone who shares that lien
// shares the shares, by what each is entitled to at market value. Whoever stands behind, and the DIP, the fees and a losing stalking horse, is
// paid in money, which the company borrows because the bidder brings none. used: debt cancelled by class. previewBid shows this and closeSale runs it.
// The first bidder signs a contract the others read. HORSE is his lawyers, his accountants and what his lenders want for standing by, which the fee pays back if he is topped, with something for his trouble. At nothing, opening every sale to be
// outbid was a living. Only the player is charged: what everybody else will pay (suitors) is what is left after it.
// DEPOSIT: what a cash bidder puts down in good faith and loses if he wins and does not pay. MOST: how far over the business, or over the next bid if that is more, the debtor's bankers will write a bid down, which is as far as the ticket goes. Both are for private companies: a listed case plays as it did.
const HORSE = .02, PROTECT = .03, DEPOSIT = .1, MOST = 1.25, firstCost = (amt, kind) => (kind === 'cash' ? sig(HORSE * amt, 3) : 0);
// In the Third Circuit a break-up fee, like any other expense of administration, has to be shown to be necessary to preserve the value of the estate (O'Brien, 181 F.3d 527; section 503(b)), and is refused to somebody who bid without it or would have bid
// anyway (Reliant, 594 F.3d 200, where the judge allowed documented expenses up to $2 million on a bid of $468 million, and the minimum overbid). So in Wilmington and Newark the judge rules when the first bidder is named, once: refused then, it is not to be
// had later. Elsewhere the 3% stands on the debtor's business judgment. EXPENSES: what is allowed instead, a share of the bid; the work of a first bid costs more than that, so all of it is always documented. WALK: how often a refused bidder leaves.
const EXPENSES = .004, WALK = .12, THIRD = ['Wilmington', 'Newark'], byHim = (S, b, who) => root(S, b.by) === root(S, who);
export function feeRule(S, c, who = 'P') { // {refuse: the chance, rival, keen}, or null where nobody has to ask. Rests on the docket and the judge's record, which everybody can read
  if (!fresh(c) || !THIRD.includes(c.court.city)) return null; const d0 = c.sale ? c.sale.d0 : S.day, l = c.bids.filter((b) => b.d >= d0), rival = l.some((b) => !byHim(S, b, who)), keen = !c.sale || !!c.sale.by && root(S, c.sale.by) === root(S, who); // keen: his offer is what began the sale, and asked for nothing
  return { refuse: clamp((c.court.judge.fee ?? .4) + (rival ? .25 : 0) + (keen ? .1 : 0), .05, .9), rival, keen };
}
const owedFirst = (s) => (s.exp ? `your expenses, up to ${money(s.fee)},` : `your break-up fee of ${money(s.fee)}`); // what a losing first bidder is owed, by its right name
const breakFee = (S, c, by) => { const s = c.sale; return s?.stalk && s.fee > 0 && root(S, s.stalk.by) !== root(S, by) ? s.fee : 0; };
function creditPlan(S, c, w) {
  const cs = classesOf(S, c), grp = secGroup(S, c, cs), co = S.cos[c.co]; if (!grp.length) return { why: 'The credit bidder’s liens are no longer there to bid.' }; const F = facts(S, c, cs), tr = {}, V = base(S, c), free = {}, fee = breakFee(S, c, w.by), used = {};
  for (const k of cs) { free[k.key] = 0; if (k.key !== 'DIP') tr[k.key] = T0(); } share(cs, free, (c.pot || 0) + (whole(co, c) ? 0 : Math.min(c.av || 0, Math.max(0, co.cash))));
  const d = dist(S, c, w.amt, { cs, admin: F.succ + fee }), ent = dist(S, c, V, { cs }), G = sum(grp, (k) => ent[k.key]); let cash = 0;
  for (const k of cs) if (grp.includes(k)) { tr[k.key].eq = G > 0 ? ent[k.key] / G : k.claim / sum(grp, (x) => x.claim); used[k.key] = d[k.key]; } else if (k.silo) tr[k.key].debt = ent[k.key]; /* structurally senior lenders are not the bidders' to cancel; they take new notes for their collateral */ else if (k.key !== 'DIP') { tr[k.key].cash = Math.max(free[k.key], d[k.key]); cash += tr[k.key].cash; }
  // Over a limit set for cause the rest of the price is money: the bidder brings it, the first lien is paid it, his own part included, and he has the shares it buys. For the lender group as a whole it goes out and comes back, so nothing is moved.
  // What the first lien cancels against money the estate already has (U over the price) is its collateral coming back and no part of the bid, so the limit does not reach it.
  const U = sum(Object.values(used)), bid = Math.min(U, w.amt), lim = w.by !== 'LENDERS' && c.sale?.limit?.st === 'on' ? c.sale.limit.amt : null, T = lim != null && bid > lim * 1.0005 ? bid - lim : 0, paid = Object.fromEntries(grp.map((k) => [k.key, k.claim > 0 ? used[k.key] / k.claim : 0])); let back = 0; if (T > 0) for (const k of grp) { tr[k.key].cash = T * used[k.key] / U; back += tr[k.key].cash * (k.claim > 0 ? sum(k.debts, (i) => heldBy(S, S.debts[i], root(S, w.by))) / k.claim : 0); used[k.key] *= 1 - T / U; }
  const X = Math.max(0, F.dip + F.succ + fee + cash + minCash(co) * 2 - co.cash), cpn = paperSpread(S, X, V); if (X > .75 * V) return { X, why: `The lenders could bid their debt but not find the ${money(X)} of cash for the DIP, the bills and the creditors behind them.` };
  return { X, cs, used, bid, paid, below: cash, topup: T, back, plan: { by: 'sale', name: w.name, amt: w.amt, ev: V, exit: { amt: X, cpn, T: 5 }, tb: { cpn, T: 5 }, tr, war: { k: 1.5, T: 4 }, rights: null, mip: .06, nv: T > 0 ? { by: w.by, amt: T, share: T / U * .94 } : null, trap: [], fee, used } };
}
const topClaim = (S, c) => sum(secGroup(S, c), (k) => k.claim);
const cashDue = (S, c, by = null) => (classesOf(S, c).find((k) => k.key === 'DIP')?.claim || 0) + succFee(c) + (c.pot || 0) + (by ? breakFee(S, c, by) : 0); // what a credit bidder must still find in real money
const floorBid = (S, c) => { const s = c.sale; return s?.cur ? s.cur.amt + Math.max(.1, .01 * s.cur.amt) + (s.cur.stalk ? s.fee : 0) : liquidationValue(S, S.cos[c.co]) * 1.02; }; // the first overbid must also cover the break-up fee
const acqDebt = (S, co, amt) => Math.max(0, Math.min(.45 * amt, 3.5 * estEbitda(co)));             // what lenders will advance a buyer against the business
const newSale = (S) => ({ d0: S.day, stalk: null, fee: 0, cur: null, round: 0, res: null, win: null, last: null });
function startSale(S, c, why) {
  if (c.stage === 'sale' || c.stage === 'confirm') return; c.stage = 'sale'; c.sale = newSale(S); c.plans = []; c.plan = null; shut(S, c, 'path'); shut(S, c, 'vote'); shut(S, c, 'mile'); strike(c, 'plan', 'vote', 'count', 'path', 'mile', 'mile2');
  log(S, c, `Sale process begins: ${why}.`); at(S, c, 8, 'stalk', 'Stalking horse and bid procedures'); at(S, c, rint(S, 40, 50) * c.court.judge.pace, 'auction', 'Auction');
}
const loanFor = (B, amt) => (B.rat <= 9 ? { kind: 'NOTE', rank: 40, fix: true, amt, T: 8 } : { kind: 'TL', rank: 20, fix: false, amt, T: 7 });
const canPay = (S, B, amt) => { const short = amt + minCash(B) * 2.5 - B.cash; return short <= 0 || quoteDebt(S, B, loanFor(B, short)).ok; };
// A private company is worth to a buyer in court what it is worth to one outside, and everybody who deals in them knows it (whole, PVP in deals.js). Less something for the haste, and for a seller who can promise nothing about it, and more for what the court leaves behind (freshStart, some 4%): COURT is what the two come to: at .88 to .97 whoever bought every one of them, at whatever it took, and left it as it was, still came out well ahead. One fund at
// least always comes, because that is what funds are for, and lenders who are few and know each other would sooner have the company than a low price.
const COURT = [.94, 1.02];
function suitors(S, c) { // who turns up, and the most each would pay. Reservation prices are not for display.
  const co = S.cos[c.co], v = co.pv && marketEV(S, { ...co, hid: 0 }), pv = (trade) => v * (1 + rrange(S, deals.PVP.lo, deals.PVP.hi) + (trade ? deals.PVP.trade : 0)) * rrange(S, ...COURT), b = base(S, c), heat = clamp(1.03 - .07 * (S.mac.cr - 1), .78, 1.06), out = [], q = sum(co.segs, (s) => s.q * s.rev) / coRev(co), draw = clamp(.40 + .5 * q + (trueEbitda(co) > 0 ? .1 : -.25), .1, .95), top = secTop(S, c), L = liquidationValue(S, co), due = cashDue(S, c);
  const strat = S.order.map((i) => S.cos[i]).filter((x) => x.status === 'public' && x.ctrl !== 'P' && !x.deal && !x.dis && x.h < .03 && x.px * x.shares > b * 1.2 && x.segs.some((s) => s.ind === co.ind)).sort((x, y) => x.px * x.shares - y.px * y.shares);
  for (const x of strat.slice(0, 8)) { if (out.length >= 3 || !chance(S, draw * .45)) continue; if (deals.antitrustRisk?.(S, x.id, co.id)?.level === 'high') continue; const max = v ? pv(true) : b * heat * rrange(S, .84, 1.12); if (max > L && canPay(S, x, max)) out.push({ by: x.id, name: x.name, kind: 'cash', max, debt: 0 }); }
  for (const id in S.ents) {
    const r = S.ents[id]; if (r.kind !== 'raider' || !chance(S, draw * (r.likes?.includes(co.ind) ? .5 : .16))) continue; const max = v ? pv(r.likes?.includes(co.ind)) : b * heat * rrange(S, .72, .98), debt = acqDebt(S, co, max) / max; if (max > L && avail(S, id) * .8 > max * (1 - debt)) out.push({ by: id, name: r.name, kind: 'cash', max, debt });
  }
  if (v || chance(S, draw * .75)) { const max = v ? pv(chance(S, .3)) : b * heat * rrange(S, .70, .96); if (max > L) out.push({ by: 'SPN', name: pick(S, SPONSORS), kind: 'cash', max, debt: .45 }); }
  if (top && secHolder(S, c) <= .5 && due < .55 * b) { const max = Math.min(topClaim(S, c) + due, v ? v * rrange(S, .94, 1.04) : b * rrange(S, .80, .93)); if (max > L && (v || chance(S, .55 + .35 * clamp(topClaim(S, c) / b, 0, 1)))) out.push({ by: 'LENDERS', name: `The first lien lenders, led by ${nameOf(S, topHolder(S, top) || 'ST')}`, kind: 'credit', max, debt: 0 }); }
  return out;
}
const rivals = (c) => new Set(c.bids.map((b) => b.by)).size > 1;
const bidOf = (S, r, amt, x = {}) => ({ by: r.by, name: r.name, amt: sig(amt, 5), kind: r.kind, debt: r.debt || 0, d: S.day, ...x });
function nameStalk(S, c) {
  const s = c.sale; if (!s) return; s.res = suitors(S, c); s.at = base(S, c); const l = [...s.res].sort((a, b) => b.max - a.max)[0], amt = l ? Math.min(l.max, Math.max(liquidationValue(S, S.cos[c.co]) * 1.02, l.max * rrange(S, .80, .90))) : 0;
  const prev = s.cur; if (l && (!s.cur || amt > s.cur.amt * 1.05)) s.cur = bidOf(S, l, amt);
  const rule = s.cur?.kind === 'cash' ? feeRule(S, c, s.cur.by) : null, no3 = !!rule && chance(S, rule.refuse), judge = c.court.judge.name; if (no3 && !mine(S, s.cur.by) && chance(S, WALK)) { // Reliant, at 208: a bidder who is refused might abandon the purchase, and that is what the refusal risks
    log(S, c, `${s.cur.name} was to open the bidding at ${money(s.cur.amt)}. ${judge} refused it a break-up fee, and it has withdrawn.`); s.walked = { name: s.cur.name, amt: s.cur.amt }; s.res = s.res.filter((r) => r.by !== s.cur.by); s.cur = prev && !byHim(S, prev, s.cur.by) ? prev : null; if (interested(S, c)) saleLetter(S, c); return;
  }
  if (!s.cur) log(S, c, 'No stalking horse came forward. The auction will be naked, in the technical sense.');
  else {
    if (no3) s.exp = true; s.cur.stalk = true; s.stalk = { ...s.cur }; s.fee = s.cur.kind === 'cash' ? sig(s.cur.amt * (no3 ? EXPENSES : PROTECT), 3) : 0; if (mine(S, s.cur.by)) { s.paid = firstCost(s.cur.amt, s.cur.kind); cash(S, s.cur.by, -s.paid, isCo(S, s.cur.by) ? 'other' : 'deal'); } if (!c.bids.some((b) => b.by === s.cur.by && b.amt === s.cur.amt)) c.bids.push({ ...s.cur });
    wire(S, c, 'ch11_bid', { who: bidderName(S, c, s.cur), amt: money(s.cur.amt) }, { facts: { stalk: true, fee: s.fee > 0 && !s.exp, credit: s.cur.kind === 'credit', ...(s.exp ? { exp: true } : {}) } });
    log(S, c, `${s.cur.name} ${many(s.cur) ? 'are' : 'is'} stalking horse at ${money(s.cur.amt)}${s.cur.kind === 'credit' ? ', by credit bid' : `, with ${s.exp ? `documented expenses allowed up to ${money(s.fee)}` : `${money(s.fee)} of bid protection`}`}.`);
    if (rule) log(S, c, no3 ? `${judge} refuses the break-up fee: it was not shown to be an actual, necessary cost of preserving the estate (section 503(b)). Documented expenses are allowed, up to ${money(s.fee)}, and the minimum overbid.` : `${judge} finds that the break-up fee was needed to draw the bid, and allows it.`);
  }
  if (interested(S, c)) saleLetter(S, c);
}
const overLimit = (S, c, amt) => { const q = previewBid(S, c.id, { amt, kind: 'credit' }); return q.topup > .005 ? ` A credit bid of ${money(amt)} needs about ${money(q.topup)} in money from you, and about ${money(q.back)} of that comes back to you at the closing as a first lien lender.` : ''; }; // for whoever controls the first lien, once a limit is on
function saleLetter(S, c) {
  const s = c.sale, m = sig(floorBid(S, c) * 1.001, 4), lead = secHolder(S, c) > .5, yours = s.cur && mine(S, s.cur.by), face = topClaim(S, c) + cashDue(S, c, 'P'), acts = yours ? [] : [{ label: `Bid ${money(m)} in cash`, act: { type: 'ch.bid', case: c.id, amt: m, kind: 'cash' } }];
  if (lead && !yours && m <= face) acts.push({ label: `Credit bid ${money(m)}`, act: { type: 'ch.bid', case: c.id, amt: m, kind: 'credit' } });
  const L = s.limit, held = lead && !yours && (L?.st === 'on' ? ` The judge has limited the debt that may be bid to ${money(L.amt)}, and what is over that has to be money.${overLimit(S, c, m)}` : L?.st === 'heard' ? ` The committee has asked the judge to limit that, and is heard on ${fmtDate(S, L.day)}. What is over a limit has to be money.` : '') || '';
  letter(S, c, 'sale', {
    tag: 'bid', subj: `${c.name} is for sale, free and clear`,
    body: `${yours ? `You hold the floor at ${money(s.cur.amt)}.${s.paid > .005 ? ` The contract, the accountants and your lenders’ promise to stand by have cost ${money(s.paid)}. ${s.exp ? `${c.court.judge.name} refused you a break-up fee, on the ground that you had bid without being promised one. Your bid stands. If somebody tops you the estate pays your documented expenses, up to ${money(s.fee)}` : `If somebody tops you the estate pays you ${money(s.fee)}`}, and if nobody does you have bought it.` : ''}` : s.cur?.stalk ? `${s.cur.name} opened the bidding at ${money(s.stalk?.amt ?? s.cur.amt)}.${s.stalk && s.cur.amt < s.stalk.amt * .999 ? ` The limit on the credit bid has brought that down to ${money(s.cur.amt)}.` : ''}${s.exp ? ` The judge refused it a break-up fee and allowed expenses up to ${money(s.fee)}.` : ''}` : `${s.walked ? `${s.walked.name} was to open at ${money(s.walked.amt)}, was refused a break-up fee, and has gone. ` : ''}${s.cur ? `${mine(S, s.cur.by) ? 'You hold' : `${s.cur.name} holds`} the high bid at ${money(s.cur.amt)}.` : 'Nobody has bid.'}`} We value the business at about ${money(base(S, c))}; broken up it would fetch ${money(liquidationValue(S, S.cos[c.co]))}. The next bid must be at least ${money(m)}. The winner takes the assets without the debts.${lead ? ` You control the first lien and may bid ${L?.st === 'on' ? `its debt, as far as the judge allows` : `the debt itself, up to ${money(face)} including money for the DIP and the bills`}.${held} A credit bid cancels the first lien’s debt instead of paying it. Whoever ranks behind is paid in money, as if the price had been.` : ''}\n\nThe auction is on ${fmtDate(S, pending(c, 'auction')?.day ?? S.day)}.`,
    acts, exp: pending(c, 'auction')?.day ?? null, pause: stakeOf(S, c).any
  });
}
// The letter offers the next bid with one tap. When the high bid comes down the old figure would overpay, so it is written again.
const resale = (S, c) => { if (S.inbox.some((m) => m.case === c.id && m.tag === 'bid' && !m.done)) { shut(S, c, 'bid'); delete c.sent.sale; saleLetter(S, c); } };
// What a private company is worth on the figures of whoever he paid to read its accounts, while they are fresh. The schedules in court are the old owner's, and the other bidders have done their own work.
const onFile = (S, co) => { const x = co.pv && S.pv?.seen?.[co.id]; return x && Number.isFinite(x.e) && S.day <= x.exp ? marketEV(S, asKnown(S, co)) : null; };
export function previewBid(S, caseId, t = {}) { // t.by: whose bid it is, when it is somebody else's that is being looked at. A break-up fee is not owed to the bidder who has it
  const c = live(S, caseId); if (!c) return { ok: false, why: 'Nothing is for sale there.' };
  const co = S.cos[c.co], as = t.as || 'P', who = t.by || as, kind = t.kind === 'credit' ? 'credit' : 'cash', b = base(S, c), cur = c.sale?.cur || null, need = floorBid(S, c), cap = topClaim(S, c) + cashDue(S, c, who); let amt = t.amt ?? sig(need * 1.001, 4);
  if (!fin(amt) || amt <= 0) return { ok: false, why: 'A bid has to be a number, and more than nothing.' }; if (!entity(S, as)) return { ok: false, why: 'Nobody by that name.' };
  const loan = kind === 'cash' && !isCo(S, as) && fin(t.debt) ? Math.min(clamp(t.debt, 0, .45) * amt, acqDebt(S, co, amt)) : 0, top = secTop(S, c), ctl = secHolder(S, c), due = cashDue(S, c, who), Z = closing(S, c), cs = classesOf(Z.S, Z.c), cashIn = kind === 'credit' ? 0 : amt - loan, cp = kind === 'credit' && top ? creditPlan(Z.S, Z.c, { by: who, name: nameOf(S, as), amt: Math.min(amt, cap) }) : null, topup = who === as && cp?.topup || 0, lead = !c.sale || !c.sale.stalk && !!pending(c, 'stalk'), first = lead ? firstCost(amt, kind) : 0; let why = null; // lead: a first bidder can still be named. Once that day has gone nobody is, and there is neither the cost nor the fee
  if (c.stage === 'confirm') why = 'A plan has been confirmed. The assets are spoken for.'; else if (as === co.id) why = 'A company cannot buy itself out of bankruptcy.'; else if (c.sale?.win) why = 'The hammer has fallen.';
  else if (cur && root(S, cur.by) === root(S, as)) why = 'You already hold the high bid. Raising yourself is generous, and unnecessary.';
  else if (amt < need - 1e-6) why = `The next bid has to be at least ${money(need)}${cur?.stalk && c.sale.fee ? `, to cover the ${money(c.sale.fee)} ${c.sale.exp ? 'of expenses the first bidder is owed' : 'break-up fee'}` : ''}.`;
  else if (co.pv && kind === 'cash' && amt > MOST * Math.max(b, need) * 1.002) why = `The bankers would not write that down. The most they would take seriously today is ${money(MOST * Math.max(b, need))}, a quarter more than ${need > b ? 'the next bid has to be' : 'the business is worth'}.`;
  else if (c.stage !== 'sale' && amt < b * .95) why = `${c.name} is not for sale at that price. An offer near ${money(b * .95)} would get the board to run a process.`;
  else if (kind === 'credit' && !top) why = 'There is no secured debt to bid.'; else if (kind === 'credit' && ctl <= .5) why = `You hold ${pct(ctl)} of the first lien class. Directing the agent to credit bid takes more than half.`;
  else if (kind === 'credit' && amt > cap * 1.0005 + 1e-6) why = `A credit bid stops at the face of the debt plus the cash the estate is owed first: ${money(cap)}.`; else if (cp?.why) why = cp.why; else if (topup > avail(S, as) + 1e-6) why = `The judge has limited what debt may be bid here to ${money(c.sale.limit.amt)}. The other ${money(topup)} has to be money, and you have ${money(avail(S, as))}.`;
  else if (cashIn + first > avail(S, as) + 1e-6) why = `You would need ${money(cashIn + first)}${first > .005 ? `, ${money(first)} of it for the work of a first bid,` : ''} and have ${money(avail(S, as))}.`;
  if (kind === 'credit') amt = Math.min(amt, cap); // a rounded figure a hair over the limit means the limit
  const e = cp?.plan ? evalPlan(Z.S, Z.c, cp.plan, cp.plan.ev, cs) : null, om = e ? ownersOf(Z.S, Z.c, cp.plan, cs, e) : { [as]: 1 }, r = e ? Object.fromEntries(cs.map((k) => [k.key, k.key === 'DIP' ? 1 : e.cls[k.key]?.rec || 0])) : recs(cs, dist(Z.S, Z.c, amt, { cs, more: Z.more, admin: succFee(c) + breakFee(S, c, who) + .01 * amt })), used = cp?.used ? sum(Object.values(cp.used)) + (cp.topup || 0) : 0, G = topClaim(S, c); // used: what the price brings the first lien, whether the debt pays it or, over a limit, money
  return {
    ok: !why, why, amt, min: need, kind, cash: cashIn + topup, cashFromYou: cashIn + topup, topup, topmax: topup > 0 ? amt - c.sale.limit.amt : 0, back: topup > 0 ? cp.back : 0, limit: kind === 'credit' ? limitView(S, c, cp?.bid || 0) : null, exitLoan: cp?.X || 0, loan, cap, own: Object.keys(om).sort((x, y) => om[y] - om[x]).map((k) => ({ id: k, name: k === 'MIP' ? 'Management incentive plan' : nameOf(S, k), pct: om[k] })), you: sum(Object.keys(om).filter((k) => mine(S, k)), (k) => om[k]), ev: b, liq: liquidationValue(S, co), discount: 1 - amt / b, breakup: c.sale?.fee || 0, protect: kind !== 'cash' && !(c.sale?.stalk && c.sale.fee > 0 && root(S, c.sale.stalk.by) === root(S, as)) ? { fee: 0, on: 'none' } : c.sale?.stalk ? { fee: c.sale.fee, on: 'set', exp: !!c.sale.exp, yours: root(S, c.sale.stalk.by) === root(S, as) } : lead ? { fee: PROTECT * amt, on: 'open', cap: EXPENSES * amt, ...feeRule(S, c, as) } : { fee: 0, on: 'passed' }, face: G, control: ctl, mip: cp?.plan ? cp.plan.mip : 0, credit: cp?.used ? { used: used - (cp.topup || 0), offset: Math.min(used, amt) - (cp.topup || 0), money: Math.max(0, amt - used), kept: Math.max(0, used - amt), left: G - used, below: cp.below, worth: sum(Object.keys(cp.used), (k) => e.cls[k].value) } : null, cashDue: due, stalking: lead, first, deposit: co.pv && kind === 'cash' ? DEPOSIT * amt : 0, file: onFile(S, co), extra: !e && { cash: Math.max(0, co.cash), suits: Z.S.cos[co.id].cash - co.cash + Z.more }, // extra: what the classes share besides the price. The same estimate of the day the money is divided as outlook uses, lawsuits and signed settlements included
    multiple: amt / Math.max(estEbitda(co), 1e-6), classes: cs.filter((k) => k.key !== 'EQ').map((k) => ({ key: k.key, n: k.n, name: k.name, claim: k.claim, rec: r[k.key], used: cp?.used?.[k.key] != null ? cp.used[k.key] / k.claim : null, paid: cp?.paid?.[k.key] ?? null }))
  };
}
function runAuction(S, c) { // ascending: rivals compete until the second-highest reservation price is passed
  const s = c.sale; if (!s) return choosePath(S, c); if (!s.res) { s.res = suitors(S, c); s.at = base(S, c); if (s.limit?.st === 'on') heldTo(S, c, s.limit.amt); } shut(S, c, 'bid');
  for (let i = 0; i < 60; i++) {
    const need = floorBid(S, c), l = s.res.filter((r) => r.by !== s.cur?.by && r.max >= need); if (!l.length) break; const r = pick(S, l), you = s.cur && mine(S, s.cur.by);
    s.cur = bidOf(S, r, Math.min(r.max, need * rrange(S, 1.001, 1.03))); c.bids.push({ ...s.cur }); if (c.bids.length > 30) c.bids.splice(1, 1);
    if (you && s.round < 6) { // the player is in the room, so the clock runs in rounds
      s.round++; const m = sig(floorBid(S, c) * 1.001, 5), L = s.last || {}; at(S, c, 2, 'auction', `Auction, round ${s.round + 1}`);
      letter(S, c, null, {
        tag: 'bid', subj: `Outbid: ${c.name} at ${money(s.cur.amt)}`,
        body: `${s.cur.name} went to ${money(s.cur.amt)}. The next increment is ${money(m)}. We value the business at about ${money(base(S, c))}.${s.limit?.st === 'on' && L.kind === 'credit' && (L.as || 'P') === 'P' ? overLimit(S, c, m) : ''} You have two days, and the auctioneer has a train.`,
        acts: [{ label: `Raise to ${money(m)}`, act: { type: 'ch.bid', case: c.id, amt: m, kind: L.kind || 'cash', debt: L.debt || 0, as: L.as || 'P' }, tone: 'good' }, { label: 'Let it go', act: { type: 'ch.bid', case: c.id, pass: true } }],
        exp: S.day + 2
      });
      return;
    }
  }
  if (s.cur) { s.win = { ...s.cur, on: S.day }; const co = S.cos[c.co]; log(S, c, `${s.cur.name} win${many(s.cur) ? '' : 's'} at ${money(s.cur.amt)}${s.cur.kind === 'credit' ? ', by credit bid' : ''}.`); at(S, c, rint(S, 4, 7), 'close', 'Sale hearing and closing'); reprice(S, co); return; } // what the auction brought is no secret between the auction and the closing
  const n = c.tries.naked = (c.tries.naked || 0) + 1, co = S.cos[c.co]; if (n < 2 && trueEbitda(co) > 0) { log(S, c, 'The auction closed without a bid. The court allows one more attempt.'); s.res = null; return at(S, c, 25, 'auction', 'Second auction'); }
  const why = spent(S, c), end = why ? (/^The court has refused/.test(why) ? 'The court has already refused a plan' : why) : co.cash < minCash(co) * .35 ? 'There is no money left to wait for a plan' : S.day - c.d0 > 540 ? 'The case is too old to begin again with a plan' : n > 2 ? 'It is the third to do so' : null;
  if (end) return toSeven(S, c, `The auction closed without a bid. ${end}. The case is converted to chapter 7.`, 'nobid');
  log(S, c, 'The auction closed without a bid, but the business makes money and is worth more than its pieces. The debtor goes back to its creditors with a plan.'); c.stage = 'case'; c.sale = null; c.want = null; const d = 15; at(S, c, d, 'plan', 'Plan and disclosure statement due'); // nobody will pay cash for it, so its creditors take it
  if (c.owner === 'P') letter(S, c, 'nobid' + n, { tag: 'path', subj: `Nobody bid for ${c.name}`, body: `Two auctions have closed without a bid. The business makes money and we value it at about ${money(base(S, c))}, against ${money(liquidationValue(S, co))} in pieces, so there is no cause to liquidate it and no buyer to sell it to. We file a plan on ${fmtDate(S, S.day + d)} unless you say otherwise.`, acts: [{ label: 'File the standard plan', act: { type: 'ch.convert', case: c.id, to: 'plan' } }, { label: 'File a plan with new money from you', act: { type: 'ch.plan', case: c.id, template: 'equity' }, tone: 'good' }, { label: 'Convert to chapter 7', act: { type: 'ch.convert', case: c.id, to: '7' }, tone: 'bad' }], exp: S.day + d - 1 });
}
const toSeven = (S, c, why, how = 'court') => { hearDeals(S, c); shut(S, c); c.stage = 'case'; c.deadlines = []; c.plans = []; c.plan = null; wire(S, c, 'ch11_liquidate', { amt: money(c.D0) }, { facts: { how } }); log(S, c, why); at(S, c, 14, 'liq', 'Chapter 7 distribution'); };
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
function forfeit(S, c, w) { // the deposit goes to the estate. What a company of the player's cannot find of it, he put down himself
  const d = sig(DEPOSIT * w.amt, 4), you = mine(S, w.by), has = isCo(S, w.by) ? Math.max(0, S.cos[w.by].cash) : S.ents[w.by]?.kind === 'block' ? 0 : Math.max(0, S.ents[w.by]?.cash || 0), x = w.by === 'P' ? d : Math.min(d, has), y = you ? d - x : 0;
  if (x > 0) cash(S, w.by, -x, isCo(S, w.by) ? 'other' : 'deal'); if (y > 0) cash(S, 'P', -y, 'deal'); if (x + y > 0) { cash(S, c.co, x + y, 'other'); log(S, c, `${w.name} forfeits a deposit of ${money(x + y)}.`); } return x + y;
}
function closeSale(S, c) {
  const s = c.sale, w = s?.win, co = S.cos[c.co]; if (!w) return runAuction(S, c); hearDeals(S, c); closeClaims(S, c, 'at the sale hearing');
  const again = (why) => { log(S, c, why); s.res = (s.res || []).filter((r) => r.by !== w.by); s.win = s.cur = null; delete s.rival; if (!whole(co, c) || root(S, s.stalk?.by) === root(S, w.by)) s.fee = 0; /* what he was promised for being first is owed out of whichever sale closes, and lost by nobody's default but his own */ s.round = 9; at(S, c, 6, 'auction', 'Reopened auction');
    if (fresh(c) && s.stalk && mine(S, s.stalk.by) && !mine(S, w.by)) letter(S, c, null, { subj: `${c.name}: the winner could not close`, body: `${why} The auction reopens on ${fmtDate(S, S.day + 6)}, and you may bid again.${s.fee > 0 ? ` You are still owed ${owedFirst(s)} if somebody else buys.` : ''}` }); };
  if (w.kind === 'credit') {
    const q = creditPlan(S, c, w); if (!q.plan) return again(q.why);
    if (q.topup > 0 && avail(S, w.by) < q.topup - 1e-6) { if (mine(S, w.by)) letter(S, c, null, { subj: `Your bid for ${c.name} failed to close`, body: `The judge had limited what debt could be bid to ${money(s.limit.amt)}. The other ${money(q.topup)} had to be money, and you have ${money(avail(S, w.by))}. The auction reopens without you.`, pause: false }); return again(`${w.name} could not produce the cash that the limit on its credit bid required.`); }
    return emerge(S, c, q.plan);
  }
  const B = S.cos[w.by], loan = B ? 0 : Math.min((w.debt || 0) * w.amt, co.pv ? .45 * w.amt : acqDebt(S, co, w.amt)), /* a bidder for a private company comes with his lenders' commitment, and it holds: a bad fortnight between the bid and the closing is no reason to lose a deposit */ cost = w.amt - loan, you = stakeOf(S, c);
  if (B && !['public', 'private'].includes(B.status)) return again(`${w.name} is in no condition to close.`);
  if (B && !mine(S, w.by)) { const short = cost + minCash(B) - B.cash; if (short > 0) { const sp = loanFor(B, short), q = quoteDebt(S, B, sp); if (!q.ok) return again(`${w.name}’s financing fell away.`); issueDebt(S, B, sp, q); } }
  else if (S.ents[w.by]?.kind !== 'block' && avail(S, w.by) < cost - 1e-6) {
    const have = avail(S, w.by), lost = co.pv ? forfeit(S, c, w) : 0; if (mine(S, w.by)) letter(S, c, null, { subj: `Your bid for ${c.name} failed to close`, body: `You promised ${money(cost)} and have ${money(have)}. The judge used the word “disappointed”.${lost > .005 ? ` The deposit of ${money(lost)}, a tenth of your price, stays with the estate, as the bidding rules say.` : ''} The auction reopens without you.`, pause: false }); return again(`${w.name} could not produce the money.`);
  }
  sellPort(S, co); cash(S, w.by, -cost, B ? 'ma' : 'deal'); const h = loan > 0 ? assignLenders(S, 'TL', loan) : {}; lend(S, h);
  const fee = breakFee(S, c, w.by), ride = rideOf(c, co), o = payOut(S, c, w.amt, succFee(c) + fee + .01 * w.amt); if (fee && entity(S, s.stalk.by)) cash(S, s.stalk.by, fee, isCo(S, s.stalk.by) ? 'other' : 'deal');
  const x = { d: S.day, ev: w.amt, price: w.amt, by: w.name, rec: o.rec, own: [{ id: w.by, name: w.name, pct: 1 }], debt: 0 }; co.otherL = ride;
  wire(S, c, 'ch11_sale363', { who: w.name, amt: money(w.amt) }, { facts: { credit: false, contested: rivals(c), bids: c.bids.length, rounds: s.round, merged: !!B } }); log(S, c, `Sale to ${w.name} closes at ${money(w.amt)}, free and clear.`);
  if (B) { absorb(S, B, co, w.amt); co.segs = co.segs.map((x) => ({ ...x })); killCompany(S, co, { kind: 'cancelled', px: o.px }); return finish(S, c, 'sold', x, you); }
  cancelEquity(S, co, o.eq); const N = sig(Math.max(1, cost / 10), 4); if (loan > 0) newLoan(S, co, 'Acquisition Term Loan', loan, paperSpread(S, loan, w.amt), 6, h);
  issueNew(S, co, N, { [w.by]: 1 }, cost / N); freshStart(S, c, loan / Math.max(estEbitda(co), 1e-6), ride); const R = debtsOf(S, co).find((D) => D.kind === 'RCF'); if (co.cash < minCash(co) * 2) drawDebt(S, R, minCash(co) * 2 - co.cash);
  relist(S, co, 'private'); if (w.by === 'SPN') { co.tag = 'lbo'; co.sponsor = w.name; const d = rint(S, 390, 910); if (!co.pv) co.ipoFrom = S.day + d; } Object.assign(x, { px: co.px, shares: N, debt: totalDebt(S, co) }); finish(S, c, 'sold', x, you);
}

// ---------- a limit on the credit bid ----------
// Section 363(k) lets a lienholder bid his debt "unless the court for cause orders otherwise". Cause here is what decided Fisker, 510 B.R. 55 (Bankr. D. Del. 2014), where all three were present and the facts agreed: a lien in dispute, which means a challenge filed and not yet
// decided or signed for; a hurried process; and a bid that would freeze the auction. Having bought the debt cheaply is not one. The committee moves, on notice, and the hearing has to come before the auction. What is the game's own: the odds, how they add up, and the level of the
// limit, which leaves room for cash at about two thirds of what the business is worth. The limit binds the debt and not the bidder, who may add money. HASTE: trading days from the start of a sale to its auction, about eight weeks. BRING: how often it draws a cash bidder who
// would have stayed away. CASH: how much money lenders who are no players will add, as a share of the business.
const HASTE = 40, MOTION = 10, BRING = .5, ADD = .08, chalK = (j) => j.chal || 0;
const onFirst = (S, c, i) => i.kind === 'lien' || (i.ids || (i.debt ? [i.debt] : [])).some((d) => secGroup(S, c).some((k) => k.debts.includes(d)));
export function capCause(S, c, day = null) { // the grounds there are today, all of them on the docket, and what the judge makes of them: now, and, as `odds` for a hearing on some day, allowing for a lien claim that may be settled before it
  const s = c.sale, d0 = s?.d0 ?? S.day, a = pending(c, 'auction')?.day ?? null, face = topClaim(S, c), b = base(S, c), rival = c.bids.some((x) => x.d >= d0 && x.kind === 'cash');
  const suits = (c.challenge?.items || []).filter((i) => i.st === 'filed' && onFirst(S, c, i)), lien = suits.length > 0, haste = a != null && a - d0 < HASTE, frozen = !rival && !pending(c, 'stalk') && face > .9 * b; // nobody can say that no cash will come before the day for the first bid has passed
  const at = (l) => (l || haste || frozen ? clamp(.02 + .42 * l + .16 * haste + .22 * frozen + 1.5 * chalK(c.court.judge), .03, .9) : 0), gone = (i) => (day != null && c.deadlines.some((d) => d.ev === 'lit' && d.arg === i.id && d.day <= day) ? 1 : day != null && !c.ucc?.player && !defends(S, c, i) && c.deadlines.some((d) => d.ev === 'setl' && d.arg === i.id && d.day <= day) ? TALKS : 0), over = suits.reduce((p, i) => p * gone(i), 1);
  return { lien, haste, frozen, odds: lien ? (1 - over) * at(true) + over * at(false) : at(false), amt: sig(clamp(.68 - chalK(c.court.judge), .55, .8) * b, 3), face };
}
// Lenders who are no players bring some money of their own over a limit: what has to be paid in money anyway, and ADD of the business. So a bid of theirs already made comes down to that.
const mostOver = (S, c, amt) => sig(amt + cashDue(S, c) + ADD * base(S, c), 5), heldTo = (S, c, amt) => { for (const r of c.sale.res || []) if (r.by === 'LENDERS') r.max = Math.min(r.max, mostOver(S, c, amt)); };
const reports = (S, c) => { const x = pending(c, 'inv'); return pending(c, 'fileall')?.day ?? (x ? x.day + (c.ucc?.player ? 7 : 1) : null); }; // the day the committee decides what to sue over
const grounds = (g, S) => [g.lien && 'the lien is in dispute', g.haste && 'the sale is hurried', g.frozen && `nobody has bid cash against ${money(g.face)} of debt`].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' and $1');
function limitView(S, c, bid) { // for whoever is about to bid debt: the limit that is, or may come, and what it would ask of him
  const s = c.sale, L = s?.limit; if (!fresh(c)) return null; if (L) return { st: L.st, amt: L.st === 'heard' ? capCause(S, c).amt : L.amt, day: L.day ?? null, odds: L.st === 'heard' ? capCause(S, c, L.day).odds : null, more: Math.max(0, bid - (L.st === 'heard' ? capCause(S, c).amt : L.amt)) };
  const g = capCause(S, c, S.day + MOTION); return s && c.ucc && !s.win && g.odds > 0 && g.amt < g.face && (pending(c, 'auction')?.day ?? 0) - S.day > MOTION ? { st: 'open', amt: g.amt, odds: g.odds, day: null, more: Math.max(0, bid - g.amt), why: grounds(g, S) } : null;
}
export function previewCap(S, caseId, ai = false) { // the committee's motion: {ok, why, odds, limit, face, cause{lien,haste,frozen}, cost (the estate's), hearing, bring, at[{price, cents}] (at the limit, at market value), now (the same at today's high bid), cut (what the lenders' own high bid would come down to), wait {day, last, filed} (a challenge to the lien is not on file yet: when counsel reports, and the last day for the motion), advised}
  const c = live(S, caseId); if (!c) return { ok: false, why: 'No such case.' }; const s = c.sale, L = s?.limit, a = pending(c, 'auction')?.day ?? null, g = capCause(S, c, S.day + MOTION), cost = sig(clamp(.0006 * c.D0, .1, 2), 2), X = closing(S, c), cs = classesOf(X.S, X.c), b = base(S, c); let why = null;
  if (!fresh(c)) why = 'This case was filed before committees took to asking for that.'; else if (!s) why = 'Nothing is being sold, so nobody is bidding debt for it.'; else if (s.win) why = 'The hammer has fallen. The motion has to be heard before the auction.'; else if (!secTop(S, c)) why = 'There is no secured debt to bid.';
  else if (L) why = L.st === 'heard' ? `The motion is on file, and heard on ${fmtDate(S, L.day)}.` : L.st === 'on' ? `The judge has limited the credit bid to ${money(L.amt)}.` : 'The judge has refused it once, and will not hear it again in this sale.';
  else if (!c.ucc) why = 'There is no committee to make the motion.'; else if (!ai && !c.ucc.player) why = 'The committee makes this motion, and you do not sit on it.'; else if (!ai && secHolder(S, c) > .25) why = 'You hold too much of the first lien yourself. The other members decide it, and you leave the room.';
  else if (!(g.odds > 0)) why = 'Section 363(k) wants cause: a lien in dispute, a hurried sale, or a bid that would freeze the auction. There is none here. That the lenders bought cheaply is not cause by itself.'; else if (g.amt >= g.face) why = `The lenders are owed ${money(g.face)}, which is less than any limit this judge would set.`;
  else if (a == null || a - S.day <= MOTION) why = 'It is too late: the motion takes two weeks to be heard, and the auction comes first.';
  const U = cs.filter(unsecured), W = sum(U, (k) => k.claim), last = a == null ? null : a - MOTION - 1, cur = s?.cur, cut = cur?.by === 'LENDERS' && g.amt > 0 && cur.amt > mostOver(S, c, g.amt) * 1.0005 ? mostOver(S, c, g.amt) : 0, report = pending(c, 'inv')?.day ?? null, at1 = (V, by = null) => { const d = dist(X.S, X.c, V, { cs, more: X.more, admin: succFee(c) + .01 * V + (by ? breakFee(S, c, by) : 0) }); return { price: V, cents: W > 0 ? sum(U, (k) => d[k.key]) / W : 0 }; };
  return { ok: !why, why, odds: g.odds, limit: g.amt, face: g.face, cause: { lien: g.lien, haste: g.haste, frozen: g.frozen }, grounds: grounds(g, S), cost, hearing: S.day + MOTION, bring: BRING, press: g.lien && g.odds > 0 ? (PRESS - 1) * sum((c.challenge?.items || []).filter((i) => i.st === 'filed' && onFirst(S, c, i)), (i) => i.merit * i.val) : 0, at: [at1(g.amt), at1(b)], now: cur ? at1(cur.amt, cur.by) : null, cut: cut ? { from: cur.amt, to: cut, cents: at1(cut, cur.by).cents } : null,
    wait: why || g.lien || !(report != null || (c.challenge?.items || []).some((i) => i.st === 'open' && !cantSue(S, c, i) && onFirst(S, c, i))) ? null : { day: report, last, late: report != null && report > last }, advised: !why && g.odds >= .35 && !(s.cur?.kind === 'cash' && s.cur.amt > .9 * b) };
}
function moveCap(S, c) { // on file, and set down for hearing
  const f = previewCap(S, c.id, true), co = S.cos[c.co], own = c.sale.cur?.kind === 'credit' && mine(S, c.sale.cur.by) ? c.sale.cur : null; cash(S, co.id, -f.cost, 'fee'); co.qx.fee += f.cost; c.sale.limit = { st: 'heard', d: S.day, day: f.hearing, amt: f.limit }; at(S, c, MOTION, 'limit', 'Hearing: motion to limit the credit bid'); shut(S, c, 'cap'); requote(S, c);
  const X = closing(S, c), q = own && creditPlan(X.S, { ...X.c, sale: { ...c.sale, limit: { st: 'on', amt: f.limit } } }, own);
  log(S, c, `The committee moves to limit the first lien’s credit bid for cause (section 363(k)): ${f.grounds}.`); if (!c.ucc.player && secHolder(S, c) > .5) letter(S, c, 'caplender', { subj: `The ${c.name} committee wants your credit bid limited`, pause: false, body: `It asks the judge to say how much of your debt may be bid: ${f.grounds}. The hearing is on ${fmtDate(S, f.hearing)}. As things stand we put its chances at ${pct(f.odds, 0)}, and the limit at about ${money(f.limit)}. ${q?.topup > 0 ? `Your bid of ${money(own.amt)} would then need about ${money(q.topup)} in money.` : 'You may bid over a limit, but what is over it has to be money.'} Most of that would come back to you as a first lien lender at the closing; you need to have it that day.` });
}
function considerCap(S, c) { // the committee's counsel looks at it once a week while there is time
  if (!fresh(c) || c.stage !== 'sale' || !c.ucc || c.sale?.limit || c.sale?.win) return; const f = previewCap(S, c.id, true); if (!f.advised) return;
  const rep = f.cause.lien ? null : reports(S, c), a = pending(c, 'auction').day; if (rep != null && rep <= a - MOTION - 1) return; // it can be asked once, and a challenge to the lien on file is the best ground there is: counsel reads the liens first, if there is time
  if (!c.ucc.player || secHolder(S, c) > .25) return moveCap(S, c);
  const l = secTop(S, c), h = l && topHolder(S, l); letter(S, c, 'cap', {
    tag: 'cap', subj: `${c.name}: should the lenders’ credit bid be limited?`,
    body: `The first lien is owed ${money(f.face)} and may bid it all instead of cash${h ? `, led by ${nameOf(S, h)}` : ''}. Section 363(k) lets a court limit that for cause, and there is some: ${f.grounds}.\n\nWe put the motion at ${pct(f.odds, 0)}. The limit would be about ${money(f.limit)}; above it the lenders would have to find money. About ${pct(f.bring, 0)} of the time a limit brings a cash bidder who would have stayed away. ${f.press > .05 ? `And while it hangs over them they would pay about ${money(f.press)} more to settle the claim against their lien. ` : ''}It costs the estate ${money(f.cost)} and is heard on ${fmtDate(S, f.hearing)}, before the auction.${f.cut ? `\n\nThe lenders lead now, at ${money(f.cut.from)}. A limit would bring that bid down to about ${money(f.cut.to)}: the debt they could still bid, and the money they are likely to add. At today’s bid unsecured creditors get about ${cents(f.now.cents)} cents, and at the lower one ${cents(f.cut.cents)}, unless somebody pays more.` : ''}${f.wait?.late ? `\n\nOur investigation of the liens reports on ${fmtDate(S, f.wait.day)}, too late for this motion.` : ''} If you say nothing the committee does nothing.`,
    acts: [{ label: 'Move to limit the credit bid', act: { type: 'ch.cap', case: c.id }, tone: 'good' }, { label: 'Leave it alone', act: { type: 'ch.cap', case: c.id, no: true } }], exp: Math.max(S.day + 1, (pending(c, 'auction')?.day ?? S.day) - MOTION - 1)
  });
}
function ruleCap(S, c) {
  const s = c.sale, L = s?.limit; if (!s || L?.st !== 'heard' || s.win) return; const g = capCause(S, c), yes = g.odds > 0 && g.amt < g.face && chance(S, g.odds), judge = c.court.judge.name, told = c.ucc?.player || secHolder(S, c) > .5;
  if (!yes) { L.st = 'off'; log(S, c, `${judge} declines to limit the credit bid. A secured creditor may ordinarily bid the face of its claim.`); if (told) letter(S, c, null, { pause: false, subj: `${c.name}: no limit on the credit bid`, body: `${judge} found no sufficient cause. The first lien may bid everything it is owed, ${money(g.face)}, and the auction goes on as it was.` }); requote(S, c); return; }
  L.st = 'on'; L.amt = g.amt; L.d = S.day; const most = mostOver(S, c, g.amt), was = s.cur?.by === 'LENDERS' && s.cur.amt > most ? s.cur.amt : 0; heldTo(S, c, g.amt);
  if (was) { s.cur = { ...s.cur, amt: most, d: S.day }; c.bids.push({ ...s.cur }); } const falls = was ? ` The lenders’ own bid comes down with it, from ${money(was)} to ${money(most)}.` : '';
  if (s.res && chance(S, BRING)) comeIn(S, c); const his = s.cur && s.cur.kind === 'credit' && mine(S, s.cur.by), X = closing(S, c), q = his ? creditPlan(X.S, X.c, s.cur) : null; L.hit = !!q?.topup;
  log(S, c, `${judge} limits the first lien’s credit bid to ${money(L.amt)}, for cause: ${grounds(g, S)}. Anything over that has to be money.${falls}`);
  wire(S, c, 'ch11_ruling', {}, { hl: `Court limits lenders’ credit bid for ${c.name}`, body: `${judge} will let the first lien bid ${money(L.amt)} of the ${money(g.face)} it is owed. The committee had said that ${grounds(g, S)}. ${was ? `The lenders’ own bid falls from ${money(was)} to ${money(most)}.` : 'The lenders may add cash, and said they would think about it.'}`, imp: Math.max(1, impOf(c) - 1), tone: 0 });
  if (told) letter(S, c, null, { tag: 'capped', subj: `${c.name}: the credit bid is limited to ${money(L.amt)}`, pause: !!L.hit,
    body: L.hit ? `${judge} has limited what debt may be bid. Your bid of ${money(s.cur.amt)} stands, but about ${money(q.topup)} of it now has to be money at the closing${s.cur.amt - L.amt > q.topup * 1.005 ? `, and up to ${money(s.cur.amt - L.amt)} if more cash reaches the estate before then` : ''}. Of that about ${money(q.back)} comes back to you as a first lien lender. You have ${money(avail(S, s.cur.by))}. You may withdraw it until the auction.` : `${judge} found cause: ${grounds(g, S)}. The first lien may bid ${money(L.amt)} of its debt. ${c.ucc?.player ? `If it wants the company for more, it has to bring money.${falls}` : 'You may bid more than that, and what is over it has to be money.'}`,
    acts: L.hit ? [{ label: 'Let the bid stand', act: { type: 'ch.bid', case: c.id, stand: true }, tone: 'good' }, { label: 'Withdraw it', act: { type: 'ch.bid', case: c.id, withdraw: true }, tone: 'bad' }] : [], exp: L.hit ? pending(c, 'auction')?.day ?? null : null });
  requote(S, c); resale(S, c);
}
function comeIn(S, c) { // a buyer with cash who had not thought it worth his while. What he would pay is not for display, and neither is that he has come
  const s = c.sale, co = S.cos[c.co], v = co.pv && marketEV(S, { ...co, hid: 0 }), b = base(S, c), max = v ? v * (1 + rrange(S, deals.PVP.lo, deals.PVP.hi)) * rrange(S, ...COURT) : b * clamp(1.03 - .07 * (S.mac.cr - 1), .78, 1.06) * rrange(S, .86, 1.06), had = s.res.find((r) => r.by === 'SPN'), name = pick(S, SPONSORS);
  if (had) had.max = Math.max(had.max, max); else s.res.push({ by: 'SPN', name, kind: 'cash', max, debt: .45 });
}

// ---------- chapter 7 ----------
function liquidate(S, c) {
  const co = S.cos[c.co], you = stakeOf(S, c); closeClaims(S, c, 'by the trustee'); sellPort(S, co); c.noRide = true; const L = liquidation(S, co), o = payOut(S, c, L.gross, L.trustee);
  log(S, c, `The trustee distributes ${money(L.gross)}. ${o.rec.filter((r) => r.claim > 0).map((r) => `${r.name}: ${cents(r.rec)}`).join('; ')}.`);
  killCompany(S, co, { kind: 'liquidated', px: o.px }); finish(S, c, 'liquidated', { d: S.day, ev: L.gross, price: L.gross, rec: o.rec, own: [], by: null }, you);
}

// ---------- the clock ----------
function tick(S, c) {
  const co = S.cos[c.co];
  if (!co || co.status !== 'ch11') { c.outcome = 'overtaken'; c.stage = 'closed'; c.d1 = S.day; c.deadlines = []; c.next = null; c.offers = []; c.result = { d: S.day, rec: [], own: [], by: null }; shut(S, c); if (S.flags.ucc) delete S.flags.ucc[c.co]; return; } // somebody else resolved it
  for (let i = 0; i < 8 && !c.outcome; i++) { const x = c.deadlines.find((y) => y.day <= S.day); if (!x) break; c.deadlines.splice(c.deadlines.indexOf(x), 1); EV[x.ev]?.(S, c, x.arg); }
  if (c.outcome) return;
  reprice(S, co); // whatever happened in court this morning is in tonight's price
  if (!c.deadlines.some((x) => ['path', 'plan', 'vote', 'count', 'eff', 'stalk', 'auction', 'close', 'liq'].includes(x.ev))) at(S, c, 5, 'path', 'Status conference');   // no case waits for ever
  if (S.day - c.d0 > 560 && !['confirm', 'sale'].includes(c.stage) && !pending(c, 'liq')) startSale(S, c, 'the court has run out of patience'); if (S.day - c.d0 > 760 && !pending(c, 'liq') && !pending(c, 'close') && c.stage !== 'confirm') toSeven(S, c, 'After nearly three years the court will wait no longer and converts the case to chapter 7.');
  c.next = c.deadlines[0]?.day ?? null;
}
function caseWeekly(S, c) {
  const co = S.cos[c.co], f = feeRun(c, base(S, c)) * 12 / 52; cash(S, co.id, -f, 'fee'); co.qx.fee += f; c.fees += f; co.sent *= .985; revalue(S, c); considerCap(S, c);                                              // the shock wears off slowly
  for (const D of debtsOf(S, co)) if (D.kind === 'DIP' && D.rank >= 10) { const i = D.face * effCpn(S, D) / 52; if (co.cash > i) { cash(S, co.id, -i, 'int'); payHolders(S, D, i); } }    // the core keeps first-ranking DIPs current; junior ones are serviced here
  if (co.cash < minCash(co) * .35 && !['confirm'].includes(c.stage) && !pending(c, 'liq') && !pending(c, 'close') && !pending(c, 'dip')) {
    if (lateDip(S, c, sig(Math.max(minCash(co) * 2 - co.cash, c.need * .4), 3))) return; if (co.cash > -minCash(co) * 3) { if (c.stage !== 'sale') startSale(S, c, 'the money is running out and nobody will lend more'); } else if (!c.sale?.cur) toSeven(S, c, 'The estate cannot pay its own bills and nobody will lend it more. Administrative insolvency ends the case.', 'cash'); // a buyer at the table pays them at the closing
  }
}
const quit = (S, c) => { shut(S, c, 'inv'); for (const i of c.challenge?.items || []) { shut(S, c, 'off' + i.id); delete i.offer; } }; // letters to a member who is no longer one
function guardCommittee(S, c) { // a member who trades has a problem, and the committee has a vacancy
  const f = stakeOf(S, c).face, was = c.ucc.snap; if (was == null || Math.abs(f - was) < .001 * Math.max(1, was)) return; const fine = Math.max(.5, .15 * Math.abs(f - was)); c.ucc.player = false; quit(S, c); c.ucc.members = c.ucc.members.filter((m) => m.id !== 'P'); if (S.flags.ucc) delete S.flags.ucc[c.co];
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
      const px = clamp(asListed(S, co) * .92, .5, 400), q = co.holders.SPN * .35; goPublic(S, co, co.shares * .08, 'SPN', q, px); co.ipoFrom = null; news(S, 'ipo', { co: co.name, t: co.id, amt: money((co.shares * .08 + q) * px), px: fpx(px), ind: IND[co.ind].name.toLowerCase() }, { cos: [co.id], imp: 1 });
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
  const f = previewForbear(S, co.id); if (!f.ok) return no(f.why); const D = S.debts[f.debt]; cash(S, co.id, -f.fee, 'fee'); co.qx.fee += f.fee; payHolders(S, D, f.fee); co.fbDay = S.day; D.cpn += f.bump; shutCo(S, co);
  if (f.st.kind === 'missed') co.dis.until = f.until; else { D.mat = Math.max(D.mat, f.until); D.name = D.name.replace(/\d{4}$/, String(yr(S, D.mat))); if (!defaultState(S, co)) co.dis = null; }
  news(S, 'waiver', { co: co.name, amt: money(D.face) }, { cos: [co.id], imp: 1, facts: { reset: false } }); return ok(`Holders of the ${f.name} agree to wait ${f.months} months for ${money(f.fee)} and another hundred basis points.`, { until: f.until });
}
function fileType(S, co, why) { // companies that see the wall coming negotiate before they file
  const r = rnd(S), m = why !== 'missed', t = r < (m ? .28 : .08) ? 'prepack' : r < (m ? .58 : .34) ? 'prenegotiated' : r < (m ? .74 : .58) ? '363' : 'free-fall'; if (t !== 'prepack' && t !== 'prenegotiated') return t;
  return previewFile(S, co.id, t).ok ? t : 'free-fall';
}
function distressLetter(S, co, st, late) {
  const k = capital(S, co), acts = [{ label: 'Open the liability-management lab', act: { type: 'ch.lab', co: co.id } }], f = previewForbear(S, co.id), pre = previewFile(S, co.id, 'prenegotiated'), need = sig(st.amt * 1.02 + .01, 4);
  if (need > .01 && avail(S, 'P') >= need) acts.push({ label: `Inject ${money(need)} of equity`, act: { type: 'cap.contribute', co: co.id, amt: need }, tone: 'good' });
  if (f.ok) acts.push({ label: `Ask for forbearance: ${money(f.fee)} fee`, act: { type: 'ch.forbear', co: co.id } });
  acts.push({ label: pre.ok ? 'File with a prenegotiated plan' : 'File for chapter 11', act: { type: 'ch.file', co: co.id, kind: pre.ok ? 'prenegotiated' : 'free-fall' }, tone: 'bad' }, { label: !late ? 'Do nothing for now' : st.kind === 'missed' ? 'Do nothing and use the grace period' : 'Do nothing and wait for the creditors', act: { type: 'ch.wait', co: co.id } });
  inbox(S, {
    from: COUNSEL, cos: [co.id], kind: 'distress', co: co.id, subj: late ? `${co.name} is in default` : `${co.name} cannot refinance`,
    body: `${st.kind === 'missed' ? `${co.name} has missed ${st.arr > 0 ? money(st.arr) + ' of interest' : 'payments it could not cover'}.` : late ? `The ${st.name} has matured and ${money(st.face)} was not paid.` : `The ${st.name}, ${money(st.face)}, matures on ${fmtDate(S, S.day + st.left)} and no lender will quote on it.`} The company owes ${money(k.D)} against a business worth ${money(k.EV)}, and has ${money(co.cash)} in the bank.\n\n${late ? st.kind === 'missed' ? `The documents allow thirty days to cure missed interest. After ${fmtDate(S, S.day + GRACE)} creditors will file for us, and we will have no say in which court.` : `Principal has no grace period: the debt is in default today. Unless the holders agree to forbear, expect creditors to organise and file by ${fmtDate(S, S.day + GRACE)}, with no say for us in which court.` : 'There is still time to do this on purpose. A maturity is the one appointment nobody can say they were not told about.'}`,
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
    const co = S.cos[id]; if (!['public', 'private'].includes(co.status) || co.dis || co.sol || co.deal || !(co.h > .15) || root(S, id) === 'P' || lmt.lmtActive?.(S, id) || S.day - (co.relist ?? -999) < 390) continue;
    const v = cover(S, co); if (v < 1 && co.liq < 3.5 && chance(S, .05 + .75 * (1 - v) + (co.liq < 1 ? .10 : 0))) { co.dis = { d: S.day, why: 'filing' }; petition(S, co, { type: fileType(S, co, 'maturity'), why: 'overleveraged' }); }
  }
}
function sweep(S) { // daily pass over companies in distress: cured, waiting, or out of time
  for (const id of [...S.order]) {
    const co = S.cos[id], x = co.dis; if (co.status === 'ch11' || co.status === 'dead') { if (co.sol) delete co.sol; continue; } const wait = co.sol && solDaily(S, co); if (!x || wait || co.status === 'ch11') continue; const st = defaultState(S, co), P = root(S, id) === 'P';
    if (!st) { if (['missed', 'maturity', 'filing'].includes(x.why) || S.day - x.d > 65) co.dis = null; continue; }
    if (st.kind === 'looming') { // a maturity nobody will refinance: the player is warned; other boards, if they are underwater, file before the day rather than on it
      if (P) { if (!x.warned) { x.warned = S.day; distressLetter(S, co, st, false); } }
      else if (st.left < 95 && !lmt.lmtActive?.(S, id) && S.day - x.d > 15 && cover(S, co) < .95 && chance(S, .03)) petition(S, co, { type: fileType(S, co, 'maturity'), why: 'maturity' });
      continue;
    }
    if (st.kind === 'missed' && co.cash >= (x.arr || 0) + minCash(co) * .5) { cure(S, co); continue; } const R = S.debts[st.debt]; if (R?.kind === 'RCF' && co.cash >= R.face + minCash(co) * .5) { reduceDebt(S, R, R.face, 1); removeDebt(S, R); continue; }
    if (x.def == null) { x.def = S.day; if (P) distressLetter(S, co, st, true); else x.file = S.day + (lmt.lmtActive?.(S, id) ? GRACE : st.kind === 'maturity' ? rint(S, 3, 12) : rint(S, 12, GRACE)); }
    if (x.until > S.day || (S.day - x.def < 130 && lmt.lmtActive?.(S, id))) continue;
    if (P) { if (S.day - x.def >= GRACE) { fileCh11(S, co, { type: 'free-fall', by: 'creditors', why: st.kind }); } continue; }
    if (S.day < x.file || (cover(S, co) > 1.15 && forbear(S, co).ok)) continue; petition(S, co, { type: fileType(S, co, x.why), why: st.kind });
  }
}

// ---------- involuntary petitions ----------
// Section 303(b): where there are twelve or more eligible holders, three of them must petition, on at least $21,050
// of unsecured claims between them. A holder with a tenth of the unsecured claims finds two others without trying; a
// smaller one has to ask the largest funds, some of whom enjoy this and some of whom do not. If they decline, the
// petition is dismissed and the petitioner pays the company's costs (303(i)). Venue is 28 U.S.C. 1408's business.
export function previewInvoluntary(S, coId) {
  const co = S.cos[coId], bad = (why) => ({ ok: false, why }); if (!co || co.status === 'dead') return bad('No such company.'); if (co.status === 'ch11') return bad(`${co.name} is already in chapter 11.`); if (root(S, coId) === 'P') return bad('You control it. File a voluntary petition.');
  const st = co.dis && defaultState(S, co), m = {}; let pool = co.otherL || 0, st0 = 0; if (!st || st.kind === 'looming') return bad(`${co.name} is paying its debts as they fall due, which is a complete defence.`);
  for (const D of debtsOf(S, co)) { const w = D.rank < 40 ? clamp(1 - (D.rec ?? 1), 0, 1) : 1; if (D.kind === 'DIP' || w < 1e-6) continue; pool += D.face * w; for (const h in D.holders) { const f = D.holders[h] * w; if (h === 'ST') st0 += f; else { const r = mine(S, h) ? 'P' : h; m[r] = (m[r] || 0) + f; } } } // a secured creditor counts for its deficiency
  const claim = m.P || 0; delete m.P; if (claim < .001) return { ...bad('An involuntary petition needs unsecured claims. You have none.'), claim, pool };
  const busy = !!lmt.lmtActive?.(S, coId), funds = Object.keys(m).filter((k) => S.ents[k]?.kind === 'credit').sort((a, b) => m[b] - m[a]), many = pool - claim - sum(funds, (k) => m[k]) > .5 || st0 > 0, holders = many ? 12 : funds.length + 1, needed = holders < 12 ? 1 : 3, share = claim / pool, solo = needed === 1 || share >= .1;
  const ask = funds.slice(0, 6).map((k) => { const e = S.ents[k]; return { id: k, name: nameOf(S, k), claim: m[k], p: solo ? 1 : clamp((.06 + .6 * (e.lit ?? .3) + .2 * (e.aggr ?? .3) - .15 * (e.coop ?? .5) + .2 * clamp(e.rel || 0, -1, 1)) * (busy ? .5 : 1), .03, .9) }; });
  let p0 = 1, p1 = 0; for (const x of ask) { p1 = p1 * (1 - x.p) + p0 * x.p; p0 *= 1 - x.p; } const odds = solo ? 1 : Math.max(0, 1 - p0 - p1), D = totalDebt(S, co), cost = sig(clamp(.0004 * D, .05, .75), 2), fees = sig(clamp(.0012 * D, .15, 4), 2); let why = null;
  if (S.day - (co.invDay ?? -999) < 65) why = 'Your last petition was dismissed. The other creditors would like a quarter to forget it.'; else if (solo && claim < SIT) why = `The petitioners must hold ${money(SIT)} of unsecured claims. You hold ${money(claim)}.`; else if (!solo && ask.length < 2) why = 'Section 303 wants three petitioners, and there are not two other funds to ask. Ten percent of the unsecured claims would let you find them among the trade.';
  else if (avail(S, 'P') < cost + fees) why = `Filing costs ${money(cost)}, and a petition that fails another ${money(fees)}. You would need both to hand.`;
  return { ok: !why, why, type: 'free-fall', claim, pool, share, holders, needed, solo, odds, ask, cost, fail: { fees, rep: 4 }, default: st.kind, months: TYPES['free-fall'].months, venue: 'The clerk draws the court and the judge. A petitioning creditor does not choose.' };
}
function involuntary(S, co) {
  const f = previewInvoluntary(S, co.id); if (!f.ok) return no(f.why); cash(S, 'P', -f.cost, 'fee'); const yes = f.solo ? f.ask.slice(0, 2) : f.ask.filter((x) => chance(S, x.p));
  if (!f.solo && yes.length < 2) {
    co.invDay = S.day; cash(S, 'P', -f.fail.fees, 'fee'); cash(S, co.id, f.fail.fees, 'other'); S.ents.P.rep = clamp((S.ents.P.rep ?? 50) - f.fail.rep, 0, 100); news(S, 'ch11_dismissed', {}, { hl: `Petition against ${co.name} dismissed`, body: `${S.ents.P.name} tried to force the company into chapter 11 and could not find two more creditors to sign. The court awarded the company its costs.`, cos: [co.id], imp: 1 });
    return ok(`${yes.length ? `Only ${yes[0].name} would sign with you` : 'Nobody would sign with you'}, and section 303 wants three petitioners. The petition is dismissed, with ${money(f.fail.fees)} of the company’s costs charged to you.`, { granted: false });
  }
  const r = fileCh11(S, co, { type: 'free-fall', by: 'creditors', with: [S.ents.P.name, ...yes.slice(0, 2).map((x) => x.name)] }); return r.ok ? { ...r, msg: `${r.msg} ${yes.length ? `${yes.slice(0, 2).map((x) => x.name).join(' and ')} signed with you.` : 'Yours was the only signature the statute needed.'}` } : r;
}

// ---------- a view for the interface ----------
export function chairs(S, c) { const x = stakeOf(S, c), a = []; if (x.owner) a.push('owner'); if (x.face > 0) a.push('creditor'); if (x.dip > 0) a.push('dip'); if (x.committee) a.push('committee'); if (x.bidder) a.push('bidder'); if (x.eq > .0005) a.push('equity'); if (x.short) a.push('short'); return a; }
export function caseView(S, caseId) { // everything a case page shows, computed in one pure call
  const c = caseById(S, caseId); if (!c) return null;
  const co = S.cos[c.co], open = !c.outcome && co?.status === 'ch11', out = {
    id: c.id, co: c.co, name: c.name, type: c.type, typeLabel: TYPES[c.type].label, stage: c.stage, stageLabel: STAGES[c.stage], open, outcome: c.outcome, court: c.court, days: (c.d1 ?? S.day) - c.d0, log: c.log,
    deadlines: c.deadlines.map((x) => ({ day: x.day, label: x.label })), result: c.result, fees: c.fees, law: c.law || 1, chairs: open ? chairs(S, c) : []
  };
  if (!open) return out;
  const cs = classesOf(S, c), v = { market: base(S, c), debtor: viewEV(S, c, 'debtor'), ucc: viewEV(S, c, 'ucc'), court: viewEV(S, c), decided: !!c.valuation?.kc, exchanged: !!c.valuation }, st = stakeOf(S, c), rr = {}, dd = {}, L = outlook(S, co, c, true), o = c.stage === 'sale' ? L : null; // L: what each class of a private company will probably get, his own bid taken at its word. o: the same while it is being sold. What each class will get is then a matter of what the hammer brings, and not of what experts say
  for (const k of ['market', 'debtor', 'ucc', 'court']) { dd[k] = dist(S, c, v[k], { cs }); rr[k] = recs(cs, dd[k]); } const l7 = recs(cs, dist7(S, c, cs));
  return { ...out, valuation: v, liq: liquidation(S, co), ground7: spent(S, c), likely: o && { on: o.on, price: o.price }, fulcrum: o ? cs.find((k) => k.key !== 'DIP' && k.claim > 0 && o.cls[k.key] < .995)?.key || 'EQ' : fulcrumOf(S, c), fulcrumDebtor: fulcrumOf(S, c, v.debtor), fulcrumUcc: fulcrumOf(S, c, v.ucc), pot: c.pot || 0, avoidance: c.av || 0, won: wonSoFar(S, c), stake: st, monthlyFees: feeRun(c, v.market), cash: co.cash,
    classes: cs.map((k) => ({
      key: k.key, n: k.n, name: k.name, rank: k.rank, claim: k.claim, debts: k.debts, rec: k.key === 'EQ' ? null : { market: rr.market[k.key], debtor: rr.debtor[k.key], ucc: rr.ucc[k.key], court: rr.court[k.key], liq: l7[k.key], sale: o && { lo: o.lo[k.key], mid: o.cls[k.key], hi: o.hi[k.key] }, likely: L ? L.cls[k.key] ?? 0 : null, sold: L?.on === 'plan' && c.stage !== 'confirm' ? L.sold[k.key] ?? 0 : null },
      value: dd.market[k.key], yours: k.key === 'EQ' ? st.eq : k.key === 'DIP' ? st.dip : st.claims[k.key] || 0, blocking: k.claim > 0 && (st.claims[k.key] || 0) / k.claim > 1 / 3
    })),
    need: c.need, offers: c.offers.map((o) => ({ ...o, score: dipScore(S, c, o) })), dip: c.dip, ucc: c.ucc, challenge: c.challenge && { deadline: pending(c, 'chal')?.day ?? c.challenge.deadline, items: c.challenge.items.map((i) => ({ ...i, val: valOf(S, c, i) })).filter((i) => i.st !== 'open' || i.val > .01).map(({ p, span, ...i }) => ({ ...i, label: KIND[i.kind], yours: defends(S, c, i), exp: i.merit * i.val, reach: ['open', 'filed'].includes(i.st) ? reach(S, c, i, i.val) : null, until: i.st === 'open' ? lastDay(S, c, i) : null, shut: i.st === 'open' && !!cantSue(S, c, i), late: overtaken(S, c, { ...i, p }) })) }, plans: c.plans, exclusivity: { ...c.excl, odds: exclOdds(S, c) }, sale: c.sale && { stalk: c.sale.stalk, fee: c.sale.fee, exp: !!c.sale.exp, walked: c.sale.walked || null, limit: limitView(S, c, 0), cur: c.sale.cur, win: c.sale.win, round: c.sale.round, min: floorBid(S, c) }, bids: c.bids, votes: c.votes, fails: c.fails };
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
  const c = live(S, caseId); if (!c) return { ok: false, why: 'No such case.' }; to = String(to); const x = stakeOf(S, c), co = S.cos[c.co], cs = classesOf(S, c), d7 = dist7(S, c, cs), r = recs(cs, d7); let why = null, odds = 1, cost = 0;
  if (!['7', '363', 'plan'].includes(to)) why = 'A case can become a plan, a 363 sale or a chapter 7.'; else if (c.stage === 'confirm') why = 'A plan is confirmed. The moment has passed.';
  else if (pending(c, 'liq')) why = 'The case is already on its way to chapter 7.'; else if (to === '363' && c.stage === 'sale') why = 'There is a sale process already.';
  else if (to === 'plan' && !x.owner) why = 'Only the debtor can choose that. Creditors file plans.'; else if (to === 'plan' && c.sale?.cur) why = 'There is a bid on the table. The buyer has rights and a lawyer.';
  if (!why && !x.owner) {
    cost = sig(clamp(.001 * c.D0, .1, 5), 2); const late = c.dip && S.day > c.dip.mile && x.dip > 0;
    odds = clamp((to === '363' ? .22 : .10) + (S.day - c.d0) / 1300 + c.fails * .2 + (estEbitda(co) <= 0 ? .25 : 0) + (co.cash < minCash(co) ? .15 : 0) + (late ? .5 : 0) + Math.min(.15, x.face / Math.max(c.D0, 1) * .4), .03, .95);
    if (x.face + x.dip < .05 * c.D0) why = 'The court hears motions from creditors with something at stake. Five percent of the debt would do.'; else if (to === '7' && !spent(S, c)) { why = `Section 1112(b) wants cause, and there is none: ${c.name} makes money before interest and is worth ${money(base(S, c))} alive against ${money(liquidation(S, co).net)} in pieces.`; odds = 0; }
    else if (S.day - (c.tries.conv ?? -99) < 45) why = 'You asked recently. The answer has not aged.'; else if (avail(S, 'P') < cost) why = `The motion costs ${money(cost)}.`;
  }
  return { ok: !why, why, to, odds, cost, ground: to === '7' ? spent(S, c) : null, liq: liquidation(S, co), equity: d7.EQ, classes: cs.filter((k) => k.claim > 0).map((k) => ({ key: k.key, name: k.name, claim: k.claim, rec: r[k.key] })) };
}
const discount = (r, q, have) => clamp(r * (.62 + .22 * q / Math.max(have, 1e-6)), .015, .97); // what a supplier takes for his claim: less than it should fetch, and least when only a few of them are selling
export function tradeClaims(S, co, amt) { // the same before there is a case, when a company cannot pay and its suppliers have noticed: {px, rec, have}. Pure
  if (co.pv) { const o = outlook(S, co), have = .6 * (co.otherL || 0); return { px: claimPx(o, Math.min(amt, have), have), rec: o.cls.GUC || 0, sold: o.sold.GUC || 0, have }; }
  const c = blankCase(S, co, 'free-fall'), cs = classesOf(S, c), k = cs.find((x) => x.key === 'GUC'), have = (k?.other || 0) * .6, rec = recs(cs, dist(S, c, base(S, c), { cs })).GUC || 0; return { px: discount(rec, Math.min(amt, have), have), rec, have };
}
const asks = (S, c) => { const co = S.cos[c.co], o = outlook(S, co, c), s = c.sale; if (!o || !s || !(s.cur && mine(S, s.cur.by) || s.win && mine(S, s.win.by))) return o; const z = outlook(S, co, c, true); return z.pay.GUC > o.pay.GUC ? z : o; }; // suppliers can read the docket. When the high bid is his own they ask for what it would pay them, though nobody else would give him that for the claim
export function previewClaims(S, caseId, amt) { // trade creditors sell for cash now; Rule 3001(e) covers the paperwork
  const c = live(S, caseId); if (!c) return { ok: false, why: 'No such case.' }; const cs = classesOf(S, c), k = cs.find((x) => x.key === 'GUC'), o = asks(S, c), r = (o ? o.cls : recs(cs, dist(S, c, base(S, c), { cs }))).GUC || 0, have = (k?.other || 0) * .6;
  amt = amt ?? sig(have * .5, 3); if (!fin(amt) || amt <= 0) return { ok: false, why: 'Buy how much?' };
  const q = Math.min(amt, have), px = o ? claimPx(o, q, have) : discount(r, q, have), cost = q * px; let why = null; if (have < .01) why = 'The trade creditors have nothing left to sell.';
  else if (['confirm'].includes(c.stage)) why = 'The record date has passed.'; else if (c.ucc?.player) why = 'You sit on the committee. You may not buy claims from the people you represent.';
  else if (cost > avail(S, 'P')) why = `You would need ${money(cost)}.`;
  return { ok: !why, why, amt: q, px, cost, available: have, rec: r, sold: o && o.on === 'plan' ? o.sold.GUC || 0 : null, on: o?.on || null, price: o?.price ?? null, days: o ? Math.round(o.T * 260) : null, share: q / Math.max(k?.claim || 0, 1e-6) };
}
export function previewSettle(S, caseId, item, amt = null) { // odds: that the other side signs at that figure. approval: that the judge then does
  const c = live(S, caseId), i = c?.challenge?.items.find((x) => x.id === item); if (!i) return { ok: false, why: 'No such claim.' }; const def = defends(S, c, i), side = def ? 'defendant' : 'committee', com = !!c.ucc?.player, fair = fairOf(S, c, i), val = valOf(S, c, i), ask = sig(at80(i, side) * fair, 3); let why = null;
  if (i.st === 'agreed') why = `That one is signed at ${money(i.deal.amt)} and waits for the judge.`; else if (!['open', 'filed'].includes(i.st)) why = 'That claim is resolved.'; else if (!def && !com) why = 'You are neither the defendant nor the committee.'; else if (amt != null && (!fin(amt) || amt < 0)) why = 'That is not an offer.';
  else if (i.st === 'open' && !(val > .01)) why = 'At today’s value there is nothing to settle.'; else if (i.tried != null && S.day - i.tried < 5) why = 'They have your last number. Give them a week with it.';
  const x = fin(amt) ? amt : ask, off = i.offer && i.offer.exp >= S.day ? i.offer : null, met = !!off && side === 'committee' && x > 0 && x <= off.amt * (1 + 1e-9), poor = !def && i.def && entity(S, i.def) && avail(S, i.def) < x;
  if (!why && x > 0 && poor) why = `${i.defName} does not have ${money(x)}.`; if (!why && x > 0 && def && i.def && avail(S, i.def) < x) why = `${nameOf(S, i.def)} does not have ${money(x)}.`;
  return { ok: !why, why, item: i.id, side, val, merit: i.merit, exp: i.merit * val, amt: x, ask, offer: off, odds: met ? 1 : talkOdds(i, x / fair, side), approval: blessing(S, c, i, x), hearing: S.day + NOTICE, cash: carved(S, i) ? 'collateral' : 'defendant', reach: reach(S, c, i, x) };
}
export function previewExpert(S, caseId, side, spend) {
  const c = live(S, caseId); if (!c) return { ok: false, why: 'No such case.' }; const sg = side === 'low' ? -1 : 1, unit = .0015 * c.D0 + .2; spend = spend ?? sig(unit, 2);
  if (!fin(spend) || spend <= 0) return { ok: false, why: 'Experts expect to be paid.' };
  const d = sg * .16 * (1 - Math.exp(-spend / unit)) * Math.max(0, 1 - Math.abs(c.tilt || 0) / .25), t = { ...c, tilt: clamp((c.tilt || 0) + d, -.25, .25) }; let why = null;
  if (c.valuation?.kc) why = 'The court has already found a value. It does not take returns.'; else if (!stakeOf(S, c).any) why = 'You have no standing in this case.';
  else if (['confirm', 'sale'].includes(c.stage)) why = 'There is no valuation trial left to win.'; else if (avail(S, 'P') < spend) why = 'You cannot afford the expert.'; const b = base(S, c);
  return { ok: !why, why, spend, side: sg < 0 ? 'low' : 'high', tilt: t.tilt, before: b * courtK(S, c), after: b * courtK(S, t), fulcrumBefore: fulcrumOf(S, c, b * courtK(S, c)), fulcrumAfter: fulcrumOf(S, c, b * courtK(S, t)) };
}

// ---------- decisions ----------
const need = (S, a) => live(S, a.case);
const GONE = () => no('That case is closed, or never was.');
const actions = {
  'ch.lab': { run: (S, a) => (S.cos[a.co] ? ok('Counsel has the credit agreement open at the definitions.', { nav: { view: 'lmt', co: a.co } }) : no('No such company.')) },
  'ch.wait': { run(S, a) { const co = S.cos[a.co]; if (!co || co.ctrl !== 'P') return no('You do not control that company.'); if (!co.dis) return no(`${co.name} is not in default. There is nothing to wait for.`); return ok(co.dis.def == null ? 'Noted. The maturity date has not been told.' : defaultState(S, co)?.kind === 'maturity' ? `There is no grace period on principal. Creditors should be organised by ${fmtDate(S, co.dis.def + GRACE)}, and will file then.` : `The grace period runs to ${fmtDate(S, co.dis.def + GRACE)}. The creditors have it in their diaries too.`); } },
  'ch.forbear': { run(S, a) { const co = S.cos[a.co]; if (!co || co.ctrl !== 'P') return no('You do not control that company.'); return forbear(S, co); } },
  'ch.file': { run(S, a) { // debtor's petition (a prepack polls its creditors first), or an involuntary one by a creditor of a company in default
    const co = S.cos[a.co]; if (!co || co.status === 'dead') return no('No such company.'); if (co.status === 'ch11') return no(`${co.name} is already in chapter 11.`); const type = String(a.kind ?? a.mode ?? 'free-fall');
    if (a.city && !JUDGES.some((j) => j.city === a.city)) return no('There is no bankruptcy court of note there.');
    if (co.ctrl !== 'P') return involuntary(S, co); if (a.drop) { if (!co.sol) return no('There is no solicitation to drop.'); delete co.sol; for (const m of S.inbox) if (['sol', 'solres'].includes(m.tag) && m.co === co.id && !m.done) m.done = true; return ok('Nothing is filed. The ballots go in a drawer.'); }
    const f = previewFile(S, co.id, type, a.plan); if (!f.ok) return no(f.why); if (type !== 'prepack') return fileCh11(S, co, { type, city: a.city });
    if (co.sol) return fileCh11(S, co, { type, city: a.city || co.sol.city, sealed: co.sol.res }); const n = a.plan ? normPlan(S, blankCase(S, co, type), a.plan) : {}; if (n.err) return no(n.err); return solicit(S, co, { city: a.city, plan: n.plan });
  } },
  'ch.dip': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); if (c.dip || !pending(c, 'dip')) return no('The DIP hearing has been and gone.');
    if (a.pick != null) {
      if (c.owner !== 'P') return no('Only the debtor chooses its lender.'); const o = c.offers.find((x) => x.id === a.pick); if (!o) return no('That offer is not on the table.'); c.pick = o.id; shut(S, c, 'dip'); return ok(`${o.name} it is, subject to the judge: ${money(o.amt)} at S+${Math.round(o.spread * 1e4)}.`);
    }
    const f = previewDip(S, c.id, a); if (!f.ok) return no(f.why); c.offers = c.offers.filter((x) => x.by !== a.as); const id = 'p' + (c.offerN = (c.offerN || 0) + 1); c.offers.push({ id, ...f.terms, contested: !f.consent }); if (c.owner === 'P') c.pick = id; // contested: the debtor adds up a priming fight the same way at the hearing as in the preview
    log(S, c, `${nameOf(S, a.as)} offers a DIP of ${money(f.terms.amt)}.`);
    return ok(f.wins || c.owner === 'P' ? `Your offer of ${money(f.terms.amt)} leads. The hearing is on ${fmtDate(S, pending(c, 'dip').day)}.` : `Your offer is on file, but a rival’s is cheaper all in. The debtor has a duty to notice.`, { offer: id, notes: f.notes });
  } },
  'ch.extend': { run(S, a) {
    const c = need(S, a); if (!c?.dip) return GONE(); if (!Object.keys(c.dip.lenders).some((k) => mine(S, k))) return no('It is not your milestone.');
    if (S.day < c.dip.mile || ['sale', 'confirm', 'vote', 'hearing', 'plan'].includes(c.stage)) return no('There is no milestone default to enforce.'); if (!pending(c, 'mile2')) return no('You have already dealt with that default.');
    shut(S, c, 'mile'); strike(c, 'mile2');
    if (a.yes) { const f = c.dip.amt * .01; feeToDip(S, c, f); c.dip.mile = S.day + 65; at(S, c, 65, 'mile', 'DIP milestone: plan or sale motion on file'); return ok(`Extended by three months for ${money(f)}.`); } startSale(S, c, 'the DIP lender enforced its milestone'); return ok(`${c.name} goes to auction.`);
  } },
  'ch.committee': { run(S, a) {
    const c = need(S, a); if (!c?.ucc) return c ? no('No committee has been appointed.') : GONE(); shut(S, c, 'ucc');
    if (!a.join) {
      if (c.ucc.player) { c.ucc.player = false; quit(S, c); c.ucc.members = c.ucc.members.filter((m) => m.id !== 'P'); if (S.flags.ucc) delete S.flags.ucc[c.co]; return ok('You have resigned. The information you learned did not resign with you; mind how you trade.'); } c.ucc.invited = false; return ok('Declined. You remain free to trade.');
    }
    if (c.ucc.player) return no('You are already serving.'); if (!c.ucc.invited) return no('The seat was not offered, or has been filled.'); c.ucc.player = true;
    c.ucc.members.unshift({ id: 'P', name: S.ents.P.name, claim: stakeOf(S, c).face, kind: 'fund' }); snapHold(S, c); (S.flags.ucc ||= {})[c.co] = c.id; log(S, c, `${S.ents.P.name} joins the committee.`);
    return ok(`You are on the committee. Until you leave it, you may not trade ${c.name} debt.`);
  } },
  'ch.challenge': { run(S, a) {
    const c = need(S, a); if (!c?.challenge) return c ? no('There is no committee, so there is no committee investigation.') : GONE(); if (!c.ucc?.player) return no('Those claims belong to the estate. The debtor has agreed not to bring them, so it falls to the committee to ask the court for standing. Join it.');
    const i = c.challenge.items.find((x) => x.id === a.item); if (!i) return no('No such claim.'); const why = cantSue(S, c, i); if (why) return no(why); if (!a.drop && !(claimValue(S, c, i) > .01)) return no('At today’s value a win would bring unsecured creditors nothing. The lenders in front of them would collect it.');
    if (a.drop && defends(S, c, i)) return no('You are on the other side of that one. The rest of the committee decides it, and you leave the room.'); if (a.drop) { i.held = true; settled(S, c); return ok('The committee will leave that one alone.'); } fileItem(S, c, i); settled(S, c); return ok(`Complaint filed: ${i.title}. The estate is paying ${money(i.cost)} for it.`);
  } },
  'ch.settle': { run(S, a) { // for the committee or for the defendant. Both signatures first, and then the judge's
    const c = need(S, a); if (!c) return GONE(); const f = previewSettle(S, c.id, a.item, a.amt), i = c.challenge?.items.find((x) => x.id === a.item), def = f.side === 'defendant';
    if (i && a.amt === 0 && ['open', 'filed'].includes(i.st) && (def || c.ucc?.player && i.offer)) { shut(S, c, (def ? 'def' : 'off') + i.id); delete i.offer; const tr = c.deadlines.find((x) => x.ev === 'lit' && x.arg === i.id); return ok(`${def ? 'We go to trial' : 'Refused. The committee will try it'}${tr ? `, on ${fmtDate(S, tr.day)}` : ''}. Counsel has cleared a wall of her office.`); }
    if (!f.ok) return no(f.why); if (!(f.amt > 0)) return no('A settlement for nothing is a dismissal.');
    if (!(f.odds > 0)) return no(def ? `The committee will not take ${money(f.amt)}. They might at ${money(f.ask)}.` : `The defendants would not pay ${money(f.amt)}. They might pay ${money(f.ask)}.`, { ask: f.ask });
    const x = f.amt / fairOf(S, c, i), L = limitOf(c, i, f.side), h = harder(f.side), yes = f.odds >= 1 || (def ? x >= L : x <= L); shut(S, c, 'off' + i.id); delete i.offer;
    if (!yes) { i.tried = S.day; i.no = (i.no || 0) + 1; i.span = (def ? [Math.max(spanOf(i)[0], x), spanOf(i)[1]] : [spanOf(i)[0], Math.min(spanOf(i)[1], x)]).map((z) => z * h); return ok(`${def ? `The committee will not take ${money(f.amt)}.` : `The defendants decline ${money(f.amt)}${f.offer ? ' and withdraw their own offer' : ''}.`} Counsel suggests a week, and then about ${money(sig(at80(i, f.side) * fairOf(S, c, i), 3))}.`, { agreed: false, ask: sig(at80(i, f.side) * fairOf(S, c, i), 3) }); }
    agreeItem(S, c, i, f.amt); return ok(`Signed at ${money(f.amt)}. ${c.court.judge.name} hears the motion to approve it on ${fmtDate(S, S.day + NOTICE)}.`, { agreed: true, hearing: S.day + NOTICE });
  } },
  'ch.expert': { run(S, a) { const c = need(S, a); if (!c) return GONE(); const f = previewExpert(S, c.id, a.side, a.spend); if (!f.ok) return no(f.why); cash(S, 'P', -f.spend, 'fee'); c.tilt = f.tilt; log(S, c, `${S.ents.P.name} files an expert report arguing for a ${f.side === 'low' ? 'lower' : 'higher'} valuation.`); return ok(`The report runs to 190 pages and moves the likely finding from ${money(f.before)} to ${money(f.after)}.`); } },
  'ch.claims': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); const f = previewClaims(S, c.id, a.amt); if (!f.ok) return no(f.why); const co = S.cos[c.co]; let D = debtsOf(S, co).find((d) => d.tc && !d.stub && d.holders.P); co.otherL -= f.amt; // bought claims become a tranche so that they can vote, trade and be paid
    if (D) { D.face += f.amt; D.holders.ST = (D.holders.ST || 0) + f.amt; moveDebt(S, 'ST', 'P', D, f.amt, f.px); } else D = addDebt(S, co, { kind: 'NOTE', name: 'Assigned Trade Claims', rank: 40, face: f.amt, commit: f.amt, fix: true, cpn: 0, mat: S.day + 1300, tc: true, holders: { P: f.amt }, px: f.px, docs: {} });
    cash(S, 'P', -f.cost, 'trade'); return ok(`Bought ${money(f.amt)} of trade claims at ${cents(f.px)}. ${f.amt > 5 ? 'Forty vendors' : 'A few vendors'} have been paid something, which is more than they expected.`, { debt: D.id });
  } },
  'ch.plan': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); if (['sale', 'confirm'].includes(c.stage)) return no(c.stage === 'sale' ? 'The company is being sold. A plan can divide the proceeds, but the waterfall does that already.' : 'A plan has been confirmed.'); if (pending(c, 'liq')) return no('The case is being converted.');
    if ((c.tries.plans || 0) >= 5) return no('The judge has read five of your drafts and has asked for a rest.'); const own = c.owner === 'P', x = stakeOf(S, c);
    if (!own && !c.excl.ended) return no(`The debtor has the exclusive right to propose a plan until ${fmtDate(S, c.excl.end)}. You may move to end it.`);
    if (!own && x.face < .01 * c.D0) return no('A plan proponent needs a claim, not just a view.');
    const f = draftPlan(S, c, { plan: a.plan, template: a.template }); if (!f.ok) return no(f.why);
    if (f.plan.nv && mine(S, f.plan.nv.by) && avail(S, f.plan.nv.by) < f.plan.nv.amt) return no(`The plan has you contributing ${money(f.plan.nv.amt)}. You have ${money(avail(S, f.plan.nv.by))}.`);
    c.tries.plans = (c.tries.plans || 0) + 1; const early = c.stage === 'first' || S.day - c.d0 < 25;
    if (own && early) { c.draft = f.plan; c.want = 'plan'; shut(S, c, 'path'); at(S, c, Math.max(2, 26 - (S.day - c.d0)), 'plan', 'Plan and disclosure statement due'); return ok('Drafted. It will be filed once the first-day dust settles.'); } valueTrial(S, c);
    shut(S, c, 'path'); strike(c, 'path', 'plan'); if (own) c.want = 'plan'; filePlan(S, c, f.plan, own ? 'debtor' : 'P', a.as);
    return ok(`Plan ${f.plan.id} is on file. ${f.conforms ? 'Counsel will conform it to current value before the ballots go out.' : 'It goes to a vote as you drew it, whatever happens to the value in between.'}`, { plan: f.plan.id, conforms: f.conforms });
  } },
  'ch.vote': { run(S, a) {
    const c = need(S, a) || (a.case == null || String(a.case).startsWith('pre:') ? caseById(S, a.case ?? a.plan) : null); if (!c || c.outcome) return GONE(); if (c.stage === 'hearing') return no('The votes were counted before the petition. That is what makes it a prepack.'); if (c.stage !== 'vote') return no('No ballots are out.'); const p = a.plan ? c.plans.find((x) => x.id === a.plan) : c.plans[0]; if (!p) return no('No such plan.');
    const x = stakeOf(S, c), cs = classesOf(S, c), can = votable(S, c, filled(p, cs)).map((v) => v.key); if (a.cls && !(a.cls === 'EQ' ? x.eq > 1e-4 : x.claims[a.cls])) return no('You hold nothing in that class.');
    const l = can.filter((k) => !a.cls || k === a.cls); if (!l.length) return no(a.cls === 'EQ' ? 'The plan gives the old shares nothing, so the law counts them as rejecting it. There is no ballot to cast.' : 'Your class is unimpaired and presumed to be delighted.');
    const v = ((c.votes ||= {})[p.id] ||= {}); for (const k of l) v[k] = !!a.yes; settled(S, c); return ok(`Ballot cast: ${a.yes ? 'accept' : 'reject'} ${c.pre ? 'the prepackaged plan' : `plan ${p.id}`}, ${l.map((k) => (k === 'EQ' ? 'the old shares' : cs.find((q) => q.key === k).name.toLowerCase())).join(' and ')}.`);
  } },
  'ch.rights': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); const p = c.plans.find((x) => x.rights) || (c.plan?.rights ? c.plan : null); if (!p) return no('No rights offering is on file.');
    const k = classesOf(S, c).find((q) => q.key === p.rights.to), f = (stakeOf(S, c).claims[p.rights.to] || 0) / (k?.claim || 1), amt = f * p.rights.amt; if (!(f > 0)) return no('The rights belong to another class.');
    if (a.yes === false) { c.rightsYes = false; settled(S, c); return ok('Declined. The backstop party thanks you.'); } if (avail(S, 'P') < amt) return no(`Your share is ${money(amt)}. You have ${money(avail(S, 'P'))}.`);
    c.rightsYes = true; settled(S, c); return ok(`You will take up ${money(amt)} of new shares at a ${pct(p.rights.disc, 0)} discount to plan value.`);
  } },
  'ch.bid': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); if (a.pass) { shut(S, c, 'bid'); return ok('Paddle down. There will be other companies.'); } if (a.stand) { shut(S, c, 'capped'); return ok('It stands. Have the money ready.'); }
    if (a.withdraw) { // only for a bid of debt that a limit has caught since it was made
      const s = c.sale; if (!(s?.limit?.hit && s.cur && mine(S, s.cur.by) && s.cur.kind === 'credit' && !s.win)) return no('A bid once made stands. Only a credit bid that the court has since limited may be withdrawn, and only before the auction.');
      const was = s.cur; c.bids = c.bids.filter((b) => !(byHim(S, b, was.by) && b.d >= s.d0)); s.cur = c.bids.filter((b) => b.d >= s.d0 && !mine(S, b.by)).at(-1) || null; if (s.cur) s.cur = { ...s.cur }; if (s.stalk && mine(S, s.stalk.by)) { s.stalk = null; s.fee = 0; } s.limit.hit = false; delete s.rival; shut(S, c, 'capped'); log(S, c, `${was.name} withdraws its credit bid of ${money(was.amt)}.`); resale(S, c); return ok('Withdrawn. You may bid again before the auction, like anybody else.');
    } const f = previewBid(S, c.id, a); if (!f.ok) return no(f.why); const you = a.as;
    if (c.stage !== 'sale') { startSale(S, c, `${nameOf(S, you)} made an offer the board could not ignore`); c.sale.by = you; } const s = c.sale;
    if (s.cur && !mine(S, s.cur.by)) s.rival = s.cur.amt; s.cur = { by: you, name: nameOf(S, you), amt: f.amt, kind: f.kind, debt: f.loan / f.amt, d: S.day }; s.last = { as: you, kind: f.kind, debt: f.loan / f.amt }; if (s.limit) s.limit.hit = false; /* made with the limit in view, it stands */ c.bids.push({ ...s.cur }); shut(S, c, 'bid');
    wire(S, c, 'ch11_bid', { who: s.cur.name, amt: money(f.amt) }, { facts: { stalk: false, fee: false, credit: f.kind === 'credit' } }); log(S, c, `${s.cur.name} bids ${money(f.amt)}${f.kind === 'credit' ? ' of its own debt' : ''}.`);
    return ok(`Bid entered: ${money(f.amt)}${f.kind === 'credit' ? ', in debt rather than dollars' : ''}. The auction is on ${fmtDate(S, pending(c, 'auction').day)}.`);
  } },
  'ch.cap': { run(S, a) { // the committee's motion under section 363(k)
    const c = need(S, a); if (!c) return GONE(); if (a.no) { shut(S, c, 'cap'); return ok('The lenders may bid what they are owed.'); } const f = previewCap(S, c.id); if (!f.ok) return no(f.why); moveCap(S, c); return ok(`The motion is on file. ${c.court.judge.name} hears it on ${fmtDate(S, f.hearing)}.`, { hearing: f.hearing });
  } },
  'ch.exclusivity': { run(S, a) { const c = need(S, a); if (!c) return GONE(); const f = previewExclusivity(S, c.id); if (!f.ok) return no(f.why); cash(S, 'P', -f.cost, 'fee'); c.tries.excl = S.day; if (chance(S, f.odds)) { endExclusivity(S, c, 'The court found cause.'); return ok('Exclusivity is terminated. You may file a plan of your own.'); } log(S, c, 'Motion to terminate exclusivity denied.'); return ok('Denied. The debtor keeps its monopoly on optimism for now.', { granted: false }); } },
  'ch.convert': { run(S, a) {
    const c = need(S, a); if (!c) return GONE(); const f = previewConvert(S, c.id, a.to); if (!f.ok) return no(f.why); shut(S, c, 'path');
    if (f.cost) { cash(S, 'P', -f.cost, 'fee'); c.tries.conv = S.day; if (!chance(S, f.odds)) { log(S, c, `Motion to ${f.to === '7' ? 'convert to chapter 7' : 'compel a sale'} denied.`); return ok('Motion denied. The judge would like the parties to keep talking.', { granted: false }); } }
    if (f.to === '363') {
      c.want = '363'; startSale(S, c, f.cost ? 'a creditor asked and the court agreed' : 'the owner chose a sale'); return ok('A sale process is under way.');
    } if (f.to === '7') { toSeven(S, c, f.cost ? `The case is converted to chapter 7 on a creditor’s motion. ${f.ground}.` : 'The debtor converts its case to chapter 7.', f.cost ? 'motion' : 'debtor'); return ok(`${c.name} will be liquidated. A trustee has been given the keys.`); }
    c.want = 'plan';
    if (c.stage === 'sale') { c.stage = 'case'; c.sale = null; strike(c, 'stalk', 'auction', 'close', 'limit'); shut(S, c, 'bid'); shut(S, c, 'cap'); } if (!['plan', 'vote', 'hearing'].includes(c.stage)) { strike(c, 'path'); at(S, c, Math.max(2, 26 - (S.day - c.d0)), 'plan', 'Plan and disclosure statement due'); } return ok('We are drafting. It will be long.');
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
