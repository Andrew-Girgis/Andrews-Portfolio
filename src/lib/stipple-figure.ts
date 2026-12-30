// Raw WebGL point-sprite live renderer for the Stippling Icarus plate.
// Decodes /sketches/stipple/dots/icarus.bin once into a static GPU VBO and renders
// a 2-joint articulated 2.5D bird-wing rig (Shoulder -> Wrist/Carpal -> Primaries +
// trailing feather cupping) across 2 beat-coupled flight surges in 1 draw call.

const ICARUS_URL = "/sketches/stipple/dots/icarus.bin";
const DEG2RAD = Math.PI / 180;

export const ICARUS_DURATION = 3.2;
export const ICARUS_DISSOLVE_START = 2.8;
export const ICARUS_DISSOLVE_DURATION = 0.25;

interface IcarusData {
  count: number;
  width: number;
  height: number;
  vertices: Float32Array; // 16 floats per dot (4 vec4 attributes)
}

let cachedPromise: Promise<IcarusData> | null = null;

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

// 4-phase articulated 2-joint bird-wing biomechanics across 2 full beats:
//   M-fold upstroke (high shoulder + negative wrist droop + inward tuck)
//   -> tall V whip-open -> wide cupped downstroke (2.5D foreshortening + tip aero-flex)
//   -> wrist-led recovery. All curves settle to exact rest (0 / 1) by t = 2.75s,
//   ahead of ICARUS_DISSOLVE_START = 2.80s so the 250ms crossfade has zero ghosting.
const SH_KEYS = [[0, 18], [0.3, 26], [0.54, 17], [1.0, -24], [1.46, 26], [1.72, 13], [2.22, -18], [2.72, 0]] as const;
const WR_KEYS = [[0, -32], [0.3, -38], [0.54, 8], [0.98, -5], [1.42, -38], [1.72, 7], [2.18, -4], [2.42, -5], [2.75, 0]] as const;
const TUCK_KEYS = [[0, 0.87], [0.3, 0.86], [0.56, 1], [1.02, 1], [1.44, 0.86], [1.74, 1], [2.75, 1]] as const;
const FORE_KEYS = [[0, 0], [0.54, 0], [0.86, 0.16], [1.16, 0.08], [1.46, 0], [1.72, 0], [2.08, 0.17], [2.42, 0.11], [2.75, 0]] as const;
const CUP_KEYS = [[0, 16], [0.3, 22], [0.54, 0], [0.76, -34], [1.04, -12], [1.42, 24], [1.72, 0], [1.98, -30], [2.3, -8], [2.75, 0]] as const;
const TIP_KEYS = [[0, -8], [0.32, -10], [0.54, 4], [0.8, 14], [1.06, 2], [1.44, -12], [1.72, 4], [2.02, 12], [2.38, -2], [2.75, 0]] as const;

const ARM_KEYS = [[0, 24], [0.54, 20], [1.05, 11], [1.5, 14], [2.25, 2], [2.72, 0]] as const;
const LEGS_KEYS = [[0, -14], [0.54, -13], [1.05, -10], [1.5, -12], [2.25, -3], [2.72, 0]] as const;
const RIPPLE_KEYS = [[0, 0.9], [0.82, 1.1], [1.45, 0.6], [2.02, 0.8], [2.74, 0]] as const;
const FALL_KEYS = [[0, 1], [0.4, 0.92], [1.1, 0.56], [1.85, 0.28], [2.74, 0]] as const;
const PITCH_KEYS = [[0, -2.5], [0.54, -1.5], [1.0, 2.5], [1.46, -2.0], [2.18, 1.8], [2.74, 0]] as const;
const CLIMB_KEYS = [[0, 0.76], [0.48, 0.77], [1.06, 0.86], [1.58, 0.88], [2.22, 0.95], [2.74, 1]] as const;
const TY_KEYS = [[0, 115], [0.48, 110], [1.06, 56], [1.58, 48], [2.22, 12], [2.74, 0]] as const;
const TX_KEYS = [[0, -8], [0.48, -4], [1.06, 8], [1.58, 8], [2.22, 10], [2.74, 0]] as const;

const VERT_SRC = `
precision highp float;

attribute vec4 a_posSize; // cx, cy, r, alpha
attribute vec4 a_rigA;    // wing, far, arm, legs
attribute vec4 a_rigB;    // cloth, feather, first, arrive
attribute vec4 a_drift;   // dx, dy, flight, unused

uniform float u_time;
uniform vec4 u_wingA;     // shRad, wrRad, tuck, fore
uniform vec2 u_wingB;     // cupPx, tipRad
uniform float u_armRad;
uniform float u_legsRad;
uniform float u_ripple;
uniform float u_fall;
uniform float u_pitchRad;
uniform float u_climb;
uniform vec2 u_translate;
uniform float u_pxScale;
uniform float u_maxPointSize;
uniform vec2 u_srcSize;

varying float v_rDraw;
varying float v_aa;
varying float v_pointSize;
varying float v_alpha;

const vec2 SHOULDER = vec2(530.0, 535.0);
const vec2 WRIST = vec2(305.0, 315.0);
const vec2 FAR_SH = vec2(685.0, 435.0);
const vec2 FAR_WR = vec2(715.0, 315.0);
const vec2 REACH = vec2(762.0, 500.0);
const vec2 HIP = vec2(650.0, 850.0);
const vec2 TORSO_PIVOT = vec2(540.0, 740.0);
const vec2 BODY_PIVOT = vec2(520.0, 1020.0);

// Near wing orthogonal axes: EU along leading bone S->T, EV down-left into trailing feathers.
const vec2 WING_EU = vec2(-0.699854, -0.714286);
const vec2 WING_EV = vec2(-0.714286,  0.699854);
// Far wing span axis along FAR_SH -> tip (775, 215).
const vec2 FAR_EU  = vec2( 0.378550, -0.925581);

vec2 turn(vec2 p, vec2 pivot, float rad) {
  float c = cos(rad);
  float s = sin(rad);
  vec2 d = p - pivot;
  return pivot + vec2(d.x * c - d.y * s, d.x * s + d.y * c);
}

float bendEdge(float v) {
  return v < 18.0 ? 6.0 + 12.0 * exp((v - 18.0) / 12.0) : v;
}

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

  // Smooth, crisp 200ms emergence ramp (radius 0.5->1, alpha 0->1); 100% full ink by t ~ 1.05s.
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

  float shRad = u_wingA.x;
  float wrRad = u_wingA.y;
  float tuck = u_wingA.z;
  float fore = u_wingA.w;
  float cupPx = u_wingB.x;
  float tipRad = u_wingB.y;

  // --- 1. Near wing: 2-joint Shoulder -> Wrist/Carpal -> Primaries + trailing cupping ---
  vec2 dw = p0 - SHOULDER;
  float uWing = clamp(dot(dw, WING_EU) / 680.0, 0.0, 1.0);
  float vWing = clamp(dot(dw, WING_EV) / 260.0, 0.0, 1.0);
  float outerMask = smoothstep(0.30, 0.60, uWing);
  float tipMask = smoothstep(0.64, 1.0, uWing);

  // Inner tuck on upstroke + 2.5D forward-sweep foreshortening on downstroke, then shoulder rotation.
  float spanScale = (1.0 - (1.0 - tuck) * wing * (0.30 + 0.70 * uWing))
                  * (1.0 - fore * wing * (0.20 + 0.80 * uWing));
  p = SHOULDER + (p - SHOULDER) * spanScale;
  p = turn(p, SHOULDER, shRad * wing);

  // Animated carpal/wrist joint W_anim (moved by the exact same inner shoulder transform at u = 0.46).
  float wrScale = (1.0 - (1.0 - tuck) * (0.30 + 0.70 * 0.46))
                * (1.0 - fore * (0.20 + 0.80 * 0.46));
  vec2 wAnim = turn(SHOULDER + (WRIST - SHOULDER) * wrScale, SHOULDER, shRad);

  // Outer primaries hinge around W_anim (M-fold droop -> tall V whip-open) + primary tip aero-flex.
  p = turn(p, wAnim, wrRad * wing * outerMask);
  p = turn(p, wAnim, tipRad * wing * tipMask);

  // Trailing feather cupping along the rotated chord normal (cups air on downstroke, trails on upstroke).
  float netAng = shRad + wrRad * outerMask;
  float ca = cos(netAng);
  float sa = sin(netAng);
  vec2 evRot = vec2(WING_EV.x * ca - WING_EV.y * sa, WING_EV.x * sa + WING_EV.y * ca);
  float cupAmt = cupPx * wing * (vWing * vWing * 0.65 + vWing * 0.35) * (0.35 + 0.65 * uWing);
  p += evRot * cupAmt;

  // --- 2. Far wing: mirrored 2-joint wrist fold + whip-open + downstroke ---
  float uFar = clamp(dot(p0 - FAR_SH, FAR_EU) / 245.0, 0.0, 1.0);
  float farOuter = smoothstep(0.32, 0.62, uFar);
  float farScale = (1.0 - (1.0 - tuck) * far * uFar) * (1.0 - 0.70 * fore * far * uFar);
  p = FAR_SH + (p - FAR_SH) * farScale;
  p = turn(p, FAR_SH, -0.85 * shRad * far);

  float fwScale = (1.0 - (1.0 - tuck) * 0.50) * (1.0 - 0.70 * fore * 0.50);
  vec2 fwAnim = turn(FAR_SH + (FAR_WR - FAR_SH) * fwScale, FAR_SH, -0.85 * shRad);
  p = turn(p, fwAnim, -0.90 * wrRad * far * farOuter);

  // --- 3. Coupled arm reach, trailing legs, cloth billow, loose feathers, & 2-surge climb ---
  p = turn(p, REACH, u_armRad * arm);
  p = turn(p, HIP, u_legsRad * legs * notFeather);

  float ripple = u_ripple * cloth * notFeather;
  float phase = p0.x / 75.0 + p0.y / 160.0 + u_time * 5.0;
  p += vec2(10.0 * ripple * sin(phase), 26.0 * ripple * cos(phase));

  float fall = u_fall * feather;
  p += vec2(-55.0 * fall * sin(u_time * 3.2), -200.0 * fall);

  p = turn(p, TORSO_PIVOT, u_pitchRad * notFeather);
  p = BODY_PIVOT + (p - BODY_PIVOT) * u_climb + u_translate;

  p.x = bendEdge(p.x);
  p.y = bendEdge(p.y);

  // Per-dot airflow wake drift settle (all dots finish by t ~ 1.40s).
  float flight = max(a_drift.z, 0.001);
  float progress = clamp(tSince / flight, 0.0, 1.0);
  float oneMinus = 1.0 - progress;
  float left = first > 0.5 ? 0.0 : (oneMinus * oneMinus * oneMinus);
  p += a_drift.xy * left;

  // Keep clean white borders and corners while dots are still drifting in.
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

  // Area-preserving subpixel coverage: tiny dots stay soft instead of shimmering.
  float rPx = a_posSize.z * (0.50 + 0.50 * emerge) * u_pxScale;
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

function decodeIcarus(buffer: ArrayBuffer): IcarusData {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== "IDOT") {
    throw new Error(`Unexpected icarus.bin magic: ${magic}`);
  }
  const version = view.getUint16(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported icarus.bin version: ${version}`);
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
  const qwing = new Uint8Array(buffer, offset, count); offset += count;
  const qfar = new Uint8Array(buffer, offset, count); offset += count;
  const qarm = new Uint8Array(buffer, offset, count); offset += count;
  const qlegs = new Uint8Array(buffer, offset, count); offset += count;
  const qcloth = new Uint8Array(buffer, offset, count); offset += count;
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

    // a_posSize
    vertices[base] = cx;
    vertices[base + 1] = cy;
    vertices[base + 2] = qr[i] * inv255 * rMax;
    vertices[base + 3] = qalpha[i] * inv255;

    // a_rigA
    vertices[base + 4] = qwing[i] * inv255;
    vertices[base + 5] = qfar[i] * inv255;
    vertices[base + 6] = qarm[i] * inv255;
    vertices[base + 7] = qlegs[i] * inv255;

    // a_rigB
    const bitFlags = qflags[i];
    vertices[base + 8] = qcloth[i] * inv255;
    vertices[base + 9] = (bitFlags & 1) !== 0 ? 1 : 0;
    vertices[base + 10] = (bitFlags & 2) !== 0 ? 1 : 0;
    vertices[base + 11] = qarrive[i] * inv255 * arriveMax;

    // a_drift
    vertices[base + 12] = qdx[i] * invDrift;
    vertices[base + 13] = qdy[i] * invDrift;
    vertices[base + 14] = flightMin + qflight[i] * inv255 * flightSpan;
    vertices[base + 15] = 0;
  }

  return { count, width, height, vertices };
}

export function loadIcarusData(): Promise<IcarusData> {
  if (!cachedPromise) {
    cachedPromise = fetch(ICARUS_URL)
      .then(res => {
        if (!res.ok) throw new Error(`Failed to fetch ${ICARUS_URL}: ${res.status}`);
        return res.arrayBuffer();
      })
      .then(decodeIcarus)
      .catch(err => {
        cachedPromise = null;
        throw err;
      });
  }
  return cachedPromise;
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

export interface LiveIcarusRenderer {
  canvas: HTMLCanvasElement;
  resize(): void;
  render(t: number): boolean;
  setOpacity(value: number): void;
  setVisible(visible: boolean): void;
  destroy(): void;
}

export function createIcarusRenderer(
  box: HTMLElement,
  data: IcarusData,
  onContextLost: () => void,
): LiveIcarusRenderer | null {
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

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERT_SRC);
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
  const uWingA = gl.getUniformLocation(program, "u_wingA");
  const uWingB = gl.getUniformLocation(program, "u_wingB");
  const uArmRad = gl.getUniformLocation(program, "u_armRad");
  const uLegsRad = gl.getUniformLocation(program, "u_legsRad");
  const uRipple = gl.getUniformLocation(program, "u_ripple");
  const uFall = gl.getUniformLocation(program, "u_fall");
  const uPitchRad = gl.getUniformLocation(program, "u_pitchRad");
  const uClimb = gl.getUniformLocation(program, "u_climb");
  const uTranslate = gl.getUniformLocation(program, "u_translate");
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

    const clamped = Math.max(0, Math.min(t, ICARUS_DURATION));
    gl.useProgram(program);
    gl.uniform1f(uTime, clamped);
    gl.uniform4f(
      uWingA,
      keys(clamped, SH_KEYS) * DEG2RAD,
      keys(clamped, WR_KEYS) * DEG2RAD,
      keys(clamped, TUCK_KEYS),
      keys(clamped, FORE_KEYS),
    );
    gl.uniform2f(uWingB, keys(clamped, CUP_KEYS), keys(clamped, TIP_KEYS) * DEG2RAD);
    gl.uniform1f(uArmRad, keys(clamped, ARM_KEYS) * DEG2RAD);
    gl.uniform1f(uLegsRad, keys(clamped, LEGS_KEYS) * DEG2RAD);
    gl.uniform1f(uRipple, keys(clamped, RIPPLE_KEYS));
    gl.uniform1f(uFall, keys(clamped, FALL_KEYS));
    gl.uniform1f(uPitchRad, keys(clamped, PITCH_KEYS) * DEG2RAD);
    gl.uniform1f(uClimb, keys(clamped, CLIMB_KEYS));
    gl.uniform2f(uTranslate, keys(clamped, TX_KEYS), keys(clamped, TY_KEYS));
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
