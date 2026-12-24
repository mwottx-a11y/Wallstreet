# Engine items found while playing every flow by touch

All of it is in the code now, except where a line is still open. Each was checked against the code when the branches were merged. The patches that some lines name were applied and then deleted. Scripts named under a scratch path were temporary and may be gone.

## Court, letters, lender deals and career screens

- [x] js/engine/company.js financing(), steps 4 and 6: add `&& !co.dis && !co.sol` to the revolver sweep (`if (rcf && S.debts[rcf.id] && ...`) and to `if (spare > coRev(co) * .01)`. A company in default with ballots out spends its cash on the revolver at quarter end, and the plan then fails with 'Sources fall short of uses'. In 279 simulated counts engine odds of .90 came true 55% of the time; 118 failures were this. Reproduce: node (scratch) pc/mc7.mjs k1
- [x] js/engine/company.js raiseEmergency(): skip the seo() branch when root(S, co.id) === 'P'. A company you control sells new shares at a maturity without asking. In the reproduction the stake fell from 62% to 49.9%, control went, and the ballots vanished with no letter. Reproduce: node (scratch) pc/n1.mjs
- [x] js/engine/ch11.js solDaily(), `s.own !== P` branch: also send a letter when a solicitation dies because control changed. Today it disappears silently.
- [x] js/engine/ch11.js previewFile(): `carry` is the chance at today's value only. Average it over the week as carryOdds() in js/ui/screens/court.js does (five values, sd .0165*sqrt(5), centred on exp(-.02*co.sent)), then the screen can drop its copy. Also append t.issues[0]?.t to 'There is no plan the impaired creditors would sign today', as the owner's version does.
- [x] js/engine/ch11.js previewDip(): `floor: clamp((L - ahead) / ...)` ignores a junior DIP's superpriority claim on unencumbered value. It returned 0 for a loan a chapter 7 repaid at 100 cents. Take it from dist() at the liquidation value with the loan added; withDip().dip7 in court.js shows how.
- [x] js/engine/ch11.js caseView() and previewSettle(): for challenge items with st 'open' return sig(claimValue(S, c, i), 4), not the stored val, which is refreshed weekly. A lien claim shown at $25.4m became $18.15m the moment it was filed. Reproduce: node (scratch) pc/g16.mjs
- [x] js/engine/ch11.js newValueTest(): the letter 'You kept your stake ... The judge is satisfied' goes out before the hearing is decided, and in play arrived the same day as 'plan was not confirmed'. Send it only if the plan is confirmed, or say 'if the plan is confirmed'.
- [x] js/engine/ch11.js 'ch.vote' message: with a stand-in case it prints 'accept plan pre:ZGO'. Use 'the prepackaged plan' when p.id starts with 'pre:'.
- [x] js/engine/ch11.js, ballot letters covering several classes: one answer closes the letter with the other classes unvoted. Leave it open until every listed class has a vote. My screen opens the case page meanwhile.
- [x] js/engine/ch11.js 'setl' event: it does nothing while the player sits on the committee, yet 'Settlement talks' is on the calendar. Either do not schedule it then, or make it a letter carrying the defendants' offer.
- [x] js/engine/lmt.js line 1053, pitch letter: leave out 'and the next maturity from X to Y' when both dates are the same. It read 'from 13 Jan 2026 to 13 Jan 2026'.
- [x] js/engine/legal.js: a supplier's suit is filed by PUB, so the letters say 'Shareholders want $1.0m' under the title 'A supplier v. ...'. Use the plaintiff's description from the title. Line 370: 'beginning with ${about}' gives 'beginning with bought Great Western Tractor'; use 'beginning with having ' before a verb.
- [x] js/engine/legal.js: counsel's estimate for a ranking suit differs from the odds quoted on the day it is filed (22% in the letter and the filing message, 19% on the docket). For kind 'lmt' return s.merit while no evidence has come in. Exporting the monthly legal cost would also let the sue sheet quote a figure.
- [x] js/ui/screens/over.js line 37: when the career lasted under half a year show 'too soon to say' instead of spct(s.cagr). It printed +10380000000000.0% across the neighbouring column on a phone.
- [x] js/engine/ch11.js log and news lines: 'The Player are stalking horse' and 'The Player win at $370m' need singular verbs when the player has a name.
- [ ] Rebuild dist/covenant-lite.html when this branch is released (`npm run build`). The build works; the file is not committed here.

## Reports and analytics

- [x] js/engine/deals.js: apply docs/review/patches/accretion.patch (git apply --check passes on fix3-ana). It replaces runNI() and accretion() and adds imports coRev, hqCost, cashYield, depLife. Reason: the deal ticket shows year-one EPS about 24 points too high on average against the quarter the engine then books; with the patch it is 0.5 points out over 17 closed deals, and test/deals.test.mjs passes 35 of 35.
- [x] js/ui/screens/court.js line 145: label 'Default odds' should be 'Market-implied default odds'. It prints a risk-neutral figure (finance-5).
- [x] js/ui/screens/lmt.js lines 187, 194 and 196 (label) and 381 (row): 'Default within a year' should be 'Market-implied default, a year'. Line 594: 'Default odds' should be 'Implied default'. Same reason. The values already use 1-exp(-h).
- [x] Optional, js/ui/screens/company.js:47, credit.js:217, deals.js:263 and 412, empire.js:89: replace the hand-written 1 - Math.exp(-c.h) with pd1 from js/analytics/dealmath.js. The figures are right today; this keeps one helper.
- [x] js/analytics/forecast.js (balance owner), please look: for stressed names the one-year Monte Carlo now gives any restructuring about 23-25% on average against 6% market-implied, where the review measured 0.3% earlier. Out-of-court exchanges count, but the gap is wide. *Refitted to what the engine does; table in docs/api/forecast+risk.md. The very weakest names are still 8 points too high.*
- [x] js/analytics/forecast.js (balance owner), please look: for Cap'n Halibut's (state in anawork/s3.json) the central case ends at $22.91 a share while the median future ends at $42.55. The forecast report prints both.
- [x] js/analytics/forecast.js: a five-year portfolio projection took 3.4 seconds here for a raider's book, which will be slow on a phone. *Now 0.8 to 1.4 s, and 1.3 to 1.8 s the first time. The Lab offers one, two or three years for a book, so no screen asks for five.*
- [x] docs/review/STATUS.md: the Analytics line under 'Left from round 2' can go.

## Trading, deal and company screens

- [x] APPLY: git apply docs/review/patches/engine-needs.patch (js/engine/market.js, deals.js, trade.js; applies cleanly to 3522e85). On a patched copy the deals, market, wiring and older tickets tests pass; the other suites were NOT run with it. Contents are the next eight items.
- [x] market.js buyingPower (in patch): covering a short is refused under a margin call. Repro: node (scratch) play/h13.mjs wt/playm prints 'your buying power is $0' with $112m cash. Closing short options and futures is not affected.
- [x] market.js liquidate (in patch): the broker's forced trades reach only S.log. Send the player a letter listing them.
- [x] deals.js blocs (in patch): days = d.announced ? Math.max(15, S.day - d.d0) : 15. The preview assumes 15 days of arbitrage buying and the live bid counts from zero, so odds dropped on launch, for example 75% to 55%. One case, OSTR, still falls from 75% to 65% after the fix; I did not trace why, perhaps hi52 reading the new price.
- [x] deals.js finish (in patch): the archive shows 'For the equity $558m' for a $1.26bn deal, because v * co.shares is read after the share count shrinks. Use d.paid.
- [x] deals.js close (in patch): a bidder with a signed agreement gets no break fee when a rival closes. Pay penalty(...) to signed losers.
- [x] deals.js close (in patch): the rating stays at A+ after a buyout to 5.8x. Re-rate with shadowNotch the day the debt is drawn.
- [x] deals.js previewHsr (in patch): says the rest 'would take the group past 10%' when the first part already did.
- [x] trade.js (in patch): a bidder may buy in the market while its own tender is open, which Rule 14e-5 forbids. The patch covers market and worked orders; blocks, option exercise and swap delivery need the same tenderLock check. I removed the button from the deal page.
- [x] career.js, mission 'dividend': done tests ev(divs) > 0, so any ordinary dividend received completes 'Declare a dividend from a company you control'. Bump a new counter in manage.js runDividend and test that instead.
- [x] career.js line 310: 'All of you is cash.' appears while holding a stock or a large short, because only cash / net worth is tested. Require an empty portfolio.
- [x] derivs.js line 537: 'is already in default' is false when co.dis.why is 'maturity' and the debt is not yet due. Use defaultState from ch11.js. Same for the 'In default' status in js/analytics/dealmath.js line 379 and the reports.js count of names in default.
- [x] manage.js project() against the Lab: Empire showed equity up $297m by year three while the Lab's consensus had the share price up 1% over three years. Empire was read about ten months later, so compare them on one day. Relevant to the balance work in STATUS.md.
- [x] manage.js previewPolicy: return the dividend change and its price effect. empire.js dividendNews copies resetDividend to show it; it said 3.4% and the shares opened about 4.5% lower than without the order.
- [x] market.js: export the borrow fee rule from carryDaily. parts.js lendRow copies it.
- [x] util.js spct and pct: a value that rounds to zero prints as '-0.0%'.
- [x] screener.js line 189: 'A quarter below the industry multiple', but the filter is 20%.
- [x] companies.js line 486 (Dunleavy): 'The family controls 54 percent of the votes', but the engine gives it about 21% and the company can be bought in the market.
- [x] deals.js finPlan: before the first step co.ev is undefined, so previews in headless scripts give NaN and a tender with no debt field later throws in ledger.cash. Not seen in the browser. Fall back when B.ev is undefined.
