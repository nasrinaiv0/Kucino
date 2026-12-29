// Stand-in for the parts of WebKit that the app uses. See UIKit.swift beside it.
@_exported import Foundation
@_exported import FoundationNetworking
@_exported import UIKit

@MainActor open class WKFrameInfo: NSObject {
    open var isMainFrame: Bool { true }
    open var request: URLRequest { URLRequest(url: URL(string: "about:blank")!) }
}
@MainActor open class WKScriptMessage: NSObject {
    open var frameInfo: WKFrameInfo { WKFrameInfo() }
    open var body: Any { 0 }
    open weak var webView: WKWebView? { nil }
}
@MainActor public protocol WKScriptMessageHandler: NSObjectProtocol {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage)
}
@MainActor public protocol WKScriptMessageHandlerWithReply: NSObjectProtocol {
    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?)
}
@MainActor open class WKContentWorld: NSObject { public static var page: WKContentWorld { .init() } }
@MainActor open class WKContentRuleList: NSObject {}
@MainActor open class WKContentRuleListStore: NSObject {
    public static func `default`() -> WKContentRuleListStore! { .init() }
    open func compileContentRuleList(forIdentifier: String!, encodedContentRuleList: String!,
                                     completionHandler: (@MainActor (WKContentRuleList?, (any Error)?) -> Void)!) {}
}
public enum WKUserScriptInjectionTime: Int { case atDocumentStart, atDocumentEnd }
@MainActor open class WKUserScript: NSObject {
    public init(source: String, injectionTime: WKUserScriptInjectionTime, forMainFrameOnly: Bool) {}
}
@MainActor open class WKUserContentController: NSObject {
    open func addUserScript(_ script: WKUserScript) {}
    open func add(_ rules: WKContentRuleList) {}
    open func add(_ handler: any WKScriptMessageHandler, name: String) {}
    open func addScriptMessageHandler(_ handler: any WKScriptMessageHandlerWithReply,
                                      contentWorld: WKContentWorld, name: String) {}
}
@MainActor open class WKWebsiteDataStore: NSObject {
    public static func `default`() -> WKWebsiteDataStore { .init() }
}
@MainActor open class WKPreferences: NSObject { open var javaScriptCanOpenWindowsAutomatically = false }
public struct WKAudiovisualMediaTypes: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let all = Self(rawValue: .max)
}
@MainActor open class WKWebViewConfiguration: NSObject {
    open var websiteDataStore = WKWebsiteDataStore.default()
    open var limitsNavigationsToAppBoundDomains = false
    open var userContentController = WKUserContentController()
    open var preferences = WKPreferences()
    open var allowsInlineMediaPlayback = false
    open var allowsAirPlayForMediaPlayback = true
    open var mediaTypesRequiringUserActionForPlayback: WKAudiovisualMediaTypes = []
}
@MainActor open class WKWebView: UIView {
    public init(frame: CGRect, configuration: WKWebViewConfiguration) { super.init(frame: frame) }
    @available(*, unavailable) public required init?(coder: NSCoder) { nil }
    open weak var navigationDelegate: (any WKNavigationDelegate)?
    open weak var uiDelegate: (any WKUIDelegate)?
    open var scrollView: UIScrollView { UIScrollView(frame: .zero) }
    open var underPageBackgroundColor: UIColor!
    open var allowsLinkPreview = true
    open var allowsBackForwardNavigationGestures = false
    open var isInspectable = false
    open var canGoBack: Bool { false }
    open var url: URL? { nil }
    @discardableResult open func goBack() -> WKNavigation? { nil }
    @discardableResult open func reload() -> WKNavigation? { nil }
    @discardableResult open func load(_ request: URLRequest) -> WKNavigation? { nil }
    open func pauseAllMediaPlayback(completionHandler: (() -> Void)?) {}
    open func evaluateJavaScript(_ script: String,
                                 completionHandler: (@MainActor @Sendable (Any?, (any Error)?) -> Void)?) {}
}
@MainActor open class WKNavigation: NSObject {}
public enum WKNavigationType: Int { case linkActivated, formSubmitted, backForward, reload, other = -1 }
public enum WKNavigationActionPolicy: Int { case cancel, allow, download }
public enum WKNavigationResponsePolicy: Int { case cancel, allow, download }
@MainActor open class WKNavigationAction: NSObject {
    open var shouldPerformDownload: Bool { false }
    open var request: URLRequest { URLRequest(url: URL(string: "about:blank")!) }
    open var targetFrame: WKFrameInfo? { nil }
    open var sourceFrame: WKFrameInfo { .init() }
    open var navigationType: WKNavigationType { .other }
}
@MainActor open class WKNavigationResponse: NSObject {
    open var isForMainFrame: Bool { true }
    open var response: URLResponse { fatalError() }
    open var canShowMIMEType: Bool { true }
}
@MainActor public protocol WKNavigationDelegate: NSObjectProtocol {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async
        -> WKNavigationResponsePolicy
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!)
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!)
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError: any Error)
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error)
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView)
}
public enum WKMediaCaptureType: Int, Sendable { case camera, microphone, cameraAndMicrophone }
public enum WKPermissionDecision: Int, Sendable { case prompt, grant, deny }
@MainActor open class WKSecurityOrigin: NSObject {}
@MainActor public protocol WKUIDelegate: NSObjectProtocol {
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping @MainActor @Sendable (WKPermissionDecision) -> Void)
}
