// Private companies, once somebody with a name takes an interest: signing for the book, sending in accountants, bidding against others, ringing an owner who is not selling, stepping into one that is failing,
// and what a purchase leaves behind it (cover, a later payment, whatever was wrong). The register itself, and what happens on it while nobody comes, is priv.js. The model is docs/PRIVATE_MODEL.md, sections 5 to 8.
//   S.pv.seen[co]  what the player has signed and paid for: { ca (day signed), lvl, d, exp, e, err, dep (how deep), flaw (found), cost (all he has spent on it), dig: {dep, due, as} }
//   p.mine         his sealed offer: { as, ev, debt, roll, note, earn, cover, d }. Fractions of the price for the parts, the price for the business and not for the shares, because debts and cash move until the day
//   S.pv.call      { co, d, due }, one owner a week. S.pv.outs: things he has asked an agent to sell. co.pv.paid, cover, earn, bills: after a purchase
// Dice here are the register's own (S.pv). Letters that answer something he did take a public number; those that nobody asked for are written in post(), on the private counter.
import { IND } from '../data/industries.js';
import { FIRMS } from '../data/people.js';
import { hash, mkRng, rnd, rndn, rint, chance, pick, clamp, sig, sum, money, pct, cents, fmtDate, DAYS_YR } from './util.js';
import { H } from './hooks.js';
import { news, inbox } from './news.js';
import { uid, ent, isCo, cash, moveShares, transferShares, cashOutEquity, moveDebt, reduceDebt, addDebt, debtsOf, totalDebt, root, nameOf, groupStake, groupOf, pos, refreshControl, accrued } from './ledger.js';
import { capital, equityValue, marketEV, trueEbitda, estEbitda, coRev, assetBeta, assetVol, annuity, yld, eyes, asKnown, known, waterfall, worth, carry, rankName } from './valuation.js';
import { runGrowth, minCash } from './company.js';
import { whole, PVP, startDeal, finPlan, purse, shoppers, stays, SELLER, newRegister } from './deals.js';
import { petition, tradeClaims } from './ch11.js';
import { mark as remark } from './manage.js';
import * as AI from './ai.js';
import { within, FLAW, TRADE, SAW, about, list, drop, procOf, ownerOf, rate, limit, floorOf, best, accounts, middling, handOver, dry, bizOf, moreTime, swell, trim, club, mark, breach, cleared, passTo } from './priv.js';

const no = (why, x = {}) => ({ ok: false, why, msg: why, warn: [], ...x }), C = (S, id) => (typeof id === 'string' && Object.hasOwn(S.cos, id) && S.cos[id].pv ? S.cos[id] : null), procById = (S, id) => S.pv?.live.find((p) => p.id === id) || null;
const day = (S, d) => fmtDate(S, d).replace(/ \d{4}$/, ''), days = (n) => `${n} trading day${n === 1 ? '' : 's'}`, cap1 = (t) => t[0].toUpperCase() + t.slice(1), first = (n) => n.replace(/^(Captain|Dr) /, '');
const pay = (S, as) => purse(S, as); // what could be wired without borrowing against what cannot be sold
const bank = (S, co, p) => p?.bank || FIRMS.bank[hash(co.id) % FIRMS.bank.length], his = (S, as) => root(S, as || 'P') === 'P';

// ---------- in and out of play ----------
// A company goes on the public list on the day somebody named comes to hold a part of it, and from then on it is an ordinary private company. Its owners' shares stand in the names the books have for a family and for a fund.
const OWNER = { fam: 'FAM', ven: 'FAM', spn: 'SPN' };
export function wake(S, id) {
  const co = S.cos[id], v = co.pv; if (!v?.quiet) return co; S.pv.order = S.pv.order.filter((i) => i !== id); S.order.push(id); delete v.quiet; co.q = swell(co); co.pd = [co.px]; const o = OWNER[v.own], e = estEbitda(co);
  co.mg.lev = clamp(sig(e > 0 ? totalDebt(S, co) / e : 0, 3), .1, 8); // the owner is content with what it owes, and managers stop paying it off as fast as they can
  if (o) { moveShares(S, o, co, co.shares, co.px); S.ents[o].port.eq[id].day = v.fund ? v.fund.in : v.d0; refreshControl(S, co); }
  if (v.hurt) { co.dis ||= { d: v.hurt.d, why: v.hurt.why }; co.dis.tried = 1; } // in default as it was, and its owner has asked for terms already
  return co;
}
const named = (S, co) => Object.keys(co.holders).find((k) => k !== 'FAM' && k !== 'SPN') || debtsOf(S, co).some((D) => Object.keys(D.holders).some((k) => k !== 'ST')) || Object.keys(co.owed || {}).some((k) => k !== 'ST');
export function idle(S, co) { return co.status === 'private' && !named(S, co) && !co.deal && !co.sol && !S.deals.some((d) => d.tgt === co.id || d.by === co.id) && !S.cases.some((c) => c.co === co.id && !c.outcome) && !S.lmts.some((l) => l.co === co.id && !l.done) && !S.suits.some((s) => s.status === 'open' && [s.co, s.dft, s.plf].includes(co.id)) && !Object.keys(co.port.eq).length && !Object.keys(co.port.debt).length; }
export function sleep(S, id) { // back to the register, when nobody named has anything left in it
  const co = S.cos[id]; for (const k of ['FAM', 'SPN']) { const p = S.ents[k].port.eq[id]; if (p) moveShares(S, k, co, -p.q, p.cost / p.q, { noTax: true }); } newRegister(S, co);
  for (const k of ['was', 'did', 'mem', 'own', 'tf', 'vol', 'dealV', 'fc', 'owed', 'fbDay', 'lmtCh', 'lmtTry', 'relist', 'sponsor', 'ipoFrom', 'insPref', 'formerCeo', 'rc', 'invDay', 'fresh', 'sol', 'lmt', 'lock', 'nm']) delete co[k];
  Object.assign(co, { ctrl: null, ctrlDay: 0, boardBy: null, par: null, deal: null, sent: 0, flow: 0, adv: .001, short: 0 }); co.mg.lev = .1; co.mg.bb = 0; delete co.mg.manual; co.pv.quiet = 1; for (const D of debtsOf(S, co)) { D.holders = D.face > 0 ? { ST: D.face } : {}; if (D.lenders) D.lenders = { ST: 1 }; if (D.kind === 'TL' && !D.pv) club(S, co, D); }
  S.order = S.order.filter((i) => i !== id); S.pv.order.push(id); trim(S, co); return co;
}
const run = (S, co) => { const c = co.ctrl; return c && c !== 'FAM' && c !== 'SPN' ? c : null; }; // who, with a name, runs it

// ---------- what he may do ----------
export const seen = (S, id) => S.pv.seen[id] || null, signed = (S, id) => { const x = seen(S, id); return x?.ca != null && S.day <= x.ca + DAYS_YR; };
const note = (S, id, x) => { S.pv.seen[id] = { ...S.pv.seen[id], ...x }; return S.pv.seen[id]; };
const spend = (S, id, as, x) => { cash(S, as, -x, 'fee'); if (S.cos[as]) S.cos[as].qx.fee += x; note(S, id, { cost: sig((S.pv.seen[id]?.cost || 0) + x, 4) }); };
const rep = (S) => S.ents.P.rep ?? 50;
const sale = (S, a) => { const p = a.proc ? procById(S, a.proc) : procOf(S, a.co); return p?.kind === 'sale' ? p : null; };

export function previewSign(S, a) { // {ok, why, msg, warn}
  const p = sale(S, a), co = p && S.cos[p.co]; if (!co) return no('Nothing is for sale there. Ring the owner first.'); if (signed(S, co.id)) return no(`You have signed already. It binds until ${fmtDate(S, seen(S, co.id).ca + DAYS_YR)}.`);
  if (rep(S) < 25) return no('The bank asked who you were, and then asked again.'); const need = .1 * marketEV(S, co), most = Math.max(pay(S, 'P'), ...groupOf(S, 'P').map((i) => pay(S, i))); if (most < need) return no(`The bank asked how you would pay a tenth of it, and you have ${money(Math.max(0, most))}.`);
  return { ok: true, why: null, co: co.id, msg: 'It is free, and it binds for a year.', warn: ['For a year nobody in your group may buy shares or loans in it from individuals, or ring its owner, except through the bank.'] };
}
function sign(S, a) { const P = previewSign(S, a); if (!P.ok) return P; note(S, P.co, { ca: S.day, lvl: Math.max(1, known(S, S.cos[P.co]) >= 2 ? 2 : 1) }); return { ok: true, co: P.co, msg: `Signed. The book on ${S.cos[P.co].name} is open: what it sells, what the seller says it earns, and what it owes.` }; }

export const DIG = { quality: { min: .05, k: .0015, days: 15, err: .025, sees: .35, name: 'Quality of earnings' }, full: { min: .25, k: .006, days: 25, err: .015, sees: .85, name: 'Full diligence' } }, GOOD = 130; // days: how long it takes. err: how far out it leaves the earnings. sees: the chance that it finds what is wrong. GOOD: trading days it is good for
export function previewDig(S, a) { // {ok, cost, due, late, err, sees}
  const p = sale(S, a), co = p && S.cos[p.co], Z = DIG[a.depth]; if (!Z) return no('Accountants come in two sizes.'); if (!co) return no('The room is shut. Nobody is selling it.'); if (!signed(S, co.id)) return no('The room is open to bidders. You have not signed anything.');
  const x = seen(S, co.id), as = a.as || 'P', cost = sig(Math.max(Z.min, Z.k * marketEV(S, co)), 2), due = S.day + Z.days, out = { cost, due, days: Z.days, err: Z.err, sees: Z.sees, late: due > p.due, name: Z.name };
  if (x.dig) return no(`The accountants are still in there. They are due out on ${day(S, x.dig.due)}.`, out); if (x.dep === 'full' && S.day <= x.exp || x.dep === a.depth && S.day <= x.exp) return no('They have been, and have told you what they found.', out); if (out.late) return no('The bids are due before the accountants are.', out);
  if (!his(S, as)) return no('That is somebody else’s money.', out); if (pay(S, as) < cost) return no(`They want ${money(cost)} before they pack.`, out); return { ...out, ok: true, why: null, co: co.id, msg: `${money(cost)}, and ${Z.days} trading days.`, warn: [] };
}
function dig(S, a) { const P = previewDig(S, a); if (!P.ok) return P; const co = S.cos[P.co], as = a.as || 'P'; spend(S, co.id, as, P.cost); note(S, co.id, { dig: { dep: a.depth, due: P.due, as } }); return { ok: true, cost: P.cost, due: P.due, msg: `${a.depth === 'full' ? 'Eleven people in quilted waistcoats have' : 'Four people in quilted waistcoats have'} gone to ${co.hq.split(',')[0]}. Expect a binder on ${day(S, P.due)}.` }; }
function dug(S, id) { // the binder arrives
  const co = S.cos[id], x = seen(S, id), Z = DIG[x.dig.dep], z = rndn(S.pv), u = rnd(S.pv); if (!co?.pv || co.status === 'dead') { delete x.dig; return; } const t = trueEbitda(co), v = co.pv, f = v.flaw && !v.flaw.out && u < Z.sees ? v.flaw.k : null, b0 = estEbitda(co);
  note(S, id, { lvl: 2, d: S.day, exp: S.day + GOOD, e: sig(t + Math.abs(t) * Z.err * z, 5), err: Z.err, dep: x.dig.dep }); delete S.pv.seen[id].dig; delete S.pv.seen[id].flaw; if (f) { S.pv.seen[id].flaw = f; v.flaw.seen = 1; } // the seller is told, and every other bidder
  const y = S.pv.seen[id], p = procOf(S, id), gap = y.e / Math.max(Math.abs(b0), 1e-6) - 1, fat = co.fat > .24;
  letter(S, co, { from: 'Your accountants', subj: `${co.name}: what the accounts say`, pause: !!p, exp: p ? p.due : null, acts: p ? [{ label: 'Open the accounts', act: { type: 'ui.go', to: ['company', id] } }] : [],
    body: `The book says that it earns ${money(b0 * (1 + v.adj))} a year, of which ${money(b0 * v.adj)} is things that will not happen again. We make it ${money(y.e)}, give or take ${pct(Z.err, 1)}: ${Math.abs(gap) < .01 ? 'about what the book has before the add-backs' : `${pct(Math.abs(gap), 0)} ${gap < 0 ? 'less' : 'more'} than the book has before the add-backs`}.\n\n${f ? `${FOUND[f]} We would take about ${money(middling(f) * marketEV(S, co))} off the price for it. The other side has the same report, and so, by now, will the other bidders.` : Z === DIG.full ? 'The lawyers read everything and found nothing they could put a figure on. They would like it noted that this is not the same as nothing.' : 'We were asked about the earnings and looked at the earnings. Nobody has been through the leases, the taxes or the pension plan.'}${fat ? '\n\nThe overheads are a good deal more than a company in this trade needs. Nobody there seems to have looked at them in years.' : ''}${p ? `\n\nFinal offers are due on ${day(S, p.due)}.` : ''}` });
}
const FOUND = { site: 'There is something under the car park, and the law makes whoever owns the land pay to have it out.', tax: 'Sales tax was never collected in nine states, and the nine states have computers now.', pension: 'It pays into a pension plan with other employers. Nobody has asked the plan what it would cost to leave (section 101(l) of ERISA lets an employer ask). We did.', books: 'Sales have been booked before they were made. The customers are real. The quarter was not.', client: 'The largest customer has decided to leave, and has told everybody except the bank.' };
const letter = (S, co, m) => { const x = inbox(S, { kind: 'private', cos: [co.id], pause: false, ...m }); x.co = co.id; return x; };

// ---------- the lender's file, on a piece of something that is failing ----------
const piece = (S, a) => { const p = a.proc ? procById(S, a.proc) : procOf(S, a.co), s = p?.kind === 'hurt' && p.stage !== 'court' ? p.sells?.find((x) => x.k === (a.k || 'loan')) : null, co = p && S.cos[p.co]; const left = !s ? 0 : s.k === 'loan' ? S.debts[s.debt]?.holders.ST || 0 : .6 * co.otherL; return s && Math.min(s.amt, left) >= .25 && co ? { p, s: { ...s, amt: Math.min(s.amt, left) }, own: s, co, D: s.k === 'loan' ? S.debts[s.debt] : null } : null; };
export const askFor = (S, co, s, amt = s.amt) => (s.k === 'loan' ? Math.max(.01, S.debts[s.debt].px - s.off) : tradeClaims(S, co, amt).px); // cents on the dollar, asked today
export function previewLook(S, a) {
  const q = piece(S, a); if (!q) return no('Nobody is offering that any more.'); const cost = sig(Math.max(.05, .002 * q.s.amt * askFor(S, q.co, q.s)), 2), x = seen(S, q.co.id), out = { cost, days: 3 };
  if (known(S, q.co) >= 2) return no('You hold some already. They send you the file.', out); if (x?.look) return no('The file is on its way.', out); if (pay(S, 'P') < cost) return no(`The lawyers want ${money(cost)} first.`, out); return { ...out, ok: true, why: null, co: q.co.id, msg: `${money(cost)}, and three days.`, warn: [] };
}
function look(S, a) { const P = previewLook(S, a); if (!P.ok) return P; spend(S, P.co, 'P', P.cost); note(S, P.co, { look: S.day + 3 }); return { ok: true, cost: P.cost, msg: `The lender’s file on ${S.cos[P.co].name} comes on ${day(S, S.day + 3)}: four quarters, the loan documents and a good many emails.` }; }
function looked(S, id) { const co = S.cos[id], x = seen(S, id); delete x.look; if (!co?.pv || co.status === 'dead') return; const t = trueEbitda(co), z = rndn(S.pv); note(S, id, { lvl: 2, d: S.day, exp: S.day + GOOD, e: sig(t + Math.abs(t) * .025 * z, 5), err: .025, dep: 'file' });
  letter(S, co, { from: 'Counsel', subj: `${co.name}: the lender’s file`, body: `It earned ${money(S.pv.seen[id].e)} over the last year on our reading, against ${money(totalDebt(S, co))} of debt. The accounts and the loan documents are on its page.` }); }

// ---------- ringing an owner ----------
const WEEK = 5;
export function previewCall(S, a) {
  const co = C(S, a.co), v = co?.pv; if (!co || co.status === 'dead') return no('There is nobody at that number.'); if (!v.quiet) return no(run(S, co) === 'P' ? 'It is yours. You could ring yourself.' : 'It has a good deal on its mind at the moment.');
  if (v.hurt) return no('Its owner is not taking calls. Its lenders are.'); if (procOf(S, co.id)) return no('It is for sale already. The bank would like you to ring the bank.'); if (signed(S, co.id)) return no('You signed something. It says that you ring the bank and not the owner.');
  const c = S.pv.call; if (c?.due > S.day) return no(`You have rung ${S.cos[c.co].name}, and are waiting to hear.`); if (c && S.day - c.d < WEEK) return no('One call a week. You are not selling windows.'); if (S.pv.cool[co.id] > S.day) return no(`They were asked in ${fmtDate(S, S.pv.cool[co.id] - 130).split(' ')[1]}. Families remember, and so do funds.`);
  if (rep(S) < 25) return no('They had heard of you, which was the difficulty.'); return { ok: true, why: null, co: co.id, msg: 'It costs nothing, and can be done once a week.', warn: ['They answer in a week or two: no, or a number. A no lasts six months.'] };
}
function call(S, a) { const P = previewCall(S, a); if (!P.ok) return P; const co = S.cos[P.co]; S.pv.call = { co: co.id, d: S.day, due: S.day + rint(S.pv, 5, 10) }; return { ok: true, msg: `You have rung ${ownerOf(co)} about ${co.name}. ${co.pv.own === 'fam' ? 'They will talk about it at dinner.' : co.pv.own === 'spn' ? 'They will take it to the committee, which is the same four people.' : co.pv.own === 'esop' ? 'The trustee has to ask somebody, and will.' : 'They will get back to you.'}` }; }
const extra = (S, co) => (co.pv.own === 'ven' ? PVP.vc : 0) + (co.pv.own === 'spn' && S.day - co.pv.fund.in < 3 * DAYS_YR ? .03 : 0); // a founder thinks of what it might become, and a fund that has just bought has promised its investors more
export const askOf = (S, co, p) => Math.max(whole(S, co, p.k), whole(S, accounts(co), p.k)); // what an auction would be expected to bring, less a little for being sure: the higher of what the book and the accounts support
const NO = { fam: ['We talked about it on Sunday. My grandfather would not have liked it, and he is on the wall. No.', 'No. Everybody asks when the spring is good. Ask us in a bad one, and the answer will still be no.', 'My sister says yes and I say no, and I have the stamp.'], spn: ['It is a wonderful company and not for sale at this point in its journey. We would of course look at a number. We looked, in our heads, at yours.', 'Our investors are patient. They have told us so, with a date.'], ven: ['We are heads down building. Also our last round had a number in it, and you would have to say a bigger one with a straight face.', 'We talked about it as a team. Nobody wanted to be the one who said yes.'], esop: ['The trustee thanks you. The members have been through this once, and it took eleven meetings.'], len: ['We are lenders. When we sell, there will be a bank, a book and a biscuit.'] };
function answered(S) { // {co}: no, or a number
  const c = S.pv.call, co = S.cos[c.co], v = co?.pv, P = S.pv; P.call = { co: c.co, d: c.d, due: null }; const u = rnd(P), z = rnd(P); if (!v?.quiet || v.hurt || procOf(S, co.id) || co.status === 'dead') return;
  const o = v.who[0], w = v.own === 'spn' ? v.fund.n : v.own === 'esop' ? 'The trustee' : cap1(o.n), odds = clamp(3 * rate(S, co), .1, .6), old = v.own === 'fam' && o.age && o.age + (S.day - v.d0) / DAYS_YR > 75;
  if (u >= odds) { P.cool[co.id] = S.day + 130; const L = NO[v.own] || NO.fam; letter(S, co, { from: w, subj: `${co.name} is not for sale`, body: L[Math.floor(z * L.length)] }); return; }
  const p = { id: uid(S, 'v'), co: co.id, kind: 'sale', called: 1, d0: S.day, due: S.day + 40, stage: 'open', bank: FIRMS.bank[hash(co.id) % FIRMS.bank.length], n: 0, k: sig(PVP.win - .01 + extra(S, co), 3), mine: null }; P.live.push(p); const val = money(sig(bizOf(S, co, askOf(S, co, p)), 3));
  letter(S, co, { from: w, subj: `${co.name}: a number`, pause: true, exp: p.due, acts: [{ label: 'Sign for the book', tone: 'good', act: { type: 'pv.sign', proc: p.id } }, { label: 'Let it go', act: { type: 'pv.pass', proc: p.id } }],
    body: `${{ fam: old ? 'I am not getting any younger and nobody here wants the desk. I had meant to be asked by somebody I knew.' : v.feud ? 'We have agreed on this, which has not happened before. Please be quick.' : 'We had not thought of selling. Then you rang, and we thought of it.', spn: 'We are not running a process. If we were, this is the number it would be about.', ven: 'We would have raised another round. This would be simpler, and there would be fewer people at it.', esop: 'The trust may not take less than a valuer says is adequate, and a valuer has been asked.', len: 'We never meant to own it.' }[v.own]}\n\nThe number is ${val} for the business, debts included. It moves with the market until somebody signs. We will talk to nobody else until ${day(S, p.due)}, and then we shall forget that you rang.` });
}
export function lapsed(S, p) { drop(S, p); S.pv.cool[p.co] = S.day + 130; } // he never came back to them
function pass(S, a) { const p = sale(S, a); if (!p) return no('That has gone already.'); const co = S.cos[p.co]; if (!p.called) { p.mine = null; return { ok: true, msg: `You are out of it. ${p.bank} says that it understands, and has written down that you said so.` }; } lapsed(S, p); return { ok: true, msg: `You have thanked ${ownerOf(co)}. They will not be rung again for six months.` }; }

// ---------- what a bid is worth ----------
// What each kind of seller thinks of being paid in something other than money, as a share of that part: null, and he will not have it. Escrow costs a fund, which has to hand the money to its investors.
export const LIKES = { fam: { roll: .05, note: 0, earn: 0, escrow: 0 }, spn: { roll: null, note: null, earn: null, escrow: -.06 }, ven: { roll: .08, note: 0, earn: .05, escrow: 0 }, esop: { roll: null, note: null, earn: null, escrow: 0 }, len: { roll: null, note: null, earn: null, escrow: -.06 } };
export const MOST = { roll: .30, note: .15, earn: .15, taste: .03 }, EARN = { t: 520, lo: .04, hi: .14, exp: .42 }; // the most of the price each part may be, and all tastes together. The later payment: on sales over two years, nothing at 4% growth, all of it at 14%, and 42 cents on the dollar in the middle of what may happen
const REFUSED = { roll: { spn: 'A fund cannot roll over. It has investors, and they have asked for money.', esop: 'The trust may only take money. A valuer has to be able to count it.', len: 'They have just stopped being its lenders, and will not begin again as its shareholders.' }, note: { spn: 'A fund that is winding up does not lend.', esop: 'The trust may not lend you the price.', len: 'They have lent to it once.' }, earn: { spn: 'A fund wants its money now, because its investors do.', esop: 'The trust may only take money. A valuer has to be able to count it.', len: 'They would rather have it today.' } };
export const COVER = { share: .1, days: 390, ret: .005, general: 3 * DAYS_YR, tax: 6 * DAYS_YR, rate: { quality: .035, full: .015 }, min: .15 }; // escrow: a tenth of the price for eighteen months. Policy: a limit of a tenth of the business, the first half per cent on him, three years for what is said in general and six for tax
export const pays = { escrow: (f) => f !== 'client', policy: (f, dep) => f === 'books' || f === 'tax' && dep === 'full' }; // what each answers for
// The business as he can judge it: the book, or his accountants' figures, less what they found.
export function judged(S, co) { const x = seen(S, co.id), k0 = capital(S, co), A = asKnown(S, co), E0 = marketEV(S, A), cut = x?.flaw && known(S, co) >= 2 ? middling(x.flaw) : 0; return { EV: E0 * (1 - cut), raw: E0, rest: k0.V - k0.EV, D: k0.D, vol: k0.vol, ebitda: eyes(S, co).ebitda, A }; }
// The chance that so much money, or its worth, is the best offer on the day. Others have been through the accounts. He may have only the book, or his own accountants' figure, so what he is unsure of is how far the truth
// is from what he sees. The same tries for every bid, so a higher one never looks worse. Nothing in it is hidden from him: what he cannot know is drawn.
export const BOOK = { sd: .09, over: .03 }; // how far the book is from the truth, in logs of what the company earns, and how much it flatters: measured on 276 sales
const TRIES = 1000, DRIFT = { ven: 1.7 }, wander = (S, co) => (DRIFT[co.pv.own] || 1.2) * assetVol(S, co); let kept = { key: '' }; // how much a business wanders until the day, measured on the register, as a multiple of its volatility. One time in twelve it is news, and more than twice that. Most of the time it creeps up a little, and what falls falls further
function field(S, co, p) {
  const x = seen(S, co.id), lv = known(S, co), key = `${S.seed}|${S.day}|${co.id}|${p.id}|${lv}|${x?.d}|${p.raid ? 1 : 0}|${S.nid}|${co.px}`; if (kept.key === key) return kept.t; const J = judged(S, co), R = mkRng('room'), acc = lv >= 2, sd = acc ? x?.err ?? .025 : BOOK.sd, mid = acc ? 0 : -BOOK.over, T = Math.max(0, p.due - S.day) / DAYS_YR, v = co.pv, vc = v.own === 'ven' ? PVP.vc : 0;
  const up = { ...J.A, segs: J.A.segs.map((s) => ({ ...s, mgn: s.mgn * 1.05 })) }, el = clamp((marketEV(S, up) / J.raw - 1) / .05, 0, 2), tame = Math.exp(-.5 * assetBeta(co) * S.mac.mkt), w = wander(S, co) * Math.sqrt(T), sees = acc && DIG[x?.dep]?.sees || 0, pf = x?.flaw ? 0 : .2 * (1 - sees) / (1 - .2 * sees), KS = Object.keys(FLAW);
  const at = (EV, q) => { const V = EV + J.rest; return Math.max(equityValue(V, J.D, J.vol), V * .0015, V + q * EV - J.D); }, out = [];
  for (let i = 0; i < TRIES; i++) {
    const EV = J.raw * (1 + el * (Math.exp(mid + sd * rndn(R)) - 1)) * Math.exp(w * (.15 + rndn(R) * (rnd(R) < 1 / 12 ? 2.4 : 1))), n = p.few ? 1 + Math.floor(rnd(R) * 3) : 2 + Math.floor(rnd(R) * 4), bad = rnd(R) < pf ? middling(KS[Math.floor(rnd(R) * KS.length)]) : 0, late = rnd(R) < (p.raid ? 1 : JOIN), M = EV * (.4 + .6 * tame); let top = .95 * at(EV, -9);
    for (let j = 0; j < 6; j++) { const t = rnd(R) < TRADE ? PVP.trade : 0, u = PVP.lo + (PVP.hi - PVP.lo) * rnd(R), z = rndn(R), s = rnd(R) < SAW, b = j === 5 ? .04 * (rnd(R) - .5) : 0; if (j >= n && !(j === 5 && late)) continue; const y = Math.min(at(EV, u + t + vc + b), at(M, PVP.hi + t + vc + b)) * Math.exp(.015 * z) - (x?.flaw ? middling(x.flaw) : s ? bad : 0) * EV; if (y > top) top = y; }
    out.push(top);
  }
  kept = { key, t: out.sort((a, b) => a - b) }; return kept.t;
}
export const oddsFor = (S, co, p, x) => oddsAt(field(S, co, p), x);
const oddsAt = (t, x) => { let a = 0, b = t.length; while (a < b) { const m = (a + b) >> 1; if (t[m] <= x) a = m + 1; else b = m; } return clamp(a / t.length, .01, .99); };

// {ok, why, warn, ev (the business), eq (the shares), counts (what the seller takes it for), odds, cheque, debt, parts, own (his part of the company afterwards), cover, fin (the money, from deals.js), called, ask}
export function previewBid(S, a) {
  const p = sale(S, a), co = p && S.cos[p.co], as = a.as || 'P'; if (!co) return no('That has been sold, or is not for sale.'); if (!signed(S, co.id)) return no('The bank gives the book to people who have signed for it. You have not.'); if (!his(S, as)) return no('That is somebody else’s money.');
  if (S.day > p.due) return no('Final offers mean final.'); const A = S.cos[as], v = co.pv, L = LIKES[v.own], J = judged(S, co), net = J.D - J.rest, ev = Number.isFinite(a.ev) ? a.ev : Number.isFinite(a.eq) ? a.eq + net : NaN, eq = ev - net, W = []; if (!(ev > 0) || ev > 20 * Math.max(J.raw, 1)) return no('That is not a price.'); if (!(eq > 0)) return no(`It owes ${money(net)} more than it has. An offer of ${money(ev)} for the business leaves nothing for the people selling it.`);
  const f = (k) => clamp(Number.isFinite(a[k]) ? a[k] : 0, 0, 1), part = { roll: f('roll'), note: f('note'), earn: f('earn') }, cover = a.cover || 'none', x = seen(S, co.id), out = { co: co.id, proc: p.id, as, ev, eq, net, part, cover, called: !!p.called, due: p.due, turns: J.ebitda > 0 ? ev / J.ebitda : null, over: ev / J.EV - 1 };
  for (const k in part) if (part[k] > 0) { if (L[k] == null) return no(REFUSED[k][v.own], out); if (part[k] > MOST[k] + 1e-9) return no(`${{ roll: 'They would keep some of it, and not', note: 'They would lend you some of it, and not', earn: 'They would wait for some of it, and not' }[k]} ${pct(part[k], 0)}. ${pct(MOST[k], 0)} is the most.`, out); }
  if (part.roll > 0 && A) return no(`They would be partners with you, and have never met ${A.name}.`, out); if (!['none', 'escrow', 'policy'].includes(cover)) return no('There are two kinds of cover, and none.', out);
  if (cover === 'policy' && !(COVER.rate[x.dep] && known(S, co) >= 2)) return no('The insurer has asked for the report. There is no report.', out); const roll = part.roll * eq, lent = part.note * eq, late = part.earn * eq, ins = cover === 'policy' ? sig(Math.max(COVER.min, COVER.rate[x.dep] * COVER.share * J.EV), 3) : 0, sell = OWNER[v.own] || null;
  const spec = { kind: A ? 'merger' : 'lbo', by: as, tgt: co.id, px: (eq - late) / co.shares, debt: Number.isFinite(a.debt) ? a.debt : null, agreed: true, roll, note: lent, ins, sell, ...(A ? { keepSeparate: true } : {}), terms: { ev, eq, earn: late, cover, dep: x.dep || null } }, F = finPlan(S, spec, { max: !!a.max });
  const own = 'uses' in F ? 1 - stays(F) : 1; Object.assign(out, { spec, fin: F, roll, lent, late, ins, own, cheque: F.cheque ?? null, debt: F.debt ?? 0, maxDebt: F.maxDebt ?? null, launch: F.launch || 0 }); if (!('uses' in F)) return no(F.why, out);
  // Each part counts for what it costs him, and not for what it says on it
  const V1 = J.EV + J.rest - F.tcash, D1 = F.pf.debt1 || 0, e1 = Math.max(equityValue(V1, D1, J.vol), V1 * .0015), vr = roll > 0 ? Math.min(roll, stays(F) * e1) : 0, q = lent > 0 ? F.pf.h1 : 0, y = lent > 0 ? yld(S, 6) + .006 * S.mac.cr + .02 : 0, vn = lent > 0 ? lent * Math.min(1, SELLER.cpn * annuity(y + q, 6) + Math.exp(-(y + q) * 6) + .25 * q * annuity(y + q, 6)) : 0, ve = late * EARN.exp;
  const taste = Math.min(MOST.taste * eq, (L.roll || 0) * roll + (L.note || 0) * lent + (L.earn || 0) * late), hold = cover === 'escrow' ? L.escrow * COVER.share * eq : 0, counts = eq - roll - lent - late + vr + vn + ve + taste + hold, ask = p.called ? askOf(S, co, p) : null; Object.assign(out, { day1: own * e1, counts, taste, hold, worth: { roll: vr, note: vn, earn: ve }, ask, askEv: ask == null ? null : ask + net });
  out.odds = p.called ? (counts >= ask * (1 - 1e-9) ? 1 : 0) : oddsAt(field(S, co, p), counts); if (own < .501) return no(`That would leave them with ${pct(1 - own, 0)} of it and you with the debt.`, out); if (!F.ok) return no(F.why, out);
  if (F.gap > 1e-6) return no(`It takes ${money(F.cheque + F.topup)} on the day, and ${A ? A.name : 'you'} can find ${money(F.purse)}.${!A && F.debt < (F.maxDebt ?? 0) - 1 ? ' More of it could be borrowed.' : ''}`, out); if (purse(S, as) < F.launch) return no(`The advisers want ${money(F.launch)} before they open a file.`, out);
  if (p.called && counts < ask * (1 - 1e-9)) return no(`They named a number, and that is a different one. Theirs is ${money(out.askEv)} today.`, out);
  if (known(S, co) < 2) W.push('Nobody of yours has seen the accounts. The book may be out by a tenth, and one company in five has something wrong with it that its seller has not mentioned.'); if (F.pf.lev1 > 6.5) W.push(`${F.pf.lev1.toFixed(1)} times what it earns would be owed on the first morning.`); if (co.ctrl == null && F.eqv > 133.9) W.push('The antitrust agencies have thirty days to look at it before it can close.');
  if (late > 0) W.push(`Up to ${money(late)} is paid in two years’ time if sales grow by between 4% and 14% over them. Growth that your own savings take away is added back.`); if (v.own === 'esop' && !p.called) W.push('It is the trust’s shares that are sold, so the trustee decides and the members do not vote.');
  return { ...out, ok: true, why: null, warn: W, msg: p.called ? `They would take it. ${money(F.cheque)} from ${A ? A.name : 'you'} at the closing.` : `${pct(out.odds, 0)} to be the best offer.` };
}
function bid(S, a) {
  const p = sale(S, a); if (p && a.drop) { if (!p.mine) return no('You have not made one.'); p.mine = null; return { ok: true, msg: 'Your envelope has been handed back, unopened.' }; } const B = previewBid(S, a); if (!B.ok) return no(B.why); const co = S.cos[B.co], m = { as: B.as, ev: sig(B.ev, 6), debt: a.debt == null ? null : sig(B.debt, 6), ...B.part, cover: B.cover, d: S.day };
  if (p.called) { const r = buy(S, p, B); return r.ok ? { ...r, msg: `They have signed. ${r.msg}` } : r; }
  const was = !!p.mine; p.mine = m; if (!was) joins(S, p, co, B.eq); return { ok: true, odds: B.odds, msg: was ? `Your offer for ${co.name} is ${money(B.ev)} now. The old one has been shredded, by somebody who read it first.` : `Sealed at ${money(B.ev)}. ${p.bank} will describe every other bid as strong.` };
}
function buy(S, p, B) { // both sides sign. deals.js does the rest: the lenders, the agencies, the closing
  const co = S.cos[p.co]; wake(S, co.id); const r = startDeal(S, B.spec); if (!r.ok) { if (idle(S, co)) sleep(S, co.id); return no(r.msg); } drop(S, p); return { ok: true, id: r.id, deal: r.deal, msg: r.msg };
}

// ---------- the day the envelopes are opened ----------
const JOIN = .35, STYLES = ['lbo', 'empire', 'heir', 'value'];
function joins(S, p, co, eq) { // a rival hears that he is in it. At most one
  if (p.raid || !chance(S.pv, JOIN)) return; const L = Object.values(S.ents).filter((e) => e.kind === 'raider' && !e.bust && STYLES.includes(e.style) && e.cash > .35 * eq && (e.likes?.includes(co.ind) || (e.mood || 0) > -.3) && !S.deals.some((d) => d.root === e.id)); if (!L.length) return; const e = pick(S.pv, L); p.raid = e.id;
  letter(S, co, { from: e.name, subj: `We are both looking at ${co.name}`, body: `“${AI.raiderQuip(S, e.id, 'taunt')}”\n\n${e.firm} has signed for the book on ${co.name}, and has let it be known. Final offers are still due on ${day(S, p.due)}, and nobody will be told what anybody else has written.` });
}
export function award(S, p) {
  const co = S.cos[p.co], m = p.mine, B = previewBid(S, { ...m, proc: p.id }), R = best(view(S), co, p.n), e = S.ents[p.raid], floor = floorOf(S, co), rl = e && !e.bust ? limit(view(S), co, .04 * ((e.risk ?? .5) - .5), e.likes?.includes(co.ind)).x : 0, top = Math.max(R.x, rl); done(S);
  if (B.ok && B.counts >= floor && B.counts > top) {
    const r = buy(S, p, B); if (r.ok) { const n = B.counts / Math.max(top, floor) - 1; letter(S, co, { from: p.bank, subj: `${co.name}: they have chosen you`, pause: true, body: `${money(B.ev)} for the business was the best offer${top > floor ? n < .02 ? ', though not by much' : n > .08 ? ', and by a distance that nobody has mentioned to you until now' : '' : '. It was also the only one they would have taken'}. The papers are signed.\n\n${r.msg} Between now and then it pays no dividend and borrows nothing, and the price is settled up for cash and debt on the day. If you walk away you owe four per cent of it.` }); return; }
    letter(S, co, { from: p.bank, subj: `${co.name}: your lenders did not turn up`, pause: true, body: `Yours was the best offer. Then we asked for the commitment letters. ${r.why} It goes to the next name on the list.` });
  } else if (!B.ok) letter(S, co, { from: p.bank, subj: `${co.name}: your offer fell away`, body: `The envelopes were opened today, and yours no longer had the money in it. ${B.why}` });
  drop(S, p); if (top < floor) { within(S, () => dry(S, co)); told(S, co, p, null, B); return; }
  if (rl >= R.x) { const r = forThem(S, co, { kind: 'lbo', by: e.id }, rl); if (r) { told(S, co, p, rl, B, e.name); return; } }
  if (R.trade) { const L = shoppers(S, co).filter((x) => x.trade); if (L.length) { const by = pick(S.pv, L).id, r = forThem(S, co, { kind: 'merger', by }, R.x); if (r) { told(S, co, p, R.x, B, S.cos[by].name); return; } } }
  within(S, () => handOver(S, co, R)); told(S, co, p, R.x, B);
}
// The engine's own dice for rivals' limits, while everything else stays public: limit() draws from whatever it is given.
let lent = null; const view = (S) => (lent ||= { ...S, rng: S.pv.rng }), done = (S) => { if (lent) S.pv.rng = lent.rng; lent = null; };
function forThem(S, co, spec, eq) { wake(S, co.id); const r = startDeal(S, { ...spec, tgt: co.id, px: eq / co.shares, agreed: true, sell: OWNER[co.pv.own] || null }); if (r.ok) return r; if (idle(S, co)) sleep(S, co.id); return null; }
export function told(S, co, p, x, B = null, who = null) { // how it ended, for somebody who signed or bid. x: what it fetched, null if nobody met the owner's price, undefined if the sale was called off
  const s = seen(S, co.id), bill = s?.cost > .005 ? ` Your own work on it cost ${money(s.cost)}.` : ''; if (s?.dig) delete s.dig; const by = who || (co.pv?.gone ? 'a competitor' : null);
  letter(S, co, { from: p.bank || 'The bank', subj: x === undefined ? `${co.name}: the sale is off` : x === null ? `${co.name} is staying where it is` : `${co.name}: you were not the one`, body: x === undefined ? `The company has had some news and its lenders have had the same news. There are no final offers. There may shortly be something else.${bill}` : x === null ? `None of the offers reached what ${ownerOf(co)} had in mind${B ? ', yours among them' : ''}. The word being used is paused.${bill}` : `It went${by ? ` to ${by}` : ''} for about ${about(bizOf(S, co, x))}, debts included${B?.ev ? `, against your ${money(B.ev)}` : ''}. ${B ? 'You were very close, which we say to everybody and which in one case was true.' : 'You had signed for the book and did not bid.'}${bill}` });
}

// ---------- stepping into one that is failing ----------
export function claims(S, co) { // who is owed what, and what each would get if it were sold today. Known to all once the lenders have organised
  const k = capital(S, co), wf = waterfall(S, co, { ev: k.EV * .95, cash: Math.max(0, co.cash), admin: k.EV * .05 }); return { rows: [...wf.rows.map((r) => ({ id: r.id, name: r.name.replace(/ due \d{4}$/, ''), rank: rankName(r.rank), owed: r.face, rec: r.rec })), { id: 'trade', name: 'Suppliers and others', rank: 'Unsecured', owed: co.otherL, rec: wf.guc ?? 1 }].filter((r) => r.owed > .005), ev: k.EV, eq: wf.eq, cover: k.D > 0 ? k.V / k.D : 9 };
}
export function previewStep(S, a) {
  const p = a.proc ? procById(S, a.proc) : procOf(S, a.co), co = p?.kind === 'hurt' ? S.cos[p.co] : null, as = a.as || 'P'; if (!co) return no('It is not in trouble, or not any more.'); if (p.stage === 'court' || co.status === 'ch11') return no('It is in court already. The judge has a list, and you are not on it.'); const q = claims(S, co), D = totalDebt(S, co), cost = sig(Math.max(.1, .003 * D), 2), out = { co: co.id, cost, ...q, D };
  if (!his(S, as)) return no('That is somebody else’s money.', out); if (q.cover > 1.1) return no('It has asked for thirty days, and has not had them yet. A business worth more than it owes usually gets them.', out); if (pay(S, as) < cost) return no(`Your lawyers want ${money(cost)} before they get on the train.`, out);
  return { ...out, ok: true, why: null, warn: ['It files for chapter 11 today, to be sold under section 363. The lenders may bid what they are owed, and others may bid as well.', 'Your lawyers are paid whatever happens. Money you lend it in court ranks first if the judge agrees, and you lend it separately.'], msg: `${money(cost)} for your lawyers, and it files today.` };
}
function step(S, a) {
  const P = previewStep(S, a); if (!P.ok) return no(P.why, { cost: P.cost }); const co = S.cos[P.co], p = procOf(S, co.id), why = co.pv.hurt.why; spend(S, co.id, a.as || 'P', P.cost); drop(S, p); wake(S, co.id); if (!S.watch.includes(co.id)) S.watch.push(co.id); delete co.pv.hurt;
  const r = petition(S, co, { type: '363', why, note: `${S.ents.P.name} has offered to finance the company and to bid for it.` }); return { ok: r.ok, case: r.case, cost: P.cost, co: co.id, msg: r.ok ? `${r.msg} It needs a loan to live on and a first bid. Both are open to you on its page in Court.` : r.msg };
}

// ---------- buying a piece of what it owes ----------
export function previewTake(S, a) { // {proc | co, k: 'loan' | 'claim', amt?}
  const q = piece(S, a); if (!q) return no('Nobody is offering that any more.'); const { s, co, D } = q, amt = Number.isFinite(a.amt) ? Math.min(a.amt, s.amt) : s.amt, px = askFor(S, co, s, amt), ai = D ? accrued(S, D) * amt : 0, cost = amt * px + ai, out = { co: co.id, k: s.k, debt: D?.id || null, amt, most: s.amt, px, cost, ai, share: D ? amt / D.face : null, name: D ? D.name : 'Trade claim', rec: s.k === 'claim' ? tradeClaims(S, co, amt).rec : D.rec };
  if (a.as && a.as !== 'P') return no('Your company cannot. You can.', out); if (signed(S, co.id)) return no('You signed something. It says you may not.', out); if (amt < .25 - 1e-9) return no('Nobody draws up an assignment for less than $250,000.', out); if (pay(S, 'P') < cost) return no(`It costs ${money(cost)}, in full: nobody lends against it.`, out);
  const W = ['Buying it brings the company into the open. Its lenders decide sooner, and you have a vote among them.', s.k === 'loan' ? 'There is no market in it. To be rid of it you would have to ask the agent to find somebody, who will want four to seven points off its price while it is in trouble, and a point and a half to four after.' : 'A trade claim is unsecured. It is paid out of what the first lien leaves.']; return { ...out, ok: true, why: null, warn: W, msg: `${money(cost)} for ${money(amt)} of it, at ${cents(px)} cents.` };
}
function take(S, a) {
  const P = previewTake(S, a); if (!P.ok) return no(P.why); const co = S.cos[P.co], { own, D, p } = piece(S, a); wake(S, co.id); own.amt = sig(own.amt - P.amt, 4); if (own.amt < .25) own.amt = 0; // the rest of it is still for sale
  if (D) moveDebt(S, 'ST', 'P', D, P.amt, P.px); else { co.otherL -= P.amt; addDebt(S, co, { kind: 'NOTE', name: 'Assigned Trade Claims', rank: 40, face: P.amt, commit: P.amt, fix: true, cpn: 0, mat: S.day + 1300, tc: true, holders: { P: P.amt }, px: P.px, docs: {} }); } cash(S, 'P', -P.amt * P.px, 'trade'); // the interest that goes with it is settled by moveDebt
  if (!S.watch.includes(co.id)) S.watch.push(co.id); tally(S, 'paid', P.cost); return { ok: true, co: co.id, cost: P.cost, msg: `Bought ${money(P.amt)} of ${D ? `the ${D.name}` : 'what it owes a supplier'} at ${cents(P.px)} cents. ${co.name} decides what to do by ${day(S, p.due)}, and you are among the people it has to ask.` };
}
const tally = (S, k, x) => { const t = (S.pv.tally ||= { paid: 0, got: 0 }); t[k] = sig(t[k] + x, 6); };

// ---------- selling what cannot be sold ----------
const under = (co) => (co.pv?.hurt ? [.04, .03] : [.015, .025]); // points under its price, and how many more it may be. In trouble nobody pays what the last seller took (`off`, priv.js: two to four), or a piece could be bought in the morning and asked round at a profit until a number suited
export function previewOut(S, a) { // {debt, face} | {co, q}: an agent looks for a buyer
  const D = a.debt && Object.hasOwn(S.debts, a.debt) ? S.debts[a.debt] : null, co = D ? S.cos[D.co] : C(S, a.co), P = S.ents.P.port; if (!co || D && !D.pv) return no('An agent is not needed for that.'); const h = D ? P.debt[D.id]?.q || 0 : pos(S, 'P', co.id), q = Math.min(Number.isFinite(D ? a.face : a.q) ? (D ? a.face : a.q) : h, h), at = D ? carry(S, S.ents.P, D) : worth(S, S.ents.P, co), out = { co: co.id, debt: D?.id || null, q, have: h, carried: at * q, days: 25 };
  if (!(h > 0)) return no('You own none of it.', out); if (!(q > 0)) return no('Sell how much?', out); if (!D && co.ctrl === 'P') return no('You run it. Put the whole of it up for sale, on its own page.', out); if ((S.pv.outs || []).some((x) => (D ? x.debt === D.id : x.co === co.id && !x.debt))) return no('The agent is looking already.', out); if (co.deal) return no('It is under offer already. Wait and be paid.', out); if (co.status === 'ch11') return no('It is in court. What you hold is a claim there, and claims are bought and sold on the page of the case.', out);
  const full = D ? D.px : co.px, [u0, u1] = under(co), lo = D ? Math.max(0, full - u0 - u1) * q : full * .70 * q, hi = D ? Math.max(0, full - u0) * q : full * .86 * q; return { ...out, lo, hi, ok: true, why: null, warn: ['He has twenty-five trading days, and comes back with one number. You can say no to it.'], msg: `Somewhere between ${money(lo)} and ${money(hi)}.` };
}
function out(S, a) {
  if (a.id) { const x = (S.pv.outs || []).find((y) => y.id === a.id); if (!x || x.px == null) return no('That offer has lapsed.'); S.pv.outs = S.pv.outs.filter((y) => y !== x); for (const m of S.inbox) if (m.out === x.id) m.done = true; const D = x.debt && S.debts[x.debt], co = S.cos[x.co]; if (a.no) return { ok: true, msg: 'You have kept it. The agent has kept his opinion.' };
    const q = Math.min(x.q, D ? S.ents.P.port.debt[x.debt]?.q || 0 : pos(S, 'P', x.co)); if (!(q > 0) || !co || co.status === 'ch11') return no('It is no longer yours to sell.'); if (D) { moveDebt(S, 'P', 'ST', D, q, x.px); cash(S, 'P', q * x.px, 'trade'); } else transferShares(S, 'P', 'PUB', co, q, x.px); tally(S, 'got', q * x.px); return { ok: true, msg: `Sold for ${money(q * x.px)}. The buyer has asked for the file, and you have asked for your chair back.` }; }
  const P = previewOut(S, a); if (!P.ok) return no(P.why); (S.pv.outs ||= []).push({ id: uid(S, 'v'), co: P.co, debt: P.debt, q: P.q, due: S.day + P.days, px: null }); return { ok: true, msg: `An agent is asking round about your piece of ${S.cos[P.co].name}. He will have a number on ${day(S, S.day + P.days)}.` };
}
function priced(S, x) { // his number
  const co = S.cos[x.co], D = x.debt && S.debts[x.debt], u = rnd(S.pv), gone = () => { S.pv.outs = S.pv.outs.filter((y) => y !== x); }; if (!co || co.status === 'dead' || co.status === 'ch11' || co.deal || x.debt && !D) return gone(); if (x.px != null) return gone(); const at = D ? carry(S, S.ents.P, D) : worth(S, S.ents.P, co); x.px = sig(D ? Math.max(.01, D.px - under(co)[0] - under(co)[1] * u) : co.px * (.70 + .16 * u), 5); x.due = S.day + 10;
  const m = letter(S, co, { from: 'Your agent', subj: `${co.name}: somebody would take it`, pause: true, exp: x.due, acts: [{ label: `Sell for ${money(x.q * x.px)}`, tone: 'good', act: { type: 'pv.out', id: x.id } }, { label: 'Keep it', act: { type: 'pv.out', id: x.id, no: true } }], body: `${D ? `He offers ${cents(x.px)} cents for ${money(x.q)} of the ${D.name}.` : `He offers ${money(x.q * x.px)} for your shares.`} You carry it at ${money(at * x.q)}. He says that the difference is for his trouble in ever selling it again, and he is not wrong.` }); m.out = x.id;
}

// ---------- after a purchase ----------
H.onBought = (S, co, d, P) => { // the closing of a purchase, by anybody with a name
  const v = co.pv, t = d.terms || {}, k = capital(S, co), eq = t.eq ?? P.eqv, ev = t.ev ?? bizOf(S, co, eq), me = d.root === 'P', q = stays(P), was = v.who[0]; const old = ownerOf(co); if (v.earn) { co.otherL += Math.max(0, v.earn.max - v.earn.book); delete v.earn; } // whoever sold it to him is owed the rest today, by the company
  delete v.cover; cleared(v); delete v.hurt; if (!me) { delete v.flaw; delete v.bills; } Object.assign(v, { own: me ? 'you' : 'co', last: { d: S.day, v: sig(ev, 4), how: 'sale' }, who: [{ n: nameOf(S, d.by), r: 'bought it', w: sig(1 - q, 4) }, ...(q > 0 ? [{ n: was.n, r: 'kept some of it', w: sig(q, 4), ...(was.age ? { age: was.age } : {}) }] : [])] }); co.tag = null; if (!me) return; co.mg.bb = 0;
  v.paid = { d: S.day, ev: sig(ev, 5), eq: sig(eq, 5), cheque: sig(P.cheque, 5), from: old }; if (t.cover === 'escrow') v.cover = { k: 'escrow', left: sig(COVER.share * eq, 5), max: sig(COVER.share * eq, 5), to: S.day + COVER.days }; if (t.cover === 'policy') v.cover = { k: 'policy', left: sig(COVER.share * ev, 5), max: sig(COVER.share * ev, 5), ret: sig(COVER.ret * ev, 4), to: S.day + COVER.general, tax: S.day + COVER.tax, dep: t.dep, not: seen(S, co.id)?.flaw || null };
  if (t.earn > .005) { const book = EARN.exp * t.earn; v.earn = { max: sig(t.earn, 5), book: sig(book, 5), rev: coRev(co), n: co.segs.length, d: S.day, due: S.day + EARN.t, cut: 0, mg: { capex: co.mg.capex, cost: co.mg.cost }, grow: co.ceo.grow, to: OWNER_NAME(was, old) }; co.otherL += v.earn.book; co.intang += v.earn.book; } delete S.pv.seen[co.id]; tally(S, 'paid', P.cheque + P.launch);
  if (co.ctrl === 'P') remark(S, co);
};
H.onSold = (S, x) => tally(S, 'got', x);
const OWNER_NAME = (w, old) => (w?.n && !/^the |^its /i.test(w.n) ? w.n : old);
// Something that was wrong when he bought it. It costs what it costs; what the seller promised, or an insurer, may pay for it.
export const covers = (S, v, k) => { const c = v.cover; if (!c || !(c.left > 0) || S.day > (c.k === 'policy' && k === 'tax' ? c.tax : c.to)) return 0; return c.k === 'escrow' ? +pays.escrow(k) : +(pays.policy(k, c.dep) && c.not !== k); };
export function surface(S, co) {
  const v = co.pv, f = v.flaw, EV0 = v.paid.ev; if (!f || f.out) return; f.out = true; let loss = f.x * EV0, bill = 0;
  if (f.k === 'client') for (const s of co.segs) s.rev *= 1 - f.x; else if (f.k === 'books') for (const s of co.segs) { const I = IND[s.ind], d = f.x * Math.max(s.mgn, 0); s.mgn -= d; s.q = clamp(s.q - d / (I.mgn * .56), .03, .98); } else { bill = loss; owe(S, co, bill, f.k === 'pension' ? 20 : 1); }
  if (f.k === 'client') loss = f.x * coRev(co); const c = v.cover, has = covers(S, v, f.k), due = has ? Math.min(c.left, Math.max(0, loss - (c.ret || 0))) : 0; if (due > 0) { c.left = sig(c.left - due, 5); cash(S, co.id, due, 'other'); co.qx.one += due; }
  news(S, 'pv_flaw', { co: co.name, amt: about(loss) }, { cos: [co.id], imp: 1 }); if (co.ctrl === 'P') remark(S, co);
  letter(S, co, { from: 'Counsel', subj: `${co.name}: something that was there when you bought it`, pause: true, body: `${SAID[f.k](money(loss), pct(f.x, 0))}\n\n${due > 0 ? `${c.k === 'escrow' ? 'The part of the price that was held back' : 'The insurer'} pays ${money(due)} of it${c.ret && loss > c.ret ? `, after the first ${money(c.ret)}, which was yours to bear` : ''}.${due < loss - (c.ret || 0) - .01 ? ' That is all there was.' : ''}` : !c ? 'You bought it without any cover, so it is yours.' : !(S.day <= (f.k === 'tax' ? c.tax || c.to : c.to)) ? 'The cover ran out before it came to light.' : f.k === 'client' ? 'No cover answers for a customer who changes his mind.' : c.not === f.k ? 'The insurer points out that your own accountants had told you, and that found flaws are excluded.' : c.k === 'policy' && !has ? 'The policy leaves it out. It is on page forty, under things the policy leaves out.' : 'There is nothing left in the cover.'}` });
}
const SAID = { site: (x) => `Something has been found under the car park. Under CERCLA whoever owns the land now pays to have it taken out, whoever put it there. It comes to ${x}.`, tax: (x) => `Nine states have asked about sales tax. It was never collected, and with interest it comes to ${x}.`, pension: (x) => `The trustees of a pension plan have written. The company paid into it with other employers, has withdrawn from it, and owes its share of what the plan is short: ${x}, over twenty years.`, books: (x, p) => `The auditors have gone back over the sales, and some of them had not happened yet when they were booked. It earns ${p} less than you were told, which on what you paid is ${x}.`, client: (x, p) => `The largest customer has gone. He had decided before you signed, and everybody at the company says that they had meant to mention it. Sales are down by ${p}.` };
function owe(S, co, x, yrs) { co.otherL += x; co.qx.one -= x; (co.pv.bills ||= []).push({ left: sig(x, 6), q: sig(x / Math.max(1, yrs * 4), 6) }); } // on the books at once, and paid by the quarter
// The pension flaw is worth nothing until the company leaves the plan. Buying the shares withdraws nobody (section 4218). It leaves when it winds up or shuts the last works the plan covers (4203(a)), or when, over a year of hard cutting, it stops
// covered work at one place while such work goes on at another (4205(b)(2)(A)), which is taken as half. A division sold as a going concern is no withdrawal where the buyer takes on the payments with a bond (4204), and here he does.
export const CUTS = .5;
function leaves(S, co, part = 1) { const f = co.pv?.flaw; if (f?.k !== 'pension' || f.out || !co.pv.paid) return false; f.x = sig(f.x * part, 4); surface(S, co); return true; }
H.onWindUp = (S, co) => (leaves(S, co) ? `Before the notices went out the trustees of a pension plan wrote. ${co.name} would be leaving it, and owes its share of what the plan is short. The bill is in the books now. Nothing has been wound up: look at the figures again.` : null);
H.onClosure = (S, co, seg, dRev) => { const v = co.pv; if (!v) return; if (v.earn) v.earn.cut += Math.max(0, -Math.log(Math.max(.05, 1 - dRev))); if (dRev > .5 || co.segs.length < 2) leaves(S, co); };
export function laterPay(co, S, rev = coRev(co)) { const e = co.pv.earn, g = rev / e.rev * Math.exp(e.cut) - 1; return { g, pay: e.max * clamp((g - EARN.lo) / (EARN.hi - EARN.lo), 0, 1) }; } // what the seller has coming, at the sales of today
function settleEarn(S, co, all = null) { // all: why it falls due in full
  const v = co.pv, e = v.earn, { g, pay } = laterPay(co, S), x = all ? e.max : pay; delete v.earn; co.otherL -= e.book; co.qx.one += e.book - x; const now = Math.min(x, Math.max(0, co.cash - minCash(co))); if (now > 0) cash(S, co.id, -now, 'other'); if (x - now > .005) { co.otherL += x - now; (v.bills ||= []).push({ left: sig(x - now, 6), q: sig((x - now) / 2, 6) }); } if (co.ctrl === 'P') remark(S, co);
  letter(S, co, { from: 'Counsel', subj: x > .005 ? `${co.name}: the later payment is due` : `${co.name}: nothing more is owed to the seller`, body: `${all ? `${all} That makes it due in full.` : `Sales have grown ${pct(Math.max(g, -.99), 1)} in the two years since you bought it${e.cut > .005 ? `, counting back ${pct(Math.exp(e.cut) - 1, 1)} that your own savings took away` : ''}. Nothing was due at 4%, and all of it at 14%.`} ${x > .005 ? `${co.name} pays ${e.to} ${money(x)} of the ${money(e.max)}${x - now > .005 ? `: ${money(now)} today, and the rest when it has it` : ''}. ${money(e.book)} had been put by.` : `${cap1(e.to)} has asked to see the working, and has been sent it.`}` });
}

// ---------- the companies in play, week by week ----------
function leave(S, co) { // an owner who is nobody's rival sells it, and whoever holds a piece is paid: lenders at par, shareholders with everybody else
  const v = co.pv, b = best(view(S), co, 3), floor = floorOf(S, co); done(S); const E = Math.max(b.x, floor), px = E / co.shares, q = pos(S, 'P', co.id), lent_ = debtsOf(S, co).filter((D) => Object.keys(D.holders).some((k) => k !== 'ST')), say = []; let got = 0;
  for (const D of lent_) { const f = D.holders.P || 0; if (f > 0) { got += f; say.push(`${money(f)} for the ${D.name}, at par`); } cash(S, co.id, D.face, 'eqiss'); reduceDebt(S, D, D.face, 1); } if (Object.keys(co.owed || {}).length) { for (const k in co.owed) if (ent(S, k)) { const x = co.owed[k]; cash(S, co.id, -x, 'int'); cash(S, k, x, isCo(S, k) ? 'inv' : 'inc'); if (S.ents[k]?.tax) S.ents[k].tax.ord += x; } delete co.owed; }
  if (Object.keys(co.holders).some((k) => k !== 'FAM' && k !== 'SPN')) { if (q > 0) { got += q * px; say.push(`${money(q * px)} for your shares, at the price everybody had`); } cashOutEquity(S, co, px); refreshControl(S, co); }
  if (got > 0) { tally(S, 'got', got); letter(S, co, { from: bank(S, co), subj: `${co.name} has been sold, and you have been paid`, pause: true, body: `It fetched about ${about(bizOf(S, co, E))}, debts included. You have ${say.join(', and ')}: ${money(got)} in all, with interest to the day.` }); }
  if (idle(S, co)) { sleep(S, co.id); within(S, () => handOver(S, co, { ...b, x: E })); }
}
function tend(S, co) {
  const v = co.pv, r = run(S, co), hurt = v.hurt; if (co.status === 'ch11') { if (hurt) delete v.hurt; const p = procOf(S, co.id); if (p) drop(S, p); v.court = 1; return; }
  if (v.court) { // it has come out, and belongs to somebody
    delete v.court; delete v.flaw; delete v.mends; const c = S.cases.filter((x) => x.co === co.id && x.outcome).at(-1); v.last = { d: S.day, v: sig(marketEV(S, co), 4), how: c?.outcome === 'sold' ? '363' : 'plan' }; for (const D of debtsOf(S, co)) if (D.kind === 'TL' && !D.pv && r !== 'P') club(S, co, D);
    if (co.ctrl === 'SPN') { passTo(S, co, co.sponsor || 'Larch & Lintel'); v.fund.px = sig(Math.max(co.px * co.shares, .1), 4); } else if (!r) { cleared(v); Object.assign(v, { own: 'len', who: [{ n: 'Its lenders', r: 'took it for what they were owed', w: 1 }], by: S.day + rint(S.pv, 100, 240) }); } }
  if (r) { if (r === 'P' ? v.own !== 'you' : v.own !== 'co') { cleared(v); delete v.earn; delete v.cover; Object.assign(v, { own: r === 'P' ? 'you' : 'co', who: [{ n: nameOf(S, r), r: 'owns it', w: 1 }] }); if (r === 'P') v.paid ||= { d: S.day, ev: sig(marketEV(S, co), 5), eq: sig(co.px * co.shares, 5), cheque: 0, from: 'the court' }; } if (r === 'P') mine(S, co); return; }
  if (v.own === 'you' || v.own === 'co') { cleared(v); Object.assign(v, { own: 'len', who: [{ n: 'Several holders', r: 'none of whom runs it', w: 1 }], by: S.day + rint(S.pv, 100, 240) }); }
  if (idle(S, co) && !hurt) return void sleep(S, co.id); if (co.deal || co.sol) return;
  if (hurt) { if (S.day < hurt.due) return; const p = procOf(S, co.id); if (p) drop(S, p); const k = capital(S, co); if (k.V > 1.1 * k.D) { const put = moreTime(S, co); mark(S, co, true); if (holds(S, co)) letter(S, co, { from: 'The agent', subj: `${co.name} has been given two more years`, body: `The business is worth more than it owes, and most of the lenders wanted to wait. The loan pays a point more, and the owner has put in ${money(put)}. The agent has signed for everybody, you included.` }); } else { delete v.hurt; for (const D of debtsOf(S, co)) if (D.kind === 'TL') D.mat = Math.min(D.mat, S.day); co.dis ||= { d: S.day, why: 'maturity' }; if (holds(S, co)) letter(S, co, { from: 'The agent', subj: `${co.name}: the loan has been called`, body: 'Nobody has come with money, and the business is worth no more than it owes. The loan is due today. From here it is a matter of which court, and of who asks first.' }); } return; }
  const q = co.q.at(-1); if (q && q.d !== v.test && !co.dis) { v.test = q.d; for (const D of debtsOf(S, co)) if (D.pv && D.docs.cov && !D.docs.cov.spring) { const L = sum(co.q.slice(-4), (x) => x.ebitda) * 1.1, z = L > 0 ? totalDebt(S, co) / L : 99; if (z > D.docs.cov.max) { breach(S, co, D, z, L); if (holds(S, co) && !v.hurt) letter(S, co, { from: 'The agent', subj: `${co.name} broke its covenant`, body: `It owed ${z > 90 ? 'more than it can count' : `${z.toFixed(1)} times what it earns`}, and the most it may owe was lower than that. The lenders have settled it: a fee, half a point more, or cash from the owner. The agent has done it for everybody.` }); break; } } }
  if (chance(S.pv, rate(S, co) / 52)) leave(S, co);
}
const holds = (S, co) => debtsOf(S, co).some((D) => Object.keys(D.holders).some((k) => root(S, k) === 'P'));
function mine(S, co) { // his own
  const v = co.pv, e = v.earn; if (co.deal && S.deals.some((d) => d.tgt === co.id && d.signed)) return; if (e) { e.cut += Math.max(0, runGrowth(e.mg, { grow: e.grow }) - runGrowth(co.mg, co.ceo)) / 52; if (S.day >= e.due) settleEarn(S, co); else if (co.segs.length < e.n) settleEarn(S, co, 'A part of the business has been sold.'); }
  for (const b of v.bills || []) if (S.day % 65 < 5) { const x = Math.min(b.q, b.left, Math.max(0, co.cash - minCash(co))); if (x > 0) { cash(S, co.id, -x, 'other'); co.otherL -= x; b.left = sig(b.left - x, 6); } } if (v.bills) { v.bills = v.bills.filter((b) => b.left > .005); if (!v.bills.length) delete v.bills; }
  const f = v.flaw, u = rnd(S.pv); if (!f || f.out) return; if (f.k !== 'pension') { if (u < .6 / 52) surface(S, co); return; } if (co.mg.cost > 0) { v.cuts = (v.cuts || 0) + co.mg.cost / 52; if (v.cuts > CUTS) leaves(S, co, .5); }
}
export function weekly(S) { for (const id of [...S.order]) { const co = S.cos[id]; if (co?.pv && co.status !== 'dead') tend(S, co); } }
export function daily(S) {
  const P = S.pv; for (const id in P.seen) { const x = P.seen[id]; if (x.dig?.due <= S.day) dug(S, id); if (P.seen[id]?.look <= S.day) looked(S, id); if (!x.dig && !P.seen[id]?.look && S.day > (x.ca ?? x.d ?? 0) + DAYS_YR && !(x.exp >= S.day)) delete P.seen[id]; }
  if (P.call?.due != null && P.call.due <= S.day) answered(S); for (const x of [...(P.outs || [])]) if (x.due <= S.day) priced(S, x); for (const k in P.cool) if (P.cool[k] <= S.day) delete P.cool[k];
  for (const p of P.live) if (p.kind === 'sale' && !p.last && p.due - S.day <= 5 && signed(S, p.co)) { p.last = 1; const co = S.cos[p.co], B = p.mine && previewBid(S, { ...p.mine, proc: p.id }); letter(S, co, { from: p.bank, subj: `${co.name}: ${p.called ? 'they are waiting to hear' : `final offers are due on ${day(S, p.due)}`}`, pause: true, exp: p.due, acts: [{ label: B ? 'Look at your offer' : 'Make an offer', act: { type: 'ui.go', to: ['private', p.id] } }, ...(p.called ? [{ label: 'Let it go', act: { type: 'pv.pass', proc: p.id } }] : [])],
    body: p.called ? `Their number is ${money(bizOf(S, co, askOf(S, co, p)))} today, debts included. After ${day(S, p.due)} it is not for sale.` : B ? `Yours stands at ${money(p.mine.ev)}${B.ok ? `, which we make ${pct(B.odds, 0)} to be the best` : `, and there is a difficulty with it: ${B.why}`}. You may change it until the day.` : 'You have signed for the book and written nothing in it. An offer may be changed until the day, and cannot be made after it.' }); }
}

// ---------- letters nobody asked for ----------
// At most one in thirty trading days, and only about something he could pay for. Written on the private counter (priv.js calls this inside within), because he may have done nothing yet.
export const means = (S) => (S.pv.mail != null && S.day - S.pv.mail < 30 || S.day - S.pv.d0 < 8 ? 0 : purse(S, 'P')); // what he could pay, asked before the people are exchanged. Nothing if it is too soon to write
export function post(S, have) {
  const P = S.pv; if (!(have > 0)) return;
  const p = P.live.find((x) => x.d0 >= S.day - 1 && !x.called && S.cos[x.co].pv?.quiet && (x.kind === 'hurt' ? have > .3 * marketEV(S, S.cos[x.co]) : have > .45 * marketEV(S, S.cos[x.co]))); if (!p) return; const co = S.cos[p.co], v = co.pv; P.mail = S.day;
  if (p.kind === 'sale') return void letter(S, co, { from: p.bank, subj: `Project ${PROJECT[co.ind] || 'Trowel'}`, exp: p.due, acts: [{ label: 'Sign for the book', tone: 'good', act: { type: 'pv.sign', proc: p.id } }, { label: 'Put it in the bin', act: { type: 'pv.pass', proc: p.id } }], body: `A ${{ fam: 'family', spn: 'fund', ven: 'group of founders and their backers', esop: 'trust', len: 'group of lenders' }[v.own]} is selling a company in ${IND[co.ind].name.toLowerCase()}, with sales of about ${about(coRev(co))}. ${HUSH[hash(p.id) % 4](co.name, co.hq.split(',')[0])}\n\nFinal offers are due on ${day(S, p.due)}. Signing costs nothing, and stops you from buying into it by any other door for a year.` });
  const D = totalDebt(S, co), t = (co.legalFT || []).filter((x) => S.day - x.d <= 1040 && x.kind !== 'dividend').at(-1); letter(S, co, { from: 'Counsel to a group of lenders', subj: `${co.name} needs money and a buyer`, body: `It owes ${money(D)} on its loans and about ${about(co.otherL)} to suppliers and others. ${v.hurt?.why === 'missed' ? 'It has missed a payment.' : v.hurt?.why === 'covenant' ? 'It has broken a covenant.' : 'The loan falls due shortly and nobody will replace it.'}${t ? ` ${t.n} took ${money(t.amt)} out of it in ${fmtDate(S, t.d).split(' ').slice(1).join(' ')}, and that will be asked about.` : ''}\n\nA lender would sell a piece of the loan${p.sells?.some((s) => s.k === 'claim') ? ' and a supplier what he is owed' : ''}. Somebody with money could also step in, finance it through chapter 11 and bid for it. It is on the Private page until ${day(S, p.due)}.` });
}
const HUSH = [(n, t) => `We may not tell you its name until you have signed. It is ${n}, in ${t}.`, (n, t) => `The name is confidential. The street, in ${t}, is called after it, and it is ${n}.`, (n, t) => `You will understand that we cannot say who it is. If you were to ask in ${t} about ${n}, nobody would be surprised.`, (n, t) => `It is described in the enclosed page as a leading company in its field, and on its own roof, in ${t}, as ${n}.`]; // every teaser has a secret in it, and it has never been much of one
const PROJECT = { FOOD: 'Ladle', BLDG: 'Trowel', MACH: 'Spanner', TRAN: 'Milestone', HOSP: 'Stethoscope', SOFT: 'Semicolon', PACK: 'Lid', RETL: 'Awning', LEIS: 'Deckchair', AGRI: 'Furrow', CHEM: 'Funnel', MDIA: 'Curtain', MEDD: 'Gauze', AERO: 'Rivet', APPR: 'Thimble', HOUS: 'Doormat', INET: 'Hyphen', BIOT: 'Pipette', SEMI: 'Wafer', REST: 'Napkin', BRKR: 'Envelope', AUTO: 'Hubcap' };

// ---------- what he has in all this ----------
export function holdings(S) { // {rows: [{co, kind, paid, carried, ...}], paid, carried, got}
  const L = [], P = S.ents.P.port; if (!S.pv) return { rows: L, paid: 0, carried: 0, got: 0 };
  for (const id of S.order) { const co = S.cos[id]; if (!co.pv || co.status === 'dead') continue; const s = groupStake(S, 'P', co); if (s > 0) { const boss = co.ctrl === 'P', at = boss ? co.px : worth(S, S.ents.P, co), q = s * co.shares, c = P.eq[id]?.cost ?? co.pv.paid?.cheque ?? 0; L.push({ co: id, kind: boss ? 'run' : 'part', share: s, paid: c, carried: at * q, since: P.eq[id]?.day ?? co.ctrlDay }); }
    for (const D of debtsOf(S, co)) if ((D.pv || D.tc) && P.debt[D.id]) { const p = P.debt[D.id]; L.push({ co: id, kind: D.tc ? 'claim' : 'loan', debt: D.id, name: D.name, face: p.q, share: p.q / D.face, paid: p.cost, carried: p.q * carry(S, S.ents.P, D), since: p.day }); } }
  return { rows: L, paid: sum(L, (x) => x.paid), carried: sum(L, (x) => x.carried), got: S.pv.tally?.got || 0 };
}
export const afoot = (S) => { // what is under way: [{co, kind: 'deal' | 'bid' | 'dig' | 'signed' | 'call' | 'out', ...}]
  const P = S.pv, L = []; if (!P) return L; for (const d of S.deals) if (d.root === 'P' && S.cos[d.tgt]?.pv && d.agreed) L.push({ co: d.tgt, kind: 'deal', deal: d }); for (const p of P.live) if (p.kind === 'sale' && (p.mine || signed(S, p.co) || p.called)) L.push({ co: p.co, kind: p.mine ? 'bid' : p.called ? 'called' : 'signed', proc: p, dig: seen(S, p.co)?.dig || null }); if (P.call?.due != null) L.push({ co: P.call.co, kind: 'call', due: P.call.due }); for (const x of P.outs || []) L.push({ co: x.co, kind: 'out', out: x }); return L;
};
export const waiting = (S) => { let n = 0; for (const p of S.pv?.live || []) if (p.kind === 'sale' && !p.mine && (p.called || signed(S, p.co) && p.due - S.day <= 10)) n++; for (const x of S.pv?.outs || []) if (x.px != null) n++; return n; };

const act = (run) => ({ run });
export const actions = {
  'pv.sign': act(sign), 'pv.dig': act(dig), 'pv.look': act(look), 'pv.call': act(call), 'pv.bid': act(bid), 'pv.pass': act(pass), 'pv.step': act(step), 'pv.take': act(take), 'pv.out': act(out),
};
export const previews = { 'pv.sign': previewSign, 'pv.dig': previewDig, 'pv.look': previewLook, 'pv.call': previewCall, 'pv.bid': previewBid, 'pv.step': previewStep, 'pv.take': previewTake, 'pv.out': previewOut };
