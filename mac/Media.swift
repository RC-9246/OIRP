import AVFoundation
import Foundation

typealias Reply = @MainActor (Any?, String?) -> Void

@MainActor
final class SpeechAndMic: NSObject, AVSpeechSynthesizerDelegate {
    private let voice = AVSpeechSynthesizer()
    private var utterance: AVSpeechUtterance?
    private var speechCompletion: Reply?
    private var recorder: AVAudioRecorder?
    private var pending: UUID?
    private let recordingURL: URL

    init(directory: URL) {
        recordingURL = directory.appendingPathComponent("microphone-take.wav")
        super.init()
        voice.delegate = self
        // Also remove any unfinished take after an unclean exit.
        try? FileManager.default.removeItem(at: recordingURL)
    }

    func speak(_ text: String, volumePercent: Int, reply: @escaping Reply) throws {
        guard (1...8192).contains(text.utf8.count) else { throw BridgeError("Invalid speech prompt.") }
        stopSpeech()
        let speech = AVSpeechUtterance(string: text)
        guard let english = AVSpeechSynthesisVoice(language: "en-GB") ?? AVSpeechSynthesisVoice(language: "en-US") else {
            throw BridgeError("Install an English system voice to use spoken prompts.")
        }
        speech.voice = english
        speech.volume = Float(volumePercent) / 100
        speech.rate = AVSpeechUtteranceDefaultSpeechRate * 0.95
        utterance = speech
        speechCompletion = reply
        voice.speak(speech)
    }
    func stopSpeech() {
        let callback = speechCompletion
        speechCompletion = nil
        utterance = nil
        voice.stopSpeaking(at: .immediate)
        callback?(false, nil)
    }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish speech: AVSpeechUtterance) {
        let token = ObjectIdentifier(speech)
        DispatchQueue.main.async { self.ended(token, cancelled: false) }
    }
    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel speech: AVSpeechUtterance) {
        let token = ObjectIdentifier(speech)
        DispatchQueue.main.async { self.ended(token, cancelled: true) }
    }
    private func ended(_ token: ObjectIdentifier, cancelled: Bool) {
        guard let active = utterance, token == ObjectIdentifier(active) else { return }
        let callback = speechCompletion
        speechCompletion = nil
        utterance = nil
        if cancelled { callback?(nil, "Speech interrupted.") } else { callback?(true, nil) }
    }

    static let sampleDuration: TimeInterval = 8

    func record(check: Bool, _ reply: @escaping Reply) {
        guard recorder == nil, pending == nil else {
            reply(nil, "A recording is already in progress.")
            return
        }
        let token = UUID()
        pending = token
        AVCaptureDevice.requestAccess(for: .audio) { [weak self] granted in
            DispatchQueue.main.async {
                guard let self = self, self.pending == token else {
                    reply(nil, "Recording request cancelled.")
                    return
                }
                self.pending = nil
                guard granted else {
                    reply(nil, "Allow OIRP in System Settings → Privacy & Security → Microphone, then try again.")
                    return
                }
                let format: [String: Any] = [
                    AVFormatIDKey: kAudioFormatLinearPCM, AVNumberOfChannelsKey: 1,
                    AVSampleRateKey: 16000, AVLinearPCMBitDepthKey: 16,
                    AVLinearPCMIsFloatKey: false, AVLinearPCMIsBigEndianKey: false
                ]
                do {
                    let take = try AVAudioRecorder(url: self.recordingURL, settings: format)
                    take.isMeteringEnabled = true
                    // Stop the microphone independently of a covered or suspended WebView.
                    let limit = check ? Self.sampleDuration : 1800
                    guard take.prepareToRecord(), take.record(forDuration: limit) else {
                        throw BridgeError("Microphone unavailable.")
                    }
                    self.recorder = take
                    reply(true, nil)
                } catch {
                    self.discard()
                    reply(nil, "Could not start recording. Check the input device and microphone access.")
                }
            }
        }
    }

    func level() -> Double {
        guard let take = recorder, take.isRecording else { return 0 }
        take.updateMeters()
        return min(1, pow(10, Double(take.averagePower(forChannel: 0)) / 20))
    }

    func stopRecord() throws -> String {
        guard let take = recorder else {
            pending = nil
            throw BridgeError("No active recording.")
        }
        take.stop()
        recorder = nil
        defer { try? FileManager.default.removeItem(at: recordingURL) }
        let bytes = try Data(contentsOf: recordingURL)
        guard bytes.count > 44, bytes.starts(with: "RIFF".utf8) else {
            throw BridgeError("No audio captured. Check your microphone.")
        }
        return bytes.base64EncodedString()
    }
    func discard() {
        pending = nil
        recorder?.stop()
        recorder = nil
        try? FileManager.default.removeItem(at: recordingURL)
    }
}
