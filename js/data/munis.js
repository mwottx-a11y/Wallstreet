// Municipal issuers: real places, invented finances. Every place here exists and every figure is the game's own. Pure data; docs/MUNI_MODEL.md section 3 says where it comes from.
// Rules for words about a place: nothing is quoted from, and no act, motive or competence is ascribed to, anybody who holds a real office. It is "the city", "the state", "the court".

export const REAL = 'Real places, invented finances.';

// ---------- the law, by state ----------
// auth: yes, the statute authorises it; evaluate, after neutral evaluation or a declared emergency; ask, somebody named must agree; none, no statute, so no eligibility under
// section 109(c)(2); never, a statute forbids it; board, Puerto Rico's own Act of Congress; state, only the State itself is in the atlas and a State is not a municipality.
// Checked in December 2026 against texts and quotations of them. sure: A, the text or a quotation of it was found; B, only surveys, which agree, and the page says no more than that nothing was found.
// lien: a statutory one, which a petition does not cut off (section 552(a) reaches only liens by agreement); on: the pledges that have it. watch: how a state steps in, where it can.
export const LAW = {
  AL: { name: 'Alabama', auth: 'yes', cite: 'Ala. Code 11-81-3', cases: 'It covers counties, cities, towns and some authorities, and not only those with refunding bonds: City of Prichard v. Balzer, 95 So. 3d 1 (Ala. 2012); In re Jefferson County, 469 B.R. 92 (Bankr. N.D. Ala. 2012).', sure: 'A' },
  CA: { name: 'California', auth: 'evaluate', cite: 'Gov. Code 53760 and 53760.3', ask: 'Neutral evaluation comes first, usually of up to 60 days, or a declared fiscal emergency (53760.5).', lien: 'A local general obligation bond has a statutory lien on the taxes levied for it, Gov. Code 53515.', on: ['ULT'], sure: 'A' },
  CO: { name: 'Colorado', auth: 'none', cite: 'C.R.S. 32-1-1403 and 37-32-102', cases: 'These authorise special districts, and irrigation and drainage districts. No statute was found for a city.', sure: 'A' },
  CT: { name: 'Connecticut', auth: 'ask', cite: 'Conn. Gen. Stat. 7-566', ask: 'It needs the express prior written consent of the Governor.', cases: 'In re City of Bridgeport, 129 B.R. 332 (Bankr. D. Conn. 1991), was dismissed because the city was not insolvent.', sure: 'A' },
  GA: { name: 'Georgia', auth: 'never', cite: 'O.C.G.A. 36-80-5', cases: 'No local government may file, and no officer may let it.', sure: 'A' },
  IL: { name: 'Illinois', auth: 'none', cite: '20 ILCS 3855/1-20(b)(15)', cases: 'That names the Illinois Power Agency. No statute names a city. In re Slocum Lake Drainage Dist., 336 B.R. 387 (Bankr. N.D. Ill. 2006), was dismissed for want of authority.', pens: 'A pension may not be diminished or impaired, Const. art. XIII, s. 5.', sure: 'A' },
  KY: { name: 'Kentucky', auth: 'ask', cite: 'KRS 66.400', ask: 'For a county, the state local debt officer and the state local finance officer approve the plan before the petition. One in default to its retirement system may not file.', lien: 'Bonds have a statutory lien on the tax revenues pledged for them, by operation of law, KRS 66.400.', on: ['ULT', 'LT'], sure: 'A' },
  LA: { name: 'Louisiana', auth: 'ask', cite: 'La. R.S. 39:619', ask: 'It needs the consent of the State.', sure: 'A' },
  MI: { name: 'Michigan', auth: 'ask', cite: 'MCL 141.1558 (Act 436 of 2012)', ask: 'An emergency manager recommends it and the governor approves in writing.', pens: 'Accrued pensions are a contract, Const. art. IX, s. 24, and chapter 9 can impair a contract: In re City of Detroit, 504 B.R. 97 (Bankr. E.D. Mich. 2013).', watch: 'under Act 436 of 2012', sure: 'A' },
  MN: { name: 'Minnesota', auth: 'yes', cite: 'Minn. Stat. 471.831', sure: 'A' },
  MO: { name: 'Missouri', auth: 'yes', cite: 'Mo. Rev. Stat. 427.100', sure: 'A' },
  NC: { name: 'North Carolina', auth: 'ask', cite: 'N.C.G.S. 23-48', ask: 'It needs the approval of the Local Government Commission.', watch: 'through the Local Government Commission', sure: 'A' },
  NE: { name: 'Nebraska', auth: 'yes', cite: 'Neb. Rev. Stat. 13-402', cases: 'Open to any political subdivision, except a city or village whose pension plan is funded below a stated share.', sure: 'A' },
  NV: { name: 'Nevada', auth: 'none', cite: '', cases: 'No statute was found that opens chapter 9 to anybody here.', sure: 'B' },
  NY: { name: 'New York', auth: 'yes', cite: 'Local Finance Law 85.80', ask: 'The municipality may file, or its emergency financial control board.', pens: 'A pension is a contract whose benefits may not be diminished or impaired, Const. art. V, s. 7.', sure: 'A' },
  OH: { name: 'Ohio', auth: 'ask', cite: 'R.C. 133.36', ask: 'It needs the approval of the tax commissioner.', watch: 'under its fiscal emergency law', sure: 'A' },
  PA: { name: 'Pennsylvania', auth: 'ask', cite: 'Act 47 of 1987', ask: 'A receiver may file with the written authorisation of the Secretary of Community and Economic Development.', cases: 'In re City of Harrisburg, 465 B.R. 744 (Bankr. M.D. Pa. 2011), was dismissed: an Act of that year forbade it.', watch: 'under Act 47', sure: 'A' },
  PR: { name: 'Puerto Rico', auth: 'board', cite: 'PROMESA, Pub. L. 114-187, 48 U.S.C. 2101 and following', ask: 'Section 101(52) of the Bankruptcy Code shuts chapter 9 to it. Only the Oversight Board can file, under Title III of PROMESA.', sure: 'A' },
  RI: { name: 'Rhode Island', auth: 'ask', cite: 'R.I. Gen. Laws 45-9-7', ask: 'A receiver appointed under state law may file.', lien: 'General obligation bonds have a first lien by statute on taxes and general revenues, 45-12-1. No court has yet had to test it.', on: ['ULT', 'LT'], watch: 'under chapter 45-9 of the General Laws', sure: 'A' },
  SC: { name: 'South Carolina', auth: 'yes', cite: 'S.C. Code 6-1-10', cases: 'In re Connector 2000 Ass’n, 447 B.R. 752 (Bankr. D.S.C. 2011), confirmed the plan of a toll road.', sure: 'A' },
  TX: { name: 'Texas', auth: 'yes', cite: 'Loc. Gov’t Code 140.001', sure: 'A' },
  AK: { name: 'Alaska', auth: 'state', cite: '', pens: 'Accrued benefits may not be diminished or impaired, Const. art. XII, s. 7.', sure: 'A' },
  NJ: { name: 'New Jersey', auth: 'state', cite: '', sure: 'A' },
  WA: { name: 'Washington', auth: 'state', cite: '', sure: 'A' },
};

// ---------- pledges ----------
// d: what the pledge costs in notches (section 6). lam: how a class of a town's creditors fares against the others (section 9). nc: what it gets without a court, against that estimate (section 8)
export const PLEDGE = {
  ULT: { n: 'Unlimited-tax general obligation', s: 'Unlimited tax', d: -.5, lam: .75, nc: 1.1, codex: 'general-obligation' },
  LT: { n: 'Limited-tax general obligation', s: 'Limited tax', d: 0, lam: .42, nc: .9, codex: 'limited-tax-bond' },
  STX: { n: 'Sales tax, pledged by statute', s: 'Sales tax', d: -3, lam: 0, nc: 1, codex: 'special-revenues' },
  REV: { n: 'Revenue bond', s: 'Revenue', d: 0, lam: 0, nc: 1, codex: 'revenue-bond' },
  COP: { n: 'Certificates of participation', s: 'Appropriation', d: 1.4, lam: .40, nc: .9, codex: 'certificate-of-participation' },
  POB: { n: 'Pension obligation bond, taxable', s: 'Pension, taxable', d: 1.6, lam: .25, nc: .9, codex: 'pension-obligation-bond' },
};

// ---------- the atlas ----------
// k: T lives on taxes, E on what it charges. w: what kind of thing it is, for sentences. rev: revenue a year, $m. For the figures see the table in section 3:
//   fx share of revenue going to debt service and pensions · res reserves over revenue · b sensitivity to the cycle · pf pensions funded · L pension liability over revenue · dsc net revenue
//   over debt service · room how far taxes can rise and services fall · q what ratios do not say, higher is worse · g drift a year · oil sensitivity to crude
// emp: [company, share of the tax base, or of an authority's usage; 'works' if its head office is elsewhere]. Codes of five letters are private companies, and one that is not there is left out.
// bonds: [pledge, face, years; 'esc' if it was refunded earlier and is paid from Treasuries in escrow at the call]
const T = (id, name, sh, w, st, rev, fig, emp, bonds, line, more) => ({ id, name, sh, w, st, k: 'T', rev, ...fig, emp, bonds, line, ...more });
const E = (...a) => ({ ...T(...a), k: 'E' });
export const ISSUERS = [
  T('CT', 'State of Connecticut', 'Connecticut', 'state', 'CT', 23000, { fx: .17, res: .12, b: 1.6, pf: .66, L: 1.7, room: .10, q: .3 }, [], [['ULT', 2600, 9], ['ULT', 1900, 19]], 'Insurance, submarines and a great many small towns, each with its own fire engine.'),
  T('NJ', 'State of New Jersey', 'New Jersey', 'state', 'NJ', 52000, { fx: .16, res: .07, b: 1.4, pf: .58, L: 1.7, room: .08, q: 1 }, [], [['ULT', 1700, 8], ['COP', 1300, 18]], 'Densely settled, frequently toured, and best known to its visitors by exit number.'),
  T('GA', 'State of Georgia', 'Georgia', 'state', 'GA', 31000, { fx: .07, res: .15, b: 1.3, pf: .90, L: .8, room: .12, q: -.5 }, [], [['ULT', 1200, 10], ['ULT', 800, 17]], 'Peaches, film sets and an airport most Americans have run through.'),
  T('WA', 'State of Washington', 'Washington State', 'state', 'WA', 32000, { fx: .09, res: .11, b: 1.5, pf: .90, L: .8, room: .09, q: .4 }, [], [['ULT', 1100, 7], ['ULT', 900, 18]], 'Aircraft, apples, software and rain, on one side of the mountains.'),
  T('MI', 'State of Michigan', 'Michigan', 'state', 'MI', 34000, { fx: .12, res: .09, b: 1.7, pf: .74, L: 1.3, room: .09, q: .6 }, [], [['ULT', 1200, 9], ['ULT', 1000, 20]], 'Two peninsulas, four lakes and an economy that turns when the motor car does.'),
  T('IL', 'State of Illinois', 'Illinois', 'state', 'IL', 50000, { fx: .27, res: .04, b: 1.5, pf: .46, L: 3.2, room: .07, q: 1.3 }, [], [['ULT', 3800, 8], ['ULT', 3100, 19], ['POB', 2400, 7]], 'Its constitution says a pension may not be diminished. It does not say what with.'),
  T('AK', 'State of Alaska', 'Alaska', 'state', 'AK', 6500, { fx: .09, res: .33, b: .8, pf: .78, L: 1.1, room: .10, q: .8, oil: .30 }, [], [['ULT', 500, 9], ['ULT', 400, 16]], 'No income tax, a great deal of oil, and a budget that watches the barrel.'),
  T('TX', 'State of Texas', 'Texas', 'state', 'TX', 72000, { fx: .06, res: .22, b: 1.3, pf: .82, L: .7, room: .12, q: -.6 }, [], [['ULT', 1500, 10], ['ULT', 1300, 21]], 'Large, growing and without an income tax, which it will mention.'),
  T('CA', 'State of California', 'California', 'state', 'CA', 190000, { fx: .13, res: .14, b: 2.2, pf: .76, L: 1.4, room: .09, q: .2 }, [], [['ULT', 5200, 9], ['ULT', 4600, 20]], 'The fourth season is budget season. A good year on the stock exchange is a good year here, and so is the other kind.'),
  T('PR', 'Commonwealth of Puerto Rico', 'Puerto Rico', 'commonwealth', 'PR', 12000, { fx: .34, res: .03, b: 1.2, pf: .10, L: 3.2, room: .06, q: 3.1, g: -.012 }, [], [['ULT', 3400, 12], ['ULT', 2900, 22], ['STX', 4100, 24]], 'Its bonds are exempt in every state. It cannot use chapter 9, and Congress wrote something else.'),
  E('PRW', 'Puerto Rico aqueduct and sewer system', 'Puerto Rico’s water system', 'system', 'PR', 1320, { dsc: 1.12, res: .15, b: .4, room: .05, q: 1.6, g: -.012 }, [], [['REV', 1560, 15], ['REV', 1320, 24]], 'Mountains, reservoirs and a great many miles of pipe.'),
  T('ROC', 'City of Rochester', 'Rochester', 'city', 'NY', 990, { fx: .24, res: .07, b: .9, pf: .80, L: 1.9, room: .06, q: 2.6, g: -.007 }, [['LTHG', .17], ['CHPEL', .02]], [['ULT', 280, 7], ['ULT', 220, 15], ['COP', 120, 12]], 'Built on film, optics and flour, and holds its winters in reserve.'),
  E('PTK', 'Pennsylvania Turnpike', 'The Pennsylvania Turnpike', 'authority', 'PA', 1500, { dsc: 1.6, res: .6, b: .8, room: .18, q: .3 }, [], [['REV', 900, 12, 'esc'], ['REV', 1100, 24]], 'Opened in 1940 and under repair since.', { auth: 'none', cite: '', why: 'It is an arm of the State. No statute was found that lets one of those file.' }),
  E('UMI', 'University of Michigan', 'The University of Michigan', 'university', 'MI', 9000, { dsc: 2.3, res: .35, b: .3, room: .15, q: .3 }, [], [['REV', 420, 10, 'esc'], ['REV', 520, 23]], 'Laboratories, hospitals and a stadium that holds more people than Ann Arbor would like to park.', { auth: 'none', cite: '', why: 'It is an arm of the State. No statute was found that lets one of those file.' }),
  T('SPO', 'City of Springfield, Ohio', 'Springfield, Ohio', 'city', 'OH', 270, { fx: .27, res: .04, b: 1.1, pf: .55, L: 2.6, room: .05, q: 3.4, g: -.010 }, [['GWTE', .22], ['OSTR', .02, 'works']], [['LT', 105, 7], ['LT', 125, 14], ['COP', 65, 9]], 'Tractors, and what is left when tractors have a slow year.'),
  T('JCO', 'Jefferson County, Alabama', 'Jefferson County', 'county', 'AL', 880, { fx: .12, res: .09, b: 1.0, pf: .85, L: .8, room: .06, q: 1.7 }, [['DRJX', .01], ['QTACR', .01]], [['LT', 120, 9], ['LT', 90, 16]], 'Birmingham, its suburbs, and iron ore, coal and limestone within sight of each other.'),
  E('JCS', 'Jefferson County sewer system', 'Jefferson County’s sewers', 'system', 'AL', 430, { dsc: 1.10, res: .12, b: .3, room: .04, q: 2.0, g: -.010 }, [], [['REV', 900, 18], ['REV', 690, 26]], 'Payable from the net revenues of the system and nothing else.', { why: 'The system is no debtor of its own. The County would file, as it did in 2011.' }),
  T('CLT', 'City of Charlotte', 'Charlotte', 'city', 'NC', 1700, { fx: .11, res: .26, b: .9, pf: .90, L: .8, room: .15, q: -.4, g: .006 }, [['GCIR', .07], ['GRVP', .01], ['TMPRT', .01]], [['ULT', 260, 8], ['ULT', 210, 18]], 'Banks, a hub and a skyline that is newer than the photograph.'),
  E('CLA', 'Charlotte airport', 'Charlotte’s airport', 'airport', 'NC', 430, { dsc: 1.55, res: .9, b: 1.8, room: .12, q: 1 }, [['GCIR', .45]], [['REV', 340, 11], ['REV', 480, 23]], 'Forty-five gates in every hundred belong to one airline.', { why: 'The airport is the City’s. It is the City that would file.' }),
  T('HAR', 'Harlan County, Kentucky', 'Harlan County', 'county', 'KY', 130, { fx: .10, res: .12, b: .8, pf: .62, L: .9, room: .07, q: 3.6, g: -.007 }, [['HCPL', .22]], [['LT', 50, 8], ['LT', 40, 16]], 'Mountains, coal once, poultry now.'),
  E('MHD', 'Midland County Hospital District', 'Midland’s hospital district', 'district', 'TX', 450, { dsc: 1.22, res: .16, b: .4, room: .03, q: 3.4, g: -.013, oil: .05 }, [['LLVE', .08]], [['REV', 125, 12], ['REV', 175, 22]], 'Busy when the rigs are, and just as busy when they are not.'),
  T('LKC', 'City of Lake Charles', 'Lake Charles', 'city', 'LA', 500, { fx: .20, res: .09, b: 1.2, pf: .66, L: 1.7, room: .07, q: 2.4, g: -.006, oil: .05 }, [['BWPY', .16], ['BYEL', .05]], [['LT', 130, 7], ['LT', 160, 14], ['STX', 140, 12]], 'Chemicals, a port and more weather than it budgeted for.'),
  T('SAV', 'City of Savannah', 'Savannah', 'city', 'GA', 480, { fx: .13, res: .17, b: 1.1, pf: .82, L: 1.0, room: .10, q: 1.4 }, [['PAPB', .14], ['TTRSF', .05]], [['ULT', 70, 8], ['ULT', 85, 17]], 'Squares, live oaks, a port and a paper mill, noticed in that order until the wind changes.'),
  E('SCN', 'Greenville Southern Connector', 'The Southern Connector', 'toll road', 'SC', 36, { dsc: 1.06, res: .5, b: 1.1, room: .05, q: 1.6, g: -.016 }, [], [['REV', 195, 16], ['REV', 180, 27]], 'Sixteen miles of toll road with room for everybody who was forecast.'),
  T('DET', 'City of Detroit', 'Detroit', 'city', 'MI', 1610, { fx: .32, res: .04, b: 1.1, pf: .58, L: 3.4, room: .06, q: 3.0, g: -.008 }, [['DLVN', .24]], [['ULT', 305, 7], ['LT', 385, 12], ['POB', 670, 11], ['COP', 210, 14]], 'Laid out for nearly two million people, and still sweeping the streets for them.'),
  E('DEW', 'Detroit regional water and sewer system', 'Detroit’s water system', 'system', 'MI', 1100, { dsc: 1.42, res: .55, b: .3, room: .18, q: 1.6, g: -.003 }, [['DLVN', .08]], [['REV', 620, 13], ['REV', 780, 25]], 'Better credit than its largest customer.'),
  E('OPD', 'Omaha public power', 'Omaha’s public power', 'district', 'NE', 1300, { dsc: 1.7, res: .5, b: .4, room: .14, q: .3 }, [], [['REV', 310, 9], ['REV', 420, 20]], 'Owned by the people it sends the bill to.'),
  T('CHI', 'City of Chicago', 'Chicago', 'city', 'IL', 5600, { fx: .36, res: .09, b: 1.1, pf: .31, L: 5.2, room: .10, q: .8 }, [['INLG', .005], ['GNTR', .005], ['UMBRL', .005]], [['ULT', 820, 8], ['ULT', 900, 18], ['ULT', 300, 24]], 'A lake, a river that runs the other way, and pension funds that would like to.'),
  T('CPS', 'Chicago public schools', 'Chicago’s schools', 'school district', 'IL', 7400, { fx: .18, res: .05, b: .7, pf: .50, L: 1.9, room: .05, q: 3.0, g: -.005 }, [], [['LT', 700, 10], ['LT', 900, 20]], 'Borrows each year against the taxes of the next.'),
  E('CHS', 'Chicago stadium authority', 'Chicago’s stadium authority', 'authority', 'IL', 62, { dsc: 1.22, res: .5, b: 2.0, room: .05, q: .6 }, [], [['COP', 180, 13], ['COP', 210, 25]], 'Paid from an appropriation, which is a promise to consider paying.'),
  T('STJ', 'City of St. Joseph, Missouri', 'St. Joseph', 'city', 'MO', 340, { fx: .17, res: .14, b: .9, pf: .70, L: 1.2, room: .07, q: 2.6, g: -.004 }, [['GPRV', .24]], [['ULT', 90, 8], ['COP', 120, 14]], 'The Pony Express left from here. General Provisions did not.'),
  T('FTC', 'City of Fort Collins', 'Fort Collins', 'city', 'CO', 760, { fx: .09, res: .27, b: 1.1, pf: .92, L: .5, room: .14, q: -.3, g: .006 }, [['PGSI', .15], ['DDRVR', .01]], [['ULT', 90, 9], ['COP', 80, 17]], 'Semiconductors, a university, bicycles.'),
  T('DUL', 'City of Duluth', 'Duluth', 'city', 'MN', 210, { fx: .13, res: .16, b: 1.0, pf: .86, L: .9, room: .08, q: 2.4 }, [['VAS', .17]], [['ULT', 46, 8], ['ULT', 38, 15]], 'A steep hill, a deep harbour and one steel works.'),
  T('HOU', 'City of Houston', 'Houston', 'city', 'TX', 3300, { fx: .17, res: .16, b: 1.0, pf: .74, L: 1.7, room: .09, q: .7, oil: .10 }, [['APRO', .06], ['CDPL', .04]], [['LT', 440, 8], ['LT', 420, 18], ['POB', 300, 12]], 'Rich when oil is, wet when the Gulf is, and prudent for about a year after either.'),
  T('MIS', 'Midland Independent School District', 'Midland’s schools', 'school district', 'TX', 340, { fx: .12, res: .20, b: .4, pf: .80, L: .6, room: .06, q: .8, oil: .10 }, [['LLVE', .10], ['SNDG', .03]], [['ULT', 240, 10], ['ULT', 260, 24]], 'Guaranteed by the state’s school fund, which owns land with oil under it.', { psf: 1 }),
  E('DMU', 'A municipal utility district near Dallas', 'A utility district near Dallas', 'district', 'TX', 14, { dsc: 1.22, res: .6, b: 2.4, room: .08, q: 1.8, g: .015 }, [['HRTG', .40]], [['REV', 48, 11], ['REV', 55, 21]], 'A developer, a well and several hundred future lawns.', { auth: 'ask', cite: 'Tex. Water Code 49.456', why: 'It needs the written authorisation of the state’s environmental commission, whose notice alone takes 30 days.' }),
  T('SDG', 'City of San Diego', 'San Diego', 'city', 'CA', 2600, { fx: .14, res: .20, b: 1.3, pf: .76, L: 1.6, room: .11, q: .2, g: .003 }, [['RBST', .02], ['NOON', .01]], [['ULT', 430, 9], ['COP', 390, 20]], 'The weather is included in the tax base.'),
  T('SAC', 'City of Sacramento', 'Sacramento', 'city', 'CA', 1170, { fx: .21, res: .10, b: 1.6, pf: .68, L: 2.1, room: .06, q: 2.2, g: -.005 }, [['RDVH', .06], ['BHER', .05]], [['ULT', 155, 9], ['POB', 270, 13], ['COP', 255, 18]], 'Two rivers, one capital, and summers that raise the electricity bill.'),
  T('HBG', 'City of Harrisburg', 'Harrisburg', 'city', 'PA', 260, { fx: .28, res: .04, b: 1.0, pf: .62, L: 2.2, room: .05, q: 3.6, g: -.006 }, [['LMFR', .12], ['TRPL', .02], ['APPLG', .02]], [['LT', 135, 6], ['LT', 205, 13], ['COP', 115, 9]], 'The capital of Pennsylvania, where much of the best property pays no tax because it belongs to Pennsylvania.'),
  E('LVV', 'Las Vegas visitors authority', 'The Las Vegas visitors authority', 'authority', 'NV', 480, { dsc: 1.95, res: .6, b: 2.6, room: .05, q: .8 }, [['GMDR', .45]], [['REV', 380, 10], ['REV', 420, 22]], 'A share of every hotel bill in the city.'),
  E('CHF', 'California Housing Finance Agency', 'California’s housing agency', 'agency', 'CA', 900, { dsc: 1.9, res: .8, b: .2, room: 0, q: -.4 }, [], [['REV', 350, 13], ['REV', 400, 25]], 'Lends to first-time buyers and is repaid early whenever rates fall.', { auth: 'none', cite: '', why: 'It is an arm of the State. No statute was found that lets one of those file.' }),
  T('PVD', 'City of Providence', 'Providence', 'city', 'RI', 810, { fx: .29, res: .05, b: .9, pf: .30, L: 2.4, room: .06, q: 2.2, g: -.007 }, [['HBST', .10]], [['ULT', 225, 8], ['ULT', 190, 15], ['POB', 255, 14]], 'Hills, universities, hospitals and a tax roll that goes round them.'),
  T('BRP', 'City of Bridgeport', 'Bridgeport', 'city', 'CT', 830, { fx: .27, res: .05, b: .9, pf: .52, L: 2.2, room: .05, q: 3.0, g: -.008 }, [['LOKS', .04]], [['ULT', 270, 8], ['ULT', 235, 16], ['POB', 250, 10]], 'Made sewing machines for the world. The world has nearly enough.'),
  T('TOL', 'City of Toledo', 'Toledo', 'city', 'OH', 780, { fx: .23, res: .06, b: 1.3, pf: .66, L: 1.9, room: .06, q: 2.8, g: -.008 }, [['BKAX', .11], ['CRKIL', .06], ['GRTH', .02], ['LDLW', .01]], [['LT', 190, 8], ['LT', 220, 15], ['COP', 120, 11]], 'Glass, scales and axles, on a lake that supplies the wind.'),
];
export const ISSUER = Object.fromEntries(ISSUERS.map((x) => [x.id, x]));

// ---------- the wire ----------
// {is} the short name, {name} the whole one, {w} what kind of thing it is. `if` as in newsdesk.js: a template that says more than its key does runs only when the fact is passed.
export const HEADLINES = {
  m_downgrade: [
    { h: '{is} cut to {rat}', b: 'The rating agencies give the budget as the reason. It was public.' },
    { h: '{is} downgraded a notch, to {rat}', b: 'The outlook was described as something to look out for.' },
    { h: '{is} loses its investment grade', b: 'It is now {rat}. Funds that may not hold such things have been told that they hold them.', if: { cross: true } },
    { h: '{is} is no longer investment grade', b: 'At {rat}, the {w} joins the part of the market where people read the documents.', if: { cross: true } },
  ],
  m_upgrade: [
    { h: '{is} raised to {rat}', b: 'More came in than went out, and somebody wrote it down.' },
    { h: '{is} upgraded a notch, to {rat}', b: 'The {w} is reported to have a reserve and no immediate plan for it.' },
    { h: '{is} is investment grade again', b: 'At {rat}, it may once more be bought by people who are not allowed to think about it.', if: { cross: true } },
    { h: '{is} regains its investment grade', b: 'It is now {rat}.', if: { cross: true } },
  ],
  m_accounts: [
    { h: '{is} accounts: {amt} less than thought', b: 'The auditors found the year {pct} of revenue worse than the budget had it.', if: { good: false } },
    { h: 'Audit finds {is} {amt} short of its own estimate', b: 'The difference is {pct} of a year’s revenue. It has been moved to the page where such things go.', if: { good: false } },
    { h: '{is} accounts: {amt} better than thought', b: 'The year closed {pct} of revenue ahead of the budget.', if: { good: true } },
    { h: 'Audit finds {is} {amt} ahead of its own estimate', b: 'The accounts came out better than the budget by {pct} of a year’s revenue. Nobody has been blamed.', if: { good: true } },
  ],
  m_oversight: [
    { h: '{is} goes under state oversight', b: 'Acting {law}, the state will look over the {w}’s spending until the figures improve. That usually finds two cents in the dollar.' },
    { h: 'State steps in at {is}', b: 'It is acting {law}. The {w}’s budgets now need a second signature.' },
  ],
  m_stateloan: [
    { h: 'State lends {is} {amt}', b: 'It is a loan, and it is made once.' },
    { h: '{is} borrows {amt} from the state', b: 'The money buys time. The terms do not say what for.' },
  ],
  m_stop: [
    { h: '{is} stops paying its bonds', b: 'Reserves are gone, {raise} are as high as they go, and more goes out than comes in. About {amt} of bonds are affected. Creditors cannot put a {w} into bankruptcy: there is no involuntary petition in chapter 9.' },
    { h: '{is} misses its debt service', b: 'The {w} has run out of money and of things to raise. {amt} of bonds stop paying today. It has not filed a petition, and nobody can file one for it.' },
  ],
  m_nocourt: [
    { h: '{is} and its creditors begin to talk', b: 'With no petition on file, there is no stay, no plan and nobody to bind a holder who says no. The parties expect it to take until about {date}.' },
    { h: 'No court for {is}, and no quick answer', b: 'Holders will have to agree among themselves. People who have done this before put the end at about {date}.' },
  ],
  m_out: [
    { h: '{is} settles with its bondholders at {cents} cents', b: 'Holders of the old bonds get new ones due in {year}. The average is {cents} cents on the dollar, and some classes did better than others.' },
    { h: '{is} pays again, after a fashion', b: 'New bonds replace the old at an average of {cents} cents on the dollar. The first coupon began today.' },
  ],
  m_call: [
    { h: '{is} calls its {bond}', b: '{amt} is repaid at par today, with a cheaper bond sold in its place.' },
    { h: '{is} refunds {amt} of its {bond}', b: 'Rates have fallen far enough for the {w} to borrow again and pay the old holders off at par.' },
  ],
  m_panic: [
    { h: 'Money leaves municipal bond funds', b: 'Funds are selling what they can, which is the good ones. Dealers have widened their quotes and gone to lunch.' },
    { h: 'Municipal funds pay out, and sell to do it', b: 'Nothing has happened to the towns. A great many people have decided to be somewhere else at the same time.' },
  ],
  m_ratio: [
    { h: 'Exempt bonds now yield {pct} of Treasuries', b: 'Ten years exempt pays {a}, and ten years taxed pays {b}. For anybody who pays tax, that is not a close call.' },
    { h: 'Tax exemption goes cheap', b: 'A ten-year exempt bond yields {pct} of what the Treasury does. Usually it is about two thirds.' },
  ],
};

// ---------- letters ----------
// Written only to somebody who holds the bonds, or who runs the company concerned.
export const LETTERS = {
  stop: { from: 'Trustee', subj: '{is} has stopped paying', body: '{name} did not make today’s payment on the bonds you hold: {held} of face. It has not filed a petition and cannot be made to. Counsel’s estimate is {est} cents on the dollar, and the talks are expected to last until about {date}. No interest is paid meanwhile. You may wait, or sell to somebody who will.' },
  out: { from: 'Trustee', subj: '{is}: your new bonds', body: 'The bonds of {name} that you held, {held} of face, have been exchanged for {face} of new ones at {cpn}, due in {year}. They are worth {val} today, {cents} cents on the old dollar. For tax this counts as a sale at that value.' },
  call: { from: 'Trustee', subj: '{is} has called your bonds', body: '{name} has repaid your {held} of {bond} at par. Rates have fallen since they were sold, which is why. The cash is in your account and will have to be lent again at whatever is on offer now.' },
  esc: { from: 'Trustee', subj: '{is}: repaid from escrow', body: 'Your {held} of {bond} from {name} has been repaid at par, out of the Treasuries that were set aside for it. Nobody at the {w} had to do anything.' },
  paid: { from: 'Trustee', subj: '{is}: repaid at maturity', body: '{name} has repaid your {held} of {bond} at par, on the day it said it would. This happens oftener than the newspapers suggest.' },
  jan: { from: 'Accountant', subj: 'Interest you may not deduct', body: 'You owed your broker money last year and held tax-exempt bonds. Interest on a loan used to carry exempt bonds is not deductible (section 265(a)(2)), and in a margin account everything is pledged for the loan. {dis} of the interest you paid therefore came off nothing. This is the only letter you will have about it; the tax report goes on counting.' },
};
