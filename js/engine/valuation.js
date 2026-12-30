// What things are worth. One set of functions prices equity and debt for the live market and for
// every report, so a projection and the tape can never use different theories of value.
//
//   segment cash flow -> enterprise value -> equity (a call on EV) and default risk -> debt prices
//   recoveries come from waterfall(): the same function the bankruptcy court and the LMT lab use.
import { IND, CMD } from '../data/industries.js';
import { CEO_TRAITS } from '../data/people.js';
import { ncdf, clamp, DAYS_YR, DAYS_QTR } from './util.js';
import { accrued, cpnOf, paidTo, owedBy, controls, seated, root, groupStake } from './ledger.js';

export const BASE10Y = .042;

// ---------- the Treasury curve ----------
export function yld(S, T) { // zero-ish yield for maturity T years
  const m = S.mac, a = .45, n = m.neutral;
  const e = T < .02 ? 1 : (1 - Math.exp(-a * T)) / (a * T);
  return Math.max(.0005, n + (m.short - n) * e + (m.tp + m.lvlShock) * (1 - Math.exp(-T / 5)));
}
export const disc = (S, T) => Math.exp(-yld(S, T) * T);
export const annuity = (r, T) => (Math.abs(r) < 1e-7 ? T : (1 - Math.exp(-r * T)) / r);
export function swapRate(S, T) { // par fixed rate for quarterly pay
  let a = 0; const n = Math.max(1, Math.round(T * 4)), dt = T / n;
  for (let i = 1; i <= n; i++) a += dt * disc(S, i * dt);
  return (1 - disc(S, T)) / a;
}
export function fwdShort(S, T) { const e = .02; return Math.max(0, (yld(S, T + e) * (T + e) - yld(S, T) * T) / e); }

// ---------- segments and enterprise value ----------
export const growX = (g) => clamp(1 + g * 2.6, .7, 1.45); // what expected growth is worth. A little more than the growth that arrives, because people get carried away in both directions
// A business with seg.vc spends its margin on growth: spendOn is what that takes out of the margin (opsWeekly works towards the rest). Whoever values it puts the spending back and pays growVC for
// the growth, which is what the engine's own future is worth when one such company in eleven fails each year. No division of a listed company carries the flag.
export const spendOn = (seg) => (seg.vc && seg.g > 0 ? 6 * seg.g * IND[seg.ind].mgn * (.72 + .56 * seg.q) : 0), growVC = (g) => 1 + 1.6 * g * g;
export function segMult(S, seg) { // EV / EBITDA the market should pay for this segment today
  const I = IND[seg.ind], x = S.ind[seg.ind];
  const g = growX(seg.g || 0), q = .8 + .4 * seg.q, sz = clamp(.94 + .025 * Math.log10(Math.max(1, seg.rev) / 500), .86, 1.08);
  return I.mult * g * q * sz * Math.exp(I.rs * (yld(S, 10) - BASE10Y) + x.lvl);
}
// ---------- what is on its way to the margin ----------
// Commodities, slack in the economy and shocks to a trade reach a company's accounts slowly: opsWeekly closes EASE of the gap a
// week, so half of it takes a quarter. Buyers of shares read the same newspapers and do not wait for the accounts. They pay at
// once for AHEAD.now of what has not arrived, and for the rest as it does. Nor do they take a commodity's price for permanent:
// it goes back to the cost curve at C.k a year, which the futures say too (futPx in macro.js), so `lasting` is what a windfall
// fading at that rate is worth against one that stays. It applies as much to what is in the accounts already as to what is on its way.
//   S.ind[i].at           how much of tide() margins in the trade have taken in so far
//   S.cmd[c].ap, .ac      the same for a commodity's price, for those who sell it and those who buy it (the limits differ)
// Saves from before these existed are read as having nothing on the way.
export const EASE = .055;
export const AHEAD = { now: .6, rate: .15 };
export const cap = (b, x) => (b > 0 ? clamp(x, -1.1, 1.3) : clamp(x, -.9, 1.4)); // producers' and consumers' margins stretch only so far
export const lasting = (c) => AHEAD.rate / (AHEAD.rate + CMD[c].k);
export const tide = (S, i) => IND[i].cyc * S.mac.gap * 5.5 + S.ind[i].m * .6; // the economy's part of the margin a trade is heading for, as a share of the normal one
export function push(S, i) { const b = IND[i].cmd; let v = 0; for (const c in b) v += b[c] * cap(b[c], S.cmd[c].x); return v; } // and the part commodities play, in points of revenue
export function soak(S, k = EASE) { // margins take in another week of it. Runs with opsWeekly, on the same figures
  for (const i in S.ind) { const x = S.ind[i], t = tide(S, i); x.at = x.at == null ? t : x.at + (t - x.at) * k; }
  for (const c in S.cmd) { const q = S.cmd[c], p = cap(1, q.x), d = cap(-1, q.x); q.ap = q.ap == null ? p : q.ap + (p - q.ap) * k; q.ac = q.ac == null ? d : q.ac + (d - q.ac) * k; }
}
export const weather = (S) => { const copy = (m) => Object.fromEntries(Object.entries(m).map(([k, x]) => [k, { ...x }])); return { ...S, mac: { ...S.mac }, ind: copy(S.ind), cmd: copy(S.cmd) }; }; // a copy a projection may move forward
const had = (q, b) => (b > 0 ? q.ap : q.ac) ?? cap(b, q.x);
export function taken(S, i, q) { const I = IND[i]; let v = I.mgn * (.72 + .56 * q) * (S.ind[i].at ?? tide(S, i)); for (const c in I.cmd) v += I.cmd[c] * had(S.cmd[c], I.cmd[c]); return v; } // what a business of quality q in this trade has in its margin from all this
export function ahead(S, seg) { // points of margin the market adds to today's, or takes off, for what is coming and for what will not last
  const I = IND[seg.ind], t = tide(S, seg.ind); let v = I.mgn * (.72 + .56 * seg.q) * AHEAD.now * (t - (S.ind[seg.ind].at ?? t));
  for (const c in I.cmd) { const b = I.cmd[c], q = S.cmd[c], e = cap(b, q.x), a = had(q, b); v += b * (lasting(c) * (AHEAD.now * e + (1 - AHEAD.now) * a) - a); }
  return v;
}
// A private company's lost customer, or its months in court, knock the margin further down than it stays: opsWeekly pulls it back within the year. Both are announced, so whoever buys the business knows what is on its way back
// (seg.dent, in points of margin) and pays for nearly all of it on the day. Without this the week after a lost customer was the time to ring every owner. No division of a listed company carries it.
export const MENDS = .95, heal = (s) => { if (s.dent && (s.dent *= 1 - EASE) < 1e-4) delete s.dent; };
export function segEV(S, seg, mgn = seg.mgn) { // mgn: what it earns today, or is believed to
  const I = IND[seg.ind]; let m = segMult(S, seg); if (seg.dent) mgn += MENDS * seg.dent; if (seg.vc && seg.g > 0) { mgn += spendOn(seg); m *= growVC(seg.g) / growX(seg.g); } mgn = clamp(mgn + ahead(S, seg), -.5, .82);
  // Earnings value, but never below option value on revenue; smooth between the two.
  const ev = mgn * m, fl = I.floor * .55 * (.6 + .8 * seg.q) * Math.exp(S.ind[seg.ind].lvl), w = .12 * I.mgn * I.mult;
  return seg.rev * (Math.log(Math.exp((ev - fl) / w) + 1) * w + fl);
}
// How many businesses a company is really in, by the entropy of its revenue: two equal ones make two, one with a tenth on the side makes 1.38, a giant with a fiftieth 1.10. So neither charge below jumps when something tiny
// is bought or sold, and on average over the companies there are the two together take what a flat charge for each division and each sector used to: an eighth of the value of a company in more than one business.
export const spread = (co, by = (s, i) => i) => { const m = {}; let R = 0; co.segs.forEach((s, i) => { const r = Math.max(s.rev, 0), k = by(s, i); m[k] = (m[k] || 0) + r; R += r; }); let h = 0; if (R > 0) for (const k in m) if (m[k] > 0) h -= m[k] / R * Math.log(m[k] / R); return Math.exp(h); };
const HQ = .0205, WIDE = .125; let flat = false; // flat: as it was charged until December 2026, by the head
export const hqCost = (co) => (flat ? .012 * (co.segs.length - 1) : co.segs.length > 1 ? HQ * (spread(co) - 1) : 0); // conglomerate overhead, share of revenue
export const congDisc = (co) => { if (flat) return [0, .07, .13][Math.min(3, new Set(co.segs.map((s) => IND[s.ind].sec)).size) - 1] || 0; const n = co.segs.length > 1 ? spread(co, (s) => IND[s.ind].sec) - 1 : 0; return n <= 1 ? WIDE * n : Math.min(.2, WIDE + .075 * (n - 1)); };
export const coRev = (co) => { let r = 0; for (const s of co.segs) r += s.rev; return r; };
export const trueEbitda = (co) => { let e = 0, r = 0; for (const s of co.segs) { e += s.rev * s.mgn; r += s.rev; } return e - r * hqCost(co); };
export const estEbitda = (co) => { const t = trueEbitda(co); return t - Math.abs(t) * (Math.exp(co.hid) - 1); }; // what the market believes (co.hid = hidden log surprise)
// The market has one belief about a company, estEbitda, and spreads it over the divisions evenly: so many points of margin more or less than they really earn.
export const belief = (co) => { const R = coRev(co); return R > 0 ? (estEbitda(co) - trueEbitda(co)) / R : 0; };
// ---------- private companies: who may see what ----------
// 0 hearsay, 1 the seller's book (a confidentiality agreement, for a year), 2 the accounts (diligence while it is good, or rights to information), 3 everything. S.pv.seen is what the player has signed and paid for (priv.js).
// A tenth of the shares brings a seat on the board, and a company in court files its accounts there, where anybody may read them.
export const informed = (S, co) => controls(S, 'P', co.id) || !co.pv?.quiet && (co.status === 'ch11' || groupStake(S, 'P', co) >= .1) || co.debt.some((i) => { const D = S.debts[i]; if (D?.pv) for (const k in D.holders) if (root(S, k) === 'P') return true; return false; });
export function known(S, co) {
  if (!co?.pv || controls(S, 'P', co.id)) return 3; if (informed(S, co)) return 2; const x = S.pv?.seen?.[co.id]; return !x ? 0 : x.lvl >= 2 && S.day <= x.exp ? 2 : S.day <= (x.ca ?? -999) + DAYS_YR ? 1 : 0;
}
// A private company somebody else owns is seen on one page, which says what he may know and do. His own, and one in court, have the pages that every company has.
export const veiled = (S, co) => !!co?.pv && (co.status === 'dead' || co.status === 'private' && co.ctrl !== 'P');
// The one gate for everything that reads the accounts: null, or the sentence that refuses.
export const closedBook = (S, id) => { const co = S.cos[id]; return co?.pv && co.status !== 'dead' && known(S, co) < 2 ? `${co.name} is private. Its accounts are not published, and you have not been shown them.` : null; };
// What the player knows of a company's earnings: the accounts if he runs it, the board papers if he sits on its board, his own research while it is fresh, otherwise what the market believes. pts is what that puts on
// every division's margin, or takes off it (kSeg is the same as a multiple). Anything shown or quoted to him about earnings goes through here.
export function eyes(S, co) {
  const t = trueEbitda(co), R = coRev(co), raw = t + R * hqCost(co), r = S.flags.research?.[co.id]; let e = estEbitda(co), src = 'Street estimates', err = null;
  if (controls(S, 'P', co.id)) { e = t; src = 'management accounts'; } else if (seated(S, 'P', co)) { e = t; src = 'the board papers'; } else if (co.pv) { const x = S.pv?.seen?.[co.id]; if (known(S, co) === 2 && Number.isFinite(x?.e)) { e = x.e; src = 'your accountants'; err = x.err ?? null; } else src = co.status === 'ch11' ? 'the schedules filed in court' : informed(S, co) ? 'the reports its lenders and directors get' : 'the seller’s book'; } else if (r && Number.isFinite(r.est) && S.day <= (r.exp ?? (r.d || 0) + 65)) { e = r.est; src = 'your own research'; err = r.err ?? null; }
  return { ebitda: e, src, err, pts: R > 0 ? (e - t) / R : 0, kSeg: Math.abs(raw) > 1e-6 ? (e + R * hqCost(co)) / raw : 1 };
}
export const segsSeen = (S, co, pts = eyes(S, co).pts) => co.segs.map((s) => ({ ...s, mgn: s.mgn + pts })); // its divisions on the same view
// The company as an outsider has to model it: earning what the market believes, in the quarter so far as well, with nothing hidden, run by a chief executive of whom only the
// type is known. Everything priced on the copy comes out as it does on the real one. A company the player runs is returned as it is.
export function asSeen(S, co) {
  if (!co?.ac || co.status === 'dead' || controls(S, 'P', co.id)) return co; const d = belief(co), t = (((S.day - co.rd) % DAYS_QTR) + DAYS_QTR) % DAYS_QTR, w = t / DAYS_YR - co.ac.wk / 52, m = co.ac.ebitda + trueEbitda(co) * w;
  return { ...co, hid: 0, segs: segsSeen(S, co, d), ac: { ...co.ac, ebitda: m - Math.abs(m) * (Math.exp(co.hid) - 1) - estEbitda(co) * w }, ceo: chief(co) };
}
// And as the player would model it: the same, moved by whatever research he has bought, or with the accounts open if he runs it.
export function asKnown(S, co) {
  if (controls(S, 'P', co.id)) return { ...co, hid: 0 }; const c = asSeen(S, co), d = eyes(S, co).pts - belief(co);
  return Math.abs(d) < 1e-12 ? c : { ...c, segs: c.segs.map((s) => ({ ...s, mgn: s.mgn + d })), ac: { ...c.ac, ebitda: c.ac.ebitda + d * c.ac.rev } };
}
// A stake over five per cent is nobody's business until the 13D goes in, five trading days later, or he bids.
export const unfiled = (S, coId, eid) => { const r = root(S, eid), x = S.flags.ma?.stk?.[coId]?.[r]; return r !== 'P' && !!x && x.filed == null && !S.deals.some((d) => d.root === r && d.tgt === coId && d.announced); };
// The world as it looks from outside, for a preview to work in: the companies named as the market believes them to be, with nobody on the register who has yet to say so, and
// without the approaches nobody has announced. Whoever is named among them knows about his own. Asking again for the same companies hands back the same view.
export function street(S, ...ids) {
  const self = new Set(ids.filter(Boolean).map((i) => root(S, i))); ids = ids.filter((i) => S.cos[i] && !S.view?.has(i)); if (S.view && !ids.length) return S; const X = { ...S, cos: { ...S.cos }, view: new Set([...(S.view || []), ...ids]) };
  for (const i of ids) { let c = asSeen(S, S.cos[i]); const L = Object.keys(c.holders || {}).filter((k) => unfiled(S, i, k) && !self.has(root(S, k))); if (L.length) { c = { ...c, holders: { ...c.holders } }; for (const k of L) delete c.holders[k]; } X.cos[i] = c; }
  const hush = S.view ? [] : S.deals.filter((d) => d.announced === false && d.root !== 'P' && S.cos[d.tgt]?.ctrl !== 'P'); if (hush.length) { X.deals = S.deals.filter((d) => !hush.includes(d)); for (const d of hush) { const c = X.cos[d.tgt]; if (c?.deal === d.id) X.cos[d.tgt] = { ...c, deal: null }; } } return X;
}
export const usual = (co) => chief(co).skill; // what shareholders, who have never met the chief executive, take him to be worth
export const segWorth = (S, co, s) => segEV(S, s, s.mgn + belief(co)); // a division at what the market believes it earns
const chief = (co) => ({ ...co.ceo, skill: co.ceo.interim ? 0 : (CEO_TRAITS.find((x) => x.id === co.ceo.trait)?.skill || 0) * .7 }); // what is usual for the type: state.js newCeo draws around it
export function sotp(S, co, useTrue = false) { // sum of the parts, before any discount
  const d = useTrue ? 0 : belief(co); let v = 0;
  for (const s of co.segs) v += segEV(S, s, s.mgn + d);
  return v;
}
export function fundEV(S, co, useTrue = false) { // fundamental EV as a going concern
  const d = useTrue ? 0 : belief(co);
  let v = 0, hq = 0; const h = hqCost(co);
  for (const s of co.segs) { v += segEV(S, s, s.mgn + d); hq += s.rev * h * segMult(S, s); }
  return Math.max((v - hq * .8) * (1 - congDisc(co)), v * .35);
}
// For a game begun under the flat charge: what the market has to feel about a company for its price to stay where it was. That wears off, by half in two years, so nobody is called for margin by a change in the rules.
export function carryOver(S, co) { if (co.segs.length < 2) return 0; const now = fundEV(S, co); flat = true; try { return Math.log(fundEV(S, co) / now) || 0; } finally { flat = false; } }
export function assetBeta(co) { let b = 0, r = 0; for (const s of co.segs) { b += IND[s.ind].beta * s.rev; r += s.rev; } return r ? b / r : 1; }
export function assetVol(S, co) { let v = 0, r = 0; for (const s of co.segs) { v += IND[s.ind].vol * s.rev; r += s.rev; } v = r ? v / r : .25; return v * (co.segs.length > 1 ? .9 : 1) * clamp(.75 + .25 * S.mac.vix / 17, .8, 1.7); }
export function marketEV(S, co) { return fundEV(S, co) * Math.exp(assetBeta(co) * S.mac.mkt + co.sent); }

// Investments at market, bonds with the interest accrued on them. Uses last prices, so circular cross-holdings settle over a day or two.
// An offer the holder's own group has made for one of them does not make it worth more to the holder: that is a price it would pay, and not one it is paid.
export const inHands = (S, e, co) => { const on = co.deal ? S.deals.filter((d) => d.tgt === co.id && d.kind !== 'proxy' && d.announced !== false) : [], r = on.length && root(S, e.id); return on.length && on[0].p0 > 0 && on.every((d) => d.root === r) ? Math.min(co.px, on[0].p0) : co.px; };
// What is private cannot be sold tomorrow, and is carried at less than it is worth for that. A share of a company he does not run: STAKE of its worth as a going concern. A loan without a market: UNSOLD off its price.
// Either of them in its first year: no more than was paid, so that no purchase makes anybody richer on the day. The lender against it wants the whole of its value (account, eqReq, debtReq in market.js).
export const STAKE = .82, UNSOLD = .015; const paid = (S, p, v) => (p && p.q > 0 && S.day - p.day < DAYS_YR ? Math.min(v, p.cost / p.q) : v);
export function worth(S, e, co) { const px = inHands(S, e, co); return !co.pv || co.status === 'public' || co.ctrl && root(S, e.id) === co.ctrl ? px : paid(S, e.port.eq[co.id], px * STAKE); } // $ a share
export const carry = (S, e, D) => (D.pv ? paid(S, e.port.debt[D.id], Math.max(0, D.px - UNSOLD)) : D.px); // per dollar of face
export function portMV(S, e) {
  let v = 0; const P = e.port;
  for (const k in P.eq) if (S.cos[k]) v += P.eq[k].q * worth(S, e, S.cos[k]);
  for (const k in P.debt) { const D = S.debts[k]; if (D) v += P.debt[k].q * (carry(S, e, D) + accrued(S, D)); }
  for (const k in P.gov) v += P.gov[k].q * (S.govs[k]?.px || 0);
  return v;
}

// ---------- equity as an option, and default risk ----------
const HZ = 3; // years to the notional reckoning
export function bsCall0(V, K, sT) { if (K <= 0) return V; if (V <= 0) return 0; const d1 = Math.log(V / K) / sT + sT / 2; return V * ncdf(d1) - K * ncdf(d1 - sT); }
export function equityValue(V, D, vol) { return bsCall0(V, D, vol * Math.sqrt(HZ)); }
export const hazard = (S, V, D, vol, liqRatio = 2) => hazardAt(S.mac.cr, V, D, vol, liqRatio);
export function hazardAt(cr, V, D, vol, liqRatio) { // annual risk-neutral default intensity
  if (D <= 0) return .0004;
  if (V <= 0) return 2;
  const s = vol * 1.12, sT = s * Math.sqrt(HZ), d2 = (Math.log(V / (.84 * D)) + (.02 - s * s / 2) * HZ) / sT;
  let h = -Math.log(Math.max(ncdf(d2), .004)) / HZ;
  if (liqRatio < 1) h += .22 * (1 - Math.max(0, liqRatio));
  return clamp(h * (.55 + .45 * cr) + .0004 * cr, .0003, 2.2);
}

// ---------- the recovery waterfall ----------
// Pays each creditor from the value available to it, in order:
//   1. unrestricted-subsidiary silos pay their own lenders first; the remainder flows up
//   2. chapter 11 administrative costs and DIP loans
//   3. secured debt by lien rank out of encumbered value; a junior DIP's superpriority claim (364(c)(1))
//      is then made whole from unencumbered value before anybody unsecured sees it
//   4. unencumbered value (and any surplus collateral) shared pari passu by every unsecured claim: senior
//      notes, subordinated notes, trade and other liabilities, and secured deficiency claims
//   5. contractual turnover (510(a)): what subordinated debt collected in step 4 goes to the senior *funded*
//      debt until that is whole. Trade was never promised anything, so it keeps its share and no more
//   6. recharacterised insider loans (rank 60), which stand behind every creditor; then equity
// A tranche with claimX = 2 (a double-dip) asserts two claims but can never recover more than par.
// A silo tranche with `guar` also asserts its full claim against the main group at that rank.
export const RANK = { DIP: 0, SP1: 10, SP2: 12, SP3: 14, L1: 20, L2: 30, UN: 40, SUB: 50, INS: 60 };
export const rankName = (r) => (r < 10 ? 'DIP' : r < 12 ? 'Super-priority first-out' : r < 14 ? 'Super-priority second-out' : r < 20 ? 'Super-priority third-out' : r < 30 ? 'First lien' : r < 40 ? 'Second lien' : r < 50 ? 'Senior unsecured' : r < 60 ? 'Subordinated' : 'Recharacterised insider');
function fill(pool, cl) { // cl: [{w: claim weight, cap, got}] — pro rata by weight, capped, surplus recycled
  let left = pool;
  for (let i = 0; i < 8 && left > 1e-9; i++) {
    let W = 0; for (const c of cl) if (c.cap - c.got > 1e-9) W += c.w; if (W <= 0) break;
    let used = 0; for (const c of cl) { const room = c.cap - c.got; if (room > 1e-9) { const x = Math.min(room, left * c.w / W); c.got += x; used += x; } }
    left -= used; if (used < 1e-9) break;
  }
  return left;
}
export function siloShare(S, co) { // fraction of total EV sitting in each silo
  const out = {}; if (!co.silos) return out;
  const d = belief(co), tot = co.segs.reduce((a, s) => a + segEV(S, s, s.mgn + d), 0) || 1;
  for (const id in co.silos) { const z = co.silos[id]; let v = 0; for (const s of co.segs) if (s.silo === id) v += segEV(S, s, s.mgn + d) / tot; if (z.ip) v += z.ip; out[id] = Math.min(v, .9); }
  return out;
}
export function waterfall(S, co, { ev, cash = 0, admin = 0, debts = null, other = null, unenc = null, accrued = 0, clear = 0 } = {}) { // clear: money no lien and no superpriority reaches, such as a dividend recovered from an owner. It goes to step 4 with the rest
  const ds = debts || co.debt.map((i) => S.debts[i]).filter((d) => d && d.face > 0), sh = siloShare(S, co), rows = [];
  let main = Math.max(0, ev);
  for (const d of ds) rows.push({ id: d.id, name: d.name, rank: d.rank, silo: d.silo, face: d.face * (1 + accrued), got: 0, w: d.face * (d.claimX || 1), cap: d.face * (1 + accrued), guar: d.guar, dip: d.kind === 'DIP', tc: !!d.tc });
  for (const id in sh) {
    const v = Math.max(0, ev) * sh[id]; main -= v; let left = v;
    const mine = rows.filter((r) => r.silo === id).sort((a, b) => a.rank - b.rank);
    for (let i = 0; i < mine.length;) { const t = mine.filter((r) => r.rank === mine[i].rank); left = fill(left, t); i += t.length; }
    main += left;
  }
  main = Math.max(0, main) + Math.max(0, cash);
  const adm = Math.min(admin, main); main -= adm;
  const cl = rows.filter((r) => !r.silo || r.guar != null).map((r) => ({ r, rank: r.silo ? r.guar : r.rank, w: r.silo ? r.face : r.w, cap: r.cap - r.got, got: 0 }));
  const u = unenc ?? co.unenc ?? .08;
  const sec = cl.filter((c) => c.rank < 40);
  const dip = fill(main, cl.filter((c) => c.rank < 10)); main = dip;
  let enc = sec.length ? main * (1 - u) : 0, free = main - enc;
  for (const rk of [...new Set(sec.filter((c) => c.rank >= 10).map((c) => c.rank))].sort((a, b) => a - b)) enc = fill(enc, sec.filter((c) => c.rank === rk));
  free += enc; free = fill(free, cl.filter((c) => c.r.dip && c.rank >= 10)) + clear;
  const oth = { w: other ?? co.otherL ?? 0, cap: other ?? co.otherL ?? 0, got: 0 };
  const uns = [oth], subs = [];
  for (const c of cl) if (c.rank < 60) { const w = c.rank >= 40 ? c.w : Math.max(0, c.w - c.got); if (w > 1e-9 && c.cap - c.got > 1e-9) { c.w = w; uns.push(c); if (c.rank >= 50) subs.push(c); } }
  free = fill(free, uns);
  let held = 0; for (const c of subs) held += c.got;
  if (held > 1e-9) { const left = fill(held, uns.filter((c) => c !== oth && c.rank < 50 && !c.r.tc)); for (const c of subs) c.got *= left / held; }
  free = fill(free, cl.filter((c) => c.rank >= 60));
  for (const c of cl) c.r.got += c.got;
  const byId = {}; for (const r of rows) { r.rec = r.face > 0 ? clamp(r.got / r.face, 0, 1) : 0; byId[r.id] = r.rec; }
  return { rows: rows.sort((a, b) => a.rank - b.rank), rec: byId, eq: Math.max(0, free), guc: oth.cap > 0 ? oth.got / oth.cap : null, admin: adm };
}
export function fulcrum(wf) { // first tranche in priority order that is not paid in full but gets something
  return wf.rows.find((r) => r.rec < .995 && r.rec > .02) || wf.rows.find((r) => r.rec < .995) || null;
}

// ---------- debt pricing ----------
// Loan funds, insurers and mutual funds may not hold paper much past the point where it starts to look doubtful, and all
// find out in the same week. The few who may buy it ask to be paid for the company: a yearly return on top of the
// default risk itself, more when credit is scarce. Claims on a company in court carry one of their own (court, a year) for the wait: ch11.js, waitFor. For years is how long everybody was once taken to wait, and serves only where no case can be found.
export const TOLL = { max: .16, from: .06, over: .11, court: .14, years: .9 };
// Paper that would be paid in full anyway is nobody's problem, so the toll is on what could be lost.
export const toll = (S, h, R = 0) => tollAt(S.mac.cr, h, R), tollAt = (cr, h, R) => TOLL.max * clamp((h - TOLL.from) / TOLL.over, 0, 1) * clamp(1.8 * (1 - R), .1, 1) * Math.min(1.6, Math.sqrt(cr));
// Clean price per 1 of par with constant hazard h and recovery R, plus a liquidity premium.
export function debtPx(S, D, h, R, day = S.day) {
  const T = Math.max((D.mat - day) / DAYS_YR, .02), y = yld(S, T);
  const liq = (D.rank < 40 ? .0045 : .006) * S.mac.cr + (D.co && S.cos[D.co]?.small ? .006 : 0);
  const r = y + liq + toll(S, h, R) + (D.pv?.ill || 0), c = D.fix ? D.cpn : swapFast(S, T) + D.cpn, a = annuity(r + h, T);
  let p = c * a + Math.exp(-(r + h) * T) + Math.min(R, 1) * h * a;
  if (D.callPrem != null && D.callDay != null && D.mat - day > 65) { // issuer's call caps the upside
    const cap = 1 + D.callPrem + Math.max(0, (D.callDay - day) / DAYS_YR) * .012 + .01; if (p > cap) p = cap + (p - cap) * .15;
  }
  if (D.conv) { const co = S.cos[D.co], par = co.px / D.conv.px, v = .35 * Math.sqrt(Math.min(T, 3)); p = Math.max(p, 0) + bsCall0(par, Math.max(p, .2), v); }
  if (D.pv) p = Math.min(p, 1); // a private loan may be repaid at par, and will be if it is worth more
  return clamp(p, .005, 6);
}
const swapFast = (S, T) => yld(S, T * .55) * .5 + yld(S, T) * .5;
export function debtYield(S, D, price = D.px) { // yield to maturity, Newton on continuous coupons
  const T = Math.max((D.mat - S.day) / DAYS_YR, .02), c = D.fix ? D.cpn : swapFast(S, T) + D.cpn; let y = c;
  for (let i = 0; i < 24; i++) { const a = annuity(y, T), e = Math.exp(-y * T), f = c * a + e - price, df = (c * ((Math.abs(y) < 1e-6) ? -T * T / 2 : (T * e - a) / y)) - T * e; const ny = clamp(y - f / df, -.5, 12); if (Math.abs(ny - y) < 1e-7) { y = ny; break; } y = ny; }
  return y;
}
export const spreadOf = (S, D) => debtYield(S, D) - yld(S, Math.max((D.mat - S.day) / DAYS_YR, .1));
// How far a price moves, in proportion, for a unit of yield. At par this is the annuity; a cheap bond is mostly its principal, which comes last, so it is longer.
export function durAt(c, y, T) { if (Math.abs(y) < 1e-6) return (c * T * T / 2 + T) / (c * T + 1); const a = annuity(y, T), e = Math.exp(-y * T); return (c * (a - T * e) / y + T * e) / (c * a + e); }
export const duration = (S, D) => { const T = Math.max((D.mat - S.day) / DAYS_YR, .02); return D.fix ? durAt(D.cpn, D.ytm, T) : Math.min(.25, T); };

// ---------- ratings ----------
export const RATINGS = ['AAA', 'AA+', 'AA', 'AA-', 'A+', 'A', 'A-', 'BBB+', 'BBB', 'BBB-', 'BB+', 'BB', 'BB-', 'B+', 'B', 'B-', 'CCC+', 'CCC', 'CCC-', 'CC', 'D'];
export const isIG = (n) => n <= 9;
export function shadowNotch(S, co) { // where the rating "should" be; agencies move toward this one notch at a time
  if (co.status === 'ch11') return 20;
  const e = Math.max(estEbitda(co), 1e-6), D = co.debt.reduce((a, i) => a + (S.debts[i]?.face || 0), 0);
  const lev = D / e, sizeP = clamp(4.2 - Math.log10(Math.max(coRev(co), 1)), 0, 3) * 1.8;
  const hn = clamp(8 + 2.6 * Math.log2(Math.max(co.h, .0004) / .004), 0, 19), ln = trueEbitda(co) <= 0 && D > 0 ? 17 : clamp(1 + lev * 2.3, 0, 18);
  return clamp(Math.round(.5 * hn + .35 * ln + sizeP * .8), 0, 19);
}

// ---------- the quarter in progress ----------
const LIFE = { REIT: 24, UTIL: 20, PIPE: 14, LEIS: 14, TELE: 11, OILG: 8, HOSP: 10 }; // PP&E carried / annual D&A
export const depLife = (ind) => LIFE[ind] || 8;
// closeQuarter (company.js) banks a quarter's cash in one day. Buyers of shares do not wait for it: they pay for what the company
// has earned since its last close, less what it owes on it, and this is that sum by closeQuarter's own arithmetic. It is nothing on
// the day the books close, when the cash is in the bank, so what moves the shares on results day is what nobody knew. truth: the
// earnings as they are, and not as the market believes them to be. Tax on a division sold is in co.otherL already (co.taxDue).
export function unbooked(S, co, truth = false) {
  const t = (((S.day - co.rd) % DAYS_QTR) + DAYS_QTR) % DAYS_QTR; if (!t || !co.segs.length) return 0;
  const A = co.ac, x = co.qx, st = co.status === 'ch11', f = t / DAYS_QTR, w = t / DAYS_YR - A.wk / 52, m = A.ebitda + trueEbitda(co) * w, e = truth ? m : m - Math.abs(m) * (Math.exp(co.hid) - 1), ci = A.ci || 0;
  let int = owedBy(co), cx = 0, da = 0, nw = 0;
  for (const i of co.debt) { const D = S.debts[i]; if (D && !(st && D.rank >= 10)) int += D.face * cpnOf(S, D) * clamp(S.day - paidTo(S, D, t), 0, t) / DAYS_YR + (D.kind === 'RCF' ? Math.max(0, D.commit - D.face) * .00125 * f : 0); } // the stay stops all but the DIP
  for (const s of co.segs) { const I = IND[s.ind]; cx += s.rev * I.cap; da += s.rev * I.da; nw += s.rev * I.nwc; }
  const inc = ci + x.int, wear = Math.min(co.ppe, da * .1 + co.ppe / depLife(co.ind) * .15) + co.intang * .004, base = e - wear * f - Math.min(int, Math.max(0, e) * .3 + inc) + inc + x.div * .5 + x.inv + x.one - x.fee;
  const tax = base > 0 ? (base - Math.min(co.nol, base * .8)) * .25 : 0, late = st ? 0 : co.dis?.arr || 0; // late: coupons missed at earlier closes
  return e + ci - int - late - tax + (co.taxDue || 0) - (nw - co.nwc) * .5 * f - (A.cx != null ? A.cx + cx * co.mg.capex * w : cx * .25 * co.mg.capex * f) * (co.liq < .8 ? .6 : 1);
}

// ---------- one-stop refresh ----------
export function capital(S, co) { // everything a pricing pass needs. ub: earned since the last close and not in the bank yet
  const D = co.debt.reduce((a, i) => a + (S.debts[i]?.face || 0), 0), inv = portMV(S, co) + (H_deriv(S, co)), ub = unbooked(S, co);
  const EV = marketEV(S, co), V = Math.max(EV + co.cash + ub + inv - (co.otherL || 0), .02 * EV);
  return { D, inv, ub, EV, V, vol: assetVol(S, co) };
}
let H_deriv = () => 0; export const setDerivMV = (f) => { H_deriv = f; };
export function defaultEV(EV, D, V) { return Math.min(EV * .88, Math.max(.70 * D, EV * .22)); } // expected EV at the moment of default
// A company in court, and a private one on its way there with somebody named in it, is priced by the estimate the case page shows (outlook, ch11.js), which is also what a supplier's claim is priced on. {rec: by loan, loan: what is paid for it today}
let OUTLOOK = () => null; export const setOutlook = (f) => { OUTLOOK = f; };
export const oldPx = (co, o) => Math.max(.01, o.eq / co.shares * Math.exp(-TOLL.court * o.T)); // the old shares, once what they will be paid is known: a price that won at auction, a plan confirmed, a trustee. It is nearly always nothing
// What the holder of a loan or a note asks of a buyer. In court, when the high bid or the winning one is the buyer's own, it is what that bid would pay, if that is more: the docket is public. Nobody else would give so much for it on the strength of what he says he will pay, so it is not the
// mark. Suppliers ask the same way (previewClaims, ch11.js).
export function askOf(S, eid, D) {
  const co = S.cos[D.co]; if (co?.status !== 'ch11' || D.rank < 10 || root(S, eid) !== 'P') return D.px; const s = S.cases.find((x) => x.co === co.id && !x.outcome)?.sale, b = s?.win || s?.cur;
  return b && root(S, b.by) === 'P' ? Math.max(D.px, OUTLOOK(S, co, null, true)?.loan[D.id] ?? 0) : D.px;
}
export function repriceDebt(S, co, k = null) {
  k ||= capital(S, co);
  if (k.D <= 0) return null;
  const st = co.status === 'ch11', ill = !st && (co.pv?.hurt || co.pv?.called && co.pv), dead = st || ill ? k.EV * .93 : defaultEV(k.EV, k.D, k.V), o = st || ill && !co.pv.quiet ? OUTLOOK(S, co) : null; // ill: a private company whose lenders have begun to talk. They go on knowing it after the loan has been called (called), and until it files. They know what it is worth today, and what may be had back from its owner (ch11.js inPlay)
  const wf = waterfall(S, co, { ev: dead, cash: st ? co.cash + (k.ub || 0) : Math.min(co.cash, dead * .04), admin: dead * .05, clear: ill?.av || 0 });
  for (const i of co.debt) {
    const D = S.debts[i]; if (!D) continue;
    const R = o?.rec[i] ?? wf.rec[i] ?? .9; D.rec = R;
    if (st) { D.h = 1; D.px = D.rank < 10 ? Math.min(1, R * 1.005) : clamp(o ? o.loan[i] ?? R : R * Math.exp(-TOLL.court * S.mac.cr * TOLL.years), .005, o ? 9 : 1.05); /* lenders who won with their debt are paid in shares, and may have more than par in them */ D.ytm = D.px < 1 ? clamp(1 / D.px - 1, 0, 9) : .05; continue; }
    // near-dated paper that liquidity plainly covers is safer than the company
    const T = (D.mat - S.day) / DAYS_YR, h = T < 1 && co.liq > 1.3 ? co.h * .5 : co.h;
    // a maturity the company cannot fund is a coin toss between par and the recovery
    const wall = T < 1 && co.liq < 1 && D.kind !== 'RCF' ? (1 - co.liq) * .75 * (1 - T * .6) : 0;
    D.h = h; D.px = debtPx(S, D, h, R) * (1 - wall) + Math.min(R, 1) * wall; if (o) D.px = Math.min(D.px, clamp(o.loan[i] ?? R, .005, 1)); D.ytm = debtYield(S, D);
  }
  return o;
}
