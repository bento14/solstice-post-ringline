# Solstice Post — Ringline Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/bento14/solstice-post-ringline/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/bento14/solstice-post-ringline/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Entered in the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).

You are the dawn courier of the Ringline mail service. Thread every gold ring
over the valley — patchwork fields, a river, a lake, mesas and a lit town —
mind your fuel, hull, stall speed and the crosswind, then grease the mail
plane onto runway 36.

## Missions

1. **Dawn Valley Run** — first light, six rings, a river to follow home.
2. **Canyon Crosswind** — midday thermals between the mesas; bank into the gusts.
3. **The Night Post** — lit rings and a lit runway under a hard moon, on short fuel.

## Controls

| Input | Action |
| --- | --- |
| W / S or ↑ / ↓ | pitch nose up / down |
| A / D or ← / → | bank left / right |
| Mouse move / wheel | steer / throttle |
| Shift / Ctrl or R / F | throttle up / down |
| Space | air brake |
| C | chase ⇄ cockpit camera |
| P / M | pause / mute |
| 1 / 2 / 3 | pick mission |

The HUD always shows altitude (FT), speed (KT) and heading (MAG), with a
compass tape, objective marker, fuel/hull/throttle bars, wind readout and lit
round instruments in both cameras. Landings are graded S–C on smoothness,
fuel and hull remaining; clipping a ring, overspeeding or stalling all cost you.

## Run it

Static files, no build step, no network: serve `game/` with any static HTTP
server and open `index.html` in a desktop browser.

```sh
python3 -m http.server --directory game 8080
# then open http://localhost:8080
```

`main.ts` (Node 22) hands the entry in: it copies `game/` and `screenshots/`
to the output directory and writes `dossier.json` via `vendor/makefun-game.ts`.

## Structure

- `game/src/config.js` — missions, runway, limits, controls list
- `game/src/world.js` — terrain height, river, town, trees, clouds
- `game/src/flight.js` — fixed-timestep flight model, rings, landing grade
- `game/src/render.js` — perspective projector, valley, aircraft, cockpit
- `game/src/hud.js` — ALT/SPD/HDG block, compass, title and debrief screens
- `game/src/input.js` — keyboard/mouse → flight actions
- `game/src/audio.js` — procedural engine, chimes and warnings (no audio files)
- `game/src/main.js` — state machine and game loop

MIT licensed. Original art, names and code; no libraries.
