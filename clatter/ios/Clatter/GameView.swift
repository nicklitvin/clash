import SwiftUI
import UIKit
import WebKit

/// Hosts the game in a full-screen WKWebView.
struct GameView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        // Serve the bundled game files from clatter://game/... so the page has a real origin.
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: BundleSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        // Bridges from the page: native haptics, and a copy of localStorage kept in UserDefaults.
        let contentController = config.userContentController
        contentController.add(context.coordinator, name: "haptic")
        contentController.add(context.coordinator, name: "store")
        contentController.addUserScript(WKUserScript(source: NativeStore.bootstrapScript(),
                                                     injectionTime: .atDocumentStart,
                                                     forMainFrameOnly: true))

        // The real screen scale, so the canvas never draws at 1x while the web view is still starting.
        contentController.addUserScript(WKUserScript(source: "window.NATIVE_SCALE = \(UIScreen.main.scale);",
                                                     injectionTime: .atDocumentStart,
                                                     forMainFrameOnly: true))

        let webView = GameWebView(frame: UIScreen.main.bounds, configuration: config)
        let background = UIColor(red: 20 / 255, green: 48 / 255, blue: 94 / 255, alpha: 1)
        webView.isOpaque = false
        webView.backgroundColor = background
        webView.scrollView.backgroundColor = background
        // The game handles every touch itself: no page scrolling, bouncing or pinch-zooming.
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.allowsLinkPreview = false
        webView.allowsBackForwardNavigationGestures = false
        webView.navigationDelegate = context.coordinator
        #if DEBUG
        if #available(iOS 16.4, *) { webView.isInspectable = true }   // debug with Safari's Web Inspector
        #endif
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            switch message.name {
            case "haptic":
                Haptics.shared.play(message: message.body)
            case "store":
                NativeStore.apply(message.body)
            default:
                break
            }
        }

        // Keep navigation inside the game; open anything else in Safari.
        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else { decisionHandler(.cancel); return }
            if url.scheme == BundleSchemeHandler.scheme || url.scheme == "about" {
                decisionHandler(.allow)
            } else {
                UIApplication.shared.open(url)
                decisionHandler(.cancel)
            }
        }

        // If iOS kills the web content process (memory pressure), start the game again.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.load(URLRequest(url: BundleSchemeHandler.startURL))
        }
    }
}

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
