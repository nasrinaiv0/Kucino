import XCTest

/// Opens the app's pages on a simulator, both ways round and in both looks, and keeps a picture
/// of each. `take.sh` builds the app with KUCINO_PICTURES, installs it and starts this.
///
/// It fails when a page does not open, stays empty, is covered by something nobody asked for, or
/// when the page or the web view reports an error. The picture is kept in every case.
final class PicturesTests: XCTestCase {
    /// What `Pictures.swift` in the app says of the page.
    private struct Report: Decodable {
        var at: String?
        var wide: Double?
        var tall: Double?
        var opened: Bool?
        var loaded: Bool?
        var dish: String?
        var over: String?
        var offline: String?
        var faults: [String]
        var isReady: Bool { opened == true && loaded == true }
        var isUpright: Bool? { if let wide, let tall { tall > wide } else { nil } }
    }

    private let pages = [("home", "#/"), ("explore", "#/explore"), ("recipe", "#/recipe/adobo"),
                         ("chat", "#/plan"), ("planner", "#/planner"), ("settings", "#/settings")]
    /// How often the first picture of an iPhone Duo is asked for again, for the whole test.
    private var patience = 60
    /// What was last written down about the offline copy.
    private var offline: String?
    private let isDuo = ProcessInfo.processInfo.environment["DEVICE"] == "Duo"

    /// An iPhone, an iPad, or an iPhone Duo as it starts: closed.
    @MainActor func testPagesAsTheDeviceStarts() throws {
        try photograph(isDuo ? "closed-" : "")
    }

    @MainActor func testPagesOnAnOpenedDuo() throws {
        try XCTSkipUnless(isDuo, "Only an iPhone Duo opens")
        #if HINGE
        let hinge = try XCTUnwrap(XCUIDevice.shared.hinge, "This simulator has no hinge")
        hinge.angle = .pi
        wait(3)
        try photograph("open-")
        #else
        try note("An iPhone Duo is opened with XCUIHinge, which begins with Xcode 27.3. Only the closed one was photographed.")
        #endif
    }

    @MainActor private func photograph(_ posture: String) throws {
        let app = XCUIApplication(bundleIdentifier: "com.nasrinai.kucino")
        var missed = 0
        for look in ["light", "dark"] {
            for (name, address) in pages {
                XCUIDevice.shared.orientation = .portrait
                app.launchArguments = ["-page", address, "-look", look, "-AppleLanguages", "(en)"]
                app.launch()
                let title = "\(posture)\(look)-\(name)"
                let report = opened(app, address)
                if report?.isReady == true { missed = 0 } else {
                    missed += 1
                    XCTFail("\(title) did not open. \(words(of: report, app))")
                }
                if name == "recipe" { try dish(title, app) }
                try copy(title, app)
                wait(2)
                try shoot(title, app)
                XCUIDevice.shared.orientation = .landscapeLeft
                turned(app, from: report?.isUpright)
                try shoot(title, app)
                for fault in read(app)?.faults ?? [] { XCTFail("\(title): \(fault)") }
                if let over = read(app)?.over, !over.isEmpty { XCTFail("\(title) is covered by: \(over)") }
                // Two in a row: the app or the site is down, and every other page would wait in vain.
                if missed > 1 { return XCTFail("Stopped after two pages in a row that did not open") }
            }
        }
        XCUIDevice.shared.orientation = .portrait
    }

    // MARK: What the app says

    @MainActor private func read(_ app: XCUIApplication) -> Report? {
        let teller = app.descendants(matching: .any)["pictures"]
        guard teller.exists else { return nil }
        return try? JSONDecoder().decode(Report.self, from: Data(teller.label.utf8))
    }

    /// Waits until the page is there with its pictures, at most 90 seconds. A fault ends the wait.
    @MainActor private func opened(_ app: XCUIApplication, _ address: String) -> Report? {
        var last: Report?
        for _ in 0..<90 {
            last = read(app) ?? last
            if let last, last.isReady, address == "#/" || last.at?.hasPrefix(address) == true { return last }
            if app.state != .runningForeground { break }
            wait(1)
        }
        last?.opened = false
        return last
    }

    @MainActor private func words(of report: Report?, _ app: XCUIApplication) -> String {
        guard let report else {
            return app.state == .runningForeground ? "The app says nothing of its page." : "The app is no longer running."
        }
        return report.faults.isEmpty ? "It stands at \(report.at ?? "no page")." : report.faults.joined(separator: " ")
    }

    /// The 3D dish may take its time on a Mac without a graphics card. Whether it came is written down.
    @MainActor private func dish(_ title: String, _ app: XCUIApplication) throws {
        for _ in 0..<60 where read(app)?.dish == "LOADING" { wait(1) }
        try note("\(title): 3D dish \(read(app)?.dish ?? "unknown")")
        wait(4)
    }

    /// Whether the offline copy is kept on the device. Written down for the first page and whenever it changes.
    /// The page has to work without it as well, so this fails nothing.
    @MainActor private func copy(_ title: String, _ app: XCUIApplication) throws {
        if offline == nil { for _ in 0..<20 where read(app)?.offline != "yes" { wait(1) } }
        let answer = read(app)?.offline.flatMap { $0.isEmpty ? nil : $0 } ?? "unknown"
        if answer != offline { try note("\(title): offline copy kept on the device: \(answer)") }
        offline = answer
    }

    @MainActor private func turned(_ app: XCUIApplication, from upright: Bool?) {
        for _ in 0..<10 where upright != nil && read(app)?.isUpright == upright { wait(1) }
        wait(2)
    }

    // MARK: Pictures

    @MainActor private func shoot(_ title: String, _ app: XCUIApplication) throws {
        let report = read(app)
        let shape = report?.isUpright.map { $0 ? "upright" : "sideways" } ?? "unknown"
        let file = try folder().appendingPathComponent("\(title)-\(shape).png")
        if FileManager.default.fileExists(atPath: file.path) {
            // Told to turn, and still as it was. Apple's own note says so of some Duo simulators.
            try note("\(title): it did not turn, and stays \(shape)")
            if !isDuo { XCTFail("\(title) did not turn") }
            return
        }
        var picture = lit()
        // Apple: pictures of an iPhone Duo can stay black for some minutes after it has started.
        while isDuo, patience > 0, picture.map({ isEmpty($0) }) != false {
            patience -= 1
            wait(5)
            picture = lit()
        }
        guard let picture else { return XCTFail("\(title): there was no picture to take") }
        try picture.pngRepresentation.write(to: file)
        try note("\(file.lastPathComponent): the page has \(Int(report?.wide ?? 0)) x \(Int(report?.tall ?? 0)) points")
        if isEmpty(picture) { XCTFail("\(title) is an empty page: one colour from edge to edge") }
    }

    /// The screen that is on. An iPhone Duo has two, and the other one is black.
    @MainActor private func lit() -> XCUIScreenshot? {
        let all = XCUIScreen.screens.map { $0.screenshot() }
        return all.first { !isEmpty($0) } ?? all.first
    }

    /// Whether the middle of the picture, without the clock and the home bar, is all one colour.
    @MainActor private func isEmpty(_ picture: XCUIScreenshot) -> Bool {
        guard let whole = picture.image.cgImage else { return true }
        let wide = CGFloat(whole.width), tall = CGFloat(whole.height), side = 64
        guard let part = whole.cropping(to: CGRect(x: wide * 0.1, y: tall * 0.1, width: wide * 0.8, height: tall * 0.8)),
              let small = CGContext(data: nil, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4,
                                    space: CGColorSpaceCreateDeviceRGB(),
                                    bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)
        else { return true }
        small.draw(part, in: CGRect(x: 0, y: 0, width: side, height: side))
        guard let pixels = small.data?.bindMemory(to: UInt8.self, capacity: side * side * 4) else { return true }
        let other = (0..<side * side).filter { at in
            (0..<3).contains { abs(Int(pixels[at * 4 + $0]) - Int(pixels[$0])) > 6 }
        }
        return other.count < side * side / 200
    }

    // MARK: The folder of `take.sh`

    private func folder() throws -> URL {
        let path = try XCTUnwrap(ProcessInfo.processInfo.environment["PICTURES"], "Start this with take.sh")
        return URL(fileURLWithPath: path, isDirectory: true)
    }

    private func note(_ words: String) throws {
        print(words)
        let file = try folder().appendingPathComponent("report.txt")
        let before = (try? String(contentsOf: file, encoding: .utf8)) ?? ""
        try (before + words + "\n").write(to: file, atomically: true, encoding: .utf8)
    }

    private func wait(_ seconds: Double) { RunLoop.current.run(until: Date(timeIntervalSinceNow: seconds)) }
}
