// Dealings between a controller and the companies he runs, with other people's money in them. What he takes out of their pocket is refused, or
// answered by a claim of about that size which the sheet quoted beforehand. tools/doors.mjs looks for the doors nobody has thought of yet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import { build, count, still, run, owing, SHAPES } from '../tools/doors.mjs';
import * as L from '../js/engine/ledger.js';
import * as M from '../js/engine/manage.js';
import * as G from '../js/engine/group.js';
import * as D from '../js/engine/deals.js';
import * as T from '../js/engine/trade.js';
import * as LAW from '../js/engine/legal.js';
import { netWorth, impact, lean } from '../js/engine/market.js';
import { sum } from '../js/engine/util.js';

const near = (a, b, tol = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${m} ${a} vs ${b}`);
const pure = (S, f) => { const j = JSON.stringify(S), r = f(); assert.equal(JSON.stringify(S), j, 'a preview changed the state'); return r; };
const go = (S, a) => { const r = act(S, a); assert.ok(r.ok, `${a.type}: ${r.msg}`); assert.deepEqual(audit(S), []); return r; };
const copy = (S) => JSON.parse(JSON.stringify(S)), suits = (S, co) => S.suits.filter((s) => s.dft === 'P' && s.kind === 'fiduciary' && (!co || s.co === co));
const made = {}, world = (seed, shape) => JSON.parse(made[seed + shape] ||= JSON.stringify(build(seed, shape))); // the player runs A by a little over half; A owns N, wholly unless the shape says otherwise
const chain = (S) => { const A = L.groupOf(S, 'P').map((k) => S.cos[k]).find((c) => c.holders.P && c.status === 'public'), N = Object.keys(A.port.eq).map((k) => S.cos[k]).find((c) => c.ctrl === 'P'); return [A, N]; };
const worth = (S, Z) => count(S, Z).W; // the player, looked through, at fresh marks with the weather held still

test('money put into a subsidiary is in its price the same day', () => { // it was not until tomorrow, and the shell was sold at this morning's price
  for (const seed of ['s1', 's2', 's3']) {
    const S = world(seed, 'whole'), [A] = chain(S), Z = still(S), w0 = worth(S, Z), x = A.cash * .6, N = S.cos[go(S, { type: 'mg.startup', as: A.id, ind: A.ind, amt: 1 }).newco]; go(S, { type: 'cap.contribute', as: A.id, co: N.id, amt: x });
    assert.ok(N.px * N.shares > x, 'marked with the money in it'); const Q = pure(S, () => T.quoteBlock(S, { co: N.id, from: A.id, q: N.shares, eid: 'P' })); assert.ok(Q.total > x); const c0 = S.ents.P.cash; go(S, { type: 'block.buy', co: N.id, from: A.id, q: N.shares }); near(c0 - S.ents.P.cash, Q.total, 1e-4); assert.ok(Math.abs(worth(S, Z) - w0) < .01 * x, `${seed}: ${worth(S, Z) - w0} on ${x}`); assert.equal(suits(S).length, 0); assert.equal(S.flags.kin, undefined, 'a fair price is nobody\'s grievance');
  }
});

test('nor can the money go in after the price is agreed', () => {
  const S = world('s2', 'whole'), [A, N] = chain(S), J = JSON.stringify(S); go(S, { type: 'deal.lbo', co: N.id, px: N.px, debt: 0 }); const a = { type: 'cap.contribute', as: A.id, co: N.id, amt: A.cash * .3 }, P = pure(S, () => T.previewContribute(S, a)), out = 1 - M.interest(S, 'P', A); near(sum(P.kin.rows, (x) => x.dmg), a.amt * out, 1e-6); assert.match(P.warn.join(), /chance that they sue you is 9\d%/); go(S, a); near(S.flags.kin[A.id].all, a.amt * out, 1e-6);
  const X = JSON.parse(J); assert.equal(pure(X, () => T.previewContribute(X, { ...a })).warn.length, 0, 'before that it is only money moving from one pocket of the same owners to the other');
});

test('a half-owned parent does not sell its subsidiary to the controller for a song without a suit about the song', () => {
  let n = 0, filed = 0; for (const [seed, k] of [['s1', 1], ['s2', 2], ['s3', 3], ['s1', 4], ['s2', 5], ['s3', 6]]) {
    const S = world(seed, 'whole'), [A, N] = chain(S), v = G.fresh(S, N, 'P').bare, spec = { kind: 'lbo', by: 'P', tgt: N.id, px: v * .01, debt: 0 }, P = pure(S, () => D.previewDeal(S, spec)), K = P.fairness.kin; S.rng = (S.rng + k * 7919) >>> 0; if (K.why) { assert.equal(P.ok, false); continue; }
    const out = 1 - M.interest(S, 'P', A); assert.equal(K.rows[0].co, A.id, 'the holders hurt are the parent\'s'); near(K.dmg, .99 * v * N.shares * out, 1e-3); assert.ok(P.warnings.some((w) => w.includes(A.name) && /likely|chance that they sue you is 9/.test(w)), P.warnings.join(' ')); assert.ok(!P.warnings.some((w) => /about \$0|hold up/.test(w)));
    const h = S.ents.P.heat || 0; go(S, { type: 'deal.lbo', co: N.id, px: v * .01, debt: 0 }); const d = S.deals.at(-1); d.close = S.day; D.default.daily(S); assert.equal(L.pos(S, 'P', N.id), N.shares); n++; assert.ok(S.ents.P.heat > h + 2); const s = suits(S, A.id)[0]; if (s) { filed++; near(s.amt, K.rows[0].amt, .01); assert.ok(s.amt > K.dmg && s.amt < K.dmg * 2, 'about that size'); }
  }
  assert.ok(n >= 3 && filed >= n * .6, `${filed} suits in ${n}`);
  const S = world('s2', 'whole'), [, N] = chain(S), v = G.fresh(S, N, 'P').bare, P = D.previewDeal(S, { kind: 'lbo', by: 'P', tgt: N.id, px: v, debt: 0 }); assert.ok(!P.fairness.kin?.rows.length); assert.ok(!P.warnings.some((w) => /both sides of this\./.test(w)), 'at a fair price there is nothing to sue about'); go(S, { type: 'deal.lbo', co: N.id, px: v, debt: 0 }); S.deals.at(-1).close = S.day; D.default.daily(S); assert.equal(S.flags.kin, undefined); assert.equal(suits(S).length, 0);
});

test('a vote of the minority settles the minority\'s case, not the parent\'s, and a tender has no such vote', () => {
  const S = world('p1', 'part'), [A, N] = chain(S), px = N.px * .7, f = (o) => pure(S, () => D.previewDeal(S, { by: 'P', tgt: N.id, px, debt: 0, ...o })).fairness, a = f({ kind: 'lbo' }), b = f({ kind: 'lbo', mom: true }), c = f({ kind: 'tender', mom: true, pct: 1 });
  assert.ok(b.p < a.p * .5, 'they voted'); near(b.kin.rows.find((x) => x.co === A.id).p, a.kin.rows.find((x) => x.co === A.id).p); assert.ok(c.p >= a.p * .99, 'nobody asked them');
});

test('rights nobody uses are paid for, through a chain and in a listed company with a family in it', () => {
  for (const [seed, shape] of [['s1', 'whole'], ['s2', 'whole'], ['c1', 'chain']]) for (const backstop of [true, false]) for (const disc of [.35, .7]) { // the parent sits on its rights, and the controller takes them up
    const S = world(seed, shape), [A, N] = chain(S), Z = still(S), w0 = count(S, Z), out0 = S.ents.P.cash, a = { type: 'mg.issue', co: N.id, how: 'rights', amt: N.px * N.shares * (backstop ? 1.4 : .5), disc, take: backstop ? 0 : 1, backstop }, P = pure(S, () => M.previewAct(S, a)); assert.ok(P.ok, P.why); go(S, a); const w1 = count(S, Z), v = N.px * N.shares; if (backstop && shape === 'whole') assert.ok(L.pos(S, 'P', N.id) > N.shares * .5, 'he may still end up with it');
    assert.ok(Math.abs(w1.W - w0.W) < .02 * v + 1, `${seed} ${disc}: he is ${w1.W - w0.W} better off, on ${v}`); assert.ok((w1.cos[A.id].v - w0.cos[A.id].v) * w0.cos[A.id].out > -.02 * v - 1, 'and the parent\'s holders no worse'); assert.equal(suits(S).length, 0); assert.equal(P.bfee, 0, 'no risk in it, and no fee');
  }
  const S = world('s3', 'whole'), F = S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.def.pill && !c.deal && c.holders.FAM > .15 * c.shares && L.publicFloat(c) > c.shares * .55 && c.px * c.shares < 4000); S.ents.P.cash = 20000; L.transferShares(S, 'PUB', 'P', F, F.shares * .505, F.px); assert.equal(F.ctrl, 'P'); F.px = G.fresh(S, F).px;
  const fam = () => S.ents.FAM.cash + F.holders.FAM * F.px, f0 = fam(), a = { type: 'mg.issue', co: F.id, how: 'rights', amt: F.px * F.shares * 1.3, disc: .35, take: 1, backstop: true }, P = pure(S, () => M.previewAct(S, a)), row = P.rows.find((r) => r.id === 'FAM'); assert.ok(P.ok, P.why); assert.equal(row.sub, 0); assert.ok(row.got > .05 * f0); go(S, a); assert.ok(fam() > f0 * .97, `the family had ${f0} and has ${fam()}`); near(F.px, P.after.pps, 1e-6);
});

test('a rights issue after a sale of shares takes nothing more from holders who cannot follow it', () => { // the right used to be valued at the price the sale had just made
  let n = 0; for (const seed of ['f1', 'f2', 'f3']) {
    const S = newGame({ seed, years: 0 }); for (let i = 0; i < 3; i++) step(S); S.ents.P.cash = 3e4; const F = S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.def.pill && !c.deal && c.holders.FAM > .08 * c.shares && L.publicFloat(c) > c.shares * .7 && c.px * c.shares < 4000); if (!F) continue; L.transferShares(S, 'PUB', 'P', F, F.shares * .66, F.px); L.refreshControl(S, F); n++;
    const lost = (knock) => { const X = copy(S), c = X.cos[F.id]; if (knock) { go(X, { type: 'mg.issue', co: c.id, amt: c.px * c.shares * .15 }); assert.ok(lean(X, c) < -.03); } const v = () => c.holders.FAM * c.px * Math.exp(-lean(X, c)) + X.ents.FAM.cash, f0 = v(); go(X, { type: 'mg.issue', co: c.id, how: 'rights', amt: c.px * c.shares * 1.3, disc: .7, take: 1, backstop: true }); return (f0 - v()) / (F.holders.FAM * F.px); };
    const a = lost(false), b = lost(true); assert.ok(b < a + .02, `${seed} ${F.id}: the family loses ${a} of its holding, and ${b} after a sale`);
  } assert.ok(n > 1, String(n));
});

test('an offer for a subsidiary does not lift the shares of the parent that would be paid it, or is asked for it', () => {
  for (const seed of ['p1', 'p2', 'p3']) { const S = world(seed, 'part'), [A, N] = chain(S); S.ents.P.cash = 5e4; M.mark(S, N); M.mark(S, A); const p0 = A.px, n0 = N.px, q = A.port.eq[N.id].q; go(S, { type: 'deal.tender', co: N.id, px: +(N.px * 1.9).toPrecision(5), pct: 1 }); M.mark(S, N); M.mark(S, A); assert.ok(N.px > n0 * 1.4, 'the target runs up'); assert.ok(A.px - p0 < .05 * q * (N.px - n0) / A.shares, `${seed}: ${p0} to ${A.px}`); go(S, { type: 'deal.drop', deal: S.deals.at(-1).id }); }
});

test('the fee for standing behind an issue is a banker\'s, on what other people had the right to', () => {
  const S = world('p1', 'part'), [A] = chain(S), f = (disc, take = 1) => pure(S, () => M.previewIssue(S, A, { how: 'rights', amt: 100, disc, take, backstop: true })), out = 1 - L.groupStake(S, 'P', A); near(f(.05).bfee, 100 / .98 * out * .03, 1e-6); near(f(.05, 0).bfee, f(.05).bfee, 1e-9, 'not on his own'); near(f(.15).bfee, f(.05).bfee / 2, 1e-6); assert.equal(f(.25).bfee, 0); assert.equal(f(.05).warn.length, 0, 'a fee a stranger would get is no grievance');
});

test('ten small gifts are one large one', () => {
  const S = world('s1', 'whole'), [A] = chain(S), odds = (n) => { const X = copy(S), a = X.cos[A.id]; let miss = 1, heat = 0; X.rng = 1; for (let i = 0; i < n; i++) { const r = G.risk(X, a, 6 / n, .1); miss *= 1 - r.p; heat += r.heat; (X.flags.kin ||= {})[A.id] = { d: X.day, dmg: r.sum, dev: .1, all: 0 }; } return [1 - miss, heat, G.risk(X, a, 0, 0).sum]; };
  const [p1, h1, s1] = odds(1), [p9, h9, s9] = odds(60); near(p9, p1, 1e-9); near(h9, h1, 1e-9); near(s9, s1, 1e-9); assert.ok(p1 > .3); assert.equal(G.risk(S, A, .1, .5).p, 0, 'a tenth of a million is beneath anybody\'s notice'); assert.ok(G.risk(S, A, 1, .002).p < .02, 'and so is a rounding error');
  (S.flags.kin = {})[A.id] = { d: S.day - 300, dmg: 5, dev: .3, all: 5 }; assert.equal(G.risk(S, A, 1, .1).sum, 1, 'nor is last year\'s');
});

test('a loan inside one chain harms nobody at any rate, and across owners it is priced', () => {
  const S = world('s1', 'whole'), [A, N] = chain(S), p = pure(S, () => T.previewLoan(S, { from: A.id, to: N.id, amt: 10, rate: .001 })); assert.ok(p.ok, p.msg); assert.equal(p.heat, 0); assert.equal(p.victims.length, 0); const q = pure(S, () => T.previewLoan(S, { from: 'P', to: N.id, amt: 50, rate: .2, T: 5 })), out = 1 - M.interest(S, 'P', A); assert.deepEqual(q.kin.rows.map((x) => x.co), [A.id]); near(q.kin.dmg, q.kin.dev * 50 * out, 1e-6); assert.ok(q.heat >= 2);
  S.rng = 5; go(S, { type: 'cap.loan', from: 'P', to: N.id, amt: 50, rate: .2, T: 5 }); near(S.flags.kin[A.id].all, q.kin.dmg, 1e-9); const D1 = L.debtsOf(S, N).at(-1); assert.ok(D1.px !== 1, 'marked at once');
});

test('capital and folds that make the controller\'s own doubtful loans good are counted as payments to him', () => {
  const S = world('s2', 'whole'), [A] = chain(S), N = S.cos[go(S, { type: 'mg.startup', as: A.id, ind: A.ind, amt: 5 }).newco]; go(S, { type: 'cap.loan', from: 'P', to: N.id, amt: 80 }); const D1 = L.debtsOf(S, N)[0]; go(S, { type: 'mg.startup', as: N.id, ind: A.ind, amt: N.cash - 1 }); M.mark(S, N); N.cash -= 0; const S1 = copy(S), n = S1.cos[N.id]; L.cash(S1, n.id, 40 - n.cash, 'other'); for (const k of Object.keys(n.port.eq)) S1.cos[k].cash = .5; for (const k of Object.keys(n.port.eq)) M.mark(S1, S1.cos[k]); M.mark(S1, n); const x = S1.debts[D1.id].px; assert.ok(x < .9, `the loan is at ${x}`);
  const P = pure(S1, () => T.previewContribute(S1, { as: A.id, co: n.id, amt: 100 })); assert.ok(P.loans.dmg > 1); assert.match(P.warn.join(), /making your own loans/); go(S1, { type: 'cap.contribute', as: A.id, co: n.id, amt: 100 }); near(S1.flags.kin[A.id].all, P.loans.rows[0].dmg, 1e-6);
});

test('a price already agreed falls by what is paid out before it closes, whoever the buyer is', () => {
  const S = world('s2', 'whole'), [, N] = chain(S); go(S, { type: 'deal.lbo', co: N.id, px: N.px, debt: 0 }); const d = S.deals.at(-1), v = D.offerVal(S, d), dps = N.cash * .3 / N.shares, a = { type: 'mg.dividend', co: N.id, amt: dps * N.shares, consent: true }, P = pure(S, () => M.previewAct(S, a)); if (P.ok) { assert.match(P.warn.join(), /price falls by whatever is paid out/); go(S, a); near(D.offerVal(S, d), v - dps, 1e-4); }
  const X = world('p1', 'part'), [B] = chain(X), r = X.ents.R01; r.cash = 60000; const q = D.startDeal(X, { kind: 'lbo', by: 'R01', tgt: B.id, px: B.px * 1.6 }); assert.ok(q.ok, q.msg); D.default.actions['deal.answer'].run(X, { as: 'P', deal: q.id, yes: true }); assert.ok(q.deal.signed); const v1 = D.offerVal(X, q.deal), y = B.cash * .3 / B.shares, w = act(X, { type: 'mg.dividend', co: B.id, amt: y * B.shares, consent: true }); if (w.ok) near(D.offerVal(X, q.deal), v1 - y, 1e-4);
  const t = T.previewLoan(X, { from: B.id, to: chain(X)[1].id, amt: Math.min(200, B.cash * .5), rate: 0, T: 8 }); assert.equal(t.ok, false); assert.match(t.msg, /has signed to be sold/, 'and nothing else leaves it for less than it is worth');
});

test('lenders are holders of a promise: what may not be paid out may not be given away', () => {
  const S = world('x7', 'sister'), X = L.groupOf(S, 'P').map((k) => S.cos[k]).find((c) => c.status === 'private' && c.holders.P >= c.shares * .999 && L.debtsOf(S, c).some((d) => d.face > 5)); X.rat = 14; for (const d of L.debtsOf(S, X)) { d.docs.rp = 0; d.issued = S.day; } L.addDebt(S, X, { kind: 'NOTE', name: 'Old Notes', face: X.v * .5, cpn: .08, docs: { rp: 0, incr: 0 }, mat: S.day + 1500 }); L.cash(S, X.id, X.v * .5, 'debt'); const N = S.cos[go(S, { type: 'mg.startup', as: X.id, ind: X.ind, amt: 5 }).newco]; go(S, { type: 'cap.contribute', as: X.id, co: N.id, amt: X.cash * .5 });
  const room = M.payRoom(S, X); assert.ok(room.all < 5, JSON.stringify(room)); const v = G.fresh(S, N, 'P').bare, p = pure(S, () => D.previewDeal(S, { kind: 'lbo', by: 'P', tgt: N.id, px: v * .2, debt: 0 })); assert.equal(p.ok, false); assert.match(p.why, /away from a fair price is a payment to him like any other/); assert.equal(act(S, { type: 'deal.lbo', co: N.id, px: v * .2, debt: 0 }).ok, false); assert.ok(D.previewDeal(S, { kind: 'lbo', by: 'P', tgt: N.id, px: v, debt: 0 }).ok, 'at a fair price they have no say');
});

test('paper the controller bought cheaply is not repaid to him at par in silence, whichever button he uses', () => { // cap.repay used to say nothing
  const S = world('s1', 'whole'), [A] = chain(S), d = L.debtsOf(S, A).find((x) => x.face > 20 && x.kind !== 'RCF'), J = (type) => { const X = copy(S), c = X.cos[A.id], y = X.debts[d.id]; for (const h of Object.keys(y.holders)) if (h !== 'P') L.moveDebt(X, h, 'P', y, y.holders[h], .6); y.px = .6; y.callPrem = 0; L.cash(X, c.id, y.face, 'other'); const P = pure(X, () => M.previewRepay(X, c, { debt: y.id, face: y.face * .5 })); assert.ok(P.gift > 1); assert.match(P.warn.join(), /sue you is/); go(X, type === 'cap.repay' ? { type, debt: y.id, face: y.face * .5 } : { type, co: c.id, debt: y.id, face: y.face * .5 }); near(X.flags.kin[c.id].all, P.gift, 1e-6); return P.gift; };
  near(J('cap.repay'), J('mg.repay'), 1e-9);
});

test('a half-owned lender does not waive for nothing what a stranger would have charged for', () => {
  const S = world('x1', 'sister'), [A] = chain(S), X = L.groupOf(S, 'P').map((k) => S.cos[k]).find((c) => c.status === 'private' && c.holders.P >= c.shares * .999); X.rat = 14; L.cash(S, A.id, 400, 'other'); go(S, { type: 'cap.loan', from: A.id, to: X.id, amt: Math.min(300, X.v * .3), T: 6 }); const D1 = L.debtsOf(S, X).at(-1); D1.docs.rp = 0; D1.issued = S.day; for (const d of L.debtsOf(S, X)) if (d !== D1) { d.docs.rp = 99; }
  const a = { type: 'mg.dividend', co: X.id, amt: X.cash * .4, consent: true }, P = pure(S, () => M.previewAct(S, a)); assert.ok(P.ok, P.why); assert.ok(P.consent.needed && P.consent.list.some((x) => x.id === D1.id)); assert.equal(P.consent.cost, 0, 'nobody is paid for it'); const K = P.consent.kin, fee = P.consent.list.find((x) => x.id === D1.id).fee * D1.face, out = 1 - M.interest(S, 'P', A); near(K.dmg, fee * out, 1e-6); assert.equal(K.rows[0].co, A.id); go(S, a); near(S.flags.kin[A.id].all, K.dmg, 1e-9, 'and its holders are owed what it would have cost');
});

test('emptying a company that owes money to a half-owned one is paid for by the holders of the lender', () => {
  const S = world('x1', 'sister'), [A] = chain(S), X = L.groupOf(S, 'P').map((k) => S.cos[k]).find((c) => c.status === 'private' && c.holders.P >= c.shares * .999), v = X.v * .5; X.rat = 3; assert.equal(G.dealing(S, 'P', { [X.id]: -v, P: v }, .8).rows.length, 0, 'his own company, and strangers have their documents'); L.cash(S, A.id, 400, 'other'); go(S, { type: 'cap.loan', from: A.id, to: X.id, amt: X.v * .4, T: 6 }); const D1 = L.debtsOf(S, X).at(-1), y = M.snapshot(S, X).v * .75, K = pure(S, () => G.dealing(S, 'P', { [X.id]: -y, P: y }, .8)), f = M.weaker(S, X, y)[D1.id]; assert.ok(f > .02); assert.deepEqual(K.rows.map((x) => x.co), [A.id]); near(K.dmg, f * D1.face * (1 - M.interest(S, 'P', A)), 1e-6);
});

test('shares issued to the controller for his own company are not priced at the bottom of a sell-off', () => {
  const S = world('x1', 'sister'), [A] = chain(S), X = L.groupOf(S, 'P').map((k) => S.cos[k]).find((c) => c.status === 'private' && c.holders.P >= c.shares * .999), spec = { kind: 'merger', by: A.id, tgt: X.id, px: X.px, mix: { cash: 0 } }, r0 = D.previewDeal(S, spec).stock.ratio; A.flow = -.25; M.mark(S, A); near(D.previewDeal(S, spec).stock.ratio, r0, .02); near(T.previewContribute(S, { co: A.id, amt: 50 }).px, A.px * Math.exp(.25), .01, 'nor sold to him for cash at that'); assert.ok(A.px * 1.2 < T.previewContribute(S, { co: A.id, amt: 50 }).px);
});

test('a controller buying out his minority spends no more of the company\'s money than its lenders allow', () => {
  let held = 0; for (const seed of ['p1', 'p2', 'p3', 'p4']) { const S = world(seed, 'part'), [, N] = chain(S); N.rat = 14; for (const d of L.debtsOf(S, N)) { d.docs.rp = .1; d.issued = S.day; } L.addDebt(S, N, { kind: 'NOTE', name: 'Tight Notes', face: N.v * .6, cpn: .08, docs: { rp: .1, incr: 1 }, mat: S.day + 1500 }); L.cash(S, N.id, N.v * .6, 'debt'); const R = M.payRoom(S, N), P = pure(S, () => D.previewDeal(S, { kind: 'lbo', by: 'P', tgt: N.id, px: N.px * 1.2, debt: N.px * N.shares * .3 })); if (!(R.all < Infinity) || !P.fin) continue; held++; assert.ok(P.fin.tcash + P.fin.debt <= R.all + 1e-6, `${P.fin.tcash} and ${P.fin.debt} against ${R.all}`); assert.match(P.warnings.join(), /limits what the company may pay its own holders/); } assert.ok(held > 0);
});

test('after the bank is hired, a swap is a purchase, and closing it does not undo it', () => {
  let n = 0, filed = 0; for (const [seed, how] of [['s1', 'swap'], ['s2', 'swap'], ['s3', 'closed'], ['p1', 'closed'], ['p2', 'late'], ['p3', 'late']]) {
    const S = world(seed, 'part'), [A] = chain(S), rich = S.ents.R01; A.ctrlDay = S.day - 500; if (!D.previewShop(S, A.id).ok) continue; go(S, { type: 'deal.shop', co: A.id }); assert.ok(LAW.insiderWhy(S, 'P', A.id).some((w) => w.k === 'sale' && w.sev > .8)); const open = () => act(S, { type: 'swp.open', kind: 'trs', side: 'long', co: A.id, q: L.publicFloat(A) * .2, T: 1 }); S.rng = (S.rng + n * 7919) >>> 0;
    if (how !== 'late') { const r = open(); assert.ok(r.ok, r.msg); D.default.daily(S); if (how === 'closed') { S.day++; assert.ok(act(S, { type: 'swp.close', id: S.ents.P.port.swp[0].id }).ok); } }
    const x = S.flags.ma.shop[A.id]; x.due = null; rich.cash = 60000; const q = D.startDeal(S, { kind: 'lbo', by: 'R01', tgt: A.id, px: A.px * 1.35 }); assert.ok(q.ok, q.msg); assert.ok(LAW.insiderWhy(S, 'P', A.id).some((w) => w.k === 'sale'), 'nobody else has heard of the offer either'); if (how !== 'late') { S.flags.ma.know[A.id].s = x.s; S.flags.ma.know[A.id].hi = x.hi; } else { assert.ok(open().ok); D.default.daily(S); }
    D.default.actions['deal.answer'].run(S, { as: 'P', deal: q.id, yes: true }); n++; const got = S.flags.kin?.[A.id]?.all || 0; assert.ok(got > .5 * L.publicFloat(A) * .2 * A.px * .1, `${how}: ${got}`); filed += suits(S, A.id).length;
  } assert.ok(n >= 3 && filed >= n * .5, `${filed} suits in ${n}`);
});

test('a mean offer from the controller does not make the shares cheap for him in the market', () => { // it did: announced at a fifth of the price, it took the price there, and an offer inside the family costs nothing to withdraw
  const S = world('p1', 'part'), [A] = chain(S), p0 = A.px; go(S, { type: 'deal.lbo', co: A.id, px: p0 * .2, debt: 0 }); assert.ok(A.px > p0 * .95, `${A.px} after ${p0}`); const Q = pure(S, () => T.previewContribute(S, { co: A.id, amt: 100 })); assert.ok(Q.px > p0 * .97, 'nor new ones from the company'); assert.ok(D.dealSpread(S, S.deals.at(-1)).win >= p0 * .97);
});

test('the odds on the sheet are the odds of the suit', () => {
  const S = world('s1', 'whole'), [A, N] = chain(S), seg = S.cos[A.id].segs[0], a = { type: 'mg.sellseg', co: A.id, seg: seg.id, to: 'P', px: M.segMV(S, seg) * .75 }; S.ents.P.cash = 20000; const P = pure(S, () => M.previewAct(S, a)); assert.ok(P.ok, P.why); const w = P.related.rows[0]; assert.match(P.warn.join(), /sue you is \d+%, for \$/); let k = 0; const n = 60, J = JSON.stringify(S); for (let i = 0; i < n; i++) { const X = JSON.parse(J); X.rng = (S.rng + i * 7919) >>> 0; assert.ok(act(X, a).ok); const s = suits(X, A.id)[0]; if (s) { k++; near(s.amt, w.amt, .01); near(s.merit, w.merit, .01); } near(X.ents.P.heat || 0, w.heat * (X.diff?.heat ?? 1), .02); } assert.ok(Math.abs(k / n - w.p) < .17, `${k} of ${n} at ${w.p}`); assert.ok(N);
});

test('saves from before any of this load and play on', () => {
  const S = world('p2', 'part'), [, N] = chain(S); go(S, { type: 'deal.lbo', co: N.id, px: N.px * .8, debt: 0, mom: true }); delete S.flags.kin; for (const d of S.deals) delete d.fv; for (const m of Object.values(S.flags.ma.shop || {})) { delete m.hi; delete m.sh; } delete S.flags.ma.know; const X = copy(S); for (let i = 0; i < 45; i++) step(X); assert.deepEqual(audit(X), []); assert.ok(netWorth(X, 'P') > 0 && impact);
});

test('no door in fifteen worlds of random dealings', () => { // node tools/doors.mjs 60 anything looks at a few hundred
  const all = []; for (const [i, seed] of ['t1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 't10', 't11', 't12', 't13', 't14', 't15'].entries()) all.push(...run(seed, SHAPES[i % SHAPES.length], 22)); const done = all.filter((x) => x.ok); const name = (x) => `${x.seed}/${x.shape}#${x.i} ${x.k}`;
  assert.deepEqual(all.filter((x) => x.err).map((x) => `${name(x)}: ${x.err}`), []); assert.ok(done.length > 100 && done.filter((x) => x.taken > 1).length > 5, 'he did try'); for (const x of done) assert.ok(owing(x) < 3, `${name(x)} took ${x.taken} and answered for ${x.ans}`); assert.ok(sum(done, owing) < .02 * sum(done, (x) => x.taken || 0)); assert.deepEqual(done.filter((x) => x.lend).map(name), [], 'lenders'); assert.deepEqual(done.filter((x) => x.honest && x.ans > .3).map(name), [], 'a fair price draws no suit');
});
