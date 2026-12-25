@main
struct GlassOrderTest {
    static func main() {
        let good: [String: Any] = [
            "height": 4008.0, "radius": 30.0, "dark": false, "tint": [1.0, 0.97, 0.95, 0.6]
        ]
        let order = GlassOrder(good)
        precondition(order?.height == 4008 && order?.radius == 30 && order?.dark == false)
        precondition(order?.tint == [1, 0.97, 0.95, 0.6])
        let wrong: [(String, Any)] = [
            ("height", 3999.0), ("height", 8000.0), ("height", Double.nan), ("height", "4008"),
            ("radius", -1.0), ("radius", Double.infinity), ("dark", "no"),
            ("tint", [1.0, 1.0, 1.0]), ("tint", [1.0, 1.0, 1.0, 1.5]), ("tint", "white"),
            ("extra", 1.0)
        ]
        for (key, value) in wrong {
            var body = good
            body[key] = value
            precondition(GlassOrder(body) == nil, key)
        }
        for key in good.keys {
            var body = good
            body[key] = nil
            precondition(GlassOrder(body) == nil, key)
        }
        precondition(GlassOrder("glass") == nil && GlassOrder([1.0]) == nil)
        print("iOS glass orders passed")
    }
}
