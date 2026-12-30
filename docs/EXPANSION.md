# The expansion: how the two halves fit

Private companies (`docs/PRIVATE_MODEL.md`, tree `add-private`, below **P**) and municipal debt (`docs/MUNI_MODEL.md`, tree `add-muni`, below **M**) are built at the same time and merged. This page settles names, shared files, navigation, how the two meet, tests, and order.
Where it and a specification differ, this page is right; tell the other team before changing it. Figures marked *measured* were taken for this page.

## 1. Rules for both

1. **Neither half takes a number from `S.nid` or a draw from `S.rng` until the player has done something.** That includes letters and news. *Measured:* one extra `uid(S)` on day 5, and nothing else, gives another index from day 30 in one world and day 65 in another (1,343 against 1,656 after 900 days), because `legal.js` reads a judge out of a suit's number.
2. P borrows with `within(S, f)`, M with `own(S, f)`. **Never one inside the other**, and each throws if it finds the other's stream in place: `H.lent` is `'private'` or `'municipal'` while a stream is lent and null otherwise, set and cleared by whoever lends. M never calls P. P never calls M.
3. **Neither opens during the prologue.** `prologue()` steps every module for a year with `S.flags.prologue` set. Both open in `G.start`, P first; without the interface, in the first `daily`, where P is registered first.
4. A price on the screen may use only what is on a screen.
5. Real places in both halves are under MUNI_MODEL section 3: no act or motive of anybody in a real office, no invented figure passed off as real, "Real places, invented finances" wherever a town's figures are shown.
6. **`css/app.css` belongs to nobody.** The sections and tabs have only just stopped vanishing on the owner's phone. Styles go in the screen, prefix `.pv-` or `.mu-`. Nothing scrolls sideways.
7. Nobody commits `dist/`. Whoever merges builds it once, last.

## 2. Names

| | P | M |
|---|---|---|
| Modules | `engine/priv.js`, `engine/room.js` (its actions, step 2), `engine/pref.js` (step 4), `data/private.js`, `data/codex-private.js`, `ui/screens/private.js` | `engine/muni.js`, `engine/c9.js`, `engine/town.js` (step 3), `data/munis.js`, `data/codex-muni.js`, `ui/screens/munis.js`, `ui/screens/towncase.js` |
| State | `S.pv` with `v: 1`, `d0`; `co.pv`, `D.pv`, `co.pref`, `co.fresh`, `seg.vc` | `S.muni` with `v: 1`, `d0`; `P.port.muni`, on the player only |
| Stream; first id | `hash(seed + '\|private')`; **5,000,000** | `hash(seed + '\|muni\|' + scenario)`; **7,000,000** |
| Opens with | `open(S)` | `ensure(S)` |
| Actions | `pv.` sign, dig, look, call, bid, pass, step, take, lend, agent, join, out, redeem, vote | `muni.` trade, direct, tender; `c9.` object, offer, seat, vote; `town.` ask, close |
| Hooks set | `H.onBought(S, co, d, P)`, `H.onSold(S, pay)` (called by `deals.js`), `H.onWindUp(S, co)` (called by `manage.js`), `H.onClosure(S, co, seg, dRev)` (called by `town.js`); wraps `H.onDistress` | `H.sellMuni(S, id, q)`, `H.muniReq(S, b)` (called by `market.js`); chains `H.after` |
| News | `pv_sale round down loan keys flaw` in `data/newsdesk.js`; the rest on `S.pv.wire` | everything `m_…`, templates in `data/munis.js`, in `S.muni.news` |
| Letter `kind` | `private` | `muni` |
| Screen; what may follow | `private`; `offer`, `yours`, `all`, a process | `munis`; `trouble`, `good`, `high`, `yours`, an issuer, bond or case |
| Report | a section of `portfolio` | `munis` (step 4) |
| Missions | `pv_part`, `pv_paid` | `mu_after`, `mu_pledge`, `mu_third` |
| Distinctions | `pv_…` | `mu_…` |
| `local()` | `private` | `munis` |
| Tests | `test/private.test.mjs`, `room.test.mjs`, `room-ui.test.mjs` | `test/muni.test.mjs`, `c9.test.mjs`, `town.test.mjs` |

None of these is in use today: checked against the 103 actions, 108 headline keys, 67 mission and distinction ids and 380 codex entries.

**An issuer is not a company.** `newTicker` can give a company DET or TOL. An issuer's or bond's id is never looked up in `S.cos`, never put in the `cos` of a headline or letter (use `is`), and `subject()` and `nameOfPage()` ask which screen it is before they ask what the word means.

**Codex.** Two categories, "Private markets" and "Municipal debt", between "Commodities" and "Macro". P's ids are in its section 10. M's: `municipal-bond tax-exemption taxable-equivalent-yield municipal-ratio in-state-exemption general-obligation limited-tax-bond revenue-bond special-revenues flow-of-funds rate-covenant additional-bonds-test debt-service-reserve certificate-of-participation
pension-obligation-bond conduit-bond pre-refunded-bond bond-insurance market-discount bond-premium interest-to-carry-exempts odd-lot evaluated-price fraud-and-towns tax-abatement warn-notice control-board mandamus chapter-9 chapter-9-authority chapter-9-eligibility municipal-insolvency section-904 state-power-903 plan-of-adjustment chapter-9-cramdown chapter-9-best-interests chapter-9-dismissal
chapter-9-committee chapter-9-pensions statutory-lien pledge-after-petition promesa title-vi-modification`, and `history-` with `orange-county vallejo jefferson-county central-falls harrisburg stockton detroit puerto-rico chester`.
P links to `warn-notice` and does not write one. Four of P's names are second names of older entries today ("data room", "direct lending", "strict foreclosure", "earn-out") and come off those. P's link to `warn-notice` waits for the merge, since every link has to lead somewhere: add it to `withdrawal-liability` then.

## 3. Where a player finds them

The phone has five dock places and none is free. Under Markets there are five sections, and two more would make two lines. *Measured* in Chromium with the game's fonts, width of the row against the room for it:

| | 360 px | 393 px |
|---|---|---|
| Today: Stocks, Credit, Commodities, Options, Swaps | 319 of 348 | 347 of 381 |
| All seven | two lines | two lines (496) |
| **Markets: Stocks, Credit, Munis, Commodities, Options** | 316 of 348 | 343 of 381 |
| the same with a number on Munis | 339 of 348 | 366 of 381 |
| the same with "Municipals" and a number | two lines | two lines (396) |
| **Raiding: Deals, Private, Empire, Liability lab, Court** | 295 of 348 | 321 of 381 |
| "Private companies" in place of "Private" | two lines | two lines (393) |

- **Municipal bonds: Markets, third, after Credit, as "Munis".** They are bought from a dealer at a screen price, like what stands beside them. The trade's own word is the one that fits; the page is headed "Municipal bonds".
- **Private companies: Raiding, second, after Deals, as "Private".** There is no market in them. What is done on the page is buying the whole of a company, stepping into one that is failing, and lending to one, and it leads into Deals, Empire and Court, its neighbours.
- **Swaps goes behind Options on a phone's row, and nowhere else.** Options gets a fifth tab, "Swaps", which leads there; on Swaps the Options section is lit and leads back. The rail on a wide screen, the More sheet and search go on listing Swaps. The options tabs then need 342 px: one line from 390, two at 360, where tabs wrap.
- With three numbers showing at once on Deals, Private and Court the Raiding row takes a second line at 390 to 393 px. It wraps and does not scroll. Accepted.

Other ways in: Stocks and Credit lead to both under *Where next*; Credit's Treasuries tab has a line "What a municipal bond leaves you after tax"; a company's page names the towns it works in, and a town's page its employers; search finds "private", "municipal", every private company and every issuer.
**One card, not two:** in a game older than the expansion (`S.muni.d0 > S.flags.t0 + 1`) the desk shows "Two new pages" for 20 trading days, with a button to each. P's first letter then goes only to new games.

```js
// js/ui/screens/index.js, as it stands after both
  ['Markets', ['stocks', 'credit', 'munis', 'commodities', 'options', 'swaps']],
  ['Raiding', ['deals', 'private', 'empire', 'lmt', 'court']],
export const FOLD = { swaps: 'options' }; // a phone's row of sections has room for five
```
`drawSub` in `app.js` leaves out what is in `FOLD` and lights `FOLD[V.id] || V.id`. `GROUP.company` is Markets today: a company with `co.pv` counts under Raiding, in `land`, `drawDock` and `drawSub` alike.

## 4. Shared files

The owner decides and resolves conflicts. The other team changes only what is named. Lines in this code are long, so two changes to one line always conflict: put yours on a line of its own where the table lets you.

| File | Owner | P changes | M changes |
|---|---|---|---|
| `engine/index.js` | P | below | below |
| `engine/hooks.js` | P | a comment line each for `onBought`, `onClosure` | the same for `sellMuni`, `muniReq` |
| `engine/sim.js`, `state.js`, `prologue.js`, `events.js`, `legal.js`, `macro.js`, `util.js` | nobody | nothing | nothing |
| `engine/ledger.js` | P | the loops of `audit` (quiet companies, `co.pref`), `removeDebt`, `prefsOf` | a section of its own before "integrity"; `'ex'` in `income`; one line `auditMuni(S, bad);` just before `return bad` |
| `engine/market.js` | M | `priceCompany`, `eqReq`, `debtReq`, the guard in `tradeDebt`, the share and debt loops of `account` | a loop after the Treasuries in `account`; its `equity` and `return` lines; a statement of its own before `let r = .5` in `buyingPower`; a loop after bonds in `liquidate`; the margin interest in `carryDaily` |
| `engine/valuation.js`, `company.js`, `corp.js`, `deals.js`, `manage.js`, `trade.js`, `group.js`, `ch11.js`, `lmt.js`, `derivs.js`, `ai.js` | P | its section 9 | nothing. `town.js` imports from `company.js` |
| `engine/career.js` | P | missions, distinctions, advice | its own after P's; the craft line, below |
| `engine/news.js` | P | `TONE` | nothing; passes `hl`, `body` and `tone` |
| `data/newsdesk.js` | P | `pv_…`, `FACTS` | nothing |
| `data/codex.js` | M | its category, the spread, four second names, a sentence each in the eight entries PRIVATE_MODEL section 10 extends | its category, the spread, `simplifications`, anything that says a plan always meets 1129(a)(7) |
| `analytics/forecast.js` | P | `mgnTarget`, `remark`, the refusals | `viewAt`, `shockView`, `portIncome`, `simBook` |
| `analytics/risk.js` | M | "years, not days" in `liquidity`; skips `PREF` | `marks`, `durOf`, `liquidity`, `exposures` |
| `analytics/reports.js` | M | Private section of `portfolio`; the refusals | `positions`, `taxReport`, the window of `portfolio`, `munis` |
| `analytics/dealmath.js`, `screener.js` | P | the refusals | nothing |
| `ui/app.js` | P | `G.start`, palette, `nameOfPage`, `GROUP` for `co.pv` | its words in the palette and `nameOfPage`; `FOLD` in `drawSub` |
| `ui/links.js` | P | `names`, `ways`, `NEXT` | a case in `subject`, names of issuers, `NEXT.munis`, one entry in `NEXT.credit` and `NEXT.stocks` |
| `ui/screens/index.js` | M | its import, its place in NAV | the rest |
| `ui/screens/desk.js` | M | a Private line in `holdings` and `tot` | `holdings`, `tot`, the wire, the card for both |
| `ui/screens/company.js` | P | the page of a company with `co.pv` | "Works in", in the overview |
| `ui/screens/credit.js` | M | private loans in *Mine*; hides `PREF` | municipal bonds in *Mine*; the line on Treasuries |
| `ui/screens/court.js` | M | the name of the fund in a claim | chip *Towns*; the trades list |
| `ui/screens/empire.js` | P | nothing new until step 4 | card "The town" (step 3) |
| `ui/screens/inbox.js`, `rivals.js`, `lab.js`, `reports.js`, `news.js`, `over.js`, `options.js`, `ui/parts.js` | M | previews of `pv.*` in `inbox.js`; skips `PREF` in `rivals.js`, `lab.js` | its section 13; the Swaps tab |
| `css/app.css`, `sw.js`, `tools/build.mjs`, `kit.js`, `store.js` | nobody | nothing | nothing. `sw.js` and the script at the head of `index.html` were changed once, after release 1 was attacked (docs/UI.md, Offline), and with them the line of `build.mjs` that puts the bundle in the place of that script |
| `test/leak-world.mjs`, `leak-room.mjs`, `doors`, `links`, `sheets`, `own-acts`, `balance`, `tools/simulate.mjs` | P | its cases | its cases, in blocks of its own |
| `docs/ARCHITECTURE.md`, `UI.md`, `GAME_DESIGN.md`, `BALANCE.md` | whoever merges | a section each | a section each |

Final text where both touch one line:

```js
// engine/index.js. Imports in this order, after career: priv wraps ch11's onDistress, muni chains derivs' after
import priv from './priv.js';
import muni from './muni.js';
for (const m of [trade, derivs, deals, manage, legal, lmt, ch11, events, ai, career, priv, muni]) register(gated(m)); // muni last: its daily marks towns after everything that moves an employer
// engine/career.js, the craft line of score(), the same in both trees
v: pts(50 * Math.min(1, n / 15) + 50 * Math.min(1, A / 52), 100)
// ui/app.js, in G.start, after G.S = S and before missions(true)
if (!S.over) { open(S); ensure(S); }
// data/codex.js, the last two lines of the list
  ...CODEX_PRIVATE, ...CODEX_MUNI,
];
// engine/market.js, account(), after both. P owns the first two loops, M the last
for (const k in P.eq) { const co = S.cos[k]; if (!co) continue; const q = P.eq[k].q, v = q * (co.pv ? worth(S, eid, co) : co.px); if (v >= 0) eqL += v; else eqS += v; req += Math.abs(v) * eqReq(S, co, q); }
for (const k in P.debt) { const D = S.debts[k]; if (!D) continue; const v = P.debt[k].q * (D.pv || D.kind === 'PREF' ? carry(S, eid, D) : D.px); debt += v; req += v * debtReq(S, D); }
for (const k in P.muni) { const b = S.muni?.bd[k]; if (!b) continue; const v = P.muni[k].q * b.px; muni += v; req += v * H.muniReq(S, b); }
const equity = e.cash + eqL + eqS + debt + gov + muni + deriv;
```
`worth` returns a price a share, `carry` a price per dollar of face; both take the lower of that and what the holder paid in the first 260 days, which they read from his own book. `muni` starts at 0 with the other sums and is returned as a field.
`gated` puts one refusal in front of every action: nothing that is done in a market can be done to a quiet company. `town.` actions name companies too; add the prefix to `FREE` in priv.js if an employer may be one.
Pages that remember a result under `S.nid` (`news.js`, `credit.js`, `deals.js`, `empire.js`) do not notice these two halves, which have counters of their own. Add `S.pv?.nid` or `S.muni?.nid` to the key wherever such a page shows their things.

## 5. Where the two meet

**Eight private companies are employers of towns in the atlas.** All sixty have their head office in a real city; these eight are in one that has issued bonds.

| Company | Town | Share | | Company | Town | Share |
|---|---|---|---|---|---|---|
| Crooked Kiln Glass | Toledo | 5% | | Chapel & Quoin Printing (`CHPEL`) | Rochester | 2% |
| Tattersfield Hotels (`TTRSF`) | Savannah | 5% | | Quiet Acres Memorial | Jefferson County, AL | 1% |
| Applegarth Department Stores | Harrisburg | 2% | | Temperate Mechanical Services | Charlotte | 1% |
| Designated Driver Brewing (`DDRVR`) | Fort Collins | 1% | | Umbrella Brokers Group | Chicago | 0.5% |

1. **The town sees only what is announced.** Sales, overheads and liquidity of a private company are secret until the player has paid to see them. A bond price that moved with them would give them away, so an employer with `co.pv` that he does not run counts as whole, .97 in court, or closed; one bought by a competitor goes on where it is, under a name nobody publishes. On the town's page its trend reads "not published".
2. **What he learns under a confidentiality agreement is worth nothing in the town's bonds.** The first design took .15 x .06 x .8 of revenue from a town for a petition and called it a point on the longer bonds. *Measured,* it was half a point in good times, and seven points after the flood, when Toledo has under three years of money left: more than the dealer takes. So a petition by a private company counts for .03 and not .15 while somebody else runs it, and Crooked Kiln has 5% of Toledo and not 6%. The most it takes then is 1.4 points, against 1.5 to 1.8 for selling and buying back. `test/join.test.mjs` sells before the petition and buys after it, for each of the eight, in four starts and in six sizes of holding, and is never better off. A petition by a company he ran until that day counts the same, because from then on the court runs it.
   **What a petition takes off comes back over two years,** for listed employers too. It used to come back whole on the day the case ended, a day that the court's page prints weeks before: after the flood Detroit's bonds were worth half as much again that morning.
3. **When he runs one, it is an employer like any other** and the town's figures follow it. The starting level is set afresh on the day control changes or the company floats, so that nothing jumps.
4. **Closing its works** (release 2) is where the halves really touch, and four things happen in one call: the bonds of the town fall; holders sue if he sold first; the sales lost go back into the earn-out he promised the family; and a multi-employer pension plan whose last covered works that was sends its bill (ERISA 4203(a)(2)). The sheet lists all four before the button.
5. **An abatement travels with the company.** Bought or sold, it keeps the relief and the promise about jobs. The accounts (stage 2) show it. The rule of one a state counts for the whole group.
6. **A float changes the id.** `rename` mends `S.muni.is[].emp[].co`, `ab[].co`, `ask[].co`, and **must not walk the rest**: `ST` is a holder in every bond, and the repair for old saves in `corp.js` changes that very word.

**Conduit bonds: later.** Tax-exempt money for a manufacturer is real and small: at most $10m under section 144(a). It would suit Crooked Kiln Glass, needs the state's volume cap and an authority to issue, and saves perhaps $0.2m a year. Codex now; the first thing to add afterwards.
**A sponsor's hospital: not built.** None of the sixty runs one, and a hospital owned for profit cannot use section 501(c)(3) bonds (section 145). The hospital district in Midland is public and stands on its own. If wanted later: one reserve company, a hospital in Midland, whose closing sends its uninsured to the district.

**Money that could run between them.** Municipals cannot be held by a company, private loans cannot be bought by one or on margin, and margin interest is disallowed up to the whole value of his exempt bonds whatever the loan was drawn for. Borrowing on municipals to buy private loans at 9% therefore fails twice: the loans need cash in full, and the interest is not deductible.

## 6. Budgets

| | Day (today 9 to 12 ms) | Opening save (2.84 MB) | Same save after two years, over one without |
|---|---|---|---|
| P | 0.2 ms quiet; 1.2 with fifteen in play | 0.15 MB | 12% |
| M | 0.6 ms | 0.12 MB | 8% |
| Both, limit in the test | **+20%** | **+12%** | **+20%** |

The limit given is 25%, for the day and for the save, both halves together. New pages draw in under 8 ms on the test machine. The two outer columns are design figures from the two specifications, and the test decides.

*Measured after step 1 of both,* on the fixture of section 7 (a career in its second year), against the live code and with nothing private in play:

| | Live | Joined | |
|---|---|---|---|
| A day, middle one of 459, each in a process of its own | 8.0 to 8.3 ms | 9.7 to 10.1 | **+19 to 23%** |
| The save, the day it is first opened | 4.21 MB | 4.46 | +5.9% |
| The same two years on; packed | 6.18; 1.73 | 6.59; 1.83 | +6.7%; +5.7% |

P's own work is 0.45 ms of a day and M's 0.7. The other 0.7 is the rest of the engine walking and copying a longer list of companies and loans (`street`, `books`, the coupons in `macro.js`). **The day has used the 20% before anything is in play, and fifteen companies in play were to cost another millisecond:** step 2 of P has to find that, or the limit of 25% is passed.
*Measured after step 2 of P,* on the same save, 300 days, three runs of each on a quiet machine: live 8.3 to 8.8 ms, both markets 10.05 to 10.2, **+18%**; with thirteen private companies in play 10.3 to 10.9, **about +23%** (the mean day likewise: +18% and +24%). The save grows by another 2% with those thirteen. Three savings paid for it, none of which moves a cent in an untouched world: who holds any Treasury at all is asked once a day and not once for each issue (`macro.js`, which section 2 had down as nobody's: it is the one departure), the holders of contracts are looked for on the list of the living, and a quiet company's quarter is not copied when there is nothing to leave out. **There are two points left under the limit, and M's step 2 comes out of them.** If it needs more, the next place to look is `street` and the copy of the companies it makes.
*After step 2 of M,* the same measure on a busy machine: a day **+18%**, the opening save +6.0%, two years on +6.6%. Chapter 9 costs nothing to speak of (0.005 ms); the municipal day went from 0.83 ms there to 0.46 because prices are no longer rounded by way of a string.
***Measured on the joined tree after step 2 of both,*** the same career against the live code itself, 300 days, five runs of each by turns on a quiet machine:

| | Live | Joined | Joined, thirteen private companies in play and a dozen towns held |
|---|---|---|---|
| A day, middle one | 7.8 to 8.1 ms | 9.1 to 9.4, **+17%** | 8.9 to 9.1, +15% |
| A day, on average | 9.4 to 9.6 | 11.0 to 11.2, +17% | 10.9 to 11.1, +16% |
| The save when first opened; packed | 4.21 MB; 1.25 | 4.46, +6.0%; 1.31 | |
| The same two years on; packed | 6.18; 1.73 | 6.60, +6.8%; 1.83 | |

After those two years the listed world is the one the live code makes, to the last figure and the last draw, but for the names of six buyout funds that were changed because real ones have them or come close (Halyard Crest, Tern & Dunlin, Marrowstone, Harbinger Lane, Foxglove and Stonecrop are the ones that went). The limit of 25% holds with something in play as well, which `join.test.mjs` now asks (`join-cost.mjs busy`).
***After the mends of both halves,*** on the same career, five runs of each by turns, 300 days:

| | Live | Joined | |
|---|---|---|---|
| A day, middle one | 8.0 to 8.2 ms | 9.5 to 9.8 | **+19%** |
| A day, on average | 9.8 to 9.9 | 11.5 to 11.8 | +19% |
| The save when first opened; packed | 4.22 MB; 1.26 | 4.47, +6.0%; 1.31 | |
| After 780 days; packed | 7.10; 1.96 | 7.54, +6.2%; 2.07 | |

With thirteen private companies in play and a dozen towns held the middle day takes 9.5 to 9.9 ms against 8.0 to 8.3 in the live code, **about +21%** (four rounds by turns, while others used the machine; a fifth was thrown out because every one of its figures but the live one had jumped). Three or four points are left under the limit, and release 2 has to live in them.
Eight untouched worlds (four starts, with and without the year before, 400 days) were laid beside the live code itself, every part of the public state at each quarter: the same, but for the names of the six funds. So was the fixture's career after 780 days, but for an empty list (`flags.otc`) which the live code leaves behind and which holds nothing.
One difference more, where the lenders left out of a loan exchange are let in afterwards: its list of ids (`ids` in `co.lmt` and `S.lmts`) differs from the live game's, because the live code keeps one list in two places and so writes a duplicate.
Two worlds timed in one process slow each other down alike, and the difference all but disappears (4.5%); `test/join-cost.mjs` is a process of its own for that reason.

## 7. Tests of the two together

`test/join.test.mjs`, with `join-world.mjs` and `join-cost.mjs`, holds 1 to 7; `test/join-ui.test.mjs` holds what is read off a page (4, 6 and 8); 9 is in `private.test.mjs`. `test/join-career.test.mjs` plays 3, 5 and 6 at once: three years by script in each start, and three more in the career of the live release, with companies bought, sold, floated and left to fail, cases bargained over, a loan from the broker, and a save opened again every hundred days beside the career it was taken from (`join-career.mjs`, one career in a process of its own). Built as far as release 1 goes: 10 waits for `town.js`.
1. **The world does not move.** Four scenarios, 400 days, both registered against neither: equal after removing `S.pv`, `S.muni`, the companies and loans of the register, and letters numbered 5,000,000 and up. The same through `startGame`, on whose first day neither root exists.
2. **The owner's career.** A save made by the live release, packed, in `test/fixtures/`: `open` then `ensure`; every price, cash, tax, order, `S.rng`, `S.nid` and net worth the same; `audit` empty; 260 days, `audit` empty weekly. Each release adds its own fixture: `node tools/fixture.mjs <tree of the live release> test/fixtures/<name>.txt`, which plays a year with something of everything.
3. No id occurs twice in `S.inbox`, `S.news`, `S.pv.wire` and `S.muni.news` over three years of random play.
4. **Leak:** the twin with every quiet company disguised, among them the eight, prints the same words on every municipal page, and the same prices.
5. The accounts of a player who holds a private company, a private loan, municipals on margin and a short: `account` adds up by hand; a forced sale sells the municipals and never the loan.
6. An employer floats, is bought by him, is sold, fails: the town's price does not jump by the change of name or owner. `unST` in a game with municipal bonds leaves every `ST` in them.
7. Budgets of section 6.
8. The sections: five in the phone's row under Markets, Swaps reachable from Options, More and search. `fake-dom` has no layout, so widths are measured in a browser at 360, 390, 393 and 430 before each release.
9. Every codex id and second name leads to one entry.
10. (Release 2) A works closed in a company bought with an earn-out: four consequences, once each, and no profit over forty tries of trade, close, trade.

## 8. Is it too large?

**As one release, yes.** M alone counts some 1,200 lines of engine and data before a page is drawn, and P is no smaller. Between them they bring one new court, a new kind of paper inside the old one, and changes to about 35 files of a game with a career in progress. Built whole, nothing could be played until all of it was done, and the first bug could be anywhere. In three releases it is right, and each is whole by itself:

| | Private companies | Municipal debt | Why there |
|---|---|---|---|
| **1** | Steps 1 and 2: the sixty; buying one, diligence, the auction, stepping into one that is failing | Steps 1 and 2: the market; offers, chapter 9, PROMESA, the committee, two live cases | Both things the owner asked for, and in both the part nearest his trade: committees, classes, and a sponsor's dividend to recover |
| **2** | Step 3: lending, the covenant, the keys | Step 3: closing a works, abatements | The halves touch in earnest. Neither is missed before |
| **3** | Step 4: preferred, rounds, blocks, flotation | Step 4: missions, the report, the paper | `common()` goes through the price of every company, and rank 70 through the court. It should not travel with anything else |

**Wait, perhaps for good:** the failure of a bond insurer, the family trusts as rival bidders in chapter 9, continuation vehicles in which the player may bid, conduit bonds, the hospital.
**If release 1 is late,** ship private step 1 with step 2 and municipal step 1 alone, in which an issuer that runs out goes to *no court*. Do not ship private step 1 alone: sixty companies and nothing to buy.
**What I would not cut:** the diligence and flaws (without them buying is a coin toss), the law by state, and the two live cases on the first day.

## 9. Order of work and of merging

0. M merges the live branch (84983d6) into its tree; P has it. Both start an integration branch, `expansion`, from the live head.
1. P step 1. 2. M step 1. 3. P step 2. 4. M step 2. Each goes into `expansion` when its own tests, the 508 old ones and `join` pass there, and the other team merges `expansion` back into its tree the same day.
   *Done as far as here:* both halves, mended after the attack on release 1, are in `expansion`; both step 2s were before, and `expansion` is back in both trees. Of 5, the suite, the players (docs/BALANCE.md, fewer seeds than twelve for most), the phone sizes in a browser and the fixture's career; not a real phone, and not the owner's own save.
5. The whole suite; both sets of scripted players over twelve seeds on the merged tree, since each was measured alone; a phone, 360 and 393 px, light and dark; the owner's real save loaded and played a year.
6. `dist/` built once; release; the fixture for the next one saved.

**Before release 1, by a person and not by a program:** the list in MUNI_MODEL section 20 (the opinions, which nobody has yet been able to open, *City of Chester* above all, whose date and docket numbers are confirmed and whose reporter page is not), and the sixty company names, twelve sponsors and two insurers searched against real ones. A statute nobody has read is left off its page; the page says the town's state is not covered, and the issuer goes to *no court* until it is.

## 10. What was wrong or missing, and is now mended in the documents

| | Found | Mended |
|---|---|---|
| 1 | Both numbered from 5,000,000, each believing the other did not. Two letters could have had one number, and an answer gone to the wrong one | M from 7,000,000 |
| 2 | Neither said how to stay shut in the prologue, which steps every module. The first-day court cases would have been a year old. M opened in `G.offer`, which new games never pass | both in `G.start`; barred by `S.flags.prologue` |
| 3 | P opened in the first `weekly`, M in the first `daily`: M would have found no private employers | P in `daily`, first |
| 4 | P's letters to a player who has done nothing would have taken public numbers and changed the world (section 1) | written inside `within`; test 1 allows for them |
| 5 | **A leak.** M read an employer's sales and overheads every day; for a private company P keeps both secret until stage 2 | only what is announced |
| 6 | P invited M to name private employers; M named none | eight, above |
| 7 | P put its page under Markets, and M its own: seven in a row for five | section 3 |
| 8 | A works closed under an earn-out: P promised that the owner's own cuts are added back and did not know of M's closing. Nor did the pension flaw | `H.onClosure` |
| 9 | `rename` did not know of `S.muni`, and as written (a walk through everything) would have taken every bond away from its holders | three fields by name |
| 10 | Issuers' ids can be tickers | asked by screen first |
| 11 | Both add missions; only M kept the old denominator, and P would have lowered every player's craft score | one line, the same in both |
| 12 | Three of P's codex names were already second names of other entries | taken off those |
| 13 | M's suit against someone who trades and then harms a town reached only companies he runs, and did not say why a creditor's petition is different | it is his own plan and no fraud; shut by arithmetic and a test |
| 14 | A holder of a private loan bought before step 3 had no answer to a broken covenant | until then the club decides |
| 15 | Founders' companies need preferred that comes only with step 4 | a later edition adds it to quiet ones |
| 16 | `carry(S, D)` could not know what its holder had paid, which it needs for the first 260 days | `carry(S, eid, D)`, like `worth` |
| 17 | M's tree is one merge behind the live game | step 0 |

Found when the two were joined, after step 1:

| | Found | Mended |
|---|---|---|
| 18 | Three of the eight employers had been renamed by P after M wrote its atlas, and M leaves out whom it does not find: Savannah, Fort Collins and Rochester had lost theirs without a word | the codes; a test that all eight are there |
| 19 | A petition by one of the eight was worth seven points after the flood, not one, and paid for the dealer | .97 and 5% (section 5) |
| 20 | A private company that a competitor bought counted as closed, though its works go on | `co.pv.gone.how` |
| 21 | Puerto Rico is its own state in the table, so it sent itself less money when it was in trouble, and its bonds crept each time they were marked | `score` asks whether the state is somebody else |
| 22 | M knew P's stream by its numbers, and P could not know M's at all | one marker for both, `H.lent` |
| 23 | The bank's first letter stood on the desk as waiting for an answer for forty days, and all it had was a link | the link is under it, like those of other letters |
| 24 | The two fixtures each lacked something | one, made by a script |
| 25 | `Bond.stop` held the day a bond stopped, and day 0 read as *still paid*: a career loaded on day 5 or day 110 would have had a town in default at full price | the mark is never 0; a test |
| 26 | A holdout from an exchange that carried would have been paid his old coupon on a price held down by a cap | bought in for cash a year later, at three cents more (MUNI_MODEL section 8) |
| 27 | A plan that paid its only class in full failed the test that an impaired class accept | nothing impaired, nothing to accept |
| 28 | Names: seventeen companies and six funds have real namesakes or neighbours | replaced; three of the eight employers changed name and code (section 5), so the employers' column of MUNI_MODEL changes with them |

Found when they were joined again, after step 2:

| | Found | Mended |
|---|---|---|
| 29 | **What a petition took off a town came back on the day the case ended,** and the court's page prints that day weeks before. After the flood Detroit's bonds rose 50 to 70% on it, Springfield's 36, Las Vegas's 20 to 31, against 2 to 5 for the dealer | it comes back over two years; a test for every listed employer in every start |
| 30 | An employer that left court and changed hands on one day stayed marked down for ever, and one he took over while it was there would have come out busier than it went in | what a petition takes is fixed on the day it is filed, and is given back whoever has the company |
| 31 | **In half of all worlds the offer of the first day came from a system that covered its debts:** it promised a hundred cents, traded at 72 to 82 and could end nowhere but near par | such an issuer now covers no more than .85 when the market opens |
| 32 | A claim that is certain to be paid in full, by a statutory lien for one, was marked down for doubt as well as for the wait | the discount thins from 90 cents up (MUNI_MODEL section 6) |
| 33 | The sheet that sells a supplier's claim failed to open once its company was out of court or had not got there, which private companies made common | no table of outcomes for a claim |
| 34 | The liability lab said of the same claim that it was "0% of the undefined" | "A claim, which no loan document governs" |
| 35 | The page of what he holds said that nothing is carried above cost for a year, beside a company he runs at 29% above | it says which things that is true of |
| 36 | "Pension-bond bonds" | "pension bonds" |
| 37 | The Lab's picture of a break-up has had no figure for debt less cash, in the live game too: it asked for a line by a name that had changed | the name; a test |

Found when five attackers had been at release 1, in the private half and in what the two share (the figures are in PRIVATE_MODEL sections 5, 8 and 12, the tests in `test/private-doors.test.mjs` and `shell.test.mjs`):

| | Found | Mended |
|---|---|---|
| 38 | **Stepping into whatever failed and buying it in court beat the index by 15% to 31% in two and a half years,** because rivals in court bid less than anybody pays outside and the business then mended by itself | bids by `PVP`; margins that heal are priced as they will be (`seg.dent`) |
| 39 | A flotation made a private company a listed one that had been run for eighteen months, and forgot what was still owed for it | the clock begins again; what is owed falls due |
| 40 | The first lien went short while the old owner had his own dividend back | `waterfall({ clear })`, for private companies |
| 41 | Money put in by way of a start-up sold for a cent was sold on at a premium | `putIn` counts it, for listed companies as well |
| 42 | A fault his accountants found was taken off the price, paid for by the escrow, and not mentioned when he sold | paid for once |
| 43 | A default swap held to its last day by a listed company of his turned the index into nothing, in the live game too, and the towns went with it | no years, no toll; a career that comes in so is put right (`sound`, priv.js); the towns take no news from an index that has none |
| 44 | **A phone caught between two releases mixed their files,** and could be left with a page that would not start | whole editions (docs/UI.md, Offline) |
| 45 | Nobody told a newcomer of the municipal market, whose first offer closes in a month | a letter from counsel on the first morning (`hello`, muni.js) |

Found in the municipal half by five who tried to break release 1:

| | Found | Mended |
|---|---|---|
| 46 | The first two cases, a filed plan, a confirmed one, an amended one and a weak town's last three weeks before a maturity were all worth more than their price, with the difference printed on the page | the price in court, the dealer's memory during an offer, a town that cannot borrow does not repay (MUNI_MODEL sections 6 to 8) |
| 47 | Nobody new stopped paying for five years in the Present day and Binge | three towns open short of money, and the rest drift more slowly |
| 48 | Where no court can bind a holder the player's bonds were exchanged without his being asked | he takes the terms or keeps his bonds; with a third of a class he bargains |
| 49 | A class paid in full lost its lien and its maturity; a third plan was confirmed the day the second was refused; a committee's settlement cast its members' votes; a Title VI vote needed no court; only a tenth of a class might object | sections 1124, 930(a)(5), 1126(a), 2231(m) and 1109(b) as they stand (MUNI_MODEL sections 8 to 10) |
| 50 | A headline about a real city could be taken for news | "invented" on each, and "Real places, invented finances" over every list and letter that holds one |
| 51 | Whoever bought into an open offer was never asked for his answer, and the page's Buy led to a bond that dealers had none of | a letter, and another before it closes; the ticket goes from bond to bond of a class |

Found when the mended halves were joined:

| | Found | Mended |
|---|---|---|
| 52 | Counsel's letter about two towns came from the private half and lacked what the municipal half now puts on every letter about a real place; it stood as waiting for an answer though it has only links (23 again); and it called a toll road a town | tagged by where its buttons lead (`ofTown`, inbox.js); a letter of links with no day on it waits for nobody (`asks`); "municipalities" when one is not a town |
| 53 | "You have not answered. the Greenville Southern Connector offers" | `tidy`, muni.js; a test over every letter |
| 54 | "$22.20 to $22.20"; "Overtaken by events. Overtaken by events."; no public shareholders, listed as one of the owners of a private company | one figure; once; left out |
| 55 | **The worker that keeps the game for offline play never finished installing on a server that forbids caching and gives a browser six connections,** ours for local play among them: a picture nobody read kept its connection | `sw.js` reads each answer to its end at once. Not to be mended elsewhere, so the one change to a file that is nobody's. A test, which the worker as it was fails |
| 56 | The scripted career put its money into towns and shares and could pay for no second company, so it bought seven and the test asks for eight | it sells shares it holds on margin before a purchase; no threshold was changed |

Found when the money of the private half was counted again (the figures are in PRIVATE_MODEL sections 8 and 12):

| | Found | Mended |
|---|---|---|
| 57 | **"Nine per cent behind the index" was the index itself.** The player who stepped into failing companies and won nothing had his money in the bank for 640 days while the index rose 19%; one who did nothing at all ended 9.3% behind in the same 24 worlds | measured with idle money at the index |
| 58 | **The loan of a company brought to court fell from 96 cents to 75 that morning, and was repaid in full in ten weeks:** +17 points a year on the whole account, in twelve worlds of twelve | priced for a sale, and at the hammer's price once it falls |
| 59 | **Opening every auction, to be outbid, was a living:** a fee of 3% for a bid that had cost nothing, in listed cases as well | the first bid costs 2% |
| 60 | **The lender's file was thrown out on the morning it came,** in every career older than a year, so nobody could read before he bid | kept while it is good; the ticket in court shows his own figure beside the market's, and the overheads that no bidder pays for |
| 61 | Whoever bought all of them in court, at any price, and left them alone came out ahead: a sick business that has been through court grows faster than its price said | rivals bid 6% more (`COURT`) |
| 62 | **Suppliers' claims in a private company's case were still priced the old way,** at 19 to 52 cents for what was paid at 74 to 100 ten weeks later: +37 points a year on $50m, in eight worlds of eight | one estimate, `outlook`, for the loans, the claims, the pieces sold before a petition and every page that says what a class will get |
| 63 | **The old owner of an insolvent company was paid in 27 sales of 38,** and suppliers whole in 33 of 44. The unsecured pool was what the last accounts said, 2% to 7% of value | a filing brings the claims that filings bring, for private companies |
| 64 | A first bidder lost his fee when somebody else defaulted | he keeps it, unless the default is his. Private cases first; listed ones filed since January 2027 too |
| 65 | The ticket charged for a first bid, and counted it against his purse, after the day for naming one had passed | asked of the calendar |
| 66 | The figures for the careful rule did not repeat | taken again on 72 fresh worlds |
| 67 | **A private case bound for a plan was sold far too cheaply:** its loan at 64 cents and its suppliers at 14, for what paid 83 and 51. Nobody had to do anything but wait; +9 to +17 points a year on $250m, 24 worlds of 24 | priced on the better of the plan and of the sale that anybody can force |
| 68 | **In the days between a loan being called and the petition** the same paper forgot that the company was in trouble, and what its owner might have to give back | `pv.called`, and `pv.av` carried into the case |
| 69 | The player's own bid raised the price of his own paper, a bid had no ceiling, and winning without the money cost nothing | his bid is left out of the estimate; a quarter over at most; a tenth of the price forfeited. Private cases only |
| 70 | What the first bidder offered was not read, though it tells the price: claims bought when he opened at the page's value were ahead in 100 cases of 103 | read (`OPENED`) |
