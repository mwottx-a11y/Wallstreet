// The trading desk and the family bank: what a person or a company they control can buy, sell, lend,
// inject or negotiate. market.js decides what a trade costs; this file decides what to say about it,
// and what a block holder, a sponsor or a rival would take.
import { clamp, sig, sum, hash, mkRng, rnd, money, pct, num, px as fpx, cents, shs, fmtDate, DAYS_YR } from './util.js';
import { ent, isCo, cash, root, nameOf, transferShares, issueShares, reduceDebt, pos, publicFloat, groupStake, controls, debtsOf, accrued, groupOf, noteInsider } from './ledger.js';
import { estEbitda, debtYield, annuity, RANK, rankName, unfiled, askOf } from './valuation.js';
import { tradeEq, tradeDebt, tradeGov, quoteEq, eqReq, buyingPower, account, placeOrder, moved, ownBid, printed, lean } from './market.js';
import { quoteDebt, issueDebt, minCash } from './company.js';
import { derivMargin, numOf } from './derivs.js';
import * as legal from './legal.js';
import * as AI from './ai.js';
import * as deals from './deals.js';
import * as HG from './haggle.js';
import { gift, mark, markAll, bailout, previewRepay } from './manage.js';
import { putIn } from './corp.js';
import { dealing, answer, drained, fairIn, harm, NOTICE } from './group.js';

const has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const no = (msg, more) => ({ ...more, ok: false, msg });
const mine = (S, eid) => eid === 'P' || root(S, eid) === 'P';
const inside = (S, eid, coId, amt, side, o) => { if (mine(S, eid)) legal.insiderCheck?.(S, eid, coId, Math.abs(amt), side > 0 ? 'buy' : 'sell', o); };
const knew = (S, eid, coId) => (mine(S, eid) ? { pre: legal.insiderView(S, eid, coId) } : null); // taken before the shares move: the purchase that brings control was made by somebody nobody had told anything
const you = (S, eid) => (eid === 'P' ? 'you' : nameOf(S, eid));
const still = (S, eid, co) => { const u = deals.standstill?.(S, eid, co.id); return u ? no(`You agreed not to buy ${co.name} shares until ${fmtDate(S, u)}. You were paid for the promise.`) : null; };
// While the group's own offer is open the price is partly its own doing, so nothing may be sold into it.
export const bidLock = (S, eid, co) => (ownBid(S, eid, co.id) ? no(`Your own offer for ${co.name} is open. A bidder may not sell into the price it made. Withdraw it first, or wait for somebody to bid more.`) : null);
// Rule 14e-5: from the announcement of a tender offer until it expires, the bidder may buy the stock only through the offer.
export const tenderLock = (S, eid, co) => (S.deals.some((d) => d.kind === 'tender' && d.tgt === co.id && d.announced && d.stage === 'open' && d.root === root(S, eid)) ? no(`Your tender offer for ${co.name} is open, and until it expires you may buy the shares only through it (Rule 14e-5). Raise the price if you want more of them.`) : null);
const locked = (S, eid, co) => (co.lock?.until > S.day && co.lock.who?.includes(eid) ? no(`Those shares are locked up until ${fmtDate(S, co.lock.until)}. The underwriters insisted.`) : null); // a promise made at the flotation, which covers a block as well as the tape

// Free collateral after eid buys dq shares (negative: sells) at px. The core lets a person open a
// short without looking at margin, and prices blocks with no margin view at all; this covers both.
export function stockRoom(S, eid, co, dq, px) {
  const e = ent(S, eid); if (e.kind === 'credit' || eid === 'SPN' || eid === 'FAM') return 1e9; if (isCo(S, eid)) return e.cash - dq * px - derivMargin(S, e);
  const q0 = pos(S, eid, co.id), q1 = q0 + dq, req = (q) => (q ? Math.abs(q) * co.px * eqReq(S, co, q) : 0); return account(S, eid).excess + dq * (co.px - px) - req(q1) + req(q0);
}

// ---------- listed shares ----------
export function crossings(co, a, b, had = false, has2 = false) { // what changes when a group's stake moves from a to b
  const out = []; const up = (x) => a < x && b >= x;
  if (up(.05)) out.push({ at: .05, tone: 'warn', t: 'That is through 5%: a Schedule 13D is due, and the market reads those faster than you can write them.' });
  if (a <= .1 + 1e-9 && b > .1 + 1e-9) out.push({ at: .1, tone: 'warn', t: 'Above 10% you are a statutory insider, and a profit on a round trip inside six months is the company\'s to claim.' + (has2 ? '' : ' Holding that much tells you nothing about the company: that takes control, or a seat on the board.') });
  if (co.def.pill && up(co.def.pill)) out.push({ at: co.def.pill, tone: 'bad', t: `That is through the ${pct(co.def.pill, 0)} trigger on the poison pill, which was put there for exactly this.` });
  if (!had && has2) out.push({ at: .5, tone: 'good', t: `You now control ${co.name}. The furniture is included.` }); if (had && !has2) out.push({ at: .5, tone: 'bad', t: `Control of ${co.name} has gone with it.` });
  if (a >= .05 && b < .05) out.push({ at: .05, tone: '', t: 'The group is back under 5% and may stop filing.' }); return out;
}
// Taking control of something you have insured: derivs.js will not pay a controller for a default on its own watch.
const insured = (S, g, co, had, has2) => (!had && has2 && [g, ...groupOf(S, g)].some((k) => ent(S, k).port.swp.some((w) => w.kind === 'cds' && w.co === co.id && w.dir > 0)) ? [{ at: .5, tone: 'warn', t: `The default protection you hold on ${co.name} will not pay for a default while you run it. It would be closed at its last mark.` }] : []);
const say = (list) => list.map((x) => ' ' + x.t).join('');
export function previewEq(S, a) { // {as?, co, q (signed, mm shares), limit?}. q comes back as what would trade today; hsr says what has to wait for the antitrust agencies, or is null
  const eid = a.as || 'P', co = has(S.cos, a.co) ? S.cos[a.co] : null, q0 = numOf(a.q); if (!co || co.status === 'dead') return no('No such company.'); if (!Number.isFinite(q0) || !q0) return no('State a number of shares.');
  if (co.status === 'private') return no(`${co.name} does not trade. Its holders can be telephoned individually.`); if (eid === co.id) return no('A company buys its own stock through a buyback, not a trade.');
  const fl = publicFloat(co), all = q0 > 0 ? Math.min(q0, fl * .98) : q0, have = pos(S, eid, co.id), g = root(S, eid), own0 = groupStake(S, g, co), bar = q0 > 0 && (have >= 0 && (still(S, eid, co) || tenderLock(S, eid, co)) || deals.pactBar(S, eid, co, all + Math.min(0, have))); if (bar) return bar; const own = q0 < 0 && (locked(S, eid, co) || bidLock(S, eid, co)); if (own) return own; if (q0 > 0 && fl < 1e-6) return no('There is no float left to buy.');
  const cover = q0 > 0 ? clamp(-have, 0, all) : 0, hs = all - cover > 1e-9 ? deals.previewHsr(S, eid, co, all - cover) : null, hsr = hs?.held ? hs : null, now = hsr ? cover + hsr.now : all, rest = !!hsr && now < 1e-7, q = rest ? all : now, Q = quoteEq(S, co, q, eid), own1 = rest ? own0 : own0 + (Math.max(0, have + q) - Math.max(0, have)) / co.shares, out = { co: co.id, q: rest ? 0 : q, asked: q0, hsr, avg: Q.avg, impact: Q.impact, own: Q.own, moved: moved(Q.impact, q), notional: Q.notional, fee: Q.fee, days: Q.days, own0, own1, short: have + q < -1e-9, bp: buyingPower(S, eid, co), room: stockRoom(S, eid, co, q, Q.avg) - Q.fee, crosses: [...crossings(co, own0, own1, co.ctrl === g, co.status !== 'ch11' && (own1 > .5 || co.ctrl === g && own0 <= .5)), ...insured(S, g, co, co.ctrl === g, co.status !== 'ch11' && own1 > .5)], capped: q0 > 0 && all < q0, swing: legal.previewSwing?.(S, eid, co.id, q) || 0 }; // swing: short-swing profit the company could reclaim
  if (q > 0 && Q.notional + Q.fee > out.bp + 1e-6) return no(`That needs ${money(Q.notional)}; ${eid === 'P' ? 'your buying power' : `the free cash at ${nameOf(S, eid)}`} is ${money(out.bp)}.`, out);
  if (out.short) { if (isCo(S, eid)) return no('Companies may not sell short. Their officers may, but not here.', out); const lend = Math.max(0, fl * .35 - (co.short || 0)); if (-(have + q) > lend + Math.max(0, -have)) return no(`No borrow: only ${shs(lend)} shares can be located.`, out); if (out.room < -1e-9 && out.room < account(S, eid).excess) return no(`The margin desk says no: that short would leave the account ${money(-out.room)} under requirement.`, out); }
  return { ...out, ok: true, msg: '' };
}
function eqTrade(S, a) {
  const p = previewEq(S, a); if (!p.ok) return no(p.msg); const co = S.cos[a.co], g = root(S, a.as), had = co.ctrl === g, lim = numOf(a.limit); if (p.hsr && !p.q) { const h = deals.hsrHold(S, a.as, co, p.hsr.held, lim > 0 ? lim : null); return { ok: true, q: 0, held: h.held, order: h.order, msg: h.msg.trim() }; }
  const was = knew(S, a.as, co.id), r = tradeEq(S, a.as, co.id, p.q, { limit: lim > 0 ? lim : null }); if (!r.ok) return no(r.msg);
  inside(S, a.as, co.id, r.q * r.avg, r.q, was); const own = groupStake(S, g, co), n = Math.abs(r.q), held = pos(S, a.as, co.id), v = r.q > 0 ? (held - r.q < -1e-9 ? 'Bought back' : 'Bought') : held < -1e-9 ? 'Sold short' : 'Sold';
  const hs = p.hsr ? deals.hsrHold(S, a.as, co, p.hsr.held, lim > 0 ? lim : null) : null, gain = Math.abs(r.gain) > 5e-4 ? ` Realised ${r.gain > 0 ? 'gain' : 'loss'} ${money(Math.abs(r.gain))}.` : '', im = r.impact > .003 ? `, moving the price ${pct(Math.abs(r.moved))}` : '';
  return { ok: true, msg: `${v} ${shs(n)} ${co.name} shares at ${fpx(r.avg)} for ${money(n * r.avg)}${im}.${gain} ${own > 0 ? `The group ${r.q > 0 ? 'now' : 'still'} owns ${pct(own, 2)}.` : held < 0 ? `The short stands at ${shs(-held)} shares.` : 'Nothing is left of the position.'}${p.capped ? ' That was all the float would part with.' : ''}${say([...crossings(co, p.own0, own, had, co.ctrl === g), ...insured(S, g, co, had, co.ctrl === g)])}${hs?.msg || ''}`, q: r.q, avg: r.avg, impact: r.impact, moved: r.moved, fee: r.fee, gain: r.gain, own, ...(hs ? { held: hs.held, order: hs.order } : {}) };
}
// Trading days until each of these orders for the same side of the same shares is filled, at ordinary volume. L: [{q, part}], earliest first: they share a day's volume (ordersDaily).
export function fillDays(co, L) { const left = L.map((o) => o.q), end = L.map(() => 0); for (let d = 1; d <= 2600 && end.includes(0); d++) { let took = 0; L.forEach((o, i) => { const x = Math.min(left[i], Math.max(0, co.adv * o.part - took)); left[i] -= x; took += x; if (!end[i] && left[i] <= 1e-9 * o.q) end[i] = d; }); } return end.map((d) => d || 2600); }
export const working = (S, co, side) => S.orders.filter((o) => o.co === co.id && o.side === side && o.q > o.done && root(S, o.eid) === 'P' && !(o.limit && (side > 0 ? co.px > o.limit : co.px < o.limit))).map((o) => ({ id: o.id, q: o.q - o.done, part: o.part })); // the player's group's, in the order they are filled. One waiting for its limit is in nobody's way
function eqOrder(S, a) {
  const co = has(S.cos, a.co) ? S.cos[a.co] : null, side = a.side === 1 || a.side === 'buy' ? 1 : a.side === -1 || a.side === 'sell' ? -1 : 0, q = numOf(a.q), lim = a.limit == null || a.limit === '' ? null : numOf(a.limit), part = clamp(numOf(a.part ?? .2) || .2, .01, .5), days = Math.round(clamp(numOf(a.days ?? 130) || 130, 1, 520));
  if (!co || co.status === 'dead' || co.status === 'private') return no(co ? `${co.name} does not trade.` : 'No such company.'); if (!side) return no('Buy or sell. The broker needs to know.'); if (!(q > 0) || !Number.isFinite(q)) return no('State a number of shares.'); if (lim != null && !(lim > 0 && Number.isFinite(lim))) return no('That is not a limit price.'); if (a.as === co.id) return no('A company buys its own stock through a buyback, not a trade.'); const lk = side < 0 ? locked(S, a.as, co) || bidLock(S, a.as, co) : null; if (lk) return lk;
  const have = pos(S, a.as, co.id), short = !!a.short && !isCo(S, a.as), bar = side > 0 && (have >= 0 && (still(S, a.as, co) || tenderLock(S, a.as, co)) || deals.pactBar(S, a.as, co, q + Math.min(0, have))); if (bar) return bar; if (side < 0 && !short && have < q - 1e-9) return no(`${a.as === 'P' ? 'You own' : `${nameOf(S, a.as)} owns`} ${shs(Math.max(0, have))} shares and cannot work an order for ${shs(q)}.`);
  const hs = side > 0 ? deals.previewHsr(S, a.as, co, q + Math.min(0, have)) : null, o = placeOrder(S, { eid: a.as, co: co.id, side, q, part, limit: lim, exp: S.day + days, short }), est = root(S, a.as) === 'P' ? fillDays(co, [...working(S, co, side).filter((x) => x.id !== o.id), { q, part }]).at(-1) : Math.max(1, Math.ceil(q / Math.max(co.adv * part, 1e-9))), own = groupStake(S, root(S, a.as), co), dst = own + side * q / co.shares; inside(S, a.as, co.id, q * co.px, side);
  return { ok: true, msg: `Working an order to ${side > 0 ? 'buy' : 'sell'} ${shs(q)} ${co.name} shares at up to ${pct(part, 0)} of daily volume${lim ? `, limit ${fpx(lim)}` : ''}: about ${num(est)} trading day${est > 1 ? 's' : ''}${est > days ? `, though the order lapses after ${days}` : ''}.${side > 0 && dst >= .05 && own < .05 ? ' It will take the group through 5%, at which point it stops being a secret.' : ''}${hs?.held ? ` ${hs.text}${hs.file ? ' We file as the order nears it, and the order rests until the wait is over.' : ''}` : ''}`, id: o.id, days: est };
}
function eqCancel(S, a) {
  const o = S.orders.find((x) => x.id === a.id); if (!o) return no('That order has already gone.'); if (o.eid !== a.as && root(S, o.eid) !== root(S, a.as)) return no('That order is not yours to cancel.'); S.orders = S.orders.filter((x) => x !== o);
  return { ok: true, msg: `Order cancelled${o.done > 0 ? ` after ${shs(o.done)} of ${shs(o.q)} shares at ${fpx(o.cost / o.done)}` : ' before anything traded'}.`, done: o.done };
}

// ---------- bonds, loans, Treasuries ----------
const groupHeld = (S, eid, D) => { const r = root(S, eid); return sum(Object.keys(D.holders), (k) => (k !== 'ST' && (k === r || root(S, k) === r) ? D.holders[k] : 0)); };
export function previewDebt(S, a) { // {as?, debt, face (signed)}. Mirrors tradeDebt's pricing. avg is clean; cost is everything that changes hands, including accr of accrued interest
  const eid = a.as || 'P', D = has(S.debts, a.debt) ? S.debts[a.debt] : null, f0 = numOf(a.face); if (!D) return no('No such bond or loan.'); if (!Number.isFinite(f0) || !f0) return no('State a face amount.'); if (D.kind === 'RCF') return no('Revolver commitments do not trade.');
  const co = S.cos[D.co], d = Math.sign(f0), avail = d > 0 ? sum(Object.keys(D.holders).filter((k) => k !== eid && (k === 'ST' || S.ents[k]?.kind === 'credit')), (k) => D.holders[k] * (k === 'ST' ? .85 : .55)) : D.holders[eid] || 0, face = Math.min(Math.abs(f0), avail);
  if (face < 1e-6) return no(d > 0 ? 'No one is offering.' : `${eid === 'P' ? 'You do' : `${nameOf(S, eid)} does`} not own that.`); const fr = face / D.face, ds = clamp(.0015 + (1 - Math.min(D.px, 1)) * .03 + (D.face < 200 ? .004 : 0), .001, .03), ask = d > 0 ? askOf(S, eid, D) : D.px, avg = d > 0 ? ask * (1 + ds + .10 * fr * (2 - Math.min(ask, 1))) : D.px * (1 - ds - .12 * fr), ai = accrued(S, D);
  const s0 = groupHeld(S, eid, D) / D.face, s1 = clamp(s0 + d * fr, 0, 1), out = { debt: D.id, face: d * face, avg, ytm: debtYield(S, D, avg), cost: d * face * (avg + ai), accr: d * face * ai, avail, share0: s0, share1: s1, bp: buyingPower(S, eid, D), rank: rankName(D.rank), crosses: ask > D.px * 1.005 ? [{ at: 0, t: `Your own bid leads the auction, so they ask for what it would pay them and not the ${cents(D.px)} it is marked at.` }] : [] };
  if (s0 <= 1 / 3 && s1 > 1 / 3) out.crosses.push({ at: 1 / 3, tone: 'good', t: 'More than a third of the class is enough to block a chapter 11 plan.' }); if (s0 <= .5 && s1 > .5) out.crosses.push({ at: .5, tone: 'good', t: `More than half: you are the Required Lenders, and ${co.name} will be returning your calls.` });
  const lk = d > 0 && D.conv ? tenderLock(S, eid, co) : null; if (lk) return { ...out, ...lk }; // notes that convert into the shares count as the shares
  if (d < 0 && D.conv && ownBid(S, eid, co.id)) return no(`Your own offer for ${co.name} is open, and these notes convert into its shares. A bidder may not sell into the price it made.`, out);
  return d > 0 && out.cost > out.bp + 1e-6 ? no(`That needs ${money(out.cost)}, against ${money(out.bp)} of buying power.`, out) : { ...out, ok: true, msg: '' };
}
const plus = (ai) => (ai > 5e-4 ? ` including ${money(ai)} of accrued interest` : '');
function debtTrade(S, a) {
  const own = has(S.debts, a.debt) ? S.debts[a.debt] : null; if (own && own.co === a.as) return no('A company buying its own paper is a repurchase, with rules. Use a discounted tender or the liability lab.');
  const p = previewDebt(S, a); if (!p.ok) return no(p.msg); const D = S.debts[a.debt], co = S.cos[D.co], was = knew(S, a.as, co.id), px0 = D.px, r = tradeDebt(S, a.as, D.id, p.face); if (!r.ok) return no(r.msg); inside(S, a.as, co.id, r.q * r.avg, r.q, { ...was, note: D, px0 }); const f = Math.abs(r.q), s = groupHeld(S, a.as, D) / D.face;
  return { ok: true, msg: `${r.q > 0 ? 'Bought' : 'Sold'} ${money(f)} face of ${co.name} ${D.name} at ${cents(r.avg)}, ${r.q > 0 ? `costing ${money(f * r.avg + r.ai)}${plus(r.ai)}${co.status === 'ch11' && D.rank >= 10 && D.kind !== 'DIP' ? '' : ` and yielding ${pct(debtYield(S, D, r.avg))}`}` : `raising ${money(f * r.avg + r.ai)}${plus(r.ai)}`}. The group holds ${pct(s)} of the issue.${Math.abs(numOf(a.face)) > f * 1.0001 ? ' That was all there was.' : ''}${say(p.crosses)}`, q: r.q, avg: r.avg, accr: r.ai, share: s };
}
function govTrade(S, a) {
  const g = has(S.govs, a.gov) ? S.govs[a.gov] : null, f = numOf(a.face); if (!g) return no('No such issue.'); if (!Number.isFinite(f) || !f) return no('State a face amount.'); const r = tradeGov(S, a.as, g.id, f); if (!r.ok) return no(r.msg === 'Not enough buying power.' ? `Not enough buying power: ${you(S, a.as)} can carry ${money(buyingPower(S, a.as, g))}.` : r.msg);
  return { ok: true, msg: `${r.q > 0 ? 'Bought' : 'Sold'} ${money(Math.abs(r.q))} face of the ${g.name} at ${cents(r.avg)}, a yield of ${pct(g.y, 2)}. It matures ${fmtDate(S, g.mat)}, and nobody will write to you about it before then.`, q: r.q, avg: r.avg };
}

// ---------- capital ----------
export function previewContribute(S, a) { // {as?, co, amt}. New shares are sold at the market, and not at what the group's own selling, or the company's, has made of it. mkt: the price on the screen; px: the price of these
  const eid = a.as || 'P', co = has(S.cos, a.co) ? S.cos[a.co] : null, amt = numOf(a.amt), g = root(S, eid); if (!co || co.status === 'dead') return no('No such company.'); if (!(amt > 0) || !Number.isFinite(amt)) return no('State an amount.');
  if (co.id === eid) return no('A company cannot subscribe for itself.'); if (co.status === 'ch11') return no(`${co.name} belongs to the court. New money goes in as a DIP loan or a plan investment.`); if (co.ctrl !== g) return no(`Only the controlling holder can put capital into ${co.name}. Everyone else can buy shares.`);
  const whole = pos(S, eid, co.id) >= co.shares * .9999, lk = whole ? null : tenderLock(S, eid, co); if (lk) return lk; const F = fairIn(S, g, co, co.id, eid), px = F.side < 0 ? F.px : Math.max(F.px, F.mkt), q = whole ? 0 : amt / px, own0 = groupStake(S, g, co), own1 = whole ? own0 : (own0 * co.shares + q) / (co.shares + q), pact = deals.pactBar(S, eid, co, q, { fresh: true }), room = whole ? (isCo(S, eid) ? ent(S, eid).cash - derivMargin(S, ent(S, eid)) : account(S, eid).excess) - amt : stockRoom(S, eid, co, q, px), out = { co: co.id, amt, whole, q, px, mkt: co.px, own0, own1, cash1: co.cash + amt, room, kin: whole ? dealing(S, g, { [eid]: -amt, [co.id]: amt }, 1) : null };
  if (pact) return { ...out, ...pact }; out.loans = bailout(S, g, co, amt);
  return room < -1e-9 ? no(`That is ${money(-room)} more than ${eid === 'P' ? 'your account' : nameOf(S, eid)} can spare.`, out) : { ...out, warn: [...(out.kin?.warn || []), ...(out.loans?.warn || [])], ok: true, msg: '' };
}
function contribute(S, a) {
  const p = previewContribute(S, a); if (!p.ok) return no(p.msg); const co = S.cos[a.co]; if (p.loans) answer(S, root(S, a.as), p.loans, `new capital at ${co.name} that made his own loans good`);
  if (p.whole) { answer(S, root(S, a.as), p.kin, `money put into ${co.name} after its price was agreed`); cash(S, a.as, -p.amt, isCo(S, a.as) ? 'inv' : 'trade'); cash(S, co.id, p.amt, 'eqiss'); ent(S, a.as).port.eq[co.id].cost += p.amt; putIn(S, co, p.amt); mark(S, co); return { ok: true, msg: `Put ${money(p.amt)} into ${co.name}. It has ${money(co.cash)} in the bank and no new shareholders.`, amt: p.amt }; }
  issueShares(S, co, p.q, p.px, a.as); putIn(S, co, p.amt); mark(S, co); return { ok: true, msg: `${co.name} issued ${shs(p.q)} new shares to ${you(S, a.as)} at ${fpx(p.px)}, raising ${money(p.amt)}. The group's stake goes from ${pct(p.own0, 1)} to ${pct(groupStake(S, root(S, a.as), co), 1)}.`, amt: p.amt, q: p.q };
}
// An affiliate loan is a real tranche, held by the lender, ranking where the documents allow it. Rates
// away from arm's length move money between shareholders, which is what minority holders sue about.
export function previewLoan(S, a) { // {as?, from, to, amt, rate? (all-in fixed), T?, sec?, sub?}
  const owner = root(S, a.as || 'P'), from = a.from ?? a.as ?? 'P', co = has(S.cos, a.to) ? S.cos[a.to] : null, L = ent(S, from), amt = numOf(a.amt); if (!co || co.status === 'dead' || !L?.port) return no('Name a lender and a borrower.'); if (from === co.id) return no('A company lending to itself is an accounting problem, not a loan.'); if (!(amt > 0) || !Number.isFinite(amt)) return no('State an amount.');
  if (from !== owner && !controls(S, owner, from)) return no(`${nameOf(S, from)} is not yours to lend from.`); if (!controls(S, owner, co.id)) return no(`You do not control ${co.name}. Buy its bonds like everybody else.`); if (co.status === 'ch11') return no(`${co.name} is in chapter 11. Money goes in as DIP financing, with the court's blessing.`);
  const ds = debtsOf(S, co).filter((d) => d.face > 0 || d.commit > 0), dd = ds.some((d) => d.docs.dd), T = Math.round(clamp(numOf(a.T ?? 5) || 5, 1, 10)), rank = dd || a.sub ? RANK.SUB : a.sec ? RANK.L1 : RANK.UN, capX = ds.length ? Math.min(...ds.map((d) => d.docs.incr ?? 1)) * Math.max(0, estEbitda(co)) : Infinity;
  if (a.sec && !dd && amt > capX) return no(`The documents allow ${money(capX)} of further secured debt. Lend unsecured, or renegotiate.`, { cap: capX });
  const q = quoteDebt(S, co, { kind: 'TL', rank, amt, T }), arm = clamp(q.cpn, .0075, .25), rate = a.rate == null || a.rate === '' ? arm : numOf(a.rate); if (!Number.isFinite(rate) || rate < 0 || rate > .35) return no('That is not an interest rate a court would recognise.');
  // dev: what the difference is worth over the life of the loan, to the lender (+) or the borrower (-). What one of them gives the other is lost by whoever holds shares in it from outside,
  // less what the same people have on the other side: a parent may lend to its own subsidiary at any rate it likes.
  const gap = rate - arm, cold = !q.ok, dev = (rate > arm ? rate - arm : Math.min(0, rate - q.cpn)) * annuity(arm, T), gives = { [from]: dev * amt, [co.id]: -dev * amt }, K = dealing(S, owner, gives, dev), wronged = K.rows.filter((x) => x.sum >= NOTICE).map((x) => ({ id: x.co, ...x })), at = cold ? harm(S, owner, { [from]: -amt, [co.id]: amt })[0]?.co : null, victims = [...new Set([...(Math.abs(gap) > .0075 ? K.rows.map((x) => x.co) : []), ...(at ? [at] : [])])];
  const free = isCo(S, from) ? L.cash - derivMargin(S, L) : account(S, from).excess / .65, out = { from, to: co.id, amt, T, rank, arm, rate, gap, cold, why: q.why, lev: q.lev, h: q.h, victims, wronged, gives, kin: K, heat: sig(Math.max(victims.length ? clamp(2 + 60 * Math.abs(gap) + (cold ? 3 : 0) + Math.log10(1 + amt), 2, 14) : 0, K.heat), 2), forcedSub: dd, interest: amt * rate, free };
  return amt > free + 1e-9 ? no(`${from === 'P' ? 'You have' : `${nameOf(S, from)} has`} ${money(Math.max(0, free))} to lend.`, out) : K.why ? no(K.why, out) : { ...out, ok: true, msg: '', quote: q };
}
function loan(S, a) {
  const p = previewLoan(S, a); if (!p.ok) return no(p.msg); const co = S.cos[p.to], yr = +S.start.slice(0, 4) + Math.floor((S.day + p.T * DAYS_YR) / DAYS_YR);
  const D = issueDebt(S, co, { kind: 'TL', amt: p.amt, force: true, holders: { [p.from]: p.amt }, name: `Affiliate Loan due ${yr}` }, { ...p.quote, cpn: p.rate, fee: 0 }); if (!D) return no('Counsel could not paper it.');
  Object.assign(D, { amort: 0, callPrem: 0, callDay: S.day, aff: p.from }); mark(S, co); markAll(S, [p.from]); const boss = root(S, a.as), rest = p.heat - p.kin.heat; drained(S, boss, p.gives, p.kin.dev); answer(S, boss, p.kin, `a loan from ${p.from === 'P' ? 'its controller' : nameOf(S, p.from)} to ${co.name} at ${pct(p.rate, 1)}`); if (rest > .005) legal.addHeat?.(S, boss, rest, `off-market loan from ${nameOf(S, p.from)} to ${co.name}`);
  return { ok: true, msg: `${p.from === 'P' ? 'You lent' : `${nameOf(S, p.from)} lent`} ${co.name} ${money(p.amt)} at ${pct(p.rate, 2)} for ${p.T} year${p.T > 1 ? 's' : ''}, ${rankName(p.rank).toLowerCase()}${p.forcedSub && !a.sub ? ', because the existing documents insist on it' : ''}. Arm's length would be ${pct(p.arm, 2)}${p.cold ? ', if anyone at arm\'s length would lend at all' : ''}.${p.victims.length ? ` The minority holders of ${p.victims.map((v) => nameOf(S, v)).join(' and ')} have been treated worse than a stranger would treat them, and may say so.` : ''}`, debt: D.id, rate: p.rate, arm: p.arm, heat: p.heat };
}
function repay(S, a) { // {debt, face?}. Early repayment of an affiliate loan, at par
  const D = has(S.debts, a.debt) ? S.debts[a.debt] : null, owner = root(S, a.as); if (!D) return no('No such loan.'); const co = S.cos[D.co], face = Math.min(a.face == null ? D.face : numOf(a.face), D.face); if (!controls(S, owner, co.id)) return no(`You do not decide what ${co.name} repays.`); if (co.status === 'ch11') return no('The automatic stay applies, particularly to you.');
  const own = Object.keys(D.holders).filter((k) => k === owner || k !== 'ST' && root(S, k) === owner); if (D.face - sum(own, (k) => D.holders[k]) > 1e-6) return no('Other lenders hold part of that. Pay everyone, or tender for the lot.'); if (!(face > 0)) return no('State an amount to repay.');
  const free = co.cash - derivMargin(S, co); if (face > free + 1e-9) return no(`${co.name} has ${money(Math.max(0, free))} to hand.`); const left = D.face - face, nm = D.name, ai = face * accrued(S, D); let paid = 0; const to = {}, sheet = previewRepay(S, co, { debt: D.id, face, as: a.as }), K = sheet.call ? gift(S, owner, co, D, face, 1) : sheet.kin; if (K) answer(S, owner, K, `its ${nm} repaid above the market`); for (const k of own) paid += to[k] = reduceDebt(S, D, k === own.at(-1) ? face - paid : face * D.holders[k] / (left + face), 1, 'debt', k); noteInsider(S, co, D, to); mark(S, co); markAll(S, own);
  return { ok: true, msg: `${co.name} repaid ${money(paid)} of the ${nm} at par${left > 1e-6 ? `, leaving ${money(left)}` : ', which closes it'}. It has ${money(co.cash)} left.${ai > 5e-4 ? ` Interest to today, ${money(ai)}, follows with the quarter's coupons.` : ''}${co.h > .15 && debtsOf(S, co).some((d) => d.face > 0) ? ' The other lenders will notice who was paid first, and if it files within a year they can sue to have it back.' : ''}`, paid, left };
}

// ---------- negotiated blocks ----------
// Who will trade, and at what price. Opinions are fixed for a quarter at a time and seeded from the
// save, so asking twice gets the same answer and asking never changes the future.
// Inside a group shares change hands at the market, less what the group's own recent trading has put into it (or plus what that took off). Otherwise he
// lifts the price with a little buying and hands the lot to a company he half owns. group.js says what the market is worth trusting for.
const AFF = 'An affiliate transfer', inGroup = (S, co, from, to) => {
  const F = fairIn(S, root(S, to), co, from, to), x = Math.log(F.px / F.mkt), y = pct(Math.abs(Math.expm1(x)), 1), far = Math.abs(F.px / (F.mkt * Math.exp(-F.own)) - 1) > 1e-9;
  return { px: F.px, aff: true, line: Math.abs(x) < .0025 ? `${AFF}. Fair value, please, and a file note.` : far ? `${AFF}, at what ${co.name} is worth without the ${y} recent orders have ${x < 0 ? 'put into' : 'taken off'} the price. ${nameOf(S, F.side > 0 ? from : to)} has outside holders, and they are owed the better of the two.` : `${AFF}, at the market without the ${y} the group's own recent ${x < 0 ? 'buying put into' : 'selling took off'} it${Math.abs(co.mem?.c || 0) > .0025 ? ', the company\'s own doings included' : ''}.` };
};
const mood = (S, k) => { const r = mkRng(hash(`${S.seed}|${k}|${Math.floor(S.day / 65)}`)); return [rnd(r), rnd(r)]; };
const CTL = .06; // on top, from whoever holds the shares that take somebody past half
function sellerAsk(S, co, id, q, eid, fresh) { // least this holder would take: {px, line} or {no}
  const e = ent(S, id), have = pos(S, id, co.id), [u, v] = mood(S, co.id + id), ctl = have > co.shares * .5 && have - q <= co.shares * .5, sick = co.h > .06, g = root(S, eid), wins = groupStake(S, g, co) <= .5 && groupStake(S, g, co) + q / co.shares > .5 || g === 'P' && HG.crossed(S, co, id);
  if (root(S, id) === g) return inGroup(S, co, id, eid); const less = HG.settled(S, co, g, id); // he has control already, and these shares bring him no more of it (haggle.js)
  if (e.kind === 'raider') { const c = AI.consider?.(S, id, { kind: 'sell', co: co.id, q, by: g, fresh }), std = !fresh && e.offer?.kind === 'sell' && e.offer.co === co.id && e.offer.exp >= S.day && q <= e.offer.q * 1.0001 && c?.px === e.offer.px; if (c) return c.px > 0 ? { px: c.px, std, why: c.why, line: AI.consider(S, id, { kind: 'sell', co: co.id, q, px: c.px, by: g, fresh }).line, haggle: c.line } : { no: c.line }; }
  if (id === 'FAM') {
    if (!sick && v < (co.ctrl === 'FAM' ? .3 : .15)) return { no: 'The family has discussed it. The portrait stays in the lobby and the shares stay in the trust.' };
    if (less) { const m = HG.minor(S, co, id, q, u); return { px: m.ask, why: m.why, line: sick ? 'The family has begun to describe itself as diversifying.' : 'The family has noticed who chairs the meetings now, and would rather have the money.' }; }
    if (!sick && v < .45) return { px: co.px * (1.55 + .4 * u), line: 'The family is not a seller. It has, however, mentioned a number.' };
    return { px: co.px * (1.16 + .18 * u + (ctl ? .14 : 0) + (wins && !ctl ? CTL : 0) - (sick ? .16 : 0)), line: sick ? 'The family has begun to describe itself as diversifying.' : 'A cousin wishes to sell, and has persuaded two others.' };
  }
  if (less) { const m = HG.minor(S, co, id, q, u); return { px: m.ask, why: m.why, line: id === 'SPN' ? co.status === 'private' ? 'The fund has no exit here but you, and has done the arithmetic.' : 'The fund has no exit here but you and the market, and has done the arithmetic on both.' : e.kind === 'credit' ? 'We were given these shares instead of money. We would prefer money.' : 'The treasurer describes the stake as strategic, and will sell it on Thursday.' }; }
  if (id === 'SPN') { // a fund with a clock: happy at a profit, stubborn at a loss, and always aware of the control premium
    const p = e.port.eq[co.id], cost = p.cost / p.q, held = Math.max(0, S.day - p.day) / DAYS_YR, want = cost * 1.18 ** Math.min(held, 4), k = want < co.px ? .97 : clamp(want / co.px, 1, held > 5 ? 1.05 : 1.28);
    return { px: co.px * (k + (ctl ? .12 : wins ? CTL : 0) + .03 * u), line: k < 1 ? 'The fund is in its harvest period and would like to be seen harvesting.' : held > 5 ? 'The fund is past its term. So is its patience.' : 'The fund will sell at a price that does not need explaining to its investors.' };
  }
  if (e.kind === 'credit') return { px: co.px * (.96 + .03 * u), line: 'We were given these shares instead of money. We would prefer money.' };
  if (isCo(S, id)) return ctl ? { px: co.px * (1.28 + .15 * u), line: 'The parent regards it as core. Most things are core until they are bid for.' } : { px: co.px * (1.03 + .07 * u + (wins ? CTL : 0)), line: 'The treasurer describes the stake as strategic, and will sell it on Thursday.' };
  return { px: co.px * (1.05 + .15 * (e.pat ?? .5) + (ctl ? .25 : 0)), line: 'Everything is for sale. This is for sale at that.' };
}
const OFFER = ['That is the number. It is good until I put the telephone down.', 'I will take the lot at that. Send the certificates round.', 'Not what you hoped, I expect. It is, however, money.', 'A quick answer has a price, and that is it.'];
// Buyers look through whatever order flow has done to the screen lately, and pay a recent buyer no more than it paid.
// Otherwise anyone could lift the price of a company, sell the lifted price to a sponsor and go to lunch.
function buyerBid(S, co, id, q, eid, fresh) {
  const r = buyerView(S, co, id, q, eid, fresh, co.px * Math.exp(-Math.max(0, co.flow))), p = ent(S, eid).port.eq[co.id]; if (!(r.px > 0) || r.aff || r.std || !p || S.day - p.day >= 130) return r;
  const was = co.rc?.who === root(S, eid) && S.day - co.rc.d < 130 ? Math.min(co.rc.px, p.cost / p.q) : p.cost / p.q, cap = Math.max(was, co.px * Math.exp(-Math.max(0, co.flow)) * .93);
  return r.px > cap ? { px: cap, capped: true, line: cap === was ? 'We have seen what you paid, and when. You may have it back.' : 'Bought last month and for sale already. That earns a discount, not a premium.' } : r;
}
export function noteCost(S, eid, co, px) { const g = root(S, eid), x = co.rc; co.rc = { who: g, d: S.day, px: x?.who === g && S.day - x.d < 130 ? Math.min(px, x.px) : px }; } // what the group really paid, when shares are about to be re-booked at the market
function buyerView(S, co, id, q, eid, fresh, mid) { // most this buyer would pay, against an undisturbed price of mid
  const e = ent(S, id), have = pos(S, id, co.id), [u, v] = mood(S, 'b' + co.id + id), g = root(S, id), own = groupStake(S, g, co), takes = own <= .5 && own + q / co.shares > .5, sick = co.h > .15, cap = (px) => (q * px <= buyingPower(S, id, co) * .9 ? null : { no: `${nameOf(S, id)} would need ${money(q * px)} it does not have.` });
  if (g === root(S, eid)) { const r = inGroup(S, co, eid, id); return cap(r.px) || r; }
  if (e.kind === 'raider') { const c = AI.consider?.(S, id, { kind: 'buy', co: co.id, q, of: root(S, eid), fresh }), std = !fresh && e.offer?.kind === 'buy' && e.offer.co === co.id && e.offer.exp >= S.day && q <= e.offer.q * 1.0001; if (c && !(c.px > 0)) return { no: c.line }; if (c) { const px = std ? c.px : c.px * mid / co.px; return cap(px) || { px, std, line: OFFER[Math.floor(v * OFFER.length)] }; } const px = mid * (.93 + .08 * (e.risk ?? .5) + (takes ? .15 : 0)); return cap(px) || { px, line: 'That will do. Send the paperwork.' }; }
  if (id === 'FAM') return !have ? { no: 'There is no family here to buy it.' } : q > have * .5 ? { no: 'The family would like its company back, but not at the cost of the house.' } : { px: mid * (.95 + .05 * u), line: 'The trustees will take a few back, for sentimental reasons and at a discount.' };
  if (id === 'SPN') return sick ? { no: 'The investment committee read as far as the maturity schedule.' } : takes ? { px: mid * (1.06 + .12 * u), line: 'For control, the fund can stretch. It has until December to spend the money.' } : q > co.shares * .3 ? { no: 'The fund wants all of it or a little of it. That is neither.' } : v < .25 ? { no: 'The fund is between funds.' } : { px: mid * (.87 + .06 * u), line: 'A minority stake with no board seat is worth less than the screen says.' };
  if (isCo(S, id)) { if (co.ind !== e.ind || e.status !== 'public') return { no: `${e.name} sees no strategic rationale. It looked for one for nearly a minute.` }; const px = mid * (.94 + .06 * u + (takes ? .16 : 0)); return e.h > .03 || q * px > e.cash - 2 * minCash(e) ? { no: `${e.name} would like to, and cannot afford to.` } : { px, line: 'The board views the sector as consolidating and would prefer to be the subject of that verb.' }; }
  return { no: `${nameOf(S, id)} buys debt. Equity is what it gets when that goes wrong.` };
}
// {co, from|to, q, eid?, px?} -> {ok, px (their price), prem, line, why (reasons for something extra, haggle.js), ...}. ok means they would deal at px. fresh: what they would say if nobody had spoken to them, or been written to, before
export function quoteBlock(S, a) {
  const eid = a.eid || a.as || 'P', co = has(S.cos, a.co) ? S.cos[a.co] : null, buy = a.from != null, id = buy ? a.from : a.to, e = ent(S, id), q = numOf(a.q); if (!co || co.status === 'dead') return no('No such company.'); if (!e?.port || id === eid) return no('There is nobody on the other end of the telephone.'); if (!(q > 0) || !Number.isFinite(q)) return no('State a number of shares.');
  if (id === co.id || eid === co.id) return no('A company dealing in its own shares needs a buyback, not a block.'); if (co.status === 'ch11') return no(`${co.name} is in chapter 11. The court has views on changes of ownership.`);
  const holder = buy ? id : eid, have = Math.max(0, pos(S, holder, co.id)), bar = buy && root(S, id) !== root(S, eid) && (still(S, eid, co) || tenderLock(S, eid, co)) || (buy ? deals.pactBar(S, eid, co, q, { from: id }) : deals.pactBar(S, id, co, q, { from: eid })); if (bar) return bar; const lk = !buy && root(S, id) !== root(S, eid) && (locked(S, eid, co) || bidLock(S, eid, co)); if (lk) return lk; if (q > have + 1e-9) return no(have > 0 ? `${holder === 'P' ? 'You hold' : `${nameOf(S, holder)} holds`} ${shs(have)} ${co.name} shares, not ${shs(q)}.` : `${holder === 'P' ? 'You own' : `${nameOf(S, holder)} owns`} no ${co.name}.`, { avail: have });
  let r = (buy ? sellerAsk : buyerBid)(S, co, id, q, eid, a.fresh); if (buy && r.px > 0 && !r.aff && !r.std) r.px *= Math.exp(Math.max(0, -lean(S, co))); const t = r.px > 0 && !r.aff && !a.fresh ? HG.standing(S, id, co, buy, q) : null; if (t?.px) r = { ...r, px: buy ? Math.min(r.px, t.px) : Math.max(r.px, t.px) }; else if (t?.shut && !r.std) r = { no: t.shut }; const g = root(S, eid), own0 = groupStake(S, g, co), own1 = r.aff ? own0 : own0 + (buy ? 1 : -1) * q / co.shares, out = { co: co.id, who: id, name: nameOf(S, id), buy, q, avail: have, mkt: co.px, own0, own1, aff: !!r.aff, crosses: [...crossings(co, own0, own1, co.ctrl === g, own1 > .5 || co.ctrl === g && own0 <= .5), ...insured(S, g, co, co.ctrl === g, own1 > .5)] };
  if (r.no) return no(r.no, { ...out, line: r.no, px: null }); const px = sig(r.px, 5), why = [...(r.why || []), ...(buy && !r.aff && g === 'P' ? HG.because(S, co, id, q, own0, own1, px / co.px - 1, have) : [])], hs = buy && !r.aff ? deals.previewHsr(S, eid, co, q) : null; if (hs?.held) return no(`${hs.text} A block is not sold by halves: file first, or ask for less.`, { ...out, px, prem: px / co.px - 1, total: q * px, haggle: r.haggle || r.line, hsr: hs }); return { ...out, ok: true, msg: '', px, prem: px / co.px - 1, total: q * px, line: r.line, haggle: r.haggle || r.line, ...(why.length ? { why } : {}), ...(r.capped ? { capped: true } : {}), room: buy ? stockRoom(S, eid, co, q, px) : null, note: r.aff || g !== 'P' ? null : buy && own0 > .5 ? HG.CLAUSE : !buy && own0 > .5 && own1 <= .5 ? HG.topSaid(S, co, px, 1 - own1 / own0) : null };
}
export function blockHolders(S, coId) { // who could be telephoned about shares in this company, largest first
  const co = has(S.cos, coId) ? S.cos[coId] : null; return co ? Object.keys(co.holders).filter((id) => !unfiled(S, coId, id)).map((id) => ({ id, name: nameOf(S, id), q: co.holders[id], pct: co.holders[id] / co.shares, kind: isCo(S, id) ? 'company' : ent(S, id).kind, mine: root(S, id) === 'P' })).sort((x, y) => y.q - x.q) : [];
}
export const dealAt = (S, a, buy) => block(S, a, buy, true); // at a price they have shaken hands on (haggle.js)
function block(S, a, buy, agreed = false) {
  const Q = quoteBlock(S, { ...a, from: buy ? a.from : undefined, to: buy ? undefined : a.to, eid: a.as }); if (!Q.ok) return no(Q.line || Q.msg, Q.hsr ? { hsr: Q.hsr } : {}); const co = S.cos[a.co], px = a.px == null || a.px === '' ? Q.px : numOf(a.px); if (!(px > 0) || !Number.isFinite(px)) return no('That is not a price.');
  if (!Q.aff && !agreed && (buy ? px < Q.px * .9995 : px > Q.px * 1.0005)) return no(`${Q.name} ${buy ? 'wants' : 'will pay'} ${fpx(Q.px)}, ${buy ? 'not' : 'and not'} ${fpx(px)}. "${Q.haggle}"`, { px: Q.px });
  if (Q.aff && Math.abs(px / Q.px - 1) > .05) return no(`Transfers inside the group are done within five per cent of the market, which is ${fpx(Q.px)}. Anything else is a gift from one set of shareholders to another, and would be treated as one.`, { px: Q.px });
  const from = buy ? a.from : a.as, to = buy ? a.as : a.to, g = root(S, a.as), G = Q.aff && px !== Q.px ? { [from]: (px - Q.px) * Q.q, [to]: (Q.px - px) * Q.q } : null, K = G && dealing(S, g, G, px / Q.px - 1), hurt = K?.rows[0];
  if (hurt) return no(`${hurt.name} has outside holders, and they would be on the wrong side of ${fpx(px)}. With them in the room the price is the fair one, ${fpx(Q.px)}, however small the difference.`, { px: Q.px }); if (K?.why) return no(K.why, { px: Q.px }); // a small gift that can be repeated is a large one
  const room = stockRoom(S, to, co, Q.q, px); if (room < -1e-9 && (to === a.as || Q.aff)) return no(`${to === 'P' ? 'You are' : `${nameOf(S, to)} is`} ${money(-room)} short of carrying ${money(Q.q * px)} of stock.`);
  const had = co.ctrl === g, own0 = groupStake(S, g, co), off = px / co.px - 1, sold = ent(S, from).port.eq[co.id]; if (Q.aff && sold && S.day - sold.day < 130) noteCost(S, g, co, sold.cost / sold.q);
  const claim = buy && Q.why?.some((x) => x.k === 'suit') ? Q.q / Math.max(1e-9, (1 - own0) * co.shares) : 0, was = knew(S, a.as, co.id); if (claim) HG.claimGoes(S, co, claim); if (g === 'P') HG.keepTop(S, co); if (G) drained(S, g, G, px / Q.px - 1); transferShares(S, from, to, co, Q.q, px); if (!Q.aff) { inside(S, a.as, co.id, Q.q * px, buy ? 1 : -1, was); printed(S, co, buy ? Q.q : -Q.q, off, a.as); } else { mark(S, co); markAll(S, [from, to]); } // a print away from the market is information
  const own = groupStake(S, g, co), mk = co.status === 'private' ? 'its last mark' : 'the market'; if (g === 'P' && !Q.aff) { if (buy) { deals.soldTo(S, co, from); HG.soldOut(S, from, co); if (own0 <= .5 && own > .5) HG.tookHalf(S, co, from); } if (buy && own0 > .5) HG.promise(S, co, a.as, from, Q.q, px); else if (!buy && co.top && own0 > .5 && own <= .5) HG.payTop(S, co, px, 1 - own / own0); } return { ok: true, msg: `${buy ? 'Bought' : 'Sold'} ${shs(Q.q)} ${co.name} shares ${buy ? 'from' : 'to'} ${Q.name} at ${fpx(px)}, ${Math.abs(off) < .0005 ? `at ${mk}` : `${pct(Math.abs(off))} ${off > 0 ? 'above' : 'below'} ${mk}`}, for ${money(Q.q * px)}. ${own > 0 ? `The group owns ${pct(own, 1)}.` : 'The group is out.'}${say([...crossings(co, own0, own, had, co.ctrl === g), ...insured(S, g, co, had, co.ctrl === g)])}`, q: Q.q, px, own };
}

export default {
  daily: HG.daily,
  actions: {
    'eq.trade': { run: eqTrade }, 'eq.order': { run: eqOrder }, 'eq.cancel': { run: eqCancel },
    'debt.trade': { run: debtTrade }, 'gov.trade': { run: govTrade },
    'cap.contribute': { run: contribute }, 'cap.loan': { run: loan }, 'cap.repay': { run: repay },
    'block.buy': { run: (S, a) => block(S, a, true) }, 'block.sell': { run: (S, a) => block(S, a, false) }, 'block.talk': { run: (S, a) => HG.talk(S, a) },
  },
};
