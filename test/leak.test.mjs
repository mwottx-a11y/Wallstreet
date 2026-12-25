// What nobody outside could know must not be readable off a screen. Two worlds are the same in everything public and differ in what is hidden: what companies the player
// does not run really earn (with the market's estimate left where it was), what is about to happen to them, how good their chief executives are, what rivals mean to do and
// would pay, what a court would really decide, and the generator every coming event is drawn from. Every page, tab, sheet and report is then read in both, every button that
// opens or changes a view is pressed, every preview is called, and the two readings have to agree to the letter. What the game sells is bought in both worlds, with the same
// answer. Each world is read in a thread of its own, so that nothing one page remembered can stand in for what the other would have said.
import test from 'node:test'; import assert from 'node:assert/strict'; import { Worker } from 'node:worker_threads'; import { world, twist } from './leak-world.mjs'; import { act } from '../js/engine/index.js'; import { capital, estEbitda, trueEbitda } from '../js/engine/valuation.js'; import { previewResearch } from '../js/engine/events.js';

let busy = 0; const line = [], turn = async (f) => { if (busy >= 4) await new Promise((r) => line.push(r)); busy++; try { return await f(); } finally { busy--; line.shift()?.(); } }; // four readers at a time
const read = (S, where) => turn(() => new Promise((done, fail) => { const w = new Worker(new URL('./leak-room.mjs', import.meta.url), { workerData: { S: JSON.stringify(S), where } }); w.on('message', (m) => { done(m); w.terminate(); }); w.on('error', fail); }));
const NUM = /(-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)/i, same = (a, b) => { // to the letter, but for the last bit of a long sum
  if (a === b) return true; const x = a.split(NUM), y = b.split(NUM); if (x.length !== y.length) return false; for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) { const p = +x[i], q = +y[i]; if (!(i & 1) || !/\.\d{5}|e/.test(x[i] + y[i]) || !(Math.abs(p - q) <= 1e-9 + 1e-6 * Math.max(Math.abs(p), Math.abs(q)))) return false; } return true; };
const apart = (a, b) => { let i = 0; while (i < a.length && a[i] === b[i]) i++; const cut = (s) => s.slice(Math.max(0, i - 90), i + 70).replace(/<\/?[a-z]*( class=[^ >]*)?>?/g, ' ').replace(/\s+/g, ' '); return `\n    ${cut(a)}\n    ${cut(b)}`; };
let made; const both = () => (made ||= (() => { const { S, where } = world(process.env.SEED ? { seeds: [process.env.SEED] } : {}); return { S, where, T: twist(S) }; })());
test('the twins are twins: one market, two truths', () => {
  const { S, T, where } = both(), L = S.order.filter((i) => S.cos[i].status === 'public' && S.cos[i].ctrl !== 'P'); let apart = 0, chiefs = 0; assert.ok(L.length > 200); assert.notEqual(S.rng, T.rng);
  for (const i of L) { const a = S.cos[i], b = T.cos[i], k = (x, y) => assert.ok(Math.abs(x - y) <= 1e-8 * Math.max(1, Math.abs(x)), `${i}: ${x} and ${y}`); k(estEbitda(a), estEbitda(b)); k(capital(S, a).EV, capital(T, b).EV); k(capital(S, a).V, capital(T, b).V); assert.equal(a.px, b.px); if (Math.abs(trueEbitda(a) / trueEbitda(b) - 1) > .05) apart++; if (Math.abs(a.ceo.skill - b.ceo.skill) > .05) chiefs++; }
  assert.ok(apart > L.length * .9 && chiefs > L.length * .9, `${apart} and ${chiefs} of ${L.length}`); const id = where.visit.find((i) => !S.flags.research[i] && previewResearch(S, { co: i }).ok), sold = [S, T].map((X) => { X = structuredClone(X); X.rng = 7; X.flags.evt.rot = {}; assert.ok(act(X, { type: 'research.buy', co: id }).ok); return X.flags.research[id].est; }); assert.ok(Math.abs(sold[0] / sold[1] - 1) > .04, 'and what the game sells is the difference between them');
});
const PARTS = (process.env.PART || 'pages,deals,lab,desks,sums').split(','), told = {}; const tell = (part) => { if (!told[part]) for (const p of PARTS) { const { S, T, where } = both(); (told[p] = Promise.all([read(S, { ...where, part: p }), read(T, { ...where, part: p })])).catch(() => 0); } return told[part]; };
for (const part of PARTS) test(`${part}: nothing hidden can be read off them`, async () => {
  const t0 = Date.now(), [a, b] = await tell(part), bad = [];
  const by = (l) => { const m = new Map(); for (const [k, v] of l) (m.get(k) || m.set(k, []).get(k)).push(v); return m; }, A = by(a), B = by(b);
  for (const [k, l] of A) { const m = B.get(k); if (!m || m.length !== l.length) bad.push(`${k} is to be had in one world and not in the other`); else l.forEach((x, i) => { if (!same(x, m[i])) bad.push(k + apart(x, m[i])); }); } for (const k of B.keys()) if (!A.has(k)) bad.push(`${k} is to be had in one world and not in the other`);
  if (process.env.LEAK) console.log(`${part}: ${a.length} readings, ${bad.length} differ, ${((Date.now() - t0) / 1000).toFixed(0)}s, ${a.reduce((s, x) => s + x[1].length, 0)} characters`);
  const broke = a.find((x) => x[0] === 'the round broke down'); assert.ok(!broke, broke?.[1]); assert.ok(a.length > 100, 'something was read'); const last = a.at(-1); assert.equal(last[0], 'the console'); assert.equal(last[1], '', 'and nothing broke while reading'); assert.deepEqual(bad.slice(0, +process.env.LEAK || 12), []);
});
