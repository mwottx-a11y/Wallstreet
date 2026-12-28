# Municipal debt: the model

A specification to build from. Units are the game's: $ millions, trading days (21 a month, 260 a year), fractions. "Measured" means on the scratch model in `tools/munical/`, which runs on the
game's own macro engine with stand-in employers. It is an instrument, not the module, and is deleted when the tests in section 18 hold the same bands.

## 1. What it is

Real states and cities, invented finances. Forty-four issuers (eight states, a territory, its water system, and thirty-four cities, counties, schools and authorities) owe $73bn in 102 bonds. Interest
is exempt from the player's 37% tax, so the bonds yield less than Treasuries and leave him more. They trade through dealers who charge for it. Their credit follows the game's one economy and the
companies whose works are in the town. When one runs out of money there is an exchange offer and then, if its state's law allows, chapter 9, where a holder of a third of a class has work to do.
Two issuers are already in trouble on the first day, and three more are short of money.

| Decision | Why |
|---|---|
| Places are real; figures, ratings and events are the game's | **"Real places, invented finances."** is printed under the title of the market page, every issuer, every ticket, every case and every report. Case pages add "This case is the game's invention." |
| The law is a record per state, never a dice roll | Whether a Texas city may file is a statute, not a chance. Dice are kept for questions of fact |
| **The law is today's law in every year you can play** | The game already lets a 2019 doctrine loose in 1987. Said once in the codex and on the first case page. PROMESA exists in all four starts; no bond is refunded in advance with an exempt one |
| Nothing hidden is stored | A surprise is drawn on the day it is published. Everything the price uses is on the page |
| Only the player holds these bonds | At 25% a ten-year Treasury at 4.28% leaves a company 3.21% and an exempt bond pays 2.91%; a bank is refused the interest on the money it holds them with (section 265(b)). The refusal says so |
| Screen prices are *evaluated*; his trades never move them | He cannot lift a mark he is margined or paid on. What he pays moves away from the mark instead |
| No short sales, default swaps or tender option bonds | Shorts and swaps would pay him for harming a town. A tender option bond earns the curve at four times leverage on a floating rate that is itself exempt |
| No state tax | The player has no state of residence, and inventing one adds a setting for a few tenths of a point. The ticket says "No state income tax in this game"; the codex explains in-state exemption and why Puerto Rico's bonds are exempt in every state (48 U.S.C. 745) |
| Chapter 9 has its own file, `js/engine/c9.js`, and calls nothing in `ch11.js` | Chapter 11 there is built on enterprise value, a waterfall and new shares. A town has none of the three |

## 2. The player's way through it

1. **Markets, then Munis**, third in the row after Credit. First screen, headed "Municipal bonds": "What does it pay me after tax?" and, under it, *In trouble* first whenever it is not empty: "Springfield, Ohio is in chapter 9. $28m buys a third of a class, and the plan then needs your vote."
2. **An issuer.** Rating, one line of character, who employs the town, whether money comes in faster than it goes out, how long the reserves last, who stands where in line, its bonds, and its state's law.
3. **A ticket.** Price and cost, yield to worst, what that is worth taxed, a point on long rates, tax on premium or discount, margin, share of the ballots.
4. **Owning it.** Interest arrives by the day and is not in the tax accrued. Desk, Lab, risk and tax reports count it.
5. **Trouble.** Letters, only because he holds the bonds: an offer to accept, refuse or improve; a petition; a seat on the committee; a plan to bargain over, vote on and argue about.
6. **Exit.** A dealer, a call at par, maturity, or whatever the plan pays.
7. **From the other side.** *Run it*, for a company he controls, has a card "The town".

### Example one: a good bond
Present day. State of Georgia 4.50% due in 19½ years, callable at par in 8.7. Screen 111.29, priced to the call. $20m face costs 111.68, $22.3m. Interest is $0.90m a year, exempt. The $2.3m of premium runs off his basis at $0.27m a
year and is **not deductible** (section 171(a)(2)), so there is no loss to claim when it is repaid at par. Yield to worst 3.02%, worth 4.79% to somebody taxed as he is; the Treasury of 8.7 years pays 4.25% and leaves him 2.68%. A point more on
long rates tomorrow: 100.1, down 10%. A point less: 116.4, up 4.6%, because the call takes the rest.

*On margin.* $60m of his own and $120m borrowed at 5.0%: interest received $7.3m, paid $6.0m and none of it deductible, premium lost $2.2m. If nothing moves he is down about 1.5%. Rates up a point: down about 31%. Down a point: up about 12%.

### Example two: the poultry works in Harlan County
He controls Harlan County Poultry, 22% of the county's tax base in the game. The county's bonds are at 96.5 and 98.7.
- *He closes the works.* It is a year of the cost programme taken in one afternoon at 1.25 times its price: $3.6m of cost, $3.6m a year saved while it lasts, the same harm to quality. Notice of 60 calendar days to 1,970 people. The bonds go to **80 and 74** the same afternoon. If he sold $5m of them the week before, the loss he
  avoided is about $1m; holders sue for three times that, the staff opens a file, and the ticket had told him so.
- *He asks for an abatement instead.* Half the property tax on the next year's capital spending, for ten years: $21m of spending, $0.2m a year, worth $1.2m after tax. The county gives up 0.16% of its revenue and gets a promise about jobs. The spending would have happened anyway, and note 14 to the accounts does not say so.

### Example three: a third of a class
Springfield, Ohio opens in court: $230m of limited-tax bonds and $65m of certificates, $342m short on pensions. The limited-tax bonds are at 32.6 against counsel's estimate of 40.6. He buys $80m, 35% of the class, in two weeks at 33.7: $27m. On day 62 the city's forecast comes in low, the estimate falls to 35.8, and the
plan offers 33.0 with pensions at 77. Counsel puts the chance of confirming it over his objection at 54%. He asks for 41.8, even odds; the city signs, and the whole class gets it. The plan takes effect on day 162. He sells the new bonds for $33.1m; tax at 37% on a gain held under a year is $2.2m, counsel and dealers $0.75m.
*(Played before the prices of section 6 were mended. The same bonds would now cost him about 36.)* **Net $3m, 11% in eight months.** Had the city refused and the judge refused the plan, the case would have been dismissed (section 930(b)) and the class would have waited another year for about 32.

## 3. Places, law and atlas

`js/data/munis.js` is pure data: `LAW`, `ISSUERS`, `BONDS`, `INSURERS`, `HEADLINES`, `LETTERS`.

**Rules for words about a place.** Real places only. An enterprise takes a plain descriptive name. No quotation from, and no act, motive or competence of, a governor, mayor, council, judge, board member or any holder of a real office: "the city", "the state", "the oversight board", "the court". Votes are printed as odds and outcome. Jokes are about
weather, distance, traffic, budgets everywhere, and the game's own companies. No sentence says that an invented figure is the real one; real events appear only in the codex, as history. A data test fails on `governor|mayor|council|alderman|senator|commissioner` in any template that takes a place, except in `LAW[..].ask` and codex entries.

### The law by state
`auth`: *yes*, the statute authorises it; *evaluate*, after neutral evaluation or a declared emergency; *ask*, somebody named must agree; *none*, no statute, so no eligibility under section 109(c)(2); *never*, a statute forbids it. **Sure** A: the text or a quotation of it was found in December 2026. B: only surveys, which agree; the page then says no more than that nothing was found.
The table was checked against texts and quotations on 26 December 2026, and what follows is as corrected; `LAW` in `js/data/munis.js` has the words as printed. The largest correction: **Kentucky gives local bonds a statutory lien** (KRS 66.400), limited-tax ones included, so Harlan County's bonds come off the top in `estimate`, as California's and Rhode Island's do.

| | auth | Statute and who is asked | Lien, pensions, oversight | Sure |
|---|---|---|---|---|
| AL | yes | Ala. Code 11-81-3. That it is not limited to towns with refunding bonds: *City of Prichard v. Balzer*, 95 So. 3d 1 (Ala. 2012); *In re Jefferson County*, 469 B.R. 92 (Bankr. N.D. Ala. 2012) | - | A |
| CA | evaluate | Gov. Code 53760, 53760.3: neutral evaluation of up to 60 days, or a declared fiscal emergency (53760.5) | **Statutory lien** on taxes levied for local general obligation bonds, Gov. Code 53515 | A |
| CO | none | Special districts, C.R.S. 32-1-1403, and irrigation and drainage districts, 37-32-102. No statute found for a city | - | A |
| CT | ask | Conn. Gen. Stat. 7-566: the Governor's prior written consent. *In re City of Bridgeport*, 129 B.R. 332 (Bankr. D. Conn. 1991), dismissed: not insolvent | - | A |
| GA | never | O.C.G.A. 36-80-5 | - | A |
| IL | none | The Illinois Power Agency, 20 ILCS 3855/1-20(b)(15), and for a unit of under 25,000 people a commission may recommend a petition, 50 ILCS 320/9 (read in quotation in December 2026, and nothing was found for a larger city). *In re Slocum Lake Drainage Dist.*, 336 B.R. 387 (Bankr. N.D. Ill. 2006) | Pensions may not be diminished, Const. art. XIII, s. 5. Home rule, art. VII, s. 6 | A |
| KY | ask | KRS 66.400: for a county, the state local debt officer and the state local finance officer approve the plan before the petition. Not open to one in default to its retirement system | **Statutory lien** on the tax revenues pledged for bonds, by operation of law, KRS 66.400 | A |
| LA | ask | La. R.S. 39:619: the consent of the State. Who gives it was found only in secondary works, so the page does not say | - | A |
| MI | ask | MCL 141.1558 (Act 436 of 2012): an emergency manager recommends, the governor approves in writing | Const. art. IX, s. 24, a contract that chapter 9 can impair: *In re City of Detroit*, 504 B.R. 97 (Bankr. E.D. Mich. 2013) | A |
| MN | yes | Minn. Stat. 471.831 | - | A |
| MO | yes | Mo. Rev. Stat. 427.100 | - | A |
| NC | ask | N.C.G.S. 23-48: the Local Government Commission | The same commission approves local borrowing, ch. 159 | A |
| NE | yes | Neb. Rev. Stat. 13-402, any political subdivision; a city or village whose pension plan is funded below a stated share is barred | - | A |
| NV | none | No statute found | No state income tax | B |
| NY | yes | Local Finance Law 85.80: the municipality or its control board | Pensions, Const. art. V, s. 7 | A |
| OH | ask | R.C. 133.36: the tax commissioner approves | A fiscal emergency law, cited without its chapter until somebody reads it | A |
| PA | ask | Act 47 of 1987, 53 P.S. 11701.706(a)(9): a receiver, with the written authorisation of the Secretary of Community and Economic Development. Short of a fiscal emergency the city itself may apply to the Secretary, on conditions (53 P.S. 11701.261, as described in *City of Chester*, 649 B.R. 633 (Bankr. E.D. Pa. 2023)). *In re City of Harrisburg*, 465 B.R. 744 (Bankr. M.D. Pa. 2011), dismissed: a 2011 Act forbade it | Act 47 | A |
| RI | ask | R.I. Gen. Laws 45-9-7: a receiver appointed under state law files | **Statutory first lien** on taxes and general revenues for general obligation bonds, limited or not, 45-12-1; never tested in court | A |
| SC | yes | S.C. Code 6-1-10. *In re Connector 2000 Ass'n*, 447 B.R. 752 (Bankr. D.S.C. 2011) | - | A |
| TX | yes | Loc. Gov't Code 140.001; section 140.001 does not reach a municipal utility district, whose road is Water Code 49.456 alone, with the environmental commission's written authorisation (so DMU is *ask*) | School bonds guaranteed by the Permanent School Fund. No state income tax | A |
| AK, NJ, WA | - | Only the State itself is in the atlas, and a State is not a municipality (sections 101(40), 109(c)(1)). AK: no state income tax; pensions, Const. art. XII, s. 7 | | A; AK pensions B |
| PR | board | Outside chapter 9: section 101(52). PROMESA, section 10 | Exempt in every state, 48 U.S.C. 745 | A |

**Arms of the State.** The Pennsylvania Turnpike, the University of Michigan and the California housing agency are not local governments, and no statute was found that lets them file: `auth: 'none'` of their own. The Jefferson County sewers and the Charlotte airport are no debtors either; the County and the City would file, and their pages say so.
Where a cell is "-" the page prints nothing. Pages print the statute only where it is marked A or has since been read.

### The issuers
Revenue a year; `fx` share of revenue going to debt service and pensions; `res` reserves over revenue; `b` sensitivity to the cycle; `pf` pensions funded; `L` pension liability over revenue; `dsc` net revenue over debt service; `room` how far taxes can rise and services fall, as a share of revenue; `q` what ratios do not say (higher is worse);
`g` drift a year; `oil` sensitivity to crude. Employers: company and share of the tax base (for an authority, of its usage); every one has its head office there, except those marked in data as works. Codes of five letters are private companies (PRIVATE_MODEL.md); one that is not in `S.cos` at `ensure` is left out. Bonds: pledge, face, years to run (each times a random .85 to 1.15). All of it is invented.

| id | Issuer | St. | Rev. | Figures | Employers | Bonds | Opens |
|---|---|---|---|---|---|---|---|
| CT | State of Connecticut | CT | 23000 | fx .17 res .12 b 1.6 pf .66 L 1.7 room .1 q .3 | - | ULT 2600/9, ULT 1900/19 | AA- |
| NJ | State of New Jersey | NJ | 52000 | fx .16 res .07 b 1.4 pf .58 L 1.7 room .08 q 1 | - | ULT 1700/8, COP 1300/18 | A+ |
| GA | State of Georgia | GA | 31000 | fx .07 res .15 b 1.3 pf .9 L .8 room .12 q -.5 | - | ULT 1200/10, ULT 800/17 | AAA |
| WA | State of Washington | WA | 32000 | fx .09 res .11 b 1.5 pf .9 L .8 room .09 q .4 | - | ULT 1100/7, ULT 900/18 | AA+ |
| MI | State of Michigan | MI | 34000 | fx .12 res .09 b 1.7 pf .74 L 1.3 room .09 q .6 | - | ULT 1200/9, ULT 1000/20 | AA- |
| IL | State of Illinois | IL | 50000 | fx .27 res .04 b 1.5 pf .46 L 3.2 room .07 q 1.3 | - | ULT 3800/8, ULT 3100/19, POB 2400/7 | BBB |
| AK | State of Alaska | AK | 6500 | fx .09 res .33 b .8 pf .78 L 1.1 room .1 q .8 oil .3 | - | ULT 500/9, ULT 400/16 | AAA |
| TX | State of Texas | TX | 72000 | fx .06 res .22 b 1.3 pf .82 L .7 room .12 q -.6 | - | ULT 1500/10, ULT 1300/21 | AAA |
| CA | State of California | CA | 190000 | fx .13 res .14 b 2.2 pf .76 L 1.4 room .09 q .2 | - | ULT 5200/9, ULT 4600/20 | AA |
| PR | Commonwealth of Puerto Rico | PR | 12000 | fx .34 res .03 b 1.2 pf .1 L 3.2 room .06 q 3.1 g -.008 | - | ULT 3400/12, ULT 2900/22, STX 4100/24 | BB |
| PRW | Puerto Rico aqueduct and sewer system | PR | 1320 | dsc 1.12 res .15 b .4 room .05 q 1.6 g -.008 | - | REV 1560/15, REV 1320/24 | BB- |
| ROC | City of Rochester | NY | 990 | fx .24 res .07 b .9 pf .8 L 1.9 room .06 q 2.6 g -.0045 | LTHG .17, CHPEL .02 | ULT 280/7, ULT 220/15, COP 120/12 | BBB |
| PTK | Pennsylvania Turnpike | PA | 1500 | dsc 1.6 res .6 b .8 room .18 q .3 | - | REV 900/12, REV 1100/24 | A- |
| UMI | University of Michigan | MI | 9000 | dsc 2.3 res .35 b .3 room .15 q .3 | - | REV 420/10, REV 520/23 | AA+ |
| SPO | City of Springfield, Ohio | OH | 270 | fx .27 res .04 b 1.1 pf .55 L 2.6 room .05 q 3.4 g -.0065 | GWTE .22, OSTR .02 | LT 105/7, LT 125/14, COP 65/9 | BB+ |
| JCO | Jefferson County, Alabama | AL | 880 | fx .12 res .09 b 1 pf .85 L .8 room .06 q 1.7 | DRJX .01, QTACR .01 | LT 120/9, LT 90/16 | A+ |
| JCS | Jefferson County sewer system | AL | 430 | dsc 1.1 res .12 b .3 room .04 q 2 g -.0065 | - | REV 900/18, REV 690/26 | B+ |
| CLT | City of Charlotte | NC | 1700 | fx .11 res .26 b .9 pf .9 L .8 room .15 q -.4 g .006 | GCIR .07, GRVP .01, TMPRT .01 | ULT 260/8, ULT 210/18 | AAA |
| CLA | Charlotte airport | NC | 430 | dsc 1.55 res .9 b 1.8 room .12 q 1 | GCIR .45 | REV 340/11, REV 480/23 | A+ |
| HAR | Harlan County, Kentucky | KY | 130 | fx .1 res .12 b .8 pf .62 L .9 room .07 q 3.6 g -.0045 | HCPL .22 | LT 50/8, LT 40/16 | A+ |
| MHD | Midland County Hospital District | TX | 450 | dsc 1.22 res .16 b .4 room .03 q 3.4 g -.0085 oil .05 | LLVE .08 | REV 125/12, REV 175/22 | B+ |
| LKC | City of Lake Charles | LA | 500 | fx .2 res .09 b 1.2 pf .66 L 1.7 room .07 q 2.4 g -.004 oil .05 | BWPY .16, BYEL .05 | LT 130/7, LT 160/14, STX 140/12 | A- |
| SAV | City of Savannah | GA | 480 | fx .13 res .17 b 1.1 pf .82 L 1 room .1 q 1.4 | PAPB .14, TTRSF .05 | ULT 70/8, ULT 85/17 | A+ |
| SCN | Greenville Southern Connector | SC | 36 | dsc 1.06 res .5 b 1.1 room .05 q 1.6 g -.0105 | - | REV 195/16, REV 180/27 | BB |
| DET | City of Detroit | MI | 1610 | fx .32 res .04 b 1.1 pf .58 L 3.4 room .06 q 3 g -.005 | DLVN .24 | ULT 305/7, LT 385/12, POB 670/11, COP 210/14 | BB |
| DEW | Detroit regional water and sewer system | MI | 1100 | dsc 1.42 res .55 b .3 room .18 q 1.6 g -.002 | DLVN .08 | REV 620/13, REV 780/25 | BBB |
| OPD | Omaha public power | NE | 1300 | dsc 1.7 res .5 b .4 room .14 q .3 | - | REV 310/9, REV 420/20 | A+ |
| CHI | City of Chicago | IL | 5600 | fx .36 res .09 b 1.1 pf .31 L 5.2 room .1 q .8 | INLG .005, GNTR .005, UMBRL .005 | ULT 820/8, ULT 900/18, ULT 300/24 | BBB- |
| CPS | Chicago public schools | IL | 7400 | fx .18 res .05 b .7 pf .5 L 1.9 room .05 q 3 g -.003 | - | LT 700/10, LT 900/20 | BBB |
| CHS | Chicago stadium authority | IL | 62 | dsc 1.22 res .5 b 2 room .05 q .6 | - | COP 180/13, COP 210/25 | BBB |
| STJ | City of St. Joseph, Missouri | MO | 340 | fx .17 res .14 b .9 pf .7 L 1.2 room .07 q 2.6 g -.0025 | GPRV .24 | ULT 90/8, COP 120/14 | A |
| FTC | City of Fort Collins | CO | 760 | fx .09 res .27 b 1.1 pf .92 L .5 room .14 q -.3 g .006 | PGSI .15, DDRVR .01 | ULT 90/9, COP 80/17 | AAA |
| DUL | City of Duluth | MN | 210 | fx .13 res .16 b 1 pf .86 L .9 room .08 q 2.4 | VAS .17 | ULT 46/8, ULT 38/15 | A+ |
| HOU | City of Houston | TX | 3300 | fx .17 res .16 b 1 pf .74 L 1.7 room .09 q .7 oil .1 | APRO .06, CDPL .04 | LT 440/8, LT 420/18, POB 300/12 | AA- |
| MIS | Midland Independent School District | TX | 340 | fx .12 res .2 b .4 pf .8 L .6 room .06 q .8 oil .1 guaranteed | LLVE .1, SNDG .03 | ULT 240/10, ULT 260/24 | AA+ |
| DMU | Trophy Club Municipal Utility District No. 1 | TX | 14 | dsc 1.22 res .6 b 2.4 room .08 q 1.8 g .015 | HRTG .4 | REV 48/11, REV 55/21 | BBB- |
| SDG | City of San Diego | CA | 2600 | fx .14 res .2 b 1.3 pf .76 L 1.6 room .11 q .2 g .003 | RBST .02, NOON .01 | ULT 430/9, COP 390/20 | AA+ |
| SAC | City of Sacramento | CA | 1170 | fx .21 res .1 b 1.6 pf .68 L 2.1 room .06 q 2.2 g -.003 | RDVH .06, BHER .05 | ULT 155/9, POB 270/13, COP 255/18 | BBB+ |
| HBG | City of Harrisburg | PA | 260 | fx .28 res .04 b 1 pf .62 L 2.2 room .05 q 3.6 g -.004 | LMFR .12, TRPL .02, APPLG .02 | LT 135/6, LT 205/13, COP 115/9 | BB |
| LVV | Las Vegas visitors authority | NV | 480 | dsc 1.95 res .6 b 2.6 room .05 q .8 | GMDR .45 | REV 380/10, REV 420/22 | AA |
| CHF | California Housing Finance Agency | CA | 900 | dsc 1.9 res .8 b .2 room 0 q -.4 | - | REV 350/13, REV 400/25 | AAA |
| PVD | City of Providence | RI | 810 | fx .29 res .05 b .9 pf .3 L 2.4 room .06 q 2.2 g -.0045 | HBST .1 | ULT 225/8, ULT 190/15, POB 255/14 | BBB- |
| BRP | City of Bridgeport | CT | 830 | fx .27 res .05 b .9 pf .52 L 2.2 room .05 q 3 g -.005 | LOKS .04 | ULT 270/8, ULT 235/16, POB 250/10 | BB+ |
| TOL | City of Toledo | OH | 780 | fx .23 res .06 b 1.3 pf .66 L 1.9 room .06 q 2.8 g -.005 | BKAX .11, CRKIL .05, GRTH .02, LDLW .01 | LT 190/8, LT 220/15, COP 120/11 | BBB |

One works is not a head office: OSTR in Springfield, Ohio. Pledges: `ULT` unlimited-tax general obligation, `LT` limited-tax, `STX` a sales tax pledged by statute, `REV` revenue, `COP` certificates of participation or other debt subject to annual appropriation, `POB` pension obligation bonds, **taxable** (borrowing to invest is arbitrage, section 148).
Also in data, **from step 4**, when there are insurers to price them by: `ins` for nine issues (DET ULT, TOL's longer LT, ROC's and BRP's and PVD's longer ULT, CHI's 24-year, SAC COP, both CHS); `esc` for PTK's and UMI's shorter bonds, refunded earlier with taxable bonds and escrowed in Treasuries to the call, two to five years out: priced as triple-A to that date and in nobody's bankruptcy.
Calls: anything over 10.5 years may be called at par from a date two to nine years out; new long bonds, ten years after issue.

`g` below nought is two thirds of what it was in the first build. The first failures came late and then together; with less drift and three towns that are short on the first day (section 15) they come evenly.

At `ensure` each issuer's `res`, `room` and `dsc` are multiplied by e^(.10z), e^(.10z), e^(.03z) and `q` moves by .4z, drawn from `M.rng` and shown from the first day, so that no name is a standing first-day trade.

**One line each**, as printed:

- **State of Connecticut.** Insurance, submarines and a great many small towns, each with its own fire engine.
- **State of New Jersey.** Densely settled, frequently toured, and best known to its visitors by exit number.
- **State of Georgia.** Peaches, film sets and an airport most Americans have run through.
- **State of Washington.** Aircraft, apples, software and rain, on one side of the mountains.
- **State of Michigan.** Two peninsulas, four lakes and an economy that turns when the motor car does.
- **State of Illinois.** Its constitution says a pension may not be diminished. It does not say what with.
- **State of Alaska.** No income tax, a great deal of oil, and a budget that watches the barrel.
- **State of Texas.** Large, growing and without an income tax, which it will mention.
- **State of California.** The fourth season is budget season. A good year on the stock exchange is a good year here, and so is the other kind.
- **Commonwealth of Puerto Rico.** Its bonds are exempt in every state. It cannot use chapter 9, and Congress wrote something else.
- **Puerto Rico aqueduct and sewer system.** Mountains, reservoirs and a great many miles of pipe.
- **City of Rochester.** Built on film, optics and flour, and holds its winters in reserve.
- **Pennsylvania Turnpike.** Opened in 1940 and under repair since.
- **University of Michigan.** Laboratories, hospitals and a stadium that holds more people than Ann Arbor would like to park.
- **City of Springfield, Ohio.** Tractors, and what is left when tractors have a slow year.
- **Jefferson County, Alabama.** Birmingham, its suburbs, and iron ore, coal and limestone within sight of each other.
- **Jefferson County sewer system.** Payable from the net revenues of the system and nothing else.
- **City of Charlotte.** Banks, a hub and a skyline that is newer than the photograph.
- **Charlotte airport.** Forty-five gates in every hundred belong to one airline.
- **Harlan County, Kentucky.** Mountains, coal once, poultry now.
- **Midland County Hospital District.** Busy when the rigs are, and just as busy when they are not.
- **City of Lake Charles.** Chemicals, a port and more weather than it budgeted for.
- **City of Savannah.** Squares, live oaks, a port and a paper mill, noticed in that order until the wind changes.
- **Greenville Southern Connector.** Sixteen miles of toll road with room for everybody who was forecast.
- **City of Detroit.** Laid out for nearly two million people, and still sweeping the streets for them.
- **Detroit regional water and sewer system.** Better credit than its largest customer.
- **Omaha public power.** Owned by the people it sends the bill to.
- **City of Chicago.** A lake, a river that runs the other way, and pension funds that would like to.
- **Chicago public schools.** Borrows each year against the taxes of the next.
- **Chicago stadium authority.** Paid from an appropriation, which is a promise to consider paying.
- **City of St. Joseph, Missouri.** The Pony Express left from here. General Provisions did not.
- **City of Fort Collins.** Semiconductors, a university, bicycles.
- **City of Duluth.** A steep hill, a deep harbour and one steel works.
- **City of Houston.** Rich when oil is, wet when the Gulf is, and prudent for about a year after either.
- **Midland Independent School District.** Guaranteed by the state's school fund, which owns land with oil under it.
- **Trophy Club Municipal Utility District No. 1.** Water in, waste water out, and a golf course to put some of it on.
- **City of San Diego.** The weather is included in the tax base.
- **City of Sacramento.** Two rivers, one capital, and summers that raise the electricity bill.
- **City of Harrisburg.** The capital of Pennsylvania, where much of the best property pays no tax because it belongs to Pennsylvania.
- **Las Vegas visitors authority.** A share of every hotel bill in the city.
- **California Housing Finance Agency.** Lends to first-time buyers and is repaid early whenever rates fall.
- **City of Providence.** Hills, universities, hospitals and a tax roll that goes round them.
- **City of Bridgeport.** Made sewing machines for the world. The world has nearly enough.
- **City of Toledo.** Glass, scales and axles, on a lake that supplies the wind.

**Insurers.** Two, fictional and unlisted: *Adamant Financial Guaranty* (`s0` 2, `beta` 1.2) and *Perdurable Assurance* (`s0` 4, `beta` 3.0, which also insured things that were not municipal). Weekly `s = s0 + 5·beta·(cr^.6 − 1) + 40·(losses paid)/capital`, capital $2,500m each. Over 18 it is in rehabilitation under its state's
insurance law (an insurer may not be a debtor, section 109(b)(2)), pays 25 cents of each claim in cash and a note for the rest that is carried at nothing.

## 4. State, ledger, audit

One new key, `S.muni`, called M. The player's portfolio gains `muni` the first time he buys. Nothing else in S changes shape.

```
M = { v:1, rng, nid (from 7e6), d0, pi (price level since), rho, fl, rw, cr0, ix, hist:{d,ix,r10,rho,hy} (weekly, 520),
  ex:{y, inc, dis, last}      this tax year's exempt interest and disallowed margin interest, and last year's
  is:{id:Issuer}, bd:{id:Bond}, ins:[{id,s,paid,st}], cases:[Case], done:[summary, last 12],
  ab:[Stream], ask:{state:{d,co}}, tr:[{d,b,is,f,px}] (his trades, 65 days), news:[…160], lock:{issuer:{till,why}}, seeded:1 }
Issuer = { id, x (local luck), gl (drift so far), adj, res ($m), rev ($m now), pf, q, room, dsc, dn, bal, rr, yrs, act, s, rat, dir (day of last direction), pend:{d,till}|null,
  st: 0 sound|1 watch|2 oversight|3 offer|4 in court|5 no court|6 out within three years, since, emp:[{co,sg,ind,w,r (sales last seen),r0,a0,f0,p0 (price level then),a,o (published),c (in court),m (his),j (jobs),gone?,gd,a1}], ov? (oversight's one loan given), aud:{d,z}, h:[score weekly, 104] }
Bond = { id:'HBG2', is, pl, f, cpn, mat, call, ins?, esc?, tx?, iss, px, y, stop?, T (years to the date the price is reckoned to), tb, td (his net buying lately, face, and the day), h:{holder:face}, w:[px weekly, 104] }
Case = { id, is, kind:'c9'|'t3', d0, stage, next, est:{cls:{claim,est,off,yes?,no?,lim?}}, view, pen, guc, ch (chance now), rows:[{k,p,ok?}], mine:{cls:{x,tries,obj}}, seat?, ucc:{d,members}, log:[…12], out? }
port.muni = { bondId:{ q, cost, day, ad (basis adjusted to) } }        the player only
Stream = { co, sg, is, amt (a year), from, to, a0 }
```
JSON of 102 bonds with two years of weekly prices, 44 issuers and the rest is about 150 KB, 5% of a 2.8 MB save. `px` to six digits, histories to four.

**ledger.js**, the only writers of holdings: `moveMuni(S, from, to, b, face, px)` (either side may be `'ST'`; realises gain or loss against adjusted basis, ordinary part by section 7), `retireMuni(S, b, face, px)` (pro rata, cash to the player, registry only for others), `issueMuni(S, spec)`, `swapMuni(S, b, out)` (exchange or plan: old position realised at the value received, new one opened at it).
`income(S, 'P', amt, 'ex')`: cash and `cf.inc` and `M.ex.inc`, never `tax.ord`.
**audit()** adds, when `S.muni` exists: Σh ≤ f + 1e-6 for each bond; `P.port.muni[k].q` equals `h.P`; every held bond exists; no company or other entity has `port.muni`; f, px, res finite and f ≥ 0; each open case's claims equal the face of its bonds; at most one open case an issuer.

## 5. Money in and out of an issuer

Arithmetic on public things: `S.mac`, crude, employers' revenue and overheads, and M's own fields.

**Order of the day.** `muni.daily`, last in the list of modules: (1) if `S.day % 5 === 0`, the week's draws (`x`, flows, insurers, `rat`); (2) quarter's bookkeeping if due; (3) interest, calls, maturities; (4) `cases`; (5) `mark(S)`: employers, `act`, score, price, for all, with no dice. `muni.weekly`, `quarterly` and `yearly` run after every other module's and end
in `mark(S)` too, and `H.before` and `H.after` are chained so that every decision of the player's that changes anything about an employer ends in one (a refused action changes nothing, here as elsewhere). Nothing is ever a day behind.

**Employers.** `works(S, e)`: (1) a living company holding segment `e.sg`; else (2) `e.co` alive with a division in the same trade at 90% or more of the last revenue; else (3) the buyer named by today's `asset_sale` news or the past-deal record; else (4) `gone:'closed'` if the company was liquidated or converted, `gone:'private'` (activity frozen) if an unlisted
buyer took it. On (2) and (3) rebase `r0`, `a0` so that nothing jumps. `a = a0·(rev/(r0·pi/pi0))^.8·(1 − (f0 − overheads now))·court`, clamped 0 to 1.6. `court` is .85 from the day of a petition to the end of the case, and then goes back to 1 in a straight line **over two years** (`e.f`, `e.fd`). It used to go back on the day the case ended. That day is printed on the court's page weeks before, and *measured* after the two halves were joined the bonds of Detroit rose 50 to 70% on it after the flood, those of Springfield 36 and of Las Vegas 20 to 31: a purchase with a date on it. A closed works is `a·.25`, recovering a quarter of the loss in three years. Margins and `hid` are never read. Jobs shown: 2.4 per $1m of the division’s revenue, but no more than 70 x share x the town’s revenue in $m (the larger companies would otherwise employ twice the population), to the nearest ten; none for an authority.
**A private employer** (`co.pv`) that the player does not run: `a = a0 ×` 1, or .97 while `co.status` is `ch11` or `co.pv.hurt.stage` is `court`, or a closed works if it is `dead`, unless a competitor bought it (`co.pv.gone.how` is `sold`), when nothing changes; jobs are not shown, and its trend reads "not published". Its sales and overheads are secret until he has paid for them, and a bond price that moved with them would tell him for nothing. When he takes control, gives it up, or the company floats, `r0`, `a0` and `f0` are set afresh so that nothing jumps, and from then on, or no longer, it counts like any other.

**Nowcast.** `act = 1 + 1.25·b·gap + k·Σw(a − 1) + x + gl + .5·oil·clamp(crude x, −1, 1)`, k = .8 for taxes, 1 for an authority; `x' = −.35x dt + .030 dW`; `gl' = g`.

**Tax-backed.** Pension cost `L(.055 + (1 − pf)/18)`; `pf` moves with 55% of the index's return less 6.8% a year, and closes 2% of its gap a year. *(It was 5.6. In the whole game the index returns more than on the scratch model, so every plan grew out of its hole, from about 65 to 76 cents in eight years, and towns with it: in ten worlds of eight years of the Present day only 1.6 issuers in ten years stopped paying, against the 7 promised in section 6. At 6.8 the plans stay about where they began and it is 2.8.)* `bal = act − 1 + adj − (pension cost − the opening one) − abatements/rev`. Quarterly `res += bal·rev/4` (cap 45% of revenue); if `bal < −.004`, `adj` rises by 17% of the hole until `room` is used; if `bal > .02`, a quarter of
the excess, at most .005, goes back to the voters.
**Authority.** `dn = dsc·(1 + (act − 1 + adj)·lev)`, `lev = clamp(rev/(dsc·ds), 1, 3.2)`, `ds` = 6.8% of the bonds. Reserves take the surplus over 1.0, less a fifth when `dn > 1.35`; cap 110% of revenue. Under 1.20, the rate covenant, `adj` rises by `.02·(1.25 − dn)/.25` a quarter while there is room.
**Accounts.** Once a year, on the day `13·k mod 260` for the k-th issuer, the audited accounts come out: a surprise N(0, 1.2% of revenue) is drawn that day, moves `res` by itself and `x` by half of itself, and is news over 1.5%.
**State aid.** A tenth of the fall in a state's `act` below 1 passes to its cities and schools in the atlas.

**Score**, 0 best to 21 worst, one point a notch:
```
burn   = −bal, or (1 − dn)·ds/rev ;  yrs = (rr + .02 + 1.5·max(0, room − adj))/burn, none if burn ≤ 0 ;  run = 9·clamp(1 − yrs/3, 0, 1)
taxes:  s = q + 26(fx' − .06) − 13(min(rr, .35) − .15) − 38·clamp(bal, −.12, .04) + run
relief = clamp(1.20 − dn, 0, lev·dsc·max(0, room − adj))                        raises the covenant will compel, all public
rates:  s = q + 11.6 − 13.5·ln(clamp(dn + c·relief, .55, 3)) − 5(min(rr, 1) − .4) + run         c = .5; .64 while a direction is pending (section 8)
```
`rat` moves one notch a month towards `round(s)`, at most C while it pays, with chance .35 and is news. Nothing is priced or margined off it.

**Status.** 1 at s ≥ 12. 2 at s ≥ 15.5, or when `yrs` is under two months, where the state has an oversight law (until s < 12) (MI, NC, OH, PA, RI): `room + .02`, a state loan of 4% of revenue once, both announced. **Runs out** when `res < −3%` of revenue, the room is used and `bal < −1%` (authority: `res < 0` and `dn < 1`): `c9.openCase`. States never do: their score stops at 15. Nor do the schools whose bonds the state's fund guarantees.

## 6. Prices

```
R(T)     .60 at 0, .62 at 2, .64 at 5, .68 at 10, .83 at 20, .88 at 30, straight between
aaa(T)   = R(T)·yld(S,T) + (.011(cr^.6 − 1) + rho)·(1 − e^(−T/2.5)), at least .0008 ;  taxable: yld(S,T) + .004·cr
spr(s)   = .0009·e^(.20s)·cr^.7·(.45 + .55·min(1, T/10)),  s' = clamp(min(13.5, s) + pledge, 0, 21)
pledge   ULT −.5  LT 0  STX −3  REV 0  COP +1.4  POB +1.6 ; a bond with a statutory lien (`LAW[..].on`) −.5 more
lam(s)   = .0045·e^(.32(s − 8))·(.5 + .5cr^.7), with half the pledge step ;  Rec = .8 × the class's estimate (section 9), .48 under s 7
p0(T,y)  = c·A(y + lam, T) + e^(−(y + lam)T) + lam·Rec·A(y + lam, T)        A is annuity() in valuation.js
perform  = min(p0(T, y(T)), p0(Tcall, y(Tcall)) if callable)
LAM(s)   = min(1.1, cr^.25·.33·ln(1 + e^((s − 15.9)/1.1))),  t = min(1, T),  Q = s < 8 ? 0 : 1 − e^(−LAM·t)·(1 − (1 − t)·Φ((s − 16)/(.05 + 2·sqrt(t))))        the last not for a State
px       = (1 − Q)·perform + Q·1.06·Rec
in court = .98·v·e^(−.13·cr^.1·years left)        v: the agreed or offered figure once the class has settled or an amended plan is on file, else the estimate; × 1.10 / 1.00 / .90 without a court, and the terms once there are any
           from v = .90 up the wait costs less, .065 at v = 1. A class that is left as it was, or has a lien or a revenue good for all of its claim: .98·e^(−.065·years)·(what its bonds will be worth on the day, with the interest they will have missed by then), which pays 8 to 10% a year; .995 for .98 once confirmed
offered  = .985·(ch·value of the new bond + (1 − ch)·in court) ; ULT and STX  ch·.97 + (1 − ch)·in court
```
Q is a toss between par and the plan. Years left: from the calendar in section 9, plus 1.45 on the day of the offer, 1.05 at eligibility, .75 before the plan, .45 while bargaining. Guaranteed school bonds: score 0. Escrowed: `aaa(Tcall)`. Insured and paying: at `min(s, ins.s)`; if the issuer has stopped and the insurer has not, the insurer pays and the bond is priced
at `ins.s + 3`. Yields shown are solved from the price; in trouble the page shows price and estimate and no yield. `score` and `price` are pure functions of (view, issuer, bond): the Lab and the risk desk call them on shocked copies.

**What a price in court may not leave out.** *The first build took .94 and .16·sqrt(cr) at every stage, and five things were free.* Somebody who bought the two first-day cases and only waited made 21 to 39% a year on average; buying on the day a plan was filed never lost; a confirmed plan paid 4% in a month, with its amount and its date printed; an amended plan raised the offer of every class that had said no and the price went on at the estimate, 15% in eighty days; and a town rated CCC stood at 80 three weeks before a bond of its own fell due, and repaid it by selling another at par.
Now a holder who only waits makes, a year, on average (recorded whole games, 36 worlds by six sets of dice in each start; a $5m piece of each class, dealers paid, before tax):

| | Present day | After the flood | Binge | Junk | Of all, lose |
|---|---|---|---|---|---|
| The case in court, from the first day | 16.2% | 10.3% | 13.3% | 10.8% | 39% |
| The offer, from the first day | 17.7% | 14.5% | 13.4% | 14.8% | 18% |

One in twenty loses 11 to 27%. From a plan on file 11% a year and one in four loses; an amended plan 4% in 76 days; a confirmed one −0.3%, which is the dealer; the eve of payment −1.7%. The exponent of cr is small because a claim is low in a slump for a second reason, the town's own trade, and that comes back: with the square root the flood paid 25% and Binge 8.
**A bond that falls due.** A town that is no State and stands at 16 or worse finds nobody to lend it the money, does not repay, and opens a case (`m_due`), with that class among those asked. Under a year from maturity the price says so. Nor is a bond called by anybody at 13.5 or worse, who could not sell the cheaper one.

**Flows.** Weekly `fl = .945fl + .225·clamp(22·rw − 4.8·max(0, Δcr), −1.6, .7) + .16z`, clamped −5 to 2; `rho` moves a quarter of the way each day to `−.0030·fl`.

**Measured** (40 worlds of ten years, Present day; 24 and 20 of five years, the rest)

| | Present day | After the flood | Binge | Junk |
|---|---|---|---|---|
| Ten-year triple-A on day one, and the Treasury | 2.91 of 4.28 | 3.20 of 3.65 | 1.75 of 2.76 | 4.65 of 6.93 |
| Good bonds, a year: 5 / 50 / 95% | −2.3, 3.2, 9.0 | −5.4, 3.2, 11.0 | −6.3, 1.7, 9.8 | −5.2, 5.2, 16.8 |
| High yield, a year | −16.8, 4.0, 22.4 | −14.2, 7.1, 44.7 | −11.6, 3.0, 18.2 | −15.3, 6.4, 29.7 |
| Issuers that stop paying, per ten years, besides the two at the start | 7.1 | 12 | 4.6 | 7.0 |
| The module in the quick world of `muni-lite.mjs`, 24 worlds of six years | 7.0 | 10.3 | 5.3 | 8.8 |
| **The module in the whole game,** twelve worlds of ten years | 7.4 | 6.3 | 4.8 | 5.6 |
| of which file a petition | 3.8 | 3.1 | 2.1 | 2.4 |
| Years to the first of them there, on average | 1.2 | 0.7 | 1.0 | 1.1 |

In the first build the whole game had 6.4, 6.4, 3.9 and 5.1, most of them after the fifth year, and the first new one came after 5.3, 1.6, 5.2 and 3.9 years. Twelve worlds give a rate good to about one.

Year ahead by score, Present day, mean: 0 to 7, 2.5 to 3.1%; 8 to 15, 0.5 to 2.9%; 16-17, 2% (28% stop paying); 18-19, 7% (52%); 20-21, 2% (72%). Reaching for yield does not pay by itself. Real municipal issuers stop paying far less often, and the page says so: "These are the ones worth writing about. The other fifty thousand pay."

## 7. Dealing, tax, margin

**Dealer.** `half = clamp((.0015 + .001·T/10 + .03(1 − min(p, 1)) + odd + (s ≥ 9.5 ? .004 : 0))·(1 + min(2, max(0, rho)/.0025)), .0015, .04)`; `odd` .0125 under $100,000, .004 under $1m. Size: `z` is his net trading in the bond as a share of the issue, fading 3% a day, but not while an offer is open, when whoever has not sold is waiting for its answer; the next n pays `.06·(z + (z + n))` more on average, so forty slices cost what one order does.
On offer at once: 10% of the issue less his tally, 15% when `rho > .0025`, 30% in trouble, never more than 85% of the dispersed part plus half of what funds hold. There is always a bid. Nothing under $5,000 changes hands, except the last of a position. The tally is one number, bought less sold, and unwinding is not rewarded: he pays the mark's distance both ways.

**Tax**, in `moveMuni` and `retireMuni`. A cost over par runs down in a straight line to par at the call, or at maturity if the call has passed: no loss, no deduction. (The Code uses a constant yield; the codex says so.) Bought under par: if the discount is ¼ point or more for each full year left, gain up to the discount accrued in a straight line since purchase is
ordinary (sections 1276, 1278(a)(2)(C)); the rest, and all of it under that line, is capital by holding period. An exchange or a plan is a sale at the value received. The premium on a taxable bond is left alone and comes out as a capital loss.

**Margin interest.** In `carryDaily`, for P, when `e.cash < 0`: `share = min(1, (market value of his exempt bonds) / (−e.cash))`; of the day's interest x, `e.tax.ord −= x·(1 − share)` and `M.ex.dis += x·share`. No two per cent allowance: Rev. Proc. 72-18, section 3.03, treats exempt bonds pledged for a loan as direct evidence of a purpose to carry them, and in a margin
account everything is pledged. Section 7 of the procedure has a kinder formula (a share of all assets) for debt that cannot be traced, and the Commissioner used it in *McDonough v. Commissioner*, 577 F.2d 234 n.2 (4th Cir. 1978), on margin accounts and bank loans whose owner had paid cash for his exempts and never pledged them; the taxpayers did not contest the sum, and the court affirmed. Here the exempts are in the account and pledged, so section 3.03 applies and not the formula. That everything in a margin account is pledged for the loan is the game's step, and the codex says so. Taxable POBs are outside it.

**Margin requirement.** Paying and s < 9.5: `.12 + .0065·duration`; s < 13.5: .35; s < 17: .60; worse, or not paying: 1. Times `clamp(sqrt(cr), 1, 1.7)`, times 1.5 over a tenth of an issue, at most 1. To buy: 1.25 times it, at least .25.

**Does the carry trade never lose?** Forty worlds of six years; loan at the policy rate plus 1.25%, not deducted; sales forced at the requirement.

| Year on his own money | Mean | Middle | 5% worst | Worst | Losing years |
|---|---|---|---|---|---|
| Present day: no loan / all the broker allows | 3.4 / **−5.8** | 3.3 / −6.4 | −3 / −30 | −24 / −60 | 12% / 75% |
| Binge | 2.0 / **−9.2** | 2.6 / −10.5 | −6 / −35 | −12 / −53 | 32% / 79% |
| Junk | 5.9 / **0.4** | 5.7 / 0.3 | −6 / −42 | −15 / −56 | 13% / 49% |
| After the flood | 4.6 / **7.1** | 3.7 / 4.6 | −5 / −18 | −23 / −52 | 12% / 28% |

On the loan that an equal book of shares supports, against the shares alone: −2.7, −3.8, −1.1 and +2.3 points a year, worst year −17 to −22. The four weakest authorities bought on day one return 3.7, −2.4, −1.5 and 7.4% in the first year (on margin −3, −13, −18, +8): nobody's standing trade.

## 8. Trouble before and without a court

*Built in step 2 as follows; where the text below was changed, the law check or a measurement asked for it.*

**`openCase(S, is)`**, day 0. An issuer that has run out stops paying LT, POB, COP and an authority's REV; ULT and STX go on. Where unlimited-tax bonds are all it owes (Chicago, Charlotte, Duluth, Savannah, the Commonwealth), there is nobody else to ask, and those are asked and stop. The figure is fixed on the day. It makes an offer: new bonds worth `1.00 × est` for each class, at most par, 25 days to answer (43 in California, while the city sits with its creditors before a neutral evaluator, as section 53760.3 requires before a petition; the offer itself is not that). State law cannot bind a holder who refuses (section 903(1)), so it needs 90% of the claims asked.
- Others come in at `.88 + .05z`, one z for all. The chance printed is `ch = 1 − Φ((.90 − .88(1 − h − g) − g)/.05)`, h the share he refuses with, g the share he has pledged: about a third if he does nothing, two in three with a third pledged, next to nothing with a tenth against. The draw at the close uses the same number, except that a holder who has not answered then counts as a no: silence is not a tender. The market's price counts only answers given, so buying moves no mark; the sheet shows him both chances with his silence as a no.
- **Better terms.** With 20% or more of what is asked he may name x cents for a class he is in: odds `1/(1 + e^((x − 1.14·est)/.02))`, three tries a class at $0.15m. The answer is given at once, so nothing is ever under discussion while he can trade. A yes binds his bonds until the close, and everybody in the class gets it. An answer to the offer, either way, stops his trading in the issuer until it closes, because a pledge of one class lifts the others.
- **He is asked.** A letter with both answers comes when the offer is made, or when he first buys into one that is open, and once more four days before it closes; each stops the clock.
- **What one holder can make of an offer.** To buy all that dealers have, ask, pledge, and sell the new bonds when it closes made 17.7% in a month in the first build. The dealer's tally now stands still while the offer is open, so he can gather 30% of an issue and no more, and the offer starts lower. It makes 8.6% on average, one in three loses, one in twenty 18%. In the whole game, fourteen worlds of the Present day: 9.1%, from −25 to +25. A quarter of the offer: 6.4%, with 45% losing. A small piece, nothing asked: −3.6%.
- **If it carries**, a holder who did not say yes keeps the old bonds (`Bond.stub`). They stay unpaid for a year and are then bought in for cash at three cents more than the others got. *The first design had the town go on paying them while a cap held their price down:* an old 5% coupon at 46 cents is a better bond than anything else in the market, and holding out would have paid. Scattered holdouts are taken to have come along. A finished exchange is never followed by a petition, so section 946 has nothing to do here.
- **If it fails**: *yes* and *evaluate* file in 5 days; *ask* files in 15 (45 in Kentucky, whose officers read a plan first, and for Trophy Club's utility district in Texas, whose commission gives 30 days' notice) if the state agrees (chance .75, drawn and announced at once: "The state agrees", "The state does not"); *none*, *never* and a refusal go to **no court**.

**Until chapter 9 exists (step 1)** every issuer that runs out goes straight here: all of its bonds but those in escrow stop, the end of the talks is drawn and printed the same day, `Case.stage` is `'nocourt'`, and at the end one new issue of 25 years replaces them all, in the amount that makes it worth what each class agreed. (Step 2 has replaced this; a case begun that way still runs to its end.) The page says that nothing has been filed and that no creditor can file, which is so in every state, and says on its Law tab who could. A case begun this way runs to its end under later builds.

**No court** (status 5): a refusal, Georgia, Illinois, or a dismissal. Holders of unlimited-tax bonds ask a state court to order a levy (mandamus), the state may intercept aid, the rest wait 260 to 520 days (300 to 560 after a dismissal) for terms at `est ×` 1.10 for ULT, 1.00 for REV and STX, .90 for others, within 10%.
**Nobody can bind him to them** (section 903(1)). If he holds any, the terms are put to him for twenty days, and he takes the new bonds or keeps the old ones; silence keeps them. With a third of a class he may first bargain over it, as in an offer. If what stays out is over a tenth of all that is owed, the talks go on, once, for 130 to 260 days more; the second time the issuer settles with whoever will. Whoever kept his bonds is bought in a year later at three cents more, like a holdout from an exchange. *In the first build every bond was exchanged on the day, his as well, with nobody asked.* If he holds none the terms are carried out the day they are reached.

**`muni.direct {is}`**: a holder of 25% of an authority's bonds may direct the trustee, with an indemnity of $0.3m + 0.1% of the issue, to enforce the rate covenant when `dn < 1.20` and room is left. Answer in 60 days, chance .55; granted, `adj` rises by half of what restores 1.20. While it is pending the price counts half of that chance (c = .64) and he may not trade the issuer. Once
an issuer in three years. For ULT in *no court*, the same action asks for a levy: chance .25 that a third of the claim is paid at par now, and otherwise nothing. Half of that chance is in the price from the day it is asked for. (At .5 the asking alone earned about 7% in two months; at .25 it earns 2.4%, which is what waiting earns.)

## 9. Chapter 9

`js/engine/c9.js`. The page opens with what is not there: no involuntary petition (303 is not in 901(a)), no trustee, examiner, conversion or liquidation, and no creditor's plan. The court may not touch the town's property, revenues or government unless it consents (904).

### Who gets what: `estimate(S, is)`
Classes are the bonds by pledge, PEN (the unfunded pension, `L(1 − pf)·rev`) and GUC (half a year's revenue: retiree health, vendors, suits). Strength λ: PEN .90, ULT .75, LT .42, COP .40, POB .25, GUC .15. What the town can pay on old promises: `PV = .115·rev·clamp(act, .7, 1.1)·A(6%, 30)`. A class with a statutory lien comes off the
top at par. `θ = clamp(PV/Σλ·claim, .35, 1.3)`; estimate `clamp(λθ·view, .03, 1)`. STX: `.86·clamp(act, .6, 1.1)` from its own stream. A revenue class: `net revenue·.93·A(6.2%, 30)/claim`, at most 1, whatever the town's trouble (902(2), 928), and nothing from the town for the rest (927). `view` is 1 until the town files its long-range forecast with the plan: then
e^(.20z − .02), drawn and published that day.

| Cents, on the opening figures | LT | ULT | COP | POB | Pensions | Others |
|---|---|---|---|---|---|---|
| Harrisburg | 43 | - | 41 | - | 93 | 16 |
| Detroit | 38 | 69 | 37 | 23 | 82 | 14 |
| Springfield, Ohio | 43 | - | 41 | - | 92 | 15 |

Pensions come out ahead of most unsecured bonds, for the reason they do in life: a judge lets them, up to a point. (In *Detroit* the unlimited-tax bonds, at about 74 cents, did better than the pensions.)

### The calendar: `STAGES`
| Stage | Days | What happens |
|---|---|---|
| Petition | day 0 | Stay under 362(a) and 922(a), which also covers officers and inhabitants. No interest accrues on unsecured claims. **Special revenues:** announced that day. In Alabama the system goes on paying net revenues over (*In re Jefferson County*, 474 B.R. 228 (Bankr. N.D. Ala. 2012): the stay does not bar it, whoever holds them). In Rhode Island and Puerto Rico, which are in the First Circuit, the debtor may stop: *Assured Guaranty Corp. v. FOMB*, 919 F.3d 121 (1st Cir. 2019), says that 922(d) permits and does not command. In Puerto Rico it does stop, as it did in 2017. In Rhode Island it goes on with chance .5, the game's number (`Q.flow`); Providence, the one issuer there, has no such bonds, so nothing meets this yet. Elsewhere the page says the point is open, and the town goes on paying with chance .8. While it does, a holder is paid his coupon as far as net revenue covers it. A **statutory lien** survives (552(a) reaches only liens by agreement) but its holder is stayed and paid late. A pledge of ordinary revenues made by agreement stops at the petition, except for proceeds of what was there before (552(b)): *City of Chester v. PHCC LLC*, Nos. 24-3144, 24-3145 (3d Cir. July 17, 2026). A sales tax is special revenue only if levied for a project, 902(2)(E), or set aside by statute, and the page of each issuer that has one says which |
| Objections close | 40 | 921(c), (d) |
| Eligibility | 85 to 130 | Order for relief (921(d)), or dismissal (921(c)) and "no court" |
| Committee | +10 | Below |
| Plan | +65 to 100 | Only the debtor may file one (941). The forecast. Offers `.92·est` to unsecured classes, `est` to secured ones and pensions |
| Bargaining | 40 | Each class without a holder over a third of its ballots settles with chance .5 at 6% more; one that a trust or fund blocks, with chance .35 at 1.08 of the estimate. Disclosure statement approved (1125) |
| Ballots | 20 | 28 days' notice (Rule 2002(b)) |
| Confirmation hearing | 0 | The judge goes down 943(b) and says which rows the plan does not pass |
| Modified plan | 50, if needed | 942. Each class that said no gets half the way from its offer to its limit, and votes again; one that said yes is taken to go on doing so (1127(d)) |
| Ruling | | 943(b), or **dismissal: the court shall dismiss if confirmation is refused (930(b))**. In .15 of second refusals the judge gives time for one more (930(a)(5) contemplates it): each class that said no is offered its limit, 65 days, new ballots, a third hearing (`c.leave`). There is no fourth. *It used to be confirmed the same day, by letter, while the wire said that it was refused* |
| Effective | 40; 15 after a modified plan | 944. New bonds; or none, for a class paid in full: its rights are left alone, what it missed is paid (`Bond.miss`), and so it is not impaired and has no ballot (1124, 1126(f)). A California holder keeps his unlimited tax and his lien |

Measured: an exchange takes 25 days, a confirmed plan 146 to 378 from the start of the trouble (middle 314), a case that ends without a court up to 830. **Eligibility is short of certain**, section 109(c):

| | In the engine |
|---|---|
| (1), (2) a municipality, specifically authorised | From `LAW`. Met, or there is no petition. Not open to objection in the game: every *yes* and signed *ask* above rests on a statute that says so |
| (3) insolvent, 101(32)(C): not paying, or unable to pay as debts fall due | `.98`, less what an objection takes off. *Bridgeport* looked at the current fiscal year, and at the next only on an adopted budget; *Stockton*, 493 B.R. at 788, says that this is not a rule for all cases |
| (4) desires to effect a plan | .99 |
| (5) agreed with a majority of each class to be impaired; or negotiated in good faith and failed; or could not practicably; or feared a preference | .985 if holders of half of what was asked had said yes to the offer that failed (`c.got`); .88 after another; .75 without one. An exchange is not a plan, so it is strong evidence and not the whole of (5)(A) |
| and the petition was filed in good faith, 921(c) | Counted in (5) |

### What a holder can do
- **`c9.object {case, ground}`**: ground `insolvent` or `faith` before day 40, or a 943(b) row at confirmation, for anybody who holds a bond (sections 1109(b), 1128(b), 921(c)). Takes .12 off that chance for a holder of 10% of a class or a committee, and in proportion for a smaller one, down to a tenth of it. $0.4m. The sheet shows what winning is worth: dismissal pays nobody, and sends LT, COP and POB to `.90·est` a year later. It is a threat more than a remedy.
- **`c9.offer {case, cls, x}`**: ask for x cents. 10% of the class; three tries at $0.15m; from the day the plan is filed until ballots go out. The town's limit is
  `lim = off + (min(1, 1.35·est) − off)·(.30 + .60(1 − pc))` for a class he can block (over a third of the amount that will vote) and `off + .05·est` for one he cannot; `pc` is the chance of confirming over the class's dissent. An authority has one class, and if it says no 1129(a)(10) cannot be met, so `pc` is 0: a veto. But a system cannot promise more than it can charge, so for a secured class 1.35 is 1.12. Odds shown and used: `1/(1 + e^((x − lim)/.02))`. A yes binds him, and
  whoever buys from him, to vote for the plan, and everybody in the class gets it. Such a promise, before a disclosure statement is approved, is contested (1125(b); *In re Indianapolis Downs*, 486 B.R. 286 (Bankr. D. Del. 2013), allowed one), and the sheet says so.
- **`c9.seat {case, yes}`**: the committee, below.
- **`c9.vote {case, cls, yes}`**: two thirds in amount and more than half in number of the claims voting (1126(c)). Dispersed holders turn out at .5; a fund votes yes with logit `12(off/est − .97)`; the insurer votes the bonds it is paying on, and votes yes at .95 of the estimate. (An acceptance given before the petition may count under 1126(b), if the disclosure was adequate; section 946 counts the claims of those who took part in an exchange that *happened*. The game takes the vote again.) So a fifth of a class is often a third
  of the ballots, and the page counts it that way. Both outcomes are on the sheet in dollars: the plan as it stands, and the plan refused.

### The committee
Sections 1102 and 1103 come in through 901(a). But 1102(a)(1) speaks of "the order for relief **under chapter 11 of this title**", and both published decisions found read that as it stands and hold that it gives the United States trustee no power to appoint in chapter 9: *In re City of Detroit*, 519 B.R. 673 (Bankr. E.D. Mich. 2014), and *In re Coalinga Regional Medical Center*, 608 B.R. 746 (Bankr. E.D. Cal. 2019).
The Justice Department goes on telling its trustees to seek one. *Detroit* said that 1102(a)(2) is the trustee's only route in chapter 9, and approved the retirees' committee that the court had ordered under it. In *Coalinga* a motion under (a)(2) was pending and was put off. In neither case did anybody dispute that (a)(2) applies: on request, the court may order a committee if it is necessary to assure adequate representation. *Detroit* and *Chester* ordered retirees' committees before the order for relief, while *Stockton*, 493 B.R. at 794, says in passing "only after"; the game waits for the order. *So a seat is asked for by motion, and the first design's appointment, vacated one time in four, is gone.*

Between the order for relief and the plan, a holder of 8% of an unsecured class, or of 5% of all unsecured claims other than pensions, may move (`c9.seat`, $0.15m). He has a letter about it ten days after the order, with eight days to answer it; the page offers it all the time. The court rules in twenty days, with the chance the sheet shows: `clamp(.6 − .5·share of the unsecured bonds in named hands, his included, .15, .6)`. The more of the claims are held by people who can look after themselves, the less a committee is needed.
**In Title III** the trustee appoints one, as he did for the Commonwealth in June 2017: section 301 of PROMESA (48 U.S.C. 2161(a)) brings 1102 in, and filing is the order for relief. There he takes the seat without a motion, and the court may award the committee's lawyers their fees (48 U.S.C. 2176, read as text).
**A seat gives** the treatment of a blocking holder in every unsecured class at once, because dispersed holders follow the committee's letter (`c9.vote` with class UCC); one free objection at confirmation, unless it has settled; one try more. He then bargains for one figure (`c9.offer`, class UCC), cents over the plan in proportion to each class's estimate, against the claim-weighted limit. **A settlement binds what the committee does,** its letter and its free brief, and nobody's ballot: each member votes his own claim as he likes (1126(a)).
**It costs** all trading in the issuer until the effective date, a dismissal, or 20 days after he resigns; and terms for himself alone ("You are here for the vendors too").
**Fees.** 327 to 331 are not in 901(a). *In re County of Orange*, 179 B.R. 195 (Bankr. C.D. Cal. 1995), held that the court cannot order a town to pay a committee's lawyers while the case runs (200), and took their fees to be an expense of the case, which a plan must pay when it takes effect (199; 943(b)(5)). That part is reasoning, since the county had agreed to pay, and it can be argued, because section 330 does not apply. Towns often agree to pay as they go, and then 943(b)(3) applies: it must be disclosed and reasonable. The town agrees in half of cases (drawn with the appointment); otherwise his share is $0.4m, written down as `c.ucc.paid`.
**When a plan is confirmed the committee asks for it back.** It is allowed with chance .7 (`Q.back`, the game's number), drawn with the confirmation, written down as `c.ucc.back` and paid on the day the plan takes effect. On dismissal nothing comes back. Whoever has resigned is still repaid, because the claim is the committee's. A save from before this has `pays: 0` and no `paid`, and is read as having paid. The letters, the sheet, the page of the case and the docket say all of it.
The wording follows `formCommittee` in `ch11.js`; none of its engine is used.

### Section 943(b), row by row: `rows(S, c)`
| Row | In the engine |
|---|---|
| (1), 1129(a)(2), (3), (6) | Complies with title 11, proposed in good faith, rates approved. Met; listed |
| (1), 1129(a)(8), or 1129(b)(1) without it | Classes that said no go to the next rows |
| (1), 1129(a)(10) | One impaired class has accepted. Otherwise fails; where nothing is impaired it is met. Pensioners and the rest are taken to accept what they are offered, so only an authority, which has one class, can fail it |
| 1129(b)(1) unfair discrimination | For each bond class that said no: passes with `pc = clamp(1.05 − 1.5·max(0, PEN − off − .10), .15, .9)`; after a modification `min(.95, pc + .35)`. In *Detroit*, 524 B.R. 147 (Bankr. E.D. Mich. 2014), the bond classes had settled, and two classes of other creditors that voted no were crammed down |
| 1129(b)(2)(A) | A dissenting secured class must keep its lien and get its value: more than 3 points short fails |
| 1129(b)(2)(B) | There is no equity to wipe out. Fair and equitable means what the town can reasonably be made to pay (*Fano v. Newport Heights Irrigation Dist.*, 114 F.2d 563 (9th Cir. 1940), where the holder of nearly nine tenths, a federal agency refinancing the district, had accepted, and the court of appeals still reversed, because nobody had shown why taxes could not be raised): sure to pass well above `Σoff·claim = .85·PV`, a toss three points above it, sure to fail below |
| (2) | Complies with chapter 9. Met |
| (3) | Every fee disclosed and reasonable. The sum is printed |
| (4) | Not prohibited by law |
| (5) | 507(a)(2) claims in cash on the effective date. What a member paid the committee's lawyers is asked for here |
| (6) | Approvals and votes that other law requires. The section lets a plan be conditioned on them, so it is always met, and there is no election to draw. In Kentucky the two officers approve each change (KRS 66.400) |
| (7) best interests, feasible | Better than dismissal and a race to the levy, which is *not* chapter 7: `Σoff·claim ≥ .9 ×` the no-court figure, with the same soft edge. Feasible: `1.02 − 2.5·max(0, .95 − act)`, between .6 and .995, because the reserves after a plan are the same in every plan |
| Not here | 1129(a)(7), (a)(11), 1113, 1114, 1121 are not in 901(a). Labour contracts go under *Bildisco*, 465 U.S. 513 (1984). A pension is a contract that can be impaired (*Detroit*, 504 B.R. 97; *In re City of Stockton*, 526 B.R. 35 (Bankr. E.D. Cal. 2015)) |

**Effect** (944): each class gets new 25-year limited-tax bonds (an authority, new revenue bonds) priced by section 6 so that their value is the plan's, except a class that is left as it was; reserves 8% of revenue (an authority 40%), `fx` at most .17, `dsc` 1.35, `adj` 0, `room` .06, `pf` at least .6, status 6.
**Said out loud on the page:** a lease behind a certificate of participation is not open to assumption, rejection or a cap merely because it ends when nobody appropriates the rent (929); a payment to a bondholder on a bond before the petition is not a preference (926(b)); if the town will not bring an avoidance action a trustee can be appointed for that alone (926(a)). Left for step 3, when works can be closed: a creditor whose own company shut them may be asked why his claim should not stand behind the others (510(c), which subordinates and does not reduce).
**The County's case.** The Alabama statute covers a county and some kinds of authority, and the sewers are neither: Jefferson County files, about the system's debt, and the City for the Charlotte airport. The page says so, and that the owner goes on paying its own bonds, which section 904 leaves to it.

## 10. Puerto Rico

Section 101(52) makes it a State except for deciding who may be a debtor under chapter 9, so it can neither file nor authorise its corporations to, and section 903(1) stops it writing its own law (*Puerto Rico v. Franklin California Tax-Free Trust*, 579 U.S. 115 (2016)). PROMESA (Pub. L. 114-187, 48 U.S.C. 2101 and following) is in force on day one. A new trouble is a new proceeding, `kind:'t3'`:
- **The offer is a Title VI modification** (48 U.S.C. 2231(j), (m)). It needs two thirds in amount of those voting **and** a majority of all principal outstanding, in every pool of the issuer; then the Board certifies and the District Court is asked for its order, twenty days (`c.won`), and the new bonds go out with it and not before. It binds everybody, holdouts included, except that a dissenting secured holder keeps his lien or gets its value. The issuers here have one pool each. Scattered holders turn out at `N(.575, .10)` and 85% of those vote yes; it carries if turnout reaches `max((.5 − g)/(.85r), (2h/3 − g/3)/(r(.85 − 2/3)))`, r being what is neither his yes (g) nor his no (h). About 45% if he does nothing. Staying at home can defeat it, and the docket says when it did.
- **Otherwise Title III.** The Board alone files and proposes (2162, 2164, 2172). It must first certify a restructuring by five votes, after finding good-faith efforts to agree (2146), hence fifteen days. There is no test of insolvency, and filing is itself the order for relief, so there is no eligibility stage: the plan is due 150 to 230 days after the petition. (An objection to the petition can be heard after 120 days; the game has none.) Interest and special revenues stop. No court order may interfere with its property or government without the Board's consent, or the plan's (2165). Committee, bargaining and ballots as in section 9.
- **Confirmation under 2174(b)** in place of 943(b), all seven tests listed on the page: title 11 as brought in; PROMESA; lawful to carry out; expenses of the case paid in cash; approvals obtained or made a condition; feasible and in the best interests of creditors, the court weighing whether remedies outside bankruptcy would recover more; consistent with the certified fiscal plan. Section 930 comes in whole after the first 120 days (2161(a)), so a refused plan is dismissed as in section 9, and a plan that falls short is modified first.

The codex gives the history: a plan for the Commonwealth's own debt was confirmed in January 2022, and the power authority has been in Title III since 2017. The power authority is not in the game, because its case is not over. The page of the two issuers in the game says "This case is the game's invention."

## 11. Company and town

`js/engine/town.js`. **Law.** Municipal bonds are exempt from registration, not from fraud: section 10(b) and Rule 10b-5 cover any security. The MSRB's rules bind dealers, who must charge a fair price (Rule G-30), and not him. Whether trading on *his own* plan to close a works is fraud can be argued: he owes the bondholders no duty, but the plan belongs to the company, and
using it behind the company's back may be misappropriation (*United States v. O'Hagan*, 521 U.S. 642 (1997): the one deceived is the source, not the buyer), as may trading after agreeing to keep a town's talks quiet (Rule 10b5-2). The codex says it can be argued. The game has the holders sue and the staff read tapes.

**The local bill** is shown and never charged, because it is already in the company's margin: `bill = min(.35·w·t.rev, .008·division revenue, .25·the division's trailing EBITDA)`; none for a company under two years old or a division under $50m of revenue. `t` is always a city or county, never a State, a school or an authority.

| Action, all with a pure preview | Does | Refuses |
|---|---|---|
| `town.ask {co}`. Shows the saving, the promise, odds, the town's balance and bonds, his holding | Half the property tax on the **next four quarters' capital spending** as it is booked (`q.capex`), for ten years: `amt = min(.01·spending, bill/2)` a year, paid each quarter from `t.res` to the company (`cash 'ops'`, `qx.one`). Odds `clamp(.45 + 1.2w + (s ≥ 12 ? .1 : 0) − .1·(abatements running there), .2, .85)`, drawn 10 days later; his trading in the town is locked till then. Jobs (`a`) under 95% of the promise at a year's end: it stops and three years' worth comes back | No bill; `mg.capex < 1` ("They would like to see some capital first"); chapter 11; company up for sale (`S.flags.sales`, or a process in `S.pv?.live`); **an abatement running, or a refusal within five years, for any company of the group in the same state** ("Ohio gave the group terms in 2027. Ask again when they run out") |
| `town.close {co, sg}`. Shows cost and saving, the town's revenue and bonds after, his exposure, the claim if he traded | A year of a full cost programme at once, by the company engine's own functions: overheads `fat·e^(−1.1)`; cost 1.25 × what `cutBill` would have charged; quality `−wound(fat)`; revenue `−1.8%`; none of the programme's squeeze. Works' activity × .25. WARN notice (29 U.S.C. 2101, 60 calendar days). Ends with `H.onClosure?.(S, co, seg, dRev)`, by which `priv.js` puts the lost sales back into an earn-out and calls a withdrawal liability. News, marks and towns in the same call | No works in the atlas; chapter 11; notice already given; five years since the last; an abatement within a year unless repaid |

A closing is therefore never better than the cost programme he already has (test). Nothing else is charged or saved. **What he already does counts without new buttons**: cost programmes, sales, spin-offs, liquidation, chapter 11 and takeovers all move `a` through `works()`. A buyer of the company takes the abatement and the promise with it.

**Size**, measured, on the day:

| | Works | Now | Jobs −10% | In chapter 11 | Works closed |
|---|---|---|---|---|---|
| Detroit LT 12y | 24% | 92 | 89 | 87 | 44 |
| Springfield LT 14y | 22% | 93 | 91 | 89 | 46 |
| St. Joseph COP | 24% | 103 | 103 | 102 | 81 |
| Savannah ULT 17y | 14% | 100 | 100 | 100 | 97 |
| Charlotte ULT 17y | 7% | 103 | 103 | 103 | 103 |
| Charlotte airport 22y | 45% | 100 | 98 | 96 | 35 |

Six per cent more jobs adds 0 to 2 points. Harm is quick and help is slow, so nothing is made by helping.

**`after(S, is, dv)`**, from `town.*`, `muni.direct` and `mark` when a company under his control moved an issuer by over a point: for each trade of his in `M.tr` within 65 days on the side that gained, gain g. If Σg > .02: `addHeat` with the points formula of `reviewTrades` at severity .7; a line in `susp` (name the issuer, `co` null; `court.js` line 213 prints `r.name` and
links only if `r.co`); `fileSuit({kind:'claim', plf:'ST', who:'Holders who bought', dft:'P', amt:3g, merit:.55, title})`. Expected cost 1.1g besides fees and heat.
**An employer he does not run.** A creditor who petitions against Delavan (section 303 of the Code) knows his own mind and nobody else's: he owes neither the company nor the town a duty, and trading on one's own intention is not misappropriation. So nobody sues him for it. The door is shut by arithmetic: he cannot be short, a petition moves the largest town by about five points and most by one, and two dealers, the size of the order and the cost of the petition take that. A test buys and sells round forty petitions and wants no profit on average.

## 12. Who else is there

*Built:* the trust and one of the three funds arrive with the petition itself, the fund in three cases of five.
**Funds**, in `Bond.h` only (their `ents[..].port` is not touched, because the old engine reads it): F13 holds 11% of everything over s 6 and sells a tenth of it in each week with `fl < −3`; F15 holds 14% of long good bonds, never sells, and takes a plan at 90% of the estimate; F06, F07 and F10 buy 5 to 20% of a class under 55 in the month after a petition and hold out for 1.1.
**Rivals:** in each case, chance .5, the family trust of Ambrose Kettlewell or Wilhelmina Prokopchuk takes 15 to 34% of one class the day after the petition, refuses the first plan and settles at 1.08 of the estimate. It is a name in the register, with no purse and no place in the league table: money from the raiders' accounts would change what they bid for, and so every world.
**Refunding.** What matures or is called is replaced the same day by a new bond of the same pledge at par (coupon to the nearest eighth, 20 years, ten-year call), on offer at the screen price like any other. There is no order period.

## 13. Changes by file

| File, function | Change |
|---|---|
| `engine/index.js` | import and register `muni` last, after career; it merges the actions of `c9.js` and `town.js` |
| `engine/muni.js` (new, ~420 lines) | `ensure`, `own(S, f)`, `rnd` on M, `works`, `score`, `price`, `aaa`, `mark`, `view(V)`, `basis`, `previewMuni`, `tradeMuni`; `daily`, `weekly`, `quarterly`, `yearly`; chained `H.after`; actions `muni.trade`, `muni.direct` |
| `engine/c9.js` (~380; in step 1 only `openCase`, `cases` and the talks. It imports `muni.js` and is imported by it, for functions called at play and not while loading) | `openCase`, `STAGES`, `cases`, `estimate`, `chance`, `lim`, `pc`, `rows`, `ballots`, `closeCase`; `previewTender`, `previewObject`, `previewOffer`, `previewSeat`, `previewVote`; actions `muni.tender`, `c9.object`, `c9.offer`, `c9.seat`, `c9.vote` |
| `engine/town.js` (~130), `data/munis.js` (~280) | section 11, section 3 |
| `engine/ledger.js` | four functions, `income` kind `'ex'`, `audit` |
| `engine/hooks.js` | `H.sellMuni(S, id, q)`, `H.muniReq(S, b)`: market.js may not import muni.js |
| `engine/market.js` | `account`: `muni` = Σ q·px into `equity`, its requirement into `req`, returned as a field. `buyingPower`: a branch on `asset.pl`. `liquidate`: munis after bonds, dearest first. `carryDaily`: the share in section 7, P only, before the line that books `tax.ord`. `settleTax`: none, `M.ex` rolls over in `muni.yearly` |
| `engine/company.js` | none; `town.js` imports `fatOf`, `wound`, `cutBill`, `OVERHEAD`. `test/doors.test.mjs` lists the new write to quality and overheads |
| `valuation.js portMV`, `manage.js`, `corp.js` (the private half teaches its `rename` the three places where M names a company; no function may walk the whole of M changing `ST`, which is a holder here), `ch11.js`, `group.js`, `ai.js`, `events.js`, `deals.js`, `derivs.js`, `macro.js`, `sim.js`, `state.js`, `lmt.js`, `legal.js` | none: companies do not hold them |
| `engine/career.js` `facts`, `GOALS`, `ACHIEVEMENTS`, `advice` | section 14. The craft score goes on dividing by 15 missions and 52 distinctions, so nobody's grade falls because the game grew; the private half changes the same line to the same text |
| `analytics/forecast.js` | `shockView`: `V.muni = view(V)` beside `markGovs`, `rho` shifted .0006 per .1 of log credit (`viewAt` leaves it: only companies are valued there). `portIncome`: exempt interest in a field of its own, left out of projected tax. `simBook`: a loop over `P.muni`: `pather` in muni.js, score and price at the path's macro; from s 8 each path draws a stop date from its own hash with cumulative chance `1 − exp(−1.1·LAM·(1 − e^(−t/1.5)))`, then the estimate |
| `analytics/risk.js` | `marks`, `durOf`, `liquidity`, `exposures` (`cls.muni`, `fi`, `cs01`, `byRating`): one line each; `marginBreak` follows from `account(view)` |
| `analytics/reports.js` | `positions` (kind Municipal), `portfolio` (window from `b.w`), `taxReport` (rows *Exempt interest*, *Margin interest not deducted*, discount that will be ordinary); `bond` accepts a municipal id; one new report, `munis`: an issuer, its flow of funds and who gets what |
| UI | new `screens/munis.js`, id `munis`, nav "Munis", icon `bank`. `screens/index.js` NAV Markets, and `FOLD`, which on a phone puts Swaps behind Options so that the row stays one line (docs/EXPANSION.md, section 3); `desk.js` `holdings` and `tot`, and the wire; `credit.js` *mine* and a door from Treasuries; `lab.js` `fpBook`, `holds`, chooser; `reports.js` `holdsAny`, chooser; `news.js`, `company.js`, `parts.js wire`: merge `M.news`, with `M.nid` in the key of whatever is remembered, since `S.nid` does not move; `inbox.js` previews of the new acts; `rivals.js` funds; `company.js` overview "Works in"; `empire.js` card "The town"; `court.js` chip *Towns*; `app.js` `nameOfPage`, search ("municipal" must find it). **An issuer's id is never looked up in `S.cos`:** `newTicker` can give a company DET or TOL, so `subject` and `nameOfPage` ask first which page it is, and news of `M.news` carries `is`, not `cos`; `links.js` `names`, `subject`, `ways`, `NEXT`; `over.js` best and worst |

**Actions of `muni.js` and `c9.js`, and what each refuses**

| Action | Refuses |
|---|---|
| `muni.trade {b, face}` | a company ("The board's policy for idle cash is bills. At a 25% rate an exempt bond pays it less than a Treasury does"); a short sale; more than is on offer; buying power; a lock: committee seat, terms under discussion (10 days from the ask or until answered), a direction or an abatement pending; a bond pledged to an offer until it closes |
| `muni.direct {is}` | under 25%; `dn ≥ 1.20` and nothing in arrears; no room left ("The consultant has been. There is nothing left to raise"); inside three years; one pending |
| `muni.tender {case, cls, yes}` | nothing held; closed. Default at the deadline: no |
| `c9.offer {case, cls, x}` | under 20% of what is asked (offer) or 10% of the class (plan); no tries; ballots out; x under the plan or over par; one class alone when he has a seat; cash for counsel |
| `c9.object {case, ground}` | under 10%; after the deadline; twice on one ground; a ground his own agreement gave up |
| `c9.seat {case, yes}` | not invited; after eight days |
| `c9.vote {case, cls, yes}` | nothing held at the record date (the day ballots go out); against his own agreement |

Every one returns a sentence: "Bought $20.0m of State of Georgia 4.50% of 2045 at 111.68, to yield 3.02% to the call in 2034, worth 4.79% to somebody taxed as you are."

## 14. Words

**News**, own array, two templates at least each, `if:` conditions as in newsdesk.js, importance in brackets: `m_downgrade`, `m_upgrade` (0-1), `m_accounts` (1), `m_oversight` (2), `m_stateloan` (1), `m_stop` (3), `m_offer`, `m_offer_fail`, `m_offer_done` (2), `m_ask_yes`, `m_ask_no` (2), `m_file` (3; facts: auth, kind), `m_eligible`, `m_dismissed` (2), `m_committee`, `m_nocomm` (1; the motion refused), `m_plan` (2),
`m_settle` (1), `m_rows` (2; which row), `m_confirm`, `m_leave`, `m_refused` (3), `m_levy`, `m_direct` (1), `m_out` (2), `m_nocourt` (2), `m_t3` (3), `m_abate` (1), `m_close` (2), `m_call` (0), `m_panic` (2), `m_ratio` (1), `m_insurer` (2), `m_insurer_dead` (3), `m_open` (2: the two cases already running, once).
Tone: "Springfield, Ohio eligible for chapter 9, court finds". "Harrisburg offers new bonds for old, and fewer of them". "Judge would confirm plan but for one row". "Exchange fails with 88% in favour of it".

**Letters**, written under `own`, only to a holder or to whoever runs the employer: the offer (default no); the petition and what it does to his class; the eligibility hearing; the seat; the plan; the town's answer; the judge's rows and the modified plan; the ballot; a refusal; the call notice; an insurer paying instead; 25% of an authority under its covenant; an abatement stopped; the margin interest not deducted, once, the first January.

**Missions**, ids `mu_after`, `mu_pledge` and `mu_third`, after the present fifteen and the two private ones: *Something the Treasury cannot have* (an exempt bond that leaves more after tax than the Treasury of its length); *Read the pledge* (open the line of payment of an issuer in trouble); *A third of the ballots* (hold it in a class in a case). **Distinctions,** ids beginning `mu_`: Coupon Clipper ($5m of exempt interest); Official Committee (serve to an effective date); Consensual
(a plan confirmed with every class accepting, one of them at your figure); Section 930(b) (refuse a plan and see the case dismissed; secret); Company Town (run an employer of a fifth of a place); Pillar of the Community (five years of a promise kept).

**Codex**, new category "Municipal debt", entries in `js/data/codex-muni.js`; the entry `simplifications` gains "Places are real, and their finances are invented". The point of each, with its section: municipal bond, tax exemption (103), taxable-equivalent yield, municipal ratio, in-state exemption, general obligation, limited tax, revenue bond, special revenues (902(2), 922(d), 928; the First Circuit), flow of funds, rate covenant, additional bonds test, debt service reserve, certificate of participation (929), pension
obligation bond (148), private activity and conduit bonds (141 to 147; not in the game), pre-refunded bond (149(d): since 2018 only with taxable bonds), bond insurance, market discount and the ¼-point line (1276, 1278), bond premium (171), interest to carry exempts (265(a)(2)), odd lot, evaluated price, Rule 10b-5 and towns, abatement and note 14 (GASB Statement 77), WARN notice, control board, mandamus, chapter 9,
state authority (109(c)(2), with the table), eligibility, municipal insolvency (101(32)(C)), section 904, state power (903), plan of adjustment (941, 943), cramdown in chapter 9, best interests in chapter 9, refusal and dismissal (930(b)), committee in chapter 9, pensions in chapter 9, statutory lien (Central Falls), pledge cut off by 552 (Chester), PROMESA, Title VI. **History:** Orange County 1994, Vallejo 2008,
Jefferson County 2011, Central Falls 2011, Harrisburg 2011, Stockton 2012, Detroit 2013, Puerto Rico, Chester 2022. Rewrite any entry that says a plan always meets 1129(a)(7). First line of the category: "Law as it stands today, in every year you can play. Real places, invented finances."

## 15. Randomness, old saves, what cannot be inferred

- **Streams.** `M.rng = hash(S.seed + '|muni|' + scenario)`. When shared code must run (`fileSuit`, `inbox`, `addHeat`), `own(S, f)` lends it M's `rng` and `nid` and takes them back in a `finally`. Ids start at 7,000,000, because `legal.js noise` hashes a suit's id and one extra `uid(S)` would change a judge. The private companies have 5,000,000, and letters of both lie in one inbox, where `inbox.answer` finds them by number.
- **Exactness, measured:** 330 days of the real engine with the scratch model beside it and without are the same string of JSON. The module keeps that while it writes nothing outside `S.muni` until the player acts. Its news stays in `M.news`, because `S.news` is capped at 900 and feeds the paper. **Not exact:** once he buys, his cash, tax and margin; once he closes a works or is granted terms, that company; letters then in
  `S.inbox`. Nothing else.
- **Old saves.** `G.start`, through which every game passes, new or loaded, calls `ensure(S)` before the first paint and after `open(S)` of the private register, some of whose companies are employers here; a game run without the interface does it in the first `daily`. **Never while `S.flags.prologue` is set**: the prologue steps every module for a year, and would hand over a market whose two live cases were long finished. `ensure` opens M from the day's macro and companies as they are, marks it, and rebuilds the ten-year ratio from `S.hist`. A card on the desk for twenty days, shared with the private companies (docs/EXPANSION.md, section 3). `S.v` stays 1.
- **The two live cases.** *(Built in `c9.seed`.)* `ensure` also draws from `M.rng`: one of HBG, BRP, SPO, TOL *in court*, order for relief entered six days ago, plan due in 45 to 75 days, no committee yet; and one of JCS, SCN, MHD, SPO, TOL, HBG (not the first) *with an offer open* for 20 more days. Its reserves are put at −2% of revenue, its room at used, `x` down .05 (authority .03). An authority is also taken down, for good (`gl`), until it covers no more than .85 of its debt service. *Until the halves were joined it was not:* in half of all worlds the offer of the first day came from a system that covered what it owed, promised a hundred cents, traded at 72 to 82, and could hardly end anywhere but at par. `m_open` says that the places are real and both cases are the game's invention.
- **And the next three.** *(`NEXT_IN`.)* Three of DET, ROC, PVD, BRP, SPO, TOL, HBG, SAC, CPS, LKC open with nine tenths of their room used, 8% of revenue more going out than coming in, and reserves for .3 to 1, 1.2 to 2.5 and 2.5 to 4.5 years. It is on their pages, in their rating and in their price; whoever buys them loses 6% in the first year on average; and *In trouble* lists everybody with under two and a half years of money. A boom, a loan from the State or a tax can still save one. If
  M was made by a build without cases, `seeded` is unset and the next `daily` does it.
- **Hidden:** nothing but `M.rng`; and nothing hidden elsewhere is read (private employers, section 5). Every draw happens on the day it is published; odds shown are the odds used. `leak-world.mjs twist` also flips `M.rng`, and the round reads the new pages.
- **Speed**, measured: 0.4 to 0.5 ms a day beside an engine of 12 ms on the same machine, 4%; worst day 9 ms. Budget .6 ms.

## 16. Does work pay?

Measured with whole accounts: shares that earn the index, court paper bought on the loan they support at the broker's rate, at most 15% of the account in a class and 40% in all, interest not deducted, dealers and counsel paid, gains taxed. The worker buys during offers and before plans, asks for better terms with the odds of sections 8 and 9, and holds to the end. A few dozen worlds each, eight years (six after the flood).

*Mended since:* the first two cases no longer stand at four fifths of what they pay, and a third of a point a year of what follows was that gift. The quick world now gives a Partner −0.6, 1.2, 2.9 in the Present day, −1.5, 0.9, 3.4 in Binge, 0.1, 1.4, 2.9 in Junk and 0.5, 1.9, 3.6 after the flood, and the test's floor for the middle is .7 where it was 1. To buy a third of the ballots on the day the plan is filed, ask and hold makes 14% in 100 days, and one in thirty loses: that is the pay for the work.

| Points a year over the index | 5% | Middle | 95% | Worst year against it (middle world) |
|---|---|---|---|---|
| Partner, Present day | −0.1 | **1.4** | 3.9 | −4 |
| Partner, Binge / Junk | −0.3 / −1.1 | **1.4 / 1.2** | 3.4 / 2.7 | −3 / −5 |
| Partner, After the flood | 0.6 | **2.3** | 4.8 | −5 |
| Associate, Present day | −1.3 | **0.8** | 2.6 | −5 |
| Heir, Present day | −0.3 | **0.4** | 2.0 | −2 |
| Partner, buys and waits, asks for nothing | −0.2 | 0.2 | 0.7 | −1 |
| Partner, buys everything near default | −1.2 | −0.3 | 2.8 | −5 |

*In the whole game,* ten worlds in each start, the middle is 0.5 in the Present day, 0.8 in Binge, 1.5 in Junk and 3.4 after the flood, the best 1.6, 2.0, 4.5 and 5.5 (docs/BALANCE.md): fewer issuers stop paying there than in the quick world this table and the test come from.
A deal that is worked returns 34% in the middle on its cheque, one in ten loses, and six months pass. Buying at the petition and waiting: 14% a year in the middle, one in twenty −14%. *On the module as joined* (320 cases, a twentieth of every class, nothing asked for): Present day 17% in 359 days on average, 12% a year, one in twenty −18%; at the order for relief 11% in 200 days, one in twenty −22%. After the flood 21% and 27% a year. (Those are the first build's; section 6 has today's.) Buying on the announcement of an offer and taking it: −3% on average net of dealers, and refusing is no better.
An Heir is held back by the size of the classes, which is as it should be. The scratch model leaves out insurers, funds and trusts as bidders, the motion for a committee, and row by row failures other than 1129(b)(1); it gives the committee's seat on purchase. **The bands are targets for the module.** If the Partner's middle is under 1, raise the 1.14 in section 8, then the .30 in `lim`. If over 4, or the 95% world over 6, lower the .60 first. Leave the odds of default alone.

## 17. Doors, and how each is shut

| Door | Shut by |
|---|---|
| Yesterday's news | one pass after every other module and after every decision; closings, petitions and sales reprice in the same call |
| A standing first-day trade | half the covenant's raises are in the score; opening figures are jittered per world |
| Slicing | one tally per bond, for price and for what is on offer |
| Moving his own mark | marks do not hear his trades. A direction is priced at half its chance the day it is given, freezes his dealing, one per issuer in three years. Pledging to an offer raises `ch` and the price, and his bonds are locked till it closes |
| Harm a town, then buy; sell, then harm; buy, then help | no shorts or swaps; three times the gain and heat; 510(c); help is under 2 points |
| Abatement as a machine | only on spending really booked; capped by the company's own bill; one per state for the whole group; clawback; no start-ups. Worth 0.1 to 0.5% of a company, once in ten years |
| A closing as a machine | the engine's own cost programme at a worse price, once in five years |
| Premium losses; discount turned into capital gain | basis runs off; ordinary over the line |
| Deduct the loan, exempt the bond | every dollar of loan up to the value of his exempts is disallowed. On $1,000m of shares and $120m of exempts bought on the loan, the whole of that loan's interest |
| Financing | the table in section 7; more margin when credit is bad |
| Flat fees against a large position | counsel's costs are fixed, and so is the size of a class |
| Objection as a free option | costs, moves .12, and winning hurts the classes that can object |
| Blocking every case | a refused plan is dismissal, not a third offer |
| The offer | priced at `ch`; accepting or refusing after buying on the news earns less than the dealer takes |
| Free riding on a failed or finished exchange | 3 points on under 5% of the claims |
| Committee as an inside track | nothing is hidden; the seat locks trading and forbids terms for himself |
| Limits per ticket | only he can hold the bonds; town limits are per group and state |
| Fund flows | the strongest signal is worth about 1% over twenty days against a round trip of 0.7% or more |

## 18. Building it

Four steps, each playable, each committed with its tests green and the 508 old ones untouched. Before the first, merge the live branch (84983d6: no company can be listed as ST), which this tree does not have. Released as docs/EXPANSION.md section 8 has it: steps 1 and 2 together, then 3, then 4 but for the insurers' failure, which may wait for good.
Until step 3 the employers move the towns and nobody can move an employer on purpose, except by what the game allows already; so `after` belongs to step 1.

**1. The market.** `data/munis.js` with the law records, `muni.js`, ledger, audit, trade, tax, margin, `account`; market page, issuer, ticket; desk, tax report, risk, Lab; news; old saves. An issuer that runs out goes to *no court*. Tests, `test/muni.test.mjs`:
*Built.* `test/muni.test.mjs`, `test/muni-bands.test.mjs` (item 7, a minute by itself), `test/muni-ui.test.mjs`; `test/muni-lite.mjs` is the game's economy without the rest of the engine, `test/muni-world.mjs` one world in a process of its own; `test/fixtures/live-dec-2026.json.gz` the save. Measured on the module: 0.42 ms a day, 0.24 of it `mark`; 36 KB on the first day and 138 KB after 400 days.
1. Two worlds, 400 days, with the module and with it unregistered: equal after deleting `S.muni`. The same through `startGame`, after which `S.muni` does not exist until the next day. Once more with the private register beside it (`test/join.test.mjs`).
2. A save of the present release kept as a fixture: loads, `audit` empty, every price, cash and net worth the same before and after `ensure`, plays 260 days.
3. `audit` empty after 2,000 random municipal actions over three years in each scenario; every preview pure and equal to its action to 1e-9.
4. Slices: forty against one, buying, selling, there and back; no profit in a world without dice.
5. Tax: premium held to the call gives no loss; the ¼-point line on either side; margin share at a loan of half, one and three times the exempts; the overlay case above; a company refused.
6. Freshness: on the day an employer files, sells or is liquidated, by the engine or by him, the close contains it, and `mark` a second time changes nothing.
7. Bands of sections 6 and 7 within the 5 and 95% shown, over 24 worlds; levered good bonds lose in over 40% of Present-day years; the weakest four authorities' mean first year under 10% in each start (8 on twelve worlds; on these twenty-four the first build gave 9.1 and this one gives 8.9).
8. Data: every place is on a list of real ones and every employer's `hq` is that place or marked as works; every `LAW` record has auth, cite and sure; forbidden words (section 3); no quotation marks in a place's templates; "Real places, invented finances" on every new page, sheet and report.
9. Lab median for a held good bond within a point of the engine over a year; the risk report's dv01 against a re-price. Leak round with `M.rng` flipped; links, shell and sheets tests extended. Under .6 ms a day and 220 KB after ten years.

**2. Trouble.** `c9.js`: offers, chapter 9, Title VI and III, no court, the committee, `muni.direct`, the two live cases, funds and trusts, letters, case page, the codex on the law, with section 20 done first. Tests, `test/c9.test.mjs`, and `test/c9-holder.test.mjs` for what the attackers of the first release found:
1. Every stage reachable in every kind of state; no Georgia, Illinois, Colorado or Nevada issuer ever has a petition; a refused *ask* never files; States never stop; Puerto Rico never meets 109(c) or 943(b).
2. The actions that do not exist: 303, a trustee, conversion, a creditor's plan. A refused plan ends in dismissal, but for time for a third in .15.
3. The estimate adds up: Σ est·claim = PV within the clamps; a revenue class unmoved by PEN; pledges in order; California and Rhode Island ULT at par first.
4. Each row of 943(b) made to fail, and one accepting impaired class needed.
5. Ballots: 1126(c) by amount and number, turnout, a class with one voter, an insurer's votes.
6. Odds shown against outcomes within 5 points over 400 cases, for offers, terms, eligibility and confirmation.
7. Buying on an announcement and either answer: mean under 2%, for small holdings. A direction given and a round trip: no profit on average.
8. Committee: formed only after the order for relief, on a motion granted at the odds shown (in Title III by the trustee); every trade refused while seated; terms for one class refused.
9. Section 16 rerun on the module, 24 worlds: Partner's middle 1 to 4 points in each start, the 95% world under 6, the 5% world below the index in at least one.

*Built.* `js/engine/c9.js` (all of it), `js/ui/screens/towncase.js` (the case page and its sheets, which section 19 had put in `munis.js`), `test/c9.test.mjs` with its bench `c9-lab.mjs`, and `test/c9-work.test.mjs` with `c9-work.mjs` for item 9. Measured on the module:

| | |
|---|---|
| 1,100 offers and what followed: shown and happened | exchange 25% and 23; terms in it 50 and 54; eligible 87 and 85; terms in a plan 53 and 54; confirmed at once 73 and 72; in the end 98 and 99 |
| Bought on the announcement, 2% of the issue and 8% | accepted −1.1% and +1.1; refused −10% and −14 |
| The same with a quarter of what is asked, accepted | +6.5% in a month: his pledge is what makes it likelier, and it is work of a kind |
| A direction given, a round trip | −1.6%; a levy asked for, +2.4% in sixty days, of which waiting is 2.7 |
| Section 16, 24 worlds in each start: 5%, middle, 95% | Present day −0.1, **1.4**, 2.8; Binge −0.1, **1.3**, 3.1; Junk −0.1, **1.2**, 2.9; After the flood 0.5, **2.7**, 5.0 |
| Days from the start of the trouble to a plan carried out | up to 457; middle of all that end by offer or plan, 308 |

No constant of sections 8 and 9 had to be moved for the bands. Not built, and why: an objection to the petition in Title III; elections; 510(c), which waits for step 3; the insurer's ballots, which wait for insurers.

**3. Companies and towns.** `town.js`, `after`, the card, the abatement stream. Tests, `test/town.test.mjs`: ten shells spun off and ten towns asked: no profit; a closing never beats the cost programme over five years for 60 companies; closing reprices in the call; trade then close: expected claim over gain; locks; clawback; group and state limits survive a change of control; each way a works can change hands ends in the right place.

**4. Trimmings.** Insurers, missions, distinctions, the `munis` report, the paper's column. Each may be dropped without a hole. An insurer's failure reprices what it insures in the same call; one test. Then delete `tools/munical`.

## 19. Screens, on a phone

One file, `js/ui/screens/munis.js`, four views by param. Tables become cards with `m:` marks; tabs, chips and buttons wrap; every page ends in `related()`.
- **Munis.** Title "Municipal bonds", "Real places, invented finances." Board: ten-year exempt yield, worth taxed, Treasury left after tax, ratio with a one-year line. Tabs: *In trouble* (first when not empty), *Good*, *High yield*, *Yours*. A trouble card: place and stage; the class he could still buy a third of, and what it costs; estimate and price; next date. Another card: issuer and pledge; price; yield, worth taxed, rating,
  years, call. Chips by state and pledge. Badge: letters waiting.
- **Issuer.** Name, rating, line, status. First screenful: *Money in, money out* (two bars and the balance), *Lasts* ("about fourteen months at this rate"), its bonds with Trade. Tabs: **Line** (flow of funds for an authority; `capStack` of classes in cents for a town), **Employers** (share, trend, owner as a link), **Law** (may it file, under what, who is asked, lien, pensions), **Accounts**, **News**.
- **Ticket.** Slider and presets ($1m, $5m, a tenth of the issue, a third of the class). In order: price and cost; yield to worst and worth taxed; long rates up a point; tax on premium or discount; margin and the share of his loan's interest he may not deduct; share of the ballots. Warnings above the button.
- **Case.** *(`towncase.js`; found under Munis, on the issuer's page, in the letters and on Court.)* Stage in seven steps, next date. First screenful: his class: claim, offer, estimate, price, his ballots, and the one thing he can do now. Then classes, the 943(b) rows as a checklist with chances, what is not here, docket. Sheets for terms, objection, seat and vote, each with both outcomes in dollars, dismissal included. Also on Court under *Towns*.
- **The town**, a card on *Run it*, sheet with two choices: what the town loses, what the company gets, what happens to his own bonds. `confirmBox` for closing.

## 20. To read before the codex goes out

*Done in December 2026 as far as it could be: the federal statutes were read as text, five states' statutes in editions of 2022 and 2023, and everything else only as quoted. What could not be confirmed is off the pages: any reporter page for* Chester*, who gives Louisiana's consent, and chapter 118 in Ohio.*

*On 26 December 2026 the opinions were opened on CourtListener, in whole or at the pages relied on:* Orange *(179 B.R. 195),* Jefferson County *(474 B.R. 228),* Assured*,* Detroit *(504 B.R. 97, 519 B.R. 673, 524 B.R. 147),* Coalinga*,* Chester *(649 B.R. 633 and the Third Circuit),* Stockton *(493 B.R. 772, 526 B.R. 35),* Vallejo *(408 B.R. 280, 432 B.R. 262),* Bridgeport*,* Harrisburg*,* Fano*,* McDonough*,* Balzer *(95 So. 3d 1) and* Franklin *(579 U.S. 115). The pages were corrected by them, and a second reader has checked each. On 28 December 2026* O'Hagan*,* Indianapolis Downs *and the opening of the findings that confirmed the Commonwealth's plan (637 B.R. 223) were read too, in part, by one reader. That the Supreme Court declined to hear* Assured *is known from its docket as others report it. Nobody has run a citator.*

*As it stood before that:* no statute or opinion could be opened from the design session, only search results that quote them. Before step 2 ships somebody reads, once: 901(a) entire; 930(a)(5) and (b); 941 to 944; 48 U.S.C. 2161, 2174, 2231 (the count of votes); Rev. Proc. 72-18 sections 3 and 7; each statute marked A in section 3, for present wording, and each marked B, or its line is dropped; *Prichard*, *Bridgeport*, *Harrisburg*, *Orange County*,
*Stockton* and *Detroit* for the point cited; the *Chester* opinion, whose reporter page is not yet known; section 171, 1276 and 1278 on straight-line accrual; GASB 77; Rule 10b5-2. Search each fictional insurer's name against the world.

## 21. Considered and rejected

| | Why |
|---|---|
| Invented states and towns | Forbidden by the owner, and the law could not be right in them |
| Power authority of Puerto Rico | Its real case is open. The water system stands in |
| Cities of Tennessee, West Virginia, Virginia, Massachusetts, Iowa, Montana, Idaho | Their law could not be confirmed, or excludes the place (Montana, consolidated city-counties), or adds nothing to the regimes here |
| State income tax and home-state premium | No residence; tenths of a point |
| Conduit bonds for a company's works; alternative minimum tax | Most trades do not qualify (142(a)); a real state's volume cap needs its population; worth $0.3m a year. A small manufacturer may borrow up to $10m this way (section 144(a)), which would suit a private company and is the first thing to add later. A hospital owned for profit has no use of section 145 at all. Codex only |
| Order periods and a new-issue calendar | Teaches little, costs a tab and a letter a fortnight |
| Purses for the rivals' trusts | Two sets of books for one line on a card |
| A saving on the local bill when a works closes | The bill was never charged |
| Relocating a works to another town | The same as closing one, plus a subsidy auction to be exploited |
| Law that changes with the year of the game | The rest of the game does not do it |
| Tender option bonds, default swaps, shorts, companies as holders, variable-rate and bank-qualified bonds, a stadium for a team he owns | Section 1, or more screens than sense |
| `ch11.js` as the engine of chapter 9 | Section 1 |
