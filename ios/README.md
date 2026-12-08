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

6. Pick your signing team and run.

## Automatic App Store builds (Capawesome Cloud + GitHub Actions)

`.github/workflows/ios-release.yml` ships the app for you. Every push to `main` that
changes the game or the app does this:

1. **GitHub (macOS runner, free for public repos):** generates the Xcode project from
   `ci.yml` (which is `project.yml` plus App Store signing) and checks that it compiles.
2. If the version in `project.yml` (`MARKETING_VERSION`) has not been uploaded yet, it
   pushes the generated project to the `ios-build` branch.
3. **Capawesome Cloud:** builds that commit, signs it with your certificate and uploads it
   to App Store Connect. The release notes are taken from the version's patch notes in
   `game.js`. Then `main` is tagged `ios-v<version>` so the same version isn't uploaded twice.

So shipping is just a version bump. Pushes that don't change the version only run the
compile check. To upload again, run **Actions > iOS release > Run workflow** and tick
**force**. The build number (`CFBundleVersion`) is the workflow's run number, so it always
goes up.

Why the extra step: Capawesome's build machines don't include XcodeGen, and its build
settings have no way to run a script before the build. The generated `.xcodeproj` is
committed only to `ios-build`, and `main` stays clean.

### One-time setup

**Apple** ([developer.apple.com](https://developer.apple.com) and
[App Store Connect](https://appstoreconnect.apple.com)):

1. Register an App ID with your bundle identifier (for example `com.yourname.clash`) and
   create the app in App Store Connect with that bundle ID.
2. Create an **Apple Distribution** certificate and export it as a `.p12` with a password.
3. Create an **App Store** provisioning profile for the bundle ID and that certificate, and
   download the `.mobileprovision`. Remember the profile's **name**.
4. In App Store Connect, go to **Users and Access > Integrations > App Store Connect API**.
   Create a team key with **App Manager** access. Note the Issuer ID and Key ID, and download
   the `.p8` (you can only download it once).

**Capawesome Cloud** ([console.cloud.capawesome.io](https://console.cloud.capawesome.io)):

1. Create an app of type **iOS** and connect this GitHub repository to it. Copy the
   **app ID**.
2. **Certificates:** add an iOS certificate named `App Store` with the `.p12`, its password
   and the provisioning profile.
3. **Destinations:** add an iOS **App Store Connect** destination named `App Store Connect`.
   Use **API Key** authentication (needed for release notes) with the `.p8`, Key ID,
   Issuer ID and your Team ID. By default builds land in TestFlight. To send each one
   straight to App Review, turn on submit for review and pick a release type in the
   destination.
4. **Account settings > Tokens:** create an API token.

**GitHub** (repository **Settings > Secrets and variables > Actions**):

| Kind | Name | Value |
|---|---|---|
| Secret | `CAPAWESOME_TOKEN` | the Capawesome API token |
| Variable | `CAPAWESOME_APP_ID` | the Capawesome app ID |
| Variable | `IOS_BUNDLE_ID` | your bundle ID, e.g. `com.yourname.clash` |
| Variable | `APPLE_TEAM_ID` | your 10-character team ID |
| Variable | `IOS_PROFILE_NAME` | the provisioning profile's name |
| Variable (optional) | `CAPAWESOME_CERTIFICATE` | if your certificate isn't named `App Store` |
| Variable (optional) | `CAPAWESOME_DESTINATION` | if your destination isn't named `App Store Connect` |
| Variable (optional) | `BUILD_NUMBER_OFFSET` | added to the build number, if you uploaded higher ones by hand |
| Variable (optional) | `MACOS_RUNNER` | the GitHub macOS runner for the project step (default `macos-15-intel`) |

Until `CAPAWESOME_TOKEN` is set, the workflow only checks that the app compiles.

Costs: Capawesome's Standard plan includes 200 build minutes a month (about 40 builds),
and extra minutes are billed. Each version bump uses one build.

## Files

```
project.yml                  XcodeGen spec
ci.yml                       XcodeGen spec for release builds (project.yml + App Store signing)
copy-web.sh                  build step that copies the web game into the app
Clash/ClashApp.swift         app entry point (full screen, dark)
Clash/GameView.swift         the WKWebView, haptics and navigation handling
Clash/BundleSchemeHandler.swift  serves the bundled game files at clash://game/
Clash/NativeStore.swift      keeps the game's localStorage in UserDefaults
Clash/Info.plist             app settings
Clash/Assets.xcassets        app icon and launch colour
```

## Debugging

Debug builds can be inspected from Safari on a Mac: enable **Develop** in Safari's
settings, then use **Develop → (your device) → Clash**.
