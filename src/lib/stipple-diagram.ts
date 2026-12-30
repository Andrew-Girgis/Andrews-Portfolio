// Canvas 2D live renderer for all four Stippling diagrams (sphere, moon, orbit, sun).
// Decodes /sketches/stipple/dots/<name>.bin once per diagram and reproduces
// scripts/draw-figure-video.py's DIAGRAMS elliptical/polar motion.

const MARGIN_NORM = 9 / 800;
const SEED = 61;
const TAU = Math.PI * 2;
const DEG2RAD = Math.PI / 180;
const INK_FILL = "#121212"; // 1 - 0.93 = 0.07 -> rgb(18, 18, 18), matching stipple-diagrams.py

export const DIAGRAM_DURATION = 2.2;
// Back-compat alias
export const SPHERE_DURATION = DIAGRAM_DURATION;

export type StippleDiagramName = "sphere" | "orbit" | "moon" | "sun";

interface DiagramSpec {
  cx: number;
  cy: number;
  tiltDeg: number;
  squash: number;
  innerDeg: number;
  outerDeg: number;
  startPull: number;
}

// Exact motion parameters from scripts/draw-figure-video.py DIAGRAMS
const DIAGRAM_SPECS: Record<StippleDiagramName, DiagramSpec> = {
  sphere: { cx: 0.487, cy: 0.45, tiltDeg: 0, squash: 1, innerDeg: -150, outerDeg: -70, startPull: 1.12 },
  orbit: { cx: 0.4365, cy: 0.4875, tiltDeg: -19, squash: 0.4, innerDeg: -330, outerDeg: -80, startPull: 1 },
  moon: { cx: 0.4735, cy: 0.545, tiltDeg: 0, squash: 1, innerDeg: -20, outerDeg: -115, startPull: 1.06 },
  sun: { cx: 0.5145, cy: 0.4865, tiltDeg: 0, squash: 1, innerDeg: 0, outerDeg: 14, startPull: 0.42 },
};

export function isStippleDiagram(name: string | undefined): name is StippleDiagramName {
  return !!name && name in DIAGRAM_SPECS;
}

export interface DiagramData {
  name: StippleDiagramName;
  spec: DiagramSpec;
  cosTilt: number;
  sinTilt: number;
  count: number;
  size: number;
  restX: Float32Array;
  restY: Float32Array;
  rNorm: Float32Array;
  radius: Float32Array;
  angle: Float32Array;
  arrive: Float32Array;
  invSpan: Float32Array;
  sweep: Float32Array;
  pullDelta: Float32Array;
}

const cachedPromises = new Map<StippleDiagramName, Promise<DiagramData>>();

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

// Deterministic Mulberry32 PRNG + Box-Muller normal for repeatable choreography.
function createRng(seed: number) {
  let state = seed >>> 0;
  let spare: number | null = null;
  function random(): number {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function normal(): number {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    let u = 0;
    while (u <= 1e-12) u = random();
    const v = random();
    const mag = Math.sqrt(-2 * Math.log(u));
    spare = mag * Math.sin(TAU * v);
    return mag * Math.cos(TAU * v);
  }
  return { random, normal };
}

function quantile(values: Float32Array, q: number): number {
  const copy = new Float32Array(values);
  copy.sort();
  const pos = q * (copy.length - 1);
  const lo = Math.floor(pos);
  const hi = Math.min(lo + 1, copy.length - 1);
  return copy[lo] + (copy[hi] - copy[lo]) * (pos - lo);
}

function decodeDiagram(name: StippleDiagramName, buffer: ArrayBuffer): DiagramData {
  const spec = DIAGRAM_SPECS[name];
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== "SDOT") {
    throw new Error(`Unexpected ${name}.bin magic: ${magic}`);
  }
  const version = view.getUint16(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported ${name}.bin version: ${version}`);
  }
  const coordMax = view.getUint16(6, true);
  const count = view.getUint32(8, true);
  const size = view.getUint16(12, true);
  const rMin = view.getFloat32(16, true);
  const rMax = view.getFloat32(20, true);
  const rSpan = rMax - rMin;

  let offset = 24;
  const qx = new Uint16Array(buffer, offset, count);
  offset += count * 2;
  const dy = new Uint16Array(buffer, offset, count);
  offset += count * 2;
  const qr = new Uint8Array(buffer, offset, count);

  const restX = new Float32Array(count);
  const restY = new Float32Array(count);
  const rNorm = new Float32Array(count);
  const radius = new Float32Array(count);
  const angle = new Float32Array(count);

  const tiltRad = spec.tiltDeg * DEG2RAD;
  const cosTilt = Math.cos(tiltRad);
  const sinTilt = Math.sin(tiltRad);
  // Inverse tilt (-tiltRad): cos(-a) = cos(a), sin(-a) = -sin(a)
  const invSquash = 1 / spec.squash;
  const invCoord = 1 / coordMax;
  let yAcc = 0;

  for (let i = 0; i < count; i++) {
    const x = qx[i] * invCoord;
    yAcc += dy[i];
    const y = yAcc * invCoord;
    restX[i] = x;
    restY[i] = y;
    rNorm[i] = rMin + (qr[i] / 255) * rSpan;

    const dx = x - spec.cx;
    const py = y - spec.cy;
    const rx = dx * cosTilt + py * sinTilt;
    const ry = (-dx * sinTilt + py * cosTilt) * invSquash;
    radius[i] = Math.hypot(rx, ry);
    angle[i] = Math.atan2(ry, rx);
  }

  const q98 = Math.max(quantile(radius, 0.98), 1e-6);
  const arrive = new Float32Array(count);
  const invSpan = new Float32Array(count);
  const sweep = new Float32Array(count);
  const pullDelta = new Float32Array(count);
  const rng = createRng(SEED);

  for (let i = 0; i < count; i++) {
    const far = clamp(radius[i] / q98, 0, 1);
    const first = rng.random() < 0.3;
    const arr = first ? 0 : clamp(0.05 + 0.75 * far + rng.normal() * 0.12, 0, 1.05);
    const land = clamp(arr + 0.6 + rng.random() * 0.4, 1.0, 1.9);
    arrive[i] = arr;
    invSpan[i] = 1 / Math.max(land - arr, 1e-4);
    sweep[i] =
      (spec.innerDeg + (spec.outerDeg - spec.innerDeg) * far) *
      DEG2RAD *
      (0.75 + rng.random() * 0.5);
    const pull = spec.startPull + (1 - spec.startPull) * 0.3 * rng.random() + rng.normal() * 0.02;
    pullDelta[i] = pull - 1;
  }

  return {
    name,
    spec,
    cosTilt,
    sinTilt,
    count,
    size,
    restX,
    restY,
    rNorm,
    radius,
    angle,
    arrive,
    invSpan,
    sweep,
    pullDelta,
  };
}

export function loadDiagramData(name: StippleDiagramName): Promise<DiagramData> {
  let promise = cachedPromises.get(name);
  if (!promise) {
    const url = `/sketches/stipple/dots/${name}.bin`;
    promise = fetch(url)
      .then(res => {
        if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
        return res.arrayBuffer();
      })
      .then(buf => decodeDiagram(name, buf))
      .catch(err => {
        cachedPromises.delete(name);
        throw err;
      });
    cachedPromises.set(name, promise);
  }
  return promise;
}

export interface LiveDiagramRenderer {
  canvas: HTMLCanvasElement;
  resize(): void;
  render(t: number): void;
  setOpacity(value: number): void;
  setVisible(visible: boolean): void;
  destroy(): void;
}

export function createDiagramRenderer(box: HTMLElement, data: DiagramData): LiveDiagramRenderer | null {
  const canvas = document.createElement("canvas");
  canvas.className = "stipple-live-canvas";
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) return null;

  box.append(canvas);
  let backingSize = 0;

  function resize() {
    const rect = box.getBoundingClientRect();
    const cssSize = Math.max(rect.width, rect.height, 1);
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const next = Math.max(1, Math.min(Math.round(cssSize * dpr), 1024));
    if (next !== backingSize) {
      backingSize = next;
      canvas.width = next;
      canvas.height = next;
    }
  }

  function render(t: number) {
    if (!backingSize) resize();
    const s = backingSize;
    if (s <= 0) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = INK_FILL;

    const {
      spec,
      cosTilt,
      sinTilt,
      count,
      restX,
      restY,
      rNorm,
      radius,
      angle,
      arrive,
      invSpan,
      sweep,
      pullDelta,
    } = data;
    const { cx, cy, squash } = spec;
    const tilted = spec.tiltDeg !== 0 || squash !== 1;
    const margin = MARGIN_NORM * s;
    const maxCoord = s - margin;
    const settled = t >= 1.92;

    ctx.beginPath();
    if (settled) {
      for (let i = 0; i < count; i++) {
        const px = restX[i] * s;
        const py = restY[i] * s;
        const pr = Math.max(rNorm[i] * s, 0.45);
        ctx.moveTo(px + pr, py);
        ctx.arc(px, py, pr, 0, TAU);
      }
    } else {
      for (let i = 0; i < count; i++) {
        const arr = arrive[i];
        if (t < arr) continue;
        const u = (t - arr) * invSpan[i];
        let px: number;
        let py: number;
        if (u >= 1) {
          px = restX[i] * s;
          py = restY[i] * s;
        } else {
          const oneMinus = 1 - u;
          const left = oneMinus * oneMinus * oneMinus;
          const a = angle[i] + sweep[i] * left;
          const r = radius[i] * (1 + pullDelta[i] * left);
          const ux = r * Math.cos(a);
          const uy = r * Math.sin(a) * squash;
          if (tilted) {
            px = (cx + ux * cosTilt - uy * sinTilt) * s;
            py = (cy + ux * sinTilt + uy * cosTilt) * s;
          } else {
            px = (cx + ux) * s;
            py = (cy + uy) * s;
          }
        }
        if (px <= margin || px >= maxCoord || py <= margin || py >= maxCoord) continue;
        const pr = Math.max(rNorm[i] * s, 0.45);
        ctx.moveTo(px + pr, py);
        ctx.arc(px, py, pr, 0, TAU);
      }
    }
    ctx.fill();
  }

  function setOpacity(value: number) {
    canvas.style.opacity = String(value);
  }

  function setVisible(visible: boolean) {
    canvas.style.visibility = visible ? "visible" : "hidden";
  }

  function destroy() {
    canvas.remove();
  }

  resize();
  return { canvas, resize, render, setOpacity, setVisible, destroy };
}
