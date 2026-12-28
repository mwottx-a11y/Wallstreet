// Lessons 1 to 4: what things are worth. The shape and the rules are in docs/LEARN.md; the first one is the pattern.
import * as pick from './pick.js';
import { sums, split, openCo, SMALL, listed } from './parts.js';
import { line, bars } from '../ui/charts.js';
import { G, peek } from '../ui/kit.js';
import { account } from '../engine/market.js';
import { facts, poss } from '../analytics/dealmath.js';
import { dcf } from '../analytics/forecast.js';
import { betaOf } from '../analytics/screener.js';
import { IND } from '../data/industries.js';
import { money, px, shs, pct, spct, mult, num, sum, median, DAYS_YR } from '../engine/util.js';

const room = (x) => x.ev + x.off - x.other; // what there is for lenders and owners together

// ---------- 2 ----------
const REPORTED = (f) => (f.ttm?.ni > 0 ? f.mcap / f.ttm.ni : null); // price over the earnings it has reported, as a company's page has it
function trade(S, c) { // the middle of the others in its trade: {pe, evx}, or null where there are too few to have one
  const L = S.order.map((i) => S.cos[i]).filter((z) => z !== c && z.ind === c.ind && z.status === 'public').map((z) => facts(S, z)), mid = (a) => { a = a.filter((v) => v > 0 && v < 90); return a.length > 2 ? median(a) : null; }, pe = mid(L.map(REPORTED)), evx = mid(L.map((f) => f.evx)); return pe && evx ? { pe, evx } : null;
}

// ---------- 3 ----------
// The model's own ten years of cash (analytics/forecast.js), put together again at another discount rate. test/learn-values.test.mjs holds the two against each other.
export function parts(x, w) { const L = x.cash, z = L.length, far = (1 + w) ** -z, ten = sum(L.map((f, i) => f * (1 + w) ** -(i + .5))), grow = Math.max(0, L[z - 1] * (1 + x.gT) / Math.max(w - x.gT, .005)) * far * (1 + w) ** .5, sell = Math.max(0, x.eb) * x.xm * far, rest = (grow + sell) / 2; return { ten, rest, share: Math.max(0, ten + rest - x.owe) / x.sh }; }
export function cashOf(S, id) { const D = dcf(S, id); return D.ok ? { D, cash: D.rows.map((r) => r.fcf), eb: D.rows.at(-1).ebitda, xm: D.tv.exitMult, gT: D.tv.gT, owe: -sum(D.bridge.slice(3, 8), (b) => b.value), sh: S.cos[id].shares, w: D.wacc.wacc } : null; }

// ---------- 4 ----------
// How far baskets of one share, of two, up to thirty, have swung: equal amounts in each, day by day over the last half-year, on average over forty baskets of each size.
// A company that was in court within the window is left out: its old shares and its new ones stand in one row of prices, and the step between them is nobody’s gain.
const LOOK = 195, torn = (S) => new Set(S.cases.filter((k) => !k.outcome || !(k.d1 < S.day - LOOK - 2)).map((k) => k.co)), whole = (c, n) => { const a = c.pd.slice(-n - 1); return a.every((v, i) => !i || v < a[i - 1] * 3); };
function baskets(S) {
  const N = 130, out = torn(S), L = S.order.map((i) => S.cos[i]).filter((c) => pick.open(S, c) && !c.deal && c.pd.length > N && !out.has(c.id) && whole(c, N)), n = L.length; if (n < 60) return null; const R = L.map((c) => { const a = c.pd.slice(-N - 1); return a.slice(1).map((v, i) => v / a[i] - 1); }), step = [41, 43, 47, 53].find((k) => n % k), by = Array.from({ length: 30 }, () => []);
  for (let b = 0; b < 40; b++) { const s = new Float64Array(N); for (let k = 0; k < 30; k++) { const r = R[(b * Math.floor(n / 40) + k * step) % n]; for (let i = 0; i < N; i++) s[i] += r[i]; by[k].push(swing(s, k + 1) ** 2); } } return by.map((a) => Math.sqrt(sum(a) / a.length));
}
const swing = (a, k = 1) => { const m = sum(a) / a.length / k; return Math.sqrt(sum(a, (v) => (v / k - m) ** 2) / (a.length - 1) * DAYS_YR); }, fell = (a) => { let top = 0, d = 0; for (const v of a) { top = Math.max(top, v); d = Math.max(d, 1 - v / top); } return d; };

const PROJ = () => ['lab', null, { q: 'worth' }], lab = () => peek('lab'), asks = (q) => (S, { page }) => page === 'lab' && lab().t === 'co' && lab().q?.co === q;

export const VALUES = {
  // ---------------------------------------------------------------- 1
  'company-cost': {
    codex: ['market-cap', 'enterprise-value', 'ev-to-ebitda'],
    example: (S) => { const x = pick.stock(S, (c, f) => f.owe > f.mcap * .05 && f.ev > f.owe * 1.15 && f.mcap > 20); return x && { ...x, name: x.c.name, px: x.c.px, sh: x.c.shares, mcap: x.f.mcap, owe: x.f.owe, other: x.f.other, off: x.f.cash + x.f.inv + x.f.soon, ev: x.f.ev }; },
    made: { name: 'Example & Sons', px: 20, sh: 50, mcap: 1000, owe: 600, other: 0, off: 100, ev: 1500 },
    screens: [
      { kind: 'idea', h: 'The price on the tag is for one share', text: ['A share is a slice. A $10 share can belong to a dearer company than a $200 one, if there are enough of them. Price times number of shares is the market value.', 'Then there is the mortgage. Buy a house with a loan on it and the loan is yours too. So it is with a company and its debts.'] },
      { kind: 'real', h: (x) => `What ${x.name} costs`, text: (x) => `Buy every share and you have paid ${money(x.mcap)}. You also own a company that owes ${money(x.owe)}. The last line is the price of the business itself, whoever put up the money.`,
        pic: (x) => sums([['', 'One share', px(x.px)], ['×', 'Shares', shs(x.sh)], ['=', 'Market value', money(x.mcap), 'market-cap'], ['+', 'Its debt, at today’s prices', money(x.owe)], x.other > .05 && ['+', 'Other claims', money(x.other)], [x.off < 0 ? '+' : '−', x.off < 0 ? 'Cash it is short of' : 'Cash, and what is as good as cash', money(Math.abs(x.off))], ['=', 'Enterprise value', money(x.ev), 'enterprise-value']]) },
      { kind: 'move', h: 'A lower share price, and nothing cheaper', move: { label: 'What it owes', range: (x) => [0, room(x) * .95, room(x) / 200], start: (x) => Math.min(x.owe, room(x) * .95), fmt: (v) => money(v) },
        text: (x, v) => [Math.abs(v - x.owe) < room(x) / 150 ? `This is today: a business worth ${money(x.ev)}, and a share worth ${px(x.px)}. Now let it borrow more, and hand the money to its owners.` : `Say it owed ${money(v)}, and its owners had ${v > x.owe ? 'taken out' : 'put in'} the difference. The business is still worth ${money(x.ev)}. A share is worth ${px(Math.max(0, room(x) - v) / x.sh)}, because ${v > x.owe ? 'more' : 'less'} of the business belongs to the lenders.`, 'Lenders would want more interest as the debt grew. This leaves that out.'],
        pic: (x, v) => split(x.ev - room(x) + v < 0 ? [['The business, all of it the shareholders’', x.ev, money(x.ev)], ['Cash left over, which is theirs too', room(x) - x.ev - v, money(room(x) - x.ev - v), 'var(--s0)']] : [['Shares', room(x) - v, money(room(x) - v)], ['Debt and other claims, less cash', x.ev - room(x) + v, money(x.ev - room(x) + v), 'var(--s0)']], 'Who the business belongs to') },
      { kind: 'ask', h: 'Which costs more?', text: 'Two companies. The shares of each cost $100m in all. One owes nothing. The other owes $300m. Neither has any cash.', ask: [
        { t: 'The business with no debt', why: 'Its shares are the whole price, $100m. With the other one, $300m of debts comes along as well.' },
        { t: 'The business that owes $300m', ok: true, why: '$100m for the shares and $300m of debts that come with them: $400m, against $100m for the other.' },
        { t: 'They cost the same', why: 'The shares do. But whoever buys the second also takes on $300m that has to be paid or refinanced, so the business costs $400m.' }] }],
    keep: 'Market value buys the shares. Enterprise value buys the business.',
    coach: [
      openCo('Open a company you like.', 'Stocks, then any name.'),
      { do: 'Find Market value and Enterprise value.', help: 'They are the first two of The numbers. Most of the gap between them is debt, less cash.', where: { page: 'company', tab: ['co', 'overview'] }, tap: 'Found them' },
      { do: 'Press Buy.', help: 'That opens a ticket. Nothing is bought until its last button.', where: { page: 'company' }, ahead: true, done: { sheet: 'stock' } },
      SMALL,
      { do: 'Before you buy, read “The screen will say”.', help: 'That is where your own order leaves the price. A small one hardly shows.', in: 'stock', tap: 'Read it' },
      { do: 'Buy it if you like it. If you do not, shut the ticket.', help: 'Seeing what it costs and walking away is also a result.', in: 'stock', done: { holds: 'eq' } }],
  },
  // ---------------------------------------------------------------- 2
  'cheap-or-dear': {
    codex: ['pe-ratio', 'ev-to-ebitda', 'earnings-per-share'],
    example: (S) => { let t = null; const at = (hi) => pick.stock(S, (c, f) => { const pe = REPORTED(f); if (!(pe > 4 && pe < 45) || !(f.evx > 0) || c.deal || !(t = trade(S, c))) return false; return pe < t.pe * hi; }), any = at(9), x = any?.mine ? any : at(.85) || at(9); return x && { name: x.c.name, mine: x.mine, trade: IND[x.c.ind].name, px: x.c.px, eps: x.f.ttm.ni / x.c.shares, pe: REPORTED(x.f), evx: x.f.evx, mid: t.pe, midx: t.evx }; },
    made: { name: 'Example & Sons', trade: 'its trade', px: 20, eps: 2, pe: 10, evx: 7.5, mid: 15, midx: 9 },
    screens: [
      { kind: 'idea', h: 'A price needs something to stand next to', text: ['A laundry that clears $10,000 a year is for sale at $50,000: five years of profit. The one across the street clears the same and costs $200,000: twenty years.', 'The first is cheaper, that much is certain. Whether it is the better laundry is a separate question, and the price is a hint.'] },
      { kind: 'real', h: (x) => `Years of profit: ${x.name}`, text: (x) => `Each share earned ${px(x.eps)} over the past year and costs ${px(x.px)}. So a buyer pays ${num(x.pe, 1)} years of profit. That is the P/E, for price and earnings.`,
        pic: (x) => sums([['', 'One share', px(x.px)], ['', 'Its profit, over the past year', px(x.eps)], ['=', 'Price / earnings', mult(x.pe), 'pe-ratio'], ['', 'Middle of the others in its trade', mult(x.mid)]]),
        after: (x) => ['EV / EBITDA is the same sum for the whole business, debts included, on EBITDA: profit before interest, tax and wear on its machines. It is fairer between companies that owe different amounts. Here it is ', mult(x.evx), ', and ', mult(x.midx), ' in the middle of the trade.'] },
      { kind: 'move', h: 'The same price, another year', move: { label: 'Next year’s profit, against this year’s', range: () => [-.6, .6, .01], start: () => -.4, fmt: (v) => (Math.abs(v) < .005 ? 'the same' : spct(v, 0)) },
        text: (x, v) => { const p = x.pe / (1 + v), a = x.pe < x.mid, b = p < x.mid; const n = (z) => num(z, 1); return Math.abs(v) < .005 ? `Today’s figure is ${n(x.pe)}, where the middle of the trade is ${n(x.mid)}. Leave the price alone and move the profit.` : v < 0 ? `Profit falls ${pct(-v, 0)}. You thought you were paying ${n(x.pe)} years of profit, and it turns out to be ${n(p)}.${a ? `${b ? '' : ' It looked cheaper than its trade, and was dearer.'} That is the trap in a low number: it divides by a year that is over.` : ' A dear share has a long way to fall when that happens.'}` : `Profit grows ${pct(v, 0)}. You thought you were paying ${n(x.pe)} years of profit, and it turns out to be ${n(p)}.${!a && b ? ' It looked dearer than its trade, and was cheaper.' : ''} ${a ? 'It was cheaper than it looked.' : 'That is what people hope for when they pay a high number.'}`; },
        pic: (x, v) => { const X = Array.from({ length: 37 }, (_, i) => (i - 18) / 30); return line({ series: [{ name: 'Price over next year’s profit', y: X.map((g) => x.pe / (1 + g)) }], x: X, numx: true, xf: (g) => spct(g, 0), yf: (y) => mult(y, 0), refs: [{ y: x.mid, label: 'Its trade' }], vrefs: [{ x: v, label: mult(x.pe / (1 + v)) }], zero: true, h: 210, hm: 190, label: 'What today’s price comes to in years of next year’s profit' }); } },
      { kind: 'more', h: 'Why low can be a trap', text: ['A low multiple is an opinion. People expect the profit to shrink, or the lenders to get it first, or they think last year was a freak. A shipping line looks cheapest at the very top of its boom.', 'The opinion is sometimes wrong, and that is where money is made. But find out what it is before you disagree with it.'] },
      { kind: 'ask', h: 'Two toymakers', text: 'One sells for 5 times last year’s profit, the other for 15. What do you know for certain?', ask: [
        { t: 'The first is the better buy', why: 'It may be. But if its profit falls by two thirds, 5 times becomes 15, and you have paid the same for the worse toymaker.' },
        { t: 'The second is overpriced', why: 'Only if it does not grow. Should its profit triple, 15 times becomes 5. People pay up for a reason, and the reason is sometimes good.' },
        { t: 'People expect less of the first, or trust it less', ok: true, why: 'That is all the number says. They pay less for a year of its profit because they think it will not last, or doubt the figure, or see more debt and risk.' }] }],
    keep: 'A multiple is the price of one year’s profit. When it is low, ask what other people know before you ask how much to buy.',
    coach: [
      openCo('Open a company you are curious about.', 'Stocks, then any name. One marked Cheap under Three ideas would suit.'),
      { do: 'Find Price / earnings and EV / EBITDA.', help: 'They are in The numbers. No profit, no multiple: then try another company.', where: { page: 'company', tab: ['co', 'overview'] }, tap: 'Found them' },
      { do: 'Open the report called Comparable companies.', help: 'It is under Reports, and sets one company beside the others in its trade. The button opens it on yours.', go: (S, x = {}) => ['reports', 'comps', x.co && { co: x.co }], done: { page: 'reports', param: 'comps' } },
      { do: 'Find “Where it ranks”. Is it cheaper than the middle, and does it grow more slowly?', help: 'Two yeses go together, and explain each other. One without the other is interesting.', where: { page: 'reports', param: 'comps' }, tap: 'Seen it' },
      { do: (S, x = {}) => `Go back to ${x.co ? S.cos[x.co].name : 'the company'} and open Debt.`, help: 'Lenders are paid before shareholders, so a lot of debt is a common reason for a low price.', go: (S, x = {}) => x.co && ['company', x.co], done: { page: 'company', tab: ['co', 'debt'] } },
      { do: 'Decide what the market is worried about. Then press Watch, if you would like to see who was right.', help: 'Watching costs nothing. Its results will wait for you under Stocks, Watchlist.', where: { page: 'company' }, tap: 'I have a view' }],
  },
  // ---------------------------------------------------------------- 3
  'dollar-later': {
    codex: ['dcf', 'wacc', 'terminal-value'],
    example: (S) => { let k = null, tries = 0; const x = pick.stock(S, (c, f) => { if (c.deal || c.dis || !(f.fcf > 0) || tries > 15) return false; tries++; k = cashOf(S, c.id); return !!k && k.cash.every((v) => v > 0) && k.w - k.gT > .035 && k.D.perShare > c.px * .45 && k.D.perShare < c.px * 1.8 && k.D.tv.share < .8; }); if (!x) return null; const { D, ...m } = k; return { name: x.c.name, mine: x.mine, px: x.c.px, ...m }; },
    made: { name: 'Example & Sons', px: 20, cash: [80, 82, 84, 86, 88, 90, 92, 94, 96, 98], eb: 200, xm: 7, gT: .02, owe: 500, sh: 50, w: .09 },
    screens: [
      { kind: 'idea', h: 'Would you rather have it now?', text: ['Everybody would. $95 put aside today at 5% is about $100 in a year, so a promise of $100 next year is worth about $95 now. Doing that sum backwards is called discounting. The percentage is the discount rate.', 'Here is $100, by how many years you wait for it.'],
        pic: () => { const Y = Array.from({ length: 11 }, (_, i) => i * 2), v = Y.map((y) => 100 / 1.05 ** y); return bars({ cats: Y.map((y) => (y ? String(y) : 'Now')), series: [{ name: 'Worth today, at 5%', v }, { name: 'Lost to the wait', v: v.map((z) => 100 - z), c: 'var(--s0)' }], stacked: true, yf: (z) => '$' + num(z), h: 200, hm: 180, label: 'What $100 is worth today, by the year it arrives' }); } },
      { kind: 'real', h: (x) => `${x.name}, as a pile of future cash`, text: (x) => `A business is worth the cash it will hand over, each year marked down for the wait. The game’s model guesses ten years of it, then everything after, and discounts at ${pct(x.w)} a year.`,
        pic: (x) => { const p = parts(x, x.w); return sums([['', 'Ten years of cash, marked down', money(p.ten)], ['+', 'All the years after, marked down', money(p.rest), 'terminal-value'], [x.owe < 0 ? '+' : '−', x.owe < 0 ? 'Cash and the like, less debts' : 'Debts, less cash and the like', money(Math.abs(x.owe))], ['=', 'For the shareholders', money(p.share * x.sh)], ['', 'That is, for one share', px(p.share)], ['', 'The market’s price', px(x.px)]]); },
        after: (x) => `The rate is a blend of what its lenders and its shareholders could earn elsewhere at the same risk. The riskier the business, the higher.${Math.abs(parts(x, x.w).share / x.px - 1) > .25 ? ' The model and the market disagree here. One of them is guessing differently about the growth, or about the rate.' : ''}` },
      { kind: 'move', h: 'Ask a little more for waiting', move: { label: 'Discount rate', range: (x) => [Math.max(x.gT + .02, x.w - .03), x.w + .05, .0005], start: (x) => x.w + .02, fmt: (v) => pct(v, 1) },
        text: (x, v) => { const a = parts(x, x.w).share, b = parts(x, v).share, d = b / a - 1; return Math.abs(v - x.w) < .0015 ? `At ${pct(v)}, the model’s own rate, a share comes to ${px(b)}. Move it either way.` : `At ${pct(v)} a share comes to ${px(b)}, ${pct(Math.abs(d), 0)} ${d < 0 ? 'less' : 'more'} than at ${pct(x.w)}. The company is the same, and so is every dollar it will earn. Only the price of waiting has changed.`; },
        pic: (x, v) => { const a = Math.max(x.gT + .02, x.w - .03), X = Array.from({ length: 36 }, (_, i) => a + (x.w + .05 - a) * i / 35); return line({ series: [{ name: 'Worth, a share', y: X.map((w) => parts(x, w).share) }], x: X, numx: true, xf: (w) => pct(w, 0), yf: (y) => px(y), refs: [{ y: x.px, label: 'Market' }], vrefs: [{ x: v, label: px(parts(x, v).share) }], h: 210, hm: 190, label: 'What one share is worth at each discount rate' }); },
        after: 'This is why shares can fall on a day when the only news is about interest rates.' },
      { kind: 'more', h: 'What the sum cannot do', text: ['Often half the answer or more comes from the years after the tenth, which nobody can see. So a discounted cash flow, or DCF, makes a poor oracle.', 'It makes a good lie detector. Turn it round: how fast would the company have to grow for today’s price to be right? Then ask yourself whether you believe that.'] },
      { kind: 'ask', h: 'A cheque that cannot be cashed yet', text: 'Somebody reliable will pay you $1,000 in ten years. This morning interest rates went up. What is the promise worth today?', ask: [
        { t: 'Less than yesterday', ok: true, why: 'Money put aside now grows faster than it did yesterday, so less of it is needed to make $1,000 by then. That smaller sum is what the promise is worth.' },
        { t: 'The same: it is still $1,000', why: 'It is, on the day it arrives. Today it is worth what you would have to put aside now to have $1,000 by then, and at higher rates that is less.' },
        { t: 'More, since rates are higher', why: 'The rate is what you could earn on other money. The better that is, the more it costs you to be waiting for this.' }] }],
    keep: 'Money later is worth less than money now. The discount rate says how much less, and small changes in it move large prices.',
    coach: [
      { do: 'Open Projections and choose “What is it worth?”', help: () => (G.view?.id === 'lab' && lab().t !== 'co' ? 'The page is about something else just now. Press Change, and pick a company.' : 'It opens on the company you looked at last, or on one you own. Change, at the top, picks another.'), go: PROJ, done: { when: asks('worth') } },
      { do: 'Find the bar called “After that”.', help: 'It is every year beyond the tenth. See how much of the value it is before you trust the total.', go: PROJ, where: { when: asks('worth') }, tap: 'Found it' },
      { do: 'Under Your assumptions, drag Discount rate up by two points.', help: 'Then look at Model, and see what it did to the price of a share. Come back here when you have.', go: PROJ, where: { when: asks('worth') }, tap: 'Seen it' },
      { do: 'Press “Back to the house view”.', help: 'It puts the assumptions back. Nothing here touches your money.', go: PROJ, where: { when: asks('worth') }, done: { when: (S, V) => asks('worth')(S, V) && !Object.keys(lab().dcf?.a || {}).length } },
      { do: 'Read “What the market must believe”.', help: 'It is the sum run backwards: the growth that today’s price already pays for. Do you believe it?', go: PROJ, where: { when: asks('worth') }, tap: 'Read it' }],
  },
  // ---------------------------------------------------------------- 4
  'one-or-many': {
    codex: ['beta', 'flight-to-quality'],
    example: (S) => {
      const ix = S.idxd || [], by = ix.length > 130 && baskets(S); if (!by) return null; const out = torn(S), at = (c) => { const n = Math.min(LOOK, c.pd.length, ix.length); return n > 130 && !out.has(c.id) && whole(c, n) && { a: c.pd.slice(-n), b: ix.slice(-n), n }; };
      const get = (hi) => pick.stock(S, (c) => { const z = at(c), b = z && betaOf(S, c); return !!z && !c.deal && b > .4 && b < 3 && fell(z.a) > fell(z.b) * 1.2 && Math.max(...z.a) < z.a[0] * hi; }), any = get(1e9), x = any?.mine ? any : get(1.4) || any; if (!x) return null; const z = at(x.c), nw = account(S, 'P').nw, on = (a) => a.map((v) => v / a[0] * 100);
      return { name: x.c.name, mine: x.mine, own: on(z.a), idx: on(z.b), d0: S.day - z.n + 1, low: fell(z.a), lowx: fell(z.b), beta: betaOf(S, x.c), part: x.mine && nw > 0 ? x.q * x.c.px / nw : 0, by, all: swing(ix.slice(-131).slice(1).map((v, i) => v / ix.slice(-131)[i] - 1)) };
    },
    made: { name: 'Example & Sons', own: [100, 108, 121, 116, 97, 82, 74, 79, 91, 96], idx: [100, 103, 107, 106, 100, 95, 93, 96, 101, 104], d0: null, low: .39, lowx: .13, beta: 1.5, part: 0, by: Array.from({ length: 30 }, (_, i) => .4 * Math.sqrt(.16 + .84 / (i + 1))), all: .16 },
    screens: [
      { kind: 'idea', h: 'Thirty small stories instead of one', text: ['Put all your money in one company and its story is yours: the fire, the lawsuit, the chief executive. Put it in thirty, and one fire costs you a thirtieth.', 'What is left is whatever happens to all of them at once. The index is every listed share together, so it shows that and very little else.'] },
      { kind: 'real', h: (x) => `${x.name}, and everybody`, text: (x) => `Both lines begin at 100. At its worst ${x.name} stood ${pct(x.low, 0)} below its highest, and the index ${pct(x.lowx, 0)} below its own.${x.part > .005 ? ` This one company is ${pct(x.part, 0)} of what you are worth.` : ''}`,
        pic: (x) => line({ series: [{ name: x.name, y: x.own }, { name: 'The index', y: x.idx, c: 'var(--s0)' }], x: x.d0 == null ? x.own.map((_, i) => `Month ${i}`) : x.own.map((_, i) => x.d0 + i), xf: x.d0 == null ? undefined : 'date', yf: (v) => num(v), h: 220, hm: 200, label: `${x.name} and the index, both from 100` }) },
      { kind: 'move', h: 'Add companies one at a time', move: { label: 'Companies, the same amount in each', range: () => [1, 30, 1], start: () => 1, fmt: (v) => num(v) },
        text: (x, v) => { const s = x.by[Math.round(v) - 1], one = x.by[0]; return `Put $100,000 into ${v < 1.5 ? 'one company' : `${num(v)} companies`} and an ordinary year leaves it up to ${money(s * .1)} away from where you would expect, up or down.${v < 1.5 ? ' Now add some more.' : ` With one it was ${money(one * .1)}.${v > 14 ? ' The first ten did most of the work.' : ''}`}`; },
        pic: (x, v) => line({ series: [{ name: 'Swing of the basket', y: x.by }], x: x.by.map((_, i) => i + 1), numx: true, xf: (n) => num(n), yf: (y) => pct(y, 0), refs: [{ y: x.all, label: 'The index' }], vrefs: [{ x: v, label: pct(x.by[Math.round(v) - 1], 0) }], zero: true, h: 210, hm: 190, label: 'How far a basket swings in a year, by how many companies are in it' }),
        after: (x) => `${x.made ? '' : 'Measured on this market’s last half-year, without the companies that went to court. They are the best reason to own more than one. '}Ordinary means two years in three; the third can be a good deal worse.${x.by[29] / x.by[0] > .7 ? ' Spreading has done less than usual lately: these shares have been moving together.' : ''}` },
      { kind: 'more', h: 'What is left over', text: (x) => [`The part that no spreading removes is the market. How hard it pulls a share along is called beta. At 1.5, a share tends to lose 15% when the market loses 10%, and to gain 15% when it gains 10%.${x.made ? ' A tendency, not a promise.' : ` ${poss(x.name)} beta has lately been ${num(x.beta, 1)}.`}`, 'Spreading thins out luck, and cleverness with it. That is the price of sleeping.'] },
      { kind: 'ask', h: 'You own ten airlines', text: 'The same amount in each, and all of them well run. How well spread are you?', ask: [
        { t: 'Well: it is ten companies', why: 'A strike at one of them would cost you a tenth, that is so. But dear fuel or a recession hits all ten on the same morning.' },
        { t: 'Hardly at all', ok: true, why: 'It is one bet in ten envelopes. They burn the same fuel and lose the same passengers. Ten different trades would have done more for you than ten airlines.' },
        { t: 'Well, since they are good airlines', why: 'Good airlines fall less far than bad ones, and on the same days. What spreads risk is that things go wrong at different times.' }] }],
    keep: 'Spreading removes what can go wrong at one company. What goes wrong for everybody stays, and beta says how much of it you feel.',
    coach: [
      { do: 'Open Stocks, and tap the index at the top.', help: 'That is the whole market in one number. Doing better than it, for years, is harder than it looks.', go: ['stocks'], where: { page: 'stocks' }, tap: 'Seen it' },
      { do: 'Now Industries. Tap one you own nothing in.', help: 'A second company in the same trade spreads very little.', go: ['stocks', 'industries'], done: { page: 'stocks', param: (p, S) => /^ind-/.test(p || '') && !Object.keys(S.ents.P.port.eq).some((k) => 'ind-' + S.cos[k]?.ind === p) } },
      { do: 'Open a company in it.', help: 'The largest are at the top. Large ones swing less, as a rule.', where: { page: 'stocks' }, done: { page: 'company', param: listed } },
      { do: 'Press Buy.', help: 'That opens a ticket. Nothing is bought until its last button.', where: { page: 'company' }, ahead: true, done: { sheet: 'stock' } },
      SMALL,
      { do: 'Buy it if you like it. If you do not, shut the ticket.', help: 'One more company is a start. Around twenty, in different trades, takes out most of what can be taken out.', in: 'stock', done: { holds: 'eq' } }],
  },
};
