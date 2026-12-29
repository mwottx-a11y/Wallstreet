// The complete engine: core plus every feature module, registered in a fixed order.
import { register } from './sim.js';
import trade from './trade.js';
import derivs from './derivs.js';
import deals from './deals.js';
import manage from './manage.js';
import legal from './legal.js';
import lmt from './lmt.js';
import ch11 from './ch11.js';
import events from './events.js';
import ai from './ai.js';
import career from './career.js';
import priv, { noMarket } from './priv.js';
import muni from './muni.js';
import inside from './inside.js';

// Nothing that is done in a market can be done to a company that has none: one gate, in front of every action (priv.js).
const gated = (m) => ({ ...m, actions: Object.fromEntries(Object.entries(m.actions || {}).map(([k, A]) => [k, { ...A, check: (S, a) => noMarket(S, a) || A.check?.(S, a) }])) });
for (const m of [trade, derivs, deals, manage, legal, lmt, ch11, events, ai, career, priv, inside, muni]) register(gated(m)); // priv after ch11, whose onDistress it wraps. muni last: its daily marks towns after everything that moves an employer

export { newGame, SCENARIOS, DIFFICULTY } from './state.js';
export { startGame, prologue } from './prologue.js';
export { step, act, actionNames } from './sim.js';
export { audit } from './ledger.js';
