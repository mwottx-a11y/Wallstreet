// What a named holder's shares are worth to him. trade.js decides who may deal and carries it out; this file answers what a block is worth when the buyer already has control.
//
//   A premium is paid for control, or for something the shares can do to the buyer. Whoever has more than half of the votes gets neither from a minority block, and nobody else can get
//   control with it either. So its holder is left with what the market would give him for it, a bit at a time.
import { clamp, sig, pct, px as fpx } from './util.js';
import { root, isCo, ent, publicFloat, groupStake } from './ledger.js';
import { quoteEq, workPath } from './market.js';
import { suitView } from './legal.js';
import * as deals from './deals.js';

export const SHORT = .9;   // section 253: from here on a parent may merge a company into itself without a vote of the others
const HALF = .5, WHOLE = .9999;
export const settled = (S, co, g = 'P') => g === 'P' && groupStake(S, g, co) > HALF; // only the player's own majority is looked at here: what companies and raiders do among themselves is as it was

// ---------- what selling it in the market would cost him ----------
// slow: worked at half of the volume, by somebody nobody is watching; now: all of it this afternoon. What he would lose to moving the price, as a fraction of it. The tally of the player's own
// trading is left out, and so is whatever order flow has done to the price: neither is the seller's doing. A private company has no market, so a minority there waits for somebody to ring up.
export function haircut(S, co, q) {
  if (co.status !== 'public' || !(q > 0)) return { slow: .12, now: .2 }; const c = { ...co, mem: undefined, tf: null, flow: 0, adv: Math.max(co.adv, 1e-6) }, now = clamp(1 - quoteEq(S, c, -q, 'SPN').avg / co.px, .002, .2);
  return { slow: clamp(Math.min(1 - workPath(S, c, -1, q, .5).avg / co.px, now), .002, .15), now };
}

// ---------- the honest reasons for something extra ----------
// Each is public, each is named on the page, and none is large. x: how much more he asks for it, as a fraction of the price; at: a price below which nobody sells at all.
export function reasons(S, co, id, q) {
  const own0 = groupStake(S, 'P', co), own1 = own0 + q / co.shares, out = [], add = (k, x, t, at) => out.push({ k, x, t, at }), rest = Math.max(1e-9, (1 - own0) * co.shares);
  if (own1 >= WHOLE && (co.status !== 'public' || publicFloat(co) < 1e-6)) add('last', .04, 'These are the last shares that are not yours. After them there is nobody left to sue you, and nobody to share a dividend with.');
  else if (co.status === 'public' && own0 < SHORT && own1 >= SHORT) add('ninety', .03, `They take you past ${pct(SHORT, 0)}. From there a parent can merge the company into itself without a vote of the others (section 253).`);
  const d = S.deals.find((x) => x.tgt === co.id && x.kind !== 'proxy' && x.announced !== false && x.root !== root(S, id)), v = d ? deals.offerVal(S, d) : 0; if (v > 0) add('deal', 0, `${d.root === 'P' ? 'Your own offer' : 'An offer'} of ${fpx(v)} for every share is open. Nobody sells for much less while it is.`, v);
  const ev = against(S, co).reduce((t, s) => t + Math.max(0, suitView(S, s.id)?.ev || 0), 0), x = clamp(ev / rest / co.px, 0, .08); if (x > .002) add('suit', x, `The outside holders are suing you over ${co.name}. A part in what that may bring goes with the shares.`);
  if (co.status === 'public') { const gap = deals.fairPx(S, co, false) / co.px - 1, y = clamp(.25 * (gap - .15), 0, .05) * patience(S, id); if (y > .002) add('cheap', y, `On the published accounts a share is worth about ${pct(gap, 0)} more than its price, and somebody who can wait knows that.`); }
  return out;
}
const against = (S, co) => S.suits.filter((s) => s.status === 'open' && s.cash !== false && s.plf === 'PUB' && s.co === co.id && s.dft === 'P'); // what the outside holders claim from him over this company
export function claimGoes(S, co, share) { for (const s of against(S, co)) s.amt = sig(s.amt * (1 - clamp(share, 0, 1)), 6); } // he has paid for that part of it, and would be paying himself
export const patience = (S, id) => ent(S, id)?.pat ?? (id === 'FAM' ? .9 : id === 'SPN' ? .5 : isCo(S, id) ? .7 : .4);

// ---------- a minority block, to a buyer who has control already ----------
// {ask: what he opens with, r0, r1: the least he would take lies between them, why: the reasons above, cut}. u: a figure between 0 and 1 that belongs to this holder and this company, for the opening.
// hard: he has to sell. All of it on the price on the screen; trade.js takes out what the buyer's own selling has done to that.
export function minor(S, co, id, q, u, hard = 0) {
  const e = ent(S, id), cut = haircut(S, co, q), why = reasons(S, co, id, q), more = why.reduce((t, x) => t + x.x, 0), floor = Math.max(0, ...why.map((x) => x.at || 0)), listed = co.status === 'public';
  const a = listed ? clamp(.012 + .05 * (u - .5) + .03 * ((e.ruth ?? .5) - .5) + .02 * (patience(S, id) - .5) - .03 * (e.mood || 0) - .3 * cut.slow - .3 * hard, -.03, .06) : -.065 + .06 * u - .3 * hard;
  // The most he would lose is somewhat worse than selling slowly, the least somewhat better than half of that: on average no more than the buyer would lose by selling the same shares there
  const r0 = Math.max(co.px * (1 - .6 * cut.slow - (.4 + 3 * hard) * cut.now + .7 * more), floor * .97), r1 = Math.max(co.px * (1 - .45 * cut.slow + .7 * more), floor * .99);
  return { ask: Math.max(co.px * (1 + a + more), r1 * 1.012, floor), r0, r1, why, cut };
}
export const haste = (S, e) => (e?.kind === 'raider' && S.day - (e.squeeze ?? -999) < 60 ? .09 : 0); // a margin call within the quarter: he sells for less, and will not pay more than that for the same shares

