# Review round: where it stands

An adversarial review logged 80 findings; 79 were confirmed by two skeptics. `findings.json` has each one with evidence, reproduction and fix.

## Done and merged on this branch
Round 1 (engine owners and the app shell) and most of round 2 (engine wiring, forecasts, screens). 295 tests, all passing. Every screen loads on a simulated phone in both themes; four random players made about 2,300 taps with no crash and no accounting break.

## Now (24 December)
- The balance work, the play-by-touch fixes and the reports are merged here. 315 of 319 tests pass. The four that fail came with the balance changes: ch11 'a prepack: ballots first', derivs 'calls gain nothing from their holder's own corner', legal-events 'heat has a curve' and 'strikes and defects' (the last reports more shares held than issued). They are being fixed.
- `needs-2.md` lists the open engine items. `patches/engine-needs.patch` is applied; `patches/accretion.patch` has to be merged by hand.
- `dist/` is older than the source.

## Left from round 2
- Analytics: relabel default odds as market-implied in reports.js, screener.js and risk.js (finance-5); the earlier known defects in reports, screener and hedge ideas; the `research` report overflows a phone by 12 px.
- Screens: play every flow end to end by touch and check each promise against the outcome.

## Found since the review
- **Shares lag commodities.** Commodities enter only the weekly margin target, and the market prices the current margin. In twin worlds with the same random numbers, crude +40% moved oil explorers 0% on day one, +10% by day 20, +19% by day 65 and +32% by day 130; airlines 0%, -12%, -25%, -33%. The news announces the move, so a player can buy and wait. Fix in valuation.js: price most of the expected commodity effect at once, with profits catching up over quarters; keep sotp, fundEV and forecast.js consistent.
- **Rate shock on utilities is too strong.** Ten-year yield +1 point: utilities -32% in a day, telecom -15%, real estate -13%, software -9%, insurers +2%, banks +3%.

## After that
1. Balance (exploits-8). Over eight years an index basket returned 12.7% a year, a value screen 18.8%, raiding 5.2%, buyouts 6.0% and liability management 0.4%. Raiding should beat the index. "After the flood" is also too kind: over four simulated futures the typical stock nearly doubled in three years and the tenth percentile gained 24%. Levers: overhead cuts .20 to .40 in opsWeekly, `project()` in manage.js and `mgnTarget` in forecast.js; faster decay of mispricing against the value screen; buyout exit costs.
2. Test bid-and-withdraw (exploits-3) end to end with all three halves merged.
3. Fresh reviewers: exploits, court and lender deals, first-time play on a phone.
4. Run every test, look at every screen on a phone, rebuild `dist/covenant-lite.html`.

Not verified anywhere yet: a real phone, real Safari, the share sheet.
