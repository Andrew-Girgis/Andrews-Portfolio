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
// 2. ODYSSEUS — 2-crest ocean swell, billowing sail/cloak, rolling foam, stars
// ============================================================================
const OD_PITCH_KEYS = [[0, 8.2], [0.3, 9.2], [0.7, -1.2], [1.12, -6.4], [1.64, 4.2], [2.12, -2.6], [2.5, 0.5], [2.74, 0]] as const;
const OD_HEAVE_KEYS = [[0, 44], [0.32, 48], [0.76, -6], [1.2, -38], [1.7, 20], [2.18, -14], [2.54, 2.5], [2.74, 0]] as const;
const OD_SURGE_KEYS = [[0, -6], [0.32, -8], [0.72, 20], [1.12, 54], [1.64, 2], [2.12, 28], [2.52, 4], [2.74, 0]] as const;
const OD_SCALE_KEYS = [[0, 0.86], [0.45, 0.875], [1.14, 0.915], [1.7, 0.955], [2.16, 0.972], [2.72, 1]] as const;
const OD_WIND_KEYS = [[0, 0.95], [0.55, 1.05], [1.1, 1.15], [1.68, 0.85], [2.14, 0.65], [2.54, 0.16], [2.75, 0]] as const;
const OD_GAZE_KEYS = [[0, -3.2], [0.34, -3.8], [1.16, 2.8], [1.68, -1.8], [2.16, 1.1], [2.74, 0]] as const;
const OD_FOAM_KEYS = [[0, 0.95], [0.55, 1.05], [1.18, 0.92], [1.72, 0.74], [2.2, 0.45], [2.56, 0.12], [2.75, 0]] as const;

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
// 4. SISYPHUS — two uphill heaves, weighted slip & brace, boulder contact lock
// ============================================================================
const SI_CLIMB_KEYS = [[0, 102], [0.28, 106], [0.84, 34], [1.26, 68], [2.18, 6], [2.72, 0]] as const;
const SI_SCALE_KEYS = [[0, 0.858], [0.28, 0.852], [0.84, 0.952], [1.26, 0.908], [2.18, 0.992], [2.72, 1]] as const;
const SI_ROLL_KEYS = [[0, -9.2], [0.28, -9.8], [0.84, -3.2], [1.26, -7.2], [2.18, -0.6], [2.72, 0]] as const;
const SI_LEAN_KEYS = [[0, 4.4], [0.28, 5.2], [0.78, -2.0], [1.24, 5.6], [1.92, -2.2], [2.38, 0.7], [2.74, 0]] as const;
const SI_CROUCH_KEYS = [[0, 9.0], [0.28, 11.5], [0.78, -4.5], [1.24, 13.5], [1.95, -4.5], [2.4, 1.6], [2.74, 0]] as const;
const SI_FRONT_BEND_KEYS = [[0, 0.7], [0.28, 0.9], [0.78, -0.35], [1.24, 1.0], [1.95, -0.3], [2.4, 0.1], [2.74, 0]] as const;
const SI_BACK_BEND_KEYS = [[0, 0.65], [0.28, 0.85], [0.78, -0.45], [1.24, 0.95], [1.95, -0.4], [2.4, 0.1], [2.74, 0]] as const;
const SI_CLOTH_AMP_KEYS = [[0, 0.75], [0.45, 1.05], [0.92, 0.6], [1.32, 1.15], [1.92, 0.85], [2.42, 0.22], [2.75, 0]] as const;
const SI_CLOTH_DRAG_KEYS = [[0, 0.35], [0.28, 0.15], [0.74, 1.05], [1.22, -0.6], [1.88, 0.95], [2.4, 0.15], [2.75, 0]] as const;

const COMMON_VERT_HEADER = `
precision highp float;

attribute vec4 a_posSize; // cx, cy, r, alpha
attribute vec4 a_rigA;    // w0, w1, w2, w3
attribute vec4 a_rigB;    // w4, flag0, first, arrive
attribute vec4 a_drift;   // dx, dy, flight, unused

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
  float alpha = a_posSize.w * emerge;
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
${COMMON_VERT_FOOTER}`;

const ODYSSEUS_VERT_SRC = `${COMMON_VERT_HEADER}
const float PI = 3.14159265;
const vec2 KEEL = vec2(430.0, 1290.0);
const vec2 NECK = vec2(580.0, 392.0);

void main() {
  float isStar = a_rigB.y;
  float first = a_rigB.z;
  float arrive = a_rigB.w;
  float tSince = u_time - arrive;

  if (first < 0.5 && tSince < 0.0) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  float flight = max(a_drift.z, 0.001);
  float starProg = clamp(tSince / flight, 0.0, 1.0);
  float bodyEmerge = smoothstep(0.0, 0.20, first > 0.5 ? u_time : tSince);
  float starEmerge = smoothstep(0.0, 0.50, starProg);
  float starSin = starProg >= 1.0 ? 0.0 : sin(PI * starProg);
  float starGlint = starSin * starSin;
  float emerge = isStar > 0.5 ? starEmerge : bodyEmerge;

  if (emerge <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  vec2 p0 = a_posSize.xy;
  vec2 p = p0;

  if (isStar < 0.5) {
    float sail = a_rigA.x;
    float cloth = a_rigA.y;
    float foam = a_rigA.z;
    float gaze = a_rigA.w;
    float tunic = a_rigB.x;

    // u_p0 = (pitchRad, heavePx, surgePx, scale), u_p1 = (wind, gazeRad, foamAmp, 0)
    float pitchRad = u_p0.x;
    float heavePx = u_p0.y;
    float surgePx = u_p0.z;
    float scale = u_p0.w;
    float wind = u_p1.x;
    float gazeRad = u_p1.y;
    float foamAmp = u_p1.z;

    if (foam > 0.5) {
      float roll = p0.x / 52.0 + u_time * 6.5;
      p.x = p0.x + foamAmp * (-42.0 + 20.0 * cos(roll));
      p.y = p0.y + heavePx * 0.40 - foamAmp * (10.0 + 22.0 * sin(roll));
    } else {
      float uSail = clamp((p0.y - 65.0) / 360.0, 0.0, 1.0);
      float belly = sin(PI * clamp(uSail * 0.92 + 0.08, 0.0, 1.0));
      float leftGuard = smoothstep(32.0, 125.0, p0.x);
      float sailWave = sin(u_time * 3.6 - uSail * 2.6);
      float sailLuff = sin(u_time * 6.4 - uSail * 4.4);
      p.x += sail * wind * (
        (-28.0 * leftGuard * belly * (0.45 + 0.55 * sailWave))
        + 14.0 * belly * sailWave
        + 7.0 * leftGuard * uSail * sailLuff
      );
      p.y += sail * wind * (-12.0 * belly * cos(u_time * 3.6 - uSail * 2.2));

      float cPhase1 = p0.x / 72.0 - p0.y / 190.0 + u_time * 5.6;
      float cPhase2 = p0.x / 38.0 - p0.y / 120.0 + u_time * 9.0;
      float clothDxRaw = (11.0 * sin(cPhase1) + 3.5 * sin(cPhase2)) * wind * cloth;
      float clothDx = clothDxRaw < 0.0 ? clothDxRaw * smoothstep(22.0, 85.0, p0.x) : clothDxRaw;
      float clothDy = (24.0 * cos(cPhase1) + 6.0 * cos(cPhase2)) * wind * cloth;
      p += vec2(clothDx, clothDy);

      float tPhase = p0.x / 58.0 + p0.y / 135.0 + u_time * 6.2;
      p += vec2(5.5 * sin(tPhase), 10.5 * cos(tPhase)) * wind * tunic;

      p = turn(p, NECK, gazeRad * gaze);
      p = turn(p, KEEL, pitchRad);
      p.x = KEEL.x + (p.x - KEEL.x) * scale + surgePx;
      p.y = KEEL.y + (p.y + heavePx - KEEL.y) * scale;
    }

    float progress = clamp(tSince / flight, 0.0, 1.0);
    float oneMinus = 1.0 - progress;
    float left = first > 0.5 ? 0.0 : (oneMinus * oneMinus * oneMinus);
    p += a_drift.xy * left;
  }

  float rScale = isStar > 0.5
    ? (0.25 + 0.75 * emerge + 0.42 * starGlint)
    : (0.50 + 0.50 * emerge);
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
${COMMON_VERT_FOOTER}`;

const SISYPHUS_VERT_SRC = `${COMMON_VERT_HEADER}
const vec2 HIP = vec2(485.0, 770.0);
const vec2 STONE = vec2(965.0, 465.0);
const vec2 SLOPE_PIVOT = vec2(580.0, 1085.0);
const vec2 SLOPE_DOWN = vec2(-0.835, 0.550);
const vec2 SLOPE_NORMAL = vec2(0.550, 0.835);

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

  float stone = a_rigA.x;
  float upper = a_rigA.y;
  float backLeg = a_rigA.z;
  float frontLeg = a_rigA.w;
  float cloth = a_rigB.x;
  float ground = a_rigB.y;
  float moving = 1.0 - ground;
  float body = moving * (1.0 - stone);

  // u_p0 = (climbPx, scale, rollRad, leanRad), u_p1 = (crouchPx, frontBend, backBend, clothAmp)
  // u_p2 = (clothDrag, 0, 0, 0)
  float climbPx = u_p0.x;
  float scale = u_p0.y;
  float rollRad = u_p0.z;
  float leanRad = u_p0.w;
  float crouchPx = u_p1.x;
  float frontBend = u_p1.y;
  float backBend = u_p1.z;
  float clothAmp = u_p1.w;
  float clothDrag = u_p2.x;

  vec2 pStone = turn(p0, STONE, rollRad);
  vec2 p = mix(p0, pStone, stone);
  p = turn(p, HIP, leanRad * upper);

  float crouchMask = body * (1.0 - smoothstep(960.0, 1240.0, p0.y));
  p += crouchPx * crouchMask * (SLOPE_NORMAL * 0.65 + SLOPE_DOWN * 0.55);

  float frontKnee = frontLeg * smoothstep(740.0, 845.0, p0.y) * (1.0 - smoothstep(940.0, 1080.0, p0.y));
  p += vec2(16.0, 11.0) * frontBend * frontKnee;

  float backKnee = backLeg * smoothstep(820.0, 1030.0, p0.y) * (1.0 - smoothstep(1150.0, 1325.0, p0.y));
  p += vec2(11.0, 13.0) * backBend * backKnee;

  float armReach = smoothstep(565.0, 675.0, p0.x) * (1.0 - smoothstep(615.0, 660.0, p0.y)) * body;
  p = mix(p, pStone, armReach);

  float phase = p0.x / 72.0 + p0.y / 145.0 + u_time * 5.2;
  p += vec2(10.0 * clothAmp * sin(phase) - 8.0 * clothDrag, 20.0 * clothAmp * cos(phase) + 4.0 * clothDrag) * cloth;

  vec2 pMove = SLOPE_PIVOT + (p - SLOPE_PIVOT) * scale + SLOPE_DOWN * climbPx;
  p = mix(pMove, p, ground);

  float flight = max(a_drift.z, 0.001);
  float progress = clamp(tSince / flight, 0.0, 1.0);
  float oneMinus = 1.0 - progress;
  float left = first > 0.5 ? 0.0 : (oneMinus * oneMinus * oneMinus);
  p += a_drift.xy * left;

  float rScale = 0.50 + 0.50 * emerge;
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
  { vert: string; upload: (gl: WebGLRenderingContext, u: UniformSlots, t: number) => void }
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
        keys(t, OD_WIND_KEYS),
        keys(t, OD_GAZE_KEYS) * DEG2RAD,
        keys(t, OD_FOAM_KEYS),
        0,
      );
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
    upload(gl, u, t) {
      gl.uniform4f(
        u.uP0,
        keys(t, SI_CLIMB_KEYS),
        keys(t, SI_SCALE_KEYS),
        keys(t, SI_ROLL_KEYS) * DEG2RAD,
        keys(t, SI_LEAN_KEYS) * DEG2RAD,
      );
      gl.uniform4f(
        u.uP1,
        keys(t, SI_CROUCH_KEYS),
        keys(t, SI_FRONT_BEND_KEYS),
        keys(t, SI_BACK_BEND_KEYS),
        keys(t, SI_CLOTH_AMP_KEYS),
      );
      gl.uniform4f(u.uP2, keys(t, SI_CLOTH_DRAG_KEYS), 0, 0, 0);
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
  gl.bufferData(gl.ARRAY_BUFFER, data.vertices, gl.STATIC_DRAW);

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
    gl.drawArrays(gl.POINTS, 0, data.count);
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
