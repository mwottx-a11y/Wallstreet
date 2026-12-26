// A quick world for the tests of the municipal market: the game's own economy, and the companies' sales left to wander, without the rest of the engine. A year takes about a tenth of a second.
import { newGame } from '../js/engine/index.js'; import { macroDaily, macroWeekly } from '../js/engine/macro.js'; import { mkRng, rndn, rnd } from '../js/engine/util.js'; import muni, { ensure } from '../js/engine/muni.js';
export function lite(seed, scenario = 'modern', { start } = {}) {
  const S = newGame({ seed, scenario, years: 0 }); start?.(S); ensure(S); const R = mkRng(seed + '|lite'), ids = [...new Set(Object.values(S.muni.is).flatMap((x) => x.emp.map((e) => e.co)))]; const E = { S, R, ids };
  E.day = () => { S.day++; const m0 = S.mac.mkt; macroDaily(S); if (S.day % 5 === 0) { macroWeekly(S); for (const i of ids) { const c = S.cos[i]; if (c.status === 'dead') continue; const k = Math.exp(S.mac.infl / 52 - .0098 / 52 + .14 / Math.sqrt(52) * rndn(R)); for (const s of c.segs) s.rev *= k; if (rnd(R) < .015 / 52) { c.status = 'dead'; S.cases.push({ co: i, outcome: 'liquidated' }); } } } S.dI = Math.exp(S.mac.mkt - m0) - 1 + .07 / 260; S.idx *= 1 + S.dI; S.idxR = S.dI; S.news.length = 0; muni.daily(S); if (S.day % 260 === 0) muni.yearly(S); return S; };
  return E;
}
export const quant = (a, q) => { const s = [...a].sort((x, y) => x - y); return s[Math.round(q * (s.length - 1))]; }, avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
