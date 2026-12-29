// Corporate surgery: moving divisions, absorbing companies, spinning off, floating, killing.
// These are mechanical and balance-sheet-correct. Whether they *should* happen is decided elsewhere.
import { IND } from '../data/industries.js';
import { rnd, rndn, rrange, chance, clamp, sig, sum, hash, DAYS_YR } from './util.js';
import { H } from './hooks.js';
import { ent, cash, moveShares, addDebt, removeDebt, moveDebt, debtsOf, totalDebt, publicFloat, refreshControl, isCo, uid, issueShares, cashOutEquity, wipeEquity, owedBy, payOwed, accrued, reduceDebt, pos } from './ledger.js';
import { inbox } from './news.js';
import { segEV, coRev, capital, equityValue, hazard, repriceDebt, shadowNotch, trueEbitda, portMV, assetVol } from './valuation.js';
import { makeCompany, depLife, newSeg } from './state.js';
import { fatOf, mixFat, relist } from './company.js';

const SPOKEN = new Set(['ST', 'PUB', 'MIP', 'SEC', 'P']); // the books use these for the scattered lenders, the public, a management plan and the regulator
export function newTicker(S, name) {
  const w = name.toUpperCase().replace(/[^A-Z ]/g, '').split(/\s+/).filter((x) => !['THE', 'OF', 'AND', 'INC', 'CORP'].includes(x)), all = w.join('');
  const c = [w.map((x) => x[0]).join('').slice(0, 4), all.slice(0, 4), all.slice(0, 3), (w[0] || 'X').slice(0, 2) + (w[1] || 'CO').slice(0, 2)];
  for (const t of c) if (t.length >= 2 && !SPOKEN.has(t) && !S.cos[t] && !S.ents[t] && !S.cmd[t] && !IND[t]) return t;
  for (let i = 0; i < 999; i++) { const t = (all.slice(0, 2) || 'XX') + String.fromCharCode(65 + Math.floor(rnd(S) * 26)) + String.fromCharCode(65 + Math.floor(rnd(S) * 26)); if (!SPOKEN.has(t) && !S.cos[t] && !S.ents[t] && !S.cmd[t] && !IND[t]) return t; }
}
// Balance-sheet assets that travel with a segment, pro rata to revenue x capital intensity.
export function segBook(co, seg) {
  const w = (s) => s.rev * IND[s.ind].da * depLife(s.ind), W = sum(co.segs, w) || 1, R = coRev(co) || 1;
  const ppe = co.ppe * w(seg) / W, nwT = sum(co.segs, (s) => s.rev * IND[s.ind].nwc), nwc = Math.abs(nwT) > 1e-9 ? co.nwc * (seg.rev * IND[seg.ind].nwc) / nwT : 0, intang = co.intang * seg.rev / R;
  return { ppe, nwc, intang, book: ppe + nwc + intang };
}
// Sell a division for cash. `to` is a company id, or null for an unlisted buyer who takes it away.
export function sellSegment(S, from, segId, to, price, feePct = .012) {
  const seg = from.segs.find((s) => s.id === segId); if (!seg || from.segs.length < 2) return null;
  const b = segBook(from, seg); from.segs = from.segs.filter((s) => s !== seg);
  from.ppe -= b.ppe; from.nwc -= b.nwc; from.intang -= b.intang; seg.silo = null;
  cash(S, from.id, price, 'ma'); cash(S, from.id, -price * feePct, 'fee'); from.qx.fee += price * feePct; from.qx.one += price - b.book; from.qx.dg = (from.qx.dg || 0) + price - b.book;
  if (to) { const T = S.cos[to]; T.fat = mixFat(T, [seg], fatOf(from)); T.segs.push(seg); T.ppe += b.ppe; T.nwc += b.nwc; T.intang += Math.max(0, price - b.ppe - b.nwc); mergeSame(T); cash(S, to, -price, 'ma'); }
  if (!from.segs.some((s) => s.ind === from.ind)) from.ind = [...from.segs].sort((x, y) => y.rev - x.rev)[0].ind;
  return { seg, gain: price - b.book };
}
// Remove a company from the world. Any remaining holders of equity or debt are written off, so
// settle consideration first (cashOutEquity, share exchange, reduceDebt...).
export function killCompany(S, co, info = {}) {
  if (co.pv && !co.pv.gone) delete co.pv; // one that was in play leaves like any other. One that was not keeps its page on the register
  H.onDelist?.(S, co, info);
  if (co.owed) payOwed(S, co, clamp(co.cash / owedBy(co), 0, 1)); wipeEquity(S, co); for (const d of debtsOf(S, co)) removeDebt(S, d);
  for (const k of Object.keys(co.port.eq)) { const t = S.cos[k]; if (t) { moveShares(S, co.id, t, -co.port.eq[k].q, t.px, { noTax: true }); } }
  for (const k of Object.keys(co.port.debt)) moveDebt(S, co.id, 'ST', S.debts[k], co.port.debt[k].q, S.debts[k].px, { noTax: true });
  co.port = { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] };
  for (const id of S.order) { const c = S.cos[id], x = c.owed?.[co.id]; if (x) { const { [co.id]: _, ...o } = c.owed; c.owed = { ...o, ST: (o.ST || 0) + x }; } } // interest still due to it goes to whoever bought the claim
  co.status = 'dead'; co.diedDay = S.day; co.ctrl = null; co.cash = 0; S.orders = S.orders.filter((o) => o.co !== co.id && o.eid !== co.id);
}
// Until this was fixed a company could be listed under ST, the name the books use for every scattered lender in the world, and was then paid all their interest and principal.
// It gets a ticker of its own, gives back paper that was never its own, and is bought out from off the board at its last price, so that nobody who dealt in it in good faith loses by the repair.
export function unST(S) {
  const co = S.cos.ST, id = newTicker(S, co.name), swap = (o) => { if (o && Object.hasOwn(o, 'ST')) { o[id] = o.ST; delete o.ST; } }, is = (o, ...ks) => { for (const k of ks) if (o?.[k] === 'ST') o[k] = id; }, deep = (o) => { if (!o || typeof o !== 'object') return; if (!Array.isArray(o)) swap(o); for (const k in o) if (o[k] === 'ST') o[k] = id; else deep(o[k]); };
  co.port.debt = {}; swap(S.cos); co.id = id; S.order = S.order.map((i) => (i === 'ST' ? id : i)); for (const i of co.debt) if (S.debts[i]) S.debts[i].co = id;
  for (const m of [S.ents, S.cos]) for (const k in m) { const e = m[k]; deep(e.port.eq); deep(e.port.opt); deep(e.port.swp); swap(e.holders); is(e, 'ctrl', 'par', 'boardBy'); is(e.was, 'who'); }
  deep(S.orders); deep(S.flags); for (const n of S.news) deep(n); for (const m of S.inbox) deep(m); for (const c of [...S.cases, ...S.suits]) { is(c, 'co', 'tgt', 'by'); if (Array.isArray(c.cos)) c.cos = c.cos.map((i) => (i === 'ST' ? id : i)); if (c.kind !== 'lmt') is(c, 'dft'); } for (const l of S.lmts) { is(l, 'co', 'by'); is(l.spec, 'co', 'by'); } // a tally of votes, interest owed and a suit by "the lenders" mean the scattered lenders, and stay as they are
  for (const d of S.deals) if (['tgt', 'by', 'root'].some((k) => d[k] === 'ST')) { const t = S.cos[d.tgt === 'ST' ? id : d.tgt]; if (t) t.deal = null; } S.deals = S.deals.filter((d) => !['tgt', 'by', 'root'].some((k) => d[k] === 'ST')); if (!['public', 'private'].includes(co.status)) return co;
  S.lmts = S.lmts.filter((l) => l.co !== id || l.done); const px = co.px, held = pos(S, 'P', id), kin = S.order.map((i) => S.cos[i]).filter((c) => c !== co && c.port.eq[id] && c.ctrl === 'P').length; for (const d of debtsOf(S, co)) if (d.face > 0) { cash(S, id, d.face, 'eqiss'); reduceDebt(S, d, d.face, 1); }
  cashOutEquity(S, co, px); killCompany(S, co, { kind: 'cash', px }); for (const c of Object.values(S.cos)) if (c.status !== 'dead') refreshControl(S, c);
  inbox(S, { from: 'The clearing house', subj: `${co.name}: a correction`, body: `${co.name} was listed under a ticker that the clearing house also uses for lenders it cannot name, and has been receiving everybody else's coupons. It has been bought out at its last price, $${px.toFixed(2)} a share, and its loans repaid at par.${held || kin ? ' Your position was settled at that price.' : ' You held no shares in it.'} The clearing house regards the matter as closed and would prefer that you did too.`, pause: false, kind: 'note' }); return co;
}
// A private company goes by a code of five letters, which is no ticker. When it is floated it gets a proper one, and everything that called it by the old name is told: holdings, orders, offers, suits, letters, options, the
// notes other modules keep. Its loans keep their numbers. In the municipal book ST is a holder, so that is mended by the three places where a company stands and never by a walk.
export function rename(S, old, id) {
  const co = S.cos[old], muni = S.muni, part = (s) => (s.includes(old) ? s.split(/([:|,])/).map((x) => (x === old ? id : x)).join('') : s), seen = new Set();
  const walk = (o) => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) if (typeof o[i] === 'string') { if (o[i] === old) o[i] = id; } else walk(o[i]); return; } for (const k of Object.keys(o)) { const v = o[k]; if (typeof v === 'string') { if (v === old || v.length < 40 && /[:|]/.test(v)) o[k] = part(v); } else walk(v); const n = part(k); if (n !== k) { o[n] = o[k]; delete o[k]; } } };
  delete S.muni; try { walk(S); } finally { if (muni) S.muni = muni; } for (const L of muni ? [...Object.values(muni.is).map((x) => x.emp), muni.ab, Object.values(muni.ask)] : []) for (const x of L) if (x?.co === old) x.co = id; if (S.pv) S.pv.was[old] = id; return co;
}
// Money the owner has lately put into a company he may sell. Whoever buys it pays a dollar for it, and no premium on top until it has been there as long as he has to have been there himself (deals.js shopTerms). A private company needs
// none of this: its premium is on the business, and a dollar of cash is not business.
// It counts by whatever road it comes: as money, or as a business of his own that the company buys from him for less than it is worth.
export const putIn = (S, co, amt) => { if (!co.pv && amt > 0) co.fresh = [...(co.fresh || []).filter((x) => S.day - x.d < 2 * DAYS_YR), { d: S.day, amt }]; };
// ---------- the quarter's books, for those who try things out on a copy ----------
// The market allows at once for the tax on whatever a company does in the quarter, and for the interest owed on paper it retires
// (valuation.js unbooked). A preview has to leave the same marks on its copy as the action leaves on the company.
export const note = (c, k, amt) => { c.qx = { ...c.qx, [k]: (c.qx[k] || 0) + amt }; };
export const owes = (S, c, D, face) => { const x = Math.min(face, D.face - (D.holders[D.co] || 0)) * accrued(S, D); if (x > 0) c.owed = { ...c.owed, ST: (c.owed?.ST || 0) + x }; };
// What the market did not know of either, it does not learn from a merger: it goes on believing the two estimates, added up. Results day tells it.
function unseen(A, B) {
  const both = { segs: [...A.segs, ...B.segs.map((s) => ({ ...s, silo: null }))].map((s) => ({ ...s })) }; mergeSame(both); const t = trueEbitda(both), x = [A, B].reduce((v, c) => v + Math.abs(trueEbitda(c)) * (Math.exp(c.hid || 0) - 1), 0); return Math.abs(t) > 1e-6 ? clamp(Math.log(Math.max(.4, 1 + x / Math.abs(t))), -.45, .45) : 0;
}
export function pooled(A, B) { // what A's books say when B has been folded into them, as absorb() leaves them
  const add = (x, y) => { const o = { ...x }; for (const k in y) if (k !== 'wk' && !(k === 'cx' && o.cx == null)) o[k] = (o[k] || 0) + (y[k] || 0); return o; }; // the quarter B was part-way through closes with A's
  return { ppe: A.ppe + B.ppe, nwc: A.nwc + B.nwc, intang: A.intang + B.intang, nol: A.nol + B.nol * .6, taxDue: (A.taxDue || 0) + (B.taxDue || 0), hid: unseen(A, B), qx: add(A.qx, B.qx), ac: add(A.ac, B.ac), owed: A.owed || B.owed ? add(A.owed, B.owed) : null }; // tax losses: section 382 haircut
}
// Fold B into A after B's shareholders have been paid. `paid` = total consideration, for goodwill.
// The later payment promised to a private company's seller falls due in full when the business goes to somebody else, or into another company. What was booked for it was only what it was expected to cost.
export const owedLater = (co) => (co.pv?.earn ? Math.max(0, co.pv.earn.max - co.pv.earn.book) : 0);
export function absorb(S, A, B, paid) {
  H.onAbsorb?.(S, A, B);
  if (B.pv?.earn) { B.otherL += owedLater(B); delete B.pv.earn; }
  const bookB = B.cash + B.nwc + B.ppe + B.intang + portMV(S, B) - totalDebt(S, B) - B.otherL;
  const { owed, ...books } = pooled(A, B); A.fat = mixFat(A, B.segs, fatOf(B)); for (const s of B.segs) A.segs.push({ ...s, silo: null }); mergeSame(A); // copies: the target keeps a frozen record of itself
  A.cash += B.cash; A.cf.ma = (A.cf.ma || 0) + B.cash; B.cash = 0;
  Object.assign(A, books, { intang: A.intang + Math.max(0, B.intang + paid - bookB), otherL: A.otherL + B.otherL }); B.taxDue = 0; B.qx = { int: 0, div: 0, inv: 0, one: 0, fee: 0 }; // owed is dealt with below
  for (const d of debtsOf(S, B)) { d.co = A.id; d.silo = null; A.debt.push(d.id); if (d.conv) d.conv = null; } B.debt = [];
  for (const k of Object.keys(B.port.eq)) { const t = S.cos[k], p = B.port.eq[k]; if (!t) continue; const q = p.q, c = t === A ? 0 : t.px; moveShares(S, B.id, t, -q, c, { noTax: true }); if (t === A) A.shares -= q; else moveShares(S, A.id, t, q, t.px); }
  for (const k of Object.keys(B.port.debt)) { const D = S.debts[k], q = B.port.debt[k].q; if (D.co === A.id) { moveDebt(S, B.id, null, D, q, D.px, { noTax: true, flat: true }); D.face -= q; if (D.face < 1e-6 && D.kind !== 'RCF') removeDebt(S, D); } else moveDebt(S, B.id, A.id, D, q, D.px, { noTax: true, flat: true }); }
  for (const k in B.port.gov) { const p = B.port.gov[k], t = A.port.gov[k]; if (t) { t.q += p.q; t.cost += p.cost; } else A.port.gov[k] = p; }
  for (const k of ['fut', 'opt', 'swp']) A.port[k].push(...B.port[k]); B.port = { eq: {}, debt: {}, gov: {}, fut: [], opt: [], swp: [] };
  B.cf = {};
  for (const id of S.order) { const c = S.cos[id], x = c.owed?.[B.id]; if (x) { const { [B.id]: _, ...o } = c.owed; c.owed = { ...o, [A.id]: (o[A.id] || 0) + x }; } } // interest due to B is now due to A, and what B owed A owes
  if (B.owed) { const o = { ...A.owed }; for (const k in B.owed) o[k] = (o[k] || 0) + B.owed[k]; A.owed = o; delete B.owed; } if (A.owed?.[A.id]) { const { [A.id]: _, ...o } = A.owed; A.owed = o; }
}
export function mergeSame(co) { // combine same-industry divisions, revenue-weighted
  const out = []; for (const s of co.segs) { const t = out.find((x) => x.ind === s.ind && !x.silo && !s.silo); if (!t) { out.push(s); continue; } const w = t.rev + s.rev; for (const k of ['q', 'g', 'mgn']) t[k] = (t[k] * t.rev + s[k] * s.rev) / w; if (t.dent || s.dent) t.dent = ((t.dent || 0) * t.rev + (s.dent || 0) * s.rev) / w; if (s.rev > t.rev) t.name = s.name; t.rev = w; } co.segs = out;
}
// Share-for-share exchange: every holder of B receives `ratio` A shares per B share (A issues them).
export function exchangeShares(S, B, A, ratio, cashPer = 0, exclude = null) {
  let issued = 0;
  for (const k of Object.keys(B.holders)) { const q = B.holders[k]; if (k === exclude) continue; const p = ent(S, k).port.eq[B.id], avg = p.cost / p.q, day = p.day; moveShares(S, k, B, -q, avg, { noTax: true }); if (cashPer) cash(S, k, q * cashPer, isCo(S, k) ? 'inv' : 'trade'); if (ratio) { moveShares(S, k, A, q * ratio, Math.max(0, (avg - cashPer) / ratio)); const n = ent(S, k).port.eq[A.id]; if (n && Math.abs(n.q - q * ratio) < 1e-9) n.day = day; issued += q * ratio; } }
  for (const k in S.ents) { const p = S.ents[k].port.eq[B.id]; if (p && p.q < 0) { const q = p.q, avg = p.cost / p.q; moveShares(S, k, B, -q, avg, { noTax: true }); cash(S, k, q * cashPer, 'trade'); if (ratio) moveShares(S, k, A, q * ratio, (avg - cashPer) / ratio); } }
  const pub = Math.max(0, B.shares - sum(Object.keys(B.holders), (k) => B.holders[k])) ; issued = B.shares * ratio - (exclude ? (B.holders[exclude] || 0) * ratio : 0); A.shares += issued; return { issued, pub };
}
// Spin divisions into a new listed company owned by the parent's holders in proportion.
export function spinOff(S, co, segIds, { name, ticker, debt = 0, cashIn = 0, ceo } = {}) {
  const segs = co.segs.filter((s) => segIds.includes(s.id)); if (!segs.length || segs.length === co.segs.length) return null;
  const b = segs.map((s) => segBook(co, s)), lead = [...segs].sort((x, y) => y.rev - x.rev)[0]; name ||= lead.name.replace(/ (division|group|unit)$/i, '') + ' Corp.';
  co.segs = co.segs.filter((s) => !segs.includes(s)); for (const s of segs) s.silo = null;
  const N = makeCompany(S, { id: ticker || newTicker(S, name), name, ind: lead.ind, segs, hq: co.hq, desc: `Spun out of ${co.name}.`, otherL: co.otherL * .15, cash: 0, ceo, fat: fatOf(co), lax: co.lax || 0 });
  N.ppe = sum(b, (x) => x.ppe); N.nwc = sum(b, (x) => x.nwc); N.intang = sum(b, (x) => x.intang); co.ppe -= N.ppe; co.nwc -= N.nwc; co.intang -= N.intang; co.otherL *= .85;
  if (cashIn) { cash(S, co.id, -cashIn, 'ma'); cash(S, N.id, cashIn, 'eqiss'); }
  N.sent = co.sent * .5; N.shares = co.shares; N.parent = co.id; return N; // caller may add debt to N, then call distributeSpin
}
export function distributeSpin(S, co, N) { // hand the new shares out and split cost basis by value
  const k = capital(S, N); N.px = N.p0 = Math.max(.01, equityValue(k.V, k.D, k.vol) / N.shares); N.adv = N.shares * .008; const f = clamp(N.px / Math.max(co.px, .01), .01, .95);
  const give = (id, q) => { const p = ent(S, id).port.eq[co.id], c = p.cost * f, day = p.day; p.cost -= c; moveShares(S, id, N, q, c / q); const n = ent(S, id).port.eq[N.id]; if (n) n.day = day; };
  for (const id of Object.keys(co.holders)) give(id, co.holders[id]); for (const id in S.ents) { const p = S.ents[id].port.eq[co.id]; if (p && p.q < 0) give(id, p.q); }
  if (!co.segs.some((s) => s.ind === co.ind)) co.ind = [...co.segs].sort((x, y) => y.rev - x.rev)[0].ind;
  settleNew(S, N); refreshControl(S, N); return N;
}
export function settleNew(S, co) { const k = capital(S, co); co.h = hazard(S, k.V, k.D, k.vol, 2); co.rat = shadowNotch(S, co); repriceDebt(S, co, k); co.adv ||= publicFloat(co) * .006; }
// Create and float a brand-new company. owner keeps `keep` of the shares (null = pre-IPO holders).
export function listNew(S, spec, { raise = 0, owner = null, keep = 0 } = {}) {
  const co = makeCompany(S, { ...spec, id: spec.id || newTicker(S, spec.name) }), k = capital(S, co), E = Math.max(1, equityValue(k.V + raise, k.D, k.vol));
  const px = clamp(sig(rrange(S, 9, 32), 3), 1, 90); co.shares = sig(E / px, 4); co.px = co.p0 = px; co.cash += raise; co.cf.eqiss = raise; co.adv = co.shares * .012;
  if (owner && keep) moveShares(S, owner, co, co.shares * keep, px); settleNew(S, co); refreshControl(S, co); return co;
}
export function goPrivate(S, co, info = {}) { co.status = 'private'; co.flow = 0; S.orders = S.orders.filter((o) => o.co !== co.id); H.onDelist?.(S, co, { ...info, kind: 'private', px: co.px }); delete co.did; delete co.mem; delete co.own; } // info.deal: the bid that did it. Off the tape nobody remembers what moved the price
// What a share of a private company is worth to people who know that it will have to pay for being listed.
export function asListed(S, co) { const c = { ...co, segs: co.segs.map((s) => ({ ...s })) }; relist(c); const k = capital(S, c); return Math.max(equityValue(k.V, k.D, k.vol), k.V * .0015) / co.shares; }
export function goPublic(S, co, primary, secondaryFrom, secondaryQ, px) { // IPO of an existing private company
  if (co.status === 'private') relist(co); co.status = 'public'; co.flow = 0; delete co.did; delete co.mem; delete co.own; if (primary > 0) issueShares(S, co, primary, px, 'PUB', .055);
  if (secondaryQ > 0) { moveShares(S, secondaryFrom, co, -secondaryQ, px); cash(S, secondaryFrom, secondaryQ * px * .945, isCo(S, secondaryFrom) ? 'inv' : 'trade'); }
  co.px = px; co.adv = publicFloat(co) * .012; refreshControl(S, co); if (co.pv) { H.onFloat?.(S, co); co.listed = S.day; delete co.pv; rename(S, co.id, newTicker(S, co.name)); }
}
