# Review round: where it stands

An adversarial review logged 80 findings; 79 were confirmed by two skeptics. `findings.json` has each one with evidence, reproduction and fix.

## Done and merged on this branch
Round 1 (engine owners and the app shell) and most of round 2 (engine wiring, forecasts, screens). 295 tests, all passing. Every screen loads on a simulated phone in both themes; four random players made about 2,300 taps with no crash and no accounting break.

## Now (24 December, evening)
- Merged: balance, play-by-touch fixes, reports, shares that price commodity moves at once, deal and raid previews, a sale process for a whole company, committee settlements with two signatures and a judge.
- 343 of 346 tests pass. The three that fail: ch11 'a prepack: ballots first' and 'new value: the judge's finding', derivs 'stock trades: messages, thresholds, shorts and orders'. All three look for a situation their chosen world may no longer hold; being checked.
- Still open: calibration of plan and tender odds, speed of the five-year book projection, default swaps that carry the toll on doubtful paper, a balance check of the final engine on fresh seeds.
- `patches/` is applied. `dist/` is older than the source.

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
