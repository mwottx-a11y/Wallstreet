// What happens to an issuer that cannot pay. Of this file only the last resort exists yet: no court, in which holders and town talk until they agree. Exchange offers, chapter 9 and Title III come
// before it when they are built (docs/MUNI_MODEL.md, sections 8 to 10), and a case of the kind below then simply runs to its end.
//
// Case = { id, is, kind, d0, stage, next, est: {class: {claim, est}} }. In M.cases while it is open, a line in M.done afterwards.
import { rnd, rndn, clamp, sig, sum, money, pct, fmtMY, dateOf, DAYS_YR } from './util.js';
import { swapMuni } from './ledger.js';
import { ISSUER, PLEDGE } from '../data/munis.js';
import * as muni from './muni.js';

export const LEFT = { nocourt: 0 }; // years a holder still waits after the stage he is in has run its course
export const worth = (c, pl, est) => Math.min(1, est * PLEDGE[pl].nc); // what a class can look for at this stage, against counsel's estimate
export const caseOf = (S, is) => S.muni?.cases.find((c) => c.is === is) || null;

// Out of money, and out of things to raise. Nothing is paid from today. The day the talks are thought to end is drawn now and printed, like everything else.
export function openCase(S, x) {
  const M = S.muni, I = ISSUER[x.id], L = muni.bondsOf(M, x.id), E = muni.estimate(S, M, x, L), c = { id: 'k' + ++M.nid, is: x.id, kind: x.id.startsWith('PR') ? 't3' : 'c9', d0: S.day, stage: 'nocourt', next: S.day + Math.round(DAYS_YR * (1 + rnd(M))), est: {} };
  for (const k in E) c.est[k] = { ...E[k] }; M.cases.push(c); x.st = 5; x.since = S.day; for (const b of L) if (!b.esc) b.stop = S.day; const date = fmtMY(S, c.next).replace(/^(\w+) ’(\d+)$/, (_, m, y) => `${m} ${dateOf(S, c.next).getUTCFullYear()}`);
  const amt = money(sum(L, (b) => (b.stop ? b.f : 0))); muni.wireM(S, 'm_stop', I, { amt }, { imp: 3, tone: -1 }); muni.wireM(S, 'm_nocourt', I, { date }, { imp: 1, tone: -1 });
  const mine = L.filter((b) => b.stop && b.h.P > 0); if (mine.length) { const q = sum(mine, (b) => b.h.P); muni.letter(S, 'stop', { is: I.sh, name: I.name, held: money(q), est: (100 * sum(mine, (b) => b.h.P * worth(c, b.pl, E[b.pl].est)) / q).toFixed(0), date }, { pause: true, is: I.id }); }
  return c;
}
export function cases(S) { for (const c of [...S.muni.cases]) if (S.day >= c.next) settle(S, c); }

// They agree, within a tenth of what counsel said. Every class gets new bonds of one issue, in the amount that makes them worth its share, and the issuer starts again.
function settle(S, c) {
  const M = S.muni, x = M.is[c.is], I = ISSUER[c.is], L = muni.bondsOf(M, c.is).filter((b) => b.stop), E = muni.estimate(S, M, x), v = {}; for (const b of L) v[b.pl] ??= clamp(worth(c, b.pl, E[b.pl].est) * Math.exp(.1 * rndn(M)), .02, 1.05);
  const own = L.filter((b) => b.h.P > 0), q = sum(own, (b) => b.h.P), F = sum(L, (b) => b.f), all = sum(L, (b) => b.f * v[b.pl]) / F, got = sum(own, (b) => b.h.P * v[b.pl]);
  Object.assign(x, { st: 6, since: S.day, adj: 0, x: I.k === 'E' ? 0 : Math.max(x.x, 0) + .6 * Math.max(0, 1 - x.act), gl: 0, res: (I.k === 'E' ? .4 : .08) * x.rev, room: I.k === 'E' ? .08 : .06 }); if (I.k === 'E') x.dsc = 1.35; else { x.fx = Math.min(x.fx, .17); x.pf = x.pf0 = Math.max(x.pf, .6); }
  M.cases = M.cases.filter((k) => k !== c); if (I.k === 'E') { x.ds = muni.K.ds * F * all; x.lev = clamp(x.rev / (x.dsc * x.ds), 1, 3.2); } muni.mark(S, M);
  const b = muni.floatNew(S, M, x, I.k === 'E' ? L[0].pl : 'LT', 0, { T: 25, call: 10 }); for (const o of L) swapMuni(S, o, b, v[o.pl]); x.rat = Math.round(x.s); const yr = dateOf(S, b.mat).getUTCFullYear();
  M.done.unshift({ id: c.id, is: c.is, d0: c.d0, d1: S.day, how: 'nocourt', v: Object.fromEntries(Object.entries(v).map(([k, z]) => [k, sig(z, 3)])), all: sig(all, 3), mine: q > 0 ? { q: sig(q, 5), got: sig(got, 5) } : null }); if (M.done.length > 12) M.done.pop();
  muni.wireM(S, 'm_out', I, { cents: (100 * all).toFixed(0), year: yr }, { imp: 2, tone: 0 }); if (q > 0) muni.letter(S, 'out', { is: I.sh, name: I.name, held: money(q), face: money(b.h.P), cpn: pct(b.cpn, 2), year: yr, val: money(got), cents: (100 * got / q).toFixed(0) }, { pause: true, is: I.id });
}
