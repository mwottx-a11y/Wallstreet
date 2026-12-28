// The lessons and explanations as data, and the ways to find them. The outline below is the whole course; a slot nobody has written yet
// is simply not shown. How to write one: docs/LEARN.md. Nothing here draws from S.rng or writes to S.
import { VALUES } from './values.js';
import { DEBT } from './debt.js';
import { TRADING } from './trading.js';
import { DEALS } from './deals.js';
import { PAGES, SHEETS } from './pages.js';
import { PAGES_DEBT, SHEETS_DEBT } from './pages-debt.js';
import { PAGES_TRADING, SHEETS_TRADING } from './pages-trading.js';
import { PAGES_DEALS, SHEETS_DEALS } from './pages-deals.js';
import { codexLookup } from '../data/codex.js';

export const GROUPS = [
  { id: 'values', title: 'What things are worth', slots: [
    ['company-cost', 'What a company costs', 'A share price is not the price of a company.'],
    ['cheap-or-dear', 'Cheap or dear', 'Prices against profits, and why a low number can be a trap.'],
    ['dollar-later', 'A dollar later is worth less', 'What next year’s money is worth today.'],
    ['one-or-many', 'One stock or many', 'What the index does for nothing, and what no spreading removes.']] },
  { id: 'debt', title: 'Debt', slots: [
    ['price-and-yield', 'Why a bond’s price falls when yields rise', 'The promise stays the same, so the price has to move.'],
    ['duration', 'Duration', 'How much it falls.'],
    ['credit-spread', 'What a credit spread pays you for', 'The odds of not being paid, times what would be lost.'],
    ['leverage', 'Borrowing cuts both ways', 'It makes good years better, and bad ones worse.'],
    ['who-is-paid-first', 'Who is paid first', 'The queue, and the place in it where the money runs out.'],
    ['when-it-cannot-pay', 'When it cannot pay', 'A deal with the lenders, or a judge.'],
    ['tax-free', 'Bonds the tax man leaves alone', 'What a lower yield is worth when all of it is kept.']] },
  { id: 'trading', title: 'Trading', slots: [
    ['selling-short', 'Selling what you do not own', 'A borrowed share, a fee, and a loss without a ceiling.'],
    ['calls-and-puts', 'Calls and puts', 'What they are worth on their last day.'],
    ['option-price', 'What an option costs', 'Time, volatility, and buying insurance.'],
    ['futures', 'Futures', 'A price today for something delivered later.']] },
  { id: 'deals', title: 'Deals', slots: [
    ['buying-it-all', 'Buying the whole company', 'Premium, control, and other people’s money.'],
    ['merger-gap', 'The gap after a bid', 'What the market thinks of the odds.']] },
];
const TEXT = { ...VALUES, ...DEBT, ...TRADING, ...DEALS };
export const SLOTS = GROUPS.flatMap((g) => g.slots.map(([id, title, line]) => ({ id, title, line, group: g.id }))).map((s, i) => ({ ...s, n: i + 1 })), SLOT = Object.fromEntries(SLOTS.map((s) => [s.id, s]));
export const LESSONS = SLOTS.filter((s) => TEXT[s.id]).map((s) => ({ ...s, ...TEXT[s.id] })), LESSON = Object.fromEntries(LESSONS.map((l) => [l.id, l])); // those that are written, in order
export const STRAY = Object.keys(TEXT).filter((k) => !SLOT[k]); // a lesson whose name is not in the outline. The test wants none
export const after = (id) => LESSONS[LESSONS.findIndex((l) => l.id === id) + 1] || null;

let byTerm = null; // codex entry -> the lessons that cover it
export function lessonsOn(term) { if (!byTerm) { byTerm = new Map(); for (const l of LESSONS) for (const c of l.codex) { const k = codexLookup(c)?.id; if (k) byTerm.set(k, [...(byTerm.get(k) || []), l]); } } return byTerm.get(term) || []; }
export function findLessons(q) { // for the search box. 0 a title that starts so, 1 a word of it, 2 a term it covers
  q = q.toLowerCase(); if (q.length < 2) return []; const rank = (l) => { const t = l.title.toLowerCase(); return t.startsWith(q) ? 0 : t.includes(q) ? 1 : q.length > 2 && l.codex.some((c) => { const e = codexLookup(c); return e && [e.term, ...e.aka].some((x) => x.toLowerCase().startsWith(q)); }) ? 2 : 9; };
  return LESSONS.map((l) => ({ l, s: rank(l) })).filter((x) => x.s < 9 || q === 'learn' || q === 'lesson' || q === 'lessons').sort((a, b) => a.s - b.s || a.l.n - b.l.n);
}

// ---------- explanations ----------
export const NOTES = [...PAGES, ...PAGES_DEBT, ...PAGES_TRADING, ...PAGES_DEALS].sort((a, b) => !!b.when - !!a.when); // one that asks for a particular view goes before the general one
export const TICKETS = { ...SHEETS, ...SHEETS_DEBT, ...SHEETS_TRADING, ...SHEETS_DEALS };
export const noteOn = (S, id, p, x) => NOTES.find((e) => { try { return e.page === id && (!e.when || e.when(S, p, x)); } catch { return false; } }) || null; // asked on every repaint, so a when() only looks things up
