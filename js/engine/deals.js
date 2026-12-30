// Mergers, tenders, buyouts, proxy fights, greenmail, and what boards do to stay employed.
//
// A live deal sits in S.deals; co.deal names the leading one. Finished deals move to pastDeals(S).
//   stage  'board'  a private approach, unannounced        'talks'  the board said no, and named a number
//          'open'   a tender offer is running              'vote'   signed; the holders' meeting is ahead
//          'close'  approved, waiting for regulators and money
//   board  'pending' | 'for' | 'against' | 'own' (the bidder already runs the place)
//   A merger of equals is kind 'merger' with d.moe; what is different about it is in merge.js. d.gv: a company of the player's pays in shares, and its own holders have a say (ownVote).
//
// The odds shown in a preview are the odds the engine uses. Every holder's willingness is a score plus
// one shared shock z ~ N(0,1), so "61%" is exactly the chance that the count comes out right.
import { IND } from '../data/industries.js';
import { FIRMS } from '../data/people.js';
import { rnd, rndn, rrange, rint, chance, pickW, shuffle, clamp, lerp, hash, sig, sum, ncdf, money, pct as fpct, px as fpx, shs, mult, fmtDate, DAYS_YR, DAYS_QTR } from './util.js';
import { H } from './hooks.js';
import { news, inbox } from './news.js';
import { ent, isCo, nameOf, uid, cash, realize, moveShares, transferShares, retireShares, addDebt, reduceDebt, removeDebt, cashOutEquity, publicFloat, heldLong, pos, root, groupStake, controls, refreshControl, debtsOf } from './ledger.js';
import { capital, equityValue, hazard, assetBeta, fundEV, estEbitda, trueEbitda, segEV, segWorth, usual, street, yld, RANK, isIG, congDisc, shadowNotch, coRev, hqCost, portMV, unbooked } from './valuation.js';
import { account, accruedTax, netWorth, buyingPower, eqReq, tradeEq, quoteEq, placeOrder, lean, held as economic, stir, TAPE } from './market.js';
import { sway, dealt, takeBack, perShare } from './sway.js';
import { quoteDebt, issueDebt, callCost, effCpn, minCash, cashYield, listingBill, TAX } from './company.js';
import { absorb, exchangeShares, goPrivate, killCompany, mergeSame, sellSegment, note as jot, owes, pooled, owedLater, putIn } from './corp.js';
import { genDocs, depLife } from './state.js';
import * as AI from './ai.js';
import * as LEGAL from './legal.js';
import * as LMT from './lmt.js';
import * as Inside from './inside.js';
import * as EQ from './merge.js';
import * as HG from './haggle.js';
import { interest as through, mark, markAll, payRoom, selfDeal } from './manage.js';
import { dealing, answer, drained, fairIn, risk } from './group.js';

// ---------- the rulebook ----------
export const RULES = {
  tenderDays: 20,        // Rule 14e-1: an offer stays open at least 20 business days
  extendDays: 10,        // and at least 10 more after any change in price
  replyDays: 10,         // Rule 14e-2: the target's position is due within 10 business days
  own5: .05,             // Section 13(d): disclose above 5%, here within five trading days
  hsrSize: 133.9,        // Hart-Scott-Rodino size-of-transaction threshold for 2026, $mm
  hsrIdle: .10,          // ceiling of the investment-only exemption, which the game assumes until a holder shows its hand
  hsrCash: 11, hsrStd: 22, // waiting periods: 15 calendar days for a cash tender, otherwise 30
  hhi: 1800, dHhi: 100, share: .30, // the structural presumption against a merger
  shortForm: .90,        // a 90% parent may merge out the rest without a vote
  breakFee: .03, reverseFee: .04, // of equity value, once an agreement is signed
  greenmailTax: .50, greenmailHold: 2 * DAYS_YR, standstill: 2 * DAYS_YR, // IRC 5881
  repill: DAYS_YR,       // no new rights plan within a year of a court taking the last one away
  proxyStake: .08,       // the least a holder can own and still keep a board it has won
  meeting: DAYS_YR, notice: 60, // annual meetings are a year apart; nominations open this many days before one
  memory: 2 * DAYS_YR,   // how long the market remembers an offer that was withdrawn for no good reason
};
const CTRL = 1.15;       // boards expect this much over intrinsic value for handing over the keys
const BETTER = 1.025;    // what it takes to be a superior proposal: a board that has signed does not look at less
const SD = .45;          // how far one shared shock moves holders' log-odds
const FRINGE = .35;      // agencies draw markets narrower than industries: the fragmented rest of the world counts for this much
const FIRMS_N = 40;      // and is split among this many small firms
const LIVE_PRIVATE = ['board', 'talks'];

const num = (x) => typeof x === 'number' && isFinite(x);
const lgt = (x) => 1 / (1 + Math.exp(-x));
const mem = (S) => { const M = (S.flags.ma ||= { stk: {}, still: {}, seats: {}, sour: {}, cred: {}, gm: {}, knight: {}, past: [] }); M.walk ||= {}; M.hsr ||= {}; return M; }; // the last two arrived later than some saves
const peek = (S, k) => S.flags.ma?.[k] || {}; // read-only view: previews must not create state
const bankOf = (d) => FIRMS.bank[hash(d.id || d.tgt) % FIRMS.bank.length];
const isAI = (S, d) => d.root !== 'P';
const note = (S, d, t) => { d.log.push({ d: S.day, t }); if (d.log.length > 40) d.log.shift(); };
const live = (S, d) => S.deals.includes(d);
const quietly = (f) => { hush++; try { return f(); } finally { hush--; } }; // closings are not market purchases
let hush = 0;

export const dealsOn = (S, coId) => S.deals.filter((d) => d.tgt === coId);
export const pastDeals = (S) => S.flags.ma?.past || [];
export const offerVal = (S, d) => (d.cash || 0) + (d.stock ? d.stock.ratio * (S.cos[d.stock.co]?.px || 0) : 0); // floats with the acquirer's stock
export const standstill = (S, eid, coId) => { const x = peek(S, 'still')[coId]?.[root(S, eid)]; return x && x.until > S.day ? x.until : 0; };
export function pillRoom(S, eid, co) { // shares a group may still buy before the rights plan notices; Infinity if there is none
  const r = root(S, eid), x = peek(S, 'stk')[co.id]?.[r]; if (!co.def.pill || welcome(S, co, r, x)) return Infinity;
  return Math.max(0, (Math.max(co.def.pill, x?.gf || 0) - groupStake(S, r, co)) * co.shares);
}
// He was told that he would not have more than half of the result, and their holders were paid accordingly. So the agreement of a merger of equals carries a standstill (d.still): until it closes his group may not buy its
// way past half through either company. Every door by which shares come to the group asks here: the tape and the orders resting there, blocks, delivery under options and swaps, new shares, another bid.
const NEAR = .499; // a dividend or two may still move the ratio
export function pactRoom(S, eid, co, o = {}) { // shares the group may still buy; Infinity if nothing is signed. o.from: the seller; o.fresh: they are new shares
  let room = Infinity; const r = root(S, eid); for (const d of S.deals) if (d.still && d.signed && d.root === r && (d.by === co.id || d.tgt === co.id)) { if (o.from && root(S, o.from) === r && !(o.from === d.by && d.tgt === co.id)) continue; const a = EQ.afterwards(S, d), gap = Math.max(0, NEAR - a.pct1) * a.shares1; room = Math.min(room, d.by === co.id ? gap * (o.fresh ? 1 / (1 - NEAR) : 1) : gap / d.stock.ratio * (eid === d.by ? 1 / NEAR : o.from === d.by ? 1 / (1 - NEAR) : 1)); } return room;
}
const pactOn = (S, r, co) => S.deals.find((d) => d.still && d.signed && d.root === r && (d.by === co.id || d.tgt === co.id)), vowed = (S, d) => `${S.cos[d.by].name} and ${S.cos[d.tgt].name} have signed that your group will not have more than half of the result, because ${of_(S.cos[d.tgt].name)} holders were not paid for control. You are bound by that until it closes.`;
export function pactBar(S, eid, co, q, o) { // the refusal, or null
  const room = pactRoom(S, eid, co, o); if (!(q > room * (1 + 1e-9))) return null; const x = Math.floor(room * 1e3) / 1e3; return { ok: false, msg: `${vowed(S, pactOn(S, root(S, eid), co))} ${x > co.shares * 1e-4 ? `You may buy at most ${x >= 1 ? `${Math.floor(x * 10) / 10}m` : shs(x)} more shares of ${co.name}.` : `You may buy no more of ${co.name}.`}` };
}
export function pactRights(S, co, his, sold, k) { // a rights issue: his is what the group takes of the new shares, k the price before over the price after. The ratio follows it (makeGood)
  const d = pactOn(S, co.ctrl, co); if (!d || d.by !== co.id || !(his > 0)) return null; const a = EQ.afterwards(S, d), B = S.cos[d.tgt], hers = (groupStake(S, d.root, B) * B.shares - pos(S, d.by, B.id)) * d.stock.ratio, p = (a.pct1 * a.shares1 + his + hers * (k - 1)) / (a.shares1 + sold + a.issued * (k - 1)); return p > .5 && p > a.pct1 ? `${vowed(S, d)} Take up fewer of the rights, or let others stand behind the rest.` : null;
}
// An announced offer withdrawn for no reason but the bidder's own costs belief. The next one moves the price
// less, boards mark it down, and from the second withdrawal the Commission wonders aloud whether any of them
// was meant: section 14(e) and Rule 14e-8 forbid announcing a tender offer without intending to complete it.
export const walkouts = (S, eid) => (peek(S, 'walk')[root(S, eid)] || []).filter((w) => S.day - w.d < RULES.memory);
export const credence = (S, eid) => walkouts(S, eid).reduce((c, w) => c * (1 - .5 * (1 - (S.day - w.d) / RULES.memory)), 1); // 1 = taken at its word
const cashedIn = (S, d) => { const s = groupStake(S, d.root, S.cos[d.tgt]); return !!d.own0 && s < d.own0.s - 5e-4 && s * S.cos[d.tgt].shares < d.own0.q * .999; }; // sold into the price of its own offer. Dilution and splits are not sales
function excuse(S, d) { // why nobody would blame the bidder for leaving now, or null
  const co = S.cos[d.tgt], R = rival(S, d); if (cashedIn(S, d)) return null; if (R && R.v > offerVal(S, d)) return `${nameOf(S, R.d.by)} is offering more`;
  if (co.status === 'ch11') return `${co.name} is in court`; if (d.free || mac(S, d)) return 'the business being bought has changed'; if (['second', 'remedy', 'litigating'].includes(d.hsr?.status)) return 'the agencies are in the way';
  if ((d.defs || []).some((h) => ['pill', 'crown', 'buyback', 'pacman'].includes(h))) return 'the board put up new defences'; if (d.ext > 0) return 'the shares were counted and did not come'; return d.stage === 'talks' ? 'the board took another agreement' : null;
}
export function previewDrop(S, id) { // {ok, fee, free, excuse, cred0, cred1, past, heat, msg, warnings}: what leaving costs. The fee is what is claimed; an empty account pays less
  const d = S.deals.find((x) => x.id === id); if (!d) return { ok: false, msg: 'That offer is no longer on the table.', warnings: [] }; const co = S.cos[d.tgt], proxy = d.kind === 'proxy', free = proxy || !d.signed || !!d.free || mac(S, d) || co.status === 'ch11' || root(S, co.id) === d.root, fee = free ? 0 : exitFee(S, d);
  const why = proxy || !d.announced ? 'nobody was told' : excuse(S, d), past = walkouts(S, d.root).length, c0 = credence(S, d.root), c1 = why ? c0 : c0 * .5, sold = !why && cashedIn(S, d), heat = why ? 0 : Math.min(20, (past > 0 ? 3 * (past + 1) : 0) + (sold ? 6 : 0)), W = [];
  if (!why) W.push(`${sold ? `You have sold ${co.name} shares into the price of your own offer, which is the sort of thing the anti-manipulation rules were written about.` : 'Nobody topped you and nothing stopped you.'} The next offer from ${d.root === 'P' ? 'you' : nameOf(S, d.root)} will move the price about ${fpct(c1, 0)} as far as an ordinary one, and boards will want more before they believe it. It wears off over two years.`); if (past > 0 && !why) W.push(`This would be the ${['', 'first', 'second', 'third'][past + 1] || `${past + 1}th`} in two years. Announcing offers one does not mean to complete is manipulation, and the Commission can count.`);
  return { ok: true, fee, free, excuse: why, sold, cred0: c0, cred1: c1, past, heat, warnings: W, msg: fee > 0 ? `Breaking the agreement costs about ${money(fee)}.` : W[0] || 'Nothing is owed. What you spent on advice stays spent.' };
}
export const dealSpec = (S, id) => { // the terms of a live deal, ready to feed back into previewDeal with a change
  const d = S.deals.find((x) => x.id === id); if (!d) return null;
  return { kind: d.kind, by: d.by, tgt: d.tgt, px: d.px, ...(d.moe ? { moe: { ...d.moe } } : {}), mix: { cash: d.mixc }, pct: d.pct, hostile: d.hostile, debt: d.debt, min: d.min, keepSeparate: d.keep, mom: d.mom, revise: d.id };
};

// ---------- what the shares are worth, to whom ----------
export function standalone(S, co) { // where the stock would trade if the telephone had never rung
  const k = capital(S, co); return Math.max(.01, Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015) / co.shares * Math.exp(co.flow));
}
const specFlow = (S, co) => { const T = peek(S, 'stk')[co.id]; let b = 0; for (const r in T) if (T[r].bump) b += T[r].bump * Math.exp(-(S.day - T[r].filed) / 55); return b; };
export const unaffected = (S, co) => (co.deal || co.status === 'private' ? standalone(S, co) : co.px) * Math.exp(-specFlow(S, co)); // strips out takeover speculation
const pressed = (S, co, r) => (r === 'P' ? Math.max(0, -lean(S, co)) : 0), before = (S, co, r) => unaffected(S, co) * Math.exp(pressed(S, co, r)); // and what the bidder's own selling took off the price: an offer is measured from where the shares stood before he sold them down
export function fairPx(S, co, truth = true) { // the insiders' view: true run-rate, and only half of the market's mood. truth = false: what an outsider's bankers would say
  const k = capital(S, co), EV = fundEV(S, co, truth) * Math.exp(.5 * assetBeta(co) * S.mac.mkt), V = Math.max(EV + co.cash + unbooked(S, co, truth) + k.inv - co.otherL, .02 * EV);
  return Math.max(equityValue(V, k.D, k.vol), V * .0015) / co.shares;
}
const hi52 = (S, co, d) => { const old = d.announced, n = co.pd.length - (old ? S.day - d.d0 : 0); let h = old ? d.p0 : co.px; for (let i = 0; i < n; i++) if (co.pd[i] > h) h = co.pd[i]; return h; }; // the high before this offer: a price it made itself is no yardstick
export const rivalOf = (S, d) => rival(S, d), calledBy = (S, d) => sum(calls(S, d, false).rows, (r) => (r.cost > 0 ? Math.max(0, r.cost - r.face) + .02 * r.cost : 0)); // what replacing the debt that is called costs
const rival = (S, d) => { let b = null, bv = 0; for (const x of S.deals) if (x !== d && x.id !== d.id && x.tgt === d.tgt && x.root !== d.root && x.announced && x.kind !== 'proxy') { const v = offerVal(S, x); if (v > bv) { bv = v; b = x; } } return b && { d: b, v: bv }; };

// ---------- drafting ----------
// Turns a request into a complete set of terms, or a reason it cannot be made. Changes nothing.
const KINDS = ['tender', 'merger', 'lbo', 'proxy'];
function draft(S, spec) {
  const no = (why) => ({ ok: false, why }), done = !!spec?.agreed; // agreed: the seller has said yes already (room.js), so nobody is asked
  if (!spec || typeof spec !== 'object') return no('There is no such transaction.');
  const kind = spec.kind, by = spec.by ?? spec.as ?? 'P', co = S.cos[spec.tgt ?? spec.co], e = ent(S, by);
  if (!KINDS.includes(kind)) return no('There is no such transaction.');
  if (!e || !co) return no('One of the parties does not exist.');
  const r = root(S, by), A = isCo(S, by) ? S.cos[by] : null;
  if (['credit', 'block'].includes(e.kind)) return no(`${e.name} does not buy companies.`);
  if (co.status === 'dead') return no(`${co.name} no longer exists.`);
  if (co.status === 'ch11') return no(`${co.name} is in chapter 11. Bids go through the court.`);
  if (co.pv && !done && r === 'P' && co.ctrl !== r && !(S.ents[co.ctrl]?.kind === 'raider' || S.cos[co.ctrl])) return no(`${co.name} is private. It is bought from its owner, on its own page, when it is for sale or when he can be talked into it.`);
  // A seller who kept part of it has an agreement with him: his part may not be bought from under him for less than it is worth, nor in the first three years for less than it was reckoned at when he left it in.
  const kept = co.pv && !done && r === 'P' && co.ctrl === r && kind !== 'proxy' ? (co.holders.FAM || 0) + (co.holders.SPN || 0) : 0, least = kept > co.shares * 1e-6 ? Math.max(co.px, S.day - (co.pv.paid?.d ?? -1e9) < 3 * DAYS_YR ? co.pv.paid.sh || 0 : 0) : 0, said = num(spec.px) ? spec.px : num(spec.premium) ? co.px * (1 + spec.premium) : 0;
  if (said > 0 && said < least * (1 - 1e-6)) return no(`${(co.pv.who[1]?.n || 'the old owner').replace(/^./, (x) => x.toUpperCase())} kept ${fpct(kept / co.shares, 0)} of it, with an agreement: you may not buy that part for less than ${fpx(Math.ceil(least * 100) / 100)} a share.`);
  if (A && ['dead', 'ch11'].includes(A.status)) return no(`${A.name} is in no condition to buy anything.`);
  if (by === co.id) return no(`${co.name} cannot take itself over, though boards have tried.`);
  if (r === co.id || (A && pos(S, co.id, A.id) > A.shares * .5)) return no(`${A.name} cannot buy its own parent.`);
  const own = pos(S, by, co.id), grp = groupStake(S, r, co), sour = standstill(S, by, co.id), boss = co.ctrl && co.ctrl !== r && groupStake(S, co.ctrl, co) > .5 ? co.ctrl : null;
  if (sour) return no(`A standstill bars ${nameOf(S, r)} from ${co.name} for another ${sour - S.day} trading days. It was well paid for.`);
  const pact = kind !== 'proxy' && pactOn(S, r, co); if (pact && pact.id !== spec.revise) return no(`${S.cos[pact.by].name} and ${S.cos[pact.tgt].name} have signed to merge. Until that closes you cannot bid for either of them.`);
  if (LMT.lmtActive?.(S, co.id) && !spec.revise) return no(`${co.name} is in the middle of a debt exchange. Nobody can say who its creditors will be next week.`);
  if (co.shares - own < co.shares * 1e-6) return no(`There is nothing left of ${co.name} to buy.`);
  const mine = S.deals.find((x) => x.tgt === co.id && x.root === r && x.id !== spec.revise && (x.kind === 'proxy') === (kind === 'proxy') && !LIVE_PRIVATE.includes(x.stage));
  if (mine) return no(kind === 'proxy' ? 'You are already fighting that election.' : `There is already an offer for ${co.name} in your name. Raise it or drop it.`);
  const d = { kind, by, root: r, tgt: co.id, d0: S.day, exp: null, px: 0, cash: 0, stock: null, mixc: 1, pct: 1, min: .501, hostile: false, keep: !!spec.keepSeparate, mom: !!spec.mom, debt: null, board: 'pending', hsr: null, anti: null, stage: 'board', odds: 0, announced: false, signed: null, hold: {}, log: [], p0: before(S, co, r) };
  if (done) Object.assign(d, { agreed: 1, roll: spec.roll || 0, note: spec.note || 0, ins: spec.ins || 0, sell: spec.sell || null, terms: spec.terms || null }); // roll, note, ins: $m of the price the seller leaves in as shares, or lends, and the premium for insuring what he has said
  if (kind === 'proxy') {
    if (LEGAL.isBarred?.(S, r)) return no(`The Commission has barred ${r === 'P' ? 'you' : nameOf(S, r)} from boards for now. Winning one would be awkward.`);
    if (co.status !== 'public') return no(`${co.name} is private. There is no meeting to disrupt.`);
    if (co.ctrl === r) return no(`${nameOf(S, r)} already runs ${co.name}.`);
    if (boss) return no(`${nameOf(S, boss)} holds a majority of ${co.name}. That election is over.`);
    if (grp < RULES.proxyStake) return no(`You hold ${fpct(grp)} of ${co.name}. Nobody follows a slate with less than ${fpct(RULES.proxyStake, 0)} behind it.`);
    const st = peek(S, 'seats')[co.id], opens = st?.root === r ? st.next - RULES.notice : 0; if (S.day < opens) return no(`A staggered board stands for election one class a year. The next annual meeting is ${st.next - S.day} trading days away, and nominations open in ${opens - S.day}.`);
    return { ok: true, d: { ...d, hostile: true, stage: 'vote', pct: 0, min: 0 } };
  }
  if (spec.moe) { const x = equals(S, spec, d, A, co); return x.why ? no(x.why) : x; }
  if (co.status === 'private' && kind === 'tender') return no(`${co.name} is private. Write to its owner instead.`);
  if (kind === 'tender' && boss) return no(`${nameOf(S, boss)} owns ${fpct(groupStake(S, boss, co), 0)} of ${co.name}. Propose a merger; there is only one shareholder to persuade.`);
  let px = num(spec.px) ? spec.px : num(spec.premium) ? d.p0 * (1 + spec.premium) : NaN; px = sig(px, 6);
  if (!(px > 0)) return no('That is not a price.');
  if (!done && px > Math.max(co.px, d.p0) * 20) return no('Nobody pays twenty times the market. Not even on purpose.');
  if (spec.mix != null && !num(spec.mix.cash ?? 1)) return no('The mix of cash and stock is not a number.');
  d.mixc = clamp(spec.mix?.cash ?? 1, 0, 1); if (d.mixc > .995) d.mixc = 1;
  if (d.mixc < 1 && !A) return no('Only companies can pay in shares. You are a person, and so far there is one of you.');
  if (d.mixc < 1 && A.status !== 'public') return no(`${A.name} is not listed. Its paper is wallpaper to other people's shareholders.`);
  if (kind === 'lbo' && A) return no('A buyout is an individual pursuit. A company should propose a merger.');
  if (kind === 'tender') {
    let p = num(spec.pct) ? spec.pct : 1; if (p > 1) p /= 100; if (!(p > .5 && p <= 1)) return no('A tender offer must be for a majority or for everything.');
    d.pct = p >= .9 ? 1 : Math.max(p, .51); if (d.pct < 1 && d.mixc < 1) return no('A partial offer is made in cash.');
    if (grp >= d.pct && d.pct < 1) return no(`You already own ${fpct(grp)} of ${co.name}.`);
    d.hostile = spec.hostile ?? co.ctrl !== r; d.stage = 'open'; d.exp = S.day + RULES.tenderDays;
  }
  if (spec.min != null && !num(spec.min)) return no('The minimum condition is not a number.');
  let mn = spec.min ?? .501; if (mn > 1) mn /= 100; d.min = clamp(mn, .501, d.pct < 1 ? d.pct : .95);
  if (spec.debt != null && (!num(spec.debt) || spec.debt < 0)) return no('That is not an amount of debt.');
  d.debt = spec.debt ?? null; d.px = px; d.cash = px * d.mixc;
  if (d.mixc < 1) d.stock = { co: by, ratio: px * (1 - d.mixc) / (co.ctrl === r ? Math.max(A.px, fairIn(S, r, A, A.id, r).px) : A.px) }; // new shares for its own controller are not sold at what recent selling has made of them
  if (r === 'P' && d.stock) d.gv = 1;
  if (co.ctrl === r) d.board = 'own';
  d.fv = kinPx(S, d); d.freeze = grp > .5; // a controller buying out the minority: no auction, and a duty of entire fairness
  d.short = d.freeze && own >= co.shares * RULES.shortForm;
  return { ok: true, d };
}
// The terms of a merger of equals: a ratio, a table, a chief executive and a name, and no cash. The company that issues the shares is his, whichever of the two is the larger.
function equals(S, spec, d, A, co) {
  const no = (why) => ({ ok: false, why }), M = spec.moe; if (d.kind !== 'merger' || !A) return no('A merger is between two companies. You are a person, and so far there is one of you.'); if (d.root !== 'P') return no('Their board writes its own letters.');
  const bar = EQ.unable(S, A) || EQ.barred(S, A, co)?.why; if (bar && !(spec.revise && /already signed|already bidding/.test(bar))) return no(bar);
  const ratio = num(spec.ratio) ? spec.ratio : num(spec.px) ? spec.px / A.px : NaN; if (!(ratio > 0)) return no('That is not an exchange ratio.'); const seats = Math.round(M.seats ?? EQ.TABLE / 2); if (!(seats >= 2 && seats <= EQ.TABLE - 2)) return no(`Each side gets at least two of the ${EQ.TABLE} seats. Otherwise it is a purchase.`);
  const Q = co.shares - pos(S, A.id, co.id), o = Q * ratio / (A.shares + Q * ratio); if (!spec.loose && (o < .04 || o > .96)) return no(`${o < .5 ? 'Their' : 'Your'} holders would own ${fpct(o < .5 ? o : 1 - o, 0)} of the result. That is not a merger, whatever it is called.${o < .5 ? ` ${A.name} can buy it.` : ''}`);
  Object.assign(d, { mixc: 0, cash: 0, px: sig(ratio * A.px, 6), stock: { co: A.id, ratio: sig(ratio, 6) }, moe: { seats, boss: M.boss === 'theirs' ? 'theirs' : 'ours', name: ['ours', 'theirs'].includes(M.name) ? M.name : 'both' }, gv: 1, keep: false, mom: false, debt: spec.debt ?? null, fv: null, freeze: false, short: false }); return { ok: true, d };
}
export const draftOf = (S, spec) => draft(S, spec);
export const outcome = (S, d) => { const P = finPlan(S, d), N = P.ok ? dayAfter(S, d, P) : null; return { P, p1: N?.p1 ?? null, acc: accretion(S, d, P), vs: votePlan(S, d, P, N) }; }; // what a deal in shares would come to: the plan, a share of the issuer after it, and its earnings. The preview's own arithmetic
const asDeal = (S, x) => (x && x.log && x.tgt ? { ok: true, d: x } : draft(S, x));

// ---------- antitrust ----------
// Revenue shares by ultimate owner. The untracked rest of the industry is many small firms, and only
// the part of it an agency would call the same market counts.
export function marketShares(S, ind) {
  const m = {}; let tot = IND[ind].tam * FRINGE;
  for (const id of S.order) { const co = S.cos[id]; if (co.status === 'dead') continue; for (const s of co.segs) if (s.ind === ind) { const r = root(S, id); m[r] = (m[r] || 0) + s.rev; tot += s.rev; } }
  return { ind, total: tot, fringe: IND[ind].tam * FRINGE / tot, rows: Object.keys(m).map((id) => ({ id, name: nameOf(S, id), rev: m[id], share: m[id] / tot })).sort((a, b) => b.share - a.share) };
}
const hhiOf = (M) => (sum(M.rows, (x) => x.share ** 2) + M.fringe ** 2 / FIRMS_N) * 1e4;
export const hhi = (S, ind) => (IND[ind] ? hhiOf(marketShares(S, ind)) : 0);
export function antitrustRisk(S, acquirerId, targetId) {
  const B = S.cos[targetId], r = root(S, acquirerId), clean = { ind: B?.ind || null, name: IND[B?.ind]?.name || '', hhi0: 0, hhi1: 0, delta: 0, share: 0, tshare: 0, level: 'none', second: .01, remedy: 0, block: 0 };
  if (!B || !ent(S, acquirerId) || root(S, targetId) === r) return clean; // already under one roof
  let worst = null; const L = r === 'P' ? LEGAL.lobbyShield?.(S, 'anti') ?? 1 : 1, heat = r === 'P' ? clamp((S.ents.P.heat || 0) / 100, 0, 1) * .15 : 0;
  for (const ind of new Set(B.segs.map((s) => s.ind))) {
    const M = marketShares(S, ind), b = sum(B.segs, (s) => (s.ind === ind ? s.rev : 0)) / M.total, a = M.rows.find((x) => x.id === r)?.share || 0, h0 = hhiOf(M), dl = 2 * a * b * 1e4, h1 = h0 + dl, sh = a + b;
    const presumed = dl > RULES.dHhi && (h1 > RULES.hhi || sh > RULES.share), level = presumed ? 'high' : dl > RULES.dHhi || (sh > .25 && dl > 25) ? 'review' : dl > 1 ? 'low' : 'none';
    const x = { ind, name: IND[ind].name, hhi0: h0, hhi1: h1, delta: dl, share: sh, tshare: b, level };
    if (!worst || dl > worst.delta) worst = x;
  }
  const w = worst || clean, hi = w.level === 'high';
  w.second = clamp({ none: .01, low: .05, review: .45, high: .97 }[w.level] + heat, 0, .99) * (hi ? 1 : L);
  w.block = (hi ? clamp(.22 + (w.delta - 100) / 1500 + Math.max(0, w.share - .3) * .8, .2, .85) : w.level === 'review' ? .07 : 0) * L;
  w.remedy = Math.min(1 - w.block, hi ? .5 : w.level === 'review' ? .4 : .2);
  return w;
}
const reviewRisk = (d) => (!d.hsr || d.hsr.status === 'cleared' || d.hsr.status === 'exempt' ? 0 : d.hsr.status === 'waiting' ? d.anti.second * d.anti.block : d.hsr.status === 'second' ? d.anti.block : d.hsr.status === 'litigating' ? .6 : 0);
const filingFee = (x) => (x < RULES.hsrSize ? 0 : x < 189.6 ? .035 : x < 586.9 ? .11 : x < 1174 ? .275 : x < 2347 ? .44 : x < 5869 ? .875 : 2.46); // the 2026 schedule

// ---------- the board ----------
// Who has to be persuaded, how likely they are to say yes, and the price at which they probably would.
// The odds are what anybody outside could work out. The directors know the accounts, and it is they who answer: truth is for the day they do, and for a company the player runs.
export function boardView(S, x, truth = null) {
  if (truth == null) S = street(S, x?.tgt, x?.by); const q = asDeal(S, x); if (!q.ok) return { who: null, odds: 0, ask: null, stance: 'n/a', parts: [], why: q.why };
  const d = q.d, co = S.cos[d.tgt], v0 = offerVal(S, d), boss = co.ctrl;
  if (boss === d.root) return { who: boss, name: nameOf(S, boss), odds: 1, ask: 0, stance: 'own', parts: [], why: 'The bidder already controls the board.' }; if (d.moe) return EQ.equalsView(S, d, truth ?? false); const km = EQ.marked(S, d);
  const ref = d.announced ? d.p0 * clamp(standalone(S, co) / (d.sa0 || d.p0), .8, 1.25) : d.p0, fair = fairPx(S, co, truth ?? co.ctrl === 'P'), P = [], add = (k, label, v) => { if (Math.abs(v) > .02) P.push({ k, label, v }); return v; };
  let base, need, slope = 10, wv = 6;
  if (boss && S.ents[boss]?.kind === 'raider') { const e = S.ents[boss]; need = .10 + .25 * e.pat; base = add('owner', `${e.short || e.name} is in no hurry`, -.4 * e.pat) + add('mood', 'Personal feelings', d.root === 'P' ? (e.mood || 0) : 0); }
  else if (boss === 'SPN') { need = .13; base = add('owner', 'A sponsor is always a seller', .6); }
  else if (boss === 'FAM') { need = .42; base = add('owner', 'The name is on the building', -.6); }
  else {
    const c = co.ceo, stake = groupStake(S, d.root, co), fam = groupStake(S, 'FAM', co), rep = d.root === 'P' ? (S.ents.P.rep ?? 50) : S.ents[d.root] ? 50 - 25 * ((S.ents[d.root].ruth ?? .5) - .5) : 62;
    need = .24; base = add('loyal', `${c.name} ${c.loyal > .6 ? 'likes the job' : c.loyal < .4 ? 'would take a cheque' : 'could go either way'}`, (.5 - c.loyal) * 1.5)
      + add('chute', 'Golden parachutes soften the landing', .4 * Math.min(2, co.def.chute)) + add('stag', 'A staggered board can afford to wait', co.def.stag ? -.35 : 0)
      + add('fam', 'The founding family has views', -2.2 * fam) + add('stake', `The bidder already holds ${fpct(stake)}`, 3 * clamp(stake - .08, 0, .35)) + add('rep', 'The bidder\'s reputation', (rep - 50) / 100 * .9);
  }
  base += add('hostile', 'Nobody was asked first', d.hostile ? -1.3 : 0) + add('cred', 'This bidder has walked away before', -1.8 * (1 - credence(S, d.root))) + add('sour', 'There is history between them', -.5 * Math.min(2, peek(S, 'sour')[`${d.root}:${co.id}`] || 0)) + add('paper', 'Paid partly in paper', -.35 * (1 - d.mixc))
    + add('stress', 'The alternatives are worse', 1.8 * clamp((co.h - .03) / .1, 0, 1)) + add('press', 'Shareholders have made themselves clear', d.press || 0) + add('met', 'They named this number themselves', d.ask && v0 >= d.ask * .999 && d.named ? 1.6 : 0);
  const R = rival(S, d), score = (sv, v = sv * km) => slope * (Math.log(v / ref) - need) + wv * clamp(Math.log(v / (fair * CTRL)), -.6, .6) + base - (R && v < R.v * (R.d.signed ? BETTER : 1.005) ? 8 : 0);
  if (km < 1) add('books', `Their accountants would mark your shares down by ${fpct(1 - EQ.diligence(S, S.cos[d.by]).k, 0)}`, score(v0) - score(v0 / km)); add('prem', `Premium of ${fpct(v0 / ref - 1, 0)}`, slope * (Math.log(v0 / ref) - need)); add('value', v0 >= fair * CTRL ? 'More than the board thinks control is worth' : 'Less than the board thinks control is worth', wv * clamp(Math.log(v0 / (fair * CTRL)), -.6, .6));
  if (R) add('rival', `${nameOf(S, R.d.by)} is offering ${fpx(R.v)}`, v0 < R.v * 1.005 ? -8 : 0);
  let lo = Math.log(ref * .5), hi = Math.log(ref * 8); for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (score(Math.exp(m)) < .5) lo = m; else hi = m; }
  const s = score(v0), odds = clamp(lgt(s), .005, .985);
  return { who: boss || 'board', name: boss ? nameOf(S, boss) : `The board of ${co.name}`, odds: boss === 'P' ? null : odds, ask: sig(Math.exp(hi), 4), fair, ref, stance: boss === 'P' ? 'yours' : odds > .7 ? 'receptive' : odds > .4 ? 'undecided' : odds > .15 ? 'cool' : 'hostile', parts: P.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)) };
}

// ---------- the holders ----------
// Splits the register into blocs. x is the bloc's log-odds of taking the bid, cap the most of it that
// will ever answer the post.
function blocs(S, d, mode) {
  const co = S.cos[d.tgt], v = offerVal(S, d), sa = standalone(S, co), fair = fairPx(S, co, co.ctrl === 'P'), prem = Math.log(v / sa), vf = clamp(Math.log(v / fair), -.6, .6), hi = clamp(Math.log(v / hi52(S, co, d)), -.5, .15), vote = mode === 'vote', R = rival(S, d), out = [], by = {};
  for (const k in co.holders) { const r = root(S, k); if (r !== co.id) by[r] = (by[r] || 0) + co.holders[k]; } // a subsidiary may not vote its parent's shares
  if (d.moe) return equalBlocs(S, d, by, R); const beaten = R && R.v > v * 1.005 ? -5 : 0, rec = { for: 1, own: vote ? .5 : .2, against: -.8, pending: -.15 }[d.board] * (vote ? .9 : .6);
  const put = (id, name, sh, x, cap, why) => { if (sh > 1e-9) out.push({ id, name, sh, x: x + beaten, cap, note: why }); };
  for (const r in by) {
    const sh = by[r], e = S.ents[r];
    if (r === d.root) { out.push({ id: r, name: `${nameOf(S, r)} (bidder)`, sh, own: true, x: 9, cap: 1, note: 'Already in hand' }); continue; }
    if (r === co.ctrl && r !== 'P' && d.board !== 'pending') { out.push({ id: r, name: nameOf(S, r), sh, x: 0, cap: 1, fix: d.board === 'for' ? 1 : .01, note: d.board === 'for' ? 'Has signed' : 'Has already said no' }); continue; }
    if (r === 'P') { const h = d.hold?.P; out.push({ id: 'P', name: 'You', sh, x: 0, cap: 1, fix: h ?? 0, note: h == null ? 'Undecided' : h ? (vote ? 'Voting for' : 'Tendering') : (vote ? 'Voting against' : 'Holding out') }); continue; }
    if (R && R.d.root === r) { out.push({ id: r, name: nameOf(S, r), sh, x: 0, cap: 1, fix: .01, note: 'Has an offer of its own' }); continue; }
    if (e?.kind === 'raider') {
      const c = AI.consider?.(S, r, { kind: 'tender', co: co.id, px: v, deal: d.id }), res = c?.px > 0 ? c.px : Math.max(fair, sa * (1.05 + .3 * e.pat));
      put(r, e.name, sh, 14 * Math.log(v / res) + .3, .99, v >= res ? 'The price will do' : `Wants about ${fpx(res)}`); continue;
    }
    if (r === 'FAM') { put(r, e.name, sh, 8 * (prem - .42) + 3 * vf + { for: 1.8, own: .5, against: -1.5, pending: -.4 }[d.board], .97, d.board === 'for' ? 'Goes with the board' : 'Would rather not'); continue; }
    if (r === 'SPN') { put(r, e.name, sh, 7 * (prem - .12) + 5 * vf + .8, .99, 'A professional seller'); continue; }
    if (e?.kind === 'credit') { put(r, e.name, sh, 6 * (prem - .05) + 3 * vf + 1, .98, 'Never wanted equity'); continue; }
    put(r, nameOf(S, r), sh, 6 * Math.log(v / fair) + .6, .98, v >= fair ? 'Will take the money' : 'Thinks it is worth more');
  }
  const pub = Math.max(0, co.shares - heldLong(co)), days = d.age ?? (mode === 'tender' && d.root === 'P' ? Math.max(RULES.tenderDays, d.exp - d.d0) : d.announced ? Math.max(15, S.day - d.d0) : 15), arb = Math.min(.32, .04 + days * .009), rest = 1 - arb, sm = co.small;
  // Proxy adviser: recommends a merger that pays a real premium and is not an obvious steal.
  const adv = vote ? (v / sa > 1.12 && v > fair * .88 ? .4 : -.5) : 0, x0 = 9 * (prem - (vote ? .06 : .20)) + 3.5 * vf + .8 * hi + rec + adv + (d.pct < 1 ? .35 : 0); // a two-tier bid frightens holders into the front end
  put('IDX', 'Index funds', pub * rest * (sm ? .10 : .32), x0 - (vote ? -.3 : .3), vote ? .97 : .95, vote ? 'Vote with the adviser' : 'Tender on the last day');
  put('ACT', 'Active managers', pub * rest * (sm ? .42 : .45), x0, vote ? .95 : .97, v >= fair ? 'Think the price is full' : 'Think it is worth more');
  put('RTL', 'Private investors', pub * rest * (sm ? .48 : .23), x0 - (vote ? -.2 : .8), vote ? .5 : .82, 'Some have not opened the envelope');
  put('ARB', 'Arbitrageurs', pub * arb, x0 + 2.4, .99, 'Bought it to sell it to you');
  return out;
}
// In a merger of equals nobody is paid: the holders of both sides ask what a share of theirs is worth in the result against without it (d.vs, votePlan), and the two sides are asked the same thing. x > 0 means for.
const partOf = (S, d) => { const A = S.cos[d.by], B = S.cos[d.tgt], Q = Math.max(0, B.shares - pos(S, A.id, B.id)) * d.stock.ratio; return Q / (A.shares + Q); }; // the part of the result that goes to the other side
const VOTE = 12, since = (S, d) => Math.log(standalone(S, S.cos[d.tgt]) / d.vs.b0) - Math.log(standalone(S, S.cos[d.by]) / d.vs.a0); // since the terms were struck, theirs has risen by this much more than his
const vsOf = (S, d) => (d.vs ||= votePlan(S, d, finPlan(S, d))), gainB = (S, d) => vsOf(S, d).gB - (1 - d.vs.w) * since(S, d), gainA = (S, d) => vsOf(S, d).g + d.vs.w * since(S, d);
const strays = (S, d, part) => Math.sqrt(1 + (VOTE * part * Math.hypot(wander(S, S.cos[d.tgt]), wander(S, S.cos[d.by])) * .8 * Math.sqrt(wait(S, d)) / SD) ** 2); // and by how much that may change before the count
function equalBlocs(S, d, by, R) {
  const co = S.cos[d.tgt], g = gainB(S, d), run = EQ.afterwards(S, d), free = run.runs1 === 'votes' && offerVal(S, d) / (d.p0 || co.px) < 1.12 ? -1 : 0, beaten = R && R.v > offerVal(S, d) * 1.005 ? -5 : 0, rec = { for: .9, pending: -.1, against: -1.2 }[d.board] ?? 0, x0 = 1.6 + VOTE * g + rec + (g > -.05 ? .6 : -1) + free, out = [], put = (id, name, sh, x, cap, note, fix) => { if (sh > 1e-9) out.push({ id, name, sh, x: x + beaten, cap, note, ...(fix != null ? { fix } : {}) }); };
  for (const r in by) { const e = S.ents[r]; if (r === d.root) out.push({ id: r, name: `${nameOf(S, r)} (your side)`, sh: by[r], own: true, x: 9, cap: 1, note: 'Already in hand' }); else if (r === co.ctrl && d.board !== 'pending') put(r, nameOf(S, r), by[r], 0, 1, d.board === 'for' ? 'Has signed' : 'Has already said no', d.board === 'for' ? 1 : .01); else if (R && R.d.root === r) put(r, nameOf(S, r), by[r], 0, 1, 'Has an offer of its own', .01); else put(r, e?.name || nameOf(S, r), by[r], (r === 'FAM' ? .8 : 1.1) + VOTE * g + rec + free, .98, r === 'FAM' ? 'Goes with the board, mostly' : g > 0 ? 'Would come out ahead' : 'Asks what is in it for him'); }
  const pub = Math.max(0, co.shares - heldLong(co)), sm = co.small, why = g > .01 ? 'Think the two are worth more together' : g < -.03 ? 'Think the two are worth less together' : 'See no great difference'; put('IDX', 'Index funds', pub * (sm ? .15 : .36), x0 + .3, .97, 'Vote with the adviser'); put('ACT', 'Active managers', pub * (sm ? .42 : .43), x0, .95, why); put('RTL', 'Private investors', pub * (sm ? .43 : .21), x0 + .1, .5, 'Some have not opened the envelope'); return out;
}
// The other meeting: the holders of the company that issues the shares, when it issues a fifth or more of what it has out. A rule of the exchanges, a majority of the votes cast, his group's own among them. More than half of those settles it. It is
// asked of the player's companies only, and of deals made since there has been such a rule here (d.gv).
export function ownVote(S, x) { // {needed, settled, odds, need, own, exp, groups, issued (new shares over old), gain}
  S = street(S, x?.tgt, x?.by); const none = { needed: false, settled: false, odds: 1, need: 0, own: 0, exp: 1, groups: [], issued: 0, gain: 0 }, q = asDeal(S, x); if (!q.ok || !q.d.gv || !q.d.stock) return none; const d = q.d, A = S.cos[d.by], B = S.cos[d.tgt], issued = Math.max(0, B.shares - pos(S, A.id, B.id)) * d.stock.ratio / A.shares, own = groupStake(S, d.root, A); if (issued < EQ.FIFTH) return { ...none, issued, own };
  const L = ownBlocs(S, d), sh = sum(L, (b) => b.all), g = L.map((b) => ({ id: b.id, name: b.name, stake: b.all / A.shares, p: says(b, 0), own: !!b.own, note: b.note })); if (own > .5 || d.countA != null) return { needed: true, settled: true, odds: 1, need: .5, own, exp: Math.max(ballot(L, 0), d.countA ?? 0), groups: g, issued, gain: d.vs?.g ?? 0, sh };
  return { needed: true, settled: false, odds: reach((z) => ballot(L, z), .5, strays(S, d, d.vs.w)), need: .5, own, exp: ballot(L, 0), groups: g, issued, gain: gainA(S, d) };
}
function ownBlocs(S, d) {
  const A = S.cos[d.by], g = gainA(S, d), rep = ((S.ents.P.rep ?? 50) - 50) / 100, x0 = 1.9 + VOTE * g + (g > -.06 ? .7 : -1) + .6 * rep, by = {}, out = [], put = (id, name, sh, x, turn, note, own) => { if (sh > 1e-9) out.push({ id, name, sh: sh * turn, all: sh, x, cap: 1, note, ...(own ? { own: true } : {}) }); }; for (const k in A.holders) { const r = root(S, k); if (r !== A.id) by[r] = (by[r] || 0) + A.holders[k]; }
  for (const r in by) { const e = S.ents[r]; if (r === d.root) put(r, `${nameOf(S, r)} (your side)`, by[r], 9, 1, 'Votes for the letter', true); else put(r, e?.name || nameOf(S, r), by[r], (e?.kind === 'raider' ? 1 + 1.2 * (e.mood || 0) : 1.4) + VOTE * g, .95, g < -.03 ? 'Pays for it and knows it' : 'Votes its interest'); }
  const pub = Math.max(0, A.shares - heldLong(A)), sm = A.small, why = g < -.06 ? `${FIRMS.proxy[0]} says it costs too much` : `${FIRMS.proxy[0]} recommends it`; put('IDX', 'Index funds', pub * (sm ? .15 : .38), x0 + .2, .97, why); put('ACT', 'Active managers', pub * (sm ? .42 : .41), x0, .92, g < -.03 ? `A share would lose about ${fpct(1 - Math.exp(g), 0)}` : g > .01 ? `A share would gain about ${fpct(Math.exp(g) - 1, 0)}` : 'Little in it either way'); put('RTL', 'Private investors', pub * (sm ? .43 : .21), x0 - .3, .3, 'Return the card with the nicer envelope'); return out;
}
const votePlan = (S, d, P, N) => { S = street(S, d.tgt, d.by); const A = S.cos[d.by], B = S.cos[d.tgt], p1 = (N === undefined ? dayAfter(S, d, P) : N)?.p1 ?? A.px, ref = d.announced ? standalone(S, B) : d.moe ? unaffected(S, B) : d.p0; return { g: sig(Math.log(p1 / A.px), 5), gB: sig(Math.log((d.cash + d.stock.ratio * p1) / ref), 5), a0: standalone(S, A), b0: standalone(S, B), w: partOf(S, d) }; };
const says = (b, z) => (b.own ? 1 : b.fix != null ? b.fix : b.cap * lgt(b.x + z * SD));
const tally = (L, z) => sum(L, (b) => b.sh * says(b, z));
// Until the count, the undisturbed price can drift away from (or past) the offer, and the bankers' value goes four fifths of
// the way with it, which moves everyone by about PULL log-odds per unit of log price. The shock is stretched to cover it. A price
// under what bankers call fair is also on its way up, slowly, except while the economy shrinks. Both measured over 35,000 stretches of 20 and 50 days (docs/BALANCE.md).
const PULL = 12, wander = (S, co) => { const k = capital(S, co); return 1.15 * k.vol * clamp(k.V / Math.max(standalone(S, co) * co.shares, k.V * .2), 1, 3.5) / Math.sqrt(DAYS_YR); }; // how far the price strays in a day, as a log
const uphill = (S, co) => (S.mac.gdp < 0 ? 0 : .03 + .8 * clamp(Math.log(fairPx(S, co, false) / standalone(S, co)), -.5, .7)) / DAYS_YR; // and which way it is expected to go
const wait = (S, d) => Math.max(0, (d.kind === 'proxy' ? d.vote ?? S.day + 52 : d.vote ?? (d.kind === 'tender' ? d.exp ?? S.day + 20 : S.day + 50)) - S.day);
const drift = (S, d) => Math.sqrt(1 + ((d.kind === 'proxy' ? 1.8 : PULL) * wander(S, S.cos[d.tgt]) * Math.sqrt(wait(S, d)) / SD) ** 2), climb = (S, d) => PULL * uphill(S, S.cos[d.tgt]) * wait(S, d) / SD;
function edge(f, need) { // the z at which f(z) reaches need, for f increasing in z
  if (f(9) < need) return Infinity; if (f(-9) >= need) return -Infinity; let lo = -9, hi = 9; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (f(m) < need) lo = m; else hi = m; }
  return hi;
}
const reach = (f, need, w, m = 0) => clamp(1 - ncdf((edge(f, need) + m) / w), .001, .999); // P(f(z) >= need), z normal with mean -m and standard deviation w
const rows = (L, sh) => L.map((b) => ({ id: b.id, name: b.name, stake: b.sh / sh, p: says(b, 0), own: !!b.own, note: b.note }));
export function tenderOdds(S, x) { // {odds, need, own, exp, groups:[{id,name,stake,p,own,note}]}
  S = street(S, x?.tgt, x?.by); const q = asDeal(S, x); if (!q.ok) return { odds: 0, need: 0, own: 0, exp: 0, groups: [], why: q.why };
  const d = q.d, co = S.cos[d.tgt], L = blocs(S, d, 'tender'); return { odds: reach((z) => tally(L, z), d.min * co.shares, drift(S, d), climb(S, d)), need: d.min, own: groupStake(S, d.root, co), exp: tally(L, 0) / co.shares, groups: rows(L, co.shares) };
}
export function voteOdds(S, x) { // mergers need a majority of all shares outstanding; elections only of votes cast
  S = street(S, x?.tgt, x?.by); const q = asDeal(S, x); if (!q.ok) return { odds: 0, need: 0, own: 0, exp: 0, groups: [], why: q.why };
  const d = q.d, co = S.cos[d.tgt], own = groupStake(S, d.root, co);
  if (d.kind === 'proxy') { const L = electorate(S, d); return { odds: reach((z) => ballot(L, z), .5, drift(S, d)), need: .5, own, exp: ballot(L, 0), groups: rows(L, co.shares) }; }
  if (d.moe) vsOf(S, d); let L = blocs(S, d, 'vote'), base = co.shares; if (d.mom) { L = L.filter((b) => !b.own); base = co.shares * (1 - own); } // majority of the minority: the bidder's own shares sit out
  return { odds: reach((z) => tally(L, z), base * .5001, d.moe ? strays(S, d, 1 - d.vs.w) : drift(S, d), d.moe ? 0 : climb(S, d)), need: .5, own, exp: tally(L, 0) / base, groups: rows(L, co.shares), mom: d.mom };
}

// ---------- elections ----------
function electorate(S, d) { // x > 0 means voting for the dissidents
  const co = S.cos[d.tgt], fair = fairPx(S, co, co.ctrl === 'P'), own = groupStake(S, d.root, co), n = co.pw.length, k = Math.min(52, n - 1), h = S.hist.idx, by = {}, out = [];
  const tsr = k > 8 ? Math.log(co.px / co.pw[n - 1 - k]) - Math.log(S.idx / (h[Math.max(0, h.length - 1 - k)] || S.idx)) : 0, gap = clamp(Math.log(fair / standalone(S, co)), -.5, .7);
  const bid = S.deals.find((x) => x.tgt === co.id && x.root === d.root && x.kind !== 'proxy' && x.announced), prem = bid ? clamp(offerVal(S, bid) / standalone(S, co) - 1, 0, .6) : 0;
  const rep = d.root === 'P' ? ((S.ents.P.rep ?? 50) - 50) / 100 : 0, base = -.5 - 1.6 * clamp(tsr, -.8, .6) + 1.1 * gap - .55 * usual(co) + 2.4 * prem + 1.4 * clamp(own - .08, 0, .3) + .7 * rep, adviser = base > .1 ? .55 : -.5;
  for (const id in co.holders) { const r = root(S, id); if (r !== co.id) by[r] = (by[r] || 0) + co.holders[id]; }
  const put = (id, name, sh, x, turn, why, fix) => { if (sh > 1e-9) out.push({ id, name, sh: sh * turn, all: sh, x, cap: 1, note: why, ...(fix != null ? { fix } : {}), ...(id === d.root ? { own: true } : {}) }); };
  for (const r in by) {
    const e = S.ents[r];
    if (r === d.root) put(r, `${nameOf(S, r)} (dissident)`, by[r], 9, 1, 'Votes for itself');
    else if (r === 'P') { const v = d.hold?.P; put('P', 'You', by[r], 0, v == null ? 0 : 1, v == null ? 'Undecided' : v ? 'Voting for change' : 'Voting for the board', v ?? 0); }
    else if (r === co.ctrl || r === 'FAM') put(r, nameOf(S, r), by[r], -4, 1, 'Votes for the board, which it chose');
    else if (e?.kind === 'raider') put(r, e.name, by[r], base + .8 + (d.root === 'P' ? 1.5 * (e.mood || 0) : 0), 1, 'Votes for whichever outcome lifts the price');
    else put(r, nameOf(S, r), by[r], base + .2, .95, 'Votes its interest');
  }
  const pub = Math.max(0, co.shares - heldLong(co)), sm = co.small;
  put('IDX', 'Index funds', pub * (sm ? .15 : .40), base + adviser * 1.3, .97, `${FIRMS.proxy[0]} recommends ${adviser > 0 ? 'the dissidents' : 'the board'}`);
  put('ACT', 'Active managers', pub * (sm ? .42 : .40), base + adviser * .6, .92, tsr < -.1 ? `Down ${fpct(-tsr, 0)} against the market, and aware of it` : 'No great complaint');
  put('RTL', 'Private investors', pub * (sm ? .43 : .20), base - .6, .30, 'Return the card with the nicer envelope');
  return out;
}
const ballot = (L, z) => { const t = sum(L, (b) => b.sh); return t > 0 ? tally(L, z) / t : 0; };
const proxyCost = (co) => sig(clamp(co.px * co.shares * .004, .4, 45), 3);
export function previewProxy(S, x) { // {ok, why, cost, cashNow, cashClose, odds, votes, stag, seat, day, warnings, timeline}
  const q = asDeal(S, { ...x, kind: 'proxy' }); if (!q.ok) return { ok: false, why: q.why, msg: q.why };
  const d = q.d, co = S.cos[d.tgt], v = voteOdds(S, d), cost = proxyCost(co), seat = peek(S, 'seats')[co.id]?.root === d.root ? 1 : 0, day = Math.max(S.day + 52, seat ? peek(S, 'seats')[co.id].next : 0), W = [];
  if (co.def.stag) W.push(seat ? 'The board is staggered. You hold one class of directors; a second win gives you the majority.' : 'The board is staggered: one class stands each year, so control takes two wins at annual meetings a year apart.');
  if (v.own < .1) W.push(`Control of the board lasts only while your group holds at least ${fpct(RULES.proxyStake, 0)}.`);
  const can = purse(S, d.by) >= cost * .6; if (!can) W.push(`The solicitors want ${money(cost * .6)} in advance.`);
  return { ok: can, why: can ? null : 'Not enough money for postage.', kind: 'proxy', by: d.by, tgt: co.id, cost, cashNow: cost * .6, cashClose: cost * .4, odds: v.odds, votes: v, holders: v, stag: co.def.stag, seat, premium: 0, warnings: W, day,
    timeline: [{ day: S.day, label: 'Dissident proxy statement filed' }, { day: day - 27, label: `${FIRMS.proxy[0]} publishes its recommendation` }, { day, label: co.def.stag && !seat ? 'Annual meeting: one class of directors' : 'Annual meeting: control of the board' }] };
}

// ---------- money ----------
// What an entity could wire at closing. Companies have cash. People have margin accounts, and lenders
// will not finance a private company in one: `all` means the target ends up unlisted, at 100% margin.
export function purse(S, eid, co = null, all = false) {
  const e = ent(S, eid); if (!e) return 0; if (isCo(S, eid)) return Math.max(0, buyingPower(S, eid) - minCash(e) * .5);
  const a = account(S, eid); if (!co) return Math.max(0, a.excess);
  const q = Math.max(0, e.port.eq[co.id]?.q || 0), r = eqReq(S, co, all ? q : co.shares * .5);
  return Math.max(0, all ? a.excess - q * co.px * (1 - (co.status === 'private' ? 1 : eqReq(S, co, q))) : a.excess / Math.max(.5, r)) * .98;
}
// For lists of targets: could this purse plausibly bid for control? Half the shares at a premium come to about two
// thirds of the market value. Debt called by the change of control is counted in full, and only where that decides the
// matter are the lenders asked whether they would replace it. No odds, no boards: a few milliseconds for the whole market.
export function biddable(S, coId, eid = 'P') { // {ok, need, equity, debt, refi (true: only because lenders would step in)}
  const co = S.cos[coId]; if (!co || co.status !== 'public') return { ok: false, need: Infinity, equity: 0, debt: 0 };
  const equity = .66 * co.px * co.shares, debt = sum(changeOfControl(S, co, { by: eid, root: root(S, eid), pct: .51, debt: 0, cash: co.px * 1.3, stock: null }, true), (r) => r.cost), need = equity + debt;
  const bank = purse(S, eid, co) - (isCo(S, eid) ? 0 : .31 * co.px * co.shares); // a person's margin account also has to survive the premium falling out of the shares
  if (need <= bank || equity > bank) return { ok: need <= bank, need, equity, debt, refi: false };
  const P = finPlan(S, { kind: 'tender', by: eid, tgt: coId, premium: .3, pct: .51 }), ok = P.ok && P.gap <= 1e-6; return { ok, need: ok ? P.cheque : need, equity, debt, refi: ok };
}
// The cheapest listed company whose majority is simply for sale in the market today, impact and commission included.
export function cheapestMajority(S, eid = 'P') { // {co, name, q, cost, px, stake, ok (affordable now), short, loan (how much of it would be borrowed)} or null
  let best = null; const r = root(S, eid);
  for (const id of S.order) {
    const co = S.cos[id]; if (co.status !== 'public' || co.ctrl || co.deal || eid === id || standstill(S, eid, id) || LMT.lmtActive?.(S, id)) continue; const q = co.shares * .501 - groupStake(S, r, co) * co.shares; if (!(q > 0) || q > publicFloat(co) * .98 || q * co.px > (best?.cost ?? Infinity) || q > pillRoom(S, eid, co) || q > hsrRoom(S, eid, co)) continue;
    const Q = quoteEq(S, co, q, eid), cost = Q.notional + Q.fee; if (!best || cost < best.cost) best = { co: id, name: co.name, q, cost, px: Q.avg, stake: .501 };
  }
  if (best) { const bp = buyingPower(S, eid, S.cos[best.co]); best.ok = best.cost <= bp; best.short = Math.max(0, best.cost - bp); best.loan = isCo(S, eid) ? 0 : Math.max(0, best.cost - Math.max(0, ent(S, eid).cash)); } return best;
}
const advisory = (x) => Math.max(.05, x * clamp(.022 - .004 * Math.log10(Math.max(x, 1)), .003, .02)); // Lehman's formula, inflated
const chuteCost = (co, v) => (co.def.chute ? clamp(.006 * v * co.shares * co.def.chute, .2 * co.def.chute, 90) : 0);

// Existing debt in a change of control. Bonds have a put at 101 (investment-grade ones only if the deal
// also costs them their rating). Loans default and must be repaid, unless the documents are portable.
function changeOfControl(S, co, d, sep) {
  const out = []; if (co.ctrl === d.root) return out;
  const v = offerVal(S, d), A = S.cos[d.by], levered = !A && d.pct === 1 && d.debt !== 0;
  for (const D of debtsOf(S, co)) {
    if (D.docs?.port) { if (D.face > 0) out.push({ id: D.id, name: D.name, rank: D.rank, face: D.face, px: 0, cost: 0, how: 'ports' }); continue; }
    const row = (how, px, fee = 0) => out.push({ id: D.id, name: D.name, rank: D.rank, face: D.face, px, cost: D.face * px + fee, fee, how });
    if (D.kind === 'RCF') row(sep ? 'amend' : 'cancel', 1, sep ? D.commit * .005 : 0);
    else if (D.kind === 'CONV') row('convert', Math.max(1, D.conv ? v / D.conv.px : 1));
    else if (D.kind === 'TL' || D.kind === 'DIP') row('repay', 1 + callCost(S, D));
    else if (isIG(co.rat) && !levered && (!A || isIG(A.rat))) row('stays', 0);
    else if (levered || D.px < 1.01) row('put', 1.01); else row('stays', 0);
  }
  return out;
}
// Two companies of a size become one, and one side's holders end with less than half of it. That is the side whose lenders may ask for their money: for the others the company still belongs to the same people (which is how most indentures put it).
const flipped = (S, d) => { if (!d.moe) return false; const A = S.cos[d.by], B = S.cos[d.tgt], q = Math.max(0, B.shares - pos(S, A.id, B.id)) * d.stock.ratio; return q >= A.shares; };
const calls = (S, d, sep) => { const A = S.cos[d.by], B = S.cos[d.tgt]; return flipped(S, d) ? { flip: true, rows: changeOfControl(S, A, { by: B.id, root: null, pct: 1, debt: 0, cash: A.px, stock: null }, sep) } : { flip: false, rows: changeOfControl(S, B, d, sep) }; };
const interest = (S, co) => sum(debtsOf(S, co), (D) => D.face * effCpn(S, D));
export const SELLER = { name: 'Seller note', kind: 'NOTE', rank: RANK.SUB, fix: true, cpn: .07, claimX: 1, silo: null, guar: null }; // part of the price of a private company, lent back by whoever sold it, behind everybody else who lends
const LBL = { TL: 'Term loan', L2: 'Second-lien loan', UN: 'Senior notes' };
function lboStack(debt, e) { // first lien to about 3.75x, a sliver of second lien, the rest in notes
  if (debt < 1e-6) return [];
  if (debt < 60 || e <= 0) return [{ label: LBL.TL, kind: 'TL', rank: RANK.L1, amt: debt, T: 5, fix: false }];
  const l1 = Math.min(debt, Math.max(debt * .55, 3.75 * e)), rest = debt - l1; if (rest < debt * .08) return [{ label: LBL.TL, kind: 'TL', rank: RANK.L1, amt: debt, T: 7, fix: false }];
  const l2 = rest > .8 * e ? rest * .35 : 0, out = [{ label: LBL.TL, kind: 'TL', rank: RANK.L1, amt: l1, T: 7, fix: false }];
  if (l2) out.push({ label: LBL.L2, kind: 'TL', rank: RANK.L2, amt: l2, T: 8, fix: false }); out.push({ label: LBL.UN, kind: 'NOTE', rank: RANK.UN, amt: rest - l2, T: 8, fix: true }); return out;
}
function corpStack(debt, A) {
  if (debt < 1e-6) return []; if (isIG(A.rat) && debt > 40) return [{ label: LBL.UN, kind: 'NOTE', rank: RANK.UN, amt: debt, T: 8, fix: true }];
  if (debt < 60) return [{ label: LBL.TL, kind: 'TL', rank: RANK.L1, amt: debt, T: 6, fix: false }];
  return [{ label: LBL.TL, kind: 'TL', rank: RANK.L1, amt: debt * .6, T: 7, fix: false }, { label: LBL.UN, kind: 'NOTE', rank: RANK.UN, amt: debt * .4, T: 8, fix: true }];
}
function mirror(refi, need) { // replace what must be repaid with the same sort of thing
  const s = sum(refi, (x) => (x.rank < 40 ? x.cost : 0)), t = sum(refi, (x) => x.cost); if (t <= 0 || need <= 1e-6) return []; const k = s / t;
  if (need < 60 || k > .85) return [{ label: LBL.TL, kind: 'TL', rank: RANK.L1, amt: need, T: 6, fix: false }]; if (k < .15) return [{ label: LBL.UN, kind: 'NOTE', rank: RANK.UN, amt: need, T: 7, fix: true }];
  return [{ label: LBL.TL, kind: 'TL', rank: RANK.L1, amt: need * k, T: 6, fix: false }, { label: LBL.UN, kind: 'NOTE', rank: RANK.UN, amt: need * (1 - k), T: 7, fix: true }];
}
// Quote a package on a what-if copy of the company, each tranche with the others already in place.
// post: fields of the company as it will be after closing. soft: a signed commitment (coupon it was
// struck at) which binds the lenders through ordinary weather, though not through a hurricane.
function quotePack(S, co, stack, keep, post, soft = null) {
  const debts = Object.create(S.debts), W = { ...S, debts }, c = { ...co, ...post }, id = (i) => '_t' + i;
  stack.forEach((t, i) => { debts[id(i)] = { id: id(i), name: t.label, co: co.id, kind: t.kind, rank: t.rank, face: t.amt, fix: t.fix, cpn: .09, issued: S.day, mat: S.day + t.T * DAYS_YR, claimX: 1, silo: null, guar: null }; });
  const L = stack.map((t, i) => {
    c.debt = [...keep, ...stack.map((_, j) => id(j)).filter((_, j) => j !== i)]; let u = t, q = quoteDebt(W, c, { ...t, use: 'out' });
    if (!q.ok) { const alt = { ...t, kind: 'TL', fix: false, priv: true, T: 5, rank: Math.min(t.rank, RANK.L2) }, qa = quoteDebt(W, c, { ...alt, use: 'out' }); if (qa.ok) { u = { ...alt, label: 'Private credit loan' }; q = qa; } }
    if (!q.ok && soft && S.mac.cr < 3.2 && co.h < .25) q = { ...q, ok: true, cpn: Math.min(q.cpn, soft + .03), flex: true };
    Object.assign(debts[id(i)], { kind: u.kind, rank: u.rank, fix: u.fix, cpn: q.cpn }); return { ...u, q };
  });
  c.debt = [...keep, ...L.map((_, i) => id(i))]; let why = L.find((t) => !t.q.ok)?.q.why || null;
  if (!why && !soft && L.length) { // credit committees also count turns, whatever the enterprise is supposed to be worth
    const e = estEbitda(c), D = sum(debtsOf(W, c), (x) => x.face), cap = Math.max(6.75, IND[co.ind].lev * 1.7) * clamp(1.15 - .13 * S.mac.cr, .7, 1.05), had = sum(debtsOf(S, co), (x) => x.face);
    if (e > 0 && D > had * 1.06 && (D > cap * e || interest(W, c) * 1.2 > e)) why = D > cap * e ? `Credit committees stop at ${mult(cap)} EBITDA, and this is ${mult(D / e)}.` : 'EBITDA would barely cover the interest.';
  }
  return { ok: !why, why, list: L, W, c };
}
function vitals(S, co) { // leverage and coverage as a lender would compute them, on what the market believes
  const e = estEbitda(co), k = capital(S, co), i = interest(S, co); return { debt: k.D, ebitda: e, lev: e > 0 ? k.D / e : null, int: i, cov: i > .01 ? e / i : null, h: hazard(S, k.V, k.D, k.vol, co.liq), ltv: k.D / Math.max(k.V, 1e-6) };
}

export const sameTrade = (A, B) => B.segs.filter((s) => A.segs.some((t) => t.ind === s.ind)).map((s) => [s.ind, s.rev]);
export const scale = (A, both) => { for (const [ind, rev] of both) { const s = A.segs.find((x) => x.ind === ind); if (s) s.q = clamp(s.q + .05 * rev / s.rev, .03, .98); } }; // scale is worth something: about a twentieth of what was bought
function together(S, X, A, B, keepB, tranches, out, keepA = A.debt, more = {}) { // both companies as one borrower, with the new debt in place and the money gone
  const debts = Object.create(X.debts), eq = { ...A.port.eq }; delete eq[B.id];
  const ids = tranches.map((t, i) => { const id = '_f' + i; debts[id] = { id, co: A.id, kind: t.kind, rank: t.rank, face: t.amt, fix: t.fix, cpn: t.q.cpn, issued: S.day, claimX: 1, silo: null, guar: null, mat: S.day + t.T * DAYS_YR }; return id; });
  const J = { segs: [...A.segs.map((s) => ({ ...s })), ...B.segs.map((s) => ({ ...s, silo: null }))] }; mergeSame(J); scale(J, sameTrade(A, B)); // overlapping divisions become one, as they will at the closing
  return [{ ...S, debts }, { ...A, ...pooled(A, B), ...more, segs: J.segs, port: { ...A.port, eq }, otherL: A.otherL + B.otherL, cash: Math.max(0, A.cash + B.cash - out), debt: [...keepA, ...keepB, ...ids] }];
}

// Sources and uses. Previews, launches and closings all read this one plan, so the money that moves is
// the money that was shown. Three shapes:
//   a person buys everything    the target borrows, redeems most of its own shares, and the buyer pays for the rest
//   anyone buys 51%             the buyer pays; the target only refinances what the change of control calls
//   a company buys everything   the acquirer borrows and pays in cash, shares or both; the target is folded in or kept
export function finPlan(S, x, o = {}) { // lenders go by what the market believes, at the preview, on the day the offer goes out and at the closing
  S = street(S, x?.tgt, x?.by); const q = asDeal(S, x); if (!q.ok) return { ok: false, why: q.why, msg: q.why }; const d = q.d;
  const B = S.cos[d.tgt], A = isCo(S, d.by) ? S.cos[d.by] : null, full = d.pct === 1, own = pos(S, d.by, B.id), grp = groupStake(S, d.root, B) * B.shares, v = offerVal(S, d), sep = !A || d.keep || !full;
  const Q = full ? B.shares - own : d.pct * B.shares - grp, eqv = Q * v, eqCash = Q * d.cash, issued = d.stock ? Q * d.stock.ratio : 0, { rows: refi, flip } = calls(S, d, sep), called = sum(refi, (r) => r.cost), taken = B.ctrl !== d.root;
  const roll = d.roll || 0, lent = d.note || 0, ins = d.ins || 0, X0 = {}; if (lent > 0) X0._note = { ...SELLER, id: '_note', co: A ? A.id : B.id, face: lent, issued: S.day, mat: S.day + 6 * DAYS_YR };
  const adv = advisory(eqv) * .8, chute = flip ? chuteCost(A, A.px) : taken ? chuteCost(B, v) : 0, spareB = Math.max(0, B.cash - minCash(B) * 1.5), gone = new Set(refi.filter((r) => r.cost > 0 && r.how !== 'amend').map((r) => r.id)), keepB = B.debt.filter((i) => !gone.has(i)), keepA = A ? A.debt.filter((i) => !gone.has(i)) : null, mood = d.moe ? EQ.moods(S, A, B) : {}, soft = o.soft ? d.fin?.cpn : null;
  const paper = lent > 0 ? ['_note'] : []; let at = B.id, pack, packB = null, tcash = 0, cheque = 0, bridge = 0, why = null, maxDebt = null, debt = d.debt, held = null;
  const X = { ...S, debts: Object.assign(Object.create(S.debts), X0) }; for (const r of refi) if (r.how === 'amend') X.debts[r.id] = { ...S.debts[r.id], face: 0 }; // lenders look at the revolver after it is cleaned up
  const fees = (L) => sum(L, (t) => t.amt * t.q.fee);
  const best = (try_, hi) => { let a = 0, b = hi; if (try_(hi)) return hi; for (let i = 0; i < 9; i++) { const m = (a + b) / 2; if (try_(m)) a = m; else b = m; } return a; };
  if (!A && full) {
    // Where control changes hands the old lenders are paid off, or agreed beforehand not to be. Where it does not, their documents still stand, and a target buying in its own shares is paying its holders.
    const RP = taken ? null : payRoom(S, B); tcash = Math.min(spareB, RP?.cash ?? Infinity); const e = estEbitda(B), need = eqCash - roll - lent + called + adv + ins + chute, post = { cash: B.cash - tcash }, run = (x2) => quotePack(X, B, lboStack(x2, e), [...keepB, ...paper], post, soft), floor = .08 * eqCash; // the buyer must put up something
    if (debt == null || o.max) maxDebt = best((m) => run(m).ok, Math.max(1, Math.min((B.ev ?? capital(S, B).EV) * .95, need * 1.1)));
    if (debt == null) debt = Math.min(maxDebt * .92, d.kind === 'lbo' ? need * .72 : Math.max(called * 1.05, need * .3));
    const asked = debt; if (RP) { const m = Math.max(0, Math.min(RP.debt, RP.all - tcash)); debt = Math.min(debt, m); if (maxDebt != null) maxDebt = Math.min(maxDebt, m); } if (RP && (debt < asked - 1 || tcash < spareB - 1)) held = { name: RP.name, debt, cash: tcash };
    debt = clamp(debt, 0, Math.max(0, need - tcash - floor)); if (debt < 1) debt = 0;
    pack = run(debt); why = pack.why; cheque = need + fees(pack.list) - debt - tcash;
    if (cheque < floor) { tcash = Math.max(0, tcash - (floor - cheque)); cheque = need + fees(pack.list) - debt - tcash; }
  } else if (sep) { // the target stays a company, and deals with its own creditors
    const needB = called + chute; tcash = Math.min(spareB, needB); const gross = (needB - tcash) * 1.04;
    if (gross > 1e-6) { const p = quotePack(X, B, mirror(refi.filter((r) => r.cost > 0), gross), keepB, { cash: B.cash - tcash }, soft); if (p.ok) packB = p; }
    if (!packB) bridge = Math.max(0, needB - tcash); // nobody else will lend it, so the bidder does
    if (A) { // the acquirer borrows on its own account, and the stake it is buying counts as an asset
      at = A.id; const need = eqCash - lent + adv + ins, free = Math.max(0, A.cash - minCash(A) * 2), run = (x2) => quotePack(X, A, corpStack(x2, A), [...A.debt, ...paper], { cash: A.cash - Math.max(0, need - x2) + eqv, otherL: A.otherL }, soft);
      if (debt == null) debt = Math.max(0, need + bridge - free) * 1.02; if (o.max) maxDebt = best((m) => run(m).ok, need * 1.25); debt = clamp(debt, 0, need * 1.1); if (debt < 1) debt = 0; pack = run(debt); why = pack.why; cheque = need + fees(pack.list) - debt + bridge;
    } else { pack = { ok: true, list: [] }; debt = 0; cheque = eqCash + adv + bridge; }
  } else { // absorbed: the acquirer becomes both companies, and the lenders look at the sum
    at = A.id; tcash = spareB; const need = eqCash + called + adv + chute, free = Math.max(0, A.cash - minCash(A) * 2), eq = { ...A.port.eq }; delete eq[B.id]; const port = { ...A.port, eq };
    const run = (x2) => quotePack(X, A, corpStack(x2, A), [...keepA, ...keepB], { ...pooled(A, B), ...mood, segs: [...A.segs, ...B.segs], port, otherL: A.otherL + B.otherL, cash: A.cash + B.cash - Math.max(0, need - x2) }, soft);
    if (debt == null) debt = Math.max(0, need - free - tcash) * 1.03; if (o.max) maxDebt = best((m) => run(m).ok, need * 1.25); debt = clamp(debt, 0, need * 1.1); if (debt < 1) debt = 0; pack = run(debt); why = pack.why; cheque = need + fees(pack.list) - debt - tcash;
    if (cheque < 0) { tcash = Math.max(0, tcash + cheque); cheque = Math.max(0, need + fees(pack.list) - debt - tcash); }
  }
  const tr = [...pack.list.map((t) => ({ ...t, at })), ...(packB?.list || []).map((t) => ({ ...t, at: B.id }))]; if (lent > 0) tr.push({ label: 'Seller note', kind: 'NOTE', rank: RANK.SUB, amt: lent, T: 6, fix: true, at, holders: { [d.sell || 'ST']: lent }, q: { ok: true, why: null, cpn: SELLER.cpn, all: SELLER.cpn, fee: 0, T: 6, rank: RANK.SUB } });
  const fin = fees(tr), over = packB ? sum(packB.list, (t) => t.amt * (1 - t.q.fee)) - (called + chute - tcash) : 0;
  const dent = !A && !full ? Q * Math.max(0, v - standalone(S, B)) : 0, can = Math.max(0, purse(S, d.by, B, full) - dent * 2), uses = [], src = [], U = (k, label, amt) => amt > 1e-6 && uses.push({ k, label, amt }), R = (k, label, amt) => amt > 1e-6 && src.push({ k, label, amt });
  U('equity', full ? `Buy ${own > 0 ? 'the other ' : ''}${sig(Q, 4)}m shares at ${fpx(v)}` : `Buy ${sig(Q, 4)}m shares (to ${fpct(d.pct, 0)}) at ${fpx(v)}`, eqv); U('refi', 'Repay debt called by the change of control', sum(refi, (r) => r.face * r.px)); U('chute', 'Golden parachutes', chute); U('fees', 'Advisers and lawyers', adv); U('ins', 'Insurance on what the seller has said', ins); U('finfee', 'Financing fees', fin + sum(refi, (r) => r.fee || 0)); U('cash', `Left in ${B.name}`, Math.max(0, over));
  for (const t of tr) R('debt', `${t.label} at ${nameOf(S, t.at)}`, t.amt); R('roll', 'Left in as shares by the seller', roll); R('stock', `${A ? A.name : ''} shares (${sig(issued, 4)}m new)`, eqv - eqCash); R('tcash', `${B.name}'s own cash`, tcash); R('bridge', `Loan from ${nameOf(S, d.by)} to ${B.name}`, bridge); R('cheque', `Cash from ${nameOf(S, d.by)}`, cheque - bridge);
  const topup = sum(jilted(S, d), (x) => Math.max(0, feeDue(S, x) - Math.max(0, B.cash))); // other bidders' break fees that the target could not pay itself. The bidder it leaves them for pays the rest, on top of the cheque
  // pro forma: the target alone when a person owns it, otherwise both companies together
  const one = A && full ? together(S, X, A, B, keepB, tr, cheque - bridge + tcash, keepA, mood) : !A && packB ? [packB.W, packB.c] : pack.c ? [pack.W, pack.c] : null;
  const before = vitals(S, A || B), after = one ? vitals(...one) : before, who = A ? A.id : B.id;
  if (d.root === 'P') for (const c of [S.cos[at], B]) if (!why && (tr.some((t) => t.at === c?.id && t.label !== 'Seller note') || d.stock && c === A)) why = Inside.unsigned(S, c);
  const ok = !why, out = { ok, dent, why: why && `Financing: ${why}`, msg: why ? `Financing: ${why}` : 'Funded.', Q, v, eqv, eqCash, uses, sources: src, total: sum(uses, (u) => u.amt), tranches: tr, refi, called, debt, maxDebt, chute, adv, roll, lent, ins, finFee: fin, tcash, bridge, cheque, equity: cheque, issued, sep, at, held, purse: can, topup, gap: Math.max(0, cheque + topup - can), launch: advisory(d.moe ? Math.min(eqv, A.px * A.shares) : eqv) * .2 + filingFee(eqv), flip,
    pf: { who, lev0: before.lev, lev1: after.lev, cov0: before.cov, cov1: after.cov, debt0: before.debt, debt1: after.debt, h0: before.h, h1: after.h, ebitda1: after.ebitda, int1: after.int, ltv1: after.ltv } };
  Object.defineProperty(out, 'bench', { value: { X, one, pack, packB, keepB, over } }); return out; // not enumerable: copies of whole companies, for dayAfter alone
}

// ---------- what happens to earnings per share ----------
// A year's net income as closeQuarter would book it: its depreciation formula, interest deductible to 30% of EBITDA plus interest earned.
const daRun = (co) => sum(co.segs, (s) => s.rev * IND[s.ind].da) * .4 + co.ppe / depLife(co.ind) * .6 + co.intang * .016;
const netRun = (e, da, int, inc) => { const pre = e - da - int + inc; return pre - Math.max(0, pre + int - Math.min(int, Math.max(0, e) * .3 + Math.max(0, inc))) * TAX; };
export const runNI = (S, co) => netRun(estEbitda(co), daRun(co), interest(S, co), Math.max(0, co.cash) * cashYield(S));
function accretion(S, d, P) { // corporate buyers of 100% only
  const A = S.cos[d.by], B = S.cos[d.tgt]; if (!A || d.pct < 1) return null;
  const saved = sum(P.refi, (r) => (r.cost > 0 && r.how !== 'amend' ? r.face * effCpn(S, S.debts[r.id]) : 0)), added = sum(P.tranches, (t) => t.amt * (t.fix ? t.q.cpn : S.mac.short + t.q.cpn)), lost = (P.cheque + P.tcash) * cashYield(S);
  // folded in, as absorb() leaves it: overlapping divisions are one (the list together() made), every further one costs a head office (hqCost),
  // plant wears at the buyer's rate, and the price over book is written down 1.6% a year. Kept apart, none of that happens, and a
  // company that was listed stops paying to be
  let over = d.keep && B.status === 'public' ? -listingBill(B) : 0, wear = 0; if (!d.keep) { const rA = coRev(A), rB = coRev(B), paid = P.eqv + (A.port.eq[B.id]?.cost || 0), bookB = B.cash + B.nwc + B.ppe + B.intang + portMV(S, B) - sum(debtsOf(S, B), (D) => D.face) - B.otherL; over = hqCost(P.bench.one[1]) * (rA + rB) - hqCost(A) * rA - hqCost(B) * rB; wear = Math.max(-B.intang, paid - bookB) * .016 + B.ppe * .6 * (1 / depLife(A.ind) - 1 / depLife(B.ind)); }
  const inc = (Math.max(0, A.cash) + Math.max(0, B.cash)) * cashYield(S) - lost, nA = runNI(S, A), n1 = netRun(estEbitda(A) + estEbitda(B) - over, daRun(A) + daRun(B) + wear, interest(S, A) + interest(S, B) - saved + added, inc), sh1 = A.shares + P.issued - (d.keep ? 0 : pos(S, B.id, A.id)), e0 = nA / A.shares, e1 = n1 / sh1;
  return { eps0: e0, eps1: e1, pct: e0 > 0 ? e1 / e0 - 1 : null, shares0: A.shares, shares1: sh1, ownedByTarget: P.issued / sh1, synergy: Math.max(0, (e0 * sh1 - n1) / (1 - TAX)), pe0: e0 > 0 ? A.px / e0 : null, peTgt: runNI(S, B) > 0 ? P.v * B.shares / runNI(S, B) : null }; // synergy: annual pre-tax savings needed to break even
}

// ---------- odds of the whole thing ----------
const pillBlocks = (co, d) => co.def.pill > 0 && !['for', 'own'].includes(d.board) && d.min > co.def.pill;
// A board that says no does not stop there. How likely a rights plan is to be in the way by the count, and how likely somebody
// else is to turn up with more: the first follows boardSays and boardDefends, the second auctions, all further down.
const resist = (S, co, d) => (co.def.pill > 0 ? (d.min > co.def.pill ? 1 : 0) : co.ctrl === 'P' || S.day - (co.def.court ?? -999) < RULES.repill ? 0 : d.hostile ? .95 : .75);
// Against the player's bid: a trade buyer now and then, a financier as often as gatecrash() says. That holds for a tender from the first day and for a merger or a
// buyout from the day the board signs, which is when the world hears of it: a board that has signed goes with the higher price. A trade buyer who thinks of it goes through
// with it three times in four against a signed deal, once in four against a tender. Counted over some 1,900 bids launched singly or three at a time: sixteen
// at once share the same few financiers, and each of those can only bid for one company, which made topping look rarer than it is (docs/BALANCE.md).
function crowd(S, co, d) {
  if (co.status !== 'public' || d.freeze) return 0; const own = d.root === 'P', v = Math.max(offerVal(S, d), 1e-6), weeks = Math.max(0, (d.kind === 'tender' ? 24 : 50) - (d.announced ? S.day - d.d0 : 0)) / 5, trade = 1 - Math.exp(-.13 * clamp(fairPx(S, co, co.ctrl === 'P') * 1.3 / v - 1, 0, .5) * (d.hostile ? 1.4 : .8) * S.diff.ai * weeks * (own ? (d.kind === 'tender' ? .25 : .75) : .55));
  return 1 - (1 - trade) * (1 - (own && AI.gatecrash?.(S, co, v, d.p0, d) || 0));
}
// The bidder already standing there is not in that count: gatecrash() leaves out anyone with an offer of its own. Topped, it has two chances to answer before the
// player's count. If its own board has yet to speak, the board says no and names a price, and half the time it pays that (boardSays). And once a week it may make up
// its mind (auctions): it goes some five per cent over the player if its reserve allows, up to four times, and leaves if not. The reserve is told to nobody, so this
// works from how one is drawn: somewhere between the least it can be and the most. A bidder that has raised once has shown it can go at least that far; an opening bid shows nothing.
const ANSWER = .45, HEEDS = .5, LEFT = .03; // the chance in a week that a topped bidder makes up its mind; that a tender's bidder meets its board's price at once; and that a bid topped again gets there even so, because the higher one breaks (counted)
export function comeback(S, x) { // the best standing rival the player's price is not below: {by, name, v (its offer), p (the chance it is back on top by the count), gone (the chance it has given up by then), stuck (the board has signed with it, and the player's price is no reason to change its mind), d}, or null
  S = street(S, x?.tgt, x?.by); const q = asDeal(S, x), d = q.ok && q.d, R = d && d.root === 'P' && d.kind !== 'proxy' && rival(S, d); if (!R || R.v > offerVal(S, d) * 1.005) return null; const r = R.d, v = offerVal(S, d);
  const [b, k] = means(S, r), hi = b * (k + SPREAD[1]), lo = r.raises ? Math.max(b * (k + SPREAD[0]), R.v) : b * (k + SPREAD[0]), can = (px) => ((r.raises || 0) >= 4 ? 0 : clamp((hi - Math.max(lo, px)) / Math.max(hi - lo, 1e-9), 0, 1));
  const stuck = !!r.signed && v < R.v * BETTER && d.board !== 'own', end = d.kind === 'tender' ? closeBy(S, d) + (stuck ? Math.max(0, (d.extMax || 3) - (d.ext || 0)) * RULES.extendDays : 0) : ['vote', 'close'].includes(d.stage) ? closeBy(S, d) : S.day + 50, week = 1 - (1 - ANSWER) ** Math.max(0, Math.floor((end - 2) / 5) - Math.floor(S.day / 5)), over = can(1.05 * v);
  const heeds = r.kind === 'tender' && r.board === 'pending' && r.bd < end ? HEEDS : 0, meets = heeds && can(1.004 * Math.max(boardView(S, r).ask, 1.005 * v)); return { by: r.by, name: nameOf(S, r.by), v: R.v, p: heeds * meets + week * (over - heeds * Math.min(meets, over)), gone: week * (1 - over - heeds * Math.max(0, meets - over)), stuck, d: r };
}
// The player's tender is counted up to four times, because it is extended until it has been (expiry). Each count draws the holders' mood afresh, on top of
// wherever the price has walked to by then: one that has got away from the offer by the first count has further to go by the last. say(y): the chance that the board
// gives the answer in question, on its day, if the price has moved by y (a log) in the meantime: directors and holders look at the same screen, so it is the refused
// who find the holders unwilling as well. ways: [how likely it is that things stand so, the chance that a board with a pill lets go when the shares are in for the nth time].
const STEPS = Array.from({ length: 13 }, (_, i) => (i - 6) / 2), walk = (v) => { const w = STEPS.map((_, k) => Math.exp(-((k / 2) ** 2) / Math.max(v, 1e-9) / 2)); return STEPS.map((_, k) => { const r = STEPS.map((_, j) => w[Math.abs(j - k)]), t = sum(r); return r.map((x) => x / t); }); };
function counts(S, d, board, say = null, ways = [[1, null]]) {
  const need = d.min * S.cos[d.tgt].shares, age = Math.max(RULES.tenderDays, d.exp - d.d0), n = Math.max(1, (d.extMax || 3) + 1 - (d.ext || 0)), T = Math.max(0, d.exp - S.day), end = Math.max(1, T + (n - 1) * RULES.extendDays), far = wander(S, S.cos[d.tgt]) * Math.sqrt(end), up = uphill(S, S.cos[d.tgt]);
  const go = (A, M) => STEPS.map((_, j) => A.reduce((t, w, k) => t + w * M[k][j], 0)), bd = say ? clamp((d.bd ?? S.day + (d.hostile ? RULES.replyDays : 5)) - S.day, 0, T) : 0, on = walk(RULES.extendDays / end); let A = STEPS.map((u) => (u ? 0 : 1)); if (say) A = go(A, walk(bd / end)).map((w, j) => w * say(STEPS[j] * far + up * bd)); A = go(A, walk((T - bd) / end));
  const enough = Array.from({ length: n }, (_, i) => { const L = blocs(S, { ...d, board, age: age + i * RULES.extendDays }, 'tender'), c = edge((z) => tally(L, z), need); return STEPS.map((u) => { const y = u * far + up * (T + i * RULES.extendDays); return [1 - ncdf(c + PULL * y / SD), y]; }); }); // arbitrageurs buy more of it every week it is open
  return sum(ways, ([m, give]) => { if (!(m > 0)) return 0; let p = 0, at = [A]; // at[k][j]: still open, refused k times with the shares in, and the price at STEPS[j] of `far`
    enough.forEach((Q, i) => { if (i) at = at.map((x) => go(x, on)); const next = [...at, 0].map(() => STEPS.map(() => 0)); at.forEach((x, k) => x.forEach((w, j) => { const [q, y] = Q[j], g = give ? give(k + 1, y) : 1; p += w * q * g; next[k][j] += w * (1 - q); next[k + 1][j] += w * q * (1 - g); })); at = give ? next : next.slice(0, 1); });
    return m * clamp(p, 0, .999); });
}
// What a refusal leaves: a pill holds until the directors give way, which is likelier after every count that goes against them and less likely the further the price has come up. A hostile bidder's board looks for a knight, and one time in ten he comes in time.
const HEED = 15; // what a move of the price does to the directors' log-odds: ten on the premium, and six on a value that goes most of the way with it (boardView)
function refused(S, co, d, s, say = null) { // s: the log-odds of the board today
  const w = resist(S, co, d), k = peek(S, 'knight')[co.id], t = s - (d.hostile && d.board === 'pending' ? .25 : 0);
  return (1 - (d.hostile && !k?.done ? .1 : 0)) * counts(S, d, 'against', say, [[1 - w, null], [w, (i, y) => lgt(t + .6 * i - HEED * y)]]);
}
function tendered(S, co, d) { // the player's tender, no other bidder about
  if (d.board === 'own' || d.board === 'for') return counts(S, d, d.board); const s = Math.log(1 / (1 / clamp(boardView(S, d).odds ?? .05, .005, .985) - 1));
  return d.board === 'against' ? refused(S, co, d, s) : counts(S, d, 'for', (y) => lgt(s - HEED * y)) + refused(S, co, d, s, (y) => 1 - lgt(s - HEED * y));
}
const LACK = .3; // signed, and the money for the closing is not there today
function finOdds(S, d) { const x = S.mac.cr, lev = d.fin?.lev || 0; return d.lack ? LACK : d.debt > 0 || d.fin?.debt > 0 ? clamp(.99 - .035 * Math.max(0, x - 1.2) - (x > 2.8 ? .25 : 0) - .015 * Math.max(0, lev - 5), .4, .99) : .99; }
export function dealOdds(S, x) { // the player's, with a rival standing below: it answers, or gives up and frees the board to listen, or has not made up its mind by the count
  S = street(S, x?.tgt, x?.by); const q = asDeal(S, x); if (!q.ok) return 0; const d = q.d, C = comeback(S, d), p = oddsNow(S, d); if (!C) return p; let free = p;
  if (C.gone > 0 && C.stuck) { // the board answers in a few days. Unless the rival leaves first it says no, and has to be brought round
    const alone = { ...S, deals: S.deals.filter((y) => y !== C.d) }, no = oddsNow(alone, { ...d, board: 'against' }), bd = d.bd > S.day ? d.bd : S.day + 3, first = d.board === 'pending' && Math.floor((bd - 1) / 5) > Math.floor(S.day / 5) ? ANSWER : 0; free = first ? first * oddsNow(alone, d) + (1 - first) * no : no;
  }
  return clamp((1 - C.p - C.gone) * p + C.gone * free + C.p * LEFT, .003, .985);
}
function oddsNow(S, d) { // as things stand, a rival's next move aside
  const co = S.cos[d.tgt]; if (d.kind === 'proxy') return voteOdds(S, d).odds;
  const bv = d.board === 'pending' ? boardView(S, d).odds : null, R = rival(S, d); let p = (1 - reviewRisk(d.hsr ? d : { ...d, anti: d.anti || antitrustRisk(S, d.by, d.tgt), hsr: { status: 'waiting' } })) * finOdds(S, d);
  if (d.kind === 'tender' && d.root === 'P') {
    p *= tendered(S, co, d) * (1 - crowd(S, co, d));
  } else if (d.kind === 'tender') {
    const more = d.id && isAI(S, d) && (d.ext || 0) < 2 ? .15 : 0, at = (board) => { const t = tenderOdds(S, { ...d, board }).odds; return t + (1 - t) * more; }; // other bidders usually have another price in them. What you have in you is your business
    const yes = () => at(d.board === 'own' ? 'own' : 'for') * (d.board === 'own' ? 1 : 1 - crowd(S, co, d)), no = () => { const t = at('against'), w = resist(S, co, d); return t * (1 - w + w * (.5 + .3 * t)) * (1 - crowd(S, co, d) - (d.hostile ? .1 : 0)); }; // half of those refused pay what the board asks, and three in five get there
    p *= bv != null ? bv * yes() + (1 - bv) * no() : d.board === 'against' ? no() : yes();
  } else { if (d.root === 'P' && d.stage !== 'close') p *= 1 - crowd(S, co, d); p *= bv ?? (d.board === 'against' ? (d.root === 'P' ? .03 : .15) : 1); if (d.stage !== 'close' && needsVote(S, d)) p *= voteOdds(S, bv != null ? { ...d, board: 'for' } : d).odds; } // there is only a vote if the board has signed
  if (d.gv && d.stage !== 'close' && d.countA == null) p *= ownVote(S, d).odds; if (R && R.v > offerVal(S, d) * 1.005) p *= .3;
  return clamp(p * (d.root === 'P' ? 1 : Math.exp(-.002 * Math.min(120, closeBy(S, d) - S.day))), .003, .985); // other people's interlopers, diligence and second thoughts: one deal in ten, over an ordinary timetable. The player's are counted above, or are the player's
}
const minorityVote = (S, d) => !!d.freeze && !d.short && d.kind !== 'tender' && S.cos[d.tgt].status === 'public'; // whether the outside holders can be asked at all
const ownOpen = (S, d) => { const w = ownVote(S, d); return w.needed && !w.settled; }, needsVote = (S, d) => S.cos[d.tgt].status === 'public' && !d.short && !(d.freeze && !d.mom);

// ---------- merger arbitrage ----------
// The target trades between the offer, discounted for time and risk, and the price it would fall back
// to. The gap is the arbitrageur's pay for carrying the chance that this is the deal that breaks.
const closeBy = (S, d) => Math.max(S.day + 1, d.stage === 'close' ? Math.max(d.close, d.hsr?.day || 0) : d.stage === 'vote' ? Math.max(d.vote + 4, d.hsr?.day || 0) : Math.max(d.exp || 0, d.hsr?.day || 0) + 1);
const lead = (S, coId) => { let b = null, bv = -1; for (const d of S.deals) if (d.tgt === coId && d.announced) { const v = d.kind === 'proxy' ? 0 : offerVal(S, d) * (d.signed ? 1.02 : 1); if (v > bv) { bv = v; b = d; } } return b; };
function ifDone(S, co, d, base) { // what a share is worth if the deal closes. Holders frozen out by a controller may have a judge appraise it, so a mean offer from him does not drag the price down to it. A partial bid takes some of them and leaves a stub under new management
  const v = offerVal(S, d); if (d.pct === 1) return d.freeze ? Math.max(v, base) : v; const own = groupStake(S, d.root, co), w = clamp((d.pct - own) / Math.max(.2, (1 - own) * .92), .1, 1); return w * v + (1 - w) * base * .97;
}
const ARB = .10; // what the people who hold merger stock want above bills, a year
const hope = (d) => (d.signed ? .008 : d.hostile ? .035 : .015); // somebody may yet pay more: worth about this much of the offer, on average
const TOPS = 1.18; // a merger of equals pays nobody a premium, so whoever tops one brings the first there is. What that is worth today, on the price before: the bids come at 40 to 50% over it, after a wait, and not all of them close (measured, docs/BALANCE.md)
function better(S, co, d, base) { const X = street(S, co.id, d.by); return crowd(X, X.cos[co.id], d) * Math.max(0, TOPS * d.p0 - base * .985); }
const open_ = (d) => !!d.moe && !!d.signed && d.stage !== 'close';
function anchored(S, co, d, base) {
  const v = offerVal(S, d), p = clamp(d.odds * (d.signed ? 1 : credence(S, d.root)), .003, .985), T = Math.max(1, closeBy(S, d) - S.day) / DAYS_YR, win = ifDone(S, co, d, base);
  return p * (win * Math.exp(-(yld(S, .25) + ARB) * T) + (open_(d) ? 0 : hope(d) * v)) + (1 - p) * base * .985 + (open_(d) ? better(S, co, d, base) : 0);
}
H.dealPx = (S, co, px) => { if (!co.deal || co.status !== 'public') return px; const d = lead(S, co.id); return d && d.kind !== 'proxy' ? anchored(S, co, d, px) : px; };
export function dealSpread(S, x) { // {offer, win, px, gross, days, ann, odds, implied, fall, down, ev, raise}
  S = street(S, x?.tgt, x?.by); const d = typeof x === 'string' ? S.deals.find((y) => y.id === x) : x, co = d && S.cos[d.tgt]; if (!co || d.kind === 'proxy') return null;
  const base = standalone(S, co), v = ifDone(S, co, d, base), days = closeBy(S, d) - S.day, fall = base * .985, gross = v / co.px - 1, down = fall / co.px - 1;
  return { offer: offerVal(S, d), win: v, px: co.px, gross, days, ann: gross * DAYS_YR / days, odds: d.odds, implied: v > fall ? clamp((co.px - fall) / (v - fall), 0, 1) : null, fall, down, ev: d.odds * gross + (1 - d.odds) * down, raise: (open_(d) ? better(S, co, d, base) : d.odds * hope(d) * offerVal(S, d)) / co.px }; // raise: what the chance of a better offer is worth on top of ev. The price already includes it
}
// Every agreement says what happens to money paid out between signing and closing: the price falls by it. Otherwise a seller strips the company he has just sold.
H.onPayout = (S, co, dps) => {
  for (const d of dealsOn(S, co.id)) if (d.kind !== 'proxy') { const v = offerVal(S, d), k = Math.max(.01, 1 - dps / v), less = (x) => Math.max(.01, x - dps); Object.assign(d, { px: sig(d.px * k, 6), cash: d.cash * k, stock: d.stock && { ...d.stock, ratio: d.stock.ratio * k }, p0: less(d.p0) }); for (const f of ['fv', 'sa0', 'cap']) if (d[f] != null) d[f] = less(d[f]); if (d.vs) d.vs = { ...d.vs, b0: less(d.vs.b0) }; note(S, d, `Price cut to ${fpx(offerVal(S, d))} for a dividend of ${fpx(dps)} paid before closing.`); }
  makeGood(S, co, clamp((co.px + dps) / Math.max(co.px, .01), 1, 5), `${co.name} paid its holders ${fpx(dps)} a share`); // and nor may the side that pays in shares empty the shares first
};
// Every fixed ratio is adjusted for what makes a share smaller and is not the market's doing. k: the price before over the price after. It is no move of the price either, so the votes do not read it as one.
function makeGood(S, co, k, why) { if (k > 1 + 1e-9) for (const d of S.deals) if (d.gv && d.by === co.id && d.stock) { d.stock = { ...d.stock, ratio: d.stock.ratio * k }; if (d.vs) d.vs = { ...d.vs, a0: d.vs.a0 / k, w: partOf(S, d) }; note(S, d, `${why}, so each share of ${S.cos[d.tgt].name} now gets ${sig(d.stock.ratio, 4)} of its shares.`); } }
H.onCheap = (S, co, k) => makeGood(S, co, k, `${co.name} sold new shares to its own holders below the market`);
function reprice(S, co) { for (let i = 0; i < 2; i++) { for (const x of dealsOn(S, co.id)) if (x.announced) x.odds = dealOdds(S, x); remark(S, co); } } // one bid changes the chances of all the others, on the day and not the day after. Twice, because the odds read the price as well
function remark(S, co) { if (co.pv) { co.deal = lead(S, co.id)?.id || null; return; } if (co.status !== 'public') return; const d = lead(S, co.id); co.deal = d?.id || null; co.dealV = d && d.kind !== 'proxy' ? 1.3 : 0; co.px = H.dealPx(S, co, standalone(S, co)); }

// ---------- the deal room ----------
function schedule(S, d, a) {
  const t = [{ day: S.day, label: d.kind === 'tender' ? 'Offer launched' : 'Proposal delivered to the board' }], at = (n, label) => t.push({ day: S.day + n, label }), hsr = eqBig(S, d), slow = a.level === 'high' ? 110 : 0;
  if (d.kind === 'tender') { if (d.board !== 'own') at(RULES.replyDays, 'Board publishes its recommendation'); if (hsr) at(d.mixc < 1 ? RULES.hsrStd : RULES.hsrCash, 'Antitrust waiting period ends'); if (slow) at(slow, 'Second request answered'); at(Math.max(RULES.tenderDays, slow), 'Offer expires, unless extended'); if (d.pct === 1) at(Math.max(RULES.tenderDays, slow) + 1, 'Second-step merger for anyone who did not tender'); return t; }
  const b = d.board === 'own' ? 0 : 5, v = S.cos[d.tgt].status === 'private' ? (d.gv && ownOpen(S, d) ? 35 : 2) : d.short ? 5 : needsVote(S, d) ? 45 : 20; if (b) at(b, `${boardView(S, d).name} answers`); if (hsr) at(b + RULES.hsrStd, 'Antitrust waiting period ends'); if (slow) at(b + RULES.hsrStd + slow, 'Second request answered');
  const W = d.gv ? ownVote(S, d) : null; if (needsVote(S, d)) at(b + v, W?.needed ? 'Both sets of shareholders vote' : 'Shareholders vote'); else if (W?.needed && !W.settled) at(b + v, `${S.cos[d.by].name}’s own holders vote`); at(Math.max(b + v + 3, hsr ? b + RULES.hsrStd + slow + 1 : 0), 'Closing'); return t.sort((x, y) => x.day - y.day);
}
const eqBig = (S, d) => { const co = S.cos[d.tgt]; return co.ctrl !== d.root && d.pct * co.shares * offerVal(S, d) > RULES.hsrSize; }; // what is held already counts toward the size of the transaction
function hurdles(S, d) { // the defences in the way, in the order they will be met
  const co = S.cos[d.tgt], out = [], add = (id, label, text, sev) => out.push({ id, label, text, sev }); if (d.board === 'own') return out;
  if (co.def.pill) add('pill', `Poison pill at ${fpct(co.def.pill, 0)}`, d.kind === 'tender' ? 'The offer cannot close until the board redeems the rights, or a new board does.' : 'Falls away if the board agrees. Until then, stay below it.', d.kind === 'tender' ? 3 : 1);
  if (co.def.stag) add('stag', 'Staggered board', 'Replacing the directors takes two annual meetings, a year apart.', 2);
  if (co.def.chute) add('chute', 'Golden parachutes', `Change of control costs ${money(chuteCost(co, offerVal(S, d)))}, payable to the people leaving.`, 1);
  const fam = groupStake(S, 'FAM', co); if (fam > .05) add('fam', `Founding family, ${fpct(fam, 0)}`, 'They vote with the board and remember faces.', fam > .3 ? 3 : 2);
  if (co.ceo.loyal > .75) add('ceo', co.ceo.name, 'Would sooner sell the furniture than the company.', 1); return out;
}
export function previewDeal(S, spec) {
  S = street(S, spec?.tgt, spec?.by); const q = draft(S, spec); if (!q.ok) return { ok: false, why: q.why, msg: q.why, warnings: [q.why] };
  const live = spec.revise ? S.deals.find((x) => x.id === spec.revise) : null, d = live ? revised(S, live, q.d) : q.d, co = S.cos[d.tgt]; if (d.kind === 'proxy') return previewProxy(S, spec); const stuck = live && !(live.moe && LIVE_PRIVATE.includes(live.stage)) && (d.px < live.px * (1 - 1e-6) ? `The offer is already ${fpx(live.px)}. Raising it usually involves a larger number.` : d.px > live.px * (1 + 1e-6) && live.stage === 'close' ? 'The price is agreed and approved. Generosity at this stage is a gift.' : null); if (stuck) return { ok: false, why: stuck, msg: stuck, warnings: [stuck] };
  const A = S.cos[d.by]; let P = finPlan(S, d, { max: spec.max !== false }); if (live && spec.debt == null || live && spec.debt === live.debt) { if ('uses' in P && (!P.ok || P.gap > 1e-6)) P = finPlan(S, { ...d, debt: null }, { max: spec.max !== false }); } if (live && 'uses' in P) P.launch = 0; // a raise lets the lenders resize, and the advisers are already hired
  if (!('uses' in P)) return { ok: false, why: P.why, msg: P.why, warnings: [P.why] };
  d.fin = { debt: P.debt, lev: P.pf.lev1 || 0 }; let N = d.gv ? dayAfter(S, d, P) : null; if (d.gv) d.vs = votePlan(S, d, P, N); const v = offerVal(S, d), a = antitrustRisk(S, d.by, d.tgt), bv = boardView(S, d), H0 = d.kind === 'tender' ? tenderOdds(S, d) : needsVote(S, d) ? voteOdds(S, d.moe && d.board === 'pending' ? { ...d, board: 'for' } : d) : { odds: 1, need: 0, own: groupStake(S, d.root, co), exp: 1, groups: rows(blocs(S, d, 'vote'), co.shares) };
  const W = [], fair = d.root === 'P' && co.ctrl !== 'P' ? fairPx(S, co, false) : bv.fair ?? fairPx(S, co, co.ctrl === 'P'), own = groupStake(S, d.root, co), big = eqBig(S, d), acc = accretion(S, d, P), eqAll = v * co.shares, ev = eqAll + sum(debtsOf(S, co), (D) => D.face) - co.cash, e = estEbitda(co);
  if (P.why) W.push(`${P.why}${P.maxDebt ? ` Lenders stop at about ${money(P.maxDebt)}.` : ''}`);
  if (P.gap > 0) W.push(`${nameOf(S, d.by)} can find ${money(P.purse)} and needs ${money(P.cheque + P.topup)}. The difference is ${money(P.gap)}.`);
  if (P.topup > .0005) { const x = jilted(S, d)[0]; W.push(`${co.name} has signed with ${nameOf(S, x.by)}, and leaving costs it a break fee of ${money(feeDue(S, x))}. It has ${money(Math.max(0, co.cash))}. ${d.by === 'P' ? 'You' : nameOf(S, d.by)} would pay the other ${money(P.topup)} on the day it signs with ${d.by === 'P' ? 'you' : 'it'}, or closes.`); }
  if (P.held) W.push(`${co.name} already has lenders, and they stay. The ${P.held.name} limits what the company may pay its own holders, so it can put up only ${money(P.held.cash)} of its cash${P.held.debt > 1 ? ` and ${money(P.held.debt)} of new borrowing` : ' and borrow nothing'} toward buying in its shares. The rest is yours to find.`);
  if (P.dent > .5) W.push(`Control is worth a premium to you and nothing to your prime broker. Expect about ${money(P.dent)} to disappear from your account when the remaining shares fall back.`);
  if (P.bridge > 0) W.push(`Nobody will refinance ${co.name}'s called debt, so ${money(P.bridge)} of the cheque is a loan from you to it.`);
  const put = sum(P.refi, (r) => (['put', 'repay', 'cancel', 'amend', 'convert'].includes(r.how) ? r.cost : 0)); if (put > .01 * eqAll) W.push(`Change of control: ${money(put)} of existing debt ${d.moe ? 'may have' : 'has'} to be repaid, bonds at 101.${sum(P.sources, (x) => (x.k === 'debt' ? x.amt : 0)) > put * .5 ? ` New loans at ${d.moe ? nameOf(S, P.at) : co.name} pay for it.` : ''}`);
  if (pillBlocks(co, d)) W.push(`The rights plan at ${fpct(co.def.pill, 0)} must be redeemed first. Cross it any other way and everyone else gets a free share for each they own.`);
  const F = fairness(S, d), o = F.over, K = F.kin; if (K?.why) W.unshift(K.why); if (d.freeze || d.board === 'own') { if (F.p >= .05 && F.amt > .25) W.push(`You sit on both sides of this one. Chance of a fairness suit ${fpct(F.p, 0)}, for about ${money(F.amt)}${d.mom || !minorityVote(S, d) ? '' : '; a majority-of-the-minority vote would blunt it'}.`); else if (!K?.warn.length) W.push('You sit on both sides of this one, but the process will hold up.'); }
  if (K?.warn.length) W.push(`${o ? `${o.name} would pay ${fpct(K.dev, 0)} more than a stranger. ` : K.under ? `The price is ${fpct(K.dev, 0)} below what ${co.name} is worth. ` : ''}${K.warn[0]}`);
  if (v < fair * .9 && d.board !== 'own' && !d.moe) W.push('The board will hire a banker to say this is inadequate, and for once the banker will be right.');
  if (d.stock) { const s = P.issued / A.shares, g = groupStake(S, d.root, A); if (d.gv ? s >= EQ.FIFTH : s > .2) W.push(d.gv ? ownSaid(S, d) : `Issuing ${fpct(s, 0)} new stock needs a vote of ${A.name}'s own holders.`); const D1 = d.gv && d.board !== 'own' ? EQ.diligence(S, A) : null; if (D1 && D1.k < 1 - EQ.GAP) W.push(`Their accountants will read ${A.name}'s books before anybody signs, and will mark its shares at ${fpx(D1.px)} and not at ${fpx(A.px)}: ${D1.why.join(', and ')}.`); if (A.ctrl && A.ctrl === d.root && g > .5 && (g * A.shares + pos(S, d.root, co.id) * d.stock.ratio) / (A.shares + P.issued) < .5) W.push(`Your group's stake in ${A.name} falls below half. You would be paying with control.`); }
  if (acc?.pct < 0) W.push(`Earnings per share fall ${fpct(-acc.pct)} before synergies. ${money(acc.synergy)} a year would close the gap.`);
  if (a.level === 'high') W.push(`${a.name}: the combined share is ${fpct(a.share, 0)}. The agencies presume this is illegal and will say so.`); else if (a.level === 'review') W.push(`${a.name}: enough overlap for a second request.`);
  if (P.pf.lev1 > 6.5) W.push(`${mult(P.pf.lev1)} of leverage. The lenders have agreed to call it ${mult(P.pf.lev1 * .85)}.`); if (S.mac.cr > 2.2 && P.debt > 0) W.push('Credit is tight. If the window shuts before closing you owe the reverse fee.');
  if (co.legal > .05 * eqAll) W.push(`${co.name} is carrying ${money(co.legal)} of litigation reserves. You will be buying those too.`);
  if (!live && pressed(S, co, d.root) > .0025) W.push(`Your own selling has taken about ${fpct(1 - Math.exp(-pressed(S, co, d.root)), 1)} off the price. The offer is measured from ${fpx(d.p0)}, where the shares stood without it.`);
  const top = d.root === 'P' && co.top && d.pct === 1 ? HG.topSaid(S, co, v) : null; if (top) W.push(top);
  const R = rival(S, d); if (R) W.push(`${nameOf(S, R.d.by)} is already offering ${fpx(R.v)}.`);
  if (d.kind === 'tender' && !live && S.orders.some((o) => o.co === co.id && o.side > 0 && root(S, o.eid) === d.root)) W.push(`Your order for ${co.name} shares in the market stops while the offer is open. A bidder may buy only through the offer (Rule 14e-5).`);
  if (!live && credence(S, d.root) < .98) { const n = walkouts(S, d.root).length; W.push(`${d.root === 'P' ? 'You have' : `${nameOf(S, d.root)} has`} walked away from ${n === 1 ? 'an announced offer' : `${n} announced offers`} in the last two years. The price will move about ${fpct(credence(S, d.root), 0)} as far on this one, and the board wants more to be convinced.`); }
  d.anti = a; N ??= dayAfter(S, d, P); if (N?.margin?.fall != null && N.margin.fall < .3) W.push(`You would owe your broker ${money(N.margin.loan)}. A fall of ${fpct(N.margin.fall, 0)} in what you own would bring a margin call, and a broker sells a control block like anything else: quickly, to whoever is there.`); const asked = live ? d : { ...d, hsr: null }, odds = dealOdds(S, asked), C = comeback(S, asked), sour = d.p0 > 0 ? v / d.p0 - 1 : 0, ok = P.ok && !K?.why && P.gap <= 1e-6 && purse(S, d.by) >= P.launch;
  if (P.ok && P.gap <= 1e-6 && !K?.why && !ok) W.unshift(`Launching costs ${money(P.launch)}, payable today, and ${d.by === 'P' ? 'you do' : `${nameOf(S, d.by)} does`} not have it.`);
  return { ok, why: ok ? null : W[0], msg: ok ? `${fpct(odds, 0)} to complete.` : W[0], kind: d.kind, by: d.by, byName: nameOf(S, d.by), tgt: co.id, tgtName: co.name, px: v, cash: d.cash, stock: d.stock, pct: d.pct, min: d.min, hostile: d.hostile, freeze: d.freeze, canVote: minorityVote(S, d), unaffected: d.p0, fair, hi52: hi52(S, co, d), premium: sour, premFair: v / fair - 1, premHi: v / hi52(S, co, d) - 1, last: co.px,
    eqv: eqAll, ev, evEbitda: e > 0 ? ev / e : null, own, buy: P.Q, equity: P.cheque, cashNow: P.launch, cashClose: P.cheque, cashNeed: P.launch + P.cheque + P.topup, purse: P.purse, gap: P.gap, su: { uses: P.uses, sources: P.sources, total: P.total }, quotes: P.tranches.map((t) => ({ label: t.label, at: t.at, kind: t.kind, rank: t.rank, amt: t.amt, T: t.T, fix: t.fix, cpn: t.q.cpn, all: t.q.all, fee: t.q.fee, rec: t.q.rec, ok: t.q.ok, why: t.q.why })), debt: P.debt, maxDebt: P.maxDebt, refi: P.refi, pf: P.pf, fin: P,
    board: bv, holders: H0, anti: { ...a, hsr: big }, defences: hurdles(S, d), timeline: schedule(S, d, a), accretion: acc, breakFee: inHouse(S, d) ? 0 : d.moe ? equalFee(S, d) : eqAll * RULES.breakFee, reverseFee: inHouse(S, d) ? 0 : d.moe ? equalFee(S, d) : P.eqv * RULES.reverseFee, odds, comeback: C && { by: C.by, name: C.name, v: C.v, p: C.p, gone: C.gone, stuck: C.stuck }, belief: credence(S, d.root), fairness: F, nw0: N?.nw0 ?? null, nw1: N?.nw1 ?? null, nwText: N?.text ?? null, margin: N?.margin ?? null, warnings: W, ...(d.gv ? { own2: ownVote(S, d), after: EQ.afterwards(S, d), moe: d.moe || null, ratio: d.stock.ratio, gain: d.vs, p1: N?.p1 ?? null, flip: P.flip, answers: d.moe && d.board === 'pending' ? EQ.answers(S, d, bv) : null, crowd: d.moe ? crowd(S, co, d) : 0 } : {}) };
}
const ownSaid = (S, d) => { const w = ownVote(S, d), n = S.cos[d.by].name; return `${n} would issue ${fpct(w.issued, 0)} of what it has outstanding, and from a fifth upwards the exchange asks its own holders. ${w.settled ? `Your group has ${EQ.most(w.own)} of those votes, which settles it.` : `You have ${fpct(w.own, 0)} of those votes. ${w.odds > .985 ? 'The rest are as good as certain to go along. If they did not,' : `The chance that enough of the rest go along is ${fpct(w.odds, 0)}, and if they do not,`} ${d.moe ? 'it is off, and nobody owes a fee' : `${n} owes the fee for leaving`}.`}`; };
// A live offer as it would stand with a new price: the same steps raiseOffer takes, so the preview is of the raise and
// not of some other offer made from scratch.
function revised(S, L, d) {
  if (L.moe && LIVE_PRIVATE.includes(L.stage)) return { ...L, px: d.px, stock: d.stock, moe: d.moe, debt: d.debt, fin: { ...L.fin }, stage: 'board', board: 'pending', want: null };
  const k = d.px / L.px, t = { ...L, px: d.px, cash: L.cash * k, stock: L.stock && { ...L.stock, ratio: L.stock.ratio * k }, debt: d.debt, fin: { ...L.fin } }; if (k <= 1 + 1e-6) return t;
  if (t.stage === 'talks') Object.assign(t, { stage: 'board', board: 'pending' }); else if (t.kind === 'tender') { t.exp = Math.max(t.exp, S.day + RULES.extendDays); if (t.board === 'against') t.board = 'pending'; } return t;
}
// What the player would be worth on the day after closing if the world stood still. The cheque and the bills go out;
// what comes back is marked at what the market pays for it with nobody bidding. Mostly this is the premium, leaving.
function dayAfter(S, d, P) {
  if (d.root !== 'P' || !P.ok || d.kind === 'proxy') return null; const co = S.cos[d.tgt], A = S.cos[d.by], b = P.bench, full = d.pct === 1, nw0 = netWorth(S, 'P'), q0 = pos(S, 'P', co.id), calm = Math.exp(co.flow - specFlow(S, co));
  const val = (X, c0) => { // with the marks the closing leaves on that company's books (corp.js note): fees, and what the debt it repays costs over par and is still owed
    const c = { ...c0 }, tgt = c.id === co.id, here = tgt || !P.sep; jot(c, 'fee', sum(P.tranches.filter((t) => t.at === c.id), (t) => t.amt * t.q.fee) + (here ? P.chute + sum(P.refi, (r) => r.fee || 0) : 0) + (tgt ? (!A && full ? P.adv + P.ins : 0) : P.adv + P.ins + P.launch));
    if (here) for (const r of P.refi) if (!['ports', 'stays'].includes(r.how) && r.face > 0) { const D = S.debts[r.id]; owes(S, c, D, D.face); jot(c, 'one', D.face * (1 - r.px)); }
    const k = capital(X, c); return Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015);
  };
  const alone = () => { // the target as a company of its own, with its called debt replaced
    const W = b.packB?.W || b.X, X = { ...W, debts: Object.create(W.debts) }, debt = b.packB ? [...b.packB.c.debt] : [...b.keepB]; if (P.bridge > 1e-6) { X.debts._br = { id: '_br', face: P.bridge, fix: true, cpn: 0, issued: S.day }; debt.push('_br'); } return val(X, { ...co, cash: co.cash - P.tcash + b.over, debt }) / co.shares * (full ? 1 : calm);
  };
  let nw1 = nw0, clash = false, margin = null, p1 = null;
  if (!A) {
    const q1 = (q0 + P.Q) * (1 - stays(P)), px1 = full ? val(b.pack.W, { ...b.pack.c, cash: co.cash - P.tcash }) / (q0 + P.Q) : alone(), a = account(S, 'P'), was = q0 * co.px; nw1 += q1 * px1 - was + (full ? 0 : P.bridge) - P.cheque - P.topup - P.launch;
    const r1 = q1 * px1 * eqReq(S, full ? { ...co, status: 'private' } : { ...co, px: px1 }, q1), lien = sum(Object.keys(S.ents.P.port.eq), (k) => { const p = S.ents.P.port.eq[k]; return p.q > 0 && k !== co.id ? p.q * S.cos[k].px * eqReq(S, S.cos[k], p.q) : 0; }), reqNow = was > 0 ? was * eqReq(S, co, q0) : 0;
    const loan = Math.max(0, P.cheque + P.topup + P.launch - a.cash), spare = nw1 - (a.req - reqNow + r1), soft = a.eqL - Math.max(0, was) + q1 * px1 - lien - r1; margin = { loan, spare, fall: loan > 0 && soft > 0 && spare < soft ? Math.max(0, spare / soft) : null }; // fall: how far everything held has to drop before the broker telephones
  }
  else {
    let X, c, pB = 0; if (P.sep) { pB = alone(); X = { ...b.pack.W, cos: Object.create(S.cos) }; X.cos[co.id] = { ...co, px: pB }; c = { ...A, debt: b.pack.c.debt, cash: A.cash - P.cheque - P.topup + P.bridge - P.launch, port: { ...A.port, eq: { ...A.port.eq, [co.id]: { q: full ? co.shares : pos(S, A.id, co.id) + P.Q } } } }; } else { X = b.one[0]; clash = congDisc(b.one[1]) > congDisc(A) + .01; c = { ...b.one[1], cash: b.one[1].cash - P.topup - P.launch }; }
    p1 = val(X, c) / (A.shares + P.issued - (P.sep ? 0 : pos(S, co.id, A.id))) * Math.exp(d.moe ? EQ.moods(S, A, co).flow : A.flow); nw1 += through(S, 'P', A) * A.shares * (p1 - A.px); const t = { ...S.ents.P.tax };
    for (const k in co.holders) if (k !== A.id && root(S, k) === 'P') { const q = co.holders[k]; nw1 += (k === 'P' ? 1 : through(S, 'P', S.cos[k])) * q * ((full ? d.cash + (d.stock ? d.stock.ratio * p1 : 0) : pB) - co.px); if (k === 'P' && full && !d.stock) { const p = S.ents.P.port.eq[co.id]; t[S.day - p.day >= DAYS_YR ? 'lt' : 'st'] += q * d.cash - p.cost; } }
    nw1 -= accruedTax({ ents: { P: { tax: t } }, cos: {} }, 'P') - accruedTax(S, 'P');
  }
  let kin; const m = nw1 - nw0, small = Math.abs(m) < Math.max(.05, .004 * Math.abs(nw0)), prem = P.Q * (offerVal(S, d) - d.p0) * (A ? through(S, 'P', A) : 1); // which part of the loss to name
  return { nw0, nw1, margin, p1, text: small ? `Your net worth would hardly move when it closes: about ${money(nw1)}.` : `Your net worth would go from ${money(nw0)} today to about ${money(nw1)} on the day after it closes. ${d.moe ? equalWhy(S, d, m) : m < 0 ? (prem > -m * .5 && !d.moe ? `The premium ${co.ctrl === 'P' ? 'goes to the sellers' : `buys control${A ? ` for ${A.name}` : ''}`}, and the market does not refund it.` : clash ? `Most of that is the discount the market puts on unrelated businesses under one roof${d.keep ? '' : '. Keeping the company separate avoids it'}.` : `That is the premium and the fees${P.called > 1 ? ', and what the called debt costs to replace' : ''}.`) : (kin = related(S, d, offerVal(S, d), fairPx(S, co))?.rows[0]) ? `The gain comes from ${kin.name}'s other shareholders.` : 'You would be paying less than the market thinks it is worth.'}` };
}
const equalWhy = (S, d, m) => { // the largest of the things that take something from his side, or what gives it something
  const A = S.cos[d.by], B = S.cos[d.tgt], over = offerVal(S, d) / (d.announced ? d.p0 : unaffected(S, B)) - 1, F = EQ.fusion(S, A, B); if (m > 0) return F.syn > .004 && over > -.02 ? 'What they do alike becomes one business, and a slightly better one.' : 'The ratio is on your side.';
  const disc = Math.max(0, F.disc1 - F.disc0) * F.ev0, hq = F.over > .05 ? Math.max(0, F.ev0 - F.ev1 - disc) : 0, gift = Math.max(0, over) * mcap(B), fees = advisory(offerVal(S, d) * B.shares) + calledBy(S, d), top = Math.max(disc, hq, gift, fees);
  return top === fees ? 'That is the fees, and what the lenders make of it.' : top === gift ? 'You would be giving more than you get.' : top === disc ? 'Most of that is the discount the market puts on unrelated businesses under one roof.' : `Most of that is a second head office, ${money(F.over)} a year, and the fees.`;
};
// The other half: shares passing between the controller and companies with other holders in them, at a price he named. A half-owned parent that sells him its subsidiary for less than it is
// worth, or buys something of his for more, is out the difference, and so are its outside holders through as many layers as there are (group.js harm).
const kinPx = (S, d) => { const co = S.cos[d.tgt]; if (co.ctrl !== d.root) return null; const from = Object.keys(co.holders).filter((k) => k !== d.by && root(S, k) === d.root).sort((a, b) => co.holders[b] - co.holders[a])[0] || co.id; return fairIn(S, d.root, co, from, d.by).px; }; // what a share of a company under the bidder's own control was worth on the day the price was set
function related(S, d, v, fair) {
  if (d.stock && d.signed) v = d.px; // paper is judged at what it was worth on the day of the agreement
  const co = S.cos[d.tgt], A = S.cos[d.by], r = d.root, own = pos(S, d.by, co.id), ours = Object.keys(co.holders).filter((k) => k !== d.by && (k === r || root(S, k) === r)), held = sum(ours, (k) => co.holders[k]); if (!(held > 0) || A && r === A.id) return null;
  // holders outside the group are paid the same price, and it takes a premium to buy them out. Where there are none, or next to none, a premium is only a present
  const fv = d.fv ?? kinPx(S, d) ?? d.p0, free = Math.max(0, 1 - (held + own) / co.shares), arm = co.ctrl === r && free < .1 ? fv * (1 + (CTRL - 1) * free / .1) : Math.max(fair, d.p0) * (d.moe ? 1.04 : CTRL), gap = v > arm ? v - arm : v < fv && co.ctrl === r ? v - fv : 0; if (Math.abs(gap) <= 5e-6 * v) return null; // a price is written to six figures
  const all = d.pct === 1 ? co.shares - own : d.pct * co.shares - own, g = { [d.by]: -gap * all, ['@' + co.id]: gap * Math.max(0, all - held) }; for (const k of ours) g[k] = (g[k] || 0) + gap * co.holders[k];
  const base = gap > 0 ? arm : fv, K = dealing(S, r, g, gap / base, true), rows = K.rows.filter((x) => x.co !== co.id || gap > 0); return { ...K, rows, warn: rows.length ? K.warn : [], g, arm: base, under: gap < 0 };
}
// A controller on both sides must show fair dealing and fair price. Paying below value invites a suit;
// conditioning on a vote of the minority (or a clean arm's-length auction) mostly answers it. Their vote says nothing for the holders of a parent.
export function fairness(S, d) { // {p, merit, amt: the suit of the target's own outside holders. kin: everybody else's. over: the bidder's, when it is a company that pays too much}
  if (d.moe) { const K = related(S, d, offerVal(S, d), fairPx(S, S.cos[d.tgt], false)), o = K && K.rows.find((x) => x.co === d.by); return { over: o ? { ...o, arm: K.arm } : null, kin: K, p: 0, merit: 0, amt: 0 }; } // paid in listed shares, so nobody has a claim to be appraised (section 262(b)), and at arm's length
  const co = S.cos[d.tgt], v = offerVal(S, d), fair = fairPx(S, co, co.ctrl === 'P'), K = related(S, d, v, fair), worth = Math.max(fair, co.ctrl === d.root && d.fv || 0), gap = worth / v - 1, min = (1 - groupStake(S, d.root, co)) * co.shares, both = d.freeze || d.board === 'own', mom = d.mom && minorityVote(S, d), o = K && !K.under && K.rows.find((x) => x.co === d.by);
  return { over: o ? { ...o, arm: K.arm } : null, kin: K, p: clamp((both ? .30 : .04) + 1.6 * gap - .5 * clamp(v / d.p0 - 1.2, 0, .5), .01, .9) * (mom ? .3 : 1), merit: clamp((both ? .30 : .15) + 1.4 * gap, .05, .85) * (mom ? .5 : 1), amt: Math.max(.04 * v, worth * 1.06 - v) * min };
}

// ---------- letters ----------
// A letter about an offer is only as good as the terms it quotes. When those change it is closed, and replaced if the
// question is still open.
const ASKS = ['deal.raise', 'deal.tender', 'deal.answer', 'deal.tenderShares', 'deal.accept'];
function stale(S, d, why, kinds = ASKS, tag = null) { let n = 0; for (const m of S.inbox) if (m.deal === d.id && !m.done && (tag ? m.tag === tag : m.acts?.some((a) => kinds.includes(a.act?.type)))) { m.done = m.lapsed = true; m.result = why; n++; } return n; }
const mail = (S, d, m) => { if (S.flags.prologue) return null; if (m.acts?.some((a) => a.act.type === 'deal.raise')) stale(S, d, 'A later letter covers it.'); const x = inbox(S, { from: bankOf(d), cos: [d.tgt], kind: 'deal', ...m }); x.deal = d.id; return x; };
const mine = (d) => d.root === 'P';
const who = (S, d) => nameOf(S, d.by);
const tok = (S, d) => { const co = S.cos[d.tgt], v = offerVal(S, d); return { co: co.name, tgt: co.name, t: co.id, who: who(S, d), amt: money(v * co.shares), px: fpx(v), pct: fpct(Math.max(0, v / d.p0 - 1), 0) }; };
const front = (S, d) => { const v = offerVal(S, d) * S.cos[d.tgt].shares; return mine(d) || S.cos[d.tgt].ctrl === 'P' || v > 8000 ? 3 : v > 600 ? 2 : 1; };
// What a headline may truthfully say about this deal. The names are in FACTS, data/newsdesk.js; a key ignores those it has no use for.
const dealFacts = (S, d) => { const co = S.cos[d.tgt], own = Math.max(0, (d.fin?.debt || 0) - (d.fin?.called || 0)); return { hostile: !!d.hostile, cash: !d.stock, pill: co.def.pill > 0, debt: d.debt > 0, board: ['for', 'own'].includes(d.board) ? 'for' : d.board === 'against' ? 'against' : null, full: d.pct === 1, lev: own > .5 * d.pct * co.shares * offerVal(S, d), freeze: !!d.freeze }; }; // lev: more than half the price itself is borrowed, whatever is refinanced beside it
const WHY = [[/withdr/, 'withdrawn'], [/^too few/, 'short'], [/^outbid/, 'topped'], [/^shareholders voted no/, 'vote']]; // why an offer died, in the newsdesk's words
const wire = (S, d, key, o = {}) => news(S, key, tok(S, d), { cos: S.cos[d.by] ? [d.tgt, d.by] : [d.tgt], imp: front(S, d), ...o, facts: { ...dealFacts(S, d), ...o.facts } });
const spent = (S, eid, amt) => { if (amt <= 0) return; cash(S, eid, -amt, 'fee'); if (S.cos[eid]) S.cos[eid].qx.fee += amt; };
export const inHouse = (S, d) => root(S, d.tgt) === d.root; // both sides of the agreement answer to the same person, so no fee is ever paid for breaking it
function penalty(S, from, to, amt) { // a break fee, in either direction. Income to whoever gets it. None inside a group: a promise to oneself is broken for nothing, or a company would pay its controller for changing his mind
  if (root(S, from) === root(S, to)) return 0;
  amt = Math.min(amt, S.cos[from] ? Math.max(0, S.cos[from].cash) : Math.max(0, account(S, from).equity)); if (amt <= 0) return 0;
  cash(S, from, -amt, 'fee'); cash(S, to, amt, S.cos[to] ? 'other' : 'deal'); if (S.cos[from]) S.cos[from].qx.one -= amt; else realize(S, from, -amt); if (S.cos[to]) S.cos[to].qx.one += amt; else realize(S, to, amt); return amt;
}

// The other signed agreements that this bid would break, and what leaving one of them costs.
const jilted = (S, d) => S.deals.filter((x) => x.id !== d.id && x.tgt === d.tgt && x.root !== d.root && x.signed && x.kind !== 'proxy'), feeDue = (S, x, n = S.cos[x.tgt].shares) => (inHouse(S, x) ? 0 : x.moe ? equalFee(S, x, n) : RULES.breakFee * offerVal(S, x) * n);
// The target pays the bidder it leaves. What it cannot pay, the bidder it leaves for does, as toppers do: until the fee is paid there is nothing to sign.
function breakFee(S, x, d, n) { // {due, paid, own (the target's part), rest (the new bidder's)}
  const due = feeDue(S, x, n), own = penalty(S, x.tgt, x.by, due), rest = due - own > 1e-9 ? penalty(S, d.by, x.by, Math.min(due - own, purse(S, d.by))) : 0; return { due, paid: own + rest, own, rest };
}
export const stopped = (S, a, d, short) => (a && a.second * a.block > .005 && !(d.hsr && ['cleared', 'exempt'].includes(d.hsr.status)) ? `If the agencies stop it in court, ${S.cos[d.by].name} ${short ? 'pays that as well' : `pays the fee: about ${money(equalFee(S, d))}`}.` : ''); // said before he signs, and not after the judge has spoken
// What leaving a signed merger of equals costs either side: the same, and reckoned on the smaller of the two, since neither has agreed to be the one that is bought.
export const equalFee = (S, d, n = S.cos[d.tgt].shares) => EQ.EQUALFEE * Math.min(offerVal(S, d) * n, S.cos[d.by].px * S.cos[d.by].shares), exitFee = (S, d) => (d.moe ? equalFee(S, d) : RULES.reverseFee * offerVal(S, d) * S.cos[d.tgt].shares);
const feeSaid = (S, f, x, d) => `${money(f.paid)} in break fees has been wired${f.rest > .0005 ? `, ${money(f.rest)} of it by ${mine(d) ? 'you' : who(S, d)}, because ${S.cos[x.tgt].name} did not have it` : ''}.${f.due - f.paid > .0005 ? ` The agreement said ${money(f.due)}. Nobody had the rest.` : ''}`;

// ---------- launching ----------
// spec {kind:'tender'|'merger'|'lbo'|'proxy', by, tgt, px | premium, mix:{cash 0-1}, pct (.51 or 1; 51 and 100
// also understood), hostile, debt ($mm; omitted = a sensible default), min, keepSeparate, mom}
export function startDeal(S, spec) {
  const q = draft(S, spec); if (!q.ok) return { ok: false, msg: q.why }; const d = q.d, co = S.cos[d.tgt];
  if (d.kind === 'proxy') return startProxy(S, d);
  const P = finPlan(S, d); if (!P.ok) return { ok: false, msg: P.why }; const need = P.cheque + P.topup, have = P.purse;
  if (P.gap > 1e-6) return { ok: false, msg: `${who(S, d)} needs ${money(need)} at closing and can find ${money(have)}. Shareholders prefer the first number.` };
  if (purse(S, d.by) < P.launch) return { ok: false, msg: `The advisers want ${money(P.launch)} before they open a file.` }; const bar = fairness(S, d).kin?.why; if (bar) return { ok: false, msg: bar };
  for (const x of dealsOn(S, co.id)) if (x.root === d.root && LIVE_PRIVATE.includes(x.stage)) drop(S, x); // new terms replace old talks
  if (d.gv) d.vs = votePlan(S, d, P); d.id = uid(S, 'd'); d.debt = P.debt; d.anti = antitrustRisk(S, d.by, co.id);
  d.fin = { debt: P.debt, called: P.called, cheque: P.cheque, cpn: Math.max(.06, ...P.tranches.map((t) => t.q.cpn)), lev: P.pf.lev1 || 0, cov: P.pf.cov1 };
  if (isAI(S, d)) d.cap = reserve(S, d);
  d.own0 = { s: groupStake(S, d.root, co), q: groupStake(S, d.root, co) * co.shares }; if (mine(d)) mem(S).hsr[co.id] ||= { last: groupStake(S, d.root, co) }; // from here on it is no passive holder
  spent(S, d.by, P.launch); S.deals.push(d);
  if (d.kind === 'tender') {
    d.bd = S.day + (d.hostile ? RULES.replyDays : 5); note(S, d, `Tender offer launched at ${fpx(d.px)}.`); if (co.ctrl === d.root) d.board = 'own';
    announce(S, d); startReview(S, d); askOwner(S, d); if (d.by === 'P') markAll(S, Object.keys(co.holders));
    return { ok: true, id: d.id, deal: d, msg: `Offer launched for ${co.name} at ${fpx(d.px)}. It stays open until at least day ${RULES.tenderDays}; the board has ten days to say something regrettable.` };
  }
  if (d.agreed) { sign(S, d); return { ok: true, id: d.id, deal: d, msg: `Signed at ${money(d.px * co.shares)} for the shares of ${co.name}. It closes ${d.hsr?.status === 'waiting' ? `when the antitrust agencies have had their thirty days` : 'within the week'}.` }; }
  if (d.board === 'own') { sign(S, d); if (d.by === 'P') markAll(S, Object.keys(co.holders)); return { ok: true, id: d.id, deal: d, msg: d.short ? `Short-form merger filed. The minority of ${co.name} will be paid ${fpx(offerVal(S, d))} and thanked.` : `${co.name}'s special committee has been told the price is ${fpx(offerVal(S, d))}, and that it is special.` }; }
  d.stage = 'board'; d.bd = S.day + (co.ctrl === 'P' ? 10 : 5); d.odds = dealOdds(S, d); if (co.ctrl === 'P' && !mine(d)) learn(S, co); note(S, d, d.moe ? `Letter to ${co.name}: ${sig(d.stock.ratio, 4)} shares for one, ${d.moe.seats} seats of ${EQ.TABLE}, ${d.moe.boss === 'theirs' ? co.ceo.name : S.cos[d.by].ceo.name} to run it.` : `Private proposal at ${fpx(d.px)}.`); askOwner(S, d); if (d.moe) return { ok: true, id: d.id, deal: d, msg: `Your letter to ${co.ctrl ? nameOf(S, co.ctrl) : `the board of ${co.name}`} proposes a merger of equals. Expect an answer within a week.` };
  return { ok: true, id: d.id, deal: d, msg: `Your letter to ${co.ctrl ? nameOf(S, co.ctrl) : `the board of ${co.name}`} proposes ${fpx(d.px)} a share. Expect an answer within a week.` };
}
const SPREAD = [-.05, .10], means = (S, d) => { const e = S.ents[d.root]; return [lerp(fairPx(S, S.cos[d.tgt], S.cos[d.tgt].ctrl === 'P'), d.p0, .4), 1 + (e ? .16 + .30 * (e.risk ?? .5) + (e.style === 'heir' ? .3 : 0) : .22)]; };
function reserve(S, d) { // the most an AI bidder will ever pay, fixed on the day it starts and told to nobody
  const [b, k] = means(S, d); return Math.max(offerVal(S, d) * 1.01, b * (k + rrange(S, ...SPREAD)));
}
function askOwner(S, d) { // the player runs the target: nobody else can answer this one
  const co = S.cos[d.tgt]; if (co.ctrl !== 'P' || mine(d)) return; const v = offerVal(S, d), fair = fairPx(S, co);
  mail(S, d, { from: who(S, d), subj: `${d.kind === 'tender' ? 'Tender offer' : 'Proposal'} for ${co.name}: ${fpx(v)} a share`, exp: d.bd, def: { type: 'deal.answer', deal: d.id, yes: false },
    body: `${who(S, d)} offers ${fpx(v)} a share for ${d.pct < 1 ? fpct(d.pct, 0) + ' of ' : ''}${co.name}${d.stock ? `, ${fpct(1 - d.mixc, 0)} of it in ${S.cos[d.by].name} shares` : ' in cash'}: ${fpct(v / d.p0 - 1, 0)} above ${co.status === 'private' ? 'what we carry it at' : 'the undisturbed price'} and ${v > fair ? 'above' : 'below'} the ${fpx(fair)} your own bankers get to. The whole company is priced at ${money(v * co.shares)}. ${d.kind === 'tender' ? 'The offer goes to shareholders whatever you say, but they will ask what you said.' : 'The approach is private. If you say no it may stay that way.'}`,
    acts: [{ label: co.status === 'private' ? 'Sell it' : 'Recommend it', tone: 'good', act: { type: 'deal.answer', deal: d.id, yes: true } }, { label: 'Turn it down', tone: 'bad', act: { type: 'deal.answer', deal: d.id, yes: false } }] });
}
// The controller of a company hears of an offer for it before anybody else does. What he adds from then until the news is out, by whatever means, he adds at the cost of people who were not told.
const secret = (S, id) => S.deals.some((d) => d.tgt === id && !d.announced && d.root !== 'P' && d.kind !== 'proxy');
const learn = (S, co, s = stakeIn(S, co)) => { const M = (mem(S).know ||= {}); M[co.id] = { s: Math.max(M[co.id]?.s ?? 0, s), hi: s, sh: co.shares }; }, base0 = (x, co) => (x.s ?? 1) * clamp((x.sh ?? co.shares) / co.shares, 1, 1.15); // the company retiring its own shares makes every holding a larger part of it, and is nobody's purchase
const caught = (S, co, grab, gain) => { if (grab > .003 && gain > 0) selfDeal(S, co.ctrl, co, grab * co.shares * gain, .5, 'added to his stake before saying that the company was for sale'); };
function announce(S, d) { // the moment the world finds out
  const co = S.cos[d.tgt], M = mem(S), base = standalone(S, co); if (d.announced) return; const kn = M.know?.[co.id]; if (kn && !mine(d)) { if (co.ctrl === 'P') caught(S, co, Math.max(kn.hi, stakeIn(S, co)) - base0(kn, co), offerVal(S, d) - d.p0); delete M.know[co.id]; }
  Object.assign(d, { announced: true, flow0: co.flow - specFlow(S, co), sa0: base, e0: trueEbitda(co), d0: S.day }); if (d.kind === 'tender') d.exp = S.day + RULES.tenderDays; if (M.stk[co.id]?.[d.root]) M.cred[d.root] = credence(S, d.root); // a holder who bids is believed next time, unless the bids keep evaporating
  const R = rival(S, d); reprice(S, co);
  if (d.moe) equalNews(S, d, 'signed'); else if (co.pv) wire(S, d, 'pv_sale'); else if (d.kind === 'tender') wire(S, d, R && !d.hostile ? 'white_knight' : 'tender_launch'); else if (d.freeze) wire(S, d, 'going_private'); else wire(S, d, R ? 'white_knight' : d.kind === 'lbo' ? 'lbo' : S.cos[d.by] ? 'merger_announce' : 'going_private');
  if (d.stock) { const A = S.cos[d.by], rel = clamp(d.stock.ratio * co.shares / A.shares, 0, .6); d.arb = .05 * rel; A.flow -= d.arb; stir(S, A, -d.arb, d.by); if (mine(d)) remark(S, A); } // arbitrageurs short the acquirer
  for (const x of dealsOn(S, co.id)) if (x !== d && x.kind !== 'proxy' && mine(x)) toppedLetter(S, x, d);
  if (!mine(d) && co.ctrl !== 'P' && !dealsOn(S, co.id).some(mine)) holderLetter(S, d);
}
function toppedLetter(S, x, d) {
  const co = S.cos[d.tgt], v = offerVal(S, d); if (v <= offerVal(S, x)) return; const px = sig(v * 1.04, 4), quip = S.ents[d.root]?.kind === 'raider' ? AI.raiderQuip?.(S, d.root, 'outbid') : '';
  mail(S, x, { tag: 'topped', subj: `You have been topped at ${co.name}`, body: `${who(S, d)} is offering ${fpx(v)} a share against your ${fpx(offerVal(S, x))}.${x.signed ? ` If the board takes it, ${co.name} owes you a break fee of about ${money(feeDue(S, x))}.${feeDue(S, x) > co.cash ? ` It has ${money(Math.max(0, co.cash))}, and ${who(S, d)} would owe you the rest.` : ''}` : ' You have no agreement, so you would leave with your bills.'}${quip ? `\n\n“${quip}”` : ''}`,
    acts: [{ label: `Raise to ${fpx(px)}`, act: { type: 'deal.raise', deal: x.id, px } }, { label: 'Walk away', tone: 'bad', act: { type: 'deal.drop', deal: x.id } }] });
}
function holderLetter(S, d) { // the player owns enough of the target to be worth a stamp
  const co = S.cos[d.tgt], s = groupStake(S, 'P', co), v = offerVal(S, d); if (s < .004 || s * co.shares * v < .3) return; const t = d.kind === 'tender', own = s * co.shares;
  mail(S, d, { subj: `${co.name}: ${who(S, d)} ${t ? 'wants your shares' : 'needs your vote'}`, exp: t ? d.exp : d.vote, pause: s > .02,
    body: `You hold ${sig(own, 4)}m shares of ${co.name}, ${fpct(s)} of the company. ${t ? `The offer is ${fpx(v)}${d.pct < 1 ? ` for ${fpct(d.pct, 0)} of the shares, so expect to be scaled back` : ''}, worth ${money(own * v)} to you if everything is taken.` : `The agreed price is ${fpx(v)}, worth ${money(own * v)} to you.`} The stock last changed hands at ${fpx(co.px)}. ${t ? 'Unreturned forms count as no.' : 'Unreturned cards count against.'}${s > .1 ? ' At your size, the answer may be the answer.' : ''}`,
    acts: [{ label: t ? 'Tender' : 'Vote for', tone: 'good', act: { type: 'deal.tenderShares', deal: d.id, yes: true } }, { label: t ? 'Hold out' : 'Vote against', tone: 'bad', act: { type: 'deal.tenderShares', deal: d.id, yes: false } }] });
}

// ---------- the board answers ----------
function sign(S, d) { // a merger agreement: exclusivity, a vote, and fees for breaking it
  const co = S.cos[d.tgt], price = offerVal(S, d); d.board = d.board === 'own' ? 'own' : 'for'; d.signed = S.day;
  for (const x of dealsOn(S, co.id).filter((y) => y !== d && y.signed)) { const f = breakFee(S, x, d); x.signed = null; x.board = 'against'; note(S, x, `Board switched to ${who(S, d)}. Break fee ${money(f.paid)} received.`); if (mine(d) && f.rest > .0005) note(S, d, `Paid ${money(f.rest)} of ${who(S, x)}'s break fee, which ${co.name} could not.`); if (mine(x)) mail(S, x, { subj: `${co.name} has terminated your agreement`, body: `The board has found a superior proposal, which is the polite term for a larger one. ${feeSaid(S, f, x, d)} ${x.kind === 'tender' ? 'Your offer stands until you withdraw it.' : 'Your proposal is now merely a letter.'}` }); if (x.kind !== 'tender') { x.stage = 'talks'; x.exp = S.day + 15; x.ask = sig(price * 1.03, 4); } }
  note(S, d, `Agreement signed at ${fpx(price)}.`); if (d.kind === 'tender') { reprice(S, co); return; }
  if (d.moe) for (const x of S.deals.filter((y) => y.moe && y.by === d.by && y !== d && !y.signed)) drop(S, x, 'another agreement was signed');
  for (const x of S.deals.filter((y) => y.moe && y.by === co.id && y !== d)) if (x.signed) drop(S, x, `${co.name} took a better offer`, { fee: 'reverse' }); else drop(S, x, 'another agreement was signed'); // a merger of equals leaves both boards free to take more, for the fee
  d.stage = 'vote'; d.vote = S.day + (d.short ? 5 : d.freeze ? 30 : needsVote(S, d) ? rint(S, 38, 58) : 20); if (co.status !== 'public') { if (d.gv && ownOpen(S, d)) d.vote = S.day + 35; else { d.stage = 'close'; d.close = S.day + 5; } } if (d.moe) d.eA0 = trueEbitda(S.cos[d.by]);
  announce(S, d); startReview(S, d);
}
function boardSays(S, d, yes) {
  const co = S.cos[d.tgt], bv = boardView(S, d, true), short = bv.ask > offerVal(S, d) * 1.002; d.ask = bv.ask; d.named = !yes && short; d.board = yes ? 'for' : 'against'; stale(S, d, yes ? 'The board has said yes.' : 'The board has answered.', yes ? [...ASKS, 'deal.greenmail'] : ['deal.answer']); if (yes && mem(S).gm[co.id]?.root === d.root) delete mem(S).gm[co.id]; // nobody pays off a bidder they have signed with
  if (yes) { sign(S, d); note(S, d, `${bv.name} said yes.`); if (mine(d)) mail(S, d, { subj: `${co.name}: the board says yes`, body: d.kind === 'tender' ? `Directors recommend that shareholders tender at ${fpx(offerVal(S, d))}. ${co.def.pill ? 'The rights plan has been redeemed. ' : ''}You now have an agreement, which means fees for breaking it: they owe you ${money(feeDue(S, d))} if they find someone better${feeDue(S, d) > co.cash ? ` (${co.name} has ${money(Math.max(0, co.cash))}, and the someone better pays the rest)` : ''}, and you owe ${money(RULES.reverseFee * offerVal(S, d) * co.shares)} if you lose your nerve.` : `${bv.name} has signed at ${fpx(offerVal(S, d))}. ${needsVote(S, d) ? `Shareholders vote in ${d.vote - S.day} trading days.` : ''} The announcement went out a minute ago and the directors are already describing it as their idea.` }); return; }
  note(S, d, `${bv.name} said no${short ? `, and mentioned ${fpx(bv.ask)}` : ''}.`); const M = mem(S), key = `${d.root}:${co.id}`; if (d.hostile) M.sour[key] = Math.min(2, (M.sour[key] || 0) + .5);
  if (d.kind !== 'tender') { d.stage = 'talks'; d.exp = S.day + 15; }
  if (d.announced) reprice(S, co); else d.odds = dealOdds(S, d); // the letters below quote these
  if (mine(d)) {
    const bid = d.kind === 'tender', px = Math.max(bv.ask || 0, offerVal(S, d) * 1.02), acts = [{ label: `Raise to ${fpx(px)}`, act: { type: 'deal.raise', deal: d.id, px } }];
    if (!bid && co.status === 'public' && !(co.ctrl && groupStake(S, co.ctrl, co) > .5)) acts.push({ label: 'Go to the shareholders', tone: 'bad', act: { type: 'deal.tender', co: co.id, as: d.by, px: d.px, mix: { cash: d.mixc }, pct: 1, hostile: true, debt: d.debt } }); acts.push({ label: bid ? 'Withdraw the offer' : 'Forget it', act: { type: 'deal.drop', deal: d.id } });
    mail(S, d, { subj: `${co.name}: the board says no`, body: `${bv.name} ${bid ? 'recommends that shareholders reject the offer' : 'does not consider your proposal adequate'}. The word used was "opportunistic". ${short ? `Our reading is that ${fpx(px)} would find them better disposed.` : 'We do not think it is about the price. Some boards need to say no once, for the minutes.'}${bid ? ` The offer is still open for another ${d.exp - S.day} trading days.` : ''}`, acts, exp: d.exp });
  } else if (!bidderReacts(S, d, 'rejected', short ? bv.ask : null)) return;
  if (live(S, d) && d.kind === 'tender' && co.ctrl !== 'P' && !co.def.pill && chance(S, .75)) defend(S, co, 'pill', d);
}

// AI bidders: raise if the reserve allows it, go over the board's head if they are the type, else leave.
function bidderReacts(S, d, why, ask) {
  const v = offerVal(S, d), R = rival(S, d), want = why === 'topped' && R ? R.v * rrange(S, 1.03, 1.07) : why === 'rejected' && ask ? ask * 1.004 : v * rrange(S, 1.03, 1.08), e = S.ents[d.root];
  if (why === 'rejected' && d.kind === 'tender' && (!ask || chance(S, 1 - HEEDS))) return true; // let the shareholders speak first
  if (want <= d.cap && (d.raises || 0) < 4 && raiseOffer(S, d.id, want * d.px / v, { ai: true }).ok) return true;
  if (why === 'topped') { drop(S, d, 'outbid', { fee: 'break' }); return false; }
  if (d.kind === 'tender') return true; // the offer stands; the clock decides
  const co = S.cos[d.tgt], bold = e ? (e.ruth ?? .5) : .22; if (co.status === 'public' && !(co.ctrl && groupStake(S, co.ctrl, co) > .5) && chance(S, bold)) {
    Object.assign(d, { kind: 'tender', hostile: true, stage: 'open', pct: 1, keep: d.keep, bd: S.day + RULES.replyDays, board: 'pending', d0: S.day, exp: S.day + RULES.tenderDays, p0: before(S, co, d.root) }); note(S, d, 'Took the offer to shareholders.'); announce(S, d); startReview(S, d); askOwner(S, d); return true;
  }
  drop(S, d, 'talks failed'); return false;
}

function refresh(S, d, why) { return (stale(S, d, why) > 0 || d.hold?.P === 0) && !mine(d) && S.cos[d.tgt].ctrl !== 'P'; } // a new price closes the letters that quote the old one. True if a holder should be asked again, including one who said no to less
export function raiseOffer(S, id, px, o = {}) { // px is the new headline price per share; cash and stock scale together
  const d = S.deals.find((x) => x.id === id); if (!d) return { ok: false, msg: 'That offer is no longer on the table.' };
  if (d.kind === 'proxy') return { ok: false, msg: 'An election is won with votes, not price.' };
  const co = S.cos[d.tgt], old = d.px; px = sig(px, 6); const k = px / old; if (!num(px) || px <= 0) return { ok: false, msg: 'That is not a price.' };
  if (px <= old * (1 + 1e-6)) return { ok: false, msg: `The offer is already ${fpx(old)}. Raising it usually involves a larger number.` }; if (px > d.p0 * 20) return { ok: false, msg: 'Nobody pays twenty times the market. Not even on purpose.' };
  if (d.stage === 'close') return { ok: false, msg: 'The price is agreed and approved. Generosity at this stage is a gift.' };
  if (o.debt != null && (!num(o.debt) || o.debt < 0)) return { ok: false, msg: 'That is not an amount of debt.' };
  const t = { ...d, px, cash: d.cash * k, stock: d.stock && { ...d.stock, ratio: d.stock.ratio * k }, debt: o.debt ?? d.debt }; let P = finPlan(S, t); if (o.debt == null && (!P.ok || P.gap > 1e-6)) P = finPlan(S, { ...t, debt: null }); // let the lenders resize the package if the old one no longer reaches
  if (!P.ok) return { ok: false, msg: P.why }; if (P.gap > 1e-6) return { ok: false, msg: `At ${fpx(px)} ${who(S, d)} needs ${money(P.cheque + P.topup)} at closing and can find ${money(P.purse)}.` };
  Object.assign(d, { px, cash: t.cash, stock: t.stock, debt: P.debt, raises: (d.raises || 0) + 1 }); if (d.gv) d.vs = votePlan(S, d, P); d.fin = { ...d.fin, debt: P.debt, called: P.called, cheque: P.cheque, lev: P.pf.lev1 || 0, cov: P.pf.cov1 }; note(S, d, `Raised from ${fpx(old)} to ${fpx(px)}.`);
  const undecided = d.board === 'pending', holder = refresh(S, d, `The offer is now ${fpx(offerVal(S, d))}.`);
  if (d.stage === 'talks') { d.stage = 'board'; d.board = 'pending'; d.bd = S.day + 3; }
  else if (d.kind === 'tender') { d.exp = Math.max(d.exp, S.day + RULES.extendDays); if (d.board === 'against') { d.board = 'pending'; d.bd = S.day + 3; } } // Rule 14e-1(b)
  if (d.board === 'pending') { if (undecided && co.ctrl === 'P') d.bd = Math.max(d.bd, S.day + 3); askOwner(S, d); }
  if (d.announced) { reprice(S, co); wire(S, d, 'tender_raise', { cos: [co.id] }); if (holder) holderLetter(S, d); for (const x of dealsOn(S, co.id)) if (x !== d && x.kind !== 'proxy' && mine(x)) toppedLetter(S, x, d); const R = mine(d) && rival(S, d); if (R) toppedLetter(S, d, R.d); } else d.odds = dealOdds(S, d); // raised, and still not enough
  return { ok: true, msg: `${who(S, d)} raises the offer for ${co.name} to ${fpx(px)}.${d.kind === 'tender' ? ` It is open for another ${d.exp - S.day} trading days.` : ''}` };
}

// ---------- mergers of equals ----------
// The board's answer: yes, no, or its own terms. How hard it is to please is drawn once and remembered for a year (merge.js), so a second letter on the same terms gets the same answer as the first.
const pleased = (S, d) => { const M = (mem(S).moe ||= {}), k = `${d.root}:${d.tgt}`; if (!M[k] || S.day - M[k].d >= DAYS_YR) M[k] = { d: S.day, u: sig(rnd(S), 5), lo: 0, hi: 1 }; return M[k]; };
const seenBy = (S, d) => EQ.equalsView(street(S, d.tgt, d.by), d, false), seenRaw = (S, d) => seenBy(S, d).raw, reword = (d, w) => ({ ...d, moe: { ...d.moe, seats: w.seats, boss: w.boss }, stock: { ...d.stock, ratio: d.stock.ratio * w.k } });
const of_ = (n) => (n.endsWith('s') ? `${n}'` : `${n}'s`), sure = (p) => (p > .985 ? 'as good as certain to agree' : `${fpct(p, 0)} that they agree`);
const lead_ = (t) => (t ? ` ${t}` : '');
const forOne = (r) => `${sig(r, 4)} share${sig(r, 4) === 1 ? '' : 's'} for each of theirs`;
const audited = (S, A) => { const x = EQ.diligence(S, A); return Math.abs(x.gap) >= EQ.GAP || x.k < 1 - EQ.GAP ? ` Their accountants have been through ${of_(A.name)} books, and mark a share of it at ${fpx(x.px)} where the market has ${fpx(A.px)}: ${x.why.join(', and ')}.` : ''; };
const termsCost = (S, t) => { // what accepting comes to, for a letter that can be answered without opening the page
  const A = S.cos[t.by], B = S.cos[t.tgt], P = finPlan(S, t), x = { ...t, board: 'for', vs: votePlan(S, t, P) }, g = Math.exp(x.vs.g) - 1, over = offerVal(S, t) / (t.announced ? t.p0 : unaffected(S, B)) - 1, w = ownVote(S, x), p = voteOdds(S, x).odds;
  return `At today's prices that is ${Math.abs(over) < .005 ? 'the market' : `${fpct(Math.abs(over), 0)} ${over > 0 ? 'over' : 'under'} the market`}, and a share of ${A.name} would ${Math.abs(g) < .004 ? 'hardly change in value' : `${g > 0 ? 'gain' : 'lose'} about ${fpct(Math.abs(g), 1)}`}. Accepting signs and announces it. ${of_(B.name)} holders vote after that (${sure(p)})${w.needed ? w.settled ? ', and yours, where you settle it' : `, and so do yours (${sure(w.odds)})` : ''}. Leaving once it is signed costs about ${money(equalFee(S, t))}.${lead_(stopped(S, antitrustRisk(S, t.by, t.tgt), t, 1))}${EQ.afterwards(S, t).runs1 !== 'votes' ? ' Until it closes your group may not buy its way past half of the result.' : ''}`;
};
function equalAnswer(S, d) {
  const A = S.cos[d.by], co = S.cos[d.tgt]; const bar = EQ.unable(S, A); if (bar) { mail(S, d, { subj: `${co.name}: nobody can sign this`, body: `${co.ctrl ? nameOf(S, co.ctrl) : `The board of ${co.name}`} was ready with an answer. ${bar}` }); return void drop(S, d, 'nobody could sign it'); }
  const v = EQ.equalsView(S, d, true), x = pleased(S, d), from = seenBy(S, d), seen = from.raw, P = finPlan(S, d), nm = v.name; stale(S, d, 'They have answered.', ['deal.accept']); d.want = null; delete d.flat;
  if (v.raw > x.u && !(P.ok && P.gap <= 1e-6)) { Object.assign(d, { board: 'against', stage: 'talks', exp: S.day + 15, talked: S.day, want: { k: 1, seats: d.moe.seats, boss: d.moe.boss } }); note(S, d, `${nm} said yes, and the money was not there.`); return void mail(S, d, { subj: `${co.name}: yes, and no money`, exp: d.exp, body: `${nm} would sign. We cannot: ${P.ok ? `${A.name} needs ${money(P.cheque + P.topup)} at closing and can find ${money(P.purse)}` : P.why}. They will wait ${d.exp - S.day} trading days for us to put that right.`, acts: [{ label: 'Sign it now', tone: 'good', act: { type: 'deal.accept', deal: d.id } }, { label: 'Leave it there', tone: 'bad', act: { type: 'deal.drop', deal: d.id } }] }); }
  if (v.raw > x.u) { x.hi = Math.max(x.lo + .01, Math.min(x.hi, seen)); return equalSigned(S, d, `${nm} has said yes.${audited(S, A)}`); }
  x.lo = Math.min(x.hi - .01, Math.max(x.lo, seen)); const w = (d.rounds || 0) < 4 ? EQ.ownTerms(S, d, x.u) : null; Object.assign(d, { board: 'against', stage: 'talks', exp: S.day + 15 }); const minds = from.parts.find((p) => p.v < 0 && p.k !== 'start')?.label, worst = minds && (minds[0].toLowerCase() === minds[0] || /^[A-Z][a-z]+ [A-Z]/.test(minds) ? minds : minds[0].toLowerCase() + minds.slice(1)); // as an outsider would see it: a letter that gave the directors' own reason would give away their books
  if (!w) { note(S, d, `${nm} said no.`); d.odds = 0; d.flat = 1; /* and nothing would do */ return void mail(S, d, { subj: `${co.name}: no`, body: `${nm} has thought about it, and would rather not. ${worst ? `What weighed most, we think: ${worst}. ` : ''}No terms you could decently offer would change that this year.${audited(S, A)}${d.announced ? '' : ' Nothing has been announced.'}`, exp: d.exp, acts: [{ label: 'Leave it there', act: { type: 'deal.drop', deal: d.id } }] }); }
  d.want = { k: w.k, seats: w.seats, boss: w.boss }; d.talked = S.day; x.hi = Math.max(x.lo + .01, Math.min(x.hi, seenRaw(S, reword(d, w)))); d.odds = dealOdds(S, d); note(S, d, `${nm} named its own terms: ${EQ.termsSaid(S, d, w)}.`); const run = EQ.afterwards(S, reword(d, w));
  mail(S, d, { subj: `${co.name}: yes, on their terms`, body: `${nm} would sign for ${EQ.termsSaid(S, d, w)}.${audited(S, A)} ${worst ? `Their complaint about yours: ${worst}. ` : ''}\n\n${EQ.runsSaid(S, reword(d, w), run)}\n\n${termsCost(S, reword(d, w))}\n\n${d.announced ? '' : 'The two of you are in confidential talks now: buying or selling shares of either is insider dealing until this is announced or dropped. '}The offer stands for ${d.exp - S.day} trading days, unless the prices move.`, exp: d.exp,
    acts: [{ label: 'Accept and sign', tone: 'good', act: { type: 'deal.accept', deal: d.id } }, { label: 'Look at it, or answer', act: { type: 'ui.go', to: ['deals', d.id] } }, { label: 'Leave it there', tone: 'bad', act: { type: 'deal.drop', deal: d.id } }] });
}
function equalSigned(S, d, lead) {
  const A = S.cos[d.by], co = S.cos[d.tgt]; d.want = null; d.talked = S.day; d.board = 'for'; stale(S, d, 'It is signed.', ['deal.accept', 'deal.drop']); d.p0 = before(S, co, d.root); sign(S, d); if (EQ.afterwards(S, d).runs1 !== 'votes') d.still = 1; else delete d.still; note(S, d, `${co.ctrl ? nameOf(S, co.ctrl) : `The board of ${co.name}`} said yes.`); const w = ownVote(S, d);
  mail(S, d, { subj: `${A.name} and ${co.name}: signed`, pause: true, body: `${lead} The merger was announced a minute ago: ${forOne(d.stock.ratio)}, ${EQ.TABLE - d.moe.seats} seats for your side and ${d.moe.seats} for theirs, and ${d.moe.boss === 'theirs' ? co.ceo.name : A.ceo.name} as chief executive.\n\n${of_(co.name)} shareholders vote in ${d.vote - S.day} trading days. ${w.settled ? `Yours vote the same day, and your group, with ${EQ.most(w.own)} of the votes, settles it.` : w.needed ? `So do ${of_(A.name)}, because it issues a fifth or more of what it has outstanding, and ${w.odds > .985 ? 'they are as good as certain to agree.' : `${fpct(w.odds, 0)} that they agree.`}` : ''} If either meeting says no it is off, and nobody owes a fee. Either board may still take a better offer. Whoever leaves pays about ${money(equalFee(S, d))}.${lead_(stopped(S, d.anti, d, 1))}${d.still ? `\n\nThe agreement says that your group will not have more than half of the result. Until it closes you may not buy your way past that.` : ''}` });
}
// Other terms for a letter that has not been signed. The advisers are hired already, and patience is what it costs.
function reterm(S, d, a) { // {ok, msg, set}
  if (!d.moe) return no('That offer has a price. Raise it.'); if (!LIVE_PRIVATE.includes(d.stage)) return no('It is signed. The ratio can still be raised, and nothing else.');
  const q = draft(S, { ...dealSpec(S, d.id), ratio: a.ratio ?? d.stock.ratio, moe: { seats: a.seats ?? d.moe.seats, boss: a.boss ?? d.moe.boss, name: a.name ?? d.moe.name } }); if (!q.ok) return no(q.why); const t = { ...d, px: q.d.px, stock: q.d.stock, moe: q.d.moe, debt: null, vs: null }, P = finPlan(S, t); if (!P.ok) return no(P.why); if (P.gap > 1e-6) return no(`${who(S, d)} needs ${money(P.cheque + P.topup)} at closing and can find ${money(P.purse)}.`);
  return { ok: true, set: () => { Object.assign(d, { px: t.px, stock: t.stock, moe: t.moe, debt: P.debt, vs: votePlan(S, t, P) }); d.fin = { ...d.fin, debt: P.debt, called: P.called, cheque: P.cheque, lev: P.pf.lev1 || 0, cov: P.pf.cov1 }; } };
}
function newTerms(S, d, a) {
  if ((d.rounds || 0) >= 4) return no('They have had four letters from you. A fifth would be read aloud at their dinner.'); const r = reterm(S, d, a); if (!r.ok) return r; r.set(); stale(S, d, 'You have answered with other terms.', ['deal.accept', 'deal.drop']); Object.assign(d, { want: null, stage: 'board', board: 'pending', bd: S.day + 3, rounds: (d.rounds || 0) + 1 }); d.odds = dealOdds(S, d);
  note(S, d, `New terms: ${sig(d.stock.ratio, 4)} shares for one, ${d.moe.seats} seats of ${EQ.TABLE}, ${d.moe.boss === 'theirs' ? S.cos[d.tgt].ceo.name : S.cos[d.by].ceo.name} to run it.`); return { ok: true, msg: `New terms have gone to ${S.cos[d.tgt].name}. They answer within the week.` };
}
function takeTerms(S, d) { // one tap. If what his shares are worth against theirs has moved since they wrote, they look at it again
  if (!d.want || d.stage !== 'talks') return no('They have not named any terms.'); const lie = Inside.unsigned(S, S.cos[d.by]); if (lie) return no(lie); const w = d.want, r = reterm(S, d, { ratio: d.stock.ratio * w.k, seats: w.seats, boss: w.boss }); if (!r.ok) return r; r.set(); const x = pleased(S, d);
  if (EQ.equalsView(S, d, true).raw < x.u - .05) { x.hi = 1; Object.assign(d, { want: null, stage: 'board', board: 'pending', bd: S.day + 3 }); stale(S, d, 'The prices have moved since they wrote.', ['deal.accept', 'deal.drop']); return { ok: true, signed: false, msg: `The prices have moved since ${S.cos[d.tgt].name} wrote, and not in its favour. Its board is looking at the terms again, and answers within the week.` }; }
  equalSigned(S, d, 'You have accepted their terms.'); return { ok: true, signed: true, msg: `Signed. ${S.cos[d.by].name} and ${S.cos[d.tgt].name} are to merge.` };
}
const sickness = (S, d) => (d.signed && d.eA0 > 0 && trueEbitda(S.cos[d.by]) < d.eA0 * .62 ? `${S.cos[d.by].name} earns less than two thirds of what it did when it signed, and the agreement has a word for that.` : null); // the material adverse change of the side that pays in shares
function equalNews(S, d, what, why = '') { // the paper has no template for a deal in which nobody buys anybody
  const E = d.end || {}, A = E.nA || S.cos[d.by].name, B = E.nB || S.cos[d.tgt].name, o = { cos: [d.tgt, d.by].filter((k) => S.cos[k]), imp: 3 }, R = what === 'signed' && EQ.afterwards(S, d);
  if (what === 'signed') news(S, 'merger_announce', {}, { ...o, hl: `${A} and ${B} to merge`, body: `Holders of ${B} get ${sig(d.stock.ratio, 4)} shares of ${A} for each of theirs, and would own ${fpct(R.theirs, 0)} of the result. ${d.moe.boss === 'theirs' ? S.cos[d.tgt].ceo.name : S.cos[d.by].ceo.name} is to run it. Both sides call it a merger of equals, and each has said privately which.` });
  else if (what === 'closed') news(S, 'merger_close', {}, { ...o, cos: [d.by], hl: `${A} and ${B} are one company${E.name !== A ? `, called ${E.name}` : ''}`, body: `The exchange of shares took effect this morning. ${E.name} has ${EQ.TABLE} directors, two sets of coffee cups and one chief executive, ${E.boss}.` });
  else news(S, 'merger_break', {}, { ...o, hl: `${A} and ${B} call off their merger`, body: `${/voted/.test(why) ? 'Shareholders were asked and said no.' : /accounts/.test(why) ? 'The accounts of one of the two were found to be false.' : 'The agreement has been terminated.'} Both companies say they are strong alone, as they did on the day they found each other.` });
}
const equalBefore = (S, d, A, B) => ({ run: EQ.afterwards(S, d), mood: EQ.moods(S, A, B), nA: A.name, nB: B.name, name: EQ.nameAfter(S, d), ceo: d.moe.boss === 'theirs' ? { ...B.ceo, since: S.day } : null });
function equalAfter(S, d, A, B, M) { // on the day of the closing: what the market thinks of the two, one name, one chief executive, and the table as it was agreed
  Object.assign(A, M.mood); if (M.ceo) A.ceo = M.ceo; if (M.name !== A.name) { if (M.name === B.name) B.name = `${B.name} (until the merger)`; A.name = M.name; mem(S).named = (mem(S).named || 0) + 1; }
  const R = M.run; if (R.runs1 !== 'votes') { A.boardBy = R.runs1 === 'board' ? d.root : null; if (R.his && d.root === 'P') mem(S).seats[A.id] = { root: 'P', n: R.his, next: S.day + RULES.meeting, d: S.day }; } refreshControl(S, A);
  d.end = { nA: M.nA, nB: M.nB, name: A.name, boss: A.ceo.name, theirs: R.theirs, pct0: R.pct0, pct1: R.pct1, runs1: R.runs1, his: R.his, big: R.boss1 ? R.big.name : null };
}
function equalDone(S, d, P) {
  const A = S.cos[d.by], E = d.end, run = A.ctrl === 'P'; if (!mine(d)) return;
  const x = mail(S, d, { cos: [A.id], subj: `${E.name}: one company from today`, body: `${E.nB} has been folded into ${E.nA === E.name ? 'it' : `what was ${E.nA}`}. Its holders have ${fpct(E.theirs, 0)} of the shares, and the holders you started with ${fpct(1 - E.theirs, 0)}. ${E.boss} is chief executive.\n\n${run ? `Your group has ${fpct(E.pct1, 0)} of the votes${E.runs1 === 'board' ? ` and ${EQ.TABLE - d.moe.seats} seats of ${EQ.TABLE}` : ''}, and you run it.${E.runs1 === 'board' ? ` That lasts while ${fpct(RULES.proxyStake, 0)} of the shares is behind you.` : ''}` : E.big ? `${E.big} has more than half the votes and runs it.${E.his ? ` You have ${E.his} seats.` : ''}` : `Your group has ${fpct(E.pct1, 0)} of the votes. Nobody controls it, and you no longer do. ${E.his ? `You have ${E.his} seats of ${EQ.TABLE}, for as long as ${fpct(RULES.proxyStake, 0)} of the shares is behind them, and you get the papers the other directors get.` : `That is less than the ${fpct(RULES.proxyStake, 0)} a seat takes.`}`}\n\n${P.called > .1 ? `${P.flip ? `Your side ended with less than half, so it was ${E.nA}'s lenders` : `${E.nB}'s lenders`} who could ask for their money: ${money(P.called)}. ` : ''}The advisers took ${money(P.adv + P.finFee)}. The debts of both are now the debts of one.`, acts: [{ label: run ? 'Run it' : 'Look at it', act: { type: 'ui.go', to: [run ? 'empire' : 'company', A.id] } }] }); if (x) delete x.deal; // the deal is over, and a letter about a deal that is over has nothing left to press
}

// ---------- endings ----------
function finish(S, d, out, why) {
  const co = S.cos[d.tgt], v = d.kind === 'proxy' ? 0 : offerVal(S, d); d.stage = out; S.deals = S.deals.filter((x) => x !== d);
  const P = mem(S).past; P.push({ id: d.id, kind: d.kind, by: d.by, root: d.root, byName: who(S, d), tgt: d.tgt, tgtName: co.name, d0: d.d0, d1: S.day, px: v, eqv: d.paid ?? v * co.shares, premium: v > 0 ? v / d.p0 - 1 : 0, hostile: d.hostile, announced: d.announced, out, why, log: d.log.slice(-12), ...(d.moe ? { byName: d.end?.nA ?? who(S, d), tgtName: d.end?.nB ?? co.name, moe: { ...d.moe, ratio: sig(d.stock.ratio, 5), ...(d.end || {}) } } : {}) }); if (P.length > 120) P.shift();
  if (co.deal === d.id) co.deal = null; stale(S, d, out === 'done' ? 'The deal has closed.' : 'The offer is gone.', [...ASKS, 'deal.drop', 'deal.greenmail', 'deal.remedy', 'deal.proxy']);
  if (co.status !== 'dead') { reprice(S, co); for (const x of dealsOn(S, co.id)) if (mine(x) && !((rival(S, x)?.v || 0) > offerVal(S, x))) stale(S, x, 'The other bidder has gone.', ASKS, 'topped'); }
  if (out === 'done' && d.announced && d.kind !== 'proxy') mem(S).walk[d.root]?.shift(); // closing one is how a bidder gets its name back
}
function drop(S, d, why = 'withdrawn', o = {}) { // fee: 'reverse' (bidder pays) | 'break' (target pays) | null
  if (!live(S, d)) return 0; const co = S.cos[d.tgt], eqv = offerVal(S, d) * co.shares; let paid = 0;
  if (d.signed && o.fee === 'reverse') paid = penalty(S, d.by, co.id, d.moe ? equalFee(S, d) : RULES.reverseFee * eqv); else if (d.signed && o.fee === 'break') paid = penalty(S, co.id, d.by, d.moe ? equalFee(S, d) : RULES.breakFee * eqv);
  if (d.announced) { // the bid premium goes home, a jilted company trades a little lower, and the arbitrageurs buy back what they sold short, which is what is left of it and no more
    co.flow = Math.min(co.flow, (d.flow0 ?? co.flow) + .01); if (d.kind !== 'proxy') sway(S, co, 'jilt', -.01, {}, d.by);
    const A = d.stock && S.cos[d.by]; if (A) { const x = (d.arb ?? .05 * clamp(d.stock.ratio * co.shares / A.shares, 0, .6)) * (1 - 1 / TAPE.days) ** (S.day - d.d0); A.flow += x; stir(S, A, x, d.by); if (mine(d)) remark(S, A); }
  }
  if (d.moe && d.announced && !o.mute && !o.key) equalNews(S, d, 'off', why); else if (d.announced && !o.mute && d.kind !== 'proxy') wire(S, d, o.key || (d.signed || d.kind !== 'tender' ? 'merger_break' : 'tender_fail'), { facts: { why: WHY.find(([r]) => r.test(why))?.[1] ?? null } });
  finish(S, d, 'dead', why + (paid ? `; ${money(paid)} in fees changed hands` : '')); return paid;
}
export function dropDeal(S, id, why = 'withdrawn') { // the bidder walks. Costs the reverse fee if there is an agreement, unless the business itself collapsed
  const d = S.deals.find((x) => x.id === id); if (!d) return { ok: false, msg: 'That offer is no longer on the table.' }; const co = S.cos[d.tgt], free = !d.signed || d.free || mac(S, d) || co.status === 'ch11' || /chapter 11/.test(why); // nobody collects a fee from, or for, a bankrupt
  if (d.kind === 'proxy') { sway(S, co, 'proxy', 0, {}, d.by); finish(S, d, 'dead', why); return { ok: true, msg: `The slate for ${co.name} is withdrawn. The candidates return to private life.` }; }
  const V = /chapter 11|failed/.test(why) ? null : previewDrop(S, id), paid = drop(S, d, why, { fee: free ? null : 'reverse' }); if (V && !V.excuse) walked(S, d, V.heat);
  return { ok: true, fee: paid, cred: credence(S, d.root), msg: `${who(S, d)} withdraws from ${co.name}.${paid ? ` The agreement cost ${money(paid)} to break.` : d.signed && mac(S, d) ? ' Counsel is confident the change is material and adverse.' : ''}${V && !V.excuse ? ` The market will take the next offer about ${fpct(V.cred1, 0)} as seriously.${V.heat ? ' So, in its own way, will the Commission.' : ''}` : ''}` };
}
function walked(S, d, heat = 0) { // on the record
  const M = mem(S), r = d.root; M.walk[r] = [...walkouts(S, r), { d: S.day, co: d.tgt }].slice(-60); M.cred[r] = Math.max(.1, Math.min(M.cred[r] ?? 1, credence(S, r))); if (heat) LEGAL.addHeat?.(S, r, heat, `announced and withdrew offers, most recently for ${S.cos[d.tgt].name}`);
}
// The accounts of the company turn out to be false, and the seller knew. No agreement survives that, and nobody owes a fee for leaving.
export function soured(S, co) { for (const d of S.deals.filter((x) => x.moe && x.by === co.id)) drop(S, d, 'the accounts were false'); for (const d of dealsOn(S, co.id)) if (d.root !== 'P' && d.kind !== 'proxy') { if (co.ctrl === 'P') mail(S, d, { subj: `${co.name}: the buyer has gone`, body: `${who(S, d)} had offered ${money(offerVal(S, d) * co.shares)} on accounts that were false, and has withdrawn. Nobody owes a fee. What the shares are worth without the offer is on the screen.`, pause: false }); drop(S, d, 'the accounts were false'); } }
const mac = (S, d) => d.e0 > 0 && trueEbitda(S.cos[d.tgt]) < d.e0 * .62; // a material adverse change: courts want it large and durable

// ---------- the agencies ----------
function startReview(S, d) {
  const req = eqBig(S, d); if (d.hsr && d.hsr.status !== 'waiting') return; if (!req) { d.hsr = { status: 'exempt', day: S.day }; return; }
  d.hsr = { status: 'waiting', day: S.day + (d.kind === 'tender' && d.mixc === 1 ? RULES.hsrCash : RULES.hsrStd) }; note(S, d, 'Premerger notification filed.');
}
function regulators(S, d) {
  const a = d.anti, h = d.hsr, st = h.status, co = S.cos[d.tgt], clear = () => { h.status = 'cleared'; note(S, d, 'Antitrust clearance.'); if (st !== 'waiting' || a.level === 'high') wire(S, d, 'antitrust_clear', { imp: 2, facts: { fix: false } }); };
  if (st === 'waiting') {
    if (!chance(S, a.second)) return clear(); h.status = 'second'; h.day = S.day + rint(S, 80, 125); note(S, d, 'Second request received.'); wire(S, d, 'antitrust_probe', { imp: 2 });
    if (mine(d)) mail(S, d, { from: FIRMS.law[hash(d.id) % FIRMS.law.length], subj: `Second request: ${co.name}`, body: `The agency would like every document either company has written about ${a.name.toLowerCase()} since the invention of the filing cabinet. Combined share ${fpct(a.share, 0)}, concentration up ${Math.round(a.delta)} points to ${Math.round(a.hhi1)}. Allow about ${Math.round((h.day - S.day) / 21)} months. We put the chance of an outright challenge at ${fpct(a.block, 0)}.` }); return;
  }
  if (st === 'remedy') return void remedy(S, d, true); // silence is consent, and so is the decree
  if (st === 'litigating') { if (chance(S, .4)) return clear(); }
  else { const u = rnd(S); if (u >= a.block + a.remedy) return clear(); if (u >= a.block) { if (!mine(d)) return void remedy(S, d, true); h.status = 'remedy'; h.day = S.day + 15; const f = fixFor(S, d); mail(S, d, { from: FIRMS.law[hash(d.id) % FIRMS.law.length], subj: `The agency will settle: sell ${f.name}`, body: `They will not sue if ${co.name}'s ${f.name} business is sold to somebody else before closing. A buyer who knows you have to sell will pay about ${money(f.px)}, against a value of ${money(f.worth)}. Or we can litigate: four more months, and we win perhaps two times in five.`, exp: h.day, def: { type: 'deal.remedy', deal: d.id, yes: true }, acts: [{ label: 'Sell it', tone: 'good', act: { type: 'deal.remedy', deal: d.id, yes: true } }, { label: 'Litigate', tone: 'bad', act: { type: 'deal.remedy', deal: d.id, yes: false } }] }); return; } }
  if (mine(d)) mail(S, d, { from: FIRMS.law[hash(d.id) % FIRMS.law.length], subj: `${co.name}: blocked`, body: `The court has enjoined the merger. The judge quoted your presentation twice, once approvingly. ${d.moe && d.signed ? `The agreement makes ${S.cos[d.by].name} pay for the attempt: ${money(equalFee(S, d))}.` : d.signed ? 'The agreement makes you pay for the attempt.' : ''}` });
  drop(S, d, 'blocked by the agencies', { fee: 'reverse', key: 'antitrust_block' });
}
function fixFor(S, d) { // what has to go: the overlapping division, or half of it if that is the whole company
  const co = S.cos[d.tgt], s = co.segs.filter((x) => x.ind === d.anti.ind).sort((x, y) => y.rev - x.rev)[0] || co.segs[0], f = co.segs.length > 1 ? 1 : .45; const worth = segWorth(S, co, s) * f; return { seg: s.id, f, name: s.name, worth, px: worth * .86 };
}
function remedy(S, d, yes) { const h = d.hsr; if (yes) { h.status = 'cleared'; h.fix = true; note(S, d, `Consent decree: sell ${fixFor(S, d).name}.`); wire(S, d, 'antitrust_clear', { imp: 2, facts: { fix: true } }); } else { h.status = 'litigating'; h.day = S.day + rint(S, 75, 100); note(S, d, 'Litigating with the agency.'); } }
function divest(S, d) { // carry out the consent decree just before closing
  const co = S.cos[d.tgt], f = fixFor(S, d), s = co.segs.find((x) => x.id === f.seg); let id = s.id;
  if (f.f < 1) { const part = { ...s, id: uid(S, 's'), rev: s.rev * f.f }; s.rev *= 1 - f.f; co.segs.push(part); id = part.id; }
  sellSegment(S, co, id, null, f.px); d.hsr.fix = false; note(S, d, `${f.name} sold for ${money(f.px)} under the decree.`);
}

// ---------- closing ----------
const raise = (S, t) => { const own = t.label === 'Seller note', D = issueDebt(S, S.cos[t.at], { ...t, use: 'out', force: true, name: own ? `Seller Note due ${+S.start.slice(0, 4) + Math.floor((S.day + t.T * DAYS_YR) / DAYS_YR)}` : null }, t.q); if (own) Object.assign(D, { callPrem: 0, callDay: S.day }); return D; };
export const stays = (P) => (P.roll > 0 ? P.roll / (P.roll + P.cheque) : 0); // the part of the company a seller keeps who leaves some of the price in it. Not the part of the price: most of that is borrowed
// Every old share is cancelled or bought, and then what the seller leaves in buys new ones beside the buyer's, at the buyer's price.
function rollIn(S, d, P) { const B = S.cos[d.tgt], q = B.shares * stays(P); if (q > 0) transferShares(S, d.by, d.sell || 'FAM', B, q, P.roll / q, 'deal'); }
function settleCalled(S, P) { // pay off, or renew, everything the change of control accelerated
  const due = P.refi.filter((r) => S.debts[r.id] && !['ports', 'stays'].includes(r.how)).map((r) => [S.debts[r.id], r]);
  for (const [D, r] of due) { if (D.face > 0) reduceDebt(S, D, D.face, r.px); if (r.how === 'cancel' && S.debts[D.id]) removeDebt(S, D); }
  for (const [D, r] of due) if (r.how === 'amend') { // the revolver is renewed last, with a covenant set off the new leverage
    const co = S.cos[D.co]; spent(S, co.id, r.fee); D.mat = S.day + 1300; D.name = `Revolver due ${+S.start.slice(0, 4) + Math.floor(D.mat / DAYS_YR)}`; D.docs = { ...genDocs(S, co, 'RCF'), cov: { max: sig(Math.max((vitals(S, co).lev || 3) * 1.35 + .6, 3.5), 2), spring: true } };
  }
}
function affiliateLoan(S, by, co, amt) { // the acquirer stands in for lenders who have left the building
  addDebt(S, co, { kind: 'TL', name: 'Affiliate Term Loan', rank: RANK.L1, face: amt, mat: S.day + 1300, fix: true, cpn: sig(yld(S, 5) + .06, 3), docs: genDocs(S, co, 'TL'), holders: { [by]: amt } }); cash(S, by, -amt, isCo(S, by) ? 'inv' : 'deal'); cash(S, co.id, amt, 'debt');
}
// A person ends up with every share. The target redeems what its own borrowing covers (`budget`); the
// buyer pays for the rest. Short sellers are bought in at the deal price first.
function sweepOut(S, co, by, px, budget) {
  for (const k in S.ents) { const p = S.ents[k].port.eq[co.id]; if (p && p.q < 0) { const q = p.q; moveShares(S, k, co, -q, px); cash(S, k, q * px, 'trade'); } }
  let left = budget; const others = () => Object.keys(co.holders).filter((k) => k !== by).sort((a, b) => co.holders[b] - co.holders[a]);
  for (const k of others()) if (left > 1e-9) left -= retireShares(S, co, Math.min(co.holders[k], left / px), px, k) * px;
  if (left > 1e-9) left -= retireShares(S, co, Math.min(publicFloat(co), left / px), px) * px;
  for (const k of others()) transferShares(S, k, by, co, co.holders[k], px, 'deal');
  const f = publicFloat(co); if (f > 1e-12) transferShares(S, 'PUB', by, co, f, px, 'deal');
}
function heirs(S, B, A) { // whatever B owned, ran, sued or was sued by now belongs to A
  for (const id of S.order) { const c = S.cos[id]; if (c.status === 'dead') continue; if (c.par === B.id) c.par = A.id; if (c.boardBy === B.id) c.boardBy = root(S, A.id); if (c.ctrl === B.id || c.boardBy === root(S, A.id) || c.holders[A.id]) refreshControl(S, c); }
  for (const s of S.suits) if (s.status === 'open') { if (s.dft === B.id) s.dft = A.id; if (s.plf === B.id) s.plf = A.id; if (s.co === B.id) s.co = A.id; } A.legal = (A.legal || 0) + (B.legal || 0);
}
function closeFull(S, d, P) {
  HG.keepTop(S, S.cos[d.tgt]);
  const B = S.cos[d.tgt], A = isCo(S, d.by) ? S.cos[d.by] : null, by = d.by, v = P.v, own0 = pos(S, by, B.id), suit = d.agreed ? { p: 0, amt: 0 } : fairness(S, d), ours = { deal: d, marks: H.bidMarks?.(S, d) }, sellers = Object.keys(B.holders), M = d.moe ? equalBefore(S, d, A, B) : null; let left = B; const brings = A && d.root === 'P' && B.ctrl === 'P' ? (groupStake(S, 'P', B) * B.shares - own0) * (standalone(S, B) - P.eqCash / Math.max(P.Q, 1e-9)) : 0; // what the bidder's own swaps and options settle at, worked out before the shares change hands
  for (const x of S.deals.filter((y) => y.by === B.id)) drop(S, x, 'the bidder was itself acquired', { mute: true });
  S.orders = S.orders.filter((o) => o.co !== B.id); B.flow = 0; B.px = v;
  for (const t of P.tranches) raise(S, t);
  if (!A) {
    settleCalled(S, P); spent(S, B.id, P.chute + P.adv + P.ins); const net = P.eqCash - P.cheque - P.roll; // what the target contributes to its own purchase
    if (net < 0) { cash(S, by, net, 'deal'); cash(S, B.id, -net, 'eqiss'); } sweepOut(S, B, by, v, Math.max(0, net)); if (net < 0) S.ents[by].port.eq[B.id].cost -= net; if (P.roll > 0) rollIn(S, d, P); // capital paid in is part of the cost
    goPrivate(S, B, ours); B.par = null; B.boardBy = null; B.def.pill = 0; if (P.debt > 0) { B.mg.lev = Math.max(B.mg.lev, sig((P.pf.lev1 || 0) * .85, 3)); if (isAI(S, d)) B.tag = 'lbo'; } refreshControl(S, B);
  } else {
    if (d.stock) exchangeShares(S, B, A, d.stock.ratio, d.cash, A.id); else cashOutEquity(S, B, v, A.id); cash(S, A.id, -P.Q * d.cash, 'ma');
    if (d.keep) {
      moveShares(S, A.id, B, B.shares - own0, v); if (P.bridge > 1e-6) affiliateLoan(S, A.id, B, P.bridge); settleCalled(S, P); spent(S, B.id, P.chute); spent(S, A.id, P.adv + P.ins);
      goPrivate(S, B, ours); B.par = A.id; B.boardBy = null; B.def.pill = 0; refreshControl(S, B);
    } else {
      const p = A.port.eq[B.id], basis = p ? p.cost : 0; if (p) moveShares(S, A.id, B, -p.q, p.cost / p.q, { noTax: true }); // the toehold is cancelled and becomes goodwill
      const both = sameTrade(A, B);
      absorb(S, A, B, P.eqv + basis); settleCalled(S, P); spent(S, A.id, P.chute + P.adv); killCompany(S, B, { ...ours, kind: !d.stock ? 'cash' : d.cash > 0 ? 'mixed' : 'stock', px: v, cash: d.cash, conv: d.stock ? { co: A.id, ratio: d.stock.ratio, cash: d.cash } : null }); if (M) equalAfter(S, d, A, B, M); heirs(S, B, A);
      scale(A, both); left = A;
    }
    refreshControl(S, A); if (brings > 0) putIn(S, A, brings); // his own business, for less than it is worth in money: the rest of it is a contribution
  }
  if (B.top) HG.payTop(S, B, v); if (left.ctrl !== 'P') mark(S, left); markAll(S, [left.id, B.id, by, ...sellers].filter((k) => S.cos[k]?.status !== 'dead')); // the price on the screen is what it is worth now, not what it was worth to somebody bidding for it
  if (suit.kin) { drained(S, d.root, suit.kin.g, suit.kin.dev); answer(S, d.root, suit.kin, suit.kin.under ? `sold ${B.name} inside the group at ${fpx(v)} a share` : `bought ${B.name} from its own controller at ${fpx(v)} a share`, { [B.id]: left.id }); }
  if (B.pv) H.onBought?.(S, B, d, P); if (d.agreed) return; // whoever owned all of it has signed, so nobody is left to be appraised
  if (chance(S, suit.p) && suit.amt > .25) LEGAL.fileSuit?.(S, { kind: d.freeze || d.board === 'own' ? 'fairness' : 'appraisal', plf: 'PUB', dft: by, co: left.id, amt: sig(suit.amt, 4), merit: suit.merit, days: rint(S, 180, 420), title: `In re ${B.name} Stockholders Litigation` });
}
function closePartial(S, d, P, z) { // a majority, scaled back pro rata. The company stays listed under new management
  HG.keepTop(S, S.cos[d.tgt]);
  const B = S.cos[d.tgt], by = d.by, v = P.v, L = blocs(S, d, 'tender').filter((b) => !b.own), f = Math.min(1, P.Q / Math.max(tally(L, z), 1e-9)); let need = P.Q;
  const had = B.top ? groupStake(S, 'P', B) : 0; for (const t of P.tranches) raise(S, t); if (P.bridge > 1e-6) affiliateLoan(S, by, B, P.bridge); settleCalled(S, P); spent(S, B.id, P.chute); spent(S, by, P.adv);
  for (const b of L) { const s = says(b, z) * f; if (s > 0) for (const k of Object.keys(B.holders)) if (root(S, k) === b.id) { const q = Math.min(B.holders[k] * s, need); if (q > 1e-9) { transferShares(S, k, by, B, q, v, 'deal'); need -= q; } } }
  need = Math.min(need, publicFloat(B)); if (need > 1e-9) transferShares(S, 'PUB', by, B, need, v, 'deal');
  if (had > .5 && groupStake(S, 'P', B) <= .5) HG.payTop(S, B, v, 1 - groupStake(S, 'P', B) / had);
  B.boardBy = d.root; B.def.pill = 0; refreshControl(S, B);
}
// A private company is sold at a price for the business. What it owes, less what it has, comes off that on the day of the closing and not on the day of the signing, so nobody gains by paying a bill early.
export const netOf = (S, co) => { const k = capital(S, co); return k.D - (k.V - k.EV); };
function trueUp(S, d) { const B = S.cos[d.tgt], t = d.terms, eq = Math.max(.6 * t.eq, Math.min(1.4 * t.eq, t.ev - netOf(S, B))); if (Math.abs(eq - t.eq) > .005) note(S, d, `Settled up for debt and cash: ${money(eq)} for the shares, ${money(t.eq)} at the signing.`); t.eq = eq; d.px = d.cash = sig(Math.max(eq - (t.earn || 0), .01) / B.shares, 7); }
// The plan a closing would run on today. The package was sized on the day of the letter. A stranger's lenders size it again if it no longer reaches, and so do those of a merger of equals, where he never chose an amount.
function funds(S, d) { const P = finPlan(S, d, { soft: true }); if ((isAI(S, d) || d.moe) && (!P.ok || P.gap > 1e-6)) { const alt = finPlan(S, { ...d, debt: null }, { soft: true }); if (alt.ok && alt.gap <= 1e-6) { alt.resized = true; return alt; } } return P; }
const lacking = (S, d, P) => (P.ok ? `${who(S, d)} is ${money(P.gap)} short of the ${money(P.cheque)} due` : P.why);
function afford(S, d) { // once a week between the signing and the closing: whether the money is there, told while something can still be done about it
  const P = funds(S, d), B = S.cos[d.tgt], ok = P.ok && P.gap <= 1e-6; if (ok) { if (d.lack) { delete d.lack; note(S, d, 'The money for the closing is there again.'); } return; } const new_ = !d.lack; d.lack = { gap: P.ok ? P.gap : 0, why: lacking(S, d, P) }; if (!new_) return; note(S, d, `Not paid for yet: ${d.lack.why}`);
  if (!d.told) { d.told = S.day; mail(S, d, { subj: `${B.name}: the closing is not paid for`, body: `If it closed today it could not. ${d.lack.why}. ${P.called > .1 ? `Lenders may ask for ${money(P.called)} when it closes, and new loans no longer cover that. ` : ''}There is time to put it right: ${S.cos[d.by].name} can sell new shares, a division, or pay something off. New shares sold below the market raise the ratio, so that ${of_(B.name)} holders lose nothing by them. If the money is still missing on the day, we can postpone three times, and then it costs ${money(exitFee(S, d))}.`, acts: [{ label: `Run ${S.cos[d.by].name}`, act: { type: 'ui.go', to: ['empire', d.by] } }] }); }
}
function tryClose(S, d, z = 0) { // money first, then paper, then champagne. Returns true if the deal is done
  const B = S.cos[d.tgt], wait = (n) => { if (d.kind === 'tender' && d.stage === 'open') d.exp = S.day + n; else d.close = S.day + n; return false; };
  if (LMT.lmtActive?.(S, B.id)) return wait(5); if (d.terms) trueUp(S, d);
  let P = funds(S, d); if (P.debt !== d.debt && P.resized) d.debt = P.debt;
  const short = !P.ok || P.gap > 1e-6;
  if (short) {
    d.miss = (d.miss || 0) + 1; const cause = lacking(S, d, P); note(S, d, `Closing postponed: ${cause}`);
    if (d.miss > 3) { if (mine(d)) mail(S, d, { subj: `${B.name}: the financing has failed`, body: `${cause}. ${d.signed && !inHouse(S, d) ? d.moe ? `The agreement puts a price on that: ${money(exitFee(S, d))}, if ${who(S, d)} has it.` : 'The agreement calls this a reverse termination event. The rest of us call it four per cent.' : 'The offer lapses.'}` }); const empty = P.ok && d.announced && !excuse(S, d); drop(S, d, 'financing failed', { fee: 'reverse' }); if (empty) walked(S, d); return false; } // no money of its own is the bidder's doing, as closed lenders are not
    if (d.miss === 1 && mine(d)) mail(S, d, { subj: `${B.name} cannot close`, body: `${cause}. We have bought you five trading days, and can do so twice more. After that ${d.signed && !inHouse(S, d) ? `${d.moe ? 'the fee' : 'the reverse fee'} of ${money(exitFee(S, d))} is due` : 'the offer lapses'}.` }); return wait(5);
  }
  if (d.hsr?.fix) { divest(S, d); P = funds(S, d); if (P.resized) d.debt = P.debt; }
  const full = d.pct === 1, tk = tok(S, d), fx = { ...dealFacts(S, d), debt: P.debt > 0, listed: B.status === 'public' }, losers = dealsOn(S, B.id).filter((x) => x !== d), before = d.gv && d.stock && !d.moe ? EQ.afterwards(S, d) : null, wasMine = groupStake(S, 'P', B), pay = pos(S, 'P', B.id) * P.v, sh0 = B.shares; if (B.pv && pay > 0 && d.root !== 'P') H.onSold?.(S, pay);
  quietly(() => (full ? closeFull(S, d, P) : closePartial(S, d, P, z))); seen(S, B, d.root); d.paid = P.eqv; if (P.debt > 0 && B.status !== 'dead') B.rat = Math.max(B.rat, shadowNotch(S, B)); // agencies re-rate a buyout on the day the debt is drawn
  if (d.moe) equalNews(S, d, 'closed'); else news(S, d.kind === 'tender' ? 'tender_success' : 'merger_close', tk, { cos: S.cos[d.by] ? [B.id, d.by] : [B.id], imp: front(S, d), facts: fx });
  for (const x of losers) { const f = x.signed && x.kind !== 'proxy' ? breakFee(S, x, d, sh0) : null; x.signed = null; if (mine(x) && x.kind !== 'proxy') mail(S, x, { subj: `${B.name} is gone`, body: `${who(S, d)} has closed at ${fpx(P.v)}. Your offer no longer has anything to be an offer for.${f ? ` You had an agreement. ${feeSaid(S, f, x, d)}` : ''}` }); if (x.kind === 'proxy') finish(S, x, 'dead', 'moot'); else drop(S, x, 'lost to another bidder', { mute: true }); }
  finish(S, d, 'done', d.moe ? `merged, ${sig(d.stock.ratio, 4)} shares for one` : `closed at ${fpx(P.v)}`);
  if (d.moe) equalDone(S, d, P); else if (before?.runs0 && S.cos[d.by].ctrl !== 'P') paidWithControl(S, d, P, before); else if (mine(d)) mail(S, d, { subj: `${B.name} is yours`, body: `Paid: ${money(P.eqv)} for the equity${P.called > .1 ? `, ${money(P.called)} to lenders with change-of-control rights` : ''}, and ${money(P.adv + P.finFee)} to people who watched. ${P.cheque > 0 ? `${money(P.cheque)} of it was cash from ${d.by === 'P' ? 'you' : who(S, d)}. ` : ''}${P.pf.lev1 ? `Leverage is ${mult(P.pf.lev1)} and interest is covered ${P.pf.cov1 ? mult(P.pf.cov1) : 'amply'}. ` : ''}${full ? `The keys are with the receptionist, who has been told.${before && before.pct0 - before.pct1 > .005 ? stillRuns(S, d, before) : ''}` : `You hold ${fpct(groupStake(S, 'P', B))} and the public holds the rest, which gives them the right to complain. A merger would remove them.`}${B.pv?.paid && B.status !== 'dead' ? `\n\nIt is carried at ${money(B.px * pos(S, d.by, B.id))} from today, against the ${money(P.cheque + P.launch)} it has cost ${d.by === 'P' ? 'you' : who(S, d)}. The difference is the premium and the fees. A buyer will pay a premium again, in full from ${+S.start.slice(0, 4) + Math.floor((S.day + 2.75 * DAYS_YR) / DAYS_YR)}. Until then what you have is the business, and what you make of it.` : ''}`, ...(B.pv?.paid && B.status !== 'dead' ? { acts: [{ label: 'Run it', act: { type: 'ui.go', to: ['empire', B.id] } }] } : {}) });
  else if (wasMine > .004 && full && root(S, B.id) !== 'P') mail(S, d, { subj: `${B.name}: paid out`, pause: false, body: `${who(S, d)} has closed. ${pay > 0 && !d.stock ? `${money(pay)} has been credited to your account at ${fpx(P.v)} a share.` : `Your shares have been exchanged on the agreed terms.`}` });
  return true;
}

const stillRuns = (S, d, R) => { const A = S.cos[d.by], s = groupStake(S, 'P', A); return A.ctrl === 'P' ? `\n\nYour group has ${fpct(s, 0)} of ${A.name}, was ${fpct(R.pct0, 0)}. You still run it${s > .5 ? '' : `, while ${fpct(RULES.proxyStake, 0)} of the shares is behind you`}.` : ''; };
function paidWithControl(S, d, P, R) { // he bought it in shares of his company, and there were too many of them
  const A = S.cos[d.by], B = S.cos[d.tgt], top = R.boss1 && R.big; mail(S, d, { cos: [d.tgt, A.id], subj: `${B.name}: bought, and ${A.name} no longer yours to run`, body: `${A.name} paid ${money(P.eqv)}, ${P.eqCash > 0 ? 'part of it' : 'all of it'} in new shares. ${of_(B.name)} holders have ${fpct(R.theirs, 0)} of ${A.name}, and your group ${fpct(groupStake(S, 'P', A), 0)} of the votes. ${top ? `${top.name} has more than half and runs it.` : 'You no longer run it, nor what it has bought.'}${P.called > .1 ? ` Lenders with change-of-control rights were paid ${money(P.called)}.` : ''} The advisers took ${money(P.adv + P.finFee)}.` });
}

// ---------- counting ----------
// The meeting of the company that pays in shares. True if they agree, or were never asked.
function ownSay(S, d) {
  const w = ownVote(S, d); if (!w.needed || d.countA != null) return true; const A = S.cos[d.by], co = S.cos[d.tgt], f = w.settled ? Math.max(w.exp, w.own) : ballot(ownBlocs(S, d), rndn(S)); d.countA = f; if (f > .5) { note(S, d, `${A.name}'s own holders agreed, with ${fpct(f, 0)} of the votes cast.`); return true; }
  note(S, d, `${A.name}'s own shareholders voted no.`); const fee = d.signed && !inHouse(S, d) && !d.moe ? exitFee(S, d) : 0; mail(S, d, { subj: `${A.name}: your own holders said no`, body: `They were asked because it would have issued ${fpct(w.issued, 0)} of what it has outstanding, and ${fpct(f, 0)} of the votes cast were for it. You had ${fpct(w.own, 0)} of the shares. ${fee > 0 ? `The agreement with ${co.name} makes ${A.name} pay ${money(fee)} for that.` : 'Nobody is owed a fee.'} They do not mind growing. They minded the price.` });
  drop(S, d, `${A.name}'s shareholders voted it down`, { fee: d.moe ? null : 'reverse' }); return false;
}
function holdVote(S, d) {
  const co = S.cos[d.tgt], own = groupStake(S, d.root, co); let L = blocs(S, d, 'vote'), base = co.shares; if (d.mom) { L = L.filter((b) => !b.own); base *= 1 - own; }
  const f = needsVote(S, d) ? tally(L, rndn(S)) / base : 1, A = d.stock && S.cos[d.by]; d.count = f;
  if (A && !A.ctrl && d.stock.ratio * co.shares > .2 * A.shares && chance(S, clamp(.02 + .4 * (offerVal(S, d) / fairPx(S, co) - 1.1), .01, .35))) { note(S, d, `${A.name}'s own shareholders voted no.`); return void drop(S, d, `${A.name}'s shareholders voted it down`, { fee: 'reverse' }); }
  if (d.gv && f > .5 && !ownSay(S, d)) return;
  if (f > .5) { d.stage = 'close'; d.close = S.day + 3; note(S, d, `Shareholders approved, ${fpct(Math.min(f, 1), 0)} in favour.`); return; }
  note(S, d, `Vote failed with ${fpct(f, 0)}.`); if (mine(d)) mail(S, d, { subj: `${co.name}: the vote is lost`, body: `Only ${fpct(Math.floor(f * 1000) / 1000, Math.abs(f - .5) < .02 ? 1 : 0)} of the ${d.mom ? 'minority' : 'shares outstanding'} voted in favour, and more than half was needed. Nobody owes anybody a fee. ${d.moe ? 'Its holders did not think the two were worth more together.' : 'The holders appear to believe there is more where that came from.'}` }); drop(S, d, 'shareholders voted no');
}
function expiry(S, d) {
  const co = S.cos[d.tgt], h = d.hsr; if (h && !['cleared', 'exempt'].includes(h.status)) { d.exp = Math.max(S.day + 3, h.day + 1); note(S, d, 'Extended: antitrust review still open.'); return; }
  const z = rndn(S), f = tally(blocs(S, d, 'tender'), z) / co.shares, enough = f >= d.min, pill = pillBlocks(co, d); d.count = f; note(S, d, `${fpct(f, 0)} in hand at expiry; ${fpct(d.min, 0)} needed.`);
  if (enough && d.gv && !ownSay(S, d)) return;
  if (enough && !pill) return void tryClose(S, d, z);
  if (enough) { // shareholders have spoken and the pill is still in the way. Courts notice this eventually, and so do directors
    d.press = (d.press || 0) + .6; if (co.ctrl !== 'P' && chance(S, boardView(S, d, true).odds)) { note(S, d, 'The board gave way and redeemed the rights.'); boardSays(S, d, true); return void tryClose(S, d, z); }
  }
  const fight = S.deals.some((x) => x.kind === 'proxy' && x.tgt === co.id && x.root === d.root); if (!fight) d.ext = (d.ext || 0) + 1; // the offer waits for the election
  if (d.ext > (d.extMax || 3)) { if (mine(d)) mail(S, d, { subj: `${co.name}: the offer lapses`, body: `${fpct(f, 0)} of the shares were tendered and are being returned. ${pill ? 'The pill did its job.' : 'The rest preferred to wait for someone more generous.'}` }); return void drop(S, d, pill ? 'the pill held' : 'too few shares tendered'); }
  d.exp = S.day + RULES.extendDays;
  if (mine(d)) { const top = dealsOn(S, co.id).filter((x) => x !== d && x.kind !== 'proxy' && x.announced !== false && offerVal(S, x) > offerVal(S, d)).sort((a, b) => offerVal(S, b) - offerVal(S, a))[0], px = sig(top ? offerVal(S, top) * 1.04 : d.px * 1.06, 4); mail(S, d, { subj: `${co.name}: ${fpct(f, 0)} tendered`, body: `${top ? `${who(S, top)} is offering ${fpx(offerVal(S, top))} against your ${fpx(d.px)}. Top it, or leave. ` : ''}${enough ? `You have the shares. You do not have the board, and the rights plan makes the first useless without the second. Each expiry like this one makes the directors' position harder to explain.` : `You need ${fpct(d.min, 0)}. The odds at this price for next time are ${fpct(tenderOdds(S, d).odds, 0)}.`} The offer has been extended ${RULES.extendDays} trading days, for the ${['first', 'first', 'second', 'third', 'latest'][Math.min(4, d.ext || 0)]} time. Arbitrageurs are patient, but they charge for it.`,
    acts: [{ label: `Raise to ${fpx(px)}`, act: { type: 'deal.raise', deal: d.id, px } }, ...(enough && groupStake(S, 'P', co) >= RULES.proxyStake ? [{ label: 'Fight for the board', act: { type: 'deal.proxy', co: co.id } }] : []), { label: 'Withdraw', tone: 'bad', act: { type: 'deal.drop', deal: d.id } }] }); }
  else if (!enough && !bidderReacts(S, d, 'short')) return; else if (d.ext >= 2 && chance(S, .35)) drop(S, d, 'too few shares tendered');
}

// ---------- proxy fights ----------
function startProxy(S, d) {
  const co = S.cos[d.tgt], cost = proxyCost(co), own = groupStake(S, d.root, co), seat = peek(S, 'seats')[co.id]; if (purse(S, d.by) < cost * .6) return { ok: false, msg: `The solicitors want ${money(cost * .6)} in advance.` };
  Object.assign(d, { id: uid(S, 'd'), cost, announced: true, signed: null, flow0: co.flow, vote: Math.max(S.day + rint(S, 45, 60), seat?.root === d.root ? seat.next : 0) }); d.exp = d.vote; spent(S, d.by, cost * .6); spent(S, co.id, Math.min(cost * 1.2, Math.max(0, co.cash))); S.deals.push(d); d.odds = voteOdds(S, d).odds; sway(S, co, 'proxy', .015, {}, d.by); remark(S, co); note(S, d, `Slate nominated with ${fpct(own)} behind it.`);
  news(S, 'proxy_start', { co: co.name, who: who(S, d), ceo: co.ceo.name, pct: fpct(own) }, { cos: [co.id], imp: mine(d) || co.ctrl === 'P' ? 3 : 1, facts: { stag: !!co.def.stag } });
  const s = groupStake(S, 'P', co); if (!mine(d) && (co.ctrl === 'P' || s > .01)) mail(S, d, { from: who(S, d), subj: `${co.ctrl === 'P' ? 'Your board at' : 'The election at'} ${co.name}`, exp: d.vote, body: co.ctrl === 'P' ? `${who(S, d)} holds ${fpct(own)} and has nominated a slate to replace your directors. You run the company with ${fpct(s)} of the votes. The meeting is in ${d.vote - S.day} trading days, and as things stand they would win ${fpct(d.odds, 0)} of the time. A higher share price would help. So would more shares.` : `${who(S, d)} asks for your ${fpct(s)} at the meeting in ${d.vote - S.day} trading days. The board asks for the same thing, more quietly.`,
    acts: co.ctrl === 'P' ? [] : [{ label: 'Vote for change', act: { type: 'deal.tenderShares', deal: d.id, yes: true } }, { label: 'Vote with the board', act: { type: 'deal.tenderShares', deal: d.id, yes: false } }] });
  return { ok: true, id: d.id, deal: d, msg: `Slate nominated at ${co.name}. The meeting is in ${d.vote - S.day} trading days; ${money(cost)} should cover the envelopes.` };
}
function countBallots(S, d) {
  const co = S.cos[d.tgt], M = mem(S), f = ballot(electorate(S, d), rndn(S)), own = groupStake(S, d.root, co), tk = { co: co.name, who: who(S, d), ceo: co.ceo.name, pct: fpct(f, 0) }, imp = mine(d) || co.ctrl === 'P' ? 3 : 1; d.count = f; spent(S, d.by, Math.min(d.cost * .4, Math.max(0, S.cos[d.by] ? S.cos[d.by].cash : purse(S, d.by))));
  if (f <= .5) { news(S, 'proxy_loss', tk, { cos: [co.id], imp }); finish(S, d, 'dead', `lost with ${fpct(f, 0)}`); if (mine(d)) mail(S, d, { subj: `${co.name}: you lost the vote`, body: `${fpct(f, 0)} for your slate. ${co.ceo.name} thanked shareholders for their engagement and looked directly at yours.` }); return; }
  const seat = M.seats[co.id], half = co.def.stag && !(seat?.root === d.root);
  news(S, 'proxy_win', tk, { cos: [co.id], imp, facts: { all: half ? false : co.def.stag ? null : true } }); const back = Math.min(d.cost, Math.max(0, co.cash)); if (back > 0) { spent(S, co.id, back); cash(S, d.by, back, S.cos[d.by] ? 'other' : 'deal'); if (S.cos[d.by]) S.cos[d.by].qx.one += back; } // the winners vote themselves their expenses
  if (half) M.seats[co.id] = { root: d.root, n: 1, next: S.day + RULES.meeting, d: S.day }; else { delete M.seats[co.id]; co.boardBy = d.root; }
  finish(S, d, 'done', `won with ${fpct(f, 0)}`); if (!half) refreshControl(S, co); const ran = co.ctrl === d.root;
  if (mine(d)) mail(S, d, { subj: `${co.name}: you won`, body: half ? `${fpct(f, 0)} of the vote, and one class of directors out of three. They will be given a smaller room. The seat is yours while your group holds ${fpct(RULES.proxyStake, 0)} of the shares. The next annual meeting is a year away, and winning it gives you the majority. The court will not let anyone hurry it.` : ran ? `${fpct(f, 0)} of the vote. The board is yours for as long as your group holds ${fpct(RULES.proxyStake, 0)}, the rights plan is yours to redeem, and your expenses have been reimbursed by a unanimous vote of the people you just appointed.` : `${fpct(f, 0)} of the vote, but with ${fpct(own)} of the shares you cannot hold the chair.` });
}

// ---------- greenmail ----------
// The board buys out one shareholder to be rid of him. Half the profit on stock held under two years
// goes to the Treasury as an excise tax (IRC 5881), before the ordinary tax on the same gain. The section wants a tender offer made or threatened as well, and one that not everybody was made: whoever
// asks a board to pay him to leave has threatened one, and says so in the letter.
export function previewGreenmail(S, coId, as = 'P', px = null) {
  const co = S.cos[coId], e = ent(S, as), no = (why) => ({ ok: false, why, msg: why }); if (!co || !e) return no('One of the parties does not exist.'); if (co.status !== 'public') return no(`${co.name} is not listed, and cannot be embarrassed in the usual way.`);
  const q = pos(S, as, co.id), r = root(S, as), s = groupStake(S, r, co), p = e.port.eq[co.id]; if (!(q > 0)) return no(`You own no ${co.name} to sell back.`);
  if (co.ctrl === r) return no('You would be paying yourself a premium with other people\'s money. There is a word for that, and several statutes.'); if (co.ctrl) return no(`${nameOf(S, co.ctrl)} controls ${co.name} and does not scare at this price.`); if (s < .03) return no(`${fpct(s)} is a shareholding, not a threat.`);
  const g = peek(S, 'gm')[co.id], std = g && g.root === r && g.exp >= S.day ? g : null; if (px != null && !(num(px) && px > 0)) return no('That is not a price.');
  const ask = sig(std ? std.px : px ?? co.px * 1.09, 5), prem = ask / co.px - 1, amt = q * ask, spare = Math.max(0, co.cash - minCash(co) * 1.5), borrow = Math.max(0, amt - spare) * 1.03, loan = borrow > 0 ? quoteDebt(S, co, { kind: 'TL', fix: false, rank: RANK.L1, amt: borrow, T: 5, use: 'out' }) : null, afford = !loan || loan.ok;
  const war = S.deals.some((d) => d.tgt === co.id && d.root === r), rep = r === 'P' ? (S.ents.P.rep ?? 50) : 50, x = 9 * (s - .07) + (war ? 1.3 : -.2) + 1.6 * (co.ceo.loyal - .5) - .5 * usual(co) + (co.def.pill && !war ? -.4 : 0) - 13 * Math.max(0, prem - .05) - (rep - 50) / 100; // boards that know they could defend themselves pay less
  const gain = q * ask - p.cost, held = S.day - p.day, excise = held < RULES.greenmailHold ? RULES.greenmailTax * Math.max(0, gain) : 0, odds = !afford ? 0 : std ? 1 : clamp(lgt(x), .01, .92);
  return { ok: afford, why: afford ? null : `${co.name} cannot raise ${money(amt)} to pay you.`, msg: afford ? `${fpct(odds, 0)} chance the board pays ${money(amt)}.` : `${co.name} cannot raise ${money(amt)} to pay you.`, q, px: ask, premium: prem, amount: amt, odds, standing: !!std, gain, held, excise, net: amt - excise, netVsMarket: amt - excise - q * co.px, fromCash: Math.min(amt, spare), borrow, loan, standstill: S.day + RULES.standstill,
    warnings: [`You and everything you control may not buy ${co.name} for two years.`, ...(excise > 0 ? [`Excise tax of ${money(excise)}: half the gain, because the shares were held under two years, a bid is what you threaten, and nobody else is offered the price. Ordinary tax applies as well.`] : []), 'The other shareholders are not offered this price and will say so.'] };
}
function paidOff(S, coId, why) { for (const m of S.inbox) if (!m.done && m.acts?.some((x) => x.act?.type === 'deal.greenmail' && x.act.co === coId)) Object.assign(m, { done: true, lapsed: true, result: why }); } // the offer in the letter has been dealt with, or is gone
function payGreenmail(S, co, as, px, G) {
  const r = root(S, as), M = mem(S); if (G.loan) issueDebt(S, co, { kind: 'TL', fix: false, rank: RANK.L1, amt: G.borrow, T: 5, use: 'out' }, G.loan); quietly(() => retireShares(S, co, G.q, px, as)); if (G.excise > 0) cash(S, as, -G.excise, 'tax');
  (M.still[co.id] ||= {})[r] = { until: S.day + RULES.standstill, s: groupStake(S, r, co) }; delete M.gm[co.id]; M.sour[`${r}:${co.id}`] = 1; for (const d of S.deals.filter((x) => x.tgt === co.id && x.root === r)) if (d.kind === 'proxy') finish(S, d, 'dead', 'bought off'); else drop(S, d, 'bought off', { mute: true });
  co.flow -= .04; remark(S, co); seen(S, co, r); news(S, 'greenmail', { co: co.name, who: nameOf(S, as), amt: money(G.q * px), px: fpx(px) }, { cos: [co.id], imp: r === 'P' ? 3 : 2 });
}

// ---------- defences ----------
const topDeal = (S, co) => dealsOn(S, co.id).filter((d) => d.kind !== 'proxy').sort((a, b) => offerVal(S, b) - offerVal(S, a))[0] || null;
const loanFor = (S, co, amt) => { const spare = Math.max(0, co.cash - minCash(co) * 1.5), b = Math.max(0, amt - spare) * 1.03; return b > 0 ? { amt: b, sp: { kind: 'TL', fix: false, rank: RANK.L1, amt: b, T: 6, use: 'out' }, q: quoteDebt(S, co, { kind: 'TL', fix: false, rank: RANK.L1, amt: b, T: 6, use: 'out' }) } : null; };
export function previewDefend(S, coId) { // [{how, label, ok, why, cost, effect}] for every defence in the book
  S = street(S, coId); const co = S.cos[coId]; if (!co || co.status !== 'public') return []; const d = topDeal(S, co), bid = d ? offerVal(S, d) : 0, big = [...co.segs].sort((a, b) => segEV(S, b) - segEV(S, a))[0], worth = segWorth(S, co, big);
  const q = Math.min(co.shares * .15, publicFloat(co) * .3), px = Math.max(co.px * 1.08, bid * 1.01), L = loanFor(S, co, q * px), A = d && S.cos[d.by], own = d ? groupStake(S, d.root, co) : 0, out = [];
  const add = (how, label, ok, why, cost, effect, x = {}) => out.push({ how, label, ok, why: ok ? null : why, cost, effect, ...x });
  const struck = S.day - (co.def.court ?? -999); add('pill', 'Adopt a rights plan', !co.def.pill && struck >= RULES.repill, co.def.pill ? `${co.name} already has one, at ${fpct(co.def.pill, 0)}.` : `A court made ${co.name} redeem the last one ${struck} trading days ago. A judge who meets it again inside a year will want to know why.`, .4, `Anyone crossing ${fpct(.15, 0)} without permission sees every other holder receive a free share per share: a 15% stake becomes ${fpct(.15 / 1.85)}, and loses ${fpct(1 - 1 / 1.85, 0)} of its value.`, { trigger: .15 });
  const swallowed = late(co, co.ctrl, peek(S, 'stk')[co.id]?.[co.ctrl]); add('redeem', 'Redeem the rights plan', !!co.def.pill && !swallowed, swallowed ? 'The rights were triggered before you had the board. They cannot be redeemed now, only cured.' : 'There is no pill to redeem.', 0, 'Clears the way for a tender, or for your own buying.');
  add('knight', 'Look for a white knight', !!d && !peek(S, 'knight')[co.id], d ? 'The bankers are already telephoning.' : 'Nobody needs rescuing.', .5, 'Bankers call friendlier buyers. If one exists it will appear within three weeks, at a higher price, and you will still have been sold.');
  add('pacman', 'Bid for the bidder', !!A && A.status === 'public' && !A.ctrl, d ? `${who(S, d)} is not a listed company anyone can buy.` : 'There is no bidder to bid for.', 0, A ? `A tender for 51% of ${A.name} at a 30% premium, which is ${money(A.px * 1.3 * A.shares * .51)}. Whoever closes first wins.` : 'Named for a yellow circle that eats what is chasing it.');
  add('crown', `Sell ${big.name}`, co.segs.length > 1, 'There is only one jewel, and it is the crown.', worth * .08, `Sold in a hurry for about ${money(worth * .92)} against a value of ${money(worth)}. The bidder may lose interest in what is left. So may you.`, { seg: big.id, px: worth * .92, worth });
  add('buyback', 'Defensive buyback', q > 0 && (!L || L.q.ok), L?.q.why || 'There is nothing to buy.', q * px, `Buy ${sig(q, 3)}m shares at ${fpx(px)}${L ? `, borrowing ${money(L.amt)}` : ''}. It shrinks the pool of sellers and lifts the price.${own > 0 ? ` It also lifts the bidder from ${fpct(own)} to ${fpct(own / (1 - q / co.shares))}.` : ''}`, { q, px, borrow: L?.amt || 0 });
  add('chute', 'Golden parachutes', co.def.chute < 3, 'Any larger and they would be the main asset.', 0, `Adds ${money(clamp(.006 * co.px * co.shares, .2, 90))} to the cost of any change of control. Management becomes markedly calmer about one.`);
  return out;
}
export function defend(S, co, how, d = topDeal(S, co)) { // carries one out. AI boards and the player's action both land here
  if (co.status !== 'public') return { ok: false, msg: `${co.name} is private, and nobody can bid for it without asking.` };
  const o = previewDefend(S, co.id).find((x) => x.how === how); if (!o) return { ok: false, msg: 'That is not a defence known to the bar.' }; if (!o.ok) return { ok: false, msg: o.why };
  const M = mem(S), foe = d ? who(S, d) : 'anyone'; if (d) { (d.defs ||= []).push(how); note(S, d, `${co.name}: ${o.label.toLowerCase()}.`); }
  if (how === 'pill') { co.def.pill = o.trigger; spent(S, co.id, o.cost); const T = (M.stk[co.id] ||= {}); for (const r of new Set(Object.keys(co.holders).map((k) => root(S, k)))) { const s = groupStake(S, r, co); if (s > co.def.pill) (T[r] ||= { s, filed: S.day }).gf = s; } news(S, 'pill', { co: co.name, who: foe === 'anyone' ? 'Nobody in particular' : foe, pct: fpct(co.def.pill, 0) }, { cos: [co.id], imp: d ? 2 : 1, facts: { foe: !!d } }); return { ok: true, msg: `Rights plan adopted at ${co.name}, triggered at ${fpct(co.def.pill, 0)}. Holders already above it are frozen where they stand.` }; }
  if (how === 'redeem') { co.def.pill = 0; return { ok: true, msg: `${co.name}'s rights are redeemed at a tenth of a cent each. Nobody will miss them.` }; }
  if (how === 'knight') { M.knight[co.id] = { d: S.day, due: S.day + rint(S, 6, 14) }; spent(S, co.id, o.cost); return { ok: true, msg: `The bankers are calling everyone who has ever admired ${co.name} in public.` }; }
  if (how === 'pacman') { const r = startDeal(S, { kind: 'tender', by: co.id, tgt: d.by, premium: .30, pct: .51, hostile: true }); return r.ok ? { ok: true, msg: `${co.name} has bid for ${S.cos[d.by].name}. Both boards are now reading the other's defence manual.` } : r; }
  if (how === 'crown') { const px = o.worth * rrange(S, .88, .96); sellSegment(S, co, o.seg, null, px); news(S, 'asset_sale', { co: co.name, who: o.label.slice(5), amt: money(px) }, { cos: [co.id], imp: 2, facts: { buyer: false } }); if (d) { d.free = true; if (!mine(d)) { if (chance(S, .45)) { drop(S, d, 'the crown jewel was sold'); return { ok: true, msg: `Sold for ${money(px)}. ${foe} has lost interest.` }; } } else mail(S, d, { subj: `${co.name} has sold the reason you wanted it`, body: `${o.label.slice(5)} has gone to a third party for ${money(px)}. The cash is in the company, and the company is what you are bidding for. You may withdraw without a fee.`, acts: [{ label: 'Withdraw', tone: 'bad', act: { type: 'deal.drop', deal: d.id } }] }); } return { ok: true, msg: `${o.label.slice(5)} sold for ${money(px)}, about ${fpct(px / o.worth, 0)} of what it was worth to anyone with time.` }; }
  if (how === 'buyback') { const L = loanFor(S, co, o.q * o.px); if (L) issueDebt(S, co, L.sp, L.q); const n0 = co.shares, fl = publicFloat(co), q = retireShares(S, co, o.q, o.px); dealt(S, co, Math.log(co.shares / n0)); takeBack(S, co, q / fl); remark(S, co); news(S, 'buyback', { co: co.name, amt: money(q * o.px) }, { cos: [co.id], imp: 2 }); return { ok: true, msg: `${co.name} buys ${sig(q, 3)}m of its own shares at ${fpx(o.px)}. The balance sheet has been thrown into the breach.` }; }
  co.def.chute += 1; co.ceo.loyal = clamp(co.ceo.loyal - .12, 0, 1); return { ok: true, msg: `Severance terms at ${co.name} have been improved in the event of exactly what is happening.` };
}
function boardDefends(S, d) { // weekly, while an AI board is resisting
  const co = S.cos[d.tgt], done = d.defs || [], e = S.ents[d.root], L = co.ceo.loyal, r = d.root, s = groupStake(S, r, co), try_ = (how, p) => !done.includes(how) && chance(S, p) && defend(S, co, how, d).ok;
  if (!co.def.pill && try_('pill', .6)) return; if (try_('knight', .22) || try_('chute', .06 + .08 * L)) return;
  if (s > .045 && !done.includes('greenmail') && co.h < .04 && chance(S, .07 + .09 * L)) {
    const as = Object.keys(co.holders).filter((k) => root(S, k) === r).sort((a, b) => co.holders[b] - co.holders[a])[0], px = sig(co.px * rrange(S, 1.02, 1.10), 4), G = previewGreenmail(S, co.id, as, px); if (!G.ok) return; done.push('greenmail'); d.defs = done;
    if (r === 'P') { mem(S).gm[co.id] = { root: r, as, px, q: G.q, exp: S.day + 10 }; mail(S, d, { from: co.ceo.name, subj: `A private word about your ${co.name} shares`, exp: S.day + 10, body: `The board is prepared to buy your ${sig(G.q, 3)}m shares at ${fpx(px)}, a total of ${money(G.amount)}, and to say nothing further about it. In return you go away for two years. The Treasury takes ${money(G.excise)} of your profit as an excise tax, which leaves ${money(G.net)} before the ordinary kind.`, acts: [{ label: `Take ${money(G.amount)}`, act: { type: 'deal.greenmail', co: co.id, as } }, { label: 'Decline', tone: 'good', act: { type: 'deal.greenmail', co: co.id, as, no: true } }] }); }
    else if (e && G.net > G.q * co.px * .98 && chance(S, e.style === 'greenmailer' ? .9 : .4 * (1 - e.pat))) payGreenmail(S, co, as, px, G); return;
  }
  if (L > .55 && try_('crown', .035) || try_('buyback', .05) || (S.cos[d.by] && try_('pacman', .05))) return;
}

// ---------- stakes: 13D, HSR, pills, standstills ----------
// The hook only writes down what it saw. Consequences wait for the daily filing run, so no other
// module has shares issued or sold underneath it in the middle of a trade.
const trigger = (co, x) => Math.max(co.def.pill, x?.gf || 0);
const late = (co, r, x) => x?.trip != null && co.ctrl === r && co.ctrlDay >= x.trip - 3; // the purchase that tripped the rights is also what brought control. The old board's pill was already swallowed
const welcome = (S, co, r, x) => (co.ctrl === r && !late(co, r, x)) || S.deals.some((d) => d.tgt === co.id && d.root === r && ['for', 'own'].includes(d.board));
function seen(S, co, r) { const T = (mem(S).stk[co.id] ||= {}), s = groupStake(S, r, co), x = (T[r] ||= {}); if (s < RULES.own5) { delete T[r]; return; } Object.assign(x, { s, last: s, filed: x.filed ?? S.day, due: null }); delete x.trip; if (x.gf) x.gf = Math.max(x.gf, s); }
export function soldTo(S, co, id) { const x = mem(S).stk[co.id]?.[root(S, id)]; if (x) x.sold = S.day; } // to the player or to his company, by agreement: the paper does not then report that the shares were dumped in the market
// After a reorganisation the old shares are gone, and with them every record that counted them: filings, clearances, standstills, seats.
// Holders who come out with more than 5% start as disclosed, so that a rounding trade is not mistaken for a stake built in secret.
export function newRegister(S, co) { delete co.top; delete co.took; delete co.did; delete co.mem; delete co.own; const M = mem(S); for (const k of ['stk', 'hsr', 'still', 'seats', 'gm', 'knight', 'shop', 'pitch']) if (M[k]) delete M[k][co.id]; for (const r of new Set(Object.keys(co.holders).map((k) => root(S, k)))) if (S.ents[r] && !['credit', 'block'].includes(S.ents[r].kind)) seen(S, co, r); }
H.onStake = (S, co, eid) => {
  if (hush || co.status !== 'public' || !S.flags) return;
  const r = root(S, eid), e = ent(S, r); if (!e || r === co.id || e.kind === 'credit' || e.kind === 'block') return;
  const s = groupStake(S, r, co); if (r === 'P') jumped(S, co, s); const T = (mem(S).stk[co.id] ||= {}); let x = T[r]; if (!x && s < RULES.own5) return;
  if (!x) x = T[r] = S.day ? { s: 0, last: 0, due: S.day + 5, filed: null } : { s, last: s, due: null, filed: 0 };
  if (co.def.pill && s > trigger(co, x) + 1e-6 && x.last <= trigger(co, x) + 1e-6 && !welcome(S, co, r)) x.trip ??= S.day + 3;
  x.last = s;
};

// ---------- premerger notification on purchases in the market ----------
// 15 U.S.C. 18a wants the filing and the wait before the purchase that takes a holding over the size
// threshold, not after it. Passive holders are exempt up to 10%, and the game assumes a buyer is passive until
// it bids, runs a slate or files a 13D. From then on the size test applies whatever the percentage. A holder of
// half needs no leave to buy the rest. Only the player files: rivals have a department for it.
//   S.flags.ma.hsr[co] = { last (stake seen), d, clear, s, fee, told, late, bad }
const intent = (S, r, co) => (S.deals.some((d) => d.tgt === co.id && d.root === r && d.kind === 'proxy') ? 'You are running a slate there' : S.deals.some((d) => d.tgt === co.id && d.root === r) ? 'You are bidding for it' : peek(S, 'stk')[co.id]?.[r]?.filed > 0 ? 'You have filed a 13D on it' : peek(S, 'seats')[co.id]?.root === r ? 'You have directors on its board' : null);
const hsrRec = (S, co) => peek(S, 'hsr')[co.id] || peek(S, 'stk')[co.id]?.P?.hsr || {};
export function hsrView(S, eid, co) { // {room (shares), line (shares), held, plan, filed, until, clear}. Pure
  const r = root(S, eid), held = groupStake(S, r, co) * co.shares; if (r !== 'P' || co.status !== 'public' || co.ctrl === r) return { room: Infinity, line: Infinity, held, plan: null, filed: false, until: null, clear: true };
  const h = hsrRec(S, co), d = S.deals.find((x) => x.tgt === co.id && x.root === r && x.hsr && x.hsr.status !== 'exempt'), clear = h.clear != null && S.day >= h.clear || d?.hsr.status === 'cleared', plan = intent(S, r, co), size = RULES.hsrSize / co.px, line = plan ? size : Math.max(size, RULES.hsrIdle * co.shares);
  return { room: clear ? Infinity : Math.max(0, line - held), line, held, plan, filed: h.clear != null || !!d, until: clear ? null : h.clear ?? (d ? Math.max(d.hsr.day, S.day + 1) : null), clear };
}
export const hsrRoom = (S, eid, co) => Math.min(hsrView(S, eid, co).room, pactRoom(S, eid, co)); // shares the group may still buy before a filing has to be made and waited out, or a standstill bites
const LINE = `$${RULES.hsrSize}m`;
export function previewHsr(S, eid, co, q) { // what happens to an order for q shares: {now, held, file, fee, until, text}. Pure
  const v = hsrView(S, eid, co), now = Math.min(q, v.room), held = q - now; if (!(held > co.shares * 1e-7)) return { now: q, held: 0, file: false, fee: 0, until: null, text: null };
  const file = v.until == null, until = v.until ?? S.day + RULES.hsrStd, fee = file ? filingFee((v.held + q) * co.px) : 0;
  const some = now > held * 1e-6, more = some ? `${shs(now)} shares can be bought today. The other ${shs(held)}` : `These ${shs(held)} shares`, what = !v.plan ? (v.held + now > co.shares * .1 ? `${more} would take the group over the ${LINE} antitrust line, with more than 10% of ${co.name}` : `${more} would take the group past 10% of ${co.name}, and over the ${LINE} antitrust line`) : !some && v.held * co.px >= RULES.hsrSize ? `The group already holds more than ${LINE} of ${co.name}, and these ${shs(held)} shares would add to it` : `${more} would take the group over the ${LINE} antitrust line`;
  return { now, held, file, fee, until, text: `${what}. ${file ? `The law wants a filing first, at ${money(fee)}, and then a wait of ${until - S.day} trading days.` : `The filing is in, and ${until - S.day} trading days of the wait are left.`} ${v.plan ? `${v.plan}, so the exemption for passive holders below 10% is gone.` : 'Up to 10% you are taken for a passive investor, who is exempt.'}` };
}
function fileHsr(S, co, fee, more = {}) { const h = (mem(S).hsr[co.id] ||= {}); if (h.clear != null) return h; Object.assign(h, { d: S.day, clear: S.day + RULES.hsrStd, fee, ...more }); spent(S, 'P', fee); S.log.push({ d: S.day, t: `Antitrust filing made for ${co.name}. The waiting period ends in ${RULES.hsrStd} trading days.` }); return h; }
export function hsrHold(S, eid, co, q, limit = null) { // carries it out: files if nobody has, and leaves the rest of the order working from the day the wait ends. Returns {now, held, until, fee, order, msg}
  const p = previewHsr(S, eid, co, q); if (!p.held) return { ...p, order: null, msg: '' }; if (p.file) fileHsr(S, co, p.fee);
  const o = placeOrder(S, { eid, co: co.id, side: 1, q: p.held, part: .2, limit, exp: p.until + 130 }); return { ...p, order: o.id, msg: ` ${p.text} ${p.file ? 'We have filed. ' : ''}The order for the rest is resting until ${fmtDate(S, p.until)}.` };
}
const tendering = (S, r, co) => S.deals.some((d) => d.kind === 'tender' && d.tgt === co.id && d.root === r && d.announced && d.stage === 'open'); // Rule 14e-5: until its offer expires, a bidder buys through the offer and nowhere else. An order left resting before the launch waits as well
let guarded = false; H.buyRoom = (S, eid, co) => { guarded = true; return tendering(S, root(S, eid), co) ? 0 : hsrRoom(S, eid, co); }; // market.js caps worked orders with this. If it never asks, nobody is holding orders at the line and filing ahead would only manufacture a violation
function jumped(S, co, s) { // the line was crossed without a clearance: only possible through a door nobody guards
  if (co.pd.length < 3) return; // founded or spun off today: shares handed out are not shares bought
  const M = mem(S), h = M.hsr[co.id], was = peek(S, 'stk')[co.id]?.P?.last ?? h?.last, v = hsrView(S, 'P', co); if (v.clear) { if (h && h.clear == null) h.last = s; return; }
  if (was == null && v.plan && !h) { M.hsr[co.id] = { last: s }; return; }
  const over = s * co.shares > v.line * (1 + 1e-6) + 1e-9, up = was != null ? s > was + 1e-6 : !v.plan; if (h) h.last = s; if (!over || !up) return; // selling some, or being carried over by the price, is not an acquisition
  if (h?.clear != null) { if (s > (h.s ?? 0) + 5e-4) h.bad = true; return; } if (v.until != null) { M.hsr[co.id] = { last: s, d: S.day, s: was ?? s, clear: v.until, fee: 0, told: true, bad: true }; return; }
  M.hsr[co.id] = { ...h, last: s, d: S.day, s, clear: S.day + RULES.hsrStd, late: true };
}
function heldOrders(S) { // file early enough that the wait ends about when the order reaches the line
  if (guarded) for (const o of S.orders) { const co = S.cos[o.co]; if (o.side < 0 || !co || co.status !== 'public' || root(S, o.eid) !== 'P') continue; const p = previewHsr(S, o.eid, co, Math.max(0, o.q - o.done)); if (!p.file || !p.held || p.now > co.adv * o.part * RULES.hsrStd) continue; fileHsr(S, co, p.fee); }
}
function waiting(S) { // letters, fines and the calendar
  const M = mem(S); for (const id in M.stk) { const x = M.stk[id].P; if (x?.hsr && !M.hsr[id]) M.hsr[id] = { last: x.last, ...x.hsr, told: true }; } heldOrders(S);
  for (const id in M.hsr) {
    const h = M.hsr[id], co = S.cos[id], tell = (m) => { if (!S.flags.prologue) inbox(S, { from: 'Counsel', kind: 'deal', pause: false, cos: [id], ...m }); }, x = M.stk[id]?.P; if (!co || co.status !== 'public' || co.ctrl === 'P') { delete M.hsr[id]; if (x) delete x.hsr; continue; }
    if (h.clear == null) { if (!S.deals.some((d) => d.tgt === id && mine(d))) delete M.hsr[id]; continue; }
    if (x) x.hsr = { s: h.s, clear: h.clear }; // the stake list reads it here
    if (!h.told) {
      h.told = true; if (h.late) { M.slips = (M.slips || 0) + 1; h.fee = filingFee(groupStake(S, 'P', co) * co.shares * co.px); spent(S, 'P', h.fee); if (M.slips > 1) h.bad = true; }
      tell(h.late ? { subj: `Antitrust filing: ${co.name}, after the event`, body: `You now hold more than ${LINE} of ${co.name}, and the filing should have been made before the purchase that did it. We have made it today, at a cost of ${money(h.fee)}, and ${M.slips > 1 ? 'called it inadvertent again, which is harder' : 'called it inadvertent, which works once'}. Buy nothing more until the waiting period ends in ${h.clear - S.day} trading days. The penalty is charged by the day.` }
        : { subj: `Antitrust filing: ${co.name}`, body: `${h.asked ? '' : `Your order would take the group over the ${LINE} line in ${co.name}. `}The law wants a filing before a purchase that crosses ${h.asked ? `the ${LINE} line` : 'it'}, and then a wait of ${RULES.hsrStd} trading days. We have filed, at a cost of ${money(h.fee)}, and ${h.asked ? 'you may cross it from' : 'the rest of the order rests until'} ${fmtDate(S, h.clear)}. The company has been told as well. The rule insists on it.` });
    }
    if (h.bad) { const fine = Math.max(.5, .053 * Math.max(5, h.clear - S.day) * 1.4); cash(S, 'P', -fine, 'other'); LEGAL.addHeat?.(S, 'P', 4, `bought ${co.name} during an antitrust waiting period`); h.bad = false; h.s = groupStake(S, 'P', co); tell({ subj: 'About that waiting period', body: `You bought more ${co.name} before the agencies had finished reading the form. That was ${money(fine)}. They were quite pleasant about it, which is what should worry you.` }); }
    if (S.day === h.clear) S.log.push({ d: S.day, t: `The antitrust waiting period on ${co.name} is over. You may buy.` });
    if (S.day > h.clear + 5 * DAYS_YR || S.day > h.clear + DAYS_YR && groupStake(S, 'P', co) * co.shares * co.px < RULES.hsrSize) { delete M.hsr[id]; if (x) delete x.hsr; } // a clearance not used within a year lapses; one that was lasts five
  }
}
const biggest = (S, co, r) => Object.keys(co.holders).filter((k) => root(S, k) === r).sort((a, b) => co.holders[b] - co.holders[a])[0];
const REP = { activist: .9, raider: .9, greenmailer: .8, lbo: .65, empire: .6, heir: .5, value: .35, vulture: .3, quant: .05, arbitrageur: .05 }; // how much the market reads into a filing
// Rights flip in: every holder but the acquirer may buy two shares at half price. The board settles them
// without cash, which comes to one free share for each one held.
function flipIn(S, co, r) {
  const n0 = co.shares, s0 = groupStake(S, r, co), group = s0 * n0, longs = Object.keys(co.holders).filter((k) => root(S, k) !== r).map((k) => [k, co.holders[k]]), shorts = Object.keys(S.ents).filter((k) => (S.ents[k].port.eq[co.id]?.q || 0) < 0).map((k) => [k, S.ents[k].port.eq[co.id].q]);
  quietly(() => { co.shares += n0 - group; for (const [k, q] of [...longs, ...shorts]) moveShares(S, k, co, q, 0); });
  const k = n0 / co.shares; co.px *= k; co.div = sig(co.div * k, 3); perShare(co, k); for (const D of debtsOf(S, co)) if (D.conv) D.conv.px *= k; refreshControl(S, co); seen(S, co, r); const x = mem(S).stk[co.id][r], s1 = groupStake(S, r, co); if (x) x.gf = Math.max(co.def.pill, s1);
  news(S, 'pill_trip', {}, { hl: `${nameOf(S, r)} swallows the ${co.name} pill`, body: `Rights triggered at ${fpct(co.def.pill, 0)} gave every other holder a free share for each one owned. A stake of ${fpct(s0)} became ${fpct(s1)} overnight. It is believed to be the most expensive rounding error of the year.`, cos: [co.id], imp: 3, tone: -1 }); return { s0, s1, k };
}
const cured = (S, id) => { for (const m of S.inbox) if (!m.done && m.acts?.some((a) => a.act?.type === 'deal.cure' && a.act.co === id)) Object.assign(m, { done: true, lapsed: true, result: 'Overtaken by events.' }); };
function filings(S) {
  const M = mem(S);
  for (const id in M.stk) {
    const co = S.cos[id], T = M.stk[id]; if (!co || co.status !== 'public') { delete M.stk[id]; continue; }
    for (const r in T) {
      const x = T[r], s = groupStake(S, r, co), e = S.ents[r], nm = nameOf(S, r), big = s * co.shares * co.px > 400 ? 2 : 1;
      if (x.gf && s < x.gf) x.gf = s;
      if (x.trip) {
        const lim = trigger(co, x), over = (s - lim) * co.shares; if (over <= 1e-6 || !co.def.pill || welcome(S, co, r, x)) { delete x.trip; delete x.warn; if (r === 'P') cured(S, id); }
        else if (r !== 'P') { tradeEq(S, biggest(S, co, r), co.id, -over * 1.02, { force: true }); delete x.trip; } // professionals have someone whose job is to notice
        else if (!x.warn) { x.warn = true; if (!S.flags.prologue) inbox(S, { from: FIRMS.law[hash(id) % FIRMS.law.length], subj: `You have crossed the ${co.name} pill`, kind: 'deal', cos: [id], exp: x.trip, body: `Your group holds ${fpct(s)} of ${co.name}, and the rights plan triggers at ${fpct(lim)}. Get back under the line in three trading days by selling ${sig(over, 3)}m shares and the board will call it inadvertent. Otherwise every other holder receives a free share for each one owned, your stake falls to ${fpct(s / (2 - s))}, and its value by ${fpct(1 - 1 / (2 - s), 0)}.`, acts: [{ label: `Sell ${sig(over * 1.02, 3)}m shares`, tone: 'good', act: { type: 'deal.cure', co: id } }] }); }
        else if (S.day >= x.trip) { const f = flipIn(S, co, r); delete x.warn; cured(S, id); inbox(S, { from: FIRMS.law[hash(id) % FIRMS.law.length], subj: `The ${co.name} pill has gone off`, kind: 'deal', cos: [id], body: `Your ${fpct(f.s0)} is now ${fpct(f.s1)}, and each share is worth ${fpct(f.k, 0)} of what it was. In twenty years of practice we have only read about this.` }); continue; }
      }
      if (x.due && S.day >= x.due) {
        x.due = null; if (s < RULES.own5) { delete T[r]; continue; } x.filed = S.day; x.s = s; const rep = e ? (r === 'P' ? (e.rep ?? 50) / 100 : REP[e.style] ?? .4) : .45, cred = M.cred[r] ?? 1, held = co.ctrl && co.ctrl !== r && groupStake(S, co.ctrl, co) > .5;
        x.bump = sig(clamp((.008 + .062 * rep) * cred * (held ? .25 : 1) * (co.deal ? 0 : 1), 0, .08), 3); co.flow += x.bump; if (!co.deal) co.px *= Math.exp(x.bump); if (rep > .2) M.cred[r] = Math.max(.25, cred * .8); // crying wolf gets cheaper every time
        news(S, 'stake_13d', { co: co.name, who: nm, pct: fpct(s) }, { cos: [id], imp: r === 'P' || co.ctrl === 'P' ? 2 : rep > .2 ? big : 0, facts: { first: true } }); if (x.bump > .03 && !co.deal) news(S, 'takeover_rumor', { co: co.name, t: id, px: fpx(co.px), pct: fpct(x.bump) }, { cos: [id], imp: 0 });
        if (co.ctrl === 'P' && r !== 'P' && !S.flags.prologue) inbox(S, { from: 'Counsel', subj: `${nm} owns ${fpct(s)} of ${co.name}`, kind: 'deal', pause: false, cos: [id], body: `The filing says the shares were bought for investment and reserves the right to change its mind about everything after that. ${co.def.pill ? `Your rights plan bites at ${fpct(co.def.pill, 0)}.` : `${co.name} has no rights plan. That can be arranged over the telephone.`}` });
        else if (co.ctrl !== r && !co.ctrl && !co.def.pill && s > .07 && rep > .5 && chance(S, .10 + .22 * co.ceo.loyal)) defend(S, co, 'pill', null);
      } else if (x.filed != null && s < RULES.own5) { if ((x.filed > 0 || s < .01) && S.day - (x.sold ?? -99) > 3) news(S, 'stake_exit', { co: co.name, who: nm, pct: fpct(x.s) }, { cos: [id], imp: r === 'P' ? 1 : 0, facts: { all: s < 1e-6 } }); if (x.bump) co.flow -= x.bump * Math.exp(-(S.day - x.filed) / 55); delete T[r]; }
      else if (x.filed != null && s > x.s + .05) { x.s = s; news(S, 'stake_13d', { co: co.name, who: nm, pct: fpct(s) }, { cos: [id], imp: r === 'P' ? 1 : 0, facts: { first: false } }); }
    }
    if (!Object.keys(T).length) delete M.stk[id];
  }
  for (const id in M.still) for (const r in M.still[id]) {
    const x = M.still[id][r], co = S.cos[id]; if (x.until <= S.day || !co || co.status !== 'public') { delete M.still[id][r]; if (!Object.keys(M.still[id]).length) { delete M.still[id]; break; } continue; }
    const s = groupStake(S, r, co); if (s <= x.s + 5e-4) { x.s = Math.min(x.s, s); continue; }
    const t = tradeEq(S, biggest(S, co, r), id, -(s - x.s) * co.shares, { force: true }); // an injunction, promptly obtained
    if (r === 'P' && t.ok) { LEGAL.addHeat?.(S, 'P', 3, `breached a standstill at ${co.name}`); inbox(S, { from: 'Counsel', subj: `Standstill: ${co.name}`, kind: 'deal', pause: false, cos: [id], body: `You were paid to leave ${co.name} alone until ${x.until - S.day} trading days from now, and then you bought some. A judge has made you sell it again, at ${fpx(t.avg)}. She remembered the greenmail.` }); }
  }
}

// When a company changes hands, so does everything it controls. The ledger updates one company at a
// time; this walks down the chain. (deep guards against circular holdings.)
const wasControl = H.onControl; let deep = 0;
H.onControl = (S, co, was, now) => {
  wasControl?.(S, co, was, now); if (deep > 8) return; deep++;
  try { for (const id in co.port.eq) { const c = S.cos[id]; if (!c || c.status === 'dead' || !(co.port.eq[id].q > 0)) continue; if (c.boardBy === co.id && now) c.boardBy = now; refreshControl(S, c); } } finally { deep--; }
};

// ---------- corporate development ----------
const mcap = (co) => co.px * co.shares;
const idle = (S, co) => !S.deals.some((d) => d.by === co.id || d.tgt === co.id);
const bruised = (S, co) => pastDeals(S).some((p) => p.tgt === co.id && S.day - p.d1 < 190); // nobody proposes to the recently jilted
const sound = (S, A) => A.status === 'public' && A.ctrl !== 'P' && A.h < .015 && !A.dis && mcap(A) > 250 && idle(S, A) && !LMT.lmtActive?.(S, A.id);
function propose(S, A, B, o = {}) { // an AI company works out what it would take, and whether it is worth it
  const ref = unaffected(S, B), t = draft(S, { kind: 'merger', by: A.id, tgt: B.id, px: ref * 1.25 }); if (!t.ok) return false; if (antitrustRisk(S, A.id, B.id).level === 'high') return false;
  const cap = lerp(fairPx(S, B), ref, .4) * (o.cap || 1.32), ask = boardView(S, t.d, true).ask || 0, px = Math.max(ref * rrange(S, 1.20, 1.38), Math.min(ask, cap) * 1.01, o.floor || 0); if (px > cap * 1.02) return false;
  const rel = px * B.shares / mcap(A), paper = rel > .10 && chance(S, clamp(.35 + A.sent + rel, .1, .85)), mixes = paper ? [chance(S, .5) ? .5 : 0, 0] : [1, .5, 0];
  for (const c of mixes) { const r = startDeal(S, { kind: 'merger', by: A.id, tgt: B.id, px, mix: { cash: c }, keepSeparate: chance(S, .12) }); if (r.ok) { if (o.press) r.deal.press = o.press; return true; } if (rel < .05) break; }
  return false;
}
function boltOns(S) { // healthy companies buy smaller neighbours, faster when money is easy
  const m = S.mac, p = .26 * clamp(1.5 - .5 * m.cr, .15, 1.15) * (m.phase === 'rec' ? .55 : 1); if (!chance(S, p)) return;
  const L = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public'), buyers = shuffle(S, L.filter((A) => sound(S, A))).sort((a, b) => b.ceo.grow + b.sent * .5 - a.ceo.grow - a.sent * .5);
  for (let i = 0; i < Math.min(14, buyers.length); i++) {
    const A = buyers[Math.floor(rnd(S) ** 1.4 * buyers.length)], mc = mcap(A), inds = new Set(A.segs.map((s) => s.ind));
    const T = L.filter((B) => B !== A && inds.has(B.ind) && mcap(B) > Math.max(12, mc * .004) && mcap(B) < mc * .45 && B.h < .09 && !B.dis && idle(S, B) && !bruised(S, B) && (!B.ctrl || B.ctrl === 'SPN' || (B.ctrl === 'P' && chance(S, .25))) && root(S, A.id) !== root(S, B.id) && (B.holders.FAM || 0) < B.shares * .33);
    const B = pickW(S, T, (x) => Math.exp(-2.5 * x.sent) * (1 + 3 * mcap(x) / mc)); if (B && propose(S, A, B)) return;
  }
}
function suitor(S, co, floor, not, friendly) { // somebody else for this company, at more than `floor`
  const L = S.order.map((i) => S.cos[i]).filter((A) => sound(S, A) && A.id !== co.id && !not.includes(root(S, A.id)) && mcap(A) > mcap(co) * 2 && A.segs.some((s) => s.ind === co.ind));
  for (const A of shuffle(S, L).slice(0, 4)) if (propose(S, A, co, { floor, cap: friendly ? 1.42 : 1.34, press: friendly ? 1.4 : .4 })) return true;
  if (!friendly) return false; // raiders decide for themselves when to gatecrash (ai.js); as invited guests they are asked here
  for (const e of shuffle(S, Object.values(S.ents).filter((x) => x.kind === 'raider' && !x.bust && ['lbo', 'empire', 'heir', 'value'].includes(x.style) && !not.includes(x.id) && !S.deals.some((d) => d.root === x.id))).slice(0, 3)) {
    if (floor > lerp(fairPx(S, co), unaffected(S, co), .4) * (1.25 + .2 * e.risk)) continue; const r = startDeal(S, { kind: 'lbo', by: e.id, tgt: co.id, px: floor * rrange(S, 1, 1.04) }); if (r.ok) { r.deal.press = 1; return true; }
  }
  return false;
}
// Selling the whole company. The controller hires a bank, the bank rings everybody who could want it and pay, and whoever is
// most interested writes a letter. Buyers pay for control, but they can read a register: somebody who took the company over
// last quarter is offered little more than the screen, and the full premium takes about a year and a half to come back.
// What the whole of a private company fetches. There is no price on a screen to put a premium on, so it goes on the business and not on the shares: a dollar of debt repaid before a sale comes back once, and not with a third on top.
//   p: premium on enterprise value. mix: the weight given to what insiders know. truth: whether they are the ones asking
export function whole(S, co, p, mix = 0, truth = true) { // $mm for all the shares
  const k = capital(S, co), f = mix ? fundEV(S, co, truth) * Math.exp(.5 * assetBeta(co) * S.mac.mkt) : 0, EV = k.EV * (1 - mix) + f * mix, V = k.V - k.EV + EV; return Math.max(equityValue(V, k.D, k.vol), V * .0015, V + p * EV - k.D);
}
export const PVP = { lo: .11, hi: .17, trade: .02, vc: .08, win: .17 }; // what one buyer adds, U(lo, hi); more from somebody in the trade, and for a company its founders still run; and what the best of several comes to
const SHOP = { wait: 130, prem: [.26, .46], seat: .25, ripe: 1.25 };
const PVRIPE = 2.5, ripe = (S, co, d) => clamp(((S.day - (d || 0)) / DAYS_YR - SHOP.seat) / (co.pv ? PVRIPE : SHOP.ripe), .1, 1), from = (co) => Math.max(co.ctrlDay || 0, co.listed ?? -Infinity), ripeness = (S, co) => ripe(S, co, from(co)); // of a private company every buyer's first question is what he paid, and there is no price on a screen to argue with. listed: the day its owner floated one (corp.js goPublic). What was paid is forgotten by the time there has been a price for as long as anybody has to have run a listed company, and no sooner
const raw = (S, co) => sum(co.fresh || [], (x) => x.amt * (1 - ripe(S, co, x.d))) / co.shares; // $ a share of the owner's own money put in too lately to be sold at a premium (corp.js putIn)
export function shoppers(S, co) { // who would take the call: [{id, trade}]
  const v = mcap(co), r = root(S, co.id), out = [];
  for (const id of S.order) { const A = S.cos[id]; if (id !== co.id && sound(S, A) && root(S, id) !== r && mcap(A) > v * 1.5 && A.segs.some((s) => s.ind === co.ind) && antitrustRisk(S, id, co.id).level !== 'high') out.push({ id, trade: true }); }
  for (const e of Object.values(S.ents)) if (e.kind === 'raider' && !e.bust && ['lbo', 'empire', 'heir', 'value', 'raider'].includes(e.style) && e.cash > v * .35 && !S.deals.some((d) => d.root === e.id)) out.push({ id: e.id, trade: false });
  return out;
}
// What the letter would say. Buyers have bankers too: nobody goes far past what the business is worth, whatever the screen says, and nobody pays a premium on what the owner's own buying, or the company on his orders, has lately put on it.
const puffed = (S, co) => Math.max(0, lean(S, co));
// A seller who knows of something wrong has to say so, or be sued for it by whoever finds out. Buyers take off its middle cost, as he did when his own accountants told him of it.
export const disclosed = (S, co) => { const f = co.pv?.flaw; return f?.seen && !f.out ? f.seen * capital(S, co).EV : 0; };
function shopTerms(S, co, L, k, truth = true) { // {ref (the price they start from), cap, lo, hi, dry (no offer would be worth making)}
  if (co.pv) { // on the business and not on the shares. What will be owed to whoever sold it to him falls due with the sale
    const t = L.some((x) => x.trade) ? PVP.trade : 0, late = owedLater(co) + disclosed(S, co), at = (p, mix = 0) => Math.max(.01, (whole(S, co, p, mix, truth) - late) / co.shares), ref = at(-9), cap = at(k * (PVP.hi + t), .6), hi = Math.min(cap, at(k * (PVP.hi + t))); return { ref, fair: fairPx(S, co, truth), cap, lo: Math.min(hi, at(k * (PVP.lo + t))), hi, dry: !L.length || hi < ref * .95, at };
  }
  const ref = unaffected(S, co) * Math.exp(-puffed(S, co)), own = Math.min(raw(S, co), ref * .9), up = (p) => (ref - own) * (1 + p * k) + own, fair = fairPx(S, co, truth), cap = (lerp(fair, ref, .4) - own) * (1 + SHOP.prem[1] * k) + own, less = L.some((x) => x.trade) ? 0 : .06, hi = Math.min(cap, up(SHOP.prem[1] - less));
  return { ref, fair, cap, up, lo: Math.min(hi, up(SHOP.prem[0] - less)), hi, dry: !L.length || hi < ref * (co.status === 'private' ? .95 : 1.01) };
}
// The way out of a company the caller does not own yet: who would buy the whole of it once it had been run for a year and a half. Pure
export function exitView(S, coId) { // {buyers, trade, px, lo, hi, dry, years}
  S = street(S, coId); const co = S.cos[coId]; if (!co || !['public', 'private'].includes(co.status)) return null; const L = shoppers(S, co), t = shopTerms(S, co, L, 1, false); return { buyers: L.length, trade: L.filter((x) => x.trade).length, px: t.ref, lo: t.lo, hi: t.hi, dry: t.dry, years: SHOP.seat + (co.pv ? PVRIPE : SHOP.ripe) };
}
export function previewShop(S, coId, as = 'P') { // {ok, why, fee, buyers, trade, lo, hi, dry, px, fair, held, ripe, days, warnings}. Pure
  const co = S.cos[coId], no = (why) => ({ ok: false, why, msg: why, warnings: [why] }); if (!co || co.status === 'dead') return no('There is nothing there to sell.'); if (co.status === 'ch11') return no(`${co.name} is in chapter 11. The court runs that auction.`);
  if (co.ctrl !== root(S, as)) return no(`You do not control ${co.name}. Selling it is up to somebody else.`); if (co.deal || dealsOn(S, co.id).length) return no(`There is already an offer for ${co.name} to deal with.`); if (LMT.lmtActive?.(S, co.id)) return no(`${co.name} is in the middle of a debt exchange. Buyers will wait to see who the lenders are.`);
  const s = peek(S, 'shop')[co.id]; if (s?.due) return no(`The bankers are already telephoning about ${co.name}.`); if (s && S.day - s.d < SHOP.wait) return no(`Everyone who might want ${co.name} was asked ${S.day - s.d} trading days ago. Give them ${SHOP.wait - (S.day - s.d)} more.`);
  const ref = unaffected(S, co), fee = sig(clamp(.0015 * ref * co.shares, .2, 8), 3); if (co.cash < fee) return no(`The bank wants ${money(fee)} before it opens its address book, and ${co.name} has ${money(co.cash)}.`);
  const L = shoppers(S, co), k = ripeness(S, co), t = shopTerms(S, co, L, k), held = (S.day - (co.ctrlDay || 0)) / DAYS_YR, age = (S.day - from(co)) / DAYS_YR, W = [], lie = Inside.selling(S, co); if (lie) W.push(lie); if (k < .99) W.push(`${age < held ? 'It has been listed for' : 'You have run it for'} ${age < 1 / 12 ? 'less than a month' : age < 1 ? `${Math.round(age * 12)} month${Math.round(age * 12) === 1 ? '' : 's'}` : `${age.toFixed(1)} years`}. Buyers ${age < held ? 'remember what it was sold for before that' : 'know what you paid'}, and offer the full premium only after ${co.pv ? 'two and three quarter years' : 'about a year and a half'}.`); const own = raw(S, co) * co.shares; if (own > .05) W.push(`${money(own)} of your own money went in too lately to be sold for more than it is. Buyers pay a dollar for each dollar of it.`); if (owedLater(co) > .05) W.push(`${co.name} still owes its old owner up to ${money(co.pv.earn.max)}. That falls due in full if it is sold, and buyers take it off the price.`); if (disclosed(S, co) > .05) W.push(`Your accountants told you of something wrong with it when you bought it. You have to tell the buyers, who will take about ${money(disclosed(S, co))} off for it.`); if (co.status === 'public') W.push(`Buying more ${co.name} from now on, or having done so this quarter, is dealing on what only you know, whether in shares, by swap or with options. The sellers will find out when the bid arrives.`); if (!L.length) W.push('We cannot think of anyone who would want it and could pay. The fee would buy a list of names.'); else if (t.dry) W.push(`We make it worth about ${fpx(t.fair)} a share, and it ${co.status === 'private' ? 'is carried at' : 'trades at'} ${fpx(ref)}. Nobody pays a premium over a price he does not believe, so expect an apology.`);
  if (puffed(S, co) > .0025) W.push(`About ${fpct(1 - Math.exp(-puffed(S, co)), 1)} of the price is what you, and the company on your orders, have lately put on it. Buyers start from ${fpx(t.ref)}.`);
  const late = lately(S, co), miss = Math.max(0, (t.lo + t.hi) / 2 - ref), R = late > .003 && miss > 0 ? risk(S, co, late * co.shares * miss, .5) : null; if (R?.sum >= .25) W.push(`The group has added ${fpct(late)} of ${co.name} in the last quarter. At the middle of that range the people it came from miss ${money(late * co.shares * miss)}, and it is ${fpct(R.p, 0)} likely that they sue you for ${money(R.amt)}.`);
  const top = HG.topSaid(S, co, (t.lo + t.hi) / 2); if (top) W.push(`At the middle of that range: ${top}`);
  return { ok: true, why: null, msg: L.length ? `${L.length} possible buyer${L.length > 1 ? 's' : ''}.` : W.at(-1), fee, buyers: L.length, trade: L.filter((x) => x.trade).length, px: ref, lo: t.lo, hi: t.hi, dry: t.dry, fair: t.fair, held, ripe: k, days: [25, 60], warnings: W };
}
// What the group added in the quarter before it hired the bank, off the tape, by swap or with options. And what it is exposed to today, counted the same way.
const stakeIn = (S, co) => (co.ctrl === 'P' ? economic(S, co) / co.shares : groupStake(S, co.ctrl, co)), lately = (S, co) => sum((S.flags.law?.tr || []).filter((t) => t.co === co.id && t.who === co.ctrl && t.sd > 0 && S.day - t.d <= DAYS_QTR), (t) => (t.db || t.w ? 0 : t.amt / Math.max(t.px, 1e-6))) / co.shares; // bonds and default swaps are on the same list and are not shares
function shop(S, a) { // s: what the group held before it had this in mind
  const P = previewShop(S, a.co ?? a.tgt, a.as); if (!P.ok) return { ok: false, msg: P.why }; const co = S.cos[a.co ?? a.tgt]; const s = stakeIn(S, co); (mem(S).shop ||= {})[co.id] = { d: S.day, due: S.day + rint(S, 25, 45), n: 0, s: s - lately(S, co), sh: co.shares }; spent(S, co.id, P.fee);
  return { ok: true, fee: P.fee, msg: `${co.name} is for sale. The bank has been paid ${money(P.fee)} and is calling ${P.buyers} name${P.buyers === 1 ? '' : 's'}. Expect a letter within three months, or an apology.` };
}
function shopping(S) { // weekly: the calls are returned
  const M = mem(S).shop; for (const id in M || {}) {
    const x = M[id], co = S.cos[id]; if (!co || !['public', 'private'].includes(co.status)) { delete M[id]; continue; } if (!x.due || S.day < x.due) continue; if (co.ctrl !== 'P' || dealsOn(S, id).length) { x.due = null; continue; }
    const k = ripeness(S, co), L = shoppers(S, co), { ref, cap, at, up } = shopTerms(S, co, L, k); let ok = false;
    for (const b of shuffle(S, L).sort((p, q) => q.trade - p.trade).slice(0, 7)) {
      const px = Math.min(cap, at ? at(k * (rrange(S, PVP.lo, PVP.hi) + (b.trade ? PVP.trade : 0))) : up(rrange(S, ...SHOP.prem) - (b.trade ? 0 : .06))); if (px < ref * (co.status === 'private' ? .95 : 1.01)) break;
      for (const c of b.trade ? [1, .5, 0] : [1]) if (startDeal(S, { kind: b.trade ? 'merger' : 'lbo', by: b.id, tgt: id, px, mix: { cash: c } }).ok) { ok = true; break; } if (ok) break;
    }
    // Buying from holders who have not been told that the company is for sale is the oldest self-dealing there is.
    if (ok) { const d = dealsOn(S, id).at(-1), grab = Math.max(x.hi ?? 0, stakeIn(S, co)) - base0(x, co), gain = d ? offerVal(S, d) - ref : 0; caught(S, co, grab, gain); if (d && !d.announced) learn(S, co, Math.max(x.hi ?? 0, stakeIn(S, co))); }
    if (ok || ++x.n >= 3) { x.due = null; if (!ok) inbox(S, { from: FIRMS.bank[hash(id) % FIRMS.bank.length], cos: [id], kind: 'deal', pause: false, subj: `No buyer for ${co.name}`, body: `We rang everyone who could want ${co.name} and pay for it. Some were busy, some were borrowing, and the rest asked what was wrong with it. We would leave it six months.` }); }
  }
  if (S.day % DAYS_QTR !== 30) return; const T = mem(S).pitch ||= {}; // a bank that has not been asked asks to be
  for (const id of S.order) { const co = S.cos[id]; if (co.ctrl !== 'P' || S.day - from(co) < DAYS_YR * (co.pv ? 2.75 : 1.5) || S.day - (T[id] ?? -999) < DAYS_YR) continue; const P = previewShop(S, id); if (!P.ok || P.dry) continue; T[id] = S.day;
    inbox(S, { from: FIRMS.bank[hash(id) % FIRMS.bank.length], cos: [id], kind: 'pitch', pause: false, exp: S.day + 40, subj: `What ${co.name} would fetch`, body: `You have run ${co.name} for ${P.held.toFixed(1)} years. We count ${P.buyers} possible buyer${P.buyers > 1 ? 's' : ''}, ${P.trade} of them in the trade, and would expect somebody to offer between ${fpx(P.lo)} and ${fpx(P.hi)} a share against ${co.status === 'private' ? 'our own valuation of ' : ''}${fpx(P.px)} today. Asking costs ${money(P.fee)}, paid by the company. Nothing obliges you to like the answer.`, acts: [{ label: 'Put it up for sale', act: { type: 'deal.shop', co: id } }] }); break; }
}
function auctions(S) { // weekly: interlopers, knights, second thoughts
  const M = mem(S); shopping(S);
  for (const id in M.knight) { const k = M.knight[id], co = S.cos[id]; if (S.day < k.due) continue; if (!co || co.status !== 'public') { delete M.knight[id]; continue; } const d = topDeal(S, co); if (d && !k.done) { k.done = true; const ok = suitor(S, co, offerVal(S, d) * 1.05, [d.root], true); if (!ok && co.ctrl === 'P') mail(S, d, { subj: `No knights for ${co.name}`, pause: false, body: 'The bankers called everybody. Two were flattered, three were on holiday, and one asked whether you had considered the first offer.' }); } if (S.day > k.due + 60) delete M.knight[id]; }
  for (const d of [...S.deals]) {
    if (!live(S, d) || d.kind === 'proxy') continue; const co = S.cos[d.tgt], R = rival(S, d), v = offerVal(S, d);
    if (!mine(d)) {
      if (d.announced && R && R.v > v * 1.005 && chance(S, ANSWER) && !bidderReacts(S, d, 'topped')) continue;
      const A = S.cos[d.by]; if (A && A.h > .12 || S.ents[d.by]?.bust) { drop(S, d, 'the bidder ran out of money', { fee: 'reverse' }); continue; }
      if (d.announced && mac(S, d) && chance(S, .3)) { if (chance(S, .45)) { Object.assign(d, { px: sig(d.px * .85, 6), cash: d.cash * .85, stock: d.stock && { ...d.stock, ratio: d.stock.ratio * .85 }, free: true }); d.cap = Math.min(d.cap, d.px * 1.02); note(S, d, `Cut to ${fpx(d.px)} after the numbers changed.`); const holder = refresh(S, d, `The offer has been cut to ${fpx(offerVal(S, d))}.`); reprice(S, co); if (holder) holderLetter(S, d); news(S, 'recut', {}, { hl: `${who(S, d)} cuts its price for ${co.name} to ${fpx(offerVal(S, d))}`, body: 'The buyer cited a material adverse change. The seller cited the agreement. Both then cited the share price, and signed.', cos: [co.id], imp: 2, tone: -1 }); } else { drop(S, d, 'material adverse change'); continue; } }
    }
    if (d.kind === 'tender' && ['against', 'pending'].includes(d.board) && d.hostile && co.ctrl !== 'P' && S.day - d.d0 > 3) { boardDefends(S, d); if (!live(S, d)) continue; }
    if (!d.announced || R || !['open', 'vote'].includes(d.stage) || S.day - d.d0 < 4 || d.freeze || groupStake(S, d.root, co) > .4) continue;
    const room = clamp(fairPx(S, co, co.ctrl === 'P') * 1.3 / v - 1, 0, .5); if (chance(S, .13 * room * (d.hostile ? 1.4 : .8) * S.diff.ai)) suitor(S, co, v * rrange(S, 1.05, 1.11), [d.root], false);
  }
  for (const k in M.sour) { M.sour[k] *= .985; if (M.sour[k] < .05) delete M.sour[k]; } for (const k in M.cred) M.cred[k] = Math.min(1, M.cred[k] + .004);
}

// ---------- the clock ----------
function tick(S, d) {
  const co = S.cos[d.tgt], A = S.cos[d.by]; d.root = root(S, d.by);
  if (!co || co.status === 'dead') { S.deals = S.deals.filter((x) => x !== d); return; }
  if (d.root === co.id) return void drop(S, d, 'the target now owns the bidder');
  if (d.kind === 'proxy') { if (co.status !== 'public' || co.ctrl === d.root || (A && A.status === 'dead')) return finish(S, d, 'dead', 'moot'); if (S.day % 5 === 0) d.odds = voteOdds(S, d).odds; if (S.day >= d.vote) countBallots(S, d); return; }
  if (co.status === 'ch11') { if (mine(d)) mail(S, d, { subj: `${co.name} has filed for chapter 11`, body: 'Your offer was conditional on there being a company. Nothing is owed. If you still want the assets, the court holds auctions.' }); return void drop(S, d, 'the target filed for chapter 11'); }
  if (A && ['dead', 'ch11'].includes(A.status)) return void drop(S, d, 'the bidder failed');
  if (co.ctrl === d.root && d.board !== 'own') d.board = 'own'; else if (d.board === 'own' && co.ctrl !== d.root) d.board = 'pending', d.bd = S.day + 3;
  if (d.hsr && S.day >= d.hsr.day && ['waiting', 'second', 'remedy', 'litigating'].includes(d.hsr.status)) { regulators(S, d); if (!live(S, d)) return; }
  if (d.announced) d.odds = dealOdds(S, d);
  if (d.moe && d.root !== 'P' && !d.signed) return void drop(S, d, 'nobody is left to write the letters');
  if (d.moe) { const why = sickness(S, d); if (why) { mail(S, d, { subj: `${co.name}: they have left`, body: `${co.name}'s board has ended the agreement. ${why} That releases them, and nobody owes a fee.` }); return void drop(S, d, 'the business they were merging with had changed'); } if (d.signed && S.day % 5 === 0) { const was = !!d.lack; afford(S, d); if (was !== !!d.lack) d.odds = dealOdds(S, d); } }
  if (d.moe && d.board === 'pending' && d.stage === 'board') { if (S.day >= d.bd) equalAnswer(S, d); if (!live(S, d) || d.stage !== 'board') return; }
  else if (d.board === 'pending' && d.bd && S.day >= d.bd && ['board', 'open'].includes(d.stage)) { if (co.ctrl === 'P' && !mine(d)) boardSays(S, d, false); else boardSays(S, d, chance(S, boardView(S, d, true).odds)); if (!live(S, d)) return; }
  if (d.stage === 'board' && !d.leak && chance(S, .03)) { d.leak = true; const b = sway(S, co, 'leak', .04, {}, d.by); co.px *= Math.exp(b); news(S, 'takeover_rumor', { co: co.name, t: co.id, px: fpx(co.px), pct: fpct(b) }, { cos: [co.id], imp: 1 }); }
  if (d.board === 'own' && d.stage === 'board') return sign(S, d); // control arrived by another route
  if (d.stage === 'talks' && S.day >= d.exp) return void drop(S, d, 'talks lapsed');
  if (d.stage === 'open' && S.day >= d.exp) return expiry(S, d);
  if (d.stage === 'vote' && S.day >= d.vote) return holdVote(S, d);
  if (d.stage === 'close' && S.day >= d.close && (!d.hsr || ['cleared', 'exempt'].includes(d.hsr.status))) { tryClose(S, d); return; }
  if (S.day - d.d0 > 420 && live(S, d)) drop(S, d, 'the outside date passed');
}
function daily(S) {
  for (const k of ['shop', 'know']) { const M = peek(S, k); for (const id in M) { const x = M[id], co = S.cos[id]; if (k === 'know' && !secret(S, id)) delete M[id]; else if ((k === 'know' || x.due) && co?.ctrl === 'P') x.hi = Math.max(x.hi ?? 0, stakeIn(S, co)); } } // the most he had riding on it while only he knew. Getting out before the letter does not undo it
  filings(S); waiting(S); for (const id in peek(S, 'gm')) { const g = S.flags.ma.gm[id]; if (g.exp < S.day || g.q && Math.abs(pos(S, g.as, id) / g.q - 1) > .01) { delete S.flags.ma.gm[id]; paidOff(S, id, g.exp < S.day ? 'The offer has lapsed.' : 'You no longer hold what they offered to buy.'); } }
   for (const d of [...S.deals]) if (live(S, d)) tick(S, d); for (const m of S.inbox) if (m.deal && !m.done && m.acts?.length && !S.deals.some((d) => d.id === m.deal)) { m.done = true; m.lapsed = true; }
}
function weekly(S) { auctions(S); boltOns(S); }

// ---------- actions ----------
const no = (msg) => ({ ok: false, msg });
const specOf = (kind) => (a) => ({ kind, by: a.as, tgt: a.tgt ?? a.co, px: a.px, premium: a.premium, mix: typeof a.mix === 'number' ? { cash: a.mix } : a.mix, pct: a.pct, hostile: a.hostile, debt: a.debt, min: a.min, keepSeparate: a.keepSeparate, mom: a.mom });
const launch = (kind) => ({ run: (S, a) => startDeal(S, specOf(kind)(a)) });
const find = (S, a) => S.deals.find((x) => x.id === (a.deal ?? a.id));
const ours = (S, a, d) => d.root === root(S, a.as);
const actions = {
  'deal.tender': launch('tender'), 'deal.merge': launch('merger'), 'deal.lbo': launch('lbo'), 'deal.proxy': launch('proxy'),
  'deal.raise': { run: (S, a) => { const d = find(S, a); return !d ? no('That offer is no longer on the table.') : !ours(S, a, d) ? no('That is somebody else\'s money.') : raiseOffer(S, d.id, a.px, { debt: a.debt }); } },
  'deal.equals': { run: (S, a) => startDeal(S, { kind: 'merger', by: a.as, tgt: a.tgt ?? a.co, mix: { cash: 0 }, ratio: a.ratio, moe: { seats: a.seats, boss: a.boss, name: a.name }, debt: a.debt }) },
  'deal.terms': { run: (S, a) => { const d = find(S, a); return !d ? no('That letter is no longer on the table.') : !ours(S, a, d) ? no('That is somebody else’s letter.') : newTerms(S, d, a); } },
  'deal.accept': { run: (S, a) => { const d = find(S, a); return !d ? no('That letter is no longer on the table.') : !ours(S, a, d) ? no('That is somebody else’s letter.') : takeTerms(S, d); } },
  'deal.drop': { run: (S, a) => { const d = find(S, a); return !d ? no('That offer is no longer on the table.') : !ours(S, a, d) ? no('That is somebody else\'s offer. You could buy them.') : dropDeal(S, d.id, 'withdrawn by the bidder'); } },
  'deal.extend': { run: (S, a) => { // keep a tender open past its natural life
    const d = find(S, a), n = a.days ?? RULES.extendDays; if (!d || !ours(S, a, d)) return no('You have no such offer.'); if (d.kind !== 'tender') return no('Only a tender offer has an expiry to extend.'); if (!num(n) || n < 1 || n > 60) return no('Extend by one to sixty trading days.'); if ((d.extMax || 3) >= 9) return no('The offer has been extended so often it is now a tradition. It ends when it ends.');
    d.exp += Math.round(n); d.extMax = (d.extMax || 3) + 1; note(S, d, `Extended ${Math.round(n)} trading days.`); return { ok: true, msg: `The offer for ${S.cos[d.tgt].name} now runs for another ${d.exp - S.day} trading days.` }; } },
  'deal.answer': { run: (S, a) => {
    const d = find(S, a); if (!d) return no('That offer is no longer on the table.'); const co = S.cos[d.tgt], r = root(S, a.as);
    if (co.ctrl === r && d.root !== r && d.kind !== 'proxy') { if (d.board === 'for') return no('You have already said yes, in writing.'); if (d.board === 'against' && !a.yes) return { ok: true, msg: 'You had already said no. It has been said again.' }; if (a.yes && groupStake(S, r, co) > 0) d.hold.P = 1; boardSays(S, d, !!a.yes); return { ok: true, msg: a.yes ? `The board of ${co.name} recommends the offer.${d.stage === 'vote' ? ' Shareholders will be asked to agree with it.' : ''}` : `The board of ${co.name} has found the offer inadequate, and has found a banker who agrees.` }; }
    return actions['deal.tenderShares'].run(S, a); } },
  'deal.tenderShares': { run: (S, a) => { // applies to every share the player's group holds
    const d = find(S, a); if (!d) return no('That offer is no longer on the table.'); const co = S.cos[d.tgt], r = root(S, a.as); if (d.root === r) return no('You are the bidder.'); if (!d.announced) return no('Nothing has been announced yet.'); const s = groupStake(S, r, co); if (!(s > 0)) return no(`You own no ${co.name}.`); if (r !== 'P') return no('Their mind is their own.');
    d.hold.P = a.yes ? 1 : 0; d.odds = dealOdds(S, d); stale(S, d, 'You have answered.', ['deal.tenderShares']); const v = d.kind !== 'proxy' && d.kind !== 'tender', t = sig(s * co.shares, 4); return { ok: true, msg: d.kind === 'tender' ? (a.yes ? `${t}m shares of ${co.name} tendered.` : `You are holding out with ${t}m shares of ${co.name}.`) : `${t}m votes ${a.yes ? 'for' : 'against'} ${v ? 'the merger' : 'the dissidents'} at ${co.name}.` }; } },
  'deal.remedy': { run: (S, a) => { const d = find(S, a); if (!d || !ours(S, a, d)) return no('You have no such case.'); if (d.hsr?.status !== 'remedy') return no('The agencies have not offered you terms.'); const f = fixFor(S, d); remedy(S, d, a.yes !== false); return { ok: true, msg: a.yes !== false ? `Consent decree signed. ${f.name} will be sold before closing.` : 'We will see them in court. They have more lawyers, but ours are paid by the hour.' }; } },
  'deal.greenmail': { run: (S, a) => {
    const M = mem(S), co = S.cos[a.co ?? a.tgt]; if (co && a.no) { delete M.gm[co.id]; paidOff(S, co.id, 'You have declined.'); return { ok: true, msg: `You have declined to be paid to leave ${co.name}.` }; }
    const G = previewGreenmail(S, co?.id, a.as, a.px ?? null); if (!G.ok) return no(G.why); const r = root(S, a.as), ask = (M.asked ||= {}); if (!G.standing && ask[co.id] > S.day - 25) return no(`${co.name} answered that question ${S.day - ask[co.id]} trading days ago.`); ask[co.id] = S.day;
    if (!chance(S, G.odds)) { M.sour[`${r}:${co.id}`] = Math.min(2, (M.sour[`${r}:${co.id}`] || 0) + .3); return { ok: true, paid: false, msg: `${co.name} declines to buy your shares at ${fpx(G.px)}, and has forwarded your letter to its lawyers.` }; }
    payGreenmail(S, co, a.as, G.px, G); paidOff(S, co.id, 'You have been paid.'); return { ok: true, paid: true, amount: G.amount, excise: G.excise, net: G.net, msg: `${co.name} pays ${money(G.amount)} for your ${sig(G.q, 3)}m shares at ${fpx(G.px)}.${G.excise > 0 ? ` The Treasury takes ${money(G.excise)} of it.` : ''} You are not to come back for two years.` }; } },
  'deal.shop': { run: (S, a) => shop(S, a) },
  'deal.defend': { run: (S, a) => { const co = S.cos[a.co ?? a.tgt]; if (!co || co.status === 'dead') return no('There is nothing there to defend.'); if (!a.ai && !controls(S, a.as, co.id)) return no(`You do not run ${co.name}. Its board will have to embarrass itself without you.`); return defend(S, co, a.how); } },
  'deal.file': { run: (S, a) => { // file for antitrust clearance before buying, for a negotiated block or simply to have the wait behind you
    const co = S.cos[a.co ?? a.tgt]; if (!co || co.status !== 'public') return no('There is no listed company there to file on.'); if (root(S, a.as) !== 'P') return no('Their counsel files their forms.'); const v = hsrView(S, a.as, co), fee = filingFee(Math.max(RULES.hsrSize, .5 * co.shares * co.px));
    if (v.until != null) return no(`The filing is in. ${v.until - S.day} trading days of the wait are left.`); if (v.clear) return no(`${co.name} needs no filing from you.`); if (.5 * co.shares * co.px < RULES.hsrSize) return no(`Half of ${co.name} is worth less than ${LINE}. The agencies would send the form back.`); if (purse(S, a.as) < fee) return no(`The filing fee is ${money(fee)}, in advance.`);
    const h = fileHsr(S, co, fee, { asked: true }); return { ok: true, fee, until: h.clear, msg: `Filed for up to half of ${co.name}, at a cost of ${money(fee)}. You may cross the line on ${fmtDate(S, h.clear)}, and the company knows you are coming.` }; } },
  'deal.cure': { run: (S, a) => { // sell back below a pill's trigger before the rights separate
    const co = S.cos[a.co ?? a.tgt], r = root(S, a.as), x = co && peek(S, 'stk')[co.id]?.[r]; if (!x?.trip) return no('There is nothing to cure.'); const k = biggest(S, co, r), over = (groupStake(S, r, co) - trigger(co, x)) * co.shares; if (over <= 0) { delete x.trip; return { ok: true, msg: 'You are already back under the line.' }; }
    const t = tradeEq(S, k, co.id, -Math.min(over * 1.02, pos(S, k, co.id)), { force: true }); return t.ok ? { ok: true, msg: `Sold ${sig(-t.q, 3)}m ${co.name} at ${fpx(t.avg)}. The board has agreed to call it inadvertent.` } : t; } },
};
export default { daily, weekly, actions };
