// A good example out of the player's own world: something he holds if it will do, otherwise something large and ordinary. Each returns null when there is
// nothing suitable, and the lesson falls back on its round numbers. They only look: no draw, no write, and nothing that is not public knowledge.
import { facts } from '../analytics/dealmath.js';
import { veiled } from '../engine/valuation.js';
import { listed } from '../engine/derivs.js';
import { offerVal } from '../engine/deals.js';
import { DAYS_YR } from '../engine/util.js';

const yes = () => true, P = (S) => S.ents.P.port, years = (S, d) => (d - S.day) / DAYS_YR, best = (L, score) => { let b = null, s = Infinity; for (const x of L) { const v = score(x); if (v < s) { s = v; b = x; } } return b; };
export const open = (S, c) => !!c && c.status === 'public' && !c.pv && !veiled(S, c); // listed, solvent as far as anybody knows, and with a price

// {c, f, mine, q}: f is the fact sheet (analytics/dealmath.js) with everything the company page shows. test(c, f)
export function stock(S, test = yes, o = {}) {
  const at = (id, mine) => { const c = S.cos[id]; if (!open(S, c)) return null; const f = facts(S, c); return test(c, f) ? { c, f, mine, q: P(S).eq[id]?.q || 0 } : null; };
  const own = Object.keys(P(S).eq).filter((k) => S.cos[k] && (o.short ? P(S).eq[k].q < 0 : P(S).eq[k].q > 0)).sort((a, b) => Math.abs(P(S).eq[b].q) * S.cos[b].px - Math.abs(P(S).eq[a].q) * S.cos[a].px); for (const k of own) { const x = at(k, true); if (x) return x; }
  const size = (id) => S.cos[id].px * S.cos[id].shares, rest = [...S.watch.filter((k) => S.cos[k]), ...S.order.filter((k) => open(S, S.cos[k]) && !S.cos[k].deal && !S.cos[k].dis).sort((a, b) => Math.abs(Math.log(size(a) / 4000)) - Math.abs(Math.log(size(b) / 4000)))]; for (const k of rest) { const x = at(k, false); if (x) return x; } // about $4bn: neither a giant nor a rounding error
  return null;
}
// A bond with a fixed coupon: {d, c, gov, mine, name, px, y, cpn, T, q}. A Treasury if no company has one that will do. test(d, c, T)
export function bond(S, test = yes) {
  const ok = (d) => { const c = S.cos[d.co], T = years(S, d.mat); return d.fix && !d.pv && !d.conv && d.face > 1 && d.px > 0 && d.kind !== 'RCF' && open(S, c) && !c.dis && T > 2 && d.y !== null && isFinite(d.ytm) && test(d, c, T); }, out = (d, mine) => ({ d, c: S.cos[d.co], gov: false, mine, name: `${S.cos[d.co].name} ${d.name}`, px: d.px, y: d.ytm, cpn: d.cpn, T: years(S, d.mat), q: P(S).debt[d.id]?.q || 0 });
  const own = Object.keys(P(S).debt).map((k) => S.debts[k]).filter((d) => d && P(S).debt[d.id].q > 0 && ok(d)); if (own.length) return out(best(own, (d) => -P(S).debt[d.id].q * d.px), true);
  const d = best(Object.values(S.debts).filter(ok), (x) => Math.abs(years(S, x.mat) - 8) + Math.abs(x.px - 1) * 10 + Math.max(0, S.cos[x.co].rat - 9)); return d ? out(d, false) : treasury(S);
}
export function treasury(S, T = 8) { const g = best(Object.values(S.govs || {}).filter((x) => x.cpn > 0 && years(S, x.mat) > 1), (x) => Math.abs(years(S, x.mat) - T)); return g ? { d: g, c: null, gov: true, mine: (P(S).gov[g.id]?.q || 0) > 0, name: g.name, px: g.px, y: g.y, cpn: g.cpn, T: years(S, g.mat), q: P(S).gov[g.id]?.q || 0 } : null; }
// A bid everybody has read about, with a price: {d, c, offer (a share, whatever it is paid in), mine}. test(d, c, offer)
export function deal(S, test = yes) { const L = S.deals.filter((d) => d.announced && d.px > 0 && S.cos[d.tgt] && !S.cos[d.tgt].pv && S.cos[d.tgt].status === 'public').map((d) => ({ d, c: S.cos[d.tgt], offer: offerVal(S, d), mine: !!P(S).eq[d.tgt] })).filter((x) => x.offer > 0 && test(x.d, x.c, x.offer)); return L.find((x) => x.mine) || best(L, (x) => -x.c.px * x.c.shares); }
// A company in chapter 11 whose case is still open: {k, c, mine}
export function kase(S, test = yes) { const L = S.cases.filter((k) => !k.outcome && S.cos[k.co]?.status === 'ch11').map((k) => ({ k, c: S.cos[k.co], mine: S.cos[k.co].debt.some((i) => P(S).debt[i]) })).filter((x) => test(x.k, x.c)); return L.find((x) => x.mine) || best(L, (x) => -x.c.ev); }
// A municipal bond that pays: {b, is, mine}. None in a save from before that market
export function town(S, test = yes) { if (!S.muni) return null; const L = Object.values(S.muni.bd).filter((b) => !b.stop && b.px > 0 && years(S, b.mat) > 2 && test(b)), own = L.filter((b) => P(S).muni?.[b.id]?.q > 0), b = own.length ? best(own, (x) => -P(S).muni[x.id].q) : best(L, (x) => (x.tx ? 9 : 0) + Math.abs(years(S, x.mat) - 10) + Math.abs(x.px - 1) * 10); return b ? { b, is: b.is, mine: own.length > 0 } : null; }
// A share that options are traded on
export const optioned = (S, test = yes) => stock(S, (c, f) => !listed(S, { t: 'eq', id: c.id }) && test(c, f));
