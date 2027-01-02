import SwiftUI
import UIKit
import WebKit
import GoogleMobileAds
import UserMessagingPlatform

/// Hosts the game in a full-screen WKWebView.
struct GameView: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        // Serve the bundled game files from orbithop://game/... so the page has a real origin.
        config.setURLSchemeHandler(BundleSchemeHandler(), forURLScheme: BundleSchemeHandler.scheme)
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        // Bridges from the page: native haptics, and a copy of localStorage kept in UserDefaults.
        let contentController = config.userContentController
        contentController.add(context.coordinator, name: "haptic")
        contentController.add(context.coordinator, name: "store")
        contentController.add(context.coordinator, name: "ads")   // the banner slot on the game-over TV (games/ads.js)
        contentController.addUserScript(WKUserScript(source: NativeStore.bootstrapScript(),
                                                     injectionTime: .atDocumentStart,
                                                     forMainFrameOnly: true))

        // The real screen scale, so the canvas never draws at 1x while the web view is still starting.
        contentController.addUserScript(WKUserScript(source: "window.NATIVE_SCALE = \(UIScreen.main.scale); window.NATIVE_TEST = \(AdConsent.isTestBuild);",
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
        private lazy var ads = AdSlot { [weak self] event in self?.notifyAds(event) }
        private lazy var rewarded = RewardedSlot { [weak self] event in self?.notifyAds(event) }

        private func notifyAds(_ event: String) {
            webView?.evaluateJavaScript("window.Ads && Ads._native('\(event)')", completionHandler: nil)
        }

        func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
            switch message.name {
            case "haptic":
                Haptics.shared.play(message: message.body)
            case "store":
                NativeStore.apply(message.body)
            case "ads":
                guard let webView else { break }
                switch (message.body as? [String: Any])?["op"] as? String {
                case "rewardLoad": AdConsent.shared.ready(webView) { [weak self] ok in
                    if ok { self?.rewarded.load() } else { self?.notifyAds("rewardFailed") }
                }
                case "rewardShow": rewarded.show(from: webView)
                case "choices": AdConsent.shared.change()
                default: ads.handle(message.body, in: webView)
                }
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

/// Asks for ad consent first where the law requires it (the EU, UK and Switzerland), with Google's own form, written in
/// AdMob under Privacy & messaging. Everywhere else no form comes up. No answer, no ads.
final class AdConsent {
    static let shared = AdConsent()
    private var allowed = false, asking = false
    private var waiting: [(Bool) -> Void] = []

    /// True for debug builds and TestFlight installs (their App Store receipt is a sandbox one). They show Google's
    /// own test ads, which are safe to look at and tap.
    static var isTestBuild: Bool {
        #if DEBUG
        return true
        #else
        return Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt"
        #endif
    }

    /// Calls back with true once ads may load. Call on the main thread.
    func ready(_ webView: WKWebView, _ done: @escaping (Bool) -> Void) {
        if allowed { done(true); return }
        waiting.append(done)
        guard !asking else { return }
        asking = true
        Task { @MainActor [weak webView] in
            let info = ConsentInformation.shared
            do {
                try await info.requestConsentInfoUpdate(with: RequestParameters())
                try await ConsentForm.loadAndPresentIfRequired(from: nil)
            } catch {
                print("Ad consent: \(error.localizedDescription)")
            }
            // Settings shows "Ad privacy choices" where the answer can be changed.
            _ = try? await webView?.evaluateJavaScript("window.AD_CHOICES = \(info.privacyOptionsRequirementStatus == .required); 0")
            self.asking = false
            // With no connection this is still the last visit's answer.
            if info.canRequestAds { self.begin() }
            let calls = self.waiting
            self.waiting = []
            calls.forEach { $0(self.allowed) }
        }
    }

    /// "Ad privacy choices" in Settings.
    func change() {
        Task { @MainActor in
            try? await ConsentForm.presentPrivacyOptionsForm(from: nil)
            if ConsentInformation.shared.canRequestAds { self.begin() } else { self.allowed = false }
        }
    }

    private func begin() {
        guard !allowed else { return }
        allowed = true
        // Ads that don't follow you around: that's what the privacy policy and the App Store privacy label say.
        MobileAds.shared.requestConfiguration.publisherPrivacyPersonalizationState = .disabled
        MobileAds.shared.audioVideoManager.isAudioSessionApplicationManaged = true   // see OrbitHopApp
        MobileAds.shared.start(completionHandler: nil)
    }
}

/// One AdMob banner (320x100) that the page places over a rectangle it draws, the game-over TV screen.
/// The page sends {op: "show", x, y, w, h} in CSS pixels (the same as points here) or {op: "hide"};
/// this answers with Ads._native("loaded") or Ads._native("failed"), and the page shows its own house ad on failure.
/// The ad unit comes from OrbitBannerAdUnitID in Info.plist; leave it empty to turn native ads off.
final class AdSlot: NSObject, BannerViewDelegate {
    private let notify: (String) -> Void
    private var banner: BannerView?
    private var wanted = false, loading = false, loaded = false
    private var lastLoad: Date?
    private let refresh: TimeInterval = 60   // load a fresh ad when the slot comes back after this long

    init(notify: @escaping (String) -> Void) { self.notify = notify }

    private var adUnitID: String {
        AdConsent.isTestBuild ? "ca-app-pub-3940256099942544/2435281174"
            : (Bundle.main.object(forInfoDictionaryKey: "OrbitBannerAdUnitID") as? String ?? "").trimmingCharacters(in: .whitespaces)
    }

    func handle(_ body: Any, in webView: WKWebView) {
        guard let msg = body as? [String: Any], let op = msg["op"] as? String else { return }
        if op == "hide" { hide(); return }
        guard op == "show" else { return }
        guard !adUnitID.isEmpty else { notify("failed"); return }
        wanted = true
        AdConsent.shared.ready(webView) { [weak self, weak webView] ok in
            // the player may have left the game-over screen while the question was up
            guard let self, let webView, self.wanted else { return }
            if ok { self.place(msg, in: webView) } else { self.notify("failed") }
        }
    }

    private func place(_ msg: [String: Any], in webView: WKWebView) {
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

/// One AdMob rewarded ad: "watch an ad to continue" on the game-over screen.
/// The page sends {op: "rewardLoad"} when it would like to offer a continue and {op: "rewardShow"} when the
/// player taps Continue. This answers with Ads._native(...): "rewardReady" once an ad is loaded, "rewardEarned"
/// when the player watched it to the end and closed it, "rewardSkipped" when they closed it early, and
/// "rewardFailed" when no ad could load or play. The ad unit comes from OrbitRewardedAdUnitID in Info.plist;
/// leave it empty to turn the continue offer off in the app.
final class RewardedSlot: NSObject, FullScreenContentDelegate {
    private let notify: (String) -> Void
    private var ad: RewardedAd?
    private var loading = false, earned = false

    init(notify: @escaping (String) -> Void) { self.notify = notify }

    private var adUnitID: String {
        AdConsent.isTestBuild ? "ca-app-pub-3940256099942544/1712485313"
            : (Bundle.main.object(forInfoDictionaryKey: "OrbitRewardedAdUnitID") as? String ?? "").trimmingCharacters(in: .whitespaces)
    }

    func load() {
        if ad != nil { notify("rewardReady"); return }
        guard !adUnitID.isEmpty else { notify("rewardFailed"); return }
        guard !loading else { return }
        loading = true
        let unit = adUnitID
        Task { @MainActor [weak self] in
            do {
                let loaded = try await RewardedAd.load(with: unit, request: Request())
                guard let self else { return }
                self.loading = false
                loaded.fullScreenContentDelegate = self
                self.ad = loaded
                self.notify("rewardReady")
            } catch {
                self?.loading = false
                self?.notify("rewardFailed")
            }
        }
    }

    func show(from webView: WKWebView) {
        guard let ad, let root = Self.topController(webView.window?.rootViewController) else {
            notify("rewardFailed"); load(); return
        }
        earned = false
        ad.present(from: root) { [weak self] in self?.earned = true }
    }

    func adDidDismissFullScreenContent(_ ad: FullScreenPresentingAd) {
        self.ad = nil
        notify(earned ? "rewardEarned" : "rewardSkipped")
        earned = false
    }

    func ad(_ ad: FullScreenPresentingAd, didFailToPresentFullScreenContentWithError error: Error) {
        self.ad = nil
        notify("rewardFailed")
    }

    private static func topController(_ base: UIViewController?) -> UIViewController? {
        var top = base
        while let presented = top?.presentedViewController { top = presented }
        return top
    }
}
