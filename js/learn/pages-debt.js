// What the debt pages and their tickets say, in plain words. The shape is in docs/LEARN.md; pages.js has the finished ones.
// Where a page has worked a figure out in a function of its own, it is read off the open page (stands, box), so it cannot differ from it. A figure that does not stand there today is left out.
import { G, local } from '../ui/kit.js';
import { yld, capital, defaultEV, estEbitda } from '../engine/valuation.js';
import { debtsOf } from '../engine/ledger.js';
import { effCpn } from '../engine/company.js';
import { account, PTAX } from '../engine/market.js';
import { caseOf, caseById, caseView } from '../engine/ch11.js';
import * as MU from '../engine/muni.js';
import * as c9 from '../engine/c9.js';
import { ISSUER, PLEDGE } from '../data/munis.js';
import { pd1, capTable } from '../analytics/dealmath.js';
import { docScore } from '../analytics/screener.js';
import { bondPx } from './debt.js';
import { money, cents, pct, spct, num, mult, sum, DAYS_YR, fmtDate } from '../engine/util.js';

// ---------- reading the open page ----------
const words = (e) => (e.nodeType === 3 ? e.data : /^(style|svg)$/i.test(e.nodeName) ? '' : [...e.childNodes].map(words).join(' ')), main = () => document.querySelector('#main'), page = () => { const m = main(); return m ? words(m).replace(/\s+/g, ' ') : ''; };
const stands = (L) => { const t = page(); return L.filter((f) => f && f.v != null && f.v !== '' && t.includes(String(f.v))).slice(0, 4); };
const box = (label) => { for (const e of main()?.querySelectorAll('.kpi, .facts4 div') || []) { const k = e.querySelector('small'), v = e.querySelector('b'); if (k && v && words(k).trim() === label) return words(v).trim(); } return null; };
const tab = (id, key) => (G.view.id === id ? local(key).tab : undefined); // asked only of the page that is open: a page makes its own memory when it is first drawn
const T = (S, d) => Math.max((d.mat - S.day) / DAYS_YR, .02), one = (n, a, b = a + 's') => `${num(n)} ${n === 1 ? a : b}`, c1 = (x) => (100 * x).toFixed(1), nw = (S) => Math.max(account(S, 'P').nw, 1e-9);

// ---------- Credit ----------
const all = (S) => S.order.map((i) => S.cos[i]).filter((c) => c.status !== 'dead').flatMap((c) => debtsOf(S, c).filter((d) => d.kind !== 'RCF' && d.face >= .05 && (!d.pv || c.status === 'ch11')));
const junk = (S) => { const y = S.hist.cdx?.at(-1); return y != null && { k: 'Insuring junk debt', v: `${num(y * 1e4)} bp`, term: 'credit-default-swap', say: `What it costs a year to insure a basket of weak borrowers: ${pct(y)} of the amount. A bp is a hundredth of a percent. It climbs when lenders take fright, and then most of what is on this page gets cheaper.` }; };
const CREDIT = [
  { page: 'credit', when: (S, p) => !S.debts[p] && !gone(S, p) && tab('credit', 'credit') === 'gov', title: 'Treasuries',
    for: 'What the government pays to borrow, from three months to thirty years. Everybody else’s borrowing is priced from these figures.',
    figures: (S) => { const s = yld(S, 10) - S.mac.short, g = Object.values(S.govs).filter((x) => x.bench === '10-Year Note').sort((a, b) => b.issued - a.issued)[0]; return stands([
      { k: 'Policy rate', v: pct(S.mac.short, 2), term: 'policy-rate', say: 'What the central bank sets, for money lent overnight. Floating loans, and what your cash earns, follow it.' },
      { k: '10-year', v: pct(yld(S, 10), 2), say: 'What you earn a year on ten-year money, if you hold it to the end. Buyers and sellers set this one, by what they expect.' },
      { k: '10-year less policy', v: `${s < 0 ? '−' : '+'}${num(Math.abs(s) * 1e4)} bp`, term: s < -.001 ? 'yield-curve-inversion' : 'yield-curve', say: s < -.001 ? 'Long money pays less than short. People expect the bank to cut, which it mostly does when business is bad.' : s < .004 ? 'Long money pays about what short money does, so nobody is paid to wait.' : 'Long money pays more than short. That is the usual way round: waiting is paid for.' },
      g && { k: `${g.name}, if yields rise a point`, v: spct(bondPx(g.cpn, g.y + .01, T(S, g)) / g.px - 1), term: 'duration', say: 'What it would lose. You are certain to be paid at the end, and by no means certain of the price until then.' }]); },
    first: 'the column “If yields rise a point”. Read it down the list: the later the money comes back, the larger the loss.', lessons: ['price-and-yield', 'duration'] },
  { page: 'credit', when: (S, p) => !S.debts[p] && !gone(S, p) && tab('credit', 'credit') === 'mine', title: 'The debt you hold',
    for: 'Everything you have lent, what it pays you, and what could go wrong with it.',
    figures: () => stands([
      { k: 'Worth today', v: box('Worth today'), say: 'What it would fetch at the prices on the screen. It is not what you will be paid at the end, if all goes well: that is the face amount.' },
      { k: 'Interest a year', v: box('Interest a year'), say: 'What arrives if everybody pays. Loans in bankruptcy count for nothing here, because their interest has stopped.' },
      { k: 'If yields rise a point', v: box('If yields rise a point'), term: 'duration', say: 'What you would be down that day, on paper. Hold on to the end, be paid in full, and it comes back.' },
      { k: 'If every borrower failed', v: box('If every borrower failed'), term: 'recovery-rate', say: 'The bad day, all at once: what you would get back, set against today’s prices. It will not happen all at once. It is there to be looked at.' }]),
    first: (S) => (Object.keys(S.ents.P.port.debt).length ? 'the largest holding. Ask what you would get back if that one borrower failed.' : 'what a bill or a note would pay you on idle cash. It is the smallest risk there is here.'), lessons: ['credit-spread', 'duration'] },
  { page: 'credit', when: (S, p) => !S.debts[p] && !gone(S, p) && tab('credit', 'credit') === 'all', title: 'All debt',
    for: 'Every loan and bond of every listed company, and what each pays whoever buys it today.',
    figures: (S) => { const L = all(S); return stands([{ k: 'Loans and bonds', v: num(L.length), say: 'A company may owe on several at once. Each has its own interest, its own end date and its own place in that company’s queue.' }, junk(S), { k: 'Under 85', v: num(L.filter((d) => d.px < .85).length), term: 'yield-to-worst', say: 'These trade for less than 85 cents on the dollar, so they yield a good deal, if they pay. The price is a fact. The yield is a hope.' }]); },
    first: 'Rank, and only then Yield. Secured debt is paid out of particular things the company owns, before unsecured debt sees any of them. The same yield is worth more higher up.', lessons: ['credit-spread', 'who-is-paid-first'] },
  { page: 'credit', when: (S, p) => !S.debts[p] && !gone(S, p), title: 'Distressed debt',
    for: 'Loans and bonds that trade far below what they promise, because people doubt the promise. Some of them are bargains. The list does not say which.',
    figures: (S) => { const st = tab('credit', 'credit') ? local('credit') : { cap: .85, sec: false }, L = all(S).filter((d) => d.px < st.cap && (!st.sec || d.rank < 40)), n = L.length, cheap = L.filter((d) => d.rec > d.px).length; return stands([junk(S),
      n > 0 && { k: `Under ${cents(st.cap).replace('.0', '')} cents`, v: one(n, 'tranche'), say: `A tranche is one slice of a company’s debt. These promise ${money(sum(L, (d) => d.face))} between them, and can be bought for ${money(sum(L, (d) => d.face * d.px))}.` },
      cheap > 0 && { k: 'Cheaper than a default', v: num(cheap), term: 'recovery-rate', say: 'These cost less than their holders would probably get back if the company failed. That is a comfortable place to be wrong, as long as the estimate is right.' }]); },
    first: 'Price against Recovery, line by line. Recovery is what is thought to come back in a default. Paying less than that is one kind of bet; paying more is a bet that the company lives.', lessons: ['who-is-paid-first', 'credit-spread'] },
];
const gone = (S, p) => typeof p === 'string' && /-\d+$/.test(p) && !S.debts[p] && !S.govs[p]; // paper that no longer exists has a page that explains itself

// ---------- one loan or bond ----------
const bond = (t) => (S, p) => !!S.debts[p] && (tab('credit', 'cr-tr') || 'overview') === t, name = (S, p) => `${S.cos[S.debts[p].co].name} ${S.debts[p].name}`, ch = (S, d) => S.cos[d.co].status === 'ch11';
const rec = (S, d) => ({ k: 'Recovery', v: pct(d.rec, 0), term: 'recovery-rate', say: `What each dollar of it would probably get back ${ch(S, d) ? 'from the case' : 'in a default'}. ${d.rec > d.px ? 'You would pay less than that today.' : d.rec > .95 ? 'It stands so near the front of the queue that it should be whole.' : `At today’s price you would lose ${pct(1 - d.rec / d.px, 0)} of your money.`}` });
const TRANCHE = [
  { page: 'credit', when: bond('terms'), title: name, for: 'The loan paper, put into sentences: what was promised, and what the borrower may do to you without asking.',
    figures: (S, p) => { const d = S.debts[p], s = docScore(d), w = s == null ? null : s <= 3.4 ? 'Tight' : s <= 6 ? 'Mixed' : 'Loose'; return stands([
      { k: 'What it owes on this', v: money(d.face), say: 'The face amount: what is repaid at the end, and what the interest is counted on. What you pay for it today is another matter.' },
      !d.fix && !ch(S, d) && { k: 'Pays now', v: pct(effCpn(S, d), 2), say: 'A floating rate. It goes up and down with the policy rate, so the price has little reason to.' },
      w && { k: 'Documents', v: `${w}, ${num(s, 1)} of 10`, term: 'covenant-lite', say: s <= 3.4 ? 'A lender’s lawyer wrote this. There is little the borrower can do to you behind your back.' : s <= 6 ? 'Some doors are shut, some are open. The gaps are listed, and somebody has read them before you.' : 'Written by the borrower. It leaves room to move assets away from you, or to put other lenders ahead of you.' }]); },
    first: 'the gaps a borrower could use. Each has a name, and a history. They matter little while the company is well, and a great deal once it is not.', lessons: ['when-it-cannot-pay', 'who-is-paid-first'] },
  { page: 'credit', when: bond('holders'), title: name, for: 'Who owns it. Lenders decide by vote, so it matters who they are and how much you have beside them.',
    figures: (S, p) => { const d = S.debts[p], top = Object.keys(d.holders).filter((k) => k !== 'ST').sort((a, b) => d.holders[b] - d.holders[a])[0], a = box('Share of the credit agreement'), t = /Buy to a third \((\$[^)]+)\)/.exec(page())?.[1]; return stands([
      { k: 'Your share', v: a || box('Share of the issue'), term: 'required-lenders', say: `More than half can change most of what the document says. Cutting what you are owed, or paying it later, needs your own consent.${a ? ' The share is counted over everything lent under the same agreement.' : ''}` },
      t && { k: 'More, to a third', v: t, term: 'blocking-position', say: 'Face amount. In chapter 11 a class accepts a plan with two thirds of the amount that votes, so holders of more than a third can make it say no.' },
      top && d.face > 0 && { k: 'The largest holder', v: pct(d.holders[top] / d.face), say: `${top === 'P' ? 'You' : S.ents[top]?.name || S.cos[top]?.name || 'Somebody'}. In a restructuring, this is who gets the first telephone call.` }]); },
    first: 'what kind of lenders they are. A mutual fund wants out, a distressed fund wants the company. You will be in a room with one or the other.', lessons: ['when-it-cannot-pay', 'who-is-paid-first'] },
  { page: 'credit', when: bond('recovery'), title: name, for: 'Who gets what if the business is sold. The stack is paid from the bottom up, until the money runs out.',
    figures: (S, p) => { const d = S.debts[p], c = S.cos[d.co], k = capital(S, c), K = capTable(S, c.id, { points: 31 }), f = K.ok && K.fulcrum; return stands([
      { k: 'The business, today', v: money(k.EV), term: 'enterprise-value', say: `What there is to divide, before costs. All its debts come to ${money(k.D)}.` },
      !ch(S, d) && { k: 'The business, in a default', v: money(defaultEV(k.EV, k.D, k.V)), say: 'Usually less. Customers and suppliers do not wait politely while a company fails.' },
      rec(S, d),
      f && { k: `Where it runs out: ${f.name}`, v: pct(f.rec, 0), term: 'fulcrum-security', say: 'What that debt would get at today’s value. It is paid in part, so its holders often end up with the company instead of their money.' }]); },
    first: 'whether your slice lies below the line or above it. Then switch to the value in a default, and look again.', lessons: ['who-is-paid-first', 'when-it-cannot-pay'] },
  { page: 'credit', when: (S, p) => !!S.debts[p], title: name, for: (S, p) => (S.debts[p].kind === 'RCF' ? 'A revolver: money the banks have promised, which the company draws when it needs it. It is not for sale.' : 'One loan or bond of one company: what it costs, what it pays, and what you would make or lose from here.'),
    figures: (S, p) => { const d = S.debts[p], x = ch(S, d), k = d.ytm > .2 ? 100 : 1e3, sp = (Math.round(d.ytm * k) - Math.round(yld(S, T(S, d)) * k)) / k; return stands([
      { k: 'Price', v: cents(d.px), say: `Cents for each dollar of face. $1m of it costs ${money(d.px)}, and ${x ? 'is a claim in a bankruptcy now, to be paid what the plan or the sale brings' : 'pays back $1m at the end, if it pays'}.` },
      !x && d.ytm < 1 && { k: 'Yield', v: pct(d.ytm, d.ytm > .2 ? 0 : 1), term: 'yield-to-worst', say: `What you earn a year if you hold it to the end and are paid in full. A Treasury of that length pays ${pct(yld(S, T(S, d)))}, so ${sp > 0 ? `${pct(sp)} of it is for the risk` : 'you are paid nothing for the risk'}.` },
      rec(S, d),
      !x && d.kind !== 'RCF' && { k: 'Odds of default, to the end', v: pct(pd1(d.h * T(S, d)), 0), term: 'probability-of-default', say: 'What the price implies, from now until it is due. There is a charge for worry in the price, so defaults are usually rarer than this.' }]); },
    first: (S, p) => { const d = S.debts[p]; return ch(S, d) ? 'Recovery against Price. Nothing else is left to earn: interest has stopped, and what remains is how much, and when.' : d.kind === 'RCF' ? 'where it ranks. The more the company draws, the more debt there is at that place in the queue, sharing what comes.' : d.rec > d.px ? '“Defaults now”. Here that is a gain, on the estimate. The question is how good the estimate is, and how long a court would take.' : '“Paid at maturity” against “Defaults now”. That is what you play for, and what you put up. Then ask how likely the second one is.'; }, lessons: ['credit-spread', 'price-and-yield'] },
];

// ---------- municipal bonds ----------
const isCase = (p) => typeof p === 'string' && /^k\d/.test(p), bd = (S, p) => (typeof p === 'string' && Object.hasOwn(S.muni.bd, p) ? S.muni.bd[p] : null), issuer = (S, p) => bd(S, p)?.is || (typeof p === 'string' && Object.hasOwn(S.muni.is, p) ? p : null);
const priceOf = (S, c, k) => { const L = c9.bondsIn(S, c, k), f = sum(L, (b) => b.f); return f ? sum(L, (b) => b.f * b.px) / f : 0; };
const MUNIS = [
  { page: 'munis', when: (S, p) => !!S.muni && isCase(p) && !c9.caseById(S, p) && S.muni.done.some((d) => d.id === p), title: (S, p) => ISSUER[S.muni.done.find((d) => d.id === p).is].name, for: 'A town that could not pay, and how it ended. It is the game’s invention, like every case here.',
    figures: (S, p) => { const d = S.muni.done.find((x) => x.id === p); return stands([{ k: 'Bondholders got, on average', v: `${(100 * d.all).toFixed(0)} cents`, term: 'plan-of-adjustment', say: 'On each dollar they were owed, in new bonds, at what those were worth on the first day.' }, { k: 'It took until', v: fmtDate(S, d.d1), say: `It began on ${fmtDate(S, d.d0)}. The price somebody pays for a claim has the waiting in it.` }]); },
    first: 'how far apart the classes ended. Which taxes or revenues stood behind each explains most of it.', lessons: ['when-it-cannot-pay', 'tax-free'] },
  { page: 'munis', when: (S, p) => !!S.muni && isCase(p) && !!c9.caseById(S, p), title: (S, p) => ISSUER[c9.caseById(S, p).is].name,
    for: (S, p) => { const c = c9.caseById(S, p); return `${c.stage === 'offer' ? 'A place that cannot pay its bonds, and is asking holders to take less.' : c.stage === 'nocourt' ? 'A place that cannot pay its bonds, and has no court to go to.' : 'A place that cannot pay its bonds, and has gone to court about it.'} Unlike a company it cannot be sold or shut. ${c.stage !== 'nocourt' ? 'Its lenders bargain, and vote.' : c9.classes(c).includes('ULT') && !c.third && !c.nolevy ? 'Its lenders bargain. Those who were promised whatever tax it takes may ask a court to order it.' : 'Its lenders can only bargain, and wait.'}`; },
    figures: (S, p) => { const c = c9.caseById(S, p), L = c9.classes(c).filter((k) => !c.est[k].full), k = L.sort((a, b) => c9.mineOf(S, c, b) - c9.mineOf(S, c, a) || c.est[b].claim - c.est[a].claim)[0], e = k && c.est[k], pen = c.est.PEN, o = e && (c.stage !== 'nocourt' || c.terms) ? e.off : null; return k ? stands([
      { k: `${PLEDGE[k].n}: price`, v: c1(priceOf(S, c, k)), say: `What a dollar of these bonds costs today, in cents. ${c9.mineOf(S, c, k) > 0 ? 'You hold some.' : 'The largest class whose bonds are in question.'}` },
      { k: 'What counsel expects', v: c1(c9.hope(c, k)), term: 'recovery-rate', say: 'Cents on the dollar, in the end. If the price is lower, the difference is your pay for waiting, and for the chance that counsel is wrong.' },
      o != null && { k: 'What is offered', v: c1(o), say: c.stage === 'offer' ? 'What the class gets if enough of its holders accept. An offer is where a negotiation starts, and sometimes where it stops.' : 'What the class gets under the terms on the table, if they are carried and confirmed.' },
      pen && { k: 'Pensions', v: c1(c.stage === 'nocourt' && !c.terms ? pen.est : pen.off ?? pen.est), term: 'chapter-9-pensions', say: 'Cents on the dollar for the pensioners. They are creditors like you, and in life they have come out ahead of most unsecured bonds.' }]) : []; },
    first: 'the date in the dark panel, and what happens on it. Then the price against counsel’s estimate, for the class you would buy.', lessons: ['when-it-cannot-pay', 'tax-free'] },
  { page: 'munis', when: (S, p) => !!S.muni && !!issuer(S, p), title: (S, p) => ISSUER[issuer(S, p)].name,
    for: (S, p) => `${ISSUER[issuer(S, p)].k === 'T' ? 'Who is borrowing, what comes in, what goes out, and the bonds it owes. Taxes stand behind most of them.' : 'A system that borrows against what it charges its users. Its revenues stand behind the bonds, and nobody’s taxes do.'} A real place, with invented finances.`,
    figures: (S, p) => { const id = issuer(S, p), x = S.muni.is[id], b = bd(S, p), town = ISSUER[id].k === 'T', W = b && !b.stop ? MU.afterTax(S, b) : null; return stands([
      W && { k: 'This bond yields', v: pct(W.y, 2), term: 'yield-to-worst', say: `If it is held to the worst date for you, and paid. A Treasury of that length pays ${pct(yld(S, W.T), 2)}, before tax.` },
      W && !b.tx && { k: 'Worth, if taxed', v: pct(W.tey, 2), term: 'taxable-equivalent-yield', say: `What a taxed bond would have to pay to leave you as much. You are taxed at ${pct(PTAX.ord, 0)}.` },
      town ? { k: x.bal < 0 ? 'Short by, a year' : 'Left over, a year', v: money(Math.abs(x.bal * x.rev)), say: `What it takes in, less what it spends. ${x.bal < -.004 ? 'The gap comes out of its reserves, for as long as there are any.' : 'It covers itself, or near enough.'}` } : { k: 'Covers its debt service', v: `${num(x.dn, 2)} times`, term: 'rate-covenant', say: `Net revenue over the interest and principal due in a year. Under 1.20 it has to raise its charges${x.dn < 1 ? '; under 1 it is not earning what it owes' : ''}.` },
      { k: 'Reserves', v: money(Math.max(0, x.res)), say: x.res > .005 ? 'Money put by. It decides how long a bad stretch can last before somebody goes unpaid.' : 'There are none. The next shortfall has nowhere to come from.' }]); },
    first: (S, p) => { const x = S.muni.is[issuer(S, p)]; return x.st > 2 && x.st < 6 ? 'the case, from the button at the top. It has stopped paying, and what matters now is said there.' : x.yrs < 5 ? 'how long it can go on at this rate. The yield is high because others have done that sum.' : ISSUER[x.id].k === 'T' ? 'what stands behind the bond you are looking at: every tax the place can raise, some of them, or only a promise to vote the money.' : 'how many times it covers its debt service, and who its largest customers are.'; }, lessons: ['tax-free', 'credit-spread'] },
  { page: 'munis', when: (S) => !!S.muni, title: 'Municipal bonds', for: 'Bonds of states, cities, school districts, and their waterworks and airports. The interest on most of them is free of federal tax.',
    figures: (S) => { const a = MU.aaa(S, S.muni, 10), t = yld(S, 10), n = t * (1 - PTAX.ord); return stands([
      { k: 'Ten years, exempt', v: pct(a, 2), term: 'municipal-bond', say: 'What the best of them pay for ten years. You keep all of it.' },
      { k: 'Worth, if taxed', v: pct(a / (1 - PTAX.ord), 2), term: 'taxable-equivalent-yield', say: 'The same figure, for comparing with bonds that are taxed. A taxed bond that pays less than this leaves you less.' },
      { k: 'The Treasury pays', v: pct(t, 2), say: `And leaves you ${pct(n, 2)}, once ${pct(PTAX.ord, 0)} of it has gone in tax.` },
      { k: 'The ratio', v: pct(a / t, 0), term: 'municipal-ratio', say: a > t ? 'The exempt bond pays more than the Treasury even before tax. That is rare, and usually means that holders are frightened and selling.' : 'The exempt yield as a share of the Treasury’s. The higher it is, the better these are paid beside Treasuries.' }]); },
    first: 'Worth, if taxed, beside the yield of a company’s bond that you would otherwise buy. Then the rating: from BB down, you are being paid for the chance that they stop.', lessons: ['tax-free', 'credit-spread'] },
];

// ---------- the Liability lab ----------
const LAB = [
  { page: 'lmt', when: (S, p) => !!S.cos[p] || S.lmts.some((l) => l.id === p), title: (S, p) => S.cos[S.cos[p] ? p : S.lmts.find((l) => l.id === p).co].name,
    for: 'What this company could do with its lenders without asking a judge: who would have to agree, who would gain, and who would pay for it.',
    figures: (S, p) => { const c = S.cos[S.cos[p] ? p : S.lmts.find((l) => l.id === p).co], k = capital(S, c), e = estEbitda(c); return stands([
      { k: 'Debt', v: box('Debt'), term: 'leverage-ratio', say: c.pv ? 'Everything it owes.' : e > 0 ? `Everything it owes. It is ${mult(k.D / e)} what it earns in a year, before interest, tax and wear.` : 'Everything it owes. It earns nothing to pay it with.' },
      { k: 'Worth', v: box('Worth'), term: 'enterprise-value', say: k.EV < k.D ? 'The business is worth less than it owes, so somebody will not be paid in full. The argument is about who.' : k.EV < k.D * 1.33 ? `The business. There is ${money(k.EV - k.D)} above the debt. That is a thin cushion, and lenders know it.` : c.h < .05 ? `The business. There is ${money(k.EV - k.D)} above the debt, and lenders sleep on that.` : `There is ${money(k.EV - k.D)} above the debt, if the business fetches that.${c.pv ? '' : ' The prices of its loans say that lenders doubt it.'}` },
      { k: 'Next due', v: box('Next due'), say: 'The date by which it has to repay or borrow again. Most of these deals are made to move it.' },
      { k: 'Implied default', v: box('Implied default'), term: 'probability-of-default', say: 'The odds for the coming year, read off the prices of its debt.' }]); },
    first: (S, p) => (S.cos[S.cos[p] ? p : S.lmts.find((l) => l.id === p).co].status === 'ch11') ? 'the court. This company is in chapter 11, so a judge decides now, and nothing more is done here.' : 'Counsel’s reading, on the tab Document. It says in one line which way the papers leave open. What is barred there cannot be done, however much anybody would like it.', lessons: ['when-it-cannot-pay', 'who-is-paid-first'] },
  { page: 'lmt', when: () => tab('lmt', 'lmt') === 'primer', title: 'Eight ways round', for: 'The deals a company can make with its lenders without a court, one picture each. Before on one side, after on the other.',
    first: 'the lines Who pays and Stopped by. Every one of these takes something from somebody, and nearly every one can be forbidden in the loan papers beforehand.', lessons: ['when-it-cannot-pay', 'who-is-paid-first'] },
  { page: 'lmt', title: 'The Liability lab', for: 'Where companies that owe too much rearrange it with some of their lenders, and sometimes at the cost of the others. All of it depends on what the loan papers allow.',
    figures: (S) => { const live = S.lmts.filter((l) => l.stage === 'soliciting').length, n = /(\d[\d,]*) borrowers show signs of strain/.exec(page())?.[1]; return stands([
      live > 0 && { k: 'Collecting votes now', v: String(live), term: 'liability-management', say: 'Companies that have made their lenders an offer, and are counting answers. A lender who is not asked should wonder why.' },
      n && { k: 'Showing strain', v: n, say: 'Companies that lenders are worried about, ranked by the worry, times how much their papers would let somebody do.' }]); },
    first: 'Eight ways, if you have not seen it. Until you know the moves, the fights are only names.', lessons: ['when-it-cannot-pay', 'who-is-paid-first'] },
];

// ---------- Court ----------
const kaseOf = (S, p) => (p ? caseById(S, p) || caseOf(S, p) : null), short = (n) => n.replace(/ claims| interests/g, ''), closed = (S, p) => { const k = kaseOf(S, p) || (S.cos[p] && !S.cos[p].dis && S.cos[p].ctrl !== 'P' ? S.cases.filter((x) => x.co === p && x.outcome).pop() : null); return k?.outcome ? k : null; };
const COURT = [
  { page: 'court', when: (S, p) => !!p && !closed(S, p) && !!kaseOf(S, p) && S.cos[kaseOf(S, p).co]?.status === 'ch11', title: (S, p) => kaseOf(S, p).name,
    for: 'A company in chapter 11. It goes on trading, nobody may collect old debts from it, and its creditors argue about who gets what until a judge confirms a plan or approves a sale.',
    figures: (S, p) => { const k = kaseOf(S, p), v = caseView(S, k.id), f = v.classes.find((x) => x.key === v.fulcrum), ds = f ? f.debts.map((i) => S.debts[i]).filter(Boolean) : [], F = sum(ds, (d) => d.face), n = v.deadlines[0], left = n && n.day - S.day; return stands([
      f && f.key !== 'EQ' && { k: `Where the money runs out: ${short(f.name)}`, v: money(f.claim), term: 'fulcrum-security', say: 'What that class is owed. It will be paid in part, so it often gets the new shares, and has the most to argue about.' },
      F > 0 && f.key !== 'EQ' && { k: 'Its price', v: cents(sum(ds, (d) => d.face * d.px) / F), say: `Cents for each dollar of claim. ${k.sale?.win ? 'The auction is over, so it is about what the winning bid will pay.' : k.stage === 'confirm' ? 'The plan is confirmed, so it is about what the plan will pay.' : k.stage === 'sale' ? 'Whoever buys here is betting on what the auction brings.' : 'Whoever buys here is betting on what the court will find the business worth.'}` },
      { k: 'The business, at market', v: money(v.valuation.market), term: 'enterprise-value', say: `What there is to divide, as the market sees it. The company would say about ${money(v.valuation.debtor)}, the unsecured creditors about ${money(v.valuation.ucc)}. Each has reasons.` },
      { k: 'Days so far', v: `day ${v.days}`, say: `${n && left >= 0 ? `Next: ${n.label.replace(/\.$/, '')}${left === 0 ? ', today' : left === 1 ? ', tomorrow' : `, in ${left} days`}. ` : ''}Every month has lawyers’ bills in it, and those are paid ahead of most creditors.` }]); },
    first: () => (/Value breaks in/.test(page()) ? 'the line in the dark panel that says where value breaks. Those creditors decide most of it. Then the tab Classes: who stands ahead of them, and who behind.' : 'the dark panel, which says what is left to happen, and when. Then the tab Classes: who gets what, from the front of the queue to the back.'), lessons: ['when-it-cannot-pay', 'who-is-paid-first'] },
  { page: 'court', when: (S, p) => !!closed(S, p) && !!closed(S, p).result, title: (S, p) => closed(S, p).name, for: 'A bankruptcy that is over. This is who got what, which is the only part that anybody remembers.',
    figures: (S, p) => { const k = closed(S, p), L = k.result.rec.filter((r) => r.claim > 0), b = L.find((r) => r.key !== 'DIP' && r.rec < .995); return stands([
      { k: 'Debt afterwards', v: box('Debt afterwards'), say: `It had ${money(k.D0)} when it went in. Getting rid of the difference is what the case was for.` },
      { k: 'Fees', v: box('Fees'), say: 'Paid by the company, to the lawyers and advisers of nearly everybody.' },
      b && { k: `${short(b.name)}: cents on the dollar`, v: num(b.rec * 100, b.rec < .0995 ? 1 : 0), term: 'fulcrum-security', say: 'The first class in the queue that was not paid in full. Whoever bought it for less than this during the case did well.' }]); },
    first: 'What each class got, from the top down. Look for the place where the cents fall from 100 to a few.', lessons: ['who-is-paid-first', 'when-it-cannot-pay'] },
  { page: 'court', when: (S, p) => !!S.cos[p] && S.cos[p].status !== 'dead' && S.cos[p].status !== 'ch11' && !closed(S, p) && debtsOf(S, S.cos[p]).some((d) => d.face > .01), title: (S, p) => S.cos[p].name, for: 'What would happen if this company went to court. It has not. The figures say who would be paid, and how much.',
    figures: (S, p) => { const c = S.cos[p], k = capital(S, c); return stands([
      { k: 'What it owes', v: money(k.D), say: 'All its loans and bonds together.' },
      { k: 'The business', v: money(k.EV), term: 'enterprise-value', say: k.EV < k.D ? `Worth ${money(k.D - k.EV)} less than it owes. That is the gap a bankruptcy would have to share out.` : 'Worth more than it owes, so on these figures lenders would be paid and shareholders keep something.' },
      { k: 'Cash in the bank', v: money(c.cash), term: 'liquidity', say: 'Owing too much is seldom what makes a company file. Running out of this is.' }]); },
    first: (S, p) => (S.cos[p].dis ? 'the date in the dark panel. A payment has been missed, and its creditors can count.' : 'the table “Buy in before the petition”: what each class costs, beside what it would get.'), lessons: ['who-is-paid-first', 'when-it-cannot-pay'] },
  { page: 'court', when: (S, p) => !p && tab('court', 'ct') === 'suits', title: 'Your litigation', for: 'The suits you have brought, and those brought against you. Counsel puts odds on each, and sends a bill every month until it ends.',
    figures: () => stands([{ k: 'Expected outcome', v: box('Expected outcome'), say: 'What each suit could bring or cost, times its odds, added up. No single one will end at its average.' }, { k: 'Legal bills', v: box('Legal bills'), say: 'What the lawyers cost you a month, whoever wins.' }]),
    first: 'whether a suit is worth more than its bills. If it is not, settling is cheaper than being right.', lessons: ['when-it-cannot-pay'] },
  { page: 'court', when: (S, p) => !p && tab('court', 'ct') === 'sec', title: 'The regulator', for: 'What the Commission has noticed about you, and what it may do about it. It minds trading on what others do not know, and buying up companies without telling anybody.',
    figures: (S) => stands([{ k: 'Heat, of 100', v: num(S.ents.P.heat || 0), term: 'investigation-risk', say: `How much attention you have drawn. ${(S.ents.P.heat || 0) < 20 ? 'Under 20 the staff has other things to read.' : 'Over 20 an inquiry can begin.'} It halves in about nine months of good behaviour.` }]),
    first: 'What caused it, if anything did. Those are the habits to change.', lessons: ['when-it-cannot-pay'] },
  { page: 'court', when: (S, p) => !p, title: 'Court', for: 'Companies that could not pay, and are being sorted out by a judge. Some are sold, some are handed to their lenders, some are closed.',
    figures: (S) => { const e = main()?.querySelector('.ct-case'), n = S.cases.filter((c) => !c.outcome).length, at = (l) => { for (const s of e?.querySelectorAll('.ct-facts span') || []) if (words(s.querySelector('i')).trim() === l) return words(s.querySelector('b')).trim(); return null; }, who = e && words(e.querySelector('.b')).trim(), px = e && words(e.querySelector('.ct-px')).trim(); return stands([
      n > 0 && { k: 'Cases open', v: String(n), term: 'chapter-11', say: 'Companies that are in chapter 11 today. Each goes on trading while the argument lasts.' },
      { k: `${who}: debt`, v: at('Debt'), say: `What it owes. The business is thought to be worth ${at('Worth')}, and the difference is what the case is about.` },
      px && /^\d/.test(px) && { k: `${who}: fulcrum price`, v: px, term: 'fulcrum-security', say: `Cents on the dollar for the class where the money runs out, here ${at('Breaks in')}. Whoever holds most of it often ends up with the company.` }]); },
    first: (S) => (S.cases.some((c) => !c.outcome) ? 'Breaks in, on the first case. It names the creditors who will not be paid in full, and so will do most of the talking.' : 'Close to filing. These companies have not gone to court yet, and their debt is priced as if they might.'), lessons: ['when-it-cannot-pay', 'who-is-paid-first'] },
];
export const PAGES_DEBT = [...CREDIT, ...TRANCHE, ...MUNIS, ...LAB, ...COURT];

// ---------- the tickets ----------
const buy = (x) => x.side > 0, dead = (x) => x.c?.status === 'ch11';
const SAME = [ // lines that a loan, a bond and a Treasury have in common
  [/^(Average price|Fill price|Price)$/, (v, x) => `Cents for each dollar of face. ${dead(x) ? 'The face is what is claimed, and not what will be paid.' : 'The face is what is paid back at the end, if it is paid.'}${x.c ? buy(x) ? ' A large order costs more than the screen says, because few sellers are waiting.' : ' A large order brings less than the screen says, because few buyers are waiting.' : ''}`],
  [/^(Yield at that price|Yield)$/, (v, x, S) => (dead(x) ? 'It pays no interest in court, so this says only how far the price lies under 100.' : `What you earn a year if you pay this, hold it to the end and are paid in full. ${x.c ? `A Treasury of that length pays ${pct(yld(S, T(S, x.d)))}. The rest is for the risk that you are not.` : 'Nobody doubts that you will be.'}`), 'yield-to-worst'],
  [/^Yield given up$/, 'What the buyer will earn on it, and you will not. Ask what you mean to do with the money instead.', 'yield-to-worst'],
  [/^(You pay|Cost)$/, 'What leaves your account today, with any interest due to the seller in it.'],
  [/^(You receive|Proceeds)$/, 'What arrives in your account today. Any tax comes later.'],
  [/accrued interest$/, (v, x) => `Interest that has built up since the last payment. ${buy(x) ? 'It belongs to the seller, so you pay for it now and get it back with the next payment.' : 'It is yours, so the buyer pays you for it now.'}`, 'accrued-interest'],
  [/^(Cash left|.+ has left)$/, 'What is still there afterwards. Cash is dull, and it is what answers a margin call.'],
  [/^(Borrowed from the broker|Of which borrowed on margin)$/, (v, x) => `More than you have. The broker lends it at the rate shown, with your holdings as security.${x.d ? ' It pays only if the bond earns more than that.' : ''}`, 'margin-account'],
  [/^The most you could pay, on margin$/, 'Your own money, and all that the broker would lend on top. It is a limit and not a suggestion.', 'margin-account'],
  [/^Free cash$/, 'What this company has to spend. A company has no broker to borrow from.'],
  [/^Interest,? a year$/, (v, x, S) => (dead(x) ? 'In court most debts earn nothing until the case is over. What you make is what the class recovers, less the price.' : /none/.test(v) ? 'It pays none. You earn the difference between the price and the face, all at the end.' : x.c && !x.d.fix ? 'What arrives each year at today’s rates. It floats: the policy rate, and something fixed on top.' : 'What arrives each year, whatever happens to rates or to the price.')],
  [/^(Matures|Pays back)$/, (v, x) => (dead(x) ? 'The day it was due. A plan or a sale decides now, and will not wait for it.' : 'The day it ends, and the face amount is paid back.')],
  [/^If yields rise a point$/, 'What you would lose on paper that day. If you hold it to the end and it pays in full, you get it back. If you have to sell, you do not.', 'duration'],
];
const BOND_LINES = [...SAME,
  [/^Ranking$/, (v, x) => `Its place in the queue if the company fails. ${x.d.rank < 40 ? 'It has a lien, so it is paid out of what was pledged to it before others see any of that.' : x.d.rank < 50 ? 'It has a promise and no lien. Secured lenders come first.' : 'It comes behind the other lenders.'}`, 'seniority'],
  [/^Rating$/, 'What an agency thinks of the company, from AAA down to D. BBB- and better is called investment grade. Agencies are careful, and often late.', 'investment-grade'],
  [/^Your share of the class$/, (v) => (/disregarded/.test(v) ? 'You run the borrower, so your vote does not count among its lenders. You are still paid.' : 'Your part of the votes. In court, more than a third can make the class refuse a plan. Outside it, more than half can change most of the papers, but usually cannot cut or delay your claim without your consent.'), 'required-lenders'],
  [/^Paid at maturity$/, 'What you make if nothing goes wrong: all the interest, and the face amount at the end.'],
  [/^Refinanced in a year$/, 'What you make if the company borrows elsewhere and repays you early. That happens most when it is doing well.', 'refinancing'],
  [/^Nothing changes$/, 'A year of interest, and a price worked out afresh with a year less to run.'],
  [/^Defaults now$/, (v, x) => `If it failed today, you would look for about ${cents(x.d.rec)} on each dollar of face, after a year or so in court. This is the figure to choose your size by.`, 'recovery-rate'],
  [/^Worth (25% less|today’s value|25% more)$/, (v, x) => 'What you would make if the case ends with the business at that value. What you get depends on it more than on anything else.', 'recovery-waterfall'],
  [/^Average price paid$/, 'What yours cost you, cents for each dollar of face.'],
  [/^Gain on the sale$/, 'What you get, less what you paid. The interest you collected on the way is not in it.'],
  [/^Left afterwards$/, 'The face amount you would still hold.'],
];
const yearOf = /^Yield(, if called in \d+| to \d+)$/;
export const SHEETS_DEBT = {
  bond: { title: 'This ticket, line by line', for: (S, x) => `An order to ${buy(x) ? 'buy' : 'sell'} part of what ${x.c.name} owes. ${buy(x) ? 'You take over somebody else’s loan, with its place in the queue.' : 'Whoever buys it takes over your loan, and your place in the queue.'} Nothing happens until you press the last button.`, lines: BOND_LINES,
    first: (S, x) => { if (!buy(x)) return 'Yield given up. If you know nothing better to do with the money, that is what the sale costs you each year.'; if (x.as !== 'P') return 'Whose money it is. This one is bought by a company you run, out of its cash.'; const d = x.d, part = x.cost * Math.max(0, 1 - d.rec / d.px), n = nw(S); if (dead(x)) return `what the class should recover: about ${cents(d.rec)}, against a price of ${cents(d.px)}. The gap has to pay you for the wait.`; return d.rec >= d.px ? `the recovery, about ${cents(d.rec)}. It is more than the price, so on that estimate even a default would pay you. Estimates are made by people.` : `the size. A default today would cost you about ${money(part)}, which is ${part / n < .001 ? 'less than 0.1%' : pct(part / n)} of what you are worth. Compare that with the interest.`; }, lessons: ['credit-spread', 'who-is-paid-first'] },
  gov: { title: 'This ticket, line by line', for: (S, x) => `An order to ${buy(x) ? 'lend to' : 'stop lending to'} the government, which always pays. All that can go wrong is that the price falls before the end. Nothing happens until you press the last button.`,
    lines: [...SAME, [/^Owned now$/, 'The face amount you hold already.']],
    first: (S, x) => (buy(x) ? `how long it runs: ${num(T(S, x.d), 1)} years. Money you will need sooner belongs in something shorter, because the price on the day you sell is anybody’s guess.` : 'whether you need the money now. Kept to the end it pays its face; sold today it brings today’s price.'), lessons: ['price-and-yield', 'duration'] },
  muni: { title: 'This ticket, line by line', for: (S, x) => (x.b.stop ? `An order to ${buy(x) ? 'buy' : 'sell'} bonds of a place that has stopped paying. The price is a guess at what will come of it. Nothing happens until you press the last button.` : `An order to ${buy(x) ? 'buy' : 'sell'} a municipal bond${x.b.tx ? '. This is one of the few whose interest is taxed' : ', whose interest is free of federal tax'}. Nothing happens until you press the last button.`),
    lines: [
      [/^Average price$/, (v, x) => `These trade seldom, and through a dealer. ${buy(x) ? 'You pay a little more than the screen says' : 'You get a little less than the screen says'}, and the difference is his living. Small orders pay most for it.`, 'evaluated-price'],
      [/^You pay$/, 'What leaves your account today.'], [/^You receive$/, 'What arrives in your account today.'],
      [yearOf, (v, x) => `What it earns a year from this price, if it pays. ${x.b.call ? 'The issuer may repay it early, and does so when that suits the issuer. This is reckoned to whichever date is worse for you.' : 'It is reckoned to the last day.'}`, 'yield-to-worst'],
      [/^Worth, if it were taxed$/, `What a taxed bond would have to pay to leave you as much, at your rate of ${pct(PTAX.ord, 0)}. Compare this one with companies’ bonds.`, 'taxable-equivalent-yield'],
      [/^A Treasury that long leaves you$/, 'What the government’s bond of that length pays, less your tax on it. It is the thing to beat, because it is the safer of the two.'],
      [/^This leaves you$/, (v, x) => `What stays with you each year. ${x.b.px < .9975 ? 'The interest is exempt. The gain from buying it under 100 is not.' : 'The interest is exempt, so that is all of it.'}`, 'tax-exemption'],
      [/^This leaves you, after tax$/, 'This one is taxed like a company’s bond, so what counts is the figure after your tax.', 'pension-obligation-bond'],
      [/^Interest(, a year| you give up, a year)$/, (v, x) => (x.b.tx ? 'The interest, before your tax on it.' : 'The interest. None of it goes on your tax return here.')],
      [/^Long rates up a point$/, 'What it would be worth, and what you would be down, if long yields rose a point tomorrow. Long bonds feel it most.', 'duration'],
      [/^Down a point$/, 'And if they fell a point. It gains less than it would have lost if the issuer can call it, because then he borrows again for less and repays you.', 'convexity'],
      [/^Paid over par$/, 'You pay more than 100 and get 100 back. The yield already allows for that. On an exempt bond the difference cannot be deducted.', 'bond-premium'],
      [/^Bought under par$/, (v, x) => `You pay less than 100 and get 100 back. That gain is taxed, ${x.b.tx ? 'like the interest' : 'although the interest is not'}.`, 'market-discount'],
      [/^Gain, on what is left of the cost$/, 'What you get, less what is left of your cost after the premium has been written down.'], [/^Loss, on what is left of the cost$/, 'What you get, less what is left of your cost. A loss you have taken can be set against gains.'],
      [/^Tax on it$/, (v, x) => (x.b.tx ? 'What you owe on the gain when the year is reckoned up.' : 'The interest is exempt. A gain on the bond never was.')],
      [/^Cash left$/, 'What you would still have. Cash is dull, and it is what answers a margin call.'],
      [/^Borrowed from the broker$/, 'More than you have. The interest on a loan that carries exempt bonds cannot be deducted, so this seldom pays.', 'interest-to-carry-exempts'],
      [/^The broker holds against it$/, 'The part of the price that has to be your own money. The weaker the bond, the more of it.', 'margin-account'],
      [/^Your share of the class$/, 'How much of the bonds with the same backing would be yours. It counts for nothing until there is trouble, and then for a good deal.', 'blocking-position'],
      [/^The class$/, (v, x) => `All the bonds with the same backing: ${PLEDGE[x.b.pl].n.toLowerCase()}. In trouble they are paid alike and vote together.`],
      [/^Interest missed so far$/, 'What it should have paid since it stopped. Do not count on it.'],
      [/^Your share of the ballots$/, 'Many small holders never vote, so you have more of the votes than of the bonds. More than a third of what is cast can make the class say no.', 'blocking-position']],
    first: (S, x) => { if (x.b.stop) return 'counsel’s estimate against the price. The gap has to pay you for waiting, and for the chance that he is wrong.'; if (!buy(x)) return 'the tax on the gain, if there is one. Then what you mean to do with the money instead.'; if (x.b.tx) return 'what it leaves you after tax, beside the Treasury. The rest is your pay for the risk, and some of these places need it.'; const W = MU.afterTax(S, x.b), t = yld(S, W.T) * (1 - PTAX.ord); return `“This leaves you” against “A Treasury that long leaves you”. The gap is about ${pct(Math.abs(W.net - t))} ${W.net > t ? 'in favour of this one, and that is your pay for the risk' : 'in favour of the Treasury, which is also the safer one'}.`; }, lessons: ['tax-free', 'price-and-yield'] },
};
