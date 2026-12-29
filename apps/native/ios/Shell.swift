import UIKit
import WebKit

extension WKScriptMessage {
    /// The video player's frame can reach every handler too, and must get nothing from them.
    var isFromPage: Bool {
        frameInfo.isMainFrame && Navigation.isPage(frameInfo.request.url?.absoluteString ?? "")
    }
}

/// Gives the page the parts of iOS that a web page cannot reach: a knock in the hand, the
/// person's accent in the text cursor and selection, and a status bar that suits the theme.
@MainActor
final class Shell: NSObject, WKScriptMessageHandler {
    static let name = "shell"
    private let room: Room

    init(room: Room) { self.room = room }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.isFromPage, let order = ShellOrder(message.body), let page = message.webView
        else { return }
        switch order {
        case .touch(.tick): tick(page)
        case .touch(.tap): tap(page)
        case .touch(.done): done(page)
        case let .look(theme, accent): dress(page.window, theme, accent)
        case let .awake(on): UIApplication.shared.isIdleTimerDisabled = on
        case .room: room.tell(page)
        }
    }

    // Kept, because each one made for a view stays attached to it. iOS keeps them silent by
    // itself where there is no motor or the person turned this off.
    private var ticker: UISelectionFeedbackGenerator?
    private var tapper: UIImpactFeedbackGenerator?
    private var teller: UINotificationFeedbackGenerator?

    private func tick(_ page: UIView) {
        if ticker == nil {
            if #available(iOS 17.5, *) { ticker = UISelectionFeedbackGenerator(view: page) }
            else { ticker = UISelectionFeedbackGenerator() }
        }
        ticker?.selectionChanged()
    }

    private func tap(_ page: UIView) {
        if tapper == nil {
            if #available(iOS 17.5, *) { tapper = UIImpactFeedbackGenerator(style: .light, view: page) }
            else { tapper = UIImpactFeedbackGenerator(style: .light) }
        }
        tapper?.impactOccurred()
    }

    private func done(_ page: UIView) {
        if teller == nil {
            if #available(iOS 17.5, *) { teller = UINotificationFeedbackGenerator(view: page) }
            else { teller = UINotificationFeedbackGenerator() }
        }
        teller?.notificationOccurred(.success)
    }

    private func dress(_ window: UIWindow?, _ theme: ShellOrder.Theme, _ accent: UInt32) {
        let part = { (shift: UInt32) in CGFloat(accent >> shift & 0xff) / 255 }
        window?.tintColor = UIColor(red: part(16), green: part(8), blue: part(0), alpha: 1)
        // With "system" the page goes on hearing from iOS when evening comes.
        window?.overrideUserInterfaceStyle = switch theme {
        case .system: .unspecified
        case .light: .light
        case .dark: .dark
        }
    }
}

/// Hears a tap on the status bar. The page scrolls inside itself, so its own scroll view never
/// moves. This empty one lies under it, one point down, and passes the tap on.
@MainActor
final class StatusTap: UIScrollView, UIScrollViewDelegate {
    private let tapped: () -> Void

    init(_ tapped: @escaping () -> Void) {
        self.tapped = tapped
        super.init(frame: .zero)
        delegate = self
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        contentInsetAdjustmentBehavior = .never
        showsVerticalScrollIndicator = false
        accessibilityElementsHidden = true
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Made in code only") }

    override func layoutSubviews() {
        super.layoutSubviews()
        contentSize = CGSize(width: bounds.width, height: bounds.height + 1)
        if contentOffset.y != 1 { contentOffset.y = 1 }
    }

    func scrollViewShouldScrollToTop(_ scrollView: UIScrollView) -> Bool {
        tapped()
        return false
    }
}
