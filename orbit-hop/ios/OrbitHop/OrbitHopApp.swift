import SwiftUI
import GoogleMobileAds

/// Orbit Hop for iOS: a native shell around the web game.
/// The game itself (index.html, game/, fonts, icons) is copied into the app bundle at build time
/// and runs offline inside a WKWebView.
@main
struct OrbitHopApp: App {
    init() {
        _ = Haptics.shared   // starts the haptic engine early
        // Ads only show in a small slot on the game-over screen (see AdSlot in GameView.swift).
        MobileAds.shared.start(completionHandler: nil)
    }

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 7 / 255, green: 7 / 255, blue: 15 / 255)
                    .ignoresSafeArea()
                GameView()
                    .ignoresSafeArea()
            }
            .statusBarHidden(true)
            .persistentSystemOverlays(.hidden)   // hide the home indicator while playing
            .defersSystemGestures(on: .all)      // swipes near the screen edges go to the game first
            .preferredColorScheme(.dark)
        }
    }
}
