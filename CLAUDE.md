# Clash: notes for Claude

## Git
- Push after every commit: `git push -u origin <branch>` right after each `git commit`, with no batching and no waiting to be asked.
- Work on `main` unless told otherwise.

## Releases
- When a change ships, bump `GAME_VERSION` and add an entry to the top of `PATCH_NOTES` in `game.js`, bump `VERSION` in `sw.js`, and bump `MARKETING_VERSION` in `ios/project.yml` to the same version.
- A new `MARKETING_VERSION` on `main` triggers an App Store upload through Capawesome Cloud (`.github/workflows/ios-release.yml`, setup in `ios/README.md`).
