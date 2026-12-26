// What a pose is, and the small deformations the ink and the dots share.
import { lenses } from "./head-data";

export const REST = {
  yaw: 0, pitch: 0, roll: 0, hyaw: 0, hpitch: 0, hroll: 0, // head, then hair
  y: 0,       // whole head up and down
  gy: 0, gr: 0, // glasses along the face, and crooked
  pop: 1,     // curls in, 0 to 1
  ripple: 0,  // a bounce crossing the curls, 0 to 1
  glint: 0,   // light crossing the lenses, 0 to 1
};
// The glasses in the air, while the page loads. All zero once they are on the head.
export const AIR = {
  loose: 0,            // 1 while they are off the head
  gyaw: 0, gpitch: 0, groll: 0, // their own turn
  gx: 0, gh: 0, gk: 0, // moved sideways, moved down, and scaled (0 is full size)
  foldL: 0, foldR: 0,  // each arm: 1 folded behind the lenses, 0 open
};
const clamp = v => v < 0 ? 0 : v > 1 ? 1 : v;
const outBack = t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
export const popAt = (pop, a) => pop >= 1 ? 1 : Math.max(0, outBack(clamp(pop * 1.7 - a * .7)));
export const rippleAt = (r, a) => {
  const t = clamp(r * 1.6 - a * .6);
  return t <= 0 || t >= 1 ? 0 : .13 * Math.sin(t * Math.PI * 3) * (1 - t);
};

// Lens outlines as polygons, cut by two slanted bands.
const polys = lenses.map(c => {
  const p = [];
  for (let i = 2; i < c.length; i += 6) for (let k = 0; k < 8; k++) {
    const t = k / 8, u = 1 - t, q = j => u*u*u*c[i-2+j] + 3*u*u*t*c[i+j] + 3*u*t*t*c[i+2+j] + t*t*t*c[i+4+j];
    p.push([q(0), q(1)]);
  }
  return p.reverse();
});
export const SLANT = .55;
export const BANDS = [[0, 6.5], [9, 11.5]];
// Both lenses are crossed together, each from its own left edge.
export const glintStart = (g, lens) => (lens ? 58 : 17) - 26 + g * 62;
function cut(poly, at, keep) {
  const side = ([x, y]) => (x + (y - 75) * SLANT - at) * keep, out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length], s = side(a), t = side(b);
    if (s >= 0) out.push(a);
    if (s * t < 0) { const k = s / (s - t); out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); }
  });
  return out;
}
export const glintBands = g => polys.flatMap((poly, i) => BANDS.map(([a, b]) =>
  cut(cut(poly, glintStart(g, i) + a, 1), glintStart(g, i) + b, -1))).filter(p => p.length > 2);
