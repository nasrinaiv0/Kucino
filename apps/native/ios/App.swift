import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private let cover = UIView()

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession,
               options connectionOptions: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.rootViewController = RecipeController()
        self.window = window
        window.makeKeyAndVisible()
    }

    func sceneWillResignActive(_ scene: UIScene) {
        guard let window else { return }
        cover.backgroundColor = RecipeController.surface
        cover.accessibilityViewIsModal = true
        cover.frame = window.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        window.addSubview(cover)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        cover.removeFromSuperview()
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        (window?.rootViewController as? RecipeController)?.leave()
    }
}

final class RecipeController: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var policy = Navigation(sources: [])
    private var page: WKWebView?
    private var voice: Voice?
    /// One for the app's whole life, so that it hears of purchases whatever page is loaded.
    private let shop = Shop()
    /// Lies exactly under the page, so what it measures is in the page's own points.
    private let room = Room()
    private var status: UIContentUnavailableView?
    /// When iOS last took the page's process away.
    private var lost = Date.distantPast
    /// The launch screen's colour, which is the page's own. White in between would be a flash.
    static let surface = UIColor(named: "Launch") ?? .systemBackground
    private lazy var statusTap = StatusTap { [weak self] in
        self?.page?.evaluateJavaScript("document.dispatchEvent(new Event('scroll-top'))",
                                       completionHandler: nil)
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = Self.surface
        start()
    }

    private func showStatus(_ configuration: UIContentUnavailableConfiguration) {
        status?.removeFromSuperview()
        let message = UIContentUnavailableView(configuration: configuration)
        message.isScrollEnabled = true
        message.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(message)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            message.topAnchor.constraint(equalTo: safe.topAnchor),
            message.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            message.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            message.trailingAnchor.constraint(equalTo: safe.trailingAnchor)
        ])
        status = message
        UIAccessibility.post(notification: .screenChanged, argument: nil)
    }

    private func start() {
        var loading = UIContentUnavailableConfiguration.loading()
        loading.text = String(localized: "Opening recipes")
        showStatus(loading)
        guard let rulesURL = Bundle.main.url(forResource: "Network", withExtension: "json"),
              let rules = try? String(contentsOf: rulesURL, encoding: .utf8),
              let linksURL = Bundle.main.url(forResource: "sources", withExtension: "txt"),
              let links = try? String(contentsOf: linksURL, encoding: .utf8)
        else { return unavailable() }

        policy = Navigation(sources: Set(links.split(separator: "\n").map(String.init)))
        WKContentRuleListStore.default().compileContentRuleList(
            forIdentifier: "KucinoNetwork",
            encodedContentRuleList: rules.replacingOccurrences(of: Navigation.localRule, with: Navigation.siteRule)
        ) { [weak self] list, _ in
            guard let self else { return }
            guard let list else { return self.unavailable() }
            self.loadRecipe(using: list)
        }
    }

    /// Allergies and diet live in the web store. The app promises that they stay on this phone, so the
    /// store stays out of the phone's iCloud backup. Saved recipes have their own iCloud copy.
    private func keepAnswersOutOfBackup() {
        let files = FileManager.default
        guard var store = files.urls(for: .libraryDirectory, in: .userDomainMask).first?
            .appendingPathComponent("WebKit", isDirectory: true)
        else { return }
        try? files.createDirectory(at: store, withIntermediateDirectories: true)
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? store.setResourceValues(values)
    }

    private func loadRecipe(using rules: WKContentRuleList) {
        guard let home = URL(string: Navigation.home) else { return unavailable() }
        keepAnswersOutOfBackup()
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.limitsNavigationsToAppBoundDomains = true
        config.userContentController.add(rules)
        if Glass.isOffered {
            config.userContentController.addScriptMessageHandler(Glass(), contentWorld: .page, name: Glass.name)
        }
        config.userContentController.add(Shell(room: room), name: Shell.name)
        let voice = Voice()
        config.userContentController.add(voice, name: Voice.name)
        config.userContentController.add(shop, name: Shop.name)
        let cloud = Cloud.isOffered ? Cloud() : nil
        if let cloud {
            config.userContentController.addScriptMessageHandler(cloud, contentWorld: .page, name: Cloud.name)
        }
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.allowsInlineMediaPlayback = true
        config.allowsAirPlayForMediaPlayback = false
        config.mediaTypesRequiringUserActionForPlayback = .all
        #if KUCINO_PICTURES
        Pictures.prepare(config)
        let opening = Pictures.opening(home)
        #else
        let opening = home
        #endif
        let web = WKWebView(frame: view.bounds, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.underPageBackgroundColor = Self.surface
        // Until the page has drawn, the web view shows what is behind it and not its own white.
        web.isOpaque = false
        web.backgroundColor = Self.surface
        // The recipe viewport uses viewport-fit=cover and CSS safe-area insets.
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.keyboardDismissMode = .interactive
        web.scrollView.scrollsToTop = false
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = true
        web.isInspectable = false
        page = web
        cloud?.watch(web)
        voice.serve(web)
        shop.serve(web)
        self.voice = voice
        view.insertSubview(web, at: 0)
        room.frame = view.bounds
        view.insertSubview(room, belowSubview: web)
        statusTap.frame = view.bounds
        view.insertSubview(statusTap, belowSubview: web)
        #if KUCINO_PICTURES
        Pictures.watch(web, in: view)
        #endif
        web.load(URLRequest(url: opening, timeoutInterval: 15))
    }

    func leave() {
        // A return to the app must never restart audio or change a timer.
        voice?.leave()
        page?.pauseAllMediaPlayback(completionHandler: nil)
    }

    override func accessibilityPerformEscape() -> Bool {
        guard presentedViewController == nil, page?.canGoBack == true else { return false }
        page?.goBack()
        return true
    }

    override var keyCommands: [UIKeyCommand]? {
        guard presentedViewController == nil, page?.canGoBack == true else { return nil }
        let back = UIKeyCommand(input: "[", modifierFlags: .command, action: #selector(goBack))
        back.discoverabilityTitle = String(localized: "Back")
        return [back]
    }

    @objc private func goBack() {
        if page?.canGoBack == true { page?.goBack() }
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async
        -> WKNavigationActionPolicy {
        guard webView === page, !action.shouldPerformDownload,
              let url = action.request.url else { return .cancel }
        let decision = policy.decide(
            url.absoluteString,
            main: action.targetFrame?.isMainFrame == true,
            get: action.request.httpMethod == "GET",
            tapped: action.navigationType == .linkActivated && action.sourceFrame.isMainFrame
                && Navigation.isPage(webView.url?.absoluteString ?? "")
        )
        switch decision {
        case .page: return .allow
        // Without a target frame this would be a new window, which the app does not open.
        case .player: return action.targetFrame == nil ? .cancel : .allow
        case .source:
            confirmExternal(url)
            return .cancel
        case .block: return .cancel
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async
        -> WKNavigationResponsePolicy {
        guard webView === page else { return .cancel }
        guard response.isForMainFrame else {
            let url = response.response.url?.absoluteString ?? ""
            return Navigation.isPlayer(url) && response.canShowMIMEType ? .allow : .cancel
        }
        guard let http = response.response as? HTTPURLResponse,
              Navigation.isPage(http.url?.absoluteString ?? ""),
              (200..<300).contains(http.statusCode),
              http.mimeType == "text/html", response.canShowMIMEType
        else {
            unavailable()
            return .cancel
        }
        return .allow
    }

    private func confirmExternal(_ url: URL) {
        guard presentedViewController == nil else { return }
        let alert = UIAlertController(
            title: String(localized: "Open this source in your browser?"),
            message: url.absoluteString, preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: String(localized: "Cancel"), style: .cancel))
        alert.addAction(UIAlertAction(title: String(localized: "Open"), style: .default) { _ in
            UIApplication.shared.open(url)
        })
        present(alert, animated: !UIAccessibility.isReduceMotionEnabled)
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        guard webView === page else { return }
        // A page that loads again knows nothing of what was being said or cooked.
        voice?.close()
        UIApplication.shared.isIdleTimerDisabled = false
        status?.removeFromSuperview()
        status = nil
        UIAccessibility.post(notification: .screenChanged, argument: nil)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // The page covers everything now, so nothing has to be blended with what is behind it.
        if webView === page { webView.isOpaque = true }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                 withError error: Error) {
        navigationFailed(webView, error)
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        navigationFailed(webView, error)
    }

    private func navigationFailed(_ webView: WKWebView, _ error: Error) {
        guard webView === page else { return }
        let failure = error as NSError
        if failure.domain == NSURLErrorDomain && failure.code == NSURLErrorCancelled { return }
        #if KUCINO_PICTURES
        Pictures.fault("The page did not load: \(failure.localizedDescription) (\(failure.domain) \(failure.code))")
        #endif
        unavailable()
    }

    /// iOS takes the page's process away when memory runs short, mostly while the app is out of
    /// sight. The page opens again by itself where it was. Twice within a minute is a page that
    /// cannot stay, and then the person is asked.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        guard webView === page else { return }
        #if KUCINO_PICTURES
        Pictures.fault("iOS took the page's process away")
        #endif
        let before = lost
        lost = Date()
        guard lost.timeIntervalSince(before) > 60, let home = URL(string: Navigation.home)
        else { return unavailable() }
        voice?.close()
        UIApplication.shared.isIdleTimerDisabled = false
        webView.isOpaque = false
        if webView.url == nil { webView.load(URLRequest(url: home, timeoutInterval: 15)) }
        else { webView.reload() }
    }

    /// Only the app's own voice control uses the microphone. No web page may, the video
    /// player's included.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping @MainActor @Sendable (WKPermissionDecision) -> Void) {
        decisionHandler(.deny)
    }

    private func unavailable() {
        #if KUCINO_PICTURES
        Pictures.fault("The app says: Recipes unavailable")
        #endif
        UIApplication.shared.isIdleTimerDisabled = false
        voice?.close()
        voice = nil
        page?.navigationDelegate = nil
        page?.removeFromSuperview()
        page = nil
        var error = UIContentUnavailableConfiguration.empty()
        error.image = UIImage(systemName: "book.closed")
        error.text = String(localized: "Recipes unavailable")
        error.secondaryText = String(localized: "Check your internet connection.")
        error.button = .filled()
        error.button.title = String(localized: "Try again")
        error.button.buttonSize = .large
        error.button.baseBackgroundColor = .label
        error.button.baseForegroundColor = .systemBackground
        error.buttonProperties.primaryAction = UIAction { [weak self] _ in self?.start() }
        showStatus(error)
    }
}
