import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import { macroDaily, macroWeekly, futPx } from '../js/engine/macro.js';
import { tradeEq, tradeDebt, tradeGov, account, buyingPower } from '../js/engine/market.js';
import { yld, estEbitda, trueEbitda, coRev, duration, durAt, debtYield, annuity } from '../js/engine/valuation.js';
import { totalDebt, moveDebt } from '../js/engine/ledger.js';
import { IND } from '../js/data/industries.js';
import * as DV from '../js/engine/derivs.js';
import * as F from '../js/analytics/forecast.js';
import * as R from '../js/analytics/risk.js';
import { disguise } from './leak-world.mjs';

// ---------- fixtures ----------
const S = newGame({ seed: 'forecast', scenario: 'modern', difficulty: 'heir', years: 0 }); for (let i = 0; i < 150; i++) step(S);
const pub = () => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.deal), big = pub().filter((c) => c.px * c.shares > 2500 && c.px > 8);
for (const c of big.slice(0, 6)) tradeEq(S, 'P', c.id, 70 / c.px); tradeEq(S, 'P', big[8].id, -40 / big[8].px);
const junk = Object.values(S.debts).filter((d) => d.kind !== 'RCF' && d.face > 300 && d.px > .8 && S.cos[d.co].h > .01); for (const d of junk.slice(0, 2)) tradeDebt(S, 'P', d.id, 25);
const g10 = Object.values(S.govs).find((g) => g.T === 10); tradeGov(S, 'P', g10.id, 60);
const cid = big[0].id, ex = DV.expiries(S);
{ const ks = DV.strikes(S, cid, ex[3]), ki = DV.strikes(S, 'idx', ex[4]); for (const a of [{ type: 'opt.trade', und: { t: 'eq', id: cid }, cp: 'P', k: ks[3], exp: ex[3], q: 500 }, { type: 'opt.trade', und: { t: 'idx' }, cp: 'P', k: ki[4], exp: ex[4], q: 200 }, { type: 'fut.trade', c: 'CL', exp: DV.futList(S, 'CL')[3].exp, q: 200 }, { type: 'swp.open', kind: 'irs', side: 'pay', n: 50, T: 5 }, { type: 'swp.open', kind: 'cds', side: 'buy', co: junk[0].co, n: 20, T: 5 }, { type: 'swp.open', kind: 'cdx', side: 'buy', n: 25, T: 5 }, { type: 'swp.open', kind: 'var', side: 'long', n: .02, T: 1 }]) act(S, a); }
const lbo = pub().filter((c) => totalDebt(S, c) / Math.max(estEbitda(c), 1) > 5 && estEbitda(c) > 20)[0] || pub().sort((a, b) => b.h - a.h)[0], safe = pub().sort((a, b) => a.h - b.h)[0];

const lever = (X) => { for (let i = 0; i < 40; i++) { const a = account(X, 'P'), c = X.cos[big[i % 6].id]; if (a.excess < .12 * a.nw) break; tradeEq(X, 'P', c.id, buyingPower(X, 'P', c) * .2 / c.px); } return X; }; // borrow until the broker clears his throat
const badNums = (x, path = '', out = []) => { if (typeof x === 'number') { if (!Number.isFinite(x)) out.push(path + '=' + x); } else if (x && typeof x === 'object' && !ArrayBuffer.isView(x)) for (const k in x) badNums(x[k], path + '.' + k, out); else if (typeof x === 'function') out.push(path + ' is a function'); return out; };
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, `${m || ''} ${a} vs ${b} (tolerance ${tol})`);

test('fixture is sound', () => { assert.deepEqual(audit(S), []); assert.ok(S.ents.P.port.opt.length >= 2 && S.ents.P.port.swp.length >= 3 && S.ents.P.port.fut.length === 1); });

test('everything is pure, finite and draws no game randomness', () => {
  const before = JSON.stringify(S), u = { t: 'eq', id: cid };
  const calls = {
    recession: () => F.recession(S), macroPath: () => F.macroPath(S, 'stagflation', 3), custom: () => F.macroPath(S, { gdp: -.02, infl: .01, rates: .01, cr: 1.5, mkt: -.2, cmd: { CL: .4 } }, 2), project: () => F.projectCompany(S, lbo.id, { years: 4, scenario: 'hard' }), project2: () => F.projectCompany(S, cid, { years: 3, policy: { capex: 1.2, pay: .5 }, overrides: { growth: .02, margin: .01 }, deal: { debt: [{ amt: 100 }], cash: -100 } }),
    dcf: () => F.dcf(S, cid), mc: () => F.monteCarlo(S, lbo.id, { n: 300 }), port: () => F.monteCarloPortfolio(S, 'P', { n: 200, years: 1 }), cmdFan: () => F.cmdFan(S, 'NG'), rateFan: () => F.rateFan(S), econ: () => F.econTable(S), payoff: () => F.optionPayoff(S, [{ und: u, cp: 'C', k: 40, exp: ex[3], q: 5 }]), strat: () => F.strategy(S, 'collar', cid, { shares: 1, own: true }), irr: () => F.priceForIrr(S, cid, { irr: .15 }), lbo: () => F.priceForIrr(S, cid, { irr: .2, lev: 4, exitMult: 8 }), delev: () => F.ebitdaForLev(S, lbo.id, { lev: 4, years: 3 }), impl: () => F.impliedGrowth(S, cid), cap: () => F.debtCapacity(S, cid),
    grid: () => F.scenarioGrid(S, lbo.id, { years: 3 }), tornado: () => F.tornado(S, cid),
    exposures: () => R.exposures(S, 'P'), liq: () => R.liquidity(S, 'P'), varm: () => R.varModel(S, 'P'), stress: () => R.stress(S, 'P', 'hard'), stressAll: () => R.stressAll(S, 'P'), brk: () => R.marginBreak(S, 'P'), corr: () => R.corrMatrix(S, null), hedge: () => R.hedgeIdeas(S, 'P'), rival: () => R.exposures(S, 'R01'), co: () => R.stress(S, cid, 'oil'), report: () => R.riskReport(S, 'P'),
  };
  for (const k in calls) { const r = calls[k](), b = badNums(r); assert.deepEqual(b.slice(0, 4), [], k); assert.ok(r.ok !== undefined, k); assert.equal(JSON.stringify(S) === before, true, `${k} mutated the state`); }
});

test('hostile input is refused, politely', () => {
  const bad = [F.projectCompany(S, 'NOPE'), F.projectCompany(S, cid, { years: NaN }), F.projectCompany(S, cid, { scenario: 'apocalypse' }), F.projectCompany(S, cid, { overrides: { growth: 'lots' } }), F.projectCompany(S, cid, { deal: { cash: 'x' } }), F.projectCompany(S, cid, { deal: { acquire: 'NOPE' } }), F.dcf(S, 'NOPE'), F.dcf(S, cid, { wacc: 'x' }), F.monteCarlo(S, null), F.monteCarlo(S, cid, { n: NaN }), F.monteCarlo(S, cid, { scenario: 7 }), F.monteCarloPortfolio(S, 'nobody'), F.cmdFan(S, 'XX'), F.cmdFan(S, 'CL', { years: 'soon' }), F.macroPath(S, 'zzz'), F.macroPath(S, { gdp: 'up' }), F.optionPayoff(S, []), F.optionPayoff(S, null), F.optionPayoff(S, [{ und: 'NOPE', cp: 'C', k: 1, exp: 999, q: 1 }]), F.optionPayoff(S, [{ und: cid, cp: 'C', k: -1, exp: ex[1], q: 1 }]), F.optionPayoff(S, [{ und: cid, cp: 'C', k: 30, exp: ex[1], q: 1 }], { vol: NaN }), F.strategy(S, 'nonsense', cid), F.strategy(S, 'covered', 'CL'), F.strategy(S, 'straddle', cid, { size: -3 }).ok === false ? { ok: false, msg: 'x' } : { ok: false, msg: 'clamped' }, F.priceForIrr(S, 'NOPE'), F.priceForIrr(S, cid, { irr: 'high' }), F.debtCapacity(S, 'NOPE'), F.ebitdaForLev(S, cid, { lev: NaN }), F.solve(null, 1, 0, 1), F.solve((x) => x, NaN, 0, 1), F.solve((x) => x, .5, 1, 0),
    R.exposures(S, 'nobody'), R.varModel(S, undefined === 1), R.stress(S, 'P', 'zzz'), R.stress(S, 'P', { shock: { mkt: NaN } }), R.liquidity(S, 'nobody'), R.corrMatrix(S, ['NOPE']), R.marginBreak(S, cid)];
  bad.forEach((r, i) => { assert.equal(r.ok, false, `case ${i}`); assert.ok(typeof r.msg === 'string' && r.msg.length > 0, `case ${i} says why`); });
});

test('analytics never read the hidden phase, scripts or earnings gap', () => {
  const X = structuredClone(S), id = big[3].id; X.mac.phase = 'rec'; X.script = { crash: true, inflShock: .05 };
  disguise(X, X.cos[id], .25); near(estEbitda(X.cos[id]) / estEbitda(S.cos[id]), 1, 1e-9); assert.ok(Math.abs(trueEbitda(X.cos[id]) / trueEbitda(S.cos[id]) - 1) > .1); // very different truth, identical Street estimate
  assert.deepEqual(F.nowcast(X), F.nowcast(S)); assert.deepEqual(F.macroPath(X, 'consensus', 2).rows, F.macroPath(S, 'consensus', 2).rows);
  const a = F.projectCompany(S, id, { years: 2 }), b = F.projectCompany(X, id, { years: 2 }); near(a.sum.px1 / b.sum.px1, 1, 1e-6, 'projected price'); near(F.monteCarlo(S, id, { n: 200, seed: 3 }).median / F.monteCarlo(X, id, { n: 200, seed: 3 }).median, 1, 1e-6, 'median');
  const Z = structuredClone(S); Z.cmd.NG.shock = (Z.cmd.NG.shock || 0) + .4; const up = (f) => f(Z) / f(S); assert.ok(up((x) => futPx(x, 'NG', .5)) > 1.05, 'a shortage in the news is no secret: the futures say so'); near(up((x) => F.cmdFan(x, 'NG', { years: .5 }).px.mean.at(-1)) / up((x) => futPx(x, 'NG', .5)), 1, .02, 'and the Lab says what they say');
});

// ---------- macro ----------
test('scenarios are coherent', () => {
  const ids = Object.keys(F.SCENARIOS_F); assert.ok(ids.length >= 12); const P = Object.fromEntries(ids.map((i) => [i, F.macroPath(S, i, 3).rows])), at = (i, k, q = 4) => P[i][q][k];
  for (const i of ids) { assert.equal(P[i].length, 13); assert.ok(F.SCENARIOS_F[i].blurb.length > 30); near(P[i][0].y10, yld(S, 10), .012, i); }
  near(P.consensus[0].gdp, S.mac.gdp, 1e-9); assert.ok(at('hard', 'gdp') < -.015 && at('hard', 'cr') > 1.6 * at('consensus', 'cr') && at('hard', 'rec') > .9); assert.ok(at('stagflation', 'infl') > at('consensus', 'infl') + .025 && at('stagflation', 'gdp') < .012);
  near(at('rateshock', 'y10') - at('consensus', 'y10'), .02, .004, 'rate shock'); assert.ok(at('meltup', 'mkt') > .2 && at('crunch', 'cr') > 1.6 * at('consensus', 'cr')); assert.ok(at('oil', 'cmd').CL > at('consensus', 'cmd').CL + .3 && at('cmdbust', 'cmd').CL < at('consensus', 'cmd').CL - .4); assert.ok(at('techbust', 'ind').SOFT < -.4); assert.ok(P.seventies[8].infl > .06);
  const c = F.macroPath(S, { gdp: -.02, rates: .01, mkt: -.25, cr: 1.5, cmd: { CL: .5 } }, 2).rows[4], b = P.consensus[4]; near(c.gdp - b.gdp, -.02, .002, 'gdp slider'); near(c.mkt - b.mkt, Math.log(.75), .02, 'market slider'); near(c.cr / b.cr, 1.5, .06, 'credit slider'); near(c.cmd.CL - b.cmd.CL, Math.log(1.5), .05, 'oil slider');
});

test('the macro simulator reproduces the engine', () => {
  const B = structuredClone(S); B.cos = {}; B.order = []; B.debts = {}; B.ents = {}; const js = JSON.stringify(B), n = 90, got = [];
  for (let k = 0; k < n; k++) { const X = JSON.parse(js); X.rng = (k * 7919 * 104729 + 5) >>> 0; for (let d = 0; d < 260; d++) { X.day++; macroDaily(X); if (X.day % 5 === 0) macroWeekly(X); X.news.length = 0; } got.push([X.mac.gdp, X.mac.short, yld(X, 10), X.mac.mkt, X.mac.crL, Math.log(X.mac.vix), X.cmd.CL.x]); }
  const M = F.simMacro(S, { years: 1, n: 1200, cmds: ['CL'], inds: [] }), v = M.v, sim = Array.from({ length: M.n }, (_, i) => { const p = i * M.L + 12, X = { mac: { neutral: M.neutral[12], short: v.short[p], tp: M.tp, lvlShock: v.lvl[p] } }; return [v.gdp[p], v.short[p], yld(X, 10), v.mkt[p], v.crL[p], Math.log(v.vix[p]), M.cmd.CL[p]]; });
  const ms = (a, j) => { const m = a.reduce((s, x) => s + x[j], 0) / a.length; return [m, Math.sqrt(a.reduce((s, x) => s + (x[j] - m) ** 2, 0) / a.length)]; };
  [.012, .008, .004, .07, .22, .2, .16].forEach((tol, j) => { const e = ms(got, j), r = ms(sim, j); near(r[0], e[0], tol, `mean of series ${j}`); if (j > 1) assert.ok(r[1] / e[1] > .55 && r[1] / e[1] < 1.9, `spread of series ${j}: ${r[1]} vs ${e[1]}`); });
});

test('the recession model is calibrated and unclairvoyant', () => {
  const X = newGame({ seed: 'cycle', years: 0 }), h = X.hist, ph = [], pr = []; X.cos = {}; X.order = []; X.debts = {}; X.ents = {};
  for (let d = 1; d <= 45 * 260; d++) { X.day++; macroDaily(X); if (X.day % 5 === 0) macroWeekly(X); X.news.length = 0; if (X.day % 5 === 4) { const m = X.mac; for (const [k, x] of [['d', X.day], ['y10', yld(X, 10)], ['short', m.short], ['vix', m.vix], ['cr', m.cr], ['gdp', m.gdp]]) { h[k].push(x); if (h[k].length > 400) h[k].shift(); } } ph.push(m_(X)); if (d % 25 === 0 && d < 44 * 260) pr.push([d, F.recession(X)]); }
  function m_(s) { return s.mac.phase === 'rec'; } const nowT = pr.filter(([d]) => ph[d - 1]), nowF = pr.filter(([d]) => !ph[d - 1]), avg = (a, f) => a.reduce((s, x) => s + f(x), 0) / a.length;
  assert.ok(avg(nowT, (x) => x[1].now) > .5 && avg(nowF, (x) => x[1].now) < .08, 'nowcast separates'); assert.ok(avg(nowT, (x) => x[1].now) < .97, 'but not perfectly');
  const hi = pr.filter((x) => x[1].p12 > .5), lo = pr.filter((x) => x[1].p12 < .2), hit = ([d]) => ph.slice(d - 1, d + 259).some(Boolean) ? 1 : 0; assert.ok(avg(hi, hit) > .5 && avg(lo, hit) < .2, `reliability ${avg(hi, hit)} ${avg(lo, hit)}`);
  near(F.recession(X).phases.reduce((s, p) => s + p.p, 0), 1, 1e-9);
});

// ---------- company ----------
test('pro forma statements tie out', () => {
  for (const c of [cid, lbo.id, safe.id, ...pub().slice(10, 40).map((x) => x.id)]) for (const sc of ['consensus', 'hard']) {
    const p = F.projectCompany(S, c, { years: 4, scenario: sc }); assert.ok(p.ok); assert.equal(p.q.length, 17); assert.equal(p.y.length, 4);
    for (let i = 1; i < p.q.length; i++) { const a = p.q[i - 1], b = p.q[i], sz = Math.max(1, Math.abs(b.eq), b.debt); near(b.eq - a.eq, b.ni - b.div - b.bb + b.eqi + b.dInv, 1e-6 * sz, `${c} equity roll ${i}`); near(b.cash - a.cash, b.fcf - b.div - b.bb + b.eqi + b.issued - b.repaid - b.fees, 1e-6 * sz, `${c} cash roll ${i}`); near(p.sched.reduce((s, r) => s + r.faces[i], 0), b.debt, 1e-6 * sz, `${c} debt schedule ${i}`); assert.ok(b.px > 0 && b.h > 0); }
    near(p.y[0].rev, p.q.slice(1, 5).reduce((s, r) => s + r.rev, 0), 1e-6 * p.y[0].rev);
  }
});

test('projections respond the right way', () => {
  const P = (o) => F.projectCompany(S, cid, { years: 3, ...o }).sum, b = P({}); assert.ok(P({ overrides: { growth: .05 } }).px1 > b.px1 && P({ overrides: { margin: .03 } }).px1 > b.px1 && P({ overrides: { multipleX: -.3 } }).px1 < b.px1 && P({ overrides: { refi: .05 } }).px1 <= b.px1 + 1e-9);
  const L = F.projectCompany(S, cid, { years: 3, deal: { debt: [{ amt: 2 * estEbitda(S.cos[cid]), kind: 'NOTE', rank: 40, fix: true, T: 7 }], cash: -2 * estEbitda(S.cos[cid]) } }); near(L.q[0].debt - F.projectCompany(S, cid, { years: 3 }).q[0].debt, 2 * estEbitda(S.cos[cid]), 1e-6); assert.ok(L.sum.peakLev > b.peakLev + 1.2 && L.q[2].int > 0 && L.q[0].px < S.cos[cid].px);
  const T = big[5].id, M = F.projectCompany(S, cid, { years: 2, deal: { acquire: T } }); near(M.q[0].rev * 4, coRev(S.cos[cid]) + coRev(S.cos[T]), 1e-6 * M.q[0].rev * 4); near(M.q[0].debt, totalDebt(S, S.cos[cid]) + totalDebt(S, S.cos[T]), 1e-6);
  const near1 = pub().find((c) => c.debt.some((i) => S.debts[i].kind !== 'RCF' && S.debts[i].face > 0 && S.debts[i].mat - S.day < 700 && S.debts[i].mat - S.day > 320)); if (near1) { const p = F.projectCompany(S, near1.id, { years: 4 }); assert.ok(p.sched.some((r) => r.end) || p.breaks.length, 'maturities are dealt with'); assert.ok(p.wall.length); }
});

test('an option held through a results date loses in the simulation what it paid for the date', () => { // the desk charges for the date (derivs.js dated); the Lab used to keep the charge to expiry
  const X = structuredClone(S); X.ents.P.port = { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] }; let n = 0; for (const c of big) { const u = { t: 'eq', id: c.id }, wait = ((c.rd - X.day) % 65 + 65) % 65 || 65; if (DV.listed(X, u) || c.div / c.px > .03) continue; const exp = DV.expiries(X).find((e) => e - X.day > 30 && e - X.day < 64); if (!exp || wait > 20 || wait < 2 || wait + 65 <= exp - X.day) continue; if (n++ > 2) break;
    const k = DV.strikes(X, u, exp).reduce((a, b) => (Math.abs(b - c.px) < Math.abs(a - c.px) ? b : a)); X.ents.P.port.opt = ['C', 'P'].map((cp, i) => ({ id: 'z' + i, und: u, cp, k, exp, q: 100, avg: 1, mult: 100, day: X.day })); const B = F.simBook(X, 'P', { years: .25, n: 400, seed: 2 }), T0 = (exp - X.day) / 260, T = T0 - 1 / 12, L = B.L; // one month on, the date is behind it
    let v = 0, w = 0; const Y = { ...X, day: X.day + 22 }, f = DV.surface(Y, u, T), iv = DV.ivol(Y, u, k, T); for (let i = 0; i < 400; i++) { const s = B.C[c.id].px[i * L + 1], vol = iv * (.75 + .25 * B.M.v.vix[i * L + 1] / 17) / (.75 + .25 * X.mac.vix / 17); for (const [j, cp] of ['C', 'P'].entries()) { v += .01 * DV.optPx(X, X.ents.P.port.opt[j]) + B.pos.find((p) => p.id === 'z' + j).pnl[i * L + 1]; w += .01 * DV.optVal(cp, s, k, T, f.r, f.b, vol, true); } }
    near(v / w, 1, .015, `${c.id}: the straddle a month on, against what the desk would quote then`); } assert.ok(n > 0);
});

test('duration is what a basis point does to the price, cheap bonds included', () => { // it was the par formula, a quarter short on paper at 30
  const P = (c, y, T) => c * (1 - Math.exp(-y * T)) / y + Math.exp(-y * T), num = (c, y, T) => -(P(c, y + 1e-5, T) - P(c, y - 1e-5, T)) / 2e-5 / P(c, y, T); for (const c of [0, .04, .09]) for (const y of [.01, .06, .3, .8]) for (const T of [.3, 3, 9, 28]) near(durAt(c, y, T), num(c, y, T), 1e-5, `${c} ${y} ${T}`); near(durAt(.05, 1e-9, 4), durAt(.05, 1e-5, 4), 1e-3, 'at no yield at all');
  const X = structuredClone(S), D = Object.values(X.debts).find((d) => d.fix && d.kind === 'NOTE' && !d.conv && d.mat - X.day > 900 && X.cos[d.co].status === 'public'); D.px = .3; D.ytm = debtYield(X, D); const T = (D.mat - X.day) / 260; near(duration(X, D), num(D.cpn, D.ytm, T), 1e-3); assert.ok(duration(X, D) > annuity(D.ytm, T) * 1.15);
  X.ents.P.port = { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] }; const f = D.face * .1; moveDebt(X, Object.keys(D.holders).sort((a, b) => D.holders[b] - D.holders[a])[0], 'P', D, f, .3); near(R.exposures(X, 'P').duration, duration(X, D), 1e-9, 'the risk report says the same');
});

test('a seller of variance is told what an air pocket costs beside the odds of ruin, and nobody else is', async () => {
  const X = structuredClone(S); X.ents.P.port = { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] }; X.ents.P.cash = 400; assert.equal(R.gapRisk(X, 'P'), null); const o = act(X, { type: 'swp.open', kind: 'var', side: 'sell', n: 6, T: .25 }); assert.ok(o.ok, o.msg);
  const j = JSON.stringify(X), g = R.gapRisk(X, 'P'), s = R.stress(X, 'P', 'airpocket'); assert.equal(JSON.stringify(X), j); assert.ok(g && g.pnl < -.1 * 400); near(g.pnl, s.pnl, 1e-9); assert.match(g.msg, /short variance.*air pocket/); assert.ok(F.monteCarloPortfolio(X, 'P', { years: .25, n: 400, seed: 4 }).pRuin < .05, 'the odds alone sound safe');
  const { runReport } = await import('../js/analytics/reports.js'), r = runReport(X, 'outlook', { eid: 'P', years: 1 }); assert.ok(r.ok, r.msg); assert.match(r.summary, /air pocket/); assert.ok(r.kpis.some((k) => /air pocket/i.test(k.label ?? k.k ?? JSON.stringify(k)))); act(X, { type: 'swp.close', id: X.ents.P.port.swp[0].id }); act(X, { type: 'swp.open', kind: 'var', side: 'buy', n: 1, T: .25 }); assert.equal(R.gapRisk(X, 'P'), null, 'a buyer has nothing to hear');
});

test('scenario grid and tornado', () => {
  const cy = pub().find((c) => IND[c.ind].cyc >= 1 && c.h < .02), g = F.scenarioGrid(S, cy.id, { years: 3 }), r = (i) => g.rows.find((x) => x.id === i); assert.equal(g.rows.length, Object.keys(F.SCENARIOS_F).length); near(r('consensus').vs, 0, 1e-12); assert.ok(r('hard').vs < 0 && r('meltup').vs > 0); near(r('oil').px1, F.projectCompany(S, cy.id, { years: 3, scenario: 'oil' }).sum.px1, 1e-9);
  const t = F.tornado(S, cid), k = (s) => t.rows.find((x) => x.label.startsWith(s)); assert.ok(k('Growth').dHi > 0 && k('Growth').dLo < 0 && k('Valuation').dHi > 0 && k('Equity risk').dHi > 0); for (let i = 1; i < t.rows.length; i++) assert.ok(t.rows[i].span <= t.rows[i - 1].span);
});

test('projection centre agrees with the engine run forward', { timeout: 120000 }, () => { // and so does the Monte Carlo
  const js = JSON.stringify({ ...S, news: [], ents: { ...S.ents, P: { ...S.ents.P, port: { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] } } }, cos: Object.fromEntries(Object.entries(S.cos).map(([k, c]) => { const h = { ...c.holders }; delete h.P; return [k, { ...c, holders: h }]; })), debts: Object.fromEntries(Object.entries(S.debts).map(([k, d]) => { const h = { ...d.holders }; if (h.P) { h.ST = (h.ST || 0) + h.P; delete h.P; } return [k, { ...d, holders: h }]; })) });
  const ids = pub().filter((c) => c.px * c.shares > 300).map((c) => c.id).filter((_, i) => i % 3 === 0), H = 195, runs = [], n = 5; for (let k = 0; k < n; k++) { const X = JSON.parse(js); X.rng = (k * 7919 * 104729 + 99) >>> 0; for (let d = 0; d < H; d++) step(X); runs.push(X); }
  let lo = 0, hi = 0, mid = 0, N = 0; const e = [], m = []; for (const id of ids) { const r = F.monteCarlo(S, id, { years: .75, n: 300, seed: 11 }), t = r.px.t.length - 1; for (const X of runs) { const c = X.cos[id]; if (c.status === 'dead' || c.status === 'private' || Math.abs(c.shares / S.cos[id].shares - 1) > .4) continue; const p = c.status === 'ch11' ? .01 : c.px; N++; lo += p < r.px.p10[t]; hi += p > r.px.p90[t]; mid += p > r.px.p25[t] && p < r.px.p75[t]; e.push(Math.log(p / S.cos[id].px)); } m.push(Math.log(r.median / S.cos[id].px)); }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]; assert.ok(N > 150); assert.ok(lo / N < .27 && hi / N < .27, `tails: ${lo / N} below p10, ${hi / N} above p90`); assert.ok(mid / N > .32 && mid / N < .72, `middle half holds ${mid / N}`); near(med(m), med(e), .15, 'median return');
});

test('the central case and the median future let the same mood fade', () => { // a company bought cheap on bad feeling: one said $23 in three years and the other $43
  const X = structuredClone(S), cs = pub().filter((c) => c.h < .01 && c.px > 3).slice(0, 12); cs.forEach((c, i) => { X.cos[c.id].sent = i % 2 ? .35 : -.35; }); const off = cs.map((c) => { const p = F.projectCompany(X, c.id, { years: 3 }), m = F.monteCarlo(X, c.id, { years: 3, n: 300 }); return Math.log(p.sum.px1 / m.median); });
  const mid = (k) => { const a = off.filter((_, i) => i % 2 === k).sort((x, y) => x - y); return (a[2] + a[3]) / 2; }; near(mid(0), 0, .07, 'out of favour'); near(mid(1), 0, .07, 'in favour');
  const c = cs[0].id, at = (sent) => F.projectCompany(S, c, { years: 1, overrides: { sent } }).sum.px1; assert.ok(at(.2) > at(0) * 1.1 && at(-.2) < at(0) * .9, 'the sentiment override does something');
});

test('doubtful names restructure in the simulation about as often as they do in the engine', () => { // measured: 18% a year between 6% and 12% market-implied, 33% between 12% and 25%. It used to say 29% and 58%
  const doubt = (X) => X.order.map((i) => X.cos[i]).filter((c) => c.status === 'public' && !c.deal && c.h > .06 && c.h < .25 && !c.dis), w = doubt(S), x = w.map((c) => F.monteCarlo(S, c.id, { years: 1, n: 300, seed: 5 })); assert.ok(w.length >= 8);
  for (const seed of ['fr1', 'fr2']) { const X = newGame({ seed, scenario: 'modern', years: 0 }); for (let i = 0; i < 90; i++) step(X); for (const c of doubt(X)) x.push(F.monteCarlo(X, c.id, { years: 1, n: 200, seed: 5 })); } // a dozen names from one world say more about the world than about the odds
  const any = x.reduce((a, r) => a + r.pDistress, 0) / x.length, court = x.reduce((a, r) => a + r.pDefault, 0) / x.length;
  assert.ok(any > .09 && any < .225, `any ${any}`); assert.ok(court < any * .6, 'most of it out of court'); const deep = structuredClone(S); for (const c of w) for (const s of deep.cos[c.id].segs) s.mgn *= .5; const ill = w.map((c) => F.monteCarlo(deep, c.id, { years: 1, n: 300, seed: 5 }).pDefault), was = x.slice(0, w.length).map((r) => r.pDefault), all = (a) => a.reduce((s, v) => s + v, 0); assert.ok(all(ill) > all(was) * 1.2 && ill.every((v, i) => v >= was[i] - .02), `a worse business reaches court more often: ${ill} against ${was}`);
});

test('Monte Carlo output is well formed, deterministic and quick', () => {
  const a = F.monteCarlo(S, lbo.id, { n: 1000, seed: 7 }), b = F.monteCarlo(S, lbo.id, { n: 1000, seed: 7 }), s = F.monteCarlo(S, safe.id, { n: 1000, seed: 7 }); assert.deepEqual(a.px, b.px); near(a.px.p50[0], S.cos[lbo.id].px, 1e-6, 'starts on the tape');
  for (const f of [a.px, a.ebitda, a.lev]) for (let t = 0; t < f.t.length; t++) for (const [x, y] of [['p5', 'p10'], ['p10', 'p25'], ['p25', 'p50'], ['p50', 'p75'], ['p75', 'p90'], ['p90', 'p95']]) assert.ok(f[x][t] <= f[y][t] + 1e-9);
  assert.ok(a.pDistress >= s.pDistress && s.pDefault < .05); a.pd.reduce((p, x) => { assert.ok(x.y >= p); return x.y; }, 0); near(a.hist.reduce((x, h) => x + h.y, 0), 1, 1e-9); assert.ok(a.pDistress >= a.pDefault);
  const weak = pub().sort((x, y) => y.h - x.h).slice(0, 6), odds = (sc) => weak.reduce((t, c) => t + F.monteCarlo(S, c.id, { n: 300, seed: 7, scenario: sc }).pDistress, 0) / 6; const width = (cs) => cs.reduce((t, c) => { const r = F.monteCarlo(S, c.id, { n: 300, seed: 7 }); return t + (r.px.p75.at(-1) - r.px.p25.at(-1)) / c.px; }, 0) / cs.length; assert.ok(width(weak) > width(pub().sort((x, y) => x.h - y.h).slice(0, 6)), 'leverage widens the fan'); assert.ok(odds('stagflation') > odds('consensus'), 'the weak fail more often when costs and rates rise together'); // not true of every recession: rate cuts rescue floating-rate borrowers
  for (const r of a.recov) assert.ok(r.rec == null || (r.rec >= 0 && r.rec <= 1)); let ms = Infinity; for (let i = 0; i < 6; i++) { const t = performance.now(); F.monteCarlo(S, cid, {}); ms = Math.min(ms, performance.now() - t); } assert.ok(ms < 900, `two thousand paths over three years took ${ms.toFixed(0)} ms at best`); // 60-150 ms on an idle machine
});

test('DCF adds up and is in the same city as the market', () => {
  const d = F.dcf(S, cid), b = d.bridge; near(b[0].value + b[1].value, b[2].value, 1e-6 * d.ev); near(d.perShare, Math.max(0, b.slice(2, 8).reduce((s, x) => s + x.value, 0)) / S.cos[cid].shares, 1e-6 * Math.max(1, d.perShare)); const z = d.sens[0].z; for (let i = 0; i < 5; i++) for (let j = 1; j < 5; j++) { assert.ok(z[i][j] >= z[i][j - 1] - 1e-9); assert.ok(z[j][i] <= z[j - 1][i] + 1e-9); }
  near(d.sens[1].z[2][2], d.perShare, 1e-6 * Math.max(1, d.perShare)); assert.ok(F.dcf(S, cid, { wacc: .15 }).perShare < d.perShare); assert.ok(d.wacc.ke > d.wacc.kdAfter && d.wacc.wacc > d.wacc.rf * .8); const r = pub().filter((_, i) => i % 4 === 0).map((c) => { const x = F.dcf(S, c.id); return x.ev / x.marketEV; }).sort((x, y) => x - y); assert.ok(r[r.length >> 1] > .75 && r[r.length >> 1] < 1.35, `median DCF to market ${r[r.length >> 1]}`);
});

test('goal seeking', () => {
  const cid = big[3].id; near(F.solve((x) => x * x, 2, 0, 5).x, Math.SQRT2, 1e-6); // one whose leverage falls when its margins rise: the largest has a maturity it either repays or rolls
  near(F.solve((x) => Math.exp(-x), .5, 0, 9).x, Math.LN2, 1e-6); assert.equal(F.solve((x) => x, 10, 0, 1).ok, false); assert.equal(F.solve(() => { throw new Error(); }, 1, 0, 1).ok, false);
  const a = F.priceForIrr(S, cid, { irr: .1 }), b = F.priceForIrr(S, cid, { irr: .2 }); assert.ok(a.price > b.price); if (a.irrAtMarket != null) assert.equal(a.irrAtMarket > .1, a.price > S.cos[cid].px); const l = F.ebitdaForLev(S, cid, { lev: Math.max(.5, F.projectCompany(S, cid, { years: 3, policy: { relever: false } }).q.at(-1).lev * .7), years: 3 }); if (l.ok) { assert.ok(l.margin > 0 && l.ebitda > l.base.ebitda); if (!l.jump) near(l.debt / l.ebitda, l.lev, .02); }
  const c = F.debtCapacity(S, cid, { maxLev: 4 }); assert.ok(c.amt >= 0 && (c.lev == null || c.lev <= 4.001));
});

// ---------- options ----------
test('payoffs obey arbitrage', () => {
  const u = { t: 'eq', id: cid }, T = ex[3], k = DV.strikes(S, u, T), s = S.cos[cid].px, K = k.reduce((a, b) => (Math.abs(b - s) < Math.abs(a - s) ? b : a)), K2 = k[k.indexOf(K) + 2];
  const cv = F.optionPayoff(S, [{ und: u, cp: 'S', q: 1 }, { und: u, cp: 'P', k: K, exp: T, q: 10000 }, { und: u, cp: 'C', k: K, exp: T, q: -10000 }]); near(cv.maxGain, cv.maxLoss, 1e-6 * s, 'a conversion has one outcome'); near(cv.curves.at(-1).pts[0].y, cv.curves.at(-1).pts.at(-1).y, 1e-6 * s);
  const sp = F.optionPayoff(S, [{ und: u, cp: 'C', k: K, exp: T, q: 100 }, { und: u, cp: 'C', k: K2, exp: T, q: -100 }]); near(sp.maxGain - sp.maxLoss, (K2 - K) * 100 * 100 / 1e6, 1e-9); near(-sp.maxLoss, sp.cost, 1e-9); assert.equal(sp.breakevens.length, 1); near(sp.breakevens[0], K + sp.cost / .01, 1e-3 * K);
  const st = F.strategy(S, 'straddle', cid, { size: 20 }); assert.equal(st.payoff.breakevens.length, 2); assert.equal(st.payoff.maxGain, null); assert.ok(st.payoff.pop > .2 && st.payoff.pop < .7); assert.equal(F.optionPayoff(S, [{ und: u, cp: 'C', k: K, exp: T, q: -1 }]).maxLoss, null); const v0 = F.optionPayoff(S, st.legs).curves[0].pts, v1 = F.optionPayoff(S, st.legs, { vol: .1 }).curves[0].pts; assert.ok(v1[40].y > v0[40].y, 'long vol likes vol');
});

test('a collar over an odd number of shares is still a collar', () => { // 860,930 shares against 8,609 calls left thirty over, and the ticket said there was no limit
  const u = { t: 'eq', id: cid }, T = ex[3], ks = DV.strikes(S, cid, T), px = S.cos[cid].px, near1 = (x) => ks.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)), P = near1(px * .85), C = near1(px * 1.15), on = (n, legs) => F.optionPayoff(S, [{ und: u, cp: 'S', q: n / 1e6 }, ...legs]);
  for (const n of [860930, 1234]) { const k = Math.floor(n / 100), put = { und: u, cp: 'P', k: P, exp: T, q: k }, call = { und: u, cp: 'C', k: C, exp: T, q: -k }, r = on(n, [put, call]), even = on(k * 100, [put, call]), cov = on(n, [call]); assert.ok(r.maxGain != null && !/Unlimited/.test(r.msg), r.msg); assert.ok(r.maxGain >= even.maxGain - 1e-9 && r.maxGain < even.maxGain + (n - k * 100) / 1e6 * px * 2, `${n} shares make ${r.maxGain}, ${k * 100} make ${even.maxGain}`); assert.ok(cov.maxGain != null && cov.maxLoss < 0); }
  const naked = on(10000, [{ und: u, cp: 'C', k: C, exp: T, q: -101 }]); assert.equal(naked.maxLoss, null, 'one call too many is a naked call'); assert.match(naked.msg, /unlimited loss/); assert.equal(on(10200, [{ und: u, cp: 'C', k: C, exp: T, q: -100 }]).maxGain, null, 'two hundred shares over are two hundred shares'); assert.equal(on(10000, []).maxGain, null);
});

test('every strategy template trades', () => {
  for (const id in F.STRATEGIES) { const X = structuredClone(S), r = F.strategy(X, id, cid, { size: 20 }); assert.ok(r.ok, `${id}: ${r.msg}`); assert.ok(r.payoff.curves.length === 3 && r.legs.every((l) => Number.isInteger(l.q) && DV.strikes(X, l.und, l.exp).includes(l.k))); for (const a of r.acts) { const q = act(X, a); assert.ok(q.ok, `${id}: ${q.msg}`); } assert.deepEqual(audit(X), []); if (id !== 'conversion') assert.ok(r.payoff.maxGain === null || r.payoff.maxGain > 0, id); }
  const h = F.strategy(S, 'covered', cid, { shares: .5, own: true }); assert.equal(h.acts.length, 1); assert.equal(h.legs[0].q, -5000);
});

// ---------- portfolio and risk ----------
test('portfolio Monte Carlo reconciles and punishes leverage', () => {
  const r = F.monteCarloPortfolio(S, 'P', { n: 400, seed: 2 }); near(r.nw.p50[0], account(S, 'P').nw, 1e-6 * r.nw0); near(r.contrib.reduce((s, c) => s + c.mean, 0), r.mean - r.nw0, 1e-6 * r.nw0); near(r.contrib.reduce((s, c) => s + c.share, 0), 1, 1e-6); assert.ok(r.cvar95 >= r.var95 && r.var99 >= r.var95 && r.pMargin <= .02); assert.equal(r.contrib.length, r.contrib.filter((c) => c.label).length); assert.ok(new Set(r.contrib.map((c) => c.kind)).size >= 6);
  const X = lever(structuredClone(S)), l = F.monteCarloPortfolio(X, 'P', { n: 400, seed: 2 }); assert.ok(account(X, 'P').cash < 0); assert.ok(l.var95 > r.var95 && l.pMargin >= r.pMargin && l.pRuin >= r.pRuin); assert.ok(l.pMargin > 0, 'margin calls exist'); near(l.marginBy.at(-1).y, l.pMargin, 1e-12);
  const h = F.monteCarloPortfolio(S, 'P', { n: 400, seed: 2, scenario: 'hard' }); assert.ok(h.median < r.median);
});

test('protection sold on a doubtful name costs what the reference paper loses, whatever the premium pays for', () => {
  const X = structuredClone(S), Q = pub().filter((c) => c.h > .08 && !c.dis && c.debt.length).sort((a, b) => b.h - a.h).map((c) => ({ co: c.id, ...DV.quoteSwap(X, { kind: 'cds', side: 'sell', co: c.id, n: 5, T: 5, as: 'P' }) })).find((q) => q.ok); assert.ok(Q, 'somebody will write it');
  X.ents.P.port = { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] }; X.ents.P.cash = 200; const { co } = Q, r = act(X, { type: 'swp.open', kind: 'cds', side: 'sell', co, n: 5, T: 5 }); assert.ok(r.ok, r.msg); const B = F.simBook(X, 'P', { years: 3, n: 1000, seed: 9 }), p = B.pos.find((x) => x.kind === 'swp'), C = B.C[co];
  const lost = [], kept = []; for (let i = 0; i < B.n; i++) { const x = p.pnl[(i + 1) * B.L - 1]; if (C.dflt[i] >= 0) lost.push(X.ents.P.port.swp[0].rate * C.dflt[i] / 12 - x / 5); else kept.push(x); } assert.ok(lost.length > 20 && kept.length > 100); for (const x of lost) near(x, 1 - Q.rec, DV.cdsParts ? .03 : .12, 'paid out on a default'); assert.ok(kept.reduce((a, x) => a + x, 0) > 0, 'and earns its premium otherwise');
});

test('shocks reprice by the engine and zero is zero', () => {
  const z = R.stress(S, 'P', { shock: {}, name: 'Nothing' }); near(z.pnl, 0, 1e-6, JSON.stringify(z.pos.filter((p) => Math.abs(p.pnl) > 1e-9))); const r = R.stress(S, 'P', { shock: { mkt: -.2, cr: .4, rates: .01 } }); near(r.pos.reduce((s, p) => s + p.pnl, 0), r.pnl, 1e-9); near(r.nw1 - r.nw0, r.pnl, 1e-9); assert.ok(r.pnl < 0); const short = r.pos.find((p) => p.kind === 'eq' && p.mv0 < 0); assert.ok(short.pnl > 0, 'shorts gain in a fall'); assert.ok(r.pos.find((p) => p.kind === 'gov').pnl < 0); const cds = r.pos.find((p) => p.label.includes('protection on')); assert.ok(cds.pnl > 0);
  const V = F.remark(S, F.shockView(S, {}), S.order.slice(0, 50)); for (const id of S.order.slice(0, 50)) if (S.cos[id].status !== 'dead') near(V.cos[id].px, S.cos[id].px, 1e-9 * S.cos[id].px, id); const all = R.stressAll(S, 'P'); assert.ok(all.rows.length >= 12 && all.rows[0].pnl <= all.rows.at(-1).pnl);
  const air = pub().find((c) => c.ind === 'AIRL'), oil = pub().find((c) => c.ind === 'OILG' && c.segs.length === 1); if (air && oil) { const W = F.remark(S, F.shockView(S, { cmd: { CL: .5 } }), [air.id, oil.id], { pass: .77 }); assert.ok(W.cos[air.id].px < air.px && W.cos[oil.id].px > oil.px, 'oil finds its way through margins'); }
});

test('exposures, VaR, liquidity and correlations', () => {
  const x = R.exposures(S, 'P'), f = (i) => x.factors.find((y) => y.id === i); assert.ok(f('mkt').beta > 0 && f('mkt').beta < 2); assert.ok(f('CL').direct > 0, 'long oil futures'); near(x.nw, account(S, 'P').nw, 1e-9); near(x.byClass.reduce((s, c) => s + c.net, 0) - x.positions.filter((p) => p.kind === 'fut').reduce((s, p) => s + p.notional - p.mv, 0), x.positions.reduce((s, p) => s + p.mv, 0), 1e-6); near(x.dv01, x.factors.find((y) => y.id === 'rates').pnl, 1e-12); assert.ok(x.duration > 1 && x.duration < 9);
  const v = R.varModel(S, 'P'); assert.ok(v.param.d95 > 0 && v.param.d99 > v.param.d95 && v.param.m95 > v.param.d95 && v.hist.ok && v.hist.d99 >= v.hist.d95); assert.ok(v.hist.d95 / v.param.d95 > .4 && v.hist.d95 / v.param.d95 < 2.5, `history ${v.hist.d95} model ${v.param.d95}`); near(v.parts.reduce((s, p) => s + p.share, 0), 1, 1e-9); const mc = F.monteCarloPortfolio(S, 'P', { n: 1000, seed: 9, years: .5 }); assert.ok(mc.m1.var95 / v.param.m95 > .35 && mc.m1.var95 / v.param.m95 < 1.6, `simulated ${mc.m1.var95} parametric ${v.param.m95}`);
  const q = R.liquidity(S, 'P'); near(q.buckets.reduce((s, b) => s + b.pct, 0), 1, 1e-9); const c = R.corrMatrix(S, ['idx', 'CL', big[0].id, big[1].id], 100); assert.equal(c.m.length, 4); for (let i = 0; i < 4; i++) { assert.equal(c.m[i][i], 1); for (let j = 0; j < 4; j++) near(c.m[i][j], c.m[j][i], 1e-12); }
});

test('margin break point is where it says it is', () => {
  const X = lever(structuredClone(S)), m = R.marginBreak(X, 'P'); assert.ok(m.ok && !m.called && m.rows[0].at < 0, m.msg); const w = m.rows[0].at, bi = F.indexBeta(X).mkt, y = Math.log(1 + w), r = R.stress(X, 'P', { shock: { mkt: y / bi, cr: -1.6 * y, vix: -3 * y }, pass: 0 }); near(r.excess1, 0, .02 * r.nw0, 'excess at the break point');
});

test('hedge ideas execute and shrink what they aim at', () => {
  const H0 = R.hedgeIdeas(S, 'P'), X0 = R.exposures(S, 'P'); assert.ok(H0.ideas.length >= 2); for (const h of H0.ideas) { if (h.blocked) continue; const Y = structuredClone(S), r = act(Y, h.act); assert.ok(r.ok, `${h.title}: ${r.msg}`); assert.deepEqual(audit(Y), []); const a = X0.factors.find((f) => f.id === h.factor); if (!a || h.factor === 'vix') continue; const b = R.exposures(Y, 'P').factors.find((f) => f.id === h.factor); assert.ok(Math.abs(b.pnl) < Math.abs(a.pnl) * .85, `${h.id}: ${a.pnl} to ${b.pnl}`); }
});

test('a hedge too big for the position limits is cut to them, and the cost quoted is the cost paid', () => {
  const X = structuredClone(S); X.ents.P.cash += 3e5; for (const c of pub().sort((a, b) => b.px * b.shares - a.px * a.shares).slice(0, 14)) tradeEq(X, 'P', c.id, c.shares * .045);
  const H = R.hedgeIdeas(X, 'P'), h = H.ideas.find((i) => i.id === 'idx-opt'); assert.ok(h && !h.blocked && /position limits/.test(h.why), h?.why); assert.ok(h.act.q > 1e5 && Math.abs(h.after) > Math.abs(h.before) * .5, 'half could not be done');
  for (const i of H.ideas.filter((z) => z.act.type.startsWith('opt.'))) { const Y = structuredClone(X), r = act(Y, i.act); assert.equal(r.ok, !i.blocked, `${i.title}: ${r.msg}`); if (r.ok) near(r.cost, i.cost, 1e-6 * Math.abs(i.cost) + 1e-9, i.id); }
});

test('the player is addressed as you, and default odds are the market’s', () => {
  assert.match(R.varModel(S, 'P').msg, /^One day in twenty, you lose/); assert.ok(!R.varModel(S, 'P').msg.includes(S.ents.P.name));
  const Y = structuredClone(S), id = junk[0].co; for (const s of ['hard', 'crunch', 'stagflation']) for (const b of R.stress(Y, 'P', s).breaks) if (b.what === 'distress') { const n = b.label.match(/rise from ([\d.]+)% to ([\d.]+)%/); assert.match(b.label, /market-implied/); assert.ok(+n[2] <= 100); near(+n[1] / 100, 1 - Math.exp(-S.cos[b.who].h), 6e-4); } assert.ok(id);
});
