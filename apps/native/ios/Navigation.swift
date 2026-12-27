struct Navigation {
    // Network.json is written for the local server. The app people install has the live one instead.
    static let localRule = "http://127[.]0[.]0[.]1:4173/"
    #if KUCINO_STORE
    static let home = "https://kucino.nasrinai.com/"
    static let siteRule = "https://kucino[.]nasrinai[.]com/"
    #else
    static let home = "http://127.0.0.1:4173/"
    static let siteRule = localRule
    #endif
    // YouTube's privacy-enhanced player, one named video at a time.
    static let player = "https://www.youtube-nocookie.com/embed/"
    enum Action { case page, player, source, block }

    let sources: Set<String>

    static func isPage(_ url: String) -> Bool {
        url == home || url.hasPrefix(home + "#")
    }

    static func isPlayer(_ url: String) -> Bool {
        guard url.hasPrefix(player) else { return false }
        let rest = url.dropFirst(player.count)
        let id = rest.prefix { $0 != "?" }
        return id.count == 11 && id.allSatisfy {
            $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "_" || $0 == "-")
        }
    }

    func decide(_ url: String, main: Bool, get: Bool, tapped: Bool) -> Action {
        guard get else { return .block }
        guard main else { return Self.isPlayer(url) ? .player : .block }
        if Self.isPage(url) { return .page }
        return tapped && url.hasPrefix("https://") && sources.contains(url) ? .source : .block
    }
}
