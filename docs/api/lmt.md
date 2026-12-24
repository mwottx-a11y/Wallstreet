lmt.js is finished: `js/engine/lmt.js` (1003 lines), `test/lmt.test.mjs` (21 tests), `docs/LMT_MODEL.md` (90 lines).

**Verification**
- All 21 tests pass on the real tree against the current sibling modules.
- The 56-run random-action fuzz had 0 audit failures and 0 impure previews. Ten 6-year integrated runs had one audit failure, a core worldgen bug (see CORE ISSUES).
- In those runs, 21 of 45 companies that filed chapter 11 (47%) had tried an LMT in the prior two years. The target was 40–60%.
- Cost: `previewLmt` about 1 ms, `bestLmt` about 5–12 ms, `docCheck` about 0.3 ms.

Design: `closeDeal()` runs on a cloned capital structure for previews and on the real state at closing. The preview is therefore the closing (tested for the uptier and drop-down).

## EXPORTS
`co` accepts an id or a company object. Pure unless marked [mutates].

- `LMT_KINDS`: `{uptier, dropdown, doubledip, pariplus, ae, exchange, d4e, buyback}` → display names.
- `docCheck(S,co)` → 8 items `[{kind,name,label,status:'open'|'contested'|'barred',capacity($),merit,reasons[],targets[classIds]}]`. Returns `[]` if dead, ch11 or unknown.
- `docRead(S,co)` → per document `[{id,name,rank,rankName,silo,face,votes,disregarded,ids[debtIds],ebitda,yours,block,toBlock,provisions:[{key,label,text,tone}]}]`.
  - `tone` 1 protects the lender, -1 is a gap.
  - `toBlock` is the face the player still needs for a blocking position.
- `classesOf(S,co)` → voting classes `[{id,rank,silo,loan,name,inl,doc,docs,ds[],w{eid:votes},wd,tot,aff,face,issued}]`. Class id is `'CA'+rank` for a shared credit agreement, otherwise the debt id.
- `previewLmt(S,spec)` → `{ok,status,kind,co,spec(normalised, all defaults filled),blocks[],reasons[],capacity,votes,litigation,before,after,evs[3],valueTransfer[],warnings[],moved,eqPct,proceeds,exchanged,forgiven,score,board,msg}`
  - `votes`: `{need,have,odds,classes:[{id,name,inl,face,need,thr,have,max,odds,pass}],table[],worth?}`. `have` is the expected share.
  - `litigation`: `{merit(plaintiffs' odds),claims:[{claim,merit,text,how?}],exposure($ they could plead),plaintiffs:[{eid,name,loss}],remedies:[{key:'damages'|'unwound',p,title,text,amt}],yours:{share,amt}|null}`. `remedies` are what a win could mean and how likely each is; `yours` is the player's part of a damages award if the player's paper is in the deal.
  - `worse`: what the creditors outside the deal lose at the market (the table's losses). `self`: `{paid,worth,dev,minority,dmg,exposed,heat}|null`, a controller lending to its own company.
  - `before`/`after`: `{rows[],debt,cashInt(cash only),interest(incl PIK),cash,liquidity,nextMaturity:{d,id,name,face,yrs}|null,lev,h,imminent,equity,silos[]}`
  - rows: `{id,rank,rankName,name,silo,guar,claimX,face,commit,rec:[stress .65x, market, upside 1.35x],px,val,cpn,pik,mat,stripped,isNew}`
  - `valueTransfer`: `[{key:'part'|'late'|'money'|'out'|'other'|'equity'|'advisers',who,before,after,d,stressBefore,stressAfter,ds,names[]}]`
  - `proceeds`: `{gross,oid,backstop(paid in kind),consent,advisers,spent,net}`
  - `board`: null if the player controls the company, else `{accept,why}`.
  - If `ok` is false: `after`, `evs` and `proceeds` may be null and `score` and `board` are absent. `before` and `evs` are filled when the block comes from the documents or active-deal check rather than bad input. `votes` and `litigation` are always well-formed.
- `voteTable(S,spec)` → `{ok,msg,need,have,odds,classes,table}`.
  - Table row: `{cls,clsName,clsInl,eid,name,fk,face,pct,role,lean -1..1,p,vote,bound,in,out,sq,why,line}`
  - `role`: `'lead'|'invited'|'late'|'outsider'|'affiliate'`. `vote`: `'yes'|'no'|'undecided'|'none'`.
  - `in`, `out` and `sq` are each `{val,stress,mkt}` per $1 of old paper.
  - `line` is a quote from the fund, or null. For `ST`, `p` is turnout.
  - Deals that need no vote return `need` 0, `odds` = funding odds, and rows showing the effect on bystanders.
- `launchLmt(S,spec)` [mutates] → `{ok,msg,id,lmt}`, or `{ok:false,msg,preview}`.
- `lmtActive(S,coId)` → L or null.
- `bestLmt(S,co,n=1)` → ranked previews.
- `aiLmt(S,co,{keen=.55,fresh=195})` [mutates] → true if a deal is now, or already, under way. It self-limits to one try per `fresh` days via `co.lmtTry`.
- `coopStatus(S,coId)` → `{active,pct,majority,lead,exp,members[{eid,name,face,pct}],list[{cls,name,inl,lead,leadName,d,exp,members,pct,majority,blocking}]}`
- `coopsOf(co)`.
- `resolveLmtSuit(S,suit,'win'|'lose'|'settle'|'void',{remedy?,f?})` [mutates] → `'damages'|'unwound'|'upheld'|'settled'|'moot'|'void'|null`. Registered as `onSuit('lmt')`. `'win'` means the plaintiffs win; for an uptier the court then picks damages (55%) or an unwind by `S.rng`. `remedy` and `f` (award as a share of `L.lost`) are for previews and tests.
- `previewLmtSuit(S,suitId|lmtId,est?)` → null, or the case tried on a copy: `{lmt,suit,co,coName,kind,kindName,seat:'dft'|'plf'|null,issuer,share,lost,claim,est,now,settle,trial[],ev,msg}`.
  - `now`: `{rows[],co:{debt,interest,cash,equity}|null,you}`. `settle` and each of `trial` add `{key,p,title,text,cash,pays:[{eid,name,amt}],gets:[...],gone[]}`. `p` is null for `settle`; the `p` in `trial` sum to 1 (`damages`, `unwound`, `upheld`).
  - rows are preview rows plus `was:{name,rank,rankName,face,px}|null` (null: new) and `moved`. `gone` lists tranches that disappear.
  - `you`: the player's group in this company `{face,val (at market),stress (bad year)|null,eq (shares),cash (change),total,d (change in total against now)}`.
  - `ev`: probability-weighted `d` over `trial`. `msg` is the whole thing as sentences.
- `remedies(kind,lost?)`, `worseOff(L)` (works on old saves).
- `tally(S,L)` → per target class `[{id,name,inl,face,need,have,exp,rows:[{eid,name,pct,signed,exp,state,role,lean,bound}]}]`; `liveOdds(S,L,t?)` → chance of passing from here.
- `previewSweeten(S,{lmt,fee?,roll?,...})` → `{ok,msg,was,odds,preview}`: the odds now and after, exactly as the action will leave them.
- `seatCheck(S,{lmt,as?,amt?})` → `{ok,msg,rule,share,take,open,ask,cost,can,odds}`. `ask` is the least new money that buys a seat (0: the votes alone will do; null: none left), `cost` its price in cash, `rule` the reason in words, `odds` the chance the deal closes (not the chance of a seat).

## SPEC FIELDS
All optional except `co` and `kind`. An out-of-range value gives `ok:false`.
- **Common:** `target` (debt or class id), `lead[eids]`, `days` 10–20, `sweet` 0–.05 (cash consent fee), `commit{eid:$}`.
- **New money** (uptier, dropdown, doubledip, pariplus): `newMoney`, `oid` .8–1 (price), `T`, `cpn` (spread), `pik`, `backstop` 0–.15.
- **uptier:** `outs` 'excluded'|'tier'|'ratable', `roll`, `late`, `strip`.
- **dropdown, pariplus:** `ipPart` 0–1, `segs[ids]`, `release`.
- **ae:** `ext` (years), `fee`, `bump`, `min`, `tighten`.
- **exchange:** `ratio`, `late`, `deathtrap`, `rank` 20|30, `cpn` (fixed), `T`, `pik`, `strip`, `min`.
- **d4e:** `part`, `eqPct`, `min`.
- **buyback:** `debt` or `target`, `face`, `px`. Closes at once.

## ACTIONS
All return `{ok,msg,...}`; `as` is optional everywhere.
- `lmt.launch {co,kind,...spec,replaces?}`: issuer side. `replaces` = id of the running deal when switching to a rival's offer.
- `lmt.propose {co,kind,...spec}`: lender side. An uptier needs at least 5% of the first-lien paper. The board may decline, returning `preview`. `commit` defaults to `{as:newMoney}`.
- `lmt.propose` signs the proposer's own paper into the deal.
- `lmt.sweeten {lmt,fee?,roll?,ratio?,late?,oid?,backstop?,bump?,eqPct?,cpn?,min?,outs?,lead?}`: `fee` adds to the existing one. Returns `odds,was`.
- `lmt.drop {lmt}`
- `lmt.join {lmt,amt}`: returns `amt` accepted, capped at what is open.
- `lmt.vote {lmt,yes:boolean}`
- `lmt.coop {co,cls?,leave?}`: returns `pct,members,exp`.
- `lmt.sue {lmt}`: returns `suit,merit`. A second plaintiff joins the existing suit.

Players may only commit money they control, and cannot sign for others.

## STATE
- `S.lmts[] = L {id,co,kind,spec,by,front,d0,exp,early,stage:'soliciting'|'closed'|'failed'|'dropped',done,d1,why,signed{},refused{},tbl{eid:{p,lean,role,bound,pct}},need,have,odds,merit,claims,ids[],silo,ratio,result{raised,rolled,fees,advisers,moved,eqPct,h0,h1,cured,transfer},rival{by,kind,swing,spec,d}|null,suit,plf,lit:null|'pending'|'upheld'|'settled'|'unwound'|'damages'|'moot'|'void',res:{how,d,paid,pay{eid:$},get{eid:$},net (player's group),text},out{eid:loss},took{eid:face rolled} (uptier),lost,from (exchange: old rank),undo,terms,log[{d,t}]}`; `result.worse`
- `co.lmt = [{d,kind,ids,lmt,lit?}]` (`lit` once a court has dealt with it)
- `co.coops = [{cls,lead,mem,d,exp}]`
- `co.lmtTry`, `co.coopTry`
- `co.silos[z] = {id,name,ip,ipPart,d}`
- `docs.stripped`, `docs.cov.w`
- `S.ents[fund].rel` is a number from -1 to 1.

## INBOX AND NEWS
- **Inbox kinds:** `lmt_invite, lmt_notice, lmt_rival, lmt_coop, lmt_closed, lmt_failed, lmt_suit, lmt_verdict, lmt_pitch, lmt_waiver`.
- **News keys:** all 13 assigned, plus three with inline headlines not in newsdesk.js: `d4e`, `debt_buyback`, `lmt_fail`.
- The quarterly hook runs revolver covenant tests and waivers.

## KNOWN LIMITATIONS (also in the doc)
- The new-money tranche keeps its priority when an uptier is unwound, and the extended maturity stays.
- Lenders do not price the damages they might owe when they decide whether to sign, and the company does not indemnify them.
- Intercreditor caps on first-lien debt are a warning, not a block.
- Second-lien holders do not vote on an uptier.
- A second uptier over existing super-priority debt is barred.
- COD income is measured on face, not issue price.
- An A&E can leave two revolvers. `company.financing()` sweeps only the first it finds.
- Case citations in `docs/LMT_MODEL.md` are from memory. Have a lawyer check them before the doc is relied on.

## CORE ISSUES
1. **`state.js newGame`, over-issued shares.** A raider's anchor stake (50.5–62%) can land on top of a family or sponsor block, so holders exceed 100% of shares and `audit()` fails from day 1. Repro: seed `'d'`, scenario `'junk'`, SUDZ, 24.13m held of 23.05m. The anchor should be capped at `publicFloat(co)`, or skip companies with FAM/SPN blocks.
2. **`debtPx`, near-dated paper** (not a blocker). A loan due in months at a company that cannot repay it still trades near par. I handle this inside the LMT value lens (`val`, using `imminent`), so preview `val` can differ from `px`. The UI should show both.
