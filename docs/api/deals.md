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
- Value: `unaffected, fair, hi52, premium, premFair, premHi, eqv, ev, evEbitda, own, buy(shares, m)` For the player `unaffected` also adds back what his own selling has taken off the price (`lean` in market.js).
- Money: `equity (= cashClose, the acquirer's cheque), cashNow (launch cost today), cashClose, cashNeed (total), purse, gap, su:{uses:[{k,label,amt}], sources:[same], total}, debt, maxDebt, breakFee, reverseFee`. `fin.topup` is what the bidder would pay of other bidders' break fees because the target cannot; `gap` and `cashNeed` count it, `cashClose` does not Both fees are 0 when bidder and target answer to the same person (`inHouse(S,d)`).
- `quotes:[{label,at,kind,rank,amt,T,fix,cpn,all,fee,rec,ok,why}]`
- `refi:[{id,name,rank,face,px,cost,how:'put'|'repay'|'convert'|'cancel'|'amend'|'ports'|'stays'}]`
- `pf:{who,lev0,lev1,cov0,cov1,debt0,debt1,h0,h1,ebitda1,int1,ltv1}`
- `fin` (the full finPlan), `board` (boardView), `holders` (tenderOdds or voteOdds)
- `anti:{ind,name,hhi0,hhi1,delta,share,tshare,level:'none'|'low'|'review'|'high',second,remedy,block,hsr:bool}`
- `defences:[{id,label,text,sev 1-3}]`, `timeline:[{day(absolute),label}]`
- `accretion:{eps0,eps1,pct,shares0,shares1,ownedByTarget,synergy,pe0,peTgt}|null`
- `odds, warnings[]`
- `nw0, nw1, nwText`: the player's net worth today and on the day after closing if markets stand still, and the same in a sentence or two to print. `null` when the bidder is not in the player's group or the financing does not hold. Computed from the undisturbed price and the balance sheet after closing. Against 27 closings with the market frozen the error was 0.01% of net worth at most. Against 38 played through day by day, all of the error being market movement in between: 24 bids by the player had a median error of 0.3% of net worth and a worst of 2.8%; 14 bids by a company the player holds 52% of had 2.1% and 6.3%, because the rest of that company moves too.
- `belief`: 0-1, how far the market takes this bidder at its word (`credence`). Warned about below 1.
- `margin`: `{loan, spare, fall}` when a person bids, else null. The loan and the room left on the day after closing, and how far everything held may drop before the broker calls (null if it cannot come to that). Warned about below 30%.
- `accretion` is a year's net income as `closeQuarter` would book it: overlapping divisions merged, head office, the acquirer's depreciation life, goodwill written down, the interest cap. Over 17 mergers run to closing it is 0.8 points out on average (bias 0.3). It was 23 points too rosy before. With `keepSeparate` nothing is folded in and none of that is charged.
- `odds` do not change on launch. The high of the past year is the one before the offer, the shock is measured on the undisturbed price, and `ai.gatecrash` and `contest` judge the target as it stood before the bid.
- `fairness:{p,merit,amt,kin,over}`, also exported as `fairness(S,d)`. `p/merit/amt` is the suit of the target's own outside holders. `kin` is everybody else's, a group.js dealing or null: holders of a half-owned parent that sells its subsidiary to the controller too cheaply, or of a company that buys something of his too dearly (`over` is the bidder's row, when it is that). Its `why` refuses the bid. A majority-of-the-minority vote helps with the first only, and only where a vote is held: a private company has none, nor has a tender. Prices are judged against the day of the agreement (`d.fv`).
- An invalid spec returns only `{ok:false,why,msg,warnings}`. An unaffordable one returns everything with `ok:false`.
- Pass `max:false` to skip maxDebt. Full preview costs about 5 ms.
- For kind 'proxy' it returns previewProxy's shape.
- To preview a raise: `previewDeal(S,{...dealSpec(S,id), px})`. With `revise` set the preview starts from the live offer and takes the steps `raiseOffer` takes (board thinks again, clearance kept, no launch cost, lenders may resize), so its odds are the odds after the raise. It is allowed during a debt exchange at the target, as the raise is.

**Other previews and valuation**
- `previewProxy(S,{by,tgt})` -> `{ok,why,cost,cashNow,cashClose,odds,votes,holders,stag,seat(0|1),day,warnings,timeline}`
- `previewGreenmail(S,coId,as='P',px?)` -> `{ok,why,msg,q,px,premium,amount,odds,standing,gain,held,excise,net,netVsMarket,fromCash,borrow,loan,standstill(day),warnings}`
- `previewDefend(S,coId)` -> `[{how,label,ok,why,cost,effect,...}]`; [] if the company is not public
- `finPlan(S,x,{max,soft}?)` -> the uses, sources, tranches and refi above, plus `cheque, bridge, tcash, chute, adv, finFee, issued, launch, dent, gap`
- `boardView(S,x)` -> `{who,name,odds(null if the player decides),ask,fair,ref,stance,parts:[{k,label,v}]}`
- `tenderOdds(S,x)`, `voteOdds(S,x)` -> `{odds,need,own,exp,groups:[{id,name,stake,p,own,note}]}`
- `dealOdds(S,x)` -> number. For the player it counts a rival already standing below his price: see `comeback`.
- `comeback(S,x)` -> `{by, name, v, p, gone, stuck, d}` or null: the best standing rival the player's price is not below, the chance it is back on top by the count, the chance it has given up by then, and whether the board has signed with it and wants 2.5% more to look elsewhere. Worked out from how reserves are drawn, never from the reserve the bidder has. `previewDeal().comeback` is the same without `d`.
- `dealSpread(S,idOrDeal)` -> `{offer,win,px,gross,days,ann,odds,implied,fall,down,ev}|null`
- `previewDrop(S,id)` -> `{ok,fee,free,excuse(text|null),sold,cred0,cred1,past,heat,msg,warnings}`: what withdrawing costs. Print `msg` and `warnings` in the withdraw sheet.
- `biddable(S,coId,eid='P')` -> `{ok,need,equity,debt,refi}`: could this purse plausibly bid for control. A few ms for the whole market. Agrees with a search over tender and buyout previews on 98-99% of companies at Associate and Partner.
- `previewShop(S,coId,as='P')` -> `{ok,why,fee,buyers,trade,px,lo,hi,dry,fair,held,ripe,days,warnings}`: putting a company you control up for sale (`deal.shop {co}`). Buyers start from the price without what the owner's own buying, or the company on his orders, has lately put on it (`lean`); a warning says so. `lo` and `hi` are what the letter would say today, held down by what buyers' bankers believe. `dry`: no offer would be worth making.
- `exitView(S,coId)` -> `{buyers,trade,px,lo,hi,dry,years}`: the same for a company somebody has not bought yet, as if run for a year and a half.
- `cheapestMajority(S,eid='P')` -> `{co,name,q,cost,px,stake,ok,short,loan}|null`: the cheapest listed company whose 50.1% can be bought in the market today with one `eq.trade {co,q}`. Skips companies with a pill, a controller, a live deal or a standstill. `loan` is the part of the cost that would be margin debt.
- `credence(S,eid)` -> 0-1, `walkouts(S,eid)` -> `[{d,co}]`
- `hsrView(S,eid,co)` -> `{room,line,held,plan,filed,until,clear}`; `hsrRoom(S,eid,co)` -> shares that may still be bought before an antitrust filing is needed, or Infinity; `previewHsr(S,eid,co,q)` -> `{now,held,file,fee,until,text}` for an order of q shares
- `hhi(S,ind)` -> number
- `marketShares(S,ind)` -> `{ind,total,fringe,rows:[{id,name,rev,share}]}`
- `antitrustRisk(S,acqId,tgtId)` -> as `anti` above, without hsr

**A company of the player's that pays in shares** (`d.gv`; nothing here applies to anybody else's deals, to cash, or to a deal from an older save)
- `ownVote(S,x)` -> `{needed, settled, odds, need, own, exp, groups, issued, gain}`: its own holders are asked when it issues a fifth or more of what it has outstanding (NYSE 312.03(c), Nasdaq 5635(a)). A majority of the votes cast, his group's own among them; more than half of the votes settles it. `dealOdds` multiplies by it, `previewDeal` returns it as `own2` and says it in `warnings`. A "no" costs the reverse fee if the agreement is signed (in a merger of equals, nothing). An exchange offer asks at its first full count, and a private target waits 35 days for the meeting.
- `previewDeal` also returns `after` (merge.js `afterwards`: who runs it then), `gain` (`d.vs`), `p1` (a share of the issuer after closing), `ratio`, `moe`, `answers`, `flip`.
- The other board prices his shares on the true accounts (merge.js `diligence`, `marked`), never above the screen in a takeover.
- A special dividend or a rights issue of the issuer before the closing raises the ratio (`makeGood`); splits of either company rescale the terms; after the signing it may not spin off a division or buy its own shares; and group.js `promised` lets nothing leave it for less than it is worth.
- A merger of equals: `docs/api/merge.md`. `equalFee(S,d)`: what either side owes for leaving. Helpers it uses: `draftOf`, `rivalOf`, `calledBy`, `runNI`, `sameTrade`, `scale`.

**Mutating helper**
- `hsrHold(S,eid,co,q)` -> `{now,held,until,fee,order,msg}`: files if nobody has, and leaves the part of the order that would cross the line resting as a worked order. The caller buys `now` shares and appends `msg`.

**Helpers**
- `standalone(S,co)`, `unaffected(S,co)`, `fairPx(S,co)`, `offerVal(S,deal)`
- `purse(S,eid,co?,all?)`
- `pillRoom(S,eid,co)`: shares in m, or Infinity
- `standstill(S,eid,coId)`: day, or 0
- `dealsOn(S,coId)`, `dealSpec(S,id)`
- `pastDeals(S)` -> `[{id,kind,by,root,byName,tgt,tgtName,d0,d1,px,eqv,premium,hostile,announced,out:'done'|'dead',why,log}]`
- `RULES`: the constants

Sets `H.dealPx`, `H.onStake` and `H.buyRoom(S,eid,co)` (shares a worked order may still buy today: `hsrRoom`, and none while the bidder's own tender is open, Rule 14e-5), and chains `H.onControl`.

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
- `deal.file {co}`: file for antitrust clearance ahead of buying, for example before a negotiated block. Returns `{fee, until}`

## Emits
- **Inbox**: always `kind:'deal'`. Deal-related letters also carry `.deal = id`. None during the prologue.
- **News from HEADLINES**: takeover_rumor, stake_13d, stake_exit, tender_launch/raise/success/fail, merger_announce/close/break, lbo, going_private, white_knight, pill, greenmail, proxy_start/win/loss, antitrust_probe/block/clear, asset_sale, buyback.
- **News with its own text**: `pill_trip`, `recut`.
- **Suits**: kinds `fairness` and `appraisal`, using legal.js's default resolver.

## Behaviour to know
- **Withdrawn bids**: an announced offer dropped by its bidder without cause halves its credibility (`S.flags.ma.walk`), and it recovers over two years or when a bid closes. The price then moves `belief` times as far on the next announcement until an agreement is signed, 13D filings lose the same share of their effect, and boards mark the bidder down (part `cred`). From the second within two years the Commission notices: heat 3 times the count, section 14(e) and Rule 14e-8 being the reason. Causes that excuse it: a higher rival, new defences, the agencies, a material change, chapter 11, an expiry at which the shares did not come. Having sold target shares while the offer was open voids every excuse and adds heat. A closing that fails because the bidder's own money is missing counts too.
- **Dealing with yourself**: when the target's controller is the bidder's, the price is compared with what a share was worth on the day of the agreement, through every layer of the group. Above it, up to 15% is allowed when at least a tenth of the target belongs to outsiders who are paid the same (that is what buying them out takes), and nothing when it does not. A bid for a company the group only holds shares in is compared with 1.15 times the higher of fair value and the undisturbed price. The difference goes through group.js.
- **Freezing out a minority with the company's own money**: control does not change, so the old lenders stay and their documents count. The target puts up no more cash and borrowing than `payRoom` allows (`fin.held` says what stopped it).
- **Payouts before closing**: a special dividend cuts the price of every pending offer for the company by the same amount (`H.onPayout`).
- **Selling the company**: `S.flags.ma.shop[co]` and, once an offer has come in privately, `S.flags.ma.know[co]` hold the group's economic stake, swaps and options included, when only the controller knew, and the most it reached. What was added is a dealing at the sellers' cost when the bid arrives or is announced.
- **Staggered boards**: annual meetings are 260 trading days apart. After winning one class the next slate can be nominated from 60 days before the next meeting, and the vote is not held sooner than that meeting.
- **Pill and control**: buying past 50% in the same stroke that crosses the trigger does not save the buyer. The rights flip in unless the stake is back under the line in three trading days, and the new board cannot redeem them.
- **Premerger filing on market purchases (player only)**: the line is $133.9m (2026). Up to 10% a holder is assumed to be passive and exempt. With a live bid or slate, a seat, or a 13D on file, the dollar test applies whatever the percentage. Holders of more than half are exempt. A filing takes 22 trading days and lasts five years if used within one. Until market.js and trade.js respect `H.buyRoom` / `hsrHold`, a purchase that crosses the line is met by a corrective filing: free of penalty the first time, fined after that.
- **Letters**: a letter that quotes an offer price closes when the price changes, when the board answers, when a later letter covers it, or when the deal ends (`done` and `lapsed` set, `result` says why). Holders and owners who had not answered, or who said no to less, are asked again at the new price.
- **Odds** of every announced offer for a company are recomputed the moment any of them is announced, raised, signed, refused or withdrawn.
- **100% tender**: closes with a same-day squeeze-out at the same price (DGCL 251(h) style).
- **Pill trip**: 3 trading days to cure, then one free share per share to everyone else (two rights at half price, settled cashless). AI holders sell back automatically.
- **Antitrust**: only 35% of IND.tam counts as the relevant market. On the full figure no merger would ever reach the 1800/100 test.
- **AI bolt-ons**: drawn weekly rather than quarterly, so arbitrage supply is spread out. AI companies avoid 'high' antitrust risk.
- **Displayed odds** include what the price may do until the count. `wander` is how far it strays in a day, `uphill` which way it is expected to go (towards what bankers call fair, except in a recession), and `PULL` what either does to the holders' log-odds. For the player's own offers they are the chance if nothing more is done: a tender is counted up to four times (`counts`: the first count and three extensions, each with a fresh mood and a price that has walked on), the directors answer looking at the same price (`tendered`, `HEED`), a pill holds until they give way (`refused`), and rivals come as often as `crowd` says. For other people's bids, about 10% attrition over a normal timetable as well, and what a refused bidder usually does next. `tenderOdds` is the first count alone. The pending vote on a merger or buyout is one its board has signed.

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
