// The game's rules and state, with no drawing and no browser in it: the
// plane, the rings, the runways, fuel, lives, score and the missions. step()
// advances one fixed step and returns what happened as bit flags, so the
// caller can play a sound or show a banner without the world knowing how.

import { STEP, LIVES, RINGS, LANDING, FUEL, MISSION_BONUS, DASH_SECONDS } from './config.js';
import { freshPlane, stepFlight } from './physics.js';
import { groundHeight, RUNWAYS, RINGS as RING_DEFS, START } from './terrain.js';
import { MISSIONS } from './missions.js';

export const EVENT_RING = 1;
export const EVENT_LAND = 2;
export const EVENT_CRASH = 4;
export const EVENT_OVER = 8;
export const EVENT_MISSION = 16;
export const EVENT_FUEL_LOW = 32;
export const EVENT_TAKEOFF = 64;

export { MISSIONS } from './missions.js';

/** A fresh particle: a point with a velocity, a life and a colour. */
function makeParticle(x, y, z, vx, vy, vz, life, color, size) {
  return { x, y, z, vx, vy, vz, life, maxLife: life, color, size };
}

function burst(particles, x, y, z, count, color, speed, life, size) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const b = (Math.random() - 0.5) * Math.PI;
    const v = speed * (0.4 + Math.random() * 0.8);
    particles.push(
      makeParticle(
        x, y, z,
        Math.cos(a) * Math.cos(b) * v,
        Math.sin(b) * v + speed * 0.25,
        Math.sin(a) * Math.cos(b) * v,
        life * (0.6 + Math.random() * 0.7),
        color,
        size * (0.7 + Math.random() * 0.6),
      ),
    );
  }
  if (particles.length > 140) particles.splice(0, particles.length - 140);
}

/** Which runway, if any, the plane is over right now. */
function runwayUnder(x, z) {
  for (let i = 0; i < RUNWAYS.length; i += 1) {
    const r = RUNWAYS[i];
    const cos = Math.cos(r.heading);
    const sin = Math.sin(r.heading);
    const dx = x - r.x;
    const dz = z - r.z;
    const along = dx * sin + dz * cos;
    const across = dx * cos - dz * sin;
    if (Math.abs(along) <= r.length / 2 + 20 && Math.abs(across) <= r.width / 2 + 10) {
      return { runway: r, along, across };
    }
  }
  return null;
}

export function createWorld() {
  const plane = freshPlane(START);
  const state = {
    plane,
    mission: MISSIONS[0],
    score: 0,
    lives: LIVES,
    ringsPassed: new Array(RING_DEFS.length).fill(false),
    nextRing: 0,
    landedRunways: [],
    elapsed: 0,
    timer: 0,
    onGround: true,
    landed: false,
    missionDone: false,
    message: '',
    messageTime: 0,
    particles: [],
    fuelWarned: false,
    best: 0,
  };

  function showMessage(text, seconds) {
    state.message = text;
    state.messageTime = seconds;
  }

  function reset(mission) {
    state.mission = mission || MISSIONS[0];
    state.plane = freshPlane(START);
    state.score = 0;
    state.lives = LIVES;
    state.ringsPassed = new Array(RING_DEFS.length).fill(false);
    state.nextRing = 0;
    state.landedRunways = [];
    state.elapsed = 0;
    state.timer = state.mission.id === 'dash' ? DASH_SECONDS : 0;
    state.onGround = true;
    state.landed = false;
    state.missionDone = false;
    state.particles.length = 0;
    state.fuelWarned = false;
    state.message = '';
    state.messageTime = 0;
  }

  function crash() {
    const p = state.plane;
    burst(state.particles, p.x, p.y, p.z, 42, '#ff7a2e', 26, 1.4, 5);
    burst(state.particles, p.x, p.y, p.z, 26, '#5a5f6a', 14, 2.2, 8);
    state.lives -= 1;
    showMessage(state.lives > 0 ? 'CRASHED — one life lost' : 'CRASHED', 2.5);
    if (state.lives <= 0) return EVENT_CRASH | EVENT_OVER;
    // Back to Coral Bay with a full tank; the rings already flown stay flown.
    const fresh = freshPlane(START);
    state.plane.x = fresh.x;
    state.plane.y = fresh.y;
    state.plane.z = fresh.z;
    state.plane.heading = fresh.heading;
    state.plane.pitch = 0;
    state.plane.roll = 0;
    state.plane.speed = 0;
    state.plane.throttle = 0;
    state.plane.fuel = FUEL.start;
    state.plane.stalled = false;
    state.plane.engineOut = false;
    state.onGround = true;
    state.landed = false;
    return EVENT_CRASH;
  }

  function land(under) {
    const p = state.plane;
    state.onGround = true;
    state.landed = true;
    p.fuel = FUEL.start;
    p.y = under.runway.height + 1;
    p.pitch = 0;
    p.roll = 0;
    burst(state.particles, p.x, p.y, p.z, 14, '#d9c08a', 8, 0.9, 4);
    if (!state.landedRunways.includes(under.runway.name)) {
      state.landedRunways.push(under.runway.name);
      state.score += LANDING.points;
      showMessage(`LANDED at ${under.runway.name} — +${LANDING.points}, tank full`, 3);
    } else {
      showMessage(`Down at ${under.runway.name} — tank full`, 2.5);
    }
    return EVENT_LAND;
  }

  function finishMission(text) {
    state.missionDone = true;
    state.score += MISSION_BONUS;
    showMessage(`${text} — MISSION COMPLETE +${MISSION_BONUS}`, 4);
    return EVENT_MISSION | EVENT_OVER;
  }

  /**
   * One fixed step of the rules. `input` is the pilot's controls; `flying`
   * is false on the title screen, where the plane only idles on the runway.
   * Returns the events of this step as bit flags.
   */
  function step(dt, input, flying) {
    let events = 0;
    const p = state.plane;
    if (state.messageTime > 0) state.messageTime -= dt;
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.z += pt.vz * dt;
      pt.vy -= 6 * dt;
    }

    if (!flying) return events;
    state.elapsed += dt;
    if (state.mission.id === 'dash' && !state.missionDone) {
      state.timer -= dt;
      if (state.timer <= 0) {
        state.timer = 0;
        showMessage('TIME UP', 3);
        return EVENT_OVER;
      }
    }

    if (state.onGround) {
      // Rolling on the runway: throttle builds speed, a pull lifts off.
      // The ground drag is light, so full throttle reaches flying speed.
      p.throttle = Math.max(0, Math.min(1, p.throttle + input.throttle * dt * 0.55));
      p.fuel = Math.max(0, p.fuel - (FUEL.base + FUEL.perThrottle * p.throttle) * dt);
      const accel = 16 * p.throttle - 0.008 * p.speed * p.speed;
      p.speed = Math.max(0, p.speed + accel * dt);
      if (input.brake) p.speed = Math.max(0, p.speed - 26 * dt);
      const under = runwayUnder(p.x, p.z);
      const strip = under ? under.runway : RUNWAYS[0];
      p.y = strip.height + 1;
      p.heading += 0.35 * input.roll * dt * Math.min(1, p.speed / 20);
      p.x += Math.sin(p.heading) * p.speed * dt;
      p.z += Math.cos(p.heading) * p.speed * dt;
      if (p.speed > 30 && input.pitch > 0.2) {
        state.onGround = false;
        state.landed = false;
        p.pitch = 0.12;
        events |= EVENT_TAKEOFF;
      }
      return events;
    }

    stepFlight(p, input, dt);

    // The next ring: fly through its centre and it bursts gold.
    const ring = RING_DEFS[state.nextRing];
    if (ring) {
      const dx = p.x - ring.x;
      const dy = p.y - ring.y;
      const dz = p.z - ring.z;
      if (Math.sqrt(dx * dx + dy * dy + dz * dz) < ring.r) {
        state.ringsPassed[state.nextRing] = true;
        state.nextRing += 1;
        state.score += RINGS.points;
        p.fuel = Math.min(FUEL.start, p.fuel + FUEL.ringBonus);
        burst(state.particles, ring.x, ring.y, ring.z, 30, '#ffd94d', 18, 1.1, 4);
        showMessage(`RING ${state.nextRing} of ${RING_DEFS.length} — +${RINGS.points}`, 1.6);
        events |= EVENT_RING;
      }
    }

    // Fuel: warn once, then the engine quits and the glide begins.
    if (!state.fuelWarned && p.fuel <= FUEL.lowAt && p.fuel > 0) {
      state.fuelWarned = true;
      showMessage('LOW FUEL — land or fly a ring', 3);
      events |= EVENT_FUEL_LOW;
    }
    if (p.fuel <= 0) state.fuelWarned = true;

    // Ground and water.
    const groundY = groundHeight(p.x, p.z);
    const under = runwayUnder(p.x, p.z);
    const overStrip =
      under !== null &&
      Math.abs(under.along) <= under.runway.length / 2 &&
      Math.abs(under.across) <= under.runway.width / 2;
    if (p.y <= groundY + 0.6) {
      if (overStrip && p.speed >= LANDING.minSpeed && p.speed <= LANDING.maxSpeed && p.verticalSpeed >= -LANDING.maxDescent) {
        events |= land(under);
      } else if (p.speed > 4) {
        events |= crash();
        if (events & EVENT_OVER) return events;
      } else {
        p.y = groundY + 0.6;
      }
    } else if (groundY < 0 && p.y <= 0.8) {
      events |= crash();
      if (events & EVENT_OVER) return events;
    }

    // Missions.
    if (!state.missionDone) {
      if (state.mission.id === 'rings' && state.nextRing >= RING_DEFS.length && state.landed) {
        events |= finishMission('All rings flown, home safe');
      } else if (state.mission.id === 'hop' && state.landedRunways.length >= RUNWAYS.length) {
        events |= finishMission('Both airfields visited');
      } else if (state.mission.id === 'dash' && state.nextRing >= RING_DEFS.length) {
        events |= finishMission('Course beaten against the clock');
      }
    }
    return events;
  }

  reset(MISSIONS[0]);
  return { state, reset, step };
}
