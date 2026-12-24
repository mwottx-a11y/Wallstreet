// The crystal ball, with its working shown. Everything here is read-only maths on a state: nothing
// mutates S, nothing draws S.rng, and nothing peeks at what a player could not know (the hidden
// cycle phase, scripted shocks, the hidden earnings gap `co.hid`). The economy is re-simulated from
// the engine's own published dynamics, so a projection and the tape share one theory of the world.
//
//   nowcast -> macro paths (expected or simulated) -> views (a cheap shocked copy of S)
//           -> company pro formas, DCF, Monte Carlo, portfolio Monte Carlo, option payoffs
import { IND, IND_IDS, CMD, CMD_IDS } from '../data/industries.js';
import { rnd, rndn, mkRng, hash, clamp, sum, ncdf, by, money, pct, spct, bps, mult as xmult, px as fpx, cents, num, fmtMY, fmtQtr, DAYS_YR, DAYS_QTR } from '../engine/util.js';
import { yld, BASE10Y, capital, equityValue, hazard, waterfall, defaultEV, repriceDebt, debtPx, debtYield, assetVol, assetBeta, congDisc, hqCost, coRev, trueEbitda, estEbitda, shadowNotch, RATINGS, RANK, annuity, swapRate, fundEV } from '../engine/valuation.js';
import { ent, isCo, controls, debtsOf, totalDebt, nameOf } from '../engine/ledger.js';
import { effCpn, quoteDebt, refreshLiquidity, minCash, TAX, fcfRun } from '../engine/company.js';
import { depLife } from '../engine/state.js';
import { account, eqReq } from '../engine/market.js';
import { PHASES, futPx } from '../engine/macro.js';
import { H } from '../engine/hooks.js';
import * as DV from '../engine/derivs.js';

const bad = (msg) => ({ ok: false, msg });
const fin = (x, d = 0) => (Number.isFinite(x) ? x : d);
const numIn = (x, d, lo, hi) => (x === undefined || x === null || x === '' ? d : Number.isFinite(+x) ? clamp(+x, lo, hi) : null); // hostile-input gate: null means reject
export const PCTS = [5, 10, 25, 50, 75, 90, 95];
const yearOf = (S, day) => +S.start.slice(0, 4) + Math.floor(day / DAYS_YR);
const quant = (a, p) => { const i = p * (a.length - 1), k = Math.floor(i); return a[k] + (a[Math.min(k + 1, a.length - 1)] - a[k]) * (i - k); }; // a sorted ascending
const fanOf = () => { const f = { t: [], labels: [], mean: [] }; for (const p of PCTS) f['p' + p] = []; return f; };
function fanPush(f, t, label, vals) { // vals: Float64Array, consumed (sorted in place)
  let s = 0; for (let i = 0; i < vals.length; i++) s += vals[i];
  vals.sort(); f.t.push(t); f.labels.push(label); f.mean.push(s / vals.length); for (const p of PCTS) f['p' + p].push(quant(vals, p / 100));
}
export function histogram(vals, bins = 24, lo = null, hi = null) { // outer bins collect the tails
  const a = Float64Array.from(vals).sort(), x0 = lo ?? quant(a, .005), x1 = Math.max(hi ?? quant(a, .995), x0 + 1e-9), w = (x1 - x0) / bins, out = [];
  for (let i = 0; i < bins; i++) out.push({ x0: x0 + i * w, x1: x0 + (i + 1) * w, x: x0 + (i + .5) * w, n: 0, y: 0 });
  for (const v of a) out[clamp(Math.floor((v - x0) / w), 0, bins - 1)].n++;
  for (const b of out) b.y = b.n / a.length;
  return out;
}

// ---------- where are we in the cycle? ----------
// S.mac.phase is hidden from players, so analytics must infer it. This is a Hamilton filter: the
// engine's regime model (growth, credit and volatility each pulled toward a phase-specific norm)
// run backwards over the published history. Growth statistics arrive six weeks late, as in life;
// credit and volatility are live but noisy. Expansion and late cycle look much alike until too late.
const PH = ['exp', 'late', 'rec', 'recov'], PARR = (k) => PH.map((p) => PHASES[p][k]);
const pG = PARR('gdp'), pC = PARR('cr'), pM = PARR('mkt'), pV = [15.5, 18.5, 25, 15.5].map(Math.log);
export const PHASE_NAMES = PH.map((p) => PHASES[p].name);
// Annual exit intensity of each regime given observables: inverted curves end late cycles.
// Young regimes rarely end; without a known age (null) an age-averaged rate is used.
const exitRate = (k, inv, gap, age = null) => (k === 0 ? (age == null ? .205 : age < 1.2 ? .036 : .238) * (1 + (age != null && age < 1.2 ? 0 : Math.max(0, gap) * 25)) : k === 1 ? clamp(1.1 - inv * 60, .4, 3) / 1.5 : k === 2 ? (age == null ? 1.05 : age < .45 ? .118 : 1.76) : age == null ? .66 : age < .5 ? .077 : .92);
export const nowcast = (S) => regimeFilter(S).b;
function regimeFilter(S) {
  const h = S.hist, m = S.mac, n = h.d.length, from = Math.max(1, n - 156), LAG = 6, slope = (i) => h.y10[i] - h.short[i]; let lead = -1, since = 0;
  const cr0 = n ? Math.log(Math.max(h.cr[Math.min(from, n - 1)], .1)) : m.crL, vx0 = Math.log(n ? h.vix[Math.min(from, n - 1)] : m.vix);
  let b = [.52, .16, .11, .21].map((w, k) => w * Math.exp(-.5 * ((cr0 - pC[k] + .6 * pM[k]) / .42) ** 2 - .5 * ((vx0 - pV[k]) / .34) ** 2));
  if (n < 13) b = b.map((x, k) => x * Math.exp(-.5 * ((m.gap - [.006, .012, -.02, -.03][k]) / .016) ** 2)); // no track record yet: lean on slack
  const norm = () => { const t = b.reduce((a, x) => a + x, 0) || 1; b = b.map((x) => x / t); }; norm();
  for (let i = from; i < n; i++) {
    const inv = slope(i), out = b.map((p, k) => p * Math.min(.5, exitRate(k, inv, m.gap) / 52)); b = b.map((p, k) => p - out[k] + out[(k + 3) % 4]);
    const dc = Math.log(h.cr[i] / h.cr[i - 1]), dv = Math.log(h.vix[i] / h.vix[i - 1]), lc = Math.log(h.cr[i - 1]), lv = Math.log(h.vix[i - 1]), dg = h.gdp[i] - h.gdp[i - 1];
    b = b.map((p, k) => { let e = ((dc - 1.8 / 52 * (pC[k] - .6 * pM[k] - lc)) / .075) ** 2 + ((dv - 4 / 52 * (pV[k] - lv)) / .17) ** 2; if (i < n - LAG) e += ((dg - .07 * (pG[k] - h.gdp[i - 1])) / .0019) ** 2; return p * Math.exp(-.5 * e) + 1e-9; }); norm();
    const top = b.indexOf(Math.max(...b)); if (top !== lead) { lead = top; since = i; }
  }
  if (lead < 0) lead = b.indexOf(Math.max(...b));
  return { b, lead, age: n > since ? (n - since) / 52 + .1 : .5 }; // b: probabilities of [expansion, late cycle, recession, recovery]; age: years the likeliest has led
}
export function recession(S) {
  const b = nowcast(S), m = S.mac, inv = yld(S, 10) - m.short, run = (yrs) => { let q = [...b], hit = b[2]; for (let i = 0; i < yrs * 52; i++) { const o = q.map((p, k) => p * exitRate(k, inv * Math.exp(-i / 80), m.gap) / 52); hit += (1 - hit) * (o[1] / Math.max(1 - q[2], 1e-6)); q = q.map((p, k) => p - o[k] + o[(k + 3) % 4]); } return clamp(hit, 0, 1); };
  const p12 = run(1), word = b[2] > .6 ? 'in recession, by the look of it' : p12 > .5 ? 'more likely than not within a year' : p12 > .25 ? 'a live risk' : 'not the base case';
  const sig1 = (x, lo, hi) => clamp((x - lo) / (hi - lo) * 2 - 1, -1, 1);
  return { ok: true, now: b[2], p12, p24: run(2), phases: PH.map((id, k) => ({ id, label: PHASE_NAMES[k], p: b[k] })), msg: `Model says recession is ${word}: ${pct(p12, 0)} over twelve months.`,
    drivers: [ // signal: -1 benign, +1 alarming
      { id: 'curve', label: '10-year less policy rate', value: inv, fmt: 'bps', signal: -sig1(inv, -.01, .02) },
      { id: 'credit', label: 'Credit spread multiple', value: m.cr, fmt: 'x', signal: sig1(m.cr, .7, 2.2) },
      { id: 'growth', label: 'Growth, last print', value: S.hist.gdp.at(-7) ?? m.gdp, fmt: 'pct', signal: -sig1(S.hist.gdp.at(-7) ?? m.gdp, -.02, .035) },
      { id: 'slack', label: 'Output gap', value: m.gap, fmt: 'pct', signal: sig1(m.gap, -.01, .03) },
      { id: 'vol', label: 'Volatility index', value: m.vix, fmt: 'num', signal: sig1(m.vix, 12, 34) },
    ] };
}

// ---------- scenarios ----------
// Each driver is [size, years to ramp, years held, fade half-life], a deviation from the consensus
// path. gdp and infl are annual rates; rates is a parallel curve shift, curve a long-end-only one;
// cr and mkt are log moves in the credit multiplier and in equity risk appetite; cmd log price moves
// by commodity, group or '*'; ind log EV-multiple moves by industry or sector (indg/indm: growth and
// relative margin). `force` pins the cycle: [[year, phase, years locked]]. Everything else (slack,
// inflation, the central bank) then responds through the engine's own rules.
export const SCENARIOS_F = {
  consensus: { name: 'Consensus', tone: 0, blurb: 'What the panel of economists expects, which is roughly what happened last time, but smoother.' },
  soft: { name: 'Soft landing', tone: 1, blurb: 'Growth cools, inflation obliges, and the central bank writes a paper about how it was done.', force: [[0, 'exp', 3]], gdp: [-.005, .5, 1, 1], infl: [-.004, .5, 2, 1], rates: [-.005, 1, 1, 1], cr: [-.15, .5, 1.5, 1], mkt: [.05, .75, 1, 1] },
  hard: { name: 'Hard recession', tone: -1, blurb: 'The cycle ends the way cycles do: all at once, and then in the minutes of a credit committee.', force: [[.25, 'rec', 1.1]], gdp: [-.022, .25, .75, .4], cr: [.35, .25, .75, .5], mkt: [-.18, .25, .6, .75], cmd: { CL: [-.25, .5, .5, .6], HG: [-.18, .5, .5, .6] } },
  stagflation: { name: 'Stagflation', tone: -1, blurb: 'Prices rise, output does not. Both halves of the dual mandate file for separate representation.', gdp: [-.028, .5, 1.5, 1], infl: [.035, .75, 1.5, 1.2], cr: [.3, .5, 1.5, 1], mkt: [-.20, .5, 1.5, 1], cmd: { Energy: [.40, .4, 1.5, 1], Grains: [.25, .5, 1, 1], GC: [.25, .5, 2, 2] } },
  crunch: { name: 'Credit crunch', tone: -1, blurb: 'Nobody has defaulted yet. Nobody will lend to anyone who might. The new-issue calendar is a blank page.', gdp: [-.015, .4, .6, .5], cr: [.85, .15, .75, .5], mkt: [-.14, .2, .6, .75], rates: [-.004, .5, .5, 1], ind: { Financials: [-.18, .2, .75, .75] } },
  oil: { name: 'Oil spike', tone: -1, blurb: 'A strait closes, a pipeline sneezes, and every airline treasurer discovers hedging.', gdp: [-.010, .5, .5, .5], infl: [.012, .4, .6, .7], cr: [.10, .3, .5, .5], mkt: [-.07, .2, .5, .7], cmd: { CL: [.60, .15, .6, .6], NG: [.35, .2, .5, .5] } },
  disinflation: { name: 'Disinflation boom', tone: 1, blurb: 'Productivity turns up unannounced. Growth without inflation, and everybody claims authorship.', force: [[0, 'exp', 4]], gdp: [.010, .5, 2, 1], infl: [-.009, .75, 2, 1], rates: [-.012, 1, 2, 2], cr: [-.30, .5, 2, 1], mkt: [.14, 1, 2, 1], ind: { Technology: [.12, 1, 1, 1] } },
  rateshock: { name: 'Rate shock, +200 bp', tone: -1, blurb: 'The whole curve moves two points higher and stays there. Duration is discovered to be a risk.', rates: [.020, .25, 2, 2], gdp: [-.008, .75, 1, 1], cr: [.22, .3, 1, 1], mkt: [-.10, .25, 1, 1], ind: { REIT: [-.08, .3, 1, 1], BLDG: [-.08, .3, 1, 1] } },
  techbust: { name: 'Tech bust', tone: -1, blurb: 'The market asks to see the earnings. Platforms, chips and software reprice; utilities feel understood.', gdp: [-.010, .5, .75, .5], cr: [.15, .3, .75, .6], mkt: [-.10, .3, .75, .75], ind: { Technology: [-.50, .4, 1, 1.2], BIOT: [-.35, .4, 1, 1], MDIA: [-.15, .4, 1, 1], Staples: [.05, .4, 1, 1] }, indg: { Technology: [-.05, .5, 1, .8] } },
  cmdbust: { name: 'Commodity collapse', tone: 0, blurb: 'Too much of everything. Drillers and miners meet their lenders; airlines meet their targets.', infl: [-.010, .5, 1, 1], gdp: [.002, .5, 1, 1], cr: [.12, .3, .75, .6], cmd: { Energy: [-.65, .4, 1, 1], Metals: [-.35, .4, 1, 1], Grains: [-.30, .4, 1, 1], Softs: [-.30, .4, 1, 1], LB: [-.35, .4, 1, 1], GC: [-.05, .4, 1, 1] } },
  seventies: { name: 'Back to the 1970s', tone: -1, blurb: 'Inflation arrives, unpacks, and is measured for curtains. Real assets, short duration, wide lapels.', gdp: [-.012, 1, 3, 2], infl: [.060, 1.5, 3, 2], curve: [.012, 1, 3, 2], cr: [.18, 1, 2, 2], mkt: [-.18, 1, 3, 2], cmd: { '*': [.40, 1.5, 3, 2], GC: [.70, 2, 3, 3], CL: [.75, 1, 3, 2] } },
  meltup: { name: 'Melt-up', tone: 1, blurb: 'Fear of missing out becomes an asset class. Spreads vanish, multiples stretch, and prospectuses get shorter.', force: [[0, 'exp', 2]], gdp: [.008, .5, 1, .5], cr: [-.45, .5, 1.25, .5], mkt: [.30, 1, .75, .5], ind: { Technology: [.25, 1, .5, .5] } },
  airpocket: { name: 'Air pocket', tone: -1, blurb: 'Down a fifth before lunch for reasons that will be agreed later. The economy barely notices; the margin desk does.', cr: [.30, .05, .15, .4], mkt: [-.22, .02, .1, .6], vix: [.95, .02, .05, .15] },
  higher: { name: 'Higher for longer', tone: -1, blurb: 'Inflation settles a point above target and so does everyone’s coupon. Refinancing is a verb with a sigh in it.', infl: [.010, .5, 3, 2], rates: [.010, .75, 3, 2], cr: [.08, .5, 2, 2], mkt: [-.05, .5, 2, 2] },
};
for (const k in SCENARIOS_F) SCENARIOS_F[k].id = k;
const shape = (d, t) => { const [z, r, h, f] = d; return z * (t < r ? t / r : t <= r + h ? 1 : 2 ** (-(t - r - h) / f)); };
const DRV = ['gdp', 'infl', 'rates', 'curve', 'cr', 'mkt', 'vix'], LIM = { gdp: .15, infl: .15, rates: .1, curve: .05, cr: 1.6, mkt: 1, vix: 1.6 };
const okDrv = (d) => Array.isArray(d) && d.length === 4 && d.every((x) => Number.isFinite(x)) && d[1] >= 0 && d[2] >= 0 && d[3] > 0;
// Accepts a scenario id, a full scenario object, or slider values {gdp, infl, rates, cr, mkt, cmd:{CL:..}, ind:{..}}
// where rates and rates-like sliders are in fractions (.02 = 200bp), cr is a multiple (1.5 = half as wide again),
// and mkt/cmd/ind are percentage moves (-.3 = down 30%). Sliders ramp over two quarters and hold for the horizon.
export function resolveScenario(x) {
  if (x == null || x === '') return SCENARIOS_F.consensus;
  if (typeof x === 'string') return SCENARIOS_F[x] || null;
  if (typeof x !== 'object') return null;
  if (x.name && x.blurb) return x;
  const R = x.ramp > 0 ? Math.min(+x.ramp, 5) : .5, hold = 30, out = { id: 'custom', name: x.label || 'Custom', tone: 0, blurb: 'Your own assumptions, for which nobody else can be blamed.', sliders: x }, ln = (v) => Math.log(1 + clamp(v, -.9, 4));
  for (const k of DRV) if (x[k] != null) { const v = +x[k]; if (!Number.isFinite(v)) return null; const z = k === 'mkt' ? ln(v) : k === 'cr' || k === 'vix' ? Math.log(clamp(v, .3, 6)) : v; if (z) out[k] = [clamp(z, -LIM[k], LIM[k]), R, hold, 1]; }
  for (const k of ['cmd', 'ind']) if (x[k]) { out[k] = {}; for (const c in x[k]) { const v = +x[k][c]; if (!Number.isFinite(v)) return null; if (v) out[k][c] = [ln(v), R, hold, 1]; } }
  return out;
}
const pickFor = (m, id, grp) => (m ? m[id] || m[grp] || m['*'] || null : null);
export const scenarioList = () => Object.values(SCENARIOS_F).map((s) => ({ id: s.id, name: s.name, blurb: s.blurb, tone: s.tone }));

function normals(R, Z) { // Box-Muller, keeping both draws of each pair
  for (let q = 0; q < Z.length; q += 2) { const r = Math.sqrt(-2 * Math.log(Math.max(rnd(R), 1e-7))), a = 6.283185307179586 * rnd(R); Z[q] = r * Math.cos(a); if (q + 1 < Z.length) Z[q + 1] = r * Math.sin(a); }
}

// ---------- the macro simulator ----------
// Re-runs the engine's macro.js at a coarser step with exact mean-reversion coefficients. det: one
// path of expected values (regime probabilities instead of a regime). Otherwise n antithetic paths.
// Layout: every series is a flat Float64Array indexed path * (steps + 1) + step.
export function simMacro(S, { years = 3, n = 1, per = 12, scenario = null, seed = 1, cmds = CMD_IDS, inds = IND_IDS, det = false } = {}) {
  const sc = resolveScenario(scenario) || SCENARIOS_F.consensus, T = Math.max(1, Math.round(years * per)), L = T + 1, N = n * L, dt = 1 / per, w = 52 / per, d = DAYS_YR / per, m0 = S.mac, R = mkRng(seed);
  const cs = cmds.includes('CL') ? cmds : ['CL', ...cmds], A = () => new Float64Array(N), v = { gdp: A(), gap: A(), infl: A(), short: A(), lvl: A(), mkt: A(), vix: A(), crL: A(), cum: A(), rec: A() };
  const M = { n, T, L, per, dt, years: T / per, scenario: sc, v, cmd: {}, ind: {}, neutral: new Float64Array(L), tp: m0.tp, seas: {} };
  for (const c of cs) M.cmd[c] = A(); for (const i of inds) M.ind[i] = { lvl: A(), g: A(), m: A() };
  // scenario overlays, sampled once
  const ser = (dv) => { const a = new Float64Array(L); if (okDrv(dv)) for (let t = 0; t < L; t++) a[t] = shape(dv, t * dt); return a; };
  const O = {}; for (const k of DRV) O[k] = ser(sc[k]);
  if (!sc.vix) for (let t = 0; t < L; t++) O.vix[t] = clamp(-1.7 * O.mkt[t] + .35 * O.cr[t], -.45, 1.3);
  const oc = cs.map((c) => ser(pickFor(sc.cmd, c, CMD[c].grp))), oi = inds.map((i) => ['ind', 'indg', 'indm'].map((k) => ser(pickFor(sc[k], i, IND[i].sec))));
  for (let t = 0; t < L; t++) M.neutral[t] = m0.neutral + O.rates[t];
  const force = (sc.force || []).map(([t, p, y]) => ({ t0: Math.round(t / dt), t1: Math.round((t + (y || 0)) / dt), k: PH.indexOf(p) })), pinned = (t) => force.find((f) => t >= f.t0 && t < f.t1);
  // exact one-step coefficients
  const ou = (k, s) => [Math.exp(-k * dt), s * Math.sqrt((1 - Math.exp(-2 * k * dt)) / (2 * k))], ar = (a, s) => [a ** w, s * Math.sqrt((1 - a ** (2 * w)) / (1 - a * a))];
  const [aM, sM] = ou(1.6, .115), [aV, sV] = ou(4, .85), [aC, sC] = ou(1.8, .38), [aL, sL] = ou(.9, .0085), [aG, sG] = ar(.93, .0016), [aP, sP] = ar(.97, .0007), [aI, sI] = ou(.7, .10), [aIg, sIg] = ou(.55, .022), [aIm, sIm] = ou(.5, .055), aS = Math.exp(-1.4 * dt);
  const cp = cs.map((c) => { const C = CMD[c], [a, s] = ou(C.k, C.vol); return { a, s, dem: C.dem * 3.2, sg: Math.sign(C.dem) * .37, pj: 1 - Math.exp(-.0011 * C.vol / .3 * d), v: C.vol, x0: S.cmd[c].x }; });
  const nz = 6 + cs.length + inds.length * 3, nu = 3 + cs.length * 2, Z = new Float64Array(T * nz), U = new Float64Array(T * nu), { b: b0, lead, age } = regimeFilter(S), x = new Float64Array(cs.length), sh = new Float64Array(cs.length), il = new Float64Array(inds.length), ig = new Float64Array(inds.length), im = new Float64Array(inds.length), idd = inds.map((i) => S.ind[i]);
  for (let i = 0; i < n; i++) {
    const odd = i & 1, o = i * L; let sg = odd ? -1 : 1;
    if (!det && !odd) { normals(R, Z); for (let q = 0; q < U.length; q++) U[q] = rnd(R); }
    if (det) sg = 0;
    let u0 = det ? 0 : rnd(R), k = 0, b = det ? [...b0] : null; if (!det) while (k < 3 && (u0 -= b0[k]) > 0) k++; let ag = k === lead ? age : .6;
    let gdp = m0.gdp, gap = m0.gap, infl = m0.infl, short = m0.short, lvl = m0.lvlShock, mk = m0.mkt, lv = Math.log(m0.vix), cr = m0.crL, cum = 0;
    for (let c = 0; c < cs.length; c++) { x[c] = cp[c].x0; sh[c] = 0; } for (let j = 0; j < inds.length; j++) { il[j] = idd[j].lvl; ig[j] = idd[j].g; im[j] = idd[j].m; }
    for (let t = 0; ; t++) {
      const f = pinned(t); if (f) { if (det) b = PH.map((_, j) => +(j === f.k)); else if (k !== f.k) { k = f.k; ag = 0; } }
      const p = o + t, gO = gdp + O.gdp[t], iO = infl + O.infl[t];
      v.gdp[p] = gO; v.gap[p] = gap; v.infl[p] = iO; v.short[p] = Math.max(.0005, short + O.rates[t]); v.lvl[p] = lvl + O.curve[t]; v.mkt[p] = clamp(mk + O.mkt[t], -1.2, .6); v.vix[p] = clamp(Math.exp(lv + O.vix[t]), 9, 92); v.crL[p] = clamp(cr + O.cr[t], -.6, 2); v.cum[p] = cum; v.rec[p] = det ? b[2] : +(k === 2);
      for (let c = 0; c < cs.length; c++) M.cmd[cs[c]][p] = clamp(x[c] + oc[c][t], -2.2, 2.2);
      for (let j = 0; j < inds.length; j++) { const D = M.ind[inds[j]]; D.lvl[p] = clamp(il[j] + oi[j][0][t], -.9, .9); D.g[p] = ig[j] + oi[j][1][t]; D.m[p] = im[j] + oi[j][2][t]; }
      if (t === T) break;
      const zi = t * nz, ui = t * nu, z = sg * Z[zi], uu = (q) => (odd ? 1 - U[ui + q] : U[ui + q]);
      const Pg = det ? b[0] * pG[0] + b[1] * pG[1] + b[2] * pG[2] + b[3] * pG[3] : pG[k], Pc = det ? b[0] * pC[0] + b[1] * pC[1] + b[2] * pC[2] + b[3] * pC[3] : pC[k], Pm = det ? b[0] * pM[0] + b[1] * pM[1] + b[2] * pM[2] + b[3] * pM[3] : pM[k], Pv = det ? b[0] * pV[0] + b[1] * pV[1] + b[2] * pV[2] + b[3] * pV[3] : pV[k];
      const vf = Math.exp(lv) / 17, sv = Math.sqrt(vf), pj = 1 - Math.exp(-.0022 * vf * d), hit = det ? -pj * .0375 * sv : uu(0) < pj ? -(.02 + .035 * uu(1)) * sv : 0;
      const mk0 = mk; mk = clamp(Pm + (mk - Pm) * aM + sM * vf * z + hit, -1, .55);
      lv = clamp(Pv + (lv - Pv) * aV + sV * (-.72 * z + .69 * sg * Z[zi + 1]) - hit * 5.5, 2.2, 4.52);
      const ct = Pc - .3 * (mk0 + mk); cr = clamp(ct + (cr - ct) * aC + sC * (-.6 * z + .8 * sg * Z[zi + 2]) - hit * 1.6, -.6, 1.9);
      lvl = clamp(lvl * aL + sL * (sg * Z[zi + 3] + .15 * z), -.02, .025);
      const g1 = Pg + (gdp - Pg) * aG + sG * sg * Z[zi + 4]; gap = clamp(gap + ((gO + g1 + O.gdp[t + 1]) / 2 - .019 - .35 * gap) * dt, -.075, .045); gdp = g1;
      const it = .021 + .30 * gap + .009 * clamp(x[0] + oc[0][t], -1, 1.5); infl = clamp(it + (infl - it) * aP + sP * sg * Z[zi + 5], -.02, .14);
      const tg = Math.max(0, m0.neutral + 1.5 * (iO - .02) + .9 * gap - (det ? b[2] : +(k === 2)) * .012 - (mk < -.35 ? .006 : 0)), gp = tg - short; short = Math.max(.0005, short + (Math.abs(gp) < .003 ? 0 : clamp(gp * .3, -.006, .0045)) * d / 32);
      cum += iO * .7 * dt;
      for (let c = 0; c < cs.length; c++) { const C = cp[c]; if (!det && uu(3 + c * 2) < C.pj) { const u = uu(4 + c * 2), j = (u < .62 ? .25 + .5 * u / .62 : -.25 - .5 * (u - .62) / .38) * C.v; x[c] += j * .5; sh[c] += j; } const tgt = C.dem * gap + sh[c]; x[c] = clamp(tgt + (x[c] - tgt) * C.a + C.s * (.93 * sg * Z[zi + 6 + c] + C.sg * z), -2.2, 2.2); sh[c] *= aS; }
      const q0 = zi + 6 + cs.length; for (let j = 0; j < inds.length; j++) { il[j] = clamp(il[j] * aI + sI * sv * sg * Z[q0 + j * 3], -.6, .6); ig[j] = ig[j] * aIg + sIg * sg * Z[q0 + j * 3 + 1]; im[j] = im[j] * aIm + sIm * sg * Z[q0 + j * 3 + 2]; }
      ag += dt; if (!pinned(t + 1)) {
        const inv = m0.neutral - short + (short - m0.neutral) * E10 + (m0.tp + lvl) * TP10;
        if (det) { const out = b.map((p1, j) => p1 * (1 - Math.exp(-exitRate(j, inv, gap, j === lead && t * dt < 1 ? age + t * dt : null) * dt))); b = b.map((p1, j) => p1 - out[j] + out[(j + 3) % 4]); }
        else if (uu(2) < 1 - Math.exp(-exitRate(k, inv, gap, ag) * dt)) { k = (k + 1) % 4; ag = 0; }
      }
    }
  }
  return M;
}
const E10 = (1 - Math.exp(-4.5)) / 4.5, TP10 = 1 - Math.exp(-2); // yld(S, 10) in closed form, for the inner loops

// Quarterly table of the expected path, plus the consensus for comparison.
export function macroPath(S, scenarioId, years = 3) {
  const sc = resolveScenario(scenarioId), Y = numIn(years, 3, .25, 30); if (!sc || Y == null) return bad('No such scenario.');
  const M = simMacro(S, { years: Y, per: 52, scenario: sc, det: true }), rows = [], b = M.v;
  for (let q = 0; q * 13 <= M.T; q++) {
    const t = q * 13, V = viewAt(S, M, t), cmd = {}, cmdPx = {}, ind = {}; for (const c of CMD_IDS) { cmd[c] = M.cmd[c][t]; cmdPx[c] = V.cmd[c].px; } for (const i of IND_IDS) ind[i] = M.ind[i].lvl[t];
    rows.push({ q, t: q / 4, d: V.day, label: q ? fmtQtr(S, V.day) : 'Now', gdp: b.gdp[t], gap: b.gap[t], infl: b.infl[t], unemp: clamp(.043 - .45 * b.gap[t], .025, .14), short: b.short[t], y2: yld(V, 2), y10: yld(V, 10), cr: V.mac.cr, mkt: b.mkt[t], vix: b.vix[t], rec: b.rec[t], cmd, cmdPx, ind });
  }
  return { ok: true, scenario: { id: sc.id, name: sc.name, blurb: sc.blurb, tone: sc.tone }, years: Y, rows };
}

// ---------- views: a cheap shocked copy of the world ----------
// A view shares everything with S except the macro state, industry and commodity levels, Treasury
// prices, and whichever companies and debts are re-marked inside it. The valuation functions cannot
// tell the difference, which is the point: the shock is priced by the same code as the tape.
export function viewAt(S, M, t, i = 0) {
  const p = i * M.L + t, v = M.v, V = { ...S, day: S.day + Math.round(t * M.dt * DAYS_YR), cos: { ...S.cos }, debts: { ...S.debts }, ind: {}, cmd: {}, govs: {} };
  V.mac = { ...S.mac, phase: null, gdp: v.gdp[p], gap: v.gap[p], infl: v.infl[p], short: v.short[p], neutral: M.neutral[t], lvlShock: v.lvl[p], mkt: v.mkt[p], vix: v.vix[p], crL: v.crL[p], cr: Math.exp(v.crL[p]) };
  for (const k in S.ind) V.ind[k] = M.ind[k] ? { ...S.ind[k], lvl: M.ind[k].lvl[p], g: M.ind[k].g[p], m: M.ind[k].m[p] } : S.ind[k];
  for (const c in S.cmd) { const q = S.cmd[c], x = M.cmd[c] ? M.cmd[c][p] : q.x; V.cmd[c] = cmdAt(q, c, x, q.trend * Math.exp(v.cum[p]), V.day); }
  markGovs(S, V); return V;
}
const cmdAt = (q, c, x, trend, day) => { const C = CMD[c], seas = C.seas ? C.seas * Math.cos(2 * Math.PI * ((day % DAYS_YR) - C.pk) / DAYS_YR) : 0; return { ...q, x, trend, seas, px: C.px * trend * Math.exp(x + seas) }; };
function markGovs(S, V) { for (const id in S.govs) { const g = S.govs[id], T = Math.max((g.mat - V.day) / DAYS_YR, .001), y = yld(V, T); V.govs[id] = { ...g, y, px: g.cpn * (1 - Math.exp(-y * T)) / Math.max(y, 1e-6) + Math.exp(-y * T) }; } }
// Instantaneous shock: {mkt, cr, vix, cmd:{}, ind:{}} are log moves, rates a parallel curve shift, curve a long-end shift, gap/infl additive.
export function shockView(S, x = {}) {
  const m = S.mac, V = { ...S, cos: { ...S.cos }, debts: { ...S.debts }, ind: { ...S.ind }, cmd: { ...S.cmd }, govs: {} }, r = x.rates || 0, crL = clamp(m.crL + (x.cr || 0), -1.2, 2.4);
  V.mac = { ...m, phase: null, mkt: clamp(m.mkt + (x.mkt || 0), -1.6, .9), vix: clamp(m.vix * Math.exp(x.vix ?? 0), 9, 92), crL, cr: Math.exp(crL), short: Math.max(.0005, m.short + r), neutral: m.neutral + r, lvlShock: m.lvlShock + (x.curve || 0), gap: m.gap + (x.gap || 0), infl: m.infl + (x.infl || 0), gdp: m.gdp + (x.gdp || 0) };
  for (const i in x.ind || {}) if (S.ind[i]) V.ind[i] = { ...S.ind[i], lvl: S.ind[i].lvl + x.ind[i], m: S.ind[i].m + (x.indm?.[i] || 0) };
  for (const c in x.cmd || {}) if (S.cmd[c]) V.cmd[c] = cmdAt(S.cmd[c], c, S.cmd[c].x + x.cmd[c], S.cmd[c].trend, S.day);
  markGovs(S, V); return V;
}
// The engine's margin and growth equations (company.js opsWeekly) without the noise.
export function mgnTarget(V, co, s, mg = co.mg) {
  const I = IND[s.ind], x = V.ind[s.ind]; let cmd = 0; for (const c in I.cmd) { const dx = V.cmd[c].x; cmd += I.cmd[c] * (I.cmd[c] > 0 ? clamp(dx, -1.1, 1.3) : clamp(dx, -.9, 1.4)); }
  return I.mgn * (.72 + .56 * s.q) * (1 + I.cyc * V.mac.gap * 5.5 + x.m * .6 + co.ceo.skill * .05) + cmd + mg.cost * I.mgn * .20 + (mg.rnd - 1) * -.02 - (co.status === 'ch11' ? I.mgn * .12 : 0);
}
export function segGrowth(V, co, s, mg = co.mg) {
  const I = IND[s.ind], cx = mg.capex - 1; return I.g * .85 + clamp(V.mac.infl, -.02, .1) * .7 + I.cyc * (V.mac.gdp - .021) * 1.6 + V.ind[s.ind].g + s.g + cx * (cx > 0 ? .030 : .055) + co.ceo.grow * .012 - mg.cost * .018 - (co.status === 'ch11' ? .09 : 0);
}
// Model marks for one company inside view V: replaces it (and its debts) with re-marked clones.
function modelMark(S, V, id, pass) {
  const co = S.cos[id], c = { ...co }; V.cos[id] = c; if (co.status === 'dead') return null;
  if (pass) c.segs = co.segs.map((s) => ({ ...s, mgn: clamp(s.mgn + pass * (mgnTarget(V, co, s) - mgnTarget(S, co, s)), -.5, .82) }));
  for (const i of co.debt) if (S.debts[i]) V.debts[i] = { ...S.debts[i] };
  const k = capital(V, c); c.ev = k.EV; c.v = k.V;
  let E; if (co.status === 'ch11') { const wf = waterfall(V, c, { ev: k.EV * .95, cash: c.cash, admin: k.EV * .05 }); E = Math.max(wf.eq * .8, equityValue(k.V, k.D * 1.08, k.vol) * .16); } else { c.h = hazard(V, k.V, k.D, k.vol, c.liq); E = Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015); }
  repriceDebt(V, c, k); c.px = Math.max(.01, E / c.shares * Math.exp(c.flow)); return c;
}
// Re-mark `ids` (and anything they hold) in V. Prices move by the ratio of model to model, so today's
// tape (order flow, stale marks, deal premia) is preserved and a zero shock is exactly zero. `pass` is
// the share of the eventual margin effect of a macro or commodity shock that is already recognised.
export function remark(S, V, ids, { pass = 0, base = null } = {}) {
  const seen = new Set(), order = [], add = (id) => { const c = S.cos[id]; if (!c || c.status === 'dead' || seen.has(id)) return; seen.add(id); for (const k in c.port.eq) add(k); for (const k in c.port.debt) if (S.debts[k]) add(S.debts[k].co); order.push(id); };
  for (const id of ids) add(id); base ||= {};
  for (const id of order) {
    if (!base[id]) { const B = { ...S, cos: { ...S.cos }, debts: { ...S.debts } }, c = modelMark(S, B, id, 0); base[id] = { px: c.px, d: Object.fromEntries(c.debt.map((i) => [i, B.debts[i]?.px])) }; }
    const c = modelMark(S, V, id, pass), co = S.cos[id], damp = co.deal ? .4 : 1; // a pending bid anchors the target
    c.px = Math.max(.01, co.px * (c.px / base[id].px) ** damp); c.p0 = co.px;
    for (const i of c.debt) { const D = V.debts[i]; if (D) { D.px = clamp(S.debts[i].px * D.px / Math.max(base[id].d[i], 1e-6), .003, 8); D.ytm = debtYield(V, D); } }
  }
  return V;
}

// ---------- company pro formas ----------
// What the forecaster may assume about current earning power: management accounts if the player runs
// the company, bought research if fresh, otherwise what the Street believes. Never the hidden truth.
export function basis(S, co) {
  if (controls(S, 'P', co.id)) return { k: 1, src: 'management accounts' };
  const r = S.flags.research?.[co.id], raw = sum(co.segs, (s) => s.rev * s.mgn);
  if (r && Number.isFinite(r.est) && S.day - (r.d ?? 0) < 130 && Math.abs(raw) > 1e-6) return { k: clamp((r.est + coRev(co) * hqCost(co)) / raw, -2, 3), src: 'your own research', err: r.err };
  return { k: 2 - Math.exp(co.hid), src: 'Street estimates' };
}
const POL = { capex: [0, 3], cost: [0, 1], rnd: [0, 3], pay: [0, 1.5], bb: [0, 1], lev: [0, 15] };
const OVR = { growth: [-.5, .5], margin: [-.6, .6], multiple: [.5, 80], multipleX: [-.9, 4], refi: [-.05, .2], sent: [-1, 1] };
const clean = (o, spec) => { const r = {}; for (const k in spec) if (o?.[k] != null && o[k] !== '') { const v = numIn(o[k], 0, ...spec[k]); if (v == null) return null; r[k] = v; } return r; };

// opts: { years, scenario, policy:{capex,cost,rnd,pay,bb,lev,relever:false}, overrides:{growth (pts/yr), margin (pts, phased over a year),
//   multiple (absolute EV/EBITDA) | multipleX (fractional change), refi (extra coupon on refinancings)},
//   deal:{ debt:[{amt,kind,rank,T,fix,cpn,name}], repay:[debtIds], cash (net cash in or out), shares (issued), synergies (run-rate EBITDA), phase (years), fees, acquire: coId } }
// Mirrors closeQuarter() and financing() in company.js line by line, with chance replaced by expectation.
export function projectCompany(S, coId, opts = {}) {
  const co = S.cos[coId]; if (!co) return bad('No such company.'); if (co.status === 'dead') return bad(`${co.name} no longer exists, which limits the upside.`);
  opts ||= {}; const Y = numIn(opts.years, 5, .25, 12), sc = resolveScenario(opts.scenario), pol = clean(opts.policy, POL), ov = clean(opts.overrides, OVR);
  if (Y == null) return bad('Over how many years?'); if (!sc) return bad('No such scenario.'); if (!pol || !ov) return bad('Those assumptions are not numbers.');
  const M = opts.macro || simMacro(S, { years: Math.ceil(Y * 4) / 4, per: 52, scenario: sc, det: true }), Q = Math.round(M.T / 13), bs = basis(S, co), relever = opts.policy?.relever !== false && !co.mg.manual;
  const mine = {}, C = { ...co, hid: 0, port: { ...co.port }, cf: {}, segs: co.segs.map((s) => ({ ...s, mgn: s.mgn * bs.k })), debt: [], mg: { ...co.mg, ...pol } }, notes = [], breaks = [], sched = [];
  const track = (D, i) => { mine[D.id] = D; C.debt.push(D.id); sched.push({ id: D.id, name: D.name, kind: D.kind, rank: D.rank, from: i, mat: D.mat, matLabel: fmtMY(S, D.mat), fix: D.fix, cpn: D.cpn, face0: D.face, faces: Array(i).fill(0), px: [], end: null }); return D; };
  for (const D of debtsOf(S, co)) track({ ...D }, 0);
  const bind = (V) => { V.cos[coId] = C; Object.assign(V.debts, mine); return V; }, gone = (id, how, i) => { C.debt = C.debt.filter((x) => x !== id); const r = sched.find((x) => x.id === id); if (r) r.end = { i, how }; delete mine[id]; };
  let V = bind(viewAt(S, M, 0)), syn = 0, synT = 1.5, seq = 0, nol = co.nol;
  const borrow = (sp, i, label) => { // price a tranche against the pro forma structure and add it
    const q = quoteDebt(V, C, sp), cpn = sp.cpn ?? Math.min(q.cpn, sp.fix === false ? .12 : .16) + (ov.refi || 0);
    const D = track({ id: `${coId}~${++seq}`, co: coId, kind: sp.kind, name: sp.name || label, rank: sp.rank, silo: null, guar: null, claimX: 1, face: sp.amt, commit: 0, fix: sp.fix !== false, cpn, issued: V.day, mat: V.day + Math.round((sp.T || 6.5) * DAYS_YR), amort: sp.kind === 'TL' ? .01 : 0, callDay: V.day + 260, callPrem: .02, pik: false, conv: null, docs: {}, holders: {}, px: 1, hist: [] }, i);
    V.debts[D.id] = D; return { D, q };
  };
  const dl = opts.deal;
  if (dl) { // closed on day one, before the first projected quarter
    const T = dl.acquire ? S.cos[dl.acquire] : null; if (dl.acquire && (!T || T.status === 'dead' || T.id === coId)) return bad('No such target.');
    for (const k of ['cash', 'shares', 'synergies', 'phase', 'fees']) if (dl[k] != null && !Number.isFinite(+dl[k])) return bad('The deal terms are not numbers.');
    if (T) { const kT = basis(S, T).k; for (const s of T.segs) C.segs.push({ ...s, mgn: s.mgn * kT }); for (const k of ['ppe', 'nwc', 'intang', 'otherL', 'cash']) C[k] += T[k]; nol += T.nol; for (const D of debtsOf(S, T)) if (!(dl.repay || []).includes(D.id)) track({ ...D, co: coId }, 0); else C.cash -= D.face; Object.assign(V.debts, mine); notes.push({ i: 0, t: `${T.name} consolidated from day one, with its debts.` }); }
    for (const id of dl.repay || []) if (mine[id]) { C.cash -= mine[id].face; gone(id, 'repaid at closing', 0); }
    for (const sp of dl.debt || []) { const amt = numIn(sp?.amt, 0, 0, 1e7); if (!amt) continue; const { D, q } = borrow({ kind: 'TL', rank: RANK.L1, T: 7, fix: false, use: 'out', ...sp, amt }, 0, `New ${sp.kind === 'NOTE' ? 'notes' : 'term loan'}`); C.cash += amt; if (!q.ok) notes.push({ i: 0, t: `${D.name}: ${q.why}`, bad: true }); }
    C.cash += (+dl.cash || 0) - (+dl.fees || 0); C.shares = Math.max(1e-6, C.shares + (+dl.shares || 0)); syn = +dl.synergies || 0; synT = Math.max(.25, +dl.phase || 1.5);
  }
  const mg0 = C.segs.map((s) => s.mgn), hq = () => hqCost(C), hist = co.q.slice(-3).map((q) => q.ebitda), niH = co.q.slice(-2).map((q) => q.ni), rows = [], tag = co.tag, adj = (t) => (ov.margin || 0) * Math.min(1, t), e0 = trueEbitda(C);
  while (hist.length < 3) hist.unshift(e0 / 4);
  if (dl?.acquire) for (let i = 0; i < 3; i++) hist[i] = Math.max(hist[i], e0 / 4);
  const face = () => sum(C.debt, (i) => mine[i].face), price = (t) => { // value the company at a quarter end
    refreshLiquidity(V, C); const k = capital(V, C), ttm = sum(hist.slice(-4)) ; let EV = k.EV;
    if (ov.multiple) EV = ov.multiple * Math.max(ttm, 0); else if (ov.multipleX) EV *= 1 + ov.multipleX;
    const val = Math.max(k.V - k.EV + EV, .02 * EV + 1e-6), st = co.status === 'ch11'; C.h = st ? 1 : hazard(V, val, k.D, k.vol, C.liq); repriceDebt(V, C, { ...k, EV, V: val });
    const E = st ? equityValue(val, k.D * 1.08, k.vol) * .16 : Math.max(equityValue(val, k.D, k.vol), val * .0015); return { EV, V: val, D: k.D, inv: k.inv, E, px: Math.max(.01, E / C.shares * Math.exp(co.flow * Math.exp(-4.73 * t))), ttm };
  };
  const p0 = price(0); if (!dl && !ov.multiple && !ov.multipleX) p0.px = co.px;
  const bal = () => ({ cash: C.cash, nwc: C.nwc, ppe: C.ppe, intang: C.intang, otherL: C.otherL, shares: C.shares }), ratios = (r, P, eb, it) => {
    const sec = sum(C.debt, (i) => (mine[i].rank < 40 ? mine[i].face : 0)), e = Math.max(P.ttm, 1e-6), rc = sum(C.debt, (i) => (mine[i].kind === 'RCF' ? Math.max(0, mine[i].commit - mine[i].face) : 0));
    return Object.assign(r, bal(), { invst: P.inv, debt: P.D, netDebt: P.D - C.cash, eq: C.cash + C.nwc + C.ppe + C.intang + P.inv - P.D - C.otherL, ttm: P.ttm, lev: P.D / e, netLev: (P.D - C.cash) / e, secLev: sec / e, cov: it > 1e-9 ? eb / it : 99, h: C.h, liqx: C.liq, liq: C.cash + rc, ev: P.EV, evx: P.EV / e, eqv: P.E, mcap: P.px * C.shares, px: P.px, rat: RATINGS[shadowNotch(V, { ...C, segs: C.segs })] });
  };
  const e1 = trueEbitda(C), i1 = sum(C.debt, (i) => mine[i].face * effCpn(V, mine[i]));
  rows.push(ratios({ i: 0, t: 0, d: S.day, label: 'Now', rev: coRev(C) / 4, ebitda: e1 / 4, margin: e1 / Math.max(coRev(C), 1e-9), surv: 1 }, p0, e1, i1)); for (const r of sched) { r.faces.push(r.end ? 0 : mine[r.id].face); r.px.push(mine[r.id]?.px ?? 0); }
  let surv = 1;
  for (let q = 1; q <= Q; q++) {
    let rev = 0, eb = 0; const segR = C.segs.map(() => [0, 0]);
    for (let w = 0; w < 13; w++) { // thirteen weeks of trading along the expected path
      const t = (q - 1) * 13 + w + 1, W = 1 / 52, m = weekMac(S, M, t), yr = t / 52;
      C.segs.forEach((s, j) => {
        s.rev *= Math.max(.9, 1 + (segGrowth(m, C, s) + (ov.growth || 0)) * W); s.g += (-s.g + (s.q - .5) * .028) * .45 * W;
        mg0[j] += (mgnTarget(m, C, s) - mg0[j]) * .055; s.mgn = clamp(mg0[j] + adj(yr) + (j ? 0 : syn * Math.min(1, yr / synT) / Math.max(s.rev, 1e-6)), -.5, .85);
        s.q = clamp(s.q + ((C.mg.capex - 1) * .035 + (C.mg.rnd - 1) * .05 + co.ceo.skill * .012 - C.mg.cost * .085 + (.5 - s.q) * .03) * W, .03, .98);
        rev += s.rev * W; eb += s.rev * s.mgn * W; segR[j][0] += s.rev * W; segR[j][1] += s.rev * s.mgn * W;
      });
    }
    eb -= rev * hq(); V = bind(viewAt(S, M, q * 13)); C.sent = co.sent * Math.exp(-1.05 * q / 4) + (ov.sent || 0);
    const inv0 = rows.at(-1).invst; if (Object.keys(C.port.eq).length || Object.keys(C.port.debt).length) { remark(S, V, [...Object.keys(C.port.eq), ...Object.keys(C.port.debt).map((i) => S.debts[i]?.co)].filter((x) => x && x !== coId)); bind(V); }
    const R = { i: q, t: q / 4, d: V.day, label: fmtQtr(S, V.day - 1), rev, ebitda: eb, margin: eb / Math.max(rev, 1e-9) }, st = co.status === 'ch11'; hist.push(eb);
    // income statement
    R.da = Math.min(C.ppe, sum(C.segs, (s) => s.rev * IND[s.ind].da) * .1 + C.ppe / depLife(C.ind) * .15) + C.intang * .004; R.ebit = eb - R.da;
    let int = 0, pik = 0; for (const i of C.debt) { const D = mine[i], c = st && D.rank >= 10 ? 0 : D.face * effCpn(V, D) / 4 + (D.kind === 'RCF' ? Math.max(0, D.commit - D.face) * .00125 : 0); int += c; if (D.pik) { pik += c; D.face += c; } }
    R.int = int; const pi = portIncome(S, C); R.inc = Math.max(0, C.cash) * Math.max(0, V.mac.short - .004) / 4 + pi.int + pi.div; R.one = 0;
    R.ebt = R.ebit - int + R.inc; const base = R.ebt + int - Math.min(int, Math.max(0, eb) * .30 + R.inc) - pi.div * .5; let txb = base; if (base < 0) nol -= base; else { const u = Math.min(nol, base * .8); nol -= u; txb -= u; }
    R.tax = Math.max(0, txb) * TAX; R.ni = R.ebt - R.tax; niH.push(R.ni); R.eps = R.ni / C.shares;
    // cash flow
    R.dnwc = (sum(C.segs, (s) => s.rev * IND[s.ind].nwc) - C.nwc) * .5; C.nwc += R.dnwc; R.capex = sum(C.segs, (s) => s.rev * IND[s.ind].cap) * .25 * C.mg.capex * (C.liq < .8 ? .6 : 1);
    R.cfo = eb - R.dnwc + R.inc - R.tax - (int - pik); R.fcf = R.cfo - R.capex; C.cash += R.fcf; C.ppe += R.capex - Math.min(C.ppe, R.da - C.intang * .004); C.intang *= .996;
    Object.assign(R, { div: 0, bb: 0, eqi: 0, repaid: 0, issued: 0, fees: 0 });
    const mc = minCash(C), run = fcfRun(V, C), reserve = mc * 2 + (tag === 'cash' ? Math.max(0, eb) * 6 : 0) + Math.max(0, -run) * .5, rcf = C.debt.map((i) => mine[i]).find((d) => d.kind === 'RCF'), lastPx = rows.at(-1).px;
    const raise = (need, why) => { // emergency money, in the order management would try it
      for (const priv of [false, true]) { const sp = { kind: 'TL', rank: RANK.L1, amt: need * 1.3, T: priv ? 4 : 5, fix: false, priv }, qd = quoteDebt(V, C, sp); if (qd.ok) { borrow(sp, q, `${priv ? 'Private credit' : 'Term loan'} raised ${R.label}`); C.cash += sp.amt * (1 - qd.fee); R.issued += sp.amt; R.fees += sp.amt * qd.fee; notes.push({ i: q, t: `${R.label}: borrows ${money(sp.amt)} at ${pct(qd.all)} to cover ${why}.` }); return true; } }
      if (co.status === 'public' && need < lastPx * C.shares * .35 && lastPx > .4) { const p = lastPx * .8, n = need * 1.2 / p; C.shares += n; C.cash += need * 1.2; R.eqi += need * 1.2; notes.push({ i: q, t: `${R.label}: sells ${money(need * 1.2)} of stock to cover ${why}.`, bad: true }); return true; }
      return false;
    }, stuck = (D, amt, why) => { breaks.push({ i: q, label: R.label, name: D?.name || 'Liquidity', amt, why }); notes.push({ i: q, t: `${R.label}: ${D ? D.name + ' cannot be refinanced' : 'cash runs out'} (${why}). The table assumes creditors extend at 15.5%; they are not obliged to.`, bad: true }); if (D) { D.mat = V.day + 520; D.cpn = .155; D.fix = true; } };
    const draw = (amt) => { const x = rcf && mine[rcf.id] ? clamp(amt, 0, Math.max(0, rcf.commit - rcf.face)) : 0; if (x > 0) { rcf.face += x; C.cash += x; R.issued += x; } return x; }, retire = (D, x) => { x = Math.min(x, D.face, 1e12); if (x <= 0) return 0; D.face -= x; C.cash -= x; R.repaid += x; return x; };
    if (!st) {
      if (C.cash < mc) { draw(mc * 2 - C.cash); if (C.cash < mc && !raise(mc * 3 - C.cash, 'a cash shortfall') && C.cash < 0) { stuck(null, -C.cash, 'no lender or shareholder will fund it'); borrow({ kind: 'TL', rank: RANK.L1, amt: mc - C.cash, T: 2, fix: true, cpn: .155 }, q, 'Rescue financing (assumed)'); R.issued += mc - C.cash; C.cash = mc; } }
      for (const i of [...C.debt]) { const D = mine[i]; if (D.amort && C.cash > D.face * D.amort / 4 + mc) retire(D, D.face * D.amort / 4); }
      for (const i of [...C.debt]) { // maturities, refinanced about a year early when the market allows
        const D = mine[i], left = D.mat - V.day; if (left > (D.kind === 'RCF' ? 260 : 300)) continue;
        if (D.kind === 'RCF') { if (C.h < .22 && V.mac.cr < 4) { D.mat = V.day + 1170; sched.find((x) => x.id === i).mat = D.mat; } else if (left < 66) { if (D.face > 0 && C.cash - D.face <= mc) stuck(D, D.face, 'revolver lenders decline to renew'); else { retire(D, D.face); gone(i, 'expired', q); } } continue; }
        if (C.cash > D.face * 1.02 + reserve) { retire(D, D.face); gone(i, 'repaid from cash', q); continue; }
        const cut = Math.max(0, Math.min(C.cash - reserve, D.face * .3)), amt = D.face - cut; if (amt < 1e-6) continue; let sp = { kind: D.kind === 'CONV' ? 'NOTE' : D.kind, rank: D.rank, amt, T: 6.5, fix: D.fix, replaces: [i], use: 'out' }, qd = quoteDebt(V, C, sp);
        if (!qd.ok) { const s2 = { ...sp, kind: 'TL', fix: false, priv: true, T: 5, rank: Math.min(D.rank, RANK.L2) }, q2 = quoteDebt(V, C, s2); if (q2.ok) { sp = s2; qd = q2; } }
        if (qd.ok) { const was = effCpn(V, D); gone(i, 'refinanced', q); retire(D, D.face); const N = borrow(sp, q, `${D.name.replace(/ due.*/, '')} due ${yearOf(S, V.day + sp.T * DAYS_YR)}`).D; C.cash += amt * (1 - qd.fee); R.issued += amt; R.fees += amt * qd.fee; notes.push({ i: q, t: `${R.label}: ${D.name} refinanced at ${pct(effCpn(V, N))}, against ${pct(was)} before${sp.priv ? ', in the private market' : ''}.` }); }
        else if (left < 135) stuck(D, D.face, qd.why.replace(/\.$/, ''));
      }
      if (rcf && mine[rcf.id] && C.cash > reserve) retire(rcf, Math.min(rcf.face, C.cash - reserve));
      if (!co.mg.manual || pol.pay != null) { // dividends: smoothed toward the payout target, cut when they must be
        const tgt = Math.max(0, sum(niH.slice(-3)) * 4 / Math.min(3, niH.length)) * C.mg.pay / C.shares;
        if (pol.pay != null) C.div += (tgt - C.div) * .5; else if (C.div > 0 && (run < C.div * C.shares * .55 && C.cash < reserve * 1.6 || C.h > .12)) C.div = C.h > .12 || run < 0 ? 0 : C.div * .5; else if (q % 4 === 0 && tgt > C.div * 1.04 && run > tgt * C.shares && C.h < .06) C.div += (tgt - C.div) * .5;
        const x = Math.min(C.div / 4 * C.shares, Math.max(0, C.cash - mc * .5)); C.cash -= x; R.div = x;
      }
      const e = Math.max(trueEbitda(C), .01), lev = face() / e, spare = C.cash - reserve * 1.3;
      if (spare > coRev(C) * .01 && (!co.mg.manual || opts.policy)) {
        if (lev > C.mg.lev * 1.1 || C.h > .03) { let x = spare * .7; for (const D of C.debt.map((i) => mine[i]).filter((d) => d.kind === 'TL').sort(by((d) => -effCpn(V, d)))) if (x > 0) x -= retire(D, x); }
        else if (C.mg.bb > .05 && co.status === 'public') { const x = Math.min(spare * C.mg.bb, lastPx * C.shares * .025); C.shares -= x / (lastPx * 1.006); C.cash -= x; R.bb += x; }
      }
      const lbo = tag === 'lbo'; // managers under target leverage re-lever, eventually; booked at its expected value
      if (relever && lev < C.mg.lev * (lbo ? .9 : .78) && C.h < (lbo ? .06 : .025) && V.mac.cr < 1.5 && e > 5) {
        const amt = Math.min((C.mg.lev * 1.05 - lev) * e, lastPx * C.shares * (lbo ? .4 : .2)) * (lbo ? .3 : .2) * clamp(1.6 - V.mac.cr * .6, .2, 1.2);
        if (amt > 1) { const ig = C.h < .015, x = C.debt.map((i) => mine[i]).find((d) => d.asm); if (x) { x.face += amt; } else borrow({ kind: ig ? 'NOTE' : 'TL', rank: ig ? RANK.UN : RANK.L1, amt, T: 8, fix: ig }, q, 'Assumed re-levering to target').D.asm = true; R.issued += amt; C.cash += amt; if (lbo) { C.cash -= amt * .5; R.div += amt * .5; } else if (co.status === 'public') { const b = amt * .7; C.shares -= b / (lastPx * 1.006); C.cash -= b; R.bb += b; } if (!notes.some((n) => n.rl)) notes.push({ i: q, rl: true, t: `Management is assumed to drift back toward its ${xmult(C.mg.lev)} leverage target, spending the proceeds on shareholders.` }); }
      }
      R.fcfe = R.fcf + R.issued - R.repaid;
    }
    R.ni -= R.fees; R.ebt -= R.fees; R.one = -R.fees; R.eps = R.ni / C.shares;
    for (const i of [...C.debt]) if (mine[i].face < 1e-6 && mine[i].kind !== 'RCF') gone(i, 'repaid', q);
    const P = price(q / 4); surv *= Math.exp(-C.h / 4); ratios(R, P, eb, int); R.surv = surv; R.dInv = R.invst - inv0; R.segs = C.segs.map((s, j) => ({ n: s.name, i: s.ind, rev: segR[j][0], e: segR[j][1] })); rows.push(R);
    for (const r of sched) { r.faces.push(r.end ? 0 : mine[r.id].face); r.px.push(mine[r.id]?.px ?? 0); }
  }
  // annual roll-up, maturity wall and headline numbers
  const FL = ['rev', 'ebitda', 'da', 'ebit', 'int', 'inc', 'one', 'ebt', 'tax', 'ni', 'capex', 'dnwc', 'cfo', 'fcf', 'div', 'bb', 'eqi', 'repaid', 'issued', 'fees'], years = [];
  for (let a = 1; a + 3 <= Q; a += 4) { const g = rows.slice(a, a + 4), z = g[3], o = { ...z, i: years.length + 1, label: `Year ${years.length + 1}`, to: z.label }; for (const k of FL) o[k] = sum(g, (r) => r[k]); o.margin = o.ebitda / Math.max(o.rev, 1e-9); o.cov = o.int > 1e-9 ? o.ebitda / o.int : 99; o.eps = o.ni / z.shares; delete o.segs; years.push(o); }
  const wall = {}; for (const D of debtsOf(S, co)) { const y = yearOf(S, D.mat); (wall[y] ||= { x: y, label: String(y), y: 0, names: [] }).y += D.kind === 'RCF' ? D.commit : D.face; wall[y].names.push(D.name); }
  const z = rows.at(-1), px0 = co.px, divs = rows.slice(1).map((r) => r.div / r.shares), irr = solve((r) => { let v = -px0; divs.forEach((d, i) => { v += d / (1 + r) ** ((i + 1) / 4); }); return v + z.px / (1 + r) ** (Q / 4); }, 0, -.99, 10);
  return { ok: true, co: coId, name: co.name, years: Q / 4, basis: bs.src, scenario: { id: sc.id, name: sc.name, blurb: sc.blurb }, q: rows, y: years, sched, wall: Object.values(wall).sort(by((x) => x.x)), notes, breaks,
    sum: { px0, px1: z.px, irr: irr.ok ? irr.x : null, moic: (z.px + sum(divs)) / px0, peakLev: Math.max(...rows.map((r) => r.lev)), minCov: Math.min(...rows.slice(1).map((r) => r.cov)), minLiq: Math.min(...rows.map((r) => r.liq)), cumFcf: sum(rows.slice(1), (r) => r.fcf), pd: 1 - surv, ebitdaCagr: z.ttm > 0 && rows[0].ttm > 0 ? (z.ttm / rows[0].ttm) ** (4 / Q) - 1 : null, growth: (z.rev / rows[0].rev) ** (4 / Q) - 1 },
    msg: breaks.length ? `${co.name} hits a wall in ${breaks[0].label}: ${breaks[0].why}.` : `${co.name}: ${fpx(z.px)} a share in ${xmult(Q / 4, 0).replace('×', '')} years on ${sc.name.toLowerCase()}, leverage ${xmult(z.lev)}.` };
}
function weekMac(S, M, t) { // just enough of a view for the operating equations
  const v = M.v, ind = {}, cmd = {}; for (const k in M.ind) ind[k] = { g: M.ind[k].g[t], m: M.ind[k].m[t] }; for (const c in M.cmd) cmd[c] = { x: M.cmd[c][t] };
  return { mac: { gdp: v.gdp[t], gap: v.gap[t], infl: v.infl[t] }, ind, cmd };
}
const portIncome = (S, e) => { let int = 0, div = 0; for (const k in e.port.debt) { const D = S.debts[k]; if (D && !D.pik) int += e.port.debt[k].q * effCpn(S, D) / 4; } for (const k in e.port.gov) int += e.port.gov[k].q * (S.govs[k]?.cpn || 0) / 4; for (const k in e.port.eq) div += e.port.eq[k].q * (S.cos[k]?.div || 0) / 4; return { int, div }; };

// ---------- goal seek ----------
// Root of f(x) = target on [lo, hi]. Scans for a sign change first, so f need not be monotone; then
// Illinois false position. Never throws: a goal that cannot be reached is an answer, not an error.
export function solve(f, target, lo, hi, { tol = 1e-7, steps = 24 } = {}) {
  if (typeof f !== 'function' || ![target, lo, hi].every(Number.isFinite) || lo >= hi) return { ok: false, msg: 'Nothing to solve.', x: null };
  const F = (x) => { let y; try { y = f(x); } catch { y = NaN; } return y - target; };
  let a = lo, fa = F(a), best = { x: a, e: Math.abs(fa) }, n = 1; const hiX = hi;
  for (let i = 1; i <= steps; i++) {
    const c = lo + (hiX - lo) * i / steps; let fc = F(c); n++; if (Number.isFinite(fc) && !(Math.abs(fc) >= best.e)) best = { x: c, e: Math.abs(fc) };
    if (Number.isFinite(fa) && Number.isFinite(fc) && fa * fc <= 0) {
      let b = c, fb = fc, side = 0;
      for (let j = 0; j < 60; j++) { const x = Math.abs(fb - fa) < 1e-300 ? (a + b) / 2 : (a * fb - b * fa) / (fb - fa), y = F(x); n++; if (!Number.isFinite(y)) break; if (Math.abs(y) < tol * Math.max(1, Math.abs(target)) || Math.abs(b - a) < 1e-10 * Math.max(1, Math.abs(b))) return { ok: true, x, y: y + target, iters: n }; if (y * fb < 0) { a = b; fa = fb; side = 0; } else { fa *= side ? .5 : 1; side = 1; } b = x; fb = y; }
      return { ok: true, x: Math.abs(fa) < Math.abs(fb) ? a : b, y: (Math.abs(fa) < Math.abs(fb) ? fa : fb) + target, iters: n };
    }
    a = c; fa = fc;
  }
  return { ok: false, x: best.x, y: Number.isFinite(best.e) ? target + F(best.x) : null, iters: n, msg: 'No value in that range gets there; the closest is shown.' };
}
