// Newswire and the player's inbox. Headlines come from templates in data/newsdesk.js.
import { HEADLINES } from '../data/newsdesk.js';
import { pick } from './util.js';
import { uid } from './ledger.js';

const TONE = { earnings_beat: 1, guidance_up: 1, div_raise: 1, div_init: 1, buyback: 1, upgrade: 1, breakthrough: 1, trial_win: 1, contract_win: 1, lawsuit_win: 1, tender_launch: 1, tender_raise: 1, expansion: 1, recession_end: 1, rally: 1, credit_thaw: 1, market_up: 1, sec_clear: 1, antitrust_clear: 1, strike_end: 1, ch11_exit: 1, infl_cool: 1, rate_cut: 1,
  earnings_miss: -1, guidance_down: -1, div_cut: -1, offering: -1, downgrade: -1, fallen_angel: -1, recall: -1, trial_fail: -1, strike: -1, fraud: -1, lawsuit: -1, lawsuit_loss: -1, hack: -1, plant_fire: -1, merger_break: -1, antitrust_block: -1, antitrust_probe: -1, covenant_breach: -1, ch11_file: -1, ch11_invol: -1, ch11_liquidate: -1, missed_coupon: -1, recession_start: -1, infl_hot: -1, crash: -1, vix_spike: -1, credit_crunch: -1, sec_probe: -1, sec_charge: -1, margin_call: -1, market_down: -1, rate_hike: -1, liquidation: -1, lmt_rumor: -1, pv_flaw: -1 };

export function fillTpl(str, tok) { return str.replace(/\{(\w+)\}/g, (m, k) => (tok[k] != null ? String(tok[k]) : '')).replace(/\s{2,}/g, ' ').replace(/\s+([,.;:])/g, '$1').trim(); }

// news(S, 'earnings_beat', {co:'Acme', pct:'8%'}, {cos:['ACME'], imp:1})
//   imp 0 ticker only · 1 routine · 2 notable · 3 front page
// Pass {hl, body} in opts to bypass templates.
//
// Some templates say things that are not always so: that a filing was prepackaged, that somebody was left out. Those carry a condition,
// `if: {fact: value}`, and run only when the caller has passed that fact in opts.facts with that value (or one of a list of values). A fact
// nobody passed is not known, so with no facts only the neutral templates can run. FACTS in data/newsdesk.js lists the names by key.
export const fits = (t, facts = {}) => !t.if || Object.keys(t.if).every((k) => (Array.isArray(t.if[k]) ? t.if[k].includes(facts[k]) : t.if[k] === facts[k]));
const TYPES = ['prepack', 'prenegotiated', 'free-fall', '363']; // chapter 11 cases may say {type: 'prepack'} or {prepack: true}
export function templates(key, facts = {}) { const type = facts.type ?? TYPES.find((t) => facts[t] === true), f = type ? { ...facts, type } : facts; return (HEADLINES[key] || []).filter((t) => fits(t, f)); }
const dots = (t) => t.replace(/([^.])\.\.(?!\.)/g, '$1.'); // a firm called Something & Co. at the end of a sentence
export function news(S, key, tok = {}, opts = {}) {
  let hl = opts.hl, body = opts.body || '';
  if (!hl) {
    const pool = templates(key, opts.facts), t = pool.length ? pick(S, pool) : { h: key.replace(/_/g, ' ') + (tok.co ? ': {co}' : ''), b: '' };
    hl = fillTpl(t.h, tok); body = fillTpl(t.b || '', tok);
  }
  hl = dots(hl.charAt(0).toUpperCase() + hl.slice(1)); body = dots(body);
  const n = { id: uid(S, 'n'), d: S.day, key, hl, body, cos: opts.cos || [], imp: opts.imp ?? 1, tone: opts.tone ?? TONE[key] ?? 0 };
  S.news.push(n); if (S.news.length > 900) S.news.splice(0, S.news.length - 900);
  return n;
}

// A letter that needs (or merits) the player's attention. acts: [{label, act:{type,...}, tone?}]
// exp: day after which `def` (an action or null) is applied automatically. pause: stop the clock.
export function inbox(S, m) {
  const x = { id: uid(S, 'm'), d: S.day, from: 'Counsel', subj: '', body: '', acts: [], exp: null, def: null, pause: true, read: false, done: false, cos: [], ...m }; x.subj = dots(x.subj); x.body = dots(x.body);
  S.inbox.push(x); if (S.inbox.length > 300) S.inbox.splice(0, S.inbox.length - 300);
  return x;
}
