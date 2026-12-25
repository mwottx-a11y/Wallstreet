// Where the modules meet: rules one of them keeps on behalf of the others, promises that cross a boundary, and a player
// who does a little of everything, badly, while the books, the previews and the prose are checked.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import * as L from '../js/engine/ledger.js';
import * as T from '../js/engine/trade.js';
import * as D from '../js/engine/deals.js';
import * as K from '../js/engine/ch11.js';
import * as G from '../js/engine/manage.js';
import * as X from '../js/engine/derivs.js';
import * as Z from '../js/engine/lmt.js';
import * as W from '../js/engine/legal.js';
import { account, ownBid, liquidate } from '../js/engine/market.js';
import { capital, estEbitda, marketEV, portMV } from '../js/engine/valuation.js';
import { fileSuit, isInsider } from '../js/engine/legal.js';
import { closeQuarter } from '../js/engine/company.js';
import { templates } from '../js/engine/news.js';
import { mkRng, rnd, clamp } from '../js/engine/util.js';
import { HEADLINES } from '../js/data/newsdesk.js';
import { H } from '../js/engine/hooks.js';

const near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b} (tol ${tol})`), ok = (r) => { assert.equal(r.ok, true, r.msg || r.why); return r; }, clean = (S) => assert.deepEqual(audit(S), []);
const game = (seed, days = 0, o = {}) => { const S = newGame({ seed, years: 0, scenario: 'modern', ...o }); S.ents.P.cash = 60000; for (let i = 0; i < days; i++) step(S); return S; };
const plain = (S, lo = 0, hi = 1e9) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.dis && !c.def.pill && c.px * c.shares > lo && c.px * c.shares < hi);
const pure = (S, f) => { const a = JSON.stringify(S), r = f(); assert.equal(JSON.stringify(S), a, 'a preview changed the state'); return r; };
const own = (S, c, f = .6) => { L.moveShares(S, 'P', c, Math.min(c.shares * f, L.publicFloat(c) * .98), c.px); L.refreshControl(S, c); return c; };
const sick = (S, co, cover = .75) => { const k = capital(S, co); co.sent += Math.log(cover * k.D / k.EV); co.dis = { d: S.day, why: 'maturity', def: S.day }; return co; };
const levered = (S) => plain(S).filter((c) => !Object.keys(c.port.eq).length && c.debt.some((i) => S.debts[i].rank === 20 && S.debts[i].face > 80) && c.debt.some((i) => S.debts[i].rank === 40 && S.debts[i].face > 60) && estEbitda(c) > 20)[0];
const term = (S, c, r = 40) => L.debtsOf(S, c).find((d) => d.rank === r && d.kind !== 'RCF' && d.face > 1);
const take = (S, d, f) => { for (const h of Object.keys(d.holders)) if (h !== 'P') L.moveDebt(S, h, 'P', d, d.holders[h] * f, d.px); };

// ---------- the antitrust line ----------
test('a ticket buys up to the antitrust line, files, and rests the remainder until the wait is over', () => {
  const S = game('hsr', 6), c = plain(S, 2500, 5000)[0], q = c.shares * .14, lim = c.px * 1.4, p = pure(S, () => T.previewEq(S, { co: c.id, q })); assert.ok(p.ok); near(p.q + p.hsr.held, q, 1e-9); near(p.own1, .1, 1e-9); assert.ok(!p.crosses.some((x) => x.at === .1), 'ten percent is not above ten percent');
  const fee0 = S.ents.P.cf.fee || 0, r = ok(act(S, { type: 'eq.trade', co: c.id, q, limit: lim })); near(r.q, p.q, 1e-9); near(r.avg, p.avg, 1e-9); near(r.held, p.hsr.held, 1e-6); assert.match(r.msg, /We have filed/); near(fee0 - S.ents.P.cf.fee, p.hsr.fee, 1e-9, 'one fee'); const o = S.orders.find((x) => x.id === r.order); near(o.q, p.hsr.held, 1e-6); assert.equal(o.limit, lim, 'the limit goes with it');
  const again = pure(S, () => T.previewEq(S, { co: c.id, q: 1 })); assert.equal(again.q, 0); assert.equal(again.hsr.file, false); near(again.own1, again.own0, 1e-12); const until = p.hsr.until; while (S.day < until - 1) step(S); near(L.groupStake(S, 'P', c), .1, .002, 'nothing more while the wait runs'); for (let i = 0; i < 12; i++) step(S); assert.ok(L.groupStake(S, 'P', c) > .101, 'and then the order resumes'); assert.ok(!S.inbox.some((m) => /after the event|About that waiting/.test(m.subj))); assert.equal(S.ents.P.heat || 0, 0); clean(S);
});
test('worked orders, blocks, exercised calls and delivered swaps all stop at the line; covering a short does not', () => {
  const S = game('hsr2', 5), [a, b, c, d] = plain(S, 2600, 9000).filter((x) => L.publicFloat(x) > x.shares * .6), line = (x) => Math.max(133.9 / x.px, .1 * x.shares);
  ok(act(S, { type: 'eq.order', co: a.id, side: 1, q: a.shares * .3, part: .5, days: 500 })); a.adv = a.vol = a.shares * .02; let worst = 0; for (let i = 0; i < 24; i++) { a.adv = a.shares * .02; step(S); if (S.day < (S.flags.ma.hsr?.[a.id]?.clear ?? 1e9)) worst = Math.max(worst, L.pos(S, 'P', a.id) - line(a)); } assert.ok(worst < a.shares * .002, 'a worked order waits at the line'); assert.ok(L.pos(S, 'P', a.id) > a.shares * .05); assert.ok(!S.inbox.some((m) => /after the event|About that waiting/.test(m.subj)));
  L.transferShares(S, 'PUB', 'R01', b, b.shares * .2, b.px); const Q = pure(S, () => T.quoteBlock(S, { co: b.id, from: 'R01', q: b.shares * .2, eid: 'P' })); if (Q.px) { assert.equal(Q.ok, false); assert.match(Q.msg, /filing/); assert.ok(Q.hsr.held > 0); const r = act(S, { type: 'block.buy', co: b.id, from: 'R01', q: b.shares * .2, px: Q.px }); assert.equal(r.ok, false); assert.ok(r.hsr); }
  ok(act(S, { type: 'deal.file', co: b.id })); for (let i = 0; i < 22; i++) step(S); if (T.quoteBlock(S, { co: b.id, from: 'R01', q: b.shares * .15, eid: 'P' }).px) assert.ok(!T.quoteBlock(S, { co: b.id, from: 'R01', q: b.shares * .15, eid: 'P' }).hsr, 'filed ahead, the block can be bought');
  own(S, c, .095); S.ents.P.port.swp.push({ id: 'w1', kind: 'trs', dir: 1, co: c.id, q: c.shares * .04, px0: c.px, spr: .01, n: c.shares * .04 * c.px, d0: S.day, exp: S.day + 200, acc: 0, mv: 0 }); const w = pure(S, () => X.previewPhysical(S, 'P', 'w1')); assert.equal(w.ok, false); assert.match(w.msg, /filing/); assert.equal(act(S, { type: 'trs.physical', id: 'w1' }).ok, false); S.ents.P.port.swp = [];
  const n = Math.round(c.shares * .03 * 1e4); S.ents.P.port.opt.push({ id: 'o9', und: { t: 'eq', id: c.id }, cp: 'C', k: c.px * .7, exp: S.day + 30, q: n, avg: c.px * .3, mult: 100 }); const x = X.previewExercise(S, 'P', S.ents.P.port.opt[0], n); assert.equal(x.ok, false); assert.match(x.msg, /filing/); S.ents.P.port.opt = [];
  L.moveShares(S, 'P', d, -d.shares * .02, d.px); const v = T.previewEq(S, { co: d.id, q: d.shares * .02 }); assert.ok(v.ok && !v.hsr); near(v.q, d.shares * .02, 1e-9); S.flags.ma.hsr[d.id] = undefined; delete S.flags.ma.hsr[d.id]; clean(S);
});

// ---------- interest that crosses a boundary ----------
test('interest to the day follows the paper through a purchase, a liquidation, a tender and a repayment', () => {
  const S = game('int', 40), c = own(S, plain(S, 200, 900).find((x) => term(S, x, 40)?.face > 20 || term(S, x, 20)?.face > 20), .9), bond = Object.values(S.debts).find((d) => d.co !== c.id && d.kind === 'NOTE' && S.cos[d.co].status === 'public' && L.accrued(S, d) > .01 && (d.holders.ST || 0) > 20); c.cash += 900; c.mg.manual = true;
  const v0 = c.cash + portMV(S, c), r = ok(act(S, { type: 'debt.trade', as: c.id, debt: bond.id, face: 10 })); assert.ok(r.accr > .1); near(c.cash + portMV(S, c), v0 - 10 * (r.avg - bond.px), 1e-6, 'accrued interest bought is not lost');
  const d = term(S, c, 40) || term(S, c, 20), rate = L.accrued(S, d), p = pure(S, () => G.previewRepay(S, c, { debt: d.id, face: 5 })); near(p.accr, 5 * rate, 1e-9); const o0 = L.owedBy(c), q = ok(act(S, { type: 'mg.repay', co: c.id, debt: d.id, face: 5 })); if (p.accr) assert.match(q.msg, /Interest to today/); near(L.owedBy(c) - o0, p.accr, 1e-9);
  const t = pure(S, () => G.previewTender(S, c, { debt: d.id, px: Math.min(1, d.px * 1.02) })); if (t.ok) { const z = ok(act(S, { type: 'mg.tenderdebt', co: c.id, debt: d.id, px: Math.min(1, d.px * 1.02) })); near(z.accr, z.face * rate, 1e-9); }
  const due = (k) => L.debtsOf(S, c).reduce((s, x) => s + (x.holders[k] || 0) * (1 + L.accrued(S, x)), 0) + (c.owed?.[k] || 0), before = Object.fromEntries(Object.keys(S.ents).map((k) => [k, S.ents[k].cash + due(k)])), f = pure(S, () => G.previewLiquidate(S, c)); if (!f.ok) assert.fail(f.why); assert.ok(f.accr > 0); near(f.owed, f.debts.reduce((s, x) => s + x.pay, 0) + L.owedBy(c), 1e-9); const held = L.debtsOf(S, c).flatMap((x) => Object.keys(x.holders)).filter((k) => k !== 'ST' && k !== 'P'), l = ok(act(S, { type: 'mg.liquidate', co: c.id })); near(l.net, f.net, 1e-6 * Math.max(1, f.net), 'the preview is the distribution'); for (const k of held) assert.ok(S.ents[k].cash >= before[k] - 1e-6, `${k} is paid in full, interest included`); assert.ok(held.length); clean(S);
});
test('at the petition, interest still due on retired paper becomes a claim with a name on it', () => {
  for (const type of ['free-fall', '363', 'prepack']) {
    const S = game('b', 33), co = levered(S); while ((S.day - co.rd + 65) % 65 < 25) step(S); const d = term(S, co, 40); take(S, d, .5); co.cash += d.face * .4; L.reduceDebt(S, d, d.face * .4, 1); const due = co.owed.P, all = L.owedBy(co); assert.ok(due > .1); sick(S, co); const f = K.previewFile(S, co.id, type); ok(K.fileCh11(S, co, { type })); const c = K.caseOf(S, co.id), st = L.debtsOf(S, co).find((x) => x.stub);
    if (c.type === 'prepack') { assert.ok(!st && co.owed, 'a prepack leaves small claims alone'); continue; } assert.equal(co.owed, undefined); near(st.face, all, 1e-9); near(st.holders.P, due, 1e-9); const k = K.classesOf(S, c).find((x) => x.key === 'GUC'); assert.ok(k.debts.includes(st.id)); if (type === c.type) near(f.classes.find((x) => x.key === 'GUC').claim, k.claim, 1e-6, 'and the filing preview counted it');
    const c0 = S.ents.P.cf.inc || 0, rd = co.rd; while (S.day % 65 !== rd) step(S); near(S.ents.P.cf.inc || 0, c0, .02, 'nobody is paid a prepetition coupon after the petition'); clean(S); for (let i = 0; i < 900 && !c.outcome; i++) step(S); assert.ok(c.outcome); assert.ok(!L.debtsOf(S, co).some((x) => x.stub)); clean(S);
  }
});
test('trade claims are not deliverable into a default swap', () => {
  const S = game('b', 33), co = levered(S), d = term(S, co, 40); co.cash += d.face * .3; L.reduceDebt(S, d, d.face * .3, 1); const T2 = JSON.parse(JSON.stringify(S)), t = T2.cos[co.id]; delete t.owed; const rec = (S, co) => { S.ents.P.port.swp.push({ id: 'cd', kind: 'cds', dir: 1, co: co.id, n: 50, rate: .05, d0: S.day, exp: S.day + 900, acc: 0, mv: 0 }); sick(S, co); K.fileCh11(S, co, { type: 'free-fall' }); return S.flags.credit[co.id].rec; }; near(rec(S, co), rec(T2, t), .01);
});

// ---------- after a reorganisation ----------
test('new shares come without the old rights plan, stake records or suspicion', () => {
  const S = game('b8', 33), co = levered(S); for (const D of L.debtsOf(S, co)) if (D.rank === 40) take(S, D, .9); co.def.pill = .15; sick(S, co, .8); ok(K.fileCh11(S, co, { type: 'prenegotiated' })); const c = K.caseOf(S, co.id); for (let i = 0; i < 700 && !c.outcome; i++) step(S); assert.equal(c.outcome, 'emerged'); assert.equal(co.def.pill, 0); const s = L.groupStake(S, 'P', co); assert.ok(s > .1, `${s}`);
  assert.equal(D.pillRoom(S, 'P', co), Infinity); const n = S.inbox.length; ok(act(S, { type: 'eq.trade', co: co.id, q: -co.shares * .001 })); for (let i = 0; i < 6; i++) step(S); assert.ok(!S.inbox.slice(n).some((m) => /Antitrust|pill|waiting period/.test(m.subj)), 'selling a few shares is not a violation'); clean(S);
});
test('the experts have made up their minds before their reports are read', () => {
  const S = game('b', 33), co = levered(S); own(S, co, .6); sick(S, co, .8); ok(act(S, { type: 'ch.file', co: co.id, kind: 'free-fall' })); const c = K.caseOf(S, co.id); while (S.day - c.d0 < 26 && c.stage !== 'closed') step(S); if (!['first', 'case'].includes(c.stage)) return; const a = K.caseView(S, c.id).valuation, pv = K.previewPlan(S, c.id); assert.equal(a.exchanged, false); const r = ok(act(S, { type: 'ch.plan', case: c.id })), b = K.caseView(S, c.id).valuation; assert.equal(b.exchanged, true); for (const k of ['debtor', 'ucc', 'court']) near(a[k], b[k], 1e-9, k); near(K.previewPlan(S, c.id, r.plan).odds, pv.odds, 1e-6);
});

// ---------- rules one desk keeps for another ----------
test('a pill a court took away stays away for a year, and a barred man runs no slate', () => {
  const S = game('pill', 5), c = plain(S, 300)[0]; c.def.court = S.day; const row = () => D.previewDefend(S, c.id).find((x) => x.how === 'pill'); assert.equal(row().ok, false); assert.match(row().why, /court/); assert.equal(D.defend(S, c, 'pill', null).ok, false); assert.equal(c.def.pill, 0); c.def.court = S.day - 260; assert.equal(row().ok, true);
  own(S, c, .1); const spec = { kind: 'proxy', by: 'P', tgt: c.id }; assert.ok(D.previewDeal(S, spec).ok); S.ents.P.barred = { d: S.day, until: S.day + 50 }; const p = pure(S, () => D.previewDeal(S, spec)); assert.equal(p.ok, false); assert.match(p.why, /barred/); assert.equal(act(S, { type: 'deal.proxy', co: c.id }).ok, false); assert.equal(S.deals.filter((d) => d.root === 'P').length, 0);
});
test('a ballot on a plan nobody else has seen is inside information', () => {
  const S = game('b', 33), co = levered(S); take(S, term(S, co, 40), .4); sick(S, co, .8); assert.equal(isInsider(S, 'P', co.id), false); co.sol = { d: S.day, due: S.day + 5, own: false, plan: { id: 'pre:' + co.id }, votes: {}, res: null }; assert.equal(isInsider(S, 'P', co.id), true); assert.match(W.previewInsider(S, 'P', co.id).msg, /ballot/); assert.equal(isInsider(S, 'R01', co.id), false);
});
test('a bidder cannot sell the target through anything it controls, nor liquidate its way round', () => {
  const S = game('bid', 5), [A, B, C] = plain(S, 700, 6000).filter((x) => !x.debt.some((i) => S.debts[i].conv) && !S.suits.some((s) => s.dft === x.id)); A.cash += 9000; own(S, A, .7); own(S, C, .7); C.cash += 500; L.moveShares(S, C.id, B, B.shares * .03, B.px); L.moveShares(S, 'P', B, B.shares * .02, B.px); L.refreshControl(S, B); assert.equal(A.ctrl, 'P'); assert.equal(C.ctrl, 'P');
  const r = ok(act(S, { type: 'deal.tender', as: A.id, co: B.id, premium: .4, pct: 1, hostile: true })); assert.ok(ownBid(S, 'P', B.id) && ownBid(S, C.id, B.id)); for (const [as, q] of [['P', -B.shares * .01], [C.id, -B.shares * .01]]) { const p = T.previewEq(S, { as, co: B.id, q }), x = act(S, { type: 'eq.trade', as, co: B.id, q }); assert.equal(p.ok, false); assert.equal(x.ok, false); assert.match(x.msg, /own offer/); }
  const l = G.previewLiquidate(S, C); assert.equal(l.ok, false); assert.match(l.why, /own offer/); ok(act(S, { type: 'deal.drop', deal: r.id })); assert.ok(T.previewEq(S, { co: B.id, q: -B.shares * .01 }).ok); clean(S);
});
test('shares under a lock-up are locked in the preview, the ticket and the block', () => {
  const S = game('lock', 3), c = own(S, plain(S, 300)[0], .2); c.lock = { until: S.day + 60, who: ['P'] }; const q = -c.shares * .05; for (const r of [T.previewEq(S, { co: c.id, q }), act(S, { type: 'eq.trade', co: c.id, q }), act(S, { type: 'eq.order', co: c.id, side: 'sell', q: -q }), T.quoteBlock(S, { co: c.id, to: 'SPN', q: -q, eid: 'P' }), act(S, { type: 'block.sell', co: c.id, to: 'SPN', q: -q })]) { assert.equal(r.ok, false); assert.match(r.msg, /locked up/); }
});
test('letters close when the thing they ask for has been done or has gone', () => {
  const S = game('mail', 5), c = own(S, plain(S, 900, 4000)[0], .08); S.flags.ma.gm[c.id] = { root: 'P', as: 'P', px: c.px * 1.05, q: L.pos(S, 'P', c.id), exp: S.day + 10 }; const m = { id: 'mx', d: S.day, subj: 'a', body: 'b', done: false, acts: [{ label: 'x', act: { type: 'deal.greenmail', co: c.id, as: 'P' } }] }; S.inbox.push(m); step(S); assert.ok(!m.done); L.moveShares(S, 'P', c, -c.shares * .04, c.px); step(S); assert.ok(m.done && m.lapsed); assert.equal(S.flags.ma.gm[c.id], undefined);
  const j = { id: 'my', d: S.day, subj: 'a', body: 'b', done: false, acts: [{ label: 'x', act: { type: 'lmt.join', lmt: 'gone', amt: 1 } }] }; S.inbox.push(j); step(S); assert.ok(j.done && /over/.test(j.result));
});

// ---------- the newspaper ----------
const RX = (t) => new RegExp('^' + t.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\w+\}/g, '.*') + '$', 'i'), from = (n) => (HEADLINES[n.key] || []).filter((t) => RX(t.h).test(n.hl) && RX(t.b).test(n.body));
test('headlines that claim something run when it is so, and never when it is not', () => {
  const seen = {}, note = (S, key, facts) => { const n = S.news.filter((x) => x.key === key).at(-1); assert.ok(n, key); const t = from(n); assert.ok(t.length, `${key}: ${n.hl}`); for (const x of t) if (x.if && t.length === 1) for (const k in x.if) assert.ok([].concat(x.if[k]).includes(facts[k]), `${key} says ${k}=${x.if[k]}: ${n.hl}`); if (t.every((x) => x.if)) seen[key] = (seen[key] || 0) + 1; };
  for (let i = 0; i < 14; i++) {
    const S = game('press', 5); S.rng = (S.rng + i * 7919) >>> 0; const [c, e] = plain(S, 300, 3000); own(S, c, .55); G.default.actions['mg.hire']; c.ceo.since = 0; if (act(S, { type: 'mg.hire', co: c.id, i: 1 }).ok) { note(S, 'ceo_out', { fired: true, interim: false }); note(S, 'ceo_in', { interim: false, cutter: c.ceo.cost >= .6 }); } if (act(S, { type: 'mg.issue', co: c.id, amt: c.px * c.shares * .1, how: i % 2 ? 'rights' : 'seo', backstop: true }).ok) note(S, 'offering', { how: i % 2 ? 'rights' : 'placing' });
    const r = act(S, { type: 'deal.tender', co: e.id, premium: .4, pct: 1, hostile: true }); if (r.ok) { note(S, 'tender_launch', { hostile: true, cash: true, pill: e.def.pill > 0 }); act(S, { type: 'deal.drop', deal: r.id }); note(S, 'tender_fail', { why: 'withdrawn' }); }
    const A = game('b', 33); A.rng = (A.rng + i * 104729) >>> 0; const co = levered(A), type = ['free-fall', '363', 'prenegotiated', 'prepack'][i % 4]; sick(A, co, .8); const by = i % 7 === 6 ? 'creditors' : 'company'; ok(K.fileCh11(A, co, { type, by })); const cs = K.caseOf(A, co.id); if (by === 'creditors') { note(A, 'ch11_invol', {}); assert.ok(!A.news.some((n) => n.key === 'ch11_file' && n.cos.includes(co.id))); continue; }
    note(A, 'ch11_file', { ...K.newsFacts(cs), offers: cs.offers.length > 0 }); for (let k = 0; k < 14; k++) step(A); if (cs.dip) note(A, 'ch11_dip', { prime: cs.dip.prime, roll: cs.dip.roll > 0, rivals: cs.offers.some((x) => x.by !== cs.dip.by) });
  }
  for (const k of ['ceo_out', 'offering', 'tender_launch', 'tender_fail', 'ch11_file']) assert.ok(seen[k] > 0, `${k}: nothing particular was ever said`);
  assert.ok(templates('ch11_file', { type: 'prenegotiated', rsa: false, balked: true }).every((t) => !/agreed terms|negotiated before/.test(t.b))); assert.ok(templates('ch11_exit', {}).every((t) => !/holds most/.test(t.b)));
});

// ---------- damages, and people who cannot pay them ----------
test('a judgment against a lender who has since failed balances, and nobody is paid twice', () => {
  const S = game('dmg', 20), co = levered(S), d = term(S, co, 20); for (const h of Object.keys(d.holders)) if (h !== 'R05') L.moveDebt(S, h, 'R05', d, d.holders[h] * .4, d.px); co.sent -= .5; const id = 'Ltest', out = Object.keys(d.holders).find((k) => S.ents[k]?.kind === 'credit');
  S.lmts.push({ id, co: co.id, kind: 'uptier', by: co.id, stage: 'closed', done: true, d0: S.day - 30, d1: S.day - 5, exp: S.day - 5, spec: { outs: 'excluded', roll: 1, late: .85, lead: ['R05'], target: [] }, signed: {}, refused: {}, tbl: {}, log: [], ids: [], claims: [{ claim: 'Breach of pro rata sharing', how: 'open' }], merit: .5, took: { R05: .6, P: .4 }, out: { [out]: 40 }, lost: 40, lit: null, plf: [], result: { raised: 50, rolled: 100 }, front: 'R05', undo: null }); const L0 = S.lmts.at(-1);
  S.ents.R05.bust = S.day; S.ents.R05.cash = 0; S.ents.P.cash = 1; const tot = () => Object.values(S.ents).reduce((s, e) => s + e.cash, 0), c0 = tot(), f0 = S.ents[out].cash; const how = Z.resolveLmtSuit(S, { ref: id }, 'win', { remedy: 'damages', f: .5 }); assert.equal(how, 'damages'); near(tot(), c0, 1e-9, 'cash moves, none appears'); near(S.ents[out].cash - f0, 20, 1e-9); near(L0.res.pay.P, 8, 1e-9); assert.ok(S.ents.P.cash < 0); clean(S); do step(S); while (S.day % 5); assert.equal(S.ents.R05.cash, 0, 'the administrator settles the rest'); clean(S);
  const x = fileSuit(S, { kind: 'claim', plf: 'P', dft: 'R05', amt: 10, merit: .9, days: 5, quiet: true }); assert.ok(x); for (let i = 0; i < 12; i++) step(S); clean(S);
});

// ---------- one of everything ----------
test('a player who tries everything leaves the books balanced and the prose intact', { timeout: 600000 }, () => {
  const BAD = /undefined|NaN|\bnull\b|\{\w+\}|\$-|\[object|Infinity|\$\$/;
  for (const [seed, scenario, days] of [['w1', 'bust', 90], ['w2', 'junk', 70]]) {
    const S = newGame({ seed, scenario, years: 0 }); S.ents.P.cash += 6000; const r = mkRng('soak' + seed), ch = (p) => rnd(r) < p, rr = (a, b) => a + (b - a) * rnd(r), pick = (a) => (a.length ? a[Math.floor(rnd(r) * a.length)] : null); let n = 0, done = 0, li = 0; const lastN = { n: S.news.at(-1)?.id, m: null };
    const txt = (t, w) => assert.ok(typeof t === 'string' && !BAD.test(t), `${w}: ${t}`), prose = () => { for (let i = S.news.length - 1; i >= 0 && S.news[i].id !== lastN.n; i--) { txt(S.news[i].hl, S.news[i].key); txt(S.news[i].body, S.news[i].key); } lastN.n = S.news.at(-1)?.id; for (let i = S.inbox.length - 1; i >= 0 && S.inbox[i].id !== lastN.m; i--) { const m = S.inbox[i]; txt(m.subj, 'letter'); txt(m.body, m.subj); for (const a of m.acts || []) txt(a.label, m.subj); } lastN.m = S.inbox.at(-1)?.id; for (; li < S.log.length; li++) txt(S.log[li].t, 'log'); };
    const pubs = () => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public'), mine = () => S.order.filter((i) => L.root(S, i) === 'P' && ['public', 'private'].includes(S.cos[i].status)), ill = () => pubs().filter((c) => c.h > .08 || c.dis), open = () => S.cases.filter((c) => !c.outcome), paper = (c) => L.debtsOf(S, c).filter((d) => d.face > 1 && d.kind !== 'RCF');
    const F = [
      () => { const c = pick(ch(.4) ? ill() : pubs()), a = c && { type: 'eq.trade', co: c.id, q: c.shares * pick([.01, .05, .12, .55]) * (ch(.7) ? 1 : -1) }; return a && [a, T.previewEq(S, a), (x, p) => { if (x.ok) near(x.q, p.q, 1e-6, 'ticket'); }]; }, () => { const c = pick(ill()), d = c && pick(paper(c)), a = d && { type: 'debt.trade', debt: d.id, face: d.face * rr(.1, .5) }; return a && [a, T.previewDebt(S, a)]; },
      () => { const c = pick(pubs()), k = c && pick(Object.keys(c.holders).filter((h) => h !== 'P')); if (!k) return null; const q = c.holders[k] * pick([.2, 1]), Q = T.quoteBlock(S, { co: c.id, from: k, q, eid: 'P' }); return [{ type: 'block.buy', co: c.id, from: k, q, px: Q.px }, Q]; }, () => { const c = pick(pubs()), kind = pick(['tender', 'merger', 'lbo', 'proxy']), s = { kind, by: 'P', tgt: c.id, premium: rr(.1, .7), pct: pick([.51, 1]) }, p = D.previewDeal(S, s); for (const w of p.warnings || []) txt(w, 'deal'); return [{ type: { tender: 'deal.tender', merger: 'deal.merge', lbo: 'deal.lbo', proxy: 'deal.proxy' }[kind], co: c.id, premium: s.premium, pct: s.pct }, p]; },
      () => { const d = pick(S.deals.filter((x) => x.root === 'P' && x.kind !== 'proxy')); if (!d) return null; const px = d.px * rr(1.01, 1.2), p = D.previewDeal(S, { ...D.dealSpec(S, d.id), px }); return [{ type: 'deal.raise', deal: d.id, px }, p, (x) => { if (x.ok) near(d.fin.cheque, p.cashClose, 1e-6 * Math.max(1, p.cashClose), 'raise'); }]; }, () => { const d = pick(S.deals.filter((x) => x.root === 'P')); return d && ch(.4) ? [{ type: 'deal.drop', deal: d.id }] : null; },
      () => { const c = pick(ill()), kind = pick(['cds', 'trs']), a = c && { type: 'swp.open', kind, co: c.id, side: kind === 'cds' ? pick(['buy', 'sell']) : pick(['long', 'short']), n: rr(1, 40), q: c.shares * .02, T: 1 }; return a && [a, X.quoteSwap(S, a)]; }, () => { const m = pick(mine()); if (!m) return null; const c = S.cos[m], d = pick(L.debtsOf(S, c)), a = { co: m, ...pick([{ type: 'mg.dividend', amt: .1 * Math.max(1, c.cash) }, { type: 'mg.repay', debt: d?.id, face: (d?.face || 1) * .3 }, { type: 'mg.tenderdebt', debt: d?.id, px: (d?.px || 1) * 1.02 }, { type: 'mg.issue', amt: c.px * c.shares * .1, how: pick(['seo', 'rights']) }, { type: 'mg.sellseg', seg: c.segs[0].id }, { type: 'mg.spin', segs: [c.segs[0].id] }, { type: 'mg.liquidate' }]) }, p = G.previewAct(S, a); return [a, p]; },
      () => { const own = ch(.6), m = own ? pick(mine()) : pick(ill())?.id; if (!m) return null; const kind = pick(['free-fall', 'prenegotiated', 'prepack', '363']), p = L.root(S, m) === 'P' ? K.previewFile(S, m, kind) : K.previewInvoluntary(S, m); return [{ type: 'ch.file', co: m, kind }, p]; }, () => { const l = pick(S.lmts.filter((x) => x.stage === 'soliciting')); return l && [{ type: pick(['lmt.vote', 'lmt.join']), lmt: l.id, yes: ch(.5), amt: rr(1, 20) }]; }, () => { const c = pick(ill()); return c && [{ type: 'lmt.propose', co: c.id, kind: pick(['uptier', 'dropdown', 'exchange']) }]; },
      () => { const c = pick(open()); if (!c) return null; const it = pick(c.challenge?.items || []); return [{ case: c.id, ...pick([{ type: 'ch.dip', amt: c.need, spread: .09, fee: .02, roll: 1, prime: ch(.5) }, { type: 'ch.committee', join: true }, { type: 'ch.challenge', item: it?.id }, { type: 'ch.expert', side: 'high' }, { type: 'ch.claims' }, { type: 'ch.plan' }, { type: 'ch.vote', yes: ch(.5) }, { type: 'ch.bid', kind: 'cash', amt: marketEV(S, S.cos[c.co]) }, { type: 'ch.convert', to: pick(['plan', '363', '7']) }]) }]; }, () => { const m = pick(S.inbox.filter((x) => !x.done && x.acts?.length)); return m && [{ type: 'inbox.answer', id: m.id, i: Math.floor(rnd(r) * m.acts.length) }]; },
    ];
    for (let d = 0; d < days; d++) {
      step(S); prose(); clean(S); if (S.ents.P.cash < -500) S.ents.P.cash = 2000; S.over = null;
      for (let j = 0; j < 5; j++) { const f = pick(F), J = d % 9 === j ? JSON.stringify(S) : null, q = f(); if (J) assert.equal(JSON.stringify(S), J, `impure: ${f}`); if (!q) continue; const [a, p, post] = q, x = act(S, a); n++; done += +x.ok; assert.equal(typeof x.ok, 'boolean'); txt(x.msg, a.type); if (p && typeof p.ok === 'boolean') assert.equal(x.ok, p.ok, `${a.type}: the preview said ${p.ok} (${p.why || p.msg}), the action ${x.msg}`); post?.(x, p); const b = audit(S); assert.deepEqual(b, [], JSON.stringify(a)); }
    }
    prose(); const J = JSON.stringify(S); assert.equal(JSON.stringify(JSON.parse(J)), J); const A = JSON.parse(J), B = JSON.parse(J); step(A); step(B); assert.equal(JSON.stringify(A), JSON.stringify(B)); assert.ok(done > n * .3, `${done} of ${n}`);
  }
});
