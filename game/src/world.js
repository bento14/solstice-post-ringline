// Terrain model: where the ground is, and the landmarks that make it readable
// from the air — patchwork fields, a river, a lake, mesas, a town, pines.
import { RUNWAY } from './config.js';

// Deterministic hash so the valley is the same valley every sortie.
export function hash2(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export const MOUNTAINS = [
  { x: -2350, z: 900, r: 950, h: 640 }, { x: 2500, z: 1500, r: 1050, h: 720 },
  { x: -2650, z: 3300, r: 1100, h: 780 }, { x: 2700, z: 4100, r: 980, h: 660 },
  { x: -1900, z: 5600, r: 900, h: 560 }, { x: 2050, z: 6100, r: 920, h: 600 },
  { x: -3300, z: 5200, r: 1300, h: 860 }, { x: 3400, z: 2600, r: 1250, h: 820 },
];

export function riverX(z) { return -980 + 330 * Math.sin(z / 760) + 120 * Math.sin(z / 310); }

// Ground height in metres. Flat valley floor, cone mountains, and on the
// canyon mission the mesa walls that close in either side of the route.
export function terrainHeight(x, z, missionIdx) {
  // Fast path: the valley floor between the ranges is flat.
  if (Math.abs(x) < 950 && missionIdx !== 1) return 0;
  let h = 0;
  for (const m of MOUNTAINS) {
    const d = Math.hypot(x - m.x, z - m.z);
    if (d < m.r) h = Math.max(h, m.h * (1 - d / m.r));
  }
  if (missionIdx === 1 && z > 350 && z < 4900) {
    const over = Math.abs(x) - 640;
    if (over > 0) h = Math.max(h, Math.min(540, 250 + over * 0.42));
  }
  if (Math.abs(x - RUNWAY.x) < 260 && z > RUNWAY.z0 - 500 && z < RUNWAY.z1 + 300) h = 0;
  return h;
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) <= RUNWAY.width / 2 && z >= RUNWAY.z0 && z <= RUNWAY.z1;
}

// Town blocks beside the airfield, hangars and the tower: built once, drawn
// as little lit boxes so the approach reads "airfield" from a mile out.
export const BUILDINGS = [];
for (let i = 0; i < 46; i++) {
  const side = i % 2 === 0 ? -1 : 1;
  const bx = side * (330 + hash2(i, 7) * 620);
  const bz = 4700 + hash2(i, 13) * 1750;
  BUILDINGS.push({ x: bx, z: bz, w: 42 + hash2(i, 3) * 55, d: 42 + hash2(i, 5) * 55, h: 26 + hash2(i, 11) * 78, tone: hash2(i, 17) });
}
export const HANGARS = [
  { x: -215, z: 5650, w: 150, d: 190, h: 42 }, { x: 225, z: 5950, w: 150, d: 190, h: 42 },
  { x: -225, z: 6250, w: 130, d: 160, h: 38 },
];
export const TOWER = { x: 185, z: 5480, w: 34, d: 34, h: 118 };

// Pine stands scattered off the route; deterministic positions.
export const TREES = [];
for (let i = 0; i < 240; i++) {
  const x = -2900 + hash2(i, 21) * 5800;
  const z = -700 + hash2(i, 23) * 7600;
  if (Math.abs(x) < 240 && z > 4200) continue;              // keep the strip clear
  if (Math.abs(x - riverX(z)) < 90) continue;               // not in the river
  TREES.push({ x, z, s: 0.75 + hash2(i, 29) * 0.9 });
}

// Clouds: soft billboards drifting slowly east, wrapped around the route.
export const CLOUDS = [];
for (let i = 0; i < 26; i++) {
  CLOUDS.push({ x: -3200 + hash2(i, 31) * 6400, y: 640 + hash2(i, 37) * 420, z: -600 + hash2(i, 41) * 7600, s: 150 + hash2(i, 43) * 260 });
}
