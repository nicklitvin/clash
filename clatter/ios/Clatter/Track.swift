import UIKit

/// How Clatter gets played, sent to Mixpanel: runs, rounds, charms and the shop. The events are listed in clatter/CLAUDE.md;
/// most come from the page (App.track in overcharm/dice/app.js). No SDK and no account: a random ID per install.
/// Events wait on the device until there's a connection.
enum Track {
    /// Clatter's Mixpanel project token (public: it can only add events). Empty: nothing is kept or sent.
    private static let token = (Bundle.main.object(forInfoDictionaryKey: "MixpanelToken") as? String ?? "").trimmingCharacters(in: .whitespaces)
    private static let url = URL(string: "https://api.mixpanel.com/track?ip=0")!  // ip=0: no location from the IP address
    private static let most = 400
    private static let oldest = 4.5 * 86400.0  // Mixpanel turns away events older than 5 days

    // Everything below is only touched on this queue.
    private static let line = DispatchQueue(label: "clatter.track", qos: .utility)
    private static var waiting: [[String: Any]] = load()
    private static var sending = false
    private static var flushSoon = false

    /// A random ID for this install, tied to nothing else.
    private static let person: String = {
        let key = "clatter.track.id"
        if let id = UserDefaults.standard.string(forKey: key) { return id }
        let id = UUID().uuidString
        UserDefaults.standard.set(id, forKey: key)
        return id
    }()

    static func log(_ event: String, _ properties: [String: Any] = [:]) {
        guard !token.isEmpty else { return }
        let now = Date()
        line.async {
            var p = properties
            p["token"] = token
            p["distinct_id"] = person
            p["time"] = Int(now.timeIntervalSince1970 * 1000)
            p["$insert_id"] = UUID().uuidString
            p["platform"] = "ios"
            p["app_version"] = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? ""
            p["test_build"] = AdSlot.isTestBuild
            p["ads_removed"] = NoAds.remembered
            waiting.append(["event": event, "properties": p])
            if waiting.count > most { waiting.removeFirst(waiting.count - most) }
            guard !flushSoon else { return }
            flushSoon = true
            line.asyncAfter(deadline: .now() + 5) { flushSoon = false; flush() }
        }
    }

    /// From the page: { event, props }.
    static func handle(_ body: Any) {
        guard let msg = body as? [String: Any], let event = msg["event"] as? String else { return }
        log(event, msg["props"] as? [String: Any] ?? [:])
    }

    // MARK: Visits

    private static var opened: Date?

    /// The app came to the front.
    static func open() {
        line.async {
            guard opened == nil else { return }
            opened = Date()
            log("app_open")
        }
    }

    @MainActor private static var extraTime = UIBackgroundTaskIdentifier.invalid

    @MainActor private static func endExtraTime() {
        guard extraTime != .invalid else { return }
        UIApplication.shared.endBackgroundTask(extraTime)
        extraTime = .invalid
    }

    /// The app went to the background: sends what's waiting, with a little extra time to do it.
    @MainActor static func close() {
        endExtraTime()
        extraTime = UIApplication.shared.beginBackgroundTask { Task { @MainActor in endExtraTime() } }
        line.async {
            guard let since = opened else { return }
            opened = nil
            log("app_close", ["seconds": Int(Date().timeIntervalSince(since))])
            line.async { save(); flush() }
        }
        Task { @MainActor in
            try? await Task.sleep(nanoseconds: 8_000_000_000)
            endExtraTime()
        }
    }

    // MARK: Sending

    private static func flush() {
        let cutoff = Int((Date().timeIntervalSince1970 - oldest) * 1000)
        waiting.removeAll { stamp($0) < cutoff }
        guard !sending, !waiting.isEmpty else { return }
        let batch = Array(waiting.prefix(50))
        guard let body = try? JSONSerialization.data(withJSONObject: batch) else { waiting = []; return }
        sending = true
        var request = URLRequest(url: url)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = body
        URLSession.shared.dataTask(with: request) { _, response, _ in
            let ok = (response as? HTTPURLResponse)?.statusCode == 200
            line.async {
                sending = false
                guard ok else { return save() }
                let sent = Set(batch.map(id))
                waiting.removeAll { sent.contains(id($0)) }
                save()
                if !waiting.isEmpty { flush() }
            }
        }.resume()
    }

    private static func id(_ e: [String: Any]) -> String { (e["properties"] as? [String: Any])?["$insert_id"] as? String ?? "" }
    private static func stamp(_ e: [String: Any]) -> Int { (e["properties"] as? [String: Any])?["time"] as? Int ?? 0 }

    private static var file: URL {
        let dir = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir.appendingPathComponent("clatter-events.json")
    }

    private static func load() -> [[String: Any]] {
        guard let raw = try? Data(contentsOf: file) else { return [] }
        return (try? JSONSerialization.jsonObject(with: raw)) as? [[String: Any]] ?? []
    }

    private static func save() {
        guard let raw = try? JSONSerialization.data(withJSONObject: waiting) else { return }
        try? raw.write(to: file, options: .atomic)
    }
}
