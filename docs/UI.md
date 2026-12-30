# UI guide for screen authors

A screen is `js/ui/screens/<id>.js` exporting `{ id, nav, icon, render(param, extra), count?(S) }`. `render` returns DOM built with
`h()`; `morph()` patches the page, so **render must be a cheap pure function of `G.S` + `local()` state**. It runs up to ~5 times a
second while the clock runs, and again after every action. Budget: under ~25 ms. Never mutate `G.S` in render; never start timers.

```js
import { h, G, local, phone, touch, panel, kpi, kpis, btn, table, tabs, seg, slider, number, select, field, check, chip, note, empty, kv, term, chg, tone, FMT, meter, modal, closeModal, drawModal, confirmBox, toast, ic } from '../kit.js';
import { line, fan, bars, waterfallChart, heat, scatter, stackArea, treemap, capStack, spark } from '../charts.js';
import { coCell, coLink, who, wire, stockTicket, debtTicket, Seal, Face, Art, statusChip, rating, asPicker, sparkCell } from '../parts.js';
```
- `G.S` state · `G.go(screen, param, extra)` · `G.act({type,...}, {quiet, sound})` runs an engine action, toasts `msg`, re-renders, returns the
  result. An open sheet is redrawn just after your handler finishes, so close it in the handler if its preview no longer makes sense · `G.as()` who the player is acting as ('P' or a company id) · `G.rerender()` · `G.openLetter(id)` · `G.showTerm(codexId)`.
- `local('key', {defaults})` persistent view state for the session. Mutate it, then `G.rerender()` (or `drawModal()` inside a modal; `G.rerender()`
  does both).
- `modal({title, body: () => node, foot: (close) => [btns], size: 'wide'|'slim'|'tall'})`: `body` is re-run on every `drawModal()`. The clock stops while a
  modal is open. Multi-step wizards: keep a `step` in a closure and draw by it.
- `toast(msg, ok, {go, more, from, ms})` is rarely needed: `G.act` does it. On a phone it shows three lines for at most six seconds; a tap shows the rest and
  holds it. With `go` the tap runs that instead, and `more` is the line that says so.
- `h('div.panel.flush', {onclick, class, style:{}, html, key}, ...kids)`. `html` is only for our own art strings, never for data. Give list items
  a `key` when identity matters. An `a`, `tr` or `th` with `onclick` (and no `href`) is made focusable and answers Enter by itself; anything else that acts on a
  click should be a `button`.
- `table(cols, rows, {id, sort:'-k', onRow, limit, nosort, empty})`: cols `{k,label,fmt,cell(row),n,sort(row),term,tip,c}`.
  `fmt`: money pct spct px num int n1 n2 mult bps cents shs date my text. Money is $mm in, compact string out.
- Charts take plain arrays and size themselves: `line({series:[{name,y,c?,area?,dash?}],x,xf,yf,h,refs:[{y,label}],vrefs:[{i|x,label}],numx,log,sign,zero})`,
  `fan({x,p:{5:[],25:[],50:[],75:[],95:[]},hist,refs,yf,xf,log})`, `bars({cats,series:[{name,v}],stacked,horiz,signed,refs,yf,h,onPick})`,
  `waterfallChart({items:[{label,v,total?}]})`, `heat({rows,cols,v,fmt,mid|seq,rl,cl,hi,onPick})`, `scatter({pts:[{x,y,label,c,show,id}],xf,yf,xl,yl,logx,onPick})`,
  `stackArea({x,series,xf,yf,marker:{x,label}})`, `treemap({items:[{id,label,name,size,val,group}],scale,onPick,h})`,
  `capStack({tranches:[{id,name,face,rec,rank,px,mine}],ev,evLabel,h,onPick})` (senior at the bottom). At most 7 series, colours are assigned in order; do not
  pass custom colours except `var(--s0)` for context/other and `var(--ink)`. Never two y-axes.

## Look and voice
- Pink-sheet newsprint. Use the classes in `css/app.css` (`panel`, `grid` + `w3..w12`, `kpis`, `row`, `col`, `note`, `chip`, `btn pri|buy|sell|ghost|xs`,
  `.panel.board` for one dark teal hero panel per screen at most). Need something bespoke? Put a small `h('style', …)` in the screen, scoped by a class,
  using the CSS variables only, so both themes work. No new colours, no gradients, no shadows, no emoji, no uppercase tracking.
- `h1` once per screen inside `div.head`, with an optional one-sentence `p.sub`. Sentence case. Buttons say what happens ("Launch the tender", not "Submit").
- One idea per panel, the most important picture first and largest, tables that answer a question. No empty holes in the 12-column grid: spans in a row
  should total 12, and every empty state says what to do next with `empty(title, body, button)`.
- Deadpan financial-press wit in empty states and notes, sparingly. No exclamation marks. Never invent numbers: everything shown is computed.
- **Never a blind decision**: before any consequential button, show the preview from the engine's `preview*` function: cost, odds, before/after, warnings.
  Disabled buttons explain why nearby. Destructive or irreversible actions use `confirmBox`.
- Use `term('codex-id', 'label')` on jargon the first time it appears on a screen (ids in `js/data/codex.js`; check they resolve with `codexLookup`).

## Phone first (a hard requirement, not a check at the end)
Most play happens on a phone, one-handed, at 390 x 844 (and 360 wide). Design each screen for that first, then let it spread out on a desktop.
- The shell already gives you: section chips, a dock with the clock's play button, bottom sheets instead of dialogs (`modal()` does this), a back gesture that
  closes sheets, 44 px controls, 16 px inputs, sticky first columns, safe areas. Do not re-implement or fight any of it. `phone()` (<= 640 px) and `touch()` are exported from kit.
- **The first screenful answers the question** the player came with: headline number, picture, main action. No long intro, no wall of KPIs (six at most, two per row).
- `table()` becomes a card list on phones: first column is the title, then mark columns `m:'main'` (the one big number on the right), `m:'sub'` (two to four details),
  `m:'act'` (a button column), `m:'hide'`. Set these on every table with more than three columns; choose what matters, do not dump ten fields. Use `cards:false`
  only for true grids (financial statements, option chains, sensitivity tables): those scroll sideways with a sticky first column.
- Rows of action buttons: `div.row.acts` (one swipeable row on a phone). Put the primary action first.
- Long screens: use `tabs()` or `seg()` to split into views of two to four screenfuls rather than one endless scroll. Wizards: one decision per step, live consequences
  directly beneath the control that causes them, footer buttons in `foot` so they stay under the thumb.
- Prefer sliders, steppers and preset chips ("To 10%", "Half", "Max") over typing. Give number inputs a preset row.
- Charts: nothing may depend on hover. Label the key values directly; tooltips follow a dragged finger. Default height is capped at 230 px on phones (`hm` overrides).
- No horizontal page overflow at 360 px, no control under 34 px, no text under 13 px.
- Phones are 4-6x slower than this container: keep render under ~8 ms here. Memoise heavy analytics in `local()` keyed by `S.day` and inputs, and compute Monte Carlo etc. only on
  demand (a button, or when the view is opened), never on every tick.
- A phone on its side (844 to 956 wide, under 480 high, touch) gets the phone shell too, but keeps the wide page layout: `phone()` and the `max-width:820px` rules stay
  false there. Tablets get the desktop shell with finger-sized controls (`pointer:coarse`).
- Then check 720, 844 x 390, 1024 and 1440 px in both themes. Inputs need labels and stable `id`s; everything reachable by keyboard.
- `count(S)` on a screen is how the player learns something is waiting there. The shell shows it on the rail, the section chip, the dock tab and the More tile, on every
  repaint, so keep it well under a millisecond.

Check your work in a real browser. Start your own isolated server (it serves everyone else's UI files from git HEAD, so nobody can break you):
`node /tmp/claude-0/s/693862913109/scratchpad/iso.mjs <port> "js/ui/screens/<yours>.js"` (run it in the background, stop it when done), then
- phone (iPhone profile; also reports overflow and small targets): `PORT=<port> node /tmp/claude-0/s/693862913109/scratchpad/phone.cjs <outdir> <light|dark> "name|js" "name2|js" ...`
- any size: `node /tmp/claude-0/s/693862913109/scratchpad/shot.cjs <port> out.png 1440 1000 <light|dark> "js"`
The page exposes `CL` (= `G`). Start with `CL.newGame({seed:'q',difficulty:'heir',scenario:'bust'})`, wait about 8 s for the prologue, close the welcome sheet with
`document.querySelector('.x')?.click()`, then `CL.go('screen','param')`. To reach an interesting state quickly, call `CL.act({...})` or advance with
`const {step}=await import('/js/engine/index.js'); for(let i=0;i<130;i++) step(CL.S); CL.rerender()`.

## The shell (`app.js`, `kit.js`, `store.js`, `app.css`, `sw.js`)
- **Everything named is a link** (`links.js`). After a screen or sheet is built, `linkify()` finds companies (dead ones too), chief executives, rivals, funds, industries and commodities in its text, and the first mention of a codex term in prose.
  Screens write plain names and do nothing. It leaves alone buttons, `h1`, table heads, charts, art, and the first cell or heading of a row or card that itself opens something. `related()` ends every page with ways to the others about the same thing;
  a new screen needs a line in `NEXT` or a case in `subject()`. `kpi(..., {go})` makes a figure a link. `test/links.test.mjs` walks them.
- **Hedges** (`options.js`): `owned()` says what is held of an underlying, swaps included; `hedge()` prices the one option nearest to answering for it; `hedgeSheet()` offers it. The options page shows the first two on every view. `G.afterShort()` makes the offer after a short;
  one worked over days is remembered in `S.flags.capAsk` and offered by the clock when the order is gone (`filled()`).
- **Municipal bonds** (`munis.js`): the market, an issuer, a bond (its issuer's page with the bond first), and `muniTicket(id, side)`. `G.go('munis', 'trouble' | 'good' | 'high' | 'yours' | issuer | bond)`. `FOLD` in `screens/index.js` names the sections a phone's row has no room for and what they are found behind: Swaps, behind the last tab of Options.
- **A town in trouble** (`towncase.js`): `G.go('munis', caseId)`, ids `k7…`. First what is going on and the next date, then what he holds in it with his share of the ballots, then what he can do now, each with the reason if he cannot; classes, the judge's tests, the law and the docket are behind tabs. Every sheet shows both ways it can end in dollars. `caseCard` is the same case in a list, on Munis and on Court. Buy on a class opens the bond of it that dealers have most of, and the ticket changes between the bonds of a class.
- **What management tells you** (`js/ui/inside.js`): `insidePanel(id)` heads the overview of a company he runs or sits on the board of, and its cockpit; `insideList()` is one line a company under Empire; `packSheet`, `tellSheet` and `booksSheet` are behind them. All of them return null, or nothing, for a company he is outside of. In a ticket `previewInsider().msg` says what it is that he knows; `clean` means that nothing in it matters today, and `ten` that he is only a large holder.
- **Learn, Explain, the coach**: `docs/LEARN.md`. The shell puts the question mark on a page (`placeAsk`) and the coach's card above it; `kit.js` puts one in the head of a sheet opened with `explain: {id, at}`, if `js/learn` has something to say about that id. Learn is folded behind Codex on a phone's row of sections. What a device has been taught is in `store.js` (`learned`, `jot`), not in the career.
- **Proposing a merger** (`js/ui/merge.js`): the room that starts from his company. What it shows of the other one comes from `partnerView`, `previewDeal` and `equalsView` on street copies; `test/leak.test.mjs` reads the list, the search and every step.
- **Strips**: on a phone the sections, tabs and `.acts` wrap. Do not make them scroll sideways and do not animate the ticker in CSS: iOS draws both as separate layers and was seen to lose them. `mend()` rebuilds the strips that still scroll.
- **The trail**: `G.go` records each page with how far down it was, `G.back()` returns to it. History entries carry `{n, k}`: which stop, and how many of ours lie behind it. Same address, same stop.
- **Colours** are tokens in `:root`, written twice: plain light values for browsers without `light-dark()` (before Safari 17.5 and Chrome 123), then the pairs inside
  `@supports`. Rules and screens use `var(--…)` only, never `light-dark()` directly. Text tokens keep 4.5:1 on every background; `test/shell.test.mjs` checks both.
- **The phone shell** applies at `(max-width:820px),(max-height:480px) and (pointer:coarse)`. The same string is `mqDock` in `app.js` and the media query in `app.css`.
- **Saves.** `auto` is written 1.5 s after a start, every quarter, after 20 s at rest and when the page is hidden. `slot1` to `slot3` belong to the player. A save is only
  ever written over by the same career (`S.flags.cid`, stamped at the start; older games are known by seed, name, scenario and stake) at the same day or later. Otherwise the old
  autosave moves to the shelf, `prev1` to `prev3`, shown as Earlier games. When the shelf is full the least played game leaves it, and the player is told which before
  agreeing. Loading and `Save here` ask first when a position would be given up, and say which. All loads go through `G.offer(S)`, never straight to `G.start`.
- **A refused save** (private window, full disk) returns `false`, is held in memory as `mem:<slot>`, and raises the notice bar until a save succeeds. A failed write changes
  nothing already stored.
- **Moving a game**: Save to a file shares or downloads the packed text (`CL1:` plus base64 gzip), Load from a file reads it back, and the front page has the same sheet under
  Saved games. Copy and paste is the fallback; the text box never holds more than 2,000 characters.
- **`V.id === 'loading'`** while the prologue runs or a career is being filed: nothing draws, navigates or starts until it changes.
- **The keyboard** lies over the page and leaves its size alone. While a sheet is open, `fit()` in `kit.js` listens to `visualViewport` (`resize` and `scroll`) and cuts the box the sheet stands in to what is visible: `--kb` is the part of its foot that is covered, `--pan` how far the browser has pushed its head out of sight. Under 100 px it does nothing, because the installed app on iOS 26 reports a page shorter than the glass by the status bar. `size:'tall'` keeps a phone's sheet at full height, for a list that changes under the field as one types. Tried with a stand-in for `visualViewport` in a browser tab and in the installed frame; not yet on a real iPhone.
- **Sheets** own one history entry each. `kit.js` settles the history one step at a time after closing; navigation waits for it (`backPending`). The page behind is `inert`.
- **Missions**: the engine judges them weekly, so the shell checks `career.goalState` after every action and every week, announces new ones once, and counts the rewards still
  to be collected on Career.
- **Offline, one edition at a time** (https only; the single file does not use it). `sw.js` keeps the game in whole editions, each in a cache of its own. On every opening it asks for all the files again; if they all arrive in three seconds the page is made of them, otherwise of the last whole edition, and the new one is ready next time. Every file of a page comes from the
  edition that page was given, so versions never mix. What an edition consists of is read off the files themselves (`FIND`: imports, `src`, `href`, `url()`), so **a module must be named by a relative import on a line of its own**, never built from pieces; `test/shell.test.mjs` compares what the worker finds with what is there. A file that fails, a line that is cut and a line that stalls all count as no new edition.
  **The crossing from releases before this one.** The worker on a phone that has the game already hands out each file as it comes, new beside old: cut anywhere after the first few files, it left a page that would not start, online or off. So `index.html` begins with a script (`#boot`, before the style sheet, which would hold it up) that replaces that worker before it is asked for a module and opens the page again. The new worker marks what it hands out (`data-edition`), adopts the old cache if every file of a page is in it, and until a whole new edition has come the phone plays the old one.
  Each answer is read to its end as it comes: one left unread keeps its connection, and a server with six to give then has none for the rest.
  *Tried* in Chromium as an iPhone 13 against a server that cuts, drops and stalls, from the live release to this one after 1, 2, 3, 20, 30, 40, 60, 90, 100 and 130 files, with one engine file lost, and from this one to a next one: always one edition, and always playable offline. Not tried on WebKit or on a phone.
- `test/shell.test.mjs` runs the real `app.js` on `test/fake-dom.mjs`. It has no layout, so sizes, overlap and overflow still need a browser.
- **Private companies** (`private.js`): the list, and the page of any company with `co.pv` (`company.js` hands it over). `G.go` sends every page asked for with a quiet company to that one page, since there is nothing to trade, insure or project; `section()` lights Raiding for it. What a tab
  shows depends on `known()`: a new figure on this page is either in `hearsay()`, in `book()` behind stage 1, or behind `closedBook()`. `doors(S, c)` is the row of what may be done, each with its preview, and says under the row why a shut one is shut; the sheets (`bidSheet`, `digSheet`, `stepSheet`, `takeSheet`, `outSheet`) are in the same file. His own company, and one in court, have the ordinary pages. A company that floats takes a ticker, and `S.pv.was` sends its old address on. Do not wrap a `seg()` in `field()`: a label passes a tap on its words to its first button. `test/leak.test.mjs` reads five of them at three stages in both worlds.
