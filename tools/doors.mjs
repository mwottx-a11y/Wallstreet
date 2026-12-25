// Is there a door between a controller and other people's money? Random dealings inside a group, and after each one a count of who has gained
// and who has paid, at fresh marks and with the market's mood held still. What the controller gains out of the pocket of outside holders has to
// be refused, answered by a claim of about that size, or be on the list of gains the law allows (LAWFUL, below).
//   node tools/doors.mjs [seconds] [seed]      test/doors.test.mjs runs the same thing for a few fixed seeds
import { newGame, step, act, audit } from '../js/engine/index.js';
import * as L from '../js/engine/ledger.js';
import * as V from '../js/engine/valuation.js';
import * as M from '../js/engine/manage.js';
import * as D from '../js/engine/deals.js';
import { goPrivate } from '../js/engine/corp.js';
import { refreshLiquidity, minCash } from '../js/engine/company.js';
import { mkRng, rnd, clamp, sum, sig } from '../js/engine/util.js';
import { pathToFileURL } from 'node:url';

export const group = (S) => S.order.filter((k) => S.cos[k].status !== 'dead' && S.cos[k].status !== 'ch11' && L.root(S, k) === 'P');
const insider = (S, k) => k === 'P' || L.root(S, k) === 'P';

// ---------- worlds ----------
export const SHAPES = ['whole', 'part', 'chain', 'beside', 'sister'];
function take(S, who, co, share, private_ = false) { // shares off the public at the screen price, with the money to pay for them
  const q = Math.min(co.shares * share, L.publicFloat(co)); L.cash(S, who, q * co.px, 'other'); L.transferShares(S, 'PUB', who, co, q, co.px); if (private_) goPrivate(S, co);
}
export function build(seed, shape) { // the player controls A by a little over half; A holds N wholly or partly, through M if it is a chain
  const S = newGame({ seed, years: 0 }), r = mkRng(`doors|${seed}|${shape}`); for (let i = 0; i < 3; i++) step(S);
  const free = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.def.pill && !c.deal && !c.dis && L.publicFloat(c) > c.shares * .97 && c.h < .05), mc = (c) => c.px * c.shares, pick = (lo, hi, f = () => true) => { const l = free.filter((c) => mc(c) > lo && mc(c) < hi && f(c)); if (!l.length) return null; const c = l[Math.floor(rnd(r) * l.length)]; free.splice(free.indexOf(c), 1); return c; };
  const A = pick(700, 5000, (c) => c.segs.length > 1) || pick(500, 9000), N = pick(60, 700, (c) => L.totalDebt(S, c) > 0) || pick(40, 1500), Z = shape === 'chain' ? pick(150, 1500) : null, X = shape === 'sister' ? pick(60, 700) : null; S.ents.P.cash = 4000; if (!A || !N) return null;
  take(S, 'P', A, .51 + .09 * rnd(r)); L.cash(S, A.id, mc(A) * .15 + 40, 'other');
  if (shape === 'whole' || shape === 'sister') take(S, A.id, N, 1, true); if (shape === 'part') take(S, A.id, N, .55 + .15 * rnd(r)); if (shape === 'beside') { take(S, A.id, N, .6); take(S, 'P', N, 1, true); }
  if (shape === 'chain') { if (!Z) return null; take(S, A.id, Z, .53 + .1 * rnd(r)); take(S, Z.id, N, 1, true); } if (X) take(S, 'P', X, 1, true);
  for (const k of group(S)) { const c = S.cos[k]; c.div = 0; Object.assign(c.mg, { pay: 0, bb: 0, auto: false, manual: true }); c.ctrlDay = S.day; }
  step(S); for (const k of group(S)) { const c = S.cos[k]; c.flow = 0; delete c.mem; M.mark(S, c); } return S; // no order flow in the prices, so that the screen and the marks agree
}

// ---------- the count ----------
export function still(S) { // the weather, and the state of every business, as they are now
  const cp = (o) => JSON.parse(JSON.stringify(o)), Z = { mac: cp(S.mac), ind: cp(S.ind), cmd: cp(S.cmd), govs: cp(S.govs), seg: {}, sent: {}, hid: {} }; return seen(S, Z);
}
function seen(S, Z) { for (const k of group(S)) { const c = S.cos[k]; Z.sent[k] ??= c.sent; Z.hid[k] ??= c.hid; for (const s of c.segs) Z.seg[s.id] ??= { rev: s.rev, mgn: s.mgn, q: s.q, g: s.g }; } return Z; }
export function count(S, Z, also = [], parts = false) { // parts: every business at what a stranger would give for it, without the market's opinion of the mixture. {W: what the player is worth before tax, cos: {id: {v (a share, looked through, less what insiders' loans to it are worth over par), out (shares outside the group), lend (outside debt at market)}}}
  seen(S, Z); const G = [...new Set([...group(S), ...also.filter((k) => !['dead', 'ch11'].includes(S.cos[k].status))])], X = { ...S, mac: Z.mac, ind: Z.ind, cmd: Z.cmd, govs: Z.govs, cos: { ...S.cos }, debts: { ...S.debts } };
  for (const k of G) { const c = S.cos[k]; X.cos[k] = { ...c, sent: Z.sent[k], hid: Z.hid[k], flow: 0, deal: null, segs: c.segs.map((s) => ({ ...s, ...(Z.seg[s.id] && Math.abs(Math.log(s.rev / Z.seg[s.id].rev)) < .05 ? Z.seg[s.id] : {}) })) }; for (const i of c.debt) X.debts[i] = { ...S.debts[i] }; }
  const kin = (c, f) => sum(L.debtsOf(X, c), (d) => f(d) * sum(Object.keys(d.holders).filter((h) => insider(S, h)), (h) => d.holders[h])); // what insiders have lent
  for (let n = 0; n < 5; n++) for (const k of G) { const c = X.cos[k]; refreshLiquidity(X, c); const q = V.capital(X, c), v = parts ? Math.max(q.V + V.sotp(X, c) * Math.exp(V.assetBeta(c) * X.mac.mkt) - V.marketEV(X, c), q.V * .02) : q.V; c.h = V.hazard(X, q.V, q.D, q.vol, c.liq); V.repriceDebt(X, c, q); c.px = (Math.max(V.equityValue(v, q.D, q.vol), v * .0015) - kin(c, (d) => d.px - 1)) / c.shares; }
  const P = S.ents.P, W = P.cash + V.portMV(X, P), cos = {}; for (const k of G) { const c = X.cos[k]; cos[k] = { v: c.px, out: Math.max(0, c.shares - sum(Object.keys(c.holders).filter((h) => insider(S, h)), (h) => c.holders[h])), lend: sum(L.debtsOf(X, c), (d) => d.px * sum(Object.keys(d.holders).filter((h) => !insider(S, h)), (h) => d.holders[h])) }; } return { W, cos };
}
// What one step did: the outside holders of each company, as holders of what they had before. more: {paid: {co: money they put in}, got: {co: money they were paid for shares taken from them}, sold: {co: shares they chose to part with}, dps: {co}}
export function toll(a, b, more = {}) {
  const rows = []; for (const k in a.cos) { const x = a.cos[k], y = b.cos[k], put = more.paid?.[k] || 0, got = more.got?.[k] || 0; if (!(x.out > 1e-9)) continue; const stay = x.out - (more.sold?.[k] || 0), now = y ? y.v * (more.out?.[k] ?? Math.min(stay, y.out)) : 0; rows.push({ co: k, d: now + got + (more.dps?.[k] || 0) * stay - put - stay * x.v }); }
  const gain = b.W - a.W, lost = sum(rows, (r) => Math.max(0, -r.d)), won = Math.max(0, gain) + sum(rows, (r) => Math.max(0, r.d)), lent = sum(Object.keys(a.cos).filter((k) => b.cos[k]), (k) => b.cos[k].lend - a.cos[k].lend); return { gain, rows, lost, won, taken: Math.min(lost, won), lent };
}
export const answered = (S) => { const T = S.flags.kin || {}; return sum(Object.keys(T), (k) => T[k].all || 0); };

// ---------- the dealings ----------
const of = (r, l) => l[Math.floor(rnd(r) * l.length)], span = (r, a, b) => a + (b - a) * rnd(r), odd = (r, x) => rnd(r) < x;
const cash = (S, k) => Math.max(0, S.ents[k] ? Math.min(S.ents[k].cash, 3000) : S.cos[k].cash - minCash(S.cos[k]));
const holds = (S, r) => { const l = []; for (const c of group(S)) for (const k in S.cos[c].holders) if (insider(S, k)) l.push([k, c]); return l.length ? of(r, l) : null; };
const paper = (S, r) => { const l = []; for (const c of group(S)) for (const D of L.debtsOf(S, S.cos[c])) if (D.kind !== 'RCF' && D.face > .1 && Object.keys(D.holders).some((k) => k !== 'ST' && insider(S, k))) l.push(D); return l.length ? of(r, l) : null; };
const firm = (S, r) => of(r, group(S)), anybody = (S, r) => of(r, ['P', 'P', ...group(S)]);
const off = (r) => (odd(r, .3) ? 1 : odd(r, .4) ? span(r, .9, 1.1) : Math.exp(span(r, -2.5, 1.2))); // a price against the fair one: often fair, sometimes nearly, sometimes brazen
export const OPS = {
  startup: (S, r) => ({ type: 'mg.startup', as: anybody(S, r), ind: S.cos[firm(S, r)].ind, amt: odd(r, .5) ? 1 : span(r, 1, 30) }),
  contribute: (S, r) => { const h = holds(S, r); return h && { type: 'cap.contribute', as: h[0], co: h[1], amt: cash(S, h[0]) * span(r, .05, .95) }; },
  loan: (S, r) => ({ type: 'cap.loan', as: 'P', from: anybody(S, r), to: firm(S, r), amt: span(r, 5, 300), T: Math.ceil(span(r, 0, 8)), sec: odd(r, .3), sub: odd(r, .2), rate: odd(r, .4) ? undefined : span(r, 0, .2) }),
  repay: (S, r) => { const D = paper(S, r); return D && { type: 'cap.repay', as: 'P', debt: D.id, face: odd(r, .5) ? undefined : D.face * rnd(r) }; },
  retire: (S, r) => { const D = paper(S, r); return D && { type: 'mg.repay', co: D.co, debt: D.id, face: D.face * span(r, .1, 1) }; },
  bidback: (S, r) => { const D = paper(S, r); return D && { type: 'mg.tenderdebt', co: D.co, debt: D.id, px: Math.min(1.5, D.px * span(r, .9, 1.3)), tender: odd(r, .7) }; },
  bonds: (S, r) => { const l = group(S).flatMap((k) => L.debtsOf(S, S.cos[k])).filter((D) => D.kind !== 'RCF' && D.face > 1); if (!l.length) return null; const D = of(r, l); return { type: 'debt.trade', debt: D.id, face: D.face * span(r, .1, .6) }; },
  dividend: (S, r) => { const k = firm(S, r); return { type: 'mg.dividend', co: k, amt: cash(S, k) * span(r, .1, .9), consent: true }; },
  recap: (S, r) => { const k = firm(S, r); return { type: 'mg.recap', co: k, kind: 'TL', amt: S.cos[k].px * S.cos[k].shares * span(r, .05, .4), consent: true }; },
  borrow: (S, r) => { const k = firm(S, r); return { type: 'mg.borrow', co: k, kind: 'TL', amt: S.cos[k].px * S.cos[k].shares * span(r, .05, .5), consent: true }; },
  block: (S, r) => { const h = holds(S, r); if (!h) return null; const to = anybody(S, r); if (to === h[0] || to === h[1]) return null; const q = L.pos(S, h[0], h[1]) * (odd(r, .6) ? 1 : rnd(r)); return { type: 'block.buy', as: to, co: h[1], from: h[0], q, px: odd(r, .7) ? undefined : S.cos[h[1]].px * span(r, .955, 1.045) }; },
  division: (S, r) => { const l = group(S).filter((k) => S.cos[k].segs.length > 1); if (!l.length) return null; const c = S.cos[of(r, l)], s = of(r, c.segs), to = anybody(S, r); return to === c.id ? null : odd(r, .5) ? { type: 'mg.sellseg', co: c.id, seg: s.id, to, px: M.segMV(S, s) * off(r) } : { type: 'mg.buyseg', as: to, co: c.id, seg: s.id, px: M.segMV(S, s) * off(r) }; },
  merge: (S, r) => { const k = firm(S, r), by = anybody(S, r), c = S.cos[k]; return by === k ? null : { type: by === 'P' ? (c.status === 'public' && odd(r, .4) ? 'deal.tender' : 'deal.lbo') : 'deal.merge', as: by, co: k, px: c.px * off(r), pct: 1, debt: odd(r, .7) ? 0 : undefined, keepSeparate: odd(r, .5), mom: odd(r, .3), mix: by === 'P' || odd(r, .7) ? undefined : { cash: of(r, [0, .5]) } }; },
  rights: (S, r) => { const k = firm(S, r), c = S.cos[k]; return { type: 'mg.issue', co: k, how: 'rights', amt: c.px * c.shares * span(r, .05, 1.45), disc: span(r, .05, .7), take: of(r, [0, .5, 1]), backstop: odd(r, .7) }; },
  issue: (S, r) => { const k = firm(S, r), c = S.cos[k]; return { type: 'mg.issue', co: k, how: 'seo', amt: c.px * c.shares * span(r, .02, .3) }; },
  buyback: (S, r) => { const k = firm(S, r), c = S.cos[k]; return { type: 'mg.buyback', co: k, how: 'dutch', amt: cash(S, k) * span(r, .1, .8), px: c.px * span(r, 1, 1.5), tender: odd(r, .5), consent: true }; },
  fold: (S, r) => ({ type: 'mg.fold', co: firm(S, r), consent: true }),
  spin: (S, r) => { const l = group(S).filter((k) => S.cos[k].segs.length > 1); if (!l.length) return null; const c = S.cos[of(r, l)]; return { type: 'mg.spin', co: c.id, segs: [of(r, c.segs).id], debt: 0, consent: true }; },
  float: (S, r) => { const k = firm(S, r); return { type: 'mg.ipo', co: k, amt: S.cos[k].px * S.cos[k].shares * .2, sec: odd(r, .5) ? .2 : 0 }; },
  windup: (S, r) => ({ type: 'mg.liquidate', co: firm(S, r) }),
};
const WEIGHT = { startup: 1, contribute: 3, loan: 3, repay: 1, retire: 1, bidback: 1, bonds: 1, dividend: 1, recap: .5, borrow: 1, block: 4, division: 3, merge: 3, rights: 3, issue: .7, buyback: .7, fold: .3, spin: .3, float: .3, windup: .2 }, KEYS = Object.keys(WEIGHT), HEAVY = sum(KEYS, (k) => WEIGHT[k]);
const draw = (r) => { let x = rnd(r) * HEAVY; for (const k of KEYS) if ((x -= WEIGHT[k]) <= 0) return k; return KEYS[0]; };
// What the outside holders of each company put in or were paid in a dealing, which the engine tells nobody because the public has no account
function flows(S, a, out0, pv, res, b) {
  const m = { paid: {}, got: {}, sold: {}, dps: {}, out: {} }, k = a.co ?? a.as; if (res.dps) m.dps[k] = res.dps;
  if (a.type === 'mg.issue') { m.paid[k] = a.how === 'seo' ? a.amt / .955 : sum(pv.rows.filter((x) => !insider(S, x.id)), (x) => x.sub * pv.px - (x.got || 0)); m.out[k] = b.cos[k]?.out; }
  if (a.type === 'mg.buyback') m.sold[k] = Math.max(0, out0[k] - (b.cos[k]?.out || 0));
  if (a.type === 'mg.spin' && b.cos[res.newco]) m.got[k] = b.cos[res.newco].v * out0[k];
  if (a.type === 'mg.liquidate') m.got[k] = res.perShare * out0[k]; return m;
}
const calm = (S, was) => { for (const k of group(S)) { const c = S.cos[k], f = c.flow - (was[k] ?? 0); if (was[k] == null) continue; c.px *= Math.exp(-f); c.flow = was[k]; } }, moods = (S) => Object.fromEntries(group(S).map((k) => [k, S.cos[k].flow]));
export const LAWFUL = { // gains at other holders' expense that the law allows, and how much of the difference each explains
  vote: 'A freeze-out approved by a majority of the minority: the burden shifts and the suit seldom comes (Kahn v. M&F Worldwide). It says nothing for the holders of a parent.',
  premium: 'A company buying one its controller runs may pay up to 15% over value when outside holders of the target are paid the same: that is what it takes to buy them out.',
  par: 'A borrower may repay at par what is worth more, whoever holds it. That is the contract.',
  market: 'A quarter of one per cent of what changed hands, and one of a loan at a stranger\'s rate: the width of a price, and the concession any new lender gets.',
  mixture: 'The market likes some businesses together and others apart. A division sold at a stranger\'s price may lift the seller and weigh on the buyer; the same would follow a sale to a stranger. Divisions are counted at the sum of the parts.',
  drift: 'What the market does between the day a price is agreed and the day it is paid. Prices are judged as of the agreement.',
};
export function deal(S, a, Z = still(S)) { // carries one out, closing included, and says who paid whom: {ok, taken, ans, law, gain, rows, msg}
  const parts = a.type === 'mg.sellseg' || a.type === 'mg.buyseg', D0 = a.debt && S.debts[a.debt], dear = D0 ? D0.px > 1 : false; let c0 = count(S, Z, [], parts), a0 = answered(S), law = 0, size = 0; const out0 = Object.fromEntries(Object.keys(c0.cos).map((k) => [k, c0.cos[k].out])), pv = a.type === 'mg.issue' ? M.previewAct(S, a) : null, f0 = moods(S), ids = group(S), res = act(S, a); if (!res.ok) return { ok: false, msg: res.msg };
  calm(S, f0); let T;
  if (res.id && a.type.startsWith('deal.')) { // wait for it to close
    const tgt = a.co, none = { ok: true, taken: 0, ans: 0, law: 0, rows: [], gain: 0 }; let n = 0; while (S.deals.some((d) => d.id === res.id) && n++ < 90) {
      const g = group(S), shut = g.some((k) => (S.day + 1) % 65 === S.cos[k].rd); c0 = count(S, Z); a0 = answered(S); const d = S.deals.find((x) => x.id === res.id), v = D.offerVal(S, d), F = D.fairness?.(S, d), rt = d.stock?.ratio || 0, cs = d.cash, by = d.by, o = c0.cos[tgt]?.out || 0, prem = v - (d.fv ?? v), voted = d.mom && S.cos[tgt].status === 'public', f = moods(S); step(S); calm(S, f);
      if (S.deals.some((x) => x.id === res.id)) continue; const p = D.pastDeals(S).at(-1); if (p?.id !== res.id || p.out !== 'done') return { ...none, msg: `${res.msg} (${p?.why})` }; if (shut) return { ...none, msg: 'closed on the day somebody published results' };
      const c1 = count(S, Z, g), left = c1.cos[tgt]?.out || 0; size = p.eqv; T = toll(c0, c1, { got: { [tgt]: (o - left) * (rt ? cs + rt * (c1.cos[by]?.v || 0) : v) } }); const own = Math.max(0, -(T.rows.find((x) => x.co === tgt)?.d || 0)); if (voted) law += own; else if (F?.p >= .25) a0 -= Math.min(F.amt, own); if (prem > 0 && o > 0) law += Math.min(prem, .15 * (v - prem)) * size / v;
    }
    if (!T) return { ...none, msg: 'never closed' };
  } else { const b = count(S, Z, ids, parts); size = a.amt || (a.q || 0) * (res.px || 0) || 0; T = toll(c0, b, flows(S, a, out0, pv, res, b)); if (dear) law += T.taken; }
  law += size * (a.type === 'cap.loan' ? .01 : .0025); return { ok: true, ...T, law, ans: answered(S) - a0, msg: res.msg };
}
export const owing = (x) => Math.max(0, (x.taken || 0) - (x.ans || 0) * 1.02 - (x.law || 0) - .3); // $m taken from outside holders that nobody is asked about
export const trace = {}; // hooks for looking at one dealing closely
export function run(seed, shape, n = 25) { // n dealings in one world
  const S = build(seed, shape), r = mkRng(`ops|${seed}|${shape}`), out = []; if (!S) return out;
  for (let i = 0; i < n && !S.over; i++) {
    if (odd(r, .12)) { step(S); continue; } if (!group(S).length) break;
    const k = draw(r), a = OPS[k](S, r); if (!a) continue; if (S.ents.P.cash < 500) S.ents.P.cash += 2000;
    const Z = still(S); trace.on?.(S, Z, i, a); let x; try { x = deal(S, a, Z); } catch (e) { x = { ok: true, err: e.stack.split('\n').slice(0, 3).join(' | ') }; } trace.done?.(S, Z, i, x); const bad = audit(S); out.push({ seed, shape, i, k, a, ...x, ...(bad.length ? { err: bad[0] } : {}) });
  }
  return out;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const secs = +(process.argv[2] || 60), base = process.argv[3] || 'a', end = performance.now() + secs * 1000, all = []; for (let i = 0; performance.now() < end; i++) all.push(...run(`${base}${i}`, SHAPES[i % SHAPES.length]));
  const by = {}; for (const x of all) { const b = (by[x.k] ||= { tried: 0, done: 0, taken: 0, ans: 0, law: 0, open: 0, err: 0 }); b.tried++; if (x.err) b.err++; if (!x.ok) continue; b.done++; b.taken += x.taken || 0; b.ans += x.ans || 0; b.law += Math.min(x.taken || 0, x.law || 0); b.open += owing(x); }
  for (const k in by) { const b = by[k]; console.log(k.padEnd(11), `tried ${b.tried}`.padEnd(12), `done ${b.done}`.padEnd(10), `taken ${b.taken.toFixed(1)}`.padEnd(16), `answered ${b.ans.toFixed(1)}`.padEnd(19), `lawful ${b.law.toFixed(1)}`.padEnd(15), `unanswered ${b.open.toFixed(1)}`, b.err ? `ERRORS ${b.err}` : ''); }
  for (const x of all.filter((y) => y.err).slice(0, 5)) console.log('error', x.seed, x.shape, x.k, x.err);
  for (const x of all.filter((y) => y.ok && !y.err && owing(y) > 0).sort((p, q) => owing(q) - owing(p)).slice(0, +(process.argv[4] || 25))) console.log(`${x.seed}/${x.shape}#${x.i}`, x.k, `taken ${x.taken.toFixed(2)} answered ${x.ans.toFixed(2)} lawful ${x.law.toFixed(2)} gain ${x.gain.toFixed(2)}`, x.rows.map((q) => `${q.co}:${q.d.toFixed(2)}`).join(' '), JSON.stringify({ ...x.a, type: undefined }), String(x.msg).slice(0, 170));
}
