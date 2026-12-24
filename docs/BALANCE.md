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
| **Selling the company** | `deal.shop`, `previewShop` in deals.js | A controller can hire a bank. Trade buyers and financiers who want it and can pay are asked, and one may write: 18% to 36% over the market for a listed company, 16% to 32% over its value for a private one. Buyers can read a register: the premium grows from a tenth of that to all of it over the first year and a half. Buying from the public just before a sale is self-dealing and is treated as such. |
| **Rival bidders** | `nerve`, `gatecrash` in ai.js | Each financier who could afford to top the player's bid does so with a chance of about 8%, not 15%. A higher premium puts it beyond more of them. |
| **Odds on a bid** | `dealOdds`, `crowd`, `resist` in deals.js | The odds now count what a refusing board does next (a rights plan, a white knight) and who might top the bid, using the bidders' own test. Before, tenders quoted at 72% succeeded 35% of the time. |
| **News about growth** | `OUTLOOK`, `outlookDaily` in company.js; `growX` in valuation.js | Most of a stock's own movement is now news about expected growth. The price moves the same day and the revenue follows over the next few years, so a low multiple is mostly deserved. |
| **Mispricing** | `TAPE` in market.js | What is left over, sentiment and order flow, is about a third of what it was and fades more slowly. The value screen lived on it. |
| **The toll on doubtful paper** | `TOLL`, `toll` in valuation.js | Most funds may not hold paper once default looks likely, so the few who can are paid up to 14% a year on top of the risk, in proportion to what could be lost. New senior money that would be paid in full pays almost none of it, which is what makes leading a rescue worth more than watching one. |
| **Merger spreads** | `ARB`, `hope` in deals.js; `pinned` in market.js | Holders of merger stock ask 8% a year over bills. A stock with an agreed price on it trades with a quarter of the usual impact. Companies propose to each other about twice as often. |
| **The flood** | `scar`, `SCAR` in macro.js and state.js | People want more for owning shares for years after a crash. It starts when the recession ends and fades 15% a year. The opening is less depressed than it was, because the market now looks as if it has some way to go. |

Everything that projects uses the same functions: `opsWeekly` in company.js, `project()` in manage.js, and the pro forma and the
simulation in forecast.js. `test/balance.test.mjs` checks them against runs of the engine, along with the levers themselves.
Saves from before this change load: a company without an overhead figure is given the ordinary one.

## Trying to break it

@BREAK@

## Lasting impact of worked orders

@WORKED@

## Still off

@OFF@
