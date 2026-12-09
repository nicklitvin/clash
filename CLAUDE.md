# Clash: notes for Claude

## Git
- Push after every commit: `git push -u origin <branch>` right after each `git commit`, with no batching and no waiting to be asked.
- Work on `main` unless told otherwise.

## Releases
- When a change ships, bump `GAME_VERSION` and add an entry to the top of `PATCH_NOTES` in `game.js`, bump `VERSION` in `sw.js`, and bump `MARKETING_VERSION` in `ios/project.yml` to the same version.
- Every push to `main` that changes the app or the game uploads a new build to TestFlight (`.github/workflows/testflight.yml`, see `ios/README.md`).
