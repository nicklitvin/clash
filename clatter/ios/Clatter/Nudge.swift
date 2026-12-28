import UIKit
import UserNotifications
import WebKit

/// A weekly reminder for when you haven't opened Clatter in a week. It's scheduled on the phone, with no server:
/// every time Clatter opens, the reminders waiting are pushed back a week, so they only come if you stay away.
@MainActor
enum Nudge {
    /// One a week for this many weeks, then Clatter stops asking until it's opened again.
    nonisolated private static let weeks = 8
    private static let key = "clatter.nudge"
    private static var center: UNUserNotificationCenter { .current() }

    private static let messages: [(title: String, body: String)] = [
        ("Got five minutes?", "The dice are ready for another run."),
        ("Feeling lucky?", "One good throw could beat your best."),
        ("Your charms miss you", "Come back for a quick run of Clatter."),
        ("Up for a challenge?", "Pick one from the main menu and change the whole run."),
    ]

    /// Turned off in Settings. On until then, though nothing shows before iOS has your permission.
    private static var wanted: Bool {
        get { UserDefaults.standard.object(forKey: key) as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: key) }
    }

    private static var ids: [String] { (0..<weeks).map { "nudge.\($0)" } }

    /// Clatter was opened: starts the week again.
    static func opened(now: Date = Date()) {
        center.removeDeliveredNotifications(withIdentifiers: ids)
        guard wanted else { return center.removePendingNotificationRequests(withIdentifiers: ids) }
        for (n, date) in dates(after: now, count: weeks).enumerated() {
            let content = UNMutableNotificationContent()
            content.title = messages[n % messages.count].title
            content.body = messages[n % messages.count].body
            content.sound = .default
            let when = Calendar.current.dateComponents([.year, .month, .day, .hour, .minute], from: date)
            // The same identifiers every time, so these replace the ones already waiting.
            center.add(UNNotificationRequest(identifier: ids[n], content: content,
                                             trigger: UNCalendarNotificationTrigger(dateMatching: when, repeats: false)))
        }
    }

    /// 7 PM on the first day that's a full week after `opened`, then the same time every week.
    static func dates(after opened: Date, count: Int, calendar: Calendar = .current) -> [Date] {
        guard let week = calendar.date(byAdding: .day, value: 7, to: opened),
              let first = calendar.nextDate(after: week, matching: DateComponents(hour: 19, minute: 0), matchingPolicy: .nextTime) else { return [] }
        return (0..<count).compactMap { calendar.date(byAdding: .day, value: 7 * $0, to: first) }
    }

    /// Reminders will show: they're wanted, and iOS allows them.
    static func isOn() async -> Bool {
        guard wanted else { return false }
        return await center.notificationSettings().authorizationStatus == .authorized
    }

    /// Asks for permission, the first time only.
    static func ask() async {
        guard wanted, await center.notificationSettings().authorizationStatus == .notDetermined else { return }
        let yes = (try? await center.requestAuthorization(options: [.alert, .sound])) ?? false
        Track.log("notifications_answer", ["allowed": yes])
        opened()
    }

    /// The switch in Settings. If notifications were refused before, only iOS Settings can allow them, so that opens.
    static func set(_ on: Bool) async {
        wanted = on
        if on {
            await ask()
            if await !isOn(), let url = URL(string: UIApplication.openNotificationSettingsURLString) { await UIApplication.shared.open(url) }
        }
        opened()
    }

    // MARK: The page (dice/app.js)

    private static weak var webView: WKWebView?

    /// "ask" when the page starts, "on" and "off" from the switch in Settings. Answers App._nudge(on).
    static func handle(_ op: String?, in page: WKWebView?) {
        webView = page
        Task {
            switch op {
            case "ask": await ask()
            case "on": await set(true)
            case "off": await set(false)
            default: break
            }
            tell()
        }
    }

    /// Tells the page whether reminders are on. Also after a visit to iOS Settings, which may have changed it.
    static func tell() {
        Task {
            let on = await isOn()
            _ = try? await webView?.evaluateJavaScript("window.App && App._nudge(\(on)); true")
        }
    }
}
