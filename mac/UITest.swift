#if UITEST
import AppKit
import WebKit

/// Compiled only for the local test bundle, which has its own app ID and data directory.
@MainActor
final class Suite {
    static let passive = ProcessInfo.processInfo.environment["OIRP_TEST_PASSIVE"] == "1"
    let output: URL
    let size: NSSize
    private let script: String
    private var started = false

    init() throws {
        let env = ProcessInfo.processInfo.environment
        guard let source = env["OIRP_TEST_SCRIPT"], source.hasPrefix("/"),
              let folder = env["OIRP_TEST_DIR"], folder.hasPrefix("/"), folder != "/" else {
            throw BridgeError("Supply absolute test paths.")
        }
        output = URL(fileURLWithPath: folder, isDirectory: true)
        try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
        script = try String(contentsOfFile: source, encoding: .utf8)
        size = NSSize(width: Int(env["OIRP_TEST_WIDTH"] ?? "") ?? 1280,
                      height: Int(env["OIRP_TEST_HEIGHT"] ?? "") ?? 800)
    }

    func start(_ view: WKWebView) {
        guard !started else { return }
        started = true
        // AppKit can constrain the initial window to a narrow runner display.
        view.autoresizingMask = []
        view.setFrameSize(size)
        let wrapped = """
            void (async function () {
                \(script)
            })().catch(error => window.webkit.messageHandlers.oirp.postMessage({
                op:'finishTest', data:'FAIL ' + String(error) + '\\n' + String(error?.stack || '')
            }));
            """
        view.evaluateJavaScript(wrapped) { _, error in
            if let error = error {
                try? self.finish("FAIL: " + error.localizedDescription)
                exit(1)
            }
        }
    }

    // Compiled only in an isolated UI test bundle. Partial observations
    // must never be confused with results.txt or a successful final verdict.
    func checkpoint(_ text: String) throws {
        guard !text.isEmpty, text.utf8.count <= 65536 else { throw BridgeError("Invalid clock observation.") }
        try text.write(to: output.appendingPathComponent("timing-progress.json"), atomically: true, encoding: .utf8)
    }

    func finish(_ text: String) throws {
        try text.write(to: output.appendingPathComponent("results.txt"), atomically: true, encoding: .utf8)
    }

    func snapshot(_ view: WKWebView, name: String, reply: @escaping Reply) throws {
        guard name.range(of: "^[A-Za-z0-9_-]{1,80}(?:[.]png)?$", options: .regularExpression) != nil else {
            throw BridgeError("Invalid snapshot name.")
        }
        let target = output.appendingPathComponent(name.hasSuffix(".png") ? name : name + ".png")
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        view.takeSnapshot(with: config) { image, _ in
            guard let tiff = image?.tiffRepresentation, let rep = NSBitmapImageRep(data: tiff),
                  let bytes = rep.representation(using: .png, properties: [:]) else {
                reply(nil, "Could not capture the view.")
                return
            }
            do {
                try bytes.write(to: target, options: .atomic)
                reply(true, nil)
            } catch { reply(nil, "Could not save screenshot.") }
        }
    }
}
#endif
