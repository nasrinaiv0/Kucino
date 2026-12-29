import Foundation

/// What the page is told of the window around it, as one word (apps/mobile/shell/room.ts):
/// `room:<side of the tabs or ->:<points taken down that side>:<x,y,width,height of the bend or ->`.
struct RoomWord {
    enum Side: String { case left, right }

    /// The side at which iOS stands its own bars, as seen, whatever way the language runs.
    var side: Side?
    /// How far down iOS lets a bar begin at that side, below its clock.
    var bar = 0.0
    /// What covers the page: cameras and the Dynamic Island.
    var covers: [CGRect] = []
    var bend: CGRect?
    /// The page adds the safe area above by itself, so that part is taken off here.
    var above = 0.0
    var size = CGSize.zero

    var text: String { "room:\(side?.rawValue ?? "-"):\(clear):\(fold)" }

    private var clear: Int {
        guard let side else { return 0 }
        let reach = covers
            // At that side, and hanging from its upper end. The tabs stand at the lower one.
            .filter { ($0.midX > size.width / 2) == (side == .right) && $0.midY < size.height / 2 }
            .map { Double($0.maxY) }
            .reduce(bar, max)
        return Int(min(max(reach - above, 0), 999).rounded(.up))
    }

    private var fold: String {
        guard let bend, !bend.isNull, !bend.isInfinite else { return "-" }
        return [bend.minX, bend.minY, bend.width, bend.height]
            .map { String(format: "%.2f", Double($0)) }.joined(separator: ",")
    }
}
