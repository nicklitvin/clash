import Foundation
import StoreKit
import WebKit

/// The one-time "Remove ads" purchase. Its price is set in App Store Connect, and the App Store keeps
/// track of who owns it, so it comes back on a new phone (or with Restore purchase).
/// The page sends "state", "buy" or "restore"; this answers App._noAds(owned, price) and App._said(text).
@MainActor
final class NoAds {
    static let shared = NoAds()

    /// The in-app purchase's product ID in App Store Connect (a non-consumable).
    private let productID = "com.nicklitvin.clatter.noads"
    nonisolated private static let key = "clatter.noads"

    /// Ads are gone. Remembered between launches, so none flash up before the App Store answers.
    nonisolated static var remembered: Bool { UserDefaults.standard.bool(forKey: key) }

    private weak var webView: WKWebView?
    private var product: Product?
    /// Apple's payment screen is on its way or up, so another tap doesn't ask for a second one.
    private var buying = false
    private var updates: Task<Void, Never>?

    func handle(_ op: String?, in webView: WKWebView?) {
        self.webView = webView
        switch op {
        case "state": Task { await start() }
        case "buy": Task { await buy() }
        case "restore": Task { await restore() }
        default: break
        }
    }

    private func start() async {
        if updates == nil {
            // Purchases finished elsewhere: approved by a parent, made on another device, or refunded.
            updates = Task {
                for await result in Transaction.updates {
                    if case .verified(let t) = result { await t.finish() }
                    await self.check()
                }
            }
        }
        await check()
        await load()
    }

    private func buy() async {
        guard !buying else { return }
        buying = true
        defer { buying = false }
        await load()
        guard let product else { say("The App Store can’t be reached right now"); return }
        do {
            switch try await product.purchase() {
            case .success(.verified(let t)):
                await t.finish()
                Track.log("remove_ads", ["result": "bought", "price": product.displayPrice])
                set(true)
                say("Ads removed. Thank you!")
            case .success(.unverified):
                say("The App Store couldn’t confirm that purchase")
            case .pending:
                Track.log("remove_ads", ["result": "pending"])
                say("Ads go away once the purchase is approved")
            case .userCancelled:
                Track.log("remove_ads", ["result": "cancelled"])
            @unknown default:
                break
            }
        } catch {
            Track.log("remove_ads", ["result": "failed"])
            say("The purchase didn’t go through")
        }
    }

    private func restore() async {
        try? await AppStore.sync()
        await check()
        Track.log("remove_ads", ["result": Self.remembered ? "restored" : "nothing to restore"])
        say(Self.remembered ? "Ads removed. Welcome back!" : "No purchase found for this Apple account")
    }

    private func load() async {
        guard product == nil else { return }
        product = try? await Product.products(for: [productID]).first
        tell()
    }

    private func check() async {
        var has = false
        for await result in Transaction.currentEntitlements {
            if case .verified(let t) = result, t.productID == productID, t.revocationDate == nil { has = true }
        }
        set(has)
    }

    private func set(_ has: Bool) {
        UserDefaults.standard.set(has, forKey: Self.key)
        tell()
    }

    private func tell() { call("_noAds", [Self.remembered, product?.displayPrice ?? ""]) }
    private func say(_ text: String) { call("_said", [text]) }

    private func call(_ name: String, _ args: [Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: args), let json = String(data: data, encoding: .utf8) else { return }
        webView?.evaluateJavaScript("window.App && App.\(name)(...\(json))", completionHandler: nil)
    }
}
