# Architecture

Vanilla ES modules, no dependencies, no framework, no build step to run. `js/engine` is headless and
deterministic (Node and browser), `js/analytics` is pure read-only maths on a state, `js/ui` renders.

```
data/*            content and parameters (industries, companies, people, newsdesk, codex)
engine/util       rng, normal cdf, calendar, formatting          (pure)
engine/hooks      H: late-bound callbacks so core never imports feature modules
engine/ledger     cash, shares, debt registries, control, audit  (the ONLY place ownership changes)
engine/valuation  curve, EV, equity-as-option, hazard, waterfall, debt pricing, ratings
engine/state      worldgen, documents (genDocs), lenders, newGame
engine/macro      cycle, central bank, curve, commodities (futPx), what volatility comes to (swing, vixOf)
engine/company    weekly ops, closeQuarter, quoteDebt/issueDebt, routine financing, distress
engine/market     daily marks, order execution, worked orders, margin, account(), tax
engine/sway       what a company's own acts do to its price: by size, counted once, and on the group's tally
engine/corp       sell/absorb/spin/list/kill: balance-sheet-correct surgery
engine/news       news(), inbox()
engine/sim        step(S), act(S, action), register(module)
engine/index      imports every feature module and registers it
--- feature modules (each owns one file) ---
engine/trade      player-facing trading actions + capital movements
engine/derivs     options, futures, swaps
engine/deals      tenders, mergers, LBOs, proxy fights, greenmail, defences, antitrust, 13D
engine/haggle     what a holder’s block is worth to him, and naming another price
engine/merge      a merger of equals proposed by a company of the player's: partners, what the other board says, who runs the result (docs/api/merge.md)
engine/manage     running a company you control; divestitures, spin-offs, IPOs, start-ups
engine/group      dealings between a controller and his companies: the fair price, who pays for the difference, the suit
engine/lmt        documents and liability-management transactions
engine/ch11       bankruptcy court
engine/legal      suits, SEC, inside information
engine/inside     what management tells the player about a company he runs or sits on the board of: free, daily, and what follows from knowing it
engine/ai         rivals and credit funds
engine/events     company events, colour news, IPO pipeline, tips
engine/career     missions, achievements, reputation, score, endings
engine/priv       private companies: the register, its owners' clocks, sales, trouble, and what anybody may know
engine/room       the same once somebody named takes an interest: signing, diligence, sealed bids, calls, stepping in, and what a purchase leaves behind
engine/muni       municipal bonds: issuers' money, their prices, the dealer, the day. Its own generator and wire
engine/c9         what happens to an issuer that cannot pay: offers, chapter 9, PROMESA, no court, and what a holder can do
analytics/*       forecasts, deal maths, risk, reports, screener
learn/*           lessons and explanations as data (docs/LEARN.md). Reads a state, never writes one
```

## Conventions (non-negotiable)
- **Units**: $ millions, shares in millions, price $/share, fractions for rates, debt price as fraction of par,
  time = integer trading day (5/wk, 65/qtr, 260/yr).
- **State `S` is plain JSON.** No functions, classes, Maps, Dates, NaN or Infinity in it. Store strings that name
  handlers, not closures. Anything saved must survive `JSON.parse(JSON.stringify(S))`.
- **Randomness** in the engine only through `rnd/rndn/chance/pick/...(S)`. Never `Math.random`, never `Date.now`.
  `preview*`, `quote*`, analytics and anything the UI calls to *look* must not mutate S and must not draw from
  `S.rng`. If a preview needs randomness use `mkRng(seed)`, passing that object where S.rng would be used.
- **Money and ownership move only through ledger functions** (`cash`, `moveShares`, `transferShares`,
  `issueShares`, `retireShares`, `addDebt`, `moveDebt`, `reduceDebt`, `drawDebt`, `removeDebt`...). `audit(S)` must
  return [] after every action and every step. moveShares does not move cash; the caller does.
- **Interest runs by the day.** Treasuries credit their coupon daily. Corporate interest accrues from `D.ad`, the day it has
  been paid to, and is paid when the issuer closes its quarter, for the days outstanding. `accrued(S, D)` is the fraction of
  face owed so far (zero while a coupon is in arrears and in chapter 11, except on a senior DIP). `moveDebt` settles it: a
  buyer pays the seller, on top of the clean price the caller moves. When an issuer redeems or exchanges paper, interest to
  that day goes to `co.owed[eid]` and is paid with the next coupons, so a repayment costs its preview today and the stub at
  the close. `account()` and `portMV()` count both. Pass `{flat: true}` only for paper cancelled for nothing or passing in a merger.
- **A quarter is priced as it is earned.** The cash is banked at the close, but `capital()` adds `unbooked(S, co)`: what the company has
  earned since the last one, as the market believes it, less interest, tax, spending, working capital and arrears run up, by `closeQuarter`'s
  own arithmetic. It is zero on the day the books close, so results move the shares by the surprise and nothing else. Anything that builds
  a company's value from `co.cash` by hand has to add it. A preview has to leave on its copy the marks the action leaves on the company:
  `note(c, 'fee' | 'one' | ..., amt)` for the tax on fees, gains and charges, `owes(S, c, D, face)` for interest owed on paper retired,
  `pooled(A, B)` when two sets of books become one (all in corp.js, which `absorb` uses itself). New paper on a copy needs `issued: S.day`,
  or it owes interest from the last close.
  A petition turns whatever is left in `co.owed` into an unsecured claim (`D.stub`, `D.tc`) held by the same people.
- **Decisions go through `act(S, {type, as, ...})`.** Every action returns `{ok:boolean, msg:string, ...}`; `msg` is
  a complete, human, slightly dry sentence suitable for a toast. Invalid input returns ok:false with a useful reason
  and changes nothing. Every consequential action has a pure `preview...()` sibling with the numbers behind it.
- AI actors use the same functions as the player (call run functions directly or `act` with `ai:true`).
- A feature module exports `default { daily?, weekly?, quarterly?, yearly?, actions? }` plus named helpers.
- Keep per-day cost small: whole tick is ~2 ms for 272 companies. Do heavy thinking weekly or quarterly.
- Player-visible events: `news(S, key, tokens, {cos, imp, facts})` (keys, tokens and facts in data/newsdesk.js) and
  `inbox(S, {from, subj, body, acts:[{label, act:{type,...}, tone?:'good'|'bad'}], exp, def, pause, cos, kind})`.
  Inbox `acts[].act` are ordinary act() payloads; `def` is applied at `exp` if unanswered (career.js runs expiry).
  Only send inbox letters to the player when a decision or a consequence actually concerns them.
- **A headline may only say what is so.** A template that claims more than its key does (that a bid was hostile, a filing prepackaged, a
  buyer named) carries `if: {fact: value}` and runs only when the caller passes that fact with that value in `opts.facts`. A fact nobody
  passed is unknown, not false. `FACTS` in data/newsdesk.js is the list of names, by key; tests hold it to the templates.

## State
```
S = { v, seed, rng, nid, day, start, endDay|null, opts, diff:{ai,heat}, loose, over:null|{...},
  mac:{phase,gap,gdp,infl,unemp,short,neutral,tp,lvlShock,cr,crL,mkt,vix,nextFed,lastFed}, idx, idxR,
  ind:{IND:{lvl,g,m,h[]}}, cmd:{CL:{x,trend,px,p0,carry,pd[],pw[],pos,shock,press,own?}},
  govs:{id:{name,bench,T,cpn,mat,px,y}}, cos:{TICK:Company}, order:[ids], debts:{id:Debt}, ents:{id:Ent},
  orders[], deals[], lmts[], cases[], suits[], news[], inbox[], log[], hist:{d,idx,y3m,y2,y10,y30,vix,cr,infl,gdp,short,nw},
  flags{}, goals{}, watch[], heat }
Ent = { id:'P'|'R01'..|'F01'..|'FAM'|'SPN', kind:'player'|'raider'|'credit'|'block', name, firm, cash, port, cf, tax, stats, ... }
      raiders: style,risk,ruth,pat,likes,mood   credit funds: fk('clo'|'distressed'|'private'|'mutual'|'insurer'|'bankdesk'),aggr,coop,lit,par,size,rel
port = { eq:{TICK:{q,cost,day}}, debt:{debtId:{q:face,cost,day}}, gov:{id:{q,cost,day}}, fut:[], opt:[], swp:[] }
Company = { id,name,ind,hq,founded,desc,tag,status:'public'|'private'|'ch11'|'dead', shares,short,holders{},
  px,p0,adv,vol,pd[],pw[], tf:{d,b,s}(shares others bought and sold today), mem?:{d,b,s,pb,ps,u,k,c,n}(the player's group's trading, remembered overnight, and in c what a company it runs did to its own price: see market.js), own?:{d,x}(what else his decisions moved: see market.js untold), did?:{kind:{d,x,n?..}}(what the company has done to its own price lately, by kind of act: see sway.js; did.div is the dividend shareholders were last told of), ev,v,h(hazard),liq,rat(notch), sent,flow,hid, segs:[Seg], silos:{}, ip:{name,share},
  cash,nwc,ppe,intang,otherL,nol, debt:[ids], owed:{eid:interest on retired paper}, unenc, div(annual $/sh), mg:{capex,cost,rnd,pay,bb,lev,auto,manual},
  ceo:{name,trait,skill,cost,grow,loyal}, ctrl(ultimate controller id|null), boardBy, par(parent company id),
  def:{pill,stag,chute,court(day a court redeemed the pill)}, dis:null|{d,why}, deal:null|dealId, rd(report day), q:[quarter records], port, cf, qx, ac:{rev,ebitda,cx(capital spending),wk,ci(cash interest)}, taxDue(tax on divisions sold this quarter, in otherL until the close), fc(growth news this week, for companies the player follows),
  was:{who,d}(last controller), rc:{who,d,px}(what a group really paid for shares it moved internally),
  paid(has ever paid a dividend), sol(a prepackaged plan out for votes), ch(number of chapter 11 filings) }
Seg = { id, ind, name, rev(annual run-rate), mgn, q(quality 0-1), g, silo:null|siloId }
Debt = { id, co, kind:'RCF'|'TL'|'NOTE'|'CONV'|'DIP', name, rank, silo, face, commit, fix, cpn(rate or spread), issued, ad(interest paid to), mat,
  amort, callDay, callPrem, pik, claimX, guar, conv:{px}, docs, holders:{eid:face,ST:face}, px, rec, h, ytm, hist[],
  tnd?:{d,f}(the last tender for it, and the share of the class that has sold into tenders lately) }
Quarter = { d,rev,ebitda,est,da,int,inc,gain,one,ebt,tax,ni,sh,eps,capex,dnwc,cfo,cfx,acq,inv,div,bb,eqi,dbt,oth,
  cash,nwc,ppe,intang,invst,debt,otherL,eq,px,rat,segs[] }
```
`co.hid` is the hidden log gap between true and market-perceived EBITDA: it is revealed at the next report
(`closeQuarter`). That is what inside information *is* in this game. `trueEbitda` vs `estEbitda`. It is centred so that a print is
worth on average what was expected.
**Who knows what.** Only the engine's own events may read the truth about a company the player does not run. Everything shown or quoted to him goes
through valuation.js: `eyes(S, co)` (the accounts if he runs it, the board papers if he has a seat, his research while it is fresh, otherwise the market's estimate), `segsSeen` and
`segWorth` for divisions, `asSeen(S, co)` for a copy of the company as an outsider would model it, `asKnown` for one with his research in it, and
`street(S, ...ids)` for a world a preview can work in: those copies, without the stakes nobody has filed and the approaches nobody has announced.
The market's belief is one number, spread evenly over the divisions (`belief`), so prices, estimates and forecasts all come from the same place. A
merger does not reveal it (`pooled` in corp.js adds the two surprises up); results do. What the engine works out and keeps (`co.liq`, `d.odds`, a
rating) counts as shown. A fraud nobody has found is hidden from its own board as well. `test/leak.test.mjs` reads two worlds that differ only in what is hidden and wants the same words from both: run it with
`LEAK=20` to see what differs, `PART=pages|desks|deals|lab|sums` for one part and `SEED=leak7` (or 8, 9, 10) for another world.
**What management tells him** is `inside(S, co)` in inside.js: earnings against the market's belief, what results day will do to a share, loans and covenant, an approach, a trial's result, false accounts. `role(S, co)` stands at its head (`'control'`, `'board'`, or null), and
nothing about a company he is outside of may come from that file. `lines` and `short` are its words; the page, the ticket and the letters share them. What it holds:
- It keeps nothing in a world where he is inside nothing: `S.flags.inside` is opened on the first day he is. Its letters are numbered from 9,000,000 and its days are picked by `hash`, so it takes no public number and no public draw. `daily` writes at most one first letter a day however many companies there are, and afterwards only
  what matters: a surprise of 8% or more in the three weeks before results, a covenant the results would break, a trial's result, false accounts. Only the last stops the clock.
- `known(S, co)` is what of it he may not trade on, and `insiderWhy` in legal.js uses it for the player alone. Control and a seat weigh nothing while the results would move the shares by less than `MAT`, which is when the ticket calls a trade ordinary, and it goes by that and not by the calendar; a holding over ten per cent weighs nothing, being a rule about round trips (16(b), `shortSwing`). What he learned he goes on knowing after he sells out, until
  the results (`'knew'`). He is judged by what he knew before the trade (`insiderView`, handed to `insiderCheck` as `pre`): the purchase that wins control was made by an outsider. Bonds, notes that convert and default protection go on the list as well once he has been told something (`t.db`, `t.w`), and are judged on their own price; loans do not. Closing protection is such a trade too. When a company leaves the market, `offTape` closes what he did on what he had been told: a private valuation is no measure of it. `alone(S, co)`: all his, and no bonds in other hands, so nobody to deceive. Rivals are judged by the chair, as before.
- `in.tell {co, what: 'guide'|'trial'}` publishes the truth and nothing else: `hid` goes to nought, with the drift that results would have brought, once between two reports and not in the last week before one. `Legal.newsBreak(S, co, kind)` has earlier trades judged by it, but only those made on that kind of thing (`madeOn`: earnings, a trial, a sale, false accounts); each of the others waits for its own news. `wayOut` says what he may do, and only offers publishing where `previewTell` would allow it.
- `S.flags.evt.rot[co]` (false accounts) does not come out while he is inside and has not been told (`holds`). `told` is set ten to twenty trading days after he comes in; then `in.books {co, how: 'tell'|'quiet'|'press'|'resign'}`, and `blame` says how that changes the suits and the Commission's interest. No answer in ten days is silence, and the clock stops again on the last of them. Trades made on it are held until it is out, however long that takes. While it is hidden nobody underwrites or lends, and no division is sold or spun off and the company is not wound up (`unsigned`, asked by manage.js, lmt.js and finPlan), since the division would keep its flattering figures and the buyer the loss; an auction already begun ends without a sale. One that nobody has found yet goes along with a division that is spun off, and is found in both. A petition is sworn, so `fileCh11` has it come out first. and a buyer who has made an offer walks away when it comes out (`soured` in deals.js). In a company with no shares in public hands, or that has just gone private, `ownUp` puts the books right without a headline. `H.onAbsorb` carries them into a company of his that swallows the liar whole, and has a stranger who bought it from him sue if he had been told, for `val` times 1.6: what the price of the day was over what it is worth without the offer. A seat goes when less than 8% is behind it, and `seatGoes` says so on the ticket. What the sheets say about the Commission is `Legal.heatOf`, the figure that `addHeat` applies.
Equity is `equityValue(V, D, vol)`; there is no separate "P/E theory". To change a price, change a cause:
`co.sent` (asset-level sentiment, mean-reverts over a year), `co.flow` (equity-level pressure, half-life ~8 weeks),
fundamentals (`seg.*`), or the capital structure.

**What a company does to its own price goes through `sway.js`**, never straight to `co.sent` or `co.flow`. `pile(S, co, kind, dn, f)` is for
amounts (shares sold less shares bought back, stock sold short against a convertible): f(n) is what n in all does, so slices add up to the
whole, a sale and a purchase cancel, and a tiny act has a tiny effect. `sway(S, co, kind, x)` is for news (dividend, chief executive, a failed
auction, a slate, a pulled bid): the last word replaces the one before. Both put the move on the group's tally (`stir` in market.js), so
contributions, blocks, bid premiums, tickets and contracts look through it. `test/doors.test.mjs` tries every such act in slices, there and
back and repeatedly, and its last test fails when a new write to `co.sent`, `co.flow`, `co.rat` or a division's margin, quality or growth
appears that is not on its list.

## Private companies (`priv.js`, `room.js`, `data/private.js`; the model is docs/PRIVATE_MODEL.md)
Sixty companies on a register of their own. They are ordinary records in `S.cos` with loans in `S.debts`, listed in `S.pv.order` and not in `S.order`, so nothing that walks the listed world meets one: a new loop over companies
goes over `S.order` and is right. `within(S, f)` lends the engine to them (dice, id counter, order, news and people are exchanged, and put back even if `f` throws); `H.lent` says whose stream is in place. A tidying-up that goes over everybody and then forgets what nobody held (`applyActions` in `derivs.js`, `S.flags.otc`) has to stop at the door while `H.lent` is `'private'`: the room is empty then, and it would forget what the real players hold. Anything written to a player who has done nothing
is written inside it, because one extra number from `S.nid` moves the whole public world. `test/join.test.mjs` holds that an untouched game is the same to the last figure with the register and without it.
A company here is quiet (`co.pv.quiet`) while nobody named holds any of it; `audit` checks that. `known(S, co)` (valuation.js) says how much the player has been shown, 0 to 3, and **`closedBook(S, id)` stands at the head of every analytic
and tab that reads accounts**: put it at the head of any new one. `noMarket`, applied in index.js, refuses every action but `pv.` ones on a quiet company. Its quarters are stored short: read them with `swell(co)`.
`seg.vc` marks a business that spends its margin on growth (`spendOn`, `growVC`), and `D.pv` a loan that cannot be sold.
**In play.** `wake(S, id)` (room.js) puts a company at the end of `S.order` when somebody named buys into it or signs for it, and from then on it is an ordinary private company on the public dice; `tend` sends it back with `sleep` in the week when nobody named has anything left in it. A company in play still has `co.pv` until it dies or floats.
`veiled(S, co)` says that it belongs to somebody else and is seen on its own page only; the tape's actions refuse it. What a holder carries it at is `worth` (a share) and `carry` (a loan): use them, and not `co.px` and `D.px`, wherever a holding is valued.
- **A purchase** is `startDeal` with `agreed: true` (nobody is asked, it signs at once) and `roll`, `note`, `ins`, `terms`. `terms.ev` is the price of the business; `trueUp` turns it into a price for the shares on the day of the closing. `finPlan`, `closeFull` and the previews read the same plan as for any other deal.
- **Prices** of a private company go on the business: `whole(S, co, premium)`. `limit` is what one bidder would pay, on the accounts; `field` in room.js draws the same thing from what the player knows, and `test/room.test.mjs` holds the one to the other. Change them together.
- **Dice.** In room.js they are `S.pv`'s. Letters nobody asked for are written in `post`, inside `within`; answers to something he did may take a public number.
- **Money put in before a sale** (`putIn`, `co.fresh`) is sold at a dollar for a dollar, in a listed company too.

## Documents (`Debt.docs`, from `genDocs`)
| field | meaning |
|---|---|
| thr | Required Lenders threshold (> .5 of the class) |
| prs | `'aff'`: pro rata sharing can only be changed with each affected lender; `'req'`: Required Lenders can change it |
| buy | exception allowing non-pro-rata repurchases: `'none'`, `'dutch'` (only offers open to all), `'open'` ("open market purchase": contested after Serta), `'purchase'` (bare "purchase"/assignment language: stronger, cf. Mitel) |
| antiSub | true: subordinating the lien needs each affected lender (unless they are offered ratable participation) |
| jc | J.Crew blocker: material IP cannot be moved to an unrestricted subsidiary |
| chewy | a guarantor is not released merely by becoming non-wholly-owned |
| dd | double-dip protection: intercompany claims against obligors must be subordinated |
| unsub / nong / incr / rp | basket capacity x EBITDA: unrestricted-sub investments, non-guarantor debt, incremental pari debt, restricted payments |
| mfn, port, addb, cov | MFN pricing; portability on change of control; EBITDA add-back cap; covenant {max leverage, spring} |

## Cross-module contracts
Modules are written in parallel. Rely on exactly these names. If you need something not listed, implement it
inside your own file; do not edit files you do not own (tell the integrator in your final message instead).

**trade.js** actions: `eq.trade {co,q}` (signed shares) · `eq.order {co,side,q,part,limit,days}` · `eq.cancel {id}` ·
`debt.trade {debt,face}` · `gov.trade {gov,face}` · `cap.contribute {co,amt}` (owner buys new shares at market, or adds
capital if 100% owned) · `cap.loan {from,to,amt}` (intercompany/affiliate loan as a Debt tranche held by the lender) ·
`cap.repay {debt,face}` · `block.buy {co,from,q,px}` / `block.sell {co,to,q,px}` (negotiated blocks with raiders, FAM, SPN, companies:
counterparty accepts or not; exports `quoteBlock(S,{co,from|to,q,eid})`), `block.talk` (name another price: haggle.js).

**derivs.js** exports `ivol(S,und,K,T)`, `optPx(S,o)`, `greeks(S,o)`, `expiries(S)`, `chain(S,und,exp)`, `futList(S,cmdId)`,
`swpMV(S,w)`, `cdsSpread(S,coId,T)`, `cdxSpread(S)`, `quoteSwap(S,spec)`, and sets `H.derivMV`, `H.derivMargin`, `H.onCreditEvent`,
`H.onDelist` (chain any existing handler), `H.adjust` (call it before and after a split or special dividend), `H.onRights`, `setDerivMV`. `und` = `{t:'eq',id}|{t:'idx'}|{t:'cmd',id}`.
Option position `{id,und,cp:'C'|'P',k,exp(day),q(contracts, signed),avg,mult}`; future `{id,c,exp,q,avg,last}`;
swap `{id,kind:'irs'|'cds'|'cdx'|'trs'|'var',...,d0,exp,mv}`.
Actions: `opt.trade {und,cp,k,exp,q}` · `opt.combo {legs:[...]}` · `opt.exercise {id,q}` (calls/puts on stock settle in shares) · `fut.trade {c,exp,q}` ·
`swp.open {kind,...}` · `swp.close {id}` · `trs.physical {id}` (convert a TRS to shares).

**deals.js** deal `{id,kind:'tender'|'merger'|'lbo'|'proxy',by,root,tgt,d0,exp,px,cash,stock:{co,ratio}|null,pct,min,fin,hostile,board,hsr,anti,stage,odds,log[]}`
in `S.deals`; `co.deal = id` while pending. Exports `startDeal(S,spec)`, `previewDeal(S,spec)`, `raiseOffer(S,id,px)`, `dropDeal(S,id,why)`, `finPlan(S,spec)`,
`tenderOdds`, `voteOdds`, `hhi(S,ind)`, `antitrustRisk(S,acquirerId,targetId)`, `dealSpread(S,deal)`; sets `H.dealPx`, `H.onStake` (13D/HSR/pill) and
`H.buyRoom(S,eid,co)`: shares a worked order may still buy before an antitrust filing is needed. Leaving a bid: `previewDrop(S,id)`, `credence`, `walkouts`. What can be afforded:
`biddable(S,coId,eid)`, `cheapestMajority(S,eid)`. Antitrust on market purchases: `hsrView(S,eid,co)`, `hsrRoom`, `previewHsr(S,eid,co,q)` (pure: what trades today, what waits, the fee, the
sentence) and `hsrHold(S,eid,co,q,limit?)` (files if need be and rests the remainder as an order). Everything that acquires shares asks first: tickets, worked orders, blocks, option exercise and
swap delivery. `newRegister(S,co)` clears stake records when a reorganisation replaces the shares.
A merger of equals is `kind:'merger'` with `d.moe` (merge.js); actions `deal.equals {co, as, ratio, seats, boss, name}`, `deal.terms {deal, ...}`, `deal.accept {deal}`. `d.gv` marks a deal of the player's group in which his company pays in shares: its own holders vote from a fifth upwards (`ownVote`). Deals without it, from older saves and between strangers, never ask.
Actions: `deal.tender`, `deal.merge`, `deal.lbo`, `deal.raise`, `deal.drop`, `deal.proxy`, `deal.greenmail {co}` (ask target to buy you out), `deal.answer {deal,yes}`
(player's response when a company they control receives a bid or their shares are sought), `deal.defend {co,how:'pill'|'knight'|'pacman'|'crown'|'buyback'|'chute'}`, `deal.file {co}` (antitrust filing ahead of a purchase).

**manage.js** actions (all `as` a controlled company or on one via `co`): `mg.policy {co,capex,cost,rnd,pay,bb,lev,auto}` · `mg.dividend {co,amt}` (special) · `mg.recap {co,...}` ·
`mg.borrow {co,...quoteDebt spec}` · `mg.repay {co,debt,face}` · `mg.tenderdebt {co,debt,px,max}` (discounted cash tender to all holders) · `mg.issue {co,amt}` · `mg.buyback {co,amt}` ·
`mg.ceo {co}` (search; returns candidates) / `mg.hire {co,i}` · `mg.sellseg {co,seg,...}` / `mg.auction` · `mg.buyseg` · `mg.spin {co,segs,debt,...}` · `mg.ipo {co,...}` · `mg.startup {ind,amt,name}` ·
`mg.liquidate {co}` · `mg.split {co,n}` · `mg.fold {co}` (absorb a 100% subsidiary into its parent). Exports `segBids(S,co,segId)`, `previewPolicy(S,co,policy)` and other previews, `selfDeal` (records a controller's gain at the minority's cost) and its pure half `selfDealRisk`, both from group.js.

**group.js** answers for every dealing with the same controller on both sides (docs/api/group.md). An action that moves value between him and his companies, or between two of them, says who came out ahead
and behind of a fair price, `dealing(S, boss, {id: $m}, dev)`, prints its `warn`, refuses on its `why`, and afterwards calls `answer`. Prices come from `fairIn` or `fresh`, never from `co.px`, which may be from before
today's dealings; whatever changes a company's value calls `mark` before it returns. `tools/doors.mjs` checks the rule on random dealings.

**lmt.js** exports `docCheck(S,co)`, `previewLmt(S,spec)`, `launchLmt(S,spec)`, `voteTable(S,spec)`, `aiLmt(S,co)` (try to find and launch a deal for a non-player
company; returns true if launched), `lmtActive(S,coId)`, `coopStatus(S,coId)`, `tally(S,L)` and `liveOdds(S,L)` (the count and the chance from here; letters, screens and the closing all use these),
`previewSweeten`, `seatCheck(S,{lmt,as,amt})` (the rule for a seat in the group), `previewLmtSuit(S,suitId|lmtId)`, `remedies(kind)`, `worseOff(L)`. State in `S.lmts`; `L.lit` is null, 'pending', 'damages',
'unwound', 'settled', 'upheld', 'moot' or 'void', and is copied to the company's `co.lmt[]` entry so that chapter 11 does not try the same grievance again. Actions `lmt.launch`, `lmt.sweeten`, `lmt.drop`, `lmt.join`, `lmt.coop`, `lmt.propose`, `lmt.vote`, `lmt.sue`.
**ch11.js** owns `H.onDistress`: AI company -> maybe `aiLmt` first -> otherwise `fileCh11`. Exports `fileCh11(S,co,opts)`, `caseOf(S,coId)`, `previewPlan(S,caseId,plan)`, `liquidationValue(S,co)`,
`draftPlan`, `planOdds`, `previewFile`, `previewInvoluntary`, `solView` (a prepack's ballots), `newsFacts(c)`.
Actions `ch.file`, `ch.dip`, `ch.bid`, `ch.plan`, `ch.vote`, `ch.challenge`, `ch.settle`, `ch.exclusivity`, `ch.convert`, `ch.committee`.
**legal.js** exports `fileSuit(S,{kind,plf,dft,co,amt,merit,days,ref,title})` -> suit in `S.suits`, resolved after `days` or settled; `onSuit(kind, fn(S,suit,outcome:'win'|'lose'|'settle'), look?)`
registers a resolver by kind (call at module load; `look` holds the pure functions the docket uses to describe the stakes and terms); `addHeat(S,eid,amt,why)`, `insiderCheck(S,eid,coId,amt,side)` (called by trade.js and derivs.js after player trades), `isInsider(S,eid,coId)`.
Actions `law.settle {suit,amt}`, `law.sue {co,kind}`, `law.lobby`, `law.cooperate`.
**ai.js** exports `raiderQuip(S,id,key)`, `leaderboard(S)`, `consider(S,rid,offer)` (would this raider sell/buy a block?). **events.js** exports `companyEvent(S,co,key?)`, `buyTip(S,{co})`; actions `tip.buy`, `research.buy {co}` (legitimate deep-dive that
narrows your estimate of true run-rate; stored at `S.flags.research[co]={d,est,err}`). **career.js** exports `GOALS`, `goalState(S)`, `score(S)`, `finish(S,how)`, `inboxExpiry`; actions `inbox.answer {id,i}`, `inbox.read {id}`, `watch.toggle {co}`, `goal.claim`, `game.retire`.

Import cycles between feature modules are fine as long as nothing is *called* at module load except
`onSuit(...)`, assignments to `H`, and constants.

## The two halves together (docs/EXPANSION.md)
- **Order.** `priv` registers after `ch11`, whose `H.onDistress` it wraps; `muni` last, because its day ends in a mark of every town after everything that moves an employer. `G.start` calls `open(S)`, then `ensure(S)`.
- **Whose dice.** `within(S, f)` lends the engine to the private register, `own(S, f)` to the towns, and `H.lent` says which is in place. One inside the other throws. Numbers: public under 5,000,000, private from there, municipal from 7,000,000, and letters from his own managers from 9,000,000 (inside.js, which lends itself the counter for one letter and needs no dice).
- **An untouched world is the same world with them or without them** (`test/join.test.mjs`), so neither may take a public number or a public draw before the player has done something.
- **A private employer** is known to its town by what is announced: whole, in court, sold to a competitor, or closed. What the player learns of it by signing or paying must not be worth anything in the town's bonds.

## Municipal bonds (`muni.js`, `c9.js`, `data/munis.js`; the model is docs/MUNI_MODEL.md)
- **Everything is in `S.muni` (M)**, opened by `ensure(S)` in `G.start` or in the first `daily`, never in the prologue. M has its own `rng` and its own `nid` from 7,000,000; pass M to `rnd()`. Nothing outside M is written until the
  player deals, so a world with the module and one without are the same string of JSON (`test/muni-world.mjs`). Shared code that draws or numbers something (`fileSuit`, `inbox`, `addHeat`) runs inside `own(S, f)`.
- **`mark(S)` sets every price** and has no dice: run twice, it changes nothing. It is the end of the module's day, which is last, and of every decision of the player's (`H.after`, chained). Add a cause to `score` or `reprice`, never a price.
- **What the price uses is on a page.** Of an employer: sales, overheads (both in its accounts) and whether it is in court. Never margins or `hid`. Of a private company (`co.pv`) he does not run: only what is announced.
- **Holdings:** `b.h[eid]` in M, and `P.port.muni[id] = {q, cost, day, ad}` for the player alone, made at his first purchase. `moveMuni`, `retireMuni`, `issueMuni`, `swapMuni` in ledger.js are the only writers; `muniBasis` and `muniGain` do the tax. `income(S, 'P', x, 'ex')` is exempt interest.
- **For the Lab and the risk desk:** `view(V)` is M marked in another world, `pather(S, b)` one bond along a path. Both work on copies.
- **An issuer is not a company.** Its id may be somebody's ticker (`DET`). Never look one up in `S.cos`; headlines and letters carry `is`, not `cos`.
- **A case** (`c9.js`) is one record in `M.cases` that `cases(S)` moves from stage to stage on the day `c.next`; at the end it is a line in `M.done`. `c.est[class]` holds what the class is owed, counsel's estimate (written by `mark`), what it is offered and whether it has settled. Nothing is drawn before the day it is announced, `chance`, `stands`, `outlook`, `accepts` and
  `previewOffer().odds` are the odds the dice use, and a test plays eleven hundred cases against them. To add a way for a plan to fail, add a row to `hearing`. `M.lock[issuer]` is why he may not trade; the broker may. `b.stop` is the day it stopped being paid and is never 0, `b.miss` the interest it has missed. Where nobody can bind him (an exchange, talks without a court) `finish` takes `out`, the classes in which he has not said yes, and leaves his bonds in them alone: never call it without. Nothing in it is shared with `ch11.js`.
- **Its wire** is `M.news`, because `S.news` is capped and feeds the paper. `bothWires(S, f)` in parts.js puts the two in order of day. A page that remembers something under `S.nid` adds `S.muni?.nid`.
- **Words:** real places, so `REAL` ("Real places, invented finances.") on every page, sheet and report that shows a town's figures, `invented()` on every headline with `is` and `realPlaces()` over any list that holds one (parts.js), nothing about anybody in a real office, nothing quoted. `test/muni.test.mjs` reads the templates.
