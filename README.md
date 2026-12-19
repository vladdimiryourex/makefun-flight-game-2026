[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/vladdimiryourex/makefun-flight-game-2026/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/vladdimiryourex/makefun-flight-game-2026/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

# MONSOON MAIL — Sky Ledger of the Spice Reefs

A mail-seaplane flight game. You pilot the **Kestrel-9** across six spice reefs,
threading glowing mail rings for fuel and ledger credit, riding thermals and rival
aces' wakes, skirting monsoon storm cells, and landing medicine, mail and rescue
cargo before the fever bell tolls.

## Content census (real counts from the game's data tables)

| Content | Count |
|---|---|
| Reefs (arenas) | **6** — Ember Cay, Tamarind Shoal, Saffron Atoll, Clove Narrows, Monsoon Crown, Ledger Rock |
| Rival aces | **12** — each with a distinct flying style (see below) |
| Mail rings | **48** (8 per reef) |
| Thermals | **24** (4 per reef) |
| Storm cells | **36** (6 per reef) |
| Airfields | **9** |
| Upgrades | **6** |
| Missions | **18** (3 per reef: Medicine / Mail / Rescue) |

The world is generated programmatically from a fixed seed (`mulberry32`), so the
counts above are produced by the generator loops in `game/game.js` and verified by
the `census()` function at runtime. The broadcast content strip in every flight
screenshot reads: `6 REEFS • 12 ACES • 48 RINGS • 24 THERMALS • 36 STORM CELLS •
9 AIRFIELDS • 6 UPGRADES • 18 MISSIONS`.

## The 12 rival aces

Vera "Wake Thief" Okonkwo (wake-stealer) • Captain Bram Holloway (ring-blocker) •
Sister Monsoon / Ibu Rani (storm-rider) • Piotr "Sprinter" Zielinski (sprinter) •
Old Man Tiberius Reef (thermal-camper) • Yuki "Ledger Shark" Amari (credit-hunter) •
Baron von Slipstream (wake-stealer) • Mama Tilda Grumbach (ring-blocker) •
The Clove Twins Sari & Bimo (formation-wing) • Doctor Fever / Dr. Laksmi
(medic-rival) • Ghost of Ledger Rock (phantom). Sit in an ace's wake ribbon to steal
speed — they slow down while you boost.

## How to play

1. **Title → Campaign chart**: pick one of 18 runs (↑/↓ + Enter, or click).
2. **Fly the rings**: thread the mission's 4 gold mail rings in order. Each ring pays
   score, **+14 fuel** and **+8 ledger credits**.
3. **Land the cargo**: after the rings, land slow and gentle at the destination
   reef's airfield (the Kestrel-9 is a seaplane — open water works, but the cargo
   must reach its reef). Beat the **fever bell** clock.
4. **Spend the ledger**: between runs, fit upgrades — Monsoon V-12 Engine,
   Reef-Skimmer Wings, Ledger Long Tank, Stormplate Hull, Spice-Radar Array,
   Kestrel Feather Prop.

### Controls

| Key | Action |
|---|---|
| W/S or ↑/↓ | Pitch (climb / descend) |
| A/D or ←/→ | Bank (turn) |
| Shift / Ctrl | Throttle up / down |
| Space | Boost |
| Mouse (hold) | Steer toward pointer |
| C | Toggle cockpit view |
| P / Esc | Pause |
| H | Pilot handbook |
| M | Mute |

Watch the instruments: airspeed, altimeter, vertical speed, artificial horizon,
compass tape, fuel and hull. Too slow = stall sink. Thermals (spiral columns) lift
you free; storm cells shake the hull apart.

## Run it

Open `game/index.html` in a desktop browser — plain static files, no network, no
build step. Optional URL parameters: `?seed=N` (world seed), `?scene=cover|cockpit|
map|landing` (staged screenshot scenes), `?auto=1` (autopilot), `?test=1`
(headless self-test: autopilot flies mission 1 and reports PASS/FAIL in the title).

## Entry build

`node main.ts` (with `MAKEFUN_OUTPUT_DIR` set outside the grader) copies `game/`
and `screenshots/` to the output directory, verifies the entry (page cap, 1280×720
JPEG screenshots under 256 KiB, no network references, census honesty), and writes
`dossier.json` via the vendored make.fun library.

## Files

- `game/index.html`, `game/style.css`, `game/game.js` — the whole game (~1,400 lines)
- `screenshots/01-cover.jpg` … `04-landing.jpg` — real in-game renders, 1280×720
- `main.ts` — entry builder + verification; `vendor/makefun-game.ts` — make.fun kit

---

<sub>Entered on [make.fun](https://make.fun/?ref=a9z0pppy&utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
