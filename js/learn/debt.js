// Lessons 5 to 11: debt. The shape and the rules are in docs/LEARN.md; lesson 5 is the pattern.
import * as pick from './pick.js';
import { sums } from './parts.js';
import { line } from '../ui/charts.js';
import { annuity } from '../engine/valuation.js';
import { money, cents, pct, num } from '../engine/util.js';

export const bondPx = (cpn, y, T) => cpn * annuity(y, T) + Math.exp(-y * T); // the game's own arithmetic: interest every day, a dollar at the end

export const DEBT = {
  // ---------------------------------------------------------------- 5
  'price-and-yield': {
    codex: ['yield-to-worst', 'yield-curve', 'risk-free-rate'],
    example: (S) => pick.bond(S, (d, c, T) => T > 4 && d.px > .75 && d.px < 1.15 && d.ytm > .01 && d.ytm < .16),
    made: { name: 'An eight-year bond', px: 1, y: .05, cpn: .05, T: 8 },
    screens: [
      { kind: 'idea', h: 'A fixed promise in a moving world', text: ['A bond is a loan you can sell on. It promises the same interest every year and its face amount at the end.', 'The promise does not move, but the world does. When new bonds pay 7%, nobody gives full price for an old one that pays 5%. Its price falls until a buyer does as well with it as with a new one.'] },
      { kind: 'real', h: (x) => x.name, text: (x) => [`It pays ${pct(x.cpn, 2)} of its face amount a year, come what may. A buyer who pays today’s price, holds it to the end and is paid in full earns ${pct(x.y, 2)} a year.`, 'That figure is its yield. It is the price, said another way.'],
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
      { do: 'Tap one that runs ten years or more.', help: 'A ticket opens. Nothing is bought until its last button.', where: { page: 'credit', tab: ['credit', 'gov'] }, done: { sheet: 'gov' } },
      { do: 'Look at the bars: what a move in yields does to it.', help: 'Up a point loses a little less than down a point gains. The line in the lesson was a curve.', in: 'gov', tap: 'Seen them' },
      { do: 'Buy a little, or shut the ticket.', help: 'If you buy, look at its price again after the next change in rates.', in: 'gov', done: { holds: 'gov' } }],
  },
};
