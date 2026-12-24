// Liability management: documents, votes, closings, courtrooms.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import * as LMT from '../js/engine/lmt.js';
import { addDebt, removeDebt, debtsOf, totalDebt, moveShares, moveDebt, refreshControl, cash } from '../js/engine/ledger.js';
import { capital, hazard, repriceDebt, waterfall, marketEV, estEbitda } from '../js/engine/valuation.js';
import { refreshLiquidity, minCash } from '../js/engine/company.js';

const OPEN = { thr: .5, prs: 'req', buy: 'purchase', antiSub: false, jc: false, chewy: false, dd: false, unsub: 1.2, nong: .8, incr: 1.4, rp: .5, mfn: false, port: false, addb: .1, cov: null };
const near = (a, b, tol = 1e-6, m = '') => assert.ok(Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b)), `${m} ${a} vs ${b}`);
const clean = (S, m = '') => assert.deepEqual(audit(S), [], m);
const money = (S) => { let t = 0; for (const k in S.ents) t += S.ents[k].cash; for (const k in S.cos) t += S.cos[k].cash; return t; };
const tr = (S, co, rank) => debtsOf(S, co).find((D) => D.rank === rank && D.kind !== 'RCF');

// A real generated company, re-papered: first-lien revolver and term loan, senior notes, and not enough of anything.
function rig({ seed = 'lmt', ev = 640, docs = {}, notes = {}, cashIn = 14, mat = 200, player = true, tl = 400, uns = 240 } = {}) {
  const S = newGame({ seed }), co = S.order.map((i) => S.cos[i]).find((c) => c.segs.length >= 2 && !c.ctrl && debtsOf(S, c).length >= 2);
  for (const D of debtsOf(S, co)) removeDebt(S, D);
  co.hid = 0; co.sent = 0; co.dis = null; const k = ev / marketEV(S, co); for (const s of co.segs) { s.rev *= k; s.g = 0; } for (const x of ['ppe', 'nwc', 'intang', 'otherL']) co[x] *= k;
  co.small = false; co.ip.share = .2; cash(S, co.id, cashIn - co.cash, 'other');
  const l1 = { ...OPEN, ...docs }, un = { ...OPEN, jc: false, ...notes };
  addDebt(S, co, { kind: 'RCF', name: 'Revolver', rank: 20, commit: 60, face: 0, fix: false, cpn: .03, mat: S.day + 500, docs: { ...l1 }, holders: {}, lenders: { F16: 40, F01: 20 } });
  addDebt(S, co, { kind: 'TL', name: 'Term Loan B', rank: 20, face: tl, fix: false, cpn: .04, mat: S.day + mat, amort: .01, docs: { ...l1 }, holders: { F01: .2 * tl, F06: .24 * tl, F12: .18 * tl, F07: .12 * tl, F13: .12 * tl } });
  addDebt(S, co, { kind: 'NOTE', name: 'Senior Notes', rank: 40, face: uns, fix: true, cpn: .08, mat: S.day + 1100, callPrem: .03, docs: { ...un }, holders: { F08: .4 * uns, F13: .2 * uns, F15: .15 * uns } });
  if (player) { moveShares(S, 'P', co, co.shares * .6, co.px); refreshControl(S, co); } price(S, co); clean(S, 'rig'); return { S, co };
}
function price(S, co) { refreshLiquidity(S, co); const k = capital(S, co); co.v = k.V; co.h = hazard(S, k.V, k.D, k.vol, co.liq); repriceDebt(S, co, k); }
// Runs only this module's clock, so nothing else in the world interferes with the arithmetic.
function run(S, id, days = 30) { for (let i = 0; i < days && S.lmts.find((l) => l.id === id).stage === 'soliciting'; i++) { S.day++; LMT.default.daily(S); } return S.lmts.find((l) => l.id === id); }
const sign = (S, L, ks = L.spec.lead) => { for (const k of ks) L.signed[k] = 1; };
const force = (L) => { for (const k in L.tbl) if (k !== 'ST' && ['lead', 'invited', 'late'].includes(L.tbl[k].role)) L.signed[k] = 1; };
function close(S, spec) { const r = act(S, { type: 'lmt.launch', as: 'P', ...spec }); assert.ok(r.ok, r.msg); const L = r.lmt; force(L); L.odds = 1; run(S, L.id); assert.equal(L.stage, 'closed', L.why); clean(S, spec.kind); return L; }

test('previews are pure, and cover every kind', () => {
  const { S, co } = rig(), before = JSON.stringify(S);
  for (const c of LMT.docCheck(S, co)) { assert.ok(['open', 'contested', 'barred'].includes(c.status)); assert.ok(Array.isArray(c.reasons) && c.reasons.length && c.capacity >= 0); }
  assert.equal(LMT.docCheck(S, co.id).length, 8); assert.ok(LMT.docRead(S, co).every((c) => c.provisions.length > 6));
  for (const kind in LMT.LMT_KINDS) {
    const p = LMT.previewLmt(S, { co: co.id, kind }); assert.ok(p.ok, `${kind}: ${p.msg}`); assert.equal(p.before.rows[0].rec.length, 3); assert.ok(p.after.rows.length && p.valueTransfer.length && p.evs.length === 3);
    for (const r of p.after.rows) { assert.ok(r.rec.every((x) => x >= 0 && x <= 1)); assert.ok(isFinite(r.px) && isFinite(r.val)); }
    LMT.voteTable(S, { co: co.id, kind });
  }
  LMT.bestLmt(S, co, 3); LMT.coopStatus(S, co.id); LMT.classesOf(S, co);
  assert.equal(JSON.stringify(S), before);
  JSON.parse(JSON.stringify(LMT.previewLmt(S, { co: co.id, kind: 'uptier' })), (k, v) => { assert.notEqual(v, undefined); return v; });
});

test('uptier: participants climb, the rest are subordinated and stripped, and the preview is the closing', () => {
  const { S, co } = rig(), sp = { co: co.id, kind: 'uptier', lead: ['F06', 'F12', 'F01', 'F16'], newMoney: 40, oid: .97, roll: .95 }, p = LMT.previewLmt(S, sp); assert.ok(p.ok, p.msg);
  const cash0 = money(S), stub0 = tr(S, co, 20), b0 = S.ents.F06.port.debt[stub0.id].cost, L = close(S, sp), [d1, d2, l1] = [tr(S, co, 10), tr(S, co, 12), tr(S, co, 20)];
  near(d1.face, 40 * 1.03, 1e-9, 'first-out carries the backstop fee in kind'); near(d2.face, 400 * .62 * .95, 1e-9); near(l1.face, 400 * .38, 1e-9);
  assert.equal(l1.holders.F06, undefined); near(l1.holders.F13, 48); assert.ok(l1.docs.stripped && !d2.docs.stripped && d2.docs.antiSub);
  near(S.ents.F06.port.debt[d2.id].cost, b0, 1e-9, 'basis carries over in a recapitalisation');
  assert.equal(debtsOf(S, co).find((D) => D.kind === 'RCF').rank, 10, 'the revolver rides first-out');
  near(money(S) - cash0, -L.result.advisers, 1e-6, 'only the advisers take money out of the system');
  near(p.after.debt, totalDebt(S, co), 1e-9); near(p.after.cash, co.cash, 1e-9); for (const r of p.after.rows) { const D = debtsOf(S, co).find((x) => x.rank === r.rank && x.kind !== 'RCF' && x.name === r.name); if (D) { near(D.face, r.face); assert.ok(Math.abs(D.px - r.px) < .01, `${r.name} ${D.px} ${r.px}`); } }
  const ev = marketEV(S, co) * .5, w = waterfall(S, co, { ev }), was = waterfall(S, co, { ev, debts: [{ ...stub0, id: 'old', rank: 20, face: 400, docs: {} }, tr(S, co, 40)] });
  assert.ok(w.rec[d2.id] > was.rec.old && w.rec[l1.id] < was.rec.old, 'value moves from those left out to those let in'); assert.ok(w.rec[d1.id] >= w.rec[d2.id]);
  assert.ok(p.after.liquidity > p.before.liquidity && p.after.h < p.before.h && p.after.nextMaturity.yrs <= p.before.nextMaturity.yrs + 9); assert.ok(p.valueTransfer.find((x) => x.key === 'out').ds < 0);
  assert.deepEqual(co.lmt.map((x) => x.kind), ['uptier']); assert.equal(co.lmt[0].ids.length, 2); assert.ok(L.out.F13 > 0 && L.out.F07 > 0);
  assert.ok(!LMT.previewLmt(S, { co: co.id, kind: 'uptier' }).ok, 'it is not done twice');
});

test('uptier: late joiners take the third row, and a tier is worth less than a seat', () => {
  const { S, co } = rig(); close(S, { co: co.id, kind: 'uptier', lead: ['F06', 'F12', 'F01', 'F16'], newMoney: 40, outs: 'tier', roll: .96, late: .8 });
  const d3 = tr(S, co, 14); assert.ok(d3, 'third-out exists'); near(d3.holders.F07, 400 * .12 * .8); const w = waterfall(S, co, { ev: marketEV(S, co) * .45 }).rec; assert.ok(w[tr(S, co, 12).id] >= w[d3.id]); clean(S);
});

test('uptier: the documents decide', () => {
  const st = (docs, over = {}) => { const { S, co } = rig({ docs }); return LMT.previewLmt(S, { co: co.id, kind: 'uptier', outs: 'excluded', ...over }); };
  assert.equal(st({ antiSub: true }).status, 'barred'); assert.ok(st({ antiSub: true }, { outs: 'ratable' }).ok, 'ratable participation cures lien subordination');
  assert.equal(st({ buy: 'none', prs: 'aff' }).status, 'barred'); assert.equal(st({ buy: 'dutch', prs: 'aff' }).status, 'barred');
  const a = st({ buy: 'open', prs: 'aff' }), b = st({ buy: 'purchase', prs: 'aff' }), c = st({ buy: 'none', prs: 'req' }), r = st({ buy: 'open', prs: 'aff' }, { outs: 'ratable' });
  assert.equal(a.status, 'contested'); assert.equal(b.status, 'open'); assert.ok(a.litigation.merit > c.litigation.merit && c.litigation.merit > b.litigation.merit && b.litigation.merit > r.litigation.merit);
  assert.match(st({}, { newMoney: 900 }).msg, /capacity/);
});

test('uptier: Required Lenders means more than the threshold, and affiliates do not count', () => {
  const { S, co } = rig(), few = LMT.previewLmt(S, { co: co.id, kind: 'uptier', lead: ['F07', 'F13'] }); assert.ok(!few.ok); assert.match(few.msg, /more than 50%/);
  const r = act(S, { type: 'lmt.launch', co: co.id, kind: 'uptier', lead: ['F06', 'F12', 'F01'], newMoney: 30 }); assert.ok(r.ok, r.msg); const L = r.lmt; for (const k in L.tbl) L.tbl[k].p = 0; sign(S, L, ['F06', 'F12']); // 42% of the term loan, less of the class
  run(S, L.id); assert.equal(L.stage, 'failed'); assert.equal(tr(S, co, 12), undefined); clean(S);
  // the controller buys loans: its vote is disregarded and the denominator shrinks
  const D = tr(S, co, 20); moveDebt(S, 'F06', 'P', D, 96, .9); const c = LMT.classesOf(S, co).find((x) => x.id === 'CA20'); near(c.tot, 400 + 60 - 96); near(c.aff, 96); assert.equal(c.w.P, undefined);
  assert.equal(LMT.previewLmt(S, { co: co.id, kind: 'uptier', lead: ['F12', 'F01', 'F07', 'F13'] }).votes.table.find((x) => x.eid === 'P').role, 'affiliate');
  const e = act(S, { type: 'lmt.launch', co: co.id, kind: 'ae', min: .5 }); assert.ok(e.ok, e.msg); force(e.lmt); run(S, e.id); assert.equal(e.lmt.stage, 'closed', e.lmt.why); near(S.debts[e.lmt.ids[0]].holders.P, 96, 1e-9, 'an affiliate may still take the offer'); clean(S);
});

test('drop-down: value leaves within the basket, and the new lender is structurally senior', () => {
  const { S, co } = rig(), l1 = tr(S, co, 20), ev = marketEV(S, co) * .5, was = waterfall(S, co, { ev }).rec[l1.id], p = LMT.previewLmt(S, { co: co.id, kind: 'dropdown', ipPart: 1, newMoney: 50 }); assert.ok(p.ok, p.msg);
  const L = close(S, { co: co.id, kind: 'dropdown', ipPart: 1, newMoney: 50 }), n = S.debts[L.ids[0]]; assert.ok(n.silo && co.silos[n.silo] && n.guar == null); near(co.silos[n.silo].ip, .2); near(co.cash, p.after.cash);
  const w = waterfall(S, co, { ev }).rec; assert.ok(w[n.id] > .99 && w[l1.id] < was, 'the old lenders fund it'); assert.match(LMT.previewLmt(S, { co: co.id, kind: 'dropdown', ipPart: 1 }).msg, /already left/);
  const seg = [...co.segs].sort((a, b) => a.rev - b.rev)[0], q = rig({ docs: { jc: true } }), s2 = [...q.co.segs].sort((a, b) => a.rev - b.rev)[0]; assert.match(LMT.previewLmt(q.S, { co: q.co.id, kind: 'dropdown', ipPart: 1 }).msg, /blocker/); assert.ok(seg);
  assert.doesNotMatch(LMT.previewLmt(q.S, { co: q.co.id, kind: 'dropdown', segs: [s2.id], ipPart: 0 }).msg, /blocker/, 'the blocker is about IP, not divisions');
  const t = rig({ docs: { unsub: .05, nong: .05 } }); assert.match(LMT.previewLmt(t.S, { co: t.co.id, kind: 'dropdown', ipPart: 1 }).msg, /exceeds/);
  const tight = rig({ docs: { unsub: 1 } }), two = LMT.previewLmt(tight.S, { co: tight.co.id, kind: 'dropdown', ipPart: 1 }), one = LMT.previewLmt(tight.S, { co: tight.co.id, kind: 'dropdown', ipPart: .3 }); if (two.ok && one.ok) assert.ok(two.litigation.merit >= one.litigation.merit);
  assert.match(LMT.previewLmt(rig({ docs: { chewy: true } }).S, { co: co.id, kind: 'dropdown', ipPart: .5, release: true }).msg, /minority/);
});

test('double-dip: two claims recover more than one, never more than par, and dd protection bars it', () => {
  const { S, co } = rig(), L = close(S, { co: co.id, kind: 'doubledip', newMoney: 60 }), n = S.debts[L.ids[0]]; assert.equal(n.claimX, 2); assert.equal(n.rank, 20);
  for (const x of [.2, .4, .6, .8, 1, 1.5]) { const ev = marketEV(S, co) * x, two = waterfall(S, co, { ev }).rec[n.id], ds = debtsOf(S, co).map((D) => (D.id === n.id ? { ...D, claimX: 1 } : D)), one = waterfall(S, co, { ev, debts: ds }).rec[n.id]; assert.ok(two <= 1 && two >= one - 1e-9); if (one < .9 && one > 0) assert.ok(two > one); }
  const q = rig({ docs: { dd: true } }); assert.equal(LMT.previewLmt(q.S, { co: q.co.id, kind: 'doubledip' }).status, 'barred');
  const k = rig({ docs: { incr: .1, nong: .1 } }); assert.match(LMT.previewLmt(k.S, { co: k.co.id, kind: 'doubledip', newMoney: 80 }).msg, /capacity/);
});

test('pari-plus: a silo claim and a first-lien guarantee', () => {
  const { S, co } = rig(), a = close(S, { co: co.id, kind: 'pariplus', ipPart: 1, newMoney: 60 }), n = S.debts[a.ids[0]]; assert.equal(n.guar, 20); const ev = marketEV(S, co) * .35, two = waterfall(S, co, { ev }).rec[n.id], alone = waterfall(S, co, { ev, debts: debtsOf(S, co).map((D) => (D.id === n.id ? { ...D, guar: null } : D)) }).rec[n.id]; assert.ok(two > alone && two <= 1);
});

test('amend and extend: maturity binds only those who sign', () => {
  const { S, co } = rig({ mat: 150 }), r = act(S, { type: 'lmt.launch', co: co.id, kind: 'ae', ext: 3, fee: .01, bump: .01, min: .6 }); assert.ok(r.ok, r.msg); const L = r.lmt, old = tr(S, co, 20), m0 = old.mat, r0 = debtsOf(S, co).find((D) => D.kind === 'RCF').mat; for (const k in L.tbl) if (k !== 'ST') L.tbl[k].p = 0; L.tbl.ST.p = 0; sign(S, L, ['F01', 'F06', 'F12', 'F07', 'F16']);
  run(S, L.id); assert.equal(L.stage, 'closed', L.why); const x = S.debts[L.ids[0]]; near(x.face, 400 * .74); assert.equal(x.mat, m0 + 780); near(x.cpn, .05); assert.equal(x.rank, 20); assert.equal(old.mat, m0); near(old.face, 400 * .26); assert.ok(old.holders.F13 > 0 && !x.holders.F13);
  const rc = debtsOf(S, co).filter((D) => D.kind === 'RCF'); near(rc.reduce((a, D) => a + D.commit, 0), 60); assert.ok(rc.some((D) => D.mat > r0)); clean(S);
});

test('exchange: juniors swap up at a discount, exit consents strip the rest, liens are rationed', () => {
  const { S, co } = rig(), n = tr(S, co, 40), nol = co.nol, L = close(S, { co: co.id, kind: 'exchange', ratio: .6, deathtrap: true, late: .5, min: .5 }), x = S.debts[L.ids[0]]; assert.equal(x.rank, 30); assert.ok(x.face < L.result.rolled * .601 && x.fix); assert.ok(!S.debts[n.id] || n.docs.stripped); assert.ok(co.nol <= nol);
  const q = rig({ docs: { incr: .15 } }), p = LMT.previewLmt(q.S, { co: q.co.id, kind: 'exchange', ratio: .7 }); if (p.ok) assert.ok(p.after.rows.find((r) => r.isNew).face <= p.capacity * 1.001); assert.match(LMT.previewLmt(q.S, { co: q.co.id, kind: 'exchange', target: 'CA20' }).msg, /first lien/);
});

test('debt for equity: holders of the class become holders of the company', () => {
  const { S, co } = rig(), sh = co.shares, mine = co.holders.P, D0 = totalDebt(S, co), c0 = money(S), L = close(S, { co: co.id, kind: 'd4e', target: 'CA20', eqPct: .7 }); assert.ok(L.result.rolled > 0); near(co.holders.P, mine); assert.ok(co.shares > sh * 2); near(mine / co.shares, .6 * (1 - L.result.eqPct), 1e-6); near(totalDebt(S, co), D0 - L.result.rolled); assert.equal(co.holders.F01, undefined, 'a loan fund places its stock'); assert.ok(co.holders.F06 > 0, 'a distressed fund keeps it'); assert.ok(isFinite(c0));
});

test('buyback: at a discount, out of cash, from willing sellers', () => {
  const { S, co } = rig({ cashIn: 60 }), n = tr(S, co, 40), h = { ...n.holders }, c0 = co.cash, r = act(S, { type: 'lmt.launch', co: co.id, kind: 'buyback', target: n.id, face: 20 }); assert.ok(r.ok, r.msg); near(n.face, 220); assert.ok(co.cash < c0 - 20 * .2 && co.cash > minCash(co)); assert.ok(n.holders.F08 < h.F08 && n.holders.ST < h.ST); clean(S);
  assert.ok(!act(S, { type: 'lmt.launch', co: co.id, kind: 'buyback', target: n.id, face: 20, px: .01 }).ok); const q = rig({ cashIn: 60, docs: { buy: 'none' } }); assert.match(LMT.previewLmt(q.S, { co: q.co.id, kind: 'buyback', target: 'CA20' }).msg, /no exception/);
});

test('litigation: upheld, settled, unwound', () => {
  const go = (kind, spec = {}) => { const x = rig({ docs: { buy: 'open', prs: 'aff' } }); x.L = close(x.S, { co: x.co.id, kind, ...spec }); return x; }, up = { lead: ['F06', 'F12', 'F01', 'F16'], newMoney: 40, roll: .9 };
  let x = go('uptier', up); const r = LMT.resolveLmtSuit(x.S, { ref: x.L.id }, 'lose'); assert.equal(r, 'upheld'); assert.ok(tr(x.S, x.co, 12)); clean(x.S);
  x = go('uptier', up); assert.equal(LMT.resolveLmtSuit(x.S, { ref: x.L.id }, 'win'), 'unwound'); const l1 = debtsOf(x.S, x.co).filter((D) => D.rank === 20 && D.kind !== 'RCF'); assert.equal(tr(x.S, x.co, 12), undefined); near(l1.reduce((a, D) => a + D.face, 0), 400, 1e-9, 'the haircut is given back'); assert.ok(l1.every((D) => !D.docs.stripped)); const rec = waterfall(x.S, x.co, { ev: 300 }).rec; near(rec[l1[0].id], rec[l1[1].id], 1e-9, 'pari again'); assert.ok(tr(x.S, x.co, 10), 'new money keeps its place'); clean(x.S);
  x = go('uptier', up); assert.equal(LMT.resolveLmtSuit(x.S, { ref: x.L.id }, 'settle'), 'settled'); const d3 = tr(x.S, x.co, 14); near(d3.face, 400 * .38 * .7 * .85); near(tr(x.S, x.co, 20).face, 400 * .38 * .3); clean(x.S);
  x = go('dropdown', { ipPart: 1, newMoney: 50 }); LMT.resolveLmtSuit(x.S, { ref: x.L.id }, 'win'); const n = S0(x); assert.equal(n.silo, null); assert.equal(n.rank, 20); assert.deepEqual(x.co.silos, {}); clean(x.S);
  x = go('doubledip', { newMoney: 60 }); LMT.resolveLmtSuit(x.S, { ref: x.L.id }, 'win'); assert.equal(S0(x).claimX, 1); clean(x.S);
  x = go('doubledip', { newMoney: 60 }); const c = x.co.cash; LMT.resolveLmtSuit(x.S, { ref: x.L.id }, 'settle'); assert.equal(S0(x).claimX, 1.5); assert.ok(x.co.cash <= c && tr(x.S, x.co, 20).docs.dd); clean(x.S);
  assert.equal(LMT.resolveLmtSuit(x.S, { ref: x.L.id }, 'win'), null, 'a court decides once'); assert.equal(LMT.resolveLmtSuit(x.S, { ref: 'nope' }, 'win'), null); assert.equal(LMT.resolveLmtSuit(x.S, null, 'win'), null);
});
const S0 = (x) => x.S.debts[x.L.ids[0]];

test('the excluded sue through the courts, and the verdict reaches the capital structure', () => {
  const { S, co } = rig({ docs: { buy: 'open', prs: 'aff' }, player: false }); moveDebt(S, 'F13', 'P', tr(S, co, 20), 40, .8); const r = LMT.launchLmt(S, { co: co.id, kind: 'uptier', lead: ['F06', 'F12', 'F01', 'F16'], newMoney: 40 }); assert.ok(r.ok, r.msg); assert.ok(S.inbox.some((m) => m.kind === 'lmt_notice' && m.acts.length)); assert.ok(!act(S, { type: 'lmt.sue', lmt: r.id }).ok, 'nothing has closed yet');
  force(r.lmt); run(S, r.id); assert.equal(r.lmt.stage, 'closed', r.lmt.why); const s = act(S, { type: 'lmt.sue', lmt: r.id }); assert.ok(s.ok, s.msg); const suit = S.suits.find((x) => x.id === s.suit); assert.equal(suit.kind, 'lmt'); assert.ok(suit.merit > .4); assert.ok(!act(S, { type: 'lmt.sue', lmt: r.id }).ok); clean(S);
  LMT.resolveLmtSuit(S, suit, 'win'); assert.equal(r.lmt.lit, 'unwound'); clean(S);
});

test('a lender proposes, joins, votes, and organises', () => {
  const { S, co } = rig({ player: false }), D = tr(S, co, 20); assert.ok(!act(S, { type: 'lmt.propose', co: co.id, kind: 'uptier' }).ok); moveDebt(S, 'F06', 'P', D, 96, .9); cash(S, 'P', -86.4, 'trade'); cash(S, 'F06', 86.4, 'trade');
  const p = act(S, { type: 'lmt.propose', co: co.id, kind: 'uptier', lead: ['F12', 'F01', 'F16'], newMoney: 30, commit: { P: 20 } }); assert.ok(p.ok, p.msg); assert.equal(p.lmt.by, 'P'); const c0 = S.ents.P.cash; force(p.lmt); run(S, p.id); assert.equal(p.lmt.stage, 'closed', p.lmt.why); near(c0 - S.ents.P.cash, 20 * .97, 1e-6); const sp1 = tr(S, co, 10); assert.ok(sp1.holders.P > 20, 'with a share of the backstop fee'); near(S.ents.P.port.debt[sp1.id].cost, 20 * .97); clean(S);
  const g = rig({ player: false }); moveDebt(g.S, 'F08', 'P', tr(g.S, g.co, 40), 96, .6); const dear = act(g.S, { type: 'lmt.propose', co: g.co.id, kind: 'exchange', ratio: 1.05, cpn: .2 }); assert.ok(!dear.ok); assert.match(dear.msg, /board/, 'boards read the price'); assert.equal(act(g.S, { type: 'lmt.propose', co: g.co.id, kind: 'dropdown', newMoney: 40, commit: { F06: 40 } }).lmt?.spec.commit.F06, undefined, 'you may not sign for others');
  const q = rig({ player: false }), Q = tr(q.S, q.co, 20); moveDebt(q.S, 'F07', 'P', Q, 48, .9); const r = LMT.launchLmt(q.S, { co: q.co.id, kind: 'uptier', lead: ['F06', 'F12', 'P', 'F16'], newMoney: 30 }); assert.ok(r.ok, r.msg); assert.ok(q.S.inbox.some((m) => m.kind === 'lmt_invite'));
  const j = act(q.S, { type: 'lmt.join', lmt: r.id, amt: 10 }); assert.ok(j.ok, j.msg); assert.equal(r.lmt.spec.commit.P, 10); assert.ok(act(q.S, { type: 'lmt.join', lmt: r.id, amt: 1e9 }).amt <= 30, 'capped at the deal'); assert.ok(act(q.S, { type: 'lmt.vote', lmt: r.id, yes: false }).ok); assert.equal(r.lmt.signed.P, undefined); assert.ok(act(q.S, { type: 'lmt.vote', lmt: r.id, yes: true }).ok); clean(q.S);
});

test('a cooperation agreement with a majority ends the easy uptier', () => {
  const { S, co } = rig({ player: false, docs: { thr: .5 } }); moveDebt(S, 'F07', 'P', tr(S, co, 20), 48, .9); const sp = { co: co.id, kind: 'uptier', lead: ['F06', 'F12', 'F01', 'F16'], newMoney: 30 }, free = LMT.voteTable(S, sp); let r; for (let i = 0; i < 6 && !(LMT.coopStatus(S, co.id).pct > .5); i++) { co.coops = []; co.coopTry = null; r = act(S, { type: 'lmt.coop', co: co.id }); }
  const st = LMT.coopStatus(S, co.id); assert.ok(st.active && st.members.some((m) => m.eid === 'P'), r.msg); if (st.majority) { const b = LMT.voteTable(S, sp); assert.ok(b.odds < free.odds * .5, `${b.odds} vs ${free.odds}`); assert.ok(b.table.some((x) => x.bound)); const all = LMT.previewLmt(S, { ...sp, outs: 'ratable' }); assert.ok(!all.ok || !all.votes.table.some((x) => x.bound), 'a ratable deal breaks no pact'); }
  assert.ok(!act(S, { type: 'lmt.coop', co: co.id }).ok); assert.ok(act(S, { type: 'lmt.coop', co: co.id, leave: true }).ok); clean(S);
});

test('sweetening moves votes and costs money; dropping costs advisers', () => {
  const { S, co } = rig({ mat: 900 }), r = act(S, { type: 'lmt.launch', co: co.id, kind: 'ae', fee: 0, bump: 0 }); assert.ok(r.ok, r.msg); const s = act(S, { type: 'lmt.sweeten', lmt: r.id, fee: .02 }); assert.ok(s.ok, s.msg); assert.ok(s.odds >= s.was); assert.ok(!act(S, { type: 'lmt.sweeten', lmt: r.id, fee: .2 }).ok); assert.ok(!act(S, { type: 'lmt.launch', co: co.id, kind: 'dropdown' }).ok, 'one at a time');
  const c = co.cash; assert.ok(act(S, { type: 'lmt.drop', lmt: r.id }).ok); assert.ok(co.cash < c); assert.equal(LMT.lmtActive(S, co.id), null); assert.ok(!act(S, { type: 'lmt.drop', lmt: r.id }).ok); clean(S);
});

test('the excluded counter-bid, and the company may change partners', () => {
  const kinds = new Set(); let switched = 0;
  for (let i = 1; i < 60 && (switched < 2 || kinds.size < 2); i++) {
    const { S, co } = rig({ docs: i % 2 ? { unsub: .1, nong: .1, dd: true } : {} }); S.rng = i * 7919; const r = act(S, { type: 'lmt.launch', co: co.id, kind: 'uptier', outs: 'excluded', lead: ['F12', 'F01', 'F13', 'F07', 'F16'], newMoney: 30 }); assert.ok(r.ok, r.msg);
    for (let d = 0; d < 2; d++) { S.day++; LMT.default.daily(S); } if (!r.lmt.rival) continue; kinds.add(r.lmt.rival.kind);
    const m = S.inbox.find((x) => x.kind === 'lmt_rival'); assert.ok(m, 'the issuer is told'); const q = act(S, m.acts[0].act); assert.ok(q.ok, q.msg); assert.equal(r.lmt.stage, 'dropped'); assert.equal(LMT.lmtActive(S, co.id).id, q.id); assert.notEqual(q.lmt.by, co.id); switched++; clean(S);
  }
  assert.ok(switched >= 1, 'a rival appears often enough to matter');
});

test('hostile input changes nothing and explains itself', () => {
  const { S, co } = rig(), other = S.order.find((i) => i !== co.id), before = JSON.stringify(S), junk = [NaN, -1, Infinity, 'x', {}, [], null, 1e9];
  for (const c of ['nope', '__proto__', 'constructor', 7, null, undefined]) for (const kind of ['uptier', 'nope', undefined]) { const p = LMT.previewLmt(S, { co: c, kind }); assert.equal(p.ok, false); assert.ok(p.msg); assert.deepEqual(LMT.docCheck(S, c), []); assert.equal(act(S, { type: 'lmt.launch', co: c, kind }).ok, false); assert.equal(act(S, { type: 'lmt.propose', co: c, kind }).ok, false); assert.equal(act(S, { type: 'lmt.coop', co: c }).ok, false); }
  for (const j of junk) for (const [kind, f] of [['uptier', 'newMoney'], ['uptier', 'roll'], ['uptier', 'oid'], ['uptier', 'lead'], ['uptier', 'outs'], ['uptier', 'commit'], ['dropdown', 'ipPart'], ['dropdown', 'segs'], ['doubledip', 'newMoney'], ['ae', 'ext'], ['ae', 'target'], ['exchange', 'ratio'], ['exchange', 'rank'], ['d4e', 'eqPct'], ['buyback', 'face'], ['buyback', 'px'], ['ae', 'days']]) { const p = LMT.previewLmt(S, { co: co.id, kind, [f]: j }); assert.equal(typeof p.ok, 'boolean'); assert.ok(typeof p.msg === 'string' && p.msg); if (typeof j === 'number' && !isFinite(j)) assert.equal(p.ok, false, `${kind}.${f}=${j}`); }
  assert.equal(LMT.previewLmt(S).ok, false); assert.equal(LMT.previewLmt(S, { co: co.id, kind: 'uptier', lead: ['ghost'] }).ok, false); assert.equal(act(S, { type: 'lmt.launch', co: other, kind: 'ae' }).ok, false);
  for (const t of ['lmt.sweeten', 'lmt.drop', 'lmt.join', 'lmt.vote', 'lmt.sue']) for (const l of [undefined, 'L0', 3, {}]) assert.equal(act(S, { type: t, lmt: l, yes: true, amt: 1, fee: .01 }).ok, false);
  assert.equal(JSON.stringify(S), before); const d = S.cos[other]; d.status = 'dead'; assert.equal(LMT.previewLmt(S, { co: other, kind: 'ae' }).ok, false); d.status = 'ch11'; assert.match(LMT.previewLmt(S, { co: other, kind: 'ae' }).msg, /chapter 11/); assert.equal(LMT.aiLmt(S, d), false);
});

test('an unattended company finds a deal, and distress lifts when the runway does', () => {
  const { S, co } = rig({ player: false, mat: 100 }); co.dis = { d: S.day, why: 'maturity' }; price(S, co); let hit = false; for (let i = 0; i < 12 && !hit; i++) { co.lmtTry = null; hit = LMT.aiLmt(S, co, { keen: 1 }); } assert.ok(hit); assert.ok(LMT.lmtActive(S, co.id)); assert.equal(LMT.aiLmt(S, co), true, 'already under way'); clean(S);
  const q = rig({ mat: 100 }); q.co.dis = { d: 0, why: 'maturity' }; const L = close(q.S, { co: q.co.id, kind: 'ae', ext: 3, min: .5 }); assert.ok(estEbitda(q.co) > 0); if (!debtsOf(q.S, q.co).some((D) => D.mat - q.S.day < 130 && D.face > q.co.cash)) assert.equal(q.co.dis, null); assert.ok(L.result.h1 < L.result.h0);
});

test('two years of the whole world, with the books balanced', () => {
  const S = newGame({ seed: 'lmt-world', scenario: 'bust' }); for (let i = 1; i <= 420; i++) { step(S); if (i % 35 === 0) clean(S, `day ${i}`); } assert.ok(S.lmts.length > 0); assert.ok(S.lmts.every((l) => l.done || l.stage === 'soliciting')); const j = JSON.stringify(S); assert.ok(!/null,null,null,null/.test(JSON.stringify(S.lmts)) && !j.includes('NaN')); assert.deepEqual(JSON.parse(j).lmts, S.lmts);
});
