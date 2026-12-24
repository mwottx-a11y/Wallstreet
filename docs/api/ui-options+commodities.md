Both screens are finished. Every action they expose was driven in a real browser: iPhone profile at 390 and 360 px, plus 1280 desktop. There were no console errors, no page, main or sheet overflow, and no phone control under 34 px. Inputs kept focus while the clock ran. I looked at shots at phone, 720, 1024 and 1440 px in both themes over several rounds; not every view was shot in both themes. My server on 8103 is stopped.

## Files written
- `/home/user/Wallstreet/js/ui/screens/options.js`
- `/home/user/Wallstreet/js/ui/screens/commodities.js` (imports helpers from options.js)

## options.js
The param is a company id, a commodity id, or none (the index). An optional third argument opens a view: `G.go('options', id, 'ideas'|'chain'|'vol'|'book')`.

- **Ideas:**
  - Opens with "What do you think will happen to X?" and six views, each with a small payoff glyph.
  - Expiry, risk in dollars and strike distance lead to two or three priced cards: payoff picture, cost, max loss, max gain, chance, breakeven.
  - Protect sizes to actual shares, equity book, futures, or a controlled company's unhedged commodity need.
  - Below the cards: the implied range on top of price history, implied against actual volatility, and notes on results, deals and central bank meetings. The index page also lists results due soon, dear options and cheap options.
- **Ticket sheet:**
  - Plain-English verdict and a payoff chart (today, halfway, expiry), with what-if sliders for price, day and volatility.
  - Size stepper, slider and risk presets; editable legs; margin, room and Greeks; warnings.
  - Trades with `opt.trade` or `opt.combo`.
- **Chain:**
  - Strike-centred grid. Tapping an ask buys and tapping a bid sells.
  - Modes are Prices, Vol, Greeks and Depth, with expiry chips and a lot size.
  - The ticket is a sticky bar on phones and a live side panel above 1180 px.
- **Volatility:** verdict, term structure, smile, expected moves.
- **Book:**
  - Yours or any controlled company's, with gain, Greeks and margin.
  - Close, exercise (via `previewExercise`), and settle in shares or cash.
  - Payoff and close-all per underlying, and a warning when closing one leg would leave another uncovered.

## commodities.js
- **Overview:** 14 tiles with sparkline, day and quarter change, curve shape, and who it helps and hurts. It also has a sort control, your positions, and the hedging panel. When you act as yourself, the panel covers all your companies.
- **Detail tabs:**
  - Price, with range, season and news.
  - Futures, with a smooth curve and the contracts list.
  - Forecast, from `cmdFan` with horizon and scenario, set against the futures.
  - Who it moves, with companies and industries.
- **Futures ticket:** contracts stepper, value or hedge-percentage presets, plus or minus 10% and any other move, open-interest bar (watched, corner, limit), margin, roll, and distance to exhausting collateral. Closing uses the same sheet.

## Since the engine fixes
- Taking shares by exercise passes the antitrust and pill notes from parts.js, with "File now", and is refused until the wait is over.
- While your own offer for a company is open, its options page says that calls settle at no more than the price before it.
- The futures ticket says that the last day settles in cash too. There is no first notice and no delivery in the game.

## Speed in this container
- Typical render is 0.2 to 1.7 ms.
- Three ideas cost about 10 ms when recomputed. The first forecast costs about 40 ms, on demand only.
- While the clock runs faster than slow, heavy results refresh every 20 days. Sheets always reprice live.

## Bugs and requests for other owners
1. **kit.js `morph`:** when a chart node is morphed into a non-chart node, `__chart` and the inline height survive, leaving a tall gap. Clear `a.__chart` and drop the style when `b` has no `__chart`. I worked around it with keys per tab and panel. Any screen that swaps tabs containing charts can hit it.
2. **kit.js sheet history race:** closing a sheet and navigating a few milliseconds later can bounce back to the old screen. I reproduced it with a 3 ms delay; 0, 1, 10, 40 and 150 ms were fine. A slower phone may widen that window. The cause looks like `unwind()`'s asynchronous `history.go` landing after `G.go`'s `pushState`, with `hashchange` then calling `fromHash`.
3. **charts.js `cross`:** the crosshair is redrawn under the pointer, so a click on a chart inside a clickable card can be lost. Give the crosshair group `pointer-events:none`. I did this locally for my cards.
4. **desk.js:** option rows should call `G.go('options', o.und.id || null, 'book')`. Its `term: 'vix'` has no codex entry.
5. **util.js `money`:** 999.6 prints as "$1000m" rather than "$1.00bn".
6. **derivs.js `previewExercise`:** it reads `S.cos[und.id]`, so by reading it would throw for commodity options. I compute that preview locally.
7. **derivs.js labels:** two expiries can fall in one month (for example 1 May and 29 May), which makes `optLabel` ambiguous. My chips show the date in that case; engine labels and toasts do not.

## Known gaps
- Covered calls and collars are offered only on shares already owned; there is no buy-the-shares-and-write ticket.
- The per-underlying payoff leaves out futures on the same commodity.
- "Close it all" handles eight legs at a time, which is the engine's limit.
- Ideas for a large stake can cover only a small part of the holding because of position limits. The card says how much.
- On desktop, small buttons and segmented controls keep the kit's 28 to 30 px height.

## Added in the play-through round
- The protective put spread starts at the same strike as the put beside it, so it is always the cheaper of the two. A collar on the index says what the call takes back. With shares in the ticket, the 1% row includes them.
