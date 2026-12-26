# Covenant Lite — design brief

A hostile-takeover and capital-structure simulator in the tradition of the great 1990s
DOS/Windows corporate-raider games. You start with a trust fund and a phone. You end, if you
are any good, with an empire, a lawsuit, and an obituary.

**Every company, person and fund is fictional**: no real companies, people, funds, courts' real judges, or brands.
Places are real. Private companies have their offices in real towns, and the municipal market is made of real states,
cities and authorities with invented finances, which every page of it says. Nothing is said of anybody who holds a real office.
Real legal/financial *concepts* (Section 363, sacred rights, J.Crew-style blockers as a term of
art, HSR, 13D) are fine in the Codex because that is what practitioners call them.

## Pillars
1. **One linked economy.** Macro -> industry -> segment cash flows -> enterprise value -> equity
   (as an option on EV) and debt (via default risk and a real recovery waterfall). If a company's
   crude bill doubles, its margin falls, its spread widens, its puts pay, its CDS pays, and its
   lenders start calling counsel.
2. **Documents matter.** Every loan and bond has terms: thresholds, sacred rights, baskets,
   blockers. Liability management is a game of reading the document and counting votes.
3. **You can act as anyone you control.** Trade for yourself, or as any company you run.
4. **Never a blind decision.** Every action has a preview: pro formas, odds, cost, consequences.
5. **Funny, dry, literate.** Financial-newspaper deadpan. Never zany, never meme-speak.

## Two markets without a ticker
- **Private companies** (Raiding, `docs/PRIVATE_MODEL.md`): sixty owned by families, funds, founders and employees. There is no price,
  so what one knows is what one has signed for and paid for, and buying one is an auction in which the others may know more.
  Those that fail can be entered through a loan, a claim, or a sale in chapter 11.
- **Municipal bonds** (Markets, `docs/MUNI_MODEL.md`): forty-four issuers, exempt interest, and dealers who charge for the trade. A town
  that runs out of money makes an offer and then goes to chapter 9, to PROMESA or to no court, as the law of its State has it, and
  a holder of a third of a class has work to do.
- They meet in the towns where private companies are employers. `docs/EXPANSION.md` says how, and what each may learn from the other.

## Tone
Deadpan financial press. "Chief executive to spend more time with his counsel." Jokes land by
understatement and precision. No exclamation marks in headlines. No puns that need explaining.

## Look: "pink sheets"
Salmon financial newsprint, engraved like a stock certificate.
- Light: ground #f6d5c4, panel #fff3ea, raised #fffaf6, line #e3b9a5, ink #24151a, muted #7a5a55,
  masthead/rail deep bottle teal #0b3a3d; gain teal #00696b; loss crimson #b3123c.
- Dark: ground #1b1113, panel #261a1c, raised #302124, line #4a3433, ink #fadfd1, muted #bf9b8f,
  masthead #0a2629; gain #45c4bd; loss #ff6f88.
- Type: "Newsreader" (serif, headlines & prose), "Archivo" (UI and all figures, tabular in tables,
  slightly condensed). A blackletter is allowed only on the in-game newspaper's masthead.
- Motif: guilloche — the spirograph engraving on banknotes and share certificates. Every company
  gets a procedurally generated seal. Rivals get banknote-style engraved portraits.
- No emoji. No neon terminal look. No gradients-as-decoration. Icons are simple inline SVG strokes.

## Units (everywhere in code)
Money in **$ millions** (floats). Shares in **millions**. Price in **$ per share**. Rates and
percentages are **fractions** (0.05 = 5%). Debt prices are **fractions of par** (0.975).
Time is an integer trading-day index: 5/week, 65/quarter (13 weeks), 260/year.

## Industry ids
OILG Oil & Gas Exploration · PIPE Pipelines & Refining · MINE Metals & Mining · CHEM Chemicals ·
PACK Paper & Packaging · AERO Aerospace & Defense · MACH Machinery & Equipment · AIRL Airlines ·
TRAN Rail & Trucking · BLDG Homebuilding & Materials · AUTO Autos & Parts · REST Restaurants ·
RETL Retail · APPR Apparel & Luxury · FOOD Food & Beverage · HOUS Household Products ·
LEIS Casinos, Hotels & Leisure · PHRM Pharmaceuticals · BIOT Biotechnology · HOSP Hospitals &
Health Services · MEDD Medical Devices · SOFT Software · SEMI Semiconductors · INET Internet
Platforms · TELE Telecom & Cable · MDIA Media & Entertainment · UTIL Electric Utilities ·
BANK Banks · INSR Insurance · BRKR Brokers & Asset Managers · REIT Real Estate · AGRI Agribusiness

## Commodity ids
CL Crude Oil · NG Natural Gas · GC Gold · SI Silver · HG Copper · AL Aluminum · LI Lithium ·
ZC Corn · ZW Wheat · ZS Soybeans · KC Coffee · CC Cocoa · LE Live Cattle · LB Lumber
