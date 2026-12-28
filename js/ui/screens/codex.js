import { h, G, local, btn, empty } from '../kit.js';
import { CODEX, CODEX_CATS, codexLookup } from '../../data/codex.js';
import { lessonsOn } from '../../learn/index.js';
import { both, lessonBtn } from './learn.js';
// Told to the engine once per entry opened, never on a repaint.
function noteRead(e) { const S = G.S, st = local('codex'), k = `${S?.seed}|${S?.opts?.name}|${e?.id || ''}`; if (st.told === k) return; st.told = k; if (e && S && !S.over) queueMicrotask(() => G.act({ type: 'career.seen', k: 'codex' }, { quiet: true, sound: 'tick' })); }
export default {
  id: 'codex', nav: 'Codex', icon: 'scales',
  render(id) {
    const st = local('codex', { q: '', cat: '' }), q = st.q.trim().toLowerCase(), cur = id && codexLookup(id); noteRead(cur || null);
    const hits = CODEX.filter((c) => (!st.cat || c.cat === st.cat) && (!q || c.term.toLowerCase().includes(q) || c.aka.some((a) => a.toLowerCase().includes(q)) || c.s.toLowerCase().includes(q))).sort((a, b) => (q ? (b.term.toLowerCase().startsWith(q) - a.term.toLowerCase().startsWith(q)) : 0) || a.term.localeCompare(b.term));
    const first = cur && innerWidth <= 820; // on a phone the entry that was asked for comes before the index
    const list = h('div.w5.col', { key: 'list' }, h('input', { type: 'search', id: 'cq', placeholder: `Search ${CODEX.length} entries`, 'aria-label': 'Search the codex', value: st.q, oninput: (e) => { st.q = e.target.value; G.rerender(); } }), h('div.row.gap4', [['', 'All'], ...CODEX_CATS.map((c) => [c, c])].map(([v, l]) => h('button.chip', { type: 'button', class: st.cat === v ? 'up' : '', style: { border: 0, cursor: 'pointer', padding: '5px 11px' }, onclick: () => { st.cat = v; G.rerender(); } }, l))),
        h('div.panel.flush', { style: { maxHeight: '64vh', overflow: 'auto' } }, h('table', h('tbody', hits.slice(0, 400).map((c) => h('tr.l', { class: cur?.id === c.id ? 'sel' : '', onclick: () => G.go('codex', c.id) }, h('td', h('b', c.term), h('div', h('small', c.s))))))), !hits.length && empty('Not in the book', 'Try the plainer word.'))),
      entry = h('div.w7', { key: 'entry' }, h('article.panel', { style: { position: 'sticky', top: 0 } }, cur ? h('div', h('div.sm.mut', cur.cat), h('h1', { style: { margin: '2px 0 10px' } }, cur.term), h('p.serif', { style: { fontSize: '18px', fontWeight: 600, lineHeight: 1.35 } }, cur.s), h('p.serif', { style: { fontSize: '17px', lineHeight: 1.5 } }, cur.l), lessonsOn(cur.id).length > 0 && h('div.row.gap6.mb', h('span.sm.mut', 'Lesson'), lessonsOn(cur.id).slice(0, 2).map((l) => lessonBtn(l))), cur.aka.length > 0 && h('p.sm.mut', 'Also: ' + cur.aka.join(', ')), cur.see.length > 0 && h('div.row.gap6.mt', h('span.sm.mut', 'See also'), cur.see.map((s) => { const k = codexLookup(s); return k && btn(k.term, () => G.go('codex', s), { c: 'xs' }); }))) : empty('Pick an entry', 'Underlined words anywhere in the game open these entries too.')));
    return h('div', h('div.head', h('h1', 'Codex'), h('p.sub', 'What the words mean, how the law works, and how a raider uses either. General information about a game, not legal advice.')), h('div.mb', both('codex')),
      h('div.grid', first ? [entry, list] : [list, entry]));
  },
};
