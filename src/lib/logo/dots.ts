// The same head in dots, for the Stippling edition. Every dot is fixed to a curl, a rim or an arm
// and moves with it, so the pattern never swims. Loaded only when that edition is on.
import { point } from "./head-svg";
import { face, frame, lenses, curls } from "./head-data";
import { F, PIVOT, faceZ, frameZ, armFor, burnFor, burnGrowth, looseArm } from "./shape";
import { SLANT, BANDS, glintStart } from "./pose";

const { hypot, max, min, sqrt, PI, cos, sin, round } = Math;
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
const SIZES = [1, 1.4, 1.8, 2.2, 2.6]; // dot widths, in units of the 100-unit logo
const RIM = 2.3;

// The curls are balls. Dots sit on the outside of the whole heap, close together in shade and
// further apart where the light, from the upper left, falls.
const HAIR = (() => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const L = [-.48, -.66, .58], out = [], cells = new Map(), key = (x, y, z) => (x + 99) * 40000 + (y + 99) * 200 + z + 99, C = 4.6;
  const all = [];
  curls.forEach(([cx, cy, cz, r], i) => {
    const n = round(r * r * 5), turn = rnd() * 6;
    for (let k = 0; k < n; k++) {
      const c = 1 - 2 * (k + .5) / n, s = sqrt(1 - c * c), a = k * 2.39996 + turn, d = [s * cos(a), s * sin(a), c];
      if (d[2] < -.75) continue;
      const x = cx + d[0] * r, y = cy + d[1] * r, z = cz + d[2] * r;
      let gap = 9; // how far this point is from the next curl: small means a crease
      for (let j = 0; j < curls.length && gap > 0; j++) if (j !== i) { const q = curls[j]; gap = min(gap, hypot(x - q[0], y - q[1], z - q[2]) - q[3]); }
      if (gap <= 0) continue;
      const lit = clamp(d[0] * L[0] + d[1] * L[1] + d[2] * L[2]), shade = clamp(1.3 - lit * 1.4 + (1 - clamp(gap / 2.5)) * .3);
      if (shade < .12) continue; // the highlight stays bare
      all.push([rnd(), i, d, x, y, z, shade]);
    }
  });
  all.sort((a, b) => a[0] - b[0]);
  for (const [, i, d, x, y, z, shade] of all) {
    const apart = 4.1 - 1.75 * shade, X = round(x / C), Y = round(y / C), Z = round(z / C);
    let free = true;
    for (let a = -1; a < 2 && free; a++) for (let b = -1; b < 2 && free; b++) for (let c = -1; c < 2 && free; c++)
      for (const q of cells.get(key(X + a, Y + b, Z + c)) ?? []) if (hypot(x - q[0], y - q[1], z - q[2]) < apart) { free = false; break; }
    if (!free) continue;
    const k = key(X, Y, Z); if (!cells.has(k)) cells.set(k, []); cells.get(k).push([x, y, z]);
    out.push([i, ...d, 1.35 + .95 * shade]);
  }
  return out;
})();

// A closed outline as an even row of dots, moved in (or out) from the edge.
function row(c, inset, gap) {
  const p = [];
  for (let i = 2; i < c.length; i += 6) for (let k = 0; k < 16; k++) { const t = k / 16, u = 1 - t, q = j => u*u*u*c[i-2+j] + 3*u*u*t*c[i+j] + 3*u*t*t*c[i+2+j] + t*t*t*c[i+4+j]; p.push([q(0), q(1)]); }
  const n = p.length, area = p.reduce((a, [x, y], i) => a + x * p[(i + 1) % n][1] - y * p[(i + 1) % n][0], 0), s = area > 0 ? 1 : -1;
  const moved = p.map(([x, y], i) => { const a = p[(i + n - 2) % n], b = p[(i + 2) % n], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [x - s * inset * (b[1] - a[1]) / l, y + s * inset * (b[0] - a[0]) / l]; });
  const len = moved.map((a, i) => hypot(moved[(i + 1) % n][0] - a[0], moved[(i + 1) % n][1] - a[1])), total = len.reduce((a, b) => a + b), step = total / round(total / gap), out = [];
  let at = 0;
  moved.forEach((a, i) => { const b = moved[(i + 1) % n]; while (at < len[i]) { const t = at / len[i]; out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); at += step; } at -= len[i]; });
  return out;
}
const lift = ([x, y], z = frameZ(x)) => { const s = (F - z) / F; return [(x - PIVOT[0]) * s, (y - PIVOT[1]) * s, z]; };
const RIMS = (() => {
  const out = [];
  for (const q of [...lenses.flatMap(c => row(c, -1.5, 2.75)), ...row(frame, 1.5, 2.75)]) if (out.every(p => hypot(p[0] - q[0], p[1] - q[1]) > 2.15)) out.push(q);
  // Each dot knows its nearest neighbours, so it can shrink when they crowd in as the head turns.
  return out.map(q => [lift(q), out.map((o, i) => [hypot(o[0] - q[0], o[1] - q[1]), i]).sort((a, b) => a[0] - b[0]).slice(1, 5)]);
})();
const GLASS = lenses.flatMap((c, i) => {
  const out = [], [x0, x1] = i ? [58, 83] : [17, 42];
  for (let r = 0, y = 64.5; y < 87; y += 2.7, r++) for (let x = x0 + 1.4 + r % 2 * 1.55; x < x1 - 1; x += 3.1) {
    const u = (x - (x0 + x1) / 2) / 11.4, v = (y - 75.5) / 11.4; if (u ** 4 + v ** 4 + u * u * v * v < 1) out.push([lift([x, y]), x + (y - 75) * SLANT, i]);
  }
  return out;
});
// The hairline, as a row along the top of the face.
const LINE = row(face, -1.1, 2.5).filter(q => q[1] < 65).map(([x, y]) => point(x, y, faceZ(x, y), 'line'));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Rows of dots along a box given by its corners.
const along = (a, b, c, d, n, rows) => Array.from({ length: n }, (_, i) => rows.map(w => mix(mix(a, b, w), mix(c, d, w), (i + .5) / n))).flat();
const ARMS = [-1, 1].map(s => { const c = armFor(s).map(([x, y, z]) => lift([x, y], z)); return [mix(c[0], c[1], .5), mix(c[2], c[3], .5)]; });
const BURNS = [-1, 1].map(s => [[62.5, 19], [62.5, 15.5], [62.5, 12], [65.5, 17.5], [65.5, 14], [65.5, 10.5], [68.5, 19], [68.5, 15.8], [68.5, 12.5], [71.5, 17.6], [74, 19]].map(([y, z]) => lift([50 + s * 38, y], z)));

const f = v => round(v * 100) / 100;
/** Called by layers() with its own projection, so dots and shapes can never disagree. */
export function stipple({ p, project, place, curl, near, size, air, at }) {
  const list = () => SIZES.map(() => ''), hair = list(), shine = list(), rims = list(), arms = list(), far = list(), near_ = list(), line = list();
  const put = (l: string[], x: number, y: number, w: number) => { const i = round((w - SIZES[0]) / .4); if (i >= 0) l[min(i, 4)] += `M${f(x)} ${f(y)}h0`; };
  const spots = (pts, kind) => pts.map(q => { place([...q, 0, 0, 0], kind); return `M${at.X} ${at.Y}h0`; }).join('');
  // Where each curl is now, then which dots are on the near side with nothing in front.
  const now = curls.map((_, i) => { const c = curl(i); if (!c) return; const [x, y, z, r, m] = c; project(x, y, z, m); return { x, y, z, r, m, X: at.X, Y: at.Y, R: r * at.S, D: m[6] * x + m[7] * y + m[8] * z }; });
  // 1 in plain sight, 0 behind another curl, and a quick fade between, so nothing pops.
  const clear = (n, X, Y, D) => {
    let k = 1;
    for (const o of now) if (o && o !== n) {
      const dx = X - o.X, dy = Y - o.Y, in2 = o.R * o.R - dx * dx - dy * dy;
      if (in2 > 0) { const over = o.D + sqrt(in2) - D; if (over > 0 && (k = min(k, 1 - over / 1.5)) <= 0) return 0; }
    }
    return k;
  };
  now.forEach((n, i) => { // the edge of every curl
    if (!n) return;
    const R = n.R - 1, c = round(curls[i][3] * 2.35);
    if (R > 0) for (let k = 0; k < c; k++) { const a = k / c * 2 * PI + i, X = n.X + R * cos(a), Y = n.Y + R * sin(a), w = clear(n, X, Y, n.D); if (w > 0) put(hair, X, Y, 2.1 * w * min(1, n.r / curls[i][3])); }
  });
  for (const [i, a, b, c, w] of HAIR) {
    const n = now[i]; if (!n) continue;
    const { m, r } = n, face = m[6] * a + m[7] * b + m[8] * c; if (face < .42) continue;
    project(n.x + a * r, n.y + b * r, n.z + c * r, m);
    const k = clear(n, at.X, at.Y, n.D + face * r);
    if (k > 0) put(hair, at.X, at.Y, w * k * min(1, r / curls[i][3] * 1.1) * clamp((face - .42) * 6));
  }
  for (const q of LINE) { // only where there is hair to have a line
    place(q, 'face'); let deep = 0;
    for (const o of now) if (o) deep = max(deep, o.R - hypot(at.X - o.X, at.Y - o.Y));
    put(line, at.X, at.Y, 2.1 * clamp(deep / 2));
  }
  const worn = !air, show = size > .02, grown = burnGrowth(p.yaw);
  const spot = q => { place([...q, 0, 0, 0], 'glasses'); return [at.X, at.Y]; };
  const string = (l, a, b, n, room = 9) => { const w = min(RIM + .2, room, hypot(b[0] - a[0], b[1] - a[1]) / n * .86); for (let i = 0; i < n; i++) { const [x, y] = mix(a, b, (i + .5) / n); put(l, x, y, w); } };
  if (worn) for (const [l, i] of [[far, 1 - near], [near_, near]] as [string[], number][]) string(l, spot(ARMS[i][0]), spot(ARMS[i][1]), 10);
  if (air && show) for (const [s, fold] of [[-1, p.foldL], [1, p.foldR]]) looseArm(s, fold).slice(1).forEach((q, i) => {
    // Two rows along opposite edges, so the arm has some width from above and from the side.
    const [a, b, c, d] = [[0, 3], [3, 0], [4, 7], [7, 4]].map(([i, j]) => spot(mix(q[i], q[j], .2))), u = c[0] - a[0], v = c[1] - a[1];
    const apart = Math.abs((b[0] - a[0]) * v - (b[1] - a[1]) * u) / (hypot(u, v) || 1), room = max(1.4, apart * .95);
    for (const [from, to] of [[a, c], [b, d]]) string(arms, from, to, i ? 5 : 12, room);
  });
  if (show) { const q = RIMS.map(r => spot(r[0])); RIMS.forEach(([, by]: [number[], number[][]], i) => { let k = 9; for (const [d, j] of by) k = min(k, hypot(q[i][0] - q[j][0], q[i][1] - q[j][1])); put(rims, q[i][0], q[i][1], min(RIM * max(size, 0), k * .95)); }); }
  if (p.glint > 0 && p.glint < 1 && show) for (const [q, s, lens] of GLASS) for (const [a, b] of BANDS) {
    const v = s - glintStart(p.glint, lens), edge = min(v - a, b - v) + .7;
    if (edge > 0) { place([...q, 0, 0, 0], 'glasses'); put(shine, at.X, at.Y, 2.2 * clamp(edge / 1.3)); }
  }
  return { hair, far, near: near_, arms, burn: grown ? spots(BURNS[near], 'burn') : '', burnW: 2 * grown, rims, shine, line };
}

// Ink layers knock out whatever is behind them first, then their dots go on top.
const five = name => SIZES.map((_, i) => [name, i]);
const LAYERS = [...five('hair'), ...five('far'), 'paper', ...five('line'), 'arms', ...five('arms'), 'glass', 'glasses', ...five('near'), 'burn', ...five('rims'), ...five('shine')];
export const layerTags = LAYERS.map(l => Array.isArray(l) || l === 'burn' ? `<path fill="none" stroke="#fff" stroke-linecap="round" stroke-dasharray="none" stroke-width="${SIZES[l[1]] ?? 2}"/>`
  : `<path fill="#000" ${l === 'paper' ? 'stroke="#000" stroke-width="2.4" stroke-dasharray="none"' : 'stroke="none"'}/>`).join('');
export function paint(paths, l) {
  LAYERS.forEach((name, i) => {
    if (Array.isArray(name)) paths[i].setAttribute('d', l.dots[name[0]][name[1]]);
    else if (name === 'burn') { paths[i].setAttribute('d', l.dots.burn); paths[i].setAttribute('stroke-width', f(l.dots.burnW)); }
    else paths[i].setAttribute('d', l[name]);
  });
}
