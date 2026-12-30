// Merging a company the player runs with another one: a merger of equals, for shares and at or near the market. Buying the other company is deals.js, and so is the machinery both use: the agreement, the votes, the
// agencies, the lenders, rivals, the closing. This file answers what is different when nobody is meant to be buying anybody.
//
//   d.moe = { seats (theirs, of TABLE), boss: 'ours' | 'theirs' (whose chief executive stays), name: 'both' | 'ours' | 'theirs' }     d.stock.ratio is the exchange ratio: his company's shares for one of theirs
//   d.gv  = 1 on every deal in which a company of the player's pays in shares, from the version that has these rules on. A deal from an older save has none and is played out by the rules it was signed under
//   d.vs  = { g, gB, a0, b0, w }: what a share is worth to each side's holders after it against before (logs), the two undisturbed prices then, and the part of the result the other side gets
//   d.want = { k, seats, boss }: the other board's own terms, k times the ratio that was proposed
//   S.flags.ma.moe['P:TGT'] = { d, u, lo, hi }: how hard that board is to please, drawn once on the day it first answers and kept for a year, so that asking again and again is not a way to a yes. lo and hi: what its answers have given away of it
//
// What the other company is really worth is known to its board alone. Everything here that is shown works on street(S, ...) copies; `truth` is for the day the board makes up its mind.
import { IND } from '../data/industries.js';
import { clamp, sig, sum, pct, spct, mult, px as fpx, DAYS_YR } from './util.js';
import { root, groupStake, nameOf, totalDebt, pos } from './ledger.js';
import { fundEV, congDisc, hqCost, coRev, estEbitda, street, veiled } from './valuation.js';
import { lean } from './market.js';
import { mergeSame, pooled } from './corp.js';
import * as LMT from './lmt.js';
import * as D from './deals.js';
import * as Inside from './inside.js';

export const TABLE = 10;          // seats on the new board
export const FIFTH = .2;          // NYSE 312.03(c), Nasdaq 5635(a): new shares of a fifth or more of what is outstanding need a vote of the issuer's own holders
export const EQUALFEE = .03;      // what either side owes for leaving a signed merger of equals, on the smaller of the two
const HALF = .5, KEEP = .08, SEATS = [2, 8], MEMORY = DAYS_YR, BLOCK = .25, THIRD = 1 / 3; // BLOCK: from this part of the votes on a holder is a voice nobody can ignore, and can buy the rest in the market once it has closed. THIRD: from here on Delaware can call one who also runs the company a controlling stockholder (section 144(e)(2), 2025)
const K = 14, NEED = { votes: .22, board: .07 }; // log-odds per unit of log value; and what a board asks over the market when its holders sell control outright, or only the majority of the table. What a block costs lies between the two (block)
const lgt = (x) => 1 / (1 + Math.exp(-x)), block = (p) => Math.max(0, .8 * (Math.min(p, HALF) - BLOCK));
const mcap = (c) => c.px * c.shares, owe = (S, c) => totalDebt(S, c) + (c.otherL || 0) - c.cash;

// ---------- what one company makes of the two ----------
// Exactly what the closing does (absorb, mergeSame, scale): divisions in the same trade become one, and a little better for the size; every further kind of business costs a head office; and the market takes something off for
// unrelated trades under one roof. Nothing else is saved, and nothing is promised.
export function fusion(S, A, B) { // {same: [industry], lap (how much of the smaller one is in a trade of the other's), syn (log of the whole over the two apart, on their businesses), ev0, ev1, over ($ of head office a year, saved if negative), disc0, disc1, lift}
  const J = { segs: [...A.segs.map((s) => ({ ...s })), ...B.segs.map((s) => ({ ...s, silo: null }))] }; mergeSame(J); const both = D.sameTrade(A, B), q0 = sum(J.segs, (s) => s.q * s.rev); D.scale(J, both);
  const C = { ...A, ...pooled(A, B), segs: J.segs }, rA = coRev(A), rB = coRev(B), a = fundEV(S, A), b = fundEV(S, B), ev1 = fundEV(S, C); const in_ = (c, i) => sum(c.segs, (s) => (s.ind === i ? s.rev : 0)), same = [...new Set(both.map((x) => x[0]))]; return { same, lap: sum(same, (i) => Math.min(in_(A, i), in_(B, i))) / Math.max(Math.min(rA, rB), 1e-9), syn: Math.log(ev1 / Math.max(a + b, 1e-9)), ev0: a + b, ev1, evA: a, evB: b, over: hqCost(C) * (rA + rB) - hqCost(A) * rA - hqCost(B) * rB, disc0: (congDisc(A) * a + congDisc(B) * b) / Math.max(a + b, 1e-9), disc1: congDisc(C), lift: (sum(J.segs, (s) => s.q * s.rev) - q0) / Math.max(rA + rB, 1e-9) };
}
// Two companies the market thinks differently of become one it thinks something in between of. Without this the business that is folded in would be marked with the other one's mood from the day of the closing.
export function moods(S, A, B) { // {sent, flow} of the result: the value of each half is what it was, whatever the market makes of the whole
  const a = fundEV(S, A), b = fundEV(S, B), mix = (x, y, p, q) => Math.log((p * Math.exp(x) + q * Math.exp(y)) / Math.max(p + q, 1e-9)); return { sent: mix(A.sent, B.sent, a, b), flow: mix(A.flow, B.flow, mcap(A), mcap(B)) };
}

// ---------- the other side's accountants ----------
// Before it takes shares for its own company a board has the other one's books read. It finds what his management has told him, and it does not pay for what he, or the company on his orders, has lately put on the price.
export function diligence(S, A) { // {px: what a share of his company is worth to them, k: that over the screen, gap: the part of it that is in the books, own: the part that is his trading, why}
  const I = root(S, A.id) === 'P' ? Inside.inside(S, A.id) : null, res = I?.pub ? I.results.px / A.px : 1, trial = I?.trial?.got && I.trial.px > 0 ? I.trial.px / A.px : 1, own = Math.max(0, lean(S, A)), k = res * trial * Math.exp(-own), gap = res * trial - 1;
  const way = Math.abs(k - 1) < .01 ? 0 : Math.sign(k - 1), pulls = (x) => !way || (x - 1) * way > 0; // only the reasons that pull the way the difference goes
  const why = [Math.abs(trial - 1) > .01 && pulls(trial) && `the drug trial has ${I.trial.win ? 'worked' : 'failed'}`, Math.abs(res - 1) >= .01 && pulls(res) && `the results will move a share by ${spct(res - 1, 0)}`, own > .01 && pulls(0) && `about ${pct(1 - Math.exp(-own), 0)} of the price is your own buying`].filter(Boolean); return { px: A.px * k, k, gap, own, why };
}
export const GAP = .03; // what a board does not argue about
export function markdown(S, A) { // before he reads what other boards will ask: that part of it is his own doing. One sentence or two, or null
  const x = diligence(S, A); if (x.k > 1 - GAP) return null; const off = pct(1 - x.k, 0), own = 1 - Math.exp(-x.own); return own > .5 * (1 - x.k) ? `You have pushed the price of ${A.name} up yourself, by buying it. Other boards take about ${off} off its shares for that, and ask for that much more. It wears off over some months.` : `Other boards will have the books of ${A.name} read first, and take about ${off} off its shares: ${x.why.join(', and ')}.`;
}
export const most = (x) => (x > HALF && x < .505 ? 'just over half' : pct(x, 0)); // 50% settles nothing, and a little more does
export const marked = (S, d) => { if (!d.gv || !d.stock || d.moe) return 1; const k = diligence(S, S.cos[d.stock.co]).k, v = D.offerVal(S, d); return k > 1 - GAP || !(v > 0) ? 1 : (d.cash + d.stock.ratio * S.cos[d.stock.co].px * k) / v; }; // a takeover paid in his shares: what the offer is worth to them against what it says. Never more

// ---------- who runs it afterwards ----------
export function afterwards(S, d) { // for any deal in which a company of the player's group issues shares. {issued, shares1, pct0, pct1 (his group's votes), theirs (the part their holders get), runs0, runs1: 'votes' | 'board' | null, his (seats he keeps without control), ours, seats, big: the largest other holder}
  const A = S.cos[d.by], B = S.cos[d.tgt], r = d.root; if (!A || !B) return null; const ratio = d.stock?.ratio || 0, held = pos(S, A.id, B.id), Q = Math.max(0, B.shares - held), issued = Q * ratio, shares1 = Math.max(1e-9, A.shares + issued - (d.keep ? 0 : pos(S, B.id, A.id)));
  const v = {}; for (const k in A.holders) if (k !== B.id) { const x = root(S, k); v[x] = (v[x] || 0) + A.holders[k]; } for (const k in B.holders) if (k !== A.id) { const x = root(S, k); v[x] = (v[x] || 0) + B.holders[k] * ratio; } const pct0 = groupStake(S, r, A), pct1 = (v[r] || 0) / shares1, ours = d.moe ? TABLE - d.moe.seats : null;
  const big = Object.keys(v).filter((k) => k !== r && k !== A.id && S.ents[k]?.kind !== 'credit').sort((a, b) => v[b] - v[a])[0], top = big ? { id: big, name: nameOf(S, big), pct: v[big] / shares1 } : null;
  const runs1 = pct1 > HALF ? 'votes' : top?.pct > HALF ? null : (d.moe ? ours > TABLE / 2 : A.boardBy === r) && pct1 >= KEEP ? 'board' : null; return { issued, shares1, pct0, pct1, theirs: issued / shares1, runs0: A.ctrl === r ? (pct0 > HALF ? 'votes' : 'board') : null, runs1, ours, seats: d.moe?.seats ?? null, his: !runs1 && d.moe && pct1 >= KEEP ? ours : 0, big: top, boss1: top?.pct > HALF ? top.id : null };
}
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
export function runsSaid(S, d, R = afterwards(S, d)) { // in words, before the letter goes and in the letter that says it has happened
  const A = S.cos[d.by], own = `Your group would hold ${pct(R.pct1, 0)} of the votes`; if (R.runs1 === 'votes') return `${own}, which is more than half. You would run the result, whoever sits at the table.`;
  if (R.boss1) return `${own}, and ${R.big.name} ${pct(R.big.pct, 0)}. ${R.big.name} would run it.${R.his ? ` You keep ${R.his} seats of ${TABLE}.` : ''}`; if (R.runs1 === 'board') return `${own}${d.moe ? `, and your side ${R.ours} seats of ${TABLE}` : ''}. That is the board, and it is yours for as long as ${pct(KEEP, 0)} of the shares is behind it.`;
  return d.moe ? (R.his ? `${own} and ${R.his} seats of ${TABLE}. Nobody would have more than half: you stop running ${A.name}, sit on the board of the result, and are told what its directors are told.` : `${own}. You would stop running ${A.name}. The ${NUM[R.ours]} directors from your side would sit without you: a seat of your own needs ${pct(KEEP, 0)}.`) : `${own}. You would stop running ${A.name}: control goes with the shares it pays with.`;
}
export function quarrel(R, d) { // whether their holders are selling control, and what follows: {k, need, t}
  if (R.runs1 === 'votes') return { k: 'votes', need: NEED.votes, t: `Your group would have more than half the votes, so their holders would be selling control. It can be sold only once, and a board that sells it has to get the best price to be had (Paramount v. QVC). Expect it to ask about ${pct(Math.exp(NEED.votes) - 1, 0)} over the market.` };
  if (R.boss1) return { k: 'none', need: 0, t: `${R.big.name} would have more than half the votes. It is your holders who would be selling control.` };
  const board = R.runs1 === 'board', x = block(R.pct1), need = Math.max(board ? NEED.board : 0, x), ask = need < .01 ? 'a little over the market' : `about ${pct(Math.exp(need) - 1, 0)} over the market`;
  if (x > 0) return { k: 'block', need, t: `Your group would hold ${pct(R.pct1, 0)} of the votes${board ? ' and have the table' : ''}. ${R.pct1 >= THIRD ? 'That is less than the half that QVC was about. But from a third of the votes upwards a holder who also runs the company can be found to control it (43.3% was enough in Kahn v. Lynch)' : 'That is less than the half that QVC was about, and not control. But it is a voice nobody can ignore'}, and once it has closed the rest can be bought in the market. So their board would ask something for it: ${ask}.` };
  if (board) return { k: 'board', need, t: `Nobody would have more than half the votes, which is where QVC draws its line. But your side would have the table, and most things are decided there, so boards ask something for it: ${ask}.` };
  return { k: 'none', need: 0, t: R.big?.pct >= BLOCK ? `${R.big.name} would have the largest part, ${pct(R.big.pct, 0)} of the votes, and less than half. Your group would not be buying control, so nobody asks you for a premium.` : 'Nobody would control the result: its shares would be in many hands, and nobody would have as much as a quarter of them. That is not a sale of control, and no premium is owed for one (Paramount v. Time).' };
}

// ---------- what each side brings ----------
// Bankers call it contribution. Sales and EBITDA belong to the lenders first, so for a comparison with the ownership each side's part of the joint value is taken after its own debts.
export function contribution(S, A, B) { // [{k, label, a, b, pctB, eqB (its part of the equity on that measure)}]
  const eA = estEbitda(A), eB = estEbitda(B), F = fundEV(S, A) + fundEV(S, B), nA = owe(S, A), nB = owe(S, B), row = (k, label, a, b) => { const p = a + b > 0 ? clamp(b / (a + b), 0, 1) : null, x = p == null || a <= 0 || b <= 0 ? null : clamp((p * F - nB) / Math.max(F - nA - nB, 1e-9), .02, .98); return { k, label, a, b, pctB: p, eqB: x }; };
  const m = mcap(B) / (mcap(A) + mcap(B)); return [row('rev', 'Revenue', coRev(A), coRev(B)), row('ebitda', 'EBITDA', eA, eB), { k: 'mcap', label: 'Equity at the market', a: mcap(A), b: mcap(B), pctB: m, eqB: m }];
}

// ---------- what the other board says ----------
const mem = (S) => S.flags.ma?.moe || {}, key = (d) => `${d.root}:${d.tgt}`;
export const recall = (S, d) => { const x = mem(S)[key(d)]; return x && S.day - x.d < MEMORY ? x : null; };
// The parts of its judgement, in log-odds. fair: a function that says what a share of a company is worth on the accounts (deals.js fairPx). R: a rival's offer, or null.
export function equalsView(S, d, truth = false) { // what boardView returns, and raw (before anything its answers have given away), wants
  const A = S.cos[d.by], B = S.cos[d.tgt], M = d.moe, run = afterwards(S, d), q = quarrel(run, d), P = [], add = (k, label, v) => { if (Math.abs(v) > .02) P.push({ k, label, v }); return v; }, boss = B.ctrl, dd = diligence(S, A), F = fusion(S, A, B), C = contribution(S, A, B), c = B.ceo;
  const ref = d.announced ? d.p0 : D.unaffected(S, B), fair = D.fairPx(S, B, truth), fairA = D.fairPx(S, A, true) * Math.exp(-dd.own), rep = d.root === 'P' ? S.ents.P.rep ?? 50 : 50, o = run.theirs, eq = C.filter((x) => x.k !== 'mcap' && x.eqB != null), by = eq.length ? sum(eq, (x) => x.eqB * (x.k === 'ebitda' ? 2 : 1)) / sum(eq, (x) => (x.k === 'ebitda' ? 2 : 1)) : null;
  // a controller who would end without control sells it, whatever the rest of them do
  const sells = boss && run.boss1 !== boss, need = sells ? Math.max(q.need, .12 + (S.ents[boss]?.kind === 'raider' ? .15 * S.ents[boss].pat : boss === 'FAM' ? .2 : 0)) : q.need, odd = Math.max(0, .25 - o) * 9 + Math.max(0, o - .8) * 9;
  const anti = D.antitrustRisk(S, d.by, d.tgt), R = D.rivalOf(S, d), slide = Math.max(0, D.walkouts(S, d.root).length ? 1 - D.credence(S, d.root) : 0);
  const own = (x) => Math.log(clamp(x, .001, .999) / (1 - clamp(x, .001, .999))), theirs = (r) => r * (B.shares - pos(S, A.id, B.id)) / (A.shares + r * (B.shares - pos(S, A.id, B.id)));
  const rich = (r) => .3 * Math.min(0, clamp(Math.log(r * fairA / Math.max(fair, 1e-6)) - Math.log(r * dd.px / ref), -.8, .8)); // shares that stand far above their company's accounts, or their own far below, are a reason to wait
  const worth = (r) => K * (rich(r) + .5 * Math.log(r * dd.px / ref) + .35 * clamp(Math.log(r * fairA / Math.max(fair, 1e-6)), -.8, .8) + (by == null ? .15 * Math.log(r * dd.px / ref) : .15 * clamp(own(theirs(r)) - own(by), -.8, .8)) - need);
  const r = d.stock.ratio, table = 5 * (M.seats / TABLE - clamp(o, .3, .6)), job = boss ? 0 : M.boss === 'theirs' ? .1 + .5 * c.loyal : -(.35 + 1.1 * c.loyal);
  const rest = add('start', boss ? `${nameOf(S, boss)} decides, and is in no hurry` : 'A board that was not looking for a partner', boss ? -.45 : -.2) + add('table', M.seats / TABLE >= o ? `${M.seats} seats of ${TABLE}` : `Only ${M.seats} seats of ${TABLE} for ${pct(o, 0)} of the shares`, clamp(table, -1.6, 1)) + add('job', M.boss === 'theirs' ? `${c.name} would run it` : `${c.name} would be out of a job`, job) + add('fit', F.syn >= 0 ? 'The two fit' : 'The market would take something off the two together', clamp(K * Math.log(Math.max(.4, 1 + (F.ev1 - F.ev0) / Math.max(mcap(A) + mcap(B), 1e-9))), -5, .8))
    + add('odd', o < .25 ? 'That is a purchase without a premium, under another name' : 'They are too large for this to be a merger', -odd) + add('fam', 'The founding family has views', boss ? 0 : -1.4 * groupStake(S, 'FAM', B)) + add('rep', 'Your reputation', (rep - 50) / 100 * 1.2) + add('cred', 'You have walked away before', -1.8 * slide) + add('stress', 'The alternatives are worse', 1.8 * clamp((B.h - .03) / .1, 0, 1)) + add('weak', `${A.name} is the weaker of the two`, -2 * clamp((A.h - .03) / .1, 0, 1))
    + add('anti', 'The agencies would fight it', -2.4 * anti.second * anti.block) + add('sour', 'There is history between you', -.5 * Math.min(2, S.flags.ma?.sour?.[`${d.root}:${B.id}`] || 0)); const under = (x) => (R && x * dd.px < R.v * 1.005 ? -8 : 0); if (R) add('rival', `${nameOf(S, R.d.by)} is offering ${fpx(R.v)}`, under(r)); // nobody signs for less than what is already on the table
  const v = Math.log(r * dd.px / ref), f = Math.log(r * fairA / Math.max(fair, 1e-6)); const at = Math.abs(v) < .005 ? 'at the market' : `${v >= 0 ? `${pct(Math.exp(v) - 1, 0)} over` : `${pct(1 - Math.exp(v), 0)} under`} the market`, how = dd.own > .01 ? ' without your own buying' : Math.abs(dd.gap) >= .01 ? ', on the results you have not published' : ''; add('value', need > .02 ? `Your offer is ${at}${how}, and ${q.k === 'votes' || sells ? 'control' : q.k === 'block' ? 'a block of that size' : 'the table'} costs about ${pct(Math.exp(need) - 1, 0)}` : at[0].toUpperCase() + at.slice(1) + how, K * .5 * (v - need)); add('fair', f - need >= 0 ? 'Your shares look sound against theirs' : 'On the accounts your shares are the dearer', K * (.35 * (clamp(f, -.8, .8) - need) + rich(r))); if (by != null) add('part', theirs(r) >= by ? `They would own ${pct(theirs(r), 0)} and bring ${pct(by, 0)}` : `They bring ${pct(by, 0)} and would own only ${pct(theirs(r), 0)}`, K * .15 * (clamp(own(theirs(r)) - own(by), -.8, .8) - need));
  if (dd.k < 1 - GAP) add('books', `Their accountants would mark your shares down by ${pct(1 - dd.k, 0)}`, K * .5 * Math.log(dd.k)); const lift = (ratio) => clamp(lgt(rest + worth(ratio) + under(ratio)), .005, .985), raw = lift(r), x = recall(S, d), odds = x ? clamp((raw - x.lo) / Math.max(x.hi - x.lo, 1e-6), .01, .985) : raw;
  let lo = r / 4, hi = r * 6; for (let i = 0; i < 26; i++) { const m = Math.sqrt(lo * hi); if (lift(m) < .62) lo = m; else hi = m; }
  return { who: boss || 'board', name: boss ? nameOf(S, boss) : `The board of ${B.name}`, odds, raw, ask: sig(hi * A.px, 4), askRatio: sig(hi, 4), fair, ref, stance: odds > .7 ? 'receptive' : odds > .4 ? 'undecided' : odds > .15 ? 'cool' : 'hostile', parts: P.sort((a, b) => Math.abs(b.v) - Math.abs(a.v)), run, quarrel: q, need, dd, fusion: F, contribution: C, brings: by };
}
// Its own terms: what it would sign, given how hard it is to please (u). First what it minds most of the job and the table, and the rest in the ratio. null: nothing he could decently offer would do.
const CAP = (run, need) => (need > .1 ? 1.45 : need > NEED.board ? 1.27 : 1.16), more = (d, t) => ({ ...d, moe: { ...d.moe, seats: t.seats, boss: t.boss }, stock: { ...d.stock, ratio: d.stock.ratio * t.k } });
export function ownTerms(S, d, u, truth = true) { // {k, seats, boss, raw}
  const say = (t) => equalsView(S, more(d, t), truth), at = Math.min(.97, u + .03); if (u > .95) return null; const base = say({ k: 1, seats: d.moe.seats, boss: d.moe.boss }), cap = CAP(base.run, base.need), loyal = S.cos[d.tgt].ceo.loyal, full = clamp(Math.max(5, Math.round(base.run.theirs * TABLE)), ...SEATS);
  const fits = (t, top) => { if (say({ ...t, k: top }).raw < at) return null; let lo = 1, hi = top; if (say({ ...t, k: 1 }).raw >= at) return { ...t, k: 1 }; for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (say({ ...t, k: m }).raw >= at) hi = m; else lo = m; } return { ...t, k: hi }; };
  const now = { seats: d.moe.seats, boss: d.moe.boss }, job = now.boss === 'ours' && !S.cos[d.tgt].ctrl && { ...now, boss: 'theirs' }, seat = now.seats < full && { ...now, seats: now.seats + 1 }, tries = [[now, 1.04], ...(loyal > .5 ? [[job, 1.03], [seat, 1.05]] : [[seat, 1.04], [job, 1.05]]), [job && { ...job, seats: Math.max(now.seats, full) }, 1.06], [now, 1.1], [{ ...(job || now), seats: Math.max(now.seats, full) }, cap]];
  for (const [t, top] of tries) { const x = t && fits(t, top); if (x && (x.k > 1.0005 || x.seats !== now.seats || x.boss !== now.boss)) return { ...x, k: Math.ceil(x.k * 1000) / 1000 }; } return null;
}
export function answers(S, d, v = equalsView(S, d)) { // the three things it may say, as anybody outside could work them out: {yes, terms, no}. They come to one
  const x = recall(S, d), lo = x?.lo ?? 0, hi = x?.hi ?? 1, full = clamp(Math.max(5, Math.round(v.run.theirs * TABLE), d.moe.seats), ...SEATS), best = equalsView(S, more(d, { k: CAP(v.run, v.need), seats: full, boss: S.cos[d.tgt].ctrl ? d.moe.boss : 'theirs' })).raw, top = clamp((Math.min(best - .03, .95) - lo) / Math.max(hi - lo, 1e-6), 0, 1); return { yes: v.odds, terms: Math.max(0, top - v.odds), no: Math.max(0, 1 - Math.max(top, v.odds)) };
}
export const termsSaid = (S, d, t) => { const B = S.cos[d.tgt], L = [t.k > 1.0005 && `${sig(d.stock.ratio * t.k, 4)} shares for each of theirs instead of ${sig(d.stock.ratio, 4)}`, t.seats !== d.moe.seats && `${t.seats} seats of ${TABLE} instead of ${d.moe.seats}`, t.boss !== d.moe.boss && `${B.ceo.name} as chief executive`].filter(Boolean); return L.length > 1 ? `${L.slice(0, -1).join(', ')} and ${L.at(-1)}` : L[0] || 'the terms you proposed'; };

// ---------- names ----------
const LEGAL = /[ ,]+(Corp|Corp\.|Inc|Inc\.|Company|Holdings|Group|Trust|International|Industries|Enterprises|Systems|Incorporated|Limited|Ltd|plc|Co|Co\.)$/i;
const stem = (n) => { let x = n; for (let i = 0; i < 2; i++) { const y = x.replace(LEGAL, ''); if (y.length < 3) break; x = y; } return x.replace(/,.*$/, ''); }, PLAIN = /^(Great|Golden|Second|Three|Silver|Harbor|Corner|County|Dollar|Thunder|Continental|Consolidated|Amalgamated|Federated|General|National|Northern|Evening|Prudent|Regional|Refrigerated|Physicians')$/;
const brief = (n) => { const w = stem(n).split(' '); return w[0].length > 5 && !PLAIN.test(w[0]) || w.length < 2 ? w[0] : w.slice(0, w[1] === '&' || w[1] === 'of' ? 3 : 2).join(' '); }; // the word people would go on calling it by
export const bothNames = (a, b) => `${brief(a)} ${brief(b)}`;
export const nameAfter = (S, d) => { const A = S.cos[d.by], B = S.cos[d.tgt]; return d.moe.name === 'theirs' ? B.name : d.moe.name === 'both' ? bothNames(A.name, B.name) : A.name; };

// ---------- whom to merge with ----------
// The terms a first letter would open with: the two at the market, seats by ownership, and the larger side's chief executive.
export function opening(S, A, B) { const r = sig(D.unaffected(S, B) / A.px, 4), Q = B.shares - pos(S, A.id, B.id), o = Q * r / (A.shares + Q * r); return { ratio: r, seats: clamp(Math.round(o * TABLE), ...SEATS), boss: o > .52 ? 'theirs' : 'ours', name: 'both' }; }
const specOf = (A, B, t) => ({ kind: 'merger', by: A.id, tgt: B.id, mix: { cash: 0 }, ratio: t.ratio, moe: { seats: t.seats, boss: t.boss, name: t.name } });
export function barred(S, A, B) { // why not, and what can be done instead: {why, to: [label, screen, param]} or null
  if (B === A) return { why: 'That is the same company.' }; if (B.status === 'dead') return { why: `${B.name} no longer exists.` };
  if (B.ctrl === 'P') { const all = groupStake(S, 'P', B) > .9999; return { why: `You run both already, so there is no board across the table. ${all && B.holders[A.id] ? `${B.name} can be folded into its parent.` : all ? `If ${A.name} owned all of ${B.name}, it could be folded in.` : `Buy out the other holders of ${B.name} first. A company that owns all of another can fold it in.`}`, to: all ? ['Its own page', 'empire', B.id] : ['Buy out the others', 'deals', B.id] }; }
  if (B.status === 'ch11') return { why: 'It is in chapter 11. It can be sold under section 363 or merged through a plan, and either needs the judge as well as its board.', to: ['Go to court', 'court', B.id] };
  if (B.status === 'private') return { why: veiled(S, B) ? 'It is private, and is bought from its owner, on its own page.' : 'It is private. Its owner may sell it for your shares, but the deal is with him and not with a board.', to: ['Look it up', 'company', B.id] };
  if (D.standstill(S, 'P', B.id)) return { why: 'You were paid to stay away from it.' }; if (LMT.lmtActive?.(S, B.id)) return { why: 'It is in the middle of a debt exchange, and nobody knows who its lenders will be.' };
  const d = S.deals.find((x) => x.tgt === B.id && x.announced && x.kind !== 'proxy'); if (d) return { why: `${nameOf(S, d.by)} is already bidding for it, at ${fpx(D.offerVal(S, d))} a share.`, to: ['See that bid', 'deals', d.id] }; return null;
}
export function unable(S, A) { // why this company of his cannot propose one at all, and what it can do instead
  if (!A || A.status === 'dead') return 'There is no such company.'; if (A.ctrl !== 'P') return `You do not run ${A.name}. Its board writes its own letters.`; if (A.status === 'ch11') return `${A.name} is in chapter 11. It can merge through a plan, and not by letter.`;
  if (A.status !== 'public') return `${A.name} is private. Its shares have no market price, and holders of a listed company will not take them. It can buy a company for cash, or you can float it first.`; if (LMT.lmtActive?.(S, A.id)) return `${A.name} is in the middle of a debt exchange. Finish that first.`; const lie = Inside.unsigned(S, A); if (lie) return lie;
  const on = S.deals.find((x) => x.moe && x.by === A.id && !['board', 'talks'].includes(x.stage)); if (on) return `${A.name} has already signed to merge with ${nameOf(S, on.tgt)}.`; const bid = S.deals.find((x) => x.tgt === A.id && x.announced && x.kind !== 'proxy'); return bid ? `There is an offer for ${A.name} itself on the table, from ${nameOf(S, bid.by)}. Answer that first.` : null;
}
const BUY = .25; // below this part of the result nobody would call it a merger
const cap1 = (t) => t[0].toUpperCase() + t.slice(1), join = (L) => `${cap1(L.join('; '))}.`;
export function partnerView(S0, aId, bId) { // one candidate: {id, name, ok, why, to, o (their part), ratio, gain0 (a share of his: at the market, or at the price of buying one too small to be an equal), gain (at the ratio their board would likely want), odds, vote (that its holders agree), lev0, lev1, eps, syn, same, anti, line, sc}
  const S = street(S0, bId, aId), A = S.cos[aId], B = S.cos[bId]; if (!A || !B) return null; const no = barred(S, A, B); if (no) return { id: bId, name: B.name, ok: false, ...no, sc: -99, line: no.why };
  const t = opening(S, A, B), q = D.draftOf(S, { ...specOf(A, B, t), loose: true }); /* one too small to be an equal is still one he might buy */ if (!q.ok) return { id: bId, name: B.name, ok: false, why: q.why, sc: -99, line: q.why }; const d = q.d, v = equalsView(S, d), F = v.fusion, o = v.run.theirs, anti = D.antitrustRisk(S, aId, bId);
  if (o > .96) { const why = `Your holders would own ${pct(1 - o, o > .995 ? 1 : 0)} of the result. That is not a merger, whatever it is called.`; return { id: bId, name: B.name, ok: false, why, sc: -99, line: why }; }
  const buy = o < BUY, w = buy ? D.boardView(S, { kind: 'merger', by: aId, tgt: bId, premium: .3, mix: { cash: 0 } }) : v, want = buy ? Math.max(w.ask || v.ref * 1.3, v.ref * 1.01) / A.px : v.askRatio, chance = buy ? .5 : v.odds, prem = want * A.px / v.ref - 1;
  // What it does to a share of his is worked out by the plan, the closing and the earnings that the room shows on its last pages: for an equal at the market, for a purchase in shares at the price its board would likely want
  const bid = buy ? D.draftOf(S, { kind: 'merger', by: aId, tgt: bId, px: want * A.px, mix: { cash: 0 } }) : q, X = D.outcome(S, bid.ok ? bid.d : d), dear = (A.shares + X.P.issued * want / Math.max((bid.ok ? bid.d : d).stock.ratio, 1e-9)) / (A.shares + X.P.issued), gain0 = X.p1 != null ? X.p1 / A.px - 1 : null, gain = gain0 == null ? null : (1 + gain0) / dear - 1, eps = X.acc?.pct ?? null, vote = buy ? null : D.voteOdds(S, { ...d, board: 'for', vs: X.vs }).odds, lev0 = X.P.pf.lev0, lev1 = X.P.pf.lev1;
  const good = [], bad = [], ind = F.lap > .3 ? F.same.map((i) => IND[i].name) : [], share = gain0 == null ? `nobody would lend what its closing takes` : Math.abs(gain0) < .005 ? 'a share of yours would hardly change' : `a share of yours would ${gain0 > 0 ? 'gain' : 'lose'} about ${pct(Math.abs(gain0), Math.abs(gain0) < .095 ? 1 : 0)}`;
  if (vote != null && vote < .4) bad.push('its holders would probably vote no'); if (ind.length) good.push(`both are in ${ind.slice(0, 2).join(' and ')}`); else if (F.disc1 > F.disc0 + .02) bad.push(`nothing in common, and the market takes ${pct(F.disc1, 0)} off for that`); else bad.push('a different trade');
  if (anti.level === 'high') bad.push('the agencies would call it unlawful'); else if (anti.level === 'review') bad.push('enough overlap for a second request'); if (lev0 != null && lev1 != null) { if (lev1 < lev0 - .3 && lev0 > 1) good.push(`debt falls from ${mult(lev0)} to ${mult(lev1)} EBITDA`); else if (lev1 > lev0 + .6 && lev1 > 2.5) bad.push(`debt rises to ${mult(Math.min(lev1, 40))} EBITDA`); }
  if (B.h > .06) bad.push('it may not last the wait'); if (eps != null && Math.abs(eps) > .03) (eps > 0 ? good : bad).push(`earnings a share ${spct(eps, 0)}`); if (o > .8) bad.push('it would swallow you'); if (B.ctrl) bad.push(`${nameOf(S, B.ctrl)} decides`);
  if (buy) bad.unshift(`buying it takes about ${pct(Math.max(0, prem), 0)} over the market`); else if (prem > .06) bad.push(`its board will likely want ${pct(prem, 0)} over the market`); else if (v.odds > .5) good.push('its board would probably listen'); if (D.fairPx(S, B, false) > v.ref * 1.15 && gain0 > 0) good.push(`bankers put it ${pct(D.fairPx(S, B, false) / v.ref - 1, 0)} above its price`);
  const sc = 14 * clamp(gain ?? -.3, -.3, .15) + 1.1 * chance * (vote ?? 1) - 1.6 * anti.second * anti.block * 2 - 2.5 * clamp(B.h - .03, 0, .2) * 5 - .12 * Math.max(0, (lev1 ?? 9) - Math.max(3, lev0 ?? 0)) - 2 * Math.max(0, o - .75) + (ind.length ? .25 : 0), but = (x, i) => (i ? x : `but ${x}`);
  return { id: bId, name: B.name, ok: true, ind: B.ind, mcap: mcap(B), size: mcap(B) / mcap(A), o, ours: 1 - o, buy, ratio: t.ratio, askRatio: want, prem, gain, gain0, odds: v.odds, vote, lev0, lev1, eps, syn: F.syn, same: ind, anti: anti.level, runs1: v.run.runs1, pct1: v.run.pct1, good, bad, line: `${cap1(share)}. ${join([...good.slice(0, 2), ...bad.slice(0, good.length ? 2 : 3).map(good.length ? but : (x) => x)])}`, sc };
}
// The equals first, then those too small to be one, each best first. Sizes and trades sort out most of a market of 270 before anybody's board is asked about.
export function partners(S, id, n = 30) { // pure; what anybody could know of the others
  const A = S.cos[id]; if (unable(S, A)) return []; const mine = new Set(A.segs.map((s) => s.ind)), secs = new Set(A.segs.map((s) => IND[s.ind].sec)), L = [];
  for (const k of S.order) { const B = S.cos[k]; if (B === A || B.status !== 'public' || B.ctrl === 'P' || S.deals.some((x) => x.tgt === k && x.announced && x.kind !== 'proxy')) continue; const z = Math.log(mcap(B) / mcap(A)); if (!isFinite(z)) continue; L.push([k, z > -1.15, -Math.max(0, Math.abs(z) - 1.1) + (B.segs.some((s) => mine.has(s.ind)) ? 1.6 : B.segs.some((s) => secs.has(IND[s.ind].sec)) ? .7 : 0) - 6 * clamp(B.h - .05, 0, .2)]); }
  const best = (big, m) => L.filter((x) => x[1] === big).sort((a, b) => b[2] - a[2]).slice(0, m), V = [...best(true, Math.max(30, n)), ...best(false, Math.max(16, n / 2))].map(([k]) => partnerView(S, id, k)).filter((x) => x?.ok).sort((a, b) => a.buy - b.buy || b.sc - a.sc), E = V.filter((x) => !x.buy).slice(0, n); return [...E, ...V.filter((x) => x.buy).slice(0, Math.max(6, n - E.length))].slice(0, n + 6);
}
export const specFor = (S, aId, bId, t = null) => { const X = street(S, bId, aId), A = X.cos[aId], B = X.cos[bId]; return specOf(A, B, { ...opening(X, A, B), ...t }); };
