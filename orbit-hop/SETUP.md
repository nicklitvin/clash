# Orbit Hop: setup

> **For now this app lives in the `orbit-hop/` folder of the Clash repository** and its workflows are the
> Clash repository's **Orbit Hop: Apple setup** and **Orbit Hop: TestFlight**. They use the Clash repository's
> secrets, so step 1 is already done. It builds a separate TestFlight app (`com.nicklitvin.orbithop`) with only
> Orbit Hop in it. To move it to its own repository later, copy this folder to the new repository's root,
> move the two workflows into its `.github/workflows/` (paths without `orbit-hop/`), and do step 1 there.

Do the steps in order. Steps 1 to 4 get the app on TestFlight; 5 and 6 turn on analytics and ads; 7 publishes it.
Everything that can be automated already is; what is left are things Apple, Google and Mixpanel only
allow on their websites.

## 1. Repository secrets (2 minutes)

Settings > Secrets and variables > Actions > **New repository secret**, five times. They are the **same
values as in the Clash repository** (GitHub never shows a secret again, so take them from wherever you
kept the files):

| Secret | Value |
|---|---|
| `ASC_KEY_ID` | the App Store Connect API key's Key ID |
| `ASC_ISSUER_ID` | the Issuer ID shown above the key list |
| `ASC_KEY_P8` | the full text of the `AuthKey_XXXX.p8` file |
| `DIST_CERT_P12` | the Apple Distribution certificate + key (.p12), base64 (`base64 -i cert.p12 \| pbcopy`) |
| `DIST_CERT_PASSWORD` | the .p12 file's password |

Lost a file? A new API key: App Store Connect > Users and Access > Integrations > App Store Connect API >
**+** (role App Manager), download the .p8. A .p12: on the Mac that made the certificate, Keychain Access >
My Certificates > "Apple Distribution: …" > right click > Export.

## 2. Apple setup workflow (1 click)

Actions > **Orbit Hop: Apple setup** > Run workflow. It registers the bundle ID `com.nicklitvin.orbithop` and makes the
"Orbit Hop App Store CI" provisioning profile with your existing distribution certificate (it never creates
or changes certificates). Its summary says whether the App Store Connect app record exists yet.

## 3. The App Store Connect app record (1 minute)

https://appstoreconnect.apple.com/apps > **+** > **New App**:
- Platform: iOS
- Name: **Orbit Hop** (if the name is taken, try "Orbit Hop: Rocket Jump"; then put the same name in
  `fastlane/metadata/en-US/name.txt`)
- Primary language: English (U.S.)
- Bundle ID: **Orbit Hop - com.nicklitvin.orbithop**
- SKU: `orbithop`
- User access: Full Access

## 4. TestFlight

Actions > **Orbit Hop: TestFlight** > Run workflow (or push any change to the game). About 10 to 20 minutes later the build
is in App Store Connect > Orbit Hop > TestFlight. Add yourself to an internal testing group there once,
and every new build shows up in the TestFlight app on your phone.

If a run sits in "Queued" and then is cancelled, GitHub had no macOS machine free; press **Re-run jobs**.

## 5. Mixpanel analytics

1. https://mixpanel.com > sign up / log in > create a project called **Orbit Hop**.
2. Project settings > **Project token** (public, not a secret). If you chose EU data residency, note that too.
3. Paste the token into `game/arcade.js`: `const TRACK = { host: 'https://api.mixpanel.com', token: '...' };`
   (EU: host `https://api-eu.mixpanel.com`). Commit and push: the web version and the next TestFlight build send events.

Events are kept on the phone and sent in batches when there is a connection, so playing offline loses
nothing (events older than about 4 days are dropped, which is Mixpanel's limit). Every event has
`distinct_id` (an anonymous random ID), `platform` (`ios` or `web`), `app_version` and `test_build` (true on TestFlight: filter it out).

| Event | Properties |
|---|---|
| `game_open` | |
| `orbit_run_start` | run, best, paint, skills, wallet |
| `orbit_item_use` | item, left, planets, score |
| `orbit_run_end` | score, planets, top_combo, biggest_skip, cause, seconds, crystals, scoop_bonus, achievements_completed, new_best, skills, tree, items_used, paint |
| `orbit_skill_buy` | node, skill, level, cost |
| `orbit_skill_reset` | refunded, fee, wallet, tree |
| `orbit_paint_buy` / `orbit_paint_use` | paint, cost / paint (switched to one already owned) |
| `orbit_achievement` / `orbit_achievement_claim` | id, reward |
| `orbit_shop_open`, `orbit_achievements_open`, `orbit_guide_open`, `orbit_notes_open` | |
| `orbit_ad_loaded` | (an ad arrived for the game-over screen) |
| `setting` | name (volume, music, haptics), value |
| `orbit_continue_ad` | score, planets (tapped Continue) |
| `orbit_continue_ad_closed` | score (closed the ad early) |
| `orbit_continue` | score, planets, combo, seconds, continues (watched it and flew on) |

A continued run sends `orbit_run_end` at each death; `continues` says how many continues came before it.

## 6. Ads

**In the iOS app it is AdMob** (AdSense is only for websites). Same Google account for both.

1. https://admob.google.com > Apps > **Add app** > iOS > "Is the app listed on a supported app store?" **No**
   (link it to the store listing after step 7) > name Orbit Hop.
2. In that app, make two ad units (Ad units > **Add ad unit**):
   - **Banner**, name "Game over TV"
   - **Rewarded**, name "Continue": reward amount 1, reward item `continue`
3. Put the three IDs in `ios/OrbitHop/Info.plist`:
   - `GADApplicationIdentifier`: the app ID, `ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`
   - `OrbitBannerAdUnitID`: the banner unit ID, `ca-app-pub-XXXXXXXXXXXXXXXX/ZZZZZZZZZZ`
   - `OrbitRewardedAdUnitID`: the rewarded unit ID
   - and replace `SKAdNetworkItems` with the full list from Google's iOS quick start
     (developers.google.com/admob/ios/quick-start, "Update your Info.plist").
4. Privacy & messaging > **European regulations** > create a consent message for the app (Google requires it in the EEA and UK).
5. TestFlight and debug builds always show Google's "Test Ad" banners and test videos (`AdConsent.isTestBuild`), which is expected.

Steps 1 to 4 are done (the IDs are in Info.plist, the message is "Orbit Hop ad consent").

**The continue ad:** when a run ends, a green **Continue** button offers one more life per run for watching a
rewarded video. Only a video watched to the end counts; closing it early keeps the game over. The advertiser
sets the length (usually 15 to 30 seconds). To try the flow in a browser without real ads, open the game with
`?fakeads` at the end of the address (a pretend 5 second ad).

AdMob also asks for an `app-ads.txt` file on your developer website's **root domain**. A GitHub project
page (`nicklitvin.github.io/orbit-hop`) is not a root; the easy fix is a repository named
`nicklitvin.github.io` holding just that `app-ads.txt` file (AdMob shows its content), with Pages turned on.

**On the web (AdSense):** AdSense only approves sites on a domain you own, so it needs a custom domain for the
web version (Settings > Pages > Custom domain). Once approved: put your publisher ID (`ca-pub-…`) and a
320x100 display ad slot ID in `game/ads.js` (`ADSENSE`), and add an `ads.txt` file at the repository root (AdSense shows its
content; the Pages workflow publishes it). Until then the TV on the game-over screen shows a game tip.
The continue ad on the web needs **AdSense for games** (H5 games ads), which Google approves separately; until
then the web version has no Continue button.

## 7. Publish on the App Store

**Once, on the website** (App Store Connect > Orbit Hop), Apple only allows these by hand:
- **App Privacy** (published December 29, 2026, for Google's ads): Coarse Location, Device ID, Product Interaction,
  Advertising Data and Performance Data are linked to the user, Crash Data is not. All are used for Third-Party
  Advertising and Analytics, none for tracking. Privacy policy URL: `https://clash-teal-five.vercel.app/orbit-hop/privacy.html`.
- **Age Rating**: answer "None" to everything (no violence, gambling, user content, web browsing): 4+.
- **Pricing and Availability**: Free, every country except mainland China (it needs extra paperwork).
- **App Information** > Content Rights: "does not contain third-party content".
- On the 1.0 version page: **App Review Information** (your name, phone and email for Apple's reviewer;
  no sign-in needed), and select **Manually release** or **Automatically release**.

The privacy and support pages are served from https://clash-teal-five.vercel.app/orbit-hop/.

**Then, every release** (Actions > **Orbit Hop: App Store** > Run workflow > **submit**): it uploads the listing in
`fastlane/metadata` and the screenshots in `fastlane/screenshots`, picks the newest TestFlight build of the
version in `ios/project.yml`, and submits it for review. Apple usually answers within a day or two.

For an update later: `scripts/bump.sh 1.0.1`, write the "What's new" text in
`fastlane/metadata/en-US/release_notes.txt`, push (TestFlight build), then run Orbit Hop: App Store.
