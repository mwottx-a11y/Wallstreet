**LIABILITY LAB: finished.** I wrote one file, `/home/user/Wallstreet/js/ui/screens/lmt.js` (about 149 KB). Most of it is already in your commit 210f96f. Two later CSS lines are still uncommitted: floor-label tags at 360 px and the value-column width.

`nav` is "Liability lab". `count(S)` is the number of live deals where the player's paper is asked and unanswered, plus rival offers open at a company the player runs. It costs about 0.02 ms. `extra` in `G.go('lmt', id, extra)` may be a kind string or `{tab, kind, src}`. The param may also be a deal id. The file also exports `seatSheet(coId, clsId, goal)`.

## Since the review round
- `pactWarn(S, coId, me, what)` returns a sentence when signing, taking a seat or leading a deal would break a cooperation agreement, or null. The seat, sign and launch sheets and the letters use it.
- `trialView(d, {settle, leads})`: with `leads:false` the settlement row reads "If it is settled", because somebody else decides.
- `outcome(l)` colours a ruling by the player's side: an unwinding is good news to a plaintiff.
- A deal that began since the last visit opens the page on its count.
- "Cash lasts" leaves maturities out and stops counting at five years.

## Views

**No param**
- **Live fights:** the hottest deal as a board with a votes meter, other solicitations, recent outcomes, pending suits and cooperation agreements.
- **Loose documents:** ranked by default odds times what the documents allow, with a one-line reason, best move, room, and cost to block. Can be filtered by deal kind.
- **Yours:** borrowers you run and paper you hold.
- **Eight ways:** eight before/after diagrams with needs, stopped by, who pays, codex links, and how many companies each is open at today.

**With a company id**
- **The count** (only while a deal is live):
  - Tracker with days left, threshold bars per class, signatures, terms and log.
  - Your choice: sign, stay out or fails, each with its value.
  - Actions: sweeten, withdraw, join, organise lenders, compare a rival.
- **Document:** marked-up clauses grouped as gaps, sizes and protections, each with a plain-English line and the deals it allows in dollars.
- **Structure:**
  - Before and after floors, swiped or toggled on a phone and side by side on desktop. Second claims are hatched, silos sit "outside the wall", and there is a panel explaining a double-dip.
  - A company-value slider re-runs the engine's `waterfall()`. Its three marked points matched the engine's recoveries exactly in 12,621 comparisons.
  - "Who gains, who pays" sums to zero to rounding in 4,255 cases, plus a chart of gain or loss at every value.
- **Design:** kind cards with status and reason, sliders for every term in the spec, an invitation list and live results.
- **Votes:** each holder with face, lean, in/out/no-deal cents, quote and pact, plus sweetener sliders.
- **Your side / Your seat:** positions, what could be done to you, the cost to lead, block or rule, pacts, forbearance and suing.
- **History:** outcomes, transfers, suits and logs.

## Tested
- **Actions:** each was clicked or tapped at least once in the browser and succeeded. These were launch, propose, sweeten, withdraw, sign, decline, join, pact (form, sign, leave), sue, join an existing suit, switch to a rival, forbear, buy a seat, and buyback.
- **Layout:** I took screenshots at 390, 360, 720 and 1440 px in light and dark, over more than three rounds. Not every tab and sheet was shot in every combination: 360 px covers a subset, and 720 px was light only. The audit on the shots taken found no console errors, no overflow, and no control under 34 px on phones.
- **Behaviour:** a focused slider keeps focus while the clock runs, and the back gesture closes sheets.
- **States checked:** chapter 11, dead, private, no debt, acting as a company, and no cash.
- **Render time here:** under 1.2 ms cached and 2–3 ms on a new day. The loose-documents scan takes 11 ms, weekly when paused and less often while the clock runs.

## Engine requests (all worked around locally)
1. **`lmt.js` odds ignore signatures.** `L.odds` is recomputed weekly from scratch, so a deal with 68% signed showed 2%. I compute live odds from the signatures in hand. The sweeten toast still quotes the engine's figure.
2. **`lmt.js` register lags.** Someone who buys paper after launch is missing from `L.tbl` until the weekly refresh, so `lmt.vote` and `lmt.join` refuse them. The screen explains the delay. Refreshing inside those two actions would fix it.
3. **`L.have` is wrong on launch day.** It holds the expected share, not the signed one.
4. **Buyback previews omit adviser cost.** `proceeds.advisers` is 0 although the fee is charged.
5. **Silo names can repeat the company name**, for example "Cordova Cordova Salmon Holdings".

## Kit requests
1. **`h({html})` parses its string on every render.** Ten portraits are about 370 KB each time. I use a small `<cl-art>` element that parses only when attached. Doing this in the kit would help every screen that shows faces.
2. **Chart axes with `xf: 'money'`** pass the point index as the decimals argument, giving labels like "$1.85901238220903bn".
3. **`.row.acts` directly inside `.col`** stretches vertically and leaves large gaps. I wrap it in a div.

## Known gaps
- There is no "close now" button, because the engine closes deals itself. The screen says when.
- The pact sheet shows each fund's disposition rather than odds, since the engine has no preview for forming one.
- A swap for equity links to the fulcrum-security entry, because the codex has no debt-for-equity entry.
