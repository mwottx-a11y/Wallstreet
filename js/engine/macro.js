// The weather. Business cycle, central bank, yield curve, credit conditions, equity risk appetite,
// industry conditions, and commodities. Daily noise, weekly economics.
import { IND, IND_IDS, CMD, CMD_IDS } from '../data/industries.js';
import { rnd, rndn, chance, pick, clamp, sig, pct, px as fpx, DAYS_YR } from './util.js';
import { news } from './news.js';
import { priceGovs, newGov } from './state.js';
import { ent, income, realize, cash } from './ledger.js';
import { yld, soak } from './valuation.js';

const DT = 1 / DAYS_YR, SD = Math.sqrt(DT);
export const PHASES = {
  exp: { name: 'Expansion', gdp: .027, cr: -.12, mkt: .05, mean: 4.2 },
  late: { name: 'Late cycle', gdp: .020, cr: .05, mkt: .06, mean: 1.5 },
  rec: { name: 'Recession', gdp: -.026, cr: .85, mkt: -.26, mean: .85 },
  recov: { name: 'Recovery', gdp: .036, cr: .15, mkt: -.02, mean: 1.3 },
};
export const SCAR = .15; // a crash leaves people asking to be paid more for owning shares, long after the recession it came with. How fast they forget, a year
const NEXT = { exp: 'late', late: 'rec', rec: 'recov', recov: 'exp' };

// Nobody knows the day a cycle turns. The committee that dates them says so five to seven months later, when the figures have already told everybody who reads them (forecast.js, recession).
const DATED = { rec: ['recession_start', 3], recov: ['recession_end', 3], exp: ['expansion', 2] };
export function setPhase(S, p) { const m = S.mac; m.phase = p; m.phaseDay = S.day; if (DATED[p]) (m.told ||= []).push({ k: p, d: S.day + 110 + S.day % 45 }); }
function gazette(S) { const m = S.mac; while (m.told?.length && m.told[0].d <= S.day) { const [k, imp] = DATED[m.told.shift().k]; news(S, k, {}, { imp }); } }

export function macroDaily(S) {
  const m = S.mac, P = PHASES[m.phase];
  // risk appetite and volatility: linked, negatively correlated
  const z = rndn(S), z2 = rndn(S), vf = m.vix / 17, sm = .115 * vf;
  let shock = 0;
  if (chance(S, .0022 * vf)) { shock = -(.02 + .035 * rnd(S)) * vf ** .5; } // air pocket
  if (m.scar) m.scar = Math.abs(m.scar) < .002 ? 0 : m.scar * (1 - SCAR * DT);
  const dm = 1.6 * (P.mkt + (m.phase === 'rec' ? 0 : m.scar || 0) - m.mkt) * DT + sm * SD * z + shock;
  m.mkt = clamp(m.mkt + dm, -1.0, .55); m.dm = dm;
  m.vix = clamp(m.vix * Math.exp(4.0 * Math.log((m.phase === 'rec' ? 25 : m.phase === 'late' ? 18.5 : 15.5) / m.vix) * DT + .85 * SD * (-.72 * z + .69 * z2) - shock * 5.5), 9, 92);
  // credit conditions follow the market with a lag, and have a life of their own
  m.crL = clamp(m.crL + 1.8 * (P.cr - m.mkt * .6 - m.crL) * DT + .38 * SD * (-.6 * z + .8 * rndn(S)) - shock * 1.6, -.6, 1.9); m.cr = Math.exp(m.crL);
  // term premium and curve shocks
  m.lvlShock = clamp(m.lvlShock - .9 * m.lvlShock * DT + .0085 * SD * (rndn(S) + .15 * z), -.02, .025);
  if (m.told?.length) gazette(S); if (S.day >= m.nextFed) fed(S);
  for (const c of CMD_IDS) cmdDaily(S, c, z);
  for (const i of IND_IDS) { const x = S.ind[i]; x.lvl = clamp(x.lvl - .7 * x.lvl * DT + .10 * vf ** .5 * SD * rndn(S), -.6, .6); }
  priceGovs(S); maturingGovs(S);
}

// ---------- how far shares move ----------
// m.vix is the nerve of the market and drives everything above. The index itself makes rather less of it: the figures are what 8,000 days of eight worlds delivered (docs/BALANCE.md).
// Contracts on the index are priced from swing(), plus a premium for whoever has to pay when it is exceeded, and the volatility index on every screen is read off those contracts.
export const STIR = { base: .0049, nerve: .553, usual: .19, k: 4, over: .004 }; // usual: what m.vix comes back to, at k a year. over: the premium at the money. A variance swap pays about as much again for the skew
export const stir = (v) => STIR.base + STIR.nerve * (v / 100) ** 2; // the index's variance, at a yearly rate, on a day when m.vix is v
export const nerve = (v, T) => { const x = STIR.k * Math.max(T, 1e-6), u = STIR.usual ** 2; return u + ((v / 100) ** 2 - u) * (1 - Math.exp(-x)) / x; }; // m.vix squared, on average over the T years from here
export const swing = (v, T) => Math.sqrt(STIR.base + STIR.nerve * nerve(v, T)); // the index's volatility over T years, to be expected from here
export const vixOf = (x) => { const a = swing(typeof x === 'number' ? x : x.mac.vix, 21 / DAYS_YR) + STIR.over; return 100 * a * (1.05 + .022 * a); }; // the volatility index as quoted: a month's variance strike, which is that of fairVar() in derivs.js to a tenth of a point. From a state, or from m.vix as S.hist.vix keeps it

function cmdDaily(S, c, zm) {
  const C = CMD[c], q = S.cmd[c], gap = S.mac.gap;
  const seas = season(c, S.day);
  const tgt = C.dem * gap * 3.2 + (q.shock || 0);
  q.x += C.k * (tgt - q.x) * DT + C.vol * SD * (.93 * rndn(S) + .37 * Math.sign(C.dem) * zm);
  if (q.shock) q.shock *= 1 - EASES * DT;
  if (q.press) { q.x += q.press; q.press *= .8; if (Math.abs(q.press) < 1e-5) q.press = 0; } // order-flow pressure
  if (chance(S, .0011 * C.vol / .3)) { const up = chance(S, .62), j = (up ? 1 : -1) * C.vol * (.25 + .5 * rnd(S)); q.x += j * .5; q.shock = (q.shock || 0) + j; news(S, C.grp === 'Grains' || C.grp === 'Softs' ? (up ? 'cmd_weather' : 'cmd_crash') : up ? 'cmd_spike' : 'cmd_crash', { cmd: C.name, pct: pct(Math.abs(Math.exp(j * .5) - 1), 0), px: fpx(C.px * q.trend * Math.exp(q.x + seas)) }, { imp: 2, tone: 0 }); }
  q.trend *= 1 + (S.mac.infl * .7) * DT; q.x = clamp(q.x, -2.2, 2.2);
  q.p0 = q.px; q.seas = seas; q.px = C.px * q.trend * Math.exp(q.x + seas);
}
// ---------- futures ----------
// The spot price strays from a drifting cost curve and gives all of it back at C.k a year, so that is what a contract says: the price this process leads to on average, less a little
// for whoever carries the risk. The option desk, the Lab and the shares of those who sell the stuff read the same functions, or they would disagree about the same barrel.
//   lasts(c, T)   how much of today's deviation is left in T years
//   follow()      how much of a target that itself fades at b a year the price has gone after by then
export const EASES = 1.4; // a shortage that makes the news is half in the price on the day, and made good at this rate a year
export const RISK = { base: .01, carry: .25 }; // what a buyer of futures is paid a year for the risk: more in things that are wanted in a hurry
const TIGHT = .0011 * DAYS_YR / .3 * .24 * .5; // surprises come oftener than gluts: their yearly sum, for a volatility of one
export const lasts = (c, T) => Math.exp(-CMD[c].k * T);
export const settles = (c, T) => { const x = 2 * CMD[c].k * Math.max(T, 1 / DAYS_YR); return Math.sqrt((1 - Math.exp(-x)) / x); }; // a contract's volatility from now to delivery against the spot price's (Samuelson): most of what moves the spot today is gone by then
const follow = (k, b, T) => (Math.abs(k - b) < 1e-6 ? k * T * Math.exp(-k * T) : k / (k - b) * (Math.exp(-b * T) - Math.exp(-k * T)));
export const season = (c, day) => { const C = CMD[c]; return C.seas ? C.seas * Math.cos(2 * Math.PI * ((day % DAYS_YR) - C.pk) / DAYS_YR) : 0; };
export function futAt(c, T, { x, shock = 0, gap, infl, carry, cost, day }) { // cost: the cost curve today, in dollars. day: when it settles
  const C = CMD[c], k = C.k, e = Math.exp(-k * T), J = TIGHT * C.vol * C.vol, eased = follow(k, EASES, T);
  const mid = x * e + shock * eased + 3.2 * C.dem * gap * follow(k, .35, T) + J * ((1 - e) * (.5 / k + 1 / EASES) - eased / EASES), trend = .7 * (.021 * T + (infl - .021) * (1 - Math.exp(-1.6 * T)) / 1.6);
  return cost * Math.exp(mid + trend + C.vol * C.vol * (1 - e * e) / (4 * k) - Math.max(0, RISK.base + RISK.carry * carry) * T + season(c, day));
}
export function futPx(S, c, T) { // T in years
  const q = S.cmd[c]; T = Math.max(0, T); return futAt(c, T, { x: q.x, shock: q.shock, gap: S.mac.gap, infl: S.mac.infl, carry: q.carry, cost: CMD[c].px * q.trend, day: S.day + T * DAYS_YR });
}

function fed(S) {
  const m = S.mac; m.nextFed = S.day + 32;
  const tgt = Math.max(0, m.neutral + 1.5 * (m.infl - .02) + .9 * m.gap - (m.phase === 'rec' ? .012 : 0) - (m.mkt < -.35 ? .006 : 0));
  const d = tgt - m.short; let mv = 0;
  if (d > .0045) mv = d > .025 ? .005 : .0025; else if (d < -.0045) mv = d < -.03 ? -.0075 : d < -.014 ? -.005 : -.0025;
  if (mv < 0 && m.short + mv < .0005) mv = -(m.short - .0005);
  m.short = Math.max(.0005, m.short + mv); m.lastFed = mv;
  const v = { val: pct(m.short, 2) };
  if (mv > 1e-5) { news(S, 'rate_hike', v, { imp: 2 }); m.mkt -= mv * 1.2; } else if (mv < -1e-5) { news(S, 'rate_cut', v, { imp: 2 }); m.mkt -= mv * .8; } else news(S, 'rate_hold', v, { imp: 1 });
}

export function macroWeekly(S) {
  const m = S.mac, P = PHASES[m.phase], W = 1 / 52, age = (S.day - m.phaseDay) / DAYS_YR;
  m.gdp += (P.gdp - m.gdp) * .07 + rndn(S) * .0016;
  m.gap = clamp(m.gap + (m.gdp - .019) * W - m.gap * .35 * W, -.075, .045);
  m.unemp = clamp(m.unemp + ((.043 - .45 * m.gap) - m.unemp) * .05, .025, .14);
  const oil = S.cmd.CL.x; let it = .021 + .30 * m.gap + .009 * clamp(oil, -1, 1.5);
  if (S.script.inflShock) { if (S.day > 60) { it += S.script.inflShock; S.script.inflShock *= 1 - .9 * W; if (S.script.inflShock < .004) S.script.inflShock = 0; } }
  const pi0 = m.infl; m.infl = clamp(m.infl + (it - m.infl) * .03 + rndn(S) * .0007, -.02, .14);
  if (S.day % 65 === 20) { const d = m.infl - (m.inflPrint ?? pi0); if (Math.abs(d) > .003) news(S, d > 0 ? 'infl_hot' : 'infl_cool', { val: pct(m.infl) }, { imp: 2 }); m.inflPrint = m.infl; }
  // phase transitions: tight money and inverted curves really do bring recessions on
  let hz = 1 / P.mean; const inv = yld(S, 10) - m.short;
  if (m.phase === 'late') hz *= clamp(1.1 - inv * 60, .4, 3); if (m.phase === 'exp') hz *= age < 1.2 ? .15 : 1 + Math.max(0, m.gap) * 25;
  if (m.phase === 'rec') hz *= age < .45 ? .1 : 1.5; if (m.phase === 'recov') hz *= age < .5 ? .1 : 1.2;
  if (chance(S, hz * W)) setPhase(S, NEXT[m.phase]);
  if (S.script.crash && S.day > 195 && S.day < 235 && chance(S, .15)) { S.script.crash = false; m.mkt -= .19; m.vix = Math.min(90, m.vix * 2.6); m.crL += .3; news(S, 'crash', { val: '22%' }, { imp: 3 }); }
  for (const i of IND_IDS) { const x = S.ind[i]; x.g += -.55 * x.g * W + .022 * Math.sqrt(W) * rndn(S); x.m += -.5 * x.m * W + .055 * Math.sqrt(W) * rndn(S); x.h.push(sig(x.lvl, 3)); if (x.h.length > 260) x.h.shift(); }
  soak(S);
  // refresh on-the-run Treasuries every half year
  if (S.day % 130 === 0 && S.day > 0) for (const [T, n] of [[2, '2-Year Note'], [5, '5-Year Note'], [10, '10-Year Note'], [30, '30-Year Bond']]) newGov(S, T, n);
  if (S.day % 65 === 0 && S.day > 0) for (const [T, n] of [[.25, '3-Month Bill'], [.5, '6-Month Bill'], [1, '1-Year Bill']]) newGov(S, T, n);
}
function maturingGovs(S) {
  const own = []; for (const m of [S.ents, S.cos]) for (const k in m) { const e = m[k]; for (const _ in e.port.gov) { own.push([k, e]); break; } } // who holds any at all: a dozen names out of four hundred, asked once and not once for each issue
  for (const id in S.govs) {
    const g = S.govs[id], left = g.mat - S.day;
    const each = (f) => { for (const [k, e] of own) { const p = e.port.gov[id]; if (p) f(k, p, e); } };
    // Coupons are credited by the day, which is what the continuous-coupon price assumes: no accrued interest to trade, and
    // nothing to gain by owning a note overnight. g.cd: the day paid to (saves from before it existed were paid half-yearly).
    if (g.cpn) { const due = S.day - (g.cd ?? Math.max(g.issued, S.day - 1 - (129 - (left % 130 + 130) % 130))); if (due > 0) each((k, p) => income(S, k, p.q * g.cpn * due / DAYS_YR)); g.cd = S.day; }
    if (left <= 0) { each((k, p, e) => { cash(S, k, p.q, S.cos[k] ? 'inv' : 'trade'); realize(S, k, p.q - p.cost, S.day - p.day); delete e.port.gov[id]; }); delete S.govs[id]; }
    else if (S.day - g.issued > 200 && !g.held) { let held = false; each(() => { held = true; }); if (!held && Object.values(S.govs).some((h) => h.id !== id && h.bench === g.bench && h.issued > g.issued)) delete S.govs[id]; }
  }
}
export function forecastMacro(S) { // simple published consensus: decays toward phase norms. Deliberately imperfect.
  const m = S.mac, P = PHASES[m.phase];
  return [0, .25, .5, 1, 2, 3].map((T) => { const k = Math.exp(-T / 1.2); return { T, gdp: P.gdp * k + .02 * (1 - k), infl: m.infl * k + .021 * (1 - k), short: m.neutral + (m.short - m.neutral) * Math.exp(-T * .45), y10: yld(S, 10) * k + (m.neutral + m.tp) * (1 - k) }; });
}
