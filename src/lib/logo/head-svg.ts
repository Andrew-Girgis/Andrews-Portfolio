// One SVG path per layer, projected by hand. Ink where the mask is white, so
// the face and lenses are real holes and the logo works on any paper, in light or dark.
import { crest, face, frame, lenses, curls } from "./head-data";
import { PIVOT, F, FRAME_DEPTH, faceZ, hairZ, frameZ, armFor, earFor, burnFor, burnGrowth, looseArm, matrix } from "./shape";
import { popAt, rippleAt, glintBands, REST, AIR } from "./pose";

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const HAIR = [50, 46];
const LAGS = 5;

// x, y, z, lag, angle round the hair (0 to 1), temple weight
function lift(c, z, kind) {
  const out = [];
  for (let i = 0; i < c.length; i += 2) out.push(point(c[i], c[i + 1], z(c[i], c[i + 1]), kind));
  return out;
}
export function point(x, y, z, kind) {
  const s = (F - z) / F, side = x < 50 ? -1 : 1;
  const lag = kind === 'hair' ? Math.round(clamp((68 - y) / 50, 0, 1) * (LAGS - 1)) : kind === 'line' && y < 60 ? 1 : 0;
  const around = clamp(Math.atan2(x - 50, 70 - y) / Math.PI * .75 + .5, 0, 1);
  const temple = kind === 'glasses' ? 0 : clamp((Math.abs(x - 50) - 22) / 14, 0, 1) * side * (kind === 'hair' ? clamp((y - 44) / 14, 0, 1) : 1);
  return [(x - PIVOT[0]) * s, (y - PIVOT[1]) * s, z, lag, around, temple];
}
const flip = c => { const o = []; for (let i = c.length - 2; i >= 0; i -= 2) o.push(c[i], c[i + 1]); return o; };
const back = pts => pts.map(p => [p[0] * F / (F - p[2]) * (F - p[2] + FRAME_DEPTH) / F, p[1] * F / (F - p[2]) * (F - p[2] + FRAME_DEPTH) / F, p[2] - FRAME_DEPTH, 0, 0, 0]);

const HAIRP = lift(crest, hairZ, 'hair');
const FACEP = lift(face, faceZ, 'line');
const FRAMEP = [frame, ...lenses].map(c => lift(c, frameZ, 'glasses'));
const FRAMEB = FRAMEP.map(back);
const LENSP = FRAMEP.slice(1);
const CURLP = curls.map(([x, y, z, r]) => [...point(x, y, z, 'hair').slice(0, 5), r * (F - z) / F]);
const solid = pts => pts.map(([x, y, z]) => { const p = point(x, y, z, 'glasses'); return p; });
const ARMS = [-1, 1].map(s => solid(armFor(s))), EARS = [-1, 1].map(s => solid(earFor(s))), BURNS = [-1, 1].map(s => solid(burnFor(s)));

const f = v => Math.round(v * 100) / 100;

export function layers(pose = REST, stipple) {
  const p = { ...REST, ...AIR, ...pose }, m = [];
  for (let i = 0; i < LAGS; i++) {
    const w = i / (LAGS - 1);
    m.push(matrix(p.yaw + (p.hyaw - p.yaw) * w, p.pitch + (p.hpitch - p.pitch) * w, p.roll + (p.hroll - p.roll) * w));
  }
  const turn = Math.sin(p.yaw * Math.PI / 180), stir = p.pop < 1 || p.ripple > 0;
  const gc = Math.cos(p.gr * Math.PI / 180), gs = Math.sin(p.gr * Math.PI / 180);
  let X, Y, S;
  function project(x, y, z, q) {
    const s = S = F / (F - (q[6] * x + q[7] * y + q[8] * z));
    X = f(PIVOT[0] + (q[0] * x + q[1] * y + q[2] * z) * s + q[9]);
    Y = f(PIVOT[1] + (q[3] * x + q[4] * y + q[5] * z) * s + q[10] + p.y);
  }
  // Off the head, the glasses turn about a point just behind the bridge.
  const air = p.loose && matrix(p.gyaw, p.gpitch, p.groll), size = 1 + p.gk;
  function fly(x, y, z) {
    y -= 16; z -= 24;
    project(size * (air[0] * x + air[1] * y + air[2] * z) + p.gx, size * (air[3] * x + air[4] * y + air[5] * z) + 16 + p.gh, size * (air[6] * x + air[7] * y + air[8] * z) + 24, m[0]);
  }
  const hairK = (a, turn) => popAt(p.pop, turn) * (1 + rippleAt(p.ripple, a));
  function place(pt, kind) {
    const [, , , lag, a, t] = pt;
    let [x, y, z] = pt;
    if (kind === 'glasses') {
      if (air) return fly(x, y + p.gy, z + Math.abs(p.gy) * .25);
      const worn = z < 0 ? 0 : 1; // the arms stay hooked over the ears
      if (p.gr && worn) { const u = y - 12; [x, y] = [gc * x - gs * u, gs * x + gc * u + 12]; }
      y += p.gy * worn; z += Math.abs(p.gy) * .25 * worn;
      project(x, y, z, m[0]);
      return;
    }
    if (kind === 'hair') {
      if (stir) { const k = hairK(a, 1); x *= k; y = (y + 10) * k - 10; z *= k; }
      if (t * turn > 0) z += t * turn * 8;
    } else z -= t * turn * 7;
    project(x, y, z, m[lag]);
  }
  function curve(pts, kind) {
    place(pts[0], kind);
    let d = `M${X} ${Y}C`;
    for (let i = 1; i < pts.length; i++) { place(pts[i], kind); d += `${X} ${Y} `; }
    return d + 'Z';
  }
  // Rounded polygon through the middle of each edge.
  function blob(pts, kind) {
    const q = pts.map(pt => (place(pt, kind), [X, Y]));
    const area = q.reduce((a, [x, y], i) => { const [u, v] = q[(i + 1) % q.length]; return a + x * v - u * y; }, 0);
    if (Math.abs(area) < .5) return '';
    if (area > 0 !== (kind === 'burn')) q.reverse();
    const mid = (a, b) => `${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`;
    return 'M' + mid(q[q.length - 1], q[0]) + q.map((c, i) => `Q${c[0]} ${c[1]} ${mid(c, q[(i + 1) % q.length])}`).join('') + 'Z';
  }
  // Outline of a thin box: the convex hull of its corners.
  function hull(pts) {
    const q = pts.map(pt => (place(pt, 'glasses'), [X, Y])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const half = l => l.reduce((h, c) => {
      while (h.length > 1) { const [a, b] = h.slice(-2); if ((b[0]-a[0])*(c[1]-a[1]) - (b[1]-a[1])*(c[0]-a[0]) > 0) break; h.pop(); }
      return h.push(c), h;
    }, []).slice(0, -1);
    return 'M' + [...half(q), ...half(q.reverse())].map(c => c.join(' ')).join('L') + 'Z';
  }
  const arm = i => air ? '' : hull(ARMS[i]);
  const tuck = clamp(1 + p.hpitch / 6, 0, 1);
  function curl(i) {
    const [, , , lag, a] = CURLP[i];
    let [x, y, z, , , r] = CURLP[i];
    if (stir) { const k = hairK(a, i === CURLP.length - 1 ? .5 : i * .618 % 1 * .8); x *= k; y = (y + 10) * k - 10; z *= k; r *= Math.min(k, 1.15); }
    if (y > 2) r *= tuck; // nape curls hide behind the neck when the face lifts
    if (r >= .2) return [x, y, z, r, m[lag]];
  }
  let hair = curve(HAIRP, 'hair');
  for (let i = 0; i < CURLP.length; i++) {
    const c = curl(i); if (!c) continue;
    project(c[0], c[1], c[2], c[4]);
    const r = f(c[3] * S);
    hair += `M${f(X - r)} ${Y}a${r} ${r} 0 0 1 ${2 * r} 0a${r} ${r} 0 0 1 ${-2 * r} 0Z`;
  }
  const near = p.yaw > 0 ? 0 : 1;
  hair += arm(1 - near); // the far arm goes behind the face
  let paper = curve(FACEP, 'face') + blob(EARS[near], 'face');
  const grown = burnGrowth(p.yaw);
  let glasses = grown ? blob(BURNS[near].map(([x, y, ...r]) => [x, 5 + (y - 5) * grown, ...r]), 'burn') : '';
  let arms = '', glass = '';
  if (size > .02) {
    const lens = LENSP.map(c => curve(c, 'glasses')).join('');
    // In the air the arms pass over the face and behind the lenses.
    if (air) { arms = looseArm(-1, p.foldL).concat(looseArm(1, p.foldR)).map(hull).join(''); glass = lens; } else paper += lens;
    // The second copy, set back, gives the rims their thickness at an angle.
    glasses += FRAMEP.concat(FRAMEB).map(c => curve(c, 'glasses')).join('') + arm(near);
    if (p.glint > 0 && p.glint < 1) for (const poly of glintBands(p.glint)) {
      glasses += 'M' + poly.map(([x, y]) => (place(point(x, y, frameZ(x), 'glasses'), 'glasses'), `${X} ${Y}`)).join('L') + 'Z';
    }
  }
  const at = { get X() { return X; }, get Y() { return Y; }, get S() { return S; } };
  return { hair, paper, arms, glass, glasses, dots: stipple?.({ p, project, place, curl, near, size, air, at }) };
}

const INK = ['#fff', '#000', '#fff', '#000', '#fff'].map(c => `<path fill="${c}" stroke="none"/>`).join('');
export function svgHead(host) {
  // The drawing area hugs the logo. A tall one gets clipped at the top of a page, and the browser
  // then redraws the logo slightly blurred.
  const id = 'logo-ink', area = 'x="-20" y="-20" width="140" height="140"';
  host.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false" style="display:block;width:100%;height:100%;max-width:none;overflow:visible;pointer-events:none">
    <mask id="${id}" ${area} maskUnits="userSpaceOnUse">${INK}</mask>
    <rect ${area} fill="currentColor" stroke="none" mask="url(#${id})"/></svg>`;
  const mask = host.querySelector('mask');
  let paths = mask.children, last, dots = null;
  return {
    draw(pose) {
      last = { ...pose };
      const l = layers(pose, dots?.stipple);
      if (dots) dots.paint(paths, l);
      else [l.hair, l.paper, l.arms, l.glass, l.glasses].forEach((d, i) => paths[i].setAttribute('d', d));
    },
    // The dots module, or nothing for solid ink. Redraws where it stands, even halfway through a move.
    dress(next = null) {
      if (next === dots) return;
      dots = next; mask.innerHTML = dots ? dots.layerTags : INK; paths = mask.children;
      if (last) this.draw(last);
    },
  };
}
