DONE: js/analytics/forecast.js, js/analytics/risk.js, test/forecast-risk.test.mjs.
- Tests: 21/21 pass on the final code, about 20 s. The suite was also run on 12 other seeds. Failures along the way were fixed or were test assumptions I corrected.
- One variant still fails 2 tests: scenario 'junk' (macro means, forward-run tails). It has a scripted crash the analytics deliberately do not foresee.
- Robustness: every company plus 16 portfolios scanned on two states run 2 years through the full engine. 1,869 checks, no NaN, no throw, no mutation.
- I own no actions and emit no inbox or news. Everything is read-only and uses mkRng only.

## Conventions
- Every report function returns `{ok, msg, ...}`; bad input returns `{ok:false, msg}`. Exceptions with no ok/msg wrapper: nowcast, histogram, basis, waccBuild, indexBeta, simMacro, simBook, viewAt, shockView, remark, resolveScenario, scenarioList, strategyList, mgnTarget, segGrowth.
- `scenario` is one of:
  - an id string (null = consensus)
  - sliders `{gdp, infl, rates, curve, cr, mkt, vix, cmd:{CL:.4}, ind:{SOFT:-.3 | sector name}, ramp?, label?}`. gdp, infl, rates and curve are additive fractions (.02 = 200bp). cr and vix are multiples (1.5). mkt, cmd and ind are % moves (-.3).
  - a full scenario object
- `Fan` = `{t[], labels[], mean[], p5[], p10[], p25[], p50[], p75[], p90[], p95[]}`
- `histogram` = `[{x0,x1,x,n,y}]` (y = probability)
- No peeking: `mac.phase`, `S.script`, `cmd.shock` and `co.hid` are never used as truth (tested). Earnings basis is 'management accounts' if P controls the company, 'your own research' if `S.flags.research[co]` is fresh, otherwise 'Street estimates'.

## forecast.js: macro
- `SCENARIOS_F`, 14 ids: consensus, soft, hard, stagflation, crunch, oil, disinflation, rateshock, techbust, cmdbust, seventies, meltup, airpocket, higher. Each has name, blurb, tone.
- `scenarioList()` -> `[{id,name,blurb,tone}]`
- `resolveScenario(x)` -> scenario or null
- `macroPath(S, scenario, years=3)` -> `{scenario, years, rows:[{q,t,d,label,gdp,gap,infl,unemp,short,y2,y10,cr,mkt,vix,rec,cmd:{id:log dev},cmdPx:{},ind:{id:lvl}}]}` quarterly; row 0 = Now
- `nowcast(S)` -> `[p expansion, late, recession, recovery]`
- `recession(S)` -> `{now, p12, p24, phases:[{id,label,p}], drivers:[{id,label,value,fmt,signal -1..1}], msg}`
- `econTable(S, scenario?)` -> `{cols[6], rows:[{id,label,fmt,cells:[{t,mean,lo,hi}]}], recession}` (lo/hi = 80% interval)
- `cmdFan(S, c, {years=2, scenario})` -> `{id,name,unit,px:Fan,curve:[{x,label,y}] futures,spot,pUp,vs}`
- `rateFan(S, {years=3, scenario})` -> `{short,y2,y10,slope:Fan, fwd:[{x,label,short,y10}], now, curve:[{x,y}]}`

## forecast.js: company
**`projectCompany(S, coId, {years=5, scenario, policy, overrides, deal})`**
- policy: `{capex,cost,rnd,pay,bb,lev,relever:false}`
- overrides: `{growth, margin, multiple (absolute EV/EBITDA) | multipleX (fractional), refi, sent}`
- deal: `{debt:[{amt,kind,rank,T,fix,cpn?,name?}], repay:[debtIds], cash (net in/out), shares, synergies (run-rate), phase (years), fees, acquire:coId}`
- Returns `{co, name, years, basis, scenario, q[], y[], sched[], wall[], notes[], breaks[], sum, msg}`
  - q rows (0 = Now): i, t, d, label, rev, ebitda, margin, da, ebit, int, inc, one, ebt, tax, ni, eps, dnwc, capex, cfo, fcf, div, bb, eqi, repaid, issued, fees, cash, nwc, ppe, intang, invst, otherL, debt, netDebt, eq, shares, ttm, lev, netLev, secLev, cov, h, liq, liqx, ev, evx, eqv, mcap, px, rat, surv, segs. Row 0 has only label, rev, ebitda, margin, surv plus balance-sheet, ratio and valuation fields.
  - y: annual sums and ends
  - sched: `{id,name,kind,rank,from,mat,matLabel,fix,cpn,face0,faces[per q],px[],end:{i,how}|null}`
  - wall: `[{x: year,label,y: amount,names[]}]`
  - notes: `[{i,t,bad?}]`
  - breaks: `[{i,label,name,amt,why}]` = failed refinancings; the table then assumes a 15.5% extension
  - sum: `{px0,px1,irr,moic,peakLev,minCov,minLiq,cumFcf,pd,ebitdaCagr,growth}`

**Others**
- `scenarioGrid(S, coId, {ids?, years, policy, ...})` -> rows `{id,name,tone,px[{x,label,y}],ebitda[],lev[],px1,vs,irr,ebitda1,lev1,peakLev,minCov,minLiq,pd,breaks}`
- `tornado(S, coId, {years=3, ...})` -> `{base,years,rows:[{label,lo,hi,dLo,dHi,span}]}` sorted by span
- `dcf(S, coId, {g1,gT,margin,capex,tax,wacc,erp,beta,rf,exitMult,synergies,scenario})` -> `{rows[10], wacc:{...,rows:[{label,value,fmt}]}, tv, pv, ev, evGrowth, evMultiple, bridge:[{label,value,total?}], equity, perShare, market, upside, marketEV, sens:[{title,rowLabel,colLabel,rows,cols,z[][]}] (2 grids), field:[{label,lo,mid,hi}]}` (field = football field)
- `waccBuild(S, co, a)`
- `monteCarlo(S, coId, {years=3, n=2000, scenario, seed})` -> `{px,ebitda,lev:Fan, pd:[{x,label,y: court,any: any restructuring}], pDefault (court), pDistress (exchange or court), pImplied (from spreads), pDouble,pHalf,pLoss,mean,median,exp,hist,recov:[{id,name,rank,face,px,rec,model,p10,p90,el}],paths[12][]}`. recov.rec is null if no path defaulted.

## forecast.js: portfolio, goal seek, options
- `monteCarloPortfolio(S, eid='P', {years=1, n=1000, scenario, seed})` -> `{nw0,nw:Fan (monthly),mean,median,var95,var99,cvar95,cvar99,m1:{var95,var99,cvar95},pMargin,pRuin,marginBy[{x,y}],ruinBy,pLoss,pDouble,hist,contrib:[{kind,id,label,mv,mean,sd,tail,share}]}`
- `solve(f, target, lo, hi, {tol,steps})` -> `{ok,x,y,iters,jump?,msg?}` (jump = f steps over the target)
- `priceForIrr(S, coId, {irr=.2,years=5,exitMult?,lev?,fees,scenario,policy,overrides})` -> `{price,premium,equity,exitEq,debt,irrAtMarket,sens:[{x,y}],breaks,warn[]}`. Passing lev gives the sponsor walk-away price; warn means lenders would refuse.
- `ebitdaForLev(S, coId, {lev=3,years=3,scenario})` -> `{margin (uplift),ebitda,debt,base:{lev,ebitda},growth,jump}`
- `impliedGrowth(S, coId, dcfArgs)` -> `{g1,base}`
- `debtCapacity(S, coId, {maxLev,minCov,maxAll=.13,T,rank})` -> `{amt,why,all,lev,cov,curve:[{x,all,lev,cov,ok}]}`
- `optionPayoff(S, legs, {days:[],vol,n,fill,eid})`: legs `{und,cp:'C'|'P',k,exp,q,px?}`, plus an optional stock leg `{und,cp:'S',q: mm shares}`. Returns `{und,name,spot,exp,days,curves:[{days,label,pts:[{x,y $mm}]}],breakevens,maxGain,maxLoss (null = unlimited),pop,ev,cost,vol,greeks,legs}`
- `STRATEGIES`, `strategyList()`: covered, protective, collar, straddle, strangle, bullcall, bearput, bullput, bearcall, calendar, condor, butterfly, riskrev, conversion
- `strategy(S, id, und, {exp,far,size=10,shares,width,dir,own,eid,payoff})` -> `{id,name,view,blurb,legs,shares,acts:[act payloads],payoff,premium}`. Pass acts to act() in order. They carry no `as`; add it when acting for a company.
- Lower level: `simMacro, viewAt, shockView, remark(S,V,ids,{pass}), simBook, indexBeta, mgnTarget, segGrowth, basis, histogram, PCTS, PHASE_NAMES`

## risk.js
- `riskReport(S, eid='P')` -> `{exposures,var,stress,margin,hedges}`
- `exposures(S, eid)` -> `{nw,long,short,gross,net,leverage,margin:{req,excess,used},factors,dv01,cs01,duration,greeks:{delta1,gamma1,vega,theta,rows},byClass,byInd,bySector,byRating (each [{id,label,long,short,net,pct}]),concentration:{top,hhi,effective},liquidity,positions}`
  - factors: `[{id: mkt|rates|curve|credit|vix|gdp|<cmd>,label,unit,pnl,pctNW,beta?,cmd?,direct?,by[]}]`. For commodities, pnl includes six months of margin pass-through; direct is today only.
- `liquidity(S, eid, part=.2)` -> `{rows:[{kind,id,label,mv,days|null,cost|null}],buckets:[{label,mv,pct}],cost}`
- `varModel(S, eid)` -> `{vol,sd,param:{d95,d99,m95,m99},hist:{ok,n,d95,d99,m95,m99,cvar95,worst,best,series[{x,y}]},parts:[{id,label,sd,var,share}],names[]}`. hist.ok is false with under 40 days of history.
- `scenarioShock(S, scenario)`
- `stress(S, eid, scenario='hard')` also accepts `{shock:{mkt,cr,vix,cmd{},ind{} (log), rates,short,curve,gap,infl,gdp}, name, pass}` -> `{scenario,shock,pos:[{key,kind,id,label,mv0,mv1,pnl,pct}],pnl,pct,nw0,nw1,excess0,excess1,breaks:[{what:'margin'|'ruin'|'distress'|'covenant',who,amt,label}]}`
- `stressAll(S, eid)` -> `{rows:[{id,label,pnl,pct,nw1,excess1,breaks,call,worst}],worst}`
- `gapRisk(S, eid)` -> null unless the book is net short variance; then `{pnl, pct, nw1, call, msg}`, the air pocket marked today. Print it wherever the monthly odds of ruin are printed: a seller of variance is lost between two readings.
- `marginBreak(S, eid)` -> `{now,called,rows:[{id,label,at|null,fmt,text}]}`; ok:false for companies
- `corrMatrix(S, ids|null, window=130)`: ids are tickers, commodity ids or 'idx' -> `{ids,labels,n,m[][],vol[],avg,cells[{x,y,v}]}`
- `hedgeIdeas(S, eid)` -> `{ideas:[{id,factor,title,why,unit,before,after,cost,margin,carry?,blocked?,act}]}`. act is ready for act(), including `as`. `blocked` means the desk refused, with the reason. Option hedges are cut to the largest size `previewOpt` accepts, so position limits, insider rules and margin are already in the size, the cost and `after`; `why` says when that is less than the hedge asked for.

## Calibration
- Company mood (`co.sent`) and order flow fade at the engine's rates in `projectCompany` and in `monteCarlo`, so the central case and the median future agree: within a few per cent at three years for sound companies, where one out of favour used to differ by a fifth and a levered one by half.
- The quarter in progress (`unbooked` in valuation.js) is in every price here. A projected or simulated quarter end is as far into its quarter as today is, so it carries that share of the cash the last close brought in, and the first close banks nothing twice. One-year fans struck from four Present day states and followed by eight runs of the engine each held 78% of 1,674 prices between the 10th and 90th percentiles (80% is right), and 48% between the 25th and 75th. The engine before the change held 76% of 1,643 from the same four.
- `cmdFan().vs` is the futures price over the average of the paths, not the middle one. The paths start with the shortage the futures already show (`S.cmd[c].shock`). Volatility indices are quoted ones (`vixOf`).
- A held option keeps today's volatility scaled as derivs.js would quote it on the simulated day, and by what the results calendar does to it on the simulated day (`dated` in derivs.js), so the premium for a date goes once it has passed.
- Otherwise not fitted: the engine's own equations at monthly steps. Checked against 30 two-year forward runs of the full engine (3 starting states): price percentiles close to uniform, chapter 11 frequency 0.3-0.8% simulated vs 0.04-0.5% actual.
- Exchanges and court. `DEAL(h)`, the share of attempted exchanges that close (half at the threshold, fewer the worse the credit), and `RESCUE`, the odds that a first and a second failure end in an extension, were fitted to 39 two-year runs of the engine from 13 starting states and checked on 18 runs from six fresh ones. The table pools all 57 (12 Present day and 7 After the flood starts, 2,466 two-year runs of a company with market-implied odds over 3%). Re-estimate them if lmt.js or ch11.js behaviour changes. They are zero when H.onDistress is unset.

| Market-implied odds, a year | Any restructuring in year 1: model, engine | Court in year 1 | Any by year 2 | Court by year 2 |
|---|---|---|---|---|
| 3% to 6% | 6%, 9% | 1%, 1% | 13%, 15% | 2%, 3% |
| 6% to 12% | 19%, 19% | 2%, 1% | 31%, 34% | 7%, 6% |
| 12% to 25% | 36%, 34% | 9%, 8% | 53%, 51% | 18%, 20% |
| over 25% | 64%, 56% | 35%, 32% | 83%, 72% | 48%, 46% |

  So a stressed name does restructure about twice as often as its market-implied default odds. The two count different things: most of the restructurings are exchanges, in which lenders lose little and the shares survive, and the price of debt charges only for losses. The model used to overstate the middle rows by half (29% and 58% in year 1). It still counts too many extensions for the weakest names.
- Macro means and spreads match the engine in most checks; recession odds are roughly calibrated.

## Speed (warm, with other agents loading the machine)

| Call | Time |
|---|---|
| projectCompany | 6 ms |
| dcf | 10 ms |
| scenarioGrid / tornado | 55-85 ms |
| monteCarlo 2000 x 3y | about 120 ms |
| riskReport | about 140 ms |
| monteCarloPortfolio | about 550 ms (280 ms at lower load) |
| monteCarloPortfolio, five years, about eleven companies | 0.7 to 1.3 s, and 1.3 to 1.9 s the first time (1.4 to 2.2 and 2.7 to 3.5 before the inner loops were given flat arrays) |

First calls are 2-6x slower while the JIT warms up (monteCarlo about 400 ms, monteCarloPortfolio about 1.3 s). Use a spinner or defer them.

## Known limitations
- Monte Carlos ignore takeovers, lawsuits and company events. The portfolio version holds positions with no liquidation after a margin call, and tax on future income is not deducted.
- 'hard' is not worst for everyone: rate cuts rescue floating-rate, acyclic borrowers. That is intended.
- CDX and variance swaps are factor approximations inside the portfolio Monte Carlo; stress uses the real derivs.js marks.
- In stress, a target under a pending bid takes 40% of its log move.

## Core and sibling notes
- No core bugs found.
- derivs.js uses Object.hasOwn on S.cos, so any shocked copy passed to it needs own keys (a spread, not a prototype overlay). `shockView` does this; for `viewAt` pass full=true.
- The full engine ran about 16 ms/day on a heavily loaded machine, against about 2 ms/day documented. Re-measure once idle.