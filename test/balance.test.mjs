// The levers the balance rests on (docs/BALANCE.md), and that every projection knows about them.
import test from 'node:test'; import assert from 'node:assert/strict';
import { startGame, step, act, audit } from '../js/engine/index.js';
import { IND, IND_IDS, CMD } from '../js/data/industries.js';
import * as CO from '../js/engine/company.js';
import * as D from '../js/engine/deals.js';
import * as M from '../js/engine/manage.js';
import * as V from '../js/engine/valuation.js';
import * as F from '../js/analytics/forecast.js';
import { futPx } from '../js/engine/macro.js';
import { quoteEq, TAPE, sentDaily } from '../js/engine/market.js';
import { absorb, spinOff, goPrivate } from '../js/engine/corp.js';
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

test('cheapness takes about two years to halve, on the tape and in every projection', () => {
  const half = Math.log(2) / TAPE.k; assert.ok(half > 1.7 && half < 2.4, half); assert.ok(TAPE.sent / Math.sqrt(2 * TAPE.k) < .29, 'and is no larger than it was');
  const S = world(), c = plain(S)[0], at = (x) => { c.sent = x; const p = M.project(S, c, { years: 2 }).path.at(-1).ev, f = F.projectCompany(S, c.id, { years: 2 }).q.at(-1).ev; c.sent = 0; return [p, f]; }, [p1, f1] = at(-.2), [p0, f0] = at(0); near(Math.log(p1 / p0), -.2 * Math.exp(-2 * TAPE.k), .003); near(Math.log(f1 / f0), -.2 * Math.exp(-2 * TAPE.k), .02);
  // and the tape itself, with the dice held at nothing
  const T = world(), t = T.cos[c.id], k = TAPE.sent; TAPE.sent = 0; try { t.sent = -.2; for (let d = 0; d < 520; d++) sentDaily(T, t); } finally { TAPE.sent = k; } near(t.sent, -.2 * Math.exp(-2 * TAPE.k), .002);
});

test('a company off the exchange stops paying to be on it, and pays again the day it comes back', () => {
  const S = world(), c = plain(S, (x) => V.coRev(x) < 300)[0], big = plain(S, (x) => V.coRev(x) > 8000)[0], w = c.segs.reduce((a, s) => a + s.rev * IND[s.ind].mgn, 0), bill = CO.listingBill(c);
  near(bill, CO.listing(c) * w, 1e-9); assert.ok(CO.listing(c) > .02 && CO.listing(c) <= CO.LISTED.share && CO.listing(big) < CO.listing(c) / 2 && CO.listingBill(big) > bill, 'it weighs on small companies, though big ones pay more'); assert.equal(CO.borne(c), CO.fatOf(c), 'a listed margin has it in already');
  // the same company on the same dice, on the exchange and off it: the margin parts by the bill and by nothing else
  const T = structuredClone(S), t = T.cos[c.id]; t.status = 'private'; const gap = () => c.segs.reduce((a, s, i) => a + (t.segs[i].mgn - s.mgn) / IND[s.ind].mgn, 0) / c.segs.length; for (let i = 0; i < 80; i++) { CO.opsWeekly(S, c); CO.opsWeekly(T, t); } near(gap(), CO.listing(c), CO.LISTED.share * .12);
  // every projection knows
  const Z = world(), z = Z.cos[c.id], Q = pure(Z, () => M.offExchange(Z, z)), on = M.project(Z, z, { years: 3 }).path.at(-1), off = M.project(Z, z, { years: 3, off: true }).path.at(-1); near(Q.usd, bill, 1e-9); near((off.ebitda - on.ebitda) / (CO.listing(z) * w * off.rev / V.coRev(z)), 1, .06); near(Q.worth, off.eqv - on.eqv, 1e-9); assert.ok(Q.worth > 0 && M.offExchange(Z, { ...z }).usd > 0);
  const F0 = F.projectCompany(Z, z.id, { years: 2 }).q.at(-1).ebitda; z.status = 'private'; assert.equal(M.offExchange(Z, z).usd, 0, 'it has stopped already'); const F1 = F.projectCompany(Z, z.id, { years: 2 }).q.at(-1).ebitda; near((F1 - F0) * 4 / (off.ebitda - on.ebitda), 1, .15, 'the Lab');
});

test('whoever floats a private company is paid for what it earns once it is listed', () => {
  const S = world(), c = plain(S, (x) => V.coRev(x) < 500 && x.px * x.shares > 250 && debtsOf(S, x).every((d) => d.mat - S.day > 900))[0]; moveShares(S, 'P', c, c.shares - (c.holders.P || 0), c.px); goPrivate(S, c); refreshControl(S, c); c.ctrlDay = S.day - 300; for (const s of c.segs) s.mgn += CO.listing(c) * IND[s.ind].mgn; S.mac.vix = 14; S.mac.cr = .8;
  const m0 = c.segs[0].mgn, worth = M.snapshot(S, c).pps, P = pure(S, () => M.previewIpo(S, c, { sec: .4 })); assert.ok(P.ok, P.why); assert.match(P.warn.join(), /Being listed costs about/); assert.ok(P.fair * P.split < worth * .99, 'the price allows for it');
  const r = act(S, { type: 'mg.ipo', co: c.id, sec: .4 }); assert.ok(r.ok, r.msg); near(m0 - c.segs[0].mgn, CO.listing(c) * IND[c.segs[0].ind].mgn, 1e-6); near(P.after.pps / c.px, 1, .001, 'and the preview says where it opens'); assert.deepEqual(audit(S), []);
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

// ---------- prices and the weather ----------
const mono = (S, ind) => listed(S).filter((c) => c.ind === ind && c.segs[0].rev > V.coRev(c) * .85 && c.h < .10), mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const mark = (S, x, ids, o) => { const W = F.remark(S, F.shockView(S, x), ids, o); return ids.map((i) => Math.log(W.cos[i].px / S.cos[i].px)); };

test('a commodity is in the price on the day, and in the accounts over the year', () => {
  const S = startGame({ seed: 'balance2', difficulty: 'heir', years: 0 }), up = { cmd: { CL: Math.log(1.4) } };
  for (const [ind, lo, hi] of [['OILG', .03, .10], ['AIRL', -.14, -.03]]) {
    const ids = mono(S, ind).map((c) => c.id); assert.ok(ids.length > 2); const d1 = pure(S, () => mid(mark(S, up, ids))); assert.ok(d1 > lo && d1 < hi, `${ind} ${d1}`);
    const Z = structuredClone(S); Z.cmd.CL.x += Math.log(1.4); const V1 = F.remark(S, F.shockView(S, up), ids); for (const i of ids) Z.cos[i].px = V1.cos[i].px; const late = (q) => mid(ids.map((i) => Math.log(F.projectCompany(Z, i, { years: 1 }).q[q].px / F.projectCompany(S, i, { years: 1 }).q[q].px)));
    for (const q of [1, 2, 4]) { const r = d1 / late(q); assert.ok(r > (q > 1 ? .55 : .65) && r < 1.1, `${ind}: ${(r * 100).toFixed(0)}% of the move after ${q} quarters came on day one`); }
    const far = (y) => mid(ids.map((i) => Math.log(F.projectCompany(Z, i, { years: y }).q[y * 4].px / F.projectCompany(S, i, { years: y }).q[y * 4].px))), y1 = far(1), y4 = far(4); assert.ok(y4 / y1 > .6 && y4 / y1 < 1.3, `${ind}: ${y1.toFixed(3)} after a year and ${y4.toFixed(3)} after four, so a windfall is paid for at about what it brings in, and the shares do not give it back`);
    const m0 = S.cos[ids[0]].segs[0].mgn, W = F.shockView(S, up); assert.equal(W.cos[ids[0]].segs[0].mgn, m0, 'margins have not moved yet');
  }
  const T = structuredClone(S), a = T.cos[mono(S, 'OILG')[0].id]; T.cmd.CL.x += Math.log(1.4); step(T); const U = structuredClone(S); step(U); near(Math.log(a.px / U.cos[a.id].px), mark(S, up, [a.id])[0], .02, 'the tape does what the model says');
});

test('margins that have taken it all in are paid for in part, and nothing is counted twice', () => {
  const S = world(), s = mono(S, 'OILG')[0].segs[0], b = IND.OILG.cmd, sum = (f) => Object.keys(b).reduce((a, c) => a + b[c] * f(c), 0);
  V.soak(S, 1); near(V.ahead(S, s), sum((c) => S.cmd[c].x * (V.lasting(c) - 1)), 1e-9, 'a windfall is not for ever'); for (const c in CMD) { const k = CMD[c].k; near(V.lasting(c), .15 / (.15 + k), 1e-12); near(futPx({ ...S, day: 0, mac: { ...S.mac, gap: 0 }, cmd: { ...S.cmd, [c]: { ...S.cmd[c], x: .5, shock: 0 } } }, c, 2) / futPx({ ...S, day: 0, mac: { ...S.mac, gap: 0 }, cmd: { ...S.cmd, [c]: { ...S.cmd[c], x: 0, shock: 0 } } }, c, 2), Math.exp(.5 * Math.exp(-2 * k)), 1e-9, 'the futures and the shares believe in the same half-life'); }
  const v0 = V.segEV(S, s); S.cmd.CL.x += .3; const v1 = V.segEV(S, s); for (let w = 0; w < 200; w++) V.soak(S); s.mgn += .3 * b.CL; const v2 = V.segEV(S, s); assert.ok(v1 > v0 && v2 > v1); near((v1 - v0) / (v2 - v0), V.AHEAD.now, .03, 'the share paid at once');
  const x = structuredClone(S); x.cmd.CL.x = 5; const y = structuredClone(S); y.cmd.CL.x = 1.3; near(V.push(x, 'OILG'), V.push(y, 'OILG'), 1e-12, 'the same limits as the accounts'); s.mgn = -.3; assert.ok(V.segEV(S, s) > 0);
  // half absorbed: the margins of a view and what it has still to absorb move together
  const Z = world(), id = mono(Z, 'AIRL').find((c) => V.capital(Z, c).D < c.ev * .5).id, up = { cmd: { CL: .3 } }, [p0] = mark(Z, up, [id]), [p5] = mark(Z, up, [id], { pass: .5 }), [p1] = mark(Z, up, [id], { pass: 1 }); assert.ok(p1 < p5 && p5 < p0 && p0 < 0 && p1 / p0 < 1.9, [p0, p5, p1].join());
});

test('slack and shocks to a trade are priced ahead by the same rule', () => {
  const S = world(), ids = mono(S, 'MACH').map((c) => c.id), g = mid(mark(S, { gap: -.02 }, ids)); assert.ok(g < -.05 && g > -.25, g); const m = mid(mark(S, { indm: { MACH: -.15 } }, ids)); assert.ok(m < -.02 && m > -.15, m); assert.equal(mid(mark(S, { indm: { AUTO: -.15 } }, ids)), 0);
});

test('what margins have taken in is bookkeeping: kept with the week, plain in the save, and absent from old ones', () => {
  const S = world(); for (const i of IND_IDS) assert.ok(Number.isFinite(S.ind[i].at)); for (const c in CMD) assert.ok(Number.isFinite(S.cmd[c].ap) && Number.isFinite(S.cmd[c].ac));
  const O = world(); for (const i of IND_IDS) delete O.ind[i].at; for (const c in CMD) { delete O.cmd[c].ap; delete O.cmd[c].ac; } const c = mono(O, 'OILG')[0], w = IND.OILG.cmd;
  near(V.ahead(O, c.segs[0]), Object.keys(w).reduce((a, k) => a + w[k] * O.cmd[k].x * (V.lasting(k) - 1), 0), 1e-9, 'nothing on its way'); const p = pure(O, () => F.projectCompany(O, c.id, { years: 1 })); assert.ok(p.ok && p.q.every((r) => r.px > 0)); assert.ok(mark(O, { cmd: { CL: .3 } }, [c.id])[0] > .02); assert.ok(M.project(O, c, { years: 1 }).rows[0].pps > 0);
  for (let i = 0; i < 6; i++) step(O); assert.ok(Number.isFinite(O.ind.OILG.at) && Number.isFinite(O.cmd.CL.ap)); assert.deepEqual(audit(O), []); assert.equal(JSON.stringify(JSON.parse(JSON.stringify(O))), JSON.stringify(O));
});

test('a rate shock hurts the most sensitive trades and leaves the defensive ones standing', () => {
  const S = startGame({ seed: 'balance2', difficulty: 'heir', years: 0 }), at = (x, i) => mid(mark(S, x, mono(S, i).filter((c) => V.capital(S, c).D < c.ev * .6).map((c) => c.id))), up = { curve: .01 / (1 - Math.exp(-2)) }; near(V.yld(F.shockView(S, up), 10) - V.yld(S, 10), .01, 1e-9);
  for (const i of ['UTIL', 'REIT', 'BLDG', 'TELE']) { const r = Math.exp(at(up, i)) - 1; assert.ok(r < -.06 && r > -.17, `${i} ${r}`); } assert.ok(at(up, 'BANK') > 0 && at(up, 'BANK') < .10);
  const u = at({ mkt: -.2 }, 'UTIL'), all = mid(mark(S, { mkt: -.2 }, listed(S).map((c) => c.id))); assert.ok(u > all * .75, `utilities ${u} against ${all}`); assert.ok(at({ mkt: -.2 }, 'LEIS') < all);
});

// ---------- the quarter in progress ----------
const eve = (S, c) => (S.day + 1 - c.rd) % 65 === 0, clone = (S) => JSON.parse(JSON.stringify(S));
test('what a company has earned since its last close is in the price before the books are, and is what the close then banks', () => {
  const S = startGame({ seed: 'accrue', difficulty: 'heir', years: 0 }); let n = 0, big = 0; for (let d = 0; d < 65; d++) {
    if (d % 3 === 0) for (const c of listed(S)) { if (!eve(S, c)) continue; const Y = clone(S), x = Y.cos[c.id], k = V.capital(S, c), f = { ...x.cf }, c0 = x.cash, due = x.taxDue || 0; assert.ok(Number.isFinite(k.ub), 'nothing accrues'); Y.day++; assert.ok(Math.abs(V.capital(Y, x).ub) < 1e-12, 'on the day itself it is in the bank');
      const q = CO.closeQuarter(Y, x); if (Math.abs(q.dbt - (f.debt || 0)) > .02 * k.D + 1e-6 || x.qx.fee > 0) continue; // a refinancing costs fees nobody foresaw
      const got = x.cash - c0 - V.capital(Y, x).D + k.D + due - (q.div - (f.div || 0)) - (q.bb - (f.bb || 0)) - (q.eqi - (f.eqiss || 0)), news = q.ebitda * (Math.exp(c.hid) - 1) * (q.tax > 0 ? 1 - CO.TAX : 1); n++; big += Math.abs(k.ub) > .005 * c.px * c.shares;
      assert.ok(Math.abs(got - k.ub - news) < .05 * Math.abs(q.ebitda) + .001 * q.rev, `${c.id}: ${k.ub} expected, ${got} banked, of which news ${news}`); } // what is left is a day's trading
    step(S); }
  assert.ok(n > 60 && big > n / 2, `${n} closes, ${big} of them worth waiting for`);
});

test('two sets of books become one without losing a quarter or counting it twice, and new books open empty', () => {
  const S = world(); for (let i = 0; i < 33; i++) step(S); const far = (c) => (S.day - c.rd + 650) % 65 > 20 && (S.day - c.rd + 650) % 65 < 60, L = plain(S, (c) => far(c) && !c.nol && V.trueEbitda(c) > 20).slice(0, 8); let a = 0, b = 0;
  for (let i = 0; i < 8; i += 2) { const X = clone(S), A = X.cos[L[i].id], B = X.cos[L[i + 1].id], u = V.unbooked(X, A) + V.unbooked(X, B), e = A.ac.ebitda + B.ac.ebitda; absorb(X, A, B, 0); near(A.ac.ebitda, e, 1e-9); near(V.unbooked(X, A), u, .12 * e, `${A.id} and ${B.id}`); a += u; b += V.unbooked(X, A); while ((X.day + 1 - A.rd) % 65) X.day++; const k = V.capital(X, A), c0 = A.cash, f = { ...A.cf }; X.day++; A.ac.wk = 13; const q = CO.closeQuarter(X, A); assert.ok(A.cash - c0 - (q.div - (f.div || 0)) - (q.bb - (f.bb || 0)) - V.capital(X, A).D + k.D < e * 1.6, 'the target\'s quarter is banked once'); }
  assert.ok(a > 1 && Math.abs(b / a - 1) < .08); const X = clone(S), co = listed(X).find((c) => c.segs.length > 1 && far(c) && !c.ctrl), was = V.unbooked(X, co), N = spinOff(X, co, [co.segs[1].id]); assert.equal(N.rd, X.day % 65); assert.equal(V.unbooked(X, N), 0, 'it has earned nothing by itself yet'); near(V.unbooked(X, co), was, .3 * Math.abs(was) + .01 * V.coRev(co) * .25, 'what the parent earned with it stays with the parent');
});

test('nobody is paid for knowing when a company reports, and the news still moves the shares', { timeout: 120000 }, () => { // it was 2% a time
  const r = [], up = [], dn = []; for (const seed of ['rd1', 'rd2']) { const S = startGame({ seed, difficulty: 'heir', years: 0 }); for (let d = 0; d < 130; d++) { const w = listed(S).filter((c) => eve(S, c)).map((c) => [c, c.px, c.shares, c.hid]); step(S); for (const [c, p, n, h] of w) if (c.status === 'public' && !c.deal && Math.abs(c.shares / n - 1) < .2) { const q = c.q.at(-1), x = (c.px - q.div / q.sh) / p - 1 - S.idxR; r.push(x); if (h > .02) up.push(x); if (h < -.02) dn.push(x); } } }
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length; assert.ok(r.length > 900); near(avg(r), 0, .009, 'results day, dividend included, less the index'); assert.ok(avg(up) > .04 && avg(dn) < -.04, `beats ${avg(up)}, misses ${avg(dn)}`);
});

test('a large week of growth news is on the wire for a company the player holds or watches, with the right sign, and for no other', () => {
  const S = startGame({ seed: 'balance2', difficulty: 'heir', years: 0 }), [own, eyed, other] = plain(S, (c) => IND[c.ind].vol > .28), id0 = S.news.length; moveShares(S, 'P', own, own.shares * .02, own.px); S.watch = [eyed.id]; S.day += 5 - S.day % 5; let ups = 0, downs = 0, quiet = 0;
  for (let w = 0; w < 400; w++) for (const c of [own, eyed, other]) { const g0 = c.segs.map((s) => s.g), n0 = S.news.length, rng = S.rng; for (let d = 0; d < 5; d++) { S.day = w * 5 + d + 1000 * 5; CO.outlookDaily(S, c); }
      const v = (g) => c.segs.reduce((a, s, i) => a + s.rev * Math.max(s.mgn, .01) * V.growX(g[i]), 0), x = Math.log(v(c.segs.map((s) => s.g)) / v(g0)), n = S.news.slice(n0).filter((y) => /^outlook/.test(y.key)); assert.equal(c.fc, undefined, 'the week is closed'); assert.notEqual(S.rng, rng);
      if (c === other) { assert.equal(n.length, 0); } else if (n.length) { assert.equal(n.length, 1); assert.deepEqual(n[0].cos, [c.id]); assert.equal(n[0].tone, Math.sign(x)); assert.ok(Math.abs(x) >= .034); assert.match(n[0].hl, x > 0 ? /raise|warm|faster/ : /trim|cool|slowly/); assert.match(n[0].body, x > 0 ? /adds about/ : /takes about/); assert.ok(!/undefined|NaN|\{/.test(n[0].hl + n[0].body)); x > 0 ? ups++ : downs++; } else { quiet++; assert.ok(Math.abs(x) < .12, 'nothing large goes unsaid'); } for (const [i, s] of c.segs.entries()) s.g = g0[i]; }
  assert.ok(ups > 3 && downs > 3, `${ups} up, ${downs} down`); assert.ok(ups + downs < 800 * .15, 'not every week'); assert.ok(S.news.length >= id0);
  const run = (watch) => { const X = world(), L = listed(X), n0 = X.news.length; X.watch = watch ? L.map((c) => c.id) : []; for (let d = 0; d < 40; d++) { X.day++; for (const c of L) CO.outlookDaily(X, c); } return [X.rng, L.map((c) => c.segs[0].g).join(), X.news.length - n0]; }, [ra, ga, na] = run(false), [rb, gb, nb] = run(true); assert.equal(na, 0); assert.ok(nb > 20); assert.equal(ra, rb, 'the market does not care who is looking'); assert.equal(ga, gb);
});
