// Learn: the lessons, two minutes each. The page is the list; a lesson is one sheet with a few short screens. What they say is in js/learn, by the shape in docs/LEARN.md.
import { h, G, local, panel, btn, seg, note, field, ic, modal, closeModal, drawModal, chip, phone } from '../kit.js';
import { learned, jot } from '../store.js';
import { GROUPS, LESSONS, LESSON, after } from '../../learn/index.js';
import { css, paras } from '../../learn/parts.js';
import { codexLookup } from '../../data/codex.js';
import * as coach from '../coach.js';

export const GAME = 'This is a game. It teaches how things work, and gives no advice on real investments.';
const call = (f, ...a) => (typeof f === 'function' ? f(...a) : f);
// The example is looked for once, when the sheet opens. If the world has none, or a strange one, the round numbers stand in, and every screen that uses them says so.
export function exampleOf(l, S = G.S) { let x = null; try { x = l.example?.(S) || null; } catch (e) { console.error(e); } return x ? { ...x, made: false } : { ...call(l.made, S), made: true }; }
export const lastOf = (l) => l.screens.length; // the closing screen comes after the written ones

export function openLesson(id, at = null) {
  const l = LESSON[id], S = G.S; if (!l || !S) return; let x = exampleOf(l, S); const mem = local('ln', { at: {} }), end = lastOf(l), st = { at: Math.min(at ?? (mem.at[id] < end ? mem.at[id] : 0) ?? 0, end), v: {}, said: {} };
  const go = (n) => { st.at = Math.max(0, Math.min(end, n)); mem.at[id] = st.at; if (st.at === end) jot((z) => { z.read[id] = 1; }); drawModal(); document.querySelector('#modal .body')?.scrollTo?.(0, 0); document.getElementById('modal')?.scrollTo?.(0, 0); }; if (st.at === end) jot((z) => { z.read[id] = 1; });
  const draw = (x) => screen(l, l.screens[st.at], x, st);
  modal({ title: l.title, size: 'tall', body: () => h('div.ln', css(), h('div.ln-dots', { role: 'img', 'aria-label': `Screen ${st.at + 1} of ${end + 1}` }, Array.from({ length: end + 1 }, (_, i) => h('i', { class: i <= st.at && 'on' }))), h('div.ln', { key: 's' + st.at }, st.at === end ? closing(l) : tryBoth(() => draw(x), () => { x = { ...call(l.made, S), made: true }; return draw(x); }))),
    foot: (close) => { if (st.at < end) return [st.at ? btn('Back', () => go(st.at - 1)) : btn('Close', close), btn('Next', () => go(st.at + 1), { c: 'pri' })]; return [btn('Close', close), l.coach && !S.over ? btn('Do it for real', () => coach.start(id), { c: 'pri' }) : btn('All lessons', () => { closeModal(true); G.go('learn'); }, { c: 'pri' })]; } });
}
const tryBoth = (f, g) => { try { return f(); } catch (e) { console.error(e); return g(); } };
function screen(l, s, x, st) {
  const i = st.at, m = s.move, p = s.pick, v = m ? (st.v[i] ??= +call(m.start, x)) : p ? (st.v[i] ??= call(p.start, x) ?? call(p.options, x)[0][0]) : undefined, set = (z) => { st.v[i] = z; drawModal(); }, said = st.said[i], q = s.ask && call(s.ask, x), a = said != null && q[said];
  return [x.made && s.kind !== 'idea' && s.kind !== 'more' ? h('div', chip('An example, in round numbers')) : x.mine && s.kind === 'real' ? h('div', chip('You hold this', 'up')) : null,
    h('h3', call(s.h, x)), // what is moved comes first and its consequences under it, so that it is in sight on a short screen and stays where the thumb is
    m && h('div.ln-move', slide(call(m.label, x), v, call(m.range, x), set, m.fmt)), p && h('div.ln-move', h('div.sm.mut', { style: { marginBottom: '6px' } }, call(p.label, x)), seg(call(p.options, x), v, set, { label: call(p.label, x) })),
    h('div.ln-t', { style: { display: 'grid', gap: '10px' } }, paras(call(s.text, x, v))), s.pic && h('div', { key: 'pic' }, s.pic(x, v)),
    q && h('div.ln-q', { role: 'group', 'aria-label': 'Answers' }, q.map((o, k) => h('button', { type: 'button', 'aria-pressed': String(said === k), class: [said === k && 'on', said != null && (o.ok ? 'yes' : 'no')].filter(Boolean).join(' '), onclick: () => { st.said[i] = k; drawModal(); document.querySelector('#modal .ln-why')?.scrollIntoView?.({ block: 'nearest' }); } }, h('i', said != null && o.ok && ic('check', 12)), h('span', o.t)))),
    a && h('div.ln-why', { class: a.ok && 'up', role: 'status' }, h('b', a.ok ? 'Yes. ' : 'Not this one. '), a.why), s.after && h('p.ln-sm', call(s.after, x, v))];
}
const slide = (label, v, [min, max, step], set, fmt = String) => field(label, h('input', { type: 'range', id: 'ln-v', min, max, step, value: v, oninput: (e) => set(+e.target.value) }), fmt(v));
function closing(l) {
  const S = G.S, z = after(l.id), C = l.codex.map((c) => codexLookup(c)).filter(Boolean); return [h('h3', 'To keep'), h('div.ln-t', paras(l.keep)), l.coach && (S.over ? h('p.ln-sm', 'This career has ended, so there is nothing to try it on. A new one will do.') : h('p.ln-sm', 'Next, try it in your own game. A card at the top of the page takes you through it one step at a time. It presses nothing for you, you can leave at any step, and you need not buy anything.')),
    C.length > 0 && h('div', h('h4', { style: { marginBottom: '7px' } }, 'In the codex'), h('div.row.gap6', C.map((c) => h('button.chip', { type: 'button', style: { border: 0, cursor: 'pointer', minHeight: '44px' }, onclick: () => G.showTerm(c.id) }, c.term)))),
    z && h('div.ln-go', h('h4', 'The next one'), lessonBtn(z, () => { closeModal(true); openLesson(z.id, 0); })), h('p.ln-sm', GAME)];
}

export const lessonBtn = (l, fn = () => openLesson(l.id)) => h('button.btn', { type: 'button', onclick: fn, style: { whiteSpace: 'normal', textAlign: 'left', justifyContent: 'flex-start', lineHeight: 1.25, minHeight: '44px' } }, ic('book', 16), l.title); // a title may need two lines

const state = (l, L) => (L.did[l.id] ? 'Done for real' : L.read[l.id] ? 'Read' : local('ln', { at: {} }).at[l.id] > 0 ? 'Begun' : '');
const row = (l, L) => { const ok = L.did[l.id] || L.read[l.id], s = state(l, L); return h('button.ln-row', { type: 'button', key: l.id, onclick: () => openLesson(l.id) }, h('span.ln-n', { class: ok && 'ok' }, ok ? ic('check', 14) : l.n), h('span', h('b', l.title), h('small', l.line)), h('span.e', s)); };
export const both = (on) => seg([['learn', 'Lessons'], ['codex', 'Codex']], on, (v) => v !== on && G.go(v), { label: 'Lessons or codex' }); // the two halves of one shelf: a phone's row of sections has room for one button
export default {
  id: 'learn', nav: 'Learn', icon: 'ask',
  render() {
    const L = learned(), n = LESSONS.filter((l) => L.read[l.id] || L.did[l.id]).length, nx = LESSONS.find((l) => !L.read[l.id] && !L.did[l.id]);
    return h('div', css(), h('div.head', h('h1', 'Learn'), h('p.sub', 'What the numbers mean, two minutes at a time, with companies from your own game.')), h('div.mb', both('learn')),
      h('section.panel.board.mb', h('div.row', h('div', { style: { flex: '1 1 200px' } }, h('div.b', { style: { fontSize: '17px' } }, n ? `${n} of ${LESSONS.length} read` : `${LESSONS.length} short lessons`), h('div.sm.mut', nx ? 'In any order. They follow on, if you would rather be led.' : 'All of them. The rest is practice.')), nx && h('button.btn', { type: 'button', onclick: () => openLesson(nx.id), style: { minHeight: '46px' } }, n ? 'Go on' : 'Begin'))),
      h('div.ln-two', GROUPS.map((g) => [g, LESSONS.filter((l) => l.group === g.id)]).filter(([, a]) => a.length).map(([g, a]) => panel(g.title, h('div.ln-list', a.map((l) => row(l, L))), { key: g.id }))), h('p.sm.mut.mt', GAME));
  },
};
// The one quiet offer, on the desk of somebody who has not been told. It goes for good when it is answered, or when the lessons are found some other way.
export function offer() { const L = learned(); if (L.told || G.S?.over || Object.keys(L.read).length || coach.running()) return null; const done = () => jot((x) => { x.told = 1; }); return h('div.w12', { key: 'learn' }, note(h('div.col', { style: { gap: '9px' } }, h('span', h('b', 'If a word here is new to you. '), `Learn, under ${phone() ? 'More' : 'Research'}, has short lessons made of your own companies, and the question mark beside a page’s name explains the page.`), h('div.row', btn('Show me', () => { done(); G.go('learn'); }, { c: 'pri' }), btn('No, thank you', () => { done(); G.rerender(); }))))); }
export const told = () => jot((x) => { x.told = 1; });
