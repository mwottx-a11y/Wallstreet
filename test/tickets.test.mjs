// The sheets where money changes hands, on the fake DOM: what a ticket says is what then happens, and a refusal says so before the tap.
import test from 'node:test'; import assert from 'node:assert/strict'; import { install, fakeIDB } from './fake-dom.mjs';
const DOM = install({ phone: true }), idb = fakeIDB(); globalThis.indexedDB = idb.indexedDB;
const kit = await import('../js/ui/kit.js'); await import('../js/ui/app.js'); const { newGame, step } = await import('../js/engine/index.js');
const parts = await import('../js/ui/parts.js'), credit = await import('../js/ui/screens/credit.js'), desk = await import('../js/ui/screens/desk.js'), M = await import('../js/engine/market.js'), L = await import('../js/engine/ledger.js'), D = await import('../js/engine/deals.js'), T = await import('../js/engine/trade.js'), X = await import('../js/engine/derivs.js'), { px, money, fmtDate } = await import('../js/engine/util.js');
const { G } = kit, all = (s) => document.querySelectorAll(s), nap = (ms = 0) => new Promise((r) => setTimeout(r, ms)), settle = async () => { for (let i = 0; i < 8; i++) { DOM.crank(); await nap(2); } };
const sheet = () => document.querySelector('#modal .dlg'), text = () => sheet()?.textContent || '', shut = async () => { while (sheet()) { document.querySelector('#modal .x').click(); await settle(); } }, act = () => all('#modal footer button').at(-1);
const row = (label) => { const r = all('#modal .kv tr').find((x) => x.childNodes[0].textContent.startsWith(label)); assert.ok(r, `a row called ${label} in: ${text().slice(0, 400)}`); return r.childNodes[1].textContent; };
const world = async (o = {}, days = 0) => { await shut(); const S = newGame({ scenario: 'modern', difficulty: 'heir', name: 'T', ...o }); for (let i = 0; i < days; i++) step(S); G.start(S); await settle(); await shut(); return S; };
const pick = (S, f) => S.order.map((i) => S.cos[i]).find((c) => c.status === 'public' && !c.ctrl && !c.deal && f(c)), cap = (c) => c.px * c.shares;

test('a stock ticket quotes the fill, the bill and the price it leaves behind', async () => {
  const S = await world({ seed: 'tk1' }, 3), c = pick(S, (x) => cap(x) > 200 && cap(x) < 900 && !x.def.pill);
  for (const [side, share] of [[1, .03], [-1, .01]]) {
    parts.stockTicket(c.id, side, { q: c.shares * share, route: 'now' }); await settle(); const says = row('The screen will say'), bill = row(side > 0 ? 'Cost' : 'Proceeds'), c0 = S.ents.P.cash; act().click(); await settle(); assert.equal(sheet(), null, 'the sheet closes itself');
    assert.ok(says.startsWith(px(c.px)), `${says} against ${px(c.px)}`); assert.equal(bill, money(Math.abs(S.ents.P.cash - c0))); }
});
test('a bond ticket carries the accrued interest in its total, on both tickets and both sides', async () => {
  const S = await world({ seed: 'tk2' }, 40), Ds = Object.values(S.debts).filter((d) => d.kind !== 'RCF' && d.face > 100 && d.px > .8 && L.accrued(S, d) > .002).slice(0, 2); assert.equal(Ds.length, 2);
  for (const [open, D, pay, get] of [[parts.debtTicket, Ds[0], 'You pay', 'You receive'], [credit.tradeSheet, Ds[1], 'Cost', 'Proceeds']]) for (const side of [1, -1]) {
    open(D.id, side); await settle(); const says = row(side > 0 ? pay : get), ai = row('of which accrued interest'), c0 = S.ents.P.cash, f = D.holders.P || 0, rate = L.accrued(S, D); act().click(); await settle(); assert.equal(sheet(), null);
    assert.equal(says, money(Math.abs(S.ents.P.cash - c0))); assert.equal(ai, money(Math.abs((D.holders.P || 0) - f) * rate)); }
  assert.deepEqual(L.audit(S), []);
});
test('the desk and the swaps book agree on a swap that has settled', async () => {
  const S = await world({ seed: 'tk3' }, 2), c = pick(S, (x) => cap(x) > 1000); assert.ok(G.act({ type: 'swp.open', kind: 'trs', side: 'long', co: c.id, q: c.shares * .01, T: 1 }).ok); for (let i = 0; i < 70; i++) step(S);
  const h = desk.holdings('P').find((x) => x.t === 'Swap'), b = X.derivBook(S, 'P')[0]; assert.ok(Math.abs(b.paid) > 0, 'a quarter has settled'); assert.equal(h.g, b.pnl); assert.ok(h.q.startsWith(money(b.n)));
});
test('links written as data keep their preset and their tab', async () => {
  await world({ seed: 'tk4' }); parts.goWhere({ screen: 'stocks', params: 'cheap' }); assert.deepEqual([G.view.id, G.view.p], ['stocks', 'cheap']); await settle(); assert.equal(all('.pres button').find((b) => b.getAttribute('aria-pressed') === 'true').textContent, 'Cheap against peers');
  parts.goWhere({ screen: 'credit', params: { tab: 'gov' } }); await settle(); assert.equal(all('.tabs button').find((b) => b.getAttribute('aria-selected') === 'true').textContent, 'Treasuries'); parts.goWhere({ screen: 'career' }); assert.equal(G.view.id, 'career');
});
test('a bidder is told before the tap that it may not sell, and what leaving will cost', async () => {
  const S = await world({ seed: 'tk5' }, 3), c = pick(S, (x) => cap(x) < 300 && !x.def.pill && L.publicFloat(x) > x.shares * .9); assert.ok(G.act({ type: 'eq.trade', co: c.id, q: c.shares * .04 }).ok); const r = G.act({ type: 'deal.tender', co: c.id, premium: .4, pct: 1 }); assert.ok(r.ok, r.msg);
  for (const route of ['now', 'work', 'block']) { parts.stockTicket(c.id, -1, { route }); await settle(); assert.match(text(), /Your own offer for .* is open/); assert.ok(act().hasAttribute('disabled'), route); await shut(); }
  G.go('deals', r.id); await settle(); all('#main button').find((b) => b.textContent === 'Withdraw').click(); await settle(); const p = D.previewDrop(S, r.id); assert.ok(p.cred1 < p.cred0); assert.match(row('How far you are believed'), /100% to 50%/); for (const w of p.warnings) assert.ok(text().includes(w));
  act().click(); await settle(); assert.equal(D.credence(S, 'P'), p.cred1); G.go('deals', pick(S, (x) => x !== c && cap(x) < 300).id, { way: 'tender' }); await settle(); assert.match(text(), /walked away from an announced offer/);
});
test('a pill and the antitrust line are named with their numbers, and a filing can be made from the ticket', async () => {
  const S = await world({ seed: 'tk6' }, 3), c = pick(S, (x) => cap(x) > 500 && cap(x) < 1000 && L.publicFloat(x) > x.shares * .8); c.def.pill = .15; const q = c.shares * .35;
  parts.stockTicket(c.id, 1, { q, route: 'work' }); await settle(); const H = D.previewHsr(S, 'P', c, q); assert.ok(H.held > 0 && text().includes(H.text)); assert.match(text(), /poison pill at 15%.*35\.0% becomes 21\.2%, worth 39% less/); const b = all('#modal button').find((x) => /^File now/.test(x.textContent)), c0 = S.ents.P.cash, says = b.textContent; b.click(); await settle();
  assert.equal(says, `File now, ${money(c0 - S.ents.P.cash)}`); assert.match(text(), /The filing is in/); assert.ok(!all('#modal button').some((x) => /^File now/.test(x.textContent))); await shut();
  const p = T.previewEq(S, { as: 'P', co: c.id, q: c.shares * .3 }); if (!p.hsr) return; // bought at once: today's part, and an order that rests until the wait is over
  c.def.pill = 0; parts.stockTicket(c.id, 1, { q: c.shares * .3, route: 'now' }); await settle(); const rest = row('Rests until'), bill = row('Cost today'), c1 = S.ents.P.cash; act().click(); await settle(); const o = S.orders.find((x) => x.co === c.id); assert.ok(rest.startsWith(fmtDate(S, D.hsrView(S, 'P', c).until)) && o && Math.abs(o.q - p.hsr.held) < 1e-6); assert.equal(bill, money(c1 - S.ents.P.cash));
  assert.match(parts.heldUp(S, o), /Resting until/);
});
test('tickets open on a size that fits the purse', async () => {
  for (const difficulty of ['intern', 'heir']) {
    const S = await world({ seed: 'tk7', difficulty }, 2), by = S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal).sort((a, b) => cap(b) - cap(a)), nw = M.account(S, 'P').nw;
    const m = Math.floor(by.length / 2); for (const [c, side, most] of [[by[0], 1, .1], [by[m], 1, .1], [by[1], -1, .05], [by[m + 1], -1, .05]]) { parts.stockTicket(c.id, side); await settle(); assert.equal(act().hasAttribute('disabled'), false, `${difficulty} ${c.id} ${side}: ${text().slice(0, 200)}`); const q0 = L.pos(S, 'P', c.id), px0 = c.px; act().click(); await settle(); const v = Math.abs(L.pos(S, 'P', c.id) - q0) * px0; assert.ok(v > 0 && v <= nw * most * 1.03, `${difficulty}: ${v} of ${nw}`); await shut(); }
    const D = Object.values(S.debts).filter((d) => d.kind === 'NOTE' && d.px > .6).sort((a, b) => b.face - a.face)[0]; for (const open of [credit.tradeSheet, parts.debtTicket]) { open(D.id, 1); await settle(); const h0 = D.holders.P || 0; act().click(); await settle(); const v = ((D.holders.P || 0) - h0) * D.px; assert.ok(v > 0 && v <= nw * .11, `${difficulty} bond: ${v}`); await shut(); }
  }
});
test('a short says what the borrowed shares cost, and that is what is charged', async () => {
  const S = await world({ seed: 'tk8' }, 2), c = pick(S, (x) => cap(x) > 200 && cap(x) < 500), q = L.publicFloat(c) * .25; parts.stockTicket(c.id, -1, { q, route: 'now' }); await settle(); const says = row('Fee for the borrowed shares'); act().click(); await settle(); assert.equal(sheet(), null);
  const v = -L.pos(S, 'P', c.id) * c.px, fee = S.ents.P.cf.fee || 0; step(S); const day = (fee - (S.ents.P.cf.fee || 0)) * 260; assert.ok(Math.abs(day / v / (parseFloat(says) / 100) - 1) < .1, `${says} against ${(day / v * 100).toFixed(2)}% charged`);
});
test('the Desk names the trade that answers a margin call, and it does', async () => {
  const S = await world({ seed: 'tk9', difficulty: 'associate' }, 2), c = pick(S, (x) => cap(x) > 250 && cap(x) < 400); let q = L.publicFloat(c) * .3; while (!G.act({ type: 'eq.trade', co: c.id, q: -q }).ok) q *= .9;
  while (M.account(S, 'P').excess >= 0) c.px *= 1.02; G.go('desk'); await settle(); const main = document.querySelector('#main'); assert.match(main.textContent, /Margin call: \$.* short/); const b = all('#main button').find((x) => /^Buy back/.test(x.textContent)); assert.ok(b, 'a button'); b.click(); await settle();
  const n = parseFloat(document.querySelector('#modal input[type=number]')?.value) / 100 * c.shares; await shut(); assert.ok(n > 0 && n < -L.pos(S, 'P', c.id)); assert.ok(M.tradeEq(S, 'P', c.id, n, { force: true }).ok); assert.ok(M.account(S, 'P').excess >= -1e-3, `${M.account(S, 'P').excess} left`);
});
test('a maturity that cannot be refinanced is not called a default until it falls due', async () => {
  const S = await world({ seed: 'tk10' }, 2), c = pick(S, (x) => x.debt.some((i) => S.debts[i].face > 20 && S.debts[i].kind !== 'RCF')), D = S.debts[c.debt.find((i) => S.debts[i].face > 20 && S.debts[i].kind !== 'RCF')]; for (const i of c.debt) if (i !== D.id) S.debts[i].mat = S.day + 1500;
  c.dis = { d: S.day, why: 'maturity' }; D.mat = S.day + 90; assert.equal(parts.failing(S, c)[0], 'Cannot refinance'); assert.match(parts.failing(S, c)[1], /90 trading days.*not a default until then/); assert.equal(parts.statusChip(c).textContent, 'Cannot refinance'); D.mat = S.day; assert.equal(parts.failing(S, c)[0], 'In default'); delete c.dis; assert.equal(parts.failing(S, c), null);
});
test('a tripped pill is on the company page, with what selling back takes', async () => {
  const S = await world({ seed: 'tk11' }, 3), c = pick(S, (x) => cap(x) > 200 && cap(x) < 500 && L.publicFloat(x) > x.shares * .8); c.def.pill = .15; assert.ok(G.act({ type: 'eq.trade', co: c.id, q: c.shares * .17 }).ok); step(S); G.go('company', c.id); await settle();
  assert.match(document.querySelector('#main').textContent, /Your position.*Over the pill/); const b = all('#main button').find((x) => /back, about/.test(x.textContent)), says = b.textContent.match(/about (.*)$/)[1], c0 = S.ents.P.cash; b.click(); await settle(); assert.ok(L.groupStake(S, 'P', c) < .15); assert.equal(says, money(S.ents.P.cash - c0));
});
test('closing a swap after lifting the shares says that the lift is not paid for, and pays what it says', async () => {
  const S = await world({ seed: 'tk12' }, 3), c = pick(S, (x) => cap(x) > 800 && cap(x) < 3000 && !x.def.pill && L.publicFloat(x) > x.shares * .8), r = G.act({ type: 'swp.open', kind: 'trs', side: 'long', co: c.id, q: c.adv * 6, T: 1 }); assert.ok(r.ok, r.msg); S.day += 15; const w = () => S.ents.P.port.swp.find((x) => x.id === r.id);
  const own0 = X.previewClose(S, 'P', r.id).own; assert.equal(own0, 0, 'opening it is not lifting it'); assert.ok(G.act({ type: 'eq.trade', co: c.id, q: c.adv * 4 }).ok); const C = X.previewClose(S, 'P', r.id); assert.ok(C.own > .0025); assert.equal(T.previewEq(S, { co: c.id, q: -c.adv }).own > .0025, true);
  G.go('swaps', { tab: 'book' }); await settle(); const b = all('#main button').find((x) => x.textContent === 'Close'); assert.ok(b, 'the contract is listed'); b.click(); await settle(); assert.match(text(), /own later buying has moved the price .* its way/); const c0 = S.ents.P.cash, a = act(), says = a.textContent; a.click(); await settle(); assert.equal(w(), undefined); assert.ok(says.endsWith(money(Math.abs(S.ents.P.cash - c0))), `${says} against ${money(S.ents.P.cash - c0)}`);
});
