[![best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Jeytm/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Jeytm/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

# Striker Street — Make.fun Cup

Six-a-side street soccer for the [best-soccer-game-20261207-1600 bounty](https://make.fun/bounty/best-soccer-game-20261207-1600): **Azure FC** (you, blue) versus **Crimson Rovers** (red), a two-minute match on a floodlit pitch with a live scoreboard and clock, a roaring crowd, and a full-time whistle.

## The game

- **Complete match**: kick-off, goals with a celebration freeze and confetti, and a full-time panel with the result and shots on target. First to the final whistle wins the cup.
- **Fun and depth**: passing (aim with the mouse), pressing and tackling, shooting with a rising ball, and a stamina bar — sprinting wins the chase but drains fast, so shaping a move beats chasing the ball.
- **Feel and polish**: passes that travel, shots that lift off the grass, a keeper who dives at the ball's predicted line, posts that bounce the ball back, and a crowd that jumps when the net ripples.
- **Look**: a striped mown pitch with marked boxes and arcs, readable kits with shirt numbers, a ball that reads at speed, and a scoreboard with the clock.
- **Sound**: synthesised boot thumps, a referee's whistle and a crowd roar — WebAudio only, no audio files.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files.

| Input | Action |
| --- | --- |
| WASD / arrows | Move |
| Shift | Sprint (drains stamina) |
| Space / left-click | Pass (aim with the mouse) |
| X / right-click | Shoot at goal |
| Space while defending | Tackle |
| P | Pause · R — restart · Enter — kick off |

## Shots

`screenshots/` holds three real renders of the game's own code, staged by `game/src/shots.js` behind `?shot=start|play|end&seed=1` (see `shots.json`): the title screen, a mid-match attack at 1–1, and a full-time 9–3.

## Structure

- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `/output/dossier.json` with the vendored make.fun library.
- `game/src/config.js` — every tuning number and colour.
- `game/src/world.js` — rules and state: possession, passing, shooting, tackling, goalkeeping, the clock.
- `game/src/ai.js` — team AI: shape, pressing, support runs, shooting decisions.
- `game/src/render.js` — drawing only: pitch, crowd, players, ball, HUD and screens.
- `game/src/input.js` — keyboard and pointer input.
- `game/src/audio.js` — synthesised sounds.
- `game/src/shots.js` — the screenshot scenes.
- `vendor/makefun-game.ts` — the kit's library, unchanged.
