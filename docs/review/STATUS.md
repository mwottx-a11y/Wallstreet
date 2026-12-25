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

Four fresh reviewers attacked the release and a skeptic checked each finding: 30 reported, 28 confirmed (`findings-2.json`). 26 are fixed, each with a regression test, and two are left alone on purpose
with the figures in `docs/BALANCE.md`: fixed-rate lending after the flood and the futures curve's belief in a move. Of the two the skeptic threw out, the margin-call letter was improved anyway.

What the player will notice:

- **Results.** A company's cash reaches its share price as it is earned. Results day now moves the shares by what nobody knew. Options are priced for the date.
- **His own trading.** Every route into a stock shares one tally, buyers look through a price he has just made, and so do companies he half owns, tender premiums and cash-settled contracts.
- **Dealing with himself.** Paper bought back or repaid above the market, loans at a stranger's rate or away from it, blocks and break fees inside a group: priced at the market, or refused, or sued over, as the sheet says.
- **Court.** Old shares vote by amount. A credit bid sets debt off against the price and does no more. The estate's lawsuits outlive a sale. A loan repaid to an insider can be clawed back for a year.
- **Phone.** Search keeps its field above the keyboard, a ticket counts the part that waits, raises count the rival, and the odds of each were measured again.

Joining the four branches turned up four more of the same family, fixed here: a transfer inside a group at one per cent off the market, there and back; the whole holding sold to a half-owned company at a price
he had just lifted; an offer measured from a price the bidder had sold down, worth about one per cent of the company; and an affiliate loan whose message promised a lawsuit the engine never brought.

### Measured on the joined engine

- **Tests:** all 416 pass, in fifteen files, each file run by itself on the final engine. Every new test of a fault was also run on the release before and fails there, except the Lab's option over a results date:
  that release did not charge for the date to begin with. Eight tests that hung on one world were given another after the merge; no assertion was loosened.
- **Reproductions:** every script of the second review and nine exploit scripts of the first. `block1` was stopped for time after 60 trading days without a flip. None pays, except the futures signal (`lab45`), which beat the index in five worlds of five by a median of 7 points a year.
- **Odds:** 5,652 bankruptcy plans and 1,899 prepacks, every band within five points of what was shown. 306 raises over a rival: 66% quoted, 66% closed; between 60% and 80% the quote is about ten points too low.
- **Old saves:** six from the release before this one, each with a company, contracts and a case or a bid open. All load and balance and play on for a year.
- **Phone:** every screen in both themes, the changed sheets, the installed frame at four sizes, three old saves walked through 22 or 23 screens each, twice, and five random players who took about 2,600 steps. No console error, no overflow, no accounting break.
- **Build:** `npm run build` works and the file opens from disk and plays. `dist` itself has not been rebuilt.

### Not done

- Search and tickets with a real keyboard on a real iPhone.
- The multi-year strategy games in `docs/BALANCE.md` were played before sound bonds moved daily and before cash accrued. Nobody has replayed them.
- In a harsh flood the owner of a doubtful bond who also insures it loses 2% to 3% a year more than the toll explains. It did before.
