[![badge](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
![rank](https://make.fun/badge/best-maze-game-20261212-1200/139988ll/neon-labyrinth/rank.svg)
![reward](https://make.fun/badge/best-maze-game-20261212-1200/139988ll/neon-labyrinth/reward.svg)

[Bounty on make.fun](https://make.fun/bounty/best-maze-game-20261212-1200)

# Neon Labyrinth

A complete, offline maze game in a single HTML file. No build step, no
network, no dependencies — just open `index.html` in a desktop browser
(double-click it) and play.

![Neon Labyrinth gameplay](screenshot.png)

## How to play

You are the little crowned orb lost in a neon labyrinth. On every level:

1. **Find the golden key** — the exit portal stays locked without it.
2. **Collect cyan gems** (+50 each) and the key (+150) for score.
3. **Dodge the ghosts** — they patrol the corridors and chase you when
   you get close. A touch costs 1 HP (you have 3).
4. **Avoid the red spikes** — stepping on them costs 1 HP.
5. **Reach the glowing portal** to clear the level.

Clear all **8 levels** to become Labyrinth Master. Each level is bigger,
has more ghosts and traps, faster enemies and a tighter fog-of-war sight
radius. Clearing a level awards a base bonus plus time and step-efficiency
bonuses (the HUD shows the shortest-path "par" for the level).

## Controls

| Key | Action |
| --- | --- |
| `W A S D` / `← ↑ ↓ →` | Move (hold to keep gliding) |
| `Enter` / `Space` | Start, next level, retry |
| `R` | Restart current level |
| `Q` | Regenerate level with the next maze algorithm |
| `F` | Toggle fog of war |
| `P` | Pause |
| `M` | Back to menu |
| Swipe | Move (touch devices) |

Buttons are also clickable with the mouse.

## Features

- **3 maze-generation algorithms**, rotating per level (and switchable
  with `Q`): Recursive Backtracker, Randomized Prim, Randomized Kruskal.
  Mazes are lightly "braided" so loops exist for escaping ghosts.
- **Seeded runs**: append `?seed=anything` to the URL for a deterministic
  labyrinth — share the link to challenge a friend on the exact same maze.
  The current seed is always shown in the HUD and written into the URL.
- **Fog of war** with a soft sight radius; explored cells stay faintly
  visible as memory.
- **Full game loop**: menu → 8 escalating levels → per-level settlement
  (time / steps / bonuses) → victory or game-over screen → restart.
- HUD with level, timer, step counter vs par, gems, key status, score
  and hearts. Particles, floating score text, screen shake and damage
  flash for game feel.
- Fixed **1280×720** stage that scales proportionally to any window.

## Files

- `index.html` — the whole game (inline CSS/JS, zero external resources).
- `main.ts` — typed TypeScript core: seeded RNG, the three generators,
  BFS analysis, level scaling and scoring.
- `screenshot.png` — 1280×720 gameplay screenshot.

## Demo notes (1–2 minutes)

Open the game, press Enter, and follow the HUD: grab a couple of gems,
pick up the golden key (the portal turns green and unlocks), sidestep a
ghost using a loop corridor, then step into the portal to see the level
settlement. Press `Q` on the next level to show a different maze texture,
and `F` to reveal the full maze. Add `?seed=demo` to the URL and reload
to show the identical labyrinth regenerating.
