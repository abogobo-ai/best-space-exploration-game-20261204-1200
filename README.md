# Starward Survey — chart the Meridian Reach in one small ship

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/abogobo-ai/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/abogobo-ai/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

An original space exploration game that plays offline in a desktop browser
from its own files. You fly the survey ship **Meridian Skiff** through a
seeded sector of **14 star systems and 40+ worlds**. Every burn is paid from
the fuel gauge, so every route is a decision.

## What the screenshots show

- **1-survey.jpg** — late in a run: the Skiff beside Anora IV, a ringed
  giant, with the whole Reach charted (14/14), a discovery banner up, and a
  survey log full of ruins, beacons, gardens and rich veins.
- **2-chart.jpg** — the sector chart: every system named, each with its
  surveyed count, the ship's marker and a nav line to the next target.
- **3-discovery.jpg** — a survey in progress: the work ring closing around
  Rhoarath II, a crystal world, while a volcanic world and the system's
  star burn below.
- **4-title.jpg** — the title screen over a live sky.

## How it plays

- **Fly** — W/↑ thrust, A D/← → turn, S/↓ brake. The ship drifts: nothing
  slows it but its own brake, and thrust burns fuel.
- **Scan** — SPACE fires a pulse that names every body it touches
  (trait, name, epithet). Unscanned worlds are just "Unscanned body".
- **Work** — hold E beside a body: survey a world, scoop fuel from a gas
  giant's sky, cut ore from rich rock, or dock at Meridian Station.
- **Discover** — every world hides one find, decided when the sector is
  grown: life signs, ruins with artifacts, fuel caches, rich veins, an
  ancient beacon that charts three systems for you, a frozen relic that
  widens your scan, a xeno garden. Each one changes the next move.
- **Contract** — the station board posts three contracts at a time
  (chart systems, survey a kind of world, recover artifacts, push to the
  rim, bring home data), each with a stardate deadline and a purse.
  Docking sells ore and data, refuels, repairs, and posts fresh ones.
- **Win** — complete the Grand Survey: chart all 14 systems and finish
  five contracts. Lose the ship to a star's corona or a rock field, or
  drift dry far from a giant, and the run ends.

## Files

- `main.ts` — the hand-in program (Node 22, standard library only): copies
  `game/` and `screenshots/` to the output and writes `dossier.json` with
  `vendor/makefun-game.ts`, copied from the kit unchanged.
- `game/index.html` — the page; everything it loads lives under `game/`.
- `game/src/galaxy.js` — grows the sector from a seed: systems, worlds,
  rock fields, the station, and the find hidden in every world.
- `game/src/ship.js` — the Skiff: thrust and drift, fuel, hull, cargo,
  hazards, and what docking at the station does.
- `game/src/survey.js` — the scan pulse, working a body, resolving a
  survey into its discovery, and the ship's log.
- `game/src/contracts.js` — the station noticeboard: posting, scoring,
  expiring and replacing contracts.
- `game/src/render.js` — all drawing: procedural planets by trait,
  starfield, the ship, gauges, contract board, log, sector chart, screens.
- `game/src/input.js` — keyboard and mouse as one controls object.
- `game/src/audio.js` — a pocket synthesiser: scan pings, discovery
  chimes, the station's clink. No sound files.
- `game/src/shots.js` — the `?shot=` scenes behind the screenshots: an
  autopilot flies the real game from a fresh sector, so every screenshot
  is a frame the game itself produced. `shots.json` lists them.

## Play it locally

Serve `game/` with any static server and open it in desktop Chrome, e.g.
`python3 -m http.server -d game 8080`, then visit `http://localhost:8080`.
Add `?seed=7` for the sky in the screenshots, or `?shot=chart&seed=7` to
see a staged scene. No network request is made by the game itself.

## Design notes

The sector is one seeded sky: the same seed always grows the same
fourteen systems, so a route learned once stays learned — and the
screenshots' sky (seed 7) is one a player can visit. Fuel is the only
clock that matters. Stardates pass whether you drift or burn, contracts
expire on them, and the tank is refilled only by skimming a giant's sky
or paying at the station, which is why the rim systems — far apart, with
a giant in most of them — reward a pilot who plans the loop instead of
chasing the nearest dot. Discoveries bend the plan on purpose: a beacon
charts three systems you have not reached, a cache refunds the leg you
just flew, and a relic makes every later scan reach further.

## Reproducibility

`node main.ts` (with `MAKEFUN_OUTPUT_DIR` set outside the grader) writes
the same bytes on every run: the game is static files, and the dossier is
built from those files alone. The screenshots are real renders of the
game's own code in headless Chrome at 1280×720, converted to JPEG only to
fit the size cap — never edited or composited.
