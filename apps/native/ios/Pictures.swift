#if KUCINO_PICTURES
import UIKit
import WebKit

/// Helps the test that photographs the app (tests/native/pictures) and is in no app people get:
/// only that test's build sets KUCINO_PICTURES, and tests/native/check.py holds the others to it.
///
/// The app is opened at a page (`-page #/explore`) and in a look (`-look dark`), as a phone that has
/// seen the welcome and answered the first questions. What the page then says of itself, and
/// every fault, stands in the name of an element nobody sees, where the test reads it.
@MainActor
enum Pictures {
    /// What went wrong in the app itself, not in the page.
    private static var faults: [String] = []
    private static let teller = UIView(frame: CGRect(x: 0, y: 0, width: 1, height: 1))

    private static func asked(_ name: String) -> String? {
        let words = ProcessInfo.processInfo.arguments
        guard let at = words.firstIndex(of: name), at + 1 < words.count else { return nil }
        return words[at + 1]
    }

    /// Before any script of the page runs. The keys are those of playwright.config.ts and apps/mobile/ui.ts.
    static func prepare(_ config: WKWebViewConfiguration) {
        let look = asked("-look") == "dark" ? "dark" : "light"
        let script = """
            localStorage.setItem('kucino-intro-seen', '1')
            localStorage.setItem('kucino-diet', '{"eat":"any","countries":[]}')
            localStorage.setItem('kucino-ui-theme', '\(look)')
            window.kucinoFaults = []
            const note = (words) => {
              // WebKit says this when a page is laid out twice in one frame. Nothing is lost.
              if (!String(words).startsWith('ResizeObserver loop')) kucinoFaults.push(String(words).slice(0, 300))
            }
            addEventListener('error', (event) => { if (event.message) note(event.message) })
            addEventListener('unhandledrejection', (event) => note(event.reason))
            """
        config.userContentController.addUserScript(
            WKUserScript(source: "{\(script)}", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    static func opening(_ home: URL) -> URL {
        guard let page = asked("-page"), page.hasPrefix("#/") else { return home }
        return URL(string: Navigation.home + page) ?? home
    }

    /// Twice a second, for as long as the page lives.
    static func watch(_ page: WKWebView, in view: UIView) {
        teller.isAccessibilityElement = true
        teller.accessibilityIdentifier = "pictures"
        view.addSubview(teller)
        tell(nil)
        Task { [weak page] in
            while let shown = page, shown.superview != nil {
                shown.evaluateJavaScript(question) { answer, _ in tell(answer as? String) }
                try? await Task.sleep(nanoseconds: 500_000_000)
            }
        }
    }

    static func fault(_ words: String) {
        faults.append(words)
        tell(nil)
    }

    private static func tell(_ page: String?) {
        var said: [String: Any] = ["faults": faults]
        if let page, let known = try? JSONSerialization.jsonObject(with: Data(page.utf8)) as? [String: Any] {
            said.merge(known) { ours, _ in ours }
            said["faults"] = faults + (known["faults"] as? [String] ?? [])
        }
        guard let data = try? JSONSerialization.data(withJSONObject: said, options: .sortedKeys) else { return }
        teller.accessibilityLabel = String(decoding: data, as: UTF8.self)
    }

    /// Ready: a page of the app with words on it, and every picture in sight loaded.
    private static let question = """
        (() => {
          const main = document.querySelector('#app main')
          const seen = (one) => {
            const box = one.getBoundingClientRect()
            return box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth
          }
          const over = [...document.querySelectorAll('[role=dialog], dialog[open]')].filter(seen)
          return JSON.stringify({
            at: location.hash,
            wide: innerWidth,
            tall: innerHeight,
            opened: !!main && !main.matches('.launch') && main.innerText.trim().length > 20,
            loaded: document.readyState === 'complete' && [...document.images].every((one) => one.complete || !seen(one)),
            dish: document.querySelector('#app .viewer, #app .plate')?.dataset.state ?? '',
            over: over.map((one) => one.ariaLabel || one.innerText.slice(0, 60)).join(', '),
            faults: window.kucinoFaults ?? [],
          })
        })()
        """
}
#endif
