// La fenêtre du panneau : ihm/ servie en fm1://app/, le pont avec le JavaScript, les fichiers de sauvegarde.
import AppKit
import UniformTypeIdentifiers
import WebKit

// MARK: - fm1://app/…

final class Pages: NSObject, WKURLSchemeHandler {
    private let racine: URL
    private static let types = [
        "html": "text/html; charset=utf-8", "js": "text/javascript; charset=utf-8", "mjs": "text/javascript; charset=utf-8",
        "css": "text/css; charset=utf-8", "json": "application/json", "wasm": "application/wasm", "svg": "image/svg+xml",
        "png": "image/png", "jpg": "image/jpeg", "webp": "image/webp", "ico": "image/x-icon", "txt": "text/plain; charset=utf-8",
        "ttf": "font/ttf", "otf": "font/otf", "woff": "font/woff", "woff2": "font/woff2",
    ]
    // Rien ne vient d'ailleurs ; `wasm-unsafe-eval` : le jumeau.
    private static let politique = "default-src 'self' fm1: blob: data:; script-src 'self' fm1: blob: 'wasm-unsafe-eval'; "
        + "style-src 'self' fm1: 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'none'"
    init(_ racine: URL) { self.racine = racine.standardizedFileURL }

    func webView(_ w: WKWebView, start t: WKURLSchemeTask) {
        guard let url = t.request.url else { return }
        let f = racine.appendingPathComponent(url.path.isEmpty || url.path == "/" ? "index.html" : url.path).standardizedFileURL
        let corps = url.host == "app" && f.path.hasPrefix(racine.path + "/") ? try? Data(contentsOf: f) : nil
        let reponse = HTTPURLResponse(url: url, statusCode: corps == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: [
            "Content-Type": Self.types[f.pathExtension.lowercased()] ?? "application/octet-stream",
            "Content-Length": "\(corps?.count ?? 0)", "Cache-Control": "no-store",
            "Content-Security-Policy": Self.politique,
        ])!
        t.didReceive(reponse); t.didReceive(corps ?? Data()); t.didFinish()
    }
    func webView(_ w: WKWebView, stop t: WKURLSchemeTask) {}
}

// Essai à la souris : WebKit demande au Mac quels boutons sont enfoncés (`event.buttons`), et le Mac n'en sait rien
// d'un événement fabriqué. La réponse vient alors de ce que l'essai tient.
private var boutonsTenus = 0
extension NSEvent {
    @objc fileprivate class func fm1BoutonsTenus() -> Int { boutonsTenus }
}
private func suivreBoutons() {
    guard let a = class_getClassMethod(NSEvent.self, #selector(getter: NSEvent.pressedMouseButtons)),
          let b = class_getClassMethod(NSEvent.self, #selector(NSEvent.fm1BoutonsTenus)) else { return }
    method_exchangeImplementations(a, b)
}

// MARK: - Fenêtre et pont

final class Vue: WKWebView {
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) { menu.removeAllItems() }   // pas de clic droit
}

/// Capture sur le jumeau, ou essai à la souris : fenêtre hors écran qui se dit active, car WebKit ne donne le survol qu'à une fenêtre active.
private final class FenetreActive: NSWindow {
    override var isKeyWindow: Bool { true }
    override var isMainWindow: Bool { true }
}

final class Panneau: NSObject, WKScriptMessageHandlerWithReply, WKNavigationDelegate {
    let fenetre: NSWindow
    private(set) var vue: Vue!
    private unowned let appli: Appli
    private let depart: URLRequest
    private var numero = 0                       // essai à la souris : rang des événements

    /// `horsEcran` : taille d'une capture, fenêtre sans bord posée loin de l'écran. `essaiSouris` : idem, pour
    /// l'essai à la souris (développement et FM1_SOURIS=1), qui se dit active et reçoit de vrais événements.
    init(_ appli: Appli, ihm: URL, horsEcran: NSSize?, essaiSouris: Bool = false) {
        self.appli = appli
        depart = URLRequest(url: URL(string: "fm1://app/index.html\(appli.requete)")!)
        let taille = horsEcran ?? NSSize(width: 1440, height: 900)
        fenetre = (appli.jumeau || essaiSouris ? FenetreActive.self : NSWindow.self).init(contentRect: NSRect(origin: .zero, size: taille),
                           styleMask: horsEcran == nil ? [.titled, .closable, .miniaturizable, .resizable] : [.borderless],
                           backing: .buffered, defer: false)
        super.init()

        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Pages(ihm), forURLScheme: "fm1")
        // Fenêtre cachée ou réduite : les minuteurs continuent (le PING qui garde WATCH ouvert).
        c.preferences.inactiveSchedulingPolicy = .none
        // Fenêtre sur un autre bureau ou recouverte : WebKit étire les minuteurs de la page (une attente de 50 ms en prend 500) et
        // une écriture sur le FM-1 durait dix fois plus. Réglages non documentés de WebKit : absents, on reste à la lenteur d'avant.
        for cle in ["hiddenPageDOMTimerThrottlingEnabled", "hiddenPageDOMTimerThrottlingAutoIncreases", "pageVisibilityBasedProcessSuppressionEnabled"]
        where c.preferences.responds(to: NSSelectorFromString("_set\(cle.prefix(1).uppercased())\(cle.dropFirst()):")) {
            c.preferences.setValue(false, forKey: cle)
        }
        c.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "fm1")
        var script = """
        addEventListener('DOMContentLoaded', () => {
          const s = new CSSStyleSheet();
          s.replaceSync('* { -webkit-user-select: none; user-select: none; -webkit-user-drag: none; }'
            + ' input, textarea, [contenteditable] { -webkit-user-select: text; user-select: text; }');
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, s];
        });
        addEventListener('contextmenu', (e) => e.preventDefault());
        """
        if appli.dev || appli.capture { script += """

        {
          const dire = (niveau, a) => window.webkit.messageHandlers.fm1.postMessage(
            { t: 'journal', niveau, texte: a.map((x) => x instanceof Error ? `${x}\\n${x.stack}` : typeof x === 'object' ? JSON.stringify(x) : String(x)).join(' ') });
          for (const n of ['log', 'warn', 'error']) {
            const f = console[n].bind(console);
            console[n] = (...a) => { f(...a); dire(n, a); };
          }
          addEventListener('securitypolicyviolation', (e) => dire('error', [`CSP ${e.violatedDirective} ${e.blockedURI}`]), true);
          addEventListener('error', (e) => dire('error', [`${e.message ?? 'ressource introuvable'} ${e.filename ?? e.target?.src ?? e.target?.href ?? ''}:${e.lineno ?? ''}`]), true);
          addEventListener('unhandledrejection', (e) => dire('error', ['rejet non traité', e.reason]));
        }
        """ }
        c.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true))

        vue = Vue(frame: NSRect(origin: .zero, size: taille), configuration: c)
        vue.navigationDelegate = self
        vue.allowsMagnification = false
        vue.allowsBackForwardNavigationGestures = false
        vue.underPageBackgroundColor = .black
        vue.isInspectable = appli.dev
        // Capture : WebKit croit la fenêtre hors écran cachée et ne dessine plus (requestAnimationFrame muet).
        let occultation = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
        if horsEcran != nil && vue.responds(to: occultation) { vue.perform(occultation, with: nil) }   // nil = faux

        fenetre.title = "KarMAC - FM1"
        fenetre.appearance = NSAppearance(named: .darkAqua)
        fenetre.backgroundColor = .black
        fenetre.isReleasedWhenClosed = false
        fenetre.contentView = vue
        if horsEcran == nil {
            fenetre.contentMinSize = NSSize(width: 1280, height: 800)
            fenetre.collectionBehavior = [.fullScreenPrimary]
            // Première ouverture : tout l'écran utile. Ensuite, la taille et la place choisies.
            if !fenetre.setFrameUsingName("fm1-panneau") {
                if let e = NSScreen.main ?? NSScreen.screens.first { fenetre.setFrame(e.visibleFrame, display: false) } else { fenetre.center() }
            }
            fenetre.setFrameAutosaveName("fm1-panneau")
            fenetre.initialFirstResponder = vue
            fenetre.makeKeyAndOrderFront(nil)                    // sans `activate` : on ne vole pas le premier plan
        } else if essaiSouris {
            // À gauche et sous tous les écrans (un écran à gauche commence à x négatif) : jamais visible.
            let gauche = NSScreen.screens.map(\.frame.minX).min() ?? 0, bas = NSScreen.screens.map(\.frame.minY).min() ?? 0
            fenetre.setFrameOrigin(NSPoint(x: min(-3000, gauche - taille.width - 500), y: min(-3000, bas - taille.height - 500)))
            fenetre.orderFrontRegardless()                       // sans `activate` : hors écran, et jamais au premier plan
            fenetre.makeFirstResponder(vue)
            suivreBoutons()
        } else {
            fenetre.setFrameOrigin(NSPoint(x: -30000, y: -30000))
            fenetre.orderFrontRegardless()
        }
        vue.load(depart)
        // Essai du paquet de développement : tue n fois le processus de la page, toutes les 3 s.
        if appli.dev, let n = environnement["FM1_ESSAI_MORT_PAGE"].flatMap(Int.init) {
            for i in 0..<n {
                DispatchQueue.main.asyncAfter(deadline: .now() + 3 * Double(i + 1)) { [weak self] in
                    let tuer = NSSelectorFromString("_killWebContentProcessAndResetState")
                    if let v = self?.vue, v.responds(to: tuer) { v.perform(tuer) }
                }
            }
        }
    }

    // MARK: Essai à la souris (développement et FM1_SOURIS=1 seulement, voir Appli.appeler)

    /// `essai.souris` {type: bas|haut|bouge|glisse, x, y (pixels CSS de la page), bouton: 0|2, mods: [maj, alt, cmd, ctrl]}
    /// `essai.touche` {type: bas|haut, code (virtuel macOS), texte, brut (sans modificateur), mods, repete}
    /// `essai.capture` {nom} : la vue en PNG dans FM1_CAPTURES. Jamais de pointeur du Mac ni de premier plan.
    func essai(_ nom: String, _ a: [String: Any], _ fin: @escaping (Any?, String?) -> Void) {
        var mods: NSEvent.ModifierFlags = []
        for m in a["mods"] as? [String] ?? [] {
            switch m { case "maj": mods.insert(.shift); case "alt": mods.insert(.option); case "cmd": mods.insert(.command)
                       case "ctrl": mods.insert(.control); default: fin(nil, "modificateur inconnu : \(m)"); return }
        }
        let type = a["type"] as? String ?? "", quand = ProcessInfo.processInfo.systemUptime
        numero += 1
        switch nom {
        case "essai.souris":
            guard let x = a["x"] as? Double, let y = a["y"] as? Double else { fin(nil, "x et y manquants"); return }
            let droit = a["bouton"] as? Int == 2
            let genre: NSEvent.EventType
            switch type {
            case "bas": genre = droit ? .rightMouseDown : .leftMouseDown
            case "haut": genre = droit ? .rightMouseUp : .leftMouseUp
            case "bouge": genre = .mouseMoved
            case "glisse": genre = droit ? .rightMouseDragged : .leftMouseDragged
            default: fin(nil, "type de souris inconnu"); return
            }
            if type == "bas" { boutonsTenus |= droit ? 2 : 1 }
            if type == "haut" { boutonsTenus &= droit ? ~2 : ~1 }
            let lieu = vue.convert(NSPoint(x: x, y: vue.isFlipped ? y : vue.bounds.height - y), to: nil)
            guard let e = NSEvent.mouseEvent(with: genre, location: lieu, modifierFlags: mods, timestamp: quand,
                                             windowNumber: fenetre.windowNumber, context: nil, eventNumber: numero,
                                             clickCount: genre == .mouseMoved ? 0 : 1, pressure: type == "haut" || type == "bouge" ? 0 : 1)
            else { fin(nil, "événement refusé"); return }
            switch genre {
            case .leftMouseDown: vue.mouseDown(with: e)
            case .rightMouseDown: vue.rightMouseDown(with: e)
            case .leftMouseUp: vue.mouseUp(with: e)
            case .rightMouseUp: vue.rightMouseUp(with: e)
            case .leftMouseDragged: vue.mouseDragged(with: e)
            case .rightMouseDragged: vue.rightMouseDragged(with: e)
            default:
                let simuler = NSSelectorFromString("_simulateMouseMove:")
                if vue.responds(to: simuler) { vue.perform(simuler, with: e) } else { vue.mouseMoved(with: e) }
            }
            fin([:], nil)
        case "essai.touche":
            guard let code = (a["code"] as? Int).flatMap(UInt16.init(exactly:)) else { fin(nil, "code manquant"); return }
            let texte = a["texte"] as? String ?? ""
            guard let e = NSEvent.keyEvent(with: type == "haut" ? .keyUp : .keyDown, location: .zero, modifierFlags: mods, timestamp: quand,
                                           windowNumber: fenetre.windowNumber, context: nil, characters: texte,
                                           charactersIgnoringModifiers: a["brut"] as? String ?? texte, isARepeat: a["repete"] as? Bool ?? false, keyCode: code)
            else { fin(nil, "événement refusé"); return }
            if fenetre.firstResponder !== vue { fenetre.makeFirstResponder(vue) }
            // Comme le Mac : la page a d'abord un raccourci ⌘, le menu ensuite.
            if type == "haut" { vue.keyUp(with: e) }
            else if mods.contains(.command) { if !vue.performKeyEquivalent(with: e) { _ = NSApp.mainMenu?.performKeyEquivalent(with: e) } }
            else { vue.keyDown(with: e) }
            fin([:], nil)
        case "essai.capture":
            guard let dossier = environnement["FM1_CAPTURES"], let n = a["nom"] as? String, !n.contains("/"), !n.hasPrefix(".")
            else { fin(nil, "FM1_CAPTURES ou nom manquant"); return }
            let config = WKSnapshotConfiguration()
            config.afterScreenUpdates = true
            vue.takeSnapshot(with: config) { [self] image, erreur in
                let l = Int(vue.bounds.width), h = Int(vue.bounds.height)
                guard let image, let bits = NSBitmapImageRep(
                    bitmapDataPlanes: nil, pixelsWide: l, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4,
                    hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)
                else { fin(nil, "capture impossible : \(erreur?.localizedDescription ?? "?")"); return }
                NSGraphicsContext.saveGraphicsState()
                NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bits)
                image.draw(in: NSRect(x: 0, y: 0, width: l, height: h))
                NSGraphicsContext.restoreGraphicsState()
                do {
                    let u = URL(fileURLWithPath: dossier).appendingPathComponent("\(n).png")
                    try bits.representation(using: .png, properties: [:])!.write(to: u)
                    fin(["chemin": u.path], nil)
                } catch { fin(nil, error.localizedDescription) }
            }
        default: fin(nil, "appel inconnu : \(nom)")
        }
    }

    /// Un ordre de la télécommande (ihm/pilote.js, qui tient la liste des ordres) ; `fin` reçoit la réponse en JSON.
    func piloter(_ ordre: String, _ piste: Int, fin: @escaping (String) -> Void) {
        vue.callAsyncJavaScript("if (!window.fm1?.piloter) throw new Error('l’appli s’ouvre encore'); return JSON.stringify(await window.fm1.piloter(o, p))",
                                arguments: ["o": ordre, "p": piste], in: nil, in: .page) { r in
            switch r {
            case .success(let v): fin(v as? String ?? "null")
            case .failure(let e): fin("erreur : " + ((e as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? e.localizedDescription))
            }
        }
    }

    /// Vers le JavaScript (voir pont-natif.js).
    func emettre(_ type: String, _ donnees: Any) {
        vue.callAsyncJavaScript("window.__fm1?.(t, d)", arguments: ["t": type, "d": donnees], in: nil, in: .page, completionHandler: nil)
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage,
                               replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard m.frameInfo.securityOrigin.protocol == "fm1", let q = m.body as? [String: Any], let t = q["t"] as? String
        else { replyHandler(nil, "message refusé"); return }
        if appli.jumeau && t != "journal" { replyHandler(nil, "refusé : la page est sur le jumeau"); return }
        switch t {
        case "sysex":
            let bruts = q["args"] as? [Int] ?? []
            guard let cmd = (q["cmd"] as? Int).flatMap(UInt8.init(exactly:)), bruts.count == (q["args"] as? [Any])?.count,
                  bruts.allSatisfy({ (0...127).contains($0) })
            else { replyHandler(nil, "commande ou octets refusés (0 à 127)"); return }
            let octets = bruts.map { UInt8($0) }
            appli.avantEcriture(cmd)
            appli.midi.interroger(cmd, octets,
                                  delai: (q["delai"] as? Double).map { min(max($0, 20), 30_000) / 1000 },
                                  reprises: (q["reprises"] as? Int).map { min(max($0, 0), 5) }, ecran: true) { r in
                DispatchQueue.main.async { [weak appli = self.appli] in
                    appli?.apresEcriture(cmd, octets, try? r.get())
                    switch r {
                    case .success(let o): replyHandler(o.map(Int.init), nil)
                    case .failure(let e): replyHandler(nil, e.message)
                    }
                }
            }
        case "appeler":
            appli.appeler(q["nom"] as? String ?? "", q["args"] as? [String: Any] ?? [:]) { replyHandler($0, $1) }
        case "pret": replyHandler(appli.etat(), nil)
        case "journal":
            fputs("page \(q["niveau"] as? String ?? "") : \(q["texte"] as? String ?? "")\n", stderr)
            replyHandler(nil, nil)
        default: replyHandler(nil, "message inconnu")
        }
    }

    // Rien d'autre que les pages de l'appli (un fichier lâché sur la fenêtre ne remplace pas l'écran).
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction,
                 decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        decisionHandler(["fm1", "about", "blob", "data"].contains(a.request.url?.scheme ?? "") ? .allow : .cancel)
    }
    private var morts = [Date]()
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
        fputs("page : processus mort\n", stderr)
        appli.pageMorte()
        morts = morts.filter { $0.timeIntervalSinceNow > -60 } + [Date()]
        if morts.count <= 3 { w.load(depart); return }
        w.loadHTMLString("<meta charset='utf-8'><body style='background:#000;color:#ddd;font:18px system-ui;padding:3em'>"
                         + "<p>L'écran a planté plusieurs fois de suite.</p><p>Quitte FM-1 (⌘Q) puis rouvre-la.</p>", baseURL: nil)
    }

    /// Attend `window.pretPourCapture` (30 s au plus), enregistre l'image en `largeur × hauteur` pixels et quitte.
    func capturer(vers fichier: URL) {
        let limite = Date().addingTimeInterval(30)
        func essayer() {
            vue.evaluateJavaScript("window.pretPourCapture === true") { [self] r, _ in
                let pret = r as? Bool == true
                if !pret && Date() < limite { DispatchQueue.main.asyncAfter(deadline: .now() + 0.1, execute: essayer); return }
                survoler { [self] in photographier(vers: fichier, pret: pret) }
            }
        }
        essayer()
    }

    /// `--survol <sélecteur CSS>` (jumeau seulement) : de vrais événements de souris envoyés à la vue, jamais au pointeur du Mac.
    private func survoler(_ suite: @escaping () -> Void) {
        let a = CommandLine.arguments
        guard appli.jumeau, let i = a.firstIndex(of: "--survol"), i + 1 < a.count else { suite(); return }
        let js = "window.__bouge = 0; addEventListener('pointermove', () => window.__bouge++, true); const r = document.querySelector(s)?.getBoundingClientRect(); return r ? [r.x + r.width / 2, r.y + r.height / 2] : null"
        NotificationCenter.default.post(name: NSWindow.didBecomeKeyNotification, object: fenetre)
        vue.callAsyncJavaScript(js, arguments: ["s": a[i + 1]], in: nil, in: .page) { [self] r in
            guard case .success(let v) = r, let p = v as? [Double] else { fputs("survol : \(a[i + 1]) introuvable\n", stderr); exit(1) }
            for (k, ecart) in [40.0, 12, 3, 0].enumerated() {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.05 * Double(k)) { [self] in
                    let lieu = vue.convert(NSPoint(x: p[0] + ecart, y: vue.isFlipped ? p[1] : vue.bounds.height - p[1]), to: nil)
                    if let e = NSEvent.mouseEvent(with: .mouseMoved, location: lieu, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                                                  windowNumber: fenetre.windowNumber, context: nil, eventNumber: k, clickCount: 0, pressure: 0) {
                        let simuler = NSSelectorFromString("_simulateMouseMove:")      // l'essai de WebKit : ne dépend pas de la fenêtre active
                        if vue.responds(to: simuler) { vue.perform(simuler, with: e) } else { vue.mouseMoved(with: e) }
                    }
                }
            }
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.5) { [self] in
                vue.evaluateJavaScript("const b = document.querySelector('#bulle'); b.matches(':popover-open') ? b.innerText : `aucune bulle (${window.__bouge} mouvements reçus)`") { t, _ in
                    print("survol \(a[i + 1]) : \((t as? String ?? "?").replacingOccurrences(of: "\n", with: " | "))"); suite()
                }
            }
        }
    }

    private func photographier(vers fichier: URL, pret: Bool) {
                let config = WKSnapshotConfiguration()
                config.afterScreenUpdates = true
                vue.takeSnapshot(with: config) { [self] image, erreur in
                    let l = Int(vue.bounds.width), h = Int(vue.bounds.height)
                    guard let image, let bits = NSBitmapImageRep(
                        bitmapDataPlanes: nil, pixelsWide: l, pixelsHigh: h, bitsPerSample: 8, samplesPerPixel: 4,
                        hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)
                    else { fputs("capture impossible : \(erreur?.localizedDescription ?? "?")\n", stderr); exit(1) }
                    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bits)
                    image.draw(in: NSRect(x: 0, y: 0, width: l, height: h))
                    do { try bits.representation(using: .png, properties: [:])!.write(to: fichier) }
                    catch { fputs("capture non écrite : \(error.localizedDescription)\n", stderr); exit(1) }
                    print("capture \(l)×\(h) : \(fichier.path)\(pret ? "" : " (pretPourCapture jamais reçu en 30 s)")")
                    exit(pret ? 0 : 1)
                }
    }
}

// MARK: - Sauvegardes (~/Music/FM-1/Sauvegardes/)

/// Tout reste dans ce dossier. Jamais d'écrasement silencieux, jamais de suppression définitive.
final class Fichiers {
    let dossier: URL
    private let gestion = FileManager.default
    let file = DispatchQueue(label: "fm1.fichiers", qos: .userInitiated)
    private var lus = [String: (date: Date, taille: Int, fiche: [String: Any])]()

    init(dossier: URL) { self.dossier = dossier }

    /// Sur la file des fichiers ; la réponse revient sur le fil principal.
    func enArrierePlan(_ fin: @escaping (Any?, String?) -> Void, _ travail: @escaping () throws -> Any) {
        file.async {
            do { let r = try travail(); DispatchQueue.main.async { fin(r, nil) } }
            catch {
                let m = (error as? Panne)?.message ?? error.localizedDescription
                DispatchQueue.main.async { fin(nil, m) }
            }
        }
    }

    /// Un son, une chanson, une boucle : leur suite dit ce que c'est, même dans le Finder. Tout le reste finit en « .json ».
    private func suite(_ nom: String) -> String {
        [".fm1son.json", ".fm1chanson.json", ".fm1morceau.json"].first { nom.lowercased().hasSuffix($0) } ?? ".json"
    }

    func nettoyer(_ nom: String) -> String {
        var s = nom.precomposedStringWithCanonicalMapping
            .components(separatedBy: CharacterSet(charactersIn: "/\\:").union(.controlCharacters)).joined(separator: "-")
            .trimmingCharacters(in: .whitespaces)
        let fin = suite(s)
        if s.lowercased().hasSuffix(fin) { s.removeLast(fin.count) }
        while s.hasPrefix(".") || s.hasPrefix(" ") { s.removeFirst() }
        s = String(s.prefix(100)).trimmingCharacters(in: .whitespaces)
        return (s.isEmpty ? "Sauvegarde" : s) + fin
    }

    private func coupe(_ nom: String) -> (String, String) {
        let fin = suite(nom)
        return (String(nom.dropLast(fin.count)), fin)
    }

    /// Un fichier qui existe déjà dans le dossier, désigné par son seul nom.
    private func existant(_ nom: Any?) throws -> URL {
        guard let nom = nom as? String, !nom.contains("/"), !nom.hasPrefix("."), nom.lowercased().hasSuffix(".json")
        else { throw Panne(message: "nom refusé") }
        let u = dossier.appendingPathComponent(nom)
        guard (try? u.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true
        else { throw Panne(message: "fichier introuvable : \(nom)") }
        return u
    }

    private func libre(_ nom: String) -> URL {
        let (base, fin) = coupe(nom)
        var u = dossier.appendingPathComponent(nom), n = 2
        while gestion.fileExists(atPath: u.path) { u = dossier.appendingPathComponent("\(base) \(n)\(fin)"); n += 1 }
        return u
    }

    private func objet(_ d: Data) -> [String: Any]? { (try? JSONSerialization.jsonObject(with: d)) as? [String: Any] }

    /// Écriture atomique : un fichier à côté, puis renommage (qui échoue si la place est prise).
    /// `sansCorbeille` : la copie en direct réécrit son fichier de l'heure, la chanson ouverte le sien, d'un bloc. Refusé
    /// (donc Corbeille) pour tout fichier qui n'est ni une sauvegarde automatique de l'appli ni une chanson.
    private func poser(_ donnees: Data, _ nom: String, remplacer: Bool, sansCorbeille: Bool = false) throws -> URL {
        try gestion.createDirectory(at: dossier, withIntermediateDirectories: true)
        let tmp = dossier.appendingPathComponent(".\(UUID().uuidString).tmp")
        try donnees.write(to: tmp)
        defer { try? gestion.removeItem(at: tmp) }
        var u = libre(nom)
        if remplacer {
            u = dossier.appendingPathComponent(nom)
            if gestion.fileExists(atPath: u.path) {
                let ancien = (try? Data(contentsOf: u)).flatMap(objet)
                let suivi = (ancien?["fm1"] as? [String: Any])?["automatique"] as? Bool == true || ancien?["format"] as? String == "fm1-chanson"
                if sansCorbeille, suivi { _ = try gestion.replaceItemAt(u, withItemAt: tmp); return u }
                try gestion.trashItem(at: u, resultingItemURL: nil)
            }
        }
        try gestion.moveItem(at: tmp, to: u)
        return u
    }

    func lister() throws -> [[String: Any]] {
        try gestion.createDirectory(at: dossier, withIntermediateDirectories: true)
        let iso = ISO8601DateFormatter()
        return try gestion.contentsOfDirectory(at: dossier, includingPropertiesForKeys: [.fileSizeKey, .contentModificationDateKey],
                                               options: .skipsHiddenFiles)
            .filter { $0.pathExtension.lowercased() == "json" }
            .map { u in fiche(u, iso) }
            .sorted { ($0["date"] as! String) > ($1["date"] as! String) }
    }

    /// Un fichier n'est relu que si sa date ou sa taille a changé.
    private func fiche(_ u: URL, _ iso: ISO8601DateFormatter) -> [String: Any] {
        var fraiche = u; fraiche.removeAllCachedResourceValues()
        let v = try? fraiche.resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey])
        let date = v?.contentModificationDate ?? .distantPast, taille = v?.fileSize ?? 0
        if let c = lus[u.path], c.date == date, c.taille == taille { return c.fiche }
        let d = (try? Data(contentsOf: u)).flatMap(objet), fm1 = d?["fm1"] as? [String: Any]
        let nom = u.lastPathComponent, format = d?["format"] as? String
        let f: [String: Any] = [
            "nom": nom, "titre": fm1?["nom"] as? String ?? (format == "fm1-morceau" || format == "fm1-chanson" ? d?["nom"] as? String : nil) ?? coupe(nom).0, "note": fm1?["note"] as? String ?? "",
            "date": d?["date"] as? String ?? iso.string(from: date), "firmware": d?["firmware"] as? String ?? "",
            "auto": fm1?["automatique"] as? Bool ?? false, "taille": taille,
            "type": nom.hasSuffix(".fm1son.json") || format == "fm1-son" ? "son"
                : nom.hasSuffix(".fm1chanson.json") || format == "fm1-chanson" ? "chanson"
                : nom.hasSuffix(".fm1morceau.json") || format == "fm1-morceau" ? "morceau"
                : format == "sloop-backup" ? "sauvegarde" : "autre"]
        lus[u.path] = (date, taille, f)
        return f
    }

    func lire(_ a: [String: Any]) throws -> String {
        guard let s = String(data: try Data(contentsOf: existant(a["nom"])), encoding: .utf8) else { throw Panne(message: "fichier illisible") }
        return s
    }

    func ecrire(_ a: [String: Any]) throws -> [String: Any] {
        guard let nom = a["nom"] as? String, let d = (a["contenu"] as? String)?.data(using: .utf8), objet(d) != nil
        else { throw Panne(message: "nom ou contenu JSON manquant") }
        return ["nom": try poser(d, nettoyer(nom), remplacer: a["remplacer"] as? Bool == true,
                                  sansCorbeille: a["sansCorbeille"] as? Bool == true).lastPathComponent]
    }

    func renommer(_ a: [String: Any]) throws -> [String: Any] {
        let avant = try existant(a["nom"])
        guard let voulu = a["nouveau"] as? String, !voulu.trimmingCharacters(in: .whitespaces).isEmpty
        else { throw Panne(message: "nouveau nom manquant") }
        var nom = nettoyer(voulu)
        nom = coupe(nom).0 + suite(avant.lastPathComponent)
        // Même nom à la casse près : le fichier lui-même, pas un voisin.
        let apres = nom.lowercased() == avant.lastPathComponent.lowercased() ? dossier.appendingPathComponent(nom) : libre(nom)
        if nom != avant.lastPathComponent { try gestion.moveItem(at: avant, to: apres) }
        // Le titre affiché suit le nom du fichier, même quand seul le titre était à refaire (un import du même titre).
        let titre = coupe(apres.lastPathComponent).0
        if var d = objet(try Data(contentsOf: apres)), d["fm1"] is [String: Any] || ["fm1-morceau", "fm1-chanson"].contains(d["format"] as? String ?? "") {
            if var fm1 = d["fm1"] as? [String: Any] { fm1["nom"] = titre; d["fm1"] = fm1 } else { d["nom"] = titre }
            try JSONSerialization.data(withJSONObject: d, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes])
                .write(to: apres, options: .atomic)
        }
        return ["nom": apres.lastPathComponent]
    }

    func corbeille(_ a: [String: Any]) throws -> [String: Any] {
        try gestion.trashItem(at: existant(a["nom"]), resultingItemURL: nil)
        return [:]
    }

    func montrer(_ a: [String: Any]) throws -> [String: Any] {
        try gestion.createDirectory(at: dossier, withIntermediateDirectories: true)
        if a["nom"] != nil { NSWorkspace.shared.activateFileViewerSelecting([try existant(a["nom"])]) }
        else { NSWorkspace.shared.open(dossier) }
        return [:]
    }

    func exporter(_ a: [String: Any], _ fenetre: NSWindow, _ fin: @escaping (Any?, String?) -> Void) throws {
        let donnees: Data, propose: String
        if a["nom"] != nil { let u = try existant(a["nom"]); donnees = try Data(contentsOf: u); propose = u.lastPathComponent }
        else {
            guard let d = (a["contenu"] as? String)?.data(using: .utf8) else { throw Panne(message: "rien à exporter") }
            donnees = d; propose = nettoyer(a["propose"] as? String ?? "FM-1.json")
        }
        let p = NSSavePanel()
        p.nameFieldStringValue = propose; p.allowedContentTypes = [.json]; p.canCreateDirectories = true
        p.beginSheetModal(for: fenetre) { r in
            guard r == .OK, let u = p.url else { fin(["annule": true], nil); return }
            do { try donnees.write(to: u, options: .atomic); fin(["chemin": u.path], nil) }   // le panneau a fait confirmer
            catch { fin(nil, error.localizedDescription) }
        }
    }

    func importer(_ fenetre: NSWindow, _ fin: @escaping (Any?, String?) -> Void) {
        let p = NSOpenPanel()
        p.allowedContentTypes = [.json]; p.allowsMultipleSelection = false; p.canChooseDirectories = false
        p.beginSheetModal(for: fenetre) { [self] r in
            guard r == .OK, let u = p.url else { fin(["annule": true], nil); return }
            do {
                var d = try Data(contentsOf: u)
                guard d.count < 20_000_000, var o = objet(d), var s = String(data: d, encoding: .utf8),
                      ["sloop-backup", "fm1-son", "fm1-morceau", "fm1-chanson"].contains(o["format"] as? String ?? "") || u.lastPathComponent.hasSuffix(".fm1son.json")
                else { throw Panne(message: "Ce fichier n'est ni une sauvegarde, ni une chanson, ni une boucle, ni un son du FM-1.") }
                // Comme au dépôt par glisser (sauvegardes.js) : venue d'ailleurs, une copie automatique devient une version
                // gardée, sinon le tri des automatiques la réécrit ou la jette.
                if let fm1 = o["fm1"] as? [String: Any], fm1["automatique"] as? Bool == true {
                    var propre: [String: Any] = ["note": fm1["note"] as? String ?? "", "automatique": false, "syncOrigine": fm1["syncOrigine"] ?? NSNull()]
                    if let n = fm1["nom"] as? String, !n.isEmpty { propre["nom"] = n }
                    o["fm1"] = propre
                    d = try JSONSerialization.data(withJSONObject: o, options: [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes])
                    s = String(decoding: d, as: UTF8.self)
                }
                fin(["nom": try poser(d, nettoyer(u.lastPathComponent), remplacer: false).lastPathComponent, "contenu": s], nil)
            } catch { fin(nil, (error as? Panne)?.message ?? error.localizedDescription) }
        }
    }
}

// MARK: - Menus (Édition : sans elle, pas de copier-coller dans les champs)

extension Appli {
    @objc func menuFichier(_ entree: NSMenuItem) {
        guard let action = entree.representedObject as? String else { return }
        panneau.fenetre.makeKeyAndOrderFront(nil)
        panneau.emettre("menu", ["action": action])
    }
}

func menus() -> NSMenu {
    let barre = NSMenu()
    func menu(_ titre: String, _ entrees: [(String, Selector?, String, NSEvent.ModifierFlags)]) {
        let item = NSMenuItem(), sous = NSMenu(title: titre)
        for (t, action, touche, m) in entrees {
            if action == nil { sous.addItem(.separator()); continue }
            sous.addItem(withTitle: t, action: action, keyEquivalent: touche).keyEquivalentModifierMask = m
        }
        item.submenu = sous; barre.addItem(item)
    }
    menu("KarMAC - FM1", [("Masquer KarMAC - FM1", #selector(NSApplication.hide(_:)), "h", .command), ("", nil, "", []),
                  ("Quitter KarMAC - FM1", #selector(NSApplication.terminate(_:)), "q", .command)])
    // Fichier : la page fait le travail (un seul chemin de code, sauvegardes.js).
    let fichier = NSMenuItem(), liste = NSMenu(title: "Fichier")
    for (titre, action, touche, m) in [("Garder une version", "garder", "s", NSEvent.ModifierFlags.command),
                                       ("Importer…", "importer", "o", .command),
                                       ("Exporter tout…", "exporter", "e", [.command, .shift]),
                                       ("Exporter le son de la piste…", "son", "", []),
                                       ("", "", "", []),
                                       ("Montrer les sauvegardes dans le Finder", "finder", "", [])] {
        if action.isEmpty { liste.addItem(.separator()); continue }
        let entree = liste.addItem(withTitle: titre, action: #selector(Appli.menuFichier(_:)), keyEquivalent: touche)
        entree.keyEquivalentModifierMask = m
        entree.representedObject = action
    }
    fichier.submenu = liste; barre.addItem(fichier)
    menu("Édition", [("Annuler", Selector(("undo:")), "z", .command), ("Rétablir", Selector(("redo:")), "z", [.command, .shift]), ("", nil, "", []),
                     ("Couper", #selector(NSText.cut(_:)), "x", .command), ("Copier", #selector(NSText.copy(_:)), "c", .command),
                     ("Coller", #selector(NSText.paste(_:)), "v", .command), ("Tout sélectionner", #selector(NSText.selectAll(_:)), "a", .command)])
    menu("Présentation", [("Plein écran", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control])])
    menu("Fenêtre", [("Réduire", #selector(NSWindow.performMiniaturize(_:)), "m", .command),
                     ("Fermer", #selector(NSWindow.performClose(_:)), "w", .command)])
    // Aide : la page montre la page demandée (composants/aide.js).
    let aide = NSMenuItem(), fiches = NSMenu(title: "Aide")
    for (titre, action, touche) in [("Aide KarMAC", "aide", "?"), ("", "", ""),
                                    ("Comment ça marche", "aide:chanson", ""), ("Boucle, chanson ou chaîne ?", "aide:jouer", ""),
                                    ("Une deuxième boucle", "aide:deuxieme", ""), ("Faire une chanson", "aide:enchainer", ""),
                                    ("Changer de chanson", "aide:changer", ""), ("Du Mac au FM-1", "aide:mettre", ""),
                                    ("Revenir en arrière", "aide:avant", "")] {
        if action.isEmpty { fiches.addItem(.separator()); continue }
        fiches.addItem(withTitle: titre, action: #selector(Appli.menuFichier(_:)), keyEquivalent: touche).representedObject = action
    }
    aide.submenu = fiches; barre.addItem(aide)
    NSApp.helpMenu = fiches
    return barre
}
