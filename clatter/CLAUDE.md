# Clatter: notes for Claude

The stand-alone iPhone app for Clatter, the dice game. This folder holds only the app shell and its fonts; the game
is `../overcharm/dice` plus the files it shares (`../overcharm/shared`, `../overcharm/game`), copied in by
`ios/copy-web.sh` when the app builds. Workflows: `clatter-testflight.yml` and `clatter-setup.yml` at the repository root.

- Push after every commit, on `main`.
- Every push to `main` that changes the game or the app uploads a TestFlight build (once the app exists in App Store
  Connect). When a change ships, raise `MARKETING_VERSION` in `ios/project.yml`.
- `overcharm/shared` and `overcharm/game` are also used by the blackjack and fruit versions, which are kept but not in any app.
- Icon source: `icon.svg`.
