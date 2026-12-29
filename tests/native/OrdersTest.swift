import Foundation

@main
struct OrdersTest {
    static func main() {
        precondition(ShellOrder("touch:tick") == .touch(.tick))
        precondition(ShellOrder("touch:tap") == .touch(.tap))
        precondition(ShellOrder("look:dark:#9e472a") == .look(.dark, accent: 0x9e472a))
        precondition(ShellOrder("look:system:#FFFFFF") == .look(.system, accent: 0xffffff))
        precondition(ShellOrder("touch:done") == .touch(.done))
        precondition(ShellOrder("awake:on") == .awake(true))
        precondition(ShellOrder("awake:off") == .awake(false))
        precondition(ShellOrder("room") == .room)
        let refused: [Any] = [
            "room:", "room:1", "rooms", "ROOM", "awake", "awake:", "awake:yes", "awake:on:off",
            "", ":", "touch", "touch:", "touch:buzz", "touch:tick:tick", "look:dark", "look:dim:#9e472a",
            "look:dark:9e472a", "look:dark:#9e47", "look:dark:#+e472a", "look:dark:#zzzzzz",
            "look:dark:#９９", "edges", " touch:tick", 7, ["touch": "tick"],
            "touch:tick" + String(repeating: " ", count: 99)
        ]
        for body in refused { precondition(ShellOrder(body) == nil, "\(body)") }

        precondition(CloudOrder(["do": "read"]) == .read)
        precondition(CloudOrder(["do": "write", "key": "accent", "value": "sea"]) == .write(.accent, "sea"))
        for key in CloudOrder.Key.allCases {
            let most = String(repeating: "a", count: CloudOrder.room(for: key))
            let full: [String: Any] = ["do": "write", "key": key.rawValue, "value": most]
            precondition(CloudOrder(full) != nil)
            precondition(CloudOrder(full.merging(["value": most + "a"]) { $1 }) == nil)
        }
        let wrong: [Any] = [
            "read", [:] as [String: Any], ["do": "clear"], ["do": "read", "key": "saved"],
            ["do": "write", "key": "session", "value": "x"], ["do": "write", "key": "saved"],
            ["do": "write", "key": "saved", "value": 4] as [String: Any],
            ["do": "write", "key": "saved", "value": "x", "more": "y"]
        ]
        for body in wrong { precondition(CloudOrder(body) == nil, "\(body)") }
        let total = CloudOrder.Key.allCases.reduce(0) { $0 + CloudOrder.room(for: $1) }
        precondition(total < 1_000_000)
        voice()
        heard()
        shop()
        print("iOS shell, iCloud, voice and shop orders passed")
    }

    static func voice() {
        for (word, order) in [("pause", VoiceOrder.pause), ("resume", .resume), ("stop", .stop), ("deafen", .deafen)] {
            precondition(VoiceOrder(["do": word]) == order)
            precondition(VoiceOrder(["do": word, "more": 1] as [String: Any]) == nil)
        }
        precondition(VoiceOrder(["do": "listen", "language": "fil-PH"]) == .listen(language: "fil-PH"))
        let good: [String: Any] = ["do": "speak", "text": "Stir.", "language": "en", "rate": 1.0]
        precondition(VoiceOrder(good) == .speak("Stir.", language: "en", rate: 1))
        let most = String(repeating: "a", count: 2000)
        precondition(VoiceOrder(good.merging(["text": most]) { $1 }) != nil)
        let wrong: [(String, Any)] = [
            ("text", most + "a"), ("text", " \n"), ("text", 5), ("rate", 0.4), ("rate", 2.1),
            ("rate", Double.nan), ("rate", "1"), ("language", ""), ("language", "e"), ("language", "en_US"),
            ("language", "en--US"), ("language", "12-US"), ("language", "en-" + most), ("do", "shout"), ("extra", 1)
        ]
        for (key, value) in wrong {
            precondition(VoiceOrder(good.merging([key: value]) { $1 }) == nil, key)
        }
        for key in good.keys { precondition(VoiceOrder(good.filter { $0.key != key }) == nil, key) }
        precondition(VoiceOrder("pause") == nil && VoiceOrder(["do": "listen"]) == nil)
    }

    static func heard() {
        precondition(Heard.phrase("Pause") == "pause")
        precondition(Heard.phrase("Go back, please!") == "go back please")
        precondition(Heard.phrase("  ") == nil && Heard.phrase("...") == nil)
        let step = "Stir the onions until soft, then pause for a minute. Continue with the garlic."
        // Early in the step the app has not said "pause" yet, so it can only be the cook.
        precondition(Heard.phrase("stir the onions pause", speaking: step, at: 9) == "pause")
        precondition(Heard.phrase("stir the onions", speaking: step, at: 9) == nil)
        // While the app itself says "then pause for", the word is its own.
        precondition(Heard.phrase("then pause", speaking: step, at: 33) == nil)
        precondition(Heard.phrase("pausa", speaking: step, at: 999) == "pausa")
        let long = Heard.phrase(String(repeating: "word ", count: 60) + "continue")
        precondition(long!.count <= 80 && long!.hasSuffix(" continue"))
        precondition(Heard.phrase(String(repeating: "a", count: 81)) == nil)
    }

    static func shop() {
        let ana = "11111111-1111-4111-8111-111111111111"
        precondition(ShopOrder(["do": "plans"]) == .plans)
        precondition(ShopOrder(["do": "restore"]) == .restore)
        precondition(ShopOrder(["do": "manage"]) == .manage)
        precondition(ShopOrder(["do": "finish", "id": "2000000000000077"]) == .finish(2_000_000_000_000_077))
        let buy: [String: Any] = ["do": "buy", "plan": "yearly", "person": ana]
        precondition(ShopOrder(buy) == .buy(.yearly, person: UUID(uuidString: ana)!))
        precondition(ShopOrder(buy.merging(["person": ana.uppercased()]) { $1 }) != nil)
        let wrong: [(String, Any)] = [
            ("plan", "weekly"), ("plan", 1), ("person", "ana"), ("person", ana + "0"), ("person", String(ana.dropLast())),
            ("person", ana.replacingOccurrences(of: "-", with: " ")), ("person", ana.replacingOccurrences(of: "1", with: "１")),
            ("person", 7), ("do", "sell"), ("price", "0")
        ]
        for (key, value) in wrong { precondition(ShopOrder(buy.merging([key: value]) { $1 }) == nil, "\(key) \(value)") }
        for key in buy.keys where key != "do" { precondition(ShopOrder(buy.filter { $0.key != key }) == nil, key) }
        let refused: [Any] = [
            "plans", [:] as [String: Any], ["do": "plans", "more": 1] as [String: Any], ["do": "finish"],
            ["do": "finish", "id": 77] as [String: Any], ["do": "finish", "id": ""], ["do": "finish", "id": "-1"],
            ["do": "finish", "id": "+1"], ["do": "finish", "id": "1e3"], ["do": "finish", "id": " 1"],
            ["do": "finish", "id": "99999999999999999999"], ["do": "finish", "id": "184467440737095516150"],
            ["do": "manage", "url": "https://example.org"], ["do": "restore", "person": ana]
        ]
        for body in refused { precondition(ShopOrder(body) == nil, "\(body)") }
        // The names of the two products are fixed here and nowhere else in the app.
        precondition(ShopOrder.Plan.allCases.map(\.product) == [
            "com.nasrinai.kucino.premium.monthly", "com.nasrinai.kucino.premium.yearly"
        ])
        precondition(ShopOrder.Plan(product: "com.nasrinai.kucino.premium.yearly") == .yearly)
        precondition(ShopOrder.Plan(product: "com.nasrinai.kucino.premium.weekly") == nil)
        precondition(ShopNews.period(months: 1) == "month" && ShopNews.period(months: 12) == "year")
        precondition(ShopNews.period(months: 0) == nil && ShopNews.period(months: 6) == nil)
        func json(_ news: ShopNews) -> String {
            let data = try! JSONSerialization.data(withJSONObject: news.detail, options: [.sortedKeys])
            return String(decoding: data, as: UTF8.self)
        }
        precondition(json(.waiting) == #"{"waiting":true}"# && json(.cancelled) == #"{"cancelled":true}"#)
        precondition(json(.failed(.nothing)) == #"{"failed":"nothing"}"#)
        precondition(json(.bought(proof: "a.b.c")) == #"{"bought":{"proof":"a.b.c","store":"apple"}}"#)
        // An invented price text, as the store would hand one over.
        let offer = ShopNews.Offer(plan: .monthly, price: "¤ 1.23", period: "month", title: "Made-up")
        precondition(json(.plans([offer])) == #"{"plans":[{"period":"month","plan":"monthly","price":"¤ 1.23","title":"Made-up"}]}"#)
    }
}
