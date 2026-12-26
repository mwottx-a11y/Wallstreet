// The halves of the expansion beside the game that was there before them (docs/EXPANSION.md, section 7). The private half began this file; the municipal one adds its own.
import test from 'node:test'; import assert from 'node:assert/strict'; import { execFile } from 'node:child_process'; import { fileURLToPath } from 'node:url'; import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib';
import { step, audit } from '../js/engine/index.js'; import { open } from '../js/engine/priv.js'; import { account, netWorth } from '../js/engine/market.js'; import { groupOf } from '../js/engine/ledger.js';
const one = fileURLToPath(new URL('./join-world.mjs', import.meta.url)), play = (...a) => new Promise((done, fail) => execFile(process.execPath, [one, ...a], (e, out) => (e ? fail(e) : done(JSON.parse(out))))), size = (x) => JSON.stringify(x).length;
const load = (f) => { const t = readFileSync(new URL(`./fixtures/${f}`, import.meta.url), 'utf8'); assert.match(t, /^CL1:/); return JSON.parse(gunzipSync(Buffer.from(t.slice(4), 'base64'))); };

// ---------- 1. the world does not move ----------
for (const [scenario, days, how] of [['modern', '400', 'game'], ['bust', '400', 'game'], ['binge', '400', 'game'], ['junk', '400', 'game'], ['bust', '130', 'start']]) test(`${scenario}, ${how === 'start' ? 'after the year before, ' : ''}${days} days: with the new halves and without them the same world, to the last figure`, async () => {
  const [a, b] = await Promise.all([play('none', scenario, days, how), play('priv', scenario, days, how)]); assert.ok(a.first && b.first, 'nothing is opened before the first day'); assert.ok(!a.had && b.had); assert.ok(b.letters >= 1); assert.deepEqual([a.bad, b.bad], [[], []]);
  assert.deepEqual(b.out, a.out); assert.deepEqual([b.nid, b.rng, b.idx], [a.nid, a.rng, a.idx]);
});

// ---------- 2. a career already under way ----------
// Each release leaves a save here for the next: live-84983d6 was made by the last one before the expansion. The player in it runs a company, is short of another, holds a loan and has an order working.
const FIXTURES = ['live-84983d6.txt'];
for (const f of FIXTURES) test(`${f}: opening the new markets moves no price and not a cent, and four more years add up`, () => {
  const S = load(f), nw = netWorth(S, 'P'), a = account(S, 'P'), was = JSON.stringify(S), own = groupOf(S, 'P'); assert.equal(S.pv, undefined); assert.ok(own.length > 0 && Object.keys(S.ents.P.port.eq).length > 2); open(S);
  assert.equal(netWorth(S, 'P'), nw); assert.deepEqual(account(S, 'P'), a); assert.deepEqual(audit(S), []); assert.equal(S.pv.order.length, 60); const T = structuredClone(S); for (const i in T.debts) if (T.cos[T.debts[i].co].pv) delete T.debts[i]; for (const i of Object.keys(T.cos)) if (T.cos[i].pv) delete T.cos[i]; delete T.pv; assert.equal(JSON.stringify(T), was);
  assert.equal(S.inbox.length, T.inbox.length); for (let i = 0; i < 1040; i++) { step(S); if (S.day % 5 === 0) assert.deepEqual(audit(S), [], `day ${S.day}`); } assert.ok(!S.inbox.some((m) => m.kind === 'private'), 'an old hand gets no letter: the desk tells him'); assert.ok(S.pv.order.length > 45); assert.doesNotThrow(() => JSON.parse(JSON.stringify(S)));
});

// ---------- 7. what it costs ----------
test('the day and the save grow by no more than they were allowed', () => {
  const S = load(FIXTURES[0]), T = structuredClone(S), a = size(S); T.flags.prologue = true; /* the way to keep the new halves shut */ open(S); const b = size(S) / a, t = { S: [], T: [] }; assert.ok(b < 1.12, `the opening save is ${b.toFixed(3)} times as large`);
  for (let i = 0; i < 260; i++) for (const [k, X] of i & 1 ? [['S', S], ['T', T]] : [['T', T], ['S', S]]) { const t0 = performance.now(); step(X); t[k].push(performance.now() - t0); } const mid = (l) => l.sort((x, y) => x - y)[l.length >> 1], r = mid(t.S) / mid(t.T); assert.ok(r < 1.25, `a day takes ${r.toFixed(2)} times as long`); assert.ok(size(S) / size(T) < 1.2, `the save is ${(size(S) / size(T)).toFixed(3)} times as large`); if (process.env.SAY) console.log(`opening save x${b.toFixed(3)}, day x${r.toFixed(3)}, save a year on x${(size(S) / size(T)).toFixed(3)}`);
});
