# Orbit Hop

A one-tap space arcade game: your rocket circles a planet, tap to launch, and land on the next one before
your air runs out. Plain HTML, CSS and JavaScript on a canvas, no build step.

- **Play on the web:** https://nicklitvin.github.io/orbit-hop/ (after GitHub Pages is turned on, see SETUP.md)
- **iOS app:** a small SwiftUI shell in `ios/` that runs the same game offline in a WKWebView, with haptics,
  saved progress and an AdMob banner on the game-over TV.

```
index.html             the page
game/orbit.js          the game
game/arcade.js         settings, sound, vibration, analytics (Mixpanel), toasts, bottom sheets
game/ads.js            the banner slot on the game-over TV (AdMob in the app, AdSense on the web)
game/*.css             styles
ios/                   the iOS app (XcodeGen: project.yml)
fastlane/              the App Store listing and screenshots
scripts/asc.py         App Store Connect API helper used by the workflows
scripts/bump.sh        sets the version everywhere
privacy.html           the privacy policy the App Store listing links to
```

Run it locally: `python3 -m http.server` and open http://localhost:8000.

Setup, TestFlight, ads, analytics and publishing: see **[SETUP.md](SETUP.md)**.
