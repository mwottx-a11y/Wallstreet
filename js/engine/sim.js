// The clock. step(S) advances one trading day; act(S, a) is the single entry point for decisions.
import { DAYS_QTR, DAYS_YR, sig } from './util.js';
import { macroDaily, macroWeekly } from './macro.js';
import { opsWeekly, closeQuarter, distress, balloting, minCash, raiseEmergency, cashYield } from './company.js';
import { marketDaily, ordersDaily, carryDaily, marginDaily, settleTax, netWorth } from './market.js';
import { yld, carryOver } from './valuation.js';
import { H } from './hooks.js';
import { ent, controls, reduceDebt, drawDebt, debtsOf } from './ledger.js';
import { unST } from './corp.js';

// Feature modules register here (see engine/index.js). Each may export any of:
//   daily(S) weekly(S) quarterly(S) yearly(S)   and   actions: {name: {check?(S,a), run(S,a)}}
const mods = []; const ACTS = {};
export function register(m) { mods.push(m); for (const k in m.actions || {}) { if (ACTS[k]) throw new Error('duplicate action ' + k); ACTS[k] = m.actions[k]; } }
export const actionNames = () => Object.keys(ACTS);

export function step(S) {
  if (S.over) return S;
  S.day++;
  if (S.cos.ST) unST(S); // games in which a company took the ledger's own word for a ticker
  if (!S.flags.named) { S.flags.named = 1; for (const id in S.debts) { const D = S.debts[id]; if (D.kind === 'TL' && D.rank >= 40) D.name = D.name.replace(/^Second Lien Term Loan/, 'Unsecured Term Loan'); } for (const id of S.order) { const c = S.cos[id]; if (c.status !== 'dead') c.sent += carryOver(S, c); } } // games begun when any loan below the first lien was called a second lien, and every side line cost the same
  const wk = S.day % 5 === 0;
  macroDaily(S);
  if (wk) { macroWeekly(S); for (const id of S.order) if (S.cos[id].status !== 'dead') opsWeekly(S, S.cos[id]); }
  // results are published before the open, so the day's mark already contains the reaction
  const cy = cashYield(S) / DAYS_YR; // cash earns by the day, for companies as for people, so moving it about at quarter end earns nothing extra
  for (const id of [...S.order]) { const co = S.cos[id]; if (co.status !== 'dead' && co.cash > 0) co.ac.ci = (co.ac.ci ?? co.cash * cy * 5 * co.ac.wk) + co.cash * cy; if (co.status !== 'dead' && S.day % DAYS_QTR === co.rd) closeQuarter(S, co); if (co.status !== 'dead' && co.debt.length) maturityCheck(S, co); }
  marketDaily(S);
  ordersDaily(S);
  for (const m of mods) m.daily?.(S);
  if (wk) for (const m of mods) m.weekly?.(S);
  if (S.day % DAYS_QTR === 0) for (const m of mods) m.quarterly?.(S);
  for (const k in S.ents) { carryDaily(S, k); }
  marginDaily(S, 'P');
  if (S.day % DAYS_YR === 0) { for (const k in S.ents) if (['player', 'raider'].includes(S.ents[k].kind)) settleTax(S, k); for (const m of mods) m.yearly?.(S); }
  record(S);
  return S;
}
function maturityCheck(S, co) { if (co.status === 'ch11') return; for (const i of co.debt) { const D = S.debts[i]; if (D && D.mat <= S.day && D.kind !== 'RCF' && D.face > 0) { if (balloting(co)) distress(S, co, 'maturity'); else matured(S, co, D); return; } } }
function matured(S, co, D) {
  if (co.cash < D.face + minCash(co) * .5) { for (const R of debtsOf(S, co)) if (R.kind === 'RCF' && R.mat > S.day) drawDebt(S, R, D.face + minCash(co) - co.cash); if (co.cash < D.face) raiseEmergency(S, co, D.face - co.cash + minCash(co)); }
  if (co.cash >= D.face) reduceDebt(S, D, D.face, 1); else distress(S, co, 'maturity');
}
function record(S) {
  const h = S.hist, m = S.mac;
  S.ents.P.nwd = S.ents.P.nwd || []; const nw = netWorth(S, 'P'); S.ents.P.nwd.push(sig(nw, 5)); if (S.ents.P.nwd.length > 260) S.ents.P.nwd.shift();
  (S.idxd = S.idxd || []).push(sig(S.idx, 6)); if (S.idxd.length > 260) S.idxd.shift();
  for (const c in S.cmd) { const q = S.cmd[c]; q.pd.push(sig(q.px, 5)); if (q.pd.length > 196) q.pd.shift(); if (S.day % 5 === 4) { q.pw.push(sig(q.px, 4)); if (q.pw.length > 780) q.pw.shift(); } }
  if (S.day % 5 !== 4) return;
  const put = (k, v, n = 4) => { h[k].push(sig(v, n)); if (h[k].length > 1600) h[k].shift(); };
  h.d.push(S.day); if (h.d.length > 1600) h.d.shift(); put('idx', S.idx, 6); put('y3m', yld(S, .25)); put('y2', yld(S, 2)); put('y10', yld(S, 10)); put('y30', yld(S, 30)); put('vix', m.vix, 3); put('cr', m.cr, 3); put('infl', m.infl, 3); put('gdp', m.gdp, 3); put('short', m.short); put('nw', nw, 6);
  if (S.day % 65 === 64) for (const k in S.ents) if (S.ents[k].kind === 'raider') { S.ents[k].nw.push(sig(netWorth(S, k), 5)); }
}

// ---------- decisions ----------
// a = {type, as?: entity id (defaults to 'P'), ...params}. Returns {ok, msg, ...}.
export function act(S, a) {
  const A = ACTS[a.type]; if (!A) return { ok: false, msg: `Unknown action ${a.type}` };
  const as = a.as || 'P'; if (!ent(S, as)) return { ok: false, msg: 'Nobody by that name.' };
  if (!a.ai && as !== 'P' && !controls(S, 'P', as)) return { ok: false, msg: `You do not control ${ent(S, as).name}.` };
  if (S.over && !A.always) return { ok: false, msg: 'The game is over. The obituary has been filed.' };
  const c = A.check?.(S, { ...a, as }); if (c && c.ok === false) return c;
  const was = a.ai ? null : H.before?.(S), r = A.run(S, { ...a, as }) || { ok: true }; if (was) H.after?.(S, was); return r; // a contract is not paid for what its holder does to the price (derivs.js)
}
