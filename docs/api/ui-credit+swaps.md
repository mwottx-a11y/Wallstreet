CREDIT AND SWAPS: DONE

**Files written**
- /home/user/Wallstreet/js/ui/screens/credit.js
- /home/user/Wallstreet/js/ui/screens/swaps.js

Nothing else edited. No git writes. The server on 8102 is stopped.

## credit.js
`G.go('credit', param, extra)`:
- `param` can be a tranche id, company id (All debt filtered to that issuer), Treasury id (highlights the issue), or an object `{tab}` / `{co}` as the Desk advice sends it.
- `extra {tab}`: list views `distressed|all|gov|mine` (`corp` is an alias for `all`); tranche page `overview|terms|holders|recovery`.
- Opens on Mine if the group holds any debt, otherwise Distressed.

**Views**
- **Distressed:** scatter of yield against loss in a default, with the best-paid names for their risk labelled. Below it, a list with price, yield, recovery, rank, document looseness and the next catalyst. It adds "Next cheapest" when little is broken.
- **All debt:** presets plus filters for rating, rank, price, due date, industry, documents and yield (in a sheet on phones). Scatter against leverage or recovery.
- **Treasuries:** curve now and a year ago, the central bank's likely next move, issues with a buy sheet, rate history, and `rateFan` on a button with scenarios.
- **Mine:** group positions, what you lose if yields rise or borrowers fail, votes, and cash coming back by year.

**Tranche page**
- **The trade:** price history, outcome returns, what to watch.
- **Terms:** plain-English terms, `docRead` split into gaps and protections, `docCheck` verdicts.
- **Holders:** your vote against a third and a half, buy-to-a-third and buy-to-half, cooperation pacts, each fund's character.
- **Recovery:** `capStack` today or in a default, recovery against enterprise value, break points.
- **Actions:** buy, sell, insure, Liability lab, court, company.
- **Special cases:** revolvers, chapter 11 claims and retired ids each have their own handling.

Exports `tradeSheet(debtId, side, {as, face})` and `govSheet(govId, side, {as})`. `tradeSheet` uses `previewDebt`, so it shows fill after impact, margin borrowing, votes before and after, and the P&L of each outcome. Company and Desk still use `parts.debtTicket`, which quotes the unadjusted mid; consider switching them to these.

## swaps.js
`param` is a company id; `extra {tab}` is `desk|book|cds`.
- **What they are for:** five product cards with live quotes, a company strip with its CDS curve, and `hedgeNeeds` suggestions for controlled companies ("Fix the rate", "Hedge lumber").
- **Your book:** mark, gain, carry and margin; close via `previewClose`, take shares via `previewPhysical`.
- **Price list:** junk index history and every name the desk will insure.
- **Builder:** side, plain-English contract, size slider capped at what margin allows, tenor, price, margin, worst case, scenario chart, and a picture per product (CDS curve, index history, volatility against strike, a company's interest bill hedged and unhedged).
- Scenario figures are the engine's own `swpMV` on a shocked copy of the state, with premiums and interest included.

Exports `swapSheet(kind, {co, n, side, as, T})`, `whatIf`, `carryOf`.

## Since the engine fixes
- `tradeSheet` shows accrued interest inside the cost, sizes "Max" with it, and leaves it out of "What you would make": it comes back with the first coupon. Mine shows what has accrued.
- Yearly default figures are `1 - exp(-h)` and say they are market-implied. Rank 60 and up reads "Recharacterised insider".
- **Cover on a company you run** (`quoteSwap().own`): the builder says a default on your watch would not pay, shows "Nothing" as the payout, and drops the default scenario; the position sheet repeats it.
- **Closing a long share swap while your own offer is open** is refused by `previewClose` with its figures attached. The sheet shows the reason above them and turns the button off.
- A new share swap is drawn from the price after the bank has bought its hedge (`w.at`), and its button names shares, because the notional is struck at the fill.
- Delivery passes the same antitrust and pill notes as any purchase.

## Checked
- I drove `debt.trade`, `gov.trade`, `swp.open` (all five kinds, both sides), `swp.close` and `trs.physical` with real clicks, trading as the player and as a controlled company. "Hand over shares" (delivery on a short TRS) was only exercised while blocked, because the player held no stock.
- Every tab and most sheets on the phone profile (light, dark or both; not each one in both themes), plus 1440 and 720. A second pass at 360 px covered the main views.
- No page overflow at 390 or 360. The only control under 34 px was the shell's masthead at 720 px. Focus holds while the clock runs. No console errors.
- Crawl of a bust game run to day 680: 3,530 tranche-page renders, including retired ones, and sheets sampled across companies and tranches. No exceptions, no NaN.
- Render cost here: 0.1 to 3 ms warm, up to 6 ms cold.

## Bugs and requests (worked around, not edited)
1. **kit `morph()`:** a node that was a chart and becomes a non-chart keeps its inline height and `__chart`, so tab switches left tall gaps and overprinted text. Suggested fix: if `a.__chart && !b.__chart`, replace the node. I key each tab's wrapper; other tabbed screens will need the same until it is fixed.
2. **charts.js `xlabels` and `cross`:** they call `xf(value, index)`, and `FMT.money`/`pct` read the index as decimals ("$10.653048665414255bn"). Fix: call `xf` with the value only for named formats. I pass `(v) => money(v)`.
3. **app.css:** `.board .chart text.lab` and reference lines use dark ink on the teal board. Set `--ink` and `--ink2` on `.board .chart`; I do this in both screens.
4. **app.css:** `.head .sub` sits beside the h1 on desktop, because `max-width: 86ch` defeats `flex-basis: 100%`.
5. **trade.js:** `previewDebt` lets a company buy its own debt through `debt.trade`, and `debtTrade` has no check either. I remove the issuer from my "Trade as" list, but `parts.asPicker` still offers it.
6. **app.js `hashOf`:** object params produce `#credit--object-Object-`. Harmless here.
7. **News:** "Dividend at X falls to $0.000 a share".

## Known gaps
- Scatter dots open the tranche on tap, so phone users do not see the tooltip first.
- The central bank line uses published inflation and output gap only. It ignores the engine's recession and crash adjustments, so it can miss cuts then.
- The CDS builder shows the curve but no per-company history, because the engine does not store one.

## Added in the play-through round
- Distress wording comes from `failing(S, c)` in parts.js. On a phone the Treasuries tab lists what can be bought before the central bank.
- Swap tickets open on a tenth of free collateral for a total return swap, capped at 4.9% of the company, and 8% for default cover.
