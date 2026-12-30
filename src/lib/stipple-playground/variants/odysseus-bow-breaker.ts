import {
  COMMON_VERT_FOOTER,
  COMMON_VERT_HEADER,
  createRng,
  DEG2RAD,
  keys,
  type StippleVariant,
} from "../types";

// Both seas use the same sailor. P0: pitch, heave, surge, scale. P1: brace,
// wind, gaze, foam. P2: first star time, star spacing, two sea controls.
export function odysseusVertex(water: string): string {
  return `${COMMON_VERT_HEADER}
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
  vec2 p = a_posSize.xy;
  float emerge = 1.0;
  float rScale = 1.0;
  float alphaMul = 1.0;
  if (a_drift.w > 0.5) {
    ${water}
    vec2 edge = min(p, u_srcSize - p);
    emerge *= smoothstep(32.0, 84.0, min(edge.x, edge.y)) * (1.0 - smoothstep(2.43, 2.71, u_time));
  } else if (u_time < 2.75) {
    if (a_rigB.y > 0.5) {
      // Light the four complete stars in sequence, not their individual dots.
      float star = p.y < 95.0 ? 3.0 : (p.y < 135.0 ? 2.0 : (p.y < 177.0 ? 1.0 : 0.0));
      float age = u_time - u_p2.x - star * u_p2.y;
      emerge = smoothstep(0.0, 0.13, age);
      float flash = emerge * (1.0 - smoothstep(0.13, 0.39, age));
      rScale = 0.45 + 0.55 * emerge + 1.15 * flash;
      alphaMul += 0.55 * flash;
    } else {
      float age = u_time - 0.32 * a_rigB.w;
      emerge = smoothstep(0.0, 0.145, age);
      rScale = 0.55 + 0.45 * emerge;
      if (a_rigA.z > 0.5) {
        float roll = p.x / 42.0 + u_time * 10.0;
        p += u_p1.w * vec2(-45.0 + 21.0 * cos(roll), -37.0 - 27.0 * sin(roll));
      } else {
        p = sailor(p);
      }
      float drift = 1.0 - smoothstep(0.0, max(0.001, 0.44 * a_drift.z), age);
      p += a_drift.xy * (1.0 - a_rigB.z) * drift * drift * 0.4;
      vec2 guarded = vec2(margin(p.x, u_srcSize.x), margin(p.y, u_srcSize.y));
      p = mix(guarded, p, smoothstep(2.50, 2.74, u_time));
    }
  }
${COMMON_VERT_FOOTER}`;
}

function buildBreaker(count: number): Float32Array {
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

const BREAKER = `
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
    }`;

export const odysseusBowBreaker: StippleVariant = {
  id: "odysseus-bow-breaker",
  figure: "odysseus",
  title: "1. Crashing Bow Wave",
  subtitle: "Two breakers climb the prow and burst into spray as Odysseus braces.",
  author: "Pi · Astra 6.3",
  duration: 3.2,
  dissolveStart: 2.8,
  fxCount: 2400,
  buildFxVertices: buildBreaker,
  vertSrc: odysseusVertex(BREAKER),
  uploadUniforms(gl, u, t) {
    gl.uniform4f(u.uP0,
      DEG2RAD * keys(t, [[0, 1], [0.54, 8.6], [1.13, -5.8], [1.62, 5.3], [2.1, -3.4], [2.48, 0.6], [2.72, 0]]),
      keys(t, [[0, -8], [0.58, 47], [1.17, -46], [1.65, 31], [2.15, -24], [2.49, 4], [2.72, 0]]),
      keys(t, [[0, 12], [0.55, -10], [1.12, 67], [1.62, -4], [2.1, 47], [2.56, 3], [2.72, 0]]),
      keys(t, [[0, 0.93], [0.55, 0.94], [1.6, 0.965], [2.7, 1]]));
    gl.uniform4f(u.uP1,
      keys(t, [[0, 0.1], [0.58, 1], [0.72, 0.91], [1.2, -0.09], [1.67, 0.69], [2.19, -0.08], [2.66, 0]]),
      keys(t, [[0, 0.56], [0.55, 1.25], [1.1, 0.76], [1.63, 1.04], [2.16, 0.52], [2.7, 0]]),
      DEG2RAD * keys(t, [[0, 0], [0.56, 4], [1.2, -3], [1.63, 2], [2.14, -4], [2.7, 0]]),
      keys(t, [[0, 0.4], [0.63, 1], [1.38, 0.73], [1.74, 1], [2.63, 0]]));
    const second = t >= 1.16;
    gl.uniform4f(u.uP2, 2.03, 0.095, second ? 1.62 : 0.55, second ? 0.8 : 1);
  },
};
