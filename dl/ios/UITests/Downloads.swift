// An iPhone visitor: real synthesized touches in Safari and on the Home Screen. Never signs in, never installs anything but the web apps.
import XCTest
let env = ProcessInfo.processInfo.environment
let out = env["DL_OUT"] ?? "/tmp/ios-out", site = "https://www.8020musicschool.com"
let safari = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari"), board = XCUIApplication(bundleIdentifier: "com.apple.springboard")
var results: [[String: Any]] = [], count = 0
func m(_ s: String, _ p: String) -> Bool { s.range(of: p, options: [.regularExpression, .caseInsensitive]) != nil }
/** Labels that promise a file for another system. */
let foreign = #"(macOS ZIP|Mac-Paket|Mac-App laden|APK laden|Windows-App laden|Für (Mac|Windows|Android) laden|Windows \(VST3\) laden|\.(zip|dmg|exe|pkg|apk)$|macOS 10\.15|Windows 7)"#

final class Downloads: XCTestCase {
  override func setUp() { continueAfterFailure = true; try? FileManager.default.createDirectory(atPath: out, withIntermediateDirectories: true) }
  func shot(_ n: String) -> String { count += 1; let f = String(format: "%03d-%@.png", count, n); try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: out + "/" + f)); return f }
  func save(_ r: [String: Any]) { results.append(r); print("ERGEBNIS", r); try? JSONSerialization.data(withJSONObject: results, options: [.prettyPrinted, .sortedKeys]).write(to: URL(fileURLWithPath: out + "/visit.json")) }
  func dump(_ a: XCUIApplication, _ n: String) { try? a.debugDescription.write(toFile: out + "/\(n).txt", atomically: true, encoding: .utf8) }
  func find(_ q: XCUIElementQuery, _ re: String) -> XCUIElement? { let e = q.matching(NSPredicate(format: "label MATCHES[c] %@", ".*(" + re + ").*")).firstMatch; return e.exists ? e : nil }
  /** The first page after the simulator starts can take long: wait for real text, then load once more. */
  // Test visits never count in analytics: the website recognises this marker and remembers it.
  func testURL(_ url: String) -> URL {
    var c = URLComponents(string: url)!; c.queryItems = (c.queryItems ?? []) + [URLQueryItem(name: "8020test", value: "1")]; return c.url!
  }
  func open(_ url: String) {
    for _ in 0..<3 {
      safari.terminate(); sleep(1); safari.open(testURL(url)); _ = safari.webViews.firstMatch.waitForExistence(timeout: 40)
      if safari.webViews.staticTexts.firstMatch.waitForExistence(timeout: 45) { break }
    }
    sleep(6)
    for _ in 0..<2 { if let b = find(safari.buttons, "^Weiter$|^Continue$|Not Now|Nicht jetzt|Später"), b.isHittable { b.tap(); sleep(1) } }
    if let b = find(safari.webViews.buttons, "Ablehnen|Nur notwendige|Nur essenzielle|Essential only"), b.isHittable { b.tap(); sleep(1) }
  }
  /** One frozen picture of the page, so moving content cannot break the reading. */
  func labels(_ a: XCUIElement, _ type: XCUIElement.ElementType) -> [String] {
    func walk(_ s: XCUIElementSnapshot) -> [String] { (s.elementType == type && !s.label.isEmpty ? [s.label] : []) + s.children.flatMap(walk) }
    for _ in 0..<4 { if let s = try? a.snapshot() { return walk(s) }; sleep(2) }; return []
  }
  func address() -> String { let f = safari.textFields.firstMatch; return (f.value as? String) ?? "" }
  /** Scrolls with the finger until the element can be touched. */
  func touch(_ e: XCUIElement) -> Bool {
    for _ in 0..<25 { let f = e.frame, h = safari.frame.height; if e.isHittable && f.midY > 120 && f.midY < h - 140 { e.tap(); return true }
      f.midY > h / 2 ? safari.swipeUp(velocity: .slow) : safari.swipeDown(velocity: .slow) }
    return false
  }
  func check(_ page: String, reveal: String? = nil, tap: String?, expect: String?) {
    open(site + page); let id = page.dropFirst().replacingOccurrences(of: "/", with: "-"); var r: [String: Any] = ["page": page, "shots": [shot(id)]]
    let l = labels(safari.webViews.firstMatch, .link), bad = l.filter { m($0, foreign) }; r["links"] = l; r["foreign"] = bad; r["empty"] = labels(safari.webViews.firstMatch, .staticText).isEmpty; var shots = r["shots"] as! [String]
    if let b = bad.first, let e = find(safari.webViews.links, NSRegularExpression.escapedPattern(for: b)) { r["foreignTapped"] = touch(e); sleep(5); shots.append(shot(id + "-fremde-datei"))
      open(site + page) }
    // Downloads for other systems sit in a closed section: open it like a visitor.
    if let v = reveal { let q = safari.webViews.descendants(matching: .any); r["revealed"] = find(q, "^" + v + "$").map(touch) ?? false; sleep(2); shots.append(shot(id + "-aufgeklappt")) }
    if let t = tap { if let e = find(safari.webViews.links, t) { r["tapped"] = touch(e); sleep(12); shots.append(shot(id + "-angetippt")); r["address"] = address(); r["text"] = String(labels(safari.webViews.firstMatch, .staticText).prefix(40).joined(separator: " · ").prefix(600)) } else { r["tapped"] = false } }
    if let x = expect { r["expected"] = find(safari.webViews.staticTexts, x) != nil || find(safari.webViews.buttons, x) != nil }
    r["shots"] = shots; dump(safari, id); save(r)
  }
  func testPages() {
    check("/connect", tap: nil, expect: "Du brauchst hier keine App")
    check("/piano-app/downloads", tap: "^Clavier öffnen$|Clavier im Browser öffnen|Im Browser spielen", expect: nil)
    check("/piano-app/downloads", reveal: "Alle Downloads", tap: "Installation öffnen", expect: nil)
    check("/piano-app/downloads/ios", tap: "Jetzt|Install|aktualisieren", expect: nil)
    check("/metronome/downloads", tap: "Metronom öffnen|Metronom im Browser öffnen", expect: nil)
    check("/plugins", tap: "^Metronom$|Web-Metronom", expect: nil)
    check("/plugins/eq", tap: nil, expect: "läuft nur am Mac")
  }
  func webApp(_ page: String, _ play: String) {
    let id = "app" + page.replacingOccurrences(of: "/", with: "-"); var r: [String: Any] = ["page": page, "webApp": true], shots: [String] = []
    defer { r["shots"] = shots; save(r) }
    open(site + page); shots.append(shot(id + "-safari"))
    let share = safari.buttons["ShareButton"]; if !share.exists { safari.swipeDown() }
    guard share.waitForExistence(timeout: 10) else { r["error"] = "RUNNER: Teilen-Knopf fehlt"; dump(safari, id); return }
    share.tap(); sleep(3); shots.append(shot(id + "-teilen"))
    let re = "Zum Home-Bildschirm|Add to Home Screen"
    for _ in 0..<6 { if let e = find(safari.cells, re) ?? find(safari.buttons, re) ?? find(safari.staticTexts, re), e.isHittable { e.tap(); break }; safari.swipeUp() }
    sleep(3); shots.append(shot(id + "-hinzufuegen")); let name = (safari.textFields.matching(NSPredicate(format: "hasKeyboardFocus == true")).firstMatch.value as? String) ?? ""; r["name"] = name
    guard let add = find(safari.buttons, "^Hinzufügen$|^Add$") else { r["error"] = "RUNNER: Hinzufügen fehlt"; dump(safari, id); return }
    add.tap(); sleep(5); shots.append(shot(id + "-home"))
    let icons = board.icons.matching(NSPredicate(format: "label == %@", name)); r["icon"] = icons.firstMatch.waitForExistence(timeout: 10)
    guard icons.count > 0 else { r["error"] = "Symbol fehlt auf dem Home-Bildschirm"; dump(board, id); return }
    for _ in 0..<4 { if icons.firstMatch.isHittable { break }; board.swipeLeft() }
    icons.firstMatch.tap(); sleep(15); shots.append(shot(id + "-gestartet"))
    let app = XCUIApplication(bundleIdentifier: "com.apple.webapp"); r["standalone"] = app.state == .runningForeground && safari.state != .runningForeground; dump(app, id)
    if let b = find(app.buttons, "^Ablehnen|Nur notwendige"), b.isHittable { b.tap(); sleep(1) }
    if let b = find(app.buttons, "Ohne Eingabe weiter") ?? find(app.links, "Ohne Eingabe weiter") ?? find(app.staticTexts, "Ohne Eingabe weiter"), b.isHittable { b.tap(); sleep(3); shots.append(shot(id + "-ohne-eingabe")) }
    r["buttons"] = Array(labels(app, .button).prefix(60))
    // Clavier waits for a played note by default; without microphone or keyboard it only runs with this switched off.
    if let w = find(app.switches, "^Wartemodus an$"), w.isHittable { w.tap(); sleep(1) }
    if let b = find(app.buttons, play) ?? find(app.switches, play), b.isHittable {
      r["pressed"] = b.label; b.tap(); sleep(3); let stop = "^(Stop|Stopp|Pause|Pausieren|Anhalten).*"
      shots.append(shot(id + "-laeuft")); sleep(2); shots.append(shot(id + "-laeuft-weiter")); dump(app, id + "-nach")
      r["played"] = find(app.buttons, stop) != nil || find(app.switches, stop) != nil
    } else { r["played"] = false }
    XCUIDevice.shared.press(.home); sleep(2)
  }
  func testWebApps() { webApp("/metronome", "^Play$|^Start$|^Abspielen$"); webApp("/piano-app", "^(Abspielen|Play|Wiedergabe|Start|Anhören).*") }
}
