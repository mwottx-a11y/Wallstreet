import { h, G, btn, kpi, kpis, empty, panel } from '../kit.js';
import { Art } from '../parts.js';
import { hedcutScene } from '../art.js';
import { money, pct, num } from '../../engine/util.js';
export default {
  id: 'over', nav: 'Obituary', icon: 'scales',
  render() {
    const S = G.S, o = S.over; if (!o) return h('div.panel', empty('Not yet', 'Your obituary is on file and kept up to date.', btn('Back to the desk', () => G.go('desk'))));
    const k = o.how === 'jailed' ? 'prison' : o.how === 'broke' ? 'empty-office' : (o.stats.mult || 0) > 5 ? 'statue' : 'yacht', s = o.stats;
    return h('div', { style: { maxWidth: '820px', margin: '0 auto' } }, h('style', '.pic svg{width:100%;height:auto;display:block}'), h('div.panel', h('div.c.sm.mut', o.date), Art('end' + k, () => hedcutScene(k, { width: 640, look: S.ents.P.look || undefined }), { class: 'pic' }), h('h1.mt', { style: { fontSize: 'clamp(28px,7vw,46px)' } }, o.epitaph.h), h('p.serif.mt', { style: { fontSize: '18px', lineHeight: 1.5 } }, o.epitaph.b), h('hr'), kpis(kpi('Left behind', money(s.nw)), kpi('Multiple of the start', num(s.mult, 1) + '\u00d7'), kpi('A year', pct(s.cagr)), kpi('Index, a year', typeof s.index === 'number' ? pct(s.index) : '—'), kpi('Rank', s.rank), kpi('Companies run', s.everControlled))),
      o.timeline?.length > 0 && panel('A life in dates', h('div.col', o.timeline.slice(-24).map((t) => h('div.row.top', { style: { flexWrap: 'nowrap' } }, h('span.sm.mut', { style: { flex: '0 0 92px' } }, t.date), h('span', t.t)))), { c: 'mt' }),
      h('div.row.mt', o.canContinue && btn('Carry on in the sandbox', () => { if (G.act({ type: 'game.continue' }).ok) { G.time.overSeen = false; G.go('desk'); } }, { c: 'pri' }), btn('Start a new career', () => G.quit())));
  },
};
