// Six rules of the bankruptcy court that changed in January 2027 (docs/CH11_MODEL.md, "Cases filed before and after"): by hand on small cases with round numbers, and on worlds that play themselves.
import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js'; import * as K from '../js/engine/ch11.js';
import { addDebt, moveDebt, removeDebt, debtsOf, totalDebt, cash } from '../js/engine/ledger.js';
import { capital, marketEV, estEbitda } from '../js/engine/valuation.js';

const sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0), near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b}`), clone = (x) => JSON.parse(JSON.stringify(x));
const clean = (S) => assert.deepEqual(audit(S), []), pure = (S, f) => { const a = JSON.stringify(S), r = f(); assert.equal(JSON.stringify(S), a, 'a preview changed the state'); return r; };
const run = (S, until, max = 420) => { for (let i = 0; i < max && !until(); i++) { step(S); if (i % 5 === 0) clean(S); } assert.ok(until(), 'the case did not get there'); clean(S); };
const take = (S, D, frac, to = 'P') => { for (const h of Object.keys(D.holders)) if (h !== to) moveDebt(S, h, to, D, D.holders[h] * frac, D.px); };
const BASE = {}, start = (seed) => { BASE[seed] ||= (() => { const S = newGame({ seed, scenario: 'modern', years: 0 }); S.ents.P.cash = 50000; for (let i = 0; i < 3; i++) step(S); return JSON.stringify(S); })(); return JSON.parse(BASE[seed]); };
// A listed company with a first lien, notes and trade, repriced so that debt is `cover` times covered, and taken to a court of choice.
function world({ seed = 'six', cover = .7, type = 'free-fall', city = null, prep = null } = {}) {
  const S = start(seed), co = S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.deal && !Object.keys(c.port.eq).length && c.debt.some((i) => S.debts[i].rank === 20 && S.debts[i].kind !== 'RCF' && S.debts[i].face > 80) && c.debt.some((i) => S.debts[i].rank === 40 && S.debts[i].face > 60) && estEbitda(c) > 20);
  prep?.(S, co); const k = capital(S, co); co.sent += Math.log(cover * k.D / k.EV); co.dis = { d: S.day, why: 'maturity', def: S.day }; const r = K.fileCh11(S, co, { type, city }); assert.ok(r.ok, r.msg); return { S, co, c: K.caseOf(S, co.id) };
}
// One loan of 100 and suppliers owed 50, nothing without a lien but what lawsuits bring, no costs: what a pencil can check.
function small(av) {
  const { S, co, c } = world(); for (const D of debtsOf(S, co)) { D.face = 0; removeDebt(S, D); } const L = addDebt(S, co, { kind: 'TL', name: 'Term Loan', rank: 20, face: 100, cpn: .05, mat: S.day + 900, docs: {}, holders: { ST: 100 } }); co.otherL = 50; co.cash = av; c.av = av; c.noRide = true; co.sent += Math.log(70 / marketEV(S, co)); co.port = { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] };
  const cs = K.classesOf(S, c), at = (V, o = {}) => { const d = K.dist(S, c, V, { cs, admin: 0, unenc: 0, ...o }); return [d.R20, d.GUC, d.EQ]; }; return { S, co, c, cs, L, at };
}

test('money clawed back is shared by everybody who is short, the lender included, and reaches the old shares last', () => {
  const is = (a, b) => a.forEach((x, i) => near(x, b[i], .01, b.join()));
  { const { at } = small(20); is(at(60), [60 + 20 * 40 / 90, 20 * 50 / 90, 0]); } // the loan is 40 short and suppliers 50: 90 of claims share 20
  { const { at } = small(60); is(at(60), [60 + 60 * 40 / 90, 60 * 50 / 90, 0]); } // it used to be 50 for suppliers and 10 for the old shares, with the lender left at 60 cents
  { const { at } = small(100); is(at(60), [100, 50, 10]); is(at(120), [100, 50, 70]); } // everybody is whole, and what is over belongs to the owners
  { const { S, c, at } = small(60); c.law = undefined; is(at(60), [60, 50, 10]); assert.equal(K.LAW ?? 1, 2); assert.equal(S.cases.at(-1), c); } // a case filed before the change goes on as it began
  { const { S, c, cs } = small(60), x = K.reach(S, c, { kind: 'ft', st: 'filed', val: 30 }); assert.ok(x.shared && x.amt < 30 && x.amt > 5, `${x.amt} of 30 reaches the suppliers`); }
});

test('plans, credit bids and a closing sale pay out by the same reckoning, and the old shares get nothing while a lender is short', () => {
  for (const type of ['free-fall', '363']) {
    const { S, co, c } = world({ cover: .5, type, seed: 'six' }); run(S, () => c.challenge || c.sale?.cur || c.plans.length, 160); cash(S, 'P', -60, 'fee'); cash(S, co.id, 60, 'other'); c.av = (c.av || 0) + 60;
    const V = marketEV(S, co), cs = K.classesOf(S, c), d = pure(S, () => K.dist(S, c, V, { cs })), f = cs.find((k) => k.key === 'R20'); near(sum(cs, (k) => d[k.key]) + d.admin, V + co.cash, .02 * V, 'nothing is lost'); if (d.R20 < f.claim * .99) assert.ok(d.EQ < 1e-6, 'old shares wait'); const e = pure(S, () => K.previewPlan(S, c.id)); if (c.stage !== 'sale') assert.ok(e.ok, e.why);
    run(S, () => c.outcome, 700); const r = Object.fromEntries(c.result.rec.map((x) => [x.key, x])); if (r.R20 && r.R20.rec < .97 && c.outcome === 'sold' && r.R20.used == null) assert.ok(r.EQ.value < 1e-6, 'and got nothing at the end');
  }
});

// ---------- the first bidder's fee ----------
const sale = (o = {}) => { const w = world({ type: '363', cover: .7, city: 'Houston', ...o }); run(w.S, () => w.c.challenge, 60); for (const i of w.c.challenge.items) i.st = 'released'; w.c.challenge.items = []; return w; };
const horse = (S, c, by, amt, fee) => { const s = c.sale; s.res = []; s.stalk = { by, name: by === 'P' ? S.ents.P.name : by, amt, kind: 'cash', debt: 0, d: S.day, stalk: true }; s.fee = fee; s.cur = null; c.deadlines = c.deadlines.filter((x) => !['stalk', 'auction', 'close'].includes(x.ev)); };
const closeWith = (S, c, w) => { c.sale.win = c.sale.cur = { debt: 0, kind: 'cash', d: S.day, ...w }; c.deadlines = c.deadlines.filter((x) => !['auction', 'close'].includes(x.ev)); c.deadlines.push({ day: S.day + 1, label: 'Closing', ev: 'close', arg: null }); c.deadlines.sort((a, b) => a.day - b.day); c.next = c.deadlines[0].day; step(S); clean(S); };
test('a first bidder is paid out of whichever sale closes, though the first winner defaulted; his own default loses it', () => {
  const go = () => { const { S, co, c } = sale(); S.ents.P.cash = 100; horse(S, c, 'P', 100, 3); const poor = Object.values(S.ents).find((e) => e.kind === 'raider'); poor.cash = 1; for (const k in poor.port) poor.port[k] = Array.isArray(poor.port[k]) ? [] : {}; for (const x of Object.values(S.cos)) delete x.holders[poor.id]; return { S, co, c, poor }; };
  const due = (S, c, w) => { c.sale.win = c.sale.cur = { kind: 'cash', debt: 0, d: S.day, ...w }; c.deadlines = [{ day: S.day + 1, label: 'Closing', ev: 'close', arg: null }]; c.next = S.day + 1; step(S); };
  { const { S, co, c, poor } = go(), V = marketEV(S, co); due(S, c, { by: poor.id, name: poor.name, amt: V }); assert.equal(c.outcome, null); assert.equal(c.sale.win, null, 'he could not pay'); assert.equal(c.sale.fee, 3, 'and the first bidder is still owed'); const P0 = S.ents.P.cash; closeWith(S, c, { by: 'SPN', name: 'A sponsor', amt: V }); assert.equal(c.outcome, 'sold'); near(S.ents.P.cash - P0, 3, .1, 'the fee comes out of the sale that closes'); }
  { const { S, co, c } = go(); due(S, c, { by: 'P', name: S.ents.P.name, amt: marketEV(S, co) * 40 }); assert.equal(c.outcome, null); assert.equal(c.sale.fee, 0, 'his own default loses it'); }
  { const { S, co, c, poor } = go(); c.law = undefined; due(S, c, { by: poor.id, name: poor.name, amt: marketEV(S, co) }); assert.equal(c.sale.fee, 0, 'an older case ends as it began'); }
});
