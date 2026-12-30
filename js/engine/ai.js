// The competition. Ten raiders with money, tempers and habits, and sixteen credit funds who trade
// quietly in the background. They use the same market, margin and deal functions as the player;
// nothing here prints money, and nothing here is told anything the tape does not already know.
//
// Rhythm: solvency weekly, portfolios every second week, schemes monthly, subsidiaries quarterly.
import { IND } from '../data/industries.js';
import { RAIDERS } from '../data/people.js';
import { rnd, chance, pick, rrange, clamp, lerp, sig, sum, mkRng, money, pct, px as fpx, DAYS_YR, DAYS_QTR } from './util.js';
import { news, inbox } from './news.js';
import { act, actionNames } from './sim.js';
import { cash, pos, controls, groupOf, groupStake, root, totalDebt, debtsOf, publicFloat, transferShares, retireShares, moveDebt, reduceDebt } from './ledger.js';
import { assetBeta, estEbitda, coRev, waterfall, fulcrum, defaultEV, segEV, congDisc, usual, unfiled, RANK } from './valuation.js';
import { account, netWorth, buyingPower, tradeEq, tradeDebt, tradeGov, placeOrder, liquidate } from './market.js';
import { quoteDebt, issueDebt, payDividend, buyback, minCash, fatOf } from './company.js';
import { sellSegment, goPublic, asListed } from './corp.js';
import { newCeo } from './state.js';
import * as deals from './deals.js';
import * as HG from './haggle.js';

const CAST = Object.fromEntries(RAIDERS.map((r) => [r.id, r]));
const mem = (S) => (S.flags.ai ||= { quip: -99, taunt: 0, deals: {} });
const B0 = (e, cool = 0) => (e.ai = { tgt: null, cool, swag: 1 }), brain = (e) => e.ai || B0(e);
export const raiders = (S) => RAIDERS.map((r) => S.ents[r.id]).filter(Boolean);
const active = (S) => raiders(S).filter((e) => !e.bust);
const truced = (S, e) => !!e.truce && e.truce.until > S.day;

// ---------- temperament ----------
// expo   gross exposure to risk assets as a multiple of net worth
// loan   most they will borrow from the prime broker, same units
// names  how many ideas they can hold at once         max  largest passive position
// exit   sell when the style's score falls below this  own  how many companies they care to run
const STYLE = {
  value:       { expo: .84, loan: 0,   names: 9,  max: .15, exit: -.16, own: 3 },
  quant:       { expo: 1.55, loan: .75, names: 22, max: .07, exit: -.03, own: 0, short: .3 },
  vulture:     { expo: .92, loan: .10, names: 8,  max: .09, exit: -.02, own: 4, debt: .55 },
  arbitrageur: { expo: 1.55, loan: .85, names: 11, max: .13, exit: .02,  own: 0, arb: .7 },
  activist:    { expo: .95, loan: .15, names: 10, max: .12, exit: -.05, own: 2 },
  raider:      { expo: .78, loan: .20, names: 9,  max: .10, exit: -.03, own: 4 },
  lbo:         { expo: .72, loan: .10, names: 8,  max: .10, exit: -.03, own: 6 },
  empire:      { expo: .80, loan: .15, names: 9,  max: .10, exit: -.06, own: 14 },
  greenmailer: { expo: .90, loan: .30, names: 8,  max: .14, exit: -.02, own: 0 },
  heir:        { expo: 1.4, loan: .60, names: 14, max: .11, exit: -.10, own: 4 },
};
const styleOf = (e) => STYLE[e.style] || STYLE.value;

// How each of them talks when a price is being discussed. yes: agrees. no: will not discuss it.
// ask: names a price. truce: offers one. Everything else they say is in data/people.js.
export const VOICE = {
  R01: { yes: 'Sold. The paddle number, please.', no: 'Withdrawn from the sale. Do not ask the auctioneer why.', ask: 'The reserve is printed on the card. It has not been met.', truce: 'We keep buying each other\'s lots at the wrong price. I propose we sit in different rooms for a while.' },
  R02: { yes: 'Accepted, for the reasons set out in my forthcoming letter.', no: 'I decline. An appendix follows.', ask: 'Your number contains an error. The error is the number.', truce: 'I propose a standstill. It has nine clauses, of which the ninth is that we both stop writing to the newspaper.' },
  R03: { yes: 'Well now, that is a perfectly friendly price. Take it home.', no: 'Oh, honey, no. That one is family.', ask: 'You are close, sugar. Close is for horseshoes.', truce: 'All this bidding is bad for the digestion. Come and sit on the porch and let us leave each other\'s things alone.' },
  R04: { yes: 'Go on, then. Bring a van.', no: 'Not for sale. I\'ve not finished weighing it.', ask: 'Bit light, that. I\'d want more for the copper.', truce: 'We could keep outbidding each other, or we could let somebody else overpay. I\'d sooner watch.' },
  R05: { yes: 'Accepted. Fair value exceeded by a sufficient margin.', no: 'Declined. The utility function has no term for this.', ask: 'Your offer is inside the confidence interval of an insult. Revise.', truce: 'Repeated game detected. Cooperation dominates. Please confirm.' },
  R06: { yes: 'I sell nothing. This, however, was in the way.', no: 'It has a pin on the map. One does not sell pins.', ask: 'For that sum you may visit it.', truce: 'Two empires sharing a border need a treaty. I have had one bound in leather.' },
  R07: { yes: 'That\'s more than it\'s worth, so yes.', no: 'I just got it warm. No.', ask: 'I did the sum. You are short, and it isn\'t close.', truce: 'I\'m too old to bid against somebody over breakfast. Let\'s each mind our own fields.' },
  R08: { yes: 'How gracious. I was just leaving.', no: 'I couldn\'t possibly. I have only just hung my coat.', ask: 'Such a thoughtful figure. Might it have a brother?', truce: 'One so dislikes unpleasantness between neighbours. Shall we agree not to call on each other for a time?' },
  R09: { yes: 'Done. Wire it before the close.', no: 'Not in that size, not today.', ask: 'You\'re wide. Tighten it up and ring me back.', truce: 'We\'re crossing each other on every book in town and the brokers are the only ones eating. Year off?' },
  R10: { yes: 'Oh, have it. I was only keeping it for the name.', no: 'The trustees would be cross. They are cross now, but they would be crosser.', ask: 'Someone told me it was worth more than that. I forget who, but he was wearing a tie.', truce: 'Isn\'t this exhausting? Let\'s not bid on each other\'s things until after the season.' },
};

// Pure: picks a line without touching the game's randomness, so any screen may call it.
export function raiderQuip(S, id, key = 'taunt') {
  const all = CAST[id]?.lines?.[key] || CAST[id]?.lines?.taunt; if (!all?.length) return ''; const said = S.flags.ai?.said || [], fresh = all.filter((x) => !said.includes(x)), L = fresh.length ? fresh : all;
  return L[Math.floor(rnd(mkRng(`${S.seed}:${id}:${key}:${Math.floor(S.day / 20)}`)) * L.length)];
}
const EVENT_GAP = 20, TAUNT_GAP = 48; // trading days. About one remark a month, whoever makes it.
export function say(S, id, key, { cos = [], imp = 1, lead } = {}) { // publish a line, unless somebody spoke recently
  const M = mem(S), e = S.ents[id]; if (!e || S.day - M.quip < (key === 'taunt' ? TAUNT_GAP : EVENT_GAP) && key !== 'bankrupt') return null;
  const line = raiderQuip(S, id, key), who = S.ents.P.name, co = S.cos[cos[0]]?.name;
  const intro = lead || { greet: `${e.short} on the arrival of ${who}`, outbid: `${e.short} raises the price of ${co || 'the target'}`, win: `${e.short} on winning ${co || 'the day'}`, lose: `${e.short} on losing ${co || 'the auction'}`, taunt: `${e.short}, asked about ${who}`, greenmail: `${e.short} writes to ${co || 'the board'}`, respect: `${e.short}, asked about ${who}`, bankrupt: `${e.short}, on the end of ${e.firm}` }[key] || e.short;
  const n = news(S, 'raider_quip', {}, { hl: `${intro}: “${line}”`, body: `${e.name} runs ${e.firm}. ${key === 'taunt' || key === 'respect' ? 'The remark was not solicited.' : 'No questions were taken.'}`, cos, imp });
  n.who = id; n.line = line; n.mood = key; M.said = [...(M.said || []), line].slice(-24); M.quip = S.day; if (key === 'taunt') M.taunt = S.day; return n;
}

// Relationships run from -1 (sends process servers) to +1 (sends fruit). They fade toward zero.
export function nudgeMood(S, rid, d, why = '') {
  const e = S.ents[rid]; if (!e || e.kind !== 'raider' || !isFinite(d)) return 0;
  e.mood = clamp((e.mood || 0) + (d < 0 ? d * (.6 + .8 * e.ruth) : d * (1.2 - .5 * e.ruth)), -1, 1);
  if (why) { (e.rel ||= []).push({ d: S.day, why, dm: sig(d, 2) }); if (e.rel.length > 8) e.rel.shift(); }
  return e.mood;
}

// ---------- reading the tape ----------
// One pass over the market shared by all ten of them. `cheap` is the log discount of the equity
// price to fundamentals: sentiment and risk appetite geared up by leverage, less order-flow noise.
export function scan(S) {
  const rows = [], by = {}, m = S.mac.mkt;
  for (const id of S.order) {
    const co = S.cos[id]; if (co.status !== 'public' || !(co.px > 0)) continue;
    const mc = co.px * co.shares, D = totalDebt(S, co), gear = clamp((co.v || mc + D) / Math.max(mc, 1e-6), 1, 3.5), n = co.pd.length;
    const r = { id, co, mc, D, h: co.h, e: estEbitda(co), adv: co.adv * co.px, fl: publicFloat(co) / co.shares, cheap: clamp(-(co.sent + .35 * assetBeta(co) * m) * gear - co.flow, -1.2, 1.2), mom: n > 25 ? clamp(Math.log(co.px / co.pd[Math.max(0, n - 126)]), -1, 1) : 0 };
    r.ev = mc + D - co.cash; r.lev = r.e > 0 ? D / r.e : 99; r.rich = clamp(co.cash / mc, 0, 1); r.brk = congDisc(co); // break-up value left on the table
    rows.push(r); by[id] = r;
  }
  return { rows, by };
}
const SCORE = { // what each temperament wants to own. Higher is better; zero is indifference.
  value: (r) => r.cheap * .6 + (r.co.segs[0].q - .5) * .25 - r.h * 3 - (r.lev > 4 ? .15 : 0),
  quant: (r) => r.mom * .35 - r.co.flow * 1.4 + r.cheap * .12 - r.h,
  vulture: (r) => r.cheap * .5 + (r.h > .03 && r.h < .15 ? .10 : -.05),
  arbitrageur: (r) => .12 + r.cheap * .2 - r.h * 3 - indVol(r) * .2,
  activist: (r) => r.cheap * .4 + r.rich * .3 + r.brk * .9 - r.mom * .45 - usual(r.co) * .10 - r.h * 2, // holders vote for change where they have been losing money
  raider: (r) => r.cheap * .5 + r.brk * 1.4 + r.rich * .3 - r.h * 1.5,
  lbo: (r) => r.cheap * .4 + (r.lev < 3 ? .1 : -.1) + (r.ev < r.e * 9 ? .1 : 0) - r.h * 2,
  empire: (r) => r.cheap * .3 - r.h * 1.5,
  greenmailer: (r) => r.cheap * .4 + r.rich * .4 - r.h * 2,
  heir: (r) => r.mom * .7 + .05 - r.h * .5, // buys what was in the paper
};
const indVol = (r) => IND[r.co.ind].vol;
const score = (e, r) => SCORE[e.style](r) + (e.likes.includes(r.co.ind) ? (e.style === 'empire' ? .22 : .10) : 0);

// ---------- portfolios ----------
const strategic = (S, e, co) => brain(e).tgt?.co === co.id || pos(S, e.id, co.id) > co.shares * .12 || co.ctrl === e.id;
function buy(S, e, co, usd, capFrac = .048) { // one clip: never more than three days' volume, never quietly past 5%
  const pill = co.def.pill || 1, q = Math.min(usd / co.px, co.adv * 3, co.shares * Math.min(capFrac, pill * .95) - pos(S, e.id, co.id), publicFloat(co) * .12);
  if (!(q * co.px > .25)) return 0; const r = tradeEq(S, e.id, co.id, q); return r.ok ? r.q * r.avg : 0;
}
function sell(S, e, co, usd, days = 4) {
  const have = pos(S, e.id, co.id); if (have <= 0 || co.status !== 'public') return 0;
  let q = Math.min(have, usd / co.px, co.adv * days); if (have - q < have * .08 || (have - q) * co.px < .2) q = Math.min(have, co.adv * days * 1.5);
  const r = tradeEq(S, e.id, co.id, -q); return r.ok ? -r.q * r.avg : 0;
}

function solvency(S, e) { // the prime broker calls on Fridays
  let a = account(S, e.id);
  if (a.excess < 0) { liquidate(S, e.id, -a.excess * 1.3); e.squeeze = S.day; a = account(S, e.id); }
  const B = brain(e); B.late = a.excess < 0 && a.loan > 0 ? (B.late || 0) + 1 : 0; // what is left will not sell, and the loan is still there
  if (a.nw < CAST[e.id].start * (a.loan > 0 ? .05 : .01) || B.late > 5) return fail(S, e, a);
  return a;
}

function manageBook(S, e, T, a) {
  const st = styleOf(e), B = brain(e), nw = a.nw; if (!(nw > 0)) return;
  // Everybody trims in a panic except the two who have been waiting for one.
  const calm = e.style === 'value' || e.style === 'vulture' ? 1 + clamp(-S.mac.mkt, 0, .3) * .5 : clamp(1.25 - S.mac.vix / 80, .6, 1);
  const goal = nw * st.expo * calm * (B.swag || 1), held = a.eqL + a.debt - a.eqS, lim = nw * st.loan * (B.swag || 1);
  if (st.arb) arbitrage(S, e, nw);
  if (st.debt) scavenge(S, e, nw);
  if (st.short) shortBook(S, e, T, nw, st);
  // exits: ideas that have stopped being ideas, positions that have outgrown them
  const mine = Object.keys(e.port.eq).filter((k) => e.port.eq[k].q > 0 && S.cos[k].status === 'public' && !strategic(S, e, S.cos[k])).map((k) => ({ r: T.by[k], v: e.port.eq[k].q * S.cos[k].px, age: S.day - e.port.eq[k].day })).filter((x) => x.r);
  for (const x of mine) x.s = score(e, x.r);
  mine.sort((x, y) => x.s - y.s);
  let need = Math.max(0, held - goal * 1.15, -e.cash - lim), n = mine.length;
  const hold = e.pat > .6 ? 200 : 25, swaps = e.pat < .4 ? 2 : 1; // the impatient make room for new ideas twice as fast
  mine.forEach((x, i) => {
    const stale = !B.arb?.[x.r.id] && x.age > hold && (x.s < st.exit || i < swaps && n >= st.names), fat = x.v > nw * st.max * 1.8;
    if (stale || n > st.names * 1.4 || need > 0) { const got = sell(S, e, x.r.co, stale ? x.v : Math.max(need, x.v * .5)); need -= got; if (got >= x.v * .95) n--; } else if (fat) sell(S, e, x.r.co, x.v * .3);
  });
  // entries: a few clips a fortnight into the best names with room for them
  let budget = Math.min(goal - held, e.cash + lim - nw * .02, buyingPower(S, e.id) * .5, nw * (.10 + .22 * e.risk)); if (budget < nw * .01) return;
  const want = nw * st.max, C = [];
  for (const r of T.rows) { if (r.mc < want * 3 && r.mc < nw * .2 || r.co.deal || r.h > .12 || r.adv < want * .006) continue; const s = score(e, r); if (s > Math.max(.04, st.exit + .05)) C.push([s + (e.port.eq[r.id] ? .03 : 0), r]); }
  C.sort((x, y) => y[0] - x[0]);
  for (const [, r] of C.slice(0, st.names)) {
    if (budget < nw * .008) break; const own = pos(S, e.id, r.id) * r.co.px; if (own > want * .8 || !own && n >= st.names) continue;
    const spent = buy(S, e, r.co, Math.min(want - own, want * .5, budget)); if (spent) { budget -= spent; if (!own) n++; }
  }
}

function shortBook(S, e, T, nw, st) { // the quant sells what is stretched, in size nobody will notice
  let tot = 0;
  for (const k of Object.keys(e.port.eq)) { const p = e.port.eq[k]; if (p.q >= 0) continue; const co = S.cos[k], r = T.by[k]; if (!r) { if (co.status === 'private') transferShares(S, 'PUB', e.id, co, -p.q, co.px); continue; } // a private company has no tape to cover on, so the lender is paid out at the mark
    const v = -p.q * co.px; if (score(e, r) > -.02 || co.deal || v > nw * .05) tradeEq(S, e.id, k, -p.q); else tot += v; }
  if (tot > nw * st.short || S.mac.vix > 40) return;
  const C = T.rows.filter((r) => r.mc > 1500 && r.h < .08 && !r.co.deal && r.co.short < r.co.shares * .02 && !(e.port.eq[r.id]?.q > 0)).map((r) => [score(e, r), r]).filter((x) => x[0] < -.16).sort((x, y) => x[0] - y[0]);
  for (const [, r] of C.slice(0, 2)) tradeEq(S, e.id, r.id, -Math.min(nw * .025 / r.co.px, r.co.adv * .8));
}

// Merger arbitrage: buy the target after the announcement if the spread overpays for the risk.
function arbitrage(S, e, nw) {
  const B = brain(e), A = (B.arb ||= {});
  for (const id of Object.keys(A)) { const co = S.cos[id]; if (!co || co.status !== 'public' || !pos(S, e.id, id)) { delete A[id]; continue; } if (!co.deal) { sell(S, e, co, 1e9, 6); if (!pos(S, e.id, id)) delete A[id]; } }
  let room = nw * styleOf(e).arb * (B.swag || 1) - sum(Object.keys(A), (id) => pos(S, e.id, id) * S.cos[id].px);
  for (const d of S.deals) {
    const co = S.cos[d.tgt], v = bidPx(S, d); if (!inPlay(d) || !co || co.status !== 'public' || !(v > 0) || d.kind === 'proxy' || d.root === e.id) continue;
    const sp = v / co.px - 1, odds = clamp(isFinite(d.odds) ? d.odds : .65, .05, .98), ev = odds * sp - (1 - odds) * .16; if (ev < .008 || room < nw * .02) continue;
    const c = buy(S, e, co, Math.min(room, nw * .14 * clamp(ev / .03, .4, 1)), .094); if (c) { A[co.id] = S.day; room -= c; }
  }
}

// Distressed debt: find the fulcrum, the class where value runs out, and own enough of it to matter.
function scavenge(S, e, nw) {
  const p = e.port.debt; let held = 0;
  for (const k of Object.keys(p)) { const D = S.debts[k], co = S.cos[D.co]; if (D.px > .965 && co.h < .06 || D.px > .9 && co.h < .03) tradeDebt(S, e.id, k, -p[k].q); else held += p[k].q * D.px; }
  let room = Math.min(nw * styleOf(e).debt - held, e.cash + nw * .1, buyingPower(S, e.id) * .4); if (room < nw * .015) return;
  const C = [];
  for (const id of S.order) {
    const co = S.cos[id], bust = co.status === 'ch11'; if (co.status === 'dead' || !co.debt.length || !bust && co.h < .07 || co.ctrl === e.id) continue;
    const ev = bust ? co.ev * .93 : defaultEV(co.ev, totalDebt(S, co), co.v), f = fulcrum(waterfall(S, co, { ev, cash: co.cash * .5, admin: ev * .05 })), D = f && S.debts[f.id];
    if (!D || D.kind === 'RCF' || D.kind === 'DIP' || D.px > .82 || D.px < .06 || D.face < 12) continue;
    C.push([(1 - D.px) * .5 + clamp(f.rec / D.px, 0, 1.6) * .5 + (e.likes.includes(co.ind) ? .12 : 0) + (bust ? .1 : 0), D]);
  }
  C.sort((x, y) => y[0] - x[0]);
  for (const [, D] of C.slice(0, 3)) {
    const own = D.holders[e.id] || 0, face = Math.min(D.face * .45 - own, D.face * .14, Math.min(nw * .09 - own * D.px, room) / D.px); if (face * D.px < .5) continue;
    const r = tradeDebt(S, e.id, D.id, face); if (r.ok) room -= r.q * r.avg;
  }
}

// ---------- the credit funds ----------
// Holdings drift toward whoever the paper now suits: CLOs may not sit on triple-C loans, mutual
// funds dislike explaining them, and distressed desks exist to be sold to. Trades cross at the mark.
const SHUN = { clo: .30, mutual: .20, insurer: .24, bankdesk: .30, private: .05 };
export function fundsTrade(S) {
  const F = Object.values(S.ents).filter((e) => e.kind === 'credit'), vult = F.filter((f) => f.fk === 'distressed'), par = F.filter((f) => f.fk === 'clo' || f.fk === 'mutual');
  if (!vult.length || !par.length) return 0; let n = 0;
  const cross = (from, to, D, face) => { const x = moveDebt(S, from, to, D, face, D.px); if (x > 0) { if (S.ents[from]) cash(S, from, x * D.px, 'trade'); if (S.ents[to]) cash(S, to, -x * D.px, 'trade'); n++; } };
  for (const id of S.order) {
    const co = S.cos[id]; if (co.status === 'dead' || !co.debt.length) continue; const bad = co.h > .09 || co.rat >= 16 || co.status === 'ch11', good = co.h < .03 && co.rat < 15; if (!bad && !good) continue;
    for (const i of co.debt) {
      const D = S.debts[i]; if (!D || D.face < 5 || D.kind === 'RCF' || D.kind === 'DIP') continue;
      if (bad && D.px < .93) for (const k of Object.keys(D.holders)) {
        const f = S.ents[k], w = k === 'ST' ? .10 : SHUN[f?.kind === 'credit' ? f.fk : ''] || 0; if (!w || !chance(S, .45)) continue;
        const to = pick(S, vult); cross(k, to.id, D, D.holders[k] * w * rrange(S, .5, 1.3) * (.6 + to.aggr * .5));
      } else if (good && D.px > .96) for (const f of vult) if (D.holders[f.id] && chance(S, .4)) cross(f.id, chance(S, .4) ? 'ST' : pick(S, par).id, D, D.holders[f.id] * rrange(S, .3, .8));
    }
  }
  return n;
}

// ---------- schemes ----------
// HUNT: chance per month of going looking. TOE: opening stake they like to hold before anyone knows.
const HUNT = { value: .05, quant: 0, vulture: .07, arbitrageur: 0, activist: .65, raider: .40, lbo: .40, empire: .38, greenmailer: .70, heir: .22 };
const TOE = { value: .03, vulture: .04, activist: .096, raider: .049, lbo: .02, empire: .03, greenmailer: .094, heir: .045 };
// Live deals sit in S.deals; finished ones move to deals.pastDeals. `announced` is false while an approach
// is private, and raiders do not read each other's post.
const inPlay = (d) => d.announced !== false, bidPx = (S, d) => deals.offerVal?.(S, d) || d.px || 0;
export const finishedDeals = (S) => deals.pastDeals?.(S) || [];
export const wonDeal = (r) => !!r && !['dead', 'lost', 'failed', 'dropped', 'withdrawn', 'expired', 'blocked'].includes(r.out ?? r.stage);
// Whom he is after is his own business until he says so: a filed stake, an announced bid, or a letter to the player. Until then his prices are any holder's, so that asking for one tells nobody.
const after = (S, e, co) => { const t = e.ai?.tgt; return t?.co === co.id && (!!t.open || S.flags.ma?.stk?.[co.id]?.[e.id]?.filed != null || S.deals.some((d) => d.root === e.id && d.tgt === co.id && d.announced)); };
const dealBy = (S, id) => S.deals.find((d) => d.root === id || d.by === id) || null;
const playerIn = (S, co) => root(S, co.id) === 'P' || groupStake(S, 'P', co) > .04;

export function firepower(S, e, a = account(S, e.id)) { // cash plus what could be raised in a month without embarrassment
  let liq = 0; for (const k in e.port.eq) { const p = e.port.eq[k], co = S.cos[k]; if (p.q > 0 && co.status === 'public' && !strategic(S, e, co)) liq += Math.min(p.q, co.adv * 15) * co.px; }
  return Math.max(0, Math.min(Math.max(0, e.cash) + .6 * liq + a.debt * .4, a.nw * .7));
}
function raiseCash(S, e, need) { // turn the liquid book into money before the wire is due
  for (const k of Object.keys(e.port.eq).sort((x, y) => S.cos[y].adv * S.cos[y].px - S.cos[x].adv * S.cos[x].px)) { if (e.cash >= need) break; const co = S.cos[k]; if (e.port.eq[k].q > 0 && !strategic(S, e, co)) sell(S, e, co, need - e.cash, 12); }
  for (const k of Object.keys(e.port.debt)) { if (e.cash >= need) break; tradeDebt(S, e.id, k, -e.port.debt[k].q); }
  return e.cash;
}
const undisturbed = (S, co, d) => co.pd[co.pd.length - 2 - (S.day - d.d0)] || co.px; // last close before the bid
const debtRoom = (r) => clamp(6.2 * Math.max(r.e, 0) - r.D, 0, r.ev * .62); // what lenders would put on the target itself

function findTarget(S, e, T, a) {
  const fp = firepower(S, e, a), st = styleOf(e), own = groupOf(S, e.id).length, C = [], small = ['activist', 'greenmailer'].includes(e.style);
  if (!small && own >= st.own) return null;
  // The player's listed companies attract attention in proportion to difficulty and to history between the two.
  const nerve = truced(S, e) ? 0 : clamp(.5 * S.diff.ai * (1 - .9 * (e.mood || 0)), .05, 1), bold = chance(S, nerve);
  for (const r of T.rows) {
    const co = r.co, P = playerIn(S, co); if (co.deal || co.ctrl === e.id || deals.standstill?.(S, e.id, co.id) || r.h > .16 || r.mc < 25 || P && !bold) continue;
    if (co.ctrl && !(co.ctrl === 'P' && (small ? r.fl > .2 : groupStake(S, 'P', co) < .5))) continue; // a majority holder ends a takeover, though not a nuisance
    if (!small && ((co.holders.FAM || 0) > co.shares * .3 || (co.holders.SPN || 0) > co.shares * .3)) continue;
    let s;
    if (small) { const cost = r.mc * TOE[e.style]; if (cost > a.nw * .22 || cost < a.nw * .012 || co.def.pill && co.def.pill < .08) continue; s = score(e, r) + (r.rich > .1 ? .1 : 0); }
    else { // only the heir pays a premium for something already dear
      const eq = r.mc * 1.32 - debtRoom(r) * (e.style === 'lbo' ? 1 : .6); if (eq > fp * .95 || r.mc < a.nw * .025 || e.style !== 'heir' && r.cheap < .02 && !P) continue; s = score(e, r) + clamp(r.mc / a.nw, 0, .6) * .25; }
    if (co.ctrl === 'P') s += .22 - .3 * (e.mood || 0); C.push([s, r]);
  }
  C.sort((x, y) => y[0] - x[0]); const yours = C.find((x) => x[1].co.ctrl === 'P'); if (yours && chance(S, .45)) return yours[1]; const top = C.slice(0, 5).filter((x) => x[0] > -.1 || e.style === 'heir');
  return top.length ? pick(S, top)[1] : null;
}
const walkaway = (e, base, r) => base * (1 + (e.style === 'heir' ? .75 : .28 + .32 * e.risk) + clamp(r?.cheap || 0, -.2, .35) * .5);

function scheme(S, e, T, a) {
  const B = brain(e); if (B.tgt) return pursue(S, e, T, a);
  for (const d of S.deals) if (d.root !== e.id && d.root !== 'P' && inPlay(d) && contest(S, e, d, null, T.by[d.tgt], a)) return;
  if (S.day < B.cool || S.mac.cr > 3.4 && e.style !== 'vulture' || !chance(S, HUNT[e.style] || 0)) return;
  const r = findTarget(S, e, T, a); if (!r) return;
  const co = r.co, goal = Math.min(TOE[e.style] || .04, (co.def.pill || 1) * .9), q = Math.min(co.shares * goal - pos(S, e.id, co.id), a.nw * .2 / co.px);
  B.tgt = { co: co.id, d0: S.day, mode: 'toe', goal, base: co.px };
  if (q * co.px > .3) placeOrder(S, { eid: e.id, co: co.id, side: 1, q, part: .22, limit: co.px * 1.24, exp: S.day + 80 }); // quietly, as a modest part of the volume
}

function pursue(S, e, T, a) {
  const B = brain(e), t = B.tgt, co = S.cos[t.co], age = S.day - t.d0, r = T.by[t.co];
  const quit = (cool = 90) => { S.orders = S.orders.filter((o) => !(o.eid === e.id && o.co === t.co)); B.tgt = null; B.cool = S.day + Math.round(cool * (1.4 - e.risk) * rrange(S, .7, 1.4)); };
  if (!co || co.status === 'dead' || co.status === 'ch11' || co.ctrl === e.id) return quit(co?.ctrl === e.id ? 150 : 40);
  const own = S.deals.find((x) => x.tgt === co.id && x.root === e.id), d = S.deals.find((x) => x.tgt === co.id && x.root !== e.id && inPlay(x) && x.kind !== 'proxy');
  if (own) { t.mode = 'bid'; return defendBid(S, e, own, t, r); }
  if (d) { if (!contest(S, e, d, t, r, a)) quit(20); return; } // someone else got there first. The stake will do nicely either way
  if (t.mode === 'bid') { // our own offer has ended without control
    sell(S, e, co, 1e9, 5); return quit(160);
  }
  if (co.ctrl && co.ctrl !== 'P' || co.status !== 'public' || playerIn(S, co) && truced(S, e)) return quit(30);
  const stake = groupStake(S, e.id, co);
  if (t.mode === 'toe') { if (stake < t.goal * .85 && age < 85) return; if (stake < .035 && ['activist', 'greenmailer'].includes(e.style)) return quit(30); }
  if (e.style === 'activist' || t.mode === 'camp' || ((e.style === 'value' || e.style === 'raider') && r && r.cheap > .08 && stake > .045 && stake < .5 && chance(S, .10))) return campaign(S, e, co, r, t, quit);
  if (e.style === 'greenmailer') return greenmail(S, e, co, r, t, quit);
  if (age > 200) return quit(60);
  bid(S, e, co, r, t, a, quit);
}

// Opening bids. deals.js decides what is financeable and how it turns out; we decide whether to ask.
function bid(S, e, co, r, t, a, quit) {
  if (!r) return quit(40);
  const prem = clamp({ raider: .27, lbo: .27, empire: .25, heir: .46, value: .22, vulture: .18 }[e.style] + clamp(r.cheap, -.15, .3) * .3 + rrange(S, -.05, .06), .12, .7), px = sig(Math.max(co.px, t.base * .95) * (1 + prem), 4);
  const kind = e.style === 'lbo' ? 'lbo' : ['empire', 'value'].includes(e.style) && chance(S, .6) ? 'merger' : 'tender', hostile = e.style === 'raider' || e.style === 'empire' && kind === 'tender';
  // An empire bids through whichever subsidiary is already in the trade: its balance sheet, its overlap, its problem.
  const via = e.style === 'empire' ? groupOf(S, e.id).map((id) => S.cos[id]).filter((c) => c.status !== 'ch11' && !c.deal && c.h < .03 && c.id !== co.id && c.px * c.shares > r.mc * 1.2 && c.segs.some((s) => s.ind === co.ind)).sort((x, y) => y.cash - x.cash)[0] : null;
  const x = launch(S, e, { kind, by: via?.id || e.id, tgt: co.id, px, pct: 1, hostile }, walkaway(e, t.base, r));
  if (!x.ok) { t.tries = (t.tries || 0) + 1; if (t.tries > 2 || chance(S, .35)) quit(45); return; }
  t.mode = 'bid'; t.base = co.px; if (playerIn(S, co)) say(S, e.id, 'outbid', { cos: [co.id], lead: `${e.short} bids for ${co.name}` });
}
function launch(S, e, spec, cap = Infinity) { // look before leaping: financing gap first, then the board's number, then the odds
  if (!deals.startDeal || !deals.previewDeal || dealBy(S, e.id)) return { ok: false, msg: 'Busy.' };
  let sp = { ...spec }, pv = deals.previewDeal(S, sp); const look = (o) => { sp = { ...sp, ...o }; pv = deals.previewDeal(S, sp); };
  if (sp.kind !== 'proxy') {
    const ask = pv?.board?.ask; if (sp.kind !== 'tender' && pv?.board?.odds < .4 && ask > sp.px && ask * 1.01 <= cap) look({ px: sig(ask * rrange(S, .97, 1.03), 4) });
    if (pv?.gap > 0 && sp.by === e.id) { raiseCash(S, e, Math.max(0, e.cash) + pv.gap * 1.25); look({}); }
    if (pv?.gap > 0 && sp.kind === 'tender' && sp.pct === 1) look({ pct: .51 }); // half the shares are quite enough to choose the directors
  }
  if (!pv?.ok || pv.odds < (e.style === 'heir' ? .05 : sp.kind === 'proxy' ? .2 : .28 - .15 * e.risk)) return { ok: false, msg: pv?.why || 'The odds do not justify the fees.' };
  return deals.startDeal(S, sp) || { ok: false };
}
function defendBid(S, e, d, t, r) { // rejections and rival bids are answered by deals.js as they happen; this is the last-week raise
  if (d.kind !== 'tender' || !(d.exp - S.day < 12) || !(d.odds < .55) || (t.raised || 0) >= 2 || !deals.raiseOffer) return;
  const v = bidPx(S, d), px = sig(v * rrange(S, 1.04, 1.09), 4); if (px > (d.cap ?? walkaway(e, t.base, r)) || !chance(S, .35 + .5 * e.risk)) return; if (deals.raiseOffer(S, d.id, d.px * px / v, { ai: true })?.ok) t.raised = (t.raised || 0) + 1;
}
const zeal = (e, co) => (.6 + .7 * e.risk) * (e.likes.includes(co.ind) ? 1.6 : 1), nerve = (S, e, co, near) => (near ? .32 : .08) * S.diff.ai * (1 - .7 * (e.mood || 0)) * zeal(e, co); // how likely one of them is to answer a bid by the player
// The chance that at least one of them tops a bid by the player at v a share, by the tests contest() applies. Pure: deals.js quotes it in the odds.
// Those who have looked at this price and passed do not look twice.
export function gatecrash(S, co, v, base, d = null) {
  let q = 1; if (co.status !== 'public') return 0; const mc = v * 1.08 * co.shares, r = before(S, co, base);
  for (const e of active(S)) { if (!TOPPERS.includes(e.style) || truced(S, e) || dealBy(S, e.id) || d?.id && S.flags.ai?.topped?.[`${d.id}:${e.id}:${sig(d.px, 5)}`] || v * 1.08 > walkaway(e, base, r)) continue; const a = account(S, e.id); if (mc < a.nw * .012 || mc - debtRoom(r) * (e.style === 'lbo' ? 1 : .6) > firepower(S, e, a)) continue; q *= 1 - clamp(nerve(S, e, co, after(S, e, co)), 0, 1); }
  return 1 - q;
}
const TOPPERS = ['raider', 'lbo', 'empire', 'heir', 'value'];
// The target as it stood before the player's bid: what somebody else would pay for it does not rise because the price has.
function before(S, co, px) { const mc = px * co.shares, D = totalDebt(S, co), gear = clamp((co.v || mc + D) / Math.max(mc, 1e-6), 1, 3.5); return { ev: mc + D - co.cash, D, e: estEbitda(co), cheap: clamp(-(co.sent + .35 * assetBeta(co) * S.mac.mkt) * gear - co.flow, -1.2, 1.2) }; }
// Topping somebody else's bid, the player's in particular. One decision per bid level, not one a week.
function contest(S, e, d, t, r, a) {
  const v = bidPx(S, d); if (!TOPPERS.includes(e.style) || d.kind === 'proxy' || !(v > 0) || d.freeze) return false;
  const M = mem(S), key = `${d.id}:${e.id}:${sig(d.px, 5)}`; if (M.topped?.[key]) return !!t; (M.topped ||= {})[key] = S.day;
  const co = S.cos[d.tgt], mine = d.root === 'P'; if (mine) r = before(S, co, d.p0); const cap = walkaway(e, mine ? d.p0 : undisturbed(S, co, d), r || { cheap: 0 }), px = sig(v * rrange(S, 1.05, 1.11), 4), mc = px * co.shares;
  if (co.status !== 'public' || mine && truced(S, e) || px > cap || dealBy(S, e.id) || co.ctrl === d.root || mc < a.nw * .012) return false;
  const ro = r || { ev: mc, D: totalDebt(S, co), e: estEbitda(co) }; if (mc - debtRoom(ro) * (e.style === 'lbo' ? 1 : .6) > firepower(S, e, a)) return false;
  if (!chance(S, mine ? nerve(S, e, co, !!t) : (t ? .22 : .04) * zeal(e, co))) return false; // those already circling need less persuading
  if (!launch(S, e, { kind: 'tender', by: e.id, tgt: co.id, px, pct: 1, hostile: false }, cap).ok) return false;
  const B = brain(e); B.tgt = { ...(B.tgt?.co === co.id ? B.tgt : { co: co.id, d0: S.day, goal: 0, base: undisturbed(S, co, d) }), mode: 'bid' }; if (mine) { say(S, e.id, 'outbid', { cos: [co.id], imp: 2 }); nudgeMood(S, e.id, .02); } return true;
}

// Activism without buying the company: ask, publish, and if necessary count the votes.
function campaign(S, e, co, r, t, quit) {
  if (!r) return quit(30); const mine = root(S, co.id) === 'P', stake = groupStake(S, e.id, co);
  if (t.mode === 'hold') { if (S.day - t.d1 > 110 || r.cheap < -.1) { sell(S, e, co, 1e9, 6); if (pos(S, e.id, co.id) < co.shares * .01) quit(60); } return; }
  const spare = co.cash - minCash(co) * 4, what = co.segs.length > 1 && r.brk > 0 && chance(S, .6) ? 'breakup' : spare > r.mc * .03 ? 'cash' : 'costs';
  const amt = what === 'cash' ? sig(spare * .7, 3) : 0, ask = { breakup: 'sell its smallest division and return the proceeds', cash: `return ${money(amt)} to shareholders`, costs: 'cut overheads, starting on the top floor' }[what];
  if (t.mode !== 'camp') {
    t.mode = 'camp'; t.what = what; t.amt = amt; t.d1 = S.day;
    news(S, 'activist', {}, { hl: `${e.short} asks ${co.name} to ${ask}`, body: `${e.firm} holds ${pct(stake)}. The letter ran to ${20 + Math.floor(rnd(S) * 70)} pages, with an index.`, cos: [co.id], imp: mine ? 2 : 1 });
    if (mine) return void letter(S, e, { subj: `A letter to the board of ${co.name}`, body: `${e.firm} owns ${pct(stake)} of ${co.name} and wants you to ${ask}. Refuse, and the next letter goes to the other shareholders with a ballot in it.\n\n“${raiderQuip(S, e.id, 'taunt')}”`, cos: [co.id], pause: true, exp: S.day + 20,
      acts: [{ label: 'Agree to it', tone: 'good', act: { type: 'rival.demand', rid: e.id, co: co.id, yes: true } }, { label: 'Refuse', tone: 'bad', act: { type: 'rival.demand', rid: e.id, co: co.id, yes: false } }], def: { type: 'rival.demand', rid: e.id, co: co.id, yes: false } });
    return;
  }
  if (mine) { if (t.no && !dealBy(S, e.id)) { t.no = false; const x = launch(S, e, { kind: 'proxy', by: e.id, tgt: co.id }); t.mode = x.ok ? 'bid' : 'hold'; t.d1 = S.day; } else if (S.day - t.d1 > 60) { t.mode = 'hold'; t.d1 = S.day; } return; }
  const give = clamp(.30 + r.cheap * .4 + stake * 2 - co.ceo.loyal * .25, .1, .75);
  if (chance(S, give)) { concede(S, co, t.what, t.amt); t.mode = 'hold'; t.d1 = S.day; }
  else if (chance(S, .8) && deals.startDeal) { const short = co.shares * .086 - pos(S, e.id, co.id); if (short > 0) tradeEq(S, e.id, co.id, Math.min(short, publicFloat(co) * .1)); const x = launch(S, e, { kind: 'proxy', by: e.id, tgt: co.id }); if (x.ok) t.mode = 'bid'; else { t.mode = 'hold'; t.d1 = S.day; } } else { t.mode = 'hold'; t.d1 = S.day; }
}
function concede(S, co, what, amt) { // the board discovers it had been thinking along the same lines
  if (what === 'cash') { const x = Math.min(amt || 0, co.cash - minCash(co) * 2); if (x > 0) { if (co.status === 'public' && chance(S, .5)) buyback(S, co, x); else { payDividend(S, co, x / co.shares); co.flow += .01; } } co.mg.bb = Math.min(1, co.mg.bb + .2); }
  else if (what === 'breakup' && co.segs.length > 1) { const s = [...co.segs].sort((x, y) => segEV(S, x) - segEV(S, y))[0]; const got = divest(S, co, s, 1); if (got) { const x = Math.min(got * .8, co.cash - minCash(co) * 3); if (x > 0 && co.status === 'public') buyback(S, co, x); } }
  else { co.mg.cost = clamp(co.mg.cost + .25, 0, 1); co.mg.capex = Math.max(.7, co.mg.capex * .92); }
  co.sent = Math.min(1.1, co.sent + .03);
}
function divest(S, co, seg, k = 1) { // a trade buyer takes a division for about what it is worth
  if (co.segs.length < 2) return 0; const px = sig(Math.max(1, segEV(S, seg) * k * rrange(S, .92, 1.10)), 4); if (!sellSegment(S, co, seg.id, null, px)) return 0;
  if (px > 60) news(S, 'asset_sale', { co: co.name, who: seg.name, amt: money(px) }, { cos: [co.id], imp: px > 1000 ? 2 : 1 }); return px;
}

// Greenmail: arrive, be tiresome, and be paid to leave.
function greenmail(S, e, co, r, t, quit) {
  const q = pos(S, e.id, co.id), mine = root(S, co.id) === 'P', p = e.port.eq[co.id]; if (!r || q <= 0) return quit(20);
  const k = rrange(S, 1.09, 1.18), px = sig(mine ? co.px * k : Math.max(co.px * k, p.cost / p.q * 1.06), 4), amt = q * px, first = t.mode !== 'camp'; if (first) { t.mode = 'camp'; t.d1 = S.day; t.asked = 0; }
  if (t.open) return; // the letter is on the player's desk
  if (t.asked >= (mine ? 1 : 3)) { sell(S, e, co, 1e9, 6); if (pos(S, e.id, co.id) < co.shares * .005) quit(25); return; } t.asked++;
  if (mine && groupStake(S, 'P', co) > .5) return void plainOffer(S, e, co, q);
  if (mine) {
    t.open = true; t.px = px; say(S, e.id, 'greenmail', { cos: [co.id], imp: 2 });
    return void letter(S, e, { subj: `${pct(q / co.shares)} of ${co.name}, available to a good home`, body: `${e.name} offers to sell ${co.name} its own shares back at ${fpx(px)}, against a market price of ${fpx(co.px)}. The alternative is an offer to everybody else for theirs, over your head: you run the company on ${pct(groupStake(S, 'P', co), 0)} of the votes. The bill is ${money(amt)}, paid by the company, and the other shareholders will notice they were not asked.\n\n“${raiderQuip(S, e.id, 'greenmail')}”`, cos: [co.id], pause: true, exp: S.day + 15,
      acts: [{ label: `Pay ${money(amt)}`, act: { type: 'rival.greenmail', rid: e.id, co: co.id, px, yes: true } }, { label: 'Decline', tone: 'good', act: { type: 'rival.greenmail', rid: e.id, co: co.id, px, yes: false } }], def: { type: 'rival.greenmail', rid: e.id, co: co.id, px, yes: false } });
  }
  const G = deals.previewGreenmail?.(S, co.id, e.id); if (!G?.ok || G.net < q * co.px * .94) return; // the excise tax can leave less than selling in the market would
  if (first) say(S, e.id, 'greenmail', { cos: [co.id] }); if (act(S, { type: 'deal.greenmail', as: e.id, co: co.id, ai: true }).ok && !pos(S, e.id, co.id)) quit(40);
}
function payOff(S, e, co, px) { // the player's company pays. Same terms as any other: half the gain in excise (section 5881: held under two years, an offer to the public threatened, and nobody else asked), and two years' absence
  const q = pos(S, e.id, co.id), amt = q * px, p = e.port.eq[co.id], R = deals.RULES || {}, tax = S.day - p.day < (R.greenmailHold ?? 520) ? (R.greenmailTax ?? .5) * Math.max(0, amt - p.cost) : 0;
  retireShares(S, co, q, px, e.id); co.flow -= .03; if (tax > 0) cash(S, e.id, -tax, 'tax'); if (S.flags.ma?.still) (S.flags.ma.still[co.id] ||= {})[e.id] = { until: S.day + (R.standstill ?? 520), s: groupStake(S, e.id, co) };
  news(S, 'greenmail', { co: co.name, who: e.name, amt: money(amt), px: fpx(px) }, { cos: [co.id], imp: 2 }); return amt;
}

// Whoever has more than half of the votes cannot be frightened with a vote. What is left is a man with shares to sell, who writes to the one buyer who might want all of them at once.
function plainOffer(S, e, co, has) {
  if (e.offer && e.offer.exp >= S.day && e.offer.co !== co.id || deals.standstill?.(S, 'P', co.id) || HG.resting(S, e.id, co, true) || HG.crossed(S, co, e.id)) return; const can = Math.min(deals.pillRoom?.(S, 'P', co) ?? Infinity, deals.hsrRoom?.(S, 'P', co) ?? Infinity), q = has <= can ? has : sig(can * .98, 3), c = q > co.shares * .002 ? consider(S, e.id, { kind: 'sell', co: co.id, q, by: 'P' }) : null; if (!(c?.px > 0)) return;
  e.offer = { kind: 'sell', co: co.id, q, px: c.px, exp: S.day + 10 }; letter(S, e, { subj: `A block of ${co.name}`, body: `I hold ${pct(has / co.shares)} of ${co.name}. You have more than half of the votes, so there is nothing I can do to you with it, and I have better uses for the money. ${fpx(c.px)} a share for ${q < has ? `${sig(q, 3)}m shares, which is as many as your counsel would let you take` : 'all of it'}, against ${fpx(co.px)} on the screen. If not, I shall sell it to the public a little at a time, and you may watch.`, cos: [co.id], exp: S.day + 9, pause: true,
    acts: [{ label: `Buy for ${money(q * c.px)}`, act: { type: 'block.buy', co: co.id, from: e.id, q, px: c.px } }, { label: 'No, thank you', act: { type: 'rival.decline', rid: e.id } }], def: { type: 'rival.decline', rid: e.id } });
}

// ---------- running what they own ----------
// Policy settings by temperament: capex multiple, overhead cutting, payout, leverage they are happy with.
const REGIME = {
  raider: { capex: .85, cost: .5, rnd: .9, pay: .5, bb: .2, lev: 4.2 }, lbo: { capex: .8, cost: .6, rnd: .85, pay: .3, bb: 0, lev: 5.4 },
  empire: { capex: 1.15, cost: .05, rnd: 1.05, pay: .2, bb: 0, lev: 3 }, value: { capex: 1, cost: .15, rnd: 1, pay: .45, bb: .1, lev: 1.4 },
  vulture: { capex: .65, cost: .75, rnd: .7, pay: .2, bb: 0, lev: 2 }, activist: { capex: .9, cost: .35, rnd: 1, pay: .6, bb: .5, lev: 2.8 },
  heir: { capex: 1.2, cost: 0, rnd: 1.2, pay: .4, bb: 0, lev: 3.6 },
};
function runCompanies(S, e) {
  const R = REGIME[e.style] || REGIME.value, a = account(S, e.id);
  for (const id of groupOf(S, e.id)) {
    const co = S.cos[id]; if (co.status === 'ch11' || co.deal) continue; const g = co.mg, yrs = (S.day - (co.ctrlDay || 0)) / DAYS_YR;
    for (const k of ['capex', 'cost', 'rnd', 'pay', 'bb']) g[k] = sig(lerp(g[k], k === 'cost' && fatOf(co) < .05 ? R.cost * .2 : R[k], .35), 3); // they stop cutting when they reach the bone, or shortly after
    g.lev = sig(lerp(g.lev, Math.min(R.lev, IND[co.ind].lev * 1.9), .35), 3);
    if (e.style === 'heir' && yrs < .3 && chance(S, .4) && co.ceo.trait !== 'nephew') { const was = co.ceo.name; co.ceo = { ...newCeo(S), trait: 'nephew', skill: -.6, cost: -.3, grow: .2, loyal: .9 }; news(S, 'ceo_in', { co: co.name, ceo: co.ceo.name }, { cos: [id], imp: 1, facts: { interim: false, cutter: false } }); co.formerCeo = was; }
    const D = totalDebt(S, co), eb = estEbitda(co), need = minCash(co) * 3.5 + sum(debtsOf(S, co), (d) => (d.mat - S.day < DAYS_YR && co.h > .015 ? d.face * .6 : 0)), spare = co.cash - need;
    // the dividend: money that has no better use than leaving
    if (spare > coRev(co) * .02 && co.h < .05 && e.style !== 'empire') payDividend(S, co, spare * (e.style === 'value' ? .5 : .75) / co.shares);
    // the dividend recapitalisation: money that the lenders had not realised was leaving
    else if (['lbo', 'raider', 'heir'].includes(e.style) && eb > 6 && D < eb * g.lev * .72 && co.h < .04 && S.mac.cr < 1.5 && yrs > .8 && chance(S, .22)) {
      const spec = { kind: 'TL', fix: false, rank: RANK.L1, T: 6, use: 'out', amt: sig(Math.min(eb * g.lev - D, co.px * co.shares * .45), 3) }, q = quoteDebt(S, co, spec);
      if (q.ok && q.all < .115) { issueDebt(S, co, spec, q); payDividend(S, co, spec.amt * .93 / co.shares); if (spec.amt > 150) news(S, 'debt_issue', { co: co.name, amt: money(spec.amt), val: pct(q.all) }, { cos: [id], imp: 1, facts: { notes: spec.kind === 'NOTE' } }); }
    }
    // the divestiture: parts first, then the whole, except by those who do not believe in parting
    if (co.segs.length > 1 && !['empire', 'value'].includes(e.style) && congDisc(co) > 0 && yrs > .5 && chance(S, .16)) { const s = [...co.segs].sort((x, y) => segEV(S, x) - segEV(S, y))[0], got = divest(S, co, s); if (got && co.h > .03) { let x = got * .7; for (const d of debtsOf(S, co)) { if (x <= 0) break; if (d.kind === 'TL') x -= reduceDebt(S, d, Math.min(x, Math.max(0, co.cash - minCash(co))), 1); } } }
    if (yrs > 2.5 && e.style !== 'empire' && e.style !== 'value') cashOut(S, e, co, yrs, a);
  }
}
function cashOut(S, e, co, yrs, a) { // four years is a long-term horizon
  const q = pos(S, e.id, co.id); if (q <= 0 || co.h > .05 || S.mac.mkt < -.12 || !chance(S, .10 + .04 * yrs)) return;
  if (co.status === 'private') { // float a third of it and describe the remainder as alignment
    const px = sig(asListed(S, co) * .93, 4), sec = q * .22, prim = co.shares * .10; if (co.px * co.shares < 60) return;
    goPublic(S, co, prim, e.id, sec, px); news(S, 'ipo', { co: co.name, t: co.id, amt: money((sec + prim) * px), px: fpx(px), ind: IND[co.ind].name }, { cos: [co.id], imp: 2 });
  } else { const n = Math.min(q, co.shares * .2), px = co.px * .94; transferShares(S, e.id, 'PUB', co, n, px); co.flow -= .04; news(S, 'stake_exit', { co: co.name, who: e.name, pct: pct(n / co.shares) }, { cos: [co.id], imp: 1, facts: { all: n >= q * .999 } }); }
}

// ---------- failure ----------
function fail(S, e, a) { // rare, public, and studied afterwards
  const start = CAST[e.id].start, owed = a.loan;
  for (const d of [...S.deals]) if (d.root === e.id) deals.dropDeal?.(S, d.id, 'the bidder failed');
  S.orders = S.orders.filter((o) => o.eid !== e.id);
  for (const k of Object.keys(e.port.eq)) {
    const co = S.cos[k], q = e.port.eq[k].q; if (co.status === 'public' && Math.abs(q) < co.adv * 25) tradeEq(S, e.id, k, -q, { force: true });
    const left = pos(S, e.id, k); if (left > 0) transferShares(S, e.id, 'SPN', co, left, co.px * .65); else if (left < 0) transferShares(S, 'PUB', e.id, co, -left, co.px); // creditors place the big blocks with a sponsor who can wait
  }
  for (const k of Object.keys(e.port.debt)) { tradeDebt(S, e.id, k, -e.port.debt[k].q); const D = S.debts[k], f = D?.holders[e.id]; if (f) { moveDebt(S, e.id, 'ST', D, f, D.px * .9); cash(S, e.id, f * D.px * .9, 'trade'); } }
  for (const k of Object.keys(e.port.gov)) tradeGov(S, e.id, k, -e.port.gov[k].q);
  if (e.cash > start * .06) { // sold up, but solvent: the lenders are whole and the raider is merely humbled
    B0(e); nudgeMood(S, e.id, -.05); news(S, 'raider_squeeze', {}, { hl: `${e.short} sells everything to satisfy the lenders`, body: `${e.firm} could not carry ${money(owed)} of margin debt against holdings nobody would buy by Friday. The positions went to people who had been waiting. ${e.name} is left with ${money(e.cash)} and a quieter office.`, imp: 2, tone: -1 }); return account(S, e.id);
  }
  cash(S, e.id, -e.cash, 'other'); // whatever is left belongs to the prime broker, and if nothing is left, so does that
  e.tax = { st: 0, lt: 0, ord: 0, div: 0, carry: 0, paid: e.tax.paid }; e.bust = S.day; e.busts = (e.busts || 0) + 1; B0(e, S.day + 200); e.truce = null; e.mc = null;
  news(S, 'raider_bust', {}, { hl: `${e.firm} fails, owing ${money(Math.max(owed, start * .02))}`, body: `${e.name} handed the keys to the prime broker this morning. The firm opened with ${money(start)} and closes with a statement. “${raiderQuip(S, e.id, 'bankrupt')}”`, imp: 3, tone: -1 });
  return null;
}
function comeback(S, e) { // no financier is finished who still has an address book
  if (S.day - e.bust < 420 || !chance(S, .012)) return; e.bust = null; cash(S, e.id, CAST[e.id].start * rrange(S, .10, .2), 'other'); e.mood *= .5;
  news(S, 'raider_back', {}, { hl: `${e.short} returns with a new fund and the old stationery`, body: `${e.name} has raised ${money(e.cash)} from investors who describe the previous difficulty as experience.`, imp: 2 });
}

// ---------- dealings with the player ----------
const letter = (S, e, m) => { const x = inbox(S, { from: e.name, kind: 'rival', pause: false, ...m }); x.rid = e.id; return x; };
function watch(S) { // notice how contests end, who was outbid, who dealt fairly, and who broke their word
  const M = mem(S), P = 'P';
  for (const d of S.deals) {
    if (M.deals[d.id] || !inPlay(d)) continue; const co = S.cos[d.tgt]; M.deals[d.id] = { tgt: d.tgt, root: d.root, kind: d.kind, d: S.day }; if (d.root !== P || !co) continue;
    for (const e of active(S)) {
      const mine = co.ctrl === e.id, chase = e.ai?.tgt?.co === d.tgt; if (!mine && !chase) continue;
      if (truced(S, e)) { e.truce = null; nudgeMood(S, e.id, -.55, `Broke a truce over ${co.name}`); S.ents.P.rep = clamp(S.ents.P.rep - 4, 0, 100); letter(S, e, { subj: 'Our late agreement', body: `You gave your word that we would leave each other alone, and then you bid for ${co.name}. I have told everyone. It took eleven telephone calls and I enjoyed each of them.`, cos: [co.id] }); } else nudgeMood(S, e.id, mine ? -.3 : -.12, `${mine ? 'Bid for my company' : 'Got in my way at'} ${co.name}`);
    }
  }
  for (const id of Object.keys(M.deals)) {
    const m = M.deals[id]; if (S.deals.some((x) => x.id === id)) continue; delete M.deals[id];
    const co = S.cos[m.tgt], rec = finishedDeals(S).find((x) => x.id === id), won = rec ? wonDeal(rec) : co.ctrl === m.root, now = { tgt: m.tgt, root: m.root, end: S.day, won };
    const other = (M.past ||= []).find((x) => x.tgt === m.tgt && S.day - x.end < 120 && (x.root === P) !== (m.root === P)) || Object.values(M.deals).find((x) => x.tgt === m.tgt && (x.root === P) !== (m.root === P)); M.past.push(now); if (M.past.length > 24) M.past.shift();
    const e = S.ents[m.root === P ? other?.root : m.root]; if (!won || e?.kind !== 'raider' || e.bust) continue;
    if (m.root === P) { nudgeMood(S, e.id, -.25, `Lost ${co.name} to you`); say(S, e.id, 'lose', { cos: [m.tgt], imp: 2 }); }
    else if (other || groupStake(S, P, co) > .02) { nudgeMood(S, e.id, .05); say(S, e.id, 'win', { cos: [m.tgt], imp: 2 }); }
  }
  // shares that left a raider's hands and arrived in the player's in the same week, or the reverse, were a deal
  const now = {}, was = M.reg || {}; for (const k in S.ents.P.port.eq) { const co = S.cos[k]; now[k] = { P: pos(S, P, k) }; for (const h in co.holders) if (S.ents[h]?.kind === 'raider') now[k][h] = co.holders[h]; }
  for (const k in was) { const co = S.cos[k], big = co.shares * .008; if (co.status === 'dead') continue; const dp = pos(S, P, k) - was[k].P; if (Math.abs(dp) < big) continue; for (const e of active(S)) { const dq = pos(S, e.id, k) - (was[k][e.id] || 0); if (Math.sign(dq) === -Math.sign(dp) && Math.abs(dq + dp) < Math.abs(dp) * .1) nudgeMood(S, e.id, .12, `Dealt fairly over ${co.name}`); } }
  M.reg = now;
  if (M.topped) for (const k in M.topped) if (S.day - M.topped[k] > 300) delete M.topped[k];
  for (const e of raiders(S)) { e.mood = sig((e.mood || 0) * .9935, 4); if (e.offer && e.offer.exp < S.day) e.offer = null; if (e.truce && e.truce.until <= S.day) e.truce = null; }
}
function overtures(S, T) { // letters that offer the player something. One a month at the very most
  const M = mem(S), G = active(S), P = S.ents.P, acts = actionNames(); if (S.flags.prologue || S.day - (M.mail ?? 0) < 30 || S.day - (S.flags.t0 || 0) < 40) return;
  const big = Object.keys(P.port.eq).filter((k) => P.port.eq[k].q > S.cos[k].shares * .03 && S.cos[k].status === 'public'), eyed = S.watch.filter((k) => !big.includes(k) && S.cos[k]?.status === 'public' && !S.cos[k].deal && S.cos[k].ctrl !== 'P');
  for (const e of G) {
    if (truced(S, e)) continue; const B = brain(e);
    // someone building a stake would rather buy yours than the market's
    if (B.tgt && big.includes(B.tgt.co) && acts.includes('block.sell') && !groupOf(S, 'P').includes(B.tgt.co) && S.day - (e.asked?.[B.tgt.co] ?? -999) > 120 && chance(S, .3)) {
      const co = S.cos[B.tgt.co], q = sig(Math.min(P.port.eq[co.id].q, a30(S, e, co)) * .995, 3), c = q > 0 && !HG.resting(S, e.id, co, false) ? consider(S, e.id, { kind: 'buy', co: co.id, q }) : null;
      if (c?.px > 0 && q * c.px > .5) { M.mail = S.day; (e.asked ||= {})[co.id] = S.day; e.offer = { kind: 'buy', co: co.id, q, px: c.px, exp: S.day + 10 }; return void letter(S, e, { subj: `Your shares in ${co.name}`, body: `I will pay ${fpx(c.px)} for ${sig(q, 3)}m of your ${co.name} shares, against a market price of ${fpx(co.px)}. I would rather not say why. You may draw a conclusion, and price it in.`, cos: [co.id], exp: S.day + 9, pause: true, acts: [{ label: `Sell for ${money(q * c.px)}`, act: { type: 'block.sell', co: co.id, to: e.id, q, px: c.px } }, { label: 'Keep them', act: { type: 'rival.decline', rid: e.id } }], def: { type: 'rival.decline', rid: e.id } }); }
    }
    // a block that would tidy up the player's register
    const k = big.find((x) => pos(S, e.id, x) > S.cos[x].shares * .012 && B.tgt?.co !== x && S.cos[x].ctrl !== e.id && S.day - (e.asked?.[x] ?? -999) > 300);
    if (k && acts.includes('block.buy') && chance(S, .25 + .2 * (e.mood || 0))) {
      const co = S.cos[k], has = pos(S, e.id, k), can = Math.min(deals.pillRoom?.(S, 'P', co) ?? Infinity, deals.hsrRoom?.(S, 'P', co) ?? Infinity), q = has <= can ? has : sig(can * .98, 3), c = q > co.shares * .002 && !deals.standstill?.(S, 'P', k) && !HG.resting(S, e.id, co, true) && !HG.crossed(S, co, e.id) ? consider(S, e.id, { kind: 'sell', co: k, q, by: 'P' }) : null; // no more than the player could lawfully take
      if (c?.px > 0) { M.mail = S.day; (e.asked ||= {})[k] = S.day; e.offer = { kind: 'sell', co: k, q, px: c.px, exp: S.day + 10 }; return void letter(S, e, { subj: `A block of ${co.name}`, body: `I hold ${pct(has / co.shares)} of ${co.name} and you appear to be collecting the set. ${fpx(c.px)} a share for ${q < has ? `${sig(q, 3)}m shares, which is as many as your counsel would let you take` : 'all of it'}, against ${fpx(co.px)} on the screen. The offer lasts until I think of something else.`, cos: [k], exp: S.day + 9, pause: true, acts: [{ label: `Buy for ${money(q * c.px)}`, act: { type: 'block.buy', co: k, from: e.id, q, px: c.px } }, { label: 'No, thank you', act: { type: 'rival.decline', rid: e.id } }], def: { type: 'rival.decline', rid: e.id } }); }
    }
    // or one in a company the player has only been looking at. Brokers talk
    const w = !k && eyed.find((x) => pos(S, e.id, x) > S.cos[x].shares * .012 && B.tgt?.co !== x && S.cos[x].ctrl !== e.id && S.day - (e.asked?.[x] ?? -999) > 300);
    if (w && acts.includes('block.buy') && chance(S, .25 + .2 * (e.mood || 0))) {
      const co = S.cos[w], has = pos(S, e.id, w), can = Math.min(buyingPower(S, 'P', co) * .6 / co.px, deals.pillRoom?.(S, 'P', co) ?? Infinity, deals.hsrRoom?.(S, 'P', co) ?? Infinity), q = has <= can ? has : sig(can * .98, 3), c = q > 0 && !deals.standstill?.(S, 'P', w) && !HG.resting(S, e.id, co, true) ? consider(S, e.id, { kind: 'sell', co: w, q, by: 'P' }) : null;
      if (c?.px > 0 && q * c.px > Math.max(.05, account(S, 'P').nw * .005)) { M.mail = S.day; (e.asked ||= {})[w] = S.day; e.offer = { kind: 'sell', co: w, q, px: c.px, exp: S.day + 10 }; return void letter(S, e, { subj: `I hear you have been looking at ${co.name}`, body: `Your interest in ${co.name} has reached me by way of two brokers and a waiter. I hold ${pct(has / co.shares)} of it and can spare ${q < has ? `${sig(q, 3)}m shares` : 'the lot'}, at ${fpx(c.px)} a share against ${fpx(co.px)} on the screen. One trade, no fuss, and nobody chases the price.`, cos: [w], exp: S.day + 9, pause: true, acts: [{ label: `Buy for ${money(q * c.px)}`, act: { type: 'block.buy', co: w, from: e.id, q, px: c.px } }, { label: 'No, thank you', act: { type: 'rival.decline', rid: e.id } }], def: { type: 'rival.decline', rid: e.id } }); }
    }
    const fights = (e.rel || []).filter((x) => x.dm < 0 && S.day - x.d < 400).length;
    if (S.day - (e.truceAsk ?? -999) > 390 && (fights >= 2 && e.ruth < .8 || (e.mood || 0) > .3) && chance(S, .18)) {
      e.truceAsk = S.day; M.mail = S.day; return void letter(S, e, { subj: 'A proposal, without prejudice', body: `${VOICE[e.id].truce}\n\nThe terms: for one year neither of us bids for the other's companies, tops the other's offers, or writes to the other's shareholders. Breaking it is free. Being known to have broken it is not.`, exp: S.day + 15, pause: true, acts: [{ label: 'Agree to a year', tone: 'good', act: { type: 'rival.accept', rid: e.id } }, { label: 'Decline', act: { type: 'rival.decline', rid: e.id, what: 'truce' } }], def: { type: 'rival.decline', rid: e.id, what: 'truce' } });
    }
  }
}
const a30 = (S, e, co) => Math.max(0, Math.min(co.adv * 60, buyingPower(S, e.id, co) * .3 / co.px, account(S, e.id).nw * .12 / co.px, co.shares * (co.def.pill || 1) * .95 - pos(S, e.id, co.id)));
function banter(S) {
  const M = mem(S), G = active(S), P = S.ents.P, h = S.hist.nw; if (!G.length || S.flags.prologue || S.day - (S.flags.t0 || 0) < 15) return; // nobody jokes about a player who has not arrived
  if (!M.greeted) { const e = pick(S, G); if (say(S, e.id, 'greet')) M.greeted = e.id; return; }
  if (S.day - Math.max(M.quip, M.taunt) < TAUNT_GAP || !chance(S, .22)) return;
  const hot = h.length > 53 && h.at(-1) > h.at(-53) * 1.3 && P.rep >= 45, e = pick(S, G.filter((x) => (hot ? x.mood > -.2 : x.mood < .45))) || pick(S, G); say(S, e.id, hot && chance(S, .6) ? 'respect' : 'taunt');
}

// Would this raider trade a block, or tender into an offer? Pure: safe to call from any preview.
//   {kind:'sell', co, q, px?, by?}   raider sells q to you       -> px is what they ask. by: whoever buys ('P' for the player's group), because a majority holder is not asked for a premium
//   {kind:'buy',  co, q, px?, of?}   raider buys q from you      -> px is the most they would pay. of: the seller, because nobody pays for control where the seller keeps it
//   {kind:'tender', co, px | deal}  would they tender their holding at px -> px is their reservation price
// Omit px to ask for a price; ok is then false and px carries the answer.
export function consider(S, rid, o = {}) {
  const e = S.ents[rid], co = S.cos[o?.co ?? S.deals.find((d) => d.id === o?.deal)?.tgt], V = VOICE[rid], no = (line, px = null) => ({ ok: false, px, line });
  if (!e || e.kind !== 'raider' || !V) return no('There is nobody by that name in the market.');
  if (e.bust) return no(`${e.firm} is in administration. The administrator is not buying, and has nothing left to sell.`);
  if (!co || co.status === 'dead') return no('That company no longer exists, which limits the discussion.');
  const given = o.px != null, px = +o.px, q = +o.q, have = pos(S, rid, co.id), mood = e.mood || 0, tgt = after(S, e, co), D = totalDebt(S, co), hard = HG.haste(S, e);
  if (given && !(px > 0)) return no('That is not a price.');
  if (o.kind !== 'tender' && !(q > 0 && isFinite(q))) return no('That is not a number of shares.');
  const mc = co.px * co.shares, gear = clamp((co.v || mc + D) / Math.max(mc, 1e-6), 1, 3.5), cheap = clamp(-(co.sent + .35 * assetBeta(co) * S.mac.mkt) * gear - co.flow, -.4, .5), ctrl = co.ctrl === rid, d = S.deals.find((x) => x.id === (o.deal || co.deal) && inPlay(x));
  const std = !o.fresh && e.offer && e.offer.kind === o.kind && e.offer.co === co.id && e.offer.exp >= S.day && q <= e.offer.q * 1.0001 ? e.offer.px : null;
  if (o.kind === 'sell') {
    if (q > have + 1e-9) return no(have > 0 ? `${e.short} holds ${sig(have, 3)}m shares of ${co.name}, and you have asked for ${sig(q, 3)}m.` : `${e.short} does not own any ${co.name}.`);
    const loses = ctrl && have - q < co.shares * .5; if (loses && e.style === 'empire' || d && d.root === rid) return no(V.no);
    const wins = o.by === 'P' && !loses && (groupStake(S, 'P', co) <= .5 && groupStake(S, 'P', co) + q / co.shares > .5 || HG.crossed(S, co, rid)), prem = Math.max(-.03, .03 + .3 * Math.max(0, cheap) + (loses ? .30 : have > co.shares * .05 ? .06 : 0) + (wins ? .06 : 0) + .05 * e.ruth - .07 * mood + (tgt ? .12 : 0) - hard);
    const m = o.by === 'P' && HG.settled(S, co, 'P', rid) && have > 0 ? HG.minor(S, co, rid, q, rnd(mkRng(`${S.seed}|${co.id + rid}|${Math.floor(S.day / 65)}`)), hard) : null; // to somebody who has control already: no cheapness, no stake to break up, nobody to stalk
    const own = m ? sig(m.ask, 4) : sig(Math.max(co.px * (1 + prem), d && d.kind !== 'proxy' ? bidPx(S, d) * .99 : 0), 4), ask = std == null ? own : m ? Math.min(std, own) : std, ok = given && px >= ask * .9995; return { ok, px: ask, line: ok ? V.yes : V.ask, ...(m ? { why: m.why } : {}) };
  }
  if (o.kind === 'buy') {
    const s = (SCORE[e.style]({ co, mc, D, h: co.h, e: estEbitda(co), adv: co.adv * co.px, cheap, mom: 0, rich: co.cash / mc, brk: congDisc(co), lev: D / Math.max(estEbitda(co), 1e-6), ev: mc + D - co.cash }) || 0) + (e.likes.includes(co.ind) ? .1 : 0);
    const gets = ctrl || tgt && !(o.of === 'P' && groupStake(S, 'P', co) - q / co.shares > .5), disc = .03 + .4 * clamp(q / Math.max(co.adv * 80, 1e-9), 0, .4) - clamp(s, -.3, .3) * .2 - (gets ? .10 : 0) - mood * .03 + hard, bid = std ?? sig(co.px * (1 - clamp(disc, -.14, .3)), 4), cost = q * bid;
    if (co.def.pill && !ctrl && have + q >= co.shares * co.def.pill) return no(`${V.no} There is also a pill, and I would be the one swallowing it.`);
    if (co.status === 'private' || cost > buyingPower(S, rid, co) * .85 || cost > account(S, rid).nw * (tgt || ctrl ? .4 : .2)) return no(V.no);
    if (s < -.25 && !tgt && std == null) return no(V.no);
    const ok = given && px <= bid * 1.0005; return { ok, px: bid, line: ok ? V.yes : V.ask };
  }
  if (o.kind === 'tender') {
    const at = given ? px : d && bidPx(S, d); if (!(at > 0)) return no('That is not a price.'); if (have <= 0) return no(`${e.short} has nothing to tender.`); if (d?.root === rid || ctrl) return no(V.no);
    const base = d ? undisturbed(S, co, d) : co.px, res = sig(base * (1.08 + .4 * Math.max(0, cheap) + (tgt ? .2 + .2 * e.risk : 0) - .05 * mood + .05 * e.ruth), 4), ok = at >= res;
    return { ok, px: res, line: ok ? V.yes : V.ask };
  }
  return no('They would like to know what exactly is being proposed.');
}

// Odds that a raider would agree to leave the player alone for a year. Pure.
export function previewTruce(S, rid) {
  const e = S.ents[rid]; if (!e || e.kind !== 'raider') return { ok: false, odds: 0, why: 'There is nobody by that name in the market.' };
  if (e.bust) return { ok: false, odds: 0, why: `${e.short} is no longer in a position to bother anyone.` }; if (truced(S, e)) return { ok: false, odds: 1, until: e.truce.until, why: 'You already have an understanding.' };
  if (S.day - (e.truceReq ?? -999) < 65) return { ok: false, odds: 0, why: 'You asked recently. Asking again would look like fear.' };
  const nw = netWorth(S, 'P'), rel = nw / Math.max(1, netWorth(S, rid)), hot = S.deals.some((d) => inPlay(d) && (d.root === rid && S.cos[d.tgt]?.ctrl === 'P' || d.root === 'P' && (S.cos[d.tgt]?.ctrl === rid || after(S, e, S.cos[d.tgt]))));
  const odds = clamp(.38 + .55 * (e.mood || 0) + (S.ents.P.rep - 50) / 180 - .25 * e.ruth + clamp(Math.log10(Math.max(rel, .01)) * .15, -.2, .15) - (hot ? .3 : 0), .02, .92);
  return { ok: true, odds, days: DAYS_YR, why: hot ? 'You are fighting over something at this moment, which colours the mood.' : e.mood > .2 ? 'They rather like you.' : e.mood < -.2 ? 'They have a file on you, and it is not a thin one.' : 'They would want to be asked nicely.' };
}

// ---------- the league table ----------
// Net worth at an earlier date: raiders are recorded quarterly, the player weekly.
export function nwAt(S, id, day) {
  if (id === 'P') { const h = S.hist, i = h.d.length - 1 - Math.round((S.day - day) / 5); return h.nw.length ? h.nw[clamp(i, 0, h.nw.length - 1)] : S.ents.P.cash; }
  const e = S.ents[id], i = Math.round((day - (DAYS_QTR - 1)) / DAYS_QTR); return i >= 0 && e.nw.length ? e.nw[Math.min(i, e.nw.length - 1)] : CAST[id]?.start ?? 0;
}
export function leaderboard(S) { // pure. chg1: change in net worth over a year (since the start, in year one)
  const rows = ['P', ...RAIDERS.map((r) => r.id)].filter((id) => S.ents[id]).map((id) => {
    const e = S.ents[id], nw = e.bust ? 0 : netWorth(S, id), ctrl = groupOf(S, id), was = nwAt(S, id, Math.max(id === 'P' ? S.flags.t0 || 0 : 0, S.day - DAYS_YR));
    let top = null; for (const k in e.port.eq) { const co = S.cos[k], v = e.port.eq[k].q * co.px; if (v > (top?.v || 0)) top = { co: k, name: co.name, v, stake: e.port.eq[k].q / co.shares }; }
    return { id, name: e.name, firm: e.firm, short: e.short || e.name, kind: e.kind, style: e.style || null, nw, chg1: was > 0 ? nw / was - 1 : 0, ctrl: ctrl.length, ctrlIds: ctrl, top, mood: e.mood ?? null, bust: !!e.bust, truce: truced(S, e) ? e.truce.until : null, rel: e.rel || [] };
  });
  rows.sort((x, y) => y.nw - x.nw).forEach((r, i) => { r.rank = i + 1; }); return rows;
}
// What the street believes a raider is up to: visible stakes, live bids and mood. No secrets. Pure.
export function dossier(S, rid) {
  const e = S.ents[rid], c = CAST[rid]; if (!e || !c) return null; const a = account(S, rid), veiled = sum(Object.keys(e.port.eq).filter((k) => unfiled(S, k, rid)), (k) => e.port.eq[k].q * S.cos[k].px); // a stake he has yet to file is still money, as far as anybody knows
  const stakes = Object.keys(e.port.eq).filter((k) => !unfiled(S, k, rid)).map((k) => ({ co: k, name: S.cos[k].name, q: e.port.eq[k].q, v: e.port.eq[k].q * S.cos[k].px, stake: e.port.eq[k].q / S.cos[k].shares })).filter((x) => x.stake >= .05 || x.v > a.nw * .04).sort((x, y) => y.v - x.v);
  return { id: rid, name: e.name, firm: e.firm, bio: c.bio, style: e.style, likes: e.likes, risk: e.risk, ruth: e.ruth, pat: e.pat, mood: e.mood || 0, bust: !!e.bust, truce: truced(S, e) ? e.truce.until : null, rel: e.rel || [], nw: e.bust ? 0 : a.nw, loan: Math.max(0, -e.cash - veiled), cash: Math.max(0, e.cash + veiled), stakes, ctrl: groupOf(S, rid), debts: Object.keys(e.port.debt).map((k) => ({ id: k, co: S.debts[k].co, name: S.debts[k].name, q: e.port.debt[k].q, share: e.port.debt[k].q / S.debts[k].face })).filter((x) => x.share > .1), deal: S.deals.find((d) => (d.root === rid || d.by === rid) && (d.announced || S.cos[d.tgt]?.ctrl === 'P'))?.id || null, line: raiderQuip(S, rid, (e.mood || 0) > .35 ? 'respect' : 'taunt') };
}

// ---------- decisions the player makes about them ----------
const who = (S, a) => { const e = S.ents[a.rid]; return e && e.kind === 'raider' && !e.bust ? e : null; };
const NOBODY = { ok: false, msg: 'There is no such raider, or there no longer is.' };
export function buyOut(S, a, agreed = false) { // the player's company buys a raider out, or declines to
  const e = who(S, a), co = S.cos[a.co]; if (!e) return NOBODY; if (!co || !controls(S, 'P', co.id) || co.status === 'dead') return { ok: false, msg: 'You do not run that company.' };
  const t = e.ai?.tgt?.co === co.id ? e.ai.tgt : null, q = pos(S, e.id, co.id); if (!a.yes) { if (t) { t.open = false; t.d1 = S.day; } nudgeMood(S, e.id, chance(S, .35) ? .05 : -.08, `Declined to be greenmailed at ${co.name}`); return { ok: true, msg: `${co.name} declines to buy ${e.short} out. The other shareholders will never know how close it was.` }; }
  const px = +a.px; if (!(px > 0) || px > co.px * 1.6) return { ok: false, msg: 'That is not a price anyone could defend in a deposition.' }; if (q <= 0) return { ok: false, msg: `${e.short} no longer owns any ${co.name}.` }; if (t?.open && t.px && !agreed && px < t.px * .9995) return { ok: false, msg: `${e.short} wants ${fpx(t.px)}. Another price has to be agreed first.` }; if (co.cash < q * px + minCash(co)) return { ok: false, msg: `${co.name} has ${money(co.cash)} in cash and would need ${money(q * px)}. Borrow, or decline.` };
  const amt = payOff(S, e, co, px); deals.soldTo(S, co, e.id); nudgeMood(S, e.id, .15, `Was paid to leave ${co.name}`); S.ents.P.rep = clamp(S.ents.P.rep - 1.5, 0, 100); if (t) { e.ai.tgt = null; e.ai.cool = S.day + 120; } return { ok: true, amt, msg: `${co.name} pays ${e.short} ${money(amt)} to go away. The shares fall slightly, in sympathy.` };
}
const actions = {
  'rival.truce': { run(S, a) { // propose a one-year standstill
    const e = who(S, a); if (!e) return NOBODY; const v = previewTruce(S, e.id); if (!v.ok) return { ok: false, msg: v.why };
    e.truceReq = S.day; if (!chance(S, v.odds)) { nudgeMood(S, e.id, -.02); return { ok: true, agreed: false, msg: `${e.short} declines. “${VOICE[e.id].no}”` }; }
    e.truce = { until: S.day + DAYS_YR, by: 'P' }; nudgeMood(S, e.id, .12, 'Agreed a truce'); return { ok: true, agreed: true, msg: `${e.short} agrees to a year's truce. “${VOICE[e.id].yes}”` };
  } },
  'rival.accept': { run(S, a) { const e = who(S, a); if (!e) return NOBODY; if (truced(S, e)) return { ok: false, msg: 'You already have an understanding.' }; if (!(S.day - (e.truceAsk ?? -999) <= 16)) return { ok: false, msg: `${e.short} is not offering a truce at present. You could ask for one.` }; e.truce = { until: S.day + DAYS_YR, by: e.id }; nudgeMood(S, e.id, .15, 'Accepted a truce'); return { ok: true, msg: `Agreed with ${e.short}: a year of leaving each other alone.` }; } },
  'rival.decline': { run(S, a) { const e = who(S, a); if (!e) return NOBODY; e.offer = null; if (a.what === 'truce') nudgeMood(S, e.id, -.08, 'Declined a truce'); return { ok: true, msg: `${e.short} has been thanked for the letter.` }; } },
  'rival.lunch': { run(S, a) { // relationship upkeep, and the occasional indiscretion
    const e = who(S, a); if (!e) return NOBODY; if (S.day - (e.lunch ?? -999) < DAYS_QTR) return { ok: false, msg: `You had lunch with ${e.short} this quarter. Twice would be noticed.` }; if (buyingPower(S, 'P') < .05) return { ok: false, msg: 'You cannot cover the bill, and the bill is where these things are decided.' };
    e.lunch = S.day; cash(S, 'P', -.05, 'other'); nudgeMood(S, e.id, .08, 'Lunch, and you paid'); const t = e.ai?.tgt?.co, loose = t && root(S, t) !== 'P' && chance(S, .35 + .3 * (e.mood || 0)), L = Object.keys(e.port.eq).filter((k) => e.port.eq[k].q > 0).sort((x, y) => e.port.eq[y].q * S.cos[y].px - e.port.eq[x].q * S.cos[x].px)[0];
    const hint = loose ? `${S.cos[t].name} came up twice before the soup and not once after it.` : L ? `The conversation was mostly about ${S.cos[L].name}, which ${e.short} already owns.` : 'The conversation was mostly about the wine.'; return { ok: true, hint: loose ? t : null, msg: `Lunch with ${e.short}, $50k with the wine. ${hint}` };
  } },
  'rival.greenmail': { run: (S, a) => buyOut(S, a) },
  'rival.demand': { run(S, a) { // the player's company answers an activist
    const e = who(S, a), co = S.cos[a.co]; if (!e) return NOBODY; if (!co || !controls(S, 'P', co.id) || co.status === 'dead') return { ok: false, msg: 'You do not run that company.' }; const t = e.ai?.tgt?.co === co.id ? e.ai.tgt : null; if (!t || t.mode !== 'camp') return { ok: false, msg: `${e.short} is not currently asking ${co.name} for anything.` };
    if (!a.yes) { t.no = true; nudgeMood(S, e.id, -.1, `Refused at ${co.name}`); return { ok: true, msg: `${co.name} has replied to ${e.short} that the board has full confidence in the board.` }; }
    if (t.what === 'cash' && co.cash - minCash(co) * 2 < t.amt) return { ok: false, msg: `${co.name} no longer has ${money(t.amt)} to spare.` }; concede(S, co, t.what, t.amt); t.mode = 'hold'; t.d1 = S.day; nudgeMood(S, e.id, .18, `Listened, at ${co.name}`); return { ok: true, msg: `${co.name} adopts the proposal, and describes it as the result of a strategic review.` };
  } },
};

// ---------- the clock ----------
function weekly(S) {
  const wk = S.day / 5, T = scan(S), G = raiders(S); watch(S);
  G.forEach((e, i) => {
    if (e.bust) { if (e.cash) cash(S, e.id, -e.cash, 'other'); return comeback(S, e); } // late bills and late receipts are the administrator's
    let a = solvency(S, e); if (!a) return;
    if ((wk + i) % 2 === 0) { manageBook(S, e, T, a); a = account(S, e.id); }
    if ((wk + i) % 4 === 1) scheme(S, e, T, a);
    for (const d of S.deals) if (d.root === 'P' && inPlay(d) && brain(e).tgt?.co !== d.tgt) contest(S, e, d, null, T.by[d.tgt], a); // everybody looks up when the player bids
  });
  if (wk % 4 === 2) fundsTrade(S);
  if (wk % 2 === 1) overtures(S, T);
  banter(S);
}
function quarterly(S) {
  for (const e of active(S)) {
    runCompanies(S, e);
    // nothing raises a gambler's stake like having won the last one, except, for two of them, having lost it
    const B = brain(e), n = e.nw.length, yr = n >= 4 ? e.nw[n - 1] / Math.max(1, e.nw[n - 4]) - 1 : 0, chase = e.risk > .8 && yr < -.04;
    const urge = chase ? 1.25 + e.risk * Math.min(.5, -yr) * 2.4 : e.risk > .55 ? 1 + e.risk * clamp(yr, -.2, .6) * 1.6 : 1; B.swag = sig(clamp(lerp(B.swag || 1, urge, .45), .75, 1.95), 3);
    // About once in three decades of play a swap comes to light that the prime broker had not been told about.
    // The other side is a bank outside this world, so the loss simply leaves it; solvency() deals with the rest.
    if (e.risk > .5 && chance(S, .0012 * e.risk * (B.swag > 1.2 ? 2 : 1) * (S.mac.vix > 25 ? 2.5 : 1))) { const x = netWorth(S, e.id) * rrange(S, .7, 1.4); cash(S, e.id, -x, 'other'); news(S, 'raider_swap', {}, { hl: `${e.short} loses ${money(x)} on a swap nobody had mentioned`, body: `${e.firm} said the exposure was fully disclosed, in a footnote, in a document it declined to name. The prime broker has asked for the footnote.`, imp: 3, tone: -1 }); }
  }
}
export default { weekly, quarterly, actions };
