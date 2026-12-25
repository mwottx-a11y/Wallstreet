// The standing check on contracts: nobody is paid by the desk for what he has done himself. Every kind of contract on a company, on either side, is opened the day before each thing its
// holder may do (bid, raise, withdraw, close, sell shares, buy some back, borrow, pay out, wind up, report), then unwound at once or left to run, in a world where nothing else happens. What it
// fetches is set against the same contract in the same world without the act, or, for what a controller does to his own company, against the same act without its passing push on the price.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import * as D from '../js/engine/derivs.js';
import * as L from '../js/engine/ledger.js';
import * as EV from '../js/engine/events.js';
import deals from '../js/engine/deals.js';
import { ownPush, LAST, account } from '../js/engine/market.js';
import { closeQuarter } from '../js/engine/company.js';

const near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b} (tol ${tol})`);
const reprice = (W) => EV.reprice(W.S, [W.B, W.A].filter((c) => c.status === 'public').map((c) => c.id));
const tick = (W, n = 1) => { for (let i = 0; i < n; i++) { W.S.day++; W.S.idxR = 0; for (const c of [W.B, W.A]) if (c.status === 'public') { c.flow *= LAST; } reprice(W); deals.daily(W.S); D.default.daily(W.S); } };
const plain = (S, lo, hi, not = []) => S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.def.pill && !not.includes(c.ind) && c.px > 8 && c.px * c.shares > lo && c.px * c.shares < hi && c.h < .02 && L.publicFloat(c) > c.shares * .85 && !D.listed(S, { t: 'eq', id: c.id }) && L.totalDebt(S, c) > .1 * c.px * c.shares);
const take = (S, c, f) => { L.moveShares(S, 'P', c, c.shares * f, c.px); L.refreshControl(S, c); };
const world = (seed, stake, via) => { // B is the company, A one that could buy it. Filings about the stakes are out of the way
  const S = newGame({ seed, difficulty: 'heir', years: 0 }); for (let i = 0; i < 4; i++) step(S); S.ents.P.cash = 2e4; S.orders = []; const B = plain(S, 700, 2500), A = plain(S, 4000, 14000, [B.ind]); B.div = A.div = 0; if (stake) take(S, B, stake); if (via) { take(S, A, .52); A.cash += 6000; }
  const W = { S, A, B }; tick(W, 12); (S.flags.ma.hsr ||= {})[B.id] = { d: S.day, clear: S.day, s: 0, last: 0, told: true }; reprice(W); return { json: JSON.stringify(S), A: A.id, B: B.id, p0: B.px, mc: B.px * B.shares };
};
const load = (w) => { const S = JSON.parse(w.json); return { S, A: S.cos[w.A], B: S.cos[w.B], w }; };
const opt = (cp, side, z = 1, i = 1) => (S, as, c) => { const exp = D.expiries(S)[i], k = D.strikes(S, c.id, exp).reduce((a, b) => (Math.abs(b - c.px * z) < Math.abs(a - c.px * z) ? b : a)); return act(S, { type: 'opt.trade', as, und: c.id, cp, k, exp, q: side * Math.max(1, Math.floor(L.publicFloat(c) * 300)) }); };
const trs = (side) => (S, as, c) => act(S, { type: 'swp.open', as, kind: 'trs', side, co: c.id, q: L.publicFloat(c) * .03, T: .25 }), cds = (side) => (S, as, c) => act(S, { type: 'swp.open', as, kind: 'cds', side, co: c.id, n: L.totalDebt(S, c) * .3, T: 5 });
const KINDS = { 'long swap': trs('long'), 'short swap': trs('short'), 'long call': opt('C', 1), 'short call': opt('C', -1), 'long put': opt('P', 1), 'short put': opt('P', -1, 1.2, 4), 'protection bought': cds('buy'), 'protection sold': cds('sell') };
const book = (S, as) => { const p = L.ent(S, as).port; return p.opt.length + p.swp.length; };
const unwind = (S, as) => { const p = L.ent(S, as).port; for (const o of [...p.opt]) act(S, { type: 'opt.close', as, id: o.id }); for (const w of [...p.swp]) act(S, { type: 'swp.close', as, id: w.id }); };
// The holder's cash by day, with a contract or without. trip: unwound as soon as he is let; otherwise it runs off, default swaps for a quarter.
function life(w, { kind, as = 'P', on = 'B', before, doit, after = 0, trip }) {
  const W = load(w), { S } = W, day = {}, note = () => { day[S.day] = L.ent(S, as).cash; }, go = () => { tick(W); note(); }; before?.(W); let r = null; if (kind) { r = KINDS[kind](S, as, W[on]); if (!r.ok) return null; } note(); go();
  if (doit) { r = doit(W); assert.ok(r.ok, r.msg); note(); } for (let i = 0; i < after; i++) go(); if (kind && trip) { unwind(S, as); note(); } for (let i = 0; i < (kind ? 75 : 170) && (!kind || book(S, as)); i++) go(); if (kind && book(S, as)) { unwind(S, as); note(); } assert.equal(kind ? book(S, as) : 0, 0, kind); assert.deepEqual(audit(S), []); return { day, last: S.day };
}
const bid = (type, o = {}, k = 1.3) => (W) => act(W.S, { type, co: W.w.B, px: +(W.w.p0 * k).toPrecision(5), ...o, ...(o.as ? { as: W.w.A } : {}) }), open = (W) => W.S.deals.find((d) => d.tgt === W.w.B && d.root === 'P'), mg = (type, f) => (W) => act(W.S, { type, co: W.w.B, ...f(W.w.mc, W.B) });
// [stake to begin with, what he does, {before: what he has done already, after: days until it is over, fair: what a company act should be judged by}]
const ACTS = {
  'a tender for everything': [.2, bid('deal.tender', { pct: 1, hostile: true }), {}],
  'a tender from the controller, closed': [.52, bid('deal.tender', { pct: 1 }), { after: 45 }],
  'a buyout, closed': [.52, bid('deal.lbo', { debt: 0 }), { after: 45 }],
  'a buyout with other people’s money, closed': [.52, bid('deal.lbo'), { after: 45 }],
  'a merger for cash into a company he controls, closed': [.52, bid('deal.merge', { as: 1 }), { after: 45, via: true }],
  'a merger for shares into a company he controls, closed': [.52, bid('deal.merge', { as: 1, mix: .3 }), { after: 45, via: true }],
  'a raise': [.52, (W) => act(W.S, { type: 'deal.raise', deal: open(W).id, px: +(W.w.p0 * 1.5).toPrecision(5) }), { before: bid('deal.lbo', { debt: 0 }, 1.15) }],
  'a withdrawal': [.52, (W) => act(W.S, { type: 'deal.drop', deal: open(W).id }), { before: bid('deal.lbo', { debt: 0 }) }],
  'a bid and its withdrawal': [.52, (W) => { const r = bid('deal.lbo', { debt: 0 })(W); if (!r.ok) return r; tick(W, 3); return act(W.S, { type: 'deal.drop', deal: open(W).id }); }, {}],
  'an issue of shares': [.52, mg('mg.issue', (mc) => ({ amt: mc * .15 })), { fair: true }],
  'ten small issues': [.6, (W) => { let r; for (let i = 0; i < 10; i++) r = act(W.S, { type: 'mg.issue', co: W.w.B, amt: W.w.mc * .004 }); return r; }, { fair: true }],
  'a rights issue': [.52, mg('mg.issue', (mc) => ({ how: 'rights', amt: mc * .15, disc: .4, backstop: true })), { fair: mg('mg.issue', (mc) => ({ how: 'rights', amt: mc * .15, disc: .05, backstop: true })) }],
  'a convertible': [.52, mg('mg.borrow', (mc) => ({ kind: 'CONV', amt: mc * .06 })), { fair: true }],
  'a buyback': [.52, mg('mg.buyback', (mc, B) => ({ amt: Math.min(mc * .03, B.cash * .25) })), { fair: true }],
  'a special dividend': [.52, mg('mg.dividend', (mc, B) => ({ amt: B.cash * .4 })), { fair: true }],
  'a payout policy': [.52, mg('mg.policy', () => ({ payout: .9 })), { fair: true }],
  'a split': [.52, mg('mg.split', () => ({ n: 2 })), { fair: true }],
};
const quiet = (doit) => (W) => { const f = [W.A.flow, W.B.flow], r = doit(W); [W.A.flow, W.B.flow] = f; delete W.A.own; delete W.B.own; reprice(W); return r; }; // the act, without the push that will wear off
export function check(seed, names = Object.keys(ACTS)) { // [[act, kind, how it ended, what it was paid for the act, share of the value it covers]]
  const out = [], W = {}, calm = {};
  for (const a of names) {
    const [stake, doit, o] = ACTS[a], key = `${stake}${!!o.via}`, w = (W[key] ||= world(seed, stake, o.via)), f = o.fair && quiet(o.fair === true ? doit : o.fair), size = load(w), ntl = (k, c) => (/prot/.test(k) ? L.totalDebt(size.S, c) * .3 : c.px * L.publicFloat(c) * .03);
    for (const as of o.via ? ['P', w.A] : ['P']) for (const on of o.via && /shares into/.test(a) ? ['B', 'A'] : ['B']) {
      if (as === w[on]) continue; const pay = (c, d) => { const twin = life(w, { ...o, as, on, doit: d }); return (k, trip) => { const x = life(w, { ...o, as, on, doit: d, kind: k, trip }); return x && (x.day[x.last] - twin.day[x.last]) / ntl(k, load(w)[c]); }; }, his = pay(on, doit), ref = o.fair || on === 'A' ? pay(on, o.fair ? f : quiet(doit)) : pay(on, null);
      for (const k in KINDS) { const mark = `${key}${as}${on}${k}${!o.fair && o.before ? a : ''}`, best = o.fair || on === 'A' ? null : (calm[mark] ||= [ref(k, true), ref(k, false)]); for (const trip of [true, false]) { const x = his(k, trip); if (x == null) continue; const y = best || [ref(k, trip)]; out.push([a, `${k}${as === 'P' ? '' : ', held by the company'}${on === 'A' ? ', on the bidder' : ''}`, trip ? 'unwound' : 'run off', x, x - Math.max(...y.filter((z) => z != null))]); } }
    }
  }
  return out;
}

test('no contract is paid for what its holder does, whatever it is and however it ends', () => {
  const R = check('own1'), bad = R.filter(([, , , x, d]) => x > .004 && d > .006); assert.ok(R.length > 200, `${R.length} contracts`);
  for (const a in ACTS) assert.ok(R.filter((r) => r[0] === a).length >= 8, a); assert.deepEqual(bad.map(([a, k, how, x, d]) => `${a}: ${k}, ${how}, makes ${(x * 100).toFixed(1)}%, ${(d * 100).toFixed(1)}% of it by the act`), []);
});
