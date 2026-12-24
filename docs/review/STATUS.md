# Review round: where it stands

An adversarial review logged 80 findings; 79 were confirmed by two skeptics. `findings.json` has each one with evidence, reproduction and fix.

## Done and merged on this branch
Round 1, five owners (markets, deals, liability management and law, court, app shell). All merged.
Suite on the merged code: 274 tests, 270 pass. The four failures appeared only after merging:
- ai-career `a raider can be ruined, tidily, and may come back` (depends on the random stream)
- ch11 `a prepack: ballots first, then the petition, then one hearing` (solView is null after five steps)
- ch11 `the letter previews the plan the button files...` (odds .41 against .95)
- deals `the preview of a raise is the raise...` (off by 0.009 on 2,934, probably daily interest)

## Round 2, in progress
`needs.md` lists what each owner asked of files they did not own.
- **Engine wiring:** the four tests above; antitrust room in tickets, blocks and worked orders; accrued interest in manage.js and portMV; facts for headlines; `co.def.pill = 0` on emergence; interaction soak; tick time against commit 625c929.
- **Analytics:** default odds relabelled market-implied and printed as 1-exp(-h) (finance-5); GROW and LEND imported from company.js (finance-7); daily interest and the new sweeps mirrored in forecasts; earlier known defects.
- **Screens, court side:** court, inbox, lmt, career, news, rivals, codex.
- **Screens, market side:** parts, desk, stocks, company, credit, commodities, options, swaps, deals, empire, lab, reports.

## After that
1. Balance (exploits-8). Over eight years an index basket returned 12.7% a year, a value screen 18.8%, raiding 5.2%, buyouts 6.0% and liability management 0.4%. Raiding should beat the index. Levers: overhead cuts .20 to .40 in opsWeekly, `project()` in manage.js and `mgnTarget` in forecast.js; faster decay of mispricing against the value screen; buyout exit costs.
2. Test bid-and-withdraw (exploits-3) end to end with all three halves merged.
3. Fresh reviewers: exploits, court and lender deals, first-time play on a phone.
4. Run every test, look at every screen on a phone, rebuild `dist/covenant-lite.html`.

Not verified anywhere yet: a real phone, real Safari, the share sheet.
