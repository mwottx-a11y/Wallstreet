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
import { doings, LAST, quoteEq } from '../js/engine/market.js';
import { killCompany } from '../js/engine/corp.js';

const near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} vs ${b} (tol ${tol})`);
const reprice = (W) => EV.reprice(W.S, [W.B, W.A].filter((c) => c.status === 'public').map((c) => c.id));
const tick = (W, n = 1) => { for (let i = 0; i < n; i++) { W.S.day++; W.S.idxR = 0; for (const c of [W.B, W.A]) if (c.status === 'public') { c.flow *= LAST; } reprice(W); deals.daily(W.S); D.default.daily(W.S); } };
const plain = (S, lo, hi, not = []) => S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.def.pill && !not.includes(c.ind) && c.px > 8 && c.px * c.shares > lo && c.px * c.shares < hi && c.h < .02 && L.publicFloat(c) > c.shares * .85 && !D.listed(S, { t: 'eq', id: c.id }) && L.totalDebt(S, c) > .1 * c.px * c.shares);
const take = (S, c, f) => { L.moveShares(S, 'P', c, c.shares * f, c.px); L.refreshControl(S, c); };
// Nobody else trades here, so nobody else need be there: the other companies and their paper are left out, and each of a thousand lives starts six times as fast.
const alone = (S, keep) => {
  const out = S.order.filter((i) => !keep.includes(i)); for (const i of out) { for (const d of S.cos[i].debt) { delete S.debts[d]; for (const e of [...Object.values(S.ents), ...keep.map((k) => S.cos[k])]) if (e.port) delete e.port.debt[d]; } for (const e of [...Object.values(S.ents), ...keep.map((k) => S.cos[k])]) if (e.port) delete e.port.eq[i]; }
  for (const i of out) delete S.cos[i]; S.order = [...keep].sort(); S.deals = S.deals.filter((d) => keep.includes(d.tgt)); S.suits = []; S.cases = []; S.inbox = []; S.news = []; for (const c of keep.map((k) => S.cos[k])) for (const h of Object.keys(c.holders)) if (!S.ents[h] && !S.cos[h]) L.moveShares(S, h, c, -c.holders[h], c.px);
};
const world = (seed, stake, via) => { // B is the company, A one that could buy it. Filings about the stakes are out of the way
  const S = newGame({ seed, difficulty: 'heir', years: 0 }); for (let i = 0; i < 4; i++) step(S); S.ents.P.cash = 2e4; S.orders = []; const B = plain(S, 700, 2500), A = plain(S, 4000, 14000, [B.ind]); B.div = A.div = 0; if (stake) take(S, B, stake); if (via) { take(S, A, .52); A.cash += 6000; }
  alone(S, [A.id, B.id]); assert.deepEqual(audit(S), []); const W = { S, A, B }; tick(W, 12); (S.flags.ma.hsr ||= {})[B.id] = { d: S.day, clear: S.day, s: 0, last: 0, told: true }; reprice(W); return { json: JSON.stringify(S), A: A.id, B: B.id, p0: B.px, mc: B.px * B.shares };
};
const load = (w) => { const S = JSON.parse(w.json); return { S, A: S.cos[w.A], B: S.cos[w.B], w }; };
const opt = (cp, side, z = 1, i = 1) => (S, as, c) => { const exp = D.expiries(S)[i], k = D.strikes(S, c.id, exp).reduce((a, b) => (Math.abs(b - c.px * z) < Math.abs(a - c.px * z) ? b : a)); return act(S, { type: 'opt.trade', as, und: c.id, cp, k, exp, q: side * Math.max(1, Math.floor(L.publicFloat(c) * 300)) }); };
const trs = (side) => (S, as, c) => act(S, { type: 'swp.open', as, kind: 'trs', side, co: c.id, q: L.publicFloat(c) * .03, T: .25 }), cds = (side) => (S, as, c) => act(S, { type: 'swp.open', as, kind: 'cds', side, co: c.id, n: L.totalDebt(S, c) * .3, T: 5 });
const KINDS = { 'long swap': trs('long'), 'short swap': trs('short'), 'long call': opt('C', 1), 'short call': opt('C', -1), 'long put': opt('P', 1), 'short put': opt('P', -1, 1.2, 4), 'protection bought': cds('buy'), 'protection sold': cds('sell') };
const book = (S, as) => { const p = L.ent(S, as).port; return p.opt.length + p.swp.length; };
const unwind = (S, as) => { const p = L.ent(S, as).port; for (const o of [...p.opt]) act(S, { type: 'opt.close', as, id: o.id }); for (const w of [...p.swp]) act(S, { type: 'swp.close', as, id: w.id }); };
// The holder's cash by day, with a contract or without. trip: unwound as soon as he is let; otherwise it runs off, default swaps for a quarter.
function life(w, { kind, as = 'P', on = 'B', before, doit, after = 0, trip }) {
  const W = load(w), { S } = W, day = {}, note = () => { day[S.day] = L.ent(S, as).cash + (as === 'P' ? W.put || 0 : 0); }, go = () => { tick(W); note(); }; before?.(W); let r = null; if (kind) { r = KINDS[kind](S, as, W[on]); if (!r.ok) return null; } note(); go();
  if (doit) { r = doit(W); assert.ok(r.ok, r.msg); note(); } for (let i = 0; i < after; i++) go(); if (kind && trip) { unwind(S, as); note(); } for (let i = 0; i < (kind ? 75 : 170) && (!kind || book(S, as)); i++) go(); if (kind && book(S, as)) { unwind(S, as); note(); } assert.equal(kind ? book(S, as) : 0, 0, kind); assert.deepEqual(audit(S), []); return { day, last: S.day };
}
const bid = (type, o = {}, k = 1.3) => (W) => act(W.S, { type, co: W.w.B, px: +(W.w.p0 * k).toPrecision(5), ...o, ...(o.as ? { as: W.w.A } : {}) }), open = (W) => W.S.deals.find((d) => d.tgt === W.w.B && d.root === 'P'), mg = (type, f) => (W) => act(W.S, { type, co: W.w.B, ...f(W.w.mc, W.B) });
const rights = (disc) => (W) => { const c = W.S.ents.P.cash, r = mg('mg.issue', (mc) => ({ how: 'rights', amt: mc * .15, disc, backstop: true }))(W); W.put = c - W.S.ents.P.cash; return r; }; // put: what he pays for the shares and for other holders' rights, which is no part of a contract's result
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
  'a rights issue': [.52, rights(.4), { fair: rights(.05) }],
  'a convertible': [.52, mg('mg.borrow', (mc) => ({ kind: 'CONV', amt: mc * .06 })), { fair: true }],
  'a buyback': [.52, mg('mg.buyback', (mc, B) => ({ amt: Math.min(mc * .03, B.cash * .25) })), { fair: true }],
  'a special dividend': [.52, mg('mg.dividend', (mc, B) => ({ amt: B.cash * .4 })), { fair: true }],
  'a payout policy': [.52, mg('mg.policy', () => ({ payout: .9 })), { fair: true }],
  'a split': [.52, mg('mg.split', () => ({ n: 2 })), { fair: true }],
};
const quiet = (doit) => (W) => { const f = [W.A, W.B].map((c) => [c.flow, c.mem]), r = doit(W); [W.A, W.B].forEach((c, i) => { c.flow = f[i][0]; c.mem = f[i][1]; delete c.own; }); reprice(W); return r; }; // the act, without the push that will wear off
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

test('nor for the night the results come out: bought at the ask and sold at the bid, no side of anything makes money on average', () => {
  const S = newGame({ seed: 'eve', difficulty: 'heir', years: 0 }), sum = {}, add = (k, x) => { const a = (sum[k] ||= [0, 0]); a[0] += x; a[1]++; }; for (let i = 0; i < 66; i++) step(S);
  for (let i = 0; i < 65; i++) {
    const held = S.order.map((id) => S.cos[id]).filter((c) => c.status === 'public' && !c.deal && (S.day + 1) % 65 === c.rd && !D.listed(S, { t: 'eq', id: c.id })).map((c) => { const exp = D.expiries(S).find((e) => e >= S.day + 15), C = D.chain(S, c.id, exp), x = C.rows.reduce((a, b) => (Math.abs(b.k - C.fwd) < Math.abs(a.k - C.fwd) ? b : a)); return { c, exp, k: x.k, x, px: c.px, sh: c.shares, up: quoteEq(S, c, c.adv * .02).avg, dn: quoteEq(S, c, -c.adv * .02).avg }; });
    step(S); for (const { c, exp, k, x, px, sh, up, dn } of held) if (c.status === 'public' && !c.deal && Math.abs(c.shares / sh - 1) < .2) { const y = D.chain(S, c.id, exp).rows.find((r) => Math.abs(r.k - k) < 1e-6 * k); add('long swap', (quoteEq(S, c, -c.adv * .02).avg + c.div / 4 - up) / px); add('short swap', (dn - quoteEq(S, c, c.adv * .02).avg - c.div / 4) / px); if (y) for (const s of ['C', 'P']) { add(`long ${s}`, (y[s].bid - x[s].ask) / px); add(`short ${s}`, (x[s].bid - y[s].ask) / px); } }
  }
  for (const k in sum) assert.ok(sum[k][1] > 100 && sum[k][0] / sum[k][1] < .008, `${k}: ${(100 * sum[k][0] / sum[k][1]).toFixed(2)}% of the share price a night, over ${sum[k][1]}`);
});

test('when his offer closes the bidder’s own contracts settle at the price before it, and everybody else’s at the offer', () => { // the premium that should go to the public came back to him from the desk
  for (const [type, o] of [['deal.lbo', { debt: 0 }], ['deal.tender', { pct: 1 }], ['deal.merge', { as: 1 }], ['deal.merge', { as: 1, mix: .4 }]]) {
    const w = world('own2', .52, true), W = load(w), { S, A, B } = W, R = Object.values(S.ents).find((e) => e.kind === 'raider'), n = L.publicFloat(B) * .01, exp = D.expiries(S)[5], [lo, hi] = [.85, 1.2].map((z) => D.strikes(S, B.id, exp).reduce((a, b) => (Math.abs(b - B.px * z) < Math.abs(a - B.px * z) ? b : a)));
    assert.equal(D.bidSays(S, 'P', B.id), null); for (const as of ['P', A.id, R.id]) { R.cash += 5; const e = L.ent(S, as); e.port.swp.push({ id: `s${as}`, kind: 'trs', dir: 1, co: B.id, q: n, px0: B.px, n: n * B.px, T: 2, d0: S.day, exp: S.day + 520, spr: 0, acc: 0, mv: 0 }); for (const [cp, k, q] of [['C', lo, 1000], ['P', hi, -1000], ['C', hi, -1000]]) e.port.opt.push({ id: `${cp}${k}${q}${as}`, und: { t: 'eq', id: B.id }, cp, k, exp, q, avg: 0, mult: 100, day: S.day }); e.port.swp.push({ id: `c${as}`, kind: 'cds', dir: 1, co: B.id, n: 10, T: 5, d0: S.day, exp: S.day + 1300, rate: D.cdsSpread(S, B.id, 5), acc: 0, mv: 0 }); }
    tick(W); const p0 = B.px, px = +(p0 * 1.3).toPrecision(5), r = act(S, { type, co: B.id, px, ...o, ...(o.as ? { as: A.id } : {}) }); assert.ok(r.ok, r.msg); const was0 = open(W).p0, said = D.bidSays(S, 'P', B.id); if (open(W).announced) { assert.match(said, /settles at no more than/); assert.ok(D.bidSays(S, A.id, B.id) && !D.bidSays(S, R.id, B.id)); }
    let i = 0, was; while (B.status === 'public' && i++ < 130) { was = S.log.length; tick(W); } assert.notEqual(B.status, 'public', type); const t = S.log.slice(was).map((x) => x.t).filter((x) => /settled at|ended at/.test(x)), at = (re) => t.filter((x) => re.test(x)).map((x) => +x.match(/settled at \$([\d.]+)/)[1]);
    const swaps = at(/^Total return/), calls = at(/call: 1,000 contracts/), puts = at(/put: 1,000 contracts/); assert.ok(swaps.length === 2 && puts.length === 2, t.join(' | ')); for (const x of [...swaps, ...puts]) near(x, was0, .012 * was0, `${type}: a swap he owns and a put he wrote`); assert.ok(calls.filter((x) => x < was0 * 1.012).length === 2, 'a call he owns as well'); if (!o.mix) assert.ok(calls.filter((x) => x > p0 * 1.25).length === 2, 'and a call he wrote costs him the offer'); assert.equal(t.filter((x) => /^Protection on .* ended at its last mark/.test(x)).length, 2);
    const e = R.port, sw = e.swp.find((x) => x.kind === 'trs'); if (o.mix) assert.equal(sw.co, A.id, 'a stranger’s contracts go over into the bidder’s shares'); else assert.equal(sw, undefined); assert.deepEqual(audit(S), []);
  }
});

test('whichever day a contract runs out between the offer and the last step, it is not paid for the offer', () => {
  for (const [type, o] of [['deal.lbo', { debt: 0 }], ['deal.tender', { pct: 1 }], ['deal.merge', { as: 1 }], ['deal.tender', { pct: .6, as: 1 }]]) {
    const stake = o.pct === .6 ? .2 : .52, w = world('own2', stake, true), W = load(w), { S, A, B } = W, q = B.shares * .0005, exp = D.expiries(S)[6], k = D.strikes(S, B.id, exp).reduce((a, b) => (Math.abs(b - B.px * .9) < Math.abs(a - B.px * .9) ? b : a)), r = act(S, { type, co: B.id, px: +(w.p0 * 1.35).toPrecision(5), ...o, ...(o.as ? { as: A.id } : {}) }); assert.ok(r.ok, r.msg); const d = open(W), p0 = d.p0;
    for (let i = 1; i < 60; i++) { S.ents.P.port.swp.push({ id: `x${i}`, kind: 'trs', dir: 1, co: B.id, q, px0: p0, n: q * p0, T: .25, d0: S.day - 1, exp: S.day + i, spr: -S.mac.short, acc: 0, mv: 0 }); S.ents.P.port.opt.push({ id: `y${i}`, und: { t: 'eq', id: B.id }, cp: 'C', k, exp: S.day + i, q: 5, avg: 0, mult: 100, day: S.day }); }
    let n = 0, over = 0; for (let i = 0; i < 60 && B.status === 'public' && S.deals.includes(d); i++) { const c0 = S.ents.P.cash, m = S.ents.P.port.swp.length; tick(W); const due = m - S.ents.P.port.swp.length; if (S.deals.includes(d) || B.status !== 'public') { n += due; if (d.stage === 'close' || B.status !== 'public') over += due; if (S.deals.includes(d)) assert.ok(S.ents.P.cash - c0 < due * (q * p0 * .02 + 5e-4 * (p0 - k) * 1.05 + 1e-9), `${type}, day ${i}: ${S.ents.P.cash - c0}`); } }
    assert.ok(n >= 15, `${type}: ${n} ran out on the way`); const log = S.log.filter((x) => /^Total return swap|matured, receiving/.test(x.t) && /settled at|settled against/.test(x.t)); for (const x of log) { const s = +x.t.match(/settled (?:at|against) \$([\d.]+)/)[1]; assert.ok(s <= p0 * 1.012, x.t); } assert.deepEqual(audit(S), []);
  }
});

test('a stranger who holds the same swap is paid the offer', () => {
  const w = world('own2', .52), cashOf = (who) => { const W = load(w), { S, B } = W, id = who === 'P' ? 'P' : Object.values(S.ents).find((e) => e.kind === 'raider').id, e = L.ent(S, id), q = L.publicFloat(B) * .01; e.port.swp.push({ id: 'sx', kind: 'trs', dir: 1, co: B.id, q, px0: B.px, n: q * B.px, T: 2, d0: S.day, exp: S.day + 520, spr: -S.mac.short, acc: 0, mv: 0 }); const r = act(S, { type: 'deal.lbo', co: B.id, px: +(w.p0 * 1.3).toPrecision(5), debt: 0 }); assert.ok(r.ok); let c = 0; while (B.status === 'public') { const c0 = e.cash; tick(W); if (B.status !== 'public' && id !== 'P') c = (e.cash - c0) / (q * w.p0); } return id === 'P' ? null : c; };
  near(cashOf('R'), .3, .02, 'the raider’s swap');
});

test('a controller who winds his company up is in the bidder’s place', () => {
  const W = load(world('own2', .52)), { S, B } = W, R = Object.values(S.ents).find((e) => e.kind === 'raider'), px = B.px, q = B.shares * .01, was = {}; for (const e of [S.ents.P, R]) { e.port.swp.push({ id: `w${e.id}`, kind: 'trs', dir: 1, co: B.id, q, px0: px, n: q * px, T: 2, d0: S.day, exp: S.day + 520, spr: 0, acc: 0, mv: 0 }); was[e.id] = e.cash; }
  L.cashOutEquity(S, B, px * 1.4); const c0 = S.ents.P.cash, r0 = R.cash; killCompany(S, B, { kind: 'liquidation', px: px * 1.4 }); near(S.ents.P.cash - c0, 0, .01 * q * px, 'nothing for what he has just decided'); near(R.cash - r0, .4 * q * px, 1e-6 * q * px, 'the stranger is paid what the shares were');
});

test('what a controller has his company do does not pay his contracts, and the desk says why', () => {
  const w = world('own3', .52), W = load(w), { S, B } = W; assert.ok(act(S, { type: 'swp.open', kind: 'trs', side: 'short', co: B.id, q: L.publicFloat(B) * .02, T: .25 }).ok); const s = S.ents.P.port.swp[0], c0 = D.previewClose(S, 'P', s.id).pays; assert.ok(act(S, { type: 'mg.issue', co: B.id, amt: w.mc * .15 }).ok); const C = D.previewClose(S, 'P', s.id); assert.ok(C.acts < -.02, `${C.acts}`); assert.ok(doings(S, B) < -.02);
  const fair = s.q * (s.px0 - B.px * Math.exp(-C.acts)); near(C.mv - s.q * B.px * (Math.exp(-C.acts) - 1), fair + s.acc, .02 * s.q * s.px0, 'without the push'); assert.ok(C.pays - c0 < s.q * (s.px0 - B.px)); // the part that is dilution it does pay
  const T = load(w), b = T.B; assert.ok(act(T.S, { type: 'swp.open', kind: 'trs', side: 'short', co: b.id, q: L.publicFloat(b) * .02, T: .25 }).ok); const p0 = b.px, sw = T.S.ents.P.port.swp[0], v0 = sw.q * p0, m0 = D.swpMV(T.S, sw), r = act(T.S, { type: 'mg.issue', co: b.id, how: 'rights', amt: w.mc * .1, disc: .5, backstop: false, take: 0 }); assert.ok(r.ok, r.msg); assert.ok(b.px < p0 * .98, `each share gave up ${p0 - b.px}`); near(sw.q * b.px, v0, .005 * v0, 'the swap is on as many more shares as the old ones are worth less'); near(D.swpMV(T.S, sw), m0, .005 * v0, 'so whoever is short by swap does not collect the value of the rights'); T.S.day++; D.default.daily(T.S); near(D.swpMV(T.S, sw), m0, .03 * v0); assert.ok(!sw.divs); assert.deepEqual(audit(T.S), []);
  const Z = load(w), z = Z.B; assert.ok(act(Z.S, { type: 'swp.open', kind: 'cds', side: 'buy', co: z.id, n: L.totalDebt(Z.S, z) * .3, T: 5 }).ok); const q = Z.S.ents.P.port.swp[0], c0_ = D.swpMV(Z.S, q); assert.ok(act(Z.S, { type: 'mg.recap', co: z.id, kind: 'NOTE', amt: w.mc * .3, consent: true }).ok); const P = D.previewClose(Z.S, 'P', q.id); assert.ok(P.mv > c0_ + .02 && P.acts > .02, `${P.mv} ${c0_} ${P.acts}`); assert.ok(P.pays <= 0, 'protection on his own company does not pay him for borrowing');
});
