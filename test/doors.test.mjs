// The standing check on what a controller can do to the price of what he controls. Every order that moves a company's own shares, its divisions or its rating is in the table below, and each is tried
// three ways: done once at size X against N slices of X/N, there and back again, and over and over. The shares, and what the company is worth with moods left out, have to end where one order would
// have left them, unless money really changed hands. A new effect on co.flow, co.sent, a rating or a margin fails the last test here until somebody has put it in the table.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { newGame, step, act, audit } from '../js/engine/index.js';
import * as M from '../js/engine/manage.js';
import { cash, moveShares, refreshControl, debtsOf, totalDebt, publicFloat, pos } from '../js/engine/ledger.js';
import { lean, TAPE, quoteEq } from '../js/engine/market.js';
import { previewShop } from '../js/engine/deals.js';
import { DAYS_YR } from '../js/engine/util.js';
import { expiries, strikes, derivMV, previewClose, listed } from '../js/engine/derivs.js';

const SEEDS = ['door1', 'door2', 'door3'], made = {}, copy = (x) => JSON.parse(JSON.stringify(x)), fork = (W) => JSON.parse(W.json ||= JSON.stringify(W.S)), mc = (c) => c.px * c.shares, sum = (L, f) => L.reduce((a, x) => a + f(x), 0);
// A listed company the player controls with 62% of the shares, with money in the bank and no history of its own doings. want: what the case needs of it. own: how much he holds.
function start(seed, want = () => true, own = .62) {
  if (!made[seed]) { const S = newGame({ seed, difficulty: 'heir', years: 0 }); S.ents.P.cash = 60000; for (let i = 0; i < 68; i++) step(S); made[seed] = JSON.stringify(S); }
  const S = JSON.parse(made[seed]), co = S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.def.pill && publicFloat(c) > c.shares * .9 && mc(c) > 400 && mc(c) < 9000 && c.h < .02 && c.div / c.px > .004 && ![0, 1, 2].includes((S.day - c.rd + 65) % 65) && want(c, S)); assert.ok(co, `${seed} has no company for this`);
  if (own > .5) cash(S, co.id, mc(co) * .3, 'other'); moveShares(S, 'P', co, co.shares * own, co.px); refreshControl(S, co); step(S); delete co.did; delete co.mem; return S.cos[co.id] && { S, id: co.id };
}
const calmly = (S, n) => { for (const id of S.order) { const c = S.cos[id]; c.flow *= (1 - 1 / TAPE.days) ** n; c.sent *= (1 - TAPE.k / DAYS_YR) ** n; } S.day += n; }; // n days on which nothing happens but forgetting
const look = (S, id, s0) => { const co = S.cos[id], calm = { ...co, sent: s0, flow: 0 }, k = 1 / (co.split_ || 1), a = M.snapshot(S, co).eqv, b = M.snapshot({ ...S, cos: { ...S.cos, [id]: calm } }, calm).eqv; return { px: a / co.shares * k, calm: b / co.shares * k, eqv: a, mood: Math.log(a / b), cash: co.cash, debt: totalDebt(S, co), shares: co.shares, rat: co.rat, lean: lean(S, co) }; };
function run(W, f) { const S = fork(W), co = S.cos[W.id], s0 = co.sent; f(S, co); assert.deepEqual(audit(S), []); return { ...look(S, W.id, s0), S, co }; }
const does = (S, a) => { const r = act(S, a); assert.ok(r.ok, `${a.type}: ${r.msg}`); return r; }, near = (a, b, tol, why) => assert.ok(Math.abs(Math.log(a / b)) <= tol, `${why}: ${a} against ${b}, ${(100 * Math.log(a / b)).toFixed(2)}%`), N = 20;

// some: the part of it that can be taken back in a day. x(W): the size. go(S, co, x, i): one order of that size. back(S, co, x): takes it back. tol: how far slices may end from the whole, in the price. full: the most the act can put in the price, however often it is done.
const DOORS = {
  'mg.issue': { x: ({ S, id }) => mc(S.cos[id]) * .12, go: (S, co, amt) => does(S, { type: 'mg.issue', co: co.id, amt }), back: (S, co, x, n0) => does(S, { type: 'mg.buyback', co: co.id, amt: (co.shares - n0) * co.px * 1.006 * .9999 }), tol: .004, some: .25 },
  'mg.buyback': { x: ({ S, id }) => mc(S.cos[id]) * .035, go: (S, co, amt) => does(S, { type: 'mg.buyback', co: co.id, amt }), back: (S, co, x, n0) => does(S, { type: 'mg.issue', co: co.id, amt: (n0 - co.shares) * co.px * .945 }), tol: .002 },
  'mg.borrow, convertible': { x: ({ S, id }) => mc(S.cos[id]) * .06, go: (S, co, amt) => does(S, { type: 'mg.borrow', kind: 'CONV', co: co.id, amt }), back: (S, co) => { for (const D of debtsOf(S, co).filter((d) => d.conv)) does(S, { type: 'mg.repay', co: co.id, debt: D.id, face: D.face }); }, tol: .002, full: .021 },
  'mg.borrow': { x: ({ S, id }) => mc(S.cos[id]) * .1, go: (S, co, amt) => does(S, { type: 'mg.borrow', kind: 'TL', co: co.id, amt }), back: (S, co) => { for (const D of debtsOf(S, co).filter((d) => d.issued === S.day && d.kind === 'TL')) does(S, { type: 'mg.repay', co: co.id, debt: D.id, face: D.face }); }, tol: .001, full: 0 },
  'mg.dividend': { x: ({ S, id }) => S.cos[id].cash * .4, go: (S, co, amt) => does(S, { type: 'mg.dividend', co: co.id, amt }), tol: .001, full: 0 },
  'mg.repay': { want: (c, S) => debtsOf(S, c).some((d) => d.kind === 'TL' && d.face > 20), x: ({ S, id }) => Math.min(S.cos[id].cash * .5, tl(S, id).face), go: (S, co, face) => does(S, { type: 'mg.repay', co: co.id, debt: tl(S, co.id).id, face }), tol: .001, full: 0 },
  'mg.issue, rights': { x: ({ S, id }) => mc(S.cos[id]) * .1, go: (S, co, amt) => does(S, { type: 'mg.issue', how: 'rights', disc: .1, co: co.id, amt }), tol: .003, full: 0 },
  'cap.contribute': { x: ({ S, id }) => mc(S.cos[id]) * .3, go: (S, co, amt) => does(S, { type: 'cap.contribute', co: co.id, amt }), tol: .0015, full: 0 },
};
const tl = (S, id) => debtsOf(S, S.cos[id]).filter((d) => d.kind === 'TL').sort((a, b) => b.face - a.face)[0];

for (const [name, D] of Object.entries(DOORS)) test(`${name}: in slices, over a quarter, and taken back`, () => {
  for (const seed of SEEDS) {
    const W = start(seed, D.want), x = D.x(W), n0 = W.S.cos[W.id].shares, still = run(W, () => {}), one = run(W, (S, co) => { D.go(S, co, x); }), many = run(W, (S, co) => { for (let i = 0; i < N; i++) D.go(S, co, x / N, i); }), t = `${seed} ${W.id}`;
    near(many.px, one.px, D.tol, `${t} in slices`); near(many.calm, one.calm, D.tol, `${t} in slices, moods left out`); assert.ok(Math.abs(many.mood - one.mood) < .002, `${t}: ${many.mood} of mood against ${one.mood}`);
    // spread over fifty days, it has done no more to the price than one order on the first day or on the last would
    const first = run(W, (S, co) => { D.go(S, co, x); calmly(S, 45); }), last = run(W, (S, co) => { calmly(S, 45); D.go(S, co, x); }), slow = run(W, (S, co) => { for (let i = 0; i < 10; i++) { if (i) calmly(S, 5); D.go(S, co, x / 10, i); } }), nil = run(W, (S) => calmly(S, 45));
    const push = (r) => r.mood - nil.mood, lo = Math.min(0, push(first), push(last)) - .004, hi = Math.max(0, push(first), push(last)) + .004; assert.ok(push(slow) > lo && push(slow) < hi, `${t} slowly: ${push(slow)} outside ${lo} to ${hi}`);
    if (D.back) { const b = run(W, (S, co) => { D.go(S, co, x * (D.some || 1)); D.back(S, co, x, n0); }); assert.ok(Math.abs(b.mood - still.mood) < .004, `${t} there and back leaves ${b.mood - still.mood} in the price`); assert.ok(Math.abs(b.lean) < .004); }
    if (D.full != null) assert.ok(Math.abs(many.mood - still.mood) <= D.full + .002, `${t}: more than it can do`);
    // and what it did is on the group's tally, so that it is looked through when the group deals in the shares
    assert.ok(Math.abs(many.lean - (many.mood - still.mood)) < .003, `${t}: the tally says ${many.lean}, the price ${many.mood - still.mood}`);
  }
});

// ---------- orders that are news, or that somebody else has to answer ----------
const dial = (S, co, pay) => does(S, { type: 'mg.policy', co: co.id, pay });
test('the payout dial: judged against the dividend shareholders had, once a quarter, and a cut taken back is no cut', () => {
  for (const seed of SEEDS) {
    const W = start(seed), p = W.S.cos[W.id].mg.pay, div = W.S.cos[W.id].div, still = run(W, () => {}), t = `${seed} ${W.id}`, one = run(W, (S, co) => { dial(S, co, p * .4); }), many = run(W, (S, co) => { for (let i = 1; i <= N; i++) dial(S, co, p * (1 - .6 * i / N)); });
    assert.ok(one.px < still.px * .995, `${t}: a cut is noticed`); near(many.px, one.px, 1e-9, `${t} in steps too small to notice`); assert.equal(many.co.div, one.co.div);
    const pumped = run(W, (S, co) => { for (let i = 0; i < 12; i++) { dial(S, co, co.mg.pay * .955); dial(S, co, co.mg.pay * .955); dial(S, co, p); } }); near(pumped.px, still.px, 1e-9, `${t}: down twice and up once, a dozen times`); assert.equal(pumped.co.div, div); assert.ok(Math.abs(pumped.lean) < 1e-9);
    const late = run(W, (S, co) => { dial(S, co, p * .4); calmly(S, 30); dial(S, co, p); }), nil = run(W, (S) => calmly(S, 30)); near(late.px, nil.px, 1e-9, `${t}: taken back a month later`);
    const next = run(W, (S, co) => { dial(S, co, p * .4); calmly(S, 66); dial(S, co, p); }), quiet = run(W, (S) => calmly(S, 66)); assert.ok(next.mood < quiet.mood && next.co.div > one.co.div, `${t}: a quarter later it is a new announcement, and a cut costs more than a rise brings`);
    const S = fork(W), co = S.cos[W.id], j = JSON.stringify(S), P = M.previewPolicy(S, co, { pay: p * .4 }).dividend; assert.equal(JSON.stringify(S), j); const px = M.snapshot(S, co).pps; dial(S, co, p * .4); near(co.px / px, 1 + P.move, 1e-9, `${t}: the preview`); const back = M.previewPolicy(S, co, { pay: p }); near(1 + back.dividend.move, px / co.px, 1e-9, `${t}: the preview of taking it back`); assert.ok(back.warn.some((w) => /heard about the dividend once this quarter/.test(w)));
  }
});
test('the other dials put nothing in the price today', () => { for (const seed of SEEDS) { const W = start(seed), still = run(W, () => {}), r = run(W, (S, co) => { for (let i = 0; i < N; i++) does(S, { type: 'mg.policy', co: co.id, ...(i % 2 ? { capex: 1, cost: 0, rnd: 1, bb: .2, lev: 2 } : { capex: 2, cost: 1, rnd: 0, bb: 1, lev: 6 }) }); does(S, { type: 'mg.policy', co: co.id, ...W.S.cos[W.id].mg, auto: undefined }); }); near(r.px, still.px, 1e-9, seed); assert.equal(r.mood, still.mood); } });
test('splits: a consolidation is bad news once, and none at all if the shares were cut up first', () => {
  for (const seed of SEEDS) { const W = start(seed), still = run(W, () => {}), go = (L) => run(W, (S, co) => { for (const n of L) does(S, { type: 'mg.split', co: co.id, n }); }), v = (r) => r.eqv; near(v(go([1 / 4])), v(still) * Math.exp(-.01), 1e-9, seed); near(v(go([1 / 2, 1 / 2])), v(go([1 / 4])), 1e-9, `${seed} in two`); near(v(go([2, 1 / 2])), v(still), 1e-9, `${seed} up and down`); near(v(go([1 / 2, 2])), v(still), 1e-9, `${seed} down and up`); near(v(go(Array(20).fill(0).flatMap(() => [1.5, 1 / 1.5]))), v(still), 1e-9, `${seed} twenty times`); }
});
test('chief executives: the next welcome replaces the last, and the bill and the lost margin come every time', () => {
  for (const seed of SEEDS) {
    const W = start(seed), nil = run(W, (S) => calmly(S, 65 * 4)), best = (S, co) => { const R = M.searchCeo(S, co).candidates, i = [...R].sort((a, b) => b.est - a.est)[0].i, P = M.previewHire(S, co, { i }), px = M.snapshot(S, co).pps; const r = does(S, { type: 'mg.hire', co: co.id, i }); near(co.px, P.after.pps, 1e-9, `${seed}: the preview`); return { ...r, est: R[i].est, px }; };
    let bill = 0; const r = run(W, (S, co) => { for (let i = 0; i < 4; i++) { bill += best(S, co).cost; assert.equal(act(S, { type: 'mg.hire', co: co.id, i: 0 }).ok, false); calmly(S, 65); } }); const sent = r.co.sent - nil.co.sent; assert.ok(sent < .0151 && sent > -.02, `${seed}: four changes in a year leave ${sent}`); near(nil.cash - r.cash, bill, 1e-6, `${seed}: every one is paid off`);
  }
});
test('a sale nobody comes to is a disappointment once, however many are held', () => {
  for (const seed of SEEDS) {
    const W = start(seed, (c) => c.segs.length > 2), one = fork(W), two = fork(W), put = (S) => { const co = S.cos[W.id]; for (const s of co.segs.slice(1)) act(S, { type: 'mg.auction', co: co.id, seg: s.id, weeks: 5, reserve: 1e9 }); }; put(one); const x = one.flags.sales.length; assert.ok(x > 1);
    let seen = 0; for (const S of [one, two]) { const co = S.cos[W.id]; if (S === two) does(S, { type: 'mg.auction', co: co.id, seg: co.segs[1].id, weeks: 5, reserve: 1e9 }); for (let i = 0; i < 26; i++) { if (S.flags.sales.length && S.flags.sales.some((q) => q.co === co.id) && S.day === S.flags.sales[0].exp - 1) seen = S.day; step(S); } assert.ok(!M.salesOf(S, co.id).length, 'it failed'); assert.ok(co.did.sale.x > -.0101 && co.did.sale.x < -.0099, `${seed}: ${co.did.sale.x}`); }
    const S = one, co = S.cos[W.id]; put(S); for (let i = 0; i < 26; i++) step(S); assert.ok(co.did.sale.x > -.0101); const c = fork(W), k = c.cos[W.id], s0 = k.sent, f0 = k.flow; for (let i = 0; i < 10; i++) { does(c, { type: 'mg.auction', co: k.id, seg: k.segs[1].id, weeks: 5 }); does(c, { type: 'mg.auction', co: k.id, seg: k.segs[1].id, cancel: true }); } assert.deepEqual([k.sent, k.flow], [s0, f0], 'thinking better of it costs the shares nothing');
  }
});

// ---------- those who sell to a company sell once ----------
test('a self-tender: the next one waits, holders who have sold are gone, and small auctions do not get the shares for less', () => {
  for (const seed of SEEDS) {
    const W = start(seed), amt = W.S.cos[W.id].cash * .6, top = 1.6, one = run(W, (S, co) => { does(S, { type: 'mg.buyback', how: 'dutch', co: co.id, amt, px: co.px * top }); calmly(S, 45); }), P = M.previewBuyback(W.S, W.id, { how: 'dutch', amt, px: W.S.cos[W.id].px * top }), t = `${seed} ${W.id}`;
    const many = run(W, (S, co) => { for (let i = 0; i < 5; i++) { if (i) calmly(S, 10); does(S, { type: 'mg.buyback', how: 'dutch', co: co.id, amt: amt / 5, px: co.px * top }); for (const how of ['dutch', 'market']) { const r = M.previewBuyback(S, co, { how, amt: 1 }); assert.equal(r.ok, false); assert.match(r.why, /ten business days/); } calmly(S, i === 4 ? 5 : 0); } });
    assert.ok(P.prem > .05, `${t} pays ${P.prem}`); near(many.calm, one.calm, .015, `${t} by five small auctions`);
    const S = fork(W), co = S.cos[W.id], fl = publicFloat(co); let q = 0; for (let i = 0; i < 30; i++) { const r = act(S, { type: 'mg.buyback', co: co.id, amt: co.cash * .1 }); if (r.ok) q += r.q; } assert.ok(q > fl * .11 && q < fl * .1201, `${t}: the open market parts with ${q / fl} of the float in a day`); assert.match(M.previewBuyback(S, co, { amt: 1 }).why, /what the open market will supply/); calmly(S, 40); assert.ok(M.previewBuyback(S, co, { amt: 1 }).ok, 'and with more in time');
  }
});
test('a bond tender: small offers one after another do not get the paper for less, and do not cost the rating one by one either', () => {
  let n = 0; for (const seed of SEEDS) {
    const S0 = newGame({ seed, scenario: 'flood', difficulty: 'heir', years: 0 }); S0.ents.P.cash = 60000; for (let i = 0; i < 68; i++) step(S0);
    for (const id of S0.order) {
      if (n >= 6) break; const c = S0.cos[id], D0 = c.status === 'public' && !c.ctrl && !c.dis && !c.deal && publicFloat(c) > c.shares * .8 && debtsOf(S0, c).find((d) => !['RCF', 'CONV'].includes(d.kind) && d.px < .8 && d.face > 40 && d.docs.buy !== 'none' && d.docs.incr); if (!D0) continue;
      const S1 = copy(S0), k = S1.cos[id]; moveShares(S1, 'P', k, k.shares * .6, k.px); refreshControl(S1, k); cash(S1, id, D0.face * .25, 'other'); step(S1); const D = S1.debts[D0.id]; if (k.ctrl !== 'P' || k.dis || !D) continue; const W = { S: S1, id }, want = D.face * .15, px = D.px * 1.02;
      const S = copy(S1), co = S.cos[id]; let got = 0; for (let i = 0; i < 20; i++) { const r = act(S, { type: 'mg.tenderdebt', co: id, debt: D.id, px: S.debts[D.id]?.px * 1.02, max: want / 20 }); if (r.ok) got += r.face; } if (!got) continue; n++; assert.ok(got <= want / 20 * 1.01, `${seed} ${id}: a second offer went out at once`); assert.match(M.previewTender(S, co, { debt: D.id, px, max: 1 }).why, /twenty business days/);
      if (co.h > .06 && px < .85) assert.equal(co.rat, k.rat, 'an offer for a hundredth of the debt is nobody\u2019s default'); assert.deepEqual(audit(S), []);
      calmly(S, 21); const P = M.previewTender(S, co, { debt: D.id, px: D.px, max: 1 }); if (P.sold != null) assert.ok(P.sold > 0, 'those who sold are remembered');
    }
  }
  assert.ok(n > 1, `${n} cases`);
});

// ---------- bids, defences and elections ----------
test('a defensive buyback lifts the shares by what it buys, and a rights plan put up and taken down by nothing', () => {
  for (const seed of SEEDS) {
    const go = (own, n) => { const W = start(seed, undefined, own), nil = run(W, () => {}), r = run(W, (S, co) => { for (let i = 0; i < n; i++) if (!act(S, { type: 'deal.defend', co: co.id, how: 'buyback' }).ok) break; }); return { up: r.mood - nil.mood, part: 1 - r.shares / nil.shares, lean: r.lean }; };
    const big = go(.51, 1), tiny = go(.97, 1), often = go(.97, 8); assert.ok(big.up > .02 && big.up < .0301, `${seed}: ${big.up}`); assert.ok(tiny.part < .02 && tiny.up < tiny.part * .4, `${seed}: ${tiny.part} of the shares lifts them ${tiny.up}`); assert.ok(often.up <= Math.min(.0301, often.part * .45), `${seed}: ${often.up}`); assert.ok(Math.abs(often.lean - often.up) < .002);
    const W = start(seed), nil = run(W, () => {}), r = run(W, (S, co) => { for (let i = 0; i < 5; i++) { does(S, { type: 'deal.defend', co: co.id, how: 'pill' }); does(S, { type: 'deal.defend', co: co.id, how: 'redeem' }); } }); assert.equal(r.mood.toFixed(9), nil.mood.toFixed(9)); assert.ok(Math.abs(nil.cash - r.cash - 2) < 1e-9, 'counsel is paid every time');
  }
});
test('bids and slates put out and pulled back leave a company where one of them would', () => {
  for (const seed of SEEDS) {
    const W = start(seed, undefined, .12), nil = run(W, () => {}), go = (a, n) => run(W, (S, co) => { for (let i = 0; i < n; i++) { const r = act(S, { co: co.id, ...a(co) }); if (!r.ok) { assert.ok(i > 0, r.msg); break; } does(S, { type: 'deal.drop', deal: r.id }); } });
    const slate = () => ({ type: 'deal.proxy' }), one = go(slate, 1), six = go(slate, 6); for (const r of [one, six]) assert.ok(Math.abs(r.co.flow - nil.co.flow) < 1e-9 && Math.abs(r.lean) < 1e-9, `${seed}: withdrawn, a slate leaves ${r.co.flow - nil.co.flow}`);
    const bid = (co) => ({ type: 'deal.tender', px: co.px * 1.3 }), a = go(bid, 1), b = go(bid, 6); assert.ok(a.co.flow - nil.co.flow < -.009); assert.ok(Math.abs(a.co.flow - b.co.flow) < 1e-9, `${seed}: six bids pulled leave ${b.co.flow - nil.co.flow}, one ${a.co.flow - nil.co.flow}`); assert.ok(Math.abs(b.lean + .01) < 1e-6, 'and he does not get to buy at the price he left');
  }
});
test('bids paid in shares, made and pulled, do not lift the bidder', () => {
  for (const seed of SEEDS) {
    const W = start(seed, (c) => mc(c) > 1500), nil = run(W, () => {}); let n = 0, low = 0; const r = run(W, (S, co) => { for (const id of S.order) { const T = S.cos[id]; if (n >= 12 || T === co || T.status !== 'public' || T.ctrl || T.deal || mc(T) > mc(co) * .15) continue; const z = act(S, { type: 'deal.tender', as: co.id, co: id, px: T.px * 1.25, mix: { cash: 0 } }); if (!z.ok) continue; n++; low = Math.min(low, co.flow - nil.co.flow); does(S, { type: 'deal.drop', deal: z.id }); } });
    assert.ok(n > 3, `${n} bids`); assert.ok(low < 0, 'arbitrageurs do sell the bidder short'); assert.ok(Math.abs(r.co.flow - nil.co.flow) < 1e-9 && Math.abs(r.lean) < 1e-9, `${seed}: ${n} bids leave ${r.co.flow - nil.co.flow}`);
  }
});

// ---------- businesses started, folded in and spun off ----------
test('forty small start-ups are worth what four of ten times the size are, and folding one in is what the preview says', () => {
  for (const seed of SEEDS) {
    const W = start(seed, (c) => c.segs.every((s) => s.ind !== 'SOFT')), worth = (n, amt) => { const S = fork(W); let v = 0; for (let i = 0; i < n; i++) { const r = does(S, { type: 'mg.startup', ind: 'SOFT', amt, name: `Venture ${String.fromCharCode(65 + i % 26)}${i}`, as: W.id }); v += mc(S.cos[r.newco]); } return v; };
    near(worth(40, 2), worth(4, 20), .05, `${seed} in many pieces`); // the luck of the draw is most of what is left
    const S = fork(W), co = S.cos[W.id], ind = co.segs[0].ind, r = does(S, { type: 'mg.startup', ind, amt: Math.min(co.cash * .3, 60), name: 'Annexe Holdings', as: co.id }), N = S.cos[r.newco]; const P = M.previewFold(S, N, { consent: true }); assert.ok(P.ok, P.why); const q = co.segs.length; does(S, { type: 'mg.fold', co: N.id, as: 'P', consent: true }); assert.equal(co.segs.length, q); near(co.px, P.after.pps, 1e-9, `${seed}: the fold`); assert.deepEqual(audit(S), []);
  }
});

// ---------- and nobody gets paid for it ----------
const swap = (S, co, side) => does(S, { type: 'swp.open', kind: 'trs', side, co: co.id, q: publicFloat(co) * (side === 'long' ? .2 : .15), T: 1 }), close = (S) => { for (const w of [...S.ents.P.port.swp]) does(S, { type: 'swp.close', id: w.id }); };
test('knocking the shares down and buying in, selling them short first, or lifting them under a swap makes nothing', () => {
  for (const seed of SEEDS) {
    const W = start(seed, undefined, .55), v = mc(W.S.cos[W.id]), t = `${seed} ${W.id}`, paper = (S, co) => { for (let i = 0; i < 30; i++) { does(S, { type: 'mg.issue', co: co.id, amt: .05 }); does(S, { type: 'mg.borrow', kind: 'CONV', co: co.id, amt: .1 }); } does(S, { type: 'mg.split', co: co.id, n: 1.5 }); does(S, { type: 'mg.split', co: co.id, n: 1 / 1.5 }); }, own = (S, co) => pos(S, 'P', co.id) / co.shares;
    const buy = (f) => { let o; run(W, (S, co) => { f(S, co); does(S, { type: 'cap.contribute', co: co.id, amt: v }); o = own(S, co); }); return o; }; assert.ok(Math.abs(buy(paper) - buy(() => {})) < .004, `${t}: ${buy(paper)} of the company against ${buy(() => {})}`);
    { const S = fork(W), co = S.cos[W.id], p0 = co.px; moveShares(S, 'P', co, co.shares * .1, co.px); refreshControl(S, co); does(S, { type: 'mg.issue', co: co.id, amt: v * .15 }); assert.ok(co.px < p0 * .95); const c0 = co.px, was = c0 * Math.exp(-lean(S, co)), px = act(S, { type: 'cap.contribute', co: co.id, amt: 1 }); assert.ok(px.ok && 1 / px.q > was * (1 - 1e-9) && 1 / px.q < p0 * 1.04 && 1 / px.q > c0 * 1.03, `${t}: the controller pays what the shares fetched before the offering took hold`); assert.ok(quoteEq(S, co, co.adv * .01).avg > co.px * 1.03, 'in the market too'); }
    for (const how of ['market', 'dutch']) { const worth = (cut) => run(W, (S, co) => { const p = co.mg.pay; if (cut) dial(S, co, 0); does(S, { type: 'mg.buyback', co: co.id, how, amt: v * .04, px: co.px * 1.5 }); dial(S, co, p); }), a = worth(false), b = worth(true); assert.ok(b.px <= a.px * 1.0003, `${t}: the company buys the others out at the low, ${how}: ${b.px} against ${a.px}`); }
    const made = (f, side) => { let c = 0; run(W, (S, co) => { const P = S.ents.P, c0 = P.cash; swap(S, co, side); f(S, co); close(S); c = P.cash - c0; }); return c; };
    const cut = (S, co) => dial(S, co, 0), up = (S, co) => { const p = co.mg.pay; for (let i = 0; i < 6; i++) { dial(S, co, p * .955); dial(S, co, p * .9); dial(S, co, p); } }, big = (S, co) => does(S, { type: 'mg.issue', co: co.id, amt: v * .12 }), back = (S, co) => does(S, { type: 'mg.buyback', co: co.id, amt: v * .04 });
    for (const [f, side, what] of [[paper, 'short', 'forty small issues'], [big, 'short', 'one large one, which costs the holders real money'], [cut, 'short', 'a cut in the dividend'], [up, 'long', 'the payout dial'], [back, 'long', 'a buyback']]) { const a = made(() => {}, side), b = made(f, side); assert.ok(b - a < v * (f === big ? .003 : .0015), `${t}, ${what}: ${b.toFixed(2)} against ${a.toFixed(2)} on ${v.toFixed(0)}`); }
  }
});

test('contracts on the shares follow whatever the company does to the count and the price, however it is mixed or cut up', () => {
  const put = (S, co) => { const u = { t: 'eq', id: co.id }, exp = expiries(S)[3], k = strikes(S, u, exp).reduce((a, b) => (Math.abs(b - co.px) < Math.abs(a - co.px) ? b : a)); does(S, { type: 'opt.trade', und: co.id, cp: 'P', k, exp, q: Math.floor(publicFloat(co) * .05 * 1e4) }); };
  for (const seed of SEEDS) {
    const W = start(seed, (c, S) => !listed(S, { t: 'eq', id: c.id }), .55), v = mc(W.S.cos[W.id]), t = `${seed} ${W.id}`, held = (f) => { let r; run(W, (S, co) => { swap(S, co, 'short'); put(S, co); const n = S.ents.P.port.swp[0].q * co.px; f(S, co); const o = S.ents.P.port.opt[0], w = previewClose(S, 'P', S.ents.P.port.swp[0].id).mv; r = { swp: w, opt: derivMV(S, S.ents.P) - w, n, k: o.k * o.mult }; }); return r; }, nil = held(() => {});
    const same = (what, f, tol) => { const r = held(f); assert.ok(Math.abs(r.swp - nil.swp) < tol * nil.n, `${t}, ${what}: the swap went from ${nil.swp.toFixed(2)} to ${r.swp.toFixed(2)} on ${nil.n.toFixed(0)}`); assert.ok(Math.abs(r.opt - nil.opt) < tol * nil.n, `${t}, ${what}: the puts went from ${nil.opt.toFixed(2)} to ${r.opt.toFixed(2)}`); return r; };
    same('a split', (S, co) => does(S, { type: 'mg.split', co: co.id, n: 2 }), .001);
    same('a split and a small issue on one day', (S, co) => { does(S, { type: 'mg.issue', co: co.id, amt: v * .01 }); does(S, { type: 'mg.split', co: co.id, n: 2 }); does(S, { type: 'mg.issue', co: co.id, amt: v * .01 }); does(S, { type: 'mg.split', co: co.id, n: 1.5 }); }, .015);
    same('a rights issue at seventy per cent off', (S, co) => does(S, { type: 'mg.issue', how: 'rights', disc: .7, co: co.id, amt: v * .8 }), .05); // the fees and the option value are real
    const one = held((S, co) => does(S, { type: 'mg.dividend', co: co.id, amt: v * .15 })), many = held((S, co) => { for (let i = 0; i < 10; i++) { does(S, { type: 'mg.dividend', co: co.id, amt: v * .015 }); calmly(S, 0); } }); near(many.k, one.k, 1e-3, `${t}: the strike after a special dividend in ten parts`); assert.ok(one.k < nil.k * .9 && Math.abs(many.opt - one.opt) < .001 * nil.n);
  }
});

test('nobody pays a premium on what a seller has just put on the price', () => {
  for (const seed of SEEDS) { const W = start(seed, (c) => mc(c) < 4000, .55), S = fork(W), co = S.cos[W.id]; co.ctrlDay = S.day - 700; const a = previewShop(S, co.id); assert.ok(a.ok, a.why); assert.ok(!a.warnings.some((x) => /lately put on it/.test(x))); does(S, { type: 'mg.buyback', co: co.id, amt: Math.min(co.cash * .8, mc(co) * .05) }); const up = lean(S, co); if (up < .005) continue; const b = previewShop(S, co.id); assert.ok(b.warnings.some((x) => /Buyers start from \$/.test(x))); assert.ok(b.hi / a.hi < 1 + up * .7, `${seed}: ${a.hi} to ${b.hi} on a lift of ${up}`); }
});

// ---------- the list ----------
// Where the engine writes to what a price is made of. A company's own doings go through sway.js, which counts them by size and once; what is left is the market itself, chance, the court, and
// things that cannot be repeated or taken back. If this fails you have added one: put it through sway() or pile(), try it in slices, back and over again above, and then count it here.
const WRITES = {
  'ai.js': 4, // rivals paying out, running and leaving companies of their own
  'company.js': 2, // the rating at a quarter's close, and the drift after results
  'corp.js': 4, // new companies, and the day a company joins or leaves the exchange
  'deals.js': 8, // arbitrageurs in the bidder's shares and out again (both with stir), a premium going home, a merger, a rating after a buyout, greenmail (once in two years), a 13D and its reversal
  'derivs.js': 1, // hedges, on the tally of trades
  'events.js': 11, // chance, and a trial tried out on a copy (inside.js)
  'inside.js': 1, // guidance: the drift that results would have brought, once a quarter, and always the truth
  'legal.js': 1, // a court takes a pill away, at most once a year
  'manage.js': 1, // the rating after a distressed tender, by size
  'market.js': 5, // the tape
  'priv.js': 2, // the register of private companies, which nobody can trade: both are nought, once a quarter
  'muni.js': 2, 'c9.js': 4, // a town's rating, not a company's: once a month at most and when it settles, for the two in trouble on the first day and the three that are short of money, and no price reads it
  'sim.js': 1 /* old saves, once: carryOver */, 'sway.js': 2,
};
const DIVISIONS = {
  'company.js': 6, // a week's work, a day's growth news, and the bill for being listed
  'deals.js': 1, // scale, for what was bought
  'events.js': 4, // chance
  'manage.js': 6, // the projection's own copy of a week (3), a new chief executive's first quarter (preview and act, once a quarter), scale again
  'room.js': 2, // something that was wrong with a private company when he bought it: sales that had not happened, which it never earned again
  'priv.js': 7, // the first day, a customer lost or won, five days of growth news and a smaller rival bought, by companies nobody named has a hand in
};
const writes = (re) => { const dir = new URL('../js/engine/', import.meta.url), got = {}; for (const f of readdirSync(dir)) { if (['ch11.js', 'state.js', 'career.js'].includes(f)) continue; const n = (readFileSync(new URL(f, dir), 'utf8').match(re) || []).length; if (n) got[f] = n; } return got; };
test('every write to a price, a mood, a rating or a division is one we know about', () => {
  assert.deepEqual(writes(/[\w\])]\.(flow|sent|rat) ?[-+*/]?=(?!=)/g), WRITES); assert.deepEqual(writes(/\b(s|seg|t)\.(mgn|q|g) ?[-+*/]?=(?!=)(?! n|= p)(?!.{0,3}p\.q)/g), DIVISIONS);
});
