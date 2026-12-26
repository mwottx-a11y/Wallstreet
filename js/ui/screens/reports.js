// The research library. A front page to find a report on, and one renderer that sets any of them in type: masthead, a finding
// in large serif, the figures, then sections by kind. Reports are written once when opened and kept until asked for again.
import { h, G, local, panel, btn, table, select, field, empty, chip, FMT, modal, drawModal, phone, ic, toast, note } from '../kit.js';
import { line, fan, bars, waterfallChart, heat, scatter, stackArea } from '../charts.js';
import { Seal, Art } from '../parts.js';
import { guillocheBand } from '../art.js';
import { job, memo, steady, pickSheet, coRows, favourite, labCss } from './lab.js';
import { REPORTS, GROUPS, reportById, runReport, paramOptions, defaults } from '../../analytics/reports.js';
import { groupOf, groupStake } from '../../engine/ledger.js';
import { account } from '../../engine/market.js';
import { CMD, IND } from '../../data/industries.js';
import { money, pct, num, sig, clamp, fmtDate, DAYS_QTR } from '../../engine/util.js';

const ICONS = { Yours: 'person', Company: 'chart', Deals: 'handshake', Credit: 'bond', Markets: 'globe', Street: 'castle' }, ICON = { morning: 'newspaper', portfolio: 'desk', performance: 'chart', outlook: 'dice', risk: 'shield', tax: 'calculator', empire: 'crown', arb: 'handshake', breakups: 'scissors', docket: 'gavel', calendar: 'clock', commodity: 'barrel' };
const seen = (k = 'report') => G.act({ type: 'career.seen', k }, { quiet: true, sound: 'tick' });
const go = (id, params = {}) => { seen(); G.go('reports', id, { ...params, _c: true }); };
const same = (a, b) => a.id === b.id && JSON.stringify(a.params) === JSON.stringify(b.params);
const pins = () => G.S.flags.pinned || [];
const live = (p) => !p?.co || (G.S.cos[p.co] && G.S.cos[p.co].status !== 'dead');
const coOf = (r) => (r.params?.co && G.S.cos[r.params.co] ? r.params.co : null);
const holdsAny = (e) => { const p = e.port; return Object.keys(p.eq).length + Object.keys(p.debt).length + Object.keys(p.gov).length + Object.keys(p.muni || {}).length + p.opt.length + p.fut.length + p.swp.length > 0; };

// ---------- the front ----------
function suggested() { // what this player should probably read next, and why
  const S = G.S, P = S.ents.P, nw = Math.max(account(S, 'P').nw, 1e-6), out = [], add = (id, params, why) => { if (out.length < 6 && !out.some((x) => x.id === id && x.params.co === params.co)) out.push({ id, params, why }); }, val = (i) => Math.abs(P.port.eq[i].q * S.cos[i].px), alive = (i) => S.cos[i] && S.cos[i].status !== 'dead';
  add('morning', {}, `The day’s one-page summary, ${fmtDate(S)}`); const eq = Object.keys(P.port.eq).filter(alive).sort((a, b) => val(b) - val(a)), top = eq[0], own = groupOf(S, 'P').filter(alive), due = (i) => (S.cos[i].rd - (S.day % DAYS_QTR) + DAYS_QTR) % DAYS_QTR || DAYS_QTR;
  if (top) add('research', { co: top }, `Your largest holding, ${pct(val(top) / nw, 0)} of net worth`); const soon = [...own, ...eq].filter((i) => i !== top && S.cos[i].status === 'public').sort((a, b) => due(a) - due(b))[0]; if (soon && due(soon) < 12) add('statements', { co: soon }, `Reports in ${due(soon)} trading days`);
  if (own.length) add('empire', {}, `${own.length === 1 ? 'The company' : `The ${num(own.length)} companies`} you control, added up`); if (holdsAny(P)) add('risk', {}, 'What a bad day would cost the book you hold');
  const d = Object.keys(P.port.debt).map((i) => S.debts[i]).filter((x) => x && alive(x.co)).sort((a, b) => b.face * b.px - a.face * a.px)[0]; if (d) add('credit', { co: d.co }, `You hold its ${d.name}`); const bid = S.deals.find((x) => !x.done && x.announced && eq.includes(x.tgt)); if (bid) add('arb', {}, `There is a bid for ${S.cos[bid.tgt].name}, which you own`);
  const lev = own.map((i) => S.cos[i]).sort((a, b) => b.h - a.h)[0]; if (lev && lev.h > .04) add('documents', { co: lev.id }, `${lev.name} may need its lenders soon`); const w = S.watch.find((i) => alive(i) && i !== top); if (w) add('research', { co: w }, 'On your watch list');
  const foe = top && Object.values(S.ents).filter((e) => e.kind === 'raider' && e.port.eq[top]).sort((a, b) => b.port.eq[top].q - a.port.eq[top].q)[0]; if (foe && foe.port.eq[top].q / S.cos[top].shares > .05) add('rival', { rid: foe.id }, `Also holds ${S.cos[top].name}`);
  if (out.length < 4) { add('breakups', {}, 'Companies worth more in pieces: a place to start'); add('distressed', {}, 'Debt priced below what it would recover'); add('sectors', {}, 'What is up, what is down, and since when'); } return out;
}
const nameFor = (x) => { const S = G.S, r = reportById(x.id), p = x.params || {}; return p.co && S.cos[p.co] ? `${S.cos[p.co].name}: ${r.name.toLowerCase()}` : p.rid && S.ents[p.rid] ? `${r.name}: ${S.ents[p.rid].name}` : p.cmd ? `${CMD[p.cmd]?.name}: ${r.name.toLowerCase()}` : p.ind ? `${IND[p.ind]?.name}: ${r.name.toLowerCase()}` : r.name; };
const row = (x, sub) => h('button.rr', { type: 'button', key: x.id + JSON.stringify(x.params || {}), onclick: () => go(x.id, x.params) }, coOf(x) ? Seal(coOf(x), 34) : h('span.ri', ic(ICON[x.id] || ICONS[reportById(x.id).group], 18)), h('span', h('b', nameFor(x)), h('span', sub ?? reportById(x.id).blurb)));
function front(st) {
  const S = G.S, q = st.q.trim().toLowerCase(), hit = (r) => !q || `${r.name} ${r.blurb} ${r.group}`.toLowerCase().includes(q), sug = memo(`sug|${S.day}|${S.ents.P.port.eq ? Object.keys(S.ents.P.port.eq).join() : ''}|${S.watch.join()}`, suggested), pin = pins().filter((x) => reportById(x.id) && live(x.params)), rec = st.recent.filter((x) => live(x.params) && !pin.some((y) => same(x, y))).slice(0, 5);
  const cos = q.length > 1 ? coRows(q).flatMap((g) => g.items).slice(0, 5) : [], groups = GROUPS.filter((g) => !st.g || st.g === g).map((g) => [g, REPORTS.filter((r) => r.group === g && hit(r))]).filter((x) => x[1].length), plain = !q && !st.g;
  return h('div', h('div.head', h('h1', 'Reports'), h('p.sub', `${num(REPORTS.length)} reports, written on demand from public filings, the tape and whatever you have paid to know.`)),
    h('div.col.rtop', h('input', { type: 'search', id: 'rep-q', placeholder: 'Leverage, tax, a company…', 'aria-label': 'Search reports and companies', autocomplete: 'off', value: st.q, oninput: (e) => { st.q = e.target.value; G.rerender(); } }), h('div.seg.rseg', { role: 'group', 'aria-label': 'Section' }, [['', 'All'], ...GROUPS.map((g) => [g, g])].map(([v, l]) => h('button', { type: 'button', 'aria-pressed': String(st.g === v), onclick: () => { st.g = v; G.rerender(); } }, l)))),
    plain && h('div.grid.mb', { key: 'top' }, panel('Suggested for you', h('div.rl2', sug.map((x) => row(x, x.why))), { w: pin.length || rec.length ? 7 : 12, c: 'rp' }), (pin.length > 0 || rec.length > 0) && h('div.w5.col', { style: { gap: '14px' } }, pin.length > 0 && panel('Pinned', h('div.rl2', pin.map((x) => row(x))), { c: 'rp' }), rec.length > 0 && panel('Recently read', h('div.rl2', rec.map((x) => row(x, `As of ${fmtDate(S, x.d)}`))), { c: 'rp', right: h('button.lnk', { type: 'button', onclick: () => { st.recent = []; G.rerender(); } }, 'Clear') }))),
    cos.length > 0 && h('div.mb', { key: 'cos' }, panel('Companies', h('div.rl2', cos.map((x) => h('div.rc', { key: x.id }, h('div.row', x.node, h('span.sp'), h('span.mut', x.side)), h('div.row.acts', [['research', 'Research'], ['statements', 'Accounts'], ['credit', 'Credit'], ['documents', 'Documents'], ['comps', 'Comparables'], ['lbo', 'Buyout']].map(([id, l]) => btn(l, () => go(id, { co: x.id }), { c: 'xs' })))))), { c: 'rp' })),
    groups.length ? h('div.lib', { key: 'lib' }, groups.map(([g, rs]) => h('section', { key: g }, h('h2', g), h('div', rs.map((r) => row({ id: r.id, params: {} })))))) : !cos.length && h('div.panel', empty('Nothing filed under that', 'Try “tax”, “buyout”, “spreads”, or the name of a company.', btn('Show everything', () => { st.q = ''; st.g = ''; G.rerender(); }))));
}

// ---------- parameters ----------
function control(S, d, v, set, cur) {
  const id = 'rp-' + d.key, opts = () => paramOptions(S, d), lab = (x) => (d.type === 'company' ? S.cos[x]?.name : d.type === 'debt' ? (S.govs[x]?.name || (S.debts[x] && `${S.cos[S.debts[x].co].name}, ${S.debts[x].name}`) || paramOptions(S, d).find((y) => y[0] === x)?.[1]) : null) || x || 'Choose';
  if (d.type === 'company') return field(d.label, h('button.btn.pk', { type: 'button', id, onclick: () => pickSheet({ title: d.label, hint: 'Name or ticker', rows: (q) => coRows(q), onpick: (x) => set(d.key, x) }) }, S.cos[v] && Seal(v, 24), h('span', lab(v)), ic('search', 16)));
  if (d.type === 'debt') return field(d.label, h('button.btn.pk', { type: 'button', id, onclick: () => { const all = opts(); pickSheet({ title: d.label, hint: 'Company or Treasury', rows: (q) => { const m = all.filter((x) => !q || x[1].toLowerCase().includes(q)), it = (x) => ({ id: x[0], node: h('b', x[1]), side: FMT.cents((S.debts[x[0]] || S.govs[x[0]] || S.muni?.bd[x[0]])?.px) }), gov = (x) => !!S.govs[x[0]]; return [{ group: 'Loans and bonds', items: m.filter((x) => !gov(x)).slice(0, q ? 40 : 15).map(it) }, { group: 'Treasuries', items: m.filter(gov).slice(0, 20).map(it) }]; }, onpick: (x) => set(d.key, x) }); } }, h('span', lab(v)), ic('search', 16)));
  if (['number', 'pct', 'money'].includes(d.type)) { // drag to try, let go to print
    const f = d.type === 'pct' ? (x) => pct(x, d.step < .01 ? 1 : 0) : d.type === 'money' ? money : num, dr = cur.draft[d.key], now = dr ?? v, wide = d.type === 'money', to = (x) => (wide ? Math.round(Math.cbrt(clamp((x ?? 0) / d.max, 0, 1)) * 200) : x), from = (x) => (wide ? Math.round(sig(d.max * (x / 200) ** 3, 2) / d.step) * d.step : x), zero = /0 for/.test(d.label), hollow = now == null || (zero && !now);
    return h('div', field(d.label.replace(/, 0 for.*/, '').replace(', $m', ''), h('input', { type: 'range', id, min: wide ? 0 : d.min, max: wide ? 200 : d.max, step: wide ? 1 : d.step, value: to(now ?? (d.min + d.max) / 2), oninput: (e) => { cur.draft[d.key] = from(+e.target.value); G.rerender(); }, onchange: (e) => { const x = from(+e.target.value); delete cur.draft[d.key]; set(d.key, x); } }), hollow ? 'House view' : f(now)));
  }
  return field(d.label, select(opts(), v, (x) => set(d.key, x), { id }));
}
const paramWord = (S, d, v) => { if (v == null || (/0 for/.test(d.label) && !v)) return null; const l = d.label.replace(/, .*/, '').toLowerCase(); return d.type === 'pct' ? `${l} ${pct(v, 0)}` : d.type === 'money' ? (v ? `${l} ${money(v)}` : null) : d.type === 'number' ? `${l} ${num(v, v % 1 ? 1 : 0)}` : paramOptions(S, d).find((x) => x[0] === v)?.[1]?.toLowerCase(); };
function controls(S, r, p, cur) {
  if (!r.params.length) return null; const set = (k, v) => { cur.given = { ...cur.given, [k]: v }; G.rerender(); }, [a, ...rest] = r.params, list = (ds) => ds.map((d) => h('div', { key: d.key }, control(S, d, p[d.key], set, cur)));
  if (!phone() || r.params.length < 3) return h('div.prm', list(r.params), Object.keys(cur.given).some((k) => k !== 'co') && r.params.length > 1 && btn('Standard assumptions', () => { cur.given = cur.given.co ? { co: cur.given.co } : {}; cur.draft = {}; G.rerender(); }, { c: 'ghost' }));
  const two = r.params[1]?.type === 'company' ? 2 : 1; return h('div.prm', list(r.params.slice(0, two)), h('details.asm', { open: cur.open || null, ontoggle: (e) => { cur.open = e.currentTarget.open; } }, h('summary', h('b', 'Assumptions'), h('span', r.params.slice(two).map((d) => paramWord(S, d, p[d.key])).filter(Boolean).join(', ') || 'house view')), h('div.prm', list(r.params.slice(two)), Object.keys(cur.given).length > (cur.given.co ? 1 : 0) && btn('Standard assumptions', () => { cur.given = cur.given.co ? { co: cur.given.co } : {}; cur.draft = {}; G.rerender(); }, { c: 'ghost' }))));
}

// ---------- setting it in type ----------
const f0 = (f) => (f === 'px' ? (v) => (v === 0 ? '$0' : v == null ? 'n/a' : FMT.px(v)) : f === 'money' ? (v) => (v === 0 ? '$0' : money(v)) : FMT[f] || ((v) => num(v, Math.abs(v) < 10 ? 2 : 0))), big = (v) => { const a = Math.abs(v); return a >= 1e4 ? money(v, 0) : a >= 1e3 ? money(v, 1) : a >= 100 ? money(v, 0) : money(v); };
const x1 = (f) => (f ? (v) => (typeof v === 'number' && FMT[f] ? FMT[f](v) : v) : undefined); // axis labels arrive with their index, which FMT would take for decimals
const figure = (v) => v == null || /^(n\/a|none|[−+$]*\d[\d.,]*\s?(%|×|bp|k|m|bn|tn)?)$/.test(v);
// A waterfall lying down: on a phone eight labelled steps need rows, not columns
function ladder(items, f) {
  let run = 0; const b = items.map((x) => { const a = x.total ? 0 : run, e = x.total ? x.v : run + x.v; run = e; return [Math.min(a, e), Math.max(a, e)]; }), lo = Math.min(0, ...b.map((x) => x[0])), hi = Math.max(...b.map((x) => x[1]), 1e-9), X = (v) => (v - lo) / (hi - lo || 1) * 100;
  return h('div.ldr', items.map((x, i) => h('div', { class: x.total && 'tot' }, h('span', x.label), h('b', f(x.v)), h('div', h('i', { style: { left: X(b[i][0]) + '%', width: Math.max(.6, X(b[i][1]) - X(b[i][0])) + '%', background: x.total ? 'var(--s3)' : x.v >= 0 ? 'var(--up)' : 'var(--down)' } })))));
}
const DRAW = {
  table(s, key, i) {
    if (!s.rows.length) return h('p.mut', s.empty || 'Nothing to list.'); const cols = s.cols.map((c, j) => ({ k: c.key, label: c.label, fmt: c.fmt, m: c.m, n: (j > 0 && c.fmt === 'text' && s.rows.every((q) => figure(q[c.key]))) || undefined, tone: c.fmt === 'spct' || undefined, cell: j === 0 && s.link ? (r) => h('span', { class: r[s.link] && 'co' }, FMT[c.fmt]?.(r[c.key]) ?? r[c.key]) : (r) => (r[c.key] == null ? (s.grid || !phone() || c.m === 'main' ? h('span.dim', '–') : null) : FMT[c.fmt] ? FMT[c.fmt](r[c.key]) : r[c.key]) }));
    return table(cols, s.rows, { id: `rep:${key.split('|')[1]}:${i}`, cards: s.grid ? false : undefined, nosort: phone() || s.grid || s.rows.length < 7, limit: s.grid ? 60 : phone() ? 10 : 20, cls: s.grid ? 'pf' : cols.length > 6 ? 'wide' : '', onRow: s.link ? (r) => r[s.link] && G.go('company', r[s.link]) : null });
  },
  line: (s) => line({ series: s.series, x: s.x || undefined, xf: x1(s.xf), yf: f0(s.yf), numx: s.numx, refs: s.refs, vrefs: s.vrefs, zero: s.zero, h: 260, hm: 220, label: s.title }),
  stack: (s) => stackArea({ x: s.x, series: s.series, xf: f0(s.xf || 'money'), yf: f0(s.yf || 'money'), marker: s.marker, h: 260, hm: 230, label: s.title }),
  bar: (s) => bars({ cats: s.cats.map(String), series: s.series, yf: f0(s.yf), horiz: s.horiz || (phone() && s.cats.length <= 12 && s.series.length === 1 && Math.max(...s.cats.map((c) => String(c).length)) > 9), stacked: s.stacked, signed: s.signed, refs: s.refs, h: s.horiz || phone() && s.cats.length <= 12 && Math.max(...s.cats.map((c) => String(c).length)) > 9 && s.series.length === 1 ? s.cats.length * 28 + 8 : 230, label: s.title }),
  fan: (s) => fan({ x: s.x, p: s.p, hist: s.hist, refs: s.refs, xf: x1(s.xf), yf: s.yf === 'money' ? big : f0(s.yf), h: 270, hm: 230, label: s.title }),
  waterfall: (s) => (phone() || s.items.length > 9 ? ladder(s.items, f0(s.yf)) : waterfallChart({ items: s.items, yf: s.yf === 'money' ? big : f0(s.yf), h: 280, label: s.title })),
  heat: (s) => { const hh = s.rows.length * 32 + 24; return heat({ rows: s.rows.map(String), cols: s.cols.map(String), v: s.v.map((r) => r.map((x) => (x == null ? NaN : x))), fmt: f0(s.fmt), mid: s.mid, rl: s.rl, cl: s.cl, h: hh, hm: hh, label: s.title }); },
  scatter: (s) => scatter({ pts: s.pts, xf: s.xf, yf: s.yf, xl: s.xl, yl: s.yl, h: 320, hm: 280, onPick: (p) => p.id && G.S.cos[p.id] && G.go('company', p.id), label: s.title }),
  text: (s) => (s.text.length > 2 && s.text.every((t) => t.length < 190) ? h('ul.pts', s.text.map((t) => h('li', t))) : h('div.txt', s.text.map((t) => h('p', t)))),
};
const tagOf = (k) => (k === 'up' ? 'up' : k === 'down' ? 'down' : k === 'warn' ? 'warn' : '');
const jump = (i) => document.getElementById('rs-' + i)?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
function sheet(r, key) { // the page itself
  const S = G.S;
  return h('article.paper', { key: 'paper' }, h('div.mst', h('span', `${S.ents.P.firm} research`), h('time', r.asof)), Art('rband', () => guillocheBand(900, 9, { seed: 'research' }), { class: 'band', 'aria-hidden': 'true' }), h('h1', r.title), h('p.sum', r.summary),
    r.ok && r.kpis.length > 0 && h('div.kp', r.kpis.map((k) => h('div', h('small', k.label), h('b', k.value), k.delta && h('i', { class: tagOf(k.tone) || 'mut' }, k.delta)))),
    r.ok && r.sections.length > 3 && h('div.toc.row.acts', { 'aria-label': 'In this report' }, r.sections.map((s, i) => btn(s.title, () => jump(i), { c: 'xs ghost' }))),
    r.sections.map((s, i) => h('section', { id: 'rs-' + i, key: s.kind + i, class: 'k-' + s.kind }, h('h2', s.title), DRAW[s.kind] ? (['table', 'text'].includes(s.kind) || (s.kind === 'waterfall' && phone()) ? DRAW[s.kind](s, key, i) : steady(`${key}|${i}`, DRAW[s.kind](s, key, i))) : null, s.note && h('p.nt', s.note))),
    h('p.colo', `Set by the research department of ${S.ents.P.firm} from filings and market prices on ${r.asof}. Estimates are estimates. The department holds no positions, having seen how these things end.`));
}

// ---------- copy as text ----------
const HEAD = { money: ', $m', mult: ', x', bps: ', bp', cents: ', % of par' }, RAW = { money: (v) => sig(v, 6), pct: (v) => (v * 100).toFixed(2) + '%', spct: (v) => (v * 100).toFixed(2) + '%', px: (v) => sig(v, 6), num: (v) => sig(v, 8), int: (v) => sig(v, 8), n1: (v) => v.toFixed(1), n2: (v) => v.toFixed(2), mult: (v) => v.toFixed(2), bps: (v) => (v * 1e4).toFixed(0), cents: (v) => (v * 100).toFixed(2) };
const raw = (f, v) => (v == null ? '' : typeof v === 'number' && RAW[f] ? String(RAW[f](v)) : FMT[f] ? String(FMT[f](v)) : String(v));
export function asText(r) {
  const T = (a) => a.join('\t'), sec = (s) => { if (s.kind === 'text') return s.text.join('\n\n'); if (s.kind === 'table') return [T(s.cols.map((c) => c.label + (HEAD[c.fmt] || ''))), ...s.rows.map((x) => T(s.cols.map((c) => raw(c.fmt, x[c.key]))))].join('\n'); const u = HEAD[s.yf] || '';
    if (s.kind === 'waterfall') return s.items.map((x) => T([x.label + u, raw(s.yf, x.v)])).join('\n'); if (s.kind === 'heat') return [T([`${s.rl || ''} / ${s.cl || ''}`, ...s.cols]), ...s.rows.map((x, i) => T([x, ...s.v[i].map((v) => raw(s.fmt, v))]))].join('\n'); if (s.kind === 'scatter') return [T(['Name', s.xl || 'x', s.yl || 'y']), ...s.pts.map((p) => T([p.label, raw(s.xf, p.x), raw(s.yf, p.y)]))].join('\n');
    if (s.kind === 'fan') { const k = Object.keys(s.p).map(Number).sort((a, b) => a - b); return [T(['Date', ...k.map((x) => (x === 50 ? 'Median' : `${x}th percentile`) + u)]), ...s.p[k[0]].map((_, i) => T([raw(s.xf, s.x?.[i + (s.hist?.length || 0)] ?? i), ...k.map((x) => raw(s.yf, s.p[x][i]))]))].join('\n'); }
    const xs = s.kind === 'bar' ? s.cats : s.x || s.series[0]?.y.map((_, i) => i) || []; return [T(['', ...s.series.map((q) => q.name + u)]), ...xs.map((x, i) => T([s.kind === 'bar' ? x : raw(s.xf, x), ...s.series.map((q) => raw(s.yf, (q.v || q.y)[i]))]))].join('\n'); };
  return [r.title, r.asof, '', r.summary, '', ...r.kpis.map((k) => T([k.label, k.value, k.delta || ''])), ...r.sections.flatMap((s) => ['', s.title, sec(s), ...(s.note ? [s.note] : [])])].join('\n');
}
async function copy(r) {
  const t = asText(r); try { await navigator.clipboard.writeText(t); toast(`Copied. ${num(t.length)} characters, tables and all; it pastes into a spreadsheet.`); } catch {
    modal({ title: 'Copy the text', body: () => h('div.col', note('The browser will not let the page use the clipboard. Select the text and copy it by hand.'), h('textarea', { id: 'rep-text', rows: 12, readonly: true, value: t, 'aria-label': 'Report as text', style: { fontSize: '13px', whiteSpace: 'pre' }, onfocus: (e) => e.target.select() })), foot: (close) => [btn('Close', close), btn('Select all', () => { const a = document.getElementById('rep-text'); a.focus(); a.select(); a.setSelectionRange(0, t.length); }, { c: 'pri' })] });
  }
}

// ---------- one report ----------
function reading(id, st) {
  const S = G.S, r = reportById(id), cur = st.cur, gk = JSON.stringify(cur.given), key = `rep|${id}|${gk}|${cur.n}`, view = 'rep' + id, i = REPORTS.indexOf(r), prev = REPORTS[i - 1], next = REPORTS[i + 1];
  const write = () => { const x = runReport(S, id, cur.given); cur.counted = true; if (x.ok) { const p = {}; for (const d of r.params) if (['company', 'raider', 'industry', 'commodity', 'debt', 'account'].includes(d.type) || cur.given[d.key] != null) p[d.key] = x.params[d.key]; const it = { id, params: p, d: S.day }; st.recent = [it, ...st.recent.filter((y) => !same(y, it))].slice(0, 12); cur.item = it; if (id === 'documents' && !cur.docs) { cur.docs = true; seen('docs'); } } cur.last = x; return x; }; // a covenant report is a document check, once per visit
  const last = cur.last, p = { ...last?.params, ...cur.given }, it = cur.item, on = it && pins().some((y) => same(y, it)), age = last ? S.day - last.day : 0, co = p.co && S.cos[p.co] ? p.co : null, keepCo = (x) => (x?.params.some((d) => d.key === 'co') && co ? { co } : {});
  const bar = h('div.tools', btn('All reports', () => G.go('reports'), { ic: 'folder' }), h('span.sp'), btn(on ? 'Pinned' : 'Pin', () => { const a = pins(); S.flags.pinned = on ? a.filter((y) => !same(y, it)) : [{ id: it.id, params: it.params }, ...a].slice(0, 12); G.play?.('tick'); G.rerender(); }, { ic: on ? 'starfill' : 'star', off: !it, aria: on ? 'Unpin this report' : 'Pin this report' }), btn(phone() ? 'Copy' : 'Copy as text', () => last?.ok && copy(last), { ic: 'copy', off: !last?.ok, aria: 'Copy as text' }));
  const old = h('div.age', { key: 'age' }, age > 0 ? h('div.row.gap6', h('span.sm', { style: { flex: '1 1 150px' } }, `Printed ${num(age)} trading day${age > 1 ? 's' : ''} ago. The market has not waited.`), btn('Print today’s', () => { cur.n++; G.rerender(); }, { c: 'xs' })) : null), ctl = last || !r.params.length ? controls(S, r, p, cur) : h('div.prm', h('div', { style: { height: '66px' } }));
  const more = co && REPORTS.filter((x) => x.id !== id && x.params[0]?.key === 'co');
  const paper = job(view, key, write, (x) => (x.ok ? sheet(x, key) : h('article.paper', { key: 'no' }, h('div.mst', h('span', `${S.ents.P.firm} research`), h('time', x.asof)), h('h1', r.name), empty('Not printed', x.msg, r.params.length ? h('p.mut', 'Change the choices above and it will try again.') : btn('Browse stocks', () => G.go('stocks'), { c: 'pri' })))), { seen: cur.counted ? null : 'report', label: 'Setting type', h: 420, c: 'paper' });
  const foot = h('div.ft', { key: 'ft' }, more && h('div.mb.more', h('div.sm.mut.lbl', `More on ${S.cos[co].name}`), h('div.row.acts', btn('Company page', () => G.go('company', co), { c: 'xs' }), btn('Project it', () => G.go('lab', co), { c: 'xs' }), more.map((x) => btn(x.name, () => go(x.id, { co }), { c: 'xs' })))), h('div.pn', prev ? h('button.btn', { type: 'button', onclick: () => go(prev.id, keepCo(prev)) }, h('span', h('small', 'Previous'), prev.name)) : h('span'), next ? h('button.btn', { type: 'button', onclick: () => go(next.id, keepCo(next)) }, h('span', h('small', 'Next'), next.name)) : h('span')));
  return h('div.rv', { key: id }, bar, h('div.rgrid', h('aside', { key: 'side' }, ctl && h('div.panel', { key: 'ctl' }, ctl), old, last?.ok && last.sections.length > 2 && h('nav.panel.sidel', { key: 'toc', 'aria-label': 'In this report' }, h('h3', 'In this report'), last.sections.map((s, k) => h('button.lnk', { type: 'button', onclick: () => jump(k) }, s.title))), more && h('nav.panel.sidel', { key: 'more', 'aria-label': 'More on this company' }, h('h3', `More on ${S.cos[co].name}`), h('button.lnk', { type: 'button', onclick: () => G.go('company', co) }, 'Company page'), h('button.lnk', { type: 'button', onclick: () => G.go('lab', co) }, 'Projections'), more.map((x) => h('button.lnk', { type: 'button', onclick: () => go(x.id, { co }) }, x.name)))), h('div.rmain', paper, foot)));
}

const CSS = `
.rtop{margin-bottom:14px}.rseg{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;align-self:start;max-width:100%}.rseg::-webkit-scrollbar{display:none}
.rp{padding-bottom:4px}.rl2>*+*{border-top:1px solid var(--line)}.lnk{background:none;border:0;padding:0 4px;min-height:34px;color:var(--ink2);font-size:13px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.rr{display:flex;gap:12px;align-items:center;width:100%;text-align:left;background:none;border:0;padding:10px 0;min-height:58px;cursor:pointer}.rr>span:last-child{flex:1}.rr b{display:block;font:600 17px/1.2 var(--serif)}.rr>span>span{display:block;color:var(--ink2);font-size:14px;line-height:1.35;margin-top:1px}.rr:hover b{text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:3px}
.ri{display:grid;place-items:center;width:34px;height:34px;border-radius:50%;background:var(--sunk);color:var(--ink2);flex:none}.rc{padding:10px 0;display:grid;gap:8px}
.lib{columns:3 330px;column-gap:34px}.lib section{break-inside:avoid;margin-bottom:22px}.lib h2{border-top:3px double var(--ink);padding:7px 0 3px;font-size:21px}.lib .rr{border-top:1px solid var(--line2)}.lib .rr:first-child{border-top:0}.lib .ri{display:none}
.tools{display:flex;gap:8px;align-items:center;margin-bottom:12px}
.rgrid{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:18px;align-items:start;max-width:1240px}.rgrid aside{grid-column:2;grid-row:1;display:grid;gap:12px;position:sticky;top:0}.rmain{grid-column:1;grid-row:1}
.prm{display:grid;gap:12px}.pk{justify-content:flex-start;width:100%;min-height:44px;text-align:left}.pk>span:not([aria-hidden]){flex:1;overflow:hidden;text-overflow:ellipsis}.age:empty{display:none}.age .sm{color:var(--ink2)}
.asm summary{cursor:pointer;min-height:44px;display:flex;align-items:center;gap:8px;flex-wrap:nowrap}.asm summary::after{content:"";width:8px;height:8px;border-right:2px solid var(--ink2);border-bottom:2px solid var(--ink2);transform:rotate(45deg);margin:0 6px 4px auto;flex:none}.asm[open] summary::after{transform:rotate(225deg);margin-bottom:-4px}.asm summary span{color:var(--ink2);font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.asm[open] summary span{visibility:hidden}.asm .prm{padding-top:6px}
.paper{background:var(--raise);border:1px solid var(--line);border-radius:4px;padding:26px 38px 30px;font-size:14.5px}.lw.paper{min-height:340px}.lw.paper .lw-old .paper{padding:0;border:0;margin:0}
.mst{display:flex;justify-content:space-between;gap:12px;font:500 14.5px/1.2 var(--serif);color:var(--ink2);padding-bottom:7px}.band{color:var(--up);height:9px;overflow:hidden;opacity:.8;margin-bottom:16px}.band svg{display:block;height:9px;width:900px;max-width:none}
.paper h1{font-size:34px;line-height:1.08;margin:0 0 12px;text-wrap:balance}.sum{font:400 21px/1.36 var(--serif);max-width:60ch;margin:0 0 18px;text-wrap:pretty}
.kp{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));border-top:1px solid var(--ink);border-bottom:1px solid var(--ink)}.kp>div{padding:10px 12px 10px 0}.kp small{display:block;color:var(--ink2);font-size:13px;line-height:1.3}.kp b{font-size:21px;font-weight:630;line-height:1.25;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}.kp i{display:block;font-style:normal;font-size:13px}
.toc{margin-top:12px}.toc .btn{border-color:var(--line)}.paper section{margin-top:28px;scroll-margin-top:12px}.paper section>h2{border-top:1px solid var(--line2);padding-top:9px;margin-bottom:10px;font-size:21px}
.txt{font:400 17px/1.5 var(--serif)}.txt p{max-width:66ch}.pts{margin:0;padding:0;list-style:none;font:400 17px/1.4 var(--serif);max-width:66ch}.pts li{padding:7px 0 7px 18px;position:relative;border-top:1px solid var(--line)}.pts li:first-child{border-top:0;padding-top:0}.pts li::before{content:"";position:absolute;left:2px;top:.98em;width:6px;height:6px;background:var(--down);transform:rotate(45deg)}.pts li:first-child::before{top:.5em}
.nt{color:var(--ink2);font:italic 400 15px/1.4 var(--serif);margin-top:9px}.colo{margin-top:30px;padding-top:10px;border-top:3px double var(--line2);color:var(--ink2);font:400 14px/1.4 var(--serif);max-width:none}
.paper .scroll th,.paper .scroll td:first-child,.paper .scroll th:first-child{background:var(--raise)}.paper .co{text-decoration:underline;text-decoration-color:var(--line2);text-underline-offset:3px}.paper td{vertical-align:top}.paper .pf td:not(.n):not(:first-child){min-width:112px}.paper .wide td:first-child{min-width:128px}.paper .card{border-color:var(--line)}
.ldr{display:grid;gap:9px}.ldr>div{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 10px;font-size:14.5px}.ldr b{font-weight:620;font-variant-numeric:tabular-nums}.ldr>div>div{grid-column:1/-1;height:9px;background:var(--sunk);border-radius:3px;position:relative}.ldr i{position:absolute;top:0;bottom:0;border-radius:3px}.ldr .tot span{font-weight:650}
.ft{margin-top:18px}.pn{display:grid;grid-template-columns:1fr 1fr;gap:10px}.pn .btn{justify-content:flex-start;text-align:left;padding:9px 14px;white-space:normal}.pn .btn:last-child{justify-content:flex-end;text-align:right}.pn small{display:block;color:var(--ink2);font-weight:400;font-size:13px}.ft .lbl{margin-bottom:6px}
.sidel{display:grid;justify-items:start}.sidel h3{margin-bottom:4px}.sidel .lnk{text-decoration:none;font-size:14px;min-height:30px;text-align:left;padding:3px 0;color:var(--ink)}.sidel .lnk:hover{text-decoration:underline}.w12 .rl2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:0 34px}.w12 .rl2>*+*{border-top:0}
@media(min-width:1081px){.paper .toc,.ft .more{display:none}}
@media(max-width:1080px){.sidel{display:none}.rgrid{grid-template-columns:minmax(0,1fr)}.rgrid aside,.rmain{grid-column:1;grid-row:auto}.rgrid aside{position:static}.rgrid aside:not(:has(.panel:not(.sidel),.row)){display:none}.rgrid .prm{grid-template-columns:repeat(auto-fit,minmax(min(100%,230px),1fr))}}
@media(max-width:820px){.tools .btn{padding-inline:12px}.rgrid{gap:12px}.paper{margin-inline:-12px;border-width:1px 0;border-radius:0;padding:16px 16px 22px;font-size:15px}.paper h1{font-size:27px}.sum{font-size:19px;line-height:1.36;margin-bottom:14px}.kp{grid-template-columns:repeat(2,minmax(0,1fr))}.kp b{font-size:20px}.paper .acts{margin-inline:-16px;padding-inline:16px}.paper section{margin-top:24px}.lib{columns:auto}.lib .rr{padding:11px 0}.txt,.pts{font-size:17px}.head .sub{margin-top:-4px}.rseg button{padding-inline:12px}}
@media(max-width:380px){.tools .btn{padding-inline:9px;gap:5px}}`;

export default {
  id: 'reports', nav: 'Reports', icon: 'book',
  render(id, x) {
    const st = local('reports', () => ({ q: '', g: '', recent: [], cur: null, curs: {}, id: null, x: null, S: null })); if (st.S !== G.S) Object.assign(st, { S: G.S, recent: [], cur: null, curs: {}, id: null });
    const r = id && reportById(id); if (!r) { st.id = null; return h('div.lab.reps', h('style', CSS), id && h('div.mb', note('No report by that name. The library has these.', 'warn')), front(st)); }
    if (st.id !== id && !x && st.curs[id]) { st.id = id; st.cur = st.curs[id]; } // the back button returns to the page as it was left
    if (st.id !== id || (x && x !== st.x)) { const { _c, ...given } = x && typeof x === 'object' ? x : {}, ks = r.params.map((d) => d.key); st.id = id; st.x = x; st.cur = { given: Object.fromEntries(Object.entries(given).filter(([k, v]) => ks.includes(k) && v != null)), draft: {}, n: 0, counted: !!_c, last: null, item: null, open: false }; st.curs[id] = st.cur; }
    return h('div.lab.reps', h('style', CSS), h('style', labCss), reading(id, st));
  },
};
