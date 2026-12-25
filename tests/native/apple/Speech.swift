// Stand-in for the parts of Speech that the app uses. See UIKit.swift beside it.
import AVFAudio

public enum SFSpeechRecognizerAuthorizationStatus: Int, Sendable {
    case notDetermined, denied, restricted, authorized
}
public enum SFSpeechRecognitionTaskHint: Int { case unspecified, dictation, search, confirmation }
open class SFTranscription: NSObject { open var formattedString: String { "" } }
open class SFSpeechRecognitionResult: NSObject {
    open var bestTranscription: SFTranscription { SFTranscription() }
    open var isFinal: Bool { false }
}
open class SFSpeechRecognitionRequest: NSObject {
    open var requiresOnDeviceRecognition = false
    open var shouldReportPartialResults = true
    open var addsPunctuation = false
    open var taskHint = SFSpeechRecognitionTaskHint.unspecified
}
open class SFSpeechAudioBufferRecognitionRequest: SFSpeechRecognitionRequest {
    open func append(_ buffer: AVAudioPCMBuffer) {}
    open func endAudio() {}
}
open class SFSpeechRecognitionTask: NSObject { open func cancel() {} }
open class SFSpeechRecognizer: NSObject {
    public init?(locale: Locale) {}
    open var isAvailable: Bool { true }
    open var supportsOnDeviceRecognition = false
    public class func requestAuthorization(_ handler: @escaping @Sendable (SFSpeechRecognizerAuthorizationStatus) -> Void) {}
    open func recognitionTask(with request: SFSpeechRecognitionRequest,
                              resultHandler: @escaping (SFSpeechRecognitionResult?, (any Error)?) -> Void)
        -> SFSpeechRecognitionTask { SFSpeechRecognitionTask() }
}
