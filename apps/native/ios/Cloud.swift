import Foundation
import WebKit

/// A second copy of a few small choices in the person's own iCloud, by Apple's key-value store.
///
/// Apple keeps this store unencrypted on the device, so nothing private may enter it. The page
/// decides what each text means (apps/mobile/shell/cloud.ts); this side only limits names and
/// sizes. The app offers it only when Info.plist says that the build carries the entitlement.
@MainActor
final class Cloud: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "cloud"
    static var isOffered: Bool { Bundle.main.object(forInfoDictionaryKey: "KucinoCloud") as? Bool == true }
    private let store = NSUbiquitousKeyValueStore.default
    private weak var page: WKWebView?
    private var observer: (any NSObjectProtocol)?

    func watch(_ page: WKWebView) {
        self.page = page
        observer = NotificationCenter.default.addObserver(
            forName: NSUbiquitousKeyValueStore.didChangeExternallyNotification, object: store,
            queue: .main
        ) { [weak self] note in
            let reason = note.userInfo?[NSUbiquitousKeyValueStoreChangeReasonKey] as? Int
            MainActor.assumeIsolated { self?.tell(reason) }
        }
        store.synchronize()
    }

    deinit {
        if let observer { NotificationCenter.default.removeObserver(observer) }
    }

    private func tell(_ reason: Int?) {
        let event = switch reason {
        case NSUbiquitousKeyValueStoreAccountChange: "cloud-account"
        case NSUbiquitousKeyValueStoreQuotaViolationChange: "cloud-full"
        default: "cloud-changed"
        }
        page?.evaluateJavaScript("document.dispatchEvent(new Event('\(event)'))", completionHandler: nil)
    }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.isFromPage, let order = CloudOrder(message.body) else { return (nil, "Refused") }
        switch order {
        case .read:
            var kept: [String: String] = [:]
            for key in CloudOrder.Key.allCases {
                if let value = store.string(forKey: key.rawValue),
                   value.utf8.count <= CloudOrder.room(for: key) { kept[key.rawValue] = value }
            }
            return (kept, nil)
        case let .write(key, value):
            // iOS sends it on by itself, a few times a minute at most.
            store.set(value, forKey: key.rawValue)
            return (true, nil)
        }
    }
}
