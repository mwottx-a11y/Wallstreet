// The reading room for leak.test.mjs, a worker thread: it is handed one world and sends back everything the game says about it, as [where, words] in the order read.
import { parentPort, workerData } from 'node:worker_threads'; import { install, fakeIDB } from './fake-dom.mjs';
const DOM = install({ phone: true }), oops = [], real = globalThis.setTimeout; globalThis.indexedDB = fakeIDB().indexedDB; globalThis.setTimeout = (f, ms, ...a) => (ms >= 1000 ? 0 : real(f, 0, ...a)) /* nothing is saved behind the reader's back, and nothing is waited for */; Math.random = () => .5; Date.now = () => 1.7e12; performance.now = () => 0; console.error = (...a) => oops.push(a.map((x) => x?.stack?.split('\n').slice(0, 3).join(' ') || String(x)).join(' '));
const kit = await import('../js/ui/kit.js'), { G, closeModal, modalOpen, local } = kit; await import('../js/ui/app.js'); const { SCREENS } = await import('../js/ui/screens/index.js');
const E = Object.fromEntries(await Promise.all(['ledger', 'market', 'trade', 'derivs', 'deals', 'manage', 'lmt', 'ch11', 'legal', 'events', 'ai', 'career', 'company', 'valuation'].map(async (k) => [k, await import(`../js/engine/${k}.js`)]))), A = Object.fromEntries(await Promise.all(['dealmath', 'forecast', 'risk', 'reports', 'screener'].map(async (k) => [k, await import(`../js/analytics/${k}.js`)])));
const { stockTicket, debtTicket, researchSheet } = await import('../js/ui/parts.js'), { openRoom } = await import('../js/ui/screens/deals.js');
const S = JSON.parse(workerData.S), W = workerData.where, out = [], put = (k, v) => out.push([k, v]), nap = (ms = 0) => new Promise((r) => real(r, ms)), $ = (s) => document.querySelector(s);
const num = (v) => (Number.isFinite(v) ? +v.toPrecision(9) : String(v)), spec = (o) => { const on = new Set(); const f = (v) => { if (typeof v === 'number') return num(v); if (typeof v === 'function' || v === undefined) return null; if (!v || typeof v !== 'object') return v; if (v.nodeType) return '<node>'; if (on.has(v)) return '<loop>'; on.add(v); const r = Array.isArray(v) ? v.map(f) : Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && typeof x !== 'function').map(([k, x]) => [k, f(x)])); on.delete(v); return r; }; return JSON.stringify(f(o)) ?? 'undefined'; };

// ---------- what is on the page ----------
const ATTR = ['title', 'aria-label', 'disabled', 'aria-pressed', 'aria-selected', 'class'], tidy = (s) => String(s).replace(/\d+\.\d+/g, (x) => num(+x)).replace(/(id="|url\(#|href="#)[^")]+/g, '$1');
function says(n) { // words, field values, bar widths, small pictures, and the numbers behind each chart
  if (n.nodeType === 3) return n.data; if (n.nodeType !== 1) return n.childNodes.map(says).join(''); if (n.nodeName === 'STYLE') return ''; const a = []; for (const k of ATTR) if (n.hasAttribute(k)) a.push(`${k}=${n.getAttribute(k)}`);
  if (n.value != null && n.value !== '') a.push('value=' + tidy(n.value)); for (const k of ['width', 'left', 'height', 'top']) if (n.style?.[k] != null) a.push(`${k}=${tidy(n.style[k])}`); if (n.__chart) a.push('chart=' + spec(n.__chart)); if (n.__html != null && !/class="art-/.test(n.__html)) a.push('art=' + tidy(n.__html)); return `<${n.nodeName.toLowerCase()}${a.length ? ' ' + a.join(' ') : ''}>${n.childNodes.map(says).join('')}</>`;
}
let went = null, dirty = false; G.start(S); DOM.crank(); await nap(5); DOM.crank(); put('the shell', says($('#app')));
G.act = (a) => { went = 'does ' + spec(a); return { ok: false, msg: '' }; }; G.go = (s, p, x) => { went = `goes to ${s} ${spec(p)} ${spec(x)}`; }; G.rerender = () => { dirty = true; }; G.openLetter = (id) => { went = 'opens letter ' + id; }; for (const k of ['setSpeed', 'skip', 'newGame', 'front', 'quit', 'start', 'load', 'saveTo', 'resume', 'loadFile']) if (k in G) G[k] = async () => { went = k; return true; }; // reading changes nothing

// ---------- pressing the buttons ----------
const label = (b) => (b.getAttribute('aria-label') || b.textContent || b.nodeName).trim().slice(0, 48), kind = (b) => [b.nodeName, (b.getAttribute('class') || '').split(' ')[0], label(b).replace(/[\d$][\s\S]*$/, '#').slice(0, 22), b.parentNode?.getAttribute?.('class') || ''].join('|'), range = (b) => b.nodeName === 'INPUT' && b.getAttribute('type') === 'range';
const handles = (root) => root.all().filter((b) => (b.onclick || b.oninput && range(b) || b.onchange && b.nodeName === 'SELECT') && !b.hasAttribute('disabled') && b.getAttribute('class') !== 'x' && !b.classList.contains('term')), shut = () => { for (let i = 0; i < 9 && modalOpen(); i++) closeModal(true); }, top = () => (modalOpen() ? $('#modal') : null);
async function press(b) {
  went = null; dirty = false; if (b.nodeName === 'SELECT') { const o = b.children.map((x) => x.value).filter((x) => x != null && String(x) !== String(b.value)); if (o.length) b.onchange({ target: { value: o[Math.min(1, o.length - 1)] } }); }
  else if (range(b)) { const lo = +(b.getAttribute('min') || 0), hi = +(b.getAttribute('max') || 1), e = { target: { value: lo + (hi - lo) * .6 } }; b.oninput(e); b.onchange?.(e); } else b.onclick({ preventDefault() {}, stopPropagation() {}, target: b, currentTarget: b }); await nap();
}
async function work(root) { const L = root.all().filter((e) => e.onanimationstart); for (const e of L) e.onanimationstart({}); if (L.length) await nap(3); return L.length > 0; } // a model runs when its strip appears
const known = new Set(); // kinds of sheet and view already tried from a screen: the second bond's ticket says nothing the first did not
async function sheet(key, deep = 12) { if (!top()) return; put(key, says(top())); const tried = new Set(); for (let i = 0; i < deep && top(); i++) { const b = handles(top()).find((x) => !tried.has(kind(x)) && !x.closest('footer')); if (!b) return; tried.add(kind(b)); await press(b); await work(document.body); if (went) put(`${key} > ${label(b)}`, went); if (top()) put(`${key} > ${label(b)}`, says(top())); } }
async function page(id, p, x, { clicks = 30, deep = 10, as = id } = {}) { // read a page, then press everything on it that opens or changes something
  shut(); const key = [id, p, x && spec(x)].filter((v) => v != null).join(' '), draw = async () => { let n = SCREENS[id].render(p, x); for (let i = 0; i < 5 && await work(n); i++) n = SCREENS[id].render(p, x); await nap(); if (top()) { await sheet(key + ' opens', deep); shut(); } return n; }; let el = await draw(); put(key, says(el));
  for (let i = 0; i < clicks; i++) { const b = handles(el).find((z) => !known.has(as + kind(z))); if (!b) return; known.add(as + kind(b)); const l = label(b); await press(b); if (went) put(`${key} : ${l}`, went); if (top()) { await sheet(`${key} : ${l}`, deep); shut(); } if (dirty) { el = await draw(); put(`${key} : ${l}`, says(el)); } }
}
const ask = (k, f) => { let v; try { v = f(); } catch (e) { v = 'throws ' + e.message; } put(k, spec(v)); };

// ---------- the round ----------
try { await (await import('./leak-round.mjs')).default({ S, W, E, A, G, put, ask, page, sheet, shut, local, nap, top, says, SCREENS, stockTicket, debtTicket, researchSheet, openRoom, forget: () => known.clear() }); } catch (e) { put('the round broke down', String(e.stack)); }
if (G.S !== S) oops.push('somebody opened another game'); put('the console', oops.join('\n')); parentPort.postMessage(out);
