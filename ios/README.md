# Clash for iOS

A native SwiftUI app that runs the Clash web game full screen in a `WKWebView`.
The game files (`index.html`, `style.css`, `game.js`, `fonts/`, `icons/`) are copied
into the app bundle on every build, so the app works offline and always ships the
current version of the game.

What the native shell adds:

- Full screen: no status bar, the home indicator hides, and swipes near the screen
  edges go to the game first.
- Native haptics for clicks, building, explosions, wins and losses.
- Your save game, best score and settings are kept in iOS storage (`UserDefaults`),
  so they survive app restarts and updates.
- The game is served from `clash://game/…` (see `BundleSchemeHandler.swift`), which
  gives the page a stable origin for fonts and storage.

## Requirements

- Xcode 15 or later
- iOS 16 or later (iPhone and iPad)

## Build: option 1, XcodeGen (recommended)

```sh
brew install xcodegen
cd ios
xcodegen            # creates Clash.xcodeproj from project.yml
open Clash.xcodeproj
```

In Xcode, select the **Clash** target, open **Signing & Capabilities**, pick your
team, and change the bundle identifier from `com.example.clash` to your own. Then
choose a device or simulator and press Run.

## Build: option 2, a new Xcode project by hand

1. In Xcode, create a new **iOS App** project named `Clash` (Interface: SwiftUI,
   Language: Swift) and save it inside this `ios/` folder.
2. Delete the generated `ContentView.swift` and `ClashApp.swift`.
3. Drag everything in `ios/Clash/` into the project (check "Copy items if needed"
   off, and add them to the Clash target). Replace the generated asset catalog with
   `Clash/Assets.xcassets`.
4. In the target's **Build Settings**:
   - set **Info.plist File** to `Clash/Info.plist` and **Generate Info.plist File** to No
   - set **User Script Sandboxing** to No
   - set **iOS Deployment Target** to 16.0
5. In **Build Phases**, add a **Run Script** phase (after Copy Bundle Resources)
   with this script:

   ```sh
   bash "${PROJECT_DIR}/copy-web.sh"
   ```

6. Add the Google Mobile Ads package (**File > Add Package Dependencies**,
   `https://github.com/googleads/swift-package-manager-google-mobile-ads.git`, Up to Next Major 12.0.0)
   to the Clash target.
7. Pick your signing team and run.

## Automatic TestFlight builds (GitHub Actions)

`.github/workflows/testflight.yml` ships the app for you. Every push to `main` that changes
the game or the app generates the Xcode project with XcodeGen on a GitHub macOS runner,
signs it with the **Clash App Store CI** profile and the Apple Distribution certificate made
for CI, and uploads it to App Store Connect. It shows up in TestFlight a few minutes later.
The build number is the UTC date and time (e.g. `261208.1530`), so it always goes up. Run
**Actions > TestFlight > Run workflow** to upload again without a change.

The workflow never creates or changes certificates or profiles. Its setup (repository
secrets `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`, `DIST_CERT_P12`, `DIST_CERT_PASSWORD`)
is described at the top of the workflow file. Until they are set, runs stop without failing.

## Ads (AdMob)

The only ad in the app is a 320x100 banner on Orbit Hop's game-over screen. The game draws a
little TV at the top of that screen and the banner sits on its screen: it never covers the
game, is never full screen, and goes away as soon as you fly again or open a menu.

- `games/ads.js` tells the app where the TV screen is; `AdSlot` in `Clash/GameView.swift` puts
  a Google Mobile Ads `BannerView` exactly there.
- If no ad loads (offline, no fill, or ads turned off), the TV shows a "house ad" for one of the
  other games instead. On the web, it always shows the house ad unless an AdSense unit is set in
  `games/ads.js`.
- The AdMob app and banner unit are set in `Clash/Info.plist`:
  - `GADApplicationIdentifier`: the AdMob app ID (`ca-app-pub-...~...`)
  - `ClashBannerAdUnitID`: the banner ad unit ID (`ca-app-pub-.../...`); leave it empty to turn ads off
  - `SKAdNetworkItems`: the list from Google's iOS quick start guide (update it now and then)
- **Debug and TestFlight builds show Google's test banner** ("Test Ad"), because tapping your own live ads can get
  an AdMob account suspended. Only App Store installs use the real ad unit (`isTestBuild` in `GameView.swift`).
- Once the app is on the App Store, link its listing in AdMob (**Apps > Clash > App settings**) so Google can
  review it. Until then, ad serving is limited.
- Before release: in App Store Connect, update the app's privacy details for the Google Mobile Ads
  SDK. The app does not ask for tracking permission (App Tracking Transparency), so ads are not
  personalised with the IDFA. For users in the EEA and UK, Google requires a consent message:
  set one up under **Privacy & messaging** in AdMob.

## Analytics (Mixpanel)

`games/arcade.js` records game events with `Arcade.track()`. Events are saved on the device first and
sent in batches when there is a connection, so playing offline never breaks anything: the newest 400
events wait and go out later. Each event has an ID, so nothing is counted twice.

They go to the Mixpanel project whose token (public, not a secret) is in `TRACK.token` in `games/arcade.js`.
Mixpanel only accepts events from the last 5 days this way, so older offline events are lost. Events are sent with
`ip=0`, so Mixpanel does not work out a location from the player's IP address.

Every event carries an anonymous random player ID, the game and the platform (`ios` or `web`). Events:

- `game_open`: a game was opened
- `orbit_run_end`: score, planets, top_combo, biggest_skip, cause (what killed you), seconds, crystals,
  scoop_bonus, achievements_completed, new_best, skills (every skill's level), tree (skills learned), items_used, paint
- `orbit_skill_buy` (node, skill, level, cost), `orbit_skill_reset` (refunded, fee, tree), `orbit_paint_buy` (paint, cost)
- `orbit_achievement` (id, reward) when one is finished, `orbit_achievement_claim` (id, reward) when its crystals are claimed, `orbit_shop_open`, `orbit_achievements_open`, `orbit_guide_open`

In App Store Connect, the app's privacy details should list **Usage Data: Product Interaction** and
**Identifiers: Device ID**, used for analytics and not linked to the user or used for tracking.

## Files

```
project.yml                  XcodeGen spec
copy-web.sh                  build step that copies the web game into the app
Clash/ClashApp.swift         app entry point (full screen, dark)
Clash/GameView.swift         the WKWebView, haptics, navigation handling and the ad banner
Clash/BundleSchemeHandler.swift  serves the bundled game files at clash://game/
Clash/NativeStore.swift      keeps the game's localStorage in UserDefaults
Clash/Info.plist             app settings
Clash/Assets.xcassets        app icon and launch colour
```

## Debugging

Debug builds can be inspected from Safari on a Mac: enable **Develop** in Safari's
settings, then use **Develop → (your device) → Clash**.
