// The year before the player arrives. A new game simulates four quarters with nobody at the desk, so
// day one opens with charts, financial statements, news, and grudges already in place. The
// macro path is steered from `pre` into the scenario's opening conditions, so "After the flood"
// really does begin with a flood.
import { newGame, SCENARIOS, DIFFICULTY } from './state.js';
import { step } from './sim.js';
import { netWorth } from './market.js';
import { DAYS_YR, lerp, sig } from './util.js';
import { newPort } from './ledger.js';
import { refreshLiquidity } from './company.js';
import { capital, hazard, repriceDebt } from './valuation.js';

const PRE = {
  modern: { phase: 'exp', short: .0425, infl: .029, gap: .002, cr: .1, mkt: -.02 },
  binge: { phase: 'rec', short: .012, infl: .02, gap: -.03, cr: .7, mkt: -.22 },
  junk: { phase: 'exp', short: .073, infl: .028, gap: .001, cr: .05, mkt: -.1 },
  bust: { phase: 'late', short: .042, infl: .036, gap: .01, cr: .05, mkt: .05 },
};
// The prologue is spent in a kinder market, where management refinances everything a year ahead. If that stood, a crash
// would arrive to find nobody owing anything soon. So the weak are given the maturities they would have had if the window
// had shut on them: what is left of each term shrinks, never below ninety days, and the paper is renamed and remarked.
function wall(S, f) {
  for (const id of S.order) {
    const co = S.cos[id]; if (co.status === 'dead' || co.status === 'ch11' || !(co.h > .03)) continue; let n = 0;
    for (const i of co.debt) { const D = S.debts[i], left = D.mat - S.day; if (D.kind === 'RCF' || left <= 90) continue; D.mat = S.day + Math.round(90 + (left - 90) * f); D.callDay = Math.min(D.callDay, D.mat); D.name = D.name.replace(/due \d{4}$/, `due ${+S.start.slice(0, 4) + Math.floor(D.mat / DAYS_YR)}`); n++; }
    if (n) { refreshLiquidity(S, co); const k = capital(S, co); co.h = hazard(S, k.V, k.D, k.vol, co.liq); repriceDebt(S, co, k); }
  }
}
export function startGame(opts = {}) { const g = prologue(opts); let r; while (!(r = g.next()).done); return r.value; }
// Generator form: yields progress 0..1 between days so a slow phone can keep painting.
export function* prologue(opts = {}) {
  const S = newGame({ ...opts, prologue: true }), sc = SCENARIOS[S.opts.scenario] || SCENARIOS.modern, pre = PRE[S.opts.scenario] || PRE.modern, m = S.mac, script = S.script;
  S.script = {}; S.flags.prologue = true;
  const P = S.ents.P, cash0 = P.cash; P.cash = 0;
  Object.assign(m, { phase: pre.phase, short: pre.short, infl: pre.infl, gap: pre.gap, crL: pre.cr, cr: Math.exp(pre.cr), mkt: pre.mkt });
  const w = {}; // steer: noise is kept, drift is replaced
  for (let d = 1; d <= DAYS_YR; d++) {
    const t = d / DAYS_YR, e = S.opts.scenario === 'bust' ? t * t * (3 - 2 * t) : t; // floods arrive in the middle
    step(S); if (S.over) S.over = null;
    const pull = .04 + .5 * t ** 6; m.mkt = lerp(m.mkt, lerp(pre.mkt, sc.mkt, e), pull); m.crL = lerp(m.crL, lerp(pre.cr, sc.cr, e), pull); m.cr = Math.exp(m.crL);
    m.infl = lerp(m.infl, lerp(pre.infl, sc.infl, t), pull); m.gap = lerp(m.gap, lerp(pre.gap, sc.gap, e), pull); m.phase = t > .55 ? sc.phase : pre.phase; m.phaseDay = Math.min(m.phaseDay, S.day); if (sc.phase === 'rec') m.vix = lerp(m.vix, lerp(18, 38, e), .06);
    if (S.day % 32 === 0) m.short = Math.round(lerp(pre.short, sc.short, t) * 400) / 400;
    yield t;
  }
  if (sc.scar) m.scar = sc.scar; m.short = sc.short; m.phaseDay = S.day - 60; m.nextFed = S.day + 18;
  if (sc.wall) wall(S, sc.wall);
  // hand over: the player gets a clean slate, the world keeps its history
  const k = 1000 / S.idx; S.idx = 1000; for (const a of [S.hist.idx, S.idxd]) for (let i = 0; i < a.length; i++) a[i] = sig(a[i] * k, 6);
  Object.assign(P, { cash: cash0, port: newPort(), cf: {}, tax: { st: 0, lt: 0, ord: 0, div: 0, carry: 0, paid: 0 }, stats: { realized: 0 }, nwd: S.idxd.map(() => cash0), heat: 0, rep: 50 }); S.hist.nw = S.hist.nw.map(() => cash0);
  S.inbox = []; S.log = []; S.goals = {}; S.watch = []; S.script = script; S.news = S.news.slice(-160); S.over = null;
  const keep = S.flags; S.flags = { t0: S.day, research: keep.research, stakes: keep.stakes }; for (const f in keep) if (!(f in S.flags) && !['prologue', 'tl', 'ev', 'tips', 'as'].includes(f)) S.flags[f] = keep[f];
  S.endDay = S.opts.years ? S.day + S.opts.years * DAYS_YR : null;
  return S;
}
