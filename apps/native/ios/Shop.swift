import StoreKit
import UIKit
import WebKit

/// Sells the two plans with Apple's in-app purchase (StoreKit 2), and with nothing else.
///
/// The app decides nothing about a plan. It shows Apple's sheet, hands Apple's signed
/// transaction to the page, and the server judges it. A transaction is finished only when the
/// page says that the server accepted it (`finish`): until then Apple offers it again at every
/// start, so a purchase cannot get lost between the phone and the server.
@MainActor
final class Shop: NSObject, WKScriptMessageHandler {
    static let name = "shop"
    private weak var page: WKWebView?
    private var updates: Task<Void, Never>?
    private var products: [ShopOrder.Plan: Product] = [:]
    /// What the server has not accepted yet, by Apple's number.
    private var unfinished: [UInt64: Transaction] = [:]
    private var buying = false

    /// Listens from the first moment: a purchase approved by a parent, made in the App Store or
    /// on another device arrives here, and so does every unfinished one, once, at the start.
    func serve(_ page: WKWebView) {
        self.page = page
        guard updates == nil else { return }
        updates = Task { [weak self] in
            for await result in Transaction.updates { self?.arrived(result) }
        }
    }

    deinit { updates?.cancel() }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard message.isFromPage, let order = ShopOrder(message.body) else { return }
        Task {
            switch order {
            case .plans: await plans()
            case let .buy(plan, person): await buy(plan, person)
            case .restore: await restore()
            case .manage: await manage()
            case let .finish(id): await finish(id)
            }
        }
    }

    private func tell(_ news: ShopNews) {
        // A proof of purchase goes to our own page and to no other.
        guard let page, Navigation.isPage(page.url?.absoluteString ?? ""),
              let data = try? JSONSerialization.data(withJSONObject: news.detail) else { return }
        page.evaluateJavaScript(
            "window.dispatchEvent(new CustomEvent('kucino-shop', { detail: \(String(decoding: data, as: UTF8.self)) }))",
            completionHandler: nil)
    }

    /// Asks the App Store for the two plans. Its answer carries the price as a finished text.
    private func plans() async {
        guard let found = try? await Product.products(for: ShopOrder.Plan.allCases.map(\.product))
        else { return tell(.failed(.unavailable)) }
        var offers: [ShopNews.Offer] = []
        for plan in ShopOrder.Plan.allCases {
            guard let product = found.first(where: { $0.id == plan.product }),
                  let length = product.subscription?.subscriptionPeriod,
                  let period = ShopNews.period(months: length.unit == .year ? 12 * length.value
                                               : length.unit == .month ? length.value : 0)
            else { continue }
            products[plan] = product
            offers.append(.init(plan: plan, price: product.displayPrice, period: period,
                                title: product.displayName))
        }
        tell(.plans(offers))
        // The page listens now: hand over what was paid while nobody did.
        for await result in Transaction.unfinished { arrived(result) }
    }

    private func buy(_ plan: ShopOrder.Plan, _ person: UUID) async {
        guard !buying else { return tell(.failed(.busy)) }
        guard let product = products[plan], let scene = page?.window?.windowScene
        else { return tell(.failed(.unavailable)) }
        buying = true
        defer { buying = false }
        do {
            switch try await product.purchase(confirmIn: scene, options: [.appAccountToken(person)]) {
            case let .success(result): arrived(result, asked: true)
            // A parent has to say yes, or the bank. If it comes, it comes through `updates`.
            case .pending: tell(.waiting)
            case .userCancelled: tell(.cancelled)
            @unknown default: tell(.failed(.refused))
            }
        } catch {
            tell(.failed(.refused))
        }
    }

    /// One transaction from Apple, asked for or not. What StoreKit could not verify on the
    /// device is not passed on. Whether a verified one is ours to honour is the server's to say.
    private func arrived(_ result: VerificationResult<Transaction>, asked: Bool = false) {
        guard case let .verified(transaction) = result,
              ShopOrder.Plan(product: transaction.productID) != nil
        else { return asked ? tell(.failed(.unverified)) : () }
        // Taken back or run out: there is nothing left to hand over, so Apple need not keep
        // offering it. The server hears of both from Apple itself.
        let over = transaction.expirationDate.map { $0 <= Date() } ?? false
        if transaction.revocationDate != nil || over {
            Task { await transaction.finish() }
            return asked ? tell(.failed(.refused)) : ()
        }
        unfinished[transaction.id] = transaction
        tell(.bought(proof: result.jwsRepresentation))
    }

    private func finish(_ id: UInt64) async {
        if let known = unfinished.removeValue(forKey: id) { return await known.finish() }
        // The app was closed in between, so the list above is new. Apple still has it.
        for await result in Transaction.unfinished {
            if case let .verified(transaction) = result, transaction.id == id { await transaction.finish() }
        }
    }

    /// "Restore purchase". Asking Apple afresh shows its sign-in sheet, so this happens only
    /// when the person pressed the button. What Apple then counts as owned goes to the server.
    private func restore() async {
        try? await AppStore.sync()
        var found = false
        for await result in Transaction.currentEntitlements {
            guard case let .verified(transaction) = result,
                  ShopOrder.Plan(product: transaction.productID) != nil else { continue }
            found = true
            arrived(result)
        }
        if !found { tell(.failed(.nothing)) }
    }

    /// Apple's own sheet for changing or ending a subscription.
    private func manage() async {
        guard let scene = page?.window?.windowScene else { return tell(.failed(.unavailable)) }
        try? await AppStore.showManageSubscriptions(in: scene)
    }
}
