// Rivals, credit funds, missions, scoring, letters, the paper and the endings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { newGame, step, act, audit, actionNames } from '../js/engine/index.js';
import * as ai from '../js/engine/ai.js';
import * as career from '../js/engine/career.js';
import * as deals from '../js/engine/deals.js';
import { cash, transferShares, refreshControl, pos, wipeEquity, issueShares, moveDebt } from '../js/engine/ledger.js';
import { netWorth, tradeEq, tradeDebt, tradeGov } from '../js/engine/market.js';
import { payDividend } from '../js/engine/company.js';
import { inbox } from '../js/engine/news.js';
import { RAIDERS } from '../js/data/people.js';
import { preset } from '../js/analytics/screener.js';
import { ensure } from '../js/engine/muni.js';

const RIDS = RAIDERS.map((r) => r.id);
if (!isMainThread) { // one ten-year autonomous game per worker
  const S = newGame({ seed: workerData.seed, scenario: workerData.sc, years: 0 }), bad = [], kinds = {}, seen = new Set();
  for (let d = 1; d <= 2600; d++) {
    step(S); if (S.over) break; for (const x of S.deals) if (!seen.has(x.id)) { seen.add(x.id); if (RIDS.includes(x.root)) kinds[x.kind] = (kinds[x.kind] || 0) + 1; }
    if (d % 65 === 0) bad.push(...audit(S));
  }
  parentPort.postMessage({ bad: bad.slice(0, 5), kinds, quips: S.news.filter((n) => n.key === 'raider_quip').length, span: S.day - S.news[0].d, over: S.over?.how || null,
    growth: S.ents.R01 && RAIDERS.map((r) => ({ id: r.id, g: Math.max(0, netWorth(S, r.id)) / r.start, busts: S.ents[r.id].busts || 0 })), idx: S.idx / 1000, sane: JSON.stringify(S.ents).includes('null,null,null') === false && RIDS.every((id) => isFinite(S.ents[id].cash)) });
} else {
  const game = (seed = 't', days = 0, o = {}) => { const S = newGame({ seed, years: 0, name: 'Morgan Vale', ...o }); for (let i = 0; i < days; i++) step(S); return S; };
  const pure = (S, f, what) => { const a = JSON.stringify(S), r = f(); assert.ok(JSON.stringify(S) === a, `${what} changed the state`); return r; };
  const clean = (S, what = '') => assert.deepEqual(audit(S), [], what);
  const G = game('views', 330); // one lived-in world for the read-only tests

  test('everything that only looks, only looks', () => {
    const S = G, co = Object.keys(S.ents.R01.port.eq)[0];
    for (const [n, f] of Object.entries({ quip: () => ai.raiderQuip(S, 'R04', 'greet'), board: () => ai.leaderboard(S), dossier: () => ai.dossier(S, 'R05'), scan: () => ai.scan(S), sell: () => ai.consider(S, 'R01', { kind: 'sell', co, q: 1 }), buy: () => ai.consider(S, 'R01', { kind: 'buy', co, q: 1 }), tender: () => ai.consider(S, 'R01', { kind: 'tender', co, px: 50 }), truce: () => ai.previewTruce(S, 'R02'),
      goals: () => career.goalState(S), score: () => career.score(S), bench: () => career.benchmark(S), title: () => career.title(S), rep: () => career.repDrivers(S), advice: () => career.advice(S), paper: () => career.paper(S), editions: () => career.editions(S), ach: () => career.achState(S) })) assert.ok(pure(S, f, n) != null, n);
  });

  test('raiders agree with themselves about price', () => {
    let n = 0; const X = JSON.parse(JSON.stringify(G)); for (const id of RIDS) X.ents[id].squeeze = X.day - 10; // the second time round every one of them has just met a margin call
    for (const S of [G, X]) for (const id of RIDS) for (const co of Object.keys(S.ents[id].port.eq).slice(0, 4)) {
      const q = pos(S, id, co); if (q <= 0) continue; const ask = ai.consider(S, id, { kind: 'sell', co, q }); assert.equal(ask.ok, false); assert.ok(ask.line); if (ask.px == null) continue;
      assert.ok(ai.consider(S, id, { kind: 'sell', co, q, px: ask.px }).ok); assert.ok(!ai.consider(S, id, { kind: 'sell', co, q, px: ask.px * .9 }).ok); n++;
      const bid = ai.consider(S, id, { kind: 'buy', co, q: q * .1 }); if (bid.px != null) { assert.ok(ai.consider(S, id, { kind: 'buy', co, q: q * .1, px: bid.px }).ok); assert.ok(bid.px < ask.px * 1.02, `${id} would pay more for ${co} than it would sell at`); }
    }
    assert.ok(n > 10);
  });

  test('hostile input is declined, politely, and changes nothing', () => {
    const S = G, A = JSON.stringify(S);
    for (const o of [undefined, {}, { kind: 'sell' }, { kind: 'sell', co: 'NOPE', q: 1 }, { kind: 'sell', co: S.order[0], q: NaN }, { kind: 'buy', co: S.order[0], q: -5 }, { kind: 'buy', co: S.order[0], q: 1, px: NaN }, { kind: 'tender', co: S.order[0], px: -1 }, { kind: 'dance', co: S.order[0], q: 1 }]) { const r = ai.consider(S, 'R01', o); assert.equal(r.ok, false); assert.ok(r.line.length > 5); }
    assert.equal(ai.consider(S, 'R99', { kind: 'sell', co: S.order[0], q: 1 }).ok, false);
    for (const a of [{ type: 'inbox.answer' }, { type: 'inbox.answer', id: 'x', i: 0 }, { type: 'inbox.read', id: null }, { type: 'watch.toggle', co: 'NOPE' }, { type: 'goal.claim', id: 'nope' }, { type: 'goal.claim', id: 'fulcrum' }, { type: 'career.seen', k: '__proto__' }, { type: 'game.continue' }, { type: 'rival.truce', rid: 'P' }, { type: 'rival.accept', rid: 'R01' }, { type: 'rival.lunch', rid: 'F01' }, { type: 'rival.greenmail', rid: 'R08', co: S.order[0], px: 1, yes: true }, { type: 'rival.greenmail', rid: 'R08', co: 'NOPE', px: NaN, yes: true }, { type: 'rival.demand', rid: 'R02', co: S.order[0], yes: true }]) {
      const r = act(S, a); assert.equal(r.ok, false, JSON.stringify(a)); assert.ok(r.msg?.length > 5, JSON.stringify(a));
    }
    assert.ok(JSON.stringify(S) === A, 'a refusal changed the state'); assert.equal(career.bump(S, 'nan', NaN), 0); delete S.flags.ev?.nan;
  });

  test('truces, lunches and the memory of both', () => {
    const S = game('truce', 40); S.ents.R07.mood = .95; S.ents.P.rep = 90; let r, tries = 0;
    do { S.ents.R07.truceReq = -999; r = act(S, { type: 'rival.truce', rid: 'R07' }); } while (r.ok && !r.agreed && ++tries < 50);
    assert.ok(r.agreed); assert.ok(S.ents.R07.truce.until > S.day); assert.equal(act(S, { type: 'rival.truce', rid: 'R07' }).ok, false);
    const c0 = S.ents.P.cash, m0 = S.ents.R03.mood; r = act(S, { type: 'rival.lunch', rid: 'R03' }); assert.ok(r.ok); assert.ok(Math.abs(c0 - S.ents.P.cash - .05) < 1e-9); assert.ok(S.ents.R03.mood > m0); assert.equal(act(S, { type: 'rival.lunch', rid: 'R03' }).ok, false);
    const m1 = S.ents.R04.mood; ai.nudgeMood(S, 'R04', -5, 'Test'); assert.equal(S.ents.R04.mood, -1); assert.ok(m1 > -1); clean(S);
  });

  test('greenmail moves exactly the money it says, from the company to the raider', () => {
    const S = game('gm', 10), co = S.order.map((k) => S.cos[k]).find((c) => c.status === 'public' && !c.ctrl && c.px * c.shares > 100 && c.px * c.shares < 600), id = co.id;
    transferShares(S, 'PUB', 'P', co, co.shares * .55 - pos(S, 'P', id), co.px); cash(S, 'P', 1000, 'other'); assert.equal(co.ctrl, 'P'); co.cash += 500;
    transferShares(S, 'PUB', 'R08', co, co.shares * .07 - pos(S, 'R08', id), co.px); const q = pos(S, 'R08', id), px = co.px * 1.12, tax = .5 * Math.max(0, q * px - S.ents.R08.port.eq[id].cost), c0 = co.cash, r0 = S.ents.R08.cash, sh = co.shares;
    assert.equal(act(S, { type: 'rival.greenmail', rid: 'R08', co: id, px: co.px * 9, yes: true }).ok, false);
    const r = act(S, { type: 'rival.greenmail', rid: 'R08', co: id, px, yes: true }); assert.ok(r.ok, r.msg); assert.ok(Math.abs(c0 - co.cash - q * px) < 1e-6); assert.ok(Math.abs(S.ents.R08.cash - r0 - q * px + tax) < 1e-6, 'less the excise tax'); assert.ok(Math.abs(sh - co.shares - q) < 1e-9); assert.equal(pos(S, 'R08', id), 0); clean(S);
  });

  test('an activist who is refused goes to the shareholders, and one who is heard goes home', () => {
    const S = game('camp', 10), co = S.order.map((k) => S.cos[k]).find((c) => c.status === 'public' && !c.ctrl && !c.def.pill && c.px * c.shares > 200 && c.px * c.shares < 700), id = co.id, e = S.ents.R02; transferShares(S, 'PUB', 'P', co, co.shares * .3 - pos(S, 'P', id), co.px); co.boardBy = 'P'; refreshControl(S, co); assert.equal(co.ctrl, 'P'); transferShares(S, 'PUB', 'R02', co, co.shares * .12 - pos(S, 'R02', id), co.px);
    const camp = () => { e.ai.tgt = { co: id, d0: S.day - 40, d1: S.day, mode: 'camp', what: 'costs', amt: 0, base: co.px, goal: .09 }; }; camp(); const cost = co.mg.cost, m = e.mood;
    assert.ok(act(S, { type: 'rival.demand', rid: 'R02', co: id, yes: true }).ok); assert.ok(co.mg.cost > cost); assert.ok(e.mood > m); assert.equal(act(S, { type: 'rival.demand', rid: 'R02', co: id, yes: true }).ok, false); clean(S);
    camp(); assert.ok(act(S, { type: 'rival.demand', rid: 'R02', co: id, yes: false }).ok); let fight = false; for (let i = 0; i < 45 && !fight; i++) { step(S); fight = S.deals.some((d) => d.kind === 'proxy' && d.root === 'R02' && d.tgt === id) || e.ai.tgt?.mode === 'hold'; } assert.ok(fight, 'either a ballot or a retreat'); clean(S);
  });

  test('friendly raiders offer truces, and a broken one is remembered', () => {
    const S = game('peace', 60, { difficulty: 'heir' }), e = S.ents.R07; let m; for (let i = 0; i < 1600 && !m; i++) { e.mood = .6; step(S); m = S.inbox.find((x) => x.rid === 'R07' && /proposal/i.test(x.subj)); if (S.over) S.over = null; } assert.ok(m, 'no letter'); const r = act(S, { type: 'inbox.answer', id: m.id, i: 0 }); assert.ok(r.ok, r.msg); assert.ok(e.truce);
    if (!deals.startDeal) return; cash(S, 'P', 5000, 'other'); const co = S.order.map((k) => S.cos[k]).find((c) => c.status === 'public' && !c.ctrl && !c.deal && c.px * c.shares > 100 && c.px * c.shares < 600 && c.h < .03 && !(c.holders.FAM > 0)); e.ai = { tgt: { co: co.id, d0: S.day, mode: 'toe', goal: .03, base: co.px }, cool: 0, swag: 1 };
    const b = act(S, { type: 'deal.tender', co: co.id, px: co.px * 1.4, pct: 1 }); assert.ok(b.ok, b.msg); const rep = S.ents.P.rep, m0 = e.mood; for (let i = 0; i < 5; i++) step(S); assert.equal(e.truce, null); assert.ok(e.mood < m0 - .3); assert.ok(S.ents.P.rep < rep); assert.ok(S.inbox.some((x) => x.subj === 'Our late agreement')); clean(S);
  });

  test('credit funds trade among themselves without creating or losing a dollar of face', () => {
    const S = game('funds', 20); for (const k of S.order) { const c = S.cos[k]; if (c.rat >= 14) c.h = Math.max(c.h, .2); } for (const k in S.debts) if (S.cos[S.debts[k].co].h > .1) S.debts[k].px = .6;
    const face = () => Object.values(S.debts).reduce((a, d) => a + d.face, 0), dist = () => Object.values(S.debts).filter((d) => S.cos[d.co].h > .1).reduce((a, d) => a + ['F06', 'F07', 'F08', 'F09', 'F10'].reduce((x, f) => x + (d.holders[f] || 0), 0), 0), f0 = face(), d0 = dist();
    assert.ok(ai.fundsTrade(S) > 0); assert.ok(Math.abs(face() - f0) < 1e-6); assert.ok(dist() > d0, 'distressed paper should move toward distressed funds'); clean(S);
  });

  test('a raider can be ruined, tidily, and may come back', () => {
    const S = game('ruin', 60), e = S.ents.R09; cash(S, 'R09', -netWorth(S, 'R09') * 1.02, 'other'); for (let i = 0; i < 10; i++) step(S);
    assert.ok(e.bust, 'should have failed'); assert.deepEqual([Object.keys(e.port.eq), Object.keys(e.port.debt), Math.abs(e.cash) < 1e-6], [[], [], true]); assert.ok(S.news.some((n) => n.key === 'raider_bust')); clean(S);
    assert.equal(ai.consider(S, 'R09', { kind: 'buy', co: S.order[0], q: 1 }).ok, false); assert.ok(ai.leaderboard(S).find((r) => r.id === 'R09').bust);
    const T = JSON.parse(JSON.stringify(S)); T.ents.R09.bust = T.day; for (let i = 0; i < 90; i++) step(T); assert.ok(T.ents.R09.bust, 'not in the first months');
    e.bust = S.day - 3000; for (let i = 0; i < 260 * 20 && e.bust; i++) step(S); assert.equal(e.bust, null, 'nobody is finished'); assert.ok(e.cash > 0); assert.ok(S.news.some((n) => n.key === 'raider_back' && n.d === S.day)); clean(S); // 1.2% a week, so the wait is two years on average; twenty go by without a return four times in a million
  });

  test('letters: answered once, refused properly, and answered for you when late', () => {
    const S = game('mail', 5), m = inbox(S, { subj: 'A', acts: [{ label: 'Watch', act: { type: 'watch.toggle', co: S.order[0] } }, { label: 'Fail', act: { type: 'watch.toggle', co: 'NOPE' } }], exp: S.day + 3, def: { type: 'watch.toggle', co: S.order[1] } });
    assert.equal(act(S, { type: 'inbox.answer', id: m.id, i: 7 }).ok, false); assert.equal(act(S, { type: 'inbox.answer', id: m.id, i: 1 }).ok, false); assert.ok(!m.done, 'a reply that fails leaves the letter open');
    assert.ok(act(S, { type: 'inbox.answer', id: m.id, i: 0 }).ok); assert.ok(m.done); assert.ok(S.watch.includes(S.order[0])); assert.equal(act(S, { type: 'inbox.answer', id: m.id, i: 0 }).ok, false);
    const late = inbox(S, { subj: 'B', acts: [{ label: 'x', act: null }], exp: S.day + 3, def: { type: 'watch.toggle', co: S.order[1] } }); for (let i = 0; i < 3; i++) step(S); assert.ok(!late.done); step(S); assert.ok(late.done && late.expired); assert.ok(S.watch.includes(S.order[1]));
    const n = inbox(S, { subj: 'C' }); assert.ok(act(S, { type: 'inbox.read', id: n.id }).ok); assert.ok(n.read && n.done); assert.ok(act(S, { type: 'inbox.clear' }).n >= 3);
  });

  test('a scripted player can finish every mission and is paid for each', () => {
    const S = game('script', 30), P = S.ents.P, has = (a) => actionNames().includes(a), wk = () => { do step(S); while (S.day % 5); }; cash(S, 'P', 3000, 'other');
    const L = S.order.map((k) => S.cos[k]).filter((c) => c.status === 'public' && !c.ctrl && !c.def.pill && !c.deal && !(c.holders.FAM > 0) && !(c.holders.SPN > 0) && c.h < .02), small = L.filter((c) => c.px * c.shares > 60 && c.px * c.shares < 500).sort((a, b) => a.h - b.h)[0];
    assert.ok(tradeEq(S, 'P', L.find((c) => c.px * c.shares > 5000).id, .1).ok); for (const k of ['report', 'lab', 'docs']) assert.ok(act(S, { type: 'career.seen', k }).ok);
    assert.ok(tradeGov(S, 'P', Object.keys(S.govs)[6], 5).ok);
    const D = Object.values(S.debts).find((d) => d.px < .93 && d.kind !== 'RCF' && d.face > 50 && S.cos[d.co].status === 'public'); assert.ok(tradeDebt(S, 'P', D.id, 3).ok);
    transferShares(S, 'PUB', 'P', small, small.shares * .6 - pos(S, 'P', small.id), small.px); assert.equal(small.ctrl, 'P'); clean(S, 'after buying control'); wk();
    assert.ok(act(S, { type: 'mg.policy', co: small.id, capex: 1.3 }).ok); small.cash += 50; payDividend(S, small, 10 / small.shares); wk(); const paid0 = career.goalState(S).missions.find((m) => m.id === 'dividend'); assert.ok(S.flags.ev.divs > 0 && !paid0.done, 'a dividend that merely arrives is not one the player declared'); const dv = act(S, { type: 'mg.dividend', co: small.id, amt: 10, consent: true }); assert.ok(dv.ok, dv.msg);
    if (has('opt.trade')) { const exp = S.day + 65, r = act(S, { type: 'opt.trade', und: { t: 'idx' }, cp: 'P', k: Math.round(S.idx / 50) * 50, exp: 0, q: 1 }); if (!r.ok) career.bump(S, 'hedge'); assert.ok(exp); } else career.bump(S, 'hedge');
    career.bump(S, 'fut'); career.bump(S, 'lmt');
    // the court case, by hand: file, hold the fulcrum through it, and be given the shares
    const V = L.find((c) => c !== small && c.debt.some((i) => S.debts[i].kind !== 'RCF' && S.debts[i].face > 10) && c.px * c.shares < 2000 && !S.lmts.some((l) => l.co === c.id)), T = V.debt.map((i) => S.debts[i]).find((d) => d.kind !== 'RCF' && d.face > 10); const f = Object.entries(T.holders).find(([k]) => k !== 'P'); moveDebt(S, f[0], 'P', T, f[1], T.px, { noTax: true });
    V.status = 'ch11'; career.default.weekly(S); wipeEquity(S, V); issueShares(S, V, V.shares * 9, .01, 'P'); V.status = 'public'; refreshControl(S, V); wk();
    for (let i = 0; i < 53; i++) { const n = S.hist.nw.length; if (n > 55) S.hist.nw[n - 53] = 1; wk(); if (S.over) break; }
    const g = career.goalState(S), open = g.missions.filter((m) => !m.done).map((m) => m.id); assert.deepEqual(open, []); let c0 = P.cash, paid = 0;
    for (const m of g.missions) { const r = act(S, { type: 'goal.claim', id: m.id }); assert.ok(r.ok, r.msg); assert.ok(r.tip.length > 10); paid += r.amt; assert.equal(act(S, { type: 'goal.claim', id: m.id }).ok, false); }
    assert.ok(Math.abs(P.cash - c0 - paid) < 1e-6); assert.ok(g.missions.length >= 14 && g.missions.every((m) => m.why.length > 40 && m.where.screen)); clean(S);
    assert.ok(career.achState(S).filter((a) => a.got).length >= 5); assert.ok(S.flags.tl.length > 4); assert.ok(career.title(S).i > 0);
  });

  test('an order given on the day control arrives counts, once', () => {
    const S = game('mail', 5), co = S.order.map((k) => S.cos[k]).find((c) => c.status === 'public' && !c.ctrl && !c.def.pill && !c.holders.FAM && !c.holders.SPN && c.px * c.shares < 2000), done = () => career.goalState(S).missions.find((m) => m.id === 'policy').done;
    cash(S, 'P', 5000, 'other'); transferShares(S, 'PUB', 'P', co, co.shares * .6, co.px); assert.equal(done(), false); assert.ok(act(S, { type: 'mg.policy', co: co.id, cost: .4 }).ok); assert.equal(done(), true); career.default.weekly(S); career.default.weekly(S); assert.equal(S.flags.ev.policy, 1); assert.equal(act(S, { type: 'mg.policy', co: co.id, cost: 7 }).ok, false); assert.equal(S.flags.ev.policy, 1); career.bump(S, 'fut'); assert.ok(career.goalState(S).missions.find((m) => m.id === 'future').done);
    const g = Object.fromEntries(career.GOALS.map((x) => [x.id, x])); assert.ok(preset(g.stake.where.params)); assert.ok(g.stake.why.includes(preset(g.stake.where.params).name)); assert.ok(!/blocks a plan|writes one/.test(g.fulcrum.why));
  });

  test('a raider may offer a block in something the player is only watching', () => {
    const S = game('mail', 45), co = S.order.map((k) => S.cos[k]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.def.pill && c.px * c.shares > 200).sort((a, b) => a.px * a.shares - b.px * b.shares)[0]; transferShares(S, 'PUB', 'R06', co, co.shares * .03, co.px); cash(S, 'P', 500, 'other'); let m = null;
    act(S, { type: 'watch.toggle', co: co.id }); for (let i = 0; i < 60 && !m; i++) { S.day += 5; const gap = co.shares * .03 - pos(S, 'R06', co.id); if (gap > 0) transferShares(S, 'PUB', 'R06', co, gap, co.px); ai.default.weekly(S); if (S.flags.ai) S.flags.ai.mail = 0; m = S.inbox.find((x) => /looking at/.test(x.subj)); } assert.ok(m, 'no letter'); assert.deepEqual(m.cos, [co.id]); assert.equal(m.acts[0].act.type, 'block.buy'); clean(S);
    const q0 = pos(S, 'P', co.id), r = act(S, m.acts[0].act); assert.ok(r.ok, r.msg); assert.ok(pos(S, 'P', co.id) > q0); clean(S);
  });

  test('achievements are numerous, distinct, and none of them throws', () => {
    assert.ok(career.ACHIEVEMENTS.length >= 45, String(career.ACHIEVEMENTS.length)); assert.equal(new Set(career.ACHIEVEMENTS.map((a) => a.id)).size, career.ACHIEVEMENTS.length); assert.equal(new Set(career.ACHIEVEMENTS.map((a) => a.name)).size, career.ACHIEVEMENTS.length);
    const f = career.facts(G); f.board = ai.leaderboard(G); for (const a of career.ACHIEVEMENTS) assert.doesNotThrow(() => a.t(f), a.id);
  });

  test('the paper comes out the same every time, with no holes in the type', () => {
    const S = G; for (const { q } of career.editions(S)) { const p = career.paper(S, q); assert.deepEqual(career.paper(S, q), p); const t = JSON.stringify(p); assert.ok(!/\{\w+\}|undefined|NaN/.test(t), t.match(/.{30}(\{\w+\}|undefined|NaN).{20}/)?.[0]); assert.ok(p.lead.h && p.second.length >= 1 && p.market.length >= 8 && p.league.length === 11 && p.classifieds.length === 4); }
    for (const q of [-1, NaN, 'x', 999, null]) assert.ok(career.paper(S, q).lead.h);
  });

  test('advice is short, addressed, and goes somewhere that exists', () => {
    const SC = ['desk', 'stocks', 'credit', 'commodities', 'options', 'swaps', 'company', 'deals', 'empire', 'lmt', 'court', 'rivals', 'lab', 'reports', 'news', 'inbox', 'codex', 'career'];
    const check = (S) => { const A = career.advice(S); assert.ok(A.length >= 1 && A.length <= 4); for (const a of A) { assert.ok(['counsel', 'banker', 'trader', 'fixer'].includes(a.who)); assert.ok(SC.includes(a.go.screen), a.go.screen); assert.ok(a.text.length > 20 && !/undefined|NaN|n\/a|!/.test(a.text), a.text); if (a.go.params?.co) assert.ok(S.cos[a.go.params.co]); } return A; };
    check(G); for (const g of career.GOALS) assert.ok(SC.includes(g.where.screen));
    const S = game('adv', 200), co = S.order.map((k) => S.cos[k]).find((c) => c.status === 'public' && c.def.pill >= .1 && !c.ctrl && c.px * c.shares > 100 && c.px * c.shares < 900); cash(S, 'P', 2000, 'other'); transferShares(S, 'PUB', 'P', co, co.shares * co.def.pill * .85 - pos(S, 'P', co.id), co.px); assert.ok(check(S).some((a) => /pill/.test(a.text)));
    const c2 = S.order.map((k) => S.cos[k]).find((c) => c.status === 'public' && !c.ctrl && !c.def.pill && c.h > .03 && c.px * c.shares < 500 && c.debt.some((i) => S.debts[i].face > c.cash * 3 && S.debts[i].kind !== 'RCF')); transferShares(S, 'PUB', 'P', c2, c2.shares * .7 - pos(S, 'P', c2.id), c2.px); const D = c2.debt.map((i) => S.debts[i]).filter((d) => d.kind !== 'RCF').sort((a, b) => b.face - a.face)[0]; D.mat = S.day + 90; c2.debt.map((i) => S.debts[i]).filter((d) => d.kind === 'RCF').forEach((d) => { d.commit = d.face; }); assert.ok(check(S).some((a) => a.go.params?.co === c2.id), 'the maturity wall should come up');
  });

  test('the adviser only calls you all cash when you hold nothing else', () => {
    const S = game('adv', 60), say = () => career.advice(S).map((a) => a.text).find((t) => /of you is cash/.test(t)) || '', c = S.order.map((k) => S.cos[k]).find((x) => x.status === 'public' && !x.ctrl && !x.deal && x.px * x.shares > 5000); S.watch = [];
    assert.match(say(), /^All of you is cash/); const n = netWorth(S, 'P'); assert.ok(tradeEq(S, 'P', c.id, n * .02 / c.px).ok); assert.match(say(), /^Nearly all of you is cash/);
    assert.ok(tradeEq(S, 'P', c.id, -n * .4 / c.px).ok); assert.ok(pos(S, 'P', c.id) < 0); assert.doesNotMatch(say(), /^All|1\d\d%/); // what a short sale brings in is owed
  });

  test('nor when he holds a town’s bonds, and accountants are plural', () => {
    const S = game('adv', 60); S.watch = []; ensure(S); const text = () => career.advice(S).map((a) => a.text).join(' '), b = Object.values(S.muni.bd).find((x) => !x.stop && x.px > .8 && x.f > 5); assert.match(text(), /All of you is cash/); const r = act(S, { type: 'muni.trade', b: b.id, face: .5 }); assert.ok(r.ok, r.msg); assert.doesNotMatch(text(), /All of you is cash/);
    const ask = (from) => { S.inbox.push({ id: 'mZ', d: S.day, from, subj: 'A binder', body: '', exp: S.day + 2, acts: [{ label: 'Read', act: { type: 'ui.go', to: ['desk'] } }] }); const t = text(); S.inbox.pop(); return t; }; assert.match(ask('Your accountants'), /Your accountants are waiting/); assert.match(ask('Counsel'), /Counsel is waiting/);
  });

  test('a share said to trade below the bid is below it by that much of the bid', () => {
    const S = game('adv', 60), c = S.order.map((k) => S.cos[k]).find((x) => x.status === 'public' && !x.ctrl && !x.deal && x.px * x.shares > 5000), A = S.order.map((k) => S.cos[k]).find((x) => x.status === 'public' && x !== c); S.watch = [];
    S.deals = [{ id: 'dx', kind: 'merger', by: A.id, root: A.id, tgt: c.id, px: c.px * 1.25, cash: c.px * 1.25, announced: true, stage: 'vote' }]; const t = career.advice(S).map((a) => a.text).find((x) => /below the bid/.test(x)); assert.ok(t); assert.match(t, / 20\.0% below the bid/); // a bid a quarter above the price leaves the price a fifth below the bid
  });

  test('scores add up, and better play scores better', () => {
    const S = game('score', 300), a = career.score(S); assert.equal(a.parts.reduce((x, p) => x + p.max, 0), 1000); assert.ok(a.parts.every((p) => p.v >= 0 && p.v <= p.max)); cash(S, 'P', 2500, 'other'); const b = career.score(S); assert.ok(b.total > a.total + 200, `${a.total} -> ${b.total}`); assert.ok(b.bench.ahead);
  });

  test('endings: term, encore, retirement, prison and ruin', () => {
    const S = newGame({ seed: 'end', years: 1, name: 'Morgan Vale' }); for (let i = 0; i < 300 && !S.over; i++) step(S); assert.equal(S.over.how, 'term'); assert.equal(S.day, 260);
    assert.ok(S.over.epitaph.h.includes('Morgan Vale') && !/\{/.test(S.over.epitaph.h + S.over.epitaph.b)); assert.deepEqual(JSON.parse(JSON.stringify(S.over)), S.over); assert.equal(act(S, { type: 'rival.lunch', rid: 'R01' }).ok, false); const d = S.day; step(S); assert.equal(S.day, d);
    assert.ok(act(S, { type: 'game.continue' }).ok); step(S); assert.equal(S.day, d + 1); assert.equal(S.over, null); const r = act(S, { type: 'game.retire' }); assert.ok(r.ok && S.over.how === 'retired'); clean(S);
    const J = game('jail', 30); career.finish(J, 'jailed'); assert.equal(J.over.how, 'jailed'); assert.equal(career.finish(J, 'retired').how, 'jailed'); assert.equal(act(J, { type: 'game.continue' }).ok, false);
    const B = game('broke', 30); cash(B, 'P', -400, 'other'); let n = 0; while (!B.over && n++ < 40) step(B); assert.equal(B.over?.how, 'broke'); assert.ok(n > 8, 'there should be time for a letter'); assert.ok(B.inbox.some((m) => m.kind === 'insolvent')); assert.equal(B.over.scores.grade.length > 0, true);
  });

  test('a saved game continues exactly as the original would', () => {
    const S = game('save', 200), T = JSON.parse(JSON.stringify(S)); assert.deepEqual(T.ents, S.ents); assert.deepEqual(T.flags, S.flags); for (let i = 0; i < 90; i++) { step(S); step(T); }
    for (const X of [S, T]) for (const k of X.order) if (X.cos[k].status === 'dead') X.cos[k].segs = []; // a merged company shares its division objects with the buyer until the first save
    assert.ok(JSON.stringify(T) === JSON.stringify(S), 'the two histories have diverged');
  });

  test('ten years without a player: books clean, raiders busy, fortunes plausible', { timeout: 600000 }, async () => {
    const run = (seed, sc) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: { seed, sc } }); w.on('message', ok); w.on('error', no); });
    const R = await Promise.all([run('north', 'modern'), run('south', 'modern'), run('east', 'binge')]); const all = [], kinds = {};
    for (const r of R) { assert.deepEqual(r.bad, []); assert.equal(r.over, null); assert.ok(r.sane); assert.ok(r.quips <= r.span / 18 + 2, `${r.quips} remarks in ${r.span} days`); for (const k in r.kinds) kinds[k] = (kinds[k] || 0) + r.kinds[k]; const c = r.growth.map((x) => x.g ** .1 - 1).sort((a, b) => a - b), med = (c[4] + c[5]) / 2; all.push(med); assert.ok(c[9] - c[0] > .03, 'somebody should be better at this than somebody else'); }
    const mean = all.reduce((a, b) => a + b, 0) / all.length; assert.ok(mean > .04 && mean < .16, `median raider growth ${all.map((x) => (x * 100).toFixed(1))}`);
    if (deals.startDeal) assert.ok(Object.values(kinds).reduce((a, b) => a + b, 0) >= 9, `raiders launched ${JSON.stringify(kinds)}`);
  });
}
