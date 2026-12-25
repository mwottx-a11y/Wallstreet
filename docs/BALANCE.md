# Balance

What each way of making money pays, how that was measured, which levers set it, and what is still off. Every figure comes from
scripted players. A person who reads the previews should do better than a script, and one who does not should do worse.

## The table

Yearly return, then the same less the index in the same run: the median over seeds, with the lowest and highest in brackets.

**Partner, Present day, eight years.** "Before" is the old engine with the first scripts, seeds b1 to b5 (run `base0`). "After" is the engine once raiding, the screens and
the flood had been rebalanced, with the better scripts, seeds e1 to e8, or e1 to e4 where the last column says 4 (run `v23`).

| Player | Before | Over the index | After | Over the index | Worst fall, median | Seeds before, after |
|---|---|---|---|---|---|---|
| Thirty largest stocks, no margin | 12.3% (8 to 14) | +1.1 (-1 to 2) | 10.1% (9 to 12) | +1.0 (-1 to 2) | 23% | 5, 4 |
| Cash, in bills | not run | | 2.7% (2 to 3) | -7.9 (-10 to -2) | 0% | 4 |
| Value screen, by mispricing | 21.2% (20 to 24) | +9.8 (8 to 14) | 12.9% (10 to 14) | +2.7 (1 to 5) | 29% | 5, 8 |
| The same with 1.6 times the money | 27.0% (25 to 30) | +16.6 (15 to 20) | 15.4% (13 to 17) | +4.6 (2 to 8) | 24% | 5, 4 |
| Value screen a player can sort by, EV/EBITDA against the trade | not run | | 8.7% (5 to 11) | +0.5 (-1 to 1) | 26% | 4 |
| Merger arbitrage | 3.7% (3 to 5) | -7.3 (-8 to 0) | 6.5% (5 to 7) | -2.6 (-4 to -2) | 9% | 5, 4 |
| Distressed debt | 2.3% (0 to 7) | -6.8 (-8 to 0) | 15.0% (7 to 18) | +3.0 (-4 to 12) | 47% | 5, 8 |
| Buyouts | 10.5% (1 to 14) | +1.0 (-9 to 2) | 15.8% (9 to 22) | +4.3 (-1 to 8) | 35% | 5, 8 |
| Raider | 5.5% (1 to 16) | -4.5 (-9 to 3) | 19.9% (3 to 35) | +9.4 (-5 to 24) | 37% | 5, 8 |

The scripts changed as well as the engine, so part of the difference is the player. The first scripts were also played once on the later engine (seeds b1 to b5, run `v21`): raider -13.5 over the index,
buyouts -8.8, distressed debt -1.6, arbitrage -3.1, and buying control of a doubtful company to rework its debt -1.1, against -9.8 before.

**Other starts, five years** (run `v20`, a little earlier; same better scripts). Over the index, median and range, by seeds f1 to f5 for After the flood and four each for the rest.

| Player | After the flood, Partner | Present day, Heir | Present day, Associate | Present day, Intern |
|---|---|---|---|---|
| Raider | -9.1 (-10 to 5) | +11.8 (-1 to 20) | +11.1 (0 to 13) | not run |
| Buyouts | +6.3 (-4 to 15) | +7.1 (-1 to 14) | -0.7 (-2 to 18) | not run |
| Distressed debt | +7.6 (-1 to 12) | -4.3 (-7 to -4) | +13.7 (9 to 26) | +11.7 (-13 to 22) |
| Value screen, by mispricing | +0.5 (-2 to 7) | +3.6 (0 to 6) | +2.9 (2 to 8) | +8.3 (4 to 15) |
| Merger arbitrage | -10.2 (-14 to -4) | not run | not run | not run |
| Thirty largest stocks | +1.8 (1 to 4) | not run | not run | not run |

**The engine as merged** (run `m24`: raiding, pricing that looks ahead, court and deals together, before default swaps carried the toll and before projections caught up slack after a crash). Same scripts, Partner, Present day, eight years,
seeds e1 to e6, or e1 to e4 where marked.

| Player | A year | Over the index | Worst fall, median |
|---|---|---|---|
| Raider | 18.9% (8 to 24) | +5.8 (-4 to 16) | 37% |
| Distressed debt | 15.3% (11 to 22) | +3.4 (-1 to 15) | 55% |
| Value screen, by mispricing | 10.8% (7 to 17) | +1.6 (0 to 4) | 25% |
| Buyouts | 16.1% (0 to 23) | +0.6 (-6 to 15) | 32% |
| Value screen with 1.6 times the money (4) | 18.1% (13 to 20) | +6.5 (5 to 9) | 43% |
| Thirty largest stocks (4) | 10.9% (9 to 13) | +1.0 (-3 to 3) | 36% |
| Merger arbitrage (4) | 5.9% (5 to 7) | -3.7 (-12 to 2) | 8% |

That is the same picture as `v23` within the noise: nothing beats the index by more than ten points on the median, and the raider and the borrowed value screen lead. The books balanced in every run.

**Fresh seeds on the final engine** (commit a6d0a95). Seeds k1 to k6 and m1 to m4 had never been played while anything was tuned, and nothing was changed after seeing them except the odds quoted on a buyout, which were wrong
(see "Still off"); all 58 games were then played again. Same scripts, Partner. Median, with the lowest and highest in brackets. These are the figures to rely on.

| Player | Start, years, seeds | A year | Over the index | Worst fall |
|---|---|---|---|---|
| Raider | Present day, 8, six | 18.6% (4 to 23) | +7.1 (-4 to 14) | 36% (26 to 52) |
| Value screen with 1.6 times the money | same | 18.2% (9 to 21) | +6.7 (0 to 12) | 34% (22 to 49) |
| Distressed debt | same | 14.2% (7 to 24) | +4.3 (-1 to 13) | 40% (34 to 58) |
| Buyouts | same | 12.8% (8 to 19) | +1.8 (-5 to 4) | 38% (19 to 57) |
| Value screen, by mispricing | same | 13.7% (12 to 17) | +1.5 (-1 to 4) | 18% (12 to 28) |
| Thirty largest stocks | same | 12.0% (8 to 13) | +0.5 (-2 to 3) | 31% (19 to 50) |
| Merger arbitrage | same | 7.1% (6 to 8) | -5.1 (-10 to -1) | 9% (8 to 12) |
| Raider | After the flood, 5, four | 27.4% (16 to 34) | +8.8 (0 to 18) | 32% (25 to 39) |
| Distressed debt | same | 18.3% (16 to 28) | +3.8 (3 to 12) | 40% (26 to 64) |
| Thirty largest stocks | same | 20.9% (14 to 23) | +2.7 (1 to 5) | 33% (28 to 49) |
| Buyouts | same | 20.1% (10 to 23) | +0.4 (-11 to 7) | 40% (29 to 43) |

What was wanted, and what came of it:

- **Nothing should beat the index by 15 points on the median.** Met: the most is 9. One raider's run in ten beat it by more, by 18.
- **Raiding should beat the index, and be the best thing to do.** It beats it, in eight runs of ten. It is the best by a hair only: a value screen bought with borrowed money is within half a point
  in the present day, for four orders a year. That screen sorts by the engine's own view of mispricing, which no page shows, so it is an upper limit.
- **Buyouts should be worth the trouble.** Missed. They match the index within the noise in both starts, and fall further on the way. In the runs above on seeds e1 to e8 they looked better (+0.6 to +4.3).
- **Arbitrage should pay for its safety.** It falls by 9% at the worst and earns 7%. That is well over bills and well under the index, for want of deals.

The books balanced in all 58 games.

## How it was measured

- **Runs.** A new game per seed, the player's account started as the difficulty gives it, tax and margin interest paid, answers to
  letters scripted. Partner, Present day, eight years unless the table says otherwise. The last column counts seeds.
- **Against the index.** "Over the index" is the player's yearly return less that of `S.idx` *in the same run*, and the figure is the
  median over seeds. Two runs from one seed part company within days, because the world reacts to the player, so comparing a strategy
  with an index basket from another run only adds noise. One run says very little: a raider's result varies by about ten points a year
  either way.
- **Before** is the code as this work began, played by the first scripts. **After** is played by better ones, which matters most
  for raiding and buyouts. On the old engine the better raider would have had nothing to cut and nobody to sell to.
- **The players.** They use only what a screen shows. The *raider* looks for overheads above the trade's, parts worth more than the
  whole, and a price under what bankers call fair; tenders for 51% at the premium with the best trade of odds against cost; cuts until
  the overheads are gone and then stops; replaces a poor chief executive; sells divisions that fetch more than they contribute; pays
  itself what is spare; and puts the company up for sale after about two years. The *buyout* player does the same with the whole
  company and the lenders' money, two deals at a time. *Distressed* buys paper under 90 cents that yields more than its likely losses,
  at most 9% of its money in one name, with a little margin. *Arbitrage* buys agreed deals, up to 30% in one and 9% of any company.
  The *value screen* holds the twenty cheapest of all listed companies by the engine's own view of mispricing, reset each quarter.
  That is better than any column a player can sort by, so it is an upper limit; the visible one (EV/EBITDA against the industry) is
  in the table too.

## The levers

Each is something that happens in life, and that the player can see before deciding.

| Lever | Where | What it does |
|---|---|---|
| **Overheads** | `OVERHEAD`, `fatStep`, `runMargin` in company.js; `overheads()` in manage.js | Every company carries some cost a lean operator would not: about 12% of its trade's normal margin, from nothing to 40%. It depends on the chief executive, the number of divisions and the house. Cutting removes it at a rate, costs 80 cents of severance per dollar of yearly saving, and most of the saving stays when the cutting stops. It creeps back slowly. Cuts that find no overhead come out of quality. A cut used to be a temporary margin that vanished with the programme. |
| **Chief executives** | `fatNorm`, `SKILL` | An able one drifts the company towards lower overheads without a programme; a poor one towards higher. This is most of what a change at the top is worth. |
| **Selling the company** | `deal.shop`, `previewShop` in deals.js | A controller can hire a bank. Trade buyers and financiers who want it and can pay are asked, and one may write: 26% to 46% over the market, or over its value if it is private, and six points less from a financier. Never far past what bankers call fair. It was 20% to 38%. Buyers can read a register: the premium grows from a tenth of that to all of it over the first year and a half. Buying from the public just before a sale is self-dealing and is treated as such. |
| **Rival bidders** | `nerve`, `gatecrash` in ai.js | Each financier who could afford to top the player's bid does so with a chance of about 8%, not 15%. A higher premium puts it beyond more of them. |
| **Odds on a bid** | `dealOdds`, `crowd`, `resist`, `counts`, `refused` in deals.js | The odds count what a refusing board does next (a rights plan, a white knight), who might top the bid, by the bidders' own test, and the three extensions a tender gets, at each of which a board that refuses a majority is likelier to give way. Before any of it, tenders quoted at 72% succeeded 35% of the time; before the extensions were counted, tenders quoted at 49% succeeded 80%. |
| **News about growth** | `OUTLOOK`, `outlookDaily` in company.js; `growX` in valuation.js | Most of a stock's own movement is now news about expected growth. The price moves the same day and the revenue follows over the next few years, so a low multiple is mostly deserved. |
| **Results** | `unbooked` in valuation.js | A quarter's cash is in the price as it is earned. It used to arrive on the day of the report, worth 2% to whoever had bought the night before. See "Results day" below. |
| **Mispricing** | `TAPE` in market.js | What is left over, sentiment and order flow, is under a third of what it was at first. A gap between price and worth takes two years to halve; it used to take seventeen months. The value screen lives on it, and pays about 7% of its money a year in trading costs to do so. |
| **Being listed** | `LISTED`, `listing`, `borne`, `relist` in company.js; `offExchange` in manage.js | Every listed company pays auditors, the exchange, directors’ insurance and people to talk to analysts: 3% of its trade’s normal margin up to $200m of revenue, and a falling share after that. That is about $0.5m a year at $100m of revenue, $2m at a billion and $5m at ten. Whoever buys the whole company stops paying as the contracts run out. A flotation starts it again on the first day, and buyers price it in. The bid sheet, the buyout model, the flotation sheet and Empire all say how much it is. |
| **The toll on doubtful paper** | `TOLL`, `toll` in valuation.js | Most funds may not hold paper once default looks likely, so the few who can are paid up to 14% a year on top of the risk, in proportion to what could be lost. New senior money that would be paid in full pays almost none of it, which is what makes leading a rescue worth more than watching one. Default swaps carry the same toll (`premium` in derivs.js), converted from what a bond costs to the hundred a swap insures. |
| **Merger spreads** | `ARB`, `hope` in deals.js; `pinned` in market.js | Holders of merger stock ask 8% a year over bills. A stock with an agreed price on it trades with a quarter of the usual impact. Companies propose to each other about twice as often. |
| **The flood** | `scar`, `SCAR` in macro.js and state.js | People want more for owning shares for years after a crash. It starts when the recession ends and fades 15% a year. The opening is less depressed than it was, because the market now looks as if it has some way to go. |
| **Prices look ahead** | `AHEAD`, `ahead`, `soak` in valuation.js | Commodities, slack and shocks to a trade are mostly in the price on the day, and in the accounts over the year. See "How prices answer" below. |

Everything that projects uses the same functions: `opsWeekly` in company.js, `project()` in manage.js, and the pro forma and the
simulation in forecast.js. `test/balance.test.mjs` checks them against runs of the engine, along with the levers themselves.
Saves from before this change load: a company without an overhead figure is given the ordinary one.

## Results day

Return on the day a company reports, dividend included, less the index, over every listed company without a deal on it:

| Start, seeds, years | Before | Now |
|---|---|---|
| Present day, t1 and t2, two years | +1.99% | +0.06% (4,147 reports) |
| Present day, five fresh seeds, two years | | -0.02% (10,459) |
| After the flood, f56 and f57, two years | | -0.29% (4,105) |

Beats of more than 2% still add 7.8% and misses take 6.7%. Heavily indebted companies lose a little on the day on average, because spare
cash goes to lenders at par and the shares are an option on what is left. The player who buys the night before and sells the night after, shares only,
made 97% to 163% a year as an Intern. Now he loses 26% and 53% (Present day, k1 and k2), 53% (After the flood, f3), and as a Partner with
half as much again on margin 35% and nothing (f1, f2). Capital spending is charged by the week in which it was ordered, so a policy changed on the eve of the close
no longer sets the bill for the quarter. A company's routine buyback is worked through the quarter and does not lift the shares the day it reports.

## Trying to break it

Each of these was scripted and played for four to eight years. None beat the index by 15 points on the median.

| Idea | Over the index | Why it fails |
|---|---|---|
| Creep to 51% through a patient broker, then run and sell the company | -3 (5 seeds) | Every 13D lifts the price, and half the campaigns stall short of control |
| The same, without running it: collect the sale premium alone | -11 (5) | The premium does not pay for eighteen months of a badly run company |
| The value screen with 1.9 times the money | +11 (3) | The best of them. A third of it goes in a bad year |
| Distressed debt with 1.8 times the money | +5 (3) | Loses more than half at the worst |
| Arbitrage with 1.6 times the money | -8 (3) | Too few deals to fill the book |
| Lead one rescue loan after another | -13 (3); after the flood -9 (2) | Each pays, but few boards accept, and the money waits |
| Sell default protection on doubtful names | -4 (3); after the flood +8 (3) | Paid like owning the bonds, and loses half or more on the way, up to nine tenths |
| Own the bond and the protection on it | -7 (3); after the flood -16 (3) | The swap carries the bond's toll, so what is left is the liquidity premium |

The scripts from the earlier review stay dead on this engine: `block2` finds no profit in forty companies, `tender2` loses about 7%, `gov1` loses 3%,
`coupon3` and `cds3` are ruinous, `park2` earns the bill rate, and `selfmerge` cannot get control at once, and if handed it draws a suit for twice what it
took. `block1` had found no flip in 160 trading days when it was stopped for time.

`corner3` led to a hole nobody had listed. Its corners lose: the median of eight worlds kept 13% of its money after a year. But the same
script stopped just *below* a corner, at 38% of nine contracts with calls bought first, turned one into 7.4 on average, and four worlds in eight made more than
eleven times their money. Commodity contracts settle in cash, so a group that pushed a price up never had to sell anything back, and cutting the order into slices made
the push cheap: 38% of a front contract in 25 slices earned 88% of its margin in twelve days (plus or minus 6). Now the push depends on the group's net share of
open interest, options included, and a trade pays for what it adds to everything the group holds (`walk` in derivs.js). The same 25 slices earn 2%, plus
or minus 6; calls and futures together lose 1.7% of net worth a cycle, plus or minus 1.7, where they made 4.7%. Whoever cornered a market also takes no side in the way down.

**Pushing up what you hold.** The second review found the same hole in shares. Swaps and options were priced as if each were the first trade of the day, so forty swaps moved a stock six times as far as one order for
the lot; what the player bought was forgotten overnight, so a little every day for fifty days moved it by a tenth; and each block printed its whole premium, so forty blocks of ten shares lifted a price by two thirds.
Shares held beside any of them were then sold into the lift. Now everything adds to one tally per stock, the player's own fades by a tenth a day instead of vanishing (other traders' is still the day's), and on the
way out buyers look through what the group's later trading did for what it already held (`co.mem`, `depth`, `traded` and `printed` in market.js).

Measured in a world without dice, where the price moves with order flow and nothing else: a stake of twenty days' volume, about a tenth of the company, sold in one order. What each trick adds to what the stake
fetches, in per cent of it, over just selling (which costs 4.2). The median of six companies.

| Trick | Before | Now |
|---|---|---|
| A market order for 15% of a day's volume every day for fifty days | +10.3 | -3.3 |
| The same, each day's shares worked out again through a broker | +8.8 | -0.2 |
| Twenty swaps on a fifth of the stake, delivered | +7.2 | -1.7 |
| 300 one-lot calls, sold back in one order | +2.8 | 0.0 |
| Forty blocks of ten shares, bought from a sponsor | +70 | -0.1 |
| Puts bought on the last day and exercised, instead of selling | +2.1 | 0.0 |
| Calls on fifteen days' volume, and four days' volume bought the day before they expire | +1.4 | -0.4 |
| Buying 5% more just before selling it all | +0.5 | -0.4 |

With dice, the reviewers' scripts against the same scripts without the trick: twenty swaps a round, six rounds, trail by 5 to 16 points in thirty days (nine seeds of nine, four of them fresh); one-lot calls trail
by about 1 in fifteen days (four of four); the daily orders return a median 11.9 points under the index in fifty days, against 1.1 under without them (twelve seeds). Puts written before one's own bid,
which made 2% to 5% in 66 days, return 0.4% on the median of nine seeds (-0.4 to +1.0), less than the 0.6% the same money earns doing nothing.
A position bought in one order and sold in one costs what it did to the last cent, whatever its size and however long it is held; bought over five days and sold after a quarter, 4% more than it did.

## How prices answer to commodities and rates

A price used to wait for the accounts. Crude up 40% did nothing to an explorer on the day and lifted it by a third over the next half year, so anybody who read the commodity page could buy the drift. Now the market
pays at once for `AHEAD.now` (60%) of what is on its way to margins from commodities, slack and shocks to a trade, and for the rest as the accounts take it in. It does not take a commodity's price for permanent
either: `lasting` pays for between 52% (gas) and 76% (gold) of a move, less for the ones that come back quickly. The rules are `tide`, `push`, `soak` and `ahead` in valuation.js, and every projection runs on them.

Measured with twins: two copies of a world, one shocked on the first morning, both run for half a year on the same dice. Median change in price against the twin, companies with one division, days 1, 20, 65 and 130.
Before is the engine as this work began, four seeds; now is twelve seeds (lk1 to lk12). Past day one the twins' dice drift apart, and the later columns are good to about 2 to 5 points, and 3 to 9 at day 130.

| Shock on day one | Trade | Before: 1, 20, 65, 130 | Now: 1, 20, 65, 130 | Expected path: 1, 65, 260 | Day one as a share of day 65 |
|---|---|---|---|---|---|
| Crude +40% | Explorers | 0, +10, +19, +32 | +19, +18, +19, +16 | +13, +16, +15 | 80% |
| | Airlines | 0, -12, -25, -33 | -21, -25, -32, -29 | -16, -19, -17 | 83% |
| | Chemicals | | -7, -7, -4, -8 | -5, -6, -5 | 83% |
| | Pipelines | | -6, -5, -5, -12 | -5, -6, -7 | 84% |
| Copper +40% | Miners | | +8, +8, +10, +8 | +8, +9, +10 | 82% |
| | Car makers | | -4, -5, -7, -8 | -3, -4, -4 | 83% |
| Gas +60% | Chemicals | | -10, -9, -8, -12 | -7, -7, -5 | 95% |
| | Packaging | | -8, -7, -9, -15 | -8, -8, -6 | 91% |
| | Utilities | | -4, -4, -4, -10 | -4, -4, -2 | 98% |
| Long rates +1 point (0.86 on the ten-year) | Pipelines | | -12, -11, -8, -15 | -12, -10, -4 | all of it |
| | Builders | | -12, -11, -9, -9 | -12, -10, -4 | all of it |
| | Telecoms | -15 on day one | -12, -9, -7, -9 | -10, -8, -3 | all of it |
| | Real estate | -13 on day one | -10, -12, -11, -6 | -11, -8, -4 | all of it |
| | Utilities | -32 on day one | -8, -9, -8, -7 | -8, -6, -3 | all of it |
| | Banks | | +4, +3, +5, +3 | +4, +3, +2 | all of it |
| A scare: appetite for shares down 20 points | The index | | -19, -17, -13, -10 | | all of it |
| | Casinos | -47 on day one | -35, -27, -22, -7 | -31, -21, -6 | all of it |
| | Banks | -23 on day one | -25, -25, -19, -16 | -26, -17, -5 | all of it |
| | Utilities | -27 on day one | -13, -9, -12, -6 | -11, -7, -2 | all of it |
| | Drug makers | -13 on day one | -12, -11, -8, -2 | -13, -9, -2 | all of it |

The expected path has no dice in it: the engine's own projection from the shocked world against the one from the calm world, four seeds, companies whose market-implied default odds are under 8%. It is the better guide to the drift.
The twins include the indebted, which is why their airlines fall further.
No trade loses more than an eighth of its price to a point on long rates, and in a scare a utility falls less than the market, which it used not to. Wider credit spreads alone (up by four fifths) move no trade's shares by more than the dice do: they reach a company when it next borrows.

**Does chasing it still pay?** Every ten days, for each commodity that has moved 5% in a month, buy what it helps, sell what it hurts, and hold for a quarter. Over three years a world, before commissions and spreads, the names picked beat the median stock by
2.0% a quarter before (plus or minus 0.3, eight seeds, 3,500 signals), and by 0.15% now (plus or minus 0.25, twelve seeds, 5,300 signals). That is nothing. What is left on the expected path, about three points on an explorer after crude has jumped by 40%, is less than an ordinary month's noise in the share.

## Lasting impact of worked orders

`WORKED` = .16 in market.js: an order spread through the day by a patient broker leaves behind 16% of the pressure a block would. A round trip was priced
against the same world without the trader, fourteen companies at a time. Buying 4.5% of a company at half the volume and working out of it costs
4.4% of the money; at a fifth of the volume, 6.0%; buying 30% and working out, 9.7%. Dumping at the end instead costs 3.9%, and selling the block to a
sponsor or a rival 5.4%, or 26% for the 30% stake. The buyer lifts the price by one to three per cent and cannot get out at it. The figure can stay.

Measured again now that the player's own trading is remembered overnight, on 38 to 56 companies in four worlds: 3.8% at half the volume (plus or minus 0.9), 5.3% at a fifth (1.6), and 9.0% for the 30% stake (2.7).
Twins drift apart, hence the margins. A world without dice is a better ruler: there, buying 10% of a company at a fifth of the volume costs 2.9% of the money against 2.8% before, and working in and straight out of 4.5% to 30% costs 6% to 10%
more than it did (4.1% against 3.9% for 10% at a fifth). Several orders for the same shares now split a day's volume between them; ten used to trade ten times it.

## Still off

- **The figures are noisy.** Five to eight seeds put a median within about four points of the truth. Differences of two points between two versions mean nothing.
- **Small money does better in distress.** An Associate or an Intern has no trouble getting filled, and the distressed script beats the index by 12 to 14 points a year there, falling by half on
  the way. That is how it works in life. It is close to the limit set for this exercise.
- **A Heir's raider** beats the index by about 12 points over five years. Rivals are weaker at that setting and more companies are within reach.
- **Raiding after the flood**, on the merged engine, beat the index by 7 points a year on the median of eight five-year runs (from -10 to +24). It trailed by nine before. The first script, which looks at price and odds
  alone, trails by 8 (six runs); the same script minding what the bid sheet says about earning the premium back trails by 3. No fault in the engine is behind that. Each bid costs the premium, about a
  third of the money it ties up, on the day it closes, and the most indebted of the small companies it buys fall twice as far as the index while the recession lasts. No margin call came in any of the twelve runs. The
  sheet shows what net worth will be the day after, what could earn the premium back, and how far the shares fall when the index falls a fifth.
- **Buyouts pay no more than the index.** On the fresh seeds, +1.8 a year in the present day and +0.4 after the flood. Why was not looked into.
- **A borrowed value screen does nearly as well as raiding,** though by a column no page shows. The one a player can sort by, EV/EBITDA against the trade, was worth half a point without borrowing.
- **The flood is two-faced.** Three-year index returns come out near zero or near fifteen, seldom between, depending on when the recession ends.
- **Arbitrage is short of deals.** About eight a year clear the test, so three quarters of the money sits in bills.
- **The first scripts are punished harder.** A raider who bids hostile, raises to 55% if that is what it takes, and never stops cutting now loses about 5% a year. The previews say so before each step.
- **Odds on a bid** were checked against 384 scripted tenders in eleven worlds, left alone after launch: quoted 32% closed 31%, 53% closed 57%, 70% closed 76%, 86% closed 84%, 97% closed 98%.
  Under a fifth the quote is too low (13% against four in eight).
  Buyouts had been checked on 252 bids in young worlds and looked right, but 1,600 bids in worlds up to ten years old closed 5 points less often than quoted, and 12 points less around 45%. Nearly one agreed buyout in five was topped
  by a rival, and the odds allowed for one in sixteen. With that corrected, 336 buyouts in six fresh worlds, from two months to six years old: quoted 37% closed 35%, 51% closed 53%, 70% closed 73%, 87% closed 87%.
  Bids the scripts choose for themselves still close less often than quoted: raiders 62% against 67% over 207 bids on the fresh seeds, buyouts 49% against 55% over 193. They pick the companies where the quote is kindest. In 120 tenders for the cheapest companies in worlds three to four years old, 75% closed against 75%.
- **Odds on a raise over a rival** used to leave that rival out: raises quoted at 95% closed 71% of the time. `comeback` in deals.js now counts it: when a topped bidder is asked, how its reserve is drawn (not the one it has), and whether a board
  that has signed with it will look at the new price before it leaves. Counted over 1,580 scripted raises at 2 to 14% over the rival, left alone afterwards, in three settings and at three levels: quoted 13% closed 13%, 29% closed 32%, 51% closed 56%,
  71% closed 72%, 86% closed 87%, 97% closed 97%. Two thirds of those carry the quotes of slightly earlier versions of the formula. The last 450, on seeds not used before, carry the final one: 13% closed 10%, 30% closed 25%, 52% closed 59%,
  73% closed 82%, 86% closed 90%, 96% closed 96%, with 28 to 39 raises in each of the three middle bands, so those are good to about 8 points.
  With all of the second round joined, 306 more on fresh seeds (Present day as Partner, After the flood as Associate): 12% closed 7%, 30% closed 25%, 51% closed 63%, 71% closed 83%, 86% closed 82%, 97% closed 94%. Between 60% and 80% the quote
  has now been about ten points too low twice running, on 85 raises. Few of those are topped again, so it is the ordinary odds of a bid that are careful there and not the rival. Left alone.
- **After the flood, lending at a fixed rate for two years is paid a little too well.** The curve expects the central bank to go back to its neutral rate at 45% a year, and the bank's own rule keeps it near nothing for longer. Receiving two-year
  fixed earned 1.2% a year over the floating leg on twelve fresh five-year paths (Sharpe 1.3, worst quarter -1.0%), and 1.8% on the six worlds first looked at. The margin is 1.35% of the notional, which is about right for the
  contract, so it can be done in size. Played as Partner with fifteen times net worth, renewed every quarter for four years: a median +5.9 points a year over the index on nine seeds (-6.0 to +15.9), falling by up to 24%. On the joined engine, five seeds: -10.4 to +5.6, median -6.3. In the Present
  day it earns nothing (0.0% to 0.4% a year). Left alone, because the fix moves the ten-year yield by more than half a point, and with it every share price and the Lab's copy of the curve.
- **Commodity futures believe too much of a move.** `futPx` keeps 45% of a deviation from the cost curve for ever, and the spot price gives all of it back. One-year contracts bought with the spot price more than 0.4 (log) under its curve
  settled 12% (After the flood) and 20% (Present day) above what was paid, and those bought as far over it 5% and 8% below, on 24 fresh paths. The commodity page and the Lab show the model's median beside the futures price, and the median
  is the better forecast. Played as Partner for five years on that signal: -0.7 to +8.6 points a year over the index on five seeds, median +4.6, falling by 27% to 49%. The same five
  names on the joined engine, which are other worlds: +4.6 to +11.2, median +7.1, falling by 17% to 32%. That is as good as raiding and less work, so it is the first thing to look at when balance is next opened. Changing it means
  changing `futPx`, the commodity branch of `surface()`, `fut()` in the Lab and `AHEAD.perm` together, or shares and futures will disagree about the same barrel.
- **Two small discounts for the patient are left.** Selling a little of a stock just before buying a lot of it saves 0.7% of the price on a stake of twenty days' volume, and writing deep puts that settle in shares gets the same stake 1.1%
  cheaper than one market order. Both were there before, and working the order saves as much.
- Not measured: options beyond the tricks above, commodities and rates beyond the two signals above, start-ups, and running a listed group for its own sake.
