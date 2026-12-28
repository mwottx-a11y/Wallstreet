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
  const rv = Math.abs(hw * s) + Math.abs(hh * c), ask = step || Math.max(1.6, gap * 1.2);
  let d = '';
  for (let v = -rv + gap * phase; v < rv; v += gap) {
    // Where this line enters and leaves the box.
    let u0 = -1e9, u1 = 1e9;
    if (Math.abs(c) > 1e-6) { const p = (-hw + v * s) / c, q = (hw + v * s) / c; u0 = Math.min(p, q); u1 = Math.max(p, q); }
    if (Math.abs(s) > 1e-6) { const p = (-hh - v * c) / s, q = (hh - v * c) / s; u0 = Math.max(u0, Math.min(p, q)); u1 = Math.min(u1, Math.max(p, q)); }
    if (u1 - u0 < 0.5) continue;
    const st = (u1 - u0) / Math.max(1, Math.round((u1 - u0) / ask));
    let run = [];
    const flush = (end) => {
      if (run.length > 1) { // taper where the tone runs out, but not where the box does
        if (run[0][3] > u0) run[0][2] *= 0.4;
        if (!end) run[run.length - 1][2] *= 0.4;
        d += ribbon(thin(run, tol));
      }
      run = [];
    };
    for (let u = u0; u <= u1 + st * 0.01; u += st) {
      let x = cx + u * c - v * s, y = cy + u * s + v * c;
      if (warp) { const k = warp(x, y); x -= s * k; y += c * k; }
      const t = tone(x, y), w = t > 0 ? Math.min(t * fat, 1) * gap : 0;
      if (w < min) flush(); else run.push([x, y, w, u]);
    }
    flush(true);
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
  const eye = (cx, w0, inner) => {
    const w = w0 * (lo ? 1.14 : 1), o = 5.1 * S.lid * (1 - age * 0.16) * (lo ? 1.3 : 1), d = S.droop, a = [cx - w, ey + (inner < 0 ? 1.6 : 0.6 + d)], b = [cx + w, ey + (inner > 0 ? 1.6 : 0.6 + d)];
    const up = [a, [cx - w * 0.42, ey - o * 0.86], [cx + w * 0.34, ey - o * 0.92], b], low = [b, [cx + w * 0.4, ey + 3.5], [cx - w * 0.4, ey + 3.6], a];
    const id = uid('pe'), shape = polyPath([...curve(up, false, 4), ...curve(low, false, 4)], true), ix = cx + 1.1, ir = lo ? 5 : 4.3, iy = ey - 0.7;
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
    ink += pen(pts, w * (lo ? 1.2 : 1), (t) => 0.3 + 0.7 * Math.sin(Math.PI * clamp(0.12 + t * 0.8)) ** 0.7);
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
    const deep = soft ? 0.24 : 0, rouge = (pts, t) => { const q = uid('pm'), d = polyPath(pts, true); if (lo) return fill(d, pts === lipU && soft ? I : P_PAPER); return `<clipPath id="${q}"><path d="${d}"/></clipPath>${fill(d, P_PAPER)}<g clip-path="url(#${q})">${fill(engrave({ box: boxOf(pts, 1), gap: gap * 0.56, angle: 90, step: 1.2, tone: (x, y) => clamp(t + 0.014 * (x - 92) * M.lx - (pts === lipL ? 0.5 * bump(x, y, 90 + (M.lx < 0 ? 8 : 0), my + 2.6 * full, 5, 1.6) : 0), 0.08, 0.9), warp: (x, y) => 0.05 * (x - 92) * (y - my) }), I)}</g>`; };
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
  const cy = M.chinY, jawline = (x) => cy + 2 - Math.max(0, x - 98) * 0.55 - Math.max(0, 90 - x) * 0.7;
  const neckTone = (x, y) => clamp(0.12 + 0.62 * ease(-12, 30, (x - (nl + nr) / 2) * lx) + 0.75 * (1 - ease(2, 17 + (x - 90) * 0.12 * lx, y - jawline(x))) - 0.1 * bump(x, y, (nl + nr) / 2 - 8 * lx, 190, 9, 20), 0, 0.92);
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
  out += cloth(bez(lap, true), dark);
  if (S.stripe === 0 && !lo) { // chalk stripe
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
    out += inked(kn, { base: P_PAPER, ink: I, gap: g * 0.9, angle: 80, tone: 0.6, edge: 1.2 });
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

/** Head and shoulders on a 200 x 244 field, no ground or frame. Scenes borrow this for their cast. */
function figure(look, seed, size) {
  const S = sitter(look || {}, seed), lx = S.flip ? -1 : 1;
  const lo = size < 72, px = 240 / size, gap = lo ? clamp(px * 1.02, 3.2, 6) : clamp(px * 1.42, 1.9, 3.2), k = lo ? clamp(px / 3.4, 1.15, 1.7) : clamp(px / 1.5, 1, 1.25);
  const M = sculpt(S, lx);
  M.lx = lx;
  const fid = uid('pf'), I = P_INK, hat = S.hat === 'fedora';
  const hair = drawHair(S, M, gap, lo), face = drawFace(S, M, k, gap, lo);
  // Skin.
  const facePath = polyPath(M.outline, true);
  const tone = (x, y) => {
    if (x < M.left(y) || x > M.right(y)) return 0;
    const l = M.light(x, y), shade = hat ? 0.55 * (1 - ease(92, 101, y)) : 0.2 * (1 - ease(68, 80, y)) * (S.hair === 'bald' ? 0 : 1);
    return clamp((0.785 - l) / (S.soft ? 0.98 : 0.92) - 0.16 * bump(x, y, 90, M.chinY - 9, 13, 8) - (lo ? 0.06 : 0) + M.cast(x, y) + shade - (S.soft ? 0.07 : 0), 0, 0.93);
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
  const earArt = inked(ear, { base: P_PAPER, ink: I, gap, tone: (x, y) => clamp(0.34 + 0.24 * lx + 0.3 * bump(x, y, 147 + w, 112, 3, 7)), edge: lo ? 1.8 : 1.1 }) + (lo ? '' : fill(pen([[145 + w, 106], [149 + w, 103], [150.6 + w, 108], [147.4 + w, 114], [146 + w, 120]], 1.2) + pen([[144.6 + w, 110], [147 + w, 112], [145.4 + w, 116]], 1.4), I));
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

  return { art: `<g${S.flip ? ' transform="translate(200 0) scale(-1 1)"' : ''}>${fig}</g>`, S, gap, lo, lx };
}

/**
 * A banknote bust in an oval frame.
 * look: { hair, hairTone, glasses, beard, jaw, age, collar, hat }, plus an optional boolean `fem`
 * that overrides the soft/strong bone structure otherwise inferred from hair and collar.
 * opts: size (height in px, default 120; width is size * 5/6), seed (vary the face), title, frame.
 */
export const portrait = memo((look = {}, opts = {}) => {
  const size = Number(opts.size) || 120, { art, S, gap, lo, lx } = figure(look, opts.seed, size), id = uid('pt');
  const oval = (g) => `M${num(100 - 92 + g)} 120a${num(92 - g)} ${num(112 - g)} 0 1 0 ${num(2 * (92 - g))} 0a${num(92 - g)} ${num(112 - g)} 0 1 0 ${num(-2 * (92 - g))} 0z`;

  // Ground: ruled plate colour, heavier behind the lit side so the face is cut out both ways.
  let body = fill(oval(0), P_PAPER);
  const ground = engrave({ box: [8, 8, 192, 232], gap: gap * 1.25, step: 4.5, tol: 0.2, tone: (x, y) => clamp(0.5 - 0.26 * ease(-70, 80, (x - 100) * lx) - 0.12 * ease(150, 60, y)) * (((x - 100) / 90) ** 2 + ((y - 120) / 110) ** 2 < 1 ? 1 : 0), warp: (x) => 3 * Math.sin(x / S.bgTurn) });
  body += fill(ground, S.plate, ' opacity=".62"');

  body += `<clipPath id="${id}"><path d="${oval(3)}"/></clipPath><g clip-path="url(#${id})">${art}</g>`;
  if (opts.frame !== false) {
    body += line(oval(1.6), S.plate, lo ? 5 : 3.4);
    if (!lo) {
      const rope = (ph) => { const p = []; for (let i = 0; i <= 280; i++) { const t = (TAU * i) / 280, q = 5.4 + 1.9 * Math.sin(70 * t + ph); p.push([100 + (92 - q) * Math.cos(t), 120 + (112 - q) * Math.sin(t)]); } return polyPath(p, true); };
      body += line(oval(5.6), P_PAPER, 5.4) + line(rope(0) + rope(Math.PI), S.plate, 0.8) + line(oval(8.6), S.plate, 1.1);
    }
  }
  return `${svgOpen(200, 240, (size * 5) / 6, size, 'art-portrait', opts.title)}${body}</svg>`;
}, 120);

// ---- Scene toolkit --------------------------------------------------------------------------

const C = { ink: '#24151a', paper: '#fdeee3', salmon: '#f3c3af', rose: '#e09c86', teal: '#0b3a3d', sea: '#3d7c7b', mist: '#a9c4bb', crimson: '#a3173a', wine: '#5e1128', ochre: '#c08a2e' };

const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const disc = (x, y, rx, ry = rx, n = 28) => Array.from({ length: n }, (_, i) => [x + rx * Math.cos((TAU * i) / n), y + ry * Math.sin((TAU * i) / n)]);

/** One engraved shape: ground colour, clipped tone lines, contour. `tone` may be a number. */
function inked(pts, { base = C.paper, ink = C.ink, tone = 0.3, angle = 0, gap = 3.2, warp, step, edge = 1.1, edgeInk, extra = '' } = {}) {
  const d = polyPath(pts, true), id = uid('sc'), t = typeof tone === 'function' ? tone : () => tone;
  const lines = tone === 0 ? '' : engrave({ box: boxOf(pts, 1), gap, angle, tone: t, warp, step: step || (typeof tone === 'function' ? undefined : 24), tol: 0.2 });
  return fill(d, base) + (lines || extra ? `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">${lines ? fill(lines, ink) : ''}${extra}</g>` : '') + (edge ? line(d, edgeInk || ink, edge) : '');
}

/** Cushion-shaded silhouette in white-line engraving: dark ground, light cut out of it. */
function carved(pts, { base = C.teal, cut = C.salmon, R = 40, gap = 4, angle = 0, gain = 1, floor = 0.34, warp, lx = 1, dent = () => 0, edge = 0, edgeInk } = {}) {
  const f = relief(pts, R, [LIGHT[0] * lx, LIGHT[1], LIGHT[2]]);
  return inked(pts, { base, ink: cut, gap, angle, warp, edge, edgeInk, step: gap * 1.1, tone: (x, y) => { const l = f(x, y); return l < 0 ? 0 : clamp(((l - floor) / (1 - floor)) ** 1.25 * gain - dent(x, y), 0, 0.88); } });
}

const windows = (x, y, w, h, nx, ny, ww = 0.5, wh = 0.55) => {
  let d = '';
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) d += `M${num(x + (w * (i + 0.5 - ww / 2)) / nx)} ${num(y + (h * (j + 0.5 - wh / 2)) / ny)}h${num((w * ww) / nx)}v${num((h * wh) / ny)}h${num((-w * ww) / nx)}z`;
  return d;
};

/** Skyline tower: lit front, dark return wall on the right, and a hat. */
function tower(x, top, w, base, style, { front, side, ink, lights, gap = 4, depth = 0.24, pane = 13 }) {
  const s = w * depth, f = w - s;
  let o = '';
  const block = (bx, by, bw, bh, k) => {
    const q = bw * depth, nx = Math.max(2, Math.round(bw / pane)), ny = Math.max(1, Math.round((bh * 0.78) / pane));
    o += fill(polyPath(rect(bx, by, bw - q, bh), true), front) + fill(polyPath(rect(bx + bw - q, by, q, bh), true), side);
    o += fill(windows(bx + bw * 0.05, by + 5, (bw - q) * 0.92, bh - 5, nx, ny, 0.46, k), lights) + line(`M${num(bx + bw - q)} ${num(by)}V${num(by + bh)}M${num(bx)} ${num(by)}H${num(bx + bw)}`, ink, 1);
  };
  if (style === 'deco') {
    const u = Math.min(1, (base - top) / 210);
    block(x + w * 0.32, top + 26 * u, w * 0.36, 40 * u, 0.6);
    o += fill(polyPath([[x + w * 0.5, top - 34 * u], [x + w * 0.53, top + 26 * u], [x + w * 0.47, top + 26 * u]], true), side) + fill(polyPath([[x + w * 0.4, top + 26 * u], [x + w * 0.5, top], [x + w * 0.6, top + 26 * u]], true), front) + fill(polyPath([[x + w * 0.5, top], [x + w * 0.6, top + 26 * u], [x + w * 0.52, top + 26 * u]], true), side);
    block(x + w * 0.16, top + 62 * u, w * 0.68, 60 * u, 0.6);
    block(x, top + 116 * u, w, base - top - 116 * u, 0.6);
  } else if (style === 'pyramid') {
    o += fill(polyPath([[x, top + w * 0.7], [x + w * 0.46, top], [x + f, top + w * 0.7]], true), front) + fill(polyPath([[x + w * 0.46, top], [x + w, top + w * 0.7], [x + f, top + w * 0.7]], true), side);
    block(x, top + w * 0.7, w, base - top - w * 0.7, 0.55);
  } else if (style === 'dome') {
    const dome = curve([[x + w * 0.08, top + w * 0.46, 1], [x + w * 0.16, top + w * 0.16], [x + w * 0.5, top], [x + w * 0.84, top + w * 0.16], [x + w * 0.92, top + w * 0.46, 1]], false, 6);
    o += line(`M${num(x + w / 2)} ${num(top)}v-22`, side, 3) + inked(dome, { base: front, ink: side, tone: (a) => clamp((a - x - w * 0.35) / w, 0, 0.8), angle: 90, gap, edge: 0 });
    block(x, top + w * 0.46, w, base - top - w * 0.46, 0.55);
  } else {
    block(x, top, w, base - top, 0.55);
    if (style === 'tank') o += fill(polyPath(rect(x + w * 0.2, top - 20, w * 0.22, 14), true), side) + fill(polyPath([[x + w * 0.17, top - 20], [x + w * 0.31, top - 30], [x + w * 0.45, top - 20]], true), side) + line(`M${num(x + w * 0.23)} ${num(top)}v-7M${num(x + w * 0.39)} ${num(top)}v-7`, side, 2);
  }
  return o;
}

/** The exchange: podium, columns, entablature, pediment. (cx, base) is the middle of the bottom step. */
function temple(cx, base, W, H, { stone = C.paper, ink = C.teal, dark = C.teal, cols = 6, gap = 3.4, sign = '' } = {}) {
  const u = H / 240, x0 = cx - W / 2, stepH = 9 * u, colTop = base - 150 * u, colBase = base - 3 * stepH, ent = colTop - 26 * u, apex = ent - 50 * u, inX = W * 0.05;
  let o = '';
  o += inked(rect(x0 + inX, colTop - 2, W - 2 * inX, colBase - colTop + 2), { base: dark, ink: stone, tone: 0.1, gap: gap * 1.4, edge: 0 });
  // Doors in the gloom.
  o += fill(polyPath(rect(cx - W * 0.055, colBase - 74 * u, W * 0.11, 74 * u), true), C.wine) + line(`M${num(cx)} ${num(colBase - 74 * u)}V${num(colBase)}`, C.salmon, 1);
  const pitch = (W - 2 * inX) / cols, cw = pitch * 0.5;
  for (let i = 0; i < cols; i++) {
    const c = x0 + inX + pitch * (i + 0.5), sh = curve([[c - cw * 0.46, colTop + 10 * u, 1], [c - cw * 0.53, lerp(colTop, colBase, 0.55)], [c - cw * 0.56, colBase - 6 * u, 1], [c + cw * 0.56, colBase - 6 * u, 1], [c + cw * 0.53, lerp(colTop, colBase, 0.55)], [c + cw * 0.46, colTop + 10 * u, 1]], true, 4);
    o += inked(sh, { base: stone, ink, angle: 90, gap: cw / 6, step: 12, tone: (x) => clamp(0.12 + 0.85 * ease(-0.25, 0.6, (x - c) / cw), 0, 0.9), edge: 1 });
    o += fill(polyPath([[c - cw * 0.75, colTop], [c + cw * 0.75, colTop], [c + cw * 0.55, colTop + 10 * u], [c - cw * 0.55, colTop + 10 * u]], true), stone, ` stroke="${ink}"`) + fill(polyPath(rect(c - cw * 0.72, colBase - 6 * u, cw * 1.44, 6 * u), true), stone, ` stroke="${ink}"`);
  }
  for (let i = 0; i < 3; i++) o += inked(rect(x0 - i * 9 * u + 4 * u, colBase + i * stepH, W + (2 * i * 9 - 8) * u, stepH), { base: stone, ink, tone: (x) => 0.12 + 0.3 * ease(-W / 2, W / 2, x - cx), gap: stepH / 3, step: 30 });
  o += inked(rect(x0, ent, W, 26 * u), { base: stone, ink, tone: (x, y) => (y < ent + 5 * u ? 0.55 : 0.1), gap: gap * 0.8, step: 30 });
  let dent = '';
  for (let x = x0 + 5; x < x0 + W - 6; x += 9 * u) dent += `M${num(x)} ${num(ent + 20 * u)}h${num(4.5 * u)}v${num(5 * u)}h${num(-4.5 * u)}z`;
  o += fill(dent, ink);
  if (sign) o += `<text x="${num(cx)}" y="${num(ent + 17.5 * u)}" text-anchor="middle" font-family="${SERIF}" font-weight="700" font-size="${num(11.5 * u)}" letter-spacing="${num(4 * u)}" fill="${ink}">${esc(sign)}</text>`;
  const ov = 9 * u, ped = [[x0 - ov, ent], [cx, apex], [x0 + W + ov, ent]], tym = [[x0 + W * 0.09, ent - 5 * u], [cx, apex + 11 * u], [x0 + W * 0.91, ent - 5 * u]];
  o += inked(ped, { base: stone, ink, tone: (x) => (x > cx ? 0.35 : 0.06), gap: gap * 0.8 }) + inked(tym, { base: stone, ink, tone: (x, y) => 0.28 + 0.4 * ease(apex + 40 * u, apex, y), gap: gap * 0.8, step: 14 });
  o += `<circle cx="${num(cx)}" cy="${num(ent - 18 * u)}" r="${num(11 * u)}" fill="${stone}" stroke="${ink}" stroke-width="1.4"/>${line(ringAt(cx, ent - 18 * u, 8 * u), ink, 0.7)}`;
  return o;
}
const ringAt = (x, y, q) => closedCurve((t) => { const m = q * (0.72 + 0.28 * Math.cos(9 * t)); return [x + m * Math.sin(t), y - m * Math.cos(t)]; }, 18);

// ---- The principals. Both are drawn facing right in a 360 x 400 box; the table is at y = 392. --

const BULL = {
  head: [[196, 74], [212, 80], [228, 94], [244, 116], [262, 140], [282, 160], [299, 170], [311, 182], [313, 198], [304, 208], [300, 213], [299, 222], [288, 232], [268, 233], [246, 226], [226, 226], [206, 234], [186, 226], [172, 200], [164, 160], [160, 120], [172, 86]],
  neck: [[176, 78, 1], [160, 72], [134, 62], [98, 68], [62, 98], [36, 148], [26, 200], [40, 240, 1], [150, 290, 1], [206, 268], [214, 244], [204, 220], [196, 150]],
  horn: [[184, 92, 1], [168, 76], [160, 50], [170, 22], [196, 2], [232, -6, 1], [206, 16], [196, 38], [198, 60], [208, 80, 1], [198, 94]],
  farHorn: [[208, 82, 1], [210, 56], [226, 34], [262, 20, 1], [240, 44], [230, 66], [228, 92, 1]],
  ear: [[170, 100, 1], [148, 84], [118, 82], [92, 96, 1], [112, 112], [142, 120], [168, 116, 1]],
};
const BEAR = {
  head: [[150, 70], [176, 66], [202, 78], [220, 100], [232, 118], [252, 128], [276, 130], [294, 133], [302, 143], [300, 156], [290, 165], [285, 170], [284, 180], [272, 191], [250, 196], [228, 200], [208, 214], [184, 232], [150, 230], [116, 206], [98, 160], [106, 110], [124, 82]],
  neck: [[146, 74, 1], [112, 82], [78, 114], [52, 160], [36, 208], [44, 244, 1], [150, 292, 1], [196, 274], [212, 246], [214, 214], [196, 140]],
  ear: [[120, 104], [100, 88], [98, 62], [116, 44], [140, 46], [154, 62], [152, 86], [138, 100]],
};
const SUIT = {
  body: [[52, 226, 1], [10, 250], [-34, 282], [-60, 336], [-70, 430, 1], [262, 430, 1], [256, 372], [236, 320], [206, 276, 1], [150, 296], [96, 270]],
  shirt: [[196, 262, 1], [214, 276], [244, 330], [262, 430, 1], [206, 430, 1], [184, 340], [150, 288, 1]],
  collar: [[70, 220, 1], [120, 258], [170, 270], [216, 246, 1], [226, 266], [206, 296, 1], [160, 290], [104, 268], [56, 240, 1]],
  tie: [[204, 280, 1], [220, 276, 1], [226, 296, 1], [252, 350], [262, 430, 1], [226, 430, 1], [214, 350], [210, 300, 1]],
  lapel: [[92, 260, 1], [150, 290], [190, 330], [212, 430, 1], [176, 430, 1], [146, 366, 1], [118, 352, 1], [132, 340, 1]],
  arm: [[40, 300], [84, 292], [128, 322], [150, 360], [196, 368], [262, 366], [308, 366, 1], [312, 398, 1], [240, 408], [160, 410], [100, 402], [54, 372], [32, 330]],
  cuff: [[302, 363, 1], [326, 364, 1], [328, 399, 1], [306, 400, 1]],
};

function principal(kind, { dx, dy, k, flip, hue, cut, tieInk, gap }) {
  const lx = flip ? -1 : 1, bull = kind === 'bull', A = bull ? BULL : BEAR, S8 = (p, n = 7) => curve(p, true, n);
  const deep = bull ? '#072a2c' : '#430a1c', cloth = (pts, o) => carved(pts, { base: deep, cut, R: 46, gap: gap * 1.15, lx, floor: 0.45, gain: 0.62, ...o });
  const head = S8(A.head), skin = (pts, o) => carved(pts, { base: hue, cut, R: 52, gap, lx, floor: 0.3, gain: 0.95, edge: 1.6, edgeInk: deep, ...o });
  let o = '';
  if (bull) o += carved(S8(A.farHorn), { base: C.paper, cut: C.ink, R: 9, gap: gap * 0.8, angle: 20, lx: -lx, floor: 0.2, gain: 0.8, edge: 1.4, edgeInk: deep });
  o += skin(S8(A.neck), { R: 74, angle: bull ? -58 : -50, gain: 0.72, warp: (x, y) => 5 * Math.sin((x + y) / 26) });
  if (!bull) o += skin(S8([[186, 62], [198, 52], [212, 58], [212, 76], [198, 84]]), { R: 12 });
  if (!bull) o += skin(S8(A.ear), { R: 20, angle: 30 }) + fill(polyPath(S8([[118, 92], [110, 74], [120, 58], [136, 60], [142, 78], [132, 92]]), true), deep);
  // Head. Dents model the eye, the cheek and the muzzle.
  o += skin(head, bull
    ? { angle: 28, warp: (x, y) => 7 * Math.sin((y - x * 0.4) / 40), dent: (x, y) => 0.6 * bump(x, y, 222, 130, 16, 12) + 0.34 * bump(x, y, 236, 206, 34, 10) + 0.3 * bump(x, y, 268, 178, 14, 18) + 0.25 * bump(x, y, 196, 180, 10, 34) }
    : { angle: 22, warp: (x, y) => 6 * Math.sin((y + x * 0.3) / 34), dent: (x, y) => 0.6 * bump(x, y, 208, 114, 14, 10) + 0.36 * bump(x, y, 240, 178, 30, 9) + 0.3 * bump(x, y, 176, 180, 14, 36) });
  if (bull) {
    // Topknot, ear, near horn.
    for (const [x, y, q] of [[184, 78, 15], [200, 74, 13], [214, 86, 12], [196, 92, 13], [178, 96, 12]]) o += fill(polyPath(disc(x, y, q), true), hue) + line(polyPath(curve(Array.from({ length: 9 }, (_, i) => [x + (q - i * 1.3) * Math.cos(i * 0.72 + x), y + (q - i * 1.3) * Math.sin(i * 0.72 + x)]), false, 3)), cut, 1.5);
    o += skin(S8(A.ear), { R: 15, angle: 6 }) + fill(pen([[160, 104], [132, 98], [106, 97]], 9), deep);
    o += carved(S8(A.horn), { base: C.paper, cut: C.ink, R: 16, gap: gap * 0.85, angle: 10, lx: -lx, floor: 0.12, gain: 0.95, edge: 1.7, edgeInk: deep });
    // Eye under a heavy brow, nostril, lip, ring.
    o += fill(polyPath(S8([[211, 131], [220, 124], [233, 128], [238, 137], [226, 141], [215, 139]]), true), C.paper) + `<circle cx="228" cy="133" r="5.2" fill="${C.ink}"/><circle cx="${flip ? 230 : 226}" cy="131" r="1.5" fill="#fff"/>`;
    o += fill(pen([[203, 129], [217, 122], [233, 126], [245, 139]], 8.5), deep) + fill(pen([[212, 142], [224, 146], [237, 142]], 1.8), cut);
    for (const [a, b, w] of [[0, 0, 4], [-20, 8, 3.4], [-42, 12, 3]]) o += fill(pen([[186 + a, 222 + b], [176 + a, 236 + b], [150 + a, 252 + b]], w, TAPER), deep);
    o += fill(polyPath(S8([[287, 181], [295, 176], [303, 183], [299, 191], [290, 190]]), true), deep) + fill(pen([[281, 178], [292, 170], [306, 178]], 2), cut);
    o += fill(pen([[303, 210], [286, 212], [266, 208], [250, 214]], 4), deep) + line('M297 190c14 4 16 24 4 28s-16-8-13-16', deep, 6.4) + line('M297 190c14 4 16 24 4 28s-16-8-13-16', C.ochre, 3.8);
  } else {
    o += fill(polyPath(S8([[200, 116], [208, 110], [219, 113], [223, 120], [213, 124], [204, 122]]), true), C.paper) + `<circle cx="214" cy="117" r="4.8" fill="${C.ink}"/><circle cx="${flip ? 216 : 212}" cy="115.4" r="1.4" fill="#fff"/>`;
    o += fill(pen([[192, 112], [204, 104], [218, 107], [228, 118]], 5.4), deep);
    o += fill(polyPath(S8([[280, 130], [296, 131], [304, 141], [301, 151], [290, 152], [282, 143]]), true), deep) + fill(pen([[284, 133], [292, 133], [299, 138]], 2), cut);
    o += fill(pen([[292, 166], [274, 170], [254, 168], [238, 160]], 4.2), deep) + fill(pen([[286, 153], [284, 160], [288, 166]], 2.4), deep);
    // Spectacles.
    o += line('M196 117a17 16 0 1 0 34 0a17 16 0 1 0 -34 0M196 114L150 104', deep, 6) + line('M196 117a17 16 0 1 0 34 0a17 16 0 1 0 -34 0M196 114L150 104', C.ochre, 3);
    // Cheek ruff: a ragged fringe of the head's own colour over the neck.
    const tufts = [], low = curve([[104, 176], [122, 212], [154, 234], [190, 230], [212, 212]], false, 3);
    low.forEach(([x, y], i) => { tufts.push([x, y, 1]); if (i < low.length - 1) { const [a, b] = low[i + 1]; tufts.push([(x + a) / 2 - 7 - i * 0.2, (y + b) / 2 + 17 - i * 0.55, 1]); } });
    const fringe = curve([...tufts, [204, 196, 1], [160, 206], [118, 172, 1]], true, 3);
    o += inked(fringe, { base: hue, ink: cut, angle: 66, gap: gap * 0.95, edge: 0, tone: (x, y) => clamp(0.44 * ease(120, 200, x) * ease(246, 214, y) + 0.1 * ease(240, 200, y), 0, 0.6) }) + line(polyPath(curve(tufts, false, 3)), deep, 1.8);
  }
  // Tailoring.
  let stripes = '';
  for (let i = -9; i < 22; i++) stripes += `M${i * 17} 240Q${i * 17 - 8} 340 ${i * 17 - 26} 440`;
  const body = S8(SUIT.body);
  o += cloth(body, { angle: 62, R: 60 });
  const cid = uid('sc');
  o += `<clipPath id="${cid}"><path d="${polyPath(body, true)}"/></clipPath><g clip-path="url(#${cid})">${line(stripes, cut, 1.3, ' opacity=".55"')}</g>`;
  o += inked(S8(SUIT.shirt), { base: C.paper, ink: hue, tone: (x) => clamp(0.02 + 0.5 * ease(220, 250, x) * (flip ? 0 : 1), 0, 0.6), gap: gap * 0.9, angle: 70, edge: 1.4, edgeInk: deep });
  o += inked(S8(SUIT.tie, 5), { base: tieInk, ink: C.paper, tone: 0.3, gap: 11, angle: flip ? 28 : -28, edge: 1.6, edgeInk: deep });
  o += cloth(S8(SUIT.lapel, 5), { angle: -40, R: 24, gain: 0.8, floor: 0.35, edge: 1.6, edgeInk: cut });
  o += inked(S8(SUIT.collar, 6), { base: C.paper, ink: hue, tone: (x, y) => clamp(0.5 * ease(262, 292, y - (x - 130) * 0.05), 0, 0.5), gap: gap * 0.8, angle: 12, edge: 1.6, edgeInk: deep });
  return { back: `<g transform="translate(${num(dx)} ${num(dy)}) scale(${flip ? -k : k} ${k})">${o}</g>`, arm: `<g transform="translate(${num(dx)} ${num(dy)}) scale(${flip ? -k : k} ${k})">${cloth(S8(SUIT.arm), { angle: 74, R: 30, gain: 0.85, floor: 0.34, edge: 2, edgeInk: deep })}${inked(S8(SUIT.cuff, 3), { base: C.paper, tone: 0.12, ink: hue, gap: 4, angle: 84, edge: 1.5, edgeInk: deep })}${bull
    ? fill(polyPath(S8([[324, 368, 1], [350, 366], [372, 374], [386, 392], [388, 402, 1], [326, 402, 1]]), true), deep) + fill(pen([[352, 370], [350, 384], [356, 401]], 2.4), cut) + fill(pen([[332, 372], [352, 370], [372, 380]], 2.6), cut)
    : skin(S8([[322, 362, 1], [346, 352], [374, 358], [392, 374], [396, 392], [386, 403], [322, 404, 1]]), { R: 24, angle: -14, gap: gap * 0.85 }) + [[388, 368, 402, 372, 411, 384], [394, 381, 407, 386, 413, 396], [392, 394, 402, 398, 408, 405]].map((q) => fill(pen([[q[0] - 4, q[1]], [q[2], q[3]], [q[4], q[5]]], 7.5, TAPER), C.paper, ` stroke="${deep}" stroke-width="1.2"`)).join('') + fill(pen([[368, 372], [380, 374], [388, 380]], 2.4) + pen([[366, 386], [378, 387], [388, 392]], 2.4), deep)}</g>` };
}

/**
 * The poster. 1200 x 520, everything that matters inside the middle 900.
 * opts: width (px; default '100%' wide, cropped with preserveAspectRatio slice), height, title
 * (accessible label), sign (lettering on the exchange, default 'EXCHANGE').
 */
export const masthead = memo((opts = {}) => {
  const r = rng(`masthead:${opts.seed ?? 'covenant lite'}`), gap = 4.4;
  let o = fill('M0 0H1200V520H0z', C.salmon);
  // Sky: ruled lines, lighter toward the medallion.
  o += fill(engrave({ box: [0, 0, 1200, 430], gap: 7, step: 24, tone: (x, y) => clamp(0.1 + 0.42 * ease(120, 640, Math.hypot(x - 600, (y - 210) * 1.25)) - 0.1 * ease(0, 400, y), 0, 0.6), warp: (x, y) => 4 * Math.sin(x / 90 + y / 60) }), C.rose);
  // Medallion.
  const cx = 600, cy = 196;
  o += `<circle cx="${cx}" cy="${cy}" r="172" fill="${C.paper}"/>`;
  const ring = (fn, n) => closedCurve((t) => { const m = fn(t); return [cx + m * Math.sin(t), cy - m * Math.cos(t)]; }, n);
  let m1 = '', m2 = '', m3 = '';
  for (let j = 0; j < 6; j++) m1 += ring((t) => 158 + 13 * Math.cos(36 * t + (TAU * j) / 6), 72);
  for (let j = 0; j < 7; j++) m2 += ring((t) => 126 + (4 + 2.6 * j) * Math.cos(24 * t) + j * 0.8, 48);
  for (let j = 0; j < 5; j++) m3 += ring((t) => 82 + 18 * Math.cos(16 * t + (TAU * j) / 5), 32);
  o += line(m1, C.crimson, 0.9, ' opacity=".75"') + line(m2, C.sea, 0.9, ' opacity=".8"') + line(m3, C.rose, 1);
  let rays = '';
  for (let i = 0; i < 96; i++) { const a = (TAU * i) / 96, q0 = 182, q1 = 182 + (i % 4 === 0 ? 62 : i % 2 ? 24 : 38); rays += ribbon([[cx + q0 * Math.cos(a), cy + q0 * Math.sin(a), 3], [cx + q1 * Math.cos(a), cy + q1 * Math.sin(a), 0.4]]); }
  o += fill(rays, C.crimson, ' opacity=".7"');

  // Far city, then near city.
  const far = { front: '#ecb09b', side: '#d98f7a', ink: '#cf826d', lights: '#f8d8c8' }, near = { front: C.sea, side: C.teal, ink: C.teal, lights: '#f8dccb' };
  const styles = ['flat', 'tank', 'pyramid', 'flat', 'dome', 'deco'];
  for (let x = -30, i = 0; x < 1220; i++) { const w = r.range(44, 74), mid = 1 - Math.abs(x + w / 2 - 600) / 640; o += tower(x, r.range(200, 290) - 40 * mid, w, 430, styles[(i * 5 + 1) % 6 === 5 ? 2 : (i * 5 + 1) % 6], far); x += w * r.range(0.9, 1.05); }
  for (const [x, top, w, s] of [[-34, 196, 78, 'flat'], [40, 118, 96, 'deco'], [132, 230, 70, 'tank'], [396, 262, 62, 'pyramid'], [742, 256, 64, 'tank'], [1002, 214, 74, 'dome'], [1072, 96, 88, 'deco'], [1156, 206, 90, 'flat']]) o += tower(x, top, w, 430, s, near);

  o += temple(cx, 432, 262, 236, { sign: opts.sign ?? 'EXCHANGE' });

  const bull = principal('bull', { dx: 118, dy: 26, k: 1.02, flip: false, hue: '#0f5053', cut: '#f6d5c4', tieInk: C.crimson, gap });
  const bear = principal('bear', { dx: 1082, dy: 26, k: 1.02, flip: true, hue: '#8c1735', cut: '#f9d3c4', tieInk: C.sea, gap });
  o += bull.back + bear.back;

  // Table: a slab of mahogany with a long reflection.
  o += inked([[-10, 424], [1210, 424], [1210, 484], [-10, 484]], { base: '#3a1219', ink: C.rose, gap: 5, step: 26, edge: 0, tone: (x, y) => clamp(0.1 + 0.5 * bump(x, y, 600, 446, 260, 16) + 0.24 * bump(x, y, 120, 440, 220, 12), 0, 0.7), warp: (x) => 2.5 * Math.sin(x / 130) });
  o += fill(polyPath(rect(-10, 484, 1220, 40), true), '#22090f') + line('M-10 424H1210M-10 484H1210', C.salmon, 2) + inked(rect(-10, 492, 1220, 7), { base: C.crimson, tone: 0, edge: 0 });

  // The agreement, unrolled between them and off the front of the table.
  const doc = [[524, 434], [676, 434], [694, 484], [696, 520], [504, 520], [506, 484]];
  o += fill('M676 434L720 484V520H690z', '#1a070b', ' opacity=".5"') + inked(doc, { base: '#fffaf4', ink: C.teal, tone: (x, y) => (y > 484 ? 0.3 : 0.03), gap: 4, step: 40, edge: 1.6, edgeInk: C.ink });
  let print = '';
  for (let i = 0; i < 6; i++) { const y = 443 + i * 7, q = (y - 434) / 50, a = lerp(536, 520, q), b = lerp(664, 680, q); print += `M${num(a)} ${y}H${num(i === 3 ? lerp(a, b, 0.52) : b)}`; }
  o += line(print, C.ink, 1.6, ' stroke-dasharray="17 4 9 4 26 5"');
  o += fill(ringAt(648, 474, 13), C.crimson) + line(ringAt(648, 474, 8.6), C.paper, 1.1);
  o += line('M506 484H694', C.ink, 1.2);
  // One pen, lying exactly half way.
  o += fill(ribbon([[566, 478, 3], [582, 470, 5.4], [622, 452, 6], [630, 448.4, 2]]), C.ink) + fill(polyPath([[566, 479.6], [556, 483], [564, 475.6]], true), C.ochre);
  o += bull.arm + bear.arm;
  // Engraver's margin.
  o += line('M0 1.5H1200M0 518.5H1200', C.teal, 3);

  const w = opts.width, h = opts.height, dims = `width="${esc(w ?? '100%')}" height="${esc(h ?? (typeof w === 'number' ? num((w * 520) / 1200) : '100%'))}"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" class="art-masthead" viewBox="0 0 1200 520" ${dims} preserveAspectRatio="xMidYMid slice" role="img" aria-label="${esc(opts.title || 'A bull and a bear in good suits face one another across a long table, with an unsigned agreement between them and the exchange behind.')}">${o}</svg>`;
}, 6);

// ---- Certificates ---------------------------------------------------------------------------

/** Seven industries, each drawn in a 240 x 130 box standing on y = 122. */
const VIGNETTES = {
  skyline(I, r) {
    const f = { front: C.paper, side: I, ink: I, lights: I, pane: 9 };
    let o = '';
    for (const [x, t, w, s] of [[6, 62, 34, 'flat'], [36, 34, 40, 'deco'], [74, 58, 34, 'tank'], [150, 50, 36, 'pyramid'], [182, 30, 42, 'deco'], [212, 66, 28, 'flat']]) o += tower(x, t, w, 122, s, f);
    return o + tower(104, 12, 52, 122, 'deco', f);
  },
  derrick(I) {
    let o = inked([[2, 122], [2, 104], [60, 98], [130, 106], [190, 100], [238, 105], [238, 122]], { ink: I, tone: (x, y) => 0.2 + 0.02 * (y - 98), gap: 2.4, edge: 0.9 });
    const L = (t) => lerp(84, 112, t), R = (t) => lerp(156, 128, t), Y = (t) => lerp(106, 14, t);
    let d = `M84 106L112 14H128L156 106`;
    for (let i = 0; i < 8; i++) { const a = i / 8, b = (i + 1) / 8; d += `M${num(L(a))} ${num(Y(a))}L${num(R(b))} ${num(Y(b))}M${num(R(a))} ${num(Y(a))}L${num(L(b))} ${num(Y(b))}M${num(L(b))} ${num(Y(b))}H${num(R(b))}`; }
    o += line(d, I, 1.5) + line('M128 14L156 106', I, 3) + fill(polyPath(rect(108, 7, 24, 7), true), I) + line('M120 14V106', I, 1);
    // Nodding donkey and tanks.
    o += line('M26 106L42 72L58 106M18 66L70 76', I, 3.2) + fill(polyPath(curve([[8, 58, 1], [20, 56], [22, 76], [10, 88, 1], [14, 72]], true, 5), true), I) + line('M12 86V106M66 76V98', I, 1.6) + `<circle cx="66" cy="96" r="7" fill="${C.paper}" stroke="${I}" stroke-width="2.4"/>`;
    for (const [x, w, h] of [[172, 30, 34], [204, 30, 26]]) o += inked(rect(x, 106 - h, w, h), { ink: I, angle: 90, gap: 2.4, step: 12, tone: (a) => clamp(0.1 + 0.8 * ease(x + 6, x + w, a), 0, 0.9) }) + inked(disc(x + w / 2, 106 - h, w / 2, 3.6), { tone: 0, ink: I });
    return o;
  },
  locomotive(I) {
    let o = '';
    for (const [x, y, q] of [[60, 24, 9], [44, 18, 11], [24, 20, 13], [4, 14, 14], [74, 32, 6]]) o += inked(disc(x, y, q, q * 0.8), { ink: I, tone: (a, b) => clamp(0.05 + 0.5 * ease(-4, q, a - x + b - y), 0, 0.6), gap: 2, angle: 20, edge: 0.9 });
    const shade = (x, y) => clamp(0.9 - 0.75 * bump(0, y, 0, 58, 1, 6) - 0.2 * bump(0, y, 0, 74, 1, 4), 0.1, 0.92);
    o += inked([[82, 48], [170, 48], [170, 88], [82, 88]], { ink: I, tone: shade, gap: 2.2, step: 40 });
    o += inked(curve([[74, 44, 1], [84, 44, 1], [84, 92, 1], [74, 92, 1], [69, 68]], true, 4), { ink: I, tone: 0.75, angle: 90, gap: 2.2 });
    o += inked([[80, 48], [78, 34], [72, 28], [98, 28], [92, 34], [90, 48]], { ink: I, tone: (x) => ease(74, 96, x) * 0.9, angle: 90, gap: 2 });
    for (const x of [112, 138]) o += inked(curve([[x - 8, 48, 1], [x - 7, 38], [x, 34], [x + 7, 38], [x + 8, 48, 1]], true, 5), { ink: I, tone: (a) => clamp(ease(x - 6, x + 7, a), 0.05, 0.9), angle: 90, gap: 2 });
    o += inked([[164, 24], [216, 24], [216, 92], [164, 92]], { ink: I, tone: 0.62, angle: 90, gap: 2.4 }) + inked(rect(174, 34, 14, 20), { tone: 0, ink: I }) + inked(rect(194, 34, 14, 20), { tone: 0, ink: I }) + inked([[158, 18], [222, 18], [220, 25], [160, 25]], { base: I, tone: 0, ink: I });
    for (const x of [110, 136, 162, 188]) { o += `<circle cx="${x}" cy="102" r="14" fill="${C.paper}" stroke="${I}" stroke-width="3.6"/><circle cx="${x}" cy="102" r="3.4" fill="${I}"/>`; let sp = ''; for (let i = 0; i < 6; i++) sp += `M${num(x + 12 * Math.cos(i * 0.5236))} ${num(102 + 12 * Math.sin(i * 0.5236))}L${num(x - 12 * Math.cos(i * 0.5236))} ${num(102 - 12 * Math.sin(i * 0.5236))}`; o += line(sp, I, 1.1); }
    o += fill(polyPath(rect(106, 106, 88, 5), true), I) + `<circle cx="84" cy="108" r="8" fill="${C.paper}" stroke="${I}" stroke-width="2.6"/><circle cx="68" cy="60" r="6" fill="${C.paper}" stroke="${I}" stroke-width="2"/>`;
    o += inked([[72, 92], [80, 92], [74, 118], [50, 118]], { ink: I, tone: 0.45, angle: 100, gap: 4 }) + line('M2 119H238', I, 2.6) + line('M8 123H232', I, 1.4, ' stroke-dasharray="8 6"');
    return o;
  },
  factory(I) {
    let o = '';
    for (const [x, h, w] of [[24, 84, 13], [50, 98, 14], [78, 76, 12]]) {
      const y = 122 - h;
      for (let i = 0; i < 4; i++) o += inked(disc(x + 16 + i * 17, y - 8 - i * 3, 9 + i * 2.4, 6 + i * 1.4), { ink: I, gap: 2, tone: (a, b) => clamp(0.12 + 0.05 * (b - y + 8 + i * 3) + 0.03 * (a - x - 16 - i * 17), 0, 0.6), edge: 0.8 });
      o += inked([[x + 1.5, y], [x + w - 1.5, y], [x + w + 1, 122], [x - 1, 122]], { ink: I, gap: 2.6, step: 5, tone: (a) => clamp(0.14 + 0.85 * ease(x + 2, x + w, a), 0, 0.92) }) + fill(polyPath(rect(x, y - 3, w, 5), true), I);
    }
    for (let i = 0; i < 5; i++) { const x = 98 + i * 27; o += inked([[x, 82], [x + 22, 62], [x + 27, 62], [x + 27, 82]], { ink: I, tone: 0.72, gap: 2.2 }) + fill(polyPath([[x + 3, 81], [x + 21, 65], [x + 21, 81]], true), C.paper, ` stroke="${I}" stroke-width=".9"`) + line(`M${x + 9} 81V76M${x + 15} 81V71`, I, 0.8); }
    o += inked(rect(12, 82, 222, 40), { ink: I, tone: (x) => 0.12 + 0.2 * ease(20, 230, x), gap: 3, step: 60 }) + fill(windows(18, 88, 210, 16, 21, 1, 0.55, 0.9), I);
    return o + fill(polyPath(rect(104, 108, 20, 14), true), I) + line('M2 122H238', I, 1.6);
  },
  ship(I) {
    let o = '';
    for (let i = 0; i < 3; i++) o += inked(disc(118 - i * 24, 16 - i * 2, 13 + i * 3, 6 + i * 1.5), { ink: I, tone: (x, y) => clamp(0.3 + 0.04 * (y - 16), 0, 0.6), gap: 2, edge: 0.8 });
    for (const x of [92, 126, 160]) o += inked([[x + 4, 26], [x + 20, 26], [x + 16, 60], [x, 60]], { ink: I, tone: (a, b) => (b < 34 ? 0.95 : clamp(0.15 + 0.8 * ease(x + 3, x + 18, a + (b - 26) * 0.12), 0, 0.9)), angle: 97, gap: 2 });
    o += inked([[62, 74], [70, 58], [196, 58], [204, 74]], { ink: I, tone: 0.08, gap: 3 }) + fill(windows(72, 60, 122, 6, 20, 1, 0.5, 0.8) + windows(66, 67, 134, 6, 24, 1, 0.5, 0.8), I) + line('M40 74V22M216 78V30M40 24L92 58M216 32L178 58', I, 1.3);
    o += inked(curve([[10, 70, 1], [60, 75], [150, 77], [232, 72, 1], [222, 94], [214, 112, 1], [34, 112, 1], [20, 92]], true, 5), { ink: I, tone: (x, y) => clamp(0.55 + 0.34 * ease(60, 230, x) + 0.01 * (y - 80), 0, 0.93), gap: 2.3, warp: (x) => 0.0006 * (x - 120) ** 2 }) + line('M14 79C80 84 160 85 229 80', C.paper, 1.4);
    let w = '';
    for (let j = 0; j < 4; j++) for (let i = 0; i < 8; i++) { const x = i * 32 - (j % 2) * 16, y = 110 + j * 4.4; w += pen([[x, y + 2], [x + 9, y - 1.6], [x + 20, y + 1.4], [x + 31, y]], 2.4); }
    return o + fill('M0 107H240V130H0z', C.paper) + fill(w, I);
  },
  wheat(I) {
    let o = fill(engrave({ box: [2, 84, 238, 122], gap: 3, step: 8, tone: (x, y) => 0.12 + 0.012 * (y - 84), warp: (x) => 5 * Math.sin(x / 38) }), I);
    const ear = (x, y, a, k) => { let s = pen([[120 + (x - 120) * 0.1, 88], [lerp(120, x, 0.55), lerp(88, y, 0.55)], [x, y]], 1.9 * k); for (let i = 0; i < 7; i++) for (const q of [-1, 1]) { const u = i * 5.4 * k, bx = x + u * Math.cos(a), by = y + u * Math.sin(a), b = a + q * 0.5; s += pen([[bx, by], [bx + 5 * k * Math.cos(b) - q * 0.8 * Math.sin(a), by + 5 * k * Math.sin(b)], [bx + 9.5 * k * Math.cos(a + q * 0.25), by + 9.5 * k * Math.sin(a + q * 0.25)]], 4.2 * k, SWELL, 4) + pen([[bx + 9 * k * Math.cos(a + q * 0.25), by + 9 * k * Math.sin(a + q * 0.25)], [bx + 20 * k * Math.cos(a + q * 0.22), by + 20 * k * Math.sin(a + q * 0.22)]], 0.8, TAPER, 2); } return s; };
    for (const [x, y, a] of [[52, 74, -2.62], [188, 74, -0.52], [64, 62, -2.42], [176, 62, -0.72], [78, 54, -2.16], [162, 54, -0.98], [98, 49, -1.86], [142, 49, -1.28], [120, 47, -1.57]]) o += fill(ear(x, y, a, 0.92), I, ` stroke="${C.paper}" stroke-width=".7" paint-order="stroke"`);
    // Straw below the band, fanned the other way.
    let st = '';
    for (let i = 0; i < 15; i++) st += pen([[120 + (i - 7) * 1.6, 86], [120 + (i - 7) * 3, 102], [120 + (i - 7) * 5.6, 121]], 2.2);
    return o + fill(st, I) + inked(curve([[104, 82], [120, 86], [136, 82], [138, 92], [120, 97], [102, 92]], true, 5), { ink: I, tone: (x) => clamp(0.2 + ease(110, 138, x), 0, 0.9), gap: 1.9, angle: 90 }) + fill(pen([[134, 90], [150, 98], [158, 112]], 4, TAPER), I);
  },
  pump(I) { // refinery columns and pipework
    let o = '';
    for (const [x, w, h, cap] of [[20, 20, 92, 1], [48, 26, 70, 1], [150, 24, 98, 1], [182, 18, 74, 1]]) o += inked(curve([[x, 122, 1], [x, 126 - h, 1], [x + w * 0.2, 120 - h], [x + w * 0.8, 120 - h], [x + w, 126 - h, 1], [x + w, 122, 1]], true, 4), { ink: I, angle: 90, gap: 2.2, step: 10, tone: (a) => clamp(0.06 + 0.9 * ease(x + w * 0.2, x + w, a), 0, 0.92) }) + line([0.25, 0.5, 0.75].map((t) => `M${x - 2} ${num(122 - h * t)}h${w + 4}`).join(''), I, 1.4);
    o += inked(disc(112, 92, 28), { ink: I, gap: 2.4, tone: (x, y) => clamp(0.1 + 0.8 * ease(-8, 34, (x - 112) * 0.7 + (y - 92) * 0.7), 0, 0.9), warp: (x, y) => 0.012 * (x - 112) ** 2 * ((y - 92) / 28) }) + line('M90 112L86 122M134 112L138 122M112 120V122', I, 3);
    return o + line('M74 60H92Q98 60 98 68M40 44H150M200 70H226V122M126 66V54H150', I, 4.4) + line('M74 60H92Q98 60 98 68M40 44H150M200 70H226V122M126 66V54H150', C.paper, 1.8) + inked(curve([[212, 30, 1], [204, 16], [214, 0], [220, 12], [228, 18], [220, 30, 1]], true, 5), { ink: I, tone: 0.5, gap: 2, angle: 70 }) + line('M216 30V122', I, 3) + line('M2 122H238', I, 1.8);
  },
};

const comma = (n) => { const v = Number(n); return Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : String(n ?? ''); };
/** Fit a line of serif text: shrink rather than spill. */
const fit = (s, size, room, k = 0.56) => Math.min(size, room / Math.max(1, String(s).length * k));

/**
 * A full share certificate, 640 x 430 units.
 * data: name, ticker, shares (a whole count, so multiply the engine's millions by 1e6, or
 * preformatted text), holder, date, seed.
 * opts: width (px, default 640), vignette ('skyline'|'derrick'|'locomotive'|'factory'|'ship'|
 * 'wheat'|'pump'), par (text), no (certificate number), title.
 */
export const certificate = memo((data = {}, opts = {}) => {
  const { name = 'The Company', ticker = '', shares = 0, holder = 'Bearer', date = '' } = data;
  const seed = data.seed ?? `${ticker || name}`, r = rng(`cert:${seed}`), W = 640, H = 430, width = Number(opts.width) || 640;
  const roll = r.pick(Object.keys(VIGNETTES)), vk = VIGNETTES[opts.vignette] ? opts.vignette : roll;
  const [I, tint] = r.pick([['#0b4a4d', '#7fb3a8'], ['#7d1f38', '#e3a596'], ['#33407f', '#a3aedb'], ['#6d4020', '#dcb287'], ['#285a36', '#9fc39c'], ['#5e2f5e', '#cda6cb']]);
  const no = opts.no ?? String(1000 + (hash(seed) % 8999)), txt = (x, y, size, s, a = '') => `<text x="${num(x)}" y="${num(y)}" font-family="${SERIF}" font-size="${num(size)}" fill="${C.ink}" ${a}>${esc(s)}</text>`, mid = 'text-anchor="middle"';
  let o = fill(`M0 0H${W}V${H}H0z`, '#fff8ef');
  // Tint field: a very pale lathe-work ground behind the words.
  let field = '';
  for (let i = 0; i < 15; i++) field += closedCurve((t) => { const q = 0.36 + i * 0.044; return [320 + 300 * q * Math.cos(t) + 11 * Math.cos(13 * t + i * 0.42), 226 + 190 * q * Math.sin(t) + 11 * Math.sin(13 * t + i * 0.42)]; }, 60);
  o += line(field, tint, 0.55, ' opacity=".55"');
  // Border: three interlaced waves per side between ruled lines, rosettes at the corners.
  const m = 26, side = (len, off, amp, ph, per) => { const n = Math.round(len / per) * 4, p = []; for (let i = 0; i <= n; i++) p.push([(i / n) * len, off + amp * Math.sin((TAU * i) / 4 + ph)]); return p; };
  let b1 = '', b2 = '';
  for (const [ph, amp, per, two] of [[0, 9, 15, 0], [Math.PI, 9, 15, 0], [Math.PI / 2, 9, 15, 0], [-Math.PI / 2, 9, 15, 0], [0, 4.4, 7.5, 1], [Math.PI, 4.4, 7.5, 1]]) {
    const h = side(W - 2 * m, m - 6, amp, ph, per), v = side(H - 2 * m, m - 6, amp, ph, per), d = bez(h.map(([a, b]) => [m + a, b])) + bez(h.map(([a, b]) => [m + a, H - b])) + bez(v.map(([a, b]) => [b, m + a])) + bez(v.map(([a, b]) => [W - b, m + a]));
    if (two) b2 += d; else b1 += d;
  }
  const frame = (g, w, c = I) => `<rect x="${g}" y="${g}" width="${W - 2 * g}" height="${H - 2 * g}" fill="none" stroke="${c}" stroke-width="${w}"/>`;
  o += `<path d="M7 7H633V423H7zM33 33V397H607V33z" fill="${tint}" fill-opacity=".3" fill-rule="evenodd"/>` + line(b1, I, 0.8) + line(b2, I, 0.6) + frame(6, 2.4) + frame(33, 1.6) + frame(36.5, 0.6);
  for (const [x, y] of [[m, m], [W - m, m], [m, H - m], [W - m, H - m]]) {
    const at = (fn, n) => closedCurve((t) => { const q = fn(t); return [x + q * Math.sin(t), y - q * Math.cos(t)]; }, n);
    o += `<circle cx="${x}" cy="${y}" r="21" fill="#fff8ef"/>` + line(at((t) => 17 + 4 * Math.cos(16 * t), 32) + at((t) => 17 + 4 * Math.cos(16 * t + 2.1), 32) + at((t) => 17 + 4 * Math.cos(16 * t + 4.2), 32) + at((t) => 9.5 + 3 * Math.cos(9 * t), 18), I, 0.8) + `<circle cx="${x}" cy="${y}" r="5" fill="${I}"/>`;
  }
  // Vignette over the title, flanked by the two counters.
  o += `<g transform="translate(${num(320 - 120 * 0.86)} 42) scale(.86)">${VIGNETTES[vk](I, r)}</g>`;
  const count = typeof shares === 'number' || /^\d+(\.\d+)?$/.test(String(shares)) ? comma(shares) : String(shares);
  const counter = (x, label, v) => {
    const pill = [];
    for (let i = 0; i <= 60; i++) { const t = (TAU * i) / 60, c = Math.cos(t), s = Math.sin(t), q = 1 + 0.05 * Math.cos(15 * t); pill.push([x + 66 * q * Math.sign(c) * Math.abs(c) ** 0.6, 92 + 23 * q * Math.sign(s) * Math.abs(s) ** 0.6]); }
    return `${fill(polyPath(pill, true), tint, ' fill-opacity=".34"')}${line(polyPath(pill, true), I, 1.2)}${line(polyPath(pill.map(([a, b]) => [x + (a - x) * 0.93, 92 + (b - 92) * 0.84]), true), I, 0.5)}${txt(x, 62, 9.5, label, `${mid} letter-spacing="2.4"`)}<text x="${x}" y="${num(92 + fit(v, 21, 104) * 0.34)}" ${mid} font-family="${SERIF}" font-weight="700" font-size="${num(fit(v, 21, 104))}" fill="${I}">${esc(v)}</text>`;
  };
  o += counter(118, 'NUMBER', no) + counter(522, 'SHARES', count);
  const ts = fit(name, 40, 500, 0.5);
  o += `<text x="320" y="${num(183 + ts * 0.18)}" ${mid} font-family="${SERIF}" font-weight="700" font-size="${num(ts)}" fill="${I}" stroke="${I}" stroke-width=".5">${esc(name)}</text>`;
  o += txt(320, 210, 10, opts.par ?? 'Common stock, fully paid and non-assessable', `${mid} letter-spacing="1.6"`);
  const hs = fit(holder, 25, 380, 0.5);
  o += txt(86, 234, 12.5, 'This certifies that', 'font-style="italic"') + txt(320, 257, hs, holder, `${mid} font-style="italic" font-weight="600"`) + line('M130 263H510', C.ink, 0.7);
  o += txt(320, 281, 12.5, `is the registered holder of ${count} shares${ticker ? ` (${ticker})` : ''}, being a controlling interest,`, `${mid} font-style="italic"`);
  o += txt(320, 296, 12.5, 'transferable on the books of the Corporation, in person or by attorney.', `${mid} font-style="italic"`);
  // Seal, date, signatures.
  o += `<circle cx="320" cy="361" r="48" fill="#fff8ef" opacity=".92"/><g transform="translate(267 308) scale(.53)">${seal(`${seed}`, { size: 200, letters: ticker || undefined, hue: null }).replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`;
  const scrawl = (x, y, w, s) => { const q = rng(s), p = [[x, y - 2]]; let t = 0; while (t < 1) { t += q.range(0.05, 0.1); p.push([x + w * t, y - q.range(-3, 5) - (q.next() < 0.28 ? q.range(6, 15) : 0)]); p.push([x + w * t - q.range(-2, 5), y + q.range(-1, 4) + (q.next() < 0.18 ? 8 : 0)]); } p.push([x + w * 1.12, y - 5]); return pen(p, 1.7, (u) => 0.45 + 0.55 * Math.abs(Math.sin(u * 40)), 5); };
  o += fill(scrawl(86, 360, 118, `${seed}:sec`), C.ink) + fill(scrawl(438, 360, 112, `${seed}:pres`), C.ink) + line('M78 369H226M414 369H562', C.ink, 0.8);
  o += txt(152, 382, 9.5, 'Secretary, under protest', mid) + txt(488, 382, 9.5, 'President, for the time being', mid);
  if (date !== '' && date != null) o += txt(86, 328, 12, `Dated ${date}`, 'font-style="italic"');
  return `${svgOpen(W, H, width, (width * H) / W, 'art-certificate', opts.title || `Share certificate, ${name}`)}${o}</svg>`;
}, 40);

/** Names accepted by certificate's opts.vignette. */
export const VIGNETTE_KINDS = Object.keys(VIGNETTES);

// ---- Icons ----------------------------------------------------------------------------------

// 24-unit grid, one stroke weight, currentColor. A leading "!" marks a solid shape.
const ICONS = {
  desk: 'M3 9h18M5 9v10M19 9v10M13 9v6h6M6.5 9V5.5h5V9',
  chart: 'M4 4v16h16M7.5 15.5l3.5-4.5 3 2.5L19.5 7',
  bond: 'M4 5h16v11H4zM7 8.5h6M7 11.5h4M16 16v5l-1.8-1.4L12.4 21v-5',
  barrel: 'M6.5 4h11c1.4 5 1.4 11 0 16h-11c-1.4-5-1.4-11 0-16zM5.7 9.3h12.6M5.7 14.7h12.6',
  option: 'M3 16h8.5L20 6.5M3 20.5h18M11.5 16v2.2',
  swap: 'M4 8.5h14.5M15 5l3.5 3.5L15 12M20 15.5H5.5M9 12l-3.5 3.5L9 19',
  handshake: 'M2.5 7.5l3.5-1 5 1.2L14.5 6l3.5 1 3.5.5M2.5 15.5l2.5.3 5.2 3.7c.9.5 1.8.2 2.2-.5M21.5 15.5l-2.7.4M11 7.7L8.4 11c.9 1.3 2.6 1.2 3.6.1l1.2-1 5.6 5.4c-.2 1.3-1.5 1.8-2.5 1M16.3 16.5c-.2 1.4-1.6 1.9-2.6 1.1M13.7 17.6c-.2.8-.7 1.2-1.3 1.4',
  castle: 'M4 20V6h3v2.5h3V6h4v2.5h3V6h3v14zM10 20v-4a2 2 0 0 1 4 0v4M4 12h16',
  scissors: 'M8.5 8l11 9.5M8.5 16l11-9.5M6 8.8a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2zM6 20.4a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2z',
  gavel: 'M9 7.5l6 6M12.2 3.8l6.5 6.5M7.8 8.2l3.9-3.9 6.5 6.5-3.9 3.9zM10.6 11.4L3.5 18.5l1.9 1.9 7.1-7.1M13 20.5h8',
  scales: 'M12 3.5v16.5M7.5 20h9M4.5 6.5h15M4.5 6.5L2 13.5h5zM19.5 6.5L17 13.5h5zM2 13.5c.4 2.6 4.6 2.6 5 0M17 13.5c.4 2.6 4.6 2.6 5 0',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c5 5.4 5 12.6 0 18M12 3c-5 5.4-5 12.6 0 18',
  newspaper: 'M4 5h13v14.5H6a2 2 0 0 1-2-2zM17 9h3v8.5a2 2 0 0 1-2 2h-1M7 8.5h7M7 12h3v4H7zM12.5 12H14M12.5 16H14',
  book: 'M12 6.5C9.5 4.8 6.5 4.5 3.5 5v13.5c3-.5 6-.2 8.5 1.5 2.5-1.7 5.5-2 8.5-1.5V5c-3-.5-6-.2-8.5 1.5zM12 6.5V20',
  trophy: 'M7.5 4h9v5.5a4.5 4.5 0 0 1-9 0zM7.5 5.5H4c0 3.5 1.5 5 3.8 5.2M16.5 5.5H20c0 3.5-1.5 5-3.8 5.2M12 14v3.5M8 20.5h8M9.5 17.5h5v3h-5z',
  gear: 'M12 8.8a3.2 3.2 0 1 0 0 6.4 3.2 3.2 0 0 0 0-6.4zM10.4 3h3.2l.5 2.5 1.9.8 2.1-1.4 2.3 2.3-1.4 2.1.8 1.9 2.5.5v3.2l-2.5.5-.8 1.9 1.4 2.1-2.3 2.3-2.1-1.4-1.9.8-.5 2.5h-3.2l-.5-2.5-1.9-.8-2.1 1.4-2.3-2.3 1.4-2.1-.8-1.9L1.7 14.9v-3.2l2.5-.5.8-1.9-1.4-2.1 2.3-2.3 2.1 1.4 1.9-.8z',
  play: '!M7 4.5l12.5 7.5L7 19.5z',
  pause: '!M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z',
  fast: '!M3.5 5.5L12 12l-8.5 6.5zM12 5.5l8.5 6.5-8.5 6.5z',
  faster: '!M1.5 6.5L8.5 12l-7 5.5zM8.5 6.5l7 5.5-7 5.5zM15.5 6.5l7 5.5-7 5.5z',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.3 15.3L20.5 20.5',
  bell: 'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15zM10 20.5c.8 1.2 3.2 1.2 4 0M12 5V3.2',
  envelope: 'M3.5 5.5h17v13h-17zM3.5 6.5l8.5 7 8.5-7',
  star: 'M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17.1 6.7 20l1.1-6L3.4 9.8l6-.8z',
  starfill: '!M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17.1 6.7 20l1.1-6L3.4 9.8l6-.8z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  check: 'M4.5 12.5l5 5L19.5 7',
  warning: 'M12 4l9 16H3zM12 10v4.5M12 17.2v.1',
  info: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5.5M12 7.7v.1',
  ask: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM9.3 9.6c0-1.6 1.2-2.6 2.8-2.6s2.7 1 2.7 2.4c0 1.9-2.7 2.2-2.7 4.2M12.1 16.7v.1',
  'arrow-up': 'M12 19.5v-15M6 10.5l6-6 6 6',
  'arrow-down': 'M12 4.5v15M6 13.5l6 6 6-6',
  'chevron-right': 'M9 5l7 7-7 7',
  back: 'M15 4.5L7.5 12l7.5 7.5',
  shield: 'M12 3.2l7.5 2.8v5.6c0 4.7-3.1 7.7-7.5 9.2-4.4-1.5-7.5-4.5-7.5-9.2V6z',
  'chevron-down': 'M5 9l7 7 7-7',
  external: 'M14 4h6v6M20 4l-9 9M17.5 13.5V20H4V6.5h6.5',
  copy: 'M8.5 8.5H20V20H8.5zM15.5 8.5V4H4v11.5h4.5',
  save: 'M4.5 4.5h12l3 3v12h-15zM8 4.5v5h7v-5M7.5 19.5v-6h9v6',
  folder: 'M3.5 19V5.5h6l2 2.5h9v11z',
  sound: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15 9c1.7 1.7 1.7 4.3 0 6M17.5 6.5c3 3 3 8 0 11',
  mute: 'M4 9.5v5h3.5L12 19V5L7.5 9.5zM15.5 9.5l5 5M20.5 9.5l-5 5',
  bank: 'M3.5 9.5L12 4l8.5 5.5zM6 9.5V17M10 9.5V17M14 9.5V17M18 9.5V17M4.5 17h15M3 20h18',
  person: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.5 20.5c.5-4.3 3.3-6 7.5-6s7 1.7 7.5 6',
  crown: 'M4 17.5L3 7.5l5 4 4-6.5 4 6.5 5-4-1 10zM4 20.5h16',
  target: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4',
  flask: 'M9.5 3.5h5M10.5 3.5v6L5 18.5c-.6 1.2.1 2 1.3 2h11.4c1.2 0 1.9-.8 1.3-2L13.5 9.5v-6M7.8 14.5h8.4',
  ladder: 'M8 3v18M16 3v18M8 6.5h8M8 10.2h8M8 13.9h8M8 17.6h8',
  calculator: 'M5.5 3.5h13v17h-13zM8.5 6.5h7v3h-7zM8.7 13v.1M12 13v.1M15.3 13v.1M8.7 16.8v.1M12 16.8v.1M15.3 16.8v.1',
  dice: 'M4 7.5L12 3.5l8 4v9l-8 4-8-4zM4 7.5l8 4 8-4M12 11.5v9M12 7.4v.1M7.9 13.3v.1M8.2 15.9v.1M16 12.7v.1M16 16.7v.1',
  shield: 'M12 3.5c2.5 1.6 5 2.2 8 2.2 0 7.3-2.5 12-8 14.8C6.5 17.7 4 13 4 5.7c3 0 5.5-.6 8-2.2z',
  flame: 'M12.5 3c.5 3.5 5.5 5.7 5.5 11a6 6 0 0 1-12 0c0-2.5 1.3-4 2.5-5 .1 1.7.8 2.5 1.7 2.8C9.8 8.5 10.5 5.5 12.5 3zM12 20c-1.7-.6-2.3-2.6-.3-4.8 2 1.7 2.2 3.9.3 4.8z',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5.3l3.7 2.2',
  filter: 'M3.5 5h17l-6.5 8v6l-4 1.5V13z',
  menu: 'M4 6.5h16M4 12h16M4 17.5h16',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7',
  moon: 'M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z',
};

/** Every icon name, for pickers and tests. */
export const ICON_NAMES = Object.keys(ICONS);

/** Inline icon in currentColor. Unknown names draw an empty box, so a typo is visible. */
export function icon(name, size = 18, title = '') {
  const raw = Object.hasOwn(ICONS, name) ? ICONS[name] : 'M4.5 4.5h15v15h-15z', solid = raw[0] === '!', d = solid ? raw.slice(1) : raw;
  const paint = solid ? 'fill="currentColor" stroke="none"' : 'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"';
  return `<svg xmlns="http://www.w3.org/2000/svg" class="art-icon" viewBox="0 0 24 24" width="${num(+size || 18)}" height="${num(+size || 18)}" ${title ? `role="img" aria-label="${esc(title)}"` : 'aria-hidden="true" focusable="false"'}><path d="${d}" ${paint}/></svg>`;
}

// ---- Spot illustrations ---------------------------------------------------------------------

const S_INK = C.ink, S_BOX = [0, 0, 640, 280];
/** Seat a sitter in a scene: (x, y) is the point between the collar bones, k the scale. */
const seat = (look, seed, x, y, k) => `<g transform="translate(${num(x - 100 * k)} ${num(y - 196 * k)}) scale(${num(k, 3)})">${figure(look, seed, 300 * k).art}</g>`;
const wash = (tone, o = {}) => fill(engrave({ box: S_BOX, gap: 4, step: 10, tone, ...o }), o.ink || S_INK);
const shut = (pts, base, o = {}) => inked(pts, { base, ink: C.paper, tone: 0.16, gap: 4, edge: 1.4, edgeInk: S_INK, ...o });
/** Somebody's back: coat, collar, ears, haircut. */
const back = (x, y, k, o = {}) => {
  const at = (p) => curve(p.map(([a, b, c]) => [x + a * k, y + b * k, c]), true, 5), skin = { base: '#f6d3c1', ink: S_INK, gap: 3, edge: 1.3 };
  return carved(at([[-72, 66, 1], [-68, 34], [-44, 16], [-17, 4, 1], [17, 4, 1], [44, 16], [68, 34], [72, 66, 1]]), { base: o.base || '#12363a', cut: C.salmon, R: 24 * k, gap: 3.4, angle: 64, gain: 0.7, floor: 0.4, edge: 1.4, edgeInk: S_INK })
    + inked(at([[-13, -26, 1], [-15, 6, 1], [15, 6, 1], [14, -26, 1]]), { ...skin, tone: (a) => clamp(0.1 + (a - x) / (22 * k), 0.05, 0.8) }) + shut(at([[-18, 0, 1], [0, -5], [18, 0, 1], [18, 9, 1], [0, 5], [-18, 9, 1]]), C.paper, { ink: S_INK, tone: 0.1, gap: 3 })
    + [-1, 1].map((q) => inked(at([[q * 20, -46], [q * 27, -48], [q * 27, -36], [q * 21, -30]]), { ...skin, tone: q > 0 ? 0.6 : 0.15 })).join('')
    + carved(at([[-15, -19, 1], [-22, -40], [-18, -64], [0, -73], [18, -64], [22, -40], [16, -19, 1], [0, -14]]), { base: o.hair || S_INK, cut: C.salmon, R: 18 * k, gap: 2.8, angle: 72, gain: 0.85, floor: 0.32, edge: 1.3, edgeInk: S_INK });
};
/** A window on the city, with glazing bars. */
const window2 = (x, y, w, h, seed, panes = 2) => {
  const r = rng(seed), id = uid('sw');
  let t = '';
  for (let a = x - 8; a < x + w; ) { const b = r.range(24, 40); t += tower(a, y + h * r.range(0.28, 0.66), b, y + h + 4, r.pick(['flat', 'tank', 'pyramid', 'deco', 'flat']), { front: '#e5a994', side: '#c98671', ink: '#b9745f', lights: '#f8dccd', pane: 9 }); a += b * 0.96; }
  let bars = '';
  for (let i = 1; i < panes; i++) bars += `M${num(x + (w * i) / panes)} ${y}v${h}`;
  return `<clipPath id="${id}"><path d="${polyPath(rect(x, y, w, h), true)}"/></clipPath><g clip-path="url(#${id})">${fill(polyPath(rect(x, y, w, h), true), '#fff6ec')}${fill(engrave({ box: [x, y, x + w, y + h], gap: 4, step: 20, tone: (a, b) => 0.3 - (0.25 * (b - y)) / h }), C.rose)}${t}</g>` + line(`${bars}M${x} ${num(y + h * 0.36)}h${w}`, S_INK, 2.4) + line(polyPath(rect(x, y, w, h), true), S_INK, 4) + shut(rect(x - 6, y + h, w + 12, 7), C.paper, { ink: S_INK, tone: 0.2 });
};
const cloud = (x, y, q, seed) => { const r = rng(seed); let o = ''; for (let i = 0; i < 4; i++) o += inked(disc(x + i * q * 0.9, y + r.range(-0.2, 0.2) * q, q * r.range(0.7, 1.1), q * r.range(0.42, 0.6)), { tone: (a, b) => clamp(0.05 + (0.5 * (b - y)) / q, 0, 0.5), gap: 2.6, edge: 0.9 }); return o; };

const SCENES = {
  courtroom: ['The bench considers the plan. The plan considers the bench.', () => {
    let o = wash((x, y) => clamp(0.2 + 0.3 * ease(120, 640, x + y * 0.4) - 0.24 * bump(x, y, 150 + y * 0.5, y, 70, 999), 0.03, 0.7), { ink: C.teal });
    for (const x of [18, 128, 476, 586]) o += inked(rect(x, 0, 36, 220), { ink: C.teal, angle: 90, gap: 4, step: 30, tone: (a) => clamp(0.1 + 0.75 * ease(x + 8, x + 36, a), 0, 0.85) }) + shut(rect(x - 6, 0, 48, 12), C.paper, { ink: C.teal, tone: 0.3 });
    // Roundel with the scales.
    o += `<circle cx="320" cy="76" r="74" fill="${C.paper}" stroke="${C.teal}" stroke-width="2.4"/>` + line([0, 1, 2].map((j) => closedCurve((t) => [320 + (66 + 5 * Math.cos(28 * t + j * 2.1)) * Math.sin(t), 76 - (66 + 5 * Math.cos(28 * t + j * 2.1)) * Math.cos(t)], 56)).join(''), C.teal, 0.8);
    o += line('M320 18V60M272 30H368M272 30L258 66H286zM368 30L354 66H382z', C.crimson, 2.4) + fill('M256 66H288C286 78 258 78 256 66zM352 66H384C382 78 354 78 352 66z', C.crimson);
    o += seat({ hair: 'bald', hairTone: 0.15, glasses: true, beard: 'none', jaw: 0.7, age: 0.9, collar: 'bow' }, 'the bench', 320, 146, 0.62);
    o += fill(polyPath(curve([[252, 164, 1], [266, 146], [298, 138, 1], [312, 166, 1], [328, 166, 1], [344, 138, 1], [376, 146], [390, 164, 1]], true, 5), true), '#170d10');
    // Bench.
    o += shut([[196, 160], [444, 160], [452, 172], [188, 172]], C.wine, { tone: 0.3 }) + shut(rect(200, 172, 240, 108), C.wine, { tone: (x) => 0.28 - 0.2 * ease(200, 420, x), gap: 5 });
    for (const x of [214, 292, 370]) o += line(polyPath(rect(x, 184, 56, 60), true), C.salmon, 1.4) + line(polyPath(rect(x + 5, 189, 46, 50), true), C.salmon, 0.7);
    o += line('M408 156L430 140', S_INK, 4) + shut([[424, 128], [440, 136], [432, 152], [416, 144]], C.ochre, { ink: S_INK, tone: 0.35, angle: 28, gap: 3 }) + fill(polyPath(rect(402, 155, 26, 5), true), S_INK);
    return o + back(108, 246, 1.05, { base: '#12363a' }) + back(540, 250, 1.1, { base: '#4a1024', hair: '#6d4a3c' }) + shut(rect(-4, 268, 648, 14), S_INK, { ink: C.rose, tone: 0.2 });
  }],
  bankruptcy: ['The estate, on inspection, contained a moth.', () => {
    let o = fill('M0 214H640V280H0z', '#f0c6b3') + wash((x, y) => (y > 214 ? 0.16 + 0.3 * ease(240, 640, x) : clamp(0.1 + 0.3 * ease(60, 620, x) + 0.12 * ease(140, 0, y), 0, 0.6)), { ink: C.teal, warp: (x, y) => (y > 214 ? 0 : 2 * Math.sin(x / 60)) }) + line('M0 214H640', S_INK, 1.6);
    o += fill('M208 250L430 250L560 262L560 238L430 214z', S_INK, ' opacity=".55"');
    // Safe: carcass, void, shelf.
    o += inked([[430, 44], [456, 56], [456, 236], [430, 250]], { base: C.teal, ink: C.paper, tone: 0.06, edge: 1.6 }) + shut(rect(190, 44, 240, 206), C.teal, { tone: (x, y) => clamp(0.62 - 0.5 * ease(190, 430, x) - 0.12 * ease(40, 250, y), 0.05, 0.7), gap: 4.4, step: 12 });
    o += fill(polyPath(rect(212, 64, 196, 166), true), '#0a0607') + inked([[212, 64], [240, 84], [240, 214], [212, 230]], { base: '#0a0607', ink: C.sea, tone: 0.2, angle: 90, gap: 5, edge: 0 }) + inked([[212, 230], [240, 214], [408, 214], [408, 230]], { base: '#1a1012', ink: C.rose, tone: (x) => 0.75 * bump(x, 0, 290, 0, 70, 1), gap: 3, edge: 0 });
    o += shut([[212, 142], [240, 136], [408, 136], [408, 142]], C.sea, { tone: 0.5, gap: 3 }) + line(polyPath(rect(212, 64, 196, 166), true), C.salmon, 1.4);
    // The remaining asset.
    o += `<ellipse cx="318" cy="222" rx="10" ry="4.2" fill="${C.ochre}" stroke="${S_INK}" stroke-width="1"/>`;
    // Door, swung wide on the right.
    const door = [[430, 40], [566, 20], [566, 262], [430, 254]];
    o += inked([[566, 20], [580, 26], [580, 256], [566, 262]], { base: S_INK, tone: 0 }) + inked(door, { base: C.paper, ink: C.teal, tone: (x) => 0.18 + 0.4 * ease(430, 566, x), gap: 4, angle: -4 });
    for (const y of [66, 118, 170, 222]) o += shut(rect(560, y - 8, 34, 14), C.salmon, { ink: S_INK, tone: (a, b) => ease(y - 6, y + 8, b) * 0.9, gap: 2.4 });
    o += inked(disc(498, 138, 34, 38), { base: C.paper, ink: S_INK, tone: (x, y) => clamp(0.04 + 0.8 * ease(-6, 44, (x - 498) * 0.6 + (y - 138) * 0.6), 0, 0.85), gap: 3 }) + line('M498 106V170M468 124L528 152M468 152L528 124', S_INK, 3.4) + `<circle cx="498" cy="138" r="8" fill="${C.ochre}" stroke="${S_INK}" stroke-width="1.6"/>`;
    // Moth, leaving, with its dotted flight plan.
    o += line('M300 178C270 150 262 118 214 112C182 108 170 96 158 84', C.salmon, 1.6, ' stroke-dasharray="1.5 6"') + line('M212 112C182 108 170 96 158 84', C.crimson, 1.6, ' stroke-dasharray="1.5 6"');
    for (const s of [-1, 1]) o += `<g transform="translate(132 64) rotate(-38) scale(${s} 1)">${inked(curve([[2, -4, 1], [18, -22], [40, -24, 1], [38, -4], [20, 6], [3, 6, 1]], true, 5), { base: '#f1c4ad', tone: (x, y) => 0.12 + 0.35 * Math.abs(Math.sin(Math.hypot(x, y) / 5)), gap: 2.2, angle: 60 })}${inked(curve([[3, 4, 1], [22, 6], [26, 20], [14, 28], [4, 16, 1]], true, 5), { base: '#e7a58c', tone: 0.3, gap: 2.2, angle: 60 })}<circle cx="27" cy="-13" r="3.6" fill="${C.wine}"/></g>`;
    o += `<g transform="translate(132 64) rotate(-38)">${inked(curve([[0, -12], [4, -4], [3.4, 14], [0, 22], [-3.4, 14], [-4, -4]], true, 5), { base: C.wine, ink: C.salmon, tone: 0.35, gap: 2.6 })}${line('M1 -12C4 -20 9 -24 14 -25M-1 -12C-4 -20 -9 -24 -14 -25', S_INK, 1.2)}</g>`;
    // Notice, taped up by counsel.
    return o + `<g transform="translate(44 150) rotate(-4)">${shut(rect(0, 0, 92, 62), '#fffaf4', { tone: 0 })}<text x="46" y="20" text-anchor="middle" font-family="${SERIF}" font-weight="700" font-size="13" letter-spacing="1.5" fill="${C.crimson}">NOTICE</text>${line('M10 30H82M10 37H82M10 44H70M10 51H78', S_INK, 1.1, ' stroke-dasharray="9 3 14 3"')}${fill(polyPath(rect(34, -7, 24, 12), true), C.salmon, ' opacity=".85"')}</g>`;
  }],
  boardroom: ['The board is unanimous. Two of its members are awake.', () => {
    let o = wash((x, y) => clamp(0.12 + 0.24 * ease(100, 640, x), 0, 0.5), { ink: C.teal }) + fill('M0 0H640V10H0z', C.teal);
    o += window2(38, 22, 160, 112, 'br1', 3) + window2(240, 22, 160, 112, 'br2', 3) + window2(442, 22, 160, 112, 'br3', 3);
    const cast = [[{ hair: 'widow', hairTone: 0.2, beard: 'mustache', jaw: 0.6, age: 0.9, collar: 'tie' }, 72, 0.54], [{ hair: 'bun', hairTone: 0.5, glasses: true, jaw: 0.4, age: 0.6, collar: 'pearls' }, 192, 0.52], [{ hair: 'bald', hairTone: 0.1, beard: 'full', jaw: 0.8, age: 0.8, collar: 'bow' }, 448, 0.55], [{ hair: 'slick', hairTone: 0.9, jaw: 0.75, age: 0.4, collar: 'tie' }, 566, 0.53]];
    for (const [L, x, k] of cast) o += seat(L, `board${x}`, x, 182, k);
    // The chair at the head of the table is vacant.
    o += carved(curve([[276, 214, 1], [270, 120], [282, 84], [320, 72], [358, 84], [370, 120], [364, 214, 1]], true, 6), { base: C.wine, cut: C.salmon, R: 26, gap: 4, angle: 90, gain: 0.8, edge: 2, edgeInk: S_INK });
    for (const [x, y] of [[300, 108], [320, 104], [340, 108], [300, 136], [320, 134], [340, 136], [300, 164], [320, 163], [340, 164]]) o += `<circle cx="${x}" cy="${y}" r="2.8" fill="${S_INK}"/>`;
    o += inked([[-20, 206], [660, 206], [760, 284], [-120, 284]], { base: '#3a1219', ink: C.rose, tone: (x, y) => clamp(0.12 + 0.55 * bump(x, y, 250, 236, 150, 22) + 0.2 * ease(320, 0, x), 0, 0.75), gap: 4.4, step: 12, edge: 2 });
    for (const [x, q] of [[84, -14], [196, -7], [442, 7], [554, 14]]) o += shut([[x - 26, 216], [x + 26, 216], [x + 30 - q, 236], [x - 30 - q, 236]], '#fffaf4', { ink: S_INK, tone: 0.2, gap: 4.6 });
    o += shut([[286, 212], [354, 212], [358, 226], [282, 226]], '#fffaf4', { ink: S_INK, tone: 0 }) + `<text x="320" y="223" text-anchor="middle" font-family="${SERIF}" font-weight="700" font-size="10" letter-spacing="2" fill="${C.crimson}">VACANT</text>`;
    return o;
  }],
  'trading-floor': ['Two sellers for every buyer, and the buyer has gone to lunch.', () => {
    const r = rng('floor');
    let o = wash((x, y) => 0.5 - 0.3 * ease(0, 200, y), { ink: C.teal, gap: 4.6 });
    // The board.
    o += fill(polyPath(rect(40, 14, 560, 92), true), '#081f21') + line(polyPath(rect(40, 14, 560, 92), true), C.ochre, 3);
    for (let j = 0; j < 5; j++) for (let i = 0; i < 6; i++) { const x = 54 + i * 91, y = 30 + j * 16, up = r.next() < 0.3; o += line(`M${x} ${y}h${num(r.range(20, 28))}M${x + 36} ${y}h${num(r.range(14, 22))}`, C.salmon, 4.4, ' stroke-dasharray="4 1.5" opacity=".9"') + fill(up ? `M${x + 68} ${y + 4}h9l-4.5-8z` : `M${x + 68} ${y - 4}h9l-4.5 8z`, up ? '#6fd0c4' : '#ff7a90'); }
    // Far crowd.
    const row = (y, k, n, base, cut) => { let s = ''; for (let i = 0; i < n; i++) { const x = ((i + 0.5) * 680) / n - 20 + r.range(-8, 8), yy = y + r.range(-5, 5); if (r.next() < 0.6) { const q = r.range(-10, 10) * k; s += pen([[x + 24 * k, yy + 26 * k], [x + 30 * k + q, yy - 20 * k], [x + 32 * k + q * 1.6, yy - 58 * k]], 12 * k, (t) => 1 - 0.3 * t) + polyPath(disc(x + 32 * k + q * 1.7, yy - 62 * k, 7.5 * k, 10 * k, 10), true); } s += polyPath(disc(x, yy - 10 * k, 13 * k, 16 * k, 14), true) + polyPath(curve([[x - 34 * k, yy + 150 * k, 1], [x - 30 * k, yy + 16 * k], [x, yy + 4 * k], [x + 30 * k, yy + 16 * k], [x + 34 * k, yy + 150 * k, 1]], true, 4), true); } return fill(s, base, cut ? ` stroke="${cut}" stroke-width="1"` : ''); };
    o += row(150, 0.62, 19, '#e3a48e', '#c98671') + row(172, 0.8, 14, C.sea, C.teal);
    const arm = (x, y, lean, sleeve, s) => { const w = [[x - 20, y + 20, 1], [x - 17 + lean * 0.3, y - 30], [x - 11 + lean, y - 92, 1], [x + 10 + lean, y - 93, 1], [x + 15 + lean * 0.5, y - 40], [x + 20, y + 20, 1]], h = x + lean, t = y - 96; let f = polyPath(curve([[h - 8, t + 4, 1], [h - 9, t - 12], [h + 8, t - 13], [h + 8, t + 4, 1]], true, 5), true); return carved(curve(w, true, 5), { base: sleeve, cut: C.salmon, R: 14, gap: 3.4, angle: 80, gain: 0.8, floor: 0.35, edge: 1.4, edgeInk: S_INK }) + [-7.4, -2.6, 2.4, 7].map((q, i) => fill(pen([[h + q * 0.9, t - 8], [h + q * 1.15, t - 20 - (i % 3 ? 5 : 0)], [h + q * 1.3, t - 28 - (i % 3 ? 6 : 0)]], 5.4, (u) => 1 - 0.25 * u), C.paper, ` stroke="${S_INK}" stroke-width="1"`)).join('') + fill(pen([[h + 7 * s, t - 2], [h + 13 * s, t - 9], [h + 15 * s, t - 16]], 5.4, (u) => 1 - 0.25 * u), C.paper, ` stroke="${S_INK}" stroke-width="1"`) + fill(f, C.paper, ` stroke="${S_INK}" stroke-width="1"`) + shut([[h - 11, t + 2], [h + 11, t + 1], [h + 12, t + 10], [h - 11, t + 11]], C.paper, { ink: S_INK, tone: 0.1 }); };
    o += arm(92, 252, -26, C.wine, 1) + seat({ hair: 'curly', hairTone: 0.7, jaw: 0.6, age: 0.3, collar: 'tie' }, 'pit1', 142, 250, 0.68);
    o += arm(378, 254, 22, '#12363a', -1) + seat({ hair: 'crop', hairTone: 0.9, glasses: true, beard: 'mustache', jaw: 0.7, age: 0.5, collar: 'tie' }, 'pit2', 326, 252, 0.72);
    o += arm(566, 254, 22, C.wine, -1) + seat({ hair: 'bob', hairTone: 0.35, jaw: 0.45, age: 0.3, collar: 'open' }, 'pit3', 516, 250, 0.68);
    for (let i = 0; i < 26; i++) { const x = r.range(14, 626), y = r.range(112, 262), a = r.range(-0.7, 0.7), q = r.range(6, 9); if ([142, 326, 516].some((c) => Math.abs(x - c) < 46)) continue; o += fill(polyPath([[-1, -0.6], [1, -0.7], [1.1, 0.6], [-0.9, 0.7]].map(([u, v]) => [x + q * (u * Math.cos(a) - v * Math.sin(a)), y + q * (u * Math.sin(a) + v * Math.cos(a))]), true), i % 4 ? '#fffaf4' : C.salmon, ` stroke="${S_INK}" stroke-width=".8"`); }
    return o;
  }],
  yacht: ['Motor yacht, held through a subsidiary, held through another.', (o2) => {
    let o = fill('M0 0H640V170H0z', '#f9dcca') + wash((x, y) => (y > 168 ? 0 : clamp(0.05 + 0.4 * ease(60, 460, Math.hypot(x - 96, y - 58)) - 0.1 * ease(60, 170, y), 0, 0.5)), { ink: C.rose, gap: 5 });
    let rays = '';
    for (let i = 0; i < 40; i++) { const a = (TAU * i) / 40, q = i % 2 ? 52 : 64; rays += ribbon([[96 + 38 * Math.cos(a), 58 + 38 * Math.sin(a), 2.6], [96 + q * Math.cos(a), 58 + q * Math.sin(a), 0.5]]); }
    o += fill(rays, C.crimson) + `<circle cx="96" cy="58" r="31" fill="${C.paper}" stroke="${C.crimson}" stroke-width="1.6"/>` + line(closedCurve((t) => [96 + (23 + 5 * Math.cos(15 * t)) * Math.sin(t), 58 - (23 + 5 * Math.cos(15 * t)) * Math.cos(t)], 30), C.crimson, 1);
    o += inked(curve([[-10, 170, 1], [40, 152], [96, 144], [150, 156], [214, 162], [250, 170, 1]], true, 6), { base: C.mist, ink: C.sea, tone: (x, y) => 0.2 + 0.3 * ease(60, 200, x), gap: 3.4, angle: 14 }) + cloud(470, 34, 24, 'c1') + cloud(214, 24, 13, 'c2');
    // Sea.
    o += fill('M0 168H640V280H0z', C.teal) + fill(engrave({ box: [0, 168, 640, 280], gap: 5.2, step: 7, tone: (x, y) => clamp(0.12 + 0.5 * bump(x, 0, 110, 0, 90, 1) * ease(280, 168, y) + 0.16 * Math.sin(x / 11 + y * 1.7) + 0.1 * Math.sin(x / 29 - y), 0, 0.8), warp: (x, y) => 2.4 * Math.sin(x / 15 + y * 0.7) }), C.salmon);
    // Hull and decks, raked forward to the right.
    const w = { base: '#fffaf4', ink: C.teal, edge: 1.8, edgeInk: S_INK };
    o += inked([[256, 86], [420, 86], [452, 112], [240, 112]], { ...w, tone: (x) => 0.05 + 0.2 * ease(300, 450, x), gap: 3.6 }) + inked([[212, 112], [488, 112], [528, 142], [196, 142]], { ...w, tone: (x) => 0.05 + 0.2 * ease(340, 520, x), gap: 3.6 }) + inked([[292, 64], [388, 64], [410, 86], [284, 86]], { ...w, tone: 0.08, gap: 3.6 });
    o += fill('M270 92H414L434 107H262zM224 119H480L508 136H214zM304 69H382L396 81H298z', S_INK) + fill('M282 92l-7 15h30l7-15zM368 92l-7 15h12l7-15zM250 119l-8 17h42l8-17zM404 119l-8 17h16l8-17zM316 69l-5 12h14l5-12z', C.sea);
    o += line('M336 64V34M322 42H350M328 50H346M300 64V46', S_INK, 2.4) + `<circle cx="336" cy="32" r="4" fill="${C.crimson}"/>` + inked(curve([[168, 142, 1], [556, 142, 1], [614, 136, 1], [574, 178], [548, 206, 1], [196, 206, 1], [176, 180]], true, 6), { ...w, tone: (x, y) => clamp(0.02 + 0.5 * ease(176, 206, y) + 0.24 * ease(420, 600, x), 0, 0.8), gap: 3.4 });
    o += line('M172 156C340 162 480 160 596 150', C.crimson, 3.4) + `<text x="232" y="181" font-family="${SERIF}" font-weight="700" font-size="13" letter-spacing="3" fill="${S_INK}">${esc(o2.label ?? 'SECOND LIEN')}</text>`;
    for (let x = 372; x < 530; x += 24) o += `<circle cx="${x}" cy="177" r="4.6" fill="${S_INK}" stroke="${C.ochre}" stroke-width="1.6"/>`;
    let rail = 'M518 126L604 124'; for (let x = 524; x < 604; x += 12) rail += `M${x} 126V141`;
    o += line(rail, S_INK, 1.3) + fill(pen([[168, 142], [166, 120], [164, 104]], 2.4) , S_INK) + shut([[164, 104], [140, 108], [142, 122], [166, 120]], C.crimson, { tone: 0.3, gap: 4 });
    // Wake.
    for (const [x, y, q] of [[150, 204, 60], [250, 209, 74], [380, 208, 84], [500, 206, 70]]) o += fill(pen([[x, y], [x + q * 0.4, y - 5], [x + q, y + 1]], 6), '#fffaf4');
    // Principal, reclining; gulls, observing.
    o += line('M196 141L216 126L232 141M205 134H240', S_INK, 2.6) + fill(pen([[214, 122], [226, 133], [250, 134]], 7, () => 1), C.crimson) + `<circle cx="211" cy="116" r="6" fill="${C.paper}" stroke="${S_INK}" stroke-width="1.4"/>` + fill('M200 113Q211 104 222 113z', C.ochre, ` stroke="${S_INK}"`);
    return o + fill([[520, 78, 1], [560, 58, 0.8], [220, 48, 0.8]].map(([x, y, k]) => pen([[x - 16 * k, y - 4 * k], [x - 7 * k, y - 8 * k], [x, y], [x + 7 * k, y - 8 * k], [x + 16 * k, y - 4 * k]], 3.4 * k)).join(''), S_INK);
  }],
  prison: ['A minimum-security setting with an excellent law library.', () => {
    let o = fill('M0 0H640V280H0z', C.paper);
    // Block wall: courses of ruled stone, cut by barred light.
    o += fill(engrave({ box: [0, 0, 640, 212], gap: 3.8, step: 20, tone: (x) => 0.36 + 0.34 * ease(200, 640, x) }), C.teal) + fill(engrave({ box: [0, 212, 640, 280], gap: 4.6, step: 40, tone: () => 0.52 }), S_INK);
    let joints = '';
    for (let j = 0; j < 7; j++) { joints += `M0 ${j * 32 - 12}H640`; for (let i = 0; i < 9; i++) joints += `M${i * 80 + (j % 2) * 40} ${j * 32 - 12}v32`; }
    const id = uid('sw');
    o += `<clipPath id="${id}"><path d="M0 0H640V212H0z"/></clipPath><g clip-path="url(#${id})">${line(joints, C.teal, 1.3, ' opacity=".7"')}</g>` + line('M0 212H640', S_INK, 2.4);
    // The day, admitted in five strips.
    for (let i = 0; i < 5; i++) { const a = 69 + i * 17, b = 268 + i * 23; o += fill(polyPath([[a, 36], [a + 12, 36], [b + 16, 280], [b, 280]], true), '#fff4e8', ' opacity=".96"'); }
    // Window.
    o += fill(polyPath(rect(66, 24, 96, 66), true), '#fff9ef') + shut([[58, 16], [170, 16], [162, 24], [66, 24]], C.sea, { tone: 0.2 }) + shut([[58, 16], [66, 24], [66, 90], [58, 98]], C.teal, { tone: 0.1 }) + shut([[58, 98], [66, 90], [162, 90], [170, 98]], C.paper, { ink: S_INK, tone: 0.1 }) + shut([[162, 24], [170, 16], [170, 98], [162, 90]], C.paper, { ink: S_INK, tone: 0.06 });
    for (const x of [82, 99, 116, 133, 150]) o += line(`M${x} 24V90`, S_INK, 5) + line(`M${x - 1.2} 25V89`, C.salmon, 1);
    // Bunk, blanket, reader behind a salmon newspaper.
    o += line('M338 160V252M602 130V252', S_INK, 7) + shut(rect(332, 196, 276, 12), S_INK, { ink: C.salmon, tone: 0.3 }) + inked(curve([[336, 196, 1], [342, 180], [420, 176], [520, 177], [600, 174, 1], [604, 196, 1]], true, 5), { base: '#e9b7a2', tone: (x, y) => clamp(0.1 + 0.4 * ease(176, 198, y) + 0.2 * ease(440, 600, x), 0, 0.7), gap: 3.2 }) + shut(curve([[540, 174], [560, 158], [594, 158], [600, 174]], true, 5), '#fffaf4', { ink: S_INK, tone: 0.2 });
    const suit = { cut: C.salmon, gap: 3.4, gain: 0.7, floor: 0.34, edge: 1.6, edgeInk: S_INK };
    o += carved(curve([[410, 186, 1], [404, 140], [420, 112], [450, 104], [482, 112], [498, 142], [492, 190, 1]], true, 5), { ...suit, base: '#12363a', R: 26, angle: 66 });
    for (const [x, q] of [[462, 10], [414, 0]]) o += carved(curve([[x + 30, 176, 1], [x - 2, 172], [x - 20, 184], [x - 24 + q, 248, 1], [x - 2 + q, 250, 1], [x + 6, 202], [x + 32, 204, 1]], true, 5), { ...suit, base: '#12363a', R: 14, angle: 80 }) + shut(curve([[x - 26 + q, 246, 1], [x + 2 + q, 246, 1], [x + 3 + q, 258, 1], [x - 44 + q, 259, 1], [x - 40 + q, 251]], true, 5), S_INK, { tone: 0.12 });
    o += `<g transform="translate(396 30) scale(.52)">${figure({ hair: 'slick', hairTone: 0.35, jaw: 0.6, age: 0.6, glasses: true, collar: 'open' }, 'inmate', 150).art}</g>`;
    o += shut([[384, 108], [448, 114], [448, 186], [380, 180]], '#f6cdb9', { ink: S_INK, tone: 0.04 }) + shut([[448, 114], [514, 106], [518, 178], [448, 186]], '#f0bfa9', { ink: S_INK, tone: 0.16 });
    o += line('M392 118L442 122M392 124L442 128M456 122L506 116M456 129L506 123', S_INK, 3) + line([0, 1, 2, 3, 4, 5, 6].map((i) => `M390 ${136 + i * 6}L414 ${138 + i * 6}M419 ${138.5 + i * 6}L442 ${140 + i * 6}M456 ${140 + i * 6}L479 ${137.6 + i * 6}M484 ${137 + i * 6}L508 ${134.4 + i * 6}`).join(''), S_INK, 1.4);
    for (const [x, y, q] of [[380, 138, 1], [518, 134, -1]]) for (let i = 0; i < 4; i++) o += line(`M${x - q * 4} ${y + i * 5.6}h${q * (11 - (i % 3))}`, S_INK, 6.4) + line(`M${x - q * 4} ${y + i * 5.6}h${q * (11 - (i % 3))}`, '#fbdccb', 4);
    // Briefcase; old habits.
    o += line('M250 222V214H274V222', S_INK, 3) + shut(rect(228, 222, 68, 40), C.wine, { tone: (x) => 0.36 - 0.3 * ease(228, 290, x), gap: 4 }) + line('M228 238H296', C.salmon, 1.2) + shut(rect(256, 234, 12, 8), C.ochre, { tone: 0 });
    return o;
  }],
  statue: ['Erected by public subscription. The subscription was not quite public.', (o2) => {
    const r = rng('park');
    let o = fill('M0 0H640V280H0z', '#fbe3d4') + wash((x, y) => (y > 236 ? 0 : 0.28 - 0.2 * ease(0, 236, y)), { ink: C.rose, gap: 5, warp: (x) => 3 * Math.sin(x / 70) });
    for (let x = -10; x < 640; ) { const w = r.range(34, 58); if (x < 214 || x > 372) o += tower(x, r.range(92, 176), w, 240, r.pick(['flat', 'tank', 'pyramid', 'deco', 'dome']), { front: '#eeb7a3', side: '#d99580', ink: '#c98671', lights: '#fae0d3', pane: 11 }); x += w * 1.02; }
    const tree = (x, y, q, seed) => { const t = rng(seed); let s = fill(pen([[x, 244], [x - 2, y + q], [x + 1, y]], 13, (u) => 1 - 0.6 * u), S_INK); for (let i = 0; i < 9; i++) { const a = i * 2.4, m = q * 0.62 * Math.sqrt(i / 9); s += carved(curve(Array.from({ length: 9 }, (_, j) => { const b = (j * TAU) / 9, z = q * 0.52 * t.range(0.86, 1.14); return [x + m * Math.cos(a) + z * Math.cos(b), y + m * 0.8 * Math.sin(a) + z * 0.86 * Math.sin(b)]; }), true, 4), { base: C.teal, cut: '#f0c3ae', R: q * 0.42, gap: 3.4, angle: 24, floor: 0.4, gain: 0.85, edge: 1, edgeInk: '#062427' }); } return s; };
    o += tree(76, 128, 66, 't1') + tree(566, 136, 62, 't2');
    o += inked([[0, 236], [640, 236], [640, 280], [0, 280]], { base: C.mist, ink: C.teal, tone: (x, y) => clamp(0.2 + 0.02 * (y - 236) + 0.4 * bump(x, y, 440, 258, 110, 9), 0, 0.8), gap: 3.6, step: 8, warp: (x) => 2 * Math.sin(x / 40) });
    // Plinth.
    const st = (p, o3 = {}) => inked(p, { base: C.paper, ink: S_INK, gap: 3.6, tone: (x) => clamp(0.06 + 0.6 * ease(300, 400, x), 0, 0.8), step: 8, edge: 1.7, ...o3 });
    o += st(rect(226, 252, 188, 16)) + st(rect(240, 238, 160, 14)) + st(rect(254, 176, 132, 62)) + st([[244, 164], [396, 164], [388, 176], [252, 176]]);
    o += shut(rect(272, 188, 96, 38), C.teal, { ink: C.salmon, tone: 0.08 }) + `<text x="320" y="${o2.years ? 203 : 206}" text-anchor="middle" font-family="${SERIF}" font-weight="700" font-size="${num(fit(o2.label ?? 'THE FOUNDER', 11, 86, 0.8))}" letter-spacing="1" fill="${C.salmon}">${esc(o2.label ?? 'THE FOUNDER')}</text><text x="320" y="217" text-anchor="middle" font-family="${SERIF}" font-style="italic" font-size="8.5" fill="${C.salmon}">${esc(o2.years ?? 'He created value')}</text>`;
    // The bust, in bronze gone green.
    const f = uid('sf');
    o += `<filter id="${f}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values=".56 0 0 0 .03 0 .56 0 0 .17 0 0 .56 0 .17 0 0 0 1 0"/></filter><clipPath id="${f}c"><path d="${bez([[22, 0, 1], [190, 0, 1], [190, 200], [150, 232], [100, 240], [50, 232], [14, 200]], true)}"/></clipPath><g transform="translate(245 4) scale(.69)" filter="url(#${f})"><g clip-path="url(#${f}c)">${figure({ hair: 'widow', hairTone: 0.35, beard: 'mustache', jaw: 0.85, age: 0.7, collar: 'bow', ...o2.look }, o2.seed ?? 'founder', 190).art}</g></g>`;
    // Pigeon, in occupation.
    o += '<g transform="translate(6 14)">' + carved(curve([[296, 14], [302, 4], [311, 4], [316, 11], [330, 13], [350, 12, 1], [340, 21], [322, 26], [306, 24], [300, 18]], true, 5), { base: '#5b6a78', cut: '#fff4ea', R: 8, gap: 2.3, angle: 14, gain: 0.8, edge: 1.4, edgeInk: S_INK }) + fill('M297 10l-7 2.4 7 2z', C.ochre) + `<circle cx="304" cy="9" r="1.5" fill="${S_INK}"/>` + line('M315 25v5M321 25v5', C.crimson, 1.6) + '</g>';
    return o;
  }],
  'empty-office': ['Fixtures and fittings sold separately. They have been.', () => {
    let o = fill('M0 0H640V280H0z', C.paper), floor = 192;
    // Room: back wall x 120..560, floor falling toward us.
    o += inked([[0, 0], [110, 26], [110, floor], [0, 280]], { ink: C.teal, tone: 0.5, gap: 4, angle: 14, edge: 1.6 }) + inked([[640, 0], [530, 26], [530, floor], [640, 280]], { ink: C.teal, tone: 0.2, gap: 4, angle: -14, edge: 1.6 }) + inked([[110, 26], [530, 26], [530, floor], [110, floor]], { ink: C.teal, tone: (x) => 0.2 + 0.1 * ease(110, 530, x), gap: 4, step: 20, edge: 1.6 }) + inked([[0, 0], [640, 0], [530, 26], [110, 26]], { ink: C.teal, tone: 0.32, gap: 4, step: 20 });
    o += inked([[110, floor], [530, floor], [640, 280], [0, 280]], { base: '#eab9a5', ink: S_INK, tone: (x) => 0.26 + 0.24 * ease(300, 600, x), gap: 3.6, step: 30, edge: 1.8 });
    for (const a of [200, 322]) for (const p of [0, 1]) { const q = (y, u) => [a + 34 + u * 44 + (y - floor) * (1.02 + u * 0.12), y]; o += fill(polyPath([q(200, p + 0.06), q(200, p + 0.94), q(262, p + 0.94), q(262, p + 0.06)], true), '#fff1e4', ' opacity=".96"'); }
    let boards = ''; for (let i = 0; i <= 12; i++) boards += `M${110 + i * 35} ${floor}L${num(i * 53.3)} 280`;
    o += line(boards, S_INK, 0.8, ' opacity=".6"') + window2(176, 48, 104, 96, 'eo1') + window2(300, 48, 104, 96, 'eo2');
    // Where the pictures were.
    for (const [x, y, w, h] of [[430, 56, 74, 52], [444, 120, 44, 32]]) o += fill(polyPath(rect(x, y, w, h), true), '#fffaf4') + line(polyPath(rect(x, y, w, h), true), C.rose, 1, ' stroke-dasharray="3 3"') + `<circle cx="${x + w / 2}" cy="${y - 5}" r="1.8" fill="${S_INK}"/>`;
    o += line('M128 60V96M128 60h22v36h-22', C.rose, 1, ' stroke-dasharray="3 3"');
    // Chair, turned away.
    o += '<g transform="translate(62 -4)">' + fill('M396 262C440 254 500 256 520 266C500 276 420 276 396 262z', S_INK, ' opacity=".45"') + line('M420 262L446 240L474 262M446 240V262M446 240V210', S_INK, 5) + [420, 446, 474].map((x) => `<circle cx="${x}" cy="264" r="4.6" fill="${S_INK}"/>`).join('');
    o += carved(curve([[408, 202, 1], [416, 214], [446, 218], [478, 214], [486, 202, 1], [470, 194], [424, 194]], true, 5), { base: C.wine, cut: C.salmon, R: 10, gap: 3, edge: 1.5, edgeInk: S_INK }) + carved(curve([[414, 196, 1], [406, 150], [410, 118], [446, 108], [482, 118], [486, 150], [478, 196, 1]], true, 6), { base: C.wine, cut: C.salmon, R: 22, gap: 3.6, angle: 90, edge: 1.8, edgeInk: S_INK }) + '</g>';
    // Telephone, on the floor, still the company's.
    o += line('M204 250C176 262 150 238 128 252S70 244 44 262', S_INK, 2) + shut(curve([[200, 256, 1], [206, 238], [218, 232], [242, 232], [254, 238], [260, 256, 1]], true, 5), S_INK, { tone: 0.12, gap: 3.4 }) + `<circle cx="230" cy="244" r="7" fill="${C.paper}"/><circle cx="230" cy="244" r="2.6" fill="${S_INK}"/>` + fill(pen([[200, 232], [214, 223], [246, 223], [260, 232]], 9, (t) => 0.55 + 0.45 * Math.abs(2 * t - 1)), S_INK);
    // Banker's box with a plant in it.
    o += fill(pen([[92, 214], [88, 186], [72, 168]], 3) + pen([[94, 214], [96, 180], [104, 160]], 3) + pen([[96, 214], [108, 190], [126, 184]], 3) + pen([[72, 168], [60, 168], [54, 182]], 8) + pen([[104, 160], [114, 150], [124, 160]], 8) + pen([[88, 188], [74, 188], [68, 200]], 7) + pen([[126, 184], [136, 186], [138, 198]], 7), C.teal);
    return o + shut([[134, 212], [148, 206], [148, 246], [134, 256]], '#b9775c', { ink: S_INK, tone: 0.4 }) + shut(rect(58, 212, 76, 44), '#e4a98f', { ink: S_INK, tone: 0.14 }) + fill(polyPath(rect(84, 222, 24, 7), true), S_INK);
  }],
};

/** Every scene name. */
export const SCENE_KINDS = Object.keys(SCENES);

/**
 * Wide spot illustration, 640 x 280, with a ruled border.
 * opts: width (px, default 640), title (accessible label; a caption is supplied otherwise),
 * border (default true); 'yacht' and 'statue' take label (lettering); 'statue' also takes
 * years (second line), look and seed, so it can be cast as the player.
 */
export const hedcutScene = memo((kind, opts = {}) => {
  const key = SCENES[kind] ? kind : 'empty-office', [caption, draw] = SCENES[key], width = Number(opts.width) || 640, id = uid('hs');
  const edge = opts.border === false ? '' : `<path d="M1.5 1.5H638.5V278.5H1.5z" fill="none" stroke="${S_INK}" stroke-width="3"/><path d="M5 5H635V275H5z" fill="none" stroke="${C.paper}" stroke-width="4.4"/><path d="M7.5 7.5H632.5V272.5H7.5z" fill="none" stroke="${S_INK}" stroke-width="1"/>`;
  return `${svgOpen(640, 280, width, (width * 280) / 640, 'art-scene', opts.title || caption)}<clipPath id="${id}"><path d="M0 0H640V280H0z"/></clipPath><g clip-path="url(#${id})">${fill('M0 0H640V280H0z', C.paper)}${draw(opts)}</g>${edge}</svg>`;
}, 24);

/** The dry one-line caption that belongs under a scene. */
export const sceneCaption = (kind) => (SCENES[kind] || SCENES['empty-office'])[0];
