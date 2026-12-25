ANALYTICS MODULE: DONE
Files: /home/user/Wallstreet/js/analytics/dealmath.js, reports.js, screener.js, and /home/user/Wallstreet/test/analytics.test.mjs.

**Testing**
- `test/analytics.test.mjs`: 25 tests, about 45 s. One runs every report in four situations: day one with nothing, a raider with companies and derivatives, a company in chapter 11 beside an exchange out for signatures, and a player with less than nothing.
- I ran about 2,700 reports on each of 8 multi-year worlds (all four scenarios, 3-6 years, audit clean). None threw, mutated S or returned a non-finite value.
- I also ran every report on days 0, 3, 43, 260 and 261.
- After that sweep I made two small changes to reports.js (forecast workaround, below). I re-ran the tests and two of the eight worlds. A last rename of format names in screener.js got the unit tests only.

The module is read-only: no actions, no inbox or news kinds. Failures return `{ok:false, msg}`.

## reports.js

**`REPORTS`** (36): `[{id, name, group, blurb, params, run(S, params)}]`. `GROUPS = ['Yours','Company','Deals','Credit','Markets','Street']`.
- Param: `{key, type, label, options?, min?, max?, step?, def}`, where type is `company|industry|commodity|raider|debt|account|select|number|pct|money`.
- `def` may be a value or a function `(S, chosenSoFar)`, and `options` may be a function. Use the helpers rather than reading them directly.

**Helpers**
- `runReport(S, id, params={})`: fills defaults and validates. Preferred entry point.
- `paramOptions(S, param)` → `[[value, label]]`; empty for number, pct and money.
- `defaults(S, id)` → `{key: value}`.
- `reportById(id)`.
- `stance(S, coId)` → `{word:'Buy'|'Hold'|'Avoid', target, upside, conviction, why, V?}`. `V` is large, so do not store it.
- `ownersOf(S, co)` → `[{id|null, name, co, stake, v, note}]`, disclosed holders only.

**Report shape**: `{ok, id, title, asof (formatted string), day (int), params (resolved), summary, kpis, sections, msg?}`
- A refusal has `ok:false`, a `msg` equal to `summary`, and empty kpis and sections.
- `kpis`: 2-6 of `{label, value: string, delta?: string, tone?: 'up'|'down'|'warn'|'mut'}`.
- A report body may return `act`, one plain sentence on what the figures are for. It is printed as the last section, a `text` headed `What to do about it`. Only `risk` (when nothing applies) and `distressed`, which has its own `How to use this`, may lack one.
- The player is `you` in sentences and `You` in tables, bars and kpis, whatever name was typed at the start. Nothing is printed as minus nought.
- Every section has `{title, kind, note?}` plus chart fields that match ui/charts.js specs:

| kind | fields |
|---|---|
| table | `{cols:[{key,label,fmt,m?}], rows, link?, grid?, empty?}` |
| line | `{x, series:[{name,y,dash?}], xf?, yf, numx?, refs?, vrefs?, zero?}` |
| stack | `{x, series, xf, yf, marker}` (x is numeric) |
| bar | `{cats, series:[{name,v}], yf, horiz?, stacked?, signed?}` |
| fan | `{x: labels, p:{5,25,50,75,95}, yf, refs?}` |
| waterfall | `{items:[{label,v,total?}], yf}` |
| heat | `{rows, cols, v, fmt, mid?, rl, cl}` |
| scatter | `{pts:[{x,y,id,label,show,c?}], xf, yf, xl, yl}` (id is a company id) |
| text | `{text:[paragraphs]}` |

- `link` is the row key holding a company id; that value may be null.
- `grid:true` means pass `cards:false`. `m` is kit's phone hint (`title|main|sub|hide`).
- Kit's `table()` uses `k`, not `key`, so map it.
- Every fmt exists in kit `FMT`: money pct spct px num n1 n2 mult bps cents date my text. Cells are raw or null.

**What the figures mean**
- Net worth, accrued tax and the portfolio bridge are `account()`'s own, interest earned and not yet paid included. The last point of `performance` is today's account, not last week's.
- Default odds are always `pd1()` and always called market-implied. Forecast futures count what happens; the two are not expected to agree.
- In chapter 11 `capital`, `credit` and `distressed` use the case page's waterfall (`ch11.dist` at `viewEV(..., 'market')`), `projection`, `lbo` and `relval` refuse, and `wall` leaves the company out.
- `documents` has one column per document as `lmt.classesOf` groups them, with that module's votes and basket EBITDA (`docRead`), so its room equals `docCheck`'s.
- `breakups`, `lboscreen` and `distressed` count the whole market; `n` only limits the names printed.
- An exchange out for signatures (`lmtActive`) is mentioned in research, credit, capital and documents.

**Report ids and params**
- Yours: morning · portfolio {eid, window: w|m|q|h} · performance · outlook {eid, years, scenario} · risk {eid} · tax · empire
- Company: research {co} · statements {co, period: y|q} · comps {co} · dcf {co, scenario, growth, wacc} · projection {co, years, scenario} · owners {co}
- Deals: lbo {co, premium, lev, exit, years, save} (lev 0 = the most lenders will write; exit 0 = today's multiple) · lboscreen {premium, n} · merger {acq, tgt, premium, cash, debt, syn} · breakup {co, premium} · breakups {n} · arb · league
- Credit: credit {co} · capital {co, drawn} · documents {co} · relval {co} · bond {debt: debt or gov id} · creditmkt · distressed {n} · wall
- Markets: sectors · industry {ind} · calendar {days, who: all|near|mine} · macro {scenario} · curve · commodity {cmd}
- Street: rival {rid} · docket

**Cost here**
- outlook 35-680 ms; risk 70-290 ms
- lboscreen, macro, curve, morning and projection 40-230 ms
- relval and dcf 20-110 ms; most others under 15 ms

Run reports on demand and memoise by day and params, never per tick.

## dealmath.js

**Company facts**
- `pd1(co | h)` → market-implied odds of default within a year, `1 - exp(-h)`, and 1 for a company in chapter 11. The only way to print `co.h`.
- `eyes(S, co)` → `{ebitda, src, kSeg, err}`. This is the only place that decides estimate or truth: true for player-controlled companies, fresh bought research if held, otherwise `estEbitda`. It lives in valuation.js, next to `segsSeen(S, co)` (a company's divisions on the same view), because the engine's previews use both; dealmath.js re-exports it. Nothing shown to the player about a company's earnings may bypass it: test/leak.test.mjs renders every screen in two worlds that differ only in what nobody outside could know.
- `brink(S, eid, {co, dq, px, fee, to, orders})` → `{room, fall, rise}`: what would bring a person's margin call once the trade is done. `fall.all` is the fall in all his shares and company bonds at once, `fall.one` in this share alone, `rise` the same upwards for shorts, `null` where nothing would do it. `orders: true` counts what he has working as filled.
- `onOrder(S, eid)` → `{cost, hold, n, of(bp)}`: what an account's working orders still want, and what is left of a buying power after them. `orderPath(S, co, side, q, part)`: workPath behind the group's own orders for the same shares.
- `facts(S, co)` → id, name, ind, sec, src, px, shares, mcap, debt, debtMkt (with accrued interest), owe (without), soon (earned since the last close and not in the bank yet, interest taken off), cash, inv, other, net, ev (at `owe`, less `soon`), rev, ebitda, margin, da, capex, int, ni, eps, fcf, growth, ttm, evx, evs, pe, lev, netLev, cov, fcfy, divy, h, pd, rat. Never print `h`; `pd` is `pd1`. `ev` is shares and debt at market plus other claims, less cash and investments. `lev` 99 means no EBITDA.
- `ttm(co)` → last four quarters, or null.

**`lbo(S, coId, o, fast=false)`**
- `o`: `{entryPremium|px, lev (turns) | tranches:[{name, rank, kind:'TL'|'NOTE', x|amt, T, fix, cpn, amort}], exitMultiple, exitYear, growth, margin, costSave ($m a year), fees, sweep}`
- Returns `{assumptions:{px, premium, base, lev, exitMultiple, exitYear, growth, margin, costSave, listing (what it no longer spends on being listed, counted), fees, sweep}, uses:[{k,label,amt}], sources:[{k,label,amt,x,cpn,allIn,rank}], total, sponsor, ownStake, financeable, why, maxLev, entry:{ev,mult,trading,lev,ltv,equityPct,cov,ebitda}, schedule:[{i,label,rev,growth,ebitda,margin,int,tax,capex,dnwc,fcf,paid,revolver,cash,debt,lev,netLev,cov,tranches}], broke, exit:{ev,mult,ebitda,netDebt,lev,equity}, moic, irr, gain, attribution:[{label,value,share}], maxPrice:[{irr:.15|.2|.25,px,premium}], sens, warn, msg}`
- `sens`: `[{title, rowLabel, colLabel, rows, cols, z, rfmt, cfmt, fmt}]`, premium × exit multiple and leverage × growth. `z` may be null. Omitted when `fast`.

**`merger(S, acqId, tgtId, {px|premium, cashPct, debtPct, synergies, fees})`**
- Returns `{names, px, premium, eqv, ev, mult, pe, mix:{cash,debt,stock}, issued, ratio, tranches, financeable, synergies, years:[{i,label,niA,niB,syn,int,lost,amort,ni,eps0,eps1,acc,breakeven}], contribution:[{k,label,a,b,pctA,pctB}], ownership:{a,b}, breakeven[3], leverage:{before,target,after,net,cov}, goodwill, amort, antitrust, hhi, value:{premium,synergies,fees,toAcquirer,perShare}, warn, msg}`

**`breakup(S, coId, {premium, stranded, fee})`**
- Returns `{single, parts:[{id,name,ind,indName,rev,ebitda,margin,mult,indMult,norm,mv,bid,book,tax,pct,silo}], premium, mv, gross, tax, shield, fees, stranded, claims, net, perShare, spin:{equity,perShare,upside}, px, upside, best:'sale'|'spin', bestPs, bestUp, discount, congDisc, steps:[{label,v,total?}], msg}`

**`comps(S, coId, n=10)`**
- Returns `{self, peers (facts), wide, stats:[{key,label,fmt,good,n,co,lo,mid,hi,rank}], implied:[{label,lo,mid,hi}], value, upside, precedents, precedentStats, msg}`

**`capTable(S, coId, {drawn, points, top})`**
- Returns `{ebitda, ev, evMkt, debt, cash, inv, other, mcap, liquidity, lev, secLev, cov, rows, curve, breaks, now:{rec,fulcrum,equity,guc}, fulcrum:{id,name,rec}|null, msg}`
- `rows`: `[{id,name,kind,rank,rankName,silo,face,commit,px,mv,ytm,spread,cpn,fix,cur,mat,yrs,pik,conv,rat,rating,from,lev,netLev,create,ltv,rec,holders (top 5)}]`
- `curve`: `{x:[EV], series:[{id,name,rank,y: recovery,v: $}], equity, fulcrum:[id|null]}`
- `breaks`: `[{id,name,starts,full,xStarts,xFull}]`
- `row.rec` is recovery at the lower EV a default would bring; `now.rec` is recovery at today's EV. `court: true` in chapter 11, where both `now` and `curve` come from the case's own waterfall and `drawn` does nothing.

**Rankings (arrays)**: `lboCandidates(S, n, o)`, `breakupCandidates(S, n)`, `distressedCandidates(S, n)`, `precedents(S, ind, n)`, `capArbScan(S, n)`.

**Arbitrage**
- `riskArb(S)` → `[{id,co,name,by,byName,kind,stage,hostile,cashPct,offer,px,gross,days,ann,breakPx,down,implied,odds,edge,ev,hedge,yours,verdict}]`. `yours` marks the player's own bids, which are not arbitrage
- `capArb(S, coId, notional=10)` → `{equity, cds, gap, rel, bonds:[{id,name,rank,px,z,fair,cheap,basis,rec,yrs}], h, hedge:{notional,shares,value,cs01}, side, carry, grid:[{x,eq,cds,net}], legs:[{label,act}], msg}`

**Rates and futures**
- `bondMath(S, debtId | govId | {cpn,T,px})` → `{px, y, current, ytc, ytw, worst, dur, conv, dv01 (per 1 of face), spread, z, parity, year:{carry,pull,roll,total,breakeven}, curve, msg}`. Continuous compounding, as in the engine.
- `curveTrades(S)` → `{points, slopes, flies, best, forwards, msg}`. Legs carry `swp.open` act payloads, except the 3-month leg (null).
- `futCurve(S, cmd)` → `{spot, rows:[{exp,T,px,label,basis,roll,spread,rollNext}], shape, roll1y, seasonal, msg}`

**Also exported**: `quoteStack`, `trancheRating`, `unaffectedPx`, `baseGrowth`, `irr(flows, per)`, `bisect`, `quantile`, `pctRank`, `poss(name)`.

## screener.js

**`FIELDS`** (65): `[{id, group, label, fmt, get, tip}]`. Use `field(id)` and `fmtField(id, v)`; fmts `rating` and `yes` exist only in `fmtField`.
- Size: px mcap ev rev ebitda advd nseg
- Valuation: evx evs pe pb fcfy divy rel parts ncav cashmc
- Quality: growth egrow margin mgnd roic conv surp beats cover
- Balance sheet: debt lev netlev cov ltv sec wall next gap
- Credit: rat drift fell pd cds spread minpx loose head
- Ownership: float top fam raid open short pill stag you
- Tape: r1m r3m r1y offhi vol beta listed ipo
- Label: secn ind status ctrl
- `r1y` accepts 48 weeks or more, and `growth` and `egrow` annualise the pace so far until there are five quarters, so that `momentum` and `cheap` work on the day a career opens. `angels` and `busted` need time, and their blurbs say so.

**Functions**
- `metric(S, co|id)` → all fields; `metric(S, co, fieldId)` → one value or null.
- `screen(S, {filters:[{f,op,v}], sort:'-mcap', limit:50, universe, cols})` → `{ok, msg, total, of, cols:[{id,label,fmt,group}], rows:[{id,name,ind,...}]}`
  - `OPERATORS`: `< <= > >= = != between in`. Unknown values never match.
  - `UNIVERSES`: `public|all|watch|mine|open|<sector>`; an industry id or an array of ids also works.
- `PRESETS` (15): netnets bait overlev hoarders conglom angels loose income momentum busted family cheap wall thin buyout. Use `preset(id)` and `runPreset(S, id, overrides)`.
- Also exported: `covenant(S, co)`, `docScore(D)` (0-10), `filed(S, coId)`, `undisclosed`, `topHolder`, `industryStats`, `volOf`, `betaOf`, `ret`, `surprise`.

## Limitations
- LBO: interest is on opening balances. The exit multiple defaults to today's, not the one just paid.
- Merger: debt that the change of control calls is refinanced at the desk's price; the rest keeps its coupons. Savings are never assumed, because nothing in a deal delivers them. Checked against 17 deals run to closing: year-one accretion within 2 points on average.
- `lboCandidates` skips companies with a pending deal, a majority owner or a rating of AA or better.
- House view: over the next 200 days, Buy beat Avoid by 25-35 points on average in all four worlds I checked. That comes from public data only and follows from sentiment reverting to the mean. The average listed company also rose 22-39% in those runs, which may be worth a calibration look.

## Issues in other files (worked around, not edited)
1. **js/analytics/forecast.js:305**: `hist = co.q.slice(-3)` makes the "Now" row's `ttm` a three-quarter sum.
   - It overstates `sum.ebitdaCagr` (median 13% a year), the "Now" leverage (by about a third), `sum.peakLev` and `ebitdaForLev().growth`.
   - Suggested fix: `slice(-4)`; later rows should be unaffected. My reports compute these numbers themselves.
2. **forecast.js `monteCarloPortfolio`**: its msg says "net worth" even when the account is a company.
3. **ledger.js `transferShares(S, 'PUB', ...)`**: does not cap at the public float, so an oversized transfer fails audit. Callers must check.
