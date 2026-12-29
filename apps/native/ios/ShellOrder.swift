/// What the page may ask of the app around it. Everything else is refused.
enum ShellOrder: Equatable {
    enum Feel: String { case tick, tap, done }
    enum Theme: String { case system, light, dark }

    /// `touch:tick`: a small knock in the hand.
    case touch(Feel)
    /// `look:dark:#9e472a`: the theme and the accent colour now in use.
    case look(Theme, accent: UInt32)
    /// `awake:on`: a recipe is being cooked, so the screen stays on. `awake:off` lets it sleep.
    case awake(Bool)

    /// `room`: where the tabs may stand, what the camera takes and where the screen bends.
    case room

    static let longest = 24

    init?(_ body: Any) {
        guard let body = body as? String, body.utf8.count <= Self.longest else { return nil }
        let parts = body.split(separator: ":", omittingEmptySubsequences: false).map(String.init)
        switch parts.first {
        case "touch" where parts.count == 2:
            guard let feel = Feel(rawValue: parts[1]) else { return nil }
            self = .touch(feel)
        case "look" where parts.count == 3:
            let hex = parts[2].dropFirst()
            // The number reader alone would also take a sign.
            guard let theme = Theme(rawValue: parts[1]), parts[2].first == "#", hex.utf8.count == 6,
                  hex.allSatisfy(\.isHexDigit), let accent = UInt32(hex, radix: 16)
            else { return nil }
            self = .look(theme, accent: accent)
        case "room" where parts.count == 1: self = .room
        case "awake" where parts.count == 2:
            switch parts[1] {
            case "on": self = .awake(true)
            case "off": self = .awake(false)
            default: return nil
            }
        default: return nil
        }
    }
}
