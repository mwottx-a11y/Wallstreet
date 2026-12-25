# Review: where it stands

Three adversarial reviews have been answered. Everything is on this branch.

- **First review:** 80 findings, 79 confirmed (`findings.json`), then a round of playing every flow by touch (`needs-2.md`). All done.
- **Second review:** 30 findings, 28 confirmed (`findings-2.json`). 26 are fixed, two left alone on purpose with their figures in `docs/BALANCE.md`.
- **Third review, 25 December:** 14 findings by two reviewers (`findings-3.json`, each with what was done and its commit). All 14 reproduced and fixed. Each also has a standing check that would have caught it, and the checks turned up more of the same kind.
- **Open:** `dist/covenant-lite.html` has to be rebuilt at release.

## The standing checks

| Check | What it holds | Takes |
|---|---|---|
| `test/leak.test.mjs` | Two worlds that differ only in what is hidden read the same on 9,500 pages, sheets, reports and previews | LEAK_T |
| `test/doors.test.mjs` | No act of a company moves its own price by more in slices, there and back, or repeatedly. A new write to a price has to be listed | DOORS_T |
| `test/group.test.mjs`, `npm run doors` | Dealings inside a group: whoever outside pays is found through every layer, and is refused, paid or able to sue | GROUP_T |
| `test/own-acts.test.mjs` | Eight kinds of contract around seventeen acts of their holder: none is paid for what he did | OWN_T |
| `test/ch11.test.mjs`, "what a case says is what it pays" | Every figure of a plan, a sale or a chapter 7 against what holders end up with | with the file |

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

BALANCE_BLOCK

## Measured on the joined engine

MEASURED_BLOCK

## Still off

STILL_BLOCK

## Not done

- Search and tickets with a real keyboard on a real iPhone, real Safari, the share sheet.
- The other difficulties have not been replayed since a much earlier engine.
- Letters and news were read by eye for leaks and are not in the leak check.
- Not measured: options beyond the tricks listed, start-ups, and running a listed group for its own sake.
