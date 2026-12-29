// What management tells the player about a company he runs, or sits on the board of: free, every day, and before anybody else.
//
//   inside(S, co)      everything it knows, worked out on the spot. Pure. null for a company he is outside of
//   lines(S, I)        the same in at most four sentences; the page, the ticket and the letters all use them
//   known(S, co)       what of it he may not trade on, for legal.js
//   S.flags.inside     { d0, nid, said (the rule has been explained to him), co: { id: { d0 (inside since), as, out (the day he left), mv, rd (what the gap was worth on that day, and until when), told (guidance given),
//                      gap, cov, trial (what has been written about already), val (what a buyer would overpay him while the accounts are false) } } }. Opened on the first day he is inside anything, so a world in
//                      which he never is has nothing in it. Letters take their numbers from this nid and nothing here draws from S.rng: a day is picked by hash.
//   S.flags.evt.rot[co]  false accounts (events.js). told: the day he was; as: what he was then; quiet: the day he chose to say nothing; own: who is putting it right
//
// What another board knows is no business of this file: everything passes role() first. A fraud that has not been found is not shown even to those it is being hidden from.
import { H } from './hooks.js';
import { clamp, hash, sig, money, pct, spct, mult, px as fpx, fmtDate, fmtMY, DAYS_YR, DAYS_QTR } from './util.js';
import { trueEbitda, estEbitda, coRev, belief } from './valuation.js';
import { root, seated, groupStake, groupOf, debtsOf, totalDebt, nameOf } from './ledger.js';
import { liquidity } from './company.js';
import { news, inbox } from './news.js';
import * as Events from './events.js';
import * as Legal from './legal.js';
import * as Deals from './deals.js';

export const MAT = .03;                          // a move of the shares that a reasonable investor would call important
const ALERT = .08, SOON = 15, SHUT = 5;          // worth a letter; how long before results; and the days before them when they may speak for themselves
const FIND = [10, 11], EARLY = 8;                // new auditors take ten to twenty trading days; a trial's result is with management a week or two before its date
export const KEEP = .08;                                // less than this behind a seat and it goes at once, as a board won outright does (ledger.js)
const PROMPT = 10;                               // days within which a confession counts as coming forward
const EV = (S) => S.flags.evt || {}, book = (S) => S.flags.inside?.co || {}, day = (S, d) => fmtDate(S, d).replace(/ \d{4}$/, '');
const coOf = (S, id) => (typeof id === 'string' && Object.hasOwn(S.cos, id) ? S.cos[id] : null);
export const nextReport = (S, co) => S.day + (((co.rd - S.day) % DAYS_QTR + DAYS_QTR) % DAYS_QTR || DAYS_QTR);
export const role = (S, co) => (!co || co.status === 'dead' || co.status === 'ch11' ? null : co.ctrl === 'P' ? 'control' : seated(S, 'P', co) ? 'board' : null); // a company in court answers to the court, which publishes everything
// Nobody outside to deceive: no other shareholder, and no bond in anybody else's hands. A loan is between the company and its banks, who are sent the figures.
export const alone = (S, co) => co.status === 'private' && groupStake(S, 'P', co) > .9999 && !debtsOf(S, co).some((D) => ['NOTE', 'CONV'].includes(D.kind) && D.face > .01 && Object.keys(D.holders).some((k) => k === 'ST' || !(k === 'P' || S.cos[k]?.ctrl === 'P')));

// The share price once the market knows what management knows of the earnings: the same arithmetic, and the same drift, as on results day (closeQuarter).
const after = (co) => ({ ...co, hid: 0, sent: co.sent + drift(co) }), drift = (co) => clamp(co.hid * .25, -.05, .05);
export function resultsMove(S, co) { if (co.status !== 'public') return { px: co.px, move: 0 }; const to = co.px * Events.quotePx(S, after(co)) / Events.quotePx(S, co); return { px: to, move: to / co.px - 1 }; } // what results day would do to a share
const bid = (S, id) => S.deals.find((x) => x.tgt === id && x.announced && x.root !== 'P' && x.kind !== 'proxy');
const arrived = (S, id, t) => S.day >= Math.max(t.d + 1, t.due - EARLY - hash(`${S.seed}|trial|${id}|${t.d}`) % 5);

export function inside(S, id) {
  const co = coOf(S, id), as = role(S, co); if (!as) return null;
  const pub = co.status === 'public', t = trueEbitda(co), m = estEbitda(co), sc = Math.max(Math.abs(m), coRev(co) * .02), b = belief(co), A = co.ac, run = A.ebitda + t * Math.max(0, 13 - A.wk) / 52, k = Math.exp(co.hid), rd = nextReport(S, co), p0 = Events.quotePx(S, co), px1 = (c) => co.px * Events.quotePx(S, c) / p0;
  const I = { co: id, name: co.name, as, pub, alone: alone(S, co), sole: groupStake(S, 'P', co) > .9999, px: co.px, ebitda: t, street: m, gap: (t - m) / sc, segs: co.segs.map((s) => ({ id: s.id, name: s.name, ind: s.ind, rev: s.rev, e: s.rev * s.mgn, street: s.rev * (s.mgn + b) })), told: book(S)[id]?.told >= rd - DAYS_QTR ? book(S)[id].told : null };
  const R0 = resultsMove(S, co), was = co.q[co.q.length - 4]; I.results = { day: rd, days: rd - S.day, run, est: pub ? (run > 0 ? run / k : run / (2 - k)) : null, was: was ? was.ebitda : null, ...R0 };
  const due = debtsOf(S, co).filter((D) => D.face > .01).sort((x, y) => x.mat - y.mat)[0]; I.debt = { due: due ? { id: due.id, name: due.name, face: due.face, mat: due.mat } : null, cash: co.cash, line: liquidity(S, co) - co.cash, cov: test(S, co) };
  const d = S.deals.find((x) => x.tgt === id && x.root !== 'P' && x.kind !== 'proxy' && !x.announced); I.approach = d ? { deal: d.id, by: d.by, name: nameOf(S, d.by), px: Deals.offerVal(S, d) } : null; I.selling = as === 'control' && !!S.flags.ma?.shop?.[id]?.due;
  const x = EV(S).trials?.[id]; if (x) { const got = arrived(S, id, x), p = got ? px1(Events.trialed(co, x)) : null; I.trial = { due: x.due, got, ...(got ? { win: x.win, px: p, move: p / co.px - 1 } : {}) }; }
  const R = EV(S).rot?.[id]; if (R?.told) { const w = Events.restated(S, co, R.x), p = pub ? (bid(S, id) ? co.px * Events.quotePx(S, w.co, undefined, true) / p0 : px1(w.co)) : null; I.books = { d: R.told, quiet: R.quiet ?? null, own: R.own || null, hole: w.hole, overs: w.overs, ebitda: trueEbitda(w.co), px: p, move: pub ? p / co.px - 1 : null }; } // a buyer who has made an offer walks away from it, and his price goes with him
  return I;
}
// The revolver's leverage test as its lenders run it (lmt.js covenants): on what the market believes, and then on what is true, which is what they will have after the results.
function test(S, co) {
  const D = debtsOf(S, co).find((x) => x.kind === 'RCF' && x.docs?.cov?.max); if (!D) return null; const c = D.docs.cov, L = (e) => totalDebt(S, co) / Math.max(1e-6, e * (1 + (D.docs.addb || 0))), lev = L(estEbitda(co)), will = L(trueEbitda(co));
  return { max: c.max, on: !(c.spring && D.face < .35 * D.commit), lev, will, name: D.name, breaks: !(c.spring && D.face < .35 * D.commit) && lev <= c.max && will > c.max && S.day - (c.w ?? -999) >= 200 };
}

// ---------- in words ----------
const goes = (x, p) => `${x > 0 ? 'rise' : 'fall'} about ${pct(Math.abs(x), Math.abs(x) < .095 ? 1 : 0)}, to ${fpx(p)}`, much = (x) => `about ${spct(x, Math.abs(x) < .095 ? 1 : 0)}`, times = (x) => (x > 40 ? 'over 40×' : mult(x));
export const covSay = (c) => `debt at ${times(c.lev)} EBITDA as the loan agreement counts it, against a limit of ${mult(c.max)}`;
const paper = (S, id) => (debtsOf(S, S.cos[id]).some((D) => ['NOTE', 'CONV'].includes(D.kind) && D.face > .01) ? 'its shares and bonds' : 'the shares');
export const others = (I) => (I?.sole ? 'All the shares are yours. Its bonds are not, and whoever holds them gets the reports their indenture promises.' : 'Its other owners may ask for the books, and get what the statute and their agreement with you allow.');
export function lines(S, I) { // [{k, tone, t}], the pressing first
  const o = [], r = I.results, d = I.debt, add = (k, t, tone = '') => o.push({ k, t, tone });
  if (I.books) add('books', `The accounts are false. ${I.books.hole > .05 ? `About ${money(I.books.hole)} of the cash is not there, and` : 'Sales were booked that never happened, and'} it earns nearer ${money(I.books.ebitda)} a year than ${money(I.ebitda)}.${I.pub ? ` Once that is out a share loses about ${pct(-I.books.move, 0)}.` : ''}`, 'down');
  if (I.trial?.got) add('trial', `The drug trial has ${I.trial.win ? 'worked' : 'failed'}.${I.pub ? ` The market hears on ${day(S, I.trial.due)}, and a share should ${goes(I.trial.move, I.trial.px)}.` : ''}`, I.trial.win ? 'up' : 'down');
  if (I.approach) add('approach', `${I.approach.name} has offered to buy the company${I.approach.px > 0 ? `, at ${fpx(I.approach.px)} a share` : ''}. Nobody outside has been told.`);
  if (I.pub) {
    if (!I.books) add('earn', `EBITDA is running at ${money(I.ebitda)} a year${Math.abs(I.gap) < .004 ? `. The market believes ${money(I.street)}, and is right` : `, ${pct(Math.abs(I.gap))} ${I.gap > 0 ? 'more' : 'less'} than the ${money(I.street)} the market believes`}.`, I.gap > .004 ? 'up' : I.gap < -.004 ? 'down' : '');
    if (!I.books) add('results', `Results on ${day(S, r.day)} would show ${money(r.run)} for the quarter against ${money(r.est)} expected. ${Math.abs(r.move) < .01 ? 'That should not move the shares.' : `A share would ${goes(r.move, r.px)}.`}`, r.move >= .01 ? 'up' : r.move <= -.01 ? 'down' : '');
  } else add('earn', `EBITDA is running at ${money(I.ebitda)} a year, and this quarter at ${money(r.run)}${r.was != null ? `, against ${money(r.was)} a year ago` : ''}.`);
  add('debt', `${d.due ? `${money(d.due.face)} falls due next, in ${fmtMY(S, d.due.mat)}.` : 'It owes nothing.'} It has ${money(d.cash)} in cash${d.line > .05 ? ` and ${money(d.line)} undrawn` : ''}${d.cov?.on ? `, with ${covSay(d.cov)}` : ''}.${d.cov?.breaks ? ' The results would break that limit.' : ''}`, d.cov?.breaks || d.cov?.on && d.cov.lev > d.cov.max ? 'down' : '');
  return o;
}
export function short(S, I) { // one line for a list
  if (I.books) return { t: `False accounts, ${I.books.own ? 'about to be published' : I.books.quiet != null ? 'which you are keeping to yourself' : 'and nobody outside knows'}`, tone: 'down' }; if (I.trial?.got) return { t: `The trial has ${I.trial.win ? 'worked' : 'failed'}${I.pub ? `, and nobody outside knows until ${day(S, I.trial.due)}` : ''}`, tone: I.trial.win ? 'up' : 'down' };
  if (I.approach) return { t: `An offer from ${I.approach.name}, not yet announced`, tone: '' }; if (I.debt.cov?.breaks) return { t: `Results on ${day(S, I.results.day)} would break its covenant`, tone: 'down' };
  if (!I.pub) return { t: `Earning ${money(I.ebitda)} a year${I.results.was ? `, the quarter ${spct(I.results.run / Math.abs(I.results.was) - Math.sign(I.results.was), 0)} on last year` : ''}`, tone: '' };
  const g = I.gap, v = I.results.move; return { t: Math.abs(v) < .01 ? `The market has it about right. Results ${day(S, I.results.day)}` : `Earns ${pct(Math.abs(g))} ${g > 0 ? 'more' : 'less'} than the market thinks. Results ${day(S, I.results.day)}: ${much(v)} on a share`, tone: v >= MAT ? 'up' : v <= -MAT ? 'down' : '' };
}

// ---------- what he may not trade on ----------
// How serious a trade would be goes by what he knows, and not by the chair he sits in: k 'control' or 'board' weighs nothing while the results would move the shares by less than MAT. Then the ticket says that the trade is ordinary, and it is. What he learned while he ran a company he goes on
// knowing after he has let it go, until the market has it too. sev: 0 to 1, as in legal.js; till: the day the tape tells.
export function known(S, id) {
  const co = coOf(S, id), I = inside(S, id), x = book(S)[id], R = EV(S).rot?.[id], T = EV(S).trials?.[id], o = []; if (!co || I?.alone) return o;
  if (R?.told) o.push({ k: 'books', sev: .98, txt: 'accounts you know to be false', till: R.due + 1, say: `its accounts are false${I?.books?.move < 0 ? `, and a share loses about ${pct(-I.books.move, 0)} once that is out` : ''}` });
  if (T && (I?.trial?.got || x?.trial === T.due)) o.push({ k: 'trial', sev: .95, txt: 'a trial result nobody has published', till: T.due + 1, say: `the drug trial has ${T.win ? 'worked' : 'failed'}, which is not public until ${day(S, T.due)}` });
  if (I?.approach && I.as === 'board') o.push({ k: 'sale', sev: .9, txt: 'an approach nobody has announced', till: S.day + 40, say: `${I.approach.name} has offered to buy it` });
  if (I) { const v = I.results.move, small = Math.abs(v) < MAT; o.push({ k: I.as, sev: small ? 0 : I.as === 'control' ? .5 : .55, txt: I.as === 'control' ? 'control of the company' : 'a seat on the board', till: I.results.day + 1, say: small || R?.told ? null : `it earns ${pct(Math.abs(I.gap))} ${I.gap > 0 ? 'more' : 'less'} than the market believes, so a share should ${goes(v, I.results.px)}, on ${day(S, I.results.day)}` }); }
  else if (x) { const { mv, rd } = x.out == null ? { mv: resultsMove(S, co).move, rd: nextReport(S, co) } : x; if (S.day < rd && Math.abs(mv) >= MAT) o.push({ k: 'knew', sev: .5, txt: 'what you learned when you were inside', till: rd + 1, say: `when you ${x.as === 'control' ? 'ran it' : 'sat on its board'} its results were going to move a share by ${much(mv)}, and they are not out until ${day(S, rd)}` }); }
  return o;
}
export function wayOut(S, id, I = inside(S, id)) { // what he may do about it. Publishing is only offered where previewTell would allow it
  const it = paper(S, id), stay = `Stay out of ${it} until it is out.`; if (I?.as !== 'control' || !I.pub) return stay; if (I.approach) return I.books && !I.books.own ? `Publish the accounts first, or stay out of ${it} until they are out.` : stay; if (I.books ? !I.books.own : I.trial?.got) return `Publish it first, or stay out of ${it} until it is out.`;
  const d = `the results are out on ${day(S, I.results.day)}`; return I.books ? stay : I.told ? `The company has published once this quarter, so stay out of ${it} until ${d}.` : I.results.days <= SHUT ? `It is too close to the results to publish. Stay out of ${it} until ${d}.` : `Publish it first, or stay out of ${it} until it is out.`;
}
export function warning(S, id) { // for the ticket: {msg, clean}, or null if he is outside. grave: what cannot be read past, in a few words
  const co = coOf(S, id), K = known(S, id), I = inside(S, id); if (!co || !K.length) return null; const L = K.map((k) => k.say).filter(Boolean), sit = I ? (I.as === 'control' ? `You run ${co.name}. ` : `You sit on the board of ${co.name}. `) : '';
  if (I && S.flags.ma?.shop?.[id]?.due && I.as === 'control') L.unshift('it is quietly up for sale'); if (I?.approach && I.as === 'control') L.unshift(`${I.approach.name} has offered to buy it`);
  if (!L.length && I && !I.pub) return { clean: true, msg: `${sit}It has no market price for you to be ahead of. But you know more about it than the other side does, and if he asks you have to answer truly.` };
  if (!L.length) return { clean: true, msg: `${sit}${I.told ? `You told the market on ${day(S, I.told)} what management knows, and` : 'Today'} there is nothing important in it that the market does not have. An ordinary trade is ordinary.` };
  return { clean: false, msg: `${sit}You know, and ${co.status === 'public' ? 'the market' : 'the other side'} does not, that ${L.join('; and that ')}. ${wayOut(S, id, I)}`, grave: K.some((k) => k.k === 'books') ? 'You know that its accounts are false.' : K.some((k) => k.k === 'trial') ? 'You know how its drug trial ended.' : I?.approach ? 'You know of an offer nobody has announced.' : null };
}
export const duty = 'The reports you file tell the world about you and about the company. What management tells you is what you get for being on the inside, and the price of it is that you may not trade on it before the world has it.';
export const quietly = 'A company taken private files no reports for its shares: there is nobody outside to report to, and nobody to deceive.';

// ---------- telling the market ----------
const no = (msg, x) => ({ ok: false, msg, ...x });
export function previewTell(S, { co: id, what = 'guide' } = {}) {
  const co = coOf(S, id), I = inside(S, id); if (!co || co.status === 'dead') return no('No such company, or no longer.'); if (!I) return no(co.status === 'ch11' ? 'Everything worth knowing about it has been filed with the court.' : `You do not speak for ${co.name}.`); if (I.as !== 'control') return no('One director does not speak for the company. The board does.');
  if (!I.pub) return no(`${co.name} has no market to tell. ${I.alone ? 'You own all of it.' : others(I)}`, { I }); if (I.books) return no('The accounts are false, and nothing true can be published on top of them. The accounts come first.', { I, books: true });
  const mine = groupStake(S, 'P', co) * co.shares, bill = (p) => ({ I, what, px0: co.px, px1: p, move: p / co.px - 1, yours: mine * (p - co.px), pend: Legal.pendingOn(S, id, what === 'trial' ? 'trial' : 'earn') });
  if (what === 'trial') { if (!I.trial?.got) return no(I.trial ? `The envelope has not come yet. The date is ${day(S, I.trial.due)}.` : 'No trial is waiting for its result.', { I }); return { ok: true, ...bill(I.trial.px), msg: `The trial ${I.trial.win ? 'worked' : 'failed'}, and the market hears today instead of on ${day(S, I.trial.due)}.` }; }
  if (what !== 'guide') return no('Say what is to be published.'); const v = I.results, b = bill(v.px);
  if (I.told) return no(`The market was told on ${day(S, I.told)}. Once a quarter is guidance; twice is a conversation. The results are out on ${day(S, v.day)}.`, b); if (v.days <= SHUT) return no(`Results are out in ${v.days} trading day${v.days === 1 ? '' : 's'}, and will say it better.`, b);
  if (Math.abs(v.move) < .005 && Math.abs(I.gap) < .005 || money(I.ebitda) === money(I.street)) return no('The market has it right. There is nothing to announce, and announcing that would worry people.', b);
  return { ok: true, ...b, next: v.day + 1, msg: `${co.name} says that it earns ${money(I.ebitda)} a year where the market had ${money(I.street)}. A share goes to about ${fpx(v.px)}, ${spct(v.move)}.` };
}
function tell(S, { co: id, what = 'guide' }) {
  const q = previewTell(S, { co: id, what }); if (!q.ok) return no(q.msg); const co = S.cos[id], M = open(S), p0 = co.px, I = q.I;
  if (what === 'trial') { const t = S.flags.evt.trials[id]; delete S.flags.evt.trials[id]; Events.companyEvent(S, co, t.win ? 'trial_win' : 'trial_fail', t.sev); return { ok: true, move: co.px / p0 - 1, msg: `Published. ${co.name} goes from ${fpx(p0)} to ${fpx(co.px)}, and you know what everybody knows.` }; }
  co.sent += drift(co); co.hid = 0; Events.reprice(S, [id]); (M.co[id] ||= { d0: S.day, as: 'control' }).told = S.day; const up = I.gap >= 0, mv = co.px / p0 - 1;
  news(S, up ? 'guidance_up' : 'guidance_down', {}, { hl: `${co.name} ${up ? 'raises' : 'cuts'} its outlook`, body: `The company told the market that it is earning ${money(I.ebitda)} a year before interest, tax and wear, against the ${money(I.street)} that had been assumed. The shares ${Math.abs(mv) < .005 ? 'hardly moved' : `${mv > 0 ? 'rose' : 'fell'} ${pct(Math.abs(mv))}`}. It gave no reason for saying so today, and none is required.`, cos: [id], imp: 2 });
  Legal.newsBreak(S, id, 'earn'); return { ok: true, move: mv, msg: `Published. ${co.name} goes from ${fpx(p0)} to ${fpx(co.px)}. What you knew, they know, and an ordinary trade is ordinary again.` };
}

// ---------- false accounts ----------
// How the suits go by who said it first. amt and merit multiply what companyEvent draws; heat is the Commission's interest in him; him: he is sued in his own name.
const LATE = 'accounts he knew to be false';
export function blame(S, id, R) {
  if (R?.own) return S.day - R.told <= PROMPT || R.own === 'board' ? { amt: .5, merit: .6, heat: 0 } : { amt: .8, merit: .85, heat: 6, why: LATE };
  return R?.quiet != null ? (R.as === 'control' ? { amt: 1.6, merit: 1.25, heat: 24, him: .35, why: LATE } : { amt: 1.15, merit: 1.05, heat: 10, why: LATE }) : { amt: 1, merit: 1, heat: 0 };
}
export const holds = (S, co) => !!role(S, co) && (!EV(S).rot?.[co.id]?.told || co.status !== 'public'); // it does not come out before the new man's auditors have had their look, nor with a headline once nobody holds shares in it (daily puts it right)
// Whoever sells paper, or a part of the company, or winds it up has to say that the accounts are true, and somebody has to sign that. A reason to refuse, or null.
export const unsigned = (S, co) => (co?.ctrl === 'P' && EV(S).rot?.[co.id]?.told ? `The accounts of ${co.name} are false, and you know it. To borrow, issue shares, sell or spin off a division, or wind it up, somebody has to sign that they are true. The accounts come first.` : null);
export function selling(S, co) { // for whoever is asked whether to sell the company: what he has not told the buyer. Or null
  const R = EV(S).rot?.[co?.id]; if (co?.ctrl !== 'P' || !R?.told || R.own) return null; const I = inside(S, co.id), v = I?.books?.move < 0 ? -I.books.move * groupStake(S, 'P', co) * co.shares * co.px : 0;
  return `You would be selling accounts you know to be false. If they come out first the buyer walks away. If they come out afterwards he sues you for what he overpaid, and for what it cost him${v > 1 ? `: about ${money(sig(v * SOLD, 2))} at today’s price` : ''}.`;
}
export function previewBooks(S, { co: id, how } = {}) {
  const co = coOf(S, id), R = EV(S).rot?.[id], I = inside(S, id); if (!co || !R?.told) return no('Nobody has told you that anything is wrong there.'); if (!I?.books) return no('You are no longer inside. It is for others to say.');
  if (I.books.own) return no('It is on its way out already.'); if (how === 'tell' && I.as !== 'control') return no('One director cannot publish for the company. Press the board.'); if (['press', 'resign'].includes(how) && I.as !== 'board') return no('You run it. There is nobody to press.'); if (!['tell', 'quiet', 'press', 'resign'].includes(how)) return no('Say it or do not.');
  if (how === 'quiet' && R.quiet != null) return no('You have already said nothing. Saying it again does not put off the day.');
  if (!I.pub) return no('Nobody outside holds shares in it, so there is no market to tell. The books are being put right.');
  const cap = co.px * co.shares, off = bid(S, id) ? ' The buyer walks away from his offer.' : '', suit = (k) => { const b = blame(S, id, k); return { amt: sig(Math.max(2, cap * Math.max(0, -I.books.move) * .21) * b.amt, 3), est: Math.min(.95, .72 * b.merit), heat: b.heat ? sig(Legal.heatOf(S, 'P', b.heat), 2) : 0, him: !!b.him }; }, b = I.books;
  const out = { ok: true, I, how, px0: co.px, px1: b.px, move: b.move, yours: groupStake(S, 'P', co) * co.shares * (b.px - co.px), hole: b.hole, ebitda0: I.ebitda, ebitda1: b.ebitda, now: suit({ ...R, own: I.as === 'control' ? 'tell' : 'board' }), later: suit({ ...R, own: null, quiet: how === 'resign' ? R.quiet : S.day }), prompt: S.day - R.told <= PROMPT };
  return { ...out, msg: how === 'tell' ? `A share falls to about ${fpx(b.px)} today. Shareholders sue for about ${money(out.now.amt)}, ${out.prompt ? 'and less than they would have: it was done before you came, and you said so' : 'and will ask why it took you so long'}.${off}` : how === 'quiet' ? `It comes out in two to eight months anyway, because auditors who are not heeded have to go to the Commission. The shares fall as far, the suits are for about ${money(out.later.amt)}${out.later.him ? ', another names you,' : ''} and the Commission will want to know since when you knew. Until then every trade of yours in its shares or its bonds counts as the worst kind, and you cannot have it borrow, issue shares, sell or spin off a division, or wind up.${off && ' When it does, the buyer walks away from his offer.'}` : how === 'press' ? 'The board publishes within a week, because the minutes now say that you asked it to.' : 'You leave the board and say nothing. It comes out in its own time. You still know, so stay out of ' + paper(S, id) + ' until it does.' };
}
const settled = (S, id, result) => { for (const m of S.inbox) if (!m.done && m.kind === 'inside' && m.acts?.some((x) => x.act?.type === 'in.books' && x.act.co === id)) Object.assign(m, { done: true, read: true, result }); };
function books(S, { co: id, how }) {
  const q = previewBooks(S, { co: id, how }); if (!q.ok) return no(q.msg); const co = S.cos[id], R = S.flags.evt.rot[id], p0 = co.px;
  settled(S, id, 'You have decided.');
  if (how === 'tell') { R.own = 'tell'; Events.companyEvent(S, co, 'fraud'); return { ok: true, move: co.px / p0 - 1, msg: `Published. ${co.name} goes from ${fpx(p0)} to ${fpx(co.px)}. The first question was who, and the second was since when. You had an answer to both.` }; }
  if (how === 'press') { R.own = 'board'; R.due = S.day + 5; return { ok: true, msg: `The board of ${co.name} has been asked in writing, and will publish within the week. Until then you know and the market does not.` }; }
  if (how === 'resign') { leave(S, id); R.due = Math.max(R.due, S.day + 10); return { ok: true, msg: `You have left the board of ${co.name}, for reasons you did not give. You still know them. Stay out of ${paper(S, id)} until they are public.` }; }
  R.quiet = S.day; R.due = S.day + 40 + hash(`${S.seed}|quiet|${id}|${R.told}`) % 120; return { ok: true, msg: `Nobody has been told. The next report of ${co.name} will have to repeat figures you know to be false, and somebody will have to sign it.` };
}
// A company swallowed whole takes its false accounts with it. Into one of his own, and they are now a part of that one's, to be found there or as well known as they were. To somebody else, by a man who had been told and said nothing, and the buyer sues him for the difference.
H.onAbsorb = (S, A, B) => {
  const E = S.flags.evt, R = E?.rot?.[B.id]; if (!R) return; const x = S.flags.inside?.co?.[B.id];
  if (root(S, A.id) === 'P') { const Q = E.rot[A.id], x = sig((R.x * coRev(B) + (Q?.x || 0) * coRev(A)) / Math.max(coRev(A) + coRev(B), 1e-6), 3); // two lies make one, and it is as well known as the better known of them
    E.rot[A.id] = Q && (Q.told || !R.told) ? { ...Q, x } : { ...R, x, at: S.day, from: B.name, ...(R.told ? { as: 'control', quiet: R.own ? null : R.quiet ?? S.day } : {}), due: Math.max(R.due, S.day + 5) }; delete E.rot[B.id]; return; }
  if (R.told && R.as === 'control' && !R.own) { delete E.rot[B.id]; buyerSues(S, A.id, A.id, B.name, x?.val); }
};
const SOLD = 1.6; // the same multiple as for shareholders who were kept in the dark (blame)
function buyerSues(S, by, co, what, val) { Legal.addHeat(S, 'P', 24, LATE); if (val > .5) Legal.fileSuit(S, { kind: 'claim', plf: by, dft: 'P', co, amt: val * SOLD, merit: .82, days: 240, title: `${nameOf(S, by)} v. ${S.ents.P.name || 'the seller'}, over ${what}` }); } // the buyer's own auditors, and what he overpaid
const leave = (S, id) => { if (S.flags.ma?.seats) delete S.flags.ma.seats[id]; };
export const seatGoes = (S, id, a, b) => (a >= KEEP && b < KEEP && inside(S, id)?.as === 'board' ? `Your seat on the board needs ${pct(KEEP, 0)} of the shares behind it. Below that it goes the next day, and the papers with it.` : null); // for a ticket that takes the group from a to b
export function previewResign(S, { co: id } = {}) { const co = coOf(S, id), I = inside(S, id); return I?.as !== 'board' ? no('You have no seat there to give up.') : { ok: true, I, msg: `You leave the board of ${co.name}. No more papers, and the next contest starts from nothing. What you know now you go on knowing until it is published.` }; }
function resign(S, a) { const q = previewResign(S, a); if (!q.ok) return no(q.msg); leave(S, a.co); return { ok: true, msg: `You have left the board of ${S.cos[a.co].name}. They have asked for the folder back.` }; }

// ---------- the post ----------
const open = (S) => (S.flags.inside ||= { d0: S.day, nid: 9e6, co: {} });
const post = (S, m) => { const M = open(S), n = S.nid; S.nid = M.nid; try { return inbox(S, { kind: 'inside', pause: false, ...m }); } finally { M.nid = S.nid; S.nid = n; } };
const page = (id, tab) => ({ label: 'See what they sent', act: { type: 'ui.go', to: ['company', id, ...(tab ? [tab] : [])] } }), cfo = (co) => `Finance director, ${co.name}`, list = (L) => (L.length < 2 ? L.join('') : `${L.slice(0, -1).join(', ')} and ${L.at(-1)}`);
const wrote = (L) => (L.length === 1 ? cfo(L[0]) : 'Your finance directors');
const RULE = ' You may have the company publish it, once a quarter and not in the last week before results. Then everybody knows, and you may trade, subject to the six-month rule on round trips.', SEAT = `The seat is yours while your group holds ${pct(KEEP, 0)} of the shares.`;
const heed = (S, may) => { const M = open(S), t = M.said ? `None of it may be traded on before the market has it.${may ? ' You may have the company publish it.' : ''}` : `${duty}${may ? RULE : ''}`; M.said = 1; return t; }; // the whole of it once in a career
const rank = (I) => (I.books ? 9 : 0) + (I.trial?.got ? 5 : 0) + (I.approach ? 5 : 0) + (I.debt.cov?.breaks ? 3 : 0) + (I.pub ? .1 : 0) + Math.abs(I.results.move) * 10;
export const pressing = (L) => L.sort((a, b) => rank(b) - rank(a)); // what matters first
function welcome(S, ids) { // the first pack: one letter, however many companies there are
  const M = open(S), L = pressing(ids.map((id) => inside(S, id))), c = S.cos[ids[0]], pub = L.some((I) => I.pub); for (const I of L) { if (I.trial?.got) M.co[I.co].trial = I.trial.due; if (I.pub && I.results.days <= SOON + 10 && Math.abs(I.results.move) >= ALERT) M.co[I.co].gap = I.results.day; } // said in this letter already
  if (L.length > 1) { const say = L.slice(0, 12).map((I) => `${I.name}${I.as === 'board' ? ' (a seat on its board)' : ''}: ${short(S, I).t}.`); return post(S, { from: L.some((I) => I.as === 'control') ? 'Your finance directors' : 'The secretaries of your boards', cos: ids, subj: `What management knows, at ${L.length} companies`, body: `You are inside ${L.length} companies, so you see what their management sees, before ${pub ? 'the market does' : 'anybody else does'} and for nothing. It is on each company’s page from now on, and in one line each under Empire.\n\n${say.join('\n')}${L.length > 12 ? '\nThe others are on their pages.' : ''}\n\n${L.some((I) => I.as === 'board') ? `A seat on a board is yours while your group holds ${pct(KEEP, 0)} of the shares. ` : ''}${pub ? heed(S, L.some((I) => I.pub && I.as === 'control')).replace('You may have the company publish it', 'Where you run the company, you may have it publish what it knows') : quietly}`, acts: [{ label: 'See them all', act: { type: 'ui.go', to: ['empire'] } }] }); }
  const I = L[0], run = I.as === 'control'; return post(S, { from: run ? cfo(c) : `The secretary of the board, ${c.name}`, cos: ids, subj: run ? `${c.name}: your first pack` : `${c.name}: your first board papers`, body: `${run ? `You run ${c.name}, so you see what its management sees` : `You have a seat on the board of ${c.name}, so you get the papers the other directors get`}, free and kept up to date on its page.${run ? '' : ` ${SEAT}`}\n\n${lines(S, I).filter((x) => x.k !== 'approach').map((x) => x.t).join('\n')}\n\n${I.alone ? quietly : I.pub ? heed(S, run) : `Its shares have no market price to be ahead of. ${others(I)}`}`, acts: [page(c.id)] });
}
function found(S, id) { const co = S.cos[id], R = S.flags.evt.rot[id]; R.told = S.day; R.as = role(S, co); if (co.status !== 'public') return putRight(S, id); R.due = Math.max(R.due, S.day + PROMPT + 5); return ask(S, id, S.day + PROMPT); }
const facts = (S, I) => { const b = I.books, c = b.hole > .05; return `${c ? `About ${money(b.hole)} of the cash is not there, ${money(b.overs)} of sales were made up, and costs were left out.` : `About ${money(b.overs)} of sales were made up, and costs were left out.`} ${I.name} earns nearer ${money(b.ebitda)} a year than the ${money(I.ebitda)} everybody has been shown, you included.`; };
function putRight(S, id) { // nobody outside holds a share in it, so there is no market to tell
  const co = S.cos[id], R = S.flags.evt.rot[id], now = R.told === S.day, I = inside(S, id), said = facts(S, I); settled(S, id, 'It is private now, and the books have been put right.'); Events.ownUp(S, id);
  return post(S, { from: cfo(co), cos: [id], pause: now, subj: now ? `${co.name}: the accounts were false` : `${co.name}: the books have been put right`, body: `${now ? said : `Its shares are off the market, so the figures you were told were false have been corrected in the books. ${said}`} ${now ? `It was done ${R.from ? `at ${R.from}, before you bought it` : 'before you came'}.\n\nThe books have been put right as of today. ` : ''}${I.alone ? 'Nobody outside owns any of it, so there is nobody to tell, and nobody to blame you. It is still your money.' : `${I.sole ? 'The bondholders' : 'The other owners'} and the lenders have been told, which the documents require.`}`, acts: [page(id)] });
}
function ask(S, id, exp) { // the letter that stops the clock
  const co = S.cos[id], R = S.flags.evt.rot[id], I = inside(S, id), b = I.books, run = R.as === 'control', late = R.told !== S.day;
  const q = previewBooks(S, { co: id, how: run ? 'tell' : 'press' }), acts = run ? [{ label: 'Tell the market today', act: { type: 'in.books', co: id, how: 'tell' }, tone: 'good' }, { label: 'Say nothing', act: { type: 'in.books', co: id, how: 'quiet' }, tone: 'bad' }] : [{ label: 'Press the board to publish', act: { type: 'in.books', co: id, how: 'press' }, tone: 'good' }, { label: 'Resign and say nothing', act: { type: 'in.books', co: id, how: 'resign' } }];
  return post(S, { from: run ? cfo(co) : `The auditors of ${co.name}`, cos: [id], pause: true, subj: `${co.name}: the accounts are false`, body: `${late && run ? 'You knew this as a director. Now you run it, and it is for you to say.' : run ? R.from ? `The auditors and I have been through everything that came with ${R.from}.` : 'The auditors and I have been through everything since you came.' : 'We are telling the board first, as we have to.'} ${facts(S, I)} ${run ? R.from ? 'It was done there before you bought it, and' : 'It was done before you came, and' : 'As far as we can tell'} nobody outside knows.\n\nOnce it is out a share is worth about ${fpx(b.px)} instead of ${fpx(co.px)}. ${run ? `Say it now and it is the old management’s doing, and shareholders sue for about ${money(q.now.amt)}. Say nothing and the next report repeats figures you know to be false. That one would be yours.` : 'The company has to publish it. A director who knows and does nothing is asked about it later, under oath.'} Until it is out, stay out of ${paper(S, id)}.\n\nIf we have no answer by ${day(S, exp)}, that counts as saying nothing.`, acts, exp, def: { type: 'in.books', co: id, how: 'quiet' } });
}
function remind(S, id, m) { // the day before silence is taken for an answer, the clock stops once more
  const co = S.cos[id], run = S.flags.evt.rot[id].as === 'control'; Object.assign(m, { done: true, read: true, result: 'Asked again, on the last day.' });
  post(S, { from: m.from, cos: [id], pause: true, subj: `${co.name}: the false accounts, and today is the last day`, body: `We have had no answer. ${run ? 'Until tonight you can still tell the market, and it is the old management’s doing. From tomorrow you will have known and said nothing, and when it comes out the suits will be larger and one of them will have your name on it.' : 'From tomorrow the minutes will show that you were told and said nothing.'}`, acts: m.acts, exp: S.day, def: m.def });
}
const asked = (S, id) => S.inbox.find((m) => !m.done && m.kind === 'inside' && m.def?.type === 'in.books' && m.def.co === id);
function left(S, id, x) { // the day after he let go of it: what he knew that day he goes on knowing
  const co = S.cos[id], R = EV(S).rot?.[id]; x.out = S.day; if (!co || co.status === 'dead' || co.status === 'ch11') return; Object.assign(x, { mv: sig(resultsMove(S, co).move, 4), rd: nextReport(S, co) });
  if (!R?.told || R.own || R.as !== 'control') return; if (R.quiet == null) { R.quiet = S.day; settled(S, id, 'You have let the company go, and said nothing.'); } // an answer of a kind
  if (co.status === 'private' && co.ctrl && co.ctrl !== 'P') { Events.ownUp(S, id); buyerSues(S, co.ctrl, id, co.name, x.val); } // bought whole by a stranger, who has his own auditors
}
function daily(S) {
  if (S.flags.prologue || S.over) return; const seats = S.flags.ma?.seats || {}, E = EV(S), off = Object.keys(seats).filter((id) => seated(S, 'P', S.cos[id]) && groupStake(S, 'P', S.cos[id]) < KEEP); for (const id of off) leave(S, id); // nobody puts up a director again for somebody who has sold his shares
  const L = [...new Set([...groupOf(S, 'P'), ...Object.keys(seats)])].filter((id) => role(S, S.cos[id])); if (!S.flags.inside && !L.length && !off.length) return;
  const M = open(S), fresh = [], made = [];
  for (const id of off) if (M.co[id]?.out == null) post(S, { from: `The secretary of the board, ${S.cos[id].name}`, cos: [id], subj: `${S.cos[id].name}: your seat on the board`, body: `A seat on the board needs ${pct(KEEP, 0)} of the shares behind it, and your group holds ${pct(groupStake(S, 'P', S.cos[id]), 1)}. The board has not put your director up again.${M.co[id] ? ' The papers stop today. What you have read you go on knowing until it is published.' : ''}`, acts: [{ label: 'Look at the company', act: { type: 'ui.go', to: ['company', id] } }] });
  for (const id in M.co) { const x = M.co[id]; if (L.includes(id)) continue; if (x.out == null) left(S, id, x); if (S.day - x.out > DAYS_YR || !S.cos[id] || S.cos[id].status === 'dead') delete M.co[id]; }
  for (const id of L) {
    const co = S.cos[id], as = role(S, co), x = M.co[id], own = co.born > 0 && as === 'control' && co.ctrlDay - co.born <= 1; if (!x || x.as === 'board' && as === 'control') (own ? made : fresh).push(id); // what he founded himself has no first pack: he wrote it
    const y = (M.co[id] ||= { d0: S.day }), R = E.rot?.[id]; y.as = as; delete y.out; delete y.mv; delete y.rd; if (!R?.told) continue; // the rest is for false accounts he has been told of
    if (co.status !== 'public') { putRight(S, id); continue; }
    if (R.as === 'board' && as === 'control') { R.as = 'control'; if (!R.own) { R.quiet = null; R.due = Math.max(R.due, S.day + PROMPT + 5); settled(S, id, 'You run it now.'); ask(S, id, S.day + PROMPT); } }
    const I = inside(S, id), m = asked(S, id); if (I.books?.move < 0) y.val = sig(-I.books.move * groupStake(S, 'P', co) * co.shares * co.px, 4); if (m && m.exp === S.day && m.d < S.day) remind(S, id, m); // val: what a buyer would have overpaid him, at the price of the day
  }
  if (fresh.length) welcome(S, S.day === M.d0 ? [...fresh, ...made] : fresh); if (S.day === M.d0) return; // whoever comes to this with ten companies gets that one letter today
  for (const id of L) { const R = E.rot?.[id], x = M.co[id]; if (R && !R.told && S.day >= Math.max(x.d0, R.at ?? (R.d > x.d0 ? R.d + 30 : 0)) + FIND[0] + hash(`${S.seed}|books|${id}|${R.d}`) % FIND[1]) found(S, id); }
  for (const id of L) { const T = E.trials?.[id], x = M.co[id], I = T && x.trial !== T.due && inside(S, id); if (!I || !I.trial?.got || S.day >= T.due) continue; x.trial = T.due; const co = S.cos[id], run = I.as === 'control' && I.pub, it = paper(S, id); post(S, { from: `The head of research, ${co.name}`, cos: [id], subj: `${co.name}: the envelope`, body: `The trial has ${T.win ? 'worked' : 'failed'}. ${I.pub ? `The market is to hear on ${day(S, T.due)}, and we expect a share to ${goes(I.trial.move, I.trial.px)} when it does.\n\n${run ? `You may publish it today, or leave it for the date. Either way, trade in ${it} after it is out and not before.` : `It is for the company to publish. Stay out of ${it} until it has.`}` : 'Nobody outside is waiting for it.'}`, acts: run ? [{ label: 'Publish it today', act: { type: 'in.tell', co: id, what: 'trial' }, tone: 'good' }] : [page(id)], ...(run ? { exp: T.due - 1 } : {}) }); }
  if (S.day % 5) return; // once a week, and the whole pack is made up only for the companies that have something to say
  const gap = L.filter((id) => { const co = S.cos[id], n = nextReport(S, co) - S.day; return co.status === 'public' && !E.rot?.[id]?.told && n <= SOON && n > SHUT + 1 && M.co[id].gap !== S.day + n && Math.abs(resultsMove(S, co).move) >= ALERT; }).map((id) => inside(S, id));
  if (gap.length) { for (const I of gap) M.co[I.co].gap = I.results.day; const one = gap.length === 1 ? gap[0] : null, run = one && previewTell(S, { co: one.co }).ok; post(S, { from: wrote(gap.map((I) => S.cos[I.co])), cos: gap.map((I) => I.co), subj: one ? `${one.name}: the results will be a surprise` : `Results that will be a surprise, at ${gap.length} companies`, body: `${gap.map((I) => `${one ? '' : `${I.name}. `}${lines(S, I).find((x) => x.k === 'results').t}`).join('\n')}\n\n${run ? `You may have the company say so now, and trade afterwards like anybody else. Otherwise leave ${paper(S, one.co)} alone until the results are out.` : one ? wayOut(S, one.co, one) : 'Leave the shares alone until the results are out, or have the companies you run say so first.'}`, acts: run ? [{ label: 'Tell the market now', act: { type: 'in.tell', co: one.co }, tone: 'good' }] : [one ? page(one.co) : { label: 'See them all', act: { type: 'ui.go', to: ['empire'] } }], ...(run ? { exp: one.results.day - SHUT - 1 } : {}) }); }
  const cov = L.filter((id) => S.day - (M.co[id].cov ?? -999) > 2 * DAYS_QTR && test(S, S.cos[id])?.breaks).map((id) => inside(S, id)); if (cov.length) { for (const I of cov) M.co[I.co].cov = S.day; const one = cov.length === 1 ? cov[0] : null; post(S, { from: wrote(cov.map((I) => S.cos[I.co])), cos: cov.map((I) => I.co), subj: one ? `${one.name} is about to break its covenant` : `${cov.length} companies are about to break their covenants`, body: `${cov.map((I) => `${I.name}: the banks allow debt of ${mult(I.debt.cov.max)} EBITDA. On the figures they have, it stands at ${times(I.debt.cov.lev)}. On ours, which they get with the results${I.pub ? ` on ${day(S, I.results.day)}` : ''}, it is ${times(I.debt.cov.will)}.`).join('\n')}\n\nThey test it at each quarter end. Paying some of it down first costs less than asking them afterwards. They charge for forgiveness, and take back some of what the documents allow.`, acts: one ? [one.as === 'control' ? { label: 'Look at its loans', act: { type: 'ui.go', to: ['empire', one.co, 'money'] } } : page(one.co)] : [{ label: 'See them all', act: { type: 'ui.go', to: ['empire'] } }] }); }
}
export default { daily, actions: { 'in.tell': { run: tell }, 'in.books': { run: books }, 'in.resign': { run: resign } } };
