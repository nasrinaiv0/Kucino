/// What the page may ask of the app's voice and ears. Everything else is refused.
enum VoiceOrder: Equatable {
    case speak(String, language: String, rate: Double)
    case pause, resume, stop
    case listen(language: String)
    case deafen

    static let longest = 2000

    init?(_ body: Any) {
        guard let body = body as? [String: Any], let ask = body["do"] as? String else { return nil }
        switch (ask, body.count) {
        case ("speak", 4):
            guard let text = body["text"] as? String, text.utf16.count <= Self.longest,
                  text.contains(where: { !$0.isWhitespace }),
                  let language = Self.tag(body["language"]),
                  let rate = body["rate"] as? Double, (0.5...2).contains(rate)
            else { return nil }
            self = .speak(text, language: language, rate: rate)
        case ("listen", 2):
            guard let language = Self.tag(body["language"]) else { return nil }
            self = .listen(language: language)
        case ("pause", 1): self = .pause
        case ("resume", 1): self = .resume
        case ("stop", 1): self = .stop
        case ("deafen", 1): self = .deafen
        default: return nil
        }
    }

    /// A language tag such as `en`, `fil-PH` or `zh-Hant-TW`.
    private static func tag(_ value: Any?) -> String? {
        guard let value = value as? String, value.utf8.count <= 35 else { return nil }
        let parts = value.split(separator: "-", omittingEmptySubsequences: false)
        let plain = parts.allSatisfy { part in
            (1...8).contains(part.utf8.count) && part.utf8.allSatisfy { byte in
                (48...57).contains(byte) || (65...90).contains(byte) || (97...122).contains(byte)
            }
        }
        guard plain, let first = parts.first, (2...3).contains(first.utf8.count),
              first.allSatisfy(\.isLetter) else { return nil }
        return value
    }
}

/// Turns what was recognised into what the page is told.
enum Heard {
    static let longest = 80
    /// How many words around the one being spoken may come back through the microphone.
    private static let behind = 20
    private static let ahead = 2

    static func words(_ text: String) -> [String] {
        text.lowercased().split { !$0.isLetter && !$0.isNumber && $0 != "'" && $0 != "’" }.map(String.init)
    }

    /// The latest words of a phrase, without those the app is saying itself. Nothing is left
    /// when the app only heard its own voice.
    ///
    /// `place` counts UTF-16 units, as Apple and Android both do.
    static func phrase(_ text: String, speaking spoken: String? = nil, at place: Int = 0) -> String? {
        var heard = words(text)
        if let spoken {
            let units = spoken.utf16
            let split = units.index(units.startIndex, offsetBy: min(max(place, 0), units.count))
            let own = Set(words(String(spoken[..<split])).suffix(behind)
                + words(String(spoken[split...])).prefix(ahead + 1))
            heard.removeAll(where: own.contains)
        }
        var phrase = heard.joined(separator: " ")
        while phrase.utf16.count > longest, heard.count > 1 {
            heard.removeFirst()
            phrase = heard.joined(separator: " ")
        }
        return phrase.isEmpty || phrase.utf16.count > longest ? nil : phrase
    }
}
