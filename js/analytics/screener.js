// Asking the market questions. Every metric is something an outsider could look up: the consensus
// run-rate, reported quarters, prices, filings and documents. Companies the player runs are measured
// on management accounts, because the player has them.
import { IND, SECTORS } from '../data/industries.js';
import { clamp, sum, by, median, pct, mult, num, money, bps, cents, px as fpx, DAYS_YR } from '../engine/util.js';
import { segEV, RATINGS, isIG, spreadOf, unfiled, closedBook } from '../engine/valuation.js';
import { debtsOf, publicFloat, root, nameOf, groupStake, groupOf } from '../engine/ledger.js';
import { TAX } from '../engine/company.js';
import * as DV from '../engine/derivs.js';
import { eyes, facts } from './dealmath.js';

// ---------- ingredients ----------
export const ret = (a, n) => { const b = a[a.length - 1 - n]; return a.length > n && b > 0 ? a[a.length - 1] / b - 1 : null; }; // change over n observations
export const yearRet = (a) => (a.length >= 48 ? ret(a, Math.min(52, a.length - 1)) : null); // a year of weekly prices. The career opens on the fifty-second, one short of a full year
const logs = (a, n) => { const k = Math.min(n, a.length - 1), o = []; for (let i = a.length - k; i < a.length; i++) o.push(Math.log(a[i] / a[i - 1])); return o; };
export function volOf(co, n = 65) { const r = logs(co.pd, n); if (r.length < 20) return null; const m = sum(r) / r.length;
  return Math.sqrt(sum(r, (x) => (x - m) ** 2) / (r.length - 1) * DAYS_YR); }
export function betaOf(S, co, n = 130) {
  const k = Math.min(n, co.pd.length - 1, (S.idxd?.length || 0) - 1); if (k < 30) return null; const x = logs(S.idxd, k), y = logs(co.pd, k), mx = sum(x) / k, my = sum(y) / k;
  let c = 0, v = 0; for (let i = 0; i < k; i++) { c += (x[i] - mx) * (y[i] - my); v += (x[i] - mx) ** 2; } return v > 0 ? c / v : null;
}
export const surprise = (q) => (q && Math.abs(q.est) > 1e-6 ? (q.ebitda - q.est) / Math.abs(q.est) : null);
export function docScore(D) { // 0 (a creditor wrote it) to 10 (the borrower did)
  const d = D?.docs; if (d?.thr == null) return null; if (d.stripped) return 10; const t = [d.prs === 'req', d.buy === 'purchase' ? 1 : d.buy === 'open' ? .6 : 0, !d.antiSub, !d.jc, !d.chewy, !d.dd,
      clamp((d.unsub - .4) / 1.2, 0, 1), clamp((d.incr - .5) / 1.2, 0, 1), clamp((d.nong - .3) / 1.1, 0, 1), clamp((d.rp - .15) / .6, 0, 1)]; return sum(t, Number);
}
const leadDoc = (S, co) => debtsOf(S, co).filter((d) => !d.silo && (d.face > 0 || d.commit > 0)).sort((a, b) => a.rank - b.rank || b.face - a.face)[0];
export function covenant(S, co, e = eyes(S, co).ebitda) { // the revolver's leverage test, as the lenders run it: with add-backs, and only when it is on
  // fall: how far EBITDA may drop before the test fails
  const D = debtsOf(S, co).find((d) => d.docs?.cov?.max); if (!D) return null; const c = D.docs.cov, debt = sum(debtsOf(S, co), (d) => d.face), E = e * (1 + (D.docs.addb || 0)),
    lev = E > 0 ? debt / E : debt > 0 ? 99 : 0; return { id: D.id, name: D.name, max: c.max, spring: !!c.spring, on: !c.spring || D.face >= .35 * D.commit, lev, addb: D.docs.addb || 0,
      room: 1 - lev / c.max, fall: E > 0 ? 1 - debt / c.max / E : -1 };
}
export function filed(S, coId) { // 13D filings on record: [{id, stake, day}]. A stake still inside its filing window is nobody's business yet.
  const T = S.flags.ma?.stk?.[coId] || {}; return Object.keys(T).filter((r) => T[r].filed != null).map((r) => ({ id: r, name: nameOf(S, r), stake: groupStake(S, r, S.cos[coId]),
          day: T[r].filed })).sort(by((x) => -x.stake));
}
export { unfiled as undisclosed };
export const crowd = (S, co) => publicFloat(co) + sum(Object.keys(co.holders).filter((k) => unfiled(S, co.id, k)), (k) => co.holders[k]); // the public's shares as far as anybody can tell: a stake inside its filing window is still in them
export function topHolder(S, co) { // the largest holder anybody admits to
  const g = {}; for (const k in co.holders) { const r = root(S, k); if (!unfiled(S, co.id, k)) g[r] = (g[r] || 0) + co.holders[k]; } let id = null, q = 0;
  for (const k in g) if (g[k] > q) { q = g[k]; id = k; } return id && { id, name: nameOf(S, id), stake: q / co.shares };
}
// Industry medians for "against its peers". Rebuilt whenever the day changes; keyed to the state object, never stored in it.
const MED = new WeakMap();
export function industryStats(S) {
  const k = MED.get(S); if (k && k.day === S.day) return k.m; const g = {};
  for (const id of S.order) { const co = S.cos[id]; if (co.status !== 'public') continue;
    const f = facts(S, co), x = (g[co.ind] ||= { evx: [], margin: [], growth: [], lev: [], pe: [], n: 0 }); x.n++; if (f.evx > 0 && f.evx < 60) x.evx.push(f.evx); x.margin.push(f.margin);
    if (f.growth != null) x.growth.push(f.growth); if (f.lev < 90) x.lev.push(f.lev); if (f.pe > 0 && f.pe < 100) x.pe.push(f.pe); }
  const m = {}; for (const i in g) m[i] = { n: g[i].n, evx: g[i].evx.length ? median(g[i].evx) : null, pe: g[i].pe.length ? median(g[i].pe) : null, margin: median(g[i].margin),
      growth: g[i].growth.length ? median(g[i].growth) : null, lev: median(g[i].lev) }; MED.set(S, { day: S.day, m }); return m;
}

// ---------- the fields ----------
// getter(S, co, x): x holds lazily computed ingredients so a filter on price never prices the debt.
const F = (id, group, label, fmt, get, tip = '') => ({ id, group, label, fmt, get, tip });
const live = (S, co) => debtsOf(S, co).filter((d) => d.face > .01), pos = (a, b) => (b > 1e-9 ? a / b : null),
  soon = (S, co, days) => sum(live(S, co), (d) => (d.mat - S.day <= days ? d.face : 0));
// Growth on the year before; until there are five quarters to compare, the pace since the first of them, annualised.
const pace = (co, k) => { const q = co.q, n = q.length, a = q[0], z = q[n - 1]; return n >= 5 ? yoy(co, k) : n >= 3 && a[k] > 0 && z[k] > 0 ? (z[k] / a[k]) ** (4 / (n - 1)) - 1 : null; };
const yoy = (co, k) => { const q = co.q, a = q.at(-1), b = q.length >= 5 ? q.at(-5) : null; return b && b[k] > 0 ? a[k] / b[k] - 1 : null; };
const hi = (co) => Math.max(co.px, ...co.pw.slice(-52)), bool = (v) => (v ? 1 : 0);
export const FIELDS = [
  F('px', 'Size', 'Share price', 'px', (S, co) => co.px), F('mcap', 'Size', 'Market value', 'money', (S, co) => co.px * co.shares),
    F('ev', 'Size', 'Enterprise value', 'money', (S, co, x) => x.f.ev, 'Shares and debt at market, plus other claims, less cash, investments and what has been earned since the last close'),
  F('rev', 'Size', 'Revenue', 'money', (S, co, x) => x.f.rev, 'Annual run rate'), F('ebitda', 'Size', 'EBITDA, consensus', 'money', (S, co, x) => x.f.ebitda),
    F('advd', 'Size', 'Daily volume', 'money', (S, co) => co.adv * co.px, 'Average dollar value traded'), F('nseg', 'Size', 'Divisions', 'num', (S, co) => co.segs.length),
  F('evx', 'Valuation', 'EV / EBITDA', 'mult', (S, co, x) => x.f.evx), F('evs', 'Valuation', 'EV / revenue', 'mult', (S, co, x) => x.f.evs),
    F('pe', 'Valuation', 'P/E', 'mult', (S, co, x) => x.f.pe, 'On consensus earnings'), F('pb', 'Valuation', 'Price / book', 'mult', (S, co) => pos(co.px * co.shares, co.q.at(-1)?.eq)),
  F('fcfy', 'Valuation', 'Free cash flow yield', 'pct', (S, co, x) => x.f.fcfy), F('divy', 'Valuation', 'Dividend yield', 'pct', (S, co, x) => x.f.divy),
    F('rel', 'Valuation', 'Multiple against industry', 'pct', (S, co, x) => { const m = industryStats(S)[co.ind]?.evx; return m && x.f.evx > 0 ? x.f.evx / m - 1 : null; },
      'EV / EBITDA relative to the industry median'),
  F('parts', 'Valuation', 'Discount to parts', 'pct', (S, co, x) => { const v = sum(co.segs, (s) => segEV(S, s, s.mgn + x.v.pts) * Math.exp(IND[s.ind].beta * S.mac.mkt));
      return v > 0 ? 1 - x.f.ev / v : null; }, 'How far the enterprise trades below its divisions valued one at a time'),
    F('ncav', 'Valuation', 'Net current assets / price', 'pct', (S, co) => (co.cash + (co.q.at(-1)?.invst || 0) + co.nwc - sum(live(S, co),
          (d) => d.face) - co.otherL) / Math.max(co.px * co.shares, 1e-9), 'Graham’s test: above 100% and the business is free'),
    F('cashmc', 'Valuation', 'Cash / market value', 'pct', (S, co, x) => (x.f.cash + x.f.inv) / Math.max(x.f.mcap, 1e-9), 'Cash and marketable investments'),
  F('growth', 'Quality', 'Revenue growth', 'pct', (S, co, x) => x.f.growth ?? pace(co, 'rev'), 'Last reported quarter on the year before. In the first year, the pace so far, annualised'),
    F('egrow', 'Quality', 'EBITDA growth', 'pct', (S, co) => pace(co, 'ebitda')), F('margin', 'Quality', 'EBITDA margin', 'pct', (S, co, x) => x.f.margin),
    F('mgnd', 'Quality', 'Margin against industry', 'pct', (S, co, x) => { const m = industryStats(S)[co.ind]?.margin; return m == null ? null : x.f.margin - m; },
      'Points above or below the industry median'),
  F('roic', 'Quality', 'Return on capital', 'pct', (S, co, x) => { const z = co.q.at(-1); return z ? pos((x.f.ebitda - x.f.da) * (1 - TAX), z.nwc + z.ppe + z.intang) : null; }),
    F('conv', 'Quality', 'Cash conversion', 'pct', (S, co, x) => (x.f.ebitda > 0 ? (x.f.ebitda - x.f.capex) / x.f.ebitda : null), 'EBITDA left after capital spending'),
    F('surp', 'Quality', 'Last surprise', 'pct', (S, co) => surprise(co.q.at(-1))),
    F('beats', 'Quality', 'Beats in four quarters', 'num', (S, co) => (co.q.length ? co.q.slice(-4).filter((q) => surprise(q) > 0).length : null)),
    F('cover', 'Quality', 'Dividend cover', 'mult', (S, co, x) => (co.div > 0 ? x.f.fcf / (co.div * co.shares) : null), 'Free cash flow over the dividend'),
  F('debt', 'Balance sheet', 'Debt', 'money', (S, co, x) => x.f.debt), F('lev', 'Balance sheet', 'Debt / EBITDA', 'mult', (S, co, x) => x.f.lev, '99 means there is no EBITDA to divide by'),
    F('netlev', 'Balance sheet', 'Net debt / EBITDA', 'mult', (S, co, x) => x.f.netLev), F('cov', 'Balance sheet', 'Interest cover', 'mult', (S, co, x) => x.f.cov),
    F('ltv', 'Balance sheet', 'Debt / value', 'pct', (S, co, x) => x.f.debt / Math.max(x.f.ev + x.f.cash + x.f.inv, 1e-9)),
    F('sec', 'Balance sheet', 'Secured share of debt', 'pct', (S, co, x) => pos(sum(live(S, co), (d) => (d.rank < 40 ? d.face : 0)), x.f.debt)),
  F('wall', 'Balance sheet', 'Due within two years', 'pct', (S, co, x) => pos(soon(S, co, 2 * DAYS_YR), x.f.debt), 'Share of the debt'),
    F('next', 'Balance sheet', 'Years to next maturity', 'n1', (S, co) => { const d = live(S, co); return d.length ? (Math.min(...d.map((z) => z.mat)) - S.day) / DAYS_YR : null; }),
    F('gap', 'Balance sheet', 'Cash against two-year maturities', 'mult', (S, co, x) => pos(x.f.cash + sum(debtsOf(S, co), (d) => (d.kind === 'RCF' ? Math.max(0, d.commit - d.face) : 0)),
        soon(S, co, 2 * DAYS_YR)), 'Cash and undrawn revolver over debt due within two years'),
  F('rat', 'Credit', 'Rating', 'rating', (S, co) => co.rat, 'Stored as a notch: 0 is AAA, 9 is BBB-, 20 is D'),
    F('drift', 'Credit', 'Notches lost in a year', 'num', (S, co) => (co.q.length >= 5 ? co.rat - co.q.at(-5).rat : null)),
    F('fell', 'Credit', 'Fallen angel', 'yes', (S, co) => bool(!isIG(co.rat) && co.q.slice(-9).some((q) => isIG(q.rat))), 'Investment grade within the last two years, and not now'),
    F('pd', 'Credit', 'Market-implied default odds', 'pct', (S, co, x) => x.f.pd, 'Within a year, as the price of its debt implies. A price, not a prophecy'), F('cds', 'Credit', 'Default swap, five years', 'bps', (S, co) => DV.cdsSpread?.(S, co.id, 5) ?? null),
    F('spread', 'Credit', 'Widest spread', 'bps', (S, co) => { const d = live(S, co); return d.length ? Math.max(...d.map((z) => spreadOf(S, z))) : null; }),
    F('minpx', 'Credit', 'Cheapest debt, price', 'cents', (S, co) => { const d = live(S, co); return d.length ? Math.min(...d.map((z) => z.px)) : null; }),
  F('loose', 'Credit', 'Document looseness', 'n1', (S, co) => docScore(leadDoc(S, co)), '0 to 10. Ten means the borrower’s counsel typed it'),
    F('head', 'Credit', 'Covenant headroom', 'pct', (S, co, x) => covenant(S, co, x.v.ebitda)?.fall ?? null, 'How far EBITDA may fall before the leverage test fails'),
  F('float', 'Ownership', 'Free float', 'pct', (S, co) => crowd(S, co) / Math.max(co.shares, 1e-9)),
    F('top', 'Ownership', 'Largest holder', 'pct', (S, co) => topHolder(S, co)?.stake ?? 0), F('fam', 'Ownership', 'Family stake', 'pct', (S, co) => groupStake(S, 'FAM', co)),
    F('raid', 'Ownership', 'Disclosed raider stake', 'pct', (S, co) => Math.max(0, ...filed(S, co.id).filter((r) => S.ents[r.id]?.kind === 'raider').map((r) => r.stake))),
    F('open', 'Ownership', 'Nobody in control', 'yes', (S, co) => bool(!co.ctrl)),
    F('short', 'Ownership', 'Short interest', 'pct', (S, co) => (co.short || 0) / Math.max(crowd(S, co), 1e-9), 'Share of the float'),
    F('pill', 'Ownership', 'Poison pill at', 'pct', (S, co) => co.def.pill || 0), F('stag', 'Ownership', 'Staggered board', 'yes', (S, co) => bool(co.def.stag)),
    F('you', 'Ownership', 'Your stake', 'pct', (S, co) => groupStake(S, 'P', co)),
  F('r1m', 'Tape', 'One month', 'pct', (S, co) => ret(co.pd, 21)), F('r3m', 'Tape', 'Three months', 'pct', (S, co) => ret(co.pd, 65)),
    F('r1y', 'Tape', 'One year', 'pct', (S, co) => yearRet(co.pw)), F('offhi', 'Tape', 'Below 52-week high', 'pct', (S, co) => 1 - co.px / hi(co)),
    F('vol', 'Tape', 'Volatility', 'pct', (S, co) => volOf(co), 'Annualised, last quarter'), F('beta', 'Tape', 'Beta', 'n2', (S, co) => betaOf(S, co)),
    F('listed', 'Tape', 'Years listed', 'n1', (S, co) => (co.born > 0 ? (S.day - co.born) / DAYS_YR : null), 'Only for companies floated since the records begin'),
    F('ipo', 'Tape', 'Since flotation', 'pct', (S, co) => (co.born > 0 && co.pd.length ? co.px / (S.day - co.born < co.pd.length + 5 ? co.pd[0] : co.pw[0] ?? co.pd[0]) - 1 : null)),
  F('secn', 'Label', 'Sector', 'text', (S, co) => IND[co.ind].sec), F('ind', 'Label', 'Industry', 'text', (S, co) => co.ind),
    F('status', 'Label', 'Status', 'text', (S, co) => (co.status === 'ch11' ? 'Chapter 11' : co.status === 'private' ? 'Private' : co.deal ? 'In play' : 'Listed')),
    F('ctrl', 'Label', 'Controlled by', 'text', (S, co) => (co.ctrl ? nameOf(S, co.ctrl) : '')),
];
const BY = Object.fromEntries(FIELDS.map((f) => [f.id, f]));
export const field = (id) => (Object.hasOwn(BY, id ?? '') ? BY[id] : null);
const FM = { money, pct, mult, bps, cents, px: fpx, num: (x) => num(x), n1: (x) => num(x, 1), n2: (x) => num(x, 2), rating: (x) => RATINGS[clamp(Math.round(x), 0, 20)],
    yes: (x) => (x ? 'Yes' : 'No'), text: (x) => x || '' };
export const fmtField = (id, v) => { const f = field(id); return !f ? '' : v == null ? 'n/a' : FM[f.fmt](v); };
const ctx = (S, co) => ({ get v() { const v = eyes(S, co); Object.defineProperty(this, 'v', { value: v }); return v; },
      get f() { const f = facts(S, co); Object.defineProperty(this, 'f', { value: f }); return f; } });
const get = (S, co, f, x) => { const v = f.get(S, co, x); return typeof v === 'number' && !Number.isFinite(v) ? null : v ?? null; };
// metric(S, co) -> {field: value} for every field; metric(S, co, 'evx') -> one number. co may be an id.
export function metric(S, co, id = null) {
  co = typeof co === 'string' ? (Object.hasOwn(S.cos, co) ? S.cos[co] : null) : co; if (!co || co.status === 'dead' || closedBook(S, co.id)) return id ? null : {}; const x = ctx(S, co);
  if (id) { const f = field(id); return f ? get(S, co, f, x) : null; } const o = {}; for (const f of FIELDS) o[f.id] = get(S, co, f, x); return o;
}

// ---------- the screen ----------
const OPS = { '<': (a, b) => a < b, '<=': (a, b) => a <= b, '>': (a, b) => a > b, '>=': (a, b) => a >= b, '=': (a, b) => a === b, '!=': (a, b) => a !== b,
    between: (a, b) => a >= Math.min(b[0], b[1]) && a <= Math.max(b[0], b[1]), in: (a, b) => b.includes(a) };
export const OPERATORS = Object.keys(OPS);
export const UNIVERSES = [['public', 'Listed companies'], ['all', 'Everything, including private and bankrupt'], ['watch', 'Watch list'], ['mine', 'Held or controlled by you'],
    ['open', 'Listed, with nobody in control'], ...SECTORS.map((s) => [s, s])];
function pool(S, u) {
  const all = S.order.map((i) => S.cos[i]).filter((c) => c.status !== 'dead' && !closedBook(S, c.id)), pub = all.filter((c) => c.status === 'public');
  if (Array.isArray(u)) return all.filter((c) => u.includes(c.id)); if (u == null || u === 'public') return pub; if (u === 'all') return all;
  if (u === 'watch') return all.filter((c) => S.watch.includes(c.id)); if (u === 'open') return pub.filter((c) => !c.ctrl);
  if (u === 'mine') { const g = new Set([...groupOf(S, 'P'), ...Object.keys(S.ents.P.port.eq)]); for (const k in S.ents.P.port.debt) if (S.debts[k]) g.add(S.debts[k].co);
    return all.filter((c) => g.has(c.id)); }
  if (SECTORS.includes(u)) return pub.filter((c) => IND[c.ind].sec === u); return Object.hasOwn(IND, u) ? pub.filter((c) => c.ind === u) : null;
}
const no = (msg) => ({ ok: false, msg, total: 0, rows: [], cols: [] });
// q: {filters:[{f, op, v}], sort:'-mcap' (leading minus: largest first), limit, universe, cols:[field ids]}
// -> {ok, msg, total, of, cols:[{id,label,fmt,group}], rows:[{id, name, ind, <field>: value}]}. Unknown values never match.
export function screen(S, q = {}) {
  if (!q || typeof q !== 'object') return no('That is not a screen.'); const P = pool(S, q.universe); if (!P) return no('No such group of companies.');
  if (q.filters != null && !Array.isArray(q.filters)) return no('Filters come as a list.');
  const L = []; for (const c of q.filters || []) { const f = field(c?.f), op = c && Object.hasOwn(OPS, c.op ?? '') ? c.op : null;
    if (!f) return no(`There is no such metric${typeof c?.f === 'string' ? ` as “${c.f.slice(0, 20)}”` : ''}.`); if (!op) return no('That comparison is not one of the usual ones.');
    const text = f.fmt === 'text', okV = (v) => (text ? typeof v === 'string' : typeof v !== 'boolean' && v !== '' && v != null && Number.isFinite(+v)),
      v = op === 'between' || op === 'in' ? (Array.isArray(c.v) && c.v.length && c.v.every(okV) && (op === 'in' || c.v.length === 2) ? (text ? c.v : c.v.map(Number)) : null) : okV(c.v) ? (text ? c.v : +c.v) : null;
    if (v == null) return no(`${f.label} needs a value to be compared with.`); L.push({ f, test: OPS[op], v }); }
  const s = typeof q.sort === 'string' ? q.sort : '-mcap', dir = s[0] === '-' ? -1 : 1, sf = field(s.replace(/^-/, '')); if (!sf) return no('There is nothing by that name to sort on.');
  const cols = [...new Set(['px', 'mcap', ...L.map((l) => l.f.id), sf.id, ...(Array.isArray(q.cols) ? q.cols.filter((c) => field(c)) : [])])].filter((c) => c !== 'ind'), hits = [];
  for (const co of P) { const x = ctx(S, co); if (L.every((l) => { const v = get(S, co, l.f, x); return v != null && l.test(v, l.v); })) hits.push({ co, x, k: get(S, co, sf, x) }); }
  hits.sort((a, b) => (a.k == null ? 1 : b.k == null ? -1 : a.k < b.k ? -dir : a.k > b.k ? dir : 0));
  const lim = clamp(Math.round(Number.isFinite(+q.limit) && +q.limit > 0 ? +q.limit : 50), 1, 500),
    rows = hits.slice(0, lim).map(({ co, x }) => ({ id: co.id, name: co.name, ind: co.ind, ...Object.fromEntries(cols.map((c) => [c, get(S, co, BY[c], x)])) }));
  return { ok: true, total: hits.length, of: P.length, cols: cols.map((c) => { const { id, label, fmt, group } = BY[c]; return { id, label, fmt, group }; }), rows,
      msg: hits.length ? `${hits.length} of ${P.length} companies qualify.` : `None of ${P.length} companies qualifies. The market has standards after all, or you do.` };
}

// ---------- house screens ----------
const w = (f, op, v) => ({ f, op, v }), P = (id, name, blurb, filters, sort, cols = [], universe = 'public') => ({ id, name, blurb, filters, sort, cols, universe });
export const PRESETS = [
  P('netnets', 'Net-nets', 'Current assets, less every liability, cover a quarter or more of the share price. The rest of the business comes cheap, usually for a reason.',
      [w('ncav', '>', .25)], '-ncav', ['cashmc', 'pb', 'evx', 'fcfy']),
  P('bait', 'Takeover bait', 'Nobody in control, a sound balance sheet, a low multiple and no pill. Somebody is already reading the same list.',
      [w('open', '=', 1), w('rel', '<', -.05), w('lev', '<', 2.5), w('fcfy', '>', .05), w('pill', '=', 0), w('float', '>', .5)], '-fcfy', ['evx', 'top', 'stag']),
  P('overlev', 'Over-levered', 'More than five turns of debt and not much interest cover. The equity is an option and is priced like one.',
      [w('lev', '>', 5), w('cov', '<', 3), w('debt', '>', 25)], 'cov', ['ltv', 'cds', 'rat', 'minpx']),
  P('hoarders', 'Cash hoarders', 'Net cash worth a fifth of the market value, awaiting a use for it. You may have one.', [w('cashmc', '>', .2), w('netlev', '<', 0)], '-cashmc',
      ['evx', 'fcfy', 'open']),
  P('conglom', 'Conglomerate discounts', 'Two or more businesses worth over a fifth more apart. Head office is on a high floor.', [w('nseg', '>=', 2), w('parts', '>', .2)], '-parts',
      ['evx', 'nseg', 'ctrl', 'lev']),
  P('angels', 'Fallen angels', 'Investment grade within two years and not now. Funds that must sell have sold. The list fills as the agencies cut, so in good years it is short.', [w('fell', '=', 1)], '-debt', ['rat', 'drift', 'cds', 'lev', 'minpx']),
  P('loose', 'Loose documents, tight money', 'Stressed borrowers whose lenders gave away the drafting. Expect an exchange offer, and not for everyone.',
      [w('pd', '>', .025), w('loose', '>', 5), w('debt', '>', 100)], '-loose', ['lev', 'minpx', 'head', 'wall', 'rat'], 'all'),
  P('income', 'Dividend machines', 'A yield above three per cent, paid out of cash rather than hope.', [w('divy', '>', .03), w('cover', '>', 1.4), w('lev', '<', 3.5)], '-divy',
      ['cover', 'fcfy', 'growth', 'lev']),
  P('momentum', 'Momentum', 'Up a fifth in a year, up again this quarter, and near the high. Nobody asks why until it stops.', [w('r1y', '>', .2), w('r3m', '>', .05), w('offhi', '<', .08)],
      '-r1y', ['r1m', 'evx', 'rel', 'growth']),
  P('busted', 'Busted flotations', 'Listed within four years and a fifth or more under water. The prospectus mentioned this, on page 41. Early in a career there are few: a flotation needs time to disappoint.', [w('listed', '<', 4), w('ipo', '<', -.2)], 'ipo',
      ['listed', 'cashmc', 'evs', 'growth']),
  P('family', 'Family-controlled', 'The founders kept a tenth or more, and the portrait. Price is only part of the conversation.', [w('fam', '>', .1)], '-fam',
      ['evx', 'rel', 'float', 'open']),
  P('cheap', 'Cheap against peers', 'A fifth or more below the industry multiple without shrinking or drowning.',
      [w('rel', '<', -.2), w('growth', '>', 0), w('lev', '<', 4), w('mgnd', '>', -.05)], 'rel', ['evx', 'growth', 'margin', 'fcfy']),
  P('wall', 'Maturity wall', 'A third of the debt due inside two years, and more owed than earned. They will be calling you, or their lawyers.',
      [w('wall', '>', .33), w('lev', '>', 2.5), w('debt', '>', 25)], '-wall', ['next', 'gap', 'cds', 'rat', 'cov']),
  P('thin', 'Thin float', 'Under half the shares are free to trade. Easy to move, hard to leave.', [w('float', '<', .5)], 'float', ['top', 'ctrl', 'short', 'advd']),
  P('buyout', 'Buyout arithmetic', 'Steady cash, little debt and a multiple a lender can live with. The model practically builds itself.',
      [w('evx', '<', 9), w('evx', '>', 0), w('fcfy', '>', .07), w('lev', '<', 2.5), w('open', '=', 1), w('ebitda', '>', 15), w('vol', '<', .45)], '-fcfy', ['conv', 'cov', 'mgnd']),
];
export const preset = (id) => PRESETS.find((p) => p.id === id) || null;
export const runPreset = (S, id, o = {}) => { const p = preset(id); return p ? { ...screen(S, { ...p, ...o }),
      preset: { id: p.id, name: p.name, blurb: p.blurb } } : no('No such screen.'); };
