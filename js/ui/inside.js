// What management tells him: the panel on the page of a company he runs or sits on the board of, the line for it under Empire, the pack behind them, and the sheets for what he may do about it.
// Everything in here comes from inside() in js/engine/inside.js, which answers for companies he is inside of and for no others.
import { h, G, local, panel, btn, kv, note, term, modal, closeModal } from './kit.js';
import { inside, lines, short, role, duty, quietly, previewTell, previewBooks, previewResign, warning, wayOut, others, pressing, MAT } from '../engine/inside.js';
import { groupOf } from '../engine/ledger.js';
import { money, pct, spct, px, fmtDate, fmtMY, mult } from '../engine/util.js';

const CSS = `.in-l{display:grid;width:100%;grid-template-columns:minmax(0,1fr);gap:1px;text-align:left;border:0;border-bottom:1px solid var(--line);background:none;color:inherit;font:inherit;padding:8px 0 9px;min-height:52px;cursor:pointer}.in-l:last-child{border-bottom:0}.in-l:active{background:var(--sunk)}.in-l b{font-weight:620;line-height:1.25}.in-l span{font-size:14px;line-height:1.35;color:var(--ink2)}.in-l span.up{color:var(--up)}.in-l span.down{color:var(--down)}
.in-p p{margin:0}.in-p .btn{min-height:44px}.in-s{display:grid;gap:13px}.in-s p{margin:0}.in-s h4{margin:0 0 5px}`;
const css = () => h('style', { key: 'in-css' }, CSS), day = (S, d) => fmtDate(S, d).replace(/ \d{4}$/, ''), hue = (x, at = .0005) => (x > at ? 'up' : x < -at ? 'down' : ''), secret = () => term('disclose-or-abstain', 'inside information');
export const insider = (S, c) => role(S, c); // 'control', 'board' or null

const grave = (S, I) => lines(S, I).filter((x) => ['books', 'trial', 'approach'].includes(x.k)); // what cannot wait for a table
function acts(S, id, I, o = {}) {
  const run = I.as === 'control'; if (I.books) return I.books.own ? [] : run ? [btn('Tell the market', () => booksSheet(id, 'tell'), { c: 'pri' }), I.books.quiet == null && btn('Say nothing', () => booksSheet(id, 'quiet'))] : [btn('Press the board', () => booksSheet(id, 'press'), { c: 'pri' }), btn('Resign', () => booksSheet(id, 'resign'))];
  return [run && I.trial?.got && I.pub && btn('Publish the trial', () => tellSheet(id, 'trial'), { c: 'pri' }), previewTell(S, { co: id }).ok && btn('Tell the market', () => tellSheet(id), { c: I.trial?.got || Math.abs(I.results.move) < MAT ? '' : 'pri' })];
}
export function insidePanel(id, o = {}) {
  const S = G.S, I = inside(S, id); if (!I) return null; const r = I.results, d = I.debt, still = Math.abs(r.move) < .01, m = (x) => h('span.mut', x), clean = warning(S, id)?.clean, mild = Math.abs(r.move) < MAT && !I.books && !I.trial?.got;
  return panel(I.as === 'control' ? 'What management tells you' : 'What the board is told', h('div.col.in-p', { style: { gap: '9px' } }, css(), grave(S, I).map((x) => note(x.t, x.tone === 'down' ? 'down' : x.tone === 'up' ? 'up' : 'warn')), I.books?.own && note('It is to be published within the week.', 'warn'),
    kv([I.pub && !I.books && [`Results, ${day(S, r.day)}`, still ? 'no surprise in them' : h('span', h('b', { class: hue(r.move) }, spct(r.move)), m(' on a share, to '), px(r.px))], I.pub && !I.books ? [h('span', term('ebitda', 'EBITDA'), ', a year'), h('span', h('b', money(I.ebitda)), m(', market has '), money(I.street))] : ['EBITDA, a year', money(I.books ? I.books.ebitda : I.ebitda)], I.pub ? !I.books && ['This quarter', h('span', h('b', money(r.run)), m(', expected '), money(r.est))] : ['This quarter', h('span', h('b', money(r.run)), r.was != null && m(`, a year ago ${money(r.was)}`))],
      [d.cov?.breaks ? 'Covenant' : 'Next loan due', d.cov?.breaks ? h('span.down', 'broken by the results') : d.due ? `${money(d.due.face)}, ${fmtMY(S, d.due.mat)}` : 'none']]),
    h('p.sm.mut', I.alone ? 'All of it is yours. Nobody outside to tell, and no reports to file for its shares.' : !I.pub ? others(I) : clean ? `Free, and ahead of the market. ${I.told ? `Published on ${day(S, I.told)}, so an ordinary trade is ordinary.` : 'Nothing important in it today, so an ordinary trade is ordinary.'}` : h('span', 'Free, and ahead of the market. It is ', secret(), '. ', wayOut(S, id, I))),
    h('div.row.acts', !mild && acts(S, id, I), btn('The whole pack', () => packSheet(id), { c: 'ghost' }))), { w: 12, key: 'inside', ...o });
}
// ---------- one line for each company ----------
export function insideList(o = {}) {
  const S = G.S, L = [...new Set([...groupOf(S, 'P'), ...Object.keys(S.flags.ma?.seats || {})])].map((id) => inside(S, id)).filter(Boolean); if (!L.length) return null; const st = local('in:list', { all: false }); pressing(L); const N = st.all ? L.length : 6;
  return panel('What management tells you', h('div', css(), L.slice(0, N).map((I) => { const s = short(S, I); return h('button.in-l', { type: 'button', key: I.co, onclick: () => packSheet(I.co) }, h('b', I.name, I.as === 'board' && h('span.mut', { style: { fontWeight: 400 } }, ', a seat on the board')), h('span', { class: s.tone }, `${s.t}.`)); }), L.length > N && h('div.c.mt', btn(`Show ${L.length - N} more`, () => { st.all = true; G.rerender(); }, { c: 'ghost' })), L.some((I) => I.pub) && h('p.sm.mut', { style: { margin: '9px 0 0' } }, 'Free, and ahead of the market. Shares in a company with news in it wait until the news is out.')), { w: 12, key: 'insides', ...o });
}

// ---------- the pack ----------
export function packSheet(id) {
  const S = G.S; if (!inside(S, id)) return;
  modal({ title: () => (role(S, S.cos[id]) === 'board' ? `The board papers of ${S.cos[id].name}` : `What management knows at ${S.cos[id].name}`), body: () => {
    const I = inside(S, id); if (!I) return note('You are no longer inside this company, and get no more papers.'); const c = I.debt.cov;
    return h('div.in-s', css(), lines(S, I).filter((x) => x.k !== 'debt').map((x) => (['earn', 'results'].includes(x.k) ? h('p.serif', { key: x.k, style: { fontSize: '16.5px', lineHeight: 1.38 } }, x.t) : note(x.t, x.tone === 'down' ? 'down' : x.tone === 'up' ? 'up' : 'warn'))),
      I.pub && !I.books && I.trial && !I.trial.got && note(`A drug trial reports on ${day(S, I.trial.due)}. Management gets the envelope a week or two before that, and so will you.`),
      !I.books && h('div', h('h4', 'EBITDA by division, a year'), kv(I.segs.map((s) => [s.name, h('span', h('b', money(s.e)), h('span.mut', I.pub ? ', market has ' : ' on sales of '), money(I.pub ? s.street : s.rev))]))),
      h('div', h('h4', 'Money'), kv([['Cash', money(I.debt.cash)], ['Undrawn credit', I.debt.line > .05 ? money(I.debt.line) : 'none'], ['Next loan due', I.debt.due ? `${money(I.debt.due.face)}, ${fmtMY(S, I.debt.due.mat)}` : 'none'], c && [h('span', term('maintenance-covenant', 'Covenant')), c.on ? `${mult(c.lev)} of ${mult(c.max)} allowed` : 'asleep until the revolver is drawn'], c?.on && Math.abs(c.will - c.lev) > .05 && ['On the true figures', h('span', { class: c.will > c.max ? 'down' : '' }, mult(c.will))]])),
      h('p.sm', I.alone ? quietly : I.pub ? duty : others(I)), I.pub && h('p.sm.mut', I.as === 'control' ? 'Whoever controls a company owes its other shareholders the same duty as its directors: disclose, or do not trade.' + (I.books ? '' : ' What is here about earnings may be published, once a quarter and not in the last week before results.') : 'A director’s papers belong to the company. Passing them on to a friend who trades is as bad as trading. ', I.as === 'board' && 'When control comes, so does the right to publish.'));
  }, foot: (close) => { const I = inside(S, id), a = I ? acts(S, id, I).filter(Boolean) : []; return [btn('Close', close), a[0] || I?.as === 'board' && !I.books && btn('Leave the board', () => resignSheet(id))].filter(Boolean); } });
}

// ---------- what he may do about it ----------
const did = (t) => (t.w ? `${t.w.dir > 0 ? 'bought' : 'sold'} protection on ${money(t.amt)} of its debt` : `${t.sd > 0 ? 'bought' : 'sold'} ${money(t.amt)} of its ${t.db ? 'bonds' : 'shares'}`);
export function tellSheet(id, what = 'guide') {
  const S = G.S, c = S.cos[id];
  modal({ title: what === 'trial' ? 'Publish the trial' : `Tell the market about ${c.name}`, size: 'slim', body: () => {
    const p = previewTell(S, { co: id, what }), I = p.I; if (!p.ok && !p.px1) return note(p.msg); const move = h('span', { class: hue(p.move) }, spct(p.move));
    return h('div.in-s', css(), h('p.serif', { style: { fontSize: '17px', lineHeight: 1.36 } }, p.msg), kv([['A share today', px(p.px0)], ['Once it is out, about', h('span', h('b', px(p.px1)), ' (', move, ')')], what === 'guide' && ['The market believes', `${money(I.street)} a year`], what === 'guide' && ['The company will say', h('b', `${money(I.ebitda)} a year`)], ['Your shares gain or lose', h('span', { class: hue(p.yours) }, (p.yours > 0 ? '+' : '') + money(p.yours))]]),
      p.ok && what === 'guide' && h('p.sm.mut', `The company says what it earns, and cannot say anything else: there is no box for hopes. Once a quarter. The results on ${day(S, I.results.day)} then hold only what has happened since.`), p.ok && p.pend.length > 0 && note(`You ${did(p.pend[0])} on ${day(S, p.pend[0].d)}, knowing this. Publishing does not mend that: the Commission will set that trade beside this price.`, 'down'), p.ok && what === 'guide' && I.debt.cov?.breaks && note('The banks will have these figures at the next quarter-end test, and on them the covenant is broken.', 'warn'), p.ok && !p.pend.length && h('p.sm.mut', 'Afterwards you know what everybody knows, and may trade. The six-month rule on round trips still applies.'));
  }, foot: (close) => { const p = previewTell(S, { co: id, what }); return [btn('Not now', close), btn('Publish it', () => { if (G.act({ type: 'in.tell', co: id, what }).ok) closeModal(); }, { c: 'pri', off: !p.ok })]; } });
}
const HOW = { tell: ['Tell the market today', 'Publish it', 'pri'], quiet: ['Say nothing', 'Say nothing', 'sell'], press: ['Press the board to publish', 'Put it in writing', 'pri'], resign: ['Leave the board and say nothing', 'Resign', ''] };
export const booksRows = (p) => [['A share today', px(p.px0)], ['Once it is out, about', `${px(p.px1)} (${spct(p.move)})`], ['Your shares lose', money(-p.yours)], ['Suits, if it is published now', `for about ${money(p.now.amt)}`], p.now.heat > 0 && ['The Commission, if published now', `${p.now.heat} points more interested`], ['Suits, if it is found later', `for about ${money(p.later.amt)}${p.later.him ? ', and one against you' : ''}`], p.later.heat > 0 && ['The Commission, if found later', `${p.later.heat} points more interested`]];
export function booksSheet(id, how) {
  const S = G.S; modal({ title: HOW[how][0], size: 'slim', body: () => { const p = previewBooks(S, { co: id, how }); return p.ok ? h('div.in-s', css(), h('p.serif', { style: { fontSize: '17px', lineHeight: 1.36 } }, p.msg), kv(booksRows(p)), how === 'quiet' && note(h('span', 'The next report repeats figures you know to be false. That is ', term('securities-fraud', 'fraud'), ' of your own, and not something you inherited.'), 'down')) : note(p.msg); },
    foot: (close) => [btn('Back', close), btn(HOW[how][1], () => { if (G.act({ type: 'in.books', co: id, how }).ok) closeModal(how === 'resign'); }, { c: HOW[how][2], off: !previewBooks(S, { co: id, how }).ok })] });
}
function resignSheet(id) { const S = G.S, p = previewResign(S, { co: id }); modal({ title: 'Leave the board', size: 'slim', body: () => h('p.serif', { style: { fontSize: '17px' } }, p.msg), foot: (close) => [btn('Stay', close), btn('Resign', () => { if (G.act({ type: 'in.resign', co: id }).ok) closeModal(true); }, { off: !p.ok })] }); }
