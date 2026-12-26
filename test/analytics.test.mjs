import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGame, startGame, step, act, audit } from '../js/engine/index.js';
import { transferShares, debtsOf, totalDebt, groupOf, pos, cash, nameOf } from '../js/engine/ledger.js';
import { estEbitda, trueEbitda, coRev, debtYield, yld } from '../js/engine/valuation.js';
import { account, accruedTax } from '../js/engine/market.js';
import * as DV from '../js/engine/derivs.js';
import * as LMT from '../js/engine/lmt.js';
import * as CH from '../js/engine/ch11.js';
import { money } from '../js/engine/util.js';
import { listingBill } from '../js/engine/company.js';
import * as M from '../js/analytics/dealmath.js';
import * as Q from '../js/analytics/screener.js';
import * as R from '../js/analytics/reports.js';
import { disguise } from './leak-world.mjs';

// ---------- fixture: five quarters of history and a player with a bit of everything ----------
const S = newGame({ seed: 'research', scenario: 'modern', difficulty: 'heir', years: 0 }); for (let i = 0; i < 335; i++) step(S);
const free = () => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && !Object.keys(c.holders).length), cap = (c) => c.px * c.shares,
  bySize = (a, b) => cap(b) - cap(a);
S.ents.P.cash = 20000; const mids = free().filter((c) => c.segs.length > 1 && totalDebt(S, c) > 40 && cap(c) > 200 && cap(c) < 4000).slice(0, 2);
for (const c of mids) transferShares(S, 'PUB', 'P', c, c.shares * .6, c.px);
const [A, B] = mids; A.cash += 300; const sub = free().filter((c) => cap(c) < 150)[0]; transferShares(S, 'PUB', A.id, sub, sub.shares * .7, sub.px);
const large = free().sort(bySize); for (const c of large.slice(4, 8)) act(S, { type: 'eq.trade', co: c.id, q: 60 / c.px });
act(S, { type: 'eq.trade', co: large[10].id, q: -20 / large[10].px });
const junk = Object.values(S.debts).filter((d) => d.kind !== 'RCF' && d.face > 200 && d.px > .7 && S.cos[d.co].h > .008 && S.cos[d.co].status === 'public');
for (const d of junk.slice(0, 2)) act(S, { type: 'debt.trade', debt: d.id, face: 25 });
const g10 = Object.values(S.govs).find((g) => g.T === 10); act(S, { type: 'gov.trade', gov: g10.id, face: 50 });
{ const ex = DV.expiries(S); act(S, { type: 'opt.trade', und: { t: 'idx' }, cp: 'P', k: DV.strikes(S, 'idx', ex[4])[4], exp: ex[4], q: 40 });
  act(S, { type: 'fut.trade', c: 'CL', exp: DV.futList(S, 'CL')[3].exp, q: 50 }); act(S, { type: 'swp.open', kind: 'cds', side: 'buy', co: junk[0].co, n: 10, T: 5 }); }
for (let i = 0; i < 12; i++) step(S);
const live = S.order.map((i) => S.cos[i]).filter((c) => c.status !== 'dead'), pub = live.filter((c) => c.status === 'public'),
  lbos = pub.filter((c) => !c.deal && estEbitda(c) > 20 && M.lbo(S, c.id, {}, true).ok).slice(0, 25), owing = live.filter((c) => totalDebt(S, c) > 20 && c.debt.length > 2);
const flaws = (x, path = '', out = []) => { if (typeof x === 'number') { if (!Number.isFinite(x)) out.push(path + '=' + x);
    } else if (x === undefined || typeof x === 'function') out.push(`${path} is ${typeof x}`); else if (x && typeof x === 'object') for (const k in x) flaws(x[k], `${path}.${k}`, out);
  return out; };
const near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b} (tolerance ${tol})`);

test('fixture is sound', () => { assert.deepEqual(audit(S), []); assert.ok(groupOf(S, 'P').length >= 3); assert.ok(lbos.length > 10 && owing.length > 20);
    assert.ok(S.ents.P.port.opt.length && S.ents.P.port.swp.length && S.ents.P.port.fut.length); });

// ---------- the contract every caller depends on ----------
const KINDS = new Set(['table', 'line', 'bar', 'fan', 'waterfall', 'heat', 'stack', 'scatter', 'text']),
  FMTS = new Set(['money', 'pct', 'spct', 'px', 'num', 'n1', 'n2', 'mult', 'bps', 'cents', 'date', 'my', 'text']);
function checkReport(x, id) {
  assert.deepEqual(flaws(x), [], id); assert.equal(typeof x.title, 'string'); assert.ok(!/!|\u2014|undefined|NaN|\[object|[\u{1F300}-\u{1FAFF}]/u.test(JSON.stringify([x.title, x.summary,
            x.kpis, x.sections.map((s) => [s.title, s.note, s.text])])), `${id}: copy ${x.summary}`);
  if (!x.ok) { assert.ok(x.msg.length > 10, id); return; } assert.ok(x.summary.length > 60 && x.kpis.length >= 2 && x.kpis.length <= 6, `${id}: summary and kpis`);
  for (const k of x.kpis) assert.ok(typeof k.label === 'string' && typeof k.value === 'string' && (k.delta === undefined || typeof k.delta === 'string'), `${id} kpi`);
  for (const s of x.sections) { const at = `${id}/${s.title}`; assert.ok(KINDS.has(s.kind) && s.title, at);
    if (s.kind === 'table') { assert.equal(new Set(s.cols.map((c) => c.key)).size, s.cols.length, at);
      for (const c of s.cols) { assert.ok(FMTS.has(c.fmt) && c.label, `${at} ${c.key}`);
        for (const r of s.rows) if (r[c.key] !== null) assert.equal(typeof r[c.key], c.fmt === 'text' ? 'string' : 'number', `${at} ${c.key}`);
        } if (s.link) for (const r of s.rows) assert.ok(r[s.link] === null || S.cos[r[s.link]], `${at} link`); }
    if (s.kind === 'line' || s.kind === 'stack') for (const y of s.series) assert.equal(y.y.length, s.x.length, at);
    if (s.kind === 'bar') for (const y of s.series) assert.equal(y.v.length, s.cats.length, at);
    if (s.kind === 'heat') { assert.equal(s.v.length, s.rows.length, at); for (const r of s.v) assert.equal(r.length, s.cols.length, at);
      } if (s.kind === 'fan') for (const p of [5, 25, 50, 75, 95]) assert.equal(s.p[p].length, s.x.length, at);
    if (s.kind === 'text') assert.ok(s.text.every((t) => typeof t === 'string'), at); }
}
test('every report runs, reads well, is finite, and changes nothing', () => {
  assert.ok(R.REPORTS.length >= 26); assert.equal(new Set(R.REPORTS.map((r) => r.id)).size, R.REPORTS.length); const before = JSON.stringify(S);
  for (const r of R.REPORTS) { assert.ok(r.name && r.blurb && R.GROUPS.includes(r.group), r.id); const x = R.runReport(S, r.id); checkReport(x, r.id); assert.ok(x.ok, `${r.id}: ${x.msg}`);
    assert.deepEqual(Object.keys(x.params), r.params.map((p) => p.key)); for (const p of r.params) { const o = R.paramOptions(S, p); assert.ok(Array.isArray(o));
      if (['select', 'company', 'industry', 'commodity', 'raider', 'debt',
            'account'].includes(p.type)) assert.ok(o.length && o.every((z) => z.length === 2) && o.some((z) => z[0] === x.params[p.key]), `${r.id}.${p.key} default is on the list`); } }
  assert.equal(JSON.stringify(S) === before, true, 'a report mutated the state'); assert.deepEqual(audit(S), []);
});
test('company reports hold up across the whole market', () => {
  for (const id of ['statements', 'comps', 'breakup', 'lbo', 'credit', 'capital', 'documents', 'owners']) for (const c of live.filter((_, i) => i % 5 === 0)) checkReport(R.runReport(S, id,
        { co: c.id }), `${id} ${c.id}`);
  for (const c of live.filter((_, i) => i % 12 === 0)) for (const id of ['research', 'dcf', 'relval']) checkReport(R.runReport(S, id, { co: c.id }), `${id} ${c.id}`);
  for (const c of Object.keys(S.cmd)) checkReport(R.runReport(S, 'commodity', { cmd: c }), c);
  for (const e of Object.values(S.ents)) if (e.kind === 'raider') checkReport(R.runReport(S, 'rival', { rid: e.id }), e.id);
});
test('hostile input is refused, politely', () => {
  const X = structuredClone(S), dead = X.cos[pub[3].id]; dead.status = 'dead'; const no = (x) => { assert.equal(x.ok, false); assert.ok(x.msg.length > 5); };
  for (const [id, p] of [['nope', {}], ['constructor', {}], ['research', { co: 'ZZZZ' }], ['research', { co: '__proto__' }], ['research', { co: dead.id }], ['credit', { co: 7 }],
        ['lbo', { premium: NaN }], ['lbo', { premium: 'high' }], ['lbo', { lev: true }], ['calendar', { who: 'them' }], ['industry', { ind: 'toString' }], ['commodity', { cmd: 'XX' }],
        ['rival', { rid: 'P' }], ['rival', { rid: 'F01' }], ['bond', { debt: 'nope' }], ['portfolio', { eid: 'R01' }], ['portfolio', { window: 'forever' }],
        ['merger', { acq: A.id, tgt: A.id }], ['macro', { scenario: 'apocalypse' }], ['research', 'text']]) no(R.runReport(X, id, p));
  const c = pub[0].id; for (const x of [M.lbo(X, 'ZZ'), M.lbo(X, dead.id), M.lbo(X, null), M.lbo(X, c, { entryPremium: 'x' }), M.lbo(X, c, { px: NaN }),
        M.lbo(X, lbos[0].id, { tranches: [{ name: 'x' }] }), M.lbo(X, lbos[0].id, { tranches: [{ x: 60 }] }), M.lbo(X, lbos[0].id, { lev: 15, entryPremium: -.6 }), M.merger(X, c, c),
        M.merger(X, c, 'ZZ'), M.merger(X, c, pub[1].id, { cashPct: Infinity }), M.breakup(X, 'ZZ'), M.breakup(X, c, { premium: {} }), M.comps(X, dead.id), M.capTable(X, 'ZZ'),
        M.capTable(X, c, { drawn: 'all' }), M.capArb(X, 'ZZ'), M.bondMath(X, 'ZZ'), M.bondMath(X, null), M.bondMath(X, { cpn: .05 }), M.futCurve(X, 'ZZ')]) no(x);
  for (const q of [null, 7, { filters: 'x' }, { filters: [{ f: 'zzz', op: '<', v: 1 }] }, { filters: [{ f: 'evx', op: '~', v: 1 }] }, { filters: [{ f: 'evx', op: '<' }] },
        { filters: [{ f: 'evx', op: 'between', v: [1] }] }, { filters: [{ f: 'evx', op: '<', v: NaN }] }, { filters: [null] }, { sort: 'zzz' }, { universe: 'mars' },
        { universe: 'constructor' }]) no(Q.screen(X, q)); assert.deepEqual(Q.metric(X, 'ZZ'), {}); assert.equal(Q.metric(X, c, 'zzz'), null); no(Q.runPreset(X, 'zzz'));
});
test('nothing leaks: hidden earnings, unfiled stakes', () => {
  for (const f of ['reports', 'screener', 'dealmath']) { const src = readFileSync(new URL(`../js/analytics/${f}.js`, import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
    assert.ok(!/\.hid\b/.test(src), `${f} reads co.hid`); assert.ok(!/trueEbitda\(/.test(src), `${f} calls trueEbitda`); }
  // a very different truth, the same consensus
  const X = structuredClone(S), id = large.slice(15).find((x) => x.segs.length > 1).id, c = X.cos[id]; disguise(X, c, .25); // the quarter so far included
  near(estEbitda(c) / estEbitda(S.cos[id]), 1, 1e-9);
  const a = Q.metric(S, id), b = Q.metric(X, id); for (const k in a) if (typeof a[k] === 'number') near(b[k], a[k], 1e-6 * Math.max(1, Math.abs(a[k])), k);
  const p = R.stance(S, id), q = R.stance(X, id); assert.equal(p.word, q.word); near(p.target / q.target, 1, 1e-6, 'target');
  assert.equal(M.eyes(S, A).ebitda, trueEbitda(A)); assert.equal(M.eyes(S, A).src, 'management accounts'); assert.equal(M.eyes(S, large[20]).ebitda, estEbitda(large[20]));
  const Y = structuredClone(S), t = Y.cos[large[15].id], r = Object.values(Y.ents).find((e) => e.kind === 'raider' && !e.bust); transferShares(Y, 'PUB', r.id, t, t.shares * .07, t.px);
  (Y.flags.ma.stk[t.id] ||= {})[r.id] = { s: 0, last: .07, due: Y.day + 4, filed: null };
  assert.ok(!JSON.stringify(R.runReport(Y, 'owners', { co: t.id }).sections[0]).includes(r.name));
  assert.ok(!JSON.stringify(R.runReport(Y, 'rival', { rid: r.id }).sections.find((s) => s.title === 'Disclosed holdings')).includes(t.name)); assert.equal(Q.metric(Y, t.id, 'raid'), 0);
  Y.flags.ma.stk[t.id][r.id].filed = Y.day; assert.ok(JSON.stringify(R.runReport(Y, 'owners', { co: t.id }).sections[0]).includes(r.name));
});

// ---------- economics ----------
test('buyouts: the arithmetic closes', () => {
  for (const c of lbos) {
    const r = M.lbo(S, c.id, { entryPremium: .25, costSave: 2 }), sumOf = (a) => a.reduce((s, x) => s + x.amt, 0), a = r.attribution.reduce((s, x) => s + x.value, 0),
      n = r.assumptions.exitYear; near(sumOf(r.uses), sumOf(r.sources), 1e-6 * r.total, `${c.id} sources and uses`); near(a, r.gain, 1e-6 * r.total, `${c.id} attribution`);
    near(r.irr, r.moic ** (1 / n) - 1, 1e-9);
    r.schedule.forEach((y, i) => { if (!i) return; const p = r.schedule[i - 1]; near(y.cash - p.cash, y.fcf + (y.debt - p.debt), 1e-6 * r.total, `${c.id} cash in year ${i}`);
        assert.ok(y.debt >= -1e-9); });
    const p20 = r.maxPrice[1]; if (p20.px > .1 && r.exit.equity > 0) near(M.lbo(S, c.id,
          { px: p20.px, costSave: 2, tranches: r.sources.filter((s) => s.k === 'debt').map((s) => ({ name: s.label, amt: s.amt, rank: s.rank, cpn: s.cpn, fix: s.fix,
              kind: s.fix ? 'NOTE' : 'TL' })), exitMultiple: r.exit.mult }).irr ?? .2, .2, .012, `${c.id} price for 20%`);
  }
  const c = lbos.find((x) => M.lbo(S, x.id).financeable), g = M.lbo(S, c.id), z = g.sens[0].z; for (const row of z) for (let j = 1; j < row.length; j++) assert.ok(row[j] >= row[j - 1]);
  for (let i = 1; i < z.length; i++) assert.ok(z[i][2] <= z[i - 1][2]); near(z[4][2], g.irr, 1e-6, 'the grid agrees with the model');
  assert.ok(M.lbo(S, c.id, { sweep: 0 }).exit.lev > g.exit.lev); assert.ok(M.lbo(S, c.id, { growth: .1 }).irr > M.lbo(S, c.id, { growth: 0 }).irr);
  const L = M.lboCandidates(S, 10); assert.ok(L.length > 3); for (let i = 1; i < L.length; i++) assert.ok(L[i].irr <= L[i - 1].irr);
});
test('the buyout model stops paying for the listing, and says how much that is', () => {
  for (const c of lbos.filter((x) => x.status === 'public').slice(0, 6)) { const X = { ...S, cos: { ...S.cos, [c.id]: { ...c, status: 'private' } } }, o = { px: c.px * 1.3, exitYear: 4 }, on = M.lbo(S, c.id, o, true), off = M.lbo(X, c.id, o, true), g = (i) => on.schedule[i].ebitda - off.schedule[i].ebitda;
    near(on.assumptions.listing, listingBill(c), 1e-9); assert.equal(off.assumptions.listing, 0); near(g(4) / listingBill(c), 1, 1e-6); assert.ok(g(1) > .5 * g(4) && g(1) < .8 * g(4)); assert.ok(on.irr > off.irr); }
  assert.match(JSON.stringify(R.runReport(S, 'lbo', { co: lbos[0].id })), /stops paying for being listed/);
});

test('mergers: accretion, ownership and the break-even agree with each other', () => {
  const a = large[1], b = large[40], r = M.merger(S, a.id, b.id, { cashPct: .2, debtPct: .3, premium: .3 }); near(r.mix.stock, .5, 1e-9); near(r.issued * a.px, .5 * r.eqv, 1e-6 * r.eqv);
  near(r.ownership.a + r.ownership.b, 1, 1e-12); for (const c of r.contribution) if (c.pctA != null) near(c.pctA + c.pctB, 1, 1e-9);
  const lo = M.merger(S, a.id, b.id, { cashPct: 0, debtPct: 1, premium: .3, synergies: 0 }), be = lo.breakeven[2];
  if (be > 1e-6) near(M.merger(S, a.id, b.id, { cashPct: 0, debtPct: 1, premium: .3, synergies: be }).years[2].acc, 0, 1e-6, 'break-even synergies break even');
  assert.ok(M.merger(S, a.id, b.id, { premium: .6 }).years[0].acc < M.merger(S, a.id, b.id, { premium: 0 }).years[0].acc);
  assert.ok(M.merger(S, a.id, b.id, { synergies: 500 }).years[2].acc > r.years[2].acc);
  assert.equal(M.merger(S, sub.id, b.id, { cashPct: 0, debtPct: 0 }).mix.stock, 1); near(r.value.premium, .3 / 1.3 * r.eqv, 1e-6 * r.eqv);
});
test('break-ups: the bridge ends where it says, and spinning pays no tax', () => {
  let n = 0; for (const c of pub.filter((x) => x.segs.length > 1)) { const r = M.breakup(S, c.id), run = r.steps.filter((s) => !s.total).reduce((s, x) => s + x.v, 0),
      end = r.steps.at(-1).v; near(run, end, 1e-6 * r.mv, c.id); near(Math.max(0, end) / c.shares, r.perShare, 1e-6 * Math.max(1, r.perShare));
    near(r.parts.reduce((s, p) => s + p.pct, 0), 1, 1e-9); assert.ok(r.tax >= -1e-9);
    if (r.perShare > 0) assert.ok(M.breakup(S, c.id, { premium: .3 }).perShare > M.breakup(S, c.id, { premium: 0 }).perShare); n++; } assert.ok(n > 10);
});
test('comparables: ranks, implied values and precedents are coherent', () => {
  for (const c of pub.filter((_, i) => i % 9 === 0)) { const r = M.comps(S, c.id); assert.ok(r.peers.length >= 3 && !r.peers.some((p) => p.id === c.id));
    for (const s of r.stats) { if (s.rank != null) assert.ok(s.rank >= 0 && s.rank <= 1); if (s.mid != null) assert.ok(s.lo <= s.mid && s.mid <= s.hi);
      } for (const x of r.implied) assert.ok(x.lo <= x.mid + 1e-9 && x.mid <= x.hi + 1e-9); }
  for (const p of M.precedents(S, null, 50)) assert.ok(p.ev > 0 && p.d <= S.day);
});
test('capital structure: priority, recovery curves and the pivotal tranche', () => {
  for (const c of owing) {
    const r = M.capTable(S, c.id); let last = -1; for (const t of r.rows) { if (t.lev != null) { assert.ok(t.lev >= last - 1e-9); last = t.lev;
        } near(t.holders.reduce((s, h) => s + h.pct, 0) > 1.0001 ? 0 : 1, 1, 0); }
    for (const s of r.curve.series) for (let i = 0; i < s.y.length; i++) { assert.ok(s.y[i] >= -1e-9 && s.y[i] <= 1 + 1e-9);
      if (i) assert.ok(s.y[i] >= s.y[i - 1] - 1e-6, `${c.id} recovery rises with value`); } const at = r.curve.x.length - 1;
    assert.ok(r.curve.series.reduce((s, x) => s + x.v[at], 0) + r.curve.equity[at] <= r.curve.x[at] + c.cash + 1e-6, 'nobody is paid money that is not there');
    for (const x of r.curve.series) for (const y of r.curve.series) if (x.rank < y.rank && !S.debts[x.id].silo && !S.debts[y.id].silo && S.debts[y.id].claimX === 1 && y.rank < 40) for (let i = 0; i < x.y.length; i++) assert.ok(x.y[i] >= y.y[i] - .02,
        `${c.id} seniors first`); if (r.fulcrum) assert.ok(r.fulcrum.rec < 1);
  }
  const c = owing.find((x) => debtsOf(S, x).some((d) => d.kind === 'RCF' && d.commit - d.face > 5)); assert.ok(M.capTable(S, c.id, { drawn: 1 }).debt > M.capTable(S, c.id).debt);
});
test('merger arbitrage: a live bid is priced between the offer and the fall', () => {
  const X = structuredClone(S), t = X.cos[large[60]?.id || large.at(-5).id]; X.ents.P.cash = 50000; const r = act(X, { type: 'deal.tender', tgt: t.id, co: t.id, px: t.px * 1.35 });
  assert.ok(r.ok, r.msg); assert.deepEqual(audit(X), []); const a = M.riskArb(X).find((d) => d.co === t.id); assert.ok(a, 'the bid is on the tape');
  near(a.offer, t.px * (1 + a.gross), 1e-6 * a.offer); if (a.implied != null) assert.ok(a.implied >= 0 && a.implied <= 1); near(a.ev, a.odds * a.gross + (1 - a.odds) * a.down, 1e-9);
  checkReport(R.runReport(X, 'arb'), 'arb'); checkReport(R.runReport(X, 'research', { co: t.id }), 'research in play');
});
test('capital-structure arbitrage: the hedge hedges and the sign is right', () => {
  const X = structuredClone(S), c = pub.filter((x) => x.h > .008 && x.h < .05 && totalDebt(S, x) > 100 && !x.deal && !x.dis).sort((a, b) => totalDebt(S, b) - totalDebt(S, a))[0],
    fair = M.capArb(X, c.id); X.cos[c.id].px *= .6; const cheap = M.capArb(X, c.id); X.cos[c.id].px *= 1.6 / .6; const dear = M.capArb(X, c.id);
  assert.ok(cheap.equity > fair.equity && dear.equity < fair.equity); assert.equal(cheap.side, 1); assert.equal(dear.side, -1); near(cheap.cds, fair.cds, 1e-12, 'the swap does not care');
  const at = (r, x) => r.grid.find((g) => Math.abs(g.x - x) < 1e-9); assert.equal(at(cheap, 0).net, 0);
  assert.ok(Math.abs(at(cheap, -.1).net) < Math.abs(at(cheap, -.1).cds) && at(cheap, -.4).net > at(cheap, -.1).net, 'long protection, long stock is long convexity');
  for (const l of cheap.legs) assert.ok(l.act.type && l.label);
});
test('bond arithmetic agrees with the engine and with itself', () => {
  const own = Object.values(S.debts).find((x) => S.cos[x.co].pv?.quiet && x.face > 0); assert.match(M.bondMath(S, own.id).msg, /is private/); // the loans of a private company are nobody's business until he has been shown them
  for (const d of Object.values(S.debts).filter((x) => x.face > 0 && x.ytm < 2 && !S.cos[x.co].pv)) { const b = M.bondMath(S, d.id); near(b.y, debtYield(S, d), 1e-5, d.id); assert.ok(b.ytw <= b.y + 1e-9);
    near(b.year.carry + b.year.pull + b.year.roll, b.year.total, 1e-9); }
  const p = M.bondMath(S, { cpn: .05, T: 10, px: 1 }); near(p.y, .05, 1e-6, 'par bond yields its coupon');
  const up = M.bondMath(S, { cpn: .05, T: 10, px: 1.01 }), dn = M.bondMath(S, { cpn: .05, T: 10, px: .99 }); near((dn.y - up.y) * p.dur, .02, 1e-4, 'duration'); assert.ok(p.conv > 0);
  near(p.curve[6].px, 1 - p.dur * .03 + p.conv * .00045, 4e-3, 'convexity'); near(M.bondMath(S, { cpn: 0, T: 5, px: Math.exp(-.2) }).dur, 5, 1e-3, 'a zero lasts as long as it says');
  for (const g in S.govs) near(M.bondMath(S, g).z, 0, .002, g);
  const C = M.curveTrades(S), dv = (L) => L.reduce((s, l) => s + l.side * l.dv01, 0); for (const f of C.flies) near(dv(f.legs), 0, 1e-12, f.name);
  for (const s of C.slopes) { near(dv(s.steepener.legs), 0, 1e-12); near(s.steepener.carry, -s.flattener.carry, 1e-12); } near(C.points.find((x) => x.T === 10).y, yld(S, 10), 1e-12);
  for (const c in S.cmd) { const f = M.futCurve(S, c); assert.equal(f.shape, f.roll1y > .015 ? 'backwardation' : f.roll1y < -.015 ? 'contango' : 'flat');
    for (const r of f.rows) assert.equal(Math.sign(r.basis), -Math.sign(r.roll) || 0); }
});

// ---------- the player's own reports ----------
const sect = (id, title, p) => R.runReport(S, id, p).sections.find((s) => s.title.startsWith(title));
test('statements: cash moves by what the cash flow says', () => {
  let ok = 0, n = 0; for (const c of pub.filter((x) => x.q.length >= 4 && !S.ents.P.port.eq[x.id])) { const cf = sect('statements', 'Cash flow', { co: c.id }).rows,
      bs = sect('statements', 'Balance sheet', { co: c.id }).rows; for (let i = 1; i < cf.length; i++) { n++;
      if (Math.abs(bs[i].cash - bs[i - 1].cash - cf[i].chg) < 1e-3 * Math.max(1, Math.abs(bs[i].cash), Math.abs(cf[i].cfo), Math.abs(cf[i].dbt))) ok++;
      } for (const b of bs) near(b.assets - b.debt - b.otherL, b.eq, 1e-3 * Math.max(1, b.assets), c.id); } assert.ok(ok / n > .97, `${ok} of ${n} quarters reconcile`);
});
test('portfolio: attribution adds up to net worth', () => {
  const w = sect('portfolio', 'Where the money'), run = w.items.slice(0, -1).reduce((s, x) => s + x.v, 0); near(run, w.items.at(-1).v, 1e-6 * run);
  near(w.items.at(-1).v, account(S, 'P').nw, 1e-6); const h = sect('portfolio', 'Holdings').rows;
  assert.equal(h.length, Object.keys(S.ents.P.port.eq).length + Object.keys(S.ents.P.port.debt).length + Object.keys(S.ents.P.port.gov).length + 3);
  assert.ok(h.some((r) => r.kind === 'Short' && r.mv < 0));
});
test('empire: gross is yours plus theirs, and loans inside the family vanish', () => {
  const rows = (X) => R.runReport(X, 'empire').sections[0].rows, get = (X, l) => rows(X).find((r) => r.label === l);
  for (const r of rows(S)) near(r.prop + r.minority, r.gross, 1e-9 * Math.max(1, Math.abs(r.gross)));
  near(get(S, 'EBITDA').gross, groupOf(S, 'P').reduce((s, i) => s + trueEbitda(S.cos[i]), 0), 1e-6);
  const econ = R.runReport(S, 'empire').sections[1].rows.find((r) => r.id === sub.id);
  near(econ.w, pos(S, A.id, sub.id) / sub.shares * pos(S, 'P', A.id) / A.shares, 1e-9, 'look-through interest'); near(econ.votes, pos(S, A.id, sub.id) / sub.shares, 1e-9, 'votes');
  const X = structuredClone(S), r = act(X, { type: 'cap.loan', from: A.id, to: B.id, amt: 20 });
  if (r.ok) { assert.deepEqual(audit(X), []); near(get(X, 'Outside debt').gross, get(S, 'Outside debt').gross, 1e-6, 'an intercompany loan is not outside debt'); }
});
test('tax: the bill matches the ledger, and harvesting never costs money', () => {
  const x = R.runReport(S, 'tax'), t = x.sections[0].rows; near(t.at(-1).tax, account(S, 'P').tax, 1e-9, 'the bill includes tax on interest earned and not yet paid'); assert.ok(t.at(-1).tax >= accruedTax(S, 'P') - 1e-9); near(t.slice(0, -1).reduce((s, r) => s + (r.tax || 0), 0), t.at(-1).tax, 1e-9);
  const u = x.sections.find((s) => s.title === 'Unrealised').rows; for (const r of u) if (r.pnl < 0) assert.ok(r.tax <= 1e-9); else assert.ok(r.tax >= -1e-9);
});

// ---------- the screener ----------
test('screener: filters filter, sorts sort, presets work', () => {
  assert.ok(Q.FIELDS.length >= 45); assert.equal(new Set(Q.FIELDS.map((f) => f.id)).size, Q.FIELDS.length);
  const before = JSON.stringify(S), r = Q.screen(S, { filters: [{ f: 'lev', op: '>', v: 2 }, { f: 'evx', op: 'between', v: [4, 12] }], sort: '-lev', limit: 30 });
  assert.ok(r.ok && r.total > 5 && r.rows.length <= 30); r.rows.forEach((x, i) => { assert.ok(x.lev > 2 && x.evx >= 4 && x.evx <= 12); if (i) assert.ok(x.lev <= r.rows[i - 1].lev);
      near(x.lev, Q.metric(S, x.id, 'lev'), 1e-12); });
  assert.equal(Q.screen(S).total, pub.length); assert.equal(Q.screen(S, { universe: 'all' }).total, live.length);
  assert.ok(Q.screen(S, { universe: 'mine' }).rows.some((x) => x.id === A.id)); assert.ok(Q.screen(S, { universe: 'Energy' }).rows.every((x) => ['OILG', 'PIPE'].includes(x.ind)));
  assert.equal(Q.screen(S, { filters: [{ f: 'secn', op: '=', v: 'Energy' }], limit: 500 }).total, Q.screen(S, { universe: 'Energy' }).total);
  assert.equal(Q.screen(S, { universe: [A.id, B.id] }).total, 2);
  assert.ok(Q.PRESETS.length >= 14); let hits = 0; for (const p of Q.PRESETS) { const x = Q.runPreset(S, p.id); assert.ok(x.ok, `${p.id}: ${x.msg}`);
    assert.ok(p.blurb.length > 30 && !/!/.test(p.blurb)); assert.deepEqual(flaws(x), [], p.id); if (x.total) hits++; assert.ok(x.total < x.of * .4, `${p.id} is choosy: ${x.total}`);
    } assert.ok(hits >= Q.PRESETS.length - 3, `${hits} presets find something`);
  for (const f of Q.FIELDS) for (const c of [A, large[0], pub.at(-1)]) assert.equal(typeof Q.fmtField(f.id, Q.metric(S, c.id, f.id)), 'string');
  assert.equal(JSON.stringify(S) === before, true);
  const X = structuredClone(S); X.day++; X.cos[large[0].id].px *= 2; assert.notEqual(Q.metric(X, large[0].id, 'evx'), Q.metric(S, large[0].id, 'evx'),
      'nothing is remembered from yesterday');
});

// ---------- four situations ----------
// Day one with nothing; the working fixture above; a company in chapter 11 beside one with an exchange out for signatures; and a player with less than nothing.
let worlds = null; const four = () => { if (worlds) return worlds;
  const D1 = newGame({ seed: 'day one', difficulty: 'intern', years: 10 }), C = structuredClone(S), c = C.cos[owing.filter((x) => !groupOf(S, 'P').includes(x.id) && x.status === 'public' && !x.deal).sort((a, b) => b.h - a.h)[0].id];
  for (const i of c.debt) if (C.debts[i].face > 20 && C.debts[i].kind !== 'RCF') { act(C, { type: 'debt.trade', debt: i, face: 5 }); break; } CH.fileCh11(C, c, {}); assert.equal(c.status, 'ch11');
  let out = null; for (const x of owing.filter((x) => x.id !== c.id && !groupOf(S, 'P').includes(x.id))) { const b = LMT.bestLmt(C, x.id)?.[0]; if (!b) continue; const r = LMT.launchLmt(C, { ...(b.spec || b), days: 15 }); if (r?.ok && LMT.lmtActive(C, x.id)) { out = x.id; break; } } assert.ok(out, 'an exchange is out');
  const R0 = newGame({ seed: 'ruin', difficulty: 'partner', years: 10 }); for (let i = 0; i < 40; i++) step(R0); cash(R0, 'P', -(account(R0, 'P').nw + 7), 'other');
  return worlds = { D1, C, R0, c: c.id, out };
};
test('every report in four situations: true, addressed to you, and with something to do about it', () => {
  const W = four(); assert.ok(account(W.R0, 'P').nw < 0);
  for (const [k, X] of [['day one', W.D1], ['raider', S], ['court', W.C], ['ruined', W.R0]]) { const was = JSON.stringify(X), me = X.ents.P.name;
    for (const r of R.REPORTS) for (const p of k === 'court' && r.params.some((d) => d.key === 'co') ? [{}, { co: W.c }, { co: W.out }] : [{}]) {
      const x = R.runReport(X, r.id, p), at = `${k}/${r.id}/${p.co || ''}`, copy = JSON.stringify([x.title, x.summary, x.kpis, x.sections.map((s) => [s.title, s.note, s.text, s.empty])]);
      assert.ok(!/undefined|NaN|\[object|Infinity|null (is|are|of)/.test(copy), at); assert.ok(!copy.includes(me), `${at} calls you by name`); assert.ok(!/[−+]\$?0(\.0+)?(%| bp|×|")/.test(copy), `${at}: minus nought ${copy.match(/.{30}[−+]\$?0(\.0+)?(%| bp|×|").{5}/)?.[0]}`);
      for (const s of x.sections) if (s.kind === 'table') { for (const row of s.rows) for (const c of s.cols) assert.notEqual(row[c.key], me, `${at}/${s.title}`); assert.ok(s.rows.length || typeof s.empty === 'string', `${at}/${s.title} is empty and does not say why`); }
      if (/[Dd]efault odds|odds of default|chance of default/.test(copy)) assert.match(copy, /[Mm]arket-implied|priced for|implies/, `${at}: whose odds`); if (x.ok && !['risk', 'distressed'].includes(r.id)) assert.equal(x.sections.at(-1).title, 'What to do about it', at); }
    assert.ok(JSON.stringify(X) === was, `${k}: a report changed the state`); }
  assert.match(R.runReport(W.R0, 'risk').msg, /debt/); assert.match(R.runReport(W.D1, 'morning').summary, /Nothing has traded/); assert.match(R.runReport(W.D1, 'calendar').summary, /Nobody has reported/);
  assert.equal(R.runReport(W.C, 'projection', { co: W.c }).ok, false); for (const id of ['research', 'credit', 'capital', 'documents']) assert.match(JSON.stringify(R.runReport(W.C, id, { co: W.out })), /out for signatures|offering its lenders/, id);
});
test('net worth and tax are the account’s own, interest earned and unpaid included', () => {
  const A1 = account(S, 'P'); assert.ok(A1.accr > 0, 'the fixture holds bonds that accrue'); const w = sect('portfolio', 'Where the money'); near(w.items.at(-1).v, A1.nw, 1e-9); near(w.items.find((i) => /not yet paid/.test(i.label)).v, A1.accr, 1e-9);
  const p = R.runReport(S, 'performance'); near(p.sections[0].series[0].y.at(-1) / 100 * S.hist.nw[S.hist.d.length - p.sections[0].x.length + (p.sections[0].x.at(-1) === S.hist.d.at(-1) ? 0 : 1)], A1.nw, 1e-6 * A1.nw, 'the last point is today');
  const say = (id) => R.runReport(S, id).summary; assert.ok(say('portfolio').includes(money(A1.nw)) && say('performance').includes(money(A1.nw))); assert.ok(R.runReport(S, 'tax').kpis[0].value === money(A1.tax));
});
test('chapter 11: recoveries are the case page’s own, and nobody is told the odds of what has happened', () => {
  const W = four(), k = CH.caseOf(W.C, W.c), V = CH.viewEV(W.C, k, 'market'), T = M.capTable(W.C, W.c); assert.ok(T.court && T.rows.length);
  for (const r of T.rows) if (r.face > 0) near(T.now.rec[r.id], Math.min(1, CH.recovery(W.C, k, r.id, V)), 1e-9, r.name); const cr = R.runReport(W.C, 'credit', { co: W.c }); assert.ok(cr.kpis.some((x) => x.value === 'In default') && !cr.sections.some((s) => s.title === 'Covenant'));
  for (const r of R.runReport(W.C, 'wall').sections.filter((s) => s.kind === 'table').flatMap((s) => s.rows)) assert.notEqual(r.id, W.c, 'the stay is in force'); assert.equal(R.runReport(W.C, 'relval', { co: W.c }).ok, false);
});
test('documents: baskets and votes are the ones the exchange desk uses', () => {
  for (const c of owing.filter((x) => debtsOf(S, x).length > 2).slice(0, 12)) { const x = R.runReport(S, 'documents', { co: c.id }), K = LMT.classesOf(S, c), lead = K.find((q) => !q.silo) || K[0], E = LMT.docRead(S, c).find((q) => q.id === lead.id).ebitda;
    const cols = x.sections.find((s) => s.title === 'Clause by clause').cols; assert.equal(cols.length - 1, Math.min(6, K.length), 'one column a document'); assert.equal(x.kpis.find((q) => q.label === 'Can leave the group').value, lead.docs.stripped ? 'Anything' : money(lead.docs.unsub * E), c.id);
    const v = x.sections.find((s) => s.title.startsWith('Who votes')).rows; for (const r of v.slice(0, 3)) { const id = Object.keys(lead.w).find((i) => (i === 'P' ? 'You' : nameOf(S, i)) === r.name); near(r.pct, lead.w[id] / lead.tot, 1e-9, r.name); } }
});
test('screens count everybody, not only the names printed', () => {
  const n = M.breakupCandidates(S, 999).filter((r) => r.upside > .15).length; assert.equal(R.runReport(S, 'breakups', { n: 5 }).kpis[0].value, String(n)); assert.equal(R.runReport(S, 'breakups', { n: 5 }).sections.find((s) => s.title === 'Ranked').rows.length, Math.min(5, M.breakupCandidates(S, 999).length));
  assert.equal(R.runReport(S, 'distressed', { n: 5 }).kpis[0].value, String(M.distressedCandidates(S, 999).length)); for (const r of M.distressedCandidates(S, 9)) near(r.ltv, R.runReport(S, 'capital', { co: r.id }).ok ? M.capTable(S, r.id).debt / (M.capTable(S, r.id).ev + M.capTable(S, r.id).cash + M.capTable(S, r.id).inv) : r.ltv, 1e-9);
});
test('house screens work on the day a career opens', () => {
  const X = startGame({ seed: 'opening', scenario: 'modern', difficulty: 'partner', years: 10 }); assert.equal(X.day, 260); for (const id of ['momentum', 'cheap', 'bait', 'conglom', 'buyout', 'income']) assert.ok(Q.runPreset(X, id).total > 0, id);
  for (const id of ['angels', 'busted']) assert.ok(/fills|time/.test(Q.preset(id).blurb), `${id} says when it applies`); assert.match(Q.field('pd').label, /implied/); assert.ok(Q.metric(X, X.order[0], 'r1y') != null);
});
test('a merger is worth to the buyer what its steps add up to', () => {
  for (const [a, b, o] of [[large[1], large[40], { cashPct: .2, debtPct: .3 }], [large[2], large[30], { cashPct: 1, debtPct: 0 }]]) { const x = R.runReport(S, 'merger', { acq: a.id, tgt: b.id, cash: o.cashPct, debt: o.debtPct }), w = x.sections.find((s) => s.kind === 'waterfall'), v = M.merger(S, a.id, b.id, { ...o, premium: .3 }).value;
    near(w.items.slice(0, -1).reduce((s, i) => s + i.v, 0), w.items.at(-1).v, 1e-6 * (1 + Math.abs(v.toAcquirer))); near(w.items.at(-1).v, v.toAcquirer, 1e-6 * (1 + Math.abs(v.toAcquirer))); }
});

test('a merger, a petition and a fund manager all go by the same estimate', async () => {
  const V = await import('../js/engine/valuation.js'), C = await import('../js/engine/corp.js'), K = await import('../js/engine/company.js'), X = structuredClone(S), L = X.order.map((i) => X.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && !Object.keys(c.port.eq).length && trueEbitda(c) > 5), hq = (c) => coRev(c) * V.hqCost(c); let n = 0;
  for (const c of L) { const seen = V.asSeen(X, c), k0 = V.capital(X, c), k1 = V.capital({ ...X, cos: { ...X.cos, [c.id]: seen } }, seen); near(k1.EV / k0.EV, 1, 1e-9, c.name); near(k1.V / k0.V, 1, 1e-9, c.name); near(seen.segs.reduce((t, s) => t + s.rev * s.mgn, 0) - hq(c), estEbitda(c), 1e-6 * Math.abs(estEbitda(c)) + 1e-9, 'the divisions add up to the estimate'); }
  for (let i = 0; i + 1 < 24; i += 2) { const A = L[i], B = L[i + 1]; disguise(X, A, .2); disguise(X, B, -.25); const want = estEbitda(A) + estEbitda(B) + hq(A) + hq(B), t = trueEbitda(A) + trueEbitda(B) + hq(A) + hq(B); C.absorb(X, A, B, B.px * B.shares); near(estEbitda(A) + hq(A), want, 1e-6 * want, 'closing day tells the market nothing it did not know'); if (Math.abs(t / want - 1) > .02) n++; }
  assert.ok(n > 4); const c = L.find((x) => K.fcfRun(X, x) < 0) || L[30], a = structuredClone(c), b = structuredClone(c); disguise(X, a, .3); disguise(X, b, -.3); for (const x of [a, b]) K.refreshLiquidity(X, x); near(a.liq, b.liq, 1e-9, 'nor does the liquidity the price is worked out from');
});
