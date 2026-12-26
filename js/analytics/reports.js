// The research department. Every report returns the same shape, so one renderer draws them all:
//
//   {ok, id, title, asof, day, summary, kpis:[{label, value, delta?, tone?}], sections:[...]}
//
// Section kinds and their data (chart fields match the specs in ui/charts.js, plus title and note):
//   table      {cols:[{key, label, fmt, m?}], rows, link?, grid?, empty?}   link: the row key holding a company id
//   line       {x, series:[{name, y, dash?}], xf, yf, numx?, refs?, zero?}   stack  {x, series, xf, yf, marker?}
//   bar        {cats, series:[{name, v}], yf, horiz?, stacked?, signed?}      fan    {x, p:{5:[],..}, xf, yf, hist?}
//   waterfall  {items:[{label, v, total?}], yf}                               heat   {rows, cols, v, fmt, mid}
//   scatter    {pts:[{x, y, label, id, show}], xf, yf, xl, yl}               text   {text:[paragraphs]}
// A report body may also return act: one plain sentence on what the figures are for. It is printed last, under its own heading.
// Formats are the names in ui/kit.js FMT: money pct spct px num n1 n2 mult bps cents date my text. Kpi values
// arrive formatted; table cells arrive raw, and m ('main', 'sub', 'hide') says what a phone should keep.
// Nothing here mutates S or draws S.rng, and nothing reads co.hid.
import { IND, IND_IDS, SECTORS, CMD, CMD_IDS } from '../data/industries.js';
import { clamp, sum, by, median, money, pct, spct, mult, bps, cents, num, px as fpx, fmtDate, fmtMY, fmtQtr, DAYS_YR, DAYS_QTR } from '../engine/util.js';
import { yld, coRev, spreadOf, isIG, RATINGS, rankName, segsSeen, closedBook, worth, carry } from '../engine/valuation.js';
import { ent, isCo, nameOf, debtsOf, totalDebt, groupOf, root, publicFloat, groupStake, controls, pos, muniBasis, muniGain } from '../engine/ledger.js';
import { effCpn } from '../engine/company.js';
import { account, accruedTax, PTAX } from '../engine/market.js';
import { vixOf } from '../engine/macro.js';
import * as F from './forecast.js';
import * as RISK from './risk.js';
import * as DEALS from '../engine/deals.js';
import * as DV from '../engine/derivs.js';
import * as MU from '../engine/muni.js';
import { ISSUER, PLEDGE, REAL } from '../data/munis.js';
import * as LMT from '../engine/lmt.js';
import * as CH from '../engine/ch11.js';
import * as LEGAL from '../engine/legal.js';
import * as AI from '../engine/ai.js';
import * as EV from '../engine/events.js';
import * as CAREER from '../engine/career.js';
import * as M from './dealmath.js';
import * as Q from './screener.js';
import { facts, eyes, poss, pd1 } from './dealmath.js';

// ---------- building blocks ----------
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1));
const low = (s) => (/^([A-Z]{2}|EBITDA)/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1)); // for sentences and labels of our own, never for names
const who = (S, id) => (id === 'P' ? 'you' : nameOf(S, id)); // in a sentence. Tables print You, by way of finish()
const pts = (x) => `${num(Math.abs(x) * 100, 1)} points`;
const dir = (x, eps = 1e-6) => (x > eps ? 'up' : x < -eps ? 'down' : 'mut');
const s1 = (n, one, many = one + 's') => `${num(n)} ${n === 1 ? one : many}`, none = (n, one, many = one + 's') => (n ? s1(n, one, many) : `No ${many}`); // none: to open a sentence
const col = (c) => { const [key, label, fmt = 'text', m] = c.split('|'); return { key, label, fmt, ...(m && { m }) }; };
const table = (title, cols, rows, o = {}) => ({ title, kind: 'table', cols: cols.map(col), rows, ...o });
const line = (title, x, series, o = {}) => ({ title, kind: 'line', x, series: series.filter((s) => s.y?.length), ...o });
const bar = (title, cats, series, o = {}) => ({ title, kind: 'bar', cats, series, ...o });
const text = (title, ...p) => ({ title, kind: 'text', text: p.flat().filter(Boolean) });
const falls = (title, items, o = {}) => ({ title, kind: 'waterfall', items, yf: 'money', ...o });
const fan = (title, f, o = {}) => (f ? { title, kind: 'fan', x: f.labels, p: { 5: f.p5, 25: f.p25, 50: f.p50, 75: f.p75, 95: f.p95 }, ...o } : null);
const kpi = (label, value, delta = null, tone = null) => ({ label, value, ...(delta && { delta }), ...(tone && { tone }) });
const grid = (g, o = {}) => { const f = (k) => (k === 'mult' ? (x) => mult(x) : (x) => pct(x, 1));
  return { title: g.title, kind: 'heat', rows: g.rows.map(f(g.rfmt || g.fmt)), cols: g.cols.map(f(g.cfmt || g.fmt)), v: g.z, fmt: g.fmt, rl: g.rowLabel, cl: g.colLabel, ...o }; };
const alive = (S) => S.order.map((i) => S.cos[i]).filter((c) => c.status !== 'dead'), listed = (S) => alive(S).filter((c) => c.status === 'public'), cap = (co) => co.px * co.shares;
const weekly = (S, a, n) => { const y = a.slice(-n), last = S.day - ((S.day + 1) % 5); return { y, x: y.map((_, i) => last - 5 * (y.length - 1 - i)) }; };
const base100 = (y) => y.map((v) => v / (y[0] || 1) * 100);
const yearOf = (S, day) => +S.start.slice(0, 4) + Math.floor(day / DAYS_YR);
const nextReport = (S, co) => { const d = ((co.rd - (S.day % DAYS_QTR)) + DAYS_QTR) % DAYS_QTR; return S.day + (d || DAYS_QTR); };
const an = (w) => `${/^[AEIOU]/i.test(w) ? 'An' : 'A'} ${low(w)}`;
const offerOut = (S, co) => { const L = LMT.lmtActive?.(S, co.id); return L ? { kind: LMT.LMT_KINDS[L.kind], exp: L.exp, eq: L.kind === 'd4e', mine: Object.keys(L.tbl || {}).some((k) => root(S, k) === 'P') } : null; }; // an exchange out for signatures is public
const inCourt = (co) => co.status === 'ch11';
const refuse = (msg) => { throw Object.assign(new Error(msg), { polite: true }); };
const need = (r, what = 'That model') => (r?.ok ? r : refuse(r?.msg || `${what} is not available today.`));
const defCo = (S) => { const g = groupOf(S, 'P').sort((a, b) => cap(S.cos[b]) - cap(S.cos[a]))[0]; if (g) return g;
  const P = S.ents.P.port.eq, h = Object.keys(P).filter((k) => S.cos[k]).sort((a, b) => Math.abs(P[b].q * S.cos[b].px) - Math.abs(P[a].q * S.cos[a].px))[0]; if (h) return h;
  const w = S.watch.find((k) => S.cos[k] && S.cos[k].status !== 'dead'); return w || listed(S).reduce((m, c) => (!m || cap(c) > cap(m) ? c : m), null)?.id; };
const ANY = { key: 'co', type: 'company', label: 'Company', def: defCo };
const YEARS = (def = 5) => ({ key: 'years', type: 'number', label: 'Years', min: 1, max: 10, step: 1, def });
const SCEN = { key: 'scenario', type: 'select', label: 'Scenario', options: () => F.scenarioList?.().map((s) => [s.id, s.name]) || [['consensus', 'Consensus']], def: 'consensus' };

// ---------- company research ----------
// Fair value blends peers, cash flows and parts; the target rolls it forward a year at the cost of equity.
function fairValue(S, co) {
  const C = M.comps(S, co.id), D = F.dcf?.(S, co.id), B = co.segs.length > 1 ? M.breakup(S, co.id) : null, rows = [], f = C.self;
  if (C.value != null) rows.push({ m: 'Peer multiples', lo: Math.min(...C.implied.slice(0, 3).map((x) => x.lo)), mid: C.value, hi: Math.max(...C.implied.slice(0, 3).map((x) => x.hi)),
        w: .45, note: `${C.peers.length} peers` });
  if (D?.ok) rows.push({ m: 'Discounted cash flow', lo: Math.min(D.field[0].lo, D.field[1].lo), mid: D.perShare, hi: Math.max(D.field[0].hi, D.field[1].hi), w: .35,
        note: `${pct(D.wacc.wacc)} cost of capital` });
  if (B?.ok) rows.push({ m: 'Sum of the parts', lo: Math.min(B.perShare, B.spin.perShare), mid: B.bestPs, hi: Math.max(B.perShare, B.spin.perShare) * 1.05, w: .2,
        note: B.best === 'spin' ? 'spun off' : 'sold, after tax' });
  const W = sum(rows, (r) => r.w), value = W ? sum(rows, (r) => r.mid * r.w) / W : null, ke = D?.ok ? D.wacc.ke : .1; for (const r of rows) r.up = r.mid / co.px - 1;
  return { C, D, B, f, rows, value, ke, target: value == null ? null : Math.max(0, value * (1 + ke) - co.div),
      spread: rows.length > 1 && value ? (Math.max(...rows.map((r) => r.mid)) - Math.min(...rows.map((r) => r.mid))) / value : null };
}
export function stance(S, coId) { // {word:'Buy'|'Hold'|'Avoid', target, upside, conviction, why}: the house view, from public estimates only
  const co = S.cos[coId]; if (!co || co.status === 'dead' || closedBook(S, coId)) return null; const d = co.deal && S.deals.find((x) => x.id === co.deal && x.announced && x.kind !== 'proxy');
  if (co.status === 'ch11') return { word: 'Avoid', target: 0, upside: -1, conviction: 'high', why: 'In chapter 11 the shares are a lottery ticket held behind the creditors.' }; const X = offerOut(S, co);
  if (d) { const q = DEALS.dealSpread?.(S, d); if (q) return { word: 'Hold', target: q.offer, upside: q.offer / co.px - 1, conviction: 'medium',
        why: `In play at ${fpx(q.offer)}. The price now depends on lawyers.` }; }
  const V = fairValue(S, co); if (V.target == null) return { word: 'Hold', target: null, upside: null, conviction: 'none', why: 'There is not enough here to value.' };
  if (X?.eq) return { word: 'Hold', target: null, upside: null, conviction: 'low', why: `The company is offering its lenders shares for their debt until ${fmtDate(S, X.exp)}. Wait to see how many shares there will be.`, V };
  const up = V.target / co.px - 1 + V.f.divy, pd = V.f.pd, word = up > .16 + Math.min(.3, pd * 2) ? 'Buy' : up < -.04 || (pd > .12 && up < .5) ? 'Avoid' : 'Hold';
  return { word, target: V.target, upside: V.target / co.px - 1, conviction: V.spread == null || V.spread > .5 ? 'low' : V.spread < .2 ? 'high' : 'medium',
      why: word === 'Buy' ? `Worth more than the price on ${V.rows.filter((r) => r.up > 0).length} of ${V.rows.length} methods.` : word === 'Avoid' ? (pd > .12 ? 'The balance sheet may settle the argument first.' : 'The price already assumes the good news.') : 'Priced about right, which is rarer than it sounds.',
      V };
}
function argument(S, co, f, C) { // the bull and bear points, strongest first. Each is a number with a sentence round it
  const st = Object.fromEntries(C.stats.map((s) => [s.key, s])), m = Q.metric(S, co), pro = [], con = [], add = (c, w, t) => (c ? pro : con).push([w, t]), I = IND[co.ind],
    ds = debtsOf(S, co), cv = Q.covenant(S, co), court = inCourt(co), X = offerOut(S, co);
  if (court) { const C = M.capTable(S, co.id), l = C.now.equity > 1; add(l, 9, l ? `At ${money(C.ev)} the creditors are covered and ${money(C.now.equity)} would be left for shareholders, if the court agrees with the market.` : `The shares stand behind ${money(C.debt + C.other)} of claims on a business worth ${money(C.ev)}.`); }
  if (X) add(false, X.eq ? 2 : .5, `${an(X.kind)} is out for signatures until ${fmtDate(S, X.exp)}${X.eq ? ', and it pays the lenders in new shares' : ''}.`);
  if (st.evx.co != null && st.evx.mid) { const r = st.evx.co / st.evx.mid - 1; if (!court && Math.abs(r) > .1) add(r < 0, Math.abs(r) * 2,
        `Trades at ${mult(st.evx.co)} EBITDA, ${pct(Math.abs(r), 0)} ${r < 0 ? 'below' : 'above'} the peer median of ${mult(st.evx.mid)}.`); }
  if (f.growth != null && st.growth.mid != null && Math.abs(f.growth - st.growth.mid) > .02) add(f.growth > st.growth.mid, Math.abs(f.growth - st.growth.mid) * 8,
      `Revenue ${f.growth >= 0 ? 'grew' : 'shrank'} ${pct(Math.abs(f.growth))} over the year, against ${pct(st.growth.mid)} for peers.`);
  if (m.mgnd != null && Math.abs(m.mgnd) > .015) add(m.mgnd > 0, Math.abs(m.mgnd) * 10,
      `EBITDA margins of ${pct(f.margin)} are ${pts(m.mgnd)} ${m.mgnd > 0 ? 'above' : 'below'} the industry median.`);
  if (f.debt > 1) { if (f.lev > 4.5) add(false, f.lev / 8, `Owes ${mult(Math.min(f.lev, 99))} EBITDA${f.cov != null ? `, with interest covered ${mult(f.cov)}` : ''}.`);
    else if (f.netLev < .5) add(true, .35,
        f.netLev < 0 ? 'Has more cash than debt, and therefore options.' : `Net debt is ${mult(f.netLev)} EBITDA. There is room to borrow, for good or ill.`);
    } else add(true, .3, 'Owes nobody anything.');
  if (!court && m.wall > .3 && f.lev > 2) add(false, m.wall, `${pct(m.wall, 0)} of the debt falls due within two years${m.gap != null ? `, against liquidity worth ${mult(m.gap)} of it` : ''}.`);
  if (!court && f.pd > .03) add(false, f.pd * 6, `The price of its debt implies a ${pct(f.pd, 0)} chance of default within a year.`);
  if (!court && cv?.on && cv.fall < .2) add(false, .7, `EBITDA can fall ${pct(Math.max(0, cv.fall), 0)} before the leverage covenant trips.`);
  if (m.parts > .12 && co.segs.length > 1) add(true, m.parts * 2, `The divisions are worth ${pct(m.parts / (1 - m.parts), 0)} more apart than the market pays for them together.`);
  if (!court && m.cashmc > .2) add(true, m.cashmc, `Cash and investments are ${pct(m.cashmc, 0)} of the market value.`);
  if (!court && f.fcfy > .08) add(true, f.fcfy * 5, `Free cash flow yields ${pct(f.fcfy)} on the share price.`);
  else if (f.fcfy < 0) add(false, .5 - f.fcfy, 'It consumes cash rather than producing it.');
  if (m.beats != null && co.q.length >= 4) { if (m.beats >= 3) add(true, .35,
        m.beats > 3 ? 'Has beaten estimates four quarters running.' : 'Beat estimates in three of the last four quarters.');
    else if (m.beats <= 1) add(false, .35, m.beats ? 'Beat estimates only once in the last four quarters.' : 'Has not beaten estimates in a year.');
    } if (m.r3m != null && Math.abs(m.r3m) > .2) add(m.r3m > 0, .25, `The shares are ${m.r3m > 0 ? 'up' : 'down'} ${pct(Math.abs(m.r3m), 0)} in three months.`);
  const c = Object.entries(I.cmd).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (c && Math.abs(c[1]) > .04 && S.cmd[c[0]].pd.length > 66) { const r = Q.ret(S.cmd[c[0]].pd, 65);
    if (r != null && Math.abs(r) > .08) add(r * c[1] > 0, Math.abs(r * c[1]) * 8,
        `${CMD[c[0]].name} is ${r > 0 ? 'up' : 'down'} ${pct(Math.abs(r), 0)} this quarter, which ${r * c[1] > 0 ? 'helps' : 'hurts'} margins here.`); }
  if (co.def.pill || co.def.stag) add(false, .15,
      `Defended by ${list([co.def.pill && `a ${pct(co.def.pill, 0)} poison pill`, co.def.stag && 'a staggered board'].filter(Boolean))}, which protects somebody.`);
  const ld = ds.filter((d) => d.face > 1)[0], sc = ld && Q.docScore(ld); if (sc > 7 && f.pd > .02) add(false, .4,
      `Its loan documents score ${num(sc, 1)} out of ten for looseness, and it may come to need them.`);
  const top = (a) => a.sort((x, y) => y[0] - x[0]).slice(0, 5).map((x) => x[1]); return { pro: top(pro), con: top(con) };
}
function catalysts(S, co) {
  const out = [{ d: nextReport(S, co), what: 'Quarterly results' }], ds = debtsOf(S, co).filter((d) => d.face > .5).sort(by((d) => d.mat));
  const X = offerOut(S, co); if (X) out.push({ d: X.exp, what: `${X.kind} expires` });
  for (const d of ds.slice(0, 2)) if (!inCourt(co) && d.mat - S.day < 3 * DAYS_YR) out.push({ d: d.mat, what: `${d.name}: ${money(d.face)} matures` });
  for (const e of EV.catalysts?.(S) || []) if (e.co === co.id) out.push({ d: e.due, what: 'Pivotal trial result' });
  for (const d of S.deals) if (d.tgt === co.id && d.announced) out.push({ d: d.vote || d.exp || d.close || S.day + 30,
        what: d.kind === 'proxy' ? 'Contested election' : `${d.root === 'P' ? 'Your offer' : `Offer from ${nameOf(S, d.by)}`}` });
  for (const s of S.suits) if (s.co === co.id && s.status === 'open') out.push({ d: s.due, what: s.title });
  return out.sort(by((x) => x.d)).slice(0, 8);
}
function research(S, { co: id }) {
  if (S.cos[id].pv && inCourt(S.cos[id])) refuse(`${S.cos[id].name} is private and in chapter 11. It has no shares to recommend, or to avoid. The capital structure report shows who would get what.`);
  const co = S.cos[id], st = stance(S, id), V = st.V || fairValue(S, co), f = V.f, A = argument(S, co, f, V.C), I = IND[co.ind], h = weekly(S, co.pw, 104),
    ix = S.hist.idx.slice(-h.y.length), P = inCourt(co) ? null : F.projectCompany?.(S, id, { years: 3 }), own4 = ownersOf(S, co).slice(0, 6);
  const act = ttmYears(S, co).slice(-2), est = P?.ok ? P.y.map((y) => ({ yr: `${y.label}, forecast`, rev: y.rev, ebitda: y.ebitda, margin: y.margin, ni: y.ni, eps: y.eps, fcf: y.fcf,
          lev: y.lev })) : [], mine = groupStake(S, 'P', co), next = Math.min(nextReport(S, co), offerOut(S, co)?.exp ?? Infinity), level = st.upside != null && Math.abs(st.upside) < .005,
    todo = inCourt(co) ? 'If the business is what you want, buy the claims and not the shares. The capital structure report names the tranche where value breaks.' : st.word === 'Buy' ? `If you agree, there is a choice of days: before the results on ${fmtDate(S, nextReport(S, co))} you are betting on the quarter, and after them you pay for the surprise.` : st.word === 'Avoid' ? 'If you hold it, the argument above is for selling. If you do not, selling it short means paying the dividends and having no ceiling on the loss.' : `Wait for the price or the facts to move. The next facts arrive on ${fmtDate(S, next)}.`;
  return { title: `${co.name}: ${st.word}`,
      summary: `${co.name} is rated ${low(st.word)}${st.target ? ` with a twelve-month target of ${fpx(st.target)}, ${level ? 'about where it trades' : `${spct(st.upside, 0)} from here`}` : ''}. ${st.why} ${A.pro[0] ? `For it: ${low(A.pro[0])}` : ''} ${A.con[0] ? `Against it: ${low(A.con[0])}` : ''}`,
    kpis: [kpi('House view', st.word, `${st.conviction} conviction`, st.word === 'Buy' ? 'up' : st.word === 'Avoid' ? 'down' : 'mut'),
        kpi('Price', fpx(co.px), spct(co.px / co.p0 - 1), dir(co.px - co.p0)), kpi('Target', st.target == null ? 'n/a' : fpx(st.target), st.upside == null ? null : spct(st.upside, 0),
          dir(st.upside)), kpi('EV / EBITDA', mult(f.evx), V.C.stats[0].mid ? `peers ${mult(V.C.stats[0].mid)}` : null),
        kpi('Debt / EBITDA', f.debt < .01 ? 'None' : mult(f.lev), RATINGS[co.rat]), kpi('Market value', money(f.mcap), I.name)],
    sections: [text('The business', co.desc,
          `${co.hq}. Founded ${co.founded}. Run by ${co.ceo.name}${co.ctrl ? `, and controlled by ${who(S, co.ctrl)}` : ''}.${mine > 0 ? ` You hold ${pct(mine)}.` : ''} Estimates rest on ${f.src === 'Street estimates' ? 'the Street consensus' : f.src}.`),
        text('The case for', ...(A.pro.length ? A.pro : ['The analyst was unable to find one, and looked.'])),
        text('The case against', ...(A.con.length ? A.con : ['Nothing obvious, which is itself on the list.'])),
      table('What it might be worth', ['m|Method', 'lo|Low|px|sub', 'mid|Value|px|main', 'hi|High|px|sub', 'up|Against price|spct|sub', 'note|Basis|text|hide'],
          [...V.rows, ...(V.value == null ? [] : [{ m: 'Weighted value', lo: Math.min(...V.rows.map((r) => r.lo)), mid: V.value, hi: Math.max(...V.rows.map((r) => r.hi)),
                up: V.value / co.px - 1, note: 'today, before a year of growth' }])], { note: `Peers count 45%, cash flows 35%, parts 20%${V.rows.length < 3 ? ', scaled up where a method has nothing to say' : ''}. The weights are traditional and unexplained.` }),
      h.y.length > 8 && line('Against the index, two years', h.x, [{ name: co.name, y: base100(h.y) }, { name: 'Index', y: base100(ix) }],
          { xf: 'my', yf: 'num', refs: [{ y: 100, label: 'Start' }] }),
      table('Results and estimates', ['yr|Year', 'rev|Revenue|money|sub', 'ebitda|EBITDA|money|main', 'margin|Margin|pct|sub', 'ni|Net income|money|hide', 'eps|Per share|px|sub',
            'fcf|Free cash flow|money|hide', 'lev|Debt / EBITDA|mult|hide'], [...act, ...est],
          { grid: true, note: !P?.ok ? 'No forecast. What comes next depends on the plan.' : P.breaks.length ? P.msg : 'Forecasts follow the consensus economy and assume management does nothing surprising.' }),
      V.C.peers.length > 0 && table('Against its peers', ['label|Measure', 'co|Company|text|main', 'mid|Median|text|sub', 'rank|Percentile|pct|sub'],
          V.C.stats.map((s) => ({ label: s.label, co: s.co == null ? 'n/a' : (s.fmt === 'pct' ? pct : mult)(s.co), mid: s.mid == null ? 'n/a' : (s.fmt === 'pct' ? pct : mult)(s.mid),
                rank: s.rank }))),
      co.segs.length > 1 && divisions(S, co), table('Who owns it', ['name|Holder', 'stake|Stake|pct|main', 'v|Value|money|sub', 'note|Status|text|sub'], own4),
        table('What happens next', ['d|Date|date', 'what|Event|text|main'], catalysts(S, co)),
        text('Disclosure', `The research department has no position, no bonus and no window. ${f.src === 'Street estimates' ? 'Its estimates use only what has been published.' : `Its estimates rest on ${f.src}, which the public has not seen.`}`)], act: todo };
}
const divisions = (S, co) => { const R = coRev(co); return table('Divisions',
      ['name|Division', 'ind|Industry|text|hide', 'rev|Revenue|money|sub', 'ebitda|EBITDA|money|main', 'margin|Margin|pct|sub', 'share|Of revenue|pct|sub'],
      segsSeen(S, co).sort(by((s) => -s.rev)).map((s) => ({ name: s.name, ind: IND[s.ind].name, rev: s.rev, ebitda: s.rev * s.mgn, margin: s.mgn, share: s.rev / R }))); };
export function ownersOf(S, co) { // disclosed holders, largest first; the rest is one line. A raider still inside the filing window is not named
  const f = Object.fromEntries(Q.filed(S, co.id).map((x) => [x.id, x])), rows = [];
  for (const k in co.holders) { const s = co.holders[k] / co.shares, r = root(S, k);
    if (Q.undisclosed(S, co.id, k)) continue; rows.push({ id: k, name: nameOf(S, k), co: isCo(S, k) ? k : null, stake: s, v: co.holders[k] * co.px,
          note: r === co.ctrl ? (r === 'P' ? 'You, in control' : 'In control') : f[r] ? `13D, ${fmtDate(S, f[r].day)}` : k === 'FAM' ? 'Founders' : k === 'SPN' ? 'Sponsor' : r === 'P' ? 'You' : 'Below 5%' }); }
  rows.sort(by((r) => -r.stake)); const rest = Q.crowd(S, co) / co.shares;
  rows.push({ id: null, name: 'Public shareholders', stake: rest, v: rest * cap(co),
        note: co.short > 1e-6 ? `${pct(co.short / Math.max(Q.crowd(S, co), 1e-9))} of the float is sold short` : '' }); return rows;
}

// ---------- financial statements ----------
const FLOWS = ['rev', 'ebitda', 'da', 'int', 'inc', 'gain', 'one', 'ebt', 'tax', 'ni', 'capex', 'cfo', 'cfx', 'acq', 'inv', 'div', 'bb', 'eqi', 'dbt', 'oth'];
function ttmBlocks(S, co) { const q = co.q, out = []; for (let e = q.length; e >= 4; e -= 4) { const g = q.slice(e - 4, e), z = g[3], o = { ...z, yr: `Year to ${fmtMY(S, z.d)}` };
    for (const k of FLOWS) o[k] = sum(g, (x) => x[k] || 0); o.eps = o.ni / z.sh; out.unshift(o); } return out; }
const ttmYears = (S, co) => ttmBlocks(S, co).map((o) => ({ yr: o.yr, rev: o.rev, ebitda: o.ebitda, margin: o.ebitda / Math.max(o.rev, 1e-9), ni: o.ni, eps: o.eps, fcf: o.cfo + o.cfx,
        lev: o.ebitda > 0 ? o.debt / o.ebitda : null }));
function statements(S, { co: id, period }) {
  const co = S.cos[id], raw = period === 'q' ? co.q.slice(-12).map((q) => ({ ...q, yr: fmtQtr(S, q.d) })) : ttmBlocks(S, co);
  if (!raw.length) refuse(`${co.name} has not yet reported ${period === 'q' ? 'a quarter' : 'four quarters'}. The first set is due on ${fmtDate(S, nextReport(S, co))}.`);
  const R = raw.map((q) => ({ ...q, margin: q.ebitda / Math.max(q.rev, 1e-9), other: q.inc + q.gain + q.one, fcf: q.cfo + q.cfx,
          chg: q.cfo + q.cfx + q.acq + q.inv + q.div + q.bb + q.eqi + q.dbt + q.oth, assets: q.cash + q.nwc + q.ppe + q.intang + q.invst,
          lev: q.ebitda > 0 ? q.debt / (q.ebitda * (period === 'q' ? 4 : 1)) : null })), z = R.at(-1), a = R[0], n = R.length, yrs = (z.d - a.d) / DAYS_YR,
    g = yrs > .9 && a.rev > 0 ? (z.rev / a.rev) ** (1 / yrs) - 1 : null, dm = z.margin - a.margin, fcf = sum(R, (r) => r.fcf), ni = sum(R, (r) => r.ni), paid = -sum(R, (r) => r.div + r.bb),
    odd = sum(R, (r) => Math.abs(r.one)), un = sum(debtsOf(S, co), (d) => (d.kind === 'RCF' ? Math.max(0, d.commit - d.face) : 0)), burn = -z.fcf / (period === 'q' ? 1 : 4),
    act = burn > .05 ? `At the latest rate it uses ${money(burn)} a quarter, and cash and an undrawn revolver of ${money(co.cash + un)} last ${co.cash + un > burn * 40 ? 'ten years or more' : s1(Math.max(1, Math.floor((co.cash + un) / burn)), 'quarter')}. The credit report says who is owed what when they do not.` : dm < -.02 ? controls(S, 'P', id) ? 'Margins are the thing to fix, and you run it. Overhead and capital spending are the lines you can move first.' : 'Margins are the thing to ask about. Whoever takes it over will start with the overhead.' : `The next set is due on ${fmtDate(S, nextReport(S, co))}. The results calendar shows how often it surprises.`;
  return { title: `${co.name}: financial statements`,
      summary: `${co.name} reported revenue of ${money(z.rev)} and EBITDA of ${money(z.ebitda)} for ${period === 'q' ? 'the quarter' : `the ${low(z.yr)}`}. ${g == null ? '' : `Revenue has ${g >= 0 ? 'grown' : 'shrunk'} ${pct(Math.abs(g))} a year over the period shown, and margins have ${Math.abs(dm) < .003 ? 'hardly moved' : `${dm > 0 ? 'widened' : 'narrowed'} by ${pts(dm)}`}.`} ${fcf > 0 ? `It produced ${money(fcf)} of free cash and returned ${money(Math.max(0, paid))} of it to shareholders.` : `It consumed ${money(-fcf)} of cash, which somebody had to supply.`}${odd > Math.abs(ni) * .5 && odd > 1 ? ' One-time items appear with a regularity that suggests a different name for them.' : ''}`,
    kpis: [kpi('Revenue', money(z.rev), g == null ? null : `${spct(g)} a year`, dir(g)), kpi('EBITDA margin', pct(z.margin), `${dm < 0 ? 'down' : 'up'} ${pts(dm)}`, dir(dm)),
        kpi('Net income', money(z.ni), null, dir(z.ni)), kpi('Free cash flow', money(z.fcf), null, dir(z.fcf)), kpi('Debt less cash', money(z.debt - z.cash)),
        kpi('Book equity', money(z.eq))],
    sections: [bar('EBITDA and net income', R.map((r) => r.yr.replace('Year to ', '')), [{ name: 'EBITDA', v: R.map((r) => r.ebitda) }, { name: 'Net income', v: R.map((r) => r.ni) }],
          { yf: 'money' }), table('Income statement', ['yr|Period', 'rev|Revenue|money', 'ebitda|EBITDA|money|main', 'margin|Margin|pct', 'da|Depreciation|money', 'int|Interest|money',
            'other|Other|money', 'ebt|Before tax|money', 'tax|Tax|money', 'ni|Net income|money', 'eps|Per share|px'], R,
          { grid: true, note: 'Other includes investment income, disposals and the items management would prefer to forget.' }),
      table('Cash flow', ['yr|Period', 'cfo|Operations|money', 'cfx|Capital spending|money', 'fcf|Free cash flow|money|main', 'acq|Deals|money', 'inv|Investments|money',
            'dbt|Borrowing|money', 'eqi|Shares issued|money', 'div|Dividends|money', 'bb|Buybacks|money', 'chg|Change in cash|money'], R, { grid: true }),
        table('Balance sheet', ['yr|Period', 'cash|Cash|money', 'nwc|Working capital|money', 'ppe|Plant|money', 'intang|Intangibles|money', 'invst|Investments|money', 'assets|Total|money',
            'debt|Debt|money|main', 'otherL|Other claims|money', 'eq|Equity|money', 'lev|Debt / EBITDA|mult'], R, { grid: true }),
      n > 2 && line('EBITDA margin', R.map((r) => r.yr.replace('Year to ', '')), [{ name: 'Margin', y: R.map((r) => r.margin) }], { yf: 'pct' }),
        (() => { const s = co.q.at(-1)?.segs; return s?.length > 1 ? table('Divisions, last quarter',
              ['n|Division', 'ind|Industry|text|hide', 'rev|Revenue|money|sub', 'e|EBITDA|money|main', 'm|Margin|pct|sub'],
              s.map((x) => ({ ...x, ind: IND[x.i]?.name, m: x.rev > 0 ? x.e / x.rev : null }))) : null; })()], act };
}

// ---------- credit ----------
const creditWord = (p) => (p < .003 ? 'The market does not think about it, which is the highest compliment a lender pays' : p < .015 ? 'An ordinary credit' : p < .05 ? 'A credit that needs watching' : p < .15 ? 'A credit that needs a restructuring adviser on the contact list' : 'A credit in the process of changing hands');
function ladder(S, cos, group = (co) => (isIG(co.rat) ? 'Investment grade' : 'High yield')) { // funded debt by calendar year of maturity
  const g = {}, y0 = yearOf(S, S.day); let far = y0; for (const co of cos) for (const d of debtsOf(S, co)) if (d.face > 1e-6) { const y = Math.min(yearOf(S, d.mat), y0 + 10),
      k = group(co, d); (g[k] ||= {})[y] = (g[k][y] || 0) + d.face; far = Math.max(far, y); } const ys = Array.from({ length: far - y0 + 1 }, (_, i) => y0 + i);
  return { ys, cats: ys.map(String), series: Object.keys(g).sort().reverse().map((k) => ({ name: k, v: ys.map((y) => g[k][y] || 0) })) };
}
// a default that has happened has no if
const tranche = (court) => (court ? TRANCHE.map((c) => c.replace('If it defaults', 'Recovery priced in')) : TRANCHE);
const TRANCHE = ['name|Tranche', 'rankName|Ranking|text|hide', 'face|Face|money|sub', 'px|Price|cents|main', 'ytm|Yield|pct|sub', 'spread|Spread|bps|sub', 'rating|Rating|text|hide',
    'lev|Through|mult|sub', 'ltv|Loan to value|pct|hide', 'rec|If it defaults|pct|sub', 'mat|Matures|my|hide'];
function credit(S, { co: id }) {
  const co = S.cos[id], C = M.capTable(S, id), f = facts(S, co), cv = Q.covenant(S, co), L = ladder(S, [co], (c, d) => (d.rank < 40 ? 'Secured' : 'Unsecured')),
    court = inCourt(co), X = offerOut(S, co), un = court ? 0 : sum(debtsOf(S, co), (d) => (d.kind === 'RCF' ? Math.max(0, d.commit - d.face) : 0)), due = sum(debtsOf(S, co), (d) => (d.mat - S.day <= DAYS_YR && (!court || d.kind === 'DIP') ? d.face : 0)),
    burn = Math.max(0, -f.fcf), P = court ? null : F.projectCompany?.(S, id, { years: 4 }), cds = DV.cdsSpread?.(S, id, 5),
    hist = co.q.slice(-16).map((q, i, a) => ({ x: fmtQtr(S, q.d), lev: q.ebitda > 0 ? q.debt / (sum(a.slice(Math.max(0, i - 3), i + 1), (z) => z.ebitda) * 4 / Math.min(4, i + 1)) : null,
          cov: q.int > 1e-6 ? q.ebitda / q.int : null })), cur = f.cash + un, first = debtsOf(S, co).filter((d) => d.face > .5).sort(by((d) => d.mat))[0];
  const cover = due + burn > .5 ? cur / (due + burn) : null, worst = Math.max(0, ...L.series.length ? L.ys.map((_, i) => sum(L.series, (s) => s.v[i])) : [0]);
  return { title: `${co.name}: credit report`,
      summary: f.debt < .5 ? `${co.name} has no debt to speak of. There is nothing here to analyse and nothing to foreclose on.` : `${co.name} owes ${money(f.debt)}, ${f.lev > 90 ? 'with no EBITDA to measure it by' : `${mult(f.lev)} EBITDA`}, and is rated ${RATINGS[co.rat]}. ${court ? `It is in chapter 11, so the question is no longer whether but how much. The stay holds the old lenders off while the case runs; the DIP loan and new bills are paid as they fall due.` : `${creditWord(f.pd)}: its debt is priced for ${f.pd < .0005 ? 'almost no' : `a ${pct(f.pd)}`} chance of default within a year.`} ${X ? `${an(X.kind)} is out for signatures until ${fmtDate(S, X.exp)}, and these figures are before it.` : ''} ${court ? '' : cv ? (cv.on ? `The leverage covenant is live at ${mult(cv.max)}, and EBITDA can fall ${pct(Math.max(0, cv.fall), 0)} before it trips.` : `The leverage covenant is asleep until the revolver is a third drawn.`) : 'There is no maintenance covenant, so the lenders will find out when everyone else does.'} ${court ? (cover == null ? '' : `Cash covers what must be paid in the next year ${mult(cover)}.`) : cover == null ? 'Nothing falls due in the next year.' : cover > 1.5 ? `Liquidity covers the next year ${mult(cover)}.` : `Liquidity covers the next year only ${mult(cover)}, so somebody is refinancing something.`}`,
    kpis: [kpi('Rating', RATINGS[co.rat], co.q.length > 4 && co.q.at(-5).rat !== co.rat ? `${co.rat > co.q.at(-5).rat ? 'down' : 'up'} from ${RATINGS[co.q.at(-5).rat]}` : null,
          co.q.length > 4 ? dir(co.q.at(-5).rat - co.rat) : null), kpi('Debt / EBITDA', f.lev > 90 ? 'n/m' : mult(f.lev)),
        kpi('Interest cover', f.cov == null ? 'n/a' : mult(f.cov), null, f.cov != null && f.cov < 2 ? 'down' : null),
        court ? kpi('Status', 'In default', 'chapter 11', 'down') : kpi('Market-implied default odds', pct(f.pd), 'within a year', f.pd > .05 ? 'down' : null), kpi('Default swap, five years', cds == null ? 'n/a' : bps(cds)),
        kpi('Liquidity', money(cur), f.debt > 0 ? `${pct(cur / f.debt, 0)} of debt` : null)],
    sections: [table('What it owes', tranche(court), C.rows, { empty: 'Nothing.' }), worst > 0 && bar('Maturities', L.cats, L.series,
          { stacked: true, yf: 'money', note: court ? 'As written. The filing accelerated all but the DIP loan, and the stay stops anyone collecting.' : first ? `First up: ${first.name}, ${money(first.face)}.` : '' }),
        !court && table('Covenant', ['k|Item', 'v|Reading|text|main'], cv ? [{ k: 'Test', v: `Debt no more than ${mult(cv.max)} EBITDA` },
            { k: 'Applies', v: cv.on ? (cv.spring ? 'Now: the revolver is drawn past 35%' : 'Every quarter') : 'Only when the revolver is 35% drawn' },
            { k: 'Reading today', v: cv.lev > 90 ? 'Not meaningful' : `${mult(cv.lev)}, with ${pct(cv.addb, 0)} of permitted add-backs` },
            { k: 'Room for EBITDA to fall', v: cv.fall > 0 ? pct(cv.fall, 0) : 'None. It is in breach, or would be' }] : [],
          { empty: 'No maintenance covenant. The documents trust the borrower, or were written by him.' }),
      table('The next twelve months', ['k|Item', 'v|Amount|money|main'], [{ k: 'Cash', v: f.cash }, { k: 'Undrawn revolver', v: un }, { k: 'Free cash flow, run rate', v: f.fcf },
            { k: court ? 'DIP loan falling due' : 'Debt falling due', v: -due }, { k: 'Left over', v: cur + f.fcf - due }]),
        hist.length > 3 && line('Leverage as reported', hist.map((r) => r.x), [{ name: 'Debt / EBITDA', y: hist.map((r) => r.lev) }],
          { yf: 'mult', refs: cv ? [{ y: cv.max, label: 'Covenant' }] : [] }), P?.ok && line('Leverage as projected, consensus economy', P.q.map((r) => r.label),
          [{ name: 'Debt / EBITDA', y: P.q.map((r, i) => { const v = i ? r.lev : f.lev; return v > 40 ? null : v; }) }], { yf: 'mult', note: P.msg }), text('In a word', C.msg)],
    act: f.debt < .5 ? 'A company with no debt is an invitation, to a buyer who would add some or to an owner who would like a dividend.' : court ? 'Holders of the tranche where value breaks decide what the reorganised company looks like. The court page shows the case as it stands.' : cover != null && cover < 1.5 ? `It has to raise money${first ? `, and ${first.name} on ${fmtDate(S, first.mat)} is the date to watch` : ''}. If you own the company, start before the lenders do. If you own its debt, read the documents report first.` : f.pd > .05 ? 'If you hold the debt, read the documents report before the borrower’s counsel does. If you hold the shares, the capital structure report shows how much value has to go before they do.' : 'The lenders are being paid to wait and nothing suggests that they will wait in vain. The yield is the whole of the reward.' };
}
function capstack(S, { co: id, drawn }) {
  const C = M.capTable(S, id, { drawn }), co = S.cos[id]; need(C); if (!C.rows.length || C.debt < .5) refuse(`${co.name} has no debt. The recovery on nothing is generally satisfactory.`);
  const show = C.curve.series.slice(0, 6), hold = C.rows.flatMap((r) => r.holders.map((h) => ({ tranche: r.name, name: h.name, face: h.face, pct: h.pct,
            block: h.id === 'ST' ? '' : `${h.you ? 'Yours. ' : ''}${r.kind === 'DIP' ? (h.pct > .5 ? 'Majority' : '') : h.pct >= 2 / 3 ? 'Carries its class' : h.pct > 1 / 3 ? 'Blocks its class' : ''}`.trim() }))).filter((h) => h.pct > .08), F2 = C.rows.find((r) => r.id === C.now.fulcrum), X = offerOut(S, co), tr = F2?.kind === 'RCF' ? null : F2,
    brk = C.breaks.map((b) => ({ ...b, now: C.now.rec[b.id], px: C.rows.find((r) => r.id === b.id)?.px, edge: (C.now.rec[b.id] ?? 1) - (C.rows.find((r) => r.id === b.id)?.px ?? 1) }));
  return { title: `${co.name}: capital structure and recovery`,
      summary: `${C.msg} ${X ? `${an(X.kind)} is out for signatures until ${fmtDate(S, X.exp)} and would redraw this.` : ''} Debt of ${money(C.debt)} sits ahead of ${money(C.mcap)} of shares. ${F2 ? `Buying the ${F2.name} at ${cents(F2.px)} creates the business at ${F2.create == null ? 'a price nobody can express as a multiple' : `${mult(F2.create)} EBITDA`}.` : 'With value covering every tranche, the bonds are a yield question and the shares are the argument.'}`,
    kpis: [kpi('Enterprise value', money(C.ev), C.ebitda > 0 ? `${mult(C.ev / C.ebitda)} EBITDA` : null), kpi('Debt', money(C.debt), C.lev == null ? null : `${mult(C.lev)} EBITDA`),
        kpi('Debt / value', pct(C.debt / Math.max(C.ev + C.cash + C.inv, 1e-9), 0), null, C.debt > C.ev ? 'down' : null),
        kpi('Value breaks in', C.fulcrum ? C.fulcrum.name : 'The shares', C.fulcrum ? `recovers ${pct(C.fulcrum.rec, 0)}` : null), kpi('Liquidity', money(C.liquidity)),
        kpi('Left for shareholders', money(C.now.equity), `trades at ${money(C.mcap)}`)],
    sections: [table('The stack, senior first', tranche(C.court).concat('create|Created at|mult|hide'), C.rows,
          { note: `“Through” is cumulative debt over EBITDA. ${C.court ? '“Recovery priced in” is what today’s trading price assumes each tranche will get.' : '“If it defaults” is the recovery the market prices in, at the lower value a default would bring.'} “Created at” is the multiple a buyer pays for the business by buying everything down to that tranche at today’s prices, net of cash.` }),
        line('Recovery at each enterprise value', C.curve.x, show.map((s) => ({ name: s.name, y: s.y })),
          { xf: 'money', yf: 'pct', numx: true, vrefs: [{ x: C.ev, label: 'Market' }], note: C.court ? 'After the fees and new bills of the case, which come first. The court may settle on a different value from the market’s.' : 'After 5% of value goes to the professionals, who are first in every waterfall.' }),
      { title: 'Who gets the money', kind: 'stack', x: C.curve.x, series: [...show.map((s) => ({ name: s.name, y: s.v })), { name: 'Shareholders', y: C.curve.equity }], xf: 'money',
          yf: 'money', marker: { x: C.ev, label: 'Market' } }, table('Where value breaks',
          ['name|Tranche', 'px|Price|cents|sub', 'now|Recovery today|pct|main', 'edge|Recovery less price|spct|sub', 'xStarts|In the money at|mult|sub', 'xFull|Whole at|mult|hide'], brk,
          { note: C.court ? 'What each tranche is owed out of the business at today’s market value, by the case’s own arithmetic. A price below it is the discount for time, fees and argument.' : 'Recovery if the company were restructured at today’s value. A price well above it is a bet that it will not be.' }),
        table('Who holds it', ['tranche|Tranche|text|sub', 'name|Holder|text|title', 'face|Face|money|sub', 'pct|Share|pct|main', 'block|Weight|text|sub'], hold,
          { empty: 'Widely scattered. Organising them will take a lawyer and a list.', note: 'A class accepts a plan by two thirds in amount and more than half in number of those voting, so anyone with over a third can refuse for all of it. The court can still confirm over a refusal, on conditions.' })],
    act: tr ? `Over a third of the ${tr.name} blocks its class and costs about ${money(tr.face / 3 * tr.px)} at today’s price; two thirds, about ${money(tr.face * 2 / 3 * tr.px)}, goes most of the way to carrying it.${C.court ? '' : ' Until the company restructures it is only a bond, and a cheap one for a reason.'}` : F2 ? 'Value breaks in the revolver, whose commitments do not trade. The way in is a new loan or the next tranche down.' : C.court ? 'With the creditors covered, delay costs the shareholders and nobody else. Watch who asks for time.' : 'Nothing here gives a creditor control. If you want the company, the price is on the share page.' };
}

// ---------- documents ----------
// What the flags in Debt.docs mean, in words. `good` is from the lender's chair: true protects the lender.
const BASKET = (k) => (d, e) => ({ v: `${num(d[k], 2)}× EBITDA${e > 0 ? `, ${money(d[k] * e)}` : ''}`, good: d[k] < .5 ? true : d[k] > 1.1 ? false : null });
const CLAUSES = [
  ['Votes needed', (d) => ({ v: `More than ${pct(d.thr, 0)}`, good: null }), 'Required Lenders can amend anything that is not a sacred right.'],
  ['Pro rata sharing', (d) => ({ v: d.prs === 'aff' ? 'Each affected lender' : 'A simple majority', good: d.prs === 'aff' }), 'Who must agree before some lenders are paid ahead of others.'],
  ['Repurchases', (d) => ({ v: { none: 'No exception', dutch: 'Dutch auction, open to all', open: '“Open market purchases”', purchase: 'Any purchase' }[d.buy] || 'Silent',
          good: d.buy === 'none' || d.buy === 'dutch' ? true : d.buy === 'purchase' ? false : null }), 'The exception through which a private exchange is driven.'],
  ['Subordinating the lien', (d) => ({ v: d.antiSub ? 'Each affected lender' : 'Not protected', good: !!d.antiSub }), 'Whether new debt can be put ahead of this debt by majority vote.'],
  ['Moving the brands', (d) => ({ v: d.jc ? 'Blocked' : 'Permitted', good: !!d.jc }), 'Whether valuable intellectual property may leave for a subsidiary the lenders cannot reach.'],
  ['Releasing guarantors', (d) => ({ v: d.chewy ? 'Blocked' : 'By selling a sliver', good: !!d.chewy }),
      'Whether a subsidiary stops guaranteeing the debt once it is no longer wholly owned.'],
  ['Second claims', (d) => ({ v: d.dd ? 'Must be subordinated' : 'May rank equally', good: !!d.dd }),
      'Whether a new lender may claim twice: once directly, once through an intercompany loan.'],
  ['Unrestricted subsidiaries', BASKET('unsub'), 'Value that may be invested outside the lenders’ reach.'],
    ['Debt at non-guarantors', BASKET('nong'), 'Debt that may be raised where these lenders have no claim.'], ['More debt alongside', BASKET('incr'), 'New debt allowed to share the same security.'],
    ['Payments to shareholders', BASKET('rp'), 'Dividends and buybacks allowed while the debt is outstanding.'],
  ['Change of control', (d) => ({ v: d.port ? 'Portable' : 'Repaid, or put at 101', good: !d.port }), 'Whether the debt survives a takeover. Portable debt is a gift to the buyer.'],
  ['Maintenance test', (d) => (d.cov?.max ? { v: `${mult(d.cov.max)}${d.cov.spring ? ', once a third is drawn' : ', every quarter'}`, good: !d.cov.spring } : { v: 'None', good: false }),
      'The only covenant that rings by itself.'],
];
// One column per document and not per tranche: a revolver and the term loans beside it share a credit agreement and vote together.
function documents(S, { co: id }) {
  const co = S.cos[id], court = inCourt(co), X = offerOut(S, co), base = Object.fromEntries((LMT.docRead?.(S, co) || []).map((c) => [c.id, c.ebitda])), e0 = eyes(S, co).ebitda, eOf = (c) => base[c.id] ?? e0, ds = LMT.classesOf(S, co).slice(0, 6);
  if (!ds.length) refuse(`${co.name} has no lenders, and therefore no documents worth stealing.`); const lead = ds.find((c) => !c.silo && !c.ds.some((D) => D.kind === 'DIP')) || ds[0], d = lead.docs, e = eOf(lead), sc = Q.docScore(lead), the = lead.doc || lead.name;
  const rows = CLAUSES.map(([k, f, why]) => { const r = { k, why }; for (const D of ds) { const x = D.docs?.stripped && k !== 'Votes needed' ? { v: 'Deleted',
            good: false } : f(D.docs || {}, eOf(D)); r[D.id] = x.v; } return r; }), read = CLAUSES.map(([k, f]) => ({ k, ...(d.stripped && k !== 'Votes needed' ? { v: 'Deleted', good: false } : f(d, e)) })), gaps = read.filter((r) => r.good === false),
    locks = read.filter((r) => r.good === true), votes = lead.w, T = lead.tot || 1,
    hs = Object.keys(votes).filter((k) => k !== 'ST').map((k) => [k, votes[k] / T]).sort((a, b) => b[1] - a[1]); let need = 0, acc = 0;
  for (const [, s] of hs) { need++; acc += s; if (acc > d.thr) break; }
  const can = (LMT.docCheck?.(S, co) || []).map((x) => ({ name: x.name, status: { barred: 'Barred', contested: 'Contested', open: 'Open' }[x.status] || x.status, capacity: x.capacity,
          merit: x.merit, why: x.reasons?.[0] || '' })), open = can.filter((x) => x.status !== 'Barred'),
    [held, paper] = ds.map((c) => [sum(Object.keys(c.w), (k) => (root(S, k) === 'P' ? c.w[k] : 0)) / (c.tot || 1), c]).sort((a, b) => b[0] - a[0])[0], ip = co.ip.name, lock = !d.jc && ds.find((c) => c !== lead && c.loan && !c.silo && c.docs.jc && !c.docs.stripped), IP = /^the /i.test(ip) ? 'T' + ip.slice(1) : `The ${ip}`;
  const plain = [d.stripped ? 'The covenants have been deleted by exit consent. What is left is a promise to pay and an address.' : gaps.length > locks.length ? `The borrower’s counsel had the better day. ${s1(gaps.length, 'clause')} of ${CLAUSES.length} favour the company.` : `The lenders’ counsel stayed awake. ${s1(locks.length, 'clause')} of ${CLAUSES.length} favour the lenders.`,
    ...(court ? ['The filing has overtaken most of this. Assets leave and liens move by order of the court, whatever the baskets say.', 'What the lenders agreed among themselves still binds them: who ranks first, who may object, and who must turn money over.'] : [
      !d.stripped && (!d.jc || d.unsub > 1) && `Assets can leave. ${d.jc ? 'The brands may not be moved, but' : lock ? `${IP} could go under these terms but not under the ${lock.inl || lock.name}, and` : `${IP} may be moved, and`} up to ${num(d.unsub, 2)}× EBITDA may be invested in subsidiaries outside the lenders’ reach.`,
      !d.stripped && !d.antiSub && (d.prs === 'req' || d.buy === 'purchase' || d.buy === 'open') && 'A majority can put new debt ahead of the minority and exchange its own holdings upward on the way. This is called an uptier, among other things.',
      !d.stripped && d.antiSub && d.prs === 'aff' && 'Priming the minority needs the minority’s consent, which it tends to withhold.',
      !d.stripped && !d.dd && 'Nothing stops a new lender from collecting twice through an intercompany claim.',
      d.port && 'The debt follows the company through a takeover. A buyer inherits these terms and need not refinance.'])];
  return { title: `${co.name}: what the documents say`,
      summary: `${court ? `${co.name} is in chapter 11, so these documents now decide who has a claim and against what, and not who can be primed out of court.` : X ? `${an(X.kind)} is out for signatures until ${fmtDate(S, X.exp)}.` : ''} The ${the} scores ${num(sc, 1)} out of ten for looseness, where ten means the borrower typed it. ${gaps.length ? `The gaps that matter: ${list(gaps.slice(0, 4).map((g) => low(g.k)))}.` : 'There are no obvious gaps, which will disappoint several law firms.'} ${acc > d.thr ? `${need === 1 ? `${hs[0][0] === 'P' ? 'You' : nameOf(S, hs[0][0])} alone` : `The ${need} largest named holders`} can amend it.` : 'No group of named funds can amend it without the dispersed holders.'} ${open.length ? `${s1(open.length, 'route')} to a liability-management deal ${open.length === 1 ? 'is' : 'are'} not barred.` : can.length ? 'Every route to a liability-management deal is barred as drafted.' : ''}`,
    kpis: [kpi('Looseness', `${num(sc, 1)} / 10`, lead.name, sc > 6 ? 'down' : sc < 4 ? 'up' : 'mut'), kpi('Clauses favouring lenders', `${locks.length} of ${CLAUSES.length}`),
        kpi('Votes to amend', pct(d.thr, 0), acc > d.thr ? s1(need, 'holder') : 'dispersed'),
        kpi('Can leave the group', court ? 'By order only' : d.stripped ? 'Anything' : e > 0 ? money(d.unsub * e) : 'n/a', court ? null : `${num(d.unsub, 2)}× EBITDA`),
        kpi('Deals not barred', can.length ? `${open.length} of ${can.length}` : 'n/a')],
    sections: [text('In plain English', ...plain), table('Clause by clause', ['k|Clause', ...ds.map((D) => `${D.id}|${D.name}`)], rows,
          { grid: true, note: court ? '' : `A basket is the greater of a fixed amount, set when the document was signed, and a multiple of EBITDA with its add-backs. The ${the} works it out on ${money(e)}. The business makes ${money(e0)}.` }),
        table('What could be done with them', ['name|Transaction', 'status|Status|text|main', 'capacity|Room|money|sub', 'merit|Odds a court objects|pct|sub', 'why|Reading|text|sub'], can,
          { empty: court ? 'Nothing out of court. In chapter 11 it is done by plan or by order, under the Code’s rules on voting and not the agreement’s.' : 'Nobody has asked counsel yet.' }), table(`Who votes under the ${the}`, ['name|Holder', 'pct|Share|pct|main', 'v|Commitment|money|sub', 'note|Position|text|sub'],
          hs.slice(0, 8).map(([k, s]) => ({ name: nameOf(S, k), pct: s, v: votes[k],
              note: [k !== 'P' && root(S, k) === 'P' && 'Yours', s > d.thr ? 'Decides alone' : s >= 1 - d.thr ? 'Blocks alone' : ''].filter(Boolean).join('. ') })), { empty: 'Nobody large enough to name.', note: lead.aff > 1e-6 ? 'Paper held by the company or its owner is not counted. It may be owned but not voted.' : '' }),
        table('What the clauses mean', ['k|Clause', 'why|In practice|text|main'], rows)],
    act: court ? (held > .01 ? `You hold ${pct(held, 0)} of the ${paper.inl || paper.name}, so you have a vote on any plan. The court page is where it counts.` : 'If you want a say in this, buy a claim. The capital structure report has the prices.')
      : controls(S, 'P', id) ? (open.length ? `You run the borrower. ${open[0].name} is the first route not barred: preview it on the liability-management page, and count the votes before the lenders do.` : 'You run the borrower, and the drafting leaves you only the ordinary routes: refinance, repay or ask nicely.')
      : held > .01 ? `You hold ${pct(held, 0)} of the ${paper.inl || paper.name}. ${X ? (X.mine ? 'The offer is yours to sign or refuse. Read it before the crowd does.' : 'The offer is not addressed to you, so check what it does to the ranking above yours.') : held > paper.docs.thr ? 'Nothing that needs a vote happens without yours.' : open.length ? 'Join the group that can amend it, or expect to be amended.' : 'The drafting is on your side, which is a reason not to sell to someone who has read it.'}`
      : open.length ? `Whoever buys this debt should buy enough to be in the room. ${open.length === 1 ? 'One route' : `${num(open.length)} routes`} round these terms ${open.length === 1 ? 'is' : 'are'} still open, and they favour the lenders who are asked first.` : 'A buyer of this debt gets paper that is hard to take apart. Check that the price has not noticed.' };
}

// ---------- valuation ----------
const PEER = ['name|Company', 'mcap|Market value|money|sub', 'evx|EV / EBITDA|mult|main', 'evs|EV / revenue|mult|hide', 'pe|P/E|mult|sub', 'growth|Growth|pct|sub', 'margin|Margin|pct|hide',
    'lev|Debt / EBITDA|mult|hide', 'fcfy|FCF yield|pct|hide', 'divy|Yield|pct|hide'];
const PREC = ['name|Target', 'by|Buyer|text|sub', 'd|Closed|my|sub', 'ev|Enterprise value|money|sub', 'premium|Premium|pct|hide', 'evx|EV / EBITDA|mult|main'];
function compsReport(S, { co: id }) {
  const C = need(M.comps(S, id)), co = S.cos[id], pts = [C.self, ...C.peers].filter((r) => r.growth != null && r.evx > 0 && r.evx < 60).map((r) => ({ x: r.growth, y: r.evx, id: r.id,
          label: r.name, show: r.id === id, c: r.id === id ? 1 : 0 }));
  return { title: `${co.name}: comparable companies`,
      summary: `${C.msg} ${C.value == null ? '' : C.value < .005 ? 'On peer multiples nothing is left for the shares once the creditors are paid.' : `On peer multiples the shares are worth about ${fpx(C.value)}, ${spct(C.upside, 0)} from the market.`} ${C.precedentStats ? `Buyers in this industry have paid ${mult(C.precedentStats.mid)} for control.` : 'Nobody has bought anything like it lately.'}${C.wide ? ' The industry is too small for a proper peer group, so the sector had to do.' : ''}${inCourt(co) ? ' It is in chapter 11, so any value goes to the creditors first.' : ''}`,
    kpis: [kpi('EV / EBITDA', C.stats[0].co == null ? 'n/a' : mult(C.stats[0].co), C.stats[0].mid ? `median ${mult(C.stats[0].mid)}` : null),
        kpi('Implied value', C.value == null ? 'n/a' : fpx(C.value), C.upside == null ? null : spct(C.upside, 0), dir(C.upside)),
        kpi('Growth rank', C.stats[3].rank == null ? 'n/a' : pct(C.stats[3].rank, 0), 'percentile'),
        kpi('Margin rank', C.stats[4].rank == null ? 'n/a' : pct(C.stats[4].rank, 0), 'percentile'), kpi('Peers', num(C.peers.length))],
    sections: [table('Implied value per share', ['label|Method', 'lo|Low quartile|px|sub', 'mid|Median|px|main', 'hi|High quartile|px|sub', 'up|Against price|spct|sub'],
          C.implied.map((x) => ({ ...x, up: x.mid / co.px - 1 })), { empty: 'No multiple here is worth applying.' }), pts.length > 3 && { title: 'Growth against multiple', kind: 'scatter', pts, xf: 'pct', yf: 'mult', xl: 'Revenue growth',
          yl: 'EV / EBITDA' }, table('Peers', PEER, [C.self, ...C.peers], { link: 'id', grid: true }),
        table('Where it ranks', ['label|Measure', 'co|Company|text|main', 'lo|Low quartile|text|hide', 'mid|Median|text|sub', 'hi|High quartile|text|hide', 'rank|Percentile|pct|sub'],
          C.stats.map((s) => { const f = (v) => (v == null ? 'n/a' : (s.fmt === 'pct' ? pct : mult)(v));
            return { label: s.label, co: f(s.co), lo: f(s.lo), mid: f(s.mid), hi: f(s.hi), rank: s.rank }; })),
        table('Precedent deals', PREC, C.precedents, { empty: 'No completed deals on record in this corner of the market.' })],
    act: C.upside == null ? 'With nothing to compare, the cash-flow report will have to carry the argument.' : inCourt(co) ? 'Peer multiples say what the business might fetch. The capital structure report says who would get it.' : C.upside > .2 ? 'A gap to the peers closes when somebody closes it: a buyer, an activist or a better quarter. The ownership report says how open the company is to the first two.' : C.upside < -.2 ? `Shares priced above their peers are worth more as currency than as an investment.${controls(S, 'P', id) ? ' Yours could pay for something.' : ' Expect the company to notice.'}` : 'It is priced like its neighbours. The case for owning it has to come from somewhere else.' };
}
function breakupReport(S, { co: id, premium }) {
  const R = need(M.breakup(S, id, { premium })), co = S.cos[id]; return { title: `${co.name}: break-up analysis`,
      summary: `${R.msg} ${R.single ? '' : `Selling everything raises ${money(R.gross)} before ${money(R.tax)} of tax; spinning the divisions off avoids the tax and the premium both.`} ${R.stranded > 1 ? `Head office would leave behind ${money(R.stranded)} of costs that no longer belong to anybody.` : ''}`,
    kpis: [kpi('Share price', fpx(co.px)), kpi('Sold in pieces', fpx(R.perShare), spct(R.upside, 0), dir(R.upside)),
        kpi('Spun off', fpx(R.spin.perShare), spct(R.spin.upside, 0), dir(R.spin.upside)), kpi('Discount to parts', pct(R.discount, 0)), kpi('Tax on a sale', money(R.tax))],
    sections: [falls('From divisions to shareholders', R.steps), table('The parts',
          ['name|Division', 'indName|Industry|text|hide', 'ebitda|EBITDA|money|sub', 'mult|Multiple|mult|sub', 'mv|Market value|money|main', 'bid|With premium|money|hide',
            'book|Tax basis|money|hide', 'tax|Tax if sold|money|sub', 'pct|Share|pct|hide'], R.parts),
        table('Two ways to do it', ['k|Item', 'sale|Sell the parts|text|main', 'spin|Spin them off|text|sub'],
          [{ k: 'Per share', sale: fpx(R.perShare), spin: fpx(R.spin.perShare) }, { k: 'Against the price', sale: spct(R.upside, 0), spin: spct(R.spin.upside, 0) },
            { k: 'Tax', sale: money(R.tax), spin: 'None, if done properly' }, { k: 'Bidders’ premium', sale: pct(R.premium, 0), spin: 'None' },
            { k: 'Cash arrives', sale: 'At closing', spin: 'When holders sell' }]), text('How to read it',
          `Divisions are valued as separate businesses at today’s industry multiples, adjusted for size, growth and quality. The buyer’s premium follows the credit market: lenders set prices, bankers announce them. Each division’s tax basis is its share of book value.`)],
    act: inCourt(co) ? `In chapter 11 ${R.single ? 'the business is' : 'the divisions are'} sold on a motion to the court, and the creditors are paid first.` : R.single ? 'Nothing to break up. The buyout and comparables reports are the ones to read.' : R.bestUp > .15 ? (controls(S, 'P', id) ? `You control it, so the choice is yours: divisions are sold and spun off from its page in the empire.${debtsOf(S, co).some((x) => x.rank < 40 && x.face > .5) ? ' The secured lenders may have first call on what a sale brings in.' : ''}` : `It is worth ${spct(R.bestUp, 0)} in pieces only to someone who can make it happen. That takes a stake, a letter to the board and possibly a vote.`) : R.bestUp > 0 ? 'The gap is real, and too small for the year and the argument it would take. Leave it whole.' : 'Leave it whole. If anything, it should be buying.' };
}
function breakupScreen(S, { n }) {
  const all = M.breakupCandidates(S, 999), R = all.slice(0, n), good = all.filter((r) => r.upside > .15), free = R.find((r) => !r.ctrl); return { title: 'Break-up candidates',
      summary: `${s1(good.length, 'listed company', 'listed companies')} would be worth at least 15% more in pieces after tax, bankers and the head office. ${R[0] ? `${R[0].name} leads at ${spct(R[0].upside, 0)}, by ${R[0].best === 'Sell' ? 'selling the pieces' : 'spinning them off'}.` : ''} ${R.filter((r) => r.ctrl).length > 2 ? 'Several already have an owner who knows this.' : 'Few have an owner in the way.'}`,
    kpis: [kpi('Worth more apart', num(good.length)), kpi('Widest gap', R[0] ? spct(R[0].upside, 0) : 'n/a', R[0]?.name),
        kpi('Better spun than sold', num(all.filter((r) => r.best === 'Spin off').length), `of ${num(all.length)} with divisions`)],
    sections: [bar('Upside in pieces', R.slice(0, 12).map((r) => r.name), [{ name: 'Upside', v: R.slice(0, 12).map((r) => r.upside) }], { horiz: true, yf: 'pct' }),
        table('Ranked', ['name|Company', 'segs|Parts|num|hide', 'px|Price|px|sub', 'sale|Sold|px|hide', 'spin|Spun off|px|hide', 'best|Better route|text|sub', 'upside|Upside|spct|main',
            'mcap|Market value|money|sub', 'ctrl|Controlled by|text|hide'], R, { link: 'id' })],
    act: free ? `The gap belongs to whoever has the votes. ${free.name} is the widest with nobody in control, and its ownership report says what control would take.` : 'All of these have owners already. Buying the owner’s stake is the only way in.' };
}
function lboReport(S, a) {
  const R = need(M.lbo(S, a.co, { entryPremium: a.premium, lev: a.lev || null, exitYear: a.years, exitMultiple: a.exit || null, costSave: a.save })), co = S.cos[a.co], E = R.entry,
    up20 = R.maxPrice[1];
  return { title: `${co.name}: buyout model`,
      summary: `${R.msg} Lenders put up ${mult(E.lev)} EBITDA and the sponsor ${pct(E.equityPct, 0)} of the price. To earn 20% a year a buyer can pay ${fpx(up20.px)}, ${spct(up20.premium, 0)} against the market. ${R.warn[0] || 'Nothing in the model breaks, which is what models are for.'}`,
    kpis: [kpi('Return a year', R.irr == null ? 'n/a' : pct(R.irr), `${mult(R.moic)} the money`, R.irr > .18 ? 'up' : R.irr < .08 ? 'down' : 'mut'),
        kpi('Price', fpx(R.assumptions.px), spct(R.assumptions.premium, 0)), kpi('Entry multiple', mult(E.mult), `exit ${mult(R.exit.mult)}`), kpi('Sponsor equity', money(R.sponsor)),
        kpi('Leverage', mult(E.lev), `falls to ${mult(R.exit.lev)}`), kpi('Price for 20%', fpx(up20.px), spct(up20.premium, 0), dir(up20.premium))],
    sections: [falls('Where the gain comes from', [{ label: 'Equity in', v: R.sponsor, total: true }, ...R.attribution.map((x) => ({ label: x.label, v: x.value })),
            { label: 'Equity out', v: R.exit.equity, total: true }]), table('Uses', ['label|Item', 'amt|Amount|money|main'], R.uses),
        table('Sources', ['label|Item', 'x|EBITDA|mult|sub', 'allIn|All-in cost|pct|sub', 'amt|Amount|money|main'], R.sources,
          { note: R.financeable ? 'Priced by the leveraged finance desk on today’s market.' : `The desk will not underwrite this: ${low(R.why || 'no reason given.')}` }),
      line('Debt and EBITDA', R.schedule.map((r) => r.label), [{ name: 'Debt', y: R.schedule.map((r) => r.debt) }, { name: 'EBITDA', y: R.schedule.map((r) => r.ebitda) }],
          { yf: 'money', zero: true }), table('Year by year', ['label|Year', 'rev|Revenue|money', 'ebitda|EBITDA|money', 'int|Interest|money', 'tax|Tax|money',
            'capex|Capital spending|money', 'fcf|Free cash flow|money', 'paid|Debt repaid|money', 'debt|Debt|money', 'lev|Leverage|mult|main', 'cov|Cover|mult'],
          R.schedule.map((r) => ({ ...r, cov: r.cov > 98 ? null : r.cov })), { grid: true, ...(R.assumptions.listing > 0 ? { note: `From closing it stops paying for being listed, about ${money(R.assumptions.listing)} a year. That is counted.` } : {}) }), ...R.sens.map((g) => grid(g, { mid: .15 })),
        table('What you can afford to pay', ['irr|For a return of|pct', 'px|Price|px|main', 'premium|Premium|spct|sub'], R.maxPrice)],
    act: !R.financeable ? 'Without the debt this is a purchase and not a buyout. Lower the leverage above until the desk agrees, or wait for a better credit market.' : up20.premium >= .3 ? `There is room to be outbid: 20% a year survives any price up to ${fpx(up20.px)}. Do not mention the figure to the board.` : up20.premium > .05 ? `Bid under ${fpx(up20.px)} and be ready to walk at it. A board used to premiums of 30% may help you decide.` : 'At any price a board would accept, this earns less than buyout money expects. It needs cost savings, a cheaper day or a different buyer.' };
}
function lboScreen(S, { premium, n }) {
  const all = M.lboCandidates(S, 999, { entryPremium: premium }), R = all.slice(0, n), ok = all.filter((r) => r.irr >= .15), room = R.find((r) => r.prem20 >= .2);
  return { title: 'Buyout candidates',
      summary: `At a ${pct(premium, 0)} premium, on as much debt as lenders will write today and an exit at today’s multiple, ${s1(ok.length, 'listed company', 'listed companies')} return${ok.length === 1 ? 's' : ''} 15% a year or better. ${R[0] ? `${R[0].name} leads at ${pct(R[0].irr)}. A buyer needing 20% could pay ${fpx(R[0].px20)} for it.` : 'The lenders are not in the mood.'} ${S.mac.cr > 1.6 ? 'Credit is dear, so most of the return has to come from the business. It is an old-fashioned idea.' : 'Credit is available, so some of the return comes from other people.'}`,
    kpis: [kpi('Above 15% a year', num(ok.length)), kpi('Best return', R[0] ? pct(R[0].irr) : 'n/a', R[0]?.name),
        kpi('Median leverage', R.length ? mult(median(R.map((r) => r.lev))) : 'n/a'), kpi('Credit spreads', mult(S.mac.cr, 2), 'normal is 1.00×')],
    sections: [table('Ranked by return', ['name|Company', 'ev|Entry value|money|sub', 'mult|Entry multiple|mult|sub', 'lev|Leverage|mult|sub', 'equity|Equity cheque|money|hide',
            'cov|Cover|mult|hide', 'moic|Money multiple|mult|hide', 'irr|Return a year|pct|main', 'px20|Price for 20%|px|hide', 'prem20|Premium for 20%|spct|hide'], R,
          { link: 'id', empty: 'No deal can be financed today. Cash buyers may apply in person.' }),
        R.length > 3 && { title: 'Return against price paid', kind: 'scatter', pts: R.map((r, i) => ({ x: r.mult, y: r.irr, id: r.id, label: r.name, show: i < 4 })), xf: 'mult', yf: 'pct',
          xl: 'Entry EV / EBITDA', yl: 'Return a year' },
        text('Assumptions',
          'Five-year hold. All spare cash repays debt. Growth fades from the recent rate to the industry trend and margins stay where they are. The exit multiple is the one the market pays now, not the one just paid, which removes the usual source of optimism.')],
    act: !R.length ? 'Come back when spreads are tighter. The same companies will be here, at other prices.' : room ? `${room.name} still earns 20% a year at a ${pct(room.prem20, 0)} premium, so it is the first to run through the full buyout model.` : 'None of them earns 20% a year at a premium a board would take seriously. Look for cost savings the model has not been given, or wait for a cheaper day.' };
}
function mergerReport(S, a) {
  if (a.acq === a.tgt) refuse('Choose two different companies. The accretion from buying yourself is nil.');
  const mix = a.cash == null && a.debt == null ? {} : { cashPct: a.cash ?? 0, debtPct: a.debt ?? 0 },
    R = need(M.merger(S, a.acq, a.tgt, { premium: a.premium, ...mix, ...(a.syn == null ? {} : { synergies: a.syn }) })), A = S.cos[a.acq], B = S.cos[a.tgt], y = R.years, H = R.antitrust;
  return { title: `${A.name} buys ${B.name}`,
      summary: `${R.msg} ${A.name} would pay ${money(R.eqv)}, a ${pct(R.premium, 0)} premium, ${list([R.mix.cash > .01 && `${pct(R.mix.cash, 0)} in cash`, R.mix.debt > .01 && `${pct(R.mix.debt, 0)} borrowed`, R.mix.stock > .01 && `${pct(R.mix.stock, 0)} in shares`].filter(Boolean))}. Leverage goes from ${mult(R.leverage.before)} to ${mult(R.leverage.after)}. ${R.value.toAcquirer >= 0 ? `After the premium, the fees and the cost of running both together, ${poss(A.name)} holders come out ${money(R.value.toAcquirer)} ahead.` : `After the premium, the fees and the cost of running both together, ${poss(A.name)} holders come out ${money(-R.value.toAcquirer)} behind.`}${R.warn[0] ? ` ${R.warn[0]}` : ''}`,
    kpis: [kpi('Earnings per share, year 1', y[0].acc == null ? 'n/m' : spct(y[0].acc), null, dir(y[0].acc)), kpi('Year 3', y[2].acc == null ? 'n/m' : spct(y[2].acc), null, dir(y[2].acc)),
        kpi('Savings to break even', money(y[1].breakeven), `assumed ${money(R.synergies)}`), kpi('Debt / EBITDA', mult(R.leverage.after), `was ${mult(R.leverage.before)}`),
        kpi('Sellers would own', pct(R.ownership.b, 0)), kpi('Goodwill', money(R.goodwill))],
    sections: [table('Earnings per share', ['label|Year', 'niA|Buyer’s earnings|money|hide', 'niB|Target’s earnings|money|hide', 'syn|Savings|money|sub', 'int|New interest|money|sub',
            'amort|Write-down|money|hide', 'eps0|Alone|px|sub', 'eps1|Together|px|sub', 'acc|Change|spct|main'], y),
        table('Who brings what', ['label|Measure', 'a|Buyer|money|sub', 'b|Target|money|sub', 'pctB|Target’s share|pct|main'],
          [...R.contribution, { label: 'Ownership after the deal', a: null, b: null, pctB: R.ownership.b }],
          { note: 'If the target brings more earnings than it receives shares, its holders should ask why.' }),
        bar('Savings needed to break even', y.map((r) => r.label), [{ name: 'Needed', v: y.map((r) => r.breakeven) }, { name: 'Assumed', v: y.map((r) => r.syn) }], { yf: 'money' }),
        falls('Is it worth it, for the buyer?', [{ label: 'Savings, capitalised', v: R.value.synergies }, { label: 'Head office and discount', v: R.value.overhead }, { label: 'Premium', v: -R.value.premium }, { label: 'Fees and refinancing', v: -R.value.fees },
            ...(R.ownership.b > 1e-6 ? [{ label: 'Share borne by the sellers', v: R.value.toAcquirer - (R.value.synergies + R.value.overhead - R.value.premium - R.value.fees) }] : []), { label: 'Value to the buyer', v: R.value.toAcquirer, total: true }],
          { note: 'Head office and discount: every extra division costs 1.2% of revenue to supervise, and the market pays less for a mixture. Divisions in the same industry merge and cost nothing.' }),
      H && table('Antitrust', ['k|Item', 'v|Reading|text|main'], [{ k: 'Market', v: H.name || 'No overlap' }, { k: 'Concentration index', v: `${num(H.hhi0)} to ${num(H.hhi1)}` },
            { k: 'Change', v: num(H.delta) }, { k: 'Combined share', v: pct(H.share) }, { k: 'Odds of a second request', v: pct(H.second, 0) },
            { k: 'Odds of a challenge', v: pct(H.block, 0) }]), text('Small print', ...R.warn,
          `${R.synergies > 0 ? 'The savings are your assumption, phased over three years: a third, three quarters, all. The deal does not deliver them by itself.' : 'No savings are assumed, because the deal does not deliver any by itself.'} ${R.called > .5 ? `The change of control calls ${money(R.called)} of the target’s debt, which is refinanced on today’s terms. The rest keeps its coupons.` : 'The target’s debt keeps its coupons.'} Goodwill is written down at 1.6% a year, as the accounts will.`)],
    act: -R.value.overhead > R.value.premium + R.value.fees ? `No price mends this. ${A.name} would be running a business it is not in, and the cost of that is ${money(-R.value.overhead)}, more than the premium. Look for a target in an industry it already knows, or plan to spin the rest off.` : R.value.toAcquirer >= 0 ? 'Worth doing at this price if the savings are real. Every point of premium comes straight out of the last figure.' : `To be worth doing, the price has to fall or the savings have to be found. ${R.ownership.b > .001 ? 'Paying in shares passes part of the mistake to the sellers.' : A.px / Math.max(facts(S, A).eps, 1e-9) > 25 ? 'Its own shares are dear, so paying in them would hurt less.' : 'If you own the target, this is the deal to accept in cash.'}` };
}
function dcfReport(S, a) {
  const D = need(F.dcf?.(S, a.co, { scenario: a.scenario, g1: a.growth, wacc: a.wacc }), 'The cash-flow model'), co = S.cos[a.co], G = inCourt(co) ? null : F.impliedGrowth?.(S, a.co, { scenario: a.scenario });
  return { title: `${co.name}: discounted cash flow`,
      summary: `${D.msg} ${G?.ok ? G.msg : ''} The terminal value implies ${mult(D.tv.impliedMult)} EBITDA in year ten, against ${mult(D.tv.exitMult)} assumed by the other method. Scenario: ${low(D.scenario.name)}.`,
    kpis: [kpi('Value per share', fpx(D.perShare), spct(D.upside, 0), dir(D.upside)), kpi('Price', fpx(D.market)), kpi('Cost of capital', pct(D.wacc.wacc)),
        kpi('Enterprise value', money(D.ev), `market ${money(D.marketEV)}`), kpi('In the terminal value', pct(D.tv.share, 0)), kpi('Growth, year 1', pct(D.rows[0].g))],
    sections: [falls('From cash flows to shares', D.bridge.map((b) => ({ label: b.label, v: b.value, total: b.total }))),
        table('The range', ['label|Method', 'lo|Low|px|sub', 'mid|Middle|px|main', 'hi|High|px|sub'], D.field),
        ...D.sens.map((g) => grid({ ...g, rfmt: 'pct', cfmt: 'pct' }, { fmt: 'px', mid: D.market, note: `Coloured against the market price of ${fpx(D.market)}.` })),
        table('Ten years of cash', ['label|Year', 'rev|Revenue|money', 'g|Growth|pct', 'ebitda|EBITDA|money', 'margin|Margin|pct', 'tax|Tax|money', 'capex|Capital spending|money',
            'dnwc|Working capital|money', 'fcf|Free cash flow|money|main', 'pv|Present value|money'], D.rows, { grid: true }),
        table('Cost of capital', ['label|Input', 'v|Value|text|main'], D.wacc.rows.map((r) => ({ label: r.label, v: r.fmt === 'num' ? num(r.value, 2) : pct(r.value, 2) })))],
    act: inCourt(co) ? 'The equity value is what is left after claims of record. In chapter 11 the capital structure report is the better guide.' : G?.ok ? `The number to argue with is the ${pct(G.g1)} of growth in the price. If you expect more, buy. If you expect less, somebody will sell it to you later.` : 'No growth rate explains the price, so it is being set by something else: a bid, a scare or a crowd. Find out which.' };
}
function projection(S, a) {
  if (inCourt(S.cos[a.co])) refuse(`${S.cos[a.co].name} is in chapter 11. What happens next is settled by a plan and not by a forecast. The capital structure report shows who would get what.`);
  const P = need(F.projectCompany?.(S, a.co, { years: a.years, scenario: a.scenario }), 'The projection'), co = S.cos[a.co],
    MC = F.monteCarlo?.(S, a.co, { years: Math.min(a.years, 5), scenario: a.scenario, n: 600 }), G = F.scenarioGrid?.(S, a.co, { years: Math.min(a.years, 3) }), f = facts(S, co), z = P.y.at(-1);
  // measured from today's run rate, not from the forecaster's opening quarter
  const g = f.ebitda > 0 && z?.ebitda > 0 ? (z.ebitda / f.ebitda) ** (1 / P.y.length) - 1 : null, peak = Math.max(f.lev, ...P.q.slice(1).map((r) => r.lev));
  const bare = (l, t) => (l && t.startsWith(l) ? t.slice(l.length).replace(/^[:, ]+/, '') : t), gs = G?.ok ? [...G.rows].filter((x) => x.vs != null).sort(by((x) => -x.vs)) : [], hi0 = gs[0], lo0 = gs.at(-1), span = gs.length > 1 ? hi0.vs - lo0.vs : 0;
  return { title: `${co.name}: ${s1(a.years, 'year')} ahead`, summary: `${P.msg} ${MC?.ok ? MC.msg : ''} Assumes ${low(P.scenario.name)}: ${low(P.scenario.blurb)}`,
    kpis: [kpi('Price at the horizon', fpx(P.sum.px1), P.sum.irr == null ? null : `${spct(P.sum.irr)} a year`, dir(P.sum.px1 - co.px)),
        kpi('EBITDA growth', g == null ? 'n/m' : `${pct(g)} a year`, null, dir(g)), kpi('Peak leverage', peak > 90 ? 'n/m' : mult(peak)),
        kpi('Least cover', P.sum.minCov > 98 ? 'n/a' : mult(P.sum.minCov)), kpi('Market-implied default odds', pct(P.sum.pd), `over ${s1(P.y.length, 'year')}`, P.sum.pd > .15 ? 'down' : null), kpi('Cash generated', money(P.sum.cumFcf))],
    sections: [MC?.ok && fan('Share price: 600 futures', MC.px, { yf: 'px', refs: [{ y: co.px, label: 'Today' }] }), MC?.ok && fan('EBITDA', MC.ebitda, { yf: 'money' }),
        table('The central case', ['label|Year', 'rev|Revenue|money', 'ebitda|EBITDA|money', 'margin|Margin|pct', 'ni|Net income|money', 'eps|Per share|px', 'fcf|Free cash flow|money',
            'debt|Debt|money', 'lev|Leverage|mult|main', 'px|Share price|px'], P.y, { grid: true }),
        G?.ok && table('The same company in other economies', ['name|Scenario', 'px1|Price|px|main', 'vs|Against consensus|spct|sub', 'lev1|Leverage then|mult|sub',
            'pd|Market-implied default|pct|sub', 'minCov|Least cover|mult|hide'], [...G.rows].sort(by((r) => -r.px1)),
          { note: 'Market-implied odds are what lenders would charge for along that path. The 600 futures count what happens in them, exchanges out of court included, so the two will not agree. One is a price and the other a tally.' }),
        table('What to expect along the way', ['when|When', 't|What|text|main'], [...P.breaks.map((b) => ({ when: b.label, t: bare(b.label, b.why) })),
            ...P.notes.slice(0, 8).map((n) => ({ when: P.q[n.i]?.label || 'Now', t: bare(P.q[n.i]?.label, n.t) }))], { empty: 'Nothing breaks. The model is not licensed to worry beyond that.' })],
    act: P.breaks.length ? `The date to plan around is ${P.breaks[0].label}. ${controls(S, 'P', a.co) ? 'Raise the money or make the peace well before it, while you still have a choice of lenders.' : 'Whoever is long the shares by then is long the refinancing too.'}` : span > .6 ? `The price leans hard on the economy: ${hi0.name.toLowerCase()} is worth ${spct(hi0.vs, 0)} and ${lo0.name.toLowerCase()} ${spct(lo0.vs, 0)}. Hold it only with a view on which.` : 'The company matters more here than the economy does. The research report makes both sides of that argument.' };
}

// ---------- calendars ----------
// results are out before the open, so the day's own mark holds the answer
const reaction = (S, co, d) => { const i = co.pd.length - 1 - (S.day - d); return i > 0 && i < co.pd.length && co.pd[i - 1] > 0 ? co.pd[i] / co.pd[i - 1] - 1 : null; };
function calendar(S, { days, who }) {
  const P = S.ents.P.port, mine = new Set([...groupOf(S, 'P'), ...Object.keys(P.eq), ...Object.keys(P.debt).map((k) => S.debts[k]?.co)]),
    U = listed(S).filter((c) => who === 'all' || (who === 'mine' ? mine.has(c.id) : S.watch.includes(c.id) || mine.has(c.id)));
  const next = U.map((co) => { const f = facts(S, co), q = co.q, su = q.slice(-4).map(Q.surprise).filter((x) => x != null);
      return { id: co.id, name: co.name, d: nextReport(S, co), mcap: f.mcap, est: f.ebitda / 4, eps: f.eps / 4, last: su.at(-1) ?? null,
          beats: su.length ? `${su.filter((x) => x > 0).length} of ${su.length}` : 'n/a', avg: su.length ? sum(su, Math.abs) / su.length : null,
          mine: mine.has(co.id) ? (P.eq[co.id]?.q < 0 ? 'Short' : co.ctrl === 'P' ? 'Controlled' : P.eq[co.id] ? 'Held' : 'Debt held') : S.watch.includes(co.id) ? 'Watched' : '' }; }).filter((r) => r.d - S.day <= days).sort(by((r) => r.d * 1e7 - r.mcap)),
    recent = U.map((co) => { const z = co.q.at(-1); return z && S.day - z.d <= 25 ? { id: co.id, name: co.name, d: z.d, act: z.ebitda, est: z.est, sur: Q.surprise(z),
          move: reaction(S, co, z.d), mcap: cap(co) } : null; }).filter((r) => r && r.sur != null).sort(by((r) => -Math.abs(r.sur) * Math.sqrt(r.mcap)));
  const all = listed(S).map((c) => c.q.at(-1)).filter((z) => z && S.day - z.d <= DAYS_QTR).map(Q.surprise).filter((x) => x != null), beat = all.filter((x) => x > .01).length,
    miss = all.filter((x) => x < -.01).length, bins = [-Infinity, -.08, -.04, -.015, .015, .04, .08, Infinity],
    cats = ['Below −8%', '−8 to −4%', '−4 to −1.5%', 'In line', '1.5 to 4%', '4 to 8%', 'Above 8%'], ev = (EV.catalysts?.(S) || []).slice(0, 12),
    big = next.slice().sort(by((r) => -r.mcap))[0], sup = recent[0], held0 = next.find((x) => ['Held', 'Short'].includes(x.mine));
  return { title: 'Results calendar',
      summary: `${none(next.length, 'company', 'companies')} report${next.length === 1 ? 's' : ''} in the next ${s1(days, 'trading day')}${big ? `, ${big.name} the largest, on ${fmtDate(S, big.d)}` : ''}. ${all.length ? `Over the last quarter ${pct(beat / all.length, 0)} beat estimates and ${pct(miss / all.length, 0)} missed.` : 'Nobody has reported yet, so nobody has disappointed anyone.'} ${!all.length ? '' : sup ? `The surprise of the month was ${sup.name}, ${pct(Math.abs(sup.sur))} ${sup.sur > 0 ? 'above' : 'below'} consensus${sup.move != null ? `; the shares went ${sup.move >= 0 ? 'up' : 'down'} ${pct(Math.abs(sup.move))}` : ''}.` : 'Nobody has surprised anybody lately.'}`,
    kpis: [kpi('Reporting soon', num(next.length)), kpi('Beat last quarter', all.length ? pct(beat / all.length, 0) : 'n/a', null, 'up'),
        kpi('Missed', all.length ? pct(miss / all.length, 0) : 'n/a', null, 'down'), kpi('Typical surprise', all.length ? pct(median(all.map(Math.abs))) : 'n/a')],
    sections: [table('Coming up', ['name|Company', 'd|Date|date|main', 'est|EBITDA expected|money|sub', 'eps|Per share|px|hide', 'last|Last surprise|spct|sub', 'beats|Beats|text|sub',
            'avg|Usual surprise|pct|hide', 'mcap|Market value|money|hide', 'mine|Yours|text|sub'], next.slice(0, 80), { link: 'id', empty: 'Nobody in this group reports that soon.' }),
        table('Just reported', ['name|Company', 'd|Date|date|sub', 'act|EBITDA|money|hide', 'est|Expected|money|hide', 'sur|Surprise|spct|main', 'move|Shares|spct|sub'],
          recent.slice(0, 40), { link: 'id', empty: 'No results in the last five weeks.' }),
        all.length > 0 && bar('How the last quarter surprised', cats, [{ name: 'Companies', v: cats.map((_, i) => all.filter((x) => x >= bins[i] && x < bins[i + 1]).length) }], { yf: 'num' }),
        table('Other dates', ['name|Company', 'due|Date|date|main', 'what|Event|text|sub'], ev.map((e) => ({ id: e.co, name: e.name, due: e.due, what: 'Pivotal trial result' })),
          { link: 'id', empty: 'No trials pending.' })],
    act: held0 ? `You ${held0.mine === 'Short' ? 'are short of' : 'hold'} ${held0.name}, which reports on ${fmtDate(S, held0.d)}. Results are out before the open, so anything you mean to do about them is done the day before.` : 'Results are out before the open and the price moves with them. Buying the day before is a bet on the quarter; buying the day after is a bet on everybody else’s reading of it.' };
}

// ---------- industries ----------
function industry(S, { ind }) {
  const I = IND[ind], MS = DEALS.marketShares?.(S, ind), h0 = DEALS.hhi?.(S, ind), cos = alive(S).filter((c) => c.segs.some((s) => s.ind === ind)),
    tot = MS?.total || I.tam + sum(cos, (c) => sum(c.segs, (s) => (s.ind === ind ? s.rev : 0))),
    R = cos.map((co) => { const f = facts(S, co), r = sum(co.segs, (s) => (s.ind === ind ? s.rev : 0)),
        e = sum(segsSeen(S, co), (s) => (s.ind === ind ? s.rev * s.mgn : 0)); return { id: co.id, name: co.name, rev: r, share: r / tot, margin: e / Math.max(r, 1e-9), ebitda: e,
          evx: co.ind === ind ? f.evx : null, growth: co.ind === ind ? f.growth : null, lev: f.lev, r1y: Q.ret(co.pw, 52), pure: co.ind === ind ? 'Core' : 'Division', mcap: f.mcap };
      }).sort(by((r) => -r.rev)), pure = R.filter((r) => r.pure === 'Core'), md = (k, xs = pure) => { const v = xs.map((r) => r[k]).filter((x) => x != null && x > -9 && x < 90);
    return v.length ? median(v) : null; }, evx = md('evx'), mg = sum(R, (r) => r.ebitda) / Math.max(sum(R, (r) => r.rev), 1e-9), h = S.ind[ind].h, gr = md('growth');
  const by4 = {}; for (const co of cos) for (const q of co.q.slice(-16)) for (const s of q.segs || []) if (s.i === ind) { const k = Math.floor(q.d / DAYS_QTR);
    (by4[k] ||= { r: 0, e: 0 }).r += s.rev; by4[k].e += s.e; } const ks = Object.keys(by4).map(Number).sort((a, b) => a - b).slice(0, -1),
    sens = Object.entries(I.cmd).map(([c, k]) => ({ c, name: CMD[c].name, k, eff: k * Math.log(1.1), r: Q.ret(S.cmd[c].pd, 65),
          now: k * Math.log(S.cmd[c].px / (S.cmd[c].pd.at(-66) || S.cmd[c].px)) }));
  const word = h0 == null ? '' : h0 > 1800 ? 'highly concentrated, and the agencies will look at any large merger' : h0 > 1000 ? 'moderately concentrated' : 'fragmented enough to consolidate without a lawyer in the room';
  return { title: `Industry: ${I.name}`,
      summary: `${I.name} counts ${s1(cos.length, 'company', 'companies')} here, earning margins of ${pct(mg)} against a long-run norm of ${pct(I.mgn, 0)}. The median trades at ${evx == null ? 'no sensible multiple' : `${mult(evx)} EBITDA, against ${mult(I.mult)} in ordinary times`}. ${h0 == null ? '' : `The market is ${word} (index ${num(h0)}).`} ${I.cyc > 1 ? 'It is a cyclical business, and forgets this at the top.' : I.cyc < .25 ? 'It barely notices recessions.' : 'It follows the economy at a respectful distance.'}`,
    kpis: [kpi('Median multiple', evx == null ? 'n/a' : mult(evx), `norm ${mult(I.mult)}`, evx == null ? null : dir(evx - I.mult, .3)),
        kpi('Margin', pct(mg), `norm ${pct(I.mgn, 0)}`, dir(mg - I.mgn, .005)), kpi('Growth', gr == null ? 'n/a' : pct(gr), 'median', dir(gr)),
        kpi('Concentration', h0 == null ? 'n/a' : num(h0), 'Herfindahl index'), kpi('Largest share', MS?.rows[0] ? pct(MS.rows[0].share) : 'n/a', MS?.rows[0]?.name),
        kpi('Cyclicality', num(I.cyc, 1), 'average 0.8')],
    sections: [table('The companies', ['name|Company', 'pure|Presence|text|hide', 'rev|Revenue here|money|sub', 'share|Share|pct|main', 'margin|Margin|pct|sub', 'evx|EV / EBITDA|mult|sub',
            'growth|Growth|pct|hide', 'lev|Debt / EBITDA|mult|hide', 'r1y|One year|spct|hide'], R, { link: 'id' }),
        MS && bar('Market share by ultimate owner', [...MS.rows.slice(0, 9).map((r) => r.name), 'Everyone else'],
          [{ name: 'Share', v: [...MS.rows.slice(0, 9).map((r) => r.share), Math.max(0, 1 - sum(MS.rows.slice(0, 9), (r) => r.share))] }], { horiz: true, yf: 'pct' }),
        h.length > 8 && (() => { const w = weekly(S, h, 156); return line('What the market pays, relative to normal', w.x, [{ name: 'Multiple, 1.00 is normal', y: w.y.map(Math.exp) }],
              { xf: 'my', yf: 'n2', refs: [{ y: 1, label: 'Normal' }] }); })(), ks.length > 2 && line('Margin, all companies', ks.map((k) => fmtQtr(S, k * DAYS_QTR)),
          [{ name: 'EBITDA margin', y: ks.map((k) => by4[k].e / Math.max(by4[k].r, 1e-9)) }], { yf: 'pct', refs: [{ y: I.mgn, label: 'Norm' }] }),
        table('What moves the margin', ['name|Commodity', 'eff|A 10% rise does|spct|main', 'r|Three months|spct|sub', 'now|Still to come through|spct|sub'], sens,
          { empty: 'No commodity matters much here.', note: 'Points of margin, once prices have worked through. That takes about two quarters.' }),
        table('Precedent deals', PREC, M.precedents(S, ind, 8), { empty: 'No completed deals on record.' })],
    act: h0 != null && h0 > 1800 ? `At this concentration a large merger here is likely to be challenged. Buyers from other industries have the field to themselves.` : evx != null && evx < I.mult * .9 ? `The industry trades ${pct(1 - evx / I.mult, 0)} below its usual multiple${h0 != null && h0 < 1000 ? ' and is fragmented enough to combine without much argument from the agencies' : ''}. Buyers do better here now than sellers.` : evx != null && evx > I.mult * 1.1 ? `The industry trades ${pct(evx / I.mult - 1, 0)} above its usual multiple. It is a better time to sell a division here than to buy one.` : 'Priced about as usual, so the choice is between companies and not between industries.' };
}
const HOR = [['1 week', 5], ['1 month', 21], ['3 months', 65], ['9 months', 194]];
function sectors(S) {
  const cw = (cs, n) => { let a = 0, w = 0; for (const c of cs) { const p = c.pd[c.pd.length - 1 - n]; if (!(p > 0)) continue; const m0 = p * c.shares; a += c.px * c.shares - m0; w += m0;
      } return w ? a / w : null; }, L = listed(S), st = Q.industryStats(S), rows = IND_IDS.map((i) => { const cs = L.filter((c) => c.ind === i);
      return { ind: i, name: IND[i].name, sec: IND[i].sec, n: cs.length, mcap: sum(cs, cap), evx: st[i]?.evx ?? null, norm: IND[i].mult,
          rel: st[i]?.evx ? st[i].evx / IND[i].mult - 1 : null, ...Object.fromEntries(HOR.map(([k, n]) => [k, cs.length ? cw(cs, n) : null])) }; }).filter((r) => r.n),
    secs = SECTORS.map((s) => ({ s, cs: L.filter((c) => IND[c.ind].sec === s) })).filter((x) => x.cs.length), v = secs.map((x) => HOR.map(([, n]) => cw(x.cs, n) ?? 0)),
    q = rows.filter((r) => r['3 months'] != null).sort(by((r) => -r['3 months'])),
    mv = L.map((c) => ({ id: c.id, name: c.name, r: Q.ret(c.pd, 21), mcap: cap(c), ind: IND[c.ind].name })).filter((r) => r.r != null && r.mcap > 200).sort(by((r) => -r.r)), top = q[0],
    bot = q.at(-1), adv = L.filter((c) => c.px > c.p0).length, low0 = rows.filter((r) => r.rel != null && r.rel < -.08).sort(by((r) => r.rel))[0];
  return { title: 'Sector map',
      summary: top ? `Best over three months: ${top.name}, ${spct(top['3 months'])}. Worst: ${bot.name}, ${spct(bot['3 months'])}. ${rows.filter((r) => r.rel > .1).length > rows.length / 2 ? 'Most industries trade above their long-run multiples.' : rows.filter((r) => r.rel < -.1).length > rows.length / 2 ? 'Most industries trade below their long-run multiples.' : 'Multiples are about where history left them.'} ${num(adv)} of ${num(L.length)} listed companies rose today.` : 'The market has not been open long enough to have a pattern.',
    kpis: [kpi('Index', num(S.idx), spct(S.idxR || 0), dir(S.idxR)), kpi('Best industry, 3 months', top?.name || 'n/a', top ? spct(top['3 months']) : null, 'up'),
        kpi('Worst', bot?.name || 'n/a', bot ? spct(bot['3 months']) : null, 'down'), kpi('Rose today', pct(adv / Math.max(L.length, 1), 0))],
    sections: [{ title: 'Return by sector', kind: 'heat', rows: secs.map((x) => x.s), cols: HOR.map((h) => h[0]), v, fmt: 'pct', mid: 0, rl: 'Sector' },
        table('Industries', ['name|Industry', 'n|Companies|num|hide', 'mcap|Market value|money|sub', ...HOR.map(([k], i) => `${k}|${k}|spct|${i === 2 ? 'main' : i === 1 ? 'sub' : 'hide'}`),
            'evx|EV / EBITDA|mult|sub', 'rel|Against norm|spct|hide'], rows.sort(by((r) => -(r['3 months'] ?? -9)))),
        table('Best of the month', ['name|Company', 'ind|Industry|text|sub', 'mcap|Market value|money|sub', 'r|One month|spct|main'], mv.slice(0, 10), { link: 'id', empty: 'No month to look back on yet.' }),
        table('Worst of the month', ['name|Company', 'ind|Industry|text|sub', 'mcap|Market value|money|sub', 'r|One month|spct|main'], mv.slice(-10).reverse(), { link: 'id', empty: 'No month to look back on yet.' })],
    act: low0 ? `Furthest below its long-run multiple is ${low0.name}, by ${pct(-low0.rel, 0)}. What an industry is paid drifts back toward normal here, on no particular schedule.` : 'No industry stands far below its usual multiple. The choice today is between companies.' };
}

// ---------- economy, rates, credit ----------
const show = (fmt, v) => (v == null ? '' : fmt === 'pct' ? pct(v) : fmt === 'x' ? mult(v, 2) : fmt === 'px' ? fpx(v) : num(v, 1));
function macro(S, { scenario }) {
  const T = need(F.econTable?.(S, scenario), 'The panel of economists'), P = F.macroPath?.(S, scenario, 3), R = T.recession, h = S.hist, w = weekly(S, h.gdp, 156),
    g = (k) => h[k].slice(-w.y.length), m = S.mac, row = Object.fromEntries(T.rows.map((r) => [r.id, r])), y1 = (id) => row[id].cells[3].mean, rec = y1('rec'), cut = y1('short') - m.short,
    lagG = h.gdp.at(-7) ?? m.gdp, lead = [...R.phases].sort(by((p) => -p.p))[0];
  return { title: 'Economic outlook',
      summary: `The model gives ${pct(lead.p, 0)} to ${low(lead.label)}, and puts the odds of a recession within a year at ${pct(R.p12, 0)}. Growth last printed at ${pct(lagG)}, inflation at ${pct(m.infl)}. The policy rate is ${pct(m.short, 2)} and the panel expects it ${Math.abs(cut) < .0015 ? 'to stay there' : `${bps(Math.abs(cut))} ${cut > 0 ? 'higher' : 'lower'} in a year`}. ${R.p12 > .5 ? 'Economists do not usually see these coming, which makes this one unsettling.' : 'Forecasts are to one decimal place, to show that economists have a sense of humour.'}`,
    kpis: [kpi('Growth', pct(lagG), 'last print', dir(lagG)), kpi('Inflation', pct(m.infl)), kpi('Policy rate', pct(m.short, 2), `next meeting ${fmtDate(S, m.nextFed)}`),
        kpi('Recession in a year', pct(R.p12, 0), null, R.p12 > .4 ? 'down' : null), kpi('Credit spreads', mult(m.cr, 2), 'normal is 1.00×', dir(1.05 - m.cr, .1)),
        kpi('Volatility', num(vixOf(S), 1))],
    sections: [table(`The forecast: ${low(T.scenario.name)}`, ['label|Measure', ...T.cols.map((c, i) => `c${i}|${c}`)],
          T.rows.map((r) => ({ label: r.label, ...Object.fromEntries(r.cells.map((c, i) => [`c${i}`,
              `${show(r.fmt, c.mean)}${i && c.lo != null ? ` (${show(r.fmt, c.lo)} to ${show(r.fmt, c.hi)})` : ''}`])) })),
          { grid: true, note: 'Mean, with the range that should hold four times in five.' }),
        w.y.length > 6 && line('Growth and inflation', w.x, [{ name: 'Growth', y: w.y }, { name: 'Inflation', y: g('infl') }], { xf: 'my', yf: 'pct', refs: [{ y: .02, label: 'Target' }] }),
        P?.ok && line('The path from here', P.rows.map((r) => r.label), [{ name: 'Policy rate', y: P.rows.map((r) => r.short) }, { name: '10-year yield', y: P.rows.map((r) => r.y10) },
            { name: 'Inflation', y: P.rows.map((r) => r.infl) }], { yf: 'pct' }), bar('Where are we in the cycle?', R.phases.map((p) => p.label),
          [{ name: 'Probability', v: R.phases.map((p) => p.p) }], { yf: 'pct', horiz: true }),
        table('What the model is looking at', ['label|Signal', 'v|Reading|text|main', 'say|Message|text|sub'],
          R.drivers.map((d) => ({ label: d.label, v: d.fmt === 'bps' ? bps(d.value) : show(d.fmt, d.value),
              say: d.signal > .4 ? 'Worrying' : d.signal < -.4 ? 'Comfortable' : 'Neutral' })))],
    act: lead.id === 'rec' || /^recession/i.test(lead.label) ? 'It has started, so the forecast is worth less than the balance sheets. Buy from those who must sell, and check that you will not be one of them.' : R.p12 > .35 ? 'Borrowers do best to refinance before a recession and buyers do best after one. Treasuries and index puts are the usual way to wait.' : Math.abs(cut) >= .0015 ? `If the panel is right, floating-rate debt costs ${bps(Math.abs(cut))} ${cut > 0 ? 'more a year from now, which is the argument for fixing it, with a swap or a bond' : 'less a year from now, which is the argument for leaving it floating'}.` : 'No recession and no move in rates leaves company news to do the work.' };
}
function curve(S) {
  const C = M.curveTrades(S), h = S.hist, w = weekly(S, h.y10, 260), P = C.points,
    G = Object.values(S.govs).map((g) => { const b = M.bondMath(S, g.id); return { id: g.id, name: g.name, px: g.px, y: b.y, dur: b.dur, dv01: b.dv01 * 1e6, roll: b.year.total, T: b.T,
          mat: g.mat }; }).filter((g) => g.mat - S.day > 5).sort(by((g) => g.T)), y = (T) => yld(S, T), R = F.rateFan?.(S, { years: 3 }),
    trade = [...C.slopes.flatMap((s) => { const best = s.steepener.carry > s.flattener.carry ? 'steepener' : 'flattener';
        return [{ name: `${s.name}, ${best}`, level: s.level, pct: s.pct, carry: s[best].carry, legs: s[best].legs }]; }),
      ...C.flies.map((f) => ({ name: f.name, level: f.level, pct: f.pct, carry: f.carry, legs: f.legs, view: f.view }))].map((t) => ({ ...t,
          how: t.legs.map((l) => `${l.side > 0 ? 'receive' : 'pay'} ${money(l.n)} ${l.T < 1 ? `${l.T * 12}-month` : `${l.T}-year`}`).join(', ') }));
  return { title: 'Yield curve and rates', summary: `${C.msg} ${R?.ok ? R.msg : ''}`,
      kpis: [kpi('Policy rate', pct(S.mac.short, 2)), kpi('2-year', pct(y(2), 2)), kpi('10-year', pct(y(10), 2)), kpi('30-year', pct(y(30), 2)),
        kpi('10-year less 2-year', bps(y(10) - y(2)), null, y(10) < y(2) ? 'down' : null)],
    sections: [line('The curve today', P.map((p) => p.T), [{ name: 'Yield', y: P.map((p) => p.y) }, { name: 'One-year rate, one step ahead', y: P.map((p) => p.fwd1), dash: true }],
          { yf: 'pct', xf: 'num', numx: true }), w.y.length > 8 && line('History', w.x,
          [{ name: '3-month', y: h.y3m.slice(-w.y.length) }, { name: '2-year', y: h.y2.slice(-w.y.length) }, { name: '10-year', y: w.y }, { name: '30-year', y: h.y30.slice(-w.y.length) }],
          { xf: 'my', yf: 'pct' }), R?.ok && fan('Policy rate, three years out', R.short, { yf: 'pct' }),
        table('What each maturity pays to hold', ['label|Maturity', 'y|Yield|pct|main', 'carry|Carry|bps|sub', 'roll|Roll-down|bps|sub', 'cr|Together|bps|sub', 'cushion|Cushion|bps|hide'],
          P, { note: 'One quarter, financed at the policy rate, if the curve does not move. The cushion is how far yields may rise before the quarter loses money. A negative one is how far they must fall before it makes any.' }),
        table('Trades the curve suggests', ['name|Trade', 'level|Level|bps|sub', 'pct|Percentile of history|pct|sub', 'carry|Carry a quarter|money|main', 'how|Legs, in swaps|text|sub'],
          trade, { note: 'Each leg carries the same dollar sensitivity, $10,000 a basis point, so a parallel shift does nothing and only the shape matters. The swap desk starts at six months, so the three-month leg is a Treasury bill or the policy rate itself.' }),
        table('Treasuries outstanding', ['name|Issue', 'mat|Matures|my|sub', 'px|Price|cents|sub', 'y|Yield|pct|main', 'dur|Duration|n1|sub', 'dv01|Dollars per bp per $1m|num|hide',
            'roll|Return over a year or to maturity, curve unchanged|pct|hide'], G)],
    act: y(10) < y(2) ? 'An inverted curve charges you to own long bonds, so own them for the cut in rates and not for the income. Bills pay more to do nothing.' : `Holding long bonds pays if nothing happens. The two-year yields ${bps(y(2) - S.mac.short)} over the policy rate and the ten-year ${bps(y(10) - S.mac.short)}, for about four times the risk.` };
}
// One municipal bond: what it leaves after his tax, against the Treasury of its length, and what rates would do to it.
function muniBond(S, id) {
  const b = S.muni.bd[id], x = S.muni.is[b.is], I = ISSUER[b.is], W = MU.afterTax(S, b), P = PLEDGE[b.pl], tsy = yld(S, W.T), steps = [-.02, -.015, -.01, -.005, 0, .005, .01, .015, .02], px = steps.map((d) => MU.view(F.shockView(S, { rates: d }), S.muni).bd[id].px), h = S.muni.hist.d.slice(-b.w.length), c = b.stop && S.muni.cases.find((k) => k.is === b.is), est = c ? MU.expects(S.muni, b) : null;
  return { title: MU.bondName(S, b), summary: `${REAL} ${c ? `The issuer has stopped paying. The bond is at ${cents(b.px)}, against an estimate of ${cents(est)} for its class, and nothing is paid until the talks end, about ${fmtMY(S, c.next)}.` : `At ${cents(b.px)} it yields ${pct(W.y, 2)} ${W.call ? `to the call in ${fmtMY(S, W.to)}` : 'to maturity'}${b.tx ? ', and the interest is taxed' : `, which leaves you as much as a taxed bond at ${pct(W.tey, 2)}`}. The Treasury of that length pays ${pct(tsy, 2)}, or ${pct(tsy * (1 - PTAX.ord), 2)} after your tax. A hundred basis points more on every rate would take it to ${cents(px[6])}.`}`,
    kpis: [kpi('Price', cents(b.px)), c ? kpi('Estimate', cents(est)) : kpi('Yield to worst', pct(W.y, 2), W.call ? `called ${fmtMY(S, W.to)}` : 'at maturity'), !c && kpi('Left after your tax', pct(W.net, 2), `Treasury ${pct(tsy * (1 - PTAX.ord), 2)}`), kpi('Rating', c ? 'In default' : MU.RATE[x.rat]), !c && kpi('Duration', num(MU.duration(b), 2)), kpi('Pledge', P.s)],
    sections: [!c && line('Price against rates', steps, [{ name: 'Price', y: px }], { xf: 'bps', yf: 'cents', numx: true, note: b.call ? 'It rises less than it falls: a borrower who can repay at par will.' : 'No call, so what falls can also rise.' }), b.w.length > 4 && line('Price history', h, [{ name: 'Price', y: b.w }], { xf: 'my', yf: 'cents' }),
      table('The terms', ['k|Term', 'v|What it says|text|main'], [['Issuer', I.name], ['Pledge', P.n], ['Coupon', pct(b.cpn, 2)], ['Matures', fmtDate(S, b.mat)], ['Callable at par', b.call ? `from ${fmtDate(S, b.call)}` : 'no'], ['Outstanding', money(b.f)], ['Interest', b.tx ? 'taxed: borrowing to invest is arbitrage, section 148' : 'exempt, section 103'], b.esc && ['Paid from', 'Treasuries in escrow, at the call'], I.psf && ['Guaranteed by', 'the Permanent School Fund']].filter(Boolean).map(([k, v]) => ({ k, v })))],
    act: c ? 'Buy it only for what the talks will bring, and only with money that can wait.' : b.tx ? 'Compare it with a corporate bond of the same rating. Nothing here is exempt.' : W.net > tsy * (1 - PTAX.ord) ? 'It leaves you more than the Treasury does, for more risk and a dealer’s spread. Hold it to the call and the spread is paid once.' : 'It leaves you less than the Treasury does. The exemption is not worth having at any price.' };
}
function bond(S, { debt }) {
  if (S.muni && own(S.muni.bd, debt)) return muniBond(S, debt);
  const b = need(M.bondMath(S, debt)), D = S.debts[debt], co = D && S.cos[D.co],
    alt = D && debtsOf(S, co).filter((d) => d.id !== debt && d.face > .5 && d.kind !== 'RCF').map((d) => { const x = M.bondMath(S, d.id);
      return { name: d.name, px: d.px, y: x.y, z: x.z, dur: x.dur, rec: d.rec, rank: rankName(d.rank) }; });
  return { title: b.name,
      summary: `At ${cents(b.px)} the ${co ? 'issue' : 'note'} yields ${co ? b.msg : `${pct(b.y, 2)}. A hundred basis points moves it about ${pct(b.dur * .01)}.`} Held for a year on an unchanged curve it returns ${pct(b.year.total)}: ${pct(b.year.carry)} of coupon ${b.year.pull + b.year.roll >= 0 ? `and ${pct(b.year.pull + b.year.roll)} of rise in the price` : `less ${pct(-b.year.pull - b.year.roll)} of fall in the price`}.${co && inCourt(co) ? ' That assumes it is paid, and the company is in chapter 11.' : ''}${D?.conv ? ` It converts at ${fpx(D.conv.px)}, so the shares inside are worth ${cents(b.parity)}.` : ''}`,
    kpis: [kpi('Price', cents(b.px)), kpi('Yield to maturity', pct(b.y, 2)), kpi('Yield to worst', pct(b.ytw, 2),
          b.worst.how === 'call' ? `called ${fmtMY(S, b.worst.day)}` : 'at maturity'), kpi('Spread over the curve', bps(b.z)), kpi('Duration', num(b.dur, 2), `convexity ${num(b.conv, 1)}`),
        kpi('Per basis point, $1m face', `$${num(b.dv01 * 1e6)}`)],
    sections: [line('Price against yield', b.curve.map((p) => p.x), [{ name: 'Price', y: b.curve.map((p) => p.px) },
            { name: 'Duration alone', y: b.curve.map((p) => p.dur * b.px), dash: true }],
          { xf: 'bps', yf: 'cents', numx: true, note: 'The gap between the lines is convexity, which is what one pays for.' }),
        D && D.hist.length > 4 && (() => { const w = weekly(S, D.hist, 156); return line('Price history', w.x, [{ name: 'Price', y: w.y }], { xf: 'my', yf: 'cents' }); })(),
        table('A year of holding it', ['k|Source', 'v|Return|spct|main'], [{ k: 'Coupon', v: b.year.carry }, { k: 'Pull to par', v: b.year.pull },
            { k: 'Roll down the curve', v: b.year.roll }, { k: 'Total', v: b.year.total }],
          { note: b.year.breakeven == null ? '' : `Yields can rise ${bps(b.year.breakeven)} before it does worse than Treasury bills.` }),
        alt?.length && table(`Other paper from ${co.name}`, ['name|Issue', 'rank|Ranking|text|hide', 'px|Price|cents|sub', 'y|Yield|pct|main', 'z|Spread|bps|sub', 'dur|Duration|n1|hide',
            'rec|Recovery|pct|sub'], alt)],
    act: co && inCourt(co) ? 'Yield means little once the borrower has filed. What this pays is its recovery, and the capital structure report has it.' : b.ytw < yld(S, 1) && b.worst.how === 'call' ? `At this price an early call would leave you with ${pct(b.ytw)}, less than a Treasury bill. Pay nearer ${cents(b.worst.px)} or count on the borrower not noticing.` : D && co.h > .06 ? `At ${bps(b.z)} over Treasuries the price implies a ${pct(pd1(co), 0)} chance of default within a year. If you think that too high, this is the trade. If not, the swap desk sells the insurance.` : b.year.breakeven == null ? 'It floats, so it is a view on the borrower and not on rates.' : b.year.breakeven > 0 ? `If you expect yields to rise by more than ${bps(b.year.breakeven)} within the year, own bills instead.` : 'Bills pay more over the year unless yields fall. Own this only if you expect that.' };
}
const BUCKET = [['AAA to A', 0, 6], ['BBB', 7, 9], ['BB', 10, 12], ['B', 13, 15], ['CCC and below', 16, 20]];
function creditMarket(S) {
  const cos = alive(S), all = cos.flatMap((co) => debtsOf(S, co).filter((d) => d.face > .5 && d.kind !== 'RCF' && !d.conv).map((d) => ({ co, d, s: Math.min(spreadOf(S, d), 3) }))),
    w = (xs, f) => { const t = sum(xs, (x) => x.d.face); return t ? sum(xs, (x) => x.d.face * f(x)) / t : null; },
    R = BUCKET.map(([k, a, b]) => { const xs = all.filter((x) => x.co.rat >= a && x.co.rat <= b && x.co.status !== 'ch11'), ns = new Set(xs.map((x) => x.co.id));
      return { k, n: ns.size, face: sum(xs, (x) => x.d.face), s: w(xs, (x) => x.s), px: w(xs, (x) => x.d.px), y: w(xs, (x) => Math.min(x.d.ytm, 3)),
          lev: ns.size ? median([...ns].map((i) => Math.min(facts(S, S.cos[i]).lev, 99))) : null }; }), ds = M.distressedCandidates(S, 999),
    borrowers = cos.filter((c) => totalDebt(S, c) > 5).length, fail = S.cases.filter((c) => S.day - c.d0 <= DAYS_YR), hyX = all.filter((x) => x.co.rat > 9 && x.co.status !== 'ch11'),
    hyT = sum(hyX, (x) => x.d.face), iss = hyX.reduce((m, x) => { m[x.co.id] = (m[x.co.id] || 0) + x.d.face; return m; }, {}), wt = (x) => x.d.face * Math.min(1, hyT * .03 / iss[x.co.id]),
    hyS = sum(hyX, (x) => x.s * wt(x)) / Math.max(sum(hyX, wt), 1e-9), h = weekly(S, S.hist.cr, 260), was = S.hist.cr.at(-14), cdx = DV.cdxSpread?.(S),
    low80 = all.filter((x) => x.d.px < .8), T = sum(all, (x) => x.d.face), moves = cos.filter((c) => c.q.length >= 2 && c.q.at(-1).rat !== c.q.at(-2).rat),
    up2 = moves.filter((c) => c.q.at(-1).rat < c.q.at(-2).rat).length;
  return { title: 'Credit markets',
      summary: `High-yield debt pays ${bps(hyS)} over Treasuries, and spreads are ${mult(S.mac.cr, 2)} their normal width${was ? `, ${S.mac.cr > was * 1.05 ? 'wider' : S.mac.cr < was * .95 ? 'tighter' : 'little changed'} on the quarter` : ''}. ${fail.length ? `Of ${num(borrowers)} borrowers ${num(fail.length)} filed for protection in the last year, a default rate of ${pct(fail.length / Math.max(borrowers, 1))}.` : `None of ${num(borrowers)} borrowers has filed for protection in a year.`} ${money(sum(low80, (x) => x.d.face))} of paper trades below 80${low80.length ? `, ${sum(low80, (x) => x.d.face) < T * .001 ? 'under 0.1%' : pct(sum(low80, (x) => x.d.face) / Math.max(T, 1), 1)} of the market` : ''}. ${S.mac.cr > 2 ? 'The new-issue window is closed and the restructuring desks are open late.' : S.mac.cr < .85 ? 'Lenders are being paid very little and appear grateful for it.' : 'Lenders are awake, which is all one can ask.'}`,
    kpis: [kpi('High-yield spread', bps(hyS), was ? spct(S.mac.cr / was - 1, 0) + ' in a quarter' : null, was ? dir(was - S.mac.cr) : null),
        kpi('High-yield swap index', cdx == null ? 'n/a' : bps(cdx)), kpi('Defaults, one year', pct(fail.length / Math.max(borrowers, 1)), s1(fail.length, 'filing')),
        kpi('Trading below 80', money(sum(low80, (x) => x.d.face))), kpi('Rating changes', `${up2} up, ${moves.length - up2} down`, 'last reports')],
    sections: [table('Spreads by rating', ['k|Rating', 'n|Issuers|num|sub', 'face|Debt|money|sub', 's|Spread|bps|main', 'y|Yield|pct|sub', 'px|Average price|cents|hide',
            'lev|Median leverage|mult|hide'], R,
          { note: 'Weighted by size. In the high-yield average above, no issuer counts for more than 3%, or the index would be one company and its creditors.' }),
        h.y.length > 8 && line('Spreads relative to normal', h.x, [{ name: 'Credit spread multiple', y: h.y }], { xf: 'my', yf: 'n2', refs: [{ y: 1, label: 'Normal' }] }),
        table('In trouble', DIST, ds.slice(0, 15), { link: 'id', empty: 'Nobody is in trouble. This has never lasted.' }),
        table('In court', ['name|Company', 'd0|Filed|date|sub', 'D0|Debt at filing|money|main', 'stage|Stage|text|sub'],
          S.cases.filter((c) => !c.outcome || S.day - (c.d1 ?? 0) < DAYS_YR).slice(-15).reverse().map((c) => ({ id: S.cos[c.co]?.status === 'dead' ? null : c.co, name: c.name, d0: c.d0,
              D0: c.D0, stage: c.outcome ? `Closed: ${String(c.outcome).replace(/_/g, ' ')}` : CH.STAGES?.[c.stage] || c.stage })),
          { link: 'id', empty: 'The bankruptcy courts are quiet.' })],
    act: S.mac.cr > 1.6 ? 'It is a better time to buy other people’s debt than to issue your own. If a company of yours must borrow, a private lender will still answer the telephone.' : S.mac.cr < .85 ? 'If a company of yours will need money in the next three years, borrow it now. Lenders are seldom this agreeable twice.' : 'Neither side has the upper hand. Refinance what falls due in the next two years and otherwise wait for somebody to panic.' };
}
const DIST = ['name|Company', 'status|Status|text|sub', 'debt|Debt|money|sub', 'lev|Leverage|mult|hide', 'pd|Market-implied default|pct|sub', 'minPx|Cheapest debt|cents|main',
    'ltv|Debt / value|pct|hide', 'fulcrum|Value breaks in|text|hide', 'fulcrumRec|It recovers|pct|hide', 'next|Next maturity|my|sub'];
function distressed(S, { n }) {
  const all = M.distressedCandidates(S, 999), R = all.slice(0, n), f = all.filter((r) => r.fulcrum), gap = f.map((r) => ({ ...r, edge: r.fulcrumRec - r.fulcrumPx })).sort(by((r) => -r.edge)),
    soon = all.filter((r) => r.status !== 'Chapter 11' && r.next - S.day < DAYS_YR); return { title: 'Distressed opportunities',
      summary: `${none(all.length, 'company', 'companies')} trade${all.length === 1 ? 's' : ''} as though a restructuring is possible${all.some((r) => r.status === 'Chapter 11') ? ' or has begun' : ''}. ${f.length ? `In ${num(f.length)} of them value breaks inside the debt, so in a restructuring the right tranche becomes the company.` : ''} ${gap[0]?.edge > 0 ? `The widest gap between recovery and price is the ${gap[0].fulcrum} of ${gap[0].name}: worth ${cents(gap[0].fulcrumRec)} today and priced at ${cents(gap[0].fulcrumPx)}.` : f.length ? 'None of the pivotal tranches is priced below its recovery, so the market has done the arithmetic.' : ''} ${soon.length ? `${s1(soon.length, 'name')} must refinance within a year.` : ''}`,
    kpis: [kpi('Names', num(all.length)), kpi('Debt involved', money(sum(all, (r) => r.debt))), kpi('In default or court', num(all.filter((r) => r.status !== 'Stressed').length), null, 'down'),
        kpi('Due within a year', num(soon.length))],
    sections: [table('The list', DIST, R, { link: 'id', empty: 'No distress worth the name. Try again after the next recession.' }),
        table('Where value breaks', ['name|Company', 'fulcrum|Tranche|text|sub', 'fulcrumPx|Price|cents|sub', 'fulcrumRec|Recovery|pct|sub', 'edge|Recovery less price|spct|main'], gap,
          { link: 'id', empty: 'In every case the debt is covered, on paper.' }), text('How to use this',
          'The pivotal tranche is the first that would not be repaid in full. Its holders usually receive the equity of the reorganised company, so buying it is a way of buying the business, with litigation.',
          'Recoveries assume today’s enterprise value. Time, professional fees and other creditors are all against you.',
          'Default odds are the ones the price of the debt implies. That is a price and not a forecast: it includes what lenders charge for worrying.')] };
}
function wall(S) {
  const cos = alive(S).filter((c) => totalDebt(S, c) > .5 && !inCourt(c)), mine = new Set(groupOf(S, 'P')), L = ladder(S, cos), T = sum(cos, (c) => totalDebt(S, c)), tot = L.ys.map((_, i) => sum(L.series, (s) => s.v[i])),
    rows = cos.flatMap((co) => debtsOf(S, co).filter((d) => d.face > .5 && d.mat - S.day <= 2 * DAYS_YR).map((d) => { const un = sum(debtsOf(S, co),
            (x) => (x.kind === 'RCF' ? Math.max(0, x.commit - x.face) : 0)); return { id: co.id, name: co.name, d: d.name, face: d.face, mat: d.mat, px: d.px, rat: RATINGS[co.rat],
            cash: co.cash + un, cover: (co.cash + un) / d.face, pd: pd1(co) }; })), soon = sum(rows, (r) => (r.mat - S.day <= DAYS_YR ? r.face : 0)),
    weak = rows.filter((r) => r.pd > .03 || r.px < .9).sort(by((r) => r.mat)), pk = tot.indexOf(Math.max(...tot)), ours = rows.filter((r) => mine.has(r.id)).sort(by((r) => r.mat))[0], court = alive(S).filter((c) => inCourt(c)).length;
  return { title: 'Maturity wall',
      summary: `Companies outside court owe ${money(T)}. ${money(soon)} falls due within a year and the wall is highest in ${L.cats[pk]}, at ${money(tot[pk])}. ${weak.length ? `${s1(weak.length, 'issue')} due within two years belong${weak.length === 1 ? 's' : ''} to borrowers the market already doubts.` : 'None of the near maturities belongs to a borrower the market doubts.'} ${S.mac.cr > 1.6 ? 'With spreads this wide, refinancing is a negotiation.' : 'With spreads as they are, most of it will roll without anyone noticing.'}`,
    kpis: [kpi('Total debt', money(T)), kpi('Due within a year', money(soon), pct(soon / Math.max(T, 1))), kpi('Peak year', L.cats[pk], money(tot[pk])),
        kpi('Doubtful, two years', money(sum(weak, (r) => r.face)), null, weak.length ? 'down' : null)],
    sections: [bar('Debt by year of maturity', L.cats, L.series, { stacked: true, yf: 'money', note: court ? `${s1(court, 'company', 'companies')} in chapter 11 ${court === 1 ? 'is' : 'are'} left out. Filing makes everything due at once and stops anyone collecting it.` : '' }),
        table('Near and doubtful', ['name|Company', 'd|Issue|text|sub', 'face|Amount|money|main', 'mat|Matures|my|sub', 'px|Price|cents|sub', 'cover|Liquidity over amount|mult|hide',
            'pd|Market-implied default|pct|hide'], weak.slice(0, 40), { link: 'id', empty: 'Every near maturity belongs to somebody respectable.' }),
        table('Largest within two years', ['name|Company', 'd|Issue|text|sub', 'face|Amount|money|main', 'mat|Matures|my|sub', 'rat|Rating|text|sub', 'px|Price|cents|hide',
            'cover|Liquidity over amount|mult|hide'], rows.sort(by((r) => -r.face)).slice(0, 25), { link: 'id', empty: 'Nothing of size falls due that soon.' })],
    act: ours ? `One of these is yours: ${ours.name} owes ${money(ours.face)} on ${fmtDate(S, ours.mat)}. ${ours.cover >= 1 ? 'It has the liquidity to pay today, which is the best time to refinance.' : 'It cannot pay from its own liquidity, so start on the refinancing now.'}` : weak.length ? `${weak[0].name} comes first, on ${fmtDate(S, weak[0].mat)}. Lenders and borrower usually settle such things some months before the date, so the time to buy or to sell is before then.` : 'Nobody has to refinance in a hurry. Sellers of protection may sleep.' };
}
function commodity(S, { cmd: c }) {
  const C = CMD[c], K = need(M.futCurve(S, c)), fn = F.cmdFan?.(S, c, { years: 2 }), q = S.cmd[c], w = weekly(S, q.pw, 156),
    R = alive(S).filter((x) => x.status !== 'ch11').map((co) => { const e = sum(co.segs, (s) => s.rev * (IND[s.ind].cmd[c] || 0)) * Math.log(1.1),
        f = Math.max(Math.abs(eyes(S, co).ebitda), coRev(co) * .02); return { id: co.id, name: co.name, ind: IND[co.ind].name, eff: e, rel: e / f, mcap: cap(co) };
      }).filter((r) => Math.abs(r.eff) > 1e-6).sort(by((r) => -r.rel)), sh = R.filter((r) => r.mcap > 50), y1 = Q.ret(q.pw, 52),
    all = CMD_IDS.map((k) => { const z = S.cmd[k], X = M.futCurve(S, k); return { k, name: CMD[k].name, px: z.px, m1: Q.ret(z.pd, 21), y: Q.ret(z.pw, 52), roll: X.ok ? X.roll1y : null,
          shape: X.ok ? X.shape.charAt(0).toUpperCase() + X.shape.slice(1) : '' }; });
  return { title: `Commodity report: ${C.name}`,
      summary: `${C.name} trades at ${fpx(q.px)} per ${C.unit}${y1 == null ? '' : `, ${y1 >= 0 ? 'up' : 'down'} ${pct(Math.abs(y1), 0)} on the year`}. ${K.msg.replace(`${C.name} is `, 'It is ')} ${sh[0]?.rel > 0 ? `A 10% rise would add ${pct(sh[0].rel)} to EBITDA at ${sh[0].name}` : 'Nobody listed gains much from a rise'}${sh.at(-1)?.rel < 0 ? `${sh[0]?.rel > 0 ? ' and' : ', but it would'} take ${pct(-sh.at(-1).rel)} from ${sh.at(-1).name}` : ''}. ${fn?.ok ? fn.msg.replace(`${C.name}: futures`, 'Futures') : ''}`,
    kpis: [kpi('Spot', fpx(q.px), spct(q.p0 ? q.px / q.p0 - 1 : 0), dir(q.px - (q.p0 || q.px))), kpi('One year', y1 == null ? 'n/a' : spct(y1, 0), null, dir(y1)),
        kpi('Curve', K.shape.charAt(0).toUpperCase() + K.shape.slice(1), `${spct(K.roll1y)} a year to a long`, dir(K.roll1y, .01)),
        fn?.ok && kpi('Odds of being higher in two years', pct(fn.pUp, 0))].filter(Boolean),
    sections: [line('Price', w.x, [{ name: C.name, y: w.y }], { xf: 'my', yf: 'px' }),
        line('Futures curve', ['Spot', ...K.rows.map((r) => r.label)], [{ name: 'Price', y: [K.spot, ...K.rows.map((r) => r.px)] }],
          { yf: 'px', note: C.seas ? 'The wiggle is the season, and everyone knows about it.' : '' }), fn?.ok && fan('A thousand futures', fn.px, { yf: 'px' }),
        table('Contracts', ['label|Expiry', 'px|Price|px|main', 'basis|Against spot|spct|sub', 'roll|Roll yield, a year|spct|sub', 'spread|Step from the last|n2|hide'], K.rows),
        table('Who gains from a 10% rise', ['name|Company', 'ind|Industry|text|sub', 'eff|EBITDA|money|sub', 'rel|Change in EBITDA|spct|main'], sh.filter((r) => r.rel > 0).slice(0, 10),
          { link: 'id', empty: 'Nobody. It is a cost to everyone here.' }), table('Who pays for it',
          ['name|Company', 'ind|Industry|text|sub', 'eff|EBITDA|money|sub', 'rel|Change in EBITDA|spct|main'], sh.filter((r) => r.rel < 0).slice(-10).reverse(),
          { link: 'id', empty: 'Nobody. It is somebody else’s cost.' }), table('The complex',
          ['name|Commodity', 'px|Spot|px|sub', 'm1|One month|spct|sub', 'y|One year|spct|main', 'roll|Roll yield|spct|sub', 'shape|Curve|text|hide'], all)],
    act: `${K.shape === 'backwardation' ? `The curve pays a long ${pct(K.roll1y)} a year to wait and charges a producer the same to hedge.` : K.shape === 'contango' ? `The curve charges a long ${pct(-K.roll1y)} a year to wait and pays a producer the same to sell forward.` : 'The curve charges nobody for waiting.'} Futures move today; the companies above feel it over about two quarters.` };
}

// ---------- deals ----------
const KIND = { tender: 'Tender offer', merger: 'Merger', lbo: 'Buyout', proxy: 'Proxy fight' },
  STAGE = { board: 'With the board', talks: 'Talks', open: 'Offer open', vote: 'Awaiting the vote', close: 'Awaiting closing' };
const past = (S) => DEALS.pastDeals?.(S) || S.flags.ma?.past || [];
function arb(S) {
  const all = M.riskArb(S), R = all.filter((r) => !r.yours), own1 = all.find((r) => r.yours), done = past(S), shut = done.filter((d) => d.kind !== 'proxy' && d.announced), won = shut.filter((d) => d.out === 'done'),
    prem = won.map((d) => d.premium).filter((x) => x > 0), px = S.deals.filter((d) => d.announced && d.kind === 'proxy'), good = R.filter((r) => r.ev > .01), h = R[0];
  return { title: 'Deal tape and risk arbitrage',
      summary: `${none(all.length, 'bid')} ${all.length === 1 ? 'is' : 'are'} live${all.length ? `, worth ${money(sum(S.deals.filter((d) => d.announced && d.kind !== 'proxy' && S.cos[d.tgt]), (d) => d.px * S.cos[d.tgt].shares))}` : ''}${own1 ? `, your own for ${own1.name} among them` : ''}. ${h ? `The best odds-weighted return is ${h.name}: ${pct(h.gross)} to the offer in ${s1(h.days, 'day')}, ${pct(h.odds, 0)} likely, and ${pct(-Math.min(0, h.down), 0)} down if it breaks.` : all.length ? 'Yours is the only one, and you cannot arbitrage yourself.' : 'There is nothing to arbitrage, so the arbitrageurs are giving speeches.'} ${shut.length ? `Of ${num(shut.length)} announced bids on record ${pct(won.length / shut.length, 0)} closed${prem.length ? `, at a median premium of ${pct(median(prem), 0)}` : ''}.` : ''} ${R.length && !good.length ? 'None pays enough for the risk at today’s prices.' : ''}`,
    kpis: [kpi('Live bids', num(all.length)), kpi('Worth holding', num(good.length)),
        kpi('Bids that closed', shut.length ? pct(won.length / shut.length, 0) : 'n/a', `of ${num(shut.length)}`), kpi('Median premium', prem.length ? pct(median(prem), 0) : 'n/a')],
    sections: [table('Spreads', ['name|Target', 'byName|Bidder|text|sub', 'px|Price|px|hide', 'offer|Offer|px|hide', 'gross|Spread|pct|sub', 'days|Days|num|sub', 'ann|Annualised|pct|hide',
            'breakPx|If it breaks|px|hide', 'implied|Odds in the price|pct|hide', 'odds|Our odds|pct|sub', 'ev|Expected return|spct|main', 'verdict|View|text|sub'],
          all.map((r) => ({ ...r, ann: Math.min(r.ann, 9.99) })), { link: 'co', empty: 'No live bids.',
            note: 'Odds in the price: the chance of closing at which the target is fairly priced between the offer and the fall.' }),
        px.length > 0 && table('Contested elections', ['name|Company', 'who|Challenger|text|sub', 'odds|Odds|pct|main', 'exp|Meeting|date|sub'],
          px.map((d) => ({ co: d.tgt, name: S.cos[d.tgt].name, who: nameOf(S, d.root), odds: d.odds, exp: d.vote || d.exp })), { link: 'co' }),
        R.length > 1 && { title: 'Spread against odds', kind: 'scatter', pts: R.map((r) => ({ x: r.odds, y: r.gross, id: r.co, label: r.name, show: true })), xf: 'pct', yf: 'pct',
          xl: 'Odds of closing', yl: 'Spread' }, table('Recently decided', ['name|Target', 'who|Bidder|text|sub', 'kind|Type|text|hide', 'd1|Date|date|sub', 'eqv|Value|money|main',
            'premium|Premium|pct|sub', 'out|Result|text|sub'], done.slice(-20).reverse().map((d) => ({ name: d.tgtName, who: d.byName, kind: KIND[d.kind] || d.kind, d1: d.d1,
              eqv: d.eqv || null, premium: d.kind === 'proxy' ? null : d.premium, out: d.out === 'done' ? 'Closed' : d.out === 'won' ? 'Won' : 'Failed' })),
          { empty: 'Nothing has been decided yet.' })],
    act: good.length ? `${good[0].name} pays most for the risk. Size it for the ${pct(-Math.min(0, good[0].down), 0)} it loses when the bid breaks, and not for the ${pct(good[0].gross)} it makes when it does not.` : R.length ? 'Waiting is free. Spreads widen when a regulator asks a question or a buyer goes quiet, and that is when this trade pays.' : 'The league tables and the takeover-bait screen are the places to guess who is next.' };
}
function league(S) {
  const D = past(S).filter((d) => d.announced && d.kind !== 'proxy'), won = D.filter((d) => d.out === 'done'), g = {};
  for (const d of D) { const r = (g[d.root] ||= { id: d.root, name: nameOf(S, d.root), n: 0, tried: 0, v: 0, big: null }); r.tried++;
    if (d.out === 'done') { r.n++; r.v += d.eqv; if (!r.big || d.eqv > r.big.eqv) r.big = d;
      } } const B = Object.values(g).sort(by((r) => -r.v)).map((r) => ({ ...r, co: isCo(S, r.id) && S.cos[r.id].status !== 'dead' ? r.id : null, big: r.big?.tgtName || '',
          rate: r.n / r.tried })), top = [...won].sort(by((d) => -d.eqv)), L = S.lmts.filter((l) => l.stage === 'closed'), c = [...S.cases].sort(by((x) => -x.D0)),
    nw = AI.leaderboard?.(S) || [], rich = nw.find((x) => x.id !== 'P'), me = B.find((b) => b.id === 'P'), yrs = {}; for (const d of won) { const y = yearOf(S, d.d1); (yrs[y] ||= { n: 0, v: 0 }).n++; yrs[y].v += d.eqv; }
  return { title: 'League tables',
      summary: `${won.length ? `${s1(won.length, 'takeover')} worth ${money(sum(won, (d) => d.eqv))} ${won.length === 1 ? 'has' : 'have'}` : 'No takeover has'} closed on record. ${B[0]?.v ? `${B[0].id === 'P' ? 'You lead' : `${B[0].name} leads`} the acquirers with ${money(B[0].v)} across ${s1(B[0].n, 'deal')}.` : ''} ${top[0] ? `The largest was ${top[0].tgtName}, bought for ${money(top[0].eqv)}.` : ''} ${me ? (B[0].id === 'P' && me.v ? '' : `You stand ${me.n ? `at ${money(me.v)}` : 'empty-handed after trying'}.`) : 'You do not yet appear, which the committee noted without surprise.'}`,
    kpis: [kpi('Deals closed', num(won.length)), kpi('Value', money(sum(won, (d) => d.eqv))), kpi('Success rate', D.length ? pct(won.length / D.length, 0) : 'n/a'),
        kpi('Debt exchanges', num(L.length)), kpi('Bankruptcies', num(S.cases.length))],
    sections: [table('Acquirers by value', ['name|Acquirer', 'n|Closed|num|sub', 'tried|Attempted|num|hide', 'rate|Success|pct|sub', 'v|Value|money|main', 'big|Largest|text|sub'],
          B.slice(0, 20), { link: 'co', empty: 'Nobody has bought anything.' }), Object.keys(yrs).length > 1 && bar('Value of deals closed by year', Object.keys(yrs),
          [{ name: 'Value', v: Object.values(yrs).map((y) => y.v) }], { yf: 'money' }),
        table('Largest deals', ['name|Target', 'who|Buyer|text|sub', 'd1|Closed|my|sub', 'eqv|Value|money|main', 'premium|Premium|pct|sub'],
          top.slice(0, 12).map((d) => ({ name: d.tgtName, who: d.byName, d1: d.d1, eqv: d.eqv, premium: d.premium })), { empty: 'Nothing has closed yet.' }),
        table('Fortunes', ['rank|Rank|num|hide', 'name|Name|text|title', 'nw|Net worth|money|main', 'chg1|One year|spct|sub', 'ctrl|Companies|num|sub'], nw),
        table('Largest bankruptcies', ['name|Company', 'd0|Filed|my|sub', 'D0|Debt|money|main', 'judge|Judge|text|sub'],
          c.slice(0, 10).map((x) => ({ name: x.name, d0: x.d0, D0: x.D0, judge: x.court?.judge?.name || '' })), { empty: 'None yet. Give it time.' }),
        table('Liability-management league', ['name|Company', 'kind|Transaction|text|main', 'd0|Closed|my|sub'],
          L.slice(-15).reverse().map((l) => ({ id: S.cos[l.co]?.status === 'dead' ? null : l.co, name: nameOf(S, l.co), kind: LMT.LMT_KINDS?.[l.kind] || l.kind, d0: l.exp ?? l.d0 })),
          { link: 'id', empty: 'Lenders have been left in peace.' })],
    act: rich ? `${rich.name} has the most to spend and will bid against you for anything good. The dossier shows how much of it is borrowed.` : 'Everyone else’s failures are listed above at no charge. The price they paid is in the premium column.' };
}
function rival(S, { rid }) {
  const D = AI.dossier?.(S, rid), e = S.ents[rid]; if (!D || !e) refuse('No file exists on that person.');
  const nw = e.nw || [], st = D.stakes.filter((x) => !Q.undisclosed(S, x.co, rid)), ds = past(S).filter((d) => d.root === rid),
    won = ds.filter((d) => d.out === 'done' || d.out === 'won').length, lev = D.nw > 0 ? D.loan / D.nw : 0, live = S.deals.find((d) => d.root === rid && d.announced),
    g = nw.length > 4 && nw.at(-5) > 0 ? nw.at(-1) / nw.at(-5) - 1 : null, mood = D.mood > .3 ? 'Warm' : D.mood < -.3 ? 'Hostile' : 'Watchful',
    weak = [lev > .5 && 'borrows heavily and can be squeezed', st[0] && st[0].v > D.nw * .4 && `has ${pct(st[0].v / D.nw, 0)} of net worth in ${st[0].name}`,
      D.pat < .4 && 'runs out of patience', D.risk > .7 && 'overreaches', !D.ctrl.length && 'controls nothing'].filter(Boolean);
  return { title: `Dossier: ${D.name}`,
      summary: D.bust ? `${D.name} is bankrupt and is said to be writing a book.` : `${D.name} of ${D.firm} is worth ${money(D.nw)}${g == null ? '' : `, ${spct(g, 0)} on the year`}, and controls ${s1(D.ctrl.length, 'company', 'companies')}. ${weak.length ? `Known weaknesses: ${list(weak)}.` : 'No weaknesses are known, which is not the same as none.'} ${live ? `Currently bidding for ${S.cos[live.tgt].name}.` : ds.length ? `Has won ${num(won)} of ${s1(ds.length, 'contest')} on record.` : 'Has not made a public bid on record.'}`,
    kpis: [kpi('Net worth', money(D.nw), g == null ? null : spct(g, 0), dir(g)), kpi('Borrowed', money(D.loan), `${pct(lev, 0)} of net worth`, lev > .5 ? 'down' : null),
        kpi('Cash', money(D.cash)), kpi('Controls', num(D.ctrl.length)), kpi('Toward you', mood, null, dir(D.mood, .3)), kpi('Contests won', ds.length ? `${won} of ${ds.length}` : 'n/a')],
    sections: [text('Who this is', D.bio, D.line && `“${D.line}”`, `Style: ${D.style}. Likes ${list(D.likes.map((i) => IND[i]?.name.toLowerCase() || i))}.`),
        nw.length > 3 && line('Net worth', nw.map((_, i) => fmtQtr(S, S.day - (nw.length - 1 - i) * DAYS_QTR)), [{ name: 'Net worth', y: nw }], { yf: 'money' }),
        table('Disclosed holdings', ['name|Company', 'stake|Stake|pct|sub', 'v|Value|money|main'], st, { link: 'co', empty: 'Nothing above the disclosure line.' }),
        table('Companies controlled', ['name|Company', 'ebitda|EBITDA|money|sub', 'lev|Leverage|mult|sub', 'mcap|Market value|money|main'],
          D.ctrl.map((k) => { const f = facts(S, S.cos[k]); return { id: k, name: f.name, ebitda: f.ebitda, lev: f.lev, mcap: f.mcap }; }), { link: 'id', empty: 'None.' }),
        table('Debt holdings', ['name|Issue', 'who|Borrower|text|sub', 'share|Share of issue|pct|main', 'q|Face|money|sub'], D.debts.map((d) => ({ ...d, who: nameOf(S, d.co) })),
          { link: 'co', empty: 'No significant positions in anyone’s debt.' }), table('Contests',
          ['name|Target', 'kind|Type|text|sub', 'd1|Decided|my|sub', 'eqv|Value|money|main', 'out|Result|text|sub'],
          ds.slice(-12).reverse().map((d) => ({ name: d.tgtName, kind: KIND[d.kind], d1: d.d1, eqv: d.eqv || null, out: ['done', 'won'].includes(d.out) ? 'Won' : 'Lost' })),
          { empty: 'None on record.' })],
    act: D.bust ? 'Nothing to fear and nothing to buy. The estate is somebody else’s work.' : live ? `The bid for ${S.cos[live.tgt].name} ties up money and attention. If you want something else ${D.name} wants, now is the time.` : lev > .5 && st[0] ? `A fall in ${st[0].name} would force sales, because the broker lends against it. That is a reason not to own the same shares, or to be ready to buy them.` : D.mood > .3 ? 'On good terms with you, which is worth a telephone call before a contested bid and nothing at all after one.' : `Expect competition for ${list(D.likes.slice(0, 2).map((i) => IND[i]?.name.toLowerCase() || i))}. Buying quietly and below 5% is the only way not to give notice.` };
}
function relval(S, { co: id }) {
  const R = need(M.capArb(S, id)), scan = M.capArbScan(S, 20), loud = scan.find((x) => x.view !== 'Fair' && x.id !== id); return { title: `${R.name}: shares against credit`,
      summary: `${R.msg} ${R.side ? `For ${money(R.hedge.notional)} of protection the hedge is ${num(R.hedge.shares * 1000)}k shares, about ${money(R.hedge.value)}. Carry is ${money(R.carry)} a year.` : scan.some((x) => x.view !== 'Fair') ? 'The table below lists companies where the argument is louder.' : 'Nobody else is arguing today either.'}`,
    kpis: [kpi('Spread implied by the shares', bps(R.equity)), kpi('Default swap', bps(R.cds)), kpi('Gap', bps(R.gap), spct(R.rel, 0)),
        kpi('Hedge per $10m', `${num(R.hedge.shares * 1000)}k shares`), kpi('Carry a year', money(R.carry), null, dir(R.carry))],
    sections: [R.side !== 0 && table('The trade', ['label|Leg'], R.legs), R.side !== 0 && line('Profit if the business changes in value', R.grid.map((g) => g.x),
          [{ name: 'Together', y: R.grid.map((g) => g.net) }, { name: 'Shares', y: R.grid.map((g) => g.eq), dash: true }, { name: 'Default swap', y: R.grid.map((g) => g.cds), dash: true }],
          { xf: 'pct', yf: 'money', numx: true, zero: true }), table('Its bonds against its swap',
          ['name|Issue', 'px|Price|cents|sub', 'z|Spread|bps|sub', 'fair|Fair spread|bps|sub', 'cheap|Cheap by|bps|main', 'basis|Swap less bond|bps|hide'], R.bonds,
          { note: 'Fair spread is the swap’s default risk times each issue’s own loss, plus a normal premium for being hard to sell. A loan above par looks cheap here because the borrower may repay it at any time, so its spread may not last.' }),
        table('Loudest disagreements in the market', ['name|Company', 'equity|Shares say|bps|sub', 'cds|Swap says|bps|sub', 'gap|Gap|bps|main', 'view|Trade|text|sub'], scan,
          { link: 'id', empty: 'No company owes enough to be argued about.' })],
    act: R.side ? 'Put on both legs or neither. One leg alone is an opinion about the company, which is a different and larger bet.' : loud ? `${loud.name} is the nearest thing to a trade: ${low(loud.view)}.` : 'Leave it alone until the two prices part, which happens when one market has heard something and the other has not.' };
}

// ---------- owners and courts ----------
function owners(S, { co: id }) {
  const co = S.cos[id], O = ownersOf(S, co), named = O.filter((r) => r.id), inst = sum(named, (r) => r.stake), T = [], cut = S.day - 2 * DAYS_QTR;
  for (const k in S.flags.ma?.stk || {}) { const c = S.cos[k]; if (!c || c.status !== 'public') continue;
    for (const f of Q.filed(S, k)) if (f.day > 0) T.push({ id: k, name: c.name, who: f.name, stake: f.stake, day: f.day, v: f.stake * cap(c), gain: null }); } T.sort(by((r) => -r.day));
  const wire = S.news.filter((n) => ['stake_13d', 'stake_exit', 'greenmail', 'proxy_start'].includes(n.key) && n.d >= cut).slice(-25).reverse(), big = named[0], ch = co.def,
    need = co.shares * .5 - (co.holders.P || 0), rest = publicFloat(co), days = need > 0 ? need / Math.max(co.adv * .2, 1e-9) : 0;
  return { title: `${co.name}: who owns it`,
      summary: `${co.name} has ${num(co.shares, 1)}m shares, ${rest / co.shares > .995 && rest < co.shares ? 'nearly all' : pct(rest / co.shares, 0)} of them in public hands. ${big ? `The largest known holder is ${big.id === 'P' ? 'you' : big.name}, with ${pct(big.stake)}.` : 'Nobody has admitted to a meaningful stake.'} ${co.ctrl ? (co.ctrl === 'P' ? 'You are in control.' : `${nameOf(S, co.ctrl)} is in control.`) : inCourt(co) ? 'The company is in chapter 11, so the court is in charge.' : 'Nobody is in control, which management finds restful.'} ${T.length ? `Across the market, ${s1(T.filter((t) => t.day >= cut).length, 'stake')} above 5% ${T.filter((t) => t.day >= cut).length === 1 ? 'was' : 'were'} disclosed in the last six months.` : 'There have been no filings above 5% lately.'}`,
    kpis: [kpi('Free float', pct(rest / co.shares, 0)), kpi('Largest holder', big ? pct(big.stake) : 'None', big?.name), kpi('Named holders', pct(inst, 0)),
        kpi('Short interest', pct((co.short || 0) / Math.max(rest, 1e-9)), 'of the float'),
        kpi('Defences', [ch.pill && `pill at ${pct(ch.pill, 0)}`, ch.stag && 'staggered board', ch.chute && 'parachutes'].filter(Boolean).join(', ') || 'None'),
        inCourt(co) ? kpi('Standing', 'Last in line', 'behind the creditors', 'down') : kpi('Days to buy half', need <= 0 ? 'Done' : rest < need ? 'Not in the market' : num(days), 'at a fifth of volume')],
    sections: [table('Holders of record', ['name|Holder', 'stake|Stake|pct|main', 'v|Value|money|sub', 'note|Status|text|sub'], O,
          { note: 'Stakes above 5% must be disclosed within five trading days. Until then they are nobody’s business.' }),
        table('Disclosed stakes across the market', ['name|Company', 'who|Holder|text|sub', 'stake|Stake|pct|main', 'v|Value|money|sub', 'day|Filed|date|sub'], T.slice(0, 40),
          { link: 'id', empty: 'No one has crossed 5% of anything since the records begin.' }),
        table('On the wire', ['d|Date|date|sub', 'hl|Headline|text|title'], wire, { empty: 'Quiet. Either nobody is buying or nobody has filed.' }),
        !inCourt(co) && rest >= need && need > 0 && text('What control would take',
          `Half the shares is ${num(need, 1)}m, about ${money(need * co.px)} at today’s price and rather more by the end. At a fifth of daily volume that is ${s1(Math.ceil(days), 'trading day')} of buying, with a filing required on the way past 5%.${ch.pill ? ` The rights plan goes off at ${pct(ch.pill, 0)}.` : ''}`)],
    act: inCourt(co) ? 'In chapter 11 the votes are worth little: shareholders come last and most plans cancel them. Control is bought through the debt.' : co.ctrl === 'P' ? `Control is yours. ${co.def.pill ? 'The pill now protects you.' : co.boardBy === 'P' && groupStake(S, 'P', co) <= .5 ? 'You hold it through the board you elected, and keep it while you hold at least 8% and nobody buys half.' : 'Selling below half gives it back.'}` : co.ctrl ? `The board answers to ${nameOf(S, co.ctrl)}, so an offer has to be made there first.` : need > 0 && rest < need ? `The market cannot sell you half. ${big ? `${big.name} would have to, so the offer goes there.` : 'An offer to every holder is the only way.'}` : days > 260 ? 'Buying that much in the market takes too long to stay secret. An offer to every holder is quicker and more honest.' : `Up to 5% you owe nobody an explanation. Past it, decide first whether you want ${ch.stag ? 'to spend two annual meetings winning the board' : 'the company or only a better price for the shares'}.` };
}
function docketReport(S) {
  const D = LEGAL.docket?.(S, { all: true }) || [], open = D.filter((s) => s.status === 'open'), mine = D.filter((s) => s.seat), my = mine.filter((s) => s.status === 'open'),
    exp = sum(my.filter((s) => s.seat === 'dft'), (s) => s.ev), gain = sum(my.filter((s) => s.seat === 'plf'), (s) => s.ev), H = LEGAL.heatView?.(S, 'P'),
    past1 = D.filter((s) => s.status !== 'open'), row = (s) => ({ id: s.co, title: s.title, seat: s.seat === 'plf' ? 'You are suing' : s.seat === 'dft' ? 'You are being sued' : '',
        amt: s.amt, est: s.est, ev: s.ev, due: s.due, stage: s.status === 'open' ? (s.offer ? 'Offer on the table' : s.stage || 'Filed') : closing(s), judge: s.judge }), closing = (s) => { const c = s.closed, l = c?.label; return s.status === 'lose' && (!l || l === 'Nothing to pay') ? 'Plaintiff lost' : !l ? 'Closed' : c.amt ? `${l.replace(/ cash$/, '')} ${money(c.amt)}` : l; },
    big = [...open].sort(by((s) => -s.amt))[0];
  return { title: 'Litigation docket',
      summary: `${none(open.length, 'case')} ${open.length === 1 ? 'is' : 'are'} open across the market${open.length ? `, claiming ${money(sum(open, (s) => s.amt))}` : ''}. ${my.length ? `You are party to ${s1(my.length, 'case')}: counsel’s expected cost is ${money(exp)}${gain > 0 ? ` and expected recovery ${money(gain)}` : ''}.` : open.length ? 'None of them concerns you, which will be corrected in time.' : ''} ${big ? `The largest is ${big.title}, for ${money(big.amt)}.` : 'The courts are taking the opportunity to catch up.'}`,
    kpis: [kpi('Open cases', num(open.length)), kpi('Yours', num(my.length), null, my.length ? 'warn' : null), kpi('Expected cost to you', money(exp), null, exp > 0 ? 'down' : null),
        kpi('Expected recovery', money(gain), null, gain > 0 ? 'up' : null), H?.heat != null && kpi('Regulatory attention', num(H.heat), 'of 100',
          H.heat > 50 ? 'down' : null)].filter(Boolean),
    sections: [table('Your cases', ['title|Case', 'seat|Position|text|sub', 'amt|Claimed|money|sub', 'est|Plaintiff’s odds|pct|main', 'ev|Worth on paper|money|sub',
            'due|Decision by|date|sub', 'judge|Judge|text|hide'], my.map(row), { link: 'id', empty: 'Nobody is suing you. Counsel has asked us to add “that we know of”.' }),
        my.length > 0 && table('Counsel advises', ['title|Case', 'a|Advice|text|main'], my.map((s) => ({ title: s.title, a: s.advice }))),
        table('Everybody else’s', ['title|Case', 'amt|Claimed|money|main', 'est|Plaintiff’s odds|pct|sub', 'due|Decision by|date|sub', 'judge|Judge|text|hide'],
          open.filter((s) => !s.seat).sort(by((s) => -s.amt)).slice(0, 25).map(row), { link: 'id', empty: 'Peace has broken out.' }),
        table('Recently decided', ['title|Case', 'stage|Outcome|text|main', 'amt|Claimed|money|sub'], past1.slice(0, 15).map(row), { empty: 'Nothing decided lately.' })],
    act: my.some((s) => s.offer) ? 'There is an offer on the table. Compare it with the figure on paper less what the months until judgment will cost.' : my.length ? 'Settle what is expensive to fight and likely to be lost. The rest can wait for the judge.' : big ? `A judgment against ${S.cos[big.co]?.name || 'a company'} moves its shares on the day. The decision date above is public, and so is everybody’s guess.` : 'Nothing to settle and nobody to pay.' };
}

// ---------- the player's affairs ----------
// economic interest, through every company in between
function lookThrough(S, who, co, depth = 0) { let s = 0; for (const k in co.holders) { const w = co.holders[k] / co.shares; if (k === who) s += w;
    else if (S.cos[k] && depth < 6) s += w * lookThrough(S, who, S.cos[k], depth + 1); } return s; }
function empire(S) {
  const ids = groupOf(S, 'P'); if (!ids.length) refuse('You control nothing yet. Consolidated statements need something to consolidate.');
  const G = new Set(ids), R = ids.map((id) => { const co = S.cos[id], f = facts(S, co), w = lookThrough(S, 'P', co),
        intra = sum(debtsOf(S, co), (d) => sum(Object.keys(d.holders), (k) => (G.has(k) ? d.holders[k] : 0))),
        intraInt = sum(debtsOf(S, co), (d) => sum(Object.keys(d.holders), (k) => (G.has(k) ? d.holders[k] * effCpn(S, d) : 0))); let sub = 0;
      for (const k in co.port.eq) if (G.has(k)) sub += co.port.eq[k].q * S.cos[k].px;
      for (const k in co.port.debt) if (S.debts[k] && G.has(S.debts[k].co)) sub += co.port.debt[k].q * S.debts[k].px;
      return { id, name: co.name, votes: groupStake(S, 'P', co), w, rev: f.rev, ebitda: f.ebitda, da: f.da, int: f.int - intraInt, inc: (f.ttm?.inc || 0) - intraInt, capex: f.capex,
          ni: f.ni, fcf: f.fcf, debt: f.debt - intra, cash: f.cash, inv: Math.max(0, f.inv - sub), lev: f.lev, cov: f.cov, mcap: f.mcap, stake: w * f.mcap, pd: f.pd, rat: RATINGS[co.rat],
          intra, status: co.status === 'ch11' ? 'Chapter 11' : co.status === 'private' ? 'Private' : 'Listed' }; }).sort(by((r) => -r.stake));
  const K = [['Revenue', 'rev'], ['EBITDA', 'ebitda'], ['Depreciation', 'da', -1], ['Interest', 'int', -1], ['Net income', 'ni'], ['Capital spending', 'capex', -1],
      ['Free cash flow', 'fcf'], ['Cash', 'cash'], ['Outside investments', 'inv'], ['Outside debt', 'debt', -1], ['Market value of equity', 'mcap']],
    st = K.map(([label, k, sg = 1]) => { const g = sum(R, (r) => r[k]) * sg, p = sum(R, (r) => r[k] * r.w) * sg; return { label, gross: g, prop: p, minority: g - p }; }),
    v = (k) => st.find((s) => s.label === k), lev = v('EBITDA').gross > 0 ? -v('Outside debt').gross / v('EBITDA').gross : null,
    plev = v('EBITDA').prop > 0 ? -v('Outside debt').prop / v('EBITDA').prop : null, nw = account(S, 'P').nw, L = ladder(S, ids.map((i) => S.cos[i]), (c) => c.name), hist = {};
  for (const id of ids) for (const q of S.cos[id].q.slice(-16)) { const k = Math.floor(q.d / DAYS_QTR); (hist[k] ||= { r: 0, e: 0, n: 0 }).r += q.rev; hist[k].e += q.ebitda; hist[k].n++;
    } const top = Math.max(0, ...Object.values(hist).map((x) => x.n)), hs = Object.keys(hist).map(Number).sort((a, b) => a - b).filter((k) => hist[k].n === top),
    court = R.filter((r) => r.status === 'Chapter 11'), weak = R.filter((r) => r.pd > .05 && r.status !== 'Chapter 11'), idle = [...R].filter((r) => r.status !== 'Chapter 11' && r.cash > Math.max(5, r.ebitda * .5) && r.cash > r.debt * .5).sort(by((r) => -r.cash))[0], dv = sum(ids, (i) => (S.cos[i].holders.P || 0) * S.cos[i].div);
  if (L.series.length > 7) { const s = [...L.series].sort(by((x) => -sum(x.v))), o = s.slice(6);
    L.series = [...s.slice(0, 6), { name: 'Others', v: L.ys.map((_, i) => sum(o, (x) => x.v[i])) }]; }
  return { title: 'Your empire, consolidated',
      summary: `You control ${s1(ids.length, 'company', 'companies')} with revenue of ${money(v('Revenue').gross)} and EBITDA of ${money(v('EBITDA').gross)}. Your own share of that EBITDA is ${money(v('EBITDA').prop)}, because you run all of it and own ${pct(v('EBITDA').gross ? clamp(v('EBITDA').prop / v('EBITDA').gross, 0, 1) : 0, 0)}. ${lev == null ? '' : `The group owes outsiders ${money(-v('Outside debt').gross)}, ${mult(lev)} EBITDA${plev != null && Math.abs(plev - lev) > .3 ? `, or ${mult(plev)} on your share` : ''}.`} ${court.length ? `${list(court.map((r) => r.name))} ${court.length === 1 ? 'is' : 'are'} in chapter 11, where the court has the last word.` : ''} ${weak.length ? `${list(weak.slice(0, 3).map((r) => r.name))} need${weak.length === 1 ? 's' : ''} attention: the credit market says so.` : court.length ? '' : 'None of them is in difficulty today.'}`,
    kpis: [kpi('Companies', num(ids.length)), kpi('EBITDA', money(v('EBITDA').gross), `${money(v('EBITDA').prop)} yours`),
        kpi('Outside debt', money(-v('Outside debt').gross), lev == null ? null : `${mult(lev)} EBITDA`),
        kpi('Your equity in it', money(sum(R, (r) => r.stake)), nw > 0 ? `${pct(sum(R, (r) => r.stake) / nw, 0)} of net worth` : null),
        kpi('Free cash flow', money(v('Free cash flow').gross), null, dir(v('Free cash flow').gross)), kpi('Dividends to you', money(dv), 'a year')],
    sections: [table('Consolidated, two ways', ['label|Item', 'gross|All of it|money|main', 'prop|Your share|money|sub', 'minority|Other owners|money|sub'], st,
          { note: 'Loans and shareholdings between your companies are eliminated. Your share follows ownership through every company in the chain.' }),
        table('Company by company', ['name|Company', 'votes|Votes|pct|sub', 'w|Economic|pct|sub', 'ebitda|EBITDA|money|sub', 'debt|Outside debt|money|hide', 'lev|Leverage|mult|sub',
            'fcf|Free cash flow|money|hide', 'rat|Rating|text|hide', 'mcap|Market value|money|hide', 'stake|Your stake|money|main'], R, { link: 'id' }),
        bar('EBITDA by company', R.slice(0, 12).map((r) => r.name), [{ name: 'Yours', v: R.slice(0, 12).map((r) => r.ebitda * r.w) },
            { name: 'Other owners', v: R.slice(0, 12).map((r) => r.ebitda * (1 - r.w)) }], { stacked: true, horiz: true, yf: 'money' }),
        L.series.length > 0 && bar('Group maturities', L.cats, L.series, { stacked: true, yf: 'money' }),
        hs.length > 2 && line('Quarterly EBITDA of today’s companies', hs.map((k) => fmtQtr(S, k * DAYS_QTR)), [{ name: 'EBITDA', y: hs.map((k) => hist[k].e) }],
          { yf: 'money', note: 'As though you had always owned them.' })],
    act: court.length ? `Start at the court page. Until ${court[0].name} has a plan, your shares in it are an option held at the pleasure of its creditors.` : weak.length ? `Start with ${weak[0].name}. Its documents report says what the lenders allow, and its credit report how long there is.` : idle ? `${idle.name} holds ${money(idle.cash)} in cash. It can retire debt, buy something or be paid out, of which ${pct(idle.w, 0)} would reach you.` : `The group makes ${money(Math.max(0, v('Free cash flow').gross))} a year after everything. Decide where it goes before the chief executives do.` };
}
function positions(S, eid) { // everything held, with cost, mark and gain, in $m
  const e = ent(S, eid), P = e.port, out = [], add = (kind, id, name, q, mv, cost, day,
      co = null) => out.push({ kind, id, co, name, q, mv, cost, pnl: mv - cost, day, held: day == null ? null : S.day - day });
  for (const k in P.eq) { const p = P.eq[k], co = S.cos[k]; if (co) add(p.q < 0 ? 'Short' : 'Shares', k, co.name, p.q, p.q * (co.pv ? worth(S, e, co) : co.px), p.cost, p.day, k);
    } for (const k in P.debt) { const p = P.debt[k], D = S.debts[k]; if (D) add('Debt', k, `${S.cos[D.co].name}, ${D.name}`, p.q, p.q * carry(S, e, D), p.cost, p.day, D.co);
    } for (const k in P.gov) { const p = P.gov[k], g = S.govs[k]; if (g) add('Treasury', k, g.name, p.q, p.q * g.px, p.cost, p.day); }
  if (eid === 'P') for (const k in P.muni) { const p = P.muni[k], b = S.muni?.bd[k]; if (!b) continue; add('Municipal', k, MU.bondName(S, b), p.q, p.q * b.px, muniBasis(S, b, p), p.day); out.at(-1).ord = muniGain(S, b, p, p.q, b.px).ord; } // cost: what is left of it. ord: discount that will be taxed as income
  // futures settle daily, so only today's variation is still unrealised
  for (const x of DV.derivBook?.(S, eid) || []) out.push({ kind: { opt: 'Option', fut: 'Future' }[x.kind] || 'Swap', id: x.id, co: x.co || (x.und?.t === 'eq' ? x.und.id : null),
        name: x.label, q: x.q ?? x.n, mv: x.mv, cost: x.mv - (x.kind === 'fut' ? x.mv : x.pnl), pnl: x.kind === 'fut' ? x.mv : x.pnl, all: x.pnl, day: null, held: null }); return out;
}
const WINDOW = { w: ['a week', 5], m: ['a month', 21], q: ['a quarter', 65], h: ['nine months', 194] };
function portfolio(S, { eid, window: win }) {
  // what the position was worth n days ago, or what it cost if it is younger than that
  const e = ent(S, eid), A = account(S, eid), X = positions(S, eid), [lab, n] = WINDOW[win], start = CAREER.startCash?.(S) ?? 0, you = eid === 'P', then = (x) => {
    if (x.day != null && S.day - x.day < n) return x.cost; if (x.kind === 'Shares' || x.kind === 'Short') { const p = S.cos[x.id].pd.at(-1 - n); return p == null ? x.cost : x.q * p;
      } if (x.kind === 'Debt') { const h = S.debts[x.id].hist, p = h.at(-1 - Math.round(n / 5)); return p == null ? x.cost : x.q * p; }
    if (x.kind === 'Municipal') { const p = S.muni.bd[x.id].w.at(-1 - Math.round(n / 5)); return p == null ? x.cost : x.q * p; } return null; };
  for (const x of X) { const t = then(x); x.win = t == null ? null : x.mv - t; x.wt = x.mv / Math.max(Math.abs(A.nw), 1e-9); } const cf = e.cf,
    known = { inc: 'Interest and dividends received, less interest bought', int: 'Interest on cash, less margin interest', fee: 'Fees and stock borrow', other: 'Everything else' }, // not 'deal': the price of a company bought whole is in there with the lawyers, and is not lost. It stays in what is left over, against the shares it bought
   
    gain = A.nw - start, un = sum(X, (x) => x.pnl), tax = (cf.tax || 0) - A.tax, parts = Object.keys(known).filter((k) => Math.abs(cf[k] || 0) > 1e-9).map((k) => ({ label: known[k],
          v: cf[k] })), real = gain - un - tax - A.accr - sum(parts, (p) => p.v);
  const S1 = [...X].sort(by((x) => -x.mv)), W = X.filter((x) => x.win != null), best = [...W].sort(by((x) => -x.win)), kinds = {};
  for (const x of X) { const k = (kinds[x.kind] ||= { kind: x.kind, n: 0, mv: 0, pnl: 0, win: 0 }); k.n++; k.mv += x.mv; k.pnl += x.pnl; k.win += x.win || 0; } const bs = {};
  for (const x of X) if (x.co && S.cos[x.co]) { const k = IND[S.cos[x.co].ind].sec, b = (bs[k] ||= { k, mv: 0, win: 0, pnl: 0 }); b.mv += x.mv; b.win += x.win || 0; b.pnl += x.pnl;
    } const tw = sum(W, (x) => x.win), sec = Object.values(bs).sort(by((b) => -Math.abs(b.mv)));
  return { title: you ? 'Your portfolio' : `${poss(nameOf(S, eid))} portfolio`,
      summary: `${you ? `You are worth ${money(A.nw)}` : `${nameOf(S, eid)} holds ${money(A.nw)} of cash and investments`}${X.length ? ` across ${s1(X.length, 'position')}` : A.cash < 0 ? ' and hold nothing' : ', all of it in cash'}${!you || start <= 0 ? '' : Math.abs(A.nw / start - 1) < .005 ? ', where you started' : `, ${spct(A.nw / start - 1, 0)} since the start`}. ${X.length ? `Positions held today ${tw >= 0 ? 'made' : 'lost'} ${money(Math.abs(tw))} over ${lab}.` : A.cash < 0 ? '' : 'Cash is a position, and at the moment it is the only one.'} ${best[0]?.win > 0 ? `${best[0].name} did the most good, ${money(best[0].win)}` : ''}${best.at(-1)?.win < 0 ? `${best[0]?.win > 0 ? '; ' : ''}${best.at(-1).name} did the most harm, ${money(-best.at(-1).win)}` : ''}${best.length && (best[0].win > 0 || best.at(-1).win < 0) ? '.' : ''} ${A.loan > 0 ? (you && A.nw <= 0 ? `The prime broker is owed ${money(A.loan)} and there is nothing left to sell for it.` : `${money(A.loan)} is borrowed from the prime broker, who is watching.`) : ''}`,
    kpis: [kpi(you ? 'Net worth' : 'Cash and investments', money(A.nw), you && start > 0 ? spct(A.nw / start - 1, 0) : null, you ? dir(gain) : null),
        kpi(A.cash < 0 ? 'Margin loan' : 'Cash', money(Math.abs(A.cash)), null, A.cash < 0 ? 'warn' : null), kpi('Unrealised gain', money(un), null, dir(un)),
        kpi(`Last ${lab.replace(/^an? /, '')}`, money(tw), null, dir(tw)), you && (A.excess < 0 ? kpi('Margin call', money(-A.excess), 'outstanding', 'down') : kpi('Room before a margin call', money(A.excess), null, A.excess < A.nw * .1 ? 'down' : null)),
        you && kpi('Accrued tax', money(A.tax))],
    sections: [you && falls('Where the money came from', [{ label: 'Starting cash', v: start, total: true }, { label: 'Realised gains, after the costs of dealing and of bids', v: real },
            { label: 'Unrealised gains', v: un }, ...parts, ...(Math.abs(A.accr) > 1e-9 ? [{ label: 'Interest earned, not yet paid', v: A.accr }] : []), { label: 'Tax, paid and accrued', v: tax }, { label: 'Net worth', v: A.nw, total: true }]),
        table('Holdings', ['name|Position', 'kind|Type|text|sub', 'mv|Value|money|main', `wt|${you ? 'Of net worth' : 'Of the book'}|pct|sub`, 'cost|Cost|money|hide', 'pnl|Gain|money|sub',
            `win|Over ${lab}|money|sub`, 'held|Days held|num|hide'], S1, { link: 'co', empty: 'Nothing. Buy something, or sell something you do not have.', note: A.accr > .0005 ? `Bonds and loans are shown at their quoted price. The ${money(A.accr)} of interest they have earned and not yet paid is ${you ? 'in your net worth' : 'in the total'} as well.` : '' }),
        best.length > 1 && bar(`Gains and losses over ${lab}`, [...best.slice(0, 6), ...best.slice(6).slice(-6)].map((x) => x.name),
          [{ name: 'Gain', v: [...best.slice(0, 6), ...best.slice(6).slice(-6)].map((x) => x.win) }], { horiz: true, signed: true, yf: 'money' }),
        table('By type', ['kind|Type', 'n|Positions|num|sub', 'mv|Value|money|main', 'win|Over the period|money|sub', 'pnl|Since bought|money|sub'], Object.values(kinds),
          { empty: 'Only cash.' }), table('By sector', ['k|Sector', 'mv|Value|money|main', 'win|Over the period|money|sub', 'pnl|Since bought|money|sub'], sec,
          { empty: 'No sector exposure.' })],
    act: !you ? (X.length ? 'These belong to the company and to its creditors before they belong to you. Selling them raises cash for the business; only a dividend raises it for you.' : 'The company holds no investments. Its cash is for the business until somebody declares a dividend.')
      : A.excess < 0 ? (X.length ? 'Post cash or sell something liquid within three trading days of the call. After that the broker chooses, and does not choose well.' : 'There is nothing left to sell. What remains is a negotiation.')
      : A.loan > 0 && A.excess < A.equity * .25 ? `Raise cash now, while you choose what goes. ${S1[0] ? `The largest position is ${S1[0].name}.` : ''}`
      : S1[0] && S1[0].mv > A.nw * .35 ? `${S1[0].name} is ${pct(S1[0].wt, 0)} of what you are worth. ${S1[0].co && S.cos[S1[0].co]?.ctrl === 'P' && pos(S, 'P', S1[0].co) > S.cos[S1[0].co].shares * .51 ? 'You can sell down to just over half and still be in control.' : 'If you would not buy that much of it today, the risk report prices the hedges.'}`
      : A.cash > A.nw * .7 ? 'Most of you is in cash, which earns a little under the policy rate and never surprises anyone.' : 'Sell what you would not buy today at today’s price. The gain since you bought it is a tax question and nothing more.' };
}
function outlook(S, { eid, years, scenario }) {
  const P = need(F.monteCarloPortfolio?.(S, eid, { years, n: 800, scenario }), 'The portfolio projection'), f = P.fan || P.nw || null, A = account(S, eid), K = f ? f.p50.length - 1 : 0,
    g = CAREER.benchmark?.(S), yrs1 = g?.years >= 1, call = P.mcall?.at(-1).y || 0, bad = (P.contrib || []).filter((x) => x.tail < 0), hurt = -sum(bad, (x) => x.tail) || 1; const you = eid === 'P', what = you ? 'Net worth' : 'Cash and investments', gap = RISK.gapRisk(S, eid);
  return { title: `${you ? '' : `${nameOf(S, eid)}: `}${what}, projected`,
      summary: `${P.msg} Assumes the book is held as it stands and nobody does anything clever. Scenario: ${low(P.scenario?.name || 'consensus')}.${gap ? ` ${gap.msg}` : ''}`,
    kpis: [kpi(`${what} today`, money(A.nw)), f && kpi('Median', money(f.p50[K]), A.nw > 0 ? spct(f.p50[K] / A.nw - 1, 0) : null, dir(f.p50[K] - A.nw)),
        f && kpi('One in twenty, worse', money(f.p5[K]), null, 'down'), f && kpi('One in twenty, better', money(f.p95[K]), null, 'up'),
        you && P.mcall && (A.excess < 0 ? kpi('Margin call', 'Now', money(-A.excess), 'down') : kpi('Chance of a margin call', pct(call, 0))), gap && kpi('An air pocket, today', money(gap.pnl), 'not in the odds', 'down'), g && eid === 'P' && kpi('Growth so far', yrs1 ? `${pct(g.you.cagr)} a year` : spct(g.you.mult - 1),
          `index ${yrs1 ? pct(g.index.cagr) : spct(g.index.mult - 1)}`)].filter(Boolean),
    sections: [f && fan(what, f, { yf: 'money', refs: [{ y: A.nw, label: 'Today' }] }),
        you && P.mcall && line('Chance of having had a margin call', P.mcall.map((x) => f.labels[Math.round(x.x * 12)] ?? ''), [{ name: 'Chance', y: P.mcall.map((x) => x.y) }],
          { yf: 'pct', zero: true }), table('What drives the bad outcomes', ['label|Position', 'mv|Value|money|sub', 'mean|Expected gain|money|sub',
            'tail|In the worst twentieth|money|main', 'share|Share of the damage|pct|sub'], bad.map((x) => ({ ...x, share: -x.tail / hurt })).slice(0, 15), { empty: 'Nothing here loses money in the worst twentieth. That is what cash is for.' })],
    act: you && A.nw <= 0 ? 'The projection has nothing to work with. The broker’s view is the one that counts.' : call > .1 ? 'Cutting the loan costs less when you choose the day. The risk report says which move would force it.' : f && A.nw > 0 && f.p5[K] < A.nw * .75 && bad[0] ? `If the bad twentieth is more than you could bear, ${bad[0].label} is the place to cut or to hedge.` : f && Math.abs(f.p95[K] - f.p5[K]) < Math.abs(A.nw) * .05 ? 'So narrow a range means the book is nearly all cash. It will not ruin you, and it will not make you either.' : 'Nothing here calls for action. Look again when the largest position changes.' };
}
function taxReport(S) {
  const e = S.ents.P, t = e.tax, accr = account(S, 'P').accr, now = accruedTax(S, 'P', accr), X = positions(S, 'P').filter((x) => x.kind !== 'Future'), T = (d) => accruedTax({ ents: { P: { tax: d } }, cos: {} }, 'P', accr), hand = Math.max(0, (t.carry || 0) - t.st - t.lt),
    long = (x) => x.held != null && x.held >= DAYS_YR && x.kind !== 'Short', cap = (x) => x.pnl - (x.ord || 0), own = sum(X, (x) => x.ord || 0), st = sum(X.filter((x) => !long(x)), cap), lt = sum(X.filter(long), cap), ex = S.muni?.ex, last = ex?.last,
    all = T({ ...t, st: t.st + st, lt: t.lt + lt, ord: t.ord + own }), loss = X.filter((x) => x.pnl < 0),
    save = now - T({ ...t, st: t.st + sum(loss.filter((x) => !long(x)), (x) => x.pnl), lt: t.lt + sum(loss.filter(long), (x) => x.pnl) }), due = S.day + (DAYS_YR - (S.day % DAYS_YR)),
    soon = X.filter((x) => x.pnl > 0 && x.held != null && x.kind !== 'Short' && x.held < DAYS_YR && DAYS_YR - x.held <= 90).map((x) => ({ ...x, wait: DAYS_YR - x.held,
          saves: x.pnl * (PTAX.st - PTAX.lt) })), left = (due - S.day) / DAYS_YR, run = (k) => t[k] / Math.max(1 - left, .05), proj = T({ ...t, ord: run('ord'), div: run('div') }), amt = (f) => t[f] + (f === 'ord' ? accr : 0), best1 = [...soon].sort(by((x) => -x.saves))[0];
  return { title: 'Tax report',
      summary: `You owe ${money(now)} so far this year, due on ${fmtDate(S, due)}. ${[t.st, t.lt].every((x) => Math.abs(x) < .0005) ? 'Nothing has been sold at a gain or a loss' : `Realised ${t.st + t.lt < 0 ? 'results' : 'gains'} are ${money(t.st)} short-term and ${money(t.lt)} long-term`}${t.carry > 0 ? `, with ${money(t.carry)} of old losses still to use` : ''}. ${X.length ? `Selling everything today would take the bill to ${money(all)}.` : ''} ${loss.length && save > .001 ? `Selling the losers would cut it by ${money(save)}, which is the only sense in which they are assets.` : hand > .0005 ? `You have ${money(hand)} of losses in hand, so the next ${money(hand)} of gains costs nothing. What is unused carries forward.` : loss.length ? 'The losers are worth nothing to the Treasury today, because there are no gains to set them against.' : X.length ? 'Nothing is under water, so there is nothing to harvest.' : ''}`,
    kpis: [kpi('Due so far', money(now), fmtDate(S, due)), kpi('Projected bill', money(proj), 'if income continues'), kpi('If you sold everything', money(all)),
        kpi('Saved by harvesting', money(Math.max(0, save)), null, save > .001 ? 'up' : null), kpi('Losses carried', money(t.carry || 0)), kpi('Paid to date', money(t.paid || 0))],
    sections: [table('This year', ['k|Type', 'amt|Amount|money|sub', 'rate|Rate|pct|sub', 'tax|Tax|money|main'],
          [['Short-term gains', 'st'], ['Long-term gains', 'lt'], ['Interest, paid and accrued', 'ord'],
            ['Dividends', 'div']].map(([k, f]) => ({ k, amt: amt(f), rate: PTAX[f], tax: Math.max(0, amt(f)) * PTAX[f] })).concat([{ k: 'Losses offset, short against long and carried',
              amt: -(t.carry || 0), rate: null, tax: now - sum(['st', 'lt', 'ord', 'div'], (f) => Math.max(0, amt(f)) * PTAX[f]) }, { k: 'Owed', amt: null, rate: null, tax: now }])),
        ex && (ex.inc > 0 || ex.dis > 0 || own > .0005 || last?.inc > 0) && table('Municipal bonds', ['k|This year', 'amt|Amount|money|main', 'say|What happens to it|text|sub'], [{ k: 'Exempt interest', amt: ex.inc, say: 'not taxed, section 103' }, ex.dis > 0 && { k: 'Margin interest not deducted', amt: ex.dis, say: 'it carries exempt bonds, section 265(a)(2)' }, own > .0005 && { k: 'Discount earned so far', amt: own, say: 'income when sold or repaid, section 1276' }, last?.inc > 0 && { k: `Exempt interest in ${last.y}`, amt: last.inc, say: 'last year' }].filter(Boolean), { note: 'Real places, invented finances.' }),
        table('Nearly long-term', ['name|Position', 'pnl|Gain|money|sub', 'wait|Days to wait|num|main', 'saves|Tax saved by waiting|money|sub'], soon,
          { empty: 'No gain is close enough to its first birthday to be worth waiting for.', note: 'A gain held for 260 trading days is taxed at 20% rather than 37%.' }),
        table('Unrealised', ['name|Position', 'kind|Type|text|sub', 'pnl|Gain|money|main', 'term|Term|text|sub', 'tax|Tax if sold alone|money|sub'],
          [...X].sort(by((x) => x.pnl)).map((x) => ({ ...x, term: long(x) ? 'Long' : 'Short', tax: T({ ...t, ord: t.ord + (x.ord || 0), [long(x) ? 'lt' : 'st']: t[long(x) ? 'lt' : 'st'] + cap(x) }) - now })),
          { link: 'co', empty: 'Nothing held, nothing owed on it.' }), text('For those keeping score',
          'Companies pay their own tax at 25% and deduct interest up to 30% of EBITDA. You pay again on the way out. This is called double taxation by the people who pay it and integration by nobody.')],
    act: best1 && best1.saves > .001 ? `Wait ${s1(best1.wait, 'more day')} before selling ${best1.name}: it saves ${money(best1.saves)}.` : save > .001 ? `Losses are useful until ${fmtDate(S, due)}, when this year’s bill is struck. Sell the ones you no longer believe in first.` : hand > .0005 ? (X.some((x) => x.pnl > 0) ? 'A gain you have been putting off can be taken now at no cost.' : 'Losses are worth something only to someone who goes on to make a gain.') : now > .001 ? `Keep ${money(now)} where you can reach it. The Treasury collects on ${fmtDate(S, due)} and does not wait for a better market.` : 'Nothing to pay and nothing to plan. Gains held for 260 trading days will be taxed at 20% and not 37%.' };
}
function risk(S, { eid }) {
  const R = need(RISK.riskReport?.(S, eid), 'The risk desk');
  if (!(R.exposures.gross > 1e-6)) refuse(ent(S, eid).cash < 0 ? `${eid === 'P' ? 'You hold' : `${nameOf(S, eid)} holds`} nothing but a debt of ${money(-ent(S, eid).cash)}. The risk has already happened.` : `${eid === 'P' ? 'You hold' : `${nameOf(S, eid)} holds`} nothing but cash. The risk is inflation, and being thought dull.`);
  const E = R.exposures, V = R.var, St = R.stress?.ok ? R.stress.rows : [], N = Math.max(Math.abs(E.nw), 1e-9), w = St[0], f = [...E.factors].sort(by((x) => -Math.abs(x.pctNW)))[0];
  return { title: `Risk report${eid === 'P' ? '' : `: ${nameOf(S, eid)}`}`,
      summary: `${V?.ok ? V.msg : ''} ${w ? `Of the scenarios tested the worst is ${low(w.label)}, which would ${w.pnl < 0 ? 'cost' : 'earn'} ${money(Math.abs(w.pnl))}${w.call ? ' and bring a margin call' : ''}.` : ''} ${R.margin?.msg || ''} ${E.concentration.effective ? `The book behaves like ${num(E.concentration.effective, 1)} equal positions, whatever the count says.` : ''}`,
    kpis: [kpi('Bad day, one in twenty', V?.ok ? money(V.param.d95) : 'n/a', V?.ok ? `${pct(V.param.d95 / N)} of net worth` : null), kpi('Volatility', V?.ok ? pct(V.vol) : 'n/a', 'a year'),
        kpi('Gross exposure', mult(E.leverage, 2), 'of net worth', E.leverage > 2 ? 'down' : null), kpi('Market beta', num(E.factors[0]?.beta ?? 0, 2)),
        kpi('Margin in use', pct(E.margin.used, 0), null, E.margin.used > .8 ? 'down' : null), kpi('Per basis point', money(E.dv01), 'rates up')],
    sections: [St.length > 0 && bar('What each scenario would do', St.map((s) => s.label), [{ name: 'Gain or loss', v: St.map((s) => s.pnl) }], { horiz: true, signed: true, yf: 'money' }),
        table('Exposure by factor', ['label|Factor', 'unit|For a move of|text|sub', 'pnl|Gain or loss|money|main', 'pctNW|Of net worth|spct|sub'],
          E.factors.filter((x) => Math.abs(x.pnl) > 1e-6 * N), { empty: 'No exposures. Cash has been called many things, but never volatile.',
            note: f && Math.abs(f.pctNW) > 0 ? `Largest sensitivity: ${f.label}.` : '' }),
        V?.ok && bar('Where the risk comes from', V.parts.filter((p) => Math.abs(p.share) > .005).map((p) => p.label),
          [{ name: 'Share of variance', v: V.parts.filter((p) => Math.abs(p.share) > .005).map((p) => p.share) }], { horiz: true, yf: 'pct' }),
        table('Largest names', ['label|Name', 'mv|Net position|money|sub', 'pct|Of net worth|pct|main'], E.concentration.top, { empty: 'None.' }),
        R.margin?.rows?.length > 0 && table('What would bring a margin call', ['label|Move, on its own', 'text|How far|text|main'], R.margin.rows),
        table('Time to sell', ['label|Bucket', 'mv|Value|money|sub', 'pct|Share|pct|main'], E.liquidity.buckets,
          { note: `At a fifth of daily volume. Selling everything at once would cost about ${money(E.liquidity.cost)}.` }),
        table('What would help', ['title|Hedge', 'why|Reason|text|sub', 'cost|Cost|money|main'], (R.hedges?.ideas || []).slice(0, 8).map((x) => ({ ...x, why: x.blocked ? `${x.why} Refused today: ${x.blocked}` : x.why })), { empty: 'Nothing here needs hedging.', note: 'Priced by the desk each would be sent to, and cut to what its limits allow. A negative cost is money received. The Lab will place them.' })],
    act: eid === 'P' && R.margin?.called ? 'Meet the call first. Everything else here assumes that you still own the positions.' : E.concentration.top[0]?.pct > .35 ? `The largest part of this is ${E.concentration.top[0].label}. Owning less of it does more than any hedge above, and costs less.` : w && w.pnl < -N * .25 ? `Decide whether you could sit through a loss of ${money(-w.pnl)}. If not, the time to pay for one of the hedges is while the market does not expect ${low(w.label)}.` : 'Nothing in the scenarios would change your life. There is room for a position you believe in.' };
}
function performance(S) {
  const h = S.hist, t0 = S.flags.t0 || 0, after = h.d.findIndex((d) => d > t0), i0 = Math.max(0, (after < 0 ? h.d.length : after) - 1), x = h.d.slice(i0), nw = h.nw.slice(i0), ix = h.idx.slice(i0), today = account(S, 'P').nw, wk = x.length;
  if (x.at(-1) < S.day) { x.push(S.day); nw.push(today); ix.push(S.idx); } else if (x.length) { nw[nw.length - 1] = today; ix[ix.length - 1] = S.idx; } // the history is weekly; the last point is the account as it stands
  const cash = CAREER.startCash?.(S) || nw[0] || 1; if (wk < 3) refuse('Too early. Performance needs at least three weeks, and so do reputations.');
  const r = (a) => a.slice(1).map((v, i) => (a[i] > 0 ? v / a[i] - 1 : 0)), rn = r(nw), ri = r(ix), avg = (a) => sum(a) / a.length,
    sd = (a) => { const m = avg(a); return Math.sqrt(sum(a, (v) => (v - m) ** 2) / Math.max(1, a.length - 1)); },
    dd = (a) => { let p = -Infinity, d = 0, now = 0; for (const v of a) { p = Math.max(p, v); d = Math.max(d, p > 0 ? 1 - v / p : 0); now = p > 0 ? 1 - v / p : 0; } return [d, now]; },
    yr = (x.at(-1) - x[0]) / DAYS_YR, rf = avg(h.short.slice(i0)), stat = (a, q) => { const g = a.at(-1) / a[0], c = yr >= 1 && g > 0 ? g ** (1 / yr) - 1 : g - 1,
      v = sd(q) * Math.sqrt(52), [m, n] = dd(a); return { g: g - 1, c, v, sh: v > .005 ? (avg(q) * 52 - rf) / v : null, m, n, up: q.filter((z) => z > 0).length / q.length }; },
    Y = stat(nw, rn), I = stat(ix, ri), mi = avg(ri), mn = avg(rn), vi = sum(ri, (v) => (v - mi) ** 2), beta = vi > 0 ? sum(ri, (v, i) => (v - mi) * (rn[i] - mn)) / vi : null,
    B = CAREER.benchmark?.(S), L = AI.leaderboard?.(S) || [], me = L.find((l) => l.id === 'P'), long = yr >= 1, ann = long && Y.g > -1 ? ' a year' : '', yrs = [];
  for (let y = yearOf(S, x[0]); y <= yearOf(S, x.at(-1)); y++) { const a = x.findIndex((d) => yearOf(S, d) === y), b = x.findLastIndex((d) => yearOf(S, d) === y);
    if (b > a) yrs.push({ y: String(y), you: nw[Math.max(a - 1, 0)] > 0 ? nw[b] / nw[Math.max(a - 1, 0)] - 1 : null, idx: ix[b] / ix[Math.max(a - 1, 0)] - 1 });
    } for (const q of yrs) q.diff = q.you == null ? null : q.you - q.idx;
  const row = (k, a, b, f) => ({ k, you: a == null ? 'n/a' : f(a), idx: b == null ? 'n/a' : f(b) });
  return { title: 'Performance',
      summary: `You have turned ${money(cash)} into ${money(nw.at(-1))}, ${spct(Y.c)}${ann}, against ${spct(I.c)} for the index. ${B?.text || ''} ${Y.m >= 1 ? 'At the worst point you owed more than you owned.' : Y.m > .3 ? `At the worst point you were down ${pct(Y.m, 0)}, which the chart remembers even if you do not.` : Y.m < .005 ? 'There has been no bad patch, mostly because nothing has been tried.' : `The deepest hole was ${pct(Y.m, 0)}.`} ${me ? `Among ${num(L.length)} fortunes on the Street yours ranks ${num(me.rank)}.` : ''}`,
    kpis: [kpi('Return', spct(Y.c), ann ? 'a year' : 'to date', dir(Y.c)), kpi('Index', spct(I.c), long ? 'a year' : 'to date', dir(I.c)),
        kpi('Ahead by', spct(Y.c - I.c), null, dir(Y.c - I.c)), kpi('Reward for risk', Y.sh == null ? 'n/a' : num(Y.sh, 2), I.sh == null ? null : `index ${num(I.sh, 2)}`),
        kpi('Deepest loss', pct(Y.m, 0), Y.n > .02 ? `${pct(Y.n, 0)} now` : 'recovered'), me && kpi('Rank', `${me.rank} of ${L.length}`)].filter(Boolean),
    sections: [line('Growth of 100', x, [{ name: 'You', y: base100(nw) }, { name: 'Index', y: base100(ix) }], { xf: 'my', yf: 'num', refs: [{ y: 100, label: 'Start' }] }),
        table('Side by side', ['k|Measure', 'you|You|text|main', 'idx|Index|text|sub'],
          [row('Total return', Y.g, I.g, (v) => spct(v)), row('Volatility', Y.v, I.v, (v) => pct(v)), row('Return per unit of risk', Y.sh, I.sh, (v) => num(v, 2)),
            row('Deepest loss', Y.m, I.m, (v) => pct(v)), row('Weeks that rose', Y.up, I.up, (v) => pct(v, 0)), row('Beta', beta, 1, (v) => num(v, 2))]),
        table('Year by year', ['y|Year', 'you|You|spct|main', 'idx|Index|spct|sub', 'diff|Difference|spct|sub'], yrs),
        table('Against the rivals', ['rank|Rank|num|hide', 'name|Name|text|title', 'nw|Net worth|money|main', 'chg1|One year|spct|sub', 'ctrl|Companies|num|sub'], L)],
    act: nw.at(-1) <= 0 ? 'The record is complete.' : Y.c > I.c + .005 ? `Ahead of the index${Y.v > I.v * 1.3 ? `, on ${mult(Y.v / Math.max(I.v, 1e-9))} its volatility. Some of that is skill and the rest will be asked for back.` : ' without taking more risk than it did. Do more of whatever that was.'}` : Y.c < I.c - .005 ? 'Behind the index. The portfolio report says which positions did it, and whether they are the ones you still believe in.' : 'Level with the index, at a great deal more trouble.' };
}
const PID = Object.fromEntries(Q.PRESETS.map((p) => [p.name, p.id]));
function desk(S) { // the morning note: one page that says where to look
  const L = listed(S), mv = L.map((c) => ({ id: c.id, name: c.name, r: c.p0 > 0 ? c.px / c.p0 - 1 : 0, mcap: cap(c) })).filter((r) => r.mcap > 150).sort(by((r) => -Math.abs(r.r))),
    A = account(S, 'P'), arbs = M.riskArb(S).filter((r) => r.ev > .01 && !r.yours), hot = M.distressedCandidates(S, 999), soon = L.filter((c) => nextReport(S, c) - S.day <= 5).sort(by((c) => -cap(c))),
    news = S.news.filter((n) => n.d >= S.day - 5 && n.imp >= 2).slice(-10).reverse(),
    ideas = Q.PRESETS.map((p) => { const r = Q.screen(S, { ...p, limit: 1 }); return { screen: p.name, n: r.total, top: r.rows[0]?.name || '', id: r.rows[0]?.id || null }; }),
    r = S.idxR || 0, moved = Math.abs(mv[0]?.r || 0) > 5e-5, P = S.ents.P, held = [...groupOf(S, 'P').map((i) => S.cos[i])].sort(by((c) => -c.h)), sick = held.find((c) => pd1(c) > .05 || inCourt(c)), X = groupOf(S, 'P').map((i) => offerOut(S, S.cos[i]) && S.cos[i]).find(Boolean),
    mineSoon = soon.find((c) => P.port.eq[c.id] || c.ctrl === 'P'), bid = S.deals.find((d) => d.announced && d.root !== 'P' && S.cos[d.tgt]?.ctrl === 'P'), first = ideas.filter((x) => x.n > 0 && ['bait', 'cheap', 'conglom'].includes(PID[x.screen]))[0];
  return { title: 'Morning note',
      summary: `${moved ? `The index ${Math.abs(r) < .001 ? 'was flat' : `${r > 0 ? 'rose' : 'fell'} ${pct(Math.abs(r), 1)}`}` : 'Nothing has traded yet'} and volatility stands at ${num(vixOf(S), 1)}. ${moved ? `${mv[0].name} moved most, ${spct(mv[0].r)}.` : ''} ${soon.length ? `${s1(soon.length, 'company', 'companies')} report${soon.length === 1 ? 's' : ''} this week, ${soon[0].name} the largest.` : 'Nobody reports this week.'} ${arbs.length ? `${s1(arbs.length, 'takeover spread')} look${arbs.length === 1 ? 's' : ''} worth holding.` : 'No takeover spread pays for its risk.'}`,
    kpis: [kpi('Index', num(S.idx), spct(r), dir(r)), kpi('10-year yield', pct(yld(S, 10), 2)),
        kpi('Crude oil', fpx(S.cmd.CL.px), spct(S.cmd.CL.px / (S.cmd.CL.p0 || S.cmd.CL.px) - 1), dir(S.cmd.CL.px - (S.cmd.CL.p0 || S.cmd.CL.px))),
        kpi('Credit spreads', mult(S.mac.cr, 2), 'of normal'), kpi('Your net worth', money(A.nw)), kpi('Distressed names', num(hot.length))],
    sections: [table('On the tape', ['name|Company', 'r|Today|spct|main', 'mcap|Market value|money|sub'], moved ? mv.slice(0, 8) : [], { link: 'id', empty: 'The market has not opened.' }),
        table('In the news', ['d|Date|date|sub', 'hl|Headline|text|title'], news, { empty: 'A quiet week. These are remembered later as the last quiet week.' }),
        table('Reporting this week', ['name|Company', 'd|Date|date|main', 'mcap|Market value|money|sub'],
          soon.slice(0, 10).map((c) => ({ id: c.id, name: c.name, d: nextReport(S, c), mcap: cap(c) })), { link: 'id', empty: 'None.' }),
        table('House screens', ['screen|Screen', 'n|Companies|num|main', 'top|At the top|text|sub'], ideas, { link: 'id', note: 'Some take time to fill: nobody has fallen from investment grade, or disappointed after a flotation, until somebody has.' })],
    act: A.excess < 0 ? `The margin desk wants ${money(-A.excess)}. The rest of this page can wait.` : bid ? `${nameOf(S, bid.by)} is bidding for ${S.cos[bid.tgt].name}, which you control. That comes before anything here.` : sick ? `${sick.name}, which you control, ${inCourt(sick) ? 'is in chapter 11' : 'is the one its lenders are watching'}. Start there.` : X ? `The offer to the lenders of ${X.name} is still out. Count the signatures before you read the tape.` : mineSoon ? `You are ${pos(S, 'P', mineSoon.id) < 0 ? 'short' : mineSoon.ctrl === 'P' ? 'in charge of' : 'a holder of'} ${mineSoon.name}, which reports on ${fmtDate(S, nextReport(S, mineSoon))}. ${mineSoon.ctrl === 'P' ? 'You know the figures already and the market does not, so counsel asks you to leave the shares alone.' : 'Decide before then how much of the position you want to keep.'}` : A.cash > A.nw * .7 && first ? `Most of you is still in cash. ${first.top} is at the top of one of the screens above, and its research report is a place to start.` : 'Nothing here is urgent. That is worth knowing too.' };
}

// ---------- the catalogue ----------
const prem = (def = .3) => ({ key: 'premium', type: 'pct', label: 'Premium', min: -.2, max: 1, step: .05, def }),
  top = (def = 20) => ({ key: 'n', type: 'number', label: 'How many', min: 5, max: 60, step: 5, def });
const EID = { key: 'eid', type: 'account', label: 'Account', def: 'P' }, COURSE = { key: 'years', type: 'number', label: 'Years', min: 1, max: 5, step: 1, def: 1 };
const other = (S, id) => listed(S).filter((c) => c.id !== id && !c.ctrl && cap(c) < cap(S.cos[id]) * .6).sort((a,
      b) => (b.ind === S.cos[id].ind) - (a.ind === S.cos[id].ind) || cap(b) - cap(a))[0]?.id;
const R = (id, name, group, blurb, params, body) => ({ id, name, group, blurb, params, run: (S, p) => produce(S, { id, name, params, body }, p) });
export const GROUPS = ['Yours', 'Company', 'Deals', 'Credit', 'Markets', 'Street'];
export const REPORTS = [
  R('morning', 'Morning note', 'Yours', 'One page on what moved, who reports and where to look.', [], desk),
  R('portfolio', 'Portfolio and attribution', 'Yours', 'What you hold, what it made, and where the money came from.',
      [EID, { key: 'window', type: 'select', label: 'Period', options: [['w', 'One week'], ['m', 'One month'], ['q', 'One quarter'], ['h', 'Nine months']], def: 'm' }], portfolio),
  R('performance', 'Performance', 'Yours', 'You against the index and the people you have lunch with.', [], performance),
  R('outlook', 'Net worth, projected', 'Yours', 'Eight hundred futures for the book as it stands.', [EID, COURSE, SCEN], outlook),
  R('risk', 'Risk report', 'Yours', 'What a bad day costs, and what a bad year would.', [EID], risk),
  R('tax', 'Tax report', 'Yours', 'What is owed, what would be, and what waiting saves.', [], taxReport),
  R('empire', 'Empire, consolidated', 'Yours', 'Everything you control, added up twice: all of it, and your share.', [], empire),
  R('research', 'Company research', 'Company', 'The full note: a view, a target, both sides of the argument.', [ANY], research),
  R('statements', 'Financial statements', 'Company', 'Income, cash and balance sheet, as reported.',
      [ANY, { key: 'period', type: 'select', label: 'Periods', options: [['y', 'Years'], ['q', 'Quarters']], def: 'q' }], statements),
  R('comps', 'Comparable companies', 'Company', 'What the market pays for its peers, and what buyers have paid.', [ANY], compsReport),
  R('dcf', 'Discounted cash flow', 'Company', 'Ten years of cash and one large assumption.',
      [ANY, SCEN, { key: 'growth', type: 'pct', label: 'First-year growth', min: -.3, max: .5, step: .01, def: null },
        { key: 'wacc', type: 'pct', label: 'Cost of capital', min: .04, max: .3, step: .005, def: null }], dcfReport),
  R('projection', 'Forecast', 'Company', 'The next few years in the central case and six hundred others.', [ANY, YEARS(3), SCEN], projection),
  R('owners', 'Ownership and filings', 'Company', 'Who holds it, who has filed, and what control would take.', [ANY], owners),
  R('lbo', 'Buyout model', 'Deals', 'Sources, uses, a debt schedule, and what you can afford to pay.',
      [ANY, prem(), { key: 'lev', type: 'number', label: 'Debt / EBITDA, 0 for the most lenders will write', min: 0, max: 10, step: .5, def: 0 },
        { key: 'exit', type: 'number', label: 'Exit multiple, 0 for today’s', min: 0, max: 40, step: .5, def: 0 }, { ...YEARS(5), label: 'Years held' },
        { key: 'save', type: 'money', label: 'Annual cost savings, $m', min: 0, max: 10000, step: 5, def: 0 }], lboReport),
  R('lboscreen', 'Buyout candidates', 'Deals', 'Every listed company run through the model on the same terms.', [prem(), top()], lboScreen),
  R('merger', 'Merger model', 'Deals', 'Accretion, dilution, and who is really paying the premium.',
      [{ key: 'acq', type: 'company', label: 'Buyer', def: defCo }, { key: 'tgt', type: 'company', label: 'Target', def: (S, p) => other(S, p.acq) }, prem(),
        { key: 'cash', type: 'pct', label: 'In cash', min: 0, max: 1, step: .05, def: null }, { key: 'debt', type: 'pct', label: 'Borrowed', min: 0, max: 1, step: .05, def: null },
        { key: 'syn', type: 'money', label: 'Annual savings, $m', min: 0, max: 20000, step: 5, def: null }], mergerReport),
  R('breakup', 'Break-up analysis', 'Deals', 'The divisions one at a time, after tax and after the lawyers.',
      [{ ...ANY, def: (S) => { const d = defCo(S); return S.cos[d]?.segs.length > 1 ? d : M.breakupCandidates(S, 1)[0]?.id || d; } },
        { key: 'premium', type: 'pct', label: 'Bidders’ premium', min: -.2, max: .5, step: .05, def: null }], breakupReport),
  R('breakups', 'Break-up candidates', 'Deals', 'Companies worth more in pieces.', [top()], breakupScreen),
  R('arb', 'Deal tape and risk arbitrage', 'Deals', 'Live bids, their spreads, and what the price thinks of the odds.', [], arb),
  R('league', 'League tables', 'Deals', 'Who buys the most, who fails the most, who owes the most.', [], league),
  R('credit', 'Credit report', 'Credit', 'Leverage, liquidity, covenant headroom and the maturity ladder.', [ANY], credit),
  R('capital', 'Capital structure and recovery', 'Credit', 'Who is owed what, in what order, and where the value runs out.',
      [{ ...ANY, def: (S) => { const d = defCo(S); return totalDebt(S, S.cos[d]) > 1 ? d : M.distressedCandidates(S, 1)[0]?.id || d; } },
        { key: 'drawn', type: 'pct', label: 'Revolver drawn by then', min: 0, max: 1, step: .25, def: 0 }], capstack),
  R('documents', 'What the documents say', 'Credit', 'The loan agreement, translated.', [ANY], documents),
  R('relval', 'Shares against credit', 'Credit', 'When shareholders and lenders disagree about the same company.', [{ ...ANY, def: (S) => M.capArbScan(S, 1)[0]?.id || defCo(S) }], relval),
  R('bond', 'Bond analysis', 'Credit', 'Yield, duration, convexity and a year of holding it.',
      [{ key: 'debt', type: 'debt', label: 'Issue', def: (S) => Object.keys(S.ents.P.port.debt)[0] || Object.values(S.govs).sort(by((g) => Math.abs(g.T - 10)))[0].id }], bond),
  R('creditmkt', 'Credit markets', 'Credit', 'Spreads by rating, defaults, and who is next.', [], creditMarket),
  R('distressed', 'Distressed opportunities', 'Credit', 'Where the debt trades below what it would recover.', [top(30)], distressed),
  R('wall', 'Maturity wall', 'Credit', 'Everything coming due, and who cannot pay it.', [], wall),
  R('sectors', 'Sector map', 'Markets', 'What went up, what went down, and by how much.', [], sectors),
  R('industry', 'Industry report', 'Markets', 'Multiples, margins, concentration and the cycle.', [{ key: 'ind', type: 'industry', label: 'Industry', def: (S) => S.cos[defCo(S)].ind }],
      industry),
  R('calendar', 'Results calendar', 'Markets', 'Who reports when, and who has a habit of surprising.',
      [{ key: 'days', type: 'number', label: 'Trading days ahead', min: 5, max: 65, step: 5, def: 10 },
        { key: 'who', type: 'select', label: 'Companies', options: [['all', 'All listed'], ['near', 'Held or watched'], ['mine', 'Held']], def: 'all' }], calendar),
  R('macro', 'Economic outlook', 'Markets', 'The forecast, the cycle, and the odds of a recession.', [SCEN], macro),
  R('curve', 'Yield curve and rates', 'Markets', 'The curve, its history, and the trades it suggests.', [], curve),
  R('commodity', 'Commodity report', 'Markets', 'Spot, futures curve, and which companies care.', [{ key: 'cmd', type: 'commodity', label: 'Commodity', def: 'CL' }], commodity),
  R('rival', 'Rival dossier', 'Street', 'Holdings, borrowings, temperament and weak points.',
      [{ key: 'rid', type: 'raider', label: 'Rival', def: (S) => AI.leaderboard?.(S).find((r) => r.id !== 'P' && !r.bust)?.id || 'R01' }], rival),
  R('docket', 'Litigation docket', 'Street', 'Who is suing whom, and what counsel thinks of it.', [], docketReport),
];
export const reportById = (id) => REPORTS.find((r) => r.id === id) || null;

// ---------- running one ----------
const TYPES = {
  company: (S, d, v) => (own(S.cos, v) && S.cos[v].status !== 'dead' && !closedBook(S, v) ? v : refuse(own(S.cos,
          v) ? closedBook(S, v) || `${S.cos[v].name} no longer exists. The file has been moved to the basement.` : 'No such company.')), industry: (S, d, v) => (own(IND, v) ? v : refuse('No such industry.')),
    commodity: (S, d, v) => (own(S.cmd, v) ? v : refuse('No such commodity.')),
  raider: (S, d, v) => (own(S.ents, v) && S.ents[v].kind === 'raider' ? v : refuse('No file exists on that person.')),
    debt: (S, d, v) => (own(S.debts, v) && !closedBook(S, S.debts[v].co) || own(S.govs, v) || S.muni && own(S.muni.bd, v) ? v : refuse(own(S.debts, v) ? closedBook(S, S.debts[v].co) : 'No such issue.')),
    account: (S, d, v) => (v === 'P' || (own(S.cos, v) && controls(S, 'P', v)) ? v : refuse('You may only inspect accounts you run.')),
  select: (S, d, v) => (optionsOf(S, d).some((o) => o[0] === v) ? v : refuse(`${d.label}: that is not one of the choices.`)),
};
for (const k of ['number', 'pct', 'money']) TYPES[k] = (S, d, v) => (typeof v !== 'boolean' && Number.isFinite(+v) ? clamp(+v, d.min, d.max) : refuse(`${d.label} needs a number.`));
const optionsOf = (S, d) => (typeof d.options === 'function' ? d.options(S) : d.options || []);
// Choices for a parameter as [[value, label]], ready for a picker. Numbers return [].
export function paramOptions(S, d) {
  const names = (cs) => cs.map((c) => [c.id, c.name]).sort(by((x) => x[1])); if (d.type === 'select') return optionsOf(S, d); if (d.type === 'company') return names(alive(S));
  if (d.type === 'industry') return IND_IDS.map((i) => [i, IND[i].name]).sort(by((x) => x[1])); if (d.type === 'commodity') return CMD_IDS.map((c) => [c, CMD[c].name]);
  if (d.type === 'raider') return names(Object.values(S.ents).filter((e) => e.kind === 'raider'));
  if (d.type === 'account') return [['P', 'Yourself'], ...names(groupOf(S, 'P').map((i) => S.cos[i]))];
  if (d.type === 'debt') return [...Object.values(S.govs).sort(by((g) => g.mat)).map((g) => [g.id, g.name]),
      ...alive(S).flatMap((co) => debtsOf(S, co).filter((x) => x.face > .5 && x.kind !== 'RCF').map((x) => [x.id, `${co.name}, ${x.name}`])).sort(by((x) => x[1])),
      ...Object.values(S.muni?.bd || {}).map((b) => [b.id, `${MU.bondName(S, b)}, ${low(PLEDGE[b.pl].s)}`]).sort(by((x) => x[1]))]; return [];
}
export function defaults(S, id) { const r = reportById(id), p = {}; for (const d of r?.params || []) p[d.key] = typeof d.def === 'function' ? d.def(S, p) : d.def; return p; }
// charts read null as a gap
const scrub = (x) => { if (typeof x === 'string') return flat0(x); if (typeof x === 'number') return Number.isFinite(x) ? x : null; if (Array.isArray(x)) return x.map((v) => (v === undefined ? null : scrub(v)));
  if (x && typeof x === 'object') { const o = {}; for (const k in x) if (x[k] !== undefined && typeof x[k] !== 'function') o[k] = scrub(x[k]); return o; } return x; };
const flat0 = (s) => s.replace(/(^|[^\d.])[−+-](\$?0(?:\.0+)?)(?=$|[^\d.])/g, '$1$2'); // nothing is minus nought
const tidy = (s) => flat0(String(s)).replace(/\s+([.,;])/g, '$1').replace(/\s{2,}/g, ' ').trim();
// s is already our own copy: every cell exists, even if only to be empty
const finish = (S, s) => { const me = S.ents.P.name; if (!s.note) delete s.note; if (s.kind === 'table') for (const row of s.rows) for (const c of s.cols) { row[c.key] ??= null; if (row[c.key] === me) row[c.key] = 'You'; if (c.fmt === 'spct' && row[c.key] < 0 && row[c.key] > -.0005) row[c.key] = 0; } if (s.kind === 'bar') s.cats = s.cats.map((c) => (c === me ? 'You' : c)); return s; };
function produce(S, r, given) { // validate the parameters, write the report, and turn a refusal into a polite one
  const head = { id: r.id, day: S.day, asof: fmtDate(S, S.day) }; try {
    if (given != null && typeof given !== 'object') refuse('Those are not parameters.'); const p = {};
    for (const d of r.params) { const v = given?.[d.key]; if (v == null || v === '') { p[d.key] = typeof d.def === 'function' ? d.def(S, p) : d.def ?? null;
        if (p[d.key] == null && ['company', 'debt'].includes(d.type)) refuse('There is nobody to report on.'); } else p[d.key] = TYPES[d.type](S, d, v); }
    const x = r.body(S, p), end = x.act ? [text('What to do about it', x.act)] : []; return { ok: true, ...head, params: p, title: x.title, summary: tidy(x.summary), kpis: scrub(x.kpis.filter(Boolean)).map((k) => (k.value === S.ents.P.name ? { ...k, value: 'You' } : k.delta === S.ents.P.name ? { ...k, delta: 'You' } : k)),
        sections: scrub([...x.sections, ...end].filter(Boolean)).map((s) => finish(S, s)) };
  } catch (e) { if (!e.polite) throw e; return { ok: false, ...head, msg: e.message, params: { ...(given && typeof given === 'object' ? given : {}) }, title: r.name, summary: e.message,
      kpis: [], sections: [] }; }
}
export function runReport(S, id, params = {}) { const r = reportById(id); return r ? r.run(S, params) : { ok: false, id: null, day: S.day, asof: fmtDate(S, S.day), msg: 'No such report.',
      params: {}, title: 'No such report', summary: 'The research department has never heard of it.', kpis: [], sections: [] }; }
