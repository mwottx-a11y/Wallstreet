import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import deals, * as D from '../js/engine/deals.js';
import { H } from '../js/engine/hooks.js';
import { moveShares, cash, pos, groupStake, publicFloat, refreshControl, totalDebt } from '../js/engine/ledger.js';
import { account, netWorth, placeOrder } from '../js/engine/market.js';
import * as T from '../js/engine/trade.js';
import { gatecrash } from '../js/engine/ai.js';
import { sig } from '../js/engine/util.js';
import { coRev, trueEbitda } from '../js/engine/valuation.js';
import { cashYield, closeQuarter } from '../js/engine/company.js';

// One world, copied for every test. deals.daily(S) advances only this module, so any cash that moves
// between two snapshots was moved by a deal.
const started = {}, begin = (seed) => { const S = newGame({ seed, years: 0 }); for (let i = 0; i < 7; i++) step(S); for (const d of [...S.deals]) D.dropDeal(S, d.id, 'not part of the test'); S.flags.ma.past = []; S.inbox = []; S.ents.P.cash = 30000; return JSON.stringify(S); }; // a week is long enough for somebody else to have bid for something
const world = (seed = 'dr3') => JSON.parse(started[seed] ||= begin(seed)); // some tests need a company of a certain shape, and say which world has it
const near = (a, b, tol = 1e-6, msg = '') => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${msg} ${a} vs ${b}`);
const clean = (S) => assert.deepEqual(audit(S), []);
const mc = (co) => co.px * co.shares;
const tick = (S, n = 1) => { for (let i = 0; i < n; i++) { S.day++; deals.daily(S); } };
const plain = (S, lo, hi, f = () => true) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.holders.FAM && !c.holders.SPN && !c.def.pill && c.h < .02 && mc(c) > lo && mc(c) < hi && f(c)).sort((a, b) => mc(b) - mc(a));
const cashAll = (S) => { let t = 0; for (const m of [S.ents, S.cos]) for (const k in m) t += m[k].cash; return t; };
const stDebt = (S) => { let t = 0; for (const k in S.debts) t += S.debts[k].holders.ST || 0; return t; }; // lent by people without an account here
const buy = (S, who, co, q) => { moveShares(S, who, co, q, co.px); cash(S, who, -q * co.px, 'trade'); refreshControl(S, co); };
const hurry = (S, d) => { d.board = d.board === 'own' ? 'own' : 'for'; d.hsr = { status: 'cleared', day: S.day }; d.close = d.vote = S.day; d.stage = d.kind === 'tender' ? 'open' : 'close'; if (d.kind === 'tender') d.exp = S.day; };
const noFees = (co) => { co.def.chute = 0; };

// Everything spent on a deal must land with holders, the public, lenders, or advisers.
function settle(S, spec, prep = () => {}) {
  const co = S.cos[spec.tgt], v0 = D.previewDeal(S, spec), was = JSON.parse(JSON.stringify(S)); assert.ok(v0.ok, v0.why);
  const r = D.startDeal(S, spec); assert.ok(r.ok, r.msg); prep(r.deal); hurry(S, r.deal); clean(S);
  const P = D.finPlan(S, r.deal, { soft: true }), c0 = cashAll(S), st0 = stDebt(S), pub = publicFloat(co), v = P.v, own = pos(S, spec.by || 'P', co.id), held = Object.values(co.holders).reduce((a, b) => a + b, 0) - own, byCash = (S.ents[spec.by || 'P'] || S.cos[spec.by]).cash;
  near(P.uses.reduce((a, u) => a + u.amt, 0), P.sources.reduce((a, u) => a + u.amt, 0), 1e-6, 'uses = sources');
  tick(S); clean(S); assert.equal(D.pastDeals(S).at(-1).out, 'done', D.pastDeals(S).at(-1).why);
  return { P, co, pub, held, v, dCash: cashAll(S) - c0, dST: stDebt(S) - st0, byCash, preview: v0, was };
}

test('a cash merger pays every holder and nobody else', () => {
  const S = world(), A = plain(S, 4000, 40000, (c) => c.cash > 100)[0], B = plain(S, 60, mc(A) * .2, (c) => c.ind === A.ind || true).at(-1); noFees(B); A.cash += 6000;
  buy(S, A.id, B, B.shares * .03); buy(S, 'R07', B, B.shares * .06); const segs = B.segs.length + A.segs.length, r7 = S.ents.R07.cash, q7 = pos(S, 'R07', B.id), debts = B.debt.length, dB = totalDebt(S, B);
  const x = settle(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .4, debt: 0 });
  assert.equal(B.status, 'dead'); assert.equal(B.debt.length, 0); assert.ok(A.segs.length <= segs); assert.ok(debts === 0 || dB >= 0);
  near(S.ents.R07.cash - r7, q7 * x.v, 1e-9, 'raider paid');
  // cash leaving the tracked world = public shares + debt repaid to dispersed lenders at its price + advisers + fees
  const lost = x.pub * x.v + x.P.adv + x.P.finFee + x.P.chute, put = x.P.refi.reduce((a, r) => a + (r.cost ? r.cost - (r.fee || 0) : 0), 0);
  assert.ok(x.dCash <= -lost + 1e-6); assert.ok(x.dCash >= -lost - put - 1e-6); // the rest of the called debt was held by funds with accounts here
  if (!put) near(x.dCash, -lost, 1e-9, 'conservation');
});

test('cash is conserved to the cent when the target has no debt', () => {
  const S = world(), A = plain(S, 4000, 60000)[2], B = plain(S, 40, 400)[3]; noFees(B); for (const i of [...B.debt]) { delete S.debts[i]; for (const e of Object.values(S.ents)) delete e.port.debt[i]; } B.debt = []; A.cash += 3000; clean(S);
  const x = settle(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .35, debt: 0 }); near(x.dCash, -(x.pub * x.v + x.P.adv), 1e-9); near(x.P.cheque + x.P.tcash, x.P.eqv + x.P.adv, 1e-9);
});

test('a stock merger issues exactly the exchange ratio and defers the gain', () => {
  const S = world(), A = plain(S, 4000, 40000)[1], B = plain(S, 200, mc(A) * .3)[0]; noFees(B); A.cash += 4000; buy(S, 'P', B, B.shares * .04); const sh = A.shares, own = pos(S, 'P', B.id), day = S.ents.P.port.eq[B.id].day, ratio = sig(B.px * 1.3, 6) / A.px, tax = { ...S.ents.P.tax }, cost = S.ents.P.port.eq[B.id].cost;
  const n = B.shares, x = settle(S, { kind: 'merger', by: A.id, tgt: B.id, px: B.px * 1.3, mix: { cash: 0 } });
  near(A.shares - sh, n * ratio, 1e-6, 'issued'); near(pos(S, 'P', A.id), own * ratio, 1e-6, 'player receives'); assert.equal(S.ents.P.tax.st, tax.st); near(S.ents.P.port.eq[A.id].cost, cost, 1e-6); assert.equal(S.ents.P.port.eq[A.id].day, day); assert.equal(x.P.eqCash, 0);
  assert.equal(B.status, 'dead'); clean(S);
});

test('year-one earnings in a merger preview are the ones the buyer then books', () => {
  const eps = (S0, id) => { const S = JSON.parse(JSON.stringify(S0)), c = S.cos[id]; c.hid = 0; c.nol = 0; c.ac = { rev: coRev(c) / 4, ebitda: trueEbitda(c) / 4, wk: 13, ci: Math.max(0, c.cash) * cashYield(S) / 4 }; c.qx = { int: 0, div: 0, inv: 0, one: 0, fee: 0 }; delete c.owed; for (const i of c.debt) S.debts[i].ad = S.day - 65; c.mg.manual = true; const r = closeQuarter(S, c); return r.ni * 4 / r.sh; }; // the engine's own quarter, on a copy
  let n = 0; for (const [i, cash, same] of [[0, 1, false], [2, 0, false], [1, 1, true]]) {
    const S = world(), A = plain(S, 4000, 60000, (c) => !same || plain(S, 60, mc(c) * .3).some((b) => b.ind === c.ind))[i], B = plain(S, 60, mc(A) * .3, (c) => (c.ind === A.ind) === same && !Object.keys(c.holders).length)[0]; if (!B) continue; noFees(B); A.hid = B.hid = 0; A.cash += 500;
    const x = settle(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .4, mix: { cash } }), before = eps(JSON.parse(JSON.stringify(x.was)), A.id), got = eps(S, A.id) / before - 1, said = x.preview.accretion.pct; n++;
    assert.ok(Math.abs(got - said) < .03, `${A.id} buys ${B.id} for ${cash ? 'cash' : 'shares'}: said ${said}, booked ${got}`);
  }
  assert.ok(n >= 2);
});

test('a buyout: target debt and the equity cheque add up, and the preview told the truth', () => {
  const S = world(), B = plain(S, 500, 4000, (c) => totalDebt(S, c) > 50 && totalDebt(S, c) < c.px * c.shares)[0], p0 = S.ents.P.cash;
  const x = settle(S, { kind: 'lbo', by: 'P', tgt: B.id, premium: .35 });
  assert.equal(B.status, 'private'); assert.equal(B.ctrl, 'P'); near(pos(S, 'P', B.id), B.shares, 1e-9); assert.ok(x.P.debt > 0); assert.ok(x.preview.su.uses.length && x.preview.quotes.length);
  near(x.byCash - S.ents.P.cash, x.P.cheque, 1e-6, 'cheque'); assert.ok(p0 - S.ents.P.cash >= x.preview.cashNeed * .97); near(totalDebt(S, B), x.P.pf.debt1, .02, 'pro forma debt');
  // public + advisers + fees leave; dispersed lenders fund part of the new debt and are repaid part of the old at a price
  const prem = x.P.refi.reduce((a, r) => a + (r.cost ? r.face * (r.px - 1) : 0), 0), want = -(x.pub * x.v) - x.P.adv - x.P.finFee - x.P.chute + x.dST;
  assert.ok(Math.abs(x.dCash - want) <= prem + 1e-6, `${x.dCash} vs ${want}`); assert.ok(B.cash > 0);
});

test('a tender for 51% buys 51%, pro rata, and leaves the public the rest', () => {
  const S = world(), B = plain(S, 300, 3000)[0]; noFees(B); buy(S, 'P', B, B.shares * .06); buy(S, 'R09', B, B.shares * .10); const r9 = S.ents.R09.cash, q9 = pos(S, 'R09', B.id), n = B.shares, me = pos(S, 'P', B.id), pub = publicFloat(B);
  const x = settle(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .8, pct: 51 });
  near(groupStake(S, 'P', B), .51, 1e-9); assert.equal(B.status, 'public'); assert.equal(B.ctrl, 'P'); assert.equal(B.shares, n);
  const sold9 = q9 - pos(S, 'R09', B.id); assert.ok(sold9 > 0 && sold9 < q9, 'scaled back'); near(S.ents.R09.cash - r9, sold9 * x.v, 1e-9);
  near(pos(S, 'P', B.id) - me, x.P.Q, 1e-9, 'shares bought'); near(x.byCash - S.ents.P.cash, x.P.eqv + x.P.adv + x.P.bridge, 1e-6); // the buyer pays for shares, advice, and nothing else
  const prem = x.P.refi.reduce((a, r) => a + (r.cost ? r.face * (r.px - 1) : 0), 0); assert.ok(Math.abs(x.dCash - (-(pub - publicFloat(B)) * x.v - x.P.adv - x.P.finFee - x.P.refi.reduce((a, r) => a + (r.fee || 0), 0) + x.dST)) <= prem + 1e-6, 'conservation');
});

test('a kept subsidiary is private, wholly owned, and parented', () => {
  const S = world(), A = plain(S, 5000, 60000)[1], B = plain(S, 80, 600)[2]; A.cash += 4000; settle(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .4, keepSeparate: true });
  assert.equal(B.status, 'private'); assert.equal(B.par, A.id); near(pos(S, A.id, B.id), B.shares, 1e-9); assert.equal(B.ctrl, A.ctrl || A.id);
});

test('freezing out a minority cheaply is possible, and litigated', () => {
  let suits = 0, n = 0; for (const k of [0, 1, 2, 3, 4, 5]) {
    const S = world(); S.rng = (S.rng + k * 7919) >>> 0; const B = plain(S, 150, 1500)[k]; buy(S, 'P', B, B.shares * .6); assert.equal(B.ctrl, 'P'); const fair = D.fairPx(S, B), spec = { kind: 'merger', by: 'P', tgt: B.id, px: Math.min(B.px, fair) * .8, debt: 0 }, pv = D.previewDeal(S, spec);
    assert.ok(pv.freeze); assert.equal(pv.board.stance, 'own'); assert.equal(pv.refi.length, 0, 'no change of control'); assert.ok(pv.warnings.some((w) => /both sides/.test(w)));
    settle(S, spec); assert.equal(B.status, 'private'); n++; suits += S.suits.some((s) => s.kind === 'fairness' && s.dft === 'P' && s.co === B.id) ? 1 : 0;
  }
  assert.ok(suits >= n / 2, `${suits} suits in ${n}`);
});

test('greenmail: the block is retired, the Treasury takes half the profit, and the door closes for two years', () => {
  const S = world(), B = plain(S, 200, 2500, (c) => c.cash > 5)[1]; B.cash += 2000; buy(S, 'P', B, B.shares * .09); S.ents.P.port.eq[B.id].cost *= .7; const q = pos(S, 'P', B.id), sh = B.shares, G = D.previewGreenmail(S, B.id); assert.ok(G.ok, G.why); assert.ok(G.odds > 0 && G.odds < 1);
  near(G.excise, .5 * (G.amount - S.ents.P.port.eq[B.id].cost), 1e-9); const c0 = cashAll(S), p0 = S.ents.P.cash; let r, i = 0; do { S.flags.ma.asked = {}; r = act(S, { type: 'deal.greenmail', co: B.id }); } while (r.ok && !r.paid && i++ < 200); assert.ok(r.paid, r.msg);
  near(B.shares, sh - q, 1e-9); near(S.ents.P.cash - p0, r.amount - r.excise, 1e-9); near(cashAll(S) - c0, -r.excise, 1e-6, 'only the tax leaves'); clean(S);
  assert.ok(D.standstill(S, 'P', B.id) > S.day + 500); assert.equal(D.startDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .5 }).ok, false);
  buy(S, 'P', B, B.shares * .01); tick(S, 1); assert.ok(groupStake(S, 'P', B) < .001, 'breach is unwound'); clean(S);
});

test('crossing 5% is disclosed within a week and moves the price once', () => {
  const S = world(), B = plain(S, 200, 3000)[4]; buy(S, 'P', B, B.shares * .055); const n0 = S.news.length, px = B.px; tick(S, 4); assert.ok(!S.news.slice(n0).some((n) => n.key === 'stake_13d' && n.cos.includes(B.id))); tick(S, 2);
  assert.equal(S.news.slice(n0).filter((n) => n.key === 'stake_13d' && n.cos.includes(B.id)).length, 1); assert.ok(B.px > px); const f = B.flow; tick(S, 10); assert.equal(B.flow, f);
  near(D.unaffected(S, B), px, .01, 'the bump is not part of the unaffected price');
});

test('swallowing the pill: warned, then diluted; selling back in time cures it', () => {
  for (const cure of [true, false]) {
    const S = world(), B = plain(S, 200, 3000)[5]; B.def.pill = .15; near(D.pillRoom(S, 'P', B), .15 * B.shares); buy(S, 'R07', B, B.shares * .05); buy(S, 'P', B, B.shares * .16); const n = B.shares, px = B.px, r7 = pos(S, 'R07', B.id); assert.equal(D.pillRoom(S, 'P', B), 0); tick(S); assert.ok(S.inbox.some((m) => m.acts.some((a) => a.act.type === 'deal.cure')));
    if (cure) { assert.ok(act(S, { type: 'deal.cure', co: B.id }).ok); tick(S, 4); assert.equal(B.shares, n); assert.ok(groupStake(S, 'P', B) <= .15); }
    else { tick(S, 4); near(B.shares, n * 1.84, 1e-6); near(groupStake(S, 'P', B), .16 / 1.84, 1e-6); near(pos(S, 'R07', B.id), r7 * 2, 1e-9); assert.ok(B.px < px * .62); }
    clean(S);
  }
  const S = world(), B = plain(S, 200, 3000)[5]; B.def.pill = .15; buy(S, 'R05', B, -B.shares * .02); buy(S, 'P', B, B.shares * .16); const f = publicFloat(B); tick(S, 5); near(publicFloat(B), 2 * f, 1e-6, 'lenders of stock are owed the new shares too'); clean(S);
});

test('a pill stops a tender until the board gives way or is replaced', () => {
  const S = world(), B = plain(S, 200, 2500)[2]; B.def.pill = .15; const r = act(S, { type: 'deal.tender', co: B.id, premium: .6 }); assert.ok(r.ok, r.msg); const d = r.deal; assert.ok(D.previewDeal(S, { ...D.dealSpec(S, d.id) }).defences.some((x) => x.id === 'pill'));
  d.board = 'against'; d.bd = null; d.hsr = { status: 'cleared', day: S.day }; d.exp = S.day; B.ceo.loyal = 1; d.press = -20; S.day--; tick(S); assert.ok(S.deals.includes(d)); assert.ok(d.exp > S.day); assert.notEqual(B.ctrl, 'P');
  d.board = 'for'; d.exp = S.day; tick(S); assert.equal(B.ctrl, 'P'); clean(S);
});

test('proxy fights: eight per cent to enter, two wins for a staggered board', () => {
  const S = world(), B = plain(S, 100, 1500)[3]; B.def.stag = true; assert.equal(D.previewProxy(S, { by: 'P', tgt: B.id }).ok, false); buy(S, 'P', B, B.shares * .20); B.ceo.skill = -1; B.pw = B.pw.map((p, i) => p * (i < B.pw.length - 2 ? 3 : 1));
  const win = () => { const v = D.previewProxy(S, { by: 'P', tgt: B.id }); assert.ok(v.ok, v.why); const r = act(S, { type: 'deal.proxy', co: B.id }); assert.ok(r.ok, r.msg); r.deal.vote = S.day; r.deal.exp = S.day; for (const k of Object.keys(B.holders)) if (k !== 'P') r.deal.hold[k] = 1; return JSON.stringify(S); };
  let S2 = null; const js = win(); for (let i = 0; i < 60 && !S2; i++) { const X = JSON.parse(js); X.rng = (X.rng + i * 104729) >>> 0; tick(X); if (D.pastDeals(X).at(-1).out === 'done') S2 = X; } assert.ok(S2, 'won once'); const C = S2.cos[B.id];
  assert.notEqual(C.ctrl, 'P', 'one class is not control'); assert.equal(D.previewProxy(S2, { by: 'P', tgt: C.id }).ok, false, 'must wait for the next annual meeting'); S2.day += 261; const r = act(S2, { type: 'deal.proxy', co: C.id }); assert.ok(r.ok, r.msg); r.deal.vote = S2.day; const js2 = JSON.stringify(S2); let done = false;
  for (let i = 0; i < 60 && !done; i++) { const X = JSON.parse(js2); X.rng = (X.rng + i * 104729) >>> 0; tick(X); if (X.cos[B.id].ctrl === 'P') { done = true; clean(X); assert.equal(X.cos[B.id].boardBy, 'P'); } } assert.ok(done, 'second win takes the board');
});

test('concentration: leaders are presumed guilty, small neighbours are not', () => {
  const S = world(), L = D.marketShares(S, 'HOSP'); near(L.rows.reduce((a, r) => a + r.share, 0) + L.fringe, 1, 1e-9); const [a, b] = L.rows, x = D.antitrustRisk(S, a.id, b.id), bs = S.cos[b.id];
  near(x.hhi1 - x.hhi0, x.delta, 1e-9); if (bs.ind === 'HOSP') assert.equal(x.level, 'high'); assert.ok(x.block > .1); const tiny = plain(S, 5, 80); let low = 0; for (let i = 1; i < 8; i++) if (['none', 'low'].includes(D.antitrustRisk(S, tiny[0].id, tiny[i].id).level)) low++; assert.ok(low >= 6); assert.equal(typeof D.hhi(S, 'HOSP'), 'number');
  // and a block costs the bidder its reverse fee
  const A = plain(S, 4000, 60000)[0], B = plain(S, 200, 900)[0]; A.cash += 5000; const r = D.startDeal(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .5 }); assert.ok(r.ok, r.msg); r.deal.press = 30; tick(S, 6); assert.equal(r.deal.stage, 'vote'); r.deal.anti = { ...r.deal.anti, block: 1, remedy: 0 }; r.deal.hsr = { status: 'second', day: S.day + 1 }; const c = B.cash, p = A.cash; tick(S); assert.ok(!S.deals.length); assert.ok(B.cash > c); near(p - A.cash, B.cash - c, 1e-9); clean(S); assert.equal(B.deal, null);
});

test('merger arbitrage: a spread while it is pending, a hole when it breaks', () => {
  const S = world(), A = plain(S, 8000, 60000)[0], B = plain(S, 200, 900)[1]; A.cash += 8000; const px0 = B.px, r = D.startDeal(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .35 }); assert.ok(r.ok, r.msg); assert.equal(B.px, px0, 'private approaches do not move the tape'); assert.equal(B.deal, null); r.deal.press = 30; tick(S, 5);
  assert.equal(B.deal, r.deal.id); const v = D.offerVal(S, r.deal), sp = D.dealSpread(S, r.deal); assert.ok(B.px > px0 * 1.2 && B.px < v, `${px0} ${B.px} ${v}`); assert.ok(sp.gross > 0 && sp.gross < .2 && sp.down < -.1); near(sp.implied, r.deal.odds, .15); near(H.dealPx(S, B, D.standalone(S, B)), B.px, 1e-9);
  const c = B.cash, q = D.dropDeal(S, r.deal.id); assert.ok(q.ok && q.fee > 0); near(B.cash - c, q.fee, 1e-9); assert.ok(B.px < px0 * 1.12); assert.equal(B.deal, null); clean(S);
});

test('previews and quotes change nothing', () => {
  const S = world(), B = plain(S, 300, 3000)[0], A = plain(S, 5000, 60000)[0]; buy(S, 'P', B, B.shares * .1); const js = JSON.stringify(S);
  for (const spec of [{ kind: 'tender', by: 'P', tgt: B.id, premium: .3 }, { kind: 'tender', by: 'P', tgt: B.id, premium: .3, pct: 51 }, { kind: 'lbo', by: 'P', tgt: B.id, premium: .3 }, { kind: 'merger', by: 'P', tgt: B.id, premium: .3 }, { kind: 'merger', by: A.id, tgt: B.id, premium: .3, mix: { cash: .5 } }, { kind: 'merger', by: A.id, tgt: B.id, premium: .3, keepSeparate: true }, { kind: 'proxy', by: 'P', tgt: B.id }]) {
    const p = D.previewDeal(S, spec); assert.ok(p.ok, `${JSON.stringify(spec)} ${p.why}`); assert.ok(p.odds > 0 && p.odds < 1); assert.ok(p.timeline.length && Array.isArray(p.warnings)); assert.ok(!/NaN|Infinity/.test(JSON.stringify(p, (k, v) => (typeof v === 'number' && !isFinite(v) ? 'NaN' : v))), JSON.stringify(spec));
    D.finPlan(S, spec); D.tenderOdds(S, spec); D.voteOdds(S, spec); D.boardView(S, spec); D.dealOdds(S, spec);
  }
  D.previewGreenmail(S, B.id); D.previewDefend(S, B.id); D.antitrustRisk(S, A.id, B.id); D.hhi(S, 'SOFT'); D.fairPx(S, B); D.unaffected(S, B); D.pillRoom(S, 'P', B); D.standstill(S, 'P', B.id); assert.equal(JSON.stringify(S), js);
});

test('nonsense is refused politely and leaves no trace', () => {
  const S = world(), B = plain(S, 300, 3000)[0], js = JSON.stringify(S), bad = [NaN, -5, 0, Infinity, '12', null, {}];
  for (const px of bad) for (const type of ['deal.tender', 'deal.merge', 'deal.lbo']) { const r = act(S, { type, co: B.id, px }); assert.equal(r.ok, false); assert.equal(typeof r.msg, 'string'); }
  for (const a of [{ type: 'deal.tender' }, { type: 'deal.tender', co: 'NOPE', premium: .3 }, { type: 'deal.tender', co: B.id, premium: .3, pct: 20 }, { type: 'deal.merge', co: B.id, premium: .3, mix: { cash: 0 } }, { type: 'deal.merge', co: B.id, premium: .3, mix: { cash: NaN } }, { type: 'deal.lbo', co: B.id, premium: .3, debt: -1 }, { type: 'deal.proxy', co: B.id }, { type: 'deal.raise', deal: 'x', px: 9 }, { type: 'deal.drop' }, { type: 'deal.answer', deal: 'x', yes: true }, { type: 'deal.tenderShares', deal: 'x' }, { type: 'deal.greenmail', co: B.id }, { type: 'deal.greenmail' }, { type: 'deal.defend', co: B.id, how: 'pill' }, { type: 'deal.defend', co: 'zz', how: 'pill' }, { type: 'deal.extend', deal: 'x', days: NaN }, { type: 'deal.remedy', deal: 'x' }, { type: 'deal.cure', co: 'x' }]) { const r = act(S, a); assert.equal(r.ok, false, JSON.stringify(a)); assert.equal(typeof r.msg, 'string'); }
  for (const x of [null, {}, { kind: 'lbo' }, { kind: 'tender', by: 'nobody', tgt: B.id, px: 1 }, { kind: 'tender', by: 'F01', tgt: B.id, px: 50 }]) { assert.equal(D.startDeal(S, x).ok, false); assert.equal(D.previewDeal(S, x).ok, false); D.tenderOdds(S, x); D.boardView(S, x); D.dealOdds(S, x); }
  S.ents.P.cash = 1; assert.equal(D.startDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .3 }).ok, false); S.ents.P.cash = 30000; assert.equal(JSON.stringify(S), js);
});

test('the player answers for companies the player controls, and tenders shares elsewhere', () => {
  const S = world(), [B, C] = plain(S, 200, 900), A = plain(S, 8000, 60000)[0]; A.cash += 9000; buy(S, 'P', B, B.shares * .55); buy(S, 'P', C, C.shares * .08);
  const r = D.startDeal(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .5 }); assert.ok(r.ok, r.msg); const m = S.inbox.at(-1); assert.equal(m.acts[0].act.type, 'deal.answer'); assert.equal(D.boardView(S, r.deal).odds, null); assert.ok(act(S, { ...m.acts[0].act }).ok); assert.equal(r.deal.board, 'for'); assert.equal(r.deal.stage, 'vote'); assert.equal(r.deal.hold.P, 1, 'signing commits your own shares'); assert.ok(D.voteOdds(S, r.deal).odds > .99);
  const q = D.startDeal(S, { kind: 'tender', by: 'R06', tgt: C.id, px: C.px * 1.4, hostile: true }); assert.ok(q.ok || /short|needs/.test(q.msg), q.msg); if (q.ok) { const o = D.tenderOdds(S, q.deal), l = S.inbox.at(-1); assert.equal(l.acts[0].act.type, 'deal.tenderShares'); assert.ok(act(S, l.acts[0].act).ok); assert.ok(D.tenderOdds(S, q.deal).odds >= o.odds); assert.equal(q.deal.hold.P, 1); }
  assert.ok(act(S, { type: 'deal.defend', co: B.id, how: 'chute' }).ok); assert.equal(act(S, { type: 'deal.drop', deal: r.deal.id }).ok, false); clean(S);
});

test('defences do what they say and keep the books straight', () => {
  for (const how of ['pill', 'crown', 'buyback', 'chute', 'knight']) {
    const S = world(), B = plain(S, 400, 3000, (c) => c.segs.length > 1)[0], R = D.startDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .3 }); assert.ok(R.ok, R.msg); const o = D.previewDefend(S, B.id).find((x) => x.how === how); assert.ok(o.ok, `${how}: ${o.why}`); const n = B.shares, seg = B.segs.length, r = act(S, { type: 'deal.defend', co: B.id, how, ai: true, as: B.id }); assert.ok(r.ok, r.msg); clean(S);
    if (how === 'pill') assert.equal(B.def.pill, .15); if (how === 'crown') assert.equal(B.segs.length, seg - 1); if (how === 'buyback') assert.ok(B.shares < n);
  }
});

test('when the credit window shuts, the buyer pays for the promise', () => {
  const S = world(), B = plain(S, 500, 4000, (c) => totalDebt(S, c) > 50)[0], r = D.startDeal(S, { kind: 'lbo', by: 'P', tgt: B.id, premium: .4 }); assert.ok(r.ok, r.msg); hurry(S, r.deal); r.deal.signed = S.day; S.mac.cr = 6; B.h = .4; S.mac.crL = Math.log(6); const c = B.cash, p = S.ents.P.cash, v = D.offerVal(S, r.deal) * B.shares; r.deal.debt = r.deal.fin.debt = v * 1.5; B.sent = -1;
  tick(S, 30); assert.ok(!S.deals.length); assert.match(D.pastDeals(S).at(-1).why, /financing failed/); near(p - S.ents.P.cash, v * D.RULES.reverseFee, 1e-6); near(B.cash - c, v * D.RULES.reverseFee, 1e-6); assert.equal(B.ctrl, null); clean(S);
});

test('portable debt stays put; everything else is called', () => {
  const S = world(), B = plain(S, 300, 4000, (c) => totalDebt(S, c) > 40 && c.debt.length > 1)[0]; for (const i of B.debt) S.debts[i].docs.port = true; const ids = B.debt.filter((i) => S.debts[i].face > 0), x = settle(S, { kind: 'lbo', by: 'P', tgt: B.id, premium: .4, debt: 0 }); assert.equal(x.P.called, 0); for (const i of ids) assert.ok(B.debt.includes(i));
  const T = world(), C = T.cos[B.id]; for (const i of C.debt) T.debts[i].docs.port = false; const y = D.finPlan(T, { kind: 'lbo', by: 'P', tgt: C.id, premium: .4 }); assert.ok(y.called > 0); for (const r of y.refi) if (r.how === 'put') assert.equal(r.px, 1.01);
});

test('ninety per cent needs no vote; a minority vote needs the minority', () => {
  const S = world(), [B, C] = plain(S, 150, 900); buy(S, 'P', B, B.shares * .93); const pv = D.previewDeal(S, { kind: 'merger', by: 'P', tgt: B.id, premium: .1 }); assert.ok(pv.ok, pv.why); assert.ok(!pv.timeline.some((t) => /vote/.test(t.label))); const r = act(S, { type: 'deal.merge', co: B.id, premium: .1 }); assert.ok(r.ok, r.msg); tick(S, 12); assert.equal(B.status, 'private'); clean(S);
  buy(S, 'P', C, C.shares * .6); const px = D.fairPx(S, C) * .97, a = D.previewDeal(S, { kind: 'merger', by: 'P', tgt: C.id, px }), b = D.previewDeal(S, { kind: 'merger', by: 'P', tgt: C.id, px, mom: true }), risk = (p) => +(/suit (\d+)%/.exec(p.warnings.join(' '))?.[1] ?? 0); assert.equal(a.holders.odds, 1); assert.ok(b.holders.odds < 1); assert.ok(risk(b) < risk(a));
});

test('short sellers, cross-holdings and subsidiaries survive every kind of closing', () => {
  for (const spec of [{ mix: { cash: 1 } }, { mix: { cash: 0 } }, { mix: { cash: .4 } }, { keepSeparate: true }]) {
    const S = world(), A = plain(S, 5000, 60000)[1], B = plain(S, 200, 900)[2], C = plain(S, 30, 150)[0]; A.cash += 6000; B.cash += 400;
    buy(S, 'P', B, -B.shares * .03); buy(S, 'R09', B, B.shares * .05); buy(S, B.id, C, C.shares * .6); buy(S, B.id, A, A.shares * .001); buy(S, A.id, B, B.shares * .02); C.par = B.id; clean(S); assert.equal(C.ctrl, B.id); const p0 = S.ents.P.cash, q = pos(S, 'P', B.id), sh = A.shares, inA = pos(S, B.id, A.id);
    const x = settle(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .4, ...spec }); assert.equal(B.short, 0); const c = spec.mix ? spec.mix.cash : 1; near(S.ents.P.cash - p0, q * x.v * c, 1e-3, 'short pays the deal price'); if (c < 1) assert.ok(pos(S, 'P', A.id) < 0, 'short carries into the acquirer');
    assert.equal(C.ctrl, A.id); if (!spec.keepSeparate) { assert.equal(C.par, A.id); assert.ok(pos(S, A.id, C.id) > 0); near(A.shares, sh + x.P.issued - inA, 1e-9, 'own shares cancelled'); }
  }
  for (const kind of ['lbo', 'tender']) { const S = world(), B = plain(S, 200, 900)[2]; buy(S, 'R09', B, -B.shares * .04); buy(S, 'R05', B, B.shares * .07); buy(S, 'P', B, B.shares * .1); const r = S.ents.R09.cash, q = pos(S, 'R09', B.id), x = settle(S, { kind, by: 'P', tgt: B.id, premium: .4 }); assert.equal(B.short, 0); near(S.ents.R09.cash - r, q * x.v, 1e-9); near(pos(S, 'P', B.id), B.shares, 1e-9); }
});

test('pac-man: the target bids for the bidder', () => {
  const S = world(), A = plain(S, 300, 1500)[4], B = plain(S, 300, 900).filter((c) => c !== A)[0]; A.cash += 4000; B.cash += 9000; for (const c of [A, B]) c.px = D.standalone(S, c); const r = D.startDeal(S, { kind: 'tender', by: A.id, tgt: B.id, premium: .3, hostile: true }); assert.ok(r.ok, r.msg);
  const q = D.defend(S, B, 'pacman', r.deal); assert.ok(q.ok, q.msg); const d = S.deals.at(-1); assert.equal(d.by, B.id); assert.equal(d.tgt, A.id); assert.equal(d.pct, .51); hurry(S, d); d.cash *= 2; d.px *= 2; tick(S); assert.equal(A.ctrl, B.id, JSON.stringify([d.log, D.pastDeals(S)])); tick(S); clean(S); assert.equal(S.deals.length, 0, 'and the first bid dies of embarrassment');
});

test('the odds on the screen are the odds in the engine', () => {
  const S = world(), B = plain(S, 300, 2500)[1], r = D.startDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .27 }); assert.ok(r.ok, r.msg); const d = r.deal; d.board = 'pending'; d.bd = null; d.hsr = { status: 'cleared', day: S.day }; d.d0 = S.day - 19; d.exp = S.day + 1; const o = (S.day++, D.tenderOdds(S, d).odds); S.day--; const js = JSON.stringify(S); let hit = 0; const n = 90;
  for (let i = 0; i < n; i++) { const X = JSON.parse(js); X.rng = (X.rng + i * 2654435) >>> 0; tick(X); if (X.cos[B.id].ctrl === 'P') hit++; } assert.ok(Math.abs(hit / n - o) < .16, `said ${o}, got ${hit / n}`);
});

// A world with these companies and nobody else in it, whose prices all move as they do in the game, a hundred lives a few seconds. Rivals and knights are mostly financiers, whose part ai.js plays and these tests leave out.
const among = (W, L) => {
  const all = [...Object.values(W.ents), ...L.map((i) => W.cos[i])]; for (const e of Object.values(W.ents)) if (e.kind === 'raider') e.bust = W.day;
  for (const i of W.order.filter((x) => !L.includes(x))) { for (const x of W.cos[i].debt) { delete W.debts[x]; for (const e of all) if (e.port) delete e.port.debt[x]; } for (const e of all) if (e.port) delete e.port.eq[i]; delete W.cos[i]; }
  W.order = [...L].sort(); W.suits = []; W.cases = []; W.news = []; for (const c of L.map((i) => W.cos[i])) for (const h of Object.keys(c.holders)) if (!W.ents[h] && !W.cos[h]) moveShares(W, h, c, -c.holders[h], c.px); W.ents.P.cash = 1e6; clean(W); return JSON.stringify(W); };
const bidding = (js, lives, terms, by = 'P') => { let n = 0, said = 0, got = 0; for (let z = 0; z < lives; z++) { const S = JSON.parse(js), M = []; S.rng = (z * 104729 + 5) >>> 0; for (const id of S.order) { const sp = { kind: 'tender', by, tgt: id, pct: .51, ...terms }, p = D.previewDeal(S, sp); if (!p.ok) continue; const r = D.startDeal(S, sp); assert.ok(r.ok, r.msg); M.push(r.deal); said += by === 'P' ? p.odds : r.deal.odds; } for (let k = 0; k < 70 && M.some((d) => S.deals.includes(d)); k++) step(S); n += M.length; got += M.filter((d) => d.stage === 'done').length; } return { n, said: said / n, got: got / n }; };
test('a tender comes off as often as its odds say, extensions, pills and refusals included', () => {
  const W = world(), js = among(W, plain(W, 150, 2500).slice(0, 72).map((c) => c.id));
  for (const [premium, hostile, lo, hi] of [[.1, false, -.13, .13], [.18, false, -.12, .12], [.18, true, -.05, .32]]) { const { n, said, got } = bidding(js, 4, { premium, hostile }); // no knight comes here, so a hostile bid does better than its odds
    assert.ok(n > 80, String(n)); assert.ok(got - said > lo && got - said < hi, `${premium} ${hostile ? 'hostile' : 'friendly'}: said ${said.toFixed(2)}, got ${got.toFixed(2)}`); }
});
// The forty small companies that are cheapest against what bankers call fair, which is what somebody who picks for himself picks. Quoted without the time until the count, these came to 97%, and 86% closed.
test('a tender for a company one would pick is quoted for what the price may do before the count', () => {
  const W = world(), js = among(W, plain(W, 60, 2500).sort((a, b) => D.fairPx(W, b, false) / b.px - D.fairPx(W, a, false) / a.px).slice(0, 40).map((c) => c.id)), { n, said, got } = bidding(js, 8, { premium: .25, hostile: false });
  assert.ok(n > 250, String(n)); assert.ok(Math.abs(said - got) < .06, `said ${said.toFixed(3)}, got ${got.toFixed(3)} of ${n}`);
});

// Somebody else's hostile bid, which the merger page quotes and arbitrageurs buy on. A refused bidder pays what the board asks as often as not. Nobody is here to top it, so it does a little better than its odds.
test('the odds on other people\'s hostile tenders know that a refused bidder usually has another price in him', () => {
  const W = world(), js = among(W, plain(W, 150, 2500).slice(0, 72).map((c) => c.id)); let n = 0, said = 0, got = 0;
  for (const by of ['R01', 'R03', 'R07']) { const w = JSON.parse(js); Object.assign(w.ents[by], { bust: null, cash: 1e6 }); const r = bidding(JSON.stringify(w), 1, { premium: .3, hostile: true, pct: 1 }, by); n += r.n; said += r.said * r.n; got += r.got * r.n; }
  assert.ok(n > 150, String(n)); assert.ok(said / n > .66, `the quote knows it: ${(said / n).toFixed(2)}, and .60 before it did`); assert.ok((got - said) / n > -.05 && (got - said) / n < .22, `said ${(said / n).toFixed(2)}, got ${(got / n).toFixed(2)} of ${n}`); // four worlds, on this engine and the one before: 69 to 75 said, 84 to 93 got. In a real market somebody tops one in seven, and it comes out even
});

test('a buyout is quoted as the board times what follows a signature, and holders vote on what their board has signed', () => {
  const S = world(); let n = 0; for (const B of plain(S, 60, 2500).slice(0, 12)) { const X = JSON.parse(JSON.stringify(S)), r = D.startDeal(X, { kind: 'lbo', by: 'P', tgt: B.id, premium: .12 }); if (!r.ok) continue; const d = r.deal, bv = D.boardView(X, d).odds, all = D.dealOdds(X, d); d.board = 'for'; near(all, bv * D.dealOdds(X, d), .01, B.id); n++; } assert.ok(n > 5, String(n));
});

test('a buyout the board has agreed to can still be topped, and the odds say so', () => { // counted over 784 scripted buyouts: topped as often as gatecrash() says, signed or not
  const S = world(); let n = 0; for (const B of plain(S, 60, 2500)) { const X = JSON.parse(JSON.stringify(S)), r = D.startDeal(X, { kind: 'lbo', by: 'P', tgt: B.id, premium: .3 }); if (!r.ok) continue; const d = r.deal, co = X.cos[B.id]; d.board = 'for'; const g = gatecrash(X, co, D.offerVal(X, d), d.p0, d); if (g < .15) continue; n++; const o = D.dealOdds(X, d); assert.ok(o < 1 - g, `${B.id}: said ${o}, with a ${g} chance of a rival`); if (n > 7) break; } assert.ok(n > 3, String(n));
});

test('every extension used up shortens the odds, and a second look at a price costs a rival nothing', () => {
  const S = world(), B = plain(S, 200, 2500)[2], d = bid(S, B, { premium: .15 }); d.hsr = { status: 'cleared', day: S.day }; d.board = 'against'; B.def.pill = .15; const at = (ext) => { d.ext = ext; return D.dealOdds(S, d); }; const a = at(0), b = at(2), c = at(3); assert.ok(a > b && b > c && c > 0, [a, b, c].join());
  d.kind = 'merger'; d.stage = 'talks'; assert.ok(D.dealOdds(S, d) < .05, 'a refused letter does not answer itself');
});

test('launching a bid does not change its odds', () => {
  const W = world(), L = plain(W, 100, 3000); let n = 0; for (let i = 0; i < L.length && n < 24; i += 2) for (const [premium, pct, hostile] of [[.35, .51, true], [.5, 1, false]]) {
    const S = world(), a = { co: L[i].id, premium, pct, hostile }, p = D.previewDeal(S, { kind: 'tender', by: 'P', tgt: a.co, ...a, max: false }); if (!p.ok) continue; const r = act(S, { type: 'deal.tender', ...a }); if (!r.ok) continue;
    n++; assert.ok(Math.abs(r.deal.odds - p.odds) < .012, `${a.co} at ${premium}: said ${p.odds}, launched at ${r.deal.odds}`); assert.equal(D.previewDeal(S, { ...D.dealSpec(S, r.id), px: r.deal.px * 1.02 }).hi52, p.hi52); // its own effect on the price is no yardstick
  } assert.ok(n > 15);
});

test('an order left resting in the market buys nothing while the bidder\'s own offer is open', () => {
  const S = world(), B = plain(S, 200, 1500)[0], o = placeOrder(S, { eid: 'P', co: B.id, side: 1, q: B.shares * .02, part: .2 }), p = D.previewDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .3 }); assert.ok(p.warnings.some((w) => /14e-5/.test(w)));
  step(S); const had = o.done; assert.ok(had > 0); assert.ok(act(S, { type: 'deal.tender', co: B.id, premium: .3 }).ok); for (let i = 0; i < 5; i++) step(S); assert.equal(o.done, had); assert.ok(S.orders.includes(o)); for (const d of [...S.deals]) if (d.tgt === B.id) D.dropDeal(S, d.id, 'test'); step(S); assert.ok(o.done > had || !S.orders.includes(o)); clean(S);
});

test('during its own tender a bidder buys no blocks, no notes that convert and no new shares either', () => {
  const S = world(), who = Object.values(S.ents).find((e) => e.kind === 'raider').id, B = plain(S, 200, 1500, (c) => !c.holders[who] && publicFloat(c) > c.shares * .9)[0]; buy(S, who, B, B.shares * .06); const id = Object.keys(S.debts).find((i) => S.debts[i].co === B.id && S.debts[i].kind !== 'RCF' && (S.debts[i].holders.ST || 0) > 1), N = S.debts[id], ask = { eid: 'P', co: B.id, from: who, q: B.shares * .01 };
  assert.ok(!/14e-5/.test(T.quoteBlock(S, ask).msg)); assert.ok(T.previewDebt(S, { debt: id, face: 1 }).ok); assert.ok(act(S, { type: 'deal.tender', co: B.id, premium: .3 }).ok); const d = S.deals.find((x) => x.tgt === B.id); assert.ok(d.announced && d.stage === 'open');
  const J = JSON.stringify(S), no = (r) => { assert.equal(r.ok, false); assert.match(r.msg, /14e-5/); }; no(T.quoteBlock(S, ask)); no(act(S, { type: 'block.buy', co: B.id, from: who, q: B.shares * .01 })); assert.ok(T.previewDebt(S, { debt: id, face: 1 }).ok, 'plain notes are not the shares'); N.conv = { px: B.px * 1.3 }; no(T.previewDebt(S, { debt: id, face: 1 })); no(act(S, { type: 'debt.trade', debt: id, face: 1 })); N.conv = null; assert.equal(JSON.stringify(S), J);
  B.ctrl = 'P'; no(T.previewContribute(S, { co: B.id, amt: 5 }));
});

test('a deal can be drawn up before the first bell', () => {
  const S = newGame({ seed: 'dawn', years: 0 }); S.ents.P.cash = 5000; const B = plain(S, 200, 1500)[0], p = D.previewDeal(S, { kind: 'lbo', by: 'P', tgt: B.id, premium: .35 }); assert.ok(p.ok, p.why); for (const k of ['debt', 'maxDebt', 'cashClose', 'odds', 'nw1']) assert.ok(Number.isFinite(p[k]), k);
  assert.ok(act(S, { type: 'deal.lbo', co: B.id, premium: .35 }).ok); assert.ok(Number.isFinite(S.ents.P.cash)); clean(S);
});

// ---------- regressions from the review ----------
const bid = (S, B, o = {}) => { const r = act(S, { type: 'deal.tender', co: B.id, premium: .4, ...o }); assert.ok(r.ok, r.msg); return r.deal; };
const open = (S, d) => S.inbox.filter((m) => m.deal === d.id && !m.done && m.acts?.length);

test('a majority bought in one order still swallows the pill, and cannot redeem it afterwards', () => {
  const S = world(), B = plain(S, 200, 3000)[5]; B.def.pill = .15; buy(S, 'P', B, B.shares * .505); assert.equal(B.ctrl, 'P'); assert.equal(D.pillRoom(S, 'P', B), 0); tick(S); assert.ok(S.inbox.some((m) => m.acts.some((a) => a.act.type === 'deal.cure')), 'three days to cure');
  const r = act(S, { type: 'deal.defend', co: B.id, how: 'redeem' }); assert.equal(r.ok, false); assert.match(r.msg, /before you had the board/); tick(S, 4); near(groupStake(S, 'P', B), .505 / 1.495, 1e-6); assert.notEqual(B.ctrl, 'P'); clean(S);
  const T = world(), C = T.cos[B.id]; buy(T, 'P', C, C.shares * .55); tick(T); C.def.pill = .15; T.day += 10; buy(T, 'P', C, C.shares * .05); tick(T, 6); near(groupStake(T, 'P', C), .6, 1e-9, 'a pill does not bite whoever already ran the board');
});

test('walking away from an announced bid costs belief, and leaving for cause does not', () => {
  const S = world(), L = plain(S, 200, 2500), [A, B, C] = L, jump = (co) => { const p0 = co.px, d = bid(S, co, { premium: .5 }); return [d, co.px / p0 - 1]; }; assert.equal(D.credence(S, 'P'), 1);
  const [d1, j1] = jump(A), V = D.previewDrop(S, d1.id); assert.equal(V.excuse, null); assert.equal(V.cred1, .5); assert.ok(V.warnings.length); assert.equal(V.heat, 0); const r1 = act(S, { type: 'deal.drop', deal: d1.id }); near(r1.cred, V.cred1, 1e-9); assert.match(r1.msg, /50% as seriously/);
  const h0 = S.ents.P.heat || 0, pv = D.previewDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .5 }); assert.equal(pv.belief, .5); assert.ok(pv.warnings.some((w) => /walked away/.test(w))); assert.ok(pv.board.parts.some((p) => p.k === 'cred' && p.v < 0));
  const [d2, j2] = jump(B); assert.ok(j2 < j1 * .75, `${j2} after ${j1}`); const W = D.previewDrop(S, d2.id); assert.ok(W.heat > 0); act(S, { type: 'deal.drop', deal: d2.id }); assert.ok(S.ents.P.heat > h0); near(D.credence(S, 'P'), .25, 1e-9); const T = JSON.parse(JSON.stringify(S)); T.day += 600; assert.equal(D.credence(T, 'P'), 1, 'forgotten in two years');
  const d3 = bid(S, C); d3.free = true; assert.ok(D.previewDrop(S, d3.id).excuse); act(S, { type: 'deal.drop', deal: d3.id }); near(D.credence(S, 'P'), .25, 1e-9); clean(S);
  const E = plain(S, 200, 2500)[5]; buy(S, 'P', E, E.shares * .04); const d5 = bid(S, E); d5.defs = ['pill']; assert.ok(D.previewDrop(S, d5.id).excuse); buy(S, 'P', E, -E.shares * .04); const X = D.previewDrop(S, d5.id); assert.ok(X.sold && !X.excuse && X.heat > 6, 'selling into your own offer spoils every excuse'); S.deals = S.deals.filter((d) => d !== d5); E.deal = null;
  const d4 = bid(S, plain(S, 200, 2500)[3]); hurry(S, d4); tick(S); assert.equal(D.pastDeals(S).at(-1).out, 'done'); assert.ok(D.credence(S, 'P') > .4, 'closing one restores some of it'); clean(S);
});

test('a rival bid changes your odds on the day, closes the letters it makes stale, and gives them back when it goes', () => {
  const S = world(), B = plain(S, 200, 1200)[2], d = bid(S, B); tick(S, 2); const o = d.odds; assert.ok(o > .3, String(o)); S.ents.R06.cash += 9000; const r = D.startDeal(S, { kind: 'tender', by: 'R06', tgt: B.id, px: D.offerVal(S, d) * 1.12, hostile: true }); assert.ok(r.ok, r.msg);
  assert.ok(d.odds < .35 && d.odds < o * .5, `${d.odds} after ${o}`); near(d.odds, D.dealOdds(S, d), .02); const a = open(S, d).find((m) => /topped/.test(m.subj)); assert.ok(a); D.raiseOffer(S, r.deal.id, r.deal.px * 1.05); assert.ok(a.done && a.lapsed, 'the first letter quoted a dead price'); assert.equal(open(S, d).filter((m) => /topped/.test(m.subj)).length, 1);
  assert.ok(act(S, { type: 'deal.raise', deal: d.id, px: d.px * 1.02 }).ok); assert.equal(open(S, d).filter((m) => /topped/.test(m.subj)).length, 1, 'a raise that does not top the rival leaves the question open');
  D.dropDeal(S, r.deal.id, 'the bidder failed'); near(d.odds, D.dealOdds(S, d), .02); assert.ok(d.odds > o * .8); assert.equal(open(S, d).filter((m) => /topped/.test(m.subj)).length, 0); assert.equal(D.credence(S, 'P'), 1);
});

test('letters that quote an old price close when the price or the answer changes', () => {
  const S = world(), B = plain(S, 200, 2500)[2], d = bid(S, B, { premium: .1 }); B.ceo.loyal = 1; d.press = -20; d.bd = S.day; S.day--; tick(S); const no = open(S, d).find((m) => /says no/.test(m.subj)); assert.ok(no); assert.equal(d.odds > 0, true); const i = no.acts.findIndex((a) => a.act.type === 'deal.raise');
  const r = act(S, { type: 'inbox.answer', id: no.id, i }); assert.ok(r.ok, r.msg); assert.ok(no.done && !no.lapsed && no.chosen === i, 'answered, not overtaken'); d.press = -40; tick(S, 4); const no2 = open(S, d).find((m) => /says no/.test(m.subj)); assert.ok(no2); assert.ok(act(S, { type: 'deal.raise', deal: d.id, px: d.px * 1.2 }).ok); assert.ok(no2.done && no2.lapsed);
  d.press = 40; d.board = 'pending'; d.bd = S.day; d.log.push({ d: S.day, t: '' }); tick(S); assert.equal(d.board, 'for'); assert.ok(!open(S, d).some((m) => m.acts.some((a) => a.act.type === 'deal.raise')));
  const C = plain(S, 200, 900)[4]; buy(S, 'P', C, C.shares * .04); S.ents.R06.cash += 9000; const x = D.startDeal(S, { kind: 'tender', by: 'R06', tgt: C.id, premium: .3, hostile: true }); assert.ok(x.ok, x.msg); const m1 = open(S, x.deal)[0]; assert.equal(act(S, { ...m1.acts[1].act }).ok, true); assert.ok(m1.done, 'answered on the deal page'); D.raiseOffer(S, x.deal.id, x.deal.px * 1.1); const m2 = open(S, x.deal)[0]; assert.ok(m2 && m2 !== m1 && m2.body.includes(D.offerVal(S, x.deal).toFixed(2)), 'a better price is a new question'); act(S, { type: 'deal.drop', deal: d.id }); assert.equal(open(S, d).length, 0); clean(S);
});

test('the preview of a raise is the raise, even while the target is swapping its debt', () => {
  const S = world(), B = plain(S, 200, 2500)[2], d = bid(S, B, { premium: .15 }); d.hsr = { status: 'cleared', day: S.day }; tick(S, 3); for (const [board, k] of [['against', 1.1], ['against', 1.25], ['for', 1.1]]) { d.board = board; d.bd = null; const p = D.previewDeal(S, { ...D.dealSpec(S, d.id), px: d.px * k }); assert.ok(p.ok, p.why); assert.equal(p.cashNow, 0); assert.ok(act(S, { type: 'deal.raise', deal: d.id, px: d.px * k }).ok); near(p.odds, d.odds, .03, board); near(p.cashClose, d.fin.cheque, 1e-6); }
  assert.match(D.previewDeal(S, { ...D.dealSpec(S, d.id), px: d.px * .9 }).why, /already/); assert.ok(D.previewDeal(S, D.dealSpec(S, d.id)).odds > 0, 'the offer as it stands can still be looked at');
  S.lmts.push({ id: 'L0', co: B.id, kind: 'uptier', by: B.id, stage: 'soliciting', done: false, d0: S.day, exp: S.day + 20, spec: {}, signed: {}, refused: {}, tbl: {}, log: [] }); assert.equal(D.previewDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .5 }).ok, false); const p = D.previewDeal(S, { ...D.dealSpec(S, d.id), px: d.px * 1.05 }); assert.ok(p.ok, p.why); assert.ok(act(S, { type: 'deal.raise', deal: d.id, px: d.px * 1.05 }).ok);
});

test('a company made to overpay for its controller\'s property is warned about, reported and sued over', () => {
  let suits = 0; for (let k = 0; k < 4; k++) {
    const S = world(); S.rng = (S.rng + k * 7919) >>> 0; const A = plain(S, 3000, 40000)[k], B = plain(S, 60, 400)[k]; noFees(B); A.cash += 8000; buy(S, 'P', A, A.shares * .51); buy(S, 'P', B, B.shares * .55); const fairly = D.previewDeal(S, { kind: 'merger', by: A.id, tgt: B.id, px: Math.max(B.px, D.fairPx(S, B)) * 1.12 }); assert.equal(fairly.fairness.over, null); assert.ok(!fairly.warnings.some((w) => /more than a stranger/.test(w)));
    const spec = { kind: 'merger', by: A.id, tgt: B.id, px: Math.max(B.px, D.fairPx(S, B)) * 3.5, debt: 0 }, p = D.previewDeal(S, spec), o = p.fairness.over; assert.ok(o && o.dev > 1 && Math.abs(o.minority - .49) < 1e-6, JSON.stringify(o)); assert.ok(p.warnings.some((w) => /more than a stranger/.test(w))); assert.ok(!p.warnings.some((w) => /hold up/.test(w))); const h = S.ents.P.heat || 0;
    settle(S, spec); const s = S.suits.find((x) => x.kind === 'fiduciary' && x.dft === 'P' && x.co === A.id); if (s) { suits++; near(s.amt, o.dmg * 1.5, .02); } assert.ok(S.ents.P.heat > h);
  }
  assert.ok(suits >= 3, `${suits} of 4`); const S = world(), A = plain(S, 3000, 40000)[0], B = plain(S, 60, 400)[0]; A.cash += 8000; assert.equal(D.previewDeal(S, { kind: 'merger', by: A.id, tgt: B.id, premium: 3 }).fairness.over, null, 'strangers may overpay all they like');
});

test('net worth on the day after closing is what the preview said', () => {
  const errs = []; for (const [i, [kind, o]] of [['tender', {}], ['tender', { pct: .51 }], ['lbo', {}], ['freeze', {}], ['merger', {}], ['merger', { mix: { cash: 0 } }], ['merger', { mix: { cash: .5 } }], ['merger', { keepSeparate: true }], ['own', {}], ['tender', { premium: .9 }], ['lbo', { debt: 0 }]].entries()) {
    const S = world(), A = plain(S, 3000, 12000)[i % 3], B = plain(S, 120, 900)[i]; A.cash += 3000; if (kind === 'merger' || kind === 'own') buy(S, 'P', A, A.shares * .52); buy(S, 'P', B, B.shares * (kind === 'freeze' || kind === 'own' ? .55 : .05)); const spec = { kind: kind === 'freeze' || kind === 'own' ? 'merger' : kind, by: kind === 'merger' || kind === 'own' ? A.id : 'P', tgt: B.id, premium: .4, ...o }; for (const c of [A, B]) c.px = D.standalone(S, c);
    const p = D.previewDeal(S, spec); assert.ok(p.ok, p.why); near(p.nw0, netWorth(S, 'P'), 1e-9); assert.match(p.nwText, /net worth/); const r = D.startDeal(S, spec); assert.ok(r.ok, r.msg); hurry(S, r.deal); tick(S); assert.equal(D.pastDeals(S).at(-1).out, 'done'); for (const c of [B, A]) if (c.status !== 'dead') c.px = D.standalone(S, c); errs.push(Math.abs(netWorth(S, 'P') - p.nw1) / Math.max(1, Math.abs(p.nw1 - p.nw0))); assert.ok(errs.at(-1) < .03 || Math.abs(netWorth(S, 'P') - p.nw1) < .0006 * p.nw1, `${kind} ${JSON.stringify(o)}: said ${p.nw1}, got ${netWorth(S, 'P')}`);
  }
});

test('premerger filing comes before the purchase: at 10% for a passive holder, at the dollar line for one with plans', () => {
  assert.equal(D.RULES.hsrSize, 133.9); const S = world(), M = plain(S, 1500, 2400)[0], G = plain(S, 5000, 20000)[0]; near(D.hsrRoom(S, 'P', M), M.shares * .1, 1e-9); near(D.hsrRoom(S, 'P', G), G.shares * .1, 1e-9); assert.equal(D.hsrRoom(S, 'R06', G), Infinity); const js = JSON.stringify(S), q = D.previewHsr(S, 'P', M, M.shares * .15); near(q.now, M.shares * .1, 1e-9); near(q.held, M.shares * .05, 1e-6); assert.ok(q.file && q.fee > 0 && /10%/.test(q.text)); assert.equal(JSON.stringify(S), js);
  buy(S, 'P', G, G.shares * .055); assert.ok(D.hsrRoom(S, 'P', G) > 0); tick(S, 6); assert.equal(D.hsrRoom(S, 'P', G), 0, 'a 13D ends the assumption'); const c = S.ents.P.cash, h = D.hsrHold(S, 'P', G, G.shares * .02); assert.equal(h.now, 0); assert.equal(S.orders.at(-1).id, h.order); near(c - S.ents.P.cash, h.fee, 1e-9); tick(S, 1); assert.ok(S.inbox.some((m) => /Antitrust filing/.test(m.subj) && !/after the event/.test(m.subj))); tick(S, 21); assert.equal(D.hsrRoom(S, 'P', G), Infinity); assert.equal((S.ents.P.heat || 0), 0);
  const T = world(), N = T.cos[M.id]; H.buyRoom(T, 'P', N); placeOrder(T, { eid: 'P', co: N.id, side: 1, q: N.shares * .12, part: .2 }); buy(T, 'P', N, N.shares * .0999); T.orders.at(-1).done = N.shares * .0999; tick(T, 1); assert.ok(T.flags.ma.hsr[N.id].clear > T.day, 'a resting order prompts the filing'); assert.ok(D.hsrRoom(T, 'P', N) < N.shares * .001);
  const F = world(), K = F.cos[M.id], r = act(F, { type: 'deal.file', co: K.id }); assert.ok(r.ok, r.msg); near(D.hsrRoom(F, 'P', K), K.shares * .1, 1e-9); assert.equal(act(F, { type: 'deal.file', co: K.id }).ok, false); tick(F, 22); assert.equal(D.hsrRoom(F, 'P', K), Infinity); buy(F, 'P', K, K.shares * .2); tick(F, 2); assert.ok(!F.inbox.some((m) => /after the event/.test(m.subj))); assert.equal(F.ents.P.heat || 0, 0); clean(F);
  const X = world(), O = X.cos[M.id]; buy(X, 'P', O, O.shares * .13); tick(X, 1); assert.ok(X.inbox.some((m) => /after the event/.test(m.subj))); assert.equal(X.ents.P.heat || 0, 0, 'inadvertent once'); buy(X, 'P', O, O.shares * .02); tick(X, 1); assert.ok(X.ents.P.heat > 0, 'and not twice'); clean(X); const Y = world(), Z = Y.cos[G.id], d = bid(Y, Z, { premium: .3, pct: .51 }); assert.ok(D.hsrRoom(Y, 'P', Z) < Z.shares * .1); d.hsr = { status: 'cleared', day: Y.day }; assert.equal(D.hsrRoom(Y, 'P', Z), Infinity);
});

test('what a purse can reach', () => {
  const S = world(); for (const cash0 of [60, 400]) { S.ents.P.cash = cash0; let hit = 0, n = 0; for (const c of plain(S, 20, 900).slice(0, 40)) { const b = D.biddable(S, c.id), p = D.previewDeal(S, { kind: 'tender', by: 'P', tgt: c.id, premium: .3, pct: .51, max: false }); n++; if (b.ok === !!p.ok) hit++; } assert.ok(hit / n >= .9, `${hit}/${n}`); }
  const m = D.cheapestMajority(S), co = S.cos[m.co], c = S.ents.P.cash; assert.ok(m.cost > 0); S.ents.P.cash = m.cost * 3; const r = act(S, { type: 'eq.trade', co: co.id, q: m.q }); assert.ok(r.ok, r.msg); near(m.cost * 3 - S.ents.P.cash, m.cost, 1e-6); assert.equal(co.ctrl, 'P'); tick(S, 6); assert.equal(co.ctrl, 'P', 'and no pill goes off');
});

test('saves from before these rules still run', () => {
  const S = world(), B = plain(S, 200, 2500)[2], d = bid(S, B); delete S.flags.ma.walk; delete S.flags.ma.hsr; S.flags.ma.seats[B.id] = { root: 'P', n: 1, next: S.day + 130, d: S.day }; const G = plain(S, 5000, 20000)[0]; buy(S, 'P', G, G.shares * .06); delete S.flags.ma.hsr; Object.assign(S.flags.ma.stk[G.id].P, { filed: S.day, due: null }); S.flags.ma.stk[G.id].P.hsr = { s: .06, clear: S.day + 10, told: true }; const X = JSON.parse(JSON.stringify(S)); assert.equal(D.credence(X, 'P'), 1); assert.equal(D.hsrRoom(X, 'P', X.cos[G.id]), 0); tick(X, 11); assert.equal(D.hsrRoom(X, 'P', X.cos[G.id]), Infinity); D.previewDrop(X, d.id); clean(X);
});

test('what a buyer for the whole would pay is what one then offers, and never more than its bankers believe', () => {
  let n = 0; for (let k = 0; k < 6; k++) {
    const S = world('deal-room'), B = plain(S, 150, 1200)[k * 3 + 1]; if (!B) continue; buy(S, 'P', B, B.shares * .6); B.ctrlDay = S.day - 600; const v = JSON.stringify(S), P = D.previewShop(S, B.id); D.exitView(S, B.id); assert.equal(JSON.stringify(S), v); if (!P.ok || P.dry) continue; assert.ok(act(S, { type: 'deal.shop', co: B.id }).ok);
    let X = null; for (let i = 0; i < 80 && !S.deals.some((d) => d.tgt === B.id) && S.flags.ma.shop[B.id]?.due; i++) { X = D.exitView(S, B.id); step(S); } const d = S.deals.find((x) => x.tgt === B.id); if (!d) continue; n++; const px = D.offerVal(S, d); assert.ok(px > X.lo * .94 && px < X.hi * 1.06, `offered ${px} against ${X.lo} to ${X.hi}`);
  } assert.ok(n >= 3, `${n} offers`);
  const S = world('deal-room'), B = plain(S, 150, 1200)[1]; buy(S, 'P', B, B.shares * .6); B.ctrlDay = S.day - 600; B.flow += .9; B.px *= Math.exp(.9); const P = D.previewShop(S, B.id); assert.ok(P.ok && P.dry && P.hi < P.px); assert.match(P.warnings.join(), /does not believe/);
});

test('a bid on margin says how far prices may fall before the broker calls, and that is how far', () => {
  const B = plain(world(), 200, 500, (c) => totalDebt(world(), c) < mc(c) * .3)[0]; let seen = 0;
  for (const k of [.45, .5, .6, .8, 1.2]) { const X = world(); X.ents.P.cash = mc(B) * k; const C = X.cos[B.id]; noFees(C); const spec = { kind: 'tender', by: 'P', tgt: C.id, premium: .35, pct: .51 }, q = D.previewDeal(X, spec); if (!q.ok) continue; if (q.margin.fall == null) { assert.ok(q.margin.loan < mc(B) * .2); continue; } seen++; assert.equal(q.warnings.some((w) => /margin call/.test(w)), q.margin.fall < .3);
    const r = D.startDeal(X, spec); assert.ok(r.ok, r.msg); hurry(X, r.deal); tick(X); assert.equal(C.ctrl, 'P'); C.px = D.standalone(X, C); near(account(X, 'P').loan, q.margin.loan, .03); const at = (f) => { const T = JSON.parse(JSON.stringify(X)); T.cos[C.id].px *= 1 - f; return account(T, 'P').excess; }; assert.ok(at(Math.max(0, q.margin.fall - .05)) > 0 && at(q.margin.fall + .05) < 0, `${k}: ${q.margin.fall}`); } assert.ok(seen > 0);
});

test('a bidder who sells a company down first is held to the price it stood at', () => {
  const S = world(), B = plain(S, 200, 1500)[2]; S.ents.P.cash = 60000; const spec = { kind: 'tender', by: 'P', tgt: B.id, px: B.px * 1.3, hostile: true }, p0 = B.px, a = D.previewDeal(S, spec); assert.ok(!a.warnings.some((w) => /Your own selling/.test(w)));
  assert.ok(act(S, { type: 'eq.trade', co: B.id, q: -B.adv * 8 }).ok); assert.ok(B.px < p0 * .98, 'the shares are cheaper for it'); const b = D.previewDeal(S, spec); near(b.unaffected, p0, .004); assert.ok(b.odds <= a.odds + .01, `${b.odds} after, ${a.odds} before`); assert.ok(b.warnings.some((w) => /Your own selling has taken about [\d.]+% off the price/.test(w)), 'and the sheet says so');
  const r = D.startDeal(S, spec); assert.ok(r.ok, r.msg); near(r.deal.p0, b.unaffected, 1e-9); S.day += 200; assert.ok(D.previewDeal({ ...S, deals: [] }, spec).unaffected < p0 * .995, 'and forgotten in time');
});

test('no sheet quotes a break fee between two companies of one controller', () => {
  const S = world(), A = plain(S, 6000, 60000)[2], B = plain(S, 200, 1500)[3]; buy(S, 'P', A, A.shares * .55); buy(S, 'P', B, B.shares * .6); A.cash += 5000; const own = D.previewDeal(S, { kind: 'merger', by: A.id, tgt: B.id, premium: .2 }); assert.ok(own.odds != null, own.why); assert.equal(own.breakFee, 0); assert.equal(own.reverseFee, 0);
  const C = plain(S, 200, 1500)[4], p = D.previewDeal(S, { kind: 'merger', by: A.id, tgt: C.id, premium: .2 }); assert.ok(p.breakFee > 0 && p.reverseFee > 0);
});

test('two years of deals leave the books balanced', () => {
  let n = 0; for (const seed of ['d6', 'd2']) { // one world has thirty and the next forty-seven: 37 on average over six, as before the odds learned to wait
    const S = newGame({ seed, years: 0 }); for (let i = 1; i <= 520; i++) { step(S); if (i % 20 === 0) clean(S); } const P = D.pastDeals(S).filter((p) => p.announced && p.kind !== 'proxy'); n += P.length / 2; assert.ok(P.length >= 6); assert.ok(P.some((p) => p.out === 'done')); assert.deepEqual(JSON.parse(JSON.stringify(S.deals)), S.deals);
    for (const d of S.deals) if (d.announced) assert.ok(S.cos[d.tgt].deal);
  }
  assert.ok(n <= 40, `${n} deals`);
});

// ---------- being topped ----------
const duel = (S, B, mine, theirs, by, cash) => { // the player has an agreement; somebody else bids more
  const a = D.startDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: mine }); assert.ok(a.ok, a.msg); const d = a.deal; d.board = 'for'; d.signed = S.day; d.bd = null; d.hsr = { status: 'cleared', day: S.day }; d.exp = S.day + 200; B.cash = cash * .03 * D.offerVal(S, d) * B.shares;
  if (S.ents[by]) S.ents[by].cash += 40000; else S.cos[by].cash += 40000; const b = D.startDeal(S, { kind: 'tender', by, tgt: B.id, premium: theirs, hostile: false }); assert.ok(b.ok, b.msg); return [d, b.deal]; };
test('the bidder a board leaves for pays what the target cannot of the break fee, and the letters say who paid', () => {
  for (const [cash, by, how] of [[0, 'R07', 'sign'], [.4, 'R07', 'sign'], [9, 'R07', 'sign'], [.4, null, 'sign'], [.4, 'R07', 'close']]) {
    const S = world(), B = plain(S, 200, 1500, (c) => c.debt.length < 3)[3], A = by || plain(S, 6000, 60000)[2].id; noFees(B); const [d, r] = duel(S, B, .4, .8, A, cash), due = .03 * D.offerVal(S, d) * B.shares, has = B.cash, rich = () => (S.ents[A] || S.cos[A]).cash;
    const topped = S.inbox.filter((m) => /topped/.test(m.subj)).at(-1); r.hsr = { status: 'cleared', day: S.day }; if (how === 'sign') { r.board = 'pending'; r.bd = S.day; r.press = 60; r.exp = S.day + 100; } else { r.board = 'against'; r.bd = null; r.exp = S.day; r.min = .01; B.def.pill = 0; }
    const p0 = S.ents.P.cash, a0 = rich(); S.day--; tick(S); const m = S.inbox.filter((x) => (how === 'sign' ? /terminated your agreement/ : / is gone$/).test(x.subj)).at(-1); assert.ok(m, `${how} ${cash}`); clean(S);
    near(S.ents.P.cash - p0, due, 1e-6, `${how} ${cash}: the whole of what was promised`); if (how === 'sign') { near(a0 - rich(), Math.max(0, due - has), 1e-6, 'the winner pays the rest and no more'); near(B.cash, Math.max(0, has - due), 1e-6); }
    assert.ok(cash === 9 ? !/did not have it/.test(m.body) : new RegExp(`of it by .*, because .* did not have it`).test(m.body), m.body); assert.doesNotMatch(m.body, /Nobody had the rest/); assert.equal(/It has \$.* would owe you the rest/.test(topped.body), cash < 1, 'and the letter that announced the rival had said so');
  }
});
test('leaving an agreement for the player costs the player what the target cannot pay, and the preview says so to the dollar', () => {
  const S = world(), B = plain(S, 200, 1500, (c) => c.debt.length < 3)[3], A = plain(S, 6000, 60000)[2]; noFees(B); A.cash += 40000; const x = D.startDeal(S, { kind: 'tender', by: A.id, tgt: B.id, premium: .3, hostile: false }); assert.ok(x.ok, x.msg); Object.assign(x.deal, { board: 'for', signed: S.day, bd: null, exp: S.day + 200, hsr: { status: 'cleared', day: S.day } }); const due = .03 * D.offerVal(S, x.deal) * B.shares; B.cash = due * .25;
  const spec = { kind: 'tender', by: 'P', tgt: B.id, premium: .8, hostile: false }, plenty = D.previewDeal(S, spec); near(plenty.fin.topup, due * .75, 1e-9); assert.ok(plenty.warnings.some((w) => /has signed with .* You would pay the other \$/.test(w)), plenty.warnings.join(' | ')); near(plenty.cashNeed, plenty.cashNow + plenty.cashClose + due * .75, 1e-9);
  const r = D.startDeal(S, spec); assert.ok(r.ok, r.msg); r.deal.board = 'pending'; r.deal.bd = S.day; r.deal.press = 60; r.deal.hsr = { status: 'cleared', day: S.day }; r.deal.exp = S.day + 100; const p0 = S.ents.P.cash, a0 = A.cash; S.day--; tick(S); assert.ok(r.deal.signed != null); near(p0 - S.ents.P.cash, due * .75, 1e-6); near(A.cash - a0, due, 1e-6); clean(S);
  // and a purse that covers the cheque alone does not cover the deal
  const T = world(), C = T.cos[B.id], Z = T.cos[A.id]; noFees(C); Z.cash += 40000; const y = D.startDeal(T, { kind: 'tender', by: Z.id, tgt: C.id, premium: .3, hostile: false }).deal; Object.assign(y, { board: 'for', signed: T.day }); C.cash = 0; const p = D.previewDeal(T, { ...spec, debt: 0 }); T.ents.P.cash -= (p.purse - p.cashClose - p.fin.topup * .5) / .98; const q = D.previewDeal(T, { ...spec, debt: 0 }); assert.ok(!q.ok && q.gap > 0 && q.gap < p.fin.topup * 1.2, `${q.gap}`); assert.equal(D.startDeal(T, { ...spec, debt: 0 }).ok, false);
});
test('the odds on a raise count the rival already standing there, by how reserves are drawn and not by the one it has', () => {
  const S = world('deal-room'), B = plain(S, 200, 1500, (c) => c.debt.length < 3)[3]; noFees(B); S.ents.R07.cash += 40000; S.day += 5 - S.day % 5; const a = D.startDeal(S, { kind: 'tender', by: 'P', tgt: B.id, premium: .12, pct: .51 }); assert.ok(a.ok, a.msg); const js = JSON.stringify(S), N = 80; let low = 0, high = 0;
  for (const k of [1.02, 1.3]) { let said = 0, back = 0, won = 0, again = 0;
    for (let i = 0; i < N; i++) { // the rival draws its reserve afresh each time
      const X = JSON.parse(js), C = X.cos[B.id]; X.rng = (X.rng + i * 104729 + k * 1e6) >>> 0; const r = D.startDeal(X, { kind: 'tender', by: 'R07', tgt: B.id, premium: .2, hostile: false }); assert.ok(r.ok, r.msg); const me = X.deals.find((d) => d.root === 'P'), px = sig(D.offerVal(X, r.deal) * k, 4);
      const p = D.previewDeal(X, { ...D.dealSpec(X, me.id), px }), c0 = p.comeback || { p: 0 }, cap = r.deal.cap; r.deal.cap *= 3; near(D.previewDeal(X, { ...D.dealSpec(X, me.id), px }).odds, p.odds, 1e-12, 'the reserve is told to nobody'); r.deal.cap = cap; const q = act(X, { type: 'deal.raise', deal: me.id, px }); assert.ok(q.ok, q.msg); near(me.odds, p.odds, .02, 'the preview is the raise');
      said += me.odds; back += c0.p; let t = 0; for (let n = 0; n < 60 && X.deals.includes(me); n++) { X.day++; deals.daily(X); if (X.day % 5 === 0) deals.weekly(X); if (X.deals.includes(r.deal) && D.offerVal(X, r.deal) > me.px) t = 1; } again += t; won += C.ctrl === 'P'; }
    assert.ok(said / N < won / N + .1, `at ${k}: quoted ${(said / N).toFixed(2)}, won ${(won / N).toFixed(2)}`); assert.ok(Math.abs(back - again) / N < .15, `at ${k}: said to come back ${(back / N).toFixed(2)}, came back ${(again / N).toFixed(2)}`); if (k === 1.02) low = said / N; if (k === 1.3) { high = said / N; assert.equal(back, 0, 'out of its reach'); } } // nobody else is bidding here, so the odds may only err on the careful side
  assert.ok(high > low + .3, `${low} ${high}`); const r = D.startDeal(S, { kind: 'tender', by: 'R07', tgt: B.id, premium: .2, hostile: false }), me = S.deals.find((d) => d.root === 'P'), c = (px) => D.comeback(S, { ...me, px, cash: px }); assert.equal(c(r.deal.px * 1.03).by, 'R07'); assert.ok(c(r.deal.px * 1.03).p > c(r.deal.px * 1.1).p); assert.equal(c(r.deal.px * .9), null, 'not while the player is the lower bidder'); r.deal.raises = 4; assert.equal(c(r.deal.px * 1.03).p, 0, 'four times is as often as anybody raises');
});
