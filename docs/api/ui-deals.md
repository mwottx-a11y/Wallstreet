DONE. I wrote one file, /home/user/Wallstreet/js/ui/screens/deals.js (495 lines). My server on 8104 is stopped, and I touched nothing else.

## What each view does
**Main page.** The nav badge counts deals that need an answer.
- **In play:** one card per live deal, with the bidder's portrait or seal, target, odds, offer, spread, expected return and days left. A bar places today's price between "if it breaks" and "if it closes". You can buy the target or bid against from the card. An Arbitrage switch shows `riskArb` as a table (our odds against the market's, short the buyer on share deals). Private approaches between strangers stay hidden.
- **Hunt:** five lenses (best ideas, cheap, in pieces, buyouts, undefended), a sentence of reasons per company, an affordability filter and a scatter. The scan holds still while the clock runs and shows its date.
- **Yours:**
  - your bids
  - stakes, with 13D, antitrust and pill status and a cure button
  - working orders, with a stop button
  - defences at your own companies
  - standstills
- **Done:** hit rate, usual premium and an archive with each deal's log.

**`deals/<company>`** is the target's file: value against price, register, six ways in, defences and history. The deal room opens over it on arrival; pass `{way, as}` as `extra` to skip ahead. Dead, chapter 11, private and own companies are handled.

**Deal room** (`openRoom` is exported). It is full screen on a phone, with odds and cash always above Back/Next.
- Tender, merger and buyout run Target, Route, Price, Money, After, Launch.
- Proxy fight, quiet accumulation (with quoted block purchases) and greenmail each have their own shorter run.
- The room keeps its state if you close it.
- The bidder picker sits on the Route step (and on Votes, Size and Demand); it does not appear if you control no company.

**`deals/<deal>`** shows odds, a stage track, tally, board reasons, rivals, terms, agencies and log. The sheets are raise, extend, withdraw, tender or hold out, vote, recommend or reject, defend, and answer the agencies. Proxy fights get a vote bar and a lean for each holder group.

## Since the engine fixes
- **Net worth.** `previewDeal().nwText` is printed on Launch, on After (Returns) and in the raise sheet. Played by hand, a $43.23 merger that promised $229m left $229.4m on the day it closed.
- **Belief.** When `belief` is under 1 the price step repeats the engine's sentence about walking away. The withdraw sheet is `previewDrop`: fee, belief before and after, and its warnings.
- **Hunt.** "Only what you could afford" is `biddable` for every row, once per stamp. With fewer than four rows it adds `cheapestMajority`, which opens the ticket at 50.1%.
- **Quiet accumulation** uses the ticket's `workPath`, `hsrNote` and `pillNote`; "Control" is not offered as a size when a pill is in the way. Blocks held up by antitrust can still be opened, to file.
- **Yours** shows the antitrust wait from `hsrView`, with "File now" once the room left is under 5% of the company.
- The raise button follows `previewDeal().ok`: the preview already lets the lenders resize the loan.
- `G.go('deals', null, {tab: 'play'|'hunt'|'mine'|'done'})` opens a tab.

## Mergers proposed by his own company
- The Deals page has a button for it whenever he runs a listed company.
- `js/ui/merge.js` is the merger room: `openMerge(hisCompany, {tgt, deal, step})`, steps Partner, Kind, Terms, After, Send. It is reached from his company's page and cockpit, from Empire under Grow it, and in one tap from the deal room or the file of any other company (`mergeRow`). Buying the partner hands over to `openRoom(tgt, {as, way: 'merger'})`. With `deal` it reopens a letter that has not been signed.
- The bidder's picker is a row of cards at the head of Target and Route, up to four of them; with more it is a list.
- A deal page with `d.moe` shows ratio, ownership, votes and seats; both meetings are under Votes and board; `acceptSheet` takes the other side's terms. `jilted(d)`: signed once, and their board has gone to a rival; the page then offers Raise the ratio and Other terms.
- For a takeover paid in shares the Money and Launch steps say who would run the result, and Launch folds out his own holders' vote.

## Testing
- **Actions:** 23 action flows, covering every action the screen exposes, were driven with real clicks and passed. Focus also held while the clock ran.
- **Soak:** 420 trading days and 1,976 renders gave no errors, no NaN or undefined text, and no console errors.
- **Layout audit:** no page overflow, and nothing under 34 px, at 390, 360 and 720.
- **Back gesture:** closes the sheet, then leaves the page.
- **Render time here:** repeat renders take 0.3-4 ms. First opens take about 20-60 ms, and the Buyouts lens about 100 ms once per scan.

## Engine and kit issues (not edited)
1. **kit `morph`:** a chart node reused for a non-chart keeps its inline height, which leaves large gaps. I worked around it by giving view containers keys.
2. **Toasts on phones** sit over buttons in open sheets and block taps for 4-8 seconds.
3. **desk.js "Deals in play"** filters on `d.done`, which does not exist, so it leaks unannounced private approaches. It should require `d.announced`, or that the player is involved.
4. **Earnings per share disagree:** `previewDeal().accretion` said -40.3% where `dealmath.merger` said -13.5% for the same bid. I show only `merger` and hide the preview's EPS warning.
5. **`deal.tender {hostile:false}` looks like a free lunch** (from reading the source). It removes the board penalty and the weekly defences, with no cost. I did not expose it.
6. **`fairPx` uses the true run-rate,** and every preview returns it. The "Bankers' fair value" marker therefore gives away some inside information for free. That is a design decision for you.
7. **Requests:**
   - Export `fixFor`, so the remedy sheet can show live numbers. It currently quotes counsel's letter.
   - Export `finOdds`, so the odds breakdown multiplies out.
   - Make preview text say "You" instead of the player's name.
8. **css `.head .sub`** lands beside the h1 on a desktop, because its max-width caps the flex basis.

## Known gaps
- I did not shoot every view in both themes. Phone shots are light at 390 and mostly dark at 360, where the room has only the tender route. At 1440, the lists are mostly light and the room is dark. At 720, light only. The small decision sheets were seen only in light, and 1024 was not checked.
- A 51% tender has no returns model. It shows the mark-down and value ranges instead.
- The odds list shows the main hurdles, not a full product.
- Greenmail offers from a board are still answered in Letters.
## Added in the play-through round
- **What a new owner could do.** The file and the Target step list overheads, parts and a buyer for the whole, each as dollars a share or as the reason there is nothing there. After sets the premium against them (`payback`), and for a 51% bid shows the margin loan and the fall that brings a call. Hunt has a sixth lens, Overheads, and Best ideas ranks on five tests.
- A bid that has been topped no longer shows a spread or odds read from the rival's price, and withdrawing says the stock follows the other offer. A refusal quotes the board's price only when it is above the offer. There is no market-buy button beside your own tender (Rule 14e-5).
