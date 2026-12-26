// Money that must not come from nowhere: interest by the day, for lenders and borrowers alike; results that agree
// with their own headlines; blocks, bids and forced sales that cannot be played against their own price impact.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, startGame, step, act, audit } from '../js/engine/index.js';
import * as L from '../js/engine/ledger.js';
import * as T from '../js/engine/trade.js';
import { account, netWorth, moved, ownBid, tradeDebt, settleTax, ordersDaily, borrowFee, carryDaily, tradeEq, quoteEq, placeOrder, workPath, impact, TAPE } from '../js/engine/market.js';
import * as D from '../js/engine/derivs.js';
import { splitShares } from '../js/engine/manage.js';
import { closeQuarter, financing, raiseEmergency, minCash, effCpn, cashYield } from '../js/engine/company.js';
import { newGov, priceGovs } from '../js/engine/state.js';
import { absorb } from '../js/engine/corp.js';
import { companyEvent } from '../js/engine/events.js';
import { surprise } from '../js/analytics/screener.js';
import { repriceDebt, debtYield } from '../js/engine/valuation.js';
import { H } from '../js/engine/hooks.js';
import { spct, pct, num, bps } from '../js/engine/util.js';

const near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b} (tol ${tol})`);
const game = (seed = 'm', days = 0, o = {}) => { const S = newGame({ seed, difficulty: 'heir', years: 0, ...o }); for (let i = 0; i < days; i++) step(S); return S; };
const pub = (S) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.deal && !c.dis);
const ok = (r) => { assert.equal(r.ok, true, r.msg); assert.ok(!/undefined|NaN/.test(r.msg), r.msg); return r; };
const clean = (S) => assert.deepEqual(audit(S), []);
const term = (S, c) => L.debtsOf(S, c).filter((d) => d.kind !== 'RCF' && d.face > 1);
const bond = (S, f = () => true) => { for (const c of pub(S)) for (const d of term(S, c)) if (d.face > 200 && c.h < .01 && (d.holders.ST || 0) > 20 && c.rd !== S.day % 65 && f(d, c)) return d; };
const own = (S, c, f = .6) => { L.transferShares(S, 'PUB', 'P', c, Math.min(c.shares * f, L.publicFloat(c)), c.px); return c; };

// ---------- interest ----------
test('Treasuries pay by the day, so the day before a coupon is worth no more than any other', () => {
  const S = game('gov', 129), g = Object.values(S.govs).find((x) => x.bench === '10-Year Note'); ok(act(S, { type: 'gov.trade', gov: g.id, face: 2000 }));
  const P = S.ents.P, inc = P.cf.inc || 0, log = S.log.length; step(S); step(S); near((P.cf.inc || 0) - inc, 2000 * g.cpn * 2 / 260, 1e-9, 'two days of coupon over the old coupon date'); assert.ok(S.log.slice(log).every((x) => !/coupon|Treasur/i.test(x.t)), 'and no line in the log for it'); near(P.tax.ord, P.cf.inc + (P.cf.int || 0), 1e-9, 'taxed as interest'); clean(S);
  const Z = structuredClone(S), z = Z.govs[g.id]; delete z.cd; const i0 = Z.ents.P.cf.inc, last = Z.day - (130 - (z.mat - Z.day) % 130) % 130; step(Z); near(Z.ents.P.cf.inc - i0, 2000 * z.cpn * (Z.day - Math.max(z.issued, last)) / 260, 1e-9, 'an old save is paid from its last half-yearly coupon'); step(Z); near(Z.ents.P.cf.inc - i0, 2000 * z.cpn * (Z.day - Math.max(z.issued, last)) / 260, 1e-9);
});

test('a bond trades with accrued interest, and owning it over the coupon date earns only the days', () => {
  const S = game('acc', 40), d = bond(S, (x, c) => (c.rd - S.day % 65 + 65) % 65 === 5), c = S.cos[d.co], P = S.ents.P, days = S.day - L.paidTo(S, d);
  near(L.accrued(S, d), effCpn(S, d) * days / 260, 1e-12); assert.equal(days, 60); const J = JSON.stringify(S), p = T.previewDebt(S, { debt: d.id, face: 5 }); assert.equal(JSON.stringify(S), J); near(p.accr, 5 * L.accrued(S, d), 1e-12);
  const cash = P.cash, nw = netWorth(S, 'P'), r = ok(act(S, { type: 'debt.trade', debt: d.id, face: 5 })); near(cash - P.cash, p.cost, 1e-9, 'the preview is the cash'); assert.match(r.msg, /accrued interest/); near(netWorth(S, 'P'), nw - 5 * (r.avg - d.px), 1e-9, 'accrued interest bought is not a loss');
  while (S.day % 65 !== c.rd) step(S); near(P.cf.inc, 5 * effCpn(S, d) * 5 / 260, 5e-4, 'five days, not a quarter'); near(L.accrued(S, d), 0, 1e-12); clean(S);
  const S2 = game('acc', 40), D2 = S2.debts[d.id], n0 = S2.ents.P.cash; ok(act(S2, { type: 'debt.trade', debt: d.id, face: 5 })); const s = ok(act(S2, { type: 'debt.trade', debt: d.id, face: -5 })); near(S2.ents.P.cf.inc, 0, 1e-12); assert.ok(S2.ents.P.cash < n0); assert.ok(s.accr > 0); assert.ok(D2.holders.P == null); clean(S2);
});

test('a quarter end moves no net worth, for the holder or across the tax year', () => {
  const S = game('qe', 30), d = bond(S, (x, c) => !c.div), c = S.cos[d.co], P = S.ents.P; ok(act(S, { type: 'debt.trade', debt: d.id, face: 8 })); S.day += (c.rd - S.day % 65 + 65) % 65 || 65; c.mg.manual = true; const w = netWorth(S, 'P'), px = d.px; closeQuarter(S, c); d.px = px; near(netWorth(S, 'P'), w, 1e-9);
  const Z = game('qe', 30), z = Z.debts[d.id]; ok(act(Z, { type: 'debt.trade', debt: z.id, face: 8 })); const ord = Z.ents.P.tax.ord; Z.ents.P.tax.ord = -1; const n = netWorth(Z, 'P'); settleTax(Z, 'P'); assert.equal(Z.ents.P.tax.ord, -1, 'interest paid away before the year end offsets the coupon after it'); near(netWorth(Z, 'P'), n, 1e-9); assert.ok(Number.isFinite(ord));
});

test('a loan drawn for forty days costs forty days, wherever the quarter ends', () => {
  const S = game('rcf', 10), c = pub(S).find((x) => { const r = L.debtsOf(S, x).find((d) => d.kind === 'RCF'); return r && r.commit > 50 && r.face < 1e-6 && (x.rd - 10 + 65) % 65 > 50 && x.h < .01; }), R = L.debtsOf(S, c).find((d) => d.kind === 'RCF'), amt = R.commit * .8, Z = structuredClone(S), z = Z.cos[c.id];
  L.drawDebt(S, R, amt); assert.equal(R.ad, S.day); for (const X of [S, Z]) X.day += 20; L.drawDebt(S, R, R.commit * .2); near(L.accrued(S, R) * R.face, amt * effCpn(S, R) * 20 / 260, 1e-9, 'a second draw does not age the first'); for (const X of [S, Z]) X.day += 20; const want = effCpn(S, R) * (amt * 40 + R.commit * .2 * 20) / 260; L.reduceDebt(S, R, R.face, 1); near(L.owedBy(c), want, 1e-9); const lent = (X) => Object.values(X.ents).reduce((t, e) => t + e.cash, 0); near(lent(S), lent(Z), 1e-6);
  for (const [X, x] of [[S, c], [Z, z]]) { X.day += (x.rd - X.day % 65 + 65) % 65; x.mg.manual = true; } const a = closeQuarter(S, c), b = closeQuarter(Z, z); near(a.int - b.int, want, 2e-4 * a.int + 1e-6, 'charged'); assert.equal(c.owed, undefined); near(lent(S) - lent(Z), want, 1e-6, 'and paid out'); clean(S);
});

test('interest on exchanged paper is still owed, follows the issuer into a merger, and costs its holder nothing', () => {
  const S = game('xch', 30), d = bond(S), c = S.cos[d.co]; ok(act(S, { type: 'debt.trade', debt: d.id, face: 10 })); const w = netWorth(S, 'P'), f = d.holders.P, ai = f * L.accrued(S, d); assert.ok(ai > 0);
  const X = { ...S, cos: { ...S.cos, [c.id]: { ...c } } }, D = { ...d, holders: { ...d.holders } }, before = JSON.stringify(c.owed); X.debts = { ...S.debts, [d.id]: D }; X.ents = { ...S.ents, P: structuredClone(S.ents.P) }; L.moveDebt(X, 'P', null, D, f, 1, { noTax: true }); assert.equal(JSON.stringify(c.owed), before, 'a preview on shallow copies leaves the original alone');
  L.moveDebt(S, 'P', null, d, f, d.px, { noTax: true }); d.face -= f; const N = L.addDebt(S, c, { kind: 'NOTE', name: 'New Notes', face: f, holders: { P: f }, px: d.px, cpn: d.cpn }); near(L.accrued(S, N), 0, 0); near(netWorth(S, 'P'), w, 1e-9); near(c.owed.P, ai, 1e-12); clean(S);
  const A = pub(S).find((x) => x.id !== c.id && x.ind !== c.ind); absorb(S, A, c, c.px * c.shares); near(A.owed.P, ai, 1e-12); assert.equal(c.owed, undefined);
  const e = bond(S), k = L.accrued(S, e); assert.ok(k > 0); S.cos[e.co].dis = { d: S.day, why: 'missed', arr: 1 }; assert.equal(L.accrued(S, e), 0, 'paper in default trades flat');
});

test('company cash earns by the day: lending it to a subsidiary overnight earns nothing extra', () => {
  const S = game('park', 20), c = own(S, pub(S).find((x) => !x.ctrl && x.px * x.shares < 400 && L.publicFloat(x) > x.shares * .7 && x.cash > 3)); c.mg.manual = true; while (S.day % 65 !== (c.rd + 64) % 65) step(S); const Z = structuredClone(S), g = L.groupStake(S, 'P', c), a0 = c.ac.ci;
  const r = ok(act(S, { type: 'cap.loan', from: 'P', to: c.id, amt: 200, rate: 0 })); step(S); step(Z); ok(act(S, { type: 'cap.repay', debt: r.debt })); const x = c.q.at(-1), z = Z.cos[c.id].q.at(-1); assert.equal(x.d, S.day); near(x.inc - z.inc, 200 * cashYield(S) / 260, 2e-3, 'one day of it'); assert.ok(a0 > 0 && g > .5);
});

test('saves from before interest ran by the day still load and pay about a quarter', () => {
  const S = game('old', 50); for (const i in S.debts) delete S.debts[i].ad; for (const i in S.cos) { delete S.cos[i].ac.ci; } for (const i in S.govs) delete S.govs[i].cd; const Z = JSON.parse(JSON.stringify(S)); for (let i = 0; i < 66; i++) { step(Z); step(S); } clean(Z);
  let n = 0; for (const id of Z.order) { const q = Z.cos[id].q.at(-1), p = S.cos[id].q.at(-1); if (!q || q.d !== p.d) continue; n++; near(q.int, p.int, .05 * p.int + .02, id); near(q.inc, p.inc, .05 * p.inc + .05, id); } assert.ok(n > 250, `${n}`);
});

// ---------- results ----------
test('the estimate on file is the one the headline was written about', () => {
  const S = game('est', 0), was = H.onReport, seen = []; H.onReport = (X, c, q, s) => { was?.(X, c, q, s); seen.push([q, s]); }; try { for (let i = 0; i < 80; i++) step(S); } finally { H.onReport = was; }
  assert.ok(seen.length > 250); const c = pub(S)[60], q0 = closeQuarter(S, Object.assign(c, { ac: { rev: 50, ebitda: -9, wk: 13, ci: 0 }, hid: .1 })); near(surprise(q0), Math.exp(.1) - 1, 1e-4, 'a loss smaller than feared'); for (const [q, s] of seen) if (Math.abs(q.est) > 1e-3) near(surprise(q), Math.exp(s) - 1, 2e-4, `ebitda ${q.ebitda} est ${q.est}`);
});

test('refinancing fees paid at the close are expensed next quarter, and book equity rolls forward throughout', () => {
  const S = game('fee', 5), c = pub(S).find((x) => x.h < .008 && !x.ctrl && x.nol === 0 && term(S, x).some((d) => d.face > 100 && d.mat - S.day > 900) && !Object.keys(x.port.eq).length), d = term(S, c).find((x) => x.face > 100 && x.mat - S.day > 900); c.cash = minCash(c) * 2; c.div = 0; const next = () => { S.day += (c.rd - S.day % 65 + 65) % 65 || 65; c.ac.wk = 13; return closeQuarter(S, c); };
  next(); d.mat = S.day + 65 + 200; c.cash = Math.min(c.cash, d.face * .5); const p = next(); const fee = c.qx.fee; assert.ok(fee > .1, `refinanced for ${fee}`); assert.ok(!S.debts[d.id] || S.debts[d.id].mat > S.day + 300); const q = next(); assert.ok(q.one <= -fee + 1e-4, `${q.one} includes ${fee}`); near(q.eq - p.eq, q.ni + q.eqi + q.bb + q.div, 2e-3 * Math.max(1, Math.abs(q.eq)), 'roll-forward');
});

test('a plant fire costs what it charges', () => {
  const S = game('fire', 6), c = pub(S).find((x) => x.ind === 'CHEM' && x.ppe > 50), ppe = c.ppe, book = c.cash - c.otherL, one = c.qx.one; assert.ok(companyEvent(S, c, 'plant_fire', 1)); assert.equal(c.ppe, ppe); assert.ok(c.qx.one < one); near(c.cash - c.otherL - book, c.qx.one - one, 1e-9);
});

test('new bills are priced off the curve on the day they are issued', () => {
  const S = game('bill', 3); for (const [T1, n] of [[.25, '3-Month Bill'], [1, '1-Year Bill'], [10, '10-Year Note']]) { const g = newGov(S, T1, n), px = g.px; priceGovs(S); assert.equal(g.px, px); if (T1 <= 1) assert.ok(px < 1 && px > .9); }
  for (let i = S.day; i < 65; i++) step(S); const g = Object.values(S.govs).filter((x) => x.bench === '1-Year Bill').at(-1), w = netWorth(S, 'P'); assert.equal(g.issued, 65); ok(act(S, { type: 'gov.trade', gov: g.id, face: 900 })); step(S); near(netWorth(S, 'P'), w, 3, 'nothing is lost overnight');
});

// ---------- price impact ----------
test('a sound company\'s bond follows the curve every day, not once a week', () => {
  const S = game('stale', 8), px = {}, all = () => pub(S).filter((c) => c.h < .05).flatMap((c) => term(S, c).filter((d) => d.fix)); for (const d of all()) px[d.id] = d.px; S.mac.lvlShock += .008; step(S); // rates rise by most of a point overnight
  const rows = all().filter((d) => px[d.id] && d.mat - S.day > 520); assert.ok(rows.length > 100); let same = 0, off = 0, ytm = 0;
  for (const d of rows) { const c = S.cos[d.co], x = structuredClone({ debts: Object.fromEntries(c.debt.map((i) => [i, S.debts[i]])) }); if (d.px === px[d.id]) same++; repriceDebt({ ...S, debts: x.debts }, c); off = Math.max(off, Math.abs(x.debts[d.id].px / d.px - 1)); ytm = Math.max(ytm, Math.abs(d.ytm - debtYield(S, d))); }
  assert.equal(same, 0, `${same} of ${rows.length} prices did not move`); assert.ok(off < .006, `${off}: the price is within what a week does to the recovery`); near(ytm, 0, 1e-6, 'and the yield is the yield at that price');
});

// A world without dice: one company worth c.px, whose price moves with order flow and nothing else. H is a stake held from long ago, in days of volume.
const still = (seed, H = 0) => {
  const S = game(seed, 3), c = pub(S).find((x) => !x.ctrl && !x.def.pill && x.h < .02 && x.px > 8 && x.px * x.shares > 800 && x.px * x.shares < 4000 && L.publicFloat(x) > x.shares * .85 && !D.listed(S, { t: 'eq', id: x.id })), base = c.px, adv = c.adv; S.orders = []; c.flow = 0; c.div = 0; c.vol = adv; S.ents.P.cash = 1e6;
  const M = (S.flags.ma ||= { stk: {}, still: {}, seats: {}, sour: {}, cred: {}, gm: {}, knight: {}, past: [] }); (M.hsr ||= {})[c.id] = { d: S.day, clear: S.day, s: 0, last: 0, told: true }; if (H) L.transferShares(S, 'PUB', 'P', c, H * adv, base); S.ents.P.cash = 1e6;
  const W = { S, c, adv, base, buy: (x) => ok({ msg: 'a trade', ...tradeEq(S, 'P', c.id, x * adv, { force: true }) }), work: (x, part = .5) => placeOrder(S, { eid: 'P', co: c.id, side: Math.sign(x), q: Math.abs(x) * adv, part, exp: S.day + 999 }), do: (a) => ok(act(S, { as: 'P', co: c.id, ...a })), days: (n, f) => { for (let i = 0; i < n; i++) { S.day++; c.flow *= 1 - 1 / TAPE.days; c.px = base * Math.exp(c.flow); ordersDaily(S); D.default.daily(S); f?.(i); } } };
  W.out = () => { S.orders = []; const q = L.pos(S, 'P', c.id); if (q) W.buy(-q / adv); return (S.ents.P.cash - 1e6) / (H * adv * base) - 1; }; return W; // what the stake fetched, against the price before any of it
};
test('one tally: whatever an order is cut into, and whatever it is dressed as, it moves the price once', () => {
  for (const seed of ['t1', 't2']) {
    const push = (f) => { const W = still(seed); f(W); return Math.log(W.c.px / W.base); }, whole = push((W) => W.buy(4)); assert.ok(whole > .01);
    near(push((W) => { for (let i = 0; i < 40; i++) W.buy(.1); }), whole, .02 * whole, 'forty orders'); near(push((W) => { for (let i = 0; i < 40; i++) W.do({ type: 'swp.open', kind: 'trs', side: 'long', q: .1 * W.adv, T: 1 }); }), whole, .02 * whole, 'forty swaps');
    near(push((W) => { for (let i = 0; i < 20; i++) { W.do({ type: 'swp.open', kind: 'trs', side: 'long', q: .1 * W.adv, T: 1 }); W.buy(.1); } }), whole, .02 * whole, 'swaps and shares in turn');
    const opt = (n, legs) => push((W) => { const S = W.S, ex = D.expiries(S), leg = (i) => { const exp = ex[1 + (i >> 1)], k = D.strikes(S, W.c.id, exp).filter((x) => x >= W.base * .97)[i % 2]; return { und: W.c.id, cp: 'C', k, exp }; }; const q = Math.floor(2 * W.adv * 1e4); if (legs) W.do({ type: 'opt.combo', legs: Array.from({ length: legs }, (_, i) => ({ ...leg(i), q: Math.floor(q / legs) })) }); else for (let i = 0; i < n; i++) W.do({ type: 'opt.trade', ...leg(0), q: Math.floor(q / n) }); });
    const one = opt(1); near(opt(60), one, .06 * one, 'sixty option orders'); assert.ok(opt(0, 8) < one * 1.1, `eight legs push ${opt(0, 8)}, one ${one}`);
    const W = still(seed); W.buy(4); W.days(1); const next = Math.log(1 + tradeEq(W.S, 'P', W.c.id, 4 * W.adv, { force: true }).moved); assert.ok(next < .6 * whole, 'the market remembers yesterday'); W.days(90); near(impact(W.S, W.c, W.adv) / impact(W.S, { ...W.c, mem: undefined }, W.adv), 1, .05, 'and has forgotten in four months');
  }
});
test('nobody can push up what he already holds and sell it there', () => {
  const crumb = (x) => (W) => W.days(50, () => W.buy(x)), T = {
    'a little every day': crumb(.15), 'less every day': crumb(.03), 'a little every day, worked out again': (W) => W.days(50, () => { W.buy(.15); W.work(-.15); }), 'a lot, once': (W) => W.buy(4), 'a lot, the day before': (W) => { W.buy(4); W.days(1); }, 'a patient broker': (W) => { W.work(5, .1); W.days(50); },
    'twenty swaps, delivered': (W) => { for (let i = 0; i < 20; i++) W.do({ type: 'swp.open', kind: 'trs', side: 'long', q: .2 * W.adv, T: 1 }); for (const w of [...W.S.ents.P.port.swp]) W.do({ type: 'trs.physical', id: w.id }); }, 'a swap left to run': (W) => { W.do({ type: 'swp.open', kind: 'trs', side: 'long', q: 4 * W.adv, T: .25 }); },
    'one-lot calls, sold back in one': (W) => { const exp = D.expiries(W.S)[1], k = D.strikes(W.S, W.c.id, exp).find((x) => x >= W.base); for (let i = 0; i < 200; i++) W.do({ type: 'opt.trade', und: W.c.id, cp: 'C', k, exp, q: 1 }); W.do({ type: 'opt.trade', und: W.c.id, cp: 'C', k, exp, q: -200 }); },
    'forty blocks of ten shares': (W) => { const { S, c } = W; L.transferShares(S, 'PUB', 'SPN', c, c.shares * .1, c.px); S.ents.SPN.port.eq[c.id].cost = c.shares * .1 * c.px * 1.1; for (let i = 0; i < 40; i++) W.do({ type: 'block.buy', from: 'SPN', q: 1e-5 }); W.days(1); },
  };
  for (const seed of ['t1', 't2']) for (const k in T) { const W0 = still(seed, 20), W = still(seed, 20), base = W0.out(); T[k](W); const swaps = () => W.S.ents.P.port.swp.length; let got = W.out(); if (swaps()) { while (swaps()) W.days(1); got = W.out(); } assert.ok(base < -.02 && base > -.08); assert.ok(got < base + 5e-4, `${seed}, ${k}: the stake fetched ${(got * 100).toFixed(2)}%, against ${(base * 100).toFixed(2)}% for just selling it`); clean(W.S); }
});
test('an ordinary round trip pays what it always paid, and rivals are none the wiser', () => {
  const W = still('t1'), { S, c, adv } = W, fresh = (q) => quoteEq(S, { ...c, mem: undefined }, q); W.buy(3); assert.equal(S.ents.P.port.eq[c.id].q, 3 * adv); assert.equal(c.tf, undefined);
  for (const d of [0, 1, 9, 55]) { W.days(d); assert.equal(quoteEq(S, c, -3 * adv).avg, fresh(-3 * adv).avg, 'getting out whole, or in part, costs what it did'); assert.equal(quoteEq(S, c, -adv).avg, fresh(-adv).avg); }
  assert.ok(quoteEq(S, c, adv).avg > fresh(adv).avg * .99); W.out(); assert.ok(S.ents.P.cash < 1e6);
  const worked = (forget) => { const X = still('t2'), f = () => { if (forget) delete X.c.mem; }, go = (x) => { X.work(x, .5); while (X.S.orders.length) X.days(1, f); }; go(9); go(-9); return 1e6 - X.S.ents.P.cash; }, a = worked(false), b = worked(true); assert.ok(a > b * .97 && a < b * 1.12, `working in and out costs ${a.toFixed(2)}, and ${b.toFixed(2)} if the market forgot every night`);
  const T1 = game('t3', 40); assert.ok(T1.order.every((i) => !T1.cos[i].mem), 'only the player is remembered'); assert.ok(T1.order.some((i) => T1.cos[i].tf));
  const X = still('t1', 3).S, y = X.cos[c.id]; delete y.mem; y.tf = { d: X.day, b: 2 * adv, s: 0 }; const Z = JSON.parse(JSON.stringify(X)); assert.ok(tradeEq(Z, 'P', c.id, adv, { force: true }).ok); assert.ok(Z.cos[c.id].mem.b > 0); assert.equal(Z.cos[c.id].tf.b, 2 * adv, 'a save with a tally of today, from before there was a memory, still counts it');
});
test('a split leaves the tally where it was', () => {
  const W = still('t2', 10), { S, c, adv } = W; W.buy(2); W.do({ type: 'block.sell', to: Object.values(S.ents).find((e) => e.kind === 'raider' && T.quoteBlock(S, { co: c.id, to: e.id, q: adv }).ok)?.id ?? 'SPN', q: adv }); const a = [quoteEq(S, c, adv).avg / c.px, quoteEq(S, c, -12 * adv).avg / c.px]; c.tf = { d: S.day, b: adv, s: 0 }; const b = quoteEq(S, c, adv).avg / c.px;
  splitShares(S, c, 3); near(quoteEq(S, c, 3 * adv).avg / c.px, b, 1e-9, 'others\' trades today'); c.tf = null; near(quoteEq(S, c, 3 * adv).avg / c.px, a[0], 1e-9); near(quoteEq(S, c, -36 * adv).avg / c.px, a[1], 1e-9); near(c.mem.k, 3 * adv, 1e-9);
});
test('several worked orders share one day of volume, and the estimate is what they cost', () => {
  const W = still('t1'), { S, c, adv } = W; for (let i = 0; i < 20; i++) W.work(1); W.days(1); near(L.pos(S, 'P', c.id), .5 * adv, 1e-9, 'half a day\'s volume, not ten days\' worth'); for (const [side, H] of [[1, 0], [-1, 12]]) for (const early of [0, 2]) {
    const X = still('t2', H), x = X.c; if (early) X.buy(side * early); const J = JSON.stringify(X.S), P = workPath(X.S, x, side, 8 * X.adv, .2); assert.equal(JSON.stringify(X.S), J); assert.equal(P.days, 40); const c0 = X.S.ents.P.cash; X.work(side * 8, .2); X.days(P.days); assert.equal(X.S.orders.length, 0); near(side * (c0 - X.S.ents.P.cash) / P.cost, 1, 1e-3, 'worked out in advance'); }
});

test('the toast and the ticket quote the move that stays on the screen', () => {
  const S = game('mv', 4), c = pub(S).filter((x) => !x.ctrl && x.px * x.shares < 900)[3], p = T.previewEq(S, { co: c.id, q: c.shares * .04 }), px = c.px, r = ok(act(S, { type: 'eq.trade', co: c.id, q: c.shares * .04 })); near(c.px / px - 1, p.moved, 1e-12); near(r.moved, p.moved, 1e-12); assert.ok(r.msg.includes(`moving the price ${(p.moved * 100).toFixed(1)}%`), r.msg); near(moved(.1, -1), Math.exp(-.075) - 1, 1e-12); assert.ok(p.moved < p.impact);
});

test('control bought this morning is not worth more to a sponsor this afternoon', () => {
  const S0 = game('flip', 8); S0.ents.P.cash = 1e5; const J = JSON.stringify(S0); let n = 0; for (const c0 of pub(S0).filter((c) => !c.ctrl && !c.def.pill && L.publicFloat(c) > c.shares * .53 && c.h < .12 && c.px * c.shares > 100 && c.px * c.shares < 4000).slice(0, 12)) {
    const S = JSON.parse(J), c = S.cos[c0.id], b = act(S, { type: 'eq.trade', co: c.id, q: c.shares * .505 }); if (!b.ok) continue; n++; const q = L.pos(S, 'P', c.id);
    for (const to of ['SPN', ...Object.keys(S.ents).filter((k) => S.ents[k].kind === 'raider'), ...S.order.filter((i) => S.cos[i].ind === c.ind && i !== c.id && S.cos[i].status === 'public')]) { const Q = T.quoteBlock(S, { co: c.id, to, q, eid: 'P' }); if (Q.ok) assert.ok(Q.px <= b.avg * 1.0001, `${c.id} to ${to}: ${Q.px} for ${b.avg}`); }
  } assert.ok(n > 6);
  const S = JSON.parse(J), c = S.cos[pub(S0).find((x) => !x.ctrl && x.px * x.shares < 500 && L.publicFloat(x) > x.shares * .7).id]; own(S, c, .6); const p = S.ents.P.port.eq[c.id]; p.day = S.day - 200; const Q = T.quoteBlock(S, { co: c.id, to: 'SPN', q: p.q }); if (Q.ok) assert.ok(Q.prem > .05, 'patient owners still get a control premium');
});

test('a raider who names a price sounds like a buyer, and one who names an ask sounds like a seller', () => {
  const S = game('talk', 8); let buys = 0, sells = 0; for (const c of pub(S).slice(0, 60)) for (const k of Object.keys(S.ents).filter((x) => S.ents[x].kind === 'raider')) {
    const s = c.holders[k] && T.quoteBlock(S, { co: c.id, from: k, q: c.holders[k] * .5 }); if (s?.ok) { sells++; assert.notEqual(s.line, s.haggle); }
    if (c.ctrl || L.publicFloat(c) < c.shares * .1) continue; const Z = S; if (!L.pos(Z, 'P', c.id)) L.transferShares(Z, 'PUB', 'P', c, c.shares * .001, c.px); const b = T.quoteBlock(Z, { co: c.id, to: k, q: c.shares * .001 }); if (b.ok) { buys++; assert.doesNotMatch(b.line, /light|short|error|insult|horseshoes|reserve|wide|brother|visit|worth more/i, b.line); }
  } assert.ok(buys > 5 && sells > 0, `${buys} ${sells}`);
});

test('transfers inside a group are done near the market', () => {
  const S = game('aff', 6), [a, b] = pub(S).filter((x) => !x.ctrl && x.px * x.shares < 500 && L.publicFloat(x) > x.shares * .7 && x.cash > 5); own(S, a); own(S, b, .1); const q = Math.min(L.pos(S, 'P', b.id), a.cash * .3 / b.px), J = JSON.stringify(S);
  for (const f of [20, 1.06, .9]) { const r = act(S, { type: 'block.buy', as: a.id, co: b.id, from: 'P', q, px: b.px * f }); assert.equal(r.ok, false); assert.match(r.msg, /five per cent/); } assert.equal(JSON.stringify(S), J); ok(act(S, { type: 'block.buy', as: a.id, co: b.id, from: 'P', q })); clean(S);
});

test('with outside holders on the wrong side a transfer inside a group is done at the market and nowhere near it', () => { // one per cent, there and back, as often as he liked
  const S = game('aff', 6), [a, b, z] = pub(S).filter((x) => !x.ctrl && x.px * x.shares < 500 && L.publicFloat(x) > x.shares * .7 && x.cash > 5); own(S, a); own(S, b, .1); for (const h of ['PUB', ...Object.keys(z.holders)]) L.transferShares(S, h, a.id, z, h === 'PUB' ? L.publicFloat(z) : z.holders[h], .0001); assert.equal(L.root(S, z.id), 'P'); z.cash = a.cash = 200; const q = b.shares * .02;
  for (const id of [a.id, z.id]) { // z belongs wholly to a, and a does not belong wholly to the player
    const J = JSON.stringify(S); for (const f of [1.009, 1.0002]) { const r = act(S, { type: 'block.buy', as: id, co: b.id, from: 'P', q, px: b.px * f }); assert.equal(r.ok, false); assert.match(r.msg, /outside holders/); } assert.equal(JSON.stringify(S), J);
    const n0 = [S.ents.P.cash, S.cos[id].cash]; ok(act(S, { type: 'block.buy', as: id, co: b.id, from: 'P', q, px: b.px * .991 })); assert.equal(act(S, { type: 'block.buy', as: 'P', co: b.id, from: id, q, px: b.px * .991 }).ok, false, 'he may be generous to them, and not to himself'); ok(act(S, { type: 'block.buy', as: 'P', co: b.id, from: id, q })); assert.ok(S.ents.P.cash < n0[0] && S.cos[id].cash > n0[1]); clean(S);
  }
});

test('nor does a company he half owns pay him for the price he has just made', () => { // a little buying, and then the whole holding across the desk at the price on the screen
  const S = game('li3', 6), [a, x, y] = pub(S).filter((c) => !c.ctrl && !c.def.pill && c.px * c.shares > 200 && c.px * c.shares < 900 && L.publicFloat(c) > c.shares * .7); own(S, a, .51); own(S, x, .1); a.cash += 400; const p0 = x.px, q0 = T.quoteBlock(S, { co: x.id, to: a.id, q: x.shares * .1 }); near(q0.px, p0, 1e-3);
  ok(act(S, { type: 'eq.trade', co: x.id, q: x.adv * 3 })); assert.ok(x.px > p0 * 1.01); const q = L.pos(S, 'P', x.id), r = ok(act(S, { type: 'block.sell', co: x.id, to: a.id, q })); near(r.px, p0, .002, 'what it was worth before'); near(T.quoteBlock(S, { co: x.id, from: a.id, q }).px, p0, .002, 'and that is what it costs him to have them back');
  own(S, y, .6); const n0 = T.previewContribute(S, { co: y.id, amt: 50 }), y0 = y.px; ok(act(S, { type: 'eq.trade', co: y.id, q: -y.adv * 3 })); assert.ok(y.px < y0 * .99); near(T.previewContribute(S, { co: y.id, amt: 50 }).px, n0.px, .002, 'nor are new shares cheaper for his having sold a few old ones'); ok(act(S, { type: 'cap.contribute', co: y.id, amt: 50 })); clean(S);
});

test('a bidder may not sell into its own bid, unless somebody has topped it', () => {
  const S = game('bid', 12, { difficulty: 'heir' }), c = pub(S).find((x) => !x.ctrl && !x.def.pill && x.px * x.shares > 150 && x.px * x.shares < 500 && L.publicFloat(x) > x.shares * .8 && x.h < .02); ok(act(S, { type: 'eq.trade', co: c.id, q: c.shares * .04 })); const o = ok(act(S, { type: 'eq.order', co: c.id, side: 'sell', q: c.shares * .01, part: .5 })), have = L.pos(S, 'P', c.id);
  const r = ok(act(S, { type: 'deal.tender', co: c.id, premium: .5, pct: .51, hostile: true })), d = S.deals.find((x) => x.id === r.id); d.announced = true; assert.equal(ownBid(S, 'P', c.id), d); const J = JSON.stringify(S), no = (a) => { const x = act(S, a); assert.equal(x.ok, false, a.type); assert.match(x.msg, /own offer/); };
  no({ type: 'eq.trade', co: c.id, q: -have }); no({ type: 'eq.trade', co: c.id, q: -have * 3 }); no({ type: 'eq.order', co: c.id, side: 'sell', q: have * .5 }); no({ type: 'block.sell', co: c.id, to: 'SPN', q: have }); no({ type: 'swp.open', kind: 'trs', side: 'short', co: c.id, q: c.shares * .01, T: 1 }); assert.equal(T.previewEq(S, { co: c.id, q: -have }).ok, false); assert.equal(JSON.stringify(S), J); ordersDaily(S); assert.equal(L.pos(S, 'P', c.id), have, 'the worked order waits'); assert.ok(S.orders.some((x) => x.id === o.id));
  S.deals.push({ ...structuredClone(d), id: 'rival', by: 'R01', root: 'R01', px: d.px * 1.1, cash: (d.cash || d.px) * 1.1 }); assert.equal(ownBid(S, 'P', c.id), null); ok(act(S, { type: 'eq.trade', co: c.id, q: -have * .1 })); S.deals = S.deals.filter((x) => x.id !== 'rival'); no({ type: 'eq.trade', co: c.id, q: -have * .1 }); ok(act(S, { type: 'deal.drop', deal: d.id })); ok(act(S, { type: 'eq.trade', co: c.id, q: -have * .1 })); clean(S);
});

test('a day trade in futures counts as having done it', () => {
  const S = game('fut', 3), F = 'CL', exp = S.day - S.day % 65 + 64; assert.ok(!S.flags.ev?.fut); ok(act(S, { type: 'fut.trade', c: F, exp, q: 20 })); ok(act(S, { type: 'fut.trade', c: F, exp, q: -20 })); assert.equal(S.ents.P.port.fut.length, 0); assert.ok(S.flags.ev.fut > 0);
});

// ---------- routine financing and the flood ----------
test('spare cash does not repay a loan inside its call protection, and a stressed company keeps what it will soon owe', () => {
  const S = game('swp', 6), c = pub(S).find((x) => term(S, x).some((d) => d.kind === 'TL' && d.mat - S.day > 700) && !term(S, x).some((d) => d.mat - S.day < 700) && x.h < .02), old = term(S, c).find((d) => d.kind === 'TL'); c.mg.lev = 0; c.div = 0; c.cash = minCash(c) * 9 + old.face * .5; c.cf = {}; old.amort = 0; old.callDay = 0; old.callPrem = 0;
  const N = L.addDebt(S, c, { kind: 'TL', name: 'Rescue Loan', rank: 20, face: old.face * .3, fix: false, cpn: .12, mat: S.day + 1300, callDay: S.day + 260, callPrem: .03, holders: { ST: old.face * .3 } }), Z = structuredClone(S), z = Z.cos[c.id], n = N.face, f = old.face; financing(S, c); assert.equal(N.face, n); assert.ok(old.face < f, 'the callable loan is swept as before');
  z.h = .08; Z.debts[old.id].mat = Z.day + 500; const cash = z.cash; financing(Z, z); assert.equal(Z.debts[old.id].face, f); near(z.cash, cash, 1e-6, 'held against the maturity');
});

test('a company in default, or with ballots out on a plan, keeps its cash for the cure or the plan', () => {
  const S = game('hold', 6), c = pub(S).find((x) => { const r = L.debtsOf(S, x).find((d) => d.kind === 'RCF'); return r && r.commit > 5 && r.mat - S.day > 500 && !term(S, x).some((d) => d.mat - S.day < 500 || d.amort) && x.h < .02; }), r = L.debtsOf(S, c).find((d) => d.kind === 'RCF');
  L.drawDebt(S, r, r.commit * .5); c.cash = minCash(c) * 12 + r.face; c.mg.lev = 0; c.div = .1; c.cf = {}; const run = (o) => { const Z = structuredClone(S), z = Z.cos[c.id], n = z.cash; Object.assign(z, o); Z.mac.cr = 9; z.h = .3; financing(Z, z); return { face: Z.debts[r.id].face, cash: z.cash, was: n, div: z.div }; };
  const Z = structuredClone(S), f0 = r.face; financing(Z, Z.cos[c.id]); assert.ok(Z.debts[r.id].face < f0, 'an ordinary company pays its revolver down');
  for (const o of [{ sol: { d: S.day, due: S.day + 5 } }, { dis: { d: S.day, why: 'missed', arr: c.cash * 2 } }]) { const x = run(o); near(x.face, f0, 1e-9, Object.keys(o)[0]); near(x.cash, x.was, 1e-9, 'every dollar still there'); assert.equal(x.div, 0, 'and no dividend out of a default'); }
});

test('a company you control sells no shares without asking, and says what it would cost you', () => {
  const S = game('ask', 8), c = pub(S).find((x) => !x.ctrl && x.px > 5 && x.px * x.shares > 200 && L.publicFloat(x) > x.shares * .7), n = c.shares; own(S, c, .52); L.refreshControl(S, c); assert.equal(c.ctrl, 'P'); S.mac.cr = 60; const need = c.px * c.shares * .1, Z = structuredClone(S), z = Z.cos[c.id]; L.moveShares(Z, 'P', z, -z.holders.P, 0); L.refreshControl(Z, z);
  assert.equal(raiseEmergency(Z, z, need), true); assert.ok(z.shares > n, 'with nobody in charge the bank just sells');
  const px = c.px; assert.equal(raiseEmergency(S, c, need), false); assert.equal(c.shares, n); assert.equal(c.px, px); const m = S.inbox.filter((x) => x.tag === 'shares'); assert.equal(m.length, 1); assert.match(m[0].body, /no longer control/); assert.doesNotMatch(m[0].body, /undefined|NaN/); raiseEmergency(S, c, need); assert.equal(S.inbox.filter((x) => x.tag === 'shares').length, 1, 'once, not daily');
  const cash = c.cash, a = m[0].acts[0].act; ok(act(S, { type: 'inbox.answer', id: m[0].id, i: 0 })); near(c.cash - cash, a.amt, 1e-6); const own1 = L.groupStake(S, 'P', c), said = +m[0].body.match(/would own ([\d.]+)%/)[1] / 100; near(own1, said, .001, 'the letter said so'); clean(S);
});

test('one rule for what a short pays to borrow, and none for the sign of nothing', () => {
  const S = game('fee', 5), c = pub(S).find((x) => !x.ctrl && x.px * x.shares > 300 && x.px * x.shares < 900), fl = L.publicFloat(c), q = fl * .2, f = borrowFee(c, q); assert.ok(f > .01); ok(act(S, { type: 'eq.trade', co: c.id, q: -q })); near(borrowFee(c), f, .002, 'quoted and charged'); const P = S.ents.P, was = P.cf.fee || 0; carryDaily(S, 'P'); near(was - P.cf.fee, q * c.px * borrowFee(c) / 260, 1e-9);
  for (const [f1, x] of [[spct, -.0003], [spct, .0003], [pct, -.0004]]) assert.equal(f1(x), '0.0%'); assert.equal(num(-.3), '0'); assert.equal(bps(-.00001), '0 bp'); assert.equal(spct(-.0006), '\u22120.1%'); assert.equal(spct(.012), '+1.2%');
});

test('After the flood opens on a wall of maturities, correctly labelled', () => {
  const S = startGame({ seed: 'flood', scenario: 'bust', difficulty: 'partner' }); clean(S); const y0 = +S.start.slice(0, 4), D = Object.values(S.debts).filter((d) => d.face > 0 && d.kind !== 'RCF'), soon = new Set(D.filter((d) => d.mat - S.day < 260).map((d) => d.co)); assert.ok(soon.size >= 15, `${soon.size} companies owe something within the year`);
  for (const d of D) { const m = d.name.match(/due (\d{4})$/); if (m) assert.equal(+m[1], y0 + Math.floor(d.mat / 260), d.name); assert.ok(d.mat > S.day && d.callDay <= Math.max(d.mat, d.callDay * (S.cos[d.co].h <= .03))); assert.ok(d.px > 0 && d.px < 6); }
  const J = JSON.stringify(S); assert.equal(JSON.stringify(JSON.parse(J)), J); step(S); clean(S);
});
test('no company is listed under a word the books use for somebody else, and a game in which one was is put right without costing anybody a cent', async () => { // Sedgefield Terminals listed as ST, the scattered lenders, and was worth $150 billion within a quarter
  const E = await import('../js/engine/index.js'), C = await import('../js/engine/corp.js'), L = await import('../js/engine/ledger.js'), K = await import('../js/engine/market.js'), S = E.newGame({ seed: 'st', scenario: 'modern', years: 0 });
  for (const n of ['Sedgefield Terminals', 'Public Utility Board', 'Midland Iron Pipe', 'Southern Electric Company']) assert.ok(!['ST', 'PUB', 'MIP', 'SEC'].includes(C.newTicker(S, n)), n);
  const c = C.listNew(S, { id: 'ST', name: 'Sedgefield Terminals', ind: S.cos[S.order[0]].ind, segs: S.cos[S.order[0]].segs.map((s) => ({ ...s })), hq: 'Duluth, MN', cash: 5 }); for (let i = 0; i < 3; i++) { S.cos.ST.port.debt = Object.fromEntries(Object.values(S.debts).filter((d) => d.holders.ST > 0).map((d) => [d.id, { q: d.holders.ST, cost: d.holders.ST, day: S.day }])); }
  L.transferShares(S, 'PUB', 'P', c, .5, c.px); const lent = Object.values(S.debts).reduce((a, d) => a + (d.holders.ST || 0), 0), w = K.netWorth(S, 'P'); E.step(S);
  const n = Object.values(S.cos).find((x) => x.name === 'Sedgefield Terminals'); assert.ok(!S.cos.ST && n.id !== 'ST' && n.status === 'dead'); assert.ok(!S.order.includes('ST')); assert.deepEqual(E.audit(S), []); assert.ok(Math.abs(K.netWorth(S, 'P') - w) < .05, `${w} ${K.netWorth(S, 'P')}`); // a day's interest on the cash
  assert.ok(Object.values(S.debts).reduce((a, d) => a + (d.holders.ST || 0), 0) > lent * .98, 'the scattered lenders keep their paper'); assert.match(S.inbox.at(-1).subj + S.inbox.at(-1).body, /correction.*settled at that price/s); for (let i = 0; i < 70; i++) E.step(S); assert.deepEqual(E.audit(S), []);
});
