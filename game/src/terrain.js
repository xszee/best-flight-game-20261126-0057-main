// The archipelago: islands, runways and the ring course. Everything the game
// flies over comes from heightAt(x, z), a pure function of the map, so the
// renderer, the collision test and the autopilot all agree about the ground.
// A static height grid is sampled once at boot and bilinearly read after that,
// so a frame never recomputes a height twice.

import { fbm } from './random.js';

/** Gaussian island bumps: centre x/z, radius, peak height. */
const ISLANDS = [
  { x: 0, z: 0, r: 1500, h: 220 },
  { x: -300, z: -2400, r: 950, h: 160 },
  { x: 2100, z: 900, r: 520, h: 58 },
  { x: -2200, z: 1200, r: 430, h: 50 },
  { x: 600, z: 2300, r: 390, h: 44 },
  { x: -1500, z: -900, r: 260, h: 26 },
];

/** Airfields: flat ground with a lit strip. Heading is radians from +Z. */
export const RUNWAYS = [
  {
    name: 'Coral Bay',
    x: 350,
    z: -150,
    heading: 0,
    length: 560,
    width: 38,
    height: 14,
  },
  {
    name: 'North Point',
    x: -300,
    z: -2400,
    heading: Math.PI / 2,
    length: 440,
    width: 34,
    height: 11,
  },
];

/** The ring course: eight glowing gates from Coral Bay around the islands. */
export const RINGS = [
  { x: 350, y: 62, z: 620, r: 20 },
  { x: 1250, y: 92, z: 1250, r: 20 },
  { x: 2100, y: 82, z: 900, r: 20 },
  { x: 1500, y: 145, z: -800, r: 20 },
  { x: 0, y: 165, z: -1850, r: 20 },
  { x: -300, y: 92, z: -2400, r: 20 },
  { x: -1650, y: 112, z: -1200, r: 20 },
  { x: -900, y: 72, z: 250, r: 20 },
];

/** Where a sortie begins: on the Coral Bay runway, facing down it. */
export const START = { x: 350, y: 16, z: -380, heading: 0 };

function bump(x, z, island) {
  const dx = (x - island.x) / island.r;
  const dz = (z - island.z) / island.r;
  const d2 = dx * dx + dz * dz;
  if (d2 > 4) return 0;
  return island.h * Math.exp(-d2 * 1.6);
}

/** Smoothstep falloff for the airfield flattening. The flat ground is the
 * runway plus a wide apron, so the terrain mesh (whose cells are wider than
 * the strip) stays smooth around it and the camera on the ground sees a
 * level field, not lumps. */
function runwayBlend(x, z, runway) {
  const cos = Math.cos(runway.heading);
  const sin = Math.sin(runway.heading);
  const dx = x - runway.x;
  const dz = z - runway.z;
  const along = dx * sin + dz * cos;
  const across = dx * cos - dz * sin;
  const flatL = runway.length / 2 + 70;
  const flatW = runway.width / 2 + 70;
  const edge = 180;
  const a = Math.max(0, 1 - Math.max(0, Math.abs(along) - flatL) / edge);
  const b = Math.max(0, 1 - Math.max(0, Math.abs(across) - flatW) / edge);
  return a * b;
}

/** Raw ground height at a map point, in metres (0 is the waterline). */
export function heightAt(x, z) {
  let h = -6;
  for (let i = 0; i < ISLANDS.length; i += 1) h += bump(x, z, ISLANDS[i]);
  if (h > 2) {
    // Rolling hills on land, sharper ridges on the high ground.
    const n = fbm(x * 0.0016 + 11, z * 0.0016 - 4);
    h += n * 16 + Math.max(0, h - 60) * 0.35 * Math.abs(fbm(x * 0.004 - 2, z * 0.004 + 9));
  }
  // Flatten the airfields into the islands.
  for (let i = 0; i < RUNWAYS.length; i += 1) {
    const blend = runwayBlend(x, z, RUNWAYS[i]);
    if (blend > 0) h = h * (1 - blend) + RUNWAYS[i].height * blend;
  }
  return h;
}

/** A static grid over the whole map, read with bilinear interpolation. */
const GRID_CELLS = 160;
const GRID_STEP = 6000 / GRID_CELLS;
const GRID_MIN = -3000;
let grid = null;

export function buildHeightGrid() {
  grid = new Float32Array((GRID_CELLS + 1) * (GRID_CELLS + 1));
  for (let j = 0; j <= GRID_CELLS; j += 1) {
    for (let i = 0; i <= GRID_CELLS; i += 1) {
      grid[j * (GRID_CELLS + 1) + i] = heightAt(GRID_MIN + i * GRID_STEP, GRID_MIN + j * GRID_STEP);
    }
  }
}

export function groundHeight(x, z) {
  if (grid === null) return heightAt(x, z);
  const fx = (x - GRID_MIN) / GRID_STEP;
  const fz = (z - GRID_MIN) / GRID_STEP;
  const i = Math.max(0, Math.min(GRID_CELLS - 1, Math.floor(fx)));
  const j = Math.max(0, Math.min(GRID_CELLS - 1, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - i));
  const tz = Math.max(0, Math.min(1, fz - j));
  const w = GRID_CELLS + 1;
  const a = grid[j * w + i];
  const b = grid[j * w + i + 1];
  const c = grid[(j + 1) * w + i];
  const d = grid[(j + 1) * w + i + 1];
  return a + (b - a) * tx + (c - a) * tz + (a - b - c + d) * tx * tz;
}

/**
 * The ground's colour at a height and map point, as [r, g, b], before slope
 * shading. Low flat ground is farmland: the noise picks between grass, a
 * ploughed field and dark wood, so the islands read as countryside from the
 * air instead of one flat lawn.
 */
export function terrainColor(h, x, z) {
  if (h < 1.5) return [217, 192, 138];
  if (h < 9) return [196, 178, 128];
  if (h < 55) {
    const patch = fbm(x * 0.0035 + 31, z * 0.0035 - 17);
    if (patch > 0.25) return [184, 160, 90];
    if (patch < -0.3) return [46, 96, 44];
    return [93, 155, 74];
  }
  if (h < 95) return [62, 122, 53];
  if (h < 140) return [138, 127, 116];
  return [232, 237, 242];
}

/** The ring's facing: horizontal, toward the next ring on the course. */
export function ringNormal(index) {
  const a = RINGS[index];
  const b = RINGS[(index + 1) % RINGS.length];
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len = Math.hypot(dx, dz) || 1;
  return { x: dx / len, z: dz / len };
}
