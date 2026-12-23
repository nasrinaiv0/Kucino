import Foundation

let links = try String(contentsOfFile: CommandLine.arguments[1], encoding: .utf8)
let policy = Navigation(sources: Set(links.split(separator: "\n").map(String.init)))
for source in policy.sources {
    precondition(URL(string: source)?.absoluteString == source, source)
}
let cases = try String(contentsOfFile: CommandLine.arguments[2], encoding: .utf8)
let rows = cases.split(separator: "\n")
for row in rows {
    let entry = row.split(separator: " ", maxSplits: 1)
    let page = entry[0] == "page"
    let source = entry[0] == "source"
    let inner: Navigation.Action = entry[0] == "player" ? .player : .block
    let url = String(entry[1])
    precondition(Navigation.isPage(url) == page, url)
    precondition(policy.decide(url, main: false, get: true, tapped: true) == inner, url)
    precondition(policy.decide(url, main: false, get: true, tapped: false) == inner, url)
    precondition(policy.decide(url, main: false, get: false, tapped: true) == .block, url)
    precondition(policy.decide(url, main: true, get: false, tapped: true) == .block, url)
    precondition(policy.decide(url, main: true, get: true, tapped: false) ==
        (page ? .page : .block), url)
    precondition(policy.decide(url, main: true, get: true, tapped: true) ==
        (page ? .page : source ? .source : .block), url)
}
print("iOS navigation policy passed for \(rows.count) URLs")
