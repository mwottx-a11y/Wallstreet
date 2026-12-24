# Chapter 11: the model

How `js/engine/ch11.js` turns a default into a distribution, what it leaves out, and where the law it
applies comes from. Written for readers who have sat through a confirmation hearing.

## Three functions carry the law
- **`dist(S, c, V)`** asks the core `waterfall()` what each class is *entitled* to if the business is worth V. It
  sees the actual structure: DIP, super-priority tiers, silos with structural seniority, double-dip claims,
  unencumbered value, and deficiency claims sharing with the notes. Three court-made adjustments sit on top: a
  junior DIP's superpriority claim reaches unencumbered value first; `c.pot` is a carve-out the secured lenders
  conceded in a settlement; `c.av` is avoidance recoveries, which are nobody's collateral.
- **`evalPlan(S, c, plan, V)`** asks what a plan *gives* each class at V. Share counts are fixed at plan value, so
  a higher court value enriches whoever took equity. That is why valuation is worth fighting about.
- **`planTests(...)`** compares the two under section 1129 and returns numbered objections.

At plan value the recoveries add up exactly: value to classes + backstop fee + DIP + exit costs + assumed trade =
enterprise value + cash + investments. The tests hold it to one part in a million.

## Classes and votes
One class per lien rank; silo lenders and double-dip claims are classified separately because their rights differ;
notes and trade are separate classes of equal rank, which is where unfair-discrimination objections arise. A quarter of
trade is assumed and paid in the ordinary course (critical vendors, cure costs) and is not a claim.
Acceptance is section 1126(c): two thirds in amount and more than half in number *of those voting*. Funds vote one by
one, comparing the plan with what they think litigation yields at their own idea of value (juniors are optimists, CLOs
dislike shares, litigious funds dislike everything). Dispersed holders turn out at 55%, trade at 40%. The player's group
votes as one holder; silence is not a vote. Unimpaired classes are deemed to accept, classes that get nothing to reject.

## Confirmation
| Test | In the engine |
|---|---|
| 1129(a)(7) best interests | every impaired class, accepting or not, does at least as well as under `liquidation()` (1.5 cents of tolerance) |
| 1129(a)(10) | one impaired class accepts with insiders' votes removed |
| 1129(a)(11) feasibility | leverage, interest cover of 1.2x, minimum cash, and exit money at a price someone would lend at |
| 1129(b) secured | a dissenting secured class must receive cash, reinstatement or notes worth its *collateral*; shares will not do. Notes must carry at least the formula rate (*Till*), modelled as 400 bp over policy |
| 1129(b) unsecured | a dissenter gets its waterfall entitlement at the **court's** value, and no junior class gets more than its own until the dissenter is whole. Consent cures it; "gifts" that skip a class do not (*DBSD*, *Jevic*) |
| Corollary | no senior class recovers more than 102% on the court's number over a dissent |
| Unfair discrimination | recoveries of equal rank differ by more than ten points beyond what their legal rights explain (after Markell) |
| New value | the old owner may buy in, but under exclusivity the stake must be exposed to other bidders (*LaSalle*), and not underpriced. A rival bids for the *same* stake at a higher price; the owner may leave a maximum |

If only the arithmetic is wrong, the debtor may amend once on the record at the court's number. After a second failure an
AI debtor goes back to choosing between a sale and chapter 7; three failures always mean an auction.

## The calendar (trading days; the judge's pace scales it)
Prepack 30-50. Section 363 sale 50-75. Prenegotiated 85-130. Free-fall 160-350. Exclusivity 87 days (120 calendar) with
extensions, never past eighteen months. The committee has 55 days (75 calendar) to challenge. At 560 days the court orders
a sale; at 760 it converts. No case waits for ever.

## What happens in between
- **DIP.** Incumbent first lien lenders offer defensively, with a roll-up and tight milestones; outsiders offer junior money, or
  priming money if value covers the liens 1.35x (section 364(d) adequate protection). The judge trims roll-up, margin and
  fees. An owner's loan to its own debtor must match the outside offers.
- **Committee.** Largest unsecured holders plus trade. An owner is not eligible. A member who trades is removed, disgorges, and
  is reported to the SEC module.
- **Challenges.** Lien perfection (544(a)); liability-management deals within two years; dividends and recaps within two years
  (548) or four (544(b)), with the 546(e) safe harbour discounting anything paid to the public; recharacterisation of owner loans;
  preferences (547). Counsel's odds are a noisy view of the true ones. Lien settlements shift value inside the waterfall;
  the rest are paid in cash by the defendant, who may be the player.
- **Valuation.** Debtor 0.90-1.00x and committee 1.12-1.38x of market value. The judge lands between them according to
  temperament, shifted by any experts the parties pay for, and the finding is then fixed as a multiple of a moving market.
- **363.** Stalking horse, 3% bid protection, an ascending auction against hidden reservation prices. Credit bids run to the face of the
  top secured class (plus cash for the DIP, fees and any carve-out) and need more than half the class to direct the agent.
  Break-up fees do not attach to credit bids.
- **Emergence.** Old shares are cancelled (derivatives settle through `H.onDelist`), the discharge applies, exit debt is about
  0.85x the industry norm and at most half of value unless a fully covered class insists on paper. Exit documents have
  the blockers the last ones lacked. NOLs take a 108(b) reduction and a 382 haircut. `co.relist` marks the
  break in the price history. Warrants settle net in shares and carry no Black-Scholes protection.

## Deliberate simplifications
Claims do not accrue post-petition interest, even for oversecured lenders, and are measured at face: interest accrued but unpaid
at the petition date is left out. Prepetition paper, and paper whose issuer has missed a coupon, trades flat (no accrued interest). All classes vote on the same day. A plan binds a
class uniformly; there are no convenience classes, though a small trade class is paid in cash. The management plan is treated as
public float. Releases exist only in the prose. There is no equity committee, examiner, trustee election, substantive
consolidation, venue fight or appeal. Exit lenders always appear if the maths works. A chapter 7 estate is sold and distributed
in one day, about three weeks after conversion.

## Before court
`H.onDistress` belongs here. AI companies try one liability-management deal per eighteen months, then forbearance if equity is
clearly in the money, then file after a short grace period; boards that are badly underwater file ahead of a maturity or, now
and then, without one. The player gets a letter with the real options and, after a payment default, twenty-two trading days.
After that the creditors file, and choose the court.
