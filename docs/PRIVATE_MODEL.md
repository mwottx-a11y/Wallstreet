# Private companies: the model

A specification for `js/engine/priv.js`, `js/engine/pref.js`, `js/data/private.js` and `js/ui/screens/private.js`, and for the small changes the
rest of the game needs. Figures marked *measured* come from a prototype on a copy of this engine: the register below, run beside whole worlds.
Everything else is a design figure, and the test that has to confirm it is named.

> **Step 0 comes first, and is not about private companies.** `newTicker` can hand a new listing the ticker **ST**, which is also the name the ledger
> uses for dispersed holders. From that day `ent(S, 'ST')` is a company, and it is paid the interest, principal and sale proceeds of every dispersed
> creditor in the world. *Measured:* seed `id1`, After the flood, day 480: Sedgefield Terminals lists as ST, and 400 trading days later holds 471 loans and bonds
> with a face of $171bn, a market value of $179bn and a place in the index to match. `audit` is clean, because the books do balance. Seed `id2`, Junk bond summer, does it by day 780. It needs a two-word name with
> the initials S and T, and about a dozen new companies appear a year. The live game has this today. See "Step 0".

## 1. What is decided, and why

**Sixty private companies, on a register of their own.** They are full `Company` records in `S.cos` with their loans in `S.debts`, made by `makeCompany` and
run by `opsWeekly`, `capital`, `closeQuarter` and `financing`. They are *not* in `S.order`. Their list is `S.pv.order`, and the engine is lent to them for a moment at a time:

```js
export function within(S, f) {            // run ordinary engine code on the private register
  const p = S.pv, keep = { rng: S.rng, nid: S.nid, order: S.order, news: S.news, ents: S.ents };
  S.rng = p.rng; S.nid = p.nid; S.order = p.order; S.news = p.wire; S.ents = {};
  try { return f(); } finally { p.rng = S.rng; p.nid = S.nid; p.order = S.order; p.wire = S.news.slice(-60); Object.assign(S, keep); }
}
```

Random stream, id counter, list of companies, newspaper and people are all exchanged. `S.ents = {}` matters: with nobody named in the room `assignLenders`
leaves the whole of a loan with `ST`, so no fund's book changes.

The choice was between three things.

| | Private companies in `S.order` with a flag | A light second-class record | **Real records, own register** |
|---|---|---|---|
| Walkers of `S.order` to be guarded | 105 uses in 36 files. Most ask for `status === 'public'`. About a dozen do not, among them market shares, buyers of divisions, the credit index, the quarterly look for boards that would file, every draw in `marketDaily` | none | **none**: what is not on the list is not walked, now or in code written later |
| World untouched | no: the first daily mark moves `S.rng` | yes | **yes**, *measured*: public state byte for byte the same after 520 to 650 days in Present day, After the flood and Junk bond summer, `S.rng`, `S.nid` and the index included (once the ST ticker is gone) |
| Deals, `manage`, LMT, court, forecasts | work | need a second version of each | **work**: a company joins `S.order` when somebody real touches it |
| Cost a day | 2.5 to 4 ms if marked daily (from fifteen in play, below) | little | **0.20 ms**, *measured*, on days of 9.2 to 12 ms: 2% |
| Save | about 25% on the opening save within a year | 1% | 5% at the start, 11% after two years (section 4) |

**Quiet and in play.** A company on the register is *quiet*. It comes *into play* when the player, a raider, a fund or a listed company comes to own shares, preferred or loans
in it, or signs to buy it. `wake` moves its id from `S.pv.order` to `S.order`, and from then on it is an ordinary private company: marked daily, audited, open to
every engine, on the public dice. `sleep` sends it back when no named party holds anything and nothing is pending. So nothing in the public world changes until
the player really owns something, or a rival does because the player started the contest. From that day the public dice fall differently, as they do after any other trade that makes somebody react.

**What this costs in truth.** In a world nobody touches, a quiet company never floats, never sells to a listed company and never appears in chapter 11,
because each of those would move a public price. Its sponsor sells to another sponsor, its founder to an unlisted buyer, and its lenders take the keys out of court. The flotation desk goes
on inventing its own names as it does now. Listed buyers, flotations and courts come in with the player. This is the one place where the game says less than life does, and it is the price of an unmoved world.

## 2. What the player sees and does

A new page, **Private**, under Markets. It opens on what is on offer now, usually three to six things:

- *For sale.* Gillespie Gravel & Sand, Kestrelgate Partners advising. Final offers due in 31 days.
- *Raising money.* Chartroom Health, $25m of Series C.
- *Wants out.* A cousin at Ostermann Pickle & Brine, 6% of the company.
- *Borrowing.* Good Dog Veterinary Group, $310m, to pay its owner a dividend.

Below that, what he holds, and the directory of all sixty with a search box. Any company in the directory can be telephoned, whether it is on offer or not.

**The four things to do.** Buy the whole of one. Buy part: preferred from the company or shares from a holder. Lend to one, or buy a loan from a lender who is tired. Sell, or wait to be sold.

**What he knows comes in four stages**, and each page says which he is at (`known(S, co)`). Information rights come with control, with a board seat (a tenth of the company in preferred) and with a private loan (`informed(S, co)`):

| | How | What is shown |
|---|---|---|
| 0 Hearsay | always | Trade, town, owners and what they say. Sales to one significant figure. "People who guess say $180m to $270m" |
| 1 The book | sign a confidentiality agreement; free, and it binds (below) | Sales, EBITDA as the seller states it with the add-backs listed, debt, the banker's range |
| 2 The accounts | pay for diligence, or hold information rights | Four quarters of statements, EBITDA to within 1.5% or 2.5%, the loan documents, and what the lawyers found, if they found it |
| 3 Control | own it | Everything, as for any company he runs |

There is no price history, because there is no price. The page prints the last round or the last sale with its date, and a value today by multiples of listed companies, which moves with them.

The confidentiality agreement runs for a year. It bars the group from buying shares or loans in that company from individuals, and from calling its owners except through the bank. Learning the accounts in an auction and
then buying the cousin's 6% is what such agreements are written to stop.

### Example 1. A family company, bought and sold

Played on the prototype with today's `deals.js`, seed `ex1`, Partner, $250m. An agricultural business owned by a family.

| | The book | The accounts |
|---|---|---|
| Sales | $361.7m | $361.7m |
| EBITDA | $47.1m | $41.4m |
| Debt | $79.3m | $79.3m |
| Equity as a going concern | $308.8m | $261.9m |

Rivals in such an auction pay 20% to 46% over the going concern. At 36% over, the book says $420m and the accounts say $356m. Full diligence costs 0.6% of enterprise value, here $2.3m, and
takes 25 trading days of a process that lasts 45. It is the difference between those two bids, and it is sunk if he loses.

He signs at $356m and borrows $175m: 6.1 times EBITDA, interest covered 2.5 times, a cheque of $178m. With a tenth of the equity rolled by the family ($36m) and a seller note of $25m the cheque is $117m, and the lenders see 6.7 times.
In the game played, the present board code held out for $379m and the cheque was $202m. He cut overheads from 15% of the trade's normal margin to 6%, took EBITDA to $47.3m, and sold it twenty-two months
later to a listed competitor at 34% over its value then, for $174m. He finished with $227m. The index made 17%.

That is the ordinary result, and the page should not hide it. The premium paid and the premium received cancel; what is left is the improvement, less fees, less what the trade's multiples did meanwhile.

### Example 2. A Series C, a bad year, and four endings

A software company with 10.0m common shares. Business and cash are worth $124m and it wants $20m. The founders ask for $126m before the money, which is what the model says the paper is worth (section 5). A series that also
*participates*, up to twice its money, would cost him a valuation of $160m; one with an 8% cumulative dividend, $129m. He takes the plain one and gets it at $120m: $12.00 a share, 1.667m shares, 14.3%, a board seat.

Two years on it needs $12m at $6.00. Broad-based weighted average: 12.00 x (11.667 + 1.000) / (11.667 + 2.000) = **$11.12**, so his $20m now converts into 1.80m shares. A full ratchet, which would have cost 5% on the valuation, would have made it 3.33m.

| Sold for (equity) | His Series C | Series D | Founders |
|---|---|---|---|
| $25m | 15.6 | 9.4 | nothing |
| $60m | 20.0 | 12.0 | 28.0 |
| $110m | 20.0 | 15.0, converts | 75.0 |
| $220m | 28.7, converts | 31.9, converts | 159.4 |

Between $32m and $153m he does not care what it fetches, and the founders do. That is what a preference is, and why the board seat comes with a duty.

### Example 3. A loan that is looked after

A sponsor's company with $10m of EBITDA borrows $55m. He lends $30m of it at 5.25% over the policy rate and 98.5, with a leverage covenant 35% above the opening 5.5 times, so 7.4 times, *tested every quarter*.
He is more than half of the class: he is the Required Lenders. At 4.0% policy rates that is $2.8m a year.

A customer leaves, EBITDA falls to $7.0m, leverage is 7.9 times. He has a letter: waive for half a point and 50 basis points (his part $150,000), ask the sponsor to put money in, reserve his rights at the default rate, or call the loan. He waives. A year later it breaks again and the sponsor will not pay.
The company also owes $12m of convertible notes, a $10m seller note and $8m to its trade creditors, and has $20m of Series B outstanding. In chapter 11, with $2m of cash and $5m of costs, `waterfall` gives:

| Worth | Unitranche 55 | Convertible notes 12 | Trade 8 | Seller note 10 | Series B 20 | Common |
|---|---|---|---|---|---|---|
| 48 | 43.0 (78%) | 11% | 8% | 0 | 0 | 0 |
| 75 | paid | paid | 57% | 5% | 0 | 0 |
| 100 | paid | paid | paid | paid | 12.0 (60%) | 0 |
| 125 | paid | paid | paid | paid | paid | 17.0 |

The convertible is an unsecured note and nothing more: the option in it is gone. It is whole at 75 because the seller note turns over what it collects (section 510(a)); trade is no party to that agreement and keeps its share and no more.
The preferred is an interest and not a claim, behind the last creditor and ahead of the common. At 48 he gets $23.5m, and with two years of interest he is about level.

## 3. The sixty

`js/data/private.js` exports `PRIVATE`: `{ t, n, i, hq, y, d, ev, q, own, who: [{ n, r, age? }], fund?, hook }`. `t` is a code of **five letters**, which data vendors give to companies without a ticker. `newTicker`
makes two to four letters, so the two can never meet. No first word of a name may be one that `events.js newName` could build, or the flotation desk would draw once more: a test compares the lists. The names below passed it, with no code in use today.

| | Code, name, trade, enterprise value at the start ($m) |
|---|---|
| **Families, 22** | OSTRM Ostermann Pickle & Brine FOOD 210 · KESSL Kessler-Boyd Pumps MACH 160 · TWOBR Two Brothers Masonry Supply BLDG 95 · GLSPE Gillespie Gravel & Sand BLDG 240 · PRUET Pruett Candy Works FOOD 120 · HAUGN Haugen Tool & Die MACH 70 · MRCHT Marchetti Produce Terminal AGRI 130 · ABRNT Abernathy Linen Service HOUS 85 · EKHRT Eckhart Casket Company HOUS 140 · GRNDL Grindle Island Ferries TRAN 45 · APLWH Applewhite & Daughters Fasteners AERO 190 · DORYP Dory Point Seafood FOOD 75 · RUGLS Ruggles Leather APPR 60 · NETTL Nettle Creek Lumber BLDG 175 · VNDRM Vandermeer Coach Lines TRAN 90 · PRDEX Prideaux Theatres MDIA 55 · CNDLR Candelaria Salt CHEM 260 · KWLCZ Kowalczyk Provision FOOD 320 · TIFFN Tiffin Road Glass PACK 205 · MRCHB Marchbanks Hotels LEIS 480 · NYGRD Nygaard Grain AGRI 410 · APPLG Applegarth Department Stores RETL 150 |
| **Sponsors, 20** | MOLAR Molar Alliance HOSP 620 · GDDOG Good Dog Veterinary Group HOSP 880 · DRAIN Allied Drain & Rooter BLDG 340 · BLUBK Blue Bucket Car Wash RETL 410 · TMPRT Temperate Mechanical Services BLDG 520 · LDGRL Ledgerline Systems SOFT 1,150 · FRTHL Fourth Level Parking TRAN 230 · RNGMO Range of Motion Therapy HOSP 290 · SMLHN Small Hands Childcare HOSP 360 · RENZO Uncle Renzo's REST 450 · IRNHB Iron Habit Fitness LEIS 310 · UNTCL Unity Closures PACK 760 · HEXHD Hexhead Aerostructures AERO 980 · BRKWR Barkworth Pet Foods FOOD 540 · SLVNT Solvent Sciences CHEM 430 · UMBRL Umbrella Brokers Group BRKR 1,400 · QTACR Quiet Acres Memorial HOUS 380 · LNGHL Longhaul Logistics Partners TRAN 300 · SUTUR Suture & Staple MEDD 560 · DRVTM Drivetime Radio MDIA 190 |
| **Founders with backers, 13** | TLTWK Tiltwork SOFT 240 · PRCLM Parcelmate INET 180 · CHRTR Chartroom Health SOFT 320 · PRGEE Perigee Launch AERO 410 · LOAMG Loam Genetics BIOT 150 · QUIRE Quire SOFT 85 · HLFCL Halfcell SEMI 290 · ELBOW Elbow Robotics SEMI 130 · PNLSS Painless MEDD 95 · GHOST Ghost Larder INET 60 · TNDRF Tenderfoot Pay SOFT 520 · NNPIN Ninepin Therapeutics BIOT 210 · WHERE Whereabouts INET 140 |
| **Employees, 5** | MLRCE Millrace Grocers RETL 360 · BRLYM Barley & Mash Brewing FOOD 110 · SCAFF Scaffold Workers' Supply BLDG 85 · UNLBL Union Label Printing PACK 140 · SPNTR Span & Truss Engineering MACH 270 |

Twenty reserves in the same form replace companies that are bought, floated or wound up: one appears every second month while fewer than 56 are left. When the reserves run out no more come.

Descriptions and owners in the voice of `companies.js`. Four that set the tone:

- Two Brothers Masonry Supply. "Brick, block and mortar for four counties. The brothers have not spoken since 2009 and share a desk." *Hook:* either will sell if the other does not know.
- Eckhart Casket Company. "Third generation. Demand is described as steady." *Hook:* Ilse Eckhart, 81, three children, none of whom likes the product.
- Molar Alliance. "410 dental practices and one logo. Same-store growth excludes the stores." *Hook:* held by Tern & Dunlin Capital for six years out of an intended four.
- Quire. "Software that tells lawyers what they have agreed to. Renewal is high, which the founders ascribe to the product." *Hook:* fourteen months of cash.

Sponsors are the houses the game already names (`PE` in manage.js and `SPONSORS` in ch11.js, moved to `data/private.js` and imported by both), so the fund that takes a company in court is one that may be selling another.

**Different owners want different things.** `own` sets why they sell, what they ask and which terms they like.

| | Sells the whole, a year | Because | Asks, over the going concern | Rollover | Seller note | Earn-out | A tenth in escrow |
|---|---|---|---|---|---|---|---|
| Family | 7% | succession, a feud, estate tax | 30%; 20% if nobody follows, 42% if one does | worth 105 to them per 100 | 85 | 60 | costs them 1% of price |
| Sponsor | 22%, by its clock: fund year 4 to 7 | investors want their money | 40% before year 3, 30%, 22% in the last two years | will not | will not | 35 | 6%: they have to distribute it |
| Founder | 18% | the next round is a worse one, or an offer | 35% | 110 | 80 | 65 | 1% |
| Employees | 5% | the plan must buy back the shares of everyone who retires (IRC 409(h)) | 28%, all cash | will not | 80 | 40 | 2% |

An employee-owned company is sold by its trustee, who may not take less than adequate consideration (ERISA 3(18) and 408(e)): 15 more days for the opinion, and the members vote on a merger (IRC 409(e)(3)), who say yes nine times in ten.

## 4. State

`S.pv`, created by `open(S)`; absent in an old save until its first load.

| Field | Meaning | Size |
|---|---|---|
| `rng`, `nid` | own stream, seeded `hash(S.seed + '|private')`; own counter from 5,000,000 | 40 |
| `order` | quiet companies | 0.5 KB |
| `wire` | last 60 private notices, in the shape of `S.news` | 12 KB |
| `live` | processes, below | 4 x 1 KB |
| `seen[id]` | dossier: `{ ca (day signed), lvl, d, exp, e, err, rev, flaw }` | 0.1 KB each, dropped when stale |
| `res`, `mail` | next reserve; day of the last unsolicited letter | 20 |

`co.pv`, on every company of the register, quiet or in play, until it floats:

| Field | Meaning |
|---|---|
| `own` | `'fam' 'spn' 'ven' 'esop' 'len'` (lenders who took the keys) |
| `who` | `[{ n, r (role), w (share among the outside owners), age? }]`. Weights, not share counts, so there is nothing to keep in step with the register of holders |
| `fund` | sponsor: `{ n, in (day bought), px (equity paid), yr (fund year at purchase) }` |
| `quiet` | on `S.pv.order` |
| `last` | `{ d, v, how }`: the last price anybody paid, for the page only. No code prices from it |
| `adj` | add-backs in the book, share of EBITDA: .04 to .18, .06 to .25 for sponsors |
| `flaw` | null or `{ k, x, out }`: something nobody has mentioned (section 6). Hidden |
| `cover`, `earn` | after a purchase by the player: protection and earn-out (section 6) |

Preferred stock is an entry in `S.debts` with `kind: 'PREF'` and `rank: 70`, listed in `co.pref` and **not** in `co.debt`:
`{ face (preference, dividends included), n (shares on conversion), cp, part: 0|2, div, anti: 'bb'|'fr', seat, red (day redemption may be asked) }`. `ST` holds what the earlier backers hold.
It is registered, moved, audited and valued through `moveDebt`, `port.debt` and `D.px` as they are; it is no part of `totalDebt`, leverage, default odds or interest, because it is not in `co.debt`.
Every field the interest code reads is set so that it does nothing: `cpn 0, fix true, amort 0, mat` far away.

A private loan is an ordinary `TL` with `D.pv = { cush, w (day last waived), n (waivers) }` and `docs.cov = { max, spring: false }`.

A process:
```
{ id, co, kind: 'sale'|'round'|'stake'|'loan', d0, due, stage: 'open'|'final'|'closing', bank, who (index in co.pv.who),
  amt, q, px, terms, n (rivals: hidden), mine: { as, ... } | null, final: day | null }
```

**Size,** *measured* against an opening save of 2,844 KB: 142 KB at birth (5.0%). A quiet company keeps no price history, no loan history, and its last **four** quarters instead of 44; numbers are cut to seven figures after each close.
Then: companies 79 KB, quarters 136 KB, loans 74 KB, the rest 20 KB, in all about 310 KB or 11% of the opening save, for good. Quarters are nearly half of it, which is why there are four. A company in play grows like any other, 8 KB at first and 27 KB after eight years.

## 5. The model

### Running quiet companies
Each has its weekday, `hash(id) % 5`. On it, inside `within`: `opsWeekly`; five days of `outlookDaily`'s news in one draw; interest on cash; shocks (below); `closeQuarter` if the close falls in the coming week; `refreshLiquidity`, `capital`, `hazard`; `co.px`.
`sentDaily` and order flow are not run: nobody trades it. `co.sent` stays 0, so value follows `S.mac.mkt`, the trade's multiple and its accounts, as one linked economy should.

*Measured:* 1.0 ms for a week of sixty companies, or 0.20 ms a day. Fifteen in play at once cost 0.6 to 1.0 ms a day more. At the worst that is 11% of a day, against a budget of 25% for both additions.

### Shocks
A listed company in this game is a portfolio of customers. A small one is three of them. On the private stream:

| | Chance a year | Sales lost | Margin | Good year instead |
|---|---|---|---|---|
| Family, employees | 5% | 12% to 35% | 1.5 x loss x normal margin, for a while | 6%: sales up 8% to 22% |
| Sponsor | 10% | 12% to 40% | 1.8 x | 6% |
| Founder | 10% | 45% to 65%, quality -.15, growth halved | none left to lose | 10% |

*Measured,* sponsor companies at 5.1 to 5.4 times EBITDA and half of value: payment default 1.0% to 1.2% a year in the Present day and 2.6% after the flood, on 310 to 490 company-years each, first-lien recovery 65% to 91% on a handful of cases. Without the shocks it was 0.75% in calm times, which is too kind to a direct lender.
Leverage above a covenant set 35% over the opening figure: 9.4% a year in the Present day, 6.5% after the flood. That counts companies that borrowed again to pay their owner without resetting the covenant, as they would have to. The rate with resets has to be measured in step 4, and 4% to 7% is wanted.

### Growing companies
`seg.vc = 1` marks a business that spends its margin on growth. Two lines, both zero for every existing division:

- `opsWeekly`, `mgnTarget` (forecast.js) and `project` (manage.js): target margin less `6 x g x normal margin`, for g above 0. At 30% growth a software company loses 27% of sales; as growth fades at 45% a year, the margin arrives.
- `segEV`: put that spending back into the margin, and replace `growX(g)` by `1 + 1.6 g²`.

The second is what the engine's own future is worth. Discounting the path (45% decay, spending as above, a 9% yearly chance of failure at 40% of value, 3% extra for the wait) gives 1.06, 1.14, 1.26 and 1.41 at growth of 20, 30, 40 and 50% for software, and within .11 of it for the other four trades. Priced with `growX`, or with margins allowed to
heal in two quarters as start-ups' do now, the same companies returned eight times their money in five years. *Measured* with the rule: 1.4 times over five years on 65 companies, half below 1.23, one in twelve below half, best 4.1.

A founder's company with less than nine months of cash raises a round of about 1.6 years of burn (median 7% to 10% of its value). If that is over 60% of its value there is no round: the employees and the product are sold for what they fetch, preferences first.

### Preferred, and how it is priced
The option-pricing method that valuation firms use for 409A reports, on the option this engine already has. Equity is a call on the business above its debt; each class takes a slice between breakpoints:

```js
// s: [{ L: preference counted, n: shares on conversion, part: 0 | 2 }], N: common shares. All series rank equally.
const steps = (s) => s.flatMap((x, i) => { const o = x.L / x.n; return x.part ? [[0, i, 1], [(x.part - 1) * o, i, 0], [x.part * o, i, 1]] : [[o, i, 1]]; }).sort((a, b) => a[0] - b[0]);
export function split(V, D, vol, s, N) {
  const L = sum(s, (x) => x.L), C = (k) => equityValue(V, D + k, vol), E = C(0), out = s.map(() => 0), on = s.map(() => 0); if (!s.length) return { E, com: E, pref: out };
  let com = 0, k = L, c = C(L), p = 0; s.forEach((x, i) => { out[i] = (E - c) * x.L / L; });
  const conv = () => N + s.reduce((a, x, i) => a + on[i] * x.n, 0), pay = (v) => { const n = conv(); com += v * N / n; s.forEach((x, i) => { out[i] += v * on[i] * x.n / n; }); };
  for (const [q, i, y] of steps(s)) { if (q > p) { k += (q - p) * conv(); const c2 = C(k); pay(c - c2); c = c2; p = q; } on[i] = y; }
  pay(c); return { E, com, pref: out };
}
```

`com` and `pref` add up to `E` to the last cent. `L` is counted at **0.45** of the preference (times `exp(3 div)` for a cumulative dividend), because a preference is paid only if the company is sold and not floated, and years from now. At par it would make any preferred worth more than its price, and the solver below would pay an unlimited valuation for it.

`premoney(V, D, vol, A, N, terms)` is the valuation at which paper costing A is worth A. So **every term has a price and the same model sets it.** With 25 raised on a value of 100: plain 101, 8% cumulative dividend 104, participating to twice 128, against 100 for common. A ratchet adds 5% and a redemption right 2%, flat. Participation without a limit (182) is not offered: founders do not sign it, and nobody would believe the number.

The payout at a sale is not a value but arithmetic: `payoff(E, s, N)`, same steps, every holder taking the better of preference and conversion.

Anti-dilution: broad-based weighted average, `cp x (A + B) / (A + C)`; full ratchet, the new price. The preference does not move, `n = face / cp` does.

### What a private stake is worth to its holder
`worth(S, eid, co)` for shares and `D.px` for paper, used by `account`, `portMV` (through `inHands`) and the league table:

- shares in a company with `co.pv` that the group does not control: **0.82** of the going-concern value a share; preferred **0.90**; loans at `D.px` less 1.5 points
- all of it needs **100% margin**

So whoever buys at the going concern is 10% to 18% poorer on the day, and no purchase raises anybody's net worth. That is the cost of illiquidity. What it pays is that companies are sold whole, and buyers of the whole pay a premium the holder shares.

*Measured:* stakes bought at the going-concern value on day one of ten worlds, Present day, and held to a sale (24% of sponsors', 20% of founders', 9% of families' and 7% of employees' companies a year after the first, at 20% to 42% over value) or six years, then sold at 12% under. Return a year over the index, two batches of five seeds:

| | Common | Preferred at the model's price | Never got out |
|---|---|---|---|
| Founders | +4.9, +3.3 | +6.2, +4.7 | 1 in 3 |
| Sponsors, beside the fund | +4.1, +5.1 | +1.5, +2.5 | 3 in 10 |
| Employees | -0.3, +2.2 | -0.8, +1.5 | 3 in 4 |
| Families | -2.2, +0.3 | -2.6, -0.2 | 3 in 4 |

These are pooled money multiples against the index over the holding time, before tax. Founders and sponsors carry more risk than the index, and the spread is wide: one in five sponsor stakes returned under half. A family stake earns nothing for waiting, which is why a cousin's block has to be cheap. The asking prices in section 6 (founders 0% to 10% over the model) bring the middle to **+2 to +4**.

### Lending
`quoteDebt(S, co, { priv: true, ... })` plus **1.5 points**. *Measured* on 180 sponsor companies: that call alone gives 3.4% over the policy rate in the Present day (all-in 7.3%) and 5.9% after the flood (8.4%), below what direct lenders get for these risks. With 1.5 points: about 8.8% and 9.9% first lien, 10% to 12% second lien. After the flood one company in five gets no quote at all.
Expected loss is 0.2% to 0.6% a year. So an unlevered lender earns 8% to 9% before tax with little noise, trails the index in most years, and cannot borrow against it.

## 6. Actions

All through `act`, all with a pure `preview` of the same name in `priv.js` returning `{ ok, why, msg, warn: [], ... }`. `as` is the player or a company he controls; limits are per group (`root(S, as)`). Amounts in $m.

| Action | Parameters | Does | Refuses, among others |
|---|---|---|---|
| `pv.sign` | `proc` or `co` | Confidentiality agreement; stage 1 | "The bank asked who you were, and then asked again." (reputation under 25, or no way to pay a tenth of it) |
| `pv.dig` | `co, depth: 'quality'|'full'` | Diligence: `quality` max(.05, .15% of EV), 15 days, EBITDA ±2.5%, finds a flaw 35% of the time. `full` max(.25, .6%), 25 days, ±1.5%, 85%. The dossier is good for 130 days | "The room is open to bidders. You have not signed anything." · "The accountants are still in there." |
| `pv.call` | `co` | Rings the owner of a company that is not for sale. A letter in 5 to 10 days: no; the whole at a number; a minority only | "They were asked in March. Families remember, and so do funds." (65 days) |
| `pv.bid` | `proc, eq, debt?, roll?, note?, earn?, cover: 'none'|'escrow'|'policy'` | Sealed offer for all the shares, replaceable until the day | "Final offers mean final." · "A fund cannot roll over. It has investors, and they have asked for money." |
| `pv.join` | `proc, amt, terms: { part, div, anti, red }, pre` | Takes part of a round: 10% to 60% of it, group under half the company afterwards | "They will take your money at $126m before it. Not at $90m." |
| `pv.take` | `proc` | Shares or a loan from a holder, at the stated price | "You signed something. It says you may not." |
| `pv.lend` | `proc, hold, spread, cush: .25|.35|.45` | Offers to lend all or part | "That would be more than your account can spare, and nobody lends against it." |
| `pv.out` | `co, q` or `debt, face` | Looks for a buyer: 25 days, then a letter with a number between 70% and 86% of the going concern, or 1.5 to 4 points under a loan's price | "It is under offer already. Wait and be paid." |
| `pv.redeem` | `debt` | Asks for the preferred to be redeemed, from its fifth year | "The certificate says the fifth anniversary." |
| `pv.agent` | `debt, how: 'waive'|'cure'|'reserve'|'call'|'keys'` | What the Required Lenders do about a breach | "You hold 30% of the class. The others will decide, and tell you." |
| `pv.vote` | `proc, yes` | Consent of a series he controls, where it has a veto | |

Messages in the usual voice. `pv.dig`: "Four people in quilted waistcoats have gone to Ohio. Expect a binder on 14 May." `pv.bid`: "Sealed at $356m. The bank will describe every other bid as strong."

### Sales
1. The process opens for 45 days (60 for employees). Two to five rivals, one to three when credit is tight (`mac.cr > 1.6`). The number is not shown: "several parties".
2. A rival's limit: `E x (1 + U(.20, .40) + .06 if in the trade) x exp(.05 z)`, less the flaw if it found it (70%), never above the cap in `shopTerms`. `E` is the going concern **on the accounts**: they have done their work. These are the terms on which the player sells companies today, so buying here and selling there is even, less costs.
3. The odds shown for a bid are the chance that it tops 2 to 5 draws of that, over the error in what the player knows. Without diligence they are taken over the book, and the sheet says how wrong the book may be.
4. If the best two are within 4% and one is the player's, a letter asks for best and final: five days, once.
5. If the player wins, or his called owner agrees, `sign` wakes the company, moves the owners' shares to `FAM` or `SPN`, and calls `startDeal(S, { kind: 'lbo'|'merger', ..., agreed: true, roll, note })`. Financing, antitrust, reverse fee and closing are `deals.js`. *Tried:* an `lbo` of a woken company runs through it as it is, closes in 27 trading days and leaves `audit` empty.
6. If somebody else wins, he has a letter saying who, and roughly at what price. A sponsor's purchase changes `co.pv`. A listed buyer or a raider can only win a process the player has bid in: then the company wakes and `startDeal` runs for them.

**What the seller compares** is cash plus each other part at the weights in section 3, less the cost of the cover, against the best rival, who pays cash.

- *Rollover:* up to 30%. The owner keeps that share of the new equity, held by `FAM`. Only when the player buys in person.
- *Seller note:* up to 15% of the price. A real tranche: `NOTE`, rank 50, 7% fixed, six years, held by the seller, subordinated by contract. Lenders count it.
- *Earn-out:* up to 15%, on **sales** in the two years after closing: nothing at the growth of the last year, all of it ten points higher, straight between. Two years' growth has a middle of 6% and runs from -13% to 26% (*tenth to ninetieth percentile*), so a target from 4% to 14% pays 42 cents on the dollar. Booked at that value in `otherL`, paid from the company at the end, a general unsecured claim if it files.
  A seller believes in his own sales and counts it at 60, so the buyer gains up to 3% of the price by offering one. That is all the structure there is to gain from, and it is why earn-outs exist.
- *Cover:* `escrow`, a tenth of the price for 18 months, pays for any flaw but a lost customer. `policy`, representations and warranties insurance: premium 3% of a limit of a tenth of EV, retention .5% of EV, three years. It pays for tax and false accounts, and excludes pollution, pensions, lost customers and whatever diligence found. The money comes from outside the ledger's people (`cash(S, co.id, x, 'other')`).

**Flaws.** One company in five has one at birth; others appear at 2% a year. After a sale they surface at 60% a year.

| | What | Costs | Paid by escrow / policy |
|---|---|---|---|
| `site` | something under the car park (CERCLA) | 4% to 12% of EV | yes / no |
| `tax` | sales tax never collected in nine states | 2% to 6% | yes / yes |
| `pension` | withdrawal liability in a multi-employer plan (ERISA 4201) | 3% to 10% | yes / no |
| `books` | sales booked early | EBITDA 8% to 18% lower | yes / yes |
| `client` | the largest customer has already decided | sales down 12% to 25% | no / no |

A flaw found takes its middle cost off the price in every later calculation, for rivals and seller too.

### Rounds and blocks
**Rounds.** The founders ask `premoney(...) x U(1.00, 1.10)`, fixed for the quarter by `mkRng`, for the terms chosen, so the sheet can show at once what each term costs. Earlier backers take the rest at the same price. A tenth of the company brings a board seat and the accounts. A series votes as one: whoever holds most of it may refuse a sale that pays the series less than its preference, a new series ahead of it, or a dividend.

**Blocks.** Employees offer .3% to 3%, cousins 5% to 25%, at 4% to 12% under the going concern **as the book has it**, with no accounts, no seat and no veto. The company and the other holders have twenty days to take it at the same price, and do so with probability `.75 / (1 + exp(-(ln(worth / price) - .12) / .06))`. They know what it is worth and he does not.
*Worked out on 200,000 draws:* he gets 80% of those offered at 6% under, and they are worth 1.5% more than he paid; 67% of those at 12%, worth 7% more. What is left is not a bargain but a fair price for having to wait.

**Loans for sale** come at `D.px` less 1 to 3 points, in pieces of 5% to 30% of the class, from a lender whose fund is ending. The borrower's consent is taken for granted unless the player is a competitor (a company of his in the trade).

### Lending
A sponsor's company borrows on a purchase, a maturity or a dividend. The market's margin is `s* = quoteDebt(priv).cpn + .015`. The odds of winning: `1 / (1 + exp((s + (.35 - cush) x .025 - s*) / .0035))`, so a tighter covenant is paid for by a lower margin. Fee 1.5 points. Hold any part; `ST` has the rest.
Documents: `genDocs` with `{ prs: 'aff', buy: 'dutch', antiSub: true, jc: true, chewy: true, dd: true, unsub: .05, nong: .05, incr: 0, rp: .05 }`. A direct lender's paper is what the lab's other loans wish they were.

**The covenant is tested** on every close: `totalDebt / (LTM EBITDA x (1 + docs.addb))` against `docs.cov.max`, `addb` .10. On a breach, if the group holds more than `docs.thr`, he chooses; otherwise the club does, and shares its fee.

| | |
|---|---|
| `waive` | half a point, 50 basis points more, the ratio reset 15% above where it is. After three the letter says "again" |
| `cure` | the owner is asked for enough cash to repay down to the ratio. It pays if value is over 1.15 times the debt and it has not paid twice already. If not, the letter says so and the breach stands |
| `reserve` | 2 points of default interest, no dividends, re-tested next quarter |
| `call` | the loan falls due today. From here it is `distress`, `lmt.js` and `ch11.js`, as they are |
| `keys` | the owner hands over the company in satisfaction of the loan (UCC 9-620). Offered when value is under the debt and the class is the only funded debt: the lenders get the shares, `own` becomes `len` |

A quiet company in trouble has its own short version (`workout`, below): no letters, no court.

## 7. Ways out

`leave(S, co)` runs weekly over companies in play that the group does not control, on the private stream, at the yearly rates of section 3 times credit weather `clamp(1.3 - .35 cr, .2, 1.3)`.

- **Sold.** To a sponsor, or if `shoppers` finds one, to a listed company through `startDeal`. A drag-along brings every holder; appraisal was waived in the agreement (*Manti Holdings v. Authentix*, 261 A.3d 1199 (Del. 2021)). Debt repaid, `payoff` to the series, the rest to the common. A letter with the arithmetic, line by line.
- **Floated,** instead of a sale, for a third of founders' and a quarter of sponsors' exits: equity over $250m, `ipoWindow` open. All preferred converts. `goPublic`; his shares are locked up for 26 weeks like everybody's. The company keeps its five letters, loses `co.pv`, and is then a listed company like any other.
- **Recapitalised.** A sponsor's dividend is paid on every common share. Series holders are asked first.
- **Redeemed.** From year five. The company pays what it lawfully can: only out of surplus (DGCL 160), and only out of "funds legally available", which means money (*SV Investment Partners v. ThoughtWorks*, 7 A.3d 973 (Del. Ch. 2010), affirmed 37 A.3d 205 (Del. 2011)). Here cash above twice the minimum, over three years. What is not paid stays preferred, earns 8%, and brings a second seat. It is not a default.
- **Sold on** by `pv.out`, at a price that hurts.
- **Chapter 11.** In play, `H.onDistress` is ch11.js's own. Preferred is a class of interests between the last creditor and the common.
- **Stuck.** The page says how many years he has held it, and what the owner said last time.

**Quiet workouts.** `distress` in a quiet company comes to `priv.js` first (`H.onDistress` wrapped, as `derivs.js` wraps `H.onDelist`). Value over 1.1 times debt: two more years, one more point, 5% from the owner. Under: the lenders take the keys, debt is cut to the lower of 55% of itself and half of value, `own: 'len'`, and it is for sale within a year. One line on the private wire.

## 8. What changes elsewhere

| File | Function | Change |
|---|---|---|
| corp.js | `newTicker` | Step 0: never `ST PUB MIP` |
| | `killCompany`, `absorb` | also end `co.pref`; `delete co.pv` |
| | `asListed`, `goPublic` | per share through `common()`; `goPublic` converts `co.pref` first |
| valuation.js | `segEV` | the `vc` line |
| | **new** `common(S, co, E)`, `prefMarks` | the common's part of an equity value. `E` when there is no preferred, so nothing changes for anyone else |
| | **new** `worth(S, eid, co)`; `inHands` | the discounts of section 5 |
| | `eyes` | for `co.pv`, the dossier while it is good; otherwise the book |
| | `waterfall` | ranks 60 and up are filled one after the other, not together. Same result while there is only rank 60 |
| ledger.js | `audit` | `co.pref` like `co.debt`; and for quiet companies the same checks over `S.pv.order`, plus: no named holder, not in `S.order` |
| | `removeDebt` | also takes the id out of `co.pref` |
| | **new** `prefsOf(S, co)` | |
| company.js | `opsWeekly` | the `vc` term |
| | `closeQuarter` | for `co.pv` when nobody outside is `informed`: keep `co.hid` (x .8, + .035 z, - .006) instead of revealing it; no wire |
| | `financing` | no change. `mg.pay` .65 families, .4 employees, 0 sponsors. Cash over a sixth of sales is paid to the owners after the year's last close (families were found hoarding nearly half a year's sales) |
| market.js | `priceCompany` | `prefMarks` when `co.pref` |
| | `account`, `debtReq`, `eqReq` | `worth`; 100% on anything with `co.pv` |
| | `tradeDebt` | refuses `PREF`; loans with `co.pv` are sold through `pv.out` |
| deals.js | `draft` | takes `agreed`, `roll`, `note` |
| | `startDeal` | `agreed`: skip the board, `sign` at once |
| | `finPlan` | shares bought less the roll; the note as a tranche held by the seller, no fee; series that will not convert are a use of cash at their preference |
| | `closeFull`, `sweepOut` | leave the rolled shares; convert or pay `co.pref`; then `H.onBought?.(S, co, d)` for cover and earn-out |
| | `standalone`, `fairPx` | `common()` |
| | `fairness` | a company of his that buys one in which he holds shares, preferred or loans is dealing with him: his gain over the going concern goes through `dealing()` |
| group.js, manage.js | `fresh`, `mark`, `project` | `common()`; `project` also the `vc` term |
| ch11.js | `classesOf`, `dist`, `stakeOf`, `emerge`, `payOut` | `claimsOf = [...debtsOf, ...prefsOf]`; name "Preferred stock interests" for rank 70; no head count in its vote (1126(d)); `relist(S, co, co.pv ? 'private' : 'public')`; new shares of a private debtor are private |
| | `planTests` | 1129(a)(10) asks for an accepting impaired class of *claims*, so rank 70 must not count towards it, as the old shares do not. Nothing else: rank order already gives 1129(b)(2)(C), and a dissenting preferred class keeps the common from receiving anything until its fixed preference is met |
| | `dist` | avoidance recoveries left after the unsecured go to `behind` classes one rank after the other, not together |
| | committee, involuntary petition, DIP rules | read claims of rank under 60 only: a holder of preferred is no creditor, cannot petition, and does not sit on the committee |
| every reader of `port.debt` (about 20, in lmt, risk, forecast, reports, credit, rivals, lab, news, career) | | `PREF` is skipped where the question is about loans, and listed as preferred where it is about holdings. A test puts a series in a book and opens every page |
| lmt.js | `covenants` | also `TL` with `D.pv`, handed to `priv.js` |
| events.js | none | |
| ai.js | `considerRoom` (new) | whether a raider joins an auction the player is in (section 10) |
| forecast.js | `mgnTarget` | the `vc` term |
| | `projectCompany`, `monteCarlo`, `scenarioGrid`, `tornado`, `dcf` | `{ ok: false, msg }` when `known(S, co) < 2` |
| | `remark` | `common()` |
| reports.js, screener.js, dealmath.js | company reports | same refusal; portfolio report has a Private section; `facts` uses `common()` |
| risk.js | `durOf`, liquidity table | preferred has no duration; private holdings are "years, not days" |
| ui/app.js | `G.start` | `open(S)` if there is no `S.pv`. Search includes `S.pv.order` |
| ui/links.js | `names`, `ways`, `NEXT` | the register too; a company with `co.pv` leads to its Private page |

## 9. Words

**Letters.** At most one unsolicited letter in 30 trading days, never pausing the clock, and only for something the player could pay for.

| From | When | The point |
|---|---|---|
| A bank | an old save's first day; day 5 of a new game | There is a market without a tape, and here is its page |
| A bank | a sale he could afford opens | Teaser: trade, region, "Project Trowel". Buttons: sign, or bin it |
| An owner | answers `pv.call` | One of nine letters by owner and mood |
| His accountants | diligence is done | Book against accounts, one paragraph on what was found, and what it does to the price |
| A bank | best and final; won; lost | Pauses. Lost: who paid roughly what, and what his work cost |
| A founder | a round is open; a down round will move his conversion price | The arithmetic of the weighted average, in full |
| A series | his consent is needed | Yes or no, and what each does to him |
| A borrower | the covenant is broken | Pauses. The five answers, each with its preview |
| Counsel | a flaw has surfaced; an earn-out is due | What it is, who pays |
| A company | sold, floated, redeemed, or the keys handed over | The table from example 2, filled in |

**Headlines.** `S.news` only for companies in play: `pv_sale`, `pv_round`, `pv_down`, `pv_loan`, `pv_keys`, `pv_flaw`, three templates each, with `FACTS` for buyer, down round and who paid. `ipo`, `merger_close` and the court's keys serve as they are. Quiet companies go to `S.pv.wire`, shown on Private. For example: "Tern & Dunlin sells Molar Alliance to Marrowstone. Both describe the price as attractive."

**Missions,** appended, so that nobody's list is reordered: *Buy something with no price* (own any part of a private company) and *Be repaid* (get money back from one, by sale, flotation, redemption or a loan repaid).
**Distinctions:** Quality of Earnings (withdraw after diligence found something), Waterfall Feature (be paid a preference while the common gets nothing), The Keys (take a company from its owner for a loan), Down Round Survivor, Good Leaver (exit at three times cost), Project Something (lose five auctions; secret).

**Codex.** Category "Private markets". New: `private-market`, `confidentiality-agreement`, `teaser-and-book`, `data-room`, `quality-of-earnings`, `representations-and-warranties` (with *ABRY Partners v. F&W Acquisition*, 891 A.2d 1032 (Del. Ch. 2006): no contract excuses a lie in the contract), `rwi-policy`, `escrow-indemnity`, `earn-out` (*Lazard Technology Partners v. Qinetiq*, 114 A.3d 193 (Del. 2015): a buyer may run the business as it likes, short of intending to avoid the payment), `rollover-equity`, `seller-note`, `liquidation-preference`, `participating-preferred`, `anti-dilution` (both formulas), `pre-money`, `board-seat-and-vetoes` (*In re Trados*, 73 A.3d 17 (Del. Ch. 2013): directors owe their duty to the common), `drag-and-tag`, `right-of-first-refusal`, `redemption-right`, `option-pricing-method`, `restricted-securities` (Rule 144; section 4(a)(7); Rule 10b-5 applies to private sales too), `direct-lending`, `esop`, `fund-life`, `strict-foreclosure`, `register-of-private-companies` (game rules: what quiet means, and what the game leaves out).
Extended: `preferred-stock` and `absolute-priority-rule` with 1129(b)(2)(C) (the greatest of a fixed preference, a fixed redemption price and the value of the interest) and 1126(d) (two thirds in amount, no head count); `convertible-bond` (its option does not survive the petition; 510(b) subordinates a claim for damages on buying the shares); `due-diligence`, `unitranche`, `maintenance-covenant`, `equity-cure`, `dividend-recap`.

## 10. Rivals and sponsors

- **Sponsors** run by clock. Year 2 to 4, if leverage is a turn under where it began and `mac.cr < 1.5`: a dividend loan, 30% a year (the engine's own rule for `tag: 'lbo'`). Year 4 to 7: for sale. Year 8 and later: for sale at 22%, and "past its term" on the page. They bid in every auction, and never against a company they own already in that trade.
- **Raiders** join an auction only once the player has bid. At most one, with a chance of 35%: style `lbo`, `empire`, `heir` or `value`, cash over 35% of the price, trade in `likes` or not in bad mood. Limit as a financier's, plus .10 x (risk - .5). It says so with a line from `raiderQuip`. If it wins, it runs the company as it runs others.
- **Listed companies** in the trade are represented by the `.06`. If the winner is "in the trade" and `shoppers` returns names, it is one of them, for real.
- **Private-credit funds** are the club in `ST` while a company is quiet. At `wake`, two or three of them (`fk: 'private'`) take the names on the loan, so votes, cooperation and court have people in them.

## 11. Old saves, dice and secrets

**Old saves.** `S.v` stays 1. `open(S)` runs at load, and in `weekly` for a game run without the interface. It needs nothing from the past: sixty companies are made at today's multiples, with four quarters written backwards from today's run-rate (all the fields of `closeQuarter`, growth and a point of noise). It draws nothing from `S.rng`, takes no id from `S.nid`, and touches no price, cash or order. New games open it on their first day after the prologue, by the same code.

**Streams.** Quiet life, processes, rivals' limits and exits: `S.pv.rng`, passed as `S.pv` to `rnd`, `chance` and the rest. Anything asked twice (owners' moods, guesses, asking prices): `mkRng(hash(seed | co | what | quarter))`. The public dice are used only by public engines on companies in play.

**Hidden, and why it cannot be inferred.**

| Hidden | Kept because |
|---|---|
| True EBITDA (`co.hid`) | Every figure at stage 0 and 1, every odds, range and preview comes from `estEbitda`, which is what the book says. The truth is used only by people who know it (rivals, sellers, insiders with a right of first refusal), and only when they *act*, in `weekly`. |
| `co.q`, cash, liquidity to the cent | At stage 0 and 1 no function that reads them is reachable: one gate, `closedBook(S, id)`, at the head of each analytic and each tab |
| The flaw | Nothing hints at it. The policy excludes *found* flaws and says so in the same words with and without one |
| Number and limits of rivals | "Several parties". Odds are averaged over 2 to 5 |
| Why a holder exercised its first refusal, or did not | He learns that they did. That is information, as in life, and he has no shares to use it on |
| The owner's ask | Told in a letter after a wait. It is the higher of what the book and the accounts support, so it can reveal that the book is too *low*; the owner has just said so |

`twist` in `test/leak-world.mjs` gets the register: `disguise` every quiet company, invert flaws, rivals' limits and moods not yet voiced. `leak-room.mjs` gets the Private page, six company pages at stages 0, 1 and 2, all sheets, all previews.

## 12. Doors, and how each is shut

| The door | Shut by |
|---|---|
| **A price that has not heard the news.** The last round was in March, software has fallen 30% since | Nothing is ever dealt at `last`. Every price is formed that day from live multiples. A signed price binds both sides for at most 27 days, as a listed merger does |
| The offer in the letter is stale | Blocks, loans and rounds are priced at the moment of `take`, `join` or `lend`. The letter's figure is an indication and the sheet shows the new one |
| **A flat fee against an unlimited position.** One report, used for everything | Diligence is priced off enterprise value, serves one process, and the agreement bars every other way in for a year |
| Research the night before results (closed last month) | There are no results and no market in which to use them. Whoever sells to him knows more than he does. *Worked out on 200,000 auctions,* gain on the price of selling at the engine's own terms: |

| Bids, over what he believes the going concern to be | No diligence | Quality of earnings | Full |
|---|---|---|---|
| 25% | wins 21%, -8% | 5%, -3% | 2%, +2% |
| 35% | 50%, -11% | 28%, -6% | 22%, -3% |
| 45% | 79%, -15% | 71%, -10% | 67%, -9% |

So diligence is worth six to ten points of the price and never makes a flip pay. Money comes from running the company, as it does for listed buyouts.

| The door | Shut by |
|---|---|
| **His own acts move a price he is paid on.** Starve a company to miss its earn-out | The test is on sales, which no dial moves much, and pays in proportion, so there is no cliff. Selling the company or a division makes it due in full |
| Cut to break a covenant and take the keys | He sets policy only where he controls, and lender's rights over his own company are an affiliate's: `keys` and `cure` refuse, equitable subordination applies as now |
| Mark his own book up | `worth` is below any price he can pay. A new round at a higher price changes nothing but the engine's own value |
| **Buy and flip** | Above; and `ripeness` still pays the full premium only after 18 months |
| Buy the minority the day before the company goes on sale | A process and a block in the same company never overlap: a block is not offered within 130 days before a sale is due, and `take` refuses while one is open. The seat brings knowledge of a sale, and then he may not buy |
| **Tax and financing.** Margin money at 6% into loans at 9% | 100% margin on all of it. Interest is ordinary income as it accrues. A cumulative dividend is in `face`, is no income until paid, and is counted at .45 |
| Pay himself from a listed subsidiary | `fairness` and `dealing()` see his shares, preferred and loans in the target |
| **Per ticket, not per group.** Five companies of his in one auction; three of them each under half of a round | One bid, one dossier, one agreement, one round limit per `root` |
| Two offers in one process | The later replaces the earlier |
| **A number a screen gives away** | Section 11. Asking twice gives the same answer. The odds for a bid move with the bid and with nothing hidden |
| Hold most of a series, refuse every sale until paid off | The veto covers only sales that pay the series less than its preference. After two refusals the others convert it by majority of all preferred |
| An Intern living on blocks of $200,000 | At most a third of offers come within anybody's reach, no more than two a quarter, and each waits years. Expected +3 to +5 a year on that money, and one in five loses half |

**What the strategies should make,** a year over the index, median of six seeds, eight years, to be measured by `tools/simulate.mjs` at the end of each step: blocks and rounds +2 to +5; buying whole companies +2 to +6; direct lending -3 to +1 with a worst fall under 8%; buying the book without diligence under -3. Anything over +8 is a hole, not a strategy.

## 13. Screens

All at 390 px first; sections and buttons wrap. No new colours, no new component except the term sheet's price line.

**Private** (`private.js`, nav "Private", under Markets, after Credit; `count` = processes with something of his due). Three tabs, *On offer*, *Yours*, *Everybody*.
- *On offer.* One card a process: kind, name, one line of why, size on the right, days left. No KPIs above it. Empty state: "Nothing is for sale this week, or nobody has said so. Ring an owner." with a button to the directory.
- *Yours.* First the total: paid, carried at, received. Then a card each: what it is (18% of the common, $20m of Series C, $30m of unitranche), carried at, years held, the next thing that can happen. A breach or a consent comes first.
- *Everybody.* Search, owner and trade as chips, cards with name, trade, owner, guess. Private wire at the foot.

**A private company** is the company page with `co.pv`. First screenful: name, trade, who owns it and what they want, in two sentences; the value line ("Last sold in 2022 at $190m. People who guess say $180m to $270m."); what he may do, primary first. Then a strip with the four stages of knowledge and what the next one costs. Tabs *Overview*, *The accounts*, *Debt*, *Owners*; the middle two say what it takes to open them until they are open. No chart of a price.

**Sheets.**
- *Look into it:* two cards side by side, what each costs, takes and finds, and the days left in the process. Below the later one: "The bids are due before the accountants are."
- *Offer for the whole:* four steps. The price (slider in turns of EBITDA and in dollars, odds under it, the banker's range marked). The money (debt slider, `finPlan`'s cheque). The rest of the price (rollover, note, earn-out; the odds move as they do, with what each is worth to *this* seller in words). The risk (none, escrow, policy). The foot always holds odds, cheque and the button.
- *Term sheet:* amount; four switches (participates, dividend, ratchet, redemption); one line that answers each: "They would now want $160m before the money." A small bar chart: what he gets if it is sold for half, the same, twice, four times.
- *Lend:* hold, margin, covenant; odds of winning; what breaks it ("EBITDA down 26%"); what he recovers if it fails, from `waterfall`.
- *Covenant broken:* five buttons, one line each of what it does and pays.
- *Sell it:* what it is carried at, what somebody might pay, twenty-five days. `confirmBox`.

Elsewhere: Desk and portfolio show a Private line; Credit lists his private loans; Deals, Empire, Court, Lab need nothing new once a company is in play.

## 14. Tests

`test/private.test.mjs` unless named. The first six are the contract.

1. **The world does not move.** Four scenarios, two years, with and without the register: everything but `S.pv` and its companies and loans is the same JSON.
2. **An old save** (fixture from the release): loads, opens, every `px`, `cash`, `S.rng`, `S.nid`, net worth the same; four years on, `audit` empty weekly.
3. `audit` finds each planted fault: a quiet company with a named holder, one on both lists, preferred that does not add up.
4. `within` restores everything when `f` throws.
5. **Leak** (`leak.test.mjs`): the twin differs in truth, flaws, rivals; same words on every page, sheet and preview at each stage.
6. Every preview is pure, and every action does what its preview said, to the cent.
7. Speed: sixty quiet weeks under 2 ms on the test machine; opening save grows under 7%, two years on under 12%.
8. `split` adds up to E for 500 random structures; is monotone in E for every class; one series, `V` far above: conversion value; far below: all to the preference. `payoff` against twelve cases worked by hand, example 2 among them.
9. `premoney` rises with every term. Both anti-dilution formulas by hand; no change in an up round.
10. `waterfall`, `classesOf`, `planTests` with preferred: the table in example 3; preferred gets nothing while any creditor is short; the common nothing while preferred is short and dissents; no head count in the vote; its acceptance alone does not satisfy 1129(a)(10). With rank 60 alone, results as today (`ch11.test.mjs` untouched).
11. A private debtor emerges private, with the lenders' shares registered.
12. Wake and sleep: value the same to the cent; there and back leaves the record as it was; 40 at random over a year, `audit` empty.
13. Buying: all four owners x terms; money adds up across buyer, company, seller, lenders; note is rank 50; rolled holder keeps its share; earn-out books and pays.
14. Diligence: errors have the stated spread over 2,000 draws; finds flaws at the stated rate; found flaws are excluded from the policy.
15. The auction: odds shown against won, by band, within 6 points on 1,500 bids at each stage of knowledge.
16. First refusal at the stated rate; refused while an agreement binds, by any company of the group.
17. Covenant: tested on last twelve months; majority counted by group; each of the five answers; thirty waivers cost what thirty waivers should.
18. Exits: drag pays every holder; flotation converts, locks up and leaves an ordinary listed company; redemption never takes cash below twice the minimum.
19. `vc`: engine and `projectCompany` agree on margins and growth within noise; divisions without the flag unchanged to the bit.
20. `own-acts.test.mjs` and `doors.test.mjs`: earn-out, own mark, repeated asking, slices of a block, round trips inside a group.
21. Data: codes, first words, trades, twenty reserves; every codex id resolves; `links.test.mjs` and `sheets.test.mjs` on the new pages at 360 and 390 px.
22. `balance.test.mjs`: four scripted players over six seeds inside the bands of section 12.

## 15. Building it

Each step ends with all tests passing and something worth releasing.

**Step 0, a morning. The ticker.** `newTicker` skips `ST`, `PUB`, `MIP`. Worlds in which it happened play differently afterwards, and rightly. A save that already has a listed company called ST needs the lead's decision: rename its id everywhere except in `D.holders`, `D.lenders` and `co.owed`, hand its `port.debt` back to nobody, and take out the cash it was paid, which is the interest and principal in `cf` and `q`. That moves the price of that one company and, a little, the index, against the rule that no price may move. The alternative is to leave such saves alone, in which case their quiet loans need another name than `ST` for the residual.

**Step 1. The register.** `private.js` data, `open`, `within`, quiet life, workouts, processes that resolve among sponsors, `known`, `eyes`, the gate, the Private page (On offer, Everybody), company page, codex. Nothing to buy yet but something to read. Tests 1 to 5, 7, 19, 21.

**Step 2. The whole of it.** `wake`, `sleep`, `sign`, `dig`, `call`, `bid`, sales, terms, cover, earn-out, raiders in the room, letters. Tests 6, 12 to 15.

**Step 3. Part of it.** `pref.js`, `common`, rank 70 in `waterfall` and in court, rounds, blocks, `worth`, exits, consents, redemption. Tests 8 to 11, 16, 18.

**Step 4. Lending, and the reckoning.** `lend`, loans for sale, covenant, `agent`, keys; missions and distinctions; reports; the scripted players; the constants set by them. Tests 17, 20, 22.

If time runs short, step 4 can wait. Step 3 cannot be left half done, because `common()` touches every price.

## 16. Left out, on purpose

- Quiet companies that float, are bought by listed ones, or go to court (section 1).
- The player raising preferred or venture money for his own companies, or running a fund with other people's in it. Each is a game of its own.
- Pay-to-play, tranches, warrants, venture debt, side letters, management rollover and option pools, working-capital adjustments, participation without limit, preferences above one times.
- Trados suits, appraisal in private mergers, books-and-records demands by minority holders.
- Section 1202 stock, S corporations, estate tax as arithmetic. They are why some families sell, and only that.
- More than one round of best and final; bids for a part of a company; two processes in one company at once.
- A tradable market in private loans. There is a telephone, and a price that hurts.
- Hart-Scott-Rodino's size-of-person test, which would exempt some of these purchases. The engine files whenever the size of the transaction says so.

## 17. How the figures were made

The prototype made sixty companies with `makeCompany` in the owner mix above and ran them by the engine's own functions under `within`. Present day and After the flood, five and four seeds for business results; ten seeds for returns; three scenarios for the unmoved world.
The margin of `closeQuarter` and cash hoarding were read off the same runs. Six seeds put a median within about three points a year (docs/BALANCE.md), so the return table says which owners pay for waiting, and not how much to the point. The auction and first-refusal figures are draws from the rules as written, not games.
Nothing here has been played by a scripted player with all the pieces joined. Section 12 says what that has to show.
