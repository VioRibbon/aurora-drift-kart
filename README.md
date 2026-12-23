# Aurora Drift — Neon Kart GP

[![make.fun](https://make.fun/badge.svg)](https://make.fun)
[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/VioRibbon/aurora-drift-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/VioRibbon/aurora-drift-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

A 3D kart racer built for the [make.fun](https://make.fun) bounty
[Make the best kart racer game](https://make.fun/c/best-kart-racer-game-20261222-1600).
Eight karts race three laps around the Neon Coast circuit under a waving
aurora: drift through corners to charge a boost, grab item boxes, and hunt
for the sandy shortcut causeway hidden across the lagoon.

## Play

Serve the `game/` folder with any static file server and open it in a
desktop browser — no build step and no network requests. Three.js is
vendored under `game/vendor/`.

```sh
python3 -m http.server 8080 --directory game
# then open http://localhost:8080
```

## Controls

| Input | Action |
| --- | --- |
| W A S D / arrow keys | Drive and steer |
| SPACE / SHIFT (hold) | Drift — hold through a corner, release for a boost |
| E / ENTER / click | Use the held item |
| P / ESC | Pause |
| R | Restart the race |
| M | Mute |

Touch buttons appear on coarse-pointer devices.

## Features

- **Neon Coast circuit** — a Catmull-Rom loop with red-white kerbs, cyan and
  magenta neon edge lines, a start gantry with lights, grandstand, billboards,
  tyre walls, lamp posts, pine forest, snowy mountains and an animated aurora sky.
- **Shortcut** — a sandy causeway cuts across the lagoon with its own boost
  pads and an item box; one AI rival knows about it too.
- **Drift boost** — two charge tiers (blue, then orange sparks) released for
  speed; boost pads, off-road slowdown and a soft grass barrier.
- **Five items** — Turbo Star, Aurora Peel, Bubble Shield, Comet Star and a
  homing Seeker Orb, dealt with comeback weighting so trailers get speed.
- **Seven AI rivals** — distinct colours and names, racing-line steering,
  corner braking, drifting, item use and gentle rubber-banding.
- **Full race HUD** — position, lap counter, race and best-lap timers, speed,
  drift meter, item slot, live standings and a minimap showing every kart
  and the shortcut.
- **Synthesized audio** — engine pitch follows speed, drift hiss, item
  jingles, countdown beeps, a finish fanfare and a looping bass/arp tune,
  all WebAudio with no audio files.
- **Screenshot poses** — `?shot=grid|drift|items|finish&seed=1` renders
  deterministic scenes for the entry screenshots in `screenshots/`.

## Layout

- `game/index.html` — page, HUD DOM and styles
- `game/src/track.js` — circuit geometry, scenery, sky, progress sampling
- `game/src/karts.js` — kart and driver models, wheel/lean/flame animation
- `game/src/race.js` — physics, drift boost, AI, laps, collisions, particles
- `game/src/items.js` — item boxes, peels, seeker orbs, item effects
- `game/src/hud.js` — HUD, standings and minimap
- `game/src/audio.js` — WebAudio synthesis
- `game/src/input.js` — keyboard, mouse and touch
- `game/src/main.js` — boot, cameras, fixed-step loop, screenshot poses
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`

## License

MIT — see [LICENSE](LICENSE). Built with an AI coding agent for
[make.fun](https://make.fun).
