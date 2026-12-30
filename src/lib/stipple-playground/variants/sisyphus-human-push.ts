// Sisyphus as a person moving a weight he can barely move: coil, heave, slip, heave again.
//
// The drawing is posed by a small skeleton in the vertex shader. Feet stay planted while the hips
// drive, knees and elbows are solved with two-bone IK, and the palms stay on the stone. The stone's
// light and outline stay put while its rock grain (the FX dots) turns underneath them.

import {
  COMMON_VERT_FOOTER,
  COMMON_VERT_HEADER,
  DEG2RAD,
  createRng,
  smooth,
  type StippleVariant,
} from "../types";

type Ease = "soft" | "drive" | "fall";
type Key = readonly [time: number, value: number, ease?: Ease];

const REST_AT = 2.74;

/** Like keys(), but each key can say how it is reached: "drive" bursts early, "fall" gathers speed. */
function track(t: number, points: readonly Key[]): number {
  if (t <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [t1, v1, ease = "soft"] = points[i];
    if (t >= t1) continue;
    const [t0, v0] = points[i - 1];
    let u = (t - t0) / (t1 - t0);
    if (ease === "drive") u = 1 - Math.pow(1 - u, 1.6);
    else if (ease === "fall") u = Math.pow(u, 1.35);
    return v0 + (v1 - v0) * smooth(0, 1, u);
  }
  return points[points.length - 1][1];
}

// Distances are source pixels down the slope, so 0 is the finished drawing.
// The hips lead every heave and the stone breaks loose about 0.08s later.
const STONE_KEYS: readonly Key[] = [[0, 158], [0.4, 166], [0.48, 166], [0.96, 44, "drive"], [1.02, 43], [1.38, 98, "fall"], [1.48, 100], [2.66, 0]];
const ROLL_KEYS: readonly Key[] = [[0, -96], [0.4, -98], [0.48, -98], [0.96, -43, "drive"], [1.02, -42], [1.38, -60, "fall"], [1.48, -60.5], [2.66, 0]];
const HIP_KEYS: readonly Key[] = [[0, 108], [0.36, 124], [0.42, 124], [0.86, 45, "drive"], [1.02, 43], [1.4, 88, "fall"], [1.46, 90], [2.56, 0, "drive"]];
const CROUCH_KEYS: readonly Key[] = [[0, 34], [0.38, 48], [0.82, 1, "drive"], [1.02, 2], [1.4, 40, "fall"], [1.46, 42], [2.1, 1, "drive"], [2.5, 0]];
const LEAN_KEYS: readonly Key[] = [[0, 12], [0.38, 16], [0.84, -1.5, "drive"], [1.02, -2], [1.42, 12, "fall"], [2.02, -2.5, "drive"], [2.6, 0]];
const HUNCH_KEYS: readonly Key[] = [[0, 13], [0.38, 17], [0.86, 0, "drive"], [1.02, 1], [1.42, 14, "fall"], [2.04, -2, "drive"], [2.6, 0]];
const HEAD_KEYS: readonly Key[] = [[0, 22], [0.38, 28], [0.94, 3, "drive"], [1.04, 6], [1.42, 24, "fall"], [2.1, -4, "drive"], [2.64, 0]];
const BACK_FOOT_KEYS: readonly Key[] = [[0, 40], [1.04, 40], [1.36, 52, "fall"], [1.74, 52], [2.14, 0]];
const FRONT_FOOT_KEYS: readonly Key[] = [[0, 64], [1.04, 64], [1.36, 84, "fall"], [1.52, 84], [1.88, 0]];
const CLOTH_AMP_KEYS: readonly Key[] = [[0, 0.55], [0.38, 0.4], [0.8, 1.15], [1.2, 0.8], [1.9, 1.1], [2.4, 0.3], [2.68, 0]];
const CLOTH_DRAG_KEYS: readonly Key[] = [[0, 0.1], [0.4, 0], [0.74, 1], [1.04, 0.35], [1.4, -0.45], [1.82, 1], [2.3, 0.25], [2.68, 0]];

const GRAIN_COUNT = 1300;
const RIM_COUNT = 150;

const KIND_GRAIN = 0;
const KIND_RIM = 1;
const KIND_DUST = 2;
const KIND_PEBBLE = 3;

function buildFxVertices(count: number): Float32Array {
  const out = new Float32Array(count * 16);
  const rng = createRng(0x515f);
  const span = (a: number, b: number) => a + (b - a) * rng();
  let n = 0;

  const put = (values: readonly number[]) => {
    if (n < count) out.set(values, n * 16);
    n++;
  };
  // u, v: position on the stone's face (unit disc) in the finished drawing, lifted onto the sphere.
  const grain = (u: number, v: number, r: number, alpha: number) => {
    const d = Math.hypot(u, v);
    const k = d > 0.985 ? 0.985 / d : 1;
    const x = u * k;
    const y = v * k;
    put([0, 0, r, alpha, x, y, Math.sqrt(Math.max(0, 1 - x * x - y * y)), 0, KIND_GRAIN, rng(), 0, 0, 0, 0, 0, 1]);
  };

  // Outline for the part of the stone that the finished drawing crops away.
  for (let i = 0; i < RIM_COUNT; i++) {
    const row = i % 3;
    const angle = (-83 + 66 * ((i + rng() * 0.5) / RIM_COUNT)) * DEG2RAD;
    put([0, 0, row === 0 ? 2.3 : span(1.3, 1.9), 0.9, angle, 1 - row * 0.02 - rng() * 0.012, 0, 0, KIND_RIM, rng(), 0, 0, 0, 0, 0, 1]);
  }

  // Five long fissures, three dots wide at the rim and thinning inwards. Bold and unevenly spaced,
  // so the eye can follow each one round the stone.
  for (const [startDeg, swing, inner] of [[112, 0.42, 0.2], [166, -0.38, 0.3], [214, 0.5, 0.12], [268, -0.42, 0.34], [326, 0.45, 0.2]]) {
    const phase = span(0, 6.28);
    for (let i = 0; i < 130; i++) {
      const branch = i >= 96;
      const s = branch ? (i - 96) / 34 : i / 96;
      const along = branch ? 0.38 + s * 0.34 : s;
      const rad = 0.97 + (inner - 0.97) * along;
      const jag = 0.045 * Math.sin(along * 11 + phase) + 0.016 * Math.sin(along * 29 + phase * 2);
      const a = startDeg * DEG2RAD + swing * along + jag + (branch ? 0.62 * s : 0);
      const width = ((i % 3) - 1) * 0.0125 * (1 - 0.75 * s) * (branch ? 0.6 : 1);
      grain(rad * Math.cos(a) - width * Math.sin(a), rad * Math.sin(a) + width * Math.cos(a), span(2.3, 3.3) * (1 - 0.35 * s), 0.96);
    }
  }

  // Craters: a dark crescent and a thinner far lip.
  for (const [deg, dist, size] of [[140, 0.6, 0.13], [192, 0.7, 0.12], [242, 0.62, 0.15], [298, 0.66, 0.13]]) {
    const cx = dist * Math.cos(deg * DEG2RAD);
    const cy = dist * Math.sin(deg * DEG2RAD);
    for (let i = 0; i < 80; i++) {
      const lip = i >= 58;
      const a = (lip ? 165 + (i - 58) * 7.5 : span(-30, 150)) * DEG2RAD;
      const q = lip ? span(0.97, 1.03) : 1 - 0.42 * rng() * Math.sin((a + 0.52) / 1.0);
      grain(cx + size * q * Math.cos(a), cy + size * 0.8 * q * Math.sin(a), lip ? 1.7 : span(1.9, 2.8), 0.92);
    }
  }

  // Short engraved strokes between the landmarks.
  while (n < GRAIN_COUNT) {
    const a = span(80, 372) * DEG2RAD;
    const d = Math.sqrt(span(0.05, 0.86));
    const dir = a + 1.1 + span(-0.25, 0.25);
    const size = span(1.2, 1.9);
    for (let i = 0; i < 9 && n < GRAIN_COUNT; i++) {
      grain(d * Math.cos(a) + i * 0.0125 * Math.cos(dir), d * Math.sin(a) + i * 0.0125 * Math.sin(dir), size * (1 - i * 0.05), 0.85);
    }
  }

  // Dust and pebbles: [share, x0, y0, x1, y1, birth from, birth to, strength].
  const bursts = [
    [0.1, 62, 1366, 150, 1336, 0.45, 0.56, 0.9],      // back foot plants for heave 1
    [0.14, 432, 1168, 522, 1122, 0.45, 0.58, 0.9],    // front heel plants for heave 1
    [0.11, 58, 1372, 145, 1342, 1.05, 1.36, 0.9],     // back heel skids
    [0.3, 412, 1180, 512, 1130, 1.05, 1.38, 1.25],    // front heel skids and braces
    [0.21, 740, 912, 880, 832, 1.06, 1.38, 1.15],     // stone grinds back over its contact patch
    [0.06, 58, 1372, 145, 1342, 1.49, 1.6, 1],        // back foot drives heave 2
    [0.08, 750, 906, 890, 826, 1.52, 1.72, 0.9],      // stone breaks loose again
  ] as const;
  const loose = Math.max(0, count - n);
  let quota = n;
  bursts.forEach(([share, x0, y0, x1, y1, from, to, power], index) => {
    quota = index === bursts.length - 1 ? count : quota + Math.round(share * loose);
    while (n < quota) {
      const u = rng();
      const birth = span(from, to);
      const pebble = rng() < 0.24;
      const life = Math.min(pebble ? span(0.6, 1.05) : span(0.55, 1.05), 2.66 - birth);
      put([
        x0 + (x1 - x0) * u, y0 + (y1 - y0) * u,
        pebble ? span(2.6, 5) : span(1.7, 3.3), pebble ? 0.95 : span(0.6, 0.95),
        (pebble ? span(60, 300) : span(80, 720) * rng()) * power,  // speed down the slope
        (pebble ? span(120, 330) : span(60, 420) * rng()) * power,            // speed off the slope
        birth, life,
        pebble ? KIND_PEBBLE : KIND_DUST, rng(), 0, 0,
        span(-1, 1), span(2, 5), 0, 1,
      ]);
    }
  });
  return out;
}

const vertSrc = `${COMMON_VERT_HEADER}
#define climb u_p0.x
#define roll u_p0.y
#define hipBack u_p0.z
#define crouch u_p0.w
#define lean u_p1.x
#define hunch u_p1.y
#define nod u_p1.z
#define clothAmp u_p1.w
#define clothDrag u_p3.x
#define grainInk u_p3.y
#define moving u_p3.z

const vec2 SLOPE_DOWN = vec2(-0.835, 0.550);
const vec2 SLOPE_NORMAL = vec2(0.550, 0.835);
const vec2 STONE_C = vec2(895.0, 455.0);

// Joints of the finished drawing.
const vec2 HIP = vec2(470.0, 775.0);
const vec2 NECK = vec2(488.0, 520.0);
const vec2 N_SHOULDER = vec2(520.0, 562.0);
const vec2 N_ELBOW = vec2(642.0, 606.0);
const vec2 N_WRIST = vec2(768.0, 588.0);
const vec2 F_SHOULDER = vec2(556.0, 535.0);
const vec2 F_ELBOW = vec2(618.0, 545.0);
const vec2 F_WRIST = vec2(688.0, 468.0);
const vec2 B_HIP = vec2(440.0, 830.0);
const vec2 B_KNEE = vec2(300.0, 1030.0);
const vec2 B_ANKLE = vec2(118.0, 1250.0);
const vec2 L_HIP = vec2(495.0, 812.0);
const vec2 L_KNEE = vec2(638.0, 818.0);
const vec2 L_ANKLE = vec2(562.0, 1040.0);

float cross2(vec2 a, vec2 b) { return a.x * b.y - a.y * b.x; }

// Middle joint of a two-bone limb. Keeps the drawing's bend direction; stretches rather than detach.
vec2 solveJoint(vec2 a0, vec2 m0, vec2 b0, vec2 a, vec2 b) {
  float l1 = length(m0 - a0);
  float l2 = length(b0 - m0);
  vec2 ab = b - a;
  float d = max(length(ab), abs(l1 - l2) + 6.0);
  float stretch = max(1.0, d / (l1 + l2));
  l1 *= stretch;
  l2 *= stretch;
  float along = (l1 * l1 - l2 * l2 + d * d) / (2.0 * d);
  float off = sqrt(max(l1 * l1 - along * along, 0.0));
  vec2 dir = ab / max(length(ab), 1.0);
  float side = cross2(b0 - a0, m0 - a0) < 0.0 ? -1.0 : 1.0;
  return a + dir * along + vec2(-dir.y, dir.x) * off * side;
}

// Carry a point with a bone from its drawn position to its posed position.
vec2 onBone(vec2 q, vec2 a0, vec2 b0, vec2 a, vec2 b) {
  vec2 u0 = b0 - a0;
  vec2 u1 = b - a;
  float l0 = length(u0);
  float l1 = max(length(u1), 1.0);
  u0 /= l0;
  u1 /= l1;
  vec2 d = q - a0;
  return a + u1 * dot(d, u0) * (l1 / l0) + vec2(-u1.y, u1.x) * cross2(u0, d);
}

float pastJoint(vec2 q, vec2 a0, vec2 m0, vec2 b0, float soft) {
  return smoothstep(-soft, soft, dot(q - m0, normalize(normalize(m0 - a0) + normalize(b0 - m0))));
}

// 1 inside a limb of the given radius, 0 outside.
float cover(vec2 q, vec2 a, vec2 b, float radius) {
  vec2 ab = b - a;
  float h = clamp(dot(q - a, ab) / max(dot(ab, ab), 1.0), 0.0, 1.0);
  return 1.0 - smoothstep(radius - 5.0, radius + 3.0, length(q - a - ab * h));
}

vec2 poseTorso(vec2 q, float w) {
  float chest = 1.0 - smoothstep(500.0, 740.0, q.y);
  vec2 bent = turn(q, HIP, w * (lean + hunch * chest));
  bent = mix(bent, HIP + (bent - HIP) * (1.0 - 0.0016 * crouch), w);
  return bent + SLOPE_DOWN * hipBack + SLOPE_NORMAL * crouch;
}

float stoneRadius(float a) {
  return 326.0 - 41.0 * cos(2.0 * a) - 19.0 * sin(2.0 * a) + 7.5 * sin(a);
}
float lumps(float a) {
  return 8.0 * sin(3.0 * a + 0.8) + 6.0 * sin(5.0 * a + 2.1) + 3.5 * sin(11.0 * a);
}
// How far the outline sits from the drawn outline once the stone has turned.
float outlineShift(float a) { return lumps(a - roll) - lumps(a); }

void main() {
  vec2 p0 = a_posSize.xy;
  vec2 p = p0;
  float emerge = 1.0;
  float rScale = 1.0;
  float alphaMul = 1.0;

  vec2 stoneMove = SLOPE_DOWN * climb;
  vec2 stoneC = STONE_C + stoneMove;

  vec2 nShoulder = poseTorso(N_SHOULDER, 1.0);
  vec2 nWrist = N_WRIST + stoneMove;
  vec2 nElbow = solveJoint(N_SHOULDER, N_ELBOW, N_WRIST, nShoulder, nWrist);
  vec2 fShoulder = poseTorso(F_SHOULDER, 1.0);
  vec2 fWrist = F_WRIST + stoneMove;
  vec2 fElbow = solveJoint(F_SHOULDER, F_ELBOW, F_WRIST, fShoulder, fWrist);
  vec2 pelvis = SLOPE_DOWN * hipBack + SLOPE_NORMAL * crouch;
  vec2 bHip = B_HIP + pelvis;
  vec2 bAnkle = B_ANKLE + SLOPE_DOWN * u_p2.x - vec2(0.0, u_p2.y);
  vec2 bKnee = solveJoint(B_HIP, B_KNEE, B_ANKLE, bHip, bAnkle);
  vec2 lHip = L_HIP + pelvis;
  vec2 lAnkle = L_ANKLE + SLOPE_DOWN * u_p2.z - vec2(0.0, u_p2.w);
  vec2 lKnee = solveJoint(L_HIP, L_KNEE, L_ANKLE, lHip, lAnkle);
  vec2 neck = poseTorso(NECK, 1.0);
  float headTurn = lean + hunch + nod;
  vec2 headC = neck + turn(vec2(12.0, -68.0), vec2(0.0), headTurn);

  bool isFx = a_drift.w > 0.5;
  float kind = a_rigB.x;
  // The drawing tags the shadow under the far forearm as stone. It belongs to the arm.
  bool armShadow = !isFx && a_rigA.x > 0.5 && p0.x < 684.0 && p0.y > 516.0 && p0.y < 582.0;
  bool onStone = isFx ? kind < 1.5 : (a_rigA.x > 0.5 && !armShadow);

  if (isFx && kind < 0.5) {
    // Rock grain, fixed to the turning sphere. The axis tips towards us so grain rounds the edge.
    vec3 k = normalize(vec3(-0.20, -0.16, 1.0));
    vec3 n = a_rigA.xyz;
    float c = cos(roll);
    n = n * c + cross(k, n) * sin(roll) + k * dot(k, n) * (1.0 - c);
    float a = atan(n.y, n.x + 0.0001);
    float d = length(n.xy);
    p = stoneC + n.xy * (stoneRadius(a) * 0.975 + outlineShift(a) * smoothstep(0.55, 1.0, d));
    float light = clamp(dot(n, normalize(vec3(-0.25, -0.85, 0.46))), 0.0, 1.0);
    rScale = mix(1.18, 0.86, light) * (0.72 + 0.28 * n.z);
    alphaMul = grainInk * smoothstep(0.03, 0.20, n.z) * mix(1.0, 0.82, light);
    alphaMul *= 1.0 - smoothstep(286.0, 304.0, dot(p - stoneC, SLOPE_NORMAL));
    alphaMul *= 1.0 - smoothstep(950.0, 1004.0, p.x);
  } else if (isFx && kind < 1.5) {
    float a = a_rigA.x;
    p = stoneC + vec2(cos(a), sin(a)) * (stoneRadius(a) + outlineShift(a)) * a_rigA.y;
    alphaMul = grainInk * smoothstep(8.0, 60.0, climb) * (1.0 - smoothstep(950.0, 1004.0, p.x));
  } else if (isFx) {
    float age = u_time - a_rigA.z;
    float life = max(a_rigA.w, 0.05);
    float u = clamp(age / life, 0.0, 1.0);
    if (age <= 0.0 || u >= 1.0) {
      alphaMul = 0.0;
    } else if (kind < 2.5) {
      // Dust: thrown out, stopped by the air, then left hanging.
      float slow = (1.0 - exp(-a_drift.y * age)) / a_drift.y;
      p += SLOPE_DOWN * a_rigA.x * slow - SLOPE_NORMAL * (a_rigA.y * slow + 10.0 * age);
      p += 9.0 * u * vec2(sin(age * 6.0 + a_rigB.y * 6.28), cos(age * 5.0 + a_rigB.y * 9.0)) * a_drift.x;
      rScale = 0.8 + 0.5 * u;
      alphaMul = smoothstep(0.0, 0.06, u) * (1.0 - smoothstep(0.45, 1.0, u));
    } else {
      // Pebbles: one flight, one smaller bounce, then rolling downhill.
      float g = 1500.0;
      float t1 = 2.0 * a_rigA.y / g;
      float t2 = t1 * 0.45;
      float h = 0.0;
      if (age < t1) h = a_rigA.y * age - 0.5 * g * age * age;
      else if (age < t1 + t2) h = a_rigA.y * 0.45 * (age - t1) - 0.5 * g * (age - t1) * (age - t1);
      p += SLOPE_DOWN * (a_rigA.x * age + 130.0 * age * age) - SLOPE_NORMAL * max(h, 0.0);
      alphaMul = 1.0 - smoothstep(0.62, 1.0, u);
    }
    float feet = max(cover(p, bAnkle + vec2(-34.0, 28.0), bAnkle + vec2(70.0, 62.0), 34.0),
                     cover(p, lAnkle + vec2(-14.0, 26.0), lAnkle + vec2(88.0, 6.0), 32.0));
    feet = max(feet, max(cover(p, lKnee, lAnkle, 40.0), cover(p, bKnee, bAnkle, 40.0)));
    alphaMul *= 1.0 - feet;
    alphaMul *= smoothstep(12.0, 34.0, p.x) * (1.0 - smoothstep(2.50, 2.70, u_time));
  } else {
    float first = a_rigB.z;
    // The figure gathers faster than the drawing data asks, so the coil reads from the start.
    float tSince = u_time - (first > 0.5 ? 0.0 : a_rigB.w * 0.36);
    if (tSince < 0.0) {
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 0.0; v_alpha = 0.0; return;
    }
    emerge = smoothstep(0.0, 0.16, tSince);
    rScale = 0.50 + 0.50 * emerge;

    float upper = a_rigA.y;
    float cloth = a_rigB.x;
    float ground = a_rigB.y;

    if (onStone) {
      vec2 d = p0 - STONE_C;
      float a = atan(d.y, d.x + 0.0001);
      float edge = length(d) / stoneRadius(a);
      float turned = abs(roll);
      float face = (1.0 - smoothstep(0.72, 0.84, edge)) * (1.0 - smoothstep(520.0, 610.0, p0.y));
      // Drawn grain only shows for the last few degrees, when it rolls into its final place.
      p = turn(p0, STONE_C, roll * face);
      p += normalize(d) * outlineShift(a) * smoothstep(0.62, 1.0, edge);
      float under = smoothstep(730.0, 965.0, p0.x) * smoothstep(470.0, 620.0, p0.y);
      p += stoneMove * (1.0 - under);
      alphaMul = 1.0 - face * smoothstep(0.10, 0.42, turned);
      // The shaded side keeps its light, but its patches of tone travel with the rock.
      vec2 q = turn(d, vec2(0.0), -roll);
      float patches = sin(q.x * 0.030 + 1.6 * sin(q.y * 0.021)) * sin(q.y * 0.034 + 1.2 * sin(q.x * 0.017) + 1.0);
      rScale *= 1.0 + 0.25 * under * climb / 160.0;
      rScale *= 1.0 + 0.38 * patches * smoothstep(0.02, 0.35, turned) * (1.0 - face);
    } else if (ground > 0.5) {
      float feet = max(cover(p, bAnkle + vec2(-20.0, 45.0), bAnkle + vec2(80.0, 66.0), 26.0),
                       cover(p, lAnkle + vec2(-14.0, 34.0), lAnkle + vec2(92.0, 14.0), 24.0));
      alphaMul = 1.0 - feet * moving;
    } else {
      p = poseTorso(p0, upper);

      float headW = (1.0 - smoothstep(488.0, 532.0, p0.y)) * smoothstep(366.0, 392.0, p0.x) * (1.0 - step(601.0, p0.x));
      bool nearSide = p0.x >= 742.0 || p0.y > 560.0;
      bool farArm = armShadow || !nearSide && p0.y < 561.0 && (p0.x > 601.0 || (p0.x > 577.0 && p0.y > 509.0));
      float armW = 0.0;
      if (farArm) {
        vec2 q = onBone(p0, F_SHOULDER, F_ELBOW, fShoulder, fElbow);
        q = mix(q, onBone(p0, F_ELBOW, F_WRIST, fElbow, fWrist), pastJoint(p0, F_SHOULDER, F_ELBOW, F_WRIST, 14.0));
        q = mix(q, p0 + stoneMove, smoothstep(-22.0, 22.0, dot(p0 - F_WRIST, normalize(F_WRIST - F_ELBOW))));
        p = q;
        headW = 0.0;
        float skull = cover(p, headC - vec2(22.0, 0.0), headC + vec2(22.0, 6.0), 70.0);
        float chest = max(cover(p, mix(nShoulder, HIP + pelvis, 0.2), HIP + pelvis, 84.0), cover(p, nShoulder, nElbow, 30.0));
        alphaMul *= 1.0 - max(skull, chest) * moving;
      } else {
        armW = smoothstep(528.0, 588.0, p0.x) * smoothstep(528.0, 552.0, p0.y + step(735.0, p0.x) * 200.0)
             * (1.0 - smoothstep(632.0, 652.0, p0.y));
        if (armW > 0.0) {
          vec2 q = onBone(p0, N_SHOULDER, N_ELBOW, nShoulder, nElbow);
          q = mix(q, onBone(p0, N_ELBOW, N_WRIST, nElbow, nWrist), pastJoint(p0, N_SHOULDER, N_ELBOW, N_WRIST, 26.0));
          q = mix(q, p0 + stoneMove, smoothstep(-34.0, 14.0, p0.x - N_WRIST.x));
          p = mix(p, q, armW);
        }
        p = mix(p, neck + turn(p0 - NECK, vec2(0.0), headTurn), headW * (1.0 - armW));
      }

      float backW = a_rigA.z * (1.0 - 0.6 * cloth);
      if (backW > 0.0) {
        vec2 q = onBone(p0, B_HIP, B_KNEE, bHip, bKnee);
        q = mix(q, onBone(p0, B_KNEE, B_ANKLE, bKnee, bAnkle), pastJoint(p0, B_HIP, B_KNEE, B_ANKLE, 55.0));
        q = mix(q, p0 + bAnkle - B_ANKLE, smoothstep(1205.0, 1275.0, p0.y));
        p = mix(p, q, backW);
      }
      float frontW = a_rigA.w;
      if (frontW > 0.0) {
        vec2 q = onBone(p0, L_HIP, L_KNEE, lHip, lKnee);
        q = mix(q, onBone(p0, L_KNEE, L_ANKLE, lKnee, lAnkle), pastJoint(p0, L_HIP, L_KNEE, L_ANKLE, 42.0));
        q = mix(q, p0 + lAnkle - L_ANKLE, smoothstep(1000.0, 1050.0, p0.y));
        p = mix(p, q, frontW);
      }

      // The near forearm passes in front of the chest and the raised thigh.
      if (armW < 0.5 && !farArm) {
        float arm = max(cover(p, mix(nShoulder, nElbow, 0.65), nElbow, 27.0), cover(p, nElbow, nWrist, 26.0));
        alphaMul *= 1.0 - arm * moving;
      }

      // Cloak: trails the body, then swings past it when he stops or slides.
      float phase = p0.x / 74.0 + p0.y / 150.0 + u_time * 5.4;
      float tail = cloth * cloth;
      p.x += cloth * hipBack * 0.30;
      p += clothAmp * cloth * vec2(9.0 * sin(phase), 19.0 * cos(phase) + 6.0 * sin(phase * 1.9));
      p += clothDrag * tail * vec2(-26.0, -30.0 + 0.05 * (p0.y - 750.0));
    }

    float flight = max(a_drift.z * 0.45, 0.001);
    float left = first > 0.5 ? 0.0 : 1.0 - clamp(tSince / flight, 0.0, 1.0);
    p += a_drift.xy * left * left * left;

    // Ease anything heading for the left edge to a stop inside it.
    float soft = p.x < 62.0 ? 20.0 + 42.0 * exp((p.x - 62.0) / 42.0) : p.x;
    p.x = mix(p.x, soft, moving);
  }

  if (onStone) {
    float body = max(cover(p, nElbow, nWrist, 27.0), cover(p, nShoulder, nElbow, 32.0));
    body = max(body, cover(p, nWrist + vec2(8.0, -10.0), nWrist + vec2(34.0, -72.0), 34.0));
    body = max(body, cover(p, fElbow, fWrist, 27.0));
    body = max(body, cover(p, fWrist + vec2(0.0, -8.0), fWrist + vec2(18.0, -62.0), 27.0));
    body = max(body, cover(p, headC - vec2(22.0, 0.0), headC + vec2(22.0, 6.0), 72.0));
    body = max(body, cover(p, neck, nShoulder, 50.0));
    body = max(body, cover(p, mix(nShoulder, HIP + pelvis, 0.2), HIP + pelvis, 84.0));
    body = max(body, cover(p, lHip, lKnee, 46.0));
    body = max(body, cover(p, lKnee, lAnkle, 42.0));
    alphaMul *= 1.0 - body * (isFx ? 1.0 : moving);
  }

  // Every track has already reached zero here. This only drops the last float rounding.
  if (u_time >= ${REST_AT.toFixed(2)}) {
    if (isFx) alphaMul = 0.0;
    else { p = p0; emerge = 1.0; rScale = 1.0; alphaMul = 1.0; }
  }
${COMMON_VERT_FOOTER}`;

/** One step: a foot comes off the slope and lands again between two times. */
function step(t: number, from: number, to: number, height: number): number {
  const u = Math.max(0, Math.min(1, (t - from) / (to - from)));
  return height * Math.pow(Math.sin(Math.PI * u), 2);
}

export const sisyphusHumanPush: StippleVariant = {
  id: "sisyphus-human-push",
  figure: "sisyphus",
  title: "3. Human Weight-Transfer Push",
  subtitle: "Coils low, drives off the back leg, loses ground, braces, then heaves the turning stone home",
  author: "Claude Code · Opus 5.6",
  duration: 3.2,
  dissolveStart: 2.8,
  fxCount: 2200,
  buildFxVertices,
  vertSrc,
  uploadUniforms(gl, u, t) {
    // Muscles shake while he holds the load at the bottom of each push.
    const strain = smooth(0.2, 0.4, t) * (1 - smooth(0.44, 0.56, t)) + smooth(1.12, 1.34, t) * (1 - smooth(1.46, 1.62, t));
    const shake = strain * (1.6 * Math.sin(t * 71) + 0.9 * Math.sin(t * 113));
    gl.uniform4f(u.uP0, track(t, STONE_KEYS), track(t, ROLL_KEYS) * DEG2RAD, track(t, HIP_KEYS) + shake, track(t, CROUCH_KEYS));
    gl.uniform4f(u.uP1, track(t, LEAN_KEYS) * DEG2RAD, track(t, HUNCH_KEYS) * DEG2RAD, track(t, HEAD_KEYS) * DEG2RAD, track(t, CLOTH_AMP_KEYS));
    gl.uniform4f(u.uP2, track(t, BACK_FOOT_KEYS), step(t, 1.74, 2.14, 20), track(t, FRONT_FOOT_KEYS), step(t, 1.52, 1.88, 40));
    gl.uniform4f(u.uP3, track(t, CLOTH_DRAG_KEYS), smooth(0.02, 0.22, t) * (1 - smooth(2.12, 2.68, t)), 1 - smooth(2.2, 2.7, t), 0);
  },
};
