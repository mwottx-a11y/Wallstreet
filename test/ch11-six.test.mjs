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

// ---------- section 546(e) ----------
const suedOver = (pays, o = {}) => { const w = world({ seed: 'six', prep: (S, co) => { co.q = []; co.legalFT = pays.map((x) => ({ grade: 'thin', ...x, d: S.day - (x.ago ?? 10) })); }, ...o }); run(w.S, () => w.c.challenge, 40); return { ...w, items: w.c.challenge.items.filter((i) => i.kind === 'ft') }; };
test('the safe harbour goes by what a payment was for and not by who was paid', () => {
  const R = 'R04', { items } = suedOver([{ amt: 40, to: 'PUB', kind: 'dividend' }, { amt: 30, to: 'PUB', kind: 'buyback' }, { amt: 50, to: R, kind: 'recap' }, { amt: 20, to: R, kind: 'buyback' }]);
  assert.equal(items.length, 4, items.map((i) => i.title).join(' | ')); const by = (def, bb) => items.find((i) => (i.def === def) && /buying back/.test(i.title) === bb), dv = by(null, false), bb = by(null, true), rc = by(R, false), rb = by(R, true);
  assert.deepEqual([dv.amt, bb.amt, rc.amt, rb.amt], [40, 30, 50, 20]); for (const i of [bb, rb]) assert.match(i.law, /Expect a section 546\(e\) safe-harbour defence/); for (const i of [dv, rc]) { assert.match(i.law, /plain dividend has been held outside the section 546\(e\) safe harbour/); assert.doesNotMatch(i.law, /Expect/); }
  // odds: base .3 to .6 inside two years, .8 for a thin grade, then .3 for a buyback, .95 for a recapitalisation and 1 for a dividend, and the judge's leaning either way
  const adj = K.JUDGES.find((j) => j.name === suedOver.j)?.chal || 0; assert.ok(dv.p > .24 - .11 - adj && dv.p < .48 + .11 && bb.p < .6 * .8 * .3 + .11 && rb.p < .6 * .8 * .3 + .11, items.map((i) => i.p.toFixed(2)).join());
  const mean = (pay, o) => { let p = 0; const n = 24; const { S, c } = world({ prep: (S, co) => { co.q = []; co.legalFT = [{ grade: 'thin', amt: 40, d: S.day - 10, ...pay }]; } }); for (let k = 0; k < 40 && !c.deadlines.some((x) => x.ev === 'ucc' && x.day === S.day + 1); k++) step(S); const J = JSON.stringify(S); for (let k = 0; k < n; k++) { const Z = JSON.parse(J), z = K.caseById(Z, c.id); Z.rng = (Z.rng + 7919 * k) >>> 0; z.court.judge.chal = 0; if (o) z.law = undefined; step(Z); p += z.challenge.items.find((i) => i.kind === 'ft').p / n; } return p; };
  const pd = mean({ to: 'PUB', kind: 'dividend' }), pb = mean({ to: 'PUB', kind: 'buyback' }), rbb = mean({ to: R, kind: 'buyback' }), rd = mean({ to: R, kind: 'dividend' }), sp = mean({ to: R, kind: 'spinoff' }), uv = mean({ to: R, kind: 'undervalue' }), bad = mean({ to: R, kind: 'buyback', grade: 'unsafe' }), bd = mean({ to: R, kind: 'dividend', grade: 'unsafe' }), old = mean({ to: 'PUB', kind: 'dividend' }, 1);
  near(pd, .45 * .8, .04, 'a dividend'); near(rd, pd, .04, 'whoever had it'); near(pb, pd * .3, .02, 'a buyback'); near(rbb, pb, .02, 'whoever had it'); near(sp, pd, .04); near(uv, pd, .04); near(bad / bd, .7, .06, 'intent is not sheltered'); near(old, pd * .3, .03, 'an older case keeps the older odds');
});

test('a controller bought out while the company was failing cannot shelter behind the safe harbour, and what two years do not reach is a claim of its own', () => {
  const R = 'R04', { items } = suedOver([{ amt: 40, to: R, kind: 'buyback', grade: 'unsafe' }, { amt: 30, to: R, kind: 'buyback', grade: 'unsafe', ago: 700 }]); assert.equal(items.length, 2); const [a, b] = items; assert.match(a.law, /548\(a\)\(1\)\(A\)/); assert.match(a.law, /not against the first/); assert.match(b.law, /544\(b\)/); assert.match(b.law, /Expect a section 546\(e\)/); assert.match(b.title, /before the petition/);
});

test('an ordinary dividend is no target, and one paid out of a company that was failing is', () => {
  const at = (px, ebitda) => { const w = world({ prep: (S, co) => { co.legalFT = []; co.holders = Object.fromEntries(Object.entries(co.holders).map(([k, v]) => [k, v])); co.q = [1, 2, 3].map((i) => ({ d: S.day - 65 * i, rev: 100, ebitda, int: 5, debt: 200, otherL: 30, sh: 100, px, div: -20, bb: -10 })); } }); run(w.S, () => w.c.challenge, 40); return w.c.challenge.items.filter((i) => i.kind === 'ft'); };
  const fine = at(2.5, 20), sick = at(.4, 6), p = (l, bb) => { const m = l.filter((i) => /buying back/.test(i.title) === bb); return sum(m, (i) => i.p) / m.length; }; assert.ok(fine.length >= 2 && sick.length >= 2); assert.ok(p(fine, false) < .28, `${p(fine, false)}`); assert.ok(p(sick, false) > p(fine, false) * 1.8); assert.ok(p(sick, true) < p(sick, false) * .6, 'dividends and buybacks are kept apart on this path too');
});

// ---------- break-up fees in the Third Circuit ----------
const naming = (S, c) => { const at = c.deadlines.find((x) => x.ev === 'stalk'); while (S.day < at.day - 1) step(S); return JSON.stringify(S); }, dice = (J, id, n, f) => { const out = []; for (let k = 0; k < n; k++) { const Z = JSON.parse(J); Z.rng = (Z.rng + 7919 * (k + 1)) >>> 0; const z = K.caseById(Z, id); f?.(Z, z); step(Z); out.push([Z, z]); } return out; };
test('in Wilmington and Newark the judge rules on the break-up fee, as often as the ticket says, and elsewhere nobody asks', () => {
  for (const city of ['Wilmington', 'Newark', 'Houston']) {
    const { S, co, c } = world({ type: '363', city }), amt = marketEV(S, co) * 1.4, q0 = pure(S, () => K.previewBid(S, c.id, { amt })); assert.equal(q0.protect.on, 'open'); near(q0.protect.fee, .03 * amt, 1e-9); assert.ok(act(S, { type: 'ch.bid', case: c.id, amt }).ok); const J = naming(S, c), Z0 = JSON.parse(J), r = K.feeRule(Z0, K.caseById(Z0, c.id), 'P'), l = dice(J, c.id, 60).filter(([, z]) => z.sale.stalk?.by === 'P'); assert.ok(l.length > 50, 'at that price the first bid is his');
    if (city === 'Houston') { assert.equal(r, null); assert.equal(q0.protect.refuse, undefined); for (const [, z] of l) { assert.ok(!z.sale.exp); near(z.sale.fee, .03 * amt, .01 * amt); } continue; }
    near(q0.protect.refuse, r.refuse, 1e-9, 'told beforehand'); assert.ok(!r.keen && r.refuse > .1 && r.refuse < .9); const no = l.filter(([, z]) => z.sale.exp); near(no.length / l.length, r.refuse, .19, `${city} refuses`);
    const [Z, z] = no[0], m = Z.inbox.find((x) => x.case === z.id && x.tag === 'bid'); near(z.sale.fee, .004 * amt, .0005 * amt, 'expenses up to a cap'); assert.match(m.body, /refused you a break-up fee/); assert.match(m.body, /documented expenses, up to/); assert.match(z.log.map((x) => x.t).join(' '), /refuses the break-up fee/); assert.equal(z.sale.cur.by, 'P', 'and he is held to his bid'); assert.ok(near(K.previewBid(Z, z.id, { as: 'P' }).min, z.sale.cur.amt * 1.01 + z.sale.fee, .02 * amt) === undefined); assert.match(K.previewBid(Z, z.id, { as: Z.order.find((i) => Z.cos[i].status === 'public'), amt: z.sale.cur.amt }).why, /of expenses the first bidder is owed/);
    { const F = world({ city }), u = pure(F.S, () => K.previewBid(F.S, F.c.id, { amt: marketEV(F.S, F.co) * 1.4 })); assert.ok(u.protect.keen, 'an offer nobody asked for'); near(u.protect.refuse - q0.protect.refuse, .1, .31); assert.ok(act(F.S, { type: 'ch.bid', case: F.c.id, amt: u.amt }).ok); near(K.feeRule(F.S, F.c, 'P').refuse, u.protect.refuse, 1e-9, 'and it counts the same afterwards'); }
    const [Y, y] = l.find(([, z]) => !z.sale.exp); near(y.sale.fee, .03 * amt, .001 * amt); assert.match(y.log.map((x) => x.t).join(' '), /was needed to draw the bid, and allows it/); assert.match(Y.inbox.find((x) => x.case === y.id && x.tag === 'bid').body, /If somebody tops you the estate pays you/); clean(Z); clean(Y);
  }
});

test('a fee is likelier refused where somebody else has bid, a refused bidder sometimes leaves, and an older case is not asked', () => {
  const { S, c } = world({ type: '363', city: 'Newark' }), one = K.feeRule(S, c, 'P').refuse; c.bids.push({ by: 'R04', name: 'x', amt: 1, kind: 'cash', d: S.day }); const two = K.feeRule(S, c, 'P'); near(two.refuse - one, .25, 1e-9); assert.ok(two.rival); c.bids = []; const J = naming(S, c), l = dice(J, c.id, 90), no = l.filter(([, z]) => z.sale.exp || z.sale.walked), gone = l.filter(([, z]) => z.sale.walked); assert.ok(no.length > 10); assert.ok(gone.length > 0 && gone.length < no.length * .35, `${gone.length} of ${no.length} left`);
  for (const [Z, z] of gone) { assert.equal(z.sale.stalk, null); assert.equal(z.sale.fee, 0); assert.ok(!z.sale.res.some((r) => r.name === z.sale.walked.name && r.by !== 'LENDERS')); assert.match(z.log.at(-1).t, /has withdrawn/); clean(Z); } for (const [, z] of dice(J, c.id, 20, (Z, z) => { z.law = undefined; })) assert.ok(!z.sale.exp && !z.sale.walked);
});
