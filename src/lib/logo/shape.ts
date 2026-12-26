// The head in space. Units are the 100-unit drawing.
// x right, y down, z towards the viewer. Points are stored as they look face on,
// then pushed to their depth, so the rest pose is the flat drawing by construction.
export const PIVOT = [50, 56];
export const F = 330;              // camera distance: a slight perspective
export const FRAME_DEPTH = 3.5;    // thickness of the acetate
const { sqrt, min, max, sin, cos } = Math;

// Shallow enough that the far temple never folds behind the fringe at full turn.
export const faceZ = (x, y) => max(0, 32 - .0158 * (x - 50) ** 2 - .003 * (y - 60) ** 2);
export const hairZ = (x, y) => y > 52 ? (y - 52) * .4 : 0;
// Frames wrap back about 15 degrees each side.
export const frameZ = x => 41 - .22 * (sqrt((x - 50) ** 2 + 9) - 3);

// Temple arms are thin boxes from the frame back over the ear. Face on they sit inside
// the frame's end pieces. The ear is flat in x, so face on it has no width and needs no fade.
export const armFor = s => [[40, 0], [36.8, 1]].flatMap(([dx, i]) => {
  const x = 50 + s * dx, z = frameZ(x) - 1;
  return [[x, 64.6 + i * .3, z], [x, 68.4 - i * .3, z], [x, 62.6, -7], [x, 65.6, -7]];
});
// The whole arm, hinged at the end of the rim, for when the glasses are off the head.
// Two boxes, the shaft and the tip that drops behind the ear. Fold runs from 0 open to 1 shut.
const HINGE = [36.9, 32];
const box = (a, b, y0, y1, y2, y3) => [[a, y0], [a, y1], [b, y2], [b, y3]];
const SHAFT = box(-1.8, 36, 7.2, 11.7, 6.8, 11.2), TIP = box(35, 51, 6.8, 11.2, 12.4, 17);
export const looseArm = (s, fold) => {
  const a = fold * Math.PI / 2, S = sin(a), C = cos(a), z = HINGE[1] - (s > 0 ? 7 : 3.4) * max(0, fold);
  // The end piece: a solid corner that hides the hinge.
  const end = [35.1, 38.7].flatMap(x => [7.2, 11.7].flatMap(y => [HINGE[1], HINGE[1] - (s > 0 ? 8.8 : 5.2)].map(z => [s * x, y, z])));
  return [end, ...[SHAFT, TIP].map(part => part.flatMap(([u, y]) => [-1.8, 1.8].map(v => [s * (HINGE[0] - u * S + v * C), y, z - u * C - v * S])))];
};
export const earFor = s => {
  const x = 50 + s * 40;
  return [[x, 66, 6], [x, 66.4, 30], [x, 72, 42], [x, 92, 42], [x, 86, 6], [x, 76, 2], [x, 71, -4], [x, 65, -5]];
};
// A sideburn, also flat. It grows out from behind the arm only once the head has really turned.
export const burnFor = s => {
  const x = 50 + s * 38;
  return [[x, 61, 21], [x, 61, 8], [x, 67, 8], [x, 72, 13], [x, 76, 19], [x, 70, 21]];
};
export const burnGrowth = yaw => min(1, max(0, (Math.abs(yaw) - 13) / 15));

// yaw + looks right, pitch + looks down, roll + tips clockwise. Degrees.
export function matrix(yaw, pitch, roll) {
  const d = Math.PI / 180, a = sin(yaw * d), A = cos(yaw * d), b = sin(pitch * d), B = cos(pitch * d), c = sin(roll * d), C = cos(roll * d);
  // R = roll · pitch · yaw
  const m = [A, 0, a, -a * b, B, A * b, -a * B, -b, A * B];
  return [C*m[0]-c*m[3], C*m[1]-c*m[4], C*m[2]-c*m[5], c*m[0]+C*m[3], c*m[1]+C*m[4], c*m[2]+C*m[5], m[6], m[7], m[8], -5 * a, -5 * b];
}
