# Liability management: the model

`js/engine/lmt.js`. One idea holds it together: **a preview is a closing run on a copy**. `closeDeal()` moves paper and
cash through the ledger; `previewLmt()` runs the same function on a shadow of the capital structure and prices the
result with the live market's own hazard, waterfall and debt-pricing functions. There is no separate theory of what
a deal is worth, so the lab, the vote and the tape cannot disagree. Citations below are for orientation; check them
before quoting them to a judge.

## Reading the documents
Lenders vote under a *document*. The revolver and term loans of one rank share a credit agreement (class id `CA20`),
each note issue has its own indenture (class id = debt id), silo and double-dip loans stand alone. Revolving lenders
vote commitments, drawn or not. Paper held by the issuer's controller, or anything it controls, is disregarded and
leaves the denominator, though it may take an offer made to everyone. Real documents cap affiliated lenders rather than silence them, and separate debt-fund affiliates.

Baskets are a multiple of covenant EBITDA (estimate plus the add-back cap) and read "the greater of" a fixed prong and a
grower: the fixed prong is EBITDA in the first quarter reported after signing. Every unstripped document must permit
the act, so the least generous one governs. `docRead` gives the clauses; `docCheck` gives the verdict per deal.

| Deal | What the documents must allow | Capacity |
|---|---|---|
| Uptier | A way around pro rata sharing in every first-lien document: `buy: purchase`, `prs: req`, or `buy: open` (contested). `antiSub` bars it unless offered ratably | New money within `incr` of the documents below, and 45% of EV |
| Drop-down | `jc` keeps IP in; divisions may still go. Value moved within `unsub`, stacking `nong` behind it is contested ("trap door"). `chewy` bars guarantee releases | 70% advance on value moved |
| Double-dip | `dd` in any secured document bars it | `incr + nong`, and 35% of EV |
| Pari-plus | As a drop-down, and a first-lien guarantee within `incr` | the lesser |
| Amend and extend | Nothing. Offered to all; binds only those who sign | the class |
| Exchange | Liens within `incr` of the secured documents. Exit consents need more than `thr` | tenders are prorated |
| Debt for equity | Consent of each converting holder | the class |
| Buyback | Loans: any exception except `buy: none` (`dutch` costs two points). Junior debt: `rp` of the senior documents | spare cash |

**Uptier mechanics.** New money is first-out (rank 10) with the backstop fee paid in kind to the three largest providers;
participants' loans roll into second-out (12) at the exchange price; late joiners into third-out (14) at a worse one.
The whole revolver is elevated to first-out, which is why it usually votes yes. Only the commitments that signed are extended: a maturity
belongs to each lender, so banks that refused or never answered keep the old date in a revolver of their own. If a court puts the ranking
back, both revolvers return to the first lien and the extension stands. Rank does the subordinating.
Exit consents delete covenants from the stub, never pro rata sharing, lien protection, principal or maturity. A
second uptier over existing super-priority debt is barred: those documents were written with this one in mind.

**Double-dip.** Claim weight 2 in the waterfall, recovery capped at par: a creditor may assert its full claim against each
obligor until paid in full (*Ivanhoe Building & Loan v. Orr*, 295 U.S. 243 (1935)). The guarantee and the pledged
intercompany note are collapsed into one tranche with `claimX: 2`. Substantive consolidation is not modelled.

**Accrued interest.** New paper accrues from closing. Interest on the old paper up to that day is owed to the holder who
exchanged it and is paid with the issuer's next coupons (`co.owed`), so it costs no cash at closing and no holder loses it.
Afterwards the rescue money stays where the preview put it: routine financing does not prepay a loan inside its call
protection, pays the call premium after that, and while default odds are above 3% a year keeps cash against everything
falling due within two years.

**Tax.** Exchanges are recapitalisations: basis and holding period carry over. Cancellation-of-debt income is measured on face
(not issue price under sections 1273 and 1274), excluded to the extent of insolvency at the cost of NOLs (section 108),
and otherwise taxed. An ownership change above 50% in a debt-for-equity swap caps NOLs (section 382).

## Value and votes
Three lenses: recoveries at .65, 1 and 1.35 times today's EV. Votes use `val`: market price, except that with
probability `imminent` (short liquidity, high hazard, an existing default) the claim is worth 92% of its stressed recovery.
For each holder: value **in** (new paper, plus profit on new money, fees), value **out** (the stub, if the deal closes
without it), and the **status quo**. The reference point is 55% *out* and 45% *status quo* for an ordinary holder, but
25/75 for one with more than 30% of the class: only a pivotal lender can treat "no deal" as the alternative. That gap is
the prisoner's dilemma, and it is why lenders sign things worth less than what they have.

Character then moves the lean: aggression, comfort with the treatment of others, sensitivity to par (CLO tests), distaste
for PIK, inability to hold equity, history with you. Lean maps to a probability through a logistic; dispersed holders
have a turnout instead. Odds are the exact distribution of signed share against the threshold. The default guest list
is a minimum winning coalition, widened if it looks thin. During the 10-20 day window each lender signs at the daily
rate that reproduces its probability; opinions refresh weekly, sweeteners at once. A death trap crowds tenders before
an early date at 60% of the window and pays the rest the late price.

**The count.** `tally()` is the signed share today and `liveOdds()` the chance of passing from here: signatures in hand are certain, each
unsigned lender has only the days that remain, and the player's own paper counts once it is signed. `L.have` and `L.odds` are struck
together from these after every signature, refusal, change of terms and day, so no screen can show one without the other. The register is
read again when a new holder appears on it. `previewSweeten()` gives the odds after better terms by the same count, and the action agrees.
A lender whose own proposal the board accepts is signed into it, since the board was shown a count that included it; a vote against takes
it out. `seatCheck()` is the group's admission rule. While the odds are under 85%, or for a holder of 15% or more of the class, 10% of the class
or 5% of the new money buys a seat; otherwise it takes a quarter of the new money. The letter, the screens and the action all ask it.

**Rivals.** Two days in, the excluded may offer the issuer a cheaper uptier with the seats reversed if they and some unsigned
invitees can form a majority; otherwise they offer a deal that needs no vote.

**Cooperation agreements.** Signed monthly by funds in stressed classes, for six to nine months. Members invited to a
non-pro-rata deal that leaves other members out refuse, unless the premium is large and their loyalty is not. A deal
that includes the whole group, or is ratable, breaks nothing. Whether such pacts raise antitrust questions is for others.

## Litigation
Claims carry merit from the documents and the facts, combined as `1 - (1 - a)(1 - b/2)(1 - c/2)...`:
pro rata breach (purchase .18, amended sharing .24, open market .60, or .42 before 2025), implied covenant, fraudulent
transfer (more if insolvent; in a double-dip, the guarantee given for less than reasonably equivalent value), stacked
baskets, substantially-all collateral above 30% of EV, guarantor release, insiders, coercive exit consents. The open-market number follows *Serta* (5th Cir., 31 Dec 2024), which held that a privately
negotiated exchange was not an open market purchase; the purchase number follows *Mitel* (N.Y. App. Div., same day), which
upheld one under broader words. Exit consents follow *Katz v. Oak Industries*, 508 A.2d 873 (Del. Ch. 1986) and, for the
right to payment, *Marblegate*, 846 F.3d 1 (2d Cir. 2017).

Equitable subordination is not among them: section 510(c) is a bankruptcy remedy, it needs inequitable conduct, and there is no estate yet.
Extensions, debt-for-equity swaps and buybacks cannot be sued over: they were offered to all and bind only those who signed.

**What is pleaded.** `L.lost` is the largest of the loss at market, 60% of the loss in a stressed recovery, and (uptiers) half the distance to
the seat not offered. In an uptier it is measured on the loans left in the stub only, because the promise that was broken is in the loan
agreement: noteholders were promised nothing by it, and lenders who took the later terms gave a release. Holders offered the same terms as
everyone else have none. It is not what the others lost: that is `L.result.worse`, the sum of the losses in the table of who gained and who
paid (`worseOff(L)` works on old saves too).

**Who answers.** The company, and in an uptier the lenders who rolled, in proportion to the face they rolled (`L.took`, struck at closing).
The liability follows the lender and not the paper: selling the new loans changes nothing. A bank that only held the revolver, or only lent
new money, does not pay. A player who took part is a defendant, is told the share beforehand, and sees the case on the docket, though the
company speaks for the defence. Payers bear it as a cost of the paper (a loss) and payees book it as a recovery on it (a gain).

**Outcomes** (`L.lit`, with the text in `L.res`):
- **Upheld.** Nothing moves.
- **Settled.** Uptier: 70% of the stub rolls to third-out. Otherwise the old lenders get a fee, cash permitting, and tighter documents, and a
  second dip is cut to half a claim.
- **Damages** (uptiers only). The lenders who took part pay 36% to 100% of `L.lost` to the lenders left out, 68% on average, in cash through the
  ledger. The ranking stays. A company that cannot find the cash pays what it has and carries the rest as a liability. This is the
  Serta outcome after remand (Bankr. S.D. Tex., July 2026: a money judgment against the participating lenders).
- **Unwound.** Rolled tranches return to first lien, pari, at their original face; covenants are restored; silos collapse; the
  second dip goes; exchanged notes go back to the rank they came from at the face they were exchanged into. No cash moves and the award is
  zero. The new money in an uptier keeps its place, because the defect is in the exchange, not the loan. The extended maturity also stays,
  which a real court would not promise.
- **Moot.** The plaintiffs win and the loans have been repaid. **Void.** Struck out undecided.

When both are open to it the court orders damages 55% of the time (`DAMAGES`) and an unwind otherwise, chosen by `S.rng` on the day and not
before. If the new loans are gone only damages remain. The other deals turn on what the company was allowed to do, so their only remedy is
the unwind. Chapter 11 stays a suit against the company (the case is void) but does not protect the lenders who took part in an uptier: that
suit runs on, and money is the only remedy left. Indemnities from the company to those lenders are not modelled, nor does a lender price
the liability when it decides whether to sign.

`previewLmtSuit(S, suitId)` tries the settlement and each ruling on a copy and returns the tranches, the prices, the cash and the player's
position before and after. A new suit must be brought within two years: that is the pace of the game, not the law, which allows six for a
contract in New York.

**Lending to your own company.** A controller who funds the new money himself on terms he wrote gets more than a stranger would. When the loan
is worth over 15% more than it cost at closing and there are outside holders, their share of the difference goes through `selfDeal()`: heat,
and probably a fiduciary suit. The preview says so (`self`).

## Calibration and known simplifications
- About half of non-player companies that end up in chapter 11 tried a deal first (`TRY`, and the monthly `scan`).
- Intercreditor caps on first-lien debt are a warning, not a constraint. Second-lien lenders do not vote on an uptier.
- One controller for each fund's whole position; no participations, no trading of signed positions, no NDAs or cleansing.
- Agent resignation, DQ lists, make-whole, MFN and ratable new-money rights are not modelled. Neither is tax on OID.
- No US credit event is implied by an exchange; the derivatives module applies its own view.
- Covenant breaches are waived quarterly for 50 bp, a fee and smaller baskets; the revolver is never frozen.
