// De vrais glissers de souris (NSEvent down / dragged / up) dans une WKWebView hors écran, sur le jumeau : vue normale,
// batterie et séquenceur, à l'arrêt puis en lecture ; plusieurs notes à la fois (⌘ en glissant, ⌘A contre le menu). Lancé par essais/clics-webkit.sh ; seul : glisser <dossier ihm> [largeur hauteur]
import AppKit
import WebKit

let ihm = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
let L = CommandLine.arguments.count > 3 ? Double(CommandLine.arguments[2])! : 1440
let H = CommandLine.arguments.count > 3 ? Double(CommandLine.arguments[3])! : 900

final class Pages: NSObject, WKURLSchemeHandler {
    private static let types = ["html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8",
                                "css": "text/css; charset=utf-8", "json": "application/json", "wasm": "application/wasm", "ttf": "font/ttf"]
    func webView(_ w: WKWebView, start t: WKURLSchemeTask) {
        let url = t.request.url!
        let corps = try? Data(contentsOf: ihm.appendingPathComponent(url.path == "/" ? "index.html" : url.path))
        t.didReceive(HTTPURLResponse(url: url, statusCode: corps == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": Self.types[url.pathExtension] ?? "application/octet-stream", "Cache-Control": "no-store"])!)
        t.didReceive(corps ?? Data())
        t.didFinish()
    }
    func webView(_ w: WKWebView, stop t: WKURLSchemeTask) {}
}
final class Fenetre: NSWindow {
    override var isKeyWindow: Bool { true }
    override var isMainWindow: Bool { true }
}
setvbuf(stdout, nil, _IOLBF, 0)
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let taille = NSSize(width: L, height: H)
func attendre(_ s: Double) { RunLoop.main.run(until: Date().addingTimeInterval(s)) }
func fin(_ message: String, _ code: Int32) -> Never { print(message); exit(code) }

let fenetre = Fenetre(contentRect: NSRect(origin: .zero, size: taille), styleMask: [.borderless], backing: .buffered, defer: false)
let reglages = WKWebViewConfiguration()
reglages.setURLSchemeHandler(Pages(), forURLScheme: "fm1")
reglages.preferences.inactiveSchedulingPolicy = .none
reglages.websiteDataStore = .nonPersistent()
let vue = WKWebView(frame: NSRect(origin: .zero, size: taille), configuration: reglages)
let occultation = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
if vue.responds(to: occultation) { vue.perform(occultation, with: nil) }
fenetre.contentView = vue
fenetre.setFrameOrigin(NSPoint(x: -6000, y: -6000))
fenetre.orderBack(nil)
fenetre.makeFirstResponder(vue)
vue.load(URLRequest(url: URL(string: "fm1://app/index.html?jumeau")!))

@discardableResult
func js(_ corps: String, _ args: [String: Any] = [:]) -> Any? {
    var reponse: Result<Any, Error>?
    vue.callAsyncJavaScript(corps, arguments: args, in: nil, in: .page) { reponse = $0 }
    let debut = Date()
    while reponse == nil {
        if Date().timeIntervalSince(debut) > 30 { fin("muet : \(corps.prefix(80))", 2) }
        attendre(0.005)
    }
    switch reponse! {
    case .success(let v): return v is NSNull ? nil : v
    case .failure(let e): fin("erreur dans la page : \((e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e) : \(corps.prefix(160))", 2)
    }
}
func jusqua(_ condition: String, _ secondes: Double) -> Bool {
    let debut = Date()
    while Date().timeIntervalSince(debut) < secondes {
        if js("return Boolean(\(condition));") as? Bool == true { return true }
        attendre(0.03)
    }
    return false
}
// WebKit demande au Mac quels boutons sont enfoncés : la réponse doit venir de l'essai, pas de la vraie souris.
var boutonsTenus = 0
extension NSEvent { @objc class func essaiBoutonsTenus() -> Int { boutonsTenus } }
method_exchangeImplementations(class_getClassMethod(NSEvent.self, #selector(getter: NSEvent.pressedMouseButtons))!,
                               class_getClassMethod(NSEvent.self, #selector(NSEvent.essaiBoutonsTenus))!)
var numero = 0
func souris(_ type: NSEvent.EventType, _ x: Double, _ y: Double, _ drapeaux: NSEvent.ModifierFlags = []) {
    numero += 1
    if type == .leftMouseDown { boutonsTenus = 1 } else if type == .leftMouseUp { boutonsTenus = 0 }
    let e = NSEvent.mouseEvent(with: type, location: NSPoint(x: x, y: H - y), modifierFlags: drapeaux,
                               timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: fenetre.windowNumber,
                               context: nil, eventNumber: numero, clickCount: type == .mouseMoved || type == .leftMouseDragged ? 0 : 1, pressure: type == .leftMouseUp || type == .mouseMoved ? 0 : 1)!
    switch type {
    case .leftMouseDown: vue.mouseDown(with: e)
    case .leftMouseUp: vue.mouseUp(with: e)
    case .leftMouseDragged: vue.mouseDragged(with: e)
    default: vue.mouseMoved(with: e)
    }
}
func touche(_ code: UInt16, _ car: String, _ drapeaux: NSEvent.ModifierFlags) {
    for type in [NSEvent.EventType.keyDown, .keyUp] {
        let e = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: drapeaux, timestamp: ProcessInfo.processInfo.systemUptime,
                                 windowNumber: fenetre.windowNumber, context: nil, characters: car, charactersIgnoringModifiers: car, isARepeat: false, keyCode: code)!
        if type == .keyDown { vue.keyDown(with: e) } else { vue.keyUp(with: e) }
        attendre(0.03)
    }
}
// Un raccourci comme l'appli le reçoit : la fenêtre d'abord, le menu ensuite. « Tout sélectionner » (Panneau.swift) y est
// aussi : s'il part, la page n'a pas gardé ⌘A pour elle.
final class Menu: NSObject {
    var partis = 0
    @objc func tout(_ s: Any?) { partis += 1 }
}
let menu = Menu()
let edition = NSMenuItem(), liste = NSMenu(title: "Édition")
liste.addItem(withTitle: "Tout sélectionner", action: #selector(Menu.tout(_:)), keyEquivalent: "a").target = menu
edition.submenu = liste
app.mainMenu = NSMenu()
app.mainMenu!.addItem(edition)
func raccourci(_ code: UInt16, _ car: String) {
    let e = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command, timestamp: ProcessInfo.processInfo.systemUptime,
                             windowNumber: fenetre.windowNumber, context: nil, characters: car, charactersIgnoringModifiers: car, isARepeat: false, keyCode: code)!
    if !fenetre.performKeyEquivalent(with: e) { _ = app.mainMenu!.performKeyEquivalent(with: e) }
    attendre(0.25)
    js("await window.fm1.ctx.histoire.suite; await window.fm1.ctx.karma.vider();")
    attendre(0.15)
}
func point(_ sel: String, _ ou: String = "centre") -> (Double, Double) {
    guard let r = js("const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height];", ["sel": sel]) as? [Double] else { fin("introuvable : \(sel)", 2) }
    if ou == "bord" { return (r[0] + r[2] - 3, r[1] + r[3] / 2) }
    return (r[0] + r[2] / 2, r[1] + r[3] / 2)
}
// survol (ms), appui, tenue, n déplacements, relâchement
func glisser(_ a: (Double, Double), _ b: (Double, Double), survol: Double = 0.05, tenue: Double = 0.08, pas: Int = 8, drapeaux: NSEvent.ModifierFlags = []) {
    souris(.mouseMoved, a.0 - 2, a.1 - 1); attendre(0.02)
    souris(.mouseMoved, a.0, a.1); attendre(survol)
    souris(.leftMouseDown, a.0, a.1, drapeaux); attendre(tenue)
    if pas > 0 { for k in 1...pas { souris(.leftMouseDragged, a.0 + (b.0 - a.0) * Double(k) / Double(pas), a.1 + (b.1 - a.1) * Double(k) / Double(pas), drapeaux); attendre(0.02) } }
    souris(.leftMouseUp, b.0, b.1, drapeaux); attendre(0.25)
    js("await window.fm1.ctx.karma.vider();")
    attendre(0.15)
}
func clic(_ a: (Double, Double), tenue: Double = 0.12, drapeaux: NSEvent.ModifierFlags = []) { glisser(a, a, tenue: tenue, pas: 0, drapeaux: drapeaux) }
func choisies() -> String {
    return js("return [...document.querySelectorAll('.elu')].filter((e) => e.checkVisibility()).map((e) => (e.dataset.v ? e.dataset.v + '.' : '') + e.dataset.i).join(' ');") as? String ?? "?"
}
func piste(_ t: Int) -> String {
    return js("return window.fm1.ctx.karma.etat.pistes[t].pas.slice(0, 16).map((s) => (s.temps === 'note' ? s.notes.join('+') : s.temps === 'liaison' ? '~' : '.')).join(' ').replace(/(^\\.)?( \\.)+$/, '');", ["t": t]) as? String ?? "?"
}
func voie(_ v: Int) -> String {
    return js("return window.fm1.ctx.karma.etat.pistes[3].pas.slice(0, 16).map((s) => (s.voies[v].actif ? 'x' : '.')).join('');", ["v": v]) as? String ?? "?"
}
func vus() -> String {
    return js("const v = window.__vus; const t = Object.entries(v).map(([k, n]) => k + ':' + n).join(' '); for (const k of Object.keys(v)) delete v[k]; return t;") as? String ?? ""
}
var rates = 0
func dire(_ nom: String, _ obtenu: String, _ attendu: String) {
    let ok = obtenu == attendu
    if !ok { rates += 1 }
    print("\(ok ? "ok " : "KO ") \(nom) : « \(obtenu) »\(ok ? "" : " attendu « \(attendu) »")   [\(vus())]")
}

attendre(0.5)
guard jusqua("window.pretPourCapture === true", 60) else { fin("la page ne s’est pas chargée", 2) }
js("""
window.__vus = {};
for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture', 'gotpointercapture', 'dragstart', 'selectstart', 'click', 'mousedown'])
  addEventListener(type, () => { window.__vus[type] = (window.__vus[type] ?? 0) + 1; }, true);
const { ctx } = window.fm1;
await ctx.lecture.arreter();
ctx.choix.choisirPiste(0);
await ctx.karma.regler(0, 25, 0); await ctx.karma.regler(0, 26, 1);      // do majeur : une ligne par note
await ctx.karma.vider();
""")
attendre(0.6)
let ecrire = """
const { karma } = window.fm1.ctx;
for (let i = 0; i < 16; i++) await karma.reglerPas(t, i, { notes: [], temps: 'silence', accent: false, glisse: false });
for (const [i, n] of notes) await karma.reglerPas(t, i, n === '~' ? { notes: [], temps: 'liaison' } : { notes: [n], temps: 'note', velocite: 100, accent: false, glisse: false, niveaux: [0, 0, 0, 0], repetitions: [0, 0, 0, 0] });
await karma.vider();
"""
func poser(_ t: Int, _ notes: [[Any]]) { js(ecrire, ["t": t, "notes": notes]); attendre(0.3) }
let cse = { (i: Int) in "#seq .sq-grille [data-i=\"\(i)\"]" }
print("taille \(Int(L)) × \(Int(H)) · WebKit · vrais événements de souris")

for lecture in [false, true] {
    let quand = lecture ? "en lecture" : "à l’arrêt"
    if lecture {
        js("await window.fm1.ctx.lecture.basculer();")
        guard jusqua("window.fm1.ctx.karma.etat.transport.joue", 5) else { fin("la lecture ne part pas", 2) }
    }
    js("window.fm1.ctx.choix.choisirPiste(0); await window.fm1.ctx.karma.vider();"); attendre(0.5)
    poser(0, [[4, 60]])
    _ = vus()
    glisser(point(cse(4)), point(cse(8)))
    dire("vue normale, \(quand) : glisser la note du pas 5 au pas 9", piste(0), ". . . . . . . . 60")
    glisser(point(cse(8), "bord"), point(cse(10)))
    dire("vue normale, \(quand) : tirer le bord droit jusqu’au pas 11", piste(0), ". . . . . . . . 60 ~ ~")
    glisser(point(cse(9)), point(cse(3)))
    dire("vue normale, \(quand) : glisser la note longue par son milieu", piste(0), ". . 60 ~ ~")
    glisser(point(cse(4), "bord"), point(cse(2)))
    dire("vue normale, \(quand) : raccourcir par le bord", piste(0), ". . 60")
    let a = point(cse(2))
    let ligne = js("const c = document.querySelector(sel); return Math.max(6, c.querySelector('.sq-roll').getBoundingClientRect().height / Number(getComputedStyle(c).getPropertyValue('--n')));", ["sel": cse(2)]) as! Double
    glisser(a, (a.0, a.1 - 3 * ligne))
    dire("vue normale, \(quand) : glisser vers le haut de trois lignes (do majeur)", piste(0), ". . 65")
    poser(0, [[4, 60]])
    glisser(point(cse(4)), point(cse(8)), survol: 1.4)
    dire("vue normale, \(quand) : survol de 1,4 s (bulle) puis glisser", piste(0), ". . . . . . . . 60")
    poser(0, [[4, 60]])
    glisser(point(cse(4)), point(cse(8)), tenue: 0.6, pas: 30)
    dire("vue normale, \(quand) : appui tenu 0,6 s puis glisser lentement", piste(0), ". . . . . . . . 60")
    clic(point(cse(8)))
    dire("vue normale, \(quand) : clic sur la note (retirer)", piste(0), "")
    clic(point(cse(1)))
    dire("vue normale, \(quand) : un clic pose la note de la ligne visée", js("const b = document.querySelector(sel + ' .sq-note')?.getBoundingClientRect(); return b && Math.abs(b.top + b.height / 2 - y) <= Math.max(b.height, 6) ? 'sous la souris' : 'ailleurs';", ["sel": cse(1), "y": point(cse(1)).1]) as? String ?? "", "sous la souris")
    let posee = piste(0).split(separator: " ").last.map(String.init) ?? ""
    js("document.querySelector(sel).focus();", ["sel": cse(1)])
    touche(124, String(UnicodeScalar(NSRightArrowFunctionKey)!), [.option, .function, .numericPad])
    js("await window.fm1.ctx.karma.vider();"); attendre(0.2)
    dire("vue normale, \(quand) : Option + flèche droite", piste(0), ". . \(posee)")

    poser(0, [[4, 60]])
    glisser(point(cse(4)), point(cse(8)), drapeaux: [.option])
    dire("vue normale, \(quand) : Option en glissant, une copie", piste(0), ". . . . 60 . . . 60")

    // plusieurs notes à la fois
    let quatre: [[Any]] = [[0, 60], [2, 62], [4, 64], [8, 67]], QUATRE = "60 . 62 . 64 . . . 67"
    poser(0, quatre)
    func prendre() { glisser(point(cse(0)), point(cse(4)), drapeaux: [.command]) }
    prendre()
    dire("plusieurs notes, \(quand) : ⌘ en glissant les choisit, sans rien écrire", choisies() + "/" + piste(0), "0 2 4/" + QUATRE)
    glisser(point(cse(2)), point(cse(4)))
    dire("plusieurs notes, \(quand) : glisser l’une les déplace toutes", choisies() + "/" + piste(0), "2 4 6/. . 60 . 62 . 64 . 67")
    raccourci(6, "z")
    dire("plusieurs notes, \(quand) : un seul ⌘Z", choisies() + "/" + piste(0), "/" + QUATRE)
    prendre()
    clic(point(cse(8)), drapeaux: [.command])
    dire("plusieurs notes, \(quand) : ⌘-clic en ajoute une", choisies() + "/" + piste(0), "0 2 4 8/" + QUATRE)
    clic(point(cse(2)))
    dire("plusieurs notes, \(quand) : un clic simple ne supprime rien", choisies() + "/" + piste(0), "/" + QUATRE)
    js("document.activeElement.blur();")
    menu.partis = 0
    raccourci(0, "a")
    dire("plusieurs notes, \(quand) : ⌘A les prend toutes, le menu ne part pas", choisies() + "/" + String(menu.partis) + "/" + (js("return String(getSelection());") as? String ?? "?"), "0 2 4 8/0/")
    let haut = point(cse(2))
    glisser(haut, (haut.0, haut.1 - ligne))
    dire("plusieurs notes, \(quand) : vers le haut, une ligne pour toutes", piste(0), "62 . 64 . 65 . . . 69")
    raccourci(6, "z")
    prendre()
    glisser(point(cse(0)), point(cse(10)), drapeaux: [.option])
    dire("plusieurs notes, \(quand) : Option en glissant les copie", piste(0), QUATRE + " . 60 . 62 . 64")
    raccourci(6, "z")
    prendre()
    raccourci(2, "d")
    dire("plusieurs notes, \(quand) : ⌘D les recopie juste après", choisies() + "/" + piste(0), "8 10 12/60 . 62 . 64 . . . 60 . 62 . 64")
    raccourci(6, "z")
    prendre()
    touche(51, "\u{7f}", [])
    js("await window.fm1.ctx.karma.vider();"); attendre(0.2)
    dire("plusieurs notes, \(quand) : la touche Effacer les efface", piste(0), ". . . . . . . . 67")
    raccourci(6, "z")
    dire("plusieurs notes, \(quand) : un seul ⌘Z les ramène", piste(0), QUATRE)
    clic(point("#seq .choix-plusieurs"))
    glisser(point(cse(2)), point(cse(8)))
    dire("plusieurs notes, \(quand) : « Sélectionner » puis glisser", choisies() + "/" + piste(0), "2 4 8/" + QUATRE)
    touche(53, "\u{1b}", []); touche(53, "\u{1b}", [])
    dire("plusieurs notes, \(quand) : Échap deux fois, plus rien de choisi ni d’allumé", choisies() + "/" + (js("return document.querySelector('#seq .choix-plusieurs').getAttribute('aria-pressed');") as? String ?? "?"), "/false")

    // batterie, vue normale
    js("const { ctx } = window.fm1; ctx.choix.choisirPiste(3); await ctx.karma.vider(); for (let i = 0; i < 16; i++) for (const v of [1, 3]) await ctx.karma.reglerPasBatterie(i, v, { actif: false, niveau: 0, repetitions: 0 }); await ctx.karma.vider();")
    attendre(0.6)
    let bte = { (v: Int, i: Int) in "#seq .bt-case[data-v=\"\(v)\"][data-i=\"\(i)\"]" }
    _ = vus()
    clic(point(bte(1, 2)))
    dire("batterie, \(quand) : clic pose une frappe", voie(1), "..x.............")
    glisser(point(bte(1, 2)), point(bte(1, 6)))
    dire("batterie, \(quand) : glisser la frappe du pas 3 au pas 7", voie(1), "......x.........")
    glisser(point(bte(1, 6)), point(bte(3, 9)))
    dire("batterie, \(quand) : glisser la frappe vers un autre son", voie(1) + "/" + voie(3), "................/.........x......")
    clic(point(bte(3, 9)))
    dire("batterie, \(quand) : clic retire la frappe", voie(3), "................")
    clic(point(bte(1, 2)))
    glisser(point(bte(1, 2)), point(bte(1, 6)), drapeaux: [.option])
    dire("batterie, \(quand) : Option en glissant, une copie", voie(1), "..x...x.........")
    clic(point(bte(1, 2))); clic(point(bte(1, 6)))

    clic(point(bte(1, 2))); clic(point(bte(3, 5)))
    glisser(point(bte(1, 0)), point(bte(3, 7)), drapeaux: [.command])
    dire("batterie, \(quand) : ⌘ en glissant, le rectangle", choisies(), "1.2 3.5")
    glisser(point(bte(1, 2)), point(bte(1, 6)))
    dire("batterie, \(quand) : glisser l’une les déplace toutes", voie(1) + "/" + voie(3), "......x........./.........x......")
    raccourci(6, "z")
    dire("batterie, \(quand) : un seul ⌘Z", voie(1) + "/" + voie(3), "..x............./.....x..........")
    glisser(point(bte(1, 0)), point(bte(3, 7)), drapeaux: [.command])
    clic(point(bte(3, 5)))
    dire("batterie, \(quand) : un clic simple ne supprime rien", choisies() + "/" + voie(1) + "/" + voie(3), "/..x............./.....x..........")
    clic(point(bte(1, 2))); clic(point(bte(3, 5)))

    // séquenceur en direct
    js("window.fm1.ctx.sequenceur.ouvrir();"); attendre(0.8)
    poser(1, [[4, 62]])
    let bd = { (t: Int, i: Int) in ".sr-bande[data-piste=\"\(t)\"] [data-i=\"\(i)\"]" }
    _ = vus()
    glisser(point(bd(1, 4)), point(bd(1, 8)))
    dire("séquenceur, \(quand) : glisser la note (piste 2, non choisie)", piste(1), ". . . . . . . . 62")
    glisser(point(bd(1, 8), "bord"), point(bd(1, 10)))
    dire("séquenceur, \(quand) : tirer le bord droit", piste(1), ". . . . . . . . 62 ~ ~")
    poser(1, [[1, 62], [3, 64], [9, 65]])
    glisser(point(bd(1, 1)), point(bd(1, 4)), drapeaux: [.command])
    glisser(point(bd(1, 3)), point(bd(1, 6)))
    dire("séquenceur, \(quand) : plusieurs notes à la fois", choisies() + "/" + piste(1), "4 6/. . . . 62 . 64 . . 65")
    touche(53, "\u{1b}", [])
    dire("séquenceur, \(quand) : Échap les oublie, la vue reste", choisies() + "/" + (js("return document.body.dataset.vue ?? '';") as? String ?? "?"), "/sequenceur")
    let bt = { (v: Int, i: Int) in ".sr-batterie .bt-case[data-v=\"\(v)\"][data-i=\"\(i)\"]" }
    clic(point(bt(1, 2)))
    glisser(point(bt(1, 2)), point(bt(1, 6)))
    dire("séquenceur, \(quand) : batterie, poser puis glisser la frappe", voie(1), "......x.........")
    clic(point(bt(1, 6)))
    js("window.fm1.ctx.sequenceur.fermer();"); attendre(0.5)
    if lecture { js("await window.fm1.ctx.lecture.arreter();") }
}
// témoin : dans une saisie, ⌘A n'est pas pour la grille ; le menu (ou WebKit) sélectionne le texte
js("document.querySelector('.barre .bpm').focus();")
menu.partis = 0
raccourci(0, "a")
dire("témoin : dans le champ du tempo, ⌘A reste celui du Mac", choisies() + "/" + String(menu.partis), "/1")
let erreurs = js("return document.querySelector('#messages')?.innerText ?? '';") as? String ?? ""
print("messages à l’écran : \(erreurs.replacingOccurrences(of: "\n", with: " | "))")
fin(rates == 0 ? "tout passe" : "\(rates) ratés", rates == 0 ? 0 : 1)
