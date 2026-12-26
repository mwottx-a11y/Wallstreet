// The Pink Sheet: the quarterly front page set as a broadsheet on the page's own pink ground, and the wire, which
// is the same world without an editor. Param: 'wire' for the feed, or a quarter number for a back number.
import { h, G, local, panel, btn, tabs, select, empty, ic, phone, tone } from '../kit.js';
import { Seal, coLink, bothWires, invented, realPlaces } from '../parts.js';
import { hedcutScene, sceneCaption } from '../art.js';
import * as career from '../../engine/career.js';
import { groupOf } from '../../engine/ledger.js';
import { money, spct, px, num, fmtDate } from '../../engine/util.js';
import { Plate, Portrait, memo, shortDate } from './rivals.js';

// ---------- pictures ----------
const BYKEY = { raider_bust: 'empty-office', ch11_liquidate: 'empty-office', liquidation: 'empty-office', greenmail: 'yacht', going_private: 'yacht', fraud: 'prison', control: 'boardroom', filler: 'empty-office' };
const BYSECTION = { 'Law Courts': 'courtroom', 'Credit & Restructuring': 'bankruptcy', 'Mergers & Sieges': 'boardroom', 'Commodities & Weather': 'trading-floor', 'The Economy': 'trading-floor', 'People & Severance': 'empty-office', 'Companies & Markets': 'trading-floor' };
const sceneOf = (x) => BYKEY[x.key] || (/^ch11/.test(x.key) ? 'bankruptcy' : BYSECTION[x.section] || 'boardroom');
export const Scene = (kind, opts = {}) => Plate(`scene|${kind}|${opts.seed || ''}${opts.label || ''}${opts.years || ''}`, () => hedcutScene(kind, { border: false, ...opts }).replace(/ width="[^"]*" height="[^"]*"/, ''), null, '640 / 280');

// ---------- the look of newsprint, shared with the obituary page ----------
export const PRINT = `
.pp{--rule:var(--ink);max-width:1180px;margin:0 auto;font-family:var(--serif);color:var(--ink)}
.pp .ear{display:flex;justify-content:space-between;gap:10px;font:400 13px/1.3 var(--sans);color:var(--ink2);padding-bottom:3px}.pp .mast{font:700 clamp(50px,15.2vw,132px)/.92 Blackletter,var(--serif);text-align:center;letter-spacing:-.01em;margin:2px 0 .13em;white-space:nowrap}.pp .motto{text-align:center;font-style:italic;font-size:15.5px;margin:0 0 8px}
.pp .dl{display:flex;justify-content:space-between;gap:4px 16px;flex-wrap:wrap;border-top:3px double var(--rule);border-bottom:1px solid var(--rule);padding:6px 0;font:500 13px/1.35 var(--sans)}.pp .dl span:last-child{color:var(--ink2);font-weight:400}
.pp .kick{font:600 13px/1.3 var(--sans);color:var(--down);display:flex;gap:9px;align-items:center}.pp .kick i{font-style:normal;color:var(--ink2);font-weight:400}
.pp h1{font-weight:640;font-size:clamp(33px,8.9vw,62px);line-height:1.02;letter-spacing:-.018em;margin:7px 0 11px;text-wrap:balance}.pp h2{font-weight:640;font-size:23px;line-height:1.1;margin:4px 0 6px;letter-spacing:-.008em}.pp h4{font:600 14px/1.2 var(--sans);border-top:3px solid var(--rule);border-bottom:1px solid var(--rule);padding:5px 0;margin:0 0 7px}
.pp p{font-size:17.5px;line-height:1.42;margin:0 0 .5em;max-width:none}.pp figure{margin:0 0 12px}.pp figcaption{font:italic 400 14px/1.3 var(--serif);color:var(--ink2);padding-top:5px}
.pp .lead p::first-letter{font-size:3.25em;float:left;line-height:.78;padding:.06em .07em 0 0;font-weight:640}
.pp .mk{display:grid;grid-template-columns:minmax(0,1fr) auto 78px;gap:0;font:400 14.5px/1.3 var(--sans);font-variant-numeric:tabular-nums}.pp .mk>*{padding:8px 0;border-bottom:1px solid var(--line2)}.pp .mk .n{text-align:right;padding-left:12px}.pp .mk button{border-width:0 0 1px;border-style:solid;border-color:var(--line2);background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;min-height:36px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.pp .mk .me{font-weight:660}
.pp .g{display:grid;grid-template-columns:minmax(0,1fr);gap:18px;margin-top:14px}
`;
const CSS = `
.pp .s2{border-top:1px solid var(--rule);padding:13px 0 4px}.pp .s2 p{font-size:16.5px}.cos{display:flex;gap:7px;flex-wrap:wrap;margin:4px 0 8px}.cos button{display:inline-flex;gap:7px;align-items:center;font:560 14px/1 var(--sans);border:1px solid var(--line2);border-radius:99px;background:none;color:var(--ink);padding:0 12px 0 7px;min-height:38px;cursor:pointer}.cos button.t{padding-left:12px}
.pp .br{border-top:1px solid var(--line2);padding:9px 0;margin:0;font-size:16px;line-height:1.36}.pp .br:first-of-type{border-top:0;padding-top:2px}.pp .br b{font-weight:680}.pp .br a{font:560 13.5px/1 var(--sans);color:var(--ink2)}
.pp .op{border-top:3px solid var(--rule);border-bottom:3px solid var(--rule);padding:13px 0}.pp .op h2{font-style:italic;font-weight:560;font-size:25px}.pp .op .by{font:500 13px/1.3 var(--sans);color:var(--ink2);margin-bottom:7px}
.pp .ads{display:grid;grid-template-columns:minmax(0,1fr);border:1px solid var(--rule)}.pp .ads div{padding:10px 12px;font-size:15px;line-height:1.35;border-bottom:1px solid var(--rule)}.pp .ads div:last-child{border-bottom:0}.pp .ads b{font:660 13px/1.3 var(--sans)}.pp .cor p{font-size:15px;line-height:1.38;font-style:italic}
.pp .no{display:flex;gap:8px;align-items:center;margin:0 0 10px}.pp .no .rv svg{transform:scaleX(-1)}.pp .no select{flex:1}
@media(max-width:759px){.pp .cl{display:contents}.pp .g .two{order:1;display:grid;gap:0}.pp .g .side{order:2}.pp .g .third{order:3}.pp .g .mv{order:4;gap:18px}.pp .g .op{order:5}.pp .g .wide{order:6}}
@media(min-width:760px){.pp .g{grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:22px 26px}.pp .cl{display:grid;gap:22px;align-content:start}.pp .cl:first-child{border-right:1px solid var(--line2);padding-right:26px}.pp .two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 26px;align-content:start}.pp .ads{grid-template-columns:repeat(4,minmax(0,1fr))}.pp .ads div{border-bottom:0;border-right:1px solid var(--rule)}.pp .ads div:last-child{border-right:0}.pp .wide{grid-column:1/-1}.pp .no{max-width:420px;margin-left:auto}.pp .ear{font-size:14px}.pp .mk>*{padding:5px 0}.pp .mk button{min-height:0}.pp .lead p{font-size:20px}.pp .op{columns:2;column-gap:26px}.pp .op h2{break-after:avoid}}
.pp .lead .cos{clear:both}
@media(pointer:coarse){.pp .mk button{min-height:44px}.cos button,.wr .fl button{min-height:44px}}
.wr{max-width:820px}.wr aside{display:none}.wr .mini{display:block;width:100%;text-align:left;border:0;border-top:1px solid var(--line);background:none;color:inherit;font:500 15.5px/1.28 var(--serif);padding:8px 0;min-height:44px;cursor:pointer}.wr .mini:first-child{border-top:0}.wr .mini:hover{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:2px}.wr .mini small{display:block;font:400 13px/1.3 var(--sans);color:var(--ink2)}
@media(min-width:1100px){.wr{max-width:none;display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:0 24px;align-items:start}.wr aside{display:grid;gap:14px}}
.wr .fl{display:flex;gap:7px;overflow-x:auto;scrollbar-width:none;margin:0 -12px 10px;padding:0 12px}.wr .fl::-webkit-scrollbar{display:none}.wr .fl button{flex:none;border:1px solid var(--line2);border-radius:99px;background:none;color:var(--ink2);font:inherit;font-weight:570;font-size:14.5px;padding:0 14px;min-height:38px;cursor:pointer}.wr .fl button[aria-pressed=true]{background:var(--act);color:var(--act-ink);border-color:var(--act)}
.wr .day{font-size:14px;font-weight:620;color:var(--ink2);padding:16px 0 4px}.wr .it{border-bottom:1px solid var(--line2)}.wr .hd{display:grid;grid-template-columns:14px minmax(0,1fr);gap:0 8px;width:100%;text-align:left;border:0;background:none;color:inherit;font:500 16.5px/1.28 var(--serif);padding:10px 0;min-height:44px;cursor:pointer;align-items:baseline}.wr .hd i{font-style:normal;font-size:13px;font-family:var(--sans)}.wr .i2 .hd,.wr .i3 .hd{font-weight:680}.wr .i3 .hd{font-size:20px;line-height:1.16}
.wr .bd{padding:0 0 10px 22px;font-size:15.5px;line-height:1.45}.wr .bd p{margin:0 0 9px}.wr .qt{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;align-items:center;margin-bottom:9px}.wr .qt p{margin:0}
`;

// ---------- the paper ----------
// Tell the engine, once a game, that the paper has been opened: on arrival, never on a repaint.
function noteSeen() { const S = G.S, st = local('news'), who = S.seed + S.opts.name; if (S.over || S.flags.ev?.paper || st.told === who) return; st.told = who; queueMicrotask(() => G.act({ type: 'career.seen', k: 'paper' }, { quiet: true, sound: 'tick' })); }
const edition = (q) => { const S = G.S, st = local('news'), k = `${S.seed}|${S.opts.name}|${q}|${S.day - S.day % 5}`; if (st.pk !== k) { st.pk = k; st.pv = career.paper(S, q); } return st.pv; };
const ticker = (c) => { const S = G.S, co = S.cos[c]; return co && h('button', { type: 'button', key: c, onclick: () => G.go('company', c) }, Seal(c, 22), co.status === 'dead' ? h('s', co.name) : co.name); };
const goTo = (key, cos, S = G.S) => { const c = cos[0]; return !c || !S.cos[c] ? null : /^ch11/.test(key) && S.cos[c].status === 'ch11' ? ['The case', () => G.go('court', c)] : S.cos[c].deal ? ['The deal', () => G.go('deals', S.cos[c].deal)] : null; };
const tags = (key, cos, more) => { const t = goTo(key, cos); return h('div.cos', cos.map(ticker), t && h('button.t', { type: 'button', key: 'to', onclick: t[1] }, t[0]), more); };
const story = (x, tag, cls) => h('article.' + cls, { key: x.id || x.h }, h('div.kick', x.section, h('i', shortDate(G.S, x.d)), x.you && h('i', 'Concerns you')), h(tag, x.h), cls === 'lead' && h('figure', Scene(sceneOf(x)), h('figcaption', sceneCaption(sceneOf(x)))), h('p', x.b), tags(x.key, x.cos));
function front(q) {
  const S = G.S, E = career.editions(S), P = edition(q), i = E.findIndex((x) => x.q === P.q), to = (x) => () => G.go('news', String(x.q)), me = P.league.find((x) => x.id === 'P'), top = P.league.slice(0, phone() ? 6 : 11);
  const mk = (title, rows, c) => h('section', { class: c }, h('h4', title), h('div.mk', rows)), n = (v, c) => h('span.n', { class: c }, v), mover = (r, c) => [h('button', { type: 'button', key: r.co, onclick: () => G.go('company', r.co) }, r.name), n(px(r.px)), n(spct(r.chg, 0), c)];
  return h('div.pp', h('div.no', btn(ic('chevron-right', 20), i < E.length - 1 && i >= 0 ? to(E[i + 1]) : null, { c: 'rv', off: !(i >= 0 && i < E.length - 1), aria: 'Older edition' }), select(E.map((x, k) => [x.q, `${x.label}${k ? '' : ', the latest'}`]), P.q, (v) => G.go('news', String(v)), { id: 'pp-q', label: 'Edition' }), btn(ic('chevron-right', 20), i > 0 ? to(E[i - 1]) : null, { off: i <= 0, aria: 'Newer edition' })),
    h('div.ear', h('span', `No. ${num(P.no)}`), h('span', P.price)), h('div.mast', { role: 'heading', 'aria-level': 1 }, P.name), h('p.motto', `“${P.motto}”`), h('div.dl', h('span', P.date), h('span', `${P.label} edition`), h('span', P.weather)),
    h('div.g', h('div.cl', story(P.lead, 'h1', 'lead'), P.second.length > 0 && h('div.two.st', P.second.map((x) => story(x, 'h2', 's2'))),
        h('div.two.mv', mk('Went up', P.movers.up.map((r) => mover(r, 'up'))), mk('Went down', P.movers.down.map((r) => mover(r, 'down')))),
        h('article.op', h('div.kick', 'Opinion'), h('h2', P.oped.h), h('div.by', P.oped.by), h('p', P.oped.b))),
      h('div.cl', h('section.side', h('h4', 'In brief'), P.briefs.length ? P.briefs.map((b) => h('p.br', { key: b.id }, h('b', b.h.replace(/[.!?]?$/, '.')), ' ', b.b, b.cos[0] && [' ', coLink(b.cos[0], b.cos[0])])) : h('p.br', 'Nothing brief happened.')),
        h('div.third', { style: { display: 'grid', gap: '20px', alignContent: 'start' } }, mk('Markets, and the change over the quarter', P.market.map((m) => [h('span', m.label), n(m.v), n(m.chg, m.up ? 'up' : 'down')])), mk('The league of fortunes', (top.includes(me) || !me ? top : [...top, me]).map((r) => [h('button', { type: 'button', key: r.id, class: r.id === 'P' && 'me', onclick: () => G.go(r.id === 'P' ? 'career' : 'rivals', r.id === 'P' ? null : r.id) }, `${r.rank}. ${r.name}`), n(money(r.nw), r.id === 'P' && 'me'), n(spct(r.chg), tone(r.chg))])))),
      h('section.wide', h('h4', 'Classified'), h('div.ads', P.classifieds.map((c) => { const k = c.indexOf(':'), a = c.slice(0, k); return h('div', { key: c }, h('b', a.charAt(0) + a.slice(1).toLowerCase() + '.'), c.slice(k + 1)); }))),
      h('section.wide.cor', h('h4', 'Corrections'), P.corrections.map((c) => h('p', c)))));
}

// ---------- the wire ----------
const CREDIT = /^(uptier|dropdown|doubledip|pariplus|ae_|exchange|coop|covenant|waiver|missed|refi|debt|upgrade|downgrade|fallen|credit|lmt_|d4e|ch11)/, DEALS = /^(tender|merger|proxy|stake|pill|greenmail|white|lbo|antitrust|takeover|activist|control|going|recut|asset_sale|spinoff|ipo)/, MACRO = /^(rate|recession|expansion|infl|crash|rally|market|vix|cmd|geo|industry|credit_)/, RIVAL = /^(raider|greenmail|activist)/;
const FILTERS = [['all', 'Everything'], ['mine', 'Mine'], ['big', 'Front page'], ['deals', 'Deals'], ['credit', 'Credit'], ['macro', 'Economy'], ['rivals', 'Rivals']];
function pick(S, f, q) {
  const own = new Set([...groupOf(S, 'P'), ...Object.keys(S.ents.P.port.eq), ...Object.keys(S.ents.P.port.debt).map((d) => S.debts[d]?.co), ...S.watch]), foes = Object.values(S.ents).filter((e) => e.kind === 'raider'), me = S.ents.P.name;
  const ok = { all: (n) => n.imp > 0, mine: (n) => n.cos.some((c) => own.has(c)) || n.hl.includes(me), big: (n) => n.imp >= 2, deals: (n) => DEALS.test(n.key), credit: (n) => CREDIT.test(n.key), macro: (n) => MACRO.test(n.key), rivals: (n) => RIVAL.test(n.key) || foes.some((e) => n.hl.includes(e.name) || n.hl.startsWith(e.short + ' ')) }[f], s = q.trim().toLowerCase();
  const towns = new Set(Object.keys(S.ents.P.port.muni || {}).map((k) => S.muni.bd[k]?.is)), fits = (n) => (n.is !== undefined ? { all: n.imp > 0, mine: towns.has(n.is), big: n.imp >= 2, credit: n.imp > 0 }[f] : ok(n));
  return bothWires(S, (n) => fits(n) && (!s || `${n.hl} ${n.body} ${n.cos.map((c) => `${c} ${S.cos[c]?.name}`).join(' ')}`.toLowerCase().includes(s))).reverse();
}
function wireTab() {
  const S = G.S, st = local('wire', { f: 'all', q: '', lim: 40, open: null }), key = `${S.seed}|${S.opts.name}|${S.news.at(-1)?.id}|${st.f}|${st.q}|${S.watch.length}|${S.nid}|${S.muni?.nid}`; if (st.k !== key) { st.k = key; st.v = pick(S, st.f, st.q); }
  const L = st.v, days = []; for (const n of L.slice(0, st.lim)) { const d = days.at(-1); d && d.d === n.d ? d.l.push(n) : days.push({ d: n.d, l: [n] }); }
  const item = (n) => { const on = st.open === n.id; return h('div.it', { key: n.id, class: 'i' + n.imp }, h('button.hd', { type: 'button', 'aria-expanded': String(on), onclick: () => { st.open = on ? null : n.id; G.rerender(); } }, h('i', { class: n.tone > 0 ? 'up' : n.tone < 0 ? 'down' : 'dim', 'aria-hidden': 'true' }, n.tone > 0 ? '↑' : n.tone < 0 ? '↓' : '·'), h('span', n.hl, n.is !== undefined && invented())),
    on && h('div.bd', n.who && S.ents[n.who] ? h('div.qt', Portrait(S.ents[n.who], 58), h('p', n.body)) : n.body && h('p', n.body), tags(n.key, n.cos, n.is ? h('button.t', { type: 'button', key: 'is', onclick: () => G.go('munis', n.is) }, 'Its bonds') : n.who && h('button.t', { type: 'button', key: 'dos', onclick: () => G.go('rivals', n.who) }, 'Their dossier')))); };
  const side = (f, title, none) => { const l = memo('wire' + f, () => pick(S, f, '').slice(0, 7)), to = (n) => () => { Object.assign(st, { f, q: '', open: n.id, lim: 40 }); const i = document.getElementById('wr-q'); if (i) i.value = ''; G.rerender(); }; return panel(title, l.length ? h('div', l.map((n) => h('button.mini', { type: 'button', key: n.id, onclick: to(n) }, n.hl, n.is !== undefined && invented(), h('small', shortDate(S, n.d))))) : h('p.mut', none)); };
  return h('div.wr', h('div', h('div.fl', { role: 'group', 'aria-label': 'Which stories' }, FILTERS.map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st.f === v), onclick: () => { st.f = v; st.lim = 40; st.open = null; G.rerender(); } }, l))), h('input', { type: 'search', id: 'wr-q', placeholder: 'A company, a name, a word', 'aria-label': 'Search the wire', autocomplete: 'off', value: st.q, oninput: (e) => { st.q = e.target.value; st.lim = 40; G.rerender(); } }),
    realPlaces(L.slice(0, st.lim).some((n) => n.is !== undefined)),
    days.length ? days.map((x) => h('section', { key: 'd' + x.d }, h('div.day', S.day - x.d < 1 ? 'Today' : S.day - x.d === 1 ? 'Yesterday' : fmtDate(S, x.d, true).replace(/ \d{4}$/, '')), x.l.map(item)))
      : h('div.panel.mt', { key: 'none' }, st.q ? empty('Nothing about that', 'The wire goes back about a year. Try a ticker, or fewer letters.', btn('Clear the search', () => { st.q = ''; const i = document.getElementById('wr-q'); if (i) i.value = ''; G.rerender(); })) : st.f === 'mine' ? empty('You have not made the papers', 'Buy something, or watch something, and what happens to it appears here.', btn('Browse stocks', () => G.go('stocks'))) : empty('Nothing on this wire', 'Let the clock run for a day.')),
    L.length > st.lim && h('div.c.mt', btn(`Earlier stories (${L.length - st.lim})`, () => { st.lim += 60; G.rerender(); }, { c: 'ghost' }))),
    innerWidth >= 1100 && h('aside', side('mine', 'Concerning you', 'Nothing you own, owe or watch has made the news.'), side('rivals', 'Rivals', 'They have been quiet, which is not the same as idle.')));
}

export default {
  id: 'news', nav: 'News', icon: 'newspaper',
  render(p) {
    const wire = p === 'wire', q = p != null && /^\d+$/.test(p) ? +p : undefined; if (!wire) noteSeen();
    return h('div', h('style', PRINT + CSS), tabs([['paper', 'The Pink Sheet'], ['wire', 'The wire']], wire ? 'wire' : 'paper', (v) => G.go('news', v === 'wire' ? 'wire' : null)), h('div', { key: wire ? 'w' : 'p' + (q ?? '') }, wire ? wireTab() : front(q)));
  },
};
