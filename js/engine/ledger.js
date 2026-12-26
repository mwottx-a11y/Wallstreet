// The books. Every movement of cash, shares, or debt goes through this file, so ownership
// registries and portfolios can never disagree. Nothing here decides anything; it only records.
import { H } from './hooks.js';
import { DAYS_YR } from './util.js';

export const ent = (S, id) => S.ents[id] || S.cos[id] || null;
export const isCo = (S, id) => !!S.cos[id];
export const nameOf = (S, id) => (id === 'PUB' ? 'Public shareholders' : id === 'ST' ? 'Dispersed holders' : ent(S, id)?.name || id);
export const newPort = () => ({ eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] });
export const uid = (S, p) => p + (S.nid = (S.nid || 0) + 1);

// ---------- cash ----------
// cat for companies: ops | capex | int | tax | div | bb | eqiss | debt | inv | ma | fee | other
// cat for people:    trade | inc | int | tax | fee | deal | margin | other
export function cash(S, eid, amt, cat = 'other') {
  const e = ent(S, eid);
  if (!e || !isFinite(amt)) { if (!isFinite(amt)) throw new Error(`cash: bad amount ${amt} for ${eid} (${cat})`); return; }
  e.cash += amt;
  e.cf[cat] = (e.cf[cat] || 0) + amt;
}
export function pay(S, from, to, amt, cat = 'other', cat2 = cat) { cash(S, from, -amt, cat); if (ent(S, to)) cash(S, to, amt, cat2); }

// ---------- realised gains and personal tax ----------
// People accrue tax on realised gains and income; companies fold gains into pre-tax income.
export function realize(S, eid, gain, heldDays = 0) {
  const e = ent(S, eid); if (!e) return;
  if (isCo(S, eid)) { e.qx.inv += gain; return; }
  if (!e.tax) return;
  if (heldDays >= DAYS_YR) e.tax.lt += gain; else e.tax.st += gain;
  e.stats && (e.stats.realized += gain);
}
export function income(S, eid, amt, kind = 'ord') { // interest and dividends, cash included
  const e = ent(S, eid); if (!e) return;
  if (isCo(S, eid)) { cash(S, eid, amt, 'inv'); e.qx[kind === 'div' ? 'div' : 'int'] += amt; return; }
  cash(S, eid, amt, 'inc');
  if (e.tax) e.tax[kind === 'div' ? 'div' : 'ord'] += amt;
}

// ---------- shares ----------
// co.holders[eid] = long shares held by tracked entities. Public float is the residual.
// Shorts live in the shorter's portfolio as negative q and in co.short (total borrowed).
export function heldLong(co) { let s = 0; for (const k in co.holders) s += co.holders[k]; return s; }
export const publicFloat = (co) => Math.max(0, co.shares + (co.short || 0) - heldLong(co));
export const pos = (S, eid, coId) => ent(S, eid)?.port.eq[coId]?.q || 0;

export function moveShares(S, eid, co, dq, price, opts = {}) {
  // Adjust eid's position by dq shares at `price`. The caller moves the cash.
  const e = ent(S, eid); if (!e || !dq) return 0;
  const P = e.port.eq;
  const p = P[co.id] || (P[co.id] = { q: 0, cost: 0, day: S.day });
  let gain = 0;
  if (p.q === 0 || Math.sign(p.q) === Math.sign(dq)) { // opening or adding
    p.day = p.q ? (p.day * Math.abs(p.q) + S.day * Math.abs(dq)) / (Math.abs(p.q) + Math.abs(dq)) : S.day;
    p.cost += dq * price; p.q += dq;
  } else { // reducing, possibly through zero
    const close = Math.min(Math.abs(dq), Math.abs(p.q)) * Math.sign(dq), avg = p.cost / p.q;
    gain = -close * (price - avg);
    if (!opts.noTax) realize(S, eid, gain, p.q > 0 ? S.day - p.day : 0);
    p.cost += close * avg; p.q += close;
    const rest = dq - close;
    if (Math.abs(rest) > 1e-9) { p.q = rest; p.cost = rest * price; p.day = S.day; }
  }
  if (Math.abs(p.q) < 1e-7) delete P[co.id];
  syncHolder(S, eid, co);
  return gain;
}
export function syncHolder(S, eid, co) {
  const e = ent(S, eid), q = e?.port.eq[co.id]?.q || 0;
  if (q > 0) co.holders[eid] = q; else delete co.holders[eid];
  let sh = 0; for (const k in S.ents) { const x = S.ents[k].port.eq[co.id]; if (x && x.q < 0) sh -= x.q; }
  co.short = sh;
  H.onStake?.(S, co, eid);
}
export function transferShares(S, from, to, co, q, price, cat = 'trade') { // negotiated block; either side may be 'PUB'
  if (from !== 'PUB') { moveShares(S, from, co, -q, price); cash(S, from, q * price, isCo(S, from) ? 'inv' : cat); }
  if (to !== 'PUB') { moveShares(S, to, co, q, price); cash(S, to, -q * price, isCo(S, to) ? 'inv' : cat); }
  refreshControl(S, co);
}
export function issueShares(S, co, q, price, to = 'PUB', feePct = 0) { // primary issuance for cash
  co.shares += q;
  cash(S, co.id, q * price * (1 - feePct), 'eqiss');
  if (to !== 'PUB') { moveShares(S, to, co, q, price); cash(S, to, -q * price, isCo(S, to) ? 'inv' : 'trade'); }
  refreshControl(S, co);
}
export function retireShares(S, co, q, price, from = 'PUB', cat = 'bb') { // company buys back and cancels
  if (from !== 'PUB') { q = Math.min(q, pos(S, from, co.id)); moveShares(S, from, co, -q, price); cash(S, from, q * price, isCo(S, from) ? 'inv' : 'trade'); }
  else q = Math.min(q, publicFloat(co));
  co.shares -= q;
  cash(S, co.id, -q * price, cat);
  refreshControl(S, co);
  return q;
}
export function wipeEquity(S, co) { // all existing shares cancelled for no consideration
  for (const k of Object.keys(co.holders)) moveShares(S, k, co, -co.holders[k], 0);
  for (const k in S.ents) { const x = S.ents[k].port.eq[co.id]; if (x) moveShares(S, k, co, -x.q, 0); }
  co.holders = {}; co.short = 0;
}
export function cashOutEquity(S, co, price, payer = null) { // every share converts to cash
  for (const k of Object.keys(co.holders)) { const q = co.holders[k]; if (k === payer) continue; moveShares(S, k, co, -q, price); cash(S, k, q * price, isCo(S, k) ? 'inv' : 'trade'); }
  for (const k in S.ents) { const x = S.ents[k].port.eq[co.id]; if (x && x.q < 0) { const q = x.q; moveShares(S, k, co, -q, price); cash(S, k, q * price, 'trade'); } }
}

// ---------- control ----------
// co.ctrl is the *ultimate* controller: a person, a raider, or a company nobody controls.
export function root(S, eid) {
  for (let i = 0; i < 12; i++) { const c = S.cos[eid]; if (!c || !c.ctrl) return eid; eid = c.ctrl; }
  return eid;
}
export function votesBy(S, co) { const m = {}; for (const k in co.holders) { const r = root(S, k); m[r] = (m[r] || 0) + co.holders[k]; } return m; }
export function groupStake(S, eid, co) { let s = 0; for (const k in co.holders) if (k === eid || root(S, k) === eid) s += co.holders[k]; return co.shares > 0 ? s / co.shares : 0; }
export const controls = (S, eid, coId) => eid === coId || S.cos[coId]?.ctrl === eid;
export const groupOf = (S, eid) => S.order.filter((id) => S.cos[id].ctrl === eid && S.cos[id].status !== 'dead');
let depth = 0; // a change of control cascades to everything the company itself controls
export function refreshControl(S, co) {
  if (co.status === 'dead') return;
  if (co.status === 'ch11') return; // the court is in charge
  const v = votesBy(S, co); let best = null, bq = 0;
  for (const k in v) if (v[k] > bq && k !== co.id) { bq = v[k]; best = k; }
  const was = co.ctrl;
  let now = null;
  if (best && bq > co.shares * .5) now = best;
  else if (co.boardBy && (v[co.boardBy] || 0) >= co.shares * .08) now = co.boardBy; // board won by proxy fight
  if (!now) co.boardBy = null;
  if (now !== was) { if (was) co.was = { who: was, d: S.day }; co.ctrl = now; co.ctrlDay = S.day; // was: the last controller, and when it let go
    H.onControl?.(S, co, was, now); if (depth < 6) { depth++; try { for (const k of Object.keys(co.port.eq)) if (S.cos[k] && k !== co.id) refreshControl(S, S.cos[k]); } finally { depth--; } } }
}

// ---------- debt ----------
// D.holders[eid] = face held. 'ST' is the dispersed remainder. Sum always equals D.face.
export const debtsOf = (S, co) => co.debt.map((i) => S.debts[i]).filter(Boolean);
export const totalDebt = (S, co) => { let s = 0; for (const i of co.debt) s += S.debts[i]?.face || 0; return s; };
export function addDebt(S, co, d) {
  const D = { id: uid(S, co.id + '-'), co: co.id, kind: 'NOTE', rank: 40, silo: null, face: 0, commit: 0, fix: true, cpn: .06, issued: S.day, ad: S.day, mat: S.day + 1820,
    amort: 0, callDay: S.day, callPrem: 0, pik: false, claimX: 1, guar: null, conv: null, docs: {}, holders: {}, px: 1, rec: .4, ytm: .06, h: .02, hist: [], ...d };
  const held = Object.values(D.holders).reduce((a, b) => a + b, 0);
  if (D.face - held > 1e-9) D.holders.ST = (D.holders.ST || 0) + D.face - held;
  S.debts[D.id] = D; co.debt.push(D.id);
  for (const k in D.holders) syncDebt(S, k, D, D.px);
  return D;
}
function syncDebt(S, eid, D, price, dface = null) {
  const e = ent(S, eid); if (!e) return;
  const f = D.holders[eid] || 0, p = e.port.debt[D.id];
  if (f <= 1e-9) { delete D.holders[eid]; delete e.port.debt[D.id]; return; }
  if (!p) e.port.debt[D.id] = { q: f, cost: f * price, day: S.day };
  else { const d = f - p.q; if (d > 0) { p.day = (p.day * p.q + S.day * d) / f; p.cost += d * price; } else p.cost *= p.q > 0 ? f / p.q : 0; p.q = f; }
}
// Transfers face. The caller moves the price; the interest accrued on it is settled here, so that no path can
// forget it: a buyer pays the seller for the days already run, and an issuer retiring paper owes them (see owe).
// opts.flat: no settlement, because the paper is cancelled for nothing or passes to a successor with its interest.
export function moveDebt(S, from, to, D, face, price, opts = {}) {
  face = Math.min(face, D.holders[from] || 0); if (face <= 0) return 0;
  const e = ent(S, from), p = e?.port.debt[D.id], ai = opts.flat ? 0 : face * accrued(S, D);
  if (p && !opts.noTax) realize(S, from, face * (price - p.cost / p.q), S.day - p.day);
  D.holders[from] -= face; if (D.holders[from] < 1e-9) delete D.holders[from];
  syncDebt(S, from, D, price);
  if (to) { D.holders[to] = (D.holders[to] || 0) + face; syncDebt(S, to, D, price); }
  if (ai > 0) { if (to) { income(S, from, ai); income(S, to, -ai); } else if (from !== D.co) owe(S, S.cos[D.co], from, ai); }
  return face;
}
export function reduceDebt(S, D, face, price, cat = 'debt', from = null) {
  // Issuer retires face pro rata (or from one holder) at `price`, paying holders in cash. Interest to date follows with the next coupons.
  const co = S.cos[D.co]; face = Math.min(face, from ? D.holders[from] || 0 : D.face); if (face <= 0) return 0;
  const share = face / D.face;
  for (const k of Object.keys(D.holders)) {
    if (from && k !== from) continue;
    const f = from ? face : D.holders[k] * share;
    moveDebt(S, k, null, D, f, price); if (ent(S, k)) cash(S, k, f * price, isCo(S, k) ? 'inv' : 'trade');
  }
  D.face -= face; cash(S, co.id, -face * price, cat);
  if (price !== 1) co.qx.one += face * (1 - price); // cancellation-of-debt income (or premium expense)
  if (D.face < 1e-6 && D.kind !== 'RCF') removeDebt(S, D);
  return face;
}
export function drawDebt(S, D, amt) { // revolver draw, funded pro rata by its holders
  const co = S.cos[D.co]; amt = Math.min(amt, Math.max(0, D.commit - D.face)); if (amt <= 0) return 0;
  const src = D.face > 1e-9 ? { ...D.holders } : { ...(D.lenders || { ST: 1 }) }; const tot = Object.values(src).reduce((a, b) => a + b, 0) || 1;
  for (const k in src) { const f = amt * src[k] / tot; D.holders[k] = (D.holders[k] || 0) + f; syncDebt(S, k, D, 1); if (ent(S, k)) cash(S, k, -f, isCo(S, k) ? 'inv' : 'trade'); }
  D.ad = D.face > 1e-9 ? (paidTo(S, D) * D.face + S.day * amt) / (D.face + amt) : S.day; // new face starts accruing today
  D.face += amt; cash(S, co.id, amt, 'debt'); return amt;
}
export function removeDebt(S, D) { // extinguish without payment (exchange, discharge). Remaining holders take the loss.
  const co = S.cos[D.co];
  for (const k of Object.keys(D.holders)) moveDebt(S, k, null, D, D.holders[k], 0, { flat: true });
  co.debt = co.debt.filter((i) => i !== D.id); delete S.debts[D.id];
}
export function payHolders(S, D, amt) { // coupon distribution; the caller has already charged the issuer
  if (D.face <= 0) return;
  for (const k in D.holders) { const e = ent(S, k); if (e) income(S, k, amt * D.holders[k] / D.face, 'ord'); }
}

// Old debt repaid early to whoever controls the company, kept for the year that section 547(b)(4)(B) reaches back; ch11.js reads it. Control is
// tested on the day of the payment, because a petition ends it. paid: {eid: $}. cov: value over debt that morning.
export function noteInsider(S, co, D, paid) {
  const l = (co.insPref || []).filter((x) => S.day - x.d <= DAYS_YR); let t = totalDebt(S, co); for (const k in paid) t += paid[k];
  if (co.ctrl) for (const k in paid) if (paid[k] > .01 && k !== co.id && ent(S, k) && root(S, k) === co.ctrl) l.push({ d: S.day, amt: paid[k], to: k, by: co.ctrl, rank: D.rank, cov: Math.round(100 * Math.min(9, (co.v || 0) / Math.max(t, 1e-6))) / 100 });
  if (l.length) co.insPref = l; else delete co.insPref;
}

// ---------- accrued interest ----------
// Interest runs by the day and is paid when the issuer closes its quarter. D.ad is the day it has been paid to
// (a face-weighted average once more is drawn), so face x coupon x (today - D.ad) is always what is owed.
export const cpnOf = (S, D) => (D.fix ? D.cpn : S.mac.short + D.cpn);
export const paidTo = (S, D, back = (((S.day - S.cos[D.co].rd) % 65) + 65) % 65) => D.ad ?? Math.max(D.issued ?? 0, S.day - back); // saves from before D.ad existed fall back to the issuer's last close
// As a fraction of face, on top of the quoted (clean) price. Paper in default trades flat: nothing accrues in
// chapter 11 except on a senior DIP, or while a missed coupon is outstanding.
export function accrued(S, D) {
  const co = S.cos[D.co]; if (!co || co.status === 'dead' || !(D.face > 0) || (co.status === 'ch11' ? D.rank >= 10 : co.dis?.arr > 0)) return 0;
  return cpnOf(S, D) * Math.max(0, S.day - paidTo(S, D)) / DAYS_YR;
}
// co.owed[eid]: interest on paper since redeemed or exchanged, paid out with the next coupons. Replaced rather than
// edited in place, because previews run on shallow copies of the company.
function owe(S, co, eid, amt) { co.owed = { ...co.owed, [eid]: (co.owed?.[eid] || 0) + amt }; }
export const owedBy = (co) => { let s = 0; for (const k in co.owed) s += co.owed[k]; return s; };
export function payOwed(S, co, f = 1) { // f: the share the company can afford. The rest is lost
  for (const k in co.owed) { cash(S, co.id, -co.owed[k] * f, 'int'); if (ent(S, k) && f > 0) income(S, k, co.owed[k] * f); } delete co.owed;
}
export function accruedTo(S, eid) { // everything a holder has earned and not yet been paid
  const P = ent(S, eid)?.port.debt; let s = 0; for (const k in P) { const D = S.debts[k]; if (D) s += P[k].q * accrued(S, D); }
  for (const id of S.order) s += S.cos[id].owed?.[eid] || 0; return s;
}

// ---------- integrity (used by tests and by the debug panel) ----------
export function audit(S) {
  const bad = [], quiet = S.pv?.order || []; // private companies nobody named has a hand in stand on a list of their own (priv.js)
  for (const id of quiet) { const co = S.cos[id]; if (!co) { bad.push(`${id}: on the private register and nowhere else`); continue; } if (S.order.includes(id)) bad.push(`${id}: on both lists`); const named = Object.keys(co.holders).concat(co.debt.flatMap((i) => Object.keys(S.debts[i]?.holders || {}).filter((k) => k !== 'ST'))); if (named.length) bad.push(`${id}: quiet, and ${named[0]} holds some of it`); }
  for (const id of quiet.length ? [...S.order, ...quiet] : S.order) {
    const co = S.cos[id]; if (!co || co.status === 'dead') continue;
    let l = 0; for (const k in co.holders) { l += co.holders[k]; const q = ent(S, k)?.port.eq[id]?.q || 0; if (Math.abs(q - co.holders[k]) > 1e-6) bad.push(`${id}: registry ${k} ${co.holders[k]} != portfolio ${q}`); }
    if (l > co.shares + (co.short || 0) + 1e-6) bad.push(`${id}: holders own ${l} of ${co.shares} shares`);
    if (!(co.shares > 0)) bad.push(`${id}: shares ${co.shares}`);
    if (!isFinite(co.cash) || !isFinite(co.px)) bad.push(`${id}: cash ${co.cash} px ${co.px}`);
    for (const k in co.owed) if (!(co.owed[k] >= 0) || !isFinite(co.owed[k])) bad.push(`${id}: owes ${k} ${co.owed[k]}`);
    for (const i of co.debt) { const D = S.debts[i]; if (!D) { bad.push(`${id}: missing debt ${i}`); continue; } const s = Object.values(D.holders).reduce((a, b) => a + b, 0); if (Math.abs(s - D.face) > 1e-4 * Math.max(1, D.face)) bad.push(`${i}: holders ${s} != face ${D.face}`); if (!isFinite(D.px)) bad.push(`${i}: px ${D.px}`); }
  }
  for (const m of [S.ents, S.cos]) for (const eid in m) {
    const e = m[eid]; if (!isFinite(e.cash)) bad.push(`${eid}: cash ${e.cash}`);
    for (const c in e.port.eq) if (!S.cos[c] || S.cos[c].status === 'dead') bad.push(`${eid}: holds dead equity ${c}`); else if (e.port.eq[c].q > 0 && !S.cos[c].holders[eid]) bad.push(`${eid}: unregistered ${c}`);
    for (const d in e.port.debt) if (!S.debts[d]) bad.push(`${eid}: holds dead debt ${d}`); else if (Math.abs((S.debts[d].holders[eid] || 0) - e.port.debt[d].q) > 1e-4) bad.push(`${eid}: debt ${d} mismatch`);
  }
  return bad;
}
