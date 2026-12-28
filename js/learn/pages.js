// What the general pages and the stock ticket say, in plain words. The shape is in docs/LEARN.md; the desk, a company's page and the stock ticket are the pattern.
// A figure's value is worked out by the same call as the page's own and has to be found on the page, to the letter: test/learn.test.mjs looks.
import { local } from '../ui/kit.js';
import { account, PTAX } from '../engine/market.js';
import { groupStake, controls, nameOf } from '../engine/ledger.js';
import { veiled, segsSeen, segEV, congDisc, waterfall, fulcrum } from '../engine/valuation.js';
import { facts, pd1, quantile } from '../analytics/dealmath.js';
import { crowd } from '../analytics/screener.js';
import { IND } from '../data/industries.js';
import { money, pct, spct, px, num, mult, shs, sum } from '../engine/util.js';

const shown = (c, f) => (f.cov ? mult(f.cov) : 'no debt');
// ---------- a company's page, tab by tab ----------
const middle = (S, c) => { const L = S.order.map((i) => S.cos[i]).filter((z) => z !== c && z.ind === c.ind && z.status === 'public').map((z) => facts(S, z).evx).filter((v) => v > 0); return L.length > 2 ? quantile(L, .5) : null; };
const FACES = {
  overview: (S, c, f) => [
    { k: 'Market value', v: money(f.mcap), term: 'market-cap', say: `What all its shares cost together: ${shs(c.shares)} of them at ${px(c.px)}.` },
    { k: 'Enterprise value', v: money(f.ev), term: 'enterprise-value', say: f.debt > .05 ? `The price of the business itself: the shares, and the ${money(f.debt)} it owes, less its cash and other bits of value.` : 'The price of the business itself. It owes nothing, so this is the shares less the cash that comes with them.' },
    { k: 'EV / EBITDA', v: f.evx ? mult(f.evx) : 'no EBITDA', term: 'ev-to-ebitda', say: f.evx ? `The business costs ${num(f.evx, 1)} years of EBITDA, which is profit before interest, tax and wear on its machines.` : 'EBITDA is profit before interest, tax and wear on its machines. There is none, so there is nothing to divide by.' },
    { k: 'Interest cover', v: shown(c, f), term: 'interest-coverage', say: f.cov ? `EBITDA is ${num(f.cov, 1)} times the interest due. ${f.cov < 1.5 ? 'That is thin: a poor year and somebody goes unpaid.' : f.cov < 3 ? 'It can pay. It has not much to spare.' : 'That leaves room for a bad year.'}` : 'It pays no interest worth counting. Lenders cannot trouble it.' }],
  financials: (S, c) => { const q = local('co').per === 'q', a = q ? c.q.slice(-1) : c.q.slice(-4), t = (k) => sum(a, (x) => x[k] || 0), fcf = t('cfo') + t('cfx'), when = q ? 'the last quarter' : a.length < 4 ? 'the quarters it has reported' : 'the last four quarters'; return a.length ? [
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
    { k: 'Your group', v: pct(groupStake(S, 'P', c), 2), say: 'Your votes, those of companies you control included. Past half, the company is yours to run.' },
    { k: 'Controlled by', v: c.ctrl ? nameOf(S, c.ctrl) : 'Nobody in particular', term: 'control-threshold', say: c.ctrl ? 'Whoever this is picks the directors, and the directors pick everything else.' : 'No holder has more than half, so it can be bought from under its managers.' }].filter(Boolean),
};
const FOR = { overview: 'Everything about one company. The chart is what people pay for a share of it; The numbers are what they get.', financials: 'What it took in, what it kept and what it owns, as it reported them.', divisions: 'The trades it is in, and whether it would be worth more in pieces.', debt: 'What it owes, in the order it would be repaid. The stack is paid from the bottom up.', holders: 'Who owns it, and so who decides.' };
const FIRST = { // on the other tabs, what to look at there
  financials: 'Whether revenue, net income and free cash flow go the same way from year to year. When profit grows and cash does not, ask where the cash went.',
  divisions: 'The division with the largest share of the value. The price mostly depends on that one, whatever the company is called.',
  debt: (c, f) => (f.debt > .05 ? 'The stack, and the line across it that says what the business is worth. Debt under the line is covered; debt above it is hoping.' : 'Nothing. It has no debt, which is worth knowing: there are no lenders to close it down.'),
  holders: 'The largest holder. A company with one large owner is bought from that owner, and one without is bought from everybody.',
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
    for: () => FOR[local('co').tab] || FOR.overview,
    figures: (S, p) => { const c = S.cos[S.pv?.was[p] || p], f = facts(S, c), L = (FACES[local('co').tab] || FACES.overview)(S, c, f); return c.pv && c.status === 'ch11' ? L.filter((x) => !/^(Market value|Enterprise value|EV)/.test(x.k)) : L; }, // it never had a share price
    first: (S, p) => { const c = S.cos[S.pv?.was[p] || p], f = facts(S, c), m = middle(S, c);
      if (c.status === 'ch11') return 'It is in chapter 11: a court is deciding who gets what, and shareholders are asked last. Start with Debt.'; if (c.dis) return 'It is in trouble with its lenders, who are paid before shareholders are. Start with Debt.'; const at = FIRST[local('co').tab]; if (at) return typeof at === 'function' ? at(c, f) : at; if (controls(S, 'P', p)) return 'It is yours. How much it owes, and whether it earns the interest, matter more to you than today’s price.'; if (f.cov && f.cov < 1.5) return 'Interest cover, before anything else. A cheap share in a company that cannot pay its interest is not cheap.';
      return m && f.evx ? `EV / EBITDA, against its trade. Here it is ${mult(f.evx)}; the middle of ${IND[c.ind].name} is ${mult(m)}. ${f.evx < m * .85 ? 'Lower means cheap, or known to be ill. Find out which.' : f.evx > m * 1.15 ? 'Higher means people expect more of it. They may be right.' : 'So nobody thinks it much better or worse than the rest.'}` : 'Interest cover, then the news. Whether it can pay its way comes before whether it is cheap.'; },
    lessons: ['company-cost', 'cheap-or-dear', 'who-is-paid-first'] },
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
