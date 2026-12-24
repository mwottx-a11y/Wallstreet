// The levers the balance rests on (docs/BALANCE.md), and that every projection knows about them.
import test from 'node:test'; import assert from 'node:assert/strict';
import { startGame, step, act, audit } from '../js/engine/index.js';
import { IND } from '../js/data/industries.js';
import * as CO from '../js/engine/company.js';
import * as D from '../js/engine/deals.js';
import * as M from '../js/engine/manage.js';
import * as V from '../js/engine/valuation.js';
import * as F from '../js/analytics/forecast.js';
import { quoteEq, TAPE } from '../js/engine/market.js';
import { moveShares, refreshControl, publicFloat, debtsOf } from '../js/engine/ledger.js';

const BASE = JSON.stringify(startGame({ seed: 'balance', difficulty: 'heir', years: 0 })), world = () => JSON.parse(BASE);
const near = (a, b, e, m = '') => assert.ok(Math.abs(a - b) <= e, `${m} ${a} vs ${b}`);
const pure = (S, f) => { const j = JSON.stringify(S), r = f(); assert.equal(JSON.stringify(S), j, 'a preview wrote to the state'); return r; };
const listed = (S) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.deal);
const own = (S, c, days = 0) => { moveShares(S, 'P', c, c.shares * .55, c.px); refreshControl(S, c); c.ctrlDay = S.day - days; assert.equal(c.ctrl, 'P'); return c; };
const plain = (S, f = () => true) => listed(S).filter((c) => !c.ctrl && !c.def.pill && c.h < .01 && c.mg.cost === 0 && publicFloat(c) > c.shares * .6 && c.px * c.shares > 150 && f(c));

test('companies differ in what they waste, and the difference is on the accounts', () => {
  const S = world(), fat = listed(S).map((c) => c.fat).sort((a, b) => a - b), at = (p) => fat[Math.floor(p * (fat.length - 1))]; assert.ok(fat.every((x) => x >= 0 && x <= .6)); near(at(.5), CO.OVERHEAD.base, .035, 'the ordinary company'); assert.ok(at(.95) > at(.5) + .06 && at(.05) < at(.5) - .05);
  const c = listed(S).sort((a, b) => b.fat - a.fat)[0], O = pure(S, () => M.overheads(S, c)); near(O.pts * V.coRev(c), O.usd, 1e-9); assert.ok(O.pts > O.peer && O.months(1) > 3 && O.months(1) < O.months(.5)); assert.equal(O.months(0), null);
});

test('overheads can be cut once: most of the saving lasts, and cutting on takes the business with it', () => {
  const S = world(), c = plain(S).sort((a, b) => b.fat - a.fat)[0], W = 1 / 52, run = (plan) => { const s = { q: c.segs[0].q }, I = IND[c.segs[0].ind]; let fat = c.fat; const m = []; for (let w = 0; w < 260; w++) { const mg = { capex: 1, rnd: 1, cost: plan(w / 52) }; fat = CO.fatStep(c, mg, W, fat); s.q += CO.drift(s.q, mg, c.ceo, fat) * W; m.push(CO.runMargin(I, s.q, 0, mg, c.ceo, fat) / I.mgn); } return m; };
  const leave = run(() => 0), stop = run((t) => (t < 2 ? 1 : 0)), on = run(() => 1); assert.ok(stop[100] > leave[100] + c.fat * .7, 'the cuts show'); assert.ok(stop[259] > leave[259] + c.fat * .35, 'three years on, most of it is still there'); assert.ok(on[259] < stop[259], 'five years of cutting is worse than two');
  assert.ok(CO.wound(0) > CO.wound(c.fat) * 3); assert.ok(CO.cutBill(c.segs, { cost: 1 }, W, c.fat) > 0 && CO.cutBill(c.segs, { cost: 0 }, W, c.fat) === 0);
});

test('the plan preview, the pro forma and the simulation expect of a programme what the engine then does', { timeout: 120000 }, () => {
  const S = world(), c = own(S, plain(S, (x) => x.segs.length < 3).sort((a, b) => b.fat - a.fat)[0]); act(S, { type: 'mg.policy', co: c.id, cost: 1 }); const P = pure(S, () => M.project(S, c, { years: 2 })), R = pure(S, () => F.projectCompany(S, c.id, { years: 2 })); assert.ok(R.ok, R.msg);
  const js = JSON.stringify(S), n = 6, mg = [], fat = []; let one = 0; for (let k = 0; k < n; k++) { const X = JSON.parse(js), x = X.cos[c.id]; X.rng = (k * 7919 + 17) >>> 0; for (let d = 0; d < 260; d++) { step(X); X.inbox = []; } if (x.status !== 'public') continue; mg.push(V.trueEbitda(x) / V.coRev(x)); fat.push(x.fat); one += x.q.slice(-4).reduce((a, q) => a + q.one, 0) / n; assert.deepEqual(audit(X), []); }
  const avg = mg.reduce((a, x) => a + x, 0) / mg.length, m1 = P.path.find((r) => r.y >= 1).mgn; near(m1, avg, .18 * Math.abs(avg), 'margin after a year'); near(m1, R.y[0].ebitda / R.y[0].rev, .2 * Math.abs(m1), 'the two projections'); let f = c.fat; for (let w = 0; w < 52; w++) f = CO.fatStep(c, c.mg, 1 / 52, f); near(fat[0], f, .02); assert.ok(one < 0, 'severance is on the income statement');
  const w = pure(S, () => M.previewPolicy(S, c, { cost: 1 })).warn.join(' '); assert.match(w, /above a lean operator/); c.fat = .01; assert.match(M.previewPolicy(S, c, { cost: .6 }).warn.join(' '), /no overhead left/);
});

test('the finance director says when there is nothing left to cut, and stopping is one tap', () => {
  const S = world(), c = own(S, plain(S)[0]); act(S, { type: 'mg.policy', co: c.id, cost: 1 }); c.fat = .03; let m = null; for (let d = 0; d < 70 && !m; d++) { step(S); m = S.inbox.find((x) => x.kind === 'policy' && x.cos?.includes(c.id)); } assert.ok(m, 'no letter'); assert.ok(act(S, { type: 'inbox.answer', id: m.id, i: 0 }).ok); assert.equal(c.mg.cost, 0); assert.equal(S.inbox.filter((x) => x.kind === 'policy').length, 1);
});

test('overheads travel with the businesses that carry them', () => {
  const S = world(), A = plain(S)[0], B = plain(S, (c) => c !== A)[1], w = (c) => c.segs.reduce((a, s) => a + s.rev * IND[s.ind].mgn, 0), want = (A.fat * w(A) + B.fat * w(B)) / (w(A) + w(B)); near(CO.mixFat(A, B.segs, B.fat), want, 1e-12); assert.ok(want >= Math.min(A.fat, B.fat) && want <= Math.max(A.fat, B.fat));
});

test('a company can be put up for sale, and the premium has to be waited for', () => {
  const S = world(), c = own(S, plain(S, (x) => x.px * x.shares < 1500).find((x) => { const T = JSON.parse(BASE), y = T.cos[x.id]; own(T, y, 600); return D.previewShop(T, y.id).trade > 1; })), N = pure(S, () => D.previewShop(S, c.id)); assert.ok(N.ok, N.why); assert.ok(N.hi < N.px * 1.06 && /year and a half/.test(N.warnings.join())); c.ctrlDay = S.day - 600; const P = pure(S, () => D.previewShop(S, c.id)); assert.ok(P.lo > P.px * 1.1 && P.hi > P.lo);
  const x = plain(S, (y) => y !== c)[0]; assert.equal(act(S, { type: 'deal.shop', co: x.id }).ok, false); const cash = c.cash, r = act(S, { type: 'deal.shop', co: c.id }); assert.ok(r.ok, r.msg); near(cash - c.cash, P.fee, 1e-9); assert.equal(D.previewShop(S, c.id).ok, false);
  let m = null; for (let d = 0; d < 75 && !m; d++) { step(S); m = S.inbox.find((y) => !y.done && y.cos?.includes(c.id) && /Proposal for|No buyer/.test(y.subj)); } assert.ok(m, 'nobody wrote'); assert.deepEqual(audit(S), []); if (/Proposal/.test(m.subj)) { const d = S.deals.find((y) => y.id === m.deal); assert.ok(D.offerVal(S, d) / d.p0 > 1.08 && D.offerVal(S, d) / d.p0 < 1.45); assert.ok(act(S, { type: 'inbox.answer', id: m.id, i: 0 }).ok); assert.ok(d.signed); }
});

test('a controller who buys the public out just before a sale hears about it', () => {
  let suits = 0, heat = 0, n = 0; for (let k = 0; k < 5; k++) { const S = JSON.parse(BASE), c = own(S, plain(S, (x) => x.px * x.shares < 1500 && x.px * x.shares > 150).find((x) => { const T = JSON.parse(BASE), y = T.cos[x.id]; own(T, y, 600); return D.previewShop(T, y.id).trade > 1; }), 600); S.rng = (k * 977 + 5) >>> 0; assert.match(D.previewShop(S, c.id).warnings.join(), /what only you know/); const h0 = S.ents.P.heat || 0; assert.ok(act(S, { type: 'deal.shop', co: c.id }).ok); act(S, { type: 'eq.trade', co: c.id, q: c.shares * .1 }); for (let d = 0; d < 75 && !S.deals.some((x) => x.tgt === c.id); d++) step(S); if (!S.deals.some((x) => x.tgt === c.id)) continue; n++; heat += (S.ents.P.heat || 0) - h0; suits += S.suits.filter((x) => x.co === c.id && x.kind === 'fiduciary').length; } assert.ok(n > 0 && heat > n && suits > 0, `${n} sales, ${heat} heat, ${suits} suits`);
});

test('doubtful paper pays a toll, and agreed deals trade quietly', () => {
  const S = world(), c = listed(S)[0], Z = (h) => V.toll(S, h); assert.equal(Z(.01), 0); assert.ok(Z(.08) > 0 && Z(.2) >= Z(.08)); const bond = debtsOf(S, listed(S).find((x) => debtsOf(S, x).some((d) => d.kind === 'NOTE' && d.mat - S.day > 900))).find((d) => d.kind === 'NOTE'), px = V.debtPx(S, bond, .15, .4); const max = V.TOLL.max; V.TOLL.max = 0; const free = V.debtPx(S, bond, .15, .4); V.TOLL.max = max; assert.ok(px < free);
  const q = c.adv, a = quoteEq(S, c, q).impact; c.deal = 'x'; S.deals.push({ id: 'x', kind: 'merger', tgt: c.id, odds: .9 }); assert.ok(quoteEq(S, c, q).impact < a * .5); assert.ok(TAPE.sent > 0);
});

test('after the flood people want more for owning shares, and forget slowly', () => {
  const S = startGame({ seed: 'balance', scenario: 'bust', years: 0 }), s0 = S.mac.scar; assert.ok(s0 < -.03); for (let d = 0; d < 130; d++) step(S); assert.ok(S.mac.scar > s0 && S.mac.scar < s0 * .8); const T = JSON.parse(JSON.stringify(S)); T.mac.scar = 0; const y = (X) => F.macroPath(X, null, 2).rows.at(-1).mkt; assert.ok(y(S) < y(T), 'the forecast knows'); assert.equal(world().mac.scar, undefined);
});

test('saves from before overheads and scars still load and run', () => {
  const S = world(); for (const i of S.order) { delete S.cos[i].fat; delete S.cos[i].lax; } delete S.mac.scar; const c = own(S, plain(S)[0]); assert.ok(M.overheads(S, c).usd > 0); assert.ok(M.previewPolicy(S, c, { cost: 1 }).ok && F.projectCompany(S, c.id, { years: 2 }).ok); for (let d = 0; d < 80; d++) step(S); assert.deepEqual(audit(S), []); assert.ok(c.fat > 0);
});
