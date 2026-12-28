// What the trading pages and their tickets say, in plain words. The shape is in docs/LEARN.md; pages.js has the pattern.
// A figure is worked out by the same engine call as the page's own and has to stand on it, to the letter: test/learn-trading-deals.test.mjs goes through the tabs.
import { G, peek } from '../ui/kit.js';
import * as D from '../engine/derivs.js';
import { account } from '../engine/market.js';
import { ent, groupOf } from '../engine/ledger.js';
import { swapRate } from '../engine/valuation.js';
import { cmdFan } from '../analytics/forecast.js';
import { STOCK_LINES } from './pages.js';
import { deliv, UNIT } from './trading.js';
import { CMD, CMD_IDS } from '../data/industries.js';
import { money, pct, spct, px, num, bps, sum, DAYS_YR } from '../engine/util.js';

// ---------- commodities ----------
const back = (a, n) => (a?.length > 1 ? a[Math.max(0, a.length - 1 - n)] : null), low = (c) => CMD[c].name.toLowerCase();
const read = (S, c) => { const q = S.cmd[c], b = back(q.pd, 65); return { c, px: q.px, q: b ? q.px / b - 1 : 0, y1: D.futMark(S, c, S.day + DAYS_YR) / q.px - 1 }; };
const slope = (y) => (y > .01 ? 'contango' : y < -.01 ? 'backwardation' : 'futures-curve');
const waiting = (y) => (y > .01 ? 'Delivery in a year costs more than today. That is contango: if the price stands still, a buyer of futures loses that much while he waits.' : y < -.01 ? 'Delivery in a year costs less than today. That is backwardation: if the price stands still, a buyer of futures gains that much while he waits.' : 'Delivery in a year costs about what it costs today, so waiting is free.');
const ONE = {
  price: (S, c, r) => [
    { k: 'Three months', v: spct(r.q), say: `How far the price has moved in a quarter. ${Math.abs(r.q) > .12 ? 'That is a good deal, even here.' : 'For a commodity that is an ordinary walk.'}` },
    { k: 'Futures, a year out', v: deliv(c, D.futMark(S, c, S.day + DAYS_YR)), term: slope(r.y1), say: waiting(r.y1) },
    { k: 'Volatility, implied', v: pct(D.atmVol(S, { t: 'cmd', id: c }, .25)), term: 'implied-volatility', say: 'How far people expect it to swing, read off what they pay for options. Two years in three it should end within that much of where it began.' }],
  curve: (S, c, r) => { const f = D.futList(S, c)[0]; return [
    Math.abs(r.y1) >= .01 && { k: r.y1 > 0 ? 'A year out, more than today by' : 'A year out, less than today by', v: pct(Math.abs(r.y1)), term: slope(r.y1), say: waiting(r.y1) },
    { k: 'The nearest contract', v: deliv(c, f.px), say: 'What you would agree on now for the first delivery on the list. The nearer the day, the closer this is to today’s price.' },
    { k: 'Its margin, for one', v: money(f.margin), term: 'initial-margin', say: `The deposit on one contract, which controls ${money(f.notional)} of ${low(c)}. It is no limit on what you can lose.` }].filter(Boolean); },
  fan: (S, c) => { const st = peek('cmd'), F = cmdFan(S, c, { years: st.yrs || 2, scenario: st.sc || null }); return !F.ok ? [] : [
    { k: 'Chance that it stands higher', v: pct(F.pUp, 0), say: `In how many of a thousand imagined futures it ends above today’s price, ${num(st.yrs || 2)} year${st.yrs === 1 ? '' : 's'} on.` },
    { k: 'Futures against the average path', v: spct(F.vs, 0), term: 'futures-curve', say: F.vs > .04 ? 'The market asks more for later delivery than the average of those futures. On this model’s view, that is dear.' : F.vs < -.04 ? 'The market asks less for later delivery than the average of those futures. On this model’s view, that is cheap.' : 'The market and the model agree, so there is nothing here to bet on.' }]; },
  who: (S, c, r) => [{ k: 'Price today', v: deliv(c, r.px), say: `For one ${UNIT[CMD[c].unit][0]}. The lists say what a rise of 10% from here would do to a year of each company’s EBITDA, its profit before interest, tax and wear.` }],
};
const FORONE = { price: (c) => `Where ${low(c)} has been, where it stands, and whom that helps or hurts.`, curve: (c) => `What ${low(c)} costs for delivery later. You can fix one of those prices today, with a deposit.`, fan: (c) => `Where the price might go. It is a model drawing a thousand futures, and not a promise about any of them.`, who: (c) => `The companies that sell ${low(c)} or live off it, and how much a move in the price matters to them.` };
const FIRSTONE = { price: 'The curve line under Where it stands. It tells you what holding on costs, or brings, if the price stands still.', curve: '“Roll a year” on the contracts: what a buyer gains or pays over a year if the price stands still. A minus works against a buyer and for a seller.', fan: 'The width of the bands, before the line in the middle. The width is how little anybody knows.', who: 'The percentages at the top of the list. If you hold one of those companies, you hold some of this price as well.' };

// ---------- options ----------
const uOf = (S, p) => D.undOf(S, p || 'idx'), quote = (u, x) => (u.t === 'idx' ? num(x, x < 2000 ? 1 : 0) : u.t === 'cmd' ? deliv(u.id, x) : px(x)), called = (S, u) => (u.t === 'idx' ? 'the index' : D.undName(S, u));
const tape = (S, u) => (u.t === 'eq' ? S.cos[u.id].pd : u.t === 'cmd' ? S.cmd[u.id].pd : S.idxd || []);
const swung = (y, n = 65) => { const a = (y || []).slice(-n - 1); if (a.length < 12) return null; const r = a.slice(1).map((v, i) => Math.log(v / a[i])).filter(isFinite), m = sum(r) / r.length; return Math.sqrt(sum(r, (v) => (v - m) ** 2) / (r.length - 1) * DAYS_YR); };
const cell = (u, x) => (u.t === 'cmd' && x < 10 ? num(x, x < 1 ? 4 : 3) : num(x, x >= 1000 ? 0 : x >= 100 ? 1 : 2)); // a price as the chain prints it
const spot = (S, u) => ({ k: u.t === 'idx' ? 'The index' : 'Price now', v: quote(u, D.spotOf(S, u)), say: u.t === 'idx' ? 'All the listed shares together, as one number. An option on it is a bet on the market, or insurance against it.' : 'Everything below is a right to buy or to sell at some price near this one.' });
const whose = () => { const st = peek('opt'), S = G.S; return st.who && (st.who === 'P' || groupOf(S, 'P').includes(st.who)) ? st.who : G.as(); };
const OPT = {
  ideas: (S, u, st) => { const f = D.surface(S, u, (st.exp - S.day) / DAYS_YR), sd = f.atm * Math.sqrt((st.exp - S.day) / DAYS_YR), rv = swung(tape(S, u)); return [spot(S, u),
    { k: 'The move the options allow for', v: pct(sd, 0), say: 'Up or down, by the date chosen. Two times in three it should end within that. The third time is why people pay for options.' },
    { k: 'Implied volatility', v: pct(f.atm), term: 'implied-volatility', say: `The same thing as a rate a year. ${rv ? `The price has lately been swinging at ${pct(rv)}, so options are ${f.atm > rv * 1.25 ? 'dear' : f.atm < rv * .85 ? 'cheap' : 'priced about in line'} by that measure.` : 'It has not traded long enough to compare.'}` }]; },
  chain: (S, u, st) => { const C = D.chain(S, u, st.exp), r = C?.rows.length && C.rows.reduce((a, b) => (Math.abs(b.k - C.spot) < Math.abs(a.k - C.spot) ? b : a)), out = [spot(S, u)]; if (!r || C.closed || (st.cols || 'px') !== 'px') return out; const at = `${u.t === 'idx' ? '' : '$'}${num(r.k, Number.isInteger(r.k) ? 0 : 2)}`;
    return [...out, { k: `Ask, for the ${at} call`, v: cell(u, r.C.ask), term: 'call-option', say: `What the right to buy at ${at} costs, for one unit. A contract covers ${num(C.mult)} of them, so it costs ${money(r.C.ask * C.mult / 1e6)}.` }, { k: `Ask, for the ${at} put`, v: cell(u, r.P.ask), term: 'put-option', say: `What the right to sell at ${at} costs. The bid beside each ask is lower: that is what you get if you sell one.` }]; },
  vol: (S, u) => { const v = D.volSurface(S, u), n = v.find((e) => e.exp - S.day >= 55) || v[0], rv = swung(tape(S, u)); return [
    { k: 'Implied, three months', v: pct(n.atm), term: 'implied-volatility', say: 'How far the price is expected to swing, as a rate a year. It is read off what people pay for options.' },
    rv && { k: 'Actual, last quarter', v: pct(rv), say: `How far it did swing. ${n.atm > rv * 1.25 ? 'Options charge well above that: dear, unless something is coming.' : n.atm < rv * .85 ? 'Options charge less than that: cheap, unless it is about to calm down.' : 'Options charge about that.'}` }].filter(Boolean); },
  book: (S) => { const w = whose(), R = D.derivBook(S, w).filter((r) => r.kind === 'opt'); if (!R.length) return []; const th = sum(R, (r) => r.theta); return [
    { k: 'Gain on open options', v: money(sum(R, (r) => r.pnl)), say: 'What they would fetch at the middle price, against what you paid. Selling costs a little more than that.' },
    { k: 'Each day that passes', v: money(th), term: 'theta', say: th < 0 ? 'What waiting takes from you, if nothing else changes. It grows as the last day comes near.' : 'What waiting brings you, if nothing else changes. You are the insurer.' },
    { k: 'Derivatives margin', v: money(D.derivMargin(S, ent(S, w))), term: 'margin-account', say: 'What the broker keeps aside of your account because of these.' }]; },
};
const FOROPT = { ideas: (n) => `Bets on ${n} with a known price. Say what you think will happen, and the desk builds two or three ways to be paid if you are right.`, chain: (n) => `Every option there is on ${n}, by strike, which is the price you may buy or sell at. Calls are on the left, puts on the right.`, vol: (n) => `What people think of how far ${n} may swing. It says nothing about which way.`, book: () => 'The options you have open, and what moves them.' };
const FIRSTOPT = { ideas: 'What do you think will happen, and by when. Being right too late pays nothing.', chain: 'The line that says Price now. Calls above it are not worth using today, and cost less for that reason. Puts are the other way about.', vol: 'Implied against Actual. An option is dear or cheap by that, and not by how many dollars it costs.', book: 'Next expiry. On that day an option is worth what it is worth if used, and often that is nothing.' };

// ---------- swaps ----------
const SWP = {
  desk: (S) => [
    { k: 'Insuring forty junk borrowers', v: bps(D.cdxSpread(S)), term: 'credit-default-swap', say: `A bp is a hundredth of a per cent, so covering them costs ${pct(D.cdxSpread(S))} of the sum a year. The cover pays when weak companies fail.` },
    { k: 'A fixed rate for five years', v: pct(swapRate(S, 5), 2), term: 'interest-rate-swap', say: `What you would pay to have a loan’s changing interest made steady. The changing rate is ${pct(S.mac.short, 2)} today.` },
    { k: 'The pace priced into the index', v: pct(Math.sqrt(D.fairVar(S, .5))), term: 'variance-swap', say: 'How fast the market would have to move, as a rate a year, before a bet on turbulence pays.' }],
  book: (S) => { const R = ['P', ...groupOf(S, 'P')].flatMap((e) => (ent(S, e).port.swp.length ? D.derivBook(S, e).filter((r) => !['opt', 'fut'].includes(r.kind)) : [])); return !R.length ? [] : [
    { k: 'Worth now', v: money(sum(R, (r) => r.mv)), say: 'What you would be paid, or pay, to end them all today, before the cost of getting out.' },
    { k: 'Gain since opening', v: money(sum(R, (r) => r.pnl)), say: 'That, together with everything paid and received on the way.' },
    { k: 'Margin posted', v: money(sum(R, (r) => r.margin)), term: 'initial-margin', say: 'Your deposits. They come back at the end, less what you have lost.' }]; },
  cds: (S) => [{ k: 'Junk index, 5 years', v: bps(D.cdxSpread(S)), term: 'credit-default-swap', say: `The yearly price of insuring forty weak borrowers at once: ${pct(D.cdxSpread(S))} of the sum insured. When people are frightened it doubles.` }],
};
const FORSWP = { desk: 'Contracts with a bank, in which one side pays for a risk and the other takes it. No shares or bonds change hands.', book: 'The contracts you have open with the desk.', cds: 'What it costs to insure the debt of each company. It is the market’s opinion of who will not pay.' };
const FIRSTSWP = { desk: 'Which of these answers for something you already have. A swap that answers for nothing is a bet, and there are cheaper ways to bet.', book: 'Worth now, and beside it what each contract costs or earns a year.', cds: 'The names at the top. Then ask whether you own shares in one of them: shareholders are paid after everybody who is insured here.' };
const tabOf = (key, map, or) => { const t = peek(key).tab; return map[t] ? t : or; };

export const PAGES_TRADING = [
  { page: 'commodities', when: (S, p) => !!p && !!S.cmd[p], title: (S, p) => CMD[p].name, for: (S, p) => FORONE[tabOf('cmd', ONE, 'price')](p), figures: (S, p) => ONE[tabOf('cmd', ONE, 'price')](S, p, read(S, p)), first: () => FIRSTONE[tabOf('cmd', ONE, 'price')], lessons: ['futures', 'option-price'] },
  { page: 'commodities', when: (S, p) => !p, title: 'Commodities', for: 'The prices of things that are dug up, pumped or grown. They decide what some companies earn and what others pay.',
    figures: (S) => { const R = CMD_IDS.map((c) => read(S, c)), t = [...R].sort((a, b) => Math.abs(b.q) - Math.abs(a.q))[0], s = [...R].sort((a, b) => Math.abs(b.y1) - Math.abs(a.y1))[0]; return [
      { k: `${CMD[t.c].name}, in three months`, v: spct(t.q), say: 'The largest move of all fourteen. Its card says whom that helps and whom it hurts.' },
      { k: `${CMD[t.c].name} today`, v: deliv(t.c, t.px), say: `The price of one ${UNIT[CMD[t.c].unit][0]}, for delivery now.` },
      Math.abs(s.y1) > .01 && { k: `${CMD[s.c].name}, a year out`, v: spct(s.y1, 0), term: slope(s.y1), say: `The steepest curve. ${waiting(s.y1)}` }].filter(Boolean); },
    first: 'The line “Helps” and “Hurts” on each card. You may have an opinion about copper already, by way of a company you own.', lessons: ['futures'] },
  { page: 'options', when: (S, p) => { const u = uOf(S, p); return !!u && !(u.t === 'eq' && ['dead', 'private'].includes(S.cos[u.id].status)); }, title: (S, p) => `Options on ${called(S, uOf(S, p))}`, for: (S, p) => FOROPT[tabOf('opt', OPT, 'ideas')](called(S, uOf(S, p))),
    figures: (S, p) => { const u = uOf(S, p), t = tabOf('opt', OPT, 'ideas'), st = { exp: D.expiries(S).find((d) => d - S.day >= 55), ...peek('opt') }; return D.listed(S, u) && t !== 'book' ? [spot(S, u)] : OPT[t](S, u, st); }, first: (S, p) => { const t = tabOf('opt', OPT, 'ideas'); return D.listed(S, uOf(S, p)) && t !== 'book' ? 'Another name. Nobody writes new options on this one.' : FIRSTOPT[t]; }, lessons: ['calls-and-puts', 'option-price'] },
  { page: 'swaps', title: 'Swaps', for: () => FORSWP[tabOf('swaps', SWP, 'desk')], figures: (S) => SWP[tabOf('swaps', SWP, 'desk')](S), first: () => FIRSTSWP[tabOf('swaps', SWP, 'desk')], lessons: ['credit-spread', 'price-and-yield'] },
];

// ---------- the tickets ----------
const mine = (x) => (x.as === 'P' ? 'you' : 'it'), nw = (S) => Math.max(account(S, 'P').nw, 1e-9), after = [/free collateral after$|^Free collateral after$/, 'What is left in the account that is not spoken for. It is what a bad day is paid out of.', 'margin-account'];
// On a short sale these lines of the stock ticket mean something else, or need saying differently
const SHORT = [
  [/^(Average price|Expected average)$/, (v, x) => `What a borrowed share is sold for, on average. Selling presses on the price, so it ends a little under the ${px(x.px)} on the screen.`, 'price-impact'],
  [/^(Proceeds, less commission|Expected proceeds)$/, 'The cash you get for shares that are not yours. It sits in your account beside a debt of the same size, so you are no richer for it.', 'short-selling'],
  [/^Fee for the borrowed shares$/, 'What whoever lent them charges, for as long as you owe them. It rises when many people want to borrow the same ones.', 'short-selling'],
  [/^Cushion/, 'About what you can lose before the broker asks for money. On a short the loss has no end, so leave this wide.', 'margin-account'],
  [/margin call/, 'A rise this large would bring one. Then you find money in three trading days, or the shares are bought back for you, at whatever they cost by then.', 'margin-call'],
  [/^Starts at$/, 'The price that your gains and losses are counted from. You are paid for every fall below it, and pay for every rise.', 'total-return-swap'],
  [/^Exposure$/, 'How much stock you win or lose on. The bank does the borrowing and the selling.', 'total-return-swap'],
  [/^(Costs to carry|Pays you), a year$/, 'What it costs or earns you a year to keep this open: interest one way, and the bank’s fee for borrowing the shares the other.'],
];
const strike = (x) => x.legs?.[0], buys = (x) => x.legs?.every((l) => l.q > 0), owes = (x) => x.legs?.some((l) => l.q < 0);
export const SHEETS_TRADING = {
  short: { title: 'This ticket, line by line',
    for: (S, x) => `You would sell shares of ${x.c.name} that you do not own. They are borrowed, and you owe them until you buy them back. You gain if the price falls.`, lines: [...SHORT, ...STOCK_LINES],
    first: (S, x) => { const part = x.cost / nw(S); return `What happens if you are wrong. This is ${part < .001 ? 'less than 0.1%' : pct(part, part < .1 ? 1 : 0)} of what you are worth. If the price doubled you would lose all of that, and the price need not stop there.`; }, lessons: ['selling-short', 'calls-and-puts'] },
  option: { title: 'This ticket, line by line',
    for: (S, x) => { const l = strike(x); return x.shares ? 'Options and the shares that are already there, taken as one thing. The figures count both together.' : x.legs?.length > 1 ? 'Several options bought and sold as one trade. Some pay for the others, and the figures are for all of them together.' : l.q > 0 ? `You would buy a ${l.cp === 'C' ? 'call, the right to buy' : 'put, the right to sell'} at a set price until a set day. You need not use it.` : `You would sell a ${l.cp === 'C' ? 'call' : 'put'}. You are paid now, and in return you have to ${l.cp === 'C' ? 'sell' : 'buy'} at the set price if the other side wants it.`; },
    lines: [
      [/^You pay$/, (v, x) => (owes(x) ? 'What it costs, after what the options you sell bring in.' : 'The premium, with commission. You do not get it back; you may get more than it back.'), 'option-premium'], [/^You collect$/, (v, x) => (x.legs?.every((l) => l.q < 0) && !x.shares ? 'What you are paid today. It is yours to keep, and it is all that the trade can ever pay you.' : 'What you are paid today. It is yours to keep. What the trade makes in the end depends on the price as well.')],
      [/^Most you can lose$/, (v, x) => (/No limit/.test(v) ? 'There is a price, somewhere above, at which this costs you more than you have.' : buys(x) && !x.shares ? 'The whole premium, if the option is worth nothing on its last day. That happens often.' : 'The worst ending there is, by the last day, commission included.')],
      [/^Most you can make$/, (v) => (/No limit/.test(v) ? 'Nothing caps it on paper. How likely a large gain is, the next line says better.' : 'The best ending there is. Compare it with the worst, and with the odds.')],
      [/^Chance of profit$/, 'How often this ends ahead by any amount at all, if prices move as the options allow for. A high chance usually comes with a small gain and a large loss.'],
      [/^Collateral this ties up$/, 'How much of your account is set aside for it. For something you buy, that is the price of it.', 'margin-account'], after,
      [/^Paid away in spread and size$/, 'What you lose to the dealer the moment you trade: a buyer pays above the middle price, a seller gets less. Large orders cost more.'],
      [/^If the price rises 1%/, 'What a rise of one in a hundred does to it today. It is how much of the shares this feels like.', 'delta'], [/^Each day that passes$/, (v) => (/−/.test(v) ? 'What waiting takes from you, all else the same. It grows as the last day comes near.' : 'What waiting brings you, all else the same. It is your pay for the risk.'), 'theta'],
      [/^Each point of volatility$/, 'What changes if people become a little more nervous. Whoever owns options likes nerves.', 'vega']],
    first: (S, x) => (owes(x) && !x.shares && x.legs.length === 1 ? 'Most you can lose, against what you collect. You are selling insurance. Ask what the fire would cost.' : 'The sentence at the top: at what price you are ahead, and by when. Then the size, by what you can lose and not by what you can make.'), lessons: ['calls-and-puts', 'option-price'] },
  hedge: { title: 'This offer, line by line', for: (S, x) => (x.X?.long ? 'Insurance on something you own. For a price now, there is a floor under it until the day chosen, wherever the market has gone.' : 'A ceiling over something you are short. For a price now, there is a limit to what buying it back can cost, until the day chosen.'),
    lines: [[/cost$/, 'The premium, for all of them. It is gone whatever happens, as with any insurance.', 'option-premium'], [/^That is, of the/, 'The same price as a part of what it protects. Now think of paying that every few months.'], [/^Most you can lose with it$/, (v) => (/No limit/.test(v) ? 'Part of it is still open, so there is still no limit.' : 'The gap down to the floor, or up to the ceiling, and what the insurance cost. It cannot get worse than this by the last day.')], [/^And without it$/, (v) => (/No limit/.test(v) ? 'A price can rise without end, and you would have to buy at it.' : 'All of it, if it goes to nothing. It seldom does. Now and then it does.')],
      [/^You are ahead (above|below)$/, 'The insurance has to be earned back first. Only past this price does the whole make money.'], after, [/^Fee for borrowed shares$/, 'You go on paying whoever lent you the shares. The call does nothing about that.', 'short-selling'], [/^Covered already$/, 'Options you hold already that answer for part of it.']],
    first: 'What it costs as a part of what it protects. If that hurts, protect half, or set the limit further away and carry the first loss yourself.', lessons: ['option-price', 'selling-short'] },
  future: { title: 'This ticket, line by line', for: (S, x) => `You would fix a price today for ${low(x.c)} to be delivered later. Nothing is ever delivered here: every evening ${mine(x)} ${mine(x) === 'you' ? 'are' : 'is'} paid the day’s gain in cash, or ${mine(x) === 'you' ? 'pay' : 'pays'} the day’s loss.`,
    lines: [[/^Average price$/, 'The price you would fix, on average. A large order moves it against you a little.', 'price-impact'], [/^Market price$/, 'What that month costs on the screen before your order.', 'futures-curve'], [/^Cost of trading$/, 'What you give away on the way in: commission, and the move your own order makes.'], [/^Margin needed$/, 'The deposit. It is a small part of what the order controls, which is why small moves feel large.', 'initial-margin'], [/^Margin released$/, 'The deposit you get back by closing.', 'initial-margin'], after,
      [/^Roll, if the price stands still$/, (v) => `What the slope of the curve does to you in a year in which nothing else happens. ${/−/.test(v) ? 'Here it works against you.' : /\+/.test(v) ? 'Here it works for you.' : ''}`, 'roll-yield'], [/^Settles$/, 'The last day. The contract is then worth the price of that day, and the difference has been paid.'], [/^Held now$/, 'What is open already, before this order.']],
    first: (S, x) => { const m = x.cost * .1; return `“If it rises 10%” and “If it falls 10%”. On this order that is ${money(m)} either way, ${x.as === 'P' ? `or ${pct(m / nw(S), m / nw(S) < .1 ? 1 : 0)} of what you are worth` : 'out of the company’s cash'}. Moves like that can happen in a month.`; }, lessons: ['futures'] },
};
