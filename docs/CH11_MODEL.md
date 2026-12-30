# Chapter 11: the model

How `js/engine/ch11.js` turns a default into a distribution, what it leaves out, and where the law it
applies comes from. Written for readers who have sat through a confirmation hearing.

## Three functions carry the law
- **`dist(S, c, V)`** asks the core `waterfall()` what each class is *entitled* to if the business is worth V. It
  sees the actual structure: DIP (a junior one's superpriority claim reaches unencumbered value first),
  super-priority tiers, silos with structural seniority, double-dip claims, unencumbered value, deficiency claims
  sharing with the notes, and contractual turnover. Two court-made adjustments sit on top: `c.pot` is a carve-out
  the secured lenders conceded in a settlement, paid for by the lenders who made it (`c.pots`); `c.av` is
  avoidance recoveries, which are nobody's collateral. They go down with the unencumbered value, so a secured lender whose collateral falls short
  shares in them with his unsecured claim for the difference (section 506(a)), and nothing reaches the old shares until every creditor is whole. The fulcrum is read before any carve-out. When the result is to be set beside a
  plan, the shares that plan gives management are passed in as one more cost of the exit (`grant`).
- **`evalPlan(S, c, plan, V)`** asks what a plan *gives* each class at V. Share counts are fixed at plan value, so
  a higher court value enriches whoever took equity. That is why valuation is worth fighting about. Management's part of the new shares
  comes off here, once, before anybody else's, and every fraction and dollar this returns is net of it.
- **`planTests(...)`** compares the two under section 1129 and returns numbered objections.

At plan value the recoveries add up exactly: value to classes + backstop fee + management's shares + DIP + exit costs + assumed trade =
enterprise value + cash + investments. The tests hold it to one part in a million, and a standing check follows two dozen built cases from the
petition letter to the player's account and wants every figure on the way to be the one that lands there.

## Cases filed before and after
`c.law` is the mark of the rules a case is played by. `blankCase` puts 2 on every case filed since January 2027; a case without it is older and ends under
the rules it began with. What changed: recoveries are shared by lenders who are short (506(a)); the 546(e) shelter goes by the kind of payment; a first bidder
keeps his fee when somebody else defaults; the courts in Wilmington and Newark rule on that fee; a credit bid may be limited for cause. A payment made before the
change and sued on in a case filed after it follows the new rules. What paper trades at is not a rule of the case and changed for every case at once.

*Clawed-back money, in figures.* A loan of 100 on collateral worth 60, suppliers owed 50, 60 had back from the old owner: the loan is 40 short, so 90 of claims share
60, 26.7 to the lender and 33.3 to the suppliers. Before, the suppliers had 50 and the old owner had 10 of his dividend back while the lender stood at 60 cents.
*Left out:* the DIP order commonly settles whether the DIP lender's liens and superpriority claim reach avoidance recoveries, and committees often get it agreed that
lenders' deficiency claims do not share in them. Here neither is negotiated, and the statute's order holds. `reach` says how much of a claim gets to the unsecured classes.

## Management's shares
A plan gives management 8% of the new shares unless it says otherwise (at most 15%), and the closing of a credit bid 6%. Disclosure statements
usually print recoveries "subject to dilution by the management incentive plan". Here every recovery on a plan, a ballot, a bid sheet or a letter is
after it, and says so where a reader might wonder. The grant is treated as a cost of getting out, like the success fee, in what each class is
entitled to under a plan, so the class where value runs out bears it, a class owed payment in full is given enough shares to be paid in full, and
nobody can plead absolute priority over the grant itself. Best interests is tested against a chapter 7 that grants nothing. Buyers in a rights offering
and whoever puts in new value pay the price a share is worth after the grant. Figures on the Value and Classes pages are the bare waterfall, before
any plan, and say that. No test under section 1129(a)(5) or 503(c) is made of the size of the grant.

## Subordination
Contractually subordinated debt (rank 50) is one more unsecured claim against the estate. It shares pari passu with
senior notes, trade and deficiency claims, and then turns what it received over to the senior *funded* debt until
that is whole (section 510(a)). Trade is no party to the agreement and collects no windfall from it. Absolute
priority and unfair discrimination treat trade and subordinated debt as claims of equal rank whose recoveries
differ for a legal reason. A plan is held to the agreement within the ordinary tolerances; *In re Tribune*, 972
F.3d 228 (3d Cir. 2020), would give a court more room in a cramdown than the engine does. An insider loan that is
recharacterised or equitably subordinated goes to rank 60, behind every creditor.

## Classes and votes
One class per lien rank; silo lenders and double-dip claims are classified separately because their rights differ;
notes and trade are separate classes of equal rank, which is where unfair-discrimination objections arise. A quarter of
trade is assumed and paid in the ordinary course (critical vendors, cure costs) and is not a claim.
Acceptance is section 1126(c): two thirds in amount and more than half in number *of those voting*. Funds vote one by
one, comparing the plan with what they think litigation yields at their own idea of value (juniors are optimists, CLOs
dislike shares, litigious funds dislike everything). Dispersed holders turn out at 55%, trade at 40%. The player's group
votes as one holder; silence is not a vote. A forecast of a plan the player is proposing takes it that he will vote for it, and says so; the
count takes only ballots that were cast. An amended plan needs new ballots, the player's included. Unimpaired classes are deemed to accept, classes that get nothing to reject.
A class in which nobody votes counts as accepting under 1129(a)(8), though not as the accepting class that 1129(a)(10) asks for. The courts are split on this: *Ruti-Sweetwater*, 836 F.2d 1263 (10th Cir. 1988) and
*Tribune*, 464 B.R. 126 (Bankr. D. Del. 2011) say yes, others want an actual acceptance. It can only happen when the player holds all of a
class, because funds and dispersed holders always vote, and the ballot letter and sheet say so to that player.

**The old shares** vote too when a plan gives them anything (1126(d)): two thirds in amount of the shares voted, and no head count. The
public, turning out at 55%, and every fund, family or company that holds stock compare what the plan gives with what the waterfall would,
at the value the court is likely to find or at the market's if that is higher, and vote for nine tenths of it or better. So a tip carries
a class that is out of the money and not one that is in it. A player with shares has a ballot. Their refusal is a dissent like any other:
they must then get their entitlement, and no creditor more than 102%. Their votes do not count towards an accepting impaired class or
towards the choice between two confirmable plans, which goes by dollars of claims in favour.

## Confirmation
| Test | In the engine |
|---|---|
| 1129(a)(7) best interests | every impaired class, accepting or not, does at least as well as under `liquidation()`, the trustee's lawsuits included (1.5 cents of tolerance); the old shares, in dollars |
| 1129(a)(10) | one impaired class accepts with insiders' votes removed |
| 1129(a)(11) feasibility | leverage, interest cover of 1.2x, minimum cash, and exit money at a price someone would lend at |
| 1129(b) secured | a dissenting secured class must receive cash, reinstatement or notes worth its *collateral*; shares will not do. Notes must carry at least the formula rate (*Till*), modelled as 400 bp over policy |
| 1129(b) unsecured | a dissenter gets its waterfall entitlement at the **court's** value, and no junior class gets more than its own until the dissenter is whole. Consent cures it; "gifts" that skip a class do not (*DBSD*, *Jevic*) |
| Corollary | no senior class recovers more than 102% on the court's number over a dissent |
| Unfair discrimination | recoveries of equal rank differ by more than ten points beyond what their legal rights explain (after Markell) |
| New value | the old owner may buy in, but under exclusivity the stake must be exposed to other bidders (*LaSalle*), and not underpriced. A rival bids for the *same* stake at a higher price; the owner may leave a maximum |

**Conforming.** A plan from counsel's template carries `auto`, `basis` and perhaps `tpl`: it is struck seven tenths of
the way from the debtor's number to the court's likely one, or at the court's likely one if the old shares would be
owed something there (they vote, so they have to be offered it), and at the court's own finding once there is one, and
redrawn at current value and cash before the ballots go out. New money the player offered stays at the amount offered.
A plan drawn by hand, or struck at a value somebody chose, goes to the vote as drawn.

**Odds.** `planOdds` tests the plan at the hearing, not today: expected cash (quarterly earnings, working capital coming
back from vendors, fees, what the estate's lawsuits should bring), the early slide in the business, counsel's conforming redraft, and nine
equally likely values (1.3% a day of drift in ordinary credit and 1.65% in bad, 5% more for each set of results on the way, plus 3% while the
court has not found a number). At each, every combination of uncertain class votes is run through section 1129, and one amendment to the
court's number is allowed where only arithmetic fails. `band` is the range of court values at which the plan more likely than not passes. For
a prepack still being balloted the odds are the chance that the ballots carry and the hearing then goes well.

Counted again once management's part came off every recovery and chapter 7 needed a ground, on fresh seeds, value set at 0.6 to 1.4 times debt.
First, 5,234 plans that went on file in 160 worlds of four economies: counsel's standard plan in the Present day and the Cov-lite binge, and in the
other two (After the flood and Junk bond summer) that and a mix of an owner's new-value plan, a junior creditors' plan, plans drawn by hand and cases in
which the player held shares. Second, 2,744 prepacks on the day of the petition, votes already counted, in the Present day and After the flood.

| Shown | Plans | Average shown | Confirmed | Prepacks | Average shown | Confirmed |
|---|---|---|---|---|---|---|
| under 10% | 849 | 3% | 5% | 250 | 4% | 8% |
| 10-25% | 716 | 17% | 22% | 282 | 17% | 22% |
| 25-50% | 1,044 | 37% | 41% | 526 | 38% | 40% |
| 50-70% | 750 | 60% | 60% | 553 | 60% | 59% |
| 70-85% | 501 | 78% | 75% | 338 | 78% | 79% |
| over 85% | 1,374 | 95% | 94% | 795 | 95% | 95% |

Taken on the day the ballots go out, the same plans come within three points in every band. The bands hold across economies, not inside each: every case in a
world shares its market, and in twenty worlds After the flood one band came out ten points under what was shown and the next ten over. Widening the
spread of values in bad credit made one such sample better and the next one worse, so it stays as it was.

The three figures below were counted before the last branches were joined, on 1,580 solicitations and 1,920 offers, and not again since.
Class by class, the chance of acceptance shown for a creditor class or the old shares came true to within three points in 52,000 classes. The
chance that a prepack's ballots carry: 73% shown, 75% carried, over 6,300 counts of 1,580 solicitations, and within nine points in every band.
Settlement offers, 950 to a committee's defendants and 970 by them, were signed within seven points of the odds shown, and the judge
approved 97% against 98%.

Counted again under the rules of January 2027, on 945 plans in 60 worlds of two economies, the day each was filed: 44% shown and 45% confirmed, the bands from under 10% up at 3, 18, 37, 60, 79 and 92 shown against 5, 22, 44, 58, 70 and 89; the same count just before the change had 43 against 44. What
a confirmed plan and a winning bid were shown to pay each class came within a cent and a half on average, as before. A first bidder's fee was refused in 35% of 96 rulings, with 39% shown.

If only the arithmetic is wrong, the debtor may amend once on the record at the court's number. After a second failure an
AI debtor sells or tries a third plan at the court's number, evenly; three failures always mean an auction.

## The calendar (trading days; the judge's pace scales it)
Prepack 30-50, after a week of balloting that ends before the petition. Section 363 sale 50-75. Prenegotiated 85-130. Free-fall 160-350. Exclusivity 87 days (120 calendar) with
extensions, never past eighteen months. The committee has 55 days (75 calendar) to challenge the prepetition lenders' liens
and claims, which is all the challenge period protects. Preferences and fraudulent transfers may be sued on for two years
from the petition (546(a)), while the case is open. At 560 days the court orders
a sale; at 760 it converts. No case waits for ever.

## How cases end
Chapter 7 needs a ground, and the docket prints the one there was (`spent`): the business loses money before interest; or another three months of
fees, exit costs and losses would leave it worth no more than its pieces; or a plan has been refused and an auction has drawn no bid. That is about what
section 1112(b) calls cause, and a creditor who moves to convert is held to it. The debtor may convert whenever it likes (1112(a)). Besides those, a case
converts when the estate cannot pay its own bills, nobody will lend it more and no bid is on the table, or when an auction fails with no money or time
left for a plan. A loss-maker still tries a sale about half the time. A business that makes money and gets no bid goes back to its creditors with a plan.
Whether it makes money is read off the books as they are, on the footing that a debtor in court files operating reports every month.

Natural play in the same twenty worlds before and after (After the flood, Junk bond summer and the Present day, 700 or 900 trading days each):

| | Cases | Reorganised | Sold for cash | Credit bid | Chapter 7 |
|---|---|---|---|---|---|
| Before | 66 | 32% | 39% | 5% | 24% |
| Now | 62 | 52% | 35% | 10% | 3% |

Of the sixteen liquidations before, fifteen were of businesses that made money and were worth 1.4 to 4.4 times their pieces, converted before any auction and mostly
before any plan. Among large American cases, as generally reported and not looked up case by case, most confirm a plan, something like a third set out to
sell all or nearly all of the business, and conversion to chapter 7 is the exception. So the game still sells more readily than life, by perhaps ten points.
Two thirds of these worlds begin in a credit crunch, which is part of it; a fifth of debtors choose a sale at the outset, and half of those twice refused a plan.

## What paper in court is sold at
Whoever sells a loan, a note, a supplier's claim or an old share of a company in court reads the docket. `outlook` is the one estimate, for the price and for the page: what the winning bid pays once the
hammer has fallen; what the confirmed plan pays; what the trustee will have; before that an auction at five prices equally likely, read off the first bid once there is one, or the plan on file (counsel's standard one until
there is), with the chance that the case is sold after all; the lawsuits turned into money in each. A lender who holds the high bid is paid in shares and is priced so. Then the wait: 17% a year, up to a quarter more when credit
is dear, for the days the calendar shows. A plan the player drew and a bid he made are left out, as in private cases (docs/PRIVATE_MODEL.md, section 8), and suppliers' claims carry the same few per cent for the trouble. The figures for listed companies are `LISTED`.

Until January 2027 all listed paper was priced for the whole of a case at .93 of value and nine tenths of a year from the money, whatever the docket said, and that with the full price of credit, which after the flood is over twice the usual. *Measured* on the same 26 seeds before and after, four years each, After the flood, nobody interfering (some 500 cases each; the Present day was the same
with smaller gaps), what was asked and what came, cents on the dollar:

| Bought | Loans, before | Loans, now | Notes, before | Notes, now | Days to the money |
|---|---|---|---|---|---|
| the day after the petition | 71.4 → 91.1 | 77.2 → 89.2 | 34.7 → 48.9 | 35.3 → 42.6 | 180 |
| when a sale begins | 76.2 → 93.9 | 85.7 → 90.7 | 38.3 → 49.0 | 40.7 → 40.1 | 55 |
| when the first bidder is named | 76.3 → 94.1 | 88.4 → 91.5 | 38.0 → 49.4 | 39.3 → 40.4 | 43 |
| on the eve of the auction | 76.7 → 94.1 | 90.6 → 91.5 | 38.7 → 49.4 | 41.4 → 40.4 | 8 |
| after the hammer | 76.5 → 94.0 | 89.7 → 90.9 | 38.5 → 49.1 | 40.4 → 40.2 | 5 |
| when a plan is filed | 71.4 → 91.1 | 85.2 → 89.5 | 30.7 → 51.2 | 42.8 → 47.8 | 108 |
| when ballots go out | 71.5 → 90.5 | 86.4 → 89.0 | 29.4 → 48.8 | 43.0 → 45.9 | 87 |
| with the votes already in | 73.8 → 96.8 | 96.8 → 98.1 | 58.0 → 83.2 | 75.2 → 86.5 | 45 |
| after a plan is confirmed | 69.3 → 88.4 | 86.2 → 87.3 | 30.2 → 48.9 | 43.4 → 45.5 | 8 |

Whoever bought loans after the hammer was ahead of the index in every world of 26; now in 10. The same door stood open after a plan was confirmed (notes had back more than half as much again in eight days), from the day a plan was on file, from the first day of a sale and on its eve, and
at a combined hearing with the votes in. All of it is shut in the one place. A signed settlement was already in what each class is entitled to (`claimsDue`) and is now in the price as well. Old shares, once it is known what they will get, are worth that and no option. Default swaps settle on
the evening of the petition at what the cheapest deliverable loan or bond is then worth, so that a bond and the insurance on it still add up; nobody writes new ones on a company in court, and options there may only be closed.
*Still paid for:* a little for the wait, on juniors above all, and the trouble of suppliers' claims, up to about a tenth in six weeks on small amounts. And whoever offers .955 of the value has the company sold, which pays loans sooner than their price allows for; he has to find the price, against which the
paper is small. The page gives that figure beside the other.

## Prepackaged cases
Section 1126(b) lets a debtor solicit before it files. `ch.file {kind:'prepack'}` therefore sends ballots, not a
petition: `co.sol` holds the plan for five trading days, funds and dispersed holders vote at the count, and the player's
ballot is whatever was cast by then. The owner is shown the count and pays nothing until a second `ch.file`. If the
plan does not carry, nothing is filed. A board the player does not control does the same when the player holds a
voting class, and files by itself: a prepack if the votes are there, a prenegotiated case if not. The petition carries
the votes (`plan.sealed`), the stage is `hearing`, and one combined hearing follows in 28 to 36 days, times the judge's
pace. The court then finds its own value, so a dissenting class can still win; an amendment has to be solicited again.
A count goes stale after twenty trading days, and the same creditors will not be asked twice in a quarter.

## Involuntary petitions
Section 303(b): with twelve or more eligible holders, three must petition, on at least $21,050 of unsecured claims in
all. A secured creditor counts for its deficiency. A player with 10% of the unsecured claims is taken to find two
co-petitioners without trouble; a smaller holder asks the six largest unsecured funds, each of which signs or not
according to its temperament (`previewInvoluntary` gives the names and the odds). If two do not sign the petition is
dismissed, the player pays the company's costs (303(i)) and some reputation, and may not try again for a quarter.
Venue follows 28 U.S.C. 1408, so nobody chooses the court. The ten-percent rule is the model's, not the Code's.

## What happens in between
- **DIP.** Incumbent first lien lenders offer defensively, with a roll-up and tight milestones; outsiders offer junior money, or
  priming money if value covers the liens 1.35x (section 364(d) adequate protection). The judge trims roll-up, margin and
  fees. An owner's loan to its own debtor must match the outside offers.
- **Committee.** Largest unsecured holders plus trade. An owner is not eligible. A member who trades is removed, disgorges, and
  is reported to the SEC module.
- **Challenges.** The claims belong to the estate; the debtor declines to bring them and the court grants the committee
  standing (*Cybergenics*, 330 F.3d 548 (3d Cir. 2003)). Lien perfection (544(a)); a drop-down or pari-plus within two years, as a
  constructive fraudulent transfer (548, 544(b)), whose lenders keep a lien for the value they gave (548(c)) and so come back as
  first lien; liens given to old notes in an exchange inside ninety days, as a preference (547); dividends and recaps within two
  years (548) or four (544(b)), claimed from whoever held the shares when they were paid (550), with the 546(e) safe harbour discounting
  buybacks; recharacterisation of owner loans; preferences to vendors (547).
  Debt repaid early to whoever controls the company (`cap.repay`, `mg.repay`, `mg.tenderdebt`) is kept in `co.insPref` for the year that
  547(b)(4)(B) reaches back for insiders. Control is tested on the day of the payment. The claim is the payment less what the claim it
  revives would collect (502(h)) and less money lent again since without a lien: new value counts only if it is "not secured by an otherwise
  unavoidable security interest" (547(c)(4)(A)), so a loan that comes back on a first lien, or at a ring-fenced subsidiary, takes nothing off. The
  sheet for a loan inside the group says so (`relendNote`). An exchange that gave a lien to old notes nine tenths of which are the owner's is a
  preference for the same year, and the lien goes. If he holds less, the others keep theirs after ninety days, and he owes the estate what the lien
  is worth to him (550(a)). There is no claim if a chapter 7 would have paid the debt anyway
  (547(b)(5)). Insolvency is presumed for ninety days (547(f)); before that the odds fall with the cover there was on the day. Scheduled
  payments, interest and payments to other lenders inside ninety days are left alone. Uptiers and double-dips are absent on
  purpose: they rearrange lenders among themselves, the sacred-rights claim is the excluded lender's own (*Caplin v. Marine
  Midland*, 406 U.S. 416 (1972)), and lmt.js tries it. A lien, transfer or insider claim is valued at what other unsecured creditors
  would gain if it won, from the waterfall at today's value; it moves with that value until it is filed, and is left out when it
  is about nothing. Counsel's odds are a noisy view of the true ones. Lien settlements shift value inside the waterfall; the rest are
  paid in cash by the defendant, who may be the player.
- **A sum the judge has refused** is not approved later. If the claim is still open at the sale or confirmation hearing it settles there for at least a tenth more, as far as the defendant has it. (Cases under law 2.)
- **Section 546(e), by kind of payment.** The odds of a claim over a payment are those of its date (.3 to .6 inside the two years of section 548, .12 to .3 beyond) times the
  solvency grade of the day it was made, times what the safe harbour leaves: .3 for a buyback, .95 for a recapitalisation, 1 for a dividend, a spin-off or a sale at an
  undervalue, whoever was paid. *Boston Generating*, 617 B.R. 442 (Bankr. S.D.N.Y. 2020), let in a dividend paid as part of a tender and told a plain one apart. It is .3 and not
  nothing because the debtor must itself be a financial institution, as the customer of the bank that acts for it. Buybacks and other payments, and what two years
  reach and what they do not, are separate items on the list. *The game's own rule:* whoever ran the company and was bought out within two years while it failed most tests of solvency keeps .7
  and not .3, because 546(e) never bars the federal claim for actual intent, 548(a)(1)(A). Such a claim then comes to about .39 against .56 for a dividend; at .3 it was .17, and emptying a company by
  buyback was three times as safe. Where he failed only one test the company is not plainly insolvent, and .3 stands: an examiner put what a controller expects to give back at 9% of a buyback against 31% of a dividend. Beyond two years only state law is left, and there the shelter covers intent as well. Where nobody kept a ledger the published accounts are read: debt over .8 of
  value, or earnings under 1.5 times interest, makes a payment thin, both together unsafe, and neither leaves a quarter of the odds, so an ordinary dividend is no target. Nothing is taken off for the
  cost of suing thousands of holders, which in life is often the real shelter.
- **Claims the case overtakes.** A cause of action survives a sale unless it is sold or settled, and a plan may settle or keep it
  (1123(b)(3)). Neither a closing nor a confirmation hearing waits for a trial, so what is still in litigation that day is settled there at
  85% of the fair figure (the odds times the claim, less the cost and delay of trying it), within what the defendant has. The money goes to the estate and the
  slice of the defendants' collateral to unsecured creditors: in a sale through the waterfall, under a plan on top of its own terms
  (`passDown`), and so does anything a lawsuit brought in after the plan was struck. Best interests, entitlements, previews and odds count
  it beforehand (`expecting`). A claim for cash against the player is not settled without him: it passes to a litigation trust, whose funder
  advances the estate the same figure, and it is tried on the listed day as an ordinary suit. Letters and sheets say when the trial
  is later than the closing. Claims never filed are released. A prepackaged case has no committee, so nobody sues in one; the creditors who
  vote weigh the plan, and the court tests best interests, against a case in which an insider's repayment would be pursued.
- **Valuation.** Debtor 0.90-1.00x and committee 1.12-1.38x of market value. The judge lands between them according to
  temperament, shifted by any experts the parties pay for, and the finding is then fixed as a multiple of a moving market.
- **363.** Stalking horse, bid protection (3%, or in Wilmington and Newark what the judge allows, below), an ascending auction against hidden reservation prices. A credit bid is an offset of the debt
  against the price and no more (363(k)). The price goes down the same waterfall as a cash one: what it brings to the first lien cancels debt
  instead of being paid, and everyone behind is paid in money, the estate's own cash included. Every class with an equal first lien (a
  double-dip loan is one) counts towards the majority that directs the agents, towards the face that can be bid, and shares the new equity by
  what it is entitled to at market value. Shares worth more than the debt they cancelled are a purchase discount and not a recovery; nothing
  in 363(k) makes an oversecured lender bid more than the auction does. The bidder writes no cheque: an exit loan at the company pays the
  DIP, the fees, a losing stalking horse and the creditors behind, so far as the estate's cash does not. Management takes 6%. `previewBid`
  shows the plan `closeSale` runs. A bid stops at the debt plus what has to be paid in money. A credit bidder named stalking horse gets no
  break-up fee, which is the game's rule and no holding.
- **A limit on the credit bid, for cause.** Section 363(k) allows the bid "unless the court for cause orders otherwise". In *Fisker*, 510 B.R. 55 (Bankr. D. Del. 2014), the grounds were a lien whose validity had not been determined, a
  hurried process and a bid that would have frozen the auction, all three together, on facts the debtor and the committee had agreed; one bankruptcy judge, and no higher court passed on it. The
  price the lender had paid was not the test, and is not cause here. The committee moves (`previewCap`, `ch.cap`), and by itself where the player does not sit on it and the odds are .35 or better; the motion takes ten trading days and has
  to be heard before the auction. Cause (`capCause`): a challenge to the first lien *filed* and neither decided nor signed for (.42); fewer than forty trading days from the start of the sale to the auction (.16); debt of more
  than nine tenths of the value and no cash bid on file once the day for the first bid has passed (.22); .02 besides, and one and a half times the judge's sympathy for committees either way; at least one ground or there is no motion. A challenge counts in full whatever part
  of the collateral it touches: the game does not ask how much of the lien is disputed. Because the motion is made once, the committee waits for counsel's report on the liens if it comes in time (`wait`, `considerCap`). The odds
  are taken again at the hearing, so a ground that has gone by then does not count; what is shown beforehand allows for a lien claim that may be settled first. The limit is about two thirds of what the business is worth, .58 to .78 by judge.
  It limits the debt and not the bidder, and only the debt set off against the price: what the first lien cancels against cash the estate already has is its collateral coming back and not a bid. What is over it has to be money, never more than the bid less the limit (`topmax`), which goes down the waterfall like any price, so most of it comes back to whoever holds the first lien (`topup`, `back`), and buys the bidder shares of his
  own. Lenders who are not the player add what has to be paid in money anyway and up to 8% of the value, and a higher bid of theirs already made comes down to that, which the sheet and the letters say beforehand (`cut`). Half the time a limit draws a cash bidder who would have stayed away; the docket does not say so. While the motion is on file, and after it is granted, the lenders pay a quarter more to settle a
  claim against their lien (`PRESS`), which is most of what a committee gets from one: a better price goes mainly to the first lien. *Measured* by playing 20 sales twelve times each from the
  eve of the hearing (After the flood): with a limit the unsecured had 20.9 cents and without one 19.6, the price was the same, and the first lien won with its debt in 25% of auctions against 51%. It was granted in 48% of 56 natural motions, with 47% said. Played again on 18 sales after the limit was held against the bid alone: .8 of a cent better on average (error .5), the first lien won with its debt in 40% against 56%, and 47% of 228 replayed hearings granted it. Whoever had bid debt before the ruling may
  withdraw. *The game's own:* the figures, the level of the limit, and that a motion is made once in a sale. *Free Lance-Star* and the other cases that limit a bid to the collateral the lien
  really covers are left out.
- **The first bidder's fee.** He pays 2% of his bid for the work (`HORSE`) and is owed 3% if he is topped (`PROTECT`), out of whichever sale does close; only his own default loses it.
  In the Third Circuit the fee is an expense of administration like another and must be shown necessary to preserve the value of the estate (*O'Brien*, 181 F.3d 527 (3d Cir. 1999); section
  503(b)); in *Reliant*, 594 F.3d 200 (3d Cir. 2010), a bidder who had bid without it was refused $15 million on $468 million and allowed expenses up to $2 million and the minimum overbid. So in Wilmington and Newark
  the judge rules on the day the first bidder is named (`feeRule`): refused with the judge's own frequency (.25, .55, .40), .25 more if somebody else has bid in this sale, .10 more if his unasked offer began it.
  Refused, he is owed his documented expenses up to .4% of the bid, for good, and one in eight of the others leaves (`WALK`). The player's bid stands. The ticket gives the odds beforehand. *The game's own:* the
  figures. The cases set no percentage and do not say that 3% is allowed; *Reliant* says that a rival's presence is not a rule of itself. Elsewhere the fee rests on the debtor's business judgment and nobody asks.
- **Emergence.** A reinstated subsidiary loan keeps its silo and the assets in it (1124). Old shares are cancelled (derivatives settle through `H.onDelist`), the discharge applies, exit debt is about
  0.85x the industry norm and at most half of value unless a fully covered class insists on paper. Exit documents have
  the blockers the last ones lacked. NOLs take a 108(b) reduction and a 382 haircut. `co.relist` marks the
  break in the price history. Warrants settle net in shares and carry no Black-Scholes protection.

## Deliberate simplifications
What paper of a company in court is marked at leaves out the player's own bid. Whoever sells him a loan, a note or a claim while that bid leads, or has won, asks for what it would pay (`askOf`, `previewClaims`). When lenders win with their debt their loan is priced on the shares they get, above par if that is what they are worth.

Of the fights a committee has, these are left out: whether the DIP lien and the lenders' deficiency claims reach avoidance recoveries, which the final DIP order commonly settles; a budget for the investigation; standing, which is always granted here and in life
has to be asked for; section 502(d), under which a defendant's own claims are disallowed until he has paid; good-faith and later transferees under sections 548(c) and 550(b), except for lenders into a drop-down; and valuing a revived claim under 502(h) for anything but an insider's preference.
Claims do not accrue post-petition interest, even for oversecured lenders, and are measured at face: interest accrued but unpaid
at the petition date is left out. Prepetition paper, and paper whose issuer has missed a coupon, trades flat (no accrued interest). All classes vote on the same day. A plan binds a
class uniformly; there are no convenience classes, though a small trade class is paid in cash. The management plan is treated as
public float. Releases exist only in the prose. There is no equity committee, though shareholders vote, and no examiner, trustee election, substantive
consolidation, venue fight or appeal. Exit lenders always appear if the maths works. A chapter 7 estate is sold and distributed
in one day, about three weeks after conversion.

## Before court
`H.onDistress` belongs here. AI companies try one liability-management deal per eighteen months, then forbearance if equity is
clearly in the money, then file within about a month; boards that are badly underwater file ahead of a maturity or, now
and then, without one. The player gets a letter with the real options and, after a payment default, twenty-two trading days.
For missed interest that is the thirty-day cure period in the documents. Unpaid principal has no grace period: the default is
immediate, and the same twenty-two days are what creditors need to organise. After that they file, in a court nobody chose.
