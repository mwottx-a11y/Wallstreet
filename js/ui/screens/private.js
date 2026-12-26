// Private companies: what is on offer, and who owns what. A company's own page is here too (company.js hands over anything with co.pv).
//   param = nothing | 'offer' | 'all'     the two views of the list
//   param = a process                     the company it is about
// Nothing here reads the accounts except through known() and closedBook(): what a page shows depends on what the player has been shown.
import { h, G, local, phone, panel, tabs, table, chip, note, empty, kv, term, btn } from '../kit.js';
import { Seal, wire, goCo } from '../parts.js';
import { known, closedBook, swell, hearsay, book, owed, paidOut, whyHurt, about, funds, ageOf, procOf } from '../../engine/priv.js';
import { overheads } from '../../engine/manage.js';
import { totalDebt } from '../../engine/ledger.js';
import { worksIn } from './company.js';
import { eyes, rankName } from '../../engine/valuation.js';
import { RESERVES, PRIVATE, houseShort } from '../../data/private.js';
import { IND } from '../../data/industries.js';
import { money, pct, num, mult, sum, fmtDate, fmtQtr, dateOf, DAYS_YR } from '../../engine/util.js';

const OWNER = { fam: 'Family', spn: 'Buyout fund', ven: 'Founders', esop: 'Employees', len: 'Lenders' }, HOOK = Object.fromEntries([...PRIVATE, ...RESERVES].map((x) => [x.t, x.hook]));
const CSS = `
.pv-list{display:grid}.pv-c{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:2px 11px;padding:13px 8px;margin:0 -8px;border-bottom:1px solid var(--line);cursor:pointer;border-radius:6px;align-items:start}.pv-c:last-child{border-bottom:0}.pv-c:active{background:var(--sunk)}
.pv-c .nm{font-weight:620;line-height:1.3}.pv-c .sm{color:var(--ink2);line-height:1.35}.pv-c .r{text-align:right;font-variant-numeric:tabular-nums;font-weight:620;white-space:nowrap}.pv-c .r small{display:block;font-weight:400;color:var(--ink2)}
.pv-c .w{grid-column:2/-1;margin-top:3px;line-height:1.4}.pv-c .w .chip{margin-right:7px}
.pv-say{font-family:var(--serif);font-size:17px;line-height:1.42;margin:0}.pv-val{font-size:15px;line-height:1.45;margin:0}
.pv-k{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.pv-k div{border-top:3px solid var(--line2);padding-top:6px;font-size:13.5px;line-height:1.3;color:var(--ink2)}.pv-k b{display:block;color:var(--ink2);font-weight:580}.pv-k .on{border-color:var(--ink)}.pv-k .on b{color:var(--ink)}
.pv-q{width:100%;table-layout:fixed;font-variant-numeric:tabular-nums}.pv-q th,.pv-q td{padding:6px 2px;text-align:right;font-size:13.5px}.pv-q th:first-child,.pv-q td:first-child{text-align:left;width:36%}
.pv-f{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px}.pv-f button.chip{min-height:42px;border:1px solid var(--line2);background:none;color:var(--ink);cursor:pointer;padding-inline:13px}.pv-f button.chip[aria-pressed=true]{background:var(--ink);color:var(--panel);border-color:var(--ink)}`;
const style = () => h('style', { key: 'css' }, CSS), short = (d) => fmtDate(G.S, d).replace(/ \d{4}$/, ''), year = (d) => dateOf(G.S, d).getUTCFullYear(), days = (n) => (n <= 0 ? 'today' : `in ${n} trading day${n === 1 ? '' : 's'}`), years = (x) => { const n = Math.max(1, Math.round(x)); return `${['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'][n] || n} year${n === 1 ? '' : 's'}`; };
const cap1 = (t) => t[0].toUpperCase() + t.slice(1), town = (c) => c.hq.replace(/, [A-Z]{2}$/, ''), range = (g) => `${about(g.lo)} to ${about(g.hi)}`;

// ---------- in words ----------
export function owners(S, c) { // who has it, in a sentence
  const v = c.pv, f = v.fund, w = v.who[0]; if (v.own === 'spn') { const x = funds(S, c); return `${f.n} ${f.cv ? 'moved it into a new fund in' : 'bought it in'} ${year(f.in)}${x.held >= 4 ? ` and has kept it ${years(x.held)}. A fund like that means to sell after four or five` : x.held < 1.5 ? ' and is still finding the light switches' : ''}.`; }
  if (v.own === 'len') return 'It belongs to the people who lent it money. They cut the debt, took the shares, and would rather have the money.'; if (v.own === 'esop') return `It belongs to a trust for the people who work there${v.who[1] ? `, apart from what ${v.who[1].n} kept` : ''}.`;
  if (v.own === 'ven') return `${cap1(w.n)} started it, and ${v.who.slice(1).map((x) => x.n).join(' and ')} paid for it.`; const n = v.who.length, a = ageOf(S, c, w); return n === 1 ? `${w.n}${a ? `, who is ${a},` : ''} owns all of it.` : `${w.n}${a ? `, who is ${a},` : ''} and ${v.who.slice(1).map((x) => x.n).join(' and ')} own it.`;
}
export function wants(S, c) { // and what they want, as far as anybody has been told
  const v = c.pv, p = procOf(S, c.id), t = v.hurt; if (t) return t.stage === 'court' ? (t.how === 'plan' ? 'It is in chapter 11, with a plan its lenders agreed beforehand. They are to own it, and its suppliers are to be paid.' : 'It is in chapter 11 and is to be sold by auction there. Its lenders may bid what they are owed.') : `${whyHurt(t)} Its lenders have begun to talk to one another.`;
  if (p) return v.own === 'fam' ? (v.feud ? 'They have agreed on one thing in years, which is to sell.' : ageOf(S, c, v.who[0]) > 75 ? 'There is nobody to take it on, and it is for sale.' : 'They have been asked before, and this time they said yes.') : v.own === 'spn' ? 'Its investors would like their money back, and it is for sale.' : v.own === 'ven' ? 'The next round would have been a hard one, so the whole is for sale.' : v.own === 'esop' ? 'The trust has to buy the shares of everyone who retires, and a great many are about to.' : 'It is for sale, and has been since the day they got it.';
  if (v.own === 'spn') { const a = funds(S, c).age; return a >= 10 ? 'The fund has run past its ten years, and its investors have been patient once already.' : a >= 9 ? 'The fund is near the end of its ten years.' : 'They say that it is not for sale. They say it at a price.'; }
  return v.own === 'fam' ? (v.feud ? 'They do not agree on who should run it.' : 'They say that it is not for sale.') : v.own === 'ven' ? 'They want to grow, and then to have grown.' : v.own === 'esop' ? 'They want to go on working there.' : 'It will be for sale before the year is out.';
}
export const lastly = (S, c) => { const l = c.pv.last; if (!l) return c.pv.own === 'fam' ? 'It has never been sold.' : 'Nobody has put a price on it.'; const y = year(l.d); return { round: `The last round, in ${y}, valued it at ${about(l.v)}.`, sale: `It was last sold in ${y}, for about ${about(l.v)}.`, vehicle: `Its fund sold it to itself in ${y}, at ${about(l.v)}.`, plan: `A court put ${about(l.v)} on it in ${y}.`, 363: `It was sold in chapter 11 in ${y}, at ${about(l.v)}.`, keys: `Its lenders took it in ${y}, when it was worth about ${about(l.v)}.` }[l.how]; };

// ---------- the list ----------
const open = (id) => ({ role: 'button', tabindex: 0, onclick: (e) => { if (!e.target.closest('a,button')) goCo(id); }, onkeydown: (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); goCo(id); } } });
function offer(S, p) { // one thing that is on offer
  const c = S.cos[p.co], v = c.pv, g = hearsay(S, c), left = p.due - S.day, court = v.hurt?.stage === 'court', bad = p.kind === 'hurt', D = bad ? sum(owed(S, c), (d) => d.face) : 0;
  return h('div.pv-c', { key: p.id, ...open(c.id) }, Seal(c.id, 34), h('div', h('div.nm', c.name), h('div.sm', `${town(c)} · ${IND[c.ind].name}`)), h('div.r', bad ? about(D) : range(g), h('small', bad ? 'is what it owes' : 'people guess')),
    h('div.w.sm', chip(court ? 'In court' : bad ? 'In trouble' : 'For sale', bad ? 'down' : 'up'), bad ? (court ? `${wants(S, c)} The judge rules ${days(left)}.` : `${whyHurt(v.hurt)} Its lenders decide ${days(left)}.`) : `${wants(S, c)} ${p.bank} is advising. Final offers are due ${days(left)}, on ${short(p.due)}.`));
}
function onOffer(S) {
  const L = [...S.pv.live].sort((a, b) => (b.kind === 'hurt') - (a.kind === 'hurt') || a.due - b.due); // trouble first: it does not wait
  return h('div.grid', panel(null, L.length ? h('div.pv-list', L.map((p) => offer(S, p))) : empty('Nothing is for sale this week', 'Or nobody has said so. Everybody who might is in the directory.', btn('See all the companies', () => { local('pv').tab = 'all'; G.rerender(); })), { w: 7 }), panel('The private wire', wire(S.pv.wire.slice(-12).reverse(), { bodies: true }), { w: 5 }));
}
function everybody(S, st) {
  const all = S.pv.order.map((i) => S.cos[i]), q = st.q.trim().toLowerCase(), own = (x) => all.filter((c) => c.pv.own === x).length, L = all.filter((c) => (!st.own || c.pv.own === st.own) && (!st.ind || c.ind === st.ind) && (!q || `${c.name} ${c.hq} ${IND[c.ind].name} ${c.pv.who.map((w) => w.n).join(' ')}`.toLowerCase().includes(q))).sort((a, b) => a.name.localeCompare(b.name));
  const inds = [...new Set(all.map((c) => c.ind))].sort((a, b) => IND[a].name.localeCompare(IND[b].name)), pick = (k, v) => () => { st[k] = st[k] === v ? '' : v; G.rerender(); };
  return h('div.grid', h('section.panel.w7', h('input', { type: 'search', id: 'pv-q', placeholder: 'Name, town, trade or owner', 'aria-label': 'Search private companies', value: st.q, oninput: (e) => { st.q = e.target.value; G.rerender(); } }),
    h('div.pv-f', { role: 'group', 'aria-label': 'Owner' }, Object.keys(OWNER).filter(own).map((k) => h('button.chip', { type: 'button', 'aria-pressed': String(st.own === k), onclick: pick('own', k) }, OWNER[k], ' ', String(own(k))))),
    h('div.mt', h('select', { id: 'pv-ind', 'aria-label': 'Trade', value: st.ind, onchange: (e) => { st.ind = e.target.value; G.rerender(); } }, [['', 'Every trade'], ...inds.map((i) => [i, IND[i].name])].map(([v, l]) => h('option', { value: v, selected: v === st.ind }, l)))),
    L.length ? h('div.pv-list.mt', L.map((c) => { const p = procOf(S, c.id); return h('div.pv-c', { key: c.id, ...open(c.id) }, Seal(c.id, 34), h('div', h('div.nm', c.name), h('div.sm', `${town(c)} · ${IND[c.ind].name}`), h('div.sm', OWNER[c.pv.own], c.pv.fund && `: ${houseShort(c.pv.fund.n)}`)), h('div.r', range(hearsay(S, c)), p && h('small', c.pv.hurt ? (c.pv.hurt.stage === 'court' ? 'in court' : 'in trouble') : 'for sale'))); }))
      : empty('Nobody by that name', 'There are other companies in the world, and some of them have not been noticed yet.', btn('Clear the search', () => { Object.assign(st, { q: '', own: '', ind: '' }); G.rerender(); }))), panel('The private wire', wire(S.pv.wire.slice(-20).reverse(), { bodies: true }), { w: 5 }));
}

// ---------- a company ----------
const STEPS = [['Hearsay', 'what anybody can tell you'], ['Book', 'what the seller says of it, to those who have signed a confidentiality agreement'], ['Accounts', 'four quarters and the loan documents, to those who send in accountants or lend to it'], ['Control', 'everything, once it is yours']];
const ladder = (k) => h('div', h('div.pv-k', STEPS.map(([t], i) => h('div', { class: i <= k ? 'on' : '', 'aria-current': i === k ? 'step' : null }, h('b', t)))), h('p.sm.mut', { style: { margin: '9px 0 0' } }, `So far, ${STEPS[k][1]}.`, k < 3 && ` Next, ${STEPS[k + 1][1]}.`));
const FLAWS = { site: 'There is something under the car park, and the law makes whoever owns the land pay to have it out.', tax: 'Sales tax was never collected in nine states. They will want it, with interest.', pension: 'It pays into a pension plan with other employers. Leaving would cost it, and nobody had asked how much.', books: 'Sales were booked early. The profit is smaller than the one in the book.', client: 'The largest customer has decided to leave, and has told everyone but the bank.' };
const closed = (S, c, what) => panel(null, empty(what, `${closedBook(S, c.id)} They are shown to somebody who has signed an agreement and sent in accountants, and to those who lend to it or own it.`));
const TABS = {
  overview(S, c) {
    const k = known(S, c), g = hearsay(S, c), v = c.pv, W = S.pv.wire.filter((n) => n.cos.includes(c.id)).slice(-8).reverse(), b = k >= 1 ? book(S, c) : null;
    return h('div.grid', panel('What it does', h('div.col', h('p.pv-say', c.desc), v.hook && HOOK[c.id] && h('p.sm.mut', { style: { margin: 0 } }, 'Said over lunch: ', HOOK[c.id]), kv([['Trade', IND[c.ind].name], ['Town', c.hq], ['Founded', String(c.founded)], ['Run by', c.ceo.name], ['Sales, roughly', about(g.sales)], ['Worth, people guess', range(g)]]), worksIn(S, c)), { w: b ? 6 : 7 }),
      b && panel(h('span', 'What the ', term('teaser-and-book', 'book'), ' says'), h('div.col', kv([['Sales', money(b.sales)], [term('quality-of-earnings', 'EBITDA as the seller has it'), money(b.stated)], ['of which added back', money(b.adds)], ['EBITDA without them', money(b.ebitda)], ['Debt', b.debt > .05 ? money(b.debt) : 'none'], ['The banker’s range, debt included', `${money(b.lo)} to ${money(b.hi)}`]]), h('p.sm.mut', { style: { margin: 0 } }, 'What is added back is what the seller says will not happen again. A book is written by the side that wants the money.')), { w: 6 }),
      panel('On the private wire', W.length ? wire(W, { bodies: true }) : h('p.mut', 'Nobody has written about it lately. It has not complained.'), { w: b ? 12 : 5 }));
  },
  accounts(S, c) {
    if (closedBook(S, c.id)) return closed(S, c, 'The accounts are closed'); const Q = swell(c), e = eyes(S, c), o = overheads(S, c), n = (x) => num(x, Math.abs(x) < 100 ? 1 : 0), R = (l, f, cls) => h('tr', { class: cls }, h('td', l), Q.map((q) => { const x = typeof f === 'function' ? f(q) : q[f]; return h('td', { class: cls === 'tot' && x < -.05 ? 'down' : '' }, typeof x === 'string' ? x : n(x)); })), x = S.pv.seen[c.id], fl = known(S, c) === 3 ? null : x?.flaw;
    return h('div.grid', panel('The last four quarters', Q.length ? h('table.pv-q', h('thead', h('tr', h('th', '$ millions'), Q.map((q) => h('th', fmtQtr(S, q.d - 1).replace(/ 20/, ' ’'))))), h('tbody', R('Sales', 'rev'), R('EBITDA', 'ebitda', 'tot'), R('Margin', (q) => pct(q.ebitda / q.rev), 'sub'), R('Interest', (q) => -q.int), R('Tax', (q) => -q.tax), R('Net income', 'ni', 'tot'), R('Plant bought', 'cfx'), R('Paid to owners', 'div'), R('Cash', 'cash'), R('Debt', 'debt'))) : empty('No quarter has closed', 'Come back when one has.'), { w: 7 }),
      panel('What they come to', h('div.col', kv([['EBITDA, a year, at today’s rate', `${money(e.ebitda)}${e.err ? `, give or take ${pct(e.err, 1)}` : ''}`], ['According to', e.src], ['Overheads, share of sales', pct(o.pts)], ['An ordinary company in the trade', pct(o.peer)]]), note(o.pts > o.peer * 1.7 ? 'Somebody has stopped looking at the overheads. This is what a new owner is for.' : 'There is no fat on it to speak of. Whoever buys it will have to make more, and not only spend less.', o.pts > o.peer * 1.7 ? 'up' : ''), fl && note(FLAWS[fl], 'down')), { w: 5 }));
  },
  debt(S, c) {
    const k = known(S, c), t = c.pv.hurt; if (k < 2) return t ? h('div.grid', trouble(S, c)) : k === 1 ? panel('Debt', h('div.col', h('p.pv-say', totalDebt(S, c) > .05 ? `The book says that it owes ${money(totalDebt(S, c))}. The loan documents come with the accounts.` : 'The book says that it owes nothing.'))) : closed(S, c, 'What it owes is between it and its lenders');
    const D = c.debt.map((i) => S.debts[i]).filter((d) => d && (d.face > .005 || d.commit > 0)), L = sum(c.q, (q) => q.ebitda) * 1.1; if (!D.length) return panel(null, empty('No debt', 'It has never needed any, or has never been offered it.'));
    return h('div.grid', panel('Loans', table([{ k: 'name', label: 'Loan', cell: (d) => h('span', h('b', d.name), h('div', h('small', rankName(d.rank)))) }, { k: 'face', label: 'Owed', n: true, m: 'main', cell: (d) => (d.kind === 'RCF' ? `${money(d.face)} of ${money(d.commit)}` : money(d.face)) }, { k: 'cpn', label: 'Coupon', n: true, m: 'sub', cell: (d) => (d.fix ? pct(d.cpn, 2) : `S+${num(d.cpn * 1e4)}`) }, { k: 'mat', label: 'Due', fmt: 'my', m: 'sub' }], D, { id: 'pvd', nosort: true }), { w: 7 }),
      panel(h('span', 'The ', term('maintenance-covenant', 'covenant')), h('div.col', ...D.filter((d) => d.docs?.cov && !d.docs.cov.spring).map((d) => kv([['Debt over EBITDA may not pass', mult(d.docs.cov.max)], ['As the lenders reckon it, it stands at', L > 0 ? mult(totalDebt(S, c) / L) : 'no EBITDA'], ['Tested', 'every quarter']])), h('p.sm.mut', { style: { margin: 0 } }, 'There is no market in these loans. Whoever holds one is paid a point and a half a year for that.')), { w: 5 }));
  },
  owners(S, c) {
    const v = c.pv, x = funds(S, c), f = v.fund, k = known(S, c), P = k >= 2 || v.hurt ? paidOut(S, c) : [];
    return h('div.grid', panel('Who owns it', table([{ k: 'n', label: 'Owner', cell: (w) => h('span', h('b', cap1(w.n)), h('div', h('small', cap1([w.r, ageOf(S, c, w) && `${ageOf(S, c, w)} years old`].filter(Boolean).join(', '))))) }, { k: 'w', label: 'Part of it', n: true, m: 'main', cell: (w) => pct(w.w, 0) }], v.who, { id: 'pvw', nosort: true }), { w: 6 }),
      f && panel(h('span', 'The ', term('fund-life', 'two clocks')), h('div.col', kv([['The fund closed in', String(year(f.v))], ['Its ten years are up in', String(year(f.v + 10 * DAYS_YR))], ['It bought the company in', String(year(f.in))], ['Has kept it', years(x.held)], f.ext && ['Its investors', 'have given it another year']]), h('p.sm.mut', { style: { margin: 0 } }, 'A buyout fund has ten years to give the money back and keeps a company for four to seven. The nearer either clock is to striking, the likelier it is to sell.')), { w: 6 }),
      (k >= 2 || v.hurt) && taken(P));
  },
};
const taken = (P) => panel(h('span', 'What the owner has ', term('sponsor-dividends', 'taken out')), P.length ? table([{ k: 'd', label: 'When', cell: (x) => (x.kind === 'recap' ? fmtDate(G.S, x.d) : `During ${year(x.d)}`) }, { k: 'amt', label: 'Paid', fmt: 'money', m: 'main' }, { k: 'n', label: 'To', cell: (x) => cap1(x.n), m: 'sub' }, { k: 'kind', label: 'Out of', m: 'sub', cell: (x) => (x.kind === 'recap' ? 'new loans' : 'profits') }], [...P].reverse(), { id: 'pvft', nosort: true }) : h('p.mut', 'Nothing in the last four years that anybody has found.'), { w: 6 });
function trouble(S, c) { // who is owed what, and what the owner has had. Both are known to everybody as soon as the lenders start talking
  const L = owed(S, c), D = sum(L, (d) => d.face), t = c.pv.hurt; return [panel('Who is owed what', h('div.col', kv([...L.map((d) => [`${d.name.replace(/ due \d{4}$/, '')}, ${t.stage === 'court' ? 'claimed' : `due ${short(d.mat)} ${year(d.mat)}`}`, money(d.face)]), ['Suppliers and others, about', about(c.otherL)], ['In all', money(D + c.otherL)]]), h('p.sm.mut', { style: { margin: 0 } }, t.stage === 'court' ? 'Secured lenders come first. Everybody else who is owed money shares what is left, and the owner has whatever remains after that.' : `Nothing has been filed. If nobody turns up with money by ${short(t.due)}, the lenders will give it time or take it.`)), { w: 6 }), taken(paidOut(S, c))];
}
export function company(id) {
  const S = G.S, c = S.cos[id], v = c.pv; if (c.status === 'dead') return gone(S, c); const st = local('pvco', { tab: 'overview' }), t = v.hurt, p = procOf(S, id), g = hearsay(S, c), k = known(S, c);
  return h('div', style(), h('div.head', Seal(id, phone() ? 56 : 76), h('div', { style: { flex: '1 1 240px' } }, h('div.row.gap6', { style: { marginBottom: '7px' } }, h('span.mut', `${c.hq} · ${IND[c.ind].name}`), chip('Private'), t ? chip(t.stage === 'court' ? 'In court' : 'In trouble', 'down') : p && chip('For sale', 'up')), h('h1', c.name))),
    h('div.grid', h('section.panel.w12', h('div.col', h('p.pv-say', owners(S, c), ' ', wants(S, c)), h('p.pv-val', `${lastly(S, c)} `, h('b', `People who guess say ${range(g)}`), ', debt included.'), p && !t && note(`${p.bank} is selling it. Final offers are due ${days(p.due - S.day)}, on ${short(p.due)}. Several parties are interested, it says.`, 'up'), t && note(t.stage === 'court' ? `The judge rules ${days(t.due - S.day)}, on ${short(t.due)}.` : `Its lenders decide ${days(t.due - S.day)}, on ${short(t.due)}.`, 'down'))), t && trouble(S, c),
      panel(h('span', 'What you know of it'), ladder(k), { w: 12 })),
    h('div.mt', tabs([['overview', 'Overview'], ['accounts', 'Accounts'], ['debt', 'Debt'], ['owners', 'Owners']], st.tab, (x) => { st.tab = x; G.rerender(); })), TABS[st.tab](S, c));
}
function gone(S, c) {
  const x = c.pv.gone || {}, W = (S.pv?.wire || []).filter((n) => n.cos.includes(c.id)).slice(-8).reverse(); return h('div', style(), h('div.head', Seal(c.id, 56), h('div', { style: { flex: '1 1 240px' } }, h('span.mut', `${c.hq} · ${IND[c.ind].name}`), h('h1', c.name))),
    h('div.grid', panel('No longer on the register', h('div.col', h('p.pv-say', x.how === 'shut' ? `It ran out of money${x.d ? ` in ${year(x.d)}` : ''}. The people and the product were sold for what they fetched. The creditors were paid first, and the preferred after them.` : `A competitor bought it${x.d ? ` in ${year(x.d)}` : ''} and took the name off the door.`), h('p.sm.mut', { style: { margin: 0 } }, c.desc), h('div.row', btn('Others that are private', () => G.go('private', 'all')))), { w: 6 }), panel('On the private wire', wire(W, { bodies: true }), { w: 6 })));
}
export default {
  id: 'private', nav: 'Private', icon: 'folder',
  render(param) {
    const S = G.S, st = local('pv', { tab: 'offer', q: '', own: '', ind: '', at: null }); if (!S.pv) return empty('The register opens tomorrow', 'Run the clock for a day.'); const p = S.pv.live.find((x) => x.id === param); if (p) return company(p.co);
    if (param !== st.at) { st.at = param; if (['offer', 'all'].includes(param)) st.tab = param; } // the address chooses the view on arrival and leaves it alone afterwards
    return h('div', style(), h('div.head', h('h1', 'Private companies'), h('p.sub', `${S.pv.order.length} companies with no ticker, no price and no results day. `, term('private-market', 'How that works'))), tabs([['offer', `On offer${S.pv.live.length ? ` (${S.pv.live.length})` : ''}`], ['all', 'Everybody']], st.tab, (x) => { st.tab = x; G.rerender(); }), st.tab === 'all' ? everybody(S, st) : onOffer(S));
  },
};
