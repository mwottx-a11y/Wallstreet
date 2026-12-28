// Lessons 12 to 15: trading. The shape and the rules are in docs/LEARN.md; values.js and debt.js have the pattern.
import * as pick from './pick.js';
import { sums, small, little, listed } from './parts.js';
import { line } from '../ui/charts.js';
import { peek, phone } from '../ui/kit.js';
import { borrowFee, eqReq } from '../engine/market.js';
import * as D from '../engine/derivs.js';
import { CMD, CMD_IDS } from '../data/industries.js';
import { money, pct, spct, px, num, shs, fmtDate, DAYS_YR } from '../engine/util.js';

const steps = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n), usd = (x) => (x < 0 ? '−' : '') + '$' + num(Math.abs(x)), cash = (x) => (Math.abs(x) < .1 ? usd(x * 1e6) : money(x)), ahead = (v, f = money) => (Math.abs(v) < 1e-9 ? 'exactly even' : `${f(Math.abs(v))} ${v > 0 ? 'ahead' : 'behind'}`);
export const deliv = (c, x) => (x < 0 ? '−' : '') + '$' + num(Math.abs(x), Math.abs(x) >= 1000 ? 0 : Math.abs(x) >= 20 ? 2 : 3); // a commodity's price as its own page writes it
export const UNIT = { bbl: ['barrel', 'barrels'], mmBtu: ['mmBtu', 'mmBtu'], oz: ['ounce', 'ounces'], lb: ['pound', 'pounds'], t: ['tonne', 'tonnes'], bu: ['bushel', 'bushels'], mbf: ['thousand board feet', 'thousand board feet'] };
// The put and the call nearest today's price, about a quarter out, at the price a buyer pays
function near(S, c) {
  const u = { t: 'eq', id: c.id }, exp = D.expiries(S).find((d) => d - S.day >= 60), C = D.chain(S, u, exp), r = C.rows.reduce((a, b) => (Math.abs(b.k - c.px) < Math.abs(a.k - c.px) ? b : a)), T = (exp - S.day) / DAYS_YR;
  return { name: c.name, s: c.px, k: r.k, C: r.C.ask, P: r.P.ask, mid: r.P.px, days: exp - S.day, date: fmtDate(S, exp), T, iv: r.P.iv, val: (t, v) => D.optVal('P', c.px, r.k, t, C.r, C.carry, v, C.amer) };
}
const lively = (c, f) => f.mcap > 400 && c.px >= 4 && !c.deal;
const calls = (k, prem, s) => 100 * (Math.max(0, s - k) - prem), puts = (k, prem, s) => 100 * (Math.max(0, k - s) - prem); // one contract on its last day, in dollars

const two = (x) => (x > 0 && x < .005 ? 'less than a cent' : `$${num(x, 2)}`);
const turns = (Y) => { const a = Math.max(...Y) - Math.min(...Y); let n = 0, way = 0, last = Y[0]; for (const y of Y) { const s = Math.sign(y - last); if (Math.abs(y - last) < a * .06) continue; if (way && s !== way) n++; way = s; last = y; } return n > 0; }; // a curve that goes up and comes down again, to the eye
const say = (v, name) => () => { const o = peek('opt').view; return phone() && o && o !== v ? `Press “Another view”, then tap “${name}”.` : `Tap “${name}”.`; }; // on a phone the choices are put away once one is made
export const TRADING = {
  // ---------------------------------------------------------------- 12
  'selling-short': {
    codex: ['short-selling', 'short-squeeze', 'margin-account'],
    example: (S) => { const x = pick.stock(S, (c, f) => f.mcap > 300 && c.px >= 1 && !c.deal && eqReq(S, c, -1e-9) < .9, { short: true }); if (!x) return null; const c = x.c, mine = x.q < 0; return { name: c.name, mine, px: c.px, n: mine ? -x.q * c.px : 1, fee: borrowFee(c), div: c.div / c.px, earn: Math.max(0, S.mac.short - .003), call: (1 - eqReq(S, c, -1e-9)) / (1 + eqReq(S, c, -1e-9)) }; },
    made: { name: 'Example & Sons', px: 20, n: 1, fee: .01, div: .02, earn: .02, call: .4 },
    screens: [
      { kind: 'idea', h: 'Sell first, buy later', text: ['To bet on a fall, you borrow a share and sell it. Now you have the cash and owe a share. That is selling short.', 'If the price drops, you buy one for less and hand it back. If it climbs, you still owe one, whatever it costs. A price can only fall to nothing. It can rise as far as it likes.'] },
      { kind: 'real', h: (x) => `Short ${money(x.n)} of ${x.name}`, text: (x) => `Owing shares is not free. Whoever lent them wants a fee, and the dividends they now go without. Against that, the cash from the sale earns interest while you wait${money(x.n * x.earn) === money(0) ? ', though with rates as low as today’s it comes to nothing' : ''}.`,
        pic: (x) => sums([['', `Borrowed and sold, at ${px(x.px)}`, shs(x.n / x.px)], ['', 'Fee for the loan of them, a year', money(x.n * x.fee), 'short-selling'], ['+', 'Dividends you make good, a year', money(x.n * x.div)], ['−', 'Interest on the cash, a year', money(x.n * x.earn)], ['=', x.fee + x.div - x.earn < 0 ? 'Paid to wait, a year' : 'Cost of waiting, a year', money(x.n * Math.abs(x.fee + x.div - x.earn))]]), after: 'The fee rises when many people want to borrow the same shares. The interest goes with the central bank’s rate. A real broker often keeps part of it.' },
      { kind: 'move', h: 'A loss without a ceiling', move: { label: 'What the price does', range: () => [-1, 2, .05], start: () => 1.5, fmt: (v) => spct(v, 0) },
        text: (x, v) => [v <= -.995 ? `The company is worth nothing and you owe nothing. You are ${money(x.n)} ahead, and that is the most a short can ever make.` : `You are ${ahead(-v * x.n)}.${v > 1.001 ? ' That is more than you sold in the first place.' : ''}`, `Say ${money(x.n)} of your own stands beside it, and nothing else. A rise of about ${pct(x.call, 0)} brings a margin call: the broker wants more money, or buys the shares back for you.`],
        pic: (x, v) => { const X = steps(-1, 2, 30); return line({ series: [{ name: 'Your gain or loss', y: X.map((g) => -g * x.n) }], x: X, numx: true, sign: true, xf: (g) => spct(g, 0), yf: money, h: 220, hm: 190, vrefs: [(v < x.call - .02 || v > x.call + .9) && { x: x.call, label: 'Margin call' }, { x: v, label: '' }].filter(Boolean), label: 'What a short makes or loses at each price' }); } },
      { kind: 'more', h: 'When everybody has to buy at once', text: ['There is one way out of a short, and that is to buy. When a crowded one goes wrong, all the losers become buyers. Each purchase lifts the price and brings on the next margin call. That is a short squeeze. The company need not have done anything right.', 'Real lenders may also want their shares back. Here they do not.'] },
      { kind: 'ask', h: 'It went the wrong way', text: 'You sold a share short at $20. Today it stands at $60. What have you lost so far?', ask: [
        { t: '$20: nobody loses more than they put in', why: 'That holds for somebody who bought. You owe a share, and a share now costs $60.' },
        { t: '$40', ok: true, why: 'It costs $60 to buy one back, and you were paid $20 for it. The fee comes on top, and nothing says that $60 is the end of it.' },
        { t: '$60', why: 'That is what buying it back costs. You still have the $20 you sold it for, so you are $40 worse off.' }] }],
    keep: 'A buyer can lose what the shares cost. A short can lose more than that, and owes the fee and the dividends while waiting.',
    coach: [
      { do: 'Open a company that you think costs too much.', help: 'Stocks, then any name you do not own.', go: ['stocks'], done: { page: 'company', param: (p, S) => listed(p, S) && !(S.ents.P.port.eq[p]?.q > 0) } },
      { do: 'Press Short.', help: 'The button says Sell if you own the shares. Then it is only a sale. Pick another company.', where: { page: 'company' }, ahead: true, done: { sheet: 'short' } },
      { do: small, help: 'A short that goes wrong grows by itself. That is the reason to begin small.', in: 'short', done: { sheet: 'short', when: (S, { at }) => at?.q > 0 && at.cost <= little(S) } },
      { do: 'Find “Fee for the borrowed shares”.', help: 'It is a rate a year, and what that comes to in money. A crowded short costs much more.', in: 'short', tap: 'Found it' },
      { do: 'Sell it short, or shut the ticket.', help: 'If you do, you are offered a call that puts a ceiling on the loss. To get out later, open the company and press Buy.', in: 'short', done: { holds: 'short' } }],
  },
  // ---------------------------------------------------------------- 13
  'calls-and-puts': {
    codex: ['call-option', 'put-option', 'option-premium'],
    example: (S) => { const x = pick.optioned(S, lively); return x && { ...near(S, x.c), mine: x.mine }; },
    made: { name: 'Example & Sons', s: 50, k: 50, C: 3, P: 2.8, days: 65, date: 'a day three months off' },
    screens: [
      { kind: 'idea', h: 'A right, and not a duty', text: ['You like a house but are not sure. For a little money the owner holds it for three months at today’s price. If prices jump, you buy it cheaply. If they sink, you walk away, and that little is all you lose.', 'A call is that for shares: the right to buy at a set price. A put is the right to sell at one.'] },
      { kind: 'real', h: (x) => `Two rights over ${x.name}`, text: (x) => `Each lasts until ${x.date} and covers 100 shares. The set price is called the strike. What you pay for the right is the premium, and you do not get it back.`,
        pic: (x) => sums([['', 'A share today', px(x.s)], ['', 'The strike', px(x.k)], ['', 'A call: may buy 100 shares at the strike', usd(100 * x.C), 'call-option'], ['', 'A put: may sell 100 shares at the strike', usd(100 * x.P), 'put-option']]) },
      { kind: 'move', h: 'On its last day', move: { label: 'The share on that day', range: (x) => [x.s * .6, x.s * 1.5, x.s / 200], start: (x) => x.s * 1.2, fmt: px },
        text: (x, v) => { const c = calls(x.k, x.C, v), p = puts(x.k, x.P, v), u = (z) => ahead(z, usd); return `${v > x.k ? `The call lets you buy at ${px(x.k)} what sells for ${px(v)}` : 'Nobody uses a call to pay more than the market does, so it is worth nothing'}. After the premium you are ${u(c)}. With the put you are ${u(p)}${p <= -100 * x.P + 1e-6 ? ', and that is as bad as it gets' : ''}.`; },
        pic: (x, v) => { const X = [...steps(x.s * .6, x.s * 1.5, 40), x.k].sort((a, b) => a - b); return line({ series: [{ name: 'One call', y: X.map((s) => calls(x.k, x.C, s)) }, { name: 'One put', y: X.map((s) => puts(x.k, x.P, s)) }], x: X, numx: true, xf: px, yf: usd, h: 230, hm: 200, refs: [{ y: 0, label: 'Even' }], vrefs: [{ x: v, label: px(v) }], label: 'What one call and one put make or lose on their last day' }); }, after: 'Sold before the last day, either would fetch at least what it is worth if used, and usually more. There is still time for things to change.' },
      { kind: 'more', h: 'And whoever sold it to you', text: ['For every right there is somebody with a duty. They kept your premium, and have to go through with it if you wish. They win a little, often, and now and then lose a great deal, as insurers do.', 'You can be that somebody here too. If a ticket then says “No limit” under what you can lose, it means it.'] },
      { kind: 'ask', h: 'Right, but by how much?', text: 'You paid $3 a share for a call with a strike of $55. On its last day the share stands at $57. How did you do?', ask: [
        { t: 'You made $2 a share', why: 'The right is worth $2: it lets you pay $55 for something that sells for $57. But the right cost $3.' },
        { t: 'You lost $1 a share', ok: true, why: 'It is worth $2 and it cost $3. The share has to pass $58 before the buyer is ahead. Being right about the direction is not enough.' },
        { t: 'You lost all $3', why: 'Only if the share had ended at $55 or lower. As it is, the right to buy at $55 is worth $2.' }] }],
    keep: 'Whoever buys an option can lose the premium and no more. Whoever sells one collects it, and carries the rest.',
    coach: [
      { do: 'Open Options.', help: 'It begins with the index, which is all the shares together. Change picks a single company.', go: ['options'], done: { page: 'options' } },
      { do: say('up', 'It rises'), help: 'It is on the view called Ideas. The desk then prices a few ways of being right about that.', where: { page: 'options' }, done: { page: 'options', when: () => peek('opt').tab === 'ideas' && peek('opt').view === 'up' } },
      { do: 'Open the card “Buy a call”.', help: 'The small drawing on it is the line from the lesson: flat on the left, rising on the right.', where: { page: 'options' }, done: { sheet: 'option', when: (S, { at }) => at?.legs?.length === 1 && at.legs[0].cp === 'C' && at.legs[0].q > 0 } },
      { do: 'Compare “You pay” with “Most you can lose”.', help: 'For a buyer they are the same, give or take a cent. Then look at “Chance of profit”. Cheap options are cheap for a reason.', in: 'option', tap: 'Compared' },
      { do: 'Drag Price to the right, then Day to the left.', help: 'Day begins at the last one. Further left there is time to go, and the call is worth more. The difference is what waiting takes away.', in: 'option', tap: 'Tried it' },
      { do: 'Set one contract and buy it, or shut the ticket.', help: 'If you buy, it is kept under Book, on the Options page.', in: 'option', done: { holds: 'opt' } }],
  },
  // ---------------------------------------------------------------- 14
  'option-price': {
    codex: ['implied-volatility', 'theta', 'protective-put'],
    example: (S) => { const x = pick.optioned(S, lively); return x && { ...near(S, x.c), mine: x.mine, n: x.mine ? x.q : .001 }; }, // n: his own shares, or a thousand of them
    made: { name: 'Example & Sons', s: 50, k: 50, mid: 2.86, days: 65, date: 'a day three months off', T: .25, iv: .3, n: .001, val: (t, v) => D.optVal('P', 50, 50, t, .03, .01, v) },
    screens: [
      { kind: 'idea', h: 'Priced like insurance', text: ['A year’s insurance costs more than a month’s, and a house by a river more than one on a hill. Options are priced the same way.', 'For a given strike, two things make one dear: the time it has left, and how far the price tends to swing, which is called volatility. Whether you will be right is not in the price. Nobody knows yet.'] },
      { kind: 'real', h: (x) => `Insuring ${x.name}`, text: (x) => `This put is the right to sell at ${px(x.k)} until ${x.date}, however far the share has fallen. Its price allows for swings of ${pct(x.iv, 0)} a year.`,
        pic: (x) => sums([['', 'A share today', px(x.s)], ['', 'The put, for one share', px(x.mid), 'option-premium'], ['=', 'Of the share’s price', pct(x.mid / x.s)], ['', 'Trading days it lasts', num(x.days)], ['', 'Swings it allows for, a year', pct(x.iv, 0), 'implied-volatility']]), after: 'The desk charges a buyer a little more than this, and pays a seller a little less. That is how it eats.' },
      { kind: 'move', h: 'Make the share calmer, or wilder', move: { label: 'Swings a year', range: (x) => [.05, Math.max(.8, Math.min(1.6, x.iv * 1.8)), .01], start: (x) => x.iv, fmt: (v) => pct(v, 0) },
        text: (x, v) => { const a = x.val(x.T, v), b = x.val(x.T / 2, v), z = x.val(0, v); return [`With swings of ${pct(v, 0)} a year the put costs ${px(a)} a share.${Math.abs(v - x.iv) < .006 ? ' That is today. Move the slider.' : ''}`, `Now follow the line. If the share stands still, the first half of the put’s life takes ${two(a - b)} off it and the second half ${two(b - z)}.${b - z > (a - b) * 1.1 ? ' Waiting costs most at the end.' : ''}`]; },
        pic: (x, v) => { const X = steps(0, x.days, 40), top = x.val(x.T, Math.max(.8, Math.min(1.6, x.iv * 1.8))); return line({ series: [{ name: 'The put, if the share stands still', y: X.map((d) => x.val(Math.max(0, x.T * (1 - d / x.days)), v)), area: true }], x: X, numx: true, ymin: 0, ymax: top * 1.04, xf: (d) => (d < .5 ? 'Today' : `Day ${num(d)}`), yf: px, h: 210, hm: 180, label: 'What the put is worth on each day if the share does not move' }); } },
      { kind: 'real', h: 'What the insurance does', text: (x) => `${x.mine ? 'Your' : 'Take'} ${x.n < .1 ? num(x.n * 1e6) : shs(x.n)} shares until ${x.date}, with a put for each and without. With them the most you can lose is ${cash(x.n * (x.s - x.k + x.mid))}. For that you pay ${cash(x.n * x.mid)}, whatever happens.`,
        pic: (x) => { const X = [...steps(x.s * .5, x.s * 1.4, 36), x.k].sort((a, b) => a - b); return line({ series: [{ name: 'Shares alone', y: X.map((p) => x.n * (p - x.s)) }, { name: 'Shares and puts', y: X.map((p) => x.n * (Math.max(p, x.k) - x.s - x.mid)) }], x: X, numx: true, xf: px, yf: cash, h: 230, hm: 200, refs: [{ y: 0, label: 'Even' }], label: 'Gain or loss at each share price, with the puts and without' }); } },
      { kind: 'ask', h: 'Good news, and a loss', text: 'You buy a call the day before results. The results are good and the share goes up 1%. Your call is worth less than you paid. Why?', ask: [
        { t: 'The answer is out', ok: true, why: 'Everybody knew the day, so the price of the option allowed for a jump. The jump came, and it was a small one. There is nothing left to be nervous about, and nervousness was most of what you paid for.' },
        { t: 'Calls fall when the share rises', why: 'By itself a rise lifts a call. Something larger was taken away at the same time: the uncertainty about the results.' },
        { t: 'One day’s time has gone', why: 'That is part of it, and usually the small part. The large part is that nobody wonders about the results any more.' }] }],
    keep: 'An option costs more the longer it lasts and the wilder the share. You pay for not knowing, and never for being right.',
    coach: [
      { do: 'Open Options, on a company you own if you own one.', help: 'Change picks the company. The index will do as well.', go: ['options'], done: { page: 'options' } },
      { do: 'Open the view called Volatility.', help: 'It is one of the tabs under the price.', where: { page: 'options' }, done: { page: 'options', tab: ['opt', 'vol'] } },
      { do: 'Compare Implied with Actual.', help: 'Implied is how much swinging the options charge for. Actual is how much there has been lately. Dear means that they charge for more.', where: { page: 'options' }, tap: 'Compared' },
      { do: (S) => `Open a put. Go to Ideas. ${say('down', 'It falls')(S)} Then open “Buy a put”.`, help: 'If you hold the shares, “Hedge it” at the top is quicker, and sizes it for you.', where: { page: 'options' }, done: { sheet: ['option', 'hedge'], when: (S, { at }) => (at?.X ? !!at.X.long : at?.legs?.length === 1 && at.legs[0].cp === 'P' && at.legs[0].q > 0) } },
      { do: 'Find what it costs, and what you could then lose.', help: 'On the ordinary ticket there is also “Each day that passes”: what waiting takes.', in: ['option', 'hedge'], tap: 'Found them' },
      { do: 'Buy it if you wanted the insurance anyway. Otherwise shut the ticket.', help: 'Most insurance is wasted money. That is what one hopes for.', in: ['option', 'hedge'], done: { holds: 'opt' } }],
  },
  // ---------------------------------------------------------------- 15
  futures: {
    codex: ['futures-contract', 'futures-curve', 'contango', 'initial-margin'],
    example: (S) => { const own = S.ents.P.port.fut[0], up = (c) => D.futMark(S, c, S.day + DAYS_YR) / S.cmd[c].px - 1, c = own ? own.c : CMD_IDS.filter((i) => S.cmd[i]?.px > 0).sort((a, b) => Math.abs(up(b)) - Math.abs(up(a)))[0]; if (!c) return null; const C = CMD[c], f = D.futList(S, c).reduce((a, b) => (Math.abs(b.T - .4) < Math.abs(a.T - .4) ? b : a)), X = steps(0, 1, 26);
      return { name: C.name, mine: !!own, c, unit: UNIT[C.unit][0], units: UNIT[C.unit][1], size: C.size, spot: S.cmd[c].px, yr: D.futMark(S, c, S.day + DAYS_YR), px: f.px, date: fmtDate(S, f.exp), not: f.notional, margin: f.margin, X, Y: X.map((t) => D.futMark(S, c, S.day + t * DAYS_YR)) }; },
    made: { name: 'Crude Oil', c: 'CL', unit: 'barrel', units: 'barrels', size: 1000, spot: 70, yr: 77, px: 73, date: 'a day five months off', not: .073, margin: .0073, X: steps(0, 1, 26), Y: steps(70, 77, 26) },
    screens: [
      { kind: 'idea', h: 'A price now, for something later', text: ['A baker needs wheat in June and dislikes surprises. A farmer will have wheat in June, and dislikes them too. So they fix June’s price today. That is a future.', 'Neither pays yet. Each leaves a deposit, called margin. Every evening the two look at the price again, and whoever it moved against pays the other the difference.'] },
      { kind: 'real', h: (x) => `${x.name}, today and later`, text: (x) => { const y = x.yr / x.spot - 1, a = `${deliv(x.c, x.spot)} a ${x.unit} today, ${deliv(x.c, x.yr)} for delivery in a year.`; return Math.abs(y) < .01 ? [a, 'Almost flat. The market will sell it to you later for about what it costs now. That is a price, and not a forecast.'] : y > 0 ? [a, `The later price is ${pct(y)} higher, which is called contango. ${y < .08 ? 'Somebody stores it for you and waits to be paid.' : 'A little of that is storage and interest. The rest says that people think today’s price is too low to last.'} If ${x.name.toLowerCase()} stands still, the future sinks towards today’s price, and a buyer loses.`] : [a, `The later price is ${pct(-y)} lower, which is called backwardation${y > -.08 ? ': people need it now, and pay extra not to wait.' : '. Some of that is people who need it now, and pay not to wait. The rest says that people think today’s price is too high to last.'} If ${x.name.toLowerCase()} stands still, the future climbs towards today’s price, and a buyer gains.`]; },
        pic: (x) => line({ series: [{ name: 'Price for delivery', y: x.Y }], x: x.X, numx: true, xf: (t) => (t < .02 ? 'Today' : `${num(t * 12)} months`), yf: (v) => deliv(x.c, v), h: 210, hm: 180, refs: [{ y: x.spot, label: 'Today' }], label: 'The price for delivery at each date over the coming year' }), after: (x) => `${CMD[x.c].seas && turns(x.Y) ? 'The bumps are the seasons. Everybody knows about them, so they are in the price already.' : 'The curve is what people will trade at. Nobody promises that the price gets there.'}${x.yr / x.spot - 1 > .08 ? ' In life, where a thing is easily stored, the gap cannot grow much beyond what storing it costs. The game is looser about that.' : ''}` },
      { kind: 'move', h: 'A small deposit on a large thing', move: { label: 'The price moves', range: () => [-.3, .3, .01], start: () => -.05, fmt: (v) => spct(v, 0) },
        text: (x, v) => { const g = v * x.not, r = Math.abs(g) / x.margin; return [`One contract to buy ${num(x.size)} ${x.size === 1 ? x.unit : x.units} on ${x.date}, at ${deliv(x.c, x.px)}. You did not pay for them. You left a deposit.`, Math.abs(v) < .004 ? 'Nothing has moved, so nobody pays anybody.' : `${pct(Math.abs(v), 0)} ${v > 0 ? 'up' : 'down'} is ${cash(Math.abs(g))} ${v > 0 ? 'to' : 'from'} you, or ${pct(r, 0)} of the deposit.${v < 0 && r > 1 ? ' It is gone, and you owe more.' : v < 0 ? ' The broker wants it topped up.' : ''}`]; },
        pic: (x, v) => sums([['', 'Worth of one contract, at that price', cash(x.not), 'futures-contract'], ['', 'Your deposit', cash(x.margin), 'initial-margin'], ['=', v < 0 ? 'You pay' : 'You are paid', cash(Math.abs(v * x.not))]]) },
      { kind: 'more', h: 'Right, and out of cash', text: ['An oil company sells futures to fix its price. Then oil jumps. Its oil is worth more, but that money comes when the oil is sold. The loss on the futures is due tonight.', 'Nothing is wrong with the hedge. The company still has to find the cash, and some have failed over exactly that. Keep more ready than the deposit.'] },
      { kind: 'ask', h: 'Nothing happened', text: 'You buy oil at $80 for delivery in a year, while oil today is $70. A year goes by, and oil is still $70. How did you do?', ask: [
        { t: 'Even: the price never moved', why: 'Today’s price did not. Your contract did: it came down from $80 to meet it, a little every month.' },
        { t: 'You lost $10 a barrel', ok: true, why: 'On its last day a future is worth the price of that day, which is $70. You had agreed to pay $80. Waiting was not free, and the curve told you so on the first day.' },
        { t: 'You have barrels at $80 to get rid of', why: 'A real contract can end that way. Here all of them end in cash. Either way you are $10 a barrel worse off.' }] }],
    keep: 'A future costs a deposit and moves like the whole thing. The curve is what waiting costs, or pays, if the price stands still.',
    coach: [
      { do: 'Open Commodities, and tap one.', help: 'Contango or Backwardated on a card says which way its curve slopes.', go: ['commodities'], done: { page: 'commodities', param: (p) => !!CMD[p] } },
      { do: 'Open the view called Futures.', help: 'It is one of the tabs under the price.', where: { page: 'commodities', param: true }, done: { page: 'commodities', tab: ['cmd', 'curve'] } },
      { do: 'Read the sentence above the curve.', help: 'It says what a buyer pays for waiting, or is paid, if the price stands still.', where: { page: 'commodities', param: true, tab: ['cmd', 'curve'] }, tap: 'Read it' },
      { do: 'Press Buy futures.', help: 'That opens a ticket. Nothing happens until its last button.', where: { page: 'commodities', param: true, tab: ['cmd', 'curve'] }, done: { sheet: 'future' } },
      { do: 'Compare what the order controls with “Margin needed”.', help: 'Then see “If it falls 10%”. The smaller the deposit, the less it takes to lose all of it.', in: 'future', tap: 'Compared' },
      { do: 'Take one contract, or shut the ticket.', help: 'If you take one, watch your cash: the gain or loss is paid in every evening.', in: 'future', done: { holds: 'fut' } }],
  },
};
