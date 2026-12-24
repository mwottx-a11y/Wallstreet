import { h, G, local, btn, chip, empty, seg, FMT, ic } from '../kit.js';
import { Face, coLink } from '../parts.js';
import { ADVISORS } from '../../data/people.js';

// Who signed it: match advisers and rivals to their portraits, everyone else gets an envelope.
function sender(m) { const S = G.S, a = Object.entries(ADVISORS).find(([k, x]) => m.from === x.name || m.from?.toLowerCase() === k); if (a) return Face({ ...a[1], id: a[0] }, 58); const r = Object.values(S.ents).find((e) => e.kind === 'raider' && (e.id === m.eid || m.from === e.name || m.from === e.firm)); return r ? Face(r, 58) : h('span', { style: { width: '48px', display: 'grid', placeItems: 'center', color: 'var(--ink3)' } }, ic('envelope', 28)); }
export function letter(m) {
  const S = G.S, left = m.exp != null ? m.exp - S.day : null;
  return h('article.panel', { key: m.id, style: m.done ? { opacity: .72 } : null }, h('div.row.top', { style: { flexWrap: 'nowrap', gap: '14px' } }, sender(m), h('div', { style: { flex: 1 } },
    h('div.row.gap6', h('span.sm.mut', `${m.from} · ${FMT.date(m.d)}`), !m.done && left != null && chip(left > 0 ? `${left} trading days to answer` : 'Due today', left < 4 ? 'down' : 'warn'), m.done && chip(m.answer || 'Closed')),
    h('h3', { style: { margin: '3px 0 6px' } }, m.subj), h('p.serif', { style: { fontSize: '16px', whiteSpace: 'pre-line' } }, m.body),
    m.cos?.length > 0 && h('div.row.gap6.sm.mb', m.cos.filter((c) => S.cos[c]).map((c) => coLink(c))),
    !m.done && h('div.row', (m.acts || []).map((a, i) => btn(a.label, () => { if (a.act?.type === 'ui.go') { const [s, p] = a.act.to || []; G.act({ type: 'inbox.read', id: m.id }, { quiet: true, sound: 'tick' }); G.go(s, p); } else G.act({ type: 'inbox.answer', id: m.id, i }); }, { c: a.tone === 'good' ? 'buy' : a.tone === 'bad' ? 'sell' : i === 0 ? 'pri' : '' })), !m.read && btn(m.acts?.length ? 'Decide later' : 'Noted', () => G.act({ type: 'inbox.read', id: m.id }, { quiet: true, sound: 'tick' }), { c: 'ghost' })))));
}
export default {
  id: 'inbox', nav: 'Letters', icon: 'envelope',
  render(id) {
    const S = G.S, st = local('inbox', { f: 'open' }); const all = [...S.inbox].reverse(), open = all.filter((m) => !m.done && (!m.read || m.acts?.length)), list = id ? [...all.filter((m) => m.id === id), ...open.filter((m) => m.id !== id)] : st.f === 'open' ? open : all;
    return h('div', { style: { maxWidth: '900px' } }, h('div.head', h('h1', 'Letters'), seg([['open', `Waiting (${open.length})`], ['all', 'Everything']], st.f, (v) => { st.f = v; id ? G.go('inbox') : G.rerender(); }), open.some((m) => !m.acts?.length) && btn('Mark notices read', () => { for (const m of open) if (!m.acts?.length) m.read = true; G.rerender(); })),
      h('div.col', { style: { gap: '14px' } }, list.length ? list.slice(0, 60).map(letter) : h('div.panel', empty('No post', 'Nobody wants anything from you. This is temporary.'))));
  },
};
G.openLetter = (id) => G.go('inbox', id);
