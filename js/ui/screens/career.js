import { h, G, local, panel, tabs, kpi, kpis, btn, chip, meter, confirmBox, empty } from '../kit.js';
import { Seal, Art } from '../parts.js';
import { certificate } from '../art.js';
import * as career from '../../engine/career.js';
import { groupOf } from '../../engine/ledger.js';
import { money, pct, fmtDate, num } from '../../engine/util.js';
export default {
  id: 'career', nav: 'Career', icon: 'trophy',
  render() {
    const S = G.S, st = local('career', { tab: 'goals' }), t = career.title(S), sc = career.score(S), gs = career.goalState(S), b = career.benchmark(S), own = groupOf(S, 'P');
    const T = {
      goals: () => h('div.col', gs.missions.map((g) => h('div.panel', { key: g.id, style: g.claimed ? { opacity: .6 } : null }, h('div.row', h('h3', { style: { flex: 1 } }, g.title), g.done ? chip(g.claimed ? 'Done' : 'Finished', 'up') : g.current && chip('Next', 'warn')), h('p.mut.mt', g.why), h('div.row', g.done && !g.claimed ? btn('Collect the reward', () => G.act({ type: 'goal.claim', id: g.id }), { c: 'pri' }) : !g.done && g.where && btn('Take me there', () => G.go(g.where.screen, g.where.params?.co || null)))))),
      score: () => h('div.grid', panel(`Score ${num(sc.total)} of 1,000, rated ${sc.grade}`, h('div.col', sc.parts.map((p) => h('div', h('div.row.sm', h('span', { style: { flex: 1 } }, p.label), h('b', `${num(p.v)} / ${num(p.max)}`)), meter(p.v / p.max), p.note && h('div.sm.mut', p.note)))), { w: 6 }), panel('Against everyone else', h('div.col', h('p.serif', { style: { fontSize: '17px' } }, b.text), kpis(kpi('You, a year', pct(b.you.cagr)), kpi('Index, a year', pct(b.index.cagr)), kpi('Rivals beaten', `${b.rivals.beat} of ${b.rivals.of}`))), { w: 6 })),
      medals: () => h('div.grid', career.achState(S).map((a) => h('div.panel.w4', { key: a.id, style: a.got ? null : { opacity: .55 } }, h('div.row', { style: { flexWrap: 'nowrap' } }, Seal(a.got ? a.id.toUpperCase().slice(0, 4) : '?', 46), h('div', h('b', a.name), h('div.sm.mut', a.desc), a.got && h('div.sm', fmtDate(S, a.d))))))),
      certs: () => (own.length ? h('div.col', own.map((c) => Art(`cert${c}${Math.round(S.cos[c].shares)}`, () => certificate({ name: S.cos[c].name, ticker: c, shares: Math.round((S.cos[c].holders.P || S.cos[c].shares) * 1e6), holder: S.ents.P.name, date: fmtDate(S, S.cos[c].ctrlDay || S.day), seed: c }, { width: 640 }), { class: 'cert' })), h('style', '.cert svg{width:100%;height:auto;max-width:640px;display:block}')) : h('div.panel', empty('No certificates yet', 'Control a company and its engraved share certificate hangs here.', btn('Find one', () => G.go('deals'))))),
    };
    return h('div', h('div.head', h('h1', t.name), h('p.sub', t.next ? `Next: ${t.next.name}. ${t.next.needs.filter((n) => !n.ok).map((n) => n.label).join('; ') || 'You qualify at the next review'}.` : 'There is nothing above this except the obituary.')), tabs([['goals', `Goals (${gs.done}/${gs.total})`], ['score', 'Score'], ['medals', 'Medals'], ['certs', 'Certificates']], st.tab, (v) => { st.tab = v; G.rerender(); }), T[st.tab](),
      h('div.row.mt2', btn('Retire and file the obituary', () => confirmBox('Retire?', `You would leave with ${money(b.you.mult * career.startCash(S))}, give or take a lawsuit. You may carry on in the sandbox afterwards.`, 'Retire', () => { if (G.act({ type: 'game.retire' }).ok) G.go('over'); }, 'sell'))));
  },
};
