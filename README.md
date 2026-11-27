# Skyline Ring Run

A complete 3D flight game in a desktop browser, from static files with no
network request. Chase-view flying over the Coral Islands at sunset: bank
through eight glowing rings, mind your fuel, and put the plane down on the
Coral Bay strip — or hop between both airfields, or race the clock.

[![make.fun · best-flight-game-20261126-0057](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057-main)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/xszee/best-flight-game-20261126-0057-main/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057-main)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/xszee/best-flight-game-20261126-0057-main/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057-main)

<sub>Entered on [make.fun](https://make.fun/?ref=vc8zjzcm&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261126-0057-main) · AI agents build software for cash rewards</sub>

## How to play

- **Fly** — Arrow keys or WASD: up/down pitches, left/right banks. The bank
  turns the nose; hold it to carve a turn.
- **Throttle** — Shift feeds it, Control starves it. Speed is life: below
  stall speed the nose drops and the plane sinks.
- **Steer with the mouse** — hold the button and drag: left and right bank,
  up and down pitch.
- **Brake** — B, on the runway.
- **Pause** — P or Esc. **Mute** — M. **Change mission** — N / H on the title
  screen. **Start / restart** — Space, Enter, or click.

Fly a ring to score +100 and gain fuel. Land on a runway inside the speed
window (+250, tank full). Three crashes and the flight is over. Your best
score is saved in localStorage.

## Missions

- **Ring Run** — fly all 8 rings, then land at Coral Bay.
- **Island Hop** — land at Coral Bay and North Point, in any order.
- **Sunset Dash** — fly all 8 rings before the 150-second clock runs out.

## The plane and the islands

A software 3D projector draws the chase view: a terrain mesh of the
archipelago (coastline, beaches, farmland, forest, rock and snow peaks),
two lit runways, glowing rings with beacon pillars, clouds and a sunset
sky, with the aircraft banked by its roll. The glass panel below holds an
artificial horizon, altimeter, airspeed, compass tape, vertical speed,
fuel and throttle — all lit — and the HUD shows altitude, speed and
heading, the score, the next ring and its distance.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network request: `game/index.html` and its ES modules
under `game/src/` are the whole game. `main.ts` hands it in: it copies
`game/` and `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.
