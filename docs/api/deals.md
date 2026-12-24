deals.js is done. OWN: /home/user/Wallstreet/js/engine/deals.js, /home/user/Wallstreet/test/deals.test.mjs.

TEST STATUS
- My test file: 25/25 pass, about 10 s. I did not get a result for siblings' tests; one combined run hit the time limit.
- 9-year runs of modern, binge, bust and junk with all modules loaded: 7.3-8.9 announced deals a year, audit clean every day.
- 5-year runs with only deals, ai, legal and trade loaded: 9.4-11.2 a year.
- Random-action player bot: about 9 seeds, all 4 scenarios, 2-4 years each. No throws, no NaN, no impure previews. The one audit failure is a core worldgen bug (core issue 1).
- After my last tuning (time-based completion hazard) I re-ran only the 25 tests and the two 5-year partial-module runs, not the 9-year runs. In those two runs, day-3 odds against outcomes: 90%+ said .92, got .88 and .79; 75-90% said .88, got .91 and .83. Under 50% is noisy (n = 2 and 7).

## State
**S.deals holds only LIVE deals.** Finished ones are in `pastDeals(S)`. `co.deal` = id of the leading announced offer (or the proxy fight if that is all there is); null during private talks. `co.dealV` boosts volume.

Deal:
`{id, kind:'tender'|'merger'|'lbo'|'proxy', by, root, tgt, d0, exp, px, cash, stock:{co,ratio}|null, mixc(cash fraction), pct(FRACTION: 1 or .51+), min(fraction), hostile, keep, mom, freeze, short, debt, fin:{debt,cheque,cpn,lev,cov}, board:'pending'|'for'|'against'|'own', bd(board answers), ask, stage:'board'|'talks'|'open'|'vote'|'close', vote, close, announced, signed(day|null), hsr:{status:'waiting'|'second'|'remedy'|'litigating'|'cleared'|'exempt',day,fix?}, anti, odds, p0(unaffected px), sa0, flow0, hold:{P:0|1}, ext, raises, count, log:[{d,t}]}`
- stage: 'board' = private approach. 'talks' = the board said no; lapses in 15 days.
- A freeze-out is `kind:'merger'` with `freeze:true`.

Private state in `S.flags.ma`: stk (13D/HSR/pill per company and root), still, seats, sour, cred, gm, knight, asked, past.

## Exports
All previews and odds functions are pure. "x" is a live deal or a spec.

**Spec**: `{kind, by, tgt (or co), px | premium, mix:{cash:0-1}, pct (.51/1; 51/100 also accepted), hostile, debt ($mm; omit for a sensible default), min, keepSeparate, mom, revise(dealId)}`

**Core actions**
- `startDeal(S,spec)` -> `{ok,msg,id,deal}`
- `raiseOffer(S,id,px,{debt}?)` -> `{ok,msg}`
- `dropDeal(S,id,why)` -> `{ok,msg,fee}`
- `defend(S,co,how,deal?)` -> `{ok,msg}`

**`previewDeal(S,spec)`** returns:
- `{ok, why, msg, kind, by, byName, tgt, tgtName, px, cash, stock, pct, min, hostile, freeze, last}`
- Value: `unaffected, fair, hi52, premium, premFair, premHi, eqv, ev, evEbitda, own, buy(shares, m)`
- Money: `equity (= cashClose, the acquirer's cheque), cashNow (launch cost today), cashClose, cashNeed (total), purse, gap, su:{uses:[{k,label,amt}], sources:[same], total}, debt, maxDebt, breakFee, reverseFee`
- `quotes:[{label,at,kind,rank,amt,T,fix,cpn,all,fee,rec,ok,why}]`
- `refi:[{id,name,rank,face,px,cost,how:'put'|'repay'|'convert'|'cancel'|'amend'|'ports'|'stays'}]`
- `pf:{who,lev0,lev1,cov0,cov1,debt0,debt1,h0,h1,ebitda1,int1,ltv1}`
- `fin` (the full finPlan), `board` (boardView), `holders` (tenderOdds or voteOdds)
- `anti:{ind,name,hhi0,hhi1,delta,share,tshare,level:'none'|'low'|'review'|'high',second,remedy,block,hsr:bool}`
- `defences:[{id,label,text,sev 1-3}]`, `timeline:[{day(absolute),label}]`
- `accretion:{eps0,eps1,pct,shares0,shares1,ownedByTarget,synergy,pe0,peTgt}|null`
- `odds, warnings[]`
- An invalid spec returns only `{ok:false,why,msg,warnings}`. An unaffordable one returns everything with `ok:false`.
- Pass `max:false` to skip maxDebt. Full preview costs about 5 ms.
- For kind 'proxy' it returns previewProxy's shape.
- To preview a raise: `previewDeal(S,{...dealSpec(S,id), px})`.

**Other previews and valuation**
- `previewProxy(S,{by,tgt})` -> `{ok,why,cost,cashNow,cashClose,odds,votes,holders,stag,seat(0|1),day,warnings,timeline}`
- `previewGreenmail(S,coId,as='P',px?)` -> `{ok,why,msg,q,px,premium,amount,odds,standing,gain,held,excise,net,netVsMarket,fromCash,borrow,loan,standstill(day),warnings}`
- `previewDefend(S,coId)` -> `[{how,label,ok,why,cost,effect,...}]`; [] if the company is not public
- `finPlan(S,x,{max,soft}?)` -> the uses, sources, tranches and refi above, plus `cheque, bridge, tcash, chute, adv, finFee, issued, launch, dent, gap`
- `boardView(S,x)` -> `{who,name,odds(null if the player decides),ask,fair,ref,stance,parts:[{k,label,v}]}`
- `tenderOdds(S,x)`, `voteOdds(S,x)` -> `{odds,need,own,exp,groups:[{id,name,stake,p,own,note}]}`
- `dealOdds(S,x)` -> number
- `dealSpread(S,idOrDeal)` -> `{offer,win,px,gross,days,ann,odds,implied,fall,down,ev}|null`
- `hhi(S,ind)` -> number
- `marketShares(S,ind)` -> `{ind,total,fringe,rows:[{id,name,rev,share}]}`
- `antitrustRisk(S,acqId,tgtId)` -> as `anti` above, without hsr

**Helpers**
- `standalone(S,co)`, `unaffected(S,co)`, `fairPx(S,co)`, `offerVal(S,deal)`
- `purse(S,eid,co?,all?)`
- `pillRoom(S,eid,co)`: shares in m, or Infinity
- `standstill(S,eid,coId)`: day, or 0
- `dealsOn(S,coId)`, `dealSpec(S,id)`
- `pastDeals(S)` -> `[{id,kind,by,root,byName,tgt,tgtName,d0,d1,px,eqv,premium,hostile,announced,out:'done'|'dead',why,log}]`
- `RULES`: the constants

Sets `H.dealPx` and `H.onStake`, and chains `H.onControl`.

## Actions
Bidder is `as`, default 'P'.
- `deal.tender` / `deal.merge` / `deal.lbo` `{co, px|premium, pct, mix, debt, min, hostile, keepSeparate, mom}`. `deal.merge` on a company you control is the freeze-out.
- `deal.proxy {co}`. Needs an 8% stake.
- `deal.raise {deal, px, debt?}`, `deal.drop {deal}`, `deal.extend {deal, days?}`
- `deal.answer {deal, yes}`: the player runs the target; otherwise falls through to tenderShares
- `deal.tenderShares {deal, yes}`: tender, merger vote, or proxy vote
- `deal.remedy {deal, yes}`: true accepts the divestiture, false litigates
- `deal.greenmail {co, px?, no?}` -> also `{paid, amount, excise, net}`
- `deal.defend {co, how:'pill'|'redeem'|'knight'|'pacman'|'crown'|'buyback'|'chute'}`
- `deal.cure {co}`: sell back under a tripped pill

## Emits
- **Inbox**: always `kind:'deal'`. Deal-related letters also carry `.deal = id`. None during the prologue.
- **News from HEADLINES**: takeover_rumor, stake_13d, stake_exit, tender_launch/raise/success/fail, merger_announce/close/break, lbo, going_private, white_knight, pill, greenmail, proxy_start/win/loss, antitrust_probe/block/clear, asset_sale, buyback.
- **News with its own text**: `pill_trip`, `recut`.
- **Suits**: kinds `fairness` and `appraisal`, using legal.js's default resolver.

## Behaviour to know
- **100% tender**: closes with a same-day squeeze-out at the same price (DGCL 251(h) style).
- **Pill trip**: 3 trading days to cure, then one free share per share to everyone else (two rights at half price, settled cashless). AI holders sell back automatically.
- **Antitrust**: only 35% of IND.tam counts as the relevant market. On the full figure no merger would ever reach the 1800/100 test.
- **AI bolt-ons**: drawn weekly rather than quarterly, so arbitrage supply is spread out. AI companies avoid 'high' antitrust risk.
- **Displayed odds**: include price drift to the count date and about 10% attrition over a normal timetable.

## Limitations
- Buying past 50% in the open market does not trigger bond puts or loan refinancing. Only deals do.
- A stock merger defers the whole gain; boot is not taxed (corp.exchangeShares).
- Mergers show no integration cost. Same-industry overlap adds a small quality uplift.
- Deals on ch11 targets, or targets with a live LMT, are refused.
- `ai.consider` is used only for raiders' tender reservation prices.

## Core issues (not edited)
1. **state.js newGame**: a raider's anchor stake (50.5-62%) can land on a company where FAM or SPN already holds 18-62%, so holders own more shares than exist. That was 1 of 60 seeds tested. Repro: `newGame({seed:'r'})`, SUDZ holders 71.6m of 68.7m shares, audit fails from day 0. Fix: exclude companies with FAM/SPN holders from the anchor pool, or cap at the float.
2. **ledger.refreshControl** does not cascade. When B's controller changes, companies B controls keep a stale `ctrl`, so `controls(S,'P',sub)` is wrong. I work around it by chaining `H.onControl` in deals.js, so any module that sets that hook must chain it too. A cascade in the ledger would be cleaner.
3. **company.quoteDebt** limits loan-to-value but not leverage; it would lend 13x EBITDA to a biotech. deals.js adds its own cap (about 6.75x or 1.7x the industry norm, and 1.2x coverage). manage.js and lmt.js may want the same.
