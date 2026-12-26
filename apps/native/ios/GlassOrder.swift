/// What the page may say about one pane of glass. Everything else is refused.
struct GlassOrder: Equatable {
    /// Height of the contents of the page's box, which tells one box from another.
    let height: Double
    let radius: Double
    let dark: Bool
    /// Red, green, blue and opacity from 0 to 1.
    let tint: [Double]

    init?(_ body: Any) {
        guard let body = body as? [String: Any], body.count == 4,
              let height = body["height"] as? Double, (4000...7992).contains(height),
              let radius = body["radius"] as? Double, (0...1000).contains(radius),
              let dark = body["dark"] as? Bool,
              let tint = body["tint"] as? [Double], tint.count == 4,
              tint.allSatisfy({ (0...1).contains($0) })
        else { return nil }
        self.height = height
        self.radius = radius
        self.dark = dark
        self.tint = tint
    }
}
