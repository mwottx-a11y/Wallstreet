// Running a company you control: policy, payouts, financing, chief executives, and the sale, spin-off,
// flotation, folding and burial of businesses.
//
// Every decision has a pure preview built the same way: copy the company and its debts into an overlay,
// make the change there, and measure both versions with the engine's own valuation functions. Nothing in
// a preview draws S.rng or writes to S. Actions call their preview first and refuse whatever it refuses.
import { IND, CMD } from '../data/industries.js';
import { CEO_TRAITS, FIRST, LAST } from '../data/people.js';
import { HOUSES } from '../data/private.js';
import { rnd, rndn, rrange, rint, chance, pick, pickW, clamp, sig, sum, mkRng, money, pct, mult, cents, shs, px as fpx, qtrIdx, fmtDate, fmtMY, DAYS_YR, DAYS_QTR } from './util.js';
import { H } from './hooks.js';
import { income, paidTo, ent, realize } from './ledger.js';
import { news, inbox } from './news.js';
import { cash, moveShares, transferShares, issueShares, retireShares, cashOutEquity, publicFloat, pos, root, refreshControl, addDebt, moveDebt, reduceDebt, drawDebt, removeDebt, payHolders, debtsOf, totalDebt, nameOf, uid, accrued, owedBy, payOwed, noteInsider } from './ledger.js';
import { segEV, segMult, coRev, trueEbitda, hqCost, capital, equityValue, hazard, repriceDebt, shadowNotch, RATINGS, isIG, debtPx, portMV, RANK, rankName, EASE, tide, push, soak, weather, segsSeen, asSeen, estEbitda, spendOn, heal } from './valuation.js';
import { TAX, GROW, OUTLOOK, OVERHEAD, fatOf, fatNorm, fatStep, mixFat, borne, listingBill, relist, cutBill, drift, runMargin, runGrowth, quoteDebt, issueDebt, callCost, effCpn, minCash, cashYield, fcfRun, refreshLiquidity, distress, balloting, payDividend, hasPaid, buyback, onOffer, seo, heard, declare } from './company.js';
import { done, sway, dealt, placing, hedged, soldBack, takeBack, unknocked, perShare, OFFER, BACK } from './sway.js';
import { PTAX, TAPE, buyingPower, tradeGov, ownBid, lean as pressed } from './market.js';
import { SCAR } from './macro.js';
import { note, owes, pooled, segBook, sellSegment, killCompany, absorb, spinOff, distributeSpin, settleNew, goPublic, newTicker, mergeSame, putIn, owedLater } from './corp.js';
import { makeCompany, newSeg, genDocs, assignLenders, depLife } from './state.js';
import * as L from './legal.js';
import * as LMT from './lmt.js';
import * as EV from './events.js';
import { unsigned } from './inside.js';
import { pactRights } from './deals.js';
import * as HG from './haggle.js';
import { bump } from './career.js';
import { fresh, dealing, answer, drained, selfDeal, selfDealRisk } from './group.js';
export { selfDeal, selfDealRisk };

// ---------- small tools ----------
const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
const C = (S, x) => { const id = typeof x === 'string' ? x : x?.id; return has(S.cos, id) ? S.cos[id] : null; };
const good = (x) => typeof x === 'number' && isFinite(x) && x > 0;
const no = (why) => ({ ok: false, why, msg: why, warn: [] });
const lead = (co) => [...co.segs].sort((a, b) => b.rev - a.rev)[0];
const clean = (s, dflt) => { const t = typeof s === 'string' ? s.replace(/[^\p{L}\p{N} .,&'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40) : ''; return t.length > 1 ? t : dflt; };
// What a division is called once it has to order its own stationery.
function childName(S, co, seg) {
  const b = seg.name.replace(/ (division|group|unit)$/i, ''), n = b === IND[seg.ind].name || !b.includes(' ') ? `${co.name.split(' ')[0]} ${b}` : b; return Object.values(S.cos).some((c) => c.name === n) ? `${n} Holdings` : n;
}
const list = (S, k) => (S.flags[k] ||= []);
const wire = (S, key, hl, body, cos, imp) => news(S, key, {}, { hl, body, cos, imp });
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const bigness = (S, co) => (co.px * co.shares > 15000 ? 2 : co.px * co.shares > 1500 ? 1 : 0);

// A company of his that has signed to pay for another in its own shares has promised the other side's holders to be, at the closing, what it was at the signing.
const promised = (S, co, what) => { const d = S.deals.find((x) => x.gv && x.stock && x.by === co.id && (x.signed || !x.announced && what === 'buy')); return !d ? null : d.signed ? `${co.name} has signed to pay the holders of ${nameOf(S, d.tgt)} in its shares. Until that closes it may not ${what === 'buy' ? 'buy its own shares' : 'hand a division to its holders'}.` : `${co.name} has written to ${nameOf(S, d.tgt)} about a merger, and nobody has been told. Until that is announced or dropped it may not buy its own shares.`; };

// Why a company cannot be operated on at all, if it cannot.
function shut(S, co, { deal = false, lmt = false } = {}) {
  if (!co) return 'No such company.';
  if (co.status === 'dead') return `${co.name} no longer exists. The website is still up.`;
  if (co.status === 'ch11') return `${co.name} is in chapter 11. The court approves the cheques now.`;
  if (deal && co.deal) return `${co.name} is the subject of a pending deal. Its structure is frozen until that is settled.`;
  if (lmt && LMT.lmtActive?.(S, co.id)) return `${co.name} has a liability-management transaction in progress. One restructuring at a time.`;
  return null;
}
// The company named by the action, if whoever is acting controls it.
function seat(S, a, opts) {
  const co = C(S, a.co ?? a.as), err = shut(S, co, opts); if (err) return { err };
  const boss = root(S, a.as); if (root(S, co.id) !== boss) return { err: `You do not control ${co.name}.` };
  return { co, boss };
}
// A share of a company held directly and through other companies, looking through each layer.
export function interest(S, who, co, depth = 0) {
  let s = 0; for (const k in co.holders) { const w = co.holders[k] / co.shares; if (k === who) s += w; else if (S.cos[k] && depth < 6) s += w * interest(S, who, S.cos[k], depth + 1); }
  return s;
}
// Re-mark a company the moment something happens to it, and whatever companies of the player's it belongs to: he may act again today, and having emptied a subsidiary
// he does not get to sell its parent at this morning's price. Tomorrow's tape adds the noise.
export function mark(S, co, depth = 0) {
  if (co.status === 'dead' || co.status === 'ch11') return;
  refreshLiquidity(S, co); const k = capital(S, co); co.ev = k.EV; co.v = k.V; co.h = hazard(S, k.V, k.D, k.vol, co.liq);
  let p = Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015) / co.shares * Math.exp(co.flow); if (H.dealPx) p = H.dealPx(S, co, p);
  co.px = Math.max(.01, p); repriceDebt(S, co, k); if (depth < 5) for (const id in co.holders) { const A = S.cos[id]; if (A && A !== co && A.ctrl === 'P') mark(S, A, depth + 1); }
  if (depth < 2) for (const D of debtsOf(S, co)) for (const k in D.holders) if (k !== co.id && S.cos[k]?.ctrl === 'P') mark(S, S.cos[k], depth + 3);
}
export const markAll = (S, ids) => { for (const k of new Set(ids)) if (S.cos[k]?.ctrl === 'P') mark(S, S.cos[k]); }; // and his companies on the other side of a dealing

// ---------- what-if machinery ----------
function overlay(S, co) { // a copy deep enough to operate on: the company, its divisions, its debts. Of a company the player does not run, only what the market believes
  const c = { ...asSeen(S, co) }; Object.assign(c, { segs: c.segs.map((s) => ({ ...s })), debt: [...co.debt], mg: { ...co.mg }, holders: { ...co.holders } });
  const X = { ...S, cos: { ...S.cos, [co.id]: c }, debts: { ...S.debts } }; for (const i of c.debt) if (X.debts[i]) X.debts[i] = { ...X.debts[i] };
  return { X, c };
}
function measure({ X, c }) {
  for (let i = 0; i < 2; i++) { refreshLiquidity(X, c); const k = capital(X, c); c.h = hazard(X, k.V, k.D, k.vol, c.liq); }
  const k = capital(X, c), eqv = Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015) * Math.exp(c.flow); c.px = Math.max(.01, eqv / c.shares); repriceDebt(X, c, k);
  const e = trueEbitda(c), int = sum(debtsOf(X, c), (d) => d.face * effCpn(X, d)), rat = shadowNotch(X, c), lev = (d) => (d <= 0 ? 0 : e > 0 ? Math.min(99, d / e) : 99);
  return { rev: coRev(c), ebitda: e, fcf: fcfRun(X, c), int, cash: c.cash, debt: k.D, netDebt: k.D - c.cash, lev: lev(k.D), netLev: lev(k.D - c.cash), cov: int > 0 ? clamp(e / int, -99, 99) : 99,
    liq: c.liq, h: c.h, pd: 1 - Math.exp(-c.h), rat, rating: RATINGS[rat], ev: k.EV, v: k.V, ltv: k.D / Math.max(k.V, 1e-6), eqv, shares: c.shares, pps: c.px,
    tranches: debtsOf(X, c).filter((d) => d.face > 0).map((d) => ({ id: d.id, name: d.name, rank: d.rank, face: d.face, cpn: d.cpn, fix: d.fix, px: d.px, rec: d.rec })).sort((a, b) => a.rank - b.rank) };
}
// Pro forma: EBITDA, cash flow, leverage, coverage, default risk, rating and value per share, today and
// after the edit. lev and cov are capped at 99, which means "not meaningful" rather than "excellent".
export const snapshot = (S, co) => measure(overlay(S, C(S, co)));
function pro(S, co, edit) { const before = measure(overlay(S, co)), B = overlay(S, co); edit(B.c, B.X); return { before, after: measure(B), ...B }; }
// What it means for one person: change in the value of the stake, plus cash after personal tax, plus
// their look-through share of cash that stops at companies in between.
function takeOf(S, who, co, P, { direct = 0, up = 0, spent = 0 } = {}) {
  const pct0 = interest(S, who, co), pct1 = interest(P.X, who, P.c), stake0 = pct0 * P.before.eqv, stake1 = pct1 * P.after.eqv, net = direct * (S.ents[who] ? 1 - PTAX.div : 1);
  return { who, pct0, pct1, stake0, stake1, cash: net, up, spent, total: stake1 - stake0 + net + up - spent };
}
const payTake = (S, who, co, amt) => { const d = (co.holders[who] || 0) / co.shares; return { direct: amt * d, up: amt * (interest(S, who, co) - d) }; };
const strip = ({ X, c, ...rest }) => rest; // callers of a preview get numbers, not the workbench
const ghostDebt = (S, co, o) => ({ id: '_new', co: co.id, kind: 'NOTE', name: 'New debt', rank: 40, silo: null, face: 0, commit: 0, fix: true, cpn: .06, issued: S.day, mat: S.day + 1820, amort: 0, callDay: S.day + 520, callPrem: .03, pik: false, claimX: 1, guar: null, conv: null, docs: {}, holders: { ST: o.face }, px: 1, ...o });

// Divisions as a company of their own, before anybody has filed the papers. Same holders, no history.
function ghostCo(S, co, segs, { name = 'New company', cash = 0, otherL = 0 } = {}) {
  const { X, c: old } = overlay(S, co), bk = segs.map((s) => segBook(co, s)), top = [...segs].sort((a, b) => b.rev - a.rev)[0];
  const c = { ...co, id: '_new', name, ind: top.ind, segs: segs.map((s) => ({ ...(co.segs.includes(s) ? old.segs[co.segs.indexOf(s)] : s), silo: null })), ceo: old.ceo, debt: [], cash, otherL, ppe: sum(bk, (b) => b.ppe), nwc: sum(bk, (b) => b.nwc), intang: sum(bk, (b) => b.intang), port: { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] }, silos: {}, mg: { ...co.mg, capex: 1, cost: 0, rnd: 1 }, small: coRev({ segs }) < 700, sent: co.sent * .5, hid: 0, flow: 0, rd: S.day % DAYS_QTR, ...CLEAN, dis: null, nol: 0, unenc: .08, h: .01, liq: 3, deal: null, tag: null, holders: { ...co.holders } };
  X.cos._new = c; return { X, c };
}
// The three questions a trustee asks about any transfer made before a bankruptcy.
export function solvency(A) {
  const tests = [
    { name: 'Balance sheet', ok: A.ltv < .80, val: A.ltv, text: `Debt is ${pct(A.ltv, 0)} of asset value; counsel likes it under 80%.` },
    { name: 'Ability to pay', ok: A.cov >= 1.5, val: A.cov, text: A.cov >= 99 ? 'There is no interest to cover.' : `EBITDA covers interest ${mult(A.cov)}; the test wants 1.5\u00d7.` },
    { name: 'Adequate capital', ok: A.h < .07 && A.liq >= .9, val: A.h, text: `Modelled default risk is ${pct(A.pd)} a year, and liquidity covers ${mult(A.liq)} of the next year\u2019s needs.` },
  ], bad = tests.filter((t) => !t.ok).length;
  return { grade: A.ltv >= 1 || A.v <= 0 ? 'insolvent' : bad === 0 ? 'sound' : bad === 1 ? 'thin' : 'unsafe', tests };
}
const FTWARN = { thin: 'One of three solvency tests fails. If the company files within the look-back period, creditors will ask for this money back and may get it.', unsafe: 'The company would fail most solvency tests afterwards. This is what a fraudulent-transfer complaint looks like before anyone has typed it.', insolvent: 'Liabilities would exceed assets. No firm will sign that opinion, and directors who approve it are personally liable.' };
// Look-back ledger read by the bankruptcy module: who received value, how much, and when.
function recordFT(S, co, amt, kind, boss, grade) {
  const mine = sum(Object.keys(co.holders).filter((k) => root(S, k) === boss), (k) => co.holders[k]) / co.shares * amt;
  co.legalFT = (co.legalFT || []).filter((x) => S.day - x.d < 6 * DAYS_YR);
  if (mine > 0) co.legalFT.push({ d: S.day, amt: mine, kind, to: boss, grade }); if (amt - mine > 1e-6) co.legalFT.push({ d: S.day, amt: amt - mine, kind, to: 'PUB', grade });
}

// ---------- what the documents allow ----------
// Baskets are multiples of covenant EBITDA, which includes the add-backs the borrower negotiated.
//   debt ranking with or ahead of a tranche   its incremental / permitted-liens basket (docs.incr)
//   debt ranking behind it                    a 2.0x coverage test, or the same basket if that fails
//   cash to shareholders                      docs.rp + half of retained income since issue, or unlimited when leverage is low
//   investment-grade paper                    suspends everything except the negative pledge
// D.incrUsed records basket capacity already spent.
const earns = (co) => (co.ctrl === 'P' ? trueEbitda(co) : estEbitda(co)); // what lenders are shown
const covE = (co, D) => Math.max(0, earns(co)) * (1 + (D.docs?.addb || 0));
const rpLev = (co) => Math.max(2, IND[co.ind].lev * .7);
function rpRoom(S, co, D) {
  const Q = co.q.filter((q) => q.d > D.issued), build = Math.max(0, .5 * sum(Q, (q) => q.ni)), used = -sum(Q, (q) => q.div + q.bb) - (co.cf.div || 0) - (co.cf.bb || 0);
  return Math.max(0, (D.docs?.rp ?? .3) * covE(co, D) + build - Math.max(0, used));
}
function documents(S, co, P, { rank = 0, amt = 0, rp = 0, junior = 0, skip = new Set() }) {
  const out = [], ig = isIG(co.rat), A = P.after;
  for (const D of debtsOf(S, co)) {
    if (skip.has(D.id) || D.silo || (D.face < .01 && D.kind !== 'RCF')) continue;
    const add = (test, term, room, need) => out.push({ id: D.id, name: D.name, test, term, room, need, ok: room == null || need <= room * (1 + 1e-9) + 1e-6 }), room = Math.max(0, (D.docs?.incr ?? 1) * covE(co, D) - (D.incrUsed || 0));
    if (amt > 0) {
      if (rank < 40 && rank <= D.rank) add('debt', rank === D.rank ? 'Incremental facility basket' : 'Permitted liens basket', room, amt);
      else if (ig || A.cov >= 2) add('debt', 'Ratio debt: coverage at least 2.0\u00d7', null, amt); else add('debt', 'Debt basket (coverage is below 2.0\u00d7)', room, amt);
      const cv = D.docs?.cov; if (cv?.max > 0 && (!cv.spring || D.face > D.commit * .35)) add('cov', `Leverage covenant${cv.spring ? ' (sprung)' : ''}`, cv.max, covE(co, D) > 0 ? A.debt / covE(co, D) : 99);
    }
    const r = rp + (D.rank < 40 && !ig ? junior : 0); if (r > 0) { if (ig || A.lev <= rpLev(co)) add('rp', ig ? 'Covenants suspended (investment grade)' : `Leverage under ${mult(rpLev(co))}: unrestricted`, null, r); else add('rp', 'Restricted payments basket', rpRoom(S, co, D), r); }
  }
  return out;
}
// Lenders waive covenants for a price: the value the transaction takes from them, and a little more. Whoever runs the company is not paid for consenting to his own idea.
const ours = (S, D, k) => k !== 'ST' && !!S.cos[D.co].ctrl && root(S, k) === root(S, D.co), inHouse = (S, D) => sum(Object.keys(D.holders).filter((k) => ours(S, D, k)), (k) => D.holders[k]);
function consentsFor(S, P, lines) {
  const hit = [...new Set(lines.filter((l) => !l.ok).map((l) => l.id))], px = (sn, id) => sn.tranches.find((t) => t.id === id)?.px ?? 1;
  const L_ = hit.map((id) => { const D = S.debts[id], loss = Math.max(0, px(P.before, id) - px(P.after, id)), fee = .0025 + loss * 1.15; return { id, name: D.name, loss, fee, cost: fee * Math.max(D.face, D.commit * .5) * (1 - inHouse(S, D) / Math.max(D.face, 1e-9)), ok: loss < .06 && P.after.h < .15 }; });
  // A company of his that has lent the money waives for nothing what a stranger would have charged for. Its own outside holders have a say in that.
  const g = {}; let T = 0, F = 0, co = null; for (const x of L_) { const D = S.debts[x.id]; co = S.cos[D.co]; for (const k in D.holders) if (S.cos[k] && k !== co.id && ours(S, D, k)) { g[k] = (g[k] || 0) - x.fee * D.holders[k]; T += x.fee * D.holders[k]; F += D.holders[k]; } } if (T > 0) g[co.id] = (g[co.id] || 0) + T;
  return { needed: hit.length > 0, ok: L_.every((x) => x.ok), cost: sum(L_, (x) => x.cost), list: L_, kin: T > 0 ? dealing(S, root(S, co.id), g, T / F) : null };
}
function payConsents(S, co, cs) { if (cs.kin) answer(S, root(S, co.id), cs.kin, `a waiver given to ${co.name} for nothing`); for (const x of cs.list) { const D = S.debts[x.id], out = D ? D.face - inHouse(S, D) : 0; if (!D || x.cost <= 0) continue; cash(S, co.id, -x.cost, 'fee'); co.qx.fee += x.cost; if (out > 1e-9) for (const k in D.holders) if (S.ents[k] && !ours(S, D, k)) income(S, k, x.cost * D.holders[k] / out); } }
// Value handed to the owner in some other shape than a dividend: may the lenders object? Null, or the reason. Affiliate loans do not count, whoever holds them wrote the terms.
export function payable(S, co, amt) { const own = new Set(debtsOf(S, co).filter((D) => D.face > .01 && D.face - inHouse(S, D) < .01).map((D) => D.id)), l = documents(S, co, { after: snapshot(S, co) }, { rp: amt, skip: own }).find((x) => !x.ok); return l ? `What a company gives its owner by dealing with him away from a fair price is a payment to him like any other. The ${l.name} allows ${co.name} ${money(l.room)} of those, and this would be ${money(l.need)}.` : null; }
export function weaker(S, co, amt) { const P = pro(S, co, (c) => { c.cash -= amt; }), o = {}; for (const t of P.before.tranches) o[t.id] = Math.max(0, t.px - (P.after.tranches.find((x) => x.id === t.id)?.px ?? t.px)); return o; } // how far its paper falls if that much is taken out of it
// How much of its own money, and of new borrowing, a company may hand its holders before the lenders can object: {cash, debt, all (the two together), name (of the tightest document)}. Infinity: no limit
export function payRoom(S, co) {
  const L = debtsOf(S, co).filter((D) => !D.silo && (D.face > .01 || D.kind === 'RCF') && !(D.face > .01 && D.face - inHouse(S, D) < .01)), out = { cash: Infinity, debt: Infinity, all: Infinity, name: null }; if (!L.length || isIG(co.rat)) return out;
  const T = L.map((D) => ({ name: D.name, room: rpRoom(S, co, D) })).sort((a, b) => a.room - b.room)[0], spare = rpLev(co) * Math.max(trueEbitda(co), 0) - totalDebt(S, co); return spare >= 0 ? { cash: Infinity, debt: Math.max(spare, T.room), all: Infinity, name: T.name } : { cash: T.room, debt: T.room, all: T.room, name: T.name };
}
const blockMsg = (lines) => { const b = lines.find((l) => !l.ok); return b.test === 'cov' ? `The ${b.name} caps leverage at ${mult(b.room)}; this takes it to ${mult(b.need)}.` : `The ${b.name} allows ${money(b.room)} under its ${b.term.charAt(0).toLowerCase() + b.term.slice(1)}. You want ${money(b.need)}.`; };

// Asset-sale proceeds that must be reinvested or handed to the first lien. Until then they are not yours to distribute.
const sweepsOn = (S, co) => (S.flags.sweeps || []).filter((w) => w.co === co.id);
export const restrictedCash = (S, co) => sum(sweepsOn(S, C(S, co)), (w) => w.left);
const distributable = (S, co) => Math.max(0, co.cash - minCash(co) * .5 - restrictedCash(S, co));

// ---------- operating policy ----------
const DIAL = { capex: [.4, 2, 'Capital spending runs from 0.4 to 2 times maintenance.'], cost: [0, 1, 'Cost cutting runs from 0 to 1.'], rnd: [0, 2, 'Research runs from 0 to 2 times normal.'], pay: [0, 1, 'The payout ratio runs from 0 to 100%.'], bb: [0, 1, 'The buyback share runs from 0 to 100% of surplus cash.'], lev: [0, 8, 'The leverage target runs from 0 to 8 times EBITDA.'] };
function readPolicy(co, p = {}) {
  const out = { ...co.mg };
  for (const k in DIAL) if (p[k] !== undefined) { const [lo, hi, why] = DIAL[k]; if (typeof p[k] !== 'number' || !(p[k] >= lo && p[k] <= hi)) return { err: why }; out[k] = p[k]; }
  if (p.auto !== undefined) { if (typeof p.auto !== 'boolean') return { err: 'Automatic financing is either on or off.' }; out.auto = p.auto; out.manual = !p.auto; }
  if (p.stop !== undefined) { if (typeof p.stop !== 'boolean') return { err: 'The cuts either stop by themselves or they do not.' }; out.stop = p.stop; } // stop: cuts end by themselves once no overhead is left to find
  return { mg: out };
}
// The expected path: opsWeekly with the noise switched off and the economy decaying toward trend, as anybody could read it from
// published growth. Commodities, interest rates, what the industry's shares are in fashion for and what investors pay for risk
// all revert at their own speeds, so today's multiple is not carried forward for ever, and what the accounts know and the market does not is out with the next report. Cash left after tax, interest and capex is
// kept on the balance sheet, earning the short rate (paying it out moves value, it does not create any), so equity at each horizon is a total return.
const CLEAN = { ac: { rev: 0, ebitda: 0, cx: 0, wk: 0, ci: 0 }, qx: { int: 0, div: 0, inv: 0, one: 0, fee: 0 }, owed: null, taxDue: 0 }; // a quarter begun and nothing out of the ordinary in it: the row is priced at the same point of the quarter as today, on that year's figures
const CALM = -.012; // what investors pay for risk, averaged over good years and recessions, on the scale of S.mac.mkt
const CATCH = .35; // slack is caught up and overheating is paid for: extra growth, a year, for each point of output missing. Without it a company bought after a crash looked sixteen points worse three years on than it turned out
export function project(S, co, { mg = co.mg, ceo = null, years = 5, off = false } = {}) { // off: as it would go if it left the exchange today
  co = asSeen(S, C(S, co)); ceo ||= co.ceo; if (off) co = { ...co, status: 'private' }; const m = S.mac, W = 1 / 52, segs = co.segs.map((s) => ({ ...s })), now = clamp(m.gdp, -.026, .036);
  const hq = hqCost({ segs }), base = overlay(S, co), Y = weather(base.X), w0 = Y.mac; let fat = fatOf(co), gdp = m.gdp, gap = m.gap, ppe = co.ppe, nwc = co.nwc, cum = 0, rq = 0, eq = 0, bill = 0; const path = [], fq = [];
  const row = (t) => {
    for (const s of segs) Y.ind[s.ind].lvl = S.ind[s.ind].lvl * Math.exp(-.7 * t);
    const c = { ...base.c, mg, segs: segs.map((s) => ({ ...s })), cash: co.cash + cum, ppe, nwc, sent: co.sent * Math.exp(-TAPE.k * t), ...(t > 0 ? { hid: 0, ...CLEAN } : {}) }, k = capital(Y, c), rev = coRev(c), e = trueEbitda(c), eqv = Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015) * Math.exp(co.flow * Math.exp(-DAYS_YR / TAPE.days * t));
    path.push({ y: t, rev, ebitda: e, mgn: e / Math.max(rev, 1e-9), q: sum(segs, (s) => s.q * s.rev) / Math.max(rev, 1e-9), fcf: fq.length ? sum(fq.slice(-4)) * 4 / Math.min(4, fq.length) : fcfRun(S, { ...co, mg }), cum, ev: k.EV, eqv, pps: eqv / co.shares });
  };
  row(0);
  for (let w = 1; w <= Math.round(years * 52); w++) {
    const t = w * W, k = Math.exp(-t / 1.2), infl = clamp(m.infl * k + .021 * (1 - k), -.02, .1); gdp += (now * k + (.0205 - clamp(gap * CATCH, -.0155, .012)) * (1 - k) - gdp) * .07; gap = clamp(gap + (gdp - .019) * W - gap * .35 * W, -.075, .045);
    const fed = Math.max(0, m.neutral + 1.5 * (infl - .02) + .9 * gap) - w0.short; w0.short = Math.max(.0005, w0.short + (Math.abs(fed) < .003 ? 0 : clamp(fed * .3, -.006, .0045)) * 5 / 32); w0.lvlShock *= 1 - .9 * W; w0.vix += (16.5 - w0.vix) * 4 * W; w0.mkt += (CALM + (m.scar || 0) * Math.exp(-SCAR * t) - w0.mkt) * 1.2 * W; w0.gap = gap; w0.infl = infl;
    if (mg.stop && mg.cost > 0 && fat <= LEAN) mg = { ...mg, cost: 0 }; bill += cutBill(segs, mg, W, fat); fat = fatStep(co, mg, W, fat, ceo); const lift = runGrowth(mg, ceo);
    for (const i in Y.ind) Y.ind[i].m = S.ind[i].m * Math.exp(-.5 * t); for (const c in Y.cmd) Y.cmd[c].x = S.cmd[c].x * Math.exp(-CMD[c].k * t); soak(Y);
    for (const s of segs) {
      const I = IND[s.ind], x = S.ind[s.ind];
      s.rev *= Math.max(.9, 1 + (I.g * GROW.ind + infl * GROW.infl + I.cyc * (gdp - .021) * 1.6 + x.g * Math.exp(-.55 * t) + s.g + lift) * W);
      s.g += ((s.q - .5) * OUTLOOK.pull - s.g) * OUTLOOK.k * W;
      const tgt = runMargin(I, s.q, tide(Y, s.ind), mg, ceo, borne(co, fat)) + push(Y, s.ind) - spendOn(s);
      s.mgn = clamp(s.mgn + (tgt - s.mgn) * EASE, -.5, .82); heal(s); s.q = clamp(s.q + drift(s.q, mg, ceo, fat) * W, .03, .98);
      rq += s.rev * W; eq += s.rev * (s.mgn - hq) * W;
    }
    if (w % 13 === 0) { // the same arithmetic as closeQuarter
      const da = Math.min(ppe, sum(segs, (s) => s.rev * IND[s.ind].da) * .1 + ppe / depLife(co.ind) * .15), capex = sum(segs, (s) => s.rev * IND[s.ind].cap) * .25 * mg.capex, dn = (sum(segs, (s) => s.rev * IND[s.ind].nwc) - nwc) * .5;
      const it = sum(debtsOf(S, co), (d) => (d.pik ? 0 : d.face * effCpn(Y, d))), inc = Math.max(0, co.cash + cum) * cashYield(Y) / 4, f = eq - bill - dn - capex + inc - it / 4 - Math.max(0, eq - bill - da + inc - Math.min(it / 4, Math.max(0, eq) * .3 + inc)) * TAX; ppe += capex - da; nwc += dn; cum += f; fq.push(f); rq = eq = bill = 0; row(w / 52);
    }
  }
  const at = (y) => path.find((p) => p.y >= y - 1e-9) || path[path.length - 1], v0 = Math.max(path[0].eqv, 1e-6);
  return { path, rows: [1, 3, 5].filter((y) => y <= years).map((y) => { const r = at(y); return { ...r, y, irr: Math.pow(Math.max(r.eqv, 1e-6) / v0, 1 / y) - 1 }; }) };
}
// What a company spends on running itself beyond what a lean operator in its trade would, read off its accounts, so anybody
// may look: {share (of the usual margin), pts and peer (shares of revenue), usd (a year), find (usd a year that cuts would find before they turn on the business), settle (pts this management drifts towards), months(cost)}
// months: how long cuts at that strength go on finding overhead before they start to find the business.
export function overheads(S, co) {
  co = asSeen(S, C(S, co)); const rev = coRev(co), w = sum(co.segs, (s) => s.rev * IND[s.ind].mgn) / Math.max(rev, 1e-9), share = fatOf(co);
  return { share, pts: share * w, peer: OVERHEAD.base * w, usd: share * w * rev, find: Math.max(0, share - LEAN) * w * rev, settle: fatNorm(co) * w, months: (cost) => { let f = share, n = 0; while (f > LEAN && n < 520) { f = fatStep(co, { ...co.mg, cost }, W1, f); n++; } return n >= 520 ? null : Math.round(n * 12 / 52); } };
}
const LEAN = .05, W1 = 1 / 52;
// What a new owner could make of the overheads: the equity gained in three years by cutting at half strength until they are gone, against leaving
// them alone. {over (as overheads()), worth ($mm, the whole company), months}. Pure, and open to anybody who can read the accounts.
export function cutCase(S, co) {
  co = C(S, co); const over = overheads(S, co), mg = { ...co.mg, cost: .5, stop: true }, months = over.months(.5); if (over.share <= LEAN || !['public', 'private'].includes(co.status)) return { over, worth: 0, months: 0 };
  const at = (x) => project(S, co, { mg: x, years: 3 }).path.at(-1).eqv; return { over, months, worth: Math.max(0, at(mg) - at({ ...co.mg, cost: 0 })) };
}
// What leaving the exchange is worth to whoever buys all of a listed company: {usd (a year), worth ($mm, what three years of not paying it add to the equity)}. Pure.
export function offExchange(S, co) { co = C(S, co); if (co.status !== 'public') return { usd: 0, worth: 0 }; const at = (off) => project(S, co, { off, years: 3 }).path.at(-1).eqv; return { usd: listingBill(co), worth: Math.max(0, at(true) - at(false)) }; }
export function previewPolicy(S, co, policy = {}) {
  co = C(S, co); const err = shut(S, co); if (err) return no(err); const R = readPolicy(co, policy); if (R.err) return no(R.err);
  const now = project(S, co), next = project(S, co, { mg: R.mg }), P = pro(S, co, (c) => { c.mg = R.mg; }), who = root(S, policy.as || 'P'), own = interest(S, who, co), warn = [];
  const d = next.rows.map((r, i) => ({ y: r.y, rev: r.rev - now.rows[i].rev, ebitda: r.ebitda - now.rows[i].ebitda, fcf: r.fcf - now.rows[i].fcf, q: r.q - now.rows[i].q, eqv: r.eqv - now.rows[i].eqv, take: (r.eqv - now.rows[i].eqv) * own }));
  const a = d[0], z = d[d.length - 1], verdict = Math.abs(a.eqv) + Math.abs(z.eqv) < P.before.eqv * .002 ? 'No material change to the plan.' : a.fcf > 0 && z.eqv < 0 ? `Milking: ${money(a.fcf)} more free cash flow in year one, ${money(-z.eqv)} less company in year ${z.y}.` : a.fcf < 0 && z.eqv > 0 ? `${a.rev < 0 ? 'Paying to be leaner' : 'Growing'}: ${money(-a.fcf)} less free cash flow in year one, ${money(z.eqv)} more equity value by year ${z.y}.` : z.eqv >= 0 ? `Better on both counts: worth ${money(z.eqv)} more by year ${z.y}.` : `Worse on both counts: worth ${money(-z.eqv)} less by year ${z.y}.`;
  if (R.mg.cost > 0) {
    const O = overheads(S, co), n = O.months(R.mg.cost); warn.push(O.share < LEAN ? `There is no overhead left worth the name. ${R.mg.stop ? 'With the order to stop when it is gone, the cuts would end within the week.' : 'Further cuts come out of quality, and the margin they add goes when they stop.'}` : `Overheads run about ${money(O.usd)} a year above a lean operator's, ${pct(O.pts)} of revenue against a usual ${pct(O.peer)}, and cuts would find ${money(O.find)} of it. ${n == null ? 'At this strength they never quite go.' : `At this strength they are gone in about ${n < 1 ? 'a month' : plural(n, 'month')}, and most of the saving lasts. ${R.mg.stop ? 'The cuts stop there.' : 'After that the cuts find the business.'}`}`);
    if (R.mg.cost > .5 && !R.mg.stop) warn.push('Deep cuts lift margins within a quarter. Left on, they erode quality for years: the margin is on the slide, the quality is in the footnotes.');
  }
  if (R.mg.capex < .7) warn.push('Spending below maintenance shrinks revenue as well as quality.');
  if (R.mg.manual) { const w = debtsOf(S, co).filter((D) => D.face > 0 && D.mat - S.day < 2 * DAYS_YR); warn.push(`Management will stop refinancing on its own. ${w.length ? `${plural(w.length, 'tranche')} (${money(sum(w, (D) => D.face))}) fall due within two years.` : 'Nothing falls due within two years.'}`); }
  if (R.mg.lev > IND[co.ind].lev * 1.8 && R.mg.auto) warn.push(`A target of ${mult(R.mg.lev)} is well above what ${IND[co.ind].name.toLowerCase()} usually carries (${mult(IND[co.ind].lev)}).`);
  const D = R.mg.pay !== co.mg.pay ? newDividend(S, { ...co, mg: R.mg }) : null, p1 = D && D.div !== D.was ? pro(S, co, (c) => { declare(S, c, D.div); }).after.pps : P.before.pps, dividend = D && { was: D.was, div: D.div, move: p1 / P.before.pps - 1, you: (p1 - P.before.pps) * co.shares * own }; // move: what the shares do on the news alone, at once
  if (D && D.fresh && D.div !== D.was && co.did.div.x) warn.push(`Shareholders have heard about the dividend once this quarter. What you say now replaces it, and is judged against the ${fpx(D.ref)} a share they had before.`);
  return { ok: true, why: null, warn, policy: R.mg, now, next, delta: d, verdict, dividend, take: { who, pct0: own, pct1: own, total: z.take, y1: a.take }, ...strip(P) };
}
// The board moves the regular dividend to the payout ratio, if it can be afforded. sent: how shareholders take it, on the value of the business
function newDividend(S, co) { // {was, div, ref, x, fresh}: see heard() in company.js. Going back within the quarter to the ratio of before the announcement goes back to the dividend of before it
  const last = co.q.slice(-3), ni = last.length ? sum(last, (x) => x.ni) * 4 / last.length : Math.max(0, fcfRun(S, co)), was = co.div, tgt = sig(Math.max(0, ni) * co.mg.pay / co.shares, 3), h = heard(S, co, was), back = h.fresh && co.mg.pay === co.did.div.pay, div = back ? h.ref : tgt < was || (co.h < .06 && fcfRun(S, co) > tgt * co.shares * .9) ? tgt : was;
  return { was, div, ...heard(S, co, div) };
}
function resetDividend(S, co, pay0 = co.mg.pay) { // the ratio is in co.mg already; pay0 is the one before it
  const { was, div, ref } = newDividend(S, co), dx = declare(S, co, div, { pay: pay0 }); if (dx) news(S, div < was ? 'div_cut' : was > 0 ? 'div_raise' : 'div_init', { co: co.name, pct: pct(Math.abs(div / Math.max(was, 1e-6) - 1), 0), val: fpx(div) }, { cos: [co.id], imp: bigness(S, co), facts: { first: !hasPaid(co) } }); return { dx, up: div > Math.max(was, ref) };
}
function runPolicy(S, a) {
  const { co, err } = seat(S, a); if (err) return no(err); const P = previewPolicy(S, co, a); if (!P.ok) return P; const pay0 = co.mg.pay, man = co.mg.manual;
  co.mg = P.policy; const D = co.mg.pay !== pay0 ? resetDividend(S, co, pay0) : null; if (D?.dx) mark(S, co); if (!a.ai && root(S, a.as) === 'P') { bump(S, 'policy'); if (D?.up) bump(S, 'declared'); }
  return { ok: true, msg: `${co.name}: ${P.verdict}${!man && co.mg.manual ? ' You are now the treasurer.' : man && !co.mg.manual ? ' Management has the chequebook back.' : ''}`, policy: { ...co.mg }, delta: P.delta };
}

// ---------- borrowing and paying out ----------
const PAPER = { TL: { lo: 3, hi: 8, T: 7, rank: 20 }, NOTE: { lo: 3, hi: 12, T: 8, rank: 40 }, CONV: { lo: 3, hi: 8, T: 5, rank: 40 } };
function readBorrow(S, co, a) {
  const kind = a.kind ?? 'TL'; if (!has(PAPER, kind)) return { err: 'Choose a term loan, notes, a convertible, or the revolver.' }; const B = PAPER[kind];
  if (!good(a.amt)) return { err: 'Borrow how much?' };
  const rank = a.rank ?? B.rank, T = a.T ?? B.T; if (!good(T)) return { err: 'Choose a maturity.' };
  if (![RANK.L1, RANK.L2, RANK.UN, RANK.SUB].includes(rank)) return { err: 'New money ranks first lien, second lien, senior unsecured or subordinated. Anything ahead of the first lien is a liability-management transaction, and has its own room.' };
  if (kind === 'TL' && rank > 30) return { err: 'Term lenders want collateral.' }; if (kind === 'CONV' && (rank < 40 || co.status !== 'public')) return { err: rank < 40 ? 'Convertibles are unsecured. The option is the collateral.' : 'A convertible has to convert into something that trades.' };
  const prem = a.prem ?? .3; if (kind === 'CONV' && !(typeof prem === 'number' && prem >= .1 && prem <= .75)) return { err: 'Conversion premiums run from 10% to 75%.' };
  const ids = a.replaces === undefined || a.replaces === null ? [] : Array.isArray(a.replaces) ? [...new Set(a.replaces)] : [a.replaces], old = [];
  for (const i of ids) { const D = has(S.debts, i) ? S.debts[i] : null; if (!D || D.co !== co.id || D.face <= 0) return { err: 'That tranche is not outstanding at this company.' }; if (D.kind === 'RCF') return { err: 'The revolver is repaid or extended, not replaced.' }; old.push(D); }
  return { b: { kind, rank, amt: a.amt, T: clamp(T, B.lo, B.hi), fix: kind !== 'TL', priv: !!a.priv && kind !== 'CONV', prem, old } };
}
// The coupon at which straight debt plus the conversion option is worth par, using the tape's own pricing.
function convCoupon(S, co, q, T, prem) {
  const at = (cpn) => debtPx(S, ghostDebt(S, co, { rank: q.rank, cpn, mat: S.day + Math.round(T * DAYS_YR), callPrem: .02, conv: { px: co.px * (1 + prem) } }), q.h, q.rec);
  let lo = 0, hi = q.cpn; if (at(0) >= 1) return 0; for (let i = 0; i < 24; i++) { const x = (lo + hi) / 2; if (at(x) < 1) lo = x; else hi = x; } return Math.ceil(hi * 800) / 800;
}
const inMoney = (S, D, cc = 0) => !!D.conv && S.cos[D.co].status === 'public' && S.cos[D.co].px / D.conv.px > 1 + cc;
// One engine for borrow, special dividend and recapitalisation: raise b (optional), retire what it
// replaces, pay `out` to shareholders (optional), and see what is left.
function finance(S, co, a, b, out, kind) {
  const who = root(S, a.as || 'P'), old = b?.old || [], skip = new Set(old.map((d) => d.id)), warn = []; let q = null, conv = null;
  if (b) {
    q = quoteDebt(S, co, { kind: b.kind, rank: b.rank, amt: b.amt, T: b.T, fix: b.fix, priv: b.priv, replaces: [...skip], use: out > 0 ? 'out' : 'cash' });
    if (b.kind === 'CONV') { const straight = q.cpn; q = { ...q, cpn: convCoupon(S, co, q, b.T, b.prem), fee: q.fee + .005, straight }; const cp = co.px * (1 + b.prem); conv = { px: cp, shares: b.amt / cp, dilution: b.amt / cp / co.shares, prem: b.prem, saving: (straight - q.cpn) * b.amt }; }
  }
  // Holders of convertibles that are in the money convert when called, which costs shares rather than cash.
  const red = old.map((D) => { const cc = callCost(S, D), eq = inMoney(S, D, cc); return { D, cc, eq, cash: eq ? 0 : D.face * (1 + cc), shares: eq ? D.face / D.conv.px : 0 }; }), redeem = sum(red, (r) => r.cash), call = sum(red, (r) => (r.eq ? 0 : r.D.face * r.cc));
  // If the deal takes out every other secured lender, the revolving banks are repapered at closing.
  const R = debtsOf(S, co).find((d) => d.kind === 'RCF'), repaper = !!(b && R && b.rank === RANK.L1 && !debtsOf(S, co).some((d) => d !== R && d.rank < 40 && d.face > 0 && !skip.has(d.id))), fee = b ? b.amt * q.fee + (repaper ? R.commit * .0025 : 0) : 0;
  // Most-favoured-nation: older term lenders are owed a spread within 50 bp of the newest one.
  const mfn = b?.kind === 'TL' ? debtsOf(S, co).filter((d) => d.kind === 'TL' && !skip.has(d.id) && !d.fix && d.rank === b.rank && d.docs?.mfn && d.face > 0 && d.cpn + .005 < q.cpn - 1e-9).map((d) => ({ id: d.id, name: d.name, from: d.cpn, to: q.cpn - .005, cost: d.face * (q.cpn - .005 - d.cpn) })) : [];
  const build = (extra) => pro(S, co, (c, X) => {
    c.debt = c.debt.filter((i) => !skip.has(i)); c.shares += sum(red, (r) => r.shares); for (const m of mfn) X.debts[m.id].cpn = m.to;
    if (b) { const n = ghostDebt(X, c, { kind: b.kind, name: conv ? 'New convertible' : b.kind === 'TL' ? 'New term loan' : 'New notes', rank: b.rank, face: b.amt, fix: b.fix, cpn: q.cpn, mat: S.day + Math.round(b.T * DAYS_YR), amort: b.kind === 'TL' ? .01 : 0, callPrem: b.kind === 'TL' ? .01 : .03, conv: conv && { px: conv.px } }); X.debts._new = n; c.debt.push('_new'); if (conv) hedged(X, c, conv.dilution); } for (const r of red) if (r.D.conv && !r.eq) hedged(X, c, -r.D.face / r.D.conv.px / co.shares);
    c.cash += (b?.amt || 0) - fee - redeem - out - extra; note(c, 'fee', fee + extra); note(c, 'one', -call); for (const r of red) owes(S, c, r.D, r.D.face);
  });
  let P = build(0); const fresh = b ? Math.max(0, b.amt - sum(old.filter((d) => d.rank <= b.rank), (d) => d.face)) : 0; if (repaper) skip.add(R.id);
  const docs = documents(S, co, P, { rank: b?.rank, amt: fresh, rp: out, skip }), cs = consentsFor(S, P, docs); if (cs.needed && a.consent) P = build(cs.cost);
  const free = P.after.cash - restrictedCash(S, co), sv = solvency(P.after); let why = null; if (cs.kin && a.consent) warn.push(...cs.kin.warn);
  const lie = b && unsigned(S, co); if (lie) why = lie; else if (b && !q.ok) why = q.why; else if (free < (out > 0 ? minCash(co) * .5 : 0) - 1e-6) why = `The money does not stretch: ${money(Math.max(0, co.cash - restrictedCash(S, co)))} available, ${money(-(P.after.cash - co.cash))} going out.`;
  else if (cs.needed && !cs.ok) why = `${blockMsg(docs)} Its holders would lose too much to waive that.`; else if (cs.needed && !a.consent) why = `${blockMsg(docs)} Consent would cost ${money(cs.cost)}.`;
  else if (out > 0 && sv.grade === 'insolvent') why = FTWARN.insolvent;
  if (out > 0 && FTWARN[sv.grade]) warn.push(FTWARN[sv.grade]);
  if (out > 0 && S.deals.some((d) => d.tgt === co.id && d.kind !== 'proxy' && (d.announced || co.ctrl === 'P'))) warn.push('There is an offer for the company. Its price falls by whatever is paid out before it closes.');
  if (isIG(P.before.rat) && !isIG(P.after.rat)) warn.push('This would cost the company its investment-grade rating.');
  if (mfn.length) warn.push(`Most-favoured-nation clauses reprice ${plural(mfn.length, 'existing loan')}, at ${money(sum(mfn, (m) => m.cost))} a year.`);
  if (conv && conv.dilution > .2) warn.push(`Conversion would issue ${pct(conv.dilution, 0)} more stock.`);
  const hurt = P.before.tranches.filter((t) => !skip.has(t.id)).map((t) => ({ id: t.id, name: t.name, px0: t.px, px1: P.after.tranches.find((x) => x.id === t.id)?.px ?? t.px })), worst = hurt.filter((x) => x.px0 - x.px1 > .02).sort((x, y) => y.px0 - y.px1 - x.px0 + x.px1)[0]; if (worst) warn.push(`The ${worst.name} would trade from ${cents(worst.px0)} to ${cents(worst.px1)}. Their holders keep a list.`);
  const pt = payTake(S, who, co, out), gifts = red.filter((x) => !x.eq).map((x) => ({ D: x.D, K: gift(S, who, co, x.D, x.D.face, 1 + x.cc) })).filter((x) => x.K); if (gifts.some((x) => x.K.warn.length)) warn.push(favoured(sum(gifts, (x) => x.K.dmg), gifts.find((x) => x.K.warn.length).K));
  return { ok: !why, why, msg: why, warn, kind, quote: q && { cpn: q.cpn, all: q.all, spread: q.spread, fee: q.fee, T: b.T, rank: b.rank, rankName: rankName(b.rank), fix: b.fix, lev: q.lev, secLev: q.secLev, h: q.h, rec: q.rec, straight: q.straight ?? null }, conv, amt: b?.amt || 0, proceeds: (b?.amt || 0) - fee, fees: fee, redeem, call, pay: out, dps: out / (co.shares + sum(red, (r) => r.shares)),
    docs, consent: cs, mfn, legacy: hurt, solvency: sv, take: takeOf(S, who, co, P, pt), ...P, _: { b, q, red, repaper, R, mfn, cs, skip, gifts } };
}
function runFinance(S, co, P, boss) { // carry out a plan that finance() has approved
  const { b, q, red, repaper, R, mfn, cs, gifts } = P._, n0 = co.shares; let D = null; for (const x of gifts) answer(S, boss, x.K, `its ${x.D.name} repaid above the market`);
  if (cs.needed) payConsents(S, co, cs);
  for (const l of P.docs) if (l.test === 'debt' && l.room != null && S.debts[l.id]) S.debts[l.id].incrUsed = (S.debts[l.id].incrUsed || 0) + Math.min(l.need, l.room);
  if (b) {
    const spec = { kind: b.kind, rank: b.rank, amt: b.amt, T: b.T, fix: b.fix, priv: b.priv, holders: b.priv ? privateLenders(S, b.amt) : b.kind === 'CONV' ? assignLenders(S, 'NOTE', b.amt) : undefined, conv: P.conv && { px: P.conv.px } };
    D = issueDebt(S, co, spec, { ...q, rank: b.rank, T: b.T }); if (b.kind === 'CONV') { D.callDay = S.day + 2 * DAYS_YR; D.callPrem = .02; hedged(S, co, P.conv.dilution); }
    for (const r of red) { if (r.eq) { convertNotes(S, r.D); continue; } if (r.D.conv) hedged(S, co, -r.D.face / r.D.conv.px / n0); reduceDebt(S, r.D, r.D.face, 1 + r.cc); }
    if (repaper) { cash(S, co.id, -R.commit * .0025, 'fee'); co.qx.fee += R.commit * .0025; R.docs = { ...genDocs(S, co, 'RCF'), cov: { max: sig(Math.max(R.docs.cov?.max || 0, P.after.lev * 1.35 + .5), 2), spring: true } }; R.incrUsed = 0; }
    for (const m of mfn) S.debts[m.id].cpn = m.to;
  }
  if (P.pay > 0) { if (P.solvency.grade !== 'sound') recordFT(S, co, P.pay, P.kind, boss, P.solvency.grade); H.adjust?.(S); payDividend(S, co, P.pay / co.shares); H.adjust?.(S, co.id); H.onPayout?.(S, co, P.pay / co.shares); }
  mark(S, co); return D;
}
const privateLenders = (S, amt) => { const F = Object.values(S.ents).filter((e) => e.fk === 'private'), w = sum(F, (f) => f.size) || 1; return Object.fromEntries(F.map((f) => [f.id, amt * f.size / w])); };
const pub = (P) => { const { _, ...r } = strip(P); return r; };

// spec: {kind:'TL'|'NOTE'|'CONV'|'RCF', amt, rank?, T?, priv?, prem? (CONV), replaces?:[debtIds], consent?, as?}
export function previewBorrow(S, co, a = {}) {
  co = C(S, co); const err = shut(S, co, { lmt: true }); if (err) return no(err); if (a.kind === 'RCF') return pub(revolver(S, co, a));
  const r = readBorrow(S, co, a); return r.err ? no(r.err) : pub(finance(S, co, a, r.b, 0, 'borrow'));
}
function revolver(S, co, a) { // draw the revolver, or arrange one
  if (!good(a.amt)) return no('Draw how much?'); const R = debtsOf(S, co).find((d) => d.kind === 'RCF'), who = root(S, a.as || 'P');
  const P = pro(S, co, (c, X) => { if (R) { const D = X.debts[R.id]; D.ad = D.face > 1e-9 ? (paidTo(S, D) * D.face + S.day * a.amt) / (D.face + a.amt) : S.day; D.face += a.amt; c.cash += a.amt; } else { c.cash -= a.amt * .005; note(c, 'fee', a.amt * .005); } }), warn = []; let why = unsigned(S, co);
  if (why); else if (R) { if (a.amt > R.commit - R.face + 1e-6) why = `Only ${money(Math.max(0, R.commit - R.face))} is undrawn.`; else { const v = R.docs.cov, lev = covE(co, R) > 0 ? P.after.debt / covE(co, R) : 99; if (v?.max > 0 && lev > v.max && (!v.spring || R.face + a.amt > R.commit * .35)) why = `Drawing that much trips the leverage covenant at ${mult(v.max)}.`; } if (!why && P.after.debt > P.before.v * .9) why = 'The banks will find that a condition to borrowing has not been met.'; }
  else { if (co.h > .08) why = 'No bank will commit to a revolver at this risk.'; else if (a.amt > Math.max(earns(co), 0) * 1.2) why = `Banks will commit about one turn of EBITDA: ${money(Math.max(earns(co), 0) * 1.2)}.`; }
  return { ok: !why, why, msg: why, warn, kind: 'revolver', existing: !!R, amt: a.amt, fees: R ? 0 : a.amt * .005, take: takeOf(S, who, co, P), ...P, _: { R } };
}
function runBorrow(S, a) {
  const { co, boss, err } = seat(S, a, { lmt: true }); if (err) return no(err);
  if (a.kind === 'RCF') {
    const P = revolver(S, co, a); if (!P.ok) return no(P.why); if (P.existing) { drawDebt(S, P._.R, a.amt); mark(S, co); return { ok: true, msg: `${co.name} draws ${money(a.amt)} on its revolver.`, debt: P._.R.id }; }
    const D = addDebt(S, co, { kind: 'RCF', name: `Revolver due ${fmtDate(S, S.day + 1170).slice(-4)}`, rank: RANK.L1, face: 0, commit: a.amt, mat: S.day + 1170, fix: false, cpn: clamp(.012 + co.h * .5, .012, .045), docs: genDocs(S, co, 'RCF', { cov: { max: sig(Math.max(P.after.lev * 1.35 + 1, 3.5), 2), spring: true } }), lenders: assignLenders(S, 'RCF', a.amt) });
    cash(S, co.id, -a.amt * .005, 'fee'); co.qx.fee += a.amt * .005; mark(S, co); return { ok: true, msg: `${co.name} arranges a ${money(a.amt)} revolver.`, debt: D.id };
  }
  const r = readBorrow(S, co, a); if (r.err) return no(r.err); const P = finance(S, co, a, r.b, 0, 'borrow'); if (!P.ok) return no(P.why); const D = runFinance(S, co, P, boss);
  if (a.amt > 250) news(S, r.b.old.length ? 'refi' : 'debt_issue', { co: co.name, amt: money(a.amt), val: pct(P.quote.fix ? P.quote.cpn : P.quote.all) }, { cos: [co.id], imp: 1 });
  return { ok: true, msg: `${co.name} raises ${money(a.amt)} of ${rankName(D.rank).toLowerCase()} ${P.conv ? `convertible notes at ${pct(D.cpn, 3)}, converting at ${fpx(P.conv.px)}` : D.fix ? `notes at ${pct(D.cpn, 3)}` : `loans at ${pct(D.cpn, 2)} over the benchmark`}${r.b.old.length ? `, retiring ${plural(r.b.old.length, 'older tranche')}` : ''}.`, debt: D.id, quote: P.quote };
}

// Special dividend. a: {amt, consent?, as?}
export function previewDividend(S, co, a = {}) {
  co = C(S, co); const err = shut(S, co, { lmt: true }); if (err) return no(err); if (!good(a.amt)) return no('Pay how much?'); return pub(finance(S, co, a, null, a.amt, 'dividend'));
}
function payNews(S, co, P, recap) {
  const v = money(P.pay), w = pct(P.pay / Math.max(1, P.before.eqv), 0), T = recap ? [[`${co.name} borrows ${money(P.amt)} to pay its owners`, `Shareholders receive ${v}. Lenders receive a presentation about confidence.`], [`${co.name} lenders fund ${v} payout`, `The company described the balance sheet as optimised. Leverage is now ${mult(P.after.lev)}.`]] : [[`${co.name} declares special dividend of ${fpx(P.dps)} a share`, `The payment totals ${v}, or ${w} of market value. The board said it had considered investing the money in the business, and thought better of it.`], [`${co.name} hands back ${v}`, `Management called it a sign of discipline. Analysts asked whose.`]];
  const [h, b] = pick(S, T); wire(S, recap ? 'debt_issue' : 'div_raise', h, b, [co.id], Math.max(1, bigness(S, co)));
}
const declared = (S, a, boss) => { if (!a.ai && boss === 'P') bump(S, 'declared'); }; // the career counts dividends the player ordered, not the ones that merely arrived
function runDividend(S, a) {
  const { co, boss, err } = seat(S, a, { lmt: true }); if (err) return no(err); if (!good(a.amt)) return no('Pay how much?'); const P = finance(S, co, a, null, a.amt, 'dividend'); if (!P.ok) return no(P.why);
  runFinance(S, co, P, boss); declared(S, a, boss); if (co.status === 'public') payNews(S, co, P, false);
  return { ok: true, msg: `${co.name} pays ${money(a.amt)}, ${fpx(P.dps)} a share. Your side collects ${money(P.take.cash + P.take.up)} after tax.${P.solvency.grade === 'sound' ? '' : ' Counsel has asked that the minutes record the solvency discussion.'}`, dps: P.dps, solvency: P.solvency.grade };
}
// Borrow and pay it out. a: borrow spec plus {pay?} (defaults to everything the loan nets)
function recapPlan(S, co, a) {
  const r = readBorrow(S, co, a); if (r.err) return no(r.err); if (r.b.kind === 'CONV') return no('Nobody converts into a company that has just paid out its equity. Use loans or notes.');
  const q = quoteDebt(S, co, { ...r.b, replaces: r.b.old.map((d) => d.id), use: 'out' }), net = r.b.amt * (1 - q.fee) - sum(r.b.old, (d) => (inMoney(S, d) ? 0 : d.face * (1 + callCost(S, d)))), out = a.pay ?? net + Math.min(0, co.cash - restrictedCash(S, co) - minCash(co) * .5); if (!good(out)) return no(a.pay === undefined ? 'After fees and refinancing there would be nothing left to pay out.' : 'Pay how much?');
  return finance(S, co, a, r.b, out, 'recap');
}
export function previewRecap(S, co, a = {}) { co = C(S, co); const err = shut(S, co, { lmt: true }); return err ? no(err) : pub(recapPlan(S, co, a)); }
function runRecap(S, a) {
  const { co, boss, err } = seat(S, a, { lmt: true }); if (err) return no(err); const P = recapPlan(S, co, a); if (!P.ok) return no(P.why); const D = runFinance(S, co, P, boss); declared(S, a, boss); if (co.status === 'public' || P.pay > 250) payNews(S, co, P, true);
  return { ok: true, msg: `${co.name} borrows ${money(P.amt)} and pays out ${money(P.pay)}. Leverage goes from ${mult(P.before.lev)} to ${mult(P.after.lev)}. Your side collects ${money(P.take.cash + P.take.up)} after tax.`, debt: D.id, dps: P.dps, solvency: P.solvency.grade };
}

// ---------- retiring debt ----------
// Paper retired above the market moves money from the shares to the paper, so it matters who holds more of which. `worth` is the most a
// stranger's borrower would pay: the market, but no more than it costs to repay, with five points of a hundred for argument. `gift` is what the
// outside holders lose to a controller with the larger share of the paper. By tender that is refused; at the contract price it is his right, and their lawsuit.
const worth = (S, D) => Math.max(Math.min(D.px, 1 + callCost(S, D)), Math.min(1, D.px * 1.05));
const reach = (S, who, k) => (k === who ? 1 : S.cos[k] && root(S, k) === who ? interest(S, who, S.cos[k]) : 0); // how much of what k holds is his
export function gift(S, who, co, D, face, price, P = pro(S, co, (c, X) => { X.debts[D.id].face -= face; c.cash -= face * price; })) { // face repaid to its holders in proportion at `price`: what group.js makes of it, or null if nobody is worse off
  const x = root(S, co.id) === who ? Math.max(0, price - worth(S, D)) : 0; if (!(x > 0) || !(face > 0)) return null; const lift = Math.max(0, (P.after.tranches.find((t) => t.id === D.id)?.px ?? D.px) - D.px) * (D.face - face), fell = Math.max(0, P.before.eqv - P.after.eqv);
  // The shares lose what was paid over the odds. In a company near default they feel less of it, because the rest was never coming to them, and what is left of the paper is safer. Whichever count is worse.
  const count = (cost, gain) => { const g = { [co.id]: -cost }; for (const k in D.holders) if (reach(S, who, k)) g[k] = (g[k] || 0) + gain * D.holders[k] / D.face; return dealing(S, who, g, price / worth(S, D) - 1); }, a = count(x * face, x * face), b = count(Math.min(x * face + lift, fell), x * face + lift), K = b.dmg > a.dmg ? b : a; return K.rows.length ? K : null;
}
// New equity in a company that may not pay its lenders goes partly to the lenders. If those are the controller, the other holders are paying off his loan: group.js on what they lose by it, or null.
export function bailout(S, who, co, amt, P = pro(S, co, (c) => { c.cash += amt; })) {
  const px = (s, id) => s.tranches.find((t) => t.id === id)?.px, g = {}; let T = 0; for (const D of debtsOf(S, co)) { const d = (px(P.after, D.id) ?? 0) - (px(P.before, D.id) ?? 0); if (d > .002) for (const k in D.holders) if (reach(S, who, k)) { g[k] = (g[k] || 0) + d * D.holders[k]; T += d * D.holders[k]; } }
  if (!(T > 0) || root(S, co.id) !== who) return null; g[co.id] = (g[co.id] || 0) - T; const K = dealing(S, who, g, Math.min(1, T / amt)); return K.rows.length ? { ...K, warn: K.warn.length ? [`About ${money(T)} of this money would go to making your own loans to ${co.name} good. ${K.warn[0]}`] : [] } : null;
}
const favoured = (x, K) => `You hold more of that paper than of the shares, and the price is above the market. That is ${money(x)} from the other holders to you, and they are entitled to ask a judge about it. ${K.warn[0]}`;
const myDebt = (S, co, id) => (has(S.debts, id) && S.debts[id].co === co.id ? S.debts[id] : null);
const juniorTo = (S, co, D) => ((D.rank === 30 || D.rank >= 50) && debtsOf(S, co).some((x) => x.rank < D.rank && x.rank < 40 && x.face > 0)); // paying these early is a restricted payment
export function previewRepay(S, co, a = {}) { // {debt, face}
  co = C(S, co); const err = shut(S, co); if (err) return no(err); const D = myDebt(S, co, a.debt); if (!D || D.face <= 0) return no('That tranche is not outstanding at this company.'); if (!good(a.face)) return no('Repay how much?');
  const face = Math.min(a.face, D.face), cc = D.kind === 'RCF' ? 0 : callCost(S, D), eq = inMoney(S, D, cc), cost = eq ? 0 : face * (1 + cc), who = root(S, a.as || 'P'), warn = []; if (eq && S.day < D.callDay) return no(`The convertible cannot be called until ${fmtDate(S, D.callDay)}.`);
  const P = pro(S, co, (c, X) => { owes(S, c, D, eq ? D.face : face); if (eq) { c.shares += D.face / D.conv.px; X.debts[D.id].face = 0; } else { X.debts[D.id].face -= face; c.cash -= cost; note(c, 'one', -face * cc); if (D.conv) hedged(X, c, -face / D.conv.px / co.shares); } }), docs = juniorTo(S, co, D) ? documents(S, co, P, { junior: cost, skip: new Set([D.id]) }) : [];
  if (eq) warn.push(`The conversion option is in the money, so holders will take ${shs(D.face / D.conv.px)} new shares instead of cash.`); else if (D.px < .97) warn.push(`It trades at ${cents(D.px)}. A tender would be cheaper than par.`); if (cc > 0 && !eq) warn.push(`Early redemption costs a ${pct(cc)} premium.`); const K = eq ? null : gift(S, who, co, D, face, 1 + cc, P); P.kin = K; P.gift = K ? K.dmg : 0; if (K?.warn.length) warn.push(favoured(K.dmg, K));
  const why = !eq && cost > co.cash - minCash(co) * .25 + 1e-6 ? `That takes ${money(cost)}; ${co.name} can spare ${money(Math.max(0, co.cash - minCash(co) * .25))}.` : docs.some((l) => !l.ok) ? blockMsg(docs) : null;
  if (!eq) warn.push(...clawed(S, co, D, cost * toBoss(S, co, D.holders) / D.face));
  return { ok: !why, why, msg: why, warn, debt: D.id, face: eq ? D.face : face, cost, accr: eq ? 0 : face * accrued(S, D), call: cc, converts: eq, saving: face * effCpn(S, D), docs, take: takeOf(S, who, co, P), ...strip(P) };
}
const toBoss = (S, co, m) => (co.ctrl ? sum(Object.keys(m).filter((k) => k !== 'ST' && k !== co.id && root(S, k) === co.ctrl), (k) => m[k]) : 0); // the controller's part of a payment by holder
const clawed = (S, co, D, y) => (y > .01 && co.h > .02 && debtsOf(S, co).some((d) => d !== D && d.face > 0) ? [`Section 547 looks back a year at payments to insiders, and ${co.ctrl === 'P' ? 'you are one' : 'the controller is one'}. If ${co.name} files for chapter 11 by then, its creditors can sue to have ${money(y)} of this back.`] : []);
const stub = (ai) => (ai > 5e-4 ? ` Interest to today, ${money(ai)}, follows with the quarter\u2019s coupons.` : ''); // retired paper is owed its interest to the day, and ledger.js pays it at the next close
function useProceeds(S, co, x) { for (const w of sweepsOn(S, co)) { const u = Math.min(w.left, x); w.left -= u; x -= u; } S.flags.sweeps = (S.flags.sweeps || []).filter((w) => w.left > .01); }
function runRepay(S, a) {
  const { co, boss, err } = seat(S, a); if (err) return no(err); const P = previewRepay(S, co, a); if (!P.ok) return no(P.why); const D = S.debts[a.debt], nm = D.name;
  if (P.kin) answer(S, boss, P.kin, `its ${nm} repaid above the market`);
  if (P.converts) { const n = convertNotes(S, D); mark(S, co); return { ok: true, msg: `${co.name} calls its convertible. Holders take ${shs(n)} shares rather than par.`, shares: n }; }
  const paid = Object.fromEntries(Object.keys(D.holders).map((k) => [k, P.cost * D.holders[k] / D.face])); reduceDebt(S, D, P.face, 1 + P.call); if (D.conv) hedged(S, co, -P.face / D.conv.px / co.shares); noteInsider(S, co, D, paid); if (D.rank <= RANK.L1) useProceeds(S, co, P.face); mark(S, co); markAll(S, Object.keys(paid)); return { ok: true, msg: `${co.name} retires ${money(P.face)} of its ${nm}${P.call ? ` at ${cents(1 + P.call)}` : ''}, saving ${money(P.saving)} a year.${stub(P.accr)}`, cost: P.cost, accr: P.accr };
}

const OPEN = 20; // trading days an offer for a bond stays open at the least (Rule 14e-1(a)). The next one waits for it
// A discounted cash tender. Each kind of holder has a price: what the paper would be worth to them if
// the tender succeeds and they are still holding it, plus a premium for the kind of person they are.
const HOLD = { clo: (f, R, par) => f + .015 + .14 * (1 - f) * par, mutual: (f) => f + .015, insurer: (f) => f + .03 + .05 * (1 - f), distressed: (f, R) => Math.max(f * 1.07, Math.min(1, R * 1.02)), private: (f, R, par) => f + .03 + .10 * (1 - f) * par, bankdesk: (f) => f - .005, ST: (f) => f + .01, other: (f) => f * 1.05 };
export function previewTender(S, co, a = {}) { // {debt, px (fraction of par), max? (face sought), tender? (include your own holdings)}
  co = C(S, co); const err = shut(S, co, { lmt: true }); if (err) return no(err); const D = myDebt(S, co, a.debt); if (!D || D.face <= 0 || D.kind === 'RCF') return no('Tender for which bond or loan?');
  const max = a.max === undefined ? D.face : a.max; if (!good(a.px) || a.px > 1.5) return no('Offer a price between 1 and 150 cents.'); if (!good(max)) return no('Seek how much face?');
  if (D.tnd && S.day - D.tnd.d < OPEN) return no(`The last offer for the ${D.name} went out ${S.day > D.tnd.d ? `${plural(S.day - D.tnd.d, 'trading day')} ago` : 'today'}. Holders have twenty business days to think about one (Rule 14e-1), and will not look at the next before then.`); const sold = D.tnd ? D.tnd.f * (1 - 1 / TAPE.days) ** (S.day - D.tnd.d) : 0; // those who would sell at a price have sold at it
  if (D.kind === 'TL' && D.docs?.buy === 'none') return no(`The ${D.name} has no buy-back clause. Repay it at par or amend it.`);
  const want = Math.min(max, D.face), who = root(S, a.as || 'P'), mine = (k) => root(S, k) === who, trial = Math.min(want, D.face * .9, Math.max(1e-6, co.cash / a.px)), P1 = pro(S, co, (c, X) => { X.debts[D.id].face -= trial; c.cash -= trial * a.px; }), t1 = P1.after.tranches.find((t) => t.id === D.id), fair = Math.max(D.px, t1.px), cap = 1 + callCost(S, D) + .01;
  const at = (px) => Object.keys(D.holders).map((k) => { const e = S.ents[k], kd = k === 'ST' ? 'ST' : e?.fk || 'other', hv = Math.max(D.px * .99, Math.min(cap, HOLD[kd](fair, D.rec, e?.par ?? .5))); return { id: k, name: nameOf(S, k), kind: kd, held: D.holders[k], hv, face: mine(k) && !a.tender ? 0 : D.holders[k] * Math.max(0, 1 / (1 + Math.exp((hv - px) / (k === 'ST' ? .028 : .014))) - sold) / (1 - sold) }; });
  const resp = at(a.px), offered = sum(resp, (r) => r.face), pr = Math.min(1, want / Math.max(offered, 1e-9)), face = offered * pr, cost = face * a.px; for (const r of resp) { r.face *= pr; r.share = r.face / r.held; delete r.hv; }
  const P = pro(S, co, (c, X) => { owes(S, c, D, face); X.debts[D.id].face -= face; c.cash -= cost + cost * .0025; note(c, 'one', face - cost); note(c, 'fee', cost * .0025); if (D.conv) hedged(X, c, -face / D.conv.px / co.shares); }), docs = juniorTo(S, co, D) ? documents(S, co, P, { junior: cost, skip: new Set([D.id]) }) : [], warn = [], gain = face * (1 - a.px), tax = Math.max(0, gain - Math.min(co.nol, gain * .8)) * TAX;
  const cheap = a.px < .85 && co.h > .06, exch = done(S, co, 'dx').n + face / Math.max(P.before.debt, 1e-9); // paper bought in this way lately, over all it owes
  if (t1.px > D.px + .01) warn.push(`If it works, the bonds left behind are worth about ${cents(t1.px)}. Holders have done the same sum, which is why they want more than ${cents(D.px)}.`); if (cheap) warn.push(exch > .05 ? 'The agencies will call this a distressed exchange and mark the rating accordingly.' : 'A tender this small will not trouble the agencies.'); if (pr < 1) warn.push(`Oversubscribed: acceptances would be scaled back to ${pct(pr, 0)}.`);
  warn.push(...clawed(S, co, D, a.px * toBoss(S, co, Object.fromEntries(resp.map((r) => [r.id, r.face])))));
  const lo = Math.max(.02, D.px * .94), hi = Math.max(fair * 1.12, lo + .05), curve = [...Array(9)].map((_, i) => { const px = lo + (hi - lo) * i / 8, f = Math.min(want, sum(at(px), (r) => r.face)); return { px, face: f, cost: f * px }; });
  const lim = worth(S, D), rich = a.px > lim + 1e-9 && sum(resp, (r) => (a.tender ? r.face * reach(S, who, r.id) : 0)) > face * interest(S, who, co) + .01;
  const why = rich ? `You hold more of that paper than of the shares, so the premium would go from the other holders to you. Pay no more than ${cents(lim)}, or leave your own out.` : cost * 1.0025 > co.cash - minCash(co) * .25 ? `Paying for that takes ${money(cost)}; ${co.name} can spare ${money(Math.max(0, co.cash - minCash(co) * .25))}.` : docs.some((l) => !l.ok) ? blockMsg(docs) : face < .01 ? 'At that price nobody would tender.' : null;
  return { ok: !why, why, msg: why, warn, debt: D.id, px: a.px, mkt: D.px, fair, want, face, cost, accr: face * accrued(S, D), gain, tax, saving: face * effCpn(S, D), prorate: pr, sold, exch: cheap ? exch : 0, resp, curve, docs, take: takeOf(S, who, co, P), ...strip(P) };
}
function runTender(S, a) {
  const { co, err } = seat(S, a, { lmt: true }); if (err) return no(err); const P = previewTender(S, co, a); if (!P.ok) return no(P.why); const D = S.debts[a.debt], nm = D.name, rate = accrued(S, D); let got = 0;
  const offers = P.resp.map((r) => ({ k: r.id, f: Math.min(r.held, r.face * clamp(1 + rndn(S) * .12, .5, 1.5)) })).filter((x) => x.f > 1e-6), tot = sum(offers, (x) => x.f), room = Math.max(0, (co.cash - minCash(co) * .1) / (a.px * 1.0025)), k = Math.min(1, P.want / tot, room / tot);
  const F0 = D.face, was = P.sold; const paid = {}; for (const x of offers) if (S.debts[D.id]) { const f = reduceDebt(S, D, x.f * k, a.px, 'debt', x.k); got += f; paid[x.k] = f * a.px; } noteInsider(S, co, D, paid); markAll(S, Object.keys(paid)); D.tnd = { d: S.day, f: 1 - (1 - was) * (1 - got / F0) };
  cash(S, co.id, -got * a.px * .0025, 'fee'); co.qx.fee += got * a.px * .0025; if (D.conv) hedged(S, co, -got / D.conv.px / co.shares); if (P.exch > 0) co.did = { ...co.did, dx: { d: S.day, n: P.exch, x: 0 } }; if (P.exch > .05) { co.rat = Math.max(co.rat, 18); news(S, 'exchange_offer', { co: co.name, amt: money(got), pct: pct(got / P.before.debt, 0) }, { cos: [co.id], imp: 1, facts: { swap: false, disc: true, strip: false, early: false, left: !!S.debts[D.id] } }); }
  mark(S, co); return { ok: true, msg: `${money(got)} of the ${nm} tendered at ${cents(a.px)}. ${co.name} pays ${money(got * a.px)} to erase it${a.px < 1 ? `, and books ${money(got * (1 - a.px))} of taxable forgiveness` : ''}.${stub(got * rate)}`, face: got, cost: got * a.px, accr: got * rate };
}

// ---------- convertibles ----------
export function convertNotes(S, D) { // holders exchange face for shares at the conversion price; no cash moves
  const co = S.cos[D.co], cp = D.conv.px; let n = 0;
  for (const k of Object.keys(D.holders)) {
    const f = D.holders[k], q = f / cp, e = S.ents[k] || S.cos[k], p = e?.port.debt[D.id], basis = p ? p.cost / p.q : 1, day = p?.day; moveDebt(S, k, null, D, f, basis, { noTax: true }); D.face -= f; if (k === co.id) continue; co.shares += q; n += q; // its own notes are simply cancelled
    if (!e) continue;
    if (e.kind === 'credit') cash(S, k, q * co.px * .985, 'trade'); // funds sell what they are given into the float
    else { const had = e.port.eq[co.id]?.q || 0; moveShares(S, k, co, q, basis * cp); if (!had && e.port.eq[co.id]) e.port.eq[co.id].day = day; }
  }
  D.face = 0; removeDebt(S, D); refreshControl(S, co); return n;
}
function convertibles(S) {
  for (const id in S.debts) {
    const D = S.debts[id], co = D.conv && S.cos[D.co]; if (!co || co.status !== 'public' || D.face <= 0) continue; const par = co.px / D.conv.px, left = D.mat - S.day; if (par <= 1) continue;
    // Holders convert on the eve of maturity, before a refinancing redeems them, or when the issuer
    // calls paper trading well through its strike.
    const eve = S.day % DAYS_QTR === (co.rd + DAYS_QTR - 1) % DAYS_QTR && !co.mg.manual; if (!(left <= 1 || (eve && (left < 400 || (par > 1.3 && S.day >= D.callDay))))) continue;
    const f = D.face, n = convertNotes(S, D); if (root(S, co.id) === 'P' || f > 400) wire(S, 'debt_issue', `${co.name} convertible becomes ${shs(n)} new shares`, `Holders of ${money(f)} of notes chose equity over par. The debt is gone, and everyone else owns slightly less.`, [co.id], 1);
  }
}
// ---------- manual treasury ----------
// With automatic financing off, core skips routine finance entirely. The contractual minimum still
// happens: amortisation, revolver draws to keep the lights on, and the dividend and buyback the dials ask for.
function treasury(S, co) {
  const mc = minCash(co), R = debtsOf(S, co).find((d) => d.kind === 'RCF' && d.mat > S.day);
  for (const D of debtsOf(S, co)) if (D.amort && D.face > 0) { const x = D.face * D.amort / 4; if (co.cash < x && R) drawDebt(S, R, x + mc - co.cash); if (co.cash >= x) reduceDebt(S, D, x, 1); }
  if (co.cash < mc && R) drawDebt(S, R, mc * 2 - co.cash); if (co.cash < 0) return distress(S, co, 'missed'); if (balloting(co)) return;
  const bank = debtsOf(S, co).find((d) => d.kind === 'RCF' && d.mat - S.day <= DAYS_QTR); // core never matures a revolver, so its banks must be faced here
  if (bank) { if (co.h < .15 && S.mac.cr < 4) { const f = bank.commit * .004; bank.mat = S.day + 1170; bank.name = `Revolver due ${fmtDate(S, bank.mat).slice(-4)}`; cash(S, co.id, -f, 'fee'); co.qx.fee += f; } else if (co.cash - bank.face > mc) { if (bank.face > 0) reduceDebt(S, bank, bank.face, 1); removeDebt(S, bank); } else return distress(S, co, 'maturity'); }
  if (co.dis && co.cash > mc && !debtsOf(S, co).some((d) => d.face > 0 && d.mat - S.day < DAYS_QTR)) co.dis = null;
  if (co.q.length % 4 === 0) resetDividend(S, co);
  if (co.div > 0 && co.h < .12 && co.cash - restrictedCash(S, co) > co.div * co.shares / 4 + mc) payDividend(S, co, co.div / 4);
  const spare = co.cash - restrictedCash(S, co) - mc * 3 - Math.max(0, -fcfRun(S, co)) * .5; if (spare > coRev(co) * .01 && co.mg.bb > .05 && co.h < .03 && co.status === 'public' && !co.deal) buyback(S, co, Math.min(spare * co.mg.bb, co.px * publicFloat(co) * .025), true);
  if (root(S, co.id) !== 'P') return;
  for (const D of debtsOf(S, co)) { const left = D.mat - S.day, lvl = left < DAYS_QTR + 5 ? 2 : left < DAYS_YR + 5 ? 1 : 0; if (D.face <= 0 || lvl <= (D.told || 0)) continue; D.told = lvl; inbox(S, { from: `Treasurer, ${co.name}`, subj: `${money(D.face)} falls due ${fmtMY(S, D.mat)}`, body: `The ${D.name} matures on ${fmtDate(S, D.mat)}. We hold ${money(co.cash)} of cash. You asked us not to refinance without being told, so this is us asking to be told${lvl === 2 ? ', with some urgency' : ''}.`, acts: [{ label: 'Let management refinance', act: { type: 'mg.policy', co: co.id, auto: true }, tone: 'good' }], pause: lvl === 2, exp: D.mat, cos: [co.id], kind: 'treasury' }); }
}

// ---------- equity: offerings, rights, buybacks, splits ----------
// a: {amt, how:'seo'|'rights', disc?, take?, backstop?, as?}
const standby = (disc) => .03 * clamp(1.25 - disc * 5, 0, 1); // what a bank charges for buying what is left. Three per cent of what other people have the right to at a discount of 5%, and nothing at 25%, where there is no risk in it
function issuePlan(S, co, a) {
  const how = a.how ?? 'seo', who = root(S, a.as || 'P'), px0 = how === 'rights' ? fresh(S, co).px : co.px, mc = px0 * co.shares, warn = []; if (!good(a.amt)) return no('Raise how much?');
  if (!['seo', 'rights'].includes(how)) return no('Equity is sold by follow-on offering or by rights issue.'); if (how === 'seo' && co.status !== 'public') return no(`${co.name} is not listed. Float it, or put the money in yourself.`);
  if (a.amt > mc * (how === 'seo' ? .6 : 1.5)) return no(`The market will not absorb ${money(a.amt)} from a company worth ${money(mc)}.`); if (co.deal) return no(shut(S, co, { deal: true })); const lie = unsigned(S, co); if (lie) return no(lie);
  if (how === 'seo') {
    const { d, p, q, dn, v, late } = placing(S, co, a.amt); if (v > OFFER.most + 1e-9) return no(`The market has just bought ${co.name} shares and will not absorb another ${money(a.amt)} so soon. Wait, or raise less.`); const P = pro(S, co, (c, X) => { c.shares += q; c.cash += a.amt; dealt(X, c, dn); }); if (late) warn.push(`The last offering is still being digested. This one is priced as the rest of it, ${pct(d)} under the screen.`);
    return { ok: true, why: null, warn, how, px: p, disc: d, q, amt: a.amt, fees: a.amt / .955 * .045, dilution: q / (co.shares + q), rows: [], take: takeOf(S, who, co, P), ...P };
  }
  const disc = a.disc ?? .25, tk = a.take ?? 1; if (!(typeof disc === 'number' && disc >= .05 && disc <= .7)) return no('Rights are struck at a discount of 5% to 70%.'); if (!(typeof tk === 'number' && tk >= 0 && tk <= 1)) return no('Take up between none and all of your rights.');
  const p = px0 * (1 - disc), q = a.amt / (p * .98), ratio = q / co.shares, held = sum(Object.values(co.holders)), sc = Math.min(1, co.shares / Math.max(held, 1e-9)), rows = [], purse = {};
  const can = (k) => (purse[k] ??= S.ents[k] ? (['player', 'raider'].includes(S.ents[k].kind) ? buyingPower(S, k, co) : 0) : Math.max(0, S.cos[k].cash - minCash(S.cos[k])));
  for (const k in co.holders) { const ent = co.holders[k] * sc * ratio, mine = root(S, k) === who, sub = Math.min(ent * (mine ? tk : 1), can(k) / p); purse[k] -= sub * p; rows.push({ id: k, name: nameOf(S, k), mine, ent, sub }); }
  const pe = Math.max(0, co.shares - held) * ratio, ps = co.status === 'public' ? pe * clamp(.5 + 1.3 * disc - 1.5 * co.h, .3, .95) : 0; if (pe > 1e-9) rows.push({ id: 'PUB', name: 'Public shareholders', mine: false, ent: pe, sub: ps });
  // A right to buy below the market is worth something, and it belongs to the holder whether or not he can find the price. What he leaves is paid for: by whoever takes the shares up, the
  // backstop included, or by the company, which cancels the right. So everybody ends whole at the ex-rights price (terp, costs included), families and the parents of subsidiaries too. What the
  // controller has lately knocked off the shares does not come off the right as well.
  const full = pro(S, co, (c) => { c.shares += q; c.cash += a.amt; }), terp = px0 * full.after.pps / full.before.pps, val = Math.max(0, terp * Math.exp(Math.max(0, -pressed(S, co))) - p), open = rows.find((r) => r.id === 'PUB'), left = () => q - sum(rows, (r) => r.sub); if (!a.backstop && open) open.sub += left() * .35;
  for (const r of rows) r.got = (r.ent - r.sub) * val; const rump = left(), bs = a.backstop ? rump : 0, bill = a.backstop ? sum(rows, (r) => (r.id === who ? 0 : r.got)) : 0, buyIn = a.backstop ? 0 : rump * val; if (bs * p + bill > can(who) + 1e-6) return no(`Standing behind the rump takes ${money(bs * p + bill)}. You have ${money(can(who))}.`);
  const pact = pactRights(S, co, sum(rows, (r) => (r.mine ? r.sub : 0)) + bs, sum(rows, (r) => r.sub) + bs, px0 / terp); if (pact) return no(pact);
  const sold = sum(rows, (r) => r.sub) + bs, bfee = a.backstop ? sum(rows, (r) => (r.mine ? 0 : r.ent)) * p * standby(disc) : 0, net = sold * p * .98 - bfee - buyIn, spent = sum(rows.filter((r) => r.mine), (r) => reach(S, who, r.id) * (r.sub * p - (a.backstop && r.id === who ? 0 : r.got))) + bs * p + bill; if (sold > 0 && net <= 0) return no('The company would pay more for the rights nobody uses than the new shares bring in. Take up your own, or stand behind the issue.');
  const K = bfee > 0 ? dealing(S, who, { [co.id]: -bfee, [who]: bfee }, 0) : null, P = pro(S, co, (c) => { c.shares += sold; c.cash += net; note(c, 'fee', bfee); for (const r of rows) if (r.id !== 'PUB') c.holders[r.id] = (c.holders[r.id] || 0) + r.sub; if (bs) c.holders[who] = (c.holders[who] || 0) + bs; });
  if (sold < q * .98) warn.push(`Only ${pct(sold / q, 0)} of the rights would be taken up, raising ${money(net)}. A backstop would close the gap.`);
  if (K?.rows.some((x) => x.p >= .01)) warn.push(K.warn[0]); const loans = bailout(S, who, co, net, P); if (loans) warn.push(...loans.warn);
  return { ok: sold > 0, why: sold > 0 ? null : 'Nobody would subscribe.', warn, how, px: p, px0, disc, q: sold, amt: net, fees: sold * p * .02 + bfee, bfee, terp, ratio, dilution: sold / (co.shares + sold), rows, rump: bs, right: val, bill, buyIn, kin: K, loans, take: takeOf(S, who, co, P, { spent: spent - bfee * (S.ents[who]?.tax ? 1 - PTAX.ord : 1) }), ...P }; // a person pays income tax on the fee
}
export function previewIssue(S, co, a = {}) { co = C(S, co); const err = shut(S, co); if (err) return no(err); const P = issuePlan(S, co, a); return { ...strip(P), msg: P.why }; }
function runIssue(S, a) {
  const { co, boss, err } = seat(S, a); if (err) return no(err); const P = issuePlan(S, co, a); if (!P.ok) return no(P.why);
  const his = sum(P.rows?.filter((r) => r.mine) || [], (r) => r.sub) + (P.rump || 0); if (his > 0 && boss === co.ctrl) putIn(S, co, his * P.px * .98); // what the group itself subscribed. Strangers' money is not his to dress the company with
  if (P.how === 'seo') { const r = seo(S, co, a.amt); mark(S, co); return { ok: true, msg: `${co.name} sells ${shs(r.q)} shares at ${fpx(r.p)} and banks ${money(a.amt)}. Existing holders own ${pct(P.dilution)} less of it.`, q: r.q, px: r.p }; }
  H.adjust?.(S); for (const k in S.ents) { const s = S.ents[k].port.eq[co.id]; if (s && s.q < 0) cash(S, k, s.q * (P.px0 - P.terp), 'fee'); } // short sellers owe lenders the value of the rights
  for (const r of P.rows) if (r.sub > 1e-9) issueShares(S, co, r.sub, P.px, r.id, .02); if (P.rump > 1e-9) issueShares(S, co, P.rump, P.px, boss, .02);
  for (const r of P.rows) if (r.got > 1e-9 && r.id !== 'PUB' && !(a.backstop && r.id === boss)) { const h = ent(S, r.id), x = h.port.eq[co.id], b = Math.min(r.got, x?.cost || 0); cash(S, r.id, r.got, S.cos[r.id] ? 'inv' : 'trade'); if (x) x.cost -= b; realize(S, r.id, r.got - b, x ? S.day - x.day : 0); } // sold rights come off the cost of the shares they came with
  if (P.bill > 0) { cash(S, boss, -P.bill, S.cos[boss] ? 'inv' : 'trade'); const x = ent(S, boss).port.eq[co.id]; if (x) x.cost += P.bill; } if (P.buyIn > 0) cash(S, co.id, -P.buyIn, 'eqiss');
  if (P.bfee) { cash(S, co.id, -P.bfee, 'fee'); co.qx.fee += P.bfee; cash(S, boss, P.bfee, 'inc'); if (S.ents[boss]?.tax) S.ents[boss].tax.ord += P.bfee; }
  co.px = P.terp; H.onRights?.(S, co, P.px0 / P.terp); H.onCheap?.(S, co, P.px0 / P.terp); mark(S, co); news(S, 'offering', { co: co.name, amt: money(P.amt), px: fpx(P.px) }, { cos: [co.id], imp: P.amt > 150 ? 2 : 1, facts: { how: 'rights' } });
  if (P.kin) answer(S, boss, P.kin, 'fees for standing behind a rights issue'); if (P.loans) answer(S, boss, P.loans, 'a rights issue that made his own loans good');
  return { ok: true, msg: `${co.name} raises ${money(P.amt)} by rights at ${fpx(P.px)}. Your group ends with ${pct(interest(S, boss, co))}.`, q: P.q, px: P.px };
}

// Buyback. a: {amt, how:'market'|'dutch', px? (most you will pay, dutch), tender?, consent?, as?}
const tendered = (prem) => clamp(.03 + 2.1 * prem - .9 * prem * prem, 0, .85); // share of the float that sells into a self-tender at this premium
function buybackPlan(S, co, a) {
  const how = a.how ?? 'market', who = root(S, a.as || 'P'), warn = []; if (!good(a.amt)) return no('Buy back how much?'); if (co.status !== 'public') return no(`${co.name} is not listed. Buy the shares from whoever has them.`); if (!['market', 'dutch'].includes(how)) return no('Buy in the open market or run a Dutch auction.');
  if (co.deal) return no(shut(S, co, { deal: true })); const bound = promised(S, co, 'buy'); if (bound) return no(bound); const fl = publicFloat(co), mine = Object.keys(co.holders).filter((k) => root(S, k) === who), pool = fl + (a.tender ? sum(mine, (k) => co.holders[k]) : 0), p0 = unknocked(S, co); let p = p0 * 1.006, q; if (p0 > co.px * 1.0025) warn.push(`What the company did lately took ${pct(1 - co.px / p0, 1)} off the shares, and holders will not sell to it at the difference.`);
  const ago = S.day - (co.did?.auction?.d ?? -999); if (ago < BACK.rest) return no(`${co.name} closed an auction for its own shares ${ago ? `${plural(ago, 'trading day')} ago` : 'today'}. Rule 13e-4 keeps it out of the market for ten business days afterwards.`); const got = soldBack(S, co), sells = (prem) => Math.max(0, tendered(prem) - got) / (1 - got); if (how === 'market') q = Math.min(a.amt / p, fl * onOffer(S, co)); else { const top = a.px ?? p0 * 1.2; if (!good(top) || top < p0 || top > p0 * 2) return no(`Set a maximum price between ${fpx(p0)} and ${fpx(p0 * 2)}.`); const st = (top - p0) / 40; for (let i = 0; i <= 40; i++) { p = p0 + st * i; if (sells(p / p0 - 1) * pool * p >= a.amt) break; } q = Math.min(a.amt / p, sells(p / p0 - 1) * pool); }
  if (!(q > 1e-9)) return no(how === 'market' ? `${co.name} has bought what the open market will supply for now. More comes loose with time, or at a premium by auction.` : 'At that maximum nobody would sell. Those who would have done have already sold.');
  const amt = q * p, share = how === 'dutch' ? q / pool : 0, build = (x) => pro(S, co, (c, X) => { c.shares -= q; c.cash -= amt + x; note(c, 'fee', x); if (how === 'market') dealt(X, c, Math.log(c.shares / co.shares)); if (a.tender) for (const k of mine) c.holders[k] -= co.holders[k] * share; }); let P = build(0);
  const docs = documents(S, co, P, { rp: amt }), cs = consentsFor(S, P, docs); if (cs.needed && a.consent) { P = build(cs.cost); warn.push(...(cs.kin?.warn || [])); } const sv = solvency(P.after), own = a.tender ? sum(mine, (k) => co.holders[k]) * share * p : 0;
  if (amt < a.amt * .98) warn.push(how === 'market' ? `The open market can supply ${money(amt)} without becoming a tender offer.` : `At the maximum price, holders would sell only ${money(amt)} of stock.`); if (FTWARN[sv.grade]) warn.push(FTWARN[sv.grade]);
  const t = takeOf(S, who, co, P); t.cash = own; t.total += own; if (t.pct0 <= .5 && t.pct1 > .5) warn.push('Your stake would pass 50% without your buying a share.');
  const why = P.after.cash < minCash(co) * .5 + restrictedCash(S, co) ? `That takes ${money(amt)}; ${co.name} can spare ${money(distributable(S, co))}.` : cs.needed && !cs.ok ? `${blockMsg(docs)} Its holders would lose too much to waive that.` : cs.needed && !a.consent ? `${blockMsg(docs)} Consent would cost ${money(cs.cost)}.` : sv.grade === 'insolvent' ? FTWARN.insolvent : null;
  return { ok: !why, why, warn, how, px: p, q, amt, prem: p / co.px - 1, docs, consent: cs, solvency: sv, take: t, ...P, _: { mine, share, cs, pool } };
}
export function previewBuyback(S, co, a = {}) { co = C(S, co); const err = shut(S, co, { lmt: true }); if (err) return no(err); const P = pub(buybackPlan(S, co, a)); return { ...P, msg: P.why }; }
function runBuyback(S, a) {
  const { co, boss, err } = seat(S, a, { lmt: true }); if (err) return no(err); const P = buybackPlan(S, co, a); if (!P.ok) return no(P.why); if (P._.cs.needed) payConsents(S, co, P._.cs);
  if (P.solvency.grade !== 'sound') for (const [to, amt] of [['PUB', P.amt - P.take.cash], [boss, P.take.cash]]) if (amt > 1e-6) (co.legalFT ||= []).push({ d: S.day, amt, kind: 'buyback', to, grade: P.solvency.grade });
  if (P.how === 'market') buyback(S, co, P.amt);
  else { let own = 0; if (a.tender) for (const k of P._.mine) own += retireShares(S, co, co.holders[k] * P._.share, P.px, k); retireShares(S, co, P.q - own, P.px); takeBack(S, co, P.q / P._.pool); co.did = { ...co.did, auction: { d: S.day, x: 0 } }; news(S, 'buyback', { co: co.name, amt: money(P.amt) }, { cos: [co.id], imp: 1 }); }
  mark(S, co); return { ok: true, msg: `${co.name} retires ${shs(P.q)} shares at ${fpx(P.px)}. Your group now holds ${pct(interest(S, boss, co))}.`, q: P.q, px: P.px };
}

// n new shares for each old one; n < 1 consolidates. Moves nothing of value, so everything quoted per share
// moves with it. The derivatives desk infers splits of 1.5 and up, in half steps, from shares and price, and adjusts its own contracts.
export function splitShares(S, co, n) {
  H.adjust?.(S); co.shares *= n; co.short *= n; co.adv *= n; co.vol = (co.vol || 0) * n; for (const [m, f] of [[co.tf, 'bs'], [co.mem, 'bsuk']]) if (m) for (const x of f) m[x] *= n; co.px /= n; co.p0 /= n; co.div /= n; perShare(co, 1 / n); if (co.pv?.paid?.sh) co.pv.paid.sh /= n; co.pd = co.pd.map((x) => sig(x / n, 5)); co.pw = co.pw.map((x) => sig(x / n, 5));
  for (const x of co.top || []) { x.q *= n; x.px /= n; x.g *= n; } for (const k in co.holders) co.holders[k] *= n; for (const q of co.q) { q.sh *= n; q.eps /= n; q.px /= n; }
  for (const m of [S.ents, S.cos]) for (const k in m) { const s = m[k].port.eq[co.id]; if (s) s.q *= n; }
  for (const o of S.orders) if (o.co === co.id) { o.q *= n; o.done *= n; if (o.limit) o.limit /= n; } for (const D of debtsOf(S, co)) if (D.conv) D.conv.px /= n; for (const d of S.deals) {
    if (d.stock?.co === co.id) { d.stock.ratio *= n; if (d.vs) d.vs.a0 /= n; }
    if (d.gv && d.tgt === co.id) { d.px /= n; d.cash /= n; d.p0 /= n; if (d.stock) d.stock.ratio /= n; if (d.vs) d.vs.b0 /= n; for (const f of ['ask', 'fv', 'sa0']) if (d[f] != null) d[f] /= n; if (d.own0) d.own0.q *= n; } // a letter that nobody has announced yet, and terms quoted for shares that are now another size
  } H.adjust?.(S);
}
// Consolidations are read as bad news, once: what counts is whether the shares are fewer and dearer than they were a year ago, and not how often they were cut up and glued together.
const reads = (S, co, n) => { const r = co.did?.split, k = (r && S.day - r.at < DAYS_YR ? r.k : 0) + Math.log(n); return sway(S, co, 'split', co.status === 'public' && k < -1e-6 ? -.01 : 0, { k, at: r && S.day - r.at < DAYS_YR ? r.at : S.day }); };
export function previewSplit(S, co, a = {}) {
  co = C(S, co); const err = shut(S, co, { deal: true }); if (err) return no(err); const n = a.n, m = n >= 1 ? n : 1 / n; if (!good(n) || m < 1.5 || m > (n > 1 ? 50 : 500) || Math.abs(2 * m - Math.round(2 * m)) > 1e-6) return no('Split up to 50 for 1, or consolidate up to 1 for 500, in steps of a half.');
  const px = co.px / n, warn = []; if (px < 1) warn.push('The stock would trade below a dollar.'); if (n < 1) warn.push('Reverse splits change nothing and are read as if they did.'); const s = snapshot(S, co), x = reads(S, { ...co }, n); if (Math.abs(x) > .002) warn.push(`Expect them to open about ${pct(Math.abs(x), 1)} ${x < 0 ? 'lower' : 'higher'} tomorrow.`); return { ok: true, why: null, warn, n, px, shares: co.shares * n, div: co.div / n, before: s, after: { ...s, shares: s.shares * n, pps: s.pps / n } };
}
function runSplit(S, a) {
  const { co, err } = seat(S, a, { deal: true }); if (err) return no(err); const P = previewSplit(S, co, a); if (!P.ok) return no(P.why); splitShares(S, co, a.n); reads(S, co, a.n);
  if (co.status === 'public') splitNews(S, co, a.n); return { ok: true, msg: `${co.name} ${a.n > 1 ? `splits ${sig(a.n, 3)} for 1` : `consolidates 1 for ${sig(1 / a.n, 3)}`}. There are now ${shs(co.shares)} shares at ${fpx(co.px)}.` };
}
const splitNews = (S, co, n) => (n > 1 ? wire(S, 'buyback', `${co.name} splits its stock ${sig(n, 3)} for 1`, `Each share is now ${sig(n, 3)} smaller shares. Trading volume rose on the news that nothing had happened.`, [co.id], 1) : wire(S, 'offering', `${co.name} consolidates shares 1 for ${sig(1 / n, 3)}`, 'The price rises, the count falls, and the company is worth what it was. The exchange has stopped sending letters.', [co.id], 1));

// ---------- the corner office ----------
const wage = (co, skill) => sig(clamp(.6 * Math.pow(Math.max(coRev(co), 1), .35), .3, 40) * (1 + .45 * skill), 2);
const WOBBLE = .02; // margin lost, as a share of normal, while the new regime finds the lifts
const severance = (co) => wage(co, co.ceo.skill) * (co.def?.chute ? 3 : 1.2);
const SKILL = [[.55, 'References were enthusiastic, and one of them was not paid.'], [.25, 'Referees chose words like solid. Two would hire again.'], [-.05, 'Interviews well. The record is best read quickly.'], [-.4, 'References confirmed dates of employment.'], [-9, 'One referee asked whether the call was a joke.']];
function slate(S, co) { // same four names all quarter; est is what the search firm thinks, skill is what you get
  const r = mkRng(`${S.seed}|ceo|${co.id}|${qtrIdx(S.day)}`), T = CEO_TRAITS.filter((t) => t.id !== 'caretaker'), out = [];
  for (let i = 0; i < 4; i++) { const t = T.splice(Math.floor(rnd(r) * T.length), 1)[0], skill = clamp(t.skill * .7 + rndn(r) * .3, -1, 1), est = sig(clamp(skill + rndn(r) * .22, -1, 1), 2); out.push({ i, name: `${FIRST[Math.floor(rnd(r) * FIRST.length)]} ${LAST[Math.floor(rnd(r) * LAST.length)]}`, t, skill, est }); }
  return out;
}
export function searchCeo(S, co) {
  co = asSeen(S, C(S, co)); const err = shut(S, co); if (err) return { ...no(err), candidates: [] }; const T = CEO_TRAITS.find((t) => t.id === co.ceo.trait);
  return { ok: true, why: null, warn: [], current: { name: co.ceo.name, trait: co.ceo.trait, traitName: T?.name || co.ceo.trait, blurb: co.ceo.first && root(S, co.id) === 'P' ? 'Owned it, or a part of it, until you bought it, and is still at the desk. Knows every customer by name, and which of them to ring.' : T?.blurb || '', loyal: co.ceo.loyal, tenure: (S.day - (co.ceo.since || 0)) / DAYS_YR }, severance: severance(co),
    candidates: slate(S, co).map((c) => ({ i: c.i, name: c.name, trait: c.t.id, traitName: c.t.name, blurb: c.t.blurb, est: c.est, err: .22, pay: wage(co, c.est), cost: c.t.cost, grow: c.t.grow, loyal: c.t.loyal, hint: SKILL.find(([k]) => c.est >= k)[1] })) };
}
// A new face is news once. The next one takes back what was left of the last one's welcome, so changing them every quarter does not add up.
const welcome = (S, co, c) => { const r = co.did?.ceo; if (r && r.who !== co.ceo.name) co.did = { ...co.did, ceo: { ...r, x: 0 } }; sway(S, co, 'ceo', .02 * c.est - .005, { who: c.name }); }; // call it while the old one still has the chair
export function previewHire(S, co, a = {}) {
  co = C(S, co); const R = searchCeo(S, co); if (!R.ok) return R; const c = R.candidates[a.i]; if (!c || typeof a.i !== 'number') return no('Pick one of the four candidates.');
  const bill = R.severance + c.pay, now = project(S, co), next = project(S, co, { ceo: { ...co.ceo, skill: c.est, grow: c.grow } }), who = root(S, a.as || 'P'), P = pro(S, co, (k, X) => { k.cash -= bill; note(k, 'fee', bill); for (const s of k.segs) s.mgn -= WOBBLE * IND[s.ind].mgn; welcome(X, k, c); });
  const weeks = Math.floor((S.day - (co.ceo.since || 0)) / 5), why = co.ceo.since > 0 && weeks < 13 ? `${co.ceo.name} has had the job for ${weeks < 1 ? 'less than a week' : plural(weeks, 'week')}. Boards allow a quarter, for appearances.` : bill < co.cash ? null : `${co.name} cannot afford to fire anyone: ${money(bill)} of severance and signing costs.`;
  return { ok: !why, why, msg: why, warn: ['Margins slip for about a quarter while everyone works out whom to email.'], candidate: c, severance: R.severance, signing: c.pay, now, next, delta: next.rows.map((r, i) => ({ y: r.y, ebitda: r.ebitda - now.rows[i].ebitda, eqv: r.eqv - now.rows[i].eqv })), take: takeOf(S, who, co, P), ...strip(P) };
}
function installCeo(S, co, c, imp) {
  const out = co.ceo.name, was = co.ceo.interim, bill = severance(co) + wage(co, c.est); cash(S, co.id, -bill, 'fee'); co.qx.fee += bill;
  news(S, 'ceo_out', { co: co.name, ceo: out }, { cos: [co.id], imp, facts: { fired: true, interim: false } }); welcome(S, co, c); co.ceo = { name: c.name, trait: c.t.id, skill: c.skill, cost: c.t.cost, grow: c.t.grow, loyal: c.t.loyal, since: S.day };
  for (const s of co.segs) s.mgn -= WOBBLE * IND[s.ind].mgn; news(S, 'ceo_in', { co: co.name, ceo: c.name }, { cos: [co.id], imp, facts: { interim: !!was, cutter: c.t.cost >= .6 } }); return bill;
}
function runHire(S, a) {
  const { co, err } = seat(S, a); if (err) return no(err); const P = previewHire(S, co, a); if (!P.ok) return no(P.why); 
  const out = co.ceo.name, c = slate(S, co)[a.i], bill = installCeo(S, co, c, Math.max(1, bigness(S, co))); mark(S, co); return { ok: true, msg: `${out} is out at ${co.name}. ${c.name}, ${c.t.name.toLowerCase()}, is in. The changeover costs ${money(bill)}.`, cost: bill };
}

// ---------- divisions: value, buyers, sale ----------
export const segMV = (S, seg) => segEV(S, seg) * Math.exp(IND[seg.ind].beta * S.mac.mkt); // to a buyer who does not care who owns it now
// Private assets carry a full margin requirement, so a person can spend only their excess on one.
const PE = HOUSES.slice(0, 6); // the funds that bid for divisions. The other six buy out of court (ch11.js); all twelve own private companies (priv.js)
const purseOf = (S, id) => buyingPower(S, id, { shares: 1, status: 'private', px: 10, segs: [] });
export const seenSeg = (S, co, seg) => segsSeen(S, co).find((s) => s.id === seg.id); // a division as the player knows it: from the accounts if the company is his, otherwise from the market's estimate
function affords(S, B, price, seg) { // could this company pay, borrowing if it must?
  const need = price - Math.max(0, B.cash - minCash(B) * 2 - restrictedCash(S, B)); if (need <= 0) return { ok: true, need: 0 };
  const ig = isIG(B.rat), spec = { kind: ig ? 'NOTE' : 'TL', fix: ig, rank: ig ? RANK.UN : RANK.L1, amt: need * 1.04, T: 7, use: 'cash' }, q = quoteDebt(S, B, spec), e = earns(B) + Math.max(0, seg.rev * seg.mgn);
  return { ok: q.ok && q.all < .105 && q.D1 <= Math.max(e, 0) * Math.max(IND[B.ind].lev, B.mg.lev) * 1.5, need, spec, q };
}
function fundIt(S, B, price, seg) { const f = affords(S, B, price, seg); if (!f.ok) return false; if (f.need > 0) issueDebt(S, B, f.spec, f.q); return true; }
function marketShare(S, B, seg) { // group share of an industry, counting everyone outside the game
  const r = root(S, B.id); let mine = seg.rev, all = IND[seg.ind].tam; for (const id of S.order) { const c = S.cos[id]; if (c.status === 'dead') continue; for (const s of c.segs) if (s.ind === seg.ind) { all += s.rev; if (s !== seg && root(S, id) === r) mine += s.rev; } } return mine / all;
}
// Who would turn up. Deterministic within a quarter, so asking twice gets the same room.
//   strategic  a company already in the business: pays for overlap    financial  pays what the debt markets lend
//   raider     pays with its own money and an opinion            stranger   a chief executive elsewhere who wants another leg to the stool
function bidders(S, co, seg) {
  const r = mkRng(`${S.seed}|bid|${co.id}|${seg.id}|${qtrIdx(S.day)}`), mv = segMV(S, seg), home = root(S, co.id), out = [];
  const fit = S.order.map((id) => S.cos[id]).filter((B) => B !== co && ['public', 'private'].includes(B.status) && !B.deal && B.h < .05 && !['P', home].includes(root(S, B.id)) && B.px * B.shares > mv * 1.4), inIt = (B) => B.segs.some((s) => s.ind === seg.ind && s.rev > seg.rev * .3);
  const st = fit.filter((B) => inIt(B) && marketShare(S, B, seg) < .3 && affords(S, B, mv, seg).ok), odd = rnd(r) < .4 ? fit.filter((B) => B.ceo.grow > .5 && B.segs.length < 4 && !B.segs.some((s) => s.ind === seg.ind)) : [], start = Math.floor(rnd(r) * odd.length);
  for (let i = 0; i < Math.min(12, odd.length); i++) { const B = odd[(start + i) % odd.length]; if (affords(S, B, mv, seg).ok) { out.push({ id: B.id, name: B.name, kind: 'stranger', syn: -.02 + .16 * rnd(r) * B.ceo.grow, note: `Has never run one. ${B.ceo.name} calls it an adjacency.` }); break; } }
  for (let i = 0; i < 2 && st.length; i++) { const B = st.splice(Math.floor(rnd(r) * st.length), 1)[0]; out.push({ id: B.id, name: B.name, kind: 'strategic', syn: .02 + .17 * rnd(r) + .04 * B.ceo.grow, note: `Already in ${IND[seg.ind].name.toLowerCase()}. ${B.ceo.grow > .5 ? 'The chief executive collects these.' : 'Would close one of the two head offices.'}` }); }
  const name = PE[Math.floor(rnd(r) * PE.length)]; out.push({ id: null, name, kind: 'financial', syn: clamp(-.02 - .10 * (S.mac.cr - 1) + (seg.q - .5) * .08 + .10 * (rnd(r) - .5), -.28, .08), note: S.mac.cr > 1.6 ? 'Has the equity. Is waiting to hear about the debt.' : 'Lenders have already sent them a term sheet with the name left blank.' });
  const R = Object.values(S.ents).filter((e) => e.kind === 'raider' && !e.bust && e.id !== home && e.cash > mv * .6); if (R.length && rnd(r) < (R.some((e) => e.likes?.includes(seg.ind)) ? .6 : .25)) { const e = R.find((x) => x.likes?.includes(seg.ind)) || R[Math.floor(rnd(r) * R.length)]; out.push({ id: e.id, name: e.firm || e.name, kind: 'raider', syn: -.10 + .16 * rnd(r), note: 'Asked for the data room and then for the seating plan.' }); }
  if (out.length < 3) out.push({ id: null, name: PE.find((n) => n !== name), kind: 'financial', syn: -.06 + .08 * (rnd(r) - .5) - .08 * (S.mac.cr - 1), note: 'A second fund with the same model and a different logo.' });
  const tired = S.flags.tired?.[seg.id]; if (tired && S.day - tired < DAYS_YR / 2) for (const b of out) b.syn -= .06; // a failed auction is remembered
  return out;
}
// First-lien documents want asset-sale money: all of it above a small allowance, unless reinvested within a year.
function sweepTest(S, co, net) {
  const loans = debtsOf(S, co).filter((d) => ['TL', 'RCF'].includes(d.kind) && d.rank <= RANK.L1 && d.face > .01), allow = Math.max(0, earns(co)) * .25, F = sum(loans, (d) => d.face); return { required: loans.length > 0 && net > allow, allowance: allow, amt: loans.length ? clamp(net - allow, 0, F) : 0, loans: loans.map((d) => ({ id: d.id, name: d.name, face: d.face })) };
}
function sweepNow(S, co, amt) { const T = sweepTest(S, co, 1e12), F = sum(T.loans, (l) => l.face), x = Math.min(amt, F, Math.max(0, co.cash)); if (x > 0) for (const l of T.loans) reduceDebt(S, S.debts[l.id], x * l.face / F, 1); return x; }
const saleTax = (co, gain) => Math.max(0, gain - Math.min(co.nol, Math.max(0, gain) * .8)) * TAX;
const findSeg = (co, id) => co.segs.find((s) => s.id === id);
function sellable(S, co, seg) {
  const lie = unsigned(S, co); if (lie) return lie;
  if (!seg) return 'No such division.'; if (co.segs.length < 2) return `${co.name} has only one business. Selling it is called selling the company.`;
  if (seg.silo && debtsOf(S, co).some((d) => d.silo === seg.silo && d.face > 0)) return `${seg.name} sits in an unrestricted subsidiary with its own lenders. Retire them first.`;
  return null;
}
export function segBids(S, co, segId) {
  co = C(S, co); const err = shut(S, co); if (err) return no(err); const own = findSeg(co, segId), e2 = sellable(S, co, own); if (e2) return no(e2);
  const seg = seenSeg(S, co, own), mv = segMV(S, seg), bk = segBook(co, seg).book, pool = bidders(S, co, seg), ex = pool.map((b) => mv * (1 + b.syn)).sort((a, b) => b - a), mid = ex[0] * .97, qb = pool.filter((b) => b.kind !== 'raider').sort((a, b) => b.syn - a.syn)[0], quick = mv * (1 + qb.syn) * .87;
  const P = pro(S, co, (c) => { c.segs = c.segs.filter((s) => s.id !== segId); }), net = (px) => px * .988 - saleTax(co, px - bk);
  return { ok: true, why: null, warn: [], seg: { id: seg.id, name: seg.name, ind: seg.ind, rev: seg.rev, mgn: seg.mgn, ebitda: seg.rev * seg.mgn, q: seg.q, mult: segMult(S, seg) }, mv, book: bk, contribution: P.before.ev - P.after.ev, guide: { lo: mid * .88, mid, hi: mid * 1.12 }, quick: { to: qb.id, name: qb.name, px: quick, net: net(quick) }, tax: saleTax(co, mid - bk), net: net(mid),
    sweep: sweepTest(S, co, net(mid)), sale: salesOf(S, co.id).find((x) => x.seg === seg.id) || null, bidders: pool.map((b) => ({ id: b.id, name: b.name, kind: b.kind, note: b.note, appetite: b.syn > .09 ? 'keen' : b.syn > -.02 ? 'interested' : 'browsing' })) };
}
// The price a related party pays, against what a stranger would. `harmed` is the company with the outside holders who are worst off, if any are.
function related(S, boss, seller, buyerId, px, fair) {
  const K = dealing(S, boss, { [seller.id]: px - fair, [buyerId]: fair - px }, px / fair - 1), w = K.rows[0]; return { ...K, harmed: w?.co || null, name: w?.name || null, dev: px / fair - 1, minority: w?.minority || 0, exposed: K.warn.length > 0 };
}
// Selling cheaply to yourself harms creditors as well as holders, whether or not the company is wholly owned.
export function undervalue(S, boss, seller, amt, dev) {
  const g = solvency(snapshot(S, seller)).grade; if (Math.abs(dev) > .05 && totalDebt(S, seller) > 0 && (g !== 'sound' || Math.abs(dev) > .2)) (seller.legalFT ||= []).push({ d: S.day, amt, kind: 'undervalue', to: boss, grade: g });
}
const settleKin = (S, boss, seller, buyerId, P, what) => { answer(S, boss, P.related, what); drained(S, boss, { [seller.id]: P.px - P.mv, [buyerId]: P.mv - P.px }, P.related.dev); };
// a: {seg, how:'auction'|'quick'|'direct', to?, px?, sweep:'prepay'|'reinvest', as?}
export function previewSale(S, co, a = {}) {
  co = C(S, co); const B = segBids(S, co, a.seg); if (!B.ok) return B; const seg = findSeg(co, a.seg), who = root(S, a.as || 'P'), how = a.how ?? (a.to ? 'direct' : 'auction'), warn = []; if (!['auction', 'quick', 'direct'].includes(how)) return no('Sell by auction, quickly, or to someone in particular.');
  if (a.px !== undefined && !good(a.px)) return no('Name a price.'); if (a.sweep !== undefined && !['prepay', 'reinvest'].includes(a.sweep)) return no('Proceeds are prepaid or reinvested.'); const px = how === 'quick' ? B.quick.px : a.px ?? (how === 'direct' ? B.mv : B.guide.mid); let why = null, rel = null;
  if (how === 'direct') {
    const T = C(S, a.to), mine = !!T && root(S, T.id) === root(S, co.id) || a.to === who && who === root(S, co.id); if (!T && !(has(S.ents, a.to) && a.to === who)) return no('Sell it to whom?'); if (T && (T === co || shut(S, T))) return no(T === co ? 'It already owns that.' : shut(S, T));
    if (mine) rel = related(S, root(S, co.id), co, a.to, px, B.mv); if (T && marketShare(S, T, seg) > .35) why = `The agencies would not let ${T.name} own that much of ${IND[seg.ind].name.toLowerCase()}.`;
    else if (T && mine && T.cash < px) why = `${T.name} has ${money(T.cash)}. Raise the money there first.`; else if (T && !mine) { const f = T.segs.some((s) => s.ind === seg.ind) ? 1.06 : .94; if (px > B.mv * f) why = `${T.name} would not pay ${money(px)}. Something under ${money(B.mv * f)} might get a meeting.`; else if (!affords(S, T, px, seg).ok) why = `${T.name} cannot finance it.`; } else if (!T && purseOf(S, a.to) < px + floatOf(seg)) why = `You would need ${money(px + floatOf(seg))} and can find ${money(purseOf(S, a.to))}.`;
    if (rel?.why && !why) why = rel.why; if (rel?.exposed) warn.push(`${pct(Math.abs(rel.dev), 0)} ${rel.dev < 0 ? 'below' : 'above'} what a stranger would pay. ${rel.warn[0]}`);
  }
  const bk = segBook(co, seg), gain = px - bk.book, tax = saleTax(co, gain), net = px * .988 - tax, sw = sweepTest(S, co, net), pre = sw.required && a.sweep !== 'reinvest' ? sw.amt : 0;
  const P = pro(S, co, (c, X) => { c.segs = c.segs.filter((s) => s.id !== seg.id); c.ppe -= bk.ppe; c.nwc -= bk.nwc; c.intang -= bk.intang; c.cash += net - pre; c.taxDue = (c.taxDue || 0) + tax; note(c, 'one', gain); note(c, 'fee', px * .012); const F = sum(sw.loans, (l) => l.face); if (pre) for (const l of sw.loans) { owes(S, c, S.debts[l.id], pre * l.face / F); X.debts[l.id].face -= pre * l.face / F; } });
  if (sw.required) warn.push(`This is collateral. First-lien documents sweep proceeds above ${money(sw.allowance)}: ${money(sw.amt)} goes to ${sw.loans.length > 1 ? 'the loans' : `the ${sw.loans[0].name}`} at par, or into the business within a year.`); if (seg === lead(co)) warn.push(`${seg.name} is the crown jewel. What remains is what people were tolerating to own it.`);
  if (tax > px * .08) warn.push(`Tax takes ${money(tax)} of the price, because the books carry it at ${money(bk.book)}. A spin-off would be tax-free.`); if (P.after.ebitda <= 0) warn.push('What is left does not make money.');
  return { ok: !why, why, msg: why, warn, how, to: how === 'quick' ? B.quick.to : a.to ?? null, buyer: how === 'quick' ? B.quick.name : how === 'direct' ? nameOf(S, a.to) : null, px, mv: B.mv, book: bk.book, gain, tax, net, sweep: { ...sw, prepay: pre }, contribution: B.contribution, created: px * .988 - tax - B.contribution, guide: B.guide, bidders: B.bidders, related: rel, take: takeOf(S, who, co, P), ...strip(P) };
}
function tuckIn(co) { // a division bought into an industry the buyer already serves is merged into the old one
  const s = co.segs[co.segs.length - 1], t = co.segs.find((x) => x !== s && x.ind === s.ind && !x.silo); if (!t) return; const w = t.rev + s.rev, f = Math.min(s.rev, t.rev) / w;
  for (const k of ['q', 'g', 'mgn']) t[k] = (t[k] * t.rev + s[k] * s.rev) / w; if (t.dent || s.dent) t.dent = ((t.dent || 0) * t.rev + (s.dent || 0) * s.rev) / w; t.q = Math.min(.98, t.q + .05 * f); if (s.rev > t.rev) t.name = s.name; t.rev = w; co.segs.pop();
}
const floatOf = (seg) => seg.rev * .03 + .5; // cash a division needs on its first day alone
const divLoan = (px, lever) => ({ kind: 'TL', fix: false, rank: RANK.L1, amt: px * lever, T: 7, use: 'out' });
const canLever = (S, co, seg, px, lever) => { const G = ghostCo(S, co, [seg], { cash: 1 }); return quoteDebt(G.X, G.c, divLoan(px, lever)); };
// Executes a sale. buyer: company id, person id (gets a new private company holding the division), or null for
// an unlisted fund. `lever` is the share of a person's price borrowed against the division itself.
export function closeSale(S, co, segId, buyer, price, { lever = 0, name = null, sweep = 'prepay' } = {}) {
  const seg = findSeg(co, segId), T = has(S.cos, buyer) ? S.cos[buyer] : null; if (sellable(S, co, seg)) return null; let N = null; if (T && !(root(S, T.id) !== 'P' && fundIt(S, T, price, seg)) && T.cash < price) return null;
  const bk = segBook(co, seg), tax = saleTax(co, price - bk.book), net = price * .988 - tax, sw = sweepTest(S, co, net), worth = T ? segMV(S, seg) : 0, r = sellSegment(S, co, segId, T ? T.id : null, price); if (T) { tuckIn(T); if (root(S, T.id) === 'P' && root(S, co.id) === 'P' && worth > price) putIn(S, T, worth - price); mark(S, T); }
  else if (has(S.ents, buyer)) {
    const nm = clean(name, childName(S, co, seg)), eq = price * (1 - lever) + floatOf(seg);
    N = makeCompany(S, { id: newTicker(S, nm), name: nm, ind: seg.ind, segs: [seg], hq: co.hq, desc: `Formerly a division of ${co.name}. Bought by ${nameOf(S, buyer)}.`, otherL: 0, cash: 0, tag: null, fat: fatOf(co), lax: co.lax || 0 }); Object.assign(N, { status: 'private', shares: 0, px: 10, p0: 10, adv: .001, vol: 0, ppe: bk.ppe, nwc: bk.nwc, intang: Math.max(0, price - bk.ppe - bk.nwc), rat: 13, parent: co.id });
    issueShares(S, N, sig(eq / 10, 6), 10, buyer); if (lever > 0) { const sp = divLoan(price, lever); issueDebt(S, N, { ...sp, force: true }, quoteDebt(S, N, sp)); } cash(S, N.id, -price, 'ma'); settleNew(S, N); mark(S, N);
  }
  if (tax > 0) { co.otherL += tax; co.taxDue = (co.taxDue || 0) + tax; }
  let swept = 0; if (sw.required) { if (sweep === 'reinvest') list(S, 'sweeps').push({ co: co.id, left: sw.amt, exp: S.day + DAYS_YR }); else swept = sweepNow(S, co, sw.amt); }
  S.flags.sales = (S.flags.sales || []).filter((x) => !(x.co === co.id && x.seg === segId)); mark(S, co); (S.flags.tired ||= {})[segId] = S.day; // whoever bids next knows what was just paid
  news(S, 'asset_sale', { co: co.name, who: N ? nameOf(S, buyer) : T ? T.name : name || 'a private buyer', amt: money(price) }, { cos: [co.id, ...(T ? [T.id] : N ? [N.id] : [])], imp: price > 2000 ? 2 : 1, facts: { buyer: !!(N || T || name), sweep: swept > 0 } }); return { ...r, N, swept, net, sweep: sw };
}

// ---------- auctions ----------
const book = (S, coId = null) => (S.flags.sales || []).filter((x) => !coId || x.co === coId);
// What may be shown: parties are named, but nobody's reservation price is, and a seller's reserve is his own business.
export const salesOf = (S, coId = null) => book(S, coId).map(({ pool, bids, reserve, ...x }) => ({ ...x, ...(root(S, x.co) === 'P' ? { reserve } : {}), parties: pool.map(({ syn, ...b }) => b), bids: bids.map(({ lever, ...b }) => b) }));
function openSale(S, co, seg, boss, weeks, reserve) {
  const x = { id: uid(S, 'sale'), co: co.id, seg: seg.id, name: seg.name, ind: seg.ind, by: boss, d0: S.day, weeks, exp: S.day + weeks * 5, reserve, stage: 'marketing', pool: bidders(S, co, seg).map(({ note, ...b }) => b), bids: [], mine: null, until: null }; list(S, 'sales').push(x); return x;
}
function collect(S, x, co, seg) { // sealed bids: private value, an edge for a longer process, and nerves
  const mv = segMV(S, seg) * clamp(1 + .012 * (x.weeks - 7), .96, 1.04), out = [];
  for (const b of x.pool) {
    let v = mv * (1 + b.syn) * (1 + rndn(S) * .055); if (S.cos[b.id]) { const B = S.cos[b.id]; if (!B || shut(S, B) || B.deal) continue; if (!affords(S, B, v, seg).ok) { v *= .88; if (!affords(S, B, v, seg).ok) continue; } } let lever = 0; if (b.kind === 'raider') { lever = canLever(S, co, seg, v, .5).ok ? .5 : 0; if (!(S.ents[b.id]?.cash > v * (1.05 - lever))) continue; }
    out.push({ id: b.id, name: b.name, kind: b.kind, px: sig(v, 4), lever });
  }
  if (x.mine) { const T = S.cos[x.mine.eid], ok = T ? !shut(S, T) && T.cash >= x.mine.px : purseOf(S, x.mine.eid) >= x.mine.px + floatOf(seg); if (ok) out.push({ id: x.mine.eid, name: nameOf(S, x.mine.eid), kind: 'player', px: x.mine.px }); }
  return out.sort((a, b) => b.px - a.px);
}
function runSales(S) {
  for (const x of [...(S.flags.sales || [])]) {
    const co = S.cos[x.co], seg = co && findSeg(co, x.seg), drop = () => { S.flags.sales = S.flags.sales.filter((y) => y !== x); }; const lie = co && unsigned(S, co); if (lie && (x.stage === 'bids' ? S.day <= x.until : S.day < x.exp)) continue; if (!co || shut(S, co) || sellable(S, co, seg) || root(S, co.id) !== x.by) { drop(); if (lie) inbox(S, { from: 'Harcastle Morrow & Co.', subj: `The sale of ${x.name} is off`, body: `The bidders asked for a letter from the auditors of ${co.name}, and there is none to be had. We would begin again once the accounts have been put right.`, cos: [co.id], kind: 'sale', pause: false }); continue; } const you = root(S, co.id) === 'P';
    if (x.stage === 'bids') { if (S.day > x.until) { drop(); (S.flags.tired ||= {})[x.seg] = S.day; S.log.push({ d: S.day, t: `Bids for ${x.name} lapsed unanswered.` }); } continue; }
    if (S.day < x.exp) continue; const bids = collect(S, x, co, seg), ok = bids.filter((b) => b.px >= x.reserve);
    if (!ok.length) { drop(); (S.flags.tired ||= {})[x.seg] = S.day; sway(S, co, 'sale', -.01); EV.reprice(S, [co.id]); if (you) inbox(S, { from: 'Harcastle Morrow & Co.', subj: `No takers for ${x.name}`, body: `${bids.length ? `The best bid was ${money(bids[0].px)}, short of your reserve of ${money(x.reserve)}.` : 'Nobody bid.'} We would let the business rest for two quarters. Buyers remember.`, cos: [co.id], kind: 'sale', pause: false }); continue; }
    if (!you) { // the board takes the money
      let won = null; for (const b of ok) { won = closeSale(S, co, x.seg, b.id, b.px, { lever: b.lever || 0, name: b.id ? null : b.name }); if (won) { if (x.mine) inbox(S, { from: 'Harcastle Morrow & Co.', subj: b.kind === 'player' ? `You have bought ${x.name}` : `Outbid for ${x.name}`, body: b.kind === 'player' ? `Your ${money(b.px)} was the highest bid. The next was ${ok[1] ? money(ok[1].px) : 'nobody'}. Congratulations are customary at this point.` : `${b.name} paid ${money(b.px)}. You offered ${money(x.mine.px)}.`, cos: [co.id, ...(won.N ? [won.N.id] : [])], kind: 'sale', pause: b.kind === 'player' }); break; } } if (!won) drop(); continue;
    }
    x.stage = 'bids'; x.bids = ok; x.until = S.day + 10; const bk = segBook(co, seg).book, sw = sweepTest(S, co, ok[0].px * .988 - saleTax(co, ok[0].px - bk)), act = (i, sweep) => ({ type: 'mg.sellseg', co: co.id, seg: x.seg, sale: x.id, i, ...(sweep ? { sweep } : {}) });
    inbox(S, { from: 'Harcastle Morrow & Co.', subj: `Bids are in for ${x.name}`, body: `${ok.map((b) => `${b.name}: ${money(b.px)}, or ${money(b.px * .988 - saleTax(co, b.px - bk))} after fees and tax.`).join(' ')} We value the business at ${money(segMV(S, seg))}.${sw.required ? ` First-lien lenders are owed ${money(sw.amt)} of the proceeds, unless you promise to reinvest within a year.` : ''} The bids stand for ten trading days.`, acts: [...ok.slice(0, 3).map((b, i) => ({ label: `Sell to ${b.name}`, act: act(i), tone: i ? undefined : 'good' })), ...(sw.required ? [{ label: `Sell to ${ok[0].name} and promise to reinvest`, act: act(0, 'reinvest') }] : []), { label: 'Keep the business', act: { type: 'mg.auction', co: co.id, seg: x.seg, cancel: true }, tone: 'bad' }], exp: x.until, cos: [co.id], kind: 'sale' });
  }
}
function runAuction(S, a) {
  const { co, boss, err } = seat(S, a, { deal: true }); if (err) return no(err); const on = book(S, co.id).find((x) => x.seg === a.seg); if (a.cancel) { if (!on) return no('There is no auction to call off.'); S.flags.sales = S.flags.sales.filter((x) => x !== on); (S.flags.tired ||= {})[on.seg] = S.day; return { ok: true, msg: `${co.name} keeps ${on.name}. The bankers will send a bill for their enthusiasm.` }; }
  if (on) return no(`${on.name} is already on the block.`); const P = previewSale(S, co, { ...a, how: 'auction', px: undefined, sweep: undefined }); if (!P.ok) return no(P.why); const w = a.weeks ?? 7, rs = a.reserve ?? 0; if (!(typeof w === 'number' && w >= 5 && w <= 10)) return no('An auction takes five to ten weeks.'); if (!(typeof rs === 'number' && rs >= 0 && isFinite(rs))) return no('Set a reserve price, or none.');
  const x = openSale(S, co, findSeg(co, a.seg), boss, Math.round(w), rs); if (co.status === 'public') wire(S, 'asset_sale', `${co.name} puts ${x.name} up for sale`, 'Bankers have been hired and a brochure is being photographed. The business is described as non-core, a word nobody had used about it before.', [co.id], 1);
  return { ok: true, msg: `${x.name} is on the block. Bids are due ${fmtDate(S, x.exp)}; ${plural(x.pool.length, 'party').replace('partys', 'parties')} have asked for the book.`, sale: x.id, exp: x.exp };
}
function runSell(S, a) {
  const { co, boss, err } = seat(S, a, { deal: true }); if (err) return no(err); const sweep = a.sweep ?? 'prepay'; if (!['prepay', 'reinvest'].includes(sweep)) return no('Proceeds are prepaid or reinvested.');
  if (a.sale !== undefined) { // accept a sealed bid
    const x = book(S, co.id).find((y) => y.id === a.sale && y.seg === a.seg), b = x?.stage === 'bids' ? x.bids[a.i ?? 0] : null; if (!b) return no('That bid is no longer open.'); const r = closeSale(S, co, x.seg, b.id, b.px, { lever: b.lever || 0, name: b.id ? null : b.name, sweep }); if (!r) { x.bids = x.bids.filter((y) => y !== b); return no(`${b.name} could not find the money.`); }
    return { ok: true, msg: sold(co, x.name, b.name, b.px, r, sweep), px: b.px, net: r.net, swept: r.swept };
  }
  const P = previewSale(S, co, { ...a, how: a.to ? 'direct' : 'quick', px: a.to ? a.px : undefined }); if (!P.ok) return no(P.why); const nm = findSeg(co, a.seg).name, r = closeSale(S, co, a.seg, P.to, P.px, { name: P.to ? null : P.buyer, sweep }); if (!r) return no(`${P.buyer} could not find the money.`);
  if (P.related) settleKin(S, boss, co, P.to, P, `sale of ${nm}`); return { ok: true, msg: sold(co, nm, P.buyer, P.px, r, sweep), px: P.px, net: r.net, swept: r.swept, newco: r.N?.id || null };
}
const sold = (co, nm, who, px, r, sweep) => `${co.name} sells ${nm} to ${who} for ${money(px)}, about ${money(r.net)} after fees and tax.${r.swept > 0 ? ` ${money(r.swept)} goes straight to the first-lien lenders.` : r.sweep.required && sweep === 'reinvest' ? ` ${money(r.sweep.amt)} must be reinvested within a year or handed over.` : ''}`;
// Bid in somebody else's auction, personally or through a company. a: {sale, px, as}
function runBid(S, a) {
  const x = book(S).find((y) => y.id === a.sale), T = C(S, a.as), who = root(S, a.as); if (!x || x.stage !== 'marketing') return no('That auction has closed.'); if (who === x.by) return no('You are the seller.'); if (!good(a.px)) return no('Bid how much?'); if (T && shut(S, T)) return no(shut(S, T));
  const seg = findSeg(S.cos[x.co], x.seg), have = T ? T.cash : purseOf(S, a.as) - floatOf(seg); if (have < a.px) return no(`${T ? T.name : 'You'} cannot cover that: ${money(have)} available.`); if (T && marketShare(S, T, seg) > .35) return no('The agencies would block it. Your counsel has saved you the filing fee.');
  x.mine = { eid: a.as, px: a.px }; return { ok: true, msg: `Sealed bid of ${money(a.px)} lodged for ${x.name}. Envelopes open ${fmtDate(S, x.exp)}.` };
}

// ---------- buying a division from someone else ----------
function askFor(S, co, seg) { // what the board would need to hear before it called a meeting
  const r = mkRng(`${S.seed}|ask|${co.id}|${seg.id}|${qtrIdx(S.day)}`), P = pro(S, co, (c) => { c.segs = c.segs.filter((s) => s.id !== seg.id); }), core = seg.id === lead(co).id, odd = IND[seg.ind].sec !== IND[lead(co).ind].sec;
  return Math.max(segMV(S, seg), P.before.ev - P.after.ev) * (1.07 + .20 * rnd(r) + (core ? .45 : odd ? -.05 : .03) - (co.h > .06 ? .14 : 0) + (co.tag === 'family' ? .08 : 0) + (S.ents[root(S, co.id)]?.kind === 'raider' ? .06 : 0));
}
export function previewBuySeg(S, a = {}) { // {co: seller, seg, px, as: buyer company or person, lever? (people only)}
  const co = C(S, a.co), err = shut(S, co, { deal: true }); if (err) return no(err); const seg = findSeg(co, a.seg), e2 = sellable(S, co, seg); if (e2) return no(e2); const by = a.as || 'P', T = C(S, by), who = root(S, by); if (!T && !S.ents[by]) return no('Who is buying?'); if (T === co) return no('It already owns that.');
  const sn = seenSeg(S, co, seg), r = mkRng(`${S.seed}|hint|${co.id}|${seg.id}|${qtrIdx(S.day)}`), hint = sig(askFor(S, co, sn) * (1 + .14 * (rnd(r) - .5)), 2), mv = segMV(S, sn), px = a.px ?? hint, lever = T ? 0 : a.lever ?? 0; if (!good(px)) return no('Offer a price.'); if (!(typeof lever === 'number' && lever >= 0 && lever <= .65)) return no('Lenders will advance up to 65% against a single division.');
  const have = T ? T.cash - minCash(T) * .5 : purseOf(S, by), need = px * (1 - lever) + (T ? 0 : floatOf(seg)), key = `${co.id}|${seg.id}`, last = S.flags.asked?.[key], mine = root(S, co.id) === who, bk = segBook(co, seg), warn = []; let why = null, before = null, after = null, take = null;
  const loan = lever > 0 ? canLever(S, co, sn, px, lever) : null; if (loan) warn.push(`The division would carry ${money(px * lever)} of its own debt at about ${pct(loan.all)}.`);
  if (T && shut(S, T)) why = shut(S, T); else if (loan && !loan.ok) why = loan.why; else if (!mine && last != null && S.day - last < 20) why = `${co.name} said no recently. Let twenty days pass before asking again.`; else if (need > have + 1e-6) why = `${T ? T.name : 'You'} would need ${money(need)} and can find ${money(Math.max(0, have))}.`; else if (T && marketShare(S, T, seg) > .35) why = `The agencies would not let ${T.name} own that much of ${IND[seg.ind].name.toLowerCase()}.`;
  if (T) { const P = pro(S, T, (c, X) => { c.segs.push({ ...sn, silo: null }); tuckIn(c); c.cash -= px; c.ppe += bk.ppe; c.nwc += bk.nwc; c.intang += Math.max(0, px - bk.ppe - bk.nwc); }); before = P.before; after = P.after; take = takeOf(S, who, T, P); }
  if (px > mv * 1.15) warn.push(`${pct(px / mv - 1, 0)} over market value. The gap has a name, and it is goodwill.`); const rel = mine ? related(S, who, co, by, px, mv) : null; if (rel?.why && !why) why = rel.why; if (rel?.exposed) warn.push(rel.warn[0]);
  return { ok: !why, why, msg: why, warn, seller: co.id, seg: { id: seg.id, name: seg.name, ind: seg.ind, rev: seg.rev, mgn: sn.mgn, ebitda: seg.rev * sn.mgn }, px, mv, multiple: px / Math.max(seg.rev * sn.mgn, 1e-6), hint, view: hint > px * 1.05 ? `They would pick up the phone nearer ${money(hint)}.` : 'That is about where they would pick up the phone.', odds: mine ? 1 : clamp(.5 + (px / hint - 1) * 7, .02, .98), need, have, share: marketShare(S, T || { id: by }, seg), related: rel, before, after, take };
}
function runBuySeg(S, a) {
  const co = C(S, a.co); const P = previewBuySeg(S, a); if (!P.ok) return no(P.why); if (a.px === undefined) return no('Offer a price.'); const seg = findSeg(co, a.seg), nm = seg.name, mine = root(S, co.id) === root(S, a.as);
  if (!mine && P.px < askFor(S, co, seg)) { (S.flags.asked ||= {})[`${co.id}|${seg.id}`] = S.day; return { ok: true, accepted: false, msg: `${co.name} thanks you for your interest in ${nm} and declines. ${P.view}` }; }
  const r = closeSale(S, co, seg.id, a.as, P.px, { lever: a.lever ?? 0, name: S.cos[a.as] ? null : a.name }); if (!r) return no('The financing fell through before the ink arrived.'); if (P.related) settleKin(S, root(S, a.as), co, a.as, P, `purchase of ${nm}`);
  if (S.cos[a.as]) useProceeds(S, S.cos[a.as], P.px); return { ok: true, accepted: true, msg: `${co.name} accepts ${money(P.px)} for ${nm}. ${r.N ? `It now trades privately as ${r.N.name}, and it is yours.` : `${S.cos[a.as].name} takes the keys.`}`, newco: r.N?.id || null, px: P.px };
}

// ---------- spin-offs ----------
// a: {segs:[ids], debt (raised at the new company and paid up to the parent), name?, consent?, as?}
function spinPlan(S, co, a) {
  const ids = Array.isArray(a.segs) ? [...new Set(a.segs)] : typeof a.segs === 'string' ? [a.segs] : [], segs = co.segs.filter((s) => ids.includes(s.id)); if (!segs.length || segs.length !== ids.length) return no('Spin off which divisions?'); if (segs.length === co.segs.length) return no('Something has to stay behind.'); const bound = promised(S, co, 'spin'); if (bound) return no(bound);
  for (const s of segs) { const e = sellable(S, co, s); if (e) return no(e); } const debt = a.debt ?? 0; if (!(typeof debt === 'number' && debt >= 0 && isFinite(debt))) return no('Give the new company how much debt?');
  const who = root(S, a.as || 'P'), top = [...segs].sort((x, y) => y.rev - x.rev)[0], rev = coRev({ segs }), seedCash = Math.min(rev * .025 + .3, Math.max(0, co.cash) * .5), warn = [], name = clean(a.name, childName(S, co, top));
  // The child as it would exist the morning after: same holders, its share of liabilities, its own debt.
  const { X, c: kid } = ghostCo(S, co, segs, { name, cash: seedCash, otherL: co.otherL * .15 }), alone = measure({ X, c: kid }), lev = debt / Math.max(alone.ebitda, 1e-6), ig = lev < IND[top.ind].lev * .8 && isIG(alone.rat), sp = { kind: ig ? 'NOTE' : 'TL', fix: ig, rank: ig ? RANK.UN : RANK.L1, amt: debt, T: 7, use: 'out' }, q = debt > 0 ? quoteDebt(X, kid, sp) : null, up = debt * (1 - (q?.fee || 0)), costs = alone.ev * .008;
  if (q) { X.debts._new = ghostDebt(X, kid, { kind: sp.kind, face: debt, rank: sp.rank, fix: ig, cpn: q.cpn, mat: S.day + 1820 }); kid.debt.push('_new'); } const child = measure({ X, c: kid });
  const build = (x) => pro(S, co, (c) => { c.segs = c.segs.filter((s) => !ids.includes(s.id)); c.ppe -= kid.ppe; c.nwc -= kid.nwc; c.intang -= kid.intang; c.otherL *= .85; c.cash += up - seedCash - costs - x; note(c, 'fee', costs + x); }); let P = build(0);
  const docs = documents(S, co, P, { rp: child.eqv }), cs = consentsFor(S, P, docs); if (cs.needed && a.consent) { P = build(cs.cost); warn.push(...(cs.kin?.warn || [])); } const sv = solvency(P.after); let why = null;
  if (q && !q.ok) why = `${name}: ${q.why}`; else if (P.after.cash < 0) why = `The parent cannot spare ${money(seedCash + costs)} to set it up.`; else if (cs.needed && !cs.ok) why = `${blockMsg(docs)} Its holders would lose too much to waive that.`; else if (cs.needed && !a.consent) why = `${blockMsg(docs)} Consent would cost ${money(cs.cost)}.`; else if (sv.grade === 'insolvent') why = FTWARN.insolvent;
  if (FTWARN[sv.grade]) warn.push(FTWARN[sv.grade]); if (child.lev > IND[top.ind].lev * 1.6 && debt > 0) warn.push(`${name} would start life at ${mult(child.lev)} EBITDA. Children seldom thank you for this.`); if (segs.includes(lead(co))) warn.push('You are spinning off the main business and keeping the rest.');
  const t = takeOf(S, who, co, P), kidStake = t.pct0 * child.eqv; t.stake1 += kidStake; t.total += kidStake;
  return { ok: !why, why, warn, name, segs: segs.map((s) => ({ id: s.id, name: s.name, ind: s.ind, rev: s.rev })), debt, quote: q && { cpn: q.cpn, all: q.all, fee: q.fee, rank: q.rank, rankName: rankName(q.rank) }, upstream: up, seedCash, costs, child, sotp: { together: P.before.eqv, apart: P.after.eqv + child.eqv, gain: P.after.eqv + child.eqv - P.before.eqv }, docs, consent: cs, solvency: sv, take: t, ...P, _: { ids, sp, cs } };
}
export function previewSpin(S, co, a = {}) { co = C(S, co); const err = shut(S, co, { deal: true, lmt: true }); if (err) return no(err); const P = pub(spinPlan(S, co, a)); return { ...P, msg: P.why }; }
function doSpin(S, co, P, boss) {
  if (P._.cs.needed) payConsents(S, co, P._.cs); if (P.solvency.grade !== 'sound') recordFT(S, co, P.child.eqv, 'spinoff', boss, P.solvency.grade);
  const px0 = co.px, N = spinOff(S, co, P._.ids, { name: P.name, cashIn: P.seedCash }); N.boardBy = co.boardBy; N.status = co.status; cash(S, co.id, -P.costs, 'fee'); co.qx.fee += P.costs;
  if (P.debt > 0) { N.liq = 3; N.px = N.p0 = 1; issueDebt(S, N, { ...P._.sp, force: true }, { ...quoteDebt(S, N, P._.sp) }); const up = N.cash - P.seedCash; cash(S, N.id, -up, 'ma'); cash(S, co.id, up, 'ma'); }
  // R: false accounts nobody has found yet, and the division takes its share of them along
  distributeSpin(S, co, N); const R = boss === 'P' && S.flags.evt?.rot?.[co.id]; if (R) S.flags.evt.rot[N.id] = { ...R, at: S.day }; mark(S, N); mark(S, co); const f = clamp(co.px / Math.max(px0, .01), .05, 1); co.pd = co.pd.map((x) => sig(x * f, 5)); co.pw = co.pw.map((x) => sig(x * f, 5)); // charts are quoted ex-distribution, as real ones are
  S.flags.sales = (S.flags.sales || []).filter((x) => !(x.co === co.id && P._.ids.includes(x.seg))); if (co.status === 'public') news(S, 'spinoff', { co: co.name, ceo: co.ceo.name, amt: money(N.px * N.shares) }, { cos: [co.id, N.id], imp: Math.max(1, bigness(S, co)), facts: { debt: P.debt > 0 } }); return N;
}
function runSpin(S, a) {
  const { co, boss, err } = seat(S, a, { deal: true, lmt: true }); if (err) return no(err); const P = spinPlan(S, co, a); if (!P.ok) return no(P.why); const N = doSpin(S, co, P, boss);
  return { ok: true, msg: `${N.name} (${N.id}) is on its own, worth ${money(N.px * N.shares)}${P.debt > 0 ? ` and owing ${money(P.debt)}` : ''}. Holders of ${co.name} received one share for each they own.`, newco: N.id };
}

// ---------- flotation ----------
// Window: 1 is an ordinary market; under .5 the calendar is empty.
export function ipoWindow(S) { const m = S.mac, x = clamp(1.12 - Math.max(0, m.vix - 16) * .022 - Math.max(0, m.cr - 1) * .22 + m.mkt * .5, 0, 1.3); return { x, open: x >= .5, text: x >= 1 ? 'Investors are asking for allocations.' : x >= .75 ? 'The window is open.' : x >= .5 ? 'The window is open a crack. Bring a discount.' : 'The window is shut. Bankers are describing this as an opportunity to prepare.' }; }
// a: {amt (primary, $m), sec (share of the owner's holding to sell, 0-1), px?, as?}. px and share counts are after any pre-IPO split.
function ipoPlan(S, co, a) {
  if (co.status !== 'private') return no(`${co.name} is already listed.`); const amt = a.amt ?? 0, sec = a.sec ?? 0; if (!(typeof amt === 'number' && amt >= 0 && isFinite(amt)) || !(typeof sec === 'number' && sec >= 0 && sec <= 1)) return no('Raise a positive amount, and sell between none and all of your holding.'); if (amt + sec <= 0) return no('An offering has to offer something.');
  const boss = root(S, co.id), who = root(S, a.as || 'P'), seller = Object.keys(co.holders).filter((k) => root(S, k) === boss).sort((x, y) => co.holders[y] - co.holders[x])[0], W = ipoWindow(S), late = owedLater(co), list_ = (c) => { relist(c); c.otherL += late; }, s0 = pro(S, co, list_).after, warn = []; if (s0.eqv < 40) return no(`${co.name} is worth about ${money(s0.eqv)}. Exchanges want $40m.`); if (sec > 0 && !seller) return no('Nobody has shares to sell.');
  const raw = s0.eqv / co.shares, n = raw < 8 || raw > 80 ? sig(raw / 20, 3) : 1, sh = co.shares * n, fair = raw / n, mid = fair * (.78 + .10 * Math.min(1, W.x)), px = a.px ?? sig(mid, 3), range = { lo: mid * .92, hi: mid * 1.08 }; if (!good(px)) return no('Name a price.');
  const q1 = amt / (px * .945), q2 = sec * (co.holders[seller] || 0) * n, free = (Math.max(0, sh - sum(Object.values(co.holders)) * n) + q1 + q2) / (sh + q1), cover = W.x * 1.6 * Math.pow(fair / px, 7) / (1 + 1.4 * (q1 + q2) / (sh + q1)); // times subscribed
  const P = pro(S, co, (c) => { list_(c); c.shares = sh + q1; for (const k in c.holders) c.holders[k] *= n; if (q2) c.holders[seller] -= q2; c.cash += amt; }), cashOut = q2 * px * .945, t = takeOf(S, who, co, P); if (seller === who) { t.cash = cashOut; t.total += cashOut; } else if (sec > 0) { t.up = cashOut * (S.cos[seller] ? interest(S, who, S.cos[seller]) : 0); t.total += t.up; }
  const why = !W.open ? W.text : free < .15 ? `Only ${pct(free, 0)} would trade. The exchange wants 15%.` : amt > s0.eqv * .8 ? 'Nobody buys a company that is mostly its own offering.' : cover < 1 ? `At ${fpx(px)} the book is ${mult(cover)} covered. It would not price.` : null; if (px < mid * .97) warn.push(`That leaves ${money((fair - px) * (q1 + q2))} on the table, to be collected by people you have never met.`); if (t.pct0 > .5 && t.pct1 <= .5) warn.push('You would no longer hold a majority.');
  warn.push(`Being listed costs about ${money(listingBill(co))} a year in auditors, insurance and people to talk to analysts. Off the exchange it pays none of that. The price allows for it.`, 'Your remaining shares are locked up for 26 weeks.'); if (late > .05) warn.push(`${co.name} still owes its old owner up to ${money(co.pv.earn.max)}, and that falls due in full on the day. The price allows for it.`); if (co.pv && boss === 'P') warn.push('Whoever buys the whole of it later will count from the day of the listing, and pay the full premium after a year and a half.'); return { ok: !why, why, warn, window: W, fair, range, px, split: n, primary: q1, secondary: q2, amt, proceeds: cashOut, fees: (q1 + q2) * px * .055, cover, free, seller, pop: fair / px - 1, take: t, ...P };
}
export function previewIpo(S, co, a = {}) { co = C(S, co); const err = shut(S, co, { deal: true, lmt: true }); if (err) return no(err); const P = strip(ipoPlan(S, co, a)); return { ...P, msg: P.why }; }
function runIpo(S, a) {
  const { co, boss, err } = seat(S, a, { deal: true, lmt: true }); if (err) return no(err); const P = ipoPlan(S, co, a); if (!P.ok) return no(P.why); const wait = co.pv && H.beforeFloat?.(S, co); if (wait) return { ok: true, held: true, msg: wait }; if (P.split !== 1) splitShares(S, co, P.split); goPublic(S, co, P.primary, P.seller, P.secondary, P.px); mark(S, co); co.p0 = P.px; co.pd = [P.px]; co.pw = [P.px]; // the chart begins here
  co.lock = { until: S.day + 130, who: Object.keys(co.holders).filter((k) => root(S, k) === boss) };
  news(S, 'ipo', { co: co.name, t: co.id, amt: money((P.primary + P.secondary) * P.px), px: fpx(P.px), ind: IND[co.ind].name.toLowerCase() }, { cos: [co.id], imp: Math.max(1, bigness(S, co)) }); return { ok: true, msg: `${co.name} lists at ${fpx(P.px)} and opens at ${fpx(co.px)}. It keeps ${money(P.amt)}${P.proceeds > 0 ? `; the seller takes ${money(P.proceeds)}` : ''}. Your group holds ${pct(interest(S, boss, co))}.`, px: P.px, open: co.px };
}

// ---------- start-ups ----------
// Most of the money becomes premises and payroll. What comes back depends on two draws nobody can see:
// quality and early growth. Expected value is about the market's; the typical outcome barely returns the money.
const LOTTERY = [{ p: .12, name: 'Breakout', q: [.80, .95], g: [.95, 1.40] }, { p: .30, name: 'Going concern', q: [.50, .72], g: [.40, .65] }, { p: .33, name: 'Lifestyle business', q: [.30, .48], g: [.12, .28] }, { p: .25, name: 'Learning experience', q: [.08, .22], g: [-.15, .05] }];
const seedRev = (I, amt) => amt * .20 / Math.max(I.mgn * I.mult, I.floor * .6);
const infantSeg = (ind, rev, q, g) => ({ id: '_s', ind, name: IND[ind].name, rev, q, g, mgn: -.25 * IND[ind].mgn, silo: null });
export function previewStartup(S, a = {}) { // {ind, amt, name?, as: person or company}
  const I = has(IND, a.ind) ? IND[a.ind] : null, by = a.as || 'P', T = S.cos[by] || null; if (!I) return no('Start a business in which industry?'); if (!T && !S.ents[by]) return no('Who is paying?'); if (T && shut(S, T)) return no(shut(S, T)); if (!good(a.amt) || a.amt < 1) return no('A business needs at least $1m, and a sandwich shop only just gets by on that.');
  const top = Math.min(1000, I.tam * .008), have = T ? T.cash - minCash(T) : purseOf(S, by); if (a.amt > top) return no(`Nobody can usefully spend more than ${money(top)} starting a business in ${I.name.toLowerCase()}.`);
  const why = a.amt > have + 1e-6 ? `${T ? T.name : 'You'} can find ${money(Math.max(0, have))}.` : null, rev = seedRev(I, a.amt), out = LOTTERY.map((o) => {
    const co = { id: '_new', ind: I.id, segs: [infantSeg(I.id, rev, (o.q[0] + o.q[1]) / 2, (o.g[0] + o.g[1]) / 2)], debt: [], port: { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] }, holders: {}, shares: a.amt / 10, short: 0, cash: a.amt * .55, otherL: 0, ppe: a.amt * .25, nwc: 0, intang: a.amt * .2, nol: 0, silos: {}, unenc: .08, hid: 0, sent: 0, flow: 0, h: .01, liq: 5, cf: {}, q: [], mg: { capex: 1, cost: 0, rnd: 1, pay: 0, bb: 0, lev: 0, auto: true }, ceo: { skill: 0, grow: .3 }, small: true, status: 'private', px: 10 };
    const X = { ...S, cos: { ...S.cos, _new: co } }, R = project(X, co); return { name: o.name, p: o.p, rev5: R.rows[2].rev, ebitda5: R.rows[2].ebitda, val1: R.rows[0].eqv, val3: R.rows[1].eqv, val5: R.rows[2].eqv, multiple: R.rows[2].eqv / a.amt, burn: Math.min(0, ...R.path.map((r) => r.cum)) };
  }), ev = sum(out, (o) => o.p * o.val5); return { ok: !why, why, msg: why, warn: [`${pct(sum(out.filter((o) => o.multiple < 1), (o) => o.p), 0)} of these are worth less after five years than was put into them.`], ind: I.id, amt: a.amt, rev0: rev, outcomes: out, expected5: ev, irr: Math.pow(Math.max(ev, 1e-6) / a.amt, 1 / 5) - 1, max: top };
}
function runStartup(S, a) {
  const P = previewStartup(S, a); if (!P.ok) return no(P.why); const I = IND[P.ind], o = pickW(S, LOTTERY, (x) => x.p), nm = clean(a.name, EV.newName?.(S, I.id) || `${pick(S, LAST)} ${I.name.split(' ')[0]}`), seg = { ...newSeg(S, I.id, I.name, P.rev0, .5), ...infantSeg(I.id, P.rev0, rrange(S, ...o.q), rrange(S, ...o.g)) }; seg.id = uid(S, 's');
  const N = makeCompany(S, { id: newTicker(S, nm), name: nm, ind: I.id, segs: [seg], desc: `Founded by ${nameOf(S, a.as)} with ${money(a.amt)} and a slide deck.`, otherL: 0, cash: 0, fat: OVERHEAD.base, lax: 0 }); Object.assign(N, { status: 'private', shares: 0, px: 10, p0: 10, adv: .001, vol: 0, ppe: a.amt * .25, intang: a.amt * .20, nwc: 0, rat: 15, startup: S.day }); N.mg.pay = N.mg.bb = 0; N.def = { pill: 0, stag: false, chute: 0 };
  issueShares(S, N, a.amt / 10, 10, a.as); cash(S, N.id, -a.amt * .45, 'capex'); settleNew(S, N); mark(S, N); if (S.cos[a.as]) useProceeds(S, S.cos[a.as], a.amt);
  return { ok: true, msg: `${N.name} opens its doors with ${money(a.amt)}, ${money(P.rev0)} of revenue in prospect, and a mission statement.`, newco: N.id };
}

// ---------- orderly liquidation ----------
// Sell everything at a hurried price, pay everyone in order, hand back the rest. Only for the solvent.
export function previewLiquidate(S, co, a = {}) {
  co = C(S, co); const err = shut(S, co, { deal: true, lmt: true }) || unsigned(S, co); if (err) return no(err); const who = root(S, a.as || 'P'), hc = clamp(.08 + .05 * S.mac.cr, .10, .25), P = co.port;
  const subs = Object.keys(P.eq).filter((k) => S.cos[k].status === 'private' || pos(S, co.id, k) > S.cos[k].shares * .5); if (subs.length) return no(`${co.name} controls ${subs.map((k) => S.cos[k].name).join(', ')}. Sell, float or fold ${subs.length > 1 ? 'them' : 'it'} first.`); if (P.fut.length + P.opt.length + P.swp.length) return no('Close the derivatives first. The clearing house does not attend liquidations.');
  const bid = Object.keys(P.eq).find((k) => P.eq[k].q > 0 && ownBid(S, co.id, k)); if (bid) return no(`It holds shares in ${S.cos[bid].name}, and your own offer for that company is open. A bidder may not sell into the price it made.`);
  if (S.suits.some((s) => s.dft === co.id && s.status === 'open')) return no('A company cannot dissolve out of a live lawsuit.');
  const segs = segsSeen(S, co).map((s) => ({ name: s.name, mv: segMV(S, s), px: segMV(S, s) * (1 - hc) })), gross = sum(segs, (s) => s.px), port = sum(Object.keys(P.eq), (k) => P.eq[k].q * S.cos[k].px * .95) + sum(Object.keys(P.debt), (k) => P.debt[k].q * (S.debts[k].co === co.id ? 0 : S.debts[k].px * .98 + accrued(S, S.debts[k]))) + sum(Object.keys(P.gov), (k) => P.gov[k].q * S.govs[k].px * .99985);
  const cost = gross * .02 + coRev(co) * .012, tax = saleTax(co, gross - cost - (co.ppe + co.nwc + co.intang)), debts = debtsOf(S, co).sort((x, y) => x.rank - y.rank).map((d) => ({ id: d.id, name: d.name, rank: d.rank, pay: d.face * (1 + (d.kind === 'RCF' ? 0 : callCost(S, d)) + accrued(S, d)), accr: d.face * accrued(S, d) })), stubs = owedBy(co), owed = sum(debts, (d) => d.pay) + stubs, // interest to the day, and what is still due on paper already retired
    otherL = co.otherL + owedLater(co), net = co.cash + gross + port - cost - tax - owed - otherL, ps = net / co.shares, mine = interest(S, who, co), s0 = snapshot(S, co), warn = [];
  if (owedLater(co) > .05) warn.push(`The later payment promised to its old owner, ${money(co.pv.earn.max)}, falls due in full.`); if (ps < co.px) warn.push(`Holders would get ${fpx(ps)} against a price of ${fpx(co.px)}. The company is worth more alive, which is not always so.`); const top = HG.topSaid(S, co, ps); if (top) warn.push(top); return { ok: net > 0, why: net > 0 ? null : `The assets would not cover the creditors by ${money(-net)}. That is not a liquidation, it is a bankruptcy.`, warn, haircut: hc, segs, gross, port, cost, tax, debts, accr: sum(debts, (d) => d.accr) + stubs, otherL, owed, net, perShare: ps, premium: ps / co.px - 1, before: s0, after: null, take: { who, pct0: mine, pct1: 0, stake0: mine * s0.eqv, stake1: 0, cash: mine * net, up: 0, spent: 0, total: mine * (net - s0.eqv) } };
}
function runLiquidate(S, a) {
  const { co, err } = seat(S, a, { deal: true, lmt: true }); if (err) return no(err); const P = previewLiquidate(S, co, a); if (!P.ok) return no(P.why); const id = co.id, wait = co.pv && H.onWindUp?.(S, co); if (wait) return { ok: true, held: true, msg: wait }; // a pension plan has written first, and the figures are no longer the ones he agreed to
  cash(S, id, P.gross, 'ma'); cash(S, id, -P.cost, 'fee'); cash(S, id, -P.tax, 'tax'); for (const k of Object.keys(co.port.eq)) transferShares(S, id, 'PUB', S.cos[k], co.port.eq[k].q, S.cos[k].px * .95);
  for (const k of Object.keys(co.port.debt)) { const D = S.debts[k], f = co.port.debt[k].q; if (D.co === id) continue; moveDebt(S, id, 'ST', D, f, D.px * .98); cash(S, id, f * D.px * .98, 'inv'); } for (const k of Object.keys(co.port.gov)) tradeGov(S, id, k, -co.port.gov[k].q);
  for (const D of debtsOf(S, co)) { if (D.face > 0) reduceDebt(S, D, D.face, 1 + (D.kind === 'RCF' ? 0 : callCost(S, D))); if (S.debts[D.id]) removeDebt(S, D); } payOwed(S, co); co.otherL += owedLater(co); cash(S, id, -co.otherL, 'other'); co.otherL = 0; if (co.pv) delete co.pv.earn;
  const net = Math.max(0, co.cash), ps = net / co.shares; news(S, 'liquidation', { co: co.name, amt: money(net), px: fpx(ps) }, { cos: [id], imp: Math.max(1, bigness(S, co)) }); const was = Object.keys(co.holders); if (co.top) { HG.keepTop(S, co); HG.payTop(S, co, ps); } cashOutEquity(S, co, ps); cash(S, id, -net, 'div'); killCompany(S, co, { kind: 'liquidation', px: ps }); markAll(S, was); return { ok: true, msg: `${co.name} is wound up. Creditors are paid in full, and holders receive ${fpx(ps)} a share, ${money(net)} in all.`, perShare: ps, net };
}

// ---------- folding a subsidiary into its parent ----------
export function previewFold(S, co, a = {}) {
  co = C(S, co); const err = shut(S, co, { deal: true, lmt: true }); if (err) return no(err); const ks = Object.keys(co.holders), A = ks.length === 1 ? S.cos[ks[0]] : null; if (!A || co.holders[A.id] < co.shares * (1 - 1e-6)) return no(`Only a wholly owned subsidiary can be folded in. Somebody else owns part of ${co.name}, or you own it personally.`); const e2 = shut(S, A, { deal: true, lmt: true }); if (e2) return no(e2);
  const who = root(S, a.as || 'P'), P = pro(S, A, (c, X) => { c.fat = mixFat(c, co.segs, fatOf(co)); for (const s of co.segs) c.segs.push({ ...s, silo: null }); mergeSame(c); for (const D of debtsOf(S, co)) { X.debts[D.id] = { ...D, co: A.id, silo: null }; c.debt.push(D.id); } c.cash += co.cash; c.otherL += co.otherL; Object.assign(c, pooled(A, co)); const pt = { ...c.port, eq: { ...c.port.eq } }; delete pt.eq[co.id]; for (const k in co.port.eq) pt.eq[k] = { q: (pt.eq[k]?.q || 0) + co.port.eq[k].q }; c.port = pt; });
  const sec = sum(debtsOf(S, co).filter((d) => d.rank < 40), (d) => d.face), docs = sec > 0 ? documents(S, A, P, { rank: RANK.L1, amt: sec }) : [], cs = consentsFor(S, P, docs), warn = []; if (totalDebt(S, co) > 0) warn.push(`${A.name} takes on ${money(totalDebt(S, co))} of ${co.name}\u2019s debt. Until now that was the subsidiary\u2019s problem alone.`); if (debtsOf(S, co).some((d) => d.conv)) warn.push('The conversion right on its convertible lapses.');
  const loans = foldLoans(S, who, A, co, P); if (loans) warn.push(...loans.warn); if (cs.kin && a.consent) warn.push(...cs.kin.warn);
  const why = cs.needed && !cs.ok ? `${blockMsg(docs)} Its holders would lose too much to waive that.` : cs.needed && !a.consent ? `${blockMsg(docs)} Consent would cost ${money(cs.cost)}.` : cs.needed && cs.cost > A.cash + co.cash ? 'There is no cash to pay for the consents.' : null; return { ok: !why, why, msg: why, warn, loans, parent: A.id, docs, consent: cs, take: takeOf(S, who, A, P), ...strip(P) };
}
// The parent takes on what the subsidiary owes. Where that is the controller's own doubtful loan, the parent's other holders have just guaranteed it.
function foldLoans(S, who, A, co, P) {
  const g = {}; let T = 0; for (const D of debtsOf(S, co)) { const d = Math.max(0, (P.after.tranches.find((t) => t.id === D.id)?.px ?? D.px) - D.px); if (d > .002) for (const k in D.holders) if (reach(S, who, k)) { g[k] = (g[k] || 0) + d * D.holders[k]; T += d * D.holders[k]; } }
  if (!(T > 0) || root(S, A.id) !== who) return null; g[A.id] = (g[A.id] || 0) - T; const K = dealing(S, who, g, Math.min(1, T / Math.max(totalDebt(S, co), 1e-6))); return K.rows.length ? { ...K, warn: K.warn.length ? [`${A.name} would be standing behind your own loans to ${co.name}, which makes them worth ${money(T)} more. ${K.warn[0]}`] : [] } : null;
}
function runFold(S, a) {
  const { co, err } = seat(S, a, { deal: true, lmt: true }); if (err) return no(err); const P = previewFold(S, co, a); if (!P.ok) return no(P.why); const A = S.cos[P.parent]; if (P.loans) answer(S, root(S, a.as), P.loans, `${co.name} folded into it with his own loans`); const h = A.port.eq[co.id], nm = co.name;
  const bv = co.cash + co.nwc + co.ppe + co.intang + portMV(S, co) - totalDebt(S, co) - co.otherL; moveShares(S, A.id, co, -h.q, h.cost / h.q, { noTax: true }); const spare = debtsOf(S, co).find((d) => d.kind === 'RCF'); if (spare && spare.face < 1e-6 && debtsOf(S, A).some((d) => d.kind === 'RCF')) removeDebt(S, spare); // one revolver is enough
  absorb(S, A, co, bv); if (P.consent.needed) payConsents(S, A, P.consent); killCompany(S, co, { kind: 'merged', px: co.px }); refreshControl(S, A); mark(S, A); return { ok: true, msg: `${nm} is folded into ${A.name}. The letterhead is recycled.`, parent: A.id };
}

// ---------- management elsewhere ----------
// Companies nobody controls tidy themselves up. Aim: six to ten divestitures and spin-offs a year.
const independent = (S, co) => co.status === 'public' && !S.ents[root(S, co.id)]?.kind?.match(/player|raider/);
function aiDivest(S) {
  const C_ = S.order.map((i) => S.cos[i]).filter((c) => independent(S, c) && c.segs.length > 1 && !c.deal && !LMT.lmtActive?.(S, c.id) && !book(S, c.id).length && S.day - (c.trim || -999) > 390); if (!C_.length || !chance(S, .155 * clamp(C_.length / 90, .35, 1.1))) return;
  const odd = (c) => c.segs.filter((s) => s !== lead(c) && !s.silo).sort((a, b) => (IND[b.ind].sec !== IND[lead(c).ind].sec) - (IND[a.ind].sec !== IND[lead(c).ind].sec) || a.rev - b.rev)[0];
  const co = pickW(S, C_, (c) => (odd(c) ? .4 + c.segs.length * .5 + (IND[odd(c).ind].sec !== IND[lead(c).ind].sec ? 1 : 0) + Math.min(3, c.h * 30) + (c.tag === 'activist' ? 1 : 0) : 0)), seg = co && odd(co); if (!seg) return; co.trim = S.day; const v = segMV(S, seg);
  if (co.h < .02 && v > 120 && v > co.ev * .12 && chance(S, .55)) { const a = { segs: [seg.id], debt: chance(S, .5) ? Math.min(totalDebt(S, co) * .3, Math.max(0, seg.rev * seg.mgn) * IND[seg.ind].lev * .7) : 0, as: co.id }, P = spinPlan(S, co, a); if (P.ok) { doSpin(S, co, P, co.id); return; } }
  const sn = seenSeg(S, co, seg), told = segMV(S, sn), x = openSale(S, co, seg, root(S, co.id), rint(S, 5, 10), v * .84); if (v > 80) wire(S, 'asset_sale', `${co.name} looks for a buyer for ${seg.name}`, pick(S, [`The unit, valued at about ${money(told)}, was described as a good business in the wrong place. Bankers have been retained.`, `A review concluded that ${seg.name} would do better under other ownership. The review was conducted by the bankers selling it.`]), [co.id], v > 1500 ? 1 : 0);
  // You are only asked if you already run something in the business.
  const mine = S.order.map((i) => S.cos[i]).find((c) => ['public', 'private'].includes(c.status) && root(S, c.id) === 'P' && c.segs.some((s) => s.ind === seg.ind)); if (mine) inbox(S, { from: 'Harcastle Morrow & Co.', subj: `For sale: ${seg.name}`, body: `${co.name} is selling ${seg.name}: ${money(seg.rev)} of revenue, margins put at ${pct(sn.mgn)}, and by our reckoning worth ${money(told)}. Sealed bids are due ${fmtDate(S, x.exp)}. We thought of ${mine.name}, and also of our fee.`, exp: x.exp, cos: [co.id, mine.id], kind: 'teaser', pause: false, ref: x.id });
}
function aiHousekeeping(S, co) { // once a quarter per company, in its reporting week
  const mg = co.mg, run = fcfRun(S, co), bad = co.h > .06 || run < -coRev(co) * .02;
  if (bad && mg.cost < .4) mg.cost = Math.min(.4, mg.cost + .15); else if (!bad && co.h < .02 && mg.cost > 0) mg.cost = Math.max(0, mg.cost - .1); mg.capex = bad ? Math.max(.75, mg.capex - .1) : mg.capex < 1 ? Math.min(1, mg.capex + .1) : mg.capex;
  const w = co.pw, i = S.hist.idx, rel = w.length > 52 && i.length > 52 ? w[w.length - 1] / w[w.length - 53] / (i[i.length - 1] / i[i.length - 53]) - 1 : 0;
  if (S.day - (co.ceo.since || 0) > 300 && chance(S, .017 + (rel < -.35 ? .08 : rel < -.2 ? .03 : 0) + (co.ceo.skill < -.3 ? .02 : 0) + (co.h > .1 ? .03 : 0))) { const c = slate(S, co).sort((a, b) => b.est - a.est)[chance(S, .7) ? 0 : 1]; if (co.cash > (severance(co) + wage(co, c.est)) * 3) installCeo(S, co, c, bigness(S, co)); }
  if (co.deal) return; if (co.px > 500) { const n = co.px > 1200 ? 10 : 5; splitShares(S, co, n); splitNews(S, co, n); } else if (co.px < .6 && co.h < .4 && chance(S, .5)) { const n = 1 / Math.min(100, Math.max(5, Math.round(12 / co.px / 5) * 5)); splitShares(S, co, n); splitNews(S, co, n); }
}
function sweeps(S) { // reinvestment deadline: what the business has not absorbed goes to the lenders
  for (const w of [...(S.flags.sweeps || [])]) {
    const co = S.cos[w.co], done = () => { S.flags.sweeps = S.flags.sweeps.filter((x) => x !== w); }; if (!co || co.status === 'dead' || co.status === 'ch11') { done(); continue; }
    if (S.day % DAYS_QTR === co.rd) { const q = co.q[co.q.length - 1]; if (q) w.left -= Math.max(0, -q.acq) + q.capex * Math.max(0, 1 - 1 / Math.max(co.mg.capex, .01)); } if (w.left < .5) { done(); continue; }
    if (S.day >= w.exp) { const x = sweepNow(S, co, w.left); done(); if (root(S, co.id) === 'P' && x > 0) inbox(S, { from: 'Administrative agent', subj: `${co.name}: ${money(x)} swept`, body: 'A year has passed since the asset sale, and the documents remember. Uninvested proceeds have been applied to the first-lien loans at par.', cos: [co.id], kind: 'sweep', pause: false }); }
  }
}

// The finance director writes when a programme has run out of things to find, once per programme.
function lean(S, co) {
  if (co.mg.cost < .25 || fatOf(co) > LEAN) { if (co.mg.cost < .05) delete co.lean; return; } if (co.lean) return; co.lean = S.day;
  inbox(S, { from: `Finance director, ${co.name}`, subj: `${co.name}: nothing left to cut`, body: `The programme has done what it can. Overheads are down to ${pct(overheads(S, co).pts)} of revenue, and the next names on the list are people customers ask for. Stop now and most of the saving stays; it creeps back slowly under any management. Carry on and it comes out of the business.`, acts: [{ label: 'Stop the cuts', act: { type: 'mg.policy', co: co.id, cost: 0 }, tone: 'good' }], pause: false, exp: S.day + 60, cos: [co.id], kind: 'policy' });
}
// The same moment, when the order was to stop there.
function enough(S, co) {
  const O = overheads(S, co); co.mg = { ...co.mg, cost: 0 }; delete co.lean;
  inbox(S, { from: `Finance director, ${co.name}`, subj: `${co.name}: the cuts are done`, body: `Overheads are down to ${pct(O.pts)} of revenue, against ${pct(O.peer)} at an ordinary company in the trade, and the programme has stopped as you asked. Most of the saving stays. It creeps back slowly under any management, so we may do this again in a few years.`, pause: false, cos: [co.id], kind: 'policy' });
}
function daily(S) {
  convertibles(S); if (S.flags.sales?.length) runSales(S); if (S.flags.sweeps?.length) sweeps(S); const k = S.day % DAYS_QTR;
  for (const id of S.order) { const co = S.cos[id]; if (co.rd !== k) continue; if (co.mg.cost > 0 && co.status !== 'dead' && co.status !== 'ch11' && root(S, id) === 'P') lean(S, co); if (!co.mg.manual || co.status === 'dead' || co.status === 'ch11') continue; if (root(S, id) !== 'P') { co.mg.manual = false; co.mg.auto = true; } else treasury(S, co); } // a new owner gets a management that does its job
}
function weekly(S) { aiDivest(S); const w = Math.floor((S.day % DAYS_QTR) / 5); for (const id of S.order) { const co = S.cos[id]; if (co.mg.stop && co.mg.cost > 0 && fatOf(co) <= LEAN && co.ctrl === 'P' && ['public', 'private'].includes(co.status)) enough(S, co); if (Math.floor(co.rd / 5) === w && co.status !== 'dead' && independent(S, co)) aiHousekeeping(S, co); } }

// The preview for any action in this module, by action payload. Returns the shapes documented above.
const PREVIEWS = { 'mg.policy': previewPolicy, 'mg.dividend': previewDividend, 'mg.recap': previewRecap, 'mg.borrow': previewBorrow, 'mg.repay': previewRepay, 'mg.tenderdebt': previewTender, 'mg.issue': previewIssue, 'mg.buyback': previewBuyback, 'mg.split': previewSplit, 'mg.ceo': searchCeo, 'mg.hire': previewHire, 'mg.auction': (S, co, a) => previewSale(S, co, { ...a, how: 'auction' }), 'mg.sellseg': (S, co, a) => previewSale(S, co, { ...a, how: a.to ? 'direct' : 'quick' }), 'mg.spin': previewSpin, 'mg.ipo': previewIpo, 'mg.liquidate': previewLiquidate, 'mg.fold': previewFold };
export function previewAct(S, a) { if (a?.type === 'mg.buyseg') return previewBuySeg(S, a); if (a?.type === 'mg.startup') return previewStartup(S, a); const f = has(PREVIEWS, a?.type) ? PREVIEWS[a.type] : null; return f ? f(S, a.co ?? a.as, a) : no('Nothing to preview.'); }

export default {
  daily, weekly,
  actions: {
    'mg.policy': { run: runPolicy }, 'mg.dividend': { run: runDividend }, 'mg.recap': { run: runRecap }, 'mg.borrow': { run: runBorrow }, 'mg.repay': { run: runRepay }, 'mg.tenderdebt': { run: runTender }, 'mg.issue': { run: runIssue }, 'mg.buyback': { run: runBuyback }, 'mg.split': { run: runSplit },
    'mg.ceo': { run: (S, a) => { const { co, err } = seat(S, a); if (err) return no(err); const R = searchCeo(S, co); return { ...R, msg: `The search firm has four names for ${co.name}. It would like you to know that none of them is on the board.` }; } }, 'mg.hire': { run: runHire },
    'mg.sellseg': { run: runSell }, 'mg.auction': { run: runAuction }, 'mg.bid': { run: runBid }, 'mg.buyseg': { run: runBuySeg }, 'mg.spin': { run: runSpin }, 'mg.ipo': { run: runIpo }, 'mg.startup': { run: runStartup }, 'mg.liquidate': { run: runLiquidate }, 'mg.fold': { run: runFold },
  },
};
