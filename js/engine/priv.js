// Private companies. Sixty of them stand on a register of their own, S.pv.order, and not in S.order, so nothing that walks the listed world meets one. They are ordinary company
// records run by the ordinary engine, which is lent to them for a moment at a time: within() exchanges the dice, the counter, the list, the newspaper and the people, and puts them back.
// A company here is quiet: nobody named holds any of it. While that lasts it can move no public price, and an untouched world plays out as if the register were not there.
// The specification is docs/PRIVATE_MODEL.md. Who may see what of one is in valuation.js: known, closedBook, eyes.
import { inPlay } from './ch11.js'; // and whose answer to a default is wrapped at the foot of this file
import { IND } from '../data/industries.js';
import { FIRMS } from '../data/people.js';
import { PRIVATE, RESERVES, HOUSES, WIRE, TALK, OFFICES, houseShort } from '../data/private.js';
import { hash, mkRng, rnd, rndn, rrange, rint, chance, pick, pickW, clamp, sig, sum, money, pct, fmtDate, qtrIdx, DAYS_YR, DAYS_QTR } from './util.js';
import { H } from './hooks.js';
import { news, inbox, fillTpl } from './news.js';
import { uid, cash, addDebt, reduceDebt, removeDebt, drawDebt, payHolders, debtsOf, totalDebt, cpnOf } from './ledger.js';
import { segEV, marketEV, trueEbitda, estEbitda, coRev, capital, equityValue, hazard, repriceDebt, eyes, known, informed, closedBook, veiled, tide, push, spendOn } from './valuation.js';
import { makeCompany, newSeg, newCeo, genDocs } from './state.js';
import { opsWeekly, closeQuarter, refreshLiquidity, cashYield, minCash, fcfRun, payDividend, distress, quoteDebt, issueDebt, OVERHEAD, OUTLOOK, runMargin, borne, listing } from './company.js';
import { settleNew, killCompany } from './corp.js';
import { solvency } from './manage.js';
import { whole, PVP } from './deals.js';
import * as ROOM from './room.js'; // what happens once somebody with a name takes an interest
export { known, informed, closedBook, veiled };

// ---------- the loan of the engine ----------
export function within(S, f) { // run ordinary engine code on the private register
  if (H.lent === 'private') return f(); if (H.lent) throw new Error(`the ${H.lent} stream is in place: neither half runs inside the other`);
  const p = S.pv, keep = { rng: S.rng, nid: S.nid, order: S.order, news: S.news, ents: S.ents };
  S.rng = p.rng; S.nid = p.nid; S.order = p.order; S.news = p.wire; S.ents = {}; H.lent = 'private'; // with nobody about, a new loan stays with the club that made it
  try { return f(); } finally { p.rng = S.rng; p.nid = S.nid; p.order = S.order; p.wire = S.news.filter((n) => n.key.startsWith('pv_')).slice(-60); Object.assign(S, keep); H.lent = null; } // what the engine says of a listed company is not said of these
}
export const TRADE = .3, SAW = .7; // the chance that a bidder is in the same trade, and that he has found what is wrong with it
const DOOR = new Set(['REST', 'RETL', 'LEIS', 'HOSP', 'INET']); // trades with a great many small customers and no large ones
export const wire = (S, key, co, tok = {}, tone = 0, imp = 1) => { const t = pick(S, key === 'pv_talk' ? TALK[co.pv.own] : DOOR.has(co.ind) && WIRE[key + '_door'] || WIRE[key]), k = { co: co.name, own: ownerOf(co), ...tok }; news(S, key, {}, { hl: fillTpl(t.h, k), body: fillTpl(t.b, k), cos: [co.id], imp, tone }); };
export const about = (x) => money(sig(Math.max(x, .1), 2)).replace(/(\.\d*?)0+(?=m|bn)/, '$1').replace(/\.(?=m|bn)/, ''); // two figures, and no noughts after the point
const at = (S, y) => S.day + Math.round(y * DAYS_YR), yearOf = (S, d) => +S.start.slice(0, 4) + Math.floor(d / DAYS_YR);

// ---------- what each kind of owner is like ----------
export const MIX = { // q: quality. lev: debt over EBITDA. adj: add-backs in the book, as a share of EBITDA. pay: the part of profit paid out. sale: the chance in a year that the whole is for sale (a fund goes by its clocks). days: how long a sale takes
  fam: { q: .52, lev: [0, 2.4], adj: [.04, .18], pay: .65, sale: .07, days: 65 }, spn: { q: .55, lev: [4.2, 6.2], adj: [.06, .25], pay: 0, days: 65 }, ven: { q: .62, lev: [0, 0], adj: [.04, .18], pay: 0, sale: .18, days: 65 }, esop: { q: .55, lev: [1, 3.2], adj: [.04, .18], pay: .4, sale: .05, days: 80 }, len: { days: 65 },
};
// A listed company here is a portfolio of customers. A small one is three of them. p, w: chance a year of losing one and of winning one. x: how much of sales. m: what it does to the margin, in normal ones
const SHOCK = { fam: { p: .05, w: .06, x: [.12, .35], m: 1.5 }, esop: { p: .05, w: .06, x: [.12, .35], m: 1.5 }, spn: { p: .26, w: .06, x: [.12, .40], m: 1.8 }, len: { p: .10, w: .06, x: [.12, .35], m: 1.5 }, ven: { p: .10, w: .10, x: [.45, .65], m: 0, q: .15 } };
export const FLAW = { site: [.04, .12, 1], tax: [.02, .06, 1], pension: [.03, .10, 1], books: [.08, .18, 1], client: [.12, .25, 1] }; // least and most it costs, as a share of the business (books: of EBITDA, client: of sales), and how common
const LOAN = { ill: .015, cush: .35, docs: { prs: 'aff', buy: 'dutch', antiSub: true, jc: true, chewy: true, dd: true, unsub: .05, nong: .05, incr: 0, rp: .05, addb: .10, port: false } }; // ill: what a lender is paid a year for not being able to sell. cush: how far leverage may rise before the covenant breaks
const flawed = (S, ind) => { const k = pickW(S, Object.keys(FLAW), (x) => (x === 'pension' && ind === 'BLDG' ? 0 : FLAW[x][2])); // the building trades have a rule of their own, by which closing withdraws nobody (ERISA 4203(b))
  return { k, x: sig(rrange(S, FLAW[k][0], FLAW[k][1]), 3), out: false }; };
const turns = (I) => Math.min(1.25, I.mult / 9.5), ltm = (co) => sum(co.q.slice(-4), (q) => q.ebitda), headAge = (S, co) => { const w = co.pv.who[0]; return w?.age ? w.age + Math.floor((S.day - co.pv.d0) / DAYS_YR) : null; };
export const ageOf = (S, co, w) => (w.age ? w.age + Math.floor((S.day - co.pv.d0) / DAYS_YR) : null);
export const ownerOf = (co) => { const v = co.pv; return v.own === 'spn' ? houseShort(v.fund.n) : v.own === 'len' ? 'the lender group' : v.own === 'esop' ? 'the employees’ trust' : v.own === 'ven' ? 'its lead investor' : 'the family'; };

// ---------- the first day ----------
// A career that comes in with a broken index gets it back: a swap held to its last day by a listed company of his could turn it into nothing, and everything that follows the index with it. It goes on from the last figure there was.
export function sound(S) {
  const ok = Number.isFinite; for (const L of [S.idxd, S.hist?.idx]) if (L?.some((x) => !ok(x))) { let last = L.find(ok) ?? 1000; for (let i = 0; i < L.length; i++) if (ok(L[i])) last = L[i]; else L[i] = last; }
  if (!ok(S.idx)) { S.idx = S.idxd?.at(-1) ?? S.hist?.idx?.at(-1) ?? 1000; S.idxR = 0; } if (S.idx0 != null && !ok(S.idx0)) S.idx0 = S.idx;
}
export function open(S) {
  sound(S); if (S.pv || S.flags.prologue || S.over) return S.pv || null; // the year before the player arrives has none: a register opened then would be a year old and nobody would have seen it
  const { ST, ...cos } = S.cos; if (ST) S.cos = cos; // a company once took the ledger's own word for a ticker (corp.js unST, on the next day). Until then the scattered lenders of these companies are not to be taken for it
  S.pv = { v: 1, d0: S.day, rng: hash(S.seed + '|private'), nid: 5e6, order: [], wire: [], live: [], seen: {}, cool: {}, call: null, was: {}, res: 0, mail: null };
  within(S, () => {
    for (const x of PRIVATE) born(S, x); const L = S.order.map((i) => S.cos[i]);
    for (const co of L) if (PRIVATE.find((x) => x.t === co.id).sick) { trouble(S, co, 'maturity', rint(S, 34, 45)); S.news.at(-1).d = co.pv.hurt.d = S.day - rint(S, 4, 12); }
    const go = (co) => list(S, co, S.day + rint(S, 15, 55), S.day - rint(S, 5, 25)); // some sales had begun before he looked
    for (const co of L) if (!busy(S, co) && chance(S, rate(S, co) * MIX[co.pv.own].days / DAYS_YR)) go(co); while (S.pv.live.length < 4) go(pickW(S, L.filter((c) => !busy(S, c) && c.pv.own !== 'ven'), (c) => rate(S, c))); S.news.sort((a, b) => a.d - b.d);
  });
  if (ST) S.cos.ST = ST; return S.pv;
}
function born(S, x) {
  const M = MIX[x.own], I = IND[x.i], q = clamp(M.q - (x.sick ? .34 : 0) + rndn(S) * (x.sick ? .04 : .13), .15, .9), y0 = +S.start.slice(0, 4) + Math.floor(S.day / DAYS_YR), seg = newSeg(S, x.i, I.name, x.ev / Math.max(I.mgn * (.72 + .56 * q) * I.mult, I.floor * .5), q);
  if (x.own === 'ven') { seg.vc = 1; seg.g = rrange(S, .10, .40); seg.mgn = I.mgn * (.72 + .56 * q) * (1 - 6 * seg.g); seg.rev *= x.ev / segEV(S, seg); } // spends what it earns on growing
  const lazy = x.own === 'fam' && chance(S, 1 / 3), lax = x.own === 'fam' ? (lazy ? rrange(S, .16, .24) : rrange(S, 0, .06)) : x.sick ? .13 : undefined; // a third of families have not looked at the overheads in years. It shows in the accounts, and nowhere before
  const co = makeCompany(S, { id: x.t, name: x.n, ind: x.i, hq: x.hq, founded: x.y < y0 - 3 ? x.y : y0 - Math.max(3, 2026 - x.y), desc: x.d, segs: [seg], tag: x.own === 'spn' ? 'lbo' : x.own === 'fam' ? 'family' : null, lax, rd: rint(S, 0, 12) * 5 + hash(x.t) % 5 }); // its books close on its own weekday
  if (x.own !== 'ven' && !x.sick) { const v0 = segEV(S, seg); seg.mgn -= I.mgn * (co.fat - listing(co) - OVERHEAD.base); seg.rev *= v0 / segEV(S, seg); } // its overheads are in its margin on the first day, and the cost of being listed is not, so that nothing is on its way that the price does not have
  Object.assign(co, { status: 'private', sent: 0, flow: 0, hid: clamp(rndn(S) * .06 - .02, -.3, .3), shares: 10, px: 1, p0: 1, adv: .001, small: coRev(co) < 700 }); co.mg.pay = M.pay; co.mg.bb = 0; co.mg.lev = .1; // surplus goes to the lenders first. When it is borrowed again, that is an owner's decision and is made below
  const v = co.pv = { own: x.own, who: (x.who || [{ n: HOUSES[x.fund.h], r: 'the fund', w: 1 }]).map((w) => ({ ...w })), quiet: 1, d0: S.day, last: null, adj: sig(rrange(S, ...M.adj), 3), flaw: chance(S, .2) ? flawed(S, x.i) : null, hook: 1 }; if (x.feud) v.feud = 1; const boss = v.who.find((w) => /^(president|founder$|chair$)/.test(w.r) && !/^the /.test(w.n)); if (boss) Object.assign(co.ceo, { name: boss.n, first: 1 }); // first: it was his, or partly
  const last = S.day - ((((S.day - co.rd) % DAYS_QTR) + DAYS_QTR) % DAYS_QTR), wk = Math.round((S.day - last) / 5), e = trueEbitda(co), R = coRev(co); if (x.sick) seg.mgn = runMargin(I, q, tide(S, x.i), co.mg, co.ceo, borne(co)) + push(S, x.i); // the two that open in trouble earn a good deal less than when the loan was made, for reasons that will not mend themselves: poor work and too many managers. So they start at the margin the engine would keep them at, or their buyer would be paid for waiting. They owe about what they are worth
  co.ac = { rev: R * wk / 52, ebitda: trueEbitda(co) * wk / 52, cx: R * I.cap * wk / 52, wk, ci: 0 };
  if (x.own === 'ven') co.cash = Math.max(1, -e * rrange(S, .8, 1.8)) + R * .08; else { const c = sig(Math.max(e * .6, R * .03), 3); addDebt(S, co, { kind: 'RCF', name: `Revolver due ${yearOf(S, at(S, 4))}`, rank: 20, face: 0, commit: c, lenders: { ST: 1 }, fix: false, cpn: .0375, mat: at(S, rrange(S, 2, 4.5)), docs: { ...genDocs(S, co, 'RCF'), cov: { max: 99, spring: true } } }); debtsOf(S, co)[0].name = `Revolver due ${yearOf(S, debtsOf(S, co)[0].mat)}`; }
  const lv = rrange(S, ...M.lev) * turns(I), D = x.sick ? marketEV(S, co) * rrange(S, 1, 1.18) : Math.min(Math.max(0, e) * lv, marketEV(S, co) * .68); past(S, co, last, e, R, D, x.sick); settleNew(S, co); refreshLiquidity(S, co);
  if (D > 2) { const T = rrange(S, 1.5, 6), mat = x.sick ? S.day + x.sick : at(S, T), q0 = quote(S, co, D, Math.max(T, 3)); club(S, co, addDebt(S, co, { kind: 'TL', name: `${x.own === 'spn' ? 'Unitranche' : 'Term'} Loan due ${yearOf(S, mat)}`, rank: 20, face: D, fix: false, cpn: clamp(q0.cpn, .0275, .09), amort: .01, issued: S.day - 260, ad: last, mat, callDay: S.day, callPrem: 0, docs: genDocs(S, co, 'TL', LOAN.docs) }), x.sick ? e : null); }
  if (x.fund) { const f = x.fund, d = S.day - Math.round(f.held * DAYS_YR), v0 = marketEV(S, co) * Math.exp(-f.held * rrange(S, .01, .07)), l0 = totalDebt(S, co) / Math.max(e, .01) + (f.held > 1.5 ? rrange(S, 0, 1.2) : 0); v.fund = { n: HOUSES[f.h], v: S.day - Math.round(f.age * DAYS_YR), in: d, px: sig(Math.max(v0 * .3, v0 - e * l0), 4), l0: sig(l0, 3) }; v.last = { d, v: sig(v0, 4), how: 'sale' }; history(S, co, e, x.sick); }
  if (x.own === 'ven') { const d = S.day - rint(S, 60, 420); v.last = { d, v: sig(marketEV(S, co) * Math.exp(rrange(S, -.35, .15)), 4), how: 'round' }; }
  mark(S, co, true); if (v.own === 'ven') v.rpx = sig(co.px * v.last.v / Math.max(marketEV(S, co), 1), 4); trim(S, co); return co;
}
// Four quarters written backwards from today's run rate, for the accounts to show and the covenant to be tested on.
function past(S, co, last, e, R, D, sick) {
  const I = IND[co.ind], g = co.segs[0].vc ? co.segs[0].g : .03; let cashAt = co.cash;
  for (let i = 0; i < 4; i++) {
    const k = Math.exp(-g * (i + .5) / 4), rev = R / 4 * k * (1 + rndn(S) * .01), eb = e / 4 * k * (1 + rndn(S) * .015) * (sick ? [.62, .78, .95, 1][i] : 1), da = R * I.da / 4 * k, int = D * (S.mac.short + .05) / 4, ebt = eb - da - int, tax = Math.max(0, ebt) * .25, ni = ebt - tax, capex = R * I.cap / 4 * k, dnwc = R * I.nwc * g / 4 * k, div = -Math.max(0, ni) * co.mg.pay, cfo = eb - int - tax - dnwc;
    const x = { d: last - i * DAYS_QTR, rev, ebitda: eb, est: eb, da, int, inc: 0, gain: 0, one: 0, ebt, tax, ni, sh: co.shares, eps: ni / co.shares, capex, dnwc, segs: co.segs.map((s) => ({ n: s.name, i: s.ind, rev: sig(rev, 4), e: sig(eb, 4) })), cfo, cfx: -capex, acq: 0, inv: 0, div, bb: 0, eqi: 0, dbt: 0, oth: 0,
      cash: cashAt, nwc: co.nwc * k, ppe: co.ppe, intang: co.intang, invst: 0, debt: D, otherL: co.otherL, eq: cashAt + co.nwc * k + co.ppe + co.intang - D - co.otherL, px: 0, rat: 14 };
    cashAt = Math.max(0, cashAt - (cfo - capex + div)); for (const key in x) if (typeof x[key] === 'number' && key !== 'd') x[key] = sig(x[key], 6); co.q.unshift(x);
  }
}
// What the fund has already taken out, as far back as anybody can still ask for it.
function history(S, co, e, sick) {
  const f = co.pv.fund, L = [], held = S.day - f.in; for (let d = f.in + rint(S, 300, 700); d < S.day - 40; d += rint(S, 420, 900)) if (sick || chance(S, .6)) L.push([d, rrange(S, .6, 1.5)]); if (sick) { L.length = 0; if (held > 900) L.push([S.day - rint(S, 760, 900), 1.1]); L.push([S.day - rint(S, 330, 430), rrange(S, 1, 1.6)]); } // the two that open in trouble were paid out twice, as they usually are
  co.legalFT = L.filter(([d]) => S.day - d <= 1040).map(([d, t]) => { const lev = totalDebt(S, co) / Math.max(e, .01); return { d, amt: sig(t * e, 4), to: 'SPN', kind: 'recap', grade: sick || lev > 5.6 ? 'unsafe' : lev > 4.6 ? 'thin' : 'sound', n: f.n }; });
}

// ---------- loans ----------
const quote = (S, co, amt, T, rep = []) => { const spn = co.pv?.own === 'spn' || co.tag === 'lbo', q = quoteDebt(S, co, { kind: 'TL', rank: 20, amt, T, fix: false, priv: spn, replaces: rep, use: 'out' }); return { ...q, cpn: q.cpn + LOAN.ill }; }; // the lender is paid for not being able to sell
export function club(S, co, D, e = null) { // makes an ordinary loan a private one, with a covenant set off the leverage it starts at
  D.pv ||= { ill: LOAN.ill, cush: LOAN.cush, w: 0, n: 0, d0: S.day }; const L = Math.max(e ?? ltm(co), .01); D.docs = { ...D.docs, addb: .10, cov: { max: sig(clamp(totalDebt(S, co) / (L * 1.1) * (1 + LOAN.cush), .5, 40), 4), spring: false } }; return D;
}
function relend(S, co, amt, T) { // one new loan in place of all the old. Returns what is left over, or null if nobody will
  const old = debtsOf(S, co).filter((d) => d.kind !== 'RCF' || d.face > 0), q = quote(S, co, amt, T, old.map((d) => d.id)); if (!q.ok) return null;
  const c0 = co.cash, mat = at(S, T); for (const d of old) reduceDebt(S, d, d.face, 1); const D = issueDebt(S, co, { kind: 'TL', rank: 20, amt, T, fix: false, name: `${co.tag === 'lbo' ? 'Unitranche' : 'Term'} Loan due ${yearOf(S, mat)}`, docs: LOAN.docs }, q); club(S, co, D); return { D, got: co.cash - c0 };
}
const grade = (S, co) => { refreshLiquidity(S, co); const k = capital(S, co), h = hazard(S, k.V, k.D, k.vol, co.liq), e = estEbitda(co), it = sum(debtsOf(S, co), (d) => d.face * cpnOf(S, d)); return solvency({ ltv: k.D / Math.max(k.V, 1e-6), v: k.V, cov: it > 0 ? clamp(e / it, -99, 99) : 99, h, pd: 1 - Math.exp(-h), liq: co.liq }).grade; }; // what manage.js snapshot() would find, without copying the world to find it
const recorded = (S, co, amt, kind) => { const v = co.pv; if (!(amt > .01)) return; co.legalFT = (co.legalFT || []).filter((x) => S.day - x.d <= 1040); co.legalFT.push({ d: S.day, amt: sig(amt, 5), to: v.own === 'spn' ? 'SPN' : v.own === 'fam' ? 'FAM' : 'PUB', kind, grade: grade(S, co), n: v.fund?.n || v.who[0].n }); }; // for whoever is asked to look into it later: what went out, to whom, and what it left

// ---------- a week in the life of one ----------
const busy = (S, co) => S.pv.live.find((p) => p.co === co.id) || null; export const procOf = (S, id) => S.pv?.live.find((p) => p.co === id) || null;
export const drop = (S, p) => { S.pv.live = S.pv.live.filter((x) => x !== p); if (p.kind === 'sale') for (const m of S.inbox) if (m.kind === 'private' && m.co === p.co && !m.done && !m.out && m.acts?.length && (m.d < S.day || m.acts.some((a) => a.act?.proc === p.id))) Object.assign(m, { done: true, lapsed: true, result: 'Overtaken by events.' }); }; // the letters about a sale end with it
export function mark(S, co, all) { refreshLiquidity(S, co); const k = capital(S, co); co.ev = k.EV; co.v = k.V; co.h = hazard(S, k.V, k.D, k.vol, co.liq); co.p0 = co.px; co.px = Math.max(k.V * .0015, equityValue(k.V, k.D, k.vol)) / co.shares; if (all) repriceDebt(S, co, k); return k; }
export function trim(S, co) { // seven figures are enough for a company nobody is looking at
  const cut = (o) => { for (const k in o) if (typeof o[k] === 'number') o[k] = sig(o[k], 7); }; cut(co); cut(co.ac); cut(co.mg); cut(co.ceo); cut(co.ip); co.segs.forEach(cut); for (const d of debtsOf(S, co)) { cut(d); for (const h in d.holders) d.holders[h] = d.face; d.hist = []; } while (co.q.length > 4) co.q.shift(); co.q = co.q.map((q) => slim(co, q)); co.pd = []; co.pw = [];
}
// A quiet company's quarters are kept without what is nought or can be worked out from the rest. swell() puts it back, for whoever reads the accounts, and for good when the company comes into play.
const KEPT = ['d', 'rev', 'ebitda', 'da', 'int', 'inc', 'gain', 'one', 'tax', 'ni', 'dnwc', 'cfo', 'cfx', 'acq', 'inv', 'div', 'bb', 'eqi', 'dbt', 'oth', 'cash', 'nwc', 'ppe', 'intang', 'invst', 'debt', 'otherL'], WHOLE = ['d', 'rev', 'ebitda', 'est', 'da', 'int', 'inc', 'gain', 'one', 'ebt', 'tax', 'ni', 'sh', 'eps', 'capex', 'dnwc', 'segs', 'cfo', 'cfx', 'acq', 'inv', 'div', 'bb', 'eqi', 'dbt', 'oth', 'cash', 'nwc', 'ppe', 'intang', 'invst', 'debt', 'otherL', 'eq', 'px', 'rat'];
const slim = (co, q) => { if (!('est' in q || 'eps' in q)) return q; const o = {}; for (const k of KEPT) if (q[k]) o[k] = k === 'd' ? q[k] : sig(q[k], 5); if (q.sh && Math.abs(q.sh / co.shares - 1) > 1e-6) o.sh = sig(q.sh, 5); return o; };
export const swell = (co) => co.q.map((q) => { const o = {}; for (const k of WHOLE) o[k] = q[k] ?? 0; o.est = q.est ?? o.ebitda; o.sh = q.sh ?? co.shares; Object.assign(o, { ebt: o.ni + o.tax, capex: -o.cfx, eps: o.ni / o.sh, px: q.px ?? co.px, rat: q.rat ?? co.rat, eq: o.cash + o.nwc + o.ppe + o.intang + o.invst - o.debt - o.otherL, segs: q.segs ?? co.segs.map((s) => ({ n: s.name, i: s.ind, rev: o.rev, e: o.ebitda })) }); return o; });
function week(S, co) {
  const v = co.pv, s = co.segs[0], shut = S.day % DAYS_QTR === co.rd; opsWeekly(S, co); if (co.cash > 0) co.ac.ci = (co.ac.ci || 0) + co.cash * cashYield(S) * 5 / DAYS_YR;
  for (const x of co.segs) x.g += OUTLOOK.sd * IND[x.ind].vol * Math.sqrt(5 / DAYS_YR) * rndn(S); shock(S, co);
  if (!v.hurt) for (const D of debtsOf(S, co)) if (D.mat <= S.day && D.kind !== 'RCF' && D.face > 0) { if (co.cash >= D.face) reduceDebt(S, D, D.face, 1); else distress(S, co, 'maturity'); break; }
  if (s.vc && !v.hurt && runway(S, co)) return;
  if (shut) { closeQuarter(S, co); closed(S, co); } mark(S, co, shut || !!v.hurt); if (shut) trim(S, co); if (v.hurt || busy(S, co)) return; clock(S, co);
}
// What a lost customer costs for a while (the people hired for him, and at a founder’s company the money still being spent on growth that is not coming) is seg.dent, and the price allows for its passing (valuation.js)
function shock(S, co) { // drawn whatever happens, so that one company's luck does not depend on another's
  const v = co.pv, z = SHOCK[v.own], u = rnd(S) * 52, x = rrange(S, ...z.x), y = rrange(S, .08, .22); if (u < z.p) { for (const s of co.segs) { s.rev *= 1 - x; const m = z.m * x * IND[s.ind].mgn, was = spendOn(s); s.mgn -= m; if (z.q) { s.q = Math.max(.05, s.q - z.q); s.g *= .5; } s.dent = (s.dent || 0) + m + was - spendOn(s); } wire(S, 'pv_lost', co, { pct: pct(sig(x, 1), 0) }, -1); } else if (u < z.p + z.w) { for (const s of co.segs) s.rev *= 1 + y; wire(S, 'pv_won', co, { pct: pct(sig(y, 1), 0) }, 1); }
}
function closed(S, co) { // after the engine has closed the quarter
  const v = co.pv, rec = co.q.at(-1); co.sent = 0; co.flow = 0; delete co.did; delete co.own; for (const D of debtsOf(S, co)) if (D.kind !== 'RCF' && !D.pv) { D.cpn += LOAN.ill; D.docs = { ...D.docs, ...LOAN.docs }; club(S, co, D); } // refinanced by the treasurer
  if (co.legalFT?.length) co.legalFT = co.legalFT.filter((x) => S.day - x.d <= 1040); if (rec.div < -.01) recorded(S, co, -rec.div, 'dividend');
  if (['fam', 'esop'].includes(v.own) && !co.dis && !v.hurt && S.day % DAYS_YR >= DAYS_YR - DAYS_QTR && co.h < .05) { const x = co.cash - coRev(co) / 6; if (x > coRev(co) * .01) { payDividend(S, co, x / co.shares); recorded(S, co, x, 'dividend'); } } // nobody leaves more than two months' sales in the till over the new year
  if (!v.hurt) for (const D of debtsOf(S, co)) if (D.pv && D.docs.cov && !D.docs.cov.spring) { const L = ltm(co) * 1.1, r = L > 0 ? totalDebt(S, co) / L : 99; if (r > D.docs.cov.max) { breach(S, co, D, r, L); break; } }
}
export function breach(S, co, D, r, L) { // the club answers: the owner mends it with cash, or pays for a new line. An owner who has done it twice, or has nothing left to protect, does neither
  const v = co.pv, k = capital(S, co), n = v.mends || 0; if (k.V < 1.15 * k.D || n >= 2 && k.V < 1.6 * k.D) return trouble(S, co, 'covenant'); v.mends = n + 1; const x = totalDebt(S, co) - D.docs.cov.max * L;
  if (L > 0 && x < D.face * .4 && chance(S, .5)) { cash(S, co.id, x, 'eqiss'); reduceDebt(S, D, x, 1); if (v.fund) v.fund.px = sig(v.fund.px + x, 4); wire(S, 'pv_cure', co, { amt: about(x) }, -1); return; }
  const fee = D.face * .005; cash(S, co.id, -fee, 'fee'); co.qx.fee += fee; D.cpn += .005; D.pv.w = S.day; D.pv.n++; D.docs = { ...D.docs, cov: { max: sig(Math.min(r, 12) * 1.15, 4), spring: false } }; wire(S, 'pv_eased', co, {}, -1);
}
function runway(S, co) { // a founder's company lives from round to round. Returns true if this one does not
  const v = co.pv, burn = -fcfRun(S, co); if (!(burn > 0) || co.cash >= burn * .75) return false; const k = capital(S, co), E = Math.max(equityValue(k.V, k.D, k.vol), .01), need = burn * 1.6 + coRev(co) * .04;
  if (need > E * .28) { leave(S, co, 'shut'); return true; }
  const p = E / co.shares * .97, up = p >= (v.rpx || 0), f = E * .97 / (E * .97 + need); co.shares += need / p; cash(S, co.id, need, 'eqiss'); v.rpx = sig(p, 4); v.last = { d: S.day, v: sig(E * .97 + need, 4), how: 'round' }; for (const w of v.who) w.w = sig(w.w * f, 4); const b = v.who.at(-1); b.w = sig(b.w + 1 - f, 4); v.rounds = (v.rounds || 0) + 1;
  wire(S, up ? 'pv_round' : 'pv_down', co, { amt: about(need), val: about(v.last.v) }, up ? 1 : -1); return false;
}

// ---------- the clocks ----------
export const funds = (S, co) => { const f = co.pv.fund; return f ? { held: (S.day - f.in) / DAYS_YR, age: (S.day - f.v) / DAYS_YR } : null; };
export function rate(S, co) { // the chance, a year, that the whole of it goes on sale
  const v = co.pv, w = clamp(1.3 - .35 * S.mac.cr, .2, 1.3); if (v.own === 'fam') return w * (v.feud || headAge(S, co) > 75 ? .20 : MIX.fam.sale); if (v.own !== 'spn') return w * (MIX[v.own].sale || 0);
  const { held, age } = funds(S, co); return w * (age >= 9 ? .45 : held < 3 ? .02 : held < 4 ? .08 : held < 7 ? .25 : .35); // a buyout fund buys for five years, keeps a company for four to seven, and has ten to give the money back
}
function clock(S, co) {
  const v = co.pv, may = !(v.cool > S.day), wk = (p) => chance(S, p / 52); if (wk(.4)) wire(S, 'pv_talk', co, {}, 0, 0); if (!v.flaw && wk(.02)) v.flaw = flawed(S, co.ind);
  if (v.own === 'len') { if (S.day >= v.by && may) list(S, co); return; } if (may && wk(rate(S, co))) return list(S, co);
  if (v.own === 'fam' && headAge(S, co) >= 85 && v.who.length > 1 && wk(.25)) { const o = v.who.shift(), W = sum(v.who, (w) => w.w); for (const w of v.who) w.w = sig(w.w / W, 4); if (co.ceo.name === o.n) { const n = v.who.find((w) => w.r.startsWith('president')); co.ceo = newCeo(S); if (n) co.ceo.name = n.n; } delete v.hook; wire(S, 'pv_heir', co, { by: o.n }); return; }
  if (v.own !== 'spn') return; const f = v.fund, { held, age } = funds(S, co);
  if (age >= 11) { f.must ??= S.day + rint(S, 0, 40) * 5; if (S.day >= f.must) { f.must = S.day + DAYS_YR; if (chance(S, .6)) return list(S, co); const k = capital(S, co); v.last = { d: S.day, v: sig(k.EV, 4), how: 'vehicle' }; v.fund = { n: f.n, v: S.day, in: S.day, px: sig(Math.max(k.V - k.D, .1), 4), l0: f.l0, cv: 1 }; wire(S, 'pv_cont', co, { by: houseShort(f.n), val: about(k.EV) }); return; } }
  else if (age >= 10 && !f.ext) { f.ext = 1; wire(S, 'pv_ext', co, { by: houseShort(f.n) }); }
  const e = trueEbitda(co), D0 = totalDebt(S, co); if (e <= 0) return;
  if (held > 2 && held < 4 && S.mac.cr < 1.5 && D0 / e < f.l0 - 1 && wk(.30)) { const r = relend(S, co, Math.min(f.l0 * e, .68 * capital(S, co).EV), 6); if (r?.got > 0) { payDividend(S, co, r.got / co.shares); recorded(S, co, r.got, 'recap'); wire(S, 'pv_div', co, { amt: about(r.D.face - D0), val: about(r.got) }, -1, 2); } return; }
  if (co.liq > 1 && D0 / e < f.l0 && wk(.45)) { const x = rrange(S, .02, .07), c = x * capital(S, co).EV, short = c + minCash(co) * 2 - co.cash; for (const R of debtsOf(S, co)) if (R.kind === 'RCF' && short > 0 && R.commit - R.face > short * 1.3) drawDebt(S, R, short); if (co.cash < c + minCash(co)) return; cash(S, co.id, -c, 'ma'); co.intang += c; for (const s of co.segs) s.rev *= 1 + x; wire(S, 'pv_bolt', co, { pct: pct(sig(x, 1), 0) }); }
}

// ---------- sales ----------
export function list(S, co, due = null, d0 = S.day) { // the bank opens a process
  const v = co.pv, few = S.mac.cr > 1.6, n = few ? rint(S, 1, 3) : rint(S, 2, 5), p = { id: uid(S, 'v'), co: co.id, kind: 'sale', d0, due: due ?? S.day + MIX[v.own].days, stage: 'open', bank: pick(S, FIRMS.bank), n, ...(few ? { few } : {}), mine: null }; S.pv.live.push(p); wire(S, 'pv_open', co, { bank: p.bank, date: fmtDate(S, p.due).replace(/ \d{4}$/, '') }, 0, 2); S.news.at(-1).d = d0; return p; // few: credit was tight when it opened, which everybody knew. n: nobody is told
}
const owns = (S, n, ind) => S.order.some((i) => S.cos[i].pv.fund?.n === n && S.cos[i].ind === ind);
export const accounts = (co) => ({ ...co, hid: 0 }), middling = (k) => (FLAW[k][0] + FLAW[k][1]) / 2; // the company as those know it who have been through the accounts; and what they take off for a flaw, as a share of the business
export function limit(S, co, extra = 0, trade = false) { // the most one bidder would pay for the shares. He has done his work, so he bids on the accounts and not on the book, and he has a banker who will not let him go far past them
  const A = accounts(co), v = co.pv, up = (trade ? PVP.trade : 0) + (v.own === 'ven' ? PVP.vc : 0) + extra, p = rrange(S, PVP.lo, PVP.hi), z = rndn(S), saw = chance(S, SAW), f = v.flaw && (saw || v.flaw.seen) ? middling(v.flaw.k) * capital(S, A).EV : 0;
  return { x: Math.min(whole(S, A, p + up), whole(S, A, PVP.hi + up, .6)) * Math.exp(.015 * z) - f, saw: f > 0, trade };
}
export const floorOf = (S, co) => .95 * whole(S, accounts(co), -9); // below this the owner would sooner keep it
export function best(S, co, n) { let b = { x: 0, saw: false, trade: false }; for (let i = 0; i < n; i++) { const r = limit(S, co, 0, chance(S, TRADE)); if (r.x > b.x) b = r; } return b; }
function sold(S, p) { const co = S.cos[p.co], b = best(S, co, p.n); drop(S, p); if (S.pv.seen[co.id]?.ca != null) ROOM.told(S, co, p, b.x < floorOf(S, co) ? null : b.x); return b.x < floorOf(S, co) ? dry(S, co) : handOver(S, co, b); } // offers are opened, and nobody with a name has made one
export function dry(S, co) { co.pv.cool = S.day + 130; wire(S, 'pv_dry', co, {}, -1); }
export const bizOf = (S, co, eq) => { const k = capital(S, co); return Math.max(eq + k.D - (k.V - k.EV), k.EV * .5); }; // the price of the business, from the price of the shares
export function handOver(S, co, b) { // to somebody without a name
  const v = co.pv, k = capital(S, co), best = b.x; if (b.saw) v.flaw = null; // paid for, and put right
  const EV = bizOf(S, co, best), val = about(EV), was = ownerOf(co), F = HOUSES.filter((n) => n !== v.fund?.n && !owns(S, n, co.ind)); v.last = { d: S.day, v: sig(EV, 4), how: 'sale' };
  const to = pickW(S, Object.keys(BUYS[v.own]), (x) => (x === 'spn' && !F.length ? 0 : BUYS[v.own][x])); if (to === 'trade') { v.gone = { how: 'sold', by: 'a competitor' }; wire(S, 'pv_trade', co, { own: was, val }, 0, 2); return leave(S, co, 'sold'); }
  const n = to === 'spn' ? pick(S, F) : to === 'fam' ? pick(S, OFFICES) : null; if (to === 'spn') passTo(S, co, n); else keepTo(S, co, to, n); const e = trueEbitda(co), I = IND[co.ind], D0 = totalDebt(S, co); let r = null, D1 = 0; const full = e > 0 ? Math.min(e * rrange(S, ...MIX[to].lev) * turns(I), .68 * k.EV) : 0;
  for (const x of [1, .85, .7]) if (!r && full * x > 2) r = relend(S, co, D1 = full * x, rrange(S, 5, 7)); // the company borrows what its new owner pays the old one with
  if (r) cash(S, co.id, -r.got, r.got > 0 ? 'other' : 'eqiss'); else D1 = D0; if (v.fund) { v.fund.px = sig(Math.max(best - (D1 - D0), EV * .1), 4); v.fund.l0 = sig(D1 / Math.max(e, .01), 3); } wire(S, { spn: 'pv_sold', fam: 'pv_office', esop: 'pv_trust' }[to], co, { own: was, by: n && houseShort(n), val }, 0, 2); mark(S, co, true);
}
const BUYS = { fam: { spn: .65, trade: .2, esop: .15 }, spn: { spn: .7, trade: .12, fam: .1, esop: .08 }, ven: { spn: .7, trade: .3 }, esop: { spn: .8, trade: .2 }, len: { spn: .65, trade: .2, fam: .15 } }; // who a seller of each kind sells to
export const cleared = (v) => { for (const k of ['hook', 'feud', 'mends', 'by', 'cool', 'rpx', 'fund']) delete v[k]; };
function keepTo(S, co, own, n) { // a family that buys, or the employees' trust. Neither means to sell
  const v = co.pv; cleared(v); co.div = 0; Object.assign(v, { own, who: [{ n: n || 'The employees’ trust', r: n ? 'bought it' : 'bought it with a loan', w: 1 }], adj: sig(rrange(S, ...MIX[own].adj), 3) }); co.tag = own === 'fam' ? 'family' : null; co.mg.pay = MIX[own].pay; co.lax = rrange(S, 0, .06);
}
export function passTo(S, co, n) { // a fund takes over. Its people look at the overheads in the first week
  const v = co.pv; cleared(v); co.div = 0; Object.assign(v, { own: 'spn', who: [{ n, r: 'the fund', w: 1 }], fund: { n, v: S.day - rint(S, 0, 5 * DAYS_YR), in: S.day, px: 0, l0: 5 }, adj: sig(rrange(S, ...MIX.spn.adj), 3) }); co.tag = 'lbo'; co.mg.pay = 0; co.lax = rrange(S, -.02, .04); if (chance(S, .5)) co.ceo = newCeo(S);
}
function leave(S, co, how) { // off the register for good. It keeps its name and its page
  const p = busy(S, co); if (p) drop(S, p); co.pv.gone = { ...co.pv.gone, d: S.day, how }; if (how === 'shut') wire(S, 'pv_shut', co, {}, -1, 2); delete co.pv.quiet; delete co.pv.hurt; delete co.pv.flaw; killCompany(S, co, { kind: 'cash', px: co.px }); S.order = S.order.filter((i) => i !== co.id); co.q = []; co.legalFT = []; delete S.pv.seen[co.id];
}

// ---------- trouble ----------
const WHY = { missed: 'It has missed an interest payment.', maturity: 'Its loan falls due before long and nobody has offered to replace it.', covenant: 'It has broken a covenant, and its owner has not mended it.' };
export const whyHurt = (x) => WHY[x?.why] || WHY.maturity;
export function trouble(S, co, why, days = rint(S, 30, 45)) {
  const v = co.pv; if (v.hurt) return; const p = busy(S, co); if (p) { drop(S, p); wire(S, 'pv_pull', co, {}, -1); if (S.pv.seen[co.id]?.ca != null) ROOM.told(S, co, p, undefined); }
  v.hurt = { d: S.day, due: S.day + days, why: WHY[why] ? why : 'maturity', stage: 'offer', av: sig(.6 * inPlay(S, co), 4) }; for (let i = 0; i < 2; i++) mark(S, co, true); S.pv.live.push({ id: uid(S, 'v'), co: co.id, kind: 'hurt', d0: S.day, due: v.hurt.due, stage: 'open', sells: sellers(S, co), mine: null }); wire(S, 'pv_hurt', co, { why: WHY[v.hurt.why] }, -1, 2); // marked twice: the first says how likely it is to fail, and only then does nobody count on its loan being renewed
}
// Two of the people it owes would sooner have money today: a lender with a piece of the first lien, and a supplier. off: how far under the price of the loan he would go
function sellers(S, co) {
  const L = debtsOf(S, co).filter((D) => D.kind === 'TL' && D.rank < 30).sort((a, b) => b.face - a.face)[0], q = rrange(S, .10, .34), off = rrange(S, .02, .04), t = Math.min(rrange(S, .25, 5), .4 * co.otherL), out = [];
  if (L && L.face * q >= .25) out.push({ k: 'loan', debt: L.id, amt: sig(L.face * q, 3), off: sig(off, 3) }); if (t >= .25) out.push({ k: 'claim', amt: sig(t, 2) }); return out;
}
export function moreTime(S, co) { // a business worth more than it owes: two more years for one more point, and something from the owner
  const v = co.pv, k = capital(S, co), arr = co.dis?.arr || 0, put = Math.max(.05 * k.D, arr + minCash(co) * 2 - co.cash); cash(S, co.id, put, 'eqiss'); if (arr) { cash(S, co.id, -arr, 'int'); const ds = debtsOf(S, co).filter((D) => D.face > 0), W = sum(ds, (D) => D.face); for (const D of ds) payHolders(S, D, arr * D.face / W); } co.dis = null;
  for (const D of debtsOf(S, co)) { if (D.tc) continue; D.mat = Math.max(D.mat, S.day) + 2 * DAYS_YR; D.name = D.name.replace(/due \d{4}$/, `due ${yearOf(S, D.mat)}`); if (D.kind !== 'RCF') { D.cpn += .01; club(S, co, D); } } v.mends = 1; delete v.hurt; wire(S, 'pv_amend', co, { amt: about(put) }); return put;
}
function resolve(S, p) { // nobody came. More time if the business is worth more than it owes; otherwise its lenders take it, in court or out
  const co = S.cos[p.co], v = co.pv, x = v.hurt; if (x.stage === 'court') { drop(S, p); return rebuild(S, co, x.how); }
  const k = capital(S, co); if (k.V > 1.1 * k.D) { drop(S, p); moreTime(S, co); return void mark(S, co, true); }
  const u = rnd(S); if (u >= .75) { drop(S, p); return rebuild(S, co, 'keys'); } const plan = u < .45; Object.assign(x, { stage: 'court', how: plan ? 'plan' : '363', d1: S.day, due: S.day + (plan ? rint(S, 30, 50) : rint(S, 60, 85)) }); p.due = x.due; p.stage = 'court'; co.mg.manual = true; wire(S, plan ? 'pv_file' : 'pv_363', co, {}, -1, 2); // no case file: the page and the wire say what happened
}
function rebuild(S, co, how) { // the old debt goes, a smaller loan comes, and somebody else owns it. how: 'plan' or 'keys' (the lenders), '363' (another fund)
  const v = co.pv, k = capital(S, co), old = ownerOf(co), keep = sig(Math.max(.5, Math.min(.55 * k.D, .5 * k.EV)), 4), T = 5, mat = at(S, T); for (const D of debtsOf(S, co)) removeDebt(S, D); delete co.owed; delete co.mg.manual; co.dis = null; delete v.hurt; delete v.mends;
  if (how === '363') { const F = HOUSES.filter((n) => n !== v.fund?.n && !owns(S, n, co.ind)); co.otherL *= .3; passTo(S, co, pick(S, F.length ? F : HOUSES)); }
  else { cleared(v); co.div = 0; Object.assign(v, { own: 'len', who: [{ n: 'Its lenders', r: 'took it for what they were owed', w: 1 }], by: S.day + rint(S, 100, 240) }); co.tag = null; co.mg.pay = 0; }
  const need = minCash(co) * 3 - co.cash; if (need > 0) cash(S, co.id, need, 'eqiss'); const c = sig(Math.max(trueEbitda(co) * .6, coRev(co) * .03), 3); addDebt(S, co, { kind: 'RCF', name: `Exit Revolver due ${yearOf(S, mat)}`, rank: 20, face: 0, commit: c, lenders: { ST: 1 }, fix: false, cpn: .0425, mat, docs: { ...genDocs(S, co, 'RCF'), cov: { max: 99, spring: true } } });
  mark(S, co, false); const q = quote(S, co, keep, T); club(S, co, addDebt(S, co, { kind: 'TL', name: `Exit Term Loan due ${yearOf(S, mat)}`, rank: 20, face: keep, fix: false, cpn: clamp(q.cpn, .04, .09), amort: .01, mat, callDay: S.day, callPrem: 0, docs: genDocs(S, co, 'TL', LOAN.docs) }));
  if (how === '363') { v.fund.px = sig(Math.max(k.EV - keep, .1), 4); v.fund.l0 = sig(keep / Math.max(trueEbitda(co), .01), 3); } if (how !== 'keys') co.legalFT = []; v.last = { d: S.day, v: sig(k.EV, 4), how }; mark(S, co, true); trim(S, co); wire(S, { plan: 'pv_plan', '363': 'pv_court', keys: 'pv_keys' }[how], co, { own: old, by: v.fund ? houseShort(v.fund.n) : '', amt: about(keep) }, 0, 2);
}

// ---------- what anybody may say of one ----------
// People who guess, guess off the book, and round. The same guess all quarter, moving only with the market.
export function guess(S, co) { const z = mkRng(hash(`${S.seed}|${co.id}|guess|${qtrIdx(S.day)}`)), m = marketEV(S, co) * Math.exp(rndn(z) * .07); return { lo: sig(m * .82, 2), hi: sig(m * 1.2, 2) }; }
export const hearsay = (S, co) => ({ sales: sig(coRev(co), 1), ...guess(S, co) }); // all of stage 0 that is a number
export function book(S, co) { const e = estEbitda(co), a = Math.max(0, e) * co.pv.adj, k = capital(S, co), EV = k.EV; return { sales: coRev(co), ebitda: e, adds: a, stated: e + a, debt: k.D, cash: co.cash, net: k.D - (k.V - k.EV), lo: sig(EV * (1 + PVP.lo), 3), hi: sig(EV * (1 + PVP.hi + .03), 3) }; } // stage 1: as the seller states it, and the banker's range. net: what comes off the price of the business to get to the price of the shares, which nobody could bid without knowing
export const owed = (S, co) => debtsOf(S, co).filter((d) => d.face > .005).map((d) => ({ id: d.id, name: d.name, face: d.face, mat: d.mat })); // known to everybody once a company is in trouble: its lenders have organised, and talk
export function paidOut(S, co) { // each payment out of new loans by itself, and ordinary dividends a year at a time
  const L = []; for (const x of co.legalFT || []) { if (S.day - x.d > 4 * DAYS_YR || !(x.amt > .01)) continue; const y = Math.floor(x.d / DAYS_YR), a = x.kind === 'dividend' && L.find((z) => z.kind === 'dividend' && z.n === x.n && z.y === y); if (a) { a.amt += x.amt; a.d = Math.max(a.d, x.d); } else L.push({ ...x, y }); } return L.filter((x) => x.amt > .05).sort((a, b) => a.d - b.d);
}

// ---------- the days ----------
function letter(S) { // one, to a player who has just arrived. Written on the private counter, so that it moves nothing
  inbox(S, { from: pick(S, FIRMS.bank), subj: 'A market without a tape', kind: 'private', pause: false, // it asks for nothing. The way to the page is put under it by inbox.js
    body: `Most companies are not listed. We keep a file on ${S.order.length} of them: families, buyout funds, founders with other people’s money, and a few that belong to whoever is on shift.\n\nThey have no ticker, no results day and no price. What there is instead is a last sale, a rumour and a banker. We are the banker.\n\nThe page is called Private, and is under Raiding, after Deals.` });
}
function daily(S) {
  if (!S.pv) { if (!open(S)) return; } const p = S.pv, n = S.day - p.d0;
  const have = ROOM.means(S), due = p.live.filter((x) => x.due <= S.day); for (const x of due) if (x.mine) ROOM.award(S, x); // he has bid, so people with names may be in it, and it is settled in the open
  within(S, () => {
    if (n === 5 && p.d0 <= (S.flags.t0 || 0) + 1) letter(S);
    for (const id of [...S.order]) { const co = S.cos[id]; if (co.rd % 5 === S.day % 5 && co.status !== 'dead') week(S, co); }
    for (const x of [...p.live]) if (x.due <= S.day && p.live.includes(x) && S.cos[x.co].pv?.quiet && !x.mine) x.called ? ROOM.lapsed(S, x) : x.kind === 'sale' ? sold(S, x) : resolve(S, x);
    if (n > 0 && n % 43 === 0 && S.order.length < 56 && p.res < RESERVES.length) { const co = born(S, RESERVES[p.res++]); wire(S, 'pv_new', co, { hq: co.hq.split(',')[0], ind: IND[co.ind].name.toLowerCase() }); }
    ROOM.post(S, have);
  });
  ROOM.daily(S);
}
export const isQuiet = (S, id) => typeof id === 'string' && !!(S.cos[id]?.pv?.quiet || S.cos[S.debts[id]?.co]?.pv?.quiet);
// Every decision about a listed company goes through here on its way to the engine (index.js), and none of them may be made about one that has no market.
const FREE = /^(pv|inbox|career|goal|game|ui)\./;
const TAPE = /^(eq|opt|swp|trs|tip|research|block)\./; // what is done on a screen or behind one. None of it can be done to a private company that somebody else owns, in play or not
export const noMarket = (S, a) => { if (!S.pv || FREE.test(a.type)) return null; if (TAPE.test(a.type)) for (const id of [a.co, a.und, a.und?.id]) if (typeof id === 'string' && S.cos[id]?.pv && !S.cos[id].pv.quiet && veiled(S, S.cos[id])) return { ok: false, msg: `${S.cos[id].name} is private. What can be done about it is on its page.` }; for (const k in a) { const v = a[k], id = isQuiet(S, v) ? v : v && typeof v === 'object' && !Array.isArray(v) && isQuiet(S, v.id) ? v.id : null; if (id) return { ok: false, msg: `${(S.cos[id] || S.cos[S.debts[id].co]).name} is private. There is no market in it, and nobody has answered the telephone.` }; } return null; };

// A quiet company that cannot pay is dealt with here. Any other goes where it always went.
const prev = H.onDistress; H.onDistress = (S, co, why, ...x) => (co.pv?.quiet ? trouble(S, co, why) : prev?.(S, co, why, ...x));
export default { daily, weekly: (S) => { if (S.pv) ROOM.weekly(S); }, actions: ROOM.actions };
