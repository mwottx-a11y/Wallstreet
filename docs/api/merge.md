# merge.js: a company of the player's proposes a merger of equals

`js/engine/merge.js` answers what is different when nobody is meant to be buying anybody. The deal itself is an ordinary `kind: 'merger'` in deals.js, with the same agreement, votes, agencies, lenders, rivals and closing.

- **`d.moe`** `{seats (theirs, of TABLE = 10), boss: 'ours'|'theirs', name: 'both'|'ours'|'theirs'}`; `d.stock.ratio` is the exchange ratio. His company issues the shares and survives, whichever is the larger. No cash, no `keep`.
- **`d.want`** `{k, seats, boss}`: the other board's own terms, `k` times the ratio proposed. **`d.talked`**: the day its books were opened; from then on he, and his companies, are insiders there (legal.js). His own company's shares are closed to him from the letter on.
- **`d.vs`** `{g, gB, a0, b0, w}`: what a share is worth to each side's holders after it against before (logs), struck with the terms. Both votes read it, moved by what the two prices have done since.
- **`S.flags.ma.moe['P:TGT']`** `{d, u, lo, hi}`: how hard that board is to please, one draw on the day it first answers, kept for a year. It says yes when `raw > u`. `lo` and `hi` are what its answers have shown of `u`, on the public view, so the odds on the screen learn from them. The draw comes from `S.rng`, and only because he has written.

## Functions
- `partners(S, id, n)` -> best first, each a `partnerView(S, id, other)`: `{ok, why, to, o (their part), ratio, askRatio, prem, gain (a share of his, at the ratio they would likely want), odds, buy, lev0, lev1, eps, syn, anti, runs1, good, bad, line, sc}`. Pure, on `street` copies. Below a quarter of the result (`BUY`) it says that it would be a purchase, and prices it as one. About 50 ms.
- `unable(S, A)`, `barred(S, A, B)`: why not, and where to go instead.
- `opening(S, A, B)`, `specFor(S, a, b, terms?)`: a first letter's terms, and the spec for `previewDeal`.
- `equalsView(S, d, truth)`: what `boardView` returns for such a deal, with `raw`, `askRatio`, `run`, `quarrel`, `dd`, `fusion`, `contribution`. Log-odds: half of the value on the screen (his shares as marked by `diligence`), a third of the value on the accounts, the rest ownership against contribution, all less the premium that is due; then the table, the top job, what the market would make of the two together, the agencies, his name, their alternatives, and a rival.
- `quarrel(run)`: more than half the votes for his group is a sale of control (QVC) and costs about 25% over the market; the table alone, about 7%; otherwise nothing is owed (Time).
- `ownTerms(S, d, u)`: the cheapest change it would sign, within 16% on the ratio (45% where control is sold); null if nothing would do. `answers(S, d)` -> `{yes, terms, no}` as an outsider would put them.
- `afterwards(S, d)`, `runsSaid(S, d)`: his votes, seats and whether he runs it. The closing carries out exactly this: `'votes'`, `'board'` (more than half the seats, while 8% is behind them), or his seats through the ordinary board-seat record, or nothing.
- `diligence(S, A)`: what his shares are worth on what management has told him, and without what his own trading, or the company on his orders, has put on them.
- `fusion(S, A, B)`: what the closing makes of the two, by the closing's own arithmetic. `moods`: sentiment and order flow of the result, so that neither half is marked with the other's mood.
- `contribution(S, A, B)`, `bothNames`, `nameAfter`, `termsSaid`.

## Behaviour to know
- Four letters to one board, then it stops answering. Accepting its terms signs at once, unless the prices have moved against it since it wrote.
- The side whose holders end with less than half has changed hands, so it is that side's loans that are called and its parachutes that open (`calls` in deals.js).
- Leaving costs either side 3% of the smaller of the two. Signing a sale of his company ends its merger, for the fee. If his company earns less than 62% of what it did at signing, the other side leaves for nothing; so it does if his accounts prove false.
- Nobody has appraisal rights in it (shares for listed shares, section 262(b)), and `fairness` reports only dealings inside his group.

## What it is worth
See docs/BALANCE.md, "Mergers of equals".
