# Review: where it stands

Four adversarial reviews have been answered. The engine as it now stands has not been attacked again.

- **First review:** 80 findings, 79 confirmed (`findings.json`), then a round of playing every flow by touch (`needs-2.md`). All done.
- **Second review:** 30 findings, 28 confirmed (`findings-2.json`). 26 are fixed, two left alone on purpose with their figures in `docs/BALANCE.md`.
- **Third review, 25 December:** 14 findings by two reviewers (`findings-3.json`, each with what was done and its commit). All 14 reproduced and fixed. Each also has a standing check that would have caught it, and the checks turned up more of the same kind.
- **Fourth attack, 25 December:** 13 findings (`findings-4.json`, each with what was done), all older than the third release. Twelve are fixed. The recession headline is half fixed: see Still off.

## The standing checks

| Check | What it holds | Takes |
|---|---|---|
| `test/leak.test.mjs` | Two worlds that differ only in what is hidden read the same on 9,500 pages, sheets, reports and previews | 65 seconds, on four cores |
| `test/doors.test.mjs` | No act of a company moves its own price by more in slices, there and back, or repeatedly. A new write to a price has to be listed | 45 |
| `test/group.test.mjs`, `npm run doors` | Dealings inside a group: whoever outside pays is found through every layer, and is refused, paid or able to sue | 15 |
| `test/own-acts.test.mjs` | Eight kinds of contract around seventeen acts of their holder: none is paid for what he did | 10 |
| `test/ch11.test.mjs`, "what a plan says is what it pays" and its neighbour | Every figure of a plan, a sale or a chapter 7 against what holders end up with | with the file |

## What the player will notice since the last release

- **What the market believes** is one figure for each company, on every screen. The margin of a division is the market's estimate until he runs the company.
- **Running a company.** The payout dial, small issues, splits and new chief executives move the price once and by size. Open-market buybacks stop at 12% of the float until earlier ones fade, an auction waits ten trading days for the next and a
  bond tender twenty.
- **Dealing with himself.** Every dealing inside a group is priced at the marks of the minute, and the sheet says who loses by it, how likely they are to sue and for how much. Rights nobody uses are paid for.
- **Selling a company.** Buyers start from the price before he or the company talked it up, and a swap bought after hiring the bank counts as buying.
- **Contracts.** The volatility index reads about a point lower, more in a panic, because the desk charges for what the index does. Sellers of variance post what they can lose. A bidder's own swaps and options settle at the price before his offer.
- **Commodity producers** answer a jump in crude with 5% to 6% where it was 13% to 19%, and keep it.
- **Court.** Chapter 7 needs a ground, and the log prints the one that applied. Recoveries in new shares are after management's part. A repayment to an owner is not cured by lending the money back on a lien.
- **Tickets.** The cushion is the fall in everything held that brings the call. The most possible leaves alone what working orders will want.

## Balance

126 games, nothing tuned on them (`docs/BALANCE.md`). Over the index a year, on the median, with the range:

| | Present day, eight years | After the flood, five years | Wanted, Present day and after |
|---|---|---|---|
| Raider, twelve seeds each | +6.9 (-2 to 18) | +4.2 (-11 to 26) | +5 to +9, +2 to +7 |
| Buyouts, twelve | +3.3 (-4 to 17) | +3.6 (-12 to 13) | +3 to +6, +2 to +7 |
| Distressed debt, six | +5.0 (1 to 7) | +6.6 (3 to 12) | +2 to +5 |
| Value screen with more money, six | +3.8 (3 to 9) | not run | +2 to +4 |
| Value screen, six | +1.2 (-2 to 4) | not run | 0 to +2 |
| Merger arbitrage, twelve | -5.7 (-11 to -3) | not run | no worse than -4 |

No lever was moved. Arbitrage is the one miss: less than the noise of a batch, but on the same side as in every round but one.

## Measured on the joined engine

- **Tests:** all 498 pass on the final engine, in nineteen files. Four at a time the 495 before the odds were corrected took 6 minutes 11 seconds here; the 420 of the version before took 5 minutes 25 the same hour. Assertions were changed where the engine now does something else on purpose: how far producers answer to
  commodities, what a backstop is paid, and what a short swap owes when rights are issued. Tests that hung on one world were given another.
- **Reproductions:** every script of the third review that still finds its situation, and 39 runs of the scripts of the first two, against the joined engine. None pays, but for lending at a fixed rate after the flood, which is under Still off. Short index variance with everything he has in margin made +3, +12, -15 and +2 a year over the index on the reviewer's four seeds.
- **Old saves:** six made on the last release, six on the version before this one and fourteen with a bankruptcy at every stage. All load, balance and play on for a year.
- **Odds:** a raider's own picks were quoted 69% and closed 60%, and now 63% and 64% over 490 fresh ones; buyouts 56% and 54% over 460. Random bids still close as quoted (54% and 54%, 35% and 37%, over 1,250), raises over a rival 71% and 67% over 562, other people's tenders 71% and 70% over 159. What the quote had not counted is in `docs/BALANCE.md`, "Odds on a bid".
- **Dealings inside a group:** 2,200 random ones in a minute of `npm run doors`. $0.3m of $16,660m taken from outside holders was not answered for.
- **Previews:** 154 company actions drawn at random over 700 days of four games did to the price what their previews said. Policies, splits and bond tenders were not compared.
- **Phone:** every screen in both themes, the changed sheets, the installed frame at four sizes, four random players over 3,600 steps, two of them in a world with companies, courts and bids. No console error, no overflow, no accounting break.
- **Build:** `npm run build` works and the file opens from disk and plays.

## Changed by the fourth attack, and what it moved

- **Default protection** cannot be sold on a company the seller's group runs, and the limit counts the whole group and only strangers' loans.
- **Research** is out by 3.5% where it was 1.4%, and is not sold in the 15 trading days before results.
- **Options** over a drug trial carry its jump. **Recessions** are dated five to seven months late.
- **Being in several businesses** costs by how much of each there is (`spread` in valuation.js), an eighth of value on average as before. It moved every price, so buyers and raiders were replayed: Present day raider +3.9 (mean 5.0, -4 to 21), buyouts +4.3 (-2 to 17), twelve games each; after the flood raider +6.0 (-4 to 8), buyouts +4.3 (-6 to 15), six each. The table above is from before. Distressed debt, value and arbitrage were not replayed.
- **Old careers** keep their prices: the difference is carried as mood and wears off by half in two years (`carryOver`).
- **Tests:** 503 pass. About a dozen moved to another world. Loosened: deals in two years (36 to 40), other people's hostile tenders (now asks that the quote exceeds .66), the bond with its protection (may cost up to 3 points), contributions in slices (.10% to .15%). `npm run doors` now counts a present to a company already sold as coming back at the closing.

## Still off

- **Falling rates after a recession is dated:** receiving two-year fixed that day made 1.8% of notional in 130 days (three cases of three). The curve assumes a return to neutral while the bank cuts.

- **Brazen self-dealing still pays a little.** He answers on average for about three quarters of what he takes: the claim is one and a half times the loss, but not every suit is brought, won or paid in full. The Commission takes notice as well.
- **Raises over a rival whose board has signed** closed 47% of the time against 50% quoted, over 1,156. At 60% and above they are quoted about six points too high.
- **After the flood**, two years of fixed-rate lending is still paid a little too well: +3.5 a year over the index on the median of five seeds, with fifteen times net worth.
- **Many small bond issues** cost 0.1 to 0.45 points less coupon than one large one, because each is priced on the leverage of its day.
- **The bump from a stake filing** still pays contracts bought beforehand. Real activists do hold swaps, so it was left.
- **Sales in court** look about ten points too common beside large American cases, on general knowledge and one search excerpt.
- **Two-year crude futures** can sit about 5% under the Lab's average.
- **Merger arbitrage** is short of deals, and trails the index by a point or two more than was wanted.
- Rule 14e-5(b)(1), which lets a bidder exercise calls he owned before the announcement, was applied from memory and has not been checked against the text.

## Not done

- Search and tickets with a real keyboard on a real iPhone, real Safari, the share sheet.
- The other difficulties have not been replayed since a much earlier engine.
- Letters and news were read by eye for leaks and are not in the leak check.
- Not measured: options beyond the tricks listed, start-ups, and running a listed group for its own sake.
