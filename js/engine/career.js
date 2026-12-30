// The frame around the sandbox: what to try next, who is keeping score, and how it ends.
// Everything here is derived from the state. It pays small rewards and writes obituaries; it does
// not move the market.
import { EPITAPHS, PAPER } from '../data/newsdesk.js';
import { ADVISORS } from '../data/people.js';
import { IND, CMD } from '../data/industries.js';
import { rnd, clamp, sig, sum, median, mkRng, hash, money, pct, spct, px as fpx, cents, fmtDate, fmtQtr, qtrIdx, DAYS_YR, DAYS_QTR } from './util.js';
import { news, inbox } from './news.js';
import { cash, controls, groupOf, groupStake, root, debtsOf, totalDebt } from './ledger.js';
import { account, netWorth } from './market.js';
import { estEbitda, yld } from './valuation.js';
import { vixOf } from './macro.js';
import { liquidity, minCash, fcfRun } from './company.js';
import { DIFFICULTY } from './state.js';
import { act } from './sim.js';
import * as ai from './ai.js';

const t0 = (S) => S.flags.t0 || 0;                       // the day the player arrived; the prologue comes before it
export const startCash = (S) => (DIFFICULTY[S.opts?.difficulty] || DIFFICULTY.partner).cash;
const C = (S) => (S.flags.cr ||= { ach: {}, ctrl: [], peak: 0, dd: 0, mg: {}, won: [], title: 0 });
const cr = (S) => S.flags.cr || { ach: {}, ctrl: [], peak: 0, dd: 0, mg: {}, won: [], title: 0 }; // read-only view for pure callers
const ev = (S, k) => S.flags.ev?.[k] || 0;

// Event counts and the timeline. Any module may call these; nothing breaks if none of them do.
export function bump(S, key, n = 1) { const E = (S.flags.ev ||= {}); if (typeof key === 'string' && isFinite(n)) E[key] = (E[key] || 0) + n; return E[key] || 0; }
export function mile(S, key, text, tone = 0) { // each key is recorded once
  const T = (S.flags.tl ||= []); if (T.some((x) => x.k === key)) return false;
  T.push({ d: S.day, k: key, t: text, tone }); if (T.length > 160) T.splice(1, 1); return true;
}
export function addRep(S, d, why = '') { const P = S.ents.P; if (!isFinite(d)) return P.rep; P.rep = clamp((P.rep ?? 50) + d, 0, 100); if (why && Math.abs(d) >= 1) S.log.push({ d: S.day, t: `Reputation ${d > 0 ? 'rises' : 'falls'}: ${why}.` }); return P.rep; }

// ---------- what the player has done, read from the books ----------
// One pass, shared by missions, achievements, titles and advice. Pure.
export function facts(S) {
  const P = S.ents.P, a = account(S, 'P'), own = groupOf(S, 'P'), E = Object.keys(P.port.eq), c = cr(S), seen = new Set(E), st = {};
  for (const id of own) for (const k in S.cos[id].port.eq) seen.add(k);
  for (const k of seen) st[k] = groupStake(S, 'P', S.cos[k]);
  const debts = Object.keys(P.port.debt).map((k) => ({ D: S.debts[k], p: P.port.debt[k] })).filter((x) => x.D);
  return { S, P, a, nw: a.nw, own, c, st, debts, foes: ai.raiders(S), board: null, start: startCash(S), days: S.day - t0(S), long: E.filter((k) => P.port.eq[k].q > 0), short: E.filter((k) => P.port.eq[k].q < 0) };
}
const LMT_MINE = (S) => (S.lmts || []).filter((l) => l.by === 'P' || controls(S, 'P', l.co));

// ---------- missions ----------
// where: {screen, params}. done(f) reads facts; it must be cheap and must not write.
export const GOALS = [
  { id: 'stake', title: 'Own a small piece of something', why: 'Open Stocks, then Screener, and start with the list called Cheap against peers. Buy a little of one company on it. Watch how far your own order moves the price: that is impact, and it is the first cost nobody mentions.', where: { screen: 'stocks', params: 'cheap' }, reward: { rep: 1, cash: .1, tip: 'Orders larger than a day\'s volume should be worked over several. The ticket has a box for it.' }, done: (f) => f.long.length > 0 || f.own.length > 0 },
  { id: 'report', title: 'Read a set of accounts', why: 'A report shows revenue, cash flow, debt and maturities. Look at two numbers before any others: debt divided by EBITDA, and the date the largest piece of it falls due.', where: { screen: 'reports', params: null }, reward: { rep: 1, cash: .1, tip: 'The market knows estimated EBITDA. The true figure is revealed on the report date, and the difference is the price reaction.' }, done: (f) => ev(f.S, 'report') > 0 },
  { id: 'bills', title: 'Give the idle cash something to do', why: 'Buy a Treasury bill or note under Credit. Bills are a parking space; long bonds are an opinion about interest rates. A ten-year note loses roughly eight percent if yields rise one point.', where: { screen: 'credit', params: { tab: 'gov' } }, reward: { rep: 1, cash: .1, tip: 'Treasuries need very little margin, so they can be sold or borrowed against when something better turns up.' }, done: (f) => Object.keys(f.P.port.gov).length > 0 },
  { id: 'hedge', title: 'Insure something', why: 'Buy a put on a stock you own, or on the index. A put sets a floor under the price for a known premium. Compare its implied volatility with how much the stock has actually moved before you pay.', where: { screen: 'options', params: null }, reward: { rep: 1, cash: .15, tip: 'Options are dearest just before a report and cheapest just after. Insurance is best bought in good weather.' }, done: (f) => f.P.port.opt.some((o) => o.cp === 'P' && o.q > 0) || ev(f.S, 'hedge') > 0 },
  { id: 'par', title: 'Buy a bond for less than it says', why: 'Find a corporate bond or loan trading below 97 and buy some. Yield to maturity assumes you are repaid; recovery is what you get if you are not. The gap between the two is what you are being paid to worry about.', where: { screen: 'credit', params: { tab: 'corp' } }, reward: { rep: 1, cash: .15, tip: 'First lien at 60 is often safer than unsecured at 90. Ask what is underneath you.' }, done: (f) => f.debts.some((x) => x.p.cost / x.p.q < .97) },
  { id: 'lab', title: 'Look at the future, several times', why: 'The Lab runs a company forward through a few hundred versions of the next five years. Change the oil price or the leverage and see which years it fails in. Looking costs nothing and changes nothing.', where: { screen: 'lab', params: null }, reward: { rep: 1, cash: .1, tip: 'Read the bad decile, not the average. Nobody was ever ruined by the average.' }, done: (f) => ev(f.S, 'lab') > 0 },
  { id: 'five', title: 'Cross five percent', why: 'Build a stake of more than 5% in one listed company. Beyond that line you must file a disclosure, and everyone who reads filings will know what you want. Small companies are the easiest place to practise.', where: { screen: 'stocks', params: null }, reward: { rep: 2, cash: .25, tip: 'Check for a poison pill first. It is on the company page, and it is usually set at 10, 15 or 20 percent.' }, done: (f) => Object.keys(f.st).some((k) => f.st[k] >= .05) },
  { id: 'control', title: 'Take control of a company', why: 'More than half the votes gives you the board. You can buy them in the market, launch a tender offer at a premium, or win a proxy fight with rather less. The Deals page shows the odds and the financing before you commit.', where: { screen: 'deals', params: null }, reward: { rep: 3, cash: .5, tip: 'Once a company is yours you can trade as that company, with its cash. Use the "acting as" switch.' }, done: (f) => f.own.length > 0 || ev(f.S, 'control') > 0 },
  { id: 'policy', title: 'Give an instruction', why: 'Set the policy of a company you control: investment, overheads, payout, target leverage. Most companies carry some overhead they could do without, and most of what is saved there stays saved. Cuts that go on after it has gone come out of quality. The preview shows both.', where: { screen: 'empire', params: null }, reward: { rep: 1, cash: .25, tip: 'The page called Run it says how much overhead is left and how long cuts would go on finding it. The finance director writes when there is none.' }, done: (f) => ev(f.S, 'policy') > 0 },
  { id: 'dividend', title: 'Pay yourself', why: 'Declare a dividend from a company you control. It goes to every shareholder in proportion, so the more you own the less you give away. Dividends are taxed at 20%, and loan documents limit how much may leave.', where: { screen: 'empire', params: null }, reward: { rep: 1, cash: .25, tip: 'A dividend paid while the company is insolvent can be recovered from you later. Pay them early or not at all.' }, done: (f) => ev(f.S, 'declared') > 0 },
  { id: 'future', title: 'Take delivery of nothing', why: 'Trade one commodity future and be out of it before it expires. If you own an airline you are already short crude oil, and this is how to stop being. Margin is small, which is the attraction and the difficulty.', where: { screen: 'commodities', params: null }, reward: { rep: 1, cash: .25, tip: 'Position limits exist. So do the people who check them. Corner nothing.' }, done: (f) => f.P.port.fut.length > 0 || f.own.some((k) => f.S.cos[k].port.fut.length > 0) || ev(f.S, 'fut') > 0 },
  { id: 'docs', title: 'Read the document before the price', why: 'Run a document check on a company whose loans trade below 80. Look for three things: who can amend pro rata sharing, whether liens can be subordinated by majority vote, and whether valuable IP can leave the group.', where: { screen: 'lmt', params: null }, reward: { rep: 1, cash: .25, tip: 'A loan with every protection at 70 usually beats one with none at 55.' }, done: (f) => ev(f.S, 'docs') > 0 },
  { id: 'lmt', title: 'Rearrange some creditors', why: 'Launch a liability-management deal at a company you control, or hold a loan through somebody else\'s. Majority lenders can trade up at the expense of the rest. The whole game is being counted among the majority.', where: { screen: 'lmt', params: null }, reward: { rep: 2, cash: .5, tip: 'Leave out one lender too many and they will sign a cooperation agreement, then a complaint.' }, done: (f) => ev(f.S, 'lmt') > 0 || LMT_MINE(f.S).length > 0 },
  { id: 'fulcrum', title: 'Win from inside the wreckage', why: 'In chapter 11 the class where the value runs out usually ends up owning the company. Find that class in Court, buy into it cheaply, and vote. More than a third stops the class from accepting. Carrying it takes two thirds in amount and more than half the holders. A judge can still confirm over a class that says no.', where: { screen: 'court', params: null }, reward: { rep: 3, cash: 1, tip: 'Offer the DIP loan. Whoever funds the case sets the timetable, and is paid first.' }, done: (f) => ev(f.S, 'fulcrum') > 0 },
  { id: 'index', title: 'Beat the index, which is free', why: 'Finish any twelve months ahead of the index. It charges nothing, reads nothing and has no lawyers, and most professionals lose to it. The Career page keeps the comparison whether or not you look.', where: { screen: 'career', params: null }, reward: { rep: 3, cash: 1, tip: 'You have been given all the advice there is. The rest is timing and paperwork.' }, done: (f) => ev(f.S, 'alpha1') > 0 },
];
const purse = (S, g) => sig(g.reward.cash * clamp(startCash(S) / 250, .2, 2), 2);

// Live view of missions and achievements for the career screen. Pure.
export function goalState(S) {
  const f = facts(S); let cur = null;
  const missions = GOALS.map((g) => {
    const s = S.goals[g.id], done = !!s || !!g.done(f), m = { id: g.id, title: g.title, why: g.why, where: g.where, reward: { ...g.reward, cash: purse(S, g) }, done, d: s?.d ?? null, claimed: !!s?.claimed, current: false };
    if (!done && !cur) { m.current = true; cur = g.id; } return m;
  });
  const n = missions.filter((m) => m.done).length; return { missions, next: cur, done: n, total: missions.length, claimable: missions.filter((m) => m.done && !m.claimed).length, achievements: achState(S) };
}

// ---------- achievements ----------
// tier 1 bronze, 2 silver, 3 gold. Secret ones show only a name until earned.
const cs = (f) => f.own.map((k) => f.S.cos[k]);
export const ACHIEVEMENTS = [
  // money
  { id: 'black', tier: 1, name: 'In the Black', desc: 'Be worth 10% more than you started with.', t: (f) => f.nw >= f.start * 1.1 },
  { id: 'double', tier: 1, name: 'Twice the Trouble', desc: 'Double your starting fortune.', t: (f) => f.nw >= f.start * 2 },
  { id: 'nought', tier: 2, name: 'An Extra Nought', desc: 'Multiply your starting fortune by ten.', t: (f) => f.nw >= f.start * 10 },
  { id: 'noughts', tier: 3, name: 'Two Extra Noughts', desc: 'Multiply it by a hundred.', t: (f) => f.nw >= f.start * 100 },
  { id: 'bn10', tier: 2, name: 'Rounding Error, Large', desc: 'Reach a net worth of $10bn.', t: (f) => f.nw >= 1e4 },
  { id: 'bn100', tier: 3, name: 'Larger Than the Exchange', desc: 'Reach a net worth of $100bn.', secret: true, t: (f) => f.nw >= 1e5 },
  { id: 'notlast', tier: 1, name: 'Not Last', desc: 'Be richer than at least one rival who is still solvent.', t: (f) => f.board && f.board.some((r) => r.kind === 'raider' && !r.bust && r.nw < f.nw) },
  { id: 'first', tier: 3, name: 'Nobody Left to Envy', desc: 'Be richer than every rival.', t: (f) => f.board && f.board[0].id === 'P' },
  { id: 'tuesday', tier: 2, name: 'Better Than Tuesday', desc: 'Beat the index over twelve months.', t: (f) => ev(f.S, 'alpha1') > 0 },
  { id: 'inconvenient', tier: 3, name: 'Statistically Inconvenient', desc: 'Be ahead of the index over five years.', t: (f) => f.days >= DAYS_YR * 5 && f.nw / f.start > f.S.idx / 1000 },
  { id: 'taxable', tier: 1, name: 'A Taxable Event', desc: 'Pay $5m in personal tax.', t: (f) => f.P.tax.paid >= 5 },
  { id: 'treasury', tier: 3, name: 'Patron of the Treasury', desc: 'Pay $1bn in personal tax.', t: (f) => f.P.tax.paid >= 1000 },
  // trading
  { id: 'opm', tier: 1, name: 'Other People\'s Money', desc: 'Run a margin loan of half your net worth.', t: (f) => f.nw > 0 && f.a.loan > f.nw * .5 },
  { id: 'call', tier: 1, name: 'Three Days\' Grace', desc: 'Receive a margin call.', secret: true, t: (f) => ev(f.S, 'mcall') > 0 },
  { id: 'callback', tier: 2, name: 'Called, and Answered', desc: 'Set a record net worth after a margin call.', t: (f) => ev(f.S, 'mcall') > 0 && f.nw > (f.c.peak || 0) && f.nw > f.start },
  { id: 'dim', tier: 1, name: 'A Dim View', desc: 'Sell something short.', t: (f) => f.short.length > 0 },
  { id: 'funeral', tier: 2, name: 'Early for the Funeral', desc: 'Be short a company on the day it files.', t: (f) => f.short.some((k) => f.S.cos[k].status === 'ch11') || ev(f.S, 'shortbust') > 0 },
  { id: 'greeks', tier: 1, name: 'Know Your Greeks', desc: 'Hold eight option positions at once.', t: (f) => f.P.port.opt.length >= 8 },
  { id: 'swap', tier: 1, name: 'By Mutual Agreement', desc: 'Enter into a swap.', t: (f) => f.P.port.swp.length > 0 || cs(f).some((c) => c.port.swp.length > 0) },
  { id: 'limits', tier: 2, name: 'Weather Permitting', desc: 'Hold futures on five commodities at once.', t: (f) => new Set(f.P.port.fut.map((x) => x.c)).size >= 5 },
  { id: 'mattress', tier: 1, name: 'Sleeps on the Left Side', desc: 'Be 80% in cash and Treasuries while volatility is above 28.', t: (f) => vixOf(f.S) > 28 && f.a.cash + f.a.gov > f.nw * .8 },
  { id: 'fournine', tier: 1, name: 'Four Point Nine', desc: 'Hold between 4.9% and 5% of a company, by coincidence.', secret: true, t: (f) => Object.values(f.st).some((x) => x >= .049 && x < .05) },
  { id: 'disaster', tier: 1, name: 'Educational Losses', desc: 'Lose half your peak net worth and still be here.', secret: true, t: (f) => f.nw > 0 && f.c.peak > 0 && f.nw < f.c.peak * .5 },
  // companies
  { id: 'corner', tier: 1, name: 'Corner Office', desc: 'Control a company.', t: (f) => f.own.length >= 1 },
  { id: 'group', tier: 2, name: 'Group Chairman', desc: 'Control five companies at once.', t: (f) => f.own.length >= 5 },
  { id: 'discount', tier: 3, name: 'Conglomerate Discount', desc: 'Control twelve companies at once.', t: (f) => f.own.length >= 12 },
  { id: 'sectors', tier: 2, name: 'Focus Is for Lenses', desc: 'Control companies in five different sectors.', t: (f) => new Set(cs(f).map((c) => IND[c.ind].sec)).size >= 5 },
  { id: 'private', tier: 1, name: 'No Further Questions', desc: 'Own every share of a company.', t: (f) => f.own.some((k) => (f.st[k] || 0) > .9999) },
  { id: 'vault', tier: 2, name: 'The Vault Was Open', desc: 'Control a bank.', t: (f) => cs(f).some((c) => c.ind === 'BANK') },
  { id: 'single', tier: 1, name: 'Respectable by Association', desc: 'Control a company rated single-A or better.', t: (f) => cs(f).some((c) => c.rat <= 6) },
  { id: 'milk', tier: 2, name: 'The Milk Round', desc: 'Collect $50m of dividends.', t: (f) => ev(f.S, 'divs') >= 50 },
  { id: 'bedside', tier: 2, name: 'Bedside Manner', desc: 'Improve a company\'s credit rating by four notches while you control it.', t: (f) => cs(f).some((c) => f.c.mg[c.id] && f.c.mg[c.id].rat - c.rat >= 4) },
  { id: 'long', tier: 1, name: 'Long-Term Holder', desc: 'Control the same company for five years.', t: (f) => cs(f).some((c) => f.c.mg[c.id] && f.S.day - f.c.mg[c.id].d >= DAYS_YR * 5) },
  { id: 'turtles', tier: 2, name: 'Turtles', desc: 'Control a company through a company through a company.', t: (f) => cs(f).some((c) => cs(f).some((b) => (b.holders[c.id] || 0) > b.shares * .5 && Object.keys(c.holders).some((h) => f.S.cos[h]))) },
  { id: 'lesson', tier: 1, name: 'A Learning Experience', desc: 'Have a company of yours file for bankruptcy.', secret: true, t: (f) => ev(f.S, 'ownbust') > 0 },
  { id: 'removed', tier: 1, name: 'Removed From the Building', desc: 'Lose control of a company you ran.', secret: true, t: (f) => ev(f.S, 'lostctrl') > 0 },
  { id: 'closer', tier: 2, name: 'Always Be Closing Conditions', desc: 'Win three takeover bids.', t: (f) => ev(f.S, 'dealwon') >= 3 },
  // credit
  { id: 'cents', tier: 1, name: 'Cents and Sensibility', desc: 'Buy debt below 40 cents on the dollar.', t: (f) => f.debts.some((x) => x.p.cost / x.p.q < .4) },
  { id: 'parcourse', tier: 2, name: 'Par for the Course', desc: 'Hold debt bought below 60 that now trades above 95.', t: (f) => f.debts.some((x) => x.p.cost / x.p.q < .6 && x.D.px > .95) },
  { id: 'blocking', tier: 1, name: 'Blocking Position', desc: 'Own more than a third of a tranche.', t: (f) => f.debts.some((x) => x.D.face > 0 && x.p.q / x.D.face > 1 / 3) },
  { id: 'required', tier: 2, name: 'The Required Lender', desc: 'Be, personally, the Required Lenders.', t: (f) => f.debts.some((x) => x.D.face >= 50 && x.p.q / x.D.face > (x.D.docs?.thr || .5)) },
  { id: 'bothsides', tier: 1, name: 'Both Sides of the Table', desc: 'Own the stock and the debt of the same company.', t: (f) => f.debts.some((x) => f.st[x.D.co] > .005) },
  { id: 'violence', tier: 2, name: 'Creditor-on-Creditor', desc: 'Launch a liability-management transaction.', t: (f) => LMT_MINE(f.S).some((l) => controls(f.S, 'P', l.co)) || ev(f.S, 'lmtlaunch') > 0 },
  { id: 'classfour', tier: 3, name: 'Class Four, Row One', desc: 'Come out of a chapter 11 owning the company.', t: (f) => ev(f.S, 'fulcrum') > 0 },
  // people
  { id: 'peace', tier: 1, name: 'Peace in Our Quarter', desc: 'Agree a truce with a rival.', t: (f) => f.foes.some((e) => e.truce) },
  { id: 'friend', tier: 2, name: 'An Unlikely Friendship', desc: 'Be liked by a rival, on purpose or otherwise.', t: (f) => f.foes.some((e) => e.mood > .5) },
  { id: 'table', tier: 2, name: 'A Table for One', desc: 'Be disliked by four rivals at the same time.', secret: true, t: (f) => f.foes.filter((e) => e.mood < -.4).length >= 4 },
  { id: 'sandwiches', tier: 2, name: 'There Were Sandwiches', desc: 'Outlast a rival who went bankrupt.', t: (f) => f.foes.some((e) => e.bust && e.bust > t0(f.S)) },
  { id: 'lobby', tier: 1, name: 'Standing in Their Lobby', desc: 'Own 5% of a company a rival controls.', t: (f) => Object.keys(f.st).some((k) => f.st[k] >= .05 && f.S.ents[f.S.cos[k].ctrl]?.kind === 'raider') },
  { id: 'spotless', tier: 3, name: 'Suspiciously Reputable', desc: 'Hold a reputation of 90 or better.', t: (f) => f.P.rep >= 90 },
  { id: 'known', tier: 2, name: 'Known to the Authorities', desc: 'Let your reputation fall to 10.', secret: true, t: (f) => f.P.rep <= 10 },
  { id: 'letters', tier: 1, name: 'Yours Sincerely', desc: 'Answer twenty-five letters.', t: (f) => ev(f.S, 'letters') >= 25 },
];
export function achState(S) { const A = cr(S).ach; return ACHIEVEMENTS.map((a) => ({ id: a.id, name: a.name, desc: a.secret && !A[a.id] ? 'You will know it when it happens.' : a.desc, tier: a.tier, secret: !!a.secret, got: A[a.id] != null, d: A[a.id] ?? null })); }

// ---------- title and reputation ----------
export const TITLES = [
  { name: 'Private Investor', nw: 0, ctrl: 0, deals: 0, rep: 0 }, { name: 'Holder of Record', nw: 20, ctrl: 0, deals: 0, rep: 0, five: true }, { name: 'Shareholder of Note', nw: 75, ctrl: 0, deals: 0, rep: 20, five: true },
  { name: 'Person of Interest', nw: 125, ctrl: 1, deals: 0, rep: 20 }, { name: 'Financier', nw: 350, ctrl: 2, deals: 0, rep: 30 }, { name: 'Corporate Raider', nw: 900, ctrl: 2, deals: 1, rep: 30 },
  { name: 'Chairman, Various', nw: 2500, ctrl: 4, deals: 2, rep: 35 }, { name: 'Industrialist', nw: 7000, ctrl: 6, deals: 3, rep: 40 }, { name: 'Magnate', nw: 20000, ctrl: 8, deals: 4, rep: 45 },
  { name: 'Systemically Important Person', nw: 60000, ctrl: 10, deals: 5, rep: 50 }, { name: 'The Market', nw: 150000, ctrl: 12, deals: 6, rep: 55 },
];
export function title(S, f = facts(S)) { // pure. Rank reached, and what the next one wants
  const have = { nw: f.nw, ctrl: f.own.length, deals: ev(S, 'dealwon'), rep: S.ents.P.rep }, five = Object.values(f.st).some((x) => x >= .05) || f.own.length > 0;
  const ok = (T) => have.nw >= T.nw && have.ctrl >= T.ctrl && have.deals >= T.deals && have.rep >= T.rep && (!T.five || five || cr(S).five); let i = 0; while (i + 1 < TITLES.length && ok(TITLES[i + 1])) i++;
  const N = TITLES[i + 1]; return { i, name: TITLES[i].name, best: TITLES[Math.max(i, cr(S).title || 0)].name, next: N ? { name: N.name, needs: [{ k: 'nw', label: 'Net worth', want: N.nw, have: have.nw, ok: have.nw >= N.nw }, N.ctrl > 0 && { k: 'ctrl', label: 'Companies controlled', want: N.ctrl, have: have.ctrl, ok: have.ctrl >= N.ctrl }, N.deals > 0 && { k: 'deals', label: 'Bids won', want: N.deals, have: have.deals, ok: have.deals >= N.deals }, N.rep > 0 && { k: 'rep', label: 'Reputation', want: N.rep, have: have.rep, ok: have.rep >= N.rep }, N.five && { k: 'five', label: 'A stake above 5%', want: 1, have: five ? 1 : 0, ok: five }].filter(Boolean) } : null };
}
// Where reputation is heading: money and closings raise it, broken bids, bankruptcies and trouble with
// the authorities lower it. The number itself moves slowly, as reputations do. Pure.
export function repDrivers(S, f = facts(S)) {
  const old = (k, w) => Math.min(6, ev(S, k)) * w, D = [
    ['Track record', clamp(5 * Math.log2(Math.max(f.nw, .01) / f.start), -18, 16)], ['Companies controlled', Math.min(10, f.own.length * 2)], ['Bids won', old('dealwon', 2)], ['Bids abandoned or lost', -old('deallost', 1.5)],
    ['Bankruptcies on your watch', -old('ownbust', 5)], ['Margin calls', -old('mcall', 1.5)], ['Judgments against you', -Math.min(12, 3 * S.suits.filter((x) => x.dft === 'P' && x.status === 'win').length)], ['Regulatory attention', -clamp((S.ents.P.heat || 0) / 5, 0, 20)], ['Standing among rivals', sum(f.foes, (e) => e.mood || 0) * 1.2]];
  return { base: 50, target: clamp(50 + sum(D, (x) => x[1]), 2, 98), now: S.ents.P.rep, drivers: D.map(([label, v]) => ({ label, v })).filter((x) => Math.abs(x.v) >= .3) };
}

// ---------- how it is going ----------
const HURDLE = { heir: .08, partner: .14, associate: .22, intern: .32 }; // the annual return that would impress somebody, given the head start
const HANDICAP = { heir: .85, partner: 1, associate: 1.1, intern: 1.2 };
const years = (S) => Math.max((S.day - t0(S)) / DAYS_YR, 1 / 52), rate = (m, y) => (m > 0 ? Math.pow(m, 1 / y) - 1 : -1);
export function benchmark(S) { // pure. Growth of a dollar since the start: you, the index, the rivals, the hurdle
  const y = years(S), nw = netWorth(S, 'P'), mk = (m) => ({ mult: m, cagr: rate(m, y) }), d = S.opts?.difficulty, you = mk(nw / startCash(S)), index = mk(S.idx / 1000);
  const R = ai.raiders(S).map((e) => ({ id: e.id, name: e.name, m: e.bust ? 0 : netWorth(S, e.id) / Math.max(1e-6, ai.nwAt(S, e.id, t0(S))) })).sort((a, b) => b.m - a.m), h = HURDLE[d] ?? HURDLE.partner, hurdle = { cagr: h, mult: Math.pow(1 + h, y) };
  const beat = R.filter((r) => r.m < you.mult).length, ahead = you.mult > index.mult;
  return { years: y, you, index, hurdle, rivals: { median: mk(median(R.map((r) => r.m))), best: R[0] ? { ...R[0], ...mk(R[0].m) } : null, beat, of: R.length }, ahead,
    text: y < .5 ? 'Too early to say. Everyone says it anyway.' : you.mult > hurdle.mult ? 'Ahead of the index, the hurdle and most of the excuses.' : ahead ? 'Ahead of the index. The index has been informed.' : you.mult > 1 ? 'Making money, though less of it than an index fund, which has no telephone.' : 'Behind the index, and behind the mattress.' };
}
export function score(S) { // pure. 0-1000 before the handicap, graded on the only scale this industry respects
  const f = facts(S), b = benchmark(S), y = Math.max(1, b.years), n = GOALS.filter((g) => S.goals[g.id]).length, A = Object.keys(f.c.ach).length, won = ev(S, 'dealwon'), pts = (x, m) => Math.round(clamp(x, 0, m));
  const poorer = f.foes.filter((e) => e.bust || netWorth(S, e.id) < f.nw).length / Math.max(1, f.foes.length);
  const parts = [
    { k: 'wealth', label: 'Fortune', v: pts(f.nw > 0 ? 160 * Math.log(Math.max(b.you.mult, 1e-3)) / Math.log(Math.pow(1 + b.hurdle.cagr, y)) : 0, 400), max: 400, note: `${b.you.mult.toFixed(2)} times the starting stake` },
    { k: 'alpha', label: 'Against the index', v: pts(75 + (b.you.cagr - b.index.cagr) * 500 * Math.min(1, b.years), 150), max: 150, note: `${spct(b.you.cagr - b.index.cagr)} a year` },
    { k: 'rivals', label: 'Against the rivals', v: pts(75 * b.rivals.beat / Math.max(1, b.rivals.of) + 75 * poorer, 150), max: 150, note: `outgrew ${b.rivals.beat} of ${b.rivals.of}` },
    { k: 'empire', label: 'Empire', v: pts(f.own.length * 6, 60) + pts(won * 8, 40), max: 100, note: `${f.own.length} controlled, ${won} bids won` },
    { k: 'conduct', label: 'Conduct', v: pts(f.P.rep, 100), max: 100, note: f.P.rep >= 70 ? 'references available' : f.P.rep >= 35 ? 'references on request' : 'references declined' },
    { k: 'craft', label: 'Craft', v: pts(50 * Math.min(1, n / 15) + 50 * Math.min(1, A / 52), 100), max: 100, note: `${n} mission${n === 1 ? '' : 's'}, ${A} distinction${A === 1 ? '' : 's'}` },
  ];
  const handicap = HANDICAP[S.opts?.difficulty] ?? 1, total = Math.round(Math.min(1000, sum(parts, (p) => p.v) * handicap)), grade = [[850, 'AAA'], [740, 'AA'], [630, 'A'], [520, 'BBB'], [410, 'BB'], [300, 'B'], [200, 'CCC'], [100, 'CC']].find((g) => total >= g[0])?.[1] || 'D';
  return { total, grade, handicap, parts, bench: b };
}

// ---------- endings ----------
const HOW = { retire: 'retired', retired: 'retired', term: 'term', broke: 'broke', bankrupt: 'broke', jail: 'jailed', jailed: 'jailed' };
function epitaph(S, how, nw, mult) {
  const tier = how === 'broke' || how === 'jailed' ? how : nw >= 1e5 || mult >= 400 && nw >= 5000 ? 'legend' : nw >= 2e4 || mult >= 60 && nw >= 1500 ? 'titan' : nw >= 1500 && mult > 1.4 || mult >= 8 && nw >= 100 ? 'rich' : 'modest';
  const L = EPITAPHS[tier], e = L[Math.floor(rnd(mkRng(`${S.seed}:${how}:${tier}:${S.ents.P.name}`)) * L.length)], fill = (s) => s.replace(/\{who\}/g, S.ents.P.name).replace(/\{amt\}/g, money(nw));
  return { tier, h: fill(e.h), b: fill(e.b) };
}
export function finish(S, how) { // closes the book. Idempotent; the first ending stands
  if (S.over) return S.over; how = HOW[how] || 'retired'; const f = facts(S), P = S.ents.P, y = years(S), c = C(S), nw = f.nw, mult = nw / f.start, b = benchmark(S);
  mile(S, 'end', { retired: `Retired with ${money(nw)}.`, term: `The term ended with ${money(nw)}.`, broke: 'Ran out of other people\'s money.', jailed: 'Left the market in the company of two federal officers.' }[how], how === 'broke' || how === 'jailed' ? -1 : 1);
  if (how === 'retired' && mult >= 5 && c.ach.quit == null) bump(S, 'quit'); const scores = score(S), T = title(S, f), rank = ai.leaderboard(S).find((r) => r.id === 'P')?.rank ?? null;
  S.over = { how, day: S.day, date: fmtDate(S), years: sig(y, 3), title: T.best, epitaph: epitaph(S, how, nw, mult),
    stats: { nw: sig(nw, 6), start: f.start, mult: sig(mult, 4), cagr: sig(b.you.cagr, 4), index: sig(b.index.cagr, 4), rank, peak: sig(Math.max(c.peak, nw), 6), drawdown: sig(c.dd, 3), controlled: f.own.length, everControlled: ev(S, 'control'), dealsWon: ev(S, 'dealwon'), dealsLost: ev(S, 'deallost'), realized: sig(P.stats.realized, 6), tax: sig(P.tax.paid, 5), dividends: sig(ev(S, 'divs'), 5), marginCalls: ev(S, 'mcall'), letters: ev(S, 'letters'), rep: Math.round(P.rep), missions: GOALS.filter((g) => S.goals[g.id]).length, achievements: Object.keys(c.ach).length, best: c.best || null, worst: c.worst || null },
    timeline: (S.flags.tl || []).map((x) => ({ d: x.d, date: fmtDate(S, x.d), t: x.t, tone: x.tone || 0 })), scores, canContinue: how === 'term' || how === 'retired' };
  return S.over;
}

// ---------- the clerk who notices things ----------
const once = (S, k) => { if (!ev(S, k)) bump(S, k); };
function observe(S) {
  const f = facts(S), c = C(S), P = S.ents.P, now = new Set(f.own); if (S.day % DAYS_QTR === 0) f.board = ai.leaderboard(S);
  if (!S.flags.tl?.length) (S.flags.tl = []).push({ d: t0(S), k: 'open', t: `Opened for business with ${money(f.start)} and a telephone.`, tone: 0 });
  if (f.long.length) mile(S, 'first', `First position: ${S.cos[f.long[0]].name}.`);
  // bids
  const D = (c.deals ||= {}), fresh = new Set(); for (const d of ai.finishedDeals(S)) if (d.root === 'P' && !D[d.id]) { const won = ai.wonDeal(d), n = S.cos[d.tgt]?.name || d.tgt; D[d.id] = 1; if (won) fresh.add(d.tgt); if (!won && !d.announced) continue; if (d.moe && won) { mile(S, `deal:${d.id}`, `${d.byName} and ${d.tgtName} became one company, ${d.moe.name}.`, 1); continue; } bump(S, won ? 'dealwon' : 'deallost'); mile(S, `deal:${d.id}`, won ? `Won ${n}${d.kind === 'proxy' ? ' at the ballot' : ''}.` : `Did not get ${n}.`, won ? 1 : -1); } // a private approach that nobody heard about costs nothing
  // stakes and control
  const big = Object.keys(f.st).find((k) => f.st[k] >= .05); if (big && !c.five) { c.five = true; mile(S, 'five', `Crossed 5% of ${S.cos[big].name}. Everybody read the filing.`); }
  for (const id of f.own) {
    const co = S.cos[id]; if (!c.ctrl.includes(id)) { const n = bump(S, 'control'); if (n === 1 || !fresh.has(id)) mile(S, `ctrl:${id}:${S.day}`, `${n === 1 ? 'First company:' : 'Took control of'} ${co.name}.`, 1); if (n === 1) news(S, 'control', {}, { hl: `${P.name} has a company now`, body: `${P.firm} controls ${co.name}. Staff were told by email, which many of them had written.`, cos: [id], imp: 2 }); }
    const m = (c.mg[id] ||= { d: S.day, rat: co.rat }); if (co.rat > m.rat && S.day - m.d < 10) m.rat = co.rat; // orders are counted where they are given, in manage.js
    if (co.status === 'ch11' && !m.bust) { m.bust = true; bump(S, 'ownbust'); mile(S, `bust:${id}`, `${co.name} filed for chapter 11 with you in the chair.`, -1); } if (co.status !== 'ch11') m.bust = false;
  }
  for (const id of c.ctrl) if (!now.has(id)) { const co = S.cos[id], still = co && co.status !== 'dead' && groupStake(S, 'P', co) > .1, away = ai.finishedDeals(S).find((d) => d.moe && d.out === 'done' && d.by === id && S.day - d.d1 < 10); if (away) mile(S, `lost:${id}:${S.day}`, `Gave up control of ${away.byName} in a merger of equals.`); else if (still) { bump(S, 'lostctrl'); mile(S, `lost:${id}:${S.day}`, `Lost control of ${co.name}.`, -1); } else if (co) mile(S, `left:${id}:${S.day}`, co.status === 'dead' ? `${co.name} ceased to exist as a separate company.` : `Sold ${co.name}.`); delete c.mg[id]; }
  c.ctrl = [...f.own];
  // debt held through a court case, and what became of it
  const W = (c.wreck ||= {}); for (const x of f.debts) if (S.cos[x.D.co].status === 'ch11') W[x.D.co] = S.day;
  for (const id of Object.keys(W)) { const co = S.cos[id]; if (co.status === 'ch11') continue; if (co.status !== 'dead' && groupStake(S, 'P', co) >= .2) { bump(S, 'fulcrum'); mile(S, `ful:${id}`, `Walked into ${co.name}'s bankruptcy a creditor and out of it an owner.`, 1); } delete W[id]; }
  if (f.short.some((k) => S.cos[k].status === 'ch11')) once(S, 'shortbust');
  for (const l of LMT_MINE(S)) if (!D[l.id]) { D[l.id] = 1; bump(S, 'lmt'); } for (const l of S.lmts || []) if (!D[l.id] && f.debts.some((x) => x.D.co === l.co)) { D[l.id] = 1; bump(S, 'lmt'); }
  // income, margin, instruments
  const dv = P.tax.div || 0, d0 = c.div0 || 0; if (dv > d0 || dv < d0 && dv > 0) bump(S, 'divs', dv > d0 ? dv - d0 : dv); c.div0 = dv;
  if (P.mc && P.mc.d !== c.mcD) { c.mcD = P.mc.d; bump(S, 'mcall'); mile(S, `mc:${Math.floor(S.day / DAYS_YR)}`, 'The prime broker telephoned about margin.', -1); }
  if (P.port.fut.length) once(S, 'fut'); if (P.port.opt.some((o) => o.cp === 'P' && o.q > 0)) once(S, 'hedge');
  // records
  if (f.nw > c.peak) c.peak = sig(f.nw, 7); else if (c.peak > 0) c.dd = Math.max(c.dd, sig(1 - f.nw / c.peak, 3));
  for (const x of [2, 5, 10, 25, 50, 100, 250, 1000]) if (f.nw >= f.start * x) mile(S, `x${x}`, `Worth ${x} times the opening stake.`, 1); for (const [x, t] of [[1e3, 'A billion'], [1e4, 'Ten billion'], [1e5, 'A hundred billion']]) if (f.start < x && f.nw >= x) mile(S, `bn${x}`, `${t} dollars, before anyone asks for it back.`, 1);
  for (const e of f.foes) if (e.bust && e.bust > t0(S)) mile(S, `rb:${e.id}:${e.bust}`, `${e.firm} failed.`);
  if (S.day % DAYS_QTR === 0 && f.days >= DAYS_QTR) { const h = S.hist.nw, g = h.length > 13 && h.at(-13) > 0 ? sig(f.nw / h.at(-13) - 1, 3) : 0; if (!c.best || g > c.best.g) c.best = { d: S.day, g }; if (!c.worst || g < c.worst.g) c.worst = { d: S.day, g }; }
  if (f.days >= DAYS_YR && f.nw / Math.max(1e-6, ai.nwAt(S, 'P', S.day - DAYS_YR)) > S.idx / (S.hist.idx.at(-53) || 1000)) bump(S, 'alpha1');
  evaluate(S, f); return f;
}
function evaluate(S, f) { // missions and distinctions; called weekly and after a letter or a claim
  const c = C(S);
  for (const g of GOALS) if (!S.goals[g.id] && g.done(f)) { S.goals[g.id] = { d: S.day, claimed: false }; S.log.push({ d: S.day, t: `Mission complete: ${g.title}.` }); }
  for (const a of ACHIEVEMENTS) if (c.ach[a.id] == null && a.t(f)) { c.ach[a.id] = S.day; S.log.push({ d: S.day, t: `Distinction: ${a.name}. ${a.desc}` }); if (a.tier === 3) mile(S, `ach:${a.id}`, `Distinction: ${a.name}.`, 1); }
  const T = title(S, f); if (T.i > (c.title || 0)) { c.title = T.i; mile(S, `title:${T.i}`, `Now described as: ${T.name}.`, 1); S.log.push({ d: S.day, t: `The newspapers have started calling you ${T.name}.` }); }
}

// ---------- correspondence ----------
export function inboxExpiry(S) { // unanswered letters answer themselves, usually badly
  for (const m of S.inbox) if (m.exp != null && !m.done && S.day > m.exp) { m.done = true; m.expired = true; const r = m.def ? act(S, { ...m.def, auto: true }) : null; m.result = r?.msg || 'No reply was sent.'; }
}
function answer(S, a) {
  const m = S.inbox.find((x) => x.id === a.id); if (!m) return { ok: false, msg: 'That letter has been filed somewhere permanent.' }; if (m.done) return { ok: false, msg: 'That letter has already been answered.' };
  if (!m.acts?.length) { m.read = m.done = true; return { ok: true, msg: 'Filed.' }; } const x = m.acts[a.i]; if (!Number.isInteger(a.i) || !x) return { ok: false, msg: 'That is not one of the replies offered.' };
  const r = x.act?.type ? act(S, { ...x.act }) : { ok: true, msg: 'Noted.' }; if (r.ok === false) return r; // the letter stays open if the reply could not be carried out
  Object.assign(m, { read: true, done: true, chosen: a.i, result: r.msg || 'Done.' }); delete m.lapsed; bump(S, 'letters'); return { ...r, ok: true, msg: r.msg || 'Done.' };
}

// ---------- the quarterly edition ----------
const WEIGHT = { crash: 45, recession_start: 40, recession_end: 28, raider_bust: 40, ch11_liquidate: 26, ch11_file: 22, ch11_invol: 22, tender_success: 24, tender_launch: 20, tender_raise: 14, merger_announce: 20, merger_close: 16, merger_break: 16, lbo: 20, proxy_win: 18, proxy_start: 12, greenmail: 14, fraud: 22, sec_charge: 24, uptier: 18, dropdown: 18, doubledip: 18, lmt_suit: 14, lmt_unwound: 18, cmd_corner: 24, geo_shock: 22, credit_crunch: 24, antitrust_block: 16, ch11_exit: 14, control: 10, rate_cut: 10, rate_hike: 10, fallen_angel: 10, spinoff: 9, ipo: 8, market_down: 18, rally: 12, raider_quip: -12, filler: -25, earnings_inline: -20, buyback: -6, upgrade: -5, downgrade: -4, refi: -6, debt_issue: -4, div_raise: -6, cmd_spike: 4, cmd_crash: 4, earnings_beat: 2, earnings_miss: 4 };
const weekIx = (S, day) => S.hist.d.length - 1 - Math.round((S.hist.d.at(-1) - day) / 5);
export const lastEdition = (S) => Math.max(0, qtrIdx(S.day) - 1); // at the start of a game that is the last quarter of the prologue
export function editions(S) { const q1 = lastEdition(S), first = S.news.length ? qtrIdx(S.news[0].d) + (S.news.length >= 890 ? 1 : 0) : q1, out = []; for (let q = Math.max(0, first); q <= q1; q++) out.push({ q, label: fmtQtr(S, q * DAYS_QTR) }); return out.reverse(); }
export function paper(S, q = lastEdition(S)) { // the front page for quarter q. Pure, and the same every time it is opened
  q = Number.isInteger(+q) && +q >= 0 ? Math.min(+q, qtrIdx(S.day)) : lastEdition(S); const d0 = q * DAYS_QTR, d1 = Math.min(S.day, d0 + DAYS_QTR), r = mkRng(`${S.seed}:paper:${q}`), you = S.ents.P, mine = new Set(groupOf(S, 'P'));
  const size = (n) => Math.max(0, ...(n.cos || []).map((k) => (S.cos[k] ? 2.2 * Math.log10(1 + S.cos[k].px * S.cos[k].shares) : 0))), about = (n) => n.hl.includes(you.name) || (n.cos || []).some((k) => mine.has(k));
  const pool = S.news.filter((n) => n.d > d0 && n.d <= d1 && n.body).map((n) => ({ n, s: n.imp * 12 + (WEIGHT[n.key] || 0) + size(n) + (about(n) ? 12 : 0) + rnd(mkRng(n.id + n.hl)) * 3 })).sort((a, b) => b.s - a.s);
  const used = new Set(), keys = {}, take = (max, min = -1e9) => { for (const x of pool) { if (used.has(x.n) || x.s < min || (keys[x.n.key] || 0) >= max || (x.n.cos || []).some((k) => used.has(k))) continue; used.add(x.n); keys[x.n.key] = (keys[x.n.key] || 0) + 1; for (const k of x.n.cos || []) used.add(k); return { id: x.n.id, d: x.n.d, date: fmtDate(S, x.n.d), key: x.n.key, h: x.n.hl, b: x.n.body, cos: x.n.cos || [], tone: x.n.tone, you: about(x.n), section: section(x.n.key) }; } return null; };
  const quiet = { id: null, d: d1, date: fmtDate(S, d1), key: 'filler', h: 'Nothing happened, at length', b: 'Markets were open throughout the quarter and closed when they were supposed to. Several companies issued statements. The editors have read them so that you need not.', cos: [], tone: 0, you: false, section: 'Front Page' };
  const lead = take(1) || quiet, second = [take(1), take(2), take(2), take(2)].filter(Boolean), briefs = Array.from({ length: 7 }, () => take(3)).filter(Boolean);
  // the numbers, first column to last
  const h = S.hist, i0 = clamp(weekIx(S, d0), 0, h.d.length - 1), i1 = clamp(weekIx(S, d1), 0, h.d.length - 1), at = (k, i) => h[k][i] ?? h[k].at(-1) ?? 0, off = Math.max(0, h.d.length - 1 - i1);
  const row = (label, k, fmt, pt, of = (x) => x) => { const v = of(at(k, i1)), w = of(at(k, i0)); return { k, label, v: fmt(v), chg: pt ? `${v - w >= 0 ? '+' : '\u2212'}${Math.abs((v - w) * 1e4).toFixed(0)} bp` : spct(w ? v / w - 1 : 0), up: v >= w }; };
  const cmdRow = (c) => { const p = S.cmd[c].pw, v = p[p.length - 1 - off] ?? p.at(-1) ?? S.cmd[c].px, w = p[p.length - 14 - off] ?? p[0] ?? v; return { k: c, label: CMD[c].name, v: fpx(v), chg: spct(v / w - 1), up: v >= w }; };
  const market = [row('Share index', 'idx', (x) => x.toFixed(0)), row('Short rate', 'short', (x) => pct(x, 2), 1), row('10-year Treasury', 'y10', (x) => pct(x, 2), 1), row('Volatility', 'vix', (x) => x.toFixed(1), 0, vixOf), row('Inflation', 'infl', (x) => pct(x), 1), ...['CL', 'GC', 'HG', 'ZW'].map(cmdRow)];
  const mv = S.order.map((k) => S.cos[k]).filter((c) => c.status === 'public' && c.pw.length > 14 + off && c.px * c.shares > 150).map((c) => ({ co: c.id, name: c.name, px: c.pw[c.pw.length - 1 - off], chg: c.pw[c.pw.length - 1 - off] / c.pw[c.pw.length - 14 - off] - 1 })).sort((a, b) => b.chg - a.chg);
  const league = ['P', ...ai.raiders(S).map((e) => e.id)].map((id) => { const v = ai.nwAt(S, id, d1), w = ai.nwAt(S, id, Math.max(d0, id === 'P' ? t0(S) : 0)); return { id, name: S.ents[id].name, firm: S.ents[id].firm, nw: v, chg: w > 0 ? v / w - 1 : 0 }; }).sort((a, b) => b.nw - a.nw).map((x, i) => ({ rank: i + 1, ...x }));
  // features rotate through the drawer, so nothing repeats until everything has run
  const seed = hash(String(S.seed)), rot = (L, n, step) => Array.from({ length: n }, (_, i) => L[(seed + q * step + i) % L.length]), m = S.mac, idx = at('idx', i1) / Math.max(1e-6, at('idx', i0)) - 1;
  const weather = idx < -.1 ? 'Severe. Boards are advised to remain indoors.' : at('cr', i1) > 1.8 ? 'Credit frozen overnight. Black ice on all refinancings.' : at('vix', i1) > 26 ? 'Squalls, with isolated margin calls.' : idx > .08 ? 'Unseasonably warm. Do not put away the coat.' : m.gap > .015 && q === lastEdition(S) ? 'Fair, with a ring around the moon.' : 'Mild. Spreads tight by evening.';
  return { q, label: fmtQtr(S, d0), date: fmtDate(S, d1, true), no: 4117 + q, name: PAPER.name, motto: rot(PAPER.mottos, 1, 1)[0], price: `$${(2 + Math.floor((q + 2) / 6) * .25).toFixed(2)}`, weather, lead, second, briefs, market, movers: { up: mv.slice(0, 5), down: mv.slice(-5).reverse() }, league, oped: rot(PAPER.op_eds, 1, 1)[0], classifieds: rot(PAPER.classifieds, 4, 4), corrections: rot(PAPER.corrections, 2, 2), page: 1 + Math.floor(rnd(r) * 3) };
}
const section = (k) => (/^(ch11|lawsuit|sec_|lmt_)/.test(k) ? 'Law Courts' : /^(uptier|dropdown|doubledip|pariplus|ae_|exchange|coop|covenant|waiver|missed|refi|debt|upgrade|downgrade|fallen|credit)/.test(k) ? 'Credit & Restructuring' : /^(tender|merger|proxy|stake|pill|greenmail|white|lbo|antitrust|takeover|raider|activist|control|going)/.test(k) ? 'Mergers & Sieges' : /^(cmd|geo)/.test(k) ? 'Commodities & Weather' : /^(rate|recession|expansion|infl|crash|rally|market|vix)/.test(k) ? 'The Economy' : /^ceo/.test(k) ? 'People & Severance' : 'Companies & Markets');

// ---------- a word in your ear ----------
// One to four suggestions, most urgent first, drawn from the actual state of affairs. Pure.
export function advice(S) {
  if (S.over) return []; const f = facts(S), a = f.a, out = [], say = (pri, who, text, screen, params = null) => out.push({ pri, who, text, go: { screen, params } }), nm = (k) => S.cos[k].name, week = Math.floor(S.day / 5), yr = (d) => (d - S.day) / DAYS_YR;
  if (a.excess < 0) say(100, 'trader', `You are ${money(-a.excess)} short on margin. Pick what to sell before the clearing house picks for you.`, 'desk'); else if (a.loan > 0 && a.excess < a.nw * .12) say(88, 'trader', `Margin is thin: ${money(a.excess)} of room on a ${money(a.loan)} loan. One bad open and someone else is running this book.`, 'desk');
  const due = S.inbox.filter((m) => !m.done && m.acts?.length && m.exp != null).sort((x, y) => x.exp - y.exp)[0]; if (due) say(due.exp - S.day <= 3 ? 90 : 62, 'counsel', `${due.from} ${/(accountants|sisters|associates)$/.test(due.from) ? 'are' : 'is'} waiting for an answer: “${due.subj}”. ${due.exp - S.day <= 0 ? 'It lapses today' : `You have ${due.exp - S.day} trading days`}, after which silence is the answer.`, 'inbox', { id: due.id });
  for (const co of f.own.map((k) => S.cos[k])) {
    if (co.status === 'ch11') { say(80, 'counsel', `${co.name} is in court. Equity holders who wait to be told the plan tend not to like it.`, 'court', { co: co.id }); continue; }
    const wall = debtsOf(S, co).filter((D) => D.face > 0 && D.mat - S.day < 400).sort((x, y) => x.mat - y.mat)[0], short = wall && wall.face - Math.max(0, liquidity(S, co) - minCash(co));
    if (co.dis) say(95, 'counsel', `${co.name} has missed something it owed. There is a grace period, and it is short. Refinance, restructure, or choose a courthouse.`, 'lmt', { co: co.id });
    else if (wall && short > 0) say(yr(wall.mat) < .5 ? 86 : 72, 'counsel', `${co.name} owes ${money(wall.face)} on its ${wall.name}, ${Math.max(1, Math.round(yr(wall.mat) * 12))} months away, and has ${money(Math.max(0, co.cash))} in the bank. Companies die of a date.`, 'empire', { co: co.id });
    else if (co.h > .12) say(66, 'counsel', `The market gives ${co.name} about a ${pct(1 - Math.exp(-co.h * 2), 0)} chance of default within two years. A liability-management deal is cheapest while lenders are nervous and not yet organised.`, 'lmt', { co: co.id });
    const D = totalDebt(S, co), e = estEbitda(co), spare = co.cash - minCash(co) * 4; if (co.h < .02 && spare > Math.max(3, e * .5)) say(38, 'banker', `${co.name} is sitting on ${money(spare)} it does not need. Shareholders have a use for that, and you are the principal shareholder.`, 'empire', { co: co.id }); else if (co.h < .012 && e > 5 && D < e * .8 && fcfRun(S, co) > 0) say(30, 'banker', `${co.name} owes barely ${(D / e).toFixed(1)} times EBITDA. Somebody will borrow against it eventually. It might as well be you.`, 'empire', { co: co.id });
    for (const Dt of debtsOf(S, co)) { const x = f.foes.find((r) => (Dt.holders[r.id] || 0) > Dt.face * .25); if (x && Dt.face > 5) { say(56, 'fixer', `${x.short} owns ${pct(Dt.holders[x.id] / Dt.face, 0)} of ${co.name}'s ${Dt.name}, bought at ${cents(x.port.debt[Dt.id]?.cost / x.port.debt[Dt.id]?.q)}. Nobody of that sort buys a loan for the interest.`, 'lmt', { co: co.id }); break; } }
    if ((f.st[co.id] || 0) < .5) for (const x of f.foes) { const s = groupStake(S, x.id, co); if (s > .03) { say(70, 'fixer', `${x.short} has ${pct(s)} of ${co.name}, and has not mentioned it to you. You hold ${pct(f.st[co.id] || 0)}. I would close the gap in one direction or the other.`, 'company', { co: co.id }); break; } }
  }
  for (const k in f.st) {
    const co = S.cos[k], s = f.st[k]; if (co.ctrl === 'P' || co.status !== 'public') continue;
    if (co.def.pill && s >= co.def.pill * .75 && s < co.def.pill) say(74, 'counsel', `You hold ${pct(s)} of ${co.name}, whose poison pill goes off at ${pct(co.def.pill, 0)}. Stop there, or bid for the whole thing and ask the board to redeem it.`, 'deals', { co: k });
    else if (s >= .04 && s < .05) say(52, 'banker', `${pct(s, 2)} of ${co.name}. Past five percent you file a 13D and the street reprices it for you. Decide what you want before you say so.`, 'company', { co: k });
    if (s * co.shares * co.px > f.nw * .35 && s <= .5) { const wait = (co.rd - (S.day % DAYS_QTR) + DAYS_QTR) % DAYS_QTR, hedged = f.P.port.opt.some((o) => o.und?.id === k && o.cp === 'P' && o.q > 0); if (!hedged) say(wait <= 8 ? 58 : 44, 'trader', `${co.name} is ${pct(s * co.shares * co.px / f.nw, 0)} of what you are worth${wait <= 8 ? `, and it reports in ${wait || 'under one'} days` : ''}. A put costs a premium. Being wrong costs more.`, 'options', { co: k }); }
  }
  const live = S.deals.map((d) => ({ d, co: S.cos[d.tgt] })).filter((x) => x.d.announced !== false && x.d.px > 0 && x.co?.status === 'public' && x.d.root !== 'P' && x.d.kind !== 'proxy').map((x) => ({ ...x, sp: x.d.px / x.co.px - 1 })).sort((x, y) => y.sp - x.sp)[0];
  if (live && live.sp > .05 && live.sp < .6) say(36, 'trader', `${live.co.name} trades ${pct(1 - live.co.px / live.d.px)} below the bid. Either the market knows something about the regulator or it is being generous.`, 'deals', { id: live.d.id });
  // distressed paper with a loose document: where the lawyers will be next year
  let best = null; for (const id of S.order) { const co = S.cos[id]; if (co.status !== 'public' || co.h < .08 || co.ctrl === 'P') continue; for (const i of co.debt) { const D = S.debts[i], x = D?.docs; if (!x || D.kind === 'RCF' || D.rank >= 40 || D.face < 40 || D.px > .72 || D.px < .12) continue; const loose = (x.prs === 'req' ? 1 : 0) + (x.buy === 'open' || x.buy === 'purchase' ? 1 : 0) + (x.antiSub ? 0 : 1) + (x.jc ? 0 : .5); if (loose >= 2.5 && (!best || loose - D.px > best.s)) best = { s: loose - D.px, D, co }; } }
  if (best) say(f.days < 60 ? 24 : 42, 'counsel', `${best.co.name}'s ${best.D.name} trades at ${cents(best.D.px)}, and the document would let a majority do almost anything to the minority. I would want to be the majority.`, 'lmt', { co: best.co.id });
  if (S.mac.short > yld(S, 10) + .002) say(33, 'trader', `The curve is inverted: ${pct(S.mac.short, 2)} overnight against ${pct(yld(S, 10), 2)} for ten years. That has usually meant a recession, and falling rates afterwards. Long Treasuries are how one says so politely.`, 'credit', { tab: 'gov' });
  else if (S.mac.cr > 1.9) say(34, 'banker', `Credit is shut. Nobody can refinance, so nobody can refuse. If you have cash, this is what it was for.`, 'credit', { tab: 'corp' });
  const free = a.cash + a.eqS, held = ['eq', 'debt', 'gov', 'muni'].some((k) => Object.keys(f.P.port[k] || {}).length) || f.P.port.fut.length + f.P.port.opt.length + f.P.port.swp.length > 0; // what a short sale brought in is owed to whoever lent the shares
  if (free > f.nw * .6 && f.nw > 0) { // something definite to look at, not the same thing every week
    const T = ai.scan(S).rows.filter((r) => r.cheap > .12 && r.h < .02 && r.lev < 3 && r.mc > f.nw * .4 && !r.co.ctrl && !r.co.deal && r.co.segs[0].q > .45).sort((x, y) => y.cheap - x.cheap).slice(0, 8), r = T[Math.floor(rnd(mkRng(`${S.seed}:idle:${Math.floor(week / 4)}`)) * T.length)];
    const idle = !held ? 'All of you is cash.' : free > f.nw * .95 ? 'Nearly all of you is cash.' : `${pct(free / f.nw, 0)} of you is cash.`;
    say(f.days < 40 ? 40 : 46, r ? 'banker' : 'trader', r ? `${idle} ${r.co.name} looks about ${pct(1 - Math.exp(-r.cheap), 0)} below what its cash flows are worth, and owes ${r.lev < .1 ? 'nobody anything' : `${r.lev.toFixed(1)} times EBITDA`}.` : `${idle} Bills pay ${pct(yld(S, .5), 2)} and ask no questions.`, r ? 'company' : 'credit', r ? { co: r.id } : { tab: 'gov' });
  }
  const g = goalState(S), nx = g.missions.find((m) => m.current); if (nx && f.days < DAYS_YR * 2) say(f.days < 30 ? 48 : 28, 'banker', `Next on the list: ${nx.title.charAt(0).toLowerCase()}${nx.title.slice(1)}. It pays ${money(nx.reward.cash)}, and more if you were going to do it anyway.`, nx.where.screen, nx.where.params);
  if (!out.length) { const who = ['counsel', 'banker', 'trader', 'fixer'][week % 4], L = ADVISORS[who].lines.idle; say(1, who, L[Math.floor(rnd(mkRng(`${S.seed}:adv:${week}`)) * L.length)], { counsel: 'credit', banker: 'deals', trader: 'stocks', fixer: 'rivals' }[who]); }
  const seen = {}; return out.sort((x, y) => y.pri - x.pri).filter((x) => { const k = x.go.screen + (x.pri > 65 ? x.go.params?.co || x.go.params?.id || '' : x.who); return seen[k] ? false : (seen[k] = true); }).slice(0, 4).map(({ who, text, go }) => ({ who, text, go }));
}

// ---------- the clock ----------
function daily(S) {
  if (S.flags.prologue) return; inboxExpiry(S); if (S.over) return;
  const c = C(S), a = S.ents.P.nwd?.at(-1); // yesterday's close: cheap, and a day late is how these things arrive
  if (a < 0) { // under water. The broker sells first; if ten days of that does not help, nothing will
    c.sunk ??= S.day; if (S.day === c.sunk) { const P = S.ents.P; mile(S, `sunk:${S.day}`, 'Net worth went below zero.', -1); inbox(S, { from: 'Counsel', subj: 'You owe more than you own', body: `${P.firm} is worth ${money(a)}, which is to say less than nothing. If that is still true in two weeks, the creditors will ask me for the keys, and I will have to give them something.`, kind: 'insolvent', pause: true }); }
    else if (S.day - c.sunk >= 10 && netWorth(S, 'P') < 0) finish(S, 'broke');
  } else c.sunk = null;
  if (!S.over && S.endDay && S.day >= S.endDay && !S.flags.sandbox) { observe(S); finish(S, 'term'); }
}
function weekly(S) {
  if (S.flags.prologue || S.over) return; const f = observe(S), R = repDrivers(S, f); S.ents.P.rep = sig(clamp(R.now + (R.target - R.now) * .015, 0, 100), 5);
}

const SEEN = ['report', 'lab', 'docs', 'paper', 'codex', 'court']; // screens the interface may tell us have been looked at
const actions = {
  'inbox.answer': { run: answer },
  'inbox.read': { always: true, run(S, a) { const m = S.inbox.find((x) => x.id === a.id); if (!m) return { ok: false, msg: 'That letter has been filed somewhere permanent.' }; m.read = true; if (!m.acts?.length) m.done = true; return { ok: true, msg: 'Read.' }; } },
  'inbox.clear': { always: true, run(S) { const n = S.inbox.length; S.inbox = S.inbox.filter((m) => !m.done); return { ok: true, n: n - S.inbox.length, msg: `${n - S.inbox.length} letters filed. The rest want something.` }; } },
  'watch.toggle': { always: true, run(S, a) { const co = S.cos[a.co]; if (!co || co.status === 'dead' && !S.watch.includes(a.co)) return { ok: false, msg: 'There is no such company to watch.' }; const on = !S.watch.includes(a.co); S.watch = on ? [...S.watch, a.co] : S.watch.filter((x) => x !== a.co); return { ok: true, on, msg: on ? `Watching ${co.name}.` : `No longer watching ${co.name}.` }; } },
  'career.seen': { run(S, a) { if (!SEEN.includes(a.k)) return { ok: false, msg: 'Nobody is counting that.' }; bump(S, a.k); const g = GOALS.find((x) => x.id === a.k); if (g && !S.goals[g.id]) evaluate(S, facts(S)); return { ok: true, n: ev(S, a.k), msg: 'Noted.' }; } },
  'goal.claim': { run(S, a) {
    const g = GOALS.find((x) => x.id === a.id); if (!g) return { ok: false, msg: 'There is no such mission.' }; const f = facts(S); if (!S.goals[g.id] && g.done(f)) S.goals[g.id] = { d: S.day, claimed: false }; const s = S.goals[g.id];
    if (!s) return { ok: false, msg: `Not yet. ${g.title} is still to be done.` }; if (s.claimed) return { ok: false, msg: 'You have been paid for that already.' };
    s.claimed = true; const amt = purse(S, g); cash(S, 'P', amt, 'other'); addRep(S, g.reward.rep); return { ok: true, amt, tip: g.reward.tip, msg: `${money(amt)} received. ${g.reward.tip}` };
  } },
  'game.retire': { run(S) { observe(S); const o = finish(S, 'retired'); return { ok: true, over: true, msg: `You retire as ${o.title}, worth ${money(o.stats.nw)}. The obituary has been filed early, as a courtesy.` }; } },
  'game.continue': { always: true, run(S) { if (!S.over) return { ok: false, msg: 'Nothing has ended.' }; if (!S.over.canContinue) return { ok: false, msg: S.over.how === 'jailed' ? 'The authorities have other plans for you.' : 'There is nothing left to continue with.' }; S.flags.sandbox = true; S.flags.past = [...(S.flags.past || []), { day: S.over.day, how: S.over.how, total: S.over.scores.total, grade: S.over.scores.grade }]; S.flags.tl = (S.flags.tl || []).filter((x) => x.k !== 'end'); S.over = null; S.endDay = null; mile(S, `encore:${S.day}`, 'Came back to the office. Nobody was surprised.'); return { ok: true, msg: 'The obituary has been withdrawn. The market is still open.' }; } },
};
export default { daily, weekly, actions };
