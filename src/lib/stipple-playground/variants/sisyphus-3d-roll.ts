import {
  COMMON_VERT_FOOTER,
  COMMON_VERT_HEADER,
  createRng,
  DEG2RAD,
  keys,
  type StippleVariant,
} from "../types";

const RADIUS = 335;
const START = 165;
// The rolling component is only 165 / 335 radians. Spin about the contact
// normal adds visible turnover without changing the velocity at contact.
const spinRatio = Math.sqrt((95 * DEG2RAD * RADIUS / START) ** 2 - 1);

const travel = [[0, START], [0.17, 171], [0.88, 43], [1.28, 115], [1.39, 112], [2.23, 3], [2.41, 7], [2.73, 0]] as const;
const load = [[0, 0.9], [0.15, 1], [0.72, -0.12], [0.93, 0.05], [1.31, 1.08], [1.46, 0.94], [2.06, -0.16], [2.4, 0.1], [2.73, 0]] as const;
const lean = [[0, 5], [0.25, 7], [0.84, -3], [1.15, 1], [1.38, 7], [1.97, -2.5], [2.37, 0.8], [2.73, 0]] as const;
const gust = [[0, 0.35], [0.56, 1.1], [0.97, 0.46], [1.32, 0.75], [1.81, 1.18], [2.3, 0.55], [2.74, 0]] as const;
const drag = [[0, 0.1], [0.52, 1], [0.9, 0.24], [1.25, -0.7], [1.85, 1], [2.74, 0]] as const;

// Distances are measured downhill from each foot's final plant, not from
// the moving hip. Each foot can hold its ground while the other advances.
const backStep = [[0, 48], [0.59, 48], [0.97, 8], [1.12, 8], [1.3, 38], [1.76, 38], [2.16, 0]] as const;
const frontStep = [[0, 151], [0.31, 151], [0.74, 40], [1.13, 40], [1.28, 57], [1.52, 57], [1.88, 0]] as const;
const backLift = [[0, 11], [0.59, 11], [0.77, 34], [0.97, 0], [1.3, 8], [1.76, 8], [1.93, 25], [2.16, 0]] as const;
const frontLift = [[0, 0], [0.31, 0], [0.5, 43], [0.74, 0], [1.52, 0], [1.68, 32], [1.88, 0]] as const;

function pose(t: number) {
  const climb = keys(t, travel);
  const scale = 1 - 0.16 * climb / START;
  const wobble = 4 * Math.sin(climb / 16);
  const back = keys(t, backStep);
  const front = keys(t, frontStep);
  return {
    climb, scale, wobble,
    backX: 135 - 0.835 * back, backY: 1340 + 0.55 * back - keys(t, backLift),
    frontX: 595 - 0.835 * front, frontY: 1075 + 0.55 * front - keys(t, frontLift),
  };
}

// Grain vertices carry a unit sphere normal in rigA.xyz. Short, broken
// mineral seams share a tangent; the smaller isolated flecks fill the gaps.
export function stoneVertices(count: number, grainCount: number, random: () => number) {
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
    const s = pose(birth);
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

// Both editions use the same contact rig, surface projection and rest path.
// Only the motion of the loose material differs.
export function sisyphusShader(debris: string) {
  return `${COMMON_VERT_HEADER}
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
      vec3 axis = normalize(vec3(normalize(NORMAL) * ${spinRatio}, 1.0));
      vec3 v = a_rigA.xyz;
      vec3 n = v * u_p3.x + cross(axis, v) * u_p3.y + axis * dot(axis, v) * (1.0 - u_p3.x);
      vec2 face = CENTER + ${RADIUS}.0 * n.xy;
      p = project(face + NORMAL * u_p0.z);
      float light = max(0.0, dot(n, normalize(vec3(-0.35, -0.75, 0.55))));
      alphaMul = (1.0 - 0.63 * light) * smoothstep(0.0, 0.26, n.z) * stoneMask(face);
      rScale = u_p0.y * (0.88 + 0.32 * n.z);
      emerge = 1.0 - smoothstep(2.13, 2.74, u_time);
    } else {
      float age = max(0.0, u_time - a_rigB.x);
      float life = age / a_rigB.y;
      float distanceDown = age * (a_rigA.x + 0.5 * a_rigA.y * age);
      ${debris}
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
}

export const sisyphus3dRoll: StippleVariant = {
  id: "sisyphus-3d-roll",
  figure: "sisyphus",
  title: "1. True 3D Rolling Stone",
  subtitle: "Two heaves, one slip. Mineral seams roll past his palms as gravel skips from his heels.",
  author: "Pi · Astra 6.3",
  duration: 3.2,
  dissolveStart: 2.8,
  fxCount: 2400,
  buildFxVertices: impactVertices,
  vertSrc: sisyphusShader(`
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
  `),
  uploadUniforms(gl, u, t) {
    const s = pose(t);
    const roll = -s.climb / RADIUS;
    const angle = roll * Math.hypot(1, spinRatio);
    gl.uniform4f(u.uP0, s.climb, s.scale, s.wobble, 0);
    gl.uniform4f(u.uP1, keys(t, load), keys(t, lean) * DEG2RAD, keys(t, gust), keys(t, drag));
    gl.uniform4f(u.uP2, s.backX, s.backY, s.frontX, s.frontY);
    gl.uniform4f(u.uP3, Math.cos(angle), Math.sin(angle), 0, 0);
  },
};
