// The two worlds of leak.test.mjs: one with something of everything going on, and its twin, which differs only in what nobody outside could know.
import { newGame, step, act, audit } from '../js/engine/index.js'; import * as L from '../js/engine/ledger.js'; import * as D from '../js/engine/deals.js'; import * as K from '../js/engine/ch11.js'; import * as LMT from '../js/engine/lmt.js'; import { capital, estEbitda, trueEbitda, coRev } from '../js/engine/valuation.js'; import { buyTip } from '../js/engine/events.js'; import { suitView } from '../js/engine/legal.js'; import * as MU from '../js/engine/muni.js'; import { openCase } from '../js/engine/c9.js'; import { expiries, strikes } from '../js/engine/derivs.js';
const clone = (x) => JSON.parse(JSON.stringify(x));

// The first of a few worlds in which all of it can be staged: other people's changes to the engine move every world a little.
export function world({ seeds = ['leak2', 'leak3', 'leak7', 'leak8', 'leak9', 'leak10', 'leak11', 'leak12'], days = 330 } = {}) { const why = []; for (const seed of seeds) try { return stage(seed, days); } catch (e) { why.push(`${seed}: ${e.message}`); } throw new Error(why.join('\n')); }
function stage(seed, days) {
  const S = newGame({ seed, scenario: 'modern', difficulty: 'heir', years: 0 }); for (let i = 0; i < days; i++) step(S); S.ents.P.cash += 6000; const cos = () => S.order.map((i) => S.cos[i]), cap = (c) => c.px * c.shares, used = new Set(), ok = (r, what) => { if (!r?.ok) throw new Error(`${what}: ${r?.msg || r?.why}`); return r; };
  const pick = (what, f) => { const c = cos().find((x) => x.status === 'public' && !x.ctrl && !x.deal && !x.dis && !used.has(x.id) && f(x)); if (!c) throw new Error('nobody to be ' + what); used.add(c.id); return c; }, own = (c, f) => { L.moveShares(S, 'P', c, c.shares * f, c.px); L.refreshControl(S, c); };
  const deep = (c) => c.debt.some((i) => S.debts[i].rank === 20 && S.debts[i].kind !== 'RCF' && S.debts[i].face > 60) && c.debt.some((i) => S.debts[i].rank === 40 && S.debts[i].face > 30), claims = (c) => { for (const i of c.debt) { const d = S.debts[i]; if (d.kind !== 'RCF') for (const h of Object.keys(d.holders)) L.moveDebt(S, h, 'P', d, d.holders[h] * .25, d.px); } }, sink = (c, k) => { const v = capital(S, c); c.sent += Math.log(k * v.D / v.EV); c.dis = { d: S.day, why: 'maturity', def: S.day }; };
  // courts at two stages, with the player in the room; the days go by; and one petition filed this morning
  const tried = []; for (const type of ['free-fall', '363']) { const c = pick('bankrupt', deep); claims(c); sink(c, .7); ok(K.fileCh11(S, c, { type }), type); tried.push(c.id); } for (let i = 0; i < 48; i++) { step(S); for (const m of S.inbox) { const seat = m.done ? -1 : (m.acts || []).findIndex((x) => x.act?.type === 'ch.committee' && x.act.join); if (seat >= 0) act(S, { type: 'inbox.answer', id: m.id, i: seat }); } }
  const late = pick('newly bankrupt', deep); claims(late); sink(late, .75); ok(K.fileCh11(S, late, { type: 'prenegotiated' }), 'a third case'); tried.push(late.id);
  // his own: one company outright, one with outside holders
  const mine = pick('his', (c) => c.segs.length > 1 && cap(c) > 300 && cap(c) < 2500 && L.publicFloat(c) > c.shares * .85), half = pick('half his', (c) => cap(c) > 200 && cap(c) < 1500 && L.publicFloat(c) > c.shares * .7); own(mine, .8); own(half, .55);
  // what he holds elsewhere, what he has paid to know, and what he has working
  const one = pick('a single business', (c) => c.segs.length === 1 && cap(c) > 800 && Math.abs(c.hid) > .03), many = pick('a conglomerate', (c) => c.segs.length > 2 && cap(c) > 800 && Math.abs(c.hid) > .02), known = pick('researched', (c) => c.segs.length > 1 && cap(c) > 500 && Math.abs(c.hid) > .02), told = pick('tipped', (c) => cap(c) > 500 && Math.abs(c.hid) > .02), pinch = pick('a loss-maker', (c) => trueEbitda(c) < 0 || c.h > .05), big = pick('large', (c) => cap(c) > 20000);
  for (const [c, f] of [[one, .03], [many, .07], [known, .01]]) ok(act(S, { type: 'eq.trade', co: c.id, q: c.shares * f }), 'shares'); ok(act(S, { type: 'eq.trade', co: big.id, q: -big.shares * .001 }), 'a short'); for (const c of [known, pinch]) ok(act(S, { type: 'research.buy', co: c.id }), 'research'); ok(buyTip(S, { co: told.id }), 'a tip'); ok(act(S, { type: 'eq.order', co: told.id, side: 1, q: told.adv * 6, part: .2 }), 'an order');
  ok(act(S, { type: 'swp.open', kind: 'trs', side: 'long', co: one.id, q: one.shares * .01, T: 1 }), 'a swap'); const E = expiries(S)[3]; for (const [c, cp] of [[one, 'P'], [big, 'C']]) ok(act(S, { type: 'opt.trade', und: { t: 'eq', id: c.id }, cp, k: strikes(S, c.id, E)[5], exp: E, q: 200 }), 'options'); for (const c of [one, many, known, big, told]) if (!S.watch.includes(c.id)) S.watch.push(c.id);
  // bids: his own with a rival over it, and one nobody has announced
  const prey = pick('bid for', (c) => cap(c) > 200 && cap(c) < 1500 && !c.def.pill), wary = pick('approached in secret', (c) => cap(c) > 200 && cap(c) < 3000); ok(D.startDeal(S, { kind: 'tender', by: 'P', tgt: prey.id, premium: .15, pct: .51 }), 'his bid'); S.ents.R07.cash += 40000; S.ents.R01.cash += 5000; ok(D.startDeal(S, { kind: 'tender', by: 'R07', tgt: prey.id, premium: .24, hostile: false }), 'a rival bid'); ok(D.startDeal(S, { kind: 'merger', by: 'R01', tgt: wary.id, premium: .3 }), 'an approach');
  // a deal among lenders he is party to, two suits, and somebody through five per cent of a company this morning
  const troubled = pick('in trouble', deep); claims(troubled); sink(troubled, .85); const lead = Object.keys(S.debts[troubled.debt.find((i) => S.debts[i].rank === 20 && S.debts[i].kind !== 'RCF')].holders).filter((h) => S.ents[h]?.kind === 'credit').slice(0, 4); ok(LMT.launchLmt(S, { co: troubled.id, kind: 'uptier', lead, newMoney: 20 }), 'an uptier');
  act(S, { type: 'law.sue', co: many.id, kind: 'refused' }); act(S, { type: 'law.sue', co: one.id, kind: 'books' }); const crept = pick('crept up on', (c) => cap(c) > 300 && cap(c) < 3000 && L.publicFloat(c) > c.shares * .5 && !c.holders.R04 && !c.holders.R05); L.moveShares(S, 'R04', crept, crept.shares * .061, crept.px); S.ents.R04.cash -= crept.shares * .061 * crept.px; if (S.flags.ma.stk[crept.id]?.R04?.filed !== null) throw new Error('the stake should be waiting to be filed');
  // municipal bonds: good ones, bonds of a town that lives on one company, and a claim on a city that has stopped paying
  for (const [b, f] of [['GA2', 10], ['DET2', 6], ['HBG2', 8]]) ok(act(S, { type: 'muni.trade', b, face: f }), 'a municipal bond'); openCase(S, S.muni.is.HBG); MU.mark(S);
  for (const s of S.suits) if (s.status === 'open' && s.quoted == null && s.kind !== 'lmt') s.quoted = suitView(S, s.id).est; // counsel gives a figure and stands by it
  const bad = audit(S); if (bad.length) throw new Error(bad[0]); const alive = (l) => [...new Set(l.map((c) => c.id ?? c))].filter((i) => S.cos[i].status !== 'dead' && S.cos[i].ctrl !== 'P');
  const sale = (S.flags.sales || []).map((x) => x.co).slice(0, 2), visit = alive([one, many, known, told, pinch, big, prey, wary, crept, ...sale, troubled]), debts = visit.concat(tried).map((i) => S.cos[i].debt.find((d) => S.debts[d].kind !== 'RCF' && S.debts[d].face > 5)).filter(Boolean).slice(0, 6);
  return { S: clone(S), where: { mine: [mine.id, half.id].filter((i) => S.cos[i].ctrl === 'P'), visit, debts, weak: [...tried, troubled.id].filter((i) => S.cos[i].status !== 'dead'), bids: alive([one, many, prey, pinch, crept]), crept: crept.id } };
}

// Another truth under the same estimate, in the run rate and in the quarter so far. The market's belief is t - |t|(exp(hid) - 1), spread evenly over the divisions.
export function disguise(S, c, h) {
  const under = (e) => (e > 0 ? e / (2 - Math.exp(h)) : e / Math.exp(h)), t = trueEbitda(c), t1 = under(estEbitda(c)), A = c.ac, w = ((((S.day - c.rd) % 65) + 65) % 65) / 260 - A.wk / 52, m = A.ebitda + t * w;
  A.ebitda = under(m - Math.abs(m) * (Math.exp(c.hid || 0) - 1)) - t1 * w; for (const s of c.segs) s.mgn += (t1 - t) / coRev(c); c.hid = h;
}
// Every difference the twin is allowed, and why nobody could know it. What it leaves alone, because the game publishes it or prices it: a division's quality and the growth
// expected of it (the market pays for both every day, in segMult, and the wire reports the changes); overheads (they are in the accounts); a judge's record and a lender's
// temperament (each has a page that says so); how loyal a chief executive is (the type is public); the odds of a suit between lenders (counsel has read the same documents);
// what the experts in a bankruptcy will say, which is drawn from the seed and not from the business; and the companies the player runs, whose accounts are open to him.
export function twist(S0) {
  const S = clone(S0); let flip = 1;
  for (const id of S.order) { const c = S.cos[id]; if (c.status === 'dead' || c.ctrl === 'P') continue; flip = -flip;
    disguise(S, c, Math.max(-.44, Math.min(.44, (c.hid || 0) + flip * .11)));
    c.ceo.skill = Math.max(-1, Math.min(1, -c.ceo.skill + .3 * flip)); // how good he really is. The trait is public, and so is what he has done
  }
  // What is about to happen.
  const E = S.flags.evt || {}; for (const id in E.trials) { E.trials[id].win = !E.trials[id].win; E.trials[id].sev = 1.6 - E.trials[id].sev; } E.rot = Object.fromEntries(S.order.filter((i) => S.cos[i].status === 'public' && S.cos[i].ctrl !== 'P' && !E.rot?.[i] && !S.flags.research?.[i]).slice(0, 5).map((i) => [i, { d: S.day - 9, due: S.day + 20, x: .4 }]).concat(Object.entries(E.rot || {}).filter(([i]) => S.flags.research?.[i]))); for (const p of E.pipe || []) { p.due += 9; } for (const k in E.vac || {}) E.vac[k].due += 11; for (const k in E.strikes || {}) E.strikes[k].end += 9;
  S.muni.rng = (S.muni.rng ^ 0x3c3c3c3c) >>> 0; // the one hidden thing in the municipal market: the next draw
  S.script = { crash: !S.script?.crash, inflShock: .03 }; S.mac.phase = S.mac.phase === 'rec' ? 'exp' : 'rec'; S.rng = typeof S.rng === 'number' ? (S.rng ^ 0x5a5a5a5a) >>> 0 : S.rng;
  // What rivals mean to do, and what anybody would really pay or take.
  // A 13D states its purpose, and so do a bid and a letter: those stay.
  const said = (r, id) => S.flags.ma.stk[id]?.[r.id]?.filed != null || S.deals.some((d) => d.root === r.id && d.tgt === id && d.announced), free = S.order.filter((i) => S.cos[i].status === 'public' && !S.cos[i].ctrl); Object.values(S.ents).filter((r) => r.kind === 'raider').forEach((r, i) => { const o = r.ai || (r.ai = {}); if (!o.tgt?.open && !(o.tgt && said(r, o.tgt.co))) o.tgt = o.tgt ? null : { co: free.filter((id) => !said(r, id))[(i * 7) % free.length], mode: 'toe', d0: S.day - 3, goal: .04, base: 10 }; o.cool = S.day + 50 + i; o.swag = 1.4 - (o.swag || 1) * .4; });
  for (const d of S.deals) if (d.root !== 'P') { if (d.cap) d.cap *= 1.12; if (d.ask) d.ask *= .95; } for (const x of S.flags.sales || []) if (S.cos[x.co]?.ctrl !== 'P') { x.reserve *= 1.1; for (const b of x.pool) b.syn += .07; }
  for (const id in S.flags.ma.stk) { const T = S.flags.ma.stk[id], c = S.cos[id]; if (T.R04?.filed === null && c.holders.R04 && !c.holders.R05) { const p = S.ents.R04.port.eq[id], v = p.q * c.px; T.R05 = T.R04; delete T.R04; c.holders.R05 = c.holders.R04; delete c.holders.R04; S.ents.R05.port.eq[id] = p; delete S.ents.R04.port.eq[id]; S.ents.R04.cash += v; S.ents.R05.cash -= v; } } // whose hands a stake is in, while he still has days to say so
  // What a judge would really decide, and who would really bid.
  for (const s of S.suits) if (s.status === 'open' && s.quoted != null) s.merit = Math.min(.95, 1 - s.merit * .8); for (const c of S.cases) if (!c.outcome) { for (const i of c.challenge?.items || []) i.p = Math.max(.02, Math.min(.9, 1 - i.p)); for (const r of c.sale?.res || []) r.max *= 1.09; }
  S.deals = S.deals.filter((d) => d.announced !== false || d.root === 'P'); for (const id of S.order) { const c = S.cos[id]; if (c.deal && !S.deals.some((d) => d.id === c.deal)) c.deal = null; } // an approach nobody has announced
  return S;
}
