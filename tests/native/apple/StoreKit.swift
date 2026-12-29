// Stand-in for the parts of StoreKit 2 that the app uses, written from Apple's documentation
// (developer.apple.com/documentation/storekit, read 28 December 2026). It is not Apple's SDK:
// it only lets the Swift compiler on Linux check names and types. See UIKit.swift beside it.
@_exported import Foundation
@_exported import UIKit

public struct Product: Identifiable, Sendable {
    public let id: String
    public let displayName: String
    public let displayPrice: String
    public let subscription: SubscriptionInfo?
    public struct SubscriptionPeriod: Sendable, Equatable {
        public enum Unit: Sendable, Equatable { case day, week, month, year }
        public let unit: Unit
        public let value: Int
    }
    public struct SubscriptionInfo: Sendable { public let subscriptionPeriod: SubscriptionPeriod }
    public struct PurchaseOption: Hashable, Sendable {
        let token: UUID
        public static func appAccountToken(_ token: UUID) -> PurchaseOption { .init(token: token) }
    }
    public enum PurchaseResult: Sendable {
        case success(VerificationResult<Transaction>)
        case userCancelled
        case pending
    }
    public static func products<Identifiers: Collection>(for identifiers: Identifiers) async throws -> [Product]
    where Identifiers.Element == String { [] }
    @MainActor public func purchase(confirmIn scene: some UIScene,
                                    options: Set<PurchaseOption> = []) async throws -> PurchaseResult { .pending }
}

public struct Transaction: Identifiable, Sendable {
    public let id: UInt64
    public let productID: String
    public let revocationDate: Date?
    public let expirationDate: Date?
    public func finish() async {}
    public struct Transactions: AsyncSequence, Sendable {
        public typealias Element = VerificationResult<Transaction>
        public struct AsyncIterator: AsyncIteratorProtocol {
            public mutating func next() async -> Element? { nil }
        }
        public func makeAsyncIterator() -> AsyncIterator { .init() }
    }
    public static var updates: Transactions { .init() }
    public static var unfinished: Transactions { .init() }
    public static var currentEntitlements: Transactions { .init() }
}

public enum VerificationResult<SignedType: Sendable>: Sendable {
    case unverified(SignedType, VerificationError)
    case verified(SignedType)
    public enum VerificationError: Error, Sendable { case invalidSignature }
    public var jwsRepresentation: String { "" }
}

public enum AppStore {
    public static func sync() async throws {}
    @MainActor public static func showManageSubscriptions(in scene: UIWindowScene) async throws {}
}
