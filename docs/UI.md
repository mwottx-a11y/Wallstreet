# UI guide for screen authors

A screen is `js/ui/screens/<id>.js` exporting `{ id, nav, icon, render(param, extra), count?(S) }`. `render` returns DOM built with
`h()`; `morph()` patches the page, so **render must be a cheap pure function of `G.S` + `local()` state**. It runs up to ~5 times a
second while the clock runs, and again after every action. Budget: under ~25 ms. Never mutate `G.S` in render; never start timers.

```js
import { h, G, local, panel, kpi, kpis, btn, table, tabs, seg, slider, number, select, field, check, chip, note, empty, kv, term, chg, tone, FMT, meter, modal, closeModal, drawModal, confirmBox, toast, ic } from '../kit.js';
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
- Must work at 1440, 1024, 720 and 390 px wide in both themes: wide tables are inside `table()` (scrolls itself); inputs need labels and stable `id`s;
  controls at least 28 px, primary ones 36 px+; everything reachable by keyboard.
