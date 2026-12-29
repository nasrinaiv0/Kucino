// Stand-in for the parts of UIKit that the app uses, written from Apple's documentation, so
// that Linux can check names, types and availability. It does nothing. A pass here is not a
// compile against Apple's SDK, and an error in this file would hide one in the app.
@_exported import Foundation

public struct Selector: Sendable { public init(_ name: String) {} }
@MainActor open class UIResponder: NSObject {
    open var keyCommands: [UIKeyCommand]? { nil }
    open func accessibilityPerformEscape() -> Bool { false }
}
public protocol UICoordinateSpace {}

// MARK: Life cycle
@MainActor public protocol UIApplicationDelegate: NSObjectProtocol {}
extension UIApplicationDelegate { public static func main() {} }
@MainActor open class UIApplication: UIResponder {
    public enum State: Int { case active, inactive, background }
    open var applicationState: State { .active }
    open var isIdleTimerDisabled: Bool { get { false } set {} }
    public struct OpenExternalURLOptionsKey: Hashable, Sendable {}
    public static var shared: UIApplication { UIApplication() }
    open func open(_ url: URL, options: [OpenExternalURLOptionsKey: Any] = [:],
                   completionHandler: (@MainActor @Sendable (Bool) -> Void)? = nil) {}
}
@MainActor open class UISceneSession: NSObject {}
@MainActor open class UIScene: UIResponder { public class ConnectionOptions: NSObject {} }
@MainActor open class UIWindowScene: UIScene {}
@MainActor public protocol UISceneDelegate: NSObjectProtocol {}
@MainActor public protocol UIWindowSceneDelegate: UISceneDelegate {}
@MainActor open class UIWindow: UIView {
    public init(windowScene: UIWindowScene) { super.init(frame: .zero) }
    @available(*, unavailable) public required init?(coder: NSCoder) { nil }
    open var rootViewController: UIViewController?
    open var windowScene: UIWindowScene? { nil }
    open func makeKeyAndVisible() {}
}
@MainActor open class UIViewController: UIResponder {
    public override init() {}
    open var view: UIView! = UIView(frame: .zero)
    open var presentedViewController: UIViewController? { nil }
    open func viewDidLoad() {}
    open func present(_ controller: UIViewController, animated: Bool, completion: (() -> Void)? = nil) {}
}

// MARK: Views
public enum UIUserInterfaceStyle: Int, Sendable { case unspecified, light, dark }
@MainActor open class UIView: UIResponder {
    public struct AutoresizingMask: OptionSet, Sendable {
        public let rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let flexibleWidth = Self(rawValue: 2)
        public static let flexibleHeight = Self(rawValue: 16)
    }
    public init(frame: CGRect) { self.frame = frame }
    public convenience override init() { self.init(frame: .zero) }
    public required init?(coder: NSCoder) { nil }
    open var frame: CGRect
    open var bounds = CGRect.zero
    open var subviews: [UIView] { [] }
    open var superview: UIView? { nil }
    open var window: UIWindow? { nil }
    open var backgroundColor: UIColor?
    open var isOpaque = true
    open var tintColor: UIColor!
    open var autoresizingMask: AutoresizingMask = []
    open var translatesAutoresizingMaskIntoConstraints = true
    open var isUserInteractionEnabled = true
    open var overrideUserInterfaceStyle = UIUserInterfaceStyle.unspecified
    open var safeAreaLayoutGuide: UILayoutGuide { UILayoutGuide() }
    open var topAnchor: NSLayoutYAxisAnchor { .init() }
    open var bottomAnchor: NSLayoutYAxisAnchor { .init() }
    open var leadingAnchor: NSLayoutXAxisAnchor { .init() }
    open var trailingAnchor: NSLayoutXAxisAnchor { .init() }
    open var accessibilityIdentifier: String?
    open func addSubview(_ view: UIView) {}
    open func insertSubview(_ view: UIView, at index: Int) {}
    open func insertSubview(_ view: UIView, belowSubview other: UIView) {}
    open func removeFromSuperview() {}
    open func didMoveToSuperview() {}
    open func layoutSubviews() {}
    open func updateConstraints() {}
    open func setNeedsUpdateConstraints() {}
    open func setNeedsLayout() {}
    open func safeAreaInsetsDidChange() {}
    open class var requiresConstraintBasedLayout: Bool { false }
    open var safeAreaInsets: UIEdgeInsets { UIEdgeInsets() }
    open var effectiveUserInterfaceLayoutDirection: UIUserInterfaceLayoutDirection { madeUpTurned ? .rightToLeft : .leftToRight }
    open var traitCollection: UITraitCollection { UITraitCollection(edge: madeUpEdge) }
    open var centerXAnchor: NSLayoutXAxisAnchor { .init() }
    open var widthAnchor: NSLayoutDimension { .init() }
    open var heightAnchor: NSLayoutDimension { .init() }
    /// Not UIKit's: what RoomTest puts in the way of a view.
    public var madeUpRegions: [(kind: Int, frame: CGRect)] = []
    public var madeUpEdge = 0
    public var madeUpTurned = false
    public static func performWithoutAnimation(_ change: () -> Void) { change() }
    @available(iOS 26.0, *) open var cornerConfiguration: UICornerConfiguration {
        get { UICornerConfiguration() } set {}
    }
}
extension NSObject {
    @MainActor public var isAccessibilityElement: Bool { get { false } set {} }
    @MainActor public var accessibilityLabel: String? { get { nil } set {} }
    @MainActor public var accessibilityElementsHidden: Bool { get { false } set {} }
    @MainActor public var accessibilityViewIsModal: Bool { get { false } set {} }
}
@MainActor public class NSLayoutAnchor<Kind>: NSObject {
    public func constraint(equalTo other: NSLayoutAnchor<Kind>) -> NSLayoutConstraint { .init() }
}
@MainActor public final class NSLayoutYAxisAnchor: NSLayoutAnchor<Int> {}
@MainActor public final class NSLayoutXAxisAnchor: NSLayoutAnchor<Double> {}
@MainActor public final class NSLayoutDimension: NSLayoutAnchor<Bool> {
    public func constraint(equalToConstant constant: CGFloat) -> NSLayoutConstraint { .init() }
}
@MainActor public final class NSLayoutConstraint: NSObject {
    public static func deactivate(_ constraints: [NSLayoutConstraint]) {}
    public static func activate(_ constraints: [NSLayoutConstraint]) {}
}
@MainActor public final class UILayoutGuide: NSObject {
    public let topAnchor = NSLayoutYAxisAnchor(), bottomAnchor = NSLayoutYAxisAnchor()
    public let leadingAnchor = NSLayoutXAxisAnchor(), trailingAnchor = NSLayoutXAxisAnchor()
    public let centerXAnchor = NSLayoutXAxisAnchor()
}
@MainActor public protocol UIScrollViewDelegate: NSObjectProtocol {
    func scrollViewShouldScrollToTop(_ scrollView: UIScrollView) -> Bool
}
@MainActor open class UIScrollView: UIView {
    public enum ContentInsetAdjustmentBehavior: Int { case automatic, scrollableAxes, never, always }
    public enum KeyboardDismissMode: Int { case none, onDrag, interactive }
    open weak var delegate: (any UIScrollViewDelegate)?
    open var contentSize = CGSize.zero
    open var contentOffset = CGPoint.zero
    open var isScrollEnabled = true
    open var scrollsToTop = true
    open var showsVerticalScrollIndicator = true
    open var contentInsetAdjustmentBehavior = ContentInsetAdjustmentBehavior.automatic
    open var keyboardDismissMode = KeyboardDismissMode.none
}

// MARK: iPhone Duo. Apple's pages for each of these names were read on 29 December 2026.
public struct UIEdgeInsets: Hashable, Sendable {
    public init(top: CGFloat = 0, left: CGFloat = 0, bottom: CGFloat = 0, right: CGFloat = 0) {
        self.top = top; self.left = left; self.bottom = bottom; self.right = right
    }
    public var top, left, bottom, right: CGFloat
}
public enum UIUserInterfaceLayoutDirection: Int, Sendable { case leftToRight, rightToLeft }
public struct NSDirectionalRectEdge: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let top = Self(rawValue: 1), leading = Self(rawValue: 2)
    public static let bottom = Self(rawValue: 4), trailing = Self(rawValue: 8)
}
public protocol UITraitDefinition {}
public typealias UITrait = any UITraitDefinition.Type
@available(iOS 27.1, *) public enum UIVerticalBarEdge: Int, Sendable { case unspecified, leading, trailing }
open class UITraitCollection: NSObject, @unchecked Sendable {
    fileprivate let edge: Int
    fileprivate init(edge: Int) { self.edge = edge }
    @available(iOS 27.1, *) open var verticalBarEdge: UIVerticalBarEdge { .init(rawValue: edge)! }
    @available(iOS 27.1, *) public static var systemTraitsAffectingVerticalBarEdge: [UITrait] { [] }
}
@MainActor public protocol UITraitEnvironment: NSObjectProtocol {}
public protocol UITraitChangeRegistration {}
private struct Registration: UITraitChangeRegistration {}
@MainActor public protocol UITraitChangeObservable {
    typealias TraitChangeHandler<Watched> = @MainActor (Watched, UITraitCollection) -> Void
}
extension UITraitChangeObservable {
    @discardableResult public func registerForTraitChanges<Watched: UITraitEnvironment>(
        _ traits: [UITrait], handler: @escaping TraitChangeHandler<Watched>) -> any UITraitChangeRegistration {
        Registration()
    }
}
extension UIView: UITraitEnvironment, UITraitChangeObservable {
    @available(iOS 26.0, *) public struct LayoutRegion: Hashable, Sendable {
        @available(iOS 27.1, *) public static func bar(onEdge edge: NSDirectionalRectEdge, extent: CGFloat)
            -> LayoutRegion { LayoutRegion() }
    }
    @available(iOS 26.0, *) public func layoutGuide(for region: LayoutRegion) -> UILayoutGuide { UILayoutGuide() }
    @available(iOS 27.1, *) public struct ReservedRegion: Sendable {
        public struct Kind: Hashable, Sendable {
            fileprivate let number: Int
            public static let occlusion = Kind(number: 0), division = Kind(number: 1)
        }
        public struct QueryOptions: OptionSet, Sendable {
            public let rawValue: Int
            public init(rawValue: Int) { self.rawValue = rawValue }
            public static let includeInactive = Self(rawValue: 1)
        }
        public let frame: CGRect
    }
    @available(iOS 27.1, *) public func reservedRegions(kind: ReservedRegion.Kind,
                                                        options: ReservedRegion.QueryOptions = [])
        -> [ReservedRegion] {
        madeUpRegions.filter { $0.kind == kind.number }.map { ReservedRegion(frame: $0.frame) }
    }
}

// MARK: Colour and glass
open class UIColor: NSObject, @unchecked Sendable {
    public init(red: CGFloat, green: CGFloat, blue: CGFloat, alpha: CGFloat) {}
    public init?(named name: String) {}
    public static var systemBackground: UIColor { .init(red: 1, green: 1, blue: 1, alpha: 1) }
    public static var label: UIColor { .init(red: 0, green: 0, blue: 0, alpha: 1) }
}
@MainActor open class UIVisualEffect: NSObject {}
@MainActor open class UIVisualEffectView: UIView {
    public init(effect: UIVisualEffect?) { self.effect = effect; super.init(frame: .zero) }
    @available(*, unavailable) public required init?(coder: NSCoder) { nil }
    open var effect: UIVisualEffect?
}
@available(iOS 26.0, *) @MainActor open class UIGlassEffect: UIVisualEffect {
    public enum Style: Int { case regular, clear }
    public init(style: Style) {}
    open var tintColor: UIColor?
}
// Apple's page for the type, read 28 December 2026: `static func fixed(Double) -> UICornerRadius`.
@available(iOS 26.0, *) public struct UICornerRadius: Sendable {
    public static func fixed(_ radius: Double) -> UICornerRadius { UICornerRadius() }
}
@available(iOS 26.0, *) public struct UICornerConfiguration: Sendable {
    public static func corners(topLeftRadius: UICornerRadius?, topRightRadius: UICornerRadius?,
                               bottomLeftRadius: UICornerRadius?, bottomRightRadius: UICornerRadius?)
        -> Self { Self() }
}

// MARK: Feedback
@MainActor open class UIFeedbackGenerator: NSObject {
    public override init() {}
    @available(iOS 17.5, *) public init(view: UIView) {}
}
@MainActor open class UISelectionFeedbackGenerator: UIFeedbackGenerator {
    open func selectionChanged() {}
}
@MainActor open class UINotificationFeedbackGenerator: UIFeedbackGenerator {
    public enum FeedbackType: Int { case success, warning, error }
    open func notificationOccurred(_ notificationType: FeedbackType) {}
}
@MainActor open class UIImpactFeedbackGenerator: UIFeedbackGenerator {
    public enum FeedbackStyle: Int { case light, medium, heavy, soft, rigid }
    @available(iOS, introduced: 10.0, deprecated: 27.0) public init(style: FeedbackStyle) { super.init() }
    @available(iOS 17.5, *) public init(style: FeedbackStyle, view: UIView) { super.init(view: view) }
    open func impactOccurred() {}
}

// MARK: Controls and messages
open class UIImage: NSObject, @unchecked Sendable { public init?(systemName: String) {} }
@MainActor open class UIAction: NSObject {
    public typealias Handler = @MainActor (UIAction) -> Void
    public init(title: String = "", handler: @escaping Handler) {}
}
@MainActor open class UIKeyCommand: NSObject {
    public struct Flags: OptionSet, Sendable {
        public let rawValue: Int
        public init(rawValue: Int) { self.rawValue = rawValue }
        public static let command = Self(rawValue: 1 << 20)
    }
    public init(input: String, modifierFlags: Flags, action: Selector) {}
    open var discoverabilityTitle: String?
}
@MainActor open class UIAlertAction: NSObject {
    public enum Style: Int { case `default`, cancel, destructive }
    public init(title: String?, style: Style, handler: ((UIAlertAction) -> Void)? = nil) {}
}
@MainActor open class UIAlertController: UIViewController {
    public enum Style: Int { case actionSheet, alert }
    public init(title: String?, message: String?, preferredStyle: Style) {}
    open func addAction(_ action: UIAlertAction) {}
}
@MainActor public enum UIAccessibility {
    public struct Notification: Sendable { public static let screenChanged = Notification() }
    public static var isReduceMotionEnabled: Bool { false }
    public static func post(notification: Notification, argument: Any?) {}
}
public struct UIButtonConfiguration {
    public enum Size { case mini, small, medium, large }
    public static func filled() -> Self { Self() }
    public var title: String?
    public var buttonSize = Size.medium
    public var baseBackgroundColor: UIColor?
    public var baseForegroundColor: UIColor?
}
public struct UIContentUnavailableConfiguration {
    public struct ButtonProperties { public var primaryAction: UIAction? }
    public static func loading() -> Self { Self() }
    public static func empty() -> Self { Self() }
    public var image: UIImage?
    public var text: String?
    public var secondaryText: String?
    public var button = UIButtonConfiguration()
    public var buttonProperties = ButtonProperties()
}
@MainActor open class UIContentUnavailableView: UIView {
    public init(configuration: UIContentUnavailableConfiguration) { super.init(frame: .zero) }
    @available(*, unavailable) public required init?(coder: NSCoder) { nil }
    open var isScrollEnabled = false
}

// MARK: Foundation parts that Linux lacks
public let NSUbiquitousKeyValueStoreChangeReasonKey = "NSUbiquitousKeyValueStoreChangeReasonKey"
public var NSUbiquitousKeyValueStoreAccountChange: Int { 3 }
public var NSUbiquitousKeyValueStoreQuotaViolationChange: Int { 2 }
open class NSUbiquitousKeyValueStore: NSObject, @unchecked Sendable {
    public static let didChangeExternallyNotification = NSNotification.Name("changed")
    public static let `default` = NSUbiquitousKeyValueStore()
    open func string(forKey key: String) -> String? { nil }
    open func set(_ value: String?, forKey key: String) {}
    @discardableResult open func synchronize() -> Bool { true }
}
extension String { public init(localized key: String) { self = key } }
