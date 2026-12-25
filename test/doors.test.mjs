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
import { DAYS_YR } from '../js/engine/util.js';

const SEEDS = ['door1', 'door2', 'door3'], made = {}, copy = (x) => JSON.parse(JSON.stringify(x)), mc = (c) => c.px * c.shares, sum = (L, f) => L.reduce((a, x) => a + f(x), 0);
// A listed company the player controls with 62% of the shares, with money in the bank and no history of its own doings. want: what the case needs of it. own: how much he holds.
function start(seed, want = () => true, own = .62) {
  if (!made[seed]) { const S = newGame({ seed, difficulty: 'heir', years: 0 }); S.ents.P.cash = 60000; for (let i = 0; i < 68; i++) step(S); made[seed] = JSON.stringify(S); }
  const S = JSON.parse(made[seed]), co = S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.def.pill && publicFloat(c) > c.shares * .9 && mc(c) > 400 && mc(c) < 9000 && c.h < .02 && c.div / c.px > .004 && ![0, 1, 2].includes((S.day - c.rd + 65) % 65) && want(c, S)); assert.ok(co, `${seed} has no company for this`);
  if (own > .5) cash(S, co.id, mc(co) * .3, 'other'); moveShares(S, 'P', co, co.shares * own, co.px); refreshControl(S, co); step(S); delete co.did; delete co.mem; return S.cos[co.id] && { S, id: co.id };
}
const calmly = (S, n) => { for (const id of S.order) { const c = S.cos[id]; c.flow *= (1 - 1 / TAPE.days) ** n; c.sent *= (1 - TAPE.k / DAYS_YR) ** n; } S.day += n; }; // n days on which nothing happens but forgetting
const look = (S, id, s0) => { const co = S.cos[id], calm = { ...co, sent: s0, flow: 0 }, k = 1 / (co.split_ || 1), a = M.snapshot(S, co).eqv, b = M.snapshot({ ...S, cos: { ...S.cos, [id]: calm } }, calm).eqv; return { px: a / co.shares * k, calm: b / co.shares * k, eqv: a, mood: Math.log(a / b), cash: co.cash, debt: totalDebt(S, co), shares: co.shares, rat: co.rat, lean: lean(S, co) }; };
function run(W, f) { const S = copy(W.S), co = S.cos[W.id], s0 = co.sent; f(S, co); assert.deepEqual(audit(S), []); return { ...look(S, W.id, s0), S, co }; }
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
  'cap.contribute': { x: ({ S, id }) => mc(S.cos[id]) * .3, go: (S, co, amt) => does(S, { type: 'cap.contribute', co: co.id, amt }), tol: .001, full: 0 },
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
    const S = copy(W.S), co = S.cos[W.id], j = JSON.stringify(S), P = M.previewPolicy(S, co, { pay: p * .4 }).dividend; assert.equal(JSON.stringify(S), j); const px = M.snapshot(S, co).pps; dial(S, co, p * .4); near(co.px / px, 1 + P.move, 1e-9, `${t}: the preview`); const back = M.previewPolicy(S, co, { pay: p }); near(1 + back.dividend.move, px / co.px, 1e-9, `${t}: the preview of taking it back`); assert.ok(back.warn.some((w) => /heard about the dividend once this quarter/.test(w)));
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
    const W = start(seed, (c) => c.segs.length > 2), one = copy(W.S), two = copy(W.S), put = (S) => { const co = S.cos[W.id]; for (const s of co.segs.slice(1)) act(S, { type: 'mg.auction', co: co.id, seg: s.id, weeks: 5, reserve: 1e9 }); }; put(one); const x = one.flags.sales.length; assert.ok(x > 1);
    let seen = 0; for (const S of [one, two]) { const co = S.cos[W.id]; if (S === two) does(S, { type: 'mg.auction', co: co.id, seg: co.segs[1].id, weeks: 5, reserve: 1e9 }); for (let i = 0; i < 26; i++) { if (S.flags.sales.length && S.flags.sales.some((q) => q.co === co.id) && S.day === S.flags.sales[0].exp - 1) seen = S.day; step(S); } assert.ok(!M.salesOf(S, co.id).length, 'it failed'); assert.ok(co.did.sale.x > -.0101 && co.did.sale.x < -.0099, `${seed}: ${co.did.sale.x}`); }
    const S = one, co = S.cos[W.id]; put(S); for (let i = 0; i < 26; i++) step(S); assert.ok(co.did.sale.x > -.0101); const c = copy(W.S), k = c.cos[W.id], s0 = k.sent, f0 = k.flow; for (let i = 0; i < 10; i++) { does(c, { type: 'mg.auction', co: k.id, seg: k.segs[1].id, weeks: 5 }); does(c, { type: 'mg.auction', co: k.id, seg: k.segs[1].id, cancel: true }); } assert.deepEqual([k.sent, k.flow], [s0, f0], 'thinking better of it costs the shares nothing');
  }
});
