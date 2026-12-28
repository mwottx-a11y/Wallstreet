// "Explain this": the question mark beside the name of a page or a sheet, and the sheet it opens. The shell puts it there (app.js, kit.js); what is said is in js/learn.
// Nothing is worked out until it is pressed.
import { h, G, modal, ic, btn, term, note, phone } from './kit.js';
import { noteOn, TICKETS, LESSON } from '../learn/index.js';
import { css, paras } from '../learn/parts.js';

const safe = (f, or = null) => { try { return f(); } catch (e) { console.error(e); return or; } }, say = (f, ...a) => (typeof f === 'function' ? f(...a) : f);
const lessons = (ids) => { const L = (ids || []).map((i) => LESSON[i]).filter(Boolean); return L.length > 0 && h('div', h('h4', { style: { margin: '2px 0 8px' } }, L.length > 1 ? 'Two minutes each' : 'Two minutes'), h('div.ln-go', L.slice(0, 2).map((l) => btn(l.title, () => G.learn(l.id), { ic: 'book' })))); };
// title, what it is for, figures [{k, v, say, term}], where to look first, lessons
export function explainSheet({ title, what, figures, first, ids }) {
  modal({ title, body: () => h('div.ln', css(), paras(what), figures.length > 0 && h('div.ln-list', figures.map((f) => h('div.ln-fig', { key: f.k }, h('b', f.term ? term(f.term, f.k) : f.k), h('b.v', f.v), h('p', f.say)))), first && note(h('span', h('b', 'Look first at: '), first)), lessons(ids), h('p.ln-sm', 'This is a game. It explains how things work, and gives no advice on real investments.')), foot: (close) => [btn('Close', close, { c: 'pri' })] });
}

// ---------- a page ----------
export function explainPage(id, p = null, x = null) {
  const S = G.S, e = noteOn(S, id, p, x); if (!e) return; const what = safe(() => say(e.for, S, p, x)), figures = (safe(() => say(e.figures, S, p, x)) || []).filter(Boolean);
  explainSheet({ title: safe(() => say(e.title, S, p, x)) || 'This page', what, figures, first: safe(() => say(e.first, S, p, x)), ids: say(e.lessons) });
}
const SIZE = { flex: 'none', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '7px', minWidth: '44px', minHeight: '44px', border: 0, background: 'none', color: 'inherit', cursor: 'pointer', borderRadius: '8px', opacity: .82 };
const mark = () => ic('ask', 23);
// Beside the page's name. Where a phone's page has no name of its own, or the name stands in a dark panel with a portrait, in that panel's empty top corner; over a row of tabs, at its
// right end. n: the page as built, before it is shown. The name keeps the width of its longest word, and the mark goes under it if there is no room beside it.
export function placeAsk(n, id, p, x) {
  if (!noteOn(G.S, id, p, x)) return; const wide = !phone(), b = h('button.ln-ask', { type: 'button', 'aria-label': 'Explain this page', title: 'Explain this page', onclick: () => explainPage(id, p, x), style: SIZE }, mark(), wide && h('span', { style: { fontWeight: 580 } }, 'Explain this page')), found = NOTNAME.has(id) ? null : n.querySelector('h1'), board = !wide && (found ? found.closest('.board') : n.querySelector('.board'));
  if (board) { board.style.position = 'relative'; Object.assign(b.style, { position: 'absolute', top: '6px', right: '6px' }); board.append(b); return; }
  if (found) { const at = found.parentNode, box = h('div', { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0 10px', flex: '1 1 0' } }), kids = [...at.childNodes]; at.replaceChildren(...kids.map((k) => (k === found ? box : k))); box.append(found, b); b.style.margin = '-8px 0'; found.style.flex = '1 1 0'; found.style.minWidth = 'min-content'; return; }
  const over = !!n.querySelector('.tabs'); n.replaceChildren(h('div', { key: 'ask', style: { display: 'flex', justifyContent: 'flex-end', ...(over ? { height: 0, position: 'relative', zIndex: 1 } : { marginTop: '-10px' }) } }, b), ...n.childNodes);
}
const NOTNAME = new Set(['news']); // its largest type is a headline

// ---------- a ticket ----------
// The lines are read off the sheet that is open, label and figure as they stand there, and the explanation says what each one means.
export const idOf = (ex) => (typeof ex.id === 'function' ? safe(ex.id) : ex.id);
export function linesOf(sheet) { const out = [], put = (k, v) => { k = k?.textContent.trim(); v = v?.textContent.trim(); if (k && v && !out.some((l) => l.k === k)) out.push({ k, v }); }; for (const r of sheet.querySelectorAll('.fx div,.dr-four div')) put(r.querySelector('small'), r.querySelector('b')); for (const r of sheet.querySelectorAll('.dr-chain div')) put(r.querySelector('span'), r.querySelector('b')); for (const r of sheet.querySelectorAll('.kv tr')) { const [a, b] = r.querySelectorAll('td'); put(a, b); } return out; } // .dr-…: the deal room's boxes and its chain of odds. The boxes are what a ticket puts first
export function explainTicket(ex, sheet = document.querySelector('#modal .dlg')) {
  const S = G.S, e = TICKETS[idOf(ex)]; if (!e || !sheet) return; const x = safe(() => ex.at?.()) || {}, figures = linesOf(sheet).map((l) => { const m = e.lines.find(([re]) => re.test(l.k)); return m && { ...l, term: m[2], say: safe(() => say(m[1], l.v, x, S)) }; }).filter((f) => f?.say);
  explainSheet({ title: e.title, what: safe(() => say(e.for, S, x)), figures, first: safe(() => say(e.first, S, x)), ids: e.lessons });
}
export const askSheet = (ex) => TICKETS[idOf(ex)] && h('button.ln-ask', { type: 'button', 'aria-label': 'Explain this', title: 'Explain this', 'data-ask': 'sheet', onclick: () => explainTicket(ex), style: SIZE }, ic('ask', 21)); // not of the class x: that is the button that shuts a sheet, and the first of them is taken for it
