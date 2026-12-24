import { h, G, local, panel, seg, table, chg, tone, btn, select, empty } from '../kit.js';
import { wire, coLink, Art } from '../parts.js';
import { hedcutScene, sceneCaption } from '../art.js';
import * as career from '../../engine/career.js';
import { groupOf } from '../../engine/ledger.js';
import { money, spct } from '../../engine/util.js';

const SCENE = (k = '') => (/^ch11|liquid/.test(k) ? 'bankruptcy' : /suit|sec_|antitrust|lawsuit/.test(k) ? 'courtroom' : /tender|merger|lbo|proxy|pill|stake/.test(k) ? 'boardroom' : 'trading-floor');
const F = { all: ['Everything', () => true], mine: ['Mine', (n, S, own) => n.cos.some((c) => own.has(c))], deals: ['Deals', (n) => /tender|merger|lbo|proxy|pill|stake|greenmail|knight|spinoff|asset_sale|ipo|private/.test(n.key)], credit: ['Credit', (n) => /ch11|lmt|uptier|dropdown|doubledip|pariplus|ae_|exchange|coop|coupon|covenant|waiver|grade|angel|debt|refi/.test(n.key)], macro: ['Economy', (n) => /rate_|infl_|recession|expansion|crash|rally|market_|vix|credit_|cmd_|geo_/.test(n.key)] };
export default {
  id: 'news', nav: 'News', icon: 'newspaper',
  render() {
    const S = G.S, st = local('news', { v: 'paper', q: null, f: 'all' }), eds = career.editions(S), q = st.q ?? eds[0]?.q;
    const top = h('div.row.mb', seg([['paper', 'The paper'], ['wire', 'The wire']], st.v, (v) => { st.v = v; G.rerender(); }), st.v === 'paper' && eds.length > 1 && h('div', { style: { flex: '1 1 150px' } }, select(eds.map((e) => [e.q, e.label]), q, (v) => { st.q = +v; G.rerender(); }, { id: 'ed', label: 'Edition' })));
    if (st.v === 'wire') { const own = new Set([...groupOf(S, 'P'), ...Object.keys(S.ents.P.port.eq), ...S.watch]), l = S.news.filter((n) => F[st.f][1](n, S, own)).slice(-70).reverse(); return h('div', h('div.head', h('h1', 'News')), top, h('div.row.acts.mb', Object.entries(F).map(([k, [t]]) => btn(t, () => { st.f = k; G.rerender(); }, { c: st.f === k ? 'pri xs' : 'xs' }))), h('div.panel', l.length ? wire(l) : empty('Nothing on that wire', 'Run the clock. Something always happens.'))); }
    const key = 'paper' + q, box = local('paperc', {}); if (box.k !== key + S.day) { box.k = key + S.day; box.p = career.paper(S, q); } const p = box.p; if (!p?.lead) return h('div', top, h('div.panel', empty('The presses are warming up', 'The first edition follows the first quarter.')));
    const story = (s, big) => h('article', { style: { marginBottom: '16px' } }, big ? h('h1', { style: { fontSize: 'clamp(26px,6vw,40px)' } }, s.h) : h('h3', s.h), s.b && h('p.serif', { style: { fontSize: big ? '18px' : '16px', marginTop: '6px' } }, s.b), s.cos?.length > 0 && h('div.row.gap6.sm', s.cos.filter((c) => S.cos[c]).map((c) => coLink(c))));
    return h('div', top, h('div.panel', { style: { padding: '16px' } }, h('div.c', h('div', { style: { font: '700 clamp(38px,11vw,72px)/1 Blackletter,Newsreader,serif' } }, p.name), h('div.serif.mut', { style: { fontStyle: 'italic', margin: '6px 0' } }, p.motto), h('div.sm.mut', { style: { borderBlock: '1px solid var(--line2)', padding: '6px 0', marginBottom: '14px' } }, [p.date, p.weather, p.price].filter(Boolean).join(' · '))),
      h('div.grid', h('div.w8', Art('sc' + SCENE(p.lead.key), () => hedcutScene(SCENE(p.lead.key), { width: 640 }), { class: 'pic', style: { marginBottom: '12px' } }), h('style', '.pic svg{width:100%;height:auto;display:block}'), story(p.lead, true), h('hr'), p.second.map((s) => story(s))),
        h('div.w4', h('h3.mb', 'Markets'), table([{ k: 'label', label: 'Market' }, { k: 'v', label: 'Level', n: true }, { k: 'chg', label: 'Quarter', n: true, cell: (r) => h('span', { class: r.up ? 'up' : 'down' }, r.chg) }], p.market, { id: 'pm', nosort: true, cards: false }), h('h3.mb.mt2', 'In brief'), p.briefs.map((s) => h('p.serif', { style: { fontSize: '15.5px' } }, h('b', s.h), s.b ? ' ' + s.b : '')), p.oped && h('div.note.mt', h('h3', p.oped.h), h('div.sm.mut', p.oped.by), h('p.serif.mt', p.oped.b)), h('h3.mb.mt2', 'League table'), table([{ k: 'rank', label: '', n: true }, { k: 'name', label: 'Name' }, { k: 'nw', label: 'Net worth', fmt: 'money' }], p.league, { id: 'pl', nosort: true, cards: false }), h('h3.mb.mt2', 'Classified'), p.classifieds.map((c) => h('p.sm', c)), h('h3.mb.mt2', 'Corrections'), p.corrections.map((c) => h('p.sm.mut', c))))));
  },
};
