// The flight model: throttle, pitch, bank and the turns a bank buys. Pure
// numbers in, a moved plane out — no drawing and no browser in here, so the
// autopilot in shots.js can fly the same rules the player does.

import { PLANE, FUEL, WORLD } from './config.js';

/** A fresh plane on the Coral Bay runway, engine idling. */
export function freshPlane(start) {
  return {
    x: start.x,
    y: start.y,
    z: start.z,
    heading: start.heading,
    pitch: 0,
    roll: 0,
    speed: 0,
    throttle: 0,
    fuel: FUEL.start,
    verticalSpeed: 0,
    stalled: false,
    engineOut: false,
  };
}

/** Clamp a value into a range. */
function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * One fixed step. `input` is { pitch: -1..1 (pull up is +1), roll: -1..1,
 * throttle: -1..1 (throttle lever), brake: boolean }. Returns nothing; the
 * plane is moved in place and `stalled` / `engineOut` are set on it.
 */
export function stepFlight(plane, input, dt) {
  // Throttle lever: Shift feeds it, Control starves it, and an empty tank
  // kills the engine outright — the plane then glides or it does not fly.
  if (plane.fuel <= 0) {
    plane.engineOut = true;
    plane.throttle = 0;
  } else {
    plane.engineOut = false;
    plane.throttle = clamp(plane.throttle + input.throttle * dt * 0.55, 0, 1);
  }
  plane.fuel = Math.max(0, plane.fuel - (FUEL.base + FUEL.perThrottle * plane.throttle) * dt);

  // Control authority grows with speed: a still plane answers nothing.
  const authority = clamp(plane.speed / PLANE.cruiseSpeed, 0.25, 1);
  plane.roll = clamp(plane.roll + input.roll * PLANE.rollRate * authority * dt, -1.25, 1.25);
  plane.pitch = clamp(plane.pitch + input.pitch * PLANE.pitchRate * authority * dt, -0.7, 0.7);
  // Hands off the stick and the wings level themselves, gently.
  if (input.roll === 0) plane.roll *= Math.max(0, 1 - 0.55 * dt);
  if (input.pitch === 0) plane.pitch *= Math.max(0, 1 - 0.25 * dt);

  // A bank turns the nose: the steeper the bank, the harder the turn.
  const turnAuthority = clamp(plane.speed / PLANE.cruiseSpeed, 0.4, 1.15);
  plane.heading += PLANE.turnRate * Math.sin(plane.roll) * turnAuthority * dt;

  // Energy: thrust pushes, drag holds back, climbing spends speed and diving
  // pays it back. Below stall speed the nose drops on its own.
  plane.stalled = plane.speed < PLANE.stallSpeed && plane.y > 2;
  if (plane.stalled) plane.pitch = Math.max(plane.pitch - 0.5 * dt, -0.45);
  const accel =
    PLANE.thrust * plane.throttle -
    PLANE.drag * plane.speed * plane.speed -
    PLANE.climbCost * Math.sin(plane.pitch);
  plane.speed = Math.max(0, plane.speed + accel * dt);
  if (input.brake) plane.speed = Math.max(0, plane.speed - 22 * dt);

  // Move along the nose.
  const cosP = Math.cos(plane.pitch);
  const fx = Math.sin(plane.heading) * cosP;
  const fy = Math.sin(plane.pitch);
  const fz = Math.cos(plane.heading) * cosP;
  plane.x += fx * plane.speed * dt;
  plane.y += fy * plane.speed * dt;
  plane.z += fz * plane.speed * dt;
  plane.verticalSpeed = fy * plane.speed;
  // Too slow to fly and the plane sinks through the air.
  if (plane.speed < PLANE.liftSpeed && plane.y > 1) {
    const sink = PLANE.sinkRate * (1 - plane.speed / PLANE.liftSpeed);
    plane.y -= sink * dt;
    plane.verticalSpeed -= sink;
  }

  // The map ends: steer the nose back toward the islands instead of flying
  // off the edge of the world.
  const r = Math.hypot(plane.x, plane.z);
  if (r > WORLD.half - 120) {
    const toCentre = Math.atan2(-plane.x, -plane.z);
    let diff = toCentre - plane.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    plane.heading += clamp(diff, -1, 1) * 0.8 * dt;
  }
}
