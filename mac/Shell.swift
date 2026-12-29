import AppKit
import UniformTypeIdentifiers
import WebKit

@MainActor
final class ExamView: WKWebView {
    // The page supplies its own highlight / note actions. Do not expose web search,
    // translation, spelling or externally supplied services in a context menu.
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) {
        super.willOpenMenu(menu, with: event)
        let allowed: Set<String> = ["copy:", "cut:", "paste:", "selectAll:", "undo:", "redo:"]
        for item in menu.items where !allowed.contains(item.action.map(NSStringFromSelector) ?? "") {
            menu.removeItem(item)
        }
    }
}

@main
@MainActor
final class Client: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate,
                    WKNavigationDelegate, WKScriptMessageHandlerWithReply {
    private var window: NSWindow!
    private var view: ExamView!
    private var store: Store!
    private var lease: ProfileLease?
    private var media: SpeechAndMic!
    private var entry: URL!
    private let files = DispatchQueue(label: "org.oirp.local.documents", qos: .userInitiated)
    private var strict = false
    private var activity: NSObjectProtocol?
    private var clockTimer: Timer?
    private var clockPending = false
    private var sampleDeadline: Timer?
    private var exiting = false
    #if UITEST
    private var suite: Suite!
    #endif

    static func main() {
        let app = NSApplication.shared
        let client = Client()
        #if UITEST
        app.setActivationPolicy(Suite.passive ? .accessory : .regular)
        #else
        app.setActivationPolicy(.regular)
        #endif
        app.delegate = client
        withExtendedLifetime(client) { app.run() }
    }

    func applicationDidFinishLaunching(_ note: Notification) {
        do {
            let profile: URL
            #if UITEST
            suite = try Suite()
            profile = suite.output.appendingPathComponent("profile", isDirectory: true)
            #else
            profile = try FileManager.default.url(for: .applicationSupportDirectory, in: .userDomainMask,
                                                  appropriateFor: nil, create: true)
                .appendingPathComponent("OIRP", isDirectory: true)
            #endif
            store = try Store(directory: profile)
            lease = try ProfileLease(directory: profile)
            media = SpeechAndMic(directory: profile)
            guard let directory = Bundle.main.resourceURL?.appendingPathComponent("web", isDirectory: true) else {
                throw BridgeError("Missing resources.")
            }
            entry = directory.appendingPathComponent("index.html")
            guard FileManager.default.fileExists(atPath: entry.path) else {
                throw BridgeError("Missing app files. Rebuild OIRP with the web directory.")
            }
            installMenu()
            let config = WKWebViewConfiguration()
            config.websiteDataStore = .nonPersistent()
            config.mediaTypesRequiringUserActionForPlayback = []
            config.allowsAirPlayForMediaPlayback = false
            config.preferences.javaScriptCanOpenWindowsAutomatically = false
            if #available(macOS 14.0, *) { config.allowsInlinePredictions = false }
            if #available(macOS 15.0, *) { config.writingToolsBehavior = .none }
            config.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "oirp")
            view = ExamView(frame: .zero, configuration: config)
            view.allowsBackForwardNavigationGestures = false
            view.allowsMagnification = false
            view.navigationDelegate = self
            view.uiDelegate = self
            #if UITEST
            let size = suite.size
            #else
            let screen = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1440, height: 900)
            let size = NSSize(width: min(1440, screen.width - 38), height: min(930, screen.height - 54))
            #endif
            window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                              styleMask: [.titled, .resizable, .miniaturizable, .closable],
                              backing: .buffered, defer: false)
            window.isReleasedWhenClosed = false
            #if UITEST
            window.title = "OIRP · Isolated test"
            #else
            window.title = "OIRP"
            #endif
            window.minSize = NSSize(width: 900, height: 570)
            window.collectionBehavior = [.fullScreenPrimary]
            window.contentView = view
            window.delegate = self
            window.center()
            #if UITEST
            if Suite.passive { window.orderBack(nil) } else { showDesk() }
            #else
            showDesk()
            #endif
            view.loadFileURL(entry, allowingReadAccessTo: directory)
        } catch {
            #if UITEST
            fputs("Unable to initialize the OIRP UI test. Verify the bundle and test paths.\n", stderr)
            exit(1)
            #else
            let alert = NSAlert()
            alert.messageText = "OIRP could not start"
            alert.informativeText = (error as? BridgeError)?.message ?? "Check Application Support access and try again."
            alert.runModal()
            NSApp.terminate(nil)
            #endif
        }
    }

    private func showDesk() {
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(view)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func installMenu() {
        let bar = NSMenu()
        func menu(_ name: String) -> NSMenu {
            let sub = NSMenu(title: name)
            let item = NSMenuItem()
            item.submenu = sub
            bar.addItem(item)
            return sub
        }
        let main = menu("OIRP")
        main.addItem(withTitle: "About OIRP", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        main.addItem(.separator())
        main.addItem(withTitle: "Hide OIRP", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        main.addItem(withTitle: "Quit OIRP", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("Edit")
        for (label, action, key) in [("Undo","undo:","z"), ("Redo","redo:","Z"), ("Cut","cut:","x"),
                                     ("Copy","copy:","c"), ("Paste","paste:","v"), ("Select All","selectAll:","a")] {
            edit.addItem(withTitle: label, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        let win = menu("Window")
        win.addItem(withTitle: "Minimize", action: #selector(NSWindow.miniaturize(_:)), keyEquivalent: "m")
        let fullscreen = win.addItem(withTitle: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullscreen.keyEquivalentModifierMask = [.command, .control]
        win.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.mainMenu = bar
    }

    func windowShouldClose(_ sender: NSWindow) -> Bool {
        NSApp.terminate(nil)
        return false
    }
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        if strict && !exiting {
            let alert = NSAlert()
            alert.messageText = "Leave this timed test?"
            alert.informativeText = "The clock will keep running. A recording in progress will be lost."
            alert.addButton(withTitle: "Stay")
            alert.addButton(withTitle: "Quit OIRP")
            guard alert.runModal() == .alertSecondButtonReturn else { return .terminateCancel }
        }
        return .terminateNow
    }
    func applicationWillTerminate(_ note: Notification) {
        cancelSampleDeadline()
        media?.discard()
        media?.stopSpeech()
        files.sync {}
        setStrict(false)
    }

    // The recorder enforces the sample length. Also wake WebKit to transition
    // to review if a covered practice window has stopped running JS timers.
    private func cancelSampleDeadline() {
        sampleDeadline?.invalidate()
        sampleDeadline = nil
    }
    private func armSampleDeadline(_ sampleID: Int) {
        cancelSampleDeadline()
        let timer = Timer(timeInterval: SpeechAndMic.sampleDuration + 0.1, target: self,
                          selector: #selector(sampleEnded(_:)), userInfo: sampleID, repeats: false)
        sampleDeadline = timer
        RunLoop.main.add(timer, forMode: .common)
    }
    @objc private func sampleEnded(_ timer: Timer) {
        guard timer === sampleDeadline, let sampleID = timer.userInfo as? Int else { return }
        cancelSampleDeadline()
        guard matchesEntry(view.url) else { return }
        view.evaluateJavaScript("void window.dispatchEvent(new CustomEvent('oirp-sample-ended', {detail:{sampleId:\(sampleID)}}))")
    }

    // A covered WebKit view can stop making progress on JavaScript intervals.
    // Ask the same deadline engine to check the current time. Never supply an
    // artificial time or queue stale pulses while the renderer is unavailable.
    @objc private func checkDeadline(_ timer: Timer) {
        guard strict, timer === clockTimer, !clockPending, matchesEntry(view.url) else { return }
        clockPending = true
        // One-second background pulses can otherwise start a fresh track
        // almost a second late. Only the last interval of a part is shorter.
        let pulse = """
            (() => {
                const detail = {};
                window.dispatchEvent(new CustomEvent('oirp-clock', {detail}));
                return detail.nextIn ?? 1;
            })()
            """
        view.evaluateJavaScript(pulse) { [weak self] result, _ in
            guard let self, timer === self.clockTimer else { return }
            self.clockPending = false
            if let seconds = result as? Double, seconds > 0, seconds < 1 {
                let boundary = Date(timeIntervalSinceNow: max(0.025, seconds))
                if boundary < timer.fireDate { timer.fireDate = boundary }
            }
        }
    }

    private func setStrict(_ value: Bool) {
        guard strict != value else { return }
        strict = value
        clockTimer?.invalidate()
        clockTimer = nil
        clockPending = false
        if #available(macOS 14.0, *) {
            view.configuration.preferences.inactiveSchedulingPolicy = value ? .none : .suspend
        }
        if value {
            let timer = Timer(timeInterval: 1, target: self, selector: #selector(checkDeadline(_:)),
                              userInfo: nil, repeats: true)
            clockTimer = timer
            RunLoop.main.add(timer, forMode: .common)
        }
        if value && activity == nil {
            activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiated, .idleSystemSleepDisabled],
                                                             reason: "OIRP timed examination")
        } else if !value, let token = activity {
            ProcessInfo.processInfo.endActivity(token)
            activity = nil
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let local = action.targetFrame?.isMainFrame == true && matchesEntry(action.request.url)
        decisionHandler(local && !(strict && webView.url != nil) ? .allow : .cancel)
    }
    private func matchesEntry(_ address: URL?) -> Bool {
        guard let url = address, url.isFileURL else { return false }
        return url.standardizedFileURL.path == entry.standardizedFileURL.path
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        #if UITEST
        suite.start(webView)
        #endif
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        cancelSampleDeadline()
        media.discard()
        media.stopSpeech()
        setStrict(false)
        webView.reload()
    }
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor ([URL]?) -> Void) {
        guard frame.isMainFrame, !strict, matchesEntry(webView.url) else { completionHandler(nil); return }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = false
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.allowedContentTypes = [.json, .plainText, .pdf, .wav, .mp3, .mpeg4Audio, .mpeg4Movie, .png]
        panel.beginSheetModal(for: window) { [weak self] result in
            guard result == .OK, let self, !self.strict, self.matchesEntry(webView.url),
                  panel.urls.allSatisfy({ $0.isFileURL }) else { completionHandler(nil); return }
            completionHandler(panel.urls)
        }
    }
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void) {
        decisionHandler(.deny) // Only the explicit, local AVAudioRecorder bridge may record audio.
    }
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor () -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.beginSheetModal(for: window) { _ in completionHandler() }
    }
    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (Bool) -> Void) {
        let alert = NSAlert()
        alert.messageText = message
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        alert.beginSheetModal(for: window) { result in completionHandler(result == .alertFirstButtonReturn) }
    }
    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String,
                 defaultText: String?, initiatedByFrame frame: WKFrameInfo,
                 completionHandler: @escaping @MainActor (String?) -> Void) {
        let alert = NSAlert()
        alert.messageText = prompt
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 340, height: 24))
        input.stringValue = defaultText ?? ""
        alert.accessoryView = input
        alert.window.initialFirstResponder = input
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        alert.beginSheetModal(for: window) { result in completionHandler(result == .alertFirstButtonReturn ? input.stringValue : nil) }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler reply: @escaping Reply) {
        guard message.frameInfo.isMainFrame, message.webView === view, matchesEntry(view.url),
              let input = message.body as? [String: Any], let op = input["op"] as? String else {
            reply(nil, "Request rejected.")
            return
        }
        do {
            if strict && ["ai", "keySet", "keyHas", "savePaper", "export",
                          "loadLibrary", "saveLibrary", "exportPaper"].contains(op) {
                throw BridgeError("Unavailable during a timed test.")
            }
            switch op {
            case "licences":
                guard let root = Bundle.main.resourceURL else { throw BridgeError("Missing notices.") }
                let names = ["NOTICE.md", "LICENSE", "licenses/OIRP-legacy-MIT.txt", "licenses/WebView2-exception.txt",
                             "licenses/ielts-on-computer-MIT.txt", "licenses/ielts-studio-MIT.txt", "licenses/pdfjs-dist.txt"]
                let texts = try names.map { try String(contentsOf: root.appendingPathComponent($0), encoding: .utf8) }
                reply(texts.joined(separator: "\n\n"), nil)
            case "load", "loadPaper", "save", "savePaper", "loadLibrary", "saveLibrary":
                let record = op.hasSuffix("Library") ? try LibraryRecord(input["id"] as? String) : nil
                let file: Store.File = op.hasSuffix("Paper") ? .paper : .session
                let store = self.store!
                let contents = input["data"] as? String
                files.async {
                    do {
                        if op.hasPrefix("load") {
                            let text = try record?.read(from: store.directory) ?? store.read(file)
                            DispatchQueue.main.async { reply(text, nil) }
                        } else {
                            guard let data = contents else { throw BridgeError("Document is missing.") }
                            if let record {
                                try record.write(data, in: store.directory)
                            } else {
                                try store.write(file, text: data)
                            }
                            DispatchQueue.main.async { reply(true, nil) }
                        }
                    } catch {
                        let reason = (error as? BridgeError)?.message ?? "Could not read or save local data."
                        DispatchQueue.main.async { reply(nil, reason) }
                    }
                }
            case "setStrict":
                guard let value = input["value"] as? Bool else { throw BridgeError("Missing test mode.") }
                setStrict(value)
                reply(true, nil)
            case "export", "exportPaper": try export(input, paper: op == "exportPaper", reply)
            case "speak":
                guard let volume = (input["volumePercent"] ?? 100) as? Int, (1...100).contains(volume) else {
                    throw BridgeError("Invalid speech volume.")
                }
                try media.speak(input["text"] as? String ?? "", volumePercent: volume, reply: reply)
            case "stopSpeech": media.stopSpeech(); reply(true, nil)
            case "record":
                let check = input["check"] as? Bool == true
                let sampleID = input["sampleId"] as? Int ?? 0
                media.record(check: check) { [weak self] value, error in
                    if check, value as? Bool == true { self?.armSampleDeadline(sampleID) }
                    reply(value, error)
                }
            case "level": reply(media.level(), nil)
            case "stopRecord":
                cancelSampleDeadline()
                reply(try media.stopRecord(), nil)
            case "keyHas": reply(try Provider(input).hasKey(), nil)
            case "keySet":
                guard let key = input["key"] as? String else { throw BridgeError("Missing key.") }
                try Provider(input).set(key)
                reply(true, nil)
            case "ai":
                let request = try Provider(input).request(input)
                ReviewCall { result, error in reply(result, error) }.start(request)
            #if UITEST
            case "snapshot": try suite.snapshot(view, name: input["name"] as? String ?? "", reply: reply)
            case "testSampleDeadline":
                guard let begin = input["begin"] as? Bool else { throw BridgeError("Request rejected.") }
                if begin { armSampleDeadline(input["sampleId"] as? Int ?? 0) } else { cancelSampleDeadline() }
                reply(true, nil)
            case "testVisibility":
                guard Suite.passive, let shown = input["shown"] as? Bool else { throw BridgeError("Request rejected.") }
                if shown { window.orderBack(nil) } else { window.orderOut(nil) }
                reply(true, nil)
            case "clockCheckpoint":
                try suite.checkpoint(input["data"] as? String ?? "")
                reply(true, nil)
            case "finishTest":
                try suite.finish(input["data"] as? String ?? "")
                exiting = true
                reply(true, nil)
                DispatchQueue.main.async { NSApp.terminate(nil) }
            #endif
            default: throw BridgeError("Unsupported action.")
            }
        } catch {
            reply(nil, (error as? BridgeError)?.message ?? "The local operation failed.")
        }
    }

    private func export(_ input: [String: Any], paper: Bool, _ reply: @escaping Reply) throws {
        guard let name = input["name"] as? String,
              paper ? Policy.safePaperName(name) : Policy.safeName(name),
              let text = input["data"] as? String, text.utf8.count <= Policy.maxFile,
              !paper || input["base64"] == nil || input["base64"] as? Bool == false else {
            throw BridgeError("Invalid file name or content.")
        }
        let base64 = input["base64"] as? Bool == true
        files.async {
            guard let bytes = base64 ? Data(base64Encoded: text) : Data(text.utf8),
                  !paper || !name.hasSuffix(".json") || (try? JSONSerialization.jsonObject(with: bytes)) != nil else {
                DispatchQueue.main.async { reply(nil, "Invalid file content.") }
                return
            }
            DispatchQueue.main.async { [weak self] in
                guard let self, !self.strict else { reply(false, nil); return }
                self.saveDialog(name, bytes: bytes, paper: paper, reply)
            }
        }
    }

    private func saveDialog(_ name: String, bytes: Data, paper: Bool, _ reply: @escaping Reply) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = name
        panel.canCreateDirectories = true
        if let type = UTType(filenameExtension: (name as NSString).pathExtension) { panel.allowedContentTypes = [type] }
        panel.beginSheetModal(for: window) { [weak self] result in
            guard result == .OK, let self, !self.strict, let url = panel.url, url.isFileURL else {
                reply(false, nil)
                return
            }
            guard !paper || url.pathExtension.lowercased() == (name as NSString).pathExtension else {
                reply(nil, "Please keep the original file extension.")
                return
            }
            self.files.async {
                do {
                    try bytes.write(to: url, options: .atomic)
                    DispatchQueue.main.async { reply(true, nil) }
                } catch {
                    DispatchQueue.main.async { reply(nil, "Could not export to this location.") }
                }
            }
        }
    }
}
