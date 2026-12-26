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
import muni from './muni.js';

for (const m of [trade, derivs, deals, manage, legal, lmt, ch11, events, ai, career, muni]) register(m); // muni last: its daily marks towns after everything that moves an employer

export { newGame, SCENARIOS, DIFFICULTY } from './state.js';
export { startGame, prologue } from './prologue.js';
export { step, act, actionNames } from './sim.js';
export { audit } from './ledger.js';
