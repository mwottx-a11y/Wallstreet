// Headless economy check: node tools/simulate.mjs [years] [scenario] [seed]
import { newGame } from '../js/engine/state.js';
import { step } from '../js/engine/sim.js';
import { audit, totalDebt } from '../js/engine/ledger.js';
import { estEbitda, coRev, RATINGS } from '../js/engine/valuation.js';
try { await import('../js/engine/index.js'); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e; }
const [yrs = 10, sc = 'modern', seed = 'a'] = process.argv.slice(2);
const S = newGame({ seed, scenario: sc, years: 0 });
const alive = () => S.order.map((i) => S.cos[i]).filter((c) => c.status !== 'dead');
const q = (a, p) => { a = [...a].sort((x, y) => x - y); return a[Math.floor(p * (a.length - 1))]; };
function snap(l) {
  const A = alive(), pub = A.filter((c) => c.status === 'public'), mc = pub.map((c) => c.px * c.shares), lev = pub.map((c) => totalDebt(S, c) / Math.max(estEbitda(c), .01));
  const m = S.mac, spr = Object.values(S.debts).filter((d) => d.face > 0).map((d) => d.px);
  console.log(l.padEnd(5), m.phase.padEnd(5), `idx ${S.idx.toFixed(0)} n${pub.length}/${A.length} ch11:${A.filter((c) => c.status === 'ch11').length} fb${S.flags.fallbacks || 0} | gdp ${(m.gdp * 100).toFixed(1)} gap ${(m.gap * 100).toFixed(1)} inf ${(m.infl * 100).toFixed(1)} ff ${(m.short * 100).toFixed(2)} vix ${m.vix.toFixed(0)} cr ${m.cr.toFixed(2)} mkt ${m.mkt.toFixed(2)} | mcap q10/50/90 ${[.1, .5, .9].map((p) => q(mc, p).toFixed(0)).join('/')} tot ${(mc.reduce((a, b) => a + b, 0) / 1e6).toFixed(2)}tn | lev ${[.25, .5, .75, .9].map((p) => q(lev, p).toFixed(1)).join('/')} | dpx ${[.02, .1, .5].map((p) => q(spr, p).toFixed(2)).join('/')} h50/90 ${[.5, .9, .97].map((p) => (q(pub.map((c) => c.h), p) * 100).toFixed(1)).join('/')}%`);
}
snap('start');
const rat = {}; for (const c of alive()) rat[RATINGS[c.rat]] = (rat[RATINGS[c.rat]] || 0) + 1; console.log('ratings', JSON.stringify(rat));
const cheap = alive().map((c) => c.px * c.shares).filter((x) => x < 250).length; console.log('mcaps under $250m:', cheap);
const t0 = performance.now(), rets = [];
for (let d = 1; d <= yrs * 260; d++) { step(S); rets.push(S.idxR); if (d % 130 === 0) snap('y' + (d / 260).toFixed(1)); if (d % 260 === 0) { const b = audit(S); if (b.length) { console.log('AUDIT', b.length, b.slice(0, 5)); } } }
const ms = (performance.now() - t0) / (yrs * 260), mu = rets.reduce((a, b) => a + b, 0) / rets.length, sd = Math.sqrt(rets.reduce((a, b) => a + (b - mu) ** 2, 0) / rets.length);
console.log(`ms/day ${ms.toFixed(2)} | index CAGR ${((S.idx / 1000) ** (1 / yrs) * 100 - 100).toFixed(1)}% vol ${(sd * Math.sqrt(260) * 100).toFixed(1)}% | save ${(JSON.stringify(S).length / 1e6).toFixed(2)}MB`);
const cnt = {}; for (const n of S.news) cnt[n.key] = (cnt[n.key] || 0) + 1; console.log(JSON.stringify(cnt));
