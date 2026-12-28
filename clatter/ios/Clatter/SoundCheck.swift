#if DEBUG
import WebKit

/// Listens to what the game sends to the speaker, for .github/workflows/clatter-sound-check.yml. Debug builds started
/// with -soundCheck only. Writes a line a second to Documents/sound.txt.
@MainActor
enum SoundCheck {
    private static var isOn: Bool { ProcessInfo.processInfo.arguments.contains("-soundCheck") }

    /// Puts a meter next to everything that goes to an audio context's output.
    static func listen(_ content: WKUserContentController) {
        guard isOn else { return }
        content.addUserScript(WKUserScript(source: """
        (() => { const connect = AudioNode.prototype.connect; window.meters = [];
          AudioNode.prototype.connect = function (to, ...rest) {
            if (to === this.context.destination && !(this.context instanceof OfflineAudioContext)) { const m = this.context.createAnalyser(); m.fftSize = 32768; connect.call(this, m); meters.push(m); }
            return connect.call(this, to, ...rest); };
          window.heard = () => { const out = meters.slice(-2).map((m) => { const d = new Float32Array(m.fftSize); m.getFloatTimeDomainData(d); return Math.max(...d.map(Math.abs)).toFixed(4); });
            const c = meters.length && meters[meters.length - 1].context;
            return `effects ${out[0]} music ${out[1]} ${c ? c.state + ' ' + c.currentTime.toFixed(1) : 'none'} type ${navigator.audioSession ? navigator.audioSession.type : '?'} contexts ${meters.length / 2} hidden ${document.hidden}`; };
        })();
        """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    static func start(_ webView: WKWebView) {
        guard isOn, let folder = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask).first else { return }
        let file = folder.appendingPathComponent("sound.txt")
        Task { @MainActor [weak webView] in
            var lines = "", loaded = 0
            for second in 1... {
                try? await Task.sleep(nanoseconds: 1_000_000_000)
                guard let webView else { return }
                // One tap once the game has loaded, as when Play is pressed; then a sound every second without another tap.
                let tap = loaded == 2 ? "dispatchEvent(new Event('pointerdown'));" : ""
                let heard = try? await webView.evaluateJavaScript("\(tap) window.Sfx && Sfx.play('pts', 4); heard()")
                if heard != nil { loaded += 1 }
                lines += "\(second) \(heard as? String ?? "no answer")\n"
                try? lines.write(to: file, atomically: true, encoding: .utf8)
            }
        }
    }
}
#endif
