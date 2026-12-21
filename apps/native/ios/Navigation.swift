struct Navigation {
    static let home = "http://127.0.0.1:4173/"
    enum Action { case page, source, block }

    let sources: Set<String>

    static func isPage(_ url: String) -> Bool {
        url == home || url.hasPrefix(home + "#")
    }

    func decide(_ url: String, main: Bool, get: Bool, tapped: Bool) -> Action {
        guard main, get else { return .block }
        if Self.isPage(url) { return .page }
        return tapped && url.hasPrefix("https://") && sources.contains(url) ? .source : .block
    }
}
