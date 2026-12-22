# TAILWIND GP: draft a rival to inflate your sail, then spend the wind to slingshot past

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Kikuk00/makefun-best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Kikuk00/makefun-best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

Eight sail-karts race three laps of a seaside circuit of grandstands,
windmills, a lighthouse and a dirt shortcut through the hairpin. Every kart
carries a little sail. Tuck in close behind a rival and their slipstream
inflates your sail and fills the SLIPSTREAM meter; spend the stored wind with
SHIFT and a gust slingshots you past. Draft too greedily and you will arrive
at the corner far too fast — that tension is the game.

## How to play

1. **Draft** — sit close behind a rival. Wind streaks converge, your sail
   billows and the SLIPSTREAM meter fills. The closer, the faster it fills.
2. **Gust** — press SHIFT (or click GUST) to spend the wind on a boost.
   A full meter is a long slingshot; a half meter is a short hop.
3. **Drift** — hold X while steering through a corner. Blue sparks turn
   orange; release for a mini-turbo.
4. **Items** — drive through the floating item boxes. The roulette deals a
   Turbo Chili (boost), Bubble Shield, Oil Slick to drop, or a homing
   Seagull Striker. SPACE uses it. Trailing racers draw stronger items.
5. **Shortcut** — the signed dirt strip inside the lighthouse hairpin is
   fast if you dare it, and there is a boost pad on its exit.
6. **Win** — three laps, eight karts, mild rubber-banding. Cross the
   checkered line first.

## Controls

- **Arrow keys / WASD** — accelerate, brake/reverse, steer
- **SHIFT** — spend slipstream on a gust boost
- **SPACE** — use item
- **X** (hold) — drift, release for mini-turbo
- **Mouse** — click menu and HUD buttons; hold left/right side to steer
- **P** pause · **R** restart · **M** mute · **Enter** start

## The circuit

A pseudo-3D road of projected segments: gradient sky, parallax hills and
harbour, rumble strips, boost pads, item-box rows, grandstand, windmills,
lighthouse, sailboats and banners, all drawn procedurally on canvas. Seven
AI rivals pick racing lines, draft each other, use items and spin exactly
once when hit. Sound is synthesised WebAudio — engine, wind, drift, item
roulette and finish fanfare. No libraries, no network requests;
`game/index.html` runs offline.

Run locally with `node serve.ts`, then open the printed localhost address.
Screenshot poses are deterministic: append `?shot=1` … `?shot=4`
(see `shots.json`).
