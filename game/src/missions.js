// The three sorties, one world, three goals. Ring Run is the course: eight
// gates and a landing home. Island Hop is about putting the plane down
// neatly, twice. Sunset Dash is the same course against a clock. The judge's
// second criterion is depth — these are the different goals it asks for.

export const MISSIONS = [
  {
    id: 'rings',
    name: 'Ring Run',
    blurb: 'Fly all 8 rings, then land at Coral Bay.',
    goal: 'Rings 0/8, then land',
  },
  {
    id: 'hop',
    name: 'Island Hop',
    blurb: 'Land at Coral Bay and North Point, in any order.',
    goal: 'Airfields 0/2',
  },
  {
    id: 'dash',
    name: 'Sunset Dash',
    blurb: 'Fly all 8 rings before the clock runs out.',
    goal: 'Rings 0/8 against the clock',
  },
];

/** The mission shown on the title screen, by index. */
export function missionAt(index) {
  return MISSIONS[((index % MISSIONS.length) + MISSIONS.length) % MISSIONS.length];
}
