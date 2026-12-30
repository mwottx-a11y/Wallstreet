// Dealings inside a group. Whoever runs both sides of a dealing sets its price, so somebody else has to be asked what it was worth and who
// paid for the difference. One set of questions for every such dealing: shares, divisions, loans, mergers, repayments, fees.
//
//   fresh(S, co)               a share at this minute's marks, subsidiaries included. The price on the books can be from before today's dealings
//   fairIn(S, boss, co, a, b)  the price at which shares may pass from a to b without anyone outside the group paying for it
//   harm(S, boss, gains)       from what each party gained or lost against a fair price: which outside holders are behind, and by how much
//   dealing(S, boss, ...)      the same with the suit it would bring, for sheets to print. Pure
//   answer(S, boss, K, what)   carries that out: the Commission's attention, and perhaps the suit
//
// A controller may do unfair things. He is not stopped, but he is sued, and the odds and the size are on the sheet before he acts. The exception is
// what his lenders' documents forbid: value that leaves a borrower for less than it is worth is a payment to its owner, and has to fit the basket for those.
import { chance, rint, clamp, sum, money, pct, DAYS_YR } from './util.js';
import { H } from './hooks.js';
import { root, nameOf, debtsOf } from './ledger.js';
import { capital, equityValue, inHands } from './valuation.js';
import { lean, ownBid } from './market.js';
import { refreshLiquidity } from './company.js';
import * as L from './legal.js';
import { interest, payable, undervalue, weaker } from './manage.js';

const inside = (S, boss, id) => id === boss || !!S.cos[id] && root(S, id) === boss;
// How much of what `id` gains or loses ends with people outside the group.
export const outs = (S, boss, id) => (id === boss ? 0 : S.cos[id] ? clamp(1 - interest(S, boss, S.cos[id]), 0, 1) : 1);

// ---------- what a share is worth today ----------
export function fresh(S, co, boss = null, depth = 0) { // {bare: without the order flow of the last weeks or an open offer of the boss's own, px: what the tape would print}
  if (co.status === 'dead' || co.status === 'ch11') return { bare: co.px, px: co.px }; const c0 = { ...co }; refreshLiquidity(S, c0); const k = capital(S, c0); let V = k.V;
  if (depth < 4) for (const id in co.port.eq) { const c = S.cos[id], q = co.port.eq[id].q; if (c && q > 0 && c !== co && (c.status === 'private' || c.ctrl && c.ctrl === co.ctrl)) { const f = fresh(S, c, boss, depth + 1); V += q * ((boss && ownBid(S, boss, id) ? f.bare : f.px) - inHands(S, co, c)); } } // a bid of the group's own does not make its holdings worth more
  const e = Math.max(equityValue(V, k.D, k.vol), V * .0015, 0) / co.shares, at = (p) => Math.max(.01, H.dealPx ? H.dealPx(S, co, p) : p); return { bare: boss && ownBid(S, boss, co.id) ? Math.max(.01, e) : at(e), px: at(e * Math.exp(co.flow)) };
}
// The market moves with whoever has been buying and selling lately, and a controller picks his day, files his 13D, launches his offer or has the company
// sell shares first. So the price is the market's without his own trading, and where recent orders have moved it by more than the usual DRIFT, whichever of
// that and the price without them is better for the side with more outside holders behind it.
const DRIFT = .04; // one company in a hundred is further from its worth than this by the ordinary noise of the tape
export function fairIn(S, boss, co, from, to) { // from: a holder, or co itself for new shares. {px, bare, mkt, own (log, what his own trading did), side: 1 the sellers' outsiders are protected, -1 the buyers', 0 neither}
  const f = fresh(S, co, boss), d = outs(S, boss, from) - outs(S, boss, to), side = d > 1e-4 ? 1 : d < -1e-4 ? -1 : 0, own = lean(S, co), m = f.px * Math.exp(-own), far = Math.abs(Math.log(f.bare / m)) > (ownBid(S, boss, co.id) ? 1e-6 : DRIFT);
  return { px: !far || !side ? m : side > 0 ? Math.max(m, f.bare) : Math.min(m, f.bare), bare: f.bare, mkt: f.px, own, side, far };
}

// ---------- who pays ----------
// gains: {id: $m ahead (+) or behind (-) of a fair dealing} for the controller, his companies and, as '@X', the outside holders of X when they dealt in
// person. What a company loses is lost by whoever owns it, through as many layers as there are, so gains on one side of a chain cancel losses on the other.
// Only what somebody inside gained counts against him: a premium paid to strangers is a bad bargain, and no breach. full: if he gained at all he answers for
// the whole of the loss and not only for his part of it, which is the rule when a company buys or is bought (In re Southern Peru Copper).
const sold = (S, id) => S.deals.find((d) => d.tgt === id && d.kind !== 'proxy' && d.pct === 1 && (d.signed || d.stage === 'open' && d.board === 'own')); // at a price that is already fixed
export function harm(S, boss, gains, full = false) { // [{co, name, dmg, minority (their share of that company), size (what they hold in it, $m)}]
  const run = (closes) => {
    const net = {}, gift = {}, spread = (id, x, d) => {
      if (id === boss) { net[boss] = (net[boss] || 0) + x; return; } if (!inside(S, boss, id) || d > 6) return; const co = S.cos[id], s = closes && sold(S, id); let own = 0; if (s?.root === boss && s.by !== id) { spread(s.by, x, d + 1); return; }
      for (const k in co.holders) if (k !== id && inside(S, boss, k)) { const w = co.holders[k] / co.shares; own += w; spread(k, x * w, d + 1); } net['@' + id] = (net['@' + id] || 0) + x * Math.max(0, 1 - own);
    };
    for (const id in gains) if (id[0] === '@') gift[id] = (gift[id] || 0) + gains[id]; else spread(id, gains[id], 0);
    const won = sum(Object.values(net), (x) => Math.max(0, x)); for (const k in gift) net[k] = (net[k] || 0) + gift[k];
    const behind = Object.keys(net).filter((k) => k !== boss && net[k] < -1e-9), lost = -sum(behind, (k) => net[k]), f = lost > 0 ? (full && net[boss] > 1e-9 ? 1 : Math.min(1, won / lost)) : 0;
    return behind.map((k) => { const co = S.cos[k.slice(1)], m = clamp(1 - sum(Object.keys(co.holders).filter((h) => inside(S, boss, h)), (h) => co.holders[h]) / co.shares, 0, 1); return { co: co.id, name: co.name, dmg: -net[k] * f, minority: m, size: m * co.shares * co.px }; }).filter((x) => x.dmg > 1e-6).sort((a, b) => b.dmg - a.dmg);
  };
  // One of his companies is on its way to another at a price already agreed: what is put into it, or taken out, is the buyer's if the deal closes and its holders' if he
  // withdraws. He decides which, so he answers for the worse of the two.
  const a = run(false); if (!Object.keys(gains).some((k) => S.cos[k] && sold(S, k)?.root === boss)) return a; const b = run(true); return sum(b, (x) => x.dmg) > sum(a, (x) => x.dmg) ? b : a;
}

// ---------- what they do about it ----------
// x says how plain the wrong is: how far the price was off, or how much of their holding it cost them, whichever is worse. Lawyers will not take a rounding
// error to court, but the errors of a year are counted together (S.flags.kin), so that ten small gifts come to the same as one large one.
export const NOTICE = .25; // $m below which nobody reads the filing
export const odds = (dmg, x) => (x = Math.abs(x), dmg < NOTICE ? { heat: 0, p: 0, amt: 0, merit: 0 } : { heat: clamp(2 + dmg / 20, 2, 15) * Math.min(1, x / .05), p: clamp(Math.min(6.3 * x, .25 + 1.3 * x), 0, .92), amt: dmg * 1.5, merit: clamp(.3 + x, .3, .85) });
const past = (S, id) => { const t = S.flags.kin?.[id]; return t && S.day - t.d <= DAYS_YR ? t : { dmg: 0, dev: 0 }; }; // not yet sued over
export function risk(S, co, dmg, dev, size = null) { // what one more dealing adds. {heat, p, amt, merit, sum (everything they could now sue for)}
  const t = past(S, co.id), z = Math.max(size ?? co.shares * co.px * .5, 1e-6), at = (d, v) => odds(d, Math.max(v, d / z)), a = at(t.dmg, t.dev), D = t.dmg + dmg, b = at(D, Math.max(t.dev, Math.abs(dev)));
  return { ...b, sum: D, heat: Math.max(0, b.heat - a.heat), p: b.p > a.p ? 1 - (1 - b.p) / (1 - a.p) : 0 };
}
export function dealing(S, boss, gains, dev, full = false) { // dev: how far the price was from a fair one, as a fraction of it
  const drains = leaks(S, boss, gains), all = lent(S, boss, gains, drains), rows = harm(S, boss, all, full).map((x) => ({ ...x, dev: Math.abs(dev), ...risk(S, S.cos[x.co], x.dmg, dev, x.size) })), bars = [...drains.map((x) => promised(S, boss, x)), ...drains.map((x) => payable(S, S.cos[x.co], x.amt))].filter(Boolean);
  const heat = sum(rows, (x) => x.heat), text = rows.length && sum(rows, (x) => x.sum) >= NOTICE ? warning(rows) : null; return { rows, dmg: sum(rows, (x) => x.dmg), heat, dev: Math.abs(dev), why: bars[0] || null, text, warn: text ? [`${text}${heat >= .5 ? ` It would also cost about ${heat.toFixed(0)} point${heat.toFixed(0) === '1' ? '' : 's'} of the Commission's attention.` : ''}`] : [] };
}
const warning = (rows) => `You are on both sides of this. ${rows.filter((x) => x.sum >= NOTICE).map((x) => `Outside holders of ${x.name}, who own ${pct(x.minority, 0)} of it, are out ${money(x.dmg)}${x.sum > x.dmg * 1.01 ? `, and ${money(x.sum)} with what they have lost to you this year` : ''}. ${x.p < .01 ? 'That is too little for a suit yet.' : `The chance that they sue you is ${pct(x.p, 0)}, for ${money(x.amt)}, and a court would find for them about ${pct(x.merit, 0)} of the time.`}`).join(' ')}`;
export const selfDealRisk = (dmg, dev, S = null, co = null) => (S && co ? risk(S, co, dmg, dev) : odds(dmg, dev));
export function selfDeal(S, boss, co, dmg, dev, what, size = null) { // records a controller's gain at the outside holders' cost
  const R = risk(S, co, dmg, dev, size), T = (S.flags.kin ||= {}), t = past(S, co.id), all = (T[co.id]?.all || 0) + dmg; T[co.id] = { d: S.day, dmg: R.sum, dev: Math.max(t.dev, Math.abs(dev)), all };
  if (R.heat > 0) L.addHeat?.(S, boss, R.heat, `Self-dealing at ${co.name}: ${what}`);
  if (R.p > 0 && chance(S, R.p) && L.fileSuit?.(S, { kind: 'fiduciary', plf: 'PUB', dft: boss, co: co.id, amt: R.amt, merit: R.merit, quoted: R.merit, days: rint(S, 180, 420), title: `In re ${co.name} Stockholders Litigation` })) T[co.id] = { d: S.day, dmg: 0, dev: 0, all }; // it is all in the complaint now
}
export function answer(S, boss, K, what, to = {}) { for (const x of K.rows) { const co = S.cos[to[x.co] || x.co]; if (co && co.status !== 'dead') selfDeal(S, boss, co, x.dmg, x.dev, what, x.size); } }

// ---------- the lenders ----------
// Value that leaves a company for less than it is worth, net of what stays with companies it owns.
export function leaks(S, boss, gains) { // [{co, amt}]
  const out = []; for (const id of S.order) { const X = S.cos[id]; if (!(X.ctrl === boss) || X.status === 'dead') continue; let x = 0; for (const k in gains) if (k === id) x += gains[k]; else if (k[0] !== '@' && S.cos[k] && gains[k]) x += gains[k] * interest(S, id, S.cos[k]); if (x < -NOTICE) out.push({ co: id, amt: -x }); } return out;
}
// Another company of his may be the lender. What he takes out of the borrower makes its loan worth less, and its outside holders pay for that.
function lent(S, boss, gains, drains) {
  const g = { ...gains }; for (const x of drains) { const X = S.cos[x.co], D = debtsOf(S, X).filter((d) => d.face > .01 && Object.keys(d.holders).some((k) => k !== X.id && S.cos[k]?.ctrl === boss)); if (!D.length) continue; const fall = weaker(S, X, x.amt); for (const d of D) for (const k in d.holders) if (k !== X.id && S.cos[k]?.ctrl === boss) { const y = (fall[d.id] || 0) * d.holders[k]; g[k] = (g[k] || 0) - y; g[boss] = (g[boss] || 0) + y; } } return g;
}
// A company that has signed to be sold to somebody else has promised to stay as it was until then.
const promised = (S, boss, x) => { const e = S.deals.find((y) => y.gv && y.signed && y.by === x.co), d = sold(S, x.co); if (e) return `${S.cos[x.co].name} has signed to pay the holders of ${nameOf(S, e.tgt)} in its shares, and until that closes nothing may leave it for less than it is worth. This would take out ${money(x.amt)}.`; return d && d.root !== boss ? `${S.cos[x.co].name} has signed to be sold to ${nameOf(S, d.by)}, and until that closes nothing may leave it for less than it is worth. This would take out ${money(x.amt)}.` : null; };
export function drained(S, boss, gains, dev) { for (const x of leaks(S, boss, gains)) undervalue(S, boss, S.cos[x.co], x.amt, dev); } // for the trustee, if there is ever one
