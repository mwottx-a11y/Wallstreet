// Lessons 1 to 4: what things are worth. The shape and the rules are in docs/LEARN.md; the first one is the pattern.
import * as pick from './pick.js';
import { sums, split } from './parts.js';
import { money, px, shs } from '../engine/util.js';

const room = (x) => x.ev + x.off - x.other; // what there is for lenders and owners together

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
        pic: (x, v) => split([['Shares', room(x) - v, money(room(x) - v)], ['Debt and other claims, less cash', x.ev - room(x) + v, money(x.ev - room(x) + v), 'var(--s0)']], 'Who the business belongs to') },
      { kind: 'ask', h: 'Which costs more?', text: 'Two companies. The shares of each cost $100m in all. One owes nothing. The other owes $300m. Neither has any cash.', ask: [
        { t: 'The business with no debt', why: 'Its shares are the whole price, $100m. With the other one, $300m of debts comes along as well.' },
        { t: 'The business that owes $300m', ok: true, why: '$100m for the shares and $300m of debts that come with them: $400m, against $100m for the other.' },
        { t: 'They cost the same', why: 'The shares do. But whoever buys the second also takes on $300m that has to be paid or refinanced, so the business costs $400m.' }] }],
    keep: 'Market value buys the shares. Enterprise value buys the business.',
    coach: [
      { do: 'Open a company you like.', help: 'Stocks, then any name.', go: ['stocks'], done: { page: 'company' } },
      { do: 'Find Market value and Enterprise value.', help: 'They are the first two of The numbers. Most of the gap between them is debt, less cash.', where: { page: 'company' }, tap: 'Found them' },
      { do: 'Press Buy.', help: 'That opens a ticket. Nothing is bought until its last button.', where: { page: 'company' }, done: { sheet: 'stock' } },
      { do: (S) => (S.ents.P.cash > 0 ? `Set the size small: about 1% of your cash, which is ${money(S.ents.P.cash * .01)}.` : 'Set the size as small as it goes.'), help: 'The slider will do, or type it under $m.', in: 'stock', done: { sheet: 'stock', when: (S, { at }) => at?.q > 0 && at.cost <= Math.max(S.ents.P.cash * .02, .05) } },
      { do: 'Before you buy, read “The screen will say”.', help: 'That is where your own order leaves the price. A small one hardly shows.', in: 'stock', tap: 'Read it' },
      { do: 'Buy it if you like it. If you do not, shut the ticket.', help: 'Seeing what it costs and walking away is also a result.', in: 'stock', done: { holds: 'eq' } }],
  },
};
