/// What the page may ask of the copy in iCloud. Everything else is refused.
enum CloudOrder: Equatable {
    /// The whole store. A new key needs a reason to be in someone's iCloud, so the list is closed.
    enum Key: String, CaseIterable { case saved, language, theme, palette, accent }

    case read
    case write(Key, String)

    /// Together these stay far under iCloud's 1 MB for an app.
    static func room(for key: Key) -> Int { key == .saved ? 65_536 : 1024 }

    init?(_ body: Any) {
        guard let body = body as? [String: Any], let ask = body["do"] as? String else { return nil }
        switch ask {
        case "read" where body.count == 1: self = .read
        case "write" where body.count == 3:
            guard let name = body["key"] as? String, let key = Key(rawValue: name),
                  let value = body["value"] as? String, value.utf8.count <= Self.room(for: key)
            else { return nil }
            self = .write(key, value)
        default: return nil
        }
    }
}
