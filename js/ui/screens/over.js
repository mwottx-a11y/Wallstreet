// The ending. The Pink Sheet clears its obituary page: how it ended, what was left, who came first, and whether
// anyone would like to carry on regardless.
import { bondName } from '../../engine/muni.js';
import { muniBasis } from '../../engine/ledger.js';
import { h, G, btn, empty, kv, chg, tone } from '../kit.js';
import { sceneCaption } from '../art.js';
import { Portrait, myFace, ordinal, plural, memo } from './rivals.js';
import { Scene, PRINT } from './news.js';
import { growthChart, against, scoreParts, timeline, medalButton, CSS as CAREER } from './career.js';
import * as career from '../../engine/career.js';
import * as ai from '../../engine/ai.js';
import { pastDeals } from '../../engine/deals.js';
import { DIFFICULTY, SCENARIOS } from '../../engine/index.js';
import { money, pct, spct, num, fmtDate, fmtQtr } from '../../engine/util.js';

const SCENE = (o) => ({ jailed: 'prison', broke: 'empty-office' }[o.how] || { legend: 'statue', titan: 'statue', rich: 'yacht' }[o.epitaph.tier] || 'boardroom');
// The statue is of the player, and the yacht carries the family name if it fits on the hull.
const cast = (S, o, k) => (k === 'statue' ? { ...myFace(), label: S.ents.P.name.toUpperCase(), years: `${fmtDate(S, S.flags.t0 || 0).slice(-4)} to ${o.date.slice(-4)}` } : k === 'yacht' && S.ents.P.name.split(' ').pop().length < 10 ? { label: S.ents.P.name.split(' ').pop().toUpperCase() } : {});
const HOW = { retired: 'Retired by choice', term: 'Served the full term', broke: 'Ended insolvent', jailed: 'Ended by the authorities' };
const CSS = `
.ob{max-width:1040px}.ob .mast{font-size:clamp(38px,11vw,76px)}.ob .hl{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:0 16px;align-items:start}.ob .hl .plate{margin-top:6px}.ob .big p{font-size:19px;line-height:1.45}.ob .big p::first-letter{font-size:3.25em;float:left;line-height:.78;padding:.06em .07em 0 0;font-weight:640}
.ob .fg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));border-top:3px solid var(--rule);border-bottom:1px solid var(--rule);font-family:var(--sans)}.ob .fg div{padding:10px 0 9px;border-top:1px solid var(--line2)}.ob .fg div:nth-child(-n+2){border-top:0}.ob .fg div:nth-child(even){padding-left:14px;border-left:1px solid var(--line2)}.ob .fg small{display:block;font-size:13px;color:var(--ink2)}.ob .fg b{font-size:25px;font-weight:640;letter-spacing:-.01em;line-height:1.15;font-variant-numeric:tabular-nums}.ob .fg i{display:block;font-style:normal;font-size:13px;color:var(--ink2)}
.ob .do{display:flex;gap:10px;margin:14px 0 4px;font-family:var(--sans)}.ob .do .btn{flex:1}.ob .sans{font-family:var(--sans);font-size:15px}.ob .cr-t>div::before{border-color:var(--bg)}.ob .cr-t h4{border:0;padding:0;margin:6px 0 -3px}
.ob .lg2{display:grid;grid-template-columns:30px minmax(0,1fr) auto 70px;font:400 14.5px/1.3 var(--sans);font-variant-numeric:tabular-nums}.ob .lg2>*{padding:7px 0;border-bottom:1px solid var(--line2)}.ob .lg2 .n{text-align:right;padding-left:10px}.ob .lg2 .me{font-weight:700;color:var(--down)}.ob .rt{display:flex;gap:14px;align-items:center;margin-bottom:6px}.ob .rt b{font:640 60px/.85 var(--serif);letter-spacing:-.02em}
@media(min-width:760px){.ob .g{grid-template-columns:repeat(2,minmax(0,1fr));gap:26px 32px}.ob .wide{grid-column:1/-1}.ob .fg{grid-template-columns:repeat(4,minmax(0,1fr))}.ob .fg div{border-top:0;border-left:1px solid var(--line2);padding-left:14px}.ob .fg div:nth-child(4n+1){border-left:0;padding-left:0}.ob .fg div:nth-child(n+5){border-top:1px solid var(--line2)}.ob .do{max-width:520px}.ob h1{font-size:54px}}
`;
function bestWorst(S, o) { // quarters from the record, holdings from the books as they stood at the end
  const P = S.ents.P.port, H = [...Object.keys(P.eq).map((k) => ({ n: S.cos[k]?.name || k, g: P.eq[k].q * (S.cos[k]?.px || 0) - P.eq[k].cost })), ...Object.keys(P.muni || {}).filter((k) => S.muni?.bd[k]).map((k) => { const b = S.muni.bd[k]; return { n: bondName(S, b), g: P.muni[k].q * b.px - muniBasis(S, b, P.muni[k]) }; }), ...Object.keys(P.debt).filter((k) => S.debts[k]).map((k) => ({ n: `${S.cos[S.debts[k].co].name} ${S.debts[k].name}`, g: P.debt[k].q * S.debts[k].px - P.debt[k].cost }))].sort((a, b) => b.g - a.g), won = pastDeals(S).filter((d) => d.root === 'P' && d.out === 'done' && d.eqv).sort((a, b) => b.eqv - a.eqv)[0], s = o.stats, q = (x) => h('span', chg(x.g), h('span.mut', ` in ${fmtQtr(S, x.d - 1)}`)), hold = (x) => h('span', x.n, ' ', h('span', { class: tone(x.g) }, money(x.g)));
  return [s.best && ['Best quarter', q(s.best)], s.worst && ['Worst quarter', q(s.worst)], H[0]?.g > 0 && ['Best holding at the end', hold(H[0])], H.at(-1)?.g < 0 && ['Worst holding at the end', hold(H.at(-1))], won && ['Largest prize', `${won.tgtName}, ${money(won.eqv)}`]].filter(Boolean);
}
export default {
  id: 'over', nav: 'Obituary', icon: 'scales',
  render() {
    const S = G.S, o = S.over; if (!o) { const past = S.flags.past?.at(-1); return h('div', { style: { maxWidth: '700px' } }, h('div.panel', empty(past ? 'Withdrawn, for the present' : 'You are not dead yet', past ? `The last one rated the career ${past.grade}. The next will be longer.` : 'The Pink Sheet keeps your obituary set in type and revises it on Fridays. Retire, and it runs.', h('div.row', { style: { justifyContent: 'center' } }, btn('Back to the desk', () => G.go('desk')), btn('Retirement', () => G.go('career', 'record')))))); }
    const s = o.stats, k = SCENE(o), P = S.ents.P, b = o.scores.bench, lost = o.how === 'broke' || o.how === 'jailed', L = memo('overL', () => ai.leaderboard(S)), A = career.achState(S).filter((a) => a.got), T = o.timeline.filter((x) => !/^(The prime broker)/.test(x.t)), f = (l, v, sub, c) => h('div', h('small', l), h('b', { class: c }, v), sub && h('i', sub)), bw = bestWorst(S, o), sec = (t, ...x) => h('section', h('h4', t), ...x);
    const on = () => { if (G.act({ type: 'game.continue' }).ok) { G.time.overSeen = false; G.go('desk'); } }, acts = () => h('div.do', o.canContinue && btn('Keep playing', on, { c: 'pri' }), btn('New career', () => G.quit(), { c: o.canContinue ? '' : 'pri' }));
    return h('div.pp.ob', h('style', PRINT + CAREER + CSS), h('div.mast', 'The Pink Sheet'), h('div.dl', h('span', 'Obituaries'), h('span', o.date), h('span', HOW[o.how] || '')),
      h('div', { style: { marginTop: '12px' } }, h('div.hl', h('div', h('div.kick', o.title), h('h1', o.epitaph.h)), Portrait({ ...P, id: 'P' }, 96)), h('figure', Scene(k, cast(S, o, k)), h('figcaption', sceneCaption(k)))), h('div.big', h('p', o.epitaph.b)), acts(),
      h('div.g', h('div.wide.fg', f('Left behind', money(s.nw), `from ${money(s.start)}`), f('Career rating', o.scores.grade, `${o.scores.total} points of 1,000`), o.years < .5 ? f('A year, on average', 'too early', `${spct(s.nw / s.start - 1)} in all`, tone(s.nw - s.start)) : f('A year, on average', spct(s.cagr), `the index made ${spct(s.index)}`, tone(s.cagr)), f(`Among ${L.length} fortunes`, s.rank ? ordinal(s.rank) : 'n/a', s.rank === 1 ? 'nobody was richer' : `${plural(s.rank - 1, 'fortune')} ahead`), f('At the summit', money(s.peak), `fell ${pct(s.drawdown, 0)} at the worst`), f('Companies', num(s.everControlled), `${num(s.controlled)} at the end`), f('Bids won', num(s.dealsWon), `${num(s.dealsLost)} lost`), f('Paid in tax', money(s.tax), 'receipts are on file')),
        sec('One dollar, from first day to last', growthChart(S, 230)), sec('Against the others', h('div.sans', against(S, b), h('p.serif', { style: { fontSize: '16px', marginTop: '8px' } }, b.text))),
        sec('The final league', h('div.lg2', L.map((r) => { const me = r.id === 'P'; return [h('span', { class: me && 'me' }, r.rank), h('span', { class: me && 'me' }, me ? P.name : h('a', { onclick: () => G.go('rivals', r.id), style: { color: 'inherit' } }, r.name)), h('span.n', { class: me && 'me' }, r.bust ? 'failed' : money(r.nw)), h('span.n', { class: tone(r.chg1) }, r.bust ? '' : spct(r.chg1, 0))]; }))),
        h('div', { style: { display: 'grid', gap: '18px', alignContent: 'start' } }, sec('How the rating was reached', h('div.sans', scoreParts(o.scores))), bw.length > 0 && sec('Best and worst', h('div.sans', kv(bw)))),
        sec('A life in dates', h('div.sans', { style: { marginTop: '10px' } }, timeline(S, T.slice(-40)))),
        h('div', { style: { display: 'grid', gap: '18px', alignContent: 'start' } }, A.length > 0 ? sec(`Distinctions, ${A.length}`, h('div.cr-w', { style: { fontFamily: 'var(--sans)', marginTop: '12px' } }, A.sort((x, y) => y.tier - x.tier).map(medalButton))) : sec('Distinctions', h('p', 'None. The space has been left for a photograph.')),
          sec('Particulars', h('div.sans', kv([['Years', num(o.years, 1)], ['World', SCENARIOS[S.opts.scenario]?.name], ['Began as', DIFFICULTY[S.opts.difficulty]?.name], ['Realised gains', money(s.realized)], ['Dividends received', money(s.dividends)], ['Margin calls', num(s.marginCalls)], ['Letters answered', num(s.letters)], ['Reputation', num(s.rep)], ['Missions', `${s.missions} of ${career.GOALS.length}`], ['World seed', S.seed]])))),
      ), acts());
  },
};
