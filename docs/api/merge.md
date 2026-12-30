# merge.js: a company of the player's proposes a merger of equals

`js/engine/merge.js` answers what is different when nobody is meant to be buying anybody. The deal itself is an ordinary `kind: 'merger'` in deals.js, with the same agreement, votes, agencies, lenders, rivals and closing.

- **`d.moe`** `{seats (theirs, of TABLE = 10), boss: 'ours'|'theirs', name: 'both'|'ours'|'theirs'}`; `d.stock.ratio` is the exchange ratio. His company issues the shares and survives, whichever is the larger. No cash, no `keep`.
- **`d.want`** `{k, seats, boss}`: the other board's own terms, `k` times the ratio proposed. **`d.talked`**: the day its books were opened; from then on he, and his companies, are insiders there (legal.js). His own company's shares are closed to him from the letter on.
- **`d.vs`** `{g, gB, a0, b0, w}`: what a share is worth to each side's holders after it against before (logs), struck with the terms. Both votes read it, moved by what the two prices have done since.
- **`S.flags.ma.moe['P:TGT']`** `{d, u, lo, hi}`: how hard that board is to please, one draw on the day it first answers, kept for a year. It says yes when `raw > u`. `lo` and `hi` are what its answers have shown of `u`, on the public view, so the odds on the screen learn from them. The draw comes from `S.rng`, and only because he has written.

## Functions
- `partners(S, id, n)` -> the equals first, then those too small to be one (`buy`), each best first. Each is a `partnerView(S, id, other)`: `{ok, why, to, o (their part), ratio, askRatio, prem, gain0 (a share of his, after it), gain (the same at the ratio they would likely want), odds, vote (that its holders agree), buy, lev0, lev1, eps, syn, anti, runs1, good, bad, line, sc}`. `gain0`, `eps`, `lev1` and `vote` come from `outcome` in deals.js, the arithmetic of the preview, so the list and the last pages cannot disagree. Pure, on `street` copies. Below a quarter of the result (`BUY`) it is a purchase, priced as one. About 50 ms.
- `unable(S, A)`, `barred(S, A, B)`: why not, and where to go instead.
- `opening(S, A, B)`, `specFor(S, a, b, terms?)`: a first letter's terms, and the spec for `previewDeal`.
- `equalsView(S, d, truth)`: what `boardView` returns for such a deal, with `raw`, `askRatio`, `run`, `quarrel`, `dd`, `fusion`, `contribution`. Log-odds: half of the value on the screen (his shares as marked by `diligence`), a third of the value on the accounts, the rest ownership against contribution, all less the premium that is due; then the table, the top job, what the market would make of the two together, the agencies, his name, their alternatives, and a rival.
- `quarrel(run)`: `{k: 'votes'|'block'|'board'|'none', need, t}`. More than half the votes for his group is a sale of control (QVC) and costs about 25% over the market; a block from a quarter upwards costs from nothing to about 22%, since it is a voice nobody can ignore and the rest can be bought in the market after the closing. Only from a third upwards does the text say that a holder who also runs the company can be found to control it: section 144(e)(2) of the Delaware statute, since 2025, asks for a third of the votes with managerial authority, unless he has half or a right to have most directors elected; the table alone, about 7%; otherwise nothing is owed (Time).
- `ownTerms(S, d, u)`: the cheapest change it would sign, within 16% on the ratio (45% where control is sold); null if nothing would do. `answers(S, d)` -> `{yes, terms, no}` as an outsider would put them.
- `afterwards(S, d)`, `runsSaid(S, d)`: his votes, seats and whether he runs it. The closing carries out exactly this: `'votes'`, `'board'` (more than half the seats, while 8% is behind them), or his seats through the ordinary board-seat record, or nothing.
- `diligence(S, A)`: what his shares are worth on what management has told him, and without what his own trading, or the company on his orders, has put on them.
- `fusion(S, A, B)`: what the closing makes of the two, by the closing's own arithmetic. `moods`: sentiment and order flow of the result, so that neither half is marked with the other's mood.
- `markdown(S, A)`: null, or the sentence above the list and on the Kind page when other boards would take 3% or more off his shares, as they do right after he has bought control. `most(x)`: a percentage, or "just over half".
- `contribution(S, A, B)`, `bothNames`, `nameAfter`, `termsSaid`.

## Behaviour to know
- Four letters to one board, then it stops answering. Accepting its terms signs at once, unless the prices have moved against it since it wrote.
- The side whose holders end with less than half has changed hands, so it is that side's loans that are called and its parachutes that open (`calls` in deals.js).
- Leaving costs either side 3% of the smaller of the two. A bare no at either meeting costs nobody anything. Signing a sale of his company ends its merger, for the fee. If his company earns less than 62% of what it did at signing, the other side leaves for nothing; so it does if his accounts prove false.
- Nobody has appraisal rights in it (shares for listed shares, section 262(b)), and `fairness` reports only dealings inside his group.

- The ratio is fixed against the market and not against him. A special dividend or a rights issue of the issuer before the closing raises it by the fall it causes (`makeGood`, `H.onCheap`), a split rescales it, and `d.vs` moves with it, so the votes do not read either as a move of the price. After the signing the issuer may not spin off a division or buy its own shares, and while the letter is secret it may not buy them either (`promised` in manage.js).
- The loans are sized again at the closing if the package of the letter no longer reaches (`funds`). Once a week after the signing `afford` looks whether the money is there; if not, `d.lack` `{gap, why}` is set, the odds count it, the deal page says it, and he gets one letter.
- **The standstill** (`d.still`, set at the signing unless he was told that he would have more than half of the votes). Until it closes his group may not buy its way past half of the result through either company. `pactRoom(S, eid, co, {from, fresh})` is what it may still buy, `pactBar` the refusal, `pactRights` the same for a rights issue. The tape, worked orders (through `hsrRoom`, so an order resting from before stops there), blocks, options and swaps that deliver, new capital, rights and further bids all ask. It ends with the closing, and when their board leaves for a rival.
- If the agencies stop it in court his company pays the same 3%. `stopped(S, anti, d)` is the sentence that says so before he signs, where there is a chance of it.
- Once it is signed, the partner's price counts the chance that somebody offers more (`better`): `crowd`, times what a topping bid has been worth over the undisturbed price. A bid with a premium in it keeps its flat allowance (`hope`).
- When a rival takes the partner, the deal goes back to `'talks'` with `announced` and no `want`: he may raise the ratio or send other terms for fifteen days. `d.flat`: they said that no terms would do.
- The complaint in a letter is the one an outsider would name. The directors' own reason would give away their books.

## What it is worth
See docs/BALANCE.md, "Mergers of equals".
