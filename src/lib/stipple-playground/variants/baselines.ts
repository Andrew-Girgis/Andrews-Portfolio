// Current Phase 2 baselines for direct side-by-side comparison in the playground.

import {
  COMMON_VERT_FOOTER,
  COMMON_VERT_HEADER,
  DEG2RAD,
  keys,
  type StippleVariant,
} from "../types";

const OD_PITCH_KEYS = [[0, 8.2], [0.3, 9.2], [0.7, -1.2], [1.12, -6.4], [1.64, 4.2], [2.12, -2.6], [2.5, 0.5], [2.74, 0]] as const;
const OD_HEAVE_KEYS = [[0, 44], [0.32, 48], [0.76, -6], [1.2, -38], [1.7, 20], [2.18, -14], [2.54, 2.5], [2.74, 0]] as const;
const OD_SURGE_KEYS = [[0, -6], [0.32, -8], [0.72, 20], [1.12, 54], [1.64, 2], [2.12, 28], [2.52, 4], [2.74, 0]] as const;
const OD_SCALE_KEYS = [[0, 0.86], [0.45, 0.875], [1.14, 0.915], [1.7, 0.955], [2.16, 0.972], [2.72, 1]] as const;
const OD_WIND_KEYS = [[0, 0.95], [0.55, 1.05], [1.1, 1.15], [1.68, 0.85], [2.14, 0.65], [2.54, 0.16], [2.75, 0]] as const;
const OD_GAZE_KEYS = [[0, -3.2], [0.34, -3.8], [1.16, 2.8], [1.68, -1.8], [2.16, 1.1], [2.74, 0]] as const;
const OD_FOAM_KEYS = [[0, 0.95], [0.55, 1.05], [1.18, 0.92], [1.72, 0.74], [2.2, 0.45], [2.56, 0.12], [2.75, 0]] as const;

export const odysseusBaseline: StippleVariant = {
  id: "odysseus-baseline",
  figure: "odysseus",
  title: "Current Baseline",
  subtitle: "2-crest swell without breaking wave or spray FX",
  author: "Phase 2 baseline",
  duration: 3.2,
  dissolveStart: 2.8,
  fxCount: 0,
  vertSrc: `${COMMON_VERT_HEADER}
const float PI = 3.14159265;
const vec2 KEEL = vec2(430.0, 1290.0);
const vec2 NECK = vec2(580.0, 392.0);

void main() {
  float isStar = a_rigB.y;
  float first = a_rigB.z;
  float arrive = a_rigB.w;
  float tSince = u_time - arrive;
  if (first < 0.5 && tSince < 0.0) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 0.0; v_alpha = 0.0; return;
  }
  float flight = max(a_drift.z, 0.001);
  float starProg = clamp(tSince / flight, 0.0, 1.0);
  float bodyEmerge = smoothstep(0.0, 0.20, first > 0.5 ? u_time : tSince);
  float starEmerge = smoothstep(0.0, 0.50, starProg);
  float starSin = starProg >= 1.0 ? 0.0 : sin(PI * starProg);
  float starGlint = starSin * starSin;
  float emerge = isStar > 0.5 ? starEmerge : bodyEmerge;
  vec2 p0 = a_posSize.xy;
  vec2 p = p0;
  if (isStar < 0.5) {
    float sail = a_rigA.x; float cloth = a_rigA.y; float foam = a_rigA.z;
    float gaze = a_rigA.w; float tunic = a_rigB.x;
    if (foam > 0.5) {
      float roll = p0.x / 52.0 + u_time * 6.5;
      p.x = p0.x + u_p1.z * (-42.0 + 20.0 * cos(roll));
      p.y = p0.y + u_p0.y * 0.40 - u_p1.z * (10.0 + 22.0 * sin(roll));
    } else {
      float uSail = clamp((p0.y - 65.0) / 360.0, 0.0, 1.0);
      float belly = sin(PI * clamp(uSail * 0.92 + 0.08, 0.0, 1.0));
      float leftGuard = smoothstep(32.0, 125.0, p0.x);
      float sailWave = sin(u_time * 3.6 - uSail * 2.6);
      float sailLuff = sin(u_time * 6.4 - uSail * 4.4);
      p.x += sail * u_p1.x * ((-28.0 * leftGuard * belly * (0.45 + 0.55 * sailWave)) + 14.0 * belly * sailWave + 7.0 * leftGuard * uSail * sailLuff);
      p.y += sail * u_p1.x * (-12.0 * belly * cos(u_time * 3.6 - uSail * 2.2));
      float cPhase1 = p0.x / 72.0 - p0.y / 190.0 + u_time * 5.6;
      float cPhase2 = p0.x / 38.0 - p0.y / 120.0 + u_time * 9.0;
      float clothDxRaw = (11.0 * sin(cPhase1) + 3.5 * sin(cPhase2)) * u_p1.x * cloth;
      float clothDx = clothDxRaw < 0.0 ? clothDxRaw * smoothstep(22.0, 85.0, p0.x) : clothDxRaw;
      p += vec2(clothDx, (24.0 * cos(cPhase1) + 6.0 * cos(cPhase2)) * u_p1.x * cloth);
      float tPhase = p0.x / 58.0 + p0.y / 135.0 + u_time * 6.2;
      p += vec2(5.5 * sin(tPhase), 10.5 * cos(tPhase)) * u_p1.x * tunic;
      p = turn(p, NECK, u_p1.y * gaze);
      p = turn(p, KEEL, u_p0.x);
      p.x = KEEL.x + (p.x - KEEL.x) * u_p0.w + u_p0.z;
      p.y = KEEL.y + (p.y + u_p0.y - KEEL.y) * u_p0.w;
    }
    float progress = clamp(tSince / flight, 0.0, 1.0);
    float oneMinus = 1.0 - progress;
    p += a_drift.xy * (first > 0.5 ? 0.0 : oneMinus * oneMinus * oneMinus);
  }
  float rScale = isStar > 0.5 ? (0.25 + 0.75 * emerge + 0.42 * starGlint) : (0.50 + 0.50 * emerge);
  float alphaMul = 1.0;
${COMMON_VERT_FOOTER}`,
  uploadUniforms(gl, u, t) {
    gl.uniform4f(u.uP0, keys(t, OD_PITCH_KEYS) * DEG2RAD, keys(t, OD_HEAVE_KEYS), keys(t, OD_SURGE_KEYS), keys(t, OD_SCALE_KEYS));
    gl.uniform4f(u.uP1, keys(t, OD_WIND_KEYS), keys(t, OD_GAZE_KEYS) * DEG2RAD, keys(t, OD_FOAM_KEYS), 0);
  },
};

const SI_CLIMB_KEYS = [[0, 102], [0.28, 106], [0.84, 34], [1.26, 68], [2.18, 6], [2.72, 0]] as const;
const SI_SCALE_KEYS = [[0, 0.858], [0.28, 0.852], [0.84, 0.952], [1.26, 0.908], [2.18, 0.992], [2.72, 1]] as const;
const SI_ROLL_KEYS = [[0, -9.2], [0.28, -9.8], [0.84, -3.2], [1.26, -7.2], [2.18, -0.6], [2.72, 0]] as const;
const SI_LEAN_KEYS = [[0, 4.4], [0.28, 5.2], [0.78, -2.0], [1.24, 5.6], [1.92, -2.2], [2.38, 0.7], [2.74, 0]] as const;
const SI_CROUCH_KEYS = [[0, 9.0], [0.28, 11.5], [0.78, -4.5], [1.24, 13.5], [1.95, -4.5], [2.4, 1.6], [2.74, 0]] as const;
const SI_FRONT_BEND_KEYS = [[0, 0.7], [0.28, 0.9], [0.78, -0.35], [1.24, 1.0], [1.95, -0.3], [2.4, 0.1], [2.74, 0]] as const;
const SI_BACK_BEND_KEYS = [[0, 0.65], [0.28, 0.85], [0.78, -0.45], [1.24, 0.95], [1.95, -0.4], [2.4, 0.1], [2.74, 0]] as const;
const SI_CLOTH_AMP_KEYS = [[0, 0.75], [0.45, 1.05], [0.92, 0.6], [1.32, 1.15], [1.92, 0.85], [2.42, 0.22], [2.75, 0]] as const;
const SI_CLOTH_DRAG_KEYS = [[0, 0.35], [0.28, 0.15], [0.74, 1.05], [1.22, -0.6], [1.88, 0.95], [2.4, 0.15], [2.75, 0]] as const;

export const sisyphusBaseline: StippleVariant = {
  id: "sisyphus-baseline",
  figure: "sisyphus",
  title: "Current Baseline",
  subtitle: "2D 9-deg stone tilt without 3D roll or scree FX",
  author: "Phase 2 baseline",
  duration: 3.2,
  dissolveStart: 2.8,
  fxCount: 0,
  vertSrc: `${COMMON_VERT_HEADER}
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
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0); gl_PointSize = 0.0; v_alpha = 0.0; return;
  }
  float emerge = smoothstep(0.0, 0.20, first > 0.5 ? u_time : tSince);
  vec2 p0 = a_posSize.xy;
  float stone = a_rigA.x; float upper = a_rigA.y; float backLeg = a_rigA.z;
  float frontLeg = a_rigA.w; float cloth = a_rigB.x; float ground = a_rigB.y;
  float body = (1.0 - ground) * (1.0 - stone);
  vec2 pStone = turn(p0, STONE, u_p0.z);
  vec2 p = mix(p0, pStone, stone);
  p = turn(p, HIP, u_p0.w * upper);
  float crouchMask = body * (1.0 - smoothstep(960.0, 1240.0, p0.y));
  p += u_p1.x * crouchMask * (SLOPE_NORMAL * 0.65 + SLOPE_DOWN * 0.55);
  float frontKnee = frontLeg * smoothstep(740.0, 845.0, p0.y) * (1.0 - smoothstep(940.0, 1080.0, p0.y));
  p += vec2(16.0, 11.0) * u_p1.y * frontKnee;
  float backKnee = backLeg * smoothstep(820.0, 1030.0, p0.y) * (1.0 - smoothstep(1150.0, 1325.0, p0.y));
  p += vec2(11.0, 13.0) * u_p1.z * backKnee;
  float armReach = smoothstep(565.0, 675.0, p0.x) * (1.0 - smoothstep(615.0, 660.0, p0.y)) * body;
  p = mix(p, pStone, armReach);
  float phase = p0.x / 72.0 + p0.y / 145.0 + u_time * 5.2;
  p += vec2(10.0 * u_p1.w * sin(phase) - 8.0 * u_p2.x, 20.0 * u_p1.w * cos(phase) + 4.0 * u_p2.x) * cloth;
  vec2 pMove = SLOPE_PIVOT + (p - SLOPE_PIVOT) * u_p0.y + SLOPE_DOWN * u_p0.x;
  p = mix(pMove, p, ground);
  float flight = max(a_drift.z, 0.001);
  float progress = clamp(tSince / flight, 0.0, 1.0);
  float oneMinus = 1.0 - progress;
  p += a_drift.xy * (first > 0.5 ? 0.0 : oneMinus * oneMinus * oneMinus);
  float rScale = 0.50 + 0.50 * emerge;
  float alphaMul = 1.0;
${COMMON_VERT_FOOTER}`,
  uploadUniforms(gl, u, t) {
    gl.uniform4f(u.uP0, keys(t, SI_CLIMB_KEYS), keys(t, SI_SCALE_KEYS), keys(t, SI_ROLL_KEYS) * DEG2RAD, keys(t, SI_LEAN_KEYS) * DEG2RAD);
    gl.uniform4f(u.uP1, keys(t, SI_CROUCH_KEYS), keys(t, SI_FRONT_BEND_KEYS), keys(t, SI_BACK_BEND_KEYS), keys(t, SI_CLOTH_AMP_KEYS));
    gl.uniform4f(u.uP2, keys(t, SI_CLOTH_DRAG_KEYS), 0, 0, 0);
  },
};
