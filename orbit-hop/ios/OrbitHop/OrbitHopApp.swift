import SwiftUI
import AVFoundation

/// Orbit Hop for iOS: a native shell around the web game.
/// The game itself (index.html, game/, fonts, icons) is copied into the app bundle at build time
/// and runs offline inside a WKWebView.
@main
struct OrbitHopApp: App {
    init() {
        // The game's sound plays with the silent switch on too, and neither the haptic engine nor an ad may cut it off.
        try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)
        _ = Haptics.shared   // starts the haptic engine early
        // Ads start later, on the first game-over screen, after any consent question (see AdConsent in GameView.swift).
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
