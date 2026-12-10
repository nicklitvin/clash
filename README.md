# Clash

A single-player, defense-only village game with a neon look.
Build by day. Survive a raid every night. How many nights can you last?

## Play

Open `index.html` through any web server, for example:

```sh
npx serve .
```

On a phone, open the page and use **Add to Home Screen**. It then runs full
screen and works offline.

## More games

The app holds several games; switch from Clash's Settings (Switch game) or the menu
button in the others. They live in `games/`, share `games/arcade.js` (switcher,
settings, sound, vibration, bottom sheets) and need no build step:

- **Neon Siege** (`games/siege.*`): full-screen tower defense on a new random map each game, 40 waves, cash from kills only, tappable landmarks.
- **Orbit Hop** (`games/orbit.*`): one tap, help Blip hop from planet to planet; star candies unlock looks.

## How it works

- **Day: build.** Build, upgrade and research as much as you can afford. There
  are no builders: resources are the only limit. Most projects take a day or more.
- **Night: fight.** A wave attacks and your defenses fight on their own. The
  night ends when every raider is beaten.
- **Town Hall:** 8 levels. Each one unlocks more and higher-level buildings.
- **Defenses:** Cannon, Archer Tower, Mortar, Rocket Tower, Frost Tower (slows
  everything around it), Tesla Coil (chain lightning), Decoy Beacon (pulls in
  nearby raiders), Sniper Tower (huge range, aims at the toughest raider),
  Flamethrower (short-range cone), Laser Turret (a beam that heats up) and
  Land Mine (a hidden trap, re-armed every morning).
- **Economy and support:** Gold Mine, Energy Pump, Generator (a little of both),
  storages, Exchange, Research Lab, Med Bay (slowly heals the two most damaged
  buildings near it), Amplifier (nearby defenses hit harder), Shield Dome
  (nearby buildings take less damage) and Spell Factory.
- **Obstacles:** boulders, trees, crystals and wrecks sit on the grid. Tap one to
  pay to clear it. New trees and crystals sprout now and then.
- **Moving:** press and hold any building, then drag it. Each building's sheet
  also has a Move button.
- **Controls:** every button is in one column in the bottom-right corner (Build,
  Fight, Research, Settings; raiders left, speed and spells at night), with a
  zoom slider (0.5x to 8x) beside it. Left-hand mode moves them to the left.
- **Settings** (gear): sound, volume, vibration, left-hand mode, raider guide,
  village stats, patch notes and starting a new village.
- **Research** (its own button): Firepower, Optics, Plating, Efficiency,
  Compression and Arcana, 6 levels each. One study at a time.
- **Exchange:** pick a direction and slide how much to trade. Prices change
  every day and differ in each direction.
- **Previews:** tap a row in the Build menu to see that building's animation and
  stats before you buy it. Tap a raider in the Raider guide, or on the map
  during a raid, to see what it does.
- Health bars show only during a raid. There is no repairing: everything is
  rebuilt each morning, but hits on the Town Hall or a storage spill resources
  and damaged mines earn less.
- **Spells (Town Hall 4):** brew Lightning, Heal and Freeze at the Spell Factory
  by day and cast them at night (keys 1-3 also work).
- Every menu slides up from the bottom; swipe it down (or tap outside) to close it.
- The moment your Town Hall falls, the game is over. The village saves itself
  every day.

## Files

```
index.html             page and HUD markup
style.css              interface styles
game.js                the whole game: simulation, neon renderer, UI, sound
manifest.webmanifest   home-screen install info
sw.js                  offline cache (bump VERSION when files change)
fonts/                 Inter and Exo 2 (SIL Open Font License)
icons/                 app icons
```

When you ship a change, bump `GAME_VERSION` and add an entry to
`PATCH_NOTES` at the top of `game.js`, and bump `VERSION` in `sw.js`.

There are no build steps and no internet dependencies, so the folder can be
wrapped as-is.

## iOS app

`ios/` holds a native SwiftUI app that runs this game full screen, offline, with
native haptics and saves kept in iOS storage. See [ios/README.md](ios/README.md)
for how to build it with Xcode.

For Android, [Capacitor](https://capacitorjs.com) can wrap the same folder
(`npx cap init Clash com.example.clash --web-dir .`, then `npx cap add android`).
