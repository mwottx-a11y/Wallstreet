// The two halves of the expansion beside the game that was there before them, and beside each other (docs/EXPANSION.md, section 7). What the player reads of them together is in join-ui.test.mjs.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { newGame, step, act, audit } from '../js/engine/index.js'; import * as P from '../js/engine/priv.js'; import * as MU from '../js/engine/muni.js'; import { account, liquidate, netWorth } from '../js/engine/market.js'; import { groupOf, moveMuni } from '../js/engine/ledger.js'; import { unST } from '../js/engine/corp.js'; import { distress } from '../js/engine/company.js'; import { macroDaily, macroWeekly } from '../js/engine/macro.js'; import { H } from '../js/engine/hooks.js'; import { mkRng, rnd, pick } from '../js/engine/util.js'; import { disguise } from './leak-world.mjs';
import { ISSUERS, ISSUER } from '../js/data/munis.js'; import { PRIVATE } from '../js/data/private.js';
const one = fileURLToPath(new URL('./join-world.mjs', import.meta.url)), play = (...a) => new Promise((done, fail) => execFile(process.execPath, [one, ...a], (e, out) => (e ? fail(e) : done(JSON.parse(out))))), size = (x) => JSON.stringify(x).length, clone = (x) => JSON.parse(JSON.stringify(x)), near = (a, b, tol, why = '') => assert.ok(Math.abs(a - b) <= tol, `${why} ${a} and ${b}`);
const load = (f) => { const t = readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'); assert.match(t, /^CL1:/); return JSON.parse(gunzipSync(Buffer.from(t.slice(4), 'base64'))); };
const bare = (S) => { const T = structuredClone(S); for (const i in T.debts) if (T.cos[T.debts[i].co].pv) delete T.debts[i]; for (const i of Object.keys(T.cos)) if (T.cos[i].pv) delete T.cos[i]; delete T.pv; delete T.muni; return T; }; // the same world without the halves

// ---------- 1. the world does not move ----------
for (const [scenario, days, how] of [['modern', '400', 'game'], ['bust', '400', 'game'], ['binge', '400', 'game'], ['junk', '400', 'game'], ['bust', '130', 'start']]) test(`${scenario}, ${how === 'start' ? 'after the year before, ' : ''}${days} days: with the new halves and without them the same world, to the last figure`, async () => {
  const [a, b] = await Promise.all([play('none', scenario, days, how), play('both', scenario, days, how)]); assert.ok(a.first && b.first, 'nothing is opened before the first day'); assert.equal(a.had, ''); assert.equal(b.had, 'priv,muni'); assert.ok(b.letters >= 1); assert.deepEqual([a.bad, b.bad], [[], []]);
  assert.deepEqual(b.out, a.out); assert.deepEqual([b.nid, b.rng, b.idx], [a.nid, a.rng, a.idx]);
});
test('and the private half does not know whether the municipal one is there', async () => { const [a, b] = await Promise.all([play('priv', 'bust', '260', 'game'), play('both', 'bust', '260', 'game')]); assert.deepEqual(b.out, a.out); assert.equal(b.own[0], a.own[0]); assert.notEqual(b.own[1], a.own[1]); });
test('neither runs inside the other, and an error inside leaves both as they were', () => {
  const S = newGame({ seed: 'lent', years: 0 }); P.open(S); MU.ensure(S); const keep = () => [S.rng, S.nid, S.order, S.news, S.ents], a = keep(); assert.throws(() => P.within(S, () => MU.own(S, () => 1)), /private stream is in place/); assert.throws(() => MU.own(S, () => P.within(S, () => 1)), /municipal stream is in place/); keep().forEach((x, i) => assert.equal(x, a[i])); assert.equal(H.lent, null);
});

// ---------- 2. a career already under way ----------
// Each release leaves a save here for the next, made by tools/fixture.mjs with the code that was live: 84983d6 was the last before the expansion. The player in it owns a company he took over and one he started, is short
// of another, has a loan from his broker, a Treasury, claims in two chapter 11 cases, options, a future, swaps and orders working.
const FIXTURES = ['live-84983d6.txt'];
for (const f of FIXTURES) test(`${f}: opening the new markets moves no price and not a cent, and four more years add up`, () => {
  const S = load(f), e = S.ents.P, nw = netWorth(S, 'P'), a = account(S, 'P'), was = JSON.stringify(S), own = groupOf(S, 'P'); assert.ok(!S.pv && !S.muni && !e.port.muni); assert.deepEqual(audit(S), []);
  assert.ok(own.length > 1 && own.filter((i) => S.cos[i]?.status === 'private').length > 1); assert.ok(a.eqL > 100 && a.eqS < -10 && a.debt > 10 && a.gov > 10 && a.loan > 10); assert.ok(e.port.opt.length > 2 && e.port.fut.length && e.port.swp.length > 1 && S.orders.some((o) => o.eid === 'P')); assert.ok(S.cases.some((c) => !c.outcome && S.cos[c.co].debt.some((i) => e.port.debt[i])), 'and a claim in a case that is still open');
  P.open(S); MU.ensure(S); assert.equal(netWorth(S, 'P'), nw); const b = account(S, 'P'); for (const k in a) assert.equal(b[k], a[k], k); assert.deepEqual(audit(S), []); assert.equal(S.pv.order.length, 60); assert.equal(JSON.stringify(bare(S)), was); assert.deepEqual([S.pv.d0, S.muni.d0], [S.day, S.day]); const n = S.inbox.length;
  for (let i = 0; i < 1040; i++) { step(S); if (S.day % 5 === 0) assert.deepEqual(audit(S), [], `day ${S.day}`); } assert.ok(n <= S.inbox.length || S.inbox.length < 200); assert.ok(!S.inbox.some((m) => m.kind === 'private'), 'an old hand gets no letter: the desk tells him'); assert.equal(e.port.muni, undefined); assert.ok(S.pv.order.length > 45); assert.doesNotThrow(() => JSON.parse(JSON.stringify(S)));
});

// ---------- 3. numbers ----------
test('three years of random play: no number is given twice, by anybody, and the books balance', () => {
  const S = newGame({ seed: 'numbers', scenario: 'bust', difficulty: 'heir', years: 0 }), R = mkRng('numbers'), seen = new Map(), all = () => [['inbox', S.inbox, (m) => m.subj], ['news', S.news, (n) => n.key + n.d], ['private wire', S.pv?.wire || [], (n) => n.key + n.d], ['municipal wire', S.muni?.news || [], (n) => n.key + n.d]]; let did = 0;
  for (let i = 0; i < 780; i++) {
    step(S); if (S.over) S.over = null; const pub = S.order.filter((k) => S.cos[k].status === 'public'), c = S.cos[pick(R, pub)], held = Object.keys(S.ents.P.port.muni || {}), m = S.inbox.find((x) => !x.done && x.acts?.length), u = rnd(R), b = pick(R, Object.keys(S.muni.bd));
    const a = u < .3 ? { type: 'eq.trade', co: c.id, q: (rnd(R) - .4) * 20 / c.px } : u < .6 ? { type: 'muni.trade', b, face: MU.onOffer(S, S.muni.bd[b]) * rnd(R) * .5 } : u < .75 && held.length ? { type: 'muni.trade', b: held[0], face: -MU.held(S, S.muni.bd[held[0]]) * rnd(R) } : m && u < .95 ? { type: 'inbox.answer', id: m.id, i: Math.floor(rnd(R) * m.acts.length) } : null; if (a && !String(m?.acts?.[a.i]?.act?.type).startsWith('ui.') && act(S, a).ok) did++;
    for (const [where, L, say] of all()) for (const x of L) { const k = `${where}|${say(x)}`; if (seen.has(x.id)) assert.equal(k, seen.get(x.id), `${x.id} is two things`); else seen.set(x.id, k); } if (S.day % 5 === 0) assert.deepEqual(audit(S), [], `day ${S.day}`);
  }
  assert.ok(did > 300, `${did} things done`); const n = [0, 0, 0]; for (const k of seen.keys()) { const x = +k.slice(1); n[x >= 7e6 ? 2 : x >= 5e6 ? 1 : 0]++; } assert.ok(n.every((x) => x > 50), String(n));
});

// ---------- 4 and 6. private employers, and what their towns hear of them ----------
const EIGHT = { CRKIL: 'TOL', TTRSF: 'SAV', APPLG: 'HBG', DDRVR: 'FTC', CHPEL: 'ROC', QTACR: 'JCO', TMPRT: 'CLT', UMBRL: 'CHI' }, both = (seed, o = {}) => { const S = newGame({ seed, years: 0, difficulty: 'heir', ...o }); P.open(S); MU.ensure(S); return S; }, emp = (S, co) => S.muni.is[EIGHT[co]].emp.find((e) => e.co === co), prices = (S, is) => MU.bondsOf(S.muni, is).map((b) => b.px);
test('eight of the sixty have works in a town in the atlas, and are at home there', () => {
  const S = both('eight'), L = ISSUERS.flatMap((I) => I.emp.filter(([c]) => PRIVATE.some((x) => x.t === c)).map(([c]) => [c, I.id])); assert.deepEqual(Object.fromEntries(L), EIGHT); for (const I of ISSUERS) for (const [c] of I.emp) assert.ok(S.cos[c], `${c} of ${I.name} is no company`);
  for (const c in EIGHT) { const e = emp(S, c); assert.ok(e && e.a === 1 && e.o === 0 && !e.gone, c); assert.equal(PRIVATE.find((x) => x.t === c).hq.split(',')[1].trim(), ISSUER[EIGHT[c]].st); }
});
test('a secret of a private employer is not in its town’s prices, whichever way it goes, and to have known what is announced would not have paid for the dealer', () => {
  for (const [seed, scenario] of [['dark', 'modern'], ['dark', 'binge'], ['dark', 'junk'], ['dark', 'bust'], ['darker', 'bust'], ['darkest', 'bust']]) { const S = both(seed, { scenario }), was = clone(S.muni), T = clone(S); for (const id of T.pv.order) { const c = T.cos[id]; disguise(T, c, (c.hid || 0) + .13); for (const s of c.segs) s.rev *= .6; c.fat += .2; c.cash *= 2; c.lax = .2; } for (let i = 0; i < 2; i++) MU.mark(T); for (const k in was.bd) assert.equal(T.muni.bd[k].px, was.bd[k].px, k); for (const k in was.is) assert.equal(T.muni.is[k].s, was.is[k].s, k);
    for (const c in EIGHT) { const is = EIGHT[c], a = prices(S, is); S.cos[c].pv.hurt = { d: S.day, due: S.day + 40, why: 'missed', stage: 'offer' }; MU.mark(S); assert.deepEqual(prices(S, is), a, `${c}: talks are not a petition`); delete S.cos[c].pv.hurt;
      for (const b of MU.bondsOf(S.muni, is)) for (const f of [.05, 1, .03 * b.f, .1 * b.f]) { const U = clone(S), k = U.muni.bd[b.id]; moveMuni(U, 'ST', 'P', k, f, k.px); const c0 = U.ents.P.cash = 1000; assert.ok(MU.tradeMuni(U, { b: k.id, face: -f }).ok); U.cos[c].pv.hurt = { d: U.day, stage: 'court' }; MU.mark(U); assert.ok(k.px <= b.px && (c !== 'CRKIL' || k.px < b.px)); assert.ok(MU.tradeMuni(U, { b: k.id, face: f }).ok); assert.ok(U.ents.P.cash < c0, `${scenario}: sold ${f} of ${k.id} the day before ${c} filed, bought it back the day after, and was ${U.ents.P.cash - c0} better off`); delete U.cos[c].pv.hurt; MU.mark(U); near(k.px, b.px, 1e-5, c); } } }
});
test('taking one over, selling it and losing it: the town’s bonds do not jump by the change of name or owner', () => {
  const S = both('hands'), c = S.cos.CRKIL, a = prices(S, 'TOL'), e = emp(S, 'CRKIL'), same = (why) => { MU.mark(S); prices(S, 'TOL').forEach((p, i) => near(p, a[i], 1e-5, why)); }; c.ctrl = 'P'; same('he runs it'); assert.equal(e.o, 1); { const X = clone(S); X.cos.CRKIL.segs[0].rev *= .7; MU.mark(X); assert.ok(prices(X, 'TOL').every((p, i) => p < a[i]), 'and from then on it counts'); } c.ctrl = null; same('he does not');
  c.status = 'dead'; c.pv.gone = { how: 'sold', by: 'a competitor', d: S.day }; same('a competitor has it, and the works stay'); assert.equal(e.gone, 'private'); const U = both('hands'); U.cos.CRKIL.status = 'dead'; U.cos.CRKIL.pv.gone = { how: 'shut', d: U.day }; MU.mark(U); assert.ok(prices(U, 'TOL').every((p, i) => p < a[i]), 'closed is another matter'); assert.equal(emp(U, 'CRKIL').gone, 'closed');
});
test('ten years of all eight: nothing but a petition, the way out of one, and a closing is ever heard in the town', () => {
  let filed = 0, sold = 0, days = 0; const court = (S, c) => S.cos[c].pv.hurt?.stage === 'court'; for (let k = 0; k < 4; k++) { const S = both('life' + k, { scenario: k & 1 ? 'bust' : 'junk' }); // the weather, the register, and the marks
    for (let i = 0; i < 2600; i++) { S.day++; macroDaily(S); if (S.day % 5 === 0) macroWeekly(S); MU.mark(S); const was = {}; for (const c in EIGHT) was[c] = [prices(S, EIGHT[c]), court(S, c), S.cos[c].status]; if (i === 200 + k) P.within(S, () => { const c = S.cos.CRKIL; if (!c.pv.hurt && c.status !== 'dead') { for (const s of c.segs) s.mgn *= .3; distress(S, c, 'missed', 1); } }); P.default.daily(S); MU.mark(S); days++;
      for (const c in EIGHT) { const [a, w, st] = was[c], b = prices(S, EIGHT[c]), now = court(S, c); if (now && !w) { filed++; assert.ok(b.every((p, j) => p <= a[j] && (c !== 'CRKIL' || p < a[j])), `${c} filed`); } else if (w && !now) assert.ok(b.every((p, j) => p >= a[j]), `${c} is out`); else b.forEach((p, j) => near(p, a[j], 1e-12, `${c} on day ${S.day}`)); if (S.cos[c].status === 'dead' && st !== 'dead') sold++; } }
    for (const c in EIGHT) if (S.cos[c].status === 'dead') assert.equal(emp(S, c).gone, 'private'); assert.deepEqual(audit(S).filter((x) => /muni|TOL/.test(x)), []); }
  assert.ok(filed > 1 && sold > 4, `${filed} filed, ${sold} sold to a competitor`);
});
test('the repair of a company called ST leaves the scattered holders of every municipal bond where they were', () => {
  const S = both('clearing'), id = S.order.find((i) => S.cos[i].status === 'public' && !S.cos[i].ctrl), c = S.cos[id], re = (o) => { if (o && Object.hasOwn(o, id)) { o.ST = o[id]; delete o[id]; } }; re(S.cos); c.id = 'ST'; S.order = S.order.map((i) => (i === id ? 'ST' : i)); for (const i of c.debt) S.debts[i].co = 'ST'; for (const m of [S.ents, S.cos]) for (const k in m) re(m[k].port?.eq); for (const x of Object.values(S.muni.is)) for (const e of x.emp) if (e.co === id) e.co = 'ST';
  const was = JSON.stringify(S.muni.bd), pv = JSON.stringify(S.pv); unST(S); assert.equal(JSON.stringify(S.muni.bd), was); assert.equal(JSON.stringify(S.pv), pv); assert.ok(Object.values(S.muni.bd).every((b) => b.h.ST === b.f)); assert.deepEqual(audit(S), []);
});

// ---------- 5. his account ----------
// He can hold nothing private yet. When he can (step 2), a company and a loan of the register belong in this sum, and a forced sale has to leave the loan alone.
test('the account of somebody who holds a little of everything adds up by hand, and the broker sells the towns when he must', () => {
  const S = load(FIXTURES[0]), e = S.ents.P; P.open(S); MU.ensure(S); step(S); e.cash += 60; for (const [b, face] of [['GA2', 20], ['TOL2', 8], ['IL3', 6]]) assert.ok(act(S, { type: 'muni.trade', b, face }).ok, b); e.cash -= 70; const p = e.port, a = account(S, 'P'), sum = (o, f) => Object.keys(o).reduce((s, k) => s + f(k, o[k].q), 0), L = sum(p.eq, (k, q) => Math.max(0, q * S.cos[k].px)), s = sum(p.eq, (k, q) => Math.min(0, q * S.cos[k].px)), D = sum(p.debt, (k, q) => q * S.debts[k].px), G = sum(p.gov, (k, q) => q * S.govs[k].px), M = sum(p.muni, (k, q) => q * S.muni.bd[k].px);
  assert.ok(e.cash < 0 && s < 0 && D > 0 && G > 0 && M > 25); near(a.eqL, L, 1e-9); near(a.eqS, s, 1e-9); near(a.debt, D + a.accr, 1e-9); assert.ok(a.accr > 0); near(a.gov, G, 1e-9); near(a.muni, M, 1e-9); near(a.equity, e.cash + L + s + D + a.accr + G + M + a.deriv, 1e-9, 'equity'); near(a.nw, a.equity - a.tax, 1e-9);
  const dead = S.pv.order.length; for (let i = 0; i < 12; i++) step(S); assert.deepEqual(audit(S), []); e.cash -= account(S, 'P').excess + 40; assert.ok(account(S, 'P').excess < 0); liquidate(S, 'P', 1); assert.ok(Object.keys(e.port.muni).length < 3, 'some of the towns went'); assert.deepEqual(audit(S), []); assert.equal(S.pv.order.length, dead);
});

// ---------- 7. what it costs ----------
test('the day and the save grow by no more than they were allowed', () => {
  const S = load(FIXTURES[0]), T = structuredClone(S), a = size(S); T.flags.prologue = true; /* the way to keep the new halves shut */ P.open(S); MU.ensure(S); const b = size(S) / a, t = { S: [], T: [] }; assert.ok(b < 1.12, `the opening save is ${b.toFixed(3)} times as large`);
  for (let i = 0; i < 520; i++) for (const [k, X] of i & 1 ? [['S', S], ['T', T]] : [['T', T], ['S', S]]) { const t0 = performance.now(); step(X); t[k].push(performance.now() - t0); } const mid = (l) => l.sort((x, y) => x - y)[l.length >> 1], r = mid(t.S) / mid(t.T), g = size(S) / size(bare(S)); assert.ok(r < 1.25, `a day takes ${r.toFixed(2)} times as long`); assert.ok(g < 1.2, `the save is ${g.toFixed(3)} times as large`); if (process.env.SAY) console.log(`opening save x${b.toFixed(3)}, day x${r.toFixed(3)} (${mid(t.S).toFixed(1)} ms), save two years on x${g.toFixed(3)}, municipal part ${size(S.muni)}`);
});
