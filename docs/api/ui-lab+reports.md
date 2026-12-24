**FILES**
- /home/user/Wallstreet/js/ui/screens/lab.js
- /home/user/Wallstreet/js/ui/screens/reports.js (imports `job`, `memo`, `steady`, `pickSheet`, `coRows`, `labCss` from lab.js, so ship the two together)

Nothing else edited. My server on 8108 is stopped.

## Projections (lab.js)
- **Params:** ticker, `P` (your book), `b-TICK` (a controlled company's book), `c-CL` (commodity), `rates`, `economy`. Extra `{q:'price'|'whatif'|'worth'|'buyout'|'pieces'|…}` opens a question directly. With no param it picks your most likely company.
- **Page order:** serif finding, picture, controls, detail. A searchable sheet changes the subject.
- **Company**
  - Price: 2,000-path fan with a draggable target tag (arrow keys and a slider twin also work). Odds of doubling, halving, loss and restructuring; distribution, EBITDA, leverage and default views; lender recoveries; "what matters most" on demand.
  - What if: 13 named futures plus consensus, up to three compared on one chart. "Build your own future" sheet with live pro forma; side-by-side table, refinancing notes, year-by-year.
  - Worth: DCF sliders, per-share bridge, implied growth, football field, two heat maps (tap a WACC/terminal cell to adopt it), ten-year table, WACC build.
  - Buyout: sliders, gain waterfall, two IRR heat maps, sources and uses, debt schedule. The Deal Room link passes `{way:'lbo', px, lev}`; I confirmed against the working-tree deals.js that it opens the room at that price.
  - Pieces: waterfall, sell against spin against whole, divisions.
- **Book:** net-worth fan and VaR in words; stress bars with a per-position sheet and your own shock; what breaks first; hedge ideas, each with a review sheet (cost, before/after, margin) and then `G.act(idea.act)`.
- **Commodity, rates, economy:** fans with target line, futures and forwards comparison, who feels a 10% move, curve, recession odds, cycle phases, economists' table, macro what-ifs.

## Reports (reports.js)
- **Front:** search over reports and companies, group filter, suggested (from holdings, debt, control, watch list, live bids), pinned, recent, index by group.
- **Report view:** masthead, title, summary, KPIs, contents, every section kind, notes, parameter pickers, pin, "Copy as text" (TSV plus prose, with a textarea fallback), previous/next, more on the same company, a reprint prompt when stale. On phones, waterfalls become horizontal ladders.
- Pins are saved in `S.flags.pinned`, written only from the click handler.

Printing the report `documents` also sends `career.seen {k: 'docs'}`, once per visit: it is a document check.

## How heavy runs start
- The working strip starts a run from its own `animationstart` event, not from render. A route in from another screen therefore runs without an extra tap, with no timers in render.
- Results are cached with the day they were run. A moving clock only makes them stale; the page says how old they are and offers "Run it again".
- `career.seen` for `report` fires once per open. For `lab` it fires per simulation run, and also on each tap of the buyout, pieces, "who feels it" and curve tabs.

## Verified
- Several rounds of screenshots at 390, 360, 720 and 1440 px, across light and dark; not every view in every combination.
- All 36 reports open at 360 px with no errors or overflow. Every lab question was opened at 360 px, including chapter 11, private, dead, distressed and single-division companies.
- No phone control under 34 px. At 1440 px the kit's own `seg` (30 px), `btn xs` (28 px) and range (26 px) are smaller.
- Focus and typing survive a running clock.
- Median render about 1 ms or less in the container; the worst was 13 ms, on a cold DCF.
- Real clicks: buy ticket, seven hedge-idea reviews (five trades placed, one refused by the engine's position limit, one working sale order), pin, copy fallback, pickers, back button.
- **Not exercised:** clipboard success path (headless refuses it), the Short button, and the futures, index-CDS and variance hedge tickets. They use the same sheet and `act` payloads.

## Engine and kit issues (not edited)
1. **charts.js `xlabels`, `cross` and fan:** they call `xf(value, index)`. If `xf` names a FMT with a decimals argument ('money', 'pct', 'num'), the index becomes the decimals and labels read "$4.14384427971bn". Wrap named formats to one argument. Other screens passing `xf:'money'` will hit this.
2. **charts.js scatter:** labels for points near the right edge run off the page. Flip the anchor when x is past about 75%.
3. **forecast.js `projectCompany`:** the "Now" row's `ttm` still sums three quarters (`slice(-3)`), overstating opening leverage. I correct it locally.
4. **forecast.js `recession().msg`:** reads "Model says recession is in recession, by the look of it". I write my own sentence.
5. **risk.js and the risk report:** messages say "The Player loses…". `nameOf(S,'P')` needs a "you" form.
6. **risk.js `hedgeIdeas`:** does not flag option position limits, so a collar can be offered and then refused.
7. **util.js `px(0)`:** gives "$0.000". I use a local axis format; the kit would benefit from the same.

## Known gaps
- At 360 px the buyout waterfall drops its value labels because the bars are too narrow. Equity needed and return are printed beneath; exit value shows only on tap.
- Named scenarios cannot be loaded as a starting point for "Build your own future".
- The macro table inside the reports is dense on a phone and scrolls sideways.
## Added in the play-through round
- The buyout view counts shares already held toward the equity needed.
