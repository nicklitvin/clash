# Overcharm

A portrait card roguelike built on blackjack. Stack cards towards 21, cash in points × mult, beat the round's
target, and spend coins on charms and card upgrades. Clear round 12 to win, then keep going.

- `game/engine.js`: all rules, charms, upgrades, house rules and round targets. No drawing.
- `game/ui.js`: the screen; plays back the events the engine returns.
- `game/art.js`, `game/sfx.js`, `game/style.css`: pictures, sound and vibration, look.
- `node tools/sim.js 150`: plays runs with a casual and a careful bot, to check the balance after changing numbers.

No build step: serve this folder and open `index.html`. Only `dice/` (Clatter) is in an app: see `../clatter`.
Pushing a change to `dice/`, `shared/` or `game/` uploads a Clatter TestFlight build.

## Two more versions of the idea

- `dice/` is **Clatter**: roll five dice, tap the ones to roll again. Matches and runs give mult.
- `slots/` is **Jumbleberry**: spin a 4x4 grid of fruit, nudge columns down, touching fruit gives mult.
- `shared/run.js` holds the rounds, coins, charms and shop for both; `shared/kit.js` and `shared/kit.css` hold the screen
  and effects. Each game's own `rules.js` has its rules and numbers, and its `ui.js` has its table. Both also use
  `game/style.css`, `game/art.js` and `game/sfx.js`.
- `node tools/sim2.js dice|slots 100` checks balance, `node tools/check.js` tests the rules with random play, and
  `node tools/pack.js dice|slots out.html` makes a single file to share.
