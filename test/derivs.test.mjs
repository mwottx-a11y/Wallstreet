// The derivatives desk and the trading actions: pricing identities, margin, settlement, corporate
// actions, credit events, capital movements, blocks. Most tests freeze the market (only the desk's own
// daily run advances) so that every dollar can be traced to a contract rather than to luck.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, startGame, step, act, audit } from '../js/engine/index.js';
import * as D from '../js/engine/derivs.js';
import * as T from '../js/engine/trade.js';
import * as L from '../js/engine/ledger.js';
import { account, netWorth, tradeEq, quoteEq, held as group } from '../js/engine/market.js';
import { spreadOf, swapRate, yld, annuity } from '../js/engine/valuation.js';
import { killCompany, goPrivate, absorb, spinOff, distributeSpin } from '../js/engine/corp.js';
import { payDividend } from '../js/engine/company.js';
import { vixOf, stir, swing, futPx, macroDaily, macroWeekly } from '../js/engine/macro.js';
import { CMD, CMD_IDS } from '../js/data/industries.js';
import { hash } from '../js/engine/util.js';
import { cmdFan } from '../js/analytics/forecast.js';
import { H } from '../js/engine/hooks.js';

const near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b} (tol ${tol})`);
const game = (seed = 't', days = 0, o = {}) => { const S = newGame({ seed, difficulty: 'heir', years: 0, ...o }); for (let i = 0; i < days; i++) step(S); return S; };
const pub = (S) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.deal).sort((a, b) => b.px * b.shares - a.px * a.shares);
const strike = (S, und, exp, m = 1) => { const t = D.spotOf(S, D.undOf(S, und), exp) * m; return D.strikes(S, und, exp).reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a)); };
const ok = (r) => { assert.equal(r.ok, true, r.msg); assert.ok(r.msg.length > 10 && !/undefined|NaN/.test(r.msg), r.msg); return r; };
const clean = (S) => assert.deepEqual(audit(S), []);
const tick = (S) => { S.day++; S.idxR = 0; D.default.daily(S); }; // time passes, nothing moves
const wealth = (S, eid = 'P') => { const e = L.ent(S, eid); let v = e.cash + D.derivMV(S, e); for (const k in e.port.eq) v += e.port.eq[k].q * S.cos[k].px; return v; };
const calm = (S, id) => { S.cos[id].div = 0; return S.cos[id]; };

test('calendar: expiries are the monthly and quarterly Fridays', () => {
  const S = game(); for (const day of [0, 18, 19, 40, 63, 64, 65, 200]) {
    S.day = day; const x = D.expiries(S), f = D.futExps(S);
    assert.ok(x.every((d) => d > day && d % 5 === 4 && [19, 39, 64].includes(d % 65)), `${x}`); assert.ok(x.at(-1) - day > 400 && x.at(-1) - day <= 520);
    assert.ok(f.filter((d) => d % 65 === 64).length >= 6 && f[0] === x[0]); assert.deepEqual([...x].sort((a, b) => a - b), x);
  }
});

test('put-call parity and option bounds', () => {
  const S = game('parity', 3);
  for (const exp of D.expiries(S)) for (const r of D.chain(S, 'idx', exp).rows) { const c = D.chain(S, 'idx', exp); near(r.C.px - r.P.px, Math.exp(-c.r * c.T) * (c.fwd - r.k), 1e-6 * r.k, 'index parity'); break; }
  const c = D.chain(S, 'idx', D.expiries(S)[4]); for (const r of c.rows) near(r.C.px - r.P.px, Math.exp(-c.r * c.T) * (c.fwd - r.k), 1e-6 * r.k);
  for (const und of [pub(S)[10].id, pub(S)[120].id, 'CL', 'ZC', 'GC']) for (const exp of [D.expiries(S)[1], D.expiries(S)[5]]) { // American: parity becomes a pair of inequalities
    const c = D.chain(S, und, exp), qf = Math.exp((c.carry - c.r) * c.T), df = Math.exp(-c.r * c.T);
    for (const r of c.rows) { const x = r.C.px - r.P.px; assert.ok(x <= c.spot - r.k * df + 1e-6 * r.k + (c.carry > c.r ? c.spot * (1 / qf - 1) : 0) && x >= c.spot * qf - r.k - 1e-6 * r.k, `${und} ${r.k}: ${x}`); assert.ok(r.C.px >= Math.max(0, c.spot - r.k) - 1e-9 && r.P.px >= Math.max(0, r.k - c.spot) - 1e-9); assert.ok(r.C.bid <= r.C.px && r.C.px <= r.C.ask); }
    for (let i = 1; i < c.rows.length - 1; i++) { const [a, b, d] = c.rows.slice(i - 1, i + 2), w = (d.k - b.k) / (d.k - a.k); for (const s of ['C', 'P']) assert.ok(b[s].px <= w * a[s].px + (1 - w) * d[s].px + 1e-3 * c.spot * .02, `butterfly ${und} ${b.k} ${s}`); assert.ok(b.C.px <= a.C.px + 1e-9 && b.P.px >= a.P.px - 1e-9, 'monotone'); }
  }
});

test('American values agree with a binomial tree', () => {
  const tree = (cp, s, k, T, r, b, v, n = 600) => { const dt = T / n, u = Math.exp(v * Math.sqrt(dt)), p = (Math.exp(b * dt) - 1 / u) / (u - 1 / u), df = Math.exp(-r * dt), x = (S0) => Math.max(0, cp === 'C' ? S0 - k : k - S0), V = []; for (let i = 0; i <= n; i++) V[i] = x(s * u ** (2 * i - n)); for (let j = n - 1; j >= 0; j--) for (let i = 0; i <= j; i++) V[i] = Math.max(x(s * u ** (2 * i - j)), df * (p * V[i + 1] + (1 - p) * V[i])); return V[0]; };
  for (const [cp, s, k, T, r, b, v] of [['P', 100, 100, 1, .05, .05, .3], ['P', 80, 100, 1, .05, .05, .3], ['C', 100, 95, .5, .05, 0, .35], ['P', 100, 105, .5, .05, 0, .35], ['C', 100, 90, 1.5, .03, -.04, .25], ['P', 100, 110, 2, .045, .02, .4]]) near(D.optVal(cp, s, k, T, r, b, v), tree(cp, s, k, T, r, b, v), .02 * tree(cp, s, k, T, r, b, v), `${cp} ${s}/${k}`);
});

test('greeks match finite differences', () => {
  for (const [cp, s, k, T, r, b, v, am, fut] of [['C', 100, 105, .5, .04, .02, .3, false], ['P', 100, 105, .5, .04, .02, .3, false], ['C', 70, 75, .4, .04, 0, .35, true, true], ['P', 100, 110, 1, .05, .05, .3, true]]) {
    const g = D.greeksOf(cp, s, k, T, r, b, v, am, fut), f = (s1 = s, T1 = T, v1 = v, dr = 0) => D.optVal(cp, s1, k, T1, r + dr, fut ? b : b + dr, v1, am), h = s * .002;
    near(g.delta, (f(s + h) - f(s - h)) / (2 * h), 2e-3); near(g.gamma, (f(s + h * 4) - 2 * f() + f(s - h * 4)) / (16 * h * h), 1.5e-3); near(g.vega, (f(s, T, v + .002) - f(s, T, v - .002)) / .4, 3e-3); near(g.theta, (f(s, T - 1 / 520) - f(s, T + 1 / 520)), 2e-3); near(g.rho, (f(s, T, v, .001) - f(s, T, v, -.001)) / .2, 6e-3);
  }
});

test('the surface: skew, leverage, Samuelson, term structure, deal crush', () => {
  const S = game('surf', 5), P = pub(S), hi = P.filter((c) => L.totalDebt(S, c) > .6 * (c.v || 1)), lo = P.filter((c) => L.totalDebt(S, c) < .1 * (c.v || 1));
  const v = (c, m = 1) => D.ivol(S, c.id, c.px * m, .25), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  assert.ok(mean(hi.map((c) => v(c))) > 1.35 * mean(lo.map((c) => v(c))), 'leverage raises vol'); const skew = (c) => v(c, .85) / v(c, 1.15); assert.ok(P.every((c) => skew(c) > 1)); assert.ok(mean(hi.map(skew)) > mean(lo.map(skew)), 'steeper when levered');
  assert.ok(D.atmVol(S, 'CL', .1) > D.atmVol(S, 'CL', 1.5) * 1.1, 'Samuelson'); for (const v of [9, 12, 17, 24, 40, 70]) { S.mac.vix = v; near(vixOf(S), 100 * Math.sqrt(D.fairVar(S, 21 / 260)), .3, 'the volatility index on the screens is a month of the variance the desk quotes'); assert.equal(vixOf(v), vixOf(S)); near(D.quoteSwap(S, { kind: 'var', side: 'long', n: .01, T: .25 }).vix, vixOf(S) / 100, 1e-12); } S.mac.vix = 17;
  S.mac.vix = 45; assert.ok(D.atmVol(S, 'idx', .08) > D.atmVol(S, 'idx', 1.5) + .08, 'inverted when frightened'); S.mac.vix = 17;
  const c = P[30], v0 = D.atmVol(S, c.id, .5); c.deal = 'dx'; S.deals.push({ id: 'dx', kind: 'merger', tgt: c.id, by: P[1].id, px: c.px * 1.01, cash: c.px * 1.01, stock: null, odds: .95 }); assert.ok(D.atmVol(S, c.id, .5) < v0 * .5, 'agreed deal crushes vol'); S.deals.at(-1).px = c.px * 1.35; assert.ok(D.atmVol(S, c.id, .5) > v0 * .5, 'a wide spread does not');
});

test('index options and variance charge for what the index does, and a little over', () => { // they charged for a third more than it did, and selling it every quarter beat everything
  const S = game('pace', 3); let real = 0, said = 0; for (let i = 0; i < 260; i++) { said += stir(S.mac.vix) / 260; step(S); real += Math.log(1 + S.idxR) ** 2; } near(Math.sqrt(real / said), 1, .16, 'what it did in a year against what m.vix said it would');
  for (const v of [10, 14, 17, 22, 30, 50]) { S.mac.vix = v; for (const T of [.25, .5, 1]) { const over = Math.sqrt(D.fairVar(S, T)) - swing(v, T), atm = D.atmVol(S, 'idx', T) - swing(v, T); assert.ok(over > .008 && over < .012 + .06 * swing(v, T) && atm > .002 && atm < .01, `${v}, ${T}: ${over} ${atm}`); assert.ok(D.ivol(S, 'idx', S.idx * .9, T) > D.ivol(S, 'idx', S.idx * 1.1, T) * 1.05, 'the skew is where it was'); } }
  S.mac.vix = 17; const Q = D.quoteSwap(S, { kind: 'var', side: 'short', n: .1, T: .25 }), B = D.quoteSwap(S, { kind: 'var', side: 'long', n: .1, T: .25 }); assert.ok(Q.ok && B.ok); near(Q.margin, Q.maxLoss, 1e-9, 'whoever sells posts what he can lose, at two and a half times the strike'); assert.ok(Q.strike > swing(17, .25) + .004 && B.strike > Q.strike); assert.ok(B.margin < B.maxLoss);
  ok(act(S, { type: 'swp.open', kind: 'var', side: 'short', n: .1, T: .25 })); const w = S.ents.P.port.swp[0], m = D.swapIM(S, w); delete w.im; near(D.swapIM(S, w) / m, .6 / 2.625, 1e-9, 'one sold before keeps the terms it was sold on');
});

test('commodity options charge for what a contract will do, whatever shares are doing', () => {
  const S = game('cvol', 3); for (const c of CMD_IDS) { const k = CMD[c].k; for (const T of [.25, 1]) { const f = CMD[c].vol * Math.sqrt((1 - Math.exp(-2 * k * T)) / (2 * k * T)), a = D.atmVol(S, c, T); assert.ok(a > f * 1.02 && a < f * 1.08, `${c} ${a / f}`); } }
  const a = D.atmVol(S, 'CL', .5); S.mac.vix = 60; assert.equal(D.atmVol(S, 'CL', .5), a);
});

test('a commodity contract costs what the price averages by the day, however far the price has strayed', () => { // the curve believed in 45% of a move for ever, and the price gives back all of it
  const src = game('curve', 0); src.cos = {}; src.order = []; src.debts = {}; src.ents = { P: src.ents.P }; const J = JSON.stringify(src), far = { low: [], high: [], all: [] };
  for (let p = 0; p < 90; p++) { const S = JSON.parse(J), book = []; S.rng = hash(`curve${p}`) >>> 0; for (let d = 0; d < 780; d++) { if (d % 65 === 0 && d < 521) for (const c of CMD_IDS) book.push({ c, due: d + 260, f: futPx(S, c, 1), x: S.cmd[c].x }); S.day++; macroDaily(S); if (S.day % 5 === 0) macroWeekly(S); S.news = []; for (const b of book) if (b.due === d + 1) { const r = S.cmd[b.c].px / b.f - 1; far.all.push(r); if (b.x < -.4) far.low.push(r); if (b.x > .4) far.high.push(r); } } }
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length; assert.ok(far.low.length > 200 && far.high.length > 200, `${far.low.length} ${far.high.length}`); for (const k in far) near(mean(far[k]), .005, k === 'all' ? .02 : .035, k);
  const S = game('curve2', 3); for (const c of CMD_IDS) { near(futPx(S, c, 0), S.cmd[c].px, 1e-9 * S.cmd[c].px); for (const x of [-.6, .6]) { S.cmd[c].x = x; S.cmd[c].shock = x > 0 ? .15 : 0; const F = cmdFan(S, c, { years: 1 }); near(F.curve.at(-1).y / F.px.mean.at(-1), 1, .09, `${c}: the Lab and the curve expect the same`); } } // a thousand paths of a volatile thing average within a few per cent
  ok(act(S, { type: 'fut.trade', c: 'CL', exp: D.futExps(S).at(-1), q: 40 })); const one = D.derivMargin(S, S.ents.P); ok(act(S, { type: 'fut.trade', c: 'CL', exp: D.futExps(S)[1], q: -40 })); const two = D.derivMargin(S, S.ents.P); assert.ok(two > one * .3 && two < one * 1.2, `a spread between two months is margined for what the front can do alone: ${two} against ${one}`);
});

test('an option pays for the results date it lives through, once, and for no other', () => {
  const S = game('rd', 2), c = calm(S, pub(S).find((x) => !D.listed(S, { t: 'eq', id: x.id })).id), u = { t: 'eq', id: c.id }; Object.assign(c, { rd: (S.day + 12) % 65 }); const v = (d, day) => D.surface(S, u, d / 260, day), f = v(11), g = v(12);
  assert.ok(g.atm > f.atm * 1.12, `${f.atm} before the date, ${g.atm} over it`); near(g.atm ** 2 * 12 - f.atm ** 2 * 11, g.jump ** 2 * 260 + g.ordinary ** 2, .03 * g.atm ** 2, 'the difference is one day of results'); near(v(260).atm, v(260).base, 1e-9, 'a year holds four, as it always did'); near(v(30, S.day + 13).atm, v(30, S.day + 13).ordinary, 1e-9, 'once it has passed it is gone');
  const e = D.expiries(S).filter((x) => x > S.day + 12), [near1, far] = [e[0], e.find((x) => x > e[0] + 20 && x < S.day + 77)], k = strike(S, c.id, near1), T = (far - near1) / 260, h = D.surface(S, u, T, near1), P = D.payoff(S, [{ und: u, cp: 'C', k, exp: near1, q: -1, px: 0 }, { und: u, cp: 'C', k, exp: far, q: 1, px: 0 }]);
  near(P.at(k) * 1e4, D.optVal('C', k, k, T, h.r, h.b, D.ivol(S, u, h.F / Math.exp(h.b * T), T, near1), true), .02 * k, 'the far leg of a calendar spread is priced from the day the near one expires');
  c.deal = 'dx'; S.deals.push({ id: 'dx', kind: 'merger', tgt: c.id, by: pub(S)[5].id, px: c.px, cash: c.px, stock: null, odds: .9 }); assert.equal(D.dated(S, c, 12 / 260), 1, 'with a price agreed the results hardly matter');
});

test('buying a straddle for the night of the results is no longer free money', () => {
  const S = startGame({ seed: 'b2' }); let n = 0, sum = 0;
  for (let i = 0; i < 65; i++) {
    const held = S.order.map((id) => S.cos[id]).filter((c) => c.status === 'public' && !c.deal && (S.day + 1) % 65 === c.rd && !D.listed(S, { t: 'eq', id: c.id })).map((c) => { const exp = D.expiries(S).find((e) => e >= S.day + 4), C = D.chain(S, c.id, exp), x = C.rows.reduce((a, b) => (Math.abs(b.k - C.fwd) < Math.abs(a.k - C.fwd) ? b : a)); return { c, exp, k: x.k, v: x.C.px + x.P.px, sh: c.shares }; });
    step(S); for (const h of held) if (h.c.status === 'public' && !h.c.deal && Math.abs(h.c.shares / h.sh - 1) < .2) { const o = { und: { t: 'eq', id: h.c.id }, k: h.k, exp: h.exp, q: 1, mult: 100 }; sum += (D.optPx(S, { ...o, cp: 'C' }) + D.optPx(S, { ...o, cp: 'P' })) / h.v - 1; n++; }
  }
  assert.ok(n > 100, `${n} companies reported`); assert.ok(Math.abs(sum / n) < .08, `straddles made ${(sum / n * 100).toFixed(1)}% overnight at the middle price, over ${n} results`);
});

test('options: round trip costs the spread, margin follows risk, previews are pure', () => {
  const S = game('opt', 4), c = pub(S)[12], exp = D.expiries(S)[3], k = strike(S, c.id, exp), w0 = wealth(S), J = JSON.stringify(S), leg = { und: { t: 'eq', id: c.id }, cp: 'C', k, exp, q: 500 };
  const p = D.previewOpt(S, leg); assert.ok(p.ok); assert.equal(JSON.stringify(S), J); near(p.maxLoss, -p.legs[0].prem, 1e-4 * p.cost, 'long call loses its premium'); assert.equal(p.maxGain, null); assert.equal(p.breakevens.length, 1); assert.ok(p.pop > .2 && p.pop < .5);
  ok(act(S, { type: 'opt.trade', ...leg })); clean(S); const o = S.ents.P.port.opt[0]; assert.equal(o.q, 500); near(account(S, 'P').dreq, D.optMV(S, o), 1e-3, 'long premium has no loan value');
  ok(act(S, { type: 'opt.close', id: o.id })); assert.equal(S.ents.P.port.opt.length, 0); assert.ok(wealth(S) < w0 && wealth(S) > w0 - .12 * p.cost);
  const req = (legs) => { const T1 = structuredClone(S), a0 = account(T1, 'P').dreq; ok(act(T1, { type: 'opt.combo', legs })); return account(T1, 'P').dreq - a0; }, k2 = strike(S, c.id, exp, 1.12);
  const naked = req([{ ...leg, q: -500 }]), spread = req([{ ...leg, q: -500 }, { ...leg, k: k2, q: 500 }]); assert.ok(spread < naked * .6, `${spread} ${naked}`); assert.ok(spread <= 500 * 100 * (k2 - k) / 1e6 * 1.15, 'a spread cannot need much more than its width');
  const T2 = structuredClone(S); ok(act(T2, { type: 'eq.trade', co: c.id, q: .05 })); const a = account(T2, 'P').dreq; ok(act(T2, { type: 'opt.trade', ...leg, q: -500 })); assert.ok(account(T2, 'P').dreq - a < naked * .2, 'covered call');
  assert.equal(act(S, { type: 'opt.trade', ...leg, q: 5e8 }).ok, false); assert.equal(act(S, { type: 'opt.trade', ...leg, k: k * 1.0123 }).ok, false); clean(S);
});

test('expiry: value is continuous into settlement, in cash or in shares', () => {
  for (const [und, cp, m] of [['eq', 'C', .9], ['eq', 'P', 1.1], ['idx', 'P', 1.08], ['cmd', 'C', .92]]) {
    const S = game('exp' + und, 4), c = pub(S)[15], u = und === 'eq' ? c.id : und === 'idx' ? 'idx' : 'HG', exp = D.expiries(S)[0], k = strike(S, u, exp, m); if (und === 'cmd') Object.assign(S.cmd.HG, { x: 0, shock: 0, press: 0 }); S.mac.gap = 0;
    ok(act(S, { type: 'opt.trade', und: u, cp, k, exp, q: 400 })); let w = wealth(S); while (S.day < exp) { tick(S); const x = wealth(S); assert.ok(Math.abs(x - w) < .06 * Math.abs(400 * D.multOf(D.undOf(S, u)) * k / 1e6) * .3, `${und} ${S.day} ${x - w}`); w = x; }
    assert.equal(S.ents.P.port.opt.length, 0); clean(S);
  }
  const S = game('phys2', 4), c = calm(S, pub(S)[40].id), exp = D.expiries(S)[0], k = strike(S, c.id, exp, .9), fl = L.publicFloat(c); ok(act(S, { type: 'opt.trade', und: c.id, cp: 'C', k, exp, q: 2000, phys: true })); c.px = Math.max(c.px, k * 1.08); while (S.day < exp) tick(S);
  near(L.pos(S, 'P', c.id), .2, 1e-9, 'settled in shares'); near(L.publicFloat(c), fl - .2, 1e-9, 'out of the float'); const p = S.ents.P.port.eq[c.id]; assert.ok(p.cost / p.q > k, 'premium is in the basis'); clean(S);
});

// The antitrust wait on a company is over, for tests about something else.
const cleared = (S, c) => { const M = (S.flags.ma ||= { stk: {}, still: {}, seats: {}, sour: {}, cred: {}, gm: {}, knight: {}, past: [] }); (M.hsr ||= {})[c.id] = { d: S.day, clear: S.day, s: 0, last: 0, told: true }; };
test('early exercise moves shares and control, and only when it can be paid for', () => {
  const S = game('ex', 4), c = calm(S, pub(S).filter((x) => !x.ctrl && x.px * x.shares < 900 && x.px > 4 && L.publicFloat(x) > x.shares * .9)[0].id), exp = D.expiries(S)[3], k = strike(S, c.id, exp, .8), n = Math.floor(L.publicFloat(c) * .1 * 1e4); cleared(S, c); L.transferShares(S, 'PUB', 'P', c, c.shares * .45, c.px);
  ok(act(S, { type: 'opt.trade', und: c.id, cp: 'C', k, exp, q: n })); assert.notEqual(c.ctrl, 'P'); const cash0 = S.ents.P.cash; c.px = Math.max(c.px, k * 1.2); const r = ok(act(S, { type: 'opt.exercise', id: S.ents.P.port.opt[0].id })); assert.ok(r.stake > .5); assert.equal(c.ctrl, 'P'); near(cash0 - S.ents.P.cash, r.sh * k, 1e-6 * r.sh * k); clean(S);
  ok(act(S, { type: 'opt.trade', und: c.id, cp: 'P', k: strike(S, c.id, exp, 1.1), exp, q: 1000 })); const o = S.ents.P.port.opt[0], q0 = L.pos(S, 'P', c.id); c.px = o.k * .9; ok(act(S, { type: 'opt.exercise', id: o.id, q: 400 })); near(L.pos(S, 'P', c.id), q0 - .04, 1e-9); assert.equal(o.q, 600); clean(S);
  assert.equal(act(S, { type: 'opt.exercise', id: o.id, q: 601 }).ok, false); const S2 = game('ex2', 2, { difficulty: 'intern' }), c2 = pub(S2)[20], e2 = D.expiries(S2)[2]; ok(act(S2, { type: 'opt.trade', und: c2.id, cp: 'C', k: strike(S2, c2.id, e2), exp: e2, q: Math.round(4000 * Math.max(1, 70 / c2.px)) })); c2.px *= 1.05; assert.match(act(S2, { type: 'opt.exercise', id: S2.ents.P.port.opt[0].id }).msg, /under requirement|Exercise costs/);
});

test('futures: daily variation sums to the whole move, 60/40, and settles at spot', () => {
  const S = game('fut', 8, { difficulty: 'heir' }), exp = D.futExps(S)[3], P = S.ents.P, c0 = P.cash; P.tax = { st: 0, lt: 0, ord: 0, div: 0, carry: 0, paid: 0 }; const r = ok(act(S, { type: 'fut.trade', c: 'CL', exp, q: 300 })); let int = 0; const f = P.port.fut[0]; near(D.derivMV(S, P), 0, 1e-12);
  while (S.day < exp) { const i0 = P.cf.int || 0; step(S); int += (P.cf.int || 0) - i0; clean(S); } const spot = S.cmd.CL.px; near(f.last, spot, 1e-9 * spot, 'expiry at spot'); assert.equal(P.port.fut.length, 0);
  const pnl = 300 * 1000 * (spot - r.px) / 1e6; near(P.cash - c0 - int, pnl - 300 * 2e-6, 1e-6, 'variation adds up'); near(P.tax.lt, .6 * (pnl - 6e-4), 1e-6); near(P.tax.st, .4 * (pnl - 6e-4), 1e-6);
});

test('futures: limits, margin, and a corner that ends as corners do', () => {
  const S = game('corner', 7), l = D.futList(S, 'LB'), x = l[0]; assert.ok(l.length >= 7 && l.every((y) => y.margin > .03 * y.notional && y.margin < .3 * y.notional && y.bid < y.px && y.px < y.ask));
  assert.equal(act(S, { type: 'fut.trade', c: 'LB', exp: x.exp, q: Math.ceil(x.oi * .7) }).ok, false); ok(act(S, { type: 'fut.trade', c: 'LB', exp: x.exp, q: Math.ceil(x.oi * .5) })); const heat0 = S.ents.P.heat || 0;
  for (let i = 0; i < 20; i++) step(S); assert.ok(S.news.some((n) => n.key === 'cmd_corner')); assert.ok(S.inbox.some((m) => m.kind === 'corner')); assert.ok((S.ents.P.heat || 0) > heat0); assert.equal(S.ents.P.port.fut.length, 0); assert.deepEqual(S.cmd.LB.pos, {}); clean(S);
  const S2 = game('poor', 2, { difficulty: 'intern' }); assert.match(act(S2, { type: 'fut.trade', c: 'GC', exp: D.futExps(S2)[2], q: 2000 }).msg, /margin desk/);
});

test('interest-rate swap: zero at inception, continuous through settlement, pays when rates rise', () => {
  const S = game('irs', 3); for (const T1 of [1, 5, 10]) { const q = D.quoteSwap(S, { kind: 'irs', side: 'pay', n: 100, T: T1 }); near(D.swpMV(S, q.spec), 0, 1e-9); near(q.mid, swapRate(S, T1), 1e-12); }
  const r = ok(act(S, { type: 'swp.open', kind: 'irs', side: 'pay', n: 100, T: 2 })), w = S.ents.P.port.swp[0]; let v = wealth(S); for (let i = 0; i < 130; i++) { tick(S); const x = wealth(S); assert.ok(Math.abs(x - v) < .02, `day ${S.day}: ${x - v}`); v = x; } near(w.paid, 100 * (S.mac.short - r.rate) / 4 * 2, 1e-9, 'two net settlements');
  const a = D.swpMV(S, w); S.mac.lvlShock += .01; assert.ok(D.swpMV(S, w) > a); S.mac.lvlShock -= .01; const b = D.swpMV(S, w), cl = ok(act(S, { type: 'swp.close', id: w.id })); assert.ok(cl.pays < b && cl.pays > b - .05); clean(S);
});

test('default swaps track bond spreads and pay on default', () => {
  const S = game('cds', 40), rows = []; for (const id of S.order) { const c = S.cos[id]; if (c.status !== 'public' || c.h > .25) continue; const d = L.debtsOf(S, c).filter((x) => x.rank >= 40 && x.rank < 50 && x.fix && !x.conv && x.px < 1 && x.mat - S.day > 900); if (!d.length) continue; const b = d.sort((x, y) => y.face - x.face)[0], T1 = (b.mat - S.day) / 260; rows.push([D.cdsSpread(S, id, T1), spreadOf(S, b) - .006 * S.mac.cr - (c.small ? .006 : 0)]); }
  assert.ok(rows.length > 25); const mx = rows.reduce((a, r) => a + r[0], 0) / rows.length, my = rows.reduce((a, r) => a + r[1], 0) / rows.length, cov = rows.reduce((a, r) => a + (r[0] - mx) * (r[1] - my), 0), sx = Math.sqrt(rows.reduce((a, r) => a + (r[0] - mx) ** 2, 0)), sy = Math.sqrt(rows.reduce((a, r) => a + (r[1] - my) ** 2, 0)); assert.ok(cov / sx / sy > .9, `corr ${cov / sx / sy}`); near(mx, my, .35 * my + .002, 'level');
  const c = S.cos[D.cdxNames(S)[3]], w0 = S.ents.P.cash; ok(act(S, { type: 'swp.open', kind: 'cds', co: c.id, side: 'buy', n: 20, T: 5 })); ok(act(S, { type: 'swp.open', kind: 'cdx', side: 'sell', n: 40, T: 5 })); const [cds, cdx] = S.ents.P.port.swp; near(D.swpMV(S, cds), 0, 20 * .02); assert.equal(cdx.names.length, 40);
  c.status = 'ch11'; S.day += 1; H.onCreditEvent(S, c, 'bankruptcy'); const rec = S.flags.credit[c.id].rec; assert.ok(rec > 0 && rec < 1); assert.ok(!S.ents.P.port.swp.includes(cds)); assert.equal(cdx.names.length, 39); near(S.ents.P.cash - w0, (20 - 1) * (1 - rec), 1e-6, 'net payout'); const cash1 = S.ents.P.cash; H.onCreditEvent(S, c, 'bankruptcy'); assert.equal(S.ents.P.cash, cash1, 'pays once'); assert.equal(D.quoteSwap(S, { kind: 'cds', co: c.id, side: 'buy', n: 5 }).ok, false); clean(S);
  let yes = 0, all = 0; for (let i = 0; i < 60; i++) { const Z = structuredClone(S); Z.rng = i * 7919; const y = Z.cos[D.cdxNames(Z)[1]]; ok(act(Z, { type: 'swp.open', kind: 'cds', co: y.id, side: 'buy', n: 5, T: 5 })); const n = Z.ents.P.port.swp.length; H.onCreditEvent(Z, y, 'restructuring'); all++; yes += Z.ents.P.port.swp.length < n; } assert.ok(yes > 5 && yes < 35, `committee ruled yes ${yes}/${all}`);
});

test('total return swap: economics of stock without the register, until physical', () => {
  const S = game('trs', 6), c = calm(S, pub(S)[90].id), q = L.publicFloat(c) * .12, r = ok(act(S, { type: 'swp.open', kind: 'trs', co: c.id, side: 'long', q, T: 1 })); const w = S.ents.P.port.swp[0]; assert.equal(L.groupStake(S, 'P', c), 0); near(D.swpMV(S, w), q * (c.px - w.px0), 1e-9);
  const v = wealth(S), px = c.px; c.px *= 1.1; near(wealth(S) - v, q * px * .1, 1e-6); payDividend(S, c, .5); near(D.swpMV(S, w), q * (px * 1.1 - w.px0), 1e-6, 'dividend passes through at once'); const cash0 = S.ents.P.cash; tick(S); near(S.ents.P.cash - cash0, q * .5, 1e-6); const v1 = wealth(S); for (let i = 0; i < 64; i++) tick(S); near(wealth(S) - v1, -q * w.px0 * (S.mac.short + w.spr) * 0 - 64 / 260 * q * px * 1.1 * .0455, .012 * q * px, 'carry only'); near(w.px0, c.px, 1e-9, 'reset to market');
  const st = L.publicFloat(c); ok(act(S, { type: 'trs.physical', id: w.id })); assert.equal(S.ents.P.port.swp.length, 0); near(L.pos(S, 'P', c.id), q, 1e-9); near(st - L.publicFloat(c), q, 1e-9); clean(S); assert.equal(D.quoteSwap(S, { kind: 'trs', co: c.id, side: 'long', q: c.shares * .5 }).ok, false); assert.equal(act(S, { type: 'swp.open', as: c.id, kind: 'trs', co: c.id, side: 'long', q: 1 }).ok, false);
});

test('variance swap: strike above at-the-money vol, realised accrues, settles on the arithmetic', () => {
  const S = game('var', 5), q = D.quoteSwap(S, { kind: 'var', side: 'long', n: .1, T: .5 }); assert.ok(q.mid > q.atm && q.mid < q.atm * 1.25); ok(act(S, { type: 'swp.open', kind: 'var', side: 'long', n: .1, T: .5 })); const w = S.ents.P.port.swp[0], cash0 = S.ents.P.cash; assert.ok(D.swpMV(S, w) < 0 && D.swpMV(S, w) > -.06);
  let rv = 0; while (S.day < w.exp) { S.day++; S.idxR = (S.day % 2 ? 1 : -1) * .015; rv += Math.log(1 + S.idxR) ** 2; D.default.daily(S); } const real = rv * 260 / 130; near(S.ents.P.cash - cash0, .1 * 100 * (real - w.k ** 2) / (2 * w.k), 1e-9); clean(S);
});

test('delistings: cash deals, stock deals, bankruptcies, buyouts', () => {
  const S = game('dl', 5), [A, B, X, Y] = [6, 50, 70, 80].map((i) => pub(S)[i]), exp = D.expiries(S)[4], P = S.ents.P, buy = (c, cp, m, q = 100) => ok(act(S, { type: 'opt.trade', und: c.id, cp, k: strike(S, c.id, exp, m), exp, q }));
  buy(B, 'C', 1); buy(B, 'P', 1); ok(act(S, { type: 'swp.open', kind: 'cds', co: B.id, side: 'buy', n: 10, T: 5 })); ok(act(S, { type: 'swp.open', kind: 'trs', co: B.id, side: 'short', q: .1, T: 1 })); const [oc, op] = P.port.opt, [cds, trs] = P.port.swp, px = B.px * 1.3, cash0 = P.cash, due = .1 * 0 + 100 * 100 * Math.max(0, px - oc.k) / 1e6 + 100 * 100 * Math.max(0, op.k - px) / 1e6 - .1 * (px - trs.px0) + trs.acc;
  L.cashOutEquity(S, B, px); L.cash(S, A.id, -px * B.shares, 'ma'); absorb(S, A, B, px * B.shares); killCompany(S, B, { kind: 'cash', px }); near(P.cash - cash0, due, 1e-6, 'settled at the deal price'); assert.equal(P.port.opt.length, 0); assert.deepEqual(P.port.swp, [cds]); assert.equal(cds.co, A.id, 'succession'); clean(S);
  buy(X, 'C', .9); buy(X, 'P', 1.1); const v = D.derivMV(S, P), ratio = X.px / A.px; killCompany(S, X, { kind: 'merger', px: X.px, conv: { co: A.id, ratio } }); assert.ok(P.port.opt.every((o) => o.und.id === A.id)); near(P.port.opt[0].mult, 100 * ratio, 1e-9); near(D.derivMV(S, P), v, .25 * Math.abs(v) + .02, 'converted at like value'); assert.equal(act(S, { type: 'opt.trade', id: P.port.opt[0].id, q: 5 }).ok, false, 'adjusted contracts only close'); ok(act(S, { type: 'opt.close', id: P.port.opt[0].id })); ok(act(S, { type: 'opt.close', id: P.port.opt[0].id })); clean(S);
  buy(Y, 'P', 1); buy(Y, 'C', 1); const k = P.port.opt[0].k, c1 = P.cash; Y.debt.length = 0; killCompany(S, Y, { kind: 'bankruptcy', px: 0 }); near(P.cash - c1, 100 * 100 * k / 1e6, 1e-9, 'puts pay the strike'); clean(S);
  const W = pub(S).find((c) => !c.ctrl && L.totalDebt(S, c) < 1 && c.px > 3 && c.px * c.shares > 200) || pub(S)[40]; W.div = 0; buy(W, 'C', .8); ok(act(S, { type: 'swp.open', kind: 'trs', co: W.id, side: 'long', q: .1, T: 1 })); { const o = P.port.opt[0], w = P.port.swp.find((x) => x.kind === 'trs'), c3 = P.cash, ps = W.px * 1.1; L.cashOutEquity(S, W, ps); L.cash(S, W.id, -ps * W.shares, 'div'); W.debt.length = 0; killCompany(S, W, { kind: 'liquidation', px: ps }); near(P.cash - c3, .01 * (ps - o.k) + .1 * (ps - w.px0) + w.acc, 1e-6, 'a liquidating distribution is counted once'); }
  const Z = pub(S)[60]; buy(Z, 'C', .9); const o = P.port.opt[0], c2 = P.cash, v2 = Math.max(0, Z.px - o.k); goPrivate(S, Z); near(P.cash - c2, .01 * v2, 1e-9); assert.equal(D.chain(S, Z.id, exp).closed !== null, true); clean(S);
});

test('corporate actions: splits, special dividends and spin-offs leave holders whole', () => {
  const S = game('ca', 5), c = calm(S, pub(S).filter((x) => x.segs.length > 1)[3].id), exp = D.expiries(S)[4], P = S.ents.P; ok(act(S, { type: 'opt.trade', und: c.id, cp: 'C', k: strike(S, c.id, exp), exp, q: 200 })); ok(act(S, { type: 'opt.trade', und: c.id, cp: 'P', k: strike(S, c.id, exp), exp, q: 200 })); ok(act(S, { type: 'swp.open', kind: 'trs', co: c.id, side: 'long', q: .2, T: 1 }));
  const split = (n) => { c.shares *= n; c.px /= n; c.p0 /= n; c.adv *= n; for (const k in c.holders) c.holders[k] *= n; for (const m of [S.ents, S.cos]) for (const k in m) { const e = m[k].port.eq[c.id]; if (e) e.q *= n; } c.short *= n; };
  let v = wealth(S); split(2); near(wealth(S), v, 1e-6 + .002 * Math.abs(D.derivMV(S, P)), 'live, before the desk has run'); tick(S); assert.equal(P.port.opt[0].q, 400); assert.equal(P.port.opt[0].mult, 100); near(wealth(S), v, .01); split(.1); tick(S); near(P.port.opt[0].mult, 10, 1e-9); near(wealth(S), v, .02); split(10); tick(S); clean(S);
  v = D.derivMV(S, P) + P.cash; const k0 = P.port.opt[0].k; payDividend(S, c, c.px * .2); const w1 = D.derivMV(S, P) + P.cash; assert.ok(Math.abs(w1 - v) < .22 * Math.abs(v - P.cash) + .02, 'special dividend reduces the strike'); tick(S); assert.ok(P.port.opt[0].k < k0); near(D.derivMV(S, P) + P.cash, w1, .02);
  const k1 = P.port.opt[0].k, v3 = wealth(S), N = spinOff(S, c, [c.segs[1].id], { name: 'Spun Test' }); distributeSpin(S, c, N); c.px -= N.px; near(wealth(S), v3, .03 * Math.abs(v3 - P.cash) + .06, 'live once the parent reprices'); tick(S); near(P.port.opt[0].k, k1 - N.px, 1e-4 * k1); clean(S);
});

test('companies post cash; a shortfall is closed out', () => {
  const S = game('coll', 5), c = pub(S).filter((x) => !x.ctrl && x.cash > 8 && x.px * x.shares < 700)[0]; L.transferShares(S, 'PUB', 'P', c, c.shares * .55, c.px); const exp = D.futExps(S)[4]; assert.equal(act(S, { type: 'fut.trade', as: 'GBGR_', c: 'CL', exp, q: 1 }).ok, false);
  const per = D.futList(S, 'NG')[4].margin, n = Math.floor(Math.min(c.cash * .7, 20) / per); ok(act(S, { type: 'fut.trade', as: c.id, c: 'NG', exp, q: n })); assert.equal(act(S, { type: 'fut.trade', as: c.id, c: 'NG', exp, q: n * 20 }).ok, false); assert.ok(D.hedgeNeeds(S, c.id)); L.cash(S, c.id, -(c.cash - D.derivMargin(S, c) * .5), 'other'); for (let i = 0; i < 5; i++) tick(S); assert.ok(c.cash >= D.derivMargin(S, c) - 1e-9); assert.ok(S.inbox.some((m) => m.kind === 'margin' && m.cos.includes(c.id))); clean(S);
});

test('margin call on a derivatives book closes the derivatives', () => {
  const S = game('mc', 3, { difficulty: 'partner' }), P = S.ents.P, exp = D.expiries(S)[4]; ok(act(S, { type: 'opt.trade', und: 'idx', cp: 'P', k: strike(S, 'idx', exp, .95), exp, q: -9000 })); P.cash = D.derivMargin(S, P) * .2 - D.derivMV(S, P); for (let i = 0; i < 6 && P.port.opt.length; i++) step(S); assert.ok(P.port.opt.length === 0 || P.port.opt[0].q > -9000, `${S.day} ${JSON.stringify(P.mc)}`); assert.ok(S.log.some((l) => /clearing broker/.test(l.t))); clean(S);
});

test('stock trades: messages, thresholds, shorts and orders', () => {
  const S = game('eq', 3), c = pub(S).filter((x) => !x.ctrl && x.px * x.shares < 700 && !Object.keys(x.holders).length)[0]; c.def.pill = .15; const J = JSON.stringify(S), p = T.previewEq(S, { co: c.id, q: c.shares * .06 }); assert.equal(JSON.stringify(S), J); assert.ok(p.ok && p.crosses.some((x) => x.at === .05)); const cash0 = S.ents.P.cash, r = ok(act(S, { type: 'eq.trade', co: c.id, q: c.shares * .06 })); assert.match(r.msg, /13D/); near(cash0 - S.ents.P.cash, r.q * r.avg + r.fee, 1e-9); near(r.avg, p.avg, 1e-9);
  assert.match(ok(act(S, { type: 'eq.trade', co: c.id, q: c.shares * .05 })).msg, /statutory insider/); assert.match(ok(act(S, { type: 'eq.trade', co: c.id, q: c.shares * .05 })).msg, /poison pill/); clean(S); const big = pub(S)[2]; assert.match(act(S, { type: 'eq.trade', co: big.id, q: -big.shares * .3 }).msg, /margin desk|No borrow/); ok(act(S, { type: 'eq.trade', co: big.id, q: -.1 })); assert.ok(big.short > 0);
  const o = ok(act(S, { type: 'eq.order', co: pub(S)[30].id, side: 1, q: .5, part: .2, limit: null, days: 40 })); for (let i = 0; i < 5; i++) step(S); assert.ok(L.pos(S, 'P', pub(S)[30].id) >= 0); act(S, { type: 'eq.cancel', id: o.id }); assert.ok(!S.orders.some((x) => x.id === o.id)); assert.equal(act(S, { type: 'eq.order', co: big.id, side: -1, q: 5 }).ok, false); clean(S);
});

test('bonds and Treasuries: the preview is the trade', () => {
  const S = game('bond', 6), d = Object.values(S.debts).find((x) => x.face > 200 && x.kind !== 'RCF' && x.px > .5), J = JSON.stringify(S), p = T.previewDebt(S, { debt: d.id, face: d.face * .4 }); assert.equal(JSON.stringify(S), J); const all = () => Object.values(S.ents).reduce((a, e) => a + e.cash, 0) , w0 = all(), st = d.holders.ST || 0; const r = ok(act(S, { type: 'debt.trade', debt: d.id, face: d.face * .4 })); near(r.avg, p.avg, 1e-12); near(r.share, p.share1, 1e-9); near(w0 - all(), (st - (d.holders.ST || 0)) * (r.avg + L.accrued(S, d)), 1e-6, 'price and accrued interest move only to holders'); assert.match(r.msg, /block a chapter 11 plan/); clean(S);
  const g = Object.values(S.govs).find((x) => x.T === 10); ok(act(S, { type: 'gov.trade', gov: g.id, face: 50 })); assert.match(ok(act(S, { type: 'gov.trade', gov: g.id, face: -50 })).msg, /Sold/); clean(S);
});

test('a loan inside the group at a price no stranger would pay is sued over as often as its sheet says', () => {
  const S = game('cap', 5), [a, b] = pub(S).filter((x) => !x.ctrl && x.px * x.shares < 600 && x.cash > 3); for (const c of [a, b]) L.transferShares(S, 'PUB', 'P', c, c.shares * .6, c.px); b.cash += 100; S.ents.P.cash += 100;
  for (const [from, who, rate] of [['P', a, .35], [b.id, b, 0]]) {
    const o = { from, to: a.id, amt: 20, rate, T: 5 }, J = JSON.stringify(S), p = T.previewLoan(S, o); assert.equal(JSON.stringify(S), J); assert.ok(p.ok, p.msg); assert.deepEqual(p.wronged.map((x) => x.id), [who.id]); const w = p.wronged[0]; assert.ok(w.dmg > 20 * Math.abs(p.gap) * 3 * .35 && w.dmg < 20 * Math.abs(p.gap) * 5 * .45, 'the difference, for as long as it runs, times what is not his'); let n = 0;
    for (let i = 0; i < 60; i++) { const X = JSON.parse(J); X.rng = (S.rng + i * 7919) >>> 0; const h0 = X.ents.P.heat || 0, r = ok(act(X, { type: 'cap.loan', ...o })), s = X.suits.at(-1); near((X.ents.P.heat || 0) - h0, p.heat * (X.diff?.heat ?? 1), .02); if (s?.d0 === X.day && s.kind === 'fiduciary' && s.co === who.id) { n++; near(s.amt, w.amt, 1e-3); assert.equal(s.dft, 'P'); } assert.ok(r.heat > 0); }
    assert.ok(Math.abs(n / 60 - w.p) < .15, `${n} of 60 against ${w.p}`);
  }
});

test('capital: contributions, affiliate loans and repayments conserve cash', () => {
  const S = game('cap', 5), few = pub(S).filter((x) => !x.ctrl && x.px * x.shares < 600 && x.cash > 3), [a, b] = few; for (const c of [a, b]) L.transferShares(S, 'PUB', 'P', c, c.shares * .6, c.px); const tot = () => S.ents.P.cash + a.cash + b.cash; let t0 = tot();
  const own = L.groupStake(S, 'P', a), J = JSON.stringify(S); assert.ok(T.previewContribute(S, { co: a.id, amt: 20 }).own1 > own); T.previewLoan(S, { from: 'P', to: a.id, amt: 10 }); assert.equal(JSON.stringify(S), J); ok(act(S, { type: 'cap.contribute', co: a.id, amt: 20 })); near(tot(), t0, 1e-9); assert.ok(L.groupStake(S, 'P', a) > own); clean(S);
  const r = ok(act(S, { type: 'cap.loan', from: 'P', to: a.id, amt: 10 })), D0 = S.debts[r.debt]; near(tot(), t0, 1e-9); assert.equal(D0.holders.P, 10); near(D0.cpn, r.arm, 1e-12); assert.equal(r.heat, 0); const h0 = S.ents.P.heat || 0, r2 = ok(act(S, { type: 'cap.loan', from: b.id, to: a.id, amt: 2, rate: .005 })); assert.ok(r2.heat > 0 && (S.ents.P.heat || 0) > h0); assert.match(r2.msg, /minority holders/); near(tot(), t0, 1e-9);
  ok(act(S, { type: 'cap.repay', debt: r.debt, face: 4 })); near(S.debts[r.debt].face, 6, 1e-9); ok(act(S, { type: 'cap.repay', debt: r.debt })); assert.ok(!S.debts[r.debt]); near(tot(), t0, 1e-9); clean(S); const alien = pub(S).find((x) => !x.ctrl); assert.equal(act(S, { type: 'cap.loan', from: 'P', to: alien.id, amt: 1 }).ok, false); assert.equal(act(S, { type: 'cap.contribute', co: alien.id, amt: 1 }).ok, false);
  L.transferShares(S, 'PUB', 'P', b, L.publicFloat(b), b.px); for (const k of Object.keys(b.holders)) if (k !== 'P') L.transferShares(S, k, 'P', b, b.holders[k], b.px); const sh = b.shares; t0 = tot(); ok(act(S, { type: 'cap.contribute', co: b.id, amt: 5 })); assert.equal(b.shares, sh, 'a sole owner adds capital, not shares'); near(tot(), t0, 1e-9); clean(S);
});

test('blocks: families hold out, sponsors sell, quotes are pure and binding', () => {
  const S = game('blk', 5); let fam = 0, refuse = 0, spn = 0; const J = JSON.stringify(S);
  for (const c of pub(S)) { if (c.holders.FAM) { const q = T.quoteBlock(S, { co: c.id, from: 'FAM', q: c.holders.FAM * .5 }); q.ok ? (fam++, assert.ok(q.px > c.px * .95)) : refuse++; } if (c.holders.SPN) { const q = T.quoteBlock(S, { co: c.id, from: 'SPN', q: c.holders.SPN }); spn++; assert.ok((q.ok || q.hsr && /filing/.test(q.msg)) && q.prem > -.05 && q.prem < .5); } } assert.equal(JSON.stringify(S), J); assert.ok(fam && spn && refuse, `${fam} ${refuse} ${spn}`);
  const c = pub(S).filter((x) => x.holders.SPN && x.px * x.holders.SPN < 300)[0], q = (cleared(S, c), T.quoteBlock)(S, { co: c.id, from: 'SPN', q: c.holders.SPN }), n = c.holders.SPN; assert.equal(act(S, { type: 'block.buy', co: c.id, from: 'SPN', q: n, px: q.px * .9 }).ok, false); const w = S.ents.P.cash + S.ents.SPN.cash; ok(act(S, { type: 'block.buy', co: c.id, from: 'SPN', q: n, px: q.px })); near(S.ents.P.cash + S.ents.SPN.cash, w, 1e-9); near(L.pos(S, 'P', c.id), n, 1e-9); clean(S);
  const to = ['SPN', ...Object.keys(S.ents).filter((k) => S.ents[k].kind === 'raider')].find((k) => T.quoteBlock(S, { co: c.id, to: k, q: n * .1 }).ok); if (to) { const s = T.quoteBlock(S, { co: c.id, to, q: n * .1 }); ok(act(S, { type: 'block.sell', co: c.id, to, q: n * .1, px: s.px })); clean(S); }
});

test('hostile input is refused politely and changes nothing', () => {
  const S = game('evil', 4), id = pub(S)[0].id, dead = pub(S).at(-1); killCompany(S, dead, { kind: 'cash', px: dead.px }); const ex = D.expiries(S)[2], J = JSON.stringify(S), junk = [undefined, null, NaN, Infinity, -Infinity, 0, -1, 'x', '', {}, [], '__proto__', 'constructor', 'P', dead.id, 1e308, true];
  const base = { 'eq.trade': { co: id, q: 1 }, 'eq.order': { co: id, side: 1, q: 1 }, 'eq.cancel': { id: 'o1' }, 'debt.trade': { debt: Object.keys(S.debts)[0], face: 1 }, 'gov.trade': { gov: Object.keys(S.govs)[0], face: 1 }, 'cap.contribute': { co: id, amt: 1 }, 'cap.loan': { from: 'P', to: id, amt: 1 }, 'cap.repay': { debt: 'x' }, 'block.buy': { co: id, from: 'FAM', q: 1 }, 'block.sell': { co: id, to: 'SPN', q: 1 }, 'opt.trade': { und: id, cp: 'C', k: strike(S, id, ex), exp: ex, q: 10 }, 'opt.combo': { legs: [] }, 'opt.close': { id: 'x' }, 'opt.settle': { id: 'x' }, 'opt.exercise': { id: 'x' }, 'fut.trade': { c: 'CL', exp: D.futExps(S)[1], q: 5 }, 'swp.open': { kind: 'cds', co: id, side: 'buy', n: 5, T: 5 }, 'swp.close': { id: 'x' }, 'trs.physical': { id: 'x' } };
  for (const side of ['constructor', '__proto__', {}, null]) { assert.equal(act(S, { type: 'swp.open', ...base['swp.open'], side }).ok, false); assert.equal(act(S, { type: 'eq.order', ...base['eq.order'], side }).ok, false); }
  for (const type in base) for (const k of [...Object.keys(base[type]), 'as']) for (const v of junk) { const Z = JSON.parse(J), r = act(Z, { type, ...base[type], [k]: v }); assert.equal(typeof r.ok, 'boolean', `${type} ${k} ${v}`); assert.equal(typeof r.msg, 'string'); assert.deepEqual(audit(Z), [], `${type} ${k}=${v}`); if (!r.ok) assert.equal(JSON.stringify(Z), J, `${type} ${k}=${v} changed state: ${r.msg}`); if (k !== 'as') assert.ok(!/NaN|undefined/.test(r.msg), `${type} ${k}=${v}: ${r.msg}`); }
});

test('commodity exercise: the preview works, and is the exercise', () => {
  const S = game('cmdx', 5), exp = D.expiries(S)[3]; ok(act(S, { type: 'opt.trade', und: 'CL', cp: 'P', k: strike(S, 'CL', exp, 1.12), exp, q: 50 })); ok(act(S, { type: 'opt.trade', und: 'idx', cp: 'P', k: strike(S, 'idx', exp, 1.05), exp, q: 5 })); const [o, x] = S.ents.P.port.opt, J = JSON.stringify(S), p = D.previewExercise(S, 'P', o, 20); assert.equal(JSON.stringify(S), J);
  assert.equal(p.ok, true, p.msg); assert.equal(p.sh, 0); assert.ok(p.cash > 0 && p.timeValue >= 0); const e = ok(act(S, { type: 'opt.exercise', id: o.id, q: 20 })); near(e.cash, p.cash, 1e-9); assert.equal(D.previewExercise(S, 'P', x).ok, false); assert.equal(D.previewExercise(S, 'P', { ...o, k: 1e-3 }).msg, 'Exercising that would be a donation.'); clean(S);
});

test('calls gain nothing from their holder\'s own corner, and go in the same liquidation order', () => {
  let S = game('squeeze', 7); const f = D.futList(S, 'LB')[0], k = strike(S, 'LB', f.exp); ok(act(S, { type: 'opt.trade', und: 'LB', cp: 'C', k, exp: f.exp, q: 200 })); ok(act(S, { type: 'fut.trade', c: 'LB', exp: f.exp, q: Math.ceil(f.oi * .6) })); while (f.exp - S.day > 11) step(S);
  for (let r = 1; r < 30 && !S.cmd.LB.pos.acc; r++) { const T = JSON.parse(JSON.stringify(S)); T.rng = r; step(T); if (T.cmd.LB.pos.acc > 0) S = T; } // a day on which the exchange has noticed and not yet acted
  const o = S.ents.P.port.opt[0], acc = S.cmd.LB.pos.acc; assert.ok(o && acc > 0 && o.sq >= acc); const bare = { ...o }; delete bare.sq; assert.ok(D.optMV(S, o) < D.optMV(S, bare)); const Q = D.quoteOpt(S, 'P', { und: 'LB', cp: 'C', k, exp: f.exp, q: -200 }); assert.ok(Q.ok && Math.abs(Q.prem) <= D.optMV(S, o)); near(Q.prem, Q.q * Q.px * Q.mult / 1e6, 1e-9); assert.match(act(S, { type: 'opt.trade', und: 'LB', cp: 'C', k, exp: f.exp, q: 5 }).msg, /cornering/);
  for (let i = 0; i < 15 && S.ents.P.port.opt.length; i++) step(S); assert.equal(S.ents.P.port.opt.length, 0); clean(S);
});

test('a push on a commodity is paid for once: slices cost what one order costs, and a call pays for the futures bought after it', () => {
  const S = game('slices', 7, { difficulty: 'heir' }), f = D.futList(S, 'LB')[0], q = 20 * Math.floor(f.oi * .018), exp = D.expiries(S).find((e) => e >= f.exp), k = strike(S, 'LB', exp), w0 = wealth(S), copy = () => JSON.parse(JSON.stringify(S));
  const bill = (n, X = copy()) => { const w = wealth(X); for (let i = 0; i < n; i++) ok(act(X, { type: 'fut.trade', c: 'LB', exp: f.exp, q: q / n })); return { cost: w - wealth(X), push: X.cmd.LB.own.P.p, X }; }, one = bill(1), many = bill(20);
  assert.ok(Math.abs(many.push / one.push - 1) < .03, 'the price ends in the same place'); assert.ok(many.cost > one.cost * .75 && many.cost < one.cost * 1.02, `${many.cost} against ${one.cost}`); assert.ok(many.cost > many.push * q * f.px * f.mult / 1e6 * .98, 'nothing is left over from pushing the price and waiting for settlement');
  const C = copy(); ok(act(C, { type: 'opt.trade', und: 'LB', cp: 'C', k, exp, q: Math.floor(f.oi * .2) })); const o = C.ents.P.port.opt[0], p0 = C.cmd.LB.own.P.p, both = bill(1, C), px = C.cmd.LB.px, v = D.optMV(C, o), x = both.push - p0; C.cmd.LB.px = px * Math.exp(x); C.cmd.LB.x += x; const gain = D.optMV(C, o) - v; C.cmd.LB.px = px; C.cmd.LB.x -= x; assert.ok(x > 0 && gain > 0 && both.cost > one.cost + gain * .7, `the calls gain ${gain}, and the futures cost ${both.cost - one.cost} more for it`); near(w0, wealth(S), 1e-9);
  for (let i = 0; i < 60; i++) step(many.X); assert.deepEqual(many.X.cmd.LB.own || {}, {}); clean(many.X);
});

test('whoever cornered a market takes no side in the way down', () => {
  let S = game('squeeze', 7); const f = D.futList(S, 'LB')[0]; ok(act(S, { type: 'fut.trade', c: 'LB', exp: f.exp, q: Math.ceil(f.oi * .6) })); while (f.exp - S.day > 11) step(S);
  for (let r = 1; r < 30 && !S.cmd.LB.pos.acc; r++) { const T = JSON.parse(JSON.stringify(S)); T.rng = r; step(T); if (T.cmd.LB.pos.acc > 0) S = T; } const next = D.futExps(S)[1], k = strike(S, 'LB', next); assert.match(act(S, { type: 'fut.trade', c: 'LB', exp: next, q: -100 }).msg, /cornering it/); assert.match(act(S, { type: 'opt.trade', und: 'LB', cp: 'P', k, exp: next, q: 5 }).msg, /cornering/);
  for (let i = 0; i < 15 && !S.cmd.LB.own?.P?.bar; i++) step(S); assert.ok(S.cmd.LB.own.P.bar > S.day); assert.match(act(S, { type: 'fut.trade', c: 'LB', exp: D.futExps(S)[1], q: -100 }).msg, /just cornered it/); for (let i = 0; i < 40; i++) step(S); assert.equal(S.cmd.LB.own?.P, undefined); clean(S);
});

test('whoever runs a company is not paid for its default', () => {
  const S0 = game('made', 40), c0 = pub(S0).filter((x) => !x.ctrl && x.h > .02 && x.h < .3 && L.totalDebt(S0, x) > 150 && x.px * x.shares < 600 && L.publicFloat(x) > x.shares * .6).sort((a, b) => b.h - a.h)[0], J = JSON.stringify(S0), run = (f) => { const S = JSON.parse(J), c = S.cos[c0.id]; ok(act(S, { type: 'swp.open', kind: 'cds', co: c.id, side: 'buy', n: 50, T: 1 })); const cash = S.ents.P.cash, w = S.ents.P.port.swp[0]; f(S, c); const spent = cash - S.ents.P.cash, mv = w.mv, heat = S.ents.P.heat || 0; return { S, c, spent, mv, heat, cash }; };
  const a = run((S, c) => { cleared(S, c); const r = ok(act(S, { type: 'eq.trade', co: c.id, q: c.shares * .55 })); assert.equal(c.ctrl, 'P'); assert.match(r.msg, /protection you hold/); }), b0 = a.S.ents.P.cash; ok(act(a.S, { type: 'ch.file', co: a.c.id, kind: 'free-fall' })); assert.equal(a.S.ents.P.port.swp.length, 0); near(a.S.ents.P.cash - b0, a.mv, 1e-6, 'closed at its last mark'); assert.ok((a.S.ents.P.heat || 0) >= a.heat + 25 * a.S.diff.heat * .9); assert.ok(a.S.inbox.some((m) => /manufactured/.test(m.body))); clean(a.S);
  const z = run(() => {}); z.c.status = 'ch11'; H.onCreditEvent(z.S, z.c, 'bankruptcy'); assert.ok(z.S.ents.P.cash - z.cash > 1, 'a stranger is paid in full'); assert.equal(z.S.ents.P.heat || 0, z.heat);
  const y = run((S, c) => { cleared(S, c); act(S, { type: 'eq.trade', co: c.id, q: c.shares * .55 }); act(S, { type: 'eq.trade', co: c.id, q: -c.shares * .3 }); assert.equal(c.ctrl, null); }), y0 = y.S.ents.P.cash; assert.equal(y.c.was.who, 'P'); y.c.status = 'ch11'; H.onCreditEvent(y.S, y.c, 'bankruptcy'); near(y.S.ents.P.cash - y0, y.mv, 1e-6, 'nor is whoever has just let go of it');
});

test('a bidder cannot cash in its own bid through swaps or options', () => {
  const S = game('jump', 12), c = pub(S).find((x) => !x.ctrl && !x.def.pill && x.px * x.shares > 400 && x.px * x.shares < 900 && L.publicFloat(x) > x.shares * .8 && !D.listed(S, { t: 'eq', id: x.id })), exp = D.expiries(S)[2]; ok(act(S, { type: 'swp.open', kind: 'trs', side: 'long', co: c.id, q: c.shares * .04, T: 1 })); ok(act(S, { type: 'opt.trade', und: c.id, cp: 'C', k: strike(S, c.id, exp), exp, q: 100 })); const p0 = c.px;
  const bid = ok(act(S, { type: 'deal.tender', co: c.id, premium: .5, pct: .51, hostile: true })), d = S.deals.find((x) => x.id === bid.id); d.announced = true; c.px = p0 * 1.4; const P = S.ents.P.port, o = P.opt[0], w = P.swp[0], J = JSON.stringify(S), no = (a) => { const r = act(S, a); assert.equal(r.ok, false, JSON.stringify(a)); assert.match(r.msg, /own offer/); };
  no({ type: 'swp.close', id: w.id }); const v = D.previewClose(S, 'P', w.id); assert.ok(!v.ok && v.pays > 0); no({ type: 'opt.close', id: o.id }); no({ type: 'opt.trade', und: c.id, cp: 'P', k: strike(S, c.id, exp), exp, q: 10 }); no({ type: 'opt.trade', und: c.id, cp: 'C', k: strike(S, c.id, exp, 1.1), exp, q: -10 }); assert.equal(JSON.stringify(S), J);
  const cash = S.ents.P.cash; S.day = exp - 1; w.acc = 0; w.d0 = exp - 7; tick(S); assert.equal(S.ents.P.port.opt.length, 0); assert.ok(S.ents.P.cash - cash <= 100 * 100 / 1e6 * Math.max(0, d.p0 - o.k) + 1e-9, 'an expiring call settles against the price before the offer'); clean(S);
});

test('a contract does not settle in cash at a price its holder has just made', () => {
  const S0 = game('close', 4), c0 = pub(S0).find((x) => !x.ctrl && x.px > 8 && x.px * x.shares > 800 && x.px * x.shares < 3000 && !D.listed(S0, { t: 'eq', id: x.id })), exp = D.expiries(S0)[0]; S0.ents.P.cash = 1e5; c0.div = 0; const J = JSON.stringify(S0), n = 10 * c0.adv;
  for (const [cp, m, side] of [['C', .95, 1], ['P', 1.05, -1]]) {
    const run = (x) => { const S = JSON.parse(J), c = S.cos[c0.id], k = strike(S, c.id, exp, m); ok(act(S, { type: 'opt.trade', und: c.id, cp, k, exp, q: Math.floor(n * 1e4) })); while (S.day < exp - 1) tick(S); const p = c.px; if (x) assert.ok(tradeEq(S, 'P', c.id, side * x * c.adv, { force: true }).ok); const cash = S.ents.P.cash, spot = c.px; tick(S); assert.equal(S.ents.P.port.opt.length, 0); const got = S.ents.P.cash - cash; if (x) tradeEq(S, 'P', c.id, -L.pos(S, 'P', c.id), { force: true }); return { got, all: S.ents.P.cash, pushed: side * (spot / p - 1) * p * n, S, p }; };
    const a = run(0), b = run(4); assert.ok(b.pushed > .007 * n * b.p, 'the price was pushed'); assert.ok(b.got - a.got < .4 * b.pushed, `${cp}: the push was worth ${(b.got - a.got).toFixed(2)} of ${b.pushed.toFixed(2)}`); assert.ok(b.all < a.all, 'and less than nothing once the shares that made it are gone'); assert.ok(b.S.log.some((l) => /without the group's own recent (buying|selling)/.test(l.t))); assert.ok(!a.S.log.some((l) => /without the group/.test(l.t)));
  }
  const S = JSON.parse(J), c = S.cos[c0.id]; ok(act(S, { type: 'swp.open', kind: 'trs', side: 'long', co: c.id, q: n, T: .25 })); const w = S.ents.P.port.swp[0], p0 = c.px; tradeEq(S, 'P', c.id, 4 * c.adv, { force: true }); const p1 = c.px, cash = S.ents.P.cash; S.day = w.exp - 1; w.d0 = S.day - 64; c.mem.d = S.day; tick(S); assert.equal(S.ents.P.port.swp.length, 0); assert.ok(S.ents.P.cash - cash < n * ((p0 + p1) / 2 - w.px0) + w.acc + .3 * n * (p1 - p0), 'nor does a swap mature at one'); clean(S);
});

test('exercise is no side door: an option that can be used at once costs what the shares would, and the dealer finds the rest of them in the market', () => {
  const S0 = game('door', 4), c0 = pub(S0).find((x) => !x.ctrl && x.px > 8 && x.px * x.shares > 800 && x.px * x.shares < 3000 && !D.listed(S0, { t: 'eq', id: x.id })), exp = D.expiries(S0)[0]; S0.ents.P.cash = 1e5; cleared(S0, c0); while (S0.day < exp - 1) tick(S0); const q = 8 * c0.adv, J = JSON.stringify(S0);
  for (const [cp, side, ms] of [['P', -1, [1, 1.1]], ['C', 1, [1, .9]]]) for (const m of ms) {
    const S = JSON.parse(J), c = S.cos[c0.id]; if (side < 0) L.transferShares(S, 'PUB', 'P', c, q, c.px); const straight = quoteEq(S, c, side * q).avg * q, k = D.strikes(S, c.id, exp).filter((x) => side * (c.px - x) >= 0).sort((a, b) => Math.abs(a - c.px * m) - Math.abs(b - c.px * m))[0], cash = S.ents.P.cash, r = ok(act(S, { type: 'opt.trade', und: c.id, cp, k, exp, q: Math.floor(q * 1e4) })), b0 = c.mem?.[side > 0 ? 'b' : 's'] || 0, x = D.previewExercise(S, 'P', S.ents.P.port.opt[0]), p1 = c.px * (1 + x.moved);
    ok(act(S, { type: 'opt.exercise', id: r.ids[0] })); near(group(S, c), side > 0 ? q : 0, 2e-4); assert.ok(cash - S.ents.P.cash >= side * straight * (1 - side * 1e-3), `${cp} ${m}: ${(S.ents.P.cash - cash).toFixed(3)} through the option, ${straight.toFixed(3)} straight`); near(c.px, p1, 1e-9 * p1, 'the preview says where the price goes'); const b1 = c.mem[side > 0 ? 'b' : 's']; assert.ok(b0 > 0 && b1 > .7 * q && b1 < 1.01 * q, `${b1} of ${q} shares are on the tally`); clean(S);
  }
});

test('a put written before the holder\'s own bid settles at the price before the bid', () => {
  const S = game('bidput', 4), c = pub(S).find((x) => !x.ctrl && x.px > 8 && x.px * x.shares > 150 && x.px * x.shares < 600 && !D.listed(S, { t: 'eq', id: x.id })), exp = D.expiries(S)[0]; while (S.day < exp - 8) tick(S); const k = strike(S, c.id, exp, 1.1);
  ok(act(S, { type: 'opt.trade', und: c.id, cp: 'P', k, exp, q: -400 })); const p0 = c.px; S.deals.push({ id: 'dz', kind: 'tender', tgt: c.id, by: 'P', root: 'P', announced: true, stage: 'open', p0, px: p0 * 1.45, cash: p0 * 1.45, stock: null, odds: .5, d0: S.day }); c.deal = 'dz'; c.px = p0 * 1.4; assert.ok(c.px > k);
  const cash0 = S.ents.P.cash; S.day = exp; D.default.daily(S); assert.equal(S.ents.P.port.opt.length, 0); near(cash0 - S.ents.P.cash, 400 * 100 * (k - p0) / 1e6, 1e-9, 'pays what it would have without the bid'); assert.ok(S.log.some((l) => /the price before your own offer/.test(l.t)));
  const T1 = game('bidput', 4), d = T1.cos[c.id]; while (T1.day < exp - 8) tick(T1); ok(act(T1, { type: 'opt.trade', und: d.id, cp: 'P', k, exp, q: -400 })); d.px *= 1.4; const c1 = T1.ents.P.cash; T1.day = exp; D.default.daily(T1); near(T1.ents.P.cash, c1, 1e-9, 'somebody else\'s bid, or none, leaves the writer his gain');
});

test('during its own tender a bidder buys only through the offer, options it already had apart', () => {
  const S = game('jump', 12), c = pub(S).find((x) => !x.ctrl && !x.def.pill && x.px * x.shares > 400 && x.px * x.shares < 900 && L.publicFloat(x) > x.shares * .8 && !D.listed(S, { t: 'eq', id: x.id })), exp = D.expiries(S)[2], k = strike(S, c.id, exp, .9); ok(act(S, { type: 'swp.open', kind: 'trs', side: 'long', co: c.id, q: c.shares * .01, T: 1 })); ok(act(S, { type: 'opt.trade', und: c.id, cp: 'C', k, exp, q: 100 })); const [o] = S.ents.P.port.opt, [w] = S.ents.P.port.swp; assert.ok(D.previewPhysical(S, 'P', w.id).ok);
  S.day++; const bid = ok(act(S, { type: 'deal.tender', co: c.id, premium: .5, pct: .51, hostile: true })), d = S.deals.find((x) => x.id === bid.id); d.announced = true; assert.equal(d.stage, 'open'); const J = JSON.stringify(S), no = (a) => { const r = act(S, a); assert.equal(r.ok, false, JSON.stringify(a)); assert.match(r.msg, /14e-5/); };
  no({ type: 'trs.physical', id: w.id }); assert.match(D.previewPhysical(S, 'P', w.id).msg, /14e-5/); no({ type: 'swp.open', kind: 'trs', side: 'long', co: c.id, q: .1, T: 1 }); no({ type: 'opt.trade', und: c.id, cp: 'C', k, exp, q: 5 }); no({ type: 'opt.trade', und: c.id, cp: 'P', k, exp, q: -5 }); assert.equal(JSON.stringify(S), J);
  const Z = JSON.parse(J), z = Z.ents.P.port.opt[0]; z.day = Z.day + 1; const r = act(Z, { type: 'opt.exercise', id: z.id }); assert.equal(r.ok, false); assert.match(r.msg, /after you announced/); const q0 = L.pos(S, 'P', c.id); ok(act(S, { type: 'opt.exercise', id: o.id })); assert.ok(L.pos(S, 'P', c.id) > q0, 'paragraph (b)(1): owned before the announcement'); clean(S);
});

test('owning a doubtful bond and the protection on it earns no more than the liquidity premium', () => {
  const rows = []; for (const [seed, days, scenario] of [['v6', 30, 'bust'], ['bs6', 60, 'modern'], ['bs7', 60, 'modern']]) { const S = game(seed, days, { scenario }); for (const id of S.order) { const c = S.cos[id]; if (c.status !== 'public' || c.dis || c.h < .09 || c.h > .6) continue; const b = L.debtsOf(S, c).filter((x) => x.rank >= 40 && x.rank < 50 && x.fix && !x.conv && !x.tc && x.mat - S.day > 500).sort((x, y) => y.face - x.face)[0]; if (!b) continue;
    const T1 = (b.mat - S.day) / 260, P = D.cdsParts(S, id, T1), y = yld(S, T1), at = (h) => annuity(y + h, T1), hold = P.h, cover = P.s * at(hold), flat = b.cpn * at(hold) + Math.exp(-(y + hold) * T1) + hold * at(hold) - cover; rows.push({ id, c, P, edge: (flat - b.px) / at(hold), liq: .006 * S.mac.cr + (c.small ? .006 : 0) }); } } // insured, the bond pays its coupon until default and par after it, whatever happens
  assert.ok(rows.length > 12, `${rows.length} doubtful bonds`); assert.ok(rows.some((r) => r.P.toll > .02)); const m = rows.reduce((a, r) => a + r.edge - r.liq, 0) / rows.length; assert.ok(m < .015 && m > -.03, /* it costs him .8 to 2.5 points in eight sets of worlds, on this engine and the one before */ `mean edge a year beyond liquidity ${m.toFixed(4)}`); assert.ok(rows.every((r) => r.edge - r.liq < .025), 'no name pays for nothing');
});

test('a mixed book in three economies: books balance every day and saves replay', () => {
  for (const [seed, scenario] of [['m1', 'modern'], ['m2', 'bust'], ['m3', 'junk']]) {
    const S = game(seed, 3, { scenario }); const refill = () => { const P = pub(S), ex = D.expiries(S), f = D.futExps(S); for (const a of [{ type: 'opt.trade', und: P[5].id, cp: 'C', k: strike(S, P[5].id, ex[3]), exp: ex[3], q: 300, phys: true }, { type: 'opt.trade', und: 'idx', cp: 'P', k: strike(S, 'idx', ex[3], .95), exp: ex[3], q: -100 }, { type: 'fut.trade', c: 'NG', exp: f[2], q: -80 }, { type: 'swp.open', kind: 'trs', co: P[60].id, side: 'long', n: 15, T: .5 }, { type: 'swp.open', kind: 'cds', co: D.cdxNames(S)[S.day % 40], side: 'buy', n: 10, T: 3 }, { type: 'swp.open', kind: 'var', side: 'short', n: .02, T: .25 }]) act(S, a); };
    let Z = null; for (let d = 0; d < 140; d++) { if (d % 65 === 0) refill(); if (d === 131) Z = JSON.parse(JSON.stringify(S)); step(S); clean(S); assert.ok(Number.isFinite(netWorth(S, 'P'))); } for (let d = 131; d < 140; d++) step(Z); const live = (x) => { for (const id in x.cos) if (x.cos[id].status === 'dead') x.cos[id].segs = []; return JSON.stringify(x); }; assert.ok(live(Z) === live(S), `${seed} replays from a save`);
    assert.equal(S.hist.cdx.length, S.hist.d.length);
  }
});
test('nobody sells default protection on a company he runs, and the desk counts what the whole group has open and only what strangers have lent', () => {
  const S = newGame({ seed: 'prot', scenario: 'bust', difficulty: 'heir', years: 5 }); for (let i = 0; i < 3; i++) step(S);
  const co = S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.dis && c.h > .01 && c.h < .3 && L.totalDebt(S, c) > 60 && L.totalDebt(S, c) < 900 && !c.deal && D.quoteSwap(S, { kind: 'cds', side: 'sell', co: c.id, n: 5, T: 1 }).ok), lim = L.totalDebt(S, co) * .75;
  let sold = 0; for (let i = 0; i < 12; i++) { const r = act(S, { type: 'swp.open', kind: 'cds', side: 'sell', co: co.id, n: lim * .2, T: 1 }); if (r.ok) sold += lim * .2; else assert.match(r.msg, /desk/); }
  assert.ok(sold > lim * .5 && sold <= lim * 1.0001, `sold ${sold} against ${lim}`);
  const had = S.ents.P.port.swp.length; L.moveShares(S, 'P', co, L.publicFloat(co) * .995, .001); L.refreshControl(S, co); if (co.ctrl !== 'P') { co.ctrl = 'P'; }
  if (L.root(S, co.id) === 'P') { const q = D.quoteSwap(S, { kind: 'cds', side: 'sell', co: co.id, n: 1, T: 1 }); assert.equal(q.ok, false); assert.match(q.msg, /You run/); step(S); assert.ok(S.ents.P.port.swp.every((w) => w.co !== co.id), `${had} contracts end when he takes the company`); assert.deepEqual(audit(S), []); }
  else assert.fail('the test did not get control');
});
test('a drug trial is in the price of every option that lives through it, whichever way it goes, and of none that does not', async () => {
  const V = await import('../js/engine/events.js'), S = newGame({ seed: 'trialday', scenario: 'modern', difficulty: 'partner', years: 5 }); for (let i = 0; i < 6; i++) step(S);
  const all = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.deal && V.trialMove(c) > .1).slice(0, 14); assert.ok(all.length > 8); let paid = 0, back = 0, far0 = 0, far1 = 0;
  for (const c of all) for (const [win, sev] of [[true, .7], [false, .7], [true, 1.4], [false, 1.4]]) { // studies run from .55 to 1.55
    const X = JSON.parse(JSON.stringify(S)), u = { t: 'eq', id: c.id }; X.flags.evt.trials = {}; const [e0, e1] = D.expiries(X), T0 = (e0 - X.day) / 260, T1 = (e1 - X.day) / 260, bare = [D.atmVol(X, u, T0), D.atmVol(X, u, T1)]; X.flags.evt.trials[c.id] = { d: X.day - 30, due: e0 + 1, win, sev };
    assert.equal(D.atmVol(X, u, T0), bare[0], 'an expiry before the day leaves it out'); assert.ok(D.atmVol(X, u, T1) > bare[1] * 1.3); const other = JSON.parse(JSON.stringify(X)); other.flags.evt.trials[c.id].win = !win; assert.equal(D.atmVol(other, u, T1), D.atmVol(X, u, T1), 'the price does not know the answer');
    X.flags.evt.trials[c.id].due = X.day + 1; const K = X.cos[c.id].px, J = D.trialJump(X, X.cos[c.id]), val = (k, cp) => D.optPx(X, { und: u, cp, k, exp: e0, q: 1 }) / K, a = val(K, 'C') + val(K, 'P'), hi = K * Math.exp(J), lo = K * Math.exp(-J), b = val(hi, 'C') + val(lo, 'P'); step(X); paid += a; back += val(K, 'C') + val(K, 'P'); far0 += b; far1 += val(hi, 'C') + val(lo, 'P');
  }
  assert.ok(back / paid > .8 && back / paid < 1.08, `a straddle bought the evening before returns ${back / paid} of its price`); assert.ok(far1 / far0 > .5 && far1 / far0 < 1.15, `and the wings ${far1 / far0}`);
});
