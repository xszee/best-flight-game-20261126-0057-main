// The screenshot scenes behind ?shot=start|play|ring|end. Each one sets the
// world to a chosen moment and flies the real rules forward with a simple
// autopilot — a proportional controller that banks toward the next target and
// holds cruise speed — so the frame is what a short game really looks like
// and the same seed always gives the same frame.

import { STEP } from './config.js';
import { RINGS as RING_DEFS } from './terrain.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './hud.js';

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Steer the plane toward a point: bank for the heading, pitch for the height. */
function autopilot(plane, target) {
  const dx = target.x - plane.x;
  const dz = target.z - plane.z;
  const desiredHeading = Math.atan2(dx, dz);
  let dh = desiredHeading - plane.heading;
  while (dh > Math.PI) dh -= Math.PI * 2;
  while (dh < -Math.PI) dh += Math.PI * 2;
  const targetRoll = clamp(dh * 1.5, -1, 1);
  const roll = clamp((targetRoll - plane.roll) * 2.5, -1, 1);
  const dist = Math.hypot(dx, dz);
  const targetPitch = clamp(Math.atan2(target.y - plane.y, Math.max(1, dist)), -0.3, 0.3);
  const pitch = clamp((targetPitch - plane.pitch) * 2.5, -1, 1);
  const throttle = plane.speed < 55 ? 1 : plane.speed > 72 ? -1 : 0.3;
  return { pitch, roll, throttle, brake: false };
}

function flyFor(world, seconds, target) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilot(world.state.plane, target), true);
    if (events & EVENT_OVER) break;
  }
}

/** Put the plane in the air at a chosen spot, already at cruise speed. */
function placeInAir(world, x, y, z, heading, speed, throttle) {
  const p = world.state.plane;
  p.x = x;
  p.y = y;
  p.z = z;
  p.heading = heading;
  p.pitch = 0;
  p.roll = 0;
  p.speed = speed;
  p.throttle = throttle;
  p.fuel = 100;
  world.state.onGround = false;
  world.state.landed = false;
}

/**
 * Set `world` to the named scene and return the screen to draw over it and
 * the best score to show. Any unknown name is the title scene.
 */
export function stageShot(name, world) {
  const state = world.state;
  if (name === 'play') {
    world.reset(world.state.mission);
    state.ringsPassed[0] = true;
    state.ringsPassed[1] = true;
    state.nextRing = 2;
    state.score = 200;
    const ring = RING_DEFS[2];
    placeInAir(world, 1400, 105, 1180, Math.atan2(ring.x - 1400, ring.z - 1180), 58, 0.75);
    flyFor(world, 5, ring);
    return { screen: SCREEN_PLAY, best: state.score };
  }
  if (name === 'ring') {
    world.reset(world.state.mission);
    for (let i = 0; i < 3; i += 1) state.ringsPassed[i] = true;
    state.nextRing = 3;
    state.score = 300;
    const ring = RING_DEFS[3];
    placeInAir(world, 1500, 145, -690, Math.atan2(ring.x - 1500, ring.z + 690), 62, 0.8);
    flyFor(world, 0.8, ring);
    return { screen: SCREEN_PLAY, best: state.score };
  }
  if (name === 'end') {
    world.reset(world.state.mission);
    for (let i = 0; i < RING_DEFS.length; i += 1) state.ringsPassed[i] = true;
    state.nextRing = RING_DEFS.length;
    state.score = 1250;
    state.lives = 3;
    state.missionDone = true;
    state.landed = true;
    state.landedRunways = ['Coral Bay'];
    // High over the island on the approach to Coral Bay: the strip ahead,
    // the islands below. The plane stays well clear of the high ground.
    placeInAir(world, 350, 200, -950, 0, 55, 0.4);
    flyFor(world, 0.6, { x: 350, y: 120, z: -400 });
    return { screen: SCREEN_OVER, best: state.score };
  }
  // Title: a scenic sunset leg over the sea toward the main island.
  world.reset(world.state.mission);
  placeInAir(world, 1500, 190, 1900, Math.atan2(-1500, -1900), 55, 0.6);
  flyFor(world, 7, { x: 0, y: 150, z: 0 });
  return { screen: SCREEN_TITLE, best: 0 };
}
