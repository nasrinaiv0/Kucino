import UIKit
import WebKit

/// Tells the page where iOS stands bars at the side of an iPhone Duo, how far the camera and the
/// clock reach down there, and where the screen bends while it is half open.
///
/// WebKit has the bend only behind a switch (Safari 27.1), and nothing of the bars. This view is
/// empty, lies under the page and has its size, so UIKit measures here in the page's own points.
/// Before iOS 27.1 there is nothing to tell, and the page goes by the shape of its window.
@MainActor
final class Room: UIView {
    /// The page that has asked. It is told again whenever something changes.
    private weak var page: WKWebView?
    private var said = ""
    /// Follows the place iOS keeps for a bar. Only its upper edge is read.
    private let post = UIView()
    private var held: [NSLayoutConstraint] = []
    private var edge: NSDirectionalRectEdge = []
    /// As wide as the page's own strip of tabs (`--strip` in apps/mobile/styles/room.css).
    private static let strip: CGFloat = 72

    init() {
        super.init(frame: .zero)
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        isUserInteractionEnabled = false
        accessibilityElementsHidden = true
        post.translatesAutoresizingMaskIntoConstraints = false
        addSubview(post)
        #if compiler(>=6.4)
        if #available(iOS 27.1, *) {
            registerForTraitChanges(UITraitCollection.systemTraitsAffectingVerticalBarEdge) { (self: Self, _) in
                self.setNeedsUpdateConstraints()
            }
        }
        #endif
    }

    @available(*, unavailable)
    required init?(coder: NSCoder) { fatalError("Made in code only") }

    /// Without it UIKit may never call `updateConstraints`.
    override class var requiresConstraintBasedLayout: Bool { true }

    func tell(_ page: WKWebView) {
        self.page = page
        said = ""
        speak()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        speak()
    }

    override func safeAreaInsetsDidChange() {
        super.safeAreaInsetsDidChange()
        setNeedsLayout()
    }

    private func speak() {
        guard let page else { return }
        let word = measured().text
        guard word != said else { return }
        said = word
        page.evaluateJavaScript("document.dispatchEvent(new CustomEvent('kucino-room', { detail: '\(word)' }))",
                                completionHandler: nil)
    }

    private func measured() -> RoomWord {
        #if compiler(>=6.4)
        if #available(iOS 27.1, *) { return measuredOnDuo() }
        #endif
        return RoomWord()
    }

    override func updateConstraints() {
        #if compiler(>=6.4)
        if #available(iOS 27.1, *) {
            // UIKit remembers what is read in here and comes back when a region changes.
            _ = reservedRegions(kind: .occlusion)
            _ = reservedRegions(kind: .division)
            follow(traitCollection.verticalBarEdge)
            setNeedsLayout()
        }
        #endif
        super.updateConstraints()
    }

    // Xcode 27.1 or later. Xcode 27.0 has the same compiler and lacks these names, so it cannot
    // build this file; Xcode 26 leaves it out.
    #if compiler(>=6.4)
    @available(iOS 27.1, *)
    private func measuredOnDuo() -> RoomWord {
        // iOS names the edge by the way the language runs. The page wants the side as it is seen.
        let turned = effectiveUserInterfaceLayoutDirection == .rightToLeft
        let side: RoomWord.Side? = switch traitCollection.verticalBarEdge {
        case .leading: turned ? .right : .left
        case .trailing: turned ? .left : .right
        default: nil
        }
        return RoomWord(side: side, bar: edge.isEmpty ? 0 : Double(post.frame.minY),
                        covers: reservedRegions(kind: .occlusion).map(\.frame),
                        // Only an active division is given, so none while the screen lies flat.
                        bend: reservedRegions(kind: .division).first?.frame,
                        above: Double(safeAreaInsets.top), size: bounds.size)
    }

    @available(iOS 27.1, *)
    private func follow(_ bars: UIVerticalBarEdge) {
        let now: NSDirectionalRectEdge = switch bars {
        case .leading: .leading
        case .trailing: .trailing
        default: []
        }
        guard now != edge else { return }
        edge = now
        NSLayoutConstraint.deactivate(held)
        held = []
        guard !now.isEmpty else { return }
        let place = layoutGuide(for: .bar(onEdge: now, extent: Self.strip))
        held = [
            post.topAnchor.constraint(equalTo: place.topAnchor),
            post.centerXAnchor.constraint(equalTo: place.centerXAnchor),
            post.widthAnchor.constraint(equalToConstant: 0),
            post.heightAnchor.constraint(equalToConstant: 0)
        ]
        NSLayoutConstraint.activate(held)
    }
    #endif
}
