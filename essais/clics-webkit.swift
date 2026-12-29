// De vrais appuis de souris (NSEvent) sur la vraie page ihm/ dans une WKWebView hors écran, pont jumeau, lecture en
// cours : un bouton dont le texte est réécrit (ou la liste refaite) sous la souris perd son clic, ce que Chromium et
// `element.click()` ne montrent pas.
//   sh essais/clics-webkit.sh [dossier ihm]
// La page est servie en fm1://app/ comme dans l'appli. La fenêtre reste hors écran : rien ne passe au premier plan.
import AppKit
import WebKit

let ihm = URL(fileURLWithPath: CommandLine.arguments[1]).standardizedFileURL
let APPUIS = 5, DUREE = 0.12, CYCLES = 10, PAGES = 6      // PAGES : autant de boutons essayés de front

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

// Se dit active hors écran, comme pour les captures de l'appli.
final class Fenetre: NSWindow {
    override var isKeyWindow: Bool { true }
    override var isMainWindow: Bool { true }
}

setvbuf(stdout, nil, _IOLBF, 0)
let app = NSApplication.shared
app.setActivationPolicy(.prohibited)
let taille = NSSize(width: 1440, height: 900)

func attendre(_ s: Double) { RunLoop.main.run(until: Date().addingTimeInterval(s)) }
func fin(_ message: String, _ code: Int32) -> Never { print(message); exit(code) }

// La page dans sa propre fenêtre hors écran, avec son jumeau.
final class Page {
    let fenetre = Fenetre(contentRect: NSRect(origin: .zero, size: taille), styleMask: [.borderless], backing: .buffered, defer: false)
    let vue: WKWebView

    init() {
        let reglages = WKWebViewConfiguration()
        reglages.setURLSchemeHandler(Pages(), forURLScheme: "fm1")
        reglages.preferences.inactiveSchedulingPolicy = .none          // hors écran, les minuteries gardent leur rythme
        reglages.websiteDataStore = .nonPersistent()
        vue = WKWebView(frame: NSRect(origin: .zero, size: taille), configuration: reglages)
        let occultation = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        if vue.responds(to: occultation) { vue.perform(occultation, with: nil) }       // nil = faux
        fenetre.contentView = vue
        fenetre.setFrameOrigin(NSPoint(x: -3000, y: -3000))
        fenetre.orderBack(nil)
        vue.load(URLRequest(url: URL(string: "fm1://app/index.html?jumeau&scenario=joue")!))
    }

    // Le corps d'une fonction asynchrone, évalué dans la page.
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
        case .failure(let e): fin("erreur dans la page : \((e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e) : \(corps.prefix(120))", 2)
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
    // Un vrai événement de souris, au point (x, y) de la page.
    func souris(_ type: NSEvent.EventType, _ x: Double, _ y: Double) {
        let e = NSEvent.mouseEvent(with: type, location: NSPoint(x: x, y: Double(taille.height) - y), modifierFlags: [],
                                   timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: fenetre.windowNumber,
                                   context: nil, eventNumber: 0, clickCount: 1, pressure: 1)!
        if type == .leftMouseDown { vue.mouseDown(with: e) } else { vue.mouseUp(with: e) }
    }
}
// Un appui de 120 ms sur chaque point, les pages de front.
func appuis(_ points: [(Page, Double, Double)]) {
    for (p, x, y) in points { p.souris(.leftMouseDown, x, y) }
    attendre(DUREE)
    for (p, x, y) in points { p.souris(.leftMouseUp, x, y) }
    attendre(0.03)
}

let pages = (0..<PAGES).map { _ in Page() }
attendre(0.5)
for p in pages { guard p.jusqua("window.pretPourCapture === true", 60) else { fin("la page ne s’est pas chargée", 2) } }

// Écouteurs en capture sur window : hors Lecture / Arrêt, l'appui est compté et ne fait rien.
let preparation = """
const SEL = 'button, [role="button"], [role="switch"]';
// Ce qui désigne un bouton, même refait entre-temps.
const cle = (b) => [b.tagName, b.classList[0], b.id, JSON.stringify({ ...b.dataset, module: 0, bulle: 0, info: 0, titre: 0 }),
  b.getAttribute('aria-label') ?? b.textContent.trim()].join('|');
const essai = window.__essai = { SEL, cle, cible: null, clics: 0, libre: false };
for (const type of ['pointerdown', 'mousedown']) addEventListener(type, (e) => { if (!essai.libre) e.stopImmediatePropagation(); }, true);
addEventListener('click', (e) => {
  const b = e.target.closest?.(SEL);
  if (b && cle(b) === essai.cible) essai.clics++;
  if (!essai.libre) { e.preventDefault(); e.stopImmediatePropagation(); }
}, true);

// De quoi remplir les menus : une version, un morceau, une piste à part. La machine à l'arrêt, puis la lecture.
const { ctx } = window.fm1;
await ctx.pont.appeler('infobulles.reglages', { oui: false });
if (!await ctx.lecture.arreter()) throw new Error('arrêt impossible');
await ctx.sauvegardes.sauvegarder();
document.querySelector('.sv-bulle').hidePopover();           // message passager : il ne serait plus là à son tour
const M = await import('./morceaux.js');
const photo = await M.photographier(ctx.karma, {});
await ctx.pont.appeler('fichiers.ecrire', { nom: 'Essai.fm1morceau.json', contenu: M.controlerMorceau(
  { format: M.FORMAT, version: M.VERSION, firmware: ctx.karma.etat.machine.version, nom: 'Essai', date: new Date().toISOString(), ...photo }) });
await ctx.karma.regler(1, 25, (ctx.karma.etat.pistes[0].params[25] + 5) % 12);
await ctx.karma.vider();
await ctx.lecture.basculer();
"""
for p in pages {
    p.js(preparation)
    guard p.jusqua("window.fm1.ctx.karma.etat.transport.joue", 5) else { fin("la lecture ne part pas", 2) }
}

var rates: [String] = []
var boutons = 0, recus = 0

// [nom, ce qui ouvre la vue, sa racine, ce qui la ferme]
let VUES: [(String, String, String, String)] = [
    ("écran, piste 1", "", "body", ""),
    ("piste 4, batterie", "ctx.choix.choisirPiste(3);", "#detail, #seq", "ctx.choix.choisirPiste(0);"),
    ("séquenceur", "ctx.sequenceur.ouvrir();", "#sequenceur", "ctx.sequenceur.fermer();"),
    ("menu Branchements", "document.querySelector('#menu-branchements').showPopover();", "#menu-branchements", "document.querySelector('#menu-branchements').hidePopover();"),
    ("menu Tonalité", "document.querySelector('#tn-menu').showPopover();", "#tn-menu", "document.querySelector('#tn-menu').hidePopover();"),
    ("menu Morceaux", "await ctx.morceaux.ouvrir();", "#mx-menu", "document.querySelector('#mx-menu').hidePopover();"),
    ("fenêtre Sauvegardes", "await ctx.sauvegardes.ouvrir();", ".sv-boite", "document.querySelector('.sv-boite').close();"),
    ("fenêtre des sons", "ctx.ouvrirSons(0);", ".so-boite, dialog[open]", "document.querySelector('dialog[open]')?.close();"),
]

for (nom, ouvrir, racine, fermer) in VUES {
    // Les boutons visibles et non couverts ; Lecture / Arrêt a son essai à part.
    let listes = pages.map { p -> [[String: Any]] in
        p.js("const { ctx } = window.fm1; \(ouvrir)")
        attendre(0.2)
        return p.js("""
        const e = window.__essai;
        // Les boutons d'une ligne ne paraissent qu'au survol : tous montrés le temps de les relever.
        const survol = document.head.appendChild(document.createElement('style'));
        survol.textContent = '.bt-ligne-outils { visibility: visible !important; }';
        const vus = new Set();
        for (const r of document.querySelectorAll(racine)) {
          for (const b of r.querySelectorAll(e.SEL)) {
            const q = b.getBoundingClientRect();
            const x = q.x + q.width / 2, y = q.y + q.height / 2;
            if (b.disabled || b.matches('.lecture') || !q.width || !b.contains(document.elementFromPoint(x, y))) continue;
            vus.add(b);
          }
        }
        const releve = [...vus].map((b) => {
          const q = b.getBoundingClientRect();
          return { x: q.x + q.width / 2, y: q.y + q.height / 2, cle: e.cle(b), nom: (b.getAttribute('aria-label') || b.textContent).trim().replace(/\\s+/g, ' ').slice(0, 40) };
        });
        survol.remove();
        return releve;
        """, ["racine": racine]) as! [[String: Any]]
    }
    let nombre = listes[0].count
    // Toutes les pages sont la même : un bouton absent de l'une ne serait jamais essayé.
    if listes.contains(where: { $0.count != nombre }) { rates.append("\(nom) : les pages ne montrent pas les mêmes boutons \(listes.map(\.count))") }
    var total = 0
    for debut in stride(from: 0, to: nombre, by: PAGES) {
        let lot = (0..<PAGES).compactMap { k -> (Page, [String: Any])? in
            debut + k < listes[k].count ? (pages[k], listes[k][debut + k]) : nil
        }
        let points = lot.map { ($0.0, $0.1["x"] as! Double, $0.1["y"] as! Double) }
        // Un appui non compté amène la souris : des boutons ne paraissent qu'au survol de leur ligne.
        appuis(points)
        for (p, b) in lot { p.js("window.__essai.cible = cle; window.__essai.clics = 0;", ["cle": b["cle"]!]) }
        for _ in 0..<APPUIS { appuis(points) }
        for (p, b) in lot {
            let n = p.js("return window.__essai.clics;") as! Int
            total += n
            if n < APPUIS {
                let dessus = p.js("const h = document.elementFromPoint(x, y); return `${h?.tagName}.${h?.className}`;", ["x": b["x"]!, "y": b["y"]!]) as! String
                rates.append("\(nom) : « \(b["nom"]!) » \(n)/\(APPUIS) (sous la souris : \(dessus))")
            }
        }
    }
    boutons += nombre
    recus += total
    print("\(nom) : \(nombre) boutons, \(total)/\(nombre * APPUIS) clics")
    if nombre == 0 { rates.append("\(nom) : aucun bouton trouvé") }
    for p in pages { p.js("const { ctx } = window.fm1; \(fermer)") }
}

// Lecture puis Arrêt, à la souris, pour de vrai.
let page = pages[0]
page.js("window.__essai.cible = null; window.__essai.libre = true;")
var departs = 0, arrets = 0
for _ in 0..<CYCLES {
    page.js("await window.fm1.ctx.lecture.arreter();")
    attendre(0.25)
    guard let q = page.js("const q = document.querySelector('.barre .lecture').getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2];") as? [Double] else { break }
    appuis([(page, q[0], q[1])])
    guard page.jusqua("window.fm1.ctx.karma.etat.transport.joue", 2) else { continue }
    departs += 1
    attendre(0.3)
    appuis([(page, q[0], q[1])])
    if page.jusqua("!window.fm1.ctx.karma.etat.transport.joue && !window.fm1.ctx.lecture.joue", 2) { arrets += 1 }
}

print("boutons : \(boutons), clics reçus \(recus)/\(boutons * APPUIS)")
print("Lecture : \(departs)/\(CYCLES) départs, Arrêt : \(arrets)/\(CYCLES) arrêts")
if departs < CYCLES || arrets < CYCLES { rates.append("Lecture / Arrêt à la souris") }
for r in rates.prefix(60) { print("  raté · \(r)") }
if rates.count > 60 { print("  … et \(rates.count - 60) autres") }
fin(rates.isEmpty ? "clics WebKit : tout passe" : "clics WebKit : ÉCHEC (\(rates.count))", rates.isEmpty ? 0 : 1)
