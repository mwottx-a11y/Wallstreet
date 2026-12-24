// Structural parameters for each industry and commodity. These set the long-run behaviour of the
// economy; tuning happens here rather than in the simulation code.
//
// Industry fields:
//  sec  sector            mgn  normal EBITDA margin      mult normal EV/EBITDA
//  g    trend real growth cap  maintenance+growth capex, % of revenue
//  da   D&A % of revenue  nwc  working capital % of revenue
//  cyc  sensitivity of growth and margin to the output gap
//  vol  annual volatility of enterprise value (idiosyncratic)
//  beta asset beta to the equity-risk factor
//  rs   change in log EV multiple per 1.00 (100 points) change in the 10-year yield, net of what owners gain on the fixed-rate
//       debt. A utility's allowed return is reset at the next rate case, so it loses the wait and not the rate for ever
//  lev  typical gross debt / EBITDA    tam  "rest of world" revenue in $mm (for market share)
//  cmd  EBITDA-margin sensitivity to a 1.0 log move in a commodity (+ = producer, - = consumer)
//  floor minimum value as a multiple of revenue (platform / pipeline option value)

export const IND = {
  OILG: { name: 'Oil & Gas Exploration', sec: 'Energy', mgn: .46, mult: 5.6, g: .010, cap: .200, da: .170, nwc: .02, cyc: .5, vol: .26, beta: .85, rs: -3, lev: 1.6, tam: 160000, floor: .5, cmd: { CL: .40, NG: .12 } },
  PIPE: { name: 'Pipelines & Refining', sec: 'Energy', mgn: .16, mult: 7.8, g: .010, cap: .055, da: .045, nwc: .04, cyc: .4, vol: .19, beta: .65, rs: -6, lev: 3.2, tam: 220000, floor: .25, cmd: { CL: -.03, NG: -.01 } },
  MINE: { name: 'Metals & Mining', sec: 'Materials', mgn: .30, mult: 6.2, g: .010, cap: .110, da: .090, nwc: .08, cyc: .8, vol: .28, beta: .95, rs: -3, lev: 1.6, tam: 110000, floor: .35, cmd: { HG: .16, AL: .08, GC: .06, LI: .04 } },
  CHEM: { name: 'Chemicals', sec: 'Materials', mgn: .18, mult: 8.2, g: .015, cap: .055, da: .050, nwc: .15, cyc: 1.0, vol: .20, beta: .85, rs: -4, lev: 2.4, tam: 130000, floor: .3, cmd: { NG: -.06, CL: -.05 } },
  PACK: { name: 'Paper & Packaging', sec: 'Materials', mgn: .16, mult: 7.6, g: .008, cap: .055, da: .050, nwc: .11, cyc: .7, vol: .17, beta: .70, rs: -5, lev: 3.0, tam: 70000, floor: .25, cmd: { LB: -.05, NG: -.03, AL: -.02 } },
  AERO: { name: 'Aerospace & Defense', sec: 'Industrials', mgn: .13, mult: 11.5, g: .025, cap: .030, da: .028, nwc: .12, cyc: .3, vol: .18, beta: .75, rs: -5, lev: 2.2, tam: 140000, floor: .4, cmd: { AL: -.02 } },
  MACH: { name: 'Machinery & Equipment', sec: 'Industrials', mgn: .16, mult: 9.8, g: .018, cap: .032, da: .032, nwc: .17, cyc: 1.1, vol: .20, beta: .95, rs: -5, lev: 2.0, tam: 130000, floor: .35, cmd: { HG: -.02, AL: -.02 } },
  AIRL: { name: 'Airlines', sec: 'Industrials', mgn: .14, mult: 5.4, g: .018, cap: .075, da: .060, nwc: -.06, cyc: 1.6, vol: .26, beta: 1.0, rs: -2, lev: 2.8, tam: 70000, floor: .2, cmd: { CL: -.13 } },
  TRAN: { name: 'Rail & Trucking', sec: 'Industrials', mgn: .22, mult: 9.6, g: .015, cap: .085, da: .070, nwc: .04, cyc: 1.0, vol: .18, beta: .85, rs: -5, lev: 2.4, tam: 90000, floor: .35, cmd: { CL: -.05 } },
  BLDG: { name: 'Homebuilding & Materials', sec: 'Industrials', mgn: .15, mult: 7.8, g: .015, cap: .020, da: .018, nwc: .26, cyc: 1.6, vol: .24, beta: 1.1, rs: -12, lev: 1.8, tam: 110000, floor: .3, cmd: { LB: -.05, HG: -.02 } },
  AUTO: { name: 'Autos & Parts', sec: 'Consumer', mgn: .11, mult: 6.2, g: .010, cap: .050, da: .044, nwc: .09, cyc: 1.7, vol: .24, beta: 1.05, rs: -4, lev: 2.4, tam: 260000, floor: .2, cmd: { AL: -.03, HG: -.02, LI: -.02 } },
  REST: { name: 'Restaurants', sec: 'Consumer', mgn: .17, mult: 10.5, g: .022, cap: .055, da: .048, nwc: -.02, cyc: .7, vol: .20, beta: .80, rs: -5, lev: 3.2, tam: 80000, floor: .4, cmd: { LE: -.05, KC: -.02, ZW: -.02 } },
  RETL: { name: 'Retail', sec: 'Consumer', mgn: .085, mult: 7.4, g: .012, cap: .024, da: .024, nwc: .09, cyc: .9, vol: .24, beta: .90, rs: -4, lev: 2.4, tam: 420000, floor: .12, cmd: { CL: -.01 } },
  APPR: { name: 'Apparel & Luxury', sec: 'Consumer', mgn: .17, mult: 9.6, g: .020, cap: .032, da: .032, nwc: .20, cyc: 1.0, vol: .24, beta: .95, rs: -4, lev: 1.8, tam: 90000, floor: .4, cmd: {} },
  FOOD: { name: 'Food & Beverage', sec: 'Staples', mgn: .18, mult: 11.5, g: .010, cap: .036, da: .032, nwc: .08, cyc: .15, vol: .14, beta: .50, rs: -7, lev: 2.8, tam: 230000, floor: .4, cmd: { ZC: -.03, ZW: -.03, KC: -.02, CC: -.03 } },
  HOUS: { name: 'Household Products', sec: 'Staples', mgn: .21, mult: 12.5, g: .012, cap: .034, da: .032, nwc: .06, cyc: .15, vol: .14, beta: .50, rs: -7, lev: 2.2, tam: 110000, floor: .5, cmd: { CL: -.03, LB: -.01 } },
  LEIS: { name: 'Casinos, Hotels & Leisure', sec: 'Consumer', mgn: .27, mult: 9.8, g: .020, cap: .080, da: .070, nwc: -.03, cyc: 1.5, vol: .25, beta: 1.1, rs: -5, lev: 4.0, tam: 100000, floor: .5, cmd: {} },
  PHRM: { name: 'Pharmaceuticals', sec: 'Health care', mgn: .34, mult: 11.5, g: .025, cap: .045, da: .050, nwc: .14, cyc: .05, vol: .20, beta: .55, rs: -6, lev: 1.8, tam: 200000, floor: 1.0, cmd: {} },
  BIOT: { name: 'Biotechnology', sec: 'Health care', mgn: .22, mult: 15.0, g: .070, cap: .050, da: .050, nwc: .10, cyc: .05, vol: .42, beta: 1.0, rs: -9, lev: .8, tam: 60000, floor: 2.2, cmd: {} },
  HOSP: { name: 'Hospitals & Health Services', sec: 'Health care', mgn: .14, mult: 8.8, g: .025, cap: .045, da: .038, nwc: .07, cyc: .15, vol: .18, beta: .65, rs: -5, lev: 4.2, tam: 230000, floor: .3, cmd: {} },
  MEDD: { name: 'Medical Devices', sec: 'Health care', mgn: .27, mult: 14.5, g: .035, cap: .045, da: .048, nwc: .17, cyc: .2, vol: .19, beta: .75, rs: -7, lev: 2.0, tam: 100000, floor: .9, cmd: {} },
  SOFT: { name: 'Software', sec: 'Technology', mgn: .32, mult: 17.0, g: .075, cap: .030, da: .045, nwc: -.08, cyc: .4, vol: .28, beta: 1.15, rs: -11, lev: 1.8, tam: 190000, floor: 1.6, cmd: {} },
  SEMI: { name: 'Semiconductors', sec: 'Technology', mgn: .36, mult: 13.5, g: .070, cap: .130, da: .095, nwc: .14, cyc: 1.3, vol: .32, beta: 1.35, rs: -9, lev: .9, tam: 180000, floor: 1.2, cmd: { GC: -.01, HG: -.01 } },
  INET: { name: 'Internet Platforms', sec: 'Technology', mgn: .28, mult: 16.0, g: .080, cap: .085, da: .070, nwc: -.03, cyc: .6, vol: .32, beta: 1.25, rs: -11, lev: .6, tam: 220000, floor: 1.4, cmd: {} },
  TELE: { name: 'Telecom & Cable', sec: 'Communications', mgn: .36, mult: 7.0, g: .004, cap: .160, da: .150, nwc: .01, cyc: .15, vol: .16, beta: .45, rs: -5, lev: 3.1, tam: 220000, floor: .9, cmd: {} },
  MDIA: { name: 'Media & Entertainment', sec: 'Communications', mgn: .20, mult: 8.6, g: .012, cap: .030, da: .050, nwc: .12, cyc: .8, vol: .25, beta: .95, rs: -5, lev: 3.2, tam: 110000, floor: .5, cmd: {} },
  UTIL: { name: 'Electric Utilities', sec: 'Utilities', mgn: .36, mult: 11.0, g: .012, cap: .210, da: .130, nwc: .03, cyc: .1, vol: .11, beta: .25, rs: -4, lev: 4.1, tam: 160000, floor: 1.4, cmd: { NG: -.04 } },
  BANK: { name: 'Banks', sec: 'Financials', mgn: .42, mult: 7.4, g: .015, cap: .025, da: .025, nwc: .00, cyc: 1.1, vol: .20, beta: 1.0, rs: 3, lev: 2.4, tam: 260000, floor: .8, cmd: {} },
  INSR: { name: 'Insurance', sec: 'Financials', mgn: .16, mult: 8.6, g: .015, cap: .008, da: .010, nwc: -.04, cyc: .3, vol: .17, beta: .70, rs: 2, lev: 1.6, tam: 280000, floor: .4, cmd: {} },
  BRKR: { name: 'Brokers & Asset Managers', sec: 'Financials', mgn: .33, mult: 9.8, g: .028, cap: .018, da: .022, nwc: .04, cyc: 1.2, vol: .25, beta: 1.3, rs: -2, lev: 1.6, tam: 120000, floor: .9, cmd: {} },
  REIT: { name: 'Real Estate', sec: 'Real estate', mgn: .58, mult: 15.5, g: .008, cap: .130, da: .240, nwc: .01, cyc: .4, vol: .15, beta: .75, rs: -9, lev: 5.6, tam: 90000, floor: 4.0, cmd: {} },
  AGRI: { name: 'Agribusiness', sec: 'Staples', mgn: .10, mult: 7.8, g: .010, cap: .026, da: .024, nwc: .13, cyc: .2, vol: .19, beta: .60, rs: -4, lev: 2.2, tam: 160000, floor: .2, cmd: { ZC: .03, ZS: .04, ZW: .02, NG: -.02 } },
};
for (const k in IND) IND[k].id = k;
export const IND_IDS = Object.keys(IND);
export const SECTORS = [...new Set(IND_IDS.map((i) => IND[i].sec))];

// Commodities follow a mean-reverting log price around a drifting cost curve.
//  px base price  unit  size contract units  k mean reversion/yr  vol annual  dem demand beta
//  cy average convenience yield minus storage (positive = typically backwardated)
//  oi open interest in contracts per listed expiry   seas amplitude, pk day-of-year of seasonal peak
export const CMD = {
  CL: { name: 'Crude Oil', grp: 'Energy', px: 72, unit: 'bbl', size: 1000, k: .55, vol: .34, dem: 2.2, cy: .02, oi: 260000, seas: .03, pk: 130 },
  NG: { name: 'Natural Gas', grp: 'Energy', px: 3.4, unit: 'mmBtu', size: 10000, k: 1.1, vol: .55, dem: 1.0, cy: -.03, oi: 180000, seas: .16, pk: 10 },
  GC: { name: 'Gold', grp: 'Metals', px: 2450, unit: 'oz', size: 100, k: .12, vol: .16, dem: -.6, cy: -.035, oi: 160000, seas: 0, pk: 0 },
  SI: { name: 'Silver', grp: 'Metals', px: 29, unit: 'oz', size: 5000, k: .25, vol: .30, dem: .3, cy: -.03, oi: 60000, seas: 0, pk: 0 },
  HG: { name: 'Copper', grp: 'Metals', px: 4.3, unit: 'lb', size: 25000, k: .40, vol: .23, dem: 2.4, cy: .00, oi: 90000, seas: 0, pk: 0 },
  AL: { name: 'Aluminum', grp: 'Metals', px: 2450, unit: 't', size: 25, k: .50, vol: .22, dem: 1.9, cy: -.02, oi: 70000, seas: 0, pk: 0 },
  LI: { name: 'Lithium', grp: 'Metals', px: 14500, unit: 't', size: 5, k: .45, vol: .50, dem: 1.6, cy: .00, oi: 18000, seas: 0, pk: 0 },
  ZC: { name: 'Corn', grp: 'Grains', px: 4.6, unit: 'bu', size: 5000, k: .80, vol: .27, dem: .3, cy: -.03, oi: 170000, seas: .05, pk: 125 },
  ZW: { name: 'Wheat', grp: 'Grains', px: 5.9, unit: 'bu', size: 5000, k: .80, vol: .30, dem: .2, cy: -.03, oi: 90000, seas: .05, pk: 100 },
  ZS: { name: 'Soybeans', grp: 'Grains', px: 11.4, unit: 'bu', size: 5000, k: .80, vol: .24, dem: .3, cy: -.02, oi: 120000, seas: .05, pk: 140 },
  KC: { name: 'Coffee', grp: 'Softs', px: 2.3, unit: 'lb', size: 37500, k: .60, vol: .38, dem: .1, cy: .00, oi: 50000, seas: .04, pk: 110 },
  CC: { name: 'Cocoa', grp: 'Softs', px: 5200, unit: 't', size: 10, k: .50, vol: .42, dem: .1, cy: .02, oi: 26000, seas: .02, pk: 60 },
  LE: { name: 'Live Cattle', grp: 'Livestock', px: 1.85, unit: 'lb', size: 40000, k: .70, vol: .17, dem: .4, cy: .00, oi: 60000, seas: .04, pk: 70 },
  LB: { name: 'Lumber', grp: 'Forest', px: 560, unit: 'mbf', size: 27.5, k: .90, vol: .42, dem: 2.6, cy: -.02, oi: 9000, seas: .08, pk: 80 },
};
for (const k in CMD) CMD[k].id = k;
export const CMD_IDS = Object.keys(CMD);
