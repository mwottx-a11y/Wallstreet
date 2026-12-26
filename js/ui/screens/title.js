import { h, G, local, btn, field, select, confirmBox, toast, ic } from '../kit.js';
import { masthead } from '../art.js';
import { Art } from '../parts.js';
import { SCENARIOS, DIFFICULTY } from '../../engine/index.js';
import { money } from '../../engine/util.js';
import * as store from '../store.js';

const NAMES = ['Alex Marchetti', 'Jordan Vandermeer', 'Sam Okonjo-Reyes', 'Robin Castellane', 'Morgan Thistlewood'];
export default {
  id: 'title',
  render() {
    const st = local('title', () => ({ name: NAMES[new Date().getDate() % NAMES.length], firm: '', scenario: 'modern', difficulty: 'partner', years: 15, seed: '', more: false })), last = G.saves?.[0], re = () => G.rerender();
    const go = () => G.newGame({ name: st.name.trim() || 'The Player', firm: st.firm.trim(), scenario: st.scenario, difficulty: st.difficulty, years: st.years, seed: st.seed.trim() || String(Math.floor(Math.random() * 1e9)) });
    // Read the store when the button is pressed, never a list from earlier: the game about to lose the autosave has to be named.
    const begin = async () => { if (st.busy) return; st.busy = true; try { G.saves = await store.list(); } finally { st.busy = false; } const a = store.auto(G.saves), out = store.displaced(G.saves); a ? confirmBox('Start a new career?', `${store.label(a)} is the game being autosaved. The new career takes over the autosave, and this one moves to Earlier games under Saved games, where you can still load it.${out ? ` That shelf is full, so ${store.label(out)} comes off it for good.` : ''}${a.mem ? ' This browser is not keeping saves, so all of that lasts only until the page closes.' : ''}`, 'Start', go) : go(); };
    const card = (k, id, x, sub) => h('button.pick', { type: 'button', 'aria-pressed': String(st[k] === id), onclick: () => { st[k] = id; re(); } }, h('b', x.name), sub && h('span.pickn', sub), h('span', x.blurb));
    return h('div', { class: 'title' },
      h('style', `.title .hero{position:relative;height:min(52vh,470px);min-height:min(270px,52vh);background:#f3c1ac;overflow:hidden}.title .hero svg{display:block;width:100%;height:100%}
        .title .plate{background:var(--board);color:var(--board-ink);padding:22px max(5vw,16px) 24px}.title .plate>div{max-width:1180px;margin:0 auto;display:flex;gap:18px 32px;align-items:center;flex-wrap:wrap}.title h1{font-size:clamp(40px,6.4vw,68px);letter-spacing:-.025em;line-height:.95}.title .plate p{font:400 17px/1.45 var(--serif);max-width:52ch;margin:0;flex:1 1 320px}
        .title .form{max-width:1180px;margin:0 auto;padding:26px 16px 70px}.title .form h2{margin:22px 0 10px}.title .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px}
        .title .enter{flex:0 1 auto}.title .cont{height:auto;padding-block:9px;white-space:normal;text-align:left;justify-content:flex-start}.title .cont>span:last-child{display:grid;line-height:1.25}.title .cont small{font-weight:450;font-size:14px;opacity:.85}.title .plate .warned{flex:1 0 100%;font:400 15px/1.45 var(--sans);max-width:none}
        .pick{display:grid;grid-template-columns:1fr auto;gap:4px 8px;align-content:start;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:12px 14px;cursor:pointer;color:var(--ink)}.pick:hover{border-color:var(--line2)}.pick[aria-pressed=true]{background:var(--board);color:var(--board-ink);border-color:var(--board)}.pick b{font:600 18px/1.15 var(--serif)}.pick>span{grid-column:1/-1;font-size:14px;opacity:.86}.pick .pickn{grid-column:2;font-weight:600;font-size:15px;opacity:1}`),
      Art('mast', () => masthead(), { class: 'hero' }),
      h('div.plate', h('div', h('h1', 'Covenant Lite'), h('p', 'Buy the stock. Buy the debt. Read the document. A game of hostile bids, broken loans and other people’s money.'), h('div.row.enter', last && h('button.btn.lg.cont', { type: 'button', onclick: async () => { const S = await store.load(last.slot); if (S) return G.offer(S); toast('That save has gone missing.', false); G.saves = await store.list(); re(); } }, ic(last.over ? 'scales' : 'play', 18), h('span', h('b', last.over ? 'Read the obituary' : 'Continue'), h('small', store.label(last)))), btn('Saved games', G.menu, { c: 'lg', ic: 'folder' })), store.status.blocked && h('p.warned', 'This browser is not keeping saves; a private window will do that. Save to a file before you close the page.'))),
      h('div.form',
        h('h2', 'Pick your moment'), h('div.cards', Object.entries(SCENARIOS).map(([k, s]) => card('scenario', k, s, s.start.slice(0, 4)))),
        h('h2', 'Pick your grandfather'), h('div.cards', Object.entries(DIFFICULTY).map(([k, d]) => card('difficulty', k, d, money(d.cash)))),
        h('h2', 'Sign the partnership agreement'),
        h('div.grid', h('div.w4', field('Your name', h('input', { type: 'text', id: 'nm', maxlength: 40, value: st.name, oninput: (e) => { st.name = e.target.value; } }))), h('div.w4', field('Firm', h('input', { type: 'text', id: 'fm', maxlength: 40, placeholder: (st.name.trim().split(' ').pop() || 'Your') + ' Partners', value: st.firm, oninput: (e) => { st.firm = e.target.value; } }))), h('div.w4', field('Length of career', select([[5, '5 years'], [10, '10 years'], [15, '15 years'], [25, '25 years'], [0, 'Until they carry you out']], st.years, (v) => { st.years = +v; }, { id: 'yr' }))), h('div.w4', field('World seed (optional)', h('input', { type: 'text', id: 'sd', maxlength: 24, placeholder: 'Any word gives a repeatable world', value: st.seed, oninput: (e) => { st.seed = e.target.value; } })))),
        h('div.row.mt2', btn('Ring the opening bell', begin, { c: 'pri lg', ic: 'bell' }), h('span.mut.sm', 'All companies, people and funds are invented. States and cities are real, and their troubles here are not. The law and the arithmetic are.'))));
  },
};
