# Orbit Hop: notes for Claude

This folder is the stand-alone Orbit Hop app inside the Clash repository; its workflows are
`.github/workflows/orbit-hop-testflight.yml` and `orbit-hop-setup.yml` at the repository root. Paths below are relative to this folder.

## Git
- Push after every commit: `git push -u origin <branch>` right after each `git commit`.
- Work on `main` unless told otherwise.

## Releases
- When a change ships, run `scripts/bump.sh X.Y.Z` (index.html app-version meta, `VERSION` in sw.js and
  `MARKETING_VERSION` in ios/project.yml).
- Every push to `main` that changes the game or the app uploads a TestFlight build (`../.github/workflows/orbit-hop-testflight.yml`).
- App Store releases are started by hand: Actions > Orbit Hop: App Store (`submit`). Never submit unless the user says so. For a new version, put the
  "What's new" text in `fastlane/metadata/en-US/release_notes.txt` first.
- Keys: Mixpanel token in `game/arcade.js` (`TRACK.token`), AdSense ids in `game/ads.js` (`ADSENSE`),
  AdMob ids in `ios/OrbitHop/Info.plist`. All are public ids, not secrets.
