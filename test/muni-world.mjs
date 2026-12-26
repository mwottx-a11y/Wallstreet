// One world to the same day, with the municipal market registered or without it, printed as a hash. A process of its own each, because modules register themselves for good.
// node test/muni-world.mjs with|without seed scenario days new|start
import { hash } from '../js/engine/util.js';
const [, , how, seed, scenario, days, via] = process.argv, sim = await import('../js/engine/sim.js'); let S;
for (const m of ['trade', 'derivs', 'deals', 'manage', 'legal', 'lmt', 'ch11', 'events', 'ai', 'career', ...(how === 'with' ? ['muni'] : [])]) sim.register((await import(`../js/engine/${m}.js`)).default);
if (via === 'start') S = (await import('../js/engine/prologue.js')).startGame({ seed, scenario, years: 0 }); else S = (await import('../js/engine/state.js')).newGame({ seed, scenario, years: 0 });
const first = 'muni' in S; for (let i = 0; i < +days; i++) sim.step(S); const had = !!S.muni; delete S.muni; S.inbox = S.inbox.filter((m) => +m.id.slice(1) < 5e6); /* a letter on the private counter is the one thing it may add (EXPANSION.md, section 7, test 1) */ console.log(JSON.stringify({ hash: hash(JSON.stringify(S)), len: JSON.stringify(S).length, nid: S.nid, rng: S.rng, first, had, port: 'muni' in S.ents.P.port }));
