// World generation and the shape of the save file. S is plain JSON: no classes, no functions.
import { COMPANIES } from '../data/companies.js';
import { RAIDERS, FUNDS, FIRST, LAST, CEO_TRAITS } from '../data/people.js';
import { IND, IND_IDS, CMD, CMD_IDS } from '../data/industries.js';
import { hash, rnd, rndn, rrange, rint, chance, pick, pickW, shuffle, clamp, sig, sum, DAYS_YR, DAYS_QTR } from './util.js';
import { OVERHEAD, OUTLOOK, fatNorm } from './company.js';
import { TAPE } from './market.js';
import { newPort, addDebt, moveShares, refreshControl, ent, uid, publicFloat } from './ledger.js';
import { taken, segMult, fundEV, marketEV, trueEbitda, coRev, capital, equityValue, hazard, repriceDebt, shadowNotch, yld, RANK, assetVol, debtPx, depLife } from './valuation.js';

export const VERSION = 1;

// ---------- scenarios and difficulty ----------
export const SCENARIOS = {
  modern: { name: 'Present day', start: '2026-01-05', blurb: 'Money costs something again. Private credit is everywhere, documents are loose, and a wall of maturities is coming due.', short: .0375, neutral: .031, tp: .012, infl: .026, gap: .004, phase: 'exp', cr: 0, mkt: .08, loose: .65, levX: 1.05 },
  binge: { name: 'Cov-lite binge', start: '2021-01-04', blurb: 'Zero rates, record leverage, no covenants anywhere. Everyone is a genius. Inflation has not been mentioned at dinner.', short: .001, neutral: .024, tp: .010, infl: .017, gap: -.015, phase: 'recov', cr: -.2, mkt: .14, loose: .9, levX: 1.25, inflShock: .05 },
  junk: { name: 'Junk bond summer', start: '1987-01-05', blurb: 'High yields, sleepy boards, conglomerates trading for less than their parts. The tender offer is a contact sport.', short: .061, neutral: .055, tp: .015, infl: .032, gap: .006, phase: 'late', cr: -.1, mkt: .02, loose: .35, levX: .8, crash: true },
  bust: { name: 'After the flood', start: '2009-01-05', blurb: 'Credit has seized, equities are on their backs, and half the high-yield index is hiring advisers. Bring cash.', short: .003, neutral: .026, tp: .018, infl: .008, gap: -.037, phase: 'rec', cr: .85, mkt: -.22, loose: .5, levX: .96, scar: -.34, wall: .42 }, // scar: how much more people want for owning shares after what they have just seen (macro.js SCAR). wall: how much of the time left to maturity weak companies still have when the player arrives (see prologue.js)
};
export const DIFFICULTY = {
  heir: { name: 'Heir', cash: 1000, ai: .7, heat: .6, blurb: 'A billion dollars and a surname. Regulators assume it was an accident.' },
  partner: { name: 'Partner', cash: 250, ai: 1, heat: 1, blurb: 'A quarter of a billion and a reputation to acquire.' },
  associate: { name: 'Associate', cash: 50, ai: 1.15, heat: 1.2, blurb: 'Fifty million, a telephone and no weekends.' },
  intern: { name: 'Intern', cash: 5, ai: 1.3, heat: 1.4, blurb: 'Five million dollars. People will be polite and unhelpful.' },
};

// ---------- entity constructors ----------
export function newEnt(id, kind, name, cash = 0, extra = {}) {
  return { id, kind, name, cash, port: newPort(), cf: {}, tax: { st: 0, lt: 0, ord: 0, div: 0, carry: 0, paid: 0 }, stats: { realized: 0 }, nw: [], ...extra };
}
export { depLife };
export const personName = (S) => pick(S, FIRST) + ' ' + pick(S, LAST);
export const newCeo = (S) => { const t = pick(S, CEO_TRAITS); return { name: personName(S), trait: t.id, skill: clamp(t.skill * .7 + rndn(S) * .3, -1, 1), cost: t.cost, grow: t.grow, loyal: t.loyal, since: S.day }; };
export function newSeg(S, ind, name, rev, q) {
  const I = IND[ind];
  return { id: uid(S, 's'), ind, name, rev, q, g: rndn(S) * I.vol * OUTLOOK.sd / Math.sqrt(2 * OUTLOOK.k) + (q - .5) * OUTLOOK.pull, mgn: Math.max(.01, I.mgn * (.72 + .56 * q) * (1 + rndn(S) * .08) + taken(S, ind, q)), silo: null };
}
const CO_DEFAULTS = () => ({
  status: 'public', short: 0, holders: {}, port: newPort(), cf: {}, qx: { int: 0, div: 0, inv: 0, one: 0, fee: 0 }, ac: { rev: 0, ebitda: 0, cx: 0, wk: 0, ci: 0 },
  flow: 0, sent: 0, hid: 0, h: .01, liq: 3, silos: {}, debt: [], otherL: 0, nol: 0, unenc: .08, div: 0,
  ctrl: null, ctrlDay: 0, boardBy: null, par: null, def: { pill: 0, stag: false, chute: 0 }, dis: null, deal: null,
  mg: { capex: 1, cost: 0, rnd: 1, pay: .3, bb: .3, lev: 2, auto: true }, q: [], pd: [], pw: [], legal: 0, small: false,
});

// Build a company object with balance sheet and capital structure. Used at start and for IPOs,
// spin-offs and start-ups. spec: {id,name,ind,segs:[seg],q,lev,cash?,tag,desc,...}
export function makeCompany(S, spec) {
  const co = { ...CO_DEFAULTS(), id: spec.id, name: spec.name, ind: spec.ind, hq: spec.hq || 'Wilmington, DE', founded: spec.founded || +S.start.slice(0, 4), desc: spec.desc || '', tag: spec.tag || null,
    ip: { name: spec.ip || 'brand portfolio', share: rrange(S, .12, .34) }, segs: spec.segs, ceo: spec.ceo || newCeo(S), rd: spec.rd ?? rint(S, 0, 12) * 5 + rint(S, 0, 4), born: S.day };
  if (S.day > 0 && spec.rd == null) co.rd = S.day % DAYS_QTR; // books opened today close a quarter from today. Any sooner and the first close would bank months the business spent as part of somebody else
  const rev = coRev(co), I = IND[co.ind], e = Math.max(trueEbitda(co), rev * .01);
  co.small = rev < 700;
  co.ppe = sum(co.segs, (s) => s.rev * IND[s.ind].da * depLife(s.ind));
  co.nwc = sum(co.segs, (s) => s.rev * IND[s.ind].nwc);
  co.otherL = spec.otherL ?? rev * rrange(S, .01, .05) * (co.tag === 'zombie' ? 2 : 1);
  co.cash = spec.cash ?? rev * rrange(S, .03, .08) + (co.tag === 'cash' ? e * rrange(S, 1.5, 4) : 0);
  co.def = { pill: chance(S, .22) ? pick(S, [.1, .15, .15, .2]) : 0, stag: chance(S, .3), chute: chance(S, .5) ? 1 : 0 };
  co.mg = { capex: 1, cost: 0, rnd: 1, pay: clamp(.45 - I.g * 4 + (co.segs[0].q - .5) * .2, 0, .75), bb: rrange(S, 0, .6), lev: clamp(I.lev * levMult(spec.lev ?? .5) * .92, .2, 7.5), auto: true };
  if (['BIOT', 'INET', 'SOFT', 'SEMI'].includes(co.ind) && chance(S, .7)) co.mg.pay = 0;
  const ev = fundEV(S, co), fcf = e * .45;
  co.lax = spec.lax ?? lax(S, co.tag); co.fat = spec.fat ?? fatNorm(co);
  co.intang = Math.max(0, ev * rrange(S, .15, .45) - co.ppe * .15);
  co.unenc = rrange(S, .04, .14);
  S.cos[co.id] = co; if (!S.order.includes(co.id)) S.order.push(co.id);
  return co;
}

// ---------- credit documents ----------
// Every tranche carries the terms a liability-management lawyer would look for first. Capacity
// baskets are multiples of EBITDA. See docs/ARCHITECTURE.md for the field dictionary.
export function genDocs(S, co, kind, over = {}) {
  const L = S.loose, sponsor = co.tag === 'lbo', loose = clamp(L + (sponsor ? .18 : 0) + rndn(S) * .16 - (co.small ? .05 : 0), .05, 1), loan = kind === 'RCF' || kind === 'TL' || kind === 'DIP';
  const d = {
    thr: .5,                                                         // Required Lenders: more than this share of the class
    prs: chance(S, .35 + .3 * loose) ? 'req' : 'aff',                // pro rata sharing amendable by Required Lenders, or by each affected lender
    buy: loan ? pick(S, loose > .6 ? ['open', 'purchase', 'open', 'purchase', 'dutch'] : ['open', 'dutch', 'dutch', 'none']) : 'open', // non-pro-rata repurchase exception
    antiSub: chance(S, .62 - .5 * loose),                            // lien subordination is a sacred right
    jc: chance(S, .6 - .42 * loose),                                 // material IP cannot leave the credit group
    chewy: chance(S, .6 - .42 * loose),                              // guarantee release protection for non-wholly-owned subs
    dd: chance(S, .3 - .2 * loose),                                  // intercompany claims must be subordinated (double-dip protection)
    unsub: sig(.25 + loose * rrange(S, .4, 1.6), 3),                 // unrestricted-subsidiary investment capacity, x EBITDA
    nong: sig(.2 + loose * rrange(S, .3, 1.3), 3),                   // non-guarantor debt/investment capacity, x EBITDA
    incr: sig(.4 + loose * rrange(S, .4, 1.4), 3),                   // incremental pari passu debt capacity, x EBITDA
    rp: sig(.1 + loose * rrange(S, .1, .8), 3),                      // restricted payments capacity, x EBITDA
    mfn: loan && chance(S, .6), port: chance(S, .08 + .12 * loose),  // most-favoured-nation pricing; portability on change of control
    addb: sig(.1 + loose * .25, 2),                                  // EBITDA add-back cap
    cov: null,
  };
  if (!loan) { d.buy = 'purchase'; d.jc = false; d.chewy = chance(S, .3); }
  if (kind === 'RCF') d.cov = { max: 0, spring: chance(S, loose) };  // max leverage set by the caller
  return { ...d, ...over };
}

// Split face among named funds; the residual stays dispersed ('ST').
export function assignLenders(S, kind, face, dist = 0) {
  const w = { clo: kind === 'NOTE' ? .15 : 1.4, mutual: kind === 'NOTE' ? 1.6 : .5, insurer: kind === 'NOTE' ? 1.1 : .2, distressed: .15 + dist * 3, private: kind === 'TL' ? .6 : .1, bankdesk: kind === 'RCF' ? 5 : .15 };
  const n = face < 60 ? 2 : face < 400 ? 4 : 6, names = Object.values(S.ents).filter((e) => e.kind === 'credit'), out = {}; let left = 1 - (kind === 'RCF' ? 0 : rrange(S, .12, .34));
  const got = new Set();
  for (let i = 0; i < n; i++) { const f = pickW(S, names.filter((x) => !got.has(x.id)), (x) => (w[x.fk] || .2) * (.3 + x.size)); if (!f) break; got.add(f.id); }
  const g = [...got].map((id) => [id, .25 + rnd(S)]), W = sum(g, (x) => x[1]);
  for (const [id, x] of g) out[id] = face * left * x / W;
  return out;
}

// Some houses are simply better upholstered than others: founding families, conglomerates nobody has visited, the walking dead.
const lax = (S, tag) => clamp(rndn(S) * .045 + ({ family: .035, zombie: .05, activist: .04, lbo: -.04 }[tag] || 0), -.10, .2);
const levMult = (l) => .15 + 1.75 * l + Math.max(0, l - .68) * 4.2; // the top third of the scale is properly over-levered
function initialDebt(S, co, lev) {
  const e = Math.max(trueEbitda(co), coRev(co) * .02), I = IND[co.ind], ev = marketEV(S, co);
  let D = Math.min(e * I.lev * (lev < .06 ? 0 : levMult(lev)) * S.levX, ev * (lev > .93 ? .93 : .80));
  const Y = (a, b) => S.day + Math.round(rrange(S, a, b) * DAYS_YR);
  const yr = (day) => +S.start.slice(0, 4) + Math.floor(day / DAYS_YR);
  const mk = (kind, name, rank, face, mat, o = {}) => {
    const docs = genDocs(S, co, kind, o.docs); if (docs.cov) docs.cov.max = sig(Math.max(D / e * 1.35 + .6, 3.5), 2);
    const dist = clamp((D / Math.max(ev, 1) - .6) * 2.2, 0, 1);
    const holders = kind === 'RCF' ? {} : assignLenders(S, kind, face, dist);
    return addDebt(S, co, { kind, name, rank, face, mat, docs, holders, fix: kind === 'NOTE' || kind === 'CONV', amort: kind === 'TL' ? .01 : 0, callDay: S.day + (kind === 'NOTE' ? 390 : 0), callPrem: kind === 'NOTE' ? .03 : .0, ad: co.rd ? S.day + co.rd - DAYS_QTR : S.day, ...(kind === 'RCF' ? { commit: o.commit, lenders: assignLenders(S, 'RCF', o.commit) } : {}), ...o.d });
  };
  const rcf = Math.max(e * .8, coRev(co) * .04), rm = Y(1.4, 4.8);
  mk('RCF', `Revolver due ${yr(rm)}`, RANK.L1, 0, rm, { commit: sig(rcf, 3) });
  if (D < 3) return;
  const levX = D / e, r = [];
  if (D < 40) { const m = Y(.8, 6); mk('TL', `Term Loan due ${yr(m)}`, RANK.L1, D, m); }
  else if (levX < I.lev * .95 && D / ev < .38 && co.tag !== 'lbo') { // investment-grade style: a ladder of senior notes
    const n = D < 400 ? 2 : D < 3000 ? 3 : 5; for (let i = 0; i < n; i++) { const m = Y(.8 + i * 1.7, 2.4 + i * 2.1); mk('NOTE', `Senior Notes due ${yr(m)}`, RANK.UN, D / n * rrange(S, .8, 1.2), m); }
  } else { // leveraged style
    const s1 = rrange(S, .45, .7), l2 = chance(S, co.tag === 'lbo' ? .5 : .2) ? rrange(S, .1, .2) : 0; let m = Y(1.1, 6.2);
    mk('TL', `Term Loan B due ${yr(m)}`, RANK.L1, D * s1, m);
    if (l2) { m += rint(S, 130, 260); mk('TL', `Second Lien Term Loan due ${yr(m)}`, RANK.L2, D * l2, m); }
    m = Y(2, 7.5); if (chance(S, .3)) mk('NOTE', `Senior Secured Notes due ${yr(m)}`, RANK.L1, D * (1 - s1 - l2) * .5, m); else r.push(.5);
    m = Y(2.5, 8); mk('NOTE', `Senior Notes due ${yr(m)}`, RANK.UN, D * (1 - s1 - l2) * (r.length ? 1 : .5), m);
    if (co.tag === 'lbo' && chance(S, .25)) { m = Y(3, 8); mk('NOTE', `Subordinated Notes due ${yr(m)}`, RANK.SUB, D * .08, m); }
  }
}
export function setCoupons(S, co) { // price seasoned paper: coupon struck near today's fair rate, with vintage noise
  for (const i of co.debt) {
    const D = S.debts[i], T = Math.max((D.mat - S.day) / DAYS_YR, .5), y = yld(S, T), rk = D.rank < 40 ? .35 : D.rank < 50 ? .6 : .75, hN = Math.min(co.h, .055);
    const sp = Math.max(.007, hN * rk + .007 + rndn(S) * .002) + (co.small ? .006 : 0);
    D.cpn = D.kind === 'RCF' ? sig(Math.min(sp + .005, .045), 3) : D.fix ? Math.round(clamp(y + sp + rndn(S) * .006, .015, .125) * 800) / 800 : Math.round(clamp(sp + .004, .0125, .085) * 400) / 400;
  }
}
export function seedPrice(S, co) { // solve price, hazard, share count
  const k = capital(S, co); const E = Math.max(equityValue(k.V, k.D, k.vol), k.V * .004);
  co.h = hazard(S, k.V, k.D, k.vol, co.liq); return E;
}

// ---------- new game ----------
export function newGame(opts = {}) {
  const o = { seed: 'covenant', name: 'The Player', firm: '', scenario: 'modern', difficulty: 'partner', years: 15, look: null, ...opts };
  const sc = SCENARIOS[o.scenario] || SCENARIOS.modern, df = DIFFICULTY[o.difficulty] || DIFFICULTY.partner;
  const S = {
    v: VERSION, seed: String(o.seed), rng: hash(String(o.seed) + o.scenario + o.difficulty), nid: 0, day: 0, start: o.prologue ? `${+sc.start.slice(0, 4) - 1}${sc.start.slice(4)}` : sc.start, endDay: o.years ? o.years * DAYS_YR : null,
    opts: o, diff: { ai: df.ai, heat: df.heat }, loose: sc.loose, levX: sc.levX, over: null,
    mac: { phase: sc.phase, phaseDay: 0, gap: sc.gap, gdp: .022, infl: sc.infl, unemp: .043 - .45 * sc.gap, short: sc.short, neutral: sc.neutral, tp: sc.tp, lvlShock: 0, cr: Math.exp(sc.cr), crL: sc.cr, mkt: sc.mkt, vix: sc.phase === 'rec' ? 38 : 17, nextFed: 18, fedPath: 0 },
    script: { inflShock: sc.inflShock || 0, crash: !!sc.crash },
    idx: 1000, ind: {}, cmd: {}, govs: {}, cos: {}, order: [], debts: {}, ents: {}, orders: [], deals: [], lmts: [], cases: [], suits: [], news: [], inbox: [], log: [],
    hist: { d: [], idx: [], y3m: [], y2: [], y10: [], y30: [], vix: [], cr: [], infl: [], gdp: [], short: [], nw: [] }, flags: { named: 1 }, goals: {}, watch: [], heat: 0,
  };
  for (const i of IND_IDS) S.ind[i] = { lvl: rndn(S) * .06, g: 0, m: 0, at: 0, h: [] };
  for (const c of CMD_IDS) { const C = CMD[c], x = rndn(S) * C.vol * .4; S.cmd[c] = { x, ap: 0, ac: 0, trend: 1, px: C.px * Math.exp(x), carry: C.cy + rndn(S) * .01, pd: [], pw: [], pos: {} }; }

  // people
  S.ents.P = newEnt('P', 'player', o.name, df.cash, { firm: o.firm || o.name.split(' ').pop() + ' Partners', look: o.look, rep: 50, heat: 0 });
  for (const r of RAIDERS) S.ents[r.id] = newEnt(r.id, 'raider', r.name, r.start, { firm: r.firm, short: r.short, style: r.style, risk: r.risk, ruth: r.ruth, pat: r.pat, likes: r.likes, look: r.look, mood: 0 });
  for (const f of FUNDS) S.ents[f.id] = newEnt(f.id, 'credit', f.name, 0, { short: f.short, fk: f.kind, aggr: f.aggr, coop: f.coop, lit: f.lit, par: f.par, size: f.size, rel: 0 });
  S.ents.FAM = newEnt('FAM', 'block', 'Founding family'); S.ents.SPN = newEnt('SPN', 'block', 'Private-equity sponsor');

  // companies
  for (const c of COMPANIES) {
    const I = IND[c.i], ev = Math.exp(4 + 6 * c.sz + 2.9 * Math.pow(c.sz, 6));
    let rev = ev / Math.max(I.mgn * (.72 + .56 * c.q) * I.mult, I.floor * .5); rev = Math.min(rev, I.tam * .32);
    const extra = c.seg || [], w0 = 1 - sum(extra, (s) => s.w);
    const segs = [newSeg(S, c.i, c.core || I.name, rev * w0, clamp(c.q + rndn(S) * .06, .05, .97)), ...extra.map((s) => newSeg(S, s.i, s.n, rev * s.w, clamp(c.q + rndn(S) * .18, .05, .95)))];
    const co = makeCompany(S, { id: c.t, name: c.n, ind: c.i, hq: c.hq, founded: c.y, desc: c.d, tag: c.tag, ip: c.ip, segs, lev: c.lev });
    for (const s of co.segs) s.mgn = Math.max(.01, s.mgn + IND[s.ind].mgn * (OVERHEAD.base - co.fat));
    co.sent = rndn(S) * IND[c.i].vol * TAPE.sent / Math.sqrt(2 * TAPE.k); co.hid = rndn(S) * .05;
    initialDebt(S, co, c.lev);
    seedPrice(S, co); setCoupons(S, co);
    // vintage: strike debt a little below today's price for weak credits
    const E = seedPrice(S, co), target = clamp(8 + 62 * c.q * rrange(S, .6, 1.5) - (c.lev > .8 ? 12 : 0), 1.5, 240);
    co.shares = sig(E / target, 4); co.px = co.p0 = E / co.shares; co.adv = co.shares * .005;
    co.rat = shadowNotch(S, co); repriceDebt(S, co);
    const ni = Math.max(0, (trueEbitda(co) - co.segs.reduce((a, s) => a + s.rev * IND[s.ind].da, 0) - sum(co.debt, (i) => S.debts[i].face * (S.debts[i].fix ? S.debts[i].cpn : S.mac.short + S.debts[i].cpn))) * .75);
    co.div = sig(ni * co.mg.pay / co.shares, 3) || 0;
    co.ac.ci = co.cash * Math.max(0, S.mac.short - .004) * (co.rd ? DAYS_QTR - co.rd : 0) / DAYS_YR; // the first quarter began before the game did, for interest earned as for interest owed
    if (c.tag === 'family') moveShares(S, 'FAM', co, co.shares * rrange(S, .18, .44), co.px);
    if (c.tag === 'lbo') moveShares(S, 'SPN', co, co.shares * rrange(S, .32, .62), co.px);
    refreshControl(S, co);
  }
  // rivals begin with positions; three of them already control something
  for (const r of RAIDERS) {
    const e = S.ents[r.id], pool = shuffle(S, S.order.map((i) => S.cos[i]).filter((c) => !c.ctrl)); let spend = r.start * rrange(S, .45, .75);
    const mine = pool.filter((c) => r.likes.includes(c.ind)).concat(pool).slice(0, 40);
    const anchor = mine.find((c) => { if (c.holders.FAM || c.holders.SPN || c.shares * .64 > publicFloat(c)) return false; const m = c.px * c.shares; return m > r.start * .12 && m * .55 < spend * .8; });
    if (anchor && ['raider', 'empire', 'lbo', 'heir', 'value'].includes(r.style)) { const q = anchor.shares * rrange(S, .505, .62); moveShares(S, r.id, anchor, q, anchor.px); spend -= q * anchor.px; e.cash -= q * anchor.px; refreshControl(S, anchor); }
    for (const c of mine) { if (spend < r.start * .03) break; if (c === anchor) continue; const m = c.px * c.shares, amt = Math.min(spend, r.start * rrange(S, .03, .12), m * .045, publicFloat(c) * c.px * .3); if (amt < 1) continue; moveShares(S, r.id, c, amt / c.px, c.px * rrange(S, .8, 1.1)); spend -= amt; e.cash -= amt; }
  }
  // Treasuries: a seasoned set plus on-the-run issues
  for (const [T, n] of [[.25, '3-Month Bill'], [.5, '6-Month Bill'], [1, '1-Year Bill'], [2, '2-Year Note'], [3, '3-Year Note'], [5, '5-Year Note'], [7, '7-Year Note'], [10, '10-Year Note'], [20, '20-Year Bond'], [30, '30-Year Bond']]) newGov(S, T, n);
  priceGovs(S);
  return S;
}
export function newGov(S, T, n) {
  const mat = S.day + Math.round(T * DAYS_YR), cpn = T <= 1 ? 0 : Math.round(yld(S, T) * 800) / 800, id = uid(S, 'G');
  S.govs[id] = { id, name: `${T <= 1 ? '' : (cpn * 100).toFixed(3) + '% '}${n}`, bench: n, T, cpn, mat, issued: S.day, cd: S.day, px: 1, y: yld(S, T) }; priceGovs(S); return S.govs[id]; // struck off the curve, so that a bill bought on its issue day costs what it is worth
}
export function priceGovs(S) {
  for (const id in S.govs) { const g = S.govs[id], T = Math.max((g.mat - S.day) / DAYS_YR, .001), y = yld(S, T); g.y = y; g.px = g.cpn * (1 - Math.exp(-y * T)) / Math.max(y, 1e-6) + Math.exp(-y * T); }
}
