// Pieces used by more than one screen: name cells, the wire, and the trade tickets.
import { h, G, local, btn, seg, slider, number, field, kv, chip, note, modal, closeModal, drawModal, table, FMT, tone, chg, select, term, ic, check } from './kit.js';
import { seal, portrait, icon } from './art.js';
import { spark } from './charts.js';
import { quoteEq, buyingPower, account, impact } from '../engine/market.js';
import { publicFloat, pos, groupStake, groupOf, nameOf, ent, root, controls } from '../engine/ledger.js';
import { RATINGS, rankName, yld } from '../engine/valuation.js';
import { insiderCheck, isInsider } from '../engine/legal.js';
import { money, pct, px, shs, num, cents, bps, clamp, fmtDate, sig, spct } from '../engine/util.js';

// Art strings carry fresh ids on every call; memoise so an unchanged picture is never re-parsed.
const memo = new Map(); const keep = (k, f) => { if (!memo.has(k)) { if (memo.size > 1500) memo.clear(); memo.set(k, f()); } return memo.get(k); };
export const sealHtml = (id, size = 24) => keep(`s${id}|${size}`, () => seal(id, { size, letters: id }));
export const Seal = (id, size = 24) => h('span', { html: sealHtml(id, size), style: { display: 'inline-flex', width: size + 'px', flex: 'none' } });
export const Face = (e, size = 64) => h('span', { html: keep(`f${e.id || e.name}|${size}`, () => portrait(e.look || {}, { size, seed: e.id || e.name })), style: { display: 'inline-flex', height: size + 'px', flex: 'none' } });
export const Art = (key, f, props = {}) => h('div', { ...props, html: keep('a' + key, f) });
export const co = (id) => G.S.cos[id];
export const goCo = (id) => G.go('company', id);
// Seal + name + ticker. Use as a table cell or inline.
export const coCell = (c, size = 24, sub) => h('span.nm', { style: { display: 'inline-flex', alignItems: 'center', gap: '8px' } }, Seal(c.id, size), h('span', h('span.b', c.name), ' ', h('small', sub ?? c.id)));
export const coLink = (id, label) => { const c = G.S.cos[id]; return c ? h('a', { onclick: (e) => { e.stopPropagation(); goCo(id); } }, label || c.name) : label || id; };
export const who = (id) => { const S = G.S, e = ent(S, id); if (!e) return nameOf(S, id); return S.cos[id] ? coLink(id) : e.kind === 'raider' ? h('a', { onclick: () => G.go('rivals', id) }, e.name) : id === 'P' ? 'You' : e.name; };
export const statusChip = (c) => c.status === 'ch11' ? chip('Chapter 11', 'down') : c.status === 'private' ? chip('Private') : c.dis ? chip('In default', 'down') : c.deal ? chip('In play', 'warn') : null;
export const rating = (c) => chip(RATINGS[c.rat], c.rat <= 9 ? 'up' : c.rat >= 16 ? 'down' : c.rat >= 13 ? 'warn' : '');
export const sparkCell = (v, w = 72) => h('span', { html: spark(v, w), style: { display: 'inline-block' } });
export const asPicker = (st, onpick) => { const S = G.S, own = groupOf(S, 'P'); return own.length ? field('Trade as', select([['P', 'Yourself'], ...own.map((c) => [c, S.cos[c].name])], st.as, onpick, { id: 'tk-as' })) : null; };

// ---------- the wire ----------
export function wire(items, o = {}) {
  const S = G.S; return h('div.wire', items.length ? items.map((n) => h('a', { key: n.id, class: 'i' + n.imp, onclick: () => (n.cos?.[0] && S.cos[n.cos[0]] ? goCo(n.cos[0]) : G.go('news')) }, h('time', S.day - n.d < 1 ? 'Today' : FMT.date(n.d).replace(/ \d{4}$/, '')), h('span.hl', n.tone ? h('span', { class: n.tone > 0 ? 'up' : 'down', 'aria-hidden': 'true', style: { fontSize: '10px', marginRight: '5px', verticalAlign: '2px' } }, n.tone > 0 ? '▲' : '▼') : null, n.hl), (o.bodies || n.imp > 1) && n.body && h('span.bd', n.body))) : h('p.mut', 'The wire is quiet.'));
}

// ---------- stock ticket ----------
export function stockTicket(coId, side = 1) {
  const S = G.S, st = { as: G.as(), side, how: 'shares', q: 0, mode: 'now', part: .2, limit: 0, useLimit: false }; if (st.as === coId) st.as = 'P'; const c = S.cos[coId], held = () => pos(S, st.as, coId);
  const start = side > 0 ? Math.min(c.shares * .01, buyingPower(S, st.as, c) * .25 / c.px, publicFloat(c) * .5) : Math.max(0, held()); st.q = sig(start, 3);
  const prev = () => {
    const q = st.side * st.q, Q = quoteEq(S, c, q || 1e-9), g0 = groupStake(S, 'P', c), g1 = g0 + q / c.shares, bp = buyingPower(S, st.as, c), w = []; const cost = Math.abs(q) * Q.avg;
    if (st.side > 0 && cost > bp) w.push(['down', `That needs ${money(cost)}; ${st.as === 'P' ? 'your buying power' : 'its free cash'} is ${money(bp)}.`]);
    if (g0 < .05 && g1 >= .05) w.push(['warn', h('span', 'This takes your group through 5%. A ', term('schedule-13d', 'Schedule 13D'), ' follows, and the world will know.')]);
    if (g0 < .1 && g1 >= .1) w.push(['warn', h('span', 'Above 10% you are a statutory insider: ', term('short-swing-profits', 'short-swing profits'), ' within six months go back to the company.')]);
    if (c.def.pill && g0 < c.def.pill && g1 >= c.def.pill) w.push(['down', h('span', 'This trips the ', term('poison-pill', 'poison pill'), ` at ${pct(c.def.pill, 0)}. Everyone else gets half-price shares. You do not.`)]);
    if (g0 <= .5 && g1 > .5) w.push(['up', `This gives you control of ${c.name}.`]); if (isInsider(S, 'P', coId)) w.push(['warn', 'You are an insider here. Trades ahead of news will be read by people with subpoenas.']);
    if (st.side < 0 && held() + q < -1e-9 && st.as === 'P') w.push(['warn', 'This opens or extends a short position. Losses are not capped, and neither is the lender’s patience.']);
    if (Q.impact > .06 && st.mode === 'now') w.push(['warn', `You would move the price about ${pct(Q.impact)}. Consider working the order.`]); return { q, Q, g0, g1, bp, w, cost };
  };
  const max = () => Math.max(1e-6, st.side > 0 ? Math.min(publicFloat(c) * .98, Math.max(buyingPower(S, st.as, c) / c.px * 1.02, c.shares * .001)) : st.as === 'P' ? Math.max(held(), 0) + publicFloat(c) * .1 : held());
  const setQ = (v) => { st.q = Math.max(0, v); drawModal(); };
  modal({ title: () => `${st.side > 0 ? 'Buy' : 'Sell'} ${c.name}`, body: () => { const p = prev(), work = st.mode === 'work', days = st.q / Math.max(1e-9, c.adv * st.part);
    return h('div.col', h('div.row', coCell(c, 34, `${coId} · ${px(c.px)}`), chg(c.px / c.p0 - 1), h('div.sp'), seg([[1, 'Buy'], [-1, 'Sell']], st.side, (v) => { st.side = v; if (v < 0 && held() > 0) st.q = Math.min(st.q, held()); drawModal(); }, { label: 'Side' })),
      h('div.grid', h('div.w6.col', asPicker(st, (v) => { st.as = v; drawModal(); }),
        h('div.row', seg([['shares', 'Shares'], ['pct', '% of company'], ['cash', 'Dollars']], st.how, (v) => { st.how = v; drawModal(); }, { label: 'Size by' })),
        field(st.how === 'shares' ? 'Millions of shares' : st.how === 'pct' ? 'Percent of the company' : '$ millions', number(sig(st.how === 'shares' ? st.q : st.how === 'pct' ? st.q / c.shares * 100 : st.q * p.Q.avg, 5), (v) => setQ(st.how === 'shares' ? v : st.how === 'pct' ? v / 100 * c.shares : v / p.Q.avg), { min: 0, id: 'tk-q' })),
        h('input', { type: 'range', 'aria-label': 'Size', min: 0, max: 1000, step: 1, value: Math.round(Math.sqrt(clamp(st.q / max(), 0, 1)) * 1000), oninput: (e) => setQ(sig(max() * (e.target.value / 1000) ** 2, 4)) }),
        h('div.row.gap6', st.side < 0 && held() > 0 && btn('All of it', () => setQ(held()), { c: 'xs' }), st.side > 0 && [.049, .1, .2, .505].map((f) => btn(`To ${pct(f, f === .049 || f === .505 ? 1 : 0)}`, () => setQ(Math.max(0, f - p.g0) * c.shares), { c: 'xs', off: f <= p.g0 }))),
        seg([['now', 'Trade now'], ['work', 'Work it']], st.mode, (v) => { st.mode = v; drawModal(); }, { label: 'Execution' }),
        work && slider('Share of daily volume', st.part, [.05, .5, .05], (v) => { st.part = v; drawModal(); }, (v) => pct(v, 0), { id: 'tk-part' }), h('div', check('Limit price', st.useLimit, (v) => { st.useLimit = v; st.limit ||= sig(c.px * (st.side > 0 ? 1.05 : .95), 4); drawModal(); }), st.useLimit && number(st.limit, (v) => { st.limit = v; }, { id: 'tk-lim', label: 'Limit price' }))),
      h('div.w6.col', kv([['Average price', work ? `about ${px(c.px * (1 + st.side * impact(S, c, c.adv * st.part) * .5))}` : px(p.Q.avg)], ['Price impact', work ? 'small, spread over days' : pct(p.Q.impact)], [st.side > 0 ? 'Cost' : 'Proceeds', money(p.cost)], ['Time to complete', work ? `${num(Math.ceil(days))} trading days` : 'Immediately'], [st.as === 'P' ? 'Buying power' : 'Free cash', money(p.bp)], ['Your group today', pct(p.g0, 2)], ['Your group after', h('b', pct(p.g1, 2))], ['Public float', `${shs(publicFloat(c))} (${pct(publicFloat(c) / c.shares, 0)})`]]), p.w.map(([t, x]) => note(x, t))))); },
    foot: (close) => { const p = prev(), work = st.mode === 'work'; return [btn('Cancel', close), btn(`${work ? 'Start ' + (st.side > 0 ? 'buying' : 'selling') : st.side > 0 ? 'Buy' : 'Sell'} ${shs(st.q)} shares`, () => { const r = work ? G.act({ type: 'eq.order', as: st.as, co: coId, side: st.side, q: st.q, part: st.part, limit: st.useLimit ? st.limit : null, days: 130 }) : G.act({ type: 'eq.trade', as: st.as, co: coId, q: p.q, limit: st.useLimit ? st.limit : null }); if (r.ok) close(); }, { c: st.side > 0 ? 'buy' : 'sell', off: !(st.q > 0) })]; } });
}
// ---------- bond / loan / treasury ticket ----------
export function debtTicket(id, side = 1) {
  const S = G.S, gov = !!S.govs[id], D = S.debts[id] || S.govs[id], st = { as: G.as(), side, face: 0 }; const have = () => (gov ? ent(S, st.as).port.gov[id]?.q : ent(S, st.as).port.debt[id]?.q) || 0; const c = gov ? null : S.cos[D.co];
  st.face = side < 0 ? have() : sig(Math.min(buyingPower(S, st.as, D) * .2 / Math.max(D.px, .01), gov ? 1e6 : D.face * .1), 2) || .1; const max = () => (st.side < 0 ? have() : gov ? buyingPower(S, st.as, D) / D.px : Math.min(D.face, buyingPower(S, st.as, D) / Math.max(.01, D.px)));
  modal({ title: () => `${st.side > 0 ? 'Buy' : 'Sell'} ${gov ? D.name : `${c.name} ${D.name}`}`, body: () => h('div.grid', h('div.w6.col', seg([[1, 'Buy'], [-1, 'Sell']], st.side, (v) => { st.side = v; if (v < 0) st.face = have(); drawModal(); }), asPicker(st, (v) => { st.as = v; drawModal(); }), field('Face amount, $ millions', number(sig(st.face, 5), (v) => { st.face = Math.max(0, v); drawModal(); }, { min: 0, id: 'dt-q' })), h('input', { type: 'range', 'aria-label': 'Face amount', min: 0, max: 1000, value: Math.round(Math.sqrt(clamp(st.face / Math.max(max(), 1e-9), 0, 1)) * 1000), oninput: (e) => { st.face = sig(max() * (e.target.value / 1000) ** 2, 4); drawModal(); } }), !gov && st.side > 0 && h('div.row.gap6', [[.334, 'Blocking third'], [.501, 'Required Lenders']].map(([f, l]) => btn(l, () => { st.face = Math.max(0, f * D.face - (D.holders[st.as] || 0)); drawModal(); }, { c: 'xs' })))),
    h('div.w6', kv([['Price', cents(D.px)], ['Yield to maturity', pct(gov ? D.y : D.ytm)], [st.side > 0 ? 'Cost, before spread' : 'Proceeds, before spread', money(st.face * D.px)], ['Coupon', gov || D.fix ? pct(D.cpn, 3) : `Floating, short rate + ${bps(D.cpn)}`], ['Matures', fmtDate(S, D.mat)], !gov && ['Ranking', rankName(D.rank)], !gov && ['Expected recovery in default', pct(D.rec, 0)], !gov && ['Share of the issue after', pct(((D.holders[st.as] || 0) + st.side * st.face) / D.face)], ['Buying power', money(buyingPower(S, st.as, D))]]), !gov && c.dis && note('The issuer is in default. Bring a lawyer.', 'warn'))),
    foot: (close) => [btn('Cancel', close), btn(`${st.side > 0 ? 'Buy' : 'Sell'} ${money(st.face)} face`, () => { const r = G.act(gov ? { type: 'gov.trade', as: st.as, gov: id, face: st.side * st.face } : { type: 'debt.trade', as: st.as, debt: id, face: st.side * st.face }); if (r.ok) close(); }, { c: st.side > 0 ? 'buy' : 'sell', off: !(st.face > 0) })] });
}
