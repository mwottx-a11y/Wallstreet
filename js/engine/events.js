// Things that happen. Company events, industry shocks, geopolitics, the IPO calendar, the removal of
// shells nobody will miss, and the market in information about all of it.
//
// Every event moves a cause (revenue, margin, quality, growth, liabilities, cash, sentiment) and
// then reprices, so the headline and the tape always agree and nobody can trade yesterday's price on
// today's news. State lives in S.flags.evt; purchased information in S.flags.research and S.flags.tips.
import { IND, IND_IDS, CMD } from '../data/industries.js';
import { HEADLINES } from '../data/newsdesk.js';
import { rnd, rndn, rrange, rint, chance, pick, pickW, shuffle, clamp, sig, sum, money, pct, spct, num, px as fpx, fmtDate, DAYS_YR, DAYS_QTR } from './util.js';
import { H } from './hooks.js';
import { news, inbox, fillTpl } from './news.js';
import { ent, cash, moveShares, addDebt, reduceDebt, debtsOf, totalDebt, publicFloat, refreshControl, cashOutEquity, groupStake, seated } from './ledger.js';
import { capital, equityValue, hazard, repriceDebt, trueEbitda, estEbitda, coRev, segEV } from './valuation.js';
import { newCeo, newSeg, makeCompany, genDocs, assignLenders, setCoupons } from './state.js';
import { minCash } from './company.js';
import { vixOf } from './macro.js';
import { buyingPower, netWorth } from './market.js';
import { newTicker, settleNew, absorb, killCompany } from './corp.js';
import * as Legal from './legal.js';
import * as Inside from './inside.js';
import * as Deals from './deals.js';

const evt = (S) => (S.flags.evt ||= { last: {}, strikes: {}, fx: [], rot: {}, vac: {}, prov: {}, tiny: {}, pipe: [], ask: {}, sig: {}, ind: {}, fill: [], offers: {}, trials: {}, letter: 0 });
const mcap = (co) => co.px * co.shares;
const cityOf = (co) => co.hq.split(',')[0];
const mine = (co) => co.ctrl === 'P';
const coOf = (S, id) => (typeof id === 'string' && Object.hasOwn(S.cos, id) ? S.cos[id] : null);
const finite = (x) => typeof x === 'number' && isFinite(x);
const nextReport = (S, co) => S.day + (((co.rd - S.day) % DAYS_QTR + DAYS_QTR) % DAYS_QTR || DAYS_QTR);

// ---------- repricing ----------
// What a share would be marked at with the company as it stands, or as a copy of it would stand. Pure.
export function quotePx(S, co, k = capital(S, co), bare = false) { let p = Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015) / co.shares * Math.exp(co.flow); if (H.dealPx && !bare) p = H.dealPx(S, co, p); return p; } // bare: without the offer that is open for it
// Mark companies to their changed fundamentals now, without noise, and carry the move into the index
// and today's last print. Idempotent: calling it when nothing changed changes nothing.
export function reprice(S, ids) {
  let M = 0, dV = 0; for (const id of S.order) { const c = S.cos[id]; if (c.status === 'public') M += mcap(c); }
  for (const id of ids) {
    const co = S.cos[id]; if (!co || co.status === 'dead' || co.status === 'ch11' || !(co.shares > 0)) continue;
    const k = capital(S, co), was = co.px; co.ev = k.EV; co.v = k.V; co.h = hazard(S, k.V, k.D, k.vol, co.liq);
    const p = quotePx(S, co, k); if (!isFinite(p)) continue; co.px = Math.max(.01, p); if (co.status === 'public') dV += (co.px - was) * co.shares;
    if (co.pd.length) co.pd[co.pd.length - 1] = sig(co.px, 5); if (S.day % 5 === 4 && co.pw.length) co.pw[co.pw.length - 1] = sig(co.px, 4);
    repriceDebt(S, co, k);
  }
  if (M > 0 && dV) { const r = dV / M; S.idx *= 1 + r; S.idxR = (1 + (S.idxR || 0)) * (1 + r) - 1; }
}
const everyone = (S) => S.order.filter((id) => S.cos[id].status !== 'dead');

// ---------- company events ----------
// One-off costs: some cash now, the rest a provision (inside otherL) paid down over later quarters.
function charge(S, co, amt, now = .3) {
  if (!(amt > 0)) return; const c = Math.min(amt * now, Math.max(0, co.cash - minCash(co))), P = evt(S).prov;
  cash(S, co.id, -c, 'other'); co.otherL += amt - c; P[co.id] = (P[co.id] || 0) + amt - c; co.qx.one -= amt;
}
// Permanent and temporary damage to a division. rev and mgn are fractions of revenue and of normal margin.
function hit(seg, { rev = 0, mgn = 0, q = 0, g = 0 }) { seg.rev *= 1 + rev; seg.mgn = clamp(seg.mgn + mgn * IND[seg.ind].mgn, -.5, .82); seg.q = clamp(seg.q + q, .03, .98); seg.g = clamp(seg.g + g, -.15, .2); }
const heal = (S, co, seg, rev, weeks = 26) => { if (rev > 0) evt(S).fx.push({ co: co.id, seg: seg.id, left: rev, n: weeks }); }; // lost sales that come back

// w: propensity by industry ('*' = everyone else). run(S, co, seg, x) with x = severity x size factor.
const EVENTS = {
  recall: { base: .9, w: { AUTO: 2.2, FOOD: 1.7, HOUS: 1.3, MEDD: 1.5, PHRM: .8, REST: 1.2, MACH: .7, AERO: .7, APPR: .5, AGRI: .9, RETL: .4 }, run(S, co, seg, x) {
    const amt = sig(seg.rev * rrange(S, .015, .04) * x, 2); if (mine(co)) return ask(S, co, seg, 'recall', { amt });
    charge(S, co, amt); hit(seg, { rev: -.02 * x, q: -.025 * x }); return { amt: money(amt) }; } },
  breakthrough: { base: .75, w: { SOFT: 1.6, SEMI: 1.7, BIOT: 1.5, PHRM: 1, MEDD: 1.4, CHEM: 1.1, MACH: .9, AERO: .9, INET: 1.4, TELE: .5, AGRI: .8, OILG: .6, AUTO: .7, MINE: .4, PACK: .4 }, run(S, co, seg, x) {
    hit(seg, { q: .035 * x, g: .016 * x, rev: .005 * x }); return { ind: IND[seg.ind].name.toLowerCase() }; } },
  trial_win: { base: 0, w: { BIOT: 2.4, PHRM: .8, MEDD: .15 }, run(S, co, seg, x) { const w = seg.rev / coRev(co); hit(seg, { g: .040 * x, q: .05 * x }); co.sent += .10 * x * w; return {}; } },
  trial_fail: { base: 0, w: { BIOT: 2.4, PHRM: .8, MEDD: .15 }, run(S, co, seg, x) { const w = seg.rev / coRev(co); hit(seg, { g: -.042 * x, q: -.05 * x }); co.sent -= .11 * x * w; return {}; } },
  strike: { base: .8, w: { AIRL: 1.8, AUTO: 1.8, MACH: 1.3, MINE: 1.4, TRAN: 1.6, HOSP: 1, PACK: 1, CHEM: .8, FOOD: .8, AERO: 1.2, LEIS: .9, TELE: .6, MDIA: .7, RETL: .6, BLDG: .6, AGRI: .5 }, run(S, co, seg, x) {
    const E = evt(S); if (E.strikes[co.id]) return null; const lost = seg.rev * .02 * x; seg.rev -= lost; hit(seg, { mgn: -.045 * x });
    E.strikes[co.id] = { d: S.day, end: S.day + rint(S, 12, 65), seg: seg.id, lost, x: sig(x, 3), raise: sig(rrange(S, .03, .085), 2) };
    if (mine(co)) ask(S, co, seg, 'strike', { raise: E.strikes[co.id].raise }); return { city: cityOf(co) }; } },
  hack: { base: .6, w: { '*': .35, BANK: 1.2, INSR: 1, BRKR: 1, RETL: 1.2, HOSP: 1.3, SOFT: 1.2, INET: 1.4, TELE: 1.1, UTIL: .7, LEIS: .9 }, run(S, co, seg, x) {
    const amt = sig(Math.max(.3, seg.rev * rrange(S, .004, .014) * x), 2); charge(S, co, amt, .6); hit(seg, { q: -.012 * x }); co.sent -= .01 * x; return { amt: money(amt) }; } },
  contract_win: { base: 1.6, w: { AERO: 2.2, MACH: 1.5, SOFT: 1.4, SEMI: 1.3, TRAN: 1.1, TELE: .7, MEDD: 1, BLDG: 1.1, CHEM: .8, PACK: .9, AUTO: 1.1, HOSP: .6, OILG: .5, PIPE: .8, MINE: .6, UTIL: .5, MDIA: .8, INET: .6, AGRI: .7, FOOD: .5 }, run(S, co, seg, x) {
    const add = seg.rev * rrange(S, .015, .038) * x; hit(seg, { rev: add / seg.rev, g: .004 * x }); return { amt: money(sig(add * rint(S, 4, 7), 2)) }; } },
  plant_fire: { base: .6, w: { CHEM: 2, PIPE: 1.8, MINE: 1.5, PACK: 1.5, FOOD: 1.1, AUTO: 1, MACH: 1, SEMI: .8, AERO: .8, AGRI: 1.2, OILG: 1.1, UTIL: .9, HOUS: .8, BLDG: .8, APPR: .4 }, run(S, co, seg, x) {
    const dmg = sig(Math.min(co.ppe * .25, seg.rev * rrange(S, .02, .055) * x), 2), lost = seg.rev * .026 * x; charge(S, co, dmg * .4, .5); // the insurer pays for 60% of the rebuilding and this is the rest, so the plant keeps its book value
    seg.rev -= lost; hit(seg, { mgn: -.025 * x }); heal(S, co, seg, lost * .85); return { amt: money(Math.max(dmg, .1)), city: cityOf(co) }; } },
  lawsuit: { base: .9, w: { '*': .8, PHRM: 1.6, CHEM: 1.4, MEDD: 1.4, HOSP: 1.3, BANK: 1.2, INSR: 1.1, TELE: 1, INET: 1.3, HOUS: 1.1, OILG: 1 }, run(S, co, seg, x) {
    const amt = sig(Math.max(1, Math.min(seg.rev * rrange(S, .025, .10) * x, mcap(co) * .4)), 2), who = pick(S, ['former partners', 'a class of customers', 'a supplier', 'two states and a county', 'a competitor with a patent']);
    const Who = who[0].toUpperCase() + who.slice(1), s = Legal.fileSuit?.(S, { kind: 'claim', plf: 'PUB', who: Who, dft: co.id, amt, merit: rrange(S, .2, .55), days: rint(S, 200, 620), title: `${Who} v. ${co.name}`, loud: true }); return s ? { done: true } : null; } },
  ceo_out: { base: .9, w: { '*': 1 }, run(S, co, seg, x) {
    const old = co.ceo; if (old.interim || S.day - (old.since ?? -999) < 260) return null; vacate(S, co, x); return { ceo: old.name, facts: { fired: false, interim: true } }; } },
  takeover_rumor: { base: 1.1, w: { '*': 1 }, ok: (S, co) => !co.deal && !co.ctrl && mcap(co) > 60 && mcap(co) < 60000, run(S, co, seg, x) {
    const near = Object.keys(co.holders).some((k) => S.ents[k]?.kind === 'raider' && groupStake(S, k, co) > .03); co.flow += rrange(S, .035, .085) * x * (near ? 1.4 : 1); return { near }; } },
  guidance_up: { base: 0, w: { '*': 1 }, run: (S, co, seg, x) => guide(S, co, seg, x, 1) },
  guidance_down: { base: 0, w: { '*': 1 }, run: (S, co, seg, x) => guide(S, co, seg, x, -1) },
  fraud: { base: 0, w: { '*': 1 }, run(S, co, seg, x) {
    const E = evt(S), R = E.rot[co.id], y = R?.x ?? clamp(.22 + .16 * x, .2, .6), { hole, overs } = faked(co, y); delete E.rot[co.id]; if (hole > 0) cash(S, co.id, -hole, 'other'); co.qx.one -= hole;
    for (const s of co.segs) hit(s, unfake(y)); co.sent -= .08; const old = co.ceo.name; if (!(R?.told && (co.ceo.since ?? -999) > R.d && mine(co))) vacate(S, co, 1); // the man he hired since had nothing to do with it
    const amt = money(sig(hole + overs, 2)); return { ceo: old, amt, fraud: y, ...(R?.own ? { hl: `${co.name} says its own accounts were false`, body: `${R.own === 'board' ? 'The board' : 'The new owner'} found ${amt} that was not there and published it before anybody else could. Prior-year statements should no longer be relied upon. Analysts asked who had known, and were given a date.` } : {}) }; } },
  strike_end: { base: 0, w: {}, run(S, co) {
    const E = evt(S), k = E.strikes[co.id]; if (!k) return null; delete E.strikes[co.id]; const seg = co.segs.find((s) => s.id === k.seg) || co.segs[0];
    heal(S, co, seg, k.lost * .85, 16); hit(seg, { q: -k.raise * .22 }); return { pct: pct(k.raise) }; } },
  ceo_in: { base: 0, w: {}, run(S, co) { const was = co.ceo; delete evt(S).vac[co.id]; co.ceo = newCeo(S); co.ceo.since = S.day; co.sent += co.ceo.skill * .012; return { ceo: co.ceo.name, facts: { interim: !!was.interim, cutter: co.ceo.cost >= .6 } }; } },
};
const faked = (co, y) => ({ hole: sig(Math.max(0, co.cash - minCash(co)) * y * .6, 3), overs: coRev(co) * y * .15 }), unfake = (y) => ({ rev: -y * .22, mgn: -y * .55, q: -.10 * y / .4 });
// The company as it will be when that is out, on a copy, and as a finished trial will leave it: for whoever has been told. trialed takes the division most likely to be the one.
export function restated(S, co, y) { const { hole, overs } = faked(co, y), c = { ...co, cash: co.cash - hole, qx: { ...co.qx, one: co.qx.one - hole }, sent: co.sent - .08 - .014 * (.6 + co.ceo.skill), segs: co.segs.map((s) => ({ ...s })) }; for (const s of c.segs) hit(s, unfake(y)); return { co: c, hole, overs }; }
export function trialed(co, t) {
  const c = { ...co, segs: co.segs.map((s) => ({ ...s })) }, W = EVENTS.trial_win.w, seg = c.segs.filter((s) => W[s.ind]).sort((a, b) => W[b.ind] * b.rev - W[a.ind] * a.rev)[0]; if (!seg) return c; const x = t.sev * sizeF(co), w = seg.rev / coRev(co); hit(seg, t.win ? { g: .040 * x, q: .05 * x } : { g: -.042 * x, q: -.05 * x }); c.sent += (t.win ? .10 : -.11) * x * w; return c;
}
// The same in a company that nobody outside owns: the books are put right, and there is neither a headline nor a class to sue.
export function ownUp(S, id) { const co = coOf(S, id); if (!co || !evt(S).rot[id]) return; EVENTS.fraud.run(S, co); evt(S).last[id] = S.day; reprice(S, [id]); Legal.newsBreak(S, id, 'books'); }
const BASE_KEYS = Object.keys(EVENTS).filter((k) => EVENTS[k].base > 0);
const affinity = (co, key) => { const W = EVENTS[key].w, R = coRev(co) || 1; let a = 0; for (const s of co.segs) a += (W[s.ind] ?? W['*'] ?? 0) * s.rev / R; return a; };
const sizeF = (co) => clamp(1.3 - .28 * Math.log10(Math.max(coRev(co), 30) / 300), .4, 1.45); // one factory matters less to a company with forty

function vacate(S, co, x) { // an interim sits in the chair until a search concludes
  const good = co.ceo.skill; co.ceo = { ...newCeo(S), trait: 'caretaker', skill: 0, cost: 0, grow: 0, loyal: .5, since: S.day, interim: true }; co.sent -= .014 * x * (.6 + good);
  evt(S).vac[co.id] = { d: S.day, due: S.day + rint(S, 25, 85) };
  if (mine(co)) inbox(S, { from: `The board of ${co.name}`, subj: 'The chair is empty', body: `${co.ceo.name} is minding the company in the interim, and has asked not to be asked anything difficult. You may run a search yourself. Otherwise the board will hire someone it has heard of, in about four months.`, acts: [{ label: 'Open a search', act: { type: 'mg.ceo', co: co.id } }], exp: S.day + 85, def: null, kind: 'event', cos: [co.id], pause: false });
}
function guide(S, co, seg, x, dir) { // guidance is mostly the release of what management already knew
  let r = 0; if (Math.sign(co.hid) === dir && Math.abs(co.hid) > .012) { r = co.hid * rrange(S, .5, .8); co.hid -= r; } else { r = dir * .02 * x; hit(seg, { g: dir * .004 * x, mgn: dir * .02 * x }); }
  co.sent += dir * .008 * x; return { pct: pct(Math.max(.01, Math.abs(Math.exp(r) - 1)), 0) };
}
const NEWS = { guidance_up: 'earn', guidance_down: 'earn', fraud: 'books', trial_win: 'trial', trial_fail: 'trial' }; // which of the things an insider may have traded on is out now (legal.js newsBreak)
// Apply an event to a company. `key` optional (otherwise drawn by industry). Returns
// {key, co, sev, move} or null if it does not apply. Safe with ids or objects.
export function companyEvent(S, c, key = null, sev = null) {
  const co = typeof c === 'string' ? coOf(S, c) : c; if (!co || co.status === 'dead' || co.status === 'ch11' || (key && !Object.hasOwn(EVENTS, key))) return null;
  key ||= pickW(S, BASE_KEYS, (k) => (EVENTS[k].ok && !EVENTS[k].ok(S, co) ? 0 : EVENTS[k].base * affinity(co, k))); if (!key) return null;
  const T = EVENTS[key], u = rnd(S), s = finite(sev) ? clamp(sev, .1, 3) : .4 + 1.1 * u * u, x = s * sizeF(co); if (T.ok && !T.ok(S, co)) return null;
  const segs = co.segs.filter((g) => T.w[g.ind] || T.w['*']), seg = pickW(S, segs.length ? segs : co.segs, (g) => (T.w[g.ind] ?? T.w['*'] ?? 1) * g.rev) || co.segs[0], p0 = co.px, said = key === 'fraud' ? Inside.blame(S, co.id, evt(S).rot[co.id]) : null; if (key === 'fraud' && evt(S).rot[co.id]?.told) Deals.soured(S, co); // whoever was buying it from a man who knew does not go on
  const tok = T.run(S, co, seg, x); if (!tok) return null;
  evt(S).last[co.id] = S.day; reprice(S, [co.id]); const move = co.px / p0 - 1, cap = mcap(co);
  if (!tok.done) news(S, key, { co: co.name, t: co.id, ceo: co.ceo.name, pct: pct(Math.abs(move), 0), px: fpx(co.px), city: cityOf(co), ...tok }, { cos: [co.id], imp: key === 'fraud' ? (cap > 2000 || mine(co) ? 3 : 2) : ['ceo_in', 'strike_end'].includes(key) && !mine(co) ? (cap > 15000 ? 1 : 0) : cap > 15000 || mine(co) || S.watch.includes(co.id) ? 2 : 1, facts: tok.facts, ...(tok.hl ? { hl: tok.hl, body: tok.body } : {}) });
  if (NEWS[key]) Legal.newsBreak?.(S, co.id, NEWS[key]);
  if (key === 'fraud') { // the class action writes itself
    const amt = Math.max(2, p0 * co.shares * Math.max(0, -move) * rrange(S, .12, .3)) * said.amt, q = { kind: 'class', plf: 'PUB', amt, merit: Math.min(.95, rrange(S, .6, .85) * said.merit), days: rint(S, 220, 480) };
    Legal.fileSuit?.(S, { ...q, dft: co.id, title: `In re ${co.name} Accounting Litigation` }); // milder if the company said it first, heavier if somebody had been told and kept it (inside.js blame)
    if (said.him) Legal.fileSuit?.(S, { ...q, dft: 'P', co: co.id, amt: Math.min(amt * said.him, Math.max(1, netWorth(S, 'P') * .1)), title: `Shareholders of ${co.name} v. ${S.ents.P.name || 'its owner'}` }); if (said.heat) Legal.addHeat?.(S, 'P', said.heat, said.why);
  }
  return { key, co: co.id, sev: s, move: co.px / p0 - 1 };
}
function drawEvent(S) {
  const E = evt(S), P = S.ents.P.port.eq; const pool = S.order.map((i) => S.cos[i]).filter((c) => (c.status === 'public' || mine(c)) && S.day - (E.last[c.id] ?? -999) > 110 && S.day - (c.born || 0) > (c.born ? 65 : -1));
  const co = pickW(S, pool, (c) => (30 + mcap(c)) ** .3 * (c.ind === 'BIOT' ? 1.5 : 1) * (P[c.id] || mine(c) || S.watch.includes(c.id) ? 1.6 : 1)); if (co) companyEvent(S, co);
}
function followUps(S) { // daily: strikes end, chairs are filled, sales return, provisions are paid
  const E = evt(S);
  for (const id in E.strikes) { const co = S.cos[id]; if (!co || co.status === 'dead' || co.status === 'ch11') delete E.strikes[id]; else if (S.day >= E.strikes[id].end) companyEvent(S, co, 'strike_end', 1); }
  for (const id in E.vac) { const co = S.cos[id], v = E.vac[id]; if (!co || co.status === 'dead' || !co.ceo.interim) delete E.vac[id]; else if (S.day >= v.due + (mine(co) ? 30 : 0) && co.status !== 'ch11') companyEvent(S, co, 'ceo_in', 1); }
  for (const id in E.rot) { const co = S.cos[id]; if (!co || co.status === 'dead' || co.status === 'ch11') delete E.rot[id]; else if (S.day >= E.rot[id].due && !Inside.holds(S, co)) companyEvent(S, co, 'fraud'); }
  for (const id in E.trials) { const co = S.cos[id], t = E.trials[id]; if (!co || co.status === 'dead') delete E.trials[id]; else if (S.day >= t.due) { delete E.trials[id]; companyEvent(S, co, t.win ? 'trial_win' : 'trial_fail', t.sev); } }
  for (const id in E.ask) { const a = E.ask[id]; if (!S.cos[a.co] || S.cos[a.co].status === 'dead') delete E.ask[id]; else if (S.day > a.exp) choose(S, { id, how: a.def }); }
  if (S.day % 5 === 0) {
    for (const id in E.strikes) { const k = E.strikes[id], seg = S.cos[id].segs.find((s) => s.id === k.seg); if (seg) hit(seg, { mgn: -.007 * k.x }); }
    for (const f of E.fx) { const seg = S.cos[f.co]?.status !== 'dead' && S.cos[f.co]?.segs.find((s) => s.id === f.seg); if (!seg) { f.n = 0; continue; } const a = f.left / f.n; seg.rev += a; f.left -= a; f.n--; } E.fx = E.fx.filter((f) => f.n > 0);
  }
  if (S.day % DAYS_QTR === 32) for (const id in E.prov) { const co = S.cos[id]; if (!co || co.status === 'dead') { delete E.prov[id]; continue; } const x = Math.min(E.prov[id] * .4 + .05, E.prov[id], co.otherL, Math.max(0, co.cash - minCash(co))); cash(S, id, -x, 'other'); co.otherL -= x; E.prov[id] -= x; if (E.prov[id] < .01) delete E.prov[id]; }
}
function preannounce(S) { // weekly: the further the truth is from the forecast, the harder it is to sit on
  for (const id of S.order) { const co = S.cos[id], a = Math.abs(co.hid), left = nextReport(S, co) - S.day; if (co.status !== 'public' || a < .034 || left < 6 || left > 40 || S.day - (evt(S).last[id] ?? -999) < 65) continue; if (chance(S, clamp((a - .034) * 2.4, 0, .1) * (mcap(co) > 500 ? 1 : .5))) companyEvent(S, co, co.hid > 0 ? 'guidance_up' : 'guidance_down'); }
}
function seedFraud(S) { // weekly: somewhere, a controller books a sale on the last day of the quarter. Discovery takes months.
  const E = evt(S); if (Object.keys(E.rot).length > 3 || !chance(S, .034)) return;
  const pool = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !mine(c) && !E.rot[c.id] && !c.deal && mcap(c) > 80 && mcap(c) < 40000 && trueEbitda(c) > 1);
  const co = pickW(S, pool, (c) => (1.15 - c.segs[0].q) ** 2 * (['visionary', 'empire', 'nephew', 'dealmaker', 'socialite'].includes(c.ceo.trait) ? 2.2 : 1) * (c.h > .04 ? 1.5 : 1)); if (co) E.rot[co.id] = { d: S.day, due: S.day + rint(S, 60, 300), x: sig(rrange(S, .22, .58), 3) };
}

// Drug trials are scheduled in public and decided in private. The date is on the calendar; the result
// already exists and is known to about nine people, one of whom drinks with Mr. Umber.
const TRIAL_IND = ['BIOT', 'PHRM'], DATED = [
  ['{co} to report pivotal trial data on {when}', 'The study is complete and the envelope is sealed. Analysts give it an even chance, which is what analysts give envelopes.'],
  ['{co} sets {when} for late-stage results', 'The company said it had not seen the data and was confident about it. Options expiring after that date have become dearer.'],
  ['Mark {when}: {co} has something to say', 'Eighteen hundred patients have been counted. The company will publish the total along with the reason for counting.'],
  ['{co} drug faces its verdict on {when}', 'One molecule, one endpoint, one conference call. The chief executive has reserved a room that suits either outcome.'],
  ['Trial readout at {co} due {when}', 'Holders of the shares describe themselves as long-term investors, meaning until {when}.']];
// How far a verdict usually moves the shares of a company without debt, in logs: the study's weight in the company, the company's size, and MOVES for a study of ordinary importance (measured by giving 177 companies both answers)
export function trialMove(co) { let a = 0, b = 0; const R = coRev(co); for (const s of co.segs) { const w = (EVENTS.trial_win.w[s.ind] || 0) * s.rev; a += w * s.rev * (MOVES[s.ind] || MOVES.BIOT); b += w; } return b > 0 && R > 0 ? a / b / R * sizeF(co) : 0; }
const MOVES = { BIOT: .235, PHRM: .28 };
function trialDesk(S) { // weekly
  const E = evt(S);
  if (Object.keys(E.trials).length < 6 && chance(S, .14)) {
    const co = pickW(S, S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !E.trials[c.id] && S.day - (E.last[c.id] ?? -999) > 65 && c.segs.some((s) => TRIAL_IND.includes(s.ind))), (c) => affinity(c, 'trial_win') * (30 + mcap(c)) ** .15); if (!co) return;
    const p = sig(clamp(.5 + rndn(S) * .16, .15, .85), 2), due = S.day + rint(S, 30, 90); E.trials[co.id] = { d: S.day, due, win: chance(S, p), sev: sig(.55 + rnd(S), 3) }; E.last[co.id] = S.day;
    const t = pick(S, DATED), tk = { co: co.name, when: fmtDate(S, due) }; news(S, 'trial_date', {}, { hl: fillTpl(t[0], tk), body: fillTpl(t[1], tk), cos: [co.id], imp: mcap(co) > 15000 || S.ents.P.port.eq[co.id] || S.watch.includes(co.id) ? 2 : 1, tone: 0 });
  }
}
export function catalysts(S) { // public calendar of dated events, soonest first: [{co, name, kind:'trial', due}]. Never the outcome.
  const T = S.flags.evt?.trials || {}; return Object.keys(T).filter((k) => S.cos[k] && S.cos[k].status !== 'dead').map((k) => ({ co: k, name: S.cos[k].name, kind: 'trial', due: T[k].due, d: T[k].d })).sort((a, b) => a.due - b.due);
}

// ---------- decisions at companies the player runs ----------
function ask(S, co, seg, k, o) {
  const E = evt(S), id = `q${co.id}${S.day}`; E.ask[id] = { k, co: co.id, seg: seg.id, exp: S.day + 10, def: k === 'strike' ? 'hold' : 'full', ...o };
  const opt = (how, label, tone) => ({ label, act: { type: 'ev.choose', id, how }, tone }), A = previewChoice(S, { id, how: k === 'strike' ? 'settle' : 'full' }), B = previewChoice(S, { id, how: k === 'strike' ? 'hold' : 'quiet' });
  inbox(S, k === 'strike' ? { from: `${co.name}, industrial relations`, subj: `Walkout in ${cityOf(co)}`, body: `${seg.name} is on strike. The union wants ${pct(o.raise)} and would end it today for ${pct(A.raise)}. ${B.msg}`, acts: [opt('settle', `Settle at ${pct(A.raise)}`, 'good'), opt('hold', 'Hold out')], exp: S.day + 10, def: { type: 'ev.choose', id, how: 'hold' }, kind: 'event', cos: [co.id] }
    : { from: `${co.name}, quality assurance`, subj: 'A small matter with the product', body: `${seg.name} has shipped something it should not have. A full recall costs ${money(A.cost)}. ${B.msg}`, acts: [opt('full', `Recall everything (${money(A.cost)})`, 'good'), opt('quiet', `Replace on request (${money(B.cost)})`, 'bad')], exp: S.day + 10, def: { type: 'ev.choose', id, how: 'full' }, kind: 'event', cos: [co.id] });
  return k === 'recall' ? { done: true } : {};
}
export function previewChoice(S, { id, how } = {}) {
  const q = Object.hasOwn(S.flags.evt?.ask || {}, id) ? S.flags.evt.ask[id] : null, co = q && S.cos[q.co]; if (!q || !co || co.status === 'dead') return { ok: false, msg: 'That decision has already been made, by time.' };
  if (q.k === 'strike') { if (how !== 'settle' && how !== 'hold') return { ok: false, msg: 'Settle or hold. There is no third table.' };
    return how === 'settle' ? { ok: true, raise: sig(q.raise * 1.35, 2), msg: `Work resumes tomorrow at ${pct(sig(q.raise * 1.35, 2))}, which every other site will hear about.` } : { ok: true, raise: q.raise, msg: `Holding out could take three weeks or three months, with margins bleeding, for a settlement nearer ${pct(q.raise * .7)}.` }; }
  if (how !== 'full' && how !== 'quiet') return { ok: false, msg: 'Recall it or do not.' };
  return how === 'full' ? { ok: true, cost: q.amt, msg: `Provision of ${money(q.amt)}, some lost sales, and a clean conscience.` } : { ok: true, cost: sig(q.amt * .22, 2), odds: .45, msg: `Quiet replacement costs ${money(sig(q.amt * .22, 2))}, with something under an even chance that a claim for about ${money(sig(q.amt * 3, 2))} arrives later with your memorandum attached.` };
}
function choose(S, { id, how }) {
  const q = previewChoice(S, { id, how }), E = evt(S), a = E.ask[id]; if (!q.ok) return q;
  const co = S.cos[a.co], seg = co.segs.find((s) => s.id === a.seg) || co.segs[0]; delete E.ask[id];
  if (a.k === 'strike') { const k = E.strikes[co.id]; if (!k) return { ok: true, msg: 'The strike had already ended. You may take the credit.' };
    if (how === 'settle') { k.raise = q.raise; k.end = S.day + 1; } else { k.raise = sig(k.raise * .7, 2); k.end = Math.max(k.end, S.day + rint(S, 10, 60)); } return { ok: true, msg: how === 'settle' ? `Agreed at ${pct(k.raise)}. The pickets have been asked to take the brazier with them.` : 'You will hold out. Sandwiches have been ordered for both sides.' }; }
  if (how === 'full') { charge(S, co, a.amt); hit(seg, { rev: -.02, q: -.012 }); reprice(S, [co.id]); news(S, 'recall', { co: co.name, amt: money(a.amt) }, { cos: [co.id], imp: 2 }); return { ok: true, msg: `Recalled. ${money(a.amt)} set aside, and a helpline that says the calls are important.` }; }
  charge(S, co, q.cost, 1); hit(seg, { q: -.02 });
  if (chance(S, .45)) (E.late ||= []).push({ co: co.id, due: S.day + rint(S, 50, 190), amt: a.amt * 3 }); // it comes out later, with interest
  reprice(S, [co.id]); return { ok: true, msg: 'Customers who complain will be looked after. The memorandum has been filed under Miscellaneous.' };
}
function lateClaims(S) { const E = evt(S); if (!E.late?.length) return; for (const l of E.late.filter((x) => S.day >= x.due)) { const co = S.cos[l.co]; if (!co || co.status === 'dead' || co.status === 'ch11') continue; Legal.fileSuit?.(S, { kind: 'claim', plf: 'PUB', who: 'Injured customers', dft: l.co, amt: l.amt, merit: .72, days: rint(S, 150, 320), title: `Injured customers v. ${co.name}`, loud: true }); if (mine(co)) Legal.addHeat?.(S, 'P', 6, `an undisclosed defect at ${co.name}`); } E.late = E.late.filter((x) => S.day < x.due); }

// ---------- industries and the wider world ----------
const TIDES = [ // m: margin shock (x .6 of normal margin), g: growth, lvl: what the market takes off or adds today
  { d: -1, inds: 'BANK INSR BRKR PHRM HOSP INET TELE UTIL LEIS CHEM MINE BIOT', m: .13, g: .012, t: [['New rules proposed for {ind}', 'The draft runs to 640 pages and takes effect before most people will have read it. Compliance officers were seen smiling.'], ['Legislators turn to {ind}', 'Hearings begin on Tuesday. Chief executives have been advised to bring water and not to bring opinions.'], ['Regulator tightens grip on {ind}', 'Margins across the sector are expected to pay for it. The regulator said that this was the point.']] },
  { d: -1, inds: 'AIRL RETL TELE SEMI AUTO SOFT TRAN REST APPR BRKR FOOD HOUS MDIA', m: .16, g: .004, t: [['Price war breaks out in {ind}', 'One company cut prices on Monday to win share and by Thursday had the same share at lower prices. The others followed out of principle.'], ['Discounting spreads through {ind}', 'Every participant said that somebody else had started it. Customers have declined to take sides.'], ['{ind}: rivals undercut one another', 'The industry now sells more than ever and would prefer not to discuss what it makes on it.']] },
  { d: 1, inds: 'SEMI AERO BLDG LEIS AIRL MEDD SOFT MACH INET TRAN AUTO REST BIOT MINE', m: .12, g: .022, t: [['Orders surge across {ind}', 'Lead times have doubled and so have the lunches. Executives warned that conditions this good seldom last, and raised their own targets anyway.'], ['Demand boom lifts {ind}', 'Order books are the fullest in a decade. Capacity is being added by everyone at once, a matter for a later headline.'], ['{ind} cannot make it fast enough', 'Customers are paying deposits for places in the queue, and in one case for a place in the queue for deposits.']] },
  { d: -1, inds: 'CHEM PACK SEMI BLDG REIT MINE AGRI OILG AUTO UTIL', m: .15, g: .012, t: [['Glut weighs on {ind}', 'The new capacity announced three years ago has arrived, all of it on the same day. Prices adjusted without being asked.'], ['Oversupply catches up with {ind}', 'Inventories are at records and salesmen at conferences. The trade association called for discipline, by others.']] },
  { d: 1, inds: 'UTIL BANK PIPE TELE HOSP PHRM INSR AGRI REIT MINE AERO', m: .11, g: .006, t: [['Relief for {ind} as rules are eased', 'The change was described as technical. It is worth several billion, technically.'], ['Subsidy plan favours {ind}', 'The money is temporary and the lobbyists permanent. Shares in the sector rose before the announcement had finished.']] },
  { d: -1, inds: 'HOSP AIRL TRAN REST RETL LEIS MACH FOOD', m: .12, g: .003, t: [['Labour shortage squeezes {ind}', 'Wages are rising faster than prices. Several employers have offered signing bonuses, and one has offered its chief executive\'s parking space.'], ['Wage bill climbs across {ind}', 'Settlements are running well ahead of last year. Management called the increases unsustainable and then agreed to them.']] },
];
export function industryEvent(S, ind = null) {
  const E = evt(S), T = pick(S, ind ? TIDES.filter((t) => t.inds.includes(ind)) : TIDES); if (!T) return null;
  const pool = T.inds.split(' ').filter((i) => S.day - (E.ind[i] ?? -999) > 200); ind ||= pool.length ? pick(S, pool) : null; if (!ind || !IND[ind]) return null; E.ind[ind] = S.day;
  const x = S.ind[ind], s = rrange(S, .6, 1.4) * clamp(IND[ind].vol / .2, .55, 1.3), t = pick(S, T.t), tk = { ind: IND[ind].name.toLowerCase() }; x.m += T.d * T.m * s; x.g += T.d * T.g * s; x.lvl = clamp(x.lvl + T.d * T.m * .35 * s, -.6, .6);
  reprice(S, everyone(S).filter((id) => S.cos[id].segs.some((g) => g.ind === ind)));
  news(S, 'industry', {}, { hl: fillTpl(t[0], tk), body: fillTpl(t[1], tk), imp: 2, tone: T.d }); return { ind, dir: T.d, sev: s };
}
export function geoShock(S) {
  const c = pickW(S, Object.keys(CMD), (k) => ({ CL: 4, NG: 2, ZW: 2, HG: 1.4, AL: 1, LI: 1, ZC: 1, ZS: .8, KC: .5, CC: .6, GC: .6 }[k] || 0)), q = S.cmd[c], j = CMD[c].vol * rrange(S, .3, .75), r = rrange(S, .006, .02) * (CMD[c].grp === 'Energy' ? 1.6 : 1), m = S.mac;
  q.x = clamp(q.x + j * .5, -2.2, 2.2); q.shock = (q.shock || 0) + j; q.px *= Math.exp(j * .5); // half today, half as the shortage bites
  m.mkt = clamp(m.mkt - r, -1, .55); m.vix = clamp(m.vix * (1 + r * 8), 9, 92); m.crL = clamp(m.crL + r * 1.6, -.6, 1.9); m.cr = Math.exp(m.crL);
  S.ind.AERO.g += r * .5; S.ind.AERO.lvl = clamp(S.ind.AERO.lvl + r * 1.2, -.6, .6); S.ind.AIRL.lvl = clamp(S.ind.AIRL.lvl - r * 1.5, -.6, .6);
  reprice(S, everyone(S)); news(S, 'geo_shock', { cmd: CMD[c].name.toLowerCase() }, { imp: 3, tone: -1 }); return { cmd: c, jump: j, risk: r };
}
function barometers(S) { // thresholds worth a headline, once per crossing
  const s = evt(S).sig, m = S.mac, hy = { val: num(380 * m.cr, 0) + ' bps' };
  if (!s.vix && m.vix > 32) { s.vix = true; news(S, 'vix_spike', { val: vixOf(S).toFixed(1) }, { imp: 2 }); } else if (s.vix && m.vix < 21) s.vix = false;
  if (!s.cr && m.cr > 2.1) { s.cr = true; news(S, 'credit_crunch', hy, { imp: 2 }); } else if (s.cr && m.cr < 1.3) { s.cr = false; news(S, 'credit_thaw', hy, { imp: 2 }); }
}
function filler(S) { // cycle through the whole drawer before repeating
  const E = evt(S); if (!E.fill.length) E.fill = shuffle(S, HEADLINES.filler.map((_, i) => i)); const t = HEADLINES.filler[E.fill.pop()]; if (t) news(S, 'filler', {}, { hl: t.h, body: t.b, imp: 0, tone: 0 });
}
function weeklyWrap(S) {
  const d = S.idxd || [], a = d[d.length - 5]; if (!a) return; const r = S.idx / a - 1, big = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && mcap(c) > 1500 && c.pd.length > 5), mv = (c) => c.px / c.pd[c.pd.length - 6] - 1;
  const n = news(S, r > .004 ? 'market_up' : r < -.004 ? 'market_down' : 'market_flat', { val: pct(Math.abs(r)) }, { imp: Math.abs(r) > .04 ? 2 : 1, tone: r > .004 ? 1 : r < -.004 ? -1 : 0 });
  if (big.length > 4) { big.sort((x, y) => mv(y) - mv(x)); const u = big[0], l = big[big.length - 1]; const a = `${u.name} (${spct(mv(u))})`, b = `${l.name} (${spct(mv(l))})`;
    n.body += pick(S, [` On the week, ${a} led the larger names and ${b} followed at a distance.`, ` Best of the larger names was ${a}; the other end was held by ${b}.`, ` The week belonged to ${a}. It did not belong to ${b}.`, ` Among larger companies ${a} rose furthest and ${b} did the opposite.`]); n.wrap = { r: sig(r, 3), up: big.slice(0, 5).map((c) => [c.id, sig(mv(c), 3)]), dn: big.slice(-5).reverse().map((c) => [c.id, sig(mv(c), 3)]) }; }
}

// ---------- new companies ----------
const HEADS = 'Alder Amber Arden Barrow Bram Brack Calder Carrow Colver Corrin Cran Dray Dun Eddis Elver Farrin Fen Garrow Gild Hadder Harl Hather Hollin Ingle Keld Kest Larch Loder Marl Merri Nether Norrin Orrin Pell Quarrel Quill Rook Sallow Scar Sedge Strath Tarn Thistle Thorn Tilling Ulver Vail Wald Wend Wex Wick Winter Wyn Yarrow Yew'.split(' ');
const TAILS = 'bourne bridge brook by combe croft dale den fell field ford gate ham holt hurst ley low mere moor more ridge row shaw stead stoke thwaite wick worth'.split(' ');
const COIN_A = 'Aeri Axi Cael Cyra Dati Eido Feru Heli Ixo Kalo Lumi Mira Nocti Octa Oro Proxi Quanti Rheo Silva Tala Umbra Vera Zeno'.split(' ');
const COIN_B = 'bex dyne lith lume metra nova phase quant scope syne tessa theon vance mantle'.split(' ');
const BLOCK = new Set(['Fenwick', 'Bramley', 'Dunham', 'Wickham', 'Wexford', 'Thornfield', 'Aeridyne', 'Veradyne', 'Veranova', 'Miranova', 'Luminova', 'Octanova', 'Rheodyne', 'Lumiscope', 'Heliscope', 'Quantinova', 'Quantiquant', 'Wickwick', 'Dunbridge']); // too close to somebody, or to nonsense
const TRADES = { // company nouns | division | crown jewel | what it does
  OILG: ['Petroleum,Exploration,Resources,Oil', 'Drilling Program', 'core acreage', 'Drills for oil, by and large where it said it would.'], PIPE: ['Midstream,Pipeline,Refining,Terminals', 'Gathering System', 'pipeline right-of-way', 'Moves other people\'s molecules for a fixed fee.'],
  MINE: ['Mining,Minerals,Metals,Copper', 'Open-Pit Operations', 'mineral concession', 'Digs metal out of places that would prefer it did not.'], CHEM: ['Chemical,Specialties,Polymers,Industrial Gases', 'Intermediates', 'catalyst patents', 'Makes ingredients that go into things that go into things.'],
  PACK: ['Packaging,Paper,Container,Board Mills', 'Corrugated', 'mill sites', 'Manufactures boxes, including the ones it ships its boxes in.'], AERO: ['Aerostructures,Avionics,Defense Systems,Aviation Parts', 'Flight Controls', 'certified parts library', 'Supplies actuators to aircraft programmes that are running late.'],
  MACH: ['Machinery,Engineering,Pumps,Tool Works', 'Industrial Pumps', 'installed-base service contracts', 'Builds pumps, and the service contracts that surround them.'], AIRL: ['Airways,Air Lines,Regional Air,Air Cargo', 'Scheduled Service', 'gate leases', 'Flies between cities the larger carriers have forgiven themselves for leaving.'],
  TRAN: ['Freight,Logistics,Haulage,Rail', 'Truckload', 'terminal network', 'Hauls freight, mostly at night and mostly on time.'], BLDG: ['Homes,Building Products,Lumber & Supply,Construction Materials', 'Single-Family Homes', 'entitled land bank', 'Puts up houses in rows and sells them the same way.'],
  AUTO: ['Automotive,Motor Parts,Drivetrain,Mobility', 'Door Modules', 'tooling designs', 'Makes door modules for four manufacturers, three of whom pay promptly.'], REST: ['Kitchens,Restaurants,Grill Company,Coffee Houses', 'Company Restaurants', 'franchise system', 'Runs casual restaurants with laminated menus.'],
  RETL: ['Stores,Outfitters,Home Goods,Markets', 'Out-of-Town Stores', 'loyalty programme', 'Sells home goods from sheds near ring roads.'], APPR: ['Apparel,Leather Goods,Footwear,Woollens', 'Outerwear', 'trademark portfolio', 'Sells coats at prices that keep them exclusive and in stock.'],
  FOOD: ['Foods,Provisions,Beverages,Bakeries', 'Branded Snacks', 'recipes and brands', 'Makes snacks that testing describes as moreish.'], HOUS: ['Household,Home Care,Consumer Products,Soap Company', 'Laundry', 'brand portfolio', 'Makes detergent, in two strengths of the same detergent.'],
  LEIS: ['Resorts,Gaming,Hotels,Entertainment', 'Regional Casinos', 'gaming licences', 'Operates casinos, and the hotels needed to keep people near them.'], PHRM: ['Pharma,Laboratories,Therapeutics,Remedies', 'Prescription Brands', 'compound library', 'Markets mature medicines under new names.'],
  BIOT: ['Biosciences,Therapeutics,Genetics,Biologics', 'Clinical Pipeline', 'lead-compound patents', 'Has two compounds in the clinic and one on the cover of the prospectus.'], HOSP: ['Health,Clinics,Care Partners,Medical Centers', 'Outpatient Clinics', 'physician network', 'Runs outpatient clinics in nineteen counties.'],
  MEDD: ['Medical,Surgical,Diagnostics,Devices', 'Surgical Instruments', 'device clearances', 'Makes instruments that surgeons ask for by colour.'], SOFT: ['Software,Systems,Logic,Data', 'Subscriptions', 'source code', 'Sells workflow software that other workflow software requires.'],
  SEMI: ['Semiconductor,Devices,Photonics,Silicon', 'Power Chips', 'process patents', 'Designs power chips and lets someone else worry about the factory.'], INET: ['Online,Marketplace,Networks,Interactive', 'Marketplace', 'user graph', 'Runs a marketplace for things people nearly threw away.'],
  TELE: ['Communications,Fibre,Telephone,Broadband', 'Broadband', 'spectrum licences', 'Owns fibre, ducts and a number of old promises to regulators.'], MDIA: ['Media,Pictures,Broadcasting,Press', 'Programming', 'film library', 'Produces programmes, owns a library and licenses nostalgia.'],
  UTIL: ['Power,Electric,Light & Water,Energy Networks', 'Regulated Distribution', 'service territory', 'Supplies power to a region with no alternative, at a rate set by a committee.'], BANK: ['Bancorp,Savings,Trust Company,Financial', 'Commercial Banking', 'deposit franchise', 'Takes deposits and lends them to people it knows from lunch.'],
  INSR: ['Casualty,Assurance,Insurance Group,Specialty Risk', 'Specialty Lines', 'renewal rights', 'Writes cover for risks that other insurers described as interesting.'], BRKR: ['Capital,Asset Management,Securities,Advisors', 'Fund Management', 'advisory contracts', 'Manages other people\'s money for a fee that does not depend on the result.'],
  REIT: ['Properties,Land,Realty Trust,Storage', 'Warehouses', 'ground leases', 'Owns warehouses, and the land the next warehouses are waiting on.'], AGRI: ['Grain,Agricultural,Seed & Feed,Farms', 'Grain Elevators', 'seed genetics', 'Sells seed, buys grain and stores the difference.'],
};
const ASIDES = ['The prospectus runs to 290 pages, of which the risk factors are the best written.', 'Founders retain a large holding and most of the parking.', 'Has grown quickly, from a base that helped.', 'Profitable in three of the past four years, by its own arithmetic.', 'The chairman has listed two companies before and remains on speaking terms with one.', 'Management uses the word platform only twice, for which investors were grateful.', 'Carved out of a larger group that says it will miss it.', 'Its largest customer accounts for a third of sales and is thinking about it.', 'Adjusted figures are provided alongside the other kind.', 'The auditors are new and were given a tour.', 'Has never paid a dividend and has formed a committee to consider why.', 'The lock-up lasts 180 days and is being counted.', 'Reorganised twice, both times successfully, which is why there was a second.', 'Half of the board is independent and the other half is related.', 'The use of proceeds is described as general, and at length.', 'Its slogan was tested on focus groups and survived.'];
const COINED = new Set(['SOFT', 'SEMI', 'INET', 'BIOT', 'PHRM', 'MEDD']);
export function newName(S, ind) { // unique among everything that has ever been listed
  const all = Object.values(S.cos).map((c) => c.name), used = new Set([...all, ...evt(S).pipe.map((p) => p.name)].map((n) => n.split(' ')[0])), nouns = TRADES[ind][0].split(',');
  for (let i = 0; i < 400; i++) { const co = COINED.has(ind) || (ind === 'TELE' && chance(S, .5)), a = pick(S, co ? COIN_A : HEADS), b = pick(S, co ? COIN_B : TAILS), w = a + b; if (BLOCK.has(w) || used.has(w) || a.slice(-1) === b[0] || a.toLowerCase().endsWith(b)) continue; return `${w} ${pick(S, nouns)}`; }
  return `${pick(S, HEADS)}${pick(S, TAILS)} & ${pick(S, HEADS)} ${nouns[0]}`;
}
// Build and list a company. it: {ind, name?, rev, q, g, lev (x normal), own: 'SPN'|'FAM'|null}. Returns the company.
export function floatCompany(S, it) {
  const ind = it.ind, T = TRADES[ind], I = IND[ind], name = it.name || newName(S, ind), yr = +S.start.slice(0, 4) + Math.floor(S.day / DAYS_YR), seg = newSeg(S, ind, T[1], it.rev, it.q); seg.g = clamp(seg.g + (it.g || 0), -.05, .14);
  const co = makeCompany(S, { id: newTicker(S, name), name, ind, segs: [seg], hq: S.cos[pick(S, S.order)].hq, founded: yr - rint(S, 3, 42), desc: `${T[3]} ${it.aside || pick(S, ASIDES)}`, tag: it.own === 'SPN' ? 'lbo' : it.own === 'FAM' ? 'family' : null, ip: T[2], lev: .5 * (it.lev ?? .6), rd: (S.day + rint(S, 42, 64)) % DAYS_QTR });
  const e = Math.max(trueEbitda(co), it.rev * .02), ev = segEV(S, seg), due = (y) => S.day + Math.round(y * DAYS_YR), y = (d) => +S.start.slice(0, 4) + Math.floor(d / DAYS_YR), rm = due(rrange(S, 3.5, 5)), docs = genDocs(S, co, 'RCF'), commit = sig(Math.max(e * .8, it.rev * .04), 3), D = Math.min(e * I.lev * (it.lev ?? .6), ev * .55); if (docs.cov) docs.cov.max = sig(Math.max(D / e * 1.35 + .6, 3.5), 2);
  addDebt(S, co, { kind: 'RCF', name: `Revolver due ${y(rm)}`, rank: 20, face: 0, commit, fix: false, mat: rm, docs, holders: {}, lenders: assignLenders(S, 'RCF', commit) });
  if (D > 4) { const m = due(rrange(S, 5, 7)); addDebt(S, co, { kind: 'TL', name: `Term Loan B due ${y(m)}`, rank: 20, face: sig(D, 4), fix: false, amort: .01, mat: m, docs: genDocs(S, co, 'TL'), holders: assignLenders(S, 'TL', sig(D, 4)) }); }
  const value = () => { const k = capital(S, co); return Math.max(1, equityValue(k.V, k.D, k.vol)); }, raise = sig(value() * rrange(S, .14, .3), 3); cash(S, co.id, raise * .945, 'eqiss');
  const hot = clamp(S.mac.mkt, 0, .2) * rnd(S) * .5, px = sig(rrange(S, 11, 34), 3); co.flow = hot; co.shares = sig(value() * Math.exp(hot) / px, 5); co.px = co.p0 = px; co.adv = co.shares * .012; co.sent = 0;
  if (it.own) moveShares(S, it.own, co, co.shares * (it.own === 'SPN' ? rrange(S, .4, .6) : rrange(S, .2, .45)), px);
  settleNew(S, co); setCoupons(S, co); settleNew(S, co); refreshControl(S, co); reprice(S, [co.id]);
  news(S, 'ipo', { co: name, t: co.id, amt: money(raise), px: fpx(px), ind: I.name.toLowerCase() }, { cos: [co.id], imp: mcap(co) > 4000 ? 2 : 1, tone: 1 }); return co;
}
const listed = (S) => { let n = 0; for (const id of S.order) if (S.cos[id].status === 'public') n++; return n; };
const windowOpen = (S) => S.mac.vix < 27 && S.mac.mkt > -.14 && S.mac.cr < 2.2;
function ipoDesk(S) { // weekly: filings, pricings, postponements
  const E = evt(S), n = listed(S), short = 270 - n - E.pipe.length, urgent = n < 258, open = windowOpen(S);
  for (const p of [...E.pipe]) {
    if (S.day < p.due) continue; if (n >= 286) { p.due = S.day + 30; continue; }
    if (open || urgent) { E.pipe = E.pipe.filter((x) => x !== p); floatCompany(S, p); continue; }
    p.due = S.day + rint(S, 25, 50); if (++p.tries > 3) { E.pipe = E.pipe.filter((x) => x !== p); news(S, 'ipo_pulled', {}, { hl: `${p.name} withdraws its offering`, body: 'The company cited market conditions. Market conditions, reached for comment, cited the company.', imp: 0, tone: -1 }); }
  }
  for (let i = 0; i < (short > 14 ? 3 : short > 6 ? 2 : 1); i++) {
    if (n + E.pipe.length >= 284 || !chance(S, clamp((open ? .16 : .04) * clamp((282 - n) / 12, 0, 1) + Math.max(0, short) * .05, 0, .95))) continue;
    // new listings come from where the market is paying up, and from industries that have thinned out
    const cnt = {}; for (const id of S.order) if (S.cos[id].status === 'public') cnt[S.cos[id].ind] = (cnt[S.cos[id].ind] || 0) + 1;
    const ind = pickW(S, IND_IDS, (k) => (1 + IND[k].g * 10) * Math.exp(S.ind[k].lvl * 2) * (10 / (4 + (cnt[k] || 0))) ** 1.5), u = rnd(S), own = u < .3 ? 'SPN' : u < .5 ? 'FAM' : null, ev = Math.exp(rrange(S, 5, 8.3)), q = clamp(.56 + rndn(S) * .13, .25, .88), rev = Math.min(ev / Math.max(IND[ind].mgn * IND[ind].mult, IND[ind].floor * .6), IND[ind].tam * .08);
    const it = { name: newName(S, ind), ind, rev: sig(rev, 4), q: sig(q, 3), g: sig(rrange(S, 0, .035) * (1 + IND[ind].g * 8), 3), lev: own === 'SPN' ? sig(rrange(S, 1, 1.7), 3) : sig(rrange(S, .1, .8), 3), own, aside: own === 'SPN' ? 'Backed by a sponsor that has decided now is a good time for others to own it.' : null, d: S.day, due: S.day + rint(S, 25, 55), tries: 0 }; E.pipe.push(it);
    if (ev > 900) news(S, 'ipo_filed', {}, { hl: `${it.name} files to go public`, body: `The ${IND[ind].name.toLowerCase()} company has annual sales of about ${money(sig(rev, 2))} and a cover page in two colours. Pricing is expected within weeks, if the market stays in the mood.`, imp: 0, tone: 0 });
  }
}

// ---------- shells ----------
// A listed company worth less than a decent apartment is either bought by a neighbour or taken in by its managers.
function shells(S) { // weekly
  const E = evt(S);
  for (const id of [...S.order]) {
    const co = S.cos[id]; if (co.status !== 'public' || mcap(co) >= 3) { if (E.tiny[id]) delete E.tiny[id]; continue; }
    E.tiny[id] ||= S.day; const age = S.day - E.tiny[id]; if (age < 40 || mine(co) || co.deal || S.lmts.some((l) => l.co === id && !l.done) || (co.dis && age < 160)) continue; // distress has first claim on the troubled
    delete E.tiny[id]; const px = co.px * 1.35, tot = px * co.shares, D = totalDebt(S, co);
    const A = S.order.map((i) => S.cos[i]).filter((c) => c !== co && c.status === 'public' && c.ind === co.ind && !mine(c) && !c.deal && !c.dis && c.h < .03 && mcap(c) > 150 && c.cash > minCash(c) + tot * 1.5 && D < c.ev * .04).sort((a, b) => mcap(a) - mcap(b))[0];
    if (A) {
      cash(S, A.id, -tot, 'ma'); const own = co.holders[A.id] || 0; if (own) { moveShares(S, A.id, co, -own, px); cash(S, A.id, own * px, 'inv'); } cashOutEquity(S, co, px);
      absorb(S, A, co, tot); killCompany(S, co, { kind: 'cash', px }); news(S, 'merger_close', { who: A.name, tgt: co.name, amt: money(tot) }, { cos: [A.id, id], imp: 0, facts: { listed: true } });
    } else { // the buyer is outside the listed world and settles the debts at what they fetch
      for (const d of debtsOf(S, co)) if (d.face > 0) { const p = Math.min(1, d.px); cash(S, id, d.face * p, 'eqiss'); reduceDebt(S, d, d.face, p); }
      cashOutEquity(S, co, px); killCompany(S, co, { kind: 'cash', px }); news(S, 'going_private', { co: co.name, who: 'Management', amt: money(tot + D), px: fpx(px) }, { cos: [id], imp: 0, facts: { freeze: false } });
    }
  }
}
function housekeeping(S) { // the dead need not keep daily price histories
  for (const id of S.order) { const c = S.cos[id]; if (c.status === 'dead' && S.day - (c.diedDay || 0) > DAYS_YR && c.pd.length) { c.pd = []; c.pw = c.pw.slice(-104); c.q = c.q.slice(-8); } }
  const L = evt(S).last; for (const k in L) if (S.day - L[k] > 400 || S.cos[k]?.status === 'dead') delete L[k];
}

// ---------- the market in information ----------
// Two ways to see past the consensus. Research is a lawful model: wider error, no exposure. A tip is
// (usually) the number itself: narrow, sometimes false, and a fact the Commission can subpoena.
// Stored as S.flags.research[co] and S.flags.tips[co]:
//   { d, exp (next report day), est ($m true run-rate EBITDA), err (one sigma, fraction of est),
//     mkt (consensus EBITDA that day), gap ((est - mkt) / |mkt|), cost, src, rot? (accounts do not add up),
//     trial? 'win'|'fail' (tips) or trialOdds? (research) when a pivotal result is pending, bid? (tips) }
const scaleOf = (co) => Math.max(Math.abs(estEbitda(co)), coRev(co) * .02);
export function recordIntel(S, book, co, est, err, more = {}) {
  const mkt = estEbitda(co), r = { d: S.day, exp: nextReport(S, co), est: sig(est, 5), err, mkt: sig(mkt, 5), gap: sig((est - mkt) / scaleOf(co), 3), cost: 0, src: book === 'tips' ? 'tip' : 'research', ...more }; (S.flags[book] ||= {})[co.id] = r; return r;
}
export function intel(S, coId) { // best current estimate from everything bought. Pure; safe for the UI.
  const co = coOf(S, coId); if (!co) return null; const mkt = estEbitda(co), sc = scaleOf(co), PRIOR = .03, rows = [];
  for (const b of ['research', 'tips']) { const r = S.flags[b]?.[coId]; if (r) { const wk = (S.day - r.d) / 5, stale = S.day > r.exp; rows.push({ ...r, book: b, stale, sd: stale ? .3 : Math.sqrt((r.err * (b === 'tips' ? 2 : 1)) ** 2 + .0085 ** 2 * wk) }); } } // a tip deserves less trust than it claims
  const live = rows.filter((r) => !r.stale); let w = 1 / PRIOR ** 2, m = 0; for (const r of live) { const k = 1 / r.sd ** 2; m += k * clamp((r.est - mkt) / sc, -1, 1); w += k; }
  return { co: coId, mkt, est: mkt + sc * m / w, gap: m / w, err: Math.sqrt(1 / w), rows, live: live.length, rot: live.some((r) => r.rot), trial: live.find((r) => r.trial)?.trial || null, trialOdds: live.find((r) => r.trialOdds)?.trialOdds ?? null, bid: live.find((r) => r.bid)?.bid || null, report: nextReport(S, co) };
}
export const tipCost = (S, co) => sig(clamp(.03 + .012 * Math.sqrt(mcap(co)), .06, 6), 2);
export const researchCost = (S, co) => sig(clamp(.02 + .005 * Math.sqrt(mcap(co)), .03, 2.5), 2);
const TIP_ERR = .006, RES_ERR = .035, FALSE = .17; // against a typical hidden surprise of about 3%
const QUIET = 15; // trading days before results when nobody at a company will talk to an analyst, nor its suppliers: what research finds has to be held through other people's news
function infoCheck(S, id, cost, eid = 'P') {
  const co = coOf(S, id); if (!co || co.status === 'dead') return { ok: false, msg: 'No such company, or no longer.' }; if (co.status === 'ch11') return { ok: false, msg: 'Everything worth knowing about it has been filed with the court.' };
  if (mine(co)) return { ok: false, msg: 'You run it. Walk down the corridor.' }; if (seated(S, 'P', co)) return { ok: false, msg: 'You sit on its board. It is in the papers they send you.' }; if (buyingPower(S, eid, null) < cost && ent(S, eid).cash < cost) return { ok: false, msg: `That costs ${money(cost)}, which you do not have about you.` }; return null;
}
export function previewTip(S, { co: id } = {}) {
  const co = coOf(S, id), o = S.flags.evt?.offers?.[id], cost = co ? (o && o.exp >= S.day ? o.px : tipCost(S, co)) : 0, bad = infoCheck(S, id, cost); if (bad) return { ...bad, cost };
  const old = S.flags.tips?.[id]; if (old && S.day - old.d < 20) return { ok: false, msg: 'He has told you everything he heard, and some of what he did not.', cost };
  const rd = nextReport(S, co); return { ok: true, cost, err: TIP_ERR, wrong: FALSE, exp: rd, expName: fmtDate(S, rd), msg: `${money(cost)} for the number before ${fmtDate(S, rd)}. Usually within ${pct(TIP_ERR * 2, 0)}, occasionally invented.${S.flags.evt?.trials?.[id] ? ' He has also seen the trial result.' : ''} Any trade in ${co.name} until then is an insider's trade.` };
}
export function buyTip(S, { co: id } = {}) {
  const q = previewTip(S, { co: id }); if (!q.ok) return q; const co = S.cos[id], E = evt(S), sc = scaleOf(co), t = trueEbitda(co), mkt = estEbitda(co), rot = E.rot[id]; cash(S, 'P', -q.cost, 'fee'); delete E.offers[id];
  const bad = chance(S, FALSE), truth = rot ? t - Math.abs(t) * rot.x * .6 : t, dir = chance(S, .65) ? -Math.sign(truth - mkt) || 1 : Math.sign(truth - mkt) || 1;
  const est = bad ? mkt + dir * sc * rrange(S, .02, .09) : truth + sc * TIP_ERR * rndn(S), r = recordIntel(S, 'tips', co, est, TIP_ERR, { cost: q.cost, ...(rot && !bad ? { rot: true } : {}) });
  const tr = E.trials[id], bid = S.deals.find((d) => d.tgt === id && d.announced === false && d.root !== 'P'); let more = '';
  if (tr) { r.trial = tr.win !== bad ? 'win' : 'fail'; r.exp = Math.max(r.exp, tr.due); more += ` The envelope says ${r.trial === 'win' ? 'yes' : 'no'}.`; }
  if (bid) { r.bid = bid.by; more += ' Also, somebody is paying a law firm to be quiet about it.'; }
  Legal.addHeat?.(S, 'P', bad && chance(S, .12) ? 9 : 1.5, `a conversation about ${co.name}`); // some sources report to two people
  return { ok: true, msg: `Mr. Umber says ${co.name} is ${Math.abs(r.gap) < .01 && !r.rot ? `earning about the ${money(r.mkt)} a year that everybody believes, which is also information` : `really earning ${money(r.est)} a year against the ${money(r.mkt)} everybody believes`}${r.rot ? ', and that the auditors have stopped returning calls' : ''}.${more} He was never here.`, est: r.est, mkt: r.mkt, gap: r.gap, cost: q.cost };
}
export function previewResearch(S, { co: id } = {}) {
  const co = coOf(S, id), cost = co ? researchCost(S, co) : 0, bad = infoCheck(S, id, cost); if (bad) return { ...bad, cost };
  const old = S.flags.research?.[id]; if (old && S.day - old.d < 25) return { ok: false, msg: 'The analysts are still being paid to agree with their last report.', cost };
  const rd = nextReport(S, co); if (rd - S.day <= QUIET) return { ok: false, msg: `Results are due on ${fmtDate(S, rd)}. In the three weeks before that nobody at ${co.name} will take an analyst’s call, and the lorries prove nothing in time.`, cost, quiet: rd, err: RES_ERR };
  return { ok: true, cost, err: RES_ERR, exp: rd, expName: fmtDate(S, rd), msg: `${money(cost)} for channel checks, a rebuilt model and a man counting lorries. Narrows true EBITDA to about ±${pct(RES_ERR)}. Entirely lawful, and priced accordingly.` };
}
function buyResearch(S, { co: id }) {
  const q = previewResearch(S, { co: id }); if (!q.ok) return q; const co = S.cos[id], rot = evt(S).rot[id], sc = scaleOf(co), smell = rot && chance(S, .4), t = trueEbitda(co); cash(S, 'P', -q.cost, 'fee');
  const r = recordIntel(S, 'research', co, (smell ? t - Math.abs(t) * rot.x * .3 : t) + sc * RES_ERR * rndn(S), RES_ERR, { cost: q.cost, ...(smell ? { rot: true } : {}) }), tr = evt(S).trials[id];
  if (tr) r.trialOdds = sig(clamp((tr.win ? .62 : .38) + rndn(S) * .09, .08, .92), 2); // scientists can read a protocol; they cannot read an envelope
  return { ok: true, msg: `The work on ${co.name} puts true EBITDA near ${money(r.est)}, against a consensus of ${money(r.mkt)}.${smell ? ' A footnote observes that receivables have grown twice as fast as sales, and that nobody would say why.' : ''}${tr ? ` Our consultants put the trial at ${pct(r.trialOdds, 0)}.` : ''}`, est: r.est, mkt: r.mkt, gap: r.gap, cost: q.cost };
}
function umber(S) { // weekly: now and then a letter with no return address
  const E = evt(S); for (const k in E.offers) if (E.offers[k].exp < S.day) delete E.offers[k];
  if (S.day - E.letter < 45 || !chance(S, .13)) return; const P = S.ents.P.port.eq, pool = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !mine(c) && !seated(S, 'P', c) && nextReport(S, c) - S.day > 8 && !(S.flags.tips?.[c.id]?.exp >= S.day));
  const co = pickW(S, pool, (c) => (E.rot[c.id] ? 4 : E.trials[c.id] ? 4 : c.hid ** 2 * 1500) * (P[c.id] || S.watch.includes(c.id) ? 4 : 1) * (mcap(c) > 200 ? 1 : .3) + .01); if (!co) return; E.letter = S.day;
  const px = sig(tipCost(S, co) * rrange(S, .6, .95), 2), exp = S.day + 10, t = pick(S, HEADLINES.insider_tip); if (ent(S, 'P').cash < px && buyingPower(S, 'P') < px) return; E.offers[co.id] = { px, exp };
  inbox(S, { from: 'Mr. Umber', subj: fillTpl(t.h, { co: co.name }), body: `${fillTpl(t.b, { co: co.name })} The enclosed card says ${money(px)}, and gives the name of a bench. The company reports on ${fmtDate(S, nextReport(S, co))}.`, acts: [{ label: `Meet him (${money(px)})`, act: { type: 'tip.buy', co: co.id }, tone: 'bad' }, { label: 'Burn the letter', act: { type: 'tip.pass', co: co.id } }], exp, def: null, pause: true, kind: 'tip', cos: [co.id] });
}

// ---------- clock ----------
function daily(S) {
  // Results come out after the close; the price should not wait until tomorrow to have read them.
  const out = S.order.filter((id) => S.cos[id].status === 'public' && S.day % DAYS_QTR === S.cos[id].rd); if (out.length) reprice(S, out);
  followUps(S); lateClaims(S);
  if (chance(S, .27)) drawEvent(S);
  if (chance(S, 1.15 / DAYS_YR)) geoShock(S); if (chance(S, 4.1 / DAYS_YR)) industryEvent(S);
  if (S.day % 2) filler(S); if (S.day % 5 === 4) weeklyWrap(S);
}
function weekly(S) { barometers(S); preannounce(S); trialDesk(S); seedFraud(S); ipoDesk(S); shells(S); umber(S); }

export default {
  daily, weekly, yearly: housekeeping,
  actions: {
    'tip.buy': { run: buyTip }, 'tip.pass': { run: (S, a) => { if (S.flags.evt?.offers) delete S.flags.evt.offers[a.co]; return { ok: true, msg: 'You received no letter. It burned well.' }; } },
    'research.buy': { run: buyResearch }, 'ev.choose': { run: choose },
  },
};
