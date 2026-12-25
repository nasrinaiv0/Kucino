import AVFAudio
import Speech
import UIKit
import WebKit

/// Reads a cooking step aloud and hears short commands and questions, with Apple's speech
/// synthesis and on-device recognition. The page decides what to say and what a word means.
///
/// Recognition runs on the device or not at all, so no sound leaves it. Two things keep the
/// app from obeying its own voice: iOS takes the speaker's sound out of the microphone (voice
/// processing), and words the app is saying at that moment are not passed on (`Heard`).
@MainActor
final class Voice: NSObject, WKScriptMessageHandler, AVSpeechSynthesizerDelegate {
    static let name = "voice"
    /// A gap this long ends a phrase.
    private static let gap = 0.8
    /// Apple stops a recognition after a minute, so a new one starts before that.
    private static let longest = 50.0
    /// A recognition that fails sooner than this never worked.
    private static let quick = 2.0
    private static let tries = 3
    /// How long the app's own words may still come back through the microphone.
    private static let echo = 1.0

    private weak var page: WKWebView?
    private let session = AVAudioSession.sharedInstance()
    private var watches: [any NSObjectProtocol] = []

    private let mouth = AVSpeechSynthesizer()
    private var speech: AVSpeechUtterance?
    private var said = ""
    /// Whether speech should wait. iOS pauses only at the next word, so it may lag behind this.
    private var held = false
    private var place = 0
    /// What was read just before counts too, because the microphone hears it a moment later.
    private var lead = 0
    private var quietSince = Date.distantPast

    /// Changes with every order about listening, so an old permission answer starts nothing.
    private var turn = 0
    private var engine: AVAudioEngine?
    private var recognizer: SFSpeechRecognizer?
    private var task: SFSpeechRecognitionTask?
    private let ear = Ear()
    private var phrase = 0
    private var began = Date.distantPast
    private var failures = 0
    private var told: String?
    private var renewal: Task<Void, Never>?

    func serve(_ page: WKWebView) {
        self.page = page
        mouth.delegate = self
        let center = NotificationCenter.default
        watches = [
            // A phone call, Siri or an alarm.
            center.addObserver(forName: AVAudioSession.interruptionNotification, object: session,
                               queue: .main) { [weak self] note in
                let kind = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt
                guard kind == AVAudioSession.InterruptionType.began.rawValue else { return }
                MainActor.assumeIsolated { self?.leave() }
            },
            // Headphones came or went, and iOS stopped the microphone.
            center.addObserver(forName: .AVAudioEngineConfigurationChange, object: nil,
                               queue: .main) { [weak self] _ in
                MainActor.assumeIsolated {
                    if self?.engine?.isRunning == false { self?.deafen() }
                }
            }
        ]
    }

    deinit { watches.forEach(NotificationCenter.default.removeObserver) }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.isFromPage, let order = VoiceOrder(message.body) else { return }
        switch order {
        case let .speak(text, language, rate): speak(text, language, rate)
        case .pause: pause(at: .word)
        case .resume: resume()
        case .stop: hush()
        case let .listen(language): listen(language)
        case .deafen: deafen()
        }
    }

    /// The app went away or something else took the sound. The place in the text is kept, so
    /// "resume" still carries on from the same word, but nothing restarts by itself.
    func leave() {
        deafen()
        guard speech != nil, !held else { return }
        pause(at: .immediate)
        tell("interrupted")
    }

    /// The page is gone, so its voice goes too.
    func close() {
        hush()
        deafen()
    }

    // MARK: Telling the page

    private func tell(_ event: String, _ more: [String: Any] = [:]) {
        let detail = more.merging(["event": event]) { $1 }
        guard let data = try? JSONSerialization.data(withJSONObject: detail) else { return }
        page?.evaluateJavaScript(
            "window.dispatchEvent(new CustomEvent('kucino-voice', { detail: \(String(decoding: data, as: UTF8.self)) }))",
            completionHandler: nil)
    }

    // MARK: Speaking

    private func speak(_ text: String, _ language: String, _ rate: Double) {
        hush()
        guard let voice = AVSpeechSynthesisVoice(language: language) else {
            return tell("unavailable", ["why": "language"])
        }
        let speech = AVSpeechUtterance(string: text)
        speech.voice = voice
        // Apple's scale runs from 0 to 1 with ordinary speech at the default, and climbs fast.
        let ordinary = AVSpeechUtteranceDefaultSpeechRate
        speech.rate = rate <= 1 ? ordinary * Float(rate) : ordinary + Float(rate - 1) * 0.1
        self.speech = speech
        let before = Date().timeIntervalSince(quietSince) < Self.echo ? said.suffix(200) + " " : ""
        said = before + text
        lead = before.utf16.count
        held = false
        place = 0
        takeSound()
        mouth.speak(speech)
    }

    private func pause(at boundary: AVSpeechBoundary) {
        guard speech != nil else { return }
        held = true
        mouth.pauseSpeaking(at: boundary)
    }

    private func resume() {
        guard speech != nil, held else { return }
        held = false
        guard mouth.isPaused else { return }
        takeSound()
        mouth.continueSpeaking()
    }

    private func hush() {
        guard speech != nil else { return }
        // Forgotten first: the page asked for this, so it is not told that speech was cut off.
        speech = nil
        quietSince = Date()
        mouth.stopSpeaking(at: .immediate)
        giveSoundBack()
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       willSpeakRangeOfSpeechString range: NSRange,
                                       utterance: AVSpeechUtterance) {
        let id = ObjectIdentifier(utterance)
        Task { @MainActor in if self.isNow(id) { self.place = range.location } }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didPause utterance: AVSpeechUtterance) {
        Task { @MainActor in
            // "Continue" may have come before the word ended.
            guard self.held else { return _ = self.mouth.continueSpeaking() }
            self.quietSince = Date()
            self.giveSoundBack()
        }
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didFinish utterance: AVSpeechUtterance) {
        ended(ObjectIdentifier(utterance), "spoken")
    }

    nonisolated func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer,
                                       didCancel utterance: AVSpeechUtterance) {
        ended(ObjectIdentifier(utterance), "interrupted")
    }

    nonisolated private func ended(_ id: ObjectIdentifier, _ event: String) {
        Task { @MainActor in
            guard self.isNow(id) else { return }
            self.speech = nil
            self.quietSince = Date()
            self.tell(event)
            // The page sends one sentence at a time. Music must not swell between two of them.
            try? await Task.sleep(nanoseconds: 1_000_000_000)
            self.giveSoundBack()
        }
    }

    private func isNow(_ id: ObjectIdentifier) -> Bool { speech.map(ObjectIdentifier.init) == id }

    // MARK: The device's sound

    private func takeSound() {
        // While listening the session already plays and records.
        if engine == nil {
            try? session.setCategory(.playback, mode: .spokenAudio, options: .duckOthers)
        }
        try? session.setActive(true)
    }

    /// Lets the person's music come back up.
    private func giveSoundBack() {
        guard engine == nil, speech == nil || held else { return }
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }

    // MARK: Listening

    private func listen(_ language: String) {
        deafen()
        let mine = turn
        Task { @MainActor in
            guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: language)) else {
                return tell("unavailable", ["why": "language"])
            }
            guard await Self.maySpeechBeRead() else { return tell("refused", ["what": "speech"]) }
            guard mine == turn else { return }
            guard recognizer.supportsOnDeviceRecognition else {
                return tell("unavailable", ["why": "language"])
            }
            guard recognizer.isAvailable else { return tell("unavailable", ["why": "device"]) }
            guard await Self.mayMicrophoneBeUsed() else { return tell("refused", ["what": "microphone"]) }
            // The person may have closed the app or the switch while the question was open.
            guard mine == turn, UIApplication.shared.applicationState != .background else { return }
            do { try open(recognizer) } catch {
                deafen()
                tell("unavailable", ["why": "device"])
            }
        }
    }

    // Both answers may come on any thread, so neither closure may belong to the main one.
    nonisolated private static func maySpeechBeRead() async -> Bool {
        await withCheckedContinuation { answer in
            SFSpeechRecognizer.requestAuthorization { answer.resume(returning: $0 == .authorized) }
        }
    }

    nonisolated private static func mayMicrophoneBeUsed() async -> Bool {
        await withCheckedContinuation { answer in
            AVAudioApplication.requestRecordPermission { answer.resume(returning: $0) }
        }
    }

    private struct NoMicrophone: Error {}

    private func open(_ recognizer: SFSpeechRecognizer) throws {
        try session.setCategory(.playAndRecord, mode: .voiceChat, options: [.defaultToSpeaker, .duckOthers])
        try session.setActive(true)
        let engine = AVAudioEngine()
        self.engine = engine
        self.recognizer = recognizer
        // Takes what the speaker plays out of what the microphone hears.
        try engine.inputNode.setVoiceProcessingEnabled(true)
        let format = engine.inputNode.outputFormat(forBus: 0)
        // Asking for sound in an empty format would end the app.
        guard format.sampleRate > 0, format.channelCount > 0 else { throw NoMicrophone() }
        ear.follow(engine.inputNode, format)
        engine.prepare()
        try engine.start()
        failures = 0
        attend()
        tell("listening", ["on": true])
    }

    /// Starts one phrase. The microphone stays open between phrases.
    private func attend() {
        guard engine != nil, let recognizer else { return }
        task?.cancel()
        phrase += 1
        told = nil
        began = Date()
        let mine = phrase
        let request = SFSpeechAudioBufferRecognitionRequest()
        request.requiresOnDeviceRecognition = true
        request.shouldReportPartialResults = true
        request.addsPunctuation = false
        // Questions as well as single words: "how much soy sauce" and "pause".
        request.taskHint = .dictation
        ear.request = request
        task = recognizer.recognitionTask(with: request) { @Sendable [weak self] result, error in
            let text = result?.bestTranscription.formattedString
            let over = error != nil || result?.isFinal == true
            let failed = error != nil
            Task { @MainActor in self?.hear(mine, text, over, failed) }
        }
        renew(in: Self.longest)
    }

    private func renew(in seconds: Double) {
        renewal?.cancel()
        renewal = Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            if !Task.isCancelled { attend() }
        }
    }

    private func hear(_ from: Int, _ text: String?, _ over: Bool, _ failed: Bool) {
        guard from == phrase, engine != nil else { return }
        if let text, !text.isEmpty {
            failures = 0
            let isSpeaking = speech != nil && !held || Date().timeIntervalSince(quietSince) < Self.echo
            if let words = Heard.phrase(text, speaking: isSpeaking ? said : nil, at: lead + place), words != told {
                told = words
                tell("heard", ["text": words])
            }
            renew(in: Self.gap)
        }
        guard over else { return }
        // Silence also ends in an error, but not at once.
        if failed, Date().timeIntervalSince(began) < Self.quick { failures += 1 }
        guard failures < Self.tries else {
            deafen()
            return tell("unavailable", ["why": "device"])
        }
        renew(in: failed ? 0.5 : 0)
    }

    private func deafen() {
        turn += 1
        renewal?.cancel()
        guard let engine else { return }
        self.engine = nil
        phrase += 1
        ear.request = nil
        task?.cancel()
        task = nil
        recognizer = nil
        engine.stop()
        engine.inputNode.removeTap(onBus: 0)
        if speech != nil, !held { takeSound() } else { giveSoundBack() }
        tell("listening", ["on": false])
    }
}

/// Carries sound from the microphone's own thread to the phrase now being recognised.
private final class Ear: @unchecked Sendable {
    private let lock = NSLock()
    private var current: SFSpeechAudioBufferRecognitionRequest?

    var request: SFSpeechAudioBufferRecognitionRequest? {
        get { lock.withLock { current } }
        set {
            let old = lock.withLock {
                defer { current = newValue }
                return current
            }
            old?.endAudio()
        }
    }

    func follow(_ input: AVAudioInputNode, _ format: AVAudioFormat) {
        input.installTap(onBus: 0, bufferSize: 1024, format: format) { @Sendable [self] buffer, _ in
            request?.append(buffer)
        }
    }
}
