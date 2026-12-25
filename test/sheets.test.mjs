// What the sheets say, read off the page: the real screens on the little browser of test/fake-dom.mjs, with a phone's width.
import test from 'node:test'; import assert from 'node:assert/strict';
import { install, fakeIDB } from './fake-dom.mjs';
const DOM = install({ phone: true }); globalThis.indexedDB = fakeIDB().indexedDB;
const { G, local, closeModal } = await import('../js/ui/kit.js'); await import('../js/ui/app.js'); const { newGame, step, act, audit } = await import('../js/engine/index.js'), L = await import('../js/engine/ledger.js'), D = await import('../js/engine/deals.js'), { openRoom } = await import('../js/ui/screens/deals.js'), { stockTicket, workPath } = await import('../js/ui/parts.js'), { previewEq } = await import('../js/engine/trade.js'), { account, buyingPower } = await import('../js/engine/market.js'), { sig } = await import('../js/engine/util.js');
const nap = (ms = 0) => new Promise((r) => setTimeout(r, ms)), all = (s) => document.querySelectorAll(s), $ = (s) => document.querySelector(s), settle = async () => { for (let i = 0; i < 6; i++) { DOM.crank(); await nap(2); } };
const shut = async () => { while ($('#modal .dlg')) { closeModal(true); await settle(); } }, text = () => $('#modal .dlg').textContent, title = () => $('#modal h2').textContent;
const button = (t, at = '#modal') => { const b = all(at + ' button').find((x) => x.textContent.startsWith(t)); assert.ok(b, `a button saying "${t}"`); return b; }, press = (t, at) => { const b = button(t, at); assert.ok(!b.hasAttribute('disabled'), t + ' is off'); b.click(); };
const rows = () => Object.fromEntries(all('#modal .kv tr').map((r) => { const [a, b] = r.querySelectorAll('td'); return [a.textContent, b]; })), cash = (t) => { const m = /([−-]?)\$([\d.,]+)(k|m|bn|tn)?/.exec(t); return m ? (m[1] ? -1 : 1) * +m[2].replace(/,/g, '') * { k: 1e-3, m: 1, bn: 1e3, tn: 1e6 }[m[3] || 'm'] : 0; };
const world = async (seed, o = {}) => { await shut(); const S = newGame({ seed, years: 0, scenario: 'modern', ...o }); for (let i = 0; i < 6; i++) step(S); G.start(S); await settle(); await shut(); return S; };
const plain = (S, f = () => true) => S.order.map((i) => S.cos[i]).filter((c) => c.status === 'public' && !c.ctrl && !c.deal && !c.dis && !c.def.pill && f(c));

test('a premium is covered by the better way out, never by two that cannot both happen', async () => {
  const S = await world('cover'); let both = 0; S.ents.P.cash = 60000;
  for (const c of plain(S, (c) => c.segs.length > 1 && c.px * c.shares > 100 && c.px * c.shares < 6000).slice(0, 60)) {
    Object.assign(local('room:' + c.id, { seed: S.seed, co: c.id, as: 'P', way: 'tender', step: 'after', px: sig(c.px * 1.32, 4), pct: .51, min: .501, cash: 1, debt: null, keep: false, mom: false, view: 'returns', a: { exit: null, yr: 5, g: null, save: 0 }, syn: null }));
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
  const S = await world('most', { difficulty: 'partner' }), nw = account(S, 'P').nw, bp = buyingPower(S, 'P'), big = plain(S, (c) => c.px * c.shares > nw * 7).sort((a, b) => a.px * a.shares - b.px * b.shares).slice(0, 6); assert.equal(big.length, 6);
  const size = (c, v) => { const i = $('#tk-q'); i.oninput({ target: { value: v } }); return previewEq(S, { co: c.id, q: v / 100 * c.shares }); };
  for (const c of big) {
    stockTicket(c.id, 1, { route: 'now' }); press('Most possible'); await settle(); const q = parseFloat($('#tk-q').value) / 100 * c.shares, p = previewEq(S, { co: c.id, q }); assert.ok(p.ok && p.hsr, 'part of it has to wait'); const now = p.notional + p.fee + p.hsr.fee, all = now + workPath(S, c, 1, p.hsr.held, .2).cost;
    assert.ok(all < bp * 1.01 && all > bp * .97, `${c.name}: ${all} of ${bp}`); assert.doesNotMatch(text(), /Buying power covers/); assert.match(text(), /all the broker lends.*margin call/); assert.equal(rows()['Cushion by then'].textContent, 'None', 'and nothing is left over'); assert.ok(Math.abs(cash(rows()['Cost of the rest'].textContent) - (all - now)) < .02 * all);
    const over = size(c, 60), bill = over.notional + over.fee + over.hsr.fee + workPath(S, c, 1, over.hsr.held, .2).cost, m = /Buying power covers (\$[\d.]+\w+) of about (\$[\d.]+\w+), which is ([\d.]+)m of these/.exec(text()); assert.ok(m, 'any size says so, not only the preset'); assert.ok(Math.abs(cash(m[1]) - bp) < .01 * bp && Math.abs(cash(m[2]) - bill) < .01 * bill); assert.ok(+m[3] > over.q && +m[3] < c.shares * .6); assert.match(text(), /buys on margin until the money stops/); assert.ok(rows()['Cushion by then']);
    const small = size(c, 11); assert.ok(small.hsr); assert.doesNotMatch(text(), /Buying power covers/); const r = rows(), total = small.notional + small.fee + small.hsr.fee + workPath(S, c, 1, small.hsr.held, .2).cost; if (total < S.ents.P.cash) assert.ok(Math.abs(cash(r['Cash left, once it fills'].textContent) - (S.ents.P.cash - total)) < .02 * nw); else assert.notEqual(r['Cushion by then'].textContent, 'None'); await shut();
  }
});
