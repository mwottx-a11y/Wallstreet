// Lessons 5 to 11: debt. The shape and the rules are in docs/LEARN.md; lesson 5 is the pattern.
import * as pick from './pick.js';
import { sums, split, openCo } from './parts.js';
import { h, term, G } from '../ui/kit.js';
import { line, bars, capStack } from '../ui/charts.js';
import { annuity, durAt, yld, rankName } from '../engine/valuation.js';
import { facts, pd1, capTable } from '../analytics/dealmath.js';
import { caseView } from '../engine/ch11.js';
import { afterTax, bondName, isState } from '../engine/muni.js';
import { ISSUER } from '../data/munis.js';
import { PTAX } from '../engine/market.js';
import { money, cents, pct, num, mult, fmtDate, sum, clamp, sig, DAYS_YR } from '../engine/util.js';

export const bondPx = (cpn, y, T) => cpn * annuity(y, T) + Math.exp(-y * T); // the game's own arithmetic: interest every day, a dollar at the end
const fall = (x, T, dy = .01) => bondPx(x.cpn, x.y + dy, T) / bondPx(x.cpn, x.y, T) - 1, on1m = (x, T) => Math.abs(bondPx(x.cpn, x.y + .01, T) - bondPx(x.cpn, x.y, T));
const to = (v, k) => Math.round(v * k) / k, c0 = (v) => num(v * 100, 0), list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} and ${a.at(-1)}` : a[0] || ''), low1 = (t) => t[0].toLowerCase() + t.slice(1);
// A listed company whose debt will do for an example: one that owes the player money, then one he owns a share of, then any
function owing(S, test) { const L = Object.keys(S.ents.P.port.debt).map((i) => S.debts[i]).filter(Boolean); for (const d of L) { const c = S.cos[d.co]; if (pick.open(S, c) && test(c, facts(S, c))) return { c, f: facts(S, c), mine: true }; } return pick.stock(S, test); }

// The first example that one of these tests lets through, stricter tests first, but something of the player’s own before anything stricter
function best(look, tests) { let r = null; for (const t of tests) { const x = look(t); if (x?.mine) return x; r ||= x; } return r; }

// ---------- lesson 8: a business bought partly with other people's money ----------
const GOOD = 1.75, BAD = .25, YEARS = [['Good year', GOOD], ['Usual year', 1], ['Bad year', BAD]], back = (x, share, k) => (x.ebit * k - share * x.ev * x.rate) / (x.ev * (1 - share)); // what the owner's own money earns in a year, before tax

// ---------- lesson 9: who gets what, at every price ----------
const POINTS = 57, short = (x, i) => { const r = x.grid[i].rec; let k = r.findIndex((v) => v < .995 && v > .02); if (k < 0) k = r.findIndex((v) => v < .995); return k; }, nth = (x, v) => clamp(Math.round(v / x.step), 0, x.grid.length - 1);
function queue(S, c) { // the credit page's own table, with lenders of one rank taken together: they are paid alike
  const K = capTable(S, c.id, { points: POINTS }); if (!K.ok || K.curve.series.length < 2) return null; const X = K.curve.x, by = new Map(); for (const s of K.curve.series) { const f = S.debts[s.id].face, g = by.get(s.rank); if (g) g.face += f; else by.set(s.rank, { rank: s.rank, name: rankName(s.rank), face: f, y: s.y }); }
  const L = [...by.values()].sort((a, b) => a.rank - b.rank); return L.length > 1 && L.length < 5 ? { ev: K.ev, step: X[1], L: L.map(({ y, ...g }) => g), grid: X.map((v, i) => ({ v, rec: L.map((g) => g.y[i]), eq: K.curve.equity[i] })) } : null;
}
function pour(L, top) { return Array.from({ length: POINTS }, (_, i) => { const v = top * i / (POINTS - 1); let left = v; const rec = L.map((g) => { const got = Math.min(left, g.face); left -= got; return got / g.face; }); return { v, rec, eq: left }; }); } // for the round numbers: straight down the line, with no costs
const QUEUE = [{ rank: 20, name: 'First lien', face: 400 }, { rank: 40, name: 'Senior unsecured', face: 300 }, { rank: 50, name: 'Subordinated', face: 100 }];

const kept = (x) => to(x.tsy * (1 - x.rate), 1e4); // lesson 11: what a Treasury leaves

// ---------- lesson 10: a company that owes more than it is worth ----------
const called = (n) => { const t = n.replace(/ claims.*$/, ''), l = /^(First|Second|Senior|General|Sub|Super|DIP)/.test(t) ? low1(t) : t; return /notes|debt/.test(l) ? l : /lien|priority/.test(l) ? `${l} debt` : `${l} claims`; }; // what is owed to a class, in a sentence
export const offer = (x) => { const m = (1 + x.rec) / 2, o = to(m, 20); return o > .955 || o <= x.rec + .01 ? to(m, 100) : o; }; // what they are offered for a dollar: about halfway between what they fear and what they are owed
function troubled(S) {
  const k = pick.kase(S, (z, c) => { if (c.pv) return false; const v = caseView(S, z.id), f = v?.classes.find((q) => q.key === v.fulcrum); return !!f && f.key !== 'EQ' && f.rank >= 20 && f.claim > .5 && f.rec.market < .97; });
  if (k) { const v = caseView(S, k.k.id), f = v.classes.find((q) => q.key === v.fulcrum), n = v.deadlines[0]; return { name: k.c.name, mine: k.mine, court: true, days: v.days, owe: sum(v.classes, (q) => (q.debts.length ? q.claim : 0)), worth: v.valuation.market, cls: called(f.name), claim: f.claim, rec: f.rec.market, next: n ? `${n.label} on ${fmtDate(S, n.day)}` : null }; }
  const x = owing(S, (c, f) => { if (!(c.h > .1 && f.debt > 5)) return false; const K = capTable(S, c.id, { points: 8 }); return !!K.ok && !!K.fulcrum && K.fulcrum.rec > .05 && K.debt > K.ev && S.debts[K.fulcrum.id].rec > .05 && S.debts[K.fulcrum.id].rec <= .9; }); if (!x) return null;
  const K = capTable(S, x.c.id, { points: 8 }), f = S.debts[K.fulcrum.id]; return { name: x.c.name, mine: x.mine, court: false, days: 0, owe: K.debt, worth: K.ev, cls: `${rankName(f.rank).toLowerCase()} debt`, claim: sum(x.c.debt.map((i) => S.debts[i]), (d) => (d.rank === f.rank ? d.face : 0)), rec: f.rec, next: null }; // what it would get in a default, as on the bond’s own page and in lesson 7: that is what holders fear, and it is less than a sale at today’s value would bring
}

const court = (S, p) => !!S.debts[p] && S.cos[S.debts[p].co].status !== 'public'; // no longer an ordinary loan
const exempt = (p, S) => !!S.muni?.bd[p] && !S.muni.bd[p].tx;
const life = (S, d) => (d.mat - S.day) / DAYS_YR, long = (S, { at }) => !!at?.d && life(S, at.d) > 6.5;
export const DEBT = {
  // ---------------------------------------------------------------- 5
  'price-and-yield': {
    codex: ['yield-to-worst', 'yield-curve', 'risk-free-rate'],
    example: (S) => pick.bond(S, (d, c, T) => T > 4 && d.px > .75 && d.px < 1.15 && d.ytm > .01 && d.ytm < .16),
    made: { name: 'An eight-year bond', px: 1, y: .05, cpn: .05, T: 8 },
    screens: [
      { kind: 'idea', h: 'A fixed promise in a moving world', text: ['A bond is a loan you can sell on. It promises the same interest every year and its face amount at the end.', 'The promise does not move, but the world does. When new bonds pay 7%, nobody gives full price for an old one that pays 5%. Its price falls until a buyer does as well with it as with a new one.'] },
      { kind: 'real', h: (x) => x.name, text: (x) => [`It promises ${pct(x.cpn, 2)} of its face amount a year, whatever interest rates do. A buyer who pays today’s price, holds it to the end and is paid in full earns ${pct(x.y, 2)} a year.`, 'That figure is its yield. It is the price, said another way.'],
        pic: (x) => sums([['', 'Price, for 100 of face', cents(x.px)], ['', 'Interest a year', num(x.cpn * 100, 2)], ['', 'Years to run', num(x.T, 1)], ['', 'Paid back at the end', '100.0'], ['=', 'Yield, if held to the end', pct(x.y, 2), 'yield-to-worst']]) },
      { kind: 'move', h: 'Move the yield', move: { label: 'The yield buyers want', range: (x) => [Math.max(.002, x.y - .03), x.y + .04, .0005], start: (x) => x.y + .01, fmt: (v) => pct(v, 2) },
        text: (x, v) => { const p = bondPx(x.cpn, v, x.T), p0 = bondPx(x.cpn, x.y, x.T); return Math.abs(v - x.y) < 3e-4 ? `At ${pct(v, 2)}, the yield today, it is worth ${cents(p)}. Push the yield either way.` : `If buyers want ${pct(v, 2)}, they will pay ${cents(p)}, which is ${pct(Math.abs(p / p0 - 1))} ${p < p0 ? 'less' : 'more'} than today. On $1m of face that is ${money(Math.abs(p - p0))} ${p < p0 ? 'lost' : 'gained'}, for whoever sells now.`; },
        pic: (x, v) => { const a = Math.max(.002, x.y - .03), X = Array.from({ length: 36 }, (_, i) => a + (x.y + .04 - a) * i / 35); return line({ series: [{ name: 'Price', y: X.map((y) => bondPx(x.cpn, y, x.T)) }], x: X, numx: true, xf: (y) => pct(y, 1), yf: cents, h: 210, hm: 190, vrefs: [{ x: v, label: cents(bondPx(x.cpn, v, x.T)) }], label: 'The price of the bond at each yield' }); } },
      { kind: 'more', h: 'What the fall does not take', text: ['Hold the bond to its end, and be paid in full, and a fall on the way costs you none of the money you were promised. It costs you the chance to do better, and it is a real loss if you have to sell.', 'Whether you will be paid in full is another question, with lessons of its own.'] },
      { kind: 'ask', h: 'Your bond pays 5%', text: 'Next morning new bonds just like it pay 4%. What has happened to yours?', ask: [
        { t: 'Its price has risen', ok: true, why: 'It pays more than anything new does, so buyers bid for it, until it too yields about 4% to whoever buys it now.' },
        { t: 'Its price has fallen', why: 'It is the other way about. A bond paying 5% is a prize when new ones pay 4%, and people pay extra for prizes.' },
        { t: 'Nothing: it still pays 5%', why: 'The payments have not changed, that is right. What somebody would pay you for them has: more, since new bonds pay less.' }] }],
    keep: 'Yields up, prices down. It is one fact, seen from its two ends.',
    coach: [
      { do: 'Open the Treasuries.', help: 'Under Credit. The government’s bonds show this best, because here nobody doubts that they will be paid.', go: ['credit', null, { tab: 'gov' }], done: { page: 'credit', tab: ['credit', 'gov'] } },
      { do: 'Compare “If yields rise a point” from the top of the list to the bottom.', help: 'The later a bond is due, the more it loses. That is the next lesson.', where: { page: 'credit', tab: ['credit', 'gov'] }, tap: 'Seen it' },
      { do: 'Tap the ten-year, or one that runs longer.', help: 'A ticket opens. Nothing is bought until its last button.', where: { page: 'credit', tab: ['credit', 'gov'] }, done: { sheet: 'gov', when: long } },
      { do: 'Type 1 as the face amount, which is $1m. Look at the bars: what a move in yields does to it.', help: 'Up a point loses a little less than down a point gains. The line in the lesson was a curve.', in: 'gov', tap: 'Seen them' },
      { do: 'Buy a little, or shut the ticket.', help: 'If you buy, look at its price again after the next change in rates.', in: 'gov', done: { holds: 'gov' } }],
  },
  // ---------------------------------------------------------------- 6
  duration: {
    codex: ['duration', 'convexity'],
    example: (S) => { const x = pick.bond(S, (d, c, T) => T > 4 && d.px > .75 && d.px < 1.15 && d.ytm > .01 && d.ytm < .16); return x && { ...x, dur: durAt(x.cpn, x.y, x.T) }; },
    made: { name: 'An eight-year bond', px: 1, y: .05, cpn: .05, T: 8, q: 0, dur: durAt(.05, .05, 8) },
    screens: [
      { kind: 'idea', h: 'How long are you stuck?', text: ['When yields rise, every fixed bond loses. How much depends on how long you wait for your money.', 'A bond repaid next year can soon be lent again on better terms, so it hardly falls. One that runs thirty years is stuck with the old terms for thirty, and it falls hard. Duration puts a number on that.'] },
      { kind: 'real', h: (x) => x.name, text: (x) => [`It runs ${num(x.T, 1)} years. Interest comes in on the way, so the average dollar of it, counted at what it is worth today, arrives after about ${num(x.dur, 1)}. That is its duration.`, `Read it like this: one point more on yields takes about ${num(x.dur, 1)}% off the price.`],
        pic: (x) => sums([['', 'Price, for 100 of face', cents(x.px)], ['', 'Duration', num(x.dur, 1), 'duration'], ['', 'Up a point, by the rule', pct(-x.dur / 100)], ['', 'Up a point, worked out in full', pct(fall(x, x.T))], x.q > .005 && ['=', `On your ${money(x.q)} of face`, money(x.q * (bondPx(x.cpn, x.y + .01, x.T) - bondPx(x.cpn, x.y, x.T)))]]),
        after: 'The rule makes a fall a little too large and a rise a little too small. The difference is called convexity, and it is on your side both times.' },
      { kind: 'move', h: 'Move the years', move: { label: 'Years to run', range: () => [1, 30, 1], start: (x) => clamp(Math.round(x.T), 1, 30), fmt: (v) => num(v) },
        text: (x, v) => [`The same interest for ${v === 1 ? 'one year' : `${v} years`}: a duration of ${num(durAt(x.cpn, x.y, v), 1)}. One point more on yields takes ${pct(-fall(x, v))} off the price, or ${money(on1m(x, v))} on $1m of face.`, v < 4 ? 'Short bonds are nearly cash. They pay about as much excitement.' : v > 19 ? 'The last years add less than the first ones did. Money that far off is worth little today, so moving it matters less.' : 'Every year of waiting adds to the fall.'],
        pic: (x, v) => { const X = Array.from({ length: 30 }, (_, i) => i + 1); return line({ series: [{ name: 'Lost if yields rise a point', y: X.map((T) => -fall(x, T)) }], x: X, numx: true, xf: (T) => `${num(T)}y`, yf: (z) => pct(z, 0), zero: true, h: 210, hm: 180, vrefs: [{ x: v, label: pct(-fall(x, v)) }], label: 'What a rise of one point takes off the price, by years to run' }); } },
      { kind: 'more', h: 'Loans hardly feel it', text: ['Most bank loans pay a floating rate: the policy rate, plus something fixed. When rates rise the interest rises too, so the price has little reason to move. Their duration is close to nothing.', 'That is not the same as safe. Somebody pays the higher interest, and it is the borrower. He may find that he cannot.'] },
      { kind: 'ask', h: 'Suppose yields rise a point', text: 'Which of these loses you least?', ask: [
        { t: 'A two-year Treasury', ok: true, why: 'Its duration is a little under two, so it loses about 2%. It is soon repaid, and then you can lend the money again at the new yield.' },
        { t: 'A thirty-year Treasury', why: 'It loses the most, something like 15%. For the same reason it is the one that gains the most if yields fall.' },
        { t: 'It is the same: the government pays both', why: 'It does pay both, at the end. Until then the price is what somebody else would give you, and the thirty-year one moves some eight times as far.' }] }],
    keep: 'Duration is the percent a bond loses when yields rise a point. The longer the wait for the money, the larger it is.',
    coach: [
      { do: 'Open the Treasuries.', help: 'Under Credit. All of them are paid by the same government, so the only difference between them is time.', go: ['credit', null, { tab: 'gov' }], done: { page: 'credit', tab: ['credit', 'gov'] } },
      { do: 'Tap the two-year note.', help: 'A ticket opens. Nothing is bought until its last button.', where: { page: 'credit', tab: ['credit', 'gov'] }, done: { sheet: 'gov', when: (S, { at }) => !!at?.d && life(S, at.d) < 3.1 } },
      { do: 'Type 1 as the face amount, which is $1m, and look at the bar “Up 1 pt”.', help: 'About two cents on the dollar: what one point more on yields would take from you.', in: 'gov', tap: 'Seen it' },
      { do: (S, x = {}) => (x.page ? 'Now tap the ten-year, or one that runs longer.' : 'Shut this ticket, and tap the ten-year or one that runs longer.'), help: (S, x = {}) => (x.page ? 'They are in the same list as the two-year.' : 'The cross at the top shuts it.'), in: 'gov', out: true, where: { page: 'credit', tab: ['credit', 'gov'] }, done: { sheet: 'gov', when: long } },
      { do: 'Type 1 again. Compare “Up 1 pt” with the two-year.', help: 'The same lender, the same borrower, the same million. The rest is duration.', in: 'gov', tap: 'Compared' },
      { do: 'Buy a little of the one you prefer, or shut the ticket.', help: 'There is a price for either choice: the short one usually pays you less.', in: 'gov', done: { holds: 'gov' } }],
  },
  // ---------------------------------------------------------------- 7
  'credit-spread': {
    codex: ['credit-spread', 'probability-of-default', 'recovery-rate'],
    example: (S) => { const at = (d, T) => { const y = to(d.ytm, 1e3), rf = to(yld(S, T), 1e3), pd = to(pd1(d.h), 1e3), rec = to(d.rec, 100); return { y, rf, sp: y - rf, pd, rec, lost: to(pd * (1 - rec), 1e3) }; }, x = pick.bond(S, (d, c, T) => { const z = at(d, T); return d.px > .6 && d.px < 1.1 && z.pd > .012 && z.pd < .3 && z.lost > .004 && z.sp > z.lost * 1.05 && d.rec > .03 && d.rec < .92; }); return x && !x.gov ? { ...x, ...at(x.d, x.T) } : null; },
    made: { name: 'Example & Sons 9% notes', px: 1, y: .09, cpn: .09, T: 7, rf: .04, sp: .05, pd: .05, rec: .4, lost: .03 },
    screens: [
      { kind: 'idea', h: 'What the extra is for', text: ['A government that borrows in its own money can always print more. A company cannot, and may fail to pay, so lenders want more from it than a Treasury gives. The extra is the credit spread.', 'It works like the price of fire insurance: how often houses burn, times what a fire costs, and something on top for whoever has to lie awake.'] },
      { kind: 'real', h: (x) => x.name, text: (x) => `It yields ${pct(x.sp)} a year more than a Treasury of the same length. The game reckons from its price, after taking off some pay for the worry, that one such borrower in ${num(1 / x.pd, 0)} fails in a year, and that a lender then gets back about ${c0(x.rec)} cents on the dollar.`,
        pic: (x) => sums([['', 'It yields', pct(x.y)], ['−', 'A Treasury of that length', pct(x.rf)], ['=', 'Credit spread', pct(x.sp), 'credit-spread'], ['−', `Odds ${pct(x.pd)}, times ${c0(1 - x.rec)} cents lost`, pct(x.lost), 'recovery-rate'], ['=', 'Left over, for the worry', pct(x.sp - x.lost)]]),
        after: 'A rule of thumb, best for a bond priced near 100. The odds are read off the price, so there is some worry in them still: real defaults are usually rarer.' },
      { kind: 'move', h: 'How many may fail?', move: { label: 'Borrowers like this that fail in a year', range: (x) => [0, Math.min(.9, 1.9 * x.sp / (1 - x.rec)), .001], start: (x) => x.pd, fmt: (v) => pct(v) },
        text: (x, v) => { const lost = v * (1 - x.rec), left = x.sp - lost; return [`If ${pct(v)} of them fail each year, and each failure costs ${c0(1 - x.rec)} cents on the dollar, lenders lose ${pct(lost)} a year on average. The spread is ${pct(x.sp)}. ${Math.abs(left) < 5e-4 ? 'That comes out even.' : left > 0 ? `So ${pct(left)} is left over.` : `That is ${pct(-left)} short, and a Treasury would have done better.`}`, `It comes out even at ${pct(x.sp / (1 - x.rec))}. An average is for people with many bonds. A single one either pays or does not.`]; },
        pic: (x, v) => bars({ cats: ['Extra interest', 'Lost, on average'], series: [{ name: 'A year', v: [x.sp, v * (1 - x.rec)] }], horiz: true, signed: true, yf: (z) => pct(z), h: 104, hm: 104, label: 'The spread, and what defaults would cost' }) },
      { kind: 'ask', h: 'Six percent, or fourteen', text: 'A Treasury pays 4%. One company’s bond pays 6%, another’s pays 14%. Which is the better buy?', ask: [
        { t: 'The one that pays 14%', why: 'It might be. But nobody pays 14% out of kindness: if one such borrower in five fails each year and lenders get back 40 cents, they lose 12% a year, and the 10% extra does not cover it.' },
        { t: 'The one that pays 6%', why: 'It is the safer promise, which is not the same as the better price. If its 2% extra does not cover what defaults cost, it is a poor bargain too.' },
        { t: 'Impossible to say yet', ok: true, why: 'You need two more figures: how likely each is to fail, and what lenders would get back. Then compare that cost with the extra, 2% and 10%.' }] }],
    keep: 'The spread has to cover the odds of default times what a default would cost you. What is left over is your pay for the worry.',
    coach: [
      { do: 'Open All debt.', help: 'Under Credit. Every loan and bond of every company, the highest yields first.', go: ['credit', null, { tab: 'all' }], done: { page: 'credit', tab: ['credit', 'all'] } },
      { do: 'Open one that yields more than 8%, of a company that is not in court yet.', help: (S) => (G.view.id === 'credit' && court(S, G.view.p) ? 'This company is in chapter 11 already, so there are no odds left to weigh. Go back, and take one from further down.' : 'The first rows are often bankrupt already, and rated D, so look further down. This is reading, not buying.'), done: { page: 'credit', param: (p, S) => S.debts[p]?.ytm > .08 && !court(S, p) } },
      { do: 'Under “What you make from here”, compare “Paid at maturity” with “Defaults now”.', help: 'The first bar is what the spread is worth if all goes well. The other is what it is a payment for.', where: { page: 'credit', param: (p, S) => !!S.debts[p], tab: ['cr-tr', 'overview'] }, tap: 'Compared' },
      { do: 'Find “The price implies a … chance of default”. Would you put it higher or lower?', help: 'That is the whole question. Whoever thinks it lower, and is right, is being overpaid for the worry. The Terms and What to watch are there to help you decide.', where: { page: 'credit', param: (p, S) => !!S.debts[p], tab: ['cr-tr', 'overview'] }, tap: 'I have a view' },
      { do: 'Press Buy, and set the size small.', help: 'The ticket works out each ending in dollars. Nothing is bought until its last button.', where: { page: 'credit', param: (p, S) => !!S.debts[p] }, done: { sheet: 'bond' } },
      { do: 'Read “Defaults now” once more, in dollars. Buy a little, or shut the ticket.', help: 'If that figure would spoil your year, the size is too large, whatever the yield.', in: 'bond', done: { holds: 'debt' } }],
  },
  // ---------------------------------------------------------------- 8
  leverage: {
    codex: ['leverage-ratio', 'interest-coverage', 'equity-as-option'],
    example: (S) => { const e = (f) => (f.ebitda - f.da) / f.ev, ok = (f) => f.debt > f.ev * .2 && f.int > 0 && e(f) > .03 && e(f) * BAD < .8 * f.int / f.debt && f.mcap > f.ev * .2 && f.ev > f.mcap * 1.1, x = best((t) => pick.stock(S, (c, f) => ok(f) && t(f)), [(f) => f.debt > f.ev * .35 && f.cov > 1.8 && f.cov < 6 && e(f) > 1.15 * f.int / f.debt, () => true]); if (!x) return null; const ev = sig(x.f.ev, 3), mcap = sig(x.f.mcap, 3); return { name: x.c.name, mine: x.mine, ev, mcap, net: ev - mcap, ebit: x.f.ebitda - x.f.da, rate: x.f.int / x.f.debt, cov: x.f.cov, lev: x.f.lev }; },
    made: { name: 'Example & Sons', ev: 1000, mcap: 500, net: 500, ebit: 100, rate: .06, cov: 4, lev: 4.2 },
    screens: [
      { kind: 'idea', h: 'Twenty of yours, eighty of the bank’s', text: ['Buy a house for $100 with $20 of your own. If it gains a tenth you have made $10, which is half your money again. If it loses a tenth, half your money is gone. The house moved the same distance both times.', 'If it loses a fifth, all of yours is gone. The bank is still owed $80.'] },
      { kind: 'real', h: (x) => `${x.name}, with its mortgage`, text: (x) => `The business is worth ${money(x.ev)}, and ${money(x.net)} of that belongs to lenders. So if the business gains a tenth and its debts stay as they are, the shares gain ${pct(x.ev / x.mcap / 10, 0)}. A tenth off, and they lose as much.`,
        pic: (x) => sums([['', 'The business', money(x.ev), 'enterprise-value'], ['−', 'Debt and other claims, less cash', money(x.net)], ['=', 'The shares', money(x.mcap), 'market-cap'], ['', 'Debt, in years of EBITDA', mult(x.lev), 'leverage-ratio'], ['', 'Times it earns its interest', mult(x.cov), 'interest-coverage']]),
        after: 'In life lenders bear a little of it too: their paper grows safer in good times and shakier in bad.' },
      { kind: 'move', h: 'Borrow more of the price', move: { label: 'Part of the price that is borrowed', range: () => [0, .9, .05], start: () => .5, fmt: (v) => pct(v, 0) },
        text: (x, v) => { const cov = v > 0 ? x.ebit * BAD / (v * x.ev * x.rate) : null; return [v < .01 ? `All ${money(x.ev)} of it is yours. A good year brings ${pct(back(x, 0, GOOD), 0)} on your money, a bad one ${pct(back(x, 0, BAD), 0)}. Now borrow.` : `Your own ${money(x.ev * (1 - v))}, and ${money(x.ev * v)} borrowed at ${pct(x.rate)}. A good year brings ${pct(back(x, v, GOOD), 0)} on your money, a bad one ${pct(back(x, v, BAD), 0)}.`, cov === null ? 'What it earns on the owners’ money is called the return on equity.' : cov < 1 ? 'In the bad year it does not earn its interest, and the owners pay in or lose it.' : `In the bad year it still earns ${num(cov, 1)} times its interest.`]; },
        pic: (x, v) => bars({ cats: YEARS.map((y) => y[0]), series: [{ name: 'Nothing borrowed', v: YEARS.map((y) => back(x, 0, y[1])) }, { name: `${pct(v, 0)} borrowed`, v: YEARS.map((y) => back(x, v, y[1])) }], yf: (z) => pct(z, 0), h: 210, hm: 190, label: 'What a year brings on the owners’ own money' }),
        after: 'Borrowing helps in any year in which the business earns more on its price than the loan costs, and hurts in the others. Before tax. A good year earns three quarters more than now, a bad one three quarters less. Lenders would ask a higher rate as the debt grew.' },
      { kind: 'ask', h: 'A poor year', text: 'A company earns $100m before interest and owes $80m of interest a year. Its earnings fall by a quarter. What happens?', ask: [
        { t: 'Its owners earn a quarter less', why: 'They would if it owed nothing. Interest does not fall with earnings, so the owners go from $20m to a loss of $5m.' },
        { t: 'It no longer earns its interest', ok: true, why: 'It earns $75m and owes $80m. The missing $5m has to come out of cash, or a new loan, or the owners. Not many years can go like that.' },
        { t: 'Nothing, until the debt falls due', why: 'Interest falls due long before the debt does. Most loans can be called at once if it is missed, once any days of grace have run out.' }] }],
    keep: 'Borrowing moves none of the business. It makes the owners’ share of every surprise larger, in both directions.',
    coach: [
      openCo('Open a company you hold, or one you have heard of.', 'Stocks, then any name.'),
      { do: 'Find Interest cover, among The numbers.', help: 'How many times over it earns its interest. Under about 1.5 there is little left for a bad year.', where: { page: 'company', tab: ['co', 'overview'] }, tap: 'Found it' },
      { do: 'Open the tab Debt.', where: { page: 'company' }, help: 'If it owes nothing, choose another company. Most of them owe somebody.', done: { page: 'company', tab: ['co', 'debt'] } },
      { do: 'Look at the stack, and at the line that says what the business is worth.', help: 'The room between the top of the debt and that line is what the shareholders own. Imagine the line a tenth lower.', where: { page: 'company', tab: ['co', 'debt'] }, tap: 'I see it' },
      { do: 'Now decide which you would rather own at today’s prices: its shares, or its debt.', help: 'You need not do anything about it. Most of finance is that question, asked with more people in the room.', where: { page: 'company' }, tap: 'Decided' }],
  },
  // ---------------------------------------------------------------- 9
  'who-is-paid-first': {
    codex: ['recovery-waterfall', 'fulcrum-security', 'seniority', 'security-interest'],
    example: (S) => { const x = owing(S, (c, f) => { const D = c.debt.map((i) => S.debts[i]).filter((d) => d && d.face > .01), R = new Set(D.map((d) => d.rank)); return R.size > 1 && R.size < 5 && D.every((d) => !d.silo && d.rank < 60 && d.rank >= 10 && !(d.claimX > 1)) && !Object.keys(c.silos || {}).length && f.debt > f.ev * .35; }), q = x && queue(S, x.c); return q && { ...q, name: x.c.name, mine: x.mine, mkt: x.f.ev, owe: sum(q.L, (g) => g.face) }; },
    made: { name: 'Example & Sons', owe: 800, ev: 600, mkt: 600, step: 1200 / (POINTS - 1), L: QUEUE, grid: pour(QUEUE, 1200) },
    screens: [
      { kind: 'idea', h: 'A pot of soup, and a queue', text: ['When a company fails there is one pot and a queue. Whoever stands first is filled up before the next in line gets anything. Nobody is given more than he is owed. Whatever is left at the end is the shareholders’, and it is often nothing.', 'Most places in the queue were handed out long before, in the loan papers.'] },
      { kind: 'real', h: (x) => `The queue at ${x.name}`, text: (x) => { const k = short(x, nth(x, x.ev)); return [`It owes ${money(x.owe)}. Sold today, the business might bring ${money(x.ev)}, before costs. ${k < 0 ? 'That would pay every lender, and leave something for the shareholders.' : `That does not pay everybody: it runs out at the ${x.L[k].name.toLowerCase()} lenders.`}`, ['Whoever holds a lien, ', term('security-interest', 'a claim on particular things the company owns'), ', is paid out of them before anybody who holds only a promise.']]; },
        pic: (x) => sums([...x.L.map((g, i) => [`${i + 1}`, g.name, money(g.face)]), [`${x.L.length + 1}`, 'Shareholders', 'what is left']]),
        after: (x) => (x.mkt < x.ev * .93 ? `At market prices its shares and its debts, less its cash, come to ${money(x.mkt)}. The market allows for what could go wrong on the way to a sale.` : null) },
      { kind: 'move', h: 'What does it sell for?', move: { label: 'What the business brings', range: (x) => [0, x.step * (x.grid.length - 1), x.step], start: (x) => x.step * nth(x, Math.min(x.ev * .85, x.owe * .75)), fmt: (v) => money(v) },
        text: (x, v) => { const i = nth(x, v), g = x.grid[i], k = short(x, i); return i === 0 ? 'Nothing for anybody. Move it up, and watch the stack fill from the bottom.' : [`Sold for ${money(g.v)}, cents on the dollar: ${list(x.L.map((q, j) => `${q.name.toLowerCase()} ${c0(g.rec[j])}`))}.`, k < 0 ? `Every lender is whole. The shareholders have ${money(g.eq)}.` : `The money runs out at the ${x.L[k].name.toLowerCase()} lenders. They are the fulcrum: in a restructuring they often end up with most of the company.`]; },
        pic: (x, v) => { const g = x.grid[nth(x, v)]; return capStack({ tranches: x.L.map((q, j) => ({ id: q.name, name: q.name, face: q.face, rec: g.rec[j], rank: q.rank })), ev: x.L.reduce((s, q, j) => s + q.face * g.rec[j], g.eq), evLabel: x.made ? 'It brings' : 'After costs', h: 230, hm: 230 }); },
        after: (x) => (x.made ? 'Straight down the line, with no costs. A real case has lawyers in front of everybody.' : 'Costs come off the top. Those without a lien collect something before their turn, from things no lien reaches, and share it with suppliers, who are not drawn here.') },
      { kind: 'ask', h: 'Five hundred, for seven hundred of debt', text: 'A company is sold for $500m, after costs. It owes $400m on a loan secured by everything it has, and $300m on notes with no security. What do the notes get?', ask: [
        { t: 'About 71 cents, like everybody', why: 'That would be right if both stood at the same place in the queue: $500m on $700m. The security puts the loan in front, for all of its $400m.' },
        { t: 'About 33 cents', ok: true, why: 'The loan takes $400m. That leaves $100m for $300m of notes. The money ran out there, so the notes are the fulcrum. The shareholders get nothing.' },
        { t: 'Nothing: they have no security', why: 'No security means later, and not never. The loan is owed $400m and may take no more than that. The rest goes on down the queue.' }] }],
    keep: 'Money is poured in at the front of the queue. Look for the place where it runs out: whoever stands there has the most to say.',
    coach: [
      { do: 'Open the distressed debt.', help: 'Under Credit. These are the loans and bonds whose holders are already counting places in the queue.', go: ['credit', null, { tab: 'distressed' }], done: { page: 'credit', tab: ['credit', 'distressed'] } },
      { do: 'Open one of them.', help: 'The cheapest are at the top. They are cheap for the reason you have just read.', done: { page: 'credit', param: (p, S) => !!S.debts[p] } },
      { do: 'Open its tab Recovery.', help: 'The same picture as in the lesson, with this company’s debts in it. The arrow marks the one you opened.', where: { page: 'credit', param: (p, S) => !!S.debts[p] }, done: { page: 'credit', tab: ['cr-tr', 'recovery'] } },
      { do: (S, x = {}) => `Switch between “At today’s value” and “${court(S, x.p) ? 'After court costs' : 'In a default'}”. Where does the money run out each time?`, help: 'Court costs money, and customers do not wait. With less to share out, the place where it runs out moves down the stack, if it moves.', where: { page: 'credit', param: (p, S) => !!S.debts[p], tab: ['cr-tr', 'recovery'] }, tap: 'Found it' },
      { do: 'Press Buy, and set the size small.', help: 'Compare the price you pay with what it would recover. Nothing is bought until the last button.', where: { page: 'credit', param: (p, S) => !!S.debts[p] }, done: { sheet: 'bond' } },
      { do: 'Buy a little, or shut the ticket.', help: 'Below its recovery, a default can still pay you, after a year or so in court. Above it, you need the company to live.', in: 'bond', done: { holds: 'debt' } }],
  },
  // ---------------------------------------------------------------- 10
  'when-it-cannot-pay': {
    codex: ['distressed-exchange', 'chapter-11', 'class-voting', 'holdout'],
    example: troubled,
    made: { name: 'Example & Sons', court: false, days: 0, owe: 800, worth: 500, cls: 'notes', claim: 300, rec: .2, next: null },
    screens: [
      { kind: 'idea', h: 'Round a table, or before a judge', text: ['There are two ways to owe less. The company can offer lenders new paper for old, worth less than they are owed and more than they fear. That is quick and cheap, and binds those who sign.', 'Or it files for chapter 11. The filing itself makes creditors wait, the business goes on, and a plan the judge confirms can bind those who said no.'] },
      { kind: 'real', h: (x) => x.name, text: (x) => [`It owes ${money(x.owe)}, and the business is worth about ${money(x.worth)}. ${x.court ? `It has been in chapter 11 for ${x.days < 2 ? 'a day' : `${num(x.days)} trading days`}.` : x.made ? 'It has not gone to court yet.' : 'It is not in court. Its lenders are thinking about it.'}`, `The money runs out at the ${x.cls}. Those holders are the ones to persuade.`],
        pic: (x) => sums([['', 'All its debt', money(x.owe)], ['', 'The business', money(x.worth)], ['', `Owed on the ${x.cls}`, money(x.claim)], ['', x.court ? 'Likely, for each dollar' : 'In a default, for each dollar', `${c0(x.rec)} cents`, 'recovery-rate']]), after: (x) => (!x.court ? 'The business is counted at today’s value. A default costs money and customers, so the last line is lower. Everybody in the room has another figure.' : `${x.next ? `Next in the case: ${low1(x.next)}. ` : ''}The figures assume today’s value. Everybody in the room has another.`) },
      { kind: 'move', h: 'How many say yes?', move: { label: 'Part of the debt that says yes', range: () => [0, 1, .01], start: () => .8, fmt: (v) => pct(v, 0) },
        text: (x, v) => [`Suppose holders of the ${x.cls} are offered ${c0(offer(x))} new cents for each old dollar. Out of court, ${v > .995 ? 'all sign' : v < .005 ? 'nobody signs' : `${pct(v, 0)} sign and give up ${money(x.claim * v * (1 - offer(x)))}. The others are still owed every cent`}.`, v >= 2 / 3 - 1e-9 ? 'In chapter 11 that is enough: two thirds of the amount, if it is more than half of the heads as well. The class accepts, for everybody in it.' : 'In chapter 11 the class has said no: it takes two thirds of the amount, and more than half of the heads.'],
        pic: (x, v) => { const yes = v >= 2 / 3 - 1e-9, o = offer(x); return h('div', { style: { display: 'grid', gap: '12px' } }, [['Out of court', v], ['By a plan in chapter 11', yes ? 1 : 0]].map(([l, a]) => h('div', h('div.b', { style: { marginBottom: '5px', fontSize: '14.5px' } }, l), split([a > 0 && ['New', x.claim * a * o, money(x.claim * a * o)], a < 1 && ['Old, still owed', x.claim * (1 - a), money(x.claim * (1 - a)), 'var(--s2)'], a > 0 && ['Given up', x.claim * a * (1 - o), money(x.claim * a * (1 - o)), 'var(--line2)']], l)))); },
        after: 'The offer is set about halfway between what they fear and what they are owed. The count is among those who vote. The judge must still confirm the plan. He may do so over a no, if a class that is itself giving something up accepts, and the plan is fair to this one.' },
      { kind: 'ask', h: 'Sixty cents, out of court', text: 'You hold bonds worth 100 at the end, if the company lives. It offers 60 in new ones, without a judge. You are sure that nearly everybody else will accept. What pays you best?', ask: [
        { t: 'Refuse, and wait to be paid in full', ok: true, why: 'The others have made room for you. That is a holdout, and it works for one. If many try it, the offer fails. So offers ask for a minimum, often nine tenths, and those who accept often vote your covenants away as they leave.' },
        { t: 'Accept: 60 is better than a court', why: 'It would be, if the offer were about to fail. But you are sure that the others accept, and what they give up is what pays you your 100.' },
        { t: 'It makes no difference: most of them bind you', why: 'In chapter 11 a class can. Out of court, a bond’s own terms usually forbid cutting what a holder is owed without his consent. For bonds sold to the public a statute of 1939 says much the same.' }] }],
    keep: 'A deal binds those who sign it. A confirmed plan binds everybody, and charges for the privilege.',
    coach: [
      { do: 'Open Court.', help: 'Every bankruptcy that is going on, and under it who may be next.', go: ['court'], done: { page: 'court' } },
      { do: (S) => (S.cases.some((c) => !c.outcome) ? 'Open one of the cases. Tap its card, anywhere but on the name.' : 'No company is in court today. Open one under Close to filing.'), help: (S) => (G.view.id === 'company' && S.cos[G.view.p]?.status === 'ch11' ? 'The name led you to the company’s own page. Press Go to court, among the buttons there.' : S.cases.some((c) => !c.outcome) ? 'The name leads to the company’s own page. The rest of the card opens the case.' : 'If there is nothing to open, skip this and come back in a bad year.'), go: (S, x = {}) => (x.page && G.view.id === 'company' && S.cos[G.view.p]?.status === 'ch11' ? null : ['court']), done: { page: 'court', param: true } },
      { do: 'Read the dark panel at the top.', help: 'It says how far things have come, and what they turn on just now: the class where the money runs out, a vote, or a sale.', where: { page: 'court', param: true }, tap: 'Read it' },
      { do: 'Now the other way. Open Eight ways, in the Liability lab.', help: 'The deals a company may make with its lenders without a judge, each with a picture of who moves where in the queue.', go: ['lmt'], done: { page: 'lmt', tab: ['lmt', 'primer'] } },
      { do: 'Look at “Exchange offer” and at one other. Who pays in each?', help: 'The line is called Who pays. It is never nobody.', where: { page: 'lmt', tab: ['lmt', 'primer'] }, tap: 'Seen them' }],
  },
  // ---------------------------------------------------------------- 11
  'tax-free': {
    codex: ['taxable-equivalent-yield', 'tax-exemption', 'municipal-bond', 'municipal-ratio'],
    example: (S) => { const at = (b) => { const W = afterTax(S, b); return { y: to(W.y, 1e4), net: to(W.net, 1e4), tey: W.tey, T: W.T, tsy: to(yld(S, W.T), 1e4) }; }, ok = (b, p) => { if (b.tx || b.px < p || b.px > 1.2 || b.esc) return false; const z = at(b); return z.T > 3 && z.y > .005 && z.y < .12; }, x = best((t) => pick.town(S, t), [(b) => ok(b, 1) && at(b).y < at(b).tsy, (b) => ok(b, 1), (b) => ok(b, .85)]); return x && { name: bondName(S, x.b), place: ISSUER[x.b.is].name, state: isState(ISSUER[x.b.is]), mine: x.mine, px: x.b.px, rate: PTAX.ord, ...at(x.b) }; },
    made: { name: 'A city’s ten-year bond', place: 'A city', px: 1, y: .035, net: .035, tey: .035 / (1 - PTAX.ord), T: 10, tsy: .045, rate: PTAX.ord },
    screens: [
      { kind: 'idea', h: 'Not what it pays. What you keep', text: ['The federal government taxes the interest on its own bonds and on companies’ bonds. It leaves alone the interest on most bonds of states, cities and school districts.', 'So a city can pay less than the Treasury does and still leave you with more. These are called municipal bonds, and rich people like them for the reason you would expect.'] },
      { kind: 'real', h: (x) => x.name, text: (x) => `It yields ${pct(x.y, 2)}, and you keep ${Math.abs(x.net - x.y) < 5e-5 ? 'all of it' : `${pct(x.net, 2)} after tax on the gain from buying it under 100`}. A Treasury of that length yields ${pct(x.tsy, 2)}. You are taxed at ${pct(x.rate, 0)}, so of that you keep ${pct(kept(x), 2)}.`,
        pic: (x) => sums([['', 'The Treasury yields', pct(x.tsy, 2)], ['−', `Your tax, ${pct(x.rate, 0)} of it`, pct(x.tsy - kept(x), 2)], ['=', 'The Treasury leaves you', pct(kept(x), 2)], ['', 'This one leaves you', pct(x.net, 2), 'tax-exemption'], ['', 'A taxed bond would have to pay', pct(x.tey, 2), 'taxable-equivalent-yield']]), after: (x) => (x.made ? null : 'A real place, with invented finances. Yields are to the worst date, in case it is repaid early. The game has no state income tax.') },
      { kind: 'move', h: 'Move the tax', move: { label: 'Your tax rate', range: () => [0, .5, .01], start: (x) => x.rate, fmt: (v) => pct(v, 0) },
        text: (x, v) => { const keep = x.tsy * (1 - v), be = 1 - x.y / x.tsy; return [`Taxed at ${pct(v, 0)}, the Treasury leaves you ${pct(keep, 2)}. The exempt one still leaves you ${pct(x.y, 2)}, ${Math.abs(keep - x.y) < 5e-5 ? 'which is the same' : x.y > keep ? 'which is more' : 'which is less'}.`, be > 0 ? `They are level at ${pct(be, 0)}. Your companies pay 25% here${be > .25 ? ', so to them the Treasury is worth more' : ' and you pay 37%'}.` : 'This one pays more than the Treasury even before tax. That happens when holders are frightened, or doubt that they will be paid.']; },
        pic: (x, v) => { const X = Array.from({ length: 26 }, (_, i) => i / 50); return line({ series: [{ name: 'This one', y: X.map(() => x.y) }, { name: 'The Treasury', y: X.map((r) => x.tsy * (1 - r)) }], x: X, numx: true, xf: (z) => pct(z, 0), yf: (z) => pct(z, 1), h: 210, hm: 185, vrefs: [{ x: v, label: '' }], label: 'What each leaves you, by tax rate' }); }, after: (x) => (x.px < .9975 ? 'Bought below 100, there is a gain at the end, and that is taxed. This picture leaves it out.' : null) },
      { kind: 'more', h: 'A city is not a Treasury', text: ['Some bonds have a city’s taxes behind them, others only the tolls of a bridge. Nearly all of them pay.', 'When one does not, nobody can sell the town. If its State allows it, it may file for chapter 9, and most of its lenders wait. Those paid out of a bridge’s own tolls may go on being paid.'], after: 'The extra yield on a weak one is a credit spread, like any other.' },
      { kind: 'ask', h: 'Which leaves you more?', text: 'You pay 37% on interest. A Treasury pays 4.5%. A city’s bond of the same length pays 3.5%, exempt. Suppose that both are paid in full.', ask: [
        { t: 'The Treasury', why: 'It pays more, and leaves less: 37% of 4.5% goes in tax, and 2.8% stays with you, against 3.5%.' },
        { t: 'The city’s bond', ok: true, why: 'All 3.5% is yours. Of the Treasury’s 4.5% you keep 2.8%. To leave you 3.5%, a taxed bond would have to pay about 5.6%.' },
        { t: 'It comes to the same, or nobody would buy the other', why: 'It does come to the same for somebody taxed at 22%. Above that the city’s bond is better, below it the Treasury. Each has buyers.' }] }],
    keep: 'Compare what is left after tax. Divide an exempt yield by one less your tax rate, and you have what a taxed bond must pay to match it.',
    coach: [
      { do: 'Open the municipal bonds.', help: 'Munis, under Markets.', go: ['munis'], done: { page: 'munis' } },
      { do: 'In the dark panel, compare “Ten years, exempt” with “and leaves you”.', help: 'The second is what is left of a ten-year Treasury after your tax.', where: { page: 'munis' }, tap: 'Compared' },
      { do: 'Open the tab Good, and a bond in it that is not marked taxable.', help: (S) => (G.view.id === 'munis' && S.muni?.bd[G.view.p]?.tx ? 'The interest on this one is taxed, like a company’s. Go back to the list, and take one without the word taxable.' : 'The list starts with the highest yield, counted as if it were taxed. Look for a rating with an A in it, if you would like to sleep.'), where: { page: 'munis' }, done: { page: 'munis', param: exempt } },
      { do: 'Press Buy.', help: 'That opens a ticket. Nothing is bought until its last button.', where: { page: 'munis', param: exempt }, done: { sheet: 'muni', when: (S, { at }) => !!at?.b && !at.b.tx } },
      { do: 'Compare “This leaves you” with “A Treasury that long leaves you”.', help: 'The difference is what you are paid for lending to a city instead. Now and then it is less than nothing.', in: 'muni', tap: 'Compared' },
      { do: 'Buy a little, $1m or less, or shut the ticket.', help: 'The interest on an exempt bond arrives without a tax bill. A gain on a sale does not.', in: 'muni', done: { holds: 'muni' } }],
  },
};
