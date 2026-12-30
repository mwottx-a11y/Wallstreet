// The law: a docket of civil suits, the Commission, inside information, short-swing profits and
// the respectable art of lobbying.
//
//   S.suits              every matter, open or closed within the past year (Commission matters too)
//   S.ents[x].heat       0-100 regulatory attention; .heatLog, .susp (evidence), .sanc (sanctions), .barred, .order (a consent order)
//   S.flags.law          {tr: trades awaiting the next report, ss: short-swing books, lobby, ref: refused bids}
import { rrange, rint, chance, clamp, hash, sig, sum, money, pct, DAYS_YR, DAYS_QTR } from './util.js';
import { news, inbox } from './news.js';
import { ent, cash, pay, root, groupStake, groupOf, nameOf, uid, addDebt, drawDebt, debtsOf, refreshControl, pos, realize } from './ledger.js';
import { account, netWorth } from './market.js';
import { minCash } from './company.js';
import { trueEbitda } from './valuation.js';
import { personName } from './state.js';
import * as Events from './events.js';
import * as Career from './career.js';
import * as Ai from './ai.js';
import * as Inside from './inside.js';
import { cdsGain } from './derivs.js';

export const MEAN = .68;        // average award as a share of the claim, when there is one
const MONTH = 20;        // trading days between legal bills
const law = (S) => (S.flags.law ||= { tr: [], ss: {}, lobby: null, ref: {} });
const num = (x) => typeof x === 'number' && isFinite(x);
const mcap = (co) => co.px * co.shares;
const poss = (n) => (n.endsWith('s') ? `${n}'` : `${n}'s`);
const coOf = (S, id) => (typeof id === 'string' && Object.hasOwn(S.cos, id) ? S.cos[id] : null);
const entOf = (S, id) => (typeof id === 'string' && Object.hasOwn(S.ents, id) ? S.ents[id] : null);
const sour = (S, rid, d, why) => (Ai.nudgeMood ? Ai.nudgeMood(S, rid, d, why) : S.ents[rid] && (S.ents[rid].mood = clamp((S.ents[rid].mood || 0) + d, -1, 1)));
const dent = (S, d, why) => (Career.addRep ? Career.addRep(S, d, why) : (S.ents.P.rep = clamp((S.ents.P.rep ?? 50) + d, 0, 100)));

// ---------- parties ----------
const PARTY = { PUB: 'Shareholders', SEC: 'The Commission', ST: 'Dispersed holders' };
const party = (S, id) => PARTY[id] || nameOf(S, id);
// Who is on that side of this case. PUB pays and collects for everybody without an account of their own, a supplier as well as the shareholders, so
// a suit brought by somebody in particular says so in s.who. Saves from before that carry it in the title.
const inSuit = (S, s, seat) => (seat === 'plf' && ['PUB', 'ST'].includes(s.plf) ? s.who || (s.kind === 'claim' && s.title.includes(' v. ') ? s.title.split(' v. ')[0] : 0) || party(S, s.plf) : party(S, s[seat]));
const wants = (S, s) => `${inSuit(S, s, 'plf')} ${!['PUB', 'ST'].includes(s.plf) || /^An? |Trust$/.test(inSuit(S, s, 'plf')) ? 'wants' : 'want'}`;
const ours = (S, id) => id === 'P' || S.cos[id]?.ctrl === 'P';
const leads = (S, s) => (ours(S, s.dft) ? 'dft' : ours(S, s.plf) ? 'plf' : null); // which table the player speaks for
// ...and which one the player sits at. s.also names those who joined a side without leading it: co-plaintiffs, and lenders sued with their borrower.
const seatOf = (S, s) => leads(S, s) || ['dft', 'plf'].find((x) => s.also?.[x]?.some((k) => ours(S, k))) || null;
const other = (seat) => (seat === 'dft' ? 'plf' : 'dft');
const isPerson = (S, id) => ['player', 'raider'].includes(S.ents[id]?.kind);

// ---------- resolvers ----------
// onSuit is called by sibling modules while they load, possibly before this file's own body has run
// (import cycles), so both the function and its table must be hoisted.
// `look` (optional) is what the docket may ask about a kind: stake(S, suit, est) -> {ev, note}, terms(S, id, est) -> what a settlement
// and each ruling would do, struck(S, suit) when a case dies undecided, stays(S, suit) -> true if the borrower's chapter 11 stops it.
var RESOLVERS, LOOKS;
export function onSuit(kind, fn, look = null) { (RESOLVERS ||= {})[kind] = fn; if (look) (LOOKS ||= {})[kind] = look; }

// ---------- filing ----------
// plf / dft: entity id, company id, 'PUB' (a class), 'ST' (dispersed lenders) or 'SEC'.
// Without a registered resolver the defendant simply pays. With one, the resolver owns every
// consequence, including the consideration in a settlement (the parties then agree on "terms", and
// no cash moves here) unless the suit was filed with money:true. auto:false forbids settlements,
// quiet:true suppresses news and letters, loud:true guarantees a headline.
export function fileSuit(S, { kind = 'claim', plf, dft, co = null, amt = 0, merit = .4, days = DAYS_YR, ref = null, title = null, auto = true, quiet = false, loud = false, money: cashy = null, ...more } = {}) {
  if (!num(amt) || amt < 0 || !plf || plf === dft || !(coOf(S, dft) || entOf(S, dft)) || S.cos[dft]?.status === 'dead') return null;
  const own = !!RESOLVERS?.[kind], D = S.cos[dft];
  const s = { id: uid(S, 'L'), kind, title: title || (plf === 'PUB' ? `In re ${party(S, dft)}` : `${party(S, plf)} v. ${party(S, dft)}`), plf, dft, co: co || (D ? dft : null), amt: sig(amt, 6),
    merit: clamp(num(merit) ? merit : .4, .005, .98), d0: S.day, due: S.day + Math.max(5, Math.round(num(days) ? days : DAYS_YR)), ref, judge: personName(S), status: 'open', stage: 'filed', res: 0, spent: { plf: 0, dft: 0 }, offer: null, asks: 0, asked: S.day, tried: null, auto, cash: cashy ?? !own, award: null, d1: null, ...more };
  S.suits.push(s);
  if (D && !own && amt > 0) { // probable and estimable: the accountants book it on day one
    s.res = sig(s.merit * amt * MEAN * .8, 5); D.otherL += s.res; D.legal = (D.legal || 0) + s.res; D.qx.one -= s.res; Events.reprice?.(S, [D.id]);
  }
  if (quiet || own || kind === 'sec') return s;
  if (loud || seatOf(S, s) || amt > 60 || (D && amt > .06 * mcap(D))) news(S, 'lawsuit', { co: party(S, dft), amt: money(amt) }, { cos: s.co ? [s.co] : [], imp: seatOf(S, s) || amt > 600 ? 2 : 1, facts: { firm: !!D, cls: kind === 'class' } });
  if (seatOf(S, s) === 'dft') inbox(S, { from: 'Counsel', subj: `Served: ${s.title}`, body: `${wants(S, s)} ${money(amt)} from ${dft === 'P' ? 'you' : party(S, dft)}. ${view(S, s).advice} Judge ${s.judge} has the case and expects to hear it within ${Math.round((s.due - S.day) / 21)} months.`, kind: 'suit', cos: s.co ? [s.co] : [], pause: dft === 'P' });
  return s;
}
const release = (S, s) => { const D = S.cos[s.dft]; if (D && s.res) { const r = Math.min(s.res, D.otherL); D.otherL -= r; D.legal = Math.max(0, (D.legal || 0) - s.res); D.qx.one += r; } s.res = 0; };

// Money from defendant to plaintiff. A company that cannot find the cash owes it: a named plaintiff
// becomes an unsecured creditor holding a judgment claim; a class becomes another liability.
export function payJudgment(S, s, amt) {
  if (!num(amt) || amt <= 0) return 0;
  const D = S.cos[s.dft], P = ent(S, s.plf); let paid = amt;
  if (D) {
    const st = D.status === 'ch11', keep = minCash(D) * .5, room = () => Math.max(0, D.cash - keep);
    if (!st && room() < amt) for (const R of debtsOf(S, D)) if (R.kind === 'RCF' && R.mat > S.day) drawDebt(S, R, amt - room());
    paid = st ? 0 : Math.min(amt, room()); const owed = amt - paid; // in chapter 11 the stay applies and it is one more claim
    cash(S, D.id, -paid, 'other'); D.qx.one -= amt;
    if (owed > .05 && P && !st) addDebt(S, D, { kind: 'NOTE', name: 'Judgment Claim', rank: 40, face: owed, cpn: .09, fix: true, mat: S.day + 260, callDay: S.day, holders: { [s.plf]: owed }, docs: { thr: .5, prs: 'aff', buy: 'none', antiSub: true, jc: false, chewy: false, dd: false, unsub: 0, nong: 0, incr: 0, rp: 0, mfn: false, port: false, addb: 0, cov: null } });
    else D.otherL += owed;
  } else cash(S, s.dft, -amt, 'other');
  if (P) { cash(S, s.plf, paid, 'other'); if (S.cos[s.plf]) S.cos[s.plf].qx.one += amt; else if (P.tax) P.tax.ord += amt; }
  Events.reprice?.(S, [s.dft, s.plf].filter((x) => S.cos[x]));
  return paid;
}

// ---------- closing a matter ----------
function close(S, s, outcome, amt = 0) {
  s.status = outcome; s.d1 = S.day; s.offer = null; release(S, s);
  const fn = RESOLVERS?.[s.kind], seat = seatOf(S, s);
  if (outcome === 'settle') {
    s.award = s.cash ? amt : 0; payJudgment(S, s, s.award); fn?.(S, s, 'settle');
    if (seat) S.log.push({ d: S.day, t: `${s.title}: settled ${s.cash ? `for ${money(amt)}` : 'on terms'}.` });
    if (!fn && (seat || s.amt > 60)) news(S, 'lawsuit_settled', {}, { hl: `${party(S, s.dft)} settles for ${money(amt)}`, body: `The claim was for ${money(s.amt)}. Neither side admits anything, and both sets of lawyers have been paid, which was never in dispute.`, cos: s.co ? [s.co] : [], imp: seat ? 2 : 1, tone: 0 });
  } else if (fn) { s.award = 0; fn(S, s, outcome); } else defaultResolver(S, s, outcome); // a resolver that moves money says how much
}
function strikeOut(S, s, why, keepClaim = false) { if (!keepClaim) release(S, s); s.status = 'void'; s.d1 = S.day; s.offer = null; s.why = why; LOOKS?.[s.kind]?.struck?.(S, s); }
function defaultResolver(S, s, outcome) {
  const win = outcome === 'win', loud = seatOf(S, s) || s.amt > 60; s.award = win ? sig(s.amt * rrange(S, 2 * MEAN - 1, 1), 4) : 0;
  if (win) payJudgment(S, s, s.award); else if (S.cos[s.dft]) Events.reprice?.(S, [s.dft]);
  if (loud) news(S, win ? 'lawsuit_loss' : 'lawsuit_win', { co: party(S, s.dft), amt: money(win ? s.award : s.amt) }, { cos: s.co ? [s.co] : [], imp: seatOf(S, s) ? 2 : 1, facts: { firm: !!S.cos[s.dft] } });
  if (s.kind === 'rival' && s.plf === 'P') sour(S, s.dft, win ? -.25 : -.05, win ? 'You won in court' : 'You sued, and lost');
  verdict(S, s, win, win ? `Damages of ${money(s.award)}.` : 'Nothing is owed except to counsel.');
}
function verdict(S, s, win, tail) {
  const seat = seatOf(S, s); if (!seat) return;
  const good = (seat === 'plf') === win;
  inbox(S, { from: 'Counsel', subj: `${good ? 'Won' : 'Lost'}: ${s.title}`, body: `Judge ${s.judge} found for the ${win ? 'plaintiff' : 'defendant'}. ${tail} ${good ? 'We took the liberty of framing the opinion.' : 'We thought the reasoning poor and the outcome final.'}`, kind: 'suit', cos: s.co ? [s.co] : [], pause: s.award > 1 });
}
// Bid refused: the court cannot make a board like you, nor sell you the company. At most it takes away the pill. The staggered board is
// in the charter and stays there, and nobody is paid: Air Products v. Airgas, 16 A.3d 48 (Del. Ch. 2011), where even the pill survived.
function refusedResolver(S, s, outcome) {
  const co = S.cos[s.dft]; if (!co || co.status === 'dead') return;
  if (outcome === 'lose') { news(S, 'lawsuit_win', {}, { hl: `Court lets ${co.name} keep saying no`, body: 'The judge found a board that had read the offer, taken advice and disagreed with it. That is allowed, even when the shareholders would rather have the money.', cos: [co.id], imp: 2, tone: 0 }); verdict(S, s, false, 'The board was entitled to be wrong, provided it was wrong deliberately. The pill stays.'); return; }
  const had = co.def.pill > 0; co.def.pill = 0; if (had) { co.def.court = S.day; co.flow += .03; } Events.reprice?.(S, [co.id]);
  s.ruling = { key: 'pill', label: had ? 'Pill redeemed' : 'Won, no pill left', text: had ? 'The rights plan is redeemed. The staggered board, if there is one, stays, and there are no damages.' : 'The rights plan had already gone.' };
  news(S, 'lawsuit_loss', {}, { hl: `${outcome === 'win' ? `Court orders ${co.name}` : `${co.name} agrees`} to ${had ? 'redeem its poison pill' : 'reconsider its suitor'}`, body: `${outcome === 'win' ? 'The opinion describes the board\'s process as a decision followed by reasons.' : 'The settlement spares the directors a cross-examination.'} ${had ? 'The rights plan is redeemed, and holders may tender if they like the price.' : 'There was no rights plan left to redeem.'}${co.def.stag ? ' The staggered board is in the charter, where it remains.' : ''}`, cos: [co.id], imp: 2, tone: 1 });
  if (outcome === 'win') verdict(S, s, true, `${had ? 'The poison pill is redeemed, so shareholders may now take your offer if they like it.' : 'The pill had already gone, so there was nothing left to redeem.'}${co.def.stag ? ' The staggered board stays, so the directors do too, for now.' : ''} There are no damages.`);
}
// Books and records: a holder with a proper purpose may read the ledgers. Slow, lawful, accurate.
function booksResolver(S, s, outcome) {
  const co = S.cos[s.dft]; if (!co || co.status === 'dead') return;
  if (outcome === 'lose') { verdict(S, s, false, 'The purpose stated was not proper. It was curiosity.'); return; }
  const err = .018, est = trueEbitda(co) * Math.exp(err * (rrange(S, -1, 1) + rrange(S, -1, 1)));
  Events.recordIntel?.(S, 'research', co, est, err, { src: 'books' });
  if (seatOf(S, s) === 'plf') inbox(S, { from: 'Counsel', subj: `${co.name}: the books, as ordered`, body: `Eleven boxes arrived this morning. On our reading the business is running at EBITDA of about ${money(est)} a year. Everything in the boxes was obtained by right, which makes it the rarest kind of information on the Street.`, kind: 'suit', cos: [co.id], pause: false });
}

// ---------- the bargaining range ----------
const noise = (s, k) => (hash(s.id + k) % 1000) / 1000 - .5; // each side's private misreading of the merits: fixed for the life of the case
const read = (s, k, w) => clamp(s.merit + noise(s, k) * w * Math.min(1, 4 * s.merit * (1 - s.merit)), .005, .97); // in proportion to how arguable the case is: nobody overestimates a hopeless one by much
const burn = (s) => clamp(.02 + .0012 * (s.size ?? s.amt), .02, 3);        // monthly legal cost per side
export const monthlyBill = (amt) => burn({ amt });                         // the same, for a claim not yet filed
const feesLeft = (S, s) => burn(s) * Math.max(0, s.due - S.day) / MONTH;
function reservation(S, s, seat) { // the most a defendant will pay, or the least a plaintiff will take
  const ev = read(s, seat, .24) * s.amt * MEAN;
  return Math.max(0, seat === 'dft' ? ev * 1.08 + feesLeft(S, s) : ev * .9 - feesLeft(S, s));
}
const accept = (x) => (x >= 1.12 ? 1 : x <= .45 ? 0 : 1 / (1 + Math.exp(-(x - .97) * 14)));
// What the player's counsel would say. Pure; safe for the UI. `est` is counsel's guess at the odds. A figure quoted before the complaint was filed
// (s.quoted, and L.merit for a deal among lenders) stands: no evidence has come in since that would change it.
function view(S, s) {
  const seat = seatOf(S, s), est = s.quoted ?? (s.kind === 'lmt' ? s.merit : read(s, 'counsel', .16)), look = LOOKS?.[s.kind]?.stake?.(S, s, est), ev = look ? look.ev : est * s.amt * MEAN, sec = s.kind === 'sec';
  const word = est > .7 ? 'strong' : est > .5 ? 'better than even' : est > .3 ? 'arguable' : 'thin';
  const lo = Math.max(0, ev * .85 - feesLeft(S, s)), hi = ev * 1.1 + feesLeft(S, s);
  return { id: s.id, title: s.title, kind: s.kind, status: s.status, stage: s.stage, seat, plf: s.plf, dft: s.dft, plfName: inSuit(S, s, 'plf'), dftName: party(S, s.dft), co: s.co, amt: s.amt, est, ev, lo, hi, leads: !!leads(S, s), closed: closedAs(s), burn: burn(s), days: Math.max(0, s.due - S.day), d0: s.d0, due: s.due, judge: s.judge, offer: s.offer, spent: s.spent, award: s.award, d1: s.d1, ask: sec && s.status === 'open' ? commissionAsk(S, s) : null, coop: !!s.coop,
    advice: sec ? secAdvice(S, s, est) : look ? `Counsel calls the claim ${word}: about ${pct(est, 0)} to succeed. ${look.note} It costs ${money(burn(s))} a month to ${seat === 'plf' ? 'press' : 'defend'}.` : `Counsel calls the claim ${word}: about ${pct(est, 0)} to succeed, ${s.amt > 0 ? `worth ${money(ev)} on paper and` : 'costing'} ${money(burn(s))} a month to ${seat === 'plf' ? 'press' : 'defend'}.` };
}
// How a closed matter ended, ready to print. `amt` is null when no money moved, so that nothing says 'paid' unless something was.
const ENDS = { damages: 'Damages paid', unwound: 'Undone, no money moved', settled: 'Settled on terms', upheld: 'Deal upheld', moot: 'Won, nothing left to undo', void: 'Struck out' };
function closedAs(s) {
  if (s.status === 'open') return null; const R = s.ruling, amt = s.award > 0 ? s.award : null, net = R?.net ?? null;
  if (s.status === 'void') return { label: 'Struck out', amt: null, net, text: R?.text || (s.why ? `${s.why.charAt(0).toUpperCase() + s.why.slice(1)}.` : '') };
  if (R) return { label: R.key === 'settled' && amt ? 'Settled for cash' : R.label || ENDS[R.key] || 'Closed', amt, net, text: R.text || '' };
  return { label: s.status === 'settle' ? (amt ? 'Settled for' : 'Settled on terms') : amt ? 'Paid' : s.kind === 'books' && s.status === 'win' ? 'Books opened' : 'Nothing to pay', amt, net, text: '' };
}
export function docket(S, { all = false } = {}) { return S.suits.filter((s) => (all || seatOf(S, s)) && (all || s.status === 'open' || S.day - s.d1 < 130)).map((s) => view(S, s)).sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1) || a.due - b.due); }
export const suitView = (S, id) => { const s = S.suits.find((x) => x.id === id); return s ? view(S, s) : null; };

const canPay = (S, id) => (S.cos[id] ? Math.max(0, S.cos[id].cash) + sum(debtsOf(S, S.cos[id]), (d) => (d.kind === 'RCF' && d.mat > S.day ? Math.max(0, d.commit - d.face) : 0)) : Math.max(0, ent(S, id).cash, account(S, id).excess));
export function previewSettle(S, { suit, amt } = {}) {
  const s = S.suits.find((x) => x.id === suit); if (!s || s.status !== 'open') return { ok: false, msg: 'There is no such matter pending.' };
  const seat = seatOf(S, s); if (!seat) return { ok: false, msg: 'You are not a party to that case, only interested in it.' };
  const v = view(S, s);
  if (s.kind === 'sec') {
    if (s.stage === 'inquiry') return { ok: false, msg: 'The Commission has asked questions, not named a price. You can co-operate, or wait.' };
    if (amt == null) amt = v.ask; if (!num(amt) || amt <= 0) return { ok: false, msg: 'Name a sum above zero.' };
    const odds = accept(amt / v.ask * 1.12); return { ok: canPay(S, s.dft) >= amt, msg: canPay(S, s.dft) >= amt ? `The staff would take ${money(v.ask)}. At ${money(amt)}, ${pct(odds, 0)}.` : `You cannot lay hands on ${money(amt)}.`, seat, amt, odds, ev: v.ev, ask: v.ask, bar: barFor(S, s, 'settle') };
  }
  if (!s.auto) return { ok: false, msg: 'This one will be decided, not discussed.' };
  if (!s.cash) { // the kind says what its terms are, tried out on a copy: `deal` is ready to print
    const deal = LOOKS?.[s.kind]?.terms?.(S, s.id, v.est) ?? null, base = { seat, amt: 0, terms: true, ev: v.ev, est: v.est, offer: s.offer, deal };
    if (!leads(S, s)) return { ...base, ok: false, odds: 0, msg: `${inSuit(S, s, seat)} speaks for your side of this one, and will decide when to settle.` };
    const odds = s.offer ? 1 : clamp(seat === 'dft' ? 1.15 - v.est : .2 + v.est, .05, .95) * .85 ** (s.asks2 || 0); return { ...base, ok: true, odds, msg: `${deal ? deal.msg : 'Settlement here means terms rather than a cheque.'} ${s.offer ? 'They have offered to settle.' : `${pct(odds, 0)} that they agree to settle.`}` };
  }
  if (amt == null && s.offer) amt = s.offer.amt; if (!num(amt) || amt < 0) return { ok: false, msg: 'Name a sum in millions.' };
  const met = s.offer && (seat === 'dft' ? amt >= s.offer.amt - 1e-9 : amt <= s.offer.amt + 1e-9); if (met) amt = s.offer.amt;
  if (seat === 'dft' && canPay(S, s.dft) < amt) return { ok: false, msg: `${s.dft === 'P' ? 'You' : party(S, s.dft)} cannot lay hands on ${money(amt)}.` };
  const r = reservation(S, s, other(seat)), raw = met ? 1 : accept(seat === 'dft' ? amt / Math.max(r, 1e-9) : r / Math.max(amt, 1e-9)), odds = raw >= 1 ? 1 : raw * .85 ** (s.asks2 || 0);
  return { ok: true, msg: met ? `Their offer of ${money(amt)} is on the table.` : `Counsel puts the chance of agreement at ${pct(odds, 0)}, against an expected ${money(v.ev)} at trial.`, seat, amt, odds, ev: v.ev, est: v.est, lo: v.lo, hi: v.hi, offer: s.offer };
}
function settle(S, { suit, amt }) {
  const s = S.suits.find((x) => x.id === suit), q = previewSettle(S, { suit, amt }); if (!q.ok) return q;
  if (q.odds < 1 && s.tried != null && S.day - s.tried < 10) return { ok: false, msg: 'They have your last number and are still laughing at it. Try again in a week or two.' };
  if (q.odds < 1 && !chance(S, q.odds)) { s.tried = S.day; s.asks2 = (s.asks2 || 0) + 1; return { ok: true, settled: false, msg: `${inSuit(S, s, other(q.seat))} declined${s.cash ? ' ' + money(q.amt) : ''}. The letter was brief.` }; }
  if (s.kind === 'sec') { sanction(S, s, 'settle', q.amt); return { ok: true, settled: true, msg: `Settled with the Commission for ${money(q.amt)}, admitting nothing and denying nothing, at some length.` }; }
  close(S, s, 'settle', q.amt); return { ok: true, settled: true, msg: `${s.title} is settled ${s.cash ? `for ${money(q.amt)}` : 'on terms'}. Both sides are described as satisfied.` };
}
function fight(S, { suit }) {
  const s = S.suits.find((x) => x.id === suit); if (!s || s.status !== 'open' || !leads(S, s)) return { ok: false, msg: s?.status === 'open' && seatOf(S, s) ? 'Your side of that one is led by somebody else.' : 'There is no such matter pending.' };
  if (s.kind === 'sec') { if (s.stage !== 'wells') return { ok: false, msg: s.stage === 'court' ? 'You are already fighting it.' : 'There is nothing yet to fight.' }; toCourt(S, s); return { ok: true, msg: 'The Commission files its complaint. Counsel files a retainer.' }; }
  if (!s.offer) return { ok: false, msg: 'There is no offer on the table to refuse.' };
  s.offer = null; s.asked = S.day; return { ok: true, msg: `Offer refused. ${s.title} proceeds toward Judge ${s.judge}.` };
}
function bargain(S, s) { // weekly: offers to the player, quiet settlements among everyone else
  if (s.offer && S.day > s.offer.exp) s.offer = null;
  if (!s.auto || s.kind === 'sec' || s.amt <= 0) return;
  const seat = leads(S, s);
  if (!s.cash) { // terms, not cheques: the resolver knows what they are
    if (!seat) { if (chance(S, .012)) close(S, s, 'settle'); return; }
    if (s.offer || S.day - s.asked < 40 || s.due - S.day < 8 || !chance(S, .08)) return;
    s.asked = S.day; s.offer = { from: other(seat), amt: 0, terms: true, d: S.day, exp: S.day + 15 }; offerLetter(S, s, 'would rather agree terms than find out what the judge thinks'); return;
  }
  if (!seat) { if (chance(S, .014)) { const lo = reservation(S, s, 'plf'), hi = reservation(S, s, 'dft'); if (hi > lo && hi > .01) close(S, s, 'settle', sig((lo + hi) / 2, 3)); } return; }
  if (s.offer || S.day - s.asked < 25 || s.due - S.day < 8 || !chance(S, .17)) return;
  const from = other(seat), r = reservation(S, s, from), n = s.asks++, amt = sig(r * (from === 'dft' ? Math.min(1, .55 + .15 * n) : Math.max(1, 1.5 - .15 * n)), 3); s.asked = S.day; if (amt < .01) return;
  s.offer = { from, amt, d: S.day, exp: S.day + 15 }; offerLetter(S, s, `${from === 'dft' ? 'will pay' : 'will take'} ${money(amt)} to be rid of this`);
}
function offerLetter(S, s, says) {
  const amt = s.offer.amt, deal = s.cash ? null : LOOKS?.[s.kind]?.terms?.(S, s.id, view(S, s).est), label = s.cash ? `Settle for ${money(amt)}` : deal ? 'Settle on these terms' : 'Settle on terms';
  inbox(S, { from: 'Opposing counsel', subj: `Without prejudice: ${s.title}`, body: `${inSuit(S, s, s.offer.from)} ${says}. ${deal ? deal.msg : `The claim is ${money(s.amt)}. ${view(S, s).advice}`} The offer lapses in three weeks and will be denied thereafter.`,
    acts: [{ label, act: { type: 'law.settle', suit: s.id, amt }, tone: 'good' }, { label: 'See them in court', act: { type: 'law.fight', suit: s.id } }], exp: s.offer.exp, def: null, pause: true, kind: 'settle', cos: s.co ? [s.co] : [], ref: s.id });
}

// ---------- suing people ----------
// kinds: 'refused' (a board that turned down your premium), 'oppression' (a controller, as minority
// holder), 'rival' (a raider), 'books' (inspection of books and records).
export const SUE_KINDS = { refused: 'Breach of duty in refusing an offer', oppression: 'Oppression of the minority', rival: 'Complaint against a rival', books: 'Books-and-records demand' };
export function previewSue(S, { co: id, eid, kind, amt } = {}) {
  const tgt = eid || id, co = coOf(S, tgt), no = (msg) => ({ ok: false, msg, kind });
  if (typeof kind !== 'string' || !Object.hasOwn(SUE_KINDS, kind)) return no('Counsel needs a cause of action, not a mood.');
  if (kind === 'rival' ? entOf(S, tgt)?.kind !== 'raider' : !co || co.status === 'dead') return no('There is nobody there to serve.');
  const stake = co ? groupStake(S, 'P', co) : 0, held = co ? stake * co.shares : 0, grounds = []; let size = null, dft = tgt, claim = 0, merit = .2, days = 300, remedy = '';
  if (kind === 'refused') {
    const d = S.deals.find((x) => x.tgt === tgt && (x.root || root(S, x.by)) === 'P' && refused(x)), m = d ? refusal(S, d) : S.flags.law?.ref?.[tgt];
    if (!m || S.day - m.d > 195) return no(`${poss(co.name)} board has not refused you anything lately.`);
    if (co.ctrl === 'P') return no('You would be suing yourself. It has been tried.');
    const prem = m.px / Math.max(m.base, .01) - 1; if (prem < .1) return no('The premium was not large enough for a judge to notice.');
    if (!(co.def.pill > 0)) return no(`${co.name} has no poison pill to redeem. A board may say no, and a court will not make it say yes. Take the offer to the shareholders.`);
    // enhanced scrutiny of a defensive measure: a board that looked hard and disagreed keeps its pill. What moves a judge is an offer with
    // nothing wrong with it, all cash and paid for, and a board that never looked. The premium is for shareholders to judge.
    grounds.push(`a premium of ${pct(prem, 0)}`, 'a poison pill'); merit = .05 + clamp(prem - .1, 0, .6) * .08; if (m.cash !== false && m.fin !== false) { merit += .09; grounds.push('an all-cash offer, fully financed'); } if (m.proc === false) { merit += .07; grounds.push('a board that ran no process'); } if (co.def.pill <= .12) { merit += .03; grounds.push(`a trigger of only ${pct(co.def.pill, 0)}`); }
    claim = 0; size = Math.min(1500, mcap(co) * prem); days = 110; remedy = `If you win, the pill is redeemed and shareholders may take your offer.${co.def.stag ? ' The staggered board stays.' : ''} There are no damages. Boards usually keep their pills: one that reads the offer and takes advice may go on saying no.`;
  } else if (kind === 'oppression') {
    if (!co.ctrl || co.ctrl === 'P') return no(`Nobody controls ${co.name} who is not already you.`); if (stake < .01) return no('You need at least 1% of the company to be oppressed by it.');
    dft = co.ctrl; const r = S.ents[dft]?.ruth ?? .4, ago = co.pw[co.pw.length - 53] || co.pw[0] || co.px; merit = .14 + r * .16 + (stake > .05 ? .06 : 0); grounds.push('a controlling holder');
    if (co.px < ago * .8) { merit += .1; grounds.push('a year of falling prices'); } if (Object.keys(co.port.eq).length || co.debt.some((i) => S.debts[i]?.holders[dft])) { merit += .12; grounds.push('dealings with affiliates'); }
    if (grounds.length < 2) return no(`${party(S, dft)} controls ${co.name}, which is not in itself an injury. Come back when the price has fallen or the affiliates have been paid.`);
    claim = held * co.px * .3; days = 320; remedy = 'The controller pays you, not the company.';
  } else if (kind === 'rival') {
    const nw = Math.max(1, netWorth(S, tgt)), mine = S.deals.filter((d) => (d.root || root(S, d.by)) === 'P').map((d) => d.tgt); merit = .1;
    if (S.deals.some((d) => (d.root || root(S, d.by)) === tgt && mine.includes(d.tgt))) { merit += .2; grounds.push('interference with your bid'); }
    if (groupOf(S, 'P').some((k) => groupStake(S, tgt, S.cos[k]) > .05)) { merit += .16; grounds.push('undisclosed purpose in buying your companies'); }
    if (!grounds.length) return no(`Counsel can find no cause of action against ${party(S, tgt)}, only a personality.`);
    if ((S.ents[tgt].heat || 0) > 35) { merit += .12; grounds.push('a file at the Commission'); }
    // you must have been hurt, and they must be able to pay
    claim = clamp(Math.min(nw * .006 * (1 + grounds.length), Math.max(1, netWorth(S, 'P') * .15)), .5, 400); days = 280; remedy = 'Damages. Also the pleasure of the deposition.';
  } else {
    if (stake < .01) return no('The statute sets no minimum holding. Counsel does: 1% of the stock, or the fees are not worth it.'); if (co.ctrl === 'P') return no('You may simply ask. It is your company.');
    merit = .74 + Math.min(.12, stake); grounds.push(`a holding of ${pct(stake)}`); days = 55; remedy = 'A close and lawful reading of the true run rate.';
  }
  const had = S.suits.find((s) => s.kind === kind && s.dft === dft && s.co === (co ? co.id : null) && ours(S, s.plf)), last = S.flags.law?.sued?.[`${kind}:${tgt}`];
  if (had?.status === 'open') return no('You are already suing them for that.'); if (last != null && S.day - last < 2.5 * DAYS_YR && kind !== 'books') return no('A court has heard that complaint from you already, and remembers it.');
  // greed costs credibility. A little over the facts is advocacy; past about twice, each extra dollar claimed loses more in odds than it adds
  const suits = claim, x = amt == null || !claim ? 1 : amt / claim;
  if (claim && amt != null) { if (!num(amt) || amt <= 0) return no('Name a sum in millions.'); if (x > 10) return no('Counsel declines to sign that number.'); merit *= greed(x); claim = amt; }
  merit = clamp(merit, .005, .9); const fee = clamp(.03 + .002 * (size ?? claim), .03, 3), s = { id: `${kind}${dft}${S.day}`, amt: claim, merit, size: size ?? claim };
  return { ok: canPay(S, 'P') >= fee, msg: canPay(S, 'P') >= fee ? `${SUE_KINDS[kind]}: ${claim ? `a claim of ${money(claim)}, ` : ''}about ${pct(merit, 0)} to succeed, heard within ${Math.round(days / 21)} months.` : 'You cannot afford counsel, which is itself a kind of advice.', kind, dft, dftName: party(S, dft), claim, supported: suits, x, pitch: suits ? pitchLine(x, suits) : '', size, est: merit, days, fee, burn: burn(s), ev: kind === 'books' ? 0 : merit * claim * MEAN - fee - burn(s) * days / MONTH, grounds, remedy };
}
const greed = (x) => (x > 1 ? 1 / (1 + .25 * (x - 1) ** 2) : 1);
const pitchLine = (x, c) => `The facts support ${money(c)}. Claim more and the odds fall, slowly at first: about twice as much is still worth asking for, and beyond that each extra dollar costs more in credibility than it adds.${x > 1.02 ? ` At ${x.toFixed(1)} times the facts, a judge is ${pct(1 - greed(x), 0)} less likely to believe the rest.` : ''}`;
// What the record shows about a refusal: the price, whether the money was there, and whether the board did anything but say no.
const refusal = (S, d) => ({ d: S.day, px: d.px, base: d.p0 || S.cos[d.tgt].px, cash: !d.stock, fin: !(d.miss > 0), proc: !!(d.named || S.flags.ma?.knight?.[d.tgt] || S.deals.some((x) => x !== d && x.tgt === d.tgt && x.kind !== 'proxy' && ['for', 'own'].includes(x.board))) });
const refused = (d) => d.board === 'against' && d.kind !== 'proxy';
function sue(S, a) {
  const q = previewSue(S, a); if (!q.ok) return q;
  cash(S, 'P', -q.fee, 'fee');
  const s = fileSuit(S, { kind: a.kind, plf: 'P', dft: q.dft, co: coOf(S, a.eid || a.co)?.id || null, amt: q.claim, merit: Math.max(.005, q.est + (hash(`${a.kind}${q.dft}${S.day}m`) % 1000 / 1000 - .5) * .16 * Math.min(1, 4 * q.est * (1 - q.est))), days: q.days, money: q.claim > 0, quoted: q.est, ...(a.kind === 'refused' ? { auto: false, size: q.size } : {}), title: a.kind === 'books' ? `Demand to inspect the books of ${S.cos[q.dft].name}` : null });
  if (!s) return { ok: false, msg: 'The clerk returned the papers.' };
  (law(S).sued ||= {})[`${a.kind}:${a.eid || a.co}`] = S.day; if (a.kind === 'rival') sour(S, q.dft, -.2, 'Sued by you');
  return { ok: true, suit: s.id, msg: `Filed: ${s.title}. Judge ${s.judge} will hear it. You plead ${q.grounds.join(', ')}.` };
}

// ---------- heat ----------
// Heat is a cost with a curve. A little is the price of being interesting. The penalty an inquiry starts from grows with the square of it,
// as a share of everything you have, and above RED even a settlement leaves marks: a year off other people's boards, and a consent order.
const RED = 70, ORDER = 3 * DAYS_YR, REPEAT = 1.5; // the order runs three years, and new heat under it counts half as much again
const penalty = (nw, h) => Math.max(.05, nw * Math.min(.02, .0012 * (h / 20) ** 2)); // .12% of net worth at 20, .6% at 45, 1.5% at 70, never above 2%
export const underOrder = (S, eid = 'P') => (S.ents[eid]?.order?.until ?? -1) > S.day;
export const heatOf = (S, id, amt) => (amt > 0 ? amt * (id === 'P' ? lobbyShield(S, 'heat') : 1) * (id === 'P' ? S.diff?.heat ?? 1 : 1) * (underOrder(S, id) ? REPEAT : 1) : amt); // what it comes to for him: difficulty, lobbyists and an order counted
export function addHeat(S, eid, amt, why = '') { // positive or negative; companies pass it up to whoever runs them
  const id = entOf(S, eid) ? eid : root(S, eid), e = entOf(S, id); if (!e || !num(amt) || !amt || !isPerson(S, id)) return 0;
  const x = heatOf(S, id, amt), was = e.heat || 0;
  e.heat = clamp(was + x, 0, 100); const d = e.heat - was;
  if (Math.abs(d) >= .5) { (e.heatLog ||= []).push({ d: S.day, amt: sig(d, 3), why }); if (e.heatLog.length > 24) e.heatLog.shift(); }
  return d;
}
export const isBarred = (S, eid = 'P') => (S.ents[eid]?.barred?.until ?? -1) > S.day;
const inquiryRate = (h) => (h > 20 ? ((h - 20) / 80) ** 1.4 * .07 : 0); // per week
export function heatView(S, eid = 'P') {
  const e = entOf(S, eid); if (!e) return null; const h = e.heat || 0, nw = Math.max(1, netWorth(S, eid)), base = penalty(nw, h), n = priors(S, eid), pen = base * (1 + .6 * n), order = underOrder(S, eid) ? e.order : null;
  return { heat: h, band: h < 12 ? 'Unremarkable' : h < 25 ? 'Noted' : h < 45 ? 'Of interest' : h < 70 ? 'Being discussed' : 'On a whiteboard', log: [...(e.heatLog || [])].reverse(), susp: [...(e.susp || [])].reverse(), sanc: e.sanc || [], barred: isBarred(S, eid) ? e.barred : null,
    odds: 1 - (1 - inquiryRate(h)) ** 13, matter: S.suits.find((s) => s.kind === 'sec' && s.dft === eid && s.status === 'open')?.id || null, lobby: eid === 'P' && S.flags.law?.lobby?.until > S.day ? S.flags.law.lobby : null, order,
    stakes: { pen, share: pen / nw, trial: [base * 1.5, base * 3], red: RED, hot: h > RED, bar: Math.max(h > RED ? DAYS_YR : 0, DAYS_YR * n), text: h <= 20 ? 'Below 20 the staff has other things to read.' : `If the staff opened a file today it would settle for about ${money(pen)}, or ${pct(pen / nw)} of what you have, and any profit from the trades on top. Losing at trial costs ${money(base * 1.5)} to ${money(base * 3)} and two years or more off other people's boards. ${h > RED ? `Above 70 a settlement also means ${n > 1 ? `${n} years` : 'a year'} off those boards and a three-year order, under which new heat counts half as much again.` : `${n ? `Having settled before, you would also spend ${n > 1 ? `${n} years` : 'a year'} off those boards. ` : ''}The figure grows with the square of the heat, and above 70 a settlement starts to cost more than money.`}` }, pending: (S.flags.law?.tr || []).filter((t) => t.who === eid && t.sev > 0).length };
}

// ---------- inside information ----------
const verdictDay = (S, co) => { const t = S.flags.tips?.[co.id]?.trial && Events.catalysts?.(S).find((c) => c.co === co.id); return (t ? t.due : nextReport(S, co)) + 1; }; // when the tape tells
const nextReport = (S, co) => { const k = ((co.rd - S.day) % DAYS_QTR + DAYS_QTR) % DAYS_QTR; return S.day + (k || DAYS_QTR); };
const onCommittee = (S, eid, coId) => S.cases.some((c) => c.co === coId && !c.outcome && c.ucc && ((eid === 'P' && c.ucc.player) || (c.ucc.members || []).some((m) => m === eid || m?.id === eid || m?.eid === eid)));
// The player is judged by what he has been told (inside.js known): control and a seat weigh something only while the results would move the shares by an amount that matters, and ten per cent of the shares tells him nothing at all. That is a rule about
// quick round trips (section 16(b), below). For anybody else the chair itself is the reason, as before.
export function insiderWhy(S, eid, coId) { // [{k, sev 0-1, txt}], worst first
  const co = coOf(S, coId), who = S.ents[eid] ? eid : root(S, eid), out = []; if (!co || co.status === 'dead' || !S.ents[who]) return out;
  const add = (k, sev, txt) => out.push({ k, sev, txt }), tip = S.flags.tips?.[coId];
  if (who === 'P' && tip && S.day <= tip.exp) add('tip', .95, 'a tip that was paid for');
  if (who === 'P' && co.sol && co.status !== 'ch11' && co.ctrl !== who && debtsOf(S, co).some((D) => Object.keys(D.holders).some((k) => k !== 'ST' && root(S, k) === 'P'))) add('ballot', .85, 'a ballot on a bankruptcy plan nobody else has seen');
  if (onCommittee(S, who, coId)) add('committee', .85, 'a seat on the creditors\' committee');
  const talks = S.deals.find((d) => d.moe && !d.announced && d.root === who && (d.by === coId || d.tgt === coId && d.talked));
  if (!talks && S.deals.some((d) => d.tgt === coId && !(d.moe && d.announced) && d.by !== eid && (d.root || root(S, d.by)) === who && (d.announced === false || d.secret || ['talks', 'secret', 'plan', 'prep', 'draft'].includes(d.stage)))) add('deal', .9, 'an unannounced bid');
  if (talks) add('deal', .9, 'a merger that nobody has announced'); // his own letter is no secret from him: it is one about the company that signs it, and once the other side has opened its books, about both
  if (co.ctrl === who && (S.flags.ma?.shop?.[coId]?.due || S.deals.some((d) => d.tgt === coId && !d.announced && d.kind !== 'proxy' && (d.root || root(S, d.by)) !== who))) add('sale', .9, 'a sale of the company that nobody has been told about');
  if (who === 'P') { if (co.status === 'private' && Inside.alone(S, co)) return []; out.push(...Inside.known(S, coId)); return out.sort((a, b) => b.sev - a.sev); }
  if (co.ctrl === who) add('control', .5, 'control of the company'); else if (co.boardBy === who || S.flags.ma?.seats?.[coId]?.root === who) add('board', .55, 'a seat on the board');
  if (groupStake(S, who, co) > .1) add('holder', .3, 'a holding above 10%');
  return out.sort((a, b) => b.sev - a.sev);
}
export function isInsider(S, eid, coId) { return insiderWhy(S, eid, coId).length > 0; }
const windowed = (w) => ['control', 'board', 'holder'].includes(w); // ordinary insiders may trade when there is nothing to know
const severity = (S, co, why) => { if (!why.length) return 0; if (why.some((w) => w.till)) return why[0].sev; const shut = nextReport(S, co) - S.day <= 25; return Math.max(...why.map((w) => (windowed(w.k) && !shut ? w.sev * .3 : w.sev))); };
const who = (S, eid) => (S.ents[eid] ? eid : root(S, eid));
export function previewInsider(S, eid, coId) { // for the trade ticket. Pure.
  const co = coOf(S, coId); if (!co) return null; const why = insiderWhy(S, eid, coId), sev = severity(S, co, why), rd = nextReport(S, co), shut = rd - S.day <= 25;
  const said = who(S, eid) === 'P' ? Inside.warning(S, coId) : null, big = !why.length && co.status === 'public' && groupStake(S, who(S, eid), co) > .1;
  return { insider: why.length > 0, clean: !!said?.clean, grave: said?.grave || null, ten: big, why: why.map((w) => w.txt), sev, report: rd, window: shut ? 'closed' : 'open', risk: sev > .7 ? 'high' : sev > .35 ? 'material' : sev > 0 ? 'low' : 'none', msg: said && !why.some((w) => w.k === 'tip' || w.k === 'ballot' || w.k === 'committee' || w.k === 'deal') ? said.msg : big ? 'You own more than 10%, which tells you nothing that others do not know. It only means that a profit made by buying and selling within six months belongs to the company.' : !why.length ? 'You know what everybody knows.' : `You have ${why.map((w) => w.txt).join(' and ')}. Results are due in ${rd - S.day} trading days, and the Commission reads tapes backwards from the news.` };
}
// Called after a trade. amt = $m of exposure, side = +1 / -1 (or 'buy' / 'sell'). Nothing happens
// today: the trade goes on a list and is judged by what the next report does to the price.
// pre: insiderView() from before the trade, where the trade itself may bring or end control. He is judged by what he knew when he made it.
// note, px0: it was a bond, or notes that convert, at that price; swap: it was default protection. For whoever has been told something these go on the list too, and are judged on the bond's own price and on what the protection
// gained. A loan is not a security, and is not listed.
export const insiderView = (S, eid, coId) => { const why = insiderWhy(S, eid, coId); return { why, sev: severity(S, S.cos[coId], why) }; };
export function insiderCheck(S, eid, coId, amt, side = 1, { pre, note, px0, swap } = {}) {
  const co = coOf(S, coId), by = eid, who = S.ents[eid] ? eid : root(S, eid); if (!co || co.status === 'dead' || !num(amt) || !amt || !isPerson(S, who)) return { flagged: false, why: [] };
  const sd = side === 'buy' ? 1 : side === 'sell' ? -1 : Math.sign(side) * Math.sign(amt) || 1, a = Math.abs(amt), { why, sev } = pre || insiderView(S, eid, coId), L = law(S).tr, told = sev > 0 && why.some((w) => w.till); if (note && !(told && ['NOTE', 'CONV'].includes(note.kind))) return { flagged: false, why: [] };
  const t = L.find((x) => x.co === coId && x.by === by && x.sd === sd && x.d === S.day && x.db === note?.id && !x.w && !(swap && told) && !(x.sev > 0 && !sev) && !(told && !x.sev)); // what he bought once it was published does not join what he bought before, nor what won him the company what he bought after
  if (t) { t.px = (t.px * t.amt + (note ? px0 : co.px) * a) / (t.amt + a); t.amt += a; if (sev > t.sev) { t.sev = sev; t.why = why.map((w) => w.k); } } else L.push({ who, by, co: coId, d: S.day, sd, amt: swap && told ? swap.n : a, px: note ? px0 : co.px, ix: S.idx, sev, why: why.map((w) => w.k), ev: sev ? Math.max(why[0].till ?? verdictDay(S, co), why.some((w) => w.k === 'sale') ? (S.flags.ma?.shop?.[coId]?.due || S.day) + 20 : 0) : S.day + 46, ...(note ? { db: note.id, p1: px0 } : swap && told ? { w: { id: swap.id, kind: 'cds', co: coId, dir: swap.dir, n: swap.n, rate: swap.rate, d0: swap.d0, exp: swap.exp, acc: 0 }, p1: cdsGain(S, swap) } : {}) });
  if (L.length > 120) { const i = L[0].sev > 0 && INNER.some((k) => L[0].why.includes(k)) ? L.findIndex((x) => !(x.sev > 0)) : 0; if (i >= 0) L.splice(i, 1); } // a hundred small trades elsewhere do not push the one that matters off the list
  return { flagged: sev > .35, sev, why: why.map((w) => w.txt) };
}
// Market-moving news about a company before its results: judge pending trades by that instead. kind: what the news was, 'earn', 'books' or 'trial'; left out, everything about the company is in the open. A trade made on one thing is not
// judged, and so not cleared, by news of another. False accounts have no date: whatever was done on them waits until they are out (held).
const INNER = ['books', 'trial', 'sale', 'control', 'board', 'knew'], madeOn = (t) => ['books', 'trial', 'sale'].find((k) => t.why.includes(k)) || (INNER.some((k) => t.why.includes(k)) ? 'earn' : null);
const held = (S, t) => t.sev > 0 && t.why.includes('books') && !!S.flags.evt?.rot?.[t.co]?.told;
export const pendingOn = (S, coId, kind) => (S.flags.law?.tr || []).filter((t) => t.who === 'P' && t.co === coId && t.sev > 0 && !t.fr && madeOn(t) === kind);
export function newsBreak(S, coId, kind = null) { for (const t of S.flags.law?.tr || []) if (t.co === coId && t.sev > 0 && !t.fr && (!kind || !madeOn(t) || madeOn(t) === kind)) t.ev = Math.min(t.ev, S.day + 1); }
export function swapShut(S, w) { for (const t of S.flags.law?.tr || []) if (t.w?.id === w.id) t.w.own = w.own; } // closed before the news was judged: what he did to the company himself still does not count as gain
// A company leaves the market. What an insider had been told will move no price there any more, so the trades he made on it are closed; what a private company is thought to be worth next month is no measure of them. Everybody else's stay as they were.
export function offTape(S, co) { const L = S.flags.law; if (L?.tr) L.tr = L.tr.filter((t) => !(t.co === co.id && t.sev > 0 && !t.fr && !t.db && !t.w && INNER.some((k) => t.why.includes(k)))); }
const worth = (S, t) => (t.w ? cdsGain(S, t.w) : S.debts[t.db]?.px ?? t.p1);
function reviewTrades(S) {
  const L = law(S).tr; if (!L.length) return;
  for (const t of L) {
    if (t.fr || t.db || t.w) continue;
    if (t.sd < 0) { // selling into the jump your own offer made, and then taking the offer away. A bidder may bid; it may not bid to be sold into
      const w = (S.flags.ma?.past || []).find((x) => x.tgt === t.co && x.root === t.who && x.kind !== 'proxy' && x.announced && x.out === 'dead' && t.d >= x.d0 && t.d <= x.d1 && /withdr|too few|financing failed/.test(x.why || '')); if (!w) continue;
      const quit = /withdr/.test(w.why); t.fr = true; t.sev = Math.max(t.sev, quit ? .95 : .5); t.why = [quit ? 'withdrawn bid' : 'lapsed bid', ...t.why]; t.ref = w.px / (1 + (w.premium || 0)); t.ev = Math.min(t.ev, S.day + 2); continue; // judged against the price before the offer, whatever has been announced since
    }
    // buying for yourself before a company you run bids for the same stock needs no report to explain it
    const d = S.deals.find((x) => x.tgt === t.co && x.d0 > t.d && x.d0 - t.d <= 45 && x.by !== t.by && (x.root || root(S, x.by)) === t.who);
    if (d) { t.fr = true; t.sev = Math.max(t.sev, .92); t.why = ['deal', ...t.why]; t.ev = Math.min(t.ev, S.day + 2); continue; }
    // and so does buying after the bank was hired to sell the company, once the buyer it found is in the paper
    if (t.sd > 0 && t.why.includes('sale') && S.deals.some((x) => x.tgt === t.co && x.announced && x.d0 > t.d && (x.root || root(S, x.by)) !== t.who)) { t.fr = true; t.ev = Math.min(t.ev, S.day + 2); }
  }
  for (const t of L) if ((t.db || t.w) && S.day < t.ev || held(S, t) && (t.db || t.w)) { t.p2 = t.p1; t.p1 = worth(S, t); }
  if (!L.some((t) => S.day >= t.ev)) return;
  for (const t of L.filter((x) => S.day >= x.ev && x.sev > 0 && !held(S, x))) {
    // what the news was worth: the two-day move around it, net of the market. For an undisclosed bid, everything since the trade
    const co = S.cos[t.co], p = co.pd, x = S.idxd || [], e = S.ents[t.who], from = p[p.length - 3], fi = x[x.length - 2]; // idxd has not yet recorded today
    const own = t.db || t.w ? worth(S, t) - (t.p2 ?? t.p1) : null, r = t.w ? own / t.w.n : t.db ? own / Math.max(t.p2 ?? t.p1, .01) : t.fr || !from || !fi ? (Math.min(co.px, t.ref ?? Infinity) / t.px) / (S.idx / t.ix) - 1 : (co.px / from) / (S.idx / fi) - 1, profit = t.w ? own : t.sd * r * t.amt;
    if (profit < .02) continue; // the Commission has no rule against being an insider who is wrong
    const pts = t.sev * (2 + 3 * Math.log2(1 + profit)) * clamp(Math.abs(r) / .08, .3, 1.8);
    (e.susp ||= []).push({ d: t.d, co: t.co, name: co.name, sd: t.sd, amt: sig(t.amt, 4), profit: sig(profit, 4), r: sig(r, 3), sev: t.sev, why: t.why, pts: sig(pts, 3) }); if (e.susp.length > 16) e.susp.shift();
    if (pts > .5) addHeat(S, t.who, pts, `well-timed ${t.sd > 0 ? 'purchases' : 'sales'} in ${co.name}`);
  }
  law(S).tr = L.filter((t) => S.day < t.ev || held(S, t));
}

// ---------- the Commission ----------
const priors = (S, eid) => (S.ents[eid].sanc || []).length;
function commissionAsk(S, s) { return sig(s.disg + s.pen * (s.stage === 'court' ? 1.6 : 1) * (s.coop ? .45 : 1) * (1 + .6 * priors(S, s.dft)), 4); }
const criminal = (S, s) => s.sev > .6 && (priors(S, s.dft) >= 2 || (priors(S, s.dft) >= 1 && s.disg > 25) || s.disg > 400); // when a civil loss becomes a referral
function barFor(S, s, how) { const n = priors(S, s.dft); return how === 'court' ? 520 + 260 * n : Math.max(260 * n, s.hot ? 260 : 0); } // trading days off other people's boards
function secAdvice(S, s, est) {
  if (s.stage === 'inquiry') return `Counsel rates the file ${est > .6 ? 'uncomfortable' : est > .4 ? 'debatable' : 'weak'}. Co-operating costs money and candour now, and buys a discount later.`;
  return `The staff would settle for ${money(commissionAsk(S, s))}${s.hot ? `, ${barFor(S, s, 'settle') / DAYS_YR} year${barFor(S, s, 'settle') === DAYS_YR ? '' : 's'} off other people's boards and a three-year order, the file being the size it is` : ''}. A loss at trial means up to ${money(s.disg + s.pen * 3)}${criminal(S, s) ? ', a bar from other people\'s boards, and a referral to prosecutors, who have a building of their own' : ' and a bar from other people\'s boards'}. Counsel puts their case at ${pct(est, 0)}.`;
}
// Reasons are logged as they come, some as deeds and some as things. In a sentence they all have to stand as things.
const thing = (w) => (/^holds /.test(w) ? `holding ${w.slice(6)}` : /^(announced|bought|breached|manufactured|surfaced|traded) /.test(w) ? `having ${w}` : /^(off-market loan|affiliate block) /.test(w) ? `an ${w}` : w);
const topReason = (S, e) => { const r = (e.heatLog || []).filter((x) => x.amt > 0 && x.why && S.day - x.d < 520).sort((a, b) => b.amt - a.amt)[0]?.why || null; return r && thing(r.charAt(0).toLowerCase() + r.slice(1)); }; // what the file is mostly about, when it is not about trades
function openInquiry(S, eid) {
  const e = S.ents[eid], ev = (e.susp || []).filter((x) => S.day - x.d < 520 && !x.used).sort((a, b) => b.pts - a.pts), top = ev[0], nw = Math.max(1, netWorth(S, eid));
  const disg = sig(sum(ev, (x) => x.profit), 4), sev = top?.sev || .2; let co = top?.co;
  if (!co) { const h = Object.keys(e.port.eq).filter((k) => S.cos[k]?.status === 'public').sort((a, b) => e.port.eq[b].q * S.cos[b].px - e.port.eq[a].q * S.cos[a].px); co = h[0] || null; }
  const merit = top ? clamp(.16 + .6 * sev + .04 * (ev.length - 1), .15, .92) : clamp(.12 + (e.heat || 0) / 350, .1, .45), pen = sig(Math.max(disg, penalty(nw, e.heat || 0)), 4), hot = (e.heat || 0) > RED; for (const x of ev) x.used = true;
  const s = fileSuit(S, { kind: 'sec', plf: 'SEC', dft: eid, co, amt: disg + pen * 3, merit, days: rint(S, 45, 90), title: `Inquiry into ${e.name}${co ? `: ${S.cos[co].name}` : ''}`, auto: false, stage: 'inquiry', disg, pen, sev, hot, coop: false });
  const amt = money(Math.max(disg, .1)), about = topReason(S, e); s.about = about; news(S, 'sec_probe', { co: co ? S.cos[co].name : 'several companies', who: e.name, amt, why: about }, { cos: co ? [co] : [], imp: eid === 'P' ? 3 : 1, facts: { trades: ev.length > 0, why: !!about } });
  if (eid === 'P') inbox(S, { from: 'The Commission', subj: `Informal inquiry${co ? `: ${S.cos[co].name}` : ''}`, body: `The staff is reviewing ${ev.length ? `${ev.length} trade${ev.length > 1 ? 's' : ''}, with profits of about ${amt}` : about ? `your affairs, beginning with ${about}` : 'your firm\'s trading practices'}, and requests your documents. ${secAdvice(S, s, view(S, s).est)} Saying nothing is also permitted, and is also noted.`,
    acts: [{ label: `Co-operate (${money(coopCost(S))})`, act: { type: 'law.cooperate' }, tone: 'good' }, { label: 'Say nothing', act: { type: 'law.silence', suit: s.id } }], exp: S.day + 20, def: null, pause: true, kind: 'sec', cos: co ? [co] : [], ref: s.id });
  return s;
}
function clearMatter(S, s, cool) {
  const e = S.ents[s.dft]; s.status = 'lose'; s.d1 = S.day; s.award = 0; e.heat = (e.heat || 0) * cool;
  news(S, 'sec_clear', { co: s.co ? S.cos[s.co].name : 'several companies', who: e.name, amt: money(Math.max(s.disg, .1)) }, { cos: s.co ? [s.co] : [], imp: s.dft === 'P' ? 2 : 1, facts: { trades: s.disg > 0 } });
  if (s.dft === 'P') inbox(S, { from: 'Counsel', subj: 'The Commission is closing its file', body: 'No action will be taken. The letter says that this should not be read as a finding of innocence. We have read it as one.', kind: 'sec', pause: false, cos: s.co ? [s.co] : [] });
}
function toCourt(S, s) {
  s.stage = 'court'; s.due = S.day + rint(S, 190, 380); addHeat(S, s.dft, 4, 'a formal complaint');
  news(S, 'sec_charge', { co: s.co ? S.cos[s.co].name : 'several companies', who: S.ents[s.dft].name, amt: money(s.disg), pen: money(s.pen), why: s.about }, { cos: s.co ? [s.co] : [], imp: s.dft === 'P' ? 3 : 2, facts: { trades: s.disg > 0, why: !!s.about } });
}
function secDue(S, s) { // each stage ends on its due day
  const e = S.ents[s.dft], P = s.dft === 'P';
  if (s.stage === 'inquiry') {
    if (!chance(S, clamp(.12 + s.merit * .95 - (s.coop && s.merit < .4 ? .2 : 0), .05, .97))) return clearMatter(S, s, .55);
    s.stage = 'wells'; s.due = S.day + 20; if (!P) return;
    const ask = commissionAsk(S, s); inbox(S, { from: 'The Commission', subj: 'Notice that charges will be recommended', body: `The staff has reached a preliminary view and invites you to change it. ${secAdvice(S, s, view(S, s).est)} You have four weeks. Silence will be taken as an appetite for trial.`,
      acts: [{ label: `Settle for ${money(ask)}`, act: { type: 'law.settle', suit: s.id, amt: ask }, tone: 'good' }, { label: 'Fight it', act: { type: 'law.fight', suit: s.id }, tone: 'bad' }, ...(s.coop ? [] : [{ label: `Co-operate first (${money(coopCost(S))})`, act: { type: 'law.cooperate' } }])], exp: s.due - 1, def: { type: 'law.fight', suit: s.id }, pause: true, kind: 'sec', cos: s.co ? [s.co] : [], ref: s.id });
    return;
  }
  if (s.stage === 'wells') return !P && chance(S, .8) ? sanction(S, s, 'settle', commissionAsk(S, s)) : toCourt(S, s);
  if (!chance(S, s.merit)) return clearMatter(S, s, .4);
  const jail = P && criminal(S, s) && chance(S, .5 + .15 * priors(S, 'P')); sanction(S, s, 'court', sig(s.disg + s.pen * rrange(S, 1.5, 3), 4)); if (!jail) return;
  news(S, 'sec_charge', {}, { hl: `${e.name} sentenced`, body: 'The judge noted the defendant\'s charitable giving, and that most of it post-dated the subpoena. The term is forty-one months. The firm\'s lease runs for longer.', imp: 3, tone: -1, cos: s.co ? [s.co] : [] });
  Career.finish?.(S, 'jailed'); if (!S.over) S.over = { how: 'jailed', d: S.day };
}
function sanction(S, s, how, amt) { // money, a line on the record, and possibly time away from boardrooms
  const e = S.ents[s.dft], bar = barFor(S, s, how), n = priors(S, s.dft); s.status = how === 'court' ? 'win' : 'settle'; s.d1 = S.day; s.award = amt; s.offer = null;
  cash(S, s.dft, -amt, 'other'); realize(S, s.dft, -Math.min(s.disg, amt)); // disgorgement is deductible; penalties are not
  (e.sanc ||= []).push({ d: S.day, how, amt, co: s.co }); e.heat = (e.heat || 0) * (how === 'court' ? .6 : .45);
  if (bar) { e.barred = { d: S.day, until: S.day + bar, why: how === 'court' ? 'a finding of liability' : n >= 1 ? 'a repeated settlement' : 'a settlement with a thick file behind it' }; enforceBar(S, s.dft); }
  if (s.hot) e.order = { d: S.day, until: S.day + ORDER, why: s.about || 'the size of the file' };
  news(S, 'sec_charge', { co: s.co ? S.cos[s.co].name : 'several companies', who: e.name, amt: money(amt) }, { hl: `${e.name} ${how === 'court' ? 'ordered to pay' : 'settles with Commission for'} ${money(amt)}`, body: how === 'court' ? `${s.disg > 0 ? 'The court found the timing of the trades eloquent.' : 'The court read the file from the beginning, and it took a week.'}${bar ? ' The defendant may not sit on a public board for the time being.' : ''}` : `The settlement admits nothing. It is the ${['first', 'second', 'third', 'fourth'][n] || 'latest'} time that nothing has been admitted.`, cos: s.co ? [s.co] : [], imp: s.dft === 'P' ? 3 : 2, tone: -1 });
  if (s.dft === 'P') { dent(S, how === 'court' ? -12 : s.hot ? -8 : -5, how === 'court' ? (s.disg > 0 ? 'Found liable for insider dealing' : 'Found liable by the Commission') : 'Settled with the Commission'); inbox(S, { from: 'Counsel', subj: how === 'court' ? `Judgment for the Commission: ${money(amt)}` : `Settled with the Commission: ${money(amt)}`, body: `${s.disg > 0 ? `${money(Math.min(s.disg, amt))} is disgorgement and the rest is penalty.` : 'All of it is penalty, and none of it is deductible.'}${bar ? ` You are barred from the boards of companies you do not own outright for ${(bar / DAYS_YR).toFixed(bar % DAYS_YR ? 1 : 0)} year${bar === DAYS_YR ? '' : 's'}. Majority ownership still counts; charm no longer does.` : ''}${s.hot ? ' You also consent to an order for three years. While it runs, anything new counts half as much again.' : ''}${n >= 1 ? ' The next one will be read by a different kind of lawyer.' : ''}`, kind: 'sec', pause: true, cos: s.co ? [s.co] : [] }); }
}
function enforceBar(S, eid) { for (const id of S.order) { const co = S.cos[id]; if (co.boardBy === eid && co.status !== 'dead') { co.boardBy = null; refreshControl(S, co); } } }
const coopCost = (S) => sig(clamp(Math.max(0, netWorth(S, 'P')) * .0012, .04, 6), 3);
export function previewCooperate(S) {
  const s = S.suits.find((x) => x.kind === 'sec' && x.dft === 'P' && x.status === 'open' && x.stage !== 'court'), cost = coopCost(S), e = S.ents.P;
  if (s?.coop) return { ok: false, msg: 'You are already co-operating. They have asked you to do it more slowly.', cost };
  if (!s && (e.heat || 0) < 1) return { ok: false, msg: 'There is nothing for a compliance review to find. Counsel offered to look anyway.', cost };
  if (!s && S.day - (e.coopDay ?? -999) < 130) return { ok: false, msg: 'Your compliance review is still warm.', cost };
  if (canPay(S, 'P') < cost) return { ok: false, msg: 'Candour is billed by the hour, and you cannot cover the hours.', cost };
  return { ok: true, matter: s?.id || null, cost, heat: s ? -(e.heat || 0) * .25 : -Math.min(e.heat || 0, 8), msg: s ? `Open the filing cabinets: ${money(cost)} in fees, a somewhat stronger case against you, and any penalty cut by more than half.` : `A voluntary compliance review: ${money(cost)}, and the file at the Commission gets thinner.` };
}
function cooperate(S) {
  const q = previewCooperate(S); if (!q.ok) return q; cash(S, 'P', -q.cost, 'fee'); S.ents.P.coopDay = S.day; addHeat(S, 'P', q.heat, 'co-operation');
  if (!q.matter) return { ok: true, msg: `The review found a number of things and recommended a binder. ${money(q.cost)}.` };
  const s = S.suits.find((x) => x.id === q.matter); s.coop = true; if (s.merit > .3) s.merit = clamp(s.merit + .07, 0, .95); // the innocent lose nothing by it
  return { ok: true, msg: `Documents produced: 41,000 pages, several of them relevant. ${s.stage === 'wells' ? `The staff would now take ${money(commissionAsk(S, s))}.` : 'The staff is grateful, in its way.'}` };
}
function enforcement(S) { // weekly
  for (const id in S.ents) {
    if (!isPerson(S, id)) continue; const e = S.ents[id];
    if (id !== 'P' && chance(S, .018 * (.4 + (e.ruth ?? .5)))) addHeat(S, id, rrange(S, 8, 32), 'a run of good timing'); // rivals have cousins too
    e.heat = Math.max(0, (e.heat || 0) * .982 - .02); // half-life of nine months
    if (e.barred) { if (S.day >= e.barred.until) { e.barred = null; if (id === 'P') inbox(S, { from: 'Counsel', subj: 'Your bar has lapsed', body: 'You may once again sit on boards. The invitations were not found among the post.', kind: 'sec', pause: false }); } else enforceBar(S, id); }
    if (e.order && S.day >= e.order.until) { e.order = null; if (id === 'P') inbox(S, { from: 'Counsel', subj: 'The consent order has expired', body: 'Three years, and nobody had to read it aloud. New attention counts at the ordinary rate again.', kind: 'sec', pause: false }); }
    const last = S.suits.filter((s) => s.kind === 'sec' && s.dft === id); if (last.some((s) => s.status === 'open' || S.day - s.d1 < (e.heat > RED ? 65 : 130))) continue; // the staff rests between files, but not for long when there is another on the whiteboard
    if (chance(S, inquiryRate(e.heat) * (id === 'P' ? lobbyShield(S, 'heat') : 1))) openInquiry(S, id);
  }
}

// ---------- short-swing profits ----------
// Anyone above 10% who buys and sells (or sells and buys) inside six months hands the matched profit
// to the company: lowest purchase against highest sale, intent irrelevant. Who is above 10% follows beneficial
// ownership (Rule 16a-1(a)(1)), so a holder and the companies it controls are counted together; purchases and
// sales are matched account by account. Positions are compared day to day, so worked orders, blocks and exercises are all caught.
const SWING = 130;
function matchSwing(lots, dq, px, day, buying) { // consume opposite lots at the most painful prices first
  let left = Math.abs(dq), gain = 0;
  for (const l of lots.filter((x) => day - x[0] <= SWING && (buying ? x[2] > px : x[2] < px)).sort((a, b) => (buying ? b[2] - a[2] : a[2] - b[2]))) { if (left <= 1e-9) break; const q = Math.min(left, l[1]); gain += q * Math.abs(l[2] - px); l[1] -= q; left -= q; }
  return { gain, left };
}
export function previewSwing(S, eid, coId, q) { // $m the company could reclaim if eid traded q shares now
  const co = coOf(S, coId), b = S.flags.law?.ss?.[eid]?.[coId]; if (!co || !num(q) || !b || co.status !== 'public' || groupStake(S, root(S, eid), co) <= .1) return 0;
  return matchSwing((q > 0 ? b.s : b.b).map((x) => [...x]), q, co.px, S.day, q > 0).gain;
}
function shortSwing(S) { // a book per account: {q, cost, g: the group's share of the company at the last close, b, s: unmatched purchases and sales}
  const all = law(S).ss, who = [...Object.keys(S.ents).filter((k) => isPerson(S, k)), ...groupOf(S, 'P')], was = {}, key = (eid, k) => root(S, eid) + '|' + k;
  for (const eid in all) if (!who.includes(eid)) delete all[eid]; else for (const k in all[eid]) { const b = all[eid][k]; was[key(eid, k)] = Math.max(was[key(eid, k)] || 0, b.g ?? b.q / b.sh); } // the test is who held 10% before the trade
  for (const eid of who) {
    const e = ent(S, eid), joined = S.cos[eid]?.ctrlDay >= S.day - 1;
    for (const k in e.port.eq) { // an account that opens a position while the group is already above 10% has made a purchase
      const co = S.cos[k], p = e.port.eq[k], big = was[key(eid, k)] > .1; if (co?.status !== 'public' || !(p.q > 0) || all[eid]?.[k] || !big && groupStake(S, root(S, eid), co) <= .1) continue;
      const bought = big && !joined && p.day >= S.day - 1; (all[eid] ||= {})[k] = { q: bought ? 0 : p.q, cost: bought ? 0 : p.cost, b: [], s: [] };
    }
    const book = all[eid];
    for (const k in book || {}) {
      const co = S.cos[k], b = book[k], p = e.port.eq[k], q = Math.max(0, p?.q || 0), cost = q ? p.cost : 0; if (!co || co.status !== 'public') { delete book[k]; continue; }
      const dq = q - b.q, dc = cost - b.cost, g = groupStake(S, root(S, eid), co); b.b = b.b.filter((l) => l[1] > 1e-9 && S.day - l[0] <= SWING); b.s = b.s.filter((l) => l[1] > 1e-9 && S.day - l[0] <= SWING);
      if (q && b.q && Math.abs(dq) > 1e-7 && Math.abs(dc) < 1e-6 * Math.abs(b.cost)) { const n = q / b.q; for (const l of [...b.b, ...b.s]) { l[1] *= n; l[2] /= n; } } // a split moves shares but not basis
      else if (Math.abs(dq) > 1e-7 && was[key(eid, k)] > .1) {
        const buy = dq > 0, avg = buy ? dc / dq : co.px, px = avg > co.px * .4 && avg < co.px * 2.5 ? avg : co.px, m = matchSwing(buy ? b.s : b.b, dq, px, S.day, buy);
        if (m.left > 1e-9) (buy ? b.b : b.s).push([S.day, m.left, px]); if (m.gain > .001) disgorge(S, eid, co, m.gain, b.q > co.shares * .1);
      }
      if (g <= .1 && !b.b.length && !b.s.length) delete book[k]; else { b.q = q; b.cost = cost; b.g = g; delete b.sh; }
    }
    if (book && !Object.keys(book).length) delete all[eid];
  }
}
function disgorge(S, eid, co, x, alone = true) {
  pay(S, eid, co.id, x, S.cos[eid] ? 'inv' : 'other', 'other'); co.qx.one += x; if (S.cos[eid]) S.cos[eid].qx.inv -= x; else realize(S, eid, -x);
  const who = eid === 'P' ? 'You' : party(S, eid); if (ours(S, eid)) inbox(S, { from: 'Counsel', subj: `Short-swing profit: ${money(x)} to ${co.name}`, body: `${alone ? `${who} owned more than 10% of ${co.name}, and` : `You and the companies you control owned more than 10% of ${co.name} between you, which is how the rule counts. ${who}`} bought and sold within six months. The profit belongs to the company. Nobody has to prove anything, which is what makes the rule popular with everyone else. ${money(x)} has been paid over.`, kind: 'legal', pause: false, cos: [co.id] });
}

// ---------- lobbying ----------
// Multiplier on bad odds. what: 'anti' (antitrust, to be applied by the deals desk) or 'heat'.
export function lobbyShield(S, what = 'anti') { const L = S.flags.law?.lobby; return L && L.until > S.day ? 1 - (L[what] || 0) : 1; }
export function previewLobby(S, { amt, aim = 'both', as = 'P' } = {}) {
  const e = ent(S, as), scale = 1.5 + .0015 * Math.max(0, netWorth(S, 'P')); if (!e) return { ok: false, msg: 'Nobody by that name.' };
  if (amt == null) amt = sig(scale, 2); if (!num(amt) || amt <= 0) return { ok: false, msg: 'Influence is priced in positive numbers.', suggest: sig(scale, 2) };
  if (amt < .05) return { ok: false, msg: 'That buys a table near the kitchen.', suggest: sig(scale, 2) }; if (!['both', 'anti', 'heat'].includes(aim)) return { ok: false, msg: 'Lobby about what?', suggest: sig(scale, 2) };
  const p = .42 * (1 - Math.exp(-amt / scale)) * (aim === 'both' ? .65 : 1), backfire = clamp(.03 + .02 * amt / scale + (S.ents.P.heat || 0) / 100 * .06, .03, .2), can = canPay(S, as) >= amt;
  return { ok: can, msg: can ? `${money(amt)} on breakfasts and white papers: ${aim !== 'heat' ? `antitrust odds improve by ${pct(p, 0)}` : ''}${aim === 'both' ? ', ' : ''}${aim !== 'anti' ? `new regulatory attention falls by ${pct(p, 0)}` : ''} for a year. ${pct(backfire, 0)} chance somebody writes it up.` : `${as === 'P' ? 'You do' : e.name + ' does'} not have ${money(amt)} to spare.`, amt, anti: aim !== 'heat' ? p : 0, heat: aim !== 'anti' ? p : 0, days: DAYS_YR, backfire, suggest: sig(scale, 2) };
}
function lobby(S, a) {
  const q = previewLobby(S, a); if (!q.ok) return q; const L = law(S); cash(S, a.as, -q.amt, 'fee'); if (S.cos[a.as]) S.cos[a.as].qx.fee += q.amt;
  const was = L.lobby?.until > S.day ? L.lobby : null, mix = (x, y) => 1 - (1 - (x || 0)) * (1 - y * .8); // a second round adds less than the first
  L.lobby = { d: S.day, until: S.day + q.days, spent: (was?.spent || 0) + q.amt, anti: Math.min(.55, was ? mix(was.anti, q.anti) : q.anti), heat: Math.min(.55, was ? mix(was.heat, q.heat) : q.heat) };
  if (!chance(S, q.backfire)) return { ok: true, msg: `${money(q.amt)} spent. Your views are now widely held by people who had none.` };
  L.lobby.anti *= .4; L.lobby.heat *= .4; addHeat(S, 'P', rrange(S, 7, 13), 'a lobbyist\'s diary'); dent(S, -3, 'A lobbyist kept a diary');
  news(S, 'lobby', {}, { hl: `Lobbyist for ${S.ents.P.firm || S.ents.P.name} kept a diary`, body: 'It records eleven breakfasts, the guests at each, and what was hoped for by the coffee. The guests have since remembered other engagements.', imp: 2, tone: -1 });
  return { ok: true, backfired: true, msg: `${money(q.amt)} spent, and the lobbyist kept a diary. It is on page three.` };
}

// ---------- shareholders and their lawyers ----------
function classActions(S) { // the day after a bad report, count who fell furthest
  for (const id of S.order) {
    const co = S.cos[id]; if (co.status !== 'public' || S.day % DAYS_QTR !== (co.rd + 1) % DAYS_QTR) continue;
    const q = co.q[co.q.length - 1], p = co.pd[co.pd.length - 3], cap0 = p * co.shares; if (!q || !p || q.ebitda >= q.est || cap0 < 120) continue;
    const drop = 1 - co.px / p; if (drop < .11 || !chance(S, clamp(drop * 1.5, 0, .6)) || S.suits.some((s) => s.kind === 'class' && s.dft === id && S.day - s.d0 < 260)) continue;
    fileSuit(S, { kind: 'class', plf: 'PUB', dft: id, amt: Math.max(1.5, cap0 * drop * rrange(S, .06, .22)), merit: rrange(S, .15, .42), days: rint(S, 260, 640), title: `In re ${co.name} Securities Litigation` });
  }
}
function watchRefusals(S) { // remember boards that turned the player down, so the suit survives the bid
  const R = law(S).ref; for (const d of S.deals) if (S.cos[d.tgt] && num(d.px) && (d.root || root(S, d.by)) === 'P' && refused(d)) R[d.tgt] = { ...refusal(S, d), base: R[d.tgt]?.base && S.day - R[d.tgt].d < 30 ? R[d.tgt].base : d.p0 || S.cos[d.tgt].px };
  for (const k in R) if (S.day - R[k].d > 260 || S.cos[k]?.status === 'dead') delete R[k];
}

// ---------- clock ----------
function daily(S) {
  for (const s of [...S.suits]) {
    if (s.status !== 'open') continue; const D = S.cos[s.dft], P = S.cos[s.plf];
    const look = LOOKS?.[s.kind], lives = look?.stays && !look.stays(S, s); // some suits have other defendants than the company
    if (D?.status === 'dead' && !lives || P?.status === 'dead') { strikeOut(S, s, 'a party ceased to exist'); continue; }
    if (s.kind !== 'sec' && ours(S, s.dft) && ours(S, s.plf)) { strikeOut(S, s, 'both sides now report to the same person'); continue; }
    if (D?.status === 'ch11' && (!RESOLVERS?.[s.kind] || look?.stays?.(S, s))) { strikeOut(S, s, look ? 'the automatic stay in the company\'s chapter 11 stopped it' : 'stayed by chapter 11 and filed as a claim', true); continue; }
    if ((S.day - s.d0) % MONTH === 0 && S.day > s.d0) for (const seat of ['plf', 'dft']) { const id = s[seat], c = S.cos[id]; if (!isPerson(S, id) && !(c && c.status !== 'ch11')) continue; const b = burn(s); cash(S, id, -b, 'fee'); if (c) c.qx.fee += b; s.spent[seat] += b; }
    if (S.day < s.due) continue;
    if (s.kind === 'sec') secDue(S, s); else close(S, s, chance(S, s.merit) ? 'win' : 'lose');
    if (S.over) return;
  }
  reviewTrades(S); shortSwing(S); classActions(S);
}
function weekly(S) {
  for (const s of [...S.suits]) if (s.status === 'open') bargain(S, s);
  enforcement(S); watchRefusals(S);
  if (S.suits.some((s) => s.d1 != null && S.day - s.d1 > DAYS_YR)) S.suits = S.suits.filter((s) => s.status === 'open' || S.day - s.d1 <= DAYS_YR);
}

onSuit('refused', refusedResolver); onSuit('books', booksResolver);

export default {
  daily, weekly,
  actions: {
    'law.settle': { run: settle }, 'law.fight': { run: fight }, 'law.sue': { run: sue }, 'law.lobby': { run: lobby }, 'law.cooperate': { run: cooperate },
    'law.silence': { run: () => ({ ok: true, msg: 'You have exercised a right. The staff wrote down the time.' }) },
  },
};
