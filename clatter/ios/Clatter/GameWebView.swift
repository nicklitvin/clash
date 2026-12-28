import UIKit
import WebKit

/// Loads the game only when the view is in a window at its real size. A page loaded before that starts with
/// a 1x pixel density and can stay blurry on a 3x screen.
final class GameWebView: WKWebView {
    private var started = false

    override func didMoveToWindow() {
        super.didMoveToWindow()
        startIfReady()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        startIfReady()
    }

    @objc private func cameBack() { evaluateJavaScript("window.Sfx && Sfx.wake()", completionHandler: nil) }

    private func startIfReady() {
        guard !started, window != nil, bounds.width > 0, bounds.height > 0 else { return }
        started = true
        // the sound can stay off after another app was in front, so the page is told when this one is back (game/sfx.js)
        NotificationCenter.default.addObserver(self, selector: #selector(cameBack), name: UIApplication.didBecomeActiveNotification, object: nil)
        load(URLRequest(url: BundleSchemeHandler.startURL))
    }
}
