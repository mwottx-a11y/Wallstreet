// Lessons 16 and 17: deals. The shape and the rules are in docs/LEARN.md; values.js and debt.js have the pattern.
import * as pick from './pick.js';
import { sums, split, SMALL } from './parts.js';
import { line } from '../ui/charts.js';
import { G, peek } from '../ui/kit.js';
import { lbo } from '../analytics/dealmath.js';
import { dealSpread, dealsOn, offerVal, pastDeals } from '../engine/deals.js';
import { money, pct, px, num, mult, sum } from '../engine/util.js';

const WORSE = 2 / 3; // the bad ending of lesson 16: the business fetches a third less than it would today
const top = (x) => x.T.reduce((a, b) => (b.x > a.x ? b : a)); // the amount of debt at which a dollar becomes most
const buck = (x) => `$${num(x, 2)}`, nearest = (T, v) => T.reduce((a, b) => (Math.abs(b.t - v) < Math.abs(a.t - v) ? b : a));
// One buyout at 30% over the market, at twelve amounts of debt, by the same model as the deal room's Returns: {t: debt over EBITDA, put, back, x: what a dollar becomes, bad, lend: whether anybody would}
function ladder(S, c, base) {
  const top = Math.min(9, Math.max(3, (base.maxLev || 0) + 1.2)), out = []; for (let i = 0; i <= 12; i++) { const o = { entryPremium: .3, lev: top * i / 12 }, a = lbo(S, c.id, o, true); if (!a.ok || out.some((r) => Math.abs(r.t - a.entry.lev) < .05)) continue; const b = lbo(S, c.id, { ...o, exitMultiple: Math.max(.5, a.exit.mult * WORSE) }, true); out.push({ t: a.entry.lev, put: a.sponsor, back: a.exit.equity, x: a.moic, bad: b.ok ? b.moic : 0, lend: a.financeable }); }
  out.sort((a, b) => a.t - b.t); while (out.length > 4 && !out.at(-2).lend && out.at(-1).x > out.at(-2).x) out.pop(); return out; // far past what anybody lends the model has nothing sensible to say
}
// The made-up one: worth 1,000 and earning 125 a year before interest, bought for 1,300 and 30 of fees. Five years of 8% growth, 100 a year of cash before interest at 7%, which goes to repay debt; sold at the same eight times. Taxes are in the 100
const toy = () => { const end = 125 * 1.08 ** 5 * 8, T = Array.from({ length: 16 }, (_, i) => { const t = i * .5, put = 1330 - 125 * t; let d = 125 * t; for (let y = 0; y < 5; y++) d = d * 1.07 - 100; const back = (k) => Math.max(0, end * k - d); return { t, put, back: back(1), x: back(1) / put, bad: back(WORSE) / put, lend: t <= 5.5 }; }); return T; };

// Lesson 17 hangs on one bid, and a bid ends. A finished one keeps its page, without a price or a button to buy
const bidAt = (p, S) => S.deals.some((d) => d.id === p && d.announced && d.kind !== 'proxy'), ended = (S, p) => pastDeals(S).some((d) => d.id === p);
export const DEALS = {
  // ---------------------------------------------------------------- 16
  'buying-it-all': {
    codex: ['control-premium', 'leveraged-buyout', 'tender-offer', 'merger-of-equals'],
    example: (S) => { let R = null, n = 0; const x = pick.stock(S, (c, f) => { if (R || n > 60 || !(f.ebitda > 5) || f.lev > 5 || f.mcap < 150 || c.deal || c.ctrl || !(f.evx > 3) || f.sec === 'Financials') return false; n++; const r = lbo(S, c.id, { entryPremium: .3 }, true); if (!r.ok || !(r.irr > .12) || !r.financeable || r.entry.lev < 1.5) return false; R = r; return true; }); if (!x) return null; const u = (k) => R.uses.find((z) => z.k === k)?.amt || 0, src = (k) => sum(R.sources.filter((z) => z.k === k), (z) => z.amt), T = ladder(S, x.c, R); return T.length < 4 ? null : { name: x.c.name, mine: x.mine, p0: R.assumptions.base, bid: R.assumptions.px, eq0: R.assumptions.base * x.c.shares, prem: (R.assumptions.px - R.assumptions.base) * x.c.shares, refi: u('refi'), fees: u('adv') + u('fin'), bill: R.total, debt: src('debt'), cash: src('cash'), put: R.sponsor, lev: R.entry.lev, yrs: R.assumptions.exitYear, T }; },
    made: () => ({ name: 'Example & Sons', p0: 20, bid: 26, eq0: 1000, prem: 300, refi: 0, fees: 30, bill: 1330, debt: 625, cash: 0, put: 705, lev: 5, yrs: 5, T: toy() }),
    screens: [
      { kind: 'idea', h: 'The price of having the last word', text: ['A few shares cost what the screen says. All of them cost more, because people who were not selling have to be talked round. The extra is the premium. It buys control: you decide what the company does next.', 'You need not have the money. In a leveraged buyout most of it is borrowed, and the company you bought pays it back.'] },
      { kind: 'real', h: (x) => `All of ${x.name}`, text: (x) => `Say you offer ${px(x.bid)} a share, 30% over the ${px(x.p0)} it is worth by itself. Its debts would then be ${mult(x.lev)} a year’s EBITDA, with any old loans that stay. They are the company’s, and not yours.`,
        pic: (x) => sums([['', 'The shares, at today’s price', money(x.eq0)], ['+', 'The premium', money(x.prem), 'control-premium'], x.refi > .05 && ['+', 'Old loans that fall due', money(x.refi)], ['+', 'Bankers and lawyers', money(x.fees)], ['−', 'New loans to the company', money(x.debt), 'leveraged-buyout'], x.cash > .05 && ['−', 'Its own spare cash', money(x.cash)], ['=', 'The cheque you write', money(x.put)]]) },
      { kind: 'move', h: 'How much to borrow', move: { label: 'Debt, in years of EBITDA', range: (x) => [x.T[0].t, x.T.at(-1).t, (x.T.at(-1).t - x.T[0].t) / 100], start: (x) => nearest(x.T, x.lev).t, fmt: (v) => mult(v) },
        text: (x, v) => { const r = nearest(x.T, v); return [`You put in ${money(r.put)}. After ${x.yrs} years, with the business doing as expected and sold at today’s multiple, without a premium, you have ${money(r.back)}. A dollar has become ${buck(r.x)}.`, `If the business fetches a third less, a dollar becomes ${buck(r.bad)}.${r.lend ? '' : ` No lender would go this far today${r.t > top(x).t && r.x < top(x).x - .02 ? ', and the interest would eat into the gain' : ''}.`}`]; },
        pic: (x, v) => line({ series: [{ name: 'As expected', y: x.T.map((r) => r.x) }, { name: 'A third less', y: x.T.map((r) => r.bad) }], x: x.T.map((r) => r.t), numx: true, xf: (t) => mult(t), yf: buck, h: 220, hm: 190, refs: [{ y: 1, label: 'Even,' }], vrefs: [{ x: nearest(x.T, v).t, label: mult(nearest(x.T, v).t) }], label: 'What a dollar of yours becomes at each amount of debt, in a good and a bad ending' }), after: 'The deal room works this out the same way, and lets you change everything.' },
      { kind: 'more', h: 'When nobody pays a premium', text: ['Two companies of about the same size can also become one by exchanging shares at their market prices. Nobody is paid. Both sets of holders go on owning the result, each in proportion to what it brought.', 'So nothing is lost on the first day, and nobody has bought control. What there is to argue about is the seats on the board, and who runs it.'],
        pic: () => sums([['', 'Yours is worth', '$1.2bn'], ['+', 'Theirs is worth', '$0.8bn'], ['=', 'One company', '$2.0bn', 'merger-of-equals'], ['', 'Your holders own', '60%', 'exchange-ratio']]), after: 'If one person would end with more than half the votes, the others are selling control after all, and their board wants a premium for it.' },
      { kind: 'ask', h: 'The morning after', text: 'You have paid 30% over the market for all of a company, and you mean to run it exactly as before. What was the premium?', ask: [
        { t: 'A loss', ok: true, why: 'If the market was right, the old price already paid for the company as it was. Later profits would have come without the premium. To earn it back you have to change something: cut costs, sell a part, or find somebody who pays more.' },
        { t: 'A share of its future growth', why: 'The growth that people expect was in the old price already. You would need growth that nobody expected.' },
        { t: 'A deposit, returned when you sell', why: 'Only if the next buyer wants control as badly as you did, and pays for it. That happens. It is not promised.' }] }],
    keep: 'The premium buys the right to change things. Debt makes a good buyout better, and can leave nothing of a bad one.',
    coach: [
      { do: 'Open Deals, and there the list called Hunt.', help: 'It is a list of companies that might be worth buying whole, with the reasons.', go: ['deals'], done: { page: 'deals', tab: ['deals', 'hunt'] } },
      { do: 'Tap a company.', help: 'Its deal room opens. You can walk through all of it and nobody hears a thing.', where: { page: 'deals' }, done: { sheet: 'offer' } },
      { do: 'Choose a route, and there Tender offer.', help: 'A tender goes to the shareholders over the heads of the board. The steps are along the top of the sheet.', in: 'offer', done: { sheet: 'offer', when: (S, { at }) => at?.step === 'price' } },
      { do: 'Move the price, and watch the odds.', help: '“Board’s ask” is roughly where the directors would say yes. More than that is a gift.', in: 'offer', tap: 'Watched them' },
      { do: 'Press Find the money, and move the loan.', help: 'Look at “Interest cover”: how many times over the company would earn its new interest. Then press “See what you get”.', in: 'offer', done: { sheet: 'offer', when: (S, { at }) => at?.step === 'after' } },
      { do: 'Read what would earn the premium back.', help: 'This is the step called After. If nothing there covers the premium, the price is too high.', in: 'offer', tap: 'Read it' },
      { do: 'Shut the sheet, with the cross at the top.', help: 'You have done the whole sum. An offer costs money on the day it goes out, and is better sent on another day, on purpose.', in: 'offer', out: true, done: { when: (S, { at }) => !at } }],
  },
  // ---------------------------------------------------------------- 17
  'merger-gap': {
    codex: ['merger-arbitrage', 'break-fee', 'second-request'],
    example: (S) => { const ok = (least) => (d, c) => { const q = dealSpread(S, d); return !!q && d.pct === 1 && !d.stock && q.gross > least && q.fall < q.px * .97 && !dealsOn(S, c.id).some((z) => z !== d && z.announced && z.kind !== 'proxy' && offerVal(S, z) > q.offer); }, x = pick.deal(S, ok(.02)) || pick.deal(S, ok(.002)); if (!x) return null; const q = dealSpread(S, x.d); return { name: x.c.name, mine: x.mine, win: q.win, px: q.px, fall: q.fall, days: q.days, implied: q.implied }; },
    made: { name: 'Example & Sons', win: 50, px: 47, fall: 35, days: 60, implied: .8 },
    screens: [
      { kind: 'idea', h: 'A bid is not money yet', text: ['Somebody offers $50 for every share of a company. The shares jump from $35, and stop at $47. Why not $50?', 'Because it may not happen. The holders have to agree, and the lenders, and the agencies that guard competition. If it fails, the shares go back to about where they were. The price in between shows what people think of the odds.'] },
      { kind: 'real', h: (x) => `The bid for ${x.name}`, text: (x) => `Buy a share today and you wait about ${num(x.days)} trading days. If the deal closes you make ${buck(x.win - x.px)}. If it breaks you lose perhaps ${buck(x.px - x.fall)}. Buying for the gap is called merger arbitrage.`,
        pic: (x) => split([['If it closes, you gain', x.win - x.px, buck(x.win - x.px), 'var(--up)'], ['If it breaks, you lose', x.px - x.fall, buck(x.px - x.fall), 'var(--down)']], 'What there is to win and to lose'), after: (x) => `The offer is ${px(x.win)} and the price ${px(x.px)}. Without a bid the shares would stand at about ${px(x.fall)}.` },
      { kind: 'move', h: 'How sure is the market?', move: { label: 'The odds that it closes', range: () => [.02, .98, .01], start: (x) => Math.max(.02, Math.min(.98, x.implied)), fmt: (v) => pct(v, 0) },
        text: (x, v) => { const p = x.fall + v * (x.win - x.fall), up = x.win - p, dn = p - x.fall; return [`${Math.abs(v - x.implied) < .006 ? `Today’s price says ${pct(v, 0)}. A share costs` : `If people put the odds at ${pct(v, 0)}, a share would cost`} about ${px(p)}: ${buck(up)} to gain, ${buck(dn)} to lose.`, Math.abs(v - .5) < .004 ? 'An even bet: as much to gain as to lose.' : v < .5 ? 'At odds like these the gain is the larger part. It has to be.' : dn / up < 1.15 ? 'So one deal that breaks eats the gain of about one that closes.' : `So one deal that breaks eats the gains of ${num(dn / up, dn / up < 3 && Math.abs(dn / up - Math.round(dn / up)) > .05 ? 1 : 0)} that close.`]; },
        pic: (x, v) => { const p = x.fall + v * (x.win - x.fall); return split([['To gain', x.win - p, buck(x.win - p), 'var(--up)'], ['To lose', p - x.fall, buck(p - x.fall), 'var(--down)']], 'What there is to win and to lose at these odds'); }, after: 'This leaves out the pay for waiting. A real price stands a little lower for that.' },
      { kind: 'more', h: 'When the price stands above the bid', text: ['Now and then a bid of $50 is out and the shares cost $53. That is no mistake. People expect a better bid, from the same buyer or another.', 'Selling them short looks like free money: $3 a share. If the bid goes to $60, it costs $7. If two buyers want the company, nobody knows where it ends.'],
        pic: () => sums([['', 'Short at $53, and $50 is all there is', '$3 gained'], ['', 'Short at $53, and it goes to $60', '$7 lost'], ['', 'Short at $53, and it goes to $70', '$17 lost'], ['', 'Short at $53, the bid breaks, and it falls to $35', '$18 gained']]), after: 'The last line is what a short hopes for. The price says that people think it the less likely ending.' },
      { kind: 'ask', h: 'Already short when the bid came', text: 'You had sold a company short at $35. This morning somebody bids $50 for every share, and they open at $47. What does that mean for you?', ask: [
        { t: 'Nothing, until the deal closes', why: 'It costs you today. You are $12 a share behind, and the broker counts that this evening and may ask for money.' },
        { t: 'You are $12 a share down, and $15 if it closes', ok: true, why: 'You owe shares, and they cost $47 now. If the bid goes through, each share you owe is settled at $50. If it breaks, the price may come back to you. Waiting for that is a bet on the deal failing.' },
        { t: 'The deal cancels what you owe', why: 'The shares go, and the debt stays. Whoever lent them is owed what they would have been paid: $50 each.' }] }],
    keep: 'The gap pays for waiting, and for the deals that fail. A price above the bid says that a better one is expected.',
    coach: [
      { do: 'Open Deals. The list called In play has the bids.', help: 'If nobody is bidding today, leave this card and come back in a few weeks. It never lasts.', go: ['deals'], done: { page: 'deals', when: () => peek('deals').tab === 'play' } },
      { do: 'Open one that has an offer and a price.', go: ['deals'], help: (S) => (G.view.id === 'deals' && ended(S, G.view.p) ? 'This bid is over, and there is no gap left to look at. Go back to Deals, and open another.' : 'Pick one whose price is under the offer: bought above it, you lose if it closes as it stands. A private approach has no price yet, and a fight over the board no offer.'), where: { page: 'deals' }, done: { page: 'deals', param: bidAt } },
      { do: 'Find “What the price is saying”.', help: 'The red part is what you lose if it breaks, the green what you gain if it closes. Then compare the market’s odds with the dial above.', where: { page: 'deals', param: bidAt }, over: ended, tap: 'Compared' },
      { do: 'Press Buy.', help: 'That opens a ticket. If the bid is your own there is no such button, and there should not be.', where: { page: 'deals', param: bidAt }, over: ended, ahead: true, done: { sheet: 'stock', when: (S, { at }) => S.deals.some((d) => d.tgt === at?.co && bidAt(d.id, S)) } },
      { ...SMALL, over: ended, help: 'People who do this for a living hold thirty of them at once, because one always breaks.' },
      { do: 'Buy it if you believe in the deal. If not, shut the ticket.', help: 'It pays out by itself on the day the deal closes.', in: 'stock', over: ended, done: { holds: 'eq' } }],
  },
};
