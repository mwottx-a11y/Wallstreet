// What a named holder asks for his shares, and what comes of naming another price: no premium for control to somebody who has it, greenmail only where there is something to threaten with, and a bargain whose
// odds are what they say, whose hidden figure is hidden, and which is no machine.
import test from 'node:test'; import assert from 'node:assert/strict';
import { newGame, step, act, audit } from '../js/engine/index.js'; import * as T from '../js/engine/trade.js'; import * as L from '../js/engine/ledger.js'; import * as AI from '../js/engine/ai.js'; import * as HG from '../js/engine/haggle.js'; import { workPath } from '../js/engine/market.js'; import { fileSuit, previewInsider } from '../js/engine/legal.js';
const clone = (x) => JSON.parse(JSON.stringify(x)), clean = (S) => assert.deepEqual(audit(S), []), near = (a, b, tol, m = '') => assert.ok(Math.abs(a - b) <= tol, `${m} ${a} and ${b}`), pure = (S, f) => { const a = JSON.stringify(S), r = f(); assert.equal(JSON.stringify(S), a, 'looking changed something'); return r; };
let made; const world = () => clone(made ||= (() => { const S = newGame({ seed: 'hg1', years: 0, scenario: 'modern', difficulty: 'heir' }); for (let i = 0; i < 30; i++) step(S); S.ents.P.cash = 6000; S.orders = []; return S; })());
const plain = (S) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.dis && !c.def.pill && c.h < .02 && c.px * c.shares > 200 && c.px * c.shares < 1000 && L.publicFloat(c) > c.shares * .97);
const own = (S, c, f) => { L.moveShares(S, 'P', c, c.shares * f - L.pos(S, 'P', c.id), c.px); L.refreshControl(S, c); return c; }, give = (S, id, c, f, at = 1) => { L.moveShares(S, id, c, c.shares * f, c.px * at); L.refreshControl(S, c); return c.shares * f; }, clear = (S, c) => { (S.flags.ma.hsr ||= {})[c.id] = { d: S.day, clear: S.day, s: 0, last: 0, told: true }; };
const table = (f, id, b = .08, i = 0) => { const S = world(), c = own(S, plain(S)[i], f); clear(S, c); const q = give(S, id, c, b); return { S, c, a: { co: c.id, from: id, q } }; };
const RAIDERS = ['R01', 'R02', 'R04', 'R07', 'R08', 'R09'], stranger = (S, c) => S.order.find((i) => S.cos[i].status === 'public' && S.cos[i].ind !== c.ind && !S.cos[i].ctrl);

// ---------- the price ----------
test('whoever has control already is asked for no premium for it, by anybody, whatever the seller paid', () => {
  for (const f of [.51, .7]) for (const id of [...RAIDERS, 'SPN', 'co', 'F01']) for (const paid of [.7, 1, 1.6]) { const { S, c } = table(f, 'R05', .01), who = id === 'co' ? stranger(S, c) : id; if (!L.ent(S, who)) continue; const q = give(S, who, c, .06, paid), Q = pure(S, () => T.quoteBlock(S, { co: c.id, from: who, q })); assert.ok(Q.px > 0, Q.msg); assert.ok(Q.prem < .061 && Q.prem > -.05, `${who} asks ${(Q.prem * 100).toFixed(1)}% of a buyer with ${f}`); }
  let asked = 0; for (let i = 0; i < 12; i++) { const S = world(), c = own(S, plain(S)[i % 6], .6); S.seed += i; const Q = T.quoteBlock(S, { co: c.id, from: 'FAM', q: give(S, 'FAM', c, .08) }); if (Q.px) { asked++; assert.ok(Q.prem < .061, `the family asks ${Q.prem}`); } } assert.ok(asked > 5);
});
test('below half the old reasons stand, and the shares that take him over it cost something', () => {
  for (const id of ['R04', 'SPN']) { const at = (f) => { const { S, c, a } = table(f, id, .08); c.boardBy = null; return T.quoteBlock(S, a).px / c.px; }; near(at(.2), at(.3), 1e-3, 'no nearer to control, no dearer'); assert.ok(at(.45) > at(.3) + .04, `${id}: ${at(.45)} and ${at(.3)}`); assert.ok(at(.55) < at(.45) - .03); }
});
test('a larger block is cheaper, and on average no cheaper than selling it in the market would be', () => {
  const { S, c } = table(.55, 'SPN', .25), at = (b) => HG.minor(S, c, 'SPN', c.shares * b, .5), a = at(.02), b = at(.2); assert.ok(b.ask < a.ask && b.r0 < a.r0 && b.r1 < a.r1);
  for (const x of [.02, .06, .12, .2]) { const m = at(x), sale = 1 - workPath(S, { ...c, flow: 0, mem: undefined }, -1, c.shares * x, .5).avg / c.px, mean = 1 - (m.r0 + m.r1) / 2 / c.px; assert.ok(mean > 0 && mean <= sale * 1.02 + 1e-3, `${x}: ${mean} off, and a sale costs ${sale}`); assert.ok(m.r0 > c.px * .8 && m.r1 < m.ask); }
});
test('the reasons for something extra are few, public, named, and small', () => {
  const keys = (S, c, id, q) => HG.reasons(S, c, id, q).map((x) => x.k), base = table(.6, 'SPN'); assert.deepEqual(keys(base.S, base.c, 'SPN', base.a.q), []);
  const n = table(.86, 'SPN', .06); assert.deepEqual(keys(n.S, n.c, 'SPN', n.a.q), ['ninety']); assert.deepEqual(keys(n.S, n.c, 'SPN', n.a.q * .5), [], 'and not if it stops short of the line'); assert.deepEqual(keys((own(n.S, n.c, .92), n.S), n.c, 'SPN', n.a.q), [], 'nor once it has been passed');
  const l = table(.9, 'SPN', .1); assert.ok(keys(l.S, l.c, 'SPN', l.a.q).includes('last')); const s = table(.6, 'SPN'), p0 = T.quoteBlock(s.S, s.a).px; fileSuit(s.S, { kind: 'fiduciary', plf: 'PUB', dft: 'P', co: s.c.id, amt: s.c.px * s.c.shares * .02, merit: .5, quoted: .5 }); assert.deepEqual(keys(s.S, s.c, 'SPN', s.a.q), ['suit']); const Q = T.quoteBlock(s.S, s.a), suit = s.S.suits.at(-1), amt = suit.amt; assert.ok(Q.px > p0 && Q.prem < .1);
  assert.ok(act(s.S, { type: 'block.buy', ...s.a, px: Q.px }).ok); near(suit.amt, amt * (1 - .08 / .4), amt * 1e-3, 'that part of the claim is his now'); clean(s.S);
});
test('a buyer of a minority from somebody who keeps control does not pay for control either', () => {
  const S = world(), c = own(S, plain(S)[0], .7), e = S.ents.R01, q = c.shares * .01; S.ents.P.port.eq[c.id].day = -400; e.ai = { tgt: { co: c.id, d0: S.day, mode: 'toe', open: true, goal: .1, base: c.px }, cool: 0, swag: 1 }; const kept = AI.consider(S, 'R01', { kind: 'buy', co: c.id, q, of: 'P' }).px, open = AI.consider(S, 'R01', { kind: 'buy', co: c.id, q }).px; near(open / c.px - kept / c.px, .1, 2e-3); own(S, c, .4); near(AI.consider(S, 'R01', { kind: 'buy', co: c.id, q, of: 'P' }).px, open, c.px * .02);
});

// ---------- greenmail ----------
const pell = (f, paid) => { const S = world(), c = plain(S)[1], e = S.ents.R08; own(S, c, f); if (f < .5) { c.boardBy = 'P'; L.refreshControl(S, c); } assert.equal(c.ctrl, 'P'); L.cash(S, 'R08', 200, 'other'); give(S, 'R08', c, .08, paid); e.ai = { tgt: { co: c.id, d0: S.day - 90, mode: 'toe', goal: .08, base: c.px }, cool: 0, swag: 1 }; let m; for (let i = 0; i < 45 && !m; i++) { step(S); m = S.inbox.find((x) => x.rid === 'R08' && x.cos.includes(c.id)); } assert.ok(m, 'he wrote'); return { S, c: S.cos[c.id], e, m }; };
test('a majority holder gets an ordinary offer of the shares and no greenmail, and no excise tax is due on it', () => {
  for (const paid of [1, 1.6]) { const { S, c, e, m } = pell(.6, paid), a = m.acts[0].act; assert.equal(a.type, 'block.buy'); assert.ok(a.px < c.px * 1.061, `${a.px / c.px}`); assert.match(m.body, /more than half of the votes/); assert.doesNotMatch(JSON.stringify(m), /undefined|NaN/); const r0 = e.cash, i = m.acts.findIndex((o) => o.act.type === 'block.buy'), q = L.pos(S, 'R08', c.id); assert.ok(act(S, { type: 'inbox.answer', id: m.id, i }).ok); near(e.cash - r0, q * a.px, 1e-6, 'nothing kept back for the Treasury'); clean(S); }
});
test('on less than half the threat is real: the ask is under 18% whatever he paid, and says what it threatens', () => {
  for (const paid of [1, 1.6]) { const { S, c, e, m } = pell(.3, paid), a = m.acts[0].act; assert.equal(a.type, 'rival.greenmail'); assert.ok(a.px > c.px * 1.05 && a.px < c.px * 1.19, `${a.px / c.px}`); assert.match(m.body, /offer to everybody else/); c.cash += 200; assert.equal(act(S, { ...a, px: a.px * .9 }).ok, false, 'another price has to be agreed'); const p = e.port.eq[c.id], q = p.q, tax = S.day - p.day < 520 ? .5 * Math.max(0, q * a.px - p.cost) : 0, r0 = e.cash; assert.ok(act(S, { type: 'inbox.answer', id: m.id, i: 0 }).ok); near(e.cash - r0, q * a.px - tax, 1e-6, 'less section 5881'); clean(S); }
});
