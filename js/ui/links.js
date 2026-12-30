// Everything on a page that has a page of its own leads there. Screens name companies, people, funds, industries and commodities in plain text; linkify()
// finds the names after a screen or a sheet is built and before it is shown, so no screen has to remember to. The first mention of a term in running text
// opens its codex entry. related() ends each page with a way to every other page about the same thing.
import { h, G, local, phone } from './kit.js';
import { goCo, Seal } from './parts.js';
import { CODEX, codexLookup } from '../data/codex.js';
import { IND, IND_IDS, CMD, CMD_IDS } from '../data/industries.js';
import { root, controls, totalDebt, debtsOf } from '../engine/ledger.js';
import { ISSUERS, ISSUER } from '../data/munis.js';
import * as D from '../engine/derivs.js';
import { veiled } from '../engine/valuation.js';

export const goInd = (i) => G.go('stocks', 'ind-' + i);
export const goWire = (q) => { Object.assign(local('wire'), { q, f: 'all', lim: 40, open: null }); G.go('news', 'wire', { q }); }; // the wire, searched
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), longest = (a, b) => b.length - a.length;

// ---------- names ----------
const WORDY = new Set(['Whereas', 'Painless']); // companies called after a word that starts sentences
let book = null; // the names in this game: rebuilt once a week, since chief executives come and go
function names(S) {
  const t = Math.floor(S.day / 5), n = S.order.length + (S.pv?.order.length || 0) * 1e4 + (S.flags.ma?.named || 0) / 1e3; /* named: mergers that took another name */ if (book?.S === S && book.t === t && book.n === n) return book; const M = new Map(), put = (name, key, go) => { if (name?.length > 2 && !M.has(name)) M.set(name, go && { key, go }); };
  for (const id of S.order) { const c = S.cos[id]; put(c.name, 'co:' + id, () => goCo(id)); } // the dead too: their page says what became of them
  for (const id in S.cos) if (S.cos[id].pv && !WORDY.has(S.cos[id].name)) put(S.cos[id].name, 'co:' + id, () => goCo(id));
  for (const e of Object.values(S.ents)) if (e.kind === 'raider' || e.kind === 'credit') { const go = () => G.go('rivals', e.id); put(e.name, 'who:' + e.id, go); if (e.firm) put(e.firm, 'who:' + e.id, go); }
  for (const id of S.order) { const c = S.cos[id]; if (c.status !== 'dead') put(c.ceo?.name, 'co:' + id, () => goCo(id)); }
  for (const i of IND_IDS) put(IND[i].name, 'ind:' + i, () => goInd(i)); for (const c of CMD_IDS) for (const n of [CMD[c].name, CMD[c].name.toLowerCase()]) put(n, 'cmd:' + c, () => G.go('commodities', c));
  if (S.muni) for (const I of ISSUERS) put(I.name, 'is:' + I.id, () => G.go('munis', I.id));
  return (book = { S, t, n, M, re: new RegExp(`(?<![\\w-])(?:${[...M.keys()].sort(longest).map(esc).join('|')})(?![\\w-])`, 'g'), seen: new Map() });
}
// ---------- terms ----------
// Two words or more are safe to recognise anywhere in a sentence. Of the single ones, only those that mean nothing else.
const JARGON = new Set('EBITDA WACC Cramdown Greenmail Toehold Contango Backwardation Uptier Forbearance Unitranche Goodwill Convexity Covenant Dilution KERP CFIUS Recharacterization Exclusivity Restatement Straddle'.split(' ')), TERMS = new Map();
for (const c of CODEX) for (const t of [c.term, ...(c.aka || [])]) { const k = t.toLowerCase(); if ((/[a-z]{3,}[ -][a-z]{3,}/i.test(t) || JARGON.has(t)) && !/ and /.test(t) && !TERMS.has(k)) TERMS.set(k, c.id); }
const WORDS = new RegExp(`(?<![\\w-])(?:${[...TERMS.keys()].sort(longest).map(esc).join('|')})(?![\\w-])`, 'gi'), LABELS = new Map(CODEX.flatMap((c) => [c.term, ...(c.aka || [])].map((t) => [t.toLowerCase(), c.id])));

const cut = (re, text, of) => { const out = []; let at = 0; re.lastIndex = 0; for (let m; (m = re.exec(text));) { const v = of(m[0]); if (v) { out.push(text.slice(at, m.index), [m[0], v]); at = m.index + m[0].length; } } return at ? (out.push(text.slice(at)), out) : null; };
const found = (B, text) => { let r = B.seen.get(text); if (r === undefined) { if (B.seen.size > 6000) B.seen.clear(); B.seen.set(text, r = cut(B.re, text, (n) => B.M.get(n))); } return r; };
const OFF = new Set(['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'LABEL', 'STYLE', 'SUMMARY', 'H1', 'svg', 'SVG', 'TH']), PROSE = new Set(['P', 'LI']);

export function linkify(el, self = null) { // el: a tree not yet on the page. self: the key of what the page is about, which does not link to itself
  const S = G.S; if (!S) return el; const B = names(S), said = new Set([...el.querySelectorAll('[data-term]')].map((x) => x.dataset.term)); if (self?.startsWith('term:')) said.add(self.slice(5));
  const link = ([text, v]) => h('a.al', { onclick: (e) => { e.stopPropagation(); e.preventDefault(); v.go(); } }, text), word = ([text, id]) => h('span.term', { 'data-term': id, tabindex: 0 }, text);
  const text = (t, prose, label) => { // the pieces a string falls into, or null
    if (t.length < 3) return null; const L = label && LABELS.get(t.trim().toLowerCase()); if (L && !said.has(L)) { said.add(L); return [word([t, L])]; }
    const a = found(B, t), out = []; let hit = false;
    for (const x of a || [t]) { if (typeof x !== 'string') { if (x[1].key === self) out.push(x[0]); else { out.push(link(x)); hit = true; } continue; } const w = prose && x.length > 5 ? cut(WORDS, x, (n) => { const id = TERMS.get(n.toLowerCase()); if (said.has(id)) return null; said.add(id); return id; }) : null; if (w) { hit = true; for (const y of w) out.push(typeof y === 'string' ? y : word(y)); } else out.push(x); }
    return hit ? out : null; };
  const walk = (e, prose, label, held) => { let kids = null; const K = [...e.childNodes]; for (let i = 0; i < K.length; i++) { const k = K[i]; if (k.nodeType === 3) { const r = text(k.data, prose, label); if (r) (kids ||= K.slice())[i] = r; } else if (k.nodeType === 1) visit(k, prose, held); } if (kids) e.replaceChildren(...kids.flat().filter((x) => x !== '')); };
  const visit = (e, prose, held) => {
    const c = e.classList; if (OFF.has(e.nodeName) || e.__chart || e.__html != null || e.hasAttribute('data-term') || e.hasAttribute('aria-hidden')) return;
    if (c.contains('l')) { const tr = e.nodeName === 'TR'; [...e.childNodes].forEach((k, i) => { if (k.nodeType === 1 && (tr ? i > 0 : !k.classList.contains('ct'))) visit(k, false); }); return; } // a row that opens something: its first cell is the way in, the other names in it lead elsewhere
    if (e.onclick) held = true; if (held && (/^H[2-4]$/.test(e.nodeName) || c.contains('nm') || c.contains('nm2'))) return; // a card that opens something: its heading is the way in
    walk(e, prose || PROSE.has(e.nodeName) || c.contains('note') || c.contains('serif'), e.nodeName === 'SMALL' && e.parentNode?.classList.contains('kpi') || e.nodeName === 'TD' && !!e.parentNode?.parentNode?.parentNode?.classList?.contains('kv') && e.parentNode.childNodes[0] === e, held); };
  visit(el, false, false); return el;
}

// ---------- where a page can lead ----------
export function subject(id, p, x) { // what a page is about: {co} | {cmd} | {who} | {ind} | {}
  const S = G.S, k = typeof p === 'string' ? (id === 'lab' ? p.replace(/^[bc]-/, '') : p) : p?.co || x?.co || null; if (!k) return {};
  if (id === 'codex') return { term: codexLookup(k)?.id }; if (id === 'rivals') return S.ents[k] ? { who: k } : {}; if (id === 'stocks') return /^ind-/.test(k) && IND[k.slice(4)] ? { ind: k.slice(4) } : {};
  if (id === 'munis') { const c = /^k\d/.test(k) && (S.muni?.cases.find((x) => x.id === k) || S.muni?.done.find((x) => x.id === k)); if (c) return { is: c.is }; } if (id === 'munis') return ISSUER[k] ? { is: k } : S.muni?.bd[k] ? { is: S.muni.bd[k].is } : {}; if (['inbox', 'news', 'career', 'over'].includes(id)) return {}; if (id === 'reports') { const g = x || {}; return S.cos[g.co] ? { co: g.co } : IND[g.ind] ? { ind: g.ind } : CMD[g.cmd] ? { cmd: g.cmd } : S.ents[g.rid] ? { who: g.rid } : {}; }
  const deal = S.deals.find((d) => d.id === k), c = S.cos[k] ? k : S.debts[k]?.co || deal?.tgt || S.cases.find((z) => z.id === k)?.co || S.pv?.live.find((z) => z.id === k)?.co || S.lmts.find((l) => l.id === k)?.co; return S.cos[c] ? { co: c } : Object.hasOwn(CMD, k) ? { cmd: k } : {};
}
export const selfKey = (id, p) => { const s = subject(id, p); return id === 'company' && s.co ? 'co:' + s.co : id === 'rivals' && s.who ? 'who:' + s.who : id === 'commodities' && s.cmd ? 'cmd:' + s.cmd : s.ind ? 'ind:' + s.ind : s.is ? 'is:' + s.is : s.term ? 'term:' + s.term : null; };
const NEXT = { // where one tends to want to go from a page that is about nothing in particular
  desk: [['Your book, projected', 'lab', 'P'], ['Portfolio report', 'reports', 'portfolio'], ['Risk report', 'reports', 'risk'], ['Tax report', 'reports', 'tax'], ['Your record', 'career', 'record'], ['The league', 'rivals']], stocks: [['Industries', 'stocks', 'industries'], ['Morning note', 'reports', 'morning'], ['Results calendar', 'reports', 'calendar'], ['Break-up candidates', 'reports', 'breakups'], ['The economy', 'lab', 'economy'], ['Options on the index', 'options'],
    ['Municipal bonds', 'munis'], ['Private companies', 'private']],
  munis: [['Treasuries', 'credit', null, { tab: 'gov' }], ['Interest rates', 'lab', 'rates'], ['Tax report', 'reports', 'tax'], ['Your book, projected', 'lab', 'P'], ['Credit', 'credit'], ['Municipal bonds, explained', 'codex', 'municipal-bond'], ['Chapter 9, explained', 'codex', 'chapter-9'], ['Who may file chapter 9', 'codex', 'chapter-9-authority']],
  credit: [['Municipal bonds', 'munis'], ['Interest rates', 'lab', 'rates'], ['Credit markets', 'reports', 'creditmkt'], ['Maturity wall', 'reports', 'wall'], ['Distressed opportunities', 'reports', 'distressed'], ['Loose documents', 'lmt'], ['Lenders', 'rivals', 'lenders'], ['Bankruptcies', 'court'], ['Insure a debt', 'swaps'],
    ['Companies in trouble that are not listed', 'private', 'offer']], commodities: [['Who produces', 'stocks', 'ind-OILG'], ['The economy', 'lab', 'economy'], ['Commodity report', 'reports', 'commodity'], ['Commodity news', 'news', 'wire']],
  options: [['Swaps', 'swaps'], ['Results calendar', 'reports', 'calendar'], ['Your book, projected', 'lab', 'P'], ['Risk report', 'reports', 'risk']], swaps: [['Credit', 'credit'], ['Interest rates', 'lab', 'rates'], ['Yield curve report', 'reports', 'curve'], ['Options', 'options'], ['Risk report', 'reports', 'risk']],
  private: [['On offer', 'private', 'offer'], ['Yours', 'private', 'yours'], ['Everybody', 'private', 'all'], ['Deals', 'deals'], ['Listed companies', 'stocks'], ['Bankruptcies', 'court'], ['How private markets work', 'codex', 'private-market'], ['How a fund’s clock runs', 'codex', 'fund-life']],
  deals: [['Deal tape and arbitrage', 'reports', 'arb'], ['Buyout candidates', 'reports', 'lboscreen'], ['Break-up candidates', 'reports', 'breakups'], ['League tables', 'reports', 'league'], ['Rivals', 'rivals'], ['Empire', 'empire'], ['Private companies', 'private']], empire: [['Group report', 'reports', 'empire'], ['Certificates', 'career', 'certificates'], ['Hunt for the next', 'stocks', 'screener'], ['Deals', 'deals'], ['Liability lab', 'lmt']],
  lmt: [['Lenders', 'rivals', 'lenders'], ['Distressed debt', 'credit'], ['Bankruptcies', 'court'], ['Maturity wall', 'reports', 'wall'], ['The words', 'codex', 'lmt']], court: [['Litigation docket', 'reports', 'docket'], ['Distressed opportunities', 'reports', 'distressed'], ['Liability lab', 'lmt'], ['Credit', 'credit'], ['Chapter 11, explained', 'codex', 'chapter-11']],
  lab: [['Reports', 'reports'], ['Your book', 'lab', 'P'], ['Interest rates', 'lab', 'rates'], ['The economy', 'lab', 'economy'], ['Net worth, projected', 'reports', 'outlook']], reports: [['Projections', 'lab'], ['Screener', 'stocks', 'screener'], ['The Pink Sheet', 'news']], rivals: [['Lenders', 'rivals', 'lenders'], ['League tables', 'reports', 'league'], ['Deals', 'deals'], ['Your record', 'career', 'record']],
  news: [['The wire', 'news', 'wire'], ['Letters', 'inbox'], ['Movers', 'stocks', 'movers'], ['Morning note', 'reports', 'morning'], ['Litigation docket', 'reports', 'docket']], inbox: [['The Pink Sheet', 'news'], ['Deals', 'deals'], ['Court', 'court'], ['Empire', 'empire']], career: [['Desk', 'desk'], ['Performance report', 'reports', 'performance'], ['The league', 'rivals'], ['Empire', 'empire'], ['Codex', 'codex']], learn: [['Codex', 'codex'], ['Your goals', 'career', 'missions'], ['How the game differs from life', 'codex', 'simplifications'], ['Reports', 'reports'], ['Stocks', 'stocks'], ['Credit', 'credit']], codex: [['Lessons', 'learn'], ['Liability lab', 'lmt'], ['Court', 'court'], ['Reports', 'reports']] };

function privateWays(S, c, id) { // it has no market, so there is nowhere to trade it, insure it or project it
  const L = [], also = (label, f) => S.pv.order.map((i) => S.cos[i]).filter((z) => z !== c && f(z)).slice(0, 3).forEach((z) => L.push([label + z.name, () => goCo(z.id), Seal(z.id, 20)])), f = c.pv.fund?.n; if (id !== 'company') L.push([c.name, () => goCo(c.id), Seal(c.id, 20)]); L.push(['Private companies on offer', () => G.go('private', 'offer')], ['Everybody who is private', () => G.go('private', 'all')]);
  if (f) also('Same owner: ', (z) => z.pv.fund?.n === f); also('', (z) => z.ind === c.ind); for (const t in S.muni?.is) if (S.muni.is[t].emp.some((e) => e.co === c.id && !e.gone)) L.push([`Works in ${ISSUER[t].sh}`, () => G.go('munis', t)]); L.push([`${IND[c.ind].name}, listed`, () => goInd(c.ind)]); for (const m in IND[c.ind].cmd) L.push([CMD[m].name, () => G.go('commodities', m)]); return [`More on ${c.name}`, L];
}
function ways(id, p, x) { // [title, [[label, go, art?]]]
  const S = G.S, s = subject(id, p, x), L = [], add = (label, page, param = null, extra = null, art) => { if (page !== id || page === 'reports' || page === 'credit' && param !== p) L.push([label, () => G.go(page, param, extra), art]); };
  if (s.co) {
    const c = S.cos[s.co], k = s.co, dead = c.status === 'dead'; if (dead) return null; if (veiled(S, c)) return privateWays(S, c, id); const live = c.status === 'public' || c.status === 'ch11', d = S.deals.find((z) => z.tgt === k && (z.announced || z.root === 'P')), kase = S.cases.find((z) => z.co === k && !z.outcome), lm = S.lmts.find((z) => z.co === k && !z.done), own = controls(S, 'P', k), I = IND[c.ind], boss = root(S, k), up = c.ctrl;
    if (id !== 'company') L.push([c.name, () => goCo(k), Seal(k, 20)]); if (own) add('Run it', 'empire', k); if (d && d.id !== p) L.push([`The bid for it`, () => G.go('deals', d.id)]); else if (!own && !d) add('Bid for it', 'deals', k); if (kase) add('Its bankruptcy', 'court', k); if (lm) add('The fight over its debt', 'lmt', k);
    if (debtsOf(S, c).some((z) => z.face > .01)) { add('Its loans and bonds', 'credit', k); if (!lm) add('Its documents', 'lmt', k); add('Insure its debt', 'swaps', k); } if (live && !D.listed(S, { t: 'eq', id: k })) add('Options', 'options', k); if (!c.pv || c.status !== 'ch11') { add('Projections', 'lab', k); add('Research report', 'reports', 'research', { co: k }); } L.push(['In the news', () => goWire(c.name)]);
    L.push([I.name, () => goInd(c.ind)]); for (const m in I.cmd) L.push([CMD[m].name, () => G.go('commodities', m)]);
    for (const z of new Set([up, boss])) if (z && z !== 'P' && z !== k) S.cos[z] ? L.push([`Owner: ${S.cos[z].name}`, () => goCo(z), Seal(z, 20)]) : S.ents[z]?.kind === 'raider' && L.push([`Owner: ${S.ents[z].name}`, () => G.go('rivals', z)]);
    for (const z of Object.keys(c.port.eq).filter((z) => S.cos[z] && S.cos[z].status !== 'dead' && c.port.eq[z].q > .05 * S.cos[z].shares).slice(0, 4)) L.push([`Holds ${S.cos[z].name}`, () => goCo(z), Seal(z, 20)]);
    const mc = (z) => Math.log(Math.max(z.px * z.shares, .1)); for (const z of S.order.map((i) => S.cos[i]).filter((z) => z !== c && z.ind === c.ind && z.status === 'public').sort((a, b) => Math.abs(mc(a) - mc(c)) - Math.abs(mc(b) - mc(c))).slice(0, 3)) L.push([z.name, () => goCo(z.id), Seal(z.id, 20)]);
    return [`More on ${c.name}`, L];
  }
  if (s.cmd) { const m = s.cmd, n = CMD[m].name; add('Price and futures', 'commodities', m); add('Options', 'options', m); add('Projections', 'lab', 'c-' + m); add('Report', 'reports', 'commodity', { cmd: m }); L.push(['In the news', () => goWire(n)]); const W = IND_IDS.filter((i) => IND[i].cmd[m]).sort((a, b) => Math.abs(IND[b].cmd[m]) - Math.abs(IND[a].cmd[m])); for (const i of W.slice(0, 7)) L.push([`${IND[i].cmd[m] > 0 ? 'Helps' : 'Hurts'} ${IND[i].name}`, () => goInd(i)]); for (const z of S.order.map((i) => S.cos[i]).filter((z) => z.status === 'public' && z.ind === W[0]).sort((a, b) => b.px * b.shares - a.px * a.shares).slice(0, 3)) L.push([z.name, () => goCo(z.id), Seal(z.id, 20)]); return [`More on ${n.toLowerCase()}`, L]; }
  if (s.who) { const e = S.ents[s.who]; if (e.kind === 'raider') add('Dossier, printed', 'reports', 'rival', { rid: e.id }); L.push(['In the news', () => goWire(e.name)]); for (const d of S.deals.filter((d) => d.root === e.id && d.announced && S.cos[d.tgt]).slice(0, 4)) L.push([`Bidding for ${S.cos[d.tgt].name}`, () => G.go('deals', d.id), Seal(d.tgt, 20)]); for (const z of S.order.filter((i) => S.cos[i].ctrl === e.id && S.cos[i].status !== 'dead').slice(0, 5)) L.push([`Controls ${S.cos[z].name}`, () => goCo(z), Seal(z, 20)]);
    if (e.kind === 'credit') { add('Loose documents', 'lmt'); add('Distressed debt', 'credit', null, { tab: 'distressed' }); add('Bankruptcies', 'court'); } L.push(['The league', () => G.go('rivals')], ['Lenders', () => G.go('rivals', 'lenders')]); add('League tables', 'reports', 'league'); return [`More on ${e.name}`, L]; }
  if (s.ind) { const i = s.ind, I = IND[i]; add('Industry report', 'reports', 'industry', { ind: i }); L.push(['In the news', () => goWire(I.name)]); for (const m in I.cmd) L.push([CMD[m].name, () => G.go('commodities', m)]); for (const z of IND_IDS.filter((z) => z !== i && IND[z].sec === I.sec)) L.push([IND[z].name, () => goInd(z)]); L.push(['All industries', () => G.go('stocks', 'industries')]); add('The economy', 'lab', 'economy'); return [`More on ${I.name}`, L]; }
  if (s.is) { // a town: the companies in it, the others in its state, and the law they share
    const I = ISSUER[s.is], x = S.muni.is[s.is], c = S.muni.cases.find((k) => k.is === s.is); if (c && p !== c.id) L.push(['Its case', () => G.go('munis', c.id)]); if (id !== 'munis' || /^k\d/.test(p)) L.push(['Its bonds', () => G.go('munis', s.is)]); for (const e of x.emp) if (S.cos[e.co] && S.cos[e.co].status !== 'dead') L.push([S.cos[e.co].name, () => goCo(e.co), Seal(e.co, 20)]); for (const J of ISSUERS) if (J.st === I.st && J.id !== I.id) L.push([J.name, () => G.go('munis', J.id)]);
    L.push(['All municipal bonds', () => G.go('munis')], ['Who may file chapter 9', () => G.go('codex', 'chapter-9-authority')]); return [`More on ${I.name}`, L]; }
  const n = NEXT[id]; return n && ['Where next', n.filter(([, a, b]) => !(a === id && (b || null) === (p || null)) && (a !== 'codex' || !b || codexLookup(b))).map(([l, a, b, c]) => [l, () => G.go(a, b || null, c || null)])];
}
export function related(id, p, x) { let w; try { w = ways(id, p, x); } catch (e) { console.error(e); } return w?.[1].length ? h('section.panel.rel', { key: 'rel' }, h('header', h('h3', w[0])), h('nav.relw', { 'aria-label': w[0] }, w[1].map(([label, go, art]) => h('button.chip', { type: 'button', onclick: go }, art, label)))) : null; }
