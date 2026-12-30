// Odysseus, variant 3: the ship starts buried in surf, bursts through a curling breaker and
// settles. All coordinates are source pixels (bow on the right; CSS mirrors the stage).
//
// The FX dots are laid out as engraved contour lines, not as a particle cloud:
//   kind 0  breaker claws   curling wave outlines, engraved face lines and hooked foam talons
//   kind 1  splash          one sheet of water with a clawed edge that arches aft, then rains out
//   kind 2  parting wake    scalloped surface lines and curls that peel away from the cutwater
// Claws, splash and sea surface also hide the drawing dots behind them, so water reads as paper
// white in front of the hull.

import {
  COMMON_VERT_FOOTER,
  COMMON_VERT_HEADER,
  createRng,
  DEG2RAD,
  keys,
  type StippleVariant,
} from "../types";

const SPRAY_DOTS = 880;
const FX_COUNT = 2600; // The claws use 1,256 dots; the wake takes the 464 left over.

const PITCH_KEYS = [[0, 10], [0.3, 11], [0.48, 8.5], [0.9, -4.5], [1.28, -6.2], [1.66, 4.2], [2.12, -2.4], [2.5, 0.4], [2.74, 0]] as const;
const HEAVE_KEYS = [[0, 95], [0.3, 104], [0.48, 88], [0.92, -26], [1.3, -48], [1.7, 26], [2.16, -13], [2.52, 2], [2.74, 0]] as const;
const SURGE_KEYS = [[0, -14], [0.32, -20], [0.62, -26], [1.18, 58], [1.66, 4], [2.12, 20], [2.52, 3], [2.74, 0]] as const;
const SCALE_KEYS = [[0, 0.86], [0.45, 0.87], [1.14, 0.925], [1.7, 0.955], [2.16, 0.98], [2.72, 1]] as const;
const WIND_KEYS = [[0, 0.8], [0.45, 0.9], [0.95, 1.2], [1.4, 1.05], [1.8, 0.85], [2.2, 0.55], [2.55, 0.14], [2.74, 0]] as const;
const GAZE_KEYS = [[0, 4], [0.45, 5], [1.05, -4], [1.66, 1.8], [2.16, -1], [2.74, 0]] as const;
const FOAM_KEYS = [[0, 0.95], [0.55, 1.1], [1.18, 0.95], [1.72, 0.9], [2.2, 0.5], [2.56, 0.12], [2.74, 0]] as const;
const CROUCH_KEYS = [[0, 40], [0.36, 50], [0.62, 40], [1.12, -9], [1.68, 20], [2.16, -4], [2.5, 1], [2.74, 0]] as const;
const LEAN_KEYS = [[0, 7], [0.4, 9], [0.66, 6], [1.14, -3.5], [1.68, 3], [2.16, -1], [2.74, 0]] as const;
const SEA_KEYS = [[0, 1392], [0.4, 1352], [0.85, 1405], [1.3, 1475], [1.7, 1425], [2.15, 1500], [2.5, 1610], [2.74, 1640]] as const;

type Put = (posSize: number[], rigA: number[], rigB: number[], drift: number[]) => void;

function buildClaws(put: Put, rng: () => number) {
  // The hero breaker, two flanking breakers and one for the second swell.
  const claws = [
    { edge: 160, lanes: 6, lane: 48, talons: 8, talon: 28 },
    { edge: 64, lanes: 3, lane: 22, talons: 4, talon: 15 },
    { edge: 64, lanes: 3, lane: 22, talons: 4, talon: 15 },
    { edge: 72, lanes: 3, lane: 24, talons: 4, talon: 15 },
  ];
  claws.forEach(({ edge, lanes, lane, talons, talon }, id) => {
    for (let i = 0; i < edge; i++) {
      const s = (i + 0.5) / edge;
      const crest = Math.min(1, s * 1.7);
      put([0.05 + 4.45 * Math.pow(s, 0.9), 0, 1.6 + 0.8 * crest + 0.3 * rng(), 0.75 + 0.25 * crest], [0, id, rng(), 0], [0, 0, 0, 0], [rng(), rng(), 0, 0]);
    }
    for (let l = 0; l < lanes; l++) {
      // Engraved face lines: fan out of the trough, sweep up the wall and close up under the lip.
      const m = (l + 1) / lanes;
      const from = 0.15 - 1.25 * m;
      const to = 4.46 - 0.16 * (l % 2);
      for (let i = 0; i < lane; i++) {
        const s = (i + 0.5) / lane;
        const swell = Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * s));
        put([from + (to - from) * Math.pow(s, 0.9), m, 1.3 + 0.7 * s + 0.6 * swell, 0.65 + 0.35 * s], [0, id, rng(), 0], [0, 0, 0, 0], [rng(), rng(), 0, 0]);
      }
    }
    for (let f = 0; f < talons; f++) {
      // A foam talon is two strokes, back and belly, that meet in one hooked point.
      const at = f / (talons - 1);
      const theta = Math.min(4.46, 3.45 + 1.7 * at);
      const across = Math.max(0, (at - 0.594) / 0.406);
      const len = (0.34 + 0.12 * Math.sin(Math.PI * at)) * (f % 2 ? 0.68 : 1) * (id === 0 ? 1 : 1.35);
      const back = Math.ceil(talon * 0.6);
      for (let i = 0; i < talon; i++) {
        const belly = i >= back;
        const s = belly ? (i - back + 0.5) / (talon - back) : (i + 0.5) / back;
        let along = 0;
        let out = 0;
        const steps = 12;
        for (let k = 0; k < steps; k++) {
          const heading = 0.75 - 1.9 * ((k + 0.5) / steps) * s;
          along += (Math.cos(heading) * s * len) / steps;
          out += (Math.sin(heading) * s * len) / steps;
        }
        if (belly) {
          const open = (1 - s) * (1 - s);
          along += 0.5 * len * open;
        }
        put([theta, across * 0.95, (belly ? 1.9 : 2.7) - 1.0 * s, 1], [0, id, rng(), 1], [out, along, 0, 0], [at, rng(), 0, 0]);
      }
    }
  });
}

function buildSpray(put: Put, rng: () => number, count: number) {
  // The splash is one sheet of water with a clawed upper edge: x = position across the sheet,
  // y = height as a share of that edge (sprayTop in the shader). The second swell throws the same crown again, lower.
  const fronds = 5;
  const width = 2 / fronds;
  const edgeDots = 36;
  const streaks = 4;
  const streakDots = 16;
  const hookDots = 16;
  let used = 0;
  const add = (a: number, h: number, radius: number, alpha: number, extra: number[], role: number) => {
    put([a, h, radius, alpha], [1, role, rng(), 0], extra, [rng(), rng(), 0, 0]);
    used += 1;
  };
  for (let f = 0; f < fronds; f++) {
    const start = -1 + width * f;
    const lean = start + width / 2 < 0.1 ? -1 : 1;
    const peak = start + width * (0.5 + 0.12 * lean);
    for (const foot of [start, start + width]) {
      for (let i = 0; i < edgeDots; i++) {
        const s = (i + 0.5) / edgeDots;
        add(foot + (peak - foot) * s, 1, 1.7 + 1.0 * s, 0.8 + 0.2 * s, [0, 0, 0, 0], 0);
      }
    }
    for (let l = 0; l < streaks; l++) {
      const from = start + (width * (l + 0.5)) / streaks;
      for (let i = 0; i < streakDots; i++) {
        const s = (i + 0.5) / streakDots;
        add(from + (peak - from) * s * s * 0.8, 0.06 + (0.82 - 0.12 * (l % 2)) * s, 1.1 + 1.0 * s, 0.5 + 0.45 * s, [0, 0, 0, 0], 0);
      }
    }
    for (let i = 0; i < hookDots; i++) {
      const s = (i + 1) / hookDots;
      const a = 2.7 * s;
      const rr = 26 * (1 - 0.3 * s);
      add(peak, 1, 2.6 - 1.0 * s, 1, [lean * (26 - rr * Math.cos(a)), -rr * Math.sin(a), 0, 0], 0);
    }
  }
  // Droplets continue the line of each frond past its tip.
  const beads = count - used;
  for (let i = 0; i < beads; i++) {
    const f = i % fronds;
    const s = (Math.floor(i / fronds) + 0.5) / Math.ceil(beads / fronds);
    add(-1 + width * (f + 0.5 + (f < 3 ? -0.12 : 0.12)) * (1 + 0.1 * s) + (rng() - 0.5) * 0.06 * s, 1.07 + 0.3 * s, 2.7 - 1.3 * s + 0.5 * rng(), 0.95, [0, 0, 0, 0], 1);
  }
}

function buildWake(put: Put, rng: () => number, count: number) {
  const curls = 7;
  const perCurl = 24;
  const lineDots = count - curls * perCurl;
  for (let i = 0; i < lineDots; i++) {
    const row = i % 3;
    const s = (Math.floor(i / 3) + 0.5) / (lineDots / 3);
    const side = s < 0.62 ? -1 : 1;
    const along = side < 0 ? s / 0.62 : (s - 0.62) / 0.38;
    put([along, side, 2.4 - 0.4 * row, 1 - 0.2 * row], [2, 0, row, rng()], [0, 0, 0, 0], [0, 0, 0, 0]);
  }
  for (let c = 0; c < curls; c++) {
    const side = c % 3 === 1 ? 1 : -1;
    for (let i = 0; i < perCurl; i++) {
      const s = (i + 0.5) / perCurl;
      put([s, side, 1.3 + 1.5 * Math.sin(Math.PI * (0.15 + 0.75 * s)), 1], [2, 1, 0.62 + c * 0.2, rng()], [27 + 6 * (c % 4), 0, 0, 0], [0, 0, 0, 0]);
    }
  }
}

function buildFxVertices(count: number): Float32Array {
  const out = new Float32Array(count * 16);
  const rng = createRng(0x0d155e05);
  let n = 0;
  const put: Put = (posSize, rigA, rigB, drift) => {
    if (n >= count) return;
    out.set([...posSize, ...rigA, ...rigB, ...drift], n * 16);
    n += 1;
  };
  buildClaws(put, rng);
  buildSpray(put, rng, SPRAY_DOTS);
  buildWake(put, rng, count - n);
  return out;
}

const VERT_SRC = `${COMMON_VERT_HEADER}
const float PI = 3.14159265;
const float TAU = 6.2831853;
const vec2 KEEL = vec2(430.0, 1290.0);
const vec2 HIP = vec2(480.0, 690.0);
const vec2 NECK = vec2(580.0, 392.0);
const float PHI0 = 1.15;
const float SHEET_FOOT = 0.16;
const float SHEET_SHEAR = 0.24; // The whole splash is blown aft.

float hump(float a, float b, float c, float d, float x) {
  return smoothstep(a, b, x) * (1.0 - smoothstep(c, d, x));
}

vec2 ship(vec2 q) {
  q = turn(q, KEEL, u_p0.x);
  return KEEL + (q - KEEL) * u_p0.w + vec2(u_p0.z, u_p0.y);
}

// Trochoid-like sea surface: sharp crests, broad troughs.
float seaLine(float x) {
  float a = 1.0 - abs(sin(x / 104.0 + u_time * 2.5));
  float b = 1.0 - abs(sin(x / 47.0 + u_time * 3.4 + 0.8));
  return u_p2.y - 34.0 * a * a - 13.0 * b * b;
}

// Unit claw in polar form around the barrel. theta runs from the base, up the back, over the
// crest and down to the lip; negative theta is the trough in front of the wave.
float clawOuter(float theta) {
  float u = max(1.0 - theta / 1.5, 0.0);
  float waist = hump(0.4, 1.2, 1.5, 2.8, theta);
  return 1.0 + 1.25 * u * u - 0.20 * waist + 0.05 * hump(2.6, 3.2, 3.3, 3.9, theta) - 0.10 * smoothstep(3.4, 4.5, theta);
}

float clawInner(float theta, float id) {
  float u = max(0.8 - theta, 0.0) / 1.8;
  float solid = id < 0.5 ? 0.0 : 0.30 * (1.0 - smoothstep(2.4, 4.3, theta));
  return 0.50 - solid + 0.17 * smoothstep(1.4, 4.2, theta) + 0.95 * u * u;
}

// x, y: barrel centre. z: size. w: roll in radians (negative rolls the lip onto the bow).
vec4 clawState(float id) {
  float t = u_time;
  if (id < 0.5) {
    float rise = smoothstep(-0.14, 0.44, t);
    float hit = smoothstep(0.34, 0.70, t);
    float sink = smoothstep(0.62, 1.05, t);
    return vec4(mix(900.0, 806.0, rise) - 78.0 * hit, mix(1330.0, 985.0, rise) + 40.0 * hit + 330.0 * sink,
                mix(120.0, 222.0, rise) - 40.0 * sink, 0.35 - 0.30 * rise - 0.50 * hit);
  }
  if (id < 1.5) {
    float rise = smoothstep(-0.12, 0.34, t);
    float hit = smoothstep(0.28, 0.66, t);
    float sink = smoothstep(0.54, 0.95, t);
    return vec4(640.0 - 70.0 * rise - 60.0 * hit, mix(1400.0, 1290.0, rise) + 20.0 * hit + 150.0 * sink, mix(60.0, 112.0, rise), 0.1 - 0.6 * hit);
  }
  if (id < 2.5) {
    float rise = smoothstep(0.30, 0.74, t);
    float hit = smoothstep(0.66, 1.00, t);
    float sink = smoothstep(0.90, 1.35, t);
    return vec4(870.0 - 50.0 * rise - 70.0 * hit, mix(1420.0, 1265.0, rise) + 20.0 * hit + 190.0 * sink, mix(70.0, 140.0, rise), 0.2 - 0.6 * hit);
  }
  float rise = smoothstep(1.14, 1.60, t);
  float hit = smoothstep(1.50, 1.84, t);
  float sink = smoothstep(1.74, 2.20, t);
  return vec4(880.0 - 60.0 * rise - 70.0 * hit, mix(1420.0, 1225.0, rise) + 30.0 * hit + 220.0 * sink, mix(70.0, 160.0, rise), 0.2 - 0.6 * hit);
}

// x: start, y: moment the lip breaks, z: seconds until the foam is gone.
vec3 clawTimes(float id) {
  if (id < 0.5) return vec3(-0.14, 0.60, 0.42);
  if (id < 1.5) return vec3(-0.12, 0.52, 0.34);
  if (id < 2.5) return vec3(0.30, 0.90, 0.36);
  return vec3(1.14, 1.72, 0.38);
}

// 1.0 where the body of a claw covers point q. The barrel stays open.
float clawCover(float id, vec2 q) {
  vec3 tm = clawTimes(id);
  float on = hump(tm.x + 0.10, tm.x + 0.40, tm.y, tm.y + 0.24, u_time);
  if (on <= 0.0) return 0.0;
  vec4 c = clawState(id);
  vec2 d = turn((q - c.xy) / c.z, vec2(0.0), -c.w);
  float dist = length(d);
  if (dist < 0.01) return 0.0;
  float theta = mod(PHI0 - atan(d.y, d.x), TAU);
  if (theta > 5.1) theta -= TAU;
  float outer = clawOuter(theta);
  float inner = clawInner(theta, id);
  float lip = 1.0 - smoothstep(4.38, 4.50, theta);
  return on * lip * (1.0 - smoothstep(outer - 0.04, outer + 0.02, dist)) * smoothstep(inner - 0.03, inner + 0.05, dist);
}

// Splash state. x, y: foot of the sheet. z: height. w: seconds since it began to drain.
vec4 sprayState() {
  float t = u_time;
  if (t < 1.52) {
    float up = clamp((t - 0.52) / 0.52, 0.0, 1.0);
    float sag = max(t - 0.98, 0.0);
    return vec4(765.0, 1265.0 + 300.0 * sag * sag, 770.0 * up * (2.0 - up), sag);
  }
  float up = clamp((t - 1.58) / 0.42, 0.0, 1.0);
  float sag = max(t - 1.94, 0.0);
  return vec4(765.0, 1400.0 + 300.0 * sag * sag, 420.0 * up * (2.0 - up), sag);
}

// Angle of the sheet at height h. Water near the top arches over, away from the bow.
float sprayLean(float h) {
  return 0.16 + 0.22 * h + 0.80 * h * h;
}

// Clawed upper edge at position a (-1 aft, 1 forward), as a share of the full height.
float sprayTop(float a, float sag) {
  float cell = (a + 1.0) * 2.5;
  float frond = floor(cell);
  float peak = frond < 2.5 ? 0.38 : 0.62;
  float f = cell - frond;
  float spike = f < peak ? f / peak : (1.0 - f) / (1.0 - peak);
  float uneven = 0.86 + 0.14 * cos(frond * 2.2 + 1.6);
  float crown = 1.0 - 0.42 * (a + 0.10) * (a + 0.10);
  float depth = min((u_time < 1.52 ? 0.42 : 0.30) + 0.7 * sag, 0.8);
  return crown * uneven * (1.0 - depth + depth * spike * (0.25 + 0.75 * spike));
}

// 1.0 where the splash covers point q.
float sprayCover(vec2 q) {
  float on = u_time < 1.52 ? hump(0.54, 0.62, 0.90, 1.14, u_time) : hump(1.60, 1.70, 1.88, 2.08, u_time);
  if (on <= 0.0) return 0.0;
  vec4 c = sprayState();
  float size = max(c.z, 1.0);
  vec2 d = vec2(q.x - c.x, c.y - q.y) / size;
  if (d.y < 0.0 || d.y > 1.1) return 0.0;
  d.x += SHEET_SHEAR * d.y * d.y;
  // Invert the sheet mapping with a few fixed-point steps.
  float h = d.y;
  float a = 0.0;
  for (int i = 0; i < 5; i++) {
    float lean = sprayLean(h);
    a = clamp(d.x / (SHEET_FOOT + h * sin(clamp(abs(a), 0.2, 1.0) * lean) / clamp(abs(a), 0.2, 1.0)), -1.1, 1.1);
    h = min(d.y / cos(a * lean), 1.3);
  }
  if (abs(a) >= 1.0) return 0.0;
  return on * smoothstep(0.0, 0.08, h) * (1.0 - smoothstep(-0.02, 0.01, h - sprayTop(a, c.w)));
}

void main() {
  vec2 p = a_posSize.xy;
  float emerge = 1.0;
  float rScale = 1.0;
  float alphaMul = 1.0;

  if (a_drift.w > 0.5) {
    float kind = a_rigA.x;
    float fade = 1.0 - smoothstep(2.30, 2.68, u_time);
    float weight = 1.0;

    if (kind < 0.5) {
      // Breaker claw: draw on from the base, roll over, then fall apart from the lip back.
      float id = a_rigA.y;
      float theta = a_posSize.x;
      vec4 c = clawState(id);
      vec3 tm = clawTimes(id);
      float phi = PHI0 - theta;
      float rho = mix(clawOuter(theta), clawInner(theta, id), a_posSize.y);
      vec2 n = vec2(cos(phi), sin(phi));
      vec2 tang = vec2(n.y, -n.x);
      // Runs of foam travel up every line toward the lip.
      float ripple = 0.022 * sin(theta * 6.0 - u_time * 13.0 + a_posSize.y * 5.0);
      vec2 local = n * (rho + ripple + a_rigB.x) + tang * a_rigB.y;

      float grow = mix(0.2, 5.6, smoothstep(tm.x, tm.x + 0.50, u_time));
      float drawn = smoothstep(0.0, 0.6, grow - theta);
      float breakAt = tm.y + 0.10 * clamp(1.0 - theta / 4.5, 0.0, 1.0) + 0.03 * a_rigA.z;
      float fall = max(u_time - breakAt, 0.0);
      p = c.xy + c.z * turn(local, vec2(0.0), c.w - 0.9 * fall);
      vec2 fling = turn(tang, vec2(0.0), c.w) * c.z * 1.1 + vec2(-90.0, -150.0) * a_drift.x * a_rigA.w;
      p += fling * fall + vec2(0.0, 380.0) * fall * fall;
      emerge = drawn * (1.0 - smoothstep(0.04, tm.z * (1.0 - 0.45 * a_rigA.w), fall));
      if (id < 0.5) emerge *= (1.0 - clawCover(1.0, p)) * (1.0 - clawCover(2.0, p));
      emerge *= 1.0 - sprayCover(p);
      emerge *= 1.0 - smoothstep(20.0, 80.0, p.y - seaLine(p.x));
    } else if (kind < 1.5) {
      // Splash: the sheet shoots up, its claws arch outward, then it tears and rains back down.
      vec4 c = sprayState();
      float a = clamp(a_posSize.x, -0.999, 0.999);
      float bead = a_rigA.y;
      float h = a_posSize.y * sprayTop(a, c.w);
      float ang = a * sprayLean(h);
      float up = h * cos(ang);
      p = c.xy + c.z * vec2(a * SHEET_FOOT + h * sin(ang) - SHEET_SHEAR * up * up, -up);
      p += turn(a_rigB.xy, vec2(0.0), ang) * smoothstep(60.0, 300.0, c.z);
      weight = clamp(0.35 + c.z / 900.0, 0.45, 1.0); // A small sheet needs finer dots.
      float loose = 0.35 + 0.65 * a_rigA.z;
      p += vec2(70.0 * a, 760.0 * c.w * (0.5 + 0.5 * h)) * c.w * loose;
      p += bead * 26.0 * (a_drift.xy - 0.5) * smoothstep(0.2, 1.0, c.z / 400.0);
      float gone = u_time < 1.52 ? 0.50 : 0.42;
      emerge = smoothstep(20.0, 110.0, c.z) * (1.0 - smoothstep(0.12 + 0.18 * h, gone, c.w + 0.10 * a_rigA.z));
      emerge *= 1.0 - clawCover(2.0, p);
      emerge *= 1.0 - smoothstep(-30.0, 30.0, p.y - min(seaLine(p.x), 1450.0));
    } else {
      vec2 cut = ship(vec2(640.0, 1385.0));
      float split = smoothstep(0.75, 1.35, u_time);
      float side = a_posSize.y;
      float s = a_posSize.x;
      if (a_rigA.y < 0.5) {
        // Surface lines that climb into a bow wave on both sides of the stem.
        float row = a_rigA.z;
        float x = cut.x + side * (3.0 + 14.0 * split + (side < 0.0 ? 580.0 : 330.0) * s);
        float level = min(seaLine(x + side * row * 30.0) + 4.0, 1452.0 + 6.0 * sin(x / 31.0 + u_time * 5.0));
        p = vec2(x, level + row * (15.0 + 9.0 * s) - split * 46.0 * exp(-5.0 * s));
        emerge = smoothstep(0.02, 0.35, u_time) * (1.0 - 0.75 * smoothstep(0.55, 1.0, s));
        emerge *= 1.0 - split * smoothstep(0.35, 0.8, s);
      } else {
        // Curls shed from the cutwater.
        float born = a_rigA.z;
        float life = clamp((u_time - born) / 0.95, 0.0, 1.0);
        float size = a_rigB.x * (0.45 + 0.75 * life);
        float x = cut.x + side * (18.0 + 250.0 * life * (1.6 - 0.6 * life));
        float seaY = min(seaLine(x), 1444.0);
        // A miniature breaker: concave back, crest, then a curl that closes on itself.
        float u = min(s / 0.5, 1.0);
        float w = max(s - 0.5, 0.0) / 0.5;
        float a = -2.23 + 4.3 * w;
        float rr = 0.57 * (1.0 - 0.62 * w);
        vec2 curl = s < 0.5 ? vec2(-2.4 + 2.1 * u, 0.7 - 1.6 * u * u) : vec2(0.05, -0.45) + rr * vec2(cos(a), sin(a));
        p = vec2(x, seaY - size * 0.4 - 26.0 * sin(PI * life)) + size * vec2(side, 1.0) * curl;
        emerge = hump(0.0, 0.16, 0.62, 1.0, life);
      }
    }
    // Vignette into the paper before any dot reaches the edge of the sheet.
    emerge *= smoothstep(18.0, 80.0, p.x) * (1.0 - smoothstep(944.0, 1006.0, p.x));
    emerge *= smoothstep(18.0, 80.0, p.y) * (1.0 - smoothstep(1455.0, 1512.0, p.y));
    emerge *= fade;
    rScale = weight * (0.55 + 0.45 * emerge);
  } else if (u_time < 2.75) {
    float isStar = a_rigB.y;
    float first = a_rigB.z;
    float tSince = u_time - a_rigB.w;
    float flight = max(a_drift.z, 0.001);
    float progress = clamp(tSince / flight, 0.0, 1.0);
    vec2 p0 = p;

    if (isStar > 0.5) {
      emerge = first > 0.5 ? smoothstep(0.0, 0.5, u_time) : smoothstep(0.0, 0.5, progress);
      float arc = progress >= 1.0 ? 0.0 : sin(PI * progress);
      float twinkle = 0.5 + 0.5 * sin(u_time * 9.0 + floor(p0.y / 45.0) * 2.1);
      float calm = hump(1.0, 1.4, 2.25, 2.7, u_time);
      rScale = 0.25 + 0.75 * emerge + 0.42 * arc * arc + 0.38 * calm * twinkle * twinkle;
    } else {
      float sail = a_rigA.x;
      float cloth = a_rigA.y;
      float wind = u_p1.x;
      emerge = smoothstep(0.0, 0.2, first > 0.5 ? u_time : tSince);

      if (a_rigA.z > 0.5) {
        float roll = p0.x / 52.0 + u_time * 6.5;
        p += u_p1.z * vec2(-34.0 + 22.0 * cos(roll), -12.0 + 24.0 * sin(roll)) + vec2(0.0, u_p0.y * 0.25);
      } else {
        // Knees and torso flex; the feet, the gripping hand and the ship hold their places.
        float along = dot(p0 - vec2(585.0, 555.0), vec2(190.0, 215.0)) / 82325.0;
        float grip = smoothstep(0.05, 0.95, along) * smoothstep(505.0, 590.0, p0.y);
        float prow = smoothstep(650.0, 690.0, p0.x) * smoothstep(770.0, 800.0, p0.y);
        float rigging = (1.0 - smoothstep(330.0, 450.0, p0.x)) * (1.0 - smoothstep(350.0, 520.0, p0.y));
        float body = (1.0 - max(sail, rigging)) * (1.0 - max(grip * (1.0 - smoothstep(780.0, 830.0, p0.y)), prow));
        float bend = body * (1.0 - smoothstep(800.0, 1190.0, p0.y));
        float knee = body * (hump(770.0, 880.0, 890.0, 1090.0, p0.y) * smoothstep(490.0, 540.0, p0.x)
                           + hump(850.0, 980.0, 1000.0, 1190.0, p0.y) * (1.0 - smoothstep(400.0, 460.0, p0.x)));
        float torso = body * (1.0 - smoothstep(430.0, 760.0, p0.y));

        float uSail = clamp((p0.y - 65.0) / 360.0, 0.0, 1.0);
        float belly = sin(PI * clamp(uSail * 0.92 + 0.08, 0.0, 1.0));
        float guard = smoothstep(32.0, 125.0, p0.x);
        float sailWave = sin(u_time * 3.6 - uSail * 2.6);
        p.x += sail * wind * belly * (14.0 * sailWave - 28.0 * guard * (0.45 + 0.55 * sailWave));
        p.x += sail * wind * 7.0 * guard * uSail * sin(u_time * 6.4 - uSail * 4.4);
        p.y -= sail * wind * 12.0 * belly * cos(u_time * 3.6 - uSail * 2.2);

        float c1 = p0.x / 72.0 - p0.y / 190.0 + u_time * 5.6;
        float c2 = p0.x / 38.0 - p0.y / 120.0 + u_time * 9.0;
        float dx = (11.0 * sin(c1) + 3.5 * sin(c2)) * wind * cloth;
        p.x += dx < 0.0 ? dx * smoothstep(22.0, 85.0, p0.x) : dx;
        p.y += (24.0 * cos(c1) + 6.0 * cos(c2)) * wind * cloth;
        float c3 = p0.x / 58.0 + p0.y / 135.0 + u_time * 6.2;
        p += vec2(5.5 * sin(c3), 10.5 * cos(c3)) * wind * a_rigB.x;

        p = turn(p, NECK, u_p1.y * a_rigA.w);
        p = turn(p, HIP, u_p2.x * torso);
        p += u_p1.w * (vec2(0.10, 1.0) * bend + vec2(0.42, 0.0) * knee);
        p = ship(p);
      }
      float left = 1.0 - progress;
      p += first > 0.5 ? vec2(0.0) : a_drift.xy * left * left * left;
      rScale = 0.5 + 0.5 * emerge;

      // Water in front of the drawing.
      if (a_rigA.z > 0.5) emerge *= smoothstep(0.85, 1.25, u_time);
      else emerge *= 1.0 - smoothstep(-6.0, 26.0, p.y - seaLine(p.x));
      if (u_time < 2.3) {
        // Reveal dot by dot, so the hull never turns into a flat grey ghost.
        float cover = max(max(clawCover(0.0, p), clawCover(1.0, p)), max(clawCover(2.0, p), clawCover(3.0, p)));
        cover = max(cover, sprayCover(p));
        float grain = 0.8 * fract(sin(dot(p0, vec2(12.9898, 78.233))) * 437.585);
        emerge *= 1.0 - smoothstep(grain, grain + 0.2, cover);
      }
    }
  }
${COMMON_VERT_FOOTER}`;

export const odysseusRisingSurf: StippleVariant = {
  id: "odysseus-rising-surf",
  figure: "odysseus",
  title: "3. Breaking Surf Emergence",
  subtitle: "Engraved wave claws smash the bow, then the ship climbs out of the surf",
  author: "Claude Code · Opus 5.6",
  duration: 3.2,
  dissolveStart: 2.8,
  fxCount: FX_COUNT,
  buildFxVertices,
  vertSrc: VERT_SRC,
  uploadUniforms(gl, u, t) {
    gl.uniform4f(u.uP0, keys(t, PITCH_KEYS) * DEG2RAD, keys(t, HEAVE_KEYS), keys(t, SURGE_KEYS), keys(t, SCALE_KEYS));
    gl.uniform4f(u.uP1, keys(t, WIND_KEYS), keys(t, GAZE_KEYS) * DEG2RAD, keys(t, FOAM_KEYS), keys(t, CROUCH_KEYS));
    gl.uniform4f(u.uP2, keys(t, LEAN_KEYS) * DEG2RAD, keys(t, SEA_KEYS), 0, 0);
  },
};
