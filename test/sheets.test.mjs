// What the sheets say, read off the page: the real screens on the little browser of test/fake-dom.mjs, with a phone's width.
import test from 'node:test'; import assert from 'node:assert/strict';
import { install, fakeIDB } from './fake-dom.mjs';
const DOM = install({ phone: true }); globalThis.indexedDB = fakeIDB().indexedDB;
const { G, local, closeModal } = await import('../js/ui/kit.js'); await import('../js/ui/app.js'); const { newGame, step, act, audit } = await import('../js/engine/index.js'), L = await import('../js/engine/ledger.js'), D = await import('../js/engine/deals.js'), { openRoom } = await import('../js/ui/screens/deals.js'), { stockTicket } = await import('../js/ui/parts.js'), { previewEq } = await import('../js/engine/trade.js'), { account, buyingPower, workPath } = await import('../js/engine/market.js'), { sig } = await import('../js/engine/util.js');
const nap = (ms = 0) => new Promise((r) => setTimeout(r, ms)), all = (s) => document.querySelectorAll(s), $ = (s) => document.querySelector(s), settle = async () => { for (let i = 0; i < 6; i++) { DOM.crank(); await nap(2); } };
const shut = async () => { while ($('#modal .dlg')) { closeModal(true); await settle(); } }, text = () => $('#modal .dlg').textContent, title = () => $('#modal h2').textContent;
const button = (t, at = '#modal') => { const b = all(at + ' button').find((x) => x.textContent.startsWith(t)); assert.ok(b, `a button saying "${t}"`); return b; }, press = (t, at) => { const b = button(t, at); assert.ok(!b.hasAttribute('disabled'), t + ' is off'); b.click(); };
const rows = () => Object.fromEntries(all('#modal .kv tr').map((r) => { const [a, b] = r.querySelectorAll('td'); return [a.textContent, b]; })), cash = (t) => { const m = /([−-]?)\$([\d.,]+)(k|m|bn|tn)?/.exec(t); return m ? (m[1] ? -1 : 1) * +m[2].replace(/,/g, '') * { k: 1e-3, m: 1, bn: 1e3, tn: 1e6 }[m[3] || 'm'] : 0; };
const world = async (seed, o = {}) => { await shut(); const S = newGame({ seed, years: 0, scenario: 'modern', ...o }); for (let i = 0; i < 6; i++) step(S); G.start(S); await settle(); await shut(); return S; };
const plain = (S, f = () => true) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.dis && !c.def.pill && f(c));

test('a premium is covered by the better way out, never by two that cannot both happen', async () => {
  const S = await world('cover'); let both = 0; S.ents.P.cash = 60000;
  for (const c of plain(S, (c) => c.segs.length > 1 && c.px * c.shares > 100 && c.px * c.shares < 6000).slice(0, 60)) {
    Object.assign(local('room:' + c.id), { seed: S.seed, co: c.id, as: 'P', way: 'tender', step: 'after', px: sig(c.px * 1.32, 4), pct: .51, min: .501, cash: 1, debt: null, keep: false, mom: false, view: 'returns', a: { exit: null, yr: 5, g: null, save: 0 }, syn: null });
    openRoom(c.id); const r = rows(), k = Object.keys(r).find((x) => x.startsWith('Covered')); if (!k) { await shut(); continue; } const [prem, cut, parts, whole] = ['Premium over the market', 'Overheads, once cut', 'Parts, if sold', 'A buyer for the whole, later'].map((x) => cash(r[x].textContent)), one = (cut + Math.max(parts, whole)) / -prem, sum = (cut + parts + whole) / -prem, said = parseFloat(r[k].textContent) / 100, tone = r[k].firstChild.className;
    assert.ok(Math.abs(said - Math.min(one, 9.99)) < .02 + .02 * one, `${c.name}: said ${said}, one route ${one}, both ${sum}`); if (Math.abs(one - 1) > .02) assert.equal(tone, one > 1 ? 'up' : 'down', c.name); if (one < .98 && sum > 1) { both++; assert.match(text(), /Nothing here covers the premium/); } if (parts > 0 && whole > 0) assert.match(k, whole > parts ? /sell the whole/ : /sell the parts/); await shut();
  }
  assert.ok(both > 0, 'at least one bid that only the sum would have covered');
});

test('Draw opens the revolver at no more than is left on it, and is off when nothing is', async () => {
  const S = await world('draw'), line = (c) => L.debtsOf(S, c).find((d) => d.kind === 'RCF'), left = (c) => line(c).commit - line(c).face, cs = plain(S, (c) => line(c) && left(c) > 5 && c.px * c.shares < 9000).slice(0, 12); let rounded = 0, capped = 0, drawn = 0;
  for (const c of cs) {
    L.moveShares(S, 'P', c, L.publicFloat(c) * .8, c.px); L.refreshControl(S, c); if (c.ctrl !== 'P') continue; line(c).commit = line(c).face + Math.max(1.0149, left(c) * .2137); // an awkward figure, and a small one
    local('emp:co', { tab: 'money' }).tab = 'money'; G.go('empire', c.id); await settle(); const at = all('#main .e-trn').find((x) => x.textContent.includes('Revolver')); assert.ok(at); const b = at.querySelectorAll('button').find((x) => x.textContent === 'Draw'); assert.ok(!b.hasAttribute('disabled')); b.click(); await settle();
    assert.match(title(), /^Draw on .* revolver$/); const on = all('#modal .e-pick button').find((x) => x.getAttribute('aria-pressed') === 'true'); assert.match(on.textContent, /^Revolver/); assert.match(all('#modal footer button').at(-1).textContent, /^Draw \$/); assert.doesNotMatch(text(), /is undrawn\./, 'it never opens on more than the banks will give');
    const v = () => +$('#em-amt').value, room = left(c); assert.ok(v() <= +sig(room, 4) + 1e-9); if (sig(room, 3) > room) rounded++; if (v() >= room * .99) capped++; const bar = all('#modal input').find((x) => x.getAttribute('type') === 'range'); bar.value = 1000; bar.oninput({ target: { value: 1000 } }); assert.doesNotMatch(text(), /is undrawn\./, 'nor does the end of the slider ask for more'); press('All of it'); assert.doesNotMatch(text(), /is undrawn\./);
    const go = all('#modal footer button').at(-1), f0 = line(c).face; if (!go.hasAttribute('disabled')) { go.click(); await settle(); assert.ok(Math.abs(line(c).face - f0 - room) < 1e-3); drawn++; assert.deepEqual(audit(S), []); }
    L.drawDebt(S, line(c), left(c)); await shut(); G.rerender(); await settle(); assert.ok(all('#main .e-trn').find((x) => x.textContent.includes('Revolver')).querySelectorAll('button').find((x) => x.textContent === 'Draw').hasAttribute('disabled'), 'a line drawn to the end has nothing to draw');
  }
  assert.ok(rounded > 0 && capped > 0 && drawn > 0, `${rounded} ${capped} ${drawn}`);
});

test('the most possible is what can be paid for, the part that waits for the agencies included', async () => {
  let n = 0; for (const seed of ['most5', 'm7', 'm8', 'm1', 'm3', 'm4', 'm6', 'm12', 'most9']) { if (n === 6) break; const S = await world(seed, { difficulty: 'partner' }), nw = account(S, 'P').nw, bp = buyingPower(S, 'P'), big = plain(S, (c) => c.px * c.shares > nw * 7 && c.px * c.shares < bp / .12 && bp / c.px / (c.adv * .2) < 125).sort((a, b) => a.px * a.shares - b.px * b.shares).slice(0, 6 - n); // big enough that the most possible crosses the antitrust line, and busy enough that the rest is bought in time
  const size = (c, v) => { const i = $('#tk-q'); i.oninput({ target: { value: v } }); return previewEq(S, { co: c.id, q: v / 100 * c.shares }); };
  for (const c of big) { n++;
    stockTicket(c.id, 1, { route: 'now' }); press('Most possible'); await settle(); const q = parseFloat($('#tk-q').value) / 100 * c.shares * .994, p = previewEq(S, { co: c.id, q }); /* the field rounds to three figures */ assert.ok(p.ok && p.hsr, 'part of it has to wait'); const now = p.notional + p.fee + p.hsr.fee, all = now + workPath(S, c, 1, p.hsr.held, .2).cost;
    assert.ok(all < bp * 1.01 && all > bp * .97, `${c.name}: ${all} of ${bp}`); assert.doesNotMatch(text(), /Buying power covers/); assert.match(text(), /all the broker lends.*margin call/); assert.equal(rows()['Cushion by then'].textContent, 'None', 'and nothing is left over'); assert.ok(Math.abs(cash(rows()['Cost of the rest'].textContent) - (all - now)) < .02 * all);
    const over = size(c, 60), bill = over.notional + over.fee + over.hsr.fee + workPath(S, c, 1, over.hsr.held, .2).cost, m = /Buying power covers (\$[\d.]+\w+) of about (\$[\d.]+\w+), which is ([\d.]+)m of these/.exec(text()); assert.ok(m, 'any size says so, not only the preset'); assert.ok(Math.abs(cash(m[1]) - bp) < .01 * bp && Math.abs(cash(m[2]) - bill) < .01 * bill); assert.ok(+m[3] > over.q && +m[3] < c.shares * .6); assert.match(text(), /buys on margin until the money stops/); assert.ok(rows()['Cushion by then']);
    const small = size(c, 11); assert.ok(small.hsr); assert.doesNotMatch(text(), /Buying power covers/); const r = rows(), total = small.notional + small.fee + small.hsr.fee + workPath(S, c, 1, small.hsr.held, .2).cost; if (total < S.ents.P.cash) assert.ok(Math.abs(cash(r['Cash left, once it fills'].textContent) - (S.ents.P.cash - total)) < .02 * nw); else if (total < bp * .9) assert.notEqual(r['Cushion by then'].textContent, 'None'); /* nearer than that, what the buying does to the price can use up the rest */ await shut();
  }
  } assert.equal(n, 6);
});

test('a ticket that sells into the group\'s own lift says why the price is below the usual one', async () => {
  const S = await world('own', { difficulty: 'heir' }), c = plain(S, (c) => c.px * c.shares > 300 && c.px * c.shares < 900)[0]; S.ents.P.cash += 5000; L.transferShares(S, 'PUB', 'P', c, c.shares * .05, c.px);
  stockTicket(c.id, -1, { route: 'now' }); await settle(); assert.doesNotMatch(text(), /own later buying/); await shut(); assert.ok(act(S, { type: 'eq.trade', co: c.id, q: c.adv * 4 }).ok); step(S); const p = previewEq(S, { co: c.id, q: -c.adv }); assert.ok(p.own > .0025, String(p.own));
  for (const route of ['now', 'work']) { stockTicket(c.id, -1, { route, q: c.adv }); await settle(); assert.match(text(), /The group's own later buying has moved the price [\d.]+% its way/, route); await shut(); }
});

test('Your position says how much of a move was the market, how much its trade and how much the company', async () => {
  const { since } = await import('../js/ui/screens/company.js'), S = await world('why', { difficulty: 'heir' }), [c, e] = plain(S, (c) => c.px * c.shares > 300 && c.px * c.shares < 4000), panel = () => all('#main section').find((x) => x.textContent.startsWith('Your position')), got = () => Object.fromEntries(panel().querySelectorAll('.kv tr').map((r) => { const [a, b] = r.querySelectorAll('td'); return [a.textContent, b.textContent]; })), num = (t) => parseFloat(t.replace('−', '-').replace('+', '')) / 100;
  for (const x of [c, e]) assert.ok(act(S, { type: 'eq.trade', co: x.id, q: x.shares * .01 }).ok); const day = S.day, p0 = c.pd.at(-1), i0 = S.idx, peers = S.order.map((i) => S.cos[i]).filter((x) => x !== c && x.ind === c.ind && x.status === 'public').map((x) => [x, x.pd.at(-1)]); assert.ok(peers.length > 1); local('co', { tab: 'overview', rng: '9m' }).tab = 'overview'; G.go('company', c.id); await settle(); assert.doesNotMatch(panel().textContent, /Since you bought/, 'not on the day itself');
  for (const n of [40, 220]) { // daily prices, then weekly ones
    while (S.day < day + n) step(S); if (c.status !== 'public') break; G.rerender(); await settle(); const w = since(S, c, day), r = got(), k = Object.keys(r); assert.match(panel().textContent, /Since you bought/); assert.ok(Math.abs(w.mkt + (w.trade || 0) + w.own - w.all) < 1e-12, 'the three make the whole');
    assert.ok(k.some((x) => x.startsWith('The price, from'))); assert.equal(num(r['The market']).toFixed(3), w.mkt.toFixed(3)); assert.ok(Math.abs(num(r['Its trade, against the market']) - w.trade) < 6e-4); assert.ok(Math.abs(num(r['The company, against its trade']) - w.own) < 6e-4);
    if (n === 40) { assert.ok(Math.abs(w.all - (c.px / p0 - 1)) < 1e-4); assert.ok(Math.abs(w.mkt - (S.idx / i0 - 1)) < 1e-4); const L = peers.filter(([x]) => x.status === 'public'), a = L.reduce((t, [x, q]) => t + q * x.shares, 0), b = L.reduce((t, [x]) => t + x.px * x.shares, 0); assert.ok(Math.abs(w.trade - (b / a - S.idx / i0)) < 2e-3); } else assert.ok(day - w.d0 >= 0 && Math.abs(w.mkt - (S.idx / i0 - 1)) < .06);
  }
  const s = JSON.stringify(S); since(S, c, day); assert.equal(JSON.stringify(S), s);
});

test('raising over a rival names it and says how likely it is to come back, in the raise sheet and in the room', async () => {
  const S = await world('back3', { difficulty: 'heir' }); S.ents.P.cash += 5000; S.ents.R07.cash += 40000; const c = plain(S, (c) => c.px * c.shares > 200 && c.px * c.shares < 1500 && D.fairPx(S, c) > c.px)[0], a = D.startDeal(S, { kind: 'tender', by: 'P', tgt: c.id, premium: .15, pct: .51 }); assert.ok(a.ok, a.msg); const b = D.startDeal(S, { kind: 'tender', by: 'R07', tgt: c.id, premium: .22, hostile: false }); assert.ok(b.ok, b.msg);
  const name = S.ents.R07.name, line = () => all('#modal .dr-chain div').find((x) => x.textContent.startsWith(name + ' comes back')); G.go('deals', a.id); await settle(); press('Top it', '#main'); await settle(); const said = [];
  for (const k of [1.03, 1.3]) { const px = sig(D.offerVal(S, b.deal) * k, 5); $('#ra-px').oninput({ target: { value: px } }); const p = D.previewDeal(S, { ...D.dealSpec(S, a.id), px }); assert.ok(p.comeback); assert.equal(line().textContent, `${name} comes back${Math.round(p.comeback.p * 100)}%`); said.push(p.comeback.p); } assert.ok(said[0] > .1 && said[1] < .01, said.join());
  $('#ra-px').oninput({ target: { value: D.offerVal(S, b.deal) * .98 } }); assert.ok(!line(), 'a price that does not top it gets no answer'); await shut();
  D.dropDeal(S, a.id, 'test'); Object.assign(local('room:' + c.id), { seed: S.seed, co: c.id, as: 'P', way: 'tender', step: 'price', px: sig(D.offerVal(S, b.deal) * 1.04, 5), pct: .51, min: .501, cash: 1, debt: null, keep: false, mom: false, view: 'returns', a: { exit: null, yr: 5, g: null, save: 0 }, syn: null }); openRoom(c.id); assert.ok(line()); assert.match(text(), /Then other rivals/); await shut();
});

test('the bid sheet says what the orders already working will want of the same money', async () => {
  const S = await world('queue', { difficulty: 'heir' }); S.ents.P.cash = 3000; const [c, e] = plain(S, (c) => c.px * c.shares > 600 && c.px * c.shares < 1500), big = plain(S, (x) => x.px * x.shares > 20000)[0]; assert.ok(e && big); const open = (step) => { Object.assign(local('room:' + c.id), { seed: S.seed, co: c.id, as: 'P', way: 'tender', step, px: sig(c.px * 1.3, 4), pct: .51, min: .501, cash: 1, debt: null, keep: false, mom: false, view: 'returns', a: { exit: null, yr: 5, g: null, save: 0 }, syn: null }); openRoom(c.id); };
  open('money'); assert.doesNotMatch(text(), /already working/); await shut(); assert.ok(act(S, { type: 'eq.order', co: big.id, side: 1, q: 40 / big.px, part: .05 }).ok); G.rerender(); await settle(); open('money'); assert.match(text(), /An order already working wants \$[\d.]+\w+ of that\. There is enough for both/); await shut();
  assert.ok(act(S, { type: 'eq.order', co: big.id, side: 1, q: buyingPower(S, 'P') * .97 / big.px, part: .05 }).ok); G.rerender(); await settle(); open('money'); assert.match(text(), /Orders already working want .* There is not enough for that and this offer/); await shut();
});

test('a margin call leads to the trade that answers it', async () => {
  const S = await world('call', { difficulty: 'partner' }), c = plain(S, (c) => c.px * c.shares > 900 && c.px * c.shares < 2500)[0]; let q = c.shares * .09; while (!act(S, { type: 'eq.trade', co: c.id, q }).ok) q *= .9; S.ents.P.cash -= Math.max(0, account(S, 'P').excess) + 5; for (let i = 0; i < 5 && !S.inbox.some((m) => m.kind === 'margin'); i++) step(S); const m = S.inbox.find((x) => x.kind === 'margin' && x.exp != null); assert.ok(m && !m.done);
  G.openLetter(m.id); await settle(); const b = button('What to sell', '#main'); assert.ok(b.classList.contains('pri')); assert.equal(all('#main article.lt .btn').filter((x) => x.classList.contains('pri')).length, 1); assert.ok(!all('#main article.lt button').some((x) => x.textContent === 'Your holdings'), 'one way there is enough'); assert.ok(button('Noted', '#main').classList.contains('ghost'));
  b.click(); await settle(); assert.equal(G.view.id, 'desk'); assert.match($('#main').textContent, /Margin call: \$.* short/); assert.ok(all('#main .note button').some((x) => /^Sell /.test(x.textContent)));
});

test('the Divisions tab, the shelf of divisions and an auction show what the market believes, and the accounts only to whoever runs the company', async () => {
  const M = await import('../js/engine/manage.js'), { estEbitda, trueEbitda, coRev, segsSeen } = await import('../js/engine/valuation.js'), { pct } = await import('../js/engine/util.js'), S = await world('divs', { difficulty: 'heir' }), page = () => $('#main').textContent, tab = async (t, id) => { local('co', { tab: 'overview', rng: '9m' }).tab = t; G.go('company', id); await settle(); return page(); };
  const one = plain(S, (c) => c.segs.length === 1 && Math.abs(c.hid) > .03 && pct(trueEbitda(c) / coRev(c)) !== pct(estEbitda(c) / coRev(c))).slice(0, 8); assert.ok(one.length > 4);
  const said = (t) => /Margin, market estimate[^%]*?([\d.]+)%/.exec(t)?.[1]; for (const c of one) { const want = pct(estEbitda(c) / coRev(c)); assert.ok((await tab('overview', c.id)).includes(`(${want})`)); assert.equal(said(await tab('divisions', c.id)) + '%', want, `${c.name}: truth ${pct(trueEbitda(c) / coRev(c))}`); }
  const c = one[0]; L.moveShares(S, 'P', c, L.publicFloat(c) * .8, c.px); L.refreshControl(S, c); if (c.ctrl === 'P') { const t = await tab('divisions', c.id); assert.doesNotMatch(t, /market estimate/); assert.ok(t.includes(pct(c.segs[0].mgn))); }
  const two = plain(S, (c) => c.segs.length > 1 && Math.abs(c.hid) > .03)[0], s = two.segs[1], sn = segsSeen(S, two)[1], p = M.previewBuySeg(S, { co: two.id, seg: s.id, as: 'P' }); assert.equal(p.seg.mgn, sn.mgn); assert.notEqual(p.seg.mgn, s.mgn); assert.equal(p.mv, M.segMV(S, sn)); assert.equal(M.segBids(S, two, s.id).mv, p.mv);
});

test('a stake inside its filing window is nobody\'s, on the register, at the telephone and in the owner\'s own file', async () => {
  const S = await world('crept'), c = plain(S, (c) => c.px * c.shares > 300 && c.px * c.shares < 3000 && !Object.keys(c.holders).length)[0], AI = await import('../js/engine/ai.js'), { blockHolders } = await import('../js/engine/trade.js'), R = await import('../js/analytics/reports.js'), name = S.ents.R04.name, was = AI.dossier(S, 'R04'), tab = async () => { local('co', { tab: 'overview', rng: '9m' }).tab = 'holders'; G.go('company', c.id); G.rerender(); await settle(); return $('#main').textContent; };
  L.moveShares(S, 'R04', c, c.shares * .061, c.px); S.ents.R04.cash -= c.shares * .061 * c.px; assert.equal(S.flags.ma.stk[c.id].R04.filed, null); const t = await tab(); assert.ok(!t.includes(name)); assert.match(t, /Public float.*?\(100%\)/); assert.equal(blockHolders(S, c.id).length, 0); assert.ok(!R.runReport(S, 'owners', { co: c.id }).sections.some((s) => JSON.stringify(s).includes(name)));
  const now = AI.dossier(S, 'R04'); assert.deepEqual(now.stakes.map((x) => x.co), was.stakes.map((x) => x.co)); assert.ok(Math.abs(now.cash - was.cash) < 1e-6 && Math.abs(now.loan - was.loan) < 1e-6, 'nor is it missing from his cash'); for (let i = 0; i < 6 && S.flags.ma.stk[c.id]?.R04?.filed == null; i++) step(S); assert.ok((await tab()).includes(name), 'until the 13D goes in');
});

test('selling new shares and going public start from the company’s own page, and neither takes control away without asking', async () => {
  const { votesAfter } = await import('../js/ui/screens/empire.js'), M = await import('../js/engine/manage.js'); const S = await world('offer', { difficulty: 'partner' }); S.ents.P.cash = 9000;
  const c = plain(S, (c) => c.px * c.shares > 150 && c.px * c.shares < 3000)[0]; L.moveShares(S, 'P', c, c.shares * .52, c.px); L.refreshControl(S, c); assert.equal(c.ctrl, 'P');
  const footer = () => all('#modal footer button').at(-1), mc = c.px * c.shares, votes = () => L.groupStake(S, 'P', c);
  for (const page of ['company', 'empire']) { G.go(page, c.id); await settle(); press('Sell new shares', '#main'); await settle(); assert.equal(title(), `Sell new ${c.name} shares`); await shut(); }
  const sell = async (amt) => { G.go('company', c.id); await settle(); press('Sell new shares', '#main'); await settle(); $('#em-amt').oninput({ target: { value: String(amt) } }); await settle(); };
  // a small one goes at once; one that costs him the company asks first, with the true figure, and can be refused
  let P = M.previewIssue(S, c, { how: 'seo', amt: 1 }), v = votesAfter(S, c, P); await sell(1); footer().click(); await settle(); assert.ok(Math.abs(votes() - v) < 1e-9); assert.equal(c.ctrl, 'P');
  const big = Math.round(mc * .2), n0 = c.shares; P = M.previewIssue(S, c, { how: 'seo', amt: big }); v = votesAfter(S, c, P); assert.ok(P.ok && v <= .5); await sell(big); assert.match(text(), /would stop running it/); footer().click(); await settle(); assert.equal(c.shares, n0, 'nothing is sold before he has answered'); assert.match(document.querySelector('#modal').textContent, /Give up control of/);
  footer().click(); await settle(); assert.ok(c.shares > n0); assert.ok(Math.abs(votes() - v) < 1e-9); assert.notEqual(c.ctrl, 'P'); await shut();
  // a private company has the other button, and what the flotation leaves him with is what was said
  const r = act(S, { type: 'mg.startup', as: 'P', ind: 'SOFT', amt: 300, name: 'Blank Page' }), N = S.cos[r.newco]; assert.ok(r.ok, r.msg); G.go('company', N.id); await settle(); press('Go public', '#main'); await settle(); assert.equal(title(), 'Take Blank Page public'); await shut();
  for (const a of [{ amt: 40, sec: 0 }, { amt: 40, sec: .5 }]) { const Z = JSON.parse(JSON.stringify(S)), z = Z.cos[N.id], q = M.previewIpo(Z, z, a), w = votesAfter(Z, z, q); assert.ok(q.ok, q.why); assert.equal(w <= .5, a.sec > 0); assert.ok(act(Z, { type: 'mg.ipo', co: N.id, ...a }).ok); assert.ok(Math.abs(L.groupStake(Z, 'P', z) - w) < 1e-9); assert.equal(z.ctrl === 'P', w > .5); assert.deepEqual(audit(Z), []); }
  // a rights issue he takes up in full, and one he stays out of
  const k = plain(S, (x) => x !== c && x.px * x.shares > 150 && x.px * x.shares < 3000)[0]; L.moveShares(S, 'P', k, k.shares * .52, k.px); L.refreshControl(S, k); for (const a of [{ take: 1, backstop: true }, { take: 0 }]) { const Z = JSON.parse(JSON.stringify(S)), z = Z.cos[k.id], f = { how: 'rights', amt: z.px * z.shares * .1, disc: .25, ...a }, q = M.previewIssue(Z, z, f); assert.ok(q.ok, q.why); const w = votesAfter(Z, z, q); assert.ok(act(Z, { type: 'mg.issue', co: k.id, ...f }).ok); assert.ok(Math.abs(L.groupStake(Z, 'P', z) - w) < 1e-9); }
});
