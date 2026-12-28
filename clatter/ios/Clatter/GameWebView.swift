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

    private func startIfReady() {
        guard !started, window != nil, bounds.width > 0, bounds.height > 0 else { return }
        started = true
        load(URLRequest(url: BundleSchemeHandler.startURL))
    }
}
