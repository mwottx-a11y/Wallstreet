// Liability management: reading the documents, counting the votes, moving the value, and being sued.
//
// Nothing here has its own theory of value. A deal is one function, closeDeal(), that moves paper and
// cash through the ledger. A preview runs that same function on a copy of the capital structure and
// prices the copy with the live market's own hazard, waterfall and debt pricing, so what the lab shows
// is what the tape will print. docs/LMT_MODEL.md explains the doctrine and the simplifications.
import { FUNDS } from '../data/people.js';
import { chance, rrange, clamp, sum, sig, by, hash, money, pct, cents, fmtDate, DAYS_YR } from './util.js';
import { news, inbox } from './news.js';
import { ent, isCo, cash, income, moveShares, addDebt, moveDebt, reduceDebt, removeDebt, debtsOf, totalDebt, root, controls, refreshControl, uid, nameOf, groupOf } from './ledger.js';
import { RANK, rankName, yld, estEbitda, marketEV, segEV, capital, hazard, equityValue, repriceDebt, waterfall, fulcrum } from './valuation.js';
import { effCpn, refreshLiquidity, minCash, fcfRun, liquidity } from './company.js';
import { buyingPower } from './market.js';
import * as Legal from './legal.js';

export const LMT_KINDS = {
  uptier: 'Uptier exchange', dropdown: 'Drop-down financing', doubledip: 'Double-dip financing', pariplus: 'Pari-plus financing',
  ae: 'Amend and extend', exchange: 'Exchange offer', d4e: 'Debt-for-equity swap', buyback: 'Discounted buyback',
};
const VOTES = { uptier: 1, ae: 1, exchange: 1, d4e: 1 }, SILO = { dropdown: 1, pariplus: 1 }, MONEY = { uptier: 1, dropdown: 1, doubledip: 1, pariplus: 1 };
const EVX = [.65, 1, 1.35];            // stressed, market and upside enterprise value, as multiples of today's
const NEVER = -9999;
const LINES = Object.fromEntries(FUNDS.map((f) => [f.id, f.lines || {}]));

const get = (S, co) => (typeof co === 'string' ? (Object.hasOwn(S.cos, co) ? S.cos[co] : null) : co && typeof co === 'object' ? co : null);
const real = (S, k) => typeof k === 'string' && (Object.hasOwn(S.ents, k) || Object.hasOwn(S.cos, k)); // names from outside are checked before they are looked up
const live = (co) => !!co && co.status !== 'dead' && co.status !== 'ch11';
const yr = (S, day) => +S.start.slice(0, 4) + Math.floor(day / DAYS_YR);
const logit = (x) => 1 / (1 + Math.exp(-x));
const isLoan = (D) => D.kind !== 'NOTE' && D.kind !== 'CONV';
const main = (D) => !D.silo;
const mine = (S) => new Set(['P', ...groupOf(S, 'P')]);
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

// ---------- the documents ----------
// Lenders vote under a document, not a tranche: the revolver and term loans of one rank share a credit
// agreement, every bond issue has its own indenture, and structured loans stand alone.
export function classesOf(S, co) {
  const m = {};
  for (const D of debtsOf(S, co)) {
    if (D.face < 1e-6 && !(D.kind === 'RCF' && D.commit > 0)) continue;
    const id = isLoan(D) && main(D) && (D.claimX || 1) === 1 ? 'CA' + D.rank : D.id;
    (m[id] ||= { id, rank: D.rank, silo: D.silo, loan: isLoan(D), ds: [], w: {}, wd: {}, tot: 0, aff: 0 }).ds.push(D);
  }
  const boss = root(S, co.id);
  for (const c of Object.values(m)) {
    const lead = [...c.ds].sort(by((D) => (D.kind === 'RCF' ? 0 : D.face) + (D.docs.stripped ? 0 : 1e9), -1))[0];
    c.docs = lead.docs; c.issued = Math.min(...c.ds.map((D) => D.issued)); c.face = sum(c.ds, (D) => D.face);
    const shared = c.id === 'CA' + c.rank && c.ds.length > 1; c.name = shared ? `${rankName(c.rank)} credit agreement` : lead.name; c.inl = shared ? c.name.toLowerCase() : c.name; c.doc = c.loan ? c.inl : `indenture for the ${c.name}`; // as they read mid-sentence: the paper, and the document
    for (const D of c.ds) {
      const v = votesOf(D); c.wd[D.id] = v;
      // Affiliated lenders are disregarded: the controller may own the paper but may not vote it.
      for (const k in v) if (k === co.id || (boss !== co.id && root(S, k) === boss)) c.aff += v[k]; else { c.w[k] = (c.w[k] || 0) + v[k]; c.tot += v[k]; }
    }
  }
  return Object.values(m).sort((a, b) => a.rank - b.rank || b.face - a.face);
}
function votesOf(D) { // revolving lenders vote commitments, drawn or not; everyone else votes face
  if (D.kind !== 'RCF') return D.holders;
  const L = D.lenders && Object.keys(D.lenders).length ? D.lenders : D.face > 0 ? D.holders : { ST: 1 }, t = sum(Object.values(L)) || 1, out = {};
  for (const k in L) out[k] = L[k] / t * Math.max(D.commit, D.face); return out;
}
// Baskets read "the greater of a fixed amount and x times EBITDA". The fixed prong was sized when the
// document was signed, which is why capacity survives after the EBITDA that justified it has not.
function basketE(S, co, c) {
  const q = co.q.find((x) => x.d >= c.issued), then = q ? Math.max(0, q.ebitda) * 4 : 0;
  return Math.max(estEbitda(co), then, 0) * (1 + (c.docs.addb || 0));
}
const room = (S, co, c, ...f) => sum(f, (x) => c.docs[x] || 0) * basketE(S, co, c);
function tightest(S, co, cs, ...f) { // every live document must permit the thing, so the least generous one governs
  let cap = Infinity, who = null;
  for (const c of cs) { if (c.docs.stripped || c.silo) continue; const x = room(S, co, c, ...f); if (x < cap) { cap = x; who = c; } }
  return { cap, who };
}
const openMerit = (S) => (yr(S, S.day) >= 2025 ? .6 : .42); // an appellate court has since looked up "open market"
function wayAround(S, c, outs) { // the route past pro rata sharing for one document
  if (outs === 'ratable') return { ok: true, m: .04, how: 'ratable', text: `${c.name}: offered ratably to every lender, so nothing needs to be got around.` };
  if (c.docs.antiSub) return { ok: false, text: `${c.name}: lien subordination is a sacred right. Every affected lender must agree, unless all are offered the same seat.` };
  const o = [];
  if (c.docs.buy === 'purchase') o.push({ m: .18, how: 'purchase', text: `${c.name}: loans may be assigned to the borrower by "purchase", with no adjective. The strong version.` });
  if (c.docs.prs === 'req') o.push({ m: .24, how: 'amend', text: `${c.name}: pro rata sharing can be amended by Required Lenders, who are the people doing this.` });
  if (c.docs.buy === 'open') o.push({ m: openMerit(S), how: 'open', text: `${c.name}: relies on "open market purchase". Courts have begun asking to see the market.` });
  if (!o.length) return { ok: false, text: `${c.name}: pro rata sharing needs each affected lender and ${c.docs.buy === 'dutch' ? 'repurchases must be offered to all by Dutch auction' : 'there is no repurchase exception'}. No route.` };
  return { ok: true, ...o.sort(by((x) => x.m))[0] };
}
const siloName = (co, sp) => (sp.ipPart > 0 ? co.ip.name : `the ${co.segs.find((s) => sp.segs.includes(s.id))?.name || 'transferred'} business`);
const ipLeft = (co) => clamp(1 - sum(Object.values(co.silos || {}), (z) => z.ipPart || 0), 0, 1);
function assetValue(S, co, ipPart, segs) { // what the market would say left the building
  const EV = marketEV(S, co), t = sum(co.segs, (s) => segEV(S, s)) || 1;
  return EV * (co.ip.share * ipPart + sum(co.segs.filter((s) => segs.includes(s.id)), (s) => segEV(S, s)) / t);
}

// Per-tranche reading, clause by clause, for the document viewer.
export function docRead(S, coRef) {
  const co = get(S, coRef); if (!co) return [];
  const own = mine(S);
  return classesOf(S, co).map((c) => {
    const d = c.docs, E = basketE(S, co, c), P = [], yours = sum(Object.keys(c.w), (k) => (own.has(k) ? c.w[k] : 0)), block = (1 - d.thr) * c.tot, put = (key, label, text, tone = 0) => P.push({ key, label, text, tone });
    // tone is from the lender's chair: 1 protects the lender, -1 is a gap
    if (d.stripped) put('stripped', 'Covenants', 'Removed by exit consent. What remains is a promise to pay and a mailing address.', -1);
    put('thr', 'Required Lenders', `More than ${pct(d.thr, 0)} of the class.`);
    put('prs', 'Pro rata sharing', d.prs === 'aff' ? 'A sacred right: each affected lender must consent to change it.' : 'Amendable by Required Lenders. Sacred in the sense of a public holiday.', d.prs === 'aff' ? 1 : -1);
    put('buy', 'Repurchases', { none: 'No exception for non-pro-rata repurchases.', dutch: 'Only by Dutch auction open to all.', open: 'Permits "open market purchases". Contested as a basis for private exchanges.', purchase: 'Permits "purchase" by the borrower without qualification.' }[d.buy], { none: 1, dutch: 1, open: 0, purchase: -1 }[d.buy]);
    put('antiSub', 'Lien subordination', d.antiSub ? 'Requires each affected lender, unless the priming debt is offered ratably.' : 'Not listed among the sacred rights.', d.antiSub ? 1 : -1);
    if (c.loan) put('jc', 'Material IP', d.jc ? 'Blocker: material intellectual property may not leave the credit group.' : `No blocker. ${co.ip.name} may travel.`, d.jc ? 1 : -1);
    put('chewy', 'Guarantor release', d.chewy ? 'A guarantor is not released merely by ceasing to be wholly owned.' : 'Transfer of a minority interest releases the guarantee.', d.chewy ? 1 : -1);
    put('dd', 'Intercompany claims', d.dd ? 'Must be subordinated: no second dip.' : 'May rank equally with the loans.', d.dd ? 1 : -1);
    for (const [k, l] of [['unsub', 'Unrestricted subsidiaries'], ['nong', 'Non-guarantor debt'], ['incr', 'Incremental and pari debt'], ['rp', 'Restricted payments']]) put(k, l, d.stripped ? 'Unlimited, the covenant having been deleted.' : `${d[k].toFixed(2)}x covenant EBITDA, or ${money(d[k] * E)}.`, d.stripped || d[k] > 1.2 ? -1 : d[k] < .5 ? 1 : 0);
    if (d.cov?.max) put('cov', 'Maintenance covenant', `Total leverage of ${d.cov.max.toFixed(1)}x${d.cov.spring ? ', tested only when the revolver is more than 35% drawn' : ', tested quarterly'}.`, d.cov.spring ? 0 : 1);
    return { id: c.id, name: c.name, rank: c.rank, rankName: rankName(c.rank), silo: c.silo, face: c.face, votes: c.tot, disregarded: c.aff, ids: c.ds.map((D) => D.id), ebitda: E, yours, block, toBlock: Math.max(0, block - yours), provisions: P };
  });
}
// What each kind of deal could do here, and what stops it.
export function docCheck(S, coRef) {
  const co = get(S, coRef); if (!live(co)) return [];
  return Object.keys(LMT_KINDS).map((kind) => {
    const d = design(S, { co: co.id, kind }, true), m = lawsuit(S, d).merit;
    const status = d.blocks.length ? 'barred' : m >= .3 ? 'contested' : 'open';
    return { kind, name: LMT_KINDS[kind], label: LMT_KINDS[kind], status, capacity: isFinite(d.capacity) ? Math.max(0, d.capacity) : 0, merit: m, reasons: [...d.blocks, ...d.reasons], targets: d.targets.map((c) => c.id) };
  });
}

// ---------- a copy of the capital structure ----------
// Clones exactly what a closing touches: the issuer, its debt, and the accounts of everyone who holds or
// funds it, plus read-only references to whatever those accounts are marked against. The ledger's debt
// functions then work on the copy unchanged, and S.rng is a number, so the original cannot be disturbed.
function shadow(S, co, extra = []) {
  const W = { ...S, cos: { ...S.cos }, ents: { ...S.ents }, debts: {}, news: [], inbox: [], lmts: [], shadow: true }, own = co.debt, who = new Set(extra);
  const acct = (e) => { // funds hold hundreds of names: carry over only this one, since nothing here asks what else they own
    const from = e.port.debt, debt = {}; if (e.kind !== 'credit') for (const i in from) { debt[i] = from[i]; W.debts[i] ||= S.debts[i]; }
    for (const i of own) if (from[i]) debt[i] = { ...from[i] };
    return { ...e, cf: { ...e.cf }, port: { ...e.port, debt }, ...(e.tax ? { tax: { ...e.tax }, stats: { ...e.stats } } : { qx: { ...e.qx } }) };
  };
  for (const i of own) { const D = S.debts[i]; if (!D) continue; W.debts[i] = { ...D, holders: { ...D.holders }, lenders: D.lenders && { ...D.lenders } }; for (const k in D.holders) who.add(k); for (const k in D.lenders) who.add(k); }
  for (const k of who) if (S.ents[k]) W.ents[k] = acct(S.ents[k]); else if (S.cos[k]) W.cos[k] = acct(S.cos[k]);
  const c = W.cos[co.id] = { ...acct(co), debt: [...own], silos: { ...co.silos }, segs: co.segs.map((s) => ({ ...s })) };
  return { W, co: c };
}
// Prices a (copied) structure. `val` is what a holder should think a claim is worth: its market price,
// except to the extent a filing is imminent, when it is a recovery less a year in court.
function measure(S, co) {
  refreshLiquidity(S, co);
  const k = capital(S, co); co.h = hazard(S, k.V, k.D, k.vol, co.liq); repriceDebt(S, co, k);
  const short = clamp(1 - co.liq, 0, 1), imm = clamp(short * (.12 + 1.1 * co.h) + (co.dis ? .25 * short : 0), 0, .8);
  const wf = EVX.map((x, i) => waterfall(S, co, { ev: k.EV * x, cash: Math.max(0, co.cash) * (i ? 1 : .4), admin: k.EV * x * .05 })), rec = {}, px = {}, val = {};
  let int = 0, all = 0, next = null;
  for (const D of debtsOf(S, co)) {
    rec[D.id] = wf.map((w) => w.rec[D.id] ?? (D.face > 0 ? 0 : 1)); px[D.id] = D.px; val[D.id] = (1 - imm) * D.px + imm * .92 * rec[D.id][0];
    const c = D.face * effCpn(S, D); all += c; if (!D.pik) int += c;
    if (D.face > 0 && (!next || D.mat < next.d)) next = { d: D.mat, id: D.id, name: D.name, face: D.face, yrs: Math.max(0, (D.mat - S.day) / DAYS_YR) };
  }
  return { ...k, h: co.h, liq: co.liq, imm, eq: equityValue(k.V, k.D, k.vol), rec, px, val, cash: co.cash, int, all, next, liquidity: liquidity(S, co), wf };
}
const statusQuo = (S, co) => { const x = shadow(S, co); return { ...x, m: measure(x.W, x.co) }; };
function rows(S, co, m, old = null) {
  return debtsOf(S, co).filter((D) => D.face > 1e-6 || D.commit > 0).sort((a, b) => (a.silo ? 0 : 1) - (b.silo ? 0 : 1) || a.rank - b.rank || b.face - a.face)
    .map((D) => ({ id: D.id, rank: D.rank, rankName: D.silo ? `Structurally senior at ${co.silos[D.silo]?.name || 'the new subsidiary'}` : rankName(D.rank), name: D.name, silo: D.silo, guar: D.guar, claimX: D.claimX || 1, face: D.face, commit: D.commit || 0, rec: m.rec[D.id], px: m.px[D.id], val: m.val[D.id], cpn: effCpn(S, D), pik: !!D.pik, mat: D.mat, stripped: !!D.docs.stripped, isNew: old ? !old.has(D.id) : false }));
}
const summary = (S, co, m, old) => ({ rows: rows(S, co, m, old), debt: m.D, cashInt: m.int, interest: m.all, cash: m.cash, liquidity: m.liquidity, nextMaturity: m.next, lev: m.D / Math.max(estEbitda(co), 1e-6), h: m.h, imminent: m.imm, equity: m.eq, silos: Object.values(co.silos || {}).map((z) => ({ ...z })) });

// ---------- designing a deal ----------
// Fills in whatever the caller left out with terms a sensible banker would propose, checks the numbers,
// and reads the documents. `bad` holds input errors; `blocks` holds things the documents or arithmetic forbid.
function needs(S, co) {
  const ds = debtsOf(S, co), burn = Math.max(0, -fcfRun(S, co)), wall = sum(ds, (D) => (main(D) && D.mat - S.day < 400 ? D.face : 0));
  return { burn, wall, gap: Math.max(0, burn * 1.25 + minCash(co) * 3 - co.cash), D: totalDebt(S, co) };
}
const traits = (S, k) => {
  const e = S.ents[k];
  if (k === 'ST' || (!e && !S.cos[k])) return { fk: 'dispersed', aggr: .1, coop: .4, lit: .05, par: .6, rel: 0 };
  if (S.cos[k]) return { fk: 'company', aggr: .35, coop: .5, lit: .3, par: .5, rel: 0 };
  if (e.kind === 'credit') return { fk: e.fk, aggr: e.aggr, coop: e.coop, lit: e.lit, par: e.par, rel: clamp(e.rel || 0, -1, 1) };
  return { fk: e.kind === 'raider' ? 'raider' : e.kind, aggr: e.ruth ?? .5, coop: .3, lit: .5, par: .1, rel: 0 };
};
const CHEQUE = { clo: .35, distressed: 1.5, private: 1.5, mutual: .8, insurer: .7, bankdesk: .2, raider: 1, dispersed: .7 }; // appetite for new money per unit of old
const swp = (S, T) => (yld(S, T * .55) + yld(S, T)) / 2;

function design(S, raw = {}, bare = false) {
  const bad = [], blocks = [], reasons = [], co = typeof raw.co === 'string' ? get(S, raw.co) : null, kind = raw.kind;
  const out = { sp: { co: raw.co, kind }, co, bad, blocks, reasons, targets: [], capacity: 0, routes: [], moved: 0 };
  if (!co) { bad.push('No such company.'); return out; }
  if (!live(co)) { bad.push(co.status === 'ch11' ? `${co.name} is in chapter 11. The court does the liability management now.` : `${co.name} no longer exists, which has settled its liabilities.`); return out; }
  if (!Object.hasOwn(LMT_KINDS, kind)) { bad.push('No such kind of transaction.'); return out; }
  const n = (key, def, lo, hi, what) => { const v = raw[key]; if (v == null) return def; if (typeof v !== 'number' || !isFinite(v) || v < lo || v > hi) { bad.push(what); return def; } return v; };
  const cs = classesOf(S, co), docs = cs.filter((c) => !c.silo), need = needs(S, co), EV = marketEV(S, co), sec = docs.filter((c) => c.rank < 40);
  const sp = out.sp = { co: co.id, kind, by: real(S, raw.by) ? raw.by : co.id, days: Math.round(n('days', 15, 10, 20, 'A solicitation runs between 10 and 20 trading days.')), sweet: n('sweet', 0, 0, .05, 'A consent fee must be between zero and 5% of the class.') };
  if (raw.outs != null && !['excluded', 'tier', 'ratable'].includes(raw.outs)) bad.push('Outsiders are excluded, offered a worse tier, or offered ratably.');
  for (const [k, what] of [['lead', 'lead group'], ['segs', 'list of divisions']]) if (raw[k] != null && (!Array.isArray(raw[k]) || raw[k].some((x) => typeof x !== 'string'))) bad.push(`The ${what} is not a list of names.`);
  const ask = Array.isArray(raw.lead) ? [...new Set(raw.lead)] : null;
  if (ask?.some((k) => !real(S, k))) bad.push('Someone in the lead group does not exist.');
  sp.commit = {};
  if (raw.commit != null && (typeof raw.commit !== 'object' || Array.isArray(raw.commit))) bad.push('Commitments are listed by lender.');
  else for (const k in raw.commit) { const v = raw.commit[k]; if (!real(S, k) || typeof v !== 'number' || !isFinite(v) || v < 0) bad.push('A new-money commitment must be a sensible amount from someone real.'); else if (v > 0) sp.commit[k] = v; }

  // targets: which classes are being asked
  const find = (id) => cs.find((c) => c.id === id || c.ds.some((D) => D.id === id));
  let T = [];
  if (raw.target != null && !(Array.isArray(raw.target) && !raw.target.length)) { T = [raw.target].flat().map((x) => (typeof x === 'string' ? find(x) : null)); if (T.includes(undefined) || T.includes(null)) { bad.push('No such class of debt.'); T = []; } }
  const pool = docs.filter((c) => c.face > 0);
  if (!T.length && VOTES[kind] || !T.length && kind === 'buyback') {
    if (kind === 'ae') T = pool.filter((c) => c.rank >= 20).sort(by((c) => Math.min(...c.ds.filter((D) => D.face > 0).map((D) => D.mat)))).slice(0, 1);
    if (kind === 'exchange') T = pool.filter((c) => c.rank >= 30).sort(by((c) => { const D = c.ds[0]; return c.face * (1.15 - Math.min(1, D.px)) * (D.mat - S.day < 400 ? 2.5 : 1); }, -1)).slice(0, 1);
    if (kind === 'd4e') { const f = fulcrum(waterfall(S, co, { ev: EV * .9, cash: co.cash, admin: EV * .04 })); T = f ? [find(f.id)] : pool.slice(-1); if (T[0]?.silo) T = pool.slice(-1); }
    if (kind === 'buyback') T = pool.filter((c) => c.ds.some((D) => D.kind !== 'RCF' && D.face > 0)).sort(by((c) => Math.min(...c.ds.filter((D) => D.kind !== 'RCF').map((D) => D.px)))).slice(0, 1);
  }
  if (kind === 'uptier') T = docs.filter((c) => c.rank === RANK.L1 && c.face > 0); // everyone level with the target must be dealt with, whoever was named
  out.targets = T; sp.target = T.map((c) => c.id);
  const face = sum(T, (c) => sum(c.ds, (D) => (D.kind === 'RCF' ? 0 : D.face)));

  // money terms common to anything that raises cash
  if (MONEY[kind]) {
    sp.oid = n('oid', .97, .8, 1, 'New money is issued at between 80 and 100.');
    sp.T = n('T', 5, 1, 10, 'New debt runs between one and ten years.');
    sp.cpn = n('cpn', Math.round(clamp(.055 + Math.min(co.h, .3) * .12, .055, .1) * 400) / 400, 0, .16, 'That spread is not a spread.');
    sp.pik = !!raw.pik; sp.backstop = n('backstop', .03, 0, .15, 'A backstop fee is between zero and 15% of the new money.');
  }
  if (kind === 'uptier') {
    sp.outs = raw.outs || (T.some((c) => c.docs.antiSub) ? 'ratable' : 'excluded');
    const px = face ? sum(T, (c) => sum(c.ds, (D) => (D.kind === 'RCF' ? 0 : D.face * D.px))) / face : 1;
    sp.roll = n('roll', sp.outs === 'ratable' ? 1 : sig(clamp(px * .4 + .56, .75, .96), 3), .4, 1.05, 'Old loans roll at between 40 and 105 cents.');
    if (raw.sweet == null && sp.outs === 'ratable') sp.sweet = .01;
    sp.late = n('late', sig(sp.roll * .88, 3), .3, 1, 'Late joiners roll at between 30 cents and par.');
    sp.strip = raw.strip == null ? sp.outs !== 'ratable' : !!raw.strip;
    if (docs.some((c) => c.rank < RANK.L1)) blocks.push('There is super-priority debt already. Its documents were written by people who had just done this to someone else, and say it may not be done to them.');
    else if (!T.length || face <= 0) blocks.push('There is no first-lien term debt to exchange.');
    for (const c of T) { const w = wayAround(S, c, sp.outs); out.routes.push({ id: c.id, ...w }); (w.ok ? reasons : blocks).push(w.text); }
    // the class being amended waives its own covenants; the documents below it do not
    const b = tightest(S, co, docs.filter((c) => c.rank > RANK.L1), 'incr'); out.capacity = Math.min(b.cap, EV * .45); out.maxNew = out.capacity;
    if (b.who && b.cap < EV * .45) reasons.push(`New super-priority liens must fit the debt basket in the ${b.who.doc}: ${money(b.cap)}.`);
    sp.newMoney = n('newMoney', sig(Math.min(Math.max(need.gap, need.D * .06), out.capacity * .95), 3), 0, 1e6, 'New money must be a positive amount.');
  }
  if (SILO[kind]) {
    const loans = docs.filter((c) => c.loan && !c.docs.stripped), jc = loans.find((c) => c.docs.jc), left = ipLeft(co), all = co.ip.share * EV, chewy = docs.find((c) => !c.docs.stripped && c.docs.chewy);
    const u = tightest(S, co, docs, 'unsub'), un = tightest(S, co, docs, 'unsub', 'nong'), soft = raw.release ? un.cap : u.cap, asked = raw.segs != null || raw.ipPart != null;
    sp.release = !!raw.release; sp.segs = Array.isArray(raw.segs) ? raw.segs.filter((x) => typeof x === 'string') : [];
    if (sp.segs.some((id) => !co.segs.some((s) => s.id === id && !s.silo))) bad.push('That division is not available to transfer.');
    sp.ipPart = n('ipPart', asked || jc || left <= .01 ? 0 : sig(clamp(Math.min(left, soft / Math.max(all, 1e-6)), 0, left), 3), 0, 1, 'An undivided interest in the IP is between zero and all of it.');
    if (!asked && sp.ipPart < .1) { // no useful IP to move: send the biggest division that fits
      sp.ipPart = 0; const s = co.segs.length > 1 && co.segs.filter((x) => !x.silo && assetValue(S, co, 0, [x.id]) <= un.cap).sort(by((x) => segEV(S, x), -1))[0];
      if (s) sp.segs = [s.id]; else blocks.push(jc ? `The ${jc.doc} has an IP blocker, and no division fits the baskets.` : left <= .01 ? 'The intellectual property has already left, and nothing else fits the baskets.' : `Unrestricted-subsidiary capacity of ${money(soft)} would not move enough to lend against.`);
    }
    out.moved = assetValue(S, co, sp.ipPart, sp.segs);
    if (sp.ipPart > 0 && jc) blocks.push(`The ${jc.doc} has an IP blocker: ${co.ip.name} may not leave the credit group.`);
    if (sp.ipPart > left + 1e-6) blocks.push(left > .01 ? `Only ${pct(left, 0)} of ${co.ip.name} is still inside the credit group.` : 'The intellectual property has already left.');
    if (sp.segs.length && sp.segs.length >= co.segs.length) blocks.push('The company cannot transfer everything it does. Someone has to be the borrower.');
    if (sp.release && chewy) blocks.push(`The ${chewy.doc} keeps guarantees in place after a minority transfer.`);
    if (out.moved <= 0 && !blocks.length) blocks.push('Nothing is being moved.');
    out.stack = out.moved > u.cap * 1.001; // stacking investment capacity through a non-guarantor: the trap door
    if (out.moved > un.cap * 1.001) blocks.push(`${money(out.moved)} of value exceeds ${money(un.cap)}, all the investment capacity there is.`);
    else if (out.stack && out.moved > 0) reasons.push(`Uses the unrestricted basket (${money(u.cap)}) and then the non-guarantor basket behind it. Lenders call this a trap door.`);
    else if (out.moved > 0) reasons.push(`${money(out.moved)} of value moves within an unrestricted-subsidiary basket of ${money(u.cap)}${u.who ? ` (the ${u.who.doc} governs)` : ''}.`);
    if (sp.release && !chewy) reasons.push('Releases guarantees by handing a minority stake to a friendly party.');
    const adv = out.moved * .7, inc = kind === 'pariplus' ? tightest(S, co, docs, 'incr') : { cap: Infinity };
    out.maxNew = Math.min(adv, inc.cap); out.capacity = u.cap;
    if (kind === 'pariplus') { reasons.push(`The guarantee from the main group uses incremental capacity of ${money(inc.cap)}.`); if (sp.release) sp.release = false; }
    sp.newMoney = n('newMoney', sig(Math.min(Math.max(need.gap + need.wall * .5, out.moved * .4), out.maxNew * .88), 3), 0, 1e6, 'New money must be a positive amount.');
    if (sp.newMoney > adv * 1.001) blocks.push(`Lenders will advance about ${money(adv)} against ${siloName(co, sp)}, and no more.`);
    else if (sp.newMoney > inc.cap * 1.001) blocks.push(`The guarantee exceeds incremental capacity of ${money(inc.cap)}.`);
  }
  if (kind === 'doubledip') {
    const dd = sec.find((c) => !c.docs.stripped && c.docs.dd), b = tightest(S, co, docs, 'incr', 'nong');
    if (dd) blocks.push(`The ${dd.doc} requires intercompany claims to be subordinated. One dip only.`);
    out.capacity = out.maxNew = Math.min(b.cap, EV * .35);
    reasons.push(`The guarantee and the intercompany loan use incremental and non-guarantor baskets: ${money(b.cap)}${b.who ? ` under the ${b.who.doc}` : ''}.`);
    sp.newMoney = n('newMoney', sig(Math.min(Math.max(need.gap + need.wall, need.D * .08), out.capacity * .92), 3), 0, 1e6, 'New money must be a positive amount.');
    if (sp.newMoney > EV * .35 * 1.001 && b.cap > EV * .35) blocks.push(`No one will lend more than about ${money(EV * .35)} on this structure, whatever the baskets say.`);
  }
  if (MONEY[kind] && !blocks.length) {
    if (!(sp.newMoney > .05)) (raw.newMoney != null && raw.newMoney <= .05 && kind !== 'uptier' ? bad : kind === 'uptier' ? reasons : blocks).push(kind === 'uptier' ? 'No new money: the exchange is a change of seat and nothing else.' : 'There is no new money in this deal.');
    if (sp.newMoney > out.maxNew * 1.001 && !SILO[kind]) blocks.push(`${money(sp.newMoney)} exceeds available capacity of ${money(out.maxNew)}.`);
  }
  if (kind === 'ae') {
    const c = T[0]; out.capacity = c?.face || 0;
    sp.fee = n('fee', sig(clamp(.4 * co.cash / Math.max(face, 1), 0, .01), 2), 0, .05, 'An extension fee is between zero and 5%.'); sp.bump = n('bump', Math.round(clamp(.005 + Math.min(co.h, .25) * .06, .005, .02) * 800) / 800, 0, .06, 'A spread increase is between zero and 600 basis points.');
    sp.ext = n('ext', 2.5, .5, 7, 'An extension runs from six months to seven years.'); sp.min = n('min', .7, .1, 1, 'Minimum participation is between 10% and all of the class.'); sp.tighten = raw.tighten == null ? true : !!raw.tighten;
    if (!c) blocks.push('There is nothing outstanding to extend.'); else reasons.push(`${c.name}: maturity is a sacred right, so an extension binds only the lenders who sign. The rest keep ${fmtDate(S, Math.min(...c.ds.map((D) => D.mat)))}.`);
  }
  if (kind === 'exchange') {
    const c = T[0], D = c?.ds.find((x) => x.kind !== 'RCF'), b = tightest(S, co, sec.filter((x) => x !== c), 'incr'); out.capacity = Math.min(b.cap, EV * .8);
    sp.rank = raw.rank == null ? RANK.L2 : raw.rank; if (![RANK.L1, RANK.L2].includes(sp.rank)) bad.push('New notes are first lien or second lien.');
    sp.T = n('T', sig(Math.max(5, D ? (D.mat - S.day) / DAYS_YR + 1.5 : 5), 2), 1, 12, 'New notes run between one and twelve years.'); sp.pik = !!raw.pik;
    sp.cpn = n('cpn', Math.round(clamp(yld(S, 5) + .05 + Math.min(co.h, .25) * .12 + (sp.pik ? .015 : 0), .06, .14) * 800) / 800, 0, .2, 'That coupon is not a coupon.');
    sp.ratio = n('ratio', null, .1, 1.05, 'Notes exchange at between 10 and 105 cents.'); sp.deathtrap = !!raw.deathtrap; sp.strip = raw.strip == null ? true : !!raw.strip;
    sp.min = n('min', .5, .1, 1, 'The minimum tender is between 10% and all of the class.');
    if (!D) blocks.push('There are no junior notes to exchange.'); else if (c.rank < RANK.L2) blocks.push(`The ${c.inl} is already first lien. There is no better seat to offer, short of an uptier.`);
    else if (c.rank <= sp.rank) blocks.push('The new notes must rank ahead of the old ones, or there is nothing to exchange for.');
    if (D && c.docs.antiSub && sp.strip) reasons.push(`${c.name}: holdouts keep principal, coupon and maturity, which are theirs. The covenants are the majority's to delete.`);
    else if (D) reasons.push(`Open to every holder of the ${c.inl}. Exit consents need more than ${pct(c.docs.thr, 0)}.`);
    if (b.who) reasons.push(`Junior liens must fit ${money(b.cap)} of capacity under the ${b.who.doc}.`);
    if (!blocks.length && out.capacity < c.face * .1) blocks.push(`Lien capacity of ${money(out.capacity)} is too small to be worth the printing.`);
  }
  if (kind === 'd4e') {
    const c = T[0]; out.capacity = c?.face || 0; sp.min = n('min', .75, .1, 1, 'Minimum participation is between 10% and all of the class.');
    sp.part = n('part', 1, .05, 1, 'Between 5% and all of each holder\'s paper may convert.'); sp.eqPct = n('eqPct', null, .01, .98, 'Creditors may receive between 1% and 98% of the equity.');
    if (!c || face <= 0) blocks.push('There is no debt to convert.'); else reasons.push(`Consensual: only holders who sign convert. Fulcrum paper is the ${c.inl}.`);
  }
  if (kind === 'buyback') {
    const c = T[0], D = c && (c.ds.find((x) => x.id === (raw.debt ?? raw.target) && x.kind !== 'RCF') || c.ds.filter((x) => x.kind !== 'RCF' && x.face > 0).sort(by((x) => x.px))[0]); sp.debt = D?.id || null;
    const spare = Math.max(0, co.cash - minCash(co) * 1.2), rp = c && c.rank > RANK.L1 ? tightest(S, co, sec.filter((x) => x.rank < c.rank), 'rp') : { cap: Infinity };
    if (!D) blocks.push('There is no term debt to buy back.');
    else if (D && c.loan && c.docs.buy === 'none') blocks.push(`The ${c.doc} has no exception allowing the borrower to buy its own loans.`);
    else {
      const ds = clamp(.004 + (1 - Math.min(D.px, 1)) * .06, .004, .05) + (c.docs.buy === 'dutch' && c.loan ? .02 : 0), sell = forSale(S, co, D); sp.px = n('px', sig(Math.min(1.02, D.px * (1 + ds)), 4), .01, 1.05, 'A bid is between one cent and 105.');
      out.capacity = Math.min(spare, rp.cap); sp.face = n('face', sig(Math.max(0, Math.min(sell * .6, out.capacity / sp.px * .97)), 4), 0, 1e6, 'Face must be a positive amount.');
      reasons.push(c.loan ? (c.docs.buy === 'dutch' ? 'By Dutch auction open to all lenders, which costs a couple of points.' : 'Open-market repurchase, in what is, this time, an open market.') : 'Bonds may be bought like anything else.');
      if (rp.who) reasons.push(`Paying junior debt early uses the restricted-payments basket in the ${rp.who.doc}: ${money(rp.cap)}.`);
      if (sp.px < D.px * .995) blocks.push(`Nobody sells at ${cents(sp.px)} what trades at ${cents(D.px)}.`);
      if (!(sp.face > 1e-3)) blocks.push(out.capacity <= 1e-3 ? 'There is no spare cash, or no permission to use it.' : 'Nothing would be bought.');
      else if (sp.face * sp.px > spare * 1.001) blocks.push(`It would cost ${money(sp.face * sp.px)} and the company can spare ${money(spare)}.`);
      else if (sp.face * sp.px > rp.cap * 1.001) blocks.push(`The restricted-payments basket allows ${money(rp.cap)}.`);
      if (sp.face > sell * 1.001) blocks.push(`Only about ${money(sell)} of face could be found for sale.`);
    }
  }
  if (bare || bad.length || blocks.length) { sp.lead = ask || []; return out; }

  // people, and the two exchange ratios that depend on what the paper is worth
  if (kind === 'uptier') out.auto = !ask, sp.lead = (ask || autoLead(S, co, T, sp)).filter((k) => T.some((c) => sum(Object.values(c.wd), (w) => w[k] || 0) > 0));
  else if (MONEY[kind]) sp.lead = ask || moneyMen(S, co, cs, sp);
  else sp.lead = ask || [];
  if (kind === 'uptier' && !sp.lead.length) blocks.push('No one in the lead group holds any of the paper.');
  if ((kind === 'exchange' && sp.ratio == null) || (kind === 'd4e' && sp.eqPct == null)) {
    const q = statusQuo(S, co), D0 = T[0].ds.find((x) => x.kind !== 'RCF'), v0 = q.m.val[D0.id];
    if (kind === 'exchange') { const t = trial(S, co, { ...sp, ratio: .7 }, T, .9); sp.ratio = sig(clamp((v0 + .07) / Math.max(.2, t.m.val[t.R.ids.nt] || .7), .25, 1), 3); }
    else { // enough equity that converting beats waiting, from the post-swap value of the equity
      const k = capital(S, co), E1 = Math.max(1e-6, equityValue(k.V, Math.max(0, k.D - face * sp.part), k.vol)); sp.eqPct = sig(clamp(v0 * 1.2 * face * sp.part / E1, .05, .95), 3);
    }
  }
  if (kind === 'exchange') sp.late = n('late', sig(sp.ratio * (sp.deathtrap ? .85 : 1), 3), .05, 1.05, 'Late tenders exchange at between 5 and 105 cents.');
  return out;
}
// A minimum winning coalition: enough votes to pass and a little over, because every extra participant
// dilutes the value taken from the ones left out. Greedy by appetite, then anyone not needed is uninvited.
const SPARE = .05;
function autoLead(S, co, T, sp) {
  const w = {}, cp = pact(co, T), got = {}, lead = [];
  for (const c of T) for (const k in c.w) if (k !== 'ST') w[k] = (w[k] || 0) + c.w[k];
  const rate = (k) => { const t = traits(S, k); return Math.sqrt(w[k]) * (.55 + t.aggr * .7 + (t.fk === 'distressed' || t.fk === 'private' ? .25 : 0)) * (cp.has(k) ? .25 : 1) * (k === sp.by ? 99 : 1); };
  const revolver = new Set(); for (const c of T) for (const D of c.ds) if (D.kind === 'RCF') for (const k in c.wd[D.id]) revolver.add(k);
  for (const k of Object.keys(w).sort(by(rate, -1))) {
    if (sp.outs === 'ratable' ? lead.length >= 3 : T.every((c) => (got[c.id] || 0) > (c.docs.thr + SPARE) * c.tot)) break;
    lead.push(k); for (const c of T) got[c.id] = (got[c.id] || 0) + (c.w[k] || 0);
  }
  if (sp.outs !== 'ratable') for (const k of [...lead].reverse()) if (k !== sp.by && T.every((c) => got[c.id] - (c.w[k] || 0) > (c.docs.thr + SPARE) * c.tot)) { lead.splice(lead.indexOf(k), 1); for (const c of T) got[c.id] -= c.w[k] || 0; }
  if (sp.outs !== 'ratable') for (const k of revolver) if (!lead.includes(k) && k !== 'ST' && T.every((c) => c.ds.every((D) => D.kind === 'RCF' || !c.wd[D.id][k]))) lead.push(k); // pure revolving lenders always get a letter
  return lead;
}
function moneyMen(S, co, cs, sp) { // who lends into a structured deal: opportunists already in the name, then the usual suspects
  const held = {}; for (const c of cs) for (const k in c.w) held[k] = (held[k] || 0) + c.w[k] / Math.max(1, c.tot);
  const f = Object.values(S.ents).filter((e) => e.kind === 'credit' && ['distressed', 'private'].includes(e.fk)).sort(by((e) => e.aggr + e.size + (held[e.id] || 0) * 2 + (hash(co.id + e.id) % 100) / 70, -1)).map((e) => e.id);
  return [...new Set([...Object.keys(sp.commit), ...f.slice(0, sp.newMoney > 300 ? 3 : 2)])];
}
function forSale(S, co, D) { return sum(Object.keys(D.holders).filter((k) => k === 'ST' || S.ents[k]?.kind === 'credit'), (k) => D.holders[k] * (k === 'ST' ? .85 : .55)); }

// ---------- closing ----------
const TIGHT = { thr: .5, prs: 'aff', buy: 'dutch', antiSub: true, jc: true, chewy: true, dd: true, unsub: .1, nong: .1, incr: .15, rp: .05, mfn: true, port: false, addb: .1, cov: null };
// Exit consents delete covenants, not sacred rights: pro rata sharing and lien protection stay as they were.
const strip = (d) => ({ ...d, stripped: true, jc: false, chewy: false, dd: false, unsub: 9, nong: 9, incr: 9, rp: 9, cov: null });
const tighter = (d) => ({ ...d, jc: true, chewy: true, dd: true, antiSub: true, unsub: d.unsub * .5, nong: d.nong * .5, incr: d.incr * .6, rp: d.rp * .4 });

// Cancellation of debt. Section 108 excludes the gain to the extent the debtor is insolvent, at the cost
// of its tax attributes; the rest is income like any other.
function forgive(S, co, amt, insolvent, booked = false) {
  const free = clamp(Math.min(amt, insolvent), 0, Infinity); co.nol = Math.max(0, co.nol - free); co.qx.one += (booked ? 0 : amt) - free;
}
// Swap old paper for new with no cash. A recapitalisation: the holder's basis and holding period carry over.
function swap(S, co, legs, x) {
  const hold = {}, basis = {}, day = {}; let gone = 0;
  for (const l of legs) {
    const p = ent(S, l.eid)?.port.debt[l.D.id], avg = p ? p.cost / p.q : 1, d = p?.day ?? S.day;
    const f = moveDebt(S, l.eid, null, l.D, l.face, avg, { noTax: true }); if (f <= 0) continue;
    l.D.face -= f; gone += f; hold[l.eid] = (hold[l.eid] || 0) + f * l.ratio; basis[l.eid] = (basis[l.eid] || 0) + f * avg; day[l.eid] = Math.min(day[l.eid] ?? 1e9, d);
  }
  for (const D of new Set(legs.map((l) => l.D))) if (D.face < 1e-6 && D.kind !== 'RCF') removeDebt(S, D);
  if (gone <= 0) return { D: null, gone: 0, hold };
  const D = x && addDebt(S, co, { ...x, face: sum(Object.values(hold)), holders: hold });
  if (D) for (const k in basis) { const p = ent(S, k)?.port.debt[D.id]; if (p) { p.cost = basis[k]; p.day = day[k]; } }
  return { D, gone, hold, basis, day };
}
// New money: lenders pay `px` for `faces`; `gift` is a backstop fee paid in the same paper.
function lend(S, co, x, faces, gift, px) {
  const hold = { ...faces }; for (const k in gift) hold[k] = (hold[k] || 0) + gift[k];
  const tot = sum(Object.values(faces)), g = sum(Object.values(gift)), D = addDebt(S, co, { ...x, px, face: tot + g, holders: hold });
  for (const k in hold) { const e = ent(S, k), c = (faces[k] || 0) * px; if (!e) continue; e.port.debt[D.id].cost = c; cash(S, k, -c, isCo(S, k) ? 'inv' : 'trade'); }
  cash(S, co.id, tot, 'debt'); cash(S, co.id, -tot * (1 - px), 'fee'); co.qx.fee += tot * (1 - px) + g;
  return D;
}
function fees(S, co, to, adv) { // consent fees to those who signed, and advisers for both sides, all from the company
  let t = adv; for (const k in to) { t += to[k]; if (ent(S, k)) income(S, k, to[k]); }
  cash(S, co.id, -t, 'fee'); co.qx.fee += t; return t;
}
function allot(S, co, sp, w) { // split the new money: stated commitments first, the rest by appetite
  const out = {}; let left = sp.newMoney;
  for (const k in sp.commit) { const f = Math.min(sp.commit[k], left, ent(S, k)?.kind === 'credit' ? Infinity : buyingPower(S, k, { rank: 10, co: co.id, px: sp.oid }) / sp.oid * .999); if (f > 1e-6) { out[k] = f; left -= f; } }
  const own = mine(S), W = {}; let tw = 0;
  for (const k in w) { if (own.has(k) || S.cos[k] || !(w[k] > 0) || sp.commit[k]) continue; W[k] = w[k] * (CHEQUE[traits(S, k).fk] ?? .5); tw += W[k]; }
  if (left > 1e-6) {
    let short = 0; const pot = left; for (const k in W) { const f = pot * W[k] / tw, x = ent(S, k)?.kind === 'raider' ? Math.min(f, buyingPower(S, k, { rank: 10, co: co.id, px: sp.oid }) * .5 / sp.oid) : f; if (x > 1e-6) out[k] = x; short += f - x; }
    if (!tw || short > 1e-6) out.ST = (out.ST || 0) + (tw ? short : left); // whatever the group cannot fund is syndicated
  }
  return out;
}
function steer(S, sp, nm) { // the ad hoc group's inner circle, who collect the backstop fee
  const g = sp.lead.filter((k) => nm[k] > 0).sort(by((k) => nm[k], -1)).slice(0, 3), t = sum(g, (k) => nm[k]), out = {};
  if (sp.backstop > 0) for (const k of g) out[k] = sp.newMoney * sp.backstop * nm[k] / t; return out;
}
function splitRevolver(S, co, D, part, x) { // extending lenders move their commitments (and drawings) to a new revolver
  const w = votesOf(D), tot = sum(Object.values(w)) || 1, a = sum(Object.keys(w), (k) => w[k] * (part[k] || 0)) / tot;
  if (a < .02) return null;
  if (a > .97) { Object.assign(D, x); return D; }
  const lenders = {}, rest = {}, legs = []; for (const k in w) { const y = part[k] || 0; if (y > 0) lenders[k] = w[k] * y; if (y < 1) rest[k] = w[k] * (1 - y); if (D.holders[k] && y > 0) legs.push({ D, eid: k, face: D.holders[k] * y, ratio: 1 }); }
  const base = { kind: 'RCF', rank: D.rank, commit: D.commit * a, lenders, fix: false, cpn: D.cpn, docs: { ...D.docs }, callPrem: 0, px: D.px, ...x };
  const N = swap(S, co, legs, base).D || addDebt(S, co, { ...base, face: 0, holders: {} });
  D.commit *= 1 - a; D.lenders = rest; return N;
}

// Executes a deal. `part[eid]` is the fraction of each holder's target paper that signed; `late[eid]` the
// fraction that came in on the worse terms. Runs on the real state or on a shadow, and never draws a
// random number, so the two agree.
function closeDeal(S, co, sp, T, part, late = {}) {
  const R = { ids: {}, raised: 0, rolled: 0, fees: 0, paid: {}, got: {}, silo: null, moved: 0 }, at = (y) => S.day + Math.round(y * DAYS_YR);
  const k0 = capital(S, co), under = Math.max(0, k0.D - k0.V), terms = T.flatMap((c) => c.ds).filter((D) => D.kind !== 'RCF' && D.face > 0);
  const legs = (m, ratio, skip = {}) => terms.flatMap((D) => Object.keys(D.holders).filter((k) => m[k] > 0).map((k) => ({ D, eid: k, face: D.holders[k] * (1 - (skip[k] || 0)) * m[k], ratio })));
  const newMoney = (x, w) => {
    const nm = allot(S, co, sp, w), g = steer(S, sp, nm); R.raised = sum(Object.values(nm)); R.paid = nm; R.backstop = sum(Object.values(g));
    if (R.raised <= 1e-6) return null;
    return lend(S, co, { kind: 'TL', fix: false, cpn: sp.cpn + (sp.pik ? .015 : 0), pik: sp.pik, mat: at(sp.T), amort: 0, callDay: at(1), callPrem: .03, docs: { ...TIGHT }, ...x }, nm, g, sp.oid);
  };
  let adv = .2;
  if (sp.kind === 'uptier') {
    // spread on the rolled loans: what they paid before, plus a little for the trouble
    const F = sum(terms, (D) => D.face) || 1, spr = sum(terms, (D) => D.face * (D.fix ? D.cpn - swp(S, Math.max(.5, (D.mat - S.day) / DAYS_YR)) : D.cpn)) / F, mk = (n, y) => ({ kind: 'TL', fix: false, cpn: clamp(spr + (sp.outs === 'ratable' ? .01 : .005) + (sp.pik ? .015 : 0), .02, .11), pik: sp.pik, mat: at(sp.T + y), amort: 0, callDay: S.day, callPrem: .01, docs: { ...TIGHT }, name: `${n} Term Loan due ${yr(S, at(sp.T + y))}` });
    const l1 = legs(part, sp.roll), l2 = sp.outs === 'tier' ? legs(late, sp.late, part) : [], w = {}; for (const l of l1) w[l.eid] = (w[l.eid] || 0) + l.face;
    const D1 = newMoney({ rank: RANK.SP1, name: `First-Out Term Loan due ${yr(S, at(sp.T))}` }, w);
    const a = swap(S, co, l1, { ...mk('Second-Out', .25), rank: RANK.SP2 }), b = swap(S, co, l2, { ...mk('Third-Out', .5), rank: RANK.SP3 });
    R.rolled = a.gone + b.gone; forgive(S, co, R.rolled - (a.D?.face || 0) - (b.D?.face || 0), under);
    Object.assign(R.ids, { sp1: D1?.id, sp2: a.D?.id, sp3: b.D?.id });
    // the revolver rides first-out and extends alongside: that is the price of its vote
    for (const c of T) for (const D of c.ds) if (D.kind === 'RCF') { R.undo ||= {}; R.undo.rcf = D.id; D.rank = RANK.SP1; D.mat = Math.max(D.mat, at(sp.T - .5)); D.name = `Super-Priority Revolver due ${yr(S, D.mat)}`; D.docs = { ...D.docs, antiSub: true, prs: 'aff' }; }
    if (sp.strip) for (const D of terms) if (D.face > 1e-6 && !D.docs.stripped) { (R.undo ||= {}).docs = { ...(R.undo.docs || {}), [D.id]: D.docs }; D.docs = strip(D.docs); }
    R.got = feeMap(l1, sp.sweet); adv += .015 * R.raised + .004 * R.rolled;
  }
  if (MONEY[sp.kind] && sp.kind !== 'uptier') {
    const w = Object.fromEntries(sp.lead.map((k) => [k, S.ents[k]?.size || .5])), y = yr(S, at(sp.T)); let x;
    if (SILO[sp.kind]) {
      const z = S.shadow ? '_z' : uid(S, 'z'), nm = sp.ipPart > 0 ? `${co.name.split(' ')[0]} IP Holdings` : `${co.name.split(' ')[0]} ${co.segs.find((s) => sp.segs.includes(s.id)).name} Holdings`;
      R.moved = assetValue(S, co, sp.ipPart, sp.segs); co.silos[z] = { id: z, name: nm, ip: co.ip.share * sp.ipPart, ipPart: sp.ipPart, d: S.day }; for (const s of co.segs) if (sp.segs.includes(s.id)) s.silo = z;
      R.silo = z; x = { rank: RANK.L1, silo: z, guar: sp.kind === 'pariplus' ? RANK.L1 : null, name: `${sp.kind === 'pariplus' ? 'Pari-Plus' : 'Holdings'} Term Loan due ${y}` };
    } else x = { rank: RANK.L1, claimX: 2, name: `Finance Co. Double-Dip Term Loan due ${y}` };
    R.ids.nt = newMoney(x, w)?.id; adv += .02 * R.raised;
  }
  if (sp.kind === 'ae') {
    const mat = Math.max(S.day, ...terms.map((D) => D.mat), ...(terms.length ? [] : T[0].ds.map((D) => D.mat))) + Math.round(sp.ext * DAYS_YR), l = legs(part, 1), big = [...terms].sort(by((D) => D.face, -1))[0], tone = (d) => (sp.tighten && !d.stripped ? tighter(d) : d);
    if (big) { const loan = isLoan(big), a = swap(S, co, l, { kind: big.kind === 'CONV' ? 'NOTE' : big.kind, rank: big.rank, silo: big.silo, guar: big.guar, claimX: big.claimX, fix: big.fix, pik: big.pik, cpn: sum(terms, (D) => D.face * D.cpn) / sum(terms, (D) => D.face) + sp.bump, mat, amort: big.amort, callDay: at(.5), callPrem: .01, docs: tone({ ...big.docs }), name: `Extended ${loan ? (big.rank >= 30 ? 'Second Lien Term Loan' : 'Term Loan') : big.rank < 40 ? 'Secured Notes' : 'Senior Notes'} due ${yr(S, mat)}` }); R.ids.nt = a.D?.id; R.rolled = a.gone; }
    R.got = feeMap(l, sp.fee + sp.sweet);
    for (const D of T[0].ds) if (D.kind === 'RCF' && D.mat < mat - 130) { // revolving lenders are asked too, for the same fee on commitments
      const w = votesOf(D); for (const k in w) if (part[k] > 0) R.got[k] = (R.got[k] || 0) + w[k] * part[k] * sp.fee * .5;
      const N = splitRevolver(S, co, D, part, { mat: mat - 130, cpn: D.cpn + sp.bump * .5, name: `Extended Revolver due ${yr(S, mat - 130)}` }); if (N) R.ids.rcf = N.id;
    }
    adv += .003 * R.rolled;
  }
  if (sp.kind === 'exchange') {
    const early = legs(part, sp.ratio), tardy = legs(late, sp.late, part), all = [...early, ...tardy], c = design(S, { co: co.id, kind: 'exchange', target: T[0].id }, true).capacity, want = sum(all, (l) => l.face * l.ratio), asked = sum(all, (l) => l.face), f = want > c ? c / want : 1, old = sum(terms, (D) => D.face);
    for (const l of all) l.face *= f; R.prorated = f;
    const a = swap(S, co, all, { kind: 'NOTE', rank: sp.rank, fix: true, cpn: sp.cpn, pik: sp.pik, mat: at(sp.T), callDay: at(2), callPrem: .04, docs: { ...TIGHT, incr: .3 }, name: `${sp.rank === RANK.L1 ? 'New Secured' : 'Second Lien'} ${sp.pik ? 'PIK ' : ''}Notes due ${yr(S, at(sp.T))}` });
    R.ids.nt = a.D?.id; R.rolled = a.gone; forgive(S, co, a.gone - (a.D?.face || 0), under);
    if (sp.strip && asked > T[0].docs.thr * old) for (const D of terms) if (D.face > 1e-6 && !D.docs.stripped) { (R.undo ||= {}).docs = { ...(R.undo.docs || {}), [D.id]: D.docs }; D.docs = strip(D.docs); }
    R.got = feeMap(early, sp.sweet); adv += .008 * R.rolled;
  }
  if (sp.kind === 'd4e') {
    const F = sum(terms, (D) => D.face) * sp.part, l = legs(Object.fromEntries(Object.keys(part).map((k) => [k, part[k] * sp.part])), 1), a = swap(S, co, l, null), k = capital(S, co), E = equityValue(k.V, k.D, k.vol), q = co.shares * sp.eqPct / (1 - sp.eqPct) * a.gone / Math.max(1e-9, F);
    R.rolled = a.gone; R.eqPct = q / (co.shares + q); R.eqVal = E * R.eqPct; R.shares = q; forgive(S, co, a.gone - R.eqVal, under); co.shares += q;
    // ownership change: section 382 rations the surviving losses to a trickle worth a few points of equity a year
    if (R.eqPct > .5) co.nol = Math.min(co.nol, E * .035 * 12);
    if (!S.shadow && a.gone > 0) {
      co.px = co.p0 = Math.max(.01, E / co.shares * Math.exp(co.flow));
      for (const h in a.hold) { if (!ent(S, h)) continue; const n = q * a.hold[h] / a.gone; moveShares(S, h, co, n, a.basis[h] / n);
        const f = traits(S, h).fk; if (['clo', 'mutual', 'insurer', 'bankdesk'].includes(f)) { moveShares(S, h, co, -n, co.px * .97); cash(S, h, n * co.px * .97, 'trade'); } } // loan funds cannot keep stock: they place it the same afternoon
      refreshControl(S, co);
    }
    R.got = feeMap(l, sp.sweet); adv += .012 * R.rolled;
  }
  if (sp.kind === 'buyback') {
    const D = S.debts[sp.debt]; let left = sp.face; const tot = forSale(S, co, D);
    for (const k of Object.keys(D.holders)) { if (!(k === 'ST' || S.ents[k]?.kind === 'credit')) continue; const f = Math.min(left, sp.face / tot * D.holders[k] * (k === 'ST' ? .85 : .55)); if (f <= 1e-9) continue; R.rolled += reduceDebt(S, D, f, sp.px, 'debt', k); left -= f; R.got[k] = f * sp.px; }
    forgive(S, co, R.rolled * (1 - sp.px), under, true); R.spent = R.rolled * sp.px; adv = .002 * R.spent; R.fees = fees(S, co, {}, adv); return R;
  }
  R.fees = fees(S, co, R.got, adv) - adv; R.adv = adv; return R;
}
const feeMap = (legs, f) => { const o = {}; if (f > 0) for (const l of legs) o[l.eid] = (o[l.eid] || 0) + l.face * f; return o; };

// Run a closing on a copy. `cap` keeps a sliver of every class outside, so a stub always exists to be priced.
function trial(S, co, sp, T, fill, part = null, late = null) {
  const x = shadow(S, co, [...Object.keys(sp.commit || {}), ...(sp.lead || [])]), c = classesOf(x.W, x.co).filter((y) => T.some((t) => t.id === y.id));
  if (!part) { part = {}; for (const y of T) for (const D in y.wd) for (const k in y.wd[D]) part[k] = fill; }
  const R = closeDeal(x.W, x.co, sp, c, part, late || {}); relieve(x.W, x.co); return { ...x, R, m: measure(x.W, x.co) };
}
function relieve(S, co) { // distress ends when the next few months can be paid for, not when the press release says so
  const have = liquidity(S, co) - minCash(co) * .8; if (co.dis && have > 0 && !debtsOf(S, co).some((D) => D.mat - S.day < 130 && D.face > have)) co.dis = null;
}

// ---------- litigation risk ----------
function lawsuit(S, d, m0 = null, m1 = null) { // plaintiffs' odds, claim by claim, from the documents and the facts
  const { sp, co, targets: T } = d, claims = [], add = (claim, merit, text) => merit > .005 && claims.push({ claim, merit: clamp(merit, .01, .92), text });
  if (!co || d.bad.length) return { merit: 0, claims, exposure: 0, plaintiffs: [] };
  const broke = m0 ? m0.D > m0.V : co.v > 0 && totalDebt(S, co) > co.v;
  if (sp.kind === 'uptier') {
    const w = [...d.routes].filter((r) => r.ok).sort(by((r) => r.m, -1))[0];
    if (w && w.how !== 'ratable') {
      add('Breach of pro rata sharing', w.m, { purchase: 'The document says "purchase" and an exchange is one. Plaintiffs will say otherwise at length.', amend: 'Required Lenders amended the sharing clause first. The order of signature pages will matter.', open: 'The exchange was negotiated privately and called an open market purchase. A court may ask who else was in the market.' }[w.how]);
      add('Implied covenant of good faith', .06 + (sp.strip ? .03 : 0), 'Nobody promised not to do this, which is what the implied covenant is for.');
    } else if (sp.backstop > .08) add('Unequal treatment through the backstop', .1, 'Everyone was offered the exchange. Only the steering group was offered the fee.');
  }
  if (MONEY[sp.kind] && [...(sp.lead || []), ...Object.keys(sp.commit)].some((k) => root(S, k) === root(S, co.id))) add('Insider participation', .16, 'An affiliate of the company took part on both sides of the table.');
  if (SILO[sp.kind]) {
    add('Breach of investment covenant', d.stack ? .3 : .09, d.stack ? 'Two baskets were stacked to move one asset. The plaintiffs count one basket.' : 'The transfer fits one basket at the company\'s valuation. The plaintiffs have another valuation.');
    add('Fraudulent transfer', broke ? .2 : .05, broke ? 'The company was insolvent when its best asset left for less than cash.' : 'The company was solvent at the time, on its own arithmetic.');
    if (sp.release) add('Improper guarantor release', .22, 'A minority stake went to a friend and a guarantee disappeared with it.');
    const share = d.moved / Math.max(marketEV(S, co), 1e-6); if (share > .3) add('Release of substantially all collateral', (share - .3) * .8, `${pct(share, 0)} of enterprise value left the collateral package. "Substantially all" has been litigated at lower numbers.`);
  }
  if (sp.kind === 'doubledip') { add('Breach of debt covenant', .08, 'Each dip consumes a basket. The plaintiffs would like to see the workings.'); if (broke) add('Equitable subordination', .07, 'One loan, two claims, one insolvent estate.'); }
  if (sp.kind === 'exchange') { add('Coercive exit consents', (sp.strip ? .07 : .02) + (sp.deathtrap ? .05 : 0), 'Holders could say no, to new terms and then to the old covenants. Precedent calls this hard bargaining.'); if (sp.rank === RANK.L1) add('Breach of lien covenant', .06, 'The new liens fit the basket on the company\'s count. First-lien lenders are counting again.'); }
  if (sp.kind === 'ae') add('Breach of pro rata sharing', .02, 'Offered to all, accepted by some. There is not much here.');
  claims.sort(by((c) => c.merit, -1));
  const merit = claims.length ? clamp(1 - claims.reduce((a, c, i) => a * (1 - c.merit * (i ? .5 : 1)), 1), .01, .92) : 0;
  return { merit, claims, exposure: 0, plaintiffs: [] };
}

// ---------- coalitions ----------
export function coopsOf(co) { return co?.coops || []; }
function pact(co, T) { const m = new Set(); for (const p of coopsOf(co)) if (T.some((c) => c.id === p.cls)) for (const k of p.mem) m.add(k); return m; }
export function coopStatus(S, coId) {
  const co = get(S, coId), cs = co && live(co) ? classesOf(S, co) : [], out = { active: false, pct: 0, majority: false, lead: null, exp: null, members: [], list: [] };
  for (const p of coopsOf(co)) {
    const c = cs.find((x) => x.id === p.cls); if (!c || !c.tot) continue;
    const members = p.mem.filter((k) => c.w[k] > 0).map((k) => ({ eid: k, name: nameOf(S, k), face: c.w[k], pct: c.w[k] / c.tot })).sort(by((x) => x.face, -1)), share = sum(members, (x) => x.pct);
    out.list.push({ cls: p.cls, name: c.name, inl: c.inl, lead: p.lead, leadName: nameOf(S, p.lead), d: p.d, exp: p.exp, members, pct: share, majority: share > c.docs.thr, blocking: share >= 1 - c.docs.thr });
  }
  const top = [...out.list].sort(by((x) => x.pct, -1))[0]; if (top) Object.assign(out, { active: true, pct: top.pct, majority: top.majority, lead: top.lead, exp: top.exp, members: top.members }); return out;
}
// How each holder sees the deal. Economics first (value in, value out, value if nothing happens), then
// character. The reference point mixes the last two: a lender who is not pivotal fears being left behind,
// and one who is can afford to compare the offer with the status quo.
function canvass(S, d, m0) {
  const { sp, co, targets: T } = d, k = sp.kind, open = k !== 'uptier' || sp.outs === 'ratable', lead = new Set(sp.lead), sys = mine(S), boss = root(S, co.id), rows = [];
  if (!VOTES[k]) return bystanders(S, d, m0);
  const all = {}; for (const c of T) for (const D of c.ds) for (const h in c.wd[D.id]) (all[h] ||= []).push({ c, D, w: c.wd[D.id][h] });
  // the deal as its supporters imagine it: everyone asked says yes, less a sliver
  const part = {}, late = {}; for (const h in all) { if (open || lead.has(h)) part[h] = .97; else if (sp.outs === 'tier') late[h] = .9; }
  const g = trial(S, co, sp, T, 0, part, late), v = g.m.val, id = g.R.ids, stub = T.flatMap((c) => c.ds).filter((D) => D.kind !== 'RCF' && v[D.id] != null).sort(by((D) => D.face, -1))[0], eqPer = g.R.rolled ? g.R.eqVal / g.R.rolled : 0;
  const cp = pact(co, T), split = k === 'uptier' && !open && [...cp].some((h) => !lead.has(h));
  for (const h in all) {
    const t = traits(S, h), W = sum(all[h], (x) => x.w), aff = !T.some((c) => c.w[h] > 0), asked = open || lead.has(h) || sp.outs === 'tier', prime = open || lead.has(h);
    const mean = (f) => sum(all[h], (x) => x.w * f(x.D)) / W, rec = (m, i, z = 1) => (z ? (m.rec[z]?.[i] ?? 0) : 0);
    const seat = (D, f) => { // per unit of old paper, what the offered seat yields, read by f off the post-deal structure
      if (k === 'uptier') return D.kind === 'RCF' ? f(D.id) : prime ? sp.roll * f(id.sp2) : sp.late * f(id.sp3);
      if (k === 'ae') return f(D.kind === 'RCF' ? id.rcf || D.id : id.nt); if (k === 'exchange') return (g.R.prorated ?? 1) * sp.ratio * f(id.nt) + (1 - (g.R.prorated ?? 1)) * f(D.id); return sp.part * eqPer * .9 + (1 - sp.part) * f(D.id); };
    const extra = ((g.R.got[h] || 0) + (id.sp1 ? (g.R.paid[h] || 0) * (v[id.sp1] - sp.oid) + (steer(S, sp, g.R.paid)[h] || 0) * v[id.sp1] : 0)) / W;
    const read = (i) => (z) => (g.m.rec[z] ? g.m.rec[z][i] : 0), left = (f) => mean((D) => f(D.kind === 'RCF' && k === 'uptier' && stub ? stub.id : v[D.id] != null ? D.id : stub?.id));
    const I = { val: mean((D) => seat(D, (z) => v[z] ?? 0)) + extra, stress: mean((D) => seat(D, read(0))) + extra, mkt: mean((D) => seat(D, read(1))) + extra }, O = { val: left((z) => v[z] ?? 0), stress: left(read(0)), mkt: left(read(1)) }, Q = { val: mean((D) => m0.val[D.id]), stress: mean((D) => rec(m0, 0, D.id)), mkt: mean((D) => rec(m0, 1, D.id)) };
    const share = Math.max(...T.map((c) => (c.w[h] || 0) / Math.max(c.tot, 1e-9))), pivotal = share > .3, ref = pivotal ? .25 * O.val + .75 * Q.val : .55 * O.val + .45 * Q.val, base = Math.max(.15, Q.val);
    let lean, why, note = '';
    if (!asked) { const x = (O.val - Q.val) / base; lean = clamp(Math.tanh(6 * x) - .15 - t.lit * .2, -1, .2); why = `Not invited. Paper worth ${cents(Q.val)} becomes ${cents(O.val)}${t.lit > .5 ? ', and this holder keeps litigators on retainer' : ''}.`; }
    else {
      const econ = Math.tanh(6 * (I.val - ref) / base); let adj = 0; const say = (x, s) => { adj += x; if (Math.abs(x) > Math.abs(note.x || 0)) note = { x, s }; };
      if (k === 'uptier' && !open) { say(t.aggr * .22, t.aggr > .5 ? 'Has done this before.' : ''); say(-(t.coop - .5) * .3, t.coop > .5 ? 'Uneasy about what is being done to the others.' : 'Untroubled by the fate of the others.'); if (!prime) say(-.12, 'Resents the third row, but it has a view.'); }
      const cut = k === 'uptier' ? 1 - (prime ? sp.roll : sp.late) : k === 'exchange' ? 1 - sp.ratio : 0; if (cut > 0) say(-cut * t.par * .7, 'Marks to par and dislikes the haircut.');
      if (sp.pik && ['clo', 'insurer', 'mutual'].includes(t.fk)) say(-.14, 'Cannot pay its own investors in kind.');
      if (k === 'ae') { say(t.fk === 'clo' ? .12 : t.fk === 'bankdesk' ? -.12 : t.fk === 'distressed' ? -.1 : .04, { clo: 'An extension keeps the loan at par in the test.', bankdesk: 'Wanted its money back, not a longer friendship.', distressed: 'Was hoping for the maturity to be missed.' }[t.fk] || 'Content to be paid more for longer.'); say((t.coop - .5) * .2, 'Likes a deal offered to everyone.'); }
      if (k === 'd4e') say({ clo: -.5, insurer: -.4, bankdesk: -.5, mutual: -.12, distressed: .22, raider: .3 }[t.fk] ?? -.05, ['clo', 'insurer', 'bankdesk'].includes(t.fk) ? 'Is not permitted to own much equity and would not know where to put it.' : t.fk === 'distressed' ? 'Bought the paper for the stock.' : 'Can hold the equity, without enthusiasm.');
      if (sp.deathtrap) say(.08, 'The early date concentrates the mind.');
      if (boss === 'P' || sp.by === 'P') say(t.rel * .22, t.rel > 0 ? 'Has done well with you before.' : 'Remembers the last time.');
      if (h === 'ST') say(-.04, 'Scattered, slow, and mostly inclined to do what the form suggests.');
      lean = clamp(econ + adj, -1, 1); why = `Offered ${cents(I.val)} of value for paper worth ${cents(Q.val)}; left behind, ${cents(O.val)}. ${note.s || ''}`.trim();
    }
    let p = asked ? clamp(logit(4.6 * lean), .02, .97) : 0; const bound = split && cp.has(h) && asked;
    if (bound) { p = clamp(((I.val - Q.val) / base - .06) * (1 - t.coop) * 1.6, 0, .22); lean = Math.min(lean, -.6); why = `Bound by the cooperation agreement. ${p > .05 ? 'The offer is good enough to have been read twice.' : 'Has said no and shown the others the letter.'}`; }
    if (h === 'ST') p = asked ? .94 * logit(4 * lean + .5) : 0; // for scattered holders this is a turnout, not a probability
    if (sys.has(h) && boss !== 'P') { p = .5; why = `Your paper. In: ${cents(I.val)}. Out: ${cents(O.val)}. If nothing happens: ${cents(Q.val)}.`; }
    if (h === sp.by && h !== co.id) { p = 1; lean = 1; }
    if (aff) { p = 0; lean = 0; why = 'An affiliate of the company. The document disregards its vote.'; }
    for (const c of T) { const f = sum(all[h].filter((x) => x.c === c), (x) => x.w); if (f > 0) rows.push({ cls: c.id, clsName: c.name, clsInl: c.inl, eid: h, name: nameOf(S, h), fk: t.fk, face: f, pct: aff ? 0 : f / c.tot, role: aff ? 'affiliate' : !asked ? 'outsider' : prime ? (lead.has(h) ? 'lead' : 'invited') : 'late', lean, p, vote: !asked || aff ? 'none' : lean > .12 ? 'yes' : lean < -.12 ? 'no' : 'undecided', bound, in: I, out: O, sq: Q, why, line: quote(S, h, asked ? (lean > 0 ? 'in' : 'out') : 'sue') }); }
  }
  const classes = T.map((c) => { const r = rows.filter((x) => x.cls === c.id), need = sp.min ?? c.docs.thr; return { id: c.id, name: c.name, inl: c.inl, face: c.face, need, thr: c.docs.thr, have: sum(r, (x) => x.pct * x.p), max: sum(r, (x) => (x.role === 'outsider' ? 0 : x.pct)), odds: c.tot > 0 ? passOdds(r, need) : 1 }; });
  for (const c of classes) c.pass = c.have > c.need;
  const worst = [...classes].sort(by((c) => c.have - c.need))[0] || { need: 0, have: 0 };
  return { need: worst.need, have: worst.have, odds: classes.reduce((a, c) => a * c.odds, 1), classes, table: rows.sort((a, b) => b.pct - a.pct) };
}
// The controller's own paper cannot vote, but it may take the offer everyone else gets, or a seat it gave itself.
const insider = (sp, k) => (sp.kind !== 'uptier' || sp.outs === 'ratable' || sp.lead.includes(k) ? 1 : 0);
// If the banker chose the guest list and it looks thin, the banker adds a chair, up to three times.
function convene(S, d, m0) {
  let v = canvass(S, d, m0); if (!d.auto || d.sp.outs === 'ratable') return v;
  for (let i = 0; i < 3 && v.odds < .7; i++) {
    const lead = d.sp.lead, add = v.table.filter((r) => r.eid !== 'ST' && r.role !== 'affiliate' && !lead.includes(r.eid)).sort(by((r) => r.pct * (r.bound ? .2 : 1), -1))[0]; if (!add) break;
    d.sp.lead = [...lead, add.eid]; const w = canvass(S, d, m0); if (w.odds > v.odds) v = w; else { d.sp.lead = lead; break; }
  }
  return v;
}
const quote = (S, h, k) => { const l = LINES[h]?.[k]; return l?.length ? l[hash(h + k + (S.day >> 5)) % l.length] : null; };
function passOdds(rows, need) { // exact distribution of the signed share, on a half-point grid
  const n = 200; let a = new Array(n + 1).fill(0); a[0] = 1; let sure = 0;
  for (const r of rows) {
    if (r.eid === 'ST' || r.p >= 1) { sure += r.pct * r.p; continue; } if (r.p <= 0) continue;
    const w = r.pct * n, b = new Array(n + 1).fill(0), lo = Math.floor(w), f = w - lo;
    for (let i = 0; i <= n; i++) if (a[i]) { b[i] += a[i] * (1 - r.p); b[Math.min(n, i + lo)] += a[i] * r.p * (1 - f); b[Math.min(n, i + lo + 1)] += a[i] * r.p * f; } a = b;
  }
  let o = 0; for (let i = 0; i <= n; i++) if (i / n + sure > need) o += a[i]; return clamp(o, 0, 1);
}
function bystanders(S, d, m0) { // basket deals need no vote. They still have an audience.
  const { sp, co } = d, rows = []; if (sp.kind === 'buyback') return { need: 0, have: 0, odds: 1, classes: [], table: [] };
  const g = trial(S, co, sp, [], 0, {}), v = g.m.val[g.R.ids.nt] ?? 0, own = Object.keys(sp.commit).length && sum(Object.values(sp.commit)) >= sp.newMoney * .999;
  for (const c of classesOf(S, co)) if (!c.silo && c.face > 0) for (const h in c.w) {
    const x = c.w[h], f = (m, r) => sum(c.ds, (D) => (c.wd[D.id][h] || 0) * (r == null ? m.val[D.id] : m.rec[D.id]?.[r] ?? 0)) / x, Q = { val: f(m0), stress: f(m0, 0), mkt: f(m0, 1) }, O = { val: f(g.m), stress: f(g.m, 0), mkt: f(g.m, 1) }, t = traits(S, h), lends = sp.lead.includes(h);
    rows.push({ cls: c.id, clsName: c.name, clsInl: c.inl, eid: h, name: nameOf(S, h), fk: t.fk, face: x, pct: x / c.tot, role: lends ? 'lead' : 'outsider', lean: clamp(Math.tanh(6 * (O.val - Q.val) / Math.max(.15, Q.val)) + (lends ? .6 : 0), -1, 1), p: 0, vote: 'none', bound: false, in: O, out: O, sq: Q, why: lends ? 'Is writing the cheque, and has made its peace with the effect on the old paper.' : `Not asked: the baskets already said yes. Old paper goes from ${cents(Q.val)} to ${cents(O.val)}, or ${cents(Q.stress)} to ${cents(O.stress)} in a bad year.`, line: lends ? quote(S, h, 'in') : quote(S, h, 'sue') });
  }
  return { need: 0, have: 0, odds: own ? .99 : clamp(logit(22 * (v / sp.oid - 1) + .6), .02, .98), classes: [], table: rows.sort((a, b) => b.pct - a.pct), worth: v };
}
export function voteTable(S, spec) {
  const d = design(S, spec || {}); if (d.bad.length || d.blocks.length) return { ok: false, msg: [...d.bad, ...d.blocks][0], need: 0, have: 0, odds: 0, classes: [], table: [] };
  const v = convene(S, d, statusQuo(S, d.co).m); return { ok: true, msg: '', ...v };
}

// ---------- preview ----------
const NOPE = (d, extra = {}) => ({ ok: false, status: 'barred', kind: d.sp.kind, co: d.co?.id || null, spec: d.sp, blocks: [...d.bad, ...d.blocks], reasons: d.reasons, msg: [...d.bad, ...d.blocks][0] || 'Not possible.', capacity: isFinite(d.capacity) ? Math.max(0, d.capacity) : 0, votes: { need: 0, have: 0, odds: 0, classes: [], table: [] }, litigation: { merit: 0, claims: [], exposure: 0, plaintiffs: [] }, before: null, after: null, evs: null, proceeds: null, valueTransfer: [], warnings: [], ...extra });
export function previewLmt(S, spec) {
  const d = design(S, spec || {}), { sp, co, targets: T } = d; if (!co || d.bad.length) return NOPE(d);
  const act = lmtActive(S, co.id); if (act && act.id !== spec.lmt) d.blocks.push(`${co.name} is already soliciting lenders for something else.`);
  if (d.blocks.length) { const q = statusQuo(S, co); return NOPE(d, { before: summary(q.W, q.co, q.m), evs: EVX.map((x) => q.m.EV * x) }); }
  return weigh(S, d);
}
function weigh(S, d) { // everything about a feasible design: votes, before and after, who pays, who sues
  const { sp, co, targets: T } = d, q = statusQuo(S, co), v = convene(S, d, q.m), part = {}, late = {}, warnings = [];
  for (const r of v.table) if (VOTES[sp.kind]) { if (r.role === 'late') late[r.eid] = r.eid === 'ST' ? r.p : r.lean > -.05 ? 1 : 0; else if (r.role === 'affiliate') part[r.eid] = insider(sp, r.eid); else if (r.role === 'lead' && sp.kind === 'uptier' && sp.outs !== 'ratable') part[r.eid] = 1; else if (r.role !== 'outsider') part[r.eid] = r.eid === 'ST' ? r.p : r.p >= .5 ? 1 : 0; }
  const a = trial(S, co, sp, T, 0, part, late), lit = lawsuit(S, d, q.m, a.m), old = new Set(co.debt), R = a.R, ids = R.ids;
  const vt = transfer(S, co, q, a, sp, part, late); lit.exposure = vt.lost; lit.plaintiffs = vt.angry;
  const maxed = v.classes.find((c) => c.max <= c.need); if (maxed) d.blocks.push(`Even if everyone invited signs, that is ${pct(maxed.max, 0)} of the ${maxed.inl}, and it takes ${sp.min ? 'at least' : 'more than'} ${pct(maxed.need, 0)}.`);
  if (a.co.cash < 0) d.blocks.push(`The company cannot pay the fees: it would end ${money(-a.co.cash)} overdrawn.`);
  if (MONEY[sp.kind] && v.worth != null && v.worth < sp.oid * .9) d.blocks.push(`New money priced at ${cents(sp.oid)} would be worth ${cents(v.worth)}. No one will fund that.`);
  const D1 = a.m;
  if (D1.D > q.m.D * 1.001) warnings.push(`Total claims rise by ${money(D1.D - q.m.D)}. The runway is longer; so is the queue.`);
  if (D1.imm > .15) warnings.push('Even after closing, the next year is not paid for. This buys time measured in months.');
  if (sp.kind === 'uptier') { const s = a.co.debt.map((i) => a.W.debts[i]).filter((D) => D.rank === RANK.L1 && D.mat < a.m.next?.d + 1 && D.docs.stripped)[0]; if (s) warnings.push(`The stub (${money(s.face)}) keeps its old maturity of ${fmtDate(S, s.mat)}, ahead of everyone who jumped it.`); if (v.table.some((r) => r.bound)) warnings.push('A cooperation agreement binds some of the lenders you need. Offer the whole group a seat, or expect the letter back.'); const l2 = classesOf(S, co).find((c) => c.rank === RANK.L2); if (l2) warnings.push(`The ${l2.inl} is also pushed back, without being consulted. The intercreditor agreement usually caps how far.`); }
  if (lit.merit >= .3) warnings.push(`Litigation is likely and winnable: plaintiffs' odds are about ${pct(lit.merit, 0)}.`);
  if (sp.kind === 'd4e' && R.eqPct > .5) warnings.push('More than half the equity changes hands. Section 382 will ration the tax losses.');
  if (sp.kind === 'ae' && a.m.next && a.m.next.yrs < 1 && a.m.next.face > a.co.cash) warnings.push(`Lenders who do not extend are still owed ${money(a.m.next.face)} on ${fmtDate(S, a.m.next.d)}.`);
  if (R.prorated < .999) warnings.push(`Lien capacity limits acceptance to ${pct(R.prorated, 0)} of what is tendered.`);
  if (a.co.nol < co.nol - 1) warnings.push(`Tax attributes shrink by ${money(co.nol - a.co.nol)} of net operating losses.`);
  if (co.deal) warnings.push('There is a takeover pending. The bidder has read the capital structure and may want to again.');
  const status = d.blocks.length ? 'barred' : lit.merit >= .3 ? 'contested' : 'open', votes = v, boss = root(S, co.id);
  const out = { ok: !d.blocks.length, status, kind: sp.kind, co: co.id, spec: sp, blocks: d.blocks, reasons: d.reasons, capacity: isFinite(d.capacity) ? d.capacity : q.m.EV, votes, litigation: lit,
    before: summary(q.W, q.co, q.m), after: summary(a.W, a.co, a.m, old), evs: EVX.map((x) => q.m.EV * x), valueTransfer: vt.rows, warnings, moved: R.moved, eqPct: R.eqPct || 0,
    proceeds: { gross: R.raised, oid: R.raised * (1 - (sp.oid ?? 1)), backstop: R.backstop || 0, consent: R.fees || 0, advisers: R.adv || 0, spent: R.spent || 0, net: a.co.cash - co.cash }, exchanged: R.rolled, forgiven: R.rolled && sp.kind !== 'buyback' ? R.rolled - sum([ids.sp2, ids.sp3, sp.kind === 'uptier' ? null : ids.nt].filter(Boolean), (i) => a.W.debts[i].face) : R.rolled * (1 - (sp.px ?? 1)) };
  out.score = score(S, co, out); out.board = boss === 'P' ? null : { accept: out.ok && out.score > .1 && co.h > .035, why: co.h <= .035 ? 'The company is not aware of having a problem.' : out.score > .1 ? 'The board can see what it buys.' : 'The board does not see what it buys.' };
  out.msg = out.ok ? `${LMT_KINDS[sp.kind]}: ${votes.need ? `needs ${pct(votes.need, 0)}, expects ${pct(votes.have, 0)}` : 'no vote required'}. ${status === 'contested' ? 'Contested.' : 'Permitted.'}` : d.blocks[0];
  return out;
}
function transfer(S, co, q, a, sp, part, late) { // before and after, by holder, in dollars: at the market's odds and in a bad year
  const hv = (x, f) => { const o = {}; for (const D of debtsOf(x.W, x.co)) for (const k in D.holders) o[k] = (o[k] || 0) + D.holders[k] * f(x.m, D.id); return o; }, val = (m, i) => m.val[i], bad = (m, i) => m.rec[i][0];
  const R = a.R, b = hv(q, val), f = hv(a, val), bs = hv(q, bad), fs = hv(a, bad), G = {}, by1 = [], fell = [], fair = sp.kind === 'ae' || sp.kind === 'd4e' || sp.outs === 'ratable', add = (k, x) => { f[k] = (f[k] || 0) + x; fs[k] = (fs[k] || 0) + x; };
  for (const k in R.paid) add(k, -R.paid[k] * sp.oid); for (const k in R.got) add(k, R.got[k]);
  const T = classesOf(S, co).filter((c) => (sp.target || []).includes(c.id)), inT = new Set(T.flatMap((c) => c.ds.flatMap((D) => Object.keys(c.wd[D.id])))), held = (k) => sum(T, (c) => sum(c.ds, (D) => (D.kind === 'RCF' ? 0 : D.holders[k] || 0)));
  if (R.eqVal) { const w = Object.keys(part).filter((k) => part[k] > 0), t = sum(w, (k) => held(k) * part[k]); for (const k of w) if (t > 0) add(k, R.eqVal * held(k) * part[k] / t); }
  const seat = R.ids.sp2 ? sp.roll * a.m.val[R.ids.sp2] : 0, stub = (k) => sum(T, (c) => sum(c.ds, (D) => (D.kind === 'RCF' ? 0 : (D.holders[k] || 0) * (a.m.val[D.id] ?? 0))));
  for (const k of new Set([...Object.keys(b), ...Object.keys(f)])) {
    const g = part[k] >= .5 || (sp.kind === 'buyback' && R.got[k]) ? 'part' : late[k] ? 'late' : R.paid[k] ? 'money' : inT.has(k) && VOTES[sp.kind] ? 'out' : 'other', x = G[g] ||= { key: g, who: { part: 'Participating holders', late: 'Late joiners', money: 'New-money lenders', out: 'Holders left outside', other: 'Other creditors' }[g], before: 0, after: 0, stressBefore: 0, stressAfter: 0, names: [] };
    x.before += b[k] || 0; x.after += f[k] || 0; x.stressBefore += bs[k] || 0; x.stressAfter += fs[k] || 0; x.names.push(nameOf(S, k));
    // damages: what the paper lost at market, or most of what it lost in a bad year, or half the distance to the seat it was not offered
    const h = held(k), loss = g === 'part' || g === 'money' ? 0 : Math.max((b[k] || 0) - (f[k] || 0), .6 * ((bs[k] || 0) - (fs[k] || 0)), seat && g === 'out' ? .5 * (h * seat - stub(k)) : 0, 0);
    if (loss > .01) (g === 'out' && fair ? fell : by1).push({ eid: k, loss });
  }
  const rowsV = Object.values(G); rowsV.push({ key: 'equity', who: 'Existing shareholders', before: q.m.eq, after: a.m.eq * (1 - (R.eqPct || 0)), stressBefore: q.m.wf[0].eq, stressAfter: a.m.wf[0].eq * (1 - (R.eqPct || 0)), names: [] });
  if (R.adv) rowsV.push({ key: 'advisers', who: 'Advisers', before: 0, after: R.adv, stressBefore: 0, stressAfter: R.adv, names: [] });
  for (const x of rowsV) { x.d = x.after - x.before; x.ds = x.stressAfter - x.stressBefore; }
  return { rows: rowsV, lost: sum(by1, (x) => x.loss), angry: by1.filter((x) => S.ents[x.eid]?.kind === 'credit').sort(by((x) => x.loss, -1)).map((x) => ({ eid: x.eid, name: nameOf(S, x.eid), loss: x.loss })), hurt: Object.fromEntries(by1.map((x) => [x.eid, x.loss])), fell: Object.fromEntries(fell.map((x) => [x.eid, x.loss])) };
}
// What a board sees: time and cash gained, debt shed, less dilution, enemies and the chance of failure.
function score(S, co, p) {
  const b = p.before, a = p.after; if (!a) return 0; const n = needs(S, co), cashy = n.gap > 0 ? clamp((a.liquidity - b.liquidity) / n.gap, -.5, 1) * .45 : clamp((a.liquidity - b.liquidity) / Math.max(1, b.debt * .15), 0, 1) * .12;
  const far = (m) => (m ? 1 - Math.exp(-m.yrs / 1.1) : 1), run = (far(a.nextMaturity) - far(b.nextMaturity)) * .5;
  const taste = p.kind === 'uptier' && p.spec.outs === 'ratable' ? -.17 : p.kind === 'ae' ? .06 : MONEY[p.kind] ? (boldness(S, co) - .75) * .45 : 0; // some boards enjoy this; most have to be talked into it
  const E = Math.max(estEbitda(co), b.debt * .04, 1e-6), x = p.proceeds, dear = clamp((a.interest - b.interest) / E, -.2, 1.5) * .8 + (x.oid + x.backstop + x.consent) / Math.max(1, b.debt) * 2; // boards do read the price
  return ((b.imminent - a.imminent) * 1.3 + (b.h - a.h) / Math.max(b.h, .05) * .5 + (b.debt - a.debt) / Math.max(1, b.debt) * .35 + cashy + run + taste - dear - p.litigation.merit * .25 - p.eqPct * .55) * (.35 + .65 * p.votes.odds);
}
function boldness(S, co) { const r = S.ents[root(S, co.id)]; return clamp((r?.kind === 'raider' ? r.ruth : co.tag === 'lbo' || r?.id === 'SPN' ? .85 : .35) + (co.ceo.trait === 'gambler' ? .2 : 0), 0, 1); }

// ---------- running a solicitation ----------
export const lmtActive = (S, coId) => S.lmts.find((l) => l.co === coId && l.stage === 'soliciting') || null;
const findL = (S, id) => S.lmts.find((l) => l.id === id) || null;
const today = (S) => Math.max(1, S.day); // a signature on day zero still counts
const note = (S, L, t) => { L.log.push({ d: S.day, t }); if (L.log.length > 40) L.log.shift(); };
function face(S, L, t = L.tbl) { // the fund whose name goes in the paper: whoever leads, else the largest holder in favour
  const own = mine(S), c = L.by !== L.co ? L.by : L.spec.lead.find((k) => !own.has(k)); if (c) return c;
  return Object.keys(t).filter((k) => S.ents[k]?.kind === 'credit' && (L.signed[k] || t[k].lean > 0)).sort(by((k) => t[k].pct, -1))[0] || L.spec.lead[0] || L.co;
}
const who = (S, L) => nameOf(S, L.front || face(S, L));
const imp = (S, co, hot = 0) => clamp((totalDebt(S, co) > 3000 ? 2 : totalDebt(S, co) > 600 ? 1 : 0) + hot, 0, 3);

export function launchLmt(S, spec) {
  const p = previewLmt(S, spec); if (!p.ok) return { ok: false, msg: p.msg, preview: p };
  return start(S, p);
}
function start(S, p) {
  const sp = p.spec, co = S.cos[sp.co], days = VOTES[sp.kind] ? sp.days : Math.min(10, sp.days);
  const L = { id: uid(S, 'L'), co: co.id, kind: sp.kind, spec: sp, by: sp.by, d0: S.day, exp: S.day + days, stage: 'soliciting', done: false, signed: {}, refused: {}, tbl: {}, need: p.votes.need, have: p.votes.have, odds: p.votes.odds, merit: p.litigation.merit, claims: p.litigation.claims, ids: [], early: sp.deathtrap ? S.day + Math.round(days * .6) : null, rival: null, suit: null, lit: null, out: {}, log: [] };
  S.lmts.push(L); remember(L, p.votes); L.front = face(S, L);
  if (sp.kind === 'buyback') { finish(S, L, {}, {}); return { ok: true, id: L.id, lmt: L, msg: `${co.name} bought back ${money(L.result.rolled)} of debt at ${cents(sp.px)}.` }; }
  note(S, L, `${LMT_KINDS[sp.kind]} launched${sp.newMoney ? ` with ${money(sp.newMoney)} of new money` : ''}. Expires ${fmtDate(S, L.exp)}.`);
  if (L.by !== 'P' && root(S, co.id) !== 'P' && (imp(S, co) || holdsAny(S, co)) && chance(S, .6)) news(S, 'lmt_rumor', { co: co.name, who: who(S, L), amt: money(totalDebt(S, co)) }, { cos: [co.id], imp: imp(S, co) });
  invite(S, L, p);
  return { ok: true, id: L.id, lmt: L, msg: VOTES[sp.kind] ? `${LMT_KINDS[sp.kind]} launched at ${co.name}. ${pct(p.votes.need, 0)} is needed, ${pct(p.votes.have, 0)} is expected, and signatures are due by ${fmtDate(S, L.exp)}.` : `${LMT_KINDS[sp.kind]} mandated at ${co.name}. No vote is needed. Lenders are expected to fund by ${fmtDate(S, L.exp)}.` };
}
function remember(L, v) { L.tbl = {}; for (const r of v.table) L.tbl[r.eid] = { p: sig(r.p, 4), lean: sig(r.lean, 3), role: r.role, bound: r.bound, pct: sig(r.pct, 4) }; L.odds = v.odds; L.need = v.need; }
const holdsAny = (S, co) => { const m = mine(S); return debtsOf(S, co).some((D) => Object.keys(D.holders).some((k) => m.has(k))); };

function invite(S, L, p) { // letters to the player for paper held personally or through a company
  const co = S.cos[L.co]; if (root(S, co.id) === 'P' || L.by === 'P') return; const m = mine(S), sp = L.spec;
  for (const k of m) {
    const r = p.votes.table.filter((x) => x.eid === k); if (!r.length) continue; const f = sum(r, (x) => x.face), a = r[0], as = k === 'P' ? {} : { as: k }, hold = k === 'P' ? 'You hold' : `${nameOf(S, k)} holds`, terms = `In: ${cents(a.in.val)} of value per dollar, by our arithmetic. Out: ${cents(a.out.val)}. If nothing happens: ${cents(a.sq.val)}.`;
    if (a.role === 'outsider') {
      if (a.sq.val - a.out.val < .01 && a.sq.stress - a.out.stress < .03) continue; // nothing that would survive a rounding
      const primed = p.after.rows.find((x) => x.id === debtsOf(S, co).find((D) => D.holders[k])?.id);
      inbox(S, { from: 'Counsel', kind: 'lmt_notice', cos: [co.id], subj: `${co.name}: you are not in the room`, body: `${hold} ${money(f)} of the ${a.clsInl}. ${who(S, L)} is arranging ${sp.kind === 'uptier' ? 'an uptier exchange' : `a ${LMT_KINDS[sp.kind].toLowerCase()}`} and nobody has called you. Paper worth ${cents(a.sq.val)} would become ${cents(a.out.val)}, or ${cents(a.sq.stress)} would become ${cents(a.out.stress)} in a bad year${primed?.stripped ? ', without its covenants' : ''}. The plaintiffs' odds, if it comes to that, are about ${pct(p.litigation.merit, 0)}.`, exp: L.exp, pause: true,
        acts: [...(VOTES[sp.kind] ? [{ label: 'Organise the lenders', act: { type: 'lmt.coop', co: co.id, cls: a.cls, ...as }, tone: 'good' }] : []), { label: VOTES[sp.kind] ? 'Ask for a seat' : 'Offer a quarter of the money', act: { type: 'lmt.join', lmt: L.id, amt: VOTES[sp.kind] ? 0 : sig(sp.newMoney * .25, 3), ...as } }] });
    } else {
      const ask = sp.newMoney ? sig(sp.newMoney * clamp(a.pct * 1.3, .05, .6), 3) : 0;
      inbox(S, { from: who(S, L), kind: 'lmt_invite', cos: [co.id], subj: `${co.name}: ${LMT_KINDS[sp.kind].toLowerCase()}`, body: `${hold} ${money(f)} of the ${a.clsInl}, ${pct(a.pct, 0)} of the class. ${sp.kind === 'uptier' && a.role === 'lead' ? `We would like you in the steering group: old loans roll at ${cents(sp.roll)} into second-out, ${money(sp.newMoney)} of new money goes in first-out at ${cents(sp.oid)}, and the backstop pays ${pct(sp.backstop)}.` : sp.kind === 'uptier' ? (a.role === 'late' ? `Holders outside the group may roll into third-out at ${cents(sp.late)}.` : `Every lender may roll at ${cents(sp.roll)} into second-out and fund a share of ${money(sp.newMoney)}. The steering group keeps the backstop fee.`) : sp.kind === 'ae' ? `We ask for ${sp.ext.toFixed(1)} more years, and offer ${pct(sp.fee)} up front and ${Math.round(sp.bump * 1e4)} basis points more.` : sp.kind === 'exchange' ? `New secured notes at ${cents(sp.ratio)} per dollar of old${sp.deathtrap ? ` until ${fmtDate(S, L.early)}, and ${cents(sp.late)} after that` : ''}.` : `Your class would take ${pct(sp.eqPct, 0)} of the equity for its paper.`} ${terms}`, exp: L.exp, def: { type: 'lmt.vote', lmt: L.id, yes: false, ...as }, pause: true,
        acts: [...(ask && a.role === 'lead' ? [{ label: `Join, with ${money(ask)} of new money`, act: { type: 'lmt.join', lmt: L.id, amt: ask, ...as }, tone: 'good' }] : []), { label: 'Sign', act: { type: 'lmt.vote', lmt: L.id, yes: true, ...as }, tone: 'good' }, { label: 'Decline', act: { type: 'lmt.vote', lmt: L.id, yes: false, ...as }, tone: 'bad' }] });
    }
  }
}
function tallyOf(S, L) { // signed share of each target class right now
  const co = S.cos[L.co], T = classesOf(S, co).filter((c) => L.spec.target.includes(c.id));
  const cl = T.map((c) => { const st = L.tbl.ST?.role === 'outsider' ? 0 : (L.tbl.ST?.p || 0) * clamp((S.day - L.d0) / Math.max(1, L.exp - L.d0), 0, 1), have = c.tot > 0 ? sum(Object.keys(c.w), (k) => c.w[k] * (k === 'ST' ? st : L.signed[k] ? 1 : 0)) / c.tot : 1; return { id: c.id, name: c.name, need: L.spec.min ?? c.docs.thr, have, max: have }; });
  return { T, cl, pass: cl.length === L.spec.target.length && cl.every((c) => c.have > c.need) };
}
function solicitDaily(S, L) {
  const co = S.cos[L.co]; if (!live(co)) return fail(S, L, 'The company has gone to court instead.', true);
  if (!VOTES[L.kind]) { if (S.day >= L.exp) { if (chance(S, L.odds)) return conclude(S, L); return fail(S, L, 'The book did not cover. Lenders liked the structure and not the borrower.'); } return; }
  const left = Math.max(1, L.exp - S.day), m = mine(S), asks = Object.keys(L.tbl).filter((k) => k !== 'ST' && ['lead', 'invited', 'late'].includes(L.tbl[k].role) && !L.signed[k] && !L.refused[k]);
  for (const k of asks) {
    const t = L.tbl[k]; if (m.has(k)) continue;
    // spreads each lender's overall odds across the window. A death trap crowds them into the days before the early date.
    const rush = L.early && S.day <= L.early, day = 1 - Math.pow(1 - Math.min(L.early && !rush ? t.p * .6 : t.p, .985), 1 / Math.max(3, (rush ? L.early : L.exp) - L.d0));
    if (chance(S, day)) { L.signed[k] = today(S); if (t.bound) defect(S, L, co, k); if (t.pct > .08) note(S, L, `${nameOf(S, k)} signed, with ${pct(t.pct, 0)} of the class.`); }
  }
  const t = tallyOf(S, L); L.have = Math.min(...t.cl.map((c) => c.have), 1);
  if (t.cl.length < L.spec.target.length) return fail(S, L, 'The debt it was about no longer exists.', true);
  if (S.day >= L.exp) return t.pass ? conclude(S, L) : fail(S, L, `Signatures reached ${pct(L.have)} against ${pct(L.need)} needed.`);
  if (L.kind === 'uptier' && t.pass && !asks.some((k) => !L.signed[k]) && S.day >= L.d0 + 5) return conclude(S, L); // everyone who matters has signed: do not wait for the others to find out
  if (L.kind === 'uptier' && !L.rival && left > 5 && S.day - L.d0 === 2) counter(S, L, co);
}
function refresh(S, L) { // the market moves, and minds with it
  const d = design(S, L.spec); if (d.bad.length || d.blocks.length || !d.co) return; const v = canvass(S, d, statusQuo(S, d.co).m), was = L.need; if (VOTES[L.kind]) { remember(L, v); if (L.rival) for (const k of L.rival.swing) if (L.tbl[k] && !L.signed[k]) L.tbl[k].p *= .7; } else L.odds = v.odds; if (!VOTES[L.kind]) L.need = was;
}
function conclude(S, L) {
  const part = {}, late = {}; for (const k in L.tbl) { const r = L.tbl[k].role, f = k === 'ST' ? L.tbl.ST.p : L.signed[k] ? 1 : 0; if (r === 'late') late[k] = f; else if (r === 'affiliate') part[k] = insider(L.spec, k); else if (r !== 'outsider') part[k] = f; }
  if (L.early) for (const k in part) if (k === 'ST') { late.ST = part.ST * .25 / Math.max(1e-6, 1 - part.ST * .75); part.ST *= .75; } else if (part[k] && L.signed[k] > L.early) { late[k] = 1; part[k] = 0; } // tendered after the early date: same paper, fewer cents
  const lead = L.spec.lead.filter((k) => L.kind !== 'uptier' || L.signed[k] || L.tbl[k]?.role === 'affiliate'); L.spec = { ...L.spec, lead: lead.length ? lead : L.spec.lead };
  const d = design(S, L.spec); if (d.bad.length || d.blocks.length) return fail(S, L, d.bad[0] || d.blocks[0], true);
  finish(S, L, part, late, d);
}
function finish(S, L, part, late, d = design(S, L.spec)) {
  const { sp, co, targets: T } = d, q = statusQuo(S, co), h0 = q.m.h, dis = !!co.dis;
  const x = trial(S, co, sp, T, 0, part, late); if (x.co.cash < -1e-6) return fail(S, L, 'The company could not pay the fees on closing day.', true);
  const vt = transfer(S, co, q, x, sp, part, late), R = closeDeal(S, co, sp, T, part, late);
  refreshLiquidity(S, co); const k = capital(S, co); co.v = k.V; co.ev = k.EV; co.h = hazard(S, k.V, k.D, k.vol, co.liq); repriceDebt(S, co, k); relieve(S, co);
  L.stage = 'closed'; L.done = true; L.d1 = S.day; L.front = face(S, L); L.ids = Object.values(R.ids).filter(Boolean); L.undo = R.undo || null; L.silo = R.silo; L.ratio = sp.roll ?? sp.ratio ?? 1;
  L.result = { raised: R.raised, rolled: R.rolled, fees: R.fees, advisers: R.adv || 0, moved: R.moved, eqPct: R.eqPct || 0, h0, h1: co.h, cured: dis && !co.dis, transfer: vt.rows.map(({ names, ...r }) => r) };
  L.out = vt.hurt; delete L.out.ST; L.lost = vt.lost;
  (co.lmt ||= []).push({ d: S.day, kind: L.kind, ids: L.ids, lmt: L.id }); if (co.lmt.length > 12) co.lmt.shift();
  co.coops = coopsOf(co).filter((p) => classesOf(S, co).some((c) => c.id === p.cls));
  for (const s in part) if (S.ents[s]?.kind === 'credit' && (sp.by === 'P' || root(S, co.id) === 'P') && part[s] > 0) S.ents[s].rel = clamp((S.ents[s].rel || 0) + .05, -1, 1);
  if (sp.by === 'P' || root(S, co.id) === 'P') for (const a of vt.angry) if (a.loss > .5) S.ents[a.eid].rel = clamp((S.ents[a.eid].rel || 0) - .15, -1, 1);
  if (['uptier', 'dropdown', 'doubledip', 'pariplus'].includes(L.kind)) co.sent -= .008; // customers and suppliers read the financial press too
  const F = sum(T, (c) => c.face), F0 = sum(T, (c) => termFace(q, c)), tok = { co: co.name, who: who(S, L), amt: money(MONEY[L.kind] && R.raised > 0 ? R.raised : F), pct: pct(clamp(R.rolled / Math.max(1e-9, F0), 0, 1), 0), ip: SILO[L.kind] ? siloName(co, sp) : '' };
  const key = { uptier: 'uptier', dropdown: 'dropdown', doubledip: 'doubledip', pariplus: 'pariplus', ae: 'ae_prorata', exchange: 'exchange_offer' }[L.kind], hot = holdsAny(S, co) || root(S, co.id) === 'P' ? 1 : 0;
  if (key) news(S, key, tok, { cos: [co.id], imp: imp(S, co, hot) });
  else if (L.kind === 'd4e') news(S, 'd4e', {}, { cos: [co.id], imp: imp(S, co, hot), hl: `${co.name} lenders become ${co.name} owners`, body: `Holders of ${money(R.rolled)} of debt took ${pct(R.eqPct, 0)} of the equity in its place. Existing shareholders kept the rest, and the annual meeting.` });
  else if (R.spent > 100 || hot) news(S, 'debt_buyback', {}, { cos: [co.id], imp: imp(S, co, hot), hl: `${co.name} buys its own debt at ${cents(sp.px)}`, body: `The company retired ${money(R.rolled)} of face for ${money(R.spent)}. It described the paper as undervalued, being the one party in a position to know.` });
  note(S, L, `Closed. ${R.raised ? `${money(R.raised)} raised. ` : ''}${R.rolled ? `${money(R.rolled)} of old paper dealt with. ` : ''}${vt.lost > .5 ? `Others are ${money(vt.lost)} worse off.` : ''}`.trim());
  report(S, L, co, vt);
}
const termFace = (q, c) => sum(c.ds, (D) => (D.kind === 'RCF' ? 0 : q.W.debts[D.id]?.face || 0));
function report(S, L, co, vt) { // tell the player only what concerns them
  if (L.kind === 'buyback') return; const issuer = root(S, co.id) === 'P';
  if (issuer || L.by === 'P') inbox(S, { from: 'Restructuring counsel', kind: 'lmt_closed', cos: [co.id], pause: false, subj: `${co.name}: the ${LMT_KINDS[L.kind].toLowerCase()} has closed`, body: `${L.log[L.log.length - 1].t} ${L.result.cured ? 'The company is out of default. ' : ''}${L.merit >= .12 && vt.angry.length ? `${list(vt.angry.slice(0, 3).map((a) => a.name))} lost the most and ${vt.angry.length > 1 ? 'have' : 'has'} counsel. We put the plaintiffs' odds at ${pct(L.merit, 0)}.` : 'We do not expect to hear from anyone.'}` });
  for (const k of issuer ? [] : [...mine(S)]) {
    const x = L.out[k] || 0, y = vt.fell[k] || 0, held = sum(debtsOf(S, co), (D) => D.holders[k] || 0), as = k === 'P' ? {} : { as: k }, whose = k === 'P' ? 'your position' : nameOf(S, k); if (Math.max(x, y) < Math.max(.25, held * .02)) continue;
    if (y > x) inbox(S, { from: 'Counsel', kind: 'lmt_closed', cos: [co.id], pause: false, subj: `${co.name}: it closed, as they said it would`, body: `The ${LMT_KINDS[L.kind].toLowerCase()} was offered to everyone and accepted by enough. What ${k === 'P' ? 'you' : whose} kept is worth about ${money(y)} less. Having been asked is a complete defence.` });
    else inbox(S, { from: 'Counsel', kind: 'lmt_closed', cos: [co.id], subj: `${co.name}: it closed without you`, body: `The ${LMT_KINDS[L.kind].toLowerCase()} took about ${money(x)} from ${whose}. ${L.claims[0] ? `The best claim is ${L.claims[0].claim.toLowerCase()}. ${L.claims[0].text} ` : ''}We would put the odds at ${pct(L.merit, 0)}${L.merit < .15 ? ', and our enthusiasm lower' : ''}.`, exp: S.day + 60, pause: true, acts: L.merit > .04 ? [{ label: 'Sue', act: { type: 'lmt.sue', lmt: L.id, ...as }, tone: 'bad' }] : [] });
  }
}
function fail(S, L, why, quiet = false) {
  L.stage = 'failed'; L.done = true; L.d1 = S.day; L.why = why; note(S, L, why); const co = S.cos[L.co]; if (!co) return;
  if (live(co)) { const f = Math.min(Math.max(0, co.cash - minCash(co) * .5), .1 + .001 * totalDebt(S, co)); if (f > 0) { cash(S, co.id, -f, 'fee'); co.qx.fee += f; } }
  const hot = root(S, co.id) === 'P' || L.by === 'P' || holdsAny(S, co);
  if (!quiet && (hot || totalDebt(S, co) > 1500)) news(S, 'lmt_fail', {}, { cos: [co.id], imp: imp(S, co, hot ? 1 : 0), tone: -1, hl: `${co.name} fails to close its ${LMT_KINDS[L.kind].toLowerCase()}`, body: `${why} The company said it was considering all alternatives, of which there are now fewer.` });
  if (root(S, co.id) === 'P' || L.by === 'P') inbox(S, { from: 'Restructuring counsel', kind: 'lmt_failed', cos: [co.id], subj: `${co.name}: no deal`, body: `${why} The offer has lapsed and the advisers have sent their invoices, which have not.` });
}

// ---------- rival groups ----------
// The excluded are not obliged to sit still. With enough of the invited to make a majority of their own
// they offer the company a cheaper uptier with the seating plan reversed. Without one, they (or a fund
// that owns none of the loans) offer the kind of deal that needs no votes, on the company's best asset.
function counter(S, L, co) {
  const d = design(S, L.spec); if (d.bad.length || d.blocks.length || L.spec.outs === 'ratable' || !chance(S, .45)) return;
  const T = d.targets, thr = Math.max(...T.map((c) => c.docs.thr)), me = mine(S), lead = new Set(L.spec.lead), fund = (k) => S.ents[k]?.kind === 'credit' && !me.has(k), share = (g) => Math.min(...T.map((c) => sum(g, (k) => c.w[k] || 0) / Math.max(c.tot, 1e-9)));
  const outs = Object.keys(L.tbl).filter((k) => fund(k) && ['outsider', 'late'].includes(L.tbl[k].role) && !L.signed[k]).sort(by((k) => S.ents[k].aggr, -1)), g = [...outs], swing = []; let sp = null;
  if (outs.length) for (const k of [...lead].filter((x) => fund(x) && !L.signed[x]).sort(by((x) => traits(S, x).coop - (L.tbl[x]?.lean || 0) * .5, -1))) { if (share(g) > thr + SPARE) break; g.push(k); swing.push(k); }
  if (swing.length && share(g) > thr) sp = { ...L.spec, by: outs[0], lead: g, commit: {}, cpn: Math.max(.03, L.spec.cpn - .0075), roll: Math.max(.5, L.spec.roll - .02), newMoney: sig(Math.min(L.spec.newMoney * 1.1, d.maxNew * .97), 3), days: 10 };
  else { // no majority to be had, so change the question
    const f = [...outs, ...moneyMen(S, co, classesOf(S, co), { commit: {}, newMoney: 999 }).filter((k) => !lead.has(k) && !outs.includes(k))].filter((k) => S.ents[k].aggr > .3).slice(0, 2); if (!f.length) return;
    swing.length = 0; for (const kind of ['dropdown', 'doubledip', 'pariplus']) { const x = design(S, { co: co.id, kind, by: f[0], lead: f }); if (!x.bad.length && !x.blocks.length && x.sp.newMoney > L.spec.newMoney * .6) { sp = x.sp; break; } }
  }
  if (!sp) return; const by1 = sp.by, p = weigh(S, design(S, sp)); if (!p.ok) return;
  L.rival = { by: by1, kind: sp.kind, swing, spec: sp, d: S.day }; for (const k of swing) if (L.tbl[k]) L.tbl[k].p *= .7;
  note(S, L, `${nameOf(S, by1)} has offered the company ${sp.kind === 'uptier' ? 'a cheaper version with a different guest list' : `a ${LMT_KINDS[sp.kind].toLowerCase()} instead`}.`);
  if (root(S, co.id) === 'P') inbox(S, { from: nameOf(S, by1), kind: 'lmt_rival', cos: [co.id], subj: `${co.name}: a better offer`, body: `We hear you are doing a deal without us. ${sp.kind === 'uptier' ? `We would rather you did it without them. ${money(sp.newMoney)} of new money, ${Math.round((L.spec.cpn - sp.cpn) * 1e4)} basis points cheaper, rolling at ${cents(sp.roll)}. ${list(swing.map((k) => nameOf(S, k)))} would come with us.` : `Consider a ${LMT_KINDS[sp.kind].toLowerCase()}: ${money(sp.newMoney)} of new money${SILO[sp.kind] ? ` against ${siloName(co, sp)}` : ''}, no votes, and nobody to thank.`} ${quote(S, by1, 'in') || ''}`.trim(), exp: L.exp - 1, acts: [{ label: sp.kind === 'uptier' ? 'Switch groups' : 'Take their deal', act: { type: 'lmt.launch', ...sp, replaces: L.id }, tone: 'good' }, { label: 'Sweeten the first deal', act: { type: 'lmt.sweeten', lmt: L.id, fee: .005 } }] });
  else if (L.by !== 'P' && p.score * rrange(S, .6, 1.4) > weigh(S, d).score) { L.stage = 'dropped'; L.done = true; L.d1 = S.day; note(S, L, 'The company changed partners.'); start(S, p); }
}

// ---------- cooperation agreements ----------
function formCoop(S, co, c, lead, d = S.day) {
  const p = { cls: c.id, lead, mem: [lead], d, exp: d + 130 + hash(co.id + d) % 65 }; (co.coops ||= []).push(p); return p; // six to nine months, after which everyone remembers their own fund documents
}
function canvassCoop(S, co, c, p, keen) { // each unbound fund decides whether there is safety in numbers
  const m = mine(S), n = []; for (const k in c.w) { if (k === 'ST' || p.mem.includes(k) || m.has(k) || S.ents[k]?.kind !== 'credit') continue; const t = traits(S, k), busy = lmtActive(S, co.id)?.signed[k]; if (!busy && chance(S, clamp(t.coop * (.35 + keen) - t.aggr * .15 + (t.rel || 0) * .1, .02, .95))) { p.mem.push(k); n.push(k); } } return n;
}
function coopNews(S, co, p) { const s = coopStatus(S, co.id).list.find((x) => x.cls === p.cls); if (s && s.pct >= .3) news(S, 'coop_signed', { co: co.name, who: nameOf(S, p.lead), amt: money(classesOf(S, co).find((c) => c.id === p.cls)?.face || 0), pct: pct(s.pct, 0) }, { cos: [co.id], imp: imp(S, co, holdsAny(S, co) ? 1 : 0) }); return s; }
function coopMonthly(S, co) {
  const all = classesOf(S, co); if (co.coops?.length) co.coops = co.coops.filter((p) => S.day < p.exp && all.some((c) => c.id === p.cls && p.mem.filter((k) => c.w[k] > 0).length > 1));
  if (co.h < .1) return; const cs = all.filter((c) => !c.silo && c.face > 0 && Object.keys(c.w).length > 2), hot = !!lmtActive(S, co.id);
  for (const p of coopsOf(co)) { const c = cs.find((x) => x.id === p.cls); if (c) canvassCoop(S, co, c, p, co.h * .5 + (hot ? .2 : 0)); }
  const c = cs.filter((x) => x.rank >= 20 && !coopsOf(co).some((p) => p.cls === x.id)).sort(by((x) => x.face, -1))[0]; if (!c || !chance(S, clamp((co.h - .08) * .7 + (hot ? .2 : 0), 0, .4))) return;
  const lead = Object.keys(c.w).filter((k) => S.ents[k]?.kind === 'credit').sort(by((k) => c.w[k] * (S.ents[k].coop + .2), -1))[0]; if (!lead || S.ents[lead].coop < .3) return;
  const p = formCoop(S, co, c, lead); canvassCoop(S, co, c, p, .1 + co.h * .6); if (sum(p.mem, (k) => c.w[k]) / c.tot < .25 || p.mem.length < 2) { co.coops.pop(); return; }
  const s = coopNews(S, co, p); if (root(S, co.id) !== 'P') for (const k of mine(S)) if (c.w[k] > 0) inbox(S, { from: nameOf(S, lead), kind: 'lmt_coop', cos: [co.id], subj: `${co.name}: cooperation agreement`, body: `Holders of ${pct(s?.pct || 0, 0)} of the ${c.inl} have agreed to negotiate only together until ${fmtDate(S, p.exp)}. ${k === 'P' ? 'You hold' : `${nameOf(S, k)} holds`} ${pct(c.w[k] / c.tot, 0)}. Sign, and no one does a deal to you. Also, you do not do one to them.`, exp: S.day + 15, acts: [{ label: 'Sign', act: { type: 'lmt.coop', co: co.id, cls: c.id, ...(k === 'P' ? {} : { as: k }) }, tone: 'good' }] });
}
function defect(S, L, co, k) { // breaking ranks is remembered
  for (const p of coopsOf(co)) if (p.mem.includes(k)) { p.mem = p.mem.filter((x) => x !== k); if (p.lead === k) p.lead = p.mem[0]; if (mine(S).has(k)) for (const o of p.mem) if (S.ents[o]?.kind === 'credit') S.ents[o].rel = clamp((S.ents[o].rel || 0) - .25, -1, 1); }
  co.coops = coopsOf(co).filter((p) => p.mem.length > 1); note(S, L, `${nameOf(S, k)} left the cooperation agreement.`);
}

// ---------- the courthouse ----------
function suitWeekly(S, L) { // the excluded decide whether the documents are worth a complaint
  const co = S.cos[L.co]; if (!live(co) || L.suit || !L.merit || L.merit < .03) return;
  const wk = 1 / 16; for (const k in L.out) { const e = S.ents[k]; if (e?.kind !== 'credit' || L.out[k] < .3) continue; if (chance(S, wk * e.lit * clamp((L.merit - .05) * 4, .02, 1.3) * clamp(L.out[k] / 4, .25, 1.2))) { sue(S, L, k); return; } }
}
function sue(S, L, plf) {
  const co = S.cos[L.co], x = Legal.fileSuit?.(S, { kind: 'lmt', plf, dft: co.id, co: co.id, amt: sig(Math.max(L.lost || 0, L.out[plf] || 0), 4), merit: L.merit, days: 180 + hash(L.id) % 160, ref: L.id, title: `${nameOf(S, plf)} et al. v. ${co.name}` });
  const id = x?.id ?? x?.suit?.id ?? (typeof x === 'string' ? x : null); if (!id) return null;
  L.suit = id; L.lit = 'pending'; L.plf = [plf]; note(S, L, `${nameOf(S, plf)} filed suit.`);
  news(S, 'lmt_suit', { co: co.name, who: who(S, L), amt: money(L.result.raised || L.result.rolled) }, { cos: [co.id], imp: imp(S, co, holdsAny(S, co) || root(S, co.id) === 'P' ? 1 : 0) });
  if (root(S, co.id) === 'P' && plf !== 'P') inbox(S, { from: nameOf(S, plf), kind: 'lmt_suit', cos: [co.id], subj: `Complaint: ${co.name}`, body: `${quote(S, plf, 'sue') || 'Please find attached.'} They want ${money(L.lost)} or the old capital structure back. Counsel gives them ${pct(L.merit, 0)}. If they win, everyone who moved to the front moves back.` });
  return id;
}
// Outcomes on the capital structure. 'win' is the plaintiffs': the tranches are re-ranked pari with the
// paper they jumped. The new money keeps its place in an uptier, because it was new and it was money.
export function resolveLmtSuit(S, suit, outcome) {
  const L = findL(S, suit?.ref); if (!L || L.stage !== 'closed' || !['pending', null].includes(L.lit)) return null;
  const co = S.cos[L.co], tr = L.ids.map((i) => S.debts[i]).filter((D) => D && D.co === L.co), hot = co && (holdsAny(S, co) || root(S, co.id) === 'P'), tok = { co: co?.name, who: who(S, L), amt: money(L.result.raised || L.result.rolled) };
  L.lit = outcome === 'win' ? 'unwound' : outcome === 'settle' ? 'settled' : 'upheld'; if (!live(co)) return L.lit; // a filing overtakes it: the look-back is the court's problem now
  if (outcome === 'win') {
    if (L.kind === 'uptier') {
      for (const D of tr) if (D.rank === RANK.SP2 || D.rank === RANK.SP3) { const r = D.rank === RANK.SP2 ? L.spec.roll : L.spec.late, add = D.face * (1 / r - 1); D.rank = RANK.L1; D.name = `Reinstated Term Loan due ${yr(S, D.mat)}`; regross(S, D, 1 / r); if (add > 0) co.qx.one -= add; }
      const R = S.debts[L.undo?.rcf]; if (R && R.co === co.id) { R.rank = RANK.L1; R.name = `Revolver due ${yr(S, R.mat)}`; }
    } else if (L.kind === 'exchange') for (const D of tr) { D.rank = RANK.UN; D.name = `Unsecured Exchange Notes due ${yr(S, D.mat)}`; }
    else for (const D of tr) { if (D.silo) unsilo(co, D.silo); Object.assign(D, { silo: null, guar: null, rank: RANK.L1, claimX: 1, name: `Reinstated Secured Term Loan due ${yr(S, D.mat)}` }); }
    for (const i in L.undo?.docs || {}) if (S.debts[i]?.co === co.id) S.debts[i].docs = L.undo.docs[i];
  } else if (outcome === 'settle') settleTerms(S, L, co, tr);
  else if (outcome !== 'lose') return null;
  const k = capital(S, co); repriceDebt(S, co, k); note(S, L, { unwound: 'The court unwound it.', settled: 'Settled.', upheld: 'The court upheld it.' }[L.lit]);
  news(S, 'lmt_' + L.lit, tok, { cos: [co.id], imp: imp(S, co, hot ? 1 : 0), tone: L.lit === 'unwound' ? -1 : L.lit === 'upheld' ? 1 : 0 });
  if (hot) inbox(S, { from: 'Counsel', kind: 'lmt_verdict', cos: [co.id], pause: true, subj: `${co.name}: ${{ unwound: 'the deal is undone', settled: 'the lenders have settled', upheld: 'the deal stands' }[L.lit]}`, body: { unwound: 'The court found that a right belonging to each lender had been amended away by some of them. The tranches rank equally again, and everyone is where they started, less costs.', settled: L.terms, upheld: 'The court read the document as written and declined to improve it. The ranking stands.' }[L.lit] }); return L.lit;
}
const unsilo = (co, z) => { for (const s of co.segs) if (s.silo === z) s.silo = null; delete co.silos[z]; };
function regross(S, D, f) { for (const k in D.holders) { D.holders[k] *= f; const p = ent(S, k)?.port.debt[D.id]; if (p) p.q = D.holders[k]; } D.face *= f; }
function settleTerms(S, L, co, tr) { // the true-up: a worse seat at the same table, or a cheque for the absence of one
  const spare = Math.max(0, co.cash - minCash(co)), stubs = debtsOf(S, co).filter((D) => D.docs.stripped && D.rank === RANK.L1 && !D.silo && D.kind !== 'RCF');
  if (L.kind === 'uptier' && stubs.length) {
    const ratio = Math.max(L.spec.late, .85), sp2 = tr.find((D) => D.rank === RANK.SP2), k = capital(S, co), a = swap(S, co, stubs.flatMap((D) => Object.keys(D.holders).map((h) => ({ D, eid: h, face: D.holders[h] * .7, ratio }))), { kind: 'TL', rank: RANK.SP3, fix: false, cpn: (sp2?.cpn ?? .05) + .0025, mat: (sp2?.mat ?? S.day + 1040) + 65, callDay: S.day, callPrem: .01, docs: { ...TIGHT }, name: `Third-Out Term Loan due ${yr(S, (sp2?.mat ?? S.day + 1040) + 65)}` });
    if (a.D) { L.ids.push(a.D.id); (co.lmt?.find((x) => x.lmt === L.id)?.ids || []).push(a.D.id); forgive(S, co, a.gone - a.D.face, Math.max(0, k.D - k.V)); } L.terms = `The excluded lenders may roll 70% of what they hold into third-out loans at ${cents(ratio)}. They keep the grievance on the rest.`; return;
  }
  for (const D of tr) if (D.claimX > 1) { D.claimX = 1.5; L.terms = 'The second dip has been cut to half a claim by agreement. Nobody can explain it to their investors, which is how one knows it was a compromise.'; }
  const olds = debtsOf(S, co).filter((D) => !L.ids.includes(D.id) && !D.silo && D.face > 0 && (L.kind === 'exchange' ? D.docs.stripped : D.rank < 40)), F = sum(olds, (D) => D.face), fee = Math.min(spare, F * clamp(L.merit * .05, .005, .025)), to = {};
  if (F > 0 && fee > 0) { for (const D of olds) for (const h in D.holders) to[h] = (to[h] || 0) + fee * D.holders[h] / F; fees(S, co, to, 0); }
  for (const D of olds) D.docs = tighter(L.undo?.docs?.[D.id] || D.docs);
  L.terms ||= `The company paid the old lenders ${money(fee)} and closed the gap in their documents. The horse is described as unavailable.`;
}
// legal.js may still be loading when an import cycle first evaluates this file, so try now and again on the first tick.
let hooked = false; const hook = () => { if (!hooked) try { Legal.onSuit('lmt', resolveLmtSuit); hooked = true; } catch { /* not ready yet */ } }; hook();

// ---------- covenant breaches ----------
// The unglamorous end of the business: a revolver trips its ratio and the lenders sell forgiveness.
function covenants(S) {
  for (const id of S.order) {
    const co = S.cos[id]; if (!live(co)) continue; const D = debtsOf(S, co).find((x) => x.kind === 'RCF' && x.docs.cov?.max); if (!D) continue;
    const c = D.docs.cov, lev = totalDebt(S, co) / Math.max(1e-6, estEbitda(co) * (1 + (D.docs.addb || 0))); if ((c.spring && D.face < .35 * D.commit) || lev <= c.max || S.day - (c.w ?? -999) < 200) continue;
    const fee = D.commit * .005; if (co.cash < fee + minCash(co) * .3 || !isFinite(lev)) continue; const w = votesOf(D), t = sum(Object.values(w)) || 1, pc = root(S, id) === 'P';
    fees(S, co, Object.fromEntries(Object.keys(w).map((k) => [k, fee * w[k] / t])), 0); D.cpn = Math.min(.075, D.cpn + .005); D.docs = { ...D.docs, unsub: D.docs.unsub * .7, rp: D.docs.rp * .6, cov: { ...c, max: sig(clamp(lev, 1, 40) * 1.2, 3), w: S.day } };
    // banks forgive a ratio, not a hole: if the business no longer covers its debt they shrink the line as they waive
    if (co.v < totalDebt(S, co) * 1.1) { D.commit = Math.max(D.face, D.commit * .6); if (totalDebt(S, co) > 150) news(S, 'covenant_breach', { co: co.name, val: `${lev.toFixed(1)}x`, amt: money(D.commit) }, { cos: [id], imp: 2 }); }
    if (pc || totalDebt(S, co) > 900) news(S, 'waiver', { co: co.name, amt: money(D.commit) }, { cos: [id], imp: pc ? 2 : 1 });
    if (pc) inbox(S, { from: 'The agent bank', kind: 'lmt_waiver', cos: [id], pause: false, subj: `${co.name}: covenant waived`, body: `Leverage of ${lev.toFixed(1)}x tripped a covenant of ${c.max.toFixed(1)}x. The banks have reset it at ${D.docs.cov.max.toFixed(1)}x for ${money(fee)}, fifty basis points, and smaller baskets. They were very understanding, at that price.` });
  }
}

// ---------- companies that are not the player ----------
export function bestLmt(S, coRef, n = 1) { // ranks every feasible deal for the issuer. Pure.
  const co = get(S, coRef); if (!live(co)) return []; const out = [];
  for (const kind of Object.keys(LMT_KINDS)) for (const v of kind === 'exchange' ? [{}, { deathtrap: true }, { rank: RANK.L1 }] : kind === 'uptier' ? [{}, { outs: 'tier' }] : [{}]) {
    const d = design(S, { co: co.id, kind, days: 12, ...v }); if (d.bad.length || d.blocks.length) continue; const p = weigh(S, d); if (p.ok) out.push(p);
  }
  return out.sort(by((p) => p.score, -1)).slice(0, n);
}
const TRY = .7; // boards that would rather file than negotiate: calibrated in docs/LMT_MODEL.md
export function aiLmt(S, coRef, { keen = TRY, fresh = 195 } = {}) { // true if a deal is (now) under way
  const co = get(S, coRef); if (!live(co) || root(S, co.id) === 'P') return false; if (lmtActive(S, co.id)) return true;
  if (S.day - (co.lmtTry ?? NEVER) < fresh) return false; co.lmtTry = S.day; if (!chance(S, keen)) return false;
  const ps = bestLmt(S, co, 9).filter((p) => p.score > .08 && p.votes.odds > .2 && p.after.imminent < Math.max(.3, p.before.imminent * .7)).map((p) => ({ p, s: p.score * rrange(S, .55, 1.45) })); if (!ps.length) return false; // advisers differ
  start(S, ps.sort(by((x) => x.s, -1))[0].p); return true;
}
function scan(S, co) { // boards that see the wall coming act before it arrives
  if (co.h < .07 || !co.debt.length) return; const pc = root(S, co.id) === 'P', n = needs(S, co), near = n.wall > co.cash * .8 || co.liq < 1.1; if (!near && co.h < .16) return;
  if (!pc) { if (chance(S, near ? .45 : .2)) aiLmt(S, co, { keen: .6 }); return; }
  if (lmtActive(S, co.id) || S.day - (co.lmtTry ?? NEVER) < 130 || !chance(S, .3)) return; co.lmtTry = S.day; const p = bestLmt(S, co, 1)[0]; if (!p || p.score < .08) return; // an unsolicited pitch
  const v = p.votes.table.filter((r) => S.ents[r.eid]?.kind === 'credit').sort(by((r) => r.lean, -1))[0], from = v ? v.eid : p.spec.lead[0]; inbox(S, { from: nameOf(S, from) || 'An adviser', kind: 'lmt_pitch', cos: [co.id], subj: `${co.name}: a constructive conversation`, body: `We have been reading your documents, and thought someone should. ${p.kind === 'ae' ? 'We suggest' : 'We could do'} ${/^[aeiou]/i.test(LMT_KINDS[p.kind]) ? 'an' : 'a'} ${LMT_KINDS[p.kind].toLowerCase()}${p.proceeds.gross ? ` with ${money(p.proceeds.gross)} of new money` : ''}. Liquidity goes from ${money(p.before.liquidity)} to ${money(p.after.liquidity)}, and the next maturity from ${p.before.nextMaturity ? fmtDate(S, p.before.nextMaturity.d) : 'nothing'} to ${p.after.nextMaturity ? fmtDate(S, p.after.nextMaturity.d) : 'nothing'}. ${p.votes.need ? `We count ${pct(p.votes.have, 0)} of the votes.` : 'No one needs to be asked.'}`, exp: S.day + 15, acts: [{ label: 'Launch it', act: { type: 'lmt.launch', ...p.spec }, tone: 'good' }] });
}

// ---------- the clock ----------
function daily(S) { hook(); for (const L of S.lmts) if (L.stage === 'soliciting') solicitDaily(S, L); }
function weekly(S) {
  const w = (S.day / 5) % 4;
  for (const L of S.lmts) { if (L.stage === 'soliciting' && S.day - L.d0 >= 5) refresh(S, L); if (L.stage === 'closed' && S.day - L.d1 < 130) suitWeekly(S, L); }
  for (const id of S.order) { const co = S.cos[id]; if (!live(co) || hash(id) % 4 !== w) continue; if (co.h > .06 || co.coops?.length) { coopMonthly(S, co); scan(S, co); } }
  if (S.lmts.length > 160) S.lmts = S.lmts.filter((L) => L.stage === 'soliciting' || L.lit === 'pending' || S.day - L.d1 < 780);
}

// ---------- decisions ----------
const no = (msg) => ({ ok: false, msg }), str = (x) => typeof x === 'string';
const seatOf = (S, a) => (a.as && a.as !== 'P' ? a.as : 'P');
const strayed = (S, a, co) => (!a.ai && root(S, co.id) !== root(S, seatOf(S, a)) ? no(`You do not control ${co.name}. You may propose a deal to it as a lender.`) : null);
function openDeal(S, a) { const L = str(a.lmt) ? findL(S, a.lmt) : null; return !L ? no('No such transaction.') : L.stage !== 'soliciting' ? no('That one is already over.') : L; }
// Terms arriving through an action: a player may pledge only money the player controls, and may not sign for others.
const clean = (S, a, by) => { const { type, ai, as, replaces, lmt, ...sp } = a; if (!ai && sp.commit && typeof sp.commit === 'object') sp.commit = Object.fromEntries(Object.entries(sp.commit).filter(([k]) => real(S, k) && root(S, k) === root(S, seatOf(S, a)))); return { ...sp, by }; };

const actions = {
  'lmt.launch': { run(S, a) {
    const co = get(S, str(a.co) ? a.co : isCo(S, a.as) ? a.as : null); if (!co) return no('No such company.'); const s = strayed(S, a, co); if (s) return s;
    const old = a.replaces ? lmtActive(S, co.id) : null, p = previewLmt(S, { ...clean(S, a, old?.rival && a.by === old.rival.by ? a.by : co.id), co: co.id, lmt: old?.id }); if (!p.ok) return { ok: false, msg: p.msg, preview: p };
    if (old) { old.stage = 'dropped'; old.done = true; old.d1 = S.day; note(S, old, 'The company changed partners.'); } return start(S, p);
  } },
  'lmt.sweeten': { run(S, a) {
    const L = openDeal(S, a); if (!L.id) return L; const co = S.cos[L.co], who1 = seatOf(S, a); if (!a.ai && root(S, co.id) !== root(S, who1) && L.by !== who1) return no('It is not your offer to sweeten.');
    const f = a.fee ?? 0; if (typeof f !== 'number' || !isFinite(f) || f < 0) return no('A sweetener has to be a positive number.'); const up = {}; if (f > 0) up.sweet = L.spec.sweet + f; for (const k of ['roll', 'ratio', 'late', 'oid', 'backstop', 'bump', 'eqPct', 'cpn', 'min', 'outs', 'lead']) if (a[k] != null && L.spec[k] !== undefined) up[k] = a[k];
    if (!Object.keys(up).length) return no('Nothing was sweetened.'); if (up.sweet > .05) return no('Consent fees stop at 5% of the class. Beyond that it is a repayment.');
    const p = previewLmt(S, { ...L.spec, ...up, lmt: L.id }); if (!p.ok) return no(p.msg); const was = L.odds; L.spec = p.spec; remember(L, p.votes); L.merit = p.litigation.merit; L.claims = p.litigation.claims; L.refused = {}; note(S, L, 'Terms improved.');
    return { ok: true, id: L.id, odds: L.odds, was, msg: `Terms improved at ${co.name}. The odds move from ${pct(was, 0)} to ${pct(L.odds, 0)}.` };
  } },
  'lmt.drop': { run(S, a) {
    const L = openDeal(S, a); if (!L.id) return L; const co = S.cos[L.co], me = seatOf(S, a); if (!a.ai && root(S, co.id) !== root(S, me) && L.by !== me) return no('It is not your offer to withdraw.');
    const f = Math.min(Math.max(0, co.cash), .1 + .001 * totalDebt(S, co)); cash(S, co.id, -f, 'fee'); co.qx.fee += f; L.stage = 'dropped'; L.done = true; L.d1 = S.day; note(S, L, 'Withdrawn.'); return { ok: true, id: L.id, msg: `The ${LMT_KINDS[L.kind].toLowerCase()} at ${co.name} is withdrawn. Advisers have billed ${money(f)} for the experience.` };
  } },
  'lmt.vote': { run(S, a) {
    const L = openDeal(S, a); if (!L.id) return L; const me = seatOf(S, a), r = L.tbl[me], co = S.cos[L.co]; if (typeof a.yes !== 'boolean') return no('A vote is yes or no.');
    if (!VOTES[L.kind]) return no('No vote is being taken. That is rather the point of it.'); if (!r) return no('You hold none of the paper being asked.'); if (r.role === 'outsider') return no('You were not invited to vote.'); if (r.role === 'affiliate') return no('As the company\'s controller your vote is disregarded.');
    if (!a.yes) { delete L.signed[me]; L.refused[me] = today(S); return { ok: true, id: L.id, msg: `Declined at ${co.name}. If it closes anyway, you stay where you are, which will be further back.` }; }
    delete L.refused[me]; L.signed[me] = today(S); if (r.bound) defect(S, L, co, me); return { ok: true, id: L.id, msg: `Signed. ${pct(r.pct, 0)} of the class at ${co.name} is now committed${r.bound ? ', and the cooperation group has been informed that it no longer includes you' : ''}.` };
  } },
  'lmt.join': { run(S, a) {
    const L = openDeal(S, a); if (!L.id) return L; const me = seatOf(S, a), co = S.cos[L.co], sp = L.spec, amt = a.amt ?? 0; if (typeof amt !== 'number' || !isFinite(amt) || amt < 0) return no('Commit a positive amount, or none.'); if (!MONEY[L.kind]) return no('There is no new money in this deal. Vote instead.');
    if (root(S, co.id) === root(S, me)) return no('The company cannot join its own lenders.');
    const pc = Object.fromEntries(Object.entries(L.tbl).map(([k, v]) => [k, v.pct])), share = L.kind === 'uptier' ? pc[me] || 0 : 0, take = Math.min(amt, sp.newMoney - sum(Object.keys(sp.commit).filter((k) => k !== me), (k) => sp.commit[k]));
    if (L.kind === 'uptier' && !share) return no('Only holders of the old loans can roll into the new ones. Buy some first.'); if (amt > 0 && take <= 1e-6) return no('The new money is fully spoken for.'); if (take * sp.oid > buyingPower(S, me, { rank: 10, co: co.id, px: sp.oid }) + 1e-6) return no(`You cannot fund ${money(take * sp.oid)}.`);
    const lead = sp.lead.includes(me); if (!lead && L.by !== 'P') { // the group will widen only for votes or money it needs
      const want = L.kind === 'uptier' ? L.odds < .85 || share >= .15 : true, brings = take >= sp.newMoney * .05; if (!(want && (brings || share >= .1)) && !(take >= sp.newMoney * .25)) return no(`${who(S, L)} thanks you for your interest. The group is full, unless you bring at least ${money(sp.newMoney * .25)} of new money.`); }
    const next = { ...sp, lead: lead ? sp.lead : [...sp.lead, me], commit: { ...sp.commit, ...(take > 0 ? { [me]: take } : {}) } }, p = previewLmt(S, { ...next, lmt: L.id }); if (!p.ok) return no(p.msg); L.spec = p.spec; remember(L, p.votes); if (VOTES[L.kind]) { L.signed[me] = today(S); delete L.refused[me]; if (L.tbl[me]?.bound) defect(S, L, co, me); } note(S, L, `${nameOf(S, me)} joined the group${take > 0 ? ` with ${money(take)} of new money` : ''}.`);
    return { ok: true, id: L.id, amt: take, msg: `You are in the steering group at ${co.name}${take > 0 ? `, committing ${money(take)} at ${cents(sp.oid)} with a ${pct(sp.backstop)} backstop fee` : ''}. The others have been told, warmly.` };
  } },
  'lmt.propose': { run(S, a) {
    const co = str(a.co) ? get(S, a.co) : null, me = seatOf(S, a); if (!co) return no('No such company.'); if (root(S, co.id) === root(S, me)) return no(`You control ${co.name}. Launch it from the other side of the table.`);
    const own = classesOf(S, co).some((c) => (c.w[me] || 0) > 0), commit = a.commit && typeof a.commit === 'object' ? a.commit : MONEY[a.kind] && a.newMoney > 0 ? { [me]: a.newMoney } : {}; if (!own && !MONEY[a.kind]) return no('Lenders propose to their borrowers. You are not one yet.');
    if (a.kind === 'uptier') { const c = classesOf(S, co).find((x) => x.rank === RANK.L1 && x.w[me]); if (!c || c.w[me] / c.tot < .05) return no('To lead an uptier, hold at least 5% of the first-lien paper.'); }
    const p = previewLmt(S, { ...clean(S, { ...a, commit }, me), ...(Array.isArray(a.lead) && !a.lead.includes(me) ? { lead: [me, ...a.lead] } : {}) }); if (!p.ok) return { ok: false, msg: p.msg, preview: p };
    const fund = (p.spec.commit[me] || 0) * (p.spec.oid ?? 1); if (fund > buyingPower(S, me, { rank: 10, co: co.id, px: p.spec.oid ?? 1 }) + 1e-6) return no(`You cannot fund ${money(fund)}.`);
    if (!p.board?.accept) return { ok: false, msg: `The board of ${co.name} declines. ${p.board?.why || ''}`.trim(), preview: p }; return start(S, p);
  } },
  'lmt.coop': { run(S, a) {
    const co = str(a.co) ? get(S, a.co) : null, me = seatOf(S, a); if (!live(co)) return no('No such borrower.'); if (root(S, co.id) === root(S, me)) return no('A cooperation agreement is for lenders. You are what they are cooperating about.');
    const cs = classesOf(S, co).filter((c) => c.w[me] > 0 && !c.silo), c = a.cls != null ? cs.find((x) => x.id === a.cls || x.ds.some((D) => D.id === a.cls)) : cs.sort(by((x) => x.w[me], -1))[0]; if (!c) return no('You hold no paper in that class.'); const p = coopsOf(co).find((x) => x.cls === c.id);
    if (a.leave) { if (!p?.mem.includes(me)) return no('You have not signed anything.'); p.mem = p.mem.filter((k) => k !== me); if (p.lead === me) p.lead = p.mem[0]; for (const k of p.mem) if (S.ents[k]?.kind === 'credit') S.ents[k].rel = clamp((S.ents[k].rel || 0) - .15, -1, 1); co.coops = co.coops.filter((x) => x.mem.length > 1); return { ok: true, msg: `You have left the ${co.name} group. They wish you what one wishes.` }; }
    if (p?.mem.includes(me)) return no('You have already signed.');
    if (p) p.mem.push(me); else { if (S.day - (co.coopTry ?? -99) < 20) return no('You asked them this month. Let them finish reading.'); co.coopTry = S.day; } const q = p || formCoop(S, co, c, me); if (!p) canvassCoop(S, co, c, q, .15 + clamp(co.h, 0, .8) * .5 + (lmtActive(S, co.id) ? .2 : 0));
    if (q.mem.length < 2) { co.coops = co.coops.filter((x) => x !== q); return no('You drafted a cooperation agreement and nobody signed it.'); }
    const s = coopNews(S, co, q), L = lmtActive(S, co.id); if (L) refresh(S, L);
    return { ok: true, pct: s?.pct || 0, members: q.mem, exp: q.exp, msg: `${p ? 'Signed' : 'Formed'}: ${q.mem.length} holders with ${pct(s?.pct || 0, 0)} of the ${c.inl} will negotiate only together until ${fmtDate(S, q.exp)}${s?.majority ? '. No one can be primed without the group' : ''}.` };
  } },
  'lmt.sue': { run(S, a) {
    const L = str(a.lmt) ? findL(S, a.lmt) : null, me = seatOf(S, a); if (!L) return no('No such transaction.'); if (L.stage !== 'closed') return no('Nothing has closed, so nobody has been wronged yet.'); const co = S.cos[L.co]; if (!live(co)) return no('The company is no longer available to be sued here.');
    if (!(L.out[me] > 0)) return no('You lost nothing in that deal that a court would recognise.'); if (S.day - L.d1 > 520) return no('Too late. The limitation period has expired, along with the outrage.'); if (L.lit && L.lit !== 'pending') return no('A court has already dealt with that.');
    if (L.suit) { if (L.plf.includes(me)) return no('You are already a plaintiff.'); L.plf.push(me); return { ok: true, suit: L.suit, msg: 'You have joined the existing suit as a plaintiff. The caption has been extended.' }; }
    const id = sue(S, L, me); return id ? { ok: true, suit: id, merit: L.merit, msg: `Filed against ${co.name}. Counsel puts your odds at ${pct(L.merit, 0)}, and billed for the estimate.` } : no('The clerk would not take the filing today.');
  } },
};
export default { daily, weekly, quarterly: covenants, actions };
