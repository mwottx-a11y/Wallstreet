// The law and the news: docket, heat, short-swing profits, company events, listings, information.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js';
import { cash, transferShares, pos, totalDebt, refreshControl, debtsOf, publicFloat } from '../js/engine/ledger.js';
import { trueEbitda, estEbitda } from '../js/engine/valuation.js';
import { netWorth } from '../js/engine/market.js';
import * as L from '../js/engine/legal.js';
import * as V from '../js/engine/events.js';
import * as DEALS from '../js/engine/deals.js';
import { news, templates } from '../js/engine/news.js';
import { HEADLINES, TOKENS, FACTS } from '../js/data/newsdesk.js';

const game = (seed = 'law', o = {}) => newGame({ seed, scenario: 'modern', years: 0, ...o });
const run = (S, n) => { for (let i = 0; i < n && !S.over; i++) step(S); return S; };
const clean = (S, was = []) => assert.deepEqual(audit(S).filter((x) => !was.includes(x)), []); // `was`: seeds can start with a crowded register
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m || ''} ${a} vs ${b}`);
const pure = (S, f, what) => { const was = JSON.stringify(S), r = f(); assert.equal(JSON.stringify(S), was, `${what} mutated the state`); return r; };
const pubs = (S, f = () => true) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && f(c));
const plain = (S, lo = 300, hi = 6000) => pubs(S, (c) => !c.ctrl && !c.deal && c.px * c.shares > lo && c.px * c.shares < hi && Object.keys(c.holders).length < 4 && trueEbitda(c) > 5);
const buy = (S, co, frac) => { assert.ok(publicFloat(co) + pos(S, 'P', co.id) >= co.shares * frac, `only ${publicFloat(co)} of ${co.id}'s ${co.shares} shares are there to be bought`); S.ents.P.cash = Math.max(S.ents.P.cash, co.px * co.shares * frac * 3); transferShares(S, 'PUB', 'P', co, co.shares * frac - pos(S, 'P', co.id), co.px); };

test('three worlds, several years: books balance, state stays plain, the news keeps pace', async () => {
  for (const [seed, scenario] of [['one', 'modern'], ['two', 'bust']]) {
    const S = game(seed, { scenario }), base = audit(S), seen = new Set(), cnt = {}, KEYS = ['recall', 'breakthrough', 'trial_win', 'trial_fail', 'strike', 'strike_end', 'hack', 'contract_win', 'plant_fire', 'lawsuit', 'ceo_out', 'ceo_in', 'takeover_rumor', 'guidance_up', 'guidance_down', 'fraud'], per = {};
    for (let d = 1; d <= 520 && !S.over; d++) { step(S); for (const n of S.news.slice(-90)) if (!seen.has(n.id)) { seen.add(n.id); cnt[n.key] = (cnt[n.key] || 0) + 1; if (KEYS.includes(n.key) && !['strike_end', 'ceo_in'].includes(n.key) && n.cos[0]) per[n.cos[0]] = (per[n.cos[0]] || 0) + 1; } if (d % 130 === 0) clean(S, base); }
    const yrs = S.day / 260, ev = KEYS.reduce((a, k) => a + (cnt[k] || 0), 0) / yrs; assert.ok(ev > 75 && ev < 190, `${ev} company events a year`);
    const n = pubs(S).length; assert.ok(n >= 235 && n <= 290, `${n} listed`); assert.ok(cnt.filler > 100 * yrs && cnt.filler < 160 * yrs);
    assert.ok(Math.max(...Object.values(per)) <= 14, 'nobody is spammed'); assert.equal(new Set(S.order).size, S.order.length); assert.equal(new Set(S.order.map((i) => S.cos[i].name)).size, S.order.length, 'names are unique');
    assert.deepEqual(JSON.parse(JSON.stringify(S)), S, 'plain JSON, no NaN or undefined');
  }
});

test('identical seeds give identical histories', () => { assert.equal(JSON.stringify(run(game('same'), 110)), JSON.stringify(run(game('same'), 110))); });

test('every company event applies cleanly and moves the price the right way at once', () => {
  const S0 = run(game('ev'), 30), base = audit(S0), sgn = { recall: -1, breakthrough: 1, trial_win: 1, trial_fail: -1, strike: -1, hack: -1, contract_win: 1, plant_fire: -1, takeover_rumor: 1, guidance_up: 1, guidance_down: -1, fraud: -1, lawsuit: -1 };
  for (const k in sgn) for (let t = 0; t < 4; t++) {
    const S = JSON.parse(JSON.stringify(S0)); S.rng += t * 99991; const c = plain(S, 200)[(t * 17 + 3) % 40], p0 = c.px, i0 = S.idx, r = V.companyEvent(S, c.id, k); if (!r) { assert.equal(k, 'takeover_rumor'); continue; }
    assert.equal(r.key, k); near(c.px / p0 - 1, r.move, 1e-9); assert.ok(Math.sign(r.move) === sgn[k] || Math.abs(r.move) < 1e-4, `${k} moved ${r.move}`); assert.ok(Math.sign(S.idx / i0 - 1) === Math.sign(r.move) || Math.abs(r.move) < 1e-4, 'index follows'); clean(S, base);
  }
  for (const k of ['ceo_out']) { const S = JSON.parse(JSON.stringify(S0)), c = plain(S)[0]; c.ceo.since = -900; const old = c.ceo.name; assert.ok(V.companyEvent(S, c, k)); assert.notEqual(c.ceo.name, old); assert.ok(c.ceo.interim); assert.ok(V.companyEvent(S, c, 'ceo_in')); assert.ok(!c.ceo.interim); }
  assert.equal(V.companyEvent(S0, 'NOPE'), null); assert.equal(V.companyEvent(S0, 'constructor'), null); assert.equal(V.companyEvent(S0, S0.order[0], 'toString'), null);
});

test('repricing is idempotent', () => { const S = run(game('rp'), 20), id = plain(S)[2].id; V.reprice(S, [id]); const a = JSON.stringify(S); V.reprice(S, [id]); assert.equal(JSON.stringify(S), a); });

test('results are in the price on the day they are published', () => {
  const S = run(game('day'), 40); let seen = 0; // a strike goes on costing money after the bell, and lost sales go on coming back, so companies with either are left out
  for (let d = 0; d < 65; d++) { step(S); for (const c of pubs(S, (x) => S.day % 65 === x.rd && !x.deal && !S.flags.evt?.strikes[x.id] && !S.flags.evt?.fx.some((f) => f.co === x.id))) { const p = c.px; V.reprice(S, [c.id]); near(c.px / p, 1, 1e-9, c.id); seen++; } } assert.ok(seen > 200);
});

test('a civil suit moves money from defendant to plaintiff and nowhere else', () => {
  const S = run(game('suit'), 10), base = audit(S), [a, b] = plain(S, 800), cash0 = a.cash + b.cash; b.cash += 200;
  const oth = b.otherL, s = L.fileSuit(S, { kind: 'claim', plf: a.id, dft: b.id, amt: 20, merit: .98, days: 5, quiet: true }); assert.ok(s.res > 0); near(b.otherL - oth, s.res, 1e-9, 'reserve booked');
  s.merit = 1; const mid = a.cash + b.cash; L.default.daily(Object.assign(S, { day: s.due })); assert.equal(s.status, 'win'); near(a.cash + b.cash, mid, 1e-9, 'cash conserved'); assert.ok(s.award > 0 && s.award <= 20); near(b.otherL, oth, 1e-9, 'reserve released'); assert.ok(cash0 > 0); clean(S, base);
});

test('a judgment the company cannot pay becomes a claim held by the winner', () => {
  const S = run(game('claim'), 10), base = audit(S), c = plain(S, 300, 900)[0]; for (const d of debtsOf(S, c)) if (d.kind === 'RCF') d.commit = d.face; const D0 = totalDebt(S, c), p0 = S.ents.P.cash, amt = c.cash + 40, t0 = S.ents.P.tax.ord;
  const s = L.fileSuit(S, { kind: 'claim', plf: 'P', dft: c.id, amt, merit: .5, days: 100, quiet: true }), c0 = c.cash, paid = L.payJudgment(S, s, amt);
  assert.ok(paid < amt); near(S.ents.P.cash - p0, paid, 1e-9); near(c0 - c.cash, paid, 1e-9); near(totalDebt(S, c) - D0, amt - paid, 1e-6); const J = debtsOf(S, c).find((d) => d.name === 'Judgment Claim'); near(J.holders.P, amt - paid, 1e-6); near(S.ents.P.tax.ord - t0, amt, 1e-6, 'damages are income'); clean(S, base);
});

test('settlement: bargaining range, offers, refusals', () => {
  const S = run(game('settle'), 5), c = plain(S)[1]; S.ents.P.cash = 500; const s = L.fileSuit(S, { kind: 'claim', plf: c.id, dft: 'P', amt: 50, merit: .5, days: 200 }); assert.ok(S.inbox.some((m) => m.kind === 'suit'));
  const lo = pure(S, () => L.previewSettle(S, { suit: s.id, amt: 1 }), 'previewSettle'), hi = L.previewSettle(S, { suit: s.id, amt: 40 }); assert.ok(lo.odds < .05 && hi.odds > .99 && hi.ev > 0); assert.ok(pure(S, () => L.docket(S), 'docket').length === 1);
  const no = act(S, { type: 'law.settle', suit: s.id, amt: 1 }); assert.ok(no.ok && !no.settled && s.status === 'open'); assert.equal(act(S, { type: 'law.settle', suit: s.id, amt: 1.2 }).ok, false, 'not twice in a week');
  const p0 = S.ents.P.cash, c0 = c.cash, yes = act(S, { type: 'law.settle', suit: s.id, amt: 40 }); assert.ok(yes.settled); near(p0 - S.ents.P.cash, 40, 1e-9); near(c.cash - c0, 40, 1e-9); assert.equal(s.status, 'settle');
  const t = L.fileSuit(S, { kind: 'claim', plf: 'P', dft: c.id, amt: 30, merit: .6, days: 400, quiet: true }); t.offer = { from: 'dft', amt: 7, d: S.day, exp: S.day + 15 }; const q0 = S.ents.P.cash; assert.ok(act(S, { type: 'law.settle', suit: t.id, amt: 7 }).settled); near(S.ents.P.cash - q0, 7, 1e-9);
  const u = L.fileSuit(S, { kind: 'claim', plf: 'P', dft: c.id, amt: 30, merit: .6, days: 400, quiet: true }); assert.equal(act(S, { type: 'law.fight', suit: u.id }).ok, false); u.offer = { from: 'dft', amt: 7, d: S.day, exp: S.day + 15 }; assert.ok(act(S, { type: 'law.fight', suit: u.id }).ok); assert.equal(u.offer, null); assert.ok(S.log.length);
  for (const bad of [{}, { suit: 'L999' }, { suit: u.id }, { suit: u.id, amt: NaN }, { suit: u.id, amt: -4 }]) assert.equal(act(S, { type: 'law.settle', ...bad }).ok, false);
});

test('a custom resolver owns the outcome, and settles on terms rather than cash', () => {
  const S = run(game('res'), 5), [a, b] = plain(S); const got = []; L.onSuit('testkind', (_, s, o) => got.push(o));
  const s = L.fileSuit(S, { kind: 'testkind', plf: 'P', dft: a.id, amt: 30, merit: .9, days: 6 }); assert.equal(s.res, 0); const q = L.previewSettle(S, { suit: s.id }); assert.ok(q.ok && q.terms && q.amt === 0); s.offer = { from: 'dft', amt: 0, terms: true, d: S.day, exp: S.day + 9 };
  const p = S.ents.P.cash; assert.ok(act(S, { type: 'law.settle', suit: s.id, amt: 0 }).settled); assert.equal(S.ents.P.cash, p); const t = L.fileSuit(S, { kind: 'testkind', plf: 'P', dft: b.id, amt: 30, merit: .9, days: 6 }); t.merit = 0; t.due = S.day; L.default.daily(S); assert.deepEqual(got, ['settle', 'lose']);
});

test('who counts as an insider, and what it costs', () => {
  const S = run(game('ins'), 12), base = audit(S), [a, b] = plain(S, 500); assert.equal(L.isInsider(S, 'P', a.id), false); buy(S, a, .12); assert.equal(L.isInsider(S, 'P', a.id), false, 'ten per cent tells him nothing'); assert.ok(L.previewInsider(S, 'P', a.id).ten);
  buy(S, a, .55); assert.equal(a.ctrl, 'P'); assert.equal(L.insiderWhy(S, 'P', a.id)[0].k, 'control'); S.ents.P.cash = 400;
  const t = act(S, { type: 'tip.buy', co: b.id }); assert.ok(t.ok, t.msg); assert.equal(L.insiderWhy(S, 'P', b.id)[0].k, 'tip'); const pv = pure(S, () => L.previewInsider(S, 'P', b.id), 'previewInsider'); assert.equal(pv.risk, 'high');
  const h0 = S.ents.P.heat, r = L.insiderCheck(S, 'P', b.id, 80, 'buy'); assert.ok(r.flagged); let guard = 0;
  while (S.flags.law.tr.some((x) => x.co === b.id) && guard++ < 80) { step(S); if (S.flags.law.tr.some((x) => x.co === b.id && x.ev === S.day + 1)) { b.sent += .5; } } // a very good quarter
  assert.ok(S.ents.P.susp.some((x) => x.co === b.id && x.profit > 0)); assert.ok(S.ents.P.heat > h0, 'heat rose'); assert.ok(S.ents.P.heatLog.length); clean(S, base);
  const u = S.ents.P.heat; L.insiderCheck(S, 'P', b.id, 80, 'buy'); const T = S.flags.law.tr.at(-1); T.sev = .9; T.sd = -1; T.ev = S.day; b.pd[b.pd.length - 3] = b.px / 2; const n = S.ents.P.susp.length; L.default.daily(S); assert.equal(S.ents.P.susp.length, n, 'losing money is not an offence'); assert.ok(S.ents.P.heat <= u);
  assert.equal(L.insiderCheck(S, 'P', 'constructor', 5, 1).flagged, false); assert.equal(L.insiderCheck(S, 'P', b.id, NaN, 1).flagged, false);
});

test('buying for yourself before your own company bids is noticed', () => {
  const S = run(game('front'), 12), [a, b] = plain(S, 500); buy(S, a, .6); S.ents.P.cash = 300; L.insiderCheck(S, 'P', b.id, 50, 1); assert.equal(S.flags.law.tr[0].sev, 0);
  S.day++; S.deals.push({ id: 'dX', kind: 'tender', by: a.id, root: 'P', tgt: b.id, d0: S.day, px: b.px * 1.4, stage: 'x', board: 'pending' }); L.default.daily(S); const t = S.flags.law.tr[0]; assert.ok(t.fr && t.sev > .9 && t.ev <= S.day + 2); b.px *= 1.35; S.day += 2; L.default.daily(S); assert.ok(S.ents.P.susp.some((x) => x.why[0] === 'deal'));
});

const inquiry = (S, o = {}, heat = 65) => { const e = S.ents.P, c = plain(S, 800)[3]; e.susp = [{ d: S.day, co: c.id, name: c.name, sd: 1, amt: 60, profit: 12, r: .2, sev: .95, why: ['tip'], pts: 20 }]; e.heat = heat; let g = 0; while (!S.suits.some((s) => s.kind === 'sec' && s.dft === 'P') && g++ < 200) { e.heat = heat; S.day += 5; for (const x of e.susp) x.d = S.day; L.default.weekly(S); } return Object.assign(S.suits.find((s) => s.kind === 'sec' && s.dft === 'P'), o); };
test('the Commission: inquiry, co-operation, notice, settlement', () => {
  const S = run(game('sec'), 10), base = audit(S); S.ents.P.cash = 400; const s = inquiry(S); assert.equal(s.stage, 'inquiry'); assert.equal(s.disg, 12); assert.ok(S.inbox.some((m) => m.kind === 'sec' && m.acts.some((a) => a.act.type === 'law.cooperate')));
  assert.equal(act(S, { type: 'law.settle', suit: s.id, amt: 5 }).ok, false); assert.equal(act(game('calm'), { type: 'law.cooperate' }).ok, false, 'nothing to confess'); const ask0 = L.suitView(S, s.id).ask, pc = pure(S, () => L.previewCooperate(S), 'previewCooperate'); const c0 = S.ents.P.cash; assert.ok(act(S, { type: 'law.cooperate' }).ok); near(c0 - S.ents.P.cash, pc.cost, 1e-9); assert.ok(L.suitView(S, s.id).ask < ask0); assert.equal(act(S, { type: 'law.cooperate' }).ok, false);
  s.merit = .98; let g = 0; while (s.stage === 'inquiry' && s.status === 'open' && g++ < 5) { S.day = s.due; S.rng += 77; L.default.daily(S); } assert.equal(s.stage, 'wells'); const m = S.inbox.at(-1); assert.equal(m.def.type, 'law.fight'); const p0 = S.ents.P.cash, r = act(S, m.acts[0].act); assert.ok(r.settled, r.msg); near(p0 - S.ents.P.cash, m.acts[0].act.amt, 1e-6); assert.ok(m.acts[0].act.amt >= 12, 'at least the profit');
  assert.equal(S.ents.P.sanc.length, 1); assert.ok(S.ents.P.heat < 60); assert.equal(L.isBarred(S), false); assert.ok(S.news.some((n) => n.key === 'sec_probe') && S.news.some((n) => n.key === 'sec_charge')); clean(S, base);
});
test('the Commission: third time in court ends boards, and possibly the game', () => {
  let ended = 0; for (let k = 0; k < 6; k++) { const S = run(game('jail'), 10); S.rng += k * 7717; S.ents.P.cash = 900; S.ents.P.sanc = [{ d: 0, how: 'court', amt: 3 }, { d: 1, how: 'court', amt: 3 }]; const c = plain(S, 500)[5]; buy(S, c, .12); c.boardBy = 'P'; refreshControl(S, c); assert.equal(c.ctrl, 'P');
    const s = inquiry(S); s.stage = 'wells'; assert.ok(act(S, { type: 'law.fight', suit: s.id }).ok); assert.equal(s.stage, 'court'); s.merit = 1; S.day = s.due; const p0 = S.ents.P.cash; L.default.daily(S); assert.equal(s.status, 'win'); assert.ok(p0 - S.ents.P.cash > 12 * 2); assert.ok(L.isBarred(S)); assert.equal(c.ctrl, null, 'removed from the board'); if (S.over) { ended++; assert.match(S.over.how, /jail/); } }
  assert.ok(ended > 0 && ended <= 6);
});
test('heat has a curve: a little is cheap, a lot costs a share of everything and leaves marks', () => {
  const S = game('curve'), at = (h, nw = 1000) => { S.ents.P.cash = nw; S.ents.P.heat = h; return pure(S, () => L.heatView(S), 'heatView').stakes; };
  near(at(20).share, .0012, 1e-9); assert.ok(at(30).share < .003 && at(45).share < .0065, 'modest attention is not ruinous'); near(at(98).share, .02, 1e-9); near(at(98, 60000).pen, 1200, 1e-6, 'and no ceiling for the very rich'); assert.ok(at(98).pen > at(45).pen * 3); assert.match(at(10).text, /Below 20/); assert.doesNotMatch(at(60).text, /order/); assert.match(at(80).text, /three-year order/); assert.ok(at(80).hot && at(80).bar === 260 && !at(60).hot && at(60).bar === 0);
  for (const [heat, marked] of [[60, false], [90, true]]) { const T = run(game('mark'), 10); T.ents.P.cash = 2000; const s = inquiry(T, {}, heat); near(s.pen, Math.max(s.disg, 2000 * Math.min(.02, .0012 * (heat / 20) ** 2)), .05 * s.pen); s.stage = 'wells'; s.due = T.day + 20; const ask = L.suitView(T, s.id).ask, q = L.previewSettle(T, { suit: s.id }); assert.equal(q.bar, marked ? 260 : 0); assert.equal(/three-year order/.test(L.suitView(T, s.id).advice), marked); assert.ok(act(T, { type: 'law.settle', suit: s.id, amt: ask }).settled); assert.equal(L.isBarred(T), marked); assert.equal(L.underOrder(T), marked);
    T.ents.P.heat = 0; const x = L.addHeat(T, 'P', 10, 'again'); near(x, marked ? 15 : 10, 1e-9, 'new heat under an order counts half as much again'); if (marked) { assert.match(T.inbox.at(-1).body, /order for three years/); T.day += 781; L.default.weekly(T); assert.equal(L.underOrder(T), false); } clean(T, audit(game('mark'))); }
  const J = JSON.stringify(run(game('why'), 10)); let U, g, r = 0; do { U = JSON.parse(J); U.rng += 7919 * r; U.ents.P.susp = []; U.ents.P.heat = 0; L.addHeat(U, 'P', 60, 'Cornering the Copper contract'); g = 0; while (!U.suits.some((s) => s.kind === 'sec' && s.dft === 'P') && g++ < 90) { U.ents.P.heat = 60; U.day += 5; L.default.weekly(U); } } while (g > 90 && ++r < 9); assert.ok(g <= 90, 'the staff writes while it still remembers why: reasons are kept for two years'); const m = U.inbox.find((x) => x.subj.startsWith('Informal inquiry')); assert.match(m.body, /cornering the Copper contract/, 'an inquiry about something other than trades says so'); const n = U.news.filter((x) => x.key === 'sec_probe' && x.imp === 3).at(-1); assert.doesNotMatch(n.hl + n.body, /profits? of|gains|purchases/);
});
test('heat decays slowly and is recorded with reasons', () => { const S = game('heat'); assert.ok(L.addHeat(S, 'P', 40, 'a test') > 0); const h = S.ents.P.heat; assert.equal(L.addHeat(S, 'P', NaN), 0); assert.equal(L.addHeat(S, 'NOPE', 5), 0); assert.equal(pure(S, () => L.heatView(S), 'heatView').log[0].why, 'a test'); for (let i = 0; i < 39; i++) { S.ents.P.heat = Math.max(0, S.ents.P.heat * .982 - .02); } assert.ok(S.ents.P.heat > h * .4 && S.ents.P.heat < h * .55); });

test('short-swing profit: lowest purchase against highest sale, paid to the company', () => {
  const S = run(game('swing'), 10), base = audit(S), c = plain(S, 500)[4]; S.ents.P.cash = 5000; const trade = (dq, px) => { c.px = px; transferShares(S, dq > 0 ? 'PUB' : 'P', dq > 0 ? 'P' : 'PUB', c, Math.abs(dq), px); S.day++; L.default.daily(S); }, n = c.shares, P0 = 20;
  trade(n * .11, P0); trade(n * .02, P0); trade(n * .02, P0 * .9); const exp = n * .02 * (P0 * 1.2 - P0 * .9) + n * .01 * (P0 * 1.2 - P0); c.px = P0 * 1.2; near(pure(S, () => L.previewSwing(S, 'P', c.id, -n * .03), 'previewSwing'), exp, 1e-6);
  const cc = c.cash, one = c.qx.one, k0 = S.ents.P.cash; trade(-n * .03, P0 * 1.2); near(c.cash - cc, exp, 1e-6); near(c.qx.one - one, exp, 1e-6); near(S.ents.P.cash - k0, n * .03 * P0 * 1.2 - exp, 1e-6); assert.ok(S.inbox.some((m) => m.subj.startsWith('Short-swing')));
  const c1 = c.cash; S.day += 140; L.default.daily(S); trade(-n * .02, P0 * 2); near(c.cash, c1, 1e-9, 'nothing after six months'); clean(S, base);
  const d = plain(S, 500).find((x) => x !== c); buy(S, d, .2); S.day++; L.default.daily(S); const p = S.ents.P.port.eq[d.id]; p.q *= 2; d.shares *= 2; d.holders.P = p.q; for (const k in d.holders) if (k !== 'P') { d.holders[k] *= 2; (S.ents[k] || S.cos[k]).port.eq[d.id].q *= 2; } d.px /= 2; const dc = d.cash; S.day++; L.default.daily(S); near(d.cash, dc, 1e-9, 'a split is not a trade');
});

test('short-swing profit: a holder and the companies it controls are one ten percent holder', () => {
  const play = (split) => { // the group holds 16%, buys 4% more, and sells 4% after a rise. In one account, or half and half through a company it owns
    const S = run(game('swing'), 10), base = audit(S), A = plain(S, 500)[1], c = plain(S, 500)[4]; buy(S, A, .6); refreshControl(S, A); assert.equal(A.ctrl, 'P'); cash(S, A.id, 5000); S.ents.P.cash = 5000; S.day += 3; const n = c.shares, w = split ? A.id : 'P', L0 = () => S.inbox.filter((m) => m.subj.startsWith('Short-swing'));
    const go = (px, ...l) => { c.px = px; for (const [as, q] of l) transferShares(S, q > 0 ? 'PUB' : as, q > 0 ? as : 'PUB', c, Math.abs(q), px); S.day++; L.default.daily(S); };
    go(20, ['P', n * .08], [w, n * .08]); go(20, ['P', n * .02], [w, n * .02]); c.px = 26; const say = pure(S, () => L.previewSwing(S, 'P', c.id, -n * .02) + (split ? L.previewSwing(S, w, c.id, -n * .02) : 0), 'previewSwing'), c0 = c.cash; go(26, ['P', -n * .02], [w, -n * .02]); clean(S, base); return { S, c, A, n, got: c.cash - c0, say, letters: L0() };
  };
  const one = play(false), two = play(true); assert.ok(one.got > .1); near(two.got, one.got, 1e-6, 'the same trades, the same bill'); near(two.say, two.got, 1e-6, 'and the ticket says so'); assert.equal(two.letters.length, 2); assert.match(two.letters[0].body, /companies you control owned more than 10%/); assert.doesNotMatch(one.letters[0].body, /companies you control/);
  { const { S, c, A, n } = two, day = S.day; c.px = 26; const B = plain(S, 500).find((x) => x !== c && x !== A && !x.ctrl); buy(S, B, .6); refreshControl(S, B); cash(S, B.id, 5000); S.day++; L.default.daily(S); transferShares(S, 'PUB', B.id, c, n * .01, 26); S.day++; L.default.daily(S); const c0 = c.cash; c.px = 30; transferShares(S, B.id, 'PUB', c, n * .01, 30); S.day++; L.default.daily(S); near(c.cash - c0, n * .01 * 4, 1e-6, 'a first purchase counts when the group is already above ten percent'); assert.ok(S.day > day); }
  const S = run(game('swing'), 10), c = plain(S, 500)[4]; S.ents.P.cash = 5000; transferShares(S, 'PUB', 'P', c, c.shares * .16, c.px); S.day++; L.default.daily(S); const b = S.flags.law.ss.P[c.id]; delete b.g; b.sh = c.shares; transferShares(S, 'PUB', 'P', c, c.shares * .02, c.px); S.day++; L.default.daily(S); assert.equal(S.flags.law.ss.P[c.id].b.length, 1, 'a book from an older save still counts');
});

test('lobbying: cost, shield, expiry, previews', () => {
  const S = run(game('lob'), 5); S.ents.P.cash = 300; const q = pure(S, () => L.previewLobby(S, { amt: 4 }), 'previewLobby'); assert.ok(q.ok && q.anti > 0 && q.heat > 0 && q.backfire > 0); assert.equal(L.lobbyShield(S, 'anti'), 1); const c0 = S.ents.P.cash, r = act(S, { type: 'law.lobby', amt: 4 }); assert.ok(r.ok); near(c0 - S.ents.P.cash, 4, 1e-9); assert.ok(L.lobbyShield(S, 'anti') < 1); S.day += 261; assert.equal(L.lobbyShield(S, 'anti'), 1);
  for (const bad of [{ amt: NaN }, { amt: -1 }, { amt: 0 }, { amt: 1e9 }, { amt: 4, aim: 'weather' }]) assert.equal(act(S, { type: 'law.lobby', ...bad }).ok, false);
});

test('suing: grounds, claims, books and records', () => {
  const S = run(game('sue'), 15), base = audit(S), [a, b] = plain(S, 500); S.ents.P.cash = 300;
  for (const x of [{}, { co: a.id }, { co: a.id, kind: 'spite' }, { co: 'NOPE', kind: 'books' }, { co: a.id, kind: 'books' }, { co: a.id, kind: 'refused' }, { co: a.id, kind: 'oppression' }, { co: a.id, kind: 'rival' }, { co: a.id, kind: 'toString' }]) assert.equal(act(S, { type: 'law.sue', ...x }).ok, false, JSON.stringify(x));
  buy(S, a, .03); const q = pure(S, () => L.previewSue(S, { co: a.id, kind: 'books' }), 'previewSue'); assert.ok(q.ok && q.est > .5); const r = act(S, { type: 'law.sue', co: a.id, kind: 'books' }); assert.ok(r.ok, r.msg); const s = S.suits.find((x) => x.id === r.suit); s.merit = 1; S.day = s.due; L.default.daily(S); assert.equal(s.status, 'win'); const i = S.flags.research[a.id]; assert.equal(i.src, 'books'); near(i.est, trueEbitda(a), Math.abs(trueEbitda(a)) * .04);
  buy(S, b, .04); b.def.pill = .15; S.deals.push({ id: 'dY', kind: 'tender', by: 'P', root: 'P', tgt: b.id, d0: S.day, px: b.px * 1.4, p0: b.px, stage: 'x', board: 'against' }); b.def.stag = true; const w = L.previewSue(S, { co: b.id, kind: 'refused' }), D = S.deals.at(-1); assert.ok(w.ok && w.est > .15 && w.est < .3, `the best case is still a long shot: ${w.msg}`); assert.equal(w.claim, 0); assert.match(w.remedy, /staggered board stays/); assert.match(w.remedy, /no damages/); D.named = true; const busy = L.previewSue(S, { co: b.id, kind: 'refused' }).est; D.stock = { co: a.id, ratio: 1 }; const paper = L.previewSue(S, { co: b.id, kind: 'refused' }).est; assert.ok(paper < busy && busy < w.est && paper < .1, 'a board that engaged, and an offer in paper, each make it harder'); delete D.stock; delete D.named; b.def.pill = 0; assert.match(L.previewSue(S, { co: b.id, kind: 'refused' }).msg, /no poison pill/); b.def.pill = .15; const t = act(S, { type: 'law.sue', co: b.id, kind: 'refused' }); assert.ok(t.ok); assert.equal(L.previewSettle(S, { suit: t.suit }).ok, false, 'a pill is not bargained away'); assert.equal(act(S, { type: 'law.sue', co: b.id, kind: 'refused' }).ok, false); S.deals.pop();
  const u = S.suits.find((x) => x.id === t.suit), bc = b.cash, pc = S.ents.P.cash; u.merit = 1; S.day = u.due; L.default.daily(S); assert.equal(b.def.pill, 0, 'the pill is redeemed'); assert.equal(b.def.stag, true, 'the charter is not'); assert.equal(u.award, 0); near(b.cash, bc, 1e-9); near(S.ents.P.cash, pc, 1e-9); assert.deepEqual([L.suitView(S, u.id).closed.label, L.suitView(S, u.id).closed.amt], ['Pill redeemed', null]); assert.equal(L.previewSue(S, { co: 'R02', kind: 'rival' }).ok, false, 'no grounds'); S.deals.push({ tgt: b.id, by: 'R02', root: 'R02', px: 1, board: 'for' }, { tgt: b.id, by: 'P', root: 'P', px: 1, board: 'pending' }); const v = act(S, { type: 'law.sue', co: 'R02', kind: 'rival' }); S.deals.length = 0; assert.ok(v.ok, v.msg); assert.ok(S.ents.R02.mood < 0); clean(S, base);
});

test('claiming more pays up to a point, and then it does not', () => {
  const S = run(game('greed'), 15), c = plain(S, 500)[2]; S.ents.P.cash = 300; buy(S, c, .06); c.ctrl = 'R03'; c.pw[Math.max(0, c.pw.length - 53)] = c.px * 2; const q = (x) => L.previewSue(S, { co: c.id, kind: 'oppression', ...(x ? { amt: base.claim * x } : {}) }); let base = L.previewSue(S, { co: c.id, kind: 'oppression' }); assert.ok(base.ok, base.msg); assert.equal(q(1).est, base.est);
  const gross = (x) => { const p = q(x); return p.est * p.claim; }, xs = [.5, 1, 1.5, 2, 2.25, 2.5, 3, 4, 6, 10], best = xs.reduce((a, b) => (gross(b) > gross(a) ? b : a)); assert.ok(best >= 2 && best <= 2.5, `best at ${best}`); assert.ok(gross(4) < gross(2) && gross(10) < gross(1), 'the largest claim is not the best one'); assert.equal(q(11).ok, false); assert.match(q(4).pitch, /less likely/); assert.ok(base.pitch);
  // and the other side does not pay up for size: what it would settle for falls too
  const pay = (x) => { const s = L.fileSuit(S, { kind: 'claim', plf: 'P', dft: c.id, amt: 10 * x, merit: .3 / (1 + .25 * (x - 1) ** 2), days: 300, quiet: true }); let hi = 0; for (let a = .1; a < 60; a += .1) if ((L.previewSettle(S, { suit: s.id, amt: a }).odds || 0) >= .5) hi = a; return hi; }; const mean = (x) => { let t = 0; for (let i = 0; i < 12; i++) t += pay(x); return t / 12; }, two = mean(2); assert.ok(mean(8) < two * 1.05 && mean(4) < two * 1.35, 'silly numbers do not settle for more');
});
test('selling into your own offer and then withdrawing it is seen, whoever trades and whoever bids', () => {
  for (const [why, sold] of [['withdrawn by the bidder', true], ['withdrawn by the bidder', false], ['outbid', true]]) {
    const S = run(game('sham'), 12), c = plain(S, 500)[2], p0 = c.px; L.insiderCheck(S, 'P', c.id, 20, 'buy'); S.day++; const d0 = S.day; c.px = p0 * 1.4; if (sold) L.insiderCheck(S, 'P', c.id, 28, 'sell'); L.default.daily(S); assert.equal(S.ents.P.heat, 0); S.day++; (S.flags.ma ||= {}).past = [{ kind: 'tender', by: 'P', root: 'P', tgt: c.id, d0, d1: S.day, px: p0 * 1.5, premium: .5, announced: true, out: 'dead', why }]; L.default.daily(S);
    // a second bid the next day keeps the price up. It is judged against the price before the first
    S.day += 2; L.default.daily(S); const x = S.ents.P.susp || []; if (sold && /withdr/.test(why)) { assert.equal(x.length, 1); assert.equal(x[0].why[0], 'withdrawn bid'); assert.ok(x[0].profit > 6 && S.ents.P.heat > 10, `heat ${S.ents.P.heat}`); } else assert.equal(x.length, 0, `${why}, sold ${sold}`); }
  // through the real deals desk
  const S = run(game('sham2'), 12); S.ents.P.cash = 900; const c = plain(S, 200, 600).find((x) => DEALS.previewDeal(S, { kind: 'tender', by: 'P', tgt: x.id, premium: .5, pct: .51, hostile: true }).ok); assert.ok(c); const p0 = c.px, r = act(S, { type: 'deal.tender', co: c.id, premium: .5, pct: .51, hostile: true }); assert.ok(r.ok, r.msg); assert.ok(c.px > p0 * 1.1); L.insiderCheck(S, 'P', c.id, 30, 'sell'); assert.ok(act(S, { type: 'deal.drop', deal: r.id }).ok); run(S, 4); assert.ok((S.ents.P.susp || []).some((x) => x.co === c.id && x.why[0] === 'withdrawn bid')); assert.ok(S.ents.P.heat > 5);
});
test('a headline says only what the caller knows to be so', () => {
  for (const k in HEADLINES) {
    const H = HEADLINES[k], used = new Set(H.flatMap((t) => [...(t.h + t.b).matchAll(/\{(\w+)\}/g)].map((m) => m[1]))); assert.deepEqual([...used].sort(), [...(TOKENS[k] || [])].sort(), `${k}: tokens`); assert.ok(templates(k).length >= 2, `${k}: needs plain templates`); assert.ok(templates(k).every((t) => !t.if));
    const f = new Set(H.flatMap((t) => Object.keys(t.if || {}))); assert.deepEqual([...f].sort(), Object.keys(FACTS[k] || {}).sort(), `${k}: facts`); for (const t of H) if (t.if) assert.ok(templates(k, Object.fromEntries(Object.entries(t.if).map(([a, b]) => [a, Array.isArray(b) ? b[0] : b]))).includes(t));
  }
  const PRE = /prepackaged|voted before|accepted before/i, RSA = /support agreement|deal in its pocket|agreed terms|negotiated before/i, FREE = /freefall|talks fail/i, SALE = /sell itself|up for sale/i, say = (t) => `${t.h} ${t.b}`, ch = (f) => templates('ch11_file', f).map(say).join('\n');
  for (const r of [PRE, RSA, FREE, SALE]) assert.doesNotMatch(ch(), r); assert.match(ch({ type: 'prepack' }), PRE); assert.doesNotMatch(ch({ type: 'prepack' }), FREE); assert.equal(ch({ prepack: true }), ch({ type: 'prepack' })); assert.match(ch({ type: 'prenegotiated', rsa: true }), RSA); assert.doesNotMatch(ch({ type: 'prenegotiated', rsa: true }), PRE); assert.match(ch({ type: 'free-fall' }), FREE); for (const r of [PRE, RSA, SALE]) assert.doesNotMatch(ch({ type: 'free-fall', rsa: false }), r); assert.match(ch({ type: '363' }), SALE);
  const dip = (f) => templates('ch11_dip', f).map(say).join('\n'); assert.doesNotMatch(dip(), /ahead of the existing|rolled up/); assert.match(dip({ prime: true }), /ahead of the existing/); assert.match(dip({ prime: false, roll: true }), /behind the existing[\s\S]*|rolled up/); assert.doesNotMatch(dip({ prime: false }), /ahead of the existing/);
  const S = game('wire'), f = { type: 'prepack' }, was = JSON.stringify(f); for (let i = 0; i < 40; i++) { const n = news(S, 'ch11_file', { co: 'Acme', amt: '$1bn', city: 'Newark' }, i % 2 ? {} : { facts: { type: 'free-fall' } }); assert.doesNotMatch(n.hl + n.body, PRE); } news(S, 'ch11_file', {}, { facts: f }); assert.equal(JSON.stringify(f), was); assert.ok(!('facts' in S.news.at(-1)));
});

test('information: tips are sharper than research, sometimes false, and always evidence', () => {
  const S0 = run(game('tip'), 45); S0.ents.P.cash = 2000; const c0 = plain(S0, 400, 20000).filter((c) => !S0.flags.evt.rot[c.id] && ((c.rd - S0.day) % 65 + 65) % 65 > 20)[7]; let far = 0, te = [], re = [];
  for (let k = 0; k < 90; k++) { const S = JSON.parse(JSON.stringify(S0)); S.rng += k * 6151; const c = S.cos[c0.id], t = trueEbitda(c); act(S, { type: 'tip.buy', co: c.id }); act(S, { type: 'research.buy', co: c.id }); const e = S.flags.tips[c.id].est / t - 1; if (Math.abs(e) > .025) far++; te.push(Math.abs(e)); re.push(Math.abs(S.flags.research[c.id].est / t - 1)); }
  const med = (a) => a.sort((x, y) => x - y)[45]; assert.ok(med(te) < med(re), 'the number itself beats the model'); assert.ok(far > 3 && far < 34, `${far} of 90 tips false`); assert.ok(re.at(-1) < .16);
  const S = JSON.parse(JSON.stringify(S0)), q = pure(S, () => V.previewTip(S, { co: c0.id }), 'previewTip'), r = pure(S, () => V.previewResearch(S, { co: c0.id }), 'previewResearch'); assert.ok(q.ok && r.ok && r.cost < q.cost); const m = S.ents.P.cash; assert.ok(act(S, { type: 'research.buy', co: c0.id }).ok); near(m - S.ents.P.cash, r.cost, 1e-9); assert.equal(L.isInsider(S, 'P', c0.id), false, 'research is lawful'); assert.equal(act(S, { type: 'research.buy', co: c0.id }).ok, false, 'not twice');
  const i = pure(S, () => V.intel(S, c0.id), 'intel'); assert.ok(i.live === 1 && i.err < .031 && Number.isFinite(i.est)); near(i.mkt, estEbitda(S.cos[c0.id]), 1e-9);
  for (const co of ['NOPE', undefined, 'constructor', null, 7]) for (const type of ['tip.buy', 'research.buy']) assert.equal(act(S, { type, co }).ok, false); S.ents.P.cash = 0; S.ents.P.port.eq = {}; assert.equal(act(S, { type: 'tip.buy', co: c0.id }).ok, false, 'cash first');
});

test('accounting fraud lies in wait, and can be found by those who look', () => {
  const S = run(game('rot'), 20), c = plain(S, 500, 9000).filter((x) => ((x.rd - S.day) % 65 + 65) % 65 > 20)[6]; S.ents.P.cash = 900; S.flags.evt.rot[c.id] = { d: S.day, due: S.day + 3, x: .4 }; let hits = 0; for (let k = 0; k < 30; k++) { const T = JSON.parse(JSON.stringify(S)); T.rng += k * 911; act(T, { type: 'research.buy', co: c.id }); if (V.intel(T, c.id).rot) hits++; } assert.ok(hits > 3 && hits < 25, `${hits}`); const p = c.px; run(S, 3); assert.ok(c.px < p * .8, 'revealed'); assert.ok(S.news.some((n) => n.key === 'fraud' && n.cos[0] === c.id)); assert.ok(S.suits.some((s) => s.kind === 'class' && s.dft === c.id));
});

test('class actions follow bad quarters; trials are dated in public and resolved on the day', () => {
  const S = run(game('class'), 330), k = S.suits.filter((x) => x.kind === 'class'); assert.ok(k.length > 0, 'somebody was sued'); for (const x of k.filter((y) => y.status === 'open')) assert.ok(x.res > 0 && S.cos[x.dft].otherL >= x.res * .5, 'reserved');
  assert.ok(S.news.filter((n) => /trial_(date|win|fail)/.test(n.key)).length > 2); for (const c of pure(S, () => V.catalysts(S), 'catalysts')) { assert.ok(c.due > S.day); assert.ok(!('win' in c)); }
});

test('new listings are whole companies; dead shells leave quietly', () => {
  const S = run(game('ipo'), 10), base = audit(S), seen = new Set(); for (let i = 0; i < 40; i++) { const ind = ['SOFT', 'OILG', 'BIOT', 'BANK', 'REIT', 'RETL'][i % 6], c = V.floatCompany(S, { ind, rev: 400 + i * 20, q: .55, g: .02, lev: i % 3 ? .5 : 1.4, own: i % 5 ? null : 'SPN' }); assert.ok(!seen.has(c.name)); seen.add(c.name); assert.ok(c.px > 1 && c.cash > 0 && c.desc.length > 20 && debtsOf(S, c).some((d) => d.kind === 'RCF')); assert.ok(c.px * c.shares > 10); } clean(S, base); run(S, 70); clean(S, base);
  const z = plain(S, 100, 900)[0]; S.ents.P.cash = 50; buy(S, z, .05); z.sent = -1; for (const s of z.segs) { s.rev *= .004; } V.reprice(S, [z.id]); assert.ok(z.px * z.shares < 3); const held = pos(S, 'P', z.id); assert.ok(held > 0); let g = 0; while (z.status === 'public' && g++ < 220) { for (const s of z.segs) s.rev = Math.min(s.rev, 1); step(S); } assert.notEqual(z.status, 'public'); clean(S, base);
});

test('strikes and defects at companies the player runs come with a choice', () => {
  const S = run(game('ask'), 10), base = audit(S), c = plain(S, 400, 3000).find((x) => ['AUTO', 'MACH', 'FOOD', 'CHEM', 'HOUS'].includes(x.ind) && publicFloat(x) > x.shares * .7); buy(S, c, .6); assert.equal(c.ctrl, 'P'); V.companyEvent(S, c, 'strike'); let m = S.inbox.at(-1); assert.equal(m.acts.length, 2); assert.ok(pure(S, () => V.previewChoice(S, m.acts[0].act), 'previewChoice').ok); assert.ok(act(S, m.acts[0].act).ok); assert.equal(act(S, m.acts[0].act).ok, false, 'once'); assert.equal(S.flags.evt.strikes[c.id].end, S.day + 1);
  V.companyEvent(S, c, 'recall'); m = S.inbox.at(-1); const o = c.otherL, k = c.cash; assert.ok(act(S, m.acts[0].act).ok); assert.ok(c.otherL + (k - c.cash) > o); V.companyEvent(S, c, 'recall'); assert.ok(Object.keys(S.flags.evt.ask).length <= 1); run(S, 14); assert.equal(Object.keys(S.flags.evt.ask).length, 0, 'silence is an answer'); assert.equal(act(S, { type: 'ev.choose', id: 'constructor', how: 'full' }).ok, false); clean(S, base);
});

test('shocks reach the tape the same day', () => {
  const S = run(game('geo'), 20), i0 = S.idx, v = S.mac.vix, g = V.geoShock(S); assert.ok(S.idx < i0 && S.mac.vix > v && S.cmd[g.cmd].shock > 0); const e = V.industryEvent(S, 'AIRL'); assert.equal(e.ind, 'AIRL'); assert.ok(S.ind.AIRL.m !== 0); assert.ok(Number.isFinite(netWorth(S, 'P'))); cash(S, 'P', 0); clean(S, audit(game('geo')));
});

test('letters name the plaintiff who sued, and reasons read as things', () => {
  const S = run(game('ask'), 5), c = plain(S, 400, 3000).find((x) => publicFloat(x) > x.shares * .7); buy(S, c, .6); assert.equal(c.ctrl, 'P'); const letter = () => S.inbox.at(-1).body;
  for (const [who, says] of [['A supplier', /^A supplier wants \$/], ['Former partners', /^Former partners want \$/], ['Two states and a county', /^Two states and a county want \$/], [null, /^Shareholders want \$/]]) { const s = L.fileSuit(S, { kind: 'claim', plf: 'PUB', dft: c.id, amt: 4, merit: .4, ...(who ? { who, title: `${who} v. ${c.name}` } : {}) }); assert.match(letter(), says); assert.equal(L.suitView(S, s.id).plfName, who || 'Shareholders'); if (who) { delete s.who; assert.equal(L.suitView(S, s.id).plfName, who, 'a save from before s.who reads it from the title'); } }
  for (let i = 0; i < 40; i++) { S.day++; L.default.weekly(S); } const offers = S.inbox.filter((m) => m.kind === 'settle'); assert.ok(offers.length); assert.ok(offers.some((m) => /^(A supplier|Former partners|Two states and a county) will take/.test(m.body)));
  for (const [why, reads] of [['bought Great Western Tractor during an antitrust waiting period', /beginning with having bought/], ['holds 41% of the Copper contract', /beginning with holding 41%/], ['Self-dealing at Acme', /beginning with self-dealing/], ['affiliate block in Acme at 9% below the market', /beginning with an affiliate block/]]) { const J = JSON.stringify(S); let U, g, r = 0; do { U = JSON.parse(J); U.rng += 7919 * r; U.ents.P.susp = []; U.ents.P.heatLog = []; U.ents.P.heat = 0; L.addHeat(U, 'P', 60, why); g = 0; while (!U.suits.some((s) => s.kind === 'sec' && s.dft === 'P') && g++ < 90) { U.ents.P.heat = 60; U.day += 5; L.default.weekly(U); } } while (g > 90 && ++r < 9); assert.match(U.inbox.find((x) => x.subj.startsWith('Informal inquiry')).body, reads); }
});

test('counsel does not change the odds between the quote and the docket', () => {
  const S = run(game('ask'), 5); S.ents.P.cash = 500; for (const c of plain(S, 400, 3000).filter((x) => publicFloat(x) > x.shares * .5).slice(0, 4)) { buy(S, c, .03); const q = pure(S, () => L.previewSue(S, { kind: 'books', co: c.id }), 'previewSue'); assert.ok(q.ok, q.msg); const r = act(S, { type: 'law.sue', kind: 'books', co: c.id }); assert.ok(r.ok, r.msg); assert.equal(L.suitView(S, r.suit).est, q.est); }
  const c = plain(S, 400, 3000)[0], s = L.fileSuit(S, { kind: 'lmt', plf: 'P', dft: c.id, amt: 10, merit: .19, title: 'x v. y' }); assert.equal(L.suitView(S, s.id).est, .19); assert.equal(L.monthlyBill(10), L.suitView(S, s.id).burn);
});
test('research cannot be bought in the three weeks before results, tilts the odds and does not settle them', () => {
  const S = newGame({ seed: 'quiet', scenario: 'modern', difficulty: 'heir', years: 5 }); for (let i = 0; i < 4; i++) step(S); const left = (c) => ((c.rd - S.day) % 65 + 65) % 65 || 65; let shut = 0, open = 0, right = 0, n = 0;
  for (const id of S.order) { const c = S.cos[id]; if (c.status !== 'public' || c.ctrl === 'P') continue; const q = V.previewResearch(S, { co: id }); if (left(c) <= 15) { shut++; assert.equal(q.ok, false); assert.match(q.msg, /three weeks/); } else { open++; assert.ok(q.ok, q.msg); if (Math.abs(c.hid) > .02) { const r = act(S, { type: 'research.buy', co: id }); if (r.ok) { n++; right += Math.sign(r.gap) === Math.sign(trueEbitda(c) - estEbitda(c)); } } } }
  assert.ok(shut > 20 && open > 100 && n > 40); assert.ok(right / n > .6 && right / n < .95, `right ${right} of ${n}`);
});
test('the papers date a recession months after it began, and in the order things happened', async () => {
  const { setPhase, macroDaily } = await import('../js/engine/macro.js'), S = newGame({ seed: 'dated', scenario: 'modern', difficulty: 'partner', years: 5 }), keys = () => S.news.filter((x) => /^recession_|^expansion/.test(x.key) && x.d > d0).map((x) => x.key), d0 = S.day; S.mac.told = [];
  setPhase(S, 'rec'); assert.deepEqual(keys(), []); for (let i = 0; i < 100; i++) { S.day++; macroDaily(S); } assert.deepEqual(keys(), []); setPhase(S, 'recov'); for (let i = 0; i < 170; i++) { S.day++; macroDaily(S); } assert.deepEqual([...keys()].sort(), ['recession_end', 'recession_start']); const at = (k) => S.news.find((x) => x.key === k && x.d > d0).d; assert.ok(at('recession_start') - d0 >= 110 && at('recession_end') > at('recession_start'));
});
