**Empire screen: done.**

**File written:** `/home/user/Wallstreet/js/ui/screens/empire.js` (about 500 lines, no other project file touched). Port 8105 server stopped.

## What each view does
**`count(S)`**: controlled companies with a real problem. Opportunities such as idle cash don't raise the badge.

**Nothing controlled**
- How close your existing stakes are to half.
- Six ways to win control, each with a button.
- "Within reach": live list of companies whose control you could pay for.

**Group (no param), 4 tabs**
- **Group**: your look-through value, attention list with a fix button per item, ownership chart (indented on phones, an org chart from 1240 px).
- **Cash**: per company, what could leave and where it goes: you, a parent in between, tax, other holders, blocked by documents, needed in the business. Also family loans and capital.
- **Results**: gain and return per company, consolidated figures two ways.
- **Grow it**: start a business, buy a division, sealed bids in other people's auctions.

**Company, 5 tabs.** `G.go('empire', id, 'over'|'run'|'money'|'parts'|'hedge')` opens a given tab.
- **Overview**: four dials against industry norms with a one-line verdict, one suggested move ("Something else" cycles), your money in it, letters, key numbers.
- **Run it**: four presets, six dials, 1/3/5-year path against leaving it alone, a sticky bar with live consequences, chief executive card, search and hire.
- **Money**: borrow, refinance, repay, debt tender, share or rights issue, buyback or Dutch auction, special dividend, recap with solvency lights, affiliate loans, capital.
- **Portfolio**: auction, quick sale or in-group sale, open bids, spin-off designer, buy a division, start-up, fold, IPO, split, liquidate.
- **Hedges**: exposure from `hedgeNeeds`, one-ticket futures and rate swap, links to the pit and swap desk.

Sheets show the engine preview: before/after, your take, consent, document tests, solvency and warnings, wherever the engine returns them. Family loans, capital, hedge and sealed-bid sheets show key figures only.

Uncontrolled, chapter 11, dead and unknown companies each get their own page. A company in a pending deal shows a notice, with the frozen actions disabled.

## Since the engine fixes
- A missed maturity says that principal has no grace period; a missed coupon that thirty days have started.
- `room()` now also finds the most that passes the solvency test. "Special dividend" and the Cash tab no longer offer money that would be refused, and say what to do first.
- "Within reach" is `biddable`, so debt called by the change of control is counted.

## Verified
- **Actions**: 35 flows tapped on an iPhone profile. All succeeded, audit clean, no console errors. I re-ran only 4 of them after the last layout tweaks.
- **Layout**: no page overflow and no control under 34 px at 390 and 360. Viewed at 390, 360, 720, 1024 and 1440 px. Not every tab and sheet was seen in both themes.
- **Focus**: a focused slider keeps focus and value while the clock runs at full speed.
- **Soak**: every tab rendered through 910 days in 3 worlds with no exceptions, NaN or undefined.
- **Render time**: about 0.5-1.3 ms warm, up to 6 ms on the weekly refresh. The bust world reached 11 ms on Run it, with another test running alongside.

## Bugs and requests
1. **kit `morph()`**: when a chart gains a legend, the bare chart div becomes a wrapper but keeps its old inline height and `__chart`. The legend and labels then overlap what follows. Fix: clear both when `a.__chart && !b.__chart`. I worked around it with keys.
2. **kit `check()` with a `term()` in the label**: tapping the term opens the codex instead of ticking the box. I keep terms out of labels.
3. **`app.css`, 821-1180 px**: `.w5` spans 6 and `.w7` spans 12, which leaves a hole in 5+7 rows. I override it for this screen only.
4. **`app.css` `.head .sub`**: its max-width lets it sit beside the h1 on wide screens when there is no action row.
5. **`docs/api/manage.md`**: worth adding that `ctrl` becomes null on filing, so a majority-owned chapter 11 company drops out of `groupOf`. I list those separately.
6. **manage.js `previewPolicy` copy**: "1 tranche ... fall due" should be "falls".
7. **manage.js `mg.bid`**: has no preview. I show fair value from `segMV` and check funds in the UI.

## Known gaps
- "Dividends received" is approximate: dividends paid since control, at today's stake.
- The lawsuit button goes to the Court screen. Change it if the docket ends up elsewhere.
- "Buy out the rest" and "Take over a company" link to the Deal Room.
- "Open the full report" calls `G.go('reports','empire')`, which assumes Reports takes a report id as its param.

## Added in the play-through round
- New instructions that move the regular dividend show the old and new amount and what the shares should do tomorrow (`previewPolicy().dividend`).
- Run it opens with what cuts would still find. "Stop cutting when no overhead is left" is on by default, and the Fix and Prepare for sale presets use it.
- Cuts that carry on after the overheads are gone raise an issue with one button, Stop the cuts.
- Portfolio has Sell the company (`deal.shop`), and Overview suggests it after a year when somebody could pay.
