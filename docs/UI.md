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
  result · `G.as()` who the player is acting as ('P' or a company id) · `G.rerender()` · `G.openLetter(id)` · `G.showTerm(codexId)`.
- `local('key', {defaults})` persistent view state for the session. Mutate it, then `G.rerender()` (or `drawModal()` inside a modal; `G.rerender()`
  does both).
- `modal({title, body: () => node, foot: (close) => [btns], size: 'wide'|'slim'})`: `body` is re-run on every `drawModal()`. The clock stops while a
  modal is open. Multi-step wizards: keep a `step` in a closure and draw by it.
- `h('div.panel.flush', {onclick, class, style:{}, html, key}, ...kids)`. `html` is only for our own art strings, never for data. Give list items
  a `key` when identity matters.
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
- Then check 720, 1024 and 1440 px in both themes. Inputs need labels and stable `id`s; everything reachable by keyboard.

Check your work in a real browser. Start your own isolated server (it serves everyone else's UI files from git HEAD, so nobody can break you):
`node /tmp/claude-0/s/693862913109/scratchpad/iso.mjs <port> "js/ui/screens/<yours>.js"` (run it in the background, stop it when done), then
- phone (iPhone profile; also reports overflow and small targets): `PORT=<port> node /tmp/claude-0/s/693862913109/scratchpad/phone.cjs <outdir> <light|dark> "name|js" "name2|js" ...`
- any size: `node /tmp/claude-0/s/693862913109/scratchpad/shot.cjs <port> out.png 1440 1000 <light|dark> "js"`
The page exposes `CL` (= `G`). Start with `CL.newGame({seed:'q',difficulty:'heir',scenario:'bust'})`, wait about 8 s for the prologue, close the welcome sheet with
`document.querySelector('.x')?.click()`, then `CL.go('screen','param')`. To reach an interesting state quickly, call `CL.act({...})` or advance with
`const {step}=await import('/js/engine/index.js'); for(let i=0;i<130;i++) step(CL.S); CL.rerender()`.
