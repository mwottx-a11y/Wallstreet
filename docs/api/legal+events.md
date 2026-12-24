DONE: js/engine/legal.js, js/engine/events.js, test/legal-events.test.mjs. The 23 tests pass on the full tree in about 30 s on the loaded box. I also ran multi-year runs on several seeds in all four scenarios (modern, bust, junk, binge) with the full engine. The audit was clean except for a worldgen bug in the core (issue 2 below). My two modules cost about 8% of a tick.

## legal.js exports
- `onSuit(kind, fn(S,suit,outcome))`: hoisted, so it is safe to call at module load. `outcome` is from the plaintiff's side: 'win' | 'lose' | 'settle'.
  - With no resolver registered, the defendant pays an award of .36-1x the claim.
  - With a resolver, the resolver owns every consequence. That includes 'settle': the parties agree "terms" and legal.js moves no cash, unless the suit was filed with `money:true`.
- `fileSuit(S,{kind,plf,dft,co,amt,merit,days,ref,title,auto=true,quiet,loud,money})` -> suit | null. plf may be 'PUB', 'ST', 'SEC' or an id.
- Suit = `{id 'L..',kind,title,plf,dft,co,amt,merit,d0,due,ref,judge,status:'open'|'win'|'lose'|'settle'|'void',stage:'filed'|'inquiry'|'wells'|'court',res,spent:{plf,dft},offer:{from,amt,terms?,d,exp}|null,award,d1,cash}`. Commission suits also carry `disg,pen,sev,coop`. Closed suits stay in S.suits for 260 days.
- `payJudgment(S,suit,amt)` -> cash paid. A shortfall becomes a "Judgment Claim" note held by a named plaintiff; otherwise it is added to otherL.
- `docket(S,{all})` -> views; `suitView(S,id)` -> view | null (pure). View = `{id,title,kind,status,stage,seat:'plf'|'dft'|null,plf,dft,plfName,dftName,co,amt,est,ev,lo,hi,burn (per month),days,d0,due,judge,offer,spent,award,d1,ask (sec only),coop,advice}`. Show `est`, never `suit.merit`.
- `previewSettle(S,{suit,amt})` -> `{ok,msg,seat,amt,odds,ev,est?,lo?,hi?,offer?,terms?,ask?,bar?}`
- `previewSue(S,{co|eid,kind,amt?})` -> `{ok,msg,kind,dft,dftName,claim,est,days,fee,burn,ev,grounds[],remedy}`
- `SUE_KINDS` = {refused, oppression, rival, books} -> label
- `previewLobby(S,{amt?,aim:'both'|'anti'|'heat',as})` -> `{ok,msg,amt,anti,heat,days,backfire,suggest}`
- `previewCooperate(S)` -> `{ok,msg,cost,matter?,heat?}`
- `lobbyShield(S,'anti'|'heat')` -> multiplier <= 1 (deals.js already uses it)
- `addHeat(S,eid,amt,why)` -> change applied. Companies pass heat up to their controller.
- `heatView(S,eid='P')` -> `{heat,band,log[],susp[{d,co,name,sd,amt,profit,r,sev,why,pts}],sanc[{d,how,amt,co}],barred,odds (of an inquiry, per quarter),matter (suit id),lobby,pending}`
- `isBarred(S,eid)`
- `insiderCheck(S,eid,coId,amt,side ±1|'buy'|'sell')` -> `{flagged,sev,why[]}`. The trade is judged one day after the next report, trial result or guidance, on the two-day move net of the index.
- `isInsider(S,eid,coId)` -> bool; `insiderWhy(S,eid,coId)` -> `[{k:'tip'|'committee'|'deal'|'control'|'board'|'holder',sev,txt}]`
- `previewInsider(S,eid,coId)` -> `{insider,why[],sev,report (day),window:'open'|'closed',risk:'none'|'low'|'material'|'high',msg}`
- `previewSwing(S,eid,coId,q signed)` -> $m the company would reclaim
- `newsBreak(S,coId)`

**Actions (all act as 'P' unless noted)**
- `law.settle {suit,amt?}` returns `settled:true|false`. ok:true with settled:false means the other side declined; retry after 10 days.
- `law.fight {suit}` refuses an offer, or sends a Commission matter to trial.
- `law.sue {co|eid,kind,amt?}` returns `suit`.
- `law.lobby {amt?,aim?}` (`as` may be a controlled company)
- `law.cooperate {}`
- `law.silence {}`: no effect, a letter button.

**State added**
- S.flags.law = {tr,ss,lobby,ref,sued}
- S.ents[x].heat, heatLog, susp, sanc, barred{d,until,why}, coopDay
- co.legal = litigation reserve, included in otherL

**The Commission:** inquiry 45-90 days -> Wells-style letter, 20 days -> court 190-380 days. A bar removes only board-won control (boardBy), never majority control. A repeat offender who loses at trial can be jailed through career.finish(S,'jailed').

## events.js exports
- `companyEvent(S,co|id,key?,sev?)` -> `{key,co,sev,move}` | null. Keys: recall, breakthrough, trial_win, trial_fail, strike, strike_end, hack, contract_win, plant_fire, lawsuit, ceo_out, ceo_in, takeover_rumor, guidance_up, guidance_down, fraud.
- `reprice(S,ids[])`: noise-free, idempotent, same-day re-mark. It also fixes the index, pd and pw. Any module that changes fundamentals can use it.
- `industryEvent(S,ind?)`, `geoShock(S)`
- `catalysts(S)` -> `[{co,name,kind:'trial',due,d}]`: a public calendar of dated drug-trial results, useful for options screens.
- `floatCompany(S,{ind,rev,q,g,lev,own:'SPN'|'FAM'|null,name?})` -> company; `newName(S,ind)`
- `intel(S,coId)` -> `{co,mkt,est,gap,err,rows[],live,rot,trial,trialOdds,bid,report}` (pure). This is the best blend of everything bought; use it in the UI.
- `recordIntel(S,'research'|'tips',co,est,err,more)`, `tipCost(S,co)`, `researchCost(S,co)`
- `previewTip(S,{co})` -> `{ok,msg,cost,err,wrong,exp,expName}`; `previewResearch(S,{co})` -> the same without `wrong`
- `buyTip(S,{co})` -> `{ok,msg,est,mkt,gap,cost}`
- `previewChoice(S,{id,how})` -> `{ok,msg,cost?,raise?,odds?}`

S.flags.research[co] and S.flags.tips[co] = `{d,exp (day the information goes stale),est ($m true run-rate EBITDA after head-office cost),err (1 sigma as a fraction),mkt,gap,cost,src:'research'|'books'|'tip',rot?,trial?,trialOdds?,bid?}`.
- A typical hidden surprise is about 3%. Tips have err .006 and 17% are false; research has err .014.
- `rot` = the accounts look fraudulent. About 1-2 frauds a year lie hidden for 60-300 days before surfacing.

**Actions**
- `tip.buy {co}`, `tip.pass {co}`, `research.buy {co}`
- `ev.choose {id,how}`: strike 'settle'|'hold', recall 'full'|'quiet'; for companies the player controls.

**State:** S.flags.evt. **Do not show `.rot` or `.trials[].win` in the UI.** An interim chief executive has `co.ceo.interim=true`; a normal `mg.hire` clears it.

## News and inbox
- **News keys that are not in HEADLINES (sent with hl/body):** industry, trial_date, ipo_filed, ipo_pulled, lawsuit_settled, lobby. The weekly market_up/down/flat item carries `n.wrap={r,up:[[id,ret]],dn:[[id,ret]]}`. I also emit vix_spike, credit_crunch and credit_thaw.
- **Inbox kinds:** 'suit', 'settle' (ref = suit id), 'sec' (ref on the inquiry and Wells letters), 'legal' (short-swing), 'event', 'tip'.

## Rates from the full-engine runs
- About 140 company-event headlines a year, including follow-ups, class actions and manage.js chief-executive changes; about 125 when only my two modules and the core run. The brief asked for 90-130. To lower it, reduce `chance(S, .27)` in events.js daily().
- 253-277 listed companies, about 7-10 IPOs a year, 4-5 industry events a year, about 1 geopolitical shock a year.

## Requests to the integrator
1. deals.js should refuse a new proxy fight when `isBarred(S,'P')`. I only strip board-won control each week.
2. trade ticket: show `previewInsider` and `previewSwing`.

## Known limitations
- Nothing is embargoed: tips and research arrive at once.
- Rivals gain heat at random as well as through addHeat; they settle or lose at trial but are never jailed.
- Civil suits with the default resolver are struck out when the defendant enters chapter 11, and the reserve stays in otherL as a claim. Suits with their own resolver (lmt) keep running.

## Core issues found (not edited)
1. **sim.step:** closeQuarter runs after marketDaily, so results are published a day before the price moves, which is free money. I worked around it by repricing that day's reporters in events.daily. A proper fix is to re-mark each company right after closeQuarter; my call then changes nothing.
2. **state.newGame:** a founding-family stake below 50% does not stop a raider "anchor" stake of 50-62% in the same company, so holders can own more than 100%. 3 of 100 seeds fail the audit at day 0, e.g. bust/s0 and junk/s11 (SUDZ), binge/s13 (DUNL). Fix: cap the anchor at publicFloat.
3. **util.px** uses toLocaleString and takes about 4-8% of a tick; a toFixed version would be cheaper.
4. **company.js:** `else H.onReport && 0;` does nothing.
5. **corp.killCompany** leaves full price histories on dead companies. My yearly step trims pd, pw and q after 260 days.
