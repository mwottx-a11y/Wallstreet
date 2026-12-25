# Review: where it stands

An adversarial review logged 80 findings, of which two skeptics confirmed 79 (`findings.json`). Two rounds of fixes followed, then a round of playing every flow by touch, whose
engine items are in `needs-2.md`. All of it is merged on this branch. One item in `needs-2.md` is still open: rebuilding `dist/covenant-lite.html` at release.

## Done in the last round

- **Prices** answer to commodities, rates and scares on the day, and the accounts catch up. The simulation, Empire's projection and the engine run on the same rules.
- **The Lab** lets a company's own mood fade in the central case as in the median future, and its sentiment slider does something. Restructuring odds were refitted to what the engine does.
- **Odds** on tenders, buyouts, ballots, contested plans and settlements were each counted against outcomes and corrected.
- **Default swaps** carry the toll that doubtful bonds carry, so insuring a bond no longer beats owning a Treasury.
- **Rule 14e-5.** During its own tender a bidder buys nothing outside it: no market or worked orders, blocks, calls, written puts, long swaps, swap delivery, convertible notes or new
  shares. Calls owned before the announcement may still be exercised. That reading of paragraph (b)(1) is from memory and has not been checked against the text.
- **Ballots.** While votes on a prepackaged plan are out, a loan that falls due goes unpaid, which is a default, and the plan keeps the cash it needs.
- **Commodities.** A group pays in full for its own push on a price. Slicing an order, or buying calls before the futures, used to make that push free (`docs/BALANCE.md`).

## Measured on this branch

- **Tests:** all 361 pass, in fourteen files, each run by itself on the final engine.
- **Balance:** 58 games on ten seeds nobody had tuned on, in `docs/BALANCE.md`. The books balanced in every one. Nothing beats the index by 15 points on the median; raiding beats it by 7 in the present day and 9 after the flood.
- **Exploit scripts:** block1, block2, tender2, gov1, coupon3, corner3, cds3, park2 and selfmerge, each once: none pays. `block1` ran one fix before the final engine and was stopped for time after 160 trading days without a flip.
- **Old saves:** six saves from earlier engines, some with futures, options and swaps open, load and balance. Five play on for 150 days; the sixth is a finished game.
- **Odds:** buyouts within 3 points in every band over 336 bids in six fresh worlds. Ballots on companies the player runs: 97% stated, 98% came true, over 1,265 counts, and within
  about 3 points from 55% up; under that the counts are too few to say. Tenders and contested plans were counted on their own branches, before the merge.
- **Phone:** every screen at 390 wide in both themes, the futures sheet also at 360, and five random players who took about 6,600 steps between them, two on the final code. No console error, no overflow, no accounting break.
- **Build:** `npm run build` works, and the single file opens from disk and plays.

## Still off

- **A five-year projection of a large portfolio** takes 0.8 to 1.4 seconds here, and up to 1.8 the first time. The Lab offers one, two and three years for a book, so no screen asks for it.
- **Airlines** fall 32% (plus or minus 4) by day 65 after crude jumps 40%, which is past the 25% aimed at. Without the dice the figure is 19%.
- **The weakest names** (over 25% market-implied default odds) restructure in 64% of simulated first years, and in 56% of the engine's.
- **Tenders quoted under a fifth** close more often than quoted. There were eight such bids.
- **A raider's own picks** close less often than quoted, by about 5 points for the raider and 6 for the buyout script. A script that takes the kindest quote collects the errors in it, and so will a person.
- **Buyouts** pay no more than the index, and **a value screen with borrowed money** does nearly as well as raiding, for far less work. Merger arbitrage is short of deals. Details in `docs/BALANCE.md`.
- Not measured: options, rates, start-ups, and running a listed group for its own sake.
- Not tried: a real phone, real Safari, the share sheet.

## Second review (25 December)

Four fresh reviewers attacked the release and a skeptic checked each finding: 30 reported, 28 confirmed (`findings-2.json`). Being fixed now. The worst: a quarter's cash lands in the share price in one
day, so buying before results pays; swaps and options sliced into small orders push a price almost free; a controlled company can tender for its owner's loan at a premium; old equity counts as accepting any plan
that gives it a cent; a credit bid takes more than the lien secures; odds quoted after a rival bid leave the rival out.
