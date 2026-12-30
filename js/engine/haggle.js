// What a named holder's shares are worth to him, and the talk about it. trade.js decides who may deal and carries it out; this file answers what a block is worth when the buyer already
// has control, and what comes of naming another price.
//
//   A premium is paid for control, or for something the shares can do to the buyer. Whoever has more than half of the votes gets neither from a minority block, and nobody else can get
//   control with it either. So its holder is left with what the market would give him for it, a bit at a time.
//
//   S.flags.talk[holder>company], or company>buyer where he is the seller, is written by his first round and by nothing else:
//     { k, d0 (the quarter and the day it began), n (rounds had), lo, hi (where the hidden figure can still lie, given the answers so far), r (the price they stand at, over base()), q (for so many shares at most), exp,
//       say, x (what they said last, and to what), end (they will not go on), done (a price has been agreed, and one bargain a quarter is what they do), until (when it is forgotten, or they can be rung again) }
//   What they would settle for is a line between two public ends, and where on it is a figure between 0 and 1 drawn from the seed, the two names and the quarter. It is nowhere in what previewTalk returns. The odds
//   it gives are the share of the line that is still open, so they are exact.
import { clamp, sig, sum, hash, mkRng, rnd, money, pct, px as fpx, shs, fmtDate, DAYS_QTR, DAYS_YR } from './util.js';
import { root, isCo, ent, pos, nameOf, publicFloat, groupStake, votesBy, controls, cash, realize } from './ledger.js';
import { quoteEq, workPath, lean, buyingPower } from './market.js';
import { minCash } from './company.js';
import { suitView } from './legal.js';
import * as deals from './deals.js';
import * as AI from './ai.js';
import { quoteBlock, dealAt, stockRoom } from './trade.js';

export const SHORT = .9;   // section 253: from here on a parent may merge a company into itself without a vote of the others
const HALF = .5, WHOLE = .9999;
export const settled = (S, co, g = 'P', id = null) => g === 'P' && groupStake(S, g, co) > HALF && !crossed(S, co, id); // only the player's own majority is looked at here: what companies and raiders do among themselves is as it was
// Whoever sold him the shares that took him past half does not throw in the rest at the market a minute later. co.took: {holder: the last day on which his other shares still cost what those did}
const LATE = 130; export const crossed = (S, co, id) => (co.took?.[id] ?? -1) >= S.day, tookHalf = (S, co, id) => { (co.took ||= {})[id] = S.day + LATE; };

// ---------- what selling it in the market would cost him ----------
// slow: worked at half of the volume, by somebody nobody is watching; now: all of it this afternoon. What he would lose to moving the price, as a fraction of it. The tally of the player's own
// trading is left out, and so is whatever order flow has done to the price: neither is the seller's doing. A private company has no market, so a minority there waits for somebody to ring up.
export function haircut(S, co, q) {
  if (co.status !== 'public' || !(q > 0)) return { slow: .12, now: .2 }; const c = { ...co, mem: undefined, tf: null, flow: 0, adv: Math.max(co.adv, 1e-6) }, now = clamp(1 - quoteEq(S, c, -q, 'SPN').avg / co.px, .002, .2);
  return { slow: clamp(Math.min(1 - workPath(S, c, -1, q, .5).avg / co.px, now), .002, .15), now };
}

// ---------- the honest reasons for something extra ----------
// Each is public, each is named on the page, and none is large. x: how much more he asks for it, as a fraction of the price; at: a price below which nobody sells at all.
// own1: the group's part afterwards, where the shares are cancelled and not bought by him
export function reasons(S, co, id, q, own1 = groupStake(S, 'P', co) + q / co.shares) {
  const own0 = groupStake(S, 'P', co), out = [], add = (k, x, t, at) => out.push({ k, x, t, at }), rest = Math.max(1e-9, (1 - own0) * co.shares);
  if (own1 >= WHOLE && (co.status !== 'public' || publicFloat(co) < 1e-6)) add('last', .04, 'These are the last shares that are not yours. After them there is no other owner to answer to, and nobody to share a dividend with.');
  else if (co.status === 'public' && own0 < SHORT && own1 >= SHORT) add('ninety', .03, `They take you past ${pct(SHORT, 0)}. From there a parent can merge the company into itself without a vote of the others (section 253).`);
  const d = S.deals.find((x) => x.tgt === co.id && x.kind !== 'proxy' && x.announced !== false && x.root !== root(S, id)), v = d ? deals.offerVal(S, d) : 0; if (v > 0) add('deal', 0, `${d.root === 'P' ? 'Your own offer' : 'An offer'} of ${fpx(v)} for every share is open. Nobody sells for much less while it is.`, v);
  const ev = against(S, co).reduce((t, s) => t + Math.max(0, suitView(S, s.id)?.ev || 0), 0), x = clamp(ev / rest / co.px, 0, .08); if (x > .002) add('suit', x, `The outside holders are suing you over ${co.name}. A part in what that may bring goes with the shares.`);
  if (co.status === 'public') { const gap = deals.fairPx(S, co, false) / co.px - 1, y = clamp(.25 * (gap - .15), 0, .05) * patience(S, id); if (y > .002) add('cheap', y, `On the published accounts a share is worth about ${pct(gap, 0)} more than its price, and somebody who can wait knows that.`); }
  return out;
}
const against = (S, co) => S.suits.filter((s) => s.status === 'open' && s.cash !== false && s.plf === 'PUB' && s.co === co.id && s.dft === 'P'); // what the outside holders claim from him over this company
export function claimGoes(S, co, share) { for (const s of against(S, co)) s.amt = sig(s.amt * (1 - clamp(share, 0, 1)), 6); } // he has paid for that part of it, and would be paying himself
export const patience = (S, id) => ent(S, id)?.pat ?? (id === 'FAM' ? .9 : id === 'SPN' ? .5 : isCo(S, id) ? .7 : .4);

// Why a price is above the market where no control has been bought yet, or was bought from the same people, and what his own selling has to do with it. {k, x, t} as above, for quoteBlock
export function because(S, co, id, q, own0, own1, prem, have) {
  const out = [], add = (k, t) => out.push({ k, x: 0, t }), l = -lean(S, co), V = votesBy(S, co);
  if (crossed(S, co, id)) add('took', `It was their shares that took you over half of the votes at ${co.name}. They do not sell the ones that decided it and throw in the others: until ${fmtDate(S, co.took[id])} these cost as much.`);
  else if (own0 <= HALF && own1 > HALF) add('half', `They take you over half of the votes at ${co.name}. That is worth paying for, and they know it.${q < have * .999 ? ' What they keep will cost you as much for the next six months.' : ''}`);
  else if (own0 <= HALF && prem > .02 && !['SPN'].includes(id) && ent(S, id)?.kind !== 'credit' && !Object.values(V).some((x) => x > co.shares * HALF)) add('some', 'Nobody has more than half of the votes here. These could still help somebody get there, and they are priced for it.');
  if (l > .0025) add('lean', `Your own recent selling, or what ${co.name} did on your orders, has taken about ${pct(1 - Math.exp(-l))} off the price. They ask as if it had not.`); return out;
}

// ---------- a minority block, to a buyer who has control already ----------
// {ask: what he opens with, r0, r1: the least he would take lies between them, why: the reasons above, cut}. u: a figure between 0 and 1 that belongs to this holder and this company, for the opening.
// hard: he has to sell. All of it on the price on the screen; trade.js takes out what the buyer's own selling has done to that.
export function minor(S, co, id, q, u, hard = 0, own1 = undefined) { // own1: his company buys them, and cancels them
  const e = ent(S, id), cut = haircut(S, co, q), why = reasons(S, co, id, q, own1).filter((x) => own1 == null || x.k !== 'suit'), more = why.reduce((t, x) => t + x.x, 0), floor = Math.max(0, ...why.map((x) => x.at || 0)), listed = co.status === 'public';
  const a = listed ? clamp(.012 + .05 * (u - .5) + .03 * ((e.ruth ?? .5) - .5) + .02 * (patience(S, id) - .5) - .03 * (e.mood || 0) - .3 * cut.slow - .3 * hard, -.03, .06) : -.065 + .06 * u - .3 * hard;
  // The most he would lose is somewhat worse than selling slowly, the least about a third of that: on average no more than the buyer would lose by selling the same shares there
  const r0 = Math.max(co.px * (1 - .6 * cut.slow - (.4 + 3 * hard) * cut.now + .7 * more), floor * .97), r1 = Math.max(co.px * (1 - .3 * cut.slow + .7 * more), floor * .99);
  return { ask: Math.max(co.px * (1 + a + more), r1 * 1.012, floor), r0, r1, why, cut };
}
export const haste = (S, e) => (e?.kind === 'raider' && S.day - (e.squeeze ?? -999) < 60 ? .09 : 0); // a margin call within the quarter: he sells for less, and will not pay more than that for the same shares

// ---------- the talk ----------
export const ROUNDS = 4; const FIRM = [.5, .4, .3, 0], REST = 90, STEP = [.4, .7], INSULT = .03; // FIRM: how much of the way back to their own price they hold out for, round by round. INSULT: this far under anything they could take, and they withdraw their price as well
const keyOf = (id, coId, buy) => (buy ? `${id}>${coId}` : `${coId}>${id}`), draw = (S, K, k, what = '') => rnd(mkRng(hash(`${S.seed}|talk|${K}|${k}|${what}`)));
const recall = (S, K) => { const t = S.flags.talk?.[K]; return t && S.day < t.until ? t : null; };
const base = (S, co, buy) => co.px * Math.exp(buy ? Math.max(0, -lean(S, co)) : -Math.max(0, co.flow)); // the price without what the buyer's own selling took off it, or what a run of orders has put on it: trade.js prices blocks from the same
// What quoteBlock has to know: the price they stand at since they were last spoken to, or that they do not come to the telephone. It moves with the market, so it is no option on the shares.
export function standing(S, id, co, buy, q) { const t = recall(S, keyOf(id, co.id, buy)); if (!t) return null; const px = t.r && t.exp >= S.day && q <= t.q * 1.0001 ? t.r * base(S, co, buy) : null; return { px, shut: !px && t.end ? `${nameOf(S, id)} has heard enough about ${co.name}. Try again after ${fmtDate(S, t.until - 1)}.` : null }; }
const mailOf = (S, rid, coId) => S.inbox.find((m) => !m.done && m.acts?.some((x) => x.act?.type === 'rival.greenmail' && x.act.yes && x.act.rid === rid && x.act.co === coId)), yesOf = (m) => m.acts.find((x) => x.act.yes).act;
export const resting = (S, id, co, buy) => { const t = recall(S, keyOf(id, co.id, buy)); return !!(t?.end || t?.done); }; // he has said when he can be spoken to again, and does not write before that himself
export function soldOut(S, id, co) { if (pos(S, id, co.id) > 1e-9) return; for (const m of [mailOf(S, id, co.id), ...lettersOf(S, id, co.id, true)]) if (m) Object.assign(m, { done: true, read: true, lapsed: true, result: `You have bought the ${co.name} shares it was about.` }); } // by telephone, with his letter still on the desk
const lettersOf = (S, id, coId, buy) => S.inbox.filter((m) => !m.done && m.acts?.some((x) => x.act?.co === coId && (buy ? x.act.type === 'block.buy' && x.act.from === id : x.act.type === 'block.sell' && x.act.to === id)));

function work(S, a) { // everything about the next round, the two ends of the line included. Never leaves this file
  const mail = !!a.mail, buy = mail || a.from != null, id = buy ? a.from : a.to, co = Object.hasOwn(S.cos, a.co) ? S.cos[a.co] : null, eid = mail ? a.co : a.as || 'P', e = ent(S, id), no = (why, more) => ({ ...more, ok: false, why }); if (!co || !e || !ent(S, eid)) return no('There is nobody on the other end of the telephone.');
  const K = keyOf(id, co.id, buy), t = recall(S, K), n = t?.n || 0, out = { co: co.id, who: id, name: nameOf(S, id), buy, mail, as: eid, mkt: co.px, left: t?.end || t?.done ? 0 : ROUNDS - n, said: t?.say || null, tried: t?.x ?? null, until: t?.end || t?.done ? t.until : null }; let q = +a.q, S0, Q = null, r0, r1, top, why = [];
  if (mail) {
    const m = mailOf(S, id, co.id); if (!m || !controls(S, 'P', co.id)) return no('No such letter is waiting for an answer.', out); q = pos(S, id, co.id); if (!(q > 0) || e.bust) return no(`${e.short} no longer owns any ${co.name}.`, out); S0 = yesOf(m).px; const p = Math.min(.18, S0 / co.px - 1); top = p > .03 ? co.px * (1 + p) : S0; r0 = p > .03 ? co.px * (1 + .3 * p) : S0 * .97; r1 = p > .03 ? co.px * (1 + .85 * p) : S0 * .995;
    const own0 = groupStake(S, 'P', co), own1 = own0 / (1 - q / co.shares); Object.assign(out, { q, avail: q, own0, own1, crosses: [], exp: m.exp });
    if (own0 > HALF) { const M = minor(S, co, id, q, .5, haste(S, e), own1); r0 = Math.min(M.r0, S0 * .97); r1 = Math.min(M.r1, S0 * .995); top = Math.min(M.ask, S0); why = [{ k: 'empty', t: `There is no threat in this any more. You have ${pct(own0, 0)} of the votes at ${co.name}, so ${e.short} can neither outvote you nor go over your head, and whatever the letter asks above the market buys nothing.` }, ...M.why]; } // written before he had a majority, or in a game older than this rule
    else why = [{ k: 'threat', x: p, t: `You run ${co.name} on ${pct(own0, 0)} of the votes. ${e.short} can go to the rest of them with an offer or a ballot, and is asking to be paid not to.` }];
  } else {
    Q = quoteBlock(S, { co: co.id, from: buy ? id : undefined, to: buy ? undefined : id, q, eid }); Object.assign(out, { q, avail: Q.avail ?? Math.max(0, pos(S, buy ? id : eid, co.id)), own0: Q.own0, own1: Q.own1, crosses: Q.crosses || [], hsr: Q.hsr || null, note: Q.note || null, line: e.kind === 'raider' ? null : Q.line || Q.haggle }); // what a raider says to a price is no way to begin
    if (!Q.ok) return no(Q.line && !Q.hsr ? Q.line : Q.msg, out); if (Q.aff) return no('Both sides of this are yours. Inside a group the price is the market’s, and there is nobody to bargain with.', out); S0 = Q.px;
    const F = quoteBlock(S, { co: co.id, from: buy ? id : undefined, to: buy ? undefined : id, q, eid, fresh: true }), B = base(S, co, buy), k = B / co.px, ord = F.px || S0; why = F.why || [];
    if (buy) {
      if (settled(S, co, root(S, eid), id)) { const m = minor(S, co, id, q, 0, haste(S, e)); r0 = m.r0 * k; r1 = m.r1 * k; } else { r1 = ord * .992; r0 = Math.min(r1 * .994, Math.max(ord * (1 - .02 - .25 * Math.max(0, ord / B - 1)), B * (1 - 1.2 * haircut(S, co, q).slow))); }
      top = Math.min(S0, ord); }
    else { const can = buyingPower(S, id, co) * .97 / q, gets = groupStake(S, root(S, id), co) <= HALF && groupStake(S, root(S, id), co) + q / co.shares > HALF; r0 = ord * (Q.capped || F.capped ? 1.004 : 1.04); if (!gets) r0 = Math.min(r0, Math.max(ord * 1.003, B)); r0 = Math.max(ord * 1.001, Math.min(r0, can)); r1 = ord + .1 * (r0 - ord); top = S0; }
  }
  const x0 = a.px == null || a.px === '' ? S0 : +a.px, x = buy ? Math.min(x0, S0) : Math.max(x0, S0); Object.assign(out, { ask: S0, px: x, total: q * x, reasons: why }); if (!(x > 0) || !Number.isFinite(x)) return no('That is not a price.', out); if (t?.done) return no(`You have agreed on a price with ${out.name} this quarter, and one bargain a quarter is what they do. ${buy ? 'The rest is' : 'For more they pay'} ${fpx(S0)}, or talk again after ${fmtDate(S, t.until - 1)}.`, { ...out, over: true }); if (t?.end) return no(t.r || mail || !Q || lettersOf(S, id, co.id, buy).length ? `${out.name} will not go on. The price is ${fpx(S0)}, and it is yours to take or leave.` : `${out.name} will not discuss it before ${fmtDate(S, t.until)}.`, { ...out, over: true });
  out.room = mail ? co.cash - q * x - minCash(co) : buy ? stockRoom(S, eid, co, q, x) : null; if (out.room < -1e-9) return no(mail ? `${co.name} has ${money(co.cash)} in cash, needs ${money(minCash(co))} of it to run on, and would have to find ${money(q * x)}.` : `${eid === 'P' ? 'You are' : `${nameOf(S, eid)} is`} ${money(-out.room)} short of carrying ${money(q * x)} of stock.`, out);
  const last = !!a.last || n >= ROUNDS - 1, firm = last ? 0 : FIRM[n], lo = t?.lo ?? 0, hi = t?.hi ?? 1, d = buy ? 1 : -1, met = (y) => d * (y - top) >= -1e-9 * top || d * (y - S0) >= -1e-9 * S0; // the price they would shake hands on this time, for a figure of u: r0 + (r1 - r0) u, and firm of the way from there back to what they ask
  const at = (y, f = firm) => (met(y) ? 1 : clamp(((y - f * top) / (1 - f) - r0) / (r1 - r0), 0, 1)), odd = (y) => (y >= 1 ? 1 : clamp((clamp(y, lo, hi) - lo) / Math.max(hi - lo, 1e-9), 0, 1)), yes = odd(at(x)), silly = Math.max(0, d * (r0 - x) / r0), leave = last ? 1 : clamp(.03 + .05 * n + 6 * Math.max(0, silly - .01) - .06 * (e.mood || 0) + .06 * (t?.sour || 0), .02, .95);
  return { ...out, ok: true, why: null, reasons: why, last, final: n >= ROUNDS - 1, silly: silly > .01, rude: silly > INSULT, odds: { yes, back: (1 - yes) * (1 - leave), no: (1 - yes) * leave }, in: { K, t, n, lo, hi, at, u: null, leave, silly, S0, top, x, q, id, eid, co, e, mail, buy, last, d } };
}
export function brings(S, co, own0, own1, buy = true) { // what it does to his votes, in a sentence
  if (!buy) return own0 > HALF && own1 <= HALF ? 'You would no longer have more than half of the votes.' : own0 > HALF ? 'You keep more than half of the votes, so nothing that is decided by them changes.' : 'It was not control, and is less of it now.';
  if (own0 > HALF) return own1 >= WHOLE ? 'All of it would be yours.' : own0 < SHORT && own1 >= SHORT && co.status === 'public' ? `You have control already. What this adds is the line at ${pct(SHORT, 0)}: from there no vote of the others is needed to merge them out.` : 'This gets you no more control than you have.';
  return own1 > HALF ? 'This takes you over half of the votes. Nobody could take the company from you after that.' : `This is not control. ${pct(own1, 0)} of the votes is a voice.`;
}
// {ok, why, name, buy, ask (their price), px (his), q, avail, room, own0, own1, gets, reasons: [{k, t}], odds: {yes, back, no}, left (rounds), last, silly, rude, market: {avg, total, days, short}}. Pure, and says nothing of what they would settle for
export function previewTalk(S, a) {
  const { in: _, ...V } = work(S, a); const co = S.cos[V.co]; if (!co) return V; V.reasons ||= []; V.gets = V.mail ? `${co.name} pays, and the shares are cancelled, so everybody who stays owns a little more of it.${V.own0 <= HALF && V.own1 > HALF ? ' That alone takes you over half of the votes.' : ''}` : V.own1 != null ? brings(S, co, V.own0, V.own1, V.buy) : null;
  if (V.note && !V.buy && V.px) V.note = topSaid(S, co, V.px, 1 - V.own1 / V.own0);
  if (co.status === 'public' && V.q > 0 && !V.mail) { const fl = publicFloat(co), q = V.buy ? Math.min(V.q, fl * .98) : V.q, W = q > 1e-7 ? workPath(S, co, V.buy ? 1 : -1, q, .2) : null; V.market = W && { avg: W.avg, total: W.cost, days: W.days, q, short: q < V.q * .999 }; } return V;
}

// ---------- how they put it ----------
const LINES = {
  FAM: { yes: ['The trustees have signed. An aunt abstained.', 'Agreed. Please send the portrait back.'], ask: ['The family has met again, for longer. This is what came of it.', 'One of the cousins thinks you are being clever. The rest will come down to this.'], still: ['The trustees see no reason to move, and moved the lunch instead.'], no: ['The family has discussed your offer and then you. It prefers the shares.'], stand: ['The family has gone as far as it will. The figure stands for the week.'] },
  SPN: { yes: ['The committee approves. It was going to be asked why it had not sold.', 'Done. We shall describe it as a realisation.'], ask: ['We can show the investors this figure. Not yours.', 'Our model moves in steps. It has taken one.'], still: ['The figure has been to committee. It came back unchanged.'], no: ['The fund will hold. Holding is also a strategy, and is on page four of the brochure.'], stand: ['That is the committee’s figure. It does not meet twice.'] },
  co: { yes: ['The treasurer accepts, subject to a board that has already accepted.', 'Agreed. It was strategic until this afternoon.'], ask: ['The treasurer has found some room, in a drawer.', 'We could recommend this figure. We could not recommend yours.'], still: ['The board thinks the number was right the first time.'], no: ['The board has resolved to keep the stake and to stop taking the call.'], stand: ['The board stands by its number, and has gone home.'] },
  fund: { yes: ['Fine. Wire it.', 'Money at last. Agreed.'], ask: ['Closer. Come up to this and it is done.'], still: ['No change. We have a spreadsheet, and you are not in it.'], no: ['We will sell them to the next person who rings.'], stand: ['That is the price. Take it or don’t.'] },
}, BID = { yes: ['Very well. Send the certificates round.', 'You have sold me something. I shall feel it in the morning.'], ask: ['I can stretch to that. My banker will not enjoy it.', 'A little more, then, and no further tonight.'], still: ['That is what they are worth to me. I have looked twice.'], no: ['Then keep them, with my compliments.'], stand: ['That is my bid. I shall not improve on it.'] }, FINAL = 'That is my price. I have no other, and no more time for this one.'; // no: the price is gone. stand: the talk is over and the price is not
// From the second round on nobody says again what he has said already: his own lines first, then these
const AGAIN = { ask: ['One more step, then. It was not a free one.', 'And another. You do keep at it.'], still: ['The answer is what it was when you last asked.', 'Asked again, and answered the same.'] };
const speak = (S, I, k) => { const v = I.e.kind === 'raider' && I.buy && AI.VOICE[I.id], L = !I.buy ? BID : LINES[I.id] || (isCo(S, I.id) ? LINES.co : LINES.fund); if (AGAIN[k] && I.n) { const own = v ? [v.ask] : L[k], i = Math.floor(draw(S, I.K, `0${k}`, 'line') * own.length); return [...own.slice(i), ...own.slice(0, i), ...AGAIN[k]][I.n]; } if (v) return k === 'yes' ? v.yes : k === 'no' ? v.no : k === 'stand' ? FINAL : v.ask; return L[k][Math.floor(draw(S, I.K, `${I.n}${k}`, 'line') * L[k].length)]; };

// ---------- a round of it ----------
const SINCE = '\n\nSince then: '; // what is added to a letter whose price has been talked about
function rewrite(S, I, px) { // the letters on the desk say what they stand at now
  if (I.mail) { const m = mailOf(S, I.id, I.co.id), t = I.e.ai?.tgt; for (const o of [...m.acts.map((x) => x.act), m.def]) if (o?.type === 'rival.greenmail') o.px = px; m.acts.find((x) => x.act.yes).label = `Pay ${money(I.q * px)}`; if (t?.co === I.co.id && t.px) t.px = px; m.body = m.body.split(SINCE)[0] + SINCE + `${I.e.short} would take ${fpx(px)}, which is ${money(I.q * px)}.`; return true; }
  const f = I.e.offer, kind = I.buy ? 'sell' : 'buy'; if (!(f?.kind === kind && f.co === I.co.id && f.exp >= S.day && I.q >= f.q * .999)) return false; f.px = px;
  for (const m of lettersOf(S, I.id, I.co.id, I.buy)) { const o = m.acts.find((x) => x.act.type === (I.buy ? 'block.buy' : 'block.sell')); o.act.px = px; o.label = `${I.buy ? 'Buy' : 'Sell'} for ${money(o.act.q * px)}`; m.body = m.body.split(SINCE)[0] + SINCE + `${I.e.short} would ${I.buy ? 'take' : 'pay'} ${fpx(px)}.`; } return true;
}
function shut(S, I, why) { const L = I.mail ? [mailOf(S, I.id, I.co.id)].filter(Boolean) : lettersOf(S, I.id, I.co.id, I.buy); for (const m of L) Object.assign(m, { done: true, read: true, result: why }); const f = I.e.offer; if (!I.mail && f?.co === I.co.id && f.kind === (I.buy ? 'sell' : 'buy')) I.e.offer = null; }
export function talk(S, a) { // {co, from | to, q, px, as?, last?, mail?}: name a price. {ok, taken, walked, px (what was agreed, or where they stand now), say, msg}
  const V = work(S, a), I = V.in; if (!V.ok) return { ok: false, msg: V.why, ...(V.hsr ? { hsr: V.hsr } : {}) }; const { K, co, x, S0, e, d } = I, t = I.t ? { ...I.t } : { k: Math.floor(S.day / DAYS_QTR), d0: S.day, n: 0, lo: 0, hi: 1, until: S.day + DAYS_QTR }, u = draw(S, K, t.k), here = I.at(x), T = () => { const M = (S.flags.talk ||= {}); for (const k in M) if (S.day >= M[k].until) delete M[k]; M[K] = t; }, who = e.short || nameOf(S, I.id), taken = u <= here; t.n++; t.x = x;
  if (taken) {
    const m = I.mail ? mailOf(S, I.id, co.id) : null, r = I.mail ? AI.buyOut(S, { rid: I.id, co: co.id, px: x, yes: true }, true) : dealAt(S, { as: I.eid, co: co.id, from: a.from, to: a.to, q: I.q, px: x }, I.buy); if (!r.ok) return r; const say = speak(S, I, 'yes'); if (here < 1) t.hi = Math.min(t.hi, here); t.say = say; t.done = 1; /* or he could bargain over a hundredth of it, and take the rest knowing the answer */ delete t.r; delete t.q; delete t.exp; T(); if (m) Object.assign(m, { done: true, read: true, result: r.msg }); else shut(S, I, r.msg);
    return { ...r, taken: true, px: x, say, msg: `“${say}” ${r.msg}` };
  }
  if (I.silly > .01) { t.sour = (t.sour || 0) + 1; if (e.kind === 'raider') AI.nudgeMood(S, I.id, -(.03 + Math.min(.1, I.silly)), `Named a price for ${co.name} that was not serious`); }
  if (I.last || draw(S, K, t.k, `leave${I.n}`) < I.leave) {
    const rude = I.silly > INSULT, say = speak(S, I, rude ? 'no' : 'stand'); t.end = 1; t.until = S.day + REST + Math.floor(40 * draw(S, K, t.k, 'rest')); t.say = say; t.lo = Math.max(t.lo, here);
    if (rude) { delete t.r; const msg = `${who} ${I.buy ? 'takes the shares off the table' : 'withdraws the offer'}, and will not discuss ${co.name} before ${fmtDate(S, t.until)}.`; if (I.mail && e.ai?.tgt?.co === co.id) Object.assign(e.ai.tgt, { open: false, d1: S.day }); shut(S, I, msg); T(); return { ok: true, taken: false, walked: true, rude, px: null, say, msg: `“${say}” ${msg}` }; }
    if (!I.mail && !lettered(S, I)) Object.assign(t, { r: S0 / base(S, co, I.buy), q: I.q, exp: S.day + 5 }); T(); return { ok: true, taken: false, walked: true, rude, px: S0, say, msg: `“${say}” That was the last of it. The price is ${fpx(S0)}, for a few days more.` };
  }
  const C = [...STEP.map((f) => sig(x + f * (I.top - x), 4)), sig(I.top, 4)].filter((c) => d * (c - x) > 0 && d * (S0 - c) > 1e-4 * S0), /* the last: where a letter asks more than he would ask today, he comes down to that at the least */ j = C.findIndex((c) => u <= I.at(c, 0)), px = j < 0 ? S0 : C[j], moved = j >= 0, say = speak(S, I, moved ? 'ask' : 'still'); t.lo = Math.max(t.lo, here, ...(j < 0 ? C : C.slice(0, j)).map((c) => I.at(c, 0))); if (moved) t.hi = Math.min(t.hi, I.at(px, 0)); /* a figure they name is one they would take, and one they do not name is one they would not */ t.say = say;
  if (!I.mail && !lettered(S, I)) Object.assign(t, { r: px / base(S, co, I.buy), q: I.q, exp: S.day + 10 }); if (moved) rewrite(S, I, px); T();
  return { ok: true, taken: false, walked: false, px, moved, say, left: ROUNDS - t.n, msg: `“${say}” ${moved ? `${who} ${I.buy ? 'comes down' : 'goes up'} to ${fpx(px)}.` : `${who} stays at ${fpx(px)}.`}` };
}
const lettered = (S, I) => { const f = I.e.offer; return f?.kind === (I.buy ? 'sell' : 'buy') && f.co === I.co.id && f.exp >= S.day && I.q >= f.q * .999; };

// ---------- the promise that goes with it ----------
// Whoever sells to a controller at about the market gives up his part of the premium for the whole company, which only the controller can bring about. So the agreement says that if the whole of it is sold, bought out or
// wound up for more within three years, he gets the difference. It is why he can sell without asking for a premium now, and why there is nothing in collecting blocks for a sale. That there is such a clause, and three years
// of it, is a rule of the game; clauses like it are common, and shorter.
// It runs on what he still has: whatever part of his shares he sells, by whatever way, that part of the promise goes too, because nobody pays him a premium on them either.
//   co.top: [{by (who bought), to (who sold), q, px, until, d, g (the group's shares when it was last looked at)}], per share as shares are now (manage.js splitShares)
export const LOOKBACK = 3 * DAYS_YR, CLAUSE = 'Whoever sells to you gets a promise in writing: if the whole company is sold, bought out or wound up within three years for more than this, you pay them the difference, on as many of the shares as you still have.';
export function promise(S, co, by, to, q, px) { co.top = [...(co.top || []).filter((x) => S.day <= x.until), { by, to, q, px: sig(px, 6), until: S.day + LOOKBACK, d: S.day, g: groupStake(S, 'P', co) * co.shares }]; }
const kept = (S, co) => { const g = groupStake(S, 'P', co) * co.shares; return (co.top || []).map((x) => ({ ...x, q: x.q * Math.min(1, g / (x.g || g || 1)), g })).filter((x) => S.day <= x.until && x.q > 1e-9); };
export function keepTop(S, co) { if (!co.top) return; const L = kept(S, co); if (L.length) co.top = L; else delete co.top; } // every day, and before the shares change hands in a closing (trade.js, deals.js, manage.js)
export function daily(S) { for (const id of S.order) if (S.cos[id].top && S.cos[id].status !== 'dead') keepTop(S, S.cos[id]); }
const dueTo = (S, co, v, f = 1) => (co.top || []).filter((x) => S.day <= x.until && v > x.px && ent(S, x.to)).map((x) => ({ ...x, amt: x.q * f * (v - x.px) }));
export function topSaid(S, co, v, f = 1) { const L = co.top ? dueTo(S, { ...co, top: kept(S, co) }, v, f) : [], t = sum(L, (x) => x.amt); return t > .0005 ? `${[...new Set(L.map((x) => nameOf(S, x.to)))].join(' and ')} sold you shares of ${co.name} for less than this within three years, and ${L.length > 1 ? 'were' : 'was'} promised the difference: ${money(t)}.` : null; }
export function payTop(S, co, v, f = 1) { // the company, or this part of what the group holds in it, has gone at v a share
  const L = dueTo(S, co, v, f); for (const x of L) { const by = ent(S, x.by) && S.cos[x.by]?.status !== 'dead' && (!isCo(S, x.by) || root(S, x.by) === 'P' && S.cos[x.by].cash >= x.amt) ? x.by : 'P'; cash(S, by, -x.amt, isCo(S, by) ? 'inv' : 'deal'); realize(S, by, -x.amt, S.day - x.d); cash(S, x.to, x.amt, isCo(S, x.to) ? 'inv' : 'trade'); realize(S, x.to, x.amt, S.day - x.d); }
  if (f >= 1) delete co.top; else for (const x of co.top || []) { x.q *= 1 - f; x.g *= 1 - f; } const t = sum(L, (x) => x.amt); if (t > .0005) S.log.push({ d: S.day, t: `${money(t)} paid to ${[...new Set(L.map((x) => nameOf(S, x.to)))].join(' and ')}, who had been promised the difference on their ${co.name} shares.` }); return t;
}
