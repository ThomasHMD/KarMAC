// Les fichiers d'une prise (Prise.swift), sur des signaux fabriqués : sans FM-1 ni appareil audio.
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
    static func visibles(_ d: URL) -> [String] { ((try? fm.contentsOfDirectory(atPath: d.path)) ?? []).filter { !$0.hasPrefix(".") }.sorted() }
    static func son(_ t: Int, _ de: Int, _ a: Int, _ amp: Float) -> Float { t >= de && t < a ? amp * (t % 96 < 48 ? 1 : -1) : 0 }

    static func main() throws {
        let racine = fm.temporaryDirectory.appendingPathComponent("wav-essai-\(getpid())")
        try fm.createDirectory(at: racine, withIntermediateDirectories: true)
        defer { try? fm.removeItem(at: racine) }

        func prise(_ dossier: URL, _ base: String, enDossier: Bool, _ voies: [Voie], _ bruts: (URL) throws -> Void) throws -> Fabriquee? {
            let t = try Wav.preparer(dossier)
            try bruts(t)
            try Wav.noter(Prise(base: base, taux: taux, dossier: enDossier, voies: voies), t)
            return try Wav.fabriquer(t, dans: dossier)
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
        let t4 = try Wav.preparer(d4)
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
        let coupe = try Wav.fabriquer(t4, dans: d4)
        let wc = try lire(coupe!.url)
        dit("disque plein : le fichier de ce qui a été joué est fini", wc.trames == 3 * 4096)

        // fin refusée par le disque : la prise reste, et se finit à l'ouverture suivante
        let d5 = racine.appendingPathComponent("reprise")
        let t5 = try Wav.preparer(d5)
        _ = try brut(t5.appendingPathComponent("a"), canaux: 2, trames: 48_000) { t, _ in son(t, 0, 48_000, 0.1) }
        try Wav.noter(Prise(base: "retrouvee", taux: taux, dossier: false, voies: Wav.voies(brut: "a", entrees: 2, noms: [])), t5)
        dit("la prise d'un programme vivant n'est pas touchée", Wav.reprendre(d5).isEmpty && fm.fileExists(atPath: t5.path))
        let mort = d5.appendingPathComponent(".en-cours/999999-x")
        try fm.moveItem(at: t5, to: mort)
        try fm.setAttributes([.posixPermissions: 0o500], ofItemAtPath: d5.path)
        dit("disque qui refuse la fin : rien de visible, la prise reste", Wav.reprendre(d5).isEmpty && visibles(d5).isEmpty && fm.fileExists(atPath: mort.appendingPathComponent("a").path))
        try fm.setAttributes([.posixPermissions: 0o700], ofItemAtPath: d5.path)
        let r = Wav.reprendre(d5)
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
        dit("sans voie, sans prise.json ou illisible : rien de fabriqué, dossier parti", Wav.reprendre(d6).isEmpty && visibles(d6).isEmpty && morts.allSatisfy { !fm.fileExists(atPath: $0.path) })
        dit("sans prise.json mais programme vivant : intact", fm.fileExists(atPath: d6.appendingPathComponent(".en-cours/\(getppid())-\(marque)/passe-1.brut").path))
        let corbeille = fm.homeDirectoryForCurrentUser.appendingPathComponent(".Trash")
        let jetes = morts.map { corbeille.appendingPathComponent($0.lastPathComponent) }
        dit("à la Corbeille, pas effacé", jetes.allSatisfy { fm.fileExists(atPath: $0.appendingPathComponent("passe-1.brut").path) })
        jetes.forEach { try? fm.removeItem(at: $0) }           // les seuls dossiers de cet essai

        dit("dossier qui refuse dès le départ : une erreur claire", (try? Wav.preparer(URL(fileURLWithPath: "/dev/null/x"))) == nil)

        let prises = Wav.prises(d2) + Wav.prises(d1, 2)
        dit("dernières prises : nom, durée, dossier ou fichier", prises.count == 3 && prises[0]["dossier"] as? Bool == true && abs((prises[0]["duree"] as? Double ?? 0) - Double(l[0].trames) / 48_000) < 1e-6, "\(prises)")
        dit("nom daté", Wav.base(Date(timeIntervalSince1970: 0)).range(of: #"^\d{4}-\d\d-\d\d \d\dh\d\d$"#, options: .regularExpression) != nil)

        // en-tête au-delà de quelques minutes : une heure de stéréo tient dans les 32 bits
        let h = Wav.entete(trames: 3600 * 48_000, canaux: 2, taux: 48_000)
        func mot(_ i: Int) -> Int { (0..<4).reduce(0) { $0 | Int(h[i + $1]) << (8 * $1) } }
        dit("en-tête d'une heure exact", mot(40) == 3600 * 48_000 * 6 && mot(4) == mot(40) + 36)

        print("\(faits - rates) / \(faits)")
        if rates > 0 { exit(1) }
    }
}
