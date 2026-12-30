# Private companies: the model

A specification for `js/engine/priv.js` (the register), `js/engine/room.js` (what happens once somebody with a name takes an interest), `js/engine/pref.js`, `js/data/private.js` and `js/ui/screens/private.js`, and for the small changes the rest of the game needs.
It is written on the live branch at 84983d6. Units are the game's: $ millions, trading days (65 a quarter, 260 a year), fractions.

Figures marked *measured* come from a prototype on a copy of this engine: the register below, run beside whole worlds. *Drawn* means the rules as written, simulated on their own. Everything else is a design figure, and section 15 names the test that has to confirm it.

## 1. What is decided, and why

**Sixty private companies, on a register of their own.** They are full `Company` records in `S.cos` with their loans in `S.debts`, made by `makeCompany` and run by `opsWeekly`, `capital`, `closeQuarter` and `financing`.
They are *not* in `S.order`. Their list is `S.pv.order`, and the engine is lent to them for a moment at a time:

```js
export function within(S, f) {            // run ordinary engine code on the private register
  const p = S.pv, keep = { rng: S.rng, nid: S.nid, order: S.order, news: S.news, ents: S.ents };
  S.rng = p.rng; S.nid = p.nid; S.order = p.order; S.news = p.wire; S.ents = {};
  try { return f(); } finally { p.rng = S.rng; p.nid = S.nid; p.order = S.order; p.wire = S.news.filter((n) => n.key.startsWith('pv_')).slice(-60); Object.assign(S, keep); }
}
```

Random stream, id counter, list of companies, newspaper and people are all exchanged. With `S.ents` empty, `assignLenders` leaves the whole of a loan with `ST`, so no fund's book changes. What the engine itself says of a company (a dividend cut, a missed coupon) is not kept: the wire holds only what this module writes.
`H.lent` says whose stream is in place. A call inside a call of the same half runs straight through; one inside the other half's throws.

| | Private companies in `S.order` with a flag | A light second-class record | **Real records, own register** |
|---|---|---|---|
| Walkers of `S.order` to be guarded | 105 uses in 36 files. Most ask for `status === 'public'`; about a dozen do not, among them market shares, buyers of divisions and every draw in `marketDaily` | none | **none**: what is not on the list is not walked, now or in code written later |
| World untouched | no: the first daily mark moves `S.rng` | yes | **yes**, *measured*: public state byte for byte the same after 520 to 650 days in three scenarios, and again after 400 in two |
| Deals, `manage`, LMT, court, forecasts | work | need a second version of each | **work**: a company joins `S.order` when somebody named touches it |
| Cost a day | 2.5 to 4 ms if marked daily | little | **0.2 ms** on days of 9 to 12 ms, 2% (as built: sixty weeks in 1.0 to 1.8 ms); fifteen in play add 0.6 to 1.0 ms, so 11% at worst. *Measured* |
| Save | about 25% within a year | 1% | 5% at the start, 11% after two years (section 4) |

**Quiet and in play.** A company on the register is *quiet*. It comes *into play* when the player, a raider, a fund or a listed company comes to own shares, preferred or loans in it, or signs to buy it.
`wake(S, id)` moves its id from `S.pv.order` to the end of `S.order`, and from then on it is an ordinary private company: marked daily, audited, open to every engine, on the public dice. `sleep(S, id)` sends it back when no named party holds anything and nothing is pending.
So nothing in the public world changes until the player owns something, or a rival does because the player started the contest. From that day the public dice fall differently, as they do after any trade that makes somebody react.

**What this costs in truth.** While nobody named is involved, a quiet company never floats, never sells to a listed company and has no page in the court, because each of those would move a public price. Its life is on its own wire instead: sponsors sell to one another, founders raise rounds, families sell to unlisted buyers,
some fail, and some of those file and confirm a plan (section 8). The codex entry `register-of-private-companies` says so in two sentences.

## 2. What the player sees and does

A page, **Private**, under Raiding, second after Deals: what is done there is buying companies, and a sixth name would not fit the row under Markets (docs/EXPANSION.md, section 3). Stocks leads to it as well. It opens on what is on offer now, usually three to six things:

- *For sale.* Ollerenshaw Gravel & Sand, Omaha. Kestrelgate Partners advising. Final offers due in 31 days.
- *In trouble.* Molar Alliance, Nashville. The first lien has organised. A holder of $18m would sell.
- *Borrowing.* Hold Still Veterinary Group, Denver, $310m, to pay its owner a dividend.
- *Raising money.* Chartroom Health, Nashville, $25m of Series C.
- *Wants out.* A cousin at Ostermann Pickle & Brine, 6% of the company.

Below that, what he holds, and the directory of all sixty with a search box. Any company in the directory can be telephoned, on offer or not.

**What he can do:** buy the whole of one; step into one that is failing; lend to one, or buy a loan from a lender who is tired; buy part, as preferred from the company or shares from a holder; sell, or wait to be sold.

**What he knows comes in four stages**, and each page says which he is at. `known(S, co)` returns 0 to 3. Information rights come with control, with a board seat (a tenth of the company in preferred) and with a private loan (`informed(S, co)`).

| | How | What is shown |
|---|---|---|
| 0 Hearsay | always | Trade, town, owners and what they say. Sales to one significant figure. "People who guess say $180m to $270m" |
| 1 The book | sign a confidentiality agreement; free, and it binds | Sales, EBITDA as the seller states it with the add-backs listed, debt and cash, the banker's range. Cash was a secret in the first draft, but an offer is a price for the business, and nobody can turn it into one for the shares without what is owed net of what is in the bank |
| 2 The accounts | pay for diligence, or hold information rights | Four quarters of statements, EBITDA to within 1.5% or 2.5%, overheads against an ordinary company in the trade, the loan documents, and what the lawyers found, if they found it |
| 3 Control | own it | Everything, as for any company he runs |

There is no price history, because there is no price. The page prints the last round or the last sale with its date, and a value today by multiples of listed companies, which moves with them.

The confidentiality agreement runs for a year. It bars the group from buying shares or loans in that company from individuals, and from calling its owners except through the bank. Learning the accounts in an auction and then buying the cousin's 6% is what such agreements are written to stop,
and what they say about use binds even where they say nothing about standing still (*Martin Marietta v. Vulcan*, 68 A.3d 1208 (Del. 2012)).

### Example 1. Two family companies, bought and run the same way

Both were played on the prototype in one world, Present day: family machinery makers with fat overheads, bought at 16.5% over the value of the business, half of it borrowed. The buyer cut the overheads and stopped, spent 30% more on plant, hired a better chief executive if the search found one, and put it up for sale after three years.

| | The middling one | The bad one |
|---|---|---|
| Sales, EBITDA | 210, 33.1 | 322, 52.3 |
| Overheads, share of the trade's normal margin (ordinary is 12%) | 27% | 33% |
| Business worth; equity as a going concern | 328; 296 | 377; 368 |
| Price for the equity | 350 | 430 |
| Borrowed; his cheque and costs | 164; 224 | 188; 255 |
| EBITDA 3.3 years later | 53.9 | 48.4 |
| He is paid | 336 | 231 |
| His money, and the index meanwhile | 1.50 times, 1.41 | 0.91 times, 1.41 |
| A year over the index | +2.3% | -12.8% |

The premium he pays and the premium he is paid nearly cancel. What is left is the improvement, less fees, less what the trade did meanwhile. A business with no fat on it, bought at the same premium, does not beat the index, and which kind it is stands in the accounts and not in the book.

### Example 2. A Series C, a bad year, and four endings

A software company with 10.0m common shares. Business and cash are worth $124m and it wants $20m. By the model of section 5 one-times preferred is worth its price at $146m before the money, 18% more than the business, because the preference is worth something. That is the well-known gap between a post-money figure and a value.
He asks for participation as well, which the model would put at $234m. They read the paragraph twice and hand it back. He takes the plain series at $120m, because nobody can sell it on: $12.00 a share, 1.667m shares, 14.3%, a board seat.

Two years on it needs $12m at $6.00. Broad-based weighted average: 12.00 x (11.667 + 1.000) / (11.667 + 2.000) = **$11.12**, so his $20m now converts into 1.80m shares.

| Sold for (equity) | His Series C | Series D | Founders |
|---|---|---|---|
| $25m | 15.6 | 9.4 | nothing |
| $60m | 20.0 | 12.0 | 28.0 |
| $110m | 20.0 | 15.0, converts | 75.0 |
| $220m | 28.7, converts | 31.9, converts | 159.4 |

Between $32m and $153m he does not care what it fetches, and the founders do. That is what a preference is, and why the board seat comes with a duty.

### Example 3. A loan that is looked after

A sponsor's company with $10m of EBITDA borrows $55m. The documents let it add back a tenth, so covenant EBITDA is $11m and opening leverage is 5.0 times. He lends $30m at 5.25% over the policy rate and 98.5, with a covenant 35% above the opening ratio: 6.75 times, *tested every quarter*. EBITDA can fall 26% before it breaks.
He is more than half of the class: he is the Required Lenders. At a 4.0% policy rate that is $2.8m a year.

A customer leaves and EBITDA falls to $7.0m. The reading is 55 / 7.7 = 7.1 times. He has a letter: waive for half a point and 50 basis points (his part of the fee $150,000), ask the sponsor to put money in, reserve his rights at the default rate, call the loan, or take the company. He waives, and the limit is reset to 8.2. A year later it breaks again and the sponsor will not pay.
The company also owes $12m of convertible notes, a $10m seller note and $8m to its trade creditors, and has $20m of Series B outstanding. In chapter 11, with $2m of cash and $5m of costs, `waterfall` gives:

| Worth | Unitranche 55 | Convertible notes 12 | Trade 8 | Seller note 10 | Series B 20 | Common |
|---|---|---|---|---|---|---|
| 48 | 43.0 (78%) | 11% | 8% | 0 | 0 | 0 |
| 75 | paid | paid | 57% | 5% | 0 | 0 |
| 100 | paid | paid | paid | paid | 12.0 (60%) | 0 |
| 125 | paid | paid | paid | paid | paid | 17.0 |

The convertible is an unsecured note and nothing more: the option in it is gone. It is whole at 75 because the seller note turns over what it collects (section 510(a)); trade is no party to that agreement and keeps its share and no more. The preferred is an interest and not a claim, behind the last creditor and ahead of the common.
At 48 he gets $23.5m, and with two years of interest he is about level.

## 3. The sixty

`js/data/private.js` exports `PRIVATE`: `{ t, n, i, hq, y, d, ev, q, own, who: [{ n, r, age? }], fund?, hook }`. `t` is a code of **five letters**, an id and not a ticker: the page says "no ticker". `newTicker` makes two to four letters, so the two can never meet.
A company that floats takes a proper ticker (section 7). No first word of a name may be one that `events.js newName` could build, or the flotation desk would draw once more: a test compares the lists, and these passed it.

**Every town is real**, and all sixty are head offices the game has already, which is where a lost plant can show in a municipal issuer's tax base (section 9). Companies and people are invented. They were looked up against real companies on 26 December 2026: seventeen of the sixty and six of the twelve sponsors were replaced, and one code was changed. No trademark or company register was searched.

| | Code, name, trade, town, enterprise value at the start ($m) |
|---|---|
| **Families, 22** | OSTMN Ostermann Pickle & Brine FOOD Grand Rapids MI 210 · KESSL Kessler-Boyd Pumps MACH Dayton OH 160 · PLNGR Pellinger Brothers Masonry Supply BLDG Scranton PA 95 · OLLRN Ollerenshaw Gravel & Sand BLDG Omaha NE 240 · PRUET Pruett Candy Works FOOD Chattanooga TN 120 · HAUGN Haugen Tool & Die MACH Rockford IL 70 · MRCHT Marchetti Produce Terminal AGRI Philadelphia PA 130 · CRSPN Crispin Linen Service HOUS Memphis TN 85 · EKHRT Eckhart Casket Company HOUS Evansville IN 140 · SLKWT Slack Water Ferry Lines TRAN Portland ME 45 · APLWH Applewhite & Daughters Fasteners AERO Wichita KS 190 · DORYS Second Dory Seafood FOOD Gloucester MA 75 · RUGLS Ruggles Leather APPR Worcester MA 60 · NETTL Nettle & Sons Lumber BLDG Coos Bay OR 175 · VNDRM Vandermeer Coach Lines TRAN Kalamazoo MI 90 · PRDEX Prideaux Theatres MDIA New Orleans LA 55 · CNDLR Candelaria Salt CHEM Wichita KS 260 · KWLCZ Kowalczyk Provision FOOD Milwaukee WI 320 · CRKIL Crooked Kiln Glass PACK Toledo OH 205 · TTRSF Tattersfield Hotels LEIS Savannah GA 480 · NYGRD Nygaard Grain AGRI Fargo ND 410 · APPLG Applegarth Department Stores RETL Harrisburg PA 150 |
| **Sponsors, 20** | MOLAR Molar Alliance HOSP Nashville TN 620 · HLDST Hold Still Veterinary Group HOSP Denver CO 880 · DWNHL Downhill Drain & Sewer BLDG Columbus OH 340 · BLUBK Blue Bucket Car Wash RETL Phoenix AZ 410 · TMPRT Temperate Mechanical Services BLDG Charlotte NC 520 · CNTRA Contra Entry Systems SOFT Boston MA 1,150 · LSTKT Lost Ticket Parking TRAN Newark NJ 230 · TWLVV Twelve Visits Therapy HOSP Tampa FL 290 · LTPCK Late Pickup Childcare HOSP Indianapolis IN 360 · RENZO Uncle Renzo's REST Buffalo NY 450 · IRNHB Iron Habit Fitness LEIS Scottsdale AZ 310 · UNTCL Unity Closures PACK Reading PA 760 · HEXHD Hexhead Aerostructures AERO Hartford CT 980 · UNDRT Under the Table Pet Foods FOOD Joplin MO 540 · SLVNT Solvent Sciences CHEM Baton Rouge LA 430 · UMBRL Umbrella Brokers Group BRKR Chicago IL 1,400 · QTACR Quiet Acres Memorial HOUS Birmingham AL 380 · EMPTY Empty Mile Logistics Partners TRAN Little Rock AR 300 · SUTUR Suture & Staple MEDD Minneapolis MN 560 · SLWLN Slow Lane Radio MDIA Tulsa OK 190 |
| **Founders with backers, 13** | TLTWK Tiltwork SOFT Austin TX 240 · PRCLM Parcelmate INET Atlanta GA 180 · CHRTR Chartroom Health SOFT Nashville TN 320 · TUESD Tuesday Launch AERO Cape Canaveral FL 410 · FUROW Furrow Genetics BIOT Des Moines IA 150 · WHRAS Whereas SOFT New York NY 85 · HLFCL Halfcell SEMI San Jose CA 290 · ELBOW Elbow Robotics SEMI Pittsburgh PA 130 · PNLSS Painless MEDD San Diego CA 95 · GHOST Ghost Larder INET Oakland CA 60 · TNDRF Tenderfoot Pay SOFT San Francisco CA 520 · NNPIN Ninepin Therapeutics BIOT Cambridge MA 210 · LGLOV Left Glove INET Seattle WA 140 |
| **Employees, 5** | MLRCE Millrace Grocers RETL Des Moines IA 360 · DDRVR Designated Driver Brewing FOOD Fort Collins CO 110 · SCAFF Scaffold Workers' Supply BLDG Cleveland OH 85 · CHPEL Chapel & Quoin Printing PACK Rochester NY 140 · SPNTR Span & Truss Engineering MACH Kansas City MO 270 |

Twenty reserves in the same form replace companies that are bought, floated or wound up: one appears every 43 trading days while fewer than 56 are left. When the reserves run out no more come. *Measured:* 2 to 13 of them are used in ten years.
No text here may count from a year: the game begins in 1987, 2009, 2021 or 2026. Ages run from the first day; a founding date later than the game is brought forward with it.

Descriptions and owners are in the voice of `companies.js`. Four that set the tone:

- Pellinger Brothers Masonry Supply. "Brick, block and mortar for four counties. The brothers have not spoken in seventeen years and share a desk." *Hook:* either will sell if the other does not know.
- Eckhart Casket Company. "Third generation. Demand is described as steady." *Hook:* Ilse Eckhart, 81, three children, none of whom likes the product.
- Molar Alliance. "410 dental practices and one logo. Same-store growth excludes the stores." *Hook:* the dentists were paid in shares, and have begun to ask what a share is. How long a fund has held a company is said from its clocks and not written down.
- Whereas. "Software that tells lawyers what they have agreed to. Renewal is high, which the founders ascribe to the product." *Hook:* it was sold to forty firms before anybody read the contract.

**At birth.** Quality .52 families, .55 sponsors and employees, .62 founders, sd .13. Debt over EBITDA: families U(0, 2.4), sponsors U(4.2, 6.2), employees U(1, 3.2), founders none; never over .68 of value. True EBITDA differs from the book by the engine's `co.hid`, sd .06, mean .02 against the buyer.
**A third of families are neglected:** `co.lax` U(.16, .24) against U(0, .06) for the rest, with `co.fat` at `fatNorm(co)`, so overheads settle near 30% of the trade's normal margin and stay there under the same management. Their margins start net of it. This is what a new owner is for.
**Two sponsors' companies start in trouble**, Molar Alliance and Iron Habit Fitness, with the loan due in 90 and 150 days. At a quarter off EBITDA and debt capped at .68 of value both were worth half as much again as they owed, always got their extension, and could never be stepped into: the door to the court was painted on. They now have quality about .21, too many managers (`lax` .13), and debt of 1.0 to 1.18 times the business. **They open at the margin the engine will keep them at** (`runMargin`). At first they stood an eighth under it, and a buyer was paid for waiting: the business was worth 19% more half a year later by itself. No other company is born with a margin on its way anywhere either: overheads are in it on the first day, and the cost of a listing is not. *Measured* in sixteen starts: value .87 to 1.03 times the debt, the loan asked at 77 to 81 cents.

Sponsors are the twelve houses the game already names (`PE` in manage.js and `SPONSORS` in ch11.js, now `HOUSES` in `data/private.js`, each at the place in the list it had, so no dice move), so the fund that takes a company in court may be the one selling another.

**A sponsor has two clocks.** A buyout fund has a term of ten years with one or two extensions of a year, buys in roughly the first five, and keeps a company four to seven.

| Clock | Year | What happens |
|---|---|---|
| Holding, `(day - fund.in) / 260` | 2 to 4 | a dividend loan, 30% a year, if leverage is a turn under where it began and `mac.cr < 1.5` |
| | under 3; 3 to 4; 4 to 7; after | for sale at 2%; 8%; 25%; 35% a year |
| Fund, `(day - fund.v) / 260` | 9 | for sale at 45% a year |
| | 10 | the investors grant an extension, and the wire says so |
| | 11 to 12 | it must go: three in five are sold through a bank to somebody who knows it, two in five go into a continuation vehicle, where the fund sells to itself with a bank's opinion. Other bids are invited and may be the player's |

**Different owners want different things.** `own` sets why they sell and which terms they like. It does not set a cheap price: see section 6.

| | Sells the whole, a year | Because | Rollover | Seller note | Earn-out | Escrow |
|---|---|---|---|---|---|---|
| Family `fam` | 7%; 20% once the head is over 75 or there is a feud | succession, a feud, estate tax | likes it, +5% of the part | takes it | takes it | takes it |
| Sponsor `spn` | by its clocks | investors want their money | refuses | refuses | refuses | costs 6% of the escrow: it has to distribute |
| Founder `ven` | 18% | the next round is a worse one, or an offer | likes it, +8% | takes it | likes it, +5% | takes it |
| Employees `esop` | 5% | the plan must buy back the shares of everyone who retires (IRC 409(h)) | refuses | refuses | refuses | takes it |

**Who buys, while nobody named does.** Were every seller to sell to a fund, funds would own two thirds of the register in ten years. So: a family sells to a fund 65%, a competitor 20%, its employees 15%; a fund to another fund 70%, a competitor 12%, a rich family 10%, employees 8%; founders to a fund 70%, a competitor 30%; employees to a fund 80%, a competitor 20%; lenders to a fund 65%, a competitor 20%, a rich family 15%. A company sold to a competitor leaves the register and keeps its page.

An employee-owned company is sold by its trustee, who may not take less than adequate consideration (ERISA 3(18) and 408(e)): 15 more days for the opinion. Where the deal is a merger or a sale of the assets the members vote (IRC 409(e)(3)), and say yes nine times in ten; a sale of the trust's shares is the trustee's own decision.

## 4. State

`S.pv`, created by `open(S)`; absent in an old save until its first load.

| Field | Meaning | Size |
|---|---|---|
| `v`, `d0` | 1, for later editions; the day it was opened | 10 |
| `rng`, `nid` | own stream, seeded `hash(S.seed + '|private')`; own counter from 5,000,000. Municipal ids begin at 7,000,000, and both kinds of letter lie in one inbox | 40 |
| `order` | quiet companies | 0.5 KB |
| `wire` | last 60 private notices, in the shape of `S.news` | 12 KB |
| `live` | processes, below | 5 x 1 KB |
| `outs`, `tally` | what an agent is asked to sell, `{ id, co, debt, q, due, px }`; what he has paid for things in here and had back | small |
| `seen[id]` | dossier: `{ ca (day signed), lvl, d, exp, e, err, dep (how deep), flaw (found), cost (spent on it), dig: { dep, due, as }, look (day the lender's file comes) }` | 0.1 KB each, dropped when stale |
| `cool[id]`, `call` | day until which an owner will not take a call; day of the last call | small |
| `was` | five-letter codes of companies that floated, to their tickers | small |
| `res`, `mail` | next reserve; day of the last unsolicited letter | 20 |

`co.pv`, on every company of the register, quiet or in play, until it floats:

| Field | Meaning |
|---|---|
| `own` | `'fam' 'spn' 'ven' 'esop' 'len'` (lenders who took it over); in play also `'you'` and `'co'` (a rival or a listed company) |
| `who` | `[{ n, r (role), w (share among the outside owners), age? }]`. Weights, not share counts, so there is nothing to keep in step with the register of holders |
| `fund` | sponsor: `{ n, v (day the fund closed), in (day bought), px (equity paid), l0 (leverage then) }` |
| `quiet` | on `S.pv.order` |
| `last` | `{ d, v, how }`: the last price anybody paid, for the page only. No code prices from it |
| `adj` | add-backs in the book, share of EBITDA: .04 to .18, .06 to .25 for sponsors |
| `flaw` | null or `{ k, x, out }` (section 6). Hidden |
| `hurt` | in trouble: `{ d, due, why, stage: 'offer' or 'court', out }` |
| `paid`, `cover`, `earn`, `bills`, `cuts` | after a purchase by the player: `{ d, ev, eq, cheque, from }`, protection, the later payment, what is being paid off by the quarter, and how much cutting there has been |

`co.legalFT`, the field ch11.js reads already: one entry `{ d, amt, to: 'SPN' or 'FAM' or 'PUB', kind, grade, n }` for every dividend, buyback and recapitalisation of a quiet company, `n` the name of the fund, `grade` from `solvency(snapshot(S, co))` on the day, kept 1,040 days. Section 8 says why.

Preferred stock is an entry in `S.debts` with `kind: 'PREF'` and `rank: 70`, listed in `co.pref` and **not** in `co.debt`: `{ face (preference and accrued dividend), n (shares on conversion), cp, part: 0 or 2, div: 0 or .06, seat, red (day redemption may be asked) }`. `ST` holds what the earlier backers hold.
It is registered, moved, audited and valued through `moveDebt`, `port.debt` and `D.px` as they are; it is no part of `totalDebt`, leverage, default odds or interest, because it is not in `co.debt`. Every field the interest code reads is set so that it does nothing: `cpn 0, fix true, amort 0`, `mat` far away.

A private loan is an ordinary `TL` with `D.pv = { ill: .015, cush, w (day last waived), n (waivers), d0, cost }` and `docs.cov = { max, spring: false }`.

A process: `{ id, co, kind: 'sale'|'hurt'|'loan'|'paper'|'round'|'stake', d0, due, stage: 'open'|'court', bank, n (rivals: hidden), few (credit was tight when it opened), called and k (an owner who was rung, and the premium he asks), sells: [{ k: 'loan'|'claim', debt, amt, off }], raid, mine: { as, ev, debt, roll, note, earn, cover, d } or null }`. `ev` is the price of the business and the parts are fractions of the price, because cash and debts move until the day.

**Size,** *measured* against an opening save of 2,810 KB: 206 KB at birth (7.3%) as built; the prototype had no quarters behind it. Quarters are kept without what is nought or can be worked out (`slim`, and `swell` to read them), which saves 65 KB. A quiet company keeps no price history, no loan history, and its last **four** quarters instead of 44; numbers are cut to seven figures after each close. Then: companies 79 KB, quarters 136 KB, loans 74 KB, the rest 20 KB, dividends paid under 10 KB, in all about 290 KB or 10% of the opening save after ten years, for good.
A company in play grows like any other, 8 KB at first and 27 KB after eight years.

## 5. The model

### Running quiet companies
Each has its weekday, `hash(id) % 5`, and its books close on that weekday (`rd % 5`), so a quarter is thirteen visits and the close falls on the day. On it, inside `within`: `opsWeekly`; five days of `outlookDaily`'s news in one draw; interest on cash; shocks (below); `closeQuarter` if the close falls in the coming week; `refreshLiquidity`, `capital`, `hazard`; `co.px`; the entries in `co.legalFT`.
`sentDaily` and order flow are not run: nobody trades it. `co.sent` stays 0, so value follows `S.mac.mkt`, the trade's multiple and its accounts, as one linked economy should. `mg.pay` is .65 for families, .4 employees, 0 sponsors and founders; cash over a sixth of sales goes to the owners after the year's last close.

### Shocks
A listed company in this game is a portfolio of customers. A small one is three of them. On the private stream:

| | Chance a year | Sales lost | Margin | Good year instead |
|---|---|---|---|---|
| Family, employees | 5% | 12% to 35% | 1.5 x loss x normal margin, for a while | 6%: sales up 8% to 22% |
| Sponsor | 26% | 12% to 40% | 1.8 x | 6% |
| Founder | 10% | 45% to 65%, quality -.15, growth halved | none left to lose | 10% |

*Measured* on 300 to 320 sponsor company-years each, at 4.2 to 6.2 times EBITDA: payment default 0.9% a year in the Present day and 3.3% after the flood, recovery 68% to 80% on thirteen cases. Leverage above the covenant, with the add-back in both the opening figure and the test, and the ratio reset after a waiver or a new loan:

| Cushion | Present day | After the flood |
|---|---|---|
| 25% | 12.8% a year | 15.7% |
| 35% | 9.7% | 13.2% |
| 45% | 6.2% | 11.5% |

So twenty sponsors' companies break about two covenants in a quiet year and three in a bad one. With the defaults that should put about one company a year in trouble when times are good and two to four when they are not; the sponsors' chance is the constant to turn if it does not. *As built* at 18% it was 0.7 to 1.4 a year over ten years in four worlds, half of what was wanted, because surplus cash goes to the lenders between dividends. It is 26%, and the four worlds give 0.8, 1.9, 1.5 and 2.7 a year, with one filing in two.

**What passes is priced as passing.** The margin comes back at 5.5% a week, as every margin does. What a lost customer takes off it for a while is kept in `seg.dent`, points of margin on their way back, and `segEV` pays for `MENDS` = .95 of it at once; at a founder's company so is the money still being spent on growth that is not coming. A season in court (12% of the normal margin) goes the same way. The wire announces every lost customer and everybody can read a petition, so nothing hidden is used.
Without this the week after a lost customer was the time to ring every owner. *Measured,* sixteen starts, value 26 weeks later with nobody touching anything: after a lost customer 1.02 times (it was 1.70), the two sick companies .99 (1.08), the others 1.04. No division of a listed company has the field. `opsWeekly`, `project` and `projectCompany` let it fade alike (`heal`), and a merger of divisions weighs it.
With damage priced so, companies break covenants as often and are thrown to their lenders a little less: 1.5 to 1.8 a year in trouble over twelve worlds of ten years, against 1.5 to 2.0.

### Growing companies
`seg.vc = 1` marks a business that spends its margin on growth. Two lines, both zero for every existing division:

- `opsWeekly`, `mgnTarget` (forecast.js) and `project` (manage.js): target margin less `6 x g x normal margin`, for g above 0. At 30% growth a software company loses 27% of sales; as growth fades at 45% a year, the margin arrives.
- `segEV`: put that spending back into the margin, and replace `growX(g)` by `1 + 1.6 g²`, which is what the engine's own future is worth with a 9% yearly chance of failure.

A founder's company with less than nine months of cash raises a round of about 1.6 years of burn (median 7% to 10% of its value). If that is over 28% of its value there is no round: the employees and the product are sold for what they fetch, preferences first.

### What the whole of a company fetches
**The premium is on the business and not on the shares.** One function in deals.js, used by the sale process, rivals' limits, owners' asks and `leave`, for every company with `co.pv`:

```js
export function whole(S, co, p, mix = 0, truth = true) { // $mm for all the shares. p: premium on enterprise value. mix: weight on the insiders' view
  const k = capital(S, co), f = mix ? fundEV(S, co, truth) * Math.exp(.5 * assetBeta(co) * S.mac.mkt) : 0, EV = k.EV * (1 - mix) + f * mix, V = k.V - k.EV + EV;
  return Math.max(equityValue(V, k.D, k.vol), V * .0015, V + p * EV - k.D);
}
export const PVP = { lo: .11, hi: .17, trade: .02, vc: .08, win: .17 }; // a buyer's premium, U(lo, hi); more if it is in the trade; more for a founder's company; what the best of several bids comes to
```

Both arms rise by at most a dollar for a dollar of debt repaid, so money put in before a sale comes back once and not at a premium. `shopTerms` for `co.pv`: from `whole(S, co, k (lo + t))` to `whole(S, co, k (hi + t))`, never over `whole(S, co, k (hi + t), .6, truth)`, `k` the ripeness, `t` the trade's extra; `dry` below .95 of `whole(S, co, -9)`.
For `co.pv`, `ripeness` runs from three months to **two and three quarter years** after control, against eighteen months for a listed company: `(held - .25) / 2.5`, at least .1. There is no screen price to argue with, and every buyer's first question is what he paid.
**A flotation begins the clock again.** `goPublic` writes `co.listed`, and `ripeness` runs from the later of that day and the day he took control. A private company sold directly after eighteen months brought 1.06 of its marked equity, and 1.23 when it was floated that morning and sold as a listed one; now .97. **What he knows is wrong with it comes off the price:** `disclosed(S, co)` is the middle cost of a fault his own accountants found and that has not come out yet.

**Every other company** keeps its premium on the share price, as listed deals are quoted, so listed worlds do not move. There the same door is shut by age: `cap.contribute`, and shares his group buys in `mg.issue`, add `{ d, amt }` to `co.fresh`, and `shopTerms` takes its premium on `ref - fresh / shares` and adds `fresh / shares` back, where `fresh = Σ amt x (1 - ripe)` and `ripe` is the clock of `ripeness` run from that day.
**By whatever road it comes.** A start-up filled with money and sold to the company for a cent, or a division, is his own money too: `closeFull` and `closeSale` call `putIn` with what the thing was worth less the cash paid for it, for the part that was his.
*Measured:* repaying four fifths of the debt just before a sale raised the bid by exactly $1.00 per $1 on 49 private companies. On 73 listed ones it raised it by $1.35 as the game stands and $0.99 with `co.fresh`, $1.04 at most.

### Preferred, and how it is priced
Two ways out, weighed: what practice calls the hybrid method. Either the company floats and everything converts, or it is sold and the paper takes the better of its preference and its shares, priced as options on the business by breakpoints.

```js
// s: [{ L: preference, n: shares on conversion, part: 0 | 2 }], N: common shares. All series rank equally.
const steps = (s) => s.flatMap((x, i) => { const o = x.L / x.n; return x.part ? [[0, i, 1], [(x.part - 1) * o, i, 0], [x.part * o, i, 1]] : [[o, i, 1]]; }).sort((a, b) => a[0] - b[0]);
export function split(V, D, vol, s, N) {
  const L = sum(s, (x) => x.L), C = (k) => equityValue(V, D + k, vol), E = C(0), out = s.map(() => 0), on = s.map(() => 0); if (!s.length) return { E, com: E, pref: out };
  let com = 0, k = L, c = C(L), p = 0; s.forEach((x, i) => { out[i] = (E - c) * x.L / L; });
  const conv = () => N + s.reduce((a, x, i) => a + on[i] * x.n, 0), pay = (v) => { const n = conv(); com += v * N / n; s.forEach((x, i) => { out[i] += v * on[i] * x.n / n; }); };
  for (const [q, i, y] of steps(s)) { if (q > p) { k += (q - p) * conv(); const c2 = C(k); pay(c - c2); c = c2; p = q; } on[i] = y; }
  pay(c); return { E, com, pref: out };
}
```

`classes(S, co)` returns `E x [f x (as if converted) + (1 - f) x (split, scaled to E)]` for the common and each series, with
`f = .33`, the share of founders' exits that are flotations; `T = min(6, 1 + 1 / rate of exit)`, 6 years for founders; `split` run at `vol x sqrt(T / 3)`, because `equityValue` looks three years ahead; and `L` the whole preference with dividends to that day, discounted: `face x (1 + div x T) x exp(-yld(S, T) x T)`. `com` and the series add up to `E` to the last cent.

`premoney(V, D, vol, A, N, terms)` is the valuation at which paper costing A is worth A, by bisection. With 25 raised on a business of 100 at volatility .45: common 100, one-times preferred 129, with a 6% cumulative dividend 164, participating to twice 175. *Drawn,* 120,000 exits for each of nine cases: per dollar paid at the model's price, participation was worth 1 to 4 points more than plain preferred and a dividend always less than plain.
**A term is offered only if its price is within 1.35 times that of plain preferred.** Beyond that founders will not sign, whatever the arithmetic says. Dividend and participation are not combined.

The payout at a sale is not a value but arithmetic: `payoff(E, s, N)`, same steps, every holder taking the better of preference and conversion. A dividend is paid with the preference and lapses on conversion. Anti-dilution is the broad-based weighted average, `cp x (A + B) / (A + C)`: the preference does not move, `n` does.

### What a private stake is worth to its holder
`worth(S, eid, co)` for shares and `carry(S, eid, D)` for paper, a price a share and a price per dollar of face, used by `account`, `portMV` (through `inHands`), `debtReq` and the league table:

| Held | Carried at |
|---|---|
| Shares in a company with `co.pv` that the group does not control | .82 of the going-concern value of the share |
| Preferred | .85 of `D.px` |
| A private loan | `D.px` less 1.5 points |
| **Any of them in its first 260 days** | the lower of that and what he paid |

All of it needs **100% margin.** No purchase raises anybody's net worth on the day. That is the cost of illiquidity; what it pays is in section 12.

### Lending
The margin is `quoteDebt(S, co, { priv: true, ... })` plus **1.5 points**, and the loan carries the same 1.5 points as `D.pv.ill`, which `debtPx` adds to the yield it discounts at. `debtPx` caps any loan with `D.pv` at par, since the borrower may repay it at par after 130 days. So the spread is pay for not being able to sell, and cannot be sold.
*Measured* on 299 loans to sponsors' companies in four scenarios: carried on the first day at the cash paid, never above it; sold at once, fee handed back, a loss of 1.5 at best and 2.8 in the middle; sold after 130 days, the price is 1.3 to 2.2 under cost in the middle and never above it. Coupons: 4.8 points over the policy rate in the Present day, 7.1 after the flood; second lien 1.5 to 2 more.
An unlevered lender earns 8% to 10% before tax and losses, trails the index in most years, and cannot borrow against it.

## 6. Actions

All through `act`, all with a pure `preview` of the same name in `priv.js` returning `{ ok, why, msg, warn: [], ... }`. Limits are per group (`root(S, as)`). **Only a purchase of the whole may be made by a company he controls. Loans, preferred and blocks he buys in person**, with his own money: a company that borrows at 5% to lend at 9% is the oldest carry trade there is.

| Action | Parameters | Does | Refuses, among others |
|---|---|---|---|
| `pv.sign` | `proc` or `co` | Confidentiality agreement; stage 1 | "The bank asked who you were, and then asked again." (reputation under 25, or no way to pay a tenth of it) |
| `pv.dig` | `co, depth: 'quality'|'full'` | Diligence on the whole. `quality`: max(.05, .15% of EV), 15 days, EBITDA ±2.5%, finds a flaw 35% of the time. `full`: max(.25, .6%), 25 days, ±1.5%, 85%. Good for 130 days | "The room is open to bidders. You have not signed anything." · "The accountants are still in there." |
| `pv.look` | `proc` | The lender's file on a loan or claim for sale: four quarters and the documents, to within 2.5%. max(.05, .2% of the piece), 3 days | "You hold some already. They send you the file." |
| `pv.call` | `co` | Rings the owner of a company not for sale. A letter in 5 to 10 days: no, or a number | "One call a week. You are not selling windows." · "They were asked in March. Families remember, and so do funds." |
| `pv.pass` | `proc` | Says no to an owner who has named a number, or drops out | |
| `pv.bid` | `proc, as, ev (or eq), debt?, roll?, note?, earn?, cover: 'none'|'escrow'|'policy'` | Sealed offer: a price for the business, replaceable until the day, withdrawn with `drop` | "Final offers mean final." · "A fund cannot roll over. It has investors, and they have asked for money." · "That would leave the family with 54% of it and you with the debt." |
| `pv.step` | `proc` | Offers to finance or bid for a company in trouble. It comes into play and files that day (section 8). Costs max(.1, .3% of its debt) for his lawyers | "It has asked for thirty days, and has not had them yet." (an extension is likelier than not) |
| `pv.take` | `proc, amt?` | Shares, a loan or a trade claim from a holder, at the stated price; from .25 | "You signed something. It says you may not." · "Your company cannot. You can." |
| `pv.lend` | `proc, hold, spread, cush: .25|.35|.45` | Offers to lend all or part; from .25 | "That is more than you have, and nobody lends against it." |
| `pv.agent` | `debt, how: 'waive'|'cure'|'reserve'|'call'|'keys'|'sale'` | What the Required Lenders do about a breach | "You hold 30% of the class. The others will decide, and tell you." |
| `pv.join` | `proc, amt, terms: { part, div }, pre` | Takes 10% to 60% of a round, or .25 to 3 as one of several; group under half the company afterwards | "They will take your money at $126m before it. Not at $90m." · "They read the paragraph twice and handed it back." |
| `pv.out` | `co, q` or `debt, face`; then `id`, and `no` | Looks for a buyer: 25 days, then a letter with a number between 70% and 86% of the going concern, or 1.5 to 4 points under a loan's price, 4 to 7 while the borrower is in trouble. (At 1.5 to 4 throughout, a piece bought from a lender who went 2 to 4 under could be asked round the same week, and again until the number suited.) Within 130 days of making a loan the fee goes back | "It is under offer already. Wait and be paid." |
| `pv.redeem` | `debt` | Asks for the preferred to be redeemed, from its fifth year | "The certificate says the fifth anniversary." |
| `pv.vote` | `proc, yes` | Consent of a series he controls, where it has a veto | "The others hold more of the series than you do." |

Messages in the usual voice. `pv.dig`: "Four people in quilted waistcoats have gone to Ohio. Expect a binder on 14 May." `pv.bid`: "Sealed at $356m. The bank will describe every other bid as strong."

### Sales
1. The process opens for 65 days (80 for employees), which is what a sale takes from teaser to final offers. At 45 the page had one or two things on it, because loans, rounds and blocks come only with steps 3 and 4; now it has two on average. Two to five rivals, one to three when credit is tight (`mac.cr > 1.6`). The number is not shown: "several parties".
2. A rival's limit: `whole(S, co, U(PVP.lo, PVP.hi) + PVP.trade if in the trade + PVP.vc if a founder's) x exp(.015 z)`, less the flaw if it found it (70%), never above the cap of `shopTerms`. It is reckoned **on the accounts**: they have done their work.
3. The odds shown for a bid are the chance that it tops 2 to 5 draws of that (1 to 3 if credit was tight when the sale opened, which everybody knew) and what the owner would sooner keep it at, over the error in what the player knows: *measured* on 276 sales, sd 9% and 3% high on the book; 2.5% or 1.5% on the accounts. They are odds **for the day the envelopes are opened**, so they allow for how far a business wanders until then (1.2 times its volatility, 1.7 for a founder's), for a flaw he has not been told of and for a raider who may join. *Measured* on some 1,100 auctions: within 6 points in every band, at each stage. The same thousand tries serve every bid, so a higher one never looks worse.
4. If the player wins, or his called owner agrees, `sign` wakes the company, moves the owners' shares to `FAM` or `SPN`, dates the holding from `fund.in`, and calls `startDeal(S, { kind: 'lbo'|'merger', ..., agreed: true, roll, note })`. Financing, antitrust, reverse fee and closing are `deals.js`. *Measured:* over 900 purchases and resales of private companies by this route, `audit` was empty.
5. If somebody else wins, he has a letter saying who, and roughly at what price. A sponsor's purchase changes `co.pv`. A listed buyer or a raider can only win a process the player has bid in: then the company wakes and `startDeal` runs for them.
6. Between signing and closing the company pays no dividend and takes on no debt, and cash, debt and working capital are trued up to the day (`trueUp`, deals.js): the price of the business is what was agreed, and the shares get what is left of it. One line on the sheet.
7. The sheet says what the cheque is worth on his books the morning after, which is the premium and the fees gone. Without that line the first purchase anybody made showed a loss of a third with no warning.

**Ringing an owner.** One call a week per group. The chance that the owner names a number is three times his yearly rate of section 3, at most .6 and at least .1. A refusal cools him for 130 days, and every holder of that company with him.
The number is `whole(S, co, PVP.win - .01)`, plus `PVP.vc` for a founder and .03 for a sponsor in its first three years: what an auction would be expected to bring, less a little for being sure. A reason to sell sets whether he answers and which terms he likes, and never a price below the market. The one seller who does take less is a fund in its eleventh year, 4 points of enterprise value, and it sells only through a bank, to all comers.

**What the seller compares** is cash plus each other part at what it is worth to him, less the cost of the cover, against the best rival, who pays cash. Each part counts at **its modelled cost to the buyer** plus the taste in section 3, and all tastes together at no more than **3% of the price**.

- *Rollover:* up to 30% of the price, person as buyer only. The rolled value is a contribution to the new company at the deal price. Every old share is cancelled, and the owner holds `roll / (roll + cheque)` of the new ones. At half debt a tenth of the price is about a fifth of the company, and the sheet shows that figure first. Refused if the buyer would have under 50.1%. It counts as that share of `whole(S, co, -9)` after closing, so the seller bears his part of the premium: liking to keep a part adds less than that takes away, and the sheet shows the odds both ways. **He has an agreement:** nobody may buy his part from under him for less than it is marked at, nor in the first three years for less than it was reckoned at when he left it in (`v.paid.sh`, asked in `draft`).
- *Seller note:* up to 15%. A real tranche: `NOTE`, rank 50, 7% fixed, six years, held by the seller, subordinated by contract. Lenders count it. It counts at the price `quoteDebt` gives it.
- *Earn-out:* up to 15%, on **sales** over the two years after closing: nothing at 4% growth, all of it at 14%, straight between. Two years' growth has a middle of 6% and runs from -13% to 26% (*drawn*, tenth to ninetieth percentile), so it pays 42 cents on the dollar, and 42 is what the player is shown and what the seller counts.
  Growth the owner's own settings took away is added back before the test: `earn.cut += max(0, runGrowth(mg₀, ceo₀) - runGrowth(mg, ceo)) / 52` each week, with the settings of the day of closing. A works he closes counts the same way, by `H.onClosure`. Selling, folding, **floating or winding up** the business makes it due in full. On a flotation `H.onFloat` pays it, and whatever else is being paid off by the quarter, out of the bank and puts the rest into a three-year note, and the price of the shares allows for it. Before that `H.beforeFloat` brings out whatever is wrong with it and nobody had found, and he sees the figures again. Booked at its expected value in `otherL`; a general unsecured claim if the company files.
- *Cover:* `escrow`, a tenth of the price for 18 months, pays for any flaw but a lost customer **and one his own accountants had found,** which has come off the price already. `policy`, representations and warranties insurance: limit a tenth of EV, retention .5% of EV; three years for the general statements and **six for tax**. It covers only what his own diligence looked at and did not find: nothing without diligence ("The insurer has asked for the report. There is no report."), the accounts after `quality`, tax and accounts after `full`.
  Premium 3.5% of the limit after `quality`, 1.5% after `full`, at least .15: about 1.4 and 1.9 times what it is expected to pay. It excludes pollution, pensions, lost customers and whatever was found. The money comes from outside the ledger's people (`cash(S, co.id, x, 'other')`).

**Flaws.** One company in five has one at birth; others appear at 2% a year. After a sale they surface at 60% a year, except the pension.

| | What | Costs | Escrow / policy |
|---|---|---|---|
| `site` | something under the car park (CERCLA) | 4% to 12% of EV | yes / no |
| `tax` | sales tax never collected in nine states | 2% to 6% | yes / yes |
| `pension` | a multi-employer plan nobody asked for an estimate. Buying the shares withdraws nobody (ERISA 4218). Withdrawal liability arises when it winds up or closes the last works covered (4203(a)), and in part when it stops covered work at one place while such work goes on at another, which here is what cutting comes to once strength times years passes .5 (4205(b)(2)(A)): half the bill. A division sold as a going concern is no withdrawal, because the buyer takes on the payments with a bond (4204). No company in the building trades has this flaw: their rule is another (4203(b)) | 3% to 10%, a twentieth a year | yes / no |
| `books` | sales booked early | EBITDA 8% to 18% lower | yes / yes |
| `client` | the largest customer has already decided | sales down 12% to 25% | no / no |

A flaw found takes its middle cost off the price in every later calculation, for rivals and seller too.

### Lending
A sponsor's company borrows on a purchase, a maturity or a dividend. The market's margin is `s* = quoteDebt(priv).cpn + .015`. The odds of winning: `1 / (1 + exp((s + (.35 - cush) x .025 - s*) / .0035))`, so a tighter covenant is paid for by a lower margin. Fee 1.5 points. Hold any part; `ST` has the rest.
Documents: `genDocs` with `{ prs: 'aff', buy: 'dutch', antiSub: true, jc: true, chewy: true, dd: true, unsub: .05, nong: .05, incr: 0, rp: .05 }`. A direct lender's paper is what the lab's other loans wish they were.

**Loans for sale** come at `D.px` less 1 to 3 points, in pieces of 5% to 30% of the class or .25 to 3 where the holder is a small fund, four a year besides those in trouble.

**The covenant** is tested on every close: `totalDebt / (LTM EBITDA x 1.10)` against `docs.cov.max`, and `max` is the same ratio at signing x `(1 + cush)`. The sheet's "EBITDA down 26%" is `1 - 1 / (1 + cush)`. On a breach, if the group holds more than `docs.thr`, he chooses; otherwise the club does, and shares its fee.

| | |
|---|---|
| `waive` | half a point, 50 basis points more, the ratio reset 15% above where it is. After three the letter says "again" |
| `cure` | the owner is asked for enough cash to repay down to the ratio. It pays if value is over 1.15 times the debt and it has not paid twice already. If not, the letter says so and the breach stands |
| `reserve` | 2 points of default interest, no dividends, re-tested next quarter |
| `call` | the loan falls due today. From here it is `distress`, `lmt.js` and `ch11.js`, as they are |
| `keys` | the parent has pledged the borrower's shares. The lenders accept them in full satisfaction of the loan (UCC 9-620 to 9-622). Offered when value is under the debt; needs the sponsor, who agrees if the common is worth under .05 of the debt, and **every** lender in the class, because forgiving principal is each lender's own affair. If he is the only one, that is him; a club of `ST` agrees one time in two. Twenty days for other secured parties to object |
| `sale` | the agent sells the pledged shares at public sale, on commercially reasonable terms (UCC 9-610; a lender may buy only at a public sale of things like these, 9-610(c)), 25 days. The Required Lenders direct a credit bid, and the agent's bid binds a lender who objects where the collateral agreement lets the agent dispose of the collateral (*In re GWLS Holdings*, No. 08-12430, 2009 WL 453110 (Bankr. D. Del. Feb. 23, 2009)). A lone lender may likewise be kept from suing where the documents, read as a whole, leave enforcement to the agent (*Beal Savings Bank v. Sommer*, 8 N.Y.3d 318 (2007), one judge dissenting). Wins unless somebody pays more than the debt |

After `keys` or `sale` the lenders hold the shares pro rata and `own` becomes `len`. **Trade creditors and every other unsecured claim stay with the company they now own**, and both buttons say so, with the amount. In his own company `keys`, `sale` and `cure` refuse.

### Rounds and blocks
**Rounds.** The founders ask `premoney(...) x U(.75, .85)` for the terms chosen, fixed for the quarter by `mkRng`: an investor who cannot sell does not pay what the model says. The sheet shows at once what each term costs. Earlier backers take the rest at the same price. A tenth of the company brings a board seat and the accounts.
A series votes as one: whoever holds most of it may refuse a sale that pays the series less than its preference, a new series ahead of it, or a dividend. Every series carries the right to ask for redemption from its fifth anniversary.

**Blocks.** Cousins offer 5% to 25% at 16% to 24% under the going concern **as the book has it**, employees of founders .3% to 3% at 11% to 19% under, a sponsor a share beside it at 0% to 6% under, with no seat and no veto. At most two offers a quarter are within the player's means. The company and the other holders have twenty days to take it at the same price, and do so with probability
`.6 / (1 + exp(-(ln(worth / price) - a) / .06))`, `a` the middle of the band above as a log. They know what it is worth and he does not, so what is left for him is the dearer half.

## 7. Ways out

`leave(S, co)` runs weekly over companies in play that the group does not control, on the private stream, at the rates of section 3 times credit weather `clamp(1.3 - .35 cr, .2, 1.3)`.

- **Sold.** To a sponsor, or if `shoppers` finds one, to a listed company through `startDeal`, at `whole(S, co, U(lo, hi) + ...)`. A drag-along brings every holder; appraisal was waived in the agreement (*Manti Holdings v. Authentix*, 261 A.3d 1199 (Del. 2021)). Debt repaid, `payoff` to the series, the rest to the common. A letter with the arithmetic, line by line.
- **Floated,** instead of a sale, for a third of founders' and a quarter of sponsors' exits: equity over $250m, `ipoWindow` open. All preferred converts. `goPublic`; his shares are locked up for 26 weeks like everybody's. The company loses `co.pv` and takes a ticker: `rename(S, old, newTicker(S, co.name))`, the walk through every reference that `unST` already makes, lifted out of it, with deals and exchanges rewritten instead of dropped. In `S.muni` it changes `is[].emp[].co`, `ab[].co` and `ask[].co` and nothing else: never by a walk through the whole, because `ST` is a holder there, and `unST` runs the same function. `S.pv.was` sends old links on.
- **Recapitalised.** A sponsor's dividend is paid on every common share. Series holders are asked first.
- **Redeemed.** The company pays what it lawfully can: out of surplus, or for preferred out of capital if the shares are retired (DGCL 160), never into insolvency, and only out of "funds legally available", which means money it has or can readily raise (*SV Investment Partners v. ThoughtWorks*, 7 A.3d 973 (Del. Ch. 2010), affirmed 37 A.3d 205 (Del. 2011)). Here cash above twice the minimum, over three years. What is not paid stays preferred, earns 8%, and brings a second seat. It is not a default.
- **Sold on** by `pv.out`, at a price that hurts.
- **Chapter 11.** Section 8.
- **Stuck.** The page says how many years he has held it, and what the owner said last time.

## 8. In trouble

Most of what a creditors' committee sees is companies like these: owned by a fund, paid out twice, and out of customers. The court is the best thing in the game, and this is the door to it.

**When.** A quiet company comes under this head when `distress` is called on it (`H.onDistress` wrapped, as `derivs.js` wraps `H.onDelist`: a missed payment or a maturity nobody will refinance), or when a covenant is broken and the owner will not pay to mend it (value under 1.15 times the debt, or it has paid twice). `co.pv.hurt` is set, `co.dis` left as the engine made it, and for **U(30, 45) days** the company is on the page as *In trouble*:

- **a lender would sell**: 10% to 34% of the first lien, at what it should fetch in court less the wait and 2 to 4 points (`loanPx`);
- **a supplier would sell**: a trade claim of .25 to 5, priced by the same estimate as in court (Rule 3001(e));
- **it needs money and a buyer**: `pv.step`.

Any of the three wakes it with its default intact, and `ch11.js` runs, with everything in it: the first-day hearing, the DIP, the committee and its seat, the stalking horse, the plan. `pv.step` calls `petition(S, co, { type: '363', why: hurt.why })` on the day, so that `ch.dip` and `ch.bid` are open to him.
**What a buyer pays in court.** For a company with `co.pv` the bidders reckon as they do outside: `marketEV` on the accounts, times one plus U(`PVP.lo`, `PVP.hi`), times `COURT` = U(.94, 1.02), the haste and the want of any promise less what the court leaves behind (a fresh start is worth some 4% on the day, and a sick business left alone grows by a tenth more over three years than one that never was). It was U(.88, .97) for a day. One fund at least always comes, and a club of lenders bids what it is owed up to .94 to 1.04 of the business sooner than see it go for less. Listed companies keep the older reckoning, about .70 to 1.12 of value, because their auctions are part of the listed world, and have constants of their own in the estimate (`LISTED`).
At that older reckoning stepping into whatever was in trouble and buying it was a machine: +15.5% over the index on the whole account in 640 days, +31% after the flood.
**Being first costs something.** The debtor chooses the stalking horse, and the judge approves the bid procedures and the protections in them. Whoever is chosen signs the contract the others read. `HORSE` = 2% of his price is his lawyers, his accountants and what his lenders want for standing by, paid on the day he is named; the break-up fee is 3%, paid at the closing if he is topped. So a first bidder who loses is 1% of his price ahead, which is about what `pv.step`'s lawyers cost somebody who brought the case himself, and one who wins has paid 2% for a lead of 4%, because the next bid must cover his fee and one per cent more. The rule is the same for a listed company. In new cases in Wilmington and Newark the judge rules on the fee when the first bidder is named, and may allow no more than expenses of .4% of the bid (docs/CH11_MODEL.md, "The first bidder's fee"); and a committee may ask that a credit bid be limited for cause, which binds the club of lenders as well. Only the player is charged: what the others will pay is what is left after it. When it cost nothing, opening every auction at .92 of the value and going home was a living (section 12).
**The fee belongs to him until he defaults himself.** If the winner cannot close and the auction is held again, the fee is still owed out of whichever sale does close. It used to be cancelled whoever had defaulted. Listed cases filed since January 2027 have it so too. Once the naming day has passed with nobody named, there is no first bidder to be: the ticket shows neither the cost nor the fee, and does not count the cost against what he can afford.
**What a filing adds to the claims.** Sponsors' companies in trouble owe about 1.05 to 1.2 times what the book makes them worth, the hammer brings about 1.11 times it, and a tenth more comes back from the owner; with suppliers at 2% to 7% of value, as the last accounts have them, that paid the old owner in 27 of 38 sales of companies worth less than they owed. Nobody on a creditors' committee has seen that. What was missing was not in the price but in the claims: a company that has run out of money has run out of other people's first, and a petition brings the rest. So on the day it files (`filed`, every kind of case but a prepackaged one) the unsecured pool grows by `ADDS`, a share of what the business is worth: bills held back, damages for leases it gives up (section 502(b)(6) caps those) and for contracts it breaks, severance, customers' deposits. Leases are given up later in a case, but the law treats the damages as owed from just before the petition (sections 365(g) and 502(g)), so they are booked on the day. U(.18, .55) for a company of a fund, of its lenders or of the player; U(.15, .35) for a founder's; **U(.06, .18) for a family's or an employees' trust,** which owns more of its buildings, has fewer sites, and pays people it knows. A family seldom fails at all, and when it does its suppliers do better and it may keep something. The amount is in the docket and in the letter; before the day, the page and the ticket give the middle of the range as a guess. No buyer takes any of it on: `c.ride`, what he pays for critical suppliers and cures, is fixed on what was owed before. *Simplified:* all of it ranks as general unsecured. In life goods delivered in the last twenty days (section 503(b)(9)), part of the wages (section 507(a)(4)) and part of what individual customers have paid in advance (section 507(a)(7)) come first.
*Measured,* 415 court sales in 118 worlds and four starts, nobody but the engine bidding: the old owner had something in 32 of them (8%), suppliers were paid whole in 35 (8%), and had 50 cents on average: a tenth of cases under 15, a quarter under 29, the middle 46, a quarter over 69, a tenth over 96. The first lien had 90 cents on average and was whole in one case in six. *A committee's lawyer will find the suppliers' share high where the lenders are short:* in 221 of another 279 sales the first lien was not whole, and in those the unsecured still had 45 cents on average, under 10 in only four. A blanket lien that is under water leaves them less than that in life. Here it is the lawsuits against the old owner that pay them, and the part of the business no lien reaches; `BACK` is measured from what those suits bring in the engine, so the constants to turn, if the owner of this game wants it harsher, are the odds in `buildChallenge` and `co.unenc`. Every one was a fund's company: the figures for families are what the rule should give and not what was counted.
A company still worth over 1.03 times its debt may not be stepped into: its board asks the lenders for time first. (It was 1.1.)
**One estimate of what each class will get.** `outlook(S, co)` in `ch11.js` is what every price and every page reads: the loans (`repriceDebt`), suppliers' claims in court (`previewClaims`) and before it (`tradeClaims`), a lender's piece (`loanPx`), the letter on the day of the petition, "Who is owed what" before it, and the case page and its tickets.
*A sale* takes five prices, equally likely: `BIDS` = .96 to 1.29 of the page's value, 1.12 on average. Once the first bidder is named the price is read from what he offers: whoever opens does so at 80% to 90% of the most he would pay, so .325 of the value on the naming day and .84 of his bid is where the hammer falls, give or take 5 points (`OPENED`, fitted on 279 sales). After the hammer it is the price that won. To that it adds what may be had back from the owner (`BACK` = 1.9 times `pv.av`, until a committee has looked; then the lawsuits themselves, as `expecting` has them) and what the lenders usually give up for faults in their liens (`FLAWS`), and takes off the DIP, the costs and whatever ranks ahead.
*A case on its way to a plan* is worth the better of two things. One is the plan: the one on file, or counsel's standard one until there is one, at 1.05 of today's value (which is what plans turn out to be worth), with the chance that it ends in a sale after all, one in four, or one in fifty once the votes are in. The other is a sale now, sixty-two trading days off, **because anybody can have the company sold by offering the board .95 of its value.** The page shows both. A plan the player drew himself is not read: it says what he would like.
*Before a petition* it is a sale, except that one company in four files with its plan already voted on and pays its suppliers in full, and a claim is priced with that. On the way to chapter 7 it is what the trustee would have.
A buyer of any paper then asks `TOLL.court`, 14% a year in ordinary credit, for the wait; it rises with the price of credit up to half as much again and no further (`FEAR`), because after the flood credit costs over twice the usual for years and these cases end as they always do. A buyer of a supplier's claim has `HAGGLE` on top: 5% to 7% of it before the first bidder is named and in a case bound for a plan, 2% to 4% after, half a per cent or so when the votes are in or the hammer is down.
**His own bid does not move his own paper.** The estimate leaves out what the player has bid, and what he has won until he pays for it, and goes by the highest that anybody else said. The page takes him at his word and says that prices do not; suppliers who still have a claim to sell, and whoever sells him a loan or a note, can read the docket, and ask for what his bid would pay them (`askOf`). A cash bid in a private case may not be more than a quarter over the business, or over the next bid if that is higher, which is as far as the ticket went. **Whoever wins and cannot pay forfeits a deposit of a tenth of his price** to the estate, as the bidding rules in most section 363 sales have it; the ticket says so before he bids. Until now he lost nothing. The loan he was promised when he bid is there at the closing: it used to be reckoned again on that day's earnings, and a careful bidder with all his money in one bid lost $45m of deposit for want of a million or two. *Listed cases have neither the ceiling nor the deposit.*
**Between the page and the court.** If nobody comes in time the loan is called, and the company files a week or two later. In those days nothing remembered that it was in trouble, nor what might be had back from its owner: its loan was marked at 72 to 80 cents between a day at 86 to 91 and a petition at 83 to 90, and its suppliers' claims at 10 to 20 between 38 and 58 and what a court pays. `pv.called` remembers now, and `pv.av` goes with it into the case.
*Measured,* what came less what was said, in cents on the dollar. In 65 fresh sales (24 worlds, three starts): the loan −1.3 the day after the petition (error 0.6), −0.7 on the naming day and nothing after the hammer; suppliers −3.7 the day after (2.2), −0.4 on the naming day (1.0), −1.7 on the eve of the auction (1.0) and nothing after the hammer (0.2). A dollar of claims bought on the naming day came back as $1.04 six weeks later, whether the first bid had been high or low; the day after the petition, as $1.02 in twelve weeks; after the hammer, as $1.01, ahead in 19 of 65. In 63 fresh cases bound for a plan that nobody interfered with: the loan −1.8 (1.4) and suppliers −0.4 (2.5) at the start; suppliers were said to get 37 cents and got 37, where the page before this one said 14. Sixteen with the votes in: 99.7 said, 100 paid. Whoever buys in such a case and only waits is 9% behind on claims and 3% on the loan, because he has paid for the right to force a sale and not used it.
Until now each had a reckoning of its own. The loan was mended first (it had fallen from 96 cents to 75 on the morning of the petition, and was repaid in full ten weeks later), then suppliers' claims in a sale (19 to 52 cents for what was paid at 74 to 100), and cases bound for a plan last, which that mending had left at 64 cents for a loan that paid 83 and 14 for claims that paid 51 (section 12).
**He may read before he steps.** The lender's file (`pv.look`) says what it earns to within 2.5% and opens the accounts. In court the ticket then shows, beside the market value, what the business is worth on his own figures (`previewBid.file`), and what it spends on itself beyond what the trade needs, which no bidder pays for. *The file was thrown out on the morning it came* in every career older than a year, because `daily` judged it by what it was before the post was opened; it had only ever worked on the first day of a new world, where the test looked.
**What is had back from the owner** goes to everybody with an unsecured claim, and a first lien that is short has one for the difference (section 506(a)). `waterfall` takes it as `clear`, money no lien reaches, and pays the old shares only when every creditor is whole. The older `dist` left the lender out, and in nineteen cases of twenty the fund that had repaid its dividend was given most of it back while the first lien went short. Listed cases filed since January 2027 do the same; older ones end as they began.
Lenders and suppliers who sell in the weeks before have read the same list of payments, and price them the same way: `inPlay(S, co)` is what an estate might hope for. The register's own mark of a loan nobody named has touched (`D.px`) is still made on 93% of today's value and .6 of `inPlay`, so that nothing in a world left alone is different; nobody deals at it.

*Measured:* six sponsors' companies woken in default with a fifth of the loan in the player's hands. Five filed and ran to a sale in 56 to 394 days with `audit` empty throughout, and one refinanced.

**If nobody comes**, the quiet rule applies on the private stream. Value over 1.1 times debt: two more years, one more point, 5% from the owner. Under it:

| Chance | On the page and the wire | Books |
|---|---|---|
| 45% | filed, prepackaged plan confirmed in 30 to 50 days, the old owner gets nothing and is not asked (section 1126(g)) | debt cut to the lower of 55% of itself and half of value, `own: 'len'`; trade paid in full |
| 30% | filed, sold under section 363 in 60 to 85 days | the same debt, owned by another sponsor; `otherL` cut to 30% |
| 25% | handed to its lenders out of court | as the first row |

It is for sale within a year. While it is in court the page says so and the company cannot be called. There is no case file and no public price moves.

**The sponsor's dividends.** The dividend recapitalisation is the sponsors' habit, and the claim to recover it is the first thing a committee looks for. `priorPay` prefers `co.legalFT` to the cash-flow statements, so section 4 keeps it: two years for section 548, four for section 544(b) and state law, with solvency graded on the day of payment. With only four quarters of statements and no such list most of it would be lost
(*measured* over four years in four worlds: $2.2bn still visible, against $7.4bn paid in the four-year period). A plain dividend has been held outside section 546(e), and one paid as part of a buyback inside it (*Boston Generating*, 617 B.R. 442 (Bankr. S.D.N.Y. 2020), which distinguished the first and decided the second; affirmed, No. 20 Civ. 5404 (S.D.N.Y. Sept. 13, 2021), affirmed by summary order, No. 21-2543 (2d Cir. Sept. 19, 2024), certiorari denied, No. 24-671 (Feb. 24, 2025); a summary order is no precedent). So a dividend recapitalisation is five per cent less likely to be recovered and not seventy, which is what a buyback suffers, whoever was paid. What the owner took in the last two years and what he took before are two items on the committee's list, because two different sections reach them. *Measured:* in all five cases above the committee's list had the dividend with the sponsor as defendant, under section 548. `buildChallenge` must print `x.n`, the name of the fund, and not "Private-equity sponsor".

## 9. What changes elsewhere

| File | Function | Change |
|---|---|---|
| corp.js | **new** `rename` | section 7. It walks the whole state but the municipal book, where the three places a company can stand are mended by name. `unST` keeps its own list: ST is in every loan and must stay there, so the two have less in common than was thought. `goPublic` calls it for any company with `co.pv`, so a flotation from the Empire page works already |
| | `killCompany`, `absorb` | also end `co.pref`; `delete co.pv` |
| | `asListed`, `goPublic` | per share through `common()`; `goPublic` converts `co.pref` first |
| valuation.js | `segEV` | the `vc` line |
| | `debtPx` | `+ (D.pv?.ill || 0)` in the yield; at most 1 for a loan with `D.pv` |
| | **new** `common(S, co, E)`, `prefMarks` | the common's part of an equity value. `E` when there is no preferred, so nothing changes for anyone else |
| | **new** `worth`, `carry`; `inHands`, `portMV` | section 5 |
| | `eyes` | for `co.pv`, the dossier while it is good; otherwise the book |
| | `waterfall` | ranks 60 and up are filled one after the other, not together. Same result while there is only rank 60 |
| ledger.js | `audit` | `co.pref` like `co.debt`; for quiet companies the same checks over `S.pv.order`, plus: no named holder, not in `S.order` |
| | `removeDebt`; **new** `prefsOf(S, co)` | also takes the id out of `co.pref` |
| company.js | `opsWeekly` | the `vc` term |
| | `closeQuarter` | for `co.pv` when nobody outside is `informed`: keep `co.hid` (x .8, - .004, + .03 z) instead of revealing it, so that the book goes on being about 2% high; no wire |
| | `financing` | steps 5 and 6 wait while `co.pv && co.deal` |
| market.js | `priceCompany`, `account`, `debtReq`, `eqReq` | `prefMarks` when `co.pref`; `worth` and `carry`; 100% on anything with `co.pv` or `D.pv` |
| | `tradeDebt` | refuses `PREF`; loans with `D.pv` are sold through `pv.out`, except when the borrower is in court, where they are claims like any others |
| trade.js, manage.js | `contribute`, `runIssue` | `co.fresh` |
| deals.js | **new** `whole`, `PVP`; `shopTerms`, `shopping` | section 5 |
| | `draft`, `startDeal` | take `agreed`, `roll`, `note`; `agreed` skips the board and signs at once |
| | `finPlan` | shares bought less the roll; the note as a tranche held by the seller, no fee; series that will not convert are a use of cash at their preference |
| | `closeFull` | **new** `rollIn(S, d, P)`: the rolled shares go to the buyer with the rest, `sweepOut` runs as it is, and then `roll / (roll + cheque)` of what is left goes back to the owner at the deal price. Never the old shares left alone: in a $356m purchase with $175m of debt and a seller note, a 10% roll would own 21% of the company and a 30% roll 77%. Then convert or pay `co.pref`, and `H.onBought?.(S, co, d)` for cover and earn-out |
| | `standalone`, `fairPx` | `common()` |
| | `fairness` | a company of his that buys one in which he holds shares, preferred or loans is dealing with him: his gain over the going concern goes through `dealing()` |
| derivs.js | `adj` | `if (!(N.born >= t.d)) continue;` for `break`. A woken company is old and stands last in `S.order`, and the loop that looks for spin-offs would stop at it. The only code that reads the list from the end; `grep` again in the test |
| group.js, manage.js | `fresh`, `mark`, `project` | `common()`; `project` also the `vc` term |
| ch11.js | `classesOf`, `dist`, `stakeOf`, `emerge`, `payOut` | `claimsOf = [...debtsOf, ...prefsOf]`; name "Preferred stock interests" for rank 70; no head count in its vote (1126(d)); `relist(S, co, co.pv ? 'private' : 'public')` |
| | `planTests` | 1129(a)(10) asks for an accepting impaired class of *claims*, so rank 70 does not count towards it, as the old shares do not. Rank order already gives 1129(b)(2)(C) |
| | `dist`, `passDown`, `creditPlan`, `suitors` | for `co.pv`: avoidance recoveries by way of `waterfall({ clear })`, so that a secured class that is short shares in them; bids by `PVP` and `COURT` (section 8) |
| | committee, involuntary petition, DIP rules | claims of rank under 60 only: a holder of preferred is no creditor, cannot petition, and does not sit on the committee |
| | `buildChallenge`, `priorPay` | the name of the fund |
| every reader of `port.debt` (about 20, in lmt, risk, forecast, reports, credit, rivals, lab, news, career) | | `PREF` is skipped where the question is about loans, and listed as preferred where it is about holdings |
| lmt.js | `covenants` | also `TL` with `D.pv`, handed to `priv.js` |
| ai.js | `considerRoom` (new) | section 11 |
| forecast.js | `mgnTarget`; `remark` | the `vc` term; `common()` |
| | `projectCompany`, `monteCarlo`, `scenarioGrid`, `tornado`, `dcf` | `{ ok: false, msg }` when `known(S, co) < 2` |
| reports.js, screener.js, dealmath.js, risk.js | | same refusal; portfolio report has a Private section; preferred has no duration; private holdings are "years, not days" |
| ui/app.js, ui/links.js | `G.start`; `names`, `ways`, `NEXT` | `open(S)` if there is no `S.pv`. Search and links include `S.pv.order` and `S.pv.was`; a company with `co.pv` leads to its Private page |

**With the municipal market.** Nothing depends on it. Its table of employers names eight private companies by code (docs/EXPANSION.md, section 5). A bond price is on the screen for everybody, so while a company has `co.pv` and the player does not run it, the town reads **only what has been announced**: `co.status`, and `co.pv.hurt.stage === 'court'`. It never reads sales, overheads or liquidity, which are secret until stage 2: a trend in the tax base would print them for nothing. A quiet company stays in `S.cos` for good, `dead` if it was wound up. `rename` also mends `S.muni`, by the fields named in section 7.
**A works he closes** (`town.close`, the municipal half) calls `H.onClosure?.(S, co, seg, dRev)`, with `dRev` the share of sales lost. `priv.js` answers it: under an earn-out `earn.cut` rises by that share at once, and a multi-employer plan that is a flaw of the company, found or not, comes due if the works closed was its only one.

## 10. Words

Towns are real, so the rule of MUNI_MODEL section 3 binds here too: no act, motive or competence of anybody who holds a real office, no figure passed off as the town's, and jokes about weather, distance, traffic and the company itself.

**Letters.** At most one unsolicited letter in 30 trading days, never pausing the clock, and only for something the player could pay for.

| From | When | The point |
|---|---|---|
| A bank | day 5 of a new game. An old save has the card on the desk instead, one for both markets (docs/EXPANSION.md, section 3) | There is a market without a tape, and here is its page |
| A bank | a sale he could afford opens | Teaser: trade, region, "Project Trowel". Buttons: sign, or bin it |
| Counsel to an ad hoc group | a company in trouble he could step into | Who is owed what, what the owner took out and when, and what is for sale |
| An owner | answers `pv.call` | One of nine letters by owner and mood |
| His accountants | diligence is done | Book against accounts, one paragraph on what was found, and what it does to the price |
| A bank | won; lost | Pauses if won. Lost: who paid roughly what, and what his work cost |
| A founder | a round is open; a down round will move his conversion price | The arithmetic of the weighted average, in full |
| A series | his consent is needed | Yes or no, and what each does to him |
| A borrower | the covenant is broken | Pauses. The six answers, each with its preview |
| Counsel | a flaw has surfaced; an earn-out is due | What it is, who pays |
| A company | sold, floated, redeemed, or the keys handed over | The table from example 2, filled in |

**Headlines.** `S.news` only for companies in play: `pv_sale`, `pv_round`, `pv_down`, `pv_loan`, `pv_keys`, `pv_flaw`, three templates each, with `FACTS` for buyer, down round and who paid. The rest go to `S.pv.wire`, shown on Private, about five a month, two of which say nothing at some length (`TALK`): sales, rounds, dividend loans, extensions, continuation vehicles, filings and plans. "Dunlin & Knot sells Molar Alliance to Wheatear. Both sides describe the price as attractive."
"Gudgeon & Pintle sells Unity Closures to Gudgeon & Pintle. The price was reviewed by an adviser chosen by Gudgeon & Pintle."

**Missions,** ids `pv_part` and `pv_paid`, appended after the present fifteen and before the municipal ones: *Buy something with no price* (own any part of a private company) and *Be repaid* (get money back from one, by sale, flotation, redemption or a loan repaid).
**Distinctions,** ids beginning `pv_`. The craft score goes on dividing by the 15 missions and 52 distinctions of today, so nobody's grade falls because the game grew: Quality of Earnings (withdraw after diligence found something), Waterfall Feature (be paid a preference while the common gets nothing), The Keys (take a company from its owner for a loan), Down Round Survivor, Good Leaver (exit at three times cost), Project Something (lose five auctions; secret).

**Codex.** Category "Private markets", entries in `js/data/codex-private.js`, ids checked against those there are. Three names below are at present second names of older entries, and are taken off them: "data room" (`due-diligence`), "direct lending" (`private-credit`), "strict foreclosure" (`article-9-foreclosure`), each of which then points to the new one. A fourth was found: "earn-out" (`contingent-value-right`). New: `private-market`, `confidentiality-agreement` (*Martin Marietta*), `teaser-and-book`, `data-room`, `quality-of-earnings`, `representations-and-warranties` (with *ABRY Partners v. F&W Acquisition*, 891 A.2d 1032 (Del. Ch. 2006): no contract excuses a seller's own lie in the contract, or one it knew of), `rwi-policy`, `escrow-indemnity`, `earn-out`
(*Lazard Technology Partners v. Qinetiq*, 114 A.3d 193 (Del. 2015): where the contract forbids only action intended to reduce the payment, a buyer may otherwise run the business as it likes. Many contracts say more, and the game's does), `rollover-equity`, `seller-note`, `liquidation-preference`, `participating-preferred`, `anti-dilution` (the full ratchet explained here and not offered), `pre-money`,
`board-seat-and-vetoes` (*In re Trados*, 73 A.3d 17 (Del. Ch. 2013): directors owe their duty to the common), `drag-and-tag`, `right-of-first-refusal`, `redemption-right`, `option-pricing-method` (and the hybrid method), `restricted-securities` (Rule 144; section 4(a)(7); Rule 10b-5 applies to private sales too), `direct-lending`, `esop`, `fund-life` (both clocks, extensions, continuation vehicles), `strict-foreclosure`
(9-620 to 9-622 against 9-610), `withdrawal-liability` (4201, 4218, and the estimate an employer may ask for under ERISA 101(l)), `sponsor-dividends` (548, 544(b), 546(e)), `register-of-private-companies` (game rules).
Extended: `preferred-stock` and `absolute-priority-rule` with 1129(b)(2)(C) (the greatest of a fixed preference, a fixed redemption price and the value of the interest) and 1126(d) (two thirds in amount, no head count); `convertible-bond` (its option does not survive the petition; 510(b) subordinates a claim for damages on buying the shares); `due-diligence`, `unitranche`, `maintenance-covenant`, `equity-cure`, `dividend-recap`.

## 11. Rivals and sponsors

- **Sponsors** run by the clocks of section 3. They bid in every auction, and never against a company they own already in that trade.
- **Raiders** join an auction only once the player has bid. At most one, with a chance of 35%: style `lbo`, `empire`, `heir` or `value`, cash over 35% of the price, trade in `likes` or not in bad mood. Limit as a rival's, plus `.04 x (risk - .5)` of enterprise value. It says so with a line from `raiderQuip`. If it wins, it runs the company as it runs others.
- **Listed companies** in the trade are represented by `PVP.trade`. If the winner is "in the trade" and `shoppers` returns names, it is one of them, for real.
- **Private-credit funds** are the club in `ST` while a company is quiet. At `wake`, two or three of them (`fk: 'private'`; one of them `distressed` if the company is in trouble) take the names on the loan at `D.px`, so votes, cooperation and court have people in them.

## 12. Doors, and how each is shut

| The door | Shut by |
|---|---|
| **A price that has not heard the news.** The last round was in March, software has fallen 30% since | Nothing is ever dealt at `last`. Every price is formed that day from live multiples; the letter's figure is an indication and the sheet shows the new one. A signed price binds both sides for at most 27 days, as a listed merger does |
| **A flat fee against an unlimited position** | Diligence is priced off enterprise value and a look off the piece; each serves one process, and the agreement bars every other way in for a year |
| Research the night before results | There are no results and no market in which to use them. Whoever sells to him knows more than he does |
| **Lend and sell the loan** | `D.pv.ill`, the cap at par, the fee back within 130 days, carried at cost. *Measured:* no loan of 299 sold above cost |
| **Pay down the debt and then sell** | `whole` is on the business; `co.fresh` for every other company, where the live game pays $1.35 for it today |
| **Step into it and buy it in court** | Bidders there pay what bidders elsewhere pay, less a little; nothing in it is on its way up (sections 5 and 8). *Measured:* below |
| **Step into it, and buy what it owes its suppliers** | Priced on what the court will probably pay, as the loan is, less about a tenth for the wait and the trouble (section 8). *Measured,* every claim on offer after stepping in, whole account, points a year over the index. An Associate's $50m, a year, twelve worlds each: +36.8 before, ahead in eight of eight; now −8.0 (error 9.8) in the Present day, +4.8 (5.5) after the flood, −4.9 (8.5) in Junk, ahead in 21 of 36. A Partner's $250m, two years, ten worlds each: −1.8 (2.4), +2.5 (1.6), +0.3 (1.5). $1.5bn: −0.3 (0.4). Pooled over the 66 worlds up to $250m, about −1. Played again with everything below in place, eight worlds each on seeds of the last checker: $250m 0.0 (1.9), −1.6 (1.6), +1.1 (2.8); $50m in Junk for a year +1.5 (10.2). An Intern's $5m cannot play it: the lawyers of two cases cost him a third of it |
| **Step into it, and buy its loan the morning after** | The same estimate. *Measured,* sixty-five hundredths of the first lien of whatever he had stepped into, taken in slices of a fifth, and every claim besides, ten Partners, two years: −5.4 (1.1) in the Present day and +2.7 (1.8) after the flood; a quarter of it, with the pieces offered before the petition and every claim, −1.8 (3.0). Buying it by the slice costs four or five cents on the way in, which is most of what there is to earn. Before the loan was mended this was +17.3, twelve of twelve |
| **Wait for it to file by itself, and buy its paper while it is bound for a plan** | The better of the plan and of a sale that anybody can force (section 8). Before, a claim of $250,000 to wake it, every claim and up to six tenths of the first lien, and an offer at .957 of value that made the board sell: +9.1, +17.3 and +13.7 a year on $250m in three starts, 24 worlds of 24, and +17 to +43 on $50m. *Measured now* by the same script, a Partner's $250m, three years, fourteen worlds a start that nobody had used: +1.1, +1.6 and +1.4, ahead in 33 of 42; on the seeds of whoever found it +0.8, −2.0 and +1.8, ahead in 19 of 24. $1.5bn, four worlds each: +0.7, +0.7, +0.1. An Associate's $50m, asking the court for a sale: −10, −17 and −13, errors of 6 to 12. What is left is a point or so a year for a good deal of work |
| **Buy the loan in the fortnight between its being called and the petition** | The same estimate goes on through those days. *Measured,* $50m and $250m, four worlds each: −6.7 to +3.2 |
| **Buy its paper, bid far above everybody, sell the paper at the raised price and default** | The estimate leaves his bid out, no bid may be over a quarter too high, and a default costs a tenth of the price. *Measured* by the script that had made +20.7 to +57.6 a year on $250m: −20.9, −43.3 and −31.0, behind in 18 of 18; held to what the slider allows, on $600m, −33.5 and −20.6 |
| **Read the first bid, and buy when it is high** | The price reads it too. *Measured* by the same script on $50m, sixteen worlds a start, claims after the hammer included: −0.6 in the Present day, +2.6 after the flood (it was +10.1), 0.0 in Junk |
| **Open every auction, to be outbid** | The first bid costs 2% and the fee is 3%. *Measured,* twelve Partners opening at .92 of the value and never raising, three years: +1.2 a year with nothing at risk, ahead in twelve of twelve, before; −0.8 now, −0.1 in the middle: $3m lost over 43 auctions lost, lawyers included |
| **Ring whoever has just lost a customer** | The damage is priced as it will heal. *Measured:* bought in the week of the news, floated and sold after eighteen months, 28 purchases ended 47% over the index; 21 played again end 21% behind it |
| **Float it and sell it the same day** | The clock begins again. *Measured,* eight worlds a run, points a year over the index: families left alone and floated after eighteen months −0.8 and +2.7 before, −13 now; neglected ones run well and floated +6.6 before, −7 now |
| **Put the money in by way of a shell** | `putIn` counts whatever he sells to his own company for less than its worth. A dollar came back as $1.34, and comes back as $0.98 |
| **Be paid twice for a fault** | The escrow leaves out what was found, and he has to say so when he sells |
| **Float it before the later payment is due** | It falls due that day |
| **Buy out the family for a cent** | Their agreement |
| **Buy by telephone, sell by auction** | The owner asks what the auction would bring, and the full premium takes two and three quarter years to come back. *Measured:* 278 companies bought at the called price, half borrowed, left alone and sold after eighteen months: 8.6 points a year behind the index in the middle, 3.5 pooled |
| **Bid without diligence, or flip an auction** | *Drawn,* 200,000 auctions, gain on the cheque at half debt, costs of lost bids included, sold again at once and at the full premium: |

| Bid over the business as he sees it | No diligence | Quality of earnings | Full |
|---|---|---|---|
| 15% | wins 55%, -19% | 31%, -14% | 21%, -14% |
| 18% | 70%, -20% | 60%, -15% | 57%, -13% |
| 21% | 82%, -22% | 84%, -17% | 84%, -15% |

Diligence is worth five to seven points of the cheque and never makes a flip pay. (The table was drawn with the book out by 6%. It is out by 9%, which makes the first column worse.)

| The door | Shut by |
|---|---|
| **His own acts move a price he is paid on.** Starve a company to miss its earn-out | Growth lost to his own settings is added back |
| Stack the terms a seller likes | Each counts at its cost to the buyer; all tastes together 3% of the price at most |
| Cut to break a covenant and take the keys | He sets policy only where he controls, and there the lender's rights refuse; equitable subordination applies as now |
| Mark his own book up | Nothing is carried above cost for a year, and everything below the model after it. A new round at a higher price changes only the engine's own value |
| Choose the term the model misprices | No term is worth over 4 points more than plain preferred at the asked price |
| Buy the minority the day before the company goes on sale | A process and a block in the same company never overlap: no block within 130 days before a sale is due, and `take` refuses while one is open. The seat brings knowledge of a sale, and then he may not buy |
| **Tax and financing.** Margin money, or a company's bonds at 5%, into loans at 9% | 100% margin; companies may buy only the whole of a company. Interest is ordinary income as it accrues. A cumulative dividend is no income until paid |
| Pay himself from a listed subsidiary | `fairness` and `dealing()` see his shares, preferred and loans in the target |
| **Per ticket, not per group** | One bid, one dossier, one agreement, one round limit, one call a week per `root`. The later offer replaces the earlier |
| **A number a screen gives away** | Section 13. Asking twice gives the same answer. The odds for a bid move with the bid and with nothing hidden |
| Hold most of a series, refuse every sale until paid off | The veto covers only sales that pay the series less than its preference. After two refusals the others convert it by majority of all preferred |
| Wake a company for nothing, to move the public dice | It costs a real purchase or `pv.step`'s fee, and nobody can know which way the dice will fall |

**What the strategies make,** a year over the index, before tax. *Measured* on the prototype with real purchases through `deals.js` at the prices above, except where it says otherwise:

| Strategy | Purchases, worlds | Middle | All pooled |
|---|---|---|---|
| Neglected families, overheads cut, more plant, sold after three years. Present day | 143, 12 | +2.4 | +5.1 |
| The same, After the flood | 48, 4 | +3.1 | +6.3 |
| Other families, run the same way | 95, 8 | -3.0 | +0.4 |
| Sponsors' companies, run the same way | 91, 8 | +2.0 | +1.4 |
| Families, left alone for three years | 95, 8 | -2.0 | -1.1 |
| Called, left alone, sold after eighteen months | 278, 12 | -8.6 | -3.5 |
| Founders' preferred at .80 of the model's price | 156, 12; and 52, 4 after the flood | | +2.4 (-2.2 to +5.3); -3.0 |
| Blocks: a family's at 20% under | 264, 12; 88, 4 | | +2.6 (+1.4 to +3.2); -0.1 |
| Blocks: a founder's employees at 15% under | 156, 12; 52, 4 | | +4.0 (-0.4 to +7.0); -0.7 |
| A share beside a sponsor at 3% under | 240, 12; 80, 4 | | +2.4 (+1.5 to +3.9); +2.4 |
| Direct lending, no debt of his own | design | -3 to +1, worst fall under 8% | |
| Bidding without diligence | drawn, above | five to seven points of the cheque worse | |

The middle is the mean over batches of four or six worlds of each batch's median purchase; pooled is money out over money in, each against the index for the time it was held. Single purchases spread widely: a quarter of the neglected families trailed the index by more than 4 to 8 points a year.

Twelve worlds put a middle within two or three points a year. `tools/simulate.mjs` plays these strategies at the end of the step that brings them, and the constants to turn are, in order: `PVP`, `lax` of the neglected third, the discount on rounds and blocks. Anything over +8 in the middle is a hole, not a strategy.

*Measured on the game as built,* `tools/players.mjs`, by the game's own actions and with what a player sees; fewer purchases than above, so read them as a check for holes and not as means:

| Player | Purchases, worlds | Middle, by run | Pooled, by run |
|---|---|---|---|
| Neglected families, three years. Present day; After the flood | 32, 8; 16, 4 | +4.0, +8.3; +3.7 | +3.9, +1.4; +3.0 |
| Any family, run the same way | 32, 8 | -5.2, +2.3 | -6.0, -2.0 |
| Funds' companies, run the same way | 16, 4 | +2.7 | +3.2 |
| Families and funds' companies, left alone three years | 16, 4 | +0.6 | +3.2 |
| The same, sold after eighteen months | 32, 8 | +4.0, -9.0 | -1.3, -7.4 |
| Loans of companies in trouble, held to the end. Present day; After the flood | 11, 3; 23, 3 | | -0.2; +0.5 |
| Suppliers' claims, the same. Present day; After the flood | 15, 3; 17, 3 | | +2.0; +2.5 |

*Played again on the tree with both halves in it* (docs/BALANCE.md): every run above that was repeated came out the same to the last figure, but for the neglected families after the flood, +0.8 in the middle and +0.6 pooled on sixteen purchases.
*Played again after release 1 was attacked,* when margins had stopped mending for nothing and the court bid what others bid:

| Player | Purchases, worlds | Middle, by run | Pooled, by run |
|---|---|---|---|
| Neglected families, three years. Present day | 48, 12 | +2.4, +2.1, +1.1 | +5.5, −2.4, −2.8 |
| Any family, run the same way | 16, 4 | +6.7 | +0.6 |
| Families and funds' companies, left alone three years | 16, 4 | −3.5 | +0.5 |
| Loans of companies in trouble, held to the end. Present day; After the flood | 11, 3; 14, 3 | | −1.3; −1.1 |
| Suppliers' claims, the same. Present day | 7, 3 | | −2.2 |

**Stepping in and buying in court,** counted a third time. The first count said that a player who bid up to 1.06 of the page's value won 4 times in 24 worlds and ended 9% behind the index; that was the index, which rose 19% while his money was in the bank. So these figures take idle money at the index. The second gave the careful rule +4.6 a year, +6.4 in the middle, on 24 worlds; **24 worlds that nobody had looked at gave the same rule +2.9 (1.6) and +0.7 in the middle,** so the first 24 had been lucky, and the +6.4 should not have been written down. The figures below are on 72 worlds used for nothing else (`wa200` to `wa247`, and `wa200` to `wa223` after the flood), on the tree with the estimate in it. A Partner's $250m, four years, points a year on the whole account, every purchase 45% borrowed and kept two and three quarter years, a second one only when the first is sold:

| The rule | Worlds | Average (error) | Middle | Worst tenth | Ahead |
|---|---|---|---|---|---|
| **Reads the lender's file; steps in where overheads are 1.3 times the trade's or more and he can pay; bids up to 1.08 of the value on the file and six tenths of what cutting would add; cuts to the trade's level and stops.** Present day | 48 | +2.7 (1.2) | +3.0 | −7.5 | 28 |
| After the flood | 24 | +4.4 (1.5) | +4.7 | −3.9 | 15 |
| **Both together** | 72 | **+3.3 (0.9)** | **+3.3** | −6.9 | 43 |
| The same rule in the first 36 of the 48, and what he buys left alone | 36 | −2.0 (1.5) | −0.5 | −15.5 | 13 |
| What mending was worth, world by world, in those 36 | 36 | +4.8 (1.6) | +3.8 | −8.2 | 23 |

*The error is one standard error of the average.* The first three rows were played again in the same 72 worlds once paper was priced as section 8 now has it, bids had a ceiling and deposits could be lost: +2.8, +4.0 and +3.2 together (error 1.5), and no deposit was lost in any of them. A purchase is most of the account and moves by a quarter a year for reasons of its own: one careful account in ten ends 7 points a year or more behind. What is safe to say is that care is worth a few points a year on average, that it loses in two worlds of five, and that the same businesses bought and neglected trail the index a little.
On the tree before this one, and not played again: whoever steps into everything and bids to the page's value wins 3 of 97 and ends −0.3 in the middle; bidding to 1.3 times it gave +2.3 (1.6) in the Present day and +4.0 (1.9) after the flood. The bidders are the same now. `COURT` is the constant to turn if that proves too much, and the test that holds the best bid under 1.16 of the value with it.
**The other seats,** a case: lending the DIP at 7 to 13 points over, behind the first lien, makes about $0.7m on $14m in ten weeks, which pays half of the lawyers who came with him; a losing first bidder is 1% of his bid ahead, and $0.9m ahead on average, over 18 cases, when `pv.step`'s lawyers are paid; a majority of the first lien bought to bid with (ten worlds, never topping the page's value) won nothing in 32 cases and ended −0.7 a year.
**Neglected families, bought twice,** run as `tools/players.mjs` runs them and left alone, points a year over the index: +2.5 and −5.5 in the middle (46 purchases, six worlds), +0.5 and −5.9 (43, six), after the flood +3.1 and −6.3 (46, six); pooled +3.6, −0.8, +2.6 against −4.7, −5.6, −4.9. Work is worth 6 to 9 points a year there, and choosing the neglected third is most of the skill. With the three runs above, the middle is about +2 over 183 purchases, give or take 1.5.

One run in four worlds put a middle at +8.3, with +1.4 pooled; over the twelve worlds it is about +5 and +2.8. Cutting where there is no fat costs money, which is the reason the accounts show overheads beside those of the trade.
**What diligence is worth cannot be read off whole careers.** Seven runs of two years' auctions came out the wrong way round: -10 to -27 a year with it, -3 to -10 without, on 5 to 28 purchases a run, because the luck of a dozen businesses is ten times the thing measured. So it was taken two other ways. The same 350 auctions decided three times on the day, once for each depth of knowledge: at a bid 18% over what the bidder thinks it is worth, the cheque loses 20% on the book, 15% with the quality of earnings and 13% with everything, fees on lost auctions included. And the same purchase played twice for two years, with the dossier and with it deleted: the two worlds are equal to the bit, sale price included, so nothing in the engine punishes the man who looked. The first of these is a test.

## 13. Old saves, dice and secrets

**Old saves.** `S.v` stays 1. `open(S)` runs in `G.start`, before the first paint and before `ensure` of the municipal market, which looks for its employers here; for a game run without the interface it runs in the first `daily`. Never while `S.flags.prologue` is set, though the prologue steps every module: a market opened then would be a year old, and nobody would have seen it. It needs nothing from the past: sixty companies are made at today's multiples, with four quarters written backwards from today's run-rate (all the fields of `closeQuarter`, growth and a point of noise) and dividends of the last four years for sponsors.
It draws nothing from `S.rng`, takes no id from `S.nid`, and touches no price, cash or order. New games open it on their first day after the prologue, by the same code.

**Letters.** `inbox()` and `news()` take their number from `S.nid`, and `legal.js` reads a judge out of the number of a suit. So a letter to a player who has touched nothing (the bank on day 5, a teaser) and everything on the wire are written inside `within`, which lends the private counter. `S.inbox` is not exchanged, so they arrive.

**Streams.** Quiet life, processes, rivals' limits and exits: `S.pv.rng`, passed as `S.pv` to `rnd`, `chance` and the rest. Anything asked twice (owners' moods, guesses, asking prices): `mkRng(hash(seed | co | what | quarter))`. The public dice are used only by public engines on companies in play.

| Hidden | Why it cannot be inferred |
|---|---|
| True EBITDA (`co.hid`) | Every figure at stage 0 and 1, every odds, range and preview comes from `estEbitda`, which is what the book says. The truth is used only by people who know it (rivals, sellers, insiders with a right of first refusal), and only when they *act*, in `weekly` |
| `co.q`, `co.fat`, cash, liquidity | At stage 0 and 1 no function that reads them is reachable: one gate, `closedBook(S, id)`, at the head of each analytic and each tab. Whether a family is neglected shows in the accounts and nowhere before |
| The flaw | Nothing hints at it. The policy excludes *found* flaws and says so in the same words with and without one |
| Number and limits of rivals | "Several parties". Odds are averaged over 2 to 5 |
| Why a holder exercised its first refusal, or did not | He learns that they did. That is information, as in life, and he has no shares to use it on |
| The owner's ask | Told in a letter after a wait. It is the higher of what the book and the accounts support, so it can reveal that the book is too *low*; the owner has just said so |

`twist` in `test/leak-world.mjs` gets the register: `disguise` every quiet company, invert flaws, rivals' limits, neglect and moods not yet voiced. `leak-room.mjs` gets the Private page, six company pages at stages 0, 1 and 2, all sheets, all previews.

## 14. Screens

All at 390 px first; sections and buttons wrap. No new colours, no new component except the term sheet's price line. Every page ends with related links.

**Private** (`private.js`, id `private`, nav "Private", icon `folder`, under Raiding after Deals; `h1` "Private companies"; `count` = processes with something of his due). Three tabs, *On offer*, *Yours*, *Everybody*.
- *On offer.* One card a process: kind, name, town, one line of why, size on the right, days left. *In trouble* comes first. No KPIs above it. Empty state: "Nothing is for sale this week, or nobody has said so. Ring an owner." with a button to the directory.
- *Yours.* First the total: paid, carried at, received. Then a card each: what it is (18% of the common, $20m of Series C, $30m of unitranche), carried at, years held, the next thing that can happen. A breach or a consent comes first.
- *Everybody.* Search, owner and trade as chips, cards with name, town, trade, owner, guess. Private wire at the foot.

**A private company** is the company page with `co.pv`. First screenful: name, trade, town, who owns it and what they want, in two sentences; the value line ("Last sold in 2022 at $190m. People who guess say $180m to $270m."); what he may do, primary first. Then a strip with the four stages of knowledge and what the next one costs. Tabs *Overview*, *The accounts*, *Debt*, *Owners*; the middle two say what it takes to open them until they are open. In trouble, the first screenful is who is owed what, what the owner has taken out, and the three things for sale.

**Sheets.**
- *Look into it:* two cards, what each costs, takes and finds, and the days left in the process. Below the later one: "The bids are due before the accountants are."
- *Offer for the whole:* one screen. Price (slider in turns of EBITDA and in dollars, odds under it, the banker's range marked). Debt (slider, `finPlan`'s cheque). **One sweetener**, the thing this seller wants, as a switch with its effect on the odds. *More terms* opens the other parts and the cover. The foot always holds odds, cheque and the button.
- *Step in:* what is owed by class, what each would get at today's value, the fee, and that it files today. `confirmBox`.
- *Lend:* hold, margin, covenant; odds of winning; what breaks it ("EBITDA down 26%"); what he recovers if it fails, from `waterfall`.
- *Covenant broken:* six buttons, one line each of what it does and pays.
- *Term sheet:* amount; two switches (participates, dividend); one line that answers each: "They would now want $164m before the money." A small bar chart: what he gets if it is sold for half, the same, twice, four times.
- *Sell it:* what it is carried at, what somebody might pay, twenty-five days. `confirmBox`.

A player with $5m has the same decisions at his size: a $1m piece of a loan with a $50,000 look at the file first, a trade claim, a share of a club round, a block. Desk and portfolio show a Private line; Credit lists his private loans; Deals, Empire, Court, Lab need nothing new once a company is in play.

## 15. Building it

Four steps, released as docs/EXPANSION.md section 8 has it: steps 1 and 2 together, then 3, then 4. Until step 3 a covenant that breaks is answered by the club, whatever the player holds, and the letter says that the agent has done it. Until step 4 the page has no *Raising money*, no blocks and no preferred: founders' companies can be bought whole, and are described without their series.
A later edition opens a register it finds at `S.pv.v` 1: step 4 gives quiet founders' companies their series and leaves alone any that are in play. A save of each release is a fixture for the next.

Each step ends with every old test passing, the tests named here added to `test/private.test.mjs` unless said otherwise, the scripted players of that step played, and something worth releasing.

**Step 1. The register.** `private.js` data, `open`, `within`, quiet life, clocks, `legalFT`, `hurt` with its quiet endings, processes that resolve among sponsors, the wire, `known`, `eyes`, the gate, the Private page (On offer to read, Everybody), company page, codex, `vc`, `debtPx`, `adj`. Nothing to buy yet. **Built.** Also here, because the rest leans on them: `whole` and `PVP` (deals.js), which price a sale nobody named takes part in; one gate in front of every action (`noMarket`, applied in index.js), so that no market action can touch a quiet company; the bank's letter on the fifth day. For step 2 to find: `swell(co)` when a company wakes, and `co.mg.lev`, which is held at .1 while it is quiet so that management never borrows for its own reasons.
1. The world does not move: four scenarios, two years, with and without the register: everything but `S.pv`, its companies and loans, and letters numbered from 5,000,000 is the same JSON. Once more with the municipal market registered too (`test/join.test.mjs`).
2. An old save (fixture from the release): loads, opens, every `px`, `cash`, `S.rng`, `S.nid`, net worth the same; four years on, `audit` empty weekly.
3. `audit` finds each planted fault: a quiet company with a named holder, one on both lists. `within` restores everything when `f` throws.
4. Leak (`leak.test.mjs`): the twin differs in truth, flaws, neglect, rivals; same words on every page at each stage.
5. Speed and size: sixty quiet weeks under 2 ms on the test machine; opening save grows under 8%, two years on under 12%.
6. `vc`: engine and `projectCompany` agree on margins and growth within noise; divisions without the flag unchanged to the bit.
7. Data: codes, first words, trades, every `hq` a real town from the shared list, twenty reserves; every codex id resolves; `links.test.mjs` and `sheets.test.mjs` on the new pages at 360 and 390 px. On the opening day two companies are in trouble; over ten years in four worlds, at least one a year, and at least one quiet filing in three.
8. A spin-off and a wake on the same day leave the parent's options worth what they were (`derivs`).

**Step 2. The whole of it, and the failing ones.** `wake`, `sleep`, `rename`, `sign`, `dig`, `look`, `call`, `bid`, `step`, `take` for loans and claims, `out` for loans, `worth`, `carry`, `whole`, `co.fresh`, `rollIn`, note, earn-out, cover, flaws, `leave` by sale, raiders in the room, letters.
9. Wake and sleep: value the same to the cent; there and back leaves the record as it was; 40 at random over a year, `audit` empty.
10. Every preview is pure, and every action does what its preview said, to the cent.
11. **A dollar in is at most a dollar out:** contribute and sell against sell, 40 private and 40 listed companies, bids up by at most $1.00 per $1 on the private ones and $1.05 on the listed.
12. Buying: all four owners x terms; money adds up across buyer, company, seller, lenders; the holders' table after closing for every mix of roll, note and debt, buyer never under 50.1%; note is rank 50; earn-out books and pays, and pays the same whatever the owner did to capital spending and costs.
13. Diligence: errors have the stated spread over 2,000 draws; finds flaws at the stated rate; no policy without diligence; found flaws excluded; tax still covered in year five; the pension flaw costs nothing until he cuts, sells or winds up.
14. The auction: odds shown against won, by band, within 6 points on 1,500 bids at each stage of knowledge.
15. Trouble: a woken company files with its default, its lenders and its `legalFT`; a dividend 18 months before the petition appears under section 548 against the fund by name, one three years before under section 544(b); each quiet ending balances.
16. No loan bought or sold raises net worth on the day. `rename` leaves the old code nowhere but in loan ids and `S.pv.was`, for a company with options, orders, a deal, a suit, letters and a town; and `unST` in a game with municipal bonds leaves their holders alone.
17. Players: *neglected families, run well*; *any company, run well*; *call, hold 18 months, touch nothing, sell* (must trail the index); *no diligence* (must trail the first by three points).

**Built** (`engine/room.js`; tests 9 to 17 in `test/room.test.mjs`, the thumb in `test/room-ui.test.mjs`). Test 17 as built asks for the worth of diligence on paired auctions; the players of section 12 are in `tools/players.mjs`, played by hand when a constant moves, because they take an hour. Where it differs from the plan above, the sections above have been corrected. Also:
- `unST` stays as it was and `rename` stands beside it (section 9).
- A company in play that is floated by its owner takes a ticker already, since `goPublic` belongs to every company he runs.
- A letter that nobody asked for comes at most once in thirty days, never stops the clock, and goes to old hands too: the desk's own line tells them of the market once, and a teaser is news each time.
- The wire in the paper, the ticker at the top and the screener know nothing of a company in play.

**Step 3. Lending.** `lend`, covenant, `agent`, loans on purchases and recapitalisations; private-credit names at `wake`; reports.
18. 500 loans made: worth on day 0 never above cash paid; made and sold loses money at the middle, at once and after 130 days.
19. Covenant: opening ratio and test on one definition, so that the fall the sheet prints is the fall that breaks it; majority counted by group; each of the six answers; thirty waivers cost what thirty waivers should; `keys` refused with one lender against; trade claims still there after `keys` and `sale`.
20. A company of his cannot lend, join a round or buy a block. Players: *direct lending*; *control an investment-grade company, issue notes, buy private companies whole*.

**Step 4. Part of it.** `pref.js`, `common`, rank 70 in `waterfall` and in court, rounds, blocks, flotation, consents, redemption, missions and distinctions. It cannot be left half done, because `common()` touches every price; steps 1 to 3 can be released without it.
21. `split` adds up to E for 500 random structures; is monotone in E for every class; far above: conversion value; far below: all to the preference. `payoff` against twelve cases worked by hand, example 2 among them.
22. `premoney` rises with every term. Simulated worth per dollar at the asked price: no term over 4 points above plain preferred, in 27 cases. The weighted average by hand; no change in an up round.
23. `waterfall`, `classesOf`, `planTests` with preferred: the table in example 3; preferred gets nothing while any creditor is short; the common nothing while preferred is short and dissents; no head count; its acceptance alone does not satisfy 1129(a)(10). With rank 60 alone, results as today (`ch11.test.mjs` untouched). A private debtor emerges private.
24. First refusal at the stated rate; refused while an agreement binds, by any company of the group. A series is put in a book and every page opened.
25. Exits: drag pays every holder; flotation converts, locks up, takes a ticker of two to four letters and leaves an ordinary listed company; redemption never takes cash below twice the minimum.
26. `own-acts.test.mjs`, `doors.test.mjs`: every row of section 12. `balance.test.mjs`: the players of section 12 over twelve seeds inside their bands.

## 16. Left out, on purpose

- Quiet companies that float, are bought by listed ones, or have a case file (section 1).
- The player raising preferred or venture money for his own companies, or running a fund with other people's in it. Each is a game of its own.
- Pay-to-play, tranches, warrants, venture debt, side letters, management option pools, full ratchets, participation without limit, preferences above one times, best-and-final rounds.
- Trados suits, appraisal in private mergers, books-and-records demands by minority holders.
- Section 1202 stock, S corporations, estate tax as arithmetic. They are why some families sell, and only that.
- Bids for a part of a company; two processes in one company at once; a tradable market in private loans.
- Hart-Scott-Rodino's size-of-person test, which would exempt some of these purchases. The engine files whenever the size of the transaction says so.

## 17. Considered and rejected

- **Flagged entries in `S.order`, or a light record:** section 1.
- **A premium on the shares for private companies,** as for listed ones: it pays for repaying debt, and makes the most indebted company the cheapest to buy.
- **A premium on the business for listed companies too:** right in theory, but listed offers are quoted on the share price and every seeded world would move. `co.fresh` shuts the door without that.
- **Counting 45% of a preference** instead of weighing the two ways out: it underprices exactly the terms that pay in full at a sale, a cumulative dividend most.
- **Letting companies lend, with haircuts and a cap a group:** three rules where one will do.
- **A cheaper price from a family with no successor:** the reason belongs in whether they answer. A discount by telephone is a machine.
- **Eighteen months to a full premium, as for listed companies:** at that rate flipping called companies paid 4 points a year pooled, for no work.
- **Setting `born` on waking** to keep `S.order` in order of birth: the screener reads it as the day of listing.
- **Dropping the five employee-owned companies** to save scope: they are one row of numbers and one vote, and the law of them is good.

## 18. How the figures were made

The prototype made sixty companies with `makeCompany` in the owner mix above and ran them by the engine's own functions under `within`; the constants of this document were then put into a copy of `deals.js`, `valuation.js` and `company.js`, and purchases, holding periods and sales were played through `startDeal`, `mg.policy`, `mg.hire`, `deal.shop` and `deal.answer`.
Buyers in those runs saw the true accounts and paid the price stated, so they measure the business and not the bidding, which section 12 draws separately. Loans, covenants and defaults were read off sponsors' companies over four years. Stakes were bought on the first day and held to a sale at the rates of section 3 or six years, then sold at 12% under.
Not yet played by anybody: earn-outs, rollover, cover, first refusal and rounds joined up with the rest. The tests of section 15 say what they have to show.
