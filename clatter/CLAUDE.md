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
- App Store: the listing lives in `listing/` (texts, screenshots, age rating, notes for review) and `fastlane/`. Pushing a change to it
  on `main` updates the draft; only "Clatter: App Store" > submit, run by hand, sends it to Apple. Never submit unless the user says so.
  It is in 21 languages and regions (the app itself is in English, and the descriptions say so). A new feature line goes in all of them. Screenshots come from
  the real game, with captions from `listing/captions/`: `node clatter/listing/shoot.mjs FONTS` (see its top). `privacy.html` and `support.html` are served from
  https://clash-teal-five.vercel.app/clatter/; keep the privacy page true when what the app collects changes.
- Ads: TestFlight and debug builds always show Google's test ads (`AdSlot.isTestBuild`). In the EU, UK and Switzerland Google's consent form comes first.

## Usage events (Mixpanel)
Sent by `ios/Clatter/Track.swift` with the project token `MixpanelToken` in `Info.plist` (empty: nothing is sent). Every event has `app_version`,
`test_build` (true on TestFlight: filter it out) and `ads_removed`. `charms`, `hands` and `passed_on` are lists, so Mixpanel can break down by each item.

| Event | Properties |
|---|---|
| `app_open`, `app_close` | `seconds` |
| `run_start`, `run_continue` | `mode`, `run_number`, `best_round`, `wins` / `round`, `mode` |
| `round_end` | `round`, `result` (won, lost, saved), `score`, `target`, `percent_of_target`, `house_rule`, `throws`, `throws_left`, `rerolls_left`, `best_throw`, `hands`, `charms`, `charm_count`, `coins`, `mode` |
| `run_end`, `run_won` | `result` (lost, gave up, replaced, won then lost), `round`, `best_throw`, `throws`, `top_hand`, `charms`, `charm_count`, `dice`, `coins`, `minutes`, `mode` |
| `shop_buy` | `kind` (charm, hand level, wheel, upgrade), `item`, `rarity`, `price`, `round`, `coins_left` |
| `shop_leave` | `round`, `coins`, `bought`, `passed_on`, `restocks`, `ad` |
| `shop_restock`, `charm_sell`, `wheel_prize`, `charm_unlocked` | `price` / `charm` / `prize` |
| `screen`, `setting` | `name`, `value` |
| `ad_loaded`, `ad_seen`, `ad_tap`, `remove_ads_tap`, `remove_ads` | `from` / `result`, `price` |
| `notifications_answer`, `review_asked`, `rate_tap` | `allowed` |
