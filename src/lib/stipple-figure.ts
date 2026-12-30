// Raw WebGL point-sprite live renderer for all four Stippling figures
// (Icarus, Odysseus, Prometheus, Sisyphus).
// Decodes /sketches/stipple/dots/<name>.bin once into a static GPU VBO and renders
// each figure's articulated 2.5D choreography in 1 draw call with zero idle burn.

const DEG2RAD = Math.PI / 180;

export const FIGURE_DURATION = 3.2;
export const FIGURE_DISSOLVE_START = 2.8;
export const FIGURE_DISSOLVE_DURATION = 0.25;

// Back-compat aliases
export const ICARUS_DURATION = FIGURE_DURATION;
export const ICARUS_DISSOLVE_START = FIGURE_DISSOLVE_START;
export const ICARUS_DISSOLVE_DURATION = FIGURE_DISSOLVE_DURATION;

export type StippleFigureName = "icarus" | "odysseus" | "prometheus" | "sisyphus";

const VALID_FIGURES = new Set<string>(["icarus", "odysseus", "prometheus", "sisyphus"]);

export function isStippleFigure(name: string | undefined): name is StippleFigureName {
  return !!name && VALID_FIGURES.has(name);
}

export interface FigureData {
  name: StippleFigureName;
  count: number;
  width: number;
  height: number;
  vertices: Float32Array; // 16 floats per dot (4 vec4 attributes)
}

const cachedPromises = new Map<StippleFigureName, Promise<FigureData>>();

function smooth(a: number, b: number, x: number): number {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

function keys(t: number, points: readonly (readonly [number, number])[]): number {
  let idx = 0;
  for (let i = 0; i < points.length - 1; i++) {
    if (t >= points[i][0]) idx = i;
  }
  const [t0, v0] = points[idx];
  const [t1, v1] = points[Math.min(idx + 1, points.length - 1)];
  if (t1 === t0) return v1;
  return v0 + (v1 - v0) * smooth(t0, t1, t);
}

// ============================================================================
// 1. ICARUS — 2-joint bird-wing rig (Shoulder -> Wrist -> Primaries + cupping)
// ============================================================================
const IC_SH_KEYS = [[0, 18], [0.3, 26], [0.54, 17], [1.0, -24], [1.46, 26], [1.72, 13], [2.22, -18], [2.72, 0]] as const;
const IC_WR_KEYS = [[0, -32], [0.3, -38], [0.54, 8], [0.98, -5], [1.42, -38], [1.72, 7], [2.18, -4], [2.42, -5], [2.75, 0]] as const;
const IC_TUCK_KEYS = [[0, 0.87], [0.3, 0.86], [0.56, 1], [1.02, 1], [1.44, 0.86], [1.74, 1], [2.75, 1]] as const;
const IC_FORE_KEYS = [[0, 0], [0.54, 0], [0.86, 0.16], [1.16, 0.08], [1.46, 0], [1.72, 0], [2.08, 0.17], [2.42, 0.11], [2.75, 0]] as const;
const IC_CUP_KEYS = [[0, 16], [0.3, 22], [0.54, 0], [0.76, -34], [1.04, -12], [1.42, 24], [1.72, 0], [1.98, -30], [2.3, -8], [2.75, 0]] as const;
const IC_TIP_KEYS = [[0, -8], [0.32, -10], [0.54, 4], [0.8, 14], [1.06, 2], [1.44, -12], [1.72, 4], [2.02, 12], [2.38, -2], [2.75, 0]] as const;
const IC_ARM_KEYS = [[0, 24], [0.54, 20], [1.05, 11], [1.5, 14], [2.25, 2], [2.72, 0]] as const;
const IC_LEGS_KEYS = [[0, -14], [0.54, -13], [1.05, -10], [1.5, -12], [2.25, -3], [2.72, 0]] as const;
const IC_RIPPLE_KEYS = [[0, 0.9], [0.82, 1.1], [1.45, 0.6], [2.02, 0.8], [2.74, 0]] as const;
const IC_FALL_KEYS = [[0, 1], [0.4, 0.92], [1.1, 0.56], [1.85, 0.28], [2.74, 0]] as const;
const IC_PITCH_KEYS = [[0, -2.5], [0.54, -1.5], [1.0, 2.5], [1.46, -2.0], [2.18, 1.8], [2.74, 0]] as const;
const IC_CLIMB_KEYS = [[0, 0.76], [0.48, 0.77], [1.06, 0.86], [1.58, 0.88], [2.22, 0.95], [2.74, 1]] as const;
const IC_TY_KEYS = [[0, 115], [0.48, 110], [1.06, 56], [1.58, 48], [2.22, 12], [2.74, 0]] as const;
const IC_TX_KEYS = [[0, -8], [0.48, -4], [1.06, 8], [1.58, 8], [2.22, 10], [2.74, 0]] as const;

// ============================================================================
// 2. ODYSSEUS — two crashing bow waves, spray and a braced sailor
// ============================================================================
const OD_PITCH_KEYS = [[0, 1], [0.54, 8.6], [1.13, -5.8], [1.62, 5.3], [2.1, -3.4], [2.48, 0.6], [2.72, 0]] as const;
const OD_HEAVE_KEYS = [[0, -8], [0.58, 47], [1.17, -46], [1.65, 31], [2.15, -24], [2.49, 4], [2.72, 0]] as const;
const OD_SURGE_KEYS = [[0, 12], [0.55, -10], [1.12, 67], [1.62, -4], [2.1, 47], [2.56, 3], [2.72, 0]] as const;
const OD_SCALE_KEYS = [[0, 0.93], [0.55, 0.94], [1.6, 0.965], [2.7, 1]] as const;
const OD_BRACE_KEYS = [[0, 0.1], [0.58, 1], [0.72, 0.91], [1.2, -0.09], [1.67, 0.69], [2.19, -0.08], [2.66, 0]] as const;
const OD_WIND_KEYS = [[0, 0.56], [0.55, 1.25], [1.1, 0.76], [1.63, 1.04], [2.16, 0.52], [2.7, 0]] as const;
const OD_GAZE_KEYS = [[0, 0], [0.56, 4], [1.2, -3], [1.63, 2], [2.14, -4], [2.7, 0]] as const;
const OD_FOAM_KEYS = [[0, 0.4], [0.63, 1], [1.38, 0.73], [1.74, 1], [2.63, 0]] as const;

// Deterministic Mulberry32 PRNG for reproducible FX across reloads.
function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sprayVertices(count: number): Float32Array {
  const rand = createRng(0xb0a7);
  const dots = new Float32Array(count * 16);
  for (let i = 0; i < count; i++) {
    const jitter = rand() + rand() - 1;
    const r = 1.05 + 1.65 * rand();
    const ink = 0.52 + 0.47 * rand();
    if (i < 1100) {
      // Parallel ridges on the wave face. Bias samples toward the curling lip.
      const ridge = i % 7;
      const s = 1 - rand() ** 1.18;
      const width = ridge === 0 ? 42 : 10;
      dots.set([width * jitter, width * (rand() - 0.5), r, ink, 0, s, ridge], i * 16);
    } else if (i < 2000) {
      // A fan of jets: neighbouring drops share launch speed and bearing.
      const jet = i % 11;
      // The outer jets clear the silhouette before the wind blows them aft.
      const outer = jet < 4;
      const speed = 1 - (outer ? 0.27 : 0.4) * rand();
      const vx = -(outer ? 35 + 23 * jet + 26 * jitter : jet * 52 + 62 * jitter) * speed;
      const vy = -((outer ? 1710 : 1500) + 155 * Math.cos(jet * 1.5) + 80 * jitter) * speed;
      const x = (outer ? 910 - 12 * jet : 826) + jitter * 39;
      dots.set([x, 1060 + 85 * rand(), r, ink, 1, vx, vy, 0.19 * rand()], i * 16);
    } else {
      const lane = i % 5;
      dots.set([815 + 30 * jitter, 1290 + 32 * lane + 13 * jitter, r, ink,
        2, rand(), 370 + 50 * lane, lane], i * 16);
    }
  }
  return dots;
}

// ============================================================================
// 3. PROMETHEUS — torch ignition -> spark burst -> 2-joint crag stride & flame
// ============================================================================
const PR_LEAN_KEYS = [[0, -7.2], [0.42, -5.8], [1.22, 2.5], [1.92, -0.85], [2.74, 0]] as const;
const PR_UPPER_KEYS = [[0, -3.8], [0.42, -2.8], [1.16, 3.4], [1.88, -1.1], [2.74, 0]] as const;
const PR_TORCH_KEYS = [[0, -9.5], [0.38, -12.0], [1.18, 5.0], [1.9, -2.2], [2.74, 0]] as const;
const PR_SHIELD_KEYS = [[0, -6.0], [0.36, -9.0], [1.24, 3.2], [1.92, -1.4], [2.74, 0]] as const;
const PR_DIP_KEYS = [[0, -14], [0.5, -10], [1.26, 12], [1.92, -3.5], [2.74, 0]] as const;
const PR_SIZE_KEYS = [[0, 0.78], [0.8, 0.85], [1.38, 0.915], [2.05, 0.975], [2.74, 1]] as const;
const PR_TX_KEYS = [[0, 56], [0.48, 44], [1.22, -60], [1.92, 12], [2.74, 0]] as const;
const PR_CLOTH_KEYS = [[0, 0.7], [0.55, 1.0], [1.25, 1.2], [1.95, 0.62], [2.74, 0]] as const;
const PR_DRAG_KEYS = [[0, 10], [0.55, 14], [1.24, -22], [1.95, -6], [2.74, 0]] as const;
const PR_FLAME_LICK_KEYS = [[0, 1.05], [0.38, 1.3], [1.18, 1.05], [1.95, 0.58], [2.74, 0]] as const;
const PR_FLAME_STRETCH_KEYS = [[0, 96], [0.4, -34], [0.85, -12], [1.28, -22], [1.95, -7], [2.74, 0]] as const;

// ============================================================================
// 4. SISYPHUS — two uphill heaves, one slip, rolling stone and loose gravel
// ============================================================================
const SI_RADIUS = 335;
const SI_START = 165;
// Spin about the contact normal adds visible turnover without changing the velocity at contact.
const SI_SPIN_RATIO = Math.sqrt((95 * DEG2RAD * SI_RADIUS / SI_START) ** 2 - 1);
const SI_TRAVEL_KEYS = [[0, SI_START], [0.17, 171], [0.88, 43], [1.28, 115], [1.39, 112], [2.23, 3], [2.41, 7], [2.73, 0]] as const;
const SI_LOAD_KEYS = [[0, 0.9], [0.15, 1], [0.72, -0.12], [0.93, 0.05], [1.31, 1.08], [1.46, 0.94], [2.06, -0.16], [2.4, 0.1], [2.73, 0]] as const;
const SI_LEAN_KEYS = [[0, 5], [0.25, 7], [0.84, -3], [1.15, 1], [1.38, 7], [1.97, -2.5], [2.37, 0.8], [2.73, 0]] as const;
const SI_GUST_KEYS = [[0, 0.35], [0.56, 1.1], [0.97, 0.46], [1.32, 0.75], [1.81, 1.18], [2.3, 0.55], [2.74, 0]] as const;
const SI_DRAG_KEYS = [[0, 0.1], [0.52, 1], [0.9, 0.24], [1.25, -0.7], [1.85, 1], [2.74, 0]] as const;

// Distances are measured downhill from each foot's final plant, not from
// the moving hip. Each foot can hold its ground while the other advances.
const SI_BACK_STEP_KEYS = [[0, 48], [0.59, 48], [0.97, 8], [1.12, 8], [1.3, 38], [1.76, 38], [2.16, 0]] as const;
const SI_FRONT_STEP_KEYS = [[0, 151], [0.31, 151], [0.74, 40], [1.13, 40], [1.28, 57], [1.52, 57], [1.88, 0]] as const;
const SI_BACK_LIFT_KEYS = [[0, 11], [0.59, 11], [0.77, 34], [0.97, 0], [1.3, 8], [1.76, 8], [1.93, 25], [2.16, 0]] as const;
const SI_FRONT_LIFT_KEYS = [[0, 0], [0.31, 0], [0.5, 43], [0.74, 0], [1.52, 0], [1.68, 32], [1.88, 0]] as const;

function sisyphusPose(t: number) {
  const climb = keys(t, SI_TRAVEL_KEYS);
  const scale = 1 - 0.16 * climb / SI_START;
  const wobble = 4 * Math.sin(climb / 16);
  const back = keys(t, SI_BACK_STEP_KEYS);
  const front = keys(t, SI_FRONT_STEP_KEYS);
  return {
    climb, scale, wobble,
    backX: 135 - 0.835 * back, backY: 1340 + 0.55 * back - keys(t, SI_BACK_LIFT_KEYS),
    frontX: 595 - 0.835 * front, frontY: 1075 + 0.55 * front - keys(t, SI_FRONT_LIFT_KEYS),
  };
}

// Grain vertices carry a unit sphere normal in rigA.xyz. Short, broken
// mineral seams share a tangent; the smaller isolated flecks fill the gaps.
function stoneVertices(count: number, grainCount: number, random: () => number) {
  const vertices = new Float32Array(count * 16);
  const limit = Math.min(grainCount, count);
  for (let i = 0; i < limit;) {
    const seam = random() < 0.19;
    const length = seam ? 8 + Math.floor(random() * 16) : 1;
    const azimuth = random() * 2 * Math.PI;
    // Cover the whole sphere, with extra detail on the band that turns into view.
    const z = random() < 0.42 ? 0.57 + 0.43 * random() : random() * 2 - 1;
    const ring = Math.sqrt(1 - z * z);
    const tilt = (random() - 0.62) * 2.5;
    const size = 1.8 + 1.8 * random();
    let d = -0.012 * length;
    for (let j = 0; j < length && i < limit; j++, i++) {
      d += 0.011 + 0.026 * random();
      const jitter = 0.021 * Math.sin(j * 0.79) + 0.04 * (random() - 0.5);
      const x = ring * Math.cos(azimuth) + d * Math.sin(tilt) + jitter;
      const y = ring * Math.sin(azimuth) - d * Math.cos(tilt);
      const depth = z + 0.6 * d;
      const norm = Math.hypot(x, y, depth);
      vertices.set([0, 0, size * (0.56 + random() * 0.88), seam ? 0.92 : 0.71,
        x / norm, y / norm, depth / norm, 1], i * 16);
    }
  }
  return vertices;
}

// Each burst detaches from the animated source at birth. rigA holds
// downhill speed, acceleration and hop height; rigB holds timing and bounce.
function impactVertices(count: number) {
  const random = createRng(0x51f017);
  const vertices = stoneVertices(count, 1400, random);
  const impacts = [0.23, 0.55, 0.74, 1.06, 1.24, 1.32, 1.58, 1.88, 2.12] as const;
  for (let i = 1400; i < count; i++) {
    const birth = impacts[i % impacts.length] + random() * 0.14;
    const s = sisyphusPose(birth);
    const source = random();
    let x = 580 + 270 * s.scale - 0.835 * s.climb + 0.55 * s.wobble;
    let y = 1085 - 250 * s.scale + 0.55 * s.climb + 0.835 * s.wobble;
    if (source < 0.27) {
      x = s.backX;
      y = s.backY;
    } else if (source < 0.55) {
      x = s.frontX;
      y = s.frontY;
    }
    const offset = 65 * (random() - 0.5);
    const dust = random() < 0.61;
    const kick = birth > 1 && birth < 1.5 ? 1.3 : 1;
    const life = Math.min(2.74 - birth, 0.4 + random() * 0.59);
    vertices.set([
      x - 0.835 * offset, y + 0.55 * offset, dust ? 1.2 + 2 * random() : 2 + 3.3 * random(), dust ? 0.5 : 0.93,
      kick * (55 + 170 * random()), dust ? 48 : 320, kick * (8 + 66 * random()), 0,
      birth, life, dust ? 1 : 0.48 + random() * 0.14, random() * 23,
    ], i * 16);
  }
  return vertices;
}

const COMMON_VERT_HEADER = `
precision highp float;

attribute vec4 a_posSize; // cx, cy, r, alpha
attribute vec4 a_rigA;    // w0, w1, w2, w3
attribute vec4 a_rigB;    // w4, flag0, first, arrive
attribute vec4 a_drift;   // dx, dy, flight, isFx (FX dots use custom rig attributes)

uniform float u_time;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec4 u_p2;
uniform vec4 u_p3;
uniform float u_pxScale;
uniform float u_maxPointSize;
uniform vec2 u_srcSize;

varying float v_rDraw;
varying float v_aa;
varying float v_pointSize;
varying float v_alpha;

vec2 turn(vec2 p, vec2 pivot, float rad) {
  float c = cos(rad);
  float s = sin(rad);
  vec2 d = p - pivot;
  return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
}

float bendEdge(float v) {
  return v < 18.0 ? 6.0 + 12.0 * exp((v - 18.0) / 12.0) : v;
}
`;

const COMMON_VERT_FOOTER = `
  if (emerge <= 0.002 || alphaMul <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  if (u_time < 2.65) {
    bool inside = p.x > 14.0 && p.x < (u_srcSize.x - 14.0) &&
                  p.y > 14.0 && p.y < (u_srcSize.y - 14.0);
    bool cornerOk = min(p.x, u_srcSize.x - p.x) > 34.0 ||
                    min(p.y, u_srcSize.y - p.y) > 34.0;
    if (!inside || !cornerOk) {
      gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
      gl_PointSize = 0.0;
      v_alpha = 0.0;
      return;
    }
  }

  vec2 ndc = vec2((p.x / u_srcSize.x) * 2.0 - 1.0, 1.0 - (p.y / u_srcSize.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);

  float rPx = a_posSize.z * rScale * u_pxScale;
  float alpha = a_posSize.w * emerge * alphaMul;
  float minR = 0.65;
  float rDraw = rPx;
  if (rPx < minR) {
    float areaRatio = (rPx * rPx) / (minR * minR);
    rDraw = minR;
    alpha *= areaRatio;
  }

  float aa = 0.6;
  float pointSize = clamp(ceil((rDraw + aa) * 2.0 + 1.0), 2.0, u_maxPointSize);
  gl_PointSize = pointSize;

  v_rDraw = rDraw;
  v_aa = aa;
  v_pointSize = pointSize;
  v_alpha = alpha;
}
`;

const ICARUS_VERT_SRC = `${COMMON_VERT_HEADER}
const vec2 SHOULDER = vec2(530.0, 535.0);
const vec2 WRIST = vec2(305.0, 315.0);
const vec2 FAR_SH = vec2(685.0, 435.0);
const vec2 FAR_WR = vec2(715.0, 315.0);
const vec2 REACH = vec2(762.0, 500.0);
const vec2 HIP = vec2(650.0, 850.0);
const vec2 TORSO_PIVOT = vec2(540.0, 740.0);
const vec2 BODY_PIVOT = vec2(520.0, 1020.0);
const vec2 WING_EU = vec2(-0.699854, -0.714286);
const vec2 WING_EV = vec2(-0.714286,  0.699854);
const vec2 FAR_EU  = vec2( 0.378550, -0.925581);

void main() {
  float first = a_rigB.z;
  float arrive = a_rigB.w;
  float tSince = u_time - arrive;

  if (first < 0.5 && tSince < 0.0) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  float emerge = smoothstep(0.0, 0.20, first > 0.5 ? u_time : tSince);
  if (emerge <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  vec2 p0 = a_posSize.xy;
  vec2 p = p0;

  float wing = a_rigA.x;
  float far = a_rigA.y;
  float arm = a_rigA.z;
  float legs = a_rigA.w;
  float cloth = a_rigB.x;
  float feather = a_rigB.y;
  float notFeather = 1.0 - feather;

  // u_p0 = (shRad, wrRad, tuck, fore), u_p1 = (cupPx, tipRad, armRad, legsRad)
  // u_p2 = (ripple, fall, pitchRad, climb), u_p3 = (tx, ty, 0, 0)
  float shRad = u_p0.x;
  float wrRad = u_p0.y;
  float tuck = u_p0.z;
  float fore = u_p0.w;
  float cupPx = u_p1.x;
  float tipRad = u_p1.y;

  vec2 dw = p0 - SHOULDER;
  float uWing = clamp(dot(dw, WING_EU) / 680.0, 0.0, 1.0);
  float vWing = clamp(dot(dw, WING_EV) / 260.0, 0.0, 1.0);
  float outerMask = smoothstep(0.30, 0.60, uWing);
  float tipMask = smoothstep(0.64, 1.0, uWing);

  float spanScale = (1.0 - (1.0 - tuck) * wing * (0.30 + 0.70 * uWing))
                  * (1.0 - fore * wing * (0.20 + 0.80 * uWing));
  p = SHOULDER + (p - SHOULDER) * spanScale;
  p = turn(p, SHOULDER, shRad * wing);

  float wrScale = (1.0 - (1.0 - tuck) * (0.30 + 0.70 * 0.46))
                * (1.0 - fore * (0.20 + 0.80 * 0.46));
  vec2 wAnim = turn(SHOULDER + (WRIST - SHOULDER) * wrScale, SHOULDER, shRad);
  p = turn(p, wAnim, wrRad * wing * outerMask);
  p = turn(p, wAnim, tipRad * wing * tipMask);

  float netAng = shRad + wrRad * outerMask;
  float ca = cos(netAng);
  float sa = sin(netAng);
  vec2 evRot = vec2(WING_EV.x * ca - WING_EV.y * sa, WING_EV.x * sa + WING_EV.y * ca);
  float cupAmt = cupPx * wing * (vWing * vWing * 0.65 + vWing * 0.35) * (0.35 + 0.65 * uWing);
  p += evRot * cupAmt;

  float uFar = clamp(dot(p0 - FAR_SH, FAR_EU) / 245.0, 0.0, 1.0);
  float farOuter = smoothstep(0.32, 0.62, uFar);
  float farScale = (1.0 - (1.0 - tuck) * far * uFar) * (1.0 - 0.70 * fore * far * uFar);
  p = FAR_SH + (p - FAR_SH) * farScale;
  p = turn(p, FAR_SH, -0.85 * shRad * far);

  float fwScale = (1.0 - (1.0 - tuck) * 0.50) * (1.0 - 0.70 * fore * 0.50);
  vec2 fwAnim = turn(FAR_SH + (FAR_WR - FAR_SH) * fwScale, FAR_SH, -0.85 * shRad);
  p = turn(p, fwAnim, -0.90 * wrRad * far * farOuter);

  p = turn(p, REACH, u_p1.z * arm);
  p = turn(p, HIP, u_p1.w * legs * notFeather);

  float ripple = u_p2.x * cloth * notFeather;
  float phase = p0.x / 75.0 + p0.y / 160.0 + u_time * 5.0;
  p += vec2(10.0 * ripple * sin(phase), 26.0 * ripple * cos(phase));

  float fall = u_p2.y * feather;
  p += vec2(-55.0 * fall * sin(u_time * 3.2), -200.0 * fall);

  p = turn(p, TORSO_PIVOT, u_p2.z * notFeather);
  p = BODY_PIVOT + (p - BODY_PIVOT) * u_p2.w + u_p3.xy;

  p.x = bendEdge(p.x);
  p.y = bendEdge(p.y);

  float flight = max(a_drift.z, 0.001);
  float progress = clamp(tSince / flight, 0.0, 1.0);
  float oneMinus = 1.0 - progress;
  float left = first > 0.5 ? 0.0 : (oneMinus * oneMinus * oneMinus);
  p += a_drift.xy * left;

  float rScale = 0.50 + 0.50 * emerge;
  float alphaMul = 1.0;
${COMMON_VERT_FOOTER}`;

const ODYSSEUS_VERT_SRC = `${COMMON_VERT_HEADER}
const float PI = 3.14159265;
const vec2 KEEL = vec2(430.0, 1290.0);

// Ease into the paper margin rather than stacking dots on a clipping line.
float margin(float x, float size) {
  float d = min(x, size - x);
  if (d >= 64.0) return x;
  float inset = 16.0 + 48.0 * exp((d - 64.0) / 48.0);
  return x < 64.0 ? inset : size - inset;
}

vec2 sailor(vec2 q) {
  float wind = u_p1.y;
  float brace = u_p1.x;
  // The forward foot is one plank higher. Pin both soles and the hand on
  // the scroll; let the elbow give as the shoulders come down and forward.
  float front = smoothstep(310.0, 500.0, q.x);
  float ankle = mix(1240.0, 1110.0, front);
  float free = 1.0 - smoothstep(550.0, 722.0, q.x) * smoothstep(520.0, 738.0, q.y);
  float body = free * (1.0 - a_rigA.x) * smoothstep(305.0, 455.0, q.y + 0.52 * q.x)
    * (1.0 - smoothstep(ankle - 375.0, ankle, q.y));
  float knees = free * smoothstep(710.0, 880.0, q.y) * (1.0 - smoothstep(925.0, ankle, q.y));
  vec2 p = turn(q, vec2(580.0, 392.0), u_p1.z * a_rigA.w);
  p += brace * (body * vec2(32.0 - 0.055 * q.y, 88.0) + knees * vec2(mix(-23.0, 40.0, front), 7.0));

  float span = clamp((q.y - 65.0) / 370.0, 0.0, 1.0);
  float billow = 10.0 * u_time - 4.5 * span;
  p += wind * a_rigA.x * sin(3.14159265 * span)
    * vec2(-35.0 + 23.0 * sin(billow) + 6.0 * sin(2.0 * billow), -15.0 * cos(billow));
  // Travel toward decreasing source x, from the brooch out to the hem.
  float lash = 11.0 * u_time + q.x / 68.0 - q.y / 165.0;
  float ripple = 1.8 * lash + q.y / 95.0;
  p += wind * a_rigA.y * vec2(-24.0 + 13.0 * sin(lash),
    -0.135 * (q.y - 380.0) + 39.0 * cos(lash) + 9.0 * sin(ripple));
  p += wind * a_rigB.x * vec2(9.0 * sin(lash), 16.0 * cos(lash));
  return KEEL + (turn(p, KEEL, u_p0.x) - KEEL) * u_p0.w + u_p0.zy;
}

void main() {
  vec2 q = a_posSize.xy;
  vec2 p = q;
  float emerge = 1.0;
  float rScale = 1.0;
  float alphaMul = 1.0;
  bool fx = a_drift.w > 0.5;
  if (u_time >= 2.75) {
    if (fx) emerge = 0.0;
  } else if (fx) {
    // Reuse the wall once it has collapsed. The spray has its own clock so
    // the first plume can still fall as the next wave rolls in underneath it.
    float age = u_time - u_p2.z;
    float size = u_p2.w;
    if (a_rigA.x < 0.5) {
      float s = a_rigA.y;
      float ridge = a_rigA.z;
      float phase = 23.0 * s - 13.0 * age + ridge * 0.7;
      float lift = smoothstep(-0.32, 0.09, age) * (1.0 - smoothstep(0.13, 0.58, age));
      float height = 105.0 + size * (420.0 - 17.0 * ridge) * lift;
      float curl = smoothstep(0.70, 1.0, s);
      float approach = 210.0 * (1.0 - smoothstep(-0.46, -0.02, age));
      p.x += 672.0 + approach + 174.0 * sin(2.12 * s) + 14.0 * ridge
        - 80.0 * curl * lift - 215.0 * max(age - 0.14, 0.0) + 9.0 * sin(phase);
      p.y += 1428.0 - height * sin(1.94 * s) + 12.0 * cos(phase) + 5.0 * sin(phase * 2.7)
        + 49.0 * curl * curl * lift;
      emerge = smoothstep(-0.46, -0.26, age) * (1.0 - smoothstep(0.25, 0.60, age));
      rScale = (0.78 + 0.36 * s) * size;
    } else if (a_rigA.x < 1.5) {
      float second = step(1.62, u_time);
      float dt = (u_time - mix(0.55, 1.62, second)) / mix(1.0, 0.81, second) - a_rigA.w;
      float power = mix(1.0, 0.76, second);
      p += power * (a_rigA.yz * dt + 0.5 * vec2(-380.0, 3440.0) * dt * dt);
      emerge = smoothstep(0.0, 0.055, dt) * (1.0 - smoothstep(0.53, 0.875, dt));
      rScale = power * (1.28 - 0.75 * smoothstep(0.25, 0.76, dt));
    } else {
      float run = fract(a_rigA.y + 1.28 * u_time);
      float curl = 14.0 * run + a_rigA.w - 4.0 * u_time;
      p.x -= run * a_rigA.z;
      p.y += 65.0 * run - 41.0 * sin(3.14 * run) + 13.0 * sin(curl) + 6.0 * cos(3.0 * curl);
      emerge = smoothstep(0.0, 0.12, run) * (1.0 - smoothstep(0.72, 1.0, run))
        * smoothstep(0.15, 0.57, u_time) * u_p1.w;
    }
    vec2 edge = min(p, u_srcSize - p);
    emerge *= smoothstep(32.0, 84.0, min(edge.x, edge.y)) * (1.0 - smoothstep(2.43, 2.71, u_time));
  } else {
    float isStar = a_rigB.y;
    float first = a_rigB.z;
    float arrive = a_rigB.w;
    float tSince = u_time - arrive;
    if (first < 0.5 && tSince < 0.0) {
      emerge = 0.0;
    } else {
      float flight = max(a_drift.z, 0.001);
      float progress = clamp(tSince / flight, 0.0, 1.0);
      if (isStar > 0.5) {
        emerge = smoothstep(0.0, 0.50, progress);
        float starSin = progress >= 1.0 ? 0.0 : sin(PI * progress);
        rScale = 0.25 + 0.75 * emerge + 0.42 * starSin * starSin;
      } else {
        emerge = smoothstep(0.0, 0.20, first > 0.5 ? u_time : tSince);
        if (a_rigA.z > 0.5) {
          float roll = p.x / 42.0 + u_time * 10.0;
          p += u_p1.w * vec2(-45.0 + 21.0 * cos(roll), -37.0 - 27.0 * sin(roll));
        } else {
          p = sailor(p);
        }
        float oneMinus = 1.0 - progress;
        float left = first > 0.5 ? 0.0 : (oneMinus * oneMinus * oneMinus);
        p += a_drift.xy * left;
        vec2 guarded = vec2(margin(p.x, u_srcSize.x), margin(p.y, u_srcSize.y));
        p = mix(guarded, p, smoothstep(2.50, 2.74, u_time));
        rScale = 0.50 + 0.50 * emerge;
      }
    }
  }
${COMMON_VERT_FOOTER}`;

const PROMETHEUS_VERT_SRC = `${COMMON_VERT_HEADER}
const vec2 ELBOW = vec2(540.0, 650.0);
const vec2 SHIELD_PIVOT = vec2(688.0, 365.0);
const vec2 HIP = vec2(500.0, 860.0);
const vec2 FOOT = vec2(810.0, 1435.0);
const vec2 CRAG_ANCHOR = vec2(540.0, 1440.0);

void main() {
  float first = a_rigB.z;
  float arrive = a_rigB.w;
  float tSince = u_time - arrive;

  if (first < 0.5 && tSince < 0.0) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  float emerge = smoothstep(0.0, 0.20, first > 0.5 ? u_time : tSince);
  if (emerge <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  vec2 p0 = a_posSize.xy;
  vec2 p = p0;

  float fire = a_rigA.x;
  float cloth = a_rigA.y;
  float torchArm = a_rigA.z;
  float shieldArm = a_rigA.w;
  float upper = a_rigB.x;
  float notGround = 1.0 - a_rigB.y;

  // u_p0 = (leanRad, upperRad, torchRad, shieldRad)
  // u_p1 = (kneeDip, size, tx, clothAmp), u_p2 = (clothDrag, flameLick, flameStretch, 0)
  float leanRad = u_p0.x;
  float upperRad = u_p0.y;
  float torchRad = u_p0.z;
  float shieldRad = u_p0.w;
  float kneeDip = u_p1.x;
  float size = u_p1.y;
  float tx = u_p1.z;
  float clothAmp = u_p1.w;
  float clothDrag = u_p2.x;
  float flameLick = u_p2.y;
  float flameStretch = u_p2.z;

  p = turn(p, ELBOW, torchRad * torchArm);
  p = turn(p, SHIELD_PIVOT, shieldRad * shieldArm);

  float phase = u_time * 5.6 + p0.x / 88.0 + p0.y / 190.0;
  float phase2 = u_time * 9.2 + p0.x / 52.0 - p0.y / 130.0;
  float edgeXEnv = smoothstep(22.0, 145.0, p0.x);
  float cW = cloth * notGround;
  p.x += cW * (0.20 + 0.80 * edgeXEnv) * (clothAmp * (11.0 * sin(phase) + 4.0 * sin(phase2)) + clothDrag);
  p.y += cW * clothAmp * (22.0 * cos(phase) + 7.0 * cos(phase2));

  float flameH = clamp((420.0 - p0.y) / 400.0, 0.0, 1.0);
  float edgeFlameEnv = (1.0 - 0.55 * smoothstep(0.65, 1.0, flameH)) * (1.0 - smoothstep(885.0, 1004.0, p0.x));
  float lickW = fire * flameH * flameLick * edgeFlameEnv;
  float w1 = sin(u_time * 8.4 + p0.y / 56.0);
  float w2 = 0.44 * sin(u_time * 14.8 + p0.y / 34.0 + 1.1);
  float w3 = 0.22 * cos(u_time * 19.5 + p0.y / 24.0 - p0.x / 95.0);
  p.x += lickW * 38.0 * (w1 + w2 + w3);
  p.y += fire * flameH * (
    flameStretch * (1.0 - 0.42 * smoothstep(0.68, 1.0, flameH))
    + flameLick * 10.0 * cos(u_time * 11.2 + p0.y / 48.0) * edgeFlameEnv
  );

  p = turn(p, HIP, upperRad * upper);
  float footAnchor = 1.0 - smoothstep(1080.0, 1425.0, p0.y);
  p.y += kneeDip * notGround * footAnchor;
  p = turn(p, FOOT, leanRad * notGround);

  p = CRAG_ANCHOR + (p - CRAG_ANCHOR) * size + vec2(tx, 0.0);

  float flight = max(a_drift.z, 0.001);
  float progress = clamp(tSince / flight, 0.0, 1.0);
  float oneMinus = 1.0 - progress;
  float left = first > 0.5 ? 0.0 : (oneMinus * oneMinus * oneMinus);
  p += a_drift.xy * left;

  float rScale = 0.50 + 0.50 * emerge;
  float alphaMul = 1.0;
${COMMON_VERT_FOOTER}`;

const SISYPHUS_VERT_SRC = `${COMMON_VERT_HEADER}
const vec2 CENTER = vec2(895.0, 455.0);
const vec2 PIVOT = vec2(580.0, 1085.0);
const vec2 DOWN = vec2(-0.835, 0.550);
const vec2 NORMAL = vec2(0.550, 0.835);

vec2 project(vec2 q) {
  return PIVOT + (q - PIVOT) * u_p0.y + DOWN * u_p0.x;
}

// Move the shadow under each palm with the palm, not with the grain.
vec2 contact(vec2 q) {
  float slide = -0.125 * u_p1.x;
  return turn(q, CENTER, slide) + NORMAL * u_p0.z;
}

vec2 bodyPoint(vec2 q) {
  float load = u_p1.x;
  float upper = a_rigA.y;
  float cloth = a_rigB.x;
  float back = a_rigA.z;
  float front = a_rigA.w;
  float waist = 1.0 - smoothstep(770.0, 1020.0, q.y);
  vec2 p = turn(q, vec2(485.0, 770.0), u_p1.y * upper);
  p += vec2(-13.0, 54.0) * load * waist;
  float head = (1.0 - smoothstep(474.0, 543.0, q.y)) * smoothstep(335.0, 425.0, q.x);
  p = turn(p, vec2(492.0, 504.0), 0.16 * load * head);

  float reach = smoothstep(540.0, 690.0, q.x) * (1.0 - smoothstep(620.0, 685.0, q.y));
  p.y += 26.0 * load * 4.0 * reach * (1.0 - reach);
  p = mix(p, contact(q), reach);
  float wave = q.x / 83.0 + q.y / 154.0 + 7.4 * u_time;
  p += cloth * vec2(u_p1.z * 16.0 * sin(wave) - 27.0 * u_p1.w,
                    u_p1.z * (32.0 * cos(wave) + 7.0 * sin(1.85 * wave)) - 19.0 * u_p1.w);

  float thigh = smoothstep(755.0, 826.0, q.y) * (1.0 - smoothstep(851.0, 1045.0, q.y));
  float calf = smoothstep(875.0, 1050.0, q.y) * (1.0 - smoothstep(1090.0, 1270.0, q.y));
  p += load * (vec2(37.0, 14.0) * front * thigh + vec2(45.0, 29.0) * back * calf);
  p = project(p);
  p += (u_p2.xy - project(vec2(135.0, 1340.0))) * back * smoothstep(918.0, 1245.0, q.y);
  p += (u_p2.zw - project(vec2(595.0, 1075.0))) * front * smoothstep(806.0, 1030.0, q.y);
  return p;
}

float stoneMask(vec2 q) {
  // The plate shows only the left face. Follow its irregular rim, then
  // feather into the untouched paper on the right and behind both arms.
  float dy = q.y - 420.0;
  float rim = 617.0 + dy * dy * (dy < 0.0 ? 0.0021 : 0.00135);
  float mask = smoothstep(rim, rim + 14.0, q.x) * (1.0 - smoothstep(904.0, 958.0, q.x));
  float farArm = length((q - vec2(677.0, 457.0)) / vec2(66.0, 87.0));
  float palm = length((q - vec2(790.0, 539.0)) / vec2(57.0, 67.0));
  float arm = length((q - vec2(670.0, 600.0)) / vec2(132.0, 44.0));
  return mask * smoothstep(1.0, 1.14, min(farArm, min(arm, palm)));
}

void main() {
  vec2 q = a_posSize.xy;
  vec2 p = q;
  float emerge = 1.0;
  float rScale = 1.0;
  float alphaMul = 1.0;
  bool fx = a_drift.w > 0.5;
  if (u_time >= 2.75) {
    if (fx) emerge = 0.0;
  } else if (fx) {
    if (a_rigA.w > 0.5) {
      // Rodrigues rotation in y-down space. Positive z roll lifts the left face.
      vec3 axis = normalize(vec3(normalize(NORMAL) * ${SI_SPIN_RATIO}, 1.0));
      vec3 v = a_rigA.xyz;
      vec3 n = v * u_p3.x + cross(axis, v) * u_p3.y + axis * dot(axis, v) * (1.0 - u_p3.x);
      vec2 face = CENTER + ${SI_RADIUS}.0 * n.xy;
      p = project(face + NORMAL * u_p0.z);
      float light = max(0.0, dot(n, normalize(vec3(-0.35, -0.75, 0.55))));
      alphaMul = (1.0 - 0.63 * light) * smoothstep(0.0, 0.26, n.z) * stoneMask(face);
      rScale = u_p0.y * (0.88 + 0.32 * n.z);
      emerge = 1.0 - smoothstep(2.13, 2.74, u_time);
    } else {
      float age = max(0.0, u_time - a_rigB.x);
      float life = age / a_rigB.y;
      float distanceDown = age * (a_rigA.x + 0.5 * a_rigA.y * age);
      float hop = a_rigB.z;
      float phase = life / hop;
      float height = 4.0 * phase * max(0.0, 1.0 - phase);
      if (life > hop && hop < 1.0) {
        // Two shorter, lower ballistic arcs after the first impact.
        float bounce = (life - hop) / (1.0 - hop);
        float arc = bounce < 0.64 ? bounce / 0.64 : (bounce - 0.64) / 0.36;
        height = (bounce < 0.64 ? 0.31 : 0.095) * 4.0 * arc * max(0.0, 1.0 - arc);
      }
      p = q + DOWN * distanceDown + NORMAL * (a_rigB.w * life - a_rigA.z * height);
      emerge = smoothstep(0.0, 0.08, life) * (1.0 - smoothstep(0.63, 1.0, life));
      if (hop == 1.0) rScale = 0.7 + 0.8 * life;
      emerge *= 1.0 - smoothstep(2.3, 2.74, u_time);
    }
    vec2 edge = min(p, u_srcSize - p);
    alphaMul *= smoothstep(16.0, 48.0, min(edge.x, edge.y));
  } else if (a_rigB.y < 0.5) {
    if (a_rigA.x > 0.5) {
      float grip = 1.0 - smoothstep(85.0, 205.0, length(q - vec2(701.0, 512.0)));
      p = project(mix(q + NORMAL * u_p0.z, contact(q), grip));
    } else {
      p = bodyPoint(q);
      // Compress the windward cloth into the margin without stacking dots.
      if (p.x < 48.0) p.x = 16.0 + 32.0 * exp((p.x - 48.0) / 32.0);
    }
    rScale = u_p0.y;
  }
${COMMON_VERT_FOOTER}`;

const FRAG_SRC = `
precision mediump float;

varying float v_rDraw;
varying float v_aa;
varying float v_pointSize;
varying float v_alpha;

void main() {
  vec2 d = gl_PointCoord - vec2(0.5);
  float distPx = length(d) * v_pointSize;
  float cov = 1.0 - smoothstep(v_rDraw - v_aa, v_rDraw + v_aa, distPx);
  float ink = cov * v_alpha;
  if (ink <= 0.002) discard;
  gl_FragColor = vec4(0.0, 0.0, 0.0, ink);
}
`;

interface UniformSlots {
  uP0: WebGLUniformLocation | null;
  uP1: WebGLUniformLocation | null;
  uP2: WebGLUniformLocation | null;
  uP3: WebGLUniformLocation | null;
}

const FIGURE_SHADERS: Record<
  StippleFigureName,
  {
    vert: string;
    fxCount?: number;
    buildFxVertices?: (count: number) => Float32Array;
    upload: (gl: WebGLRenderingContext, u: UniformSlots, t: number) => void;
  }
> = {
  icarus: {
    vert: ICARUS_VERT_SRC,
    upload(gl, u, t) {
      gl.uniform4f(
        u.uP0,
        keys(t, IC_SH_KEYS) * DEG2RAD,
        keys(t, IC_WR_KEYS) * DEG2RAD,
        keys(t, IC_TUCK_KEYS),
        keys(t, IC_FORE_KEYS),
      );
      gl.uniform4f(
        u.uP1,
        keys(t, IC_CUP_KEYS),
        keys(t, IC_TIP_KEYS) * DEG2RAD,
        keys(t, IC_ARM_KEYS) * DEG2RAD,
        keys(t, IC_LEGS_KEYS) * DEG2RAD,
      );
      gl.uniform4f(
        u.uP2,
        keys(t, IC_RIPPLE_KEYS),
        keys(t, IC_FALL_KEYS),
        keys(t, IC_PITCH_KEYS) * DEG2RAD,
        keys(t, IC_CLIMB_KEYS),
      );
      gl.uniform4f(u.uP3, keys(t, IC_TX_KEYS), keys(t, IC_TY_KEYS), 0, 0);
    },
  },
  odysseus: {
    vert: ODYSSEUS_VERT_SRC,
    fxCount: 2400,
    buildFxVertices: sprayVertices,
    upload(gl, u, t) {
      gl.uniform4f(
        u.uP0,
        keys(t, OD_PITCH_KEYS) * DEG2RAD,
        keys(t, OD_HEAVE_KEYS),
        keys(t, OD_SURGE_KEYS),
        keys(t, OD_SCALE_KEYS),
      );
      gl.uniform4f(
        u.uP1,
        keys(t, OD_BRACE_KEYS),
        keys(t, OD_WIND_KEYS),
        keys(t, OD_GAZE_KEYS) * DEG2RAD,
        keys(t, OD_FOAM_KEYS),
      );
      const second = t >= 1.16;
      gl.uniform4f(u.uP2, 2.03, 0.095, second ? 1.62 : 0.55, second ? 0.8 : 1);
    },
  },
  prometheus: {
    vert: PROMETHEUS_VERT_SRC,
    upload(gl, u, t) {
      gl.uniform4f(
        u.uP0,
        keys(t, PR_LEAN_KEYS) * DEG2RAD,
        keys(t, PR_UPPER_KEYS) * DEG2RAD,
        keys(t, PR_TORCH_KEYS) * DEG2RAD,
        keys(t, PR_SHIELD_KEYS) * DEG2RAD,
      );
      gl.uniform4f(
        u.uP1,
        keys(t, PR_DIP_KEYS),
        keys(t, PR_SIZE_KEYS),
        keys(t, PR_TX_KEYS),
        keys(t, PR_CLOTH_KEYS),
      );
      gl.uniform4f(
        u.uP2,
        keys(t, PR_DRAG_KEYS),
        keys(t, PR_FLAME_LICK_KEYS),
        keys(t, PR_FLAME_STRETCH_KEYS),
        0,
      );
    },
  },
  sisyphus: {
    vert: SISYPHUS_VERT_SRC,
    fxCount: 2400,
    buildFxVertices: impactVertices,
    upload(gl, u, t) {
      const s = sisyphusPose(t);
      const roll = -s.climb / SI_RADIUS;
      const angle = roll * Math.hypot(1, SI_SPIN_RATIO);
      gl.uniform4f(u.uP0, s.climb, s.scale, s.wobble, 0);
      gl.uniform4f(
        u.uP1,
        keys(t, SI_LOAD_KEYS),
        keys(t, SI_LEAN_KEYS) * DEG2RAD,
        keys(t, SI_GUST_KEYS),
        keys(t, SI_DRAG_KEYS),
      );
      gl.uniform4f(u.uP2, s.backX, s.backY, s.frontX, s.frontY);
      gl.uniform4f(u.uP3, Math.cos(angle), Math.sin(angle), 0, 0);
    },
  },
};

function decodeFigure(name: StippleFigureName, buffer: ArrayBuffer): FigureData {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== "IDOT") {
    throw new Error(`Unexpected ${name}.bin magic: ${magic}`);
  }
  const version = view.getUint16(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported ${name}.bin version: ${version}`);
  }
  const flags = view.getUint16(6, true);
  const count = view.getUint32(8, true);
  const width = view.getUint16(12, true);
  const height = view.getUint16(14, true);
  const rMax = view.getFloat32(16, true);
  const arriveMax = view.getFloat32(20, true);
  const flightMin = view.getFloat32(24, true);
  const flightMax = view.getFloat32(28, true);
  const driftScale = view.getFloat32(32, true);
  const invDrift = 1 / Math.max(driftScale, 1e-6);
  const flightSpan = flightMax - flightMin;
  const deltaY = (flags & 1) !== 0;

  let offset = 36;
  const qx = new Uint16Array(buffer, offset, count); offset += count * 2;
  const qy = new Uint16Array(buffer, offset, count); offset += count * 2;
  const qdx = new Int16Array(buffer, offset, count); offset += count * 2;
  const qdy = new Int16Array(buffer, offset, count); offset += count * 2;

  const qr = new Uint8Array(buffer, offset, count); offset += count;
  const qalpha = new Uint8Array(buffer, offset, count); offset += count;
  const qw0 = new Uint8Array(buffer, offset, count); offset += count;
  const qw1 = new Uint8Array(buffer, offset, count); offset += count;
  const qw2 = new Uint8Array(buffer, offset, count); offset += count;
  const qw3 = new Uint8Array(buffer, offset, count); offset += count;
  const qw4 = new Uint8Array(buffer, offset, count); offset += count;
  const qflags = new Uint8Array(buffer, offset, count); offset += count;
  const qarrive = new Uint8Array(buffer, offset, count); offset += count;
  const qflight = new Uint8Array(buffer, offset, count);

  const vertices = new Float32Array(count * 16);
  const inv255 = 1 / 255;
  let yAcc = 0;

  for (let i = 0; i < count; i++) {
    const cx = deltaY ? qx[i] * 0.25 : (qx[i] / 65535) * width;
    if (deltaY) yAcc += qy[i];
    const cy = deltaY ? yAcc * 0.25 : (qy[i] / 65535) * height;
    const base = i * 16;

    vertices[base] = cx;
    vertices[base + 1] = cy;
    vertices[base + 2] = qr[i] * inv255 * rMax;
    vertices[base + 3] = qalpha[i] * inv255;

    vertices[base + 4] = qw0[i] * inv255;
    vertices[base + 5] = qw1[i] * inv255;
    vertices[base + 6] = qw2[i] * inv255;
    vertices[base + 7] = qw3[i] * inv255;

    const bitFlags = qflags[i];
    vertices[base + 8] = qw4[i] * inv255;
    vertices[base + 9] = (bitFlags & 1) !== 0 ? 1 : 0;
    vertices[base + 10] = (bitFlags & 2) !== 0 ? 1 : 0;
    vertices[base + 11] = qarrive[i] * inv255 * arriveMax;

    vertices[base + 12] = qdx[i] * invDrift;
    vertices[base + 13] = qdy[i] * invDrift;
    vertices[base + 14] = flightMin + qflight[i] * inv255 * flightSpan;
    vertices[base + 15] = 0;
  }

  return { name, count, width, height, vertices };
}

export function loadFigureData(name: StippleFigureName): Promise<FigureData> {
  let promise = cachedPromises.get(name);
  if (!promise) {
    const url = `/sketches/stipple/dots/${name}.bin`;
    promise = fetch(url)
      .then(res => {
        if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
        return res.arrayBuffer();
      })
      .then(buf => decodeFigure(name, buf))
      .catch(err => {
        cachedPromises.delete(name);
        throw err;
      });
    cachedPromises.set(name, promise);
  }
  return promise;
}

function compileShader(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export interface LiveFigureRenderer {
  canvas: HTMLCanvasElement;
  resize(): void;
  render(t: number): boolean;
  setOpacity(value: number): void;
  setVisible(visible: boolean): void;
  destroy(): void;
}

export function createFigureRenderer(
  box: HTMLElement,
  data: FigureData,
  onContextLost: () => void,
): LiveFigureRenderer | null {
  const spec = FIGURE_SHADERS[data.name];
  const canvas = document.createElement("canvas");
  canvas.className = "stipple-live-canvas";
  canvas.setAttribute("aria-hidden", "true");

  const attrs: WebGLContextAttributes = {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
    powerPreference: "default",
  };
  const gl =
    (canvas.getContext("webgl", attrs) as WebGLRenderingContext | null) ||
    (canvas.getContext("experimental-webgl", attrs) as WebGLRenderingContext | null);
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, spec.vert);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAG_SRC);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }

  const program = gl.createProgram();
  if (!program) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);

  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }

  const vbo = gl.createBuffer();
  if (!vbo) {
    gl.deleteProgram(program);
    return null;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  const { fxCount = 0, buildFxVertices } = spec;
  let totalCount = data.count;
  let vertices = data.vertices;
  if (fxCount > 0 && buildFxVertices) {
    totalCount += fxCount;
    const merged = new Float32Array(totalCount * 16);
    merged.set(data.vertices);
    merged.set(buildFxVertices(fxCount), data.count * 16);
    for (let i = 0; i < fxCount; i++) {
      merged[(data.count + i) * 16 + 15] = 1.0;
    }
    vertices = merged;
  }
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);

  const stride = 16 * 4;
  const attribs: [string, number][] = [
    ["a_posSize", 0],
    ["a_rigA", 16],
    ["a_rigB", 32],
    ["a_drift", 48],
  ];
  for (const [name, offset] of attribs) {
    const loc = gl.getAttribLocation(program, name);
    if (loc >= 0) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, offset);
    }
  }

  const uTime = gl.getUniformLocation(program, "u_time");
  const uSlots: UniformSlots = {
    uP0: gl.getUniformLocation(program, "u_p0"),
    uP1: gl.getUniformLocation(program, "u_p1"),
    uP2: gl.getUniformLocation(program, "u_p2"),
    uP3: gl.getUniformLocation(program, "u_p3"),
  };
  const uPxScale = gl.getUniformLocation(program, "u_pxScale");
  const uMaxPointSize = gl.getUniformLocation(program, "u_maxPointSize");
  const uSrcSize = gl.getUniformLocation(program, "u_srcSize");

  const ptRange = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null;
  const maxPointSize = ptRange && ptRange.length >= 2 ? Math.min(ptRange[1], 64) : 32;

  gl.uniform1f(uMaxPointSize, maxPointSize);
  gl.uniform2f(uSrcSize, data.width, data.height);
  gl.clearColor(1, 1, 1, 1);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);

  let lost = false;
  let backingW = 0;
  let backingH = 0;

  function handleContextLost(event: Event) {
    event.preventDefault();
    lost = true;
    onContextLost();
  }
  canvas.addEventListener("webglcontextlost", handleContextLost);
  box.append(canvas);

  function resize() {
    if (lost) return;
    const rect = box.getBoundingClientRect();
    const cssW = Math.max(rect.width, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const nextW = Math.max(2, Math.min(Math.round(cssW * dpr), data.width));
    const nextH = Math.max(3, Math.min(Math.round((nextW * data.height) / data.width), data.height));
    if (nextW !== backingW || nextH !== backingH) {
      backingW = nextW;
      backingH = nextH;
      canvas.width = nextW;
      canvas.height = nextH;
      gl.viewport(0, 0, nextW, nextH);
    }
  }

  function render(t: number): boolean {
    if (lost || gl.isContextLost()) {
      lost = true;
      onContextLost();
      return false;
    }
    if (!backingW) resize();
    if (!backingW) return false;

    const clamped = Math.max(0, Math.min(t, FIGURE_DURATION));
    gl.useProgram(program);
    gl.uniform1f(uTime, clamped);
    spec.upload(gl, uSlots, clamped);
    gl.uniform1f(uPxScale, backingW / data.width);

    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, totalCount);
    return true;
  }

  function setOpacity(value: number) {
    canvas.style.opacity = String(value);
  }

  function setVisible(visible: boolean) {
    canvas.style.visibility = visible ? "visible" : "hidden";
  }

  function destroy() {
    canvas.removeEventListener("webglcontextlost", handleContextLost);
    if (!lost && !gl.isContextLost()) {
      gl.deleteBuffer(vbo);
      gl.deleteProgram(program);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    }
    canvas.remove();
  }

  resize();
  return { canvas, resize, render, setOpacity, setVisible, destroy };
}
