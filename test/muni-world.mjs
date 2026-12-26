// One world to the same day, with the municipal market registered or without it, printed as a hash. A process of its own each, because modules register themselves for good.
// node test/muni-world.mjs with|without seed scenario days new|start
import { hash } from '../js/engine/util.js';
const [, , how, seed, scenario, days, via] = process.argv, sim = await import('../js/engine/sim.js'); let S;
if (how === 'with') await import('../js/engine/index.js'); else for (const m of ['trade', 'derivs', 'deals', 'manage', 'legal', 'lmt', 'ch11', 'events', 'ai', 'career']) sim.register((await import(`../js/engine/${m}.js`)).default);
if (via === 'start') S = (await import('../js/engine/prologue.js')).startGame({ seed, scenario, years: 0 }); else S = (await import('../js/engine/state.js')).newGame({ seed, scenario, years: 0 });
const first = 'muni' in S; for (let i = 0; i < +days; i++) sim.step(S); const had = !!S.muni; delete S.muni; console.log(JSON.stringify({ hash: hash(JSON.stringify(S)), len: JSON.stringify(S).length, nid: S.nid, rng: S.rng, first, had, port: 'muni' in S.ents.P.port }));
