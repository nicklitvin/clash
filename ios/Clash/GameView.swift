import SwiftUI
import UIKit
import WebKit
import GoogleMobileAds

/// Hosts the game in a full-screen WKWebView.
struct GameView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        // Serve the bundled game files from clash://game/... so the page has a real origin.
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: BundleSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        // Bridges from the page: native haptics, and a copy of localStorage kept in UserDefaults.
        let contentController = config.userContentController
        contentController.add(context.coordinator, name: "haptic")
        contentController.add(context.coordinator, name: "store")
        contentController.add(context.coordinator, name: "ads")   // the banner slot on Orbit Hop's game-over TV (games/ads.js)
        contentController.addUserScript(WKUserScript(source: NativeStore.bootstrapScript(),
                                                     injectionTime: .atDocumentStart,
                                                     forMainFrameOnly: true))

        let webView = GameWebView(frame: UIScreen.main.bounds, configuration: config)
        let background = UIColor(red: 7 / 255, green: 7 / 255, blue: 15 / 255, alpha: 1)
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
        context.coordinator.webView = webView   // the page loads once the view is on screen (GameWebView)
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        weak var webView: WKWebView?
        private lazy var ads = AdSlot { [weak self] event in
            self?.webView?.evaluateJavaScript("window.Ads && Ads._native('\(event)')", completionHandler: nil)
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            switch message.name {
            case "haptic":
                Haptics.play(message.body as? String ?? "")
            case "store":
                NativeStore.apply(message.body)
            case "ads":
                if let webView { ads.handle(message.body, in: webView) }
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
            ads.hide()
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

/// One AdMob banner (320x100) that the page places over a rectangle it draws, such as Orbit Hop's TV screen.
/// The page sends {op: "show", x, y, w, h} in CSS pixels (the same as points here) or {op: "hide"};
/// this answers with Ads._native("loaded") or Ads._native("failed"), and the page shows its own house ad on failure.
/// The ad unit comes from ClashBannerAdUnitID in Info.plist; leave it empty to turn native ads off.
/// Debug and TestFlight builds show Google's test banner instead: tapping your own live ads can get an AdMob account suspended.
final class AdSlot: NSObject, BannerViewDelegate {
    private let notify: (String) -> Void
    private var banner: BannerView?
    private var wanted = false, loading = false, loaded = false
    private var lastLoad: Date?
    private let refresh: TimeInterval = 60   // load a fresh ad when the slot comes back after this long

    init(notify: @escaping (String) -> Void) { self.notify = notify }

    private static let testAdUnitID = "ca-app-pub-3940256099942544/2435281174"   // Google's public test banner

    /// True for debug builds and TestFlight installs (their App Store receipt is a sandbox one).
    private static var isTestBuild: Bool {
        #if DEBUG
        return true
        #else
        return Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
        #endif
    }

    private var adUnitID: String {
        let id = (Bundle.main.object(forInfoDictionaryKey: "ClashBannerAdUnitID") as? String ?? "").trimmingCharacters(in: .whitespaces)
        return id.isEmpty || !Self.isTestBuild ? id : Self.testAdUnitID
    }

    func handle(_ body: Any, in webView: WKWebView) {
        guard let msg = body as? [String: Any], let op = msg["op"] as? String else { return }
        if op == "hide" { hide(); return }
        guard op == "show" else { return }
        guard !adUnitID.isEmpty else { notify("failed"); return }
        let num = { (k: String) in CGFloat((msg[k] as? NSNumber)?.doubleValue ?? 0) }
        let banner = self.banner ?? makeBanner(in: webView)
        banner.frame = CGRect(x: num("x"), y: num("y"), width: 320, height: 100)
        banner.rootViewController = webView.window?.rootViewController
        wanted = true
        if !loading, lastLoad.map({ Date().timeIntervalSince($0) > refresh }) ?? true {
            loading = true; lastLoad = Date()
            banner.load(Request())
        }
        if loaded { banner.isHidden = false; notify("loaded") }
        else if !loading { notify("failed") }
    }

    func hide() {
        wanted = false
        banner?.isHidden = true
    }

    private func makeBanner(in webView: WKWebView) -> BannerView {
        let b = BannerView(adSize: AdSizeLargeBanner)
        b.adUnitID = adUnitID
        b.delegate = self
        b.isHidden = true
        b.layer.cornerRadius = 6
        b.clipsToBounds = true
        webView.addSubview(b)
        banner = b
        return b
    }

    func bannerViewDidReceiveAd(_ bannerView: BannerView) {
        loading = false; loaded = true
        bannerView.isHidden = !wanted
        if wanted { notify("loaded") }
    }

    func bannerView(_ bannerView: BannerView, didFailToReceiveAdWithError error: Error) {
        loading = false
        if !loaded { bannerView.isHidden = true; if wanted { notify("failed") } }
    }
}

/// Native haptics for game events (the page sends the sound effect's name).
enum Haptics {
    private static let light = UIImpactFeedbackGenerator(style: .light)
    private static let medium = UIImpactFeedbackGenerator(style: .medium)
    private static let selection = UISelectionFeedbackGenerator()
    private static let notification = UINotificationFeedbackGenerator()

    static func play(_ name: String) {
        switch name {
        case "click": selection.selectionChanged()
        case "build": light.impactOccurred()
        case "boom": medium.impactOccurred()
        case "nope": notification.notificationOccurred(.warning)
        case "win": notification.notificationOccurred(.success)
        case "lose": notification.notificationOccurred(.error)
        default: break
        }
    }
}
