// Stand-in for the parts of AVFAudio that the app uses. See UIKit.swift beside it.
@_exported import Foundation

public let AVAudioSessionInterruptionTypeKey = "AVAudioSessionInterruptionTypeKey"
open class AVAudioSession: NSObject, @unchecked Sendable {
    public enum Category { case playback, playAndRecord }
    public enum Mode { case spokenAudio, voiceChat }
    public enum InterruptionType: UInt, Sendable { case ended, began }
    public struct CategoryOptions: OptionSet, Sendable {
        public let rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let duckOthers = Self(rawValue: 2)
        public static let defaultToSpeaker = Self(rawValue: 8)
    }
    public struct SetActiveOptions: OptionSet, Sendable {
        public let rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let notifyOthersOnDeactivation = Self(rawValue: 1)
    }
    public static let interruptionNotification = NSNotification.Name("interruption")
    public class func sharedInstance() -> AVAudioSession { AVAudioSession() }
    open func setCategory(_ category: Category, mode: Mode, options: CategoryOptions = []) throws {}
    open func setActive(_ active: Bool, options: SetActiveOptions = []) throws {}
}
@available(iOS 17.0, *) open class AVAudioApplication: NSObject {
    public class func requestRecordPermission(completionHandler response: @escaping @Sendable (Bool) -> Void) {}
}

// MARK: Speaking
public let AVSpeechUtteranceDefaultSpeechRate: Float = 0.5
public enum AVSpeechBoundary: Int { case immediate, word }
open class AVSpeechSynthesisVoice: NSObject { public init?(language: String?) {} }
open class AVSpeechUtterance: NSObject {
    public init(string: String) {}
    open var voice: AVSpeechSynthesisVoice?
    open var rate: Float = 0.5
}
public protocol AVSpeechSynthesizerDelegate: NSObjectProtocol {
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance)
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didPause utterance: AVSpeechUtterance)
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance)
    func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, willSpeakRangeOfSpeechString range: NSRange,
                           utterance: AVSpeechUtterance)
}
open class AVSpeechSynthesizer: NSObject {
    open weak var delegate: (any AVSpeechSynthesizerDelegate)?
    open var isPaused: Bool { false }
    open func speak(_ utterance: AVSpeechUtterance) {}
    @discardableResult open func pauseSpeaking(at boundary: AVSpeechBoundary) -> Bool { true }
    @discardableResult open func continueSpeaking() -> Bool { true }
    @discardableResult open func stopSpeaking(at boundary: AVSpeechBoundary) -> Bool { true }
}

// MARK: Microphone
extension NSNotification.Name { public static let AVAudioEngineConfigurationChange = Self("change") }
open class AVAudioFormat: NSObject {
    open var sampleRate: Double { 48_000 }
    open var channelCount: UInt32 { 1 }
}
open class AVAudioPCMBuffer: NSObject {}
open class AVAudioTime: NSObject {}
public typealias AVAudioNodeTapBlock = @Sendable (AVAudioPCMBuffer, AVAudioTime) -> Void
open class AVAudioNode: NSObject {
    open func outputFormat(forBus bus: Int) -> AVAudioFormat { AVAudioFormat() }
    @available(iOS, introduced: 8.0, deprecated: 27.0)
    open func installTap(onBus bus: Int, bufferSize: UInt32, format: AVAudioFormat?,
                         block: @escaping AVAudioNodeTapBlock) {}
    open func removeTap(onBus bus: Int) {}
}
open class AVAudioInputNode: AVAudioNode {
    @available(iOS 13.0, *) open func setVoiceProcessingEnabled(_ enabled: Bool) throws {}
}
open class AVAudioEngine: NSObject {
    open var inputNode: AVAudioInputNode { AVAudioInputNode() }
    open var isRunning: Bool { false }
    open func prepare() {}
    open func start() throws {}
    open func stop() {}
}
