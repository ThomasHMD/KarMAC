// Une prise de son, du fil audio aux fichiers : tampon tournant, brut sur le disque, coupe des silences, niveau, WAV.
// Ni appareil ni fenêtre ici : essayé seul par essais/wav-fichiers.swift.
import CoreAudio
import Foundation
import Synchronization

struct PanneWav: Error { let message: String }

// MARK: - Tampon tournant : un producteur (le fil audio), un consommateur (le fil d'écriture)

/// Fil audio : `place`, `poser`, `valider` : ni allocation, ni verrou, ni appel système.
final class Anneau {
    let canaux: Int, capacite: Int                     // capacité en trames
    private let p: UnsafeMutablePointer<Float>
    private let ecrites = Atomic<Int>(0), lues = Atomic<Int>(0), rejetees = Atomic<Int>(0)

    init(canaux: Int, capacite: Int) {
        self.canaux = canaux; self.capacite = capacite
        p = .allocate(capacity: canaux * capacite)
        p.initialize(repeating: 0, count: canaux * capacite)      // pages touchées avant de partir
    }
    deinit { p.deallocate() }

    /// Trames perdues faute de place : comptées, et dites à la fin.
    var perdues: Int { rejetees.load(ordering: .relaxed) }

    func place(_ n: Int) -> Bool {
        if capacite - (ecrites.load(ordering: .relaxed) - lues.load(ordering: .acquiring)) >= n { return true }
        rejetees.add(n, ordering: .relaxed)
        return false
    }
    func poser(_ c: Int, _ source: UnsafeMutablePointer<Float>, pas: Int, trames n: Int, volumes: UnsafeMutablePointer<Float>? = nil) {
        var i = ecrites.load(ordering: .relaxed) % capacite
        for k in 0..<n {
            p[i * canaux + c] = volumes.map { source[k * pas] * $0[k] } ?? source[k * pas]
            i += 1
            if i == capacite { i = 0 }
        }
    }
    func valider(_ n: Int) { ecrites.store(ecrites.load(ordering: .relaxed) + n, ordering: .releasing) }

    /// Le prochain morceau d'un seul tenant (au plus `max` trames) ; rend le nombre de trames lues.
    func prendre(_ max: Int, _ fait: (UnsafeMutablePointer<Float>, Int) -> Void) -> Int {
        let r = lues.load(ordering: .relaxed), w = ecrites.load(ordering: .acquiring)
        let i = r % capacite, n = min(min(w - r, capacite - i), max)
        guard n > 0 else { return 0 }
        fait(p + i * canaux, n)
        lues.store(r + n, ordering: .releasing)
        return n
    }
}

// MARK: - Le brut sur le disque (flottants 32 bits entrelacés), écrit par un fil à part

final class Brut {
    let anneau: Anneau
    private let fd: Int32
    private let ecrire: (Int32, UnsafeRawPointer, Int) -> Bool
    private let verrou = NSLock(), fini = DispatchSemaphore(value: 0)
    private var arret = false, _trames = 0, _crete: Float = 0, _panne = false
    private var morceaux: [(fin: Int, crete: Float)] = []          // pour dire depuis quand c'est calme
    private var ferme = false

    static func ecrireTout(_ fd: Int32, _ p: UnsafeRawPointer, _ n: Int) -> Bool {
        var fait = 0
        while fait < n {
            let r = write(fd, p + fait, n - fait)
            if r <= 0 { if r < 0 && errno == EINTR { continue }; return false }
            fait += r
        }
        return true
    }

    init(_ url: URL, canaux: Int, capacite: Int, ecrire: @escaping (Int32, UnsafeRawPointer, Int) -> Bool = Brut.ecrireTout) throws {
        anneau = Anneau(canaux: canaux, capacite: capacite)
        self.ecrire = ecrire
        fd = open(url.path, O_WRONLY | O_CREAT | O_EXCL, 0o600)
        guard fd >= 0 else { throw PanneWav(message: "Impossible d’écrire sur le disque (\(String(cString: strerror(errno)))).") }
        let t = Thread { [self] in
            while true {
                verrou.lock(); let stop = arret; verrou.unlock()
                vider()
                if stop { break }
                usleep(10_000)
            }
            fini.signal()
        }
        t.name = "fm1.wav.ecriture"; t.qualityOfService = .userInitiated
        t.start()
    }

    private func vider() {
        while anneau.prendre(4096, { p, n in
            var c: Float = 0
            for i in 0..<(n * anneau.canaux) { c = max(c, abs(p[i])) }
            verrou.lock(); let dejaRate = _panne; verrou.unlock()
            let ok = !dejaRate && ecrire(fd, p, n * anneau.canaux * 4)
            verrou.lock(); defer { verrou.unlock() }
            guard ok else { _panne = true; return }
            _trames += n; _crete = max(_crete, c)
            morceaux.append((_trames, c))
        }) > 0 {}
    }

    var trames: Int { verrou.lock(); defer { verrou.unlock() }; return _trames }
    var crete: Float { verrou.lock(); defer { verrou.unlock() }; return _crete }
    /// Le disque a refusé une écriture : ce qui était passé reste bon.
    var panne: Bool { verrou.lock(); defer { verrou.unlock() }; return _panne }

    /// Nombre de trames, à la fin, où rien ne dépasse `seuil`.
    func calmes(_ seuil: Float) -> Int {
        verrou.lock(); defer { verrou.unlock() }
        let fort = morceaux.last { $0.crete > seuil }?.fin ?? 0
        return _trames - fort
    }

    /// Le fil d'écriture finit ce qui reste, puis le fichier est fermé. Le fil audio doit être arrêté.
    func fermer() {
        if ferme { return }
        ferme = true
        verrou.lock(); arret = true; verrou.unlock()
        fini.wait()
        close(fd)
    }
}

// MARK: - Où vont les fichiers

/// Le dossier des enregistrements : celui qui a été choisi, `defaut` quand il manque. `travail` garde les bruts des prises
/// en cours, sur le disque du Mac : jamais dans le dossier choisi, souvent synchronisé.
struct Lieu {
    var choisi: URL?
    let defaut: URL, travail: URL

    /// Le dossier réel à cet instant ; `avis` quand ce n'est pas celui qui a été choisi.
    func reel() -> (dossier: URL, avis: String?) {
        guard let choisi, choisi.path != defaut.path else { return (defaut, nil) }
        guard let cause = Lieu.refus(choisi) else { return (choisi, nil) }
        return (defaut, avis(cause))
    }
    func avis(_ cause: String) -> String { "\(cause) : l’enregistrement est dans \(Lieu.enClair(defaut))." }

    /// Les dossiers où une prise interrompue peut attendre ; le second servait avant que le dossier se choisisse.
    var travaux: [URL] {
        let ancien = defaut.appendingPathComponent(".en-cours")
        return ancien.path == travail.path ? [travail] : [travail, ancien]
    }

    /// Pourquoi un dossier choisi ne peut rien recevoir ; nil : tout va bien. Il n'est jamais créé : disque débranché,
    /// recréer /Volumes/X écrirait en silence sur le disque de démarrage.
    static func refus(_ u: URL) -> String? {
        var dossier: ObjCBool = false
        let la = FileManager.default.fileExists(atPath: u.path, isDirectory: &dossier) && dossier.boolValue
        let vrai = u.resolvingSymlinksInPath().pathComponents                 // /Volumes/<disque de démarrage> : un lien vers /
        if vrai.count > 2, vrai[1] == "Volumes", !branche("/Volumes/" + vrai[2]) { return "Le disque « \(vrai[2]) » n’est pas branché" }
        if !la { return "Le dossier « \(u.lastPathComponent) » est introuvable" }
        return access(u.path, W_OK) == 0 ? nil : "Le dossier « \(u.lastPathComponent) » refuse l’écriture"
    }
    /// Un dossier qu'on vient de choisir : `refus`, puis la place à l'écart que demande `Wav.ranger`. macOS peut poser ici sa
    /// question sur les disques externes, tant que quelqu'un est devant l'écran.
    static func essayer(_ u: URL) -> String? {
        if let non = refus(u) { return non }
        do {
            try FileManager.default.removeItem(at: FileManager.default.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: u, create: true))
            return nil
        } catch { return "Le dossier « \(u.lastPathComponent) » refuse l’écriture" }
    }
    /// Un /Volumes/X resté là sans son disque n'est qu'un dossier du disque de démarrage.
    private static func branche(_ chemin: String) -> Bool {
        var s = statfs()
        guard statfs(chemin, &s) == 0 else { return false }
        return withUnsafeBytes(of: &s.f_mntonname) { String(decoding: $0.prefix { $0 != 0 }, as: UTF8.self) }.hasPrefix("/Volumes/")
    }

    /// Le chemin comme il se lit : « ~ » pour le dossier personnel.
    static func lisible(_ u: URL) -> String { (u.path as NSString).abbreviatingWithTildeInPath }
    static func enClair(_ u: URL) -> String {
        let s = lisible(u)
        return s == "~/Music/FM-1/Enregistrements" ? "Musique > FM-1 > Enregistrements" : s
    }

    /// Octets libres là où sera ce dossier (pas forcément encore créé).
    static func libre(_ u: URL) -> Int64 {
        var u = URL(fileURLWithPath: u.path)
        while !FileManager.default.fileExists(atPath: u.path), u.path != "/" { u.deleteLastPathComponent() }
        let v = try? u.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey, .volumeAvailableCapacityKey])
        return v?.volumeAvailableCapacityForImportantUsage.flatMap { $0 > 0 ? $0 : nil } ?? v?.volumeAvailableCapacity.map(Int64.init) ?? .max
    }
    static func plein(_ u: URL) -> String {
        let nom = try? URL(fileURLWithPath: u.path).resourceValues(forKeys: [.volumeLocalizedNameKey]).volumeLocalizedName
        return "Pas assez de place sur le disque" + (nom.map { " « \($0) »" } ?? "")
    }
    static func memeVolume(_ a: URL, _ b: URL) -> Bool {
        var x = stat(), y = stat()
        return stat(a.path, &x) == 0 && stat(b.path, &y) == 0 && x.st_dev == y.st_dev
    }
}

// MARK: - Des bruts aux fichiers

/// Un fichier à fabriquer : des canaux d'un brut, additionnés à gauche, et à droite s'il est stéréo.
struct Voie: Codable, Equatable {
    var nom: String
    var brut: String                                   // nom du fichier brut, à côté de prise.json
    var canaux: Int
    var gauche: [Int], droite: [Int]?
    var debut: Int? = nil                              // nil : le silence du début est enlevé
    var duree = 0                                      // trames au moins (piste par piste : les boucles)
}

/// Ce qu'il faut pour finir une prise, même après une coupure : écrit à côté des bruts.
struct Prise: Codable {
    var base: String                                   // « AAAA-MM-JJ HHhMM »
    var taux: Int
    var dossier: Bool                                  // plusieurs fichiers : un dossier
    var voies: [Voie]
    var inacheve: Bool? = nil                          // son calculé encore incomplet : coupé, il se jette et se recalcule
}

struct Fabriquee {
    let url: URL, nom: String, secondes: Double, gainDb: Double, fichiers: [String]
    var avis: String? = nil                            // rangé ailleurs que dans le dossier choisi
}

enum Wav {
    static let bloc = 65_536
    static let silence: Float = 1e-4                   // -80 dB : en dessous, on n'a rien entendu
    static let traine: Float = 0.001                   // -60 dB, une fois le niveau remonté
    static let creteVoulue = pow(10, -1.0 / 20), gainMax = pow(10, 30.0 / 20)

    /// Canaux gardés dans le brut : 7-8 (ce que le Mac envoie au FM-1) jamais.
    static func gardes(_ entrees: Int) -> Int { entrees >= 6 ? 6 : max(1, min(2, entrees)) }

    /// Les canaux que STEMS et la stéréo donnent, en fichiers. `noms` : les trois synthés.
    static func voies(brut: String, entrees: Int, noms: [String]) -> [Voie] {
        if entrees < 6 { return [Voie(nom: "Mix", brut: brut, canaux: gardes(entrees), gauche: [0], droite: [gardes(entrees) - 1])] }
        func v(_ nom: String, _ g: [Int], _ d: [Int]? = nil) -> Voie { Voie(nom: nom, brut: brut, canaux: 6, gauche: g, droite: d) }
        let pistes = (0..<3).map { v("\($0 + 1) \($0 < noms.count ? propre(noms[$0]) : "Synthé")", [$0]) }
        return [v("Mix", [0, 1, 2, 3, 4], [0, 1, 2, 3, 5])] + pistes + [v("4 Batterie", [3]), v("Effets", [4], [5])]
    }

    static func propre(_ s: String, sinon: String = "Piste") -> String {
        var n = String(s.map { "/:\\".contains($0) || $0.unicodeScalars.contains { $0.properties.generalCategory == .control } ? "-" : $0 }.prefix(40))
        while n.utf8.count > 200 { n.removeLast() }           // un nom de fichier tient en 255 octets, suite comprise
        n = n.trimmingCharacters(in: .whitespacesAndNewlines)
        return n.isEmpty || n.hasPrefix(".") ? sinon : n
    }

    static func base(_ date: Date = Date()) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "fr_FR_POSIX"); f.dateFormat = "yyyy-MM-dd HH'h'mm"
        return f.string(from: date)
    }

    /// Lit un brut par blocs ; `fait(trames du bloc, première trame, échantillons)`.
    private static func parcourir(_ url: URL, canaux: Int, _ fait: (Int, Int, UnsafeBufferPointer<Float>) throws -> Void) throws {
        let f = try FileHandle(forReadingFrom: url)
        defer { try? f.close() }
        var debut = 0
        while true {
            let n: Int = try autoreleasepool {
                guard let d = try f.read(upToCount: bloc * canaux * 4), d.count >= canaux * 4 else { return 0 }
                let n = d.count / (canaux * 4)
                try d.withUnsafeBytes { try fait(n, debut, $0.bindMemory(to: Float.self)) }
                return n
            }
            if n == 0 { return }
            debut += n
        }
    }

    @inline(__always)
    private static func somme(_ x: UnsafeBufferPointer<Float>, _ i: Int, _ canaux: Int, _ liste: [Int]) -> Float {
        var s: Float = 0
        for c in liste { s += x[i * canaux + c] }
        return s
    }

    static func entete(trames: Int, canaux: Int, taux: Int) -> Data {
        let donnees = trames * canaux * 3
        var d = Data()
        func mot(_ v: Int, _ n: Int) { for k in 0..<n { d.append(UInt8(truncatingIfNeeded: v >> (8 * k))) } }
        d.append(contentsOf: "RIFF".utf8); mot(36 + donnees + donnees % 2, 4)
        d.append(contentsOf: "WAVEfmt ".utf8)
        mot(16, 4); mot(1, 2); mot(canaux, 2); mot(taux, 4); mot(taux * canaux * 3, 4); mot(canaux * 3, 2); mot(24, 2)
        d.append(contentsOf: "data".utf8); mot(donnees, 4)
        return d
    }

    /// Les fichiers d'une prise, dans `ici`. Même gain pour tous ; même origine (sans `debut`) pour tous.
    /// Rend nil si rien ne s'entend nulle part.
    static func ecrire(_ prise: Prise, bruts: URL, ici: URL) throws -> (noms: [String], trames: Int, gain: Double)? {
        let groupes = Dictionary(grouping: prise.voies.indices) { prise.voies[$0].brut }
        var cretes = [Float](repeating: 0, count: prise.voies.count)
        for (brut, ids) in groupes {
            let nc = prise.voies[ids[0]].canaux
            try parcourir(bruts.appendingPathComponent(brut), canaux: nc) { n, t0, x in
                for k in ids {
                    let v = prise.voies[k], depuis = max(0, (v.debut ?? 0) - t0)
                    for i in stride(from: depuis, to: n, by: 1) {
                        cretes[k] = max(cretes[k], abs(somme(x, i, nc, v.gauche)))
                        if let d = v.droite { cretes[k] = max(cretes[k], abs(somme(x, i, nc, d))) }
                    }
                }
            }
        }
        let gardees = prise.voies.indices.filter { cretes[$0] > silence }
        guard !gardees.isEmpty else { return nil }
        let gain = Float(min(gainMax, creteVoulue / Double(gardees.map { cretes[$0] }.max()!)))
        let seuil = traine / gain

        // Où ça commence et où ça finit, au-dessus du seuil.
        var premier = [Int](repeating: Int.max, count: prise.voies.count), dernier = [Int](repeating: -1, count: prise.voies.count)
        for (brut, ids) in groupes {
            let nc = prise.voies[ids[0]].canaux, utiles = ids.filter(gardees.contains)
            if utiles.isEmpty { continue }
            try parcourir(bruts.appendingPathComponent(brut), canaux: nc) { n, t0, x in
                for k in utiles {
                    let v = prise.voies[k]
                    for i in stride(from: max(0, (v.debut ?? 0) - t0), to: n, by: 1)
                        where abs(somme(x, i, nc, v.gauche)) > seuil || v.droite.map({ abs(somme(x, i, nc, $0)) > seuil }) == true {
                        premier[k] = min(premier[k], t0 + i); dernier[k] = t0 + i
                    }
                }
            }
        }
        let tete = max(0, (gardees.map { premier[$0] }.min()! == Int.max ? 0 : gardees.map { premier[$0] }.min()!) - prise.taux / 50)   // 20 ms
        var debuts = [Int](repeating: tete, count: prise.voies.count)
        var longueur = 0
        for k in gardees {
            let v = prise.voies[k]
            debuts[k] = v.debut ?? tete
            longueur = max(longueur, dernier[k] + 1 - debuts[k], v.duree)
        }
        guard longueur > 0 else { return nil }
        guard longueur * 2 * 3 < 0xFFFF_0000 else { throw PanneWav(message: "Prise trop longue pour un fichier WAV.") }

        var noms: [String] = []
        for (brut, ids) in groupes {
            let nc = prise.voies[ids[0]].canaux, utiles = ids.filter(gardees.contains).sorted()
            if utiles.isEmpty { continue }
            var sorties: [Int: FileHandle] = [:]
            defer { sorties.values.forEach { try? $0.close() } }
            for k in utiles {
                let v = prise.voies[k], url = ici.appendingPathComponent("\(v.nom).wav")
                guard FileManager.default.createFile(atPath: url.path, contents: nil) else { throw PanneWav(message: "Impossible d’écrire sur le disque.") }
                sorties[k] = try FileHandle(forWritingTo: url)
                try sorties[k]!.write(contentsOf: entete(trames: longueur, canaux: v.droite == nil ? 1 : 2, taux: prise.taux))
            }
            // Coupé en plein son (arrêt à la main) : 5 ms de fondu plutôt qu'un clic.
            let fondu = max(1, prise.taux / 200)
            var faites = [Int](repeating: 0, count: prise.voies.count)
            var tampon = [UInt8]()
            func poser(_ k: Int, _ n: Int, _ echantillon: (Int, [Int]) -> Float) throws {
                let v = prise.voies[k], nv = v.droite == nil ? 1 : 2
                if n <= 0 { return }
                tampon.removeAll(keepingCapacity: true); tampon.reserveCapacity(n * nv * 3)
                let coupe = dernier[k] >= debuts[k] + longueur - fondu
                for j in 0..<n {
                    let reste = longueur - faites[k] - j
                    let f: Float = coupe && reste <= fondu ? Float(reste - 1) / Float(fondu) : 1
                    for c in 0..<nv {
                        let y = max(-1, min(1, echantillon(j, c == 0 ? v.gauche : v.droite!) * gain * f))
                        let e = Int32((y * 8_388_607).rounded())
                        tampon.append(UInt8(truncatingIfNeeded: e)); tampon.append(UInt8(truncatingIfNeeded: e >> 8)); tampon.append(UInt8(truncatingIfNeeded: e >> 16))
                    }
                }
                faites[k] += n
                try sorties[k]!.write(contentsOf: tampon)
            }
            try parcourir(bruts.appendingPathComponent(brut), canaux: nc) { n, t0, x in
                for k in utiles {
                    let depuis = max(0, debuts[k] - t0), nb = min(n - depuis, longueur - faites[k])
                    try poser(k, nb) { j, liste in somme(x, depuis + j, nc, liste) }
                }
            }
            for k in utiles {                                        // le brut finit avant : du silence jusqu'au bout
                while faites[k] < longueur { try poser(k, min(bloc, longueur - faites[k])) { _, _ in 0 } }
                if (longueur * (prise.voies[k].droite == nil ? 1 : 2) * 3) % 2 == 1 { try sorties[k]!.write(contentsOf: [UInt8(0)]) }
                try sorties[k]!.synchronize()
                noms.append("\(prise.voies[k].nom).wav")
            }
        }
        return (noms.sorted(), longueur, Double(gain))
    }

    /// Renomme sans jamais écraser : 0, ou l'erreur (EEXIST : place prise ; EXDEV : un autre volume).
    private static func renommer(_ a: URL, _ b: URL) -> Int32 {
        if renamex_np(a.path, b.path, UInt32(RENAME_EXCL)) == 0 { return 0 }
        let e = errno
        guard e == ENOTSUP || e == EINVAL else { return e }   // disque qui ne sait pas refuser d'écraser (réseau, exFAT)
        if FileManager.default.fileExists(atPath: b.path) { return EEXIST }
        return rename(a.path, b.path) == 0 ? 0 : errno
    }

    /// Met le résultat à sa place sans jamais écraser : « nom (2) ». Toujours un renommage : jamais de fichier à moitié fait.
    /// Vers un autre volume, la copie se fait d'abord à l'écart sur ce volume (dossier de remplacement de macOS).
    static func ranger(_ source: URL, dans dossier: URL, base: String, suite: String) throws -> URL {
        let gestion = FileManager.default
        var source = source, ecart: URL?
        defer { if let ecart { try? gestion.removeItem(at: ecart) } }
        var n = 1
        while n < 1000 {
            let but = dossier.appendingPathComponent("\(base)\(n > 1 ? " (\(n))" : "")\(suite)")
            let e = renommer(source, but)
            if e == 0 { return but }
            if e == EEXIST { n += 1; continue }
            guard e == EXDEV, ecart == nil else { throw PanneWav(message: "Impossible d’écrire dans \(Lieu.enClair(dossier)) (\(String(cString: strerror(e))))") }
            let dedans = (try? gestion.contentsOfDirectory(at: source, includingPropertiesForKeys: nil)) ?? []       // vide : un fichier
            let taille = (dedans.isEmpty ? [source] : dedans).reduce(Int64(0)) { $0 + Int64((try? $1.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0) }
            guard Lieu.libre(dossier) > taille + 50_000_000 else { throw PanneWav(message: Lieu.plein(dossier)) }
            ecart = try gestion.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: dossier, create: true)
            let copie = ecart!.appendingPathComponent(source.lastPathComponent)
            try gestion.copyItem(at: source, to: copie)
            // Écrits pour de bon avant d'être montrés : les bruts s'effacent juste après.
            for f in dedans.isEmpty ? [copie] : dedans.map({ copie.appendingPathComponent($0.lastPathComponent) }) {
                let h = try FileHandle(forWritingTo: f)
                defer { try? h.close() }
                try h.synchronize()
            }
            source = copie
        }
        throw PanneWav(message: "Trop de fichiers du même nom")
    }

    /// Finit la prise dont les bruts et prise.json sont dans `temp`, puis efface `temp`. En échec, `temp` reste.
    /// Le dossier choisi manque ou ne peut pas recevoir le fichier : dans `defaut`, et `avis` le dit.
    static func fabriquer(_ temp: URL, dans lieu: Lieu) throws -> Fabriquee? {
        let prise = try JSONDecoder().decode(Prise.self, from: Data(contentsOf: temp.appendingPathComponent("prise.json")))
        let ici = temp.appendingPathComponent("fichiers")
        try? FileManager.default.removeItem(at: ici)          // un essai précédent resté à moitié
        try FileManager.default.createDirectory(at: ici, withIntermediateDirectories: true)
        guard let r = try ecrire(prise, bruts: temp, ici: ici) else { try? FileManager.default.removeItem(at: temp); return nil }
        func poser(_ dossier: URL) throws -> URL {
            if dossier.path == lieu.defaut.path { try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true) }
            return prise.dossier ? try ranger(ici, dans: dossier, base: prise.base, suite: "")
                : try ranger(ici.appendingPathComponent(r.noms[0]), dans: dossier, base: prise.base, suite: ".wav")
        }
        var (dossier, avis) = lieu.reel()
        let url: URL
        do { url = try poser(dossier) }
        catch where dossier.path != lieu.defaut.path {
            NSLog("wav : %@", "\(error)")
            avis = lieu.avis((error as? PanneWav)?.message ?? "Impossible d’écrire dans \(Lieu.enClair(dossier))")
            dossier = lieu.defaut
            url = try poser(dossier)
        }
        try? FileManager.default.removeItem(at: temp)
        return Fabriquee(url: url, nom: nom(url), secondes: Double(r.trames) / Double(prise.taux),
                         gainDb: 20 * log10(r.gain), fichiers: prise.dossier ? r.noms : [nom(url)], avis: avis)
    }

    /// Le nom pour la page : une URL rend « é » en deux caractères, et JavaScript ne le trouve pas égal à « é ».
    private static func nom(_ u: URL) -> String { u.lastPathComponent.precomposedStringWithCanonicalMapping }

    static func noter(_ prise: Prise, _ temp: URL) throws {
        try JSONEncoder().encode(prise).write(to: temp.appendingPathComponent("prise.json"), options: .atomic)
    }

    /// Le dossier d'une prise en cours, au nom du programme qui la fait.
    static func preparer(_ travail: URL) throws -> URL {
        let t = travail.appendingPathComponent("\(getpid())-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: t, withIntermediateDirectories: true)
        return t
    }

    /// Les prises restées là (appli tuée, Mac éteint, disque plein) sont finies. Celles d'un programme vivant, non.
    /// Sans prise.json lisible ou sans aucune voie, rien à récupérer : à la Corbeille, où le brut reste repêchable. Un son
    /// calculé incomplet s'efface : la page le refait à l'identique.
    static func reprendre(_ lieu: Lieu) -> [Fabriquee] {
        let la = lieu.travaux.flatMap { (try? FileManager.default.contentsOfDirectory(at: $0, includingPropertiesForKeys: nil)) ?? [] }
        return la.compactMap { t in
            guard let pid = Int32(t.lastPathComponent.prefix { $0 != "-" }), pid != getpid(), kill(pid, 0) != 0 else { return nil }
            let p = try? JSONDecoder().decode(Prise.self, from: Data(contentsOf: t.appendingPathComponent("prise.json")))
            if p?.inacheve == true { try? FileManager.default.removeItem(at: t); return nil }
            guard p?.voies.isEmpty == false else { try? FileManager.default.trashItem(at: t, resultingItemURL: nil); return nil }
            return (try? fabriquer(t, dans: lieu)) ?? nil
        }
    }

    /// Durée lue dans l'en-tête (les nôtres : 44 octets) ; nil pour un WAV fait autrement, le dossier choisi peut en avoir.
    static func duree(_ url: URL) -> Double? {
        guard let f = try? FileHandle(forReadingFrom: url) else { return nil }
        defer { try? f.close() }
        guard let d = try? f.read(upToCount: 44), d.count == 44, d.prefix(4) == Data("RIFF".utf8), d[36..<40] == Data("data".utf8) else { return nil }
        func mot(_ i: Int, _ n: Int) -> Int { (0..<n).reduce(0) { $0 | Int(d[d.startIndex + i + $1]) << (8 * $1) } }
        let debit = mot(28, 4)
        return debit > 0 ? Double(mot(40, 4)) / Double(debit) : nil
    }

    /// Les dernières prises, la plus récente d'abord.
    static func prises(_ dossier: URL, _ combien: Int = 5) -> [[String: Any]] {
        let la = (try? FileManager.default.contentsOfDirectory(at: dossier, includingPropertiesForKeys: [.isDirectoryKey, .contentModificationDateKey],
                                                               options: .skipsHiddenFiles)) ?? []
        let notees = la.compactMap { u -> (URL, Bool, Date)? in
            guard let v = try? u.resourceValues(forKeys: [.isDirectoryKey, .contentModificationDateKey]) else { return nil }
            let d = v.isDirectory == true
            return d || u.pathExtension.lowercased() == "wav" ? (u, d, v.contentModificationDate ?? .distantPast) : nil
        }
        // Un dossier choisi a aussi autre chose : on cherche jusqu'à en avoir assez.
        return Array(notees.sorted { $0.2 > $1.2 }.lazy.compactMap { u, d, _ -> [String: Any]? in
            let un = d ? ((try? FileManager.default.contentsOfDirectory(at: u, includingPropertiesForKeys: nil)) ?? []).first { $0.pathExtension == "wav" } : u
            guard let un, let s = duree(un) else { return nil }
            return ["nom": nom(u), "duree": s, "dossier": d]
        }.prefix(combien))
    }
}

// MARK: - Un son calculé par la page

/// Des blocs d'entiers 16 bits envoyés par la page : un brut, puis une prise comme les autres, coupée nulle part (le blanc
/// demandé au début et à la fin reste). Avec `voies`, un dossier d'autant de fichiers de `trames` trames, reçus l'un après
/// l'autre. Tout sur la même file, dans l'ordre ; `abandonner` d'où l'on veut.
final class Calcul {
    static let patience = 60.0                         // secondes sans bloc avant d'abandonner
    private let temp: URL, nom: String, taux: Int, canaux: Int, trames: Int, noms: [String], dossier: Bool
    private var fd: Int32 = -1, rang = 0                // le brut en cours
    private var recues = 0, echec: PanneWav?
    private let abandon = Atomic<Bool>(false)

    static func verifier(taux: Int, canaux: Int, trames: Int, voies: [String] = []) throws {
        guard canaux == 2, (8000...192_000).contains(taux) else { throw PanneWav(message: "Son calculé refusé : il faut de la stéréo, de 8 à 192 kHz.") }
        guard trames > 0 else { throw PanneWav(message: "Rien à enregistrer.") }
        guard trames <= taux * 3600 else { throw PanneWav(message: "Trop long : une heure par fichier au plus.") }
        guard voies.count <= 8, Set(voies.map { Wav.propre($0).lowercased() }).count == voies.count else { throw PanneWav(message: "Son calculé refusé : deux fichiers du même nom.") }
    }
    /// Octets qu'il faudra sur le disque de travail : le brut (flottants) et le fichier (24 bits).
    static func place(trames: Int, canaux: Int, voies: Int = 0) -> Int64 { Int64(trames) * Int64(canaux) * 7 * Int64(max(1, voies)) }

    init(_ temp: URL, nom: String, taux: Int, canaux: Int, trames: Int, voies: [String] = []) throws {
        try Calcul.verifier(taux: taux, canaux: canaux, trames: trames, voies: voies)
        dossier = !voies.isEmpty
        noms = dossier ? voies.map { Wav.propre($0) } : ["Mix"]
        self.temp = temp; self.nom = Wav.propre(nom, sinon: dossier ? Wav.base() : "Chanson"); self.taux = taux; self.canaux = canaux; self.trames = trames
        try Wav.noter(Prise(base: self.nom, taux: taux, dossier: dossier, voies: [], inacheve: true), temp)
        try ouvrir()
    }
    deinit { fermer() }

    private func brut(_ k: Int) -> String { "calcul-\(k + 1).brut" }
    private func ouvrir() throws {
        fd = open(temp.appendingPathComponent(brut(rang)).path, O_WRONLY | O_CREAT | O_EXCL, 0o600)
        guard fd >= 0 else { throw PanneWav(message: "Impossible d’écrire sur le disque (\(String(cString: strerror(errno)))).") }
    }
    func abandonner() { abandon.store(true, ordering: .releasing) }
    func fermer() { if fd >= 0 { close(fd); fd = -1 } }

    /// Un bloc refusé condamne le calcul : la suite rend la même erreur.
    func ajouter(_ base64: String) throws {
        if abandon.load(ordering: .acquiring) { throw PanneWav(message: "Enregistrement annulé.") }
        if let echec { throw echec }
        do { try prendre(base64) } catch { echec = error as? PanneWav; throw error }
    }
    private func prendre(_ base64: String) throws {
        guard let d = Data(base64Encoded: base64) else { throw PanneWav(message: "Son calculé illisible : un bloc est abîmé.") }
        guard d.count % (canaux * 2) == 0 else { throw PanneWav(message: "Son calculé refusé : un bloc de \(d.count) octets ne fait pas un nombre entier de trames.") }
        let n = d.count / 2
        guard recues + n / canaux <= trames else { throw PanneWav(message: "Son calculé refusé : plus long qu’annoncé (\(trames) trames).") }
        guard n > 0 else { return }
        if recues == 0, rang > 0 { fermer(); try ouvrir() }
        let x = [Float](unsafeUninitializedCapacity: n) { sortie, faits in
            d.withUnsafeBytes { o in
                for i in 0..<n { sortie[i] = Float(Int16(littleEndian: o.loadUnaligned(fromByteOffset: i * 2, as: Int16.self))) / 32_768 }
            }
            faits = n
        }
        guard x.withUnsafeBytes({ Brut.ecrireTout(fd, $0.baseAddress!, $0.count) }) else { throw PanneWav(message: "Le disque est plein.") }
        recues += n / canaux
        if recues == trames, rang + 1 < noms.count { rang += 1; recues = 0 }          // le bloc suivant est au fichier suivant
    }

    /// Tout est là : la prise est notée entière, prête pour `Wav.fabriquer` (et pour la reprise si le Mac s'éteint).
    func finir() throws {
        if abandon.load(ordering: .acquiring) { throw PanneWav(message: "Enregistrement annulé.") }
        if let echec { throw echec }
        guard rang == noms.count - 1, recues == trames else { throw PanneWav(message: "Son calculé incomplet : \(rang * trames + recues) trames reçues sur \(noms.count * trames).") }
        fermer()
        let voies = noms.indices.map { Voie(nom: noms[$0], brut: brut($0), canaux: canaux, gauche: [0], droite: [1], debut: 0, duree: trames) }
        try Wav.noter(Prise(base: nom, taux: taux, dossier: dossier, voies: voies), temp)
    }
}
