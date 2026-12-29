import UIKit
import WebKit

final class Page: WKWebView {
    var heard: [String] = []
    override func evaluateJavaScript(_ script: String, completionHandler: (@MainActor @Sendable (Any?, (any Error)?) -> Void)?) {
        heard.append(script)
    }
    func take() -> [String] { defer { heard = [] }; return heard }
}

@main
@MainActor
struct RoomTest {
    static func main() {
        words()
        view()
        print("iOS room passed")
    }

    static func same(_ found: String, _ expected: String) {
        precondition(found == expected, "\(found) but \(expected)")
    }

    static func words() {
        same(RoomWord().text, "room:-:0:-")
        let size = CGSize(width: 900, height: 640)
        let camera = CGRect(x: 830, y: 20, width: 50, height: 90.4)
        // The page adds the safe area above by itself.
        same(RoomWord(side: .right, covers: [camera], above: 24, size: size).text, "room:right:87:-")
        // The clock reaches further than the camera, so a bar begins below it.
        same(RoomWord(side: .right, bar: 150, covers: [camera], size: size).text, "room:right:150:-")
        // A camera at the other side, or at the lower end, takes nothing from the page's buttons.
        same(RoomWord(side: .left, covers: [camera], size: size).text, "room:left:0:-")
        same(RoomWord(side: .right, covers: [camera.offsetBy(dx: 0, dy: 500)], size: size).text, "room:right:0:-")
        // Without bars at the side nothing is taken there.
        same(RoomWord(bar: 150, covers: [camera], size: size).text, "room:-:0:-")
        same(RoomWord(side: .right, bar: 10, above: 24, size: size).text, "room:right:0:-")
        same(RoomWord(bend: CGRect(x: 440.333, y: 0, width: 20, height: 640), size: size).text,
             "room:-:0:440.33,0.00,20.00,640.00")
        same(RoomWord(bend: CGRect(x: -5, y: 300, width: 900, height: 0), size: size).text,
             "room:-:0:-5.00,300.00,900.00,0.00")
        same(RoomWord(bend: .null).text, "room:-:0:-")
        same(RoomWord(bend: .infinite).text, "room:-:0:-")
    }

    static func view() {
        let room = Room()
        room.bounds = CGRect(x: 0, y: 0, width: 900, height: 640)
        room.madeUpRegions = [(1, CGRect(x: 440, y: 0, width: 20, height: 640))]
        let page = Page(frame: .zero, configuration: WKWebViewConfiguration())
        // Nothing is said to a page that has not asked.
        room.updateConstraints()
        room.layoutSubviews()
        precondition(page.take().isEmpty)
        let told = { (word: String) in "document.dispatchEvent(new CustomEvent('kucino-room', { detail: '\(word)' }))" }
        room.tell(page)
        precondition(page.take() == [told("room:-:0:440.00,0.00,20.00,640.00")])
        // The same again is not said twice, and what changed is.
        room.layoutSubviews()
        precondition(page.take().isEmpty)
        room.madeUpRegions = []
        room.layoutSubviews()
        precondition(page.take() == [told("room:-:0:-")])
        // A page that opened again knows nothing, and asks.
        room.tell(page)
        precondition(page.take() == [told("room:-:0:-")])
        // iOS counts the edge the way the language runs. The page hears the side that is seen.
        room.madeUpRegions = [(0, CGRect(x: 830, y: 20, width: 50, height: 90))]
        for (edge, turned, word) in [(2, false, "right:110"), (2, true, "left:0"), (1, true, "right:110"),
                                     (1, false, "left:0"), (0, false, "-:0")] {
            room.madeUpEdge = edge
            room.madeUpTurned = turned
            room.updateConstraints()
            room.layoutSubviews()
            precondition(page.take() == [told("room:\(word):-")], "\(edge) \(turned)")
        }
    }
}
