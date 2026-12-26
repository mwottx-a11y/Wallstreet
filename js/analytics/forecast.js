// The crystal ball, with its working shown. Everything here is read-only maths on a state: nothing
// mutates S, nothing draws S.rng, and nothing peeks at what a player could not know (the hidden
// cycle phase, scripted shocks, the hidden earnings gap `co.hid`). The economy is re-simulated from
// the engine's own published dynamics, so a projection and the tape share one theory of the world.
//
//   nowcast -> macro paths (expected or simulated) -> views (a cheap shocked copy of S)
//           -> company pro formas, DCF, Monte Carlo, portfolio Monte Carlo, option payoffs
import { IND, IND_IDS, CMD, CMD_IDS } from '../data/industries.js';
import { rnd, mkRng, hash, clamp, sum, ncdf, by, money, pct, spct, bps, mult as xmult, px as fpx, num, fmtMY, fmtQtr, DAYS_YR, DAYS_QTR } from '../engine/util.js';
import { yld, BASE10Y, closedBook, spendOn, growVC, MENDS, heal, capital, equityValue, hazard, waterfall, repriceDebt, debtPx, debtYield, assetVol, assetBeta, congDisc, hqCost, coRev, trueEbitda, estEbitda, shadowNotch, RATINGS, RANK, annuity, fundEV, growX, toll, hazardAt, tollAt, EASE, AHEAD, lasting, tide, push, soak, taken, cap, eyes, asSeen, asKnown, belief, segsSeen } from '../engine/valuation.js';
import { ent, isCo, controls, debtsOf, totalDebt, nameOf, paidTo, owedBy, accrued, root } from '../engine/ledger.js';
import { effCpn, quoteDebt, refreshLiquidity, minCash, TAX, GROW, LEND, OUTLOOK, fatOf, fatStep, borne, mixFat, drift, runMargin, runGrowth, cutBill, OVERHEAD, cashYield, fcfRun } from '../engine/company.js';
import { depLife } from '../engine/state.js';
import { account, eqReq, borrowFee, TAPE } from '../engine/market.js';
import { OFFER, supply } from '../engine/sway.js';
import { PHASES, SCAR, EASES, STIR, stir, swing, vixOf, settles, futPx, futAt, season } from '../engine/macro.js';
import { H } from '../engine/hooks.js';
import * as MU from '../engine/muni.js';
import * as DV from '../engine/derivs.js';

const bad = (msg) => ({ ok: false, msg });
const fin = (x, d = 0) => (Number.isFinite(x) ? x : d);
const numIn = (x, d, lo, hi) => (x === undefined || x === null || x === '' ? d : Number.isFinite(+x) ? clamp(+x, lo, hi) : null); // hostile-input gate: null means reject
export const PCTS = [5, 10, 25, 50, 75, 90, 95];
const yearOf = (S, day) => +S.start.slice(0, 4) + Math.floor(day / DAYS_YR);
const toClose = (S, co) => (((co.rd - S.day) % DAYS_QTR) + DAYS_QTR) % DAYS_QTR || DAYS_QTR; // trading days until the company next closes its books
const feeOf = (h, priv = false) => (h < .012 ? .006 : h < .04 ? .0175 : .025) + (priv ? .01 : 0); // underwriting fee, as quoteDebt() charges it
const newLine = (commit, face, e) => Math.max(face, Math.min(commit * 1.4, Math.max(e * .7, commit * .8))); // the revolver a renewal leaves behind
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
    b = b.map((p, k) => { let e = ((dc - 1.8 / 52 * (pC[k] - .6 * (pM[k] + (k !== 2 && h.d[i] > (S.flags.t0 || 0) && m.scar || 0)) - lc)) / .075) ** 2 + ((dv - 4 / 52 * (pV[k] - lv)) / .17) ** 2; if (i < n - LAG) e += ((dg - .07 * (pG[k] - h.gdp[i - 1])) / .0019) ** 2; return p * Math.exp(-.5 * e) + 1e-9; }); norm();
    const top = b.indexOf(Math.max(...b)); if (top !== lead) { lead = top; since = i; }
  }
  if (lead < 0) lead = b.indexOf(Math.max(...b));
  return { b, lead, age: n > since ? (n - since) / 52 + .1 : .5 }; // b: probabilities of [expansion, late cycle, recession, recovery]; age: years the likeliest has led
}
export function recession(S) {
  const b = nowcast(S), m = S.mac, inv = yld(S, 10) - m.short, run = (yrs) => { let q = [...b], hit = b[2]; for (let i = 0; i < yrs * 52; i++) { const o = q.map((p, k) => p * exitRate(k, inv * Math.exp(-i / 80), m.gap) / 52); hit += (1 - hit) * (o[1] / Math.max(1 - q[2], 1e-6)); q = q.map((p, k) => p - o[k] + o[(k + 3) % 4]); } return clamp(hit, 0, 1); };
  const p12 = run(1), word = b[2] > .6 ? 'The model says the recession is here' : p12 > .5 ? 'The model says a recession is more likely than not within a year' : p12 > .25 ? 'The model says a recession is a live risk' : 'The model says a recession is not the base case';
  const sig1 = (x, lo, hi) => clamp((x - lo) / (hi - lo) * 2 - 1, -1, 1);
  return { ok: true, now: b[2], p12, p24: run(2), phases: PH.map((id, k) => ({ id, label: PHASE_NAMES[k], p: b[k] })), msg: b[2] > .6 ? `${word}, at ${pct(b[2], 0)}.` : `${word}: ${pct(p12, 0)} over twelve months.`,
    drivers: [ // signal: -1 benign, +1 alarming
      { id: 'curve', label: '10-year less policy rate', value: inv, fmt: 'bps', signal: -sig1(inv, -.01, .02) },
      { id: 'credit', label: 'Credit spread multiple', value: m.cr, fmt: 'x', signal: sig1(m.cr, .7, 2.2) },
      { id: 'growth', label: 'Growth, last print', value: S.hist.gdp.at(-7) ?? m.gdp, fmt: 'pct', signal: -sig1(S.hist.gdp.at(-7) ?? m.gdp, -.02, .035) },
      { id: 'slack', label: 'Output gap', value: m.gap, fmt: 'pct', signal: sig1(m.gap, -.01, .03) },
      { id: 'vol', label: 'Volatility index', value: vixOf(m.vix), fmt: 'num', signal: sig1(m.vix, 12, 34) },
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
  hard: { name: 'Hard recession', tone: -1, blurb: 'The cycle ends the way cycles do: all at once, and then in the minutes of a credit committee.', force: [[.25, 'rec', 1.1]], gdp: [-.010, .25, .75, .4], cr: [.22, .25, .75, .5], mkt: [-.10, .25, .6, .75], cmd: { CL: [-.25, .5, .5, .6], HG: [-.18, .5, .5, .6] } },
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

const p1 = (x) => x * (1 - x / 2 + x * x / 6); // 1 - exp(-x) for small x
// Standard normals by table: 4,096 equal-probability bins, interpolated. Same generator as util.rnd,
// inlined; about four times faster than Box-Muller, and the tails run to 3.6 sigma.
const QN = (() => { const a = new Float64Array(4097), z = (p) => { let lo = -6, hi = 6; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (ncdf(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }; for (let i = 0; i <= 4096; i++) a[i] = z(clamp(i / 4096, .00015, .99985)); return a; })();
const normals = (R, Z) => { R.rng = draw(R.rng >>> 0, Z); };
function draw(s, Z) {
  for (let q = 0; q < Z.length; q++) { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); t = (t ^ (t >>> 14)) >>> 0; const k = t >>> 20, u = (t & 0xfffff) / 1048576; Z[q] = QN[k] + (QN[k + 1] - QN[k]) * u; }
  return s;
}

// ---------- the macro simulator ----------
// Re-runs the engine's macro.js at a coarser step with exact mean-reversion coefficients. det: one
// path of expected values (regime probabilities instead of a regime). Otherwise n antithetic paths.
// Layout: every series is a flat Float64Array indexed path * (steps + 1) + step.
export function simMacro(S, { years = 3, n = 1, per = 12, scenario = null, seed = 1, cmds = CMD_IDS, inds = IND_IDS, det = false } = {}) {
  const sc = resolveScenario(scenario) || SCENARIOS_F.consensus, T = Math.max(1, Math.round(years * per)), L = T + 1, N = n * L, dt = 1 / per, w = 52 / per, d = DAYS_YR / per, m0 = S.mac, R = mkRng(seed);
  const cs = cmds.includes('CL') ? cmds : ['CL', ...cmds], A = () => new Float64Array(N), v = { gdp: A(), gap: A(), infl: A(), short: A(), lvl: A(), mkt: A(), vix: A(), crL: A(), cum: A(), rec: A() };
  const M = { n, T, L, per, dt, years: T / per, scenario: sc, v, cmd: {}, ind: {}, neutral: new Float64Array(L), tp: m0.tp, sh: {} };
  for (const c of cs) { M.cmd[c] = A(); M.sh[c] = A(); } for (const i of inds) M.ind[i] = { lvl: A(), g: A(), m: A() };
  // scenario overlays, sampled once
  const ser = (dv) => { const a = new Float64Array(L); if (okDrv(dv)) for (let t = 0; t < L; t++) a[t] = shape(dv, t * dt); return a; };
  const O = {}; for (const k of DRV) O[k] = ser(sc[k]);
  if (!sc.vix) for (let t = 0; t < L; t++) O.vix[t] = clamp(-1.7 * O.mkt[t] + .35 * O.cr[t], -.45, 1.3);
  const oc = cs.map((c) => ser(pickFor(sc.cmd, c, CMD[c].grp))), oi = inds.map((i) => ['ind', 'indg', 'indm'].map((k) => ser(pickFor(sc[k], i, IND[i].sec))));
  for (let t = 0; t < L; t++) M.neutral[t] = m0.neutral + O.rates[t];
  const force = (sc.force || []).map(([t, p, y]) => ({ t0: Math.round(t / dt), t1: Math.round((t + (y || 0)) / dt), k: PH.indexOf(p) })), pinned = (t) => force.find((f) => t >= f.t0 && t < f.t1);
  // exact one-step coefficients
  const ou = (k, s) => [Math.exp(-k * dt), s * Math.sqrt((1 - Math.exp(-2 * k * dt)) / (2 * k))], ar = (a, s) => [a ** w, s * Math.sqrt((1 - a ** (2 * w)) / (1 - a * a))];
  const [aM, sM] = ou(1.6, .115), [aV, sV] = ou(4, .85), [aC, sC] = ou(1.8, .38), [aL, sL] = ou(.9, .0085), [aG, sG] = ar(.93, .0016), [aP, sP] = ar(.97, .0007), [aI, sI] = ou(.7, .10), [aIg, sIg] = ou(.55, .022), [aIm, sIm] = ou(.5, .055), aS = Math.exp(-EASES * dt);
  const cp = cs.map((c) => { const C = CMD[c], [a, s] = ou(C.k, C.vol); return { a, s, dem: C.dem * 3.2, sg: Math.sign(C.dem) * .37, pj: 1 - Math.exp(-.0011 * C.vol / .3 * d), v: C.vol, x0: S.cmd[c].x }; });
  const nz = 6 + cs.length + inds.length * 3, nu = 3 + cs.length * 2, Z = new Float64Array(T * nz), U = new Float64Array(T * nu), { b: b0, lead, age } = regimeFilter(S), x = new Float64Array(cs.length), sh = new Float64Array(cs.length), il = new Float64Array(inds.length), ig = new Float64Array(inds.length), im = new Float64Array(inds.length), idd = inds.map((i) => S.ind[i]);
  const scar = Float64Array.from({ length: L }, (_, t) => (m0.scar || 0) * Math.exp(-SCAR * (t + .5) * dt));
  for (let i = 0; i < n; i++) {
    const odd = i & 1, o = i * L; let sg = odd ? -1 : 1;
    if (!det && !odd) { normals(R, Z); for (let q = 0; q < U.length; q++) U[q] = rnd(R); }
    if (det) sg = 0;
    let u0 = det ? 0 : rnd(R), k = 0, b = det ? [...b0] : null; if (!det) while (k < 3 && (u0 -= b0[k]) > 0) k++; let ag = k === lead ? age : .6;
    let gdp = m0.gdp, gap = m0.gap, infl = m0.infl, short = m0.short, lvl = m0.lvlShock, mk = m0.mkt, lv = Math.log(m0.vix), cr = m0.crL, cum = 0;
    for (let c = 0; c < cs.length; c++) { x[c] = cp[c].x0; sh[c] = S.cmd[cs[c]].shock || 0; } for (let j = 0; j < inds.length; j++) { il[j] = idd[j].lvl; ig[j] = idd[j].g; im[j] = idd[j].m; }
    for (let t = 0; ; t++) {
      const f = pinned(t); if (f) { if (det) b = PH.map((_, j) => +(j === f.k)); else if (k !== f.k) { k = f.k; ag = 0; } }
      const p = o + t, gO = gdp + O.gdp[t], iO = infl + O.infl[t];
      v.gdp[p] = gO; v.gap[p] = gap; v.infl[p] = iO; v.short[p] = Math.max(.0005, short + O.rates[t]); v.lvl[p] = lvl + O.curve[t]; v.mkt[p] = clamp(mk + O.mkt[t], -1.2, .6); v.vix[p] = clamp(Math.exp(lv + O.vix[t]), 9, 92); v.crL[p] = clamp(cr + O.cr[t], -.6, 2); v.cum[p] = cum; v.rec[p] = det ? b[2] : +(k === 2);
      for (let c = 0; c < cs.length; c++) { M.cmd[cs[c]][p] = clamp(x[c] + oc[c][t], -2.2, 2.2); M.sh[cs[c]][p] = sh[c]; }
      for (let j = 0; j < inds.length; j++) { const D = M.ind[inds[j]]; D.lvl[p] = clamp(il[j] + oi[j][0][t], -.9, .9); D.g[p] = ig[j] + oi[j][1][t]; D.m[p] = im[j] + oi[j][2][t]; }
      if (t === T) break;
      const zi = t * nz, ui = t * nu, z = sg * Z[zi], uu = (q) => (odd ? 1 - U[ui + q] : U[ui + q]);
      const Pg = det ? b[0] * pG[0] + b[1] * pG[1] + b[2] * pG[2] + b[3] * pG[3] : pG[k], Pc = det ? b[0] * pC[0] + b[1] * pC[1] + b[2] * pC[2] + b[3] * pC[3] : pC[k], Pm = det ? b[0] * pM[0] + b[1] * pM[1] + b[2] * pM[2] + b[3] * pM[3] : pM[k], Pv = det ? b[0] * pV[0] + b[1] * pV[1] + b[2] * pV[2] + b[3] * pV[3] : pV[k];
      const vf = Math.exp(lv) / 17, sv = Math.sqrt(vf), pj = p1(.0022 * vf * d), hit = det ? -pj * .0375 * sv : uu(0) < pj ? -(.02 + .035 * uu(1)) * sv : 0;
      const mk0 = mk; const Pk = Pm + scar[t] * (det ? 1 - b[2] : +(k !== 2)); mk = clamp(Pk + (mk - Pk) * aM + sM * vf * z + hit, -1, .55);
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
        else if (uu(2) < p1(exitRate(k, inv, gap, ag) * dt)) { k = (k + 1) % 4; ag = 0; }
      }
    }
  }
  return M;
}
// Expected paths are reused heavily (goal seeks, scenario grids), so keep today's in memory, off the state.
const memo = new WeakMap();
function detMacro(S, sc, years) {
  const m = S.mac, tag = [S.day, m.mkt, m.short, m.crL, S.cmd.CL.x, S.hist.d.length].join(), k = JSON.stringify(sc) + years; let c = memo.get(S); if (c?.tag !== tag) memo.set(S, c = { tag, m: new Map() });
  if (!c.m.has(k)) { if (c.m.size > 40) c.m.clear(); c.m.set(k, simMacro(S, { years, per: 52, scenario: sc, det: true })); } return c.m.get(k);
}
const E10 = (1 - Math.exp(-4.5)) / 4.5, TP10 = 1 - Math.exp(-2); // yld(S, 10) in closed form, for the inner loops

// Quarterly table of the expected path, plus the consensus for comparison.
export function macroPath(S, scenarioId, years = 3) {
  const sc = resolveScenario(scenarioId), Y = numIn(years, 3, .25, 30); if (!sc || Y == null) return bad('No such scenario.');
  const M = simMacro(S, { years: Y, per: 52, scenario: sc, det: true }), rows = [], b = M.v;
  for (let q = 0; q * 13 <= M.T; q++) {
    const t = q * 13, V = viewAt(S, M, t), cmd = {}, cmdPx = {}, ind = {}; for (const c of CMD_IDS) { cmd[c] = M.cmd[c][t]; cmdPx[c] = V.cmd[c].px; } for (const i of IND_IDS) ind[i] = M.ind[i].lvl[t];
    rows.push({ q, t: q / 4, d: V.day, label: q ? fmtQtr(S, V.day) : 'Now', gdp: b.gdp[t], gap: b.gap[t], infl: b.infl[t], unemp: clamp(.043 - .45 * b.gap[t], .025, .14), short: b.short[t], y2: yld(V, 2), y10: yld(V, 10), cr: V.mac.cr, mkt: b.mkt[t], vix: vixOf(b.vix[t]), rec: Math.max(b.rec[t], clamp((.004 - b.gdp[t]) / .024, 0, .95)), cmd, cmdPx, ind });
  }
  return { ok: true, scenario: { id: sc.id, name: sc.name, blurb: sc.blurb, tone: sc.tone }, years: Y, rows };
}

// ---------- views: a cheap shocked copy of the world ----------
// A view shares everything with S except the macro state, industry and commodity levels, Treasury
// prices, and whichever companies and debts are re-marked inside it. The valuation functions cannot
// tell the difference, which is the point: the shock is priced by the same code as the tape.
const over = (o) => Object.create(o); // copy-on-write layer: a 900-key spread costs more than the pricing it supports
// How much of the weather margins have taken in by step t of an expected path (valuation.js ahead): soak() run along it once.
function soaked(S, M, t) {
  const a = M.lag ||= [], v = M.v, k = 1 - (1 - EASE) ** (52 * M.dt), X = { mac: { gap: 0 }, ind: {}, cmd: {} };
  if (!a.length) { const at = {}, cm = {}; for (const i in M.ind) at[i] = S.ind[i].at ?? tide(S, i); for (const c in M.cmd) { const q = S.cmd[c]; cm[c] = [q.ap ?? cap(1, q.x), q.ac ?? cap(-1, q.x)]; } a.push({ at, cm }); }
  while (a.length <= t) {
    const p = a.length, was = a[p - 1], at = {}, cm = {}; X.mac.gap = v.gap[p];
    for (const i in M.ind) X.ind[i] = { m: M.ind[i].m[p], at: was.at[i] }; for (const c in M.cmd) X.cmd[c] = { x: M.cmd[c][p], ap: was.cm[c][0], ac: was.cm[c][1] };
    soak(X, k); for (const i in M.ind) at[i] = X.ind[i].at; for (const c in M.cmd) cm[c] = [X.cmd[c].ap, X.cmd[c].ac]; a.push({ at, cm });
  }
  return a[t];
}
export function viewAt(S, M, t, i = 0, full = false) { // full: own keys throughout, which the derivatives desk insists on
  const p = i * M.L + t, v = M.v, V = { ...S, day: S.day + Math.round(t * M.dt * DAYS_YR), cos: full ? { ...S.cos } : over(S.cos), debts: full ? { ...S.debts } : over(S.debts), ind: {}, cmd: {}, govs: {} };
  V.mac = { ...S.mac, phase: null, gdp: v.gdp[p], gap: v.gap[p], infl: v.infl[p], short: v.short[p], neutral: M.neutral[t], lvlShock: v.lvl[p], mkt: v.mkt[p], vix: v.vix[p], crL: v.crL[p], cr: Math.exp(v.crL[p]) };
  const Z = soaked(S, M, t);
  for (const k in S.ind) V.ind[k] = M.ind[k] ? { ...S.ind[k], lvl: M.ind[k].lvl[p], g: M.ind[k].g[p], m: M.ind[k].m[p], at: Z.at[k] } : S.ind[k];
  for (const c in S.cmd) { const q = S.cmd[c], x = M.cmd[c] ? M.cmd[c][p] : q.x; V.cmd[c] = cmdAt(q, c, x, q.trend * Math.exp(v.cum[p]), V.day); if (M.cmd[c]) { [V.cmd[c].ap, V.cmd[c].ac] = Z.cm[c]; V.cmd[c].shock = M.sh[c][p]; } }
  markGovs(S, V); return V; // municipal bonds stay as they are: only a company is ever valued here, and none holds any
}
const cmdAt = (q, c, x, trend, day) => { const seas = season(c, day); return { ...q, x, trend, seas, px: CMD[c].px * trend * Math.exp(x + seas) }; };
function markGovs(S, V) { for (const id in S.govs) { const g = S.govs[id], T = Math.max((g.mat - V.day) / DAYS_YR, .001), y = yld(V, T); V.govs[id] = { ...g, y, px: g.cpn * (1 - Math.exp(-y * T)) / Math.max(y, 1e-6) + Math.exp(-y * T) }; } }
function munis(S, V) { if (S.ents.P?.port.muni && S.muni) V.muni = MU.view(V, S.muni, S.muni.rho + .006 * (V.mac.crL - S.mac.crL)); } // his municipal bonds, re-marked. When credit frightens people their funds are sold as well
// Instantaneous shock: {mkt, cr, vix, cmd:{}, ind:{}} are log moves, rates a parallel curve shift, short a policy-rate-only shift, curve a long-end one, gap/infl additive.
export function shockView(S, x = {}) {
  const m = S.mac, V = { ...S, cos: { ...S.cos }, debts: { ...S.debts }, ind: { ...S.ind }, cmd: { ...S.cmd }, govs: {} }, r = x.rates || 0, crL = clamp(m.crL + (x.cr || 0), -1.2, 2.4);
  V.mac = { ...m, phase: null, mkt: clamp(m.mkt + (x.mkt || 0), -1.6, .9), vix: clamp(m.vix * Math.exp(x.vix ?? 0), 9, 92), crL, cr: Math.exp(crL), short: Math.max(.0005, m.short + r + (x.short || 0)), neutral: m.neutral + r, lvlShock: m.lvlShock + (x.curve || 0), gap: m.gap + (x.gap || 0), infl: m.infl + (x.infl || 0), gdp: m.gdp + (x.gdp || 0) };
  for (const i in S.ind) if (S.ind[i].at == null) V.ind[i] = { ...S.ind[i], at: tide(S, i) }; for (const c in S.cmd) if (S.cmd[c].ap == null) V.cmd[c] = { ...S.cmd[c], ap: cap(1, S.cmd[c].x), ac: cap(-1, S.cmd[c].x) };
  for (const i of new Set([...Object.keys(x.ind || {}), ...Object.keys(x.indm || {})])) if (S.ind[i]) V.ind[i] = { ...V.ind[i], lvl: S.ind[i].lvl + (x.ind?.[i] || 0), m: S.ind[i].m + (x.indm?.[i] || 0) };
  for (const c in x.cmd || {}) if (S.cmd[c]) V.cmd[c] = cmdAt(V.cmd[c], c, S.cmd[c].x + x.cmd[c], S.cmd[c].trend, S.day);
  markGovs(S, V); munis(S, V); return V;
}
// The engine's margin and growth equations (company.js opsWeekly) without the noise.
export function mgnTarget(V, co, s, mg = co.mg) {
  const I = IND[s.ind]; return runMargin(I, s.q, tide(V, s.ind), mg, co.ceo, borne(co)) + push(V, s.ind) - (co.status === 'ch11' ? I.mgn * .12 : 0) - spendOn(s);
}
export function segGrowth(V, co, s, mg = co.mg) {
  const I = IND[s.ind]; return I.g * GROW.ind + clamp(V.mac.infl, -.02, .1) * GROW.infl + I.cyc * (V.mac.gdp - .021) * 1.6 + V.ind[s.ind].g + s.g + runGrowth(mg, co.ceo) - (co.status === 'ch11' ? .09 : 0);
}
// The part of a shock margins have already taken in is no longer on its way (modelMark moves the margins to match).
function takeIn(S, V, pass) {
  for (const i in V.ind) if (V.ind[i] !== S.ind[i] || V.mac.gap !== S.mac.gap) { const t = tide(S, i); V.ind[i] = { ...V.ind[i], at: (S.ind[i].at ?? t) + pass * (tide(V, i) - t) }; }
  for (const c in V.cmd) if (V.cmd[c].x !== S.cmd[c].x) { const q = S.cmd[c], z = V.cmd[c], f = (b, a) => (a ?? cap(b, q.x)) + pass * (cap(b, z.x) - cap(b, q.x)); V.cmd[c] = { ...z, ap: f(1, q.ap), ac: f(-1, q.ac) }; }
}
// Model marks for one company inside view V: replaces it (and its debts) with re-marked clones.
function modelMark(S, V, id) {
  const co = asSeen(S, S.cos[id]), c = { ...co }; V.cos[id] = c; if (co.status === 'dead') return null;
  c.segs = co.segs.map((s) => { const d = taken(V, s.ind, s.q) - taken(S, s.ind, s.q); return d ? { ...s, mgn: clamp(s.mgn + d, -.5, .82) } : s; }); // margins have taken in more of the weather in V than they have today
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
  for (const id of ids) add(id); base ||= {}; if (pass) takeIn(S, V, pass);
  for (const id of order) {
    if (!base[id]) { const B = { ...S, cos: over(S.cos), debts: over(S.debts) }, c = modelMark(S, B, id); base[id] = { px: c.px, h: c.h, d: Object.fromEntries(c.debt.map((i) => [i, B.debts[i]?.px])), r: Object.fromEntries(c.debt.map((i) => [i, B.debts[i]?.rec])) }; }
    const c = modelMark(S, V, id), co = S.cos[id], damp = co.deal ? .4 : 1; // a pending bid anchors the target
    c.px = Math.max(.01, co.px * (c.px / base[id].px) ** damp); c.p0 = co.px; if (co.status !== 'ch11') c.h = clamp(co.h * c.h / Math.max(base[id].h, 1e-6), .0003, 2.2);
    for (const i of c.debt) { const D = V.debts[i]; if (D) { D.px = clamp(S.debts[i].px * D.px / Math.max(base[id].d[i], 1e-6), .003, 8); D.ytm = debtYield(V, D); D.rec = clamp(fin(S.debts[i].rec, .4) * fin(D.rec, 1) / Math.max(fin(base[id].r[i], 1), .01), 0, 1); } }
  }
  return V;
}

// ---------- company pro formas ----------
// What the forecaster may assume about current earning power: management accounts if the player runs
// the company, bought research if fresh, otherwise what the Street believes. Never the hidden truth.
export function basis(S, co) { const { ebitda, src, err } = eyes(S, co); return { ebitda, src, err }; }
const POL = { capex: [0, 3], cost: [0, 1], rnd: [0, 3], pay: [0, 1.5], bb: [0, 1], lev: [0, 15] };
const OVR = { growth: [-.5, .5], margin: [-.6, .6], multiple: [.5, 80], multipleX: [-.9, 4], refi: [-.05, .2], sent: [-1, 1] };
const clean = (o, spec) => { const r = {}; for (const k in spec) if (o?.[k] != null && o[k] !== '') { const v = numIn(o[k], 0, ...spec[k]); if (v == null) return null; r[k] = v; } return r; };

// opts: { years, scenario, policy:{capex,cost,rnd,pay,bb,lev,relever:false}, overrides:{growth (pts/yr), margin (pts, phased over a year),
//   multiple (absolute EV/EBITDA) | multipleX (fractional change), refi (extra coupon on refinancings)},
//   deal:{ debt:[{amt,kind,rank,T,fix,cpn,name}], repay:[debtIds], cash (net cash in or out), shares (issued), synergies (run-rate EBITDA), phase (years), fees, acquire: coId } }
// Mirrors closeQuarter() and financing() in company.js line by line, with chance replaced by expectation. The company
// closes its books on its own calendar: the first projected quarter pays interest from the day each tranche was last
// paid to (paidTo) up to that close, plus anything still owed on paper already redeemed, and later ones pay 65 days.
// Fees and one-offs spent at a close reach the income statement, and the tax bill, a quarter later.
export function projectCompany(S, coId, opts = {}) {
  let co = S.cos[coId]; if (!co) return bad('No such company.'); if (co.status === 'dead') return bad(`${co.name} no longer exists, which limits the upside.`); if (closedBook(S, coId)) return bad(closedBook(S, coId)); co = asKnown(S, co);
  opts ||= {}; const Y = numIn(opts.years, 5, .25, 12), sc = resolveScenario(opts.scenario), pol = clean(opts.policy, POL), ov = clean(opts.overrides, OVR);
  if (Y == null) return bad('Over how many years?'); if (!sc) return bad('No such scenario.'); if (!pol || !ov) return bad('Those assumptions are not numbers.');
  const M = detMacro(S, sc, Math.ceil(Y * 4) / 4), Q = Math.round(M.T / 13), bs = basis(S, co), relever = opts.policy?.relever !== false && !co.mg.manual;
  const was = DAYS_QTR - toClose(S, co); // days of the quarter gone
  const mine = {}, C = { ...co, ac: { ...co.ac }, port: { ...co.port }, cf: {}, segs: co.segs.map((s) => ({ ...s })), debt: [], mg: { ...co.mg, ...pol } }, notes = [], breaks = [], sched = [];
  const track = (D, i) => { mine[D.id] = D; C.debt.push(D.id); sched.push({ id: D.id, name: D.name, kind: D.kind, rank: D.rank, from: i, mat: D.mat, matLabel: fmtMY(S, D.mat), fix: D.fix, cpn: D.cpn, face0: D.face, faces: Array(i).fill(0), px: [], end: null }); return D; };
  for (const D of debtsOf(S, co)) track({ ...D }, 0);
  const bind = (V) => { V.cos[coId] = C; Object.assign(V.debts, mine); return V; }, gone = (id, how, i) => { C.debt = C.debt.filter((x) => x !== id); const r = sched.find((x) => x.id === id); if (r) r.end = { i, how }; delete mine[id]; };
  const own = root(S, coId) === 'P', full = co.port.opt.length + co.port.swp.length + co.port.fut.length > 0; let V = bind(viewAt(S, M, 0, 0, full)), syn = 0, synT = 1.5, seq = 0, nol = co.nol, flow = co.flow, stub = owedBy(co), carry = co.qx.one + co.qx.inv - co.qx.fee;
  const nc = toClose(S, co), since = (D) => clamp((S.day + nc - paidTo(S, D)) / DAYS_YR, 0, 5); for (const i of C.debt) mine[i].d1 = since(mine[i]);
  const borrow = (sp, i, label) => { // price a tranche against the pro forma structure and add it
    const q = quoteDebt(V, C, sp), cpn = sp.cpn ?? Math.min(q.cpn, sp.fix === false ? .12 : .16) + (ov.refi || 0);
    const D = track({ id: `${coId}~${++seq}`, co: coId, kind: sp.kind, name: sp.name || label, rank: sp.rank, silo: null, guar: null, claimX: 1, face: sp.amt, commit: 0, fix: sp.fix !== false, cpn, issued: V.day, mat: V.day + Math.round((sp.T || 6.5) * DAYS_YR), amort: sp.kind === 'TL' ? .01 : 0, callDay: V.day + (sp.kind === 'NOTE' ? 520 : 130), callPrem: sp.kind === 'NOTE' ? .03 : .01, pik: false, conv: null, docs: {}, holders: {}, px: 1, hist: [] }, i); if (!i) D.d1 = nc / DAYS_YR;
    V.debts[D.id] = D; return { D, q };
  };
  const dl = opts.deal;
  if (dl) { // closed on day one, before the first projected quarter
    const T = dl.acquire && S.cos[dl.acquire] ? asKnown(S, S.cos[dl.acquire]) : null; if (dl.acquire && (!T || T.status === 'dead' || T.id === coId)) return bad('No such target.'); if (T && closedBook(S, T.id)) return bad(closedBook(S, T.id));
    for (const k of ['cash', 'shares', 'synergies', 'phase', 'fees']) if (dl[k] != null && !Number.isFinite(+dl[k])) return bad('The deal terms are not numbers.');
    if (T) { const eq = { ...C.port.eq }; delete eq[T.id]; C.port.eq = eq; // shares already held cancel on consolidation
      const aT = T.ac; for (const k in aT) if (k !== 'wk') C.ac[k] = (C.ac[k] || 0) + (aT[k] || 0); C.fat = mixFat(C, T.segs, fatOf(T)); for (const s of T.segs) C.segs.push({ ...s }); for (const k of ['ppe', 'nwc', 'intang', 'otherL', 'cash']) C[k] += T[k]; nol += T.nol; for (const D of debtsOf(S, T)) if (!(dl.repay || []).includes(D.id)) track({ ...D, co: coId, d1: since(D) }, 0); else { C.cash -= D.face; stub += D.face * accrued(S, D); } Object.assign(V.debts, mine); notes.push({ i: 0, t: `${T.name} consolidated from day one, with its debts.` }); }
    for (const id of dl.repay || []) if (mine[id]) { C.cash -= mine[id].face; stub += mine[id].face * accrued(S, S.debts[id]); gone(id, 'repaid at closing', 0); }
    C.cash += (+dl.cash || 0) - (+dl.fees || 0); C.shares = Math.max(1e-6, C.shares + (+dl.shares || 0)); syn = +dl.synergies || 0; synT = Math.max(.25, +dl.phase || 1.5);
    const fresh = (dl.debt || []).map((sp) => ({ sp, amt: numIn(sp?.amt, 0, 0, 1e7) })).filter((x) => x.amt > 1e-9); C.cash += sum(fresh, (x) => x.amt); // lenders price the company as it will stand once the money has gone where it is going
    for (const { sp, amt } of fresh) { const { D, q } = borrow({ kind: 'TL', rank: RANK.L1, T: 7, fix: false, use: 'out', ...sp, amt }, 0, `New ${sp.kind === 'NOTE' ? 'notes' : 'term loan'}`); if (!q.ok) notes.push({ i: 0, t: `${D.name}: ${q.why}`, bad: true }); }
  }
  C.owed = stub > 0 ? { ST: stub } : null;
  const mg0 = C.segs.map((s) => s.mgn), hq = () => hqCost(C), hist = co.q.slice(-4).map((q) => q.ebitda), niH = co.q.slice(-3).map((q) => q.ni), rows = [], tag = co.tag, adj = (t) => (ov.margin || 0) * Math.min(1, t), e0 = trueEbitda(C);
  while (hist.length < 4) hist.unshift(e0 / 4);
  if (dl?.acquire) for (let i = 0; i < 4; i++) hist[i] = Math.max(hist[i], e0 / 4);
  const face = () => sum(C.debt, (i) => mine[i].face), price = (t) => { // value the company at a quarter end
    refreshLiquidity(V, C); const k = capital(V, C), ttm = sum(hist.slice(-4)); let EV = k.EV;
    if (ov.multiple) EV = ov.multiple * Math.max(ttm, 0); else if (ov.multipleX) EV *= 1 + ov.multipleX;
    const val = Math.max(k.V - k.EV + EV, .02 * EV + 1e-6), st = co.status === 'ch11'; C.h = st ? 1 : hazard(V, val, k.D, k.vol, C.liq); repriceDebt(V, C, { ...k, EV, V: val });
    const E = st ? equityValue(val, k.D * 1.08, k.vol) * .16 : Math.max(equityValue(val, k.D, k.vol), val * .0015); return { EV, V: val, D: k.D, inv: k.inv, ub: k.ub, E, px: Math.max(.01, E / C.shares * Math.exp(flow) * tapeGap(off, t)), ttm };
  };
  let off = 1; const p0 = price(0); if (!dl && !ov.multiple && !ov.multipleX) { if (co.status !== 'ch11') off = co.px / p0.px; p0.px = co.px; }
  const bal = () => ({ cash: C.cash, nwc: C.nwc - carry, ppe: C.ppe, intang: C.intang, otherL: C.otherL, shares: C.shares }), ratios = (r, P, eb, it) => {
    const sec = sum(C.debt, (i) => (mine[i].rank < 40 ? mine[i].face : 0)), e = Math.max(P.ttm, 1e-6), rc = sum(C.debt, (i) => (mine[i].kind === 'RCF' ? Math.max(0, mine[i].commit - mine[i].face) : 0));
    return Object.assign(r, bal(), { invst: P.inv, ub: P.ub, debt: P.D, netDebt: P.D - C.cash, eq: C.cash + C.nwc - carry + C.ppe + C.intang + P.inv - P.D - C.otherL + (C.taxDue || 0), ttm: P.ttm, lev: P.D / e, netLev: (P.D - C.cash) / e, secLev: sec / e, cov: it > 1e-9 ? eb / it : 99, h: C.h, liqx: C.liq, liq: C.cash + rc, ev: P.EV, evx: P.EV / e, eqv: P.E, mcap: P.px * C.shares, px: P.px, rat: RATINGS[shadowNotch(V, { ...C, segs: C.segs })] });
  };
  const e1 = trueEbitda(C), i1 = sum(C.debt, (i) => mine[i].face * effCpn(V, mine[i]));
  rows.push(ratios({ i: 0, t: 0, d: S.day, label: 'Now', rev: coRev(C) / 4, ebitda: e1 / 4, margin: e1 / Math.max(coRev(C), 1e-9), surv: 1 }, p0, e1, i1)); for (const r of sched) { r.faces.push(r.end ? 0 : mine[r.id].face); r.px.push(mine[r.id]?.px ?? 0); }
  let surv = 1;
  for (let q = 1; q <= Q; q++) {
    let rev = 0, eb = 0, bill = 0; const segR = C.segs.map(() => [0, 0]);
    for (let w = 0; w < 13; w++) { // thirteen weeks of trading along the expected path
      const t = (q - 1) * 13 + w + 1, W = 1 / 52, m = weekMac(S, M, t), yr = t / 52; bill += cutBill(C.segs, C.mg, W, fatOf(C)); C.fat = fatStep(C, C.mg, W);
      C.segs.forEach((s, j) => {
        s.rev *= Math.max(.9, 1 + (segGrowth(m, C, s) + (ov.growth || 0)) * W); s.g += ((s.q - .5) * OUTLOOK.pull - s.g) * OUTLOOK.k * W;
        mg0[j] += (mgnTarget(m, C, s) - mg0[j]) * EASE; s.mgn = clamp(mg0[j] + adj(yr) + (j ? 0 : syn * Math.min(1, yr / synT) / Math.max(s.rev, 1e-6)), -.5, .85); heal(s);
        s.q = clamp(s.q + drift(s.q, C.mg, C.ceo, C.fat) * W, .03, .98);
        rev += s.rev * W; eb += s.rev * s.mgn * W; segR[j][0] += s.rev * W; segR[j][1] += s.rev * s.mgn * W;
      });
    }
    const day = S.day + nc + (q - 1) * DAYS_QTR, y0 = cashYield(V); eb -= rev * hq(); V = bind(viewAt(S, M, q * 13, 0, full)); C.rd = V.day % DAYS_QTR; if (C.taxDue) { C.otherL -= Math.min(C.taxDue, C.otherL); C.taxDue = 0; } flow *= Math.exp(-DAYS_YR / TAPE.days / 4); C.sent = co.sent * Math.exp(-TAPE.k * q / 4) + (ov.sent || 0); // day: the close inside this quarter
    const inv0 = rows.at(-1).invst; if (Object.keys(C.port.eq).length || Object.keys(C.port.debt).length) { remark(S, V, [...Object.keys(C.port.eq), ...Object.keys(C.port.debt).map((i) => S.debts[i]?.co)].filter((x) => x && x !== coId)); bind(V); }
    const R = { i: q, t: q / 4, d: V.day, label: fmtQtr(S, V.day - 1), rev, ebitda: eb, margin: eb / Math.max(rev, 1e-9) }, st = co.status === 'ch11'; hist.push(eb);
    // income statement
    R.da = Math.min(C.ppe, sum(C.segs, (s) => s.rev * IND[s.ind].da) * .1 + C.ppe / depLife(C.ind) * .15) + C.intang * .004; R.ebit = eb - R.da;
    let int = stub, pik = 0; stub = 0; for (const i of C.debt) { const D = mine[i], c = st && D.rank >= 10 ? 0 : D.face * effCpn(V, D) * (D.d1 ?? .25) + (D.kind === 'RCF' ? Math.max(0, D.commit - D.face) * .00125 : 0); delete D.d1; int += c; if (D.pik) { pik += c; D.face += c; } }
    R.int = int; const pi = portIncome(S, C), cy = Math.max(0, C.cash) * (y0 + cashYield(V)) / 2, ci = q === 1 && co.ac.ci != null ? co.ac.ci + cy * nc / DAYS_YR : cy / 4; R.inc = ci + pi.int + pi.div; R.one = carry - bill; carry = 0;
    R.ebt = R.ebit - int + R.inc + R.one; const base = R.ebt + int - Math.min(int, Math.max(0, eb) * .30 + ci + pi.int) - pi.div * .5; let txb = base; if (base < 0) nol -= base; else { const u = Math.min(nol, base * .8); nol -= u; txb -= u; }
    R.tax = Math.max(0, txb) * TAX; R.ni = R.ebt - R.tax; R.eps = R.ni / C.shares;
    // cash flow
    R.dnwc = (sum(C.segs, (s) => s.rev * IND[s.ind].nwc) - C.nwc) * .5; C.nwc += R.dnwc; R.capex = sum(C.segs, (s) => s.rev * IND[s.ind].cap) * .25 * C.mg.capex * (C.liq < .8 ? .6 : 1);
    R.cfo = eb - bill - R.dnwc + R.inc - R.tax - (int - pik); R.fcf = R.cfo - R.capex; C.cash += R.fcf; C.ppe += R.capex - Math.min(C.ppe, R.da - C.intang * .004); C.intang *= .996;
    Object.assign(R, { div: 0, bb: 0, eqi: 0, repaid: 0, issued: 0, fees: 0 });
    const mc = minCash(C), run = fcfRun(V, C), reserve = mc * 2 + (tag === 'cash' ? Math.max(0, eb) * 6 : 0) + Math.max(0, -run) * .5, rcf = C.debt.map((i) => mine[i]).find((d) => d.kind === 'RCF'), lastPx = rows.at(-1).px;
    const raise = (need, why) => { // emergency money, in the order management would try it. Where the player is in charge nobody sells shares without asking
      for (const priv of [false, true]) { const sp = { kind: 'TL', rank: RANK.L1, amt: need * 1.3, T: priv ? 4 : 5, fix: false, priv }, qd = quoteDebt(V, C, sp); if (qd.ok) { borrow(sp, q, `${priv ? 'Private credit' : 'Term loan'} raised ${R.label}`); C.cash += sp.amt * (1 - qd.fee); R.issued += sp.amt; R.fees += sp.amt * qd.fee; notes.push({ i: q, t: `${R.label}: borrows ${money(sp.amt)} at ${pct(qd.all)} to cover ${why}.` }); return true; } }
      if (co.status === 'public' && !own && need < lastPx * C.shares * .35 && lastPx > .4) { const x = need * 1.2, v = x / (lastPx * C.shares), d = clamp(OFFER.floor + OFFER.slope * v, OFFER.floor, OFFER.cap); C.shares += x / (lastPx * (1 - d) * .955); flow += supply(Math.log1p(v)); C.cash += x; R.eqi += x; notes.push({ i: q, t: `${R.label}: sells ${money(need * 1.2)} of stock to cover ${why}.`, bad: true }); return true; }
      return false;
    }, stuck = (D, amt, why) => { breaks.push({ i: q, label: R.label, name: D?.name || 'Liquidity', amt, why }); notes.push({ i: q, t: `${R.label}: ${D ? D.name + ' cannot be refinanced' : 'cash runs out'} (${why}). The table assumes creditors extend at ${pct(PENAL)}; they are not obliged to.`, bad: true }); if (D) { D.mat = V.day + 520; D.cpn = PENAL; D.fix = true; } };
    const draw = (amt) => { const x = rcf && mine[rcf.id] ? clamp(amt, 0, Math.max(0, rcf.commit - rcf.face)) : 0; if (x > 0) { rcf.face += x; C.cash += x; R.issued += x; } return x; }, retire = (D, x) => { x = Math.min(x, D.face, 1e12); if (x <= 0) return 0; D.face -= x; C.cash -= x; R.repaid += x; return x; };
    if (!st) {
      if (C.cash < mc) { draw(mc * 2 - C.cash); if (C.cash < mc && !raise(mc * 3 - C.cash, 'a cash shortfall') && C.cash < 0) { stuck(null, -C.cash, 'no lender or shareholder will fund it'); borrow({ kind: 'TL', rank: RANK.L1, amt: mc - C.cash, T: 2, fix: true, cpn: PENAL }, q, 'Rescue financing (assumed)'); R.issued += mc - C.cash; C.cash = mc; } }
      for (const i of [...C.debt]) { const D = mine[i]; if (D.amort && C.cash > D.face * D.amort / 4 + mc) retire(D, D.face * D.amort / 4); }
      for (const i of [...C.debt]) { // maturities, refinanced about a year early when the market allows
        const D = mine[i], left = D.mat - day; if (left > (D.kind === 'RCF' || C.h < .015 ? 400 : 365)) continue; // weaker credits take a quarter longer to get round to it, on average
        if (D.kind === 'RCF') { if (C.h >= .10 && left >= 80) continue; if (C.h < .22 && V.mac.cr < 4) { D.mat = day + 1170; sched.find((x) => x.id === i).mat = D.mat; D.commit = newLine(D.commit, D.face, trueEbitda(C)); R.fees += D.commit * .004; C.cash -= D.commit * .004; } else if (left < 66) { if (D.face > 0 && C.cash - D.face <= mc) stuck(D, D.face, 'revolver lenders decline to renew'); else { retire(D, D.face); gone(i, 'expired', q); } } continue; }
        if (C.cash > D.face * 1.02 + reserve) { retire(D, D.face); gone(i, 'repaid from cash', q); continue; }
        const cut = Math.max(0, Math.min(C.cash - reserve, D.face * .3)), amt = D.face - cut; if (amt < 1e-6) continue; let sp = { kind: D.kind === 'CONV' ? 'NOTE' : D.kind, rank: D.rank, amt, T: 6.5, fix: D.fix, replaces: [i], use: 'out' }, qd = quoteDebt(V, C, sp);
        if (!qd.ok) { const s2 = { ...sp, kind: 'TL', fix: false, priv: true, T: 5, rank: Math.min(D.rank, RANK.L2) }, q2 = quoteDebt(V, C, s2); if (q2.ok) { sp = s2; qd = q2; } }
        if (qd.ok) { const was = effCpn(V, D); gone(i, 'refinanced', q); retire(D, D.face); const N = borrow(sp, q, `${D.name.replace(/ due.*/, '')} due ${yearOf(S, V.day + sp.T * DAYS_YR)}`).D; C.cash += amt * (1 - qd.fee); R.issued += amt; R.fees += amt * qd.fee; notes.push({ i: q, t: `${R.label}: ${D.name} refinanced at ${pct(effCpn(V, N))}, against ${pct(was)} before${sp.priv ? ', in the private market' : ''}.` }); }
        else if (left < 135) stuck(D, D.face, qd.why.replace(/\.$/, ''));
      }
      if (rcf && mine[rcf.id] && C.cash > reserve) retire(rcf, Math.min(rcf.face, C.cash - reserve));
      if (!co.mg.manual || pol.pay != null) { // dividends: smoothed toward the payout target, cut when they must be
        const last = niH.slice(-3), tgt = Math.max(0, sum(last) * 4 / Math.max(1, last.length)) * C.mg.pay / C.shares;
        if (pol.pay != null) C.div += (tgt - C.div) * .5; else if (C.div > 0 && (run < C.div * C.shares * .55 && C.cash < reserve * 1.6 || C.h > .12)) C.div = C.h > .12 || run < 0 ? 0 : C.div * .5; else if (last.length > 2 && day % DAYS_YR < DAYS_QTR && tgt > C.div * 1.04 && run > tgt * C.shares && C.h < .06) C.div += (tgt - C.div) * .5;
        const x = Math.min(C.div / 4 * C.shares, Math.max(0, C.cash - mc * .5)); C.cash -= x; R.div = x;
      }
      const due = C.h > .03 ? sum(C.debt, (i) => (mine[i].mat - day < DAYS_YR * 2 ? mine[i].face : 0)) : 0, e = Math.max(trueEbitda(C), .01), lev = face() / e, spare = C.cash - reserve * 1.3 - due; // a stressed company keeps what it will owe within two years
      if (spare > coRev(C) * .01 && (!co.mg.manual || opts.policy)) {
        if (lev > C.mg.lev * 1.1 || C.h > .03) { let x = spare * .7; for (const D of C.debt.map((i) => mine[i]).filter((d) => d.kind === 'TL' && day >= d.callDay).sort(by((d) => -effCpn(V, d)))) if (x > 0) x -= retire(D, x); } // loans in their call protection wait
        else if (C.mg.bb > .05 && co.status === 'public') { const x = Math.min(spare * C.mg.bb, lastPx * C.shares * .025); C.shares -= x / (lastPx * 1.006); C.cash -= x; R.bb += x; }
      }
      const lbo = tag === 'lbo'; // managers under target leverage re-lever, eventually; booked at its expected value
      if (relever && lev < C.mg.lev * (lbo ? .9 : .78) && C.h < (lbo ? .06 : .025) && V.mac.cr < 1.5 && e > 5) {
        const amt = Math.min((C.mg.lev * 1.05 - lev) * e, lastPx * C.shares * (lbo ? .4 : .2)) * (lbo ? .3 : .2) * clamp(1.6 - V.mac.cr * .6, .2, 1.2);
        if (amt > 1) { const ig = C.h < .015, x = C.debt.map((i) => mine[i]).find((d) => d.asm); if (x) { x.face += amt; } else borrow({ kind: ig ? 'NOTE' : 'TL', rank: ig ? RANK.UN : RANK.L1, amt, T: 8, fix: ig }, q, 'Assumed re-levering to target').D.asm = true; const f = amt * feeOf(C.h); R.issued += amt; R.fees += f; C.cash += amt - f; if (lbo) { C.cash -= amt * .5; R.div += amt * .5; } else if (co.status === 'public') { const b = amt * .7; C.shares -= b / (lastPx * 1.006); C.cash -= b; R.bb += b; } if (!notes.some((n) => n.rl)) notes.push({ i: q, rl: true, t: `Management is assumed to drift back toward its ${xmult(C.mg.lev)} leverage target, spending the proceeds on shareholders.` }); }
      }
      R.fcfe = R.fcf + R.issued - R.repaid;
    }
    niH.push(R.ni); carry = -R.fees; // what this close spent on financing is next quarter's expense
    for (const i of [...C.debt]) if (mine[i].face < 1e-6 && mine[i].kind !== 'RCF') gone(i, 'repaid', q);
    Object.assign(C, { rd: co.rd, owed: null, nol, qx: { int: 0, div: 0, inv: 0, one: 0, fee: R.fees }, ac: { rev: 0, ebitda: 0, cx: 0, wk: 0, ci: Math.max(0, C.cash) * cashYield(V) * was / DAYS_YR } }); // the books are shut for the length of the close (nothing unbooked), and then the next quarter is as far along as this one is today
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
const portIncome = (S, e) => { let int = 0, div = 0, ex = 0; for (const k in e.port.muni) { const b = S.muni?.bd[k]; if (b && !b.stop) { const x = e.port.muni[k].q * b.cpn / 4; if (b.tx) int += x; else ex += x; } } for (const k in e.port.debt) { const D = S.debts[k]; if (D && !D.pik) int += e.port.debt[k].q * effCpn(S, D) / 4; } for (const k in e.port.gov) int += e.port.gov[k].q * (S.govs[k]?.cpn || 0) / 4; for (const k in e.port.eq) div += e.port.eq[k].q * (S.cos[k]?.div || 0) / 4; return { int, div, ex }; }; // ex: exempt interest, which nobody taxes

// The same company under every scenario: one line per scenario for the comparison chart and its table.
export function scenarioGrid(S, coId, o = {}) {
  const ids = Array.isArray(o?.ids) ? o.ids.filter((i) => Object.hasOwn(SCENARIOS_F, i)) : Object.keys(SCENARIOS_F), rows = []; let base = null; if (!ids.length) return bad('No such scenario.');
  for (const id of ids) { const p = projectCompany(S, coId, { ...o, scenario: id }); if (!p.ok) return p; const l = (k) => p.q.map((r) => ({ x: r.t, label: r.label, y: r[k] })), z = p.q.at(-1); if (id === 'consensus') base = p.sum.px1; rows.push({ id, name: SCENARIOS_F[id].name, tone: SCENARIOS_F[id].tone, px: l('px'), ebitda: l('ttm'), lev: l('lev'), px1: z.px, irr: p.sum.irr, ebitda1: z.ttm, lev1: z.lev, peakLev: p.sum.peakLev, minCov: p.sum.minCov, minLiq: p.sum.minLiq, pd: p.sum.pd, breaks: p.breaks }); }
  for (const r of rows) r.vs = base ? r.px1 / base - 1 : null; return { ok: true, co: coId, name: S.cos[coId].name, rows, msg: `${S.cos[coId].name} is worth between ${fpx(Math.min(...rows.map((r) => r.px1)))} and ${fpx(Math.max(...rows.map((r) => r.px1)))} at the horizon, depending on whom one believes.` };
}
const lc = (t) => { const x = t.split(',')[0]; return /^[A-Z]{2}/.test(x) ? x : x.charAt(0).toLowerCase() + x.slice(1); };
// Tornado chart: which single assumption moves the projected share price most? Each is pushed down and up.
export function tornado(S, coId, o = {}) {
  const co = S.cos[coId], b = projectCompany(S, coId, { years: 3, ...o }); if (!b.ok) return b; const sc = resolveScenario(o.scenario), mg = { ...co.mg, ...o.policy }, tilt = (k, v) => { const s = { ...sc, name: sc.name, id: 'tilt' }, a = sc[k] || [0, .5, 30, 1]; s[k] = [a[0] + v, a[1] || .5, 30, 1]; return { scenario: s }; }, ovr = (k, v) => ({ overrides: { ...o.overrides, [k]: (o.overrides?.[k] || 0) + v } });
  const cm = Object.entries(co.segs.reduce((m, s) => { for (const c in IND[s.ind].cmd) m[c] = (m[c] || 0) + s.rev * IND[s.ind].cmd[c]; return m; }, {})).sort(by((x) => -Math.abs(x[1])))[0], cmdT = (v) => ({ scenario: { ...sc, id: 'tilt', cmd: { ...sc.cmd, [cm[0]]: [(pickFor(sc.cmd, cm[0], CMD[cm[0]].grp)?.[0] || 0) + v, .5, 30, 1] } } });
  const D = [['Growth, 2 points a year', ovr('growth', -.02), ovr('growth', .02)], ['EBITDA margin, 2 points', ovr('margin', -.02), ovr('margin', .02)], ['Valuation multiple, 10%', { overrides: { ...o.overrides, multipleX: -.1 } }, { overrides: { ...o.overrides, multipleX: .1 } }], ['Interest rates, 100 bp', tilt('rates', -.01), tilt('rates', .01)], ['Credit spreads, 40%', tilt('cr', -.4), tilt('cr', .4)], ['Equity risk appetite, 15%', tilt('mkt', -.15), tilt('mkt', .15)], ['Economic growth, 1 point', tilt('gdp', -.01), tilt('gdp', .01)], ['Capital spending, 25%', { policy: { ...o.policy, capex: mg.capex * .75 } }, { policy: { ...o.policy, capex: mg.capex * 1.25 } }], ['Leverage target, one turn', { policy: { ...o.policy, lev: Math.max(0, mg.lev - 1) } }, { policy: { ...o.policy, lev: mg.lev + 1 } }], ...(cm ? [[`${CMD[cm[0]].name}, 30%`, cmdT(-.3), cmdT(.3)]] : [])];
  const rows = D.map(([label, lo, hi]) => { const a = projectCompany(S, coId, { years: 3, ...o, ...lo }), c = projectCompany(S, coId, { years: 3, ...o, ...hi }); return { label, lo: a.sum.px1, hi: c.sum.px1, dLo: a.sum.px1 / b.sum.px1 - 1, dHi: c.sum.px1 / b.sum.px1 - 1, span: Math.abs(c.sum.px1 - a.sum.px1) }; }).sort(by((r) => -r.span));
  return { ok: true, co: coId, base: b.sum.px1, years: b.years, rows, msg: `What matters most at ${co.name} is ${lc(rows[0].label)}. What matters least is ${lc(rows.at(-1).label)}, which is where most of the meetings are.` };
}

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
      let b = c, fb = fc, side = 0; const done = (x, e) => ({ ok: true, x, y: e + target, iters: n, jump: Math.abs(e) > 1e-3 * Math.max(1, Math.abs(target)) }); // jump: f steps over the target at x
      for (let j = 0; j < 60 && Math.abs(b - a) > 1e-10 * Math.max(1, Math.abs(b)); j++) {
        const x = Math.abs(fb - fa) < 1e-300 ? (a + b) / 2 : (a * fb - b * fa) / (fb - fa), y = F(x); n++; if (!Number.isFinite(y)) break; if (Math.abs(y) < tol * Math.max(1, Math.abs(target))) return done(x, y);
        if (y * fb < 0) { a = b; fa = fb; side = 0; } else { fa *= side ? .5 : 1; side = 1; } b = x; fb = y;
      }
      const x = Math.abs(F(a)) < Math.abs(F(b)) ? a : b; return done(x, F(x));
    }
    a = c; fa = fc;
  }
  return { ok: false, x: best.x, y: Number.isFinite(best.e) ? target + F(best.x) : null, iters: n, msg: 'No value in that range gets there; the closest is shown.' };
}

// ---------- the reduced-form company ----------
// One company along every macro path, monthly steps, financing at quarter ends. How it is calibrated:
// it is not fitted, it is integrated. Each engine equation (company.js opsWeekly/closeQuarter/
// financing, market.js sentDaily/priceCompany) is replaced by its exact transition over a month, so
// drifts, mean reversions and volatilities are the engine's own constants. Simplifications: new debt
// is priced as r + h(1 - R) with today's recoveries, against the lending limits company.js publishes
// (LEND); nobody bids, sues, strikes or invents anything.
// Trouble goes the way the engine sends it. Boards that see a wall coming attempt an exchange (lmt.js scan),
// and DEAL is the share of attempts that close, fewer the worse the credit, because there is less to offer; boards whose debt is worth
// more than the company may simply file (ch11.js strategic, the same odds). A company that cannot pay or refinance is not automatically dead
// either: RESCUE holds the odds that a first and a second failure end in an extension, with debt barely
// smaller and the shares still alive. The rest go to court, where the common gets absolute-priority value.
// DEAL and RESCUE were fitted to 39 two-year runs of the full engine and checked on 18 more (docs/api).
// Companies the player runs get none of this: those decisions are the player's, and until one is made failure means court.
const RESCUE = [.5, .4], DEAL = (h) => .5 * Math.exp(-6 * (h - .07)), PENAL = LEND.capPriv; // PENAL: what a pro forma charges for an extension nobody has agreed to
// A price that the model cannot account for (a bid on the table, a print it has not caught up with) wears off as order flow does.
const tapeGap = (k, yrs) => k ** Math.exp(-DAYS_YR / TAPE.days * yrs);
let askFee = 0; // the fee on the last quote ask() gave
function ask(D, V, vol, liq, eb, cr, y7, amt, repl, R, turns) { // all-in cost of new money, or -1 if there is none to be had: quoteDebt() for a public deal, then a private one
  const D1 = D + amt - repl, V1 = V + Math.max(0, amt - repl), h = hazardAt(cr, V1, D1, vol, amt > repl * 1.05 ? Math.max(liq, 1.2) : liq), all = y7 + h * (1 - R) + tollAt(cr, h, R);
  if ((D1 > V1 * .3 && D1 > turns * eb) || (eb <= 0 && D1 > V1 * .25)) return -1;
  if (all <= LEND.cap && D1 <= V1 * LEND.ltv && !(cr > 2.5 && h > .035)) { askFee = feeOf(h); return all; }
  if (all + .018 <= LEND.capPriv && D1 <= V1 * LEND.ltvPriv) { askFee = feeOf(h, true); return all + .018; } return -1;
}
// book: monthly marks for a portfolio. After the first year only quarter ends are priced and the months between are drawn in,
// which leaves the ends of the paths alone and halves the time a long projection takes.
const F64 = (a) => Float64Array.from(a);
function coSim(S, co, M, { every = 3, seed = 1, book = false } = {}) {
  co = asKnown(S, co); if (book) every = 1;
  const n = M.n, T = M.T, K = Math.floor(T / every), L = K + 1, dt = M.dt, w = 52 * dt, R = mkRng(seed ^ hash(co.id)), mg = co.mg, ns = co.segs.length, st = co.status === 'ch11';
  const out = { n, K, L, px: new Float64Array(n * L), eb: book ? null : new Float64Array(n * L), lev: book ? null : new Float64Array(n * L), h: new Float64Array(n * L), evd: new Float64Array(n * L), dflt: new Int16Array(n).fill(-1), lme: new Int16Array(n).fill(-1), rec: {} }, own = controls(S, 'P', co.id), boards = !!H.onDistress && !own, saves = F64(boards ? RESCUE : [0, 0]);
  const DS = debtsOf(S, co), nd = DS.length, F0 = F64(DS.map((d) => d.face)), cp0 = F64(DS.map((d) => d.cpn)), fx0 = F64(DS.map((d) => +!!d.fix)), tl0 = F64(DS.map((d) => +(d.kind === 'TL'))), X = nd, f = new Float64Array(nd + 1), c = new Float64Array(nd + 1), mt = new Float64Array(nd + 1), fx = new Uint8Array(nd + 1), rR = F64([...DS.map((d) => clamp(d.rec || .4, .05, 1)), .55]), ri = DS.findIndex((d) => d.kind === 'RCF'), rcM = ri >= 0 ? DS[ri].commit : 0, pik = F64([...DS.map((d) => +!!d.pik), 0]), turns = Math.max(8.5, IND[co.ind].lev * 2.4), nc = toClose(S, co), yr1 = F64([...DS.map((d) => clamp((S.day + nc - paidTo(S, d)) / DAYS_YR, 0, 5)), 0]), owed = owedBy(co), qx0 = co.qx.one + co.qx.inv - co.qx.fee, ci0 = co.ac.ci, call0 = F64(DS.map((d) => Math.max(0, (d.callDay - S.day - nc + DAYS_QTR) / DAYS_YR))), am = F64([...DS.map((d) => d.amort || 0), 0]), ranks = F64([...DS.map((d) => d.rank), co.h < .015 ? RANK.UN : RANK.L1]);
  for (const d of DS) out.rec[d.id] = new Float32Array(n).fill(-1);
  const am1 = (1 - EASE) ** w, aG = Math.exp(-OUTLOOK.k * dt), sG = OUTLOOK.sd * Math.sqrt((1 - aG * aG) / (2 * OUTLOOK.k)), sQ = .035 * Math.sqrt(dt), aS = Math.exp(-TAPE.k * dt), I0 = IND[co.ind], sS = TAPE.sent * I0.vol * Math.sqrt((1 - aS * aS) / (2 * TAPE.k)), kF = DAYS_YR / TAPE.days, aF = Math.exp(-kF * dt), sF = TAPE.flow * (co.small ? TAPE.thin : 1) * Math.sqrt(DAYS_YR * (1 - aF * aF) / (2 * kF));
  const dg = runGrowth(mg, co.ceo) - (st ? .09 : 0), kC = OVERHEAD.bill * OVERHEAD.trim * mg.cost, fats = new Float64Array(T + 1).fill(fatOf(co)); for (let t = 0; t < T; t++) fats[t + 1] = fatStep(co, mg, dt, fats[t]); const hq = hqCost(co), cd = 1 - congDisc(co), beta = assetBeta(co), vb = assetVol({ mac: { vix: 17 } }, co), life = depLife(co.ind), { inv: inv0, ub: ub0 } = capital(S, co), gone = 1 - nc / DAYS_QTR, burn0 = (trueEbitda(co) - fcfRun(S, co)) / 4, mk0 = S.mac.mkt, sm = co.small ? .006 : 0, tagC = co.tag === 'cash', lbo = co.tag === 'lbo', auto = !mg.manual && !st, pub = co.status === 'public', fltr = Math.max(0, 1 - Object.values(co.holders).reduce((a, x) => a + x, 0) / co.shares);
  // The inner loops see flat arrays of numbers and nothing else: companies differ in shape, and an optimiser that meets a new shape starts again.
  const col = (g) => F64(co.segs.map((s) => g(IND[s.ind], s))), noise = (I, s) => .10 + I.vol * .26 + (1 - s.q) * .05, aMult = col((I) => I.mult), aRs = col((I) => I.rs), aFl = col((I) => I.floor * .55), aM = col((I) => I.mgn), aCyc = col((I) => I.cyc), aDa = col((I) => I.da), aCap = col((I) => I.cap), aNw = col((I) => I.nwc), aVc = col((I, s) => (s.vc ? 6 : 0)), aWf = col((I) => .12 * I.mgn * I.mult), aGr = col((I) => I.g * GROW.ind + dg), aSg = col((I) => sG * I.vol), aSr = col((I, s) => noise(I, s) * .35 * Math.sqrt(dt)), aSm = col((I, s) => I.mgn * .30 * noise(I, s) * Math.sqrt((1 - (1 - EASE) ** (2 * w)) / (52 * (1 - (1 - EASE) ** 2)))),
    r0 = col((I, s) => s.rev), m0 = col((I, s) => s.mgn), g0 = col((I, s) => s.g), q0 = col((I, s) => s.q), t0 = col((I, s) => S.ind[s.ind].at ?? tide(S, s.ind)), sz0 = col((I, s) => clamp(.94 + .025 * Math.log10(Math.max(1, s.rev) / 500), .86, 1.08)), dL = co.segs.map((s) => M.ind[s.ind].lvl), dG = co.segs.map((s) => M.ind[s.ind].g), dM = co.segs.map((s) => M.ind[s.ind].m);
  // runMargin and drift are straight lines in quality and in the tide, so two points of each will do
  const zero = -.72 / .56, aK = col((I) => (runMargin(I, .5, 0, mg, co.ceo, 0) - runMargin(I, zero, 0, mg, co.ceo, 0)) / I.mgn), aB = new Float64Array(ns * (T + 1)), dA = fats.map((x) => drift(0, mg, co.ceo, x)), dB = drift(1, mg, co.ceo, 0) - drift(0, mg, co.ceo, 0); co.segs.forEach((s, j) => { const I = IND[s.ind]; for (let t = 0; t <= T; t++) aB[j * (T + 1) + t] = runMargin(I, zero, 0, mg, co.ceo, borne(co, fats[t])) - (st ? I.mgn * .12 : 0); });
  // commodities: x series, margin per unit, what is paid for of it before and after margins have it (valuation.js ahead)
  const cs = co.segs.flatMap((s, j) => Object.keys(IND[s.ind].cmd).map((c) => ({ j, c, b: IND[s.ind].cmd[c] }))), cX = cs.map((z) => M.cmd[z.c]), cB = F64(cs.map((z) => z.b)), cN = F64(cs.map((z) => z.b * lasting(z.c) * AHEAD.now)), cT = F64(cs.map((z) => 1 - (1 - AHEAD.now) * lasting(z.c))), cE = F64(co.segs.map((s, j) => cs.filter((z) => z.j <= j).length)), l0 = F64(co.segs.map((s, j) => sum(cs.filter((z) => z.j === j), (z) => z.b * (1 - (1 - AHEAD.now) * lasting(z.c)) * ((z.b > 0 ? S.cmd[z.c].ap : S.cmd[z.c].ac) ?? cap(z.b, S.cmd[z.c].x))) - MENDS * (s.dent || 0))); // and what is on its way back to a private company's margin (seg.dent), which fades at the same rate
  const sent0 = co.sent, flow0 = co.flow, cash0 = co.cash, sh0 = co.shares, ppe0 = co.ppe, nwc0 = co.nwc, itg0 = co.intang, nol0 = co.nol, div0 = co.div, hz0 = co.h, liq0 = co.liq, px0 = co.px, othL = co.otherL || 0, small = !!co.small, capex = mg.capex, payR = mg.pay, bbR = mg.bb, levT = mg.lev, mL = M.L;
  const nz = ns * 4 + 2, Z = new Float64Array(T * nz), rv = new Float64Array(ns), mgn = new Float64Array(ns), sgG = new Float64Array(ns), sq = new Float64Array(ns), tA = new Float64Array(ns), cA = new Float64Array(ns), mats = F64(DS.map((d) => (d.mat - S.day - nc + DAYS_QTR) / DAYS_YR)), cl = new Float64Array(nd + 1), tl = new Uint8Array(nd + 1), { short: vS, lvl: vL, crL: vC, mkt: vM, vix: vV, infl: vI, gdp: vG, gap: vP } = M.v, vN = M.neutral, tp = M.tp; // mats, cl: years left at a close, and when each loan may first be repaid
  // The quarter closes; the treasurer does what treasurers do. Kept out of the monthly loop, which then stays as fast as it can be made.
  // Q: 0 cash, 1 shares, 2 order flow, 3 liquidity, 4 failed, 5 what the shares fetched, 6 debt, and what only this function reads: fixed and
  // working capital, intangibles, tax losses, dividend, average income and how many quarters are in it, the revolver, rescues, fees to expense, no new deal before, cash the quarter brought in, and what of its EBITDA went elsewhere
  const Q = new Float64Array(20), close = (i, t, p, ev, eb, rev, vol, cr, short, nu, inv, revA, ebA, h, pxL) => {
    let cash = Q[0], sh = Q[1], flow = Q[2], liq = Q[3], dead = false, scar = 0, D = Q[6], ppe = Q[7], nwc = Q[8], itg = Q[9], nol = Q[10], div = Q[11], ni4 = Q[12], nn = Q[13], avail = Q[14], tries = Q[15], carry = Q[16], vt = Q[17];
    const swap = (t, mc) => { // extend everything due inside two years, at a price, with new money on top. Returns the new debt
      if (out.lme[i] < 0) out.lme[i] = t; for (let j = 0; j <= nd; j++) { if (f[j] > 0 && mt[j] < 2) mt[j] = 3; if (f[j] > 0 && !(j === ri)) c[j] += .0125; } if (ri >= 0 && mt[ri] < 1) mt[ri] = 2.5;
      const x = cash < mc ? mc * 2 - cash : 0; if (x) { f[X] += x; c[X] = Math.max(c[X], .11); cash += x; } return x;
    };
      const rQ = revA * .25 / 3, eQ = ebA * .25 / 3, mc = rev * .012 + .3; let it = t === 3 ? owed : 0, pk = 0, need = 0, fee = 0, itY = 0;
      for (let j = 0; j <= nd; j++) { mt[j] -= .25; const y = f[j] * (fx[j] ? c[j] : short + c[j]), a = y * (t === 3 ? yr1[j] : .25); it += a; if (pik[j]) { f[j] += a; pk += a; } else itY += y; need += mt[j] < 1 ? f[j] : f[j] * am[j]; }
      if (ri >= 0) it += Math.max(0, avail - f[ri]) * .00125;
      let da0 = 0, cx0 = 0, nw = 0; for (let j = 0; j < ns; j++) { const r = rv[j]; da0 += r * aDa[j]; cx0 += r * aCap[j]; nw += r * aNw[j]; }
      const da = Math.min(ppe, da0 * .1 + ppe / life * .15), ic = t === 3 && ci0 != null ? ci0 + Math.max(0, cash) * Math.max(0, short - .004) * nc / DAYS_YR : Math.max(0, cash) * Math.max(0, short - .004) * .25, ebt = eQ - da - itg * .004 - it + ic + carry, bs = ebt + it - Math.min(it, Math.max(0, eQ) * .3 + ic); let tb = bs; if (bs < 0) nol -= bs; else { const u = Math.min(nol, bs * .8); nol -= u; tb -= u; }
      const tax = Math.max(0, tb) * TAX, dn = (nw - nwc) * .5, cpx = cx0 * .25 * capex * (liq < .8 ? .6 : 1), ni = ebt - tax; nwc += dn; cash += eQ - dn + ic - tax - cpx - it + pk; Q[18] = eQ - dn + ic - tax - cpx - it; Q[19] = eQ - Q[18]; ppe += cpx - da; itg *= .996; ni4 = nn ? ni4 + (ni - ni4) / Math.min(3, ++nn) : (nn = 1, ni);
      const run = eb - cx0 * capex - itY - Math.max(0, (eb - ppe / life - itY) * TAX), resv = mc * 2 + (tagC ? Math.max(0, eb) * 1.5 : 0) + Math.max(0, -run) * .5, yq = t / 12, y7 = nu + (short - nu) * .303 + (tp + vL[p]) * .753 + sm + .0015, yS = y7 + .0045 * cr, yU = y7 + .006 * cr, V = Math.max(ev + cash + inv - othL, .02 * ev); let fail = false; carry = 0; // last quarter's fees have now been expensed
      if (cash < mc) { if (ri >= 0) { const x = Math.min(avail - f[ri], mc * 2 - cash); if (x > 0) { f[ri] += x; cash += x; D += x; } } if (cash < mc) { const nd1 = mc * 3 - cash, x = nd1 * 1.3, a = ask(D, V, vol, liq, eb, cr, yS, x, 0, .6, turns); if (a > 0) { c[X] = (c[X] * f[X] + a * x) / (f[X] + x); f[X] += x; D += x; cash += x * (1 - askFee); fee += x * askFee; tl[X] = 1; cl[X] = yq + .5; } else if (pub && !own && nd1 < pxL * sh * .35 && pxL > .4) { const y = nd1 * 1.2, v = y / (pxL * sh), d = clamp(OFFER.floor + OFFER.slope * v, OFFER.floor, OFFER.cap); sh += y / (pxL * (1 - d) * .955); cash += y; flow += supply(Math.log1p(v)); } else if (cash < 0) fail = true; } }
      for (let j = 0; j < nd && !fail; j++) {
        if (am[j] && cash > f[j] * am[j] * .25 + mc) { const x = f[j] * am[j] * .25; f[j] -= x; cash -= x; D -= x; }
        if (mt[j] > 1.54 || (f[j] <= 0 && j !== ri)) continue;
        if (j === ri) { if (h >= .1 && mt[j] >= .31) continue; if (h < .22 && cr < 4) { mt[j] = 4.5; avail = newLine(avail, f[j], eb); cash -= avail * .004; fee += avail * .004; } else if (mt[j] < .26) { if (cash - f[j] > mc || f[j] <= 0) { cash -= f[j]; D -= f[j]; f[j] = 0; avail = 0; mt[j] = 99; } else fail = true; } continue; }
        if (cash > f[j] * 1.02 + resv) { cash -= f[j]; D -= f[j]; f[j] = 0; continue; } if (mt[j] > 1.154 && h >= .015 && rnd(R) < .4) continue;
        const pay = Math.max(0, Math.min(cash - resv, f[j] * .3)), a = ask(D, V, vol, liq, eb, cr, ranks[j] < 40 ? yS : yU, f[j] - pay, f[j], rR[j], turns); if (a > 0) { const x = f[j] - pay; D -= pay; cash -= pay + x * askFee; fee += x * askFee; f[j] = x; c[j] = a; fx[j] = 1; mt[j] = 6.5; cl[j] = yq + (tl[j] ? .5 : 2); } else if (mt[j] < .52) fail = true;
      }
      let file = false; if (!fail && boards && h > .07) { // boards that see it coming: an exchange before the wall (lmt.js scan), or a filing once the debt is worth more than the company (ch11.js strategic)
        let wall = 0; for (let j = 0; j < nd; j++) if (mt[j] < 1.54) wall += f[j]; const near = wall > cash * .8 || liq < 1.1;
        if ((near || h > .16) && t >= vt && rnd(R) < (near ? .83 : .49)) { vt = t + 9; if (rnd(R) < DEAL(h)) D += swap(t, mc); }
        if (h > .15 && V < D && liq < 3.5 && rnd(R) < .05 + .75 * (1 - V / D) + (liq < 1 ? .1 : 0)) fail = file = true;
      }
      if (fail && !file && rnd(R) < (saves[tries] ?? 0)) { tries++; fail = false; D += swap(t, mc); }
      if (fail) { dead = true; out.dflt[i] = t; { const wf = waterfall(S, co, { ev: ev * .9, cash: Math.max(0, cash) * .5, admin: ev * .045, debts: DS.map((d, j) => ({ ...d, face: f[j] })).concat(f[X] > 0 ? [{ id: '_x', rank: ranks[X], face: f[X] }] : []).filter((d) => d.face > 0) }); for (const id in wf.rec) if (out.rec[id]) out.rec[id][i] = wf.rec[id]; scar = wf.eq * .8 / sh; } }
      else if (auto) {
        if (ri >= 0 && f[ri] > 0 && cash > resv) { const x = Math.min(f[ri], cash - resv); f[ri] -= x; cash -= x; D -= x; }
        const tg = Math.max(0, ni4 * 4) * payR / sh; if (div > 0 && (run < div * sh * .55 && cash < resv * 1.6 || h > .12)) div = h > .12 || run < 0 ? 0 : div * .5; else if (t % 12 === 0 && tg > div * 1.04 && run > tg * sh && h < .06) div += (tg - div) * .5;
        cash -= div * .25 * sh; const e = Math.max(eb, .01); let lev = D / e, due = 0; if (h > .03) for (let j = 0; j <= nd; j++) if (mt[j] < 2) due += f[j]; const spare = cash - resv * 1.3 - due;
        if (spare > rev * .01) { if (lev > levT * 1.1 || h > .03) { let x = spare * .7; for (let g = 0; g <= nd && x > 0; g++) { let j = -1, w = -1; for (let i = 0; i <= nd; i++) if (tl[i] && f[i] > 0 && cl[i] <= yq) { const r = fx[i] ? c[i] : short + c[i]; if (r > w) { w = r; j = i; } } if (j < 0) break; const y = Math.min(x, f[j]); f[j] -= y; cash -= y; D -= y; x -= y; } } else if (bbR > .05 && pub) { const x = Math.min(spare * bbR, pxL * sh * fltr * .025); sh -= x / pxL; cash -= x; } }
        if (lev < levT * (lbo ? .9 : .78) && h < (lbo ? .06 : .025) && cr < 1.5 && e > 5 && rnd(R) < (lbo ? .3 : .2) * clamp(1.6 - cr * .6, .2, 1.2)) { const amt = Math.min((levT * 1.05 - lev) * e, pxL * sh * (lbo ? .4 : .2)), a = ask(D, V, vol, liq, eb, cr, ranks[X] < 40 ? yS : yU, amt, 0, rR[X], turns); if (amt > 3 && a > 0 && a < (lbo ? .12 : .095)) { c[X] = (c[X] * f[X] + a * amt) / (f[X] + amt); f[X] += amt; D += amt; cash += amt * (1 - askFee); fee += amt * askFee; tl[X] = ranks[X] < 40 && !small ? 1 : 0; cl[X] = yq + .5; if (lbo) { if (rnd(R) < .6) cash -= amt * .85; } else if (pub) { const b = Math.min(amt * .7, pxL * sh * fltr * .08); sh -= b / pxL; cash -= b; } } }
      }
      carry = -fee; need += Math.max(0, -run); let have = Math.max(0, cash) + (ri >= 0 && mt[ri] > .5 ? Math.max(0, avail - f[ri]) : 0); if (need > 0 && h < .05) have += need * .9 * clamp(1.4 - cr * .25, .3, 1); liq = need > .01 ? clamp(have / need, 0, 5) : 5;
    Q[0] = cash; Q[1] = sh; Q[2] = flow; Q[3] = liq; Q[4] = +dead; Q[5] = scar; Q[6] = D; Q[7] = ppe; Q[8] = nwc; Q[9] = itg; Q[10] = nol; Q[11] = div; Q[12] = ni4; Q[13] = nn; Q[14] = avail; Q[15] = tries; Q[16] = carry; Q[17] = vt;
  };
  const path = (i) => { // a function per path, so the optimiser sees something it can finish
    const odd = i & 1, z1 = odd ? -1 : 1, o = i * mL, oo = i * L; if (!odd) normals(R, Z);
    for (let j = 0; j < ns; j++) { rv[j] = r0[j]; mgn[j] = m0[j]; sgG[j] = g0[j]; sq[j] = q0[j]; tA[j] = t0[j]; cA[j] = l0[j]; }
    for (let j = 0; j < nd; j++) { f[j] = F0[j]; c[j] = cp0[j]; fx[j] = fx0[j]; mt[j] = mats[j]; cl[j] = call0[j]; tl[j] = tl0[j]; } f[X] = 0; c[X] = .07; fx[X] = 1; mt[X] = 99; cl[X] = 99; tl[X] = 0;
    let sent = sent0, flow = flow0, cash = cash0, sh = sh0, revA = 0, ebA = 0, h = hz0, liq = liq0, dead = false, pxL = px0, scar = 0, ub = ub0, burn = burn0;
    Q[4] = Q[5] = 0; Q[7] = ppe0; Q[8] = nwc0; Q[9] = itg0; Q[10] = nol0; Q[11] = div0; Q[12] = Q[13] = 0; Q[14] = rcM; Q[15] = 0; Q[16] = qx0; Q[17] = 0;
    for (let t = 0; ; t++) {
      const p = o + t, pr = book ? t <= 12 || t % 3 === 0 || t === T : t % every === 0, qe = t % 3 === 0 && t > 0;
      if (pr || qe) {
        const short = vS[p], nu = vN[t], y10 = nu + (short - nu) * E10 + (tp + vL[p]) * TP10, cr = Math.exp(vC[p]), gapN = vP[p] * 5.5; let ev = 0, hc = 0, rev = 0, eb = 0, px = .01;
        for (let j = 0; j < ns; j++) { // valuation.js segEV and ahead, inlined for speed. cA: what margins have taken in of commodities, less what the market pays for of it
          const r = rv[j], lv = Math.exp(dL[j][p]), k = .72 + .56 * sq[j], vc = aVc[j] && sgG[j] > 0 ? aVc[j] * sgG[j] * aM[j] * k : 0, m = aMult[j] * (vc ? growVC(sgG[j]) : growX(sgG[j])) * (.8 + .4 * sq[j]) * (sz0[j] + .01086 * (r / r0[j] - 1)) * Math.exp(aRs[j] * (y10 - BASE10Y)) * lv, fl = aFl[j] * (.6 + .8 * sq[j]) * lv; let on = aM[j] * k * AHEAD.now * (aCyc[j] * gapN + dM[j][p] * .6 - tA[j]) - cA[j];
          for (let a = j ? cE[j - 1] : 0; a < cE[j]; a++) { const y = cX[a][p]; on += cN[a] * (cN[a] > 0 ? clamp(y, -1.1, 1.3) : clamp(y, -.9, 1.4)); } const x = (clamp(mgn[j] + vc + on, -.5, .82) * m - fl) / aWf[j]; // vc: what the business spends on growth, which its buyers add back (valuation.js segEV)
          ev += r * ((x > 30 ? x : Math.log(Math.exp(x) + 1)) * aWf[j] + fl); hc += r * hq * m; rev += r; eb += r * mgn[j];
        }
        eb -= rev * hq; ev = Math.max((ev - hc * .8) * cd, ev * .35) * Math.exp(beta * vM[p] + sent);
        const vol = vb * clamp(.75 + .25 * vV[p] / 17, .8, 1.7), inv = inv0 ? inv0 * Math.exp(vM[p] - mk0) : 0; let D = 0; for (let j = 0; j <= nd; j++) D += f[j];
        if (qe && !dead && !st) { Q[0] = cash; Q[1] = sh; Q[2] = flow; Q[3] = liq; Q[6] = D; close(i, t, p, ev, eb, rev, vol, cr, short, nu, inv, revA, ebA, h, pxL); cash = Q[0]; sh = Q[1]; flow = Q[2]; liq = Q[3]; dead = Q[4] > 0; scar = Q[5]; D = Q[6]; revA = ebA = 0; ub = gone * Q[18]; burn = Q[19]; }
        const V = Math.max(ev + cash + inv - othL + ub + (st || t % 3 === 0 ? 0 : ebA / 12 - burn * (t % 3) / 3), .02 * ev); // valuation.js unbooked: the quarter in progress is always as far along at a close here as it is today, and further between closes
        if (dead) px = Math.max(.01, scar); else if (st) px = Math.max(.01, equityValue(V, D * 1.08, vol) * .16 / sh * Math.exp(flow)); else { h = hazardAt(cr, V, D, vol, liq); px = Math.max(.01, Math.max(equityValue(V, D, vol), V * .0015) / sh * Math.exp(flow)); }
        pxL = px; if (pr) { const q = oo + t / every; out.px[q] = px; if (!book) { out.eb[q] = eb; out.lev[q] = D <= .01 ? 0 : eb > 0 ? Math.min(D / eb, 30) : 30; } out.h[q] = dead ? 1 : h; out.evd[q] = ev / Math.max(D, 1e-6); }
      }
      if (t === T) break;
      const zi = t * nz, sv = Math.sqrt(vV[p + 1] / 17), infl = clamp(vI[p + 1], -.02, .1), gdp = vG[p + 1] - .021, gap = vP[p + 1] * 5.5; let rm = 0, em = 0, bl = 0;
      for (let j = 0; j < ns; j++) {
        const q = zi + j * 4, r = rv[j] *= 1 + (aGr[j] + infl * GROW.infl + aCyc[j] * gdp * 1.6 + dG[j][p + 1] + sgG[j]) * dt + aSr[j] * z1 * Z[q];
        let cmd = 0, c1 = 0; for (let a = j ? cE[j - 1] : 0; a < cE[j]; a++) { const x = cX[a][p + 1], y = cB[a] * (cB[a] > 0 ? clamp(x, -1.1, 1.3) : clamp(x, -.9, 1.4)); cmd += y; c1 += y * cT[a]; }
        const td = aCyc[j] * gap + dM[j][p + 1] * .6, tg = aM[j] * (.72 + .56 * sq[j]) * (aK[j] + td) + aB[j * (T + 1) + t + 1] + cmd - (aVc[j] && sgG[j] > 0 ? aVc[j] * sgG[j] * aM[j] * (.72 + .56 * sq[j]) : 0); tA[j] = td + (tA[j] - td) * am1; cA[j] = c1 + (cA[j] - c1) * am1;
        mgn[j] = clamp(tg + (mgn[j] - tg) * am1 + aSm[j] * z1 * Z[q + 1], -.5, .82); const gt = (sq[j] - .5) * OUTLOOK.pull; sgG[j] = gt + (sgG[j] - gt) * aG + aSg[j] * z1 * Z[q + 2]; sq[j] = clamp(sq[j] + (dA[t + 1] + dB * sq[j]) * dt + sQ * z1 * Z[q + 3], .03, .98);
        rm += r; em += r * mgn[j]; bl += r * aM[j];
      }
      revA += rm; ebA += em - rm * hq - kC * fats[t] * bl; sent = sent * aS + sS * sv * z1 * Z[zi + ns * 4]; flow = flow * aF + sF * z1 * Z[zi + ns * 4 + 1];
    }
  };
  for (let i = 0; i < n; i++) path(i);
  if (book) for (let i = 0; i < n; i++) for (let a = 12; a < T; a += 3) { // the months between two marks: a steady move, unless the company failed in the later one
    const b = Math.min(a + 3, T), p = i * L + a, q = i * L + b, w = out.dflt[i] === b ? 0 : 1 / (b - a), { px, h, evd } = out; for (let m = 1; m < b - a; m++) { const y = m * w; px[p + m] = px[p] + (px[q] - px[p]) * y; h[p + m] = h[p] + (h[q] - h[p]) * y; evd[p + m] = evd[p] + (evd[q] - evd[p]) * y; }
  }
  if (!st) for (let t = L - 1, k0 = co.px / out.px[0]; t >= 0; t--) { const g = tapeGap(k0, t * every * dt); if (Math.abs(g - 1) > 1e-12) for (let i = 0; i < n; i++) out.px[i * L + t] = Math.max(.01, out.px[i * L + t] * g); } // start exactly on the tape
  return out;
}
const macroNeeds = (cos) => { const I = new Set(), C = new Set(); for (const co of cos) for (const s of co.segs) { I.add(s.ind); for (const c in IND[s.ind].cmd) C.add(c); } return { inds: [...I], cmds: [...C] }; };

// Fan charts, default and doubling odds, terminal distribution and expected recoveries for one company.
export function monteCarlo(S, coId, opts = {}) {
  const co = S.cos[coId]; if (!co) return bad('No such company.'); if (co.status === 'dead') return bad(`${co.name} no longer exists. The distribution is tight.`); if (closedBook(S, coId)) return bad(closedBook(S, coId));
  const Y = numIn(opts?.years, 3, .25, 10), n = numIn(opts?.n, 2000, 50, 20000), sc = resolveScenario(opts?.scenario); if (Y == null || n == null) return bad('How many paths, over how many years?'); if (!sc) return bad('No such scenario.');
  const N = Math.round(n / 2) * 2, seed = typeof opts?.seed === 'string' ? hash(opts.seed) : Number.isFinite(opts?.seed) ? opts.seed >>> 0 : hash(`${S.seed}|${coId}|${S.day}`), bs = basis(S, co), M = simMacro(S, { years: Math.ceil(Y * 4) / 4, n: N, per: 12, scenario: sc, seed, ...macroNeeds([co]) }), R = coSim(S, co, M, { every: 3, seed });
  const px = fanOf(), ebitda = fanOf(), lev = fanOf(), pd = [], col = (a, q) => { const x = new Float64Array(N); for (let i = 0; i < N; i++) x[i] = a[i * R.L + q]; return x; };
  for (let q = 0; q < R.L; q++) { const lab = q ? fmtQtr(S, S.day + q * DAYS_QTR - 1) : 'Now', t = q / 4; fanPush(px, t, lab, col(R.px, q)); fanPush(ebitda, t, lab, col(R.eb, q)); fanPush(lev, t, lab, col(R.lev, q)); let d = 0, e = 0; for (let i = 0; i < N; i++) { const a = R.dflt[i] >= 0 && R.dflt[i] <= q * 3; d += a; e += a || (R.lme[i] >= 0 && R.lme[i] <= q * 3); } pd.push({ x: t, label: lab, y: d / N, any: e / N }); }
  const end = col(R.px, R.K), frac = (g) => { let s = 0; for (const x of end) if (g(x)) s++; return s / N; }, D0 = debtsOf(S, co).filter((d) => d.face > 0), nd = pd.at(-1).y, h0 = co.h;
  const recov = D0.map((d) => { const a = R.rec[d.id].filter((x) => x >= 0), avg = a.length ? a.reduce((s, x) => s + x, 0) / a.length : null; return { id: d.id, name: d.name, rank: d.rank, face: d.face, px: d.px, rec: avg, model: d.rec, p10: a.length > 20 ? quant(Float64Array.from(a).sort(), .1) : null, p90: a.length > 20 ? quant(Float64Array.from(a).sort(), .9) : null, el: avg == null ? 0 : nd * (1 - avg) }; });
  return { ok: true, co: coId, name: co.name, n: N, years: R.K / 4, basis: bs.src, scenario: { id: sc.id, name: sc.name }, px, ebitda, lev, pd, pDefault: nd, pDistress: pd.at(-1).any, pImplied: 1 - Math.exp(-h0 * R.K / 4), pDouble: frac((x) => x >= 2 * co.px), pHalf: frac((x) => x <= co.px / 2), pLoss: frac((x) => x < co.px), mean: px.mean.at(-1), median: px.p50.at(-1),
    exp: (px.mean.at(-1) / co.px) ** (4 / R.K) - 1, hist: histogram(end, 28, 0, quant(Float64Array.from(end).sort(), .985)), recov, paths: Array.from({ length: Math.min(12, N) }, (_, i) => Array.from(R.px.subarray(i * R.L, (i + 1) * R.L))),
    msg: `${co.name}: median ${fpx(px.p50.at(-1))} in ${num(R.K / 4, R.K % 4 ? 2 : 0)} years, one chance in ten below ${fpx(px.p10.at(-1))}, ${controls(S, 'P', co.id) ? `${pct(nd)} chance that it cannot pay or refinance, which is chapter 11 unless you do something first` : `${pct(pd.at(-1).any)} chance of a restructuring${nd > .001 ? `, ${pct(nd)} of a court-supervised one` : ''}`}.` };
}

// ---------- portfolio Monte Carlo ----------
const EF = (T) => (T < .02 ? 1 : (1 - Math.exp(-.45 * T)) / (.45 * T)), LF = (T) => 1 - Math.exp(-T / 5);
const yAt = (M, p, t, T) => Math.max(.0005, M.neutral[t] + (M.v.short[p] - M.neutral[t]) * EF(T) + (M.tp + M.v.lvl[p]) * LF(T)); // valuation.js yld along a path
function bsE(cp, s, k, T, r, b, v) { // European option with cost of carry, floored at intrinsic
  const x = Math.max(0, cp === 'C' ? s - k : k - s); if (T <= 1e-4 || v <= 0 || s <= 0) return x;
  const F = s * Math.exp(b * T), sd = v * Math.sqrt(T), d1 = Math.log(F / k) / sd + sd / 2, df = Math.exp(-r * T); return Math.max(x * .98, cp === 'C' ? df * (F * ncdf(d1) - k * ncdf(d1 - sd)) : df * (k * ncdf(sd - d1) - F * ncdf(-d1)));
}
// How the market index responds to each factor: bump and re-mark the forty largest names.
export function indexBeta(S) {
  const big = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public').sort(by((c) => -c.px * c.shares)).slice(0, 40), ids = big.map((c) => c.id), W = sum(big, (c) => c.px * c.shares), base = {};
  const f = (x) => { const V = remark(S, shockView(S, x), ids, { base }); return Math.log(sum(big, (c) => V.cos[c.id].px * c.shares) / W); }, avg = (g) => sum(big, (c) => sum(segsSeen(S, c, belief(c)), (s) => g(s) * s.rev * s.mgn) / Math.max(sum(segsSeen(S, c, belief(c)), (s) => s.rev * s.mgn), 1e-6) * c.px * c.shares) / W, ab = sum(big, (c) => assetBeta(c) * c.px * c.shares) / W;
  const mkt = f({ mkt: .05 }) / .05; return { mkt, rate: f({ rates: .005 }) / .005, cr: f({ cr: .1 }) / .1, gear: mkt / Math.max(ab, .1), g: avg((s) => IND[s.ind].g * GROW.ind), cyc: avg((s) => IND[s.ind].cyc) };
}
function indexPath(S, M, B, seed) { // log-linear in the factors, plus undiversified sector noise and earnings growth
  const out = new Float64Array(M.n * M.L), v = M.v, R = mkRng(seed ^ 77), z = new Float64Array(M.T), y0 = yAt(M, 0, 0, 10), a = (1 - EASE) ** (52 * M.dt);
  for (let i = 0; i < M.n; i++) { if (!(i & 1)) normals(R, z); const o = i * M.L, sg = i & 1 ? -1 : 1; let lnE = 0, mc = 5.5 * B.cyc * v.gap[o], m0 = mc, on = 0, ns = 0;
    for (let t = 0; t < M.L; t++) { const p = o + t; if (t) { lnE += (B.g + GROW.infl * v.infl[p] + 1.6 * B.cyc * (v.gdp[p] - .021) + .040) * M.dt; const e = 5.5 * B.cyc * v.gap[p]; mc = e + (mc - e) * a; on = AHEAD.now * (e - mc); ns = ns * Math.exp(-.7 * M.dt) + .035 * Math.sqrt(M.dt) * sg * z[t - 1]; } out[p] = S.idx * Math.exp(B.mkt * (v.mkt[p] - v.mkt[o]) + B.rate * (yAt(M, p, t, 10) - y0) + B.gear * (lnE + mc + on - m0) + ns); } }
  return out;
}
// Simulates every position an entity holds on shared macro paths. Returns net worth by month, margin
// excess, and profit by position. Positions are held, not traded: no rebalancing and no liquidation.
export function simBook(S, eid, { years = 1, n = 1000, scenario = null, seed = 1 } = {}) {
  const e = ent(S, eid), P = e.port, live = (id) => S.cos[id] && S.cos[id].status !== 'dead', refs = new Set();
  for (const k in P.eq) refs.add(k); for (const k in P.debt) if (S.debts[k]) refs.add(S.debts[k].co); for (const o of P.opt) if (o.und.t === 'eq') refs.add(o.und.id); for (const w of P.swp) if (w.co) refs.add(w.co);
  const cos = [...refs].filter(live).map((i) => S.cos[i]), nd = macroNeeds(cos); for (const f of P.fut) nd.cmds.push(f.c); for (const o of P.opt) if (o.und.t === 'cmd') nd.cmds.push(o.und.id);
  const M = simMacro(S, { years, n, per: 12, scenario, seed, inds: nd.inds, cmds: [...new Set(nd.cmds)] }), L = M.L, N = n * L, C = {}, v = M.v; for (const c of cos) { const X = C[c.id] = coSim(S, c, M, { book: true, seed }), due = DV.trialDue?.(S, c), t1 = due ? Math.max(1, Math.ceil((due - S.day) / DAYS_YR / M.dt)) : L; if (t1 < L) { const m = DV.trialJump(S, c), z = Math.cosh(m); for (let i = 0; i < n; i++) { const k = Math.exp(hash(`${c.id}|${i >> 1}`) % 2 === i % 2 ? m : -m) / z; for (let t = t1; t < L; t++) X.px[i * L + t] *= k; } } } // a drug trial goes one way or the other on the day it is due
  const needIdx = P.opt.some((o) => o.und.t === 'idx') || P.swp.some((w) => w.kind === 'var'), idx = needIdx ? indexPath(S, M, indexBeta(S), seed) : null, A = account(S, eid), pos = [], tY = (t) => t * M.dt, vx = (p) => clamp(.75 + .25 * v.vix[p] / 17, .8, 1.7), vx0 = clamp(.75 + .25 * S.mac.vix / 17, .8, 1.7);
  const add = (kind, label, mv0, f, extra = {}) => { const pnl = new Float64Array(N); f(pnl); pos.push({ kind, label, mv: mv0, pnl, ...extra }); };
  const loop = (g) => (a) => { for (let i = 0; i < n; i++) for (let t = 0, o = i * L; t < L; t++) a[o + t] = g(o + t, t, i); };
  for (const id in P.eq) if (C[id]) { const c = S.cos[id], q = P.eq[id].q, X = C[id], fl = q < 0 ? borrowFee(c) : 0; add('eq', c.name, q * c.px, loop((p, t, i) => { const alive = X.dflt[i] < 0 || t < X.dflt[i]; return q * (X.px[p] - c.px + (alive ? c.div : 0) * tY(t)) + q * c.px * fl * tY(t); }), { id, req0: eqReq(S, c, q), q }); }
  for (const id in P.debt) { const D = S.debts[id], c = D && S.cos[D.co], X = D && C[D.co]; if (!X) continue; const q = P.debt[id].q, pv = { mac: { tp: M.tp }, cos: { [D.co]: { px: c.px, small: c.small } }, day: 0 }, late = { ...D, mat: D.mat + 780 }, r0 = clamp(D.rec || .4, .03, 1), e0 = X.evd[0], cpn = (t, p) => (D.fix ? D.cpn : D.cpn + (S.mac.short + v.short[p]) / 2);
    const val = (p, t, i) => { const day = S.day + t * M.dt * DAYS_YR; if (X.dflt[i] >= 0 && t >= X.dflt[i]) return X.rec[id][i] >= 0 ? X.rec[id][i] : r0; const d = X.lme[i] >= 0 && t >= X.lme[i] ? late : D; if (day >= d.mat) return 1; const m = pv.mac; m.short = v.short[p]; m.neutral = M.neutral[t]; m.lvlShock = v.lvl[p]; m.cr = Math.exp(v.crL[p]); if (D.conv) pv.cos[D.co].px = X.px[p]; return debtPx(pv, d, X.h[p], clamp(r0 * clamp(X.evd[p] / Math.max(e0, 1e-6), .3, 2) ** .6, .02, 1), day); };
    const bs = D.px - val(0, 0, 0); add('debt', `${c.name} ${D.name}`, q * D.px, loop((p, t, i) => { const T = X.dflt[i] >= 0 ? Math.min(t, X.dflt[i]) : t, d = X.dflt[i] >= 0 && t >= X.dflt[i]; return q * (val(p, t, i) + (d ? 0 : bs) - D.px + (c.status === 'ch11' ? 0 : cpn(t, p) * tY(T))); }), { id, q }); }
  for (const id in P.gov) { const g = S.govs[id]; if (!g) continue; const q = P.gov[id].q; add('gov', g.name, q * g.px, loop((p, t) => { const T = (g.mat - S.day) / DAYS_YR - tY(t); if (T <= .003) return q * (1 - g.px + g.cpn * Math.max(0, (g.mat - S.day) / DAYS_YR)); const y = yAt(M, p, t, T); return q * (g.cpn * (1 - Math.exp(-y * T)) / y + Math.exp(-y * T) - g.px + g.cpn * tY(t)); }), { id }); }
  for (const id in P.muni) { const b = S.muni?.bd[id]; if (!b) continue; const q = P.muni[id].q, at = MU.pather(S, b), Tm = (b.mat - S.day) / DAYS_YR, Tc = b.call ? (b.call - S.day) / DAYS_YR : 1e9, m0 = { short: S.mac.short, neutral: S.mac.neutral, lvlShock: S.mac.lvlShock, cr: S.mac.cr, gap: S.mac.gap }, bs = b.px - at(0, m0)[0], g = MU.grade(S.muni.is[b.is], b), odds = g >= 8 && !b.stop ? 1.1 * MU.LAM(S, g) : 0, ts = Float64Array.from({ length: n }, (_, i) => { const w = odds ? 1 + Math.log(1 - hash(`${b.is}|${seed}|${i}`) / 4294967296) / odds : 0; return w > 0 ? -1.5 * Math.log(w) : 1e9; }), I = MU.estimate(S, S.muni, S.muni.is[b.is])[b.pl]?.est ?? .5;
    // An issuer stops on a day drawn for the path, all of its bonds together; after that the bond is a claim. One called or repaid is cash.
    add('muni', MU.bondName(S, b), q * b.px, loop((p, t, i) => { const T = tY(t); m0.short = v.short[p]; m0.neutral = M.neutral[t]; m0.lvlShock = v.lvl[p]; m0.cr = Math.exp(v.crL[p]); m0.gap = v.gap[p];
      if (T >= ts[i]) return q * (MU.waiting({ mac: m0 }, I, 1.5 - (T - ts[i])) - b.px + b.cpn * ts[i]); if (T >= Tm) return q * (1 - b.px + b.cpn * Tm); const x = at(T, m0)[0] + bs, called = T >= Tc && (b.esc || x > .995); return q * ((called ? 1 : x) - b.px + (b.stop ? 0 : b.cpn * (called ? Tc : T))); }), { id }); }
  const fut = (c, exp) => { const q = S.cmd[c], x = M.cmd[c], sh = M.sh[c], cost = CMD[c].px * q.trend; return (p, t) => futAt(c, Math.max(0, (exp - S.day) / DAYS_YR - tY(t)), { x: x[p], shock: sh[p], gap: v.gap[p], infl: v.infl[p], carry: q.carry, cost: cost * Math.exp(v.cum[p]), day: exp }); };
  const frozen = (exp, g) => { const tx = Math.max(1, Math.round((exp - S.day) / DAYS_YR / M.dt)); return (p, t, i) => (t <= tx ? g(p, t, i) : g(i * L + tx, tx, i)); }; // after expiry the result is banked
  for (const f of P.fut) { const F = frozen(f.exp, fut(f.c, f.exp)), f0 = futPx(S, f.c, Math.max(0, f.exp - S.day) / DAYS_YR), m = f.q * (f.mult || CMD[f.c].size) / 1e6; add('fut', `${CMD[f.c].name} ${fmtMY(S, f.exp)} future`, (f0 - f.last) * m, loop((p, t, i) => m * (F(p, t, i) - f0)), { id: f.id, notional: m * f0 }); }
  for (const o of P.opt) {
    const u = o.und, T0 = Math.max(0, o.exp - S.day) / DAYS_YR, m = o.q * (o.mult || 100) / 1e6, mark = fin(DV.optPx?.(S, o)), iv0 = fin(DV.ivol?.(S, u, o.k, Math.max(T0, .01)), .35), c = u.t === 'eq' ? S.cos[u.id] : null, X = c && C[u.id]; if (u.t === 'eq' && !X) continue;
    const sp = u.t === 'eq' ? (p) => X.px[p] : u.t === 'idx' ? (p) => idx[p] : fut(u.id, o.exp), b0 = u.t === 'cmd' ? null : u.t === 'idx' ? .02 : clamp(c.div / Math.max(c.px, .01), 0, .25), sw0 = swing(S.mac.vix, T0) + STIR.over, vv = u.t === 'idx' ? (p, T) => iv0 * (swing(v.vix[p], T) + STIR.over) / sw0 : u.t === 'eq' ? ((q) => { const z = DV.eqStir(q, S.mac.vix, T0); return (p, T) => iv0 * DV.eqStir(q, v.vix[p], T) / z; })(DV.eqParts(S, c)) : (p, T) => iv0 * settles(u.id, T) / settles(u.id, T0);
    // What the option charges for a results date is gone the day after it, and grows as the next one nears (derivs.js dated)
    const due = (t) => (c && DV.dated?.(S, c, Math.max(T0 - tY(t), 1 / DAYS_YR), S.day + Math.round(tY(t) * DAYS_YR))) || 1, td = c && DV.trialDue?.(S, c), calm = td && td <= o.exp ? DV.calmVol(S, u, o.k, Math.max(T0, .01)) / iv0 : 1, cal = Float64Array.from({ length: L }, (_, t) => due(t) / due(0) * (calm !== 1 && t > 0 && tY(t) * DAYS_YR >= td - S.day ? calm : 1));
    const px = (p, t) => { const T = Math.max(0, T0 - tY(t)), r = yAt(M, p, t, Math.max(T, .05)); return bsE(o.cp, sp(p, t), o.k, T, r, b0 == null ? 0 : r - b0, vv(p, T) * cal[t]); }, bs = mark - px(0, 0), g = frozen(o.exp, (p, t) => m * (px(p, t) + bs * Math.sqrt(Math.max(0, 1 - tY(t) / Math.max(T0, 1e-6))) - mark));
    add('opt', DV.optLabel?.(S, o) || 'Option', m * mark, loop(g), { id: o.id });
  }
  for (const w of P.swp) {
    const T0 = Math.max(0, w.exp - S.day) / DAYS_YR, mv0 = fin(DV.swpMV?.(S, w)), X = w.co && C[w.co]; let g = () => 0;
    if (w.kind === 'irs') { const val = (p, t) => { const T = Math.max(0, T0 - tY(t)); if (T <= 0) return 0; const y = yAt(M, p, t, T); return w.dir * w.n * (1 - Math.exp(-y * T) - w.rate * (1 - Math.exp(-y * T)) / y); }, b = val(0, 0), fl = new Float64Array(N); for (let i = 0; i < n; i++) for (let t = 1; t < L; t++) fl[i * L + t] = fl[i * L + t - 1] + v.short[i * L + t] * M.dt; g = frozen(w.exp, (p, t) => val(p, t) - b + w.dir * w.n * (fl[p] - w.rate * tY(t))); }
    else if (w.kind === 'cds' && X) { const s0 = fin(DV.cdsSpread?.(S, w.co, Math.max(T0, .1)), S.cos[w.co].h * .6), h0 = Math.max(X.h[0], 1e-5), z = DV.cdsParts?.(S, w.co, Math.max(T0, .1)), R = z ? z.rec : clamp(1 - s0 / Math.max(S.cos[w.co].h, .001), .1, .7), z0 = tollAt(S.mac.cr, h0, R), kt = !z ? 0 : z0 > .001 ? z.toll / z0 : .8, sh = (h, cr) => h * (1 - R) + kt * tollAt(cr, h, R), s1 = s0 / sh(h0, S.mac.cr), val = (p, t) => { const T = Math.max(0, T0 - tY(t)); return w.dir * w.n * (s1 * sh(X.h[p], Math.exp(v.crL[p])) - w.rate) * annuity(yAt(M, p, t, Math.max(T, .05)) + X.h[p], T); }, b = val(0, 0); g = frozen(w.exp, (p, t, i) => (X.dflt[i] >= 0 && t >= X.dflt[i] ? w.dir * w.n * (1 - R - w.rate * tY(X.dflt[i])) - b : val(p, t) - b - w.dir * w.n * w.rate * tY(t))); }
    else if (w.kind === 'cdx') { const names = w.names || [], bs = {}, sp = (x) => DV.cdxSpread?.(remark(S, shockView(S, x), names, { base: bs }), Math.max(T0, .1), names) ?? .04, s0 = sp({}), pz = names.map((i) => DV.cdsParts?.(S, i, Math.max(T0, .1))).filter(Boolean), real = pz.length ? 1 - sum(pz, (x) => x.toll) / sum(pz, (x) => x.s) : 1, bc = Math.log(sp({ cr: .2 }) / s0) / .2, bm = Math.log(sp({ mkt: -.1 }) / s0) / -.1, val = (p, t) => { const T = Math.max(0, T0 - tY(t)), s = s0 * Math.exp(clamp(bc * (v.crL[p] - S.mac.crL) + bm * (v.mkt[p] - S.mac.mkt), -2, 2.5)); return [w.dir * w.n * (names.length / w.n0) * (s - w.rate) * annuity(yAt(M, p, t, Math.max(T, .05)) + s * real / .6, T), s]; }, b = val(0, 0)[0], ls = new Float64Array(N); for (let i = 0; i < n; i++) for (let t = 1; t < L; t++) ls[i * L + t] = ls[i * L + t - 1] + val(i * L + t, t)[1] * real * .7 * M.dt; g = frozen(w.exp, (p, t) => val(p, t)[0] - b + w.dir * w.n * (names.length / w.n0) * (ls[p] - w.rate * tY(t))); } // realised losses run at about 70% of what spreads imply. real: the part of the premium that is for losses and not the toll on doubtful names (cdsParts in derivs.js)
    else if (w.kind === 'trs' && X) g = frozen(w.exp, (p, t) => w.dir * w.q * (X.px[p] - S.cos[w.co].px + S.cos[w.co].div * tY(t) - w.px0 * (S.mac.short + (w.spr || 0)) * tY(t)));
    else if (w.kind === 'var') { const rv = new Float64Array(N), done = (w.d0 != null ? S.day - w.d0 : 0) / DAYS_YR, all = done + T0, fair = (vix, T) => (swing(vix, T) + STIR.over) ** 2, skew = T0 > 0 ? DV.fairVar(S, T0) / fair(S.mac.vix, T0) : 1; for (let i = 0; i < n; i++) for (let t = 1; t < L; t++) rv[i * L + t] = rv[i * L + t - 1] + stir(v.vix[i * L + t]) * M.dt; const val = (p, t) => { const left = Math.max(0, T0 - tY(t)); return w.dir * w.n * 100 * (Math.min(((w.rv || 0) + rv[p] + left * fair(v.vix[p], left) * skew) / all, 6.25 * w.k * w.k) - w.k * w.k) / (2 * w.k); }, b = val(0, 0); g = frozen(w.exp, (p, t) => val(p, t) - b); }
    add('swp', DV.swapLabel?.(S, w) || w.kind.toUpperCase(), mv0, loop(g), { id: w.id });
  }
  add('cash', e.cash < 0 ? 'Margin loan' : 'Cash', e.cash, (a) => { for (let i = 0; i < n; i++) for (let t = 1, o = i * L; t < L; t++) a[o + t] = a[o + t - 1] + e.cash * (e.cash > 0 ? Math.max(0, v.short[o + t] - .003) : v.short[o + t] + (e.cash < -500 ? .0125 : .02)) * M.dt; });
  // net worth and margin, month by month
  const nw = new Float64Array(N).fill(A.nw), ex = new Float64Array(N); for (const x of pos) for (let p = 0; p < N; p++) nw[p] += x.pnl[p];
  const rq = (x, val) => (x.kind === 'eq' ? (() => { const s = val / x.q; return Math.abs(val) * (s < 1.5 ? 1 : Math.min(1, x.req0 + (s < 5 && S.cos[x.id].px >= 5 ? .15 : 0))); })() : 0), fixed = A.req - sum(pos.filter((x) => x.kind === 'eq'), (x) => Math.abs(x.mv) * x.req0);
  for (let p = 0; p < N; p++) { let r = fixed; for (const x of pos) if (x.kind === 'eq') r += rq(x, x.mv + x.pnl[p]); ex[p] = nw[p] - r; }
  return { M, n, L, pos, nw, ex, A, C };
}
export function monteCarloPortfolio(S, eid = 'P', opts = {}) {
  const e = ent(S, eid); if (!e?.port) return bad('Nobody by that name.'); const Y = numIn(opts?.years, 1, 1 / 12, 5), n0 = numIn(opts?.n, 1000, 50, 10000), sc = resolveScenario(opts?.scenario); if (Y == null || n0 == null) return bad('How many paths, over how many years?'); if (!sc) return bad('No such scenario.');
  const n = Math.round(n0 / 2) * 2, seed = typeof opts?.seed === 'string' ? hash(opts.seed) : Number.isFinite(opts?.seed) ? opts.seed >>> 0 : hash(`${S.seed}|${eid}|${S.day}`), B = simBook(S, eid, { years: Y, n, scenario: sc, seed }), { L, nw, ex, A } = B, K = L - 1, fan = fanOf(), col = (a, t) => { const x = new Float64Array(n); for (let i = 0; i < n; i++) x[i] = a[i * L + t]; return x; };
  const mcall = [], ruin = []; let mc = new Uint8Array(n), ru = new Uint8Array(n); const person = !isCo(S, eid);
  for (let t = 0; t < L; t++) { fanPush(fan, t / 12, t ? fmtMY(S, S.day + Math.round(t * DAYS_YR / 12)) : 'Now', col(nw, t)); let a = 0, b = 0; for (let i = 0; i < n; i++) { if (person && ex[i * L + t] < 0) mc[i] = 1; if (nw[i * L + t] <= 0) ru[i] = 1; a += mc[i]; b += ru[i]; } mcall.push({ x: t / 12, y: a / n }); ruin.push({ x: t / 12, y: b / n }); }
  const tail = (t) => { const pl = col(nw, t).map((x) => x - A.nw), s = Float64Array.from(pl).sort(), cut = (q) => quant(s, q), es = (q) => { const m = Math.max(1, Math.floor(n * q)); let a = 0; for (let i = 0; i < m; i++) a += s[i]; return a / m; }; return { pl, var95: Math.max(0, -cut(.05)), var99: Math.max(0, -cut(.01)), cvar95: Math.max(0, -es(.05)), cvar99: Math.max(0, -es(.01)) }; };
  const Z = tail(K), one = tail(1), ord = Array.from(Z.pl.keys()).sort((a, b) => Z.pl[a] - Z.pl[b]).slice(0, Math.max(1, Math.floor(n * .05))), tot = sum(ord, (i) => Z.pl[i]) / ord.length || -1e-9;
  const contrib = B.pos.map((x) => { const p = col(x.pnl, K), m = sum(p) / n, sd = Math.sqrt(sum(p, (y) => (y - m) ** 2) / n), tl = sum(ord, (i) => p[i]) / ord.length; return { kind: x.kind, id: x.id ?? null, label: x.label, mv: x.mv, mean: m, sd, tail: tl, share: tl / tot }; }).sort(by((x) => x.tail));
  return { ok: true, eid, name: nameOf(S, eid), n, years: K / 12, scenario: { id: sc.id, name: sc.name }, nw0: A.nw, nw: fan, mean: fan.mean[K], median: fan.p50[K], var95: Z.var95, var99: Z.var99, cvar95: Z.cvar95, cvar99: Z.cvar99, m1: { var95: one.var95, var99: one.var99, cvar95: one.cvar95 }, pMargin: mcall[K].y, pRuin: ruin[K].y, marginBy: mcall, ruinBy: ruin, pLoss: sum(Z.pl, (x) => +(x < 0)) / n, pDouble: sum(Z.pl, (x) => +(x >= A.nw)) / n, hist: histogram(Z.pl.map((x) => x + A.nw), 28), contrib,
    msg: `Median ${person ? 'net worth' : 'value of cash and investments'} ${money(fan.p50[K])} in ${Math.round(K)} months. One path in twenty ends below ${money(fan.p5[K])}${mcall[K].y > .005 ? `; the margin desk calls in ${pct(mcall[K].y, 0)} of paths` : ''}.` };
}

// ---------- commodity, rate and economy fans ----------
export function cmdFan(S, c, opts = {}) {
  if (!Object.hasOwn(S.cmd, c ?? '')) return bad('No such commodity.'); const Y = numIn(opts?.years, 2, .25, 10), sc = resolveScenario(opts?.scenario); if (Y == null || !sc) return bad('No such scenario.');
  const n = 1000, C = CMD[c], M = simMacro(S, { years: Y, n, per: 12, scenario: sc, seed: hash(`${S.seed}${c}${S.day}`), cmds: [c], inds: [] }), px = fanOf(), curve = [], q = S.cmd[c]; let ab = 0;
  for (let t = 0; t < M.L; t++) { const day = S.day + Math.round(t * DAYS_YR / 12), a = new Float64Array(n), T = t / 12, sd = season(c, day); for (let i = 0; i < n; i++) a[i] = C.px * q.trend * Math.exp(M.v.cum[i * M.L + t] + M.cmd[c][i * M.L + t] + sd); if (t === M.T) for (const x of a) ab += x > q.px; const lab = t ? fmtMY(S, day) : 'Now'; fanPush(px, T, lab, a); curve.push({ x: T, label: lab, y: futPx(S, c, T) }); }
  const T = M.T / 12, f = curve.at(-1).y, m = px.mean.at(-1); // a contract is worth the average, not the middle: prices can double and cannot fall by more than all
  return { ok: true, id: c, name: C.name, unit: C.unit, scenario: { id: sc.id, name: sc.name }, px, curve, spot: q.px, pUp: ab / n, vs: f / m - 1, msg: `${C.name}: futures say ${fpx(f)} in ${num(T, T % 1 ? 1 : 0)} years, the model's average is ${fpx(m)}. ${Math.abs(f / m - 1) < .04 ? 'They agree, which is not reassuring.' : f > m ? 'The curve is the more optimistic of the two.' : 'The curve is the more cautious of the two.'}` };
}
export function rateFan(S, opts = {}) {
  const Y = numIn(opts?.years, 3, .25, 10), sc = resolveScenario(opts?.scenario); if (Y == null || !sc) return bad('No such scenario.');
  const n = 1000, M = simMacro(S, { years: Y, n, per: 12, scenario: sc, seed: hash(`${S.seed}rates${S.day}`), cmds: [], inds: [] }), out = { short: fanOf(), y2: fanOf(), y10: fanOf(), slope: fanOf() }, fwd = [];
  for (let t = 0; t < M.L; t += 3) { const lab = t ? fmtQtr(S, S.day + Math.round(t * DAYS_YR / 12) - 1) : 'Now', T = t / 12, g = (f) => { const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = f(i * M.L + t); return a; }; fanPush(out.short, T, lab, g((p) => M.v.short[p])); fanPush(out.y2, T, lab, g((p) => yAt(M, p, t, 2))); fanPush(out.y10, T, lab, g((p) => yAt(M, p, t, 10))); fanPush(out.slope, T, lab, g((p) => yAt(M, p, t, 10) - M.v.short[p])); fwd.push({ x: T, label: lab, short: Math.max(0, (yld(S, T + .25) * (T + .25) - yld(S, T) * T) / .25), y10: (yld(S, T + 10) * (T + 10) - yld(S, T) * T) / 10 }); }
  const e = out.short.p50.at(-1) - S.mac.short; return { ok: true, scenario: { id: sc.id, name: sc.name }, ...out, fwd, now: { short: S.mac.short, y2: yld(S, 2), y10: yld(S, 10) }, curve: [.25, .5, 1, 2, 3, 5, 7, 10, 20, 30].map((T) => ({ x: T, y: yld(S, T) })), msg: `The median path has the policy rate ${Math.abs(e) < .0015 ? 'about where it is' : `${bps(Math.abs(e))} ${e > 0 ? 'higher' : 'lower'}`} by ${out.short.labels.at(-1)}. Forward rates have been wrong before, in both directions.` };
}
// The economists' panel: mean and an 80% interval for each number, plus recession odds.
export function econTable(S, scenario = null) {
  const sc = resolveScenario(scenario); if (!sc) return bad('No such scenario.'); const n = 800, M = simMacro(S, { years: 3, n, per: 12, scenario: sc, seed: hash(`${S.seed}econ${S.day}`), cmds: ['CL', 'GC', 'HG'], inds: [] }), H0 = [0, 3, 6, 12, 24, 36], v = M.v, cl = (c) => (p) => CMD[c].px * S.cmd[c].trend * Math.exp(v.cum[p] + M.cmd[c][p]);
  const R = [['gdp', 'Real growth', 'pct', (p) => v.gdp[p]], ['infl', 'Inflation', 'pct', (p) => v.infl[p]], ['unemp', 'Unemployment', 'pct', (p) => clamp(.043 - .45 * v.gap[p], .025, .14)], ['short', 'Policy rate', 'pct', (p) => v.short[p]], ['y10', '10-year yield', 'pct', (p, t) => yAt(M, p, t, 10)], ['cr', 'Credit spreads, x normal', 'x', (p) => Math.exp(v.crL[p])], ['vix', 'Volatility index', 'num', (p) => vixOf(v.vix[p])], ['CL', 'Crude oil', 'px', cl('CL')], ['GC', 'Gold', 'px', cl('GC')], ['HG', 'Copper', 'px', cl('HG')]];
  const rows = R.map(([id, label, fmt, f]) => ({ id, label, fmt, cells: H0.map((t) => { const a = new Float64Array(n); for (let i = 0; i < n; i++) a[i] = f(i * M.L + t, t); a.sort(); return { t: t / 12, mean: sum(a) / n, lo: quant(a, .1), hi: quant(a, .9) }; }) }));
  rows.push({ id: 'rec', label: 'Odds of being in recession', fmt: 'pct', cells: H0.map((t) => { let a = 0; for (let i = 0; i < n; i++) a += v.rec[i * M.L + t]; return { t: t / 12, mean: a / n, lo: null, hi: null }; }) });
  return { ok: true, scenario: { id: sc.id, name: sc.name }, cols: ['Now', '+3 months', '+6 months', '+1 year', '+2 years', '+3 years'], rows, recession: recession(S) };
}

// ---------- discounted cash flow ----------
const DCFR = { g1: [-.5, .8], gT: [-.03, .05], margin: [-.5, .85], capex: [0, 3], tax: [0, .6], wacc: [.03, .4], erp: [0, .15], beta: [0, 5], exitMult: [1, 60], synergies: [-1e6, 1e6], rf: [0, .2] };
export function waccBuild(S, co, a = {}) {
  const k = capital(S, co), E = Math.max(co.px * co.shares, 1e-6), D = k.D, rf = a.rf ?? yld(S, 10), erp = a.erp ?? clamp(.045 - .04 * S.mac.mkt, .03, .075), bA = assetBeta(co), t = a.tax ?? TAX, beta = a.beta ?? Math.min(bA * (1 + (1 - t) * Math.min(D / E, 6)), 4), size = co.small ? .015 : E < 2000 ? .0075 : 0;
  const ke = rf + beta * erp + size, ds = debtsOf(S, co).filter((d) => d.face > 0), kd = Math.min(ds.length ? sum(ds, (d) => d.face * clamp(d.ytm, 0, .25)) / Math.max(D, 1e-9) : yld(S, 7) + co.h * .55 + .005, .16), we = E / (E + D), wd = 1 - we;
  return { rf, erp, beta, betaAsset: bA, size, ke, kd, kdAfter: kd * (1 - t), we, wd, tax: t, wacc: a.wacc ?? clamp(we * ke + wd * kd * (1 - t), .035, .3), rows: [['Risk-free, 10-year', rf], ['Equity risk premium', erp], ['Beta, relevered', beta], ['Size premium', size], ['Cost of equity', ke], ['Cost of debt, pre-tax', kd], ['Cost of debt, after tax', kd * (1 - t)], ['Equity weight', we], ['Debt weight', wd]].map(([label, value], i) => ({ label, value, fmt: i === 2 ? 'num' : 'pct' })) };
}
// a: {g1 first-year growth, gT terminal growth, margin steady-state EBITDA margin, capex (x normal), tax, wacc, erp, beta, rf, exitMult, synergies, scenario}
// Years 1-5 follow the pro forma on the chosen scenario; years 6-10 fade to the terminal assumptions.
export function dcf(S, coId, a = {}) {
  const co = S.cos[coId]; if (!co) return bad('No such company.'); if (co.status === 'dead') return bad(`${co.name} no longer exists.`); if (closedBook(S, coId)) return bad(closedBook(S, coId)); const A = clean(a, DCFR), sc = resolveScenario(a?.scenario); if (!A) return bad('Those assumptions are not numbers.'); if (!sc) return bad('No such scenario.');
  const PF = projectCompany(S, coId, { years: 5, scenario: sc }), W = waccBuild(S, co, A), rev0 = coRev(co), y = PF.y, gT = A.gT ?? .022, mix = (f) => sum(co.segs, (s) => f(IND[s.ind], s) * s.rev) / rev0, cap0 = mix((I) => I.cap) * (A.capex ?? 1), da0 = mix((I) => I.da), nw0 = mix((I) => I.nwc), norm = mix((I, s) => I.mgn * (.72 + .56 * s.q)) - hqCost(co), k = capital(S, co), sy = A.synergies || 0;
  const run = (dg = 0, dm = 0) => { // free cash flows for a given tilt to growth and margin
    const rows = []; let rev = rev0; const g5 = y.map((r, i) => (i ? r.rev / y[i - 1].rev - 1 : r.rev / rev0 - 1)), shift = A.g1 != null ? A.g1 - g5[0] : 0;
    for (let i = 1; i <= 10; i++) { const w = i <= 5 ? 0 : (i - 5) / 5, g = (i <= 5 ? g5[i - 1] : g5[4]) * (1 - w) + gT * w + shift * Math.max(0, 1 - (i - 1) / 9) + dg * (i <= 8 ? 1 : .5), prev = rev; rev *= 1 + g; const m = dm + (A.margin != null ? lerp2(y[Math.min(i, 5) - 1].margin, A.margin, Math.min(1, i / 5)) : i <= 5 ? y[i - 1].margin : lerp2(y[4].margin, (y[4].margin + norm) / 2, w)), eb = rev * m + sy * Math.min(1, i / 2), da = rev * lerp2(da0, Math.min(da0, cap0), i / 10), ebit = eb - da, tax = Math.max(0, ebit) * W.tax, cx = rev * cap0, dn = (rev - prev) * nw0; rows.push({ i, label: `Year ${i}`, rev, g, margin: m, ebitda: eb, da, ebit, tax, capex: cx, dnwc: dn, fcf: eb - tax - cx - dn }); }
    return rows;
  };
  const cur = k.EV / Math.max(estEbitda(co), rev0 * .02), xm = A.exitMult ?? clamp(.5 * cur + .5 * mix((I) => I.mult), 3, 30), inv = k.inv, value = (rows, w, g) => {
    let pv = 0; rows.forEach((r, i) => { r.df = (1 + w) ** -(i + .5); r.pv = r.fcf * r.df; pv += r.pv; }); const z = rows[9], den = Math.max(w - g, .005), dT = (1 + w) ** -10; // cash arrives mid-year on average
    const tg = Math.max(0, z.fcf * (1 + g) / den) * dT * (1 + w) ** .5, tm = Math.max(0, z.ebitda) * xm * dT; return { pv, tg, tm, evG: pv + tg, evM: pv + tm, impliedMult: tg / dT / Math.max(z.ebitda, 1e-6), impliedG: solve((x) => z.fcf * (1 + x) / Math.max(w - x, 1e-4) * (1 + w) ** .5, z.ebitda * xm, -.2, w - .002).x };
  };
  const nol = Math.min(co.nol, 1e6) * W.tax * .75, toEq = (ev) => Math.max(0, ev + co.cash + k.ub + inv - k.D - (co.otherL || 0) + nol) / co.shares, rows = run(), V = value(rows, W.wacc, gT), ev = (V.evG + V.evM) / 2, ps = toEq(ev), wl = [-.015, -.0075, 0, .0075, .015].map((d) => W.wacc + d), gl = [-.01, -.005, 0, .005, .01].map((d) => gT + d), ml = [-.04, -.02, 0, .02, .04], dl = [-.03, -.015, 0, .015, .03];
  const z1 = wl.map((w) => { const r = run(); return gl.map((g) => toEq(value(r, w, g).evG)); }), z2 = ml.map((m) => dl.map((d) => { const v = value(run(d, m), W.wacc, gT); return toEq((v.evG + v.evM) / 2); }));
  const hi = co.pw.slice(-52), sp = (lo, mid, h, label) => ({ label, lo, mid, hi: h }), e1 = Math.max(estEbitda(co), 0), im = mix((I) => I.mult), fv = fundEV(S, asKnown(S, co)), field = [sp(z1[4][0], toEq(V.evG), z1[0][4], 'DCF, perpetual growth'), sp(toEq(V.pv + V.tm * .85), toEq(V.evM), toEq(V.pv + V.tm * 1.15), 'DCF, exit multiple'), sp(toEq(e1 * im * .85), toEq(e1 * im), toEq(e1 * im * 1.15), 'Industry multiple'), sp(toEq(fv * .9), toEq(fv), toEq(fv / Math.max(1 - congDisc(co), .5) * 1.1), 'Fundamental value'), sp(hi.length ? Math.min(...hi, co.px) : co.px, co.px, hi.length ? Math.max(...hi, co.px) : co.px, '52-week range')];
  return { ok: true, co: coId, name: co.name, basis: PF.basis, scenario: PF.scenario, rows, wacc: W, tv: { gT, growth: V.tg, multiple: V.tm, exitMult: xm, impliedMult: V.impliedMult, impliedG: V.impliedG, share: ((V.tg + V.tm) / 2) / Math.max(ev, 1e-9) }, pv: V.pv, ev, evGrowth: V.evG, evMultiple: V.evM,
    bridge: [{ label: 'PV of ten years of cash flow', value: V.pv }, { label: 'PV of terminal value', value: (V.tg + V.tm) / 2 }, { label: 'Enterprise value', value: ev, total: true }, { label: 'Cash, with the quarter so far', value: co.cash + k.ub }, { label: 'Investments', value: inv }, { label: 'Tax losses', value: nol }, { label: 'Debt at face', value: -k.D }, { label: 'Other liabilities', value: -(co.otherL || 0) }, { label: 'Equity value', value: ps * co.shares, total: true }],
    equity: ps * co.shares, perShare: ps, market: co.px, upside: ps / co.px - 1, marketEV: k.EV, sens: [{ title: 'WACC against terminal growth, per share', rowLabel: 'WACC', colLabel: 'Terminal growth', rows: wl, cols: gl, z: z1, fmt: 'pct' }, { title: 'Margin against growth, per share', rowLabel: 'EBITDA margin, change', colLabel: 'Annual growth, change', rows: ml, cols: dl, z: z2, fmt: 'pct' }], field,
    msg: `${co.name}: ${fpx(ps)} a share at a ${pct(W.wacc)} cost of capital, ${spct(ps / co.px - 1, 0)} against the market. ${pct(((V.tg + V.tm) / 2) / Math.max(ev, 1e-9), 0)} of that is the terminal value, as is traditional.` };
}
const lerp2 = (a, b, t = .5) => a + (b - a) * t;

// ---------- goal seek, applied ----------
// What may be paid today for a target annual return? Without `lev`, a passive holder's price. With it,
// the sponsor's walk-away price: existing term debt is refinanced to `lev` turns of EBITDA (70% loans,
// 30% notes), payouts stop, and whatever the lenders do not fund is equity.
export function priceForIrr(S, coId, o = {}) {
  const co = S.cos[coId], a = clean(o, { irr: [-.5, 5], years: [1, 10], exitMult: [.5, 60], lev: [0, 12], fees: [0, .2] }); if (!co) return bad('No such company.'); if (closedBook(S, coId)) return bad(closedBook(S, coId)); if (!a) return bad('Those assumptions are not numbers.');
  const r = a.irr ?? .2, Y = a.years ?? 5, lbo = a.lev != null, D1 = lbo ? a.lev * Math.max(basis(S, co).ebitda, 0) : 0, old = debtsOf(S, co).filter((d) => d.kind !== 'RCF'), D0 = sum(old, (d) => d.face), fee = (a.fees ?? .025) * D1, ov = { ...o.overrides, ...(a.exitMult ? { multiple: a.exitMult } : {}) };
  const P = projectCompany(S, coId, { years: Y, scenario: o.scenario, overrides: ov, policy: lbo ? { pay: 0, bb: 0, relever: false, ...o.policy } : o.policy, deal: lbo ? { repay: old.map((d) => d.id), cash: D0 - D1, debt: [{ amt: D1 * .7, kind: 'TL', rank: RANK.L1, T: 7, fix: false, name: 'Acquisition term loan' }, { amt: D1 * .3, kind: 'NOTE', rank: RANK.UN, T: 8, fix: true, name: 'Acquisition notes' }] } : null }); if (!P.ok) return P;
  const z = P.q.at(-1), sh = co.shares, plug = lbo ? D0 - D1 + fee : 0, end = lbo ? Math.max(0, z.ev + z.cash + z.ub + z.invst - z.debt - z.otherL) : z.px * sh, dv = P.q.slice(1).map((x) => (lbo ? 0 : x.div / x.shares * sh)), pv = (x) => end / (1 + x) ** P.years + dv.reduce((s, d, i) => s + d / (1 + x) ** ((i + 1) / 4), 0), at = (x) => (pv(x) - plug) / sh, price = at(r), now = co.px * sh + plug > 0 ? solve(pv, co.px * sh + plug, -.95, 5) : { ok: false };
  return { ok: price > 0, co: coId, irr: r, years: P.years, price, premium: price / co.px - 1, equity: Math.max(0, price * sh + plug), exitEq: end, debt: lbo ? D1 : totalDebt(S, co), irrAtMarket: now.ok ? now.x : null, sens: [-.05, -.025, 0, .025, .05].map((d) => ({ x: r + d, y: at(r + d) })), breaks: P.breaks, warn: [...new Set(P.notes.filter((n) => n.bad && !n.i).map((n) => n.t))],
    msg: price > 0 ? `To earn ${pct(r, 0)} a year over ${num(P.years)} years, pay no more than ${fpx(price)} a share, ${spct(price / co.px - 1, 0)} from here.${lbo && P.notes.some((n) => n.bad && !n.i) ? ' That assumes the debt can be raised, and the desk says it cannot.' : ''}` : `No positive price earns ${pct(r, 0)} a year. The return is not in the equity.` };
}
// What must EBITDA be for leverage to reach `lev` turns by year `years`? Solved through the full pro
// forma, so the extra earnings also pay down debt.
export function ebitdaForLev(S, coId, o = {}) {
  const a = clean(o, { lev: [0, 20], years: [1, 10] }), co = S.cos[coId]; if (!co) return bad('No such company.'); if (closedBook(S, coId)) return bad(closedBook(S, coId)); if (!a) return bad('Those assumptions are not numbers.');
  const T = a.lev ?? 3, Y = a.years ?? 3, sc = resolveScenario(o.scenario); if (!sc) return bad('No such scenario.'); const run = (m) => projectCompany(S, coId, { years: Y, scenario: sc, policy: { relever: false, ...o.policy }, overrides: { ...o.overrides, margin: m } }), b = run(0); if (!b.ok) return b;
  const last = (p) => p.q.at(-1), q = solve((m) => { const l = last(run(m)); return l.ttm > 0 ? Math.min(l.lev, 40) : 40; }, T, -.3, .45, { tol: 1e-3, steps: 12 }), z = last(run(q.x ?? 0)), z0 = last(b);
  return { ok: q.ok, jump: !!q.jump, co: coId, lev: T, years: Y, base: { lev: z0.lev, ebitda: z0.ttm }, margin: q.x, ebitda: z.ttm, debt: z.debt, growth: b.q[0].ttm > 0 && z.ttm > 0 ? (z.ttm / b.q[0].ttm) ** (1 / Y) - 1 : null, msg: q.ok ? `Leverage of ${xmult(T)} by year ${num(Y)} needs ${money(z.ttm)} of EBITDA, ${money(Math.abs(z.ttm - z0.ttm))} ${z.ttm >= z0.ttm ? 'more' : 'less'} than the base case: a ${q.x >= 0 ? 'gain' : 'fall'} of ${pct(Math.abs(q.x))} of revenue in margin.` : `No plausible margin gets ${co.name} to ${xmult(T)} by year ${num(Y)}.` };
}
// The growth rate today's share price already assumes: a DCF run backwards.
export function impliedGrowth(S, coId, a = {}) {
  const co = S.cos[coId], b = dcf(S, coId, a); if (!b.ok) return b; const q = solve((g) => dcf(S, coId, { ...a, g1: g }).perShare, co.px, b.rows[0].g - .25, b.rows[0].g + .35, { tol: 1e-3, steps: 8 });
  return { ok: q.ok, co: coId, base: b.rows[0].g, g1: q.x, msg: q.ok ? `At ${fpx(co.px)} the market is paying for ${pct(q.x)} growth next year, fading over ten. The pro forma has ${pct(b.rows[0].g)}.` : `No growth rate in a sane range explains ${fpx(co.px)}.` };
}
// Most new debt the company could carry before a limit binds: leverage, coverage, hazard or simply no bid.
export function debtCapacity(S, coId, o = {}) {
  const co = S.cos[coId], a = clean(o, { maxLev: [0, 20], minCov: [0, 50], maxAll: [0, 1], T: [1, 30], rank: [10, 50] }); if (!co) return bad('No such company.'); if (closedBook(S, coId)) return bad(closedBook(S, coId)); if (!a) return bad('Those assumptions are not numbers.');
  const L = a.maxLev ?? 20, cov = a.minCov ?? 0, all = a.maxAll ?? LEND.cap, rank = a.rank ?? RANK.L1, e = Math.max(estEbitda(co), 1e-6), it = sum(debtsOf(S, co), (d) => d.face * effCpn(S, d)), test = (x) => { const q = quoteDebt(S, co, { kind: 'TL', rank, amt: x, T: a.T ?? 7, fix: false, use: 'out' }), c = e / Math.max(it + x * q.all, 1e-9); return { q, c, why: !q.ok ? q.why : q.lev > L ? `leverage passes ${xmult(L)}` : c < cov ? `coverage falls below ${xmult(cov)}` : q.all > all ? `the cost passes ${pct(all)}` : null }; };
  let lo = 0, hi = e * 20; if (test(1e-3 * e).why) return { ok: true, co: coId, amt: 0, why: test(1e-3 * e).why, curve: [], msg: `${co.name} has no room: ${test(1e-3 * e).why}` }; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (test(m).why) hi = m; else lo = m; }
  const w = test(hi).why.replace(/\.$/, ''), z = test(lo); return { ok: true, co: coId, amt: lo, why: w, all: z.q.all, lev: z.q.lev, cov: z.c, curve: Array.from({ length: 12 }, (_, i) => { const x = lo * (i + 1) / 10, t = test(x); return { x, all: t.q.all, lev: t.q.lev, cov: t.c, ok: !t.why }; }), msg: `${co.name} could add about ${money(lo)} at ${pct(z.q.all)} before the desk says stop: ${w.charAt(0).toLowerCase() + w.slice(1)}.` };
}

// ---------- option strategies ----------
const isStock = (l) => l.cp === 'S';
// legs: derivs.js format {und, cp:'C'|'P', k, exp, q, px?} plus an optional stock leg {und, cp:'S', q (mm shares), px?}.
// opts: { days: [days ahead], vol: parallel shift in vol (.05 = 5 points), n: points, fill: true to pay the spread }
export function optionPayoff(S, legs, opts = {}) {
  if (!DV.optVal || !DV.surface) return bad('The derivatives desk is not open.'); if (!Array.isArray(legs) || !legs.length || legs.length > 12) return bad('One to twelve legs, please.');
  const u = DV.undOf ? DV.undOf(S, legs[0]?.und) : legs[0]?.und; if (!u) return bad('There is nothing by that name to price.'); const same = (x) => { const y = DV.undOf(S, x); return y && y.t === u.t && y.id === u.id; }, dv = numIn(opts?.vol, 0, -.9, 2); if (dv == null) return bad('That is not a volatility.');
  if (u.t === 'eq' && !(S.cos[u.id].shares > 0 && S.cos[u.id].status !== 'dead')) return bad('That company no longer trades.');
  const L = []; for (const l of legs) { const q = +l?.q, k = +l?.k, exp = +l?.exp; if (!l || !same(l.und) || !Number.isFinite(q) || !q) return bad('Every leg needs the same underlying and a size.'); if (isStock(l)) { if (u.t !== 'eq') return bad('Only shares can be held outright.'); L.push({ ...l, q, mult: 1e6, px: Number.isFinite(l.px) ? l.px : S.cos[u.id].px }); continue; } if (!['C', 'P'].includes(l.cp) || !(k > 0) || !Number.isFinite(k) || !(exp > S.day)) return bad('A leg needs a side, a strike and an expiry that has not happened.'); const o = { ...l, und: u, k, exp, q, mult: l.mult || DV.multOf(u) }; let p = Number.isFinite(l.px) ? l.px : null; if (p == null && opts.fill) { const Q = DV.quoteOpt?.(S, opts.eid || 'P', { ...o, q: Math.trunc(q) || Math.sign(q) }); if (Q?.ok) p = Q.px; } o.px = p ?? DV.optPx(S, o); L.push(o); }
  const O = L.filter((l) => !isStock(l)), first = O.length ? Math.min(...O.map((l) => l.exp)) : S.day + 65, span = first - S.day, days = (Array.isArray(opts.days) && opts.days.length ? opts.days : [0, Math.round(span / 2), span]).map((d) => clamp(Math.round(+d || 0), 0, span)), s0 = DV.spotOf(S, u, first), sf = DV.surface(S, u, Math.max(span / DAYS_YR, .01)), sd = clamp(sf.atm * Math.sqrt(Math.max(span, 5) / DAYS_YR), .05, .9);
  const val = (x, day) => { let v = 0; for (const l of L) { const m = l.q * l.mult / 1e6; if (isStock(l)) { v += m * (x - l.px); continue; } const T = Math.max(0, l.exp - day) / DAYS_YR; if (T <= 1e-6) { v += m * (DV.intrinsic(l.cp, x, l.k) - l.px); continue; } const f = DV.surface(S, u, T, day), iv = Math.max(.03, DV.ivol(S, u, l.k * f.s / x, T, day) + dv); v += m * (DV.optVal(l.cp, x, l.k, T, f.r, f.b, iv, f.amer) - l.px); } return v; }; // sticky moneyness: the smile travels with the price
  const ks = O.map((l) => l.k), lo = Math.max(.01, Math.min(s0 * Math.exp(-2.4 * sd), ...ks.map((k) => k * .9))), hi = Math.max(s0 * Math.exp(2.4 * sd), ...ks.map((k) => k * 1.1)), n = clamp(Math.round(+opts.n || 81), 21, 401), xs = [...new Set([...Array.from({ length: n }, (_, i) => lo + (hi - lo) * i / (n - 1)), ...ks, s0])].sort((a, b) => a - b);
  const curves = days.map((d) => ({ days: d, label: d === 0 ? 'Today' : d >= span ? `At expiry, ${fmtMY(S, first)}` : `In ${d} days`, pts: xs.map((x) => ({ x, y: val(x, S.day + d) })) })), at = (x) => val(x, first), grid = [1e-4, ...xs, hi * 1.6, hi * 3].map((x) => [x, at(x)]), be = []; for (let i = 1; i < grid.length; i++) if (grid[i - 1][1] * grid[i][1] < 0) { const r = solve(at, 0, grid[i - 1][0], grid[i][0], { steps: 1 }); if (r.ok) be.push(r.x); }
  // odd: shares held against calls sold rarely come in round hundreds. Under one contract left over does not make a covered position unlimited
  const up = sum(L, (l) => (l.cp === 'C' || isStock(l) ? l.q * l.mult : 0)) / 1e6, eps = 1e-9 * Math.max(1, ...L.map((l) => Math.abs(l.q * l.mult / 1e6))), odd = L.some((l) => isStock(l) && l.q > 0) && L.some((l) => l.cp === 'C' && l.q < 0) && up < 1e-4 - 1e-12, open = up > eps && !odd, ys = grid.map((g) => g[1]), top = open ? null : Math.max(...(odd && up > eps ? xs.map(at) : ys)), F = sf.F * 1, sT = sf.atm * Math.sqrt(Math.max(span, 1) / DAYS_YR); let pop = 0, ev = 0, W = 0; for (let z = -4; z <= 4.001; z += .05) { const w = Math.exp(-z * z / 2), y = at(F * Math.exp(z * sT - sT * sT / 2)); W += w; ev += w * y; if (y > 0) pop += w; }
  const net = (k) => sum(L, (l) => (isStock(l) ? (k === 'delta' ? l.q : 0) : DV.greeks(S, l)[k] * l.q * l.mult / 1e6)), cost = sum(L, (l) => l.q * l.mult / 1e6 * l.px);
  return { ok: true, und: u, name: DV.undName(S, u), spot: s0, exp: first, days: span, curves, breakevens: be, maxGain: top, maxLoss: up < -eps ? null : Math.min(...ys), pop: pop / W, ev: ev / W, cost, vol: sf.atm, greeks: { delta: net('delta'), gamma: net('gamma'), vega: net('vega'), theta: net('theta') }, legs: L, // null max = unlimited
    msg: `${cost >= 0 ? 'Costs' : 'Collects'} ${money(Math.abs(cost))}. ${open ? 'Unlimited gain' : `Best case ${money(top)}`}, ${up < -eps ? 'unlimited loss' : `worst case ${money(Math.min(...ys))}`}; ${pct(pop / W, 0)} chance of finishing ahead.` };
}
// Templates. z is the strike in standard deviations from the forward; far: the later expiry; S: stock leg, in lots.
export const STRATEGIES = {
  covered: { name: 'Covered call', view: 'Mildly bullish', blurb: 'Own the shares, rent out the upside.', legs: [['S', 1], ['C', -1, .6]] },
  protective: { name: 'Protective put', view: 'Bullish, but insured', blurb: 'Own the shares and a floor under them.', legs: [['S', 1], ['P', 1, -.5]] },
  collar: { name: 'Collar', view: 'Protect a holding cheaply', blurb: 'A put paid for with a call. Popular with founders.', legs: [['S', 1], ['P', 1, -.6], ['C', -1, .6]] },
  straddle: { name: 'Long straddle', view: 'A large move, direction unknown', blurb: 'Pays if anything happens. Bleeds if nothing does.', legs: [['C', 1, 0], ['P', 1, 0]] },
  strangle: { name: 'Long strangle', view: 'A very large move', blurb: 'A cheaper straddle that needs a bigger event.', legs: [['C', 1, .7], ['P', 1, -.7]] },
  bullcall: { name: 'Bull call spread', view: 'Moderately bullish', blurb: 'Buy a call, sell a higher one, cap the ambition.', legs: [['C', 1, 0], ['C', -1, .9]] },
  bearput: { name: 'Bear put spread', view: 'Moderately bearish', blurb: 'Buy a put, sell a lower one.', legs: [['P', 1, 0], ['P', -1, -.9]] },
  bullput: { name: 'Bull put spread', view: 'It will not fall far', blurb: 'Collect premium above a hard floor.', legs: [['P', -1, -.4], ['P', 1, -1.2]] },
  bearcall: { name: 'Bear call spread', view: 'It will not rise far', blurb: 'Collect premium below a hard ceiling.', legs: [['C', -1, .4], ['C', 1, 1.2]] },
  calendar: { name: 'Calendar spread', view: 'Quiet now, restless later', blurb: 'Sell near time, own far time.', legs: [['C', -1, 0], ['C', 1, 0, 'far']] },
  condor: { name: 'Iron condor', view: 'Nothing will happen', blurb: 'Collect from both sides and hope for boredom.', legs: [['P', 1, -1.5], ['P', -1, -.8], ['C', -1, .8], ['C', 1, 1.5]] },
  butterfly: { name: 'Butterfly', view: 'It will land exactly here', blurb: 'Cheap, precise and usually wrong.', legs: [['C', 1, -.8], ['C', -2, 0], ['C', 1, .8, 'mirror']] },
  riskrev: { name: 'Risk reversal', view: 'Strongly bullish, financed', blurb: 'A call paid for by promising to buy lower down.', legs: [['P', -1, -.7], ['C', 1, .7]] },
  conversion: { name: 'Conversion', view: 'No view: arbitrage', blurb: 'Shares, a put, and a short call at one strike. A Treasury bill in disguise.', legs: [['S', 1], ['P', 1, 0], ['C', -1, 0]] },
};
for (const k in STRATEGIES) STRATEGIES[k].id = k;
// o: { exp, far (expiry days), size (contracts per unit leg, default 10), shares (mm: sizes the options to a holding), width (stretches the strikes), dir -1 to reverse, own: true if the shares are already held }
export function strategy(S, id, und, o = {}) {
  const X = Object.hasOwn(STRATEGIES, id ?? '') ? STRATEGIES[id] : null; if (!X) return bad('No such strategy.'); if (!DV.expiries || !DV.strikes) return bad('The derivatives desk is not open.'); const u = DV.undOf(S, und); if (!u) return bad('There is nothing by that name to write an option on.'); const why = DV.listed?.(S, u); if (why) return bad(why);
  const stock = X.legs.some((l) => l[0] === 'S'); if (stock && u.t !== 'eq') return bad(`A ${X.name.toLowerCase()} needs shares, and ${DV.undName(S, u)} has none.`);
  const ex = DV.expiries(S), e1 = ex.includes(+o.exp) ? +o.exp : ex.find((d) => d - S.day >= 55) ?? ex.at(-1), e2 = ex.includes(+o.far) && +o.far > e1 ? +o.far : ex.find((d) => d >= e1 + 60) ?? ex.at(-1), w = numIn(o.width, 1, .2, 4), dir = +o.dir === -1 ? -1 : 1, mult = DV.multOf(u); if (w == null) return bad('That is not a width.'); if (X.legs.some((l) => l[3] === 'far') && e2 <= e1) return bad('There is no later expiry to buy.');
  const sz = o.shares != null ? numIn(o.shares, 0, 0, 1e6) : null, n = sz != null ? Math.floor(sz * 1e6 / mult + 1e-6) : Math.round(numIn(o.size, 10, 1, 1e7) ?? 0); if (!(n >= 1)) return bad('Too small to buy even one contract.');
  const at = (exp, z) => { const T = Math.max(exp - S.day, 1) / DAYS_YR, f = DV.surface(S, u, T), k = f.F * Math.exp(z * w * f.atm * Math.sqrt(T)), ks = DV.strikes(S, u, exp); return ks.reduce((a, b) => (Math.abs(b - k) < Math.abs(a - k) ? b : a)); }, legs = [], used = {};
  for (const [cp, m, z, far] of X.legs) { if (cp === 'S') continue; const exp = far === 'far' ? e2 : e1, ks = DV.strikes(S, u, exp), near = (x) => ks.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a)); let k = far === 'far' ? near(legs[0].k) : far === 'mirror' ? near(2 * legs[1].k - legs[0].k) : at(exp, z); const key = () => cp + k + exp; for (let g = 0; used[key()] && g < 5; g++) k = ks[clamp(ks.indexOf(k) + (z >= 0 ? 1 : -1), 0, ks.length - 1)]; if (used[key()]) return bad('The strikes are too far apart for that shape. Try a longer expiry.'); used[key()] = 1; legs.push({ und: u, cp, k, exp, q: m * n * dir }); }
  const shares = stock ? dir * n * mult / 1e6 : 0, buy = stock && !o.own, P = optionPayoff(S, [...legs, ...(stock ? [{ und: u, cp: 'S', q: shares }] : [])], { fill: true, eid: o.eid, ...(o.payoff || {}) }); if (!P.ok) return P;
  return { ok: true, id, name: X.name, view: X.view, blurb: X.blurb, legs, shares, acts: [...(buy ? [{ type: 'eq.trade', co: u.id, q: shares }] : []), { type: 'opt.combo', legs }], payoff: P, premium: sum(P.legs.filter((l) => !isStock(l)), (l) => l.q * l.mult / 1e6 * l.px), msg: `${X.name} on ${P.name}: ${P.msg}` };
}
export const strategyList = () => Object.values(STRATEGIES).map(({ id, name, view, blurb, legs }) => ({ id, name, view, blurb, stock: legs.some((l) => l[0] === 'S') }));
