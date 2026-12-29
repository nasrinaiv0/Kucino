import Foundation

/// What the page may ask of the shop. Everything else is refused.
enum ShopOrder: Equatable {
    /// The two plans, and nothing else that could ever be asked of the App Store.
    enum Plan: String, CaseIterable {
        case monthly, yearly
        var product: String { "com.nasrinai.kucino.premium.\(rawValue)" }
        init?(product: String) {
            guard let plan = Self.allCases.first(where: { $0.product == product }) else { return nil }
            self = plan
        }
    }

    case plans
    /// The person signed in. Apple signs this into the transaction as its `appAccountToken`,
    /// so the server can tell whose purchase it is.
    case buy(Plan, person: UUID)
    case restore, manage
    /// The server accepted the transaction with this number of Apple's.
    case finish(UInt64)

    init?(_ body: Any) {
        guard let body = body as? [String: Any], let ask = body["do"] as? String else { return nil }
        switch (ask, body.count) {
        case ("plans", 1): self = .plans
        case ("restore", 1): self = .restore
        case ("manage", 1): self = .manage
        case ("buy", 3):
            // Written out in full. The reader alone would also take other forms of a UUID.
            guard let name = body["plan"] as? String, let plan = Plan(rawValue: name),
                  let text = body["person"] as? String, text.utf8.count == 36,
                  text.utf8.allSatisfy({ $0 == 45 || (48...57).contains($0) || (65...70).contains($0)
                      || (97...102).contains($0) }),
                  let person = UUID(uuidString: text)
            else { return nil }
            self = .buy(plan, person: person)
        case ("finish", 2):
            guard let text = body["id"] as? String, (1...20).contains(text.utf8.count),
                  text.utf8.allSatisfy({ (48...57).contains($0) }), let id = UInt64(text)
            else { return nil }
            self = .finish(id)
        default: return nil
        }
    }
}

/// What the shop tells the page, in the words of packages/contracts/shop.ts.
enum ShopNews: Equatable {
    struct Offer: Equatable {
        let plan: ShopOrder.Plan
        /// The App Store's own text for this person's country. No price is written in the app.
        let price: String
        let period: String
        let title: String
    }
    enum Failure: String { case unavailable, unverified, nothing, busy, refused }

    case plans([Offer])
    /// Apple's signed transaction, as it came. Only the server judges it.
    case bought(proof: String)
    case waiting, cancelled
    case failed(Failure)

    /// One month or one year, the only lengths the two plans have. Anything else is not offered.
    static func period(months: Int) -> String? {
        months == 1 ? "month" : months == 12 ? "year" : nil
    }

    var detail: [String: Any] {
        switch self {
        case let .plans(offers):
            return ["plans": offers.map { ["plan": $0.plan.rawValue, "price": $0.price,
                                           "period": $0.period, "title": $0.title] }]
        case let .bought(proof): return ["bought": ["store": "apple", "proof": proof]]
        case .waiting: return ["waiting": true]
        case .cancelled: return ["cancelled": true]
        case let .failed(why): return ["failed": why.rawValue]
        }
    }
}
