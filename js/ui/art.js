// Covenant Lite: procedural engraving.
//
// Every export returns an SVG string and touches no DOM. Output is deterministic in its inputs,
// except for the id suffixes, which are unique per call so many pictures can share a page.
//
// Two ideas carry nearly all of the drawing:
//   1. curve(): Catmull-Rom through a few hand-placed points, with optional sharp corners.
//   2. engrave(): a family of parallel lines whose thickness carries the tone, as on a banknote.
// Everything is lit from the upper left.

const TAU = Math.PI * 2;
const LIGHT = [-0.52, -0.6, 0.61];
const SERIF = `'Newsreader', Georgia, 'Times New Roman', serif`;

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (x, y, cx, cy, sx, sy) => Math.exp(-(((x - cx) / sx) ** 2) - ((y - cy) / sy) ** 2);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

let counter = 0;
const uid = (p) => `${p}${(++counter).toString(36)}`;

/** FNV-1a string hash. */
function hash(s) {
  let h = 2166136261;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Seeded generator (mulberry32) with a few conveniences. */
function rng(seed) {
  let a = typeof seed === 'number' ? seed >>> 0 : hash(seed);
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next(); next();
  return {
    next,
    range: (lo, hi) => lo + (hi - lo) * next(),
    int: (lo, hi) => lo + Math.floor((hi - lo + 1) * next()),
    pick: (arr) => arr[Math.floor(next() * arr.length)],
  };
}

// ---- Path writing ---------------------------------------------------------------------------

/** Compact number: at most `p` decimals, no leading zero. */
const num = (v, p = 1) => {
  const k = 10 ** p, r = Math.round(v * k) / k;
  if (r === 0) return '0';
  return String(r).replace(/^(-?)0\./, '$1.');
};
const join = (arr) => arr.reduce((s, n, i) => s + (i && n[0] !== '-' ? ' ' : '') + n, '');

/** Relative polyline path, rounding against the running absolute position so error never drifts. */
function polyPath(pts, close = false, p = 1) {
  const k = 10 ** p;
  let X = Math.round(pts[0][0] * k), Y = Math.round(pts[0][1] * k);
  const out = [];
  let d = `M${num(X / k, p)} ${num(Y / k, p)}l`;
  for (let i = 1; i < pts.length; i++) {
    const x = Math.round(pts[i][0] * k), y = Math.round(pts[i][1] * k);
    if (x === X && y === Y) continue;
    out.push(num((x - X) / k, p), num((y - Y) / k, p));
    X = x; Y = y;
  }
  d += join(out);
  return close ? `${d}z` : d;
}

/** Tangents for a Catmull-Rom spline. A point given as [x, y, 1] is a sharp corner. */
function tangents(pts, closed) {
  const n = pts.length;
  const at = (i) => (closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)]);
  const segs = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i), b = at(i + 1), p = at(i - 1), q = at(i + 2);
    const chord = [b[0] - a[0], b[1] - a[1]];
    const L = Math.hypot(...chord) || 1;
    const tan = (u, v, corner) => {
      if (corner) return chord;
      const t = [v[0] - u[0], v[1] - u[1]], m = Math.hypot(...t) || 1;
      return [(t[0] / m) * L, (t[1] / m) * L];
    };
    segs.push([a, b, tan(p, b, a[2]), tan(a, q, b[2])]);
  }
  return segs;
}

/** Sample a spline to a polyline. */
function curve(pts, closed = false, per = 8) {
  const out = [];
  for (const [a, b, m, n] of tangents(pts, closed)) {
    for (let j = 0; j < per; j++) {
      const t = j / per, t2 = t * t, t3 = t2 * t;
      const h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2;
      out.push([h0 * a[0] + h1 * m[0] + h2 * b[0] + h3 * n[0], h0 * a[1] + h1 * m[1] + h2 * b[1] + h3 * n[1]]);
    }
  }
  if (!closed) out.push(pts[pts.length - 1].slice(0, 2));
  return out;
}

/** The same spline as a compact cubic path. */
function bez(pts, closed = false, p = 1) {
  const k = 10 ** p, R = (v) => Math.round(v * k) / k;
  let x = R(pts[0][0]), y = R(pts[0][1]);
  let d = `M${num(x, p)} ${num(y, p)}c`;
  const out = [];
  for (const [a, b, m, n] of tangents(pts, closed)) {
    const ex = R(b[0]), ey = R(b[1]);
    out.push(num(a[0] + m[0] / 3 - x, p), num(a[1] + m[1] / 3 - y, p), num(b[0] - n[0] / 3 - x, p), num(b[1] - n[1] / 3 - y, p), num(ex - x, p), num(ey - y, p));
    x = ex; y = ey;
  }
  d += join(out);
  return closed ? `${d}z` : d;
}

/** A closed, variable-width stroke through [x, y, width] points. */
function ribbon(p3, p = 1) {
  const n = p3.length, up = [], dn = [];
  for (let i = 0; i < n; i++) {
    const a = p3[Math.max(0, i - 1)], b = p3[Math.min(n - 1, i + 1)], q = p3[i];
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, w = q[2] / 2;
    up.push([q[0] - (dy / L) * w, q[1] + (dx / L) * w]);
    dn.push([q[0] + (dy / L) * w, q[1] - (dx / L) * w]);
  }
  return polyPath(up.concat(dn.reverse()), true, p);
}

/** Tapered pen stroke through control points; `w` is the swell, `prof` its shape along 0..1. */
const SWELL = (t) => 0.18 + 0.82 * Math.sin(Math.PI * t) ** 0.8;
const TAPER = (t) => 0.12 + 0.88 * (1 - t) ** 0.8;
function pen(pts, w, prof = SWELL, per = 6, p = 1) {
  const c = curve(pts, false, per);
  return ribbon(c.map((q, i) => [q[0], q[1], w * prof(i / (c.length - 1))]), p);
}

/** Drop samples that a straight run already describes. */
function thin(run, tol) {
  if (run.length < 3) return run;
  const out = [run[0]];
  let a = 0;
  for (let i = 2; i < run.length; i++) {
    const A = run[a], B = run[i];
    let bad = i - a > 9;
    for (let j = a + 1; j < i && !bad; j++) {
      const t = (j - a) / (i - a), q = run[j];
      bad = Math.abs(lerp(A[0], B[0], t) - q[0]) + Math.abs(lerp(A[1], B[1], t) - q[1]) > tol || Math.abs(lerp(A[2], B[2], t) - q[2]) > tol;
    }
    if (bad) { out.push(run[i - 1]); a = i - 1; }
  }
  out.push(run[run.length - 1]);
  return out;
}

/**
 * Banknote shading. Fills `box` with near-parallel lines `gap` apart, each as thick as `tone(x, y)`
 * asks (0 paper, 1 solid). `warp(x, y)` pushes lines sideways so they wrap the form.
 */
function engrave({ box, gap, angle = 0, step, tone, warp, fat = 0.92, min = 0.1, tol = 0.14, phase = 0.5 }) {
  const [x0, y0, x1, y1] = box, a = (angle * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2, hh = (y1 - y0) / 2;
  const ru = Math.abs(hw * c) + Math.abs(hh * s), rv = Math.abs(hw * s) + Math.abs(hh * c);
  const st = step || Math.max(1.6, gap * 1.2);
  let d = '';
  for (let v = -rv + gap * phase; v < rv; v += gap) {
    let run = [];
    const flush = () => {
      if (run.length > 1) {
        run[0][2] *= 0.4; run[run.length - 1][2] *= 0.4;
        d += ribbon(thin(run, tol));
      }
      run = [];
    };
    for (let u = -ru; u <= ru + st; u += st) {
      let x = cx + u * c - v * s, y = cy + u * s + v * c;
      if (warp) { const k = warp(x, y); x -= s * k; y += c * k; }
      const t = x < x0 || x > x1 || y < y0 || y > y1 ? 0 : tone(x, y), w = t > 0 ? Math.min(t * fat, 1) * gap : 0;
      if (w < min) flush(); else run.push([x, y, w]);
    }
    flush();
  }
  return d;
}

/**
 * Inflate a silhouette: treats a closed outline as a cushion with a rounded edge `R` wide and
 * returns light(x, y) in 0..1 (or -1 outside). This is what gives the bull its shoulders.
 */
function relief(outline, R, light = LIGHT) {
  const seg = outline.map((a, i) => { const b = outline[(i + 1) % outline.length]; return [a[0], a[1], b[0] - a[0], b[1] - a[1]]; })
    .map((s) => [...s, s[2] * s[2] + s[3] * s[3]]).filter((s) => s[4] > 1e-6);
  return (x, y) => {
    let inside = false, gx = 0, gy = 0, gs = 0, best = 1e9;
    for (const [ax, ay, ex, ey, l2] of seg) {
      if ((ay > y) !== (ay + ey > y) && x < ax + ((y - ay) / ey) * ex) inside = !inside;
      const t = clamp(((x - ax) * ex + (y - ay) * ey) / l2), qx = ax + ex * t - x, qy = ay + ey * t - y;
      const d2 = qx * qx + qy * qy + 0.01;
      if (d2 < best) best = d2;
      const w = Math.sqrt(l2) / (d2 * d2);
      gx += qx * w; gy += qy * w; gs += Math.sqrt(d2) * w;
    }
    if (!inside) return -1;
    const t = clamp(1 - Math.sqrt(best) / R), nx = (gx / gs) * t, ny = (gy / gs) * t;
    const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
    return clamp(nx * light[0] + ny * light[1] + nz * light[2]);
  };
}

/**
 * Cache finished drawings. A repeat call returns the same art with fresh ids, so a table that
 * redraws every tick costs a string replace instead of a sculpture.
 */
function memo(fn, limit = 300) {
  const store = new Map();
  return (...args) => {
    const key = JSON.stringify(args);
    let s = store.get(key);
    if (s === undefined) {
      s = fn(...args);
      if (store.size >= limit) store.delete(store.keys().next().value);
      store.set(key, s);
      return s;
    }
    const tail = `_${(++counter).toString(36)}`;
    return s.replace(/( id="|url\(#)([\w]+)/g, `$1$2${tail}`);
  };
}

const boxOf = (pts, m = 0) => pts.reduce((b, p) => [Math.min(b[0], p[0] - m), Math.min(b[1], p[1] - m), Math.max(b[2], p[0] + m), Math.max(b[3], p[1] + m)], [1e9, 1e9, -1e9, -1e9]);
const fill = (d, c, extra = '') => `<path d="${d}" fill="${c}"${extra}/>`;
const line = (d, c, w = 1, extra = '') => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${num(w, 2)}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const svgOpen = (vw, vh, w, h, cls, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" class="${cls}" viewBox="0 0 ${vw} ${vh}" width="${num(w, 2)}" height="${num(h, 2)}"${label ? ` role="img" aria-label="${esc(label)}"` : ' aria-hidden="true" focusable="false"'}>`;

// ---- Seals ----------------------------------------------------------------------------------

// The engraver's ink list. Each fallback clears 3:1 on both #fff3ea and #261a1c.
// Override with --seal-ink-0..7 and --seal-paper if a theme wants something else.
const INKS = [
  { id: 'bottle teal', hue: 178, hex: '#1d827f' },
  { id: 'oxblood', hue: 350, hex: '#b54055' },
  { id: 'indigo', hue: 231, hex: '#5b69bd' },
  { id: 'burnt umber', hue: 23, hex: '#a5633a' },
  { id: 'forest', hue: 123, hex: '#47854a' },
  { id: 'plum', hue: 298, hex: '#99539b' },
  { id: 'slate', hue: 210, hex: '#647b92' },
  { id: 'ochre', hue: 40, hex: '#a0741a' },
];
// Which second ink each first ink is allowed to be seen with.
const PARTNERS = [[7, 1, 3], [6, 7, 0], [3, 1, 6], [0, 2, 6], [7, 3, 6], [6, 7, 2], [1, 3, 0], [0, 2, 1]];
const inkVar = (i) => `var(--seal-ink-${i}, ${INKS[i].hex})`;

/** Closed smooth path through z(t), t in 0..TAU, using exact-enough numeric tangents. */
function closedCurve(fn, segs, p = 1) {
  const h = 1e-4, dt = TAU / segs, k = dt / 3, m = 10 ** p, R = (v) => Math.round(v * m) / m;
  const at = (t) => { const a = fn(t), b = fn(t + h); return [a[0], a[1], (b[0] - a[0]) / h, (b[1] - a[1]) / h]; };
  let A = at(0), x = R(A[0]), y = R(A[1]);
  const out = [], head = `M${num(x, p)} ${num(y, p)}c`;
  for (let i = 1; i <= segs; i++) {
    const B = at(i === segs ? 0 : i * dt), ex = R(B[0]), ey = R(B[1]);
    out.push(num(A[0] + A[2] * k - x, p), num(A[1] + A[3] * k - y, p), num(B[0] - B[2] * k - x, p), num(B[1] - B[3] * k - y, p), num(ex - x, p), num(ey - y, p));
    x = ex; y = ey; A = B;
  }
  return `${head}${join(out)}z`;
}
const polar = (cx, cy, r, t) => [cx + r * Math.sin(t), cy - r * Math.cos(t)];
const gcd = (a, b) => (b ? gcd(b, a % b) : Math.abs(a));

/** Rosette ring recipes. Each fills the annulus r0..r1 with one interlaced line; S reshapes it. */
const RINGS = {
  // Phase-shifted sine circles, the plain braid of every savings bond.
  braid(c, r0, r1, n, k, tw, S) {
    const R = (r0 + r1) / 2, a = (r1 - r0) / 2;
    let d = '';
    for (let j = 0; j < k; j++) d += closedCurve(S((t) => polar(c, c, R + a * Math.cos(n * t + (TAU * j) / k + tw), t)), n * 2);
    return d;
  },
  // True hypotrochoid or epitrochoid with petal loops: R e^(ipt) + a e^(iqt).
  trochoid(c, r0, r1, n, k, tw, S) {
    const R = (r0 + r1) / 2, a = (r1 - r0) / 2;
    let p = Math.max(1, k - 1);
    while (gcd(p, n) !== 1) p++;
    const q = tw > 3 ? p - n : p + n;
    return closedCurve(S((t) => {
      const u = polar(c, c, R, p * t), v = polar(0, 0, a, q * t);
      return [u[0] + v[0], u[1] + v[1]];
    }), n * 5);
  },
  // A family sliding from a flat circle to a deep scallop: the moire petal.
  petals(c, r0, r1, n, k, tw, S) {
    let d = '';
    for (let j = 0; j < k; j++) {
      const s = k > 1 ? j / (k - 1) : 1, A = (r1 - r0) * 0.5 * (0.15 + 0.85 * s), R = lerp(r0 + (r1 - r0) * 0.12, (r0 + r1) / 2, s);
      d += closedCurve(S((t) => polar(c, c, R + A * Math.cos(n * t + tw), t)), n * 2);
    }
    return d;
  },
  // Braid with a slow swell, so the ring breathes around the dial.
  swell(c, r0, r1, n, k, tw, S) {
    const R = (r0 + r1) / 2, a = (r1 - r0) / 2, m = n % 5 === 0 ? 5 : n % 3 === 0 ? 3 : n % 4 === 0 ? 4 : 6, N = n + ((m - (n % m)) % m);
    let d = '';
    for (let j = 0; j < k; j++) d += closedCurve(S((t) => polar(c, c, R + a * (0.68 + 0.32 * Math.cos(m * t)) * Math.cos(N * t + (TAU * j) / k + tw), t)), N * 2);
    return d;
  },
};

const ngon = (c, r, n, rot = 0) => Array.from({ length: n }, (_, i) => [...polar(c, c, r, rot + (TAU * i) / n), 1]);
/** Pull a ring in and out m times a turn, so outlines run from plain disc to quatrefoil. */
const foil = (m, e) => (fn) => (t) => {
  const p = fn(t), x = p[0] - 100, y = p[1] - 100, R = Math.hypot(x, y);
  const g = 1 - e * ease(35, 98, R) * (0.5 - 0.5 * Math.cos(m * Math.atan2(x, -y)));
  return [100 + x * g, 100 + y * g];
};
const CENTRES = {
  circle: (r) => `M${num(100 - r)} 100a${num(r)} ${num(r)} 0 1 0 ${num(2 * r)} 0a${num(r)} ${num(r)} 0 1 0 ${num(-2 * r)} 0z`,
  scallop: (r) => closedCurve((t) => polar(100, 100, r * (0.96 + 0.055 * Math.cos(14 * t)), t), 28),
  hexagon: (r) => polyPath(ngon(100, r * 1.08, 6, 0), true),
  shield: (r) => {
    const s = r;
    return bez([[100 - s * 0.9, 100 - s * 0.82, 1], [100 - s * 0.42, 100 - s * 0.76], [100, 100 - s * 0.98, 1], [100 + s * 0.42, 100 - s * 0.76], [100 + s * 0.9, 100 - s * 0.82, 1], [100 + s * 0.88, 100 + s * 0.1], [100 + s * 0.56, 100 + s * 0.72], [100, 100 + s * 1.08, 1], [100 - s * 0.56, 100 + s * 0.72], [100 - s * 0.88, 100 + s * 0.1]], true);
  },
  lozenge: (r) => polyPath([[100 - r * 1.2, 100], [100 - r * 0.62, 100 - r * 0.86], [100 + r * 0.62, 100 - r * 0.86], [100 + r * 1.2, 100], [100 + r * 0.62, 100 + r * 0.86], [100 - r * 0.62, 100 + r * 0.86]], true),
};
const ROOM = { circle: 1.62, scallop: 1.6, hexagon: 1.56, shield: 1.5, lozenge: 1.75 };

/**
 * A company seal: guilloche rosette with the ticker at its centre.
 * opts: size (px, default 48), hue (0-360, snapped to the nearest ink), letters (default: from the
 * seed if it looks like a ticker), title (accessible label), centre ('circle'|'scallop'|...).
 */
export const seal = memo((seedString, opts = {}) => {
  const size = Number(opts.size) || 48, r = rng(`seal:${seedString}`);
  let ink = r.int(0, INKS.length - 1);
  const partner = r.pick([0, 1, 2]), centreRoll = r.pick(Object.keys(CENTRES)), solid = r.next() < 0.68;
  if (opts.hue != null && Number.isFinite(+opts.hue)) {
    const gap = (h) => Math.abs(((h - opts.hue + 540) % 360) - 180);
    ink = INKS.reduce((b, k, i) => (gap(k.hue) < gap(INKS[b].hue) ? i : b), 0);
  }
  const A = inkVar(ink), B = inkVar(PARTNERS[ink][partner]), paper = 'var(--seal-paper, #fff6ee)';
  const kind = CENTRES[opts.centre] ? opts.centre : centreRoll;
  const seedText = String(seedString);
  let letters = String(opts.letters ?? (/^[A-Z.]{1,5}$/.test(seedText) ? seedText : seedText.replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase())).slice(0, 5);

  const tiny = size < 30, small = size < 60, big = size >= 110;
  const lobes = r.int(3, 9), ringRoll = [r.next(), r.next(), r.next(), r.next()], tw = r.range(0, TAU), names = Object.keys(RINGS);
  const order = r.int(0, 3), core = small ? r.range(0.56, 0.64) : r.range(0.42, 0.56);
  const mults = [0, 1, 2, 3].map(() => r.pick([2, 3, 4, 5]));
  const petals = r.pick([0, 0, 4, 5, 6, 8, 12]), S = foil(petals, petals ? lerp(0.16, 0.05, petals / 12) : 0), plain = foil(0, 0);
  let body = '';
  let rc; // radius of the centre shape

  if (tiny) {
    // One bold scalloped rim, a clear channel, a solid heart, one letter.
    const n = lobes + 5, deep = lerp(4, 8, ringRoll[0]);
    rc = 61;
    body += line(closedCurve(S((t) => polar(100, 100, 87 + deep * Math.cos(n * t), t)), Math.max(n * 2, petals * 4)), order % 2 ? B : A, 9);
    letters = letters.slice(0, 1);
  } else {
    const layers = small ? 2 : big ? r.int(3, 4) : 3;
    const px = 200 / size; // user units per css pixel
    const w = small ? px * 0.95 : clamp(px * (big ? 0.85 : 0.72), 0.75, 2);
    const outer = 98 - w / 2, inner = 98 * core;
    rc = inner - (small ? px * 1.3 : 5);
    let r1 = outer;
    for (let i = 0; i < layers; i++) {
      const left = r1 - inner, share = i === layers - 1 ? 1 : lerp(0.42, 0.62, ringRoll[i]) * (i ? 1 : 1.02);
      const r0 = i === layers - 1 ? inner : r1 - left * share;
      const name = names[(order + i * (lobes % 2 ? 1 : 3)) % names.length];
      const mult = small ? (i ? 2 : 1.6) : mults[i];
      const n = clamp(Math.round((lobes + 2) * mult), small ? 8 : 12, small ? 20 : big ? 44 : 30);
      const k = small ? 2 : Math.round(clamp((r1 - r0) / (w * 4.2), 2, big ? 7 : 4));
      const over = i ? (r1 - r0) * 0.12 : 0; // let neighbouring rings bite into each other
      body += line(RINGS[name](100, r0, r1 + over, n, k, tw * (i + 1), S), i % 2 ? B : A, w);
      r1 = r0;
    }
    if (!small) {
      body += line(CENTRES.circle(inner), A, w);
      if (big) body += line(RINGS.braid(100, inner - 4, inner - 0.8, 48, 1, 0, plain), B, w * 0.8);
    }
  }

  const filled = solid || size < 100, shape = CENTRES[kind](rc), n = Math.max(1, letters.length);
  if (filled) body += fill(shape, A);
  else body += line(shape, A, small ? 4 : 2.6);
  if (!small) {
    body += line(CENTRES[kind](rc - 5), filled ? paper : A, big ? 0.9 : 1.3);
    if (big && filled) {
      const id = uid('sl');
      body += `<clipPath id="${id}"><path d="${CENTRES[kind](rc - 7)}"/></clipPath><g clip-path="url(#${id})">${line(RINGS.trochoid(100, rc * 0.2, rc * 1.15, 17, 5, 4, plain), paper, 0.6, ' opacity=".3"')}</g>`;
    }
  }
  const room = rc * ROOM[kind] * (small ? 1.02 : 0.88), fs = Math.min(rc * (tiny ? 1.42 : 1.02), room / (n * 0.68 + 0.04));
  body += `<text x="100" y="${num(100 + fs * 0.335 - (kind === 'shield' ? rc * 0.04 : 0))}" text-anchor="middle" font-family="${SERIF}" font-weight="700" font-size="${num(fs)}" fill="${filled ? paper : A}">${esc(letters)}</text>`;
  return `${svgOpen(200, 200, size, size, 'art-seal', opts.title)}${body}</svg>`;
}, 600);

/** Names and colours of the seal inks, for legends and charts that want to match. */
export const SEAL_INKS = INKS.map((k, i) => ({ ...k, css: inkVar(i) }));

/**
 * A repeating engraved band for headers and dividers. Exactly fills width x height.
 * opts: ink, ink2 (css colours; default currentColor at two strengths), seed, rules (edge lines),
 * lobe (length of one repeat in px).
 */
export function guillocheBand(width = 600, height = 16, opts = {}) {
  const W = Math.max(8, +width || 600), H = Math.max(4, +height || 16), r = rng(`band:${opts.seed ?? 'covenant'}`);
  const ink = esc(opts.ink || 'currentColor'), ink2 = esc(opts.ink2 || opts.ink || 'currentColor');
  const lobe = W / Math.max(1, Math.round(W / (opts.lobe || H * r.range(1.6, 2.4))));
  const rules = opts.rules !== false && H >= 8, w = clamp(H / 26, 0.55, 1.1), pad = rules ? w * 2.4 + 0.6 : w / 2 + 0.2, a = H / 2 - pad;
  const strands = clamp(Math.round(H / 5), 2, 6), mod = r.pick([0, 2, 3]);
  const wave = (ph, amp, per) => {
    const f = (x) => H / 2 + amp * (mod ? 0.72 + 0.28 * Math.cos((TAU * x) / (lobe * mod)) : 1) * Math.sin((TAU * x) / per + ph);
    const n = Math.ceil((W / per) * 4), dx = W / n, h = 1e-3;
    let d = `M0 ${num(f(0), 2)}C`, out = [];
    for (let i = 0; i < n; i++) {
      const x = i * dx, x2 = x + dx, s1 = (f(x + h) - f(x)) / h, s2 = (f(x2 + h) - f(x2)) / h;
      out.push(num(x + dx / 3), num(f(x) + (s1 * dx) / 3, 2), num(x2 - dx / 3), num(f(x2) - (s2 * dx) / 3, 2), num(x2), num(f(x2), 2));
    }
    return d + join(out);
  };
  let one = '', two = '';
  for (let j = 0; j < strands; j++) one += wave((TAU * j) / strands, a, lobe);
  for (let j = 0; j < Math.max(1, strands >> 1); j++) two += wave((TAU * j) / Math.max(1, strands >> 1) + 0.6, a * 0.55, lobe / 2);
  const edge = rules ? line(`M0 ${num(w, 2)}H${num(W)}M0 ${num(H - w, 2)}H${num(W)}`, ink, w * 1.3) : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="art-band" viewBox="0 0 ${num(W)} ${num(H)}" width="${num(W)}" height="${num(H)}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${edge}${line(one, ink, w, ' opacity=".8"')}${line(two, ink2, w * 0.8, ' opacity=".55"')}</svg>`;
}

// ---- Portraits ------------------------------------------------------------------------------
//
// The head is a small height field (an egg plus a couple of dozen soft bumps for brow, nose,
// cheek, lip and chin) lit from the upper left and engraved with curved lines; eyes, mouth and
// contours are then drawn over it with a tapered pen. Heads are modelled facing left and
// mirrored for half the cast, with the light mirrored back.

const P_INK = '#2a181d', P_PAPER = '#fcebdf';
const PLATE = ['#0f5a5c', '#7d2338', '#3d4a8a', '#7a4a2a', '#2f5f3a', '#6a3a66'];

/** Smooth y -> x lookup through [y, x] keys. */
function track(keys) {
  return (y) => {
    const n = keys.length;
    if (y <= keys[0][0]) return keys[0][1];
    if (y >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (keys[i + 1][0] < y) i++;
    const [y0, a] = keys[i], [y1, b] = keys[i + 1], h = y1 - y0, t = (y - y0) / h;
    const p = keys[Math.max(0, i - 1)], q = keys[Math.min(n - 1, i + 2)];
    const m0 = ((b - p[1]) / (y1 - p[0])) * h, m1 = ((q[1] - a) / (q[0] - y0)) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * a + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b + (t3 - t2) * m1;
  };
}

/**
 * Hair. Guide curves (same point count each) are blended across to make `n` strands; each strand
 * is as wide as its local spacing times cover(x, y, u, v). Returns the strands and the outline.
 */
function sheaf(guides, n, cover, per = 5) {
  const G = guides.map((g) => curve(g, false, per)), m = G[0].length, k = G.length;
  const cols = G[0].map((_, j) => curve(G.map((g) => g[j]), false, Math.ceil(n / (k - 1))));
  const rows = cols[0].length;
  let d = '';
  for (let i = 0; i < rows; i++) {
    const p3 = [];
    for (let j = 0; j < m; j++) {
      const p = cols[j][i], a = cols[j][Math.max(0, i - 1)], b = cols[j][Math.min(rows - 1, i + 1)];
      const s = Math.hypot(b[0] - a[0], b[1] - a[1]) / (i === 0 || i === rows - 1 ? 1 : 2), u = j / (m - 1);
      p3.push([p[0], p[1], Math.max(0.12, s * cover(p[0], p[1], u, i / (rows - 1)) * (0.35 + 0.65 * Math.sin(Math.PI * clamp(u * 0.94 + 0.03)) ** 0.35))]);
    }
    d += ribbon(thin(p3, 0.13));
  }
  const last = cols.map((c) => c[rows - 1]).reverse(), first = cols.map((c) => c[0]);
  return { d, outline: [...first, ...cols[m - 1], ...last, ...cols[0].slice().reverse()] };
}

/** Point in polygon, with a little slack so strokes may cross the edge. */
const within = (poly, x, y, slack = 0) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[i], [bx, by] = poly[j];
    if (slack && Math.abs(ax - x) + Math.abs(ay - y) < slack) return true;
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) hit = !hit;
  }
  return hit;
};

/** Everything about a sitter that the seed and the look decide. */
function sitter(look, seed) {
  const L = { hair: 'slick', hairTone: 0.6, glasses: false, beard: 'none', jaw: 0.5, age: 0.5, collar: 'tie', hat: 'none', ...look };
  const r = rng(`portrait:${seed ?? JSON.stringify(L)}`);
  const soft = L.fem != null ? !!L.fem : L.beard === 'none' && (['bob', 'bun', 'long'].includes(L.hair) || L.collar === 'pearls' || (L.collar === 'scarf' && L.hair !== 'bald'));
  const R = (a, b) => r.range(a, b);
  return {
    ...L, r, soft, jaw: clamp(+L.jaw), age: clamp(+L.age), tone: clamp(+L.hairTone),
    flip: r.next() < 0.45, plate: r.pick(PLATE),
    wide: R(-5, 6) - (soft ? 2.5 : 0), chin: R(-5, 5) - (soft ? 3 : 0), jowl: R(-2.5, 3.5) - (soft ? 0.4 : 0), eyeGap: R(-1.8, 2), eyeY: R(-2.5, 2),
    eyeW: R(0.92, 1.08) * (soft ? 1.08 : 1), lid: R(0.72, 1.05) * (soft ? 1.12 : 1), noseLen: R(-5, 4.5) - (soft ? 2 : 0), noseW: R(0.8, 1.25) * (soft ? 0.82 : 1),
    hump: soft ? R(-1.6, 0.6) : R(-1.2, 3), tip: R(-1.5, 2), browH: R(-1.6, 2.2) + (soft ? 1.5 : 0), browA: R(0.6, 4), browT: R(-2.2, 2.4), browW: soft ? R(1.9, 3) : R(3, 5.6),
    cock: R(-0.6, 2.6), mouthW: R(-2.5, 3), lip: R(0.62, 1.2) * (soft ? 1.12 : 1), smirk: R(1.3, 4), droop: R(-0.4, 1.2), lens: r.pick(['round', 'square', 'half']),
    cheek: R(0.5, 1.5), bgTurn: r.int(8, 14), stripe: r.int(0, 3), part: R(-6, 6),
  };
}

/** Height field, outline and tone for one head. */
function sculpt(S, lx) {
  const { jaw, age, soft } = S, j = (jaw - 0.5) * 2, w = S.wide / 2, c = S.chin, m = soft ? 1.4 : 3;
  const left = track([[43, 96], [50, 78], [62, 68 - w], [78, 64.5 - w], [92, 64 - w], [103, 66.5 - w], [114, 63.5 - w], [127, 66 - w - j - m * 0.3], [141, 71 - w - j * 3 - S.jowl * 0.6 - m * 0.7], [153 + c, 78 - j * 4.5 - S.jowl * 0.6 - m], [161 + c, 84 - j * 4 - m], [166 + c, 89.5 - j * 3 - m * 0.7], [169 + c, 94 - j * 2]]);
  const right = track([[43, 104], [50, 132], [62, 146 + w], [78, 151 + w], [92, 149 + w], [104, 146 + w], [116, 144 + w], [128, 141 + w + j + m * 0.3], [141, 136 + w + j * 5 + S.jowl + m * 0.6], [153 + c, 126 + j * 6 + S.jowl + m], [161 + c, 116 + j * 6 + m], [166 + c, 108 + j * 4 + m * 0.7], [169 + c, 102 + j * 2]]);
  const ey = 106 + S.eyeY, fx = 80 - S.eyeGap * 0.6, nx = 115 + S.eyeGap, ny = 130 + S.noseLen, my = lerp(ny, 168 + c, 0.4), nw = S.noseW;
  const hollow = (soft ? 1 : 2.4) + age * 3.4;
  const B = [
    [3.4, fx - 1, ey - 9, 11, 5], [3.8, nx, ey - 9.5, 14, 5], [-6.2, fx + 1, ey - 1, 9.5, 6.5], [-6.6, nx - 1, ey - 1, 12, 7], [3.4, fx, ey + 0.5, 6.5, 5], [3.4, nx, ey + 0.5, 8, 5],
    [4.4 * nw, 89.5, ny - 1.5, 6.2, 5], [4.2 * nw, 98.5, ny + 1, 4.2, 3.8], [2.4, 82.5, ny + 1, 3.2, 3.6],
    [4.2 * S.cheek, 125, ey + 13, 12, 8], [2.6 * S.cheek, 71, ey + 12, 7, 8], [-hollow, 126, ey + 32, 10, 11], [-hollow * 0.5, 73, ey + 30, 6, 9],
    [3, 94, my, 16, 12], [1.7 * S.lip, 92, my - 2.6, 11, 2.2], [2.5 * S.lip, 93, my + 4.4, 9.5, 3], [-1.8, 93, my + 0.8, 12, 1.4], [-2.2, 95, my + 10.5, 9, 3],
    [6 + j, 96, 160 + c, 12, 8], [-1.6 * age, 110, my - 4, 3, 8], [-2.2 * age, 108, ey + 8, 9, 2.2], [1.5 * age, 110, ey + 5.4, 8, 1.8], [2.2, 88, 82, 16, 8], [2.2, 116, 82, 16, 8],
  ];
  const H = (x, y) => {
    const a = left(y), b = right(y), t = (2 * x - a - b) / (b - a), v = clamp((y - 105) / (66.5 + (y > 105 ? c + 3 : 0)), -1, 1);
    let z = 42 * Math.sqrt(Math.max(0, 1 - Math.abs(t) ** 2.5)) * Math.max(0, 1 - Math.abs(v) ** 4.6) ** 0.42;
    // Bridge of the nose: a tapering ridge from brow to tip.
    const k = clamp((y - (ey - 6)) / (ny - ey + 6)), rx = lerp(95.5, 89.5, k) - S.hump * Math.sin(Math.PI * k) * 0.6;
    if (y > ey - 14 && y < ny + 9) z += (2.5 + 9.5 * k) * (y > ny ? Math.exp(-(((y - ny) / 3.2) ** 2)) : ease(ey - 14, ey - 2, y)) * Math.exp(-(((x - rx) / ((3.6 + 2.6 * k) * nw)) ** 2));
    for (const g of B) z += g[0] * bump(x, y, g[1], g[2], g[3], g[4]);
    return z;
  };
  const Lx = -0.5 * lx, Ly = -0.5, Lz = 0.71; // a touch more frontal than the rest, kinder to faces
  const light = (x, y) => {
    const e = 0.9, gx = (H(x + e, y) - H(x - e, y)) / (2 * e), gy = (H(x, y + e) - H(x, y - e)) / (2 * e), m = Math.sqrt(gx * gx + gy * gy + 1);
    return (-gx * Lx - gy * Ly + Lz) / m;
  };
  const cast = (x, y) => 0.5 * bump(x, y, lx > 0 ? 100 : 84, ny + 6.5, 6.5, 3) + 0.26 * bump(x, y, 103, ey - 3, 4, 5) + 0.16 * bump(x, y, 88, ey - 3, 4, 4) + 0.1 * bump(x, y, 94, my + 9, 9, 2.4) + 0.12 * S.lip * bump(x, y, 92, my - 2, 11, 2);
  const outline = [];
  for (let y = 43; y < 165 + c; y += 3) outline.push([left(y), y]);
  const q = 164.5 + c;
  outline.push(...curve([[left(q), q], [91.5 - j * 1.6, 168.6 + c], [98, 169.8 + c], [105 + j * 1.6, 168.4 + c], [right(q), q]], false, 5));
  for (let y = 162 + c; y >= 43; y -= 3) outline.push([right(y), y]);
  return { H, light, cast, left, right, outline, ey, fx, nx, ny, my, chinY: 169 + c };
}

function drawFace(S, M, k, gap, lo) {
  const { r, soft, age } = S, { ey, fx, nx, ny, my } = M, I = P_INK;
  const st = (pts, w, prof, per) => pen(pts, w * k, prof, per);
  let ink = '', eyes = '';
  // Eyes. Far eye is narrower; inner corners sit lower than outer ones by `droop`.
  const eye = (cx, w, inner) => {
    const o = 5.1 * S.lid * (1 - age * 0.16), d = S.droop, a = [cx - w, ey + (inner < 0 ? 1.6 : 0.6 + d)], b = [cx + w, ey + (inner > 0 ? 1.6 : 0.6 + d)];
    const up = [a, [cx - w * 0.42, ey - o * 0.86], [cx + w * 0.34, ey - o * 0.92], b], low = [b, [cx + w * 0.4, ey + 3.5], [cx - w * 0.4, ey + 3.6], a];
    const id = uid('pe'), shape = polyPath([...curve(up, false, 4), ...curve(low, false, 4)], true), ix = cx + 1.1, ir = lo ? 4.6 : 4.3, iy = ey - 0.7;
    eyes += `<clipPath id="${id}"><path d="${shape}"/></clipPath>${fill(shape, '#fff8f1')}<g clip-path="url(#${id})"><circle cx="${num(ix)}" cy="${num(iy)}" r="${ir}" fill="${I}"/>`;
    if (!lo) eyes += `<circle cx="${num(ix)}" cy="${num(iy)}" r="3" fill="none" stroke="${P_PAPER}" stroke-width=".9" stroke-dasharray=".6 .7" opacity=".75"/>${fill(polyPath([[cx - w, ey - o - 2], [cx + w, ey - o - 2], [cx + w, ey - o * 0.35], [cx - w, ey - o * 0.35]], true), I, ' opacity=".28"')}`;
    eyes += `<circle cx="${num(ix - 1.5 * M.lx)}" cy="${num(iy - 1.3)}" r="${lo ? 1.3 : 1.05}" fill="#fff"/></g>`;
    ink += st(up, soft ? 2.9 : 2.3, (t) => 0.35 + 0.65 * Math.sin(Math.PI * (inner > 0 ? 1 - t * 0.8 : 0.2 + t * 0.8)) ** 0.7);
    if (soft) { // lash flick at the outer corner
      const q = inner > 0 ? a : b, s = inner > 0 ? -1 : 1;
      ink += st([[q[0] - s * 3, q[1] - 2.4], [q[0] + s * 0.6, q[1] - 1.6], [q[0] + s * 3.4, q[1] - 4]], 1.9, TAPER);
    }
    if (lo) return;
    ink += st(low, 0.8) + st([[cx - w * 0.95, ey - o * 0.7 - 1.8], [cx - w * 0.2, ey - o - 3.1], [cx + w * 0.55, ey - o - 2.8], [cx + w * 1.02, ey - o * 0.6 - 0.6]], 1.05);
    if (age > 0.3) ink += st([[cx - w * 0.7, ey + 6.4], [cx, ey + 8.4 + age], [cx + w * 0.8, ey + 6.6]], 0.5 + age * 0.7);
    if (age > 0.62) ink += st([[cx - w * 0.5, ey + 9.4], [cx + w * 0.2, ey + 11.4 + age], [cx + w * 0.95, ey + 9.2]], age * 0.8);
  };
  eye(fx, 7.4 * S.eyeW, 1);
  eye(nx, 9 * S.eyeW, -1);

  // Brows: a swelling stroke with a few hairs breaking its top edge.
  const by = ey - 11.5 - S.browH, brow = (pts, w) => {
    ink += pen(pts, w * (lo ? 1.15 : 1), (t) => 0.3 + 0.7 * Math.sin(Math.PI * clamp(0.12 + t * 0.8)) ** 0.7);
    if (lo) return;
    const c = curve(pts, false, 5);
    for (let i = 1; i < c.length - 1; i += soft ? 3 : 1) {
      const s = pts === far ? -1 : 1, [x, y] = c[i], q = r.range(0.7, 1.2) * (soft ? 0.6 : 1);
      ink += pen([[x - s * 1.2, y + w * 0.3], [x + s * 1.2 * q, y - w * 0.45 * q], [x + s * 3.4 * q, y - w * 0.62 * q]], 0.85, TAPER, 2);
    }
  };
  const far = [[fx + 7, by + 2.2 - S.browT * 0.6], [fx, by - S.browA * 0.7], [fx - 9.5, by + 2.4 + S.browT * 0.4]];
  const near = [[nx - 11, by + 2 - S.cock * 0.5 - S.browT * 0.6], [nx, by - S.browA - S.cock], [nx + 13.5, by + 2.6 - S.cock * 0.6 + S.browT * 0.5]];
  brow(far, S.browW * 0.85); brow(near, S.browW);

  // Nose: far contour, near wing, nostrils.
  const w = S.noseW, h = S.hump, tip = S.tip;
  ink += st([[90, ey - 5], [89.4 - h * 0.35, ey + 4], [86.2 - h, lerp(ey, ny, 0.55)], [82.4 - w, ny - 4 + tip * 0.4], [81.8 - w * 0.6, ny - 0.4], [84.6, ny + 3 - tip * 0.3]], lo ? 1.7 : 1.25, (t) => 0.25 + 0.75 * t);
  ink += st([[84, ny + 2.8], [86.8, ny + 2], [89.6, ny + 4.4 - tip * 0.3], [93, ny + 2.6]], 1.5);
  ink += st([[93, ny + 3.2], [96, ny + 1.4], [98.6, ny + 3.2]], 2.6 * w ** 0.5);
  ink += st([[98.6 + w, ny - 5], [102 + w * 1.6, ny - 1], [101 + w * 1.4, ny + 3.2], [97.6 + w, ny + 3.9]], 1.35);

  // Mouth. The near corner lifts: everyone here has just heard something to their advantage.
  const mw = S.mouthW, sm = S.smirk, xl = 79.5 - mw * 0.5, xr = 107.5 + mw, full = S.lip;
  const parting = [[xl, my + 0.6 - sm * 0.25], [84.5, my + 0.7], [88.4, my - 0.5], [91, my + 0.6], [94.2, my - 0.4], [101, my + 0.7 - sm * 0.2], [xr, my - 0.2 - sm]];
  const lipU = [...curve([[xl, my + 0.4], [87.6, my - 3.3 * full], [91, my - 2.4 * full], [94.6, my - 3.4 * full], [xr, my - 0.2 - sm]], false, 4), ...curve(parting.slice().reverse(), false, 3)];
  const lipL = [...curve(parting, false, 3), ...curve([[xr, my - sm], [99, my + 5.4 * full], [90, my + 5.8 * full], [xl, my + 0.4]], false, 4)];
  if (soft || S.beard === 'full' || S.beard === 'goatee') { // painted lips, or lips that have to show through a beard
    const deep = soft ? 0.24 : 0, rouge = (pts, t) => { const q = uid('pm'), d = polyPath(pts, true); return `<clipPath id="${q}"><path d="${d}"/></clipPath>${fill(d, P_PAPER)}<g clip-path="url(#${q})">${fill(engrave({ box: boxOf(pts, 1), gap: lo ? 2.6 : gap * 0.56, angle: 90, step: 1.2, tone: (x, y) => clamp(t + 0.014 * (x - 92) * M.lx - (pts === lipL ? 0.5 * bump(x, y, 90 + (M.lx < 0 ? 8 : 0), my + 2.6 * full, 5, 1.6) : 0), 0.08, 0.9), warp: (x, y) => 0.05 * (x - 92) * (y - my) }), I)}</g>`; };
    eyes += rouge(lipU, 0.5 + deep) + rouge(lipL, 0.3 + deep);
  }
  ink += st(parting, lo ? 2.6 : 1.9, (t) => 0.4 + 0.6 * Math.sin(Math.PI * t) ** 0.5);
  ink += st([[xr - 1.4, my - 2.2 - sm], [xr + 1.4, my - 0.4 - sm], [xr + 0.8, my + 2.4 - sm * 0.6]], 1.2);
  if (!lo || !soft) ink += st([[86, my + 6.2 * full ** 0.6], [92, my + 7.4 * full ** 0.6], [100.5, my + 5.6 * full ** 0.6]], 1.1);
  if (!lo) {
    if (!soft) ink += st([[84, my - 1.8], [88.2, my - 3.3 * full], [91.2, my - 2.4 * full], [94.8, my - 3.3 * full], [101, my - 1.8]], 0.7);
    ink += st([[103.6 + w, ny + 1], [109.5 + mw * 0.6, ny + 7], [112.5 + mw, my + 1]], (soft ? 0.5 : 0.9) + age * 1.1, TAPER);
    if (age > 0.4) ink += st([[79.5, ny + 3], [76.5, ny + 8], [76, my]], age * 0.9, TAPER);
    if (age > 0.55) ink += st([[xr + 3, my + 3], [xr + 4.6, my + 8], [xr + 3.4, my + 13]], age, TAPER);
    // Forehead and crow's feet.
    const rows = age > 0.75 ? 3 : age > 0.45 ? 2 : 0;
    for (let i = 0; i < rows; i++) ink += st([[76 + i * 2, by - 7 - i * 6], [88, by - 9.5 - i * 6.2], [102, by - 8.4 - i * 6.2], [120 - i * 3, by - 10 - i * 6]], 0.5 + age * 0.45);
    if (age > 0.4) for (let i = 0; i < 3; i++) ink += st([[nx + 11, ey - 0.5 + i * 1.9], [nx + 14.5, ey - 1.6 + i * 2.9], [nx + 17 + age * 2, ey - 3.4 + i * 4.6]], age * 0.85, TAPER);
    if (age > 0.5 && !soft) ink += st([[95, by + 1], [94, by + 5], [94.8, by + 8]], age * 1.1) + st([[99.6, by + 1.6], [99.4, by + 4.6], [98.6, by + 6.6]], age * 0.8);
  }
  // Contour: brow, cheekbone, jaw.
  const edge = (f, a, b, n) => Array.from({ length: n }, (_, i) => { const y = lerp(a, b, i / (n - 1)); return [f(y), y]; });
  ink += pen(edge(M.left, 66, M.chinY - 4, 15), (lo ? 2.2 : 1.35), SWELL, 2);
  const c = M.chinY, jj = (S.jaw - 0.5) * 3.2;
  if (S.beard !== 'full') ink += pen([...edge(M.right, 122, c - 5, 8), [105 + jj, c - 0.6], [98, c + 0.8], [91.5 - jj, c - 0.4], [M.left(c - 5), c - 5]], lo ? 2.4 : 1.9, SWELL, 3);
  return { ink, eyes };
}

/** Hair, by style. Returns { back, front } fragments; `cut` is the hat line, if any. */
function drawHair(S, M, gap, lo) {
  const { r, tone, hair, lx } = { ...S, lx: M.lx }, w = S.wide / 2, I = P_INK;
  const base = 0.16 + 0.62 * tone, sx = lx > 0 ? 82 : 128;
  const jig = Array.from({ length: 64 }, () => r.range(0.7, 1.2));
  const cover = (x, y, u, v) => clamp((base + 0.3 * ease(-30, 40, (x - 104) * lx) + 0.12 * ease(60, 150, y)) * (1 - 0.82 * bump(x, y, sx, 54, 24, 10) - 0.42 * bump(x, y, sx + 34 * lx, 78, 22, 9)) * jig[Math.round(v * 63)], 0.06, 0.87);
  const N = (n) => Math.max(5, Math.round((n * 1.9) / gap));
  const paint = (guides, n, c = cover, edge = 1.3) => {
    const s = sheaf(guides, N(n), c, lo ? 4 : 7);
    return fill(polyPath(s.outline, true), P_PAPER) + fill(s.d, I) + line(polyPath(s.outline, true), I, lo ? edge * 1.4 : edge * 0.7);
  };
  const T = 66 - w, sweep = (h, peak) => [ // combed back from the forehead
    [[T - 3, 95], [T - 3.5, 77], [70, 55 - h * 0.3], [89, 42 - h], [117, 40 - h]],
    [[70 - w, 77 - peak], [73, 62 - peak * 0.6], [90, 49 - h * 0.6], [116, 45 - h * 0.8], [141, 55 - h * 0.4]],
    [[84, 68 + peak * 0.5], [95, 57 + peak * 0.1], [114, 53], [136, 61], [153 + w, 78]],
    [[103, 66 - peak * 0.4], [118, 61 - peak * 0.4], [135, 69], [149, 84], [157 + w, 104]],
    [[127, 71 - peak * 0.8], [137, 77], [146, 90], [152, 106], [154 + w, 124]],
    [[139 + w, 88], [141 + w, 95], [143 + w, 104], [146 + w, 116], [148 + w, 134]],
  ];
  let back = '', front = '';
  if (hair === 'slick') front = paint(sweep(1, 0), 40);
  else if (hair === 'widow') front = paint(sweep(-1, 9), 40);
  else if (hair === 'bun') {
    // Wound like yarn: arcs over a common base.
    const P = [109, 50], Q = [139, 56], arc = (h, o) => [P, [P[0] - 1 - o, 44 - h * 0.5], [123 + o * 0.2, 43 - h], [Q[0] + 1 + o, 48 - h * 0.5], Q];
    back = paint([arc(0, -5), arc(8, 0), arc(16, 3), arc(22, 5)], 26, (x, y, u, v) => clamp(cover(x, y, u, v) + 0.25 * bump(x, y, 125, 46, 16, 8) + 0.1, 0.1, 0.88)) + fill(pen([[108, 44], [123, 38.5], [141, 48]], 3.6), I);
    front = paint(sweep(-2, 1), 38);
  } else if (hair === 'bald') {
    front = paint([[[141 + w, 84], [150 + w, 88], [155 + w, 98]], [[141 + w, 92], [148 + w, 98], [156 + w, 108]], [[142 + w, 100], [147 + w, 110], [154 + w, 120]], [[142 + w, 108], [146 + w, 118], [149 + w, 132]]], 16)
      + paint([[[T - 1, 88], [T - 4, 92], [T - 5, 99]], [[T + 1.5, 93], [T - 1, 97], [T - 2.6, 104]]], 6);
  } else if (hair === 'crop') {
    // Close crop: short nap strokes, thinning toward the hairline.
    const out = curve([[T - 1, 92], [T - 1.5, 76], [71, 56], [88, 44], [110, 41], [134, 47], [151 + w, 66], [156 + w, 92], [152 + w, 118], [147 + w, 128], [142 + w, 106], [139 + w, 92], [134, 78], [118, 69], [98, 67], [80, 69], [71 - w, 78]], true, 5);
    front = fill(polyPath(out, true), P_PAPER);
    const id = uid('ph'), g = lo ? gap * 0.75 : Math.max(2.3, gap * 0.95), dense = clamp(0.34 + tone * 0.62);
    let d = '', row = 0;
    for (let y = 40; y < 132; y += g * 0.92, row++) for (let x = 60 + (row % 2) * g * 0.6; x < 162; x += g * 1.2) {
      const px = x + r.range(-0.3, 0.3) * g, py = y + r.range(-0.3, 0.3) * g;
      if (!within(out, px, py, 2)) continue;
      const a = Math.atan2(py - 104, px - 104) + 0.35, c = clamp(cover(px, py, 0.5, r.next()) + 0.06, 0.1, 0.9) * dense, l = g * r.range(0.75, 1.05);
      d += pen([[px - Math.cos(a) * l, py - Math.sin(a) * l], [px + Math.cos(a) * l * 0.2, py + Math.sin(a) * l * 0.2], [px + Math.cos(a + 0.3) * l, py + Math.sin(a + 0.3) * l]], g * c * 1.15, SWELL, 1);
    }
    front += `<clipPath id="${id}"><path d="${polyPath(out, true)}"/></clipPath><g clip-path="url(#${id})">${fill(d, I)}</g>` + fill(pen(curve([[T - 1, 92], [T - 1.5, 76], [71, 56], [88, 44], [110, 41], [134, 47], [151 + w, 66], [156 + w, 92], [152 + w, 118], [147 + w, 128]], false, 4), 1.2, SWELL, 1), I);
  } else if (hair === 'curly') {
    // Overlapping locks, back to front, each a few crescents thick on the side away from the light.
    const spots = [], arcRow = (cx, cy, rx, ry, a0, a1, n, q) => { for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / (n - 1)); spots.push([cx + rx * Math.cos(a) + r.range(-1.8, 1.8), cy + ry * Math.sin(a) + r.range(-1.8, 1.8), q * r.range(0.82, 1.2)]); } };
    arcRow(108, 92, 53, 56, -3.3, 0.5, 21, 7.6);
    arcRow(107, 94, 45, 47, -3.25, 0.45, 17, 7.8);
    arcRow(106, 97, 37, 38, -2.95, 0.1, 14, 7.4);
    arcRow(104, 100, 34, 32.5, -2.75, -0.3, 13, 6);
    const front2 = [];
    for (const [x, y, q] of spots) {
      const a0 = r.range(0, TAU), dir = r.next() < 0.5 ? 1 : -1, c = Math.min(0.95, cover(x, y, 0.5, r.next()) * 1.3 + 0.05), turns = lo ? 2 : 3, rim = [];
      for (let i = 0; i < 8; i++) rim.push([x + q * Math.cos((i * TAU) / 8) * r.range(0.9, 1.08), y + q * Math.sin((i * TAU) / 8) * r.range(0.9, 1.08)]);
      let d = '';
      for (let j = 0; j < turns; j++) {
        const m0 = q * (1 - j / turns), p3 = [];
        for (let i = 0; i <= 10; i++) {
          const a = a0 + dir * (i / 10) * 5 + j * 0.7, m = m0 * (1 - i * 0.022), away = 0.5 + 0.5 * Math.cos(a - (lx > 0 ? 0.86 : 2.28));
          p3.push([x + m * Math.cos(a), y + m * Math.sin(a), (q / turns) * (0.14 + 1.05 * c * (0.35 + 0.75 * away)) * Math.sin(Math.PI * clamp(i / 10, 0.06, 0.94)) ** 0.5]);
        }
        d += ribbon(p3);
      }
      front2.push(fill(polyPath(curve(rim, true, 2), true), P_PAPER) + fill(d, I));
    }
    front = front2.join('');
  } else { // bob and long fall from a parting
    const long = hair === 'long', px = 100 + S.part, end = long ? 236 : 150, flare = long ? 6 : 3, wave = (y, k) => (long ? 3.4 * Math.sin(y / 13 + k) : 0);
    const fall = (xs, k) => { const ys = [0.35, 0.68, 1].map((t) => lerp(96, end, t)); return ys.map((y, i) => [xs[i] + wave(y, k), y]); };
    const curl = long ? 0 : 7;
    back = paint([
      [[T, 80], ...fall([58, 57 - flare, 62], 0)], [[86, 90], ...fall([80, 78, 80], 1)], [[124, 90], ...fall([128, 130, 130], 1)], [[150, 80], ...fall([158, 160 + flare, 156], 0)],
    ].map((g) => g.map((p, i) => (i === 3 ? [p[0], p[1] - (long ? 0 : 2)] : p))), 44, (x, y, u, v) => clamp(cover(x, y, u, v) + 0.3 + 0.1 * tone, 0.1, 0.97));
    const hl = 65 + S.part * 0.1; // where the parting meets the forehead
    front = paint([ // near side, over the ear; strands leave the parting from front to crown
      [[px - 2, hl], [120, 67], [136, 84], [141, 112], [139 + wave(130, 2), lerp(116, end, 0.6)], [134 + curl * 0.2 + wave(end, 2), end]],
      [[px, 52], [130, 56], [149, 80], [152, 114], [150 + wave(130, 1), lerp(116, end, 0.62)], [142 + wave(end, 1), end + 4]],
      [[px + 2, 39], [136, 42], [158, 72], [163, 112], [162 + flare + wave(130, 0), lerp(116, end, 0.62)], [153 + flare + wave(end, 0), end + 1]],
    ], 28) + paint([ // far side, sweeping across the brow
      [[px - 2, hl], [86, 69], [73, 82], [67.5, 101], [66 + wave(130, 1), lerp(103, end - 4, 0.55)], [70 - curl * 0.1 + wave(end, 1), end - 6]],
      [[px, 52], [80, 56], [64, 74], [60, 99], [59 + wave(130, 2), lerp(101, end - 4, 0.58)], [65 + wave(end, 2), end - 2]],
      [[px + 2, 39], [80, 41], [58, 63], [53, 95], [52 - flare + wave(130, 0), lerp(100, end - 4, 0.58)], [59 - flare + wave(end, 0), end - 4]],
    ], 26);
  }
  return { back, front };
}

function drawBeard(S, M, gap, lo) {
  const { r, beard, tone } = S, { ny, my, chinY, left, right, lx } = M;
  if (beard === 'none') return '';
  const jig = Array.from({ length: 40 }, () => r.range(0.7, 1.25)), base = 0.2 + 0.58 * tone;
  const cover = (x, y, u, v) => clamp((base + 0.36 * ease(-26, 34, (x - 98) * lx) + 0.12 * u - 0.14 * bump(x, y, 86, my + 18, 9, 9)) * jig[Math.round(v * 39)], 0.08, 0.95);
  const paint = (g, n) => { const s = sheaf(g, Math.max(4, Math.round((n * 1.9) / gap)), cover, 5); return (tone > 0.8 ? '' : fill(polyPath(s.outline, true), P_PAPER, ` opacity="${num(lerp(0.95, 0.3, tone), 2)}"`)) + fill(s.d, P_INK); };
  const L = (y, o = 0) => left(Math.min(y, chinY)) + o, R = (y, o = 0) => right(Math.min(y, chinY)) + o;
  let out = '';
  if (beard === 'full') {
    const c = chinY;
    out += paint([
      [[L(120), 118], [L(128, -1), 128], [L(136, -2), 137], [L(144, -2), 146]],
      [[L(128, 2), 130], [L(136, 1), 140], [L(148, -1), 152], [L(156, -4), 162]],
      [[78, my - 1], [77, my + 8], [79, c - 7], [83, c + 5]],
      [[85, my + 8], [87, my + 14], [89, c - 1], [92, c + 10]],
      [[97, my + 9], [98, my + 15], [100, c], [101, c + 11]],
      [[111, my], [113, my + 11], [113, c - 5], [112, c + 7]],
      [[121, 137], [126, 145], [126, 156], [124, 168]],
      [[133, 126], [136, 135], [136, 146], [135, 155]],
      [[R(108, -3), 106], [R(118), 118], [R(130, 1), 130], [R(140, 2), 142]],
    ], 52);
  }
  if (beard === 'goatee') out += paint([[[83, my + 7], [82, my + 14], [85, chinY - 1], [89, chinY + 5]], [[91, my + 8], [91, my + 15], [94, chinY], [96, chinY + 8]], [[100, my + 8], [102, my + 14], [103, chinY], [102, chinY + 7]], [[107, my + 5], [110, my + 12], [109, chinY - 4], [106, chinY + 4]]], 18);
  // Every beard comes with its moustache.
  const d = beard === 'mustache' ? 3 : 1;
  out += paint([[[91, ny + 5], [84, ny + 6.5], [77, my - 1], [71.5 - d, my + 3 - d]], [[91, ny + 8], [85, ny + 9.4], [79, my + 1.6], [73 - d, my + 4.6 - d]], [[91.4, my - 1.6], [87, my - 0.2], [82, my + 2.6], [75, my + 5]]], 8)
    + paint([[[92, ny + 5], [100, ny + 6], [109, my - 2], [116.5 + d, my + 2.4 - d]], [[92, ny + 8], [100, ny + 9], [108, my + 1], [115 + d, my + 4.4 - d]], [[91.8, my - 1.6], [98, my - 0.4], [105, my + 2.4], [112, my + 5]]], 9);
  return out;
}

function drawClothes(S, M, gap, lo) {
  const { r, collar, soft } = S, lx = M.lx, I = P_INK, id = uid('pc'), g = gap * 1.05;
  const nl = soft ? 84 : 79, nr = soft ? 125 : 131 + S.jaw * 5, sh = soft ? 5 : 0;
  let out = '';
  const neck = curve([[nl + 1, 146, 1], [nl, 164], [nl - 3, 180], [nl - 14, 196, 1], [90, 236, 1], [nr + 16, 196, 1], [nr + 3, 178], [nr, 160], [nr + 4, 140], [147, 118, 1]], true, 5);
  const nk = track([[140, 0], [150, 0.1], [170, 0], [200, 0]]);
  const cy = M.chinY, jawline = (x) => cy + 2 - Math.max(0, x - 98) * 0.55 - Math.max(0, 90 - x) * 0.7;
  const neckTone = (x, y) => clamp(0.12 + 0.62 * ease(-12, 30, (x - (nl + nr) / 2) * lx) + 0.75 * (1 - ease(2, 17 + (x - 90) * 0.12 * lx, y - jawline(x))) - 0.1 * bump(x, y, (nl + nr) / 2 - 8 * lx, 190, 9, 20) + nk(y), 0, 0.92);
  out += fill(polyPath(neck, true), P_PAPER) + fill(engrave({ box: [nl - 14, 120, nr + 22, 222], gap, angle: 4, tone: (x, y) => { const a = track([[146, nl], [164, nl], [180, nl - 3], [198, nl - 14], [236, 60]])(y), b = track([[118, 147], [140, nr + 4], [160, nr], [178, nr + 3], [196, nr + 16]])(y); return x < a || x > b ? 0 : neckTone(x, y); }, warp: (x) => 5 * (1 - ((x - (nl + nr) / 2) / 30) ** 2) }), I);
  out += fill(pen([[nl + 1, 150], [nl, 166], [nl - 4, 181]], 1.3) + pen([[146, 122], [nr + 4, 140], [nr, 162], [nr + 4, 180]], 1.5) + (lo ? '' : pen([[nr - 7, 160], [nr - 17, 176], [104, 190]], 1.1, TAPER)), I);

  // Shoulders. Each half of the coat is ruled along its own fall.
  const coat = [[nl - 5, 181 + sh * 0.6, 1], [58 + sh, 190 + sh * 0.6], [30 + sh * 2, 200 + sh], [14 + sh * 2, 216 + sh], [4, 244, 1], [196, 244, 1], [188 - sh * 2, 214 + sh], [172 - sh * 2, 198 + sh], [152 - sh, 187 + sh * 0.6], [nr + 5, 178 + sh * 0.6, 1]];
  const cloth = (shape, base, extra = () => 0, angL = 62, angR = -62) => {
    const cid = uid('pc'), t = (x, y) => clamp(base + 0.3 * ease(-60, 70, (x - 100) * lx) - 0.24 * bump(x, y, lx > 0 ? 48 : 152, 200, 26, 10) + extra(x, y), 0.05, 0.94);
    const split = 97;
    return `<clipPath id="${cid}"><path d="${shape}"/></clipPath>${fill(shape, P_PAPER)}<g clip-path="url(#${cid})">${fill(engrave({ box: [2, 168, split, 236], gap: g, angle: angL, tone: t, warp: (x, y) => 2.4 * Math.sin(y / 17) }), I)}${fill(engrave({ box: [split, 168, 198, 236], gap: g, angle: angR, tone: t, warp: (x, y) => 2.4 * Math.sin(y / 17) }), I)}</g>${line(shape, I, lo ? 1.8 : 1.1)}`;
  };
  const dark = r.range(0.5, 0.72), shirtShade = (pts) => fill(polyPath(pts, true), '#fff9f3') + line(polyPath(pts, true), I, lo ? 1.6 : 0.95);
  if (collar === 'turtleneck') {
    out += cloth(bez(coat, true), dark * 0.85);
    const tube = [[nl - 3, 158, 1], [100, 172], [nr + 5, 154, 1], [nr + 9, 172], [nr + 9, 188, 1], [106, 203], [nl - 9, 190, 1], [nl - 7, 174]];
    const tp = polyPath(curve(tube, true, 6), true), rib = [];
    for (let i = 0; i <= (lo ? 7 : 17); i++) { const t = i / (lo ? 7 : 17), x0 = lerp(nl - 2, nr + 4, t), b = Math.sin(Math.PI * t); rib.push(pen([[x0, 156 + 14 * b - t * 3], [x0 + (t - 0.5) * 6, 174 + 14 * b], [x0 + (t - 0.5) * 10, 189 + 13 * b]], (lo ? 5 : 2.5) * clamp(0.35 + 0.65 * ease(0, 1, lx > 0 ? t : 1 - t)), SWELL, 3)); }
    out += fill(tp, P_PAPER) + fill(rib.join(''), I) + line(tp, I, lo ? 1.8 : 1.2);
    return out;
  }
  if (collar === 'scarf') {
    out += cloth(bez(coat, true), dark);
    const wrap = curve([[nl - 9, 172, 1], [nl + 10, 184], [106, 186], [nr + 8, 166, 1], [nr + 20, 180], [nr + 14, 200], [108, 214], [nl - 10, 206], [nl - 20, 188]], true, 6), tail = curve([[92, 204, 1], [116, 204, 1], [128, 224], [132, 244, 1], [92, 244, 1], [90, 224]], true, 5), sid = uid('ps');
    const soft1 = (x, y) => clamp(0.2 + 0.4 * ease(-40, 50, (x - 100) * lx) + 0.34 * Math.sin((y - x * 0.14 + 5 * Math.sin(x / 15)) / 3.4) ** 2 - 0.1, 0, 0.85);
    out += fill(polyPath(tail, true), P_PAPER) + fill(engrave({ box: boxOf(tail), gap: g, angle: 84, tone: (x, y) => (y < 208 ? 0.75 : 0.25 + 0.35 * Math.sin(x / 3.4) ** 2) }), I, ` clip-path="url(#${id})"`) + line(polyPath(tail, true), I, 1.1);
    out += `<clipPath id="${id}"><path d="${polyPath(tail, true)}"/></clipPath><clipPath id="${sid}"><path d="${polyPath(wrap, true)}"/></clipPath>${fill(polyPath(wrap, true), P_PAPER)}<g clip-path="url(#${sid})">${fill(engrave({ box: boxOf(wrap), gap: g, angle: 0, tone: soft1, warp: (x) => 9 * Math.cos((x - 104) / 26) - 9 }), I)}</g>${line(polyPath(wrap, true), I, lo ? 1.8 : 1.2)}`;
    out += fill(pen([[nl - 14, 184], [98, 200], [nr + 14, 178]], 2) + pen([[nl - 12, 194], [94, 208], [nr + 6, 194]], 1.5), I);
    return out;
  }
  if (collar === 'pearls') {
    const neckline = r.next() < 0.5 ? [[nl - 6, 186, 1], [88, 214], [104, 220], [nr + 6, 184, 1]] : [[nl - 8, 186, 1], [82, 208], [100, 232, 1], [122, 206], [nr + 7, 184, 1]];
    const suit = [neckline[0], ...coat.slice(1, -1), ...neckline.slice(1).reverse()];
    out += cloth(bez(suit, true), dark * 0.9);
    const str = (y0, dip, n, q) => { const c = curve([[nl - 5, y0], [92, y0 + dip * 0.86], [106, y0 + dip], [nr + 5, y0 - 3]], false, 12); let s = '', acc = 0; const total = c.reduce((a, p, i) => (i ? a + Math.hypot(p[0] - c[i - 1][0], p[1] - c[i - 1][1]) : 0), 0), gap2 = total / n; for (let i = 1; i < c.length; i++) { acc += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]); if (acc >= gap2) { acc -= gap2; s += `<circle cx="${num(c[i][0])}" cy="${num(c[i][1])}" r="${num(q)}" fill="#fffaf4" stroke="${I}" stroke-width="${lo ? 1.2 : 0.9}"/>` + (lo ? '' : fill(pen([[c[i][0] + q * 0.6 * lx, c[i][1] - q * 0.2], [c[i][0] + q * 0.35 * lx, c[i][1] + q * 0.5], [c[i][0] - q * 0.3 * lx, c[i][1] + q * 0.6]], q * 0.5), I)); } } return s; };
    out += str(178, 20, lo ? 9 : 15, lo ? 4 : 2.9);
    if (!lo) out += str(181, 28, 18, 2.9);
    return out;
  }
  // Shirt, then jacket opening, then neckwear.
  const open = collar === 'open', v = open ? 236 : 240;
  if (!open) out += shirtShade([[nl - 6, 178], [98, 200], [nr + 6, 175], [124, v], [84, v]]);
  else out += shirtShade([[nl - 8, 180], [nl - 1, 196], [96, 232], [92, v], [70, v]]) + shirtShade([[nr + 8, 178], [nr - 2, 194], [97, 232], [104, v], [130, v]]);
  const lap = [[nl - 8, 179, 1], ...coat.slice(1, -1), [nr + 8, 176, 1], [nr - 6, 204], [103, 244, 1], [92, 244, 1], [nl - 7, 206]];
  const pin = S.stripe === 0 ? 1 : 0;
  out += cloth(bez(lap, true), dark);
  if (pin && !lo) { // chalk stripe
    let s = '';
    for (let i = -7; i < 14; i++) { const x = 96 + (i < 0 ? i : i + 1) * 9; s += `M${x} 170L${num(x + (x < 97 ? -13 : 13))} 240`; }
    const cid = uid('pc');
    out += `<clipPath id="${cid}"><path d="${bez(lap, true)}"/></clipPath><g clip-path="url(#${cid})">${line(s, P_PAPER, 0.9)}</g>`;
  }
  // Lapels: notch each side, lit along the roll.
  const lapel = (pts) => { const p = polyPath(pts, true), cid = uid('pl'); return `<clipPath id="${cid}"><path d="${p}"/></clipPath>${fill(p, P_PAPER)}<g clip-path="url(#${cid})">${fill(engrave({ box: boxOf(pts), gap: g, angle: pts[0][0] < 97 ? -52 : 52, tone: (x) => clamp(dark + 0.04 + 0.26 * ease(-40, 50, (x - 98) * lx), 0, 0.93) }), I)}</g>${line(p, I, lo ? 1.7 : 1.1)}`; };
  out += lapel([[nl - 9, 180], [nl - 22, 199], [nl - 13, 203], [nl - 19, 209], [88, 243], [94, 243], [nl - 5, 205]]) + lapel([[nr + 9, 177], [nr + 21, 196], [nr + 12, 201], [nr + 17, 207], [106, 243], [101, 243], [nr - 8, 203]]);
  if (collar === 'tie') {
    const blade = [[95, 203], [103, 202], [109, 236], [101, 246], [90, 236]], knot = curve([[91, 191, 1], [106, 189, 1], [104.5, 203, 1], [94.5, 204, 1]], true, 3), cid = uid('pt'), kind = r.int(0, 2);
    const tie = kind === 0 ? engrave({ box: [84, 186, 114, 240], gap: lo ? 7 : 4.6, angle: 38, tone: () => 0.62 }) : engrave({ box: [84, 186, 114, 240], gap: g, angle: kind === 1 ? 38 : -30, tone: (x) => clamp(0.55 + 0.03 * (x - 98) * lx, 0.3, 0.92) });
    out += `<clipPath id="${cid}"><path d="${polyPath(blade, true)}${polyPath(knot, true)}"/></clipPath>${fill(polyPath(blade, true), P_PAPER)}${fill(polyPath(knot, true), P_PAPER)}<g clip-path="url(#${cid})">${fill(tie, I)}</g>${line(polyPath(blade, true), I, 1)}${line(polyPath(knot, true), I, lo ? 1.6 : 1.1)}`;
  }
  // Collar points sit over the knot.
  if (!open) out += shirtShade([[nl - 5, 170], [nl - 8, 181], [nl + 2, 201], [95, 190], [nl + 4, 180]]) + shirtShade([[nr + 5, 166], [nr + 9, 178], [nr - 14, 203], [101, 190], [nr - 10, 181]]);
  else out += shirtShade([[nl - 5, 172], [nl - 11, 182], [nl - 3, 207], [nl + 6, 196], [nl - 1, 184]]) + shirtShade([[nr + 5, 168], [nr + 12, 180], [nr + 2, 206], [nr - 9, 194], [nr + 1, 182]]);
  if (collar === 'bow') {
    const wing = (s) => curve([[98, 192, 1], [98 + s * 9, 185], [98 + s * 19, 183, 1], [98 + s * 20, 193], [98 + s * 18, 204, 1], [98 + s * 9, 200], [98, 196, 1]], true, 4), kn = curve([[94, 189], [102, 188.5], [103, 194], [102, 199.5], [94, 200], [93, 194]], true, 4);
    for (const s of [-1, 1]) { const cid = uid('pb'), w = wing(s); out += `<clipPath id="${cid}"><path d="${polyPath(w, true)}"/></clipPath>${fill(polyPath(w, true), P_PAPER)}<g clip-path="url(#${cid})">${fill(engrave({ box: boxOf(w, 1), gap: g, angle: s * 12, tone: (x) => clamp(0.86 - 0.02 * Math.abs(x - 98) + 0.12 * s * lx, 0.3, 0.95) }), I)}</g>${line(polyPath(w, true), I, 1.1)}`; }
    out += fill(polyPath(kn, true), P_PAPER) + fill(engrave({ box: boxOf(kn, -0.6), gap: g * 0.9, angle: 80, tone: () => 0.6 }), I) + line(polyPath(kn, true), I, 1.2);
  }
  return out;
}

function drawHat(S, M, gap, lo) {
  const I = P_INK, lx = M.lx;
  const crown = curve([[64, 72, 1], [65, 52], [73, 30], [88, 22], [103, 27], [120, 20], [138, 27], [148, 50], [152, 70, 1], [108, 80]], true, 6);
  const brim = curve([[38, 82], [50, 74], [72, 71], [108, 77], [146, 69], [166, 66], [177, 72], [164, 82], [134, 88], [98, 90], [62, 89], [44, 88]], true, 6);
  const band = curve([[64.4, 58, 1], [106, 68], [150, 56, 1], [152, 71, 1], [108, 81], [64, 73, 1]], true, 6);
  const part = (pts, tone, ang, warp) => { const cid = uid('pf'), p = polyPath(pts, true); return `<clipPath id="${cid}"><path d="${p}"/></clipPath>${fill(p, P_PAPER)}<g clip-path="url(#${cid})">${fill(engrave({ box: boxOf(pts), gap, angle: ang, tone, warp }), I)}</g>${line(p, I, lo ? 1.9 : 1.2)}`; };
  return part(crown, (x, y) => clamp(0.42 + 0.42 * ease(-34, 44, (x - 104) * lx) + 0.3 * bump(x, y, 103, 32, 7, 16) - 0.3 * bump(x, y, lx > 0 ? 80 : 128, 40, 9, 16), 0.05, 0.93), 78, (x, y) => 5 * Math.sin((y - 20) / 18))
    + part(band, () => 0.93, 4) + part(brim, (x, y) => clamp(0.3 + 0.5 * ease(-50, 62, (x - 104) * lx) + 0.35 * ease(80, 90, y + (x - 104) ** 2 * 0.0012), 0.05, 0.92), 3, (x) => 6 * Math.cos((x - 104) / 36));
}

function drawGlasses(S, M, k, lo) {
  const { ey, fx, nx, lx } = M, I = P_INK, w = lo ? 2.8 : 1.9, y = ey + 1.2;
  const rim = (cx, rx, ry) => {
    if (S.lens === 'round') return curve([[cx - rx, y], [cx, y - ry], [cx + rx, y], [cx, y + ry]].map(([a, b]) => [a, b]), true, 8);
    if (S.lens === 'square') return curve([[cx - rx, y - ry * 0.7], [cx - rx * 0.7, y - ry * 0.92], [cx + rx * 0.75, y - ry * 0.96], [cx + rx, y - ry * 0.66], [cx + rx * 0.92, y + ry * 0.5], [cx + rx * 0.6, y + ry * 0.92], [cx - rx * 0.6, y + ry * 0.92], [cx - rx * 0.92, y + ry * 0.5]], true, 5);
    return curve([[cx - rx, y + 1.5, 1], [cx, y + 0.6], [cx + rx, y + 1.5, 1], [cx + rx * 0.8, y + ry], [cx, y + ry * 1.2], [cx - rx * 0.8, y + ry]], true, 6);
  };
  const f = rim(fx - 0.6, 11.4, 10.6), n = rim(nx + 0.4, 13.6, 11.4), by = S.lens === 'half' ? y + 2 : y - 2;
  let out = '';
  if (!lo && S.lens !== 'half') for (const q of [f, n]) { const b = boxOf(q), cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2; out += line(`M${num(cx - 7 * lx)} ${num(cy + 3)}l${num(6 * lx)}-9M${num(cx - 3.6 * lx)} ${num(cy + 4.4)}l${num(5 * lx)}-7.5`, '#fff', 1.5, ' opacity=".8"'); }
  out += line(polyPath(f, true) + polyPath(n, true), I, w) + fill(pen([[fx + 10.4, by], [96, by - 3], [nx - 12.8, by]], w * 1.3, () => 1) + pen([[nx + 13.6, by - 1], [135, ey - 2.4], [145, ey - 3]], w * 1.2, () => 1), I);
  return out;
}

/**
 * A banknote bust in an oval frame.
 * look: { hair, hairTone, glasses, beard, jaw, age, collar, hat }, plus an optional boolean `fem`
 * that overrides the soft/strong bone structure otherwise inferred from hair and collar.
 * opts: size (height in px, default 120; width is size * 5/6), seed (vary the face), title, frame.
 */
export const portrait = memo((look = {}, opts = {}) => {
  const size = Number(opts.size) || 120, S = sitter(look || {}, opts.seed), lx = S.flip ? -1 : 1;
  const lo = size < 72, px = 240 / size, gap = lo ? clamp(px * 1.25, 3.4, 7.5) : clamp(px * 1.42, 1.9, 3.2), k = lo ? clamp(px / 3.4, 1.15, 1.7) : clamp(px / 1.5, 1, 1.25);
  const M = sculpt(S, lx);
  M.lx = lx;
  const id = uid('pt'), fid = uid('pf'), I = P_INK, hat = S.hat === 'fedora';
  const oval = (g) => `M${num(100 - 92 + g)} 120a${num(92 - g)} ${num(112 - g)} 0 1 0 ${num(2 * (92 - g))} 0a${num(92 - g)} ${num(112 - g)} 0 1 0 ${num(-2 * (92 - g))} 0z`;

  // Ground: ruled plate colour, heavier behind the lit side so the face is cut out both ways.
  let body = fill(oval(0), P_PAPER);
  const ground = engrave({ box: [8, 8, 192, 232], gap: gap * 1.25, step: 4.5, tol: 0.2, tone: (x, y) => clamp(0.5 - 0.26 * ease(-70, 80, (x - 100) * lx) - 0.12 * ease(150, 60, y)) * (((x - 100) / 90) ** 2 + ((y - 120) / 110) ** 2 < 1 ? 1 : 0), warp: (x) => 3 * Math.sin(x / S.bgTurn) });
  body += fill(ground, S.plate, ' opacity=".62"');

  const hair = drawHair(S, M, gap, lo), face = drawFace(S, M, k, gap, lo);
  // Skin.
  const facePath = polyPath(M.outline, true);
  const tone = (x, y) => {
    if (x < M.left(y) || x > M.right(y)) return 0;
    const l = M.light(x, y), shade = hat ? 0.55 * (1 - ease(92, 101, y)) : 0.2 * (1 - ease(68, 80, y)) * (S.hair === 'bald' ? 0 : 1);
    return clamp((0.785 - l) / (S.soft ? 0.98 : 0.92) - 0.16 * bump(x, y, 90, M.chinY - 9, 13, 8) + M.cast(x, y) + shade - (S.soft ? 0.07 : 0), 0, 0.93);
  };
  const wrap = (x, y) => { // latitude lines of the egg, dented by whatever sits on it
    const a = M.left(y), b = M.right(y), q = clamp((2 * x - a - b) / (b - a), -1, 1), z = M.H(x, y);
    return 11 * (1 - q * q) * ((y - 104) / 64) + (z - 42) * 0.13;
  };
  const box = [54, 26, 164, M.chinY + 14];
  let skin = engrave({ box, gap, tone, warp: wrap, step: lo ? 4 : 2.4 });
  if (!lo) skin += engrave({ box, gap: gap * 1.1, angle: 56, tone: (x, y) => { const t = tone(x, y); return t > 0.6 ? (t - 0.56) * 1.1 : 0; }, step: 2.6 });
  // Ear, near side only.
  const w = S.wide / 2, ear = curve([[142 + w, 104], [147 + w, 98.5], [153 + w, 101], [154 + w, 109], [150.5 + w, 118], [147 + w, 126], [143 + w, 126]], true, 5);
  const earArt = fill(polyPath(ear, true), P_PAPER) + fill(engrave({ box: boxOf(ear), gap, tone: (x, y) => clamp(0.34 + 0.24 * lx + 0.3 * bump(x, y, 147 + w, 112, 3, 7)) }), I) + line(polyPath(ear, true), I, lo ? 1.8 : 1.1) + (lo ? '' : fill(pen([[145 + w, 106], [149 + w, 103], [150.6 + w, 108], [147.4 + w, 114], [146 + w, 120]], 1.2) + pen([[144.6 + w, 110], [147 + w, 112], [145.4 + w, 116]], 1.4), I));
  const covered = S.hair === 'bob' || S.hair === 'long' || S.hair === 'curly';

  let fig = (hat ? '' : hair.back) + drawClothes(S, M, gap, lo);
  if (hat && covered) fig = hair.back + fig;
  fig += fill(facePath, P_PAPER) + `<clipPath id="${fid}"><path d="${facePath}"/></clipPath><g clip-path="url(#${fid})">${fill(skin, I)}</g>`;
  if (S.hair === 'bald') fig += line(bez([[M.left(80), 80], [68 - w, 64], [80, 48], [101, 42.6], [126, 46.5], [146 + w, 62], [151.5 + w, 80], [151 + w, 89]]), I, lo ? 2 : 1.3);
  fig += drawBeard(S, M, gap, lo) + face.eyes + fill(face.ink, I);
  const drop = S.soft && !lo ? `<circle cx="${num(147 + w)}" cy="130" r="3" fill="#fffaf4" stroke="${I}" stroke-width="1"/>` : '';
  let top = hair.front;
  if (hat) { const cid = uid('pn'); top = `<clipPath id="${cid}"><path d="M30 74L108 82 180 70V240H30z"/></clipPath><g clip-path="url(#${cid})">${hair.front}</g>`; }
  const glasses = S.glasses ? drawGlasses(S, M, k, lo) : '';
  fig += covered ? glasses + top : top + glasses;
  if (!covered) fig += earArt + drop;
  if (hat) fig += drawHat(S, M, gap, lo);

  body += `<clipPath id="${id}"><path d="${oval(3)}"/></clipPath><g clip-path="url(#${id})"><g${S.flip ? ' transform="translate(200 0) scale(-1 1)"' : ''}>${fig}</g></g>`;
  if (opts.frame !== false) {
    body += line(oval(1.6), S.plate, lo ? 5 : 3.4);
    if (!lo) {
      const rope = (ph) => { const p = []; for (let i = 0; i <= 280; i++) { const t = (TAU * i) / 280, q = 5.4 + 1.9 * Math.sin(70 * t + ph); p.push([100 + (92 - q) * Math.cos(t), 120 + (112 - q) * Math.sin(t)]); } return polyPath(p, true); };
      body += line(oval(5.6), P_PAPER, 5.4) + line(rope(0) + rope(Math.PI), S.plate, 0.8) + line(oval(8.6), S.plate, 1.1);
    }
  }
  return `${svgOpen(200, 240, (size * 5) / 6, size, 'art-portrait', opts.title)}${body}</svg>`;
}, 120);
