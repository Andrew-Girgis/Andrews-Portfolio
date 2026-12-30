import { createRng, DEG2RAD, keys, smooth, type StippleVariant } from "../types";
import { odysseusVertex } from "./odysseus-bow-breaker";

function buildSquall(count: number): Float32Array {
  const rand = createRng(0x5ea51);
  const dots = new Float32Array(count * 16);
  // Four tapered dots share a velocity and wrap together. The low spindrift
  // rides nearly horizontally beneath the steeper sheets of rain.
  for (let i = 0; i < Math.min(count, 1000); i += 4) {
    const low = i >= 800;
    const x = rand() * 1080;
    const y = rand() * (low ? 490 : 1300);
    const speed = 760 + rand() * 570;
    const slope = low ? 0.12 + rand() * 0.09 : 0.65 + rand() * 0.23;
    const r = 1.45 + 0.82 * rand();
    for (let j = 0; j < 4 && i + j < count; j++) {
      dots.set([x, y, r * (1 - 0.12 * j), 0.9 - 0.13 * j,
        0, speed, slope, j * 0.005, low ? 1 : 0], (i + j) * 16);
    }
  }
  for (let i = 1000; i < count; i++) {
    const r = 1.1 + rand() * 1.55;
    const ink = 0.58 + rand() * 0.4;
    const jitter = rand() + rand() - 1;
    if (i < 1480) {
      dots.set([jitter * 19, rand() * 15, r, ink, 1, rand(), i % 5], i * 16);
    } else {
      // Stagger the sheets vertically and in time so that the leading edge
      // tears free of the following sheet instead of forming a solid mass.
      const sheet = i % 8;
      const vx = -590 - 62 * sheet - rand() * 180;
      const vy = -520 - 73 * sheet + 100 * jitter;
      const delay = 0.027 * (7 - sheet) + 0.14 * rand();
      dots.set([827 + jitter * 32, 1140 - 24 * sheet + rand() * 42, r, ink,
        2, vx, vy, delay, rand() * 6.28], i * 16);
    }
  }
  return dots;
}

const SQUALL = `
    if (a_rigA.x < 0.5) {
      float low = a_rigB.x;
      float span = mix(1300.0, 490.0, low);
      float travel = a_rigA.y * (u_p2.z - a_rigA.w);
      p = mod(p + travel * vec2(-1.0, a_rigA.z), vec2(1080.0, span));
      float seam = smoothstep(0.0, 94.0, min(p.y, span - p.y));
      p += vec2(-28.0, 878.0 * low);
      float band = 0.73 + 0.27 * sin(0.013 * p.x + 0.006 * p.y + 7.0 * u_time);
      // Open the sky from the windward side, revealing the stars first.
      float clear = 1.45 + (1.0 - p.x / 1080.0) * 0.46 + 0.09 * low;
      emerge = band * seam * u_p2.w * (1.0 - smoothstep(clear, clear + 0.23, u_time));
    } else if (a_rigA.x < 1.5) {
      float s = a_rigA.y;
      float crest = u_time - 0.70;
      float lane = a_rigA.z;
      float chop = s * 28.0 - crest * 14.0 + lane * 0.7;
      float lift = smoothstep(-0.33, 0.01, crest) * (1.0 - smoothstep(0.06, 0.49, crest));
      p.x += 663.0 + 310.0 * s - crest * 344.0 - lift * 70.0 * sin(3.14 * s);
      p.y += 1332.0 + lane * 29.0 - (93.0 + 320.0 * lift) * (1.0 - abs(1.0 - 1.28 * s))
        + 22.0 * sin(chop) + 9.0 * sin(chop * 2.3);
      emerge = smoothstep(-0.64, -0.32, crest) * (1.0 - smoothstep(0.37, 0.86, crest));
      rScale = 1.14;
    } else {
      float dt = u_time - 0.70 - a_rigA.w;
      vec2 velocity = a_rigA.yz;
      p += velocity * dt + vec2(-96.0, 965.0) * dt * dt;
      p.y += 36.0 * dt * sin(a_rigB.x + dt * 17.0);
      emerge = smoothstep(0.0, 0.06, dt) * (1.0 - smoothstep(0.62, 1.02, dt));
      rScale = 1.26 - 0.68 * smoothstep(0.12, 0.83, dt);
    }`;

export const odysseusStormSquall: StippleVariant = {
  id: "odysseus-storm-squall",
  figure: "odysseus",
  title: "2. Storm Squall & Stars",
  subtitle: "Rain rakes the deck. The wind drops and four guiding stars appear.",
  author: "Pi · Astra 6.3",
  duration: 3.2,
  dissolveStart: 2.8,
  fxCount: 2200,
  buildFxVertices: buildSquall,
  vertSrc: odysseusVertex(SQUALL),
  uploadUniforms(gl, u, t) {
    gl.uniform4f(u.uP0,
      DEG2RAD * keys(t, [[0, 4.5], [0.28, -3.2], [0.69, 10.5], [1.09, -6.5], [1.46, 3.8], [1.86, -1.6], [2.19, 0.35], [2.55, 0]]),
      keys(t, [[0, 16], [0.31, -22], [0.72, 52], [1.13, -39], [1.49, 21], [1.9, -9], [2.21, 2], [2.56, 0]]),
      keys(t, [[0, 3], [0.28, 47], [0.69, -23], [1.09, 73], [1.48, 1], [1.86, 28], [2.33, 2], [2.55, 0]]),
      keys(t, [[0, 0.925], [0.72, 0.935], [1.6, 0.964], [2.54, 1]]));
    gl.uniform4f(u.uP1,
      keys(t, [[0, 0.48], [0.32, 0.2], [0.73, 1.08], [1.19, 0.23], [1.48, 0.55], [1.99, -0.11], [2.57, 0]]),
      keys(t, [[0, 1], [0.29, 1.34], [0.49, 0.94], [0.73, 1.59], [1.1, 1.13], [1.45, 1.37], [1.91, 0.19], [2.44, 0]]),
      DEG2RAD * keys(t, [[0, 1], [0.3, -1], [0.7, 3.5], [1.1, -2], [1.44, 2], [1.97, -5], [2.64, 0]]),
      keys(t, [[0, 0.8], [0.7, 1.2], [1.5, 0.76], [2.14, 0]]));
    // Integrate the gust speed so the rain never reverses during a lull.
    const travel = t + 0.23 * smooth(0.38, 0.93, t) + 0.12 * smooth(1.14, 1.52, t);
    gl.uniform4f(u.uP2, 1.94, 0.12, travel, 1 - smooth(1.45, 2.25, t));
  },
};
