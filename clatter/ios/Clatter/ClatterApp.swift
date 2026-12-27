import SwiftUI

/// Clatter for iOS: a native shell around the web game.
/// The game itself (overcharm/dice and the files it shares) is copied into the app bundle at build time
/// and runs offline inside a WKWebView.
@main
struct ClatterApp: App {
    init() {
        _ = Haptics.shared   // starts the haptic engine early
    }

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 20 / 255, green: 48 / 255, blue: 94 / 255)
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
