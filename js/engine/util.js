// Pure helpers shared by the engine, the analytics and the UI. No game state lives here.

export const DAYS_WK = 5, DAYS_QTR = 65, DAYS_YR = 260;

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sum = (a, f = (x) => x) => { let s = 0; for (const x of a) s += f(x); return s; };
export const sq = (x) => x * x;
export const sig = (x, n = 5) => (x === 0 || !isFinite(x) ? 0 : +x.toPrecision(n));
export const r2 = (x) => Math.round(x * 100) / 100;
export const by = (f, dir = 1) => (a, b) => (f(a) < f(b) ? -dir : f(a) > f(b) ? dir : 0);
export const median = (arr) => { if (!arr.length) return 0; const a = [...arr].sort((x, y) => x - y), m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2; };

// ---------- randomness ----------
// The game's generator keeps its single uint32 of state in S.rng, so saves replay identically.
export function rnd(S) {
  let t = (S.rng = (S.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export function rndn(S) { // standard normal (Box-Muller, one draw, tails clipped at 5 sigma)
  const u = Math.max(rnd(S), 1e-9), v = rnd(S);
  return clamp(Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v), -5, 5);
}
export const rrange = (S, a, b) => a + (b - a) * rnd(S);
export const rint = (S, a, b) => Math.floor(rrange(S, a, b + 1));
export const chance = (S, p) => rnd(S) < p;
export const pick = (S, arr) => arr[Math.floor(rnd(S) * arr.length)];
export function pickW(S, arr, w) { // weighted pick
  let tot = 0; for (const x of arr) tot += Math.max(0, w(x));
  if (tot <= 0) return arr.length ? pick(S, arr) : null;
  let u = rnd(S) * tot;
  for (const x of arr) { u -= Math.max(0, w(x)); if (u <= 0) return x; }
  return arr[arr.length - 1];
}
export function shuffle(S, arr) { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(S) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
// Independent generator for analytics (Monte Carlo etc.). Never touches S.rng, so looking at a
// report cannot change the future.
export const mkRng = (seed) => ({ rng: (typeof seed === 'string' ? hash(seed) : seed) >>> 0 });

// ---------- normal distribution ----------
export function ncdf(x) {
  if (x > 8) return 1; if (x < -8) return 0;
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804014327 * Math.exp(-x * x / 2);
  const p = d * t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - p : p;
}
export const npdf = (x) => 0.3989422804014327 * Math.exp(-x * x / 2);

// ---------- calendar ----------
// Trading day index -> real calendar date. Each game year is 52 Mon-Fri weeks starting on the first
// Monday of January, so quarters never drift against the calendar.
export function dateOf(S, day = S.day) {
  const y = +S.start.slice(0, 4) + Math.floor(day / DAYS_YR), k = ((day % DAYS_YR) + DAYS_YR) % DAYS_YR;
  const d = new Date(Date.UTC(y, 0, 1, 12)); d.setUTCDate(1 + ((8 - d.getUTCDay()) % 7));
  d.setUTCDate(d.getUTCDate() + Math.floor(k / 5) * 7 + (k % 5));
  return d;
}
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function fmtDate(S, day = S.day, long = false) {
  const d = dateOf(S, day);
  return long ? `${DOW[d.getUTCDay()]}, ${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` : `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
export function fmtMY(S, day = S.day) { const d = dateOf(S, day); return `${MON[d.getUTCMonth()]} ’${String(d.getUTCFullYear()).slice(2)}`; }
export const qtrIdx = (day) => Math.floor(day / DAYS_QTR);
export function fmtQtr(S, day = S.day) { const q = qtrIdx(day); return `Q${(q % 4) + 1} ${+S.start.slice(0, 4) + Math.floor(q / 4)}`; }
export const yearsBetween = (d0, d1) => (d1 - d0) / DAYS_YR;

// ---------- formatting ----------
const MINUS = '\u2212';
const some = (s) => /[1-9]/.test(s), sgn = (x, s) => (x < 0 && some(s) ? MINUS + s : s); // what rounds to nothing has no sign
export function money(x, dp) { // $ millions in, compact string out
  if (x == null || !isFinite(x)) return 'n/a';
  const a = Math.abs(x);
  let s;
  if (a >= 999.5 && a < 1e3) s = '$1.00bn'; else if (a >= 999995 && a < 1e6) s = '$1.00tn';
  else if (a >= 1e6) s = '$' + (a / 1e6).toFixed(dp ?? 2) + 'tn';
  else if (a >= 1e3) s = '$' + (a / 1e3).toFixed(dp ?? (a >= 1e5 ? 0 : a >= 1e4 ? 1 : 2)) + 'bn';
  else if (a >= 1) s = '$' + a.toFixed(dp ?? (a >= 100 ? 0 : 1)) + 'm';
  else if (a >= 0.001) s = '$' + (a * 1000).toFixed(0) + 'k';
  else if (a === 0) s = '$0';
  else s = '$' + Math.round(a * 1e6);
  return sgn(x, s);
}
const comma = (s) => { const i = s.indexOf('.'), a = i < 0 ? s : s.slice(0, i); return a.length < 4 ? s : a.replace(/\B(?=(\d{3})+$)/g, ',') + (i < 0 ? '' : s.slice(i)); };
export function num(x, dp = 0) { if (x == null || !isFinite(x)) return 'n/a'; return sgn(x, comma(Math.abs(x).toFixed(dp))); }
export const pct = (x, dp = 1) => (x == null || !isFinite(x) ? 'n/a' : sgn(x, (Math.abs(x) * 100).toFixed(dp) + '%'));
export const spct = (x, dp = 1) => (x == null || !isFinite(x) ? 'n/a' : (x > 0 && some(pct(x, dp)) ? '+' : '') + pct(x, dp));
export const bps = (x) => (x == null || !isFinite(x) ? 'n/a' : num(x * 1e4) + ' bp');
export const mult = (x, dp = 1) => (x == null || !isFinite(x) ? 'n/a' : num(x, dp) + '\u00d7');
export const px = (x) => (x == null || !isFinite(x) ? 'n/a' : Math.abs(x) < 5e-4 ? '$0' : sgn(x, '$' + comma(Math.abs(x).toFixed(Math.abs(x) < 1 ? 3 : 2))));
export const cents = (x) => (x == null || !isFinite(x) ? 'n/a' : (x * 100).toFixed(1));  // debt price per 100 of par
export const shs = (x) => (x == null || !isFinite(x) ? 'n/a' : Math.abs(x) >= 1000 ? num(x / 1000, 2) + 'bn' : Math.abs(x) >= 1 ? num(x, 1) + 'm' : num(x * 1000, 0) + 'k');
