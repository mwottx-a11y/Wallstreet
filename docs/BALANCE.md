# Balance

What each way of making money pays, how that was measured, which levers set it, and what is still off. Every figure comes from
scripted players. A person who reads the previews should do better than a script, and one who does not should do worse.

## The table

@TABLE@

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
| **Selling the company** | `deal.shop`, `previewShop` in deals.js | A controller can hire a bank. Trade buyers and financiers who want it and can pay are asked, and one may write: 20% to 38% over the market, or over its value if it is private. Buyers can read a register: the premium grows from a tenth of that to all of it over the first year and a half. Buying from the public just before a sale is self-dealing and is treated as such. |
| **Rival bidders** | `nerve`, `gatecrash` in ai.js | Each financier who could afford to top the player's bid does so with a chance of about 8%, not 15%. A higher premium puts it beyond more of them. |
| **Odds on a bid** | `dealOdds`, `crowd`, `resist`, `counts`, `refused` in deals.js | The odds count what a refusing board does next (a rights plan, a white knight), who might top the bid, by the bidders' own test, and the three extensions a tender gets, at each of which a board that refuses a majority is likelier to give way. Before any of it, tenders quoted at 72% succeeded 35% of the time; before the extensions were counted, tenders quoted at 49% succeeded 80%. |
| **News about growth** | `OUTLOOK`, `outlookDaily` in company.js; `growX` in valuation.js | Most of a stock's own movement is now news about expected growth. The price moves the same day and the revenue follows over the next few years, so a low multiple is mostly deserved. |
| **Mispricing** | `TAPE` in market.js | What is left over, sentiment and order flow, is about a third of what it was and fades more slowly. The value screen lived on it. |
| **The toll on doubtful paper** | `TOLL`, `toll` in valuation.js | Most funds may not hold paper once default looks likely, so the few who can are paid up to 14% a year on top of the risk, in proportion to what could be lost. New senior money that would be paid in full pays almost none of it, which is what makes leading a rescue worth more than watching one. |
| **Merger spreads** | `ARB`, `hope` in deals.js; `pinned` in market.js | Holders of merger stock ask 8% a year over bills. A stock with an agreed price on it trades with a quarter of the usual impact. Companies propose to each other about twice as often. |
| **The flood** | `scar`, `SCAR` in macro.js and state.js | People want more for owning shares for years after a crash. It starts when the recession ends and fades 15% a year. The opening is less depressed than it was, because the market now looks as if it has some way to go. |

Everything that projects uses the same functions: `opsWeekly` in company.js, `project()` in manage.js, and the pro forma and the
simulation in forecast.js. `test/balance.test.mjs` checks them against runs of the engine, along with the levers themselves.
Saves from before this change load: a company without an overhead figure is given the ordinary one.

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
| Sell default protection on doubtful names | -4 (3) | Collects for three years and gives it back in one |
| Own the bond and the protection on it | -7 (3); after the flood 0 (3) | Riskless but small. See "Still off" |

The scripts from the earlier review stay dead on this engine: `block1` finds no flips, `block2` no profit in forty companies, `tender2`
loses about 7%, `gov1` and `coupon3` lose, `corner3` and `cds3` are ruinous, `park2` earns the bill rate, and `selfmerge` cannot get control at
once, and if handed it draws a suit for twice what it took.

## Lasting impact of worked orders

`WORKED` = .16 in market.js: an order spread through the day by a patient broker leaves behind 16% of the pressure a block would. A round trip was priced
against the same world without the trader, fourteen companies at a time. Buying 4.5% of a company at half the volume and working out of it costs
4.4% of the money; at a fifth of the volume, 6.0%; buying 30% and working out, 9.7%. Dumping at the end instead costs 3.9%, and selling the block to a
sponsor or a rival 5.4%, or 26% for the 30% stake. The buyer lifts the price by one to three per cent and cannot get out at it. The figure can stay.

## Still off

- **The figures are noisy.** Five to eight seeds put a median within about four points of the truth. Differences of two points between two versions mean nothing.
- **Small money does better in distress.** An Associate or an Intern has no trouble getting filled, and the distressed script beats the index by 12 to 14 points a year there, falling by half on
  the way. That is how it works in life. It is close to the limit set for this exercise.
- **A Heir's raider** beats the index by about 12 points over five years. Rivals are weaker at that setting and more companies are within reach.
- **Raiding after the flood**, on the merged engine, beat the index by 7 points a year on the median of eight five-year runs (from -10 to +24). It trailed by nine before. The first script, which looks at price and odds
  alone, trails by 8 (six runs); the same script minding what the bid sheet says about earning the premium back trails by 3. No fault in the engine is behind that. Each bid costs the premium, about a
  third of the money it ties up, on the day it closes, and the most indebted of the small companies it buys fall twice as far as the index while the recession lasts. No margin call came in any of the twelve runs. The
  sheet shows what net worth will be the day after, what could earn the premium back, and how far the shares fall when the index falls a fifth.
- **Raiding in the present day** did better than that in the two runs made here on the merged engine, 13 and 17 points a year over five years. Two runs prove nothing, but it is near the limit and worth eight.
- **The flood is two-faced.** Three-year index returns come out near zero or near fifteen, seldom between, depending on when the recession ends.
- **Arbitrage is short of deals.** About eight a year clear the test, so three quarters of the money sits in bills.
- **The first scripts are punished harder.** A raider who bids hostile, raises to 55% if that is what it takes, and never stops cutting now loses about 5% a year. The previews say so before each step.
- **Odds on a bid** were checked against 384 scripted tenders and 252 buyouts in eleven worlds, left alone after launch. Tenders: quoted 32% closed 31%, 53% closed 57%, 70% closed 76%, 86% closed 84%, 97% closed 98%.
  Under a fifth the quote is too low (13% against four in eight). Buyouts: 14% closed 14%, 30% closed 23%, 71% closed 73%, 87% closed 91%, 93% closed 90%. The band around 50% closed 31% of 26, which is
  bad luck as far as we can tell: that band is the board's answer, and the answer is drawn from the figure quoted.
  Of the 202 bids the better raider chose for itself, 60% closed against 69% quoted: it picks the companies where the quote is kindest. In 120 bids for the cheapest companies in worlds three to four years old, 75% closed against 75%.
- **Protection is cheap against bonds** for doubtful names until `parCds` in derivs.js carries the toll as well. It is not an exploit at any size tried.
- Not measured: options, commodities, rates, start-ups, and running a listed group for its own sake.
