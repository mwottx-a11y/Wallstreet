import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import deals, * as D from '../js/engine/deals.js';
import { H } from '../js/engine/hooks.js';
import { moveShares, cash, pos, groupStake, publicFloat, refreshControl, totalDebt } from '../js/engine/ledger.js';

// One world, copied for every test. deals.daily(S) advances only this module, so any cash that moves
// between two snapshots was moved by a deal.
const base = (() => { const S = newGame({ seed: 'deal-room', years: 0 }); for (let i = 0; i < 7; i++) step(S); S.inbox = []; S.ents.P.cash = 30000; return JSON.stringify(S); })();
const world = () => JSON.parse(base);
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
  const co = S.cos[spec.tgt], v0 = D.previewDeal(S, spec); assert.ok(v0.ok, v0.why);
  const r = D.startDeal(S, spec); assert.ok(r.ok, r.msg); prep(r.deal); hurry(S, r.deal); clean(S);
  const P = D.finPlan(S, r.deal, { soft: true }), c0 = cashAll(S), st0 = stDebt(S), pub = publicFloat(co), v = P.v, own = pos(S, spec.by || 'P', co.id), held = Object.values(co.holders).reduce((a, b) => a + b, 0) - own, byCash = (S.ents[spec.by || 'P'] || S.cos[spec.by]).cash;
  near(P.uses.reduce((a, u) => a + u.amt, 0), P.sources.reduce((a, u) => a + u.amt, 0), 1e-6, 'uses = sources');
  tick(S); clean(S); assert.equal(D.pastDeals(S).at(-1).out, 'done', D.pastDeals(S).at(-1).why);
  return { P, co, pub, held, v, dCash: cashAll(S) - c0, dST: stDebt(S) - st0, byCash, preview: v0 };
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
  const S = world(), A = plain(S, 4000, 40000)[1], B = plain(S, 200, mc(A) * .3)[0]; noFees(B); A.cash += 4000; buy(S, 'P', B, B.shares * .04); const sh = A.shares, own = pos(S, 'P', B.id), day = S.ents.P.port.eq[B.id].day, ratio = B.px * 1.3 / A.px, tax = { ...S.ents.P.tax }, cost = S.ents.P.port.eq[B.id].cost;
  const n = B.shares, x = settle(S, { kind: 'merger', by: A.id, tgt: B.id, px: B.px * 1.3, mix: { cash: 0 } });
  near(A.shares - sh, n * ratio, 1e-6, 'issued'); near(pos(S, 'P', A.id), own * ratio, 1e-6, 'player receives'); assert.equal(S.ents.P.tax.st, tax.st); near(S.ents.P.port.eq[A.id].cost, cost, 1e-6); assert.equal(S.ents.P.port.eq[A.id].day, day); assert.equal(x.P.eqCash, 0);
  assert.equal(B.status, 'dead'); clean(S);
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
  assert.notEqual(C.ctrl, 'P', 'one class is not control'); assert.equal(D.previewProxy(S2, { by: 'P', tgt: C.id }).ok, false, 'must wait for the next meeting'); S2.day += 131; const r = act(S2, { type: 'deal.proxy', co: C.id }); assert.ok(r.ok, r.msg); r.deal.vote = S2.day; const js2 = JSON.stringify(S2); let done = false;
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

test('two years of deals leave the books balanced', () => {
  const S = newGame({ seed: 'arb', years: 0 }); for (let i = 1; i <= 520; i++) { step(S); if (i % 20 === 0) clean(S); } const P = D.pastDeals(S).filter((p) => p.announced && p.kind !== 'proxy'); assert.ok(P.length >= 6 && P.length <= 36, `${P.length} deals`); assert.ok(P.some((p) => p.out === 'done')); assert.deepEqual(JSON.parse(JSON.stringify(S.deals)), S.deals);
  for (const d of S.deals) if (d.announced) assert.ok(S.cos[d.tgt].deal);
});
