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

## How it works

- **Day: build.** Build, upgrade and research. Every project takes at least a
  day and needs a free builder (one per Builder's Hut).
- **Night: fight.** A wave attacks. Your defenses fight on their own. Two
  minutes after the last raider arrives, dawn breaks and the rest flee.
- **Town Hall:** 8 levels. Each one unlocks more and higher-level buildings.
- **Buildings:** Cannon, Archer Tower, Mortar, Rocket Tower, Frost Tower (slows
  everything around it), Tesla Coil (chain lightning), Decoy Beacon (pulls in
  nearby raiders), Gold Mine, Energy Pump, storages, Exchange (trade gold and
  energy), Builder's Hut, Research Lab, Med Bay (heals nearby buildings during
  a raid) and Spell Factory.
- **Research Lab:** spend resources over a few days to make whole groups
  stronger: Firepower, Optics, Plating, Efficiency, Compression and Arcana,
  6 levels each. One study at a time; a higher-level lab unlocks more levels.
- **Raiders:** Barbarian, Archer, Goblin, Giant, Sapper, Brute, Shaman and the
  Dragon boss. The Raider guide explains each one.
- After each night, a summary shows what your mines and pumps earned before
  you start the next day.
- Every menu slides up from the bottom; swipe it down (or tap outside) to
  close it.
- Tap any building for an info sheet: a short animation of what it does, its
  description and stats, and its upgrade button.
- **Build** (bottom right) lists upgrades, research and new buildings as rows. Swipe up
  on Build or Arrange to open their menus.
- A building being upgraded keeps working at its current level until the
  upgrade finishes.
- **Raider guide:** tap the Day/Night box (or the raider counter during a
  fight) to read what every raider does.
- There is no repairing: everything is rebuilt each morning. Damage costs
  resources instead: hits on the Town Hall or a storage spill part of what it
  holds, and damaged mines and pumps earn less that night.
- **Arrange** (bottom right): move buildings, or pick up all buildings and
  place them back from an inventory bar. Anything left unplaced
  is stored and can be placed later from the Build menu.
- You start with one builder; build more Builder's Huts to work on several
  projects at once.
- Raiders walk around buildings, and only smash through one when there is
  no other way.
- **Spells (Town Hall 4):** build a Spell Factory, brew Lightning, Heal and
  Freeze by day, and cast them at night (tap a spell, then tap the map; keys
  1–3 also work).
- The Town Hall stores resources first; anything over its limit is split
  evenly across your storages. Tap a building to see how much it holds.
- Tap the Day/Night box for village stats; the version number and patch notes
  are at the bottom of that window.
- Resources are Gold (coin) and Energy (green lightning bolt).
- Zoom with the Zoom button (press and drag left or right), the mouse wheel,
  a pinch, a double tap on the map, or the + / − keys.
- The moment your Town Hall falls, the game is over. The village saves itself
  every day.
- Neon look: glowing outlines on a dark grid.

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
