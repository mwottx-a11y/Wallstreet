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
The revolver is elevated to first-out and extended, which is why it usually votes yes. Rank does the subordinating.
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

**Rivals.** Two days in, the excluded may offer the issuer a cheaper uptier with the seats reversed if they and some unsigned
invitees can form a majority; otherwise they offer a deal that needs no vote.

**Cooperation agreements.** Signed monthly by funds in stressed classes, for six to nine months. Members invited to a
non-pro-rata deal that leaves other members out refuse, unless the premium is large and their loyalty is not. A deal
that includes the whole group, or is ratable, breaks nothing. Whether such pacts raise antitrust questions is for others.

## Litigation
Claims carry merit from the documents and the facts, combined as `1 - (1 - a)(1 - b/2)(1 - c/2)...`:
pro rata breach (purchase .18, amended sharing .24, open market .60, or .42 before 2025), implied covenant, fraudulent
transfer (more if insolvent), stacked baskets, substantially-all collateral above 30% of EV, guarantor release, insiders,
coercive exit consents. The open-market number follows *Serta* (5th Cir., 31 Dec 2024), which held that a privately
negotiated exchange was not an open market purchase; the purchase number follows *Mitel* (N.Y. App. Div., same day), which
upheld one under broader words. Exit consents follow *Katz v. Oak Industries*, 508 A.2d 873 (Del. Ch. 1986) and, for the
right to payment, *Marblegate*, 846 F.3d 1 (2d Cir. 2017).

Damages are the largest of the loss at market, 60% of the loss in a stressed recovery, and (uptiers) half the distance to
the seat not offered. Holders offered the same terms as everyone else have none. Outcomes on the capital structure:
- **Upheld.** Nothing moves.
- **Settled.** Uptier: 70% of the stub rolls to third-out. Otherwise the old lenders get a fee and tighter documents, and a
  second dip is cut to half a claim.
- **Unwound.** Rolled tranches return to first lien, pari, at their original face; covenants are restored; silos collapse; the
  second dip goes. The new money in an uptier keeps its place, because the defect is in the exchange, not the loan. The
  extended maturity also stays, which a real court would not promise.

## Calibration and known simplifications
- About half of non-player companies that end up in chapter 11 tried a deal first (`TRY`, and the monthly `scan`).
- Intercreditor caps on first-lien debt are a warning, not a constraint. Second-lien lenders do not vote on an uptier.
- One controller for each fund's whole position; no participations, no trading of signed positions, no NDAs or cleansing.
- Agent resignation, DQ lists, make-whole, MFN and ratable new-money rights are not modelled. Neither is tax on OID.
- No US credit event is implied by an exchange; the derivatives module applies its own view.
- Covenant breaches are waived quarterly for 50 bp, a fee and smaller baskets; the revolver is never frozen.
