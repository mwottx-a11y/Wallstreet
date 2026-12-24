Both files are finished: `/home/user/Wallstreet/js/ui/screens/stocks.js` and `/home/user/Wallstreet/js/ui/parts.js`. I edited nothing else and ran no git writes. Server 8101 is stopped.

## Stocks
`G.go('stocks', 'map' | 'screener' | 'movers' | 'industries' | 'watch' | <preset id>)` opens a view directly.

- **Map**
  - Three ideas (Cheap, Worth more in pieces, In trouble), each with a computed plain-English reason. "Three more" rotates them, and "All N like it" opens the matching screen.
  - Below that are breadth, the market map (day, quarter, year), and sector bars that zoom the map.
  - On a phone I draw my own tile map: the largest 60 names, or 48 inside a sector. Sizes are compressed so tiles are tappable, and the smallest tiles carry no ticker. Your brief said about 90, but at that count many tiles were too small to tap or label. Desktop uses the true-scale treemap with every name.
  - Tapping the index figure opens an index sheet.
- **Screener**
  - 15 preset chips with one-line blurbs, and removable, editable condition chips.
  - The add-condition sheet has a slider over the actual market distribution, a histogram and a live count.
  - Column choice, a universe picker (including any industry), and an empty state that names the strictest condition and offers to remove it.
- **Movers**: up, down, busy, highs, lows and shorted, over five periods. The latest headline is shown as the reason.
- **Industries**: a scatter of multiple against usual level and price change, plus a list of 32. Tapping one shows what is moving it, its chart against the index, its companies, and "Screen these".
- **Watchlist**: holdings across the whole group, working orders with cancel, the watch list, and upcoming results and drug trials.

## parts.js
Every existing export still works.

- **`stockTicket(co, side, {as, q, route, from})`**
  - Four ways to trade, each priced live at the chosen size: at once, over days, from a holder or to a buyer, and by swap.
  - The swap route explains a total return swap, opens one directly, and links to the swaps screen.
  - It has a stake track (5%, 10%, pill, 50%), size chips, gain and tax on sales, and margin borrowing.
  - It warns on 13D, HSR, pill, short-swing profit and insider status.
  - It handles private companies, chapter 11, acting as a company, no cash, and shorting (including worked shorts).
- **`debtTicket`** uses `previewDebt` and shows class-share marks, recovery against price paid, and rate risk. It also handles Treasuries.
- **New exports**: `researchSheet`, `orderList({co, none})`, `peekSheet(co, {list, name, onScreen})`, `nameCell`, `stakeTrack`, `workPath`, `pxLine`, `partsCss`. `asPicker` takes an optional third argument, a company id to leave out.

### What a ticket promises (`test/tickets.test.mjs` holds it to this)
- **At once** quotes the average fill, the bill with commission, and "The screen will say": the price once the order is done, from `previewEq().moved`. Bought on margin, it
  also says how far the share could fall before the broker calls, and warns when that is under 20%.
- **Antitrust.** `previewEq().hsr` splits an order: `q`, `notional` and the rest describe today's part, and the ticket adds what rests, until when, and the filing fee. Blocks, swap delivery and
  exercise are all or nothing, so they are refused with the reason. `hsrNote(S, as, co, H | shares, more?)` writes the note (`H` is the `hsr` field of any engine preview), `hsrFor` gives the hold for a number of
  shares, `fileBtn(S, as, co)` is the "File now, $35k" button (`deal.file`), or null when no filing can be made today, and `hsrAhead` its fee.
- **Pills.** `pillNote(S, as, co, shares)` names the line, the three days to sell back, and the stake and value after the rights flip in. It returns null whenever the board would not object.
- **A bidder's own shares.** While the group's offer is open every way of selling says so and the button is off (`bidLock`). Worked sales wait; `heldUp(S, order)` says why an order is resting.
- **Bonds.** `previewDebt().cost` includes the accrued interest; `accrRow(p)` and `accrNote(p)` show it apart. Treasuries pay daily and carry none. The term lights up once the Codex has an entry
  called `accrued-interest`.
- `goWhere({screen, params})` follows a link written as data (missions, advice): a string is the screen's param, `{co|id}` too, and `{tab}` goes on as the third argument. `poss(name)` is the possessive.
- `workPath` follows the engine's worked orders: a sixth of each day's impact stays in the price (`WORKED`).

The phone's tile map is one tab stop: arrows move between tiles, Enter opens one. Its colours come in two bands, so that text uses `--ink` on the pale one and `--on-up` or `--on-down` on the strong one.

## Checks
- I drove these with taps on phone profiles at 390 and 360 px: `eq.trade` (buy, sell, short, cover), `eq.order`, `eq.cancel`, `block.buy`, `block.sell`, `swp.open`, `debt.trade`, `gov.trade`, `research.buy`, `tip.buy`, `watch.toggle`. All succeeded.
- There were no console errors, no page overflow, and no button, select or input under 34 px. The one exception is the kit's 22 px checkbox, which sits in a 44 px label.
- The one page input (the universe picker) keeps focus while the clock runs. Sheets stop the clock.
- I looked at every tab and the main sheets, with both themes covered on phone and desktop. At 720 px I looked only at dark; light at 720 was run for errors only.
- Render time in this container:

| View | Clock stopped | At speed, average |
|---|---|---|
| Any of the five | up to 1.3 ms | 0.3 to 4.3 ms |
| Map, worst single render | – | 22 ms |

- The 22 ms figure was measured before I cut the idea refresh from weekly to monthly; I did not re-measure.
- I did not run the `test/` suite.

## Engine bugs and requests
1. **Working an order costs more than trading at once.** (Fixed since: `WORKED` in market.js.)
   - Buying 1% of a company at 20% of volume averaged 1.9 to 3.3% over a no-trade twin run, against 1.4 to 1.8% at once. At 5% it was 6.9 to 18%, against 2.8 to 4.0%.
   - Impact is concave in size, and 75% of each day's impact stays in `co.flow`. The codex says the opposite ("lower rates cost less").
   - I measured this just before commit 943d608; the ticket's estimates on current code show the same. Suggest a much smaller lasting impact in `ordersDaily`.
   - Please also export a `previewWork`. My `workPath` copies the .75 and 1/55 constants, and the ticket states the penalty honestly.
2. **Three presets cannot match on day one.** `cheap` needs `growth`, which needs a fifth quarter; `momentum` needs `r1y`, which needs 53 weeks; `busted` needs companies floated since the start. I waive the untestable conditions and say so on screen. `busted` stays empty until enough companies have floated.
3. **Raider quotes in `quoteBlock` sound like refusals.** Lines such as "You're wide. Tighten it up" appear before any offer is made, because `consider` gets no price.
4. **`util.money(999.7)` prints "$1000m"** instead of $1.00bn.

## Kit bugs and requests
1. **`morph` leaves `__chart` on a node it turns into something else**, so a chart gets painted inside an input row. Clear `a.__chart` when `b` has none. I worked around it with keys; sibling screens could hit it when switching tabs.
2. **Toasts cover sheets on phones for about 8 seconds and block taps.** My sheets clear them on opening. Suggest `modal()` does that itself.
3. **`G.act` redraws the page but not an open sheet.** Authors must call `drawModal()` after any action that keeps the sheet open.
4. **The `treemap` tooltip labels `size` as market cap**, so sizes cannot be compressed. That is why the phone has its own tile map.

## Known gaps
- Custom screens last for the session only.
- The swaps screen receives the company id as its param and should preselect it.
- There is no haggling on blocks, because the engine refuses anything short of the asking price.
## Added in the play-through round
- **Opening sizes.** Stock tickets open on 1% of the company (0.5% for a short) and never on more than a tenth (a twentieth) of net worth, or of a company's cash. Bonds use `tenth(S, as, D, slice)`.
- **Shorts** show the lender's fee, by the same rule as `carryDaily`, and the rise from today's price that would bring a margin call.
- **Antitrust.** The part that rests is worked afterwards, and the ticket says over how many days, with a warning when the order would lapse first (130 days).
- `failing(S, c)` gives `[headline, sentence, tone]` for a company in distress, from `defaultState` in ch11.js. Use it instead of `c.dis`: a maturity nobody will refinance sets `dis` 135 days early and is not yet a default.
- `stakeSays(S, c)` gives `[tone, text, button]` for a stake with a clock on it: a tripped pill, an antitrust wait, a 13D. Deals and the company page both use it. `orderList({co})` leaves the name out.
- **Company page**: Your position (shares, debt, derivatives, orders, warnings) follows the price.
- **Desk**: a margin call is at the top, with the cheapest single stock trade that answers it, price impact included. The net worth line starts on the first day of the career; for three weeks the index is drawn alone.
