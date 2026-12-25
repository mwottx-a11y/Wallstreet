// What a company does to the price of its own shares. An offering, a buyback, a convertible, a cut in the dividend, a new chief executive: the market moves on each of them, by as much as
// there is of it. co.did keeps, for each kind of act, how much of it has been done lately and what that has put into the price, both fading as the price itself forgets, and gone after a year. So a second helping
// moves the price from where the first left it to where the two together would have, a thing done and undone leaves the price where it was, and cutting an act into slices changes nothing.
//   co.did[kind] = { d: day last written, x: what it still has in the price (log for order flow, points of sentiment for news), n: how much of it has been done, and what each kind adds }
// Whatever a company does on the orders of the player's group also goes on the group's tally (market.js stir), so nobody buys at a price he knocked down or sells at one he put up.
import { TAPE, stir, stirred } from './market.js';
import { capital, equityValue } from './valuation.js';
import { root } from './ledger.js';
import { DAYS_YR, clamp } from './util.js';

const NEWS = new Set(['div', 'ceo', 'sale', 'lmt']); // these change what people think of the business (co.sent). The rest is stock looking for buyers, or the other way round (co.flow)
const lasts = (kind, n) => (NEWS.has(kind) ? 1 - TAPE.k / DAYS_YR : 1 - 1 / TAPE.days) ** Math.max(0, n);
export const done = (S, co, kind) => { const r = co.did?.[kind]; if (!r || S.day - r.d >= DAYS_YR) return { n: 0, x: 0 }; const f = lasts(kind, S.day - r.d); return { ...r, n: (r.n || 0) * f, x: r.x * f }; };
const worth = (S, co) => { const k = capital(S, co); return Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015); };
function shift(S, co, kind, dx, r, who) { // puts dx into what the price is made of, and writes down r. Whoever calls marks the shares when he is done
  const us = dx && co.status === 'public' && root(S, who) === 'P', news = NEWS.has(kind), a = us && news ? worth(S, co) : 1; if (news) co.sent += dx; else co.flow += dx;
  const old = Object.fromEntries(Object.entries(co.did || {}).filter(([k, x]) => k === 'div' || S.day - x.d < DAYS_YR)); co.did = { ...old, [kind]: { ...r, d: S.day } };
  if (us) stir(S, co, news ? Math.log(worth(S, co) / a) : dx, who, news); return dx;
}
// News, where the last word is the one that counts: the market now makes x of it in all, and what earlier words of the same kind put there is taken back.
export const sway = (S, co, kind, x, more = {}, who = co.id) => shift(S, co, kind, x - done(S, co, kind).x, { ...more, x }, who);
// Amounts, where every bit adds to the last: f(n) is what n of it does to the price in all.
export function pile(S, co, kind, dn, f, who = co.id) { const r = done(S, co, kind), n = r.n + dn, dx = f(n) - f(r.n); return shift(S, co, kind, dx, { n, x: r.x + dx }, who); }

// ---------- shares sold and bought back ----------
// n counts the company's net sales of its own stock, as the log of what they add to it: sales above zero, purchases below. New shares are sold at a discount that grows with the size of the issue,
// and a good half of it stays in the price of the old ones; a buyback works the other way, up to a point. A sale and a purchase of the same size cancel.
//   floor, slope, cap  the discount, for an issue of v times the market value     full  the size from which the floor is felt in full      felt  the part that stays in the price
export const OFFER = { floor: .03, slope: .35, cap: .28, full: .05, felt: .55, most: .6 }, BACK = { slope: .35, cap: .03, most: .12, rest: 10 }; // most: of the float, in the open market, before it counts as a tender offer. rest: trading days out of the market after an auction (Rule 13e-4(f)(6))
const asked = (v) => clamp(OFFER.floor + OFFER.slope * v, OFFER.floor, OFFER.cap);
export const supply = (n) => { const v = Math.expm1(Math.abs(n)); return n > 0 ? -OFFER.felt * Math.min(OFFER.cap, OFFER.floor * Math.min(1, v / OFFER.full) + OFFER.slope * v) : Math.min(BACK.cap, BACK.slope * v); };
export const dealt = (S, co, dn, who) => pile(S, co, 'eq', dn, supply, who);
// Terms of a follow-on offering: {d (discount to the screen), p, q, dn, v (all that has been sold lately, this included, over the market value before it), late (whether some was sold before)}.
// What the last one took off the price is no bargain for the next buyer, and what a buyback put on is not paid for.
export function placing(S, co, amt, disc = null) {
  const r = done(S, co, 'eq'), v0 = Math.max(0, Math.expm1(r.n)), px = co.px * Math.exp(-r.x), y = amt / (px * co.shares), v = v0 + y * (1 + v0), k = disc ?? (v * asked(v) - v0 * asked(v0)) / (v - v0), p = px * (1 - k);
  return { d: 1 - p / co.px, p, q: amt / (p * (1 - .045)), dn: Math.log1p(y), v, late: v0 > .002 };
}
export const unknocked = (S, co) => co.px * Math.exp(Math.max(0, -stirred(S, co))); // what holders want from the company that has just talked its own shares down: the price before
// Holders who sell to a company sell once: s counts the float it has taken in lately (minus the log of what was left), whatever the price, and the next purchase starts from there.
export const soldBack = (S, co) => 1 - Math.exp(-done(S, co, 'in').n);
export const takeBack = (S, co, part) => { const r = done(S, co, 'in'); co.did = { ...co.did, in: { d: S.day, n: r.n - Math.log(Math.max(1e-6, 1 - part)), x: 0 } }; };
// Those who buy a convertible sell the shares it may become, up to HEDGE of the price once these are `full` of the company.
export const HEDGE = { most: .02, full: .08 };
export const hedged = (S, co, share) => { const n = done(S, co, 'hedge').n; return pile(S, co, 'hedge', Math.max(share, -n), (z) => -HEDGE.most * Math.min(1, z / HEDGE.full)); };
export const perShare = (co, k) => { if (co.did?.div) co.did = { ...co.did, div: { ...co.did.div, ref: co.did.div.ref * k, told: co.did.div.told * k } }; }; // a split changes what a dividend of so much a share means
