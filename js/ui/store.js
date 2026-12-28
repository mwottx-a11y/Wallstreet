// Saves live in this browser (IndexedDB), with a file or text export for moving between machines.
// Slots: 'auto', the player's own 'slot1'..'slot3', and 'prev1'..'prev3', the shelf an autosave is moved to when a game that
// does not continue it is about to take its place. A save the browser refuses is held in memory as 'mem:<slot>' and reported.
import { VERSION } from '../engine/state.js';
import { money } from '../engine/util.js';
export const SLOTS = ['slot1', 'slot2', 'slot3'], PREV = ['prev1', 'prev2', 'prev3'], status = { blocked: false };
export const careerId = (S) => S.flags?.cid || [S.seed, S.opts?.name, S.opts?.scenario, S.opts?.difficulty].join('|'); // games begun before ids existed are known by how they began
export const label = (m) => `${m.name}, ${m.date}, ${money(m.nw)}`;
export const continues = (old, m) => old.cid != null && old.cid === m.cid && m.day >= old.day; // the same career, no earlier than before: safe to write over
// Where an autosave goes on the shelf. A copy that it, or the save about to follow it, has overtaken gives way first; then an empty place; then the game least played.
export function shelve(shelf, old, now = null) {
  const twin = shelf.filter((m) => continues(m, old) || (now && continues(m, now))), free = PREV.find((s) => !shelf.some((m) => m.slot === s)); if (twin.length) return { slot: twin[0].slot, clear: twin.slice(1).map((m) => m.slot), drop: null }; if (free) return { slot: free, clear: [], drop: null };
  const drop = [...shelf].sort((a, b) => a.day - b.day || a.at - b.at)[0]; return { slot: drop.slot, clear: [], drop };
}
export const auto = (list) => list.find((m) => m.slot === 'auto') || list.find((m) => m.slot === 'mem:auto') || null;
export const displaced = (list, now = null) => { const a = auto(list), pre = a?.mem ? 'mem:' : ''; return a ? shelve(list.filter((m) => !!m.mem === !!a.mem).map((m) => ({ ...m, slot: m.slot.slice(pre.length) })).filter((m) => PREV.includes(m.slot)), a, now).drop : null; }; // who leaves the shelf for good if another game, or this one, takes over the autosave
async function place(db, slot, S, m) { // one write, all or nothing
  if (slot === 'auto') { const metas = await db.metas(), old = metas.find((x) => x.slot === 'auto'); if (old) { let O = null; if (old.cid == null) { O = await db.get('auto'); if (O) old.cid = careerId(O); }
    if (!continues(old, m) && (O ||= await db.get('auto'))) { const p = shelve(metas.filter((x) => PREV.includes(x.slot)), old, m); db.put(p.slot, O, { ...old, slot: p.slot }); p.clear.forEach((s) => db.del(s)); } } }
  db.put(slot, S, m);
}

const DB = 'covenant-lite', open = () => new Promise((ok, no) => { const r = indexedDB.open(DB, 1), t = setTimeout(() => no(new Error('storage did not answer')), 6000); r.onupgradeneeded = () => { r.result.createObjectStore('saves'); r.result.createObjectStore('meta'); }; r.onsuccess = () => { clearTimeout(t); ok(r.result); }; r.onerror = () => { clearTimeout(t); no(r.error); }; });
const rq = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, fn) => { const db = await open(); return new Promise((ok, no) => { const t = db.transaction(['saves', 'meta'], mode), s = t.objectStore('saves'), k = t.objectStore('meta'); let out; t.oncomplete = () => { db.close(); ok(out); }; t.onerror = t.onabort = () => { db.close(); no(t.error || new Error('storage refused')); };
  fn({ get: (x) => rq(s.get(x)), metas: () => rq(k.getAll()), put: (x, S, m) => { s.put(S, x); k.put(m, x); }, del: (x) => { s.delete(x); k.delete(x); } }).then((x) => { out = x; }, (e) => { try { t.abort(); } catch { /* already over */ } no(e); }); }); };
const mem = {}, MEM = { get: async (x) => mem[x]?.S || null, metas: async () => Object.values(mem).map((x) => ({ ...x.m })), put: (x, S, m) => { mem[x] = { S: structuredClone(S), m }; }, del: (x) => { delete mem[x]; } }; // when storage is blocked or full (private windows, strict frames)

export async function save(slot, S, meta) { const m = { ...meta, slot, cid: careerId(S), at: Date.now(), v: VERSION }; try { await tx('readwrite', (db) => place(db, slot, S, m)); delete mem[slot]; status.blocked = false; return true; } catch { status.blocked = true; await place(MEM, slot, S, m); return false; } }
export async function load(slot) { if (slot.startsWith('mem:')) return mem[slot.slice(4)] ? structuredClone(mem[slot.slice(4)].S) : null; try { return (await tx('readonly', (db) => db.get(slot))) || null; } catch { return null; } }
export async function list() { let a = []; try { a = await tx('readonly', (db) => db.metas()); } catch { status.blocked = true; } return [...a, ...Object.values(mem).map((x) => ({ ...x.m, slot: 'mem:' + x.m.slot, mem: true }))].sort((x, y) => y.at - x.at); }
export async function remove(slot) { if (slot.startsWith('mem:')) { delete mem[slot.slice(4)]; return; } try { await tx('readwrite', async (db) => db.del(slot)); } catch { /* nothing was kept */ } }

export async function pack(S) { const j = JSON.stringify(S); if (typeof CompressionStream === 'undefined') return 'CL0:' + j; const z = new Blob([j]).stream().pipeThrough(new CompressionStream('gzip')), b = new Uint8Array(await new Response(z).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return 'CL1:' + btoa(s); }
export async function unpack(t) {
  t = String(t).trim(); if (!/^CL[01]:/.test(t)) throw new Error('That does not look like a Covenant Lite save.'); let S;
  try { if (t[2] === '0') S = JSON.parse(t.slice(4)); else { const b = Uint8Array.from(atob(t.slice(4).replace(/\s+/g, '')), (c) => c.charCodeAt(0)); S = JSON.parse(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text()); } } catch { throw new Error('That save is damaged or incomplete. Export it again and bring all of it.'); }
  if (!S?.cos || !S.ents?.P || S.v !== VERSION) throw new Error('This save is from an incompatible edition.'); return S;
}

// What this device has been taught: which lessons were read and done, whether the offer was made, and where the coach is. It belongs to the reader and not to a career, so it is
// not in the save. Small enough for localStorage; where that is refused it lasts until the page closes.
const LEARN = 'cl-learn', blank = () => ({ v: 1, read: {}, did: {}, told: 0, coach: null }); let taught = null;
export function learned() { if (taught) return taught; taught = blank(); try { const x = JSON.parse(localStorage.getItem(LEARN) || 'null'), o = (y) => (y && typeof y === 'object' && !Array.isArray(y) ? y : null); if (x?.v === 1) taught = { v: 1, read: o(x.read) || {}, did: o(x.did) || {}, told: x.told ? 1 : 0, coach: o(x.coach) }; } catch { /* no storage, or not ours */ } return taught; }
export function jot(f) { const x = learned(); f(x); try { localStorage.setItem(LEARN, JSON.stringify(x)); return true; } catch { return false; } }
