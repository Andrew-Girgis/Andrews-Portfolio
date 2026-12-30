import { createRng, type StippleVariant } from "../types";
import { sisyphus3dRoll, sisyphusShader, stoneVertices } from "./sisyphus-3d-roll";

function avalancheVertices(count: number) {
  const random = createRng(0x5c4ee);
  const vertices = stoneVertices(count, 1000, random);
  // Pre-roll the stream so the first frame already has scree below both
  // feet. Nearby chips share a release time, channel and initial velocity.
  for (let i = 1000; i < count;) {
    const release = -1.78 + random() * 4.04;
    const lane = random();
    const depth = lane < 0.53 ? 9 : lane < 0.83 ? 43 : 78;
    const speed = 315 + random() * 180;
    const chips = 3 + Math.floor(random() * 7);
    for (let j = 0; j < chips && i < count; j++, i++) {
      const dust = random() < 0.48;
      vertices.set([
        855 + random() * 77, depth + 35 * (random() - 0.5),
        dust ? 1.4 + random() * 2.1 : 1.8 + random() * 3.1, dust ? 0.39 : 0.85,
        speed + random() * 44, dust ? 96 : 240, dust ? 21 + random() * 48 : 6 + random() * 32, 0,
        release + 0.04 * random(), 1.65 + 0.55 * random(), 0.22 + random() * 0.23, random(),
        dust ? 1 : 0,
      ], i * 16);
    }
  }
  return vertices;
}

export const sisyphusAvalanche: StippleVariant = {
  ...sisyphus3dRoll,
  id: "sisyphus-avalanche",
  title: "2. Avalanche Counter-Flow",
  subtitle: "Rivers of scree pour past his feet as he drives the stone uphill.",
  author: "Pi · Astra 6.3",
  buildFxVertices: avalancheVertices,
  vertSrc: sisyphusShader(`
      // Follow the ridge below the stone, then flatten out at the back heel.
      float x = q.x + DOWN.x * distanceDown;
      float ridge = PIVOT.y + (x - PIVOT.x) * DOWN.y / DOWN.x;
      ridge -= 65.0 * smoothstep(568.0, 820.0, x);
      ridge = min(ridge, 1363.0 - 0.13 * x);
      float phase = age / a_rigB.z + a_rigB.w;
      float hop = fract(phase);
      float lift = 4.0 * hop * (1.0 - hop);
      float channel = q.y + 9.0 * sin(x / 52.0 + q.y / 22.0);
      if (a_drift.x > 0.5) {
        lift = 0.48 + 0.39 * sin(phase * 1.7);
        rScale = 0.75 + 0.65 * life;
      }
      float settle = 1.0 - smoothstep(2.17, 2.68, u_time);
      p = vec2(x, ridge + channel - a_rigA.z * lift * settle);
      emerge = smoothstep(0.0, 0.12, age) * (1.0 - smoothstep(0.76, 1.0, life));
      alphaMul = smoothstep(46.0, 143.0, x) * (1.0 - smoothstep(844.0, 935.0, x));
  `),
};
