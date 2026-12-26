// A bench for the tests of chapter 9: one world with a few issuers left in it, copied and run by the day through the municipal half alone, so that hundreds of cases take seconds.
import { newGame } from '../js/engine/index.js'; import * as MU from '../js/engine/muni.js'; import * as c9 from '../js/engine/c9.js'; import { moveMuni } from '../js/engine/ledger.js';
const clone = (x) => JSON.parse(JSON.stringify(x));
export function bench(ids, { scenario = 'modern', seed = 'bench', cash = 5e4 } = {}) { // an open market in which only these are left, and nobody is in trouble
  const S = newGame({ seed, scenario, years: 0, difficulty: 'partner' }); MU.ensure(S); const M = S.muni, keep = new Set(ids); M.cases = []; for (const x of Object.values(M.is)) { if (x.st > 2) x.st = 0; if (x.lean) { x.gl = x.adj = 0; x.res = .1 * x.rev; delete x.lean; } } for (const k in M.bd) { const b = M.bd[k]; delete b.stop; if (!keep.has(b.is)) delete M.bd[k]; } for (const k in M.is) if (!keep.has(k)) delete M.is[k]; S.ents.P.cash = cash; S.news = []; return S;
}
export function sink(S0, id, n, o = {}) { // a copy in which this one has run out, and he holds a share of every bond or of some
  const S = clone(S0), M = S.muni, x = M.is[id]; M.rng = Math.imul(n + 1, 2654435761) >>> 0; x.res = -.05 * x.rev; x.adj = x.room; x.x = o.x ?? -.1; MU.mark(S); if (o.own && !o.late) hold(S, id, o.own); const c = c9.openCase(S, x); MU.mark(S); if (o.own && o.late) hold(S, id, o.own); return [S, c];
}
export function hold(S, id, own) { for (const b of MU.bondsOf(S.muni, id)) { const f = (typeof own === 'number' ? own : own[b.pl] || 0) * b.f; if (f > 0) { const from = b.h.ST || 0; moveMuni(S, 'ST', 'P', b, Math.min(f, from), b.px); } } }
export function day(S) { S.day++; c9.cases(S); MU.mark(S); }
export function until(S, f, max = 1500) { for (let i = 0; i < max && !f(); i++) day(S); return f(); }
export function tallyOf() { const T = {}; return { T, add(k, p, o) { const t = (T[k] ||= { n: 0, p: 0, o: 0 }); t.n++; t.p += p; t.o += o ? 1 : 0; }, gap(k) { const t = T[k]; return (t.o - t.p) / t.n; }, say: () => Object.entries(T).map(([k, t]) => `${k}: ${t.n}, shown ${(t.p / t.n).toFixed(3)}, happened ${(t.o / t.n).toFixed(3)}`).join('; ') }; }
