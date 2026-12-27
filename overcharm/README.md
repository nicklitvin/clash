# Overcharm

A portrait card roguelike built on blackjack. Stack cards towards 21, cash in points × mult, beat the round's
target, and spend coins on charms and card upgrades. Clear round 12 to win, then keep going.

- `game/engine.js`: all rules, charms, upgrades, house rules and round targets. No drawing.
- `game/ui.js`: the screen; plays back the events the engine returns.
- `game/art.js`, `game/sfx.js`, `game/style.css`: pictures, sound and vibration, look.
- `node tools/sim.js 150`: plays runs with a casual and a careful bot, to check the balance after changing numbers.

No build step: serve this folder and open `index.html`. It is not in any app yet, so pushing it uploads nothing.
