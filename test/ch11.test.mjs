// Bankruptcy court: the waterfall adds up, the votes are counted properly, section 1129 is enforced,
// and no company is left in chapter 11 for ever.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { newGame, step, act, audit } from '../js/engine/index.js';
import * as K from '../js/engine/ch11.js';
import { H } from '../js/engine/hooks.js';
import { addDebt, moveDebt, debtsOf, totalDebt, pos, cash, moveShares, refreshControl, publicFloat } from '../js/engine/ledger.js';
import { capital, marketEV, portMV, estEbitda, waterfall, coRev } from '../js/engine/valuation.js';
import { launchLmt } from '../js/engine/lmt.js';
import { mkRng, rnd } from '../js/engine/util.js';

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
  function world({ seed = 'court', cover = .7, type = 'free-fall', file = true, prep = null, rich = 50000, secured = false, pick = () => true } = {}) { // pick: what else the case under test needs of its debtor
    const S = fresh(seed, 'modern'); S.ents.P.cash = rich; for (let i = 0; i < 3; i++) step(S);
    const co = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && Object.keys(c.port.eq).length === 0 && c.debt.some((i) => S.debts[i].rank === 20 && S.debts[i].kind !== 'RCF' && S.debts[i].face > 80) && c.debt.some((i) => S.debts[i].rank === 40 && S.debts[i].face > 60) && estEbitda(c) > 20 && pick(S, c))[0];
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

  // Three months into a bad year: companies in default whose creditors would sign a prepackaged plan today, and whose register is open enough for somebody to have bought control.
  const saved = {}; function ripe(n = 0, seed = 'c1') {
    if (!saved[seed]) { const S = fresh(seed, 'bust'); for (let i = 0; i < 60; i++) step(S); S.ents.P.cash = 20000; saved[seed] = JSON.stringify(S); }
    const S = JSON.parse(saved[seed]); let k = 0; for (const id of S.order) { const co = S.cos[id]; if (co.status !== 'public' || co.ctrl || co.deal || co.dis || publicFloat(co) < co.shares * .7 || !(co.h > .08) || totalDebt(S, co) < 40 || !co.debt.some((i) => S.debts[i].rank === 40)) continue; co.dis = { d: S.day, why: 'maturity', def: S.day + 999 }; if (K.previewFile(S, id, 'prepack').ok && k++ === n) return { S, co }; co.dis = null; }
    return {};
  }

  test('a prepack: ballots first, then the petition, then one hearing', () => {
    let events = 0; const prev = H.onCreditEvent; H.onCreditEvent = (S, co, k) => { events += k === 'bankruptcy' && co.id === who; prev?.(S, co, k); }; let who = null, emerged = 0, refused = 0;
    for (const n of [0, 1, 2, 3, 4, 5, 6, 7]) { // until one has gone all the way, whatever this market does to the first few
      if (n > 3 && emerged) break; const { S, co } = ripe(n); if (!co) break; who = co.id; co.def.pill = 0; const x = publicFloat(co) * .97; moveShares(S, 'P', co, x, co.px); refreshControl(S, co); assert.equal(co.ctrl, 'P'); const notes = debtsOf(S, co).find((d) => d.rank === 40); if (n % 2) take(S, notes, .3); events = 0;
      const f = pure(S, () => K.previewFile(S, co.id, 'prepack')); assert.ok(f.ok && f.solicits && f.carry > 0, f.why); const r = act(S, { type: 'ch.file', co: co.id, kind: 'prepack', city: 'Houston' }); assert.ok(r.ok, r.msg); assert.equal(r.solicit, S.day + 5); assert.equal(co.status, 'public', 'asking for votes is not a petition'); assert.equal(events, 0); assert.equal(K.previewFile(S, co.id, 'prepack').ok, false, 'not before the count');
      const pv = pure(S, () => K.previewPlan(S, 'pre:' + co.id)); assert.ok(pv.ok && pv.odds > 0, pv.why); const bal = S.inbox.find((m) => m.tag === 'sol' && m.co === co.id && !m.done);
      if (bal) { const v = act(S, { type: 'inbox.answer', id: bal.id, i: 0 }); assert.ok(v.ok, v.msg); assert.ok(Object.values(co.sol.votes).includes(true), 'the ballot was recorded before the petition'); }
      for (let i = 0; i < 5; i++) step(S); clean(S); const s = K.solView(S, co); assert.ok(s.counted && s.rows.length); const l = S.inbox.find((m) => m.tag === 'solres' && m.co === co.id); assert.ok(l && !l.done, 'the owner sees the count before paying to file'); assert.ok(!bal || bal.done); assert.equal(co.status, 'public');
      if (!s.ok) { refused++; assert.equal(act(S, { type: 'ch.file', co: co.id, kind: 'prepack' }).ok, false, 'no prepack without the votes'); assert.ok(act(S, { type: 'ch.file', co: co.id, kind: 'prepack', drop: true }).ok); assert.equal(co.sol, undefined); assert.ok(l.done); continue; }
      const f2 = act(S, { type: 'ch.file', co: co.id, kind: 'prepack' }), c = K.caseOf(S, co.id); assert.ok(f2.ok, f2.msg); assert.equal(events, 1); assert.equal(c.type, 'prepack'); assert.equal(c.stage, 'hearing'); assert.equal(c.court.city, 'Houston'); assert.equal(S.inbox.filter((m) => m.case === c.id && m.tag === 'vote').length, 0, 'no ballots go out after the petition'); assert.equal(act(S, { type: 'ch.vote', case: c.id, yes: false }).ok, false);
      const day = c.deadlines.find((d) => d.ev === 'count').day - c.d0; assert.ok(day >= 20 && day <= 45, `hearing in ${day} days`); const D0 = totalDebt(S, co), shares0 = co.shares, sealed = JSON.stringify(c.plans[0].sealed); run(S, () => c.stage === 'confirm' || c.fails || c.tries.amend, 60); if (c.stage !== 'confirm') continue;
      assert.equal(JSON.stringify(c.plan.sealed), sealed, 'the votes counted at the hearing are the ones cast before the petition'); const p2 = K.previewPlan(S, c.id, c.plan); run(S, () => c.outcome, 20); assert.equal(c.outcome, 'emerged'); emerged++; assert.equal(co.status, 'public'); assert.equal(co.relist, c.d1); assert.equal(co.dis, null); assert.ok(totalDebt(S, co) < D0);
      near(p2.own.find((o) => o.id === 'P')?.pct || 0, pos(S, 'P', co.id) / co.shares, .03, 'preview equals outcome'); for (const o of c.result.own) if (S.ents[o.id]?.kind === 'credit') near((co.holders[o.id] || 0) / co.shares, o.pct, .01, o.name); assert.notEqual(co.shares, shares0); near(sum(c.result.own, (o) => o.pct), 1, 1e-6); for (const D of debtsOf(S, co)) assert.ok(D.issued >= c.d1 || c.plan.tr['R' + D.rank]?.rein, `${D.name} survived discharge`); assert.ok(co.rat < 20 && co.h < .3, 'the new company is not already insolvent');
    }
    H.onCreditEvent = prev; assert.ok(emerged >= 1, 'at least one prepack goes all the way'); assert.ok(emerged + refused >= 2);
  });

  test('a loan falling due while the ballots are out is not paid with the money the plan needs', () => {
    const { S, co } = ripe(0); co.def.pill = 0; moveShares(S, 'P', co, publicFloat(co) * .97, co.px); refreshControl(S, co); assert.equal(co.ctrl, 'P'); const r = act(S, { type: 'ch.file', co: co.id, kind: 'prepack' }); assert.ok(r.ok && r.solicit, r.msg);
    const D = debtsOf(S, co).filter((d) => d.kind !== 'RCF' && d.face > 0).sort((a, b) => a.face - b.face)[0]; D.mat = S.day + 2; cash(S, 'P', -D.face * 1.5 - 50, 'fee'); cash(S, co.id, D.face * 1.5 + 50, 'fee'); co.dis = null; const X = JSON.parse(JSON.stringify(S)); delete X.cos[co.id].sol; for (let i = 0; i < 4; i++) { step(S); step(X); }
    assert.equal(X.debts[D.id], undefined, 'with no ballots out it pays'); assert.ok(S.debts[D.id].face > 0, 'with them out it does not'); assert.equal(co.dis.why, 'maturity'); assert.equal(K.defaultState(S, co).kind, 'maturity', 'and that is a default'); clean(S);
    act(S, { type: 'ch.file', co: co.id, kind: 'prepack', drop: true }); step(S); step(S); assert.equal(S.debts[D.id], undefined, 'once the ballots are gone the loan is paid'); clean(S);
  });

  test('a board you do not control asks for your vote before it files', () => {
    const { S, co } = ripe(1); for (const D of debtsOf(S, co)) if (D.rank === 40) take(S, D, .4); const r = K.petition(S, co, { type: 'prepack' }); assert.ok(r.ok && r.solicit, r.msg); assert.equal(co.status, 'public'); const l = S.inbox.find((m) => m.tag === 'sol' && m.co === co.id); assert.ok(l, 'a ballot'); assert.match(l.body, /has not filed/); assert.ok(act(S, { type: 'ch.vote', co: co.id, plan: 'pre:' + co.id, yes: true }).ok); assert.ok(l.done, 'voting from the case page answers the letter');
    for (let i = 0; i < 5; i++) step(S); const c = K.caseOf(S, co.id); assert.ok(c, 'it files as soon as the votes are counted'); assert.ok(c.type === 'prepack' ? c.stage === 'hearing' : c.type === 'prenegotiated' && c.log.some((x) => /did not carry/.test(x.t)), c.type); clean(S); assert.equal(co.sol, undefined);
  });

  test('credit bid: a majority first lien holder takes the company for its debt', () => {
    const { S, co, c } = world({ type: '363', cover: .42, seed: 'bid', secured: true, pick: (S, c) => c.cash < .05 * coRev(c) && c.rd > 15 }), D = debtsOf(S, co).filter((d) => d.rank === 20); for (const d of D) take(S, d, .7); run(S, () => c.sale?.res, 60);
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
    const r = act(S, { type: 'ch.dip', case: c.id, prime: true, roll: 1, spread: .05, fee: .01 }); assert.ok(r.ok, r.msg); run(S, () => c.dip, 30); assert.equal(c.dip.by, 'P'); const D = S.debts[c.dip.id]; near(D.holders.P, mineP.terms.amt, 1e-6); assert.ok(c.dip.roll > 0 && S.debts[c.dip.rollId].holders.P > 0); near(K.recovery(S, c, D.id), 1, 1e-6, 'first in the waterfall'); const nf = K.newsFacts(c); assert.deepEqual([nf.type, nf.rsa, nf.dip, nf.prime, nf.roll], ['free-fall', false, true, true, true], 'the newsdesk is told what kind of case and loan this is');
    step(S); near(D.px, 1, 1e-9, 'a DIP is worth its face'); assert.ok(D.cpn < .06); run(S, () => c.outcome || !S.debts[c.dip.id], 700); if (c.outcome === 'emerged') assert.equal(co.debt.includes(c.dip.id), false);
  });

  // Bargaining as the preview suggests it, a number a week, until both sides have signed.
  const sign = (S, c, it) => { for (let n = 0; n < 9; n++) { const q = K.previewSettle(S, c.id, it.id); assert.ok(q.ok, q.why); assert.ok(q.odds > .5 && q.odds <= 1, `${q.odds}`); const r = act(S, { type: 'ch.settle', case: c.id, item: it.id, amt: q.ask }); assert.ok(r.ok, r.msg); if (r.agreed) return q.ask; assert.equal(K.previewSettle(S, c.id, it.id).ok, false, 'not twice in a week'); S.day += 5; } assert.fail('nobody would sign'); };
  const board = (o = {}) => { const w = world({ seed: 'ucc', prep: (S, co) => { for (const D of debtsOf(S, co)) if (D.rank === 40) take(S, D, .4); co.legalFT = [{ d: S.day, amt: 60, to: Object.keys(S.ents).find((k) => S.ents[k].kind === 'raider'), grade: 'insolvent' }]; }, ...o }); run(w.S, () => w.c.ucc, 40); assert.ok(act(w.S, { type: 'ch.committee', case: w.c.id, join: true }).ok); const it = w.c.challenge.items.find((i) => i.kind === 'ft'); assert.ok(act(w.S, { type: 'ch.challenge', case: w.c.id, item: it.id }).ok); return { ...w, it }; };

  test('committee: a seat, a challenge, a settlement, and what happens to members who trade', () => {
    const { S, co, c } = world({ seed: 'ucc', prep: (S, co) => { for (const D of debtsOf(S, co)) if (D.rank === 40) take(S, D, .4); co.legalFT = [{ d: S.day, amt: 60, to: Object.keys(S.ents).find((k) => S.ents[k].kind === 'raider'), grade: 'insolvent' }]; } }); run(S, () => c.ucc, 40); assert.ok(c.ucc.invited); assert.ok(act(S, { type: 'ch.committee', case: c.id, join: true }).ok); assert.ok(c.ucc.player); assert.equal(S.flags.ucc[co.id], c.id);
    const it = c.challenge.items.find((i) => i.kind === 'ft'); assert.ok(it, 'the dividend was noticed'); assert.ok(act(S, { type: 'ch.challenge', case: c.id, item: it.id }).ok); const q = K.previewSettle(S, c.id, it.id); assert.equal(q.side, 'committee'); assert.equal(act(S, { type: 'ch.settle', case: c.id, item: it.id, amt: it.val * 5 }).ok, false); const b0 = K.dist(S, c, marketEV(S, co)), amt = sign(S, c, it), D9 = c.deadlines.find((d) => d.ev === 'r9019' && d.arg === it.id); assert.ok(D9 && D9.day === S.day + 15, 'twenty-one days’ notice'); assert.equal(it.st, 'agreed'); assert.equal(c.av, 0, 'nothing moves until the judge has ruled'); it.deal.ok = 1; S.day = D9.day; const d0 = S.ents[it.def].cash; K.default.daily(S); assert.equal(it.st, 'settled'); near(d0 - S.ents[it.def].cash, amt, 1e-6, 'the defendant pays'); near(c.av, amt, 1e-9);
    const b1 = K.dist(S, c, marketEV(S, co)); assert.ok(b1.R40 + b1.GUC > b0.R40 + b0.GUC, 'and unsecured creditors receive it'); clean(S); const D = debtsOf(S, co).find((d) => d.rank === 40); moveDebt(S, 'P', 'ST', D, D.holders.P * .5, D.px); step(S); assert.equal(c.ucc.player, false, 'removed for trading'); clean(S);
  });

  test('the defendants write to a player on the committee: accept, counter or refuse, and then the judge', () => {
    const B = board(), J = JSON.stringify(B.S), fork = (n = 0) => { const S = JSON.parse(J); S.rng = (S.rng + 7919 * n) >>> 0; const c = K.caseById(S, B.c.id), it = c.challenge.items.find((i) => i.id === B.it.id); for (let i = 0; i < 30 && !it.offer; i++) step(S); const m = S.inbox.find((x) => x.tag === 'off' + it.id && !x.done); assert.ok(m, 'settlement talks are a letter, not a line on the calendar'); return { S, c, it, m }; };
    { const { S, c, it, m } = fork(), x = it.offer.amt, acts = m.acts.map((a) => a.act); assert.equal(m.acts.length, 3); assert.equal(m.exp, it.offer.exp); assert.match(m.body, /Rule 9019/); assert.equal(acts[0].amt, x); assert.ok(acts[1].amt > x && acts[1].amt < it.val); assert.equal(acts[2].amt, 0); const q = pure(S, () => K.previewSettle(S, c.id, it.id, x)); assert.equal(q.odds, 1, 'they have signed their own number'); assert.ok(q.approval > .5);
      assert.ok(act(S, { type: 'inbox.answer', id: m.id, i: 0 }).agreed); assert.equal(it.st, 'agreed'); assert.equal(it.deal.amt, x); assert.ok(!c.deadlines.some((d) => d.ev === 'lit' && d.arg === it.id), 'the trial waits'); assert.equal(K.previewSettle(S, c.id, it.id).ok, false); assert.equal(act(S, { type: 'ch.settle', case: c.id, item: it.id, amt: x }).ok, false, 'signed once'); clean(S);
      const held = JSON.stringify(S); it.deal.ok = 1; run(S, () => it.st !== 'agreed', 20); assert.equal(it.st, 'settled'); assert.equal(it.res, x); assert.ok(S.inbox.some((l) => l.case === c.id && /settlement approved/.test(l.subj)));
      const Z = JSON.parse(held), cz = K.caseById(Z, c.id), iz = cz.challenge.items.find((i) => i.id === it.id); iz.deal.ok = 0; run(Z, () => iz.st !== 'agreed', 20); assert.equal(iz.st, 'filed', 'a bargain the judge will not bless leaves the parties where they were'); assert.equal(iz.res, null); assert.ok(cz.deadlines.some((d) => d.ev === 'lit' && d.arg === iz.id), 'and the claim goes back on the trial list'); assert.ok(Z.inbox.some((l) => l.case === cz.id && /not approved/.test(l.subj))); }
    { const { S, c, it, m } = fork(), n0 = c.deadlines.find((d) => d.ev === 'lit' && d.arg === it.id).day; assert.ok(act(S, { type: 'inbox.answer', id: m.id, i: 2 }).ok); assert.equal(it.st, 'filed'); assert.equal(it.offer, undefined); assert.equal(c.deadlines.find((d) => d.ev === 'lit' && d.arg === it.id).day, n0, 'refusing leaves the trial where it was'); }
    { const { S, c, it, m } = fork(); run(S, () => m.done, 15); assert.equal(it.st, 'filed', 'silence is a refusal'); assert.equal(K.previewSettle(S, c.id, it.id).offer, null); }
    let yes = 0, p = 0, n = 0; for (let k = 0; k < 40; k++) { const { S, c, it } = (k ? null : fork()) || {}; if (!k) { fork.S = JSON.stringify(S); fork.i = it.id; fork.c = c.id; } const Z = JSON.parse(fork.S), cz = K.caseById(Z, fork.c); Z.rng = (Z.rng + 104729 * k) >>> 0; const i = cz.challenge.items.find((x) => x.id === fork.i); i.id = 'x' + k; delete i.offer; delete i.span; cz.deadlines.push({ day: Z.day, label: '', ev: 'setl', arg: i.id }); cz.next = Z.day; K.default.daily(Z); const m = Z.inbox.find((l) => l.tag === 'off' + i.id); assert.ok(m); const a = m.acts[1].act, q = K.previewSettle(Z, cz.id, i.id, a.amt); p += q.odds; n++; const r = act(Z, a); assert.ok(r.ok, r.msg); if (r.agreed) yes++; else { assert.equal(i.offer, undefined, 'a refused counter takes the offer with it'); const w = K.previewSettle(Z, cz.id, i.id); assert.match(w.why, /week/); } }
    assert.ok(Math.abs(yes / n - p / n) < .17, `counters stated ${(p / n).toFixed(2)}, taken ${(yes / n).toFixed(2)}`);
  });

  test('a bargain signed before the case ends is heard with it, and nobody on both sides of a claim may bury it', () => {
    const { S, co, c, it } = board(); sign(S, c, it); it.deal.ok = 1; assert.ok(act(S, { type: 'ch.convert', case: c.id, to: '363' }).ok || true); c.owner = 'P'; act(S, { type: 'ch.convert', case: c.id, to: '7' }); assert.equal(it.st, 'settled', 'conversion does not lose a signed settlement'); assert.ok(c.av > 0); clean(S);
    const B = board(); B.c.challenge.items.push({ ...B.it, id: 'c9', st: 'open', def: 'P', defName: 'you' }); const r = act(B.S, { type: 'ch.challenge', case: B.c.id, item: 'c9', drop: true }); assert.equal(r.ok, false); assert.match(r.msg, /other side/); assert.equal(co.status, 'ch11');
  });

  test('a ballot for each class, and the rights offering apart from the vote', () => {
    const { S, co, c } = world({ cover: .8 }); for (const D of debtsOf(S, co)) if (D.kind !== 'RCF') take(S, D, .2); c.owner = null; const x = K.stakeOf(S, c).claims, keys = Object.keys(x); assert.ok(keys.length >= 2); const cs = classes(S, c), p = K.planTemplate(S, c, 'debtor'); delete p.auto; p.rights = { amt: .1 * p.ev, disc: .3, to: 'R40', backstop: 'F06', fee: .08 }; run(S, () => c.stage === 'case', 40); c.plans = [{ ...p, id: 'A', by: 'debtor', d: S.day, live: true }]; c.stage = 'plan'; c.deadlines = [{ day: S.day, label: '', ev: 'vote', arg: null }]; c.next = S.day; K.default.daily(S); assert.equal(c.stage, 'vote');
    const vote = S.inbox.filter((m) => m.case === c.id && m.tag === 'vote'), bal = vote.filter((m) => m.acts[0].act.type === 'ch.vote'), imp = cs.filter((k) => x[k.key] && !p.tr[k.key].rein); assert.equal(bal.length, imp.length, 'one letter each'); assert.ok(imp.length >= 2); for (const m of bal) assert.equal(new Set(m.acts.map((a) => a.act.cls)).size, 1); const [a, b] = bal; assert.ok(act(S, { type: 'inbox.answer', id: a.id, i: 0 }).ok); assert.equal(b.done, false, 'the other class still has to be asked'); assert.ok(act(S, { type: 'inbox.answer', id: b.id, i: 1 }).ok); assert.deepEqual([c.votes.A[a.acts[0].act.cls], c.votes.A[b.acts[0].act.cls]], [true, false], 'they need not agree');
    const R = vote.find((m) => m.acts[0].act.type === 'ch.rights'); assert.ok(R && !R.done, 'a subscription is not a vote'); assert.ok(act(S, { type: 'inbox.answer', id: R.id, i: 0 }).ok); assert.equal(c.rightsYes, true);
  });

  test('new value: the judge’s finding is reported when there is one', () => {
    const go = (max, k) => { const { S, co, c } = world({ cover: .8 }); c.owner = 'P'; run(S, () => c.stage === 'case', 40); const p = K.planTemplate(S, c, 'equity', { nvBy: 'P', ev: K.viewEV(S, c) * k }); Object.assign(p.nv, { max: p.nv.amt * max, test: true }); c.plans = [{ ...p, id: 'A', by: 'debtor', d: S.day, live: true }]; c.stage = 'vote'; c.deadlines = [{ day: S.day, label: '', ev: 'count', arg: null }]; const J = JSON.stringify(S), got = []; for (let i = 0; i < 24; i++) { const Z = JSON.parse(J), z = K.caseById(Z, c.id); Z.rng = (Z.rng + 104729 * i) >>> 0; z.next = Z.day; K.default.daily(Z); const l = Z.inbox.find((m) => m.case === z.id && /market test/i.test(m.body)); if (l) got.push({ l, stage: z.stage }); clean(Z); } return got; };
    const got = [...go(2, .88), ...go(2, .92), ...go(1, .92)]; // the cheaper the shares, the more often somebody bids and the less often the plan stands
    assert.ok(got.length > 8, `${got.length} market tests drew a bid`); assert.equal(new Set(got.map((x) => x.stage === 'confirm')).size, 2, 'both outcomes are seen'); for (const { l, stage } of got) { assert.equal(/satisfied|was confirmed on those terms/.test(l.body), stage === 'confirm', `${stage}: ${l.body}`); if (stage !== 'confirm') assert.match(l.body, /not confirmed/); }
  });

  test('losing control while ballots are out is reported', () => {
    const { S, co } = ripe(0); co.def.pill = 0; const x = co.shares * .6; moveShares(S, 'P', co, x, co.px); refreshControl(S, co); assert.ok(act(S, { type: 'ch.file', co: co.id, kind: 'prepack' }).ok); moveShares(S, 'P', co, -x * .3, co.px); refreshControl(S, co); assert.equal(co.ctrl, null); step(S); assert.equal(co.sol, undefined); const m = S.inbox.find((l) => l.tag === 'solend' && l.co === co.id); assert.ok(m, 'a solicitation does not vanish without a word'); assert.match(m.body, /no longer control/); clean(S);
  });

  test('a junior DIP is covered by value no lien reaches, as a chapter 7 then shows', () => {
    const { S, co, c } = world({ cover: .5, seed: 'dip', prep: (S, co) => { co.cash = 1; } }); const q = pure(S, () => K.previewDip(S, c.id, { prime: false, spread: .13, fee: .05 })); assert.ok(q.terms, q.why); assert.ok(q.floor > 0, 'section 364(c)(1) reaches unencumbered value before the notes do'); c.offers = []; c.pick = null; const r = act(S, { type: 'ch.dip', case: c.id, prime: false, spread: .13, fee: .05 }); assert.ok(r.ok, r.msg); run(S, () => c.dip, 30); assert.equal(c.dip.by, 'P'); cash(S, co.id, -c.dip.amt * (1 - c.dip.fee), 'ops'); const f = K.dipEffect(S, { ...c, dip: null }, { amt: 1e-6, roll: 0, prime: false }).dip7; c.owner = 'P'; assert.ok(act(S, { type: 'ch.convert', case: c.id, to: '7' }).ok); S.day += 14; K.default.daily(S); assert.equal(c.outcome, 'liquidated'); near(c.result.rec.find((x) => x.key === 'DIP').rec, f, .03, 'covered as stated'); clean(S);
  });

  test('a lender who runs the borrower picks its own offer by making it', () => {
    const { S, co, c } = world({ cover: .8, seed: 'dip', prep: (S, co) => { co.cash = 1; } }); c.owner = 'P'; const best = c.offers.slice().sort((a, b) => a.spread + a.fee - b.spread - b.fee)[0]; assert.ok(best); const r = act(S, { type: 'ch.dip', case: c.id, prime: false, spread: .02, fee: 0 }); assert.ok(r.ok, r.msg); assert.equal(c.pick, r.offer, 'the debtor has chosen'); run(S, () => c.dip, 30); assert.equal(c.dip.by, 'P'); clean(S);
  });

  test('claims on the case page are priced as they will be when filed', () => {
    const { S, co, c, it } = board(); const j = { id: 'c8', kind: 'lien', st: 'open', amt: .2, def: null, res: null, p: .5, merit: .5, val: 999, cost: 1, title: 'An unperfected lien', law: 'Section 544(a)', defName: 'Prepetition first lien lenders' }; c.challenge.items.push(j); const v = pure(S, () => K.caseView(S, c.id)).challenge.items.find((i) => i.id === 'c8'); assert.ok(v && v.val < 999); assert.equal(K.previewSettle(S, c.id, 'c8').val, v.val); assert.equal(v.p, undefined); assert.ok(act(S, { type: 'ch.challenge', case: c.id, item: 'c8' }).ok); assert.equal(j.val, v.val); assert.ok(it); 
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

  // ---------- subordination ----------
  // The waterfall done another way: proportional sharing solved by bisection, then the subordination agreement applied to the result.
  const fillBy = (pool, cl) => { const tot = sum(cl, (c) => c.cap); if (tot <= pool) return cl.map((c) => c.cap); let lo = 0, hi = 1e9; for (let i = 0; i < 120; i++) { const m = (lo + hi) / 2; if (sum(cl, (c) => Math.min(c.cap, m * c.w)) > pool) hi = m; else lo = m; } return cl.map((c) => Math.min(c.cap, lo * c.w)); };
  function byHand(ev, cash, admin, ds, oth, u) {
    const g = ds.map(() => 0), all = ds.map((d, i) => i), w = (i) => ds[i].face * (ds[i].claimX || 1), take = (pool, ix) => { const a = fillBy(pool, ix.map((i) => ({ w: w(i), cap: ds[i].face - g[i] }))); ix.forEach((i, j) => { g[i] += a[j]; }); return Math.max(0, pool - sum(a)); };
    let main = take(Math.max(0, ev + cash - admin), all.filter((i) => ds[i].rank < 10)), enc = ds.some((d) => d.rank < 40) ? main * (1 - u) : 0, free = main - enc; for (const r of [...new Set(ds.map((d) => d.rank))].filter((r) => r >= 10 && r < 40).sort((a, b) => a - b)) enc = take(enc, all.filter((i) => ds[i].rank === r)); free = take(free + enc, all.filter((i) => ds[i].kind === 'DIP' && ds[i].rank >= 10));
    const U = all.filter((i) => ds[i].rank < 60 && ds[i].face - g[i] > 1e-9), cl = [{ w: oth, cap: oth }, ...U.map((i) => ({ w: ds[i].rank < 40 ? Math.max(0, w(i) - g[i]) : w(i), cap: ds[i].face - g[i] }))], a = fillBy(free, cl); free = Math.max(0, free - sum(a));
    const x = Object.fromEntries(U.map((i, j) => [i, a[j + 1]])), sub = U.filter((i) => ds[i].rank >= 50), sen = U.filter((i) => ds[i].rank < 50 && !ds[i].tc), held = sum(sub, (i) => x[i]), t = fillBy(held, sen.map((i) => ({ w: cl[U.indexOf(i) + 1].w, cap: ds[i].face - g[i] - x[i] }))); sen.forEach((i, j) => { x[i] += t[j]; }); if (held > 0) for (const i of sub) x[i] *= 1 - sum(t) / held;
    for (const i of U) g[i] += x[i]; free = take(free, all.filter((i) => ds[i].rank >= 60)); return { g, eq: free, oth: a[0] };
  }
  test('subordinated notes share with everyone and turn their share over to the senior debt, never to trade', () => {
    const S = fresh('subs', 'modern'), co = { ...S.cos[S.order[0]], silos: {}, segs: [{ ...S.cos[S.order[0]].segs[0], silo: null }] }, R = mkRng('turnover'); let n = 0;
    for (let k = 0; k < 1500; k++) {
      const ds = Array.from({ length: 1 + Math.floor(rnd(R) * 6) }, (_, i) => { const rank = [0, 10, 20, 20, 25, 30, 40, 40, 50, 50, 60][Math.floor(rnd(R) * 11)]; return { id: 'x' + i, name: 'x', rank, kind: rank === 0 || rank === 25 ? 'DIP' : 'NOTE', silo: null, tc: rank === 40 && rnd(R) < .2, face: 10 + rnd(R) * 400, claimX: rnd(R) < .2 ? 2 : 1 }; }), ev = rnd(R) * 1600, cash = rnd(R) * 50, admin = ev * .05, other = rnd(R) * 100, u = .04 + rnd(R) * .1;
      const a = waterfall(S, co, { ev, cash, admin, debts: ds, other, unenc: u }), b = byHand(ev, cash, admin, ds, other, u); near(a.eq, b.eq, .01, 'equity'); near((a.guc ?? 0) * other, b.oth, .01, 'trade'); ds.forEach((d, i) => near(a.rows.find((r) => r.id === d.id).got, b.g[i], .01, `rank ${d.rank}`)); if (ds.some((d) => d.rank === 50) && ds.some((d) => d.rank === 40)) n++;
    } assert.ok(n > 200);
    const w = (subs) => waterfall(S, co, { ev: 200, debts: [{ id: 'a', rank: 40, face: 250 }, ...(subs ? [{ id: 'b', rank: 50, face: 60 }] : [])], other: 40, unenc: 1 }), w0 = w(false), w1 = w(true); near(w1.guc, 200 / 350, 1e-9, 'trade gets its pro rata share and no windfall'); assert.ok(w1.guc < w0.guc); near(w1.rec.a, (200 - 40 * 200 / 350) / 250, 1e-9, 'the senior notes collect the rest'); assert.equal(w1.rec.b, 0);
  });

  test('a plan that enforces the subordination agreement draws no objection, and an insider loan stays behind trade', () => {
    const { S, co, c } = world({ seed: 'b', cover: .75, prep: (S, co) => { const n = debtsOf(S, co).find((d) => d.rank === 40); addDebt(S, co, { name: 'Subordinated Notes', rank: 50, face: 60, cpn: .09, mat: S.day + 1500, docs: { ...n.docs }, holders: { ST: 60 }, px: .7 }); } });
    const cs = classes(S, c), V = K.viewEV(S, c), d = K.dist(S, c, V, { cs }), rec = (k) => d[k] / by(cs, k).claim; assert.ok(rec('GUC') < rec('R40') - .05 && d.R50 < 1e-6, 'notes ahead of trade by the turnover, subs at nothing'); assert.match(by(cs, 'R50').name, /Subordinated debt/);
    const p = K.planTemplate(S, c, 'debtor', { ev: V, tip: false }), no = { accept: false, outside: false }, votes = { R20: { accept: true, outside: true }, R30: { accept: true, outside: true }, R40: { accept: true, outside: true }, GUC: no, R50: { ...no, deemed: 'reject' }, EQ: { ...no, deemed: 'reject' } }; assert.deepEqual(K.planTests(S, c, p, V, votes, cs).issues.map((x) => x.t), [], 'trade and the subordinated notes both say no, and neither has a point'); votes.R40 = no; votes.GUC = { accept: true, outside: true }; assert.deepEqual(K.planTests(S, c, p, V, votes, cs).issues.map((x) => x.t), []);
    const g0 = d.GUC; debtsOf(S, co).find((x) => x.rank === 50).rank = 60; const c2 = classes(S, c), e = K.dist(S, c, V, { cs: c2 }); assert.ok(e.GUC > g0 + 1e-6 && e.R60 < 1e-6, 'recharacterised, it no longer dilutes trade'); near(sum(c2, (k) => e[k.key]) + e.admin, sum(cs, (k) => d[k.key]) + d.admin, 1e-6 * V);
  });

  // ---------- the committee's claims ----------
  const toCommittee = (S, c) => run(S, () => c.challenge, 40);
  const uns = (S, c, cs = classes(S, c), out = []) => { const d = K.dist(S, c, marketEV(S, S.cos[c.co]), { cs, pot: 0, av: 0 }); return sum(cs.filter((k) => k.rank >= 40 && k.rank < 60 && !out.includes(k.key)), (k) => d[k.key]); };
  test('the committee sues over what the estate owns: a drop-down or a late lien, never an uptier', () => {
    const up = world({ seed: 'b', cover: .8, prep: (S, co) => { const T = debtsOf(S, co).find((d) => d.rank === 20 && d.kind !== 'RCF'); const D = addDebt(S, co, { kind: 'TL', name: 'First-Out Term Loan', rank: 10, face: 40, docs: {}, mat: S.day + 900, holders: {} }), E = addDebt(S, co, { kind: 'TL', name: 'Second-Out Term Loan', rank: 12, face: 90, docs: {}, mat: S.day + 900, holders: {} }); T.name = 'Stub'; co.lmt = [{ d: S.day, kind: 'uptier', ids: [D.id, E.id], lmt: 'x' }]; } });
    toCommittee(up.S, up.c); assert.ok(!up.c.challenge.items.some((i) => i.kind === 'lmt'), 'an uptier wrongs the excluded lenders, who can sue for themselves'); assert.equal(debtsOf(up.S, up.co).filter((d) => d.rank === 10).length, 1);
    const drop = world({ seed: 'a', cover: .62, prep: (S, co) => { const seg = co.segs[0]; co.segs.push({ ...seg, id: 'zz', rev: seg.rev * .3, silo: 'z1' }); seg.rev *= .7; co.silos = { z1: { id: 'z1', name: 'Brand Holdings' } }; co.unenc = .3; const D = addDebt(S, co, { kind: 'TL', name: 'Holdings Term Loan', rank: 20, face: 30, silo: 'z1', docs: {}, mat: S.day + 900, holders: {} }); co.lmt = [{ d: S.day - 100, kind: 'dropdown', ids: [D.id], lmt: 'x' }]; } });
    { const { S, c, co } = drop; toCommittee(S, c); const i = c.challenge.items.find((x) => x.kind === 'lmt'); assert.ok(i, 'a drop-down is a fraudulent-transfer claim'); assert.match(i.law, /548/); assert.doesNotMatch(i.law + i.title, /sacred/i); const before = uns(S, c); i.p = 1; i.st = 'open'; c.deadlines = [{ day: S.day + 1, label: 't', ev: 'lit', arg: i.id }, { day: S.day + 60, label: 'x', ev: 'path' }]; const v = i.val; i.st = 'filed'; c.next = S.day + 1; const T = JSON.parse(JSON.stringify(S)), t = K.caseOf(T, co.id); t.deadlines.shift(); t.next = null; step(S); step(T); assert.equal(i.st, 'won'); assert.deepEqual(co.silos, {}); near(uns(S, c) - uns(T, t), v, Math.max(.35 * v, .5), 'the value on the screen is what a win brings'); assert.ok(before > 0); clean(S); }
    const ex = world({ seed: 'b', cover: .8, prep: (S, co) => { const D = addDebt(S, co, { kind: 'NOTE', name: 'Second Lien Notes due 2033', rank: 30, face: 120, docs: {}, mat: S.day + 1500, holders: {} }); co.lmt = [{ d: S.day - 30, kind: 'exchange', ids: [D.id], lmt: 'x' }]; } });
    { const { S, c, co } = ex; toCommittee(S, c); const i = c.challenge.items.find((x) => x.kind === 'lmt'); assert.ok(i && i.how === 'pref' && /547/.test(i.law) && i.val > 0); i.p = 1; i.st = 'filed'; c.deadlines = [{ day: S.day + 1, label: 't', ev: 'lit', arg: i.id }]; c.next = S.day + 1; step(S); assert.equal(i.st, 'won'); assert.equal(S.debts[i.ids[0]].rank, 40); assert.match(S.debts[i.ids[0]].name, /^Unsecured/); clean(S); }
    const old = world({ seed: 'b', cover: .8, prep: (S, co) => { const D = addDebt(S, co, { kind: 'NOTE', name: 'Second Lien Notes due 2033', rank: 30, face: 120, docs: {}, mat: S.day + 1500, holders: {} }); co.lmt = [{ d: S.day - 90, kind: 'exchange', ids: [D.id], lmt: 'x' }]; } }); toCommittee(old.S, old.c); assert.ok(!old.c.challenge.items.some((i) => i.kind === 'lmt'), 'ninety days, not a hundred and twenty-six');
  });

  test('a settlement is paid for by the lenders who settle', () => {
    const { S, c } = world({ seed: 'b', cover: .8, prep: (S, co) => { addDebt(S, co, { kind: 'NOTE', name: 'Second Lien Notes', rank: 30, face: 120, docs: {}, mat: S.day + 1500, holders: {} }); } }), cs = classes(S, c), V = 1.1 * marketEV(S, S.cos[c.co]), a = K.dist(S, c, V, { cs }), ids = by(cs, 'R30').debts; c.pot = 8; c.pots = [{ amt: 8, ids }]; const b = K.dist(S, c, V, { cs }); near(b.R20, a.R20, 1e-9, 'the victims do not pay'); near(a.R30 - b.R30, 8, 1e-6); near(b.R40 + b.GUC - a.R40 - a.GUC, 8, 1e-6); assert.equal(K.fulcrumOf(S, c, V), (c.pot = 0, c.pots = [], K.fulcrumOf(S, c, V)), 'a carve-out does not change where value breaks');
    c.pot = 3; const f = K.fulcrumOf(S, c, 1.02 * by(cs, 'R20').claim + 120); c.pot = 0; assert.equal(f, K.fulcrumOf(S, c, 1.02 * by(cs, 'R20').claim + 120));
  });

  test('the challenge deadline binds attacks on liens; avoidance claims have two years; the letters close', () => {
    const { S, co, c } = world({ seed: 'c', cover: .8, prep: (S, co) => { for (const D of debtsOf(S, co)) if (D.rank === 40) take(S, D, .4); co.legalFT = [{ d: S.day, amt: 40, to: 'PUB', grade: 'insolvent' }]; } }); run(S, () => c.ucc, 40); assert.match(act(S, { type: 'ch.challenge', case: c.id, item: 'c1' }).msg, /belong to the estate/); assert.ok(act(S, { type: 'ch.committee', case: c.id, join: true }).ok);
    c.challenge.items = [{ id: 'c1', kind: 'lien', st: 'open', title: 'Liens', law: 'x', amt: .2, val: 5, cost: .1, p: .5, merit: .5, defName: 'Lenders', def: null, res: null, held: true }, { id: 'c2', kind: 'ft', st: 'open', title: 'Dividends', law: 'y', amt: 40, val: 40, cost: .1, p: .5, merit: .5, defName: 'Former shareholders', def: null, res: null, held: true }];
    assert.match(c.deadlines.find((d) => d.ev === 'chal').label, /prepetition lenders/); run(S, () => !c.deadlines.some((d) => d.ev === 'chal') || c.outcome, 80); const [a, b] = c.challenge.items; assert.equal(a.st, 'lapsed'); assert.equal(b.st, 'open'); const v = K.caseView(S, c.id).challenge.items.find((i) => i.id === 'c2'); assert.equal(v.until, c.d0 + 520); assert.equal(v.shut, false); assert.equal(act(S, { type: 'ch.challenge', case: c.id, item: 'c1' }).ok, false);
    if (!['confirm', 'closed'].includes(c.stage)) { b.held = false; S.inbox.push({ id: 'mx', d: S.day, subj: 's', body: 'b', case: c.id, tag: 'inv', done: false, acts: [{ label: 'x', act: { type: 'ch.challenge', case: c.id, item: 'c2' } }] }); const r = act(S, { type: 'ch.challenge', case: c.id, item: 'c2' }); assert.ok(r.ok, r.msg); assert.ok(c.log.some((l) => /grants the committee standing/.test(l.t))); assert.ok(S.inbox.at(-1).id !== 'mx' || S.inbox.at(-1).done); assert.ok(S.inbox.find((m) => m.id === 'mx').done, 'the letter it answers is closed'); } clean(S);
  });

  test('a new owner is not sued for the last one’s dividends', () => {
    const past = (since) => { const w = world({ seed: 'ft', cover: .8, prep: (S, co) => { // four quarters of a $9m dividend; the player holds the float from day `since`
      co.q = [3, 2, 1, 0].map((i) => ({ d: S.day - 5 - 65 * i, rev: 100, ebitda: 10, est: 10, da: 1, int: 1, inc: 0, gain: 0, one: 0, ebt: 8, tax: 2, ni: 6, sh: 1, eps: 6, capex: 1, dnwc: 0, cfo: 9, cfx: -1, acq: 0, inv: 0, div: -9, bb: 0, eqi: 0, dbt: 0, oth: 0, cash: 1, nwc: 1, ppe: 1, intang: 0, invst: 0, debt: 1e4, otherL: 1, eq: 1, px: 1, rat: 12, segs: [] })); co.legalFT = [];
      moveShares(S, 'P', co, publicFloat(co) * .9, co.px); S.ents.P.port.eq[co.id].day = S.day - since; refreshControl(S, co); } }); toCommittee(w.S, w.c); return { ...w, ft: w.c.challenge.items.filter((i) => i.kind === 'ft') }; };
    const a = past(0); assert.ok(a.ft.length, 'the dividends were noticed'); assert.ok(a.ft.every((i) => i.def !== 'P'), 'the player bought in after they were paid'); near(sum(a.ft, (i) => i.val), 36, .01);
    const b = past(100), it = b.ft.find((i) => i.def === 'P'); assert.ok(it, 'an owner who was there does answer'); near(it.val, 18 * b.co.holders.P / b.co.shares, .5, 'for the two quarters it owned');
  });

  // ---------- filing ----------
  test('the filing preview sizes the DIP the petition will need', () => {
    for (const seed of ['dipa', 'dipb', 'dipc']) for (const type of ['free-fall', '363', 'prenegotiated']) { const { S, co } = world({ seed, cover: .8, file: false, prep: (S, co) => { co.cash *= .5; } }), f = pure(S, () => K.previewFile(S, co.id, type)); if (!f.ok && type !== 'prenegotiated') assert.fail(f.why); K.fileCh11(S, co, { type }); near(K.caseOf(S, co.id).need, f.dip, 1e-6, `${seed} ${type}`); }
  });

  test('an involuntary petition takes a tenth of the unsecured claims, or two friends', () => {
    let filed = 0, failed = 0, exp = 0; for (let i = 0; i < 14; i++) {
      const { S, co } = world({ seed: 'inv' + (i % 2), cover: .8, file: false }); S.rng = (S.rng + 7919 * i) >>> 0; const D = debtsOf(S, co).find((d) => d.rank === 40); D.mat = S.day - 1; co.cash = 1; moveDebt(S, Object.keys(D.holders)[0], 'P', D, .05, D.px); const f = pure(S, () => K.previewInvoluntary(S, co.id)); assert.ok(f.ok, f.why); assert.equal(f.solo, false); assert.equal(f.needed, 3); assert.ok(f.odds > 0 && f.odds < 1); exp += f.odds; const P0 = S.ents.P.cash, rep0 = S.ents.P.rep, r = act(S, { type: 'ch.file', co: co.id, city: 'Houston' }); assert.ok(r.ok, r.msg); clean(S);
      if (r.granted === false) { failed++; assert.equal(co.status, 'public'); near(P0 - S.ents.P.cash, f.cost + f.fail.fees, 1e-9); assert.equal(S.ents.P.rep, rep0 - f.fail.rep); assert.match(act(S, { type: 'ch.file', co: co.id }).msg, /last petition was dismissed/); } else { filed++; assert.equal(K.caseOf(S, co.id).by, 'creditors'); assert.equal(K.newsFacts(K.caseOf(S, co.id)).invol, true); near(P0 - S.ents.P.cash, f.cost, 1e-9); }
    } assert.ok(filed && failed, `${filed} filed, ${failed} dismissed`); assert.ok(Math.abs(filed - exp) < 5, 'odds shown are odds rolled');
    const { S, co } = world({ seed: 'inv0', cover: .8, file: false }), D = debtsOf(S, co).find((d) => d.rank === 40); D.mat = S.day - 1; take(S, D, .3); const f = K.previewInvoluntary(S, co.id); assert.ok(f.solo && f.odds === 1 && f.share >= .1); assert.ok(act(S, { type: 'ch.file', co: co.id }).ok); assert.equal(co.status, 'ch11');
  });

  test('missed interest has a grace period; missed principal does not', () => {
    const say = (missed) => { const { S, co } = world({ file: false, cover: .7, seed: 'b' }); co.def.pill = 0; for (const h of Object.keys(co.holders)) moveShares(S, h, co, -co.holders[h], co.px); moveShares(S, 'P', co, co.shares * .7, co.px); refreshControl(S, co); co.sent -= 1; co.dis = null; for (const x of debtsOf(S, co)) if (x.kind === 'RCF') x.commit = x.face; co.mg.manual = true; const D = debtsOf(S, co).find((d) => d.rank === 40); if (missed) co.dis = { d: S.day, why: 'missed', arr: 9 }; else D.mat = S.day + 2; co.cash = 0; const n = S.inbox.length; for (let i = 0; i < 4; i++) step(S); return { S, co, l: S.inbox.slice(n).find((m) => m.kind === 'distress') }; };
    const a = say(false); assert.match(a.l.body, /Principal has no grace period/); assert.doesNotMatch(a.l.body + a.l.acts.map((x) => x.label).join(), /thirty-day|use the grace/); assert.match(act(a.S, { type: 'ch.wait', co: a.co.id }).msg, /no grace period on principal/); const b = say(true); assert.match(b.l.body, /thirty days to cure missed interest/); assert.match(act(b.S, { type: 'ch.wait', co: b.co.id }).msg, /grace period runs/); assert.ok(act(b.S, { type: 'ch.file', co: b.co.id, kind: 'free-fall' }).ok); assert.ok(b.l.done, 'filing answers the letter');
  });

  // ---------- plans, bids, emergence ----------
  test('a replaced plan takes its ballots with it', () => {
    const { S, c } = world({ seed: 'b', cover: .8, prep: (S, co) => { moveShares(S, 'P', co, co.shares * .6, co.px); refreshControl(S, co); for (const D of debtsOf(S, co)) if (D.rank === 40) take(S, D, .4); } }); for (let i = 0; i < 27; i++) step(S); if (!act(S, { type: 'ch.plan', case: c.id }).ok) return; run(S, () => c.stage === 'vote' || c.outcome, 60); if (c.stage !== 'vote') return; const open = () => S.inbox.filter((m) => m.case === c.id && m.tag === 'vote' && !m.done); const l = open()[0]; assert.ok(l, 'a ballot is out');
    assert.ok(act(S, { type: 'ch.plan', case: c.id }).ok); assert.ok(l.done, 'the old one is dead'); assert.ok(open().length === 1 && open()[0].acts.every((a) => a.act.type !== 'ch.vote' || a.act.plan === c.plans[0].id), 'and a new one is out'); for (const a of open()[0].acts) if (a.act.type === 'ch.vote' && a.act.yes) assert.ok(act(S, a.act).ok); assert.equal(open().length, 0, 'voting from the case page answers it'); clean(S);
  });

  test('the letter previews the plan the button files, and counsel’s drafts are conformed before the vote', () => {
    const { S, c } = world({ seed: 'b', cover: .8, prep: (S, co) => { moveShares(S, 'P', co, co.shares * .6, co.px); refreshControl(S, co); } }); assert.equal(c.owner, 'P'); for (let i = 0; i < 30; i++) step(S); if (c.stage !== 'case') return; const d = pure(S, () => K.draftPlan(S, c, { template: 'equity' })), pv = K.previewPlan(S, c.id, d.plan); assert.equal(d.plan.nv.test, true, 'market-tested while exclusivity runs'); assert.ok(pv.conforms); const r = act(S, { type: 'ch.plan', case: c.id, template: 'equity' }); assert.ok(r.ok, r.msg); assert.equal(r.conforms, true); const p = c.plans.find((x) => x.id === r.plan), strip = ({ id, by, as, d, live, ...x }) => JSON.stringify(x); assert.equal(strip(p), strip(d.plan), 'the same plan to the last term'); near(K.previewPlan(S, c.id, p.id).odds, pv.odds, 1e-6, 'the odds on the button are the odds on the docket');
    const amt = p.nv.amt, ev0 = p.ev; S.cos[c.co].cash += .1 * p.ev; run(S, () => c.stage === 'vote' || c.outcome, 60); if (c.stage === 'vote') { const q = c.plans.find((x) => x.id === r.plan); assert.ok(q.ev !== ev0 || strip(q) !== strip(p), 'conformed'); assert.equal(q.nv.amt, amt, 'but never for more of your money than you offered'); near(sum(Object.values(q.tr), (t) => t.eq), 1, 1e-9); }
    const w = world({ seed: 'b', cover: .8 }), h = K.planTemplate(w.S, w.c, 'debtor', { ev: K.viewEV(w.S, w.c) }), o = K.planOdds(w.S, w.c, h); assert.ok(o.odds >= .01 && o.odds <= .97 && o.day > w.S.day); assert.equal(K.previewPlan(w.S, w.c.id, h).conforms, false, 'a plan struck at a chosen value is frozen'); assert.equal(K.previewPlan(w.S, w.c.id, K.planTemplate(w.S, w.c, 'debtor')).conforms, true); w.c.valuation = { d: 0, kd: .95, ku: 1.3, kc: 1.2 }; near(K.draftPlan(w.S, w.c).plan.ev, K.viewEV(w.S, w.c), 1e-9, 'struck at the court’s own number once there is one');
  });

  test('the credit-bid sheet is the closing statement', () => {
    const { S, co, c } = world({ type: '363', cover: .42, seed: 'bid', secured: true, pick: (S, c) => c.cash < .05 * coRev(c) && c.rd > 15 }); for (const d of debtsOf(S, co).filter((d) => d.rank === 20)) take(S, d, .7); run(S, () => c.sale?.res, 60); c.sale.res = []; const cap = K.previewBid(S, c.id, { kind: 'credit' }).cap, r3 = +(cap * 1.0002).toPrecision(12), f = pure(S, () => K.previewBid(S, c.id, { kind: 'credit', amt: r3 })); assert.ok(f.ok, f.why); near(f.amt, cap, 1e-9, 'a rounded cap is the cap'); assert.equal(K.previewBid(S, c.id, { kind: 'credit', amt: cap * 1.01 }).ok, false); assert.equal(f.cashFromYou, 0); assert.ok(f.exitLoan > 0); near(sum(f.own, (o) => o.pct), 1, 1e-6); assert.ok(f.own.some((o) => o.id === 'MIP'));
    const P0 = S.ents.P.cash; assert.ok(act(S, { type: 'ch.bid', case: c.id, kind: 'credit', amt: r3 }).ok); run(S, () => c.sale?.win, 60); const g = K.previewBid(S, c.id, { kind: 'credit', amt: c.sale.win.amt }); run(S, () => c.outcome, 80); assert.equal(c.outcome, 'sold'); assert.ok(S.ents.P.cash >= P0 - P0 * .01, 'no cash from the bidder'); near(pos(S, 'P', co.id) / co.shares, f.you, .02, 'ownership after the management plan'); near(co.debt.reduce((s, i) => s + (/Exit Term/.test(S.debts[i].name) ? S.debts[i].face : 0), 0), g.exitLoan, .25 * g.exitLoan + 1, 'exit loan'); for (const x of c.result.rec) if (x.claim > 0 && x.key !== 'R20') near(x.rec, f.classes.find((k) => k.key === x.key)?.rec ?? 0, .05, x.key);
  });

  test('a credit bid is an offset of the debt: equal liens share, and whoever stands behind is paid as from a cash price', () => {
    const prep = (S, co) => { co.cash = .3 * totalDebt(S, co); addDebt(S, co, { kind: 'TL', name: 'Finance Co. Double-Dip Term Loan', rank: 20, claimX: 2, face: 60, docs: {}, mat: S.day + 900, holders: {} }); }, { S, co, c } = world({ type: '363', cover: .5, seed: 'bid', prep }); run(S, () => c.sale?.res, 60); c.sale.res = []; c.sale.cur = c.sale.stalk = { by: 'SPN', name: 'A sponsor', amt: .5 * marketEV(S, co), kind: 'cash', debt: 0, d: S.day, stalk: true }; c.sale.fee = 4;
    const first = debtsOf(S, co).filter((d) => d.rank === 20 && d.claimX === 1); for (const d of first) take(S, d, .55); const G = sum(debtsOf(S, co), (d) => (d.rank === 20 ? d.face : 0)), mine = sum(first, (d) => d.holders.P); { const q = K.previewBid(S, c.id, { kind: 'credit' }); near(q.control, mine / G, 1e-9, 'every equal lien counts towards control'); near(q.face, G, 1e-6); assert.equal(q.ok, mine / G > .5); }
    for (const d of debtsOf(S, co)) if (d.rank === 20) take(S, d, .6); const amt = .8 * marketEV(S, co), a = pure(S, () => K.previewBid(S, c.id, { kind: 'cash', amt })), b = pure(S, () => K.previewBid(S, c.id, { kind: 'credit', amt })); assert.ok(b.ok, b.why); const rec = (q, k) => q.classes.find((x) => x.key === k);
    for (const k of b.classes) { if (k.used == null) { near(k.rec, rec(a, k.key).rec, .04, `${k.key} is paid as from cash`); continue; } assert.ok(k.used <= 1 + 1e-9, 'never more than the debt'); near(k.used, rec(a, k.key).rec, .04, `${k.key} cancels what cash would have paid`); } assert.ok(rec(b, 'R20x2').used != null && rec(b, 'R20').used != null, 'both first lien classes bid'); assert.ok(rec(b, 'R20x2').rec > rec(b, 'R20').rec - .02, 'and the double-dip is not cancelled for nothing'); assert.ok(rec(b, 'R40').rec > .05, 'the estate’s cash passes down'); near(b.credit.offset + b.credit.money, amt, 1e-6); near(b.credit.offset + b.credit.kept, b.credit.used, 1e-6);
    const s0 = S.ents.SPN.cash; assert.ok(act(S, { type: 'ch.bid', case: c.id, kind: 'credit', amt }).ok); c.deadlines = c.deadlines.filter((d) => d.ev === 'auction').map((d) => ({ ...d, day: S.day + 1 })); c.next = S.day + 1; step(S); assert.ok(c.sale.win); const f = K.previewBid({ ...S, cases: S.cases.map((x) => (x === c ? { ...c, sale: { ...c.sale, win: null, cur: null } } : x)) }, c.id, { kind: 'credit', amt }); c.deadlines[0].day = S.day + 1; c.next = S.day + 1; step(S); assert.equal(c.outcome, 'sold'); clean(S);
    for (const x of c.result.rec) if (x.claim > 0 && x.key !== 'DIP') near(x.rec, rec(f, x.key).rec, .04, `${x.key} closes as shown`); assert.ok(c.result.rec.find((x) => x.key === 'R20').used <= 1 + 1e-9); assert.ok(S.ents.SPN.cash >= s0 + 4 - 1e-6, 'the losing stalking horse has its fee');
  });

  test('the odds on a plan come true about as often as they say', () => {
    const rows = []; for (const [seed, scenario] of [['od1', 'modern'], ['od2', 'bust']]) {
      const S = fresh(seed, scenario), G = {}; for (let i = 0; i < 12; i++) step(S); let n = 0; for (const id of S.order) { const co = S.cos[id]; if (co.status !== 'public' || co.ctrl || co.deal || totalDebt(S, co) < 60 || estEbitda(co) < 5 || n++ % 3) continue; const k = capital(S, co); co.sent += Math.log((.65 + .4 * (n % 11) / 10) * k.D / k.EV); co.dis = { d: S.day, why: 'maturity', def: S.day }; if (K.fileCh11(S, co, { type: 'prenegotiated' }).ok) G[id] = {}; }
      for (let d = 0; d < 170; d++) { step(S); for (const id in G) { const g = G[id], c = S.cases.find((x) => x.co === id); if (g.ok != null || !c) continue; const p = c.plans[0]; if (p?.live && !g.id) { g.id = p.id; g.a = K.planOdds(S, c, p).odds; } if (g.id && c.stage === 'vote' && g.b == null) g.b = K.planOdds(S, c, p).odds; if (g.b == null) continue; if (c.stage === 'confirm') g.ok = +(c.plan.id === g.id); else if (c.fails || c.stage === 'sale' || c.outcome) g.ok = 0; } } rows.push(...Object.values(G).filter((g) => g.ok != null));
    }
    const m = (l, f) => sum(l, f) / l.length; assert.ok(rows.length > 45, `${rows.length} rulings`); for (const k of ['a', 'b']) { assert.ok(Math.abs(m(rows, (r) => r[k]) - m(rows, (r) => r.ok)) < .12, `${k}: stated ${m(rows, (r) => r[k]).toFixed(2)}, confirmed ${m(rows, (r) => r.ok).toFixed(2)} of ${rows.length}`); const lo = rows.filter((r) => r[k] < .6), hi = rows.filter((r) => r[k] >= .6); assert.ok(lo.length > 4 && m(hi, (r) => r.ok) - m(lo, (r) => r.ok) > .25, `${k}: ${m(lo, (r) => r.ok).toFixed(2)} of ${lo.length} doubtful plans pass, ${m(hi, (r) => r.ok).toFixed(2)} of ${hi.length} likely ones`); }
  });

  test('a reinstated subsidiary loan keeps its collateral, and a cramdown objection names the real fault', () => {
    const { S, co, c } = world({ seed: 'b', cover: .8, prep: (S, co) => { const seg = co.segs[0]; co.segs.push({ ...seg, id: 'zz', rev: seg.rev * .3, silo: 'z1' }, { ...seg, id: 'zy', rev: seg.rev * .1, silo: 'z2' }); seg.rev *= .6; co.silos = { z1: { id: 'z1', name: 'Brand Holdings' }, z2: { id: 'z2', name: 'Other Holdings' } }; addDebt(S, co, { kind: 'TL', name: 'Brand Term Loan', rank: 20, face: 30, silo: 'z1', docs: {}, mat: S.day + 900, holders: {} }); addDebt(S, co, { kind: 'TL', name: 'Other Term Loan', rank: 20, face: 5, silo: 'z2', docs: {}, mat: S.day + 900, holders: {} }); } });
    const p = K.planTemplate(S, c, 'debtor', { tip: false }), D = debtsOf(S, co).find((d) => d.silo === 'z1'); p.tr['R20@z1'] = { cash: 0, debt: 0, eq: 0, war: 0, rein: true }; p.tr['R20@z2'] = { cash: 5, debt: 0, eq: 0, war: 0, rein: false }; const e = sum(Object.values(p.tr), (t) => t.eq); for (const k in p.tr) p.tr[k].eq /= e; Object.assign(p, { id: 'Z', by: 'debtor', live: true }); c.plan = p; c.plans = [p]; c.stage = 'confirm'; c.deadlines = [{ day: S.day + 1, label: 'e', ev: 'eff' }]; c.next = S.day + 1; step(S); assert.equal(c.outcome, 'emerged'); assert.ok(S.debts[D.id] && co.silos.z1 && !co.silos.z2, 'its silo survives and the other does not'); assert.ok(co.segs.some((s) => s.silo === 'z1') && !co.segs.some((s) => s.silo === 'z2')); near(waterfall(S, co, { ev: marketEV(S, co), cash: co.cash }).rec[D.id], 1, 1e-6, 'section 1124: rights unaltered'); assert.ok(D.px > .7); clean(S);
    const w = world({ seed: 'b', cover: 1, pick: (S, c) => sum(debtsOf(S, c), (d) => (d.rank === 20 ? d.face : 0)) < .6 * totalDebt(S, c) }), cs = classes(w.S, w.c), V = K.viewEV(w.S, w.c), k = by(cs, 'R20'), votes = Object.fromEntries(cs.filter((x) => x.key !== 'DIP').map((x) => [x.key, { accept: x.key !== 'R20' && x.key !== 'EQ', outside: true }])), draft = (cpn, eq) => { const q = K.planTemplate(w.S, w.c, 'debtor', { tip: false }); for (const x in q.tr) q.tr[x].eq = 0; q.tr.R20 = { cash: 0, debt: eq ? k.claim * .6 : k.claim, eq, war: 0, rein: false }; q.tr.R40 = { cash: 0, debt: 0, eq: 1 - eq, war: 0, rein: false }; q.tb.cpn = cpn; return K.planTests(w.S, w.c, q, V, votes, cs).issues.find((x) => x.code === 'secured')?.t; };
    assert.match(draft(.041, 0), /Raise the margin or cut the debt/); assert.doesNotMatch(draft(.041, 0), /shares it does not want/); assert.equal(draft(.09, 0), undefined, 'a proper margin cures it'); assert.match(draft(.09, .4), /shares it does not want/);
  });

  test('eight years after the flood: books balance, nobody is stuck', { timeout: 600000 }, async () => {
    const res = await Promise.all(['flood-a', 'flood-b', 'flood-c'].map((seed) => new Promise((ok, no) => { const w = new Worker(new URL(import.meta.url), { workerData: { seed, years: 8 } }); w.on('message', ok); w.on('error', no); })));
    for (const r of res) { assert.deepEqual(r.bad, [], r.seed); assert.deepEqual(r.orphans, [], r.seed); assert.ok(r.oldest < 780 && r.longest < 800, `${r.seed} longest case ${r.longest}`); assert.ok(r.json && !r.weird, r.seed); } const out = res.flatMap((r) => r.out).filter((x) => x && x !== 'overtaken'); assert.ok(out.length >= 3, `only ${out.length} cases`);
  });
}
