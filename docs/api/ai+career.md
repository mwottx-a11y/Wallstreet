DELIVERED: /home/user/Wallstreet/js/engine/ai.js, /home/user/Wallstreet/js/engine/career.js, /home/user/Wallstreet/test/ai-career.test.mjs. All 18 tests pass in about 50 s, three ten-year worker games included.

I ran ten-year autonomous games on about 15 seeds across all four scenarios, with every sibling module live in the final batches:
- `audit(S)` came back empty every week.
- Median raider growth was 4.7-15.6% a year. Within a game the spread is about 15-30 points; the heir usually trails.
- Raiders launch about 4-5 bids a year, plus 3-14 greenmails, 8-10 activist campaigns and at most 45 or so quips per decade.
- My modules take about 10% of tick CPU.

## INTEGRATOR MUST DO
1. **UI dispatch.** Three missions complete only if the UI calls `act(S,{type:'career.seen',k})`: `k:'report'` when a report opens, `k:'lab'` when a projection runs, `k:'docs'` when a document check runs. `'paper'|'codex'|'court'` are also accepted, and only counted.
2. **Bug, js/engine/manage.js `doSpin`** (about line 718). Past charts are rescaled by `1 - N.px/px0`, clamped at .05. The spun-off child can be worth nearly the old price, so history can collapse to 5% and the next chart shows a fake +948%. Use `f = clamp(co.px / px0, .05, 1)`, with `co.px` read after `mark(S, co)`.
3. **js/engine/corp.js `absorb`.** The dead target keeps the same segment objects as the acquirer, so its frozen copy keeps changing until the first save. I saw no effect on live state, but naive save/load comparisons differ. Copy `B.segs` for the dead company; my save test blanks dead companies' `segs`.

The worldgen anchor-stake overlap is already fixed in state.js: 0 of 60 seeds fail now, 5 of 60 did before. I removed my workaround.

## ai.js EXPORTS
**Pure:**
- `raiderQuip(S,rid,key='taunt') -> string`. Keys: greet|outbid|win|lose|taunt|greenmail|respect|bankrupt. Skips lines used recently.
- `consider(S,rid,{kind:'sell'|'buy'|'tender',co,q,px?,deal?}) -> {ok,px|null,line}`.
  - sell: the raider sells to you, `px` = lowest accepted. buy: the raider buys from you, `px` = highest paid. tender: `px` = reservation price.
  - Omit `px` to get a quote (`ok:false` with `px` filled). `px:null` means it will not discuss it.
- `previewTruce(S,rid) -> {ok,odds,days?,until?,why}`
- `leaderboard(S) -> [{rank,id,name,firm,short,kind,style,nw,chg1,ctrl(count),ctrlIds,top:{co,name,v,stake}|null,mood|null,bust,truce(day)|null,rel:[{d,why,dm}]}]`, player included, sorted by `nw`.
- `dossier(S,rid) -> {id,name,firm,bio,style,likes,risk,ruth,pat,mood,bust,truce,rel,nw,loan,cash,stakes:[{co,name,q,v,stake}],ctrl:[ids],debts:[{id,co,name,q,share}],deal:id|null,line}`
- `scan(S) -> {rows,by}`. Row: `{id,co,mc,D,h,e,adv($),fl,cheap(log discount to fundamentals),mom,ev,lev,rich,brk}`.
- `nwAt(S,id,day)`, `raiders(S)`, `firepower(S,e)`, `finishedDeals(S)`, `wonDeal(pastRec)`.

**Mutating:**
- `nudgeMood(S,rid,d,why)`; mood runs -1..1 with a two-year half-life.
- `say(S,rid,key,{cos,imp,lead})` publishes a throttled quip.
- `fundsTrade(S)`; the default export also has `weekly` and `quarterly`.

**Actions** (all return `{ok,msg}`):
- `rival.truce {rid}` -> `agreed`
- `rival.accept {rid}`
- `rival.decline {rid, what?:'truce'}`
- `rival.lunch {rid}` -> `hint`: ticker|null. Costs $50k, once a quarter.
- `rival.greenmail {rid,co,px,yes}` -> `amt`. The player's company pays; excise tax and standstill match deals.js. Sent only where the group runs the company on half of the votes or less, at 9 to 18% over the market whatever the raider paid, and refused below the price in the letter unless `block.talk` has agreed another (`buyOut(S,a,agreed)`). Above half the same raider writes an ordinary offer (`block.buy`), without the tax.
- `rival.demand {rid,co,yes}`

**State:**
- `S.flags.ai`
- `S.ents[rid]`: `.ai` (current target; do not show it), `.mood`, `.rel`, `.truce {until,by}`, `.bust`, `.busts`, `.offer`

**Watchlist:** `overtures` may offer a raider's block in a listed company on `S.watch`, sized to the player's buying power, any pill and any antitrust line.

**Behaviour:** a truce stops that raider bidding for, topping or greenmailing the player. If the player breaks it: mood -.55, reputation -4, and a letter.

## career.js EXPORTS
**Counting:** `policy` is bumped by manage.js when the player's order succeeds, and `fut` should be bumped by derivs.js when a futures trade succeeds (`bump(S,'fut')`). The weekly pass no longer compares policies; it still notices a futures position held over a week if nothing else has. Mission `stake` now opens Stocks with the param `'cheap'`, a screener preset id.

**Pure:**
- `goalState(S) -> {missions:[{id,title,why,where:{screen,params|null},reward:{rep,cash,tip},done,d,claimed,current}],next:id|null,done,total,claimable,achievements}`
- `achState(S) -> [{id,name,desc(masked while secret),tier 1-3,secret,got,d}]`
- `score(S) -> {total 0-1000,grade 'AAA'..'D',handicap,parts:[{k,label,v,max,note}],bench}`
- `benchmark(S) -> {years,you:{mult,cagr},index,hurdle,rivals:{median,best:{id,name,mult,cagr},beat,of},ahead,text}`
- `title(S) -> {i,name,best,next:{name,needs:[{k,label,want,have,ok}]}|null}`
- `repDrivers(S) -> {base,target,now,drivers:[{label,v}]}`
- `advice(S) -> 1-4 of {who:'counsel'|'banker'|'trader'|'fixer',text,go:{screen,params}}`. `params` is null, `{co}`, `{id}` or `{tab:'gov'|'corp'}`; `tab` is for the credit screen. Returns `[]` when the game is over.
- `editions(S) -> [{q,label}]`, newest first; `lastEdition(S)`; `facts(S)`; `startCash(S)`.
- `paper(S,q?) -> {q,label,date,no,name,motto,price,weather,page,lead,second[≤4],briefs[≤7],market,movers,league,oped,classifieds[4],corrections[2]}`
  - `lead`, `second`, `briefs`: `{id,d,date,key,h,b,cos,tone,you,section}`
  - `market`: `[{k,label,v,chg,up}]`, `v` and `chg` already formatted
  - `movers`: `{up,down}` of `{co,name,px,chg}`
  - `league`: `[{rank,id,name,firm,nw,chg}]`
  - `oped`: `{h,by,b}`

**Constants:** `GOALS` (15), `ACHIEVEMENTS` (49), `TITLES` (11).

**Mutating:**
- `bump(S,key,n=1)`, `mile(S,key,text,tone)`, `addRep(S,d,why)`, `inboxExpiry(S)`
- `finish(S,how)` with retired|term|broke|jailed. Idempotent; it sets:
  - `S.over = {how,day,date,years,title,epitaph:{tier,h,b},stats,timeline:[{d,date,t,tone}],scores,canContinue}`
  - `stats`: nw, start, mult, cagr, index, rank, peak, drawdown, controlled, everControlled, dealsWon, dealsLost, realized, tax, dividends, marginCalls, letters, rep, missions, achievements, best, worst

**Actions:**
- `inbox.answer {id,i}`; a failed reply leaves the letter open.
- `inbox.read {id}`, `inbox.clear {}`, `watch.toggle {co}` -> `on`
- `career.seen {k}`, `goal.claim {id}` -> `amt,tip`
- `game.retire {}`, `game.continue {}` (after term or retirement only)

**State:** `S.goals[id]={d,claimed}`, `S.flags.ev` (counts), `S.flags.tl` (timeline), `S.flags.cr`, `S.flags.sandbox`.

**Timing:**
- Letters expire when `S.day > exp`, then `def` runs through `act` with `auto:true`.
- Bankruptcy: net worth below zero for ten trading days after a warning letter.
- Career does nothing while `S.flags.prologue` is set; year one is measured from `S.flags.t0`.

## NEWS AND INBOX KINDS
- News keys with their own copy (no newsdesk template): `raider_quip` (also `n.who`, `n.line`, `n.mood`), `activist`, `raider_bust`, `raider_squeeze`, `raider_swap`, `raider_back`, `control`.
- Template keys I also emit: asset_sale, debt_issue, greenmail, ipo, stake_exit, ceo_in.
- Inbox kinds: `rival` (has `m.rid`; block offers, truces, demands, greenmail) and `insolvent`. Block offers use `block.buy` / `block.sell`. `consider` takes `by` (who buys), `of` (who sells) and `fresh` (ignore a standing letter).

## LIMITATIONS
- Outright raider bankruptcy is rare by design; none occurred in the unstressed ten-year runs. It comes from margin loans in a severe crash, or a hidden swap loss (seen once in the final three runs).
- `raider_swap` losses leave the modelled world: there is no counterparty.
- Raider-run companies use core functions directly (policy dials, dividends, recaps, division sales, IPOs), not manage.js, so its document checks do not bind them.
- In the scripted-player test, the hedge, futures and LMT missions are credited via `bump` and the chapter 11 exit is staged by hand. Those are not proven end to end through the sibling modules.
- `paper()` for old quarters depends on the 900-item news buffer, so only about a year of editions is available.