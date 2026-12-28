// A very small UI layer. Screens are functions that return DOM; morph() patches the page to match,
// so inputs keep focus and scroll positions survive while the market ticks underneath.
import { money, pct, spct, px, num, mult, bps, cents, shs, fmtDate, fmtMY } from '../engine/util.js';
import { icon } from './art.js';

// ---------- elements ----------
// h('div.panel.flush', {onclick, title, style:{...}, html:'<svg…>' (trusted art only), key}, ...children)
const SVGNS = 'http://www.w3.org/2000/svg';
const enter = (e) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); e.currentTarget.click(); } };
export function h(tag, props, ...kids) {
  if (props instanceof Node || typeof props !== 'object' || Array.isArray(props)) { kids.unshift(props); props = null; }
  const [t, ...cls] = tag.split('.'), el = t === 'svg' ? document.createElementNS(SVGNS, 'svg') : document.createElement(t || 'div');
  if (cls.length) el.setAttribute('class', cls.join(' '));
  for (const k in props || {}) {
    const v = props[k]; if (v == null || v === false) continue;
    if (k.startsWith('on')) { el[k] = v; (el.__h ||= {})[k] = v; }
    else if (k === 'html') { el.innerHTML = v; el.__html = v; }
    else if (k === 'style' && typeof v === 'object') { for (const s in v) s.startsWith('--') ? el.style.setProperty(s, v[s]) : (el.style[s] = v[s]); }
    else if (k === 'class') el.setAttribute('class', [el.getAttribute('class'), v].filter(Boolean).join(' '));
    else if (k === 'key') el.__key = String(v);
    else if (k === 'value') { el.__val = v; if (t !== 'select') el.value = v; }
    else if (k === 'checked') el.checked = !!v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  if (props?.onclick && (t === 'a' && props.href == null || t === 'tr' || t === 'th') && props.tabindex == null) { el.setAttribute('tabindex', 0); if (t === 'a' && !props.role) el.setAttribute('role', 'link'); if (!props.onkeydown) { el.onkeydown = enter; (el.__h ||= {}).onkeydown = enter; } } // links, rows and column heads that act on a click answer the keyboard too
  add(el, kids); if (t === 'select' && props?.value != null) el.value = props.value;
  return el;
}
function add(el, kids) { for (const k of kids) { if (k == null || k === false || k === true) continue; if (Array.isArray(k)) add(el, k); else el.appendChild(k instanceof Node ? k : document.createTextNode(String(k))); } }
export const frag = (...k) => { const f = document.createDocumentFragment(); add(f, k); return f; };

export function morph(a, b) { // make a look like b; returns the live node
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName || a.__key !== b.__key || !a.__chart !== !b.__chart) { a.replaceWith(b); return b; } // a chart never becomes anything else
  if (a.nodeType === 3) { if (a.data !== b.data) a.data = b.data; return a; }
  if (a.nodeType !== 1) return a;
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value && !(name === 'open' && a.nodeName === 'DETAILS')) a.setAttribute(name, value);
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && name !== 'open' && !(a.__chart && name === 'style')) a.removeAttribute(name);
  for (const k in { ...(a.__h || {}), ...(b.__h || {}) }) a[k] = b.__h?.[k] || null; a.__h = b.__h;
  if (b.__chart) { a.__chart = b.__chart; requestPaint(a); return a; }
  if (b.__html != null) { if (a.__html !== b.__html) { a.innerHTML = b.__html; a.__html = b.__html; } return a; }
  const act = document.activeElement === a;
  if (a.nodeName === 'INPUT' || a.nodeName === 'TEXTAREA') { if (!act && a.value !== b.value) a.value = b.value; if (a.checked !== b.checked) a.checked = b.checked; return a; }
  let i = 0; const A = [...a.childNodes], B = [...b.childNodes];
  for (; i < B.length; i++) { if (i < A.length) morph(A[i], B[i]); else a.appendChild(B[i]); }
  for (; i < A.length; i++) A[i].remove();
  if (a.nodeName === 'SELECT' && !act && b.__val != null) a.value = b.__val;
  return a;
}
let polish = null; export const setPolish = (f) => { polish = f; }; // what is done to a sheet between building it and showing it (links.js, coach.js)
let asker = null; export const setAsker = (f) => { asker = f; }; // the button that explains a sheet, for one that says what it is: modal({explain: {id, at}}) (explain.js)
let painter = null; export const setPainter = (f) => { painter = f; };
const q = new Set(); let raf = 0;
export function requestPaint(el) { q.add(el); if (!raf) raf = requestAnimationFrame(() => { raf = 0; for (const e of q) if (e.isConnected) painter?.(e); q.clear(); }); }
export function paintAll(root) { for (const e of root.querySelectorAll('.chart')) if (e.__chart) requestPaint(e); }

// ---------- state shared by screens ----------
const LOC = {}; // per-view scratch state: survives re-render, not saved with the game
export const local = (key, init = {}) => (LOC[key] ||= typeof init === 'function' ? init() : { ...init });
export const peek = (key) => LOC[key] || {}; // only looks. local() would leave an empty state behind, and the screen it belongs to would then never get its own
export const G = { S: null, go: null, act: null, rerender: () => {} }; // filled in by app.js
// Phones get cards instead of wide tables, sheets instead of dialogs, and a lighter redraw.
const mqPhone = matchMedia('(max-width:640px)'), mqTouch = matchMedia('(hover:none)');
export const phone = () => mqPhone.matches; export const touch = () => mqTouch.matches;
mqPhone.addEventListener?.('change', () => G.rerender());
export const set = (o, k, v) => () => { o[k] = v; G.rerender(); };

// ---------- formatting ----------
export const FMT = { money, pct, spct, px, num, mult, bps, cents, shs, int: (x) => num(x), n1: (x) => num(x, 1), n2: (x) => num(x, 2), date: (d) => (d == null ? '' : fmtDate(G.S, d)), my: (d) => fmtMY(G.S, d), text: (x) => x ?? '' };
export const tone = (x) => (x > 0 ? 'up' : x < 0 ? 'down' : 'mut');
export const chg = (x, f = spct) => h('span.nw', { class: tone(Math.abs(x) < 5e-5 ? 0 : x) }, f(x));
export const ic = (n, s = 18) => h('span', { html: icon(n, s), style: { display: 'inline-flex' }, 'aria-hidden': 'true' });
export const term = (id, text) => h('span.term', { 'data-term': id, tabindex: 0 }, text || id);

// ---------- components ----------
export const btn = (label, onclick, o = {}) => h('button.btn', { type: 'button', onclick, class: o.c, disabled: o.off, title: o.tip, 'aria-label': o.aria }, o.ic && ic(o.ic, 16), label);
export const panel = (title, body, o = {}) => h('section.panel', { class: [o.c, o.w && 'w' + o.w].filter(Boolean).join(' '), key: o.key }, title && h('header', h('h3', title), o.sub && h('span.sm', o.sub), o.right), body);
export const kpi = (label, value, sub, o = {}) => h('div.kpi', { class: [o.big && 'big', o.go && 'go'].filter(Boolean).join(' '), onclick: o.go, onkeydown: o.go && enter, role: o.go && 'link', tabindex: o.go ? 0 : null }, h('small', o.term ? term(o.term, label) : label), h('b', { class: o.tone }, value), sub != null && h('i', { class: o.subTone || 'mut' }, sub));
export const kpis = (...k) => h('div.kpis', ...k);
export const chip = (t, c = '') => h('span.chip', { class: c }, t);
export const note = (t, c = '') => h('div.note', { class: c }, t);
export const empty = (title, body, action) => h('div.empty', h('span.serif', title), body && h('p', { style: { margin: '0 auto 10px' } }, body), action);
export function seg(options, value, onpick, o = {}) { return h('div.seg', { role: 'group', 'aria-label': o.label }, options.map((x) => { const [v, l] = Array.isArray(x) ? x : [x, x]; return h('button', { type: 'button', 'aria-pressed': String(v === value), onclick: () => onpick(v) }, l); })); }
export function tabs(options, value, onpick) { return h('div.tabs', { role: 'tablist' }, options.map(([v, l]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(v === value), onclick: () => onpick(v) }, l))); }
export const select = (options, value, onpick, o = {}) => h('select', { value, id: o.id, 'aria-label': o.label, onchange: (e) => onpick(e.target.value) }, options.map((x) => { const [v, l] = Array.isArray(x) ? x : [x, x]; return h('option', { value: v, selected: String(v) === String(value) }, l); }));
export const field = (label, control, v) => h('label.f', h('span', label, v != null && h('span.v', v)), control);
export const slider = (label, value, [min, max, step], oninput, fmt = (x) => x, o = {}) => field(o.term ? term(o.term, label) : label, h('input', { type: 'range', min, max, step, value, id: o.id, oninput: (e) => oninput(+e.target.value) }), fmt(value));
export const number = (value, oninput, o = {}) => h('input', { type: 'number', value, min: o.min, max: o.max, step: o.step || 'any', id: o.id, inputmode: 'decimal', 'aria-label': o.label, oninput: (e) => oninput(e.target.value === '' ? 0 : +e.target.value) });
export const check = (label, value, onpick) => h('label.ck', h('input', { type: 'checkbox', checked: value, onchange: (e) => onpick(e.target.checked) }), label);
export const kv = (rows) => h('table.kv', h('tbody', rows.filter(Boolean).map(([k, v, t]) => h('tr', h('td', t ? term(t, k) : k), h('td', v)))));
export const meter = (frac, c = 'var(--s1)', o = {}) => h('div.bar', { title: o.tip }, h('i', { style: { width: Math.max(0, Math.min(1, frac)) * 100 + '%', background: c } }));

// Sortable, paged table. cols: [{k, label, fmt?, cell?(row), n?, sort?(row)|false, tip?, term?, c?}]
// Numbers right-align automatically when fmt is numeric. opts: {id, sort:'k'|'-k', onRow, limit, sel, empty, cls, cards}
// On a phone the same definition renders as a list of cards: the first column is the title, the column marked
// m:'main' (else the first numeric one) sits large on the right, m:'sub' columns form the detail line (else the next
// three), m:'act' columns become the row's button, m:'hide' is dropped. Pass cards:false to keep a scrolling table
// (right for statements and grids, where columns are compared with one another).
const NUMF = new Set(['money', 'pct', 'spct', 'px', 'num', 'mult', 'bps', 'cents', 'shs', 'int', 'n1', 'n2']);
export function table(cols, rows, o = {}) {
  const st = local('tbl:' + (o.id || cols.map((c) => c.k).join()), { sort: o.sort || null, lim: o.limit || 60 }); cols = cols.filter(Boolean);
  const isN = (c) => c.n ?? NUMF.has(c.fmt), val = (c, r) => (c.sort ? c.sort(r) : r[c.k]);
  if (st.sort) { const d = st.sort[0] === '-' ? -1 : 1, k = st.sort.replace('-', ''), c = cols.find((x) => x.k === k); if (c) rows = [...rows].sort((a, b) => { const x = val(c, a), y = val(c, b); if (x == null || (typeof x === 'number' && isNaN(x))) return 1; if (y == null || (typeof y === 'number' && isNaN(y))) return -1; return (x < y ? -1 : x > y ? 1 : 0) * d; }); }
  if (phone() && !st.phone) { st.phone = true; st.lim = Math.min(st.lim, 25); }
  const shown = rows.slice(0, st.lim);
  if (phone() && o.cards !== false && cols.length > 2) return cards(cols, rows, shown, st, o, isN);
  return h('div.scroll', { class: o.cls }, h('table', h('thead', h('tr', cols.map((c) => { const on = st.sort?.replace('-', '') === c.k, can = c.sort !== false && !o.nosort; return h('th', { class: [isN(c) && 'n', can && 's', c.c].filter(Boolean).join(' '), title: c.tip, 'aria-sort': on ? (st.sort[0] === '-' ? 'descending' : 'ascending') : null, onclick: can ? () => { st.sort = on ? (st.sort[0] === '-' ? c.k : '-' + c.k) : isN(c) ? '-' + c.k : c.k; G.rerender(); } : null }, c.term ? term(c.term, c.label) : c.label, on && h('span.ar', st.sort[0] === '-' ? '▼' : '▲')); }))),
    h('tbody', shown.length ? shown.map((r) => h('tr', { class: [o.onRow && 'l', r._c, o.sel && o.sel(r) && 'sel'].filter(Boolean).join(' '), onclick: o.onRow ? (e) => { if (!e.target.closest('button,a,input,select')) o.onRow(r); } : null }, cols.map((c) => { let v = c.cell ? c.cell(r) : c.fmt ? FMT[c.fmt](r[c.k]) : r[c.k]; const cl = [isN(c) && 'n', c.c, c.tone && tone(c.tone === true ? r[c.k] : c.tone(r))].filter(Boolean).join(' '); return h('td', { class: cl }, v); }))) : h('tr', h('td', { colspan: cols.length }, h('div.empty', o.empty || 'Nothing here.'))))),
    rows.length > st.lim && h('div.c', { style: { padding: '8px' } }, btn(`Show more (${rows.length - st.lim} hidden)`, () => { st.lim += 100; G.rerender(); }, { c: 'xs ghost' })));
}

function cards(cols, rows, shown, st, o, isN) {
  const put = (c, r) => (c.cell ? c.cell(r) : c.fmt ? FMT[c.fmt](r[c.k]) : r[c.k]), cls = (c, r) => (c.tone ? tone(c.tone === true ? r[c.k] : c.tone(r)) : '');
  const use = cols.filter((c) => c.m !== 'hide'), title = use.find((c) => c.m === 'title') || use[0], acts = use.filter((c) => c.m === 'act' || (!c.label && c !== title)), rest = use.filter((c) => c !== title && !acts.includes(c)), main = rest.find((c) => c.m === 'main') || rest.find(isN) || rest[0], marked = rest.filter((c) => c.m === 'sub'), sub = marked.length ? marked : rest.filter((c) => c !== main).slice(0, 3);
  const sorts = o.nosort ? [] : cols.filter((c) => c.sort !== false && c.label), cur = st.sort?.replace('-', '');
  return h('div.cards', { class: o.cls }, sorts.length > 1 && rows.length > 6 && h('div.cardsort', h('select', { 'aria-label': 'Sort by', value: cur || '', onchange: (e) => { const c = cols.find((x) => x.k === e.target.value); st.sort = (c && isN(c) ? '-' : '') + e.target.value; G.rerender(); } }, !cur && h('option', { value: '' }, 'Sort by'), sorts.map((c) => h('option', { value: c.k, selected: c.k === cur }, 'Sort: ' + c.label))), cur && h('button.btn', { type: 'button', 'aria-label': 'Reverse order', onclick: () => { st.sort = st.sort[0] === '-' ? cur : '-' + cur; G.rerender(); } }, st.sort[0] === '-' ? '\u25BC' : '\u25B2')),
    shown.length ? shown.map((r) => h('div.card', { class: [o.onRow && 'l', r._c, o.sel && o.sel(r) && 'sel'].filter(Boolean).join(' '), role: o.onRow ? 'button' : null, tabindex: o.onRow ? 0 : null, onclick: o.onRow ? (e) => { if (!e.target.closest('button,a,input,select')) o.onRow(r); } : null, onkeydown: o.onRow ? (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); e.stopPropagation(); o.onRow(r); } } : null },
      h('div.ct', put(title, r)), main && h('div.cm', { class: cls(main, r) }, put(main, r), h('small', main.label)), sub.length > 0 && h('div.cs', sub.map((c) => { const v = put(c, r); return v == null || v === '' ? null : h('span', h('i', c.label + ' '), h('b', { class: cls(c, r) }, v)); })), acts.length > 0 && h('div.ca', acts.map((c) => put(c, r))))) : h('div.empty', o.empty || 'Nothing here.'),
    rows.length > st.lim && h('div.c', { style: { padding: '10px 0' } }, btn(`Show more (${rows.length - st.lim} hidden)`, () => { st.lim += 40; G.rerender(); }, { c: 'ghost' })));
}

// ---------- dialogs, toasts, tooltips ----------
const stack = []; const $ = (id) => document.getElementById(id);
export const modalOpen = () => stack.length > 0, ticketOpen = () => stack.findLast((m) => m.explain)?.explain || null; // the nearest sheet that says what it is
// modal({title, body:()=>node, foot?:(close)=>node, size?:'wide'|'slim'|'tall', onclose?, explain?:{id, at:()=>({…})}}) — body re-renders with the game. 'tall' keeps a phone's sheet at full height, for a list that changes as one types
// Each open sheet owns one history entry, so the phone's back gesture closes it instead of leaving the screen.
// One traversal at a time: browsers finish history.go() later, and a second call before then would walk out of the game.
let swallow = 0, late = 0, owed = false; export const backPending = () => swallow > 0 || owed; const settle = () => { owed = true; setTimeout(square, 0); }; const hs = () => history.state?.sheet || 0;
export function sheetBack() { if (swallow > 0) { swallow = 0; clearTimeout(late); settle(); return true; } if (stack.length > hs()) { closeModal(false, true); return true; } return false; } // called on popstate; true = handled
function square() { // make the history agree with the sheets that are open
  owed = false; if (swallow > 0) return; try { const n = hs() - stack.length; if (n > 0) { swallow = 1; late = setTimeout(() => { swallow = 0; }, 500); history.go(-n); } else if (n < 0) history.pushState({ sheet: stack.length }, ''); } catch { swallow = 0; /* sandboxed frame */ } }
// While a sheet is open the page behind it is inert. Focus goes to the first field with a mouse, to the sheet itself on a touch screen (no keyboard pops up).
const hold = () => $('modal').querySelector('.dlg')?.focus({ preventScroll: true });
export function modal(m) { if (phone()) $('toasts').replaceChildren(); const me = { ...m, prev: document.activeElement }; stack.push(me); try { if (!swallow) hs() >= stack.length ? history.replaceState({ sheet: stack.length }, '') : history.pushState({ sheet: stack.length }, ''); } catch { /* sandboxed frame */ } drawModal(true); $('modal').scrollTop = 0; setTimeout(() => { if (stack[stack.length - 1] !== me) return; if (touch() && !m.keyboard) return hold(); const q = (x) => $('modal').querySelector(x); (q('[autofocus]') || q('.dlg .body input:not([type=file])') || q('.dlg>footer .btn:last-child') || q('.x'))?.focus({ preventScroll: true }); }, 30); }
export function closeModal(all = false, fromBack = false) { const m = stack.pop(); m?.onclose?.(); if (all) while (stack.length) stack.pop()?.onclose?.(); if (!fromBack) settle(); drawModal(true); m?.prev?.focus?.({ preventScroll: true }); if (stack.length && !$('modal').contains(document.activeElement)) hold(); G.rerender(); }
export function drawModal(fresh = false) {
  const el = $('modal'), m = stack[stack.length - 1]; el.classList.toggle('on', !!m); $('app').inert = !!m; if (!m) { const open = el.firstChild; el.replaceChildren(); fit(); if (open) setTimeout(() => G.mend?.(), 320); return; } // 320: after the keyboard has gone
  const made = (f, or) => { try { return f(); } catch (e) { console.error(e); return or(); } };
  const d = h('div.dlg', { class: m.size, role: 'dialog', tabindex: -1, 'aria-modal': 'true', 'aria-label': typeof m.title === 'string' ? m.title : 'Dialog' }, h('header', h('h2', typeof m.title === 'function' ? m.title() : m.title), m.explain && asker?.(m.explain), h('button.x', { type: 'button', 'aria-label': 'Close', onclick: () => closeModal() }, ic('close', 18))), h('div.body', made(() => m.body(() => closeModal()), () => empty('This sheet failed to print', 'Close it and open it again. Whatever you last confirmed stands.'))), m.foot && h('footer', made(() => m.foot(() => closeModal()), () => btn('Close', () => closeModal()))));
  polish?.(d, m); if (fresh || !el.firstChild) { el.replaceChildren(d); fit(); paintAll(el); } else { morph(el.firstChild, d); paintAll(el); }
}
// A phone's keyboard lies over the page and leaves its size alone; only the visual viewport knows what is left. While a sheet is open the box it stands in is
// cut to that: --kb is how much of the foot is covered, --pan how far the browser has pushed the head out of sight to show the field. Less than 100 px is no
// keyboard: the installed app on iOS 26 reports a page shorter than the glass by the status bar. A page zoomed with two fingers is left alone.
const vv = globalThis.visualViewport; let kb = 0;
function fit() {
  const el = $('modal'), r = el.getBoundingClientRect(), was = kb, up = vv && stack.length && vv.scale < 1.01 ? Math.round(r.bottom + was - vv.offsetTop - vv.height) : 0; kb = up > 100 ? up : 0;
  el.classList.toggle('kb', kb > 0); el.style.setProperty('--kb', kb + 'px'); el.style.setProperty('--pan', (kb ? Math.max(0, Math.round(vv.offsetTop - r.top)) : 0) + 'px');
  if (kb && !was && el.contains(document.activeElement)) document.activeElement.scrollIntoView?.({ block: 'nearest' });
}
for (const t of ['resize', 'scroll']) vv?.addEventListener(t, fit);
export function confirmBox(title, text, label, fn, c = 'pri') { modal({ title, size: 'slim', body: () => (typeof text === 'string' ? h('p', text) : text()), foot: (close) => [btn('Cancel', close), btn(label, () => { close(); fn(); }, { c })] }); }
// toast(msg, ok, {go, more, from, ms}): says one thing and gets out of the way. On a phone it holds three lines for six seconds at most; a tap
// shows the rest and holds it, another closes it. With `go` the tap follows it instead.
export function toast(msg, ok = true, o = {}) {
  const box = $('toasts'), small = touch() || phone(), text = h('div.tm', msg); let tm; const end = () => { clearTimeout(tm); t.remove(); };
  const t = h(o.go ? 'button.toast' : 'div.toast', { class: ok ? '' : 'down', type: o.go && 'button', onclick: () => { if (o.go) { end(); o.go(); } else if (!t.classList.contains('full') && text.scrollHeight > text.clientHeight + 2) { clearTimeout(tm); t.classList.add('full'); } else end(); } }, o.from && h('b', o.from), text, o.more && h('div.tmore', o.more));
  box.append(t); while (box.children.length > (small ? 2 : 4)) box.firstChild.remove(); tm = setTimeout(end, Math.min(small ? 6000 : 12000, o.ms || 2600 + String(msg).length * 45)); return t;
}
export function showTip(node, x, y, lift = touch()) { const t = $('tip'); t.replaceChildren(node); t.style.display = 'block'; const w = t.offsetWidth, hh = t.offsetHeight; if (lift) { t.style.left = Math.max(6, Math.min(innerWidth - w - 6, x - w / 2)) + 'px'; t.style.top = Math.max(6, y - hh - 34) + 'px'; return; } // above the thumb
  t.style.left = Math.max(6, Math.min(innerWidth - w - 6, x + 14)) + 'px'; t.style.top = (y + hh + 22 > innerHeight ? y - hh - 12 : y + 16) + 'px'; }
export const hideTip = () => { $('tip').style.display = 'none'; };
