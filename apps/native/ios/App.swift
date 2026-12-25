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
        cover.backgroundColor = .systemBackground
        cover.accessibilityViewIsModal = true
        cover.frame = window.bounds
        cover.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        window.addSubview(cover)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        cover.removeFromSuperview()
    }

    func sceneDidEnterBackground(_ scene: UIScene) {
        (window?.rootViewController as? RecipeController)?.pauseMedia()
    }
}

final class RecipeController: UIViewController, WKNavigationDelegate {
    private var policy = Navigation(sources: [])
    private var page: WKWebView?
    private var status: UIContentUnavailableView?

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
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
            forIdentifier: "KucinoLoopback", encodedContentRuleList: rules
        ) { [weak self] list, _ in
            guard let self else { return }
            guard let list else { return self.unavailable() }
            self.loadRecipe(using: list)
        }
    }

    private func loadRecipe(using rules: WKContentRuleList) {
        guard let home = URL(string: Navigation.home) else { return unavailable() }
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.limitsNavigationsToAppBoundDomains = true
        config.userContentController.add(rules)
        config.userContentController.addScriptMessageHandler(Glass(), contentWorld: .page, name: Glass.name)
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        config.allowsInlineMediaPlayback = true
        config.allowsAirPlayForMediaPlayback = false
        config.mediaTypesRequiringUserActionForPlayback = .all
        let web = WKWebView(frame: view.bounds, configuration: config)
        web.navigationDelegate = self
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.underPageBackgroundColor = .systemBackground
        // The recipe viewport uses viewport-fit=cover and CSS safe-area insets.
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.scrollView.keyboardDismissMode = .interactive
        web.allowsLinkPreview = false
        web.allowsBackForwardNavigationGestures = true
        web.isInspectable = false
        page = web
        view.insertSubview(web, at: 0)
        web.load(URLRequest(url: home, timeoutInterval: 15))
    }

    func pauseMedia() {
        // A return to the app must never restart audio or change a timer.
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
        status?.removeFromSuperview()
        status = nil
        UIAccessibility.post(notification: .screenChanged, argument: nil)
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
        unavailable()
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        if webView === page { unavailable() }
    }

    private func unavailable() {
        page?.navigationDelegate = nil
        page?.removeFromSuperview()
        page = nil
        var error = UIContentUnavailableConfiguration.empty()
        error.image = UIImage(systemName: "book.closed")
        error.text = String(localized: "Recipes unavailable")
        error.secondaryText = String(localized: "Check that the local demo server is running.")
        error.button = .filled()
        error.button.title = String(localized: "Try again")
        error.button.buttonSize = .large
        error.button.baseBackgroundColor = .label
        error.button.baseForegroundColor = .systemBackground
        error.buttonProperties.primaryAction = UIAction { [weak self] _ in self?.start() }
        showStatus(error)
    }
}
