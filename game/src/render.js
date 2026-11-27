// The 3D scene: sky, sea, terrain, runways, rings, particles and the
// aircraft. A software projector — world points are rotated into camera space
// and divided by depth, the terrain is a grid mesh drawn far-to-near, and the
// plane is a 2D drawing banked by its roll. No library, no network, and the
// mesh is rebuilt only when the plane crosses a grid cell, so a frame is just
// projection, one sort and fills.

import { WORLD, PLANE, PALETTE } from './config.js';
import { groundHeight, terrainColor, RUNWAYS, RINGS, ringNormal } from './terrain.js';

const FIELD_W = 1280;
const FIELD_H = 720;
const TAU = Math.PI * 2;

/** Sun direction (toward the sun), for shading and the sun disc. */
const SUN = { x: -0.62, y: 0.3, z: 0.55 };

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Build the chase camera from the plane: behind it and above it, looking
 * ahead and a little down, rolling with the plane at a fraction of its bank.
 * On the ground the camera sits higher and looks flatter, down the runway,
 * so the strip and the horizon read instead of the dirt at the wheels.
 */
function buildCamera(plane, onGround) {
  const focal = FIELD_H / 2 / Math.tan(WORLD.fov / 2);
  const camBack = PLANE.camBack;
  const camUp = onGround ? 9 : PLANE.camUp;
  const lookDown = onGround ? 2 : PLANE.lookDown;
  const fx = Math.sin(plane.heading);
  const fz = Math.cos(plane.heading);
  const camX = plane.x - fx * camBack;
  const camY = plane.y + camUp;
  const camZ = plane.z - fz * camBack;
  const tx = plane.x + fx * PLANE.lookAhead;
  const ty = plane.y - lookDown;
  const tz = plane.z + fz * PLANE.lookAhead;
  let fwdX = tx - camX;
  let fwdY = ty - camY;
  let fwdZ = tz - camZ;
  const fl = Math.hypot(fwdX, fwdY, fwdZ) || 1;
  fwdX /= fl;
  fwdY /= fl;
  fwdZ /= fl;
  // Right is forward crossed with world up: (-fwdZ, 0, fwdX), normalised.
  let rx = -fwdZ;
  let rz = fwdX;
  const rl = Math.hypot(rx, rz) || 1;
  rx /= rl;
  rz /= rl;
  // Up is right crossed with forward.
  let ux = -rz * fwdY;
  let uy = rz * fwdX - rx * fwdZ;
  let uz = rx * fwdY;
  // Roll the camera with the plane, at a fraction of its bank.
  const rollA = plane.roll * PLANE.camRoll;
  const cosR = Math.cos(rollA);
  const sinR = Math.sin(rollA);
  const nRx = rx * cosR + ux * sinR;
  const nRy = uy * sinR;
  const nRz = rz * cosR + uz * sinR;
  const nUx = ux * cosR - rx * sinR;
  const nUy = uy * cosR;
  const nUz = uz * cosR - rz * sinR;
  return {
    x: camX, y: camY, z: camZ,
    fx: fwdX, fy: fwdY, fz: fwdZ,
    rx: nRx, ry: nRy, rz: nRz,
    ux: nUx, uy: nUy, uz: nUz,
    focal, halfW: FIELD_W / 2, halfH: FIELD_H / 2,
  };
}

/** Project a world point to the screen; null when behind the camera. */
function project(cam, x, y, z, out) {
  const vx = x - cam.x;
  const vy = y - cam.y;
  const vz = z - cam.z;
  const cz = vx * cam.fx + vy * cam.fy + vz * cam.fz;
  if (cz < WORLD.near) return null;
  const cx = vx * cam.rx + vy * cam.ry + vz * cam.rz;
  const cy = vx * cam.ux + vy * cam.uy + vz * cam.uz;
  const s = cam.focal / cz;
  out.x = cx * s + cam.halfW;
  out.y = cam.halfH - cy * s;
  out.d = cz;
  return out;
}

/**
 * Project a world point, clamping the depth to the near plane instead of
 * dropping it: a strip that runs under the camera (a runway) then stretches
 * to the screen's edge instead of vanishing when its near end passes behind.
 */
function projectClamped(cam, x, y, z, out) {
  const vx = x - cam.x;
  const vy = y - cam.y;
  const vz = z - cam.z;
  const cz = Math.max(WORLD.near, vx * cam.fx + vy * cam.fy + vz * cam.fz);
  const cx = vx * cam.rx + vy * cam.ry + vz * cam.rz;
  const cy = vx * cam.ux + vy * cam.uy + vz * cam.uz;
  const s = cam.focal / cz;
  out.x = cx * s + cam.halfW;
  out.y = cam.halfH - cy * s;
  out.d = cz;
  return out;
}

/** The terrain mesh, rebuilt only when the plane crosses a grid cell. */
function createMesh() {
  const cells = WORLD.meshCells;
  const span = WORLD.meshRadius * 2;
  const step = span / cells;
  const count = cells + 1;
  const cache = {
    originX: Infinity,
    originZ: Infinity,
    step,
    cells,
    verts: new Float32Array(count * count * 3),
    shade: new Float32Array(count * count),
    tris: [],
    order: new Int32Array(cells * cells),
  };
  // Triangle list: two per cell, as vertex indices, with a cached colour.
  for (let j = 0; j < cells; j += 1) {
    for (let i = 0; i < cells; i += 1) {
      const a = j * count + i;
      const b = a + 1;
      const c = a + count;
      const d = c + 1;
      cache.tris.push({ v: [a, b, d], color: '' });
      cache.tris.push({ v: [a, d, c], color: '' });
    }
  }
  return cache;
}

function rebuildMesh(mesh, plane) {
  const { cells, step } = mesh;
  const count = cells + 1;
  const originX = Math.floor((plane.x - WORLD.meshRadius) / step) * step;
  const originZ = Math.floor((plane.z - WORLD.meshRadius) / step) * step;
  if (originX === mesh.originX && originZ === mesh.originZ) return;
  mesh.originX = originX;
  mesh.originZ = originZ;
  const { verts, shade } = mesh;
  for (let j = 0; j < count; j += 1) {
    for (let i = 0; i < count; i += 1) {
      const x = originX + i * step;
      const z = originZ + j * step;
      const h = groundHeight(x, z);
      const k = (j * count + i) * 3;
      verts[k] = x;
      verts[k + 1] = h;
      verts[k + 2] = z;
      // Slope shading from the height gradient, against the sun.
      const hx = groundHeight(x + step, z) - groundHeight(x - step, z);
      const hz = groundHeight(x, z + step) - groundHeight(x, z - step);
      const nx = -hx / (2 * step);
      const nz = -hz / (2 * step);
      const nl = Math.hypot(nx, 1, nz) || 1;
      // The surface normal is (nx, 1, nz) / nl; shade by its angle to the sun.
      const dot = (nx * SUN.x + SUN.y + nz * SUN.z) / nl;
      shade[j * count + i] = clamp(0.68 + 0.32 * dot, 0.45, 1.05);
    }
  }
  // Per-triangle colour: the ground's colour at its mean height and place,
  // shaded by the slope.
  for (let t = 0; t < mesh.tris.length; t += 1) {
    const tri = mesh.tris[t];
    let h = 0;
    let s = 0;
    let cx = 0;
    let cz = 0;
    for (let v = 0; v < 3; v += 1) {
      const k = tri.v[v];
      cx += verts[k * 3];
      h += verts[k * 3 + 1];
      cz += verts[k * 3 + 2];
      s += shade[k];
    }
    h /= 3;
    s /= 3;
    cx /= 3;
    cz /= 3;
    const c = terrainColor(h, cx, cz);
    tri.color = `rgb(${Math.min(255, Math.round(c[0] * s))},${Math.min(255, Math.round(c[1] * s))},${Math.min(255, Math.round(c[2] * s))})`;
  }
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const mesh = createMesh();
  const projected = new Float32Array((WORLD.meshCells + 1) * (WORLD.meshCells + 1) * 3);
  const cellDepth = new Float32Array(WORLD.meshCells * WORLD.meshCells);
  const tmp = { x: 0, y: 0, d: 0 };
  // Scratch points reused every frame, so the hot path allocates nothing:
  // the two horizon points for the sea, and the 27 points of a ring.
  const skyLeft = { x: 0, y: 0, d: 0 };
  const skyRight = { x: 0, y: 0, d: 0 };
  const ringPts = [];
  for (let i = 0; i <= 26; i += 1) ringPts.push({ x: 0, y: 0, d: 0 });
  // Seeded clouds, fixed over the map.
  const clouds = [];
  {
    let seed = 1234567;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) | 0;
      return ((seed >>> 0) / 4294967296);
    };
    for (let i = 0; i < 16; i += 1) {
      clouds.push({
        x: (rnd() - 0.5) * 5200,
        y: 260 + rnd() * 170,
        z: (rnd() - 0.5) * 5200,
        r: 90 + rnd() * 160,
      });
    }
  }

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD_W, height / FIELD_H);
    view.x = (width - FIELD_W * view.scale) / 2;
    view.y = (height - FIELD_H * view.scale) / 2;
  }

  function drawSky(cam, plane) {
    // Sky: a sunset gradient, deep blue above, warm at the horizon.
    const g = context.createLinearGradient(0, 0, 0, FIELD_H);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(0.78, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.skyLow);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD_W, FIELD_H);
    // The sun, low in the west.
    const sunP = project(cam, cam.x + SUN.x * 9000, cam.y + SUN.y * 9000, cam.z + SUN.z * 9000, tmp);
    if (sunP) {
      const glow = context.createRadialGradient(sunP.x, sunP.y, 4, sunP.x, sunP.y, 130);
      glow.addColorStop(0, PALETTE.sunGlow);
      glow.addColorStop(1, 'rgba(255, 190, 90, 0)');
      context.fillStyle = glow;
      context.fillRect(sunP.x - 130, sunP.y - 130, 260, 260);
      context.fillStyle = PALETTE.sun;
      context.beginPath();
      context.arc(sunP.x, sunP.y, 26, 0, TAU);
      context.fill();
    }
    // Sea: everything below the horizon line. The horizon is the line through
    // two far points at the camera's own height, left and right.
    const left = project(cam, cam.x - cam.rx * 9000 + cam.fx * 9000, cam.y, cam.z - cam.rz * 9000 + cam.fz * 9000, skyLeft);
    const right = project(cam, cam.x + cam.rx * 9000 + cam.fx * 9000, cam.y, cam.z + cam.rz * 9000 + cam.fz * 9000, skyRight);
    if (left && right) {
      const seaG = context.createLinearGradient(0, left.y, 0, FIELD_H);
      seaG.addColorStop(0, PALETTE.sea);
      seaG.addColorStop(1, PALETTE.seaDeep);
      context.fillStyle = seaG;
      context.beginPath();
      context.moveTo(-40, left.y - 60);
      context.lineTo(FIELD_W + 40, right.y - 60);
      context.lineTo(FIELD_W + 40, FIELD_H + 40);
      context.lineTo(-40, FIELD_H + 40);
      context.closePath();
      context.fill();
      // Sun glint on the water, a bright streak toward the sun.
      if (sunP) {
        context.fillStyle = PALETTE.seaGlint;
        context.beginPath();
        context.moveTo(sunP.x - 26, sunP.y + 30);
        context.lineTo(sunP.x + 26, sunP.y + 30);
        context.lineTo(sunP.x + 90, FIELD_H);
        context.lineTo(sunP.x - 90, FIELD_H);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawClouds(cam) {
    context.fillStyle = 'rgba(255, 248, 240, 0.85)';
    for (let i = 0; i < clouds.length; i += 1) {
      const c = clouds[i];
      const p = project(cam, c.x, c.y, c.z, tmp);
      if (!p) continue;
      const s = (cam.focal / p.d) * c.r / 90;
      if (s < 2) continue;
      context.beginPath();
      context.ellipse(p.x, p.y, s * 1.6, s * 0.55, 0, 0, TAU);
      context.ellipse(p.x - s * 0.8, p.y + s * 0.15, s * 0.9, s * 0.4, 0, 0, TAU);
      context.ellipse(p.x + s * 0.8, p.y + s * 0.12, s, s * 0.42, 0, 0, TAU);
      context.fill();
    }
  }

  function drawTerrain(cam) {
    const { verts, tris, cells } = mesh;
    const count = cells + 1;
    // Project every vertex once.
    for (let k = 0; k < count * count; k += 1) {
      const p = project(cam, verts[k * 3], verts[k * 3 + 1], verts[k * 3 + 2], tmp);
      if (p) {
        projected[k * 3] = p.x;
        projected[k * 3 + 1] = p.y;
        projected[k * 3 + 2] = p.d;
      } else {
        projected[k * 3 + 2] = -1;
      }
    }
    // Order the cells far-to-near by their centre depth, then draw both
    // triangles of each cell together.
    const order = mesh.order;
    for (let j = 0; j < cells; j += 1) {
      for (let i = 0; i < cells; i += 1) {
        const c = j * count + i;
        const d0 = projected[c * 3 + 2];
        const d1 = projected[(c + 1) * 3 + 2];
        const d2 = projected[(c + count) * 3 + 2];
        const d3 = projected[(c + count + 1) * 3 + 2];
        const ds = [d0, d1, d2, d3].filter((d) => d > 0);
        cellDepth[j * cells + i] = ds.length === 0 ? -1 : ds.reduce((a, b) => a + b, 0) / ds.length;
      }
    }
    for (let n = 0; n < cells * cells; n += 1) order[n] = n;
    order.sort((a, b) => cellDepth[b] - cellDepth[a]);
    for (let n = 0; n < order.length; n += 1) {
      const cell = order[n];
      if (cellDepth[cell] < 0) continue;
      const j = Math.floor(cell / cells);
      const i = cell - j * cells;
      const a = j * count + i;
      const b = a + 1;
      const c = a + count;
      const d = c + 1;
      const triBase = (j * cells + i) * 2;
      for (let t = 0; t < 2; t += 1) {
        const tri = tris[triBase + t];
        const v0 = tri.v[0];
        const v1 = tri.v[1];
        const v2 = tri.v[2];
        if (projected[v0 * 3 + 2] < 0 || projected[v1 * 3 + 2] < 0 || projected[v2 * 3 + 2] < 0) continue;
        const x0 = projected[v0 * 3];
        const y0 = projected[v0 * 3 + 1];
        const x1 = projected[v1 * 3];
        const y1 = projected[v1 * 3 + 1];
        const x2 = projected[v2 * 3];
        const y2 = projected[v2 * 3 + 1];
        if (Math.max(x0, x1, x2) < -20 || Math.min(x0, x1, x2) > FIELD_W + 20) continue;
        if (Math.max(y0, y1, y2) < -20 || Math.min(y0, y1, y2) > FIELD_H + 20) continue;
        context.fillStyle = tri.color;
        context.beginPath();
        context.moveTo(x0, y0);
        context.lineTo(x1, y1);
        context.lineTo(x2, y2);
        context.closePath();
        context.fill();
      }
    }
  }

  function drawRunway(cam, runway, isNext) {
    const cos = Math.cos(runway.heading);
    const sin = Math.sin(runway.heading);
    const halfL = runway.length / 2;
    const halfW = runway.width / 2;
    const corners = [
      { x: runway.x - sin * halfL - cos * halfW, z: runway.z - cos * halfL + sin * halfW },
      { x: runway.x + sin * halfL - cos * halfW, z: runway.z + cos * halfL + sin * halfW },
      { x: runway.x + sin * halfL + cos * halfW, z: runway.z + cos * halfL - sin * halfW },
      { x: runway.x - sin * halfL + cos * halfW, z: runway.z - cos * halfL - sin * halfW },
    ];
    const pts = corners.map((c) => projectClamped(cam, c.x, runway.height + 0.4, c.z, { x: 0, y: 0, d: 0 }));
    context.fillStyle = PALETTE.runway;
    context.beginPath();
    context.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < 4; i += 1) context.lineTo(pts[i].x, pts[i].y);
    context.closePath();
    context.fill();
    // Centre dashes.
    context.fillStyle = PALETTE.runwayLine;
    for (let s = -halfL + 30; s < halfL - 20; s += 60) {
      const p1 = project(cam, runway.x + sin * s, runway.height + 0.5, runway.z + cos * s, { x: 0, y: 0, d: 0 });
      const p2 = project(cam, runway.x + sin * (s + 28), runway.height + 0.5, runway.z + cos * (s + 28), { x: 0, y: 0, d: 0 });
      if (!p1 || !p2) continue;
      const w = Math.max(1.5, 700 / p1.d);
      context.beginPath();
      context.moveTo(p1.x - w / 2, p1.y);
      context.lineTo(p2.x - w / 2, p2.y);
      context.lineTo(p2.x + w / 2, p2.y);
      context.lineTo(p1.x + w / 2, p1.y);
      context.closePath();
      context.fill();
    }
    // Edge lights, glowing.
    context.fillStyle = isNext ? PALETTE.lit : PALETTE.litAmber;
    for (let s = -halfL; s <= halfL; s += halfL / 2) {
      for (const side of [-1, 1]) {
        const p = project(cam, runway.x + sin * s - cos * side * halfW, runway.height + 1, runway.z + cos * s + sin * side * halfW, { x: 0, y: 0, d: 0 });
        if (!p) continue;
        const r = Math.max(1.5, 260 / p.d);
        context.beginPath();
        context.arc(p.x, p.y, r * 2.2, 0, TAU);
        context.fill();
      }
    }
  }

  function drawRing(cam, ring, index, isNext, isDone) {
    const normal = ringNormal(index);
    // The ring's plane: two axes across the normal.
    const nx = normal.x;
    const nz = normal.z;
    const ax = -nz;
    const az = nx;
    const pts = ringPts;
    for (let i = 0; i <= 26; i += 1) {
      const a = (i / 26) * TAU;
      const px = ring.x + (Math.cos(a) * ax) * ring.r;
      const py = ring.y + Math.sin(a) * ring.r;
      const pz = ring.z + (Math.cos(a) * az) * ring.r;
      const p = project(cam, px, py, pz, pts[i]);
      if (!p) return;
    }
    const centre = project(cam, ring.x, ring.y, ring.z, tmp);
    if (!centre) return;
    // Beacon: a soft column from the ring down to the ground.
    if (isNext) {
      const ground = project(cam, ring.x, 0, ring.z, { x: 0, y: 0, d: 0 });
      if (ground) {
        const w = Math.max(4, 3200 / centre.d);
        context.fillStyle = PALETTE.beacon;
        context.beginPath();
        context.moveTo(centre.x - w / 2, centre.y);
        context.lineTo(centre.x + w / 2, centre.y);
        context.lineTo(ground.x + w / 3, ground.y);
        context.lineTo(ground.x - w / 3, ground.y);
        context.closePath();
        context.fill();
      }
    }
    const color = isDone ? PALETTE.ringDone : isNext ? PALETTE.ringNext : PALETTE.ring;
    context.save();
    context.strokeStyle = color;
    context.lineWidth = Math.max(2, 900 / centre.d);
    context.shadowColor = color;
    context.shadowBlur = 18;
    context.beginPath();
    context.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) context.lineTo(pts[i].x, pts[i].y);
    context.closePath();
    context.stroke();
    context.restore();
  }

  function drawParticles(cam, particles) {
    for (let i = 0; i < particles.length; i += 1) {
      const pt = particles[i];
      const p = project(cam, pt.x, pt.y, pt.z, tmp);
      if (!p) continue;
      const r = Math.max(1, (pt.size * cam.focal) / p.d / 10);
      context.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      context.fillStyle = pt.color;
      context.beginPath();
      context.arc(p.x, p.y, r, 0, TAU);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawPlane(plane, throttle) {
    const cx = FIELD_W / 2;
    const cy = FIELD_H * 0.60 - plane.pitch * 46;
    const scale = 1 + clamp(plane.speed / 220, 0, 0.12);
    context.save();
    context.translate(cx, cy);
    context.rotate(plane.roll * 0.9);
    context.scale(scale, scale);
    // Engine glow, pulsing with the throttle.
    const glow = context.createRadialGradient(0, 84, 2, 0, 84, 26 + throttle * 22);
    glow.addColorStop(0, 'rgba(255, 170, 60, 0.85)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    context.fillStyle = glow;
    context.beginPath();
    context.arc(0, 84, 26 + throttle * 22, 0, TAU);
    context.fill();
    // Main wings, swept back.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.moveTo(-14, -6);
    context.lineTo(-128, 34);
    context.lineTo(-122, 48);
    context.lineTo(-10, 26);
    context.lineTo(10, 26);
    context.lineTo(122, 48);
    context.lineTo(128, 34);
    context.lineTo(14, -6);
    context.closePath();
    context.fill();
    // Red wingtip stripes.
    context.fillStyle = PALETTE.planeAccent;
    context.beginPath();
    context.moveTo(-128, 34);
    context.lineTo(-112, 38);
    context.lineTo(-108, 46);
    context.lineTo(-122, 48);
    context.closePath();
    context.fill();
    context.beginPath();
    context.moveTo(128, 34);
    context.lineTo(112, 38);
    context.lineTo(108, 46);
    context.lineTo(122, 48);
    context.closePath();
    context.fill();
    // Fuselage: a tapered body, nose up.
    const body = context.createLinearGradient(-14, 0, 14, 0);
    body.addColorStop(0, '#c9d2dc');
    body.addColorStop(0.5, '#f4f7fa');
    body.addColorStop(1, '#c9d2dc');
    context.fillStyle = body;
    context.beginPath();
    context.moveTo(0, -78);
    context.quadraticCurveTo(13, -52, 14, -18);
    context.lineTo(15, 52);
    context.lineTo(9, 78);
    context.lineTo(-9, 78);
    context.lineTo(-15, 52);
    context.lineTo(-14, -18);
    context.quadraticCurveTo(-13, -52, 0, -78);
    context.closePath();
    context.fill();
    // Red cheatline down the fuselage.
    context.fillStyle = PALETTE.planeAccent;
    context.fillRect(-14, 8, 28, 5);
    // Canopy, bright glass.
    context.fillStyle = PALETTE.planeGlass;
    context.beginPath();
    context.ellipse(0, -34, 8.5, 17, 0, 0, TAU);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.65)';
    context.beginPath();
    context.ellipse(-2.5, -40, 3, 7, 0.2, 0, TAU);
    context.fill();
    // Tailplane and fin.
    context.fillStyle = PALETTE.planeBody;
    context.beginPath();
    context.moveTo(-8, 58);
    context.lineTo(-52, 76);
    context.lineTo(-48, 84);
    context.lineTo(-6, 70);
    context.lineTo(6, 70);
    context.lineTo(48, 84);
    context.lineTo(52, 76);
    context.lineTo(8, 58);
    context.closePath();
    context.fill();
    context.fillStyle = PALETTE.planeAccent;
    context.beginPath();
    context.moveTo(0, 52);
    context.lineTo(7, 78);
    context.lineTo(-7, 78);
    context.closePath();
    context.fill();
    // Registration on the tail.
    context.fillStyle = '#2a3547';
    context.font = 'bold 9px ' + 'system-ui, sans-serif';
    context.textAlign = 'center';
    context.fillText('N7-SKY', 0, 66);
    // Navigation lights, glowing.
    context.save();
    context.shadowBlur = 10;
    context.shadowColor = '#ff3b30';
    context.fillStyle = '#ff3b30';
    context.beginPath();
    context.arc(-128, 40, 4, 0, TAU);
    context.fill();
    context.shadowColor = '#2eff7a';
    context.fillStyle = '#2eff7a';
    context.beginPath();
    context.arc(128, 40, 4, 0, TAU);
    context.fill();
    context.restore();
    context.restore();
  }

  /**
   * Paint one frame of the 3D scene: sky, sea, clouds, terrain, runways,
   * rings, particles and the aircraft. The HUD and panels are drawn by hud.js
   * on top of this.
   */
  function drawScene(state) {
    const plane = state.plane;
    const cam = buildCamera(plane, state.onGround);
    rebuildMesh(mesh, plane);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.skyTop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawSky(cam, plane);
    drawClouds(cam);
    drawTerrain(cam);
    for (let i = 0; i < RUNWAYS.length; i += 1) {
      drawRunway(cam, RUNWAYS[i], false);
    }
    for (let i = 0; i < RINGS.length; i += 1) {
      drawRing(cam, RINGS[i], i, i === state.nextRing, state.ringsPassed[i]);
    }
    drawParticles(cam, state.particles);
    drawPlane(plane, plane.throttle);
  }

  resize();
  window.addEventListener('resize', resize);
  return { drawScene, buildCamera, project };
}
