# Clatter: notes for Claude

The stand-alone iPhone app for Clatter, the dice game. This folder holds only the app shell and its fonts; the game
is `../overcharm/dice` plus the files it shares (`../overcharm/shared`, `../overcharm/game`), copied in by
`ios/copy-web.sh` when the app builds. Workflows: `clatter-testflight.yml` and `clatter-setup.yml` at the repository root.

- Push after every commit, on `main`.
- Every push to `main` that changes the game or the app uploads a TestFlight build (once the app exists in App Store
  Connect). When a change ships, raise `MARKETING_VERSION` in `ios/project.yml` and add a matching entry on
  top of `NOTES` in `../overcharm/dice/ui.js` (the build fails if they differ).
- `ios/Clatter/Info.plist` holds the AdMob ids (Google's test ids until the user makes real ones; `GADApplicationIdentifier`
  and `ShopBannerAdUnitID`) and `AppStoreID`, the app's Apple ID, which turns on the Rate button in Settings.
- `overcharm/shared` and `overcharm/game` are also used by the blackjack and fruit versions, which are kept but not in any app.
- The weekly reminder (`ios/Clatter/Nudge.swift`) is a local notification that only comes if the app hasn't been opened in a week.
  iOS asks for permission the first time the app opens; the switch is in Settings.
- App Clip: `ios/ClatterClip` and `ios/clip.yml`, bundle ID `com.nicklitvin.clatter.Clip`. The first 3 rounds, no ads or purchases
  (`window.CLIP`, `CLIP_ROUNDS` in `../overcharm/shared/kit.js`). Its App ID is registered by hand once; then "Clatter: Apple setup" makes its profile
  (`scripts/clip.py`) and builds include it. Card image for App Store Connect: `scripts/clip-card.png`. Link, once the app is on the App Store: https://appclip.apple.com/id?p=com.nicklitvin.clatter.Clip
- Icon source: `icon.svg`.
- "Remove ads" is the non-consumable in-app purchase `com.nicklitvin.clatter.noads` (`ios/Clatter/NoAds.swift`). The
  "Clatter: Apple setup" workflow makes it in App Store Connect at $1.99 (`scripts/noads.py`). For the App Store it has to be
  added to an app version there by hand once.
