import UIKit
import WebKit

/// Puts Apple's glass under the parts of the page that ask for it, on iOS 26 and later.
///
/// WebKit shows every scrolling box of a page as a scroll view. The page makes one such box
/// under each sheet, bar and field, so a view placed in it lies above the page and below the
/// surface's own words. This uses public UIKit calls only. When a box cannot be found the
/// answer is false and the page keeps the glass it draws itself.
@MainActor
final class Glass: NSObject, WKScriptMessageHandlerWithReply {
    static let name = "glass"
    /// Older iPhones have no such glass. The page is not offered it there, and so makes no
    /// boxes for it: each would be one more scrolling layer under every bar and button.
    static var isOffered: Bool {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) { return true }
        #endif
        return false
    }
    /// WebKit shows a new box a few frames after the page makes it.
    private static let frames = 15
    private static let frame: UInt64 = 16_000_000

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) async -> (Any?, String?) {
        guard message.isFromPage, let order = GlassOrder(message.body), let page = message.webView
        else { return (false, nil) }
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            for _ in 0..<Self.frames {
                if let box = Self.box(in: page.scrollView, height: order.height) {
                    Self.fill(box, order, page)
                    return (true, nil)
                }
                try? await Task.sleep(nanoseconds: Self.frame)
            }
        }
        #endif
        return (false, nil)
    }

    private static func box(in view: UIView, height: Double) -> UIScrollView? {
        for child in view.subviews {
            if let box = child as? UIScrollView, abs(box.contentSize.height - height) < 1 { return box }
            if let box = box(in: child, height: height) { return box }
        }
        return nil
    }

    #if compiler(>=6.2)
    @available(iOS 26.0, *)
    private static func fill(_ box: UIScrollView, _ order: GlassOrder, _ page: WKWebView) {
        let glass = UIGlassEffect(style: .regular)
        glass.tintColor = UIColor(red: order.tint[0], green: order.tint[1], blue: order.tint[2],
                                  alpha: order.tint[3])
        let pane = box.subviews.lazy.compactMap { $0 as? Pane }.first ?? Pane(effect: nil)
        let corner = UICornerRadius(floatLiteral: order.radius)
        pane.cornerConfiguration = .corners(topLeftRadius: corner, topRightRadius: corner,
                                            bottomLeftRadius: corner, bottomRightRadius: corner)
        pane.overrideUserInterfaceStyle = order.dark ? .dark : .light
        if pane.superview == nil {
            pane.page = page
            pane.isUserInteractionEnabled = false
            pane.accessibilityElementsHidden = true
            pane.frame = CGRect(origin: .zero, size: box.bounds.size)
            pane.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            box.isScrollEnabled = false
            box.insertSubview(pane, at: 0)
        }
        // The page draws its glass until this moment, so the real one must not fade in.
        UIView.performWithoutAnimation { pane.effect = glass }
    }

    @available(iOS 26.0, *)
    private final class Pane: UIVisualEffectView {
        weak var page: WKWebView?

        /// WebKit may rebuild a box and drop what it does not know. The page then asks again.
        override func didMoveToSuperview() {
            super.didMoveToSuperview()
            guard superview == nil else { return }
            page?.evaluateJavaScript("document.dispatchEvent(new Event('glass-lost'))",
                                     completionHandler: nil)
        }
    }
    #endif
}
