# Review: where it stands

Two adversarial reviews have been answered, and the balance has been set again on the result. Everything is on this branch.

- **First review:** 80 findings, 79 confirmed (`findings.json`), then a round of playing every flow by touch (`needs-2.md`). All done.
- **Second review, 25 December:** 30 findings, 28 confirmed (`findings-2.json`, where each now carries `fixed` and its commit, or the reason). 26 are fixed, each with a regression test. Two are left alone on purpose, with their
  figures in `docs/BALANCE.md`: fixed-rate lending after the flood, and the futures curve's belief in a move. Of the two the skeptic threw out, the margin-call letter was improved anyway.
- **Third attack, on this version:** 14 findings, being answered now. Five are money machines: the Divisions tab shows a company's true margin the night before its results, small moves of the payout dial lift the shares, tiny issues sink them,
  and a half-owned company's cash or subsidiary can be taken for almost nothing. All five are in the version before this one too. The rest: index variance pays its seller too well, a bidder's own contracts settle at his offer, rights issues and
  a sale of the company leave a way round the self-dealing test, sound debtors are sometimes sent to chapter 7, recoveries in shares leave out management's 8%, a repaid insider loan can be lent back on a lien, and two figures on the buy ticket.

## What the player will notice since the last release

- **Results.** A company's cash reaches its share price as it is earned. Results day now moves the shares by what nobody knew. Options are priced for the date.
- **His own trading.** Every route into a stock shares one tally, buyers look through a price he has just made, and so do companies he half owns, tender premiums and cash-settled contracts.
- **Dealing with himself.** Paper bought back or repaid above the market, loans at a stranger's rate or away from it, blocks and break fees inside a group: priced at the market, or refused, or sued over, as the sheet says.
- **Court.** Old shares vote by amount. A credit bid sets debt off against the price and does no more. The estate's lawsuits outlive a sale. A loan repaid to an insider can be clawed back for a year.
- **Buyouts pay.** Taking a company off the exchange ends what it spends on being listed, about $0.5m a year at $100m of revenue and $5m at ten billion. The bid sheet, the buyout model, the flotation sheet and Empire say how much. A
  flotation starts it again, and buyers price it in.
- **Selling a company** you run brings 26% to 46% over the market once it is ripe, six points less from a financier. It was 20% to 38%.
- **Cheap shares stay cheap longer.** A gap between price and worth takes two years to halve, not seventeen months, and is a tenth smaller on average.
- **Phone.** Search keeps its field above the keyboard, a ticket counts the part that waits, raises count the rival, and the odds of each were measured again.

## Balance

Fifty-eight games on seeds nobody had played, after the levers were set (`docs/BALANCE.md`). Over the index a year, on the median:

| | Present day, eight years, six seeds | After the flood, five years, four seeds | Wanted |
|---|---|---|---|
| Raider | +7.2 | +1.0 | +5 to +10 |
| Buyouts | +4.8, one run in six behind | +0.6, two in four behind | +3 to +6 |
| Value screen with more money | +4.3 | not run | +2 to +4 |
| Distressed debt | +2.2 | +3.3 | +2 to +6 |

The two promised changes hold in the Present day, the second within a third of a point. After the flood raiding and buyouts still pay less than was wanted. Over all 28 and 20 games played there at or near the final settings they average +4.2 and
+3.9, with medians of +2.5.

## Measured on the final engine

- **Tests:** all 420 pass, in fifteen files, each file run by itself on the final engine. The four new ones fail on the engine before. Eight that hung on one world were given another when the levers moved it; no assertion was changed.
- **Old saves:** six from the last release, each with a company, contracts and a case or a bid open. All load, balance and play on for a year.
- **Phone:** the changed panels (bid sheet, buyout model, Empire, buyout report, Lab) at 390 wide in both themes. No console error, no overflow.
- **Breaking it:** creeping to control and selling (-5 a year against the index), the same without running the company (-7), and a value screen that borrows in earnest (+2), four worlds each. None comes near raiding.

Measured before the balance was set, on the same code but for those levers:

- **Reproductions:** every script of the second review and nine exploit scripts of the first. `block1` was stopped for time after 60 trading days without a flip. None pays, except the futures signal (`lab45`), which beat the index in five worlds of five by a median of 7 points a year.
- **Odds:** 5,652 bankruptcy plans and 1,899 prepacks, every band within five points of what was shown. 306 raises over a rival: 66% quoted, 66% closed; between 60% and 80% the quote is about ten points too low.
- **Phone:** every screen in both themes, the changed sheets, the installed frame at four sizes, three old saves walked through 22 or 23 screens each, twice, and five random players who took about 2,600 steps. No console error, no overflow, no accounting break.
- **Build:** `npm run build` works and the file opens from disk and plays.

## Still off

- **After the flood** raiding and buyouts pay less than was wanted, as above.
- **A raider's own picks** close 59% of the time against 70% quoted, over 201 bids. The gap was as wide before the levers moved. Bids launched at random close as quoted; a script that takes the kindest quote collects the errors in it, and so will a person.
- **Commodity futures** believe too much of a move. Playing against that beats the index by about 7 points a year, which is as good as raiding and less work. It is the first thing to look at when balance is next opened.
- **Tenders quoted under a fifth** close more often than quoted. There were eight such bids.
- **Merger arbitrage** is short of deals.
- **A five-year projection of a large portfolio** takes 0.8 to 1.4 seconds here, and up to 1.8 the first time. The Lab offers one, two and three years for a book, so no screen asks for it.
- **Airlines** fall 32% (plus or minus 4) by day 65 after crude jumps 40%, which is past the 25% aimed at. Without the dice the figure is 19%.
- **The weakest names** (over 25% market-implied default odds) restructure in 64% of simulated first years, and in 56% of the engine's.
- **In a harsh flood** the owner of a doubtful bond who also insures it loses 1% to 2.5% a year more than the toll explains, in six worlds of six. It did before.
- Rule 14e-5(b)(1), which lets a bidder exercise calls he owned before the announcement, was applied from memory and has not been checked against the text.

## Not done

- Search and tickets with a real keyboard on a real iPhone, real Safari, the share sheet.
- The other difficulties have not been replayed since a much earlier engine.
- Not measured: options beyond the tricks listed, start-ups, and running a listed group for its own sake.
