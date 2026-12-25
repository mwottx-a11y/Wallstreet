# Review: where it stands

Three adversarial reviews have been answered. Everything is on this branch.

- **First review:** 80 findings, 79 confirmed (`findings.json`), then a round of playing every flow by touch (`needs-2.md`). All done.
- **Second review:** 30 findings, 28 confirmed (`findings-2.json`). 26 are fixed, two left alone on purpose with their figures in `docs/BALANCE.md`.
- **Third review, 25 December:** 14 findings by two reviewers (`findings-3.json`, each with what was done and its commit). All 14 reproduced and fixed. Each also has a standing check that would have caught it, and the checks turned up more of the same kind.
- **Open:** `dist/covenant-lite.html` has to be rebuilt at release.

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

Forty-six games on the joined engine, nothing tuned on them (`docs/BALANCE.md`). Over the index a year, on the median, with the range:

| | Present day, eight years, six seeds | After the flood, five years, four seeds | Wanted |
|---|---|---|---|
| Raider | +9.3 (-2 to 15) | +10.9 (8 to 23) | +5 to +10 |
| Buyouts | +8.3 (2 to 16) | +6.0 (0 to 12) | +3 to +6 |
| Value screen with more money | +4.0 (3 to 7) | not run | +2 to +4 |
| Distressed debt | +1.5 (-1 to 8) | +5.5 (0 to 8) | +2 to +6 |

No lever was moved this round. Raiding and buyouts are at or a little over the top of what was wanted, by less than the noise of so few games. After the flood they had been under it.

## Measured on the joined engine

- **Tests:** all 495 pass on the final engine, in nineteen files. Four at a time they take 6 minutes 11 seconds here; the 420 of the version before took 5 minutes 25 the same hour. Assertions were changed where the engine now does something else on purpose: how far producers answer to
  commodities, what a backstop is paid, and what a short swap owes when rights are issued. Tests that hung on one world were given another.
- **Reproductions:** every script of the third review that still finds its situation, and 39 runs of the scripts of the first two, against the joined engine. None pays, but for lending at a fixed rate after the flood, which is under Still off. Short index variance with everything he has in margin made +3, +12, -15 and +2 a year over the index on the reviewer's four seeds.
- **Old saves:** six made on the last release, six on the version before this one and fourteen with a bankruptcy at every stage. All load, balance and play on for a year.
- **Odds:** 1,583 bids launched at random and left alone: every band from 20% to 93% within three points of what was quoted. Under a fifth, tenders quoted 9% closed 15%. 153 raises over a rival: within five points where there were sixteen or more in a band, and 51% quoted closed 64% over eleven.
- **Dealings inside a group:** 2,200 random ones in a minute of `npm run doors`. $0.3m of $16,660m taken from outside holders was not answered for.
- **Previews:** 154 company actions drawn at random over 700 days of four games did to the price what their previews said. Policies, splits and bond tenders were not compared.
- **Phone:** every screen in both themes, the changed sheets, the installed frame at four sizes, four random players over 3,600 steps, two of them in a world with companies, courts and bids. No console error, no overflow, no accounting break.
- **Build:** `npm run build` works and the file opens from disk and plays. The built file in `dist/` is not from this version.

## Still off

- **Brazen self-dealing still pays a little.** He answers on average for about three quarters of what he takes: the claim is one and a half times the loss, but not every suit is brought, won or paid in full. The Commission takes notice as well.
- **Raises over a rival whose board has signed** closed 48% of the time against 56% quoted, over 149.
- **A raider's own picks** close 55% of the time against 67% quoted. Bids launched at random close as quoted; a script that takes the kindest quote collects the errors in it, and so will a person.
- **After the flood**, two years of fixed-rate lending is still paid a little too well: +3.5 a year over the index on the median of five seeds, with fifteen times net worth.
- **Many small bond issues** cost 0.1 to 0.45 points less coupon than one large one, because each is priced on the leverage of its day.
- **The bump from a stake filing** still pays contracts bought beforehand. Real activists do hold swaps, so it was left.
- **Sales in court** look about ten points too common beside large American cases, on general knowledge and one search excerpt.
- **Two-year crude futures** can sit about 5% under the Lab's average.
- **Merger arbitrage** is short of deals.
- Rule 14e-5(b)(1), which lets a bidder exercise calls he owned before the announcement, was applied from memory and has not been checked against the text.

## Not done

- Search and tickets with a real keyboard on a real iPhone, real Safari, the share sheet.
- The other difficulties have not been replayed since a much earlier engine.
- Letters and news were read by eye for leaks and are not in the leak check.
- Not measured: options beyond the tricks listed, start-ups, and running a listed group for its own sake.
