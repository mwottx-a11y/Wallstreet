// Municipal issuers: real places, invented finances. Every place here exists and every figure is the game's own. Pure data; docs/MUNI_MODEL.md section 3 says where it comes from.
// Rules for words about a place: nothing is quoted from, and no act, motive or competence is ascribed to, anybody who holds a real office. It is "the city", "the state", "the court".

export const REAL = 'Real places, invented finances.';

// ---------- the law, by state ----------
// auth: yes, the statute authorises it; evaluate, after neutral evaluation or a declared emergency; ask, somebody named must agree; none, no statute, so no eligibility under
// section 109(c)(2); never, a statute forbids it; board, Puerto Rico's own Act of Congress; state, only the State itself is in the atlas and a State is not a municipality.
// Checked in December 2026 against texts and quotations of them. sure: A, the text or a quotation of it was found; B, only surveys, which agree, and the page says no more than that nothing was found.
// rev: what happens to a system's net revenues after a petition where a court has said; where none has, it is open and the town chooses ('open': a court has said that it may choose). days: how long whoever must agree takes to say so, if longer than three weeks.
// lien: a statutory one, which a petition does not cut off (section 552(a) reaches only liens by agreement); on: the pledges that have it. watch: how a state steps in, where it can.
export const LAW = {
  AL: { name: 'Alabama', auth: 'yes', cite: 'Ala. Code 11-81-3', cases: 'It covers counties, cities, towns and some authorities, and not only those with refunding bonds: City of Prichard v. Balzer, 95 So. 3d 1 (Ala. 2012); In re Jefferson County, 469 B.R. 92 (Bankr. N.D. Ala. 2012).', rev: ['on', 'In re Jefferson County, 474 B.R. 228 (Bankr. N.D. Ala. 2012): the stay does not bar payment of pledged sewer revenues, whoever holds them.'], sure: 'A' },
  CA: { name: 'California', auth: 'evaluate', cite: 'Gov. Code 53760 and 53760.3', ask: 'Neutral evaluation comes first, usually of up to 60 days, or a declared fiscal emergency (53760.5).', lien: 'A local general obligation bond has a statutory lien on the taxes levied for it, Gov. Code 53515.', on: ['ULT'], sure: 'A' },
  CO: { name: 'Colorado', auth: 'none', cite: 'C.R.S. 32-1-1403 and 37-32-102', cases: 'These authorise special districts, and irrigation and drainage districts. No statute was found for a city.', sure: 'A' },
  CT: { name: 'Connecticut', auth: 'ask', cite: 'Conn. Gen. Stat. 7-566', ask: 'It needs the express prior written consent of the Governor.', cases: 'In re City of Bridgeport, 129 B.R. 332 (Bankr. D. Conn. 1991), was dismissed because the city was not insolvent.', sure: 'A' },
  GA: { name: 'Georgia', auth: 'never', cite: 'O.C.G.A. 36-80-5', cases: 'No local government may file, and no officer may let it.', sure: 'A' },
  IL: { name: 'Illinois', auth: 'none', cite: '20 ILCS 3855/1-20(b)(15)', cases: 'That names the Illinois Power Agency. For a unit of under 25,000 people a commission may recommend a petition, 50 ILCS 320/9. No statute was found that authorises a city of this size. In re Slocum Lake Drainage Dist., 336 B.R. 387 (Bankr. N.D. Ill. 2006), was dismissed for want of authority.', pens: 'A pension may not be diminished or impaired, Const. art. XIII, s. 5.', sure: 'A' },
  KY: { name: 'Kentucky', auth: 'ask', cite: 'KRS 66.400', ask: 'For a county, the state local debt officer and the state local finance officer approve the plan before the petition. One in default to its retirement system may not file.', lien: 'Bonds have a statutory lien on the tax revenues pledged for them, by operation of law, KRS 66.400.', on: ['ULT', 'LT'], days: 45, sure: 'A' },
  LA: { name: 'Louisiana', auth: 'ask', cite: 'La. R.S. 39:619', ask: 'It needs the consent of the State.', sure: 'A' },
  MI: { name: 'Michigan', auth: 'ask', cite: 'MCL 141.1558 (Act 436 of 2012)', ask: 'An emergency manager recommends it and the governor approves in writing.', pens: 'Accrued pensions are a contract, Const. art. IX, s. 24, and chapter 9 can impair a contract: In re City of Detroit, 504 B.R. 97 (Bankr. E.D. Mich. 2013).', watch: 'under Act 436 of 2012', sure: 'A' },
  MN: { name: 'Minnesota', auth: 'yes', cite: 'Minn. Stat. 471.831', sure: 'A' },
  MO: { name: 'Missouri', auth: 'yes', cite: 'Mo. Rev. Stat. 427.100', sure: 'A' },
  NC: { name: 'North Carolina', auth: 'ask', cite: 'N.C.G.S. 23-48', ask: 'It needs the approval of the Local Government Commission.', watch: 'through the Local Government Commission', sure: 'A' },
  NE: { name: 'Nebraska', auth: 'yes', cite: 'Neb. Rev. Stat. 13-402', cases: 'Open to any political subdivision, except a city or village whose pension plan is funded below a stated share.', sure: 'A' },
  NV: { name: 'Nevada', auth: 'none', cite: '', cases: 'No statute was found that opens chapter 9 to anybody here.', sure: 'B' },
  NY: { name: 'New York', auth: 'yes', cite: 'Local Finance Law 85.80', ask: 'The municipality may file, or its emergency financial control board.', pens: 'A pension is a contract whose benefits may not be diminished or impaired, Const. art. V, s. 7.', sure: 'A' },
  OH: { name: 'Ohio', auth: 'ask', cite: 'R.C. 133.36', ask: 'It needs the approval of the tax commissioner.', watch: 'under its fiscal emergency law', sure: 'A' },
  PA: { name: 'Pennsylvania', auth: 'ask', cite: 'Act 47 of 1987, 53 P.S. 11701.706(a)(9)', ask: 'A receiver may file with the written authorisation of the Secretary of Community and Economic Development. Short of a fiscal emergency the city itself may apply to the Secretary, on conditions (53 P.S. 11701.261).', cases: 'In re City of Harrisburg, 465 B.R. 744 (Bankr. M.D. Pa. 2011), was dismissed: an Act of that year forbade it.', watch: 'under Act 47', sure: 'A' },
  PR: { name: 'Puerto Rico', auth: 'board', cite: 'PROMESA, Pub. L. 114-187, 48 U.S.C. 2101 and following', ask: 'Section 101(52) of the Bankruptcy Code shuts chapter 9 to it. Only the Oversight Board can file, under Title III of PROMESA.', rev: ['off', 'Assured Guaranty Corp. v. FOMB, 919 F.3d 121 (1st Cir. 2019): section 922(d) permits payment and does not command it.'], sure: 'A' },
  RI: { name: 'Rhode Island', auth: 'ask', cite: 'R.I. Gen. Laws 45-9-7', ask: 'A receiver appointed under state law may file.', lien: 'General obligation bonds have a first lien by statute on taxes and general revenues, 45-12-1. No court has yet had to test it.', on: ['ULT', 'LT'], watch: 'under chapter 45-9 of the General Laws', rev: ['open', 'Assured Guaranty Corp. v. FOMB, 919 F.3d 121 (1st Cir. 2019): section 922(d) permits payment and does not command it, so the debtor chooses.'], sure: 'A' },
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
  STX: { n: 'Sales tax, set aside for the bonds', s: 'Sales tax', d: -3, lam: 0, nc: 1, codex: 'special-revenues' },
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
  T('PR', 'Commonwealth of Puerto Rico', 'Puerto Rico', 'commonwealth', 'PR', 12000, { fx: .34, res: .03, b: 1.2, pf: .10, L: 3.2, room: .06, q: 3.1, g: -.008 }, [], [['ULT', 3400, 12], ['ULT', 2900, 22], ['STX', 4100, 24]], 'Its bonds are exempt in every state. It cannot use chapter 9, and Congress wrote something else.', { tax: 'The sales tax behind these bonds is set aside for them by statute.' }),
  E('PRW', 'Puerto Rico aqueduct and sewer system', 'Puerto Rico’s water system', 'system', 'PR', 1320, { dsc: 1.12, res: .15, b: .4, room: .05, q: 1.6, g: -.008 }, [], [['REV', 1560, 15], ['REV', 1320, 24]], 'Mountains, reservoirs and a great many miles of pipe.'),
  T('ROC', 'City of Rochester', 'Rochester', 'city', 'NY', 990, { fx: .24, res: .07, b: .9, pf: .80, L: 1.9, room: .06, q: 2.6, g: -.0045 }, [['LTHG', .17], ['CHPEL', .02]], [['ULT', 280, 7], ['ULT', 220, 15], ['COP', 120, 12]], 'Built on film, optics and flour, and holds its winters in reserve.'),
  E('PTK', 'Pennsylvania Turnpike', 'The Pennsylvania Turnpike', 'authority', 'PA', 1500, { dsc: 1.6, res: .6, b: .8, room: .18, q: .3 }, [], [['REV', 900, 12, 'esc'], ['REV', 1100, 24]], 'Opened in 1940 and under repair since.', { auth: 'none', cite: '', why: 'It is an arm of the State. No statute was found that lets one of those file.' }),
  E('UMI', 'University of Michigan', 'The University of Michigan', 'university', 'MI', 9000, { dsc: 2.3, res: .35, b: .3, room: .15, q: .3 }, [], [['REV', 420, 10, 'esc'], ['REV', 520, 23]], 'Laboratories, hospitals and a stadium that holds more people than Ann Arbor would like to park.', { auth: 'none', cite: '', why: 'It is an arm of the State. No statute was found that lets one of those file.' }),
  T('SPO', 'City of Springfield, Ohio', 'Springfield, Ohio', 'city', 'OH', 270, { fx: .27, res: .04, b: 1.1, pf: .55, L: 2.6, room: .05, q: 3.4, g: -.0065 }, [['GWTE', .22], ['OSTR', .02, 'works']], [['LT', 105, 7], ['LT', 125, 14], ['COP', 65, 9]], 'Tractors, and what is left when tractors have a slow year.'),
  T('JCO', 'Jefferson County, Alabama', 'Jefferson County', 'county', 'AL', 880, { fx: .12, res: .09, b: 1.0, pf: .85, L: .8, room: .06, q: 1.7 }, [['DRJX', .01], ['QTACR', .01]], [['LT', 120, 9], ['LT', 90, 16]], 'Birmingham, its suburbs, and iron ore, coal and limestone within sight of each other.'),
  E('JCS', 'Jefferson County sewer system', 'Jefferson County’s sewer system', 'system', 'AL', 430, { dsc: 1.10, res: .12, b: .3, room: .04, q: 2.0, g: -.0065 }, [], [['REV', 900, 18], ['REV', 690, 26]], 'Payable from the net revenues of the system and nothing else.', { filer: 'Jefferson County', fw: 'County', cs: 'Jefferson County sewer', own: 'The County goes on paying its own bonds, which section 904 leaves to it, and the plan does not touch them.', why: 'The system is no debtor of its own. The County would file, as it did in 2011.' }),
  T('CLT', 'City of Charlotte', 'Charlotte', 'city', 'NC', 1700, { fx: .11, res: .26, b: .9, pf: .90, L: .8, room: .15, q: -.4, g: .006 }, [['GCIR', .07], ['GRVP', .01], ['TMPRT', .01]], [['ULT', 260, 8], ['ULT', 210, 18]], 'Banks, a hub and a skyline that is newer than the photograph.'),
  E('CLA', 'Charlotte airport', 'Charlotte’s airport', 'airport', 'NC', 430, { dsc: 1.55, res: .9, b: 1.8, room: .12, q: 1 }, [['GCIR', .45]], [['REV', 340, 11], ['REV', 480, 23]], 'Forty-five gates in every hundred belong to one airline.', { filer: 'The City of Charlotte', fw: 'City', cs: 'Charlotte airport', own: 'The City goes on paying its own bonds, which section 904 leaves to it, and the plan does not touch them.', why: 'The airport is the City’s. It is the City that would file.' }),
  T('HAR', 'Harlan County, Kentucky', 'Harlan County', 'county', 'KY', 130, { fx: .10, res: .12, b: .8, pf: .62, L: .9, room: .07, q: 3.6, g: -.0045 }, [['HCPL', .22]], [['LT', 50, 8], ['LT', 40, 16]], 'Mountains, coal once, poultry now.'),
  E('MHD', 'Midland County Hospital District', 'Midland’s hospital district', 'district', 'TX', 450, { dsc: 1.22, res: .16, b: .4, room: .03, q: 3.4, g: -.0085, oil: .05 }, [['LLVE', .08]], [['REV', 125, 12], ['REV', 175, 22]], 'Busy when the rigs are, and just as busy when they are not.'),
  T('LKC', 'City of Lake Charles', 'Lake Charles', 'city', 'LA', 500, { fx: .20, res: .09, b: 1.2, pf: .66, L: 1.7, room: .07, q: 2.4, g: -.004, oil: .05 }, [['BWPY', .16], ['BYEL', .05]], [['LT', 130, 7], ['LT', 160, 14], ['STX', 140, 12]], 'Chemicals, a port and more weather than it budgeted for.', { tax: 'The sales tax behind these bonds was levied for streets and drainage and for nothing else, which makes it special revenue: section 902(2)(E).' }),
  T('SAV', 'City of Savannah', 'Savannah', 'city', 'GA', 480, { fx: .13, res: .17, b: 1.1, pf: .82, L: 1.0, room: .10, q: 1.4 }, [['PAPB', .14], ['TTRSF', .05]], [['ULT', 70, 8], ['ULT', 85, 17]], 'Squares, live oaks, a port and a paper mill, noticed in that order until the wind changes.'),
  E('SCN', 'Greenville Southern Connector', 'The Southern Connector', 'toll road', 'SC', 36, { dsc: 1.06, res: .5, b: 1.1, room: .05, q: 1.6, g: -.0105 }, [], [['REV', 195, 16], ['REV', 180, 27]], 'Sixteen miles of toll road with room for everybody who was forecast.'),
  T('DET', 'City of Detroit', 'Detroit', 'city', 'MI', 1610, { fx: .32, res: .04, b: 1.1, pf: .58, L: 3.4, room: .06, q: 3.0, g: -.005 }, [['DLVN', .24]], [['ULT', 305, 7], ['LT', 385, 12], ['POB', 670, 11], ['COP', 210, 14]], 'Laid out for nearly two million people, and still sweeping the streets for them.'),
  E('DEW', 'Detroit regional water and sewer system', 'Detroit’s water system', 'system', 'MI', 1100, { dsc: 1.42, res: .55, b: .3, room: .18, q: 1.6, g: -.002 }, [['DLVN', .08]], [['REV', 620, 13], ['REV', 780, 25]], 'Better credit than its largest customer.'),
  E('OPD', 'Omaha public power', 'Omaha’s public power', 'district', 'NE', 1300, { dsc: 1.7, res: .5, b: .4, room: .14, q: .3 }, [], [['REV', 310, 9], ['REV', 420, 20]], 'Owned by the people it sends the bill to.'),
  T('CHI', 'City of Chicago', 'Chicago', 'city', 'IL', 5600, { fx: .36, res: .09, b: 1.1, pf: .31, L: 5.2, room: .10, q: .8 }, [['INLG', .005], ['GNTR', .005], ['UMBRL', .005]], [['ULT', 820, 8], ['ULT', 900, 18], ['ULT', 300, 24]], 'A lake, a river that runs the other way, and pension funds that would like to.'),
  T('CPS', 'Chicago public schools', 'Chicago’s schools', 'school district', 'IL', 7400, { fx: .18, res: .05, b: .7, pf: .50, L: 1.9, room: .05, q: 3.0, g: -.003 }, [], [['LT', 700, 10], ['LT', 900, 20]], 'Borrows each year against the taxes of the next.'),
  E('CHS', 'Chicago stadium authority', 'Chicago’s stadium authority', 'authority', 'IL', 62, { dsc: 1.22, res: .5, b: 2.0, room: .05, q: .6 }, [], [['COP', 180, 13], ['COP', 210, 25]], 'Paid from an appropriation, which is a promise to consider paying.'),
  T('STJ', 'City of St. Joseph, Missouri', 'St. Joseph', 'city', 'MO', 340, { fx: .17, res: .14, b: .9, pf: .70, L: 1.2, room: .07, q: 2.6, g: -.0025 }, [['GPRV', .24]], [['ULT', 90, 8], ['COP', 120, 14]], 'The Pony Express left from here. General Provisions did not.'),
  T('FTC', 'City of Fort Collins', 'Fort Collins', 'city', 'CO', 760, { fx: .09, res: .27, b: 1.1, pf: .92, L: .5, room: .14, q: -.3, g: .006 }, [['PGSI', .15], ['DDRVR', .01]], [['ULT', 90, 9], ['COP', 80, 17]], 'Semiconductors, a university, bicycles.'),
  T('DUL', 'City of Duluth', 'Duluth', 'city', 'MN', 210, { fx: .13, res: .16, b: 1.0, pf: .86, L: .9, room: .08, q: 2.4 }, [['VAS', .17]], [['ULT', 46, 8], ['ULT', 38, 15]], 'A steep hill, a deep harbour and one steel works.'),
  T('HOU', 'City of Houston', 'Houston', 'city', 'TX', 3300, { fx: .17, res: .16, b: 1.0, pf: .74, L: 1.7, room: .09, q: .7, oil: .10 }, [['APRO', .06], ['CDPL', .04]], [['LT', 440, 8], ['LT', 420, 18], ['POB', 300, 12]], 'Rich when oil is, wet when the Gulf is, and prudent for about a year after either.'),
  T('MIS', 'Midland Independent School District', 'Midland’s schools', 'school district', 'TX', 340, { fx: .12, res: .20, b: .4, pf: .80, L: .6, room: .06, q: .8, oil: .10 }, [['LLVE', .10], ['SNDG', .03]], [['ULT', 240, 10], ['ULT', 260, 24]], 'Guaranteed by the state’s school fund, which owns land with oil under it.', { psf: 1 }),
  E('DMU', 'Trophy Club Municipal Utility District No. 1', 'Trophy Club’s utility district', 'district', 'TX', 14, { dsc: 1.22, res: .6, b: 2.4, room: .08, q: 1.8, g: .015 }, [['HRTG', .40]], [['REV', 48, 11], ['REV', 55, 21]], 'Water in, waste water out, and a golf course to put some of it on.', { auth: 'ask', cite: 'Tex. Water Code 49.456', why: 'It needs the written authorisation of the state’s environmental commission, whose notice alone takes 30 days.', days: 45 }),
  T('SDG', 'City of San Diego', 'San Diego', 'city', 'CA', 2600, { fx: .14, res: .20, b: 1.3, pf: .76, L: 1.6, room: .11, q: .2, g: .003 }, [['RBST', .02], ['NOON', .01]], [['ULT', 430, 9], ['COP', 390, 20]], 'The weather is included in the tax base.'),
  T('SAC', 'City of Sacramento', 'Sacramento', 'city', 'CA', 1170, { fx: .21, res: .10, b: 1.6, pf: .68, L: 2.1, room: .06, q: 2.2, g: -.003 }, [['RDVH', .06], ['BHER', .05]], [['ULT', 155, 9], ['POB', 270, 13], ['COP', 255, 18]], 'Two rivers, one capital, and summers that raise the electricity bill.'),
  T('HBG', 'City of Harrisburg', 'Harrisburg', 'city', 'PA', 260, { fx: .28, res: .04, b: 1.0, pf: .62, L: 2.2, room: .05, q: 3.6, g: -.004 }, [['LMFR', .12], ['TRPL', .02], ['APPLG', .02]], [['LT', 135, 6], ['LT', 205, 13], ['COP', 115, 9]], 'The capital of Pennsylvania, where much of the best property pays no tax because it belongs to Pennsylvania.'),
  E('LVV', 'Las Vegas visitors authority', 'The Las Vegas visitors authority', 'authority', 'NV', 480, { dsc: 1.95, res: .6, b: 2.6, room: .05, q: .8 }, [['GMDR', .45]], [['REV', 380, 10], ['REV', 420, 22]], 'A share of every hotel bill in the city.'),
  E('CHF', 'California Housing Finance Agency', 'California’s housing agency', 'agency', 'CA', 900, { dsc: 1.9, res: .8, b: .2, room: 0, q: -.4 }, [], [['REV', 350, 13], ['REV', 400, 25]], 'Lends to first-time buyers and is repaid early whenever rates fall.', { auth: 'none', cite: '', why: 'It is an arm of the State. No statute was found that lets one of those file.' }),
  T('PVD', 'City of Providence', 'Providence', 'city', 'RI', 810, { fx: .29, res: .05, b: .9, pf: .30, L: 2.4, room: .06, q: 2.2, g: -.0045 }, [['HBST', .10]], [['ULT', 225, 8], ['ULT', 190, 15], ['POB', 255, 14]], 'Hills, universities, hospitals and a tax roll that goes round them.'),
  T('BRP', 'City of Bridgeport', 'Bridgeport', 'city', 'CT', 830, { fx: .27, res: .05, b: .9, pf: .52, L: 2.2, room: .05, q: 3.0, g: -.005 }, [['LOKS', .04]], [['ULT', 270, 8], ['ULT', 235, 16], ['POB', 250, 10]], 'Made sewing machines for the world. The world has nearly enough.'),
  T('TOL', 'City of Toledo', 'Toledo', 'city', 'OH', 780, { fx: .23, res: .06, b: 1.3, pf: .66, L: 1.9, room: .06, q: 2.8, g: -.005 }, [['BKAX', .11], ['CRKIL', .05], ['GRTH', .02], ['LDLW', .01]], [['LT', 190, 8], ['LT', 220, 15], ['COP', 120, 11]], 'Glass, scales and axles, on a lake that supplies the wind.'),
];
// Who else buys what is in trouble: two family trusts, known to the register and to nobody's league table, and funds from the list of lenders that are in this market under their own names.
export const TRUST = { TK: 'Kettlewell family trust', TP: 'Prokopchuk family trust' };
export const ISSUER = Object.fromEntries(ISSUERS.map((x) => [x.id, x]));
export const theName = (I) => (/County, |^Trophy Club|public |airport$/.test(I.name) ? I.name : `the ${I.name}`); // as it stands in the middle of a sentence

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
    { h: '{is} stops paying its bonds', b: 'Reserves are gone, {raise} are as high as they go, and more goes out than comes in. About {amt} of bonds are affected. Creditors cannot put a {w} into bankruptcy: there is no involuntary petition in chapter 9.', if: { pr: false } },
    { h: '{is} misses its debt service', b: 'The {w} has run out of money and of things to raise. {amt} of bonds stop paying today. It has not filed a petition, and its creditors cannot file one.', if: { pr: false } },
    { h: '{is} stops paying its bonds', b: 'Reserves are gone, {raise} are as high as they go, and more goes out than comes in. About {amt} of bonds are affected. Only the Oversight Board can take it to court, and no creditor can.', if: { pr: true } },
    { h: '{is} misses its debt service', b: 'The {w} has run out of money and of things to raise. {amt} of bonds stop paying today. Chapter 9 is closed to it. What it has is PROMESA, and holders are asked first.', if: { pr: true } },
  ],
  m_due: [
    { h: '{is} cannot repay a bond that is due', b: '{due} fell due today. It meant to borrow the money, and nobody would lend it. {amt} of bonds stop paying.' },
    { h: 'No takers for a new bond from {is}', b: 'The {w} had {due} to repay today and offered a new issue in its place. {amt} of bonds stop paying.' },
  ],
  m_offer: [
    { h: '{is} offers new bonds for old, and fewer of them', b: 'About {amt} is asked for, at {cents} cents on the dollar. {need} The answers are due by {date}.', if: { less: true } },
    { h: '{is} offers new bonds for old, and longer ones', b: 'About {amt} is asked for, at par, to be paid later than was promised. {need} The answers are due by {date}.', if: { less: false } },
    { h: '{is} asks its bondholders to take {cents} cents', b: 'The {w} would issue new bonds for {amt} of old ones. {need} Holders have until {date}.' },
  ],
  m_offer_done: [
    { h: '{is} exchange carries, with {pct} in favour', b: 'Holders of {amt} get new bonds worth {cents} cents on the dollar. No court was needed.' },
    { h: 'Holders take {is}’s offer', b: '{pct} said yes. The new bonds are worth {cents} cents on the old dollar.' },
  ],
  m_vote_done: [
    { h: '{is} vote carries, with {pct} in favour', b: 'The Oversight Board certifies it and asks the District Court for its order. From that day it binds everybody, whether they voted or not. New bonds worth {cents} cents on the dollar follow about {date}.' },
    { h: 'Holders vote for {is}’s offer', b: '{pct} said yes, and enough of them voted. Title VI wants an order of the District Court as well, which is expected about {date}. The new bonds are worth {cents} cents on the old dollar.' },
  ],
  m_offer_fail: [
    { h: 'Exchange fails at {is} with {pct} in favour of it', b: '{need} The bonds are handed back and nobody is better off, except for having been asked.' },
    { h: '{is} offer falls short', b: '{pct} said yes. {need} A minority that says no cannot be bound outside a court.', if: { pr: false } },
  ],
  m_ask_yes: [
    { h: 'The State agrees that {by} may file', b: 'Its law asks for that before a petition: {cite}. The papers follow about {date}.' },
    { h: '{by} has leave to file chapter 9', b: 'The State has agreed, as {cite} requires. A petition is expected about {date}.' },
  ],
  m_ask_no: [
    { h: 'The State does not agree that {by} may file', b: 'Without that agreement there is no eligibility, {cite} and section 109(c)(2). Holders and the {w} will have to settle by themselves.' },
    { h: 'No leave for {by} to file', b: 'The State has not agreed, and under {cite} that is the end of chapter 9 for now.' },
  ],
  m_file: [
    { h: '{by} files for chapter 9', b: 'Every suit and levy stops. {auth} The next question is whether the {w} is entitled to be there.', if: { sys: false } },
    { h: 'Chapter 9 petition for {is}', b: 'The stay covers officers and inhabitants too (section 922(a)). {auth} Objections are due within eight weeks.', if: { sys: false } },
    { h: '{by} files chapter 9 over the debt of {the}', b: '{auth} The debtor is not the {sys} but its owner, and the case is about these bonds.', if: { sys: true } },
    { h: 'Chapter 9 petition over {the}', b: '{by} is the debtor. {auth}', if: { sys: true } },
  ],
  m_t3: [
    { h: 'Oversight Board files a Title III case for {is}', b: 'Under PROMESA only the Board can file or propose a plan, and filing is itself the order for relief. Interest stops today.' },
    { h: '{is} enters Title III', b: 'It cannot use chapter 9, so Congress wrote it something of its own. The Oversight Board has filed, and creditors wait for a plan.' },
  ],
  m_eligible: [
    { h: '{by} eligible for chapter 9, court finds', b: 'The order for relief is entered (section 921(d)). Only the {w} may propose a plan, and it is expected about {date}.' },
    { h: 'Court lets the {is} case go on', b: 'The petition met section 109(c). A plan is expected about {date}. Nobody but the debtor may write one.' },
  ],
  m_dismissed: [
    { h: '{is} petition dismissed', b: 'The court was not satisfied that {why}. The stay ends and holders are where they were, less the time.' },
    { h: 'Court throws out the {is} case', b: 'It found that the petition fell short on one point: that {why}. What follows is talk.' },
  ],
  m_committee: [
    { h: 'Court orders a committee of creditors in the {is} case', b: 'It was asked to under section 1102(a)(2) and found one necessary. Scattered holders now have somebody who reads the papers.', if: { t3: false } },
    { h: '{is} creditors get a committee', b: 'The court ordered one on a holder’s motion. In chapter 9 that does not happen by itself.', if: { t3: false } },
    { h: 'Committee of creditors named for {is}', b: 'The United States trustee has appointed it, as section 1102 of the Code, which PROMESA brings in, provides.', if: { t3: true } },
    { h: '{is} creditors get a committee', b: 'The trustee has named one, and it has asked for the papers.', if: { t3: true } },
  ],
  m_nocomm: [
    { h: 'No committee in the {is} case', b: 'The court heard the motion and found holders well enough represented without one.' },
    { h: 'Court declines to order a committee for {is}', b: 'Section 1102(a)(2) asks whether one is necessary. The court thought not.' },
  ],
  m_plan: [
    { h: '{by} files its plan{whose}: bonds at {cents} cents, pensions at {pen}', b: 'A long-range forecast came with it, and counsel’s estimates have moved {way}. Ballots go out about {date}.', if: { pens: true } },
    { h: '{is} plan offers bondholders {cents} cents', b: 'Pensions get {pen}. The difference is what the next two months will be about.', if: { pens: true } },
    { h: '{by} files its plan{whose}: bonds at {cents} cents', b: 'A long-range forecast came with it, and counsel’s estimates have moved {way}. Ballots go out about {date}.', if: { pens: false } },
    { h: '{is} plan offers bondholders {cents} cents', b: 'It rests on a forecast of what the charges will bring in. Ballots go out about {date}.', if: { pens: false } },
  ],
  m_settle: [
    { h: '{is} settles with its {cls} holders at {cents} cents', b: 'The class will support the plan. Everybody in it gets the same.' },
    { h: '{cls} class signs with {is}', b: 'The figure is {cents} cents on the dollar, up from what the plan first said.' },
  ],
  m_rows: [
    { h: 'Judge would confirm {is} plan but for one row', b: 'The trouble is that {row}. The {w} has about ten weeks to amend it.' },
    { h: '{is} plan falls short at its hearing', b: 'The court’s point was that {row}. An amended plan is promised, with rather more in it for whoever objected.' },
  ],
  m_confirm: [
    { h: '{is} plan confirmed', b: 'Bondholders get {cents} cents on average, in new bonds, when the plan takes effect about {date}.' },
    { h: 'Court confirms the {is} plan', b: 'The new bonds go out about {date}. They are worth {cents} cents on the old dollar, on average.' },
  ],
  m_leave: [
    { h: '{is} plan refused, with leave to try once more', b: 'The court gave the {w} time for another (section 930(a)(5) allows for it). The holdouts have been offered what they asked. New ballots are due by {date}.', if: { more: true } },
    { h: 'One more plan for {is}', b: 'Confirmation is refused and dismissal put off. The {w} has met the objectors’ figure, and holders vote again by {date}.', if: { more: true } },
    { h: '{is} plan refused, with leave to try once more', b: 'Nobody had voted against it, and the court would not pass it. The {w} has until {date} to satisfy the judge (section 930(a)(5) allows for it).', if: { more: false } },
    { h: 'One more hearing for {is}', b: 'Every class accepted, and that was not the difficulty. The court hears the {w} again on {date}.', if: { more: false } },
  ],
  m_refused: [
    { h: '{is} plan refused and its case dismissed', b: 'If confirmation is refused the court shall dismiss: section 930(b). Creditors have won, and are owed exactly what they were.' },
    { h: 'Court refuses {is} plan', b: 'Dismissal follows by statute (section 930(b)). There is no trustee to call and nothing to liquidate.' },
  ],
  m_levy: [
    { h: 'Court orders {is} to levy for its bonds', b: 'Holders of the unlimited-tax bonds are paid a third of what they are owed. The rest waits with everybody else’s.', if: { won: true } },
    { h: '{is} told to raise the tax it promised', b: 'A third of each unlimited-tax bond is paid today.', if: { won: true } },
    { h: 'No levy at {is}', b: 'The court would not order a tax that it did not think could be collected.', if: { won: false } },
    { h: 'Bondholders’ writ against {is} is denied', b: 'The promise was to levy whatever it took. The court found that there was nobody left to take it from.', if: { won: false } },
  ],
  m_direct: [
    { h: '{is} told to raise its charges', b: 'The trustee enforced the rate covenant at the direction of holders. The increase begins at once.', if: { won: true } },
    { h: 'Rate covenant enforced at {is}', b: 'Charges go up. Whoever pays them was not at the hearing.', if: { won: true } },
    { h: '{is} need not raise its charges yet', b: 'The trustee pressed the covenant and was told that the consultant’s report was being followed.', if: { won: false } },
    { h: 'Covenant claim against {is} fails', b: 'Missing the covenant is not a default while the consultant’s advice is taken, and the {w} says that it is.', if: { won: false } },
  ],
  m_open: [
    { h: '{is} is already in court, and {other} is asking its holders for terms', b: 'The places are real, and both cases are the game’s invention. The one in court has its order for relief and owes a plan by about {date}. The other’s offer closes in twenty trading days.' },
    { h: 'Two issuers in trouble: {is} and {other}', b: 'The places are real and their troubles are invented. The first awaits a plan about {date}; the second has made an offer that has twenty trading days to run.' },
  ],
  m_nocourt: [
    { h: '{is} and its creditors begin to talk', b: 'With no petition on file there is no stay, no plan and nobody to bind a holder who says no. The parties expect it to take until about {date}.' },
    { h: 'No court for {is}, and no quick answer', b: 'Holders will have to agree among themselves. People who have done this before put the end at about {date}.' },
  ],
  m_terms: [
    { h: '{is} and its creditors come to terms', b: 'New bonds worth {cents} cents on the dollar, on average. No court is there to bind anybody, so each holder takes them or keeps what he has. Answers are due by {date}.' },
    { h: 'Terms at {is}: {cents} cents', b: 'The figure is an average, and some classes do better than others. Holders have until {date} to say yes. Nobody can say it for them.' },
  ],
  m_kept: [
    { h: '{is} pays what it missed', b: 'Its plan leaves the bonds as they were: the same coupon, the same day, the same lien. The interest that was missed has been paid (section 1124).' },
    { h: 'Bondholders of {is} are made whole', b: 'The plan takes effect and leaves their rights alone. Everybody else may have a different view of it.' },
  ],
  m_out: [
    { h: 'New bonds for old at {is}, worth {cents} cents on the dollar', b: 'Holders of the old bonds get new ones due in {year}. {cents} cents is the average over everything that was dealt with.' },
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
  offer: { from: 'Trustee', subj: '{is} makes an offer', body: '{name} has run out of money and offers {cents} cents on the dollar, in new bonds, for the {held} you hold. Counsel thinks the claim is worth {est} in the end. {need} If you do nothing, your bonds stay out and count against it. The answer is wanted by {date}.' },
  remind: { from: 'Trustee', subj: '{is}: the offer is about to close', body: 'You have not answered. {name} offers {cents} cents on the dollar, in new bonds, for the {held} you hold, and counsel thinks the claim is worth {est} in the end. {need} It closes on {date}, and silence counts as a no.' },
  terms: { from: 'Trustee', subj: '{is}: terms, and you may refuse them', body: 'The talks have produced a figure: new bonds worth {cents} cents on the dollar for the {held} you hold. Counsel had looked for {est}. No court is there to bind you, so the choice is yours: take them, or keep your bonds and wait to be settled with last. {rest} The answer is wanted by {date}, and silence keeps what you have.' },
  again: { from: 'Trustee', subj: '{is}: no settlement yet', body: 'Too few holders took the terms, and you were enough to stop them. You keep your {held}, unpaid. The talks go on and may last until about {date}. After that the {w} will settle with whoever is willing.' },
  failed: { from: 'Trustee', subj: '{is}: the offer has failed', body: 'Holders of {pct} said yes, and it was not enough. {held} {then}' },
  file: { from: 'Restructuring counsel', subj: '{who} is in court', body: 'The petition is on file. Your {held} is stayed and earns nothing{pays}. {law} The court decides about {date} whether the case may go on. Nobody can force a plan on the {w}, and nobody can sell it. What you have is a vote, and a third of the ballots in a class is a veto that the judge can overrule.' },
  t3: { from: 'Restructuring counsel', subj: '{is} is in Title III', body: 'The Oversight Board has filed under PROMESA. Your {held} is stayed and earns nothing. Only the Board may propose a plan, and it is expected about {date}. A committee will be named within a fortnight.' },
  tossed: { from: 'Restructuring counsel', subj: '{is}: the case is dismissed', body: 'The court was not satisfied that {why}. There is no stay and no plan. Your {held} is as it was, and the talks that now begin may last until about {date}. Counsel looks for {est} cents.' },
  seat: { from: 'Restructuring counsel', subj: 'A committee for {is}?', body: 'You hold enough to be asked. {how} It is a seat for all of the unsecured creditors, with a duty to them: you could no longer trade these bonds, nor bargain for your own class alone. In return the {w} has to deal with you on every unsecured class at once. The window closes on {date}.' },
  seated: { from: 'Restructuring counsel', subj: '{is}: you are on the committee', body: 'The seat is yours. You may not trade the bonds of {name} until the case ends, or for twenty days after you resign. {fees} When the plan is filed you will bargain for one figure for every unsecured class.' },
  noseat: { from: 'Restructuring counsel', subj: '{is}: no committee', body: 'The court heard the motion and did not think a committee necessary. You remain a holder like the others, and may trade like one.' },
  plan: { from: 'Restructuring counsel', subj: '{who} has filed its plan', body: 'It offers your {held} about {cents} cents, against counsel’s estimate of {est}{pen}. Until {date} terms can still be had, by anybody who holds a tenth of a class. After that there is only the ballot. {block}' },
  ballot: { from: 'Voting agent', subj: '{is}: your ballot', body: 'The plan pays your {held} about {cents} cents. Two thirds in amount and more than half in number of those voting carry a class (section 1126(c)). You have {share} of the ballots likely to be cast in your largest class. Votes close on {date}.' },
  rows: { from: 'Restructuring counsel', subj: '{is}: the judge wants a better plan', body: 'The plan was not passed, because {row}. The {w} has amended it. Your {held} would now get about {cents}. {vote} If this plan is refused too, the case is dismissed.' },
  leave: { from: 'Restructuring counsel', subj: '{is}: refused, with time for one more', body: 'The judge refused the plan, because {row}. He did not dismiss the case: the {w} has time for one more plan (section 930(a)(5)). Your {held} would now get about {cents}. {vote} If this one is refused the case is over.' },
  confirm: { from: 'Voting agent', subj: '{is}: the plan is confirmed', body: 'The court has confirmed it. Your {held} becomes new bonds worth about {cents} cents on the dollar, about {date}. {fees}' },
  refused: { from: 'Restructuring counsel', subj: '{is}: refused, and dismissed', body: 'Confirmation was refused, and under section 930(b) the court shall then dismiss. Your {held} is stayed no longer and paid no sooner. Talks may last until about {date}, and counsel looks for {est} cents. {fees}' },
  fees: { from: 'Restructuring counsel', subj: '{is}: the committee’s lawyers', body: '{fees}' },
  stub: { from: 'Trustee', subj: '{is}: the exchange closed without you', body: 'It carried, and you had not said yes. State law cannot bind you, so you keep your {held}. The {w} is in no hurry to pay it. It expects to settle with the few like you about {date}, at some {cents} cents.' },
  stubpaid: { from: 'Trustee', subj: '{is} settles with the last of you', body: 'Your {held} has been bought in at {cents} cents, for {val}. That is three cents more than the others got, and a year later.' },
  levy: { from: 'Restructuring counsel', subj: '{is}: the writ', body: '{what}' },
  stop: { from: 'Trustee', subj: '{is} has stopped paying', body: '{name} did not make today’s payment on the bonds you hold: {held} of face. No petition is on file, and creditors cannot make one. Counsel’s estimate is {est} cents on the dollar, and the talks are expected to last until about {date}. No interest is paid meanwhile. You may wait, or sell to somebody who will.' },
  out: { from: 'Trustee', subj: '{is}: your new bonds', body: 'The bonds of {name} that you held, {held} of face, have been exchanged for {face} of new ones at {cpn}, due in {year}. They are worth {val} today, {cents} cents on the old dollar. For tax this counts as a sale at that value.' },
  kept: { from: 'Trustee', subj: '{is}: your bonds go on as they were', body: 'The plan has taken effect and leaves your {held} alone: the same coupon, the same maturity, the same lien. {miss} From today it pays as it promised to.' },
  call: { from: 'Trustee', subj: '{is} has called your bonds', body: '{name} has repaid your {held} of {bond} at par. Rates have fallen since they were sold, which is why. The cash is in your account and will have to be lent again at whatever is on offer now.' },
  esc: { from: 'Trustee', subj: '{is}: repaid from escrow', body: 'Your {held} of {bond} from {name} has been repaid at par, out of the Treasuries that were set aside for it. Nobody at the {w} had to do anything.' },
  paid: { from: 'Trustee', subj: '{is}: repaid at maturity', body: '{name} has repaid your {held} of {bond} at par, on the day it said it would. This happens oftener than the newspapers suggest.' },
  jan: { from: 'Accountant', subj: 'Interest you may not deduct', body: 'You owed your broker money last year and held tax-exempt bonds. Interest on a loan used to carry exempt bonds is not deductible (section 265(a)(2)), and in a margin account everything is pledged for the loan. {dis} of the interest you paid therefore came off nothing. This is the only letter you will have about it; the tax report goes on counting.' },
};
