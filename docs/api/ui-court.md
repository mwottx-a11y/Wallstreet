**DONE: `/home/user/Wallstreet/js/ui/screens/court.js`** (527 lines, the only repo file touched). Server on 8107 stopped. The screen also exports `todo(S)`.

## Since the review round
- **An owner's own prepack.** The ballot sheet asks "Creditors take it" or "Pay to keep a stake". The second lays `planTemplate(S, ghost, 'equity', {nvBy:'P', nv, ride:true, test:true})` on the company, previews it
  with `previewFile(S, co, 'prepack', plan)` and sends `ch.file {kind:'prepack', plan}`. `stakeAsk` finds the smallest cheque with an even chance of carrying. If only that plan would be signed, the Prepackaged row still opens.
- **Exports used elsewhere:** `pvOf`, `solPreview` and `withDip` (letters), `todo` (count). `withDip(...).dip7` is how much of a DIP a liquidation covers, the superpriority claim on unencumbered value included;
  `previewDip.floor` leaves that claim out, so do not show it.
- **Committee claims** show their trial date. While the player sits, nothing settles by itself (`setl` in ch11.js returns early), so the sheet says so and the matter joins `todo` twenty days before trial.
- **Ballots** compare the offer and the entitlement at the same value, the court's likely one.
- **The docket** values a ranking suit by `previewSettle().deal.ev`, the same average its sheet shows.

## Views
**No param.** A "matters that need you" panel sits above three tabs. `count(S)` is the length of the same list.
- **Bankruptcies:**
  - case cards with stage tracker, judge, debt, fulcrum and its price, your chairs, next deadline
  - companies close to filing
  - recently closed cases with outcomes
  - "How to win a bankruptcy": the five chairs, each linking to a live opening
- **Your litigation:** docket cards; settle sheet with live odds; fight; a sue sheet listing only causes you can plead today.
- **The regulator:** heat band, what caused it, trades noticed, open inquiry, and co-operate and lobby previews.

**Case id or company id: the case room.** A stage tracker, one headline sentence ("Value breaks in the second lien. $260m of claims at 12.6, worth 30 to 80 cents") and eight tabs:
- **Your moves:** five chairs. Each move has live numbers, or the engine's reason it is unavailable.
- **Value:** one axis with broken-up, debtor, market, court and committee marks over the fulcrum bands. Tap or drag any value to see recoveries and your take. Also experts and the judge's leanings.
- **Classes:** recovery range, plan treatment, votes in amount and number, face needed to block, who votes, buy.
- **Financing:** offers compared, who pays for priming and roll-up, design your own DIP with "Match", enforce or extend.
- **Committee:** seat, causes of action, file, leave, settle for a pot, or defend.
- **Plan:** ballots, rights election, section 1129 checklist, ownership, sources and uses. The four-step builder (Value, Classes, New money, Verdict) balances itself.
- **Sale:** cash or credit bid sheet, stalking horse, protections (and, in Wilmington and Newark, how often the judge refuses the fee), recoveries by price; a limit on the credit bid, asked for or ordered, with the committee's motion (`capSheet`) for whoever sits on it. The lender's sheet says what he may still bid in debt and what he must add in money, before and after a ruling.
- **Docket:** log, calendar, fees.

**Company not in court:**
- If you control it: four petition types compared, venue and judges, forbearance, equity cure, liability lab.
- If you are a creditor of a defaulted company: involuntary petition.
- Anyone else: "if it ever filed" value line and the debt by class.

Closed cases show their outcome.

## Tested
- **Real taps:** 49 scripted tap runs at 360 px cover every action the screen exposes. 48 passed. The other expected a "Match" button that correctly does not appear when your DIP already wins.
- **Random play:** 4 seeds plus targeted re-runs, across all four case types, a silo and super-priority structure, and low-cash players. About 1,500–2,500 views each at 360, 390, 1024 and 1440 px. No errors, NaN text, page overflow, clipped buttons or audit breaks.
- **Looks:** many screenshot rounds; most views checked in both themes, 720 and 1024 px in one theme each. No control under 34 px on phone.
- **Speed:** render 0.05–2.1 ms. The Value slider keeps focus while the clock runs.

## Engine and kit issues (all worked around)
1. `ch.vote`, `ch.challenge` and `ch.file` do not close the matching letters (`vote`, `inv`, `distress`), so the inbox badge stays after acting here.
2. `c.ucc.invited` stays true after the invitation lapses, so the seat can still be taken later, contrary to the letter.
3. `GRACE` (22 days) is not exported, so I hard-coded it.
4. `caseView` lacks deadline `ev`, `pick`, `rightsYes`, `sale.last` and `excl.end` for closed exclusivity. I read these from the raw case, and never read `sale.res` or challenge `p`.
5. There is no engine preview of a DIP's effect on other classes. I rerun `dist()` with the loan added, assuming the money is spent, and the screen says so.
6. `c.h` is an intensity and can exceed 100%. I show 1−e^−h; `company.js` prints it raw as a yearly rate.
7. CSS: a `.grid` child without a `w*` class silently collapses to one column.
8. CSS: `.head .sub` sits beside the `h1` on wide screens because of its max-width.
9. CSS: `.w5` leaves a half-row hole at 821–1180 px.
10. Archivo kerns "P" plus space too tightly ("DIPlender"). I use non-breaking spaces; engine strings elsewhere will still show it.

## Known gaps
- A prepack ballots counsel's plan or the new-value one below. There is no class-by-class builder before a petition.
- Experts, trade claims and creditor motions act as the player only, which is an engine limit. DIP offers and bids can be made as a controlled company.
- Two filed plans are switched between, not shown side by side.
- Plan drafts last for the session and are not saved with the game.
