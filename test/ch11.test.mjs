// Bankruptcy court: the waterfall adds up, the votes are counted properly, section 1129 is enforced,
// and no company is left in chapter 11 for ever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { newGame, step, act, audit } from '../js/engine/index.js';
import * as K from '../js/engine/ch11.js';
import { H } from '../js/engine/hooks.js';
import { addDebt, moveDebt, debtsOf, totalDebt, pos, cash, moveShares, refreshControl, publicFloat } from '../js/engine/ledger.js';
import { capital, marketEV, portMV, estEbitda } from '../js/engine/valuation.js';

// Worlds that already fail the audit on day 0 (overlapping founding blocks) are not this module's concern: take the next seed.
function fresh(seed, scenario) { for (let i = 0; ; i++) { const S = newGame({ seed: seed + (i || ''), scenario, years: 0 }); if (!audit(S).length) return S; } }

// ---------- long runs, one worker per seed ----------
if (!isMainThread) {
  const { seed, years } = workerData, S = fresh(seed, 'bust'), all = {}, bad = [];
  for (let d = 0; d < years * 260; d++) { step(S); if (d % 13 === 0) { const b = audit(S); if (b.length) bad.push(S.day + ' ' + b[0]); } for (const c of S.cases) all[c.id] = c; }
  const C = Object.values(all), open = C.filter((c) => !c.outcome);
  parentPort.postMessage({ seed, n: C.length, bad: bad.slice(0, 5), out: C.map((c) => c.outcome), oldest: Math.max(0, ...open.map((c) => S.day - c.d0)), longest: Math.max(0, ...C.map((c) => (c.d1 ?? S.day) - c.d0)), orphans: S.order.filter((i) => S.cos[i].status === 'ch11' && !K.caseOf(S, i)), json: JSON.stringify(JSON.parse(JSON.stringify(S))) === JSON.stringify(S), weird: /NaN|Infinity/.test(JSON.stringify(S.cases)) });
} else main();

function main() {
  const near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b}`), sum = (a, f = (x) => x) => a.reduce((s, x) => s + f(x), 0);
  const clean = (S) => assert.deepEqual(audit(S), []);
  const pure = (S, f) => { const a = JSON.stringify(S), r = f(); assert.equal(JSON.stringify(S), a, 'a preview changed the state'); return r; };
  // A company with first lien, notes and trade, repriced so that debt is `cover` times covered.
  function world({ seed = 'court', cover = .7, type = 'free-fall', file = true, prep = null, rich = 50000, secured = false } = {}) {
    const S = fresh(seed, 'modern'); S.ents.P.cash = rich; for (let i = 0; i < 3; i++) step(S);
    const co = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && Object.keys(c.port.eq).length === 0 && c.debt.some((i) => S.debts[i].rank === 20 && S.debts[i].face > 80) && c.debt.some((i) => S.debts[i].rank === 40 && S.debts[i].face > 60) && estEbitda(c) > 20)[0];
    if (secured) for (const D of debtsOf(S, co)) if (D.rank === 40) D.rank = 20; prep?.(S, co); const k = capital(S, co); co.sent += Math.log(cover * k.D / k.EV); co.dis = { d: S.day, why: 'maturity', def: S.day };
    if (!file) return { S, co }; const r = K.fileCh11(S, co, { type }); assert.ok(r.ok, r.msg); return { S, co, c: K.caseOf(S, co.id) };
  }
  const run = (S, until, max = 420) => { for (let i = 0; i < max && !until(); i++) { step(S); if (i % 5 === 0) clean(S); } assert.ok(until(), 'the case did not get there'); clean(S); };
  const take = (S, D, frac, to = 'P') => { for (const h of Object.keys(D.holders)) if (h !== to) moveDebt(S, h, to, D, D.holders[h] * frac, D.px); };
  const classes = (S, c) => K.classesOf(S, c), by = (cs, k) => cs.find((x) => x.key === k);

  test('entitlements add up to the value distributed, on an awkward capital structure', () => {
    const { S, co, c } = world({ prep: (S, co) => {
      const seg = co.segs[0], mk = (o) => addDebt(S, co, { docs: {}, mat: S.day + 900, holders: {}, ...o }); co.segs.push({ ...seg, id: 'zz', rev: seg.rev * .2, silo: 'z1' }); seg.rev *= .8; co.silos = { z1: { id: 'z1', name: 'Brand Holdings' } };
      mk({ name: 'Super-priority', kind: 'TL', rank: 10, face: 40 }); mk({ name: 'Double dip', kind: 'TL', rank: 20, face: 30, claimX: 2 }); mk({ name: 'Silo loan', kind: 'TL', rank: 20, face: 25, silo: 'z1', guar: 40 }); mk({ name: 'Subs', rank: 50, face: 35 });
    } });
    const cs = classes(S, c); assert.ok(by(cs, 'R10') && by(cs, 'R20x2') && by(cs, 'R20@z1') && by(cs, 'R50') && by(cs, 'GUC'), cs.map((k) => k.key).join());
    for (const f of [.2, .6, 1, 1.6, 3]) for (const [pot, av] of [[0, 0], [12, 0], [0, 9], [5, 5]]) {
      const V = f * marketEV(S, co), d = K.dist(S, c, V, { cs, pot, av: Math.min(av, co.cash) }), got = sum(cs, (k) => d[k.key]);
      near(got + d.admin, V + co.cash + portMV(S, co), 1e-6 * V, `f=${f}`); for (const k of cs) if (k.claim) assert.ok(d[k.key] <= k.claim * (1 + 1e-9) && d[k.key] >= -1e-9);
    }
    const lo = K.dist(S, c, .4 * marketEV(S, co), { cs }); assert.ok(lo.R10 / 40 >= lo.R20 / by(cs, 'R20').claim - 1e-9, 'super-priority ranks ahead'); assert.ok(lo['R20x2'] / 30 >= lo.R20 / by(cs, 'R20').claim - 1e-9, 'a double-dip does no worse');
  });

  test('a plan distributes exactly what there is: templates, rights offerings, new value, warrants', () => {
    const { S, c } = world({ cover: .8 }), co = S.cos[c.co];
    for (const o of [['debtor'], ['ucc'], ['equity', { nvBy: 'P' }], ['debtor', { ev: .5 * marketEV(S, co) }], ['debtor', { ev: 2.2 * marketEV(S, co) }], ['debtor', { ride: true }]]) {
      const p = K.planTemplate(S, c, ...o), e = K.evalPlan(S, c, p); near(sum(Object.values(p.tr), (t) => t.eq), 1, 1e-9, 'equity allocation'); assert.ok(e.keep > 0);
      const flow = sum(Object.values(e.cls), (x) => x.value) + e.backstopFee + e.nvGain + (p.rights ? 0 : 0); near(flow + e.admin, e.total, 1e-6 * e.total, o[0]);
    }
    const big = K.planTemplate(S, c, 'debtor'); big.rights = { amt: .1 * big.ev, disc: .3, to: 'R40', backstop: 'F06', fee: .1 }; const e = K.evalPlan(S, c, big); near(sum(Object.values(e.cls), (x) => x.value) + e.backstopFee + e.admin, e.total, 1e-6 * e.total, 'rights offering');
    assert.ok(e.cls.R40.parts.rights > 0 && e.backstopFee > 0); near(Object.values(e.cls).reduce((s, x) => s + x.share, 0) + e.f + e.bk + e.nv, 1, 1e-9, 'shares');
  });

  test('section 1126(c): two thirds in amount and more than half in number, of those voting', () => {
    const { S, co, c } = world(), D = debtsOf(S, co).find((d) => d.rank === 40); for (const d of debtsOf(S, co)) if (d.rank === 40 && d !== D) d.rank = 50;
    for (const h of Object.keys(D.holders)) if (h !== 'P') moveDebt(S, h, 'P', D, 1e9, D.px); const F = D.face, fund = Object.keys(S.ents).filter((k) => S.ents[k].kind === 'credit');
    const setup = (you, n) => { for (const h of Object.keys(D.holders)) if (h !== 'P') moveDebt(S, h, 'P', D, 1e9, D.px); for (let i = 0; i < n; i++) moveDebt(S, 'P', fund[i], D, F * (1 - you) / n, D.px); clean(S); };
    const cs = classes(S, c), k = by(cs, 'R40'), rich = K.planTemplate(S, c), poor = K.planTemplate(S, c); rich.tr.R40 = { cash: .97 * F, debt: 0, eq: .0, war: 0, rein: false }; poor.tr.R40 = { cash: .001 * F, debt: 0, eq: 0, war: 0, rein: false }; c.votes = { draft: { R40: false } };
    setup(.34, 5); let v = K.tally(S, c, rich, k, cs); assert.equal(v.accept, false, 'a 34% holder blocks'); near(v.pA, .66, .02);
    setup(.32, 5); v = K.tally(S, c, rich, k, cs); assert.equal(v.accept, true, 'a 32% holder does not'); c.votes.draft.R40 = true;
    setup(.9, 5); v = K.tally(S, c, poor, k, cs); assert.ok(v.pA > .85); assert.equal(v.accept, false, 'amount alone does not carry a class: numerosity fails'); c.votes = {};
    v = K.tally(S, c, rich, k, cs); near(v.yesA + v.noA, .1 * F, .02 * F, 'an abstaining holder is not counted'); assert.equal(v.accept, true);
    assert.equal(K.tally(S, c, { ...rich, tr: { ...rich.tr, R40: { cash: 0, debt: 0, eq: 0, war: 0, rein: true } } }, k, cs).deemed, 'accept'); assert.equal(K.tally(S, c, { ...rich, tr: { ...rich.tr, R40: { cash: 0, debt: 0, eq: 0, war: 0, rein: false } } }, k, cs).deemed, 'reject');
  });

  test('cramdown: no skipping, no equity for a dissenting secured class, no unfair discrimination, an accepting class', () => {
    const { S, co, c } = world({ cover: .75 }), cs = classes(S, c), V = K.viewEV(S, c), codes = (p, votes) => K.planTests(S, c, p, V, votes, cs).issues.map((x) => x.code), yes = { accept: true, outside: true }, no = { accept: false, outside: false }, all = (o) => Object.fromEntries(cs.filter((k) => k.key !== 'DIP').map((k) => [k.key, o[k.key] || yes]));
    const p = K.planTemplate(S, c, 'court', { ev: V, tip: false }); assert.deepEqual(codes(p, all({ EQ: { accept: false, deemed: 'reject' } })), [], 'the waterfall plan at the court’s own value is confirmable when creditors agree');
    const skip = JSON.parse(JSON.stringify(p)); for (const k in skip.tr) skip.tr[k].eq *= .9; skip.tr.EQ.eq = .1; assert.ok(codes(skip, all({ R40: no })).includes('apr'), 'old equity may not keep 10% over the noteholders’ dissent'); assert.ok(!codes(skip, all({})).includes('apr'), 'but creditors may consent to it');
    const swap = JSON.parse(JSON.stringify(p)); for (const k in swap.tr) Object.assign(swap.tr[k], { cash: 0, debt: 0, eq: 0, rein: false }); swap.tr.R20.eq = .8; swap.tr.R40.eq = .2; assert.ok(codes(swap, all({ R20: no })).includes('secured'), 'a secured class cannot be crammed with shares');
    const unfair = JSON.parse(JSON.stringify(p)), g = by(cs, 'GUC').claim; unfair.tr.GUC = { cash: g * .9, debt: 0, eq: 0, war: 0, rein: false }; assert.ok(codes(unfair, all({ R40: no })).includes('discrim'), 'trade may not do much better than notes of equal rank');
    assert.ok(codes(p, all({ R20: no, R40: no, GUC: no, EQ: no, R30: no, R50: no })).includes('a10')); assert.ok(codes(p, all(Object.fromEntries(cs.map((k) => [k.key, { accept: k.key !== 'EQ', outside: false }])))).includes('a10'), 'insider votes do not make an accepting class');
    const thin = JSON.parse(JSON.stringify(p)); thin.tr.R20 = { cash: 1, debt: 0, eq: 0, war: 0, rein: false }; thin.tr.R40.eq = 1; assert.ok(codes(thin, all({})).includes('bi'), 'best interests protects even an accepting class');
    const heavy = JSON.parse(JSON.stringify(p)); heavy.exit.amt = .95 * V; assert.ok(codes(heavy, all({})).includes('feas')); const cheap = JSON.parse(JSON.stringify(p)); cheap.tb.cpn = .005; if (cheap.tr.R20.debt > 0) assert.ok(codes(cheap, all({ R20: no })).includes('till'));
    const nv = K.planTemplate(S, c, 'equity', { nvBy: 'P' }); c.owner = 'P'; assert.ok(codes(nv, all({ R40: no })).includes('nv'), 'new value under exclusivity needs a market test'); assert.equal(co.status, 'ch11');
  });

  test('previews are pure and say why not', () => {
    const { S, co, c } = world(); take(S, debtsOf(S, co).find((d) => d.rank === 40), .5);
    const pv = pure(S, () => K.previewPlan(S, c.id)); assert.ok(pv.ok); for (const k of ['classes', 'fulcrum', 'cramdown', 'feasible', 'own', 'odds', 'sources', 'uses']) assert.ok(pv[k] != null, k); near(sum(pv.own, (o) => o.pct), 1, 1e-6, 'ownership table'); near(pv.distributed, pv.distributable, 1e-5 * pv.ev, 'recoveries sum'); near(sum(pv.sources, (x) => x.v), sum(pv.uses, (x) => x.v), 1e-6 * pv.ev, 'sources and uses');
    pure(S, () => { K.previewDip(S, c.id, {}); K.previewBid(S, c.id, {}); K.previewClaims(S, c.id); K.previewExclusivity(S, c.id); K.previewConvert(S, c.id, '363'); K.previewExpert(S, c.id, 'high'); K.caseView(S, c.id); K.previewFile(S, S.order.find((i) => S.cos[i].status === 'public')); K.liquidationValue(S, co); K.liquidationValue(S, co.id); K.previewForbear(S, co.id); K.fulcrumOf(S, c); });
    for (const x of ['nope', null, undefined, {}, NaN]) { assert.equal(K.previewPlan(S, x).ok, false); assert.equal(K.previewBid(S, x).ok, false); assert.equal(K.previewDip(S, x).ok, false); assert.equal(K.caseView(S, x), null); assert.equal(K.previewFile(S, x).ok, false); } assert.equal(typeof K.liquidationValue(S, co), 'number'); assert.ok(K.liquidationValue(S, co) < marketEV(S, co));
  });

  test('hostile input is refused and changes nothing', () => {
    const { S, co, c } = world(), other = S.order.find((i) => S.cos[i].status === 'public' && S.cos[i].ctrl == null), bad = [NaN, -5, Infinity, 'x', null];
    const tries = [{ type: 'ch.file', co: 'NOPE' }, { type: 'ch.file', co: co.id }, { type: 'ch.file', co: other }, { type: 'ch.convert', case: c.id, to: 'moon' }, { type: 'ch.plan', case: c.id }, { type: 'ch.vote', case: c.id, yes: true }, { type: 'ch.committee', case: c.id, join: true }, { type: 'ch.challenge', case: c.id, item: 'c1' }, { type: 'ch.settle', case: c.id, item: 'c9', amt: 1 }, { type: 'ch.rights', case: c.id, yes: true }, { type: 'ch.exclusivity', case: c.id }, { type: 'ch.extend', case: c.id, yes: true }, { type: 'ch.wait', co: co.id }, { type: 'ch.forbear', co: other }, { type: 'ch.dip', case: c.id, pick: 'd1' }, { type: 'ch.expert', case: c.id, side: 'high', spend: 1 },
      ...bad.flatMap((x) => (x === null ? [] : [{ type: 'ch.bid', case: c.id, amt: x }, { type: 'ch.claims', case: c.id, amt: x }, { type: 'ch.dip', case: c.id, amt: x }, { type: 'ch.expert', case: c.id, side: 'low', spend: x }])), ...['ch.bid', 'ch.dip', 'ch.plan', 'ch.vote', 'ch.claims', 'ch.settle', 'ch.convert', 'ch.committee', 'ch.extend'].flatMap((type) => [{ type, case: 'K0' }, { type }])];
    const was = JSON.stringify(S); for (const a of tries) { const r = act(S, a); assert.equal(r.ok, false, JSON.stringify(a) + ' ' + r.msg); assert.ok(r.msg.length > 5); assert.equal(JSON.stringify(S), was, JSON.stringify(a)); }
    for (const p of [{}, { tr: 7 }, { tr: { R20: null } }, { tr: { R20: { eq: NaN } } }, { tr: { R20: { eq: .6 } } }, { tr: { R40: { eq: 1 } }, nv: { by: 'R01', amt: 50 } }, { tr: { R40: { eq: 1 } }, rights: { amt: 40, to: 'R40', disc: 0, backstop: 'F06' } }, { tr: { R40: { eq: 1 } }, rights: { amt: 40, to: 'EQ' } }]) { const v = K.previewPlan(S, c.id, p); assert.equal(v.ok, false, JSON.stringify(p)); assert.ok(v.why.length > 5); }
    const cheap = K.planTemplate(S, c); cheap.exit = { amt: 50, cpn: 0, T: 5 }; assert.ok(K.previewPlan(S, c.id, cheap).feasible.issues.some((x) => /exit financing/.test(x.t)), 'nobody lends for nothing'); assert.equal(JSON.stringify(S), was);
  });

  test('a prepack emerges with the ownership the plan promised', () => {
    let events = 0; const prev = H.onCreditEvent; H.onCreditEvent = (S, co, k) => { events += k === 'bankruptcy'; prev?.(S, co, k); };
    const { S, co, c } = world({ type: 'prepack', cover: .72, prep: (S, co) => { for (const D of debtsOf(S, co)) if (D.rank === 40) take(S, D, .6); moveShares(S, 'P', co, co.shares * .05, co.px); } }); H.onCreditEvent = prev; assert.equal(events, 1); assert.equal(co.status, 'ch11'); assert.equal(co.div, 0);
    const D0 = totalDebt(S, co), shares0 = co.shares, half = () => c.stage === 'confirm' || c.fails; act(S, { type: 'ch.vote', case: c.id, yes: true }); run(S, half); if (c.fails) { run(S, () => c.outcome); return; }
    const pv = K.previewPlan(S, c.id, c.plan); run(S, () => c.outcome); assert.equal(c.outcome, 'emerged'); assert.equal(co.status, 'public'); assert.equal(co.relist, c.d1); assert.equal(co.dis, null); assert.ok(totalDebt(S, co) < D0 * .8);
    const you = pv.own.find((o) => o.id === 'P')?.pct || 0; assert.ok(you > .05, 'noteholder became shareholder'); near(pos(S, 'P', co.id) / co.shares, c.result.own.find((o) => o.id === 'P').pct, 1e-6, 'registry equals plan'); near(you, pos(S, 'P', co.id) / co.shares, .03, 'preview equals outcome');
    for (const o of c.result.own) if (S.ents[o.id]?.kind === 'credit') near((co.holders[o.id] || 0) / co.shares, o.pct, .01, o.name); assert.notEqual(co.shares, shares0); near(sum(c.result.own, (o) => o.pct), 1, 1e-6);
    for (const D of debtsOf(S, co)) assert.ok(D.issued >= c.d1 || c.plan.tr['R' + D.rank]?.rein, `${D.name} survived discharge`); assert.ok(co.rat < 20 && co.h < .3, 'the new company is not already insolvent');
  });

  test('credit bid: a majority first lien holder takes the company for its debt', () => {
    const { S, co, c } = world({ type: '363', cover: .42, seed: 'bid', secured: true }), D = debtsOf(S, co).filter((d) => d.rank === 20); for (const d of D) take(S, d, .7); run(S, () => c.sale?.res, 60);
    const face = classes(S, c).find((k) => k.key === 'R20').claim, over = K.previewBid(S, c.id, { kind: 'credit', amt: Math.max(face * 3, 3 * marketEV(S, co)) }); assert.equal(over.ok, false); assert.match(over.why, /credit bid stops/); c.sale.res = [];
    const amt = Math.max(K.previewBid(S, c.id, {}).min * 1.01, face * .6), r = act(S, { type: 'ch.bid', case: c.id, kind: 'credit', amt }), P0 = S.ents.P.cash; assert.ok(r.ok, r.msg); clean(S); assert.equal(act(S, { type: 'ch.bid', case: c.id, kind: 'cash', amt: amt * 1.2 }).ok, false, 'no bidding against yourself');
    run(S, () => c.outcome, 80); assert.equal(c.outcome, 'sold'); assert.ok(pos(S, 'P', co.id) / co.shares > .6); assert.equal(co.ctrl, 'P'); assert.ok(totalDebt(S, co) < face, 'free and clear'); assert.ok(S.ents.P.cash > P0 - 1 - P0 * .02, 'paid in paper');
    const small = world({ type: '363', cover: .5, seed: 'bid2' }); assert.equal(K.previewBid(small.S, small.c.id, { kind: 'credit' }).ok, false, 'strangers cannot credit bid');
  });

  test('cash bid: proceeds go down the waterfall and the winner owns a clean company', () => {
    const { S, co, c } = world({ type: '363', cover: .6, seed: 'cash' }); run(S, () => c.sale?.res, 60); c.sale.res = []; const want = marketEV(S, co) * .95, f = K.previewBid(S, c.id, { amt: Math.max(want, (K.previewBid(S, c.id, { amt: want, debt: .3 }).min || 0) * 1.002), debt: .3 }); assert.ok(f.ok, f.why); assert.ok(f.loan > 0); const P0 = S.ents.P.cash; assert.ok(act(S, { type: 'ch.bid', case: c.id, amt: f.amt, debt: .3 }).ok); run(S, () => c.outcome, 80);
    assert.equal(c.outcome, 'sold'); assert.equal(co.status, 'private'); assert.equal(co.ctrl, 'P'); near(P0 - S.ents.P.cash, f.cash, f.cash * .02 + P0 * .02, 'price paid'); near(c.result.price, f.amt, 1e-3 * f.amt); const paid = sum(c.result.rec, (x) => x.value); assert.ok(paid <= f.amt + 1e-6 + 60 && paid > f.amt * .85, `${paid} of ${f.amt}`); const o = c.result.rec.filter((x) => x.claim); assert.ok(o[0].rec >= o[o.length - 1].rec - 1e-9, 'priority respected');
  });

  test('a controlled company can buy a rival out of court and absorb it', () => {
    const { S, co, c } = world({ type: '363', cover: .6, seed: 'strat' }), B = S.order.map((i) => S.cos[i]).find((x) => x.status === 'public' && x !== co && !x.ctrl && !x.deal); const got = publicFloat(B) * .8; moveShares(S, 'P', B, got, B.px); B.boardBy = 'P'; refreshControl(S, B); cash(S, B.id, 20000); run(S, () => c.sale?.res, 60); c.sale.res = []; const n = B.segs.length;
    const r = act(S, { type: 'ch.bid', as: B.id, case: c.id, amt: marketEV(S, co) }); assert.ok(r.ok, r.msg); run(S, () => c.outcome, 80); assert.equal(co.status, 'dead'); assert.equal(c.result.own[0].id, B.id); assert.ok(B.segs.length >= n); 
  });

  test('chapter 7 pays by priority and ends the company', () => {
    const { S, co, c } = world({ cover: .5, prep: (S, co) => { for (const D of debtsOf(S, co)) if (D.rank === 20) take(S, D, .5); co.ctrl = 'P'; moveShares(S, 'P', co, co.shares * .6, 1); } }); assert.equal(c.owner, 'P'); assert.equal(co.ctrl, null, 'the estate answers to the court'); const L = K.liquidationValue(S, co), P0 = S.ents.P.cash, held = debtsOf(S, co).filter((d) => d.rank === 20).reduce((s, d) => s + (d.holders.P || 0), 0);
    assert.ok(act(S, { type: 'ch.convert', case: c.id, to: '7' }).ok); clean(S); run(S, () => c.outcome, 40); assert.equal(c.outcome, 'liquidated'); assert.equal(co.status, 'dead'); assert.equal(pos(S, 'P', co.id), 0); const r1 = c.result.rec.find((x) => x.key === 'R20'), r4 = c.result.rec.find((x) => x.key === 'R40'); assert.ok(r1.rec > r4.rec); assert.ok(sum(c.result.rec, (x) => x.value) < L * 1.4 + 200); near(S.ents.P.cash - P0, held * r1.rec, held * .02 + P0 * .01, 'your share of the class');
  });

  test('DIP: terms are trimmed, priming needs protection or consent, the lender ranks first and is repaid', () => {
    const { S, co, c } = world({ cover: .8, seed: 'dip', prep: (S, co) => { co.cash = 1; } }); assert.ok(c.need > 0); const f = pure(S, () => K.previewDip(S, c.id, { spread: .3, fee: .2, roll: 5, prime: false })); assert.ok(f.ok, f.why); assert.ok(f.terms.spread <= .13 && f.terms.fee <= .05 && f.terms.roll === 0); assert.ok(f.notes.length >= 2);
    const top = classes(S, c).find((k) => k.key === 'R20'), pr = K.previewDip(S, c.id, { prime: true }); if (marketEV(S, co) / (top.claim + c.need) < 1.35) assert.match(pr.why, /adequate protection/); for (const i of top.debts) take(S, S.debts[i], .8); const mineP = K.previewDip(S, c.id, { prime: true, roll: 1, spread: .05, fee: .01 }); assert.ok(mineP.ok && mineP.wins, mineP.why);
    const r = act(S, { type: 'ch.dip', case: c.id, prime: true, roll: 1, spread: .05, fee: .01 }); assert.ok(r.ok, r.msg); run(S, () => c.dip, 30); assert.equal(c.dip.by, 'P'); const D = S.debts[c.dip.id]; near(D.holders.P, mineP.terms.amt, 1e-6); assert.ok(c.dip.roll > 0 && S.debts[c.dip.rollId].holders.P > 0); near(K.recovery(S, c, D.id), 1, 1e-6, 'first in the waterfall');
    step(S); near(D.px, 1, 1e-9, 'a DIP is worth its face'); assert.ok(D.cpn < .06); run(S, () => c.outcome || !S.debts[c.dip.id], 700); if (c.outcome === 'emerged') assert.equal(co.debt.includes(c.dip.id), false);
  });

  test('committee: a seat, a challenge, a settlement, and what happens to members who trade', () => {
    const { S, co, c } = world({ seed: 'ucc', prep: (S, co) => { for (const D of debtsOf(S, co)) if (D.rank === 40) take(S, D, .4); co.legalFT = [{ d: S.day, amt: 60, to: Object.keys(S.ents).find((k) => S.ents[k].kind === 'raider'), grade: 'insolvent' }]; } }); run(S, () => c.ucc, 40); assert.ok(c.ucc.invited); assert.ok(act(S, { type: 'ch.committee', case: c.id, join: true }).ok); assert.ok(c.ucc.player); assert.equal(S.flags.ucc[co.id], c.id);
    const it = c.challenge.items.find((i) => i.kind === 'ft'); assert.ok(it, 'the dividend was noticed'); assert.ok(act(S, { type: 'ch.challenge', case: c.id, item: it.id }).ok); const q = K.previewSettle(S, c.id, it.id); assert.equal(q.side, 'committee'); assert.equal(act(S, { type: 'ch.settle', case: c.id, item: it.id, amt: it.val * 5 }).ok, false); const d0 = S.ents[it.def].cash, b0 = K.dist(S, c, marketEV(S, co)); const r = act(S, { type: 'ch.settle', case: c.id, item: it.id, amt: q.ask }); assert.ok(r.ok, r.msg); near(d0 - S.ents[it.def].cash, q.ask, 1e-6, 'the defendant pays'); near(c.av, q.ask, 1e-9);
    const b1 = K.dist(S, c, marketEV(S, co)); assert.ok(b1.R40 + b1.GUC > b0.R40 + b0.GUC, 'and unsecured creditors receive it'); clean(S); const D = debtsOf(S, co).find((d) => d.rank === 40); moveDebt(S, 'P', 'ST', D, D.holders.P * .5, D.px); step(S); assert.equal(c.ucc.player, false, 'removed for trading'); clean(S);
  });

  test('bought trade claims vote, rank and reconcile', () => {
    const { S, co, c } = world(), g0 = classes(S, c).find((k) => k.key === 'GUC').claim, f = K.previewClaims(S, c.id), r = act(S, { type: 'ch.claims', case: c.id, amt: f.amt }); assert.ok(r.ok, r.msg); clean(S); const k = classes(S, c).find((x) => x.key === 'GUC'); assert.ok(K.stakeOf(S, c).claims.GUC > 0); assert.ok(k.debts.length === 1 && Math.abs(k.claim - g0) < g0 * .3 + 1); assert.ok(act(S, { type: 'ch.claims', case: c.id, amt: f.amt * .2 }).ok); clean(S); assert.equal(debtsOf(S, co).filter((d) => d.tc).length, 1);
  });

  test('exclusivity, then a competing plan', () => {
    const { S, co, c } = world({ seed: 'excl' }); for (const D of debtsOf(S, co)) if (D.rank === 40) take(S, D, .7); assert.equal(act(S, { type: 'ch.plan', case: c.id }).ok, false); let n = 0; while (!c.excl.ended && n++ < 12 && !['sale', 'confirm', 'closed'].includes(c.stage)) { act(S, { type: 'ch.exclusivity', case: c.id }); for (let i = 0; i < 41 && !c.excl.ended && !['sale', 'confirm', 'closed'].includes(c.stage); i++) step(S); } if (c.stage === 'sale' || c.outcome) return clean(S);
    if (c.stage !== 'confirm') { const r = act(S, { type: 'ch.plan', case: c.id }); assert.ok(r.ok, r.msg); assert.ok(c.plans.some((p) => p.by === 'P')); } run(S, () => c.outcome, 700);
  });

  test('distress at a company you control: a letter, a grace period, then other people file', () => {
    const { S, co } = world({ file: false, cover: .6, rich: 5000 }); moveShares(S, 'P', co, co.shares * .6, co.px); refreshControl(S, co); assert.equal(co.ctrl, 'P'); co.dis = null; const D = debtsOf(S, co).find((d) => d.rank === 40); D.mat = S.day; co.cash = 0; for (const x of debtsOf(S, co)) if (x.kind === 'RCF') x.commit = x.face; co.mg.manual = true; const n0 = S.inbox.length;
    for (let i = 0; i < 12; i++) { H.onDistress(S, co, 'maturity'); H.onDistress(S, co, 'maturity'); step(S); } if (!co.dis) return; const l = S.inbox.slice(n0).filter((m) => m.kind === 'distress'); assert.equal(l.length, 1, 'one letter per default'); assert.ok(l[0].acts.some((a) => a.act.type === 'ch.file') && l[0].acts.some((a) => a.act.type === 'ch.lab') && l[0].acts.some((a) => a.act.type === 'cap.contribute')); assert.equal(co.status, 'public'); assert.ok(act(S, { type: 'ch.wait', co: co.id }).ok); for (let i = 0; i < 16; i++) step(S); assert.equal(co.status, 'ch11'); assert.equal(K.caseOf(S, co.id).by, 'creditors'); clean(S);
  });

  test('eight years after the flood: books balance, nobody is stuck', { timeout: 280000 }, async () => {
    const res = await Promise.all(['flood-a', 'flood-b', 'flood-c'].map((seed) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { seed, years: 8 } }); w.on('message', ok); w.on('error', no); })));
    for (const r of res) { assert.deepEqual(r.bad, [], r.seed); assert.deepEqual(r.orphans, [], r.seed); assert.ok(r.oldest < 780 && r.longest < 800, `${r.seed} longest case ${r.longest}`); assert.ok(r.json && !r.weird, r.seed); } const out = res.flatMap((r) => r.out).filter((x) => x && x !== 'overtaken'); assert.ok(out.length >= 3, `only ${out.length} cases`);
  });
}
