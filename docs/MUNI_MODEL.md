# Municipal debt: the model

A specification to build from. It says what the player sees, what is stored, how things are priced, what the law does, and what has to change in each
file. Units are the game's: $ millions, trading days, fractions. Where a figure is said to be measured, it came from a scratch model that runs on the game's own
macro engine (`tools/munical/` on this branch: a measuring instrument, not the module, to be deleted once the tests in section 15 exist).

## 1. What it is, in one page

Nine states that never were, one commonwealth with its own power company, and thirty-two towns, counties, schools and
authorities inside them: 43 issuers, 94 bonds, $71bn. Interest is exempt from the player's 37% tax, so the bonds yield less than Treasuries and are worth more to him. They trade
through dealers who charge for it. Their credit follows the game's one economy and the companies whose works are in the town. When one runs out of money there
is an exchange offer, and then, if its state allows it, chapter 9, where a holder with more than a third of a class has something to say.

**Decisions that shape the rest**

| Decision | Why |
|---|---|
| Issuers are fictional *states* and places, not fictional towns in real states | A real state is a real issuer. Eight of the names are real proposals for statehood that failed and the ninth, Norumbega, is a place on old maps that was not there, so nobody can mistake them. Head offices keep their real cities, which are only postal addresses; what a town taxes is the *works*, and each works is in one of these places |
| **Nothing hidden is stored.** A surprise is drawn on the day it is announced | There is then no hidden number for a screen to give away. Everything the price uses is on the page |
| **Only the player holds exempts.** A company he runs is refused | At 25% a ten-year Treasury at 4.28% leaves a company 3.21%, and the exempt bond pays 2.91%. A bank gets no deduction for the money it holds them with (section 265(b)). The refusal says so. It also removes group limits, dealings with himself, fair prices, fold and spin, and about ten edits in the company engine. Companies come in as employers, taxpayers and conduit borrowers |
| Interest is credited by the day, as on Treasuries | No accrued interest to trade, no coupon date to buy for |
| Prices on the screen are *evaluated*, as a pricing service does it. The player's trades never move them | He cannot lift a mark he is margined or paid on. What he pays or gets moves away from the mark instead |
| No short sales and no default swaps on these names | A short seller cannot pass on exempt interest; the lender's substitute payment is taxable. In practice the market has no shorts. It closes most of the ways to be paid for harming a town |
| Own code for chapter 9, in `js/engine/c9.js`. Nothing of `ch11.js` is called | Chapter 11 there is built on enterprise value, a waterfall and new shares. A town has none of the three. What is shared is arithmetic of ten lines (1126(c)) and the manner of the page |

## 2. The player's way through it

1. **Markets, then Municipals.** The first screen answers "what does it pay me after tax?": the ten-year triple-A exempt yield, what it is worth to somebody at 37%, and the Treasury beside it.
   Under it, four lists: *Good*, *High yield*, *In trouble*, *New issues*.
2. **An issuer.** Its rating, its one-line history, who employs the town, whether money comes in faster than it goes out, how long the reserves last, who stands where in line, and its bonds.
3. **A ticket.** Face, price with the dealer's concession, yield to worst, taxable-equivalent yield, what happens to premium or discount in tax, margin, and what he loses if long rates rise a point.
4. **Owning it.** Interest arrives daily and is not in the tax accrued. The desk, the Lab, the risk report and the tax report count it.
5. **Trouble.** A letter, only because he holds the bonds: an exchange offer to accept or refuse; then a petition; then a plan he can object to, bargain over or vote on.
6. **Exit.** Sale to a dealer, a call at par, maturity, or whatever the plan pays.
7. **From the other side.** The page called *Run it* for a company he controls has a card "The town": what it pays there, ask for an abatement, move the works, close them, or finance a waste or dock facility through the state.

### Example one: twenty million of a good bond
Partner, $250m, Present day. State of Westsylvania 4.75% due in 20 years, callable at par in seven. Evaluated price 112.12, because it is priced to the call.
$20m face costs 112.62, $22.5m. Interest is $0.95m a year, exempt. The $2.5m of premium runs off his basis at $0.36m a year and **is not deductible** (section 171(a)(2)), so he may not claim
a loss when it is repaid at par. Yield to worst is 2.77%, worth 4.39% taxable; the seven-year Treasury at 4.2% leaves him 2.65%. A point on long rates in a year costs him $1.2m, 5.4%; a point off earns 6.0%, because the call takes the rest.

*On margin.* $60m of his own and $120m borrowed at 5.75%: interest received $7.6m, paid $6.9m, none of it deductible because it carries exempts (section 265(a)(2)), premium lost. If nothing moves he is down $2.3m, 4%. Rates up a point: down $16.6m, **28%**. Down a point: up 7%.

### Example two: the poultry works at Cumberlow
He controls Harlan County Poultry, 22% of Cumberlow County's tax base. The county's 17-year bonds are at 105.8.
- *He asks for an abatement.* The works pay the county about $7.3m a year. Investing $18.3m brings half of that off for ten years, $3.7m a year, taxed at 25% like any other profit. At 6% it is worth $20.6m after tax against $13.7m after tax spent: $6.9m, about 0.7% of the company, once in ten years.
  Jobs rise 6%. The county gives up 3.9% of its revenue and gets back 1.1%, so its bonds go to **104.5**. The press release mentions jobs; note 14 to the accounts mentions the rest.
- *He closes the works instead.* Notice of 60 calendar days, $44m of cost, $7.3m a year saved. The bonds go to **82** the same afternoon. If he sold $5m of them in the quarter before, the loss he avoided is $1.2m. Holders sue for three times that, the staff opens a file, and the ticket had told him so.

### Example three: a third of a class
Harmony Forge ($310m of revenue, $255m of bonds, $523m short on pensions) files. Its limited-tax bonds, $85m, were at 90 a year ago and are at 25.0. Counsel's estimate for the class is 34.
He buys $30m, 35% of the class, at 26.3 on average, 1.3 points over the screen: $7.9m. The town's plan offers 31. Without his votes the class cannot accept, and pensions are to get 72, which a judge has to be talked into. He asks for 37; the odds shown are 53%; the
town signs, and so everybody in the class gets 37. The plan takes effect after 455 days. He receives $11.1m. Of the $3.2m gain, $2.8m is accrued market discount taxed at 37%; tax is $1.1m and counsel $0.3m. Net $1.8m, **12% a year** on the cheque after everything. Had collections fallen
meanwhile and the plan paid 24, he would have lost $0.7m, his costs and the time.

Over 40 ten-year worlds and 347 classes in cases, with a fifth of the cases dismissed, a holder who bought at the petition and sat still made 13% a year in the middle case before tax (one in four 4% or less, one in twenty −10%). One with a third who bargained made 17% after his costs (6%, −7%).

## 3. The atlas

`js/data/munis.js` holds the issuers, the insurers, headlines (same form as newsdesk.js, `if:` conditions included), letters and employers. Pure data.
Columns: revenue a year; `fx` share of revenue going to debt service and pensions; `res` reserves over revenue; `b` sensitivity to the business cycle; `pf` pensions funded; `L` pension liability over revenue; `dsc` net revenue over debt service;
`room` how much taxes can rise and services fall, as a share of revenue, before law or politics stops it; `q` what the ratios do not say (wealth, size, management; higher is worse); `g` drift a year; `oil` sensitivity to crude. Employers are company ids with the share of the tax base (for an authority: of its usage).
Bonds are pledge, face, years to run at the start (each times a random .85 to 1.15).

| id | Issuer | State | Revenue | Figures | Employers | Bonds | Opens near |
|---|---|---|---|---|---|---|---|
| NOR | State of Norumbega | NOR | 46000 | fx 0.17 res 0.1 b 1.6 pf 0.72 L 1.6 room 0.1 q 0.3 | - | ULT 2600/9, ULT 1900/19 | A+ |
| WST | State of Westsylvania | WST | 31000 | fx 0.15 res 0.07 b 1.4 pf 0.62 L 1.7 room 0.08 q 1 | - | ULT 1700/8, ULT 1300/18 | A+ |
| FRK | State of Franklin | FRK | 27000 | fx 0.07 res 0.15 b 1.3 pf 0.92 L 0.8 room 0.12 q -0.5 | - | ULT 1200/10, ULT 800/17 | AAA |
| NCK | State of Nickajack | NCK | 29000 | fx 0.1 res 0.11 b 1.5 pf 0.78 L 1 room 0.09 q 0.6 | - | ULT 1100/7, ULT 900/18 | AA |
| SUP | State of Superior | SUP | 24000 | fx 0.12 res 0.09 b 1.7 pf 0.74 L 1.3 room 0.09 q 0.6 | - | ULT 1200/9, ULT 1000/20 | AA- |
| VAN | State of Vandalia | VAN | 38000 | fx 0.27 res 0.04 b 1.5 pf 0.44 L 3.4 room 0.07 q 1.4 | - | ULT 3800/8, ULT 3100/19, POB 2400/7 | BBB |
| ABS | State of Absaroka | ABS | 14000 | fx 0.06 res 0.19 b 1.3 pf 0.86 L 0.8 room 0.12 q -0.4 | - | ULT 500/9, ULT 400/16 | AAA |
| TXL | State of Texlahoma | TXL | 52000 | fx 0.06 res 0.22 b 1.3 pf 0.82 L 0.7 room 0.12 q -0.6 | - | ULT 1500/10, ULT 1300/21 | AAA |
| JEF | State of Jefferson | JEF | 98000 | fx 0.13 res 0.14 b 2.2 pf 0.76 L 1.4 room 0.09 q 0.2 | - | ULT 5200/9, ULT 4600/20 | AA |
| SAN | Commonwealth of San Telmo | SAN | 9200 | fx 0.36 res 0.02 b 1.2 pf 0.1 L 3.4 room 0.06 q 3.2 g -0.009 | - | ULT 3400/12, ULT 2900/22, STX 4100/24 | BB- |
| SEP | San Telmo Electric Authority | SAN | 3300 | dsc 1.06 res 0.08 b 0.4 room 0.07 q 1.5 g -0.01 oil 0.12 | - | REV 2900/15, REV 2400/24 | B |
| PWE | City of Port Wendell | NOR | 1450 | fx 0.14 res 0.17 b 0.9 pf 0.78 L 1.2 room 0.12 q 0.8 | CPNI 0.09, HWAM 0.06, KBGO 0.02 | ULT 210/8, ULT 160/17 | AA |
| ASH | City of Ashmere | NOR | 620 | fx 0.24 res 0.06 b 0.9 pf 0.58 L 2.4 room 0.06 q 2.6 | LTHG 0.14, SNUP 0.05, MDGY 0.03 | ULT 140/7, LT 110/15, COP 60/12 | BBB |
| TPK | Norumbega Turnpike Authority | NOR | 1500 | dsc 1.75 res 0.7 b 0.8 room 0.2 q 0.2 | - | REV 900/12, REV 1100/24 | AA- |
| UNO | University of Norumbega | NOR | 5200 | dsc 2.3 res 0.35 b 0.3 room 0.15 q 0.3 | - | REV 420/10, REV 520/23 | AA+ |
| HFG | City of Harmony Forge | WST | 310 | fx 0.29 res 0.03 b 1.1 pf 0.47 L 3 room 0.05 q 3.4 g -0.006 | GKC 0.18, HCAN 0.08, ALTK 0.04 | ULT 70/6, LT 85/14, POB 60/11, COP 40/9 | BB |
| HFS | Harmony Forge City School District | WST | 240 | fx 0.13 res 0.05 b 0.3 pf 0.62 L 1.5 room 0.05 q 2.8 g -0.004 | GKC 0.1, HCAN 0.05 | LT 75/9, LT 60/18 | A- |
| ERS | Erskine County | WST | 880 | fx 0.12 res 0.09 b 1 pf 0.8 L 0.9 room 0.06 q 1.6 | LIGC 0.04, OSTR 0.02, GWTE 0.09 | LT 120/9, LT 90/16 | A+ |
| ERW | Erskine County sewer warrants | WST | 270 | dsc 1.08 res 0.1 b 0.3 room 0.1 q 1.6 | - | REV 560/18, REV 430/26 | B |
| LRK | City of Larkhaven | FRK | 1700 | fx 0.11 res 0.26 b 0.9 pf 0.93 L 0.8 room 0.15 q -0.4 g 0.006 | BGHB 0.12, GCIR 0.05, CWHS 0.05 | ULT 260/8, ULT 210/18 | AAA |
| LRA | Larkhaven Regional Airport Authority | FRK | 430 | dsc 1.55 res 0.9 b 1.8 room 0.12 q 1 | GCIR 0.45 | REV 340/11, REV 480/23 | A+ |
| CUM | Cumberlow County | FRK | 95 | fx 0.1 res 0.12 b 0.8 pf 0.84 L 0.7 room 0.07 q 3.6 | HCPL 0.22, TRBN 0.05, HRWF 0.04 | LT 28/8, LT 22/16 | A |
| CUH | Cumberlow County Hospital District | FRK | 160 | dsc 1.25 res 0.14 b 0.4 room 0.03 q 3.5 g -0.006 | HCPL 0.12 | REV 46/12, REV 62/22 | B+ |
| PDO | City of Port Dolor | NCK | 780 | fx 0.22 res 0.08 b 1.2 pf 0.6 L 2.1 room 0.07 q 2.2 | PAPB 0.16, GBR 0.1, BWPY 0.04 | ULT 130/7, LT 150/14, POB 110/12 | BBB+ |
| TAM | Tamarind Lakes Improvement District | NCK | 9 | dsc 1.1 res 0.25 b 3.5 room 0 q 3.6 | HRTG 0.4 | REV 58/22 | B |
| VAU | City of Vauquelin | SUP | 1150 | fx 0.33 res 0.03 b 1.1 pf 0.55 L 3.6 room 0.06 q 3 g -0.007 | DLVN 0.24, BLPI 0.06, STMF 0.03 | ULT 190/7, LT 240/12, POB 420/11, COP 130/14 | BB |
| VAW | Vauquelin Water and Sewerage | SUP | 560 | dsc 1.42 res 0.55 b 0.3 room 0.18 q 1.6 g -0.004 | DLVN 0.1 | REV 620/13, REV 780/25 | BBB |
| SPA | Superior Lakes Power Agency | SUP | 890 | dsc 1.5 res 0.45 b 0.5 room 0.12 q 0.2 | VAS 0.2 | REV 310/9, REV 420/20 | A- |
| OME | City of Old Meridian | VAN | 4900 | fx 0.36 res 0.09 b 1.1 pf 0.31 L 5.5 room 0.1 q 0.8 | FEDT 0.1, GPRV 0.08, PUGR 0.05 | ULT 820/8, ULT 900/18, ULT 300/24 | BBB- |
| OMB | Old Meridian Board of Education | VAN | 6100 | fx 0.18 res 0.05 b 0.7 pf 0.52 L 1.9 room 0.05 q 3 | FEDT 0.06, GPRV 0.05 | LT 700/10, LT 900/20 | BBB+ |
| OMS | Old Meridian Stadium Authority | VAN | 62 | dsc 1.22 res 0.5 b 2 room 0.05 q 0.6 | - | COP 180/13, COP 210/25 | BBB- |
| EMB | Embarras County | VAN | 210 | fx 0.08 res 0.28 b 0.7 pf 0.9 L 0.6 room 0.12 q 0.7 | BSKL 0.15, RCAM 0.03 | ULT 34/8 | AAA |
| MEF | City of Medicine Fork | ABS | 1250 | fx 0.09 res 0.27 b 1.1 pf 0.88 L 0.8 room 0.14 q -0.3 g 0.006 | PGSI 0.15, HRDL 0.06, GBGR 0.05 | ULT 190/9, ULT 160/19 | AAA |
| GRW | Greasewood County | ABS | 58 | fx 0.09 res 0.18 b 0.9 pf 0.86 L 0.6 room 0.08 q 3.4 | SBOW 0.35 | LT 17/8, LT 14/15 | A+ |
| BLT | Medicine Fork Beltway Corporation | ABS | 74 | dsc 1.04 res 0.5 b 1.1 room 0.1 q 1.6 g 0.004 | - | REV 430/16, REV 390/27 | BB- |
| CAL | City of Caliche | TXL | 900 | fx 0.1 res 0.24 b 1 pf 0.79 L 0.9 room 0.1 q 0.6 oil 0.12 | APRO 0.12, CDPL 0.08, LLVE 0.06 | ULT 140/8, ULT 120/18 | AAA |
| CIS | Caliche Independent School District | TXL | 640 | fx 0.12 res 0.2 b 0.4 pf 0.8 L 0.8 room 0.06 q 0.8 | APRO 0.08, CDPL 0.05 | ULT 240/10, ULT 260/24 | AA |
| HDM | Harlan Draw Utility District No. 9 | TXL | 14 | dsc 1.3 res 0.6 b 2.4 room 0.08 q 1.5 g 0.02 | HRTG 0.4 | REV 48/11, REV 55/21 | BBB |
| SOL | City of San Olvido | JEF | 4200 | fx 0.13 res 0.23 b 1.3 pf 0.82 L 1.3 room 0.12 q -0.2 g 0.004 | FNDB 0.09, PLNM 0.02, RBST 0.02 | ULT 430/9, ULT 390/20 | AAA |
| DVE | City of Delta Verde | JEF | 420 | fx 0.25 res 0.07 b 1.7 pf 0.68 L 2.4 room 0.05 q 2.6 | LKSP 0.1, RDVH 0.08, BHER 0.05 | LT 60/9, POB 125/13, COP 95/18 | BBB |
| DVH | Delta Verde Healthcare District | JEF | 210 | dsc 1.2 res 0.18 b 0.4 room 0.03 q 3.1 g -0.006 | RDVH -0.05 | REV 70/14, REV 85/24 | B+ |
| LPV | Las Palmas Secas Visitors Authority | JEF | 330 | dsc 1.95 res 0.6 b 2.6 room 0.05 q 0.8 | GMDR 0.45 | REV 380/10, REV 420/22 | AA |
| JHF | Jefferson Housing Finance Agency | JEF | 900 | dsc 1.9 res 0.8 b 0.2 room 0 q -0.4 | - | REV 350/13, REV 400/25 | AAA |

Pledges: `ULT` unlimited-tax general obligation, `LT` limited-tax, `STX` sales tax pledged by statute, `REV` revenue bonds, `COP` certificates of participation in a lease subject to annual appropriation, `POB` pension obligation bonds, which are **taxable** (borrowing to invest is arbitrage, section 148).
Also set in data: `ins` (insured by): ASH, HFG ULT, PDO LT, VAU ULT and LT, OME's 24-year, OMS both, DVE COP, HFS both, CUH, BLT's longer: 16 issues. `esc` (pre-refunded, escrowed in Treasuries to the call): the shorter bond at PWE, TPK and JEF; priced as triple-A to the call date and in nobody's bankruptcy. `amt` (private activity: LRA, the conduit bonds): 12 basis points more yield, and the page says the game does not compute the alternative minimum tax.
Calls: anything over 10.5 years to run may be called at par, from a date two to nine years out; new long bonds, ten years after issue. `sl` true (a statutory lien on taxes): JEF and NOR localities.

- **State of Norumbega.** On every map of the coast until 1600 and on none since. Taxes income, and spends April finding out how much.
- **State of Westsylvania.** Petitioned for admission in 1776. Congress has the matter under advisement and Westsylvania has a retirement system.
- **State of Franklin.** Fell two votes short in 1785 and has balanced its budget ever since, to make a point.
- **State of Nickajack.** Has no income tax and a great deal of weather.
- **State of Superior.** Fifty-first state, by its own count. Lives on motor cars, iron and an unclaimed-property fund.
- **State of Vandalia.** Promised everybody a pension in its constitution and has been looking for the clause that pays for it.
- **State of Absaroka.** Issued licence plates in 1939 and debt somewhat later. Rich in severance tax and suspicious of it.
- **State of Texlahoma.** Two states that merged on paper. The paper is rated triple-A.
- **State of Jefferson.** Half of its income tax comes from one per cent of its residents, who have good years together.
- **Commonwealth of San Telmo.** An island, a flag and forty billion of promises on nine billion of revenue. Too sovereign for chapter 9 and not sovereign enough to do without it.
- **San Telmo Electric Authority.** Burns oil to make electricity and patience.
- **City of Port Wendell.** Insurance, medicines and a harbour nobody has needed since the railway.
- **City of Ashmere.** Once made most of the nation’s soap. The river is recovering.
- **Norumbega Turnpike Authority.** Forty-one plazas. The bonds were to be repaid and the tolls removed in 1986.
- **University of Norumbega.** Two medical schools, one football team, and a reserve policy the football team is not aware of.
- **City of Harmony Forge.** A chemical works with a town attached. The town has noticed this.
- **Harmony Forge City School District.** Fewer pupils each September and the same number of roofs.
- **Erskine County.** Solvent, tidy, and answerable for a sewer.
- **Erskine County sewer warrants.** Payable from the net revenues of the system and nothing else, which the county repeats at each meeting.
- **City of Larkhaven.** Grew by a third in ten years and has asked it to stop.
- **Larkhaven Regional Airport Authority.** Forty-five gates in every hundred belong to one airline.
- **Cumberlow County.** Poultry, a courthouse and a bond counsel who also does wills.
- **Cumberlow County Hospital District.** The only maternity ward for sixty miles, and the reason it loses money.
- **City of Port Dolor.** Paper, refining and a pension bond the council remembers as free money.
- **Tamarind Lakes Improvement District.** Six hundred lots, forty houses, one lake. Assessments are payable by whoever owns the other lots.
- **City of Vauquelin.** Pronounced Vocklin by everyone who has lent to it. Built for two million people, of whom a third remain.
- **Vauquelin Water and Sewerage.** A department of the city with better credit than the city, a fact the city would like to use.
- **Superior Lakes Power Agency.** Sells electricity to thirty-one town halls and one steel works.
- **City of Old Meridian.** A third of every tax dollar goes to people who used to work there.
- **Old Meridian Board of Education.** Borrows each August against taxes due the August before.
- **Old Meridian Stadium Authority.** Leased to a football team at a rent described as symbolic. The city makes up the symbol, subject to appropriation.
- **Embarras County.** The name is French and the budget is not.
- **City of Medicine Fork.** Software, semiconductors and a bicycle path with its own bond issue.
- **Greasewood County.** One smelter. The county prefers the phrase concentrated tax base.
- **Medicine Fork Beltway Corporation.** Traffic is forty per cent of the forecast. The forecast has been thanked for its service.
- **City of Caliche.** Rich when oil is, and prudent for about a year afterwards.
- **Caliche Independent School District.** Guaranteed by the state’s school fund, which owns land with oil under it. The high-school stadium seats eighteen thousand.
- **Harlan Draw Utility District No. 9.** A developer, a well and a board of five who own one square metre each.
- **City of San Olvido.** Collects its taxes from a search engine and cannot find its parking meters.
- **City of Delta Verde.** Bought a marina at the top of the market, with other people’s pensions.
- **Delta Verde Healthcare District.** Competes with a private hospital across the road, which is winning.
- **Las Palmas Secas Visitors Authority.** Nine per cent of every hotel bill in the city. It has never defaulted and has never been sober.
- **Jefferson Housing Finance Agency.** Lends to first-time buyers and is repaid early whenever rates fall, which it takes personally.

**Chapter 9 authority by state** (fictional statutes with real models): *yes*, FRK, NCK, TXL, JEF (JEF after 60 days of neutral evaluation, as in California Government Code 53760 and following); *ask*, NOR, WST, SUP, ABS (the governor or a board must agree); *no*, VAN; *act*, the commonwealth. States themselves cannot file: a State is not a municipality (section 101(40)).

**The commonwealth.** Section 101(52) makes a territory a "State" except for deciding who may be a debtor under chapter 9, so San Telmo can neither file nor authorise its utilities to; and section 903(1) stops it from writing its own law (*Puerto Rico v. Franklin California Tax-Free Trust*, 579 U.S. 115 (2016)). The game has Congress pass "the Territorial Relief Act", modelled on PROMESA, 48 U.S.C. 2101 and following, on the day San Telmo runs out: an oversight board, which alone proposes the plan. In `c9.js` that is the same case with `kind:'act'`: no eligibility fight over state consent, the board as proponent, everything else as in chapter 9, because the Act borrows it.

**Region of a company** (for "somewhere in"): the state of `hq` maps to a region: NOR = NY NJ CT MA RI VT NH ME DE MD; WST = PA WV OH; FRK = VA NC SC TN KY; NCK = GA AL MS LA AR FL; SUP = MI WI MN; VAN = IL IN MO IA; ABS = MT WY SD ND NE ID CO UT KS; TXL = TX OK NM; JEF = CA OR WA NV AZ AK HI. All 272 opening companies map.

**Insurers.** Two, not listed companies: *Adamant Financial Guaranty* (`s0` 2, `beta` 1.2) and *Perdurable Assurance* (`s0` 4, `beta` 3.0: it also insured things that were not municipal). Weekly score `s = s0 + 5·beta·(cr^.6 − 1) + 40·losses paid over capital`. Over 18 it is in rehabilitation under its state's insurance law (an insurer may not be a bankruptcy debtor, section 109(b)(2)) and pays 25 cents of each claim in cash with a note for the rest, worth nothing on the page.

## 4. State

One new key, `S.muni`, called M below. Nothing else in S changes shape, except the player's portfolio, which gains `muni` the first time he buys.

```
M = { v:1, rng, nid (starts 5e6), d0 (day opened), pi (price level since then),
  rho, fl, rw,                 dealers' and funds' part of the yield (fraction), flow state, this week's index return
  ix, ex:{y, inc, dis},        total return index from 100; this tax year's exempt interest and disallowed margin interest
  is:{id:Issuer}, bd:{id:Bond}, ins:[{id,s,paid,st}], cal:[Deal], cases:[Case], done:[Case summary, last 12],
  sub:[Stream], tr:[{d,b,is,f,px}] (his trades, 65 days), news:[…160], lock:{issuer:day},
  trust:{R04:{cash,pos:{bond:{q,cost}}}, R07:{…}}, hist:{d,ix,r10,rho,hy} (weekly, 520) }
Issuer = { id, x (local luck), gl (drift so far), adj (taxes raised, services cut), pf, res ($m), rev ($m, now), bal or dn, rr, yrs, s (score), rat (published notch),
  st:0 sound|1 watch|2 oversight|3 not paying|4 in court|5 out within three years, since, act (nowcast), emp:[{co,sg,w,r0,a0,f0 (overheads then),a,gone?}], h:[score weekly, 104] }
Bond = { id:'HFG2', is, pl, f, cpn, mat, call, ins?, esc?, tx?, amt?, iss (day), px, y (to worst), stop? (day interest stopped), cl? (own class), tb, ts (his buying and selling lately, face), td, h:{holder:face}, w:[px weekly, 104] }
port.muni = { bondId:{ q, cost, day, ad (basis adjusted to) } }     player only
Case = section 8. Stream = { co, sg, is, amt (a year), from, to, kind:'abate'|'left', jobs0 }. Deal = { id, is, pl, amt, T, lo, hi (talk), open, close, ask:{P:$m}, ref? }
```

Sizes measured as JSON: 94 bonds with two years of weekly prices 81 KB, issuers 37 KB, the rest about 20 KB: **about 140 KB, 5% of a 2.8 MB save** (3% of the 4.3 MB one I grew). Round `px` to 6 digits and history to 4.
Holders not named in `h` are dispersed: `f − Σh`. Named fund holders (section 11) live **only** in this registry. Their `ents[..].port` is not touched, because the old engine reads it.

**Ledger** (`ledger.js`, new functions, the only writers of holdings): `moveMuni(S, from, to, b, face, px)` where either side may be `'ST'`; `retireMuni(S, b, face, px)` pro rata to all holders, cash to the player, a trust's purse or nobody; `issueMuni(S, spec)`; `swapMuni(S, b, share, news)` for an exchange or plan. `income(..., 'ex')`: cash and `cf.inc`, and `M.ex.inc`, never `tax.ord`.
**audit()** adds, when `S.muni` exists: Σh ≤ f + 1e-6 for each bond; `P.port.muni[k].q` equals `h.P`; every held bond exists; a trust's positions equal `h[Rxx]`; no company or other entity has `port.muni`; f, px, res, trust cash finite; each case's claims equal the face of its bonds.

## 5. Money in and out of an issuer

All of it is arithmetic on public things: `S.mac`, crude, the employers' revenue, and M's own fields. Weekly, except where said.

**Employers.** `works(S, e)` finds the division: (1) any living company holding segment `e.sg`; else (2) if `e.co` is alive and has a division in the same trade with at least 90% of the last revenue, that one; else (3) read the wire as a town would: today's `asset_sale` or the past-deal record names a buyer; its division in that trade; else (4) `gone:'closed'` if the company was liquidated or converted, `gone:'private'` (activity frozen where it was) if an unlisted buyer took it. On (2) and (3) rebase `r0`, `a0` so that nothing jumps.
`a = a0 · (rev / (r0·pi/pi0))^.8 · (1 − (fat0 − fat)) · (ch11 ? .85 : 1)`, clamped 0 to 1.6. `fat0` is `e.f0`. Jobs shown are 2.4 per $1m of the division's revenue, rounded to tens. Revenue and overheads are public; margins and `hid` are never read. A closed works loses 75% at once and comes back a quarter of the way in three years.

**Nowcast.** `act = 1 + 1.25·b·gap + k·Σ w(a−1) + x + gl ± .5·oil·clamp(crude x, −1, 1)`, k = .8 for tax-backed and 1 for an authority; `x' = −.35x dt + .028 dW`; `gl' = g`. Its use of the week's own macro is the point: a price never waits for the accounts.

**Tax-backed.** Pension cost = `L(.055 + (1−pf)/18)`; `pf` moves with 55% of the index's return less .062, and 2% of the gap a year in contributions. `bal = act − 1 + adj − (pension cost − the opening one) − abatements`. Quarterly: `res += bal·rev/4` (cap 45% of revenue); if `bal < −.004`, `adj` rises by 17% of the hole until `room` is used; if `bal > .02`, a little goes back to the voters.
**Authority.** `dn = dsc·(1 + (act − 1 + adj)·lev)`, `lev = clamp(rev/(dsc·ds), 1, 3.2)`, `ds` = 6.8% of the bonds. Reserves take the surplus over 1.0; a fifth of it leaves when `dn > 1.35`. Under 1.20, the rate covenant, rates rise by up to 2 points a quarter while there is room.
**Reports.** Once a year, on a day set by the issuer's place in the list, the audited accounts come out: a surprise N(0, 1.2% of revenue) is **drawn that day**, moves `res` and `x`, and is news if over 1.5%. Disclosure says "unaudited" until then.

**Score** (0 best, 21 worst; a rating notch is the same scale):
```
yrs   = (rr + .02 + 1.5·max(0, room − adj)) / burn            years until the money and the room are gone; burn = −bal, or (1−dn)·ds/rev; none if ≤ 0
run   = 9·clamp(1 − yrs/3, 0, 1)
taxes:  s = q + 26(fx' − .06) − 13(min(rr,.35) − .15) − 38·clamp(bal, −.12, .04) + run
rates:  s = q + 11.6 − 13.5·ln(clamp(dn, .55, 3)) − 5(min(rr,1) − .4) + run
```
`rat` moves one notch a month towards `round(s)`, with chance .35, and is news. Nothing is priced or margined off `rat`, so a downgrade is late news of what the price knew, as in life.

**Status.** 1 at s ≥ 12. 2 (oversight) at s ≥ 15.5 or under two months of cash, in states that provide it: `room + .02`, a state loan of 4% of revenue once, both announced. 3 when `res < −3%` of revenue, the room is used and `bal < −1%`. **States never reach 3:** they delay payments, cut aid (a tenth of the fall in a state's `act` below 1 passes to its schools and cities) and their score stops at 15. The commonwealth can.

Measured, 24 worlds of ten years, Present day: **2.9 issuers of 43 stop paying in ten years**; After the flood, 16 worlds of five years, 3.4 in five; binge, half of one in four years. Real municipal defaults are a small fraction of that. The page says so: "These are the ones worth writing about. The other fifty thousand issuers pay."

## 6. Prices

```
R(T)     .60 at 0, .62 at 2, .64 at 5, .68 at 10, .83 at 20, .88 at 30, straight between
aaa(T)   = R(T)·yld(S,T) + (.011(cr^.6 − 1) + rho)·(1 − e^(−T/2.5))
tax(T)   = yld(S,T) + .004·cr                                            for taxable bonds
spr(s)   = .0009·e^(.20 s)·cr^.7 · (.45 + .55·min(1, T/10))               with s' = clamp(min(13.5, s) + pledge, 0, 21)
pledge   ULT −.5  LT 0  STX −3  REV 0  COP +1.4  POB +1.6 ; statutory lien −.5 more
lam(s)   = .0045·e^(.32(s−8))·(.5 + .5cr^.7)                             with half the pledge step
p0(T,y)  = c·A(y+lam,T) + e^(−(y+lam)T) + lam·Rec·A(y+lam,T)            A is annuity() in valuation.js. Rec = .8 × the class's estimate, section 8; .6·.8 under s 7
perform  = min( p0(T, y(T)) , p0(Tcall, y(Tcall)) if callable )
LAM(s)   = cr^.25·.33·ln(1 + e^((s−15.9)/1.1)),  Q = s < 8 ? 0 : 1 − e^(−LAM)
px       = (1−Q)·perform + Q·1.06·Rec
```
The second part is what a near default looks like: a coin toss between par and the plan, and not a permanently high yield. A single hazard priced names at a score of 18 at 48, and buying those returned 39% in the next year.
`enhanced` (CIS): score 0. Escrowed: `aaa(Tcall)`. Insured and paying: price at `min(s, ins.s)`; if the issuer has stopped and the insurer has not, the insurer pays and the bond is priced at `ins.s + 3`.
In court: `.94·est·e^(−.14·sqrt(cr)·years left)`, `est` as in section 8. Yields shown are solved from the price; for a bond in trouble the page shows price and estimate and no yield.
Repriced daily, all of them; it is cheap. `score` and `price` must be **pure functions of (view, issuer, bond)** because the Lab and the risk desk call them on shocked copies.

**Flows.** Weekly `fl = .945 fl + .25·clamp(22·rw − 4.8·max(0, Δcr), −1.6, .7)·.9 + .16 z`, clamped −5 to 2; `rho` moves a quarter of the way each day to `−.0030·fl`. Money chases last week's return, and a widening of credit sends it out.

Measured. The scratch model has the finances, prices, flows, tax and margin of sections 5 to 7. It lets employers wander at random, rolls maturing bonds over, takes a case from the last dollar straight to its result, and has no annual surprise, exchange offer, insurer, rival or new-issue calendar, so test 5 has to be run again on the module.

| | Present day (24 worlds, 10 y) | After the flood (16, 5 y) |
|---|---|---|
| Investment-grade year, 2 / 50 / 98% | −2.6, +3.2, +10.1; mean 3.5 | −6.7, +3.2, +15.8; mean 3.8 |
| High-yield year | −19.6, +4.7, +35.5; mean 5.5 | −19.4, +7.1, +61.5; mean 12.4 |
| Ten-year ratio to Treasuries, 2 / 50 / 98% | 60, 71, 105% | 60, 77, 118% |
| `rho`, basis points | −19 to +53 | −20 to +56 |
| Worst fall of the good bonds, middle world | 6.5% | 12% |

Year ahead by score, Present day: 0 to 9 returns 3.3 to 3.6%; 10 to 15, 1.7 to 3.1%; 16-17, 0.4% (18% stop paying); 18-19, 19% (34%); 20-21, 11% (51%). Thin samples at the end (385 and 552 bond-quarters from a few dozen names), and falls of over 15% in a third of them. Opening yields, Present day: triple-A 2.63 / 2.91 / 3.82% at 5, 10 and 30 years against 4.12 / 4.28 / 4.35 on Treasuries; triple-B 3.2 to 4.0; double-B 3.3 to 4.8.

## 7. Dealing, tax and margin

**Dealer.** `half = clamp((.0015 + .001·T/10 + .03(1 − min(p,1)) + odd + (s ≥ 9.5 ? .004 : 0))·(1 + min(2, max(0,rho)/.0025)), .0015, .04)`; `odd` = .0125 under $100,000, .004 under $1m. Size: with `z` his net trading in the bond as a share of the issue, fading 3% a day, the next `n` pays `.06·(z + (z+n))` more on average. It is a tally, so forty slices cost what one order does. Selling inside ten days of buying a new issue costs another half point: the syndicate takes its concession back.
On offer at once: 10% of the issue less his tally, half as much again when `rho > .0025`, 30% in court; never more than 85% of the dispersed part plus half of what funds hold. So a third of a class in court takes about two weeks of asking. Sales: always a bid.

**Tax, in `tradeMuni` and `retireMuni`.** `basis(p, b, day)`: a cost over par runs down in a straight line to par at the call, or at maturity if the call has passed; no loss, no deduction. (The Code uses a constant yield; the difference is under a tenth of a point a year. Say so in the codex.) A purchase under par: if the discount is at least ¼ point for each full year left, gain up to the discount accrued so far, in a straight line, is ordinary (sections 1276, 1278(a)(2)(C)); the rest, and all of it under that line, is capital by holding period. An exchange or a plan is a sale at what is received.
**Margin interest.** In `carryDaily`, for P with a debit balance and `port.muni`: `share = munis / (long stocks + bonds + Treasuries + munis)`; if over 2%, that share of the day's interest is not deducted (`e.tax.ord -= x·(1 − share)`), and goes to `M.ex.dis`. This follows the allocation idea of Rev. Proc. 72-18; interest is all in one account, so tracing has no purchase. Untouched when he holds none.
Net investment income tax, state income tax and AMT are not in the game; the ticket has one line saying so.

**Margin requirement.** Paying and s < 9.5: `.12 + .0065·duration`; s < 13.5: .35; s < 17: .60; worse, or not paying: 1. Times `clamp(sqrt(cr), 1, 1.7)`, times 1.5 over a tenth of an issue, at most 1. To buy: 1.25 times it, at least .25. The broker lends less when credit is bad, which is what stops the flood from being a gift.

**Does the carry trade never lose?** Forty worlds each; twenty-year good bonds, margin at the policy rate plus 1.25% (what a large account pays; a small one pays 2%), interest not deducted, sales forced at the requirement. Yearly result on his own money, after tax:

| | Mean | Middle | 5% worst | Worst | Losing years | Losing over 15% |
|---|---|---|---|---|---|---|
| Present day, no loan | 3.6% | 3.7 | −1.6 | −21 | 9% | 0% |
| Present day, all the broker allows | **−4.0%** | −5.5 | −25 | −56 | 68% | 15% |
| Binge, no loan | 1.1% | 1.5 | −5 | −11 | 41% | 0% |
| Binge, all | **−12.5%** | −11.9 | −36 | −49 | 88% | 39% |
| After the flood, no loan | 5.2% | 3.5 | −9 | −24 | 16% | 3% |
| After the flood, all | **+9.8%** | 6.0 | −26 | −54 | 27% | 10% |
| Buying only in a panic at up to 3×, Present day | 2.2% | 2.2 | −12 | −62 | 32% | 3% |

It loses money where money costs something. After the flood it pays about what shares do in the same years (about 15% a year for the index), with half of it gone in the worst.

## 8. Trouble, and `js/engine/c9.js`

**One equation for who gets what.** `entitle(S, is)`: classes are the issuer's bonds by pledge, PEN (the unfunded pension, `L(1−pf)·rev`) and GUC (half a year's revenue: retiree health, vendors, suits). Strength λ: PEN .90, ULT .75 (1.0 with a statutory lien or `sl`), LT .42, COP .40 (.60 where the building is essential: a jail, a town hall; .30 for the stadium), POB .25, GUC .15. What the town can pay on old promises: `PV = .115·rev·clamp(act,.7,1.1)·A(6%, 30)`. `θ = clamp(PV / Σλ·claim, .35, 1.3)`, and the estimate for class k is `clamp(λθ, .03, 1)`. STX is paid from its own stream first: `.86·clamp(act, .6, 1.1)`. A revenue class gets `net revenue·.93·A(6.2%, 30)/claim`, at most 1, whatever the town's trouble (sections 902(2), 928), and has no recourse for the rest (927).
At the start: Vauquelin ULT 63, LT 35, COP 33, POB 21, pensions 75, others 13; Harmony Forge 60, 34, 32, 20, 72, 12. Those are the neighbourhood of the real cases, and pensions come out ahead of bonds of the same rank for the reason they do in life: a judge lets them, up to a point.

**Stage one, the offer** (status 3, day 0). The town stops paying LT, POB, COP and GUC; ULT, REV and STX go on. It offers every class new bonds worth `1.05·est`, 25 days to answer, on condition that 90% of each class comes in. State law cannot bind the rest (section 903(1); the documents want each holder's consent to touch money terms). Other holders come in at `clamp(.80 + 2(offer/est − 1) + .06 z, .3, .99)`, drawn at the close. So a holder of over a tenth can stop it alone, and so can six dentists.
If it carries, new bonds are issued, holdouts keep the old ones, which are paid while the town is well and stand behind the new. If not: *yes* files; *ask* files if the governor agrees (65%, drawn and announced at once); *no* and refused go to stage S; the commonwealth gets its Act.

**Stage two, eligibility.** Petition: stay under 362 and 922(a), which also protects officers and inhabitants; ULT stops too, though with a statutory lien its interest goes on accruing; **special revenues**: with chance .8 the town goes on paying the net revenues over, as 922(d) allows, and with chance .2 it stops, as *Assured Guaranty v. Puerto Rico Highways*, 919 F.3d 121 (1st Cir. 2019), says it may, since 922(d) permits and does not command. Drawn and announced on day one. Hearing 85 to 130 days on. The debtor must show, section 109(c):

| | Chance it does |
|---|---|
| (2) specifically authorised by state law | .97, .93 where a governor signed |
| (3) insolvent, 101(32)(C): not paying, or unable to pay as debts fall due | `clamp(.98 − .5·yrs, .3, .98)`: a town with eighteen months of cash is early |
| (4) desires to effect a plan | .99 |
| (5) agreed with a majority of each impaired class, or negotiated in good faith and failed, or could not practicably, or feared a preference | .92 after an exchange offer, .75 without one |

and the petition must be in good faith (921(c)). `c9.object {case, ground}` takes .12 off one of (2), (3), (5) for a holder of 10% of any class. Counsel shows the chance and **what winning is worth**: a dismissal does not pay anybody. It sends the case to stage S, usually better for ULT and secured classes (×1.10), worse for LT, COP, POB (×.90), and a year longer.
There is no involuntary petition (303 is not in 901(a)), no trustee, no examiner, no conversion, no liquidation, and no creditor's plan. The court may not touch the town's property, revenues or government without its consent (904). Letters that would come from a chapter 11 trustee do not come.

**Stage three, the plan.** 65 to 100 days later only the debtor files one (941): offers `.92·est` to bonds and GUC and `est` to pensions; then 40 days of bargaining. For each class with no holder over a third of the votes that will be cast, a drawn .5 chance of settling at 6% more.
**`c9.offer {case, cls, x}`**, for a holder of 10% of the class, three tries. The town's limit is `Rmax = off + (min(1, 1.35·est) − off)·(.2 + .5(1 − pc))` if he blocks and `off + .05·est` if he does not, where `pc` is the chance of cramdown below (an authority with no pension class: .9). Odds shown and used: `1/(1 + e^((x − Rmax)/.02))`. Agreement binds him to vote for the plan and buyers from him to do so too. Everybody in the class gets it, the free riders included.

**Stage four, the vote** (20 days). Section 1126(c): two thirds in amount and more than half in number of those voting. Dispersed holders turn out at .5; a fund votes yes with logit `12·(off/est − .97)`, a trust by its temper, the insurer votes insured bonds instead of their holders (it is the holder of record for consents while it pays, and is subrogated to what it paid: section 509 and the policy). Bonds that went into the earlier exchange count as acceptances (946). So 20% of a class is often a third of the ballots, and the page counts it that way.

**Stage five, the hearing** (25 days), section 943(b) with what 901(a) brings in:

| Test | In the engine |
|---|---|
| 943(b)(1), 1129(a)(2), (3), (6) | The plan follows the chapter, in good faith, with rate approvals. Always met; listed |
| 1129(a)(8), or (b)(1) without it | Classes that said no: next rows |
| 1129(a)(10) | One impaired class said yes. Otherwise it fails |
| 1129(b)(1) unfair discrimination | For a dissenting bond class: passes with `pc = clamp(1.05 − 1.5·max(0, PEN − off − .10), .15, .9)`. *Detroit*, 524 B.R. 147 (Bankr. E.D. Mich. 2014), got to the end by settling with them first |
| 1129(b)(2)(A) | A dissenting secured class (REV, STX, statutory lien) must get the value of its lien; over 3 points less fails |
| 1129(b)(2)(B) | No equity to give up. Fair and equitable means what the town can reasonably be made to pay (*Fano*, 114 F.2d 563 (9th Cir. 1940)): fails if `Σoff·claim < .85·PV` |
| 943(b)(3) | Everybody's fees disclosed and reasonable. Always met; the sum is printed |
| 943(b)(4), (6) | Not prohibited by law; votes and approvals obtained. A tax rise needing an election passes with .6, drawn when needed |
| 943(b)(5) | 507(a)(2) claims in cash |
| 943(b)(7) best interests and feasible | Better than dismissal and a race to the levy, which is *not* chapter 7. `off ≥ .9 ×` the stage S figure for all classes together; reserves after the plan over 4% of revenue |
| Not here | 1129(a)(7), (a)(11), 1113, 1114, 1121, 327 to 331 are not in 901(a). Labour contracts go under *Bildisco*, 465 U.S. 513; a pension is a contract claim that can be cut (*Detroit*, 504 B.R. 97 (Bankr. E.D. Mich. 2013); *Stockton*, 526 B.R. 35 (Bankr. E.D. Cal. 2015)) |

If it fails, an amended plan in 50 days gives dissenters half the way to `Rmax`; a second failure is, with chance .3, dismissal (930) and otherwise a third plan at `Rmax`. No case passes 700 days.
**Effect** (944): a fifth in cash and the rest in new 25-year limited-tax bonds priced by the same function, so that their value is the plan's; reserves 6% of revenue, `fx` cut to the new payments, `adj` 0, status 5. Final value of what a class gets differs from the plan only by where the new bond then trades. The calendar above adds up to 300 to 560 days, more with an amended plan.

**Stage S, without a court.** Vandalia, a refused governor, a dismissal. ULT holders sue for a levy (mandamus), the state intercepts aid, the rest wait. 260 to 520 days, then a settlement at `est` times (ULT 1.10, REV 1.0, others .90), drawn within 10%.

**`muni.direct {is, how}`: something to do before court.** A holder of 25% of an authority's bonds may direct the trustee (with an indemnity: $0.3m + 0.1% of the class). *how:'rates'*, when `dn < 1.20`: a consultant, then an order; .55 that the board raises rates by half its remaining room, 60 days on. Once in three years. *how:'levy'* for ULT not being paid: .5 that arrears are paid, .5 that it brings on the petition, which stays the suit (922(a)).

**Bank and bond traps the page says out loud.** A COP is a lease that ends when a council forgets to vote; it is not a lease a court can assume or cap for that reason (929). Payments on bonds before the petition are safe from preference suits (926(b)). An avoidance action the town will not bring can be brought by a trustee appointed for that alone (926(a)). A creditor whose own company shut the works within a year before the petition faces 510(c): .35 that his claim is paid half.

## 9. Company and town

**Which laws.** Municipal bonds are exempt from registration, not from fraud: section 10(b) and Rule 10b-5 cover "any security"; the MSRB's rules bind dealers, who must charge a fair price (Rule G-30), and not him. Whether trading on *his own* plan to close a plant is fraud can be argued: he owes the bondholders no duty; but the plan belongs to the company, and using it behind the company's back is misappropriation (*O'Hagan*, 521 U.S. 642 (1997)), as is trading after promising the town to keep its talks quiet (Rule 10b5-2). The codex says it can be argued. The game has the holders sue and the staff read tapes.

`js/engine/town.js`. For company c and place t: the local bill `= .35·w·t.rev` for a listed employer (`w` from the atlas or M), else `w = clamp(.008·rev/(.35·t.rev), .005, .25)` for its largest division. All `as` a controlled company, not in chapter 11.

| Action | Preview | Does | Refuses | Message |
|---|---|---|---|---|
| `town.ask {co, to, how:'stay'\|'come'}` | bill, abatement (half, ten years), the investment (5× the yearly abatement), NPV at the company's cost of debt, odds, what the town's balance and bonds do, clawback | Locks his trading in t's bonds for 10 days; council votes: odds `clamp(.45 + 1.2w − .1·(abatements running) + (s ≥ 12 ? .1 : 0), .2, .85)`. If yes: `cash(capex)` and `ppe`, a Stream, +6% jobs (or the works move, the old place loses them after 43 days, and 1.5 bills of moving cost) | "Harmony Forge gave you terms in 2027. Ask again when they run out." One per company in ten years; cash; not while its sale is being shopped | "Cumberlow County votes five to two: half its bill off for ten years, $3.7m a year, against $18.3m of investment. The two were the ones who had read it." |
| `town.close {co}` | cost (6× the bill, half severance), bill saved for ten years, the town's revenue lost, its bonds after, his exposure and the claim if he traded | WARN notice (29 U.S.C. 2101: 60 calendar days, 43 trading), news at once, price at once, cost charged, Stream `left`, 75% of the works' contribution gone | none listed; under notice; within a year of an abatement without repaying it | "Notice has gone to 1,970 people and one mayor." |
| `town.bond {co, amt, T}` | rate against the company's own, saving a year | A conduit bond: `issueDebt` at `aaa(T) + 12 bp +` the company's own spread, `D.ex = 1, D.bd = 1`, held by F15 and F13; it reimburses capital spending already made | trades CHEM PACK PIPE MINE UTIL AIRL AGRI MACH AUTO only (docks, waste, sewage and the like, section 142(a)); at most half a year's capital spending; a state's volume cap of $250m a year (146); as `quoteDebt` refuses | "The Franklin Development Authority lends its name and none of its money." |

The conduit is the **company's** debt in `S.debts`, so ch11.js, the waterfall and every screen carry it already. It does not trade ("bought directly by its two holders"), and the page says why he could not have held it tax-free anyway: section 147(a), a substantial user or a related person is taxed. Saving on $24m at 1.2 points: $0.3m a year. It is a pleasantry, and the first thing to cut.

Streams are paid at the quarter: `cash(S, co, amt/4, 'ops')`, `qx.one += amt/4`, `t.res` down by the same. Jobs (`a`) under 90% of the promise: it ends and the last three years come back. The purchaser of the company takes the bargain with it. The share price hears of a stream only as it arrives (under 1% of value; conservative, and noted).
**Existing decisions count without new buttons**: cost programmes (through overheads), sales, spin-offs, liquidation, chapter 11 and takeovers all move `a` through `works()`.
**Size of it**, measured: 18% employer closing, Harmony Forge LT 90 to 36; 35% at Greasewood, 102 to 76 (all three as if the whole works went at once); the airline with 45% of an airport, 102 to 36; 12% of a rich city, 103.4 to 102.8. A 10% cut in jobs costs 0 to 3 points; 6% more jobs adds 0 to 2. Harm is quick and help is slow, so there is nothing to be made by helping.

**`after(S, is, dv)`**, called by `town.*` and by the daily pass when a company under P's control caused a move of over a point: for each trade of his in M.tr within 65 days on the side that gained, gain g. If Σg > .02: `addHeat` with the points formula of `reviewTrades` at severity .7, a line in `susp` (name = the issuer, `co` null; check court.js reads it), and `fileSuit({kind:'claim', plf:'ST', who:'Holders who bought', dft:'P', amt:3g, merit:.55, title})`. Expected cost 1.1g, fees and heat besides.

## 10. New issues

A deal every two weeks on average, more in January and June: refundings of what matures or can be called with 30 basis points to gain (current refundings only, within 90 days of the call; since 2018 exempt bonds may not refund in advance, section 149(d). Before 2018 on the game's calendar an issuer may do it once, and the old bond becomes `esc`, a present to whoever holds it). Net new money only to s < 11.
Talk for three days, order period one day. `muni.order {deal, amt}` is binding; margin is reserved. At the close: demand drawn, coupon to the nearest eighth, yield `aaa + spr + concession`, concession .0003 to .0006 falling with demand; allotment `min(ask, 10% of the deal, ask/oversubscription)`. An authority with `dn < 1.25` meets its **additional bonds test** and the deal is withdrawn, with news that says so.
Flipping: the concession is worth at most .4 point on a ten-year; the sale costs .25 and the half point taken back. It loses.

## 11. Who else is there

- **Funds**, in the registry only: F13 Steadfold High Income holds 11% of everything over s 6 and sells a tenth of it in each week with `fl < −3`; F15 Great Fenland Life 14% of long good bonds, never sells, takes the plan if it gets 90% of est; F06 Gallowmere, F07 Ostrakon and F10 Cold Larder buy 5 to 20% of a class under 55 in the month after a petition, and hold out for 1.1·est. The public file says what each holds.
- **Two rivals**, through purses of their own: Ambrose Kettlewell's family trust ($300m, distressed: buys 15 to 34% of one class per case, refuses the first plan, settles at 1.08·est) and Wilhelmina Prokopchuk's ($500m, good bonds when the ten-year ratio is over 90%, sells under 70%). `M.trust`, not `ents`: money taken from the raiders' own accounts would change what they bid for, and so every world. The league table does not count them and says so. If a trust holds more of a class than he does, a card says who to thank.
- **He can move the raiders' world only through things he really does**, as today.

## 12. Changes by file

| File, function | Change |
|---|---|
| `engine/index.js` | import and register `muni` last, after career. `c9.js` and `town.js` export into it; actions merged there |
| `engine/muni.js` (new, ~420 lines) | `ensure(S)`, `own(S, f)`, `score`, `price`, `aaa`, `entitle`, `view(V)`, `previewMuni`, `tradeMuni`, daily, weekly, quarterly, yearly; actions `muni.trade`, `muni.order`, `muni.cancel`, `muni.direct`, `muni.tender` |
| `engine/c9.js` (~280), `engine/town.js` (~170), `data/munis.js` (~260) | sections 8, 9, 3 |
| `engine/ledger.js` | four functions, `income` kind `'ex'`, `audit` |
| `engine/hooks.js` | `H.sellMuni(S, id, q)`, `H.muniReq(S, b)`: market.js may not import muni.js |
| `engine/market.js` `account` | `muni` = Σ q·px added to `equity`, its requirement to `req`, returned as a field. `for (const k in P.muni)` on undefined is free |
| `buyingPower` | `asset.pl` branch: `r = max(.25, 1.25·req)` |
| `liquidate` | munis after bonds, worst price last, with the sentence |
| `carryDaily` | the 265 share, P only, only when he holds some |
| `settleTax` | none; `M.ex` rolls over in `muni.yearly` |
| `valuation.js` `portMV`, `company.js`, `manage.js`, `corp.js`, `ch11.js`, `group.js` | none, because companies do not hold them. `mg.liquidate` and the rest end in `works()` |
| `trade.js` `previewDebt` | refuses `D.bd` |
| `analytics/forecast.js` `viewAt`, `shockView` | `V.muni = view(V)` beside `markGovs`: `score` and `price` on the shocked macro; `rho` shifts by .0006 per .1 of log credit |
| `portIncome` | exempt interest, in a field of its own so that the projected tax leaves it out |
| `simBook` | a loop over `P.muni`: `price` at path macro and `s` moved by `−38·1.25·b·Δgap` (authorities `−13.5·lev·…`); for s ≥ 8 each path draws a stop date from its own hash with cumulative chance `1 − exp(−1.1·LAM·(1 − e^(−t/1.5)))`, then the estimate; margin interest unchanged. `fixed` margin already includes them |
| `analytics/risk.js` `marks`, `durOf`, `liquidity`, `exposures` (`cls.muni = 'Municipal bonds'`, `fi`, `cs01`, `byRating`), `marginBreak` | one line each; `marginBreak` works through `account(view)` |
| `analytics/reports.js` `positions` (kind Municipal), `portfolio` (window from `b.w`), `taxReport` (rows *Exempt interest*, *Margin interest not deducted*, discount that will be ordinary in `Unrealised`), `REPORTS`: `bond` accepts a municipal id; two new, `munis` (the market) and `muniissuer` (an issuer, with its flow of funds and who gets what) | |
| `engine/career.js` `facts`, `GOALS`, `ACHIEVEMENTS`, `advice` | section 13. The *craft* score keeps the old counts as its denominator, so nobody's grade falls because the game grew |
| `engine/ai.js`, `events.js`, `deals.js`, `derivs.js`, `macro.js`, `sim.js`, `state.js` | none |
| UI: `screens/index.js` NAV Markets, `desk.js` `holdings` and the denominator `tot`, `credit.js` *mine* tab and a door from Treasuries, `lab.js` `fpBook`, `holds`, the book chooser, `reports.js` `holdsAny` and the chooser, `over.js` best and worst, `news.js` and `parts.js wire` (merge `M.news`), `inbox.js` previews for the new acts, `rivals.js` funds and trusts, `company.js` overview line "Works: …", `empire.js` card "The town", `app.js` `nameOfPage` and search, `links.js` `names`, `subject`, `ways`, `NEXT` | names of issuers and insurers become links |

**Actions, the rest.** Every one has a pure `preview`. `muni.trade {b, face}`: avg, half, size, `z`, yield to worst, taxable equivalent (`y/.63`; for a taxable bond, what is left after tax), premium lost a year or ordinary part of the discount, margin, loss for +1 point, share of class before and after with *more than a third of the ballots*, `lock`. Refuses: a company ("The board's policy for idle cash is bills. At a 25% rate an exempt bond pays it less than a Treasury does, and it is not being stubborn"), a short sale, more than is offered, a town he is in confidential talks with, buying power. Says: "Bought $20.0m of Westsylvania 4.75% of 2046 at 112.62, to yield 2.77% to the call in 2033, worth 4.39% to somebody taxed as you are."
`muni.tender {case, yes}`: what each choice is worth, others' likely answer. `c9.vote {case, cls, yes}`. `c9.object`, `c9.offer` as above; costs $0.4m and $0.15m a try, paid as `fee`.

## 13. Words

**News** (key: when; two templates at least each, own array, `imp` in brackets): `m_downgrade`, `m_upgrade` (0-1), `m_accounts` (1: the audited figures, late), `m_deficit` (1), `m_oversight` (2), `m_stateloan` (1), `m_miss` (3), `m_offer`, `m_offer_fail`, `m_offer_done` (2), `m_file` (3; facts: auth, kind), `m_refused` (2: the governor says no), `m_act` (3), `m_eligible`, `m_dismissed` (2), `m_plan` (2), `m_settle` (1; class, cents), `m_confirm`, `m_denied` (3), `m_out` (2), `m_abate` (1), `m_close` (2; jobs, share), `m_move` (1), `m_call` (0), `m_deal`, `m_deal_pulled` (0-1), `m_panic` (2: funds sell), `m_ratio` (1), `m_insurer` (2), `m_insurer_dead` (3), `m_election` (1).
Tone: "Governor finds plan to pay everybody 'ambitious'". "Harmony Forge misses a payment and holds the parade". "Vauquelin eligible, judge finds, to be this poor".

**Letters**, only to a holder or to whoever runs the employer: the exchange offer (choices, deadline, default no); the petition and what it does to his class; the eligibility hearing (object or not); the plan with a ballot; the town's answer to an offer; the call notice (interest stops); an insurer's payment instead of the town's; the trustee asks for directions at 25%; the mayor, when a works he runs is a tenth of the town and cuts are under way; the clawback bill; the margin interest not deducted, once, the first January.

**Missions**, after the present fifteen: *Something the Treasury cannot have* (hold an exempt bond that pays more after tax than the Treasury of the same length); *Read the pledge* (open the line-of-payment view of an issuer under BBB); *Be the reason the vote failed* (hold a third of the ballots of a class in a case).
**Distinctions:** Coupon Clipper (earn $5m of exempt interest), Friend of the Library (vote for a plan that paid you less than you asked), Company Town (run an employer of a fifth of a place), Pillar of the Community (five years of an abatement kept), The Last Employer (close one; secret).

**Codex** (category "Municipal debt", new; the point of each): municipal bond, tax exemption (section 103), taxable-equivalent yield, municipal ratio, general obligation, limited tax, revenue bond, special revenues (902(2), 922(d), 928; the First Circuit), flow of funds, rate covenant, additional bonds test, debt service reserve, certificate of participation (929), pension obligation bond, private activity and conduit bond (141 to 147), pre-refunded bond (149(d)), bond insurance, the de minimis rule (1278), bond premium (171), interest to carry exempts (265), odd lot, evaluated price, order period, Rule 10b-5 and towns, abatement and note 14 (GASB Statement 77), WARN notice, control board, mandamus, chapter 9, eligibility (109(c)), municipal insolvency, section 904, bankruptcy plan of a municipality (941, 943), best interests in chapter 9, unfair discrimination and pensions, statutory lien, state consent (903), territories, dismissal (930). Rewrite any existing entry that says a plan always meets 1129(a)(7).

## 14. Randomness, old saves, and what cannot be inferred

- **Streams.** `rnd(M)` for everything here: util's `rnd` only needs an object with `rng`. `M.rng = hash(S.seed + '|muni|' + scenario)`. When shared code must be called (`fileSuit`, `inbox`, `issueDebt`), `own(S, f)` lends it M's `rng` and `nid` and takes them back in a `finally`. The id counter matters as much: `legal.js noise` hashes a suit's id, so one extra `uid(S)` changes a judge. M's ids start at 5,000,000; the other half of this work should start elsewhere.
- **Exactness, measured:** a world of 330 days with the scratch model beside it and one without are the same string of JSON, letter for letter. The real module keeps that as long as it writes nothing outside `S.muni` until the player acts. Its news is therefore in `M.news`: `S.news` is capped at 900 and feeds the paper. **Where it is not exact:** once he buys, his cash, tax and margin differ, as they should; once he moves a works, that company's cash differs; letters then sit in `S.inbox`. Nothing else.
- **Old saves.** The first daily pass, or `G.offer` before the first paint, calls `ensure(S)`: opens M from the day's macro and the companies as they then are (`r0` = today's revenue, employers already dead are `gone`), prices, no history except the ten-year ratio rebuilt from `S.hist`. No letter; a card on the desk, once. `S.v` stays 1. An old engine would ignore `S.muni` unless he owns some, and the version check in `sw.js` never mixes files.
- **Hidden:** nothing but the state of `M.rng`. Surprises, votes, council meetings, hearings and draws of `pc` happen on the day and are published in the same breath. Odds shown are the odds used. Employers are read through revenue, overheads and status only. `leak-world.mjs twist` also flips `M.rng`, and the round reads the new pages.
- **Speed**, measured: 0.1 to 0.2 ms a day on an 8.4 ms day, the worst day 3 ms. Budget for the finished module 0.5 ms.

## 15. Doors, and how each is shut

| Door | Shut by |
|---|---|
| Yesterday's news | the price is a function of today's macro and today's employers; a closing reprices in the same call. Week-to-week correlation of the index .09 on a weekly 0.6%: worth .05%, and a round trip in a long bond costs .7% |
| Ratings lag | nothing is priced or margined off them |
| Slicing | one tally per bond, for price and for what is on offer |
| Moving his own mark | he cannot; marks do not hear him |
| Harm a town, then buy | shorts and swaps do not exist; costs of closing are six years of bill; buying at 40 what he put there meets 510(c) and is 30 to 90 million of bonds against his own company |
| Sell, then harm; buy, then help | three times the gain, heat, and the lock; help adds under 2 points |
| Abatement as a machine | one in ten years a company, investment of five years' abatement, clawback, .7% of a small company's value and nothing of a large one's |
| Tax: losses on premium | basis runs off. Discount turned into capital gain: ordinary over the line |
| Tax: deduct the loan, exempt the bond | 265 share; the conduit he cannot hold (147(a)) |
| Financing | negative carry wherever money costs 3% or more; the broker asks for more when credit is bad; table in section 7 |
| Odd lots, flat fees | a rate, not a fee; counsel's cost is fixed but the prize is a share of a class of known size |
| New issues | section 10 |
| Eligibility objection as a free option | it costs, .12 is all it moves, and winning hurts most classes |
| Blocking every case | 2.9 cases in ten years; a third of the class costs $3m to $17m in half of them; the median helps everybody in the class |
| Holding out of the exchange | it fails if more than a tenth do, and then he is in court with the rest |
| Insider news from fund or trust | nothing is planned in advance, so nothing can be read |
| Limits per ticket and not per group | only he can hold them |

Scripted players in the scratch model, Partner, eight years, after tax: buying only cases, the rest in bills: 1.6 to 5.6% a year, middle 3.2, a tenth invested. Buying everything near default: −5 to +10, middle 2.1, falling 24%. Neither comes near the index alone; court paper adds something like a point a year to a book that is otherwise in shares. That is less than the two to eight wanted, and I would leave it: this is a market for a rich man's idle cash and a lawyer's idle hours. If more is wanted, raise the .2 and .5 in `Rmax`, section 8 stage three, not the odds of default.

**Tests that prove it** (`test/muni.test.mjs`, `test/c9.test.mjs`, `test/town.test.mjs`):
1. Two worlds, 400 days, with the module and with it unregistered: equal after deleting `S.muni`. The same through `startGame`. All 508 old tests unchanged.
2. An old save (keep one from the present release as a fixture): loads, `audit` empty, every price, cash and net worth the same before and after `ensure`, plays 260 days.
3. audit after 2,000 random municipal actions over three years in each scenario.
4. Every preview pure and equal to what the action does, to 1e-9.
5. Calibration: bands of section 6 over 12 worlds on the scratch macro loop; stops 1.5 to 5 per ten years; opening yields within 10 bp of the table.
6. Slices: forty against one, buying, selling and there and back; no profit in a world without dice.
7. Tax: premium held to the call gives no loss; ¼-point line on either side; 265 share at 1.9%, 2.1% and 100%; a company refused.
8. Carry: levered good bonds lose in over 40% of Present-day years and the worst is under −20%.
9. The estimate adds up: Σ est·claim = PV within the clamps; revenue class independent of PEN; pledge order holds.
10. Case walk: each stage reachable; 303, 1121, 1112 have no action; Vandalia never files; states never stop; a class with one voter; 1126(c) counted with turnout; 943 rows each made to fail; odds against outcomes within 5 points over 400 cases.
11. Town: closing reprices in the same call; trade before, then close: expected claim over gain; lock; clawback; each way a works can change hands ends in the right place.
12. Leak round with the new pages and `M.rng` flipped. Links test, shell test, sheets test extended.
13. Speed under .6 ms a day; size under 200 KB after ten years.
14. Lab: median of `simBook` for a held good bond within 1 point of the engine over a year; risk report's dv01 against a re-price.

## 16. Screens, on a phone

All new: `js/ui/screens/munis.js`, one file, four views by param; tables become cards with `m:` marks; buttons wrap; every page ends in `related()`.
- **Municipals.** Board panel: ten-year exempt yield, worth taxed, Treasury left after tax, ratio with a one-year line. `tabs`: Good, High yield, In trouble, New issues, Yours. A card: issuer and pledge; big, price or yield; sub, worth taxed, rating, years, call. Filter chips by state and pledge. Badge = letters waiting on cases plus deals closing with his order.
- **Issuer.** Head: name, rating, blurb, status chip. First screenful: *Money in, money out* (two bars and the balance), *Lasts* (yrs in words: "about fourteen months at this rate"), and its bonds as cards with Trade. Then tabs: **Line** (who is paid from what: a picture of the flow of funds for an authority; for a town `capStack` of classes with the estimate in cents), **Employers** (share, trend, owner as a link, abatements), **Accounts** (table, charts of score and reserves, the terms of each pledge in two sentences), **News**.
- **Ticket** (sheet): slider and presets ($1m, $5m, a tenth of the issue, a third of the class); figures in this order: price and cost; yield to worst and worth taxed; if long rates rise a point; tax line; margin and share of the loan's interest he may not deduct; share of the ballots. Warnings above the button.
- **Case.** Head: stage in five steps, next date. First screenful: his class: claim, offer, estimate, price, his share of the ballots, and the one thing he can do now. Then: classes, tests of 943(b) as a checklist with chances, docket. Sheets for objecting, offering, voting, each with both outcomes in dollars. Also listed on Court, under a chip *Towns*.
- **The town** (card on Run it, sheet with three choices as `seg`): what it pays, what it would get, what the town loses, what happens to his own holdings of its bonds. `confirmBox` for closing.
- **Desk, tax report, Lab, risk**: rows and lines only.

## 17. Building it

1. **The market.** data, `ensure`, finances, prices, flows, calls and maturities, ledger, audit, trade, tax, margin, account; screen, issuer, ticket; desk, reports positions and tax, risk and Lab lines; news; old saves; tests 1 to 9, 12 to 14. An issuer that runs out uses stage S alone. Playable and complete by itself.
2. **Trouble.** offer, chapter 9, the Act, trustee's directions, insurers failing, funds and trusts, letters, case page, inbox previews, codex on the law; test 10.
3. **Companies.** `works()` is in step 1 as a reader; now `town.ask`, `town.close`, `after`, streams, the card, missions, distinctions; test 11.
4. **Trimmings.** calendar and order period, conduit bonds, two reports, the paper's column. Any of them may be dropped without a hole.

## 18. Left out, on purpose

Tender option bonds: the residual earns the curve at four or five times leverage with a floating rate that is itself exempt, so section 265 does not stop it, and everything it teaches is on the margin line of the ticket. Default swaps and an index of them. Short sales. Companies as holders. State income tax and home-state premiums. AMT beyond a line of text. Sinking funds, variable-rate demand bonds, notes against taxes. Individual collective bargaining. Official committees as a seat to take: the United States trustee appoints one (1102, through 901) and the page names its members, but since nothing is hidden a seat would only stop him trading. Elections and mayors as characters. A stadium for a team he owns: one stadium, already regretted, is enough. Bank-qualified bonds. Direct loans by the state beyond one line.

**To check against the source before the codex goes out.** I could not open the statutes from here, only search results. Confirmed that way: 901(a) takes in 1102, 1103, 1111(b), 1126, 1129(b)(2)(A) and (B); 171(a) and basis; 1278(a)(2)(C); 149(d) from 2018 and 90 days; *Assured*'s holding and citation. From memory and to be read once: the whole list in 901(a), the reporter pages for *Detroit*, *Stockton*, *Fano* and *Franklin*, 147(a), Rev. Proc. 72-18's two per cent (its denominator) and its formula for an individual, GASB 77's number, 10b5-2, and the California section. The names of towns and insurers were checked against the game's data, not against the world: search each before release. Several state names are also the names of real counties and cities, so always print "State of".
