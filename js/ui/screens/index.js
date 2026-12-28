// Every screen: { id, nav (label), icon, render(param, extra) -> node, count?(S) -> badge number }
import title from './title.js';
import desk from './desk.js';
import stocks from './stocks.js';
import company from './company.js';
import credit from './credit.js';
import munis from './munis.js';
import commodities from './commodities.js';
import options from './options.js';
import swaps from './swaps.js';
import deals from './deals.js';
import privately from './private.js';
import empire from './empire.js';
import lmt from './lmt.js';
import court from './court.js';
import lab from './lab.js';
import reports from './reports.js';
import rivals from './rivals.js';
import news from './news.js';
import inbox from './inbox.js';
import career from './career.js';
import learn from './learn.js';
import codex from './codex.js';
import over from './over.js';

export const SCREENS = {}; for (const s of [title, desk, stocks, company, credit, munis, commodities, options, swaps, deals, privately, empire, lmt, court, lab, reports, rivals, news, inbox, career, learn, codex, over]) SCREENS[s.id] = s;
export const NAV = [
  ['', ['desk', 'inbox', 'news']],
  ['Markets', ['stocks', 'credit', 'munis', 'commodities', 'options', 'swaps']],
  ['Raiding', ['deals', 'private', 'empire', 'lmt', 'court']],
  ['Research', ['lab', 'reports', 'learn', 'codex']],
  ['Standing', ['rivals', 'career']],
];
export const FOLD = { swaps: 'options', learn: 'codex' }; // a phone's row of sections has room for five
