# Lessons, explanations and the coach: guide for writers

The game teaches finance to whoever asks, and says nothing to whoever does not. Three things do it:

- **Learn** (`js/ui/screens/learn.js`): 17 lessons of about two minutes, each one sheet with three to five short screens and a closing one.
- **Explain** (`js/ui/explain.js`): the question mark beside a page's name, and in the head of a ticket. It says what the page or the ticket says, with its own figures.
- **The coach** (`js/ui/coach.js`): "Do it for real". A card in the flow at the top of the page, one step at a time.

What they say is data, in `js/learn`. You write data; the frame draws, counts, remembers and links. If you find yourself editing `js/ui`, stop and ask.

| File | Holds | Pattern to copy |
|---|---|---|
| `index.js` | the outline (ids, titles, one line each), look-ups | nothing to edit |
| `values.js`, `debt.js`, `trading.js`, `deals.js` | lessons, by id | `company-cost`, `price-and-yield` |
| `pages.js`, `pages-debt.js`, `pages-trading.js`, `pages-deals.js` | explanations of pages and tickets | `desk`, `company`, `SHEETS.stock` |
| `pick.js` | finds a live example | |
| `parts.js` | `sums()`, `split()`, steps that several coached parts share (`openCo()`, `SMALL`), the styles (`.ln-`) | |

A slot that nobody has written is not shown, and nothing links to it. `node --test test/learn.test.mjs` lists the lessons still missing, and takes in whatever you add by itself.

## A lesson

```js
'company-cost': {
  codex: ['market-cap', 'enterprise-value'],     // one to four entries it covers. They get a Lesson link, and the search finds the lesson by them
  example: (S) => …,                             // x, from the player's world, or null. Runs once, when the sheet opens
  made: { name: 'Example & Sons', px: 20, … },   // the same fields in round numbers, for a world without an example
  screens: [ … three to five … ],
  keep: 'One sentence to keep.',                 // at most 30 words
  coach: [ … ],
}
```

**`example`** starts from `pick.js`: `stock(S, test, {short})`, `bond(S, test)` (falls back on a Treasury), `treasury(S, years)`, `deal(S, test)`, `kase(S, test)`, `town(S, test)`,
`optioned(S, test)`. Each prefers what the player holds and sets `mine`. Return plain fields, worked out by the engine's own functions, so that `screens` never touches `S`. The frame adds `x.made`; when it is true
the screens say "An example, in round numbers" by themselves. `made` has to have every field that `example` returns.

**A screen** is `{kind, h, text, pic, after, …}`. `h`, `text` and `after` are a string or a function of `(x, v)`; `v` is where the slider stands. `text` may be a list of paragraphs, and a paragraph a list of pieces with `term('codex-id', 'word')`
in it. `pic(x, v)` returns a node: a chart from `js/ui/charts.js` (`hm: 190` or so), `sums([[sign, label, value, codexId]])`, `split([[label, amount, text, colour]])`.

| kind | what it is | needs |
|---|---|---|
| `idea` | the thing in everyday words. No figures from the world | |
| `real` | the same with `x` | usually `pic` |
| `move` | one thing to move | `move: {label, range: (x) => [min, max, step], start: (x) => v, fmt}` or `pick: {label, options: [[v, label]], start}`. `text` and `pic` follow `v` |
| `ask` | one question | `ask: [{t, ok, why}]`, two to four answers, one right. Every `why` says why, also for the right one, and never scolds. "Yes." and "Not this one." are put in front |
| `more` | anything else worth a screen, once | |

What is moved stands under the heading, and `text` and `pic` under it: so it is in sight on a short screen, and does not run away from the thumb when the text changes its length.

All of the first four are required, in whatever order reads best. The closing screen (`keep`, the codex, the next lesson, "Do it for real", the line that this is a game) is the frame's.

## A coached step

```js
{ do: 'Press Buy.', help: 'That opens a ticket. Nothing is bought until its last button.',
  go: ['stocks', null, null],                 // where "Take me there" leads, as for G.go. Only if it is another page
  where: { page: 'company' },                 // the page the step happens on. Elsewhere the card says to go back
  in: 'stock',                                // the ticket the step happens in: the card stands in that sheet
  done: { sheet: 'stock' } }                  // the sign that it has been done; or tap: 'Seen it', a button, for reading
```

Four more. `over: (S, p) =>` is for a step about something that can end while he is away, such as a bid (`p`: the page's parameter where the last step was met): when it is true, the coach goes back to the step before, which finds another. The rest are for steps on the edge between a page and a ticket: `out: true` beside `in` says that the step also stands on the page ("Shut this ticket, and tap the ten-year"). `ahead: true` on "Press Buy" says that the ticket counts from wherever it was opened, so that somebody who buys from
the quick look is not told to open a company. And `do`, `help` and `go` may be functions of `(S, x)`, where `x` is `{page: on the page and not in a ticket, co: the company of an earlier step, p: what the last page was about}`; `x` may be empty.

The frame remembers the page on which the last step was met. Away from it the card names that page and its tab, and takes him back. So give `where` a `tab` if the step is about one, and put the tab's name in `TAB` in `coach.js`. If he shuts the ticket on the last step, that counts as looking, and the card says so; if the card is out of sight by then, a note leads up to it. The closing card goes by itself when he opens another page.

`done` and `where` take, all of those given having to be true:
`page` (id or list), `param` (true, a value, or `(p, S) =>`), `tab` (`[local key, tab]`, such as `['co', 'debt']` or `['credit', 'gov']`), `sheet` (id or list), `holds` (`eq short debt gov muni opt fut swp`: more of it than when the coach
began; an order left working counts), and `when: (S, {page, param, at}) =>`, where `at` is what the open ticket says of itself (below). They run on every repaint: look things up, work nothing out.

- `do` at most 24 words, `help` at most 36, at most eight steps.
- A beginner takes the first thing in a list. Look at what that is (a bankrupt company, a private one, an option the wrong way round), and let `done` refuse it and `help` say why.
- Name buttons and lines by the words on the screen, and check them on a phone's width.
- The step that `holds` something is the last. The frame gives it the button "Look, and do not buy" ("sell", for a short). Never word a step as if buying were required.
- The coach presses nothing. A step that needs a press says what to press.

## An explanation of a page

```js
{ page: 'desk', when: (S, p, x) => …,         // for one view of a page. Cheap: asked on every repaint. Without it, the page in general
  title, for: 'What the page is for.',
  figures: (S, p, x) => [{ k: 'Cash', v: money(a.cash), say: 'What it means, now.', term: 'codex-id' }],   // two to four
  first: 'what a beginner should look at first',    // follows "Look first at: "
  lessons: ['one-or-many'] }                   // one or two; unwritten ones are left out
```

`v` is worked out by the same call as the page's own figure and **has to stand on the page, to the letter**: the test opens the page and looks. A page with tabs explains the tab that is open (`local('co').tab`). `figures` runs only when the question mark is pressed.
`title`, `for`, `first` and `lessons` may be functions of `(S, p, x)`. Nothing hidden: use `facts(S, c)` and what the page uses, never `trueEbitda`. `test/leak.test.mjs` reads the explanations too.

**A ticket** has `lines` instead of figures. The frame reads label and figure off the open sheet (`.fx` and `.dr-four` boxes, `.dr-chain` rows, then `.kv` rows), so they cannot differ from it; you say what each means:

```js
SHEETS_DEBT.bond = { title, for: (S, x) => …, first: (S, x) => …, lessons,
  lines: [[/^Average price$/, 'text' | (v, x, S) => 'text', 'codex-id'], …] }
```

A row without a line is left out, so cover them all, on both sides of the trade; `test/learn.test.mjs` shows how the stock ticket is checked for that. `STOCK_LINES` in `pages.js` can be reused.
`x` is what the ticket says of itself. All have `as`, `side` (1 or −1) and `cost`, except as noted:

| id | sheet | `x` |
|---|---|---|
| `stock`, `short` | `stockTicket` | `c, co, route ('now' 'work' 'block' 'swap'), q, px` |
| `bond` | `debtTicket` (company page), `tradeSheet` (Credit); different labels | `d, c, face` |
| `gov` | `govSheet` (Credit), `debtTicket` | `d, face` |
| `muni` | `muniTicket` | `b, face` |
| `option` | `openTicket` | `u, legs, shares`; no `side` |
| `hedge` | `hedgeSheet` | `u, X`; no `side` |
| `future` | `futTicket` | `c, exp, n` |
| `offer` | `openRoom` | `co, c, way, step, px, R`; no `side`, no `cost`. It has steps, and `lines` see the one that is open |

These hooks are in place. The question mark appears when the id has an entry.

## The slots

Lessons: see `GROUPS` in `index.js`. Pages, by file. `pages.js`: desk and company (written), stocks, inbox, news, lab, reports, rivals, career. `pages-debt.js`: credit, credit with one bond, munis, a town, a town's case (`/^k\d/`), lmt, court; tickets `bond`, `gov`, `muni`.
`pages-trading.js`: commodities, one commodity, options, swaps; tickets `short`, `option`, `hedge`, `future`. `pages-deals.js`: deals, private, a private company (page `company`, `when` it is `veiled`), empire; ticket `offer`. Codex, Learn and the obituary need none.
The question mark stands beside the first `h1`; look at your page at 360 px, and in a dark panel or over tabs, where it takes the corner.

## Rules

1. **The career must not notice.** No action, no write to `S`, no draw from `S.rng`. Progress is per device (`learned()`, `jot()` in `store.js`: localStorage, or memory if it is refused).
2. **Strange worlds**: no debt, no EBITDA, no holdings, nothing in cash or less than nothing, a career that has ended, a save without `S.pv` or `S.muni`, no open case, no announced bid. `example` returns null rather than something silly.
3. **Short.** A screen's text at most 65 words, an answer 48, `say` 45, `for` 45, `first` about 50. The test counts.
4. **Right.** State the conditions ("if held to the end and paid in full"). Say where the game simplifies. About real cases, nothing beyond the codex. No advice on real investments.
5. **Voice**: plain, warm, exact, dry in small doses. A technical word is explained in the same sentence or is a `term()`; the first mention of most codex terms in a paragraph becomes a link by itself. No exclamation marks, no emoji, no scolding.
6. **Figures are computed**, except in `idea`, `ask` and `made`.
7. Each module is named by a relative import on a line of its own (the offline worker reads them).
8. Look at it at 390 and 360 px, light and dark, before you call it finished: every screen, the slider at both ends, and the whole coach.
