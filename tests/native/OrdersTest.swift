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
        let refused: [Any] = [
            "awake", "awake:", "awake:yes", "awake:on:off",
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
        print("iOS shell, iCloud and voice orders passed")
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
}
