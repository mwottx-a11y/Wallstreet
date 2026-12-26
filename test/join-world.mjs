// One world, played in a process of its own, with some of the halves of the expansion left out: node test/join-world.mjs <none|priv> <scenario> <days> <how>. how: 'game' opens on newGame, 'start' after the year
// before. Prints a digest of every part of the public world, so that two of them can be laid side by side (join.test.mjs).
import { createHash } from 'node:crypto'; import { register, step } from '../js/engine/sim.js'; import { newGame } from '../js/engine/state.js'; import { startGame } from '../js/engine/prologue.js'; import { audit } from '../js/engine/ledger.js';
const [, , half, scenario, days, how] = process.argv, take = async (k) => (await import(`../js/engine/${k}.js`)).default, L = ['trade', 'derivs', 'deals', 'manage', 'legal', 'lmt', 'ch11', 'events', 'ai', 'career']; if (half !== 'none') L.push(half);
for (const k of L) register(await take(k));
const S = how === 'start' ? startGame({ seed: 'join', scenario, difficulty: 'partner' }) : newGame({ seed: 'join', scenario, difficulty: 'partner', years: 0 }), first = !S.pv; const bad = []; for (let i = 0; i < +days; i++) { step(S); if (S.day % 65 === 0) bad.push(...audit(S)); }
const priv = (id) => !!S.cos[id]?.pv, had = !!S.pv, letters = S.inbox.filter((m) => +m.id.slice(1) >= 5e6).length; // what the register may add, and nothing else
for (const i in S.debts) if (priv(S.debts[i].co)) delete S.debts[i]; for (const i of Object.keys(S.cos)) if (priv(i)) delete S.cos[i]; S.inbox = S.inbox.filter((m) => +m.id.slice(1) < 5e6); delete S.pv;
const out = {}; for (const k in S) out[k] = createHash('sha1').update(JSON.stringify(S[k])).digest('hex').slice(0, 12); console.log(JSON.stringify({ out, first, had, letters, bad: bad.slice(0, 5), nid: S.nid, rng: S.rng, idx: S.idx }));
