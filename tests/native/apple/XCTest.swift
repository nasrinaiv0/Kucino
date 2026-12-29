// Stand-in for the parts of XCTest, its user interface tests and Core Graphics that
// tests/native/pictures uses. See UIKit.swift beside it.
@_exported import Foundation

open class XCTestCase: NSObject { public override init() {} }
public func XCTFail(_ words: String = "") {}
public func XCTUnwrap<T>(_ value: T?, _ words: String = "") throws -> T { value! }
public func XCTSkipUnless(_ condition: Bool, _ words: String = "") throws {}

@MainActor public final class XCUIDevice {
    public static var shared: XCUIDevice { XCUIDevice() }
    public var orientation = UIDeviceOrientation.unknown
    // Apple's pages, read on 29 December 2026: from Xcode 27.3, the angle in radians.
    public nonisolated var hinge: XCUIHinge? { nil }
}
@MainActor public final class XCUIHinge { public var angle: CGFloat { get { 0 } set {} } }
public enum UIDeviceOrientation: Int { case unknown, portrait, portraitUpsideDown, landscapeLeft, landscapeRight }
@MainActor public class XCUIElement {
    public enum ElementType: Int { case any }
    public var exists: Bool { true }
    public var label: String { "" }
    public func descendants(matching type: ElementType) -> XCUIElementQuery { XCUIElementQuery() }
}
@MainActor public final class XCUIElementQuery {
    public subscript(_ name: String) -> XCUIElement { XCUIElement() }
}
@MainActor public final class XCUIApplication: XCUIElement {
    public enum State: Int { case unknown, notRunning, runningBackground, runningForeground }
    public init(bundleIdentifier: String) {}
    public var launchArguments: [String] = []
    public var state: State { .runningForeground }
    public func launch() {}
}
@MainActor public final class XCUIScreen {
    public static var screens: [XCUIScreen] { [] }
    public func screenshot() -> XCUIScreenshot { XCUIScreenshot() }
}
@MainActor public final class XCUIScreenshot {
    public var image: UIImage { UIImage() }
    public var pngRepresentation: Data { Data() }
}
public final class UIImage { public var cgImage: CGImage? { nil } }

public final class CGImage {
    public var width: Int { 0 }
    public var height: Int { 0 }
    public func cropping(to box: CGRect) -> CGImage? { nil }
}
public final class CGColorSpace {}
public func CGColorSpaceCreateDeviceRGB() -> CGColorSpace { CGColorSpace() }
public enum CGImageAlphaInfo: UInt32 { case none, premultipliedLast }
public final class CGContext {
    public init?(data: UnsafeMutableRawPointer?, width: Int, height: Int, bitsPerComponent: Int, bytesPerRow: Int,
                 space: CGColorSpace, bitmapInfo: UInt32) { nil }
    public var data: UnsafeMutableRawPointer? { nil }
    public func draw(_ image: CGImage, in box: CGRect) {}
}
