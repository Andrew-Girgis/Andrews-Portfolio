// Canvas 2D live renderer for the Stippling Sphere diagram.
// Decodes /sketches/stipple/dots/sphere.bin once and reproduces
// scripts/draw-figure-video.py's DIAGRAMS["sphere"] polar motion.

const SPHERE_URL = "/sketches/stipple/dots/sphere.bin";
const CX = 0.487;
const CY = 0.45;
const INNER_DEG = -150;
const OUTER_DEG = -70;
const START_PULL = 1.12;
const MARGIN_NORM = 9 / 800;
const SEED = 61;
const TAU = Math.PI * 2;
const DEG2RAD = Math.PI / 180;
const INK_FILL = "#121212"; // 1 - 0.93 = 0.07 -> rgb(18, 18, 18), matching stipple-diagrams.py

export const SPHERE_DURATION = 2.2;

interface SphereData {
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

let cachedPromise: Promise<SphereData> | null = null;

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

function decodeSphere(buffer: ArrayBuffer): SphereData {
  const view = new DataView(buffer);
  const magic = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  if (magic !== "SDOT") {
    throw new Error(`Unexpected sphere.bin magic: ${magic}`);
  }
  const version = view.getUint16(4, true);
  if (version !== 1) {
    throw new Error(`Unsupported sphere.bin version: ${version}`);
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

  const invCoord = 1 / coordMax;
  let yAcc = 0;
  for (let i = 0; i < count; i++) {
    const x = qx[i] * invCoord;
    yAcc += dy[i];
    const y = yAcc * invCoord;
    restX[i] = x;
    restY[i] = y;
    rNorm[i] = rMin + (qr[i] / 255) * rSpan;
    const dx = x - CX;
    const py = y - CY;
    radius[i] = Math.hypot(dx, py);
    angle[i] = Math.atan2(py, dx);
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
    sweep[i] = (INNER_DEG + (OUTER_DEG - INNER_DEG) * far) * DEG2RAD * (0.75 + rng.random() * 0.5);
    const pull = START_PULL + (1 - START_PULL) * 0.3 * rng.random() + rng.normal() * 0.02;
    pullDelta[i] = pull - 1;
  }

  return { count, size, restX, restY, rNorm, radius, angle, arrive, invSpan, sweep, pullDelta };
}

export function loadSphereData(): Promise<SphereData> {
  if (!cachedPromise) {
    cachedPromise = fetch(SPHERE_URL)
      .then(res => {
        if (!res.ok) throw new Error(`Failed to fetch ${SPHERE_URL}: ${res.status}`);
        return res.arrayBuffer();
      })
      .then(decodeSphere)
      .catch(err => {
        cachedPromise = null;
        throw err;
      });
  }
  return cachedPromise;
}

export interface LiveSphereRenderer {
  canvas: HTMLCanvasElement;
  resize(): void;
  render(t: number): void;
  setOpacity(value: number): void;
  setVisible(visible: boolean): void;
  destroy(): void;
}

export function createSphereRenderer(box: HTMLElement, data: SphereData): LiveSphereRenderer | null {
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

    const { count, restX, restY, rNorm, radius, angle, arrive, invSpan, sweep, pullDelta } = data;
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
          px = (CX + r * Math.cos(a)) * s;
          py = (CY + r * Math.sin(a)) * s;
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
