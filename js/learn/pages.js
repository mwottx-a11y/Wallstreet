// What the general pages and the stock ticket say, in plain words. The shape is in docs/LEARN.md; the desk, a company's page and the stock ticket are the pattern.
// A figure's value is worked out by the same call as the page's own and has to be found on the page, to the letter: test/learn.test.mjs looks.
import { peek } from '../ui/kit.js';
import { account, accruedTax, PTAX } from '../engine/market.js';
import { groupStake, controls, nameOf, groupOf } from '../engine/ledger.js';
import { veiled, segsSeen, segEV, congDisc, waterfall, fulcrum, yld } from '../engine/valuation.js';
import { role as insider } from '../engine/inside.js';
import { facts, pd1, quantile } from '../analytics/dealmath.js';
import { crowd, industryStats } from '../analytics/screener.js';
import { reportById } from '../analytics/reports.js';
import { score } from '../engine/career.js';
import { leaderboard } from '../engine/ai.js';
import { IND, IND_IDS } from '../data/industries.js';
import { money, pct, spct, px, num, mult, shs, sum } from '../engine/util.js';

const shown = (c, f) => (f.cov ? mult(f.cov) : 'no debt');
// ---------- a company's page, tab by tab ----------
const middle = (S, c) => { const L = S.order.map((i) => S.cos[i]).filter((z) => z !== c && z.ind === c.ind && z.status === 'public').map((z) => facts(S, z).evx).filter((v) => v > 0); return L.length > 2 ? quantile(L, .5) : null; };
const FACES = {
  overview: (S, c, f) => [
    { k: 'Market value', v: money(f.mcap), term: 'market-cap', say: `What all its shares cost together: ${shs(c.shares)} of them at ${px(c.px)}.` },
    { k: 'Enterprise value', v: money(f.ev), term: 'enterprise-value', say: f.debt > .05 ? `The price of the business itself: the shares, and the ${money(f.debt)} it owes, less its cash and other bits of value.` : 'The price of the business itself. It owes nothing, so this is the shares less the cash that comes with them.' },
    { k: 'EV / EBITDA', v: f.evx ? mult(f.evx) : 'no EBITDA', term: 'ev-to-ebitda', say: f.evx ? `The business costs ${num(f.evx, 1)} years of EBITDA, which is profit before interest, tax and wear on its machines.` : 'EBITDA is profit before interest, tax and wear on its machines. There is none, so there is nothing to divide by.' },
    { k: 'Interest cover', v: shown(c, f), term: 'interest-coverage', say: f.cov ? `EBITDA is ${num(f.cov, 1)} times the interest due. ${c.dis && f.cov >= 1.5 ? 'It earns its interest. That has not kept it out of trouble: loans also have to be repaid, or renewed, on their day.' : f.cov < 1.5 ? 'That is thin: a poor year and somebody goes unpaid.' : c.h > .1 && !c.pv ? 'It earns its interest, and its lenders are worried all the same: loans also have to be repaid, or renewed, on their day.' : f.cov < 3 ? 'It can pay. It has not much to spare.' : 'That leaves room for a bad year.'}` : 'It pays no interest worth counting. Lenders cannot trouble it.' }],
  financials: (S, c) => { const q = peek('co').per === 'q', a = q ? c.q.slice(-1) : c.q.slice(-4), t = (k) => sum(a, (x) => x[k] || 0), fcf = t('cfo') + t('cfx'), when = q ? 'the last quarter' : a.length < 4 ? 'the quarters it has reported' : 'the last four quarters'; return a.length ? [
    { k: 'Revenue', v: money(t('rev')), say: `What customers paid in ${when}. It says how large the company is, and nothing about whether it makes money.` },
    { k: 'Net income', v: money(t('ni')), say: `What was left for the owners after every cost, interest and tax. ${t('ni') < 0 ? 'It was a loss.' : `${pct(t('ni') / Math.max(t('rev'), 1e-9))} of revenue.`}` },
    { k: 'Free cash flow', v: money(fcf), term: 'free-cash-flow', say: `Cash in, less cash out, less what was spent on plant. ${fcf < 0 ? 'More went out than came in, so somebody has to fund it.' : 'It can repay debt with this, pay a dividend, or waste it.'}` }] : []; },
  divisions: (S, c, f) => { const tot = sum(segsSeen(S, c), (x) => segEV(S, x)); return [
    { k: 'Sum of the parts', v: money(tot), term: 'sum-of-the-parts', say: 'What the divisions would fetch one by one, each valued as others in its own trade are.' },
    { k: 'Enterprise value today', v: money(f.ev), term: 'enterprise-value', say: tot > f.ev * 1.12 ? `What the market pays for the whole. The parts come to ${money(tot - f.ev)} more, before tax and the cost of selling them.` : 'What the market pays for the whole. It is much the same as the parts, or more.' },
    c.segs.length > 1 && { k: 'Conglomerate discount applied', v: pct(congDisc(c), 0), term: 'conglomerate-discount', say: 'What the market takes off for running unlike trades under one roof.' }].filter(Boolean); },
  debt: (S, c, f) => { if (!(f.debt > 0)) return []; const w = fulcrum(waterfall(S, c, { ev: c.ev * .95, cash: c.cash, admin: c.ev * .03 })); return [
    { k: 'EBITDA / interest', v: f.cov ? mult(f.cov) : 'n/a', term: 'interest-coverage', say: 'How many times over it earns the interest it owes. Below one, it is paying lenders out of its pocket.' },
    { k: 'Market-implied odds of default', v: pct(pd1(c)) + ' a year', term: 'probability-of-default', say: 'What the prices of its debt say about the coming year. It includes a charge for worry, so defaults are usually rarer than this.' },
    { k: 'Value breaks in', v: w ? `${w.name} (${pct(w.rec, 0)})` : 'the equity', term: 'fulcrum-security', say: w ? `Sold today, it would pay everybody ahead of this debt in full, and this one only in part. Whoever holds it has the strongest say if there is a restructuring.` : 'Sold today, it would pay every lender in full and leave something for the shareholders.' }]; },
  holders: (S, c) => [
    !c.pv && { k: 'Public float', v: `${shs(crowd(S, c))} (${pct(crowd(S, c) / c.shares, 0)})`, term: 'free-float', say: 'Shares nobody in particular holds. These are the ones that can be bought in the market.' },
    { k: 'Your group', v: pct(groupStake(S, 'P', c), 2), say: 'Your votes, those of companies you control included. Past half, the company is yours to run, and its management tells you what it knows.' },
    { k: 'Controlled by', v: c.ctrl ? nameOf(S, c.ctrl) : 'Nobody in particular', term: 'control-threshold', say: c.ctrl ? 'Whoever this is picks the directors, and the directors pick everything else.' : 'No holder has more than half, so it can be bought from under its managers.' }].filter(Boolean),
};
const FOR = { overview: 'Everything about one company. The chart is what people pay for a share of it; The numbers are what they get.', financials: 'What it took in, what it kept and what it owns, as it reported them.', divisions: 'The trades it is in, and whether it would be worth more in pieces.', debt: 'What it owes, in the order it would be repaid. The stack is paid from the bottom up.', holders: 'Who owns it, and so who decides.' };
const FIRST = { // on the other tabs, what to look at there
  financials: 'Whether revenue, net income and free cash flow go the same way from year to year. When profit grows and cash does not, ask where the cash went.',
  divisions: 'The division with the largest share of the value. The price mostly depends on that one, whatever the company is called.',
  debt: (c, f) => (f.debt > .05 ? 'The stack, and the line across it that says what the business is worth. Debt under the line is covered; debt above it is hoping.' : 'Nothing. It has no debt, which is worth knowing: there are no lenders to close it down.'),
  holders: 'The largest holder. A company with one large owner is bought from that owner, and one without is bought from everybody.',
};

// ---------- what the pages in this file share ----------
const all = (sel) => [...document.querySelectorAll('#main ' + sel)]; // some answers take the page a second to work out, so they are read off it and not worked out twice
const tape = (S) => { const a = S.idxd || [], y = a.length > 1 ? S.idx / a[Math.max(0, a.length - 261)] - 1 : 0, r = S.idxR || 0; return [
  { k: 'Index', v: num(S.idx, 1), say: `All the listed shares together, ${Math.abs(r) < 5e-5 ? 'unchanged' : `${r > 0 ? 'up' : 'down'} ${pct(Math.abs(r), 2)}`} today. It stood at 1,000 when your career began.` },
  { k: 'In a year', v: spct(y, 0), say: Math.abs(y) < .03 ? 'The whole market is about where it was. Some shares have moved a good deal all the same.' : y < 0 ? 'What the whole market has lost. Most shares fall in a year like that, good ones included.' : 'What the whole market has gained. Most shares rise in a year like that, bad ones included.' }]; };
const PAPER = [['Share index', 'All the listed shares together. It is the first thing to hold your own quarter against.'], ['10-year Treasury', 'What the government pays to borrow for ten years. Every other price leans on it: when it rises, money later is worth less now.', 'risk-free-rate'], ['Volatility', 'How far people expect shares to swing in a year, in per cent. Twenty is ordinary, and forty is fear.', 'implied-volatility'], ['Inflation', 'How fast prices rise in a year. When it is high, the central bank tends to put rates up.', 'inflation']];
const printed = (rows) => { const K = peek('reports').cur?.last?.kpis || []; return rows.map(([k, say, term]) => { const x = K.find((z) => z.label === k); return x && x.value !== 'n/a' && { k, v: x.value, say: typeof say === 'function' ? say(x.value, x.delta || '') : say, term }; }).filter(Boolean); }; // from the report as it was printed
const ACCOUNTS = [
  ['Revenue', 'What customers paid. Size, and not yet profit.'],
  ['EBITDA margin', (v) => `Out of every dollar of sales, ${v} is left before interest, tax and wear on the machines. Compare it with others in the trade, and with last year.`, 'ebitda'],
  ['Net income', (v) => (v.startsWith('−') ? 'After everything, a loss. It is the owners who bear it.' : 'What was left for the owners after every cost, interest and tax.')],
  ['Free cash flow', (v) => (v.startsWith('−') ? 'More cash went out than came in, after what was spent on plant. Somebody has to fund that.' : 'Cash that is really there at the end, after what was spent on plant. Debts and dividends are paid out of this one.'), 'free-cash-flow']];
const than = (v) => (parseFloat(v) >= 97 ? 'all but a few' : `about ${v}`), rank = (v, lo, hi) => (parseFloat(v) < 40 ? lo : parseFloat(v) > 60 ? hi : 'That puts it in the middle, and explains nothing either way.');
const PEERS = [
  ['EV / EBITDA', (v, d) => `The business costs ${v} its profit before interest, tax and wear.${/median/.test(d) ? ` The middle of the group is ${d.replace('median ', '')}.` : ''}`, 'ev-to-ebitda'],
  ['Implied value', 'What a share would cost if this company were priced like the others. It is a comparison, and not a promise: the others may be wrong together.'],
  ['Growth rank', (v) => `It grows ${parseFloat(v) <= 3 ? 'more slowly than nearly all' : `faster than ${than(v)}`} of them. ${rank(v, 'That is a good reason to be cheap.', 'That is a good reason to be dear.')}`],
  ['Margin rank', (v) => `It keeps ${parseFloat(v) <= 3 ? 'less of each dollar of sales than nearly all' : `more of each dollar of sales than ${than(v)}`} of them. ${rank(v, 'That is a good reason to be cheap.', 'That is a good reason to be dear.')}`]];
const FLOWS = [
  ['Value per share', 'The model’s answer. Treat it as the middle of a wide road.', 'dcf'],
  ['Price', 'What the market asks. If the two are far apart, one of them has assumed something the other has not.'],
  ['Cost of capital', 'The discount rate: how much each year of waiting takes off a dollar. Riskier companies get a higher one.', 'wacc'],
  ['In the terminal value', 'The part of the answer that comes from after the tenth year. The larger it is, the more you are taking on trust.', 'terminal-value']];
const NOTE = [
  ['House view', 'Buy, Hold or Avoid, by how far the target is from the price. It knows nothing the public does not.'],
  ['Target', 'What the house thinks a share should cost in a year or so.'],
  ['EV / EBITDA', (v) => `The business costs ${v} its profit before interest, tax and wear. Whether that is much depends on its trade.`, 'ev-to-ebitda'],
  ['Debt / EBITDA', (v) => (/\d/.test(v) ? `It owes ${v} a year of that profit. Below two is comfortable for most, and above five is not.` : 'What it owes, against a year of that profit.'), 'leverage-ratio']];
const NOW = { // what stands under the subject's name, whichever question is asked of it
  book: (S) => { const id = peek('lab').p === 'P' ? 'P' : peek('lab').p.slice(2); return [{ k: 'Net worth', v: money(account(S, id).nw), term: 'net-worth', say: 'Everything in it at today’s prices, less what is owed. Every question on this page is about what might happen to this figure.' }]; },
  cmd: (S) => [{ k: 'Price now', v: px(S.cmd[peek('lab').p.slice(2)].px), term: 'spot-price', say: 'For delivery today. The price for delivery next year is another one, and is often quite different.' }],
  rates: (S) => [{ k: 'Policy rate', v: pct(S.mac.short, 2), term: 'policy-rate', say: 'What the central bank charges for money overnight. It decides this one, and only leans on the others.' }, { k: 'Ten-year', v: pct(yld(S, 10), 2), term: 'risk-free-rate', say: 'What the government pays to borrow for ten years. Buyers of bonds decide this one, by guessing where the first will go.' }],
  economy: (S) => [{ k: 'Growth', v: pct(S.mac.gdp), say: `How fast the economy is growing in a year. ${S.mac.gdp < 0 ? 'It is shrinking, and sales and profits tend to shrink with it.' : 'Around two per cent is ordinary, and below nothing is a recession in the making.'}` }, { k: 'Inflation', v: pct(S.mac.infl), term: 'inflation', say: 'How fast prices are rising in a year. The central bank would like about two per cent, and raises rates when it is well above.' }] };
NOW.co = (S) => { const c = S.cos[peek('lab').p]; return c && c.status !== 'dead' && !(c.pv && c.status === 'ch11') ? [{ k: c.status === 'public' ? 'Price today' : 'Value of a share today', v: px(c.px), say: 'Where every guess on this page begins.' }] : []; };
const onLab = (rows) => { const at = {}; for (const e of all('.lab .trio div')) at[e.querySelector('small')?.textContent.trim()] ??= e.querySelector('b')?.textContent.trim(); for (const e of all('.lab .od')) at[e.querySelector('span')?.textContent.trim()] ??= e.querySelector('b')?.textContent.trim(); return rows.map(([k, say, term]) => at[k] && !/n\/a/.test(at[k]) && { k, v: at[k], say, term }).filter(Boolean); };
const LAB = {
  co: {
    price: { title: 'Where could the price go?', for: 'Two thousand made-up futures for one company. The band holds eight in ten of them, and the line is the middle one.', rows: [
      ['Ends lower than it began', 'How many of the futures lose money. For an honest share it is seldom far from half, which is worth remembering on the day you buy.'], ['Loses half', 'The bad ones. Decide how much to put in by looking at this, and not at the middle.'], ['Restructures its debt', 'Futures in which it cannot pay as agreed. Shareholders are then paid after the lenders, which often means not at all.', 'probability-of-default']],
      first: 'The width of the band, before its middle. A wide band means that nobody knows much about this company, the model included.', lessons: ['one-or-many', 'dollar-later'] },
    whatif: { title: 'What if…', for: 'The same company in several worlds, from a hard recession to a boom, set against what most people expect.', first: 'The world that hurts it most. That is what you are being paid to worry about, and it tells you what kind of company it is.', lessons: ['leverage', 'one-or-many'] },
    worth: { title: 'What is it worth?', bare: true, for: 'A discounted cash flow, or DCF: ten years of its cash and everything after, each year marked down for the wait.', rows: [
      ['Market price', 'What people pay for a share today.'], ['Model', 'What a share comes to on the assumptions below. Move one, and see how firmly it holds its opinion.', 'dcf'], ['After year ten', 'The part of the value that lies beyond the tenth year, where nobody can see. The larger it is, the more you are taking on trust.', 'terminal-value'], ['Priced in', 'The growth next year that would make today’s price right. If you can believe in more than that, the share is cheap on this model.']],
      first: 'What the market must believe. It is the same sum run backwards, and easier to argue with than a price.', lessons: ['dollar-later', 'cheap-or-dear'] },
    buyout: { title: 'Could I buy it out?', for: 'Buying the whole company, mostly with money it will have to repay itself. The page tries it, and says what your own share of the bill would earn.', rows: [
      ['Equity needed', 'Your part of the price. Lenders put up the rest, and are paid first.', 'leveraged-buyout'], ['Return a year', 'What your part would earn if all goes to plan. People who do this for a living hope for about 20%, since plans go wrong.'], ['Pay for 20%', 'The most you could pay for a share and still earn that. If it is under today’s price, walk past.']],
      first: 'Return a year, then drag the debt up. The return rises with it, and so does the chance of losing the lot.', lessons: ['buying-it-all', 'leverage'] },
    pieces: { title: 'What is it worth in pieces?', for: 'Each division valued as if it were sold to somebody in its own trade, after tax and what the sales would cost.', first: 'Whether the pieces come to more than the price after tax, and not before. Most of the famous gaps close right there.', lessons: ['company-cost', 'cheap-or-dear'] } },
  book: {
    look: { title: 'How do I look?', for: 'Everything you hold, run through a thousand futures together. It counts what would fall on the same day.', rows: [
      ['End lower than today', 'How many futures leave you poorer. A year is short, so for most portfolios this is not a small number.'], ['Get a margin call on the way', 'Futures in which the broker wants money while prices are down. You can be right in the end and still not get there.', 'margin-call'], ['Equity market', 'How much of your risk is the whole market rather than the companies you chose. Spreading does not remove this part.', 'beta'], ['Company-specific', 'The part that is about your own companies. More of them, in different trades, makes it smaller.']],
      first: 'What a bad day costs. Say the figure aloud as money. If you would not sleep, the position is too large, however good the idea is.', lessons: ['one-or-many', 'option-price'] },
    whatif: { title: 'What if…', for: 'What each kind of trouble would do to everything you own, all at once.', first: 'The worst one. If it would take more than you can bear to lose, something there is worth making smaller before it happens.', lessons: ['one-or-many', 'option-price'] },
    breaks: { title: 'What breaks first?', for: 'Where you or a company of yours runs out of room first, in every kind of future the page knows. Things break when money is due, and not when prices are low.', first: 'Your margin account. Borrowed money is what turns a bad month into a sale at the bottom.', lessons: ['leverage', 'when-it-cannot-pay'] },
    hedge: { title: 'What should I hedge?', for: 'Ways to pay a little so that one thing matters less. A hedge is insurance: it costs money, and most years you do not need it.', rows: [['Before', 'What the first of these risks does to you as things stand.', 'hedging'], ['After', 'What is left of it with the hedge. It is seldom nothing, and need not be.']], first: 'Before and After on each one, then its price. The cheapest hedge is to own less of what worries you.', lessons: ['option-price', 'one-or-many'] } },
  cmd: {
    price: { title: 'Where could the price go?', for: 'A thousand futures for one commodity, beside what the futures market is charging for later delivery.', first: 'The width of the band. A commodity pays no interest and no dividend, so the price is all there is.', lessons: ['futures'] },
    whatif: { title: 'What if…', for: 'What each kind of economy does to this price.', first: 'The future that moves it furthest. Most commodities are a bet on how busy the world will be.', lessons: ['futures', 'one-or-many'] },
    who: { title: 'Who feels it?', for: 'Which companies earn more when this price rises, and which earn less, once it has worked through to their margins.', first: 'The names under It hurts. Buying one of them is also a bet on this price, whether you meant it or not.', lessons: ['one-or-many', 'futures'] } },
  rates: {
    price: { title: 'Where could rates go?', for: 'The central bank’s rate and the ten-year yield in many futures, beside what the bond market expects.', rows: [['Policy rate higher than today', 'Futures in which borrowing overnight costs more than now. Loans with a floating rate get dearer soon after.', 'policy-rate']], first: 'Ten-year, among the buttons. Mortgages, share prices and buyouts all lean on that one.', lessons: ['price-and-yield', 'duration'] },
    whatif: { title: 'What if…', for: 'What each kind of economy does to interest rates.', first: 'A hard recession. Rates fall in most of them, and that is why government bonds tend to rise when shares do not.', lessons: ['price-and-yield', 'one-or-many'] },
    curve: { title: 'What does the curve say?', for: 'What the government pays to borrow for three months, two years, ten and thirty. Lending for longer usually earns more.', rows: [['Within a year', 'The model’s odds of a recession starting by then, read partly off this curve.', 'recession']], first: 'Whether the line slopes up. When short money costs more than long, a recession has often followed. Often is not always.', lessons: ['price-and-yield', 'duration'] } },
  economy: {
    weather: { title: 'What is the weather?', for: 'Where the economy seems to be, from published figures, and where it might go. Those figures arrive late, like most forecasts.', rows: [['Recession', 'The odds that it is in one now.', 'recession'], ['Expansion', 'The odds that it is growing steadily.'], ['Late cycle', 'The odds that the good years are nearly used up: busy, and getting expensive.']], first: 'What the model is looking at. Marks to the right are the alarming ones.', lessons: ['one-or-many', 'credit-spread'] },
    whatif: { title: 'What if…', for: 'The paths that growth, prices and rates would take in each kind of future.', first: 'A future you had not considered. Then ask what in your portfolio would mind.', lessons: ['one-or-many', 'price-and-yield'] } },
};

export const PAGES = [
  { page: 'desk', title: 'Your desk',
    for: 'Your own position: what you are worth, what you hold, and how that compares with having done nothing.',
    figures: (S) => { const a = account(S, 'P'), P = S.ents.P, short = a.excess < 0; return [
      { k: 'Net worth after tax owed', v: money(a.nw), term: 'net-worth', say: 'Everything you own at today’s prices, less what you owe, less tax on gains you have already taken. This is the score.' },
      { k: 'Cash', v: money(a.cash), say: a.cash < 0 ? 'Below nothing: this much is borrowed from your broker, at interest, against what you hold.' : `Yours to spend${a.nw > 0 ? `, and ${pct(Math.min(1, a.cash / a.nw), 0)} of what you are worth` : ''}. It earns a little interest while it waits.` },
      { k: 'Buying power', v: money(Math.max(0, a.excess) * 2), term: 'margin-account', say: short ? 'None. The account is short of what the broker requires, and it will sell for you if you do not.' : 'What you could buy today with the broker lending part of it. Using all of it leaves nothing for a bad week.' },
      { k: 'Index', v: S.idx.toFixed(1), say: `All the listed shares together. Holding it takes no skill, so it is what to measure yourself against${P.nwd?.length > 1 ? '. The chart does' : ''}.` }]; },
    first: (S) => { const a = account(S, 'P'), P = S.ents.P, big = Object.keys(P.port.eq).filter((k) => S.cos[k] && !S.cos[k].pv && P.port.eq[k].q > 0).map((k) => [S.cos[k], P.port.eq[k].q * S.cos[k].px]).sort((x, y) => y[1] - x[1])[0];
      if (a.excess < -1e-6) return `The margin call at the top. You are ${money(-a.excess)} short, and it does not wait.`; if (!Object.values(P.port).some((x) => Object.keys(x).length)) return 'Word in your ear, where your advisers have an idea or two. You hold nothing yet, and there is no hurry.';
      return big && a.nw > 0 && big[1] > a.nw * .35 ? `Holdings, and ${big[0].name} in it: ${pct(big[1] / a.nw, 0)} of what you are worth is in that one company. Its bad day is yours.` : 'Holdings, and the Gain on each. Then ask of the worst one whether you would buy it today.'; },
    lessons: ['one-or-many', 'company-cost'] },

  { page: 'company', when: (S, p) => { const c = S.cos[S.pv?.was[p] || p]; return !!c && c.status !== 'dead' && !veiled(S, c); }, title: (S, p) => S.cos[S.pv?.was[p] || p].name,
    for: () => FOR[peek('co').tab] || FOR.overview,
    figures: (S, p) => { const c = S.cos[S.pv?.was[p] || p], f = facts(S, c), L = (FACES[peek('co').tab] || FACES.overview)(S, c, f); return c.pv && c.status === 'ch11' ? L.filter((x) => !/^(Market value|Enterprise value|EV)/.test(x.k)) : L; }, // it never had a share price
    first: (S, p) => { const c = S.cos[S.pv?.was[p] || p], f = facts(S, c), m = middle(S, c);
      if (c.status === 'ch11') return 'It is in chapter 11: a court is deciding who gets what, and shareholders are asked last. Start with Debt.'; if (c.dis) return 'It is in trouble with its lenders, who are paid before shareholders are. Start with Debt.'; const at = FIRST[peek('co').tab]; if (at) return typeof at === 'function' ? at(c, f) : at; const as = insider(S, c); if (as) return `“${as === 'control' ? 'What management tells you' : 'What the board is told'}”, at the top: what it really earns, before the market hears. ${as === 'control' ? 'It is free because you run it' : 'It comes with your seat on the board'}, and until it is public you may not trade on it. Then how much it owes, and whether it earns the interest.`; if (f.cov && f.cov < 1.5) return 'Interest cover, before anything else. A cheap share in a company that cannot pay its interest is not cheap.';
      return m && f.evx ? `EV / EBITDA, against its trade. Here it is ${mult(f.evx)}; the middle of ${IND[c.ind].name} is ${mult(m)}. ${f.evx < m * .85 ? 'Lower means cheap, or known to be ill. Find out which.' : f.evx > m * 1.15 ? 'Higher means people expect more of it. They may be right.' : 'So nobody thinks it much better or worse than the rest.'}` : 'Interest cover, then the news. Whether it can pay its way comes before whether it is cheap.'; },
    lessons: () => (peek('co').tab === 'debt' ? ['leverage', 'who-is-paid-first'] : peek('co').tab === 'holders' ? ['buying-it-all', 'company-cost'] : ['company-cost', 'cheap-or-dear']) },

  // ---------- stocks ----------
  { page: 'stocks', when: (S, p) => /^ind-/.test(p || '') && !!IND[p.slice(4)], title: (S, p) => IND[p.slice(4)].name,
    for: 'One trade: every listed company in it, and what moves them all together.',
    figures: (S, p) => { const i = p.slice(4), m = industryStats(S)[i]?.evx, n = S.order.filter((k) => S.cos[k].ind === i && S.cos[k].status === 'public').length; return [
      m && { k: 'EV / EBITDA', v: mult(m), term: 'ev-to-ebitda', say: `What the middle company of the trade costs, in years of profit before interest, tax and wear. Usually it is ${mult(IND[i].mult)}, so the trade is ${m < IND[i].mult * .92 ? 'cheaper than usual' : m > IND[i].mult * 1.08 ? 'dearer than usual' : 'about where it usually is'}.` },
      { k: 'Listed companies', v: String(n), say: 'All of them share its good and bad years. Owning three of them is closer to owning one than it looks.' }].filter(Boolean); },
    first: 'What is moving it. If the whole trade is down for the same reason, the reason is the thing to have a view on. If one company is down alone, open that one.', lessons: ['cheap-or-dear', 'one-or-many'] },
  { page: 'stocks', when: () => peek('stocks').view === 'screener', title: 'The screener', for: 'A sieve. Each condition throws out the companies that fail it, and the list is what is left.',
    figures: () => { const m = /^(\d+) of (\d+) qualify/.exec(all('.stk h3').map((e) => e.textContent).find((t) => / qualify/.test(t)) || ''); return m ? [{ k: 'What is left', v: `${m[1]} of ${m[2]}`, say: +m[1] > 40 ? 'Too many to read about. Add a condition, or make one stricter.' : 'Few enough to look at one by one, which is the point. A screen finds candidates; it does not know why they are on the list.' }] : []; },
    first: 'The names of the ready-made screens. Cheap against peers is the gentlest start: tap one name on its list, and look for the reason it is cheap.', lessons: ['cheap-or-dear', 'leverage'] },
  { page: 'stocks', when: () => peek('stocks').view === 'movers', title: 'What moved', for: 'Who went up and down the most, over a day or longer, with the news that goes with it, where there was any.', figures: (S) => tape(S).slice(0, 2),
    first: 'The names with no news under them. A large move that nobody has explained is either somebody buying, or something you will read about later.', lessons: ['one-or-many', 'cheap-or-dear'] },
  { page: 'stocks', when: () => peek('stocks').view === 'industries', title: 'The industries', for: 'Each dot is a trade. Left means cheaper than that trade usually is, right means dearer. High means its shares have risen, low that they have fallen.',
    figures: (S) => { const m = industryStats(S), z = IND_IDS.filter((i) => m[i]?.evx).sort((a, b) => m[a].evx / IND[a].mult - m[b].evx / IND[b].mult)[0]; return [tape(S)[0], z && { k: IND[z].name, v: mult(m[z].evx), term: 'ev-to-ebitda', say: `Today’s cheapest trade, against its own habits. The middle company costs ${mult(m[z].evx)} EBITDA, and ${mult(IND[z].mult)} is usual. Either people are too gloomy, or they have noticed something.` }].filter(Boolean); },
    first: 'The dots at the lower left: cheap, and still falling. That is where bargains live, and also where the trouble does.', lessons: ['cheap-or-dear', 'one-or-many'] },
  { page: 'stocks', when: () => peek('stocks').view === 'watch', title: 'Your watchlist', for: 'The shares you hold, those you are watching, and when each of them next reports.',
    figures: (S) => { const L = ['P', ...groupOf(S, 'P')].flatMap((e) => Object.entries((S.ents[e] || S.cos[e]).port.eq)).filter(([k]) => S.cos[k] && S.cos[k].status !== 'dead'), v = sum(L, ([k, p]) => p.q * S.cos[k].px), d = sum(L, ([k, p]) => p.q * (S.cos[k].px - S.cos[k].p0)); return L.length ? [
      { k: 'Shares you hold', v: money(v), say: 'At today’s prices, with those of the companies you run. Shares sold short count against it.' }, { k: 'Today', v: money(d), say: 'What that has gained or lost since yesterday. One day says very little, and it is hard to stop looking.' }] : tape(S).slice(0, 2); },
    first: 'Coming up. Prices move most on the day a company reports, so it is worth knowing which day that is before you buy.', lessons: ['one-or-many', 'company-cost'] },
  { page: 'stocks', title: 'The stock market', for: 'Every listed share in one picture. Each tile is a company, larger ones for larger companies, and the colour says which way the price went.', figures: tape,
    first: 'Three ideas, above the map. Each says in a sentence why it was picked. Open one that you can explain to somebody else, and leave the rest alone.', lessons: ['company-cost', 'one-or-many'] },

  // ---------- news and letters ----------
  { page: 'news', when: (S, p) => p === 'wire', title: 'The wire', for: 'Every story as it happens. An arrow up means good news, and an arrow down bad.',
    first: 'Mine, in the row at the top. It keeps to what you own, owe or watch. The rest is read most profitably once a quarter.', lessons: ['one-or-many', 'cheap-or-dear'] },
  { page: 'news', title: 'The Pink Sheet', for: 'The quarter as a newspaper would tell it. The jokes are ours; the prices and the events are the ones in your game.',
    figures: () => { const G1 = all('.pp .mk .n, .pp .mk span').map((e) => e.textContent.trim()), at = (k) => G1[G1.indexOf(k) + 1], out = []; for (const [k, say, t] of PAPER) if (G1.includes(k)) out.push({ k, v: at(k), say, term: t }); return out; },
    first: 'Markets, and the change over the quarter. If your shares fell and the share index fell as far, that was the weather. If only yours did, it was the company.', lessons: ['one-or-many', 'price-and-yield'] },
  { page: 'inbox', title: 'Your letters', for: 'People who want something. Under each reply is what it would do, worked out before you send it.',
    figures: (S) => { const n = /\((\d+)\)/.exec(all('.seg button').map((e) => e.textContent).find((t) => /^To deal with/.test(t)) || '')?.[1]; return n > 0 ? [{ k: 'To deal with', v: n, say: 'Some want an answer by a date. The rest only want to be read.' }] : []; },
    first: 'The date on each letter, then what they offer against what the thing is worth. Not answering is an answer too, and rarely the best one.', lessons: ['company-cost', 'buying-it-all'] },

  // ---------- career ----------
  { page: 'career', when: (S, p) => p === 'record', title: 'Your record', for: 'What you have done so far, and what the tax man makes of it.',
    figures: (S) => { const t = S.ents.P.tax, C = S.flags.cr || {}; return [
      { k: 'Owed so far this year', v: money(accruedTax(S, 'P')), say: 'Tax on the gains you have taken since January, and on interest and dividends. It is not paid yet, and it is not yours to spend.' },
      { k: 'Short-term gains', v: money(t.st), say: t.st < 0 ? 'Losses on things held for less than a year. They can be set against gains.' : `From things held for less than a year, taxed at ${pct(PTAX.st, 0)}. Held for longer, the same gain is taxed at ${pct(PTAX.lt, 0)}. A gain you have not taken is not taxed at all.` },
      { k: 'Deepest fall from the top', v: C.dd ? pct(C.dd, 0) : 'none', say: C.dd ? 'The furthest your worth has ever dropped from a high. People boast about their gains, and give up because of this figure.' : 'The furthest your worth has ever dropped from a high. It has not, so far.' }]; },
    first: 'Short-term gains against those held over a year. Selling a few weeks later can be worth more than being right.', lessons: ['one-or-many'] },
  { page: 'career', when: (S, p) => p === 'missions', title: 'Missions', for: 'Things worth doing once, each with a little money and a word of advice at the end. Several of them are lessons in disguise.', first: 'Any that is done and not collected. Then the first one that you would not have thought of by yourself.', lessons: ['company-cost', 'one-or-many'] },
  { page: 'career', when: (S, p) => ['medals', 'certificates'].includes(p), title: (S, p) => (p === 'medals' ? 'Medals' : 'Certificates'), for: (S, p) => (p === 'medals' ? 'Things that happened to you, some of them on purpose.' : 'The companies you control. A certificate is only paper; more than half of the votes is what makes one yours.'), first: (S, p) => (p === 'medals' ? 'The ones still missing. They pay nothing, and people collect them all the same.' : 'What each company owes, under its certificate. It is yours, and so are its lenders.'), lessons: ['buying-it-all', 'leverage'] },
  { page: 'career', title: 'How you are doing', for: 'Your score. Growth is what counts, set against what an ordinary year would have given you for nothing.',
    figures: (S) => { const s = score(S), y = s.bench.you, i = s.bench.index, x = (m) => (m > 0 ? num(m, 2) + '×' : 'nothing'); return [
      { k: 'Worth', v: money(account(S, 'P').nw), term: 'net-worth', say: 'Everything you own at today’s prices, less what you owe and the tax on gains already taken.' },
      { k: 'Your growth', v: x(y.mult), say: 'What each dollar you started with has become. Compare this one between careers, and not the dollars: a large stake makes a large number out of very little.' },
      { k: 'The index', v: x(i.mult), say: y.mult > i.mult * 1.005 ? 'The same, for somebody who bought every share and went fishing. You are ahead of him.' : y.mult < i.mult * .995 ? 'The same, for somebody who bought every share and went fishing. He is ahead of you, which happens to most people.' : 'The same, for somebody who bought every share and went fishing. There is nothing between you yet.' },
      { k: 'Rating', v: s.grade, say: `${s.total} points of 1,000. Fortune is the largest part. The rest is for beating the index and the rivals, for what you control, and for behaving yourself.` }]; },
    first: 'One dollar since the first day. The gap between your line and the index is what all the work was for.', lessons: ['one-or-many'] },

  // ---------- rivals ----------
  { page: 'rivals', when: (S, p) => S.ents[p]?.kind === 'raider', title: (S, p) => S.ents[p].name, for: 'One rival: what they own, how they think, and what they think of you. What they have not had to disclose is not here.',
    figures: (S, p) => { const r = leaderboard(S).find((x) => x.id === p); return !r || r.bust ? [] : [{ k: 'Worth', v: money(r.nw), term: 'net-worth', say: r.nw > leaderboard(S).find((x) => x.id === 'P').nw ? 'More than you. If you both want the same company, they can pay for longer.' : 'Less than you. That has never stopped anybody from bidding with other people’s money.' }, { k: 'This year', v: spct(r.chg1), say: 'How much that has grown or shrunk in a year. Somebody who has lost a good deal may have to sell something, and what they own is listed below.' }]; },
    first: 'What the street can see. A large stake by somebody with a record of bidding is a hint about what happens next to that company.', lessons: ['buying-it-all', 'merger-gap'] },
  { page: 'rivals', when: (S, p) => S.ents[p]?.kind === 'credit', title: (S, p) => S.ents[p].name, for: 'One lender: which loans and bonds it owns, and how it behaves when a borrower asks for a favour.',
    figures: (S, p) => { const L = Object.entries(S.ents[p].port.debt).map(([d, z]) => [S.debts[d], z.q]).filter(([D]) => D); return [{ k: 'Debt it holds', v: money(sum(L, ([D, q]) => q * D.px)), say: 'At today’s prices, which are not always what it is owed. Buying at 60 and being repaid 100 is a living.' }]; },
    first: 'How it would vote. When a company cannot pay, its lenders decide what happens, and on most points the holders of more than half of a loan speak for all of it.', lessons: ['who-is-paid-first', 'when-it-cannot-pay'] },
  { page: 'rivals', when: (S, p) => p === 'lenders', title: 'The lenders', for: 'The funds that own most of the debt in this market. A company in trouble has to come to terms with these people, whatever its shareholders think.', first: 'The ones that fight. Before you buy a troubled company’s shares or bonds, find out who else is owed money by it.', lessons: ['who-is-paid-first', 'when-it-cannot-pay'] },
  { page: 'rivals', title: 'The league', for: 'You and the others who do this for a living, by what each is worth today.',
    figures: (S) => { const L = leaderboard(S), me = L.find((r) => r.id === 'P'), up = L[me.rank - 2]; return [{ k: 'You', v: money(me.nw), term: 'net-worth', say: `Number ${me.rank} of ${L.length}. You did not all begin level, so growth is the fairer race.` }, up && { k: `To pass ${up.name}`, v: money(Math.max(0, up.nw - me.nw)), say: 'How far the next one is ahead. Nobody stands still, so it will not be this figure when you get there.' }].filter(Boolean); },
    first: 'Past year, among the buttons over the list. It ranks people by growth instead of size, and tells you who is good at this rather than who is rich.', lessons: ['one-or-many', 'buying-it-all'] },

  // ---------- reports ----------
  { page: 'reports', when: (S, p) => p === 'statements', title: 'Reading the accounts', for: 'Three tables. What it earned, where the cash went, and what it owns and owes. They describe the same company, and do not always agree about it.', figures: () => printed(ACCOUNTS),
    first: 'Net income beside free cash flow, over several quarters. Profit is partly an opinion about when things count. Cash is what is in the bank.', lessons: ['cheap-or-dear', 'leverage'] },
  { page: 'reports', when: (S, p) => p === 'comps', title: 'Reading the comparison', for: 'One company beside others in its trade. If they are alike, they ought to cost about the same for each dollar of profit.', figures: () => printed(PEERS),
    first: 'Growth against multiple. The dots usually climb to the right, because people pay more for growth. One well below the others is cheap, or has something the picture does not show.', lessons: ['cheap-or-dear', 'company-cost'] },
  { page: 'reports', when: (S, p) => p === 'dcf', title: 'Reading the cash flows', for: 'What the company would be worth if the model’s guesses were right: ten years of cash and everything after, marked down for the wait.', figures: () => printed(FLOWS),
    first: 'The coloured table, WACC against terminal growth. It shows how far the answer moves when the discount rate or the growth moves a little. If you find that alarming, you have understood it.', lessons: ['dollar-later', 'cheap-or-dear'] },
  { page: 'reports', when: (S, p) => p === 'research', title: 'Reading a research note', for: 'The whole company in one report, with a view at the top and the case for and against. The view is made from public estimates, and can be wrong.', figures: () => printed(NOTE),
    first: 'The case against. Anybody can like a company after reading three reasons to. See whether you still do after the other three.', lessons: ['cheap-or-dear', 'company-cost'] },
  { page: 'reports', when: (S, p) => !!reportById(p), title: (S, p) => reportById(p).name, for: (S, p) => `${reportById(p).blurb} The figures at the top are the short answer, and the sections below show the working.`, first: 'The paragraph in large type. It says what the tables come to. Read on only where you doubt it, which is a good way to read any report.', lessons: ['company-cost', 'cheap-or-dear'] },
  { page: 'reports', title: 'The reports', for: 'Everything the research department can write, made fresh from today’s prices and what the companies have filed.',
    first: 'For one company, three are enough to begin with: Financial statements, for what it earns; Comparable companies, for whether it is dear; Discounted cash flow, for what you would have to believe.', lessons: ['cheap-or-dear', 'dollar-later'] },

  // ---------- projections ----------
  ...Object.entries(LAB).flatMap(([t, Q]) => Object.entries(Q).map(([q, e]) => ({ page: 'lab', when: () => peek('lab').t === t && peek('lab').q?.[t] === q, title: e.title, for: e.for, figures: (S) => (e.bare ? [] : NOW[t](S)).concat(onLab(e.rows || [])).slice(0, 4), first: e.first, lessons: e.lessons }))),
  { page: 'lab', title: 'Projections', for: 'Ask what might happen, and get a range instead of an answer.', first: 'How wide the range is. That is the model telling you how much it knows.', lessons: ['one-or-many', 'dollar-later'] },

  { page: 'codex', title: 'The codex', for: 'What the words mean, one at a time. Any word with a dotted line under it, anywhere in the game, opens here.', first: (S, p) => (p ? 'The sentence in bold. It is the whole entry in one breath, and the paragraph under it is where things get complicated.' : 'Lessons, the other half of this shelf. A lesson takes one idea from the beginning, with a company of your own. The codex is for looking up the rest.'), lessons: ['company-cost', 'price-and-yield'] },
];

// ---------- the stock ticket ----------
// Each line is [what the label looks like, what to say of it, codex entry]. The label and the figure are read off the open sheet, so they cannot differ from it.
const buy = (x) => x.side > 0;
export const STOCK_LINES = [
  [/^(Average price|Expected average)$/, (v, x) => (buy(x) ? `What a share costs you on average. The first sellers are cheap and few, so it ends a little above the ${px(x.px)} on the screen.` : `What a share brings on average. The best buyers are soon used up, so it ends a little below the ${px(x.px)} on the screen.`), 'price-impact'],
  [/^(Cost, with commission|Expected cost|Cost today)$/, 'What leaves your account, with the broker’s commission in it.'],
  [/^You pay$/, 'What leaves your account, for the whole block.'],
  [/^(Proceeds, less commission|Expected proceeds|You receive)$/, 'What arrives in your account. Any tax comes later.'],
  [/^The screen will say$/, (v, x) => `Where your order leaves the price for everybody. Buying pushes it up and selling pushes it down. A small order hardly shows${buy(x) ? '; a large one raises the price it still has to pay' : '; a large one spoils the price it is still selling at'}.`, 'price-impact'],
  [/^Cash left/, 'What you would still have. Cash is dull, and it is what answers a margin call.'],
  [/^Borrowed/, 'More than you have. The broker lends this much at the rate shown, with your holdings as security.', 'margin-account'],
  [/^Cushion/, 'Roughly what you can lose before the broker asks for money. The smaller it is, the smaller the bad day it takes.', 'margin-account'],
  [/margin call/, 'A move this large would bring one. You then have three trading days to find the money, or things are sold for you.', 'margin-call'],
  [/^Gain on the sale$/, 'What you get, less what those shares cost you. Until you sell, a gain is an opinion.'],
  [/^Loss on the sale$/, 'What you get, less what those shares cost you. A loss you have taken can be set against gains, which is some comfort at tax time.'],
  [/^Tax on it$/, () => `Here a gain is taxed at ${pct(PTAX.st, 0)} if you held for less than a year, and ${pct(PTAX.lt, 0)} after that. Waiting can be worth more than the trade.`],
  [/^Finishes in about$/, 'How long it takes at that share of each day’s trading. Slower leans on the price less, and gives it longer to wander off.', 'participation-rate'],
  [/^Each day$/, 'The part of an ordinary day’s trading that would be yours.', 'participation-rate'],
  [/^(Bought today|Rests until|Then bought over|Cost of the rest)$/, 'A purchase this size has to be reported to the antitrust agencies first. Part of it waits until they have had their time.', 'hsr-act'],
  [/^Filing fee$/, 'What the government charges to read the filing.', 'hsr-act'],
  [/^Their price$/, (v, x) => (buy(x) ? 'What this holder wants for a share. They know that you asked, so it is usually more than the screen.' : 'What this buyer will pay for a share. They take the whole block and the risk of it, so it is usually less than the screen.')],
  [/^Starts at$/, 'The price that gains and losses are counted from.', 'total-return-swap'],
  [/^Exposure$/, 'How much stock you win or lose on. The bank owns it; you have the consequences.', 'total-return-swap'],
  [/^Margin you post$/, 'A deposit, and not the most you can lose.', 'initial-margin'],
  [/^(Costs to carry|Pays you), a year$/, 'Interest on the bank’s money, less any dividends, for as long as it runs.'],
  [/^Exposure plus stake$/, 'What you win or lose on, and what you own, added up.'],
  [/^On the register$/, 'What everybody else can see. The bank’s name stands where yours would.', 'schedule-13d'],
];
export const SHEETS = {
  stock: { title: 'This ticket, line by line',
    for: (S, x) => `An order to ${buy(x) ? 'buy' : 'sell'} ${x.c.name}. It works out what the trade does before you agree to it, and nothing happens until you press the last button.`,
    lines: STOCK_LINES,
    first: (S, x) => { const nw = Math.max(account(S, 'P').nw, 1e-9), part = x.cost / nw; if (!buy(x)) return 'Whether you would buy it today at this price. If you would not, you have your answer.'; if (x.as !== 'P') return 'Whose money it is. This one is bought by a company you run, out of its cash.'; return `The size. This is ${part < .001 ? 'less than 0.1%' : pct(part, part < .1 ? 1 : 0)} of what you are worth: if the share halved, you would be ${money(x.cost / 2)} poorer. Choose the size by that, and not by how sure you are.`; },
    lessons: ['company-cost', 'one-or-many'] },
};
