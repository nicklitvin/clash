import SwiftUI
import StoreKit
import UIKit
import WebKit

/// Clatter's App Clip: the first rounds of the game, opened from a link, a QR code or another app without installing
/// anything. No ads and no purchases. The page knows it is the clip from window.CLIP (overcharm/dice/app.js).
@main
struct ClipApp: App {
    init() { _ = Haptics.shared }

    var body: some Scene {
        WindowGroup {
            ZStack {
                Color(red: 20 / 255, green: 48 / 255, blue: 94 / 255).ignoresSafeArea()
                ClipView().ignoresSafeArea()
            }
            .statusBarHidden(true)
            .persistentSystemOverlays(.hidden)
            .defersSystemGestures(on: .all)
            .preferredColorScheme(.dark)
        }
    }
}

struct ClipView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: BundleSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let content = config.userContentController
        for name in ["haptic", "store", "clip"] { content.add(context.coordinator, name: name) }
        let script = NativeStore.bootstrapScript() + "\nwindow.NATIVE_SCALE = \(UIScreen.main.scale); window.CLIP = true;"
        content.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        let webView = GameWebView(frame: UIScreen.main.bounds, configuration: config)
        let background = UIColor(red: 20 / 255, green: 48 / 255, blue: 94 / 255, alpha: 1)
        webView.isOpaque = false
        webView.backgroundColor = background
        webView.scrollView.backgroundColor = background
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.bounces = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        webView.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView.allowsLinkPreview = false
        webView.navigationDelegate = context.coordinator
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            switch message.name {
            case "haptic": Haptics.shared.play(message: message.body)
            case "store": NativeStore.apply(message.body)
            case "clip":
                // Apple's own banner for installing the full app. It needs the app to be on the App Store.
                guard let scene = message.webView?.window?.windowScene else { return }
                SKOverlay(configuration: SKOverlay.AppClipConfiguration(position: .bottom)).present(in: scene)
            default: break
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            let scheme = navigationAction.request.url?.scheme
            decisionHandler(scheme == BundleSchemeHandler.scheme || scheme == "about" ? .allow : .cancel)
        }

        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.load(URLRequest(url: BundleSchemeHandler.startURL))
        }
    }
}
