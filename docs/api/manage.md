DONE: `/home/user/Wallstreet/js/engine/manage.js` and `/home/user/Wallstreet/test/manage.test.mjs`. No other project files were touched.

**Tests.** 22/22 pass against the live tree with the current siblings, and against an isolated tree of core, data and manage.js with placeholder siblings.
- The random-owner driver ran 13 seeds of 1.5-3 years on the live and isolated trees, across all four scenarios. `audit` was clean after every action, sampled previews left S unchanged, and refused actions left S unchanged.
- For the balance-sheet actions, post-action `co.px` matches `preview.after.pps` to about 1e-15.
- The test file takes about 19 s on an idle machine. It took 40-80 s here while other agents were running.

## Conventions
- `co` accepts an id or a company object. Every preview is pure and returns at least `{ok, why, warn:[str]}`; most also return `msg`. A refusal is `{ok:false, why, msg, warn:[]}`.
- Actions return `{ok, msg, ...}` and refuse whatever the preview refuses.
- `as` defaults to `'P'`. For company actions, whoever controls `as` must also control `co`. Raiders act with `as:'Rxx', ai:true`.
- **Snap** (`before` / `after`): `{rev, ebitda, fcf, int, cash, debt, netDebt, lev, netLev, cov, liq, h, pd, rat(notch), rating(str), ev, v, ltv, eqv, shares, pps, tranches:[{id,name,rank,face,cpn,fix,px,rec}]}`. `lev` or `cov` of 99 means "not meaningful" (show n/a). The new tranche has id `_new`.
- **Take** (personal): `{who, pct0, pct1, stake0, stake1, cash(after dividend tax), up(look-through cash stuck in group companies), spent, total}`.
- **Doc lines** (`docs`): `[{id, name, test:'debt'|'cov'|'rp', term, room(null = unlimited), need, ok}]`.
- **Consent** (`consent`): `{needed, ok, cost, list:[{id,name,loss,fee,cost,ok}]}`. Pass `consent:true` to pay lenders to waive.
- **Solvency** (`solvency`): `{grade:'sound'|'thin'|'unsafe'|'insolvent', tests:[{name,ok,val,text}]}`.

## Exports
- `previewAct(S, action)` dispatches to the right preview for any `mg.*` payload except `mg.bid`. It is the easiest route for the UI.
- `snapshot(S,co)` → Snap; `solvency(snap)`; `interest(S,who,co)` → look-through economic share; `restrictedCash(S,co)` → sale proceeds under sweep.
- `project(S,co,{mg,ceo,years=5})` → `{path:[quarterly {y,rev,ebitda,mgn,q,fcf,cum,ev,eqv,pps}], rows:[same + irr, at y = 1,3,5]}`.
- `selfDealRisk(dmg,dev,S?,co?)` -> `{heat,p,amt,merit}`: what `selfDeal` will do, for previews to quote. With `S` and `co` it counts earlier dealings of the year. See docs/api/group.md.
- `project` grows revenue with `GROW` from company.js, the constants the engine itself uses. It lets the market's mood, the industry's, order flow and interest rates drift back to normal at the engine's own speeds, reads growth from published figures and not from the hidden phase, and earns the short rate on cash that piles up. Against 60 companies and 11 engine runs of three years it is within 6 points of the median in total return, and within 5 of the Lab's consensus.
- `mg.policy` bumps the career counter `policy` when the player gives the order.
- `payRoom(S,co)` -> `{cash,debt,all,name}`: what a company may hand its holders before its lenders can object; `payable(S,co,amt)` -> null or the reason. `mark(S,co)`, `markAll(S,ids)`: call one after anything that changes a company's value.
- `previewFold` adds `loans`, set when the parent would be standing behind the controller's own doubtful loans.
- `previewIssue`: the backstop fee in `take` is net of the 37% income tax a person pays on it.
- `previewPolicy(S,co,policy)` → `{policy, now, next (both project shapes), delta:[{y,rev,ebitda,fcf,q,eqv,take}], verdict(str), dividend, take, before, after}`. Takes 3-8 ms. `dividend` is null unless the payout ratio changes: `{was, div, move, you}`, the regular dividend before and after, what the news does to the shares at once, and the same in dollars for `as`. A change is judged against the dividend shareholders were last told of (`heard()` in company.js), one announcement a quarter counts, and going back to the old ratio within the quarter restores the old dividend and takes the news back.
- `overheads(S,co)` → `{share, pts, peer, usd, find, settle, months(cost)}`. `find` is what cuts would find a year before they turned on the business. `cutCase(S,co)` → `{over, worth, months}`: equity gained in three years by half-strength cuts that stop when the overheads are gone. Open to anybody who can read accounts.
- `offExchange(S,co)` → `{usd, worth}`: what a listed company spends a year on being listed (`listingBill` in company.js), and what three years of not paying it add to the equity of whoever buys all of it. Zero for a private company. `project(S,co,{off:true})` is the projection behind it. The buyout model (`lbo`, `assumptions.listing`) counts the same sum.
- `previewBorrow`, `previewDividend(S,co,{amt,consent})` and `previewRecap` → `{kind, quote:{cpn,all,spread,fee,T,rank,rankName,fix,lev,secLev,h,rec,straight}|null, conv:{px,shares,dilution,prem,saving}|null, amt, proceeds, fees, redeem, call, pay, dps, docs, consent, mfn:[{id,name,from,to,cost}], legacy:[{id,name,px0,px1}], solvency, take, before, after}`. For `kind:'RCF'` the return is smaller: `{kind:'revolver', existing, amt, fees, take, before, after}`.
- `previewRepay(S,co,{debt,face})` → `{debt, face, cost, call, converts, gift, saving, docs, take, before, after}`. `gift`: what the outside holders lose to a controller who has more of the paper than of the shares and is repaid above the market. Over $0.25m it is a warning, heat, and perhaps a suit. The same goes for paper replaced by `previewBorrow` and `previewRecap`.
- `previewTender(S,co,{debt,px,max?,tender?})` refuses a second offer for the same paper within twenty trading days, and a price above the market, or above what the paper could be repaid at, if `tender` brings in the controller's own holdings and he has more of the paper than of the shares → `{px, mkt, fair, want, face, cost, gain, tax, saving, prorate, resp:[{id,name,kind,held,face,share}], curve:[9 x {px,face,cost}], docs, take, before, after}`.
- `previewIssue(S,co,{amt,how:'seo'|'rights',disc?,take?,backstop?})` → `{how, px, disc, q, amt, fees, dilution, rows:[{id,name,mine,ent,sub}], take, before, after}`. A follow-on is priced (`placing()` in sway.js) as the next slice of everything sold in the last months, and refused once that passes 60% of the market value. Rights add `bfee, px0, terp, ratio, rump, right, bill, buyIn, kin, loans`. A right nobody uses is paid for at `right` a share, which leaves out what the group has lately knocked off the price (`rows[].got`; negative when a holder takes more than his own): by the backstop, who pays `bill` for them and takes the shares, or by the company, which pays `buyIn` and cancels them. So every holder ends whole at `terp`, costs included. The fee for a backstop is 3% of what other holders had the right to at a 5% discount, falling to nothing at 25%.
- A buyback in the open market gets at most 12% of the float at a time, and more only as the last one is forgotten. After an auction the company buys nothing for ten trading days (Rule 13e-4), and holders who have sold are not there to sell again.
- `previewBuyback(S,co,{amt,how:'market'|'dutch',px?(max),tender?,consent?})` → `{how, px, q, amt, prem, docs, consent, solvency, take, before, after}`.
- `previewSplit(S,co,{n})` → `{n, px, shares, div, before, after}`.
- `searchCeo(S,co)` → `{current:{name,trait,traitName,blurb,loyal,tenure}, severance, candidates:[4 x {i,name,trait,traitName,blurb,est,err,pay,cost,grow,loyal,hint}]}`. True skill is never returned. `previewHire(S,co,{i})` → `{candidate, severance, signing, now, next, delta:[{y,ebitda,eqv}], take, before, after}`.
- `segMV(S,seg)`.
- `segBids(S,co,segId)` → `{seg:{id,name,ind,rev,mgn,ebitda,q,mult}, mv, book, contribution, guide:{lo,mid,hi}, quick:{to,name,px,net}, tax, net, sweep:{required,allowance,amt,loans}, sale, bidders:[{id,name,kind:'strategic'|'stranger'|'financial'|'raider',note,appetite:'keen'|'interested'|'browsing'}]}`.
- `previewSale(S,co,{seg,how:'auction'|'quick'|'direct',to?,px?,sweep})` → `{how, to, buyer, px, mv, book, gain, tax, net, sweep(+prepay), contribution, created, guide, bidders, related:{harmed,name,dev,minority,dmg,exposed,rows,warn,why}|null (group.js `dealing`), take, before, after}`.
- `salesOf(S,coId?)` → open auctions `{id,co,seg,name,ind,by,d0,exp,weeks,reserve,stage:'marketing'|'bids',parties,bids:[{id,name,kind,px}],mine,until}`. UI: use this rather than `S.flags.sales`, which holds sealed valuations.
- `previewBuySeg(S,{co:seller,seg,px?,as,lever?})` → `{seller, seg, px, mv, multiple, hint, view, odds, need, have, share, related, before, after, take}`. The last three are null for a personal purchase.
- `previewSpin(S,co,{segs,debt?,name?,consent?})` → `{name, segs, debt, quote, upstream, seedCash, costs, child:Snap, sotp:{together,apart,gain}, docs, consent, solvency, take, before, after}`.
- `ipoWindow(S)` → `{x,open,text}`. `previewIpo(S,co,{amt,sec,px?})` → `{window, fair, range:{lo,hi}, px, split, primary, secondary, amt, proceeds, fees, cover, free, seller, pop, take, before, after}`. `fair` and `after` are net of what being listed will cost (`relist`), which starts on the first day.
- `previewStartup(S,{ind,amt,as})` → `{rev0, outcomes:[4 x {name,p,rev5,ebitda5,val1,val3,val5,multiple,burn}], expected5, irr, max}`.
- `previewLiquidate(S,co)` → `{haircut, segs:[{name,mv,px}], gross, port, cost, tax, debts:[{id,name,rank,pay}], otherL, owed, net, perShare, premium, before, after:null, take}`.
- `previewFold(S,co,{consent?})` → `{parent, docs, consent, take, before, after}` (parent's figures).
- Mechanics for siblings:
  - `closeSale(S,co,segId,buyerId|null,price,{lever,name,sweep})` → `{seg,gain,N,swept,net,sweep}|null`
  - `splitShares(S,co,n)`
  - `convertNotes(S,D)` → shares issued

## Actions
All take `co` and optional `as` unless noted.
- `mg.policy {capex .4-2, cost 0-1, rnd 0-2, pay 0-1, bb 0-1, lev 0-8, auto:bool, stop:bool}`. Any subset. Changing `pay` resets `co.div`. With `stop` the cuts end by themselves in the week the overheads are gone, and the finance director writes once.
- The career counter `declared` is bumped by `mg.dividend`, `mg.recap` and an order that raises the regular dividend.
- `mg.dividend {amt,consent?}`
- `mg.borrow {kind:'TL'|'NOTE'|'CONV'|'RCF', amt, rank:20|30|40|50, T?, priv?, prem?(CONV .1-.75), replaces?:[ids], consent?}`. RCF draws the revolver, or arranges one if there is none.
- `mg.recap {same as borrow, except CONV and RCF; pay?}`
- `mg.repay {debt,face}`; `mg.tenderdebt {debt,px,max?,tender?}`
- `mg.issue {amt,how,disc?,take?0-1,backstop?}`; `mg.buyback {amt,how,px?,tender?,consent?}`
- `mg.split {n}`: `n` or `1/n` in half steps, at least 1.5.
- `mg.ceo {}`; `mg.hire {i:0-3}`: refused within 13 weeks of the last hire.
- `mg.sellseg {seg,sweep?:'prepay'|'reinvest'}` is a quick sale. Add `to,px` for a direct or related-party sale (`to` is a company id, or `'P'`). Add `sale,i` to accept a sealed bid.
- `mg.auction {seg,weeks?5-10,reserve?}` or `{seg,cancel:true}`
- `mg.bid {sale,px,as}` (new): sealed bid in someone else's auction.
- `mg.buyseg {co:seller,seg,px,as,lever?0-.65,name?}` returns `ok:true, accepted:bool`. A refusal starts a 20-day cooldown. Buying as a person creates a private company (`newco`).
- `mg.spin {segs,debt?,name?,consent?}` → `newco`
- `mg.ipo {amt?($m primary), sec?(0-1 of owner's holding), px?}`
- `mg.startup {ind,amt,name?,as}` → `newco` (no `co`)
- `mg.liquidate {}`; `mg.fold {consent?}`

## Emitted and stored
- Inbox kinds:
  - `sale`: bids, with accept / reinvest / keep buttons. My code expires them after 10 days; `def` is null.
  - `teaser`: an AI auction in an industry you already run; `ref` is the sale id.
  - `treasury`: a maturity warning while financing is manual.
  - `sweep`
- News keys used: existing newsdesk keys only. Splits, "for sale", special dividend, recap and conversion stories pass their own `hl`/`body` under `buyback`, `offering`, `asset_sale`, `div_raise` and `debt_issue`.
- State I add:
  - `S.flags.{sales,sweeps,asked,tired}`
  - `co.legalFT[{d,amt,kind:'dividend'|'recap'|'buyback'|'spinoff'|'undervalue',to,grade}]`, which ch11.js already reads
  - `co.insPref[{d,amt,to,by,rank,cov}]`, early repayments to the controller, written by `ledger.noteInsider` and read by ch11.js
  - `co.taxDue`, `co.lock{until,who}`, `co.trim`, `co.startup`
  - `D.incrUsed`, `D.told`
- AI behaviour: about 7-11 divestitures and spins a year, with a wider spread in single years. It also covers cost cuts, CEO changes and occasional splits, and skips anything run by a raider or the player.
- Start-ups: mean about 1.7x after 5 years, against about 1.5x for the index. The median is 0.9-1.5x.

## Limitations
- Strategic buyers are never player-controlled. The player bids through `mg.bid`.
- A subsidiary's convertible loses its conversion right when folded, because `absorb` nulls it.
- Contracts follow spin-offs, splits, special dividends (`H.adjust`) and rights issues (`H.onRights`); derivs.js does the adjusting.
- Mergers that absorb a company between a division sale and its next quarterly close leave `taxDue` stuck in the acquirer's `otherL`. `mg.fold` handles it; deals.js would need `A.taxDue += B.taxDue`.
- `D.incrUsed` is spent basket capacity. lmt.js should subtract it if it wants consistent `docs.incr` room.

## Core issues, for the integrator
1. **state.js `newGame` oversells shares.** The raider "anchor" purchase (50.5-62%) ignores FAM/SPN blocks. 3 of 40 seeds fail `audit` on day 0, for example `SUDZ: holders own 35.3 of 32.48`. Cap the anchor by `publicFloat`, or skip companies with a FAM/SPN block above 38%.
2. **IPO lock-ups.** `mg.ipo` sets `co.lock = {until, who:[ids]}`, and trade.js (`locked`) refuses sales and shorts by those ids until then.
3. **corp.js `sellSegment` does not merge same-industry divisions in the buyer**, so the buyer pays HQ cost on duplicates. I merge them in `closeSale`; direct callers such as ai.js do not. Exporting `mergeSame` would fix it.
4. **Core never matures or renews a revolver when `mg.manual` is set.** I handle it in the manual treasury.
5. **`co.cash` can go slightly negative after a close.** APRO reached -12.5 with no penalty.
