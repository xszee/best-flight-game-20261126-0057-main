// Skyline Ring Run — every tuning number and colour in one place.
// The world is metres: a 6000 x 6000 m archipelago, water at y = 0, the main
// island around the origin. The screen is a 1280 x 720 logical playfield the
// renderer scales to the window, so no rule below depends on the screen size.

export const WORLD = {
  size: 6000,
  half: 3000,
  waterY: 0,
  /** The camera's field of view, in radians. */
  fov: (72 * Math.PI) / 180,
  /** Closest a world point may be to the camera and still be drawn. */
  near: 1.2,
  /** Terrain mesh: cells per side (cells * cells quads, two triangles each). */
  meshCells: 44,
  /** How far the terrain mesh reaches from the plane, in metres. */
  meshRadius: 2600,
};

export const PLANE = {
  /** Chase camera: metres behind and above the plane. */
  camBack: 15,
  camUp: 4.5,
  /** How far ahead the camera looks, in metres. */
  lookAhead: 42,
  lookDown: 7,
  /** Fraction of the plane's roll the camera follows (0 = level horizon). */
  camRoll: 0.62,
  cruiseSpeed: 55,
  maxSpeed: 98,
  minSpeed: 24,
  stallSpeed: 27,
  /** Acceleration from full throttle, m/s^2, before drag. */
  thrust: 16,
  /** Drag coefficient: speed settles where thrust meets drag. */
  drag: 0.0016,
  /** Climb bleeds speed, a dive gains it. */
  climbCost: 9.5,
  /** Roll and pitch rates, rad/s, at full deflection and cruise speed. */
  rollRate: 1.9,
  pitchRate: 0.85,
  /** Turn rate per radian of bank, rad/s. */
  turnRate: 0.55,
  /** Lift: below this the plane sinks even with the nose up. */
  liftSpeed: 30,
  sinkRate: 6,
  /** Metres of altitude the plane may be below a ring's centre and still pass. */
  ringRadius: 20,
};

export const FUEL = {
  start: 100,
  /** Burn per second: base plus a share of the throttle. */
  base: 0.12,
  perThrottle: 0.38,
  /** Fuel a ring gives back. */
  ringBonus: 10,
  lowAt: 25,
};

export const LIVES = 3;

export const RINGS = {
  count: 8,
  points: 100,
};

export const LANDING = {
  points: 250,
  /** Landing only counts inside this speed window (m/s) and descent (m/s). */
  maxSpeed: 62,
  minSpeed: 30,
  maxDescent: 7,
  /** Metres either side of the runway centreline that still counts. */
  halfWidth: 14,
};

export const MISSION_BONUS = 500;

/** Seconds of play the timer starts with in the Sunset Dash mission. */
export const DASH_SECONDS = 150;

export const STEP = 1 / 60;

export const PALETTE = {
  skyTop: '#1c3a6e',
  skyMid: '#4d7fb8',
  skyLow: '#f2a35e',
  sun: '#ffd98a',
  sunGlow: 'rgba(255, 190, 90, 0.55)',
  sea: '#1d5f8a',
  seaDeep: '#144a70',
  seaGlint: 'rgba(255, 225, 160, 0.35)',
  sand: '#d9c08a',
  grass: '#5d9b4a',
  forest: '#3e7a35',
  rock: '#8a7f74',
  snow: '#e8edf2',
  town: '#c9b8a3',
  runway: '#3a3f47',
  runwayLine: '#f2f2e8',
  ring: '#ffb02e',
  ringNext: '#ffd94d',
  ringDone: '#37d67a',
  beacon: 'rgba(255, 217, 77, 0.28)',
  panel: '#10151d',
  panelEdge: '#2a3547',
  glass: '#0a1210',
  lit: '#54f2c8',
  litAmber: '#ffb02e',
  litRed: '#ff5a4e',
  text: '#eef3f6',
  muted: '#9fb2c3',
  planeBody: '#e8ecf1',
  planeAccent: '#e8542f',
  planeGlass: '#7fd4ff',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'skyline-ring-run.best';
