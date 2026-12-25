// Running a company: previews are pure and honest, money is conserved, and the economics point the right way.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import * as M from '../js/engine/manage.js';
import { IND } from '../js/data/industries.js';
import { cash, moveShares, moveDebt, refreshControl, debtsOf, totalDebt, pos, publicFloat, addDebt } from '../js/engine/ledger.js';
import { trueEbitda, isIG, coRev, fundEV } from '../js/engine/valuation.js';
import { minCash, opsWeekly } from '../js/engine/company.js';
import { netWorth } from '../js/engine/market.js';
import { projectCompany } from '../js/analytics/forecast.js';
import { previewDrop } from '../js/engine/deals.js';

const near = (a, b, tol = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${m} ${a} vs ${b}`);
const clean = (S, m = '') => assert.deepEqual(audit(S), [], m);
const made = {}; // one quarter of history is slow to make and cheap to copy
function world(seed = 'mg', days = 66) { const k = seed + days; if (!made[k]) { const S = newGame({ seed, difficulty: 'heir', years: 0 }); S.ents.P.cash = 60000; for (let i = 0; i < days; i++) step(S); made[k] = JSON.stringify(S); } return JSON.parse(made[k]); }
function take(S, co, f = .6, who = 'P') { const q = Math.min(co.shares * f, publicFloat(co) * .999); moveShares(S, who, co, q, co.px); cash(S, who, -q * co.px, 'trade'); refreshControl(S, co); return co; }
const find = (S, f) => S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.deal && !Object.keys(c.port.eq).length && f(c));
const conglomerate = (S) => find(S, (c) => c.segs.length >= 2 && isIG(c.rat) && c.cash > minCash(c) * 3 && c.px * c.shares > 800 && c.px * c.shares < 20000 && c.h < .01 && totalDebt(S, c) > 50);
const pure = (S, f) => { const j = JSON.stringify(S), r = f(); assert.equal(JSON.stringify(S), j, 'preview changed the state'); return r; };
const go = (S, a) => { const r = act(S, a); assert.equal(typeof r.msg, 'string'); clean(S, `${a.type}: ${r.msg}`); return r; };
const total = (S) => Object.values(S.ents).reduce((a, e) => a + e.cash, 0) + Object.values(S.cos).reduce((a, c) => a + c.cash, 0);

test('every preview is pure, and matches what the action then does', () => {
  const S = world(), co = take(S, conglomerate(S)), e = trueEbitda(co), D = debtsOf(S, co).find((d) => d.face > 0 && d.kind !== 'RCF');
  const L = [{ type: 'mg.policy', capex: 1.4, cost: .2 }, { type: 'mg.ceo' }, { type: 'mg.hire', i: 1 }, { type: 'mg.auction', seg: co.segs[1].id }, { type: 'mg.sellseg', seg: co.segs[1].id }, { type: 'mg.spin', segs: [co.segs[1].id], consent: true }, { type: 'mg.liquidate' }, { type: 'mg.fold' }, { type: 'mg.ipo', amt: 5 }, { type: 'mg.startup', ind: 'SOFT', amt: 20, as: 'P' }, { type: 'mg.buyseg', co: find(S, (c) => c.segs.length > 1 && c !== co).id, as: 'P' },
    { type: 'mg.split', n: 2 }, { type: 'mg.tenderdebt', debt: D.id, px: D.px, max: 20 }, { type: 'mg.issue', how: 'rights', amt: 50 }];
  for (const a of L) { const P = pure(S, () => M.previewAct(S, { co: co.id, ...a })); assert.equal(typeof P.ok, 'boolean', a.type); if (!P.ok) assert.ok(P.why, `${a.type} refuses without a reason`); JSON.stringify(P); }
  for (const a of [{ type: 'mg.dividend', amt: co.cash * .2 }, { type: 'mg.borrow', kind: 'NOTE', amt: e * .3 }, { type: 'mg.recap', kind: 'NOTE', amt: e * .4 }, { type: 'mg.issue', amt: co.px * co.shares * .05 }, { type: 'mg.buyback', amt: co.cash * .1 }, { type: 'mg.sellseg', seg: co.segs[1].id }]) {
    const P = pure(S, () => M.previewAct(S, { co: co.id, ...a })); assert.ok(P.ok, `${a.type}: ${P.why}`); const r = go(S, { co: co.id, ...a }); assert.ok(r.ok, r.msg); near(co.px, P.after.pps, 1e-6, a.type); near(totalDebt(S, co), P.after.debt, 1e-6, a.type);
  }
});

test('policy: milking pays now, growing pays later, and the projection says so', () => {
  const S = world(), co = take(S, conglomerate(S)), milk = M.previewPolicy(S, co, { capex: .5, cost: .8, rnd: .3 }), grow = M.previewPolicy(S, co, { capex: 1.6, rnd: 1.4 });
  assert.ok(milk.delta[0].fcf > 0 && milk.delta[2].eqv < 0 && milk.delta[2].q < 0); assert.ok(grow.delta[0].fcf < 0 && grow.delta[2].rev > 0 && grow.delta[2].q > 0);
  assert.ok(go(S, { type: 'mg.policy', co: co.id, auto: false }).ok); assert.equal(co.mg.manual, true); assert.ok(go(S, { type: 'mg.policy', co: co.id, auto: true, pay: 0 }).ok); assert.equal(co.mg.manual, false); assert.equal(co.div, 0);
});

test('a new payout ratio: the dividend and the move in the shares are the ones the preview gave', () => {
  let cuts = 0, rises = 0; for (const id of world().order) {
    if (cuts > 3 && rises > 2) break; const pay = cuts > 3 ? 1 : 0, S = world(), co = S.cos[id]; if (co.status !== 'public' || co.ctrl || co.deal || !(co.div > .1) || publicFloat(co) < co.shares * .7 || co.rd === (S.day + 1) % 65) continue; take(S, co); // not one that goes ex-dividend tomorrow
    const p = pure(S, () => M.previewPolicy(S, co, { pay, capex: .8 })).dividend, same = JSON.parse(JSON.stringify(S)), rng = JSON.stringify(S.rng); assert.equal(p.was, co.div); assert.ok(go(S, { type: 'mg.policy', co: id, pay, capex: .8 }).ok); assert.equal(co.div, p.div);
    S.rng = JSON.parse(rng); step(S); step(same); near(co.px / same.cos[id].px, 1 + p.move, 2e-3, `${id} opened`); if (p.div < p.was) { cuts++; assert.ok(p.move < -.01 && p.you < 0); } else if (p.div > p.was) { rises++; assert.ok(p.move > 0); } // the headline draws a random number, so the two worlds are set back in step first
  }
  assert.ok(cuts > 2 && rises > 0); const S = world(), co = take(S, conglomerate(S)); assert.equal(M.previewPolicy(S, co, { cost: .2 }).dividend, null);
});

test('the projection tracks what the engine does on average', () => {
  const errs = []; for (const seed of ['p1', 'p2']) { const S = world(seed, 1), pick = S.order.slice(0, 60).map((i) => S.cos[i]).filter((c) => c.segs.length === 1), P = pick.map((c) => M.project(S, c, { years: 1 }).rows[0].rev); for (let i = 0; i < 260; i++) step(S); pick.forEach((c, i) => { if (c.segs.length === 1 && c.segs[0].ind === c.ind && c.status !== 'dead') errs.push(Math.log(coRev(c) / P[i])); }); }
  errs.sort((a, b) => a - b); const med = errs[errs.length >> 1]; assert.ok(Math.abs(med) < .05, `median one-year revenue error ${med}`);
});

test('the projection lets today\'s mood fade, and tells the same story as the Lab', async () => {
  const F = await import('../js/analytics/forecast.js'), S = world('mh1', 66), co = take(S, conglomerate(S)), at = (mkt, y) => { S.mac.mkt = mkt; return M.project(S, co).path[y * 4].eqv; }, gap = (y) => Math.log(at(.3, y) / at(0, y)), m0 = S.mac.mkt;
  assert.ok(gap(0) > .25 && gap(5) < gap(0) * .25, `a warm market is worth ${gap(0)} today and ${gap(5)} in five years`); S.mac.mkt = m0; co.sent += .2; const hot = M.project(S, co).path; co.sent -= .2; const cold = M.project(S, co).path; assert.ok(Math.log(hot[20].eqv / cold[20].eqv) < Math.log(hot[0].eqv / cold[0].eqv) * .4);
  S.mac.mkt = .15; step(S); let d = 0, e = 0, n = 0; for (const id of S.order) { // a total return either way: the Lab pays dividends out, the Empire screen lets them pile up
    const c = S.cos[id]; if (n >= 24 || c.status !== 'public' || c.ctrl || c.h > .03 || c.px * c.shares < 200 || S.order.indexOf(id) % 4) continue; c.ctrl = 'P'; const P = M.project(S, c, { years: 3 }).path, L = F.projectCompany(S, id, { years: 3 }); c.ctrl = null; if (!L.ok) continue;
    let k = 0; for (let i = 1; i < L.q.length; i++) k += Math.log((L.q[i].px + L.q[i].div / L.q[i].shares) / L.q[i - 1].px); const x = Math.log(P.at(-1).pps / P[0].pps) - k; d += x; e += Math.abs(x); n++;
  } assert.ok(n >= 15); assert.ok(Math.abs(d / n) < .1 && e / n < .16, `Empire less Lab over three years: ${d / n} on average, ${e / n} apart`);
});

test('cuts told to stop do so when the overheads are gone, keep the saving, and say so', () => {
  const S = world(), co = take(S, conglomerate(S)); co.fat = .25; const K = pure(S, () => M.cutCase(S, co)); assert.ok(K.worth > 0 && K.months > 6 && K.over.find > 0 && K.over.find < K.over.usd); const on = pure(S, () => M.previewPolicy(S, co, { cost: 1 })), stop = pure(S, () => M.previewPolicy(S, co, { cost: 1, stop: true }));
  assert.ok(stop.next.rows[2].q > on.next.rows[2].q + .02 && stop.next.rows[2].eqv > on.next.rows[2].eqv); assert.match(stop.warn.join(' '), /The cuts stop there/); assert.equal(M.previewPolicy(S, co, { stop: 1 }).ok, false);
  co.fat = .07; assert.ok(go(S, { type: 'mg.policy', co: co.id, cost: 1, stop: true }).ok); for (let i = 0; i < 90 && co.mg.cost; i++) step(S); assert.equal(co.mg.cost, 0); assert.ok(co.fat > .03 && co.fat <= .05); assert.equal(S.inbox.filter((m) => m.kind === 'policy' && /cuts are done/.test(m.subj)).length, 1); clean(S);
  const f = co.fat; for (let i = 0; i < 65; i++) step(S); assert.ok(co.fat < f + .01); assert.equal(S.inbox.filter((m) => m.kind === 'policy').length, 1); co.fat = .02; assert.equal(M.cutCase(S, co).worth, 0); // lean already
});

test('dividends reach every holder pro rata and conserve cash', () => {
  const S = world(), co = take(S, conglomerate(S)), T0 = total(S), c0 = co.cash, p0 = S.ents.P.cash, held = Object.values(co.holders).reduce((a, b) => a + b, 0), amt = co.cash * .3; const r = go(S, { type: 'mg.dividend', co: co.id, amt }); assert.ok(r.ok, r.msg);
  near(co.cash, c0 - amt); near(S.ents.P.cash - p0, amt * pos(S, 'P', co.id) / co.shares); near(total(S), T0 - amt * (1 - held / co.shares), 1e-9); // the rest went to the public
});

test('a leveraged recap that thins the equity is recorded for the trustee; an insolvent one is refused', () => {
  let hit = 0, refused = 0;
  for (const seed of ['mg', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6']) {
    const S = world(seed); for (const id of S.order.slice(0, 120)) {
      const co = S.cos[id]; if (co.status !== 'public' || co.ctrl || co.deal || co.h > .05 || co.h < .008 || co.px * co.shares < 100) continue; take(S, co, .6); const e = trueEbitda(co);
      for (let f = .3; f < 2.3; f += .08) { const a = { co: co.id, kind: 'TL', amt: e * f, priv: true, consent: true }, P = M.previewRecap(S, co, a); if (P.ok && P.solvency.grade !== 'sound') { assert.ok(P.warn.length); const r = go(S, { type: 'mg.recap', ...a }); assert.ok(r.ok); const mine = co.legalFT.filter((x) => x.to === 'P'); assert.ok(mine.length && co.legalFT.reduce((s, x) => s + x.amt, 0) > P.pay * .999); assert.equal(mine[0].kind, 'recap'); hit++; break; } if (P.solvency?.grade === 'insolvent') { assert.equal(P.ok, false); refused++; } } if (hit > 3) break;
    } if (hit > 3 && refused) break;
  }
  assert.ok(hit > 0, 'no thin recap found'); assert.ok(refused > 0, 'no insolvent recap refused');
});

test('documents: capacity binds, consent has a price, and refinancing does not count as new debt', () => {
  const S = world(); let n = 0;
  for (const id of S.order) {
    const co = S.cos[id]; if (co.status !== 'public' || co.ctrl || isIG(co.rat) || co.h > .04 || co.px * co.shares < 200) continue; const tl = debtsOf(S, co).find((d) => d.kind === 'TL' && d.rank === 20 && d.face > 20); if (!tl) continue; const e = trueEbitda(co), room = tl.docs.incr * e * (1 + tl.docs.addb), a = { kind: 'TL', amt: room * 1.3 }, P = M.previewBorrow(S, co, a), P2 = M.previewBorrow(S, co, { ...a, consent: true });
    if (!P.quote || P2.quote?.h > .1) continue; assert.equal(P.ok, false); if (!P.docs.some((l) => !l.ok)) continue; if (P2.ok) { assert.ok(P2.consent.cost > 0); n++; } const R = M.previewBorrow(S, co, { kind: 'TL', amt: tl.face, replaces: [tl.id] }); if (R.docs) assert.ok(!R.docs.some((l) => l.test === 'debt' && l.need > 1e-6), 'refinancing consumed a basket');
    if (n === 1 && P2.ok) { take(S, co); const r = go(S, { type: 'mg.borrow', co: co.id, ...a, consent: true }); assert.ok(r.ok, r.msg); assert.ok(tl.incrUsed > 0); } if (n > 4) break;
  }
  assert.ok(n > 0, 'no consent case found'); assert.equal(M.previewBorrow(S, S.order[0], { kind: 'TL', amt: 10, rank: 10 }).ok, false); // super-priority money belongs to the LMT lab
});

test('convertibles: cheaper coupon, price at par, conversion moves debt into shares without cash', () => {
  const S = world(), co = take(S, find(S, (c) => c.h > .004 && c.h < .03 && c.px * c.shares > 500 && c.px * c.shares < 8000)), amt = Math.min(trueEbitda(co) * .5, co.px * co.shares * .15), P = M.previewBorrow(S, co, { kind: 'CONV', amt, prem: .25, consent: true }); assert.ok(P.ok, P.why); assert.ok(P.quote.cpn < P.quote.straight);
  const hi = M.previewBorrow(S, co, { kind: 'CONV', amt, prem: .6, consent: true }); assert.ok(hi.quote.cpn >= P.quote.cpn, 'a higher premium should cost coupon'); const r = go(S, { type: 'mg.borrow', co: co.id, kind: 'CONV', amt, prem: .25, consent: true }), D = S.debts[r.debt]; near(D.px, 1, .02);
  moveDebt(S, Object.keys(D.holders)[0], 'P', D, amt * .1, 1); const mine = pos(S, 'P', co.id), sh = co.shares, c0 = co.cash, d0 = totalDebt(S, co); co.px = D.conv.px * 1.5; const n = M.convertNotes(S, D); clean(S); near(n, amt / D.conv.px, 1e-9); near(co.shares, sh + n, 1e-9); near(co.cash, c0); near(totalDebt(S, co), d0 - amt, 1e-9); assert.ok(pos(S, 'P', co.id) > mine); assert.ok(!S.debts[r.debt]);
});

test('in-the-money convertibles convert on the eve of maturity rather than being redeemed', () => {
  const S = world(), co = take(S, find(S, (c) => c.h < .02 && c.px * c.shares > 500)), D = addDebt(S, co, { kind: 'CONV', name: 'Convertible Notes', face: 10, cpn: .01, mat: S.day + 3, conv: { px: co.px * .5 }, holders: {} }), sh = co.shares; co.mg.manual = true; for (let i = 0; i < 4; i++) step(S); assert.ok(!S.debts[D.id]); assert.ok(co.shares > sh); clean(S);
});

test('a discounted tender retires more than it costs, and holders want the post-deal price', () => {
  let done = false;
  for (const seed of ['mg', 'td', 'r1']) { if (done) break; const S = world(seed), L = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && c.cash > minCash(c) * 1.5).flatMap((c) => debtsOf(S, c).filter((d) => d.kind === 'NOTE' && d.px < .9 && d.face > 5).map((d) => [c, d]));
    for (const [co, D] of L) { const a = { debt: D.id, px: Math.min(1, D.px * 1.12), max: co.cash }, P = M.previewTender(S, co, a); if (!P.ok) continue; take(S, co, .55); const lo = M.previewTender(S, co, { ...a, px: D.px * .97 }); assert.ok(lo.face < P.face); assert.ok(P.fair >= D.px); for (let i = 1; i < P.curve.length; i++) assert.ok(P.curve[i].face >= P.curve[i - 1].face - 1e-9); const f0 = D.face, c0 = co.cash, r = go(S, { type: 'mg.tenderdebt', co: co.id, ...a }); assert.ok(r.ok, r.msg); near(f0 - (S.debts[a.debt]?.face || 0), r.face, 1e-9); near(c0 - co.cash, r.cost * 1.0025, 1e-9); assert.ok(r.face > r.cost); done = true; break; }
  }
  assert.ok(done);
});

test('rights: pro rata leaves everybody whole, a backstop picks up the rump', () => {
  const S = world(), co = take(S, conglomerate(S), .55), amt = co.px * co.shares * .15, a = { type: 'mg.issue', co: co.id, how: 'rights', amt, disc: .3, backstop: true }, f0 = pos(S, 'P', co.id) / co.shares, P = pure(S, () => M.previewAct(S, a)), c0 = co.cash, r = go(S, a); assert.ok(r.ok, r.msg); near(co.cash - c0, P.amt, 1e-9); assert.ok(pos(S, 'P', co.id) / co.shares >= f0 - 1e-9); near(co.px, P.after.pps, 1e-6); assert.ok(Math.abs(P.take.total) < P.take.stake0 * .03, 'a rights issue is not a gift');
});

test('the backstop fee is shown after the tax that is taken from it', () => {
  const S = world(), co = take(S, conglomerate(S), .55); co.px = M.snapshot(S, co).pps; const a = { type: 'mg.issue', co: co.id, how: 'rights', amt: co.px * co.shares * .1, disc: .05, take: 0, backstop: true }, P = M.previewAct(S, a), n0 = netWorth(S, 'P'), r = go(S, a); assert.ok(r.ok, r.msg); assert.ok(P.bfee > 1);
  assert.ok(Math.abs(netWorth(S, 'P') - n0 - P.take.total) < P.bfee * .02, `said ${P.take.total}, got ${netWorth(S, 'P') - n0}, fee ${P.bfee}`);
});

test('the projection grows revenue at the rate the engine does', () => {
  const S = world(), co = find(S, (c) => c.segs.length === 1 && c.px * c.shares > 500), I = IND[co.ind]; Object.assign(S.mac, { infl: .021, gdp: .021, gap: 0 }); for (const k in S.ind) S.ind[k].g = 0; for (const c of I.cmd ? Object.keys(I.cmd) : []) S.cmd[c].x = 0; Object.assign(co.segs[0], { g: 0, q: .5 }); co.ceo.grow = co.ceo.skill = 0; Object.assign(co.mg, { capex: 1, cost: 0, rnd: 1 });
  const want = I.g * .75 + .021 * .62, now = Math.log(M.project(S, co, { years: 1 }).path.at(-1).rev / coRev(co)); let t = 0; const n = 2500, j = JSON.stringify(co); for (let i = 0; i < n; i++) { const c = JSON.parse(j); for (let w = 0; w < 52; w++) opsWeekly(S, c); t += c.segs[0].rev / co.segs[0].rev / n; }
  assert.ok(Math.abs(Math.log(t) - now) < .004, `engine ${Math.log(t)}, projection ${now}`); assert.ok(Math.abs(now - want) < .004, `${now} vs ${want}`);
});

test('splits change nothing but the numbers', () => {
  const S = world(), co = take(S, conglomerate(S)), v = pos(S, 'P', co.id) * co.px, cap = co.px * co.shares, cost = S.ents.P.port.eq[co.id].cost; for (const n of [3, .1, 1.5]) assert.ok(go(S, { type: 'mg.split', co: co.id, n }).ok); near(pos(S, 'P', co.id) * co.px, v, 1e-9); near(co.px * co.shares, cap, 1e-9); near(S.ents.P.port.eq[co.id].cost, cost, 1e-9); for (const n of [0, -2, 1, NaN, 1.3, 1e9, '2']) assert.equal(act(S, { type: 'mg.split', co: co.id, n }).ok, false);
});

test('chief executives: four deterministic candidates, true skill never disclosed', () => {
  const S = world(), co = take(S, conglomerate(S)), A = pure(S, () => M.searchCeo(S, co)), B = M.searchCeo(S, co); assert.deepEqual(A, B); assert.equal(A.candidates.length, 4); for (const c of A.candidates) assert.ok(!('skill' in c) && c.hint && c.pay > 0); const out = co.ceo.name, m0 = trueEbitda(co), c0 = co.cash, r = go(S, { type: 'mg.hire', co: co.id, i: 2 }); assert.ok(r.ok, r.msg); assert.notEqual(co.ceo.name, out); assert.equal(co.ceo.name, A.candidates[2].name); assert.ok(trueEbitda(co) < m0, 'no wobble'); near(c0 - co.cash, r.cost, 1e-9); assert.equal(act(S, { type: 'mg.hire', co: co.id, i: 0 }).ok, false, 'no quarter given');
});

test('rivals use the same door: a raider runs what it controls and nothing else', () => {
  const S = world(), co = take(S, conglomerate(S), .55, 'R06'), a = { type: 'mg.dividend', co: co.id, amt: co.cash * .2 }; assert.equal(co.ctrl, 'R06'); assert.equal(act(S, a).ok, false); assert.equal(act(S, { ...a, as: 'R06' }).ok, false); const r = go(S, { ...a, as: 'R06', ai: true }); assert.ok(r.ok, r.msg); assert.equal(act(S, { ...a, as: 'R01', ai: true }).ok, false); assert.ok(go(S, { type: 'mg.auction', co: co.id, seg: co.segs[1].id, weeks: 5, as: 'R06', ai: true }).ok); for (let i = 0; i < 26; i++) step(S); assert.equal(M.salesOf(S, co.id).length, 0); clean(S);
});

test('auction: bids arrive on the day, the proceeds, the tax and the sweep are all accounted for', () => {
  const S = world(), co = take(S, find(S, (c) => c.segs.length >= 2 && c.h < .04 && c.px * c.shares > 500 && debtsOf(S, c).some((d) => d.kind === 'TL' && d.face > 100))), seg = co.segs[1], B = pure(S, () => M.segBids(S, co, seg.id)); assert.ok(B.ok, B.why); assert.ok(B.bidders.length >= 3 && B.bidders.length <= 5); assert.deepEqual(B, M.segBids(S, co, seg.id)); for (const b of B.bidders) assert.ok(!('syn' in b) && !('px' in b), 'sealed bids leaked');
  const r = go(S, { type: 'mg.auction', co: co.id, seg: seg.id, weeks: 5 }); assert.ok(r.ok, r.msg); assert.equal(act(S, { type: 'mg.auction', co: co.id, seg: seg.id }).ok, false); while (S.day < r.exp) step(S); clean(S); const x = M.salesOf(S, co.id)[0], mail = S.inbox.find((m) => m.kind === 'sale' && m.cos.includes(co.id)); assert.ok(x?.stage === 'bids' && mail && mail.acts.length >= 2);
  assert.ok(x.bids[0].px > B.guide.lo * .8 && x.bids[0].px < B.guide.hi * 1.4); const one = co.qx.one, n0 = co.segs.length, P = M.previewSale(S, co, { seg: seg.id, px: x.bids[0].px }), D0 = totalDebt(S, co), s = go(S, mail.acts[0].act); assert.ok(s.ok, s.msg); assert.equal(co.segs.length, n0 - 1); near(co.qx.one - one, P.gain, .001); near(D0 - totalDebt(S, co), s.swept, 1e-6); near(co.taxDue || 0, P.tax, 1e-3); while (S.day % 65 !== co.rd) step(S); assert.ok(!co.taxDue); clean(S);
});

test('reinvesting sale proceeds locks them up until they are spent or swept', () => {
  const S = world(); let ok = 0;
  for (const id of [...S.order]) { const co = S.cos[id]; if (co.status !== 'public' || co.ctrl || co.segs.length < 2 || co.h > .04) continue; const seg = co.segs[1], P = M.previewSale(S, co, { seg: seg.id, how: 'quick', sweep: 'reinvest' }); if (!P.ok || !P.sweep.required) continue; take(S, co, .6); const r = go(S, { type: 'mg.sellseg', co: co.id, seg: seg.id, sweep: 'reinvest' }); assert.ok(r.ok, r.msg); const lock = M.restrictedCash(S, co); assert.ok(lock > 0); const D = M.previewDividend(S, co, { amt: co.cash - lock * .5 }); assert.equal(D.ok, false); for (let i = 0; i < 266; i++) step(S); assert.equal(M.restrictedCash(S, co), 0); clean(S); ok++; break; } assert.equal(ok, 1);
});

test('spin-off: holders receive the child pro rata, books balance, sum of parts beats the whole', () => {
  const S = world(), co = take(S, conglomerate(S)), seg = co.segs[1], a = { type: 'mg.spin', co: co.id, segs: [seg.id], debt: Math.max(0, seg.rev * seg.mgn), consent: true, name: 'Orphan Industries' }, P = pure(S, () => M.previewAct(S, a)); assert.ok(P.ok, P.why); const mine = pos(S, 'P', co.id), nwc = co.nwc, ppe = co.ppe, oth = co.otherL, cash0 = co.cash, fee0 = co.qx.fee, r = go(S, a), N = S.cos[r.newco];
  assert.equal(N.name, 'Orphan Industries'); assert.equal(N.ctrl, 'P'); near(pos(S, 'P', N.id), mine); near(N.ppe + co.ppe, ppe, 1e-9); near(N.nwc + co.nwc, nwc, 1e-9); near(N.otherL + co.otherL, oth, 1e-9); near(totalDebt(S, N), a.debt, 1e-9); near(co.px, P.after.pps, 1e-6); near(cash0 + a.debt - co.cash - N.cash, co.qx.fee - fee0 + N.qx.fee, .02); assert.ok(P.sotp.gain > 0); for (let i = 0; i < 70; i++) step(S); clean(S);
});

test('buying a division: refused when low, accepted when high, personal purchases become companies', () => {
  const S = world(), t = find(S, (c) => c.segs.length >= 2 && c.px * c.shares > 300 && c.px * c.shares < 5000 && c.segs[1].mgn > .05), seg = t.segs[1], P = pure(S, () => M.previewBuySeg(S, { co: t.id, seg: seg.id, as: 'P' })); assert.ok(P.hint > 0); const T0 = total(S);
  const no = go(S, { type: 'mg.buyseg', co: t.id, seg: seg.id, px: P.mv * .5 }); assert.ok(no.ok && no.accepted === false); near(total(S), T0); assert.equal(act(S, { type: 'mg.buyseg', co: t.id, seg: seg.id, px: P.mv * 3 }).ok, false, 'asked again too soon'); for (let i = 0; i < 21; i++) step(S);
  if (!t.segs.includes(seg)) return; const nm = seg.name, yes = go(S, { type: 'mg.buyseg', co: t.id, seg: seg.id, px: Math.max(P.mv * 2, M.previewBuySeg(S, { co: t.id, seg: seg.id, as: 'P' }).hint * 1.2) }); assert.ok(yes.accepted, yes.msg); const N = S.cos[yes.newco]; assert.equal(N.status, 'private'); assert.equal(pos(S, 'P', N.id), N.shares); assert.equal(N.ctrl, 'P'); assert.ok(N.segs[0].name === nm && N.cash > 0);
});

test('self-dealing across minority holders is called what it is', () => {
  const S = world(), a = take(S, conglomerate(S), .55), b = take(S, find(S, (c) => c !== a && c.cash > 50 && c.px * c.shares > 400), .55), seg = [...a.segs].sort((x, y) => x.rev - y.rev)[0], mv = M.segMV(S, seg); b.cash += mv * 2; const lo = M.previewSale(S, a, { seg: seg.id, to: b.id, px: mv * .5 }), hi = M.previewSale(S, a, { seg: seg.id, to: b.id, px: mv * 1.5 }), fair = M.previewSale(S, a, { seg: seg.id, to: b.id, px: mv }); assert.equal(lo.related.harmed, a.id); assert.equal(hi.related.harmed, b.id); assert.equal(fair.related.exposed, false); near(lo.related.dmg, mv * .5 * (1 - lo.take.pct0), 1e-6);
  const r = go(S, { type: 'mg.sellseg', co: a.id, seg: seg.id, to: b.id, px: mv * .5 }); if (r.ok) assert.ok(a.legalFT?.some((x) => x.kind === 'undervalue' && x.to === 'P'));
});

test('start-up, flotation, fold and wind-up', () => {
  const S = world(), T0 = total(S), c0 = S.ents.P.cash, r = go(S, { type: 'mg.startup', ind: 'SOFT', amt: 100, name: 'Blank Page Software' }); assert.ok(r.ok, r.msg); const N = S.cos[r.newco]; assert.equal(N.ctrl, 'P'); near(c0 - S.ents.P.cash, 100); near(N.cash, 55); near(total(S), T0 - 45, 1e-9);
  const O = M.previewStartup(S, { ind: 'SOFT', amt: 100 }); near(O.outcomes.reduce((a, o) => a + o.p, 0), 1); assert.ok(O.outcomes[0].val5 > 100 && O.outcomes[3].val5 < 100); S.mac.vix = 14; S.mac.cr = .9; S.mac.mkt = .05;
  const P = pure(S, () => M.previewIpo(S, N, { amt: 15, sec: .2 })); assert.ok(P.ok, P.why); assert.ok(P.px >= P.range.lo && P.px <= P.range.hi && P.px < P.fair); const p0 = S.ents.P.cash, n0 = N.cash, i = go(S, { type: 'mg.ipo', co: N.id, amt: 15, sec: .2 }); assert.ok(i.ok, i.msg); assert.equal(N.status, 'public'); near(N.cash - n0, 15, 1e-6); near(S.ents.P.cash - p0, P.proceeds, 1e-6); assert.ok(N.px > P.px, 'no pop');
  const co = take(S, conglomerate(S)), k = go(S, { type: 'mg.startup', ind: 'REST', amt: Math.min(30, (co.cash - minCash(co)) * .5), as: co.id }); assert.ok(k.ok, k.msg); const n1 = co.segs.length, v = co.cash + S.cos[k.newco].cash, f = go(S, { type: 'mg.fold', co: k.newco }); assert.ok(f.ok, f.msg); assert.equal(S.cos[k.newco].status, 'dead'); near(co.cash, v, 1e-9); assert.ok(co.segs.length >= n1); assert.ok(!co.port.eq[k.newco]);
  const w = take(S, find(S, (c) => c.px * c.shares > 100 && M.previewLiquidate(S, c).ok)), L = pure(S, () => M.previewLiquidate(S, w)), mine = pos(S, 'P', w.id), before = S.ents.P.cash, q = go(S, { type: 'mg.liquidate', co: w.id }); assert.ok(q.ok, q.msg); assert.equal(w.status, 'dead'); near(S.ents.P.cash - before, mine * L.perShare, 1e-6); near(q.perShare, L.perShare, 1e-6); for (let d = 0; d < 5; d++) step(S); clean(S);
});

test('manual treasury: amortises, warns, and defaults only if you let it', () => {
  const S = world(), co = take(S, find(S, (c) => c.h < .02 && c.segs.length === 1 && debtsOf(S, c).some((d) => d.kind === 'TL' && d.amort && d.face > 10))), tl = debtsOf(S, co).find((d) => d.kind === 'TL' && d.amort); assert.ok(go(S, { type: 'mg.policy', co: co.id, auto: false }).ok); const f0 = tl.face; tl.mat = S.day + 200; for (let i = 0; i < 70; i++) step(S); near(S.debts[tl.id].face, f0 * (1 - tl.amort / 4), 1e-6); assert.ok(S.inbox.some((m) => m.kind === 'treasury' && m.cos.includes(co.id))); clean(S);
});

test('hostile input is refused without side effects', () => {
  const S = world(), co = take(S, conglomerate(S)), other = find(S, (c) => c.segs.length > 1), dead = { ...co }, bad = [NaN, -5, 0, Infinity, null, 'x', {}, undefined];
  const acts = ['mg.dividend', 'mg.recap', 'mg.borrow', 'mg.repay', 'mg.tenderdebt', 'mg.issue', 'mg.buyback', 'mg.split', 'mg.startup', 'mg.hire', 'mg.sellseg', 'mg.auction', 'mg.spin', 'mg.ipo', 'mg.fold', 'mg.bid', 'mg.buyseg']; const j = JSON.stringify(S);
  for (const type of acts) for (const x of bad) for (const id of [co.id, other.id, 'NOPE', '__proto__', null, 7]) { if (type === 'mg.hire' && x === 0) continue; const r = act(S, { type, co: id, amt: x, face: x, px: x, n: x, i: x, seg: x, segs: x, debt: x, sale: x, ind: x, disc: x, max: x }); assert.equal(r.ok, false, `${type} ${String(x)} ${id}`); assert.ok(typeof r.msg === 'string' && r.msg.length > 5, type); }
  for (const p of [{ capex: NaN }, { capex: 9 }, { cost: -1 }, { lev: '3' }, { auto: 1 }]) assert.equal(act(S, { type: 'mg.policy', co: co.id, ...p }).ok, false); assert.equal(act(S, { type: 'mg.policy', co: other.id, capex: 1 }).ok, false); assert.equal(JSON.stringify(S), j); assert.ok(dead);
  for (const f of [M.previewPolicy, M.previewDividend, M.previewBorrow, M.previewRecap, M.previewRepay, M.previewTender, M.previewIssue, M.previewBuyback, M.previewSplit, M.previewHire, M.previewSale, M.previewSpin, M.previewIpo, M.previewLiquidate, M.previewFold]) assert.equal(f(S, 'NOPE', {}).ok, false);
});

test('other people\u2019s management: divestitures happen and the books stay straight', () => {
  const S = newGame({ seed: 'ai', years: 0 }); let sold = 0, spun = 0, seen = new Set(); for (let d = 0; d < 390; d++) { step(S); if (S.over) S.over = null; for (const n of S.news.slice(-60)) if (!seen.has(n.id)) { seen.add(n.id); if (n.key === 'spinoff') spun++; if (n.key === 'asset_sale' && !/for sale|looks for a buyer/.test(n.hl)) sold++; } if (d % 65 === 0) clean(S, `day ${S.day}`); }
  assert.ok(sold + spun >= 4 && sold + spun <= 30, `${sold} sales, ${spun} spins in eighteen months`); JSON.parse(JSON.stringify(S)); assert.ok(Object.values(S.cos).every((c) => isFinite(fundEV(S, c)) && IND[c.ind]));
});

test('Empire and the Lab expect the same of a company on the same day', () => {
  const S = world('mg5'), L = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && c.h < .03 && c.px * c.shares > 200 && publicFloat(c) > c.shares * .65), T = L.filter((_, i) => i % Math.floor(L.length / 12) === 0).map((c) => { c.sent = 0; return take(S, c); }).filter((c) => c.ctrl === 'P'); step(S); assert.ok(T.length >= 10);
  const gap = pure(S, () => T.map((c) => { const p = M.project(S, c, { years: 3 }).path[12], q = projectCompany(S, c.id, { years: 3 }).q; let k = 1; for (let i = 1; i <= 12; i++) k *= (q[i].px + q[i].div / q[i].shares) / q[i - 1].px; return [Math.log(p.pps / c.px / k), Math.log(p.ebitda / q[12].ttm)]; })), mid = (i) => gap.map((g) => Math.abs(g[i])).sort((a, b) => a - b)[gap.length >> 1];
  assert.ok(mid(0) < .06 && mid(1) < .10, `half of them differ by more than ${mid(0).toFixed(3)} on the shares, ${mid(1).toFixed(3)} on EBITDA`); assert.ok(gap.every((g) => Math.abs(g[0]) < .30), gap.map((g) => g[0].toFixed(2)).join()); // return on the shares with dividends kept, three years out. Very indebted ones differ most
  const c = T[0], pps = (h) => { c.hid = h; return M.project(S, c, { years: 1 }).path; }, a = pps(.15), b = pps(0); assert.ok(a[0].pps < b[0].pps * .97, 'the market does not know yet'); near(a[1].pps, b[1].pps, 1e-9, 'it will after the next report');
});

// ---------- whoever runs the company, on both sides of the counter ----------
const lend = (S, co, amt) => { const r = act(S, { type: 'cap.loan', from: 'P', to: co.id, amt }); assert.ok(r.ok, r.msg); return S.debts[r.debt]; };
test('a company does not tender for its controller\'s own loan above what it could repay it at', () => { // it did, at 150, and $250m became $326m in an afternoon
  const S = world(), co = take(S, find(S, (c) => c.px * c.shares > 300 && c.px * c.shares < 2500 && c.cash > minCash(c) * 3 && c.h < .02 && !debtsOf(S, c).some((d) => d.docs.dd)), .505), D = lend(S, co, co.cash * .8), w0 = netWorth(S, 'P'); D.docs.buy = 'open'; const e0 = co.px * co.shares;
  for (const px of [1.5, 1.1, 1.06]) { const a = { type: 'mg.tenderdebt', co: co.id, debt: D.id, px, max: co.cash * .5, tender: true }, P = pure(S, () => M.previewTender(S, co, a)); assert.equal(P.ok, false); assert.match(P.why, /more of that paper than of the shares/); assert.equal(go(S, a).ok, false); }
  D.px = 1.3; assert.equal(M.previewTender(S, co, { debt: D.id, px: 1.25, max: co.cash * .5, tender: true }).ok, false, 'a rate no stranger would pay does not make the loan worth more than par to a borrower who may repay it at par'); D.px = 1;
  assert.ok(M.previewTender(S, co, { debt: D.id, px: 1, max: co.cash * .5, tender: true }).ok, 'at par it is a repayment'); assert.equal(M.previewTender(S, co, { debt: D.id, px: 1.1, max: co.cash * .5 }).take.cash, 0, 'left out of it, he is paid nothing');
  const X = JSON.parse(JSON.stringify(S)), y = X.cos[co.id]; moveShares(X, 'P', y, y.shares - pos(X, 'P', y.id), y.px); refreshControl(X, y); assert.ok(M.previewTender(X, y, { debt: D.id, px: 1.1, max: y.cash * .5, tender: true }).ok, 'nobody is robbed in a company he owns outright');
  const Z = JSON.parse(JSON.stringify(S)), sh = act(Z, { type: 'mg.startup', ind: 'SOFT', amt: 5, as: 'P' }).newco; moveDebt(Z, 'P', sh, Z.debts[D.id], D.face, 1); assert.equal(M.previewTender(Z, Z.cos[co.id], { debt: D.id, px: 1.1, max: co.cash * .5, tender: true }).ok, false, 'nor may a company of his stand in for him');
  assert.ok(Math.abs(netWorth(S, 'P') - w0) < .02 * w0 && co.px * co.shares > e0 * .97);
});
test('an ordinary discounted tender stays open to a controller who owns less of the paper than of the shares', () => {
  let n = 0; const S0 = world(); for (const id of S0.order) { if (n > 5) break; const S = world(), co = S.cos[id], D = co.status === 'public' && !co.ctrl && !co.deal ? debtsOf(S, co).find((d) => d.kind !== 'RCF' && d.face > 10 && d.px < .95 && d.docs.buy !== 'none' && d.holders.ST > d.face * .1) : null; if (!D || publicFloat(co) < co.shares * .6) continue;
    take(S, co, .55); cash(S, id, D.face, 'other'); moveDebt(S, 'ST', 'P', D, D.face * .1, D.px); const px = Math.min(1, D.px * 1.12), P = M.previewTender(S, co, { debt: D.id, px, max: D.face * .5, tender: true }); if (/spare|allows|tender\.$/.test(P.why || '')) continue; n++; assert.ok(P.ok, `${id}: ${P.why}`); assert.ok(P.resp.find((r) => r.id === 'P').face > 0); } assert.ok(n > 2, `${n} of them`);
});
test('nobody is paid for consenting to his own idea', () => { // a penny of dividend beyond the basket used to earn the controller a quarter of a point on his own loan, as often as he liked
  const S = world(), co = take(S, find(S, (c) => trueEbitda(c) > 30 && c.cash > minCash(c) * 3 && c.h < .03 && !isIG(c.rat) && !debtsOf(S, c).some((d) => d.docs.dd)), .505), D = lend(S, co, trueEbitda(co) * 4), O = debtsOf(S, co).filter((d) => d !== D && d.face > 0); D.docs.rp = 0; for (const d of O) d.docs.rp = 50; D.issued = S.day;
  const a = { amt: .5, consent: true }, P = pure(S, () => M.previewDividend(S, co, a)); assert.ok(P.ok, P.why); assert.ok(P.consent.needed, 'the basket is spent'); assert.equal(P.consent.cost, 0); const c0 = S.ents.P.cash, k0 = co.cash; assert.ok(go(S, { type: 'mg.dividend', co: co.id, ...a }).ok); near(k0 - co.cash, .5, 1e-9); near(S.ents.P.cash - c0, .5 * pos(S, 'P', co.id) / co.shares, 1e-9);
  moveDebt(S, 'P', 'ST', D, D.face * .4, 1); const Q = M.previewDividend(S, co, a), f0 = S.ents.P.cash, k1 = co.cash; near(Q.consent.cost, Q.consent.list[0].fee * D.face * .4, 1e-9); assert.ok(go(S, { type: 'mg.dividend', co: co.id, ...a }).ok); near(k1 - co.cash, .5 + Q.consent.cost, 1e-9, 'strangers are'); near(S.ents.P.cash - f0, .5 * pos(S, 'P', co.id) / co.shares, 1e-9);
});
test('cheap paper the controller bought and then has repaid at par is his right, and a lawsuit', () => {
  let suits = 0, n = 0; for (let k = 0; k < 4; k++) { const S = world(), co = find(S, (c) => c.cash > minCash(c) * 4 && publicFloat(c) > c.shares * .6 && debtsOf(S, c).some((d) => d.rank === 40 && d.kind !== 'CONV' && d.face > 15 && !juniorish(S, c, d))); S.rng = (S.rng + k * 7919) >>> 0; take(S, co, .52); const D = debtsOf(S, co).find((d) => d.rank === 40 && d.kind !== 'CONV' && d.face > 15); D.px = .6; for (const h of Object.keys(D.holders)) if (h !== 'P') moveDebt(S, h, 'P', D, D.holders[h] * .9, .6);
    const face = Math.min(D.face, co.cash * .4), P = pure(S, () => M.previewRepay(S, co, { debt: D.id, face })); assert.ok(P.ok, P.why); assert.ok(P.gift > .25 && P.warn.some((w) => /ask a judge/.test(w))); const h0 = S.ents.P.heat || 0; assert.ok(go(S, { type: 'mg.repay', co: co.id, debt: D.id, face }).ok); assert.ok(S.ents.P.heat > h0); n++; const s = S.suits.find((x) => x.kind === 'fiduciary' && x.dft === 'P' && x.co === co.id); if (s) { suits++; near(s.amt, P.gift * 1.5, .02); }
    const T = world(), c = take(T, T.cos[co.id], .52), d = debtsOf(T, c).find((x) => x.id === D.id); d.px = .6; assert.ok(!(M.previewRepay(T, c, { debt: d.id, face }).gift > 0), 'other people\'s cheap paper is no concern of the court'); } assert.ok(n === 4 && suits > 0, `${suits} suits`);
});
test('a company that walks away from buying its controller\'s own shell owes the shell nothing', () => { // four per cent of any price he cared to name, as often as he liked
  const S = world(), co = take(S, find(S, (c) => c.px * c.shares > 500 && c.cash > 60 && c.h < .01), .505), sh = S.cos[act(S, { type: 'mg.startup', ind: 'SOFT', amt: 5, as: 'P' }).newco]; assert.ok(act(S, { type: 'cap.contribute', co: sh.id, amt: 40 }).ok); step(S); let px = sh.px * 12, r; for (let k = 0; k < 40 && !(r = act(S, { type: 'deal.merge', as: co.id, co: sh.id, px })).ok; k++) px *= .85; assert.ok(r.ok, r.msg);
  let d; for (let i = 0; i < 8; i++) { step(S); d = S.deals.find((x) => x.tgt === sh.id); if (!d || d.signed) break; } assert.ok(d?.signed); const q = pure(S, () => previewDrop(S, d.id)), a = sh.cash, b = co.cash; assert.equal(q.fee, 0); assert.ok(go(S, { type: 'deal.drop', deal: d.id, as: co.id }).ok); near(sh.cash, a, 1e-9); near(co.cash, b, 1e-9);
});
function juniorish(S, c, d) { return debtsOf(S, c).some((x) => x.rank < d.rank && x.rank < 40 && x.face > 0); }
