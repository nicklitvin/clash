import SwiftUI
import UIKit
import WebKit
import StoreKit
import GoogleMobileAds
import UserMessagingPlatform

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
        contentController.add(context.coordinator, name: "ads")      // the banner in the shop (dice/app.js)
        contentController.add(context.coordinator, name: "noads")    // the "Remove ads" purchase (NoAds.swift)
        contentController.add(context.coordinator, name: "review")   // App Store reviews
        contentController.add(context.coordinator, name: "nudge")    // the weekly reminder (Nudge.swift)
        contentController.add(context.coordinator, name: "track")    // usage counts (Track.swift)
        contentController.addUserScript(WKUserScript(source: NativeStore.bootstrapScript(),
                                                     injectionTime: .atDocumentStart,
                                                     forMainFrameOnly: true))

        // The real screen scale, so the canvas never draws at 1x while the web view is still starting.
        contentController.addUserScript(WKUserScript(source: "window.NATIVE_SCALE = \(UIScreen.main.scale); window.APP_STORE_ID = \"\(Reviews.appStoreID)\"; window.NO_ADS = \(NoAds.remembered);",
                                                     injectionTime: .atDocumentStart,
                                                     forMainFrameOnly: true))

        #if DEBUG
        SoundCheck.listen(contentController)
        #endif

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
        SoundCheck.start(webView)
        if #available(iOS 16.4, *) { webView.isInspectable = true }   // debug with Safari's Web Inspector
        #endif
        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
        private let ads = AdSlot()

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            switch message.name {
            case "haptic":
                Haptics.shared.play(message: message.body)
            case "store":
                NativeStore.apply(message.body)
            case "ads":
                if let webView = message.webView { ads.handle(message.body, in: webView) }
            case "noads":
                let op = message.body as? String, webView = message.webView
                Task { @MainActor in NoAds.shared.handle(op, in: webView) }
            case "nudge":
                let op = message.body as? String, webView = message.webView
                Task { @MainActor in Nudge.handle(op, in: webView) }
            case "track":
                Track.handle(message.body)
            case "review":
                Reviews.handle(message.body, in: message.webView?.window?.windowScene)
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

/// App Store reviews. "ask" shows Apple's own rating prompt (Apple decides if and how often it appears, and it never
/// does in TestFlight). "rate" opens the app's review page, for the button in Settings.
/// AppStoreID in Info.plist is the app's Apple ID, a number from App Store Connect. While it is empty the button is hidden.
enum Reviews {
    static var appStoreID: String {
        (Bundle.main.object(forInfoDictionaryKey: "AppStoreID") as? String ?? "").filter(\.isNumber)
    }

    static func handle(_ body: Any, in scene: UIWindowScene?) {
        if body as? String == "rate" {
            guard !appStoreID.isEmpty, let url = URL(string: "https://apps.apple.com/app/id\(appStoreID)?action=write-review") else { return }
            UIApplication.shared.open(url)
        } else if let scene {
            Task { @MainActor in AppStore.requestReview(in: scene) }
        }
    }
}

/// One AdMob banner (320x50) that the page places over a gap in the shop.
/// The page sends {op: "load"}, {op: "show", x, y} in CSS pixels (the same as points here) or {op: "hide"}; this answers
/// App._ad("loaded") or App._ad("failed"). The shop only leaves a gap once an ad has loaded.
/// The ad unit comes from ShopBannerAdUnitID in Info.plist; leave it empty to turn ads off.
final class AdSlot: NSObject, BannerViewDelegate {
    private weak var webView: WKWebView?
    private var banner: BannerView?
    private var wanted = false, loading = false, loaded = false
    private var lastLoad = Date.distantPast
    private let refresh: TimeInterval = 60   // fetch a new ad after a visit to the shop, at most this often

    /// Google's own test ads, which are safe to look at and tap: for debug builds and TestFlight.
    private static let testUnit = "ca-app-pub-3940256099942544/2934735716"

    /// True for debug builds and TestFlight installs (their App Store receipt is a sandbox one).
    static var isTestBuild: Bool {
        #if DEBUG
        return true
        #else
        return Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
        #endif
    }

    private var adUnitID: String {
        Self.isTestBuild ? Self.testUnit : (Bundle.main.object(forInfoDictionaryKey: "ShopBannerAdUnitID") as? String ?? "").trimmingCharacters(in: .whitespaces)
    }

    func handle(_ body: Any, in webView: WKWebView) {
        guard let msg = body as? [String: Any], let op = msg["op"] as? String, !adUnitID.isEmpty else { return }
        if NoAds.remembered { hide(); return }
        self.webView = webView
        switch op {
        case "load":
            start()
            if loaded { notify("loaded") }   // the page may have restarted
        case "show":
            guard loaded, let banner else { return }
            let num = { (k: String) in CGFloat((msg[k] as? NSNumber)?.doubleValue ?? 0) }
            banner.frame = CGRect(x: num("x"), y: num("y"), width: 320, height: 50)
            wanted = true
            banner.isHidden = false
        case "hide":
            hide()
            load()
        case "choices":
            Task { @MainActor in
                try? await ConsentForm.presentPrivacyOptionsForm(from: nil)
                if ConsentInformation.shared.canRequestAds { self.begin() }
            }
        default:
            break
        }
    }

    func hide() {
        wanted = false
        banner?.isHidden = true
    }

    private var asking = false, allowed = false

    /// Asks first where the law requires it (the EU, UK and Switzerland), with Google's own form, written in AdMob under
    /// Privacy & messaging. Everywhere else no form comes up. No answer, no ads.
    private func start() {
        if allowed { load(); return }
        // Google's sample app ID has no form, so there is nothing to ask before Clatter has its own.
        let app = Bundle.main.object(forInfoDictionaryKey: "GADApplicationIdentifier") as? String ?? ""
        if app.contains("3940256099942544") { begin(); return }
        guard !asking else { return }
        asking = true
        Task { @MainActor in
            defer { asking = false }
            let info = ConsentInformation.shared
            do {
                try await info.requestConsentInfoUpdate(with: RequestParameters())
                try await ConsentForm.loadAndPresentIfRequired(from: nil)
            } catch {
                print("Ad consent: \(error.localizedDescription)")
            }
            webView?.evaluateJavaScript("window.App && App._choices(\(info.privacyOptionsRequirementStatus == .required))", completionHandler: nil)
            // With no connection this is still the last visit's answer.
            if info.canRequestAds { begin() }
        }
    }

    private func begin() {
        if !allowed {
            allowed = true
            // Ads that don't follow you around: that's what the privacy policy and the App Store privacy label say.
            MobileAds.shared.requestConfiguration.publisherPrivacyPersonalizationState = .disabled
            MobileAds.shared.start(completionHandler: nil)
        }
        load()
    }

    private func load() {
        guard allowed, let webView, !loading, Date().timeIntervalSince(lastLoad) > refresh else { return }
        let banner = self.banner ?? makeBanner(in: webView)
        banner.rootViewController = webView.window?.rootViewController
        loading = true
        lastLoad = Date()
        banner.load(Request())
    }

    private func makeBanner(in webView: WKWebView) -> BannerView {
        let b = BannerView(adSize: AdSizeBanner)
        b.adUnitID = adUnitID
        b.delegate = self
        b.isHidden = true
        b.layer.cornerRadius = 8   // like its place on the page (.ad in kit.css)
        b.clipsToBounds = true
        webView.addSubview(b)
        banner = b
        return b
    }

    private func notify(_ event: String) {
        webView?.evaluateJavaScript("window.App && App._ad('\(event)')", completionHandler: nil)
    }

    func bannerViewDidReceiveAd(_ bannerView: BannerView) {
        loading = false
        loaded = true
        bannerView.isHidden = !wanted
        Track.log("ad_loaded")
        notify("loaded")
    }

    func bannerView(_ bannerView: BannerView, didFailToReceiveAdWithError error: Error) {
        loading = false
        if !loaded { notify("failed") }   // an older ad is still fine to show
    }

    func bannerViewDidRecordClick(_ bannerView: BannerView) { Track.log("ad_tap") }
    func bannerViewDidRecordImpression(_ bannerView: BannerView) { Track.log("ad_seen") }
}
