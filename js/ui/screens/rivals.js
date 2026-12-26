// Rivals: who else is at the table. The ten raiders as a league, each with a dossier, and the sixteen credit
// funds whose votes decide what a borrower may do. Param: a raider id, a fund id, or 'lenders' for the second tab.
import { h, G, local, phone, panel, btn, table, tabs, seg, chip, note, empty, kv, term, chg, tone, meter, modal, closeModal, drawModal, ic } from '../kit.js';
import { line } from '../charts.js';
import { coCell, coLink, stockTicket, debtTicket, statusChip } from '../parts.js';
import { portrait, seal } from '../art.js';
import * as ai from '../../engine/ai.js';
import { groupOf, groupStake, root } from '../../engine/ledger.js';
import { quoteBlock } from '../../engine/trade.js';
import { offerVal, pastDeals } from '../../engine/deals.js';
import { previewSue } from '../../engine/legal.js';
import { FUNDS } from '../../data/people.js';
import { IND } from '../../data/industries.js';
import { money, pct, spct, px, num, clamp, sum, hash, fmtDate, DAYS_QTR, DAYS_YR } from '../../engine/util.js';
import { letter } from './inbox.js';

// ---------- engravings, printed a few at a time ----------
// A portrait or a scene takes a phone long enough to notice. The page is set at once with a blank plate, and the
// picture arrives a moment later. Everything printed is kept, so it happens once.
const PRINTED = new Map(), QUEUE = []; let pressing = false;
function press() {
  const t0 = performance.now(); let n = 0; while (QUEUE.length && performance.now() - t0 < 24) { const j = QUEUE.shift(); if (PRINTED.size > 240) PRINTED.clear(); try { PRINTED.set(j.key, j.make()); } catch (e) { console.error(e); PRINTED.set(j.key, ''); } n++; }
  if (n) G.rerender(); if (QUEUE.length) setTimeout(press, 0); else pressing = false;
}
// A page of portraits is half a megabyte of SVG. morph() only needs to compare the string, so a plate is built empty and
// filled in the microtask after the repaint, and only if it turned out to be a new node.
let blank = []; function ink() { const L = blank; blank = []; for (const el of L) if (el.isConnected && !el.firstChild) el.innerHTML = el.__html; }
const inked = (el, art) => { el.__html = art; if (!blank.length) queueMicrotask(ink); blank.push(el); return el; };
export function Plate(key, make, w, hh, props = {}) { // w and hh are the natural proportions; w null fills the column
  const box = w ? { width: w + 'px', height: hh + 'px', flex: 'none' } : { width: '100%', aspectRatio: hh }, art = PRINTED.get(key), st = { display: 'block', overflow: 'hidden', ...box, ...props.style };
  if (art != null) return inked(h('span.plate', { ...props, key: 'p' + key, style: st }), art);
  if (!QUEUE.some((j) => j.key === key)) QUEUE.push({ key, make }); if (!pressing) { pressing = true; setTimeout(press, 0); }
  return h('span.plate', { ...props, key: 'w' + key, style: { ...st, background: 'var(--sunk)', borderRadius: w ? '50%' : 0 } });
}
// The player sits for one of these. The choice is kept in S.flags.face; until there is one, the name decides.
export const FACES = [{ hair: 'slick', jaw: .55, age: .35, collar: 'tie' }, { hair: 'bob', fem: true, hairTone: .75, jaw: .4, age: .35, collar: 'open' }, { hair: 'crop', hairTone: .9, jaw: .7, age: .4, beard: 'full', collar: 'open' }, { hair: 'bun', fem: true, hairTone: .6, jaw: .45, age: .55, glasses: true, collar: 'pearls' }, { hair: 'curly', hairTone: .85, jaw: .5, age: .3, glasses: true, collar: 'tie' }, { hair: 'long', fem: true, hairTone: .9, jaw: .45, age: .3, collar: 'scarf' }, { hair: 'bald', jaw: .8, age: .7, beard: 'mustache', collar: 'bow' }, { hair: 'crop', fem: true, hairTone: .35, jaw: .5, age: .75, collar: 'pearls' }, { hair: 'widow', hairTone: .25, jaw: .6, age: .85, glasses: true, collar: 'tie', hat: 'fedora' }];
const sat = (e) => e.face ?? G.S.flags.face ?? hash(e.name) % FACES.length;
export const myFace = () => { const P = G.S.ents.P, i = sat(P) % FACES.length; return { look: FACES[i], seed: `${P.name}${i}` }; };
export const Portrait = (e, size = 58) => { const me = e.id === 'P', i = me ? sat(e) % FACES.length : 0; return Plate(`face|${e.id || e.name}|${me ? e.name + i : ''}|${size}`, () => portrait(me ? FACES[i] : e.look || {}, { size, seed: me ? `${e.name}${i}` : e.id || e.name }), size * 5 / 6, size); };
const initials = (s) => s.replace(/[^A-Za-z& ]/g, '').split(/\s+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join('').slice(0, 2) || s.slice(0, 1);
export const Crest = (name, size = 46, letters) => Plate(`crest|${name}|${size}|${letters || ''}`, () => seal(name, { size, letters: letters || initials(name) }), size, size);

// ---------- words for numbers ----------
export const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
export const plural = (n, w, ws = w + 's') => `${num(n)} ${n === 1 ? w : ws}`;
export const shortDate = (S, d) => fmtDate(S, d).replace(/ \d{4}$/, '');
export const moodWord = (m) => (m > .6 ? 'Fond of you' : m > .3 ? 'Friendly' : m > .1 ? 'Cordial' : m > -.1 ? 'Indifferent' : m > -.3 ? 'Cool' : m > -.6 ? 'Hostile' : 'At war with you');
const moodTone = (m) => (m > .1 ? 'up' : m < -.1 ? 'down' : 'mut');
const STYLE = {
  raider: ['Corporate raider', 'Bids for companies whose parts are worth more than the whole. Goes hostile when the board is slow, and tops other people’s offers.'],
  activist: ['Activist', 'Buys a little under ten percent and starts writing letters. Wants a division sold, cash returned or costs cut, and seldom wants the company.'],
  lbo: ['Buyout artist', 'Buys whole companies with borrowed money, mostly theirs. Sells or lists them again after about four years.'],
  vulture: ['Vulture investor', 'Buys debt at a discount and waits for a court to hand over the keys. If your company is distressed, look for this name among the lenders.'],
  quant: ['Quantitative trader', 'Holds many small positions, long and short, and changes its mind often. Does not bid for companies.'],
  empire: ['Empire builder', 'Buys companies and does not sell them. Will not discuss a block in anything already controlled.'],
  value: ['Value investor', 'Buys cheap, solvent companies without borrowing, and waits. Rarely bids, and rarely loses a night’s sleep.'],
  greenmailer: ['Greenmailer', 'Builds a stake just below ten percent so that the company will pay to have it removed.'],
  arbitrageur: ['Arbitrageur', 'Buys the target after a bid is announced and collects the spread. Will tender to anyone at the right price.'],
  heir: ['Heir', 'Likes hotels, clothes and studios, and will pay more for them than anyone sensible.'],
};
export const styleName = (e) => (STYLE[e.style] || STYLE.value)[0];
const level = (x, w) => w[x > .75 ? 3 : x > .55 ? 2 : x > .3 ? 1 : 0];

// ---------- memo: by day, or by the week while the clock runs ----------
const running = () => !!(G.time?.speed || G.time?.skip);
export const memo = (k, f) => { const S = G.S, m = local('stand-memo'), id = `${S.seed}|${S.ents.P.name}|${running() ? 'w' + (S.day - S.day % 5) : `${S.day}|${S.nid}|${S.ents.P.cash.toFixed(4)}`}`, x = m[k]; if (x && x.id === id) return x.v; const v = f(S); m[k] = { id, v }; return v; };
export const board = () => memo('board', (S) => ai.leaderboard(S));

const CSS = `
.rv-row{display:grid;grid-template-columns:24px 45px minmax(0,1fr) auto;gap:1px 11px;align-items:center;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);padding:10px 0;cursor:pointer;color:inherit;font:inherit}.rv-row:last-child{border-bottom:0}.rv-row .rk{font:600 20px/1 var(--serif);color:var(--ink3);text-align:center;font-variant-numeric:lining-nums}.rv-row>.plate{grid-row:1/3;grid-column:2}.rv-row>.rk{grid-row:1/3}
.rv-row .nm small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.rv-row .nm b{display:block;font-weight:620;font-size:15.5px;line-height:1.2}.rv-row .nm small,.rv-row .am small{font-size:13px;color:var(--ink2);line-height:1.3}.rv-row .am{text-align:right;font-variant-numeric:tabular-nums;line-height:1.2}.rv-row .am b{display:block;font-weight:640;font-size:16.5px}.rv-row .am small.up{color:var(--up)}.rv-row .am small.down{color:var(--down)}
.rv-row .ln{grid-column:3/-1;display:flex;align-items:center;gap:10px;font-size:13px;margin-top:4px}.rv-row .bar{flex:1;height:7px}.rv-row .bar.sg{position:relative}.rv-row .bar.sg i{position:absolute;top:0}
.rv-row.you{background:var(--board);color:var(--board-ink);border-radius:8px;border-color:transparent;padding:11px 12px;margin:5px -12px;width:calc(100% + 24px)}.rv-row.you .rk,.rv-row.you small{color:var(--board-ink2)}.rv-row.you .bar{background:var(--board2)}.rv-row.you .bar i{background:var(--board-ink)!important}.rv-row.you .am small.up{color:#7fdcd2}.rv-row.you .am small.down{color:#ffa3b2}.rv-row.out{opacity:.6}
@media(hover:hover){.rv-row:not(.you):hover .nm b{text-decoration:underline;text-underline-offset:3px;text-decoration-thickness:1px}}
.rv-q{display:grid;grid-template-columns:auto minmax(0,1fr);gap:0 12px;align-items:start;padding:10px 0;border-bottom:1px solid var(--line)}.rv-q:last-child{border:0}.rv-q p{font:500 16px/1.32 var(--serif);margin:0}.rv-q small{color:var(--ink2);font-size:13px}
.rv-hero{display:grid;grid-template-columns:auto minmax(0,1fr);gap:14px 18px;align-items:center}.rv-hero h1{font-size:30px}.rv-hero .big{font-size:26px;font-weight:640;letter-spacing:-.01em;line-height:1.15;font-variant-numeric:tabular-nums}.rv-hero blockquote{grid-column:1/-1;margin:0;padding:12px 0 0;border-top:1px solid var(--board-line);font:italic 500 20px/1.34 var(--serif);text-wrap:pretty}.rv-hero blockquote cite{display:block;font:400 13px/1.4 var(--sans);color:var(--board-ink2);margin-top:5px}
.rv-md{position:relative;height:12px;border-radius:6px;background:linear-gradient(90deg,var(--down-bg) 0 40%,var(--sunk) 40% 60%,var(--up-bg) 60%);margin:6px 0 4px}.rv-md i{position:absolute;top:-4px;width:20px;height:20px;border-radius:50%;margin-left:-10px;border:3px solid var(--panel);background:var(--ink)}
.rv-ms{display:flex;justify-content:space-between;font-size:13px;color:var(--ink2)}.rv-why{display:grid;gap:0}.rv-why div{display:grid;grid-template-columns:18px minmax(0,1fr) auto;gap:8px;padding:6px 0;border-top:1px solid var(--line);font-size:14.5px;align-items:baseline}.rv-why b{font-weight:650}
.rv-t{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:3px 12px;font-size:14.5px}.rv-t .bar{grid-column:1/-1}.rv-t small{grid-column:1/-1;color:var(--ink2);font-size:13.5px;line-height:1.35}
.rv-f{display:grid;grid-template-columns:44px minmax(0,1fr) auto;gap:2px 11px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);padding:12px 0;cursor:pointer;color:inherit;font:inherit;align-items:center}.rv-f:last-child{border-bottom:0}.rv-f .nm b{display:block;font-weight:620;font-size:15.5px;line-height:1.2}.rv-f small{font-size:13px;color:var(--ink2)}.rv-f .am{text-align:right;font-variant-numeric:tabular-nums;line-height:1.25}.rv-f .am b{display:block;font-weight:630}
.rv-f .tr{grid-column:1/-1;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin-top:7px;font-size:13px;color:var(--ink2)}.rv-f .tr .bar{height:6px;margin-top:3px}.rv-f .tr b{color:var(--ink);font-weight:620}.rv-f .you{grid-column:1/-1;font-size:14px;margin-top:6px}
.rv-lean{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 12px;padding:8px 0;border-top:1px solid var(--line);align-items:center}.rv-lean:first-child{border-top:0;padding-top:0}.rv-lean small{color:var(--ink2);font-size:13.5px;line-height:1.35;grid-column:1/-1}
.rv-kv td{vertical-align:top}.rv-kv td:first-child{white-space:nowrap}
.rv-back{display:inline-flex;align-items:center;gap:4px;border:0;background:none;color:var(--ink2);font:inherit;font-weight:560;min-height:38px;padding:0 10px 0 0;cursor:pointer;margin-top:-4px}.rv-back svg{transform:scaleX(-1)}
@media(min-width:641px){.rv-hero h1{font-size:38px}.rv-hero blockquote{font-size:23px}.rv-row{grid-template-columns:30px 45px minmax(0,1fr) auto}.rv-f{grid-template-columns:44px minmax(0,1.1fr) minmax(0,1.6fr) 92px}.rv-f .tr{grid-column:3;grid-row:1;margin:0}.rv-f .am{grid-column:4}.rv-f .you{grid-column:2/-1;margin-top:3px}}
`;
export const standCss = () => h('style', { key: 'rvcss' }, CSS);

// ---------- the league ----------
const SORTS = { nw: 'Fortune', chg: 'Past year', mood: 'Mood' };
function row(r, st, max) {
  const S = G.S, e = S.ents[r.id], you = r.id === 'P', v = st.by === 'nw' ? r.nw / max : st.by === 'chg' ? r.chg1 / max : (r.mood || 0), sg = st.by !== 'nw';
  return h('button.rv-row', { type: 'button', key: r.id, class: [you && 'you', r.bust && 'out'].filter(Boolean).join(' '), onclick: () => G.go(you ? 'career' : 'rivals', you ? null : r.id), 'aria-label': `${r.rank}, ${r.name}, ${money(r.nw)}` },
    h('span.rk', r.rank), Portrait(e, 54), h('span.nm', h('b', you ? `${r.name}, you` : r.name), h('small', r.firm)),
    h('span.am', st.by === 'mood' && !you ? h('b', { class: moodTone(r.mood) }, moodWord(r.mood)) : h('b', { class: st.by === 'chg' && !you ? tone(r.chg1) : null }, st.by === 'chg' ? spct(r.chg1, 0) : r.bust ? 'Failed' : money(r.nw)), !r.bust && h('small', { class: st.by === 'nw' ? tone(r.chg1) : null }, st.by === 'nw' ? spct(r.chg1, 0) : money(r.nw))),
    h('span.ln', you && st.by === 'mood' ? h('small', 'Nobody has asked how you feel about them.') : h('span.bar', { class: sg && 'sg' }, sg ? h('i', { style: { width: Math.abs(clamp(v, -1, 1)) * 50 + '%', left: v < 0 ? 50 - Math.abs(clamp(v, -1, 0)) * 50 + '%' : '50%', background: v < 0 ? 'var(--down)' : 'var(--up)' } }) : h('i', { style: { width: Math.max(.8, clamp(v, 0, 1) * 100) + '%', background: 'var(--ink3)' } })),
      r.truce ? h('span.up', 'Truce') : !you && st.by !== 'mood' && !r.bust && Math.abs(r.mood) > .1 && h('span', { class: moodTone(r.mood) }, moodWord(r.mood).replace('At war with you', 'At war')), r.ctrl > 0 && h('span', { class: !you && 'mut' }, plural(r.ctrl, 'company', 'companies'))));
}
export const quips = (S, rid) => S.news.filter((n) => n.key === 'raider_quip' && n.who && (!rid || n.who === rid));
function league(S) {
  const st = local('rivals', { by: 'nw', f: 'all' }), L = board(), me = L.find((r) => r.id === 'P'), up = L[me.rank - 2], dn = L[me.rank], R = [...L].sort((a, b) => (st.by === 'nw' ? a.rank - b.rank : st.by === 'chg' ? b.chg1 - a.chg1 : (b.id !== 'P' ? b.mood : 9) - (a.id !== 'P' ? a.mood : 9))).map((r, i) => ({ ...r, rank: i + 1 })), max = Math.max(1e-6, ...L.map((r) => (st.by === 'nw' ? r.nw : Math.abs(r.chg1)))), Q = quips(S).reverse().filter((n, i, a) => a.findIndex((x) => x.line === n.line) === i).slice(0, 5);
  const truces = L.filter((r) => r.truce), open = S.inbox.filter((m) => m.rid && !m.done && m.acts?.length);
  return h('div.grid',
    h('div.w8.col', panel(null, h('div', h('div.row.mb', { style: { justifyContent: 'space-between' } }, h('p.serif', { style: { fontSize: '18px', lineHeight: 1.3, margin: 0, flex: '1 1 260px' } }, up ? `${money(Math.max(0, up.nw - me.nw))} more and you pass ${up.name}.` : 'There is nobody ahead of you, which leaves only the one behind.', dn && h('span.mut', ` ${dn.name} is ${money(me.nw - dn.nw)} behind.`)), seg(Object.entries(SORTS), st.by, (v) => { st.by = v; G.rerender(); }, { label: 'Rank by' })), h('div', R.map((r) => row(r, st, max))))),
      phone() ? null : h('p.sm.mut', { style: { margin: '0 4px' } }, 'Rivals’ fortunes are marked to market every day, as yours is. Open one for a dossier.')),
    h('div.w4.col', { style: { gap: '14px' } },
      open.length > 0 && panel('Waiting for you', h('div', open.map((m) => h('div.rv-q', { key: m.id }, Portrait(S.ents[m.rid], 46), h('div', h('p', m.subj), h('a.sm', { onclick: () => G.openLetter(m.id) }, 'Read and answer')))))),
      panel('Overheard', Q.length ? h('div', Q.map((n) => h('div.rv-q', { key: n.id }, Portrait(S.ents[n.who], 46), h('div', h('p', `“${n.line}”`), h('small', S.ents[n.who].name, `, ${shortDate(S, n.d)}`, n.cos?.[0] && [', on ', coLink(n.cos[0])]))))) : empty('Nobody has mentioned you yet', 'They will. Take something they wanted.')),
      truces.length > 0 && panel('Truces', kv(truces.map((r) => [r.name, `until ${fmtDate(S, r.truce)}`])))));
}

// ---------- a dossier ----------
const hush = () => document.getElementById('toasts')?.replaceChildren();
function lunchSheet(rid) {
  const S = G.S, e = S.ents[rid]; let said = null; hush();
  modal({ title: said ? 'After lunch' : `Lunch with ${e.short}`, size: 'slim', body: () => { const next = (e.lunch ?? -999) + DAYS_QTR, wait = next > S.day && !said; return h('div.col', h('div.row.top', { style: { flexWrap: 'nowrap', gap: '14px' } }, Portrait(e, 96), h('div', said ? h('p.serif', { style: { fontSize: '18px', lineHeight: 1.36 } }, said.msg) : h('p.serif', { style: { fontSize: '17px', lineHeight: 1.36 } }, `You pay. ${e.short} thinks a little better of you afterwards, and may let slip which company has been on the desk lately.`))),
    !said && kv([['The bill, with wine', '$50k'], ['Mood today', h('span', { class: moodTone(e.mood || 0) }, moodWord(e.mood || 0))], ['Your cash', money(S.ents.P.cash)], ['Next free table', wait ? `${fmtDate(S, next)}` : 'Today']]),
    !said && (wait ? note(`You had lunch this quarter. Twice would be noticed. Try after ${fmtDate(S, next)}.`, 'warn') : S.ents.P.cash < .05 && note('You cannot cover the bill, and the bill is where these things are decided.', 'warn')),
    said?.hint && note(h('span', `${S.cos[said.hint].name} is worth a look before it is worth a headline.`), 'up')); },
  foot: (close) => said ? [btn('Done', close), said.hint && btn(`Open ${S.cos[said.hint].name}`, () => { closeModal(true); G.go('company', said.hint); }, { c: 'pri' })].filter(Boolean) : [btn('Not today', close), btn('Book the table for $50k', () => { const r = G.act({ type: 'rival.lunch', rid }, { quiet: true }); if (r.ok) said = r; drawModal(); }, { c: 'pri', off: (e.lunch ?? -999) + DAYS_QTR > S.day || S.ents.P.cash < .05 })] });
}
function truceSheet(rid) {
  const S = G.S, e = S.ents[rid]; let said = null; hush();
  modal({ title: `A truce with ${e.short}`, size: 'slim', body: () => { if (said) return h('div.row.top', { style: { flexWrap: 'nowrap', gap: '14px' } }, Portrait(e, 96), h('p.serif', { style: { fontSize: '18px', lineHeight: 1.36 } }, said.msg)); const v = ai.previewTruce(S, rid); return h('div.col', h('div.row.top', { style: { flexWrap: 'nowrap', gap: '14px' } }, Portrait(e, 96), h('div', { style: { flex: 1 } }, h('div.sm.mut', 'Chance of agreement'), h('div', { style: { fontSize: '34px', fontWeight: 640, lineHeight: 1.1 } }, v.ok ? pct(v.odds, 0) : v.until ? 'Agreed' : 'None'), meter(v.ok ? v.odds : v.until ? 1 : 0, v.odds > .5 ? 'var(--up)' : 'var(--s2)'), h('p.sm', { style: { marginTop: '8px' } }, v.why))),
    h('div.rv-kv', kv([['Lasts until', fmtDate(S, v.until || S.day + DAYS_YR)], ['They stop', 'bidding for your companies, topping your offers, asking to be bought out'], ['You stop', 'bidding for theirs, or for what they are after']])),
    v.ok && note(`Breaking it costs their goodwill and some of your reputation, and ${e.short} will telephone people. A refusal closes the subject for a quarter.`)); },
  foot: (close) => said ? [btn('Close', close, { c: 'pri' })] : [btn('Leave it', close), btn('Propose a year’s truce', () => { const r = G.act({ type: 'rival.truce', rid }, { quiet: true }); if (r.ok) said = r; drawModal(); }, { c: 'pri', off: !ai.previewTruce(S, rid).ok })] });
}
function standing(S, e, D) {
  const m = D.mood, w = [...(D.rel || [])].reverse(), t = ai.previewTruce(S, e.id);
  return h('div', h('div.row', { style: { justifyContent: 'space-between', alignItems: 'baseline' } }, h('b', { class: moodTone(m), style: { fontSize: '19px' } }, moodWord(m)), D.truce && chip(`Truce to ${shortDate(S, D.truce)}`, 'up')), h('div.rv-md', { role: 'img', 'aria-label': `Mood ${num(m * 100)} on a scale from minus 100 to 100` }, h('i', { style: { left: clamp(50 + m * 50, 3, 97) + '%' } })), h('div.rv-ms', h('span', 'At war'), h('span', 'Fond of you')),
    w.length ? h('div.rv-why.mt', w.slice(0, 6).map((x) => h('div', { key: x.d + x.why }, h('b', { class: x.dm > 0 ? 'up' : 'down' }, x.dm > 0 ? '+' : '−'), h('span', x.why), h('span.sm.mut', shortDate(S, x.d))))) : h('p.sm.mut.mt', 'You have no history together. Lunch is one way to start one. Buying something they wanted is another.'),
    h('p.sm.mut', { style: { marginTop: '8px' } }, 'Grudges fade by half in about two years. A friendly rival sells for less, tenders sooner and is easier to make peace with.', t.ok && ` Asked for a truce today, ${e.short} would agree ${pct(t.odds, 0)} of the time.`));
}
function dossier(S, rid) {
  const e = S.ents[rid], D = memo('dos' + rid, () => ai.dossier(S, rid)), L = board(), r = L.find((x) => x.id === rid), me = L.find((x) => x.id === 'P'), q = quips(S, rid).at(-1), [sn, sl] = STYLE[e.style] || STYLE.value;
  const bids = S.deals.filter((d) => d.root === rid && S.cos[d.tgt] && (d.announced || S.cos[d.tgt].ctrl === 'P')), post = S.inbox.filter((m) => m.rid === rid && !m.done && m.acts?.length), past = pastDeals(S).filter((d) => d.root === rid && d.announced).slice(-6).reverse(), sue = !D.bust && memo('sue' + rid, () => previewSue(S, { eid: rid, kind: 'rival' }));
  const nq = e.nw.slice(-20), i0 = e.nw.length - nq.length, xs = nq.map((_, i) => (i0 + i) * DAYS_QTR + DAYS_QTR - 1), t0 = S.flags.t0 || 0;
  const vs = groupOf(S, 'P').map((k) => ({ k, s: groupStake(S, rid, S.cos[k]) })).filter((x) => x.s > .002), lend = D.debts.filter((d) => root(S, d.co) === 'P'), also = D.ctrl.filter((k) => !D.stakes.some((x) => x.co === k));
  const mail = post.length > 0 && h('div.w12.col', { key: 'mail' }, post.map((m) => letter(m))); // a letter from them comes first on a phone
  return h('div', { key: 'dos' + rid }, h('button.rv-back', { type: 'button', onclick: () => G.go('rivals') }, ic('chevron-right', 18), 'All rivals'),
    h('div.grid', h('section.panel.board.w8', h('div.rv-hero', Portrait(e, phone() ? 150 : 210), h('div', h('div.sm.mut', sn), h('h1', e.name), h('div.sm.mut', { style: { margin: '3px 0 8px' } }, e.firm), h('div.big', D.bust ? 'Failed' : money(D.nw)), !D.bust && h('div.sm', chg(r.chg1), h('span.mut', ' this year, '), `${ordinal(r.rank)} of ${L.length}`)),
      h('blockquote', `“${q ? q.line : D.line}”`, h('cite', q ? [fmtDate(S, q.d), q.cos?.[0] && S.cos[q.cos[0]] ? `, on ${S.cos[q.cos[0]].name}` : ', to a reporter'] : 'In conversation')))),
      phone() && mail, h('div.w4', h('div.row.acts.mb', !D.bust && btn('Take to lunch', () => lunchSheet(rid), { c: 'pri' }), !D.bust && btn(D.truce ? 'Truce agreed' : 'Propose a truce', () => truceSheet(rid), { ic: 'handshake' }), btn('Full report', () => G.go('reports', 'rival', { rid }), { ic: 'book' }), sue?.ok && btn('Sue', () => G.go('court'), { ic: 'gavel' })), panel('Between you', D.bust ? note(`${e.firm} is in administration. The administrator is not taking lunch.`) : standing(S, e, D))),
      !phone() && mail,
      (bids.length > 0 || vs.length > 0 || lend.length > 0) && panel('Needs watching', h('div.rv-why', bids.map((d) => { const c = S.cos[d.tgt]; return h('div', { key: d.id }, h('b.down', '!'), h('span', d.kind === 'proxy' ? 'Fighting for the board of ' : 'Bidding for ', coLink(c.id), d.kind !== 'proxy' && ` at ${px(offerVal(S, d))}, ${spct(offerVal(S, d) / c.px - 1)} on today’s price`), btn('See the deal', () => G.go('deals', d.id), { c: 'xs' })); }), vs.map((x) => h('div', { key: x.k }, h('b.down', '!'), h('span', `Owns ${pct(x.s)} of your company `, coLink(x.k)), S.cos[x.k].status === 'public' && btn('Buy it back', () => stockTicket(x.k, 1, { route: 'block', from: rid }), { c: 'xs' }))), lend.map((d) => h('div', { key: d.id }, h('b.down', '!'), h('span', `Holds ${pct(d.share, 0)} of the ${d.name} your company `, coLink(d.co), ' owes'), btn('Look at it', () => G.go('credit', d.id), { c: 'xs' })))), { w: 12 }),
      panel('Who this is', h('div.col', h('p.serif', { style: { fontSize: '16.5px', lineHeight: 1.42 } }, D.bio), h('p', { style: { fontSize: '14.5px' } }, h('b', sn + '. '), sl),
        [['Appetite for risk', D.risk, ['Careful', 'Moderate', 'Bold', 'Reckless']], ['Ruthlessness', D.ruth, ['Gentle', 'Firm', 'Hard', 'Merciless']], ['Patience', D.pat, ['None', 'Short', 'Long', 'Endless']]].map(([l, v, ws]) => h('div.rv-t', { key: l }, h('span', l), h('b', level(v, ws)), meter(v, 'var(--ink3)'))),
        h('div.row.gap6', h('span.sm.mut', 'Looks first at'), D.likes.map((i) => chip(IND[i]?.name || i)))), { w: 5 }),
      panel('What the street can see', table([{ k: 'name', label: 'Holding', cell: (x) => coCell(S.cos[x.co], 28, D.ctrl.includes(x.co) ? h('span.nw', x.co, ', runs it') : x.co) }, { k: 'v', label: 'Worth', fmt: 'money', m: 'main' }, { k: 'stake', label: 'Stake', fmt: 'pct', m: 'sub' }, { k: 'you', label: 'Yours', n: true, m: 'sub', sort: (x) => groupStake(S, 'P', S.cos[x.co]), cell: (x) => { const s = groupStake(S, 'P', S.cos[x.co]); return s > .0005 ? pct(s) : phone() ? null : ''; } },
        { k: 'ask', label: 'Asks', n: true, m: 'sub', sort: false, cell: (x) => { const Q = x.quote; return !Q?.px ? (phone() ? null : h('span.mut', 'not for sale')) : h('span', px(Q.px), h('span.mut', ` ${spct(Q.prem, 0)}`)); } }, { k: 'x', label: '', sort: false, m: 'act', cell: (x) => x.quote?.px && btn('Buy the block', () => stockTicket(x.co, 1, { route: 'block', from: rid }), { c: 'xs' }) }],
        memo('ask' + rid, () => D.stakes.map((x) => ({ ...x, quote: !D.bust && x.q > 0 && S.cos[x.co].status !== 'ch11' && root(S, x.co) !== 'P' || !D.bust && x.q > 0 && root(S, x.co) === 'P' ? quoteBlock(S, { co: x.co, from: rid, q: x.q }) : null }))), { id: 'rvh', sort: '-v', limit: phone() ? 5 : 12, onRow: (x) => G.go('company', x.co), empty: empty('No stake large enough to notice', 'Positions under five percent need not be disclosed, and are not.') }), { w: 7, sub: 'Disclosed or large positions' }),
      panel('Fortune', nq.length > 1 ? line({ series: [{ name: e.short, y: nq }, { name: 'You', y: xs.map((d) => (d < t0 ? null : ai.nwAt(S, 'P', d))) }], x: xs, xf: 'my', yf: 'money', h: 210, zero: true, label: `Net worth of ${e.name} and of you, by quarter` }) : empty('No record yet', 'Fortunes are recorded at the end of each quarter.'), { w: 7 }),
      h('div.w5.col', { style: { gap: '14px' } }, also.length > 0 && panel(`Also runs ${plural(also.length, 'company', 'companies')}`, h('div', also.map((k) => { const c = S.cos[k]; return h('div.row', { key: k, style: { padding: '6px 0', flexWrap: 'nowrap', borderTop: '1px solid var(--line)', cursor: 'pointer' }, onclick: () => G.go('company', k) }, coCell(c, 26, h('span', { style: { display: 'block' } }, IND[c.ind].name)), h('div.sp'), statusChip(c)); })), { c: 'rv-ctl' }),
        D.debts.length > 0 && panel('Debt held in size', table([{ k: 'n', label: 'Loan or bond', cell: (x) => h('span', h('span.b', S.cos[x.co].name), h('div', h('small', x.name))) }, { k: 'share', label: 'Of the issue', fmt: 'pct', m: 'main' }, { k: 'px', label: 'Price', n: true, m: 'sub', cell: (x) => num(S.debts[x.id].px * 100, 1) }], D.debts, { id: 'rvd', sort: '-share', limit: 8, onRow: (x) => G.go('credit', x.id) })),
        past.length > 0 && panel('Bids of late', h('div.rv-why', past.map((d) => h('div', { key: d.id }, h('b', { class: d.out === 'done' ? 'up' : 'mut' }, d.out === 'done' ? '✓' : '×'), h('span', d.tgtName, h('span.sm.mut', d.out === 'done' ? `, won${d.eqv ? ` for ${money(d.eqv)}` : ''}` : d.why ? `, ${/^lost/.test(d.why) ? d.why : `lost: ${d.why}`}` : ', lost')), h('span.sm.mut', shortDate(S, d.d1)))))))));
}

// ---------- the lenders ----------
const KIND = { clo: 'Loan fund (CLO)', distressed: 'Distressed fund', private: 'Private lender', mutual: 'Bond fund', insurer: 'Insurer', bankdesk: 'Bank loan desk' };
const TRAIT = [['aggr', 'Fights'], ['coop', 'Joins'], ['lit', 'Sues'], ['par', 'Wants par']];
const LEAD = { // how the engine's lenders lean on each kind of question: temperament first, mandate second
  ae: ['An extension at par', (f) => ({ clo: .3, bankdesk: -.35, distressed: -.3 }[f.fk] ?? .12) + (f.coop - .5) * .4, (f) => ({ clo: 'An extension keeps the loan at par in the test.', bankdesk: 'Wants its money back, not a longer friendship.', distressed: 'Was hoping for the maturity to be missed.' }[f.fk] || 'Content to be paid more for longer.')],
  up: ['An uptier that includes it', (f) => f.aggr * .6 - (f.coop - .5) * .9, (f) => (f.aggr > .5 ? 'Has done this before. A seat in the steering group usually settles it.' : f.coop > .5 ? 'Uneasy about what is being done to the others.' : 'Untroubled by the fate of the others.')],
  cut: ['An exchange below par', (f) => .15 - f.par * .75, (f) => (f.par > .5 ? 'Carries the loan at par and dislikes the haircut.' : 'Bought at a discount, so a haircut may still be a profit.')],
  pik: ['Interest paid in paper', (f) => (['clo', 'insurer', 'mutual'].includes(f.fk) ? -.5 : 0), (f) => (['clo', 'insurer', 'mutual'].includes(f.fk) ? 'Cannot pay its own investors in kind.' : 'Will take paper if the rate is right.')],
  eq: ['Shares instead of debt', (f) => ({ clo: -.8, insurer: -.7, bankdesk: -.8, mutual: -.25, distressed: .45 }[f.fk] ?? -.05), (f) => ({ distressed: 'Bought the paper for the stock.', mutual: 'Can hold the shares, without enthusiasm.', private: 'Would rather have the keys than the certificate.' }[f.fk] || 'Is not permitted to own much equity and would not know where to put it.')],
};
const lean = (x) => (x > .35 ? ['For', 'up'] : x > .1 ? ['Leans for', 'up'] : x > -.1 ? ['Open', ''] : x > -.35 ? ['Leans against', 'down'] : ['Against', 'down']);
const bio = Object.fromEntries(FUNDS.map((f) => [f.id, f]));
const books = () => memo('books', (S) => { // what each fund holds, and where it meets the player
  const mine = new Set(groupOf(S, 'P')); const mineP = new Set(['P', ...mine]), met = new Set(mine); for (const k of mineP) for (const d in (S.ents[k] || S.cos[k]).port.debt) if (S.debts[d]) met.add(S.debts[d].co);
  return Object.values(S.ents).filter((e) => e.kind === 'credit').map((e) => { let v = 0, n = 0; const meet = []; for (const d in e.port.debt) { const D = S.debts[d], q = e.port.debt[d].q; if (!D || q < 1e-6) continue; v += q * D.px; n++; if (met.has(D.co)) meet.push({ D, q, share: q / Math.max(D.face, 1e-9), own: mine.has(D.co) }); } meet.sort((a, b) => b.own - a.own || b.share - a.share); return { id: e.id, e, v, n, meet }; }).sort((a, b) => b.v - a.v);
});
function lenders(S) {
  const st = local('rivals', { by: 'nw', f: 'all' }), B = books(), met = B.filter((x) => x.meet.length), srt = { size: (a, b) => b.v - a.v, aggr: (a, b) => b.e.aggr - a.e.aggr, coop: (a, b) => b.e.coop - a.e.coop, lit: (a, b) => b.e.lit - a.e.lit, par: (a, b) => b.e.par - a.e.par }; st.ls ||= 'size'; if (!met.length) st.f = 'all';
  const L = [...(st.f === 'met' ? met : B)].sort(srt[st.ls]);
  return h('div.col', h('p.mut', { style: { margin: 0, maxWidth: '78ch' } }, 'Sixteen funds own most of the debt in the market. A ', term('liability-management', 'liability-management deal'), ' passes or fails on how these people vote, so it pays to know who fights, who signs and who sues.'),
    h('div.row', met.length > 0 && seg([['all', 'All sixteen'], ['met', `In your companies (${met.length})`]], st.f, (v) => { st.f = v; G.rerender(); }, { label: 'Which lenders' }), seg([['size', 'Largest'], ['aggr', 'Fights'], ['coop', 'Joins'], ['lit', 'Sues'], ['par', 'Wants par']], st.ls, (v) => { st.ls = v; G.rerender(); }, { label: 'Order by' })),
    panel(null, h('div', L.map((x) => h('button.rv-f', { type: 'button', key: x.id, onclick: () => G.go('rivals', x.id) }, Crest(x.e.name, 44), h('span.nm', h('b', x.e.name), h('small', KIND[x.e.fk])), h('span.am', h('b', money(x.v)), h('small', plural(x.n, 'issue'))),
      h('span.tr', TRAIT.map(([k, l]) => h('span', x.e[k] >= .6 ? h('b', l) : l, meter(x.e[k], x.e[k] >= .6 ? 'var(--ink)' : 'var(--ink3)')))), x.meet[0] && h('span.you', h('b', pct(x.meet[0].share, 0)), ` of the ${x.meet[0].D.name} at `, h('b', S.cos[x.meet[0].D.co].name), x.meet[0].own ? ', which is yours' : ', where you are a lender too', x.meet.length > 1 && h('span.mut', ` and ${x.meet.length - 1} more`)))))));
}
// Some of the funds hold municipal bonds as well, on that market's own register.
function towns(S, id) { const L = Object.values(S.muni?.bd || {}).filter((b) => b.h[id] > .01), v = L.reduce((s, b) => s + b.h[id] * b.px, 0); return v > .5 && h('p.sm', `Also holds ${money(v)} of municipal bonds, in ${plural(L.length, 'issue')}. `, btn('Municipal bonds', () => G.go('munis'), { c: 'xs' })); }
function fund(S, id) {
  const e = S.ents[id], F = bio[id] || {}, x = books().find((b) => b.id === id), pos1 = memo('fp' + id, () => Object.keys(e.port.debt).map((d) => { const D = S.debts[d]; if (!D) return null; const q = e.port.debt[d].q; return { id: d, D, co: S.cos[D.co], q, v: q * D.px, share: q / Math.max(D.face, 1e-9), px: D.px, you: ((S.ents.P.port.debt[d]?.q || 0) + sum(groupOf(S, 'P'), (k) => S.cos[k].port.debt[d]?.q || 0)) / Math.max(D.face, 1e-9) }; }).filter((p) => p && p.v > .01)), st = local('rv-fund', { v: 'big' });
  const R = st.v === 'big' ? pos1 : st.v === 'met' ? pos1.filter((p) => p.you > 0 || p.co.ctrl === 'P') : pos1.filter((p) => p.px < .85), live = S.lmts.filter((l) => l.stage === 'soliciting' && l.tbl[id]), groups = S.order.filter((k) => S.cos[k].coops?.some((p) => p.mem.includes(id))), suits = S.suits.filter((s) => s.status === 'open' && s.plf === id), T = [['aggr', 'Fights', ['Avoids trouble', 'Will argue', 'Fights for a seat', 'Leads the fight']], ['coop', 'Joins groups', ['Acts alone', 'Sometimes signs', 'Usually signs', 'Signs readily']], ['lit', 'Sues', ['Hardly ever', 'If pressed', 'Often', 'On principle']], ['par', 'Wants par back', ['Bought it cheap', 'Flexible', 'Prefers par', 'Par or nothing']]];
  return h('div', { key: 'fund' + id }, h('button.rv-back', { type: 'button', onclick: () => G.go('rivals', 'lenders') }, ic('chevron-right', 18), 'All lenders'),
    h('div.grid', h('section.panel.board.w7', h('div.rv-hero', Crest(e.name, phone() ? 92 : 132), h('div', h('div.sm.mut', KIND[e.fk]), h('h1', e.name), h('div.big', { style: { marginTop: '6px' } }, money(x.v)), h('div.sm.mut', `of debt, in ${plural(x.n, 'issue')}`)), F.lines && h('blockquote', `“${F.lines[e.aggr > .5 ? 'sue' : 'in'][0]}”`, h('cite', e.aggr > .5 ? 'On being left out of a deal' : 'On joining one')))),
      panel('Temperament', h('div.col', T.map(([k, l, ws]) => h('div.rv-t', { key: k }, h('span', l), h('b', level(e[k], ws)), meter(e[k], 'var(--ink3)')))), { w: 5 }),
      panel('How it would vote', h('div', Object.values(LEAD).map(([l, f, why]) => { const [w, c] = lean(f(e)); return h('div.rv-lean', { key: l }, h('b', { style: { fontWeight: 600 } }, l), chip(w, c), h('small', why(e))); }), h('p.sm.mut.mt', 'Before price, which moves everyone. The Liability lab counts actual votes on actual terms.')), { w: 5 }),
      h('div.w7.col', { style: { gap: '14px' } }, panel('Who it is', h('div.col', h('p.serif', { style: { fontSize: '16.5px', lineHeight: 1.42 } }, F.bio), ['distressed', 'private'].includes(e.fk) && note('Writes cheques for new money. Worth calling before you launch, and before somebody else does.'), towns(S, id), e.lit > .5 && note('Keeps litigators on retainer. Leave it outside a deal and expect a complaint.', 'warn'), Math.abs(e.rel || 0) > .03 && h('p.sm', e.rel < 0 ? 'Remembers that you left the others in the lurch.' : 'Remembers you kindly.'))),
        (live.length > 0 || groups.length > 0 || suits.length > 0) && panel('Busy with', h('div.rv-why', live.map((l) => { const t = l.tbl[id]; return h('div', { key: l.id }, h('b', l.signed[id] ? '✓' : '?'), h('span', coLink(l.co), l.signed[id] ? ': has signed' : l.refused[id] ? ': has refused' : t.role === 'outsider' ? ': was not invited' : `: asked, ${lean(t.lean)[0].toLowerCase()}`), btn('Votes', () => G.go('lmt', l.co), { c: 'xs' })); }), groups.map((k) => h('div', { key: 'g' + k }, h('b', '&'), h('span', 'Bound by a ', term('cooperation-agreement', 'cooperation agreement'), ' at ', coLink(k)), btn('Lab', () => G.go('lmt', k), { c: 'xs' }))), suits.map((s) => h('div', { key: s.id }, h('b.down', '§'), h('span', s.title), h('span.sm.mut', `trial ${shortDate(S, s.due)}`)))))),
      panel('What it holds', h('div.col', h('div', seg([['big', 'Largest'], ['dis', 'Under 85'], ['met', 'With you']], st.v, (v) => { st.v = v; G.rerender(); }, { label: 'Which holdings' })), table([{ k: 'n', label: 'Loan or bond', sort: (p) => p.co.name, cell: (p) => h('span', h('span.b', p.co.name), p.co.ctrl === 'P' && h('small.up', ' yours'), h('div', h('small', p.D.name))) }, { k: 'v', label: 'Worth', fmt: 'money', m: 'main' }, { k: 'share', label: 'Of the issue', fmt: 'pct', m: 'sub' }, { k: 'px', label: 'Price', n: true, m: 'sub', cell: (p) => num(p.px * 100, 1) }, { k: 'you', label: 'You', n: true, m: 'sub', cell: (p) => (p.you > .0005 ? pct(p.you) : phone() ? null : '') }, { k: 'x', label: '', sort: false, m: 'hide', cell: (p) => p.D.kind !== 'RCF' && btn('Buy some', () => debtTicket(p.id, 1), { c: 'xs' }) }], R, { id: 'rvf' + st.v, sort: st.v === 'big' ? '-v' : '-share', limit: 14, onRow: (p) => G.go('credit', p.id), empty: st.v === 'met' ? empty('Your paths have not crossed', 'You neither run nor lend to anyone this fund has lent to.') : 'Nothing at that price.' })), { w: 12 })));
}

export default {
  id: 'rivals', nav: 'Rivals', icon: 'person',
  render(id) {
    const S = G.S, e = id && S.ents[id]; if (e?.kind === 'raider') return h('div', standCss(), dossier(S, id)); if (e?.kind === 'credit') return h('div', standCss(), fund(S, id));
    const tab = id === 'lenders' ? 'lenders' : 'league', L = board(), me = L.find((r) => r.id === 'P'), B = Object.values(S.ents).filter((x) => x.kind === 'credit').length;
    return h('div', standCss(), h('div.head', h('h1', tab === 'league' ? 'Rivals' : 'Lenders'), h('p.sub', { style: { maxWidth: 'none' } }, tab === 'league' ? `You are ${ordinal(me.rank)} of ${L.length}, with ${money(me.nw)}.` : `${B} funds, and how they behave when a borrower asks for something.`)), id && !['lenders', 'league'].includes(id) && h('div.mb', note('Nobody by that name is in the market.', 'warn')),
      tabs([['league', 'The league'], ['lenders', 'Lenders']], tab, (v) => G.go('rivals', v === 'lenders' ? v : null)), h('div', { key: tab }, tab === 'league' ? league(S) : lenders(S)));
  },
};
