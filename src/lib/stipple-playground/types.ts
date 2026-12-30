// Shared types, math helpers, and GLSL building blocks for the Stipple Animation Playground.

export type PlaygroundFigure = "odysseus" | "sisyphus";

export interface VariantUniforms {
  uP0: WebGLUniformLocation | null;
  uP1: WebGLUniformLocation | null;
  uP2: WebGLUniformLocation | null;
  uP3: WebGLUniformLocation | null;
}

export interface StippleVariant {
  id: string;
  figure: PlaygroundFigure;
  title: string;
  subtitle: string;
  author: string;
  duration: number;       // Total Live duration (seconds), e.g. 3.2
  dissolveStart: number;  // Dissolve start (seconds), e.g. 2.8 (all motion & FX must be 0 by 2.75s)
  fxCount: number;        // Number of ephemeral stipple FX particles (0..3200)
  /**
   * Optional deterministic generator for ephemeral FX particles.
   * Returns a Float32Array of length `count * 16` (4 vec4s per particle):
   *   [0..3]  a_posSize (x, y, r, alpha)
   *   [4..7]  a_rigA    (custom per-particle seed/params)
   *   [8..11] a_rigB    (custom per-particle seed/params)
   *   [12..15] a_drift  (custom params in xyz; engine automatically sets [15] = 1.0 to flag FX!)
   */
  buildFxVertices?: (count: number) => Float32Array;
  /** Complete GLSL ES 1.00 vertex shader using COMMON_VERT_HEADER + COMMON_VERT_FOOTER. */
  vertSrc: string;
  /** Upload per-frame animation uniforms (uP0..uP3 = 16 floats total). */
  uploadUniforms: (gl: WebGLRenderingContext, u: VariantUniforms, t: number) => void;
}

export const DEG2RAD = Math.PI / 180;

export function smooth(a: number, b: number, x: number): number {
  const u = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
}

export function keys(t: number, points: readonly (readonly [number, number])[]): number {
  let idx = 0;
  for (let i = 0; i < points.length - 1; i++) {
    if (t >= points[i][0]) idx = i;
  }
  const [t0, v0] = points[idx];
  const [t1, v1] = points[Math.min(idx + 1, points.length - 1)];
  if (t1 === t0) return v1;
  return v0 + (v1 - v0) * smooth(t0, t1, t);
}

// Deterministic Mulberry32 PRNG for reproducible FX particle clouds across reloads.
export function createRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const COMMON_VERT_HEADER = `
precision highp float;

attribute vec4 a_posSize; // cx, cy, r, alpha
attribute vec4 a_rigA;    // w0, w1, w2, w3  (or custom FX params when a_drift.w > 0.5)
attribute vec4 a_rigB;    // w4, flag0, first, arrive (or custom FX params)
attribute vec4 a_drift;   // dx, dy, flight, isFx (0.0 = drawing dot, 1.0 = ephemeral FX dot)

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
`;

// Expects the shader body to set: vec2 p, float emerge (0..1), float rScale, float alphaMul (usually 1.0).
export const COMMON_VERT_FOOTER = `
  if (emerge <= 0.002 || alphaMul <= 0.002) {
    gl_Position = vec4(2.0, 2.0, 0.0, 1.0);
    gl_PointSize = 0.0;
    v_alpha = 0.0;
    return;
  }

  if (u_time < 2.65 || a_drift.w > 0.5) {
    bool inside = p.x > 12.0 && p.x < (u_srcSize.x - 12.0) &&
                  p.y > 12.0 && p.y < (u_srcSize.y - 12.0);
    bool cornerOk = min(p.x, u_srcSize.x - p.x) > 30.0 ||
                    min(p.y, u_srcSize.y - p.y) > 30.0;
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
  float alpha = clamp(a_posSize.w * emerge * alphaMul, 0.0, 1.0);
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

export const FRAG_SRC = `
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
