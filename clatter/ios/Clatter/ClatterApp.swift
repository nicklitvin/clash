import SwiftUI
import AVFoundation
import GoogleMobileAds

/// Clatter for iOS: a native shell around the web game.
/// The game itself (overcharm/dice and the files it shares) is copied into the app bundle at build time
/// and runs offline inside a WKWebView.
@main
struct ClatterApp: App {
    @Environment(\.scenePhase) private var phase

    init() {
        // The game's sound plays with the silent switch on too, and neither the haptic engine nor an ad may cut it off.
        try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)
        MobileAds.shared.audioVideoManager.isAudioSessionApplicationManaged = true
        _ = Haptics.shared   // starts the haptic engine early
        // Ads only show in one small slot in the shop (see AdSlot in GameView.swift).
        if !NoAds.remembered { MobileAds.shared.start(completionHandler: nil) }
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
        .onChange(of: phase) { now in
            if now == .active { Nudge.opened(); Nudge.tell() }
        }
    }
}
