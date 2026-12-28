// The small pictures and the styles that the lessons, the explanations and the coach share. A writer imports from here, from ../ui/kit.js and from ../ui/charts.js.
import { h, term, G } from '../ui/kit.js';
import { money } from '../engine/util.js';

// Text is a string, or a list of paragraphs. A paragraph is a string, a node, or a list of pieces: ['A bond is a ', term('covenant', 'promise'), '.']
export const paras = (t, cls = '') => (t == null || t === false ? [] : Array.isArray(t) ? t : [t]).filter((p) => p != null && p !== false).map((p) => h('p.ln-p', { class: cls }, p));
export const wordsIn = (el) => (el.textContent.match(/[\p{L}\p{N}$€%.,’'-]*[\p{L}\p{N}][\p{L}\p{N}$€%.,’'-]*/gu) || []).length;

// A sum, one line under the other: [sign, label, value, codexId?] with sign '+', '−', '×', '=' or ''. A line that begins with '=' is ruled off
export const sums = (rows) => h('table.ln-sum', h('tbody', rows.filter(Boolean).map(([s, l, v, t]) => h('tr', { class: s === '=' && 'eq' }, h('td.s', { 'aria-hidden': s ? null : 'true' }, s), h('td', t ? term(t, l) : l), h('td.v', v)))));
// One thing divided among people: [[label, amount, text, colour token?]]. Amounts under nothing are drawn as nothing
export function split(list, label = '') {
  const L = list.filter(Boolean).map(([l, v, t, c], i) => ({ l, v: Math.max(0, v || 0), t, c: c || `var(--s${i + 1})` })), all = L.reduce((s, x) => s + x.v, 0) || 1;
  return h('div.ln-split', { role: 'img', 'aria-label': `${label ? label + ': ' : ''}${L.map((x) => `${x.l} ${x.t}`).join(', ')}` }, h('div.b', L.map((x) => h('i', { style: { width: x.v / all * 100 + '%', background: x.c } }))), h('div.k', L.map((x) => h('span', h('i', { style: { background: x.c } }), h('span', x.l, ' ', h('b', x.t))))));
}

// ---------- steps that several coached parts share ----------
export const listed = (p, S) => S.cos[p]?.status === 'public';
export const openCo = (say, help) => ({ do: say, help: (S) => { const c = G.view.id === 'company' && S.cos[G.view.p]; return c && c.status !== 'public' ? `Not ${c.name}: ${c.status === 'ch11' ? 'it is in court' : 'nobody can buy its shares on the market'}. Open another.` : help; }, go: ['stocks'], done: { page: 'company', param: listed } }); // only a listed one will do: the others have no ticket
export const small = (S) => (S.ents.P.cash > 0 ? `Set the size small: about 1% of your cash, which is ${money(S.ents.P.cash * .01)}.` : 'Set the size as small as it goes.'), little = (S) => Math.max(S.ents.P.cash * .02, .05); // little: the most that still counts as small
export const SMALL = { do: small, help: 'The slider will do, or type it under $m.', in: 'stock', done: { sheet: 'stock', when: (S, { at }) => at?.q > 0 && at.cost <= little(S) } };

const CSS = `
.ln{display:flex;flex-direction:column;gap:13px}.ln-p{margin:0;font:400 17px/1.45 var(--serif);max-width:62ch}.ln h3{font-size:21px;line-height:1.18}.ln .sm.mut,.ln-sm{font-size:13.5px;line-height:1.4;color:var(--ink2);margin:0;max-width:72ch}
.ln-dots{display:flex;gap:5px}.ln-dots i{flex:1;height:4px;border-radius:2px;background:var(--line2);opacity:.55}.ln-dots i.on{background:var(--up);opacity:1}
.ln-sum{font-size:15px}.ln-sum td{padding:7px 0;border-bottom:1px solid var(--line)}.ln-sum td.s{width:22px;color:var(--ink2);font-weight:600;position:static;background:none}.ln-sum td.v{text-align:right;font-weight:620;font-variant-numeric:tabular-nums;white-space:nowrap;padding-left:12px}.ln-sum tr.eq td{font-weight:680;border-top:1.5px solid var(--ink2);border-bottom:0}
.ln-split .b{display:flex;gap:2px;height:30px;border-radius:5px;overflow:hidden;background:var(--sunk)}.ln-split .b i{display:block;height:100%}.ln-split .k{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:8px;font-size:14.5px;color:var(--ink2);font-variant-numeric:tabular-nums}.ln-split .k>span{display:inline-flex;gap:7px;align-items:center}.ln-split .k b{color:var(--ink);font-weight:640}.ln-split .k i{width:11px;height:11px;border-radius:3px;flex:none}
.ln-move{border:1px solid var(--line2);border-radius:8px;background:var(--raise);padding:10px 13px 6px}.ln-move label.f{font-size:14.5px}.ln-move .v{font-size:17px}.ln-move input[type=range]{height:44px}.ln .chart text.lab{paint-order:stroke;stroke:var(--panel);stroke-width:4px;stroke-linejoin:round}.ln-move .seg{display:flex;margin-bottom:5px}.ln-move .seg button{flex:1 1 auto;min-height:44px}
.ln-q{display:grid;gap:8px}.ln-q button{display:grid;grid-template-columns:22px minmax(0,1fr);gap:9px;align-items:center;text-align:left;border:1px solid var(--line2);border-radius:8px;background:var(--raise);color:var(--ink);padding:10px 13px;min-height:50px;cursor:pointer;font-size:15.5px;line-height:1.3}.ln-q button>i{width:18px;height:18px;border-radius:50%;border:2px solid var(--line2);display:grid;place-items:center}.ln-q button.on{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}.ln-q button.yes>i{border-color:var(--up);background:var(--up);color:var(--panel)}.ln-q button.on.no>i{border-color:var(--ink2);background:var(--ink2)}
.ln-why{border-radius:8px;padding:11px 13px;background:var(--sunk);font-size:15.5px;line-height:1.42}.ln-why.up{background:var(--up-bg);color:var(--ink)}
.ln-list{display:grid}.ln-row{display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:2px 10px;align-items:center;width:100%;border:0;border-top:1px solid var(--line);background:none;color:var(--ink);text-align:left;padding:11px 0;min-height:58px;cursor:pointer}.ln-row:first-child{border-top:0}.ln-row b{font:600 17px/1.22 var(--serif)}.ln-row small{display:block;font-size:14px;line-height:1.35;color:var(--ink2);margin-top:2px}.ln-row .e{font-size:13.5px;color:var(--ink2);white-space:nowrap}
.ln-n{width:26px;height:26px;border-radius:50%;border:1.5px solid var(--line2);display:grid;place-items:center;font-size:13px;font-weight:620;color:var(--ink2);font-variant-numeric:tabular-nums}.ln-n.ok{background:var(--up);border-color:var(--up);color:var(--panel)}
.ln-fig{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 14px;padding:11px 0;border-top:1px solid var(--line);align-items:baseline}.ln-fig:first-child{border-top:0;padding-top:0}.ln-fig>b{font-weight:620}.ln-fig>b.v{text-align:right;font-size:17px;font-variant-numeric:tabular-nums;max-width:190px}.ln-fig>p{grid-column:1/-1;margin:0;font-size:15px;line-height:1.42;color:var(--ink2)}
.ln-go{display:grid;gap:8px}.ln-go .btn{justify-content:flex-start;white-space:normal;text-align:left;min-height:46px;line-height:1.25}
.ln-coach{border:1px solid var(--line2);border-left:4px solid var(--up);border-radius:8px;background:var(--raise);padding:6px 6px 10px 13px;margin-bottom:12px}.ln-coach .t{margin-bottom:-3px;display:flex;align-items:center;gap:8px;font-size:13px;color:var(--ink2)}.ln-coach .t .l{flex:1;line-height:1.3}.ln-coach .t button{flex:none;width:44px;height:44px;margin:-2px 0;border:0;background:none;color:var(--ink2);display:grid;place-items:center;cursor:pointer}.ln-coach p{margin:0;padding-right:8px;font-size:16px;line-height:1.32;font-weight:620}.ln-coach p.w{font-size:14.5px;font-weight:400;color:var(--ink2);line-height:1.4;margin-top:3px}.ln-coach .r{display:flex;flex-wrap:wrap;gap:7px;margin-top:9px;padding-right:7px}.ln-coach .btn{min-height:44px;padding:4px 13px;font-size:14.5px}
.ln-two{display:grid;gap:14px;grid-template-columns:repeat(2,minmax(0,1fr));align-items:start}@media(max-width:820px){.ln-two{grid-template-columns:minmax(0,1fr);gap:12px}}
`;
export const css = () => h('style', CSS);
