// Les fichiers d'une prise (Prise.swift), sur des signaux fabriqués : sans FM-1 ni appareil audio. Les essais « autre volume »
// montent de petites images disque dans le dossier temporaire (TMPDIR) et les démontent.
//   swiftc -swift-version 5 -parse-as-library Prise.swift essais/wav-fichiers.swift -o <ailleurs>/essai && <ailleurs>/essai
import Foundation

@main struct Essai {
    static var rates = 0, faits = 0
    static func dit(_ quoi: String, _ ok: Bool, _ detail: String = "") { faits += 1; if !ok { rates += 1; print("✗   \(quoi) \(detail)") } }
    static let taux = 48_000
    static let fm = FileManager.default

    /// `signal(trame, canal)` versé dans un brut par le même chemin que le fil audio : tampon tournant, fil d'écriture.
    static func brut(_ url: URL, canaux: Int, trames: Int, _ signal: (Int, Int) -> Float) throws -> Brut {
        let b = try Brut(url, canaux: canaux, capacite: taux)
        let bloc = 512
        var t = 0, tampon = [Float](repeating: 0, count: bloc * canaux)
        while t < trames {
            let n = min(bloc, trames - t)
            for i in 0..<n { for c in 0..<canaux { tampon[i * canaux + c] = signal(t + i, c) } }
            while !b.anneau.place(n) { usleep(2000) }
            tampon.withUnsafeMutableBufferPointer { p in for c in 0..<canaux { b.anneau.poser(c, p.baseAddress! + c, pas: canaux, trames: n) } }
            b.anneau.valider(n)
            t += n
        }
        b.fermer()
        return b
    }

    struct Lu { let canaux: Int, taux: Int, trames: Int, x: [Int32]; let tailleRiff: Int, tailleData: Int, octets: Int, bits: Int
        func s(_ i: Int, _ c: Int = 0) -> Float { Float(x[i * canaux + c]) / 8_388_607 }
        var crete: Float { Float(x.map { abs($0) }.max() ?? 0) / 8_388_607 }
        var premier: Int { (0..<trames).first { i in (0..<canaux).contains { abs(s(i, $0)) > 0.001 } } ?? -1 }
    }
    static func lire(_ url: URL) throws -> Lu {
        let d = [UInt8](try Data(contentsOf: url))
        func mot(_ i: Int, _ n: Int) -> Int { (0..<n).reduce(0) { $0 | Int(d[i + $1]) << (8 * $1) } }
        let canaux = mot(22, 2), data = mot(40, 4)
        var x = [Int32](); x.reserveCapacity(data / 3)
        for i in stride(from: 44, to: 44 + data, by: 3) { x.append(Int32(bitPattern: UInt32(mot(i, 3)) << 8) >> 8) }
        return Lu(canaux: canaux, taux: mot(24, 4), trames: data / (3 * canaux), x: x, tailleRiff: mot(4, 4), tailleData: data, octets: d.count, bits: mot(34, 2))
    }
    /// Tout dans un seul dossier, bruts compris.
    static func seul(_ d: URL) -> Lieu { Lieu(choisi: nil, defaut: d, travail: d.appendingPathComponent(".en-cours")) }
    /// Note chaque taille sous laquelle un fichier de `dossier` se laisse voir, jusqu'à `finir`.
    final class Guetteur: @unchecked Sendable {
        private let verrou = NSLock(), fini = DispatchSemaphore(value: 0)
        private var vu = [String: Set<Int>](), arret = false
        init(_ dossier: URL) {
            Thread.detachNewThread { [self] in
                var stop = false
                while !stop {
                    verrou.lock(); stop = arret; verrou.unlock()
                    for n in Essai.visibles(dossier) {
                        let o = (try? FileManager.default.attributesOfItem(atPath: dossier.appendingPathComponent(n).path)[.size] as? Int) ?? -1
                        verrou.lock(); vu[n, default: []].insert(o); verrou.unlock()
                    }
                    usleep(200)
                }
                fini.signal()
            }
        }
        func finir() -> [String: Set<Int>] { verrou.lock(); arret = true; verrou.unlock(); fini.wait(); return vu }
    }
    @discardableResult static func hdiutil(_ a: String...) -> Bool {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/usr/bin/hdiutil"); p.arguments = a
        p.standardOutput = FileHandle.nullDevice; p.standardError = FileHandle.nullDevice
        guard (try? p.run()) != nil else { return false }
        p.waitUntilExit()
        return p.terminationStatus == 0
    }
    /// Un son calculé, comme la page l'envoie : `x(trame, canal)` en entiers 16 bits, par blocs de `parBloc` trames.
    static func enBase64(_ de: Int, _ a: Int, _ x: (Int, Int) -> Int16) -> String {
        var d = Data(capacity: (a - de) * 4)
        for t in de..<a { for c in 0..<2 { let v = UInt16(bitPattern: x(t, c)); d.append(UInt8(v & 255)); d.append(UInt8(v >> 8)) } }
        return d.base64EncodedString()
    }
    static func calculer(_ lieu: Lieu, _ nom: String, trames: Int, parBloc: Int = 10_000, _ x: (Int, Int) -> Int16) throws -> Fabriquee? {
        let t = try Wav.preparer(lieu.travail)
        let c = try Calcul(t, nom: nom, taux: 44_100, canaux: 2, trames: trames)
        for de in stride(from: 0, to: trames, by: parBloc) { try c.ajouter(enBase64(de, min(trames, de + parBloc), x)) }
        try c.finir()
        return try Wav.fabriquer(t, dans: lieu)
    }
    static func message(_ fait: () throws -> Void) -> String { do { try fait(); return "" } catch { return (error as? PanneWav)?.message ?? "\(error)" } }
    static func visibles(_ d: URL) -> [String] { ((try? fm.contentsOfDirectory(atPath: d.path)) ?? []).filter { !$0.hasPrefix(".") }.sorted() }
    static func son(_ t: Int, _ de: Int, _ a: Int, _ amp: Float) -> Float { t >= de && t < a ? amp * (t % 96 < 48 ? 1 : -1) : 0 }

    static func main() throws {
        let ou = ProcessInfo.processInfo.environment["TMPDIR"].map { URL(fileURLWithPath: $0) } ?? fm.temporaryDirectory
        let racine = ou.appendingPathComponent("wav-essai-\(getpid())")
        try fm.createDirectory(at: racine, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: racine) }

        func prise(_ dossier: URL, _ base: String, enDossier: Bool, _ voies: [Voie], _ bruts: (URL) throws -> Void) throws -> Fabriquee? {
            let t = try Wav.preparer(seul(dossier).travail)
            try bruts(t)
            try Wav.noter(Prise(base: base, taux: taux, dossier: enDossier, voies: voies), t)
            return try Wav.fabriquer(t, dans: seul(dossier))
        }

        // stéréo : une seconde de silence, une demi-seconde de son à -26 dB, une queue faible, puis deux secondes de rien
        let d1 = racine.appendingPathComponent("stereo")
        let voies = Wav.voies(brut: "a", entrees: 2, noms: [])
        let signal: (Int, Int) -> Float = { t, c in son(t, 48_000, 72_000, c == 0 ? 0.05 : 0.025) + son(t, 72_000, 96_000, 0.0005) + son(t, 96_000, 120_000, 0.00001) }
        let f = try prise(d1, "2027-01-04 21h40", enDossier: false, voies) { _ = try brut($0.appendingPathComponent("a"), canaux: 2, trames: 192_000, signal) }
        let w = try lire(f!.url)
        dit("un seul fichier, au nom demandé", f!.nom == "2027-01-04 21h40.wav" && visibles(d1) == [f!.nom], "\(visibles(d1))")
        dit("WAV 24 bits stéréo à la cadence de la machine", w.bits == 24 && w.canaux == 2 && w.taux == 48_000)
        dit("en-tête exact", w.tailleRiff == w.octets - 8 && w.tailleData == w.octets - 44 && w.trames * 6 == w.tailleData, "\(w.tailleRiff) \(w.octets)")
        dit("silence du début enlevé, 20 ms gardées", w.premier == 960, "\(w.premier)")
        dit("traîne gardée jusqu'à -60 dB, le reste enlevé", w.trames == 960 + 48_000, "\(w.trames)")
        dit("plafond de +30 dB (crête à -26 dB : pas -1 dBFS)", abs(f!.gainDb - 24.98) < 0.1 || abs(f!.gainDb - 30) < 0.01, "\(f!.gainDb)")
        dit("crête à -1 dBFS", abs(20 * log10(Double(w.crete)) + 1) < 0.01, "\(20 * log10(Double(w.crete)))")
        dit("balance gauche/droite gardée", abs(w.s(1000, 0) / w.s(1000, 1) - 2) < 0.01)

        let f2 = try prise(d1, "2027-01-04 21h40", enDossier: false, voies) { _ = try brut($0.appendingPathComponent("a"), canaux: 2, trames: 96_000, signal) }
        dit("jamais d'écrasement : « (2) »", f2!.nom == "2027-01-04 21h40 (2).wav" && visibles(d1).count == 2)
        let fort = try prise(d1, "fort", enDossier: false, voies) { _ = try brut($0.appendingPathComponent("a"), canaux: 2, trames: 48_000) { t, _ in son(t, 0, 48_000, 1.0) } }
        let wf = try lire(fort!.url)
        dit("trop fort : baissé à -1 dBFS", abs(fort!.gainDb + 1) < 0.01 && abs(20 * log10(Double(wf.crete)) + 1) < 0.01)
        let faible = try prise(d1, "faible", enDossier: false, voies) { _ = try brut($0.appendingPathComponent("a"), canaux: 2, trames: 48_000) { t, _ in son(t, 0, 48_000, 0.002) } }
        dit("très faible : remonté de 30 dB au plus", abs(faible!.gainDb - 30) < 0.01, "\(faible!.gainDb)")
        let rien = try prise(d1, "muet", enDossier: false, voies) { _ = try brut($0.appendingPathComponent("a"), canaux: 2, trames: 48_000) { _, _ in 0.00002 } }
        dit("rien entendu : aucun fichier, rien qui traîne", rien == nil && visibles(d1).count == 4 && ((try? fm.contentsOfDirectory(atPath: d1.appendingPathComponent(".en-cours").path)) ?? []).isEmpty)

        // STEMS : piste 2 muette ; 7-8 ne sont pas gardés ; même gain et même origine
        let d2 = racine.appendingPathComponent("stems")
        dit("STEMS : 6 canaux gardés sur 8", Wav.gardes(8) == 6 && Wav.gardes(6) == 6 && Wav.gardes(2) == 2)
        let v2 = Wav.voies(brut: "s", entrees: 8, noms: ["Acid", "Elements", "Plaits"])
        let amp: [Float] = [0.1, 0, 0.02, 0.05, 0.01, 0.005], debut = [30_000, 0, 40_000, 24_000, 35_000, 35_000]
        let s = try prise(d2, "2027-01-04 22h00", enDossier: true, v2) {
            _ = try brut($0.appendingPathComponent("s"), canaux: 6, trames: 96_000) { t, c in son(t, debut[c], 60_000, amp[c]) }
        }
        dit("un dossier, un fichier par piste entendue plus le mix et les effets", visibles(d2) == ["2027-01-04 22h00"] && visibles(s!.url) == ["1 Acid.wav", "3 Plaits.wav", "4 Batterie.wav", "Effets.wav", "Mix.wav"], "\(visibles(s!.url))")
        let l = try ["1 Acid", "3 Plaits", "4 Batterie", "Effets", "Mix"].map { try lire(s!.url.appendingPathComponent("\($0).wav")) }
        dit("tous de la même longueur", Set(l.map(\.trames)).count == 1, "\(l.map(\.trames))")
        dit("pistes mono, effets et mix stéréo", l.map(\.canaux) == [1, 1, 1, 2, 2])
        dit("même origine : la batterie entre à 20 ms, l'acid 125 ms après", l[2].premier == 960 && l[0].premier == 960 + 6000 && l[1].premier == 960 + 16_000, "\(l.map(\.premier))")
        let g = l[0].s(10_000) / 0.1
        dit("même gain pour tous", abs(l[1].s(20_000) / 0.02 - g) < 0.01 && abs(l[2].s(10_000) / 0.05 - g) < 0.01 && abs(l[3].s(20_000, 0) / 0.01 - g) < 0.01, "\(g)")
        dit("le mix est la somme des pistes et des effets", abs(l[4].s(30_000, 0) - (l[0].s(30_000) + l[1].s(30_000) + l[2].s(30_000) + l[3].s(30_000, 0))) < 0.0001)
        dit("la crête de la prise (le mix) à -1 dBFS", abs(20 * log10(Double(l.map(\.crete).max()!)) + 1) < 0.01)
        dit("en-tête mono à longueur impaire : octet de bourrage compté", l[0].tailleRiff == l[0].octets - 8 && l[0].octets % 2 == 0)

        // piste par piste : chaque passe a son départ (heure du START), même longueur = les boucles, traînes comprises
        let d3 = racine.appendingPathComponent("serie")
        var p1 = Wav.voies(brut: "p1", entrees: 2, noms: [])[0], p2 = p1, mix = p1
        p1.nom = "1 Acid"; p1.debut = 4800; p1.duree = 48_000
        p2.nom = "4 Batterie"; p2.brut = "p2"; p2.debut = 9600; p2.duree = 48_000
        mix.nom = "Mix"; mix.brut = "p3"; mix.debut = 2400; mix.duree = 48_000
        let se = try prise(d3, "serie", enDossier: true, [p1, p2, mix]) {
            _ = try brut($0.appendingPathComponent("p1"), canaux: 2, trames: 100_000) { t, _ in son(t, 4800, 20_000, 0.1) }
            _ = try brut($0.appendingPathComponent("p2"), canaux: 2, trames: 100_000) { t, _ in son(t, 9600 + 12_000, 9600 + 60_000, 0.2) }   // traîne au-delà des boucles
            _ = try brut($0.appendingPathComponent("p3"), canaux: 2, trames: 40_000) { t, _ in son(t, 2400, 30_000, 0.3) }                // brut plus court que les boucles
        }
        let ls = try ["1 Acid", "4 Batterie", "Mix"].map { try lire(se!.url.appendingPathComponent("\($0).wav")) }
        dit("piste par piste : même longueur, celle de la plus longue traîne", ls.allSatisfy { $0.trames == 60_000 }, "\(ls.map(\.trames))")
        dit("calés au même départ, silence du début gardé", ls[0].premier == 0 && ls[1].premier == 12_000 && ls[2].premier == 0, "\(ls.map(\.premier))")
        dit("même gain", abs(ls[0].s(100) / 0.1 - ls[2].s(100) / 0.3) < 0.01)

        // tampon plein : compté, jamais tu
        let a = Anneau(canaux: 2, capacite: 1000)
        dit("tampon plein : la place est refusée et les trames perdues comptées", a.place(800) && { a.valider(800); return true }() && !a.place(300) && a.perdues == 300 && a.place(200))
        var vues = 0
        while a.prendre(128, { _, n in vues += n }) > 0 {}
        dit("tampon tournant : tout ressort", vues == 800 && a.place(1000))

        // disque qui refuse : ce qui est passé reste bon, la panne est dite
        let d4 = racine.appendingPathComponent("plein")
        let t4 = try Wav.preparer(seul(d4).travail)
        var passes = 0
        let b = try Brut(t4.appendingPathComponent("a"), canaux: 2, capacite: 48_000) { fd, p, n in passes += 1; return passes <= 3 && Brut.ecrireTout(fd, p, n) }
        var bloc = [Float](repeating: 0.1, count: 8192)
        for _ in 0..<8 {
            if b.anneau.place(4096) { bloc.withUnsafeMutableBufferPointer { p in for c in 0..<2 { b.anneau.poser(c, p.baseAddress! + c, pas: 2, trames: 4096) } }; b.anneau.valider(4096) }
            usleep(15_000)
        }
        b.fermer()
        dit("disque plein : panne signalée, ce qui est écrit est compté", b.panne && b.trames == 3 * 4096, "\(b.trames)")
        try Wav.noter(Prise(base: "coupe", taux: taux, dossier: false, voies: Wav.voies(brut: "a", entrees: 2, noms: [])), t4)
        let coupe = try Wav.fabriquer(t4, dans: seul(d4))
        let wc = try lire(coupe!.url)
        dit("disque plein : le fichier de ce qui a été joué est fini", wc.trames == 3 * 4096)

        // fin refusée par le disque : la prise reste, et se finit à l'ouverture suivante
        let d5 = racine.appendingPathComponent("reprise")
        let t5 = try Wav.preparer(seul(d5).travail)
        _ = try brut(t5.appendingPathComponent("a"), canaux: 2, trames: 48_000) { t, _ in son(t, 0, 48_000, 0.1) }
        try Wav.noter(Prise(base: "retrouvee", taux: taux, dossier: false, voies: Wav.voies(brut: "a", entrees: 2, noms: [])), t5)
        dit("la prise d'un programme vivant n'est pas touchée", Wav.reprendre(seul(d5)).isEmpty && fm.fileExists(atPath: t5.path))
        let mort = d5.appendingPathComponent(".en-cours/999999-x")
        try fm.moveItem(at: t5, to: mort)
        try fm.setAttributes([.posixPermissions: 0o500], ofItemAtPath: d5.path)
        dit("disque qui refuse la fin : rien de visible, la prise reste", Wav.reprendre(seul(d5)).isEmpty && visibles(d5).isEmpty && fm.fileExists(atPath: mort.appendingPathComponent("a").path))
        try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: d5.path)
        let r = Wav.reprendre(seul(d5))
        dit("reprise : le fichier est fini et le dossier de travail parti", r.map(\.nom) == ["retrouvee.wav"] && !fm.fileExists(atPath: mort.path))
        // rien à récupérer (série sans passage gardé, prise.json absent ou illisible) : le dossier part à la Corbeille
        let d6 = racine.appendingPathComponent("vide")
        let marque = "essai-\(getpid())"
        let morts = ["sans-voie", "sans-json", "illisible"].map { d6.appendingPathComponent(".en-cours/999999-\(marque)-\($0)") }
        for m in morts + [d6.appendingPathComponent(".en-cours/\(getppid())-\(marque)")] {
            try fm.createDirectory(at: m, withIntermediateDirectories: true)
            try Data([0, 0, 0, 0]).write(to: m.appendingPathComponent("passe-1.brut"))
        }
        try Wav.noter(Prise(base: "serie", taux: 0, dossier: true, voies: []), morts[0])
        try Data("{".utf8).write(to: morts[2].appendingPathComponent("prise.json"))
        dit("sans voie, sans prise.json ou illisible : rien de fabriqué, dossier parti", Wav.reprendre(seul(d6)).isEmpty && visibles(d6).isEmpty && morts.allSatisfy { !fm.fileExists(atPath: $0.path) })
        dit("sans prise.json mais programme vivant : intact", fm.fileExists(atPath: d6.appendingPathComponent(".en-cours/\(getppid())-\(marque)/passe-1.brut").path))
        let corbeille = fm.homeDirectoryForCurrentUser.appendingPathComponent(".Trash")
        let jetes = morts.map { corbeille.appendingPathComponent($0.lastPathComponent) }
        dit("à la Corbeille, pas effacé", jetes.allSatisfy { fm.fileExists(atPath: $0.appendingPathComponent("passe-1.brut").path) })
        jetes.forEach { try? fm.removeItem(at: $0) }           // les seuls dossiers de cet essai

        dit("dossier qui refuse dès le départ : une erreur claire", (try? Wav.preparer(URL(fileURLWithPath: "/dev/null/x"))) == nil)

        // le dossier choisi : là, absent, sans son disque, qui refuse
        let r7 = racine.appendingPathComponent("choix")
        let defaut = r7.appendingPathComponent("defaut"), choisi = r7.appendingPathComponent("choisi"), travail = r7.appendingPathComponent("travail")
        try fm.createDirectory(at: choisi, withIntermediateDirectories: true)
        let lieu = Lieu(choisi: choisi, defaut: defaut, travail: travail)
        let bip: (Int, Int) -> Int16 = { t, c in t % 96 < 48 ? 8000 : -8000 }
        let c1 = try calculer(lieu, "Là", trames: 20_000, bip)
        dit("dossier choisi : le fichier y va, rien ailleurs, rien à dire", visibles(choisi) == ["Là.wav"] && !fm.fileExists(atPath: defaut.path) && c1!.avis == nil && c1!.fichiers == ["Là.wav"])
        dit("les accents en un seul caractère, comme dans la page", [c1!.nom, c1!.fichiers[0], Wav.prises(choisi)[0]["nom"] as? String ?? ""].allSatisfy { Array($0.utf8) == Array("Là.wav".utf8) })
        dit("les bruts ne passent jamais par le dossier choisi", try fm.contentsOfDirectory(atPath: choisi.path) == ["Là.wav"] && fm.contentsOfDirectory(atPath: travail.path).isEmpty)
        var perdu = lieu; perdu.choisi = r7.appendingPathComponent("parti")
        let c2 = try calculer(perdu, "Ailleurs", trames: 20_000, bip)
        dit("dossier choisi absent : dans le dossier par défaut, et c'est dit", visibles(defaut) == ["Ailleurs.wav"] && c2!.avis?.hasPrefix("Le dossier « parti » est introuvable : l’enregistrement est dans ") == true, c2!.avis ?? "nil")
        dit("un dossier choisi absent n'est pas créé", !fm.fileExists(atPath: perdu.choisi!.path))
        let sansDisque = "/Volumes/fm1-essai-\(getpid())"
        perdu.choisi = URL(fileURLWithPath: sansDisque + "/Musique/Prises")
        let c3 = try calculer(perdu, "Ailleurs", trames: 20_000, bip)
        dit("disque débranché : nommé, rien de créé dans /Volumes", c3!.nom == "Ailleurs (2).wav" && c3!.avis?.hasPrefix("Le disque « fm1-essai-\(getpid()) » n’est pas branché : ") == true && !fm.fileExists(atPath: sansDisque), c3!.avis ?? "nil")
        try fm.setAttributes([.posixPermissions: 0o500], ofItemAtPath: choisi.path)
        let c4 = try calculer(lieu, "Refus", trames: 20_000, bip)
        dit("dossier choisi qui refuse l'écriture : pareil", c4!.url.deletingLastPathComponent().path == defaut.path && c4!.avis?.hasPrefix("Le dossier « choisi » refuse l’écriture : ") == true, c4!.avis ?? "nil")
        dit("choisir un dossier qui refuse : refusé tout de suite", Lieu.essayer(choisi) == "Le dossier « choisi » refuse l’écriture" && Lieu.essayer(perdu.choisi!) != nil)
        try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: choisi.path)
        dit("choisir un dossier qui va : rien n'y reste", Lieu.essayer(choisi) == nil && visibles(choisi) == ["Là.wav"])
        dit("le vrai disque de démarrage, vu par /Volumes, est branché", (try? fm.contentsOfDirectory(atPath: "/Volumes"))?.contains { Lieu.refus(URL(fileURLWithPath: "/Volumes/\($0)/Users/Shared")) == nil } == true)
        dit("le chemin se lit", Lieu.lisible(fm.homeDirectoryForCurrentUser.appendingPathComponent("Music/x")) == "~/Music/x"
            && Lieu.enClair(fm.homeDirectoryForCurrentUser.appendingPathComponent("Music/FM-1/Enregistrements")) == "Musique > FM-1 > Enregistrements")

        // reprise : les deux emplacements, vers le dossier choisi ; un calcul coupé s'efface
        func laisser(_ ou: URL, _ base: String) throws {
            let t = ou.appendingPathComponent("999999-\(base)")
            try fm.createDirectory(at: t, withIntermediateDirectories: true)
            _ = try brut(t.appendingPathComponent("a"), canaux: 2, trames: 24_000) { t, _ in son(t, 0, 24_000, 0.1) }
            try Wav.noter(Prise(base: base, taux: taux, dossier: false, voies: Wav.voies(brut: "a", entrees: 2, noms: [])), t)
        }
        try laisser(travail, "neuve"); try laisser(defaut.appendingPathComponent(".en-cours"), "ancienne")
        let coupee = travail.appendingPathComponent("999999-\(marque)-calcul")
        try fm.createDirectory(at: coupee, withIntermediateDirectories: true)
        let moitie = try Calcul(coupee, nom: "Coupée", taux: 44_100, canaux: 2, trames: 20_000)
        try moitie.ajouter(enBase64(0, 10_000, bip)); moitie.fermer()
        dit("reprise : l'ancien emplacement et le nouveau", Set(Wav.reprendre(lieu).map(\.nom)) == ["neuve.wav", "ancienne.wav"] && visibles(choisi) == ["Là.wav", "ancienne.wav", "neuve.wav"], "\(visibles(choisi))")
        dit("reprise : un calcul coupé s'efface, sans WAV ni Corbeille", try fm.contentsOfDirectory(atPath: travail.path).isEmpty && !fm.fileExists(atPath: corbeille.appendingPathComponent(coupee.lastPathComponent).path))

        // un son calculé par la page : ni blanc rogné, ni bloc déplacé
        let d8 = racine.appendingPathComponent("calcul"), l8 = seul(d8)
        let blanc: (Int, Int) -> Int16 = { t, c in t >= 44_100 && t < 66_150 ? (t % 96 < 48 ? 1 : -1) * (c == 0 ? 6000 : 3000) : 0 }
        let k1 = try calculer(l8, "Pluie", trames: 154_350, blanc), w1 = try lire(k1!.url)
        dit("calcul : 24 bits stéréo, 44,1 kHz, en-tête exact", w1.bits == 24 && w1.canaux == 2 && w1.taux == 44_100 && w1.tailleRiff == w1.octets - 8 && w1.tailleData == w1.octets - 44)
        dit("calcul : le blanc du début est entier", w1.premier == 44_100, "\(w1.premier)")
        dit("calcul : le blanc de fin est entier", w1.trames == 154_350 && k1!.secondes == 3.5, "\(w1.trames)")
        dit("calcul : crête à -1 dBFS, gain dit", abs(20 * log10(Double(w1.crete)) + 1) < 0.01 && abs(k1!.gainDb - (-1 - 20 * log10(6000.0 / 32_768))) < 0.01, "\(k1!.gainDb)")
        dit("calcul : gauche à gauche", abs(w1.s(50_000, 0) / w1.s(50_000, 1) - 2) < 0.001)
        let hasard: (Int, Int) -> Int16 = { t, c in Int16(truncatingIfNeeded: (t &* 2 &+ c) &* 40_503 >> 3) / 2 }
        let k2 = try calculer(l8, "Ordre", trames: 50_000, parBloc: 777, hasard), w2 = try lire(k2!.url), g2 = Float(pow(10, k2!.gainDb / 20))
        dit("calcul : 65 blocs, chaque échantillon à sa place", (0..<49_700).allSatisfy { t in (0..<2).allSatisfy { abs(w2.s(t, $0) - Float(hasard(t, $0)) / 32_768 * g2) < 2e-6 } })
        let k3 = try calculer(l8, "Pluie", trames: 20_000, bip)
        dit("calcul : jamais d'écrasement", try k3!.nom == "Pluie (2).wav" && k3!.fichiers == ["Pluie (2).wav"] && lire(k1!.url).trames == 154_350)
        dit("calcul : le nom de la chanson, nettoyé", try calculer(l8, "Nuit/jour : 2\n", trames: 2000, bip)!.nom == "Nuit-jour - 2-.wav" && calculer(l8, " ", trames: 2000, bip)!.nom == "Chanson.wav" && calculer(l8, "..x", trames: 2000, bip)!.nom == "Chanson (2).wav")
        dit("calcul : un nom tout en émojis tient", (try? calculer(l8, String(repeating: "👩‍👩‍👧‍👦", count: 40), trames: 2000, bip)) != nil)
        // piste par piste : un dossier, les fichiers reçus l'un après l'autre, à la même longueur et au même gain
        func plusieurs(_ nom: String, _ voies: [String], trames: Int, parBloc: Int, _ x: (Int, Int, Int) -> Int16) throws -> Fabriquee? {
            let t = try Wav.preparer(l8.travail)
            let c = try Calcul(t, nom: nom, taux: 44_100, canaux: 2, trames: trames, voies: voies)
            for k in voies.indices { for de in stride(from: 0, to: trames, by: parBloc) { try c.ajouter(enBase64(de, min(trames, de + parBloc)) { x(k, $0, $1) }) } }
            try c.finir()
            return try Wav.fabriquer(t, dans: l8)
        }
        let noms4 = ["1 Juno", "2 Elements", "Texture", "Mix"]
        let forces: [Int16] = [2000, 1000, 0, 4000], departs = [0, 9_600, 0, 19_200]
        func carre(_ t: Int, _ c: Int, _ force: Int16) -> Int16 { (t % 96 < 48 ? force : -force) * (c == 0 ? 1 : 2) }
        let pp1 = try plusieurs("Nuit - pistes", noms4, trames: 30_000, parBloc: 7_000) { k, t, c in t < departs[k] ? 0 : carre(t, c, forces[k]) }
        let ff1 = try pp1!.fichiers.map { try lire(pp1!.url.appendingPathComponent($0)) }
        dit("pistes : un dossier au nom de la chanson, sans le fichier muet", pp1!.nom == "Nuit - pistes" && pp1!.fichiers == ["1 Juno.wav", "2 Elements.wav", "Mix.wav"], "\(pp1!.nom) \(pp1!.fichiers)")
        dit("pistes : même longueur, début compris", ff1.map(\.trames) == [30_000, 30_000, 30_000] && ff1.map(\.canaux) == [2, 2, 2] && ff1.map(\.premier) == [0, 9_600, 19_200], "\(ff1.map(\.trames)) \(ff1.map(\.premier))")
        dit("pistes : même gain pour toutes, réglé sur la plus forte", abs(ff1[0].s(20_000, 0) / ff1[1].s(20_000, 0) - 2) < 0.001, "\(ff1[0].s(20_000, 0)) \(ff1[1].s(20_000, 0))")
        let pp2 = try plusieurs("Nuit - pistes", noms4, trames: 5000, parBloc: 5000) { _, t, c in bip(t, c) }
        dit("pistes : jamais d'écrasement", pp2!.nom == "Nuit - pistes (2)" && visibles(pp1!.url).count == 3, pp2!.nom)
        dit("pistes : sans titre, la date", try plusieurs("", noms4, trames: 5000, parBloc: 5000) { _, t, c in bip(t, c) }!.nom.hasPrefix(String(Wav.base().prefix(10))))
        dit("pistes : deux fois le même nom, refusé", message { try Calcul.verifier(taux: 44_100, canaux: 2, trames: 9, voies: ["Mix", "mix"]) } == "Son calculé refusé : deux fichiers du même nom.")
        for (quoi, combien, dernier, attendu) in [("un bloc à cheval", 1, 700, "Son calculé refusé : plus long qu’annoncé (1000 trames)."), ("un fichier en moins", 1, 0, "Son calculé incomplet : 1000 trames reçues sur 2000."), ("un fichier de trop", 2, 5, "Son calculé refusé : plus long qu’annoncé (1000 trames).")] {
            let t = try Wav.preparer(l8.travail)
            defer { try? fm.removeItem(at: t) }
            let c = try Calcul(t, nom: "Faux", taux: 44_100, canaux: 2, trames: 1000, voies: ["a", "b"])
            let m = message {
                for _ in 0..<combien { try c.ajouter(enBase64(0, 1000, bip)) }
                if quoi == "un bloc à cheval" { try c.ajouter(enBase64(0, dernier, bip)); try c.ajouter(enBase64(0, dernier, bip)) } else if dernier > 0 { try c.ajouter(enBase64(0, dernier, bip)) }
                try c.finir()
            }
            dit("pistes : \(quoi)", m == attendu, m)
        }
        let avant = visibles(d8)
        dit("calcul muet : aucun fichier", try calculer(l8, "Muet", trames: 20_000) { _, _ in 0 } == nil)
        // octets faux : une erreur claire, la même ensuite, et rien d'écrit
        func rate(_ gestes: (Calcul) throws -> Void) throws -> [String] {
            let t = try Wav.preparer(l8.travail)
            defer { try? fm.removeItem(at: t) }
            let c = try Calcul(t, nom: "Faux", taux: 44_100, canaux: 2, trames: 1000)
            let m = message { try gestes(c); try c.finir() }
            let p = try JSONDecoder().decode(Prise.self, from: Data(contentsOf: t.appendingPathComponent("prise.json")))
            return [m, message { try c.finir() }, p.inacheve == true && p.voies.isEmpty ? "" : "prise notée"]
        }
        let mille = enBase64(0, 1000, bip)
        let e1 = try rate { try $0.ajouter(mille); try $0.ajouter(enBase64(0, 1, bip)) }
        dit("octets : trop", e1[0] == "Son calculé refusé : plus long qu’annoncé (1000 trames)." && e1[1] == e1[0] && e1[2] == "", "\(e1)")
        let e2 = try rate { try $0.ajouter(enBase64(0, 999, bip)) }
        dit("octets : pas assez", e2[0] == "Son calculé incomplet : 999 trames reçues sur 1000." && e2[1] == e2[0] && e2[2] == "", "\(e2)")
        let e3 = try rate { try $0.ajouter(Data([1, 2, 3, 4, 5, 6]).base64EncodedString()) }
        dit("octets : une trame coupée", e3[0] == "Son calculé refusé : un bloc de 6 octets ne fait pas un nombre entier de trames." && e3[1] == e3[0] && e3[2] == "", "\(e3)")
        let e4 = try rate { try $0.ajouter("pas du base64 !") }
        dit("octets : illisibles", e4[0] == "Son calculé illisible : un bloc est abîmé." && e4[1] == e4[0] && e4[2] == "", "\(e4)")
        let e5 = try rate { $0.abandonner(); try $0.ajouter(mille) }
        dit("annulé : plus rien ne s'écrit", e5[0] == "Enregistrement annulé." && e5[1] == e5[0] && e5[2] == "", "\(e5)")
        dit("format : stéréo, une heure au plus, pas vide", message { try Calcul.verifier(taux: 44_100, canaux: 1, trames: 9) } != "" && message { try Calcul.verifier(taux: 44_100, canaux: 2, trames: 0) } != ""
            && message { try Calcul.verifier(taux: 44_100, canaux: 2, trames: 44_100 * 3600 + 1) } != "" && message { try Calcul.verifier(taux: 44_100, canaux: 2, trames: 44_100 * 3600) } == "")
        dit("les calculs ratés ne laissent rien", try visibles(d8) == avant && fm.contentsOfDirectory(atPath: l8.travail.path).isEmpty)

        // un autre volume : copie à l'écart puis renommage, un fichier n'apparaît qu'entier
        for (format, nom) in [("APFS", "apfs"), ("ExFAT", "exfat")] {
            let image = racine.appendingPathComponent("\(nom).sparseimage"), disque = racine.appendingPathComponent("disque-\(nom)")
            try fm.createDirectory(at: disque, withIntermediateDirectories: true)
            guard hdiutil("create", "-size", "150m", "-type", "SPARSE", "-fs", format, "-volname", "fm1-essai", image.path),
                  hdiutil("attach", image.path, "-nobrowse", "-mountpoint", disque.path) else { dit("image disque \(format)", false, "hdiutil refuse"); continue }
            var monte = true
            defer { if monte { hdiutil("detach", disque.path, "-force") } }
            let la = disque.appendingPathComponent("Prises"), secours = racine.appendingPathComponent("secours-\(nom)")
            try fm.createDirectory(at: la, withIntermediateDirectories: true)
            let l9 = Lieu(choisi: la, defaut: secours, travail: racine.appendingPathComponent("travail-\(nom)"))
            try fm.createDirectory(at: l9.travail, withIntermediateDirectories: true)
            dit("\(format) : c'est bien un autre volume", !Lieu.memeVolume(la, racine) && Lieu.memeVolume(racine, l9.travail))
            let guetteur = Guetteur(la)
            let m1 = try calculer(l9, "Loin", trames: 5_000_000, parBloc: 500_000, bip)
            let m2 = try calculer(l9, "Loin", trames: 20_000, bip)
            let vu = guetteur.finir()
            dit("\(format) : le fichier y est, entier, sans écraser", try m1!.url.path == la.appendingPathComponent("Loin.wav").path && m2!.nom == "Loin (2).wav" && m1!.avis == nil && lire(m1!.url).trames == 5_000_000)
            dit("\(format) : jamais vu à moitié écrit", vu["Loin.wav"] == [30_000_044] && vu["Loin (2).wav"] == [120_044] && vu.count == 2, "\(vu)")
            let t9 = try Wav.preparer(l9.travail)
            _ = try brut(t9.appendingPathComponent("s"), canaux: 6, trames: 48_000) { t, c in son(t, 0, 48_000, 0.1) }
            try Wav.noter(Prise(base: "Pistes", taux: taux, dossier: true, voies: Wav.voies(brut: "s", entrees: 6, noms: ["A", "B", "C"])), t9)
            let m3 = try Wav.fabriquer(t9, dans: l9)
            dit("\(format) : une prise à plusieurs fichiers", m3!.url.path == la.appendingPathComponent("Pistes").path && visibles(m3!.url) == ["1 A.wav", "2 B.wav", "3 C.wav", "4 Batterie.wav", "Effets.wav", "Mix.wav"] && m3!.fichiers == visibles(m3!.url), "\(visibles(m3!.url))")
            dit("\(format) : le travail et l'écart sont vides, rien au dossier par défaut", try fm.contentsOfDirectory(atPath: l9.travail.path).isEmpty && !fm.fileExists(atPath: secours.path)
                && ((fm.enumerator(atPath: disque.path)?.allObjects as? [String]) ?? []).filter { $0.hasSuffix(".wav") && !$0.hasPrefix("Prises/") }.isEmpty)
            // le disque se remplit : le fichier va au dossier par défaut
            fm.createFile(atPath: disque.appendingPathComponent("bourre").path, contents: Data(count: 70_000_000))
            let m4 = try calculer(l9, "Plein", trames: 1_000_000, parBloc: 500_000, bip)
            dit("\(format) : disque choisi presque plein, dossier par défaut et c'est dit", m4!.url.path == secours.appendingPathComponent("Plein.wav").path && m4!.avis?.hasPrefix("Pas assez de place sur le disque « fm1-essai » : l’enregistrement est dans ") == true && visibles(la) == ["Loin (2).wav", "Loin.wav", "Pistes"], m4!.avis ?? "nil")
            monte = !hdiutil("detach", disque.path)
            dit("\(format) : image démontée", !monte)
            let m5 = try calculer(l9, "Débranché", trames: 20_000, bip)
            dit("\(format) : disque parti, dossier par défaut, rien de créé à sa place", visibles(secours) == ["Débranché.wav", "Plein.wav"].sorted() && m5!.avis != nil && visibles(disque).isEmpty, "\(visibles(secours)) \(m5!.avis ?? "nil")")
        }

        // d'autres WAV dans le dossier choisi : pas les nôtres, pas listés, et ils ne cachent pas les nôtres
        let d9 = racine.appendingPathComponent("melange")
        _ = try calculer(seul(d9), "À nous", trames: 44_100, bip)
        for i in 0..<6 {
            try fm.createDirectory(at: d9.appendingPathComponent("Projet \(i)"), withIntermediateDirectories: true)
            try (Data("RIFF\0\0\0\0WAVEJUNK".utf8) + Data(count: 60)).write(to: d9.appendingPathComponent("autre \(i).wav"))
        }
        dit("dernières prises : les nôtres seulement", Wav.prises(d9).map { $0["nom"] as? String } == ["À nous.wav"], "\(Wav.prises(d9))")

        let prises = Wav.prises(d2) + Wav.prises(d1, 2)
        dit("dernières prises : nom, durée, dossier ou fichier", prises.count == 3 && prises[0]["dossier"] as? Bool == true && abs((prises[0]["duree"] as? Double ?? 0) - Double(l[0].trames) / 48_000) < 1e-6, "\(prises)")
        dit("nom daté", Wav.base(Date(timeIntervalSince1970: 0)).range(of: #"^\d{4}-\d\d-\d\d \d\dh\d\d$"#, options: .regularExpression) != nil)

        // en-tête au-delà de quelques minutes : une heure de stéréo tient dans les 32 bits
        let h = Wav.entete(trames: 3600 * 48_000, canaux: 2, taux: 48_000)
        func mot(_ i: Int) -> Int { (0..<4).reduce(0) { $0 | Int(h[i + $1]) << (8 * $1) } }
        dit("en-tête d'une heure exact", mot(40) == 3600 * 48_000 * 6 && mot(4) == mot(40) + 36)

        print("\(faits - rates) / \(faits)")
        if rates > 0 { try? fm.removeItem(at: racine); exit(1) }
    }
}
