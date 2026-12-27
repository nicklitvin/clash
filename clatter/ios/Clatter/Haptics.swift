import CoreHaptics
import UIKit

/// Vibration for game events, played on the iPhone's haptic engine (Core Haptics).
/// The page sends {name, force}: which moment it is, and how strong from 0 to 1 (game/sfx.js picks both).
/// If the haptic engine can't run, UIKit's simpler taps are used instead.
final class Haptics {
    static let shared = Haptics()

    private var engine: CHHapticEngine?
    private let heavy = UIImpactFeedbackGenerator(style: .heavy)
    private let medium = UIImpactFeedbackGenerator(style: .medium)

    private init() {
        guard CHHapticEngine.capabilitiesForHardware().supportsHaptics else { return }
        makeEngine()
        // warm the engine up whenever the game comes to the front, so the first tap isn't late
        NotificationCenter.default.addObserver(forName: UIApplication.didBecomeActiveNotification, object: nil, queue: .main) { [weak self] _ in
            self?.engine?.start(completionHandler: nil)
        }
    }

    private func makeEngine() {
        guard let engine = try? CHHapticEngine() else { self.engine = nil; return }
        engine.playsHapticsOnly = true          // never touches the game's sound
        engine.isAutoShutdownEnabled = true     // sleeps by itself when nothing plays
        engine.resetHandler = { [weak self] in
            DispatchQueue.main.async { try? self?.engine?.start() }
        }
        engine.start(completionHandler: nil)
        self.engine = engine
    }

    /// Handles a message from the page: {name, force}, or just a name.
    func play(message body: Any) {
        if let name = body as? String { play(name, force: 1); return }
        guard let msg = body as? [String: Any], let name = msg["name"] as? String else { return }
        play(name, force: Float((msg["force"] as? NSNumber)?.doubleValue ?? 1))
    }

    private func play(_ name: String, force: Float) {
        let events = Self.pattern(name, min(1, max(0.1, force)))
        if let engine {
            do {
                try engine.start()   // does nothing if it's already running
                let player = try engine.makePlayer(with: CHHapticPattern(events: events, parameters: []))
                try player.start(atTime: CHHapticTimeImmediate)
                return
            } catch {
                makeEngine()         // try a fresh engine next time, and use UIKit for this one
            }
        }
        let big = ["crash", "hit", "boost", "liftoff", "skip"].contains(name)
        (big ? heavy : medium).impactOccurred(intensity: big ? 1 : CGFloat(max(0.6, force)))
    }

    /// A single knock. Sharp (1) feels like a click, dull (0) like a thud.
    private static func knock(_ at: TimeInterval, _ strength: Float, _ sharp: Float) -> CHHapticEvent {
        CHHapticEvent(eventType: .hapticTransient,
                      parameters: [CHHapticEventParameter(parameterID: .hapticIntensity, value: strength),
                                   CHHapticEventParameter(parameterID: .hapticSharpness, value: sharp)],
                      relativeTime: at)
    }

    /// A held buzz that can swell in and fade out.
    private static func hum(_ at: TimeInterval, _ length: TimeInterval, _ strength: Float, _ sharp: Float,
                            attack: Float = 0, release: Float = 0.1) -> CHHapticEvent {
        CHHapticEvent(eventType: .hapticContinuous,
                      parameters: [CHHapticEventParameter(parameterID: .hapticIntensity, value: strength),
                                   CHHapticEventParameter(parameterID: .hapticSharpness, value: sharp),
                                   CHHapticEventParameter(parameterID: .attackTime, value: attack),
                                   CHHapticEventParameter(parameterID: .releaseTime, value: release)],
                      relativeTime: at, duration: length)
    }

    private static func pattern(_ name: String, _ f: Float) -> [CHHapticEvent] {
        switch name {
        case "tap":     return [knock(0, 0.65, 0.7)]
        case "soft":    return [knock(0, 0.5, 0.2), knock(0.12, 0.4, 0.1)]
        case "nope":    return [knock(0, 0.8, 0.5), knock(0.1, 0.8, 0.5)]
        case "launch":  return [knock(0, 1, 0.55), hum(0.01, 0.12, 0.55, 0.35, release: 0.08)]
        case "land":    return [knock(0, f, 0.35), hum(0, 0.05, f * 0.6, 0.15)]
        case "skip":    return [knock(0, f, 0.4), knock(0.09, f, 0.6), knock(0.17, f, 0.8), hum(0.17, 0.18, f * 0.6, 0.4, release: 0.15)]
        case "gem":     return [knock(0, 0.6, 0.95), knock(0.055, 0.75, 1)]
        case "power":   return [hum(0, 0.18, 0.7, 0.5, attack: 0.1), knock(0.18, 0.95, 0.6)]
        case "boost":   return [knock(0, 1, 0.5), hum(0, 0.45, 1, 0.4, release: 0.2)]
        case "rumble":  return [hum(0, 0.5, 0.6, 0.1, attack: 0.35)]
        case "liftoff": return [knock(0, 1, 0.3), hum(0, 0.7, 0.95, 0.2, release: 0.35)]
        case "hit":     return [knock(0, 1, 0.8), knock(0.06, 1, 0.3), hum(0.06, 0.25, 0.85, 0.2, release: 0.2)]
        case "crash":   return [knock(0, 1, 0.6), knock(0.05, 1, 0.2), hum(0.03, 0.55, 1, 0.1, release: 0.4), knock(0.2, 0.8, 0.1)]
        case "win":     return [knock(0, 0.7, 0.6), knock(0.09, 0.85, 0.7), knock(0.2, 1, 0.8)]
        default:        return [knock(0, 0.8, 0.5)]
        }
    }
}
