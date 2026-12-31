// Les essais en ligne de commande, et le faux FM-1 qui les nourrit (ports MIDI virtuels).
import CoreAudio
import CoreMIDI
import Foundation

// MARK: - Faux FM-1

/// Répond comme l'éditeur de KARMA pour ce que les essais demandent, et garde ce qu'il reçoit.
final class FauxFM {
    let nom: String
    private var client = MIDIClientRef(), src = MIDIEndpointRef(), dst = MIDIEndpointRef()
    private var trame = [UInt8]()
    private let verrou = NSRecursiveLock()
    var sync = 0, bpm = 94
    var bpmAuStart: Int?                                           // comme KARMA : START ramène le tempo de l'horloge d'avant
    /// Réponses à la place des réponses d'usage (chacune commence par la commande). [] : la trame est jetée.
    var autrement: ((UInt8, [UInt8]) -> [[UInt8]]?)?
    var journal: (String) -> Void = { _ in }
    private(set) var impulsions = 0                                // F8 reçus
    private(set) var trames = [[UInt8]](), messages = [String]()   // SysEx reçus (cmd + octets), MIDI de canal et START/STOP

    init(_ nom: String = "Faux FM") {
        self.nom = nom
        MIDIClientCreateWithBlock("\(nom) essai" as CFString, &client) { _ in }
        brancher()
    }
    func brancher() {
        MIDISourceCreateWithProtocol(client, nom as CFString, ._1_0, &src)
        MIDIDestinationCreateWithProtocol(client, nom as CFString, ._1_0, &dst) { [weak self] l, _ in
            for p in l.unsafeSequence() { self?.recevoir(Array(p.words())) }
        }
    }
    func debrancher() { MIDIEndpointDispose(src); MIDIEndpointDispose(dst) }
    func ecrits() -> [[UInt8]] { verrou.lock(); defer { verrou.unlock() }; return trames.filter { $0[0] == 3 } }
    func recus() -> [String] { verrou.lock(); defer { verrou.unlock() }; return messages }
    func toutes() -> [[UInt8]] { verrou.lock(); defer { verrou.unlock() }; return trames }
    func oublier() { verrou.lock(); trames = []; messages = []; verrou.unlock() }

    private func recevoir(_ mots: [UInt32]) {
        verrou.lock(); defer { verrou.unlock() }
        var i = 0
        while i < mots.count {
            let w = mots[i], type = w >> 28, st = UInt8(w >> 16 & 0xFF)
            if type == 1 && st == 0xF8 { impulsions += 1 }
            if type == 2 || (type == 1 && (st == 0xFA || st == 0xFC)) {
                let m = type == 2 ? String(format: "%02X %d %d", st, w >> 8 & 0x7F, w & 0x7F) : String(format: "%02X", st)
                messages.append(m); journal(m)
                if m == "FA", let b = bpmAuStart { bpm = b }
            } else if type == 3 && i + 1 < mots.count {
                let q = mots[i + 1], etat = w >> 20 & 0xF
                if etat <= 1 { trame = [] }
                let o: [UInt32] = [w >> 8, w, q >> 24, q >> 16, q >> 8, q]
                trame += o.prefix(Int(w >> 16 & 0xF)).map { UInt8($0 & 0x7F) }
                if (etat == 0 || etat == 3) && trame.count >= 4 { traiter(Array(trame.dropFirst(3))) }
            }
            i += type == 3 || type == 4 ? 2 : type == 5 ? 4 : 1
        }
    }

    private func traiter(_ t: [UInt8]) {
        let cmd = t[0], a = Array(t.dropFirst())
        trames.append(t)
        if cmd == 3 || cmd == 36 { journal("sysex \(cmd) \(a.prefix(4).map(String.init).joined(separator: " "))") }
        if let r = autrement?(cmd, a) { r.forEach(repondre); return }
        func v14(_ v: Int) -> [UInt8] { [UInt8((v + 8192) & 127), UInt8((v + 8192) >> 7 & 127)] }
        switch cmd {
        case 1: repondre([1] + Array("FAUX KARMA 3.1.6".utf8) + [0, 1, 71, 108, 64, 63, 88, 0, 4, 11])
        case 2 where a.count >= 2: repondre([2, a[0], a[1]] + v14(a[0] == 1 && a[1] == 0 ? bpm : a[0] == 1 && a[1] == 13 ? sync : 0))
        case 3 where a.count >= 4:
            let v = (Int(a[2]) | Int(a[3]) << 7) - 8192
            if a[0] == 1 && a[1] == 13 { sync = v }
            if a[0] == 1 && a[1] == 0 { bpm = v }
            repondre([3, a[0], a[1]] + v14(v))
        case 5 where a.count >= 2 && a[1] < 20:
            let label = a[1] == 0 ? "BPM" : a[1] == 13 ? "SYNC" : "X"
            repondre([5, a[0], a[1], 0] + v14(0) + v14(127) + v14(0) + Array(label.utf8) + [0, 0])
        case 22: repondre([22, a.first ?? 0])
        case 25: repondre([25, 0])
        case 36 where a.count >= 2: repondre([36, a[0], a[1], 0])
        default: break
        }
    }

    /// `o` : la commande puis ses octets, sans en-tête.
    func repondre(_ o: [UInt8]) {
        var reste = [0x7D, 0x46, 0x4C] + o, premier = true
        var mots = [UInt32]()
        while !reste.isEmpty {
            let n = min(6, reste.count), fin = reste.count <= 6
            let d = Array(reste.prefix(n)) + [UInt8](repeating: 0, count: 6 - n)
            let etat: UInt32 = premier ? (fin ? 0 : 1) : (fin ? 3 : 2)
            var w1: UInt32 = 0x3000_0000 | etat << 20 | UInt32(n) << 16
            w1 |= UInt32(d[0]) << 8 | UInt32(d[1])
            let w2 = d[2...5].reduce(UInt32(0)) { $0 << 8 | UInt32($1) }
            mots += [w1, w2]; reste.removeFirst(n); premier = false
        }
        var l = MIDIEventList(); let p = MIDIEventListInit(&l, ._1_0)
        _ = MIDIEventListAdd(&l, MemoryLayout<MIDIEventList>.size, p, 0, mots.count, mots)
        MIDIReceivedEventList(src, &l)
    }
}

/// --faux-fm : un FM-1 factice nommé « Faux FM » pour essayer l'appli de développement (FM1_NOM="Faux FM").
func fauxFm() -> Int32 {
    let f = FauxFM()
    f.journal = { print($0); fflush(stdout) }
    print("faux FM-1 prêt"); fflush(stdout)
    RunLoop.main.run(until: Date().addingTimeInterval(120))
    print("SYNC \(f.sync)")
    return 0
}

private func tourner(_ s: Double) { RunLoop.main.run(until: Date().addingTimeInterval(s)) }

/// Une MC-101 branchée n'est ni le clavier ni la sortie. La vraie si elle est là, sinon un port à son nom ; rien ne lui est envoyé.
func essaiMachines() -> Int32 {
    var c = MIDIClientRef(), mc = MIDIEndpointRef(), touches = MIDIEndpointRef()
    MIDIClientCreateWithBlock("essai machines" as CFString, &c) { _ in }
    func sources() -> [String] { (0..<MIDIGetNumberOfSources()).map { nomMidi(MIDIGetSource($0)) } }
    let vraie = sources().contains(where: autreMachine)
    if !vraie { MIDISourceCreateWithProtocol(c, "MC-101" as CFString, ._1_0, &mc) }
    let seule = (Midi.claviers(), Midi.automatique())
    MIDISourceCreateWithProtocol(c, "KeyStep essai" as CFString, ._1_0, &touches)
    let avec = (Midi.claviers(), Midi.automatique())
    let vue = sources().contains(where: autreMachine)
    let tous = appareils(), sons = tous.filter { autreMachine($0.nom) }, sorties = tous.filter(sortiePossible)
    MIDIClientDispose(c)
    let ok = vue && !seule.0.contains(where: autreMachine) && !(seule.1.map(autreMachine) ?? false)
        && avec.0.contains("KeyStep essai") && !avec.0.contains(where: autreMachine)
        && !sorties.contains { autreMachine($0.nom) } && !sorties.isEmpty
    print("MC-101 \(vraie ? "branchée" : "simulée"), seule : clavier \(seule.1 ?? "aucun") | avec un KeyStep : \(avec.1 ?? "aucun") | son : \(sons.isEmpty ? "pas de MC-101" : "MC-101 à \(sons[0].sorties) sorties"), proposées \(sorties.map(\.nom)) | \(ok ? "OK" : "ÉCHEC")")
    return ok ? 0 : 1
}

/// Faux clavier et faux FM-1 : filtre des notes et régularité de l'horloge.
func essaiMidi() -> Int32 {
    var c = MIDIClientRef(), src = MIDIEndpointRef(), dst = MIDIEndpointRef()
    var dstClavier = MIDIEndpointRef(), srcAutre = MIDIEndpointRef(), dstAutre = MIDIEndpointRef(), ordresClavier = [String](), ticsClavier = 0
    var recu = [[UInt8]](), tics = [Double](); let v = NSLock()
    MIDIClientCreateWithBlock("essai" as CFString, &c) { _ in }
    MIDISourceCreateWithProtocol(c, "MiniLab essai" as CFString, ._1_0, &src)
    MIDIDestinationCreateWithProtocol(c, "Faux synthé" as CFString, ._1_0, &dst) { l, _ in
        v.lock(); defer { v.unlock() }
        for p in l.unsafeSequence() { for w in p.words() {
            let o = [UInt8(w >> 16 & 0xFF), UInt8(w >> 8 & 0xFF), UInt8(w & 0xFF)]
            if o[0] == 0xF8 { tics.append(Double(AudioConvertHostTimeToNanos(p.pointee.timeStamp))) } else { recu.append(o) }
        } }
    }
    // Le clavier choisi, MiniLab ou autre : les deux ports écrivent au même endroit, un seul est branché à la fois.
    let auClavier: MIDIReceiveBlock = { l, _ in
        v.lock(); defer { v.unlock() }
        for p in l.unsafeSequence() { for w in p.words() {
            if w >> 16 & 0xFF == 0xF8 { ticsClavier += 1 } else { ordresClavier.append(String(format: "%02X", w >> 16 & 0xFF)) }
        } }
    }
    MIDIDestinationCreateWithProtocol(c, "MiniLab essai" as CFString, ._1_0, &dstClavier, auClavier)
    MIDISourceCreateWithProtocol(c, "KeyStep essai" as CFString, ._1_0, &srcAutre)
    MIDIDestinationCreateWithProtocol(c, "KeyStep essai" as CFString, ._1_0, &dstAutre, auClavier)
    let m = Midi(nom: "essai relais")
    RunLoop.main.run(until: Date().addingTimeInterval(0.3))
    m.brancher(clavier: "MiniLab essai", fmNom: "Faux synthé")
    func jouer(_ w: UInt32) {
        var l = MIDIEventList(); let p = MIDIEventListInit(&l, ._1_0); var x = w
        _ = MIDIEventListAdd(&l, MemoryLayout<MIDIEventList>.size, p, 0, 1, &x); MIDIReceivedEventList(src, &l)
        usleep(20_000)
    }
    // note, relâchée, bend, pédale : passent ; molette, CC 73 (MASTER), CC 7 : bloqués
    for w: UInt32 in [0x20903C64, 0x20803C00, 0x20E00040, 0x20B0407F, 0x20B00140, 0x20B04940, 0x20B00740] { jouer(w) }
    m.tempo(125); m.horloge(true)
    RunLoop.main.run(until: Date().addingTimeInterval(1.2)); m.transport(true)
    RunLoop.main.run(until: Date().addingTimeInterval(3))
    m.transport(false); RunLoop.main.run(until: Date().addingTimeInterval(0.2)); m.horloge(false)
    RunLoop.main.run(until: Date().addingTimeInterval(0.2))
    v.lock(); defer { v.unlock() }
    let st = recu.map { String(format: "%02X", $0[0]) + ($0[0] < 0xF0 ? String(format: " %02X %02X", $0[1], $0[2]) : "") }
    let e = zip(tics.dropFirst(), tics).map { ($0 - $1) / 1e6 }, moy = e.reduce(0, +) / Double(max(1, e.count))
    let ecart = e.map { abs($0 - 20) }.max() ?? 99
    let ok = st == ["90 3C 64", "80 3C 00", "E0 00 40", "B0 40 7F", "FA", "FC"] && ecart < 0.01
        && Set(ordresClavier.dropLast()) == ["FA"] && ordresClavier.count >= 3 && ordresClavier.last == "FC"
    print("synthé : \(st) | clavier : \(ordresClavier) | \(tics.count) impulsions, pas moyen \(String(format: "%.3f", moy)) ms (attendu 20), écart max \(String(format: "%.4f", ecart)) ms | \(ok ? "OK" : "ÉCHEC")")

    // Synchro éteinte : le clavier garde l'horloge, le synthé n'en reçoit plus. Muet, le clavier reçoit un START par
    // mesure (1,92 s à 125 BPM) ; tant qu'il joue, aucun.
    func releve(_ s: Double, notes: Bool) -> (fm: Int, clavier: Int, starts: Int) {
        tics = []; ticsClavier = 0; ordresClavier = []; v.unlock()
        let fin = Date().addingTimeInterval(s)
        while Date() < fin { if notes { jouer(0x20903C64); jouer(0x20803C00) }; RunLoop.main.run(until: Date().addingTimeInterval(0.15)) }
        v.lock(); return (tics.count, ticsClavier, ordresClavier.filter { $0 == "FA" }.count)
    }
    m.horloge(true, clavierSeul: true)
    let muet = releve(4.5, notes: false), joue = releve(4.5, notes: true)
    m.horloge(true); let ensemble = releve(1, notes: true)
    m.horloge(false)
    let ok2 = muet.fm == 0 && muet.clavier > 200 && (2...4).contains(muet.starts) && joue.fm == 0 && joue.clavier > 200 && joue.starts == 0
        && ensemble.fm > 40 && ensemble.clavier > 40
    print("sans Synchro : muet \(muet), en jouant \(joue) | Synchro rallumée \(ensemble) | \(ok2 ? "OK" : "ÉCHEC")")

    // Un clavier qui a son séquenceur : rien sans Synchro ; avec, START au branchement, jamais répété. FM-1 absent : rien pour personne.
    // (verrou rendu : brancher attend que CoreMIDI ait fini de livrer)
    v.unlock()
    // Deux câbles : la note tenue est relâchée, plus rien ne va au synthé, l'écran voit tout ; puis tout repart.
    v.lock(); recu = []; v.unlock()
    var vues = 0; m.noteLue = { qui, _, _ in if qui == "clavier" { vues += 1 } }
    jouer(0x20903C64); m.clavierDirect = true; RunLoop.main.run(until: Date().addingTimeInterval(0.1))
    v.lock(); let relachees = recu.map { $0[0] }; recu = []; v.unlock()
    for w: UInt32 in [0x20903E64, 0x20803E00, 0x20E00040, 0x20B0407F, 0x20B07B00] { jouer(w) }
    RunLoop.main.run(until: Date().addingTimeInterval(0.1)); v.lock(); let enDirect = recu.count; v.unlock()
    m.clavierDirect = false; jouer(0x20903C64); jouer(0x20803C00); RunLoop.main.run(until: Date().addingTimeInterval(0.1))
    v.lock(); let apres = recu.map { $0[0] }; v.unlock(); m.noteLue = { _, _, _ in }
    let ok4 = relachees == [0x90, 0x80, 0xB0, 0xB0] && enDirect == 0 && apres == [0x90, 0x80] && vues == 8
    print("deux câbles : tenue relâchée \(relachees), au synthé \(enDirect), vues à l'écran \(vues), éteint \(apres) | \(ok4 ? "OK" : "ÉCHEC")")
    let seulMiniLab = m.clavierSuitSeul
    m.brancher(clavier: "KeyStep essai", fmNom: "Faux synthé"); let seulAutre = m.clavierSuitSeul
    m.horloge(true); v.lock(); _ = releve(1, notes: false); let autre = releve(4.5, notes: false); v.unlock(); m.horloge(false)
    m.brancher(clavier: "MiniLab essai", fmNom: "Absent"); let seulSansFm = m.clavierSuitSeul
    v.lock()
    let ok3 = seulMiniLab && !seulAutre && !seulSansFm && autre.clavier > 200 && autre.starts == 0
    print("autre clavier : \(autre), horloge sans Synchro MiniLab \(seulMiniLab), autre \(seulAutre), sans FM-1 \(seulSansFm) | \(ok3 ? "OK" : "ÉCHEC")")
    return ok && ok2 && ok3 && ok4 ? 0 : 1
}

/// Le vrai FM-1 : +4 BPM pendant 8 s sans lancer la lecture, relit son tempo, puis remet tout.
func essaiTempo() -> Int32 {
    let m = Midi(nom: "essai tempo")
    RunLoop.main.run(until: Date().addingTimeInterval(0.4))
    guard m.brancher(clavier: nil), let avant = m.lireBpm() else { print("FM-1 injoignable en MIDI"); return 2 }
    let syncAvant = m.lireSync()
    let cible = avant < 236 ? avant + 4 : avant - 4
    m.suivre(true, attendre: true); m.tempo(Double(cible)); m.horloge(true)
    RunLoop.main.run(until: Date().addingTimeInterval(8))
    let pendant = m.lireBpm()
    m.horloge(false); m.suivre(false, attendre: true); usleep(600_000); m.ecrireBpm(avant)
    // Une chanson d'un autre tempo ouverte Synchro décochée, puis Synchro cochée : le Mac prend son tempo, il n'impose pas
    // `cible`, qu'il donnait jusque-là. Puis décochée : le FM-1 le garde.
    let autre = avant < 230 ? avant + 9 : avant - 9
    m.ecrireBpm(autre)
    m.bpmLu = { m.tempo(Double($0)) }
    m.reprendreTempo(); m.horloge(true); m.suivre(true, attendre: true)
    RunLoop.main.run(until: Date().addingTimeInterval(9))
    let tenu = m.lireBpm()
    m.horloge(false); m.suivre(false, eteinte: true, attendre: true); usleep(300_000)
    let rendu = m.lireBpm()
    m.ecrireBpm(avant)
    let apres = m.lireBpm()
    let ok = pendant == cible && tenu == autre && rendu == autre && apres == avant && m.lireSync() == syncAvant
    print("tempo du FM-1 : avant \(avant), envoyé \(cible), lu \(pendant ?? -1) | Synchro rallumée sur \(autre) : tenu \(tenu ?? -1), éteinte \(rendu ?? -1) | remis \(apres ?? -1) | SYNC avant \(syncAvant ?? -1), après \(m.lireSync() ?? -1) | \(ok ? "OK" : "ÉCHEC")")
    return ok ? 0 : 1
}

/// La file contre le faux FM-1 : trame jetée, réponses d'une autre question, réponse en retard, poussées, refus.
func essaiFile() -> Int32 {
    let f = FauxFM(), v = NSLock()
    var perdre = 1, retenue = true
    func z(_ n: Int) -> [UInt8] { [UInt8](repeating: 0, count: n) }
    f.autrement = { cmd, a in
        switch (cmd, a) {
        case (25, _): return [[23, 1, 2, 0, 64], [25, 0]]                                  // poussée avant la réponse
        case (2, _) where a[1] == 9 && perdre > 0: perdre -= 1; return []                  // trame jetée
        case (2, _): return [[2, a[0], 77, 0, 0], [2, a[0], a[1], a[1], 64]]
        // Chaque fois une réponse d'un autre index d'abord : elle doit être écartée.
        case (17, _): return [[17, a[0] + 1, 0], [17, a[0], 1]]
        case (28, _): return [[28, a[0] + 1, 1], [28, a[0], 2]]
        case (38, _): return [[38, a[0], a[1], a[2] + 1, 0], [38, a[0], a[1], a[2], 0]]
        case (40, _): return [[40, a[0], a[1] + 1, 64], [40, a[0], a[1], a[2]]]
        case (42, _): return [[42, a[0], a[1] + 1, 0], [42, a[0], a[1], a[2]]]
        case (35, _): return [[35, a[0], 0] + Array(a[1..<6]) + [a[6] + 1, a[7], 9], [35, a[0], 0] + Array(a[1..<8]) + [5]]
        case (33, _) where a[0] == 2 && retenue: return []                                 // le pas 2 répond trop tard
        case (33, _) where a[0] == 3: retenue = false; return [[33, 2] + z(13), [33, 3] + z(13)]
        default: return nil
        }
    }
    let m = Midi(nom: "essai file", memoire: "local.fm1-relais.essai-sync")
    var poussees = [[UInt8]]()
    m.pousse = { cmd, o in poussees.append([cmd] + o) }
    tourner(0.3)
    m.brancher(clavier: nil, fmNom: f.nom)
    var resultats = [Int: String]()
    let groupe = DispatchGroup()
    var n = 0
    func poser(_ cmd: UInt8, _ a: [UInt8], reprises: Int? = nil) {
        groupe.enter()
        let rang = n; n += 1
        m.interroger(cmd, a, reprises: reprises) { r in
            v.lock()
            switch r {
            case .success(let o): resultats[rang] = "\(o)"
            case .failure(let e): resultats[rang] = e.message
            }
            v.unlock(); groupe.leave()
        }
    }
    poser(2, [1, 9]); poser(25, []); poser(2, [1, 3])
    poser(23, []); poser(99, []); poser(2, [1, 0xF7]); poser(9, [1, 0])          // 9 = enregistrer : un seul essai
    poser(17, [4]); poser(28, [1]); poser(38, [0, 5, 2]); poser(40, [1, 8, 60]); poser(42, [1, 8, 1])
    poser(35, [3, 0, 2, 0, 0, 0, 4, 0])
    poser(33, [2], reprises: 0); poser(33, [3])
    let fini = DispatchSemaphore(value: 0)
    groupe.notify(queue: .global()) { fini.signal() }
    while fini.wait(timeout: .now()) == .timedOut { tourner(0.1) }
    tourner(0.2)
    let attendus = [
        "[1, 9, 9, 64]", "[0]", "[1, 3, 3, 64]", "commande 23 refusée", "commande 99 refusée",
        "octets refusés (0 à 127, 700 au plus)", "pas de réponse à la commande 9",
        "[4, 1]", "[1, 2]", "[0, 5, 2, 0]", "[1, 8, 60]", "[1, 8, 1]", "[3, 0, 0, 2, 0, 0, 0, 4, 0, 5]",
        "pas de réponse à la commande 33", "\([3] + z(13))",
    ]
    var rates = [String]()
    for (i, a) in attendus.enumerated() where resultats[i] != a { rates.append("\(i): \(resultats[i] ?? "-") au lieu de \(a)") }
    let ok = rates.isEmpty && poussees == [[23, 1, 2, 0, 64]] && m.reprisesFaites == 1
    print("file : \(attendus.count - rates.count)/\(attendus.count) réponses attendues \(rates) | poussées \(poussees) | reprises \(m.reprisesFaites) | \(ok ? "OK" : "ÉCHEC")")
    return ok ? 0 : 1
}

/// SYNC contre le faux FM-1 : origines, débranchement, redémarrage, appli tuée, lecture ou écriture ratée.
func essaiSync() -> Int32 {
    let suite = "local.fm1-relais.essai-sync"
    let memoire = UserDefaults(suiteName: suite)!
    memoire.removeObject(forKey: "syncOrigine")
    let f = FauxFM()
    var rates = [String](), total = 0
    func neuf() -> Midi {
        let m = Midi(nom: "essai sync", memoire: suite)
        tourner(0.2); m.brancher(clavier: nil, fmNom: f.nom)
        return m
    }
    @discardableResult func faire(_ m: Midi, _ oui: Bool, reposer: Bool = false) -> Bool {
        var fini = false, reussi = false
        m.suivre(oui, reposer: reposer) { ok in DispatchQueue.main.async { reussi = ok; fini = true } }
        while !fini { tourner(0.05) }
        return reussi
    }
    func voir(_ quoi: String, _ sync: Int, _ note: Int?, ecrits: Int? = nil) {
        total += 1
        let lu = memoire.object(forKey: "syncOrigine") as? Int
        if f.sync != sync || lu != note || (ecrits != nil && f.ecrits().count != ecrits) {
            rates.append("\(quoi) : SYNC \(f.sync) noté \(lu.map(String.init) ?? "rien") écritures \(f.ecrits().count)")
        }
        f.oublier()
    }
    let m = neuf()
    for (origine, nom) in [(0, "INT"), (2, "TRS")] {
        f.sync = origine
        faire(m, true); voir("\(nom) posé", 1, origine, ecrits: 1)
        faire(m, true); voir("\(nom) posé deux fois", 1, origine, ecrits: 0)
        faire(m, false); voir("\(nom) rendu", origine, nil, ecrits: 1)
    }
    f.sync = 1
    faire(m, true); voir("déjà USB : rien à écrire", 1, nil, ecrits: 0)
    faire(m, false); voir("déjà USB : rien à rendre", 1, nil, ecrits: 0)

    // Débranché (le firmware a gardé USB en flash), puis rebranché.
    f.sync = 0; faire(m, true); f.oublier()
    f.debrancher(); tourner(0.3); m.brancher(clavier: nil, fmNom: f.nom)
    faire(m, false); voir("débranché : origine gardée", 1, 0, ecrits: 0)
    f.brancher(); tourner(0.3); m.brancher(clavier: nil, fmNom: f.nom)
    faire(m, true); voir("rebranché : USB lu ne remplace pas l'origine", 1, 0, ecrits: 0)
    // Redémarrage de la machine, appli ouverte.
    f.debrancher(); tourner(0.3); m.brancher(clavier: nil, fmNom: f.nom)
    f.brancher(); tourner(0.3); m.brancher(clavier: nil, fmNom: f.nom)
    faire(m, true); voir("redémarrage", 1, 0, ecrits: 0)
    faire(m, false); voir("redémarrage puis rendu", 0, nil, ecrits: 1)

    // Appli tuée : une autre reprend l'origine notée.
    f.sync = 2; faire(neuf(), true); f.oublier()
    faire(neuf(), false); voir("appli tuée, relancée sans Synchro", 2, nil, ecrits: 1)
    faire(neuf(), true); f.oublier()
    let autre = neuf()
    faire(autre, true); voir("appli tuée, relancée avec Synchro", 1, 2, ecrits: 0)
    faire(autre, false); voir("puis quittée", 2, nil, ecrits: 1)

    // Restauration des réglages qui remet USB alors que la case est décochée : « reposer » rend l'origine.
    f.sync = 0; faire(m, true); faire(m, false); f.oublier()
    f.sync = 1; faire(m, false, reposer: true); voir("reposer, Synchro décochée", 0, nil, ecrits: 1)
    f.sync = 0; faire(m, true, reposer: true); voir("reposer, Synchro cochée", 1, 0, ecrits: 1)
    faire(m, false); f.oublier()

    // Lecture de SYNC muette : rien n'est écrit. Écriture ignorée : l'origine reste notée.
    f.sync = 0
    f.autrement = { cmd, a in cmd == 2 && a == [1, 13] ? [] : nil }
    faire(neuf(), true); voir("SYNC illisible : aucune écriture", 0, nil, ecrits: 0)
    f.autrement = nil
    faire(m, true); f.oublier()
    f.autrement = { cmd, a in cmd == 3 ? [[3, a[0], a[1], 1, 64]] : nil }
    total += 1
    if faire(m, false, reposer: true) { rates.append("retour non confirmé : annoncé réussi") }
    total += 1
    if f.ecrits().count != 4 { rates.append("retour non confirmé : \(f.ecrits().count) écritures au lieu de 4 essais") }
    voir("retour non confirmé : origine gardée", 1, 0)
    // Le premier essai échoue, le suivant passe : l'appelant reçoit la réussite.
    var muette = true
    f.autrement = { cmd, a in if muette && cmd == 3 { muette = false; return [[3, a[0], a[1], 1, 64]] }; return nil }
    total += 1
    if !faire(m, false, reposer: true) { rates.append("réussite au second essai : annoncée ratée") }
    voir("réussite au second essai", 0, nil)
    f.autrement = nil
    faire(m, true); f.oublier()
    f.autrement = { cmd, a in cmd == 3 ? [[3, a[0], a[1], 1, 64]] : nil }
    faire(m, false); f.oublier()
    f.autrement = nil
    faire(m, false); voir("retour au passage suivant", 0, nil)

    // Déjà sur USB et lente à répondre : aucune impulsion avant d'avoir lu son tempo, sinon elle en mesure un faux et le garde.
    f.sync = 1; f.bpm = 94
    f.autrement = { cmd, a in cmd == 2 && a == [1, 0] ? [] : nil }
    let lente = neuf()
    var luLent = 0
    lente.bpmLu = { luLent = $0; lente.tempo(Double($0)) }
    lente.horloge(true); lente.suivre(true)
    tourner(1.5); total += 1
    if f.impulsions != 0 { rates.append("tempo pas encore lu : \(f.impulsions) impulsions envoyées") }
    f.autrement = nil
    tourner(4.5); total += 1
    if luLent != 94 || f.impulsions < 24 || f.bpm != 94 { rates.append("tempo lu ensuite : \(luLent), \(f.impulsions) impulsions") }
    lente.horloge(false); lente.suivre(false); tourner(0.3); f.oublier()

    // Un projet remplacé ne pousse que « tout relire » (24) : le tempo est alors relu.
    var suivi: Int?
    m.bpmChange = { suivi = $0 }
    _ = m.lireBpm(); tourner(0.1); suivi = nil; f.bpm = 77
    f.autrement = { cmd, _ in cmd == 25 ? [[24, 0, 0, 0], [25, 0]] : nil }
    _ = m.demande(25, []); tourner(0.3); f.autrement = nil
    total += 1
    if suivi != 77 { rates.append("tempo après un chargement : \(suivi.map(String.init) ?? "rien")") }

    // La même, l'annonce perdue : relu quand même après ce que l'écran remplace, et seulement là.
    for (quoi, cmd, a, n) in [("boucle chargée", UInt8(9), [UInt8](arrayLiteral: 0, 2), 81), ("place SONG ouverte", 95, [1, 1], 82), ("ta boucle écrite", 36, [2, 0], 83)] {
        suivi = nil; f.bpm = n
        f.autrement = { c, x in c == 95 || c == 9 ? [[c, x[0], x[1], 0]] : nil }
        _ = m.demande(cmd, a); tourner(0.3); f.autrement = nil
        total += 1
        if suivi != n { rates.append("\(quoi), sans annonce : tempo \(suivi.map(String.init) ?? "pas relu")") }
    }

    // Synchro rallumée après une autre chanson : le Mac part du tempo de celle-ci. Éteinte : elle garde le tempo du Mac.
    let rallume = neuf()
    var lus = [Int]()
    rallume.bpmLu = { lus.append($0); rallume.tempo(Double($0)) }
    f.sync = 0; f.bpm = 100
    faire(rallume, true); tourner(0.1); faire(rallume, false); f.bpm = 95; f.oublier()
    rallume.reprendreTempo(); faire(rallume, true); tourner(0.1)
    total += 1
    if lus != [100, 95] { rates.append("Synchro rallumée : tempos lus \(lus) au lieu de [100, 95]") }
    f.bpm = 100; f.oublier()                                       // le tempo d'avant, repris par KARMA au START
    var montres = [Int]()
    rallume.bpmChange = { montres.append($0) }
    rallume.suivre(false, eteinte: true); tourner(0.4)
    total += 1
    if montres.contains(100) { rates.append("Synchro éteinte : l'écran passe par le tempo d'avant, \(montres)") }
    total += 1
    if f.bpm != 95 || f.sync != 0 { rates.append("Synchro éteinte : tempo \(f.bpm) au lieu de 95, SYNC \(f.sync)") }
    f.oublier(); f.bpm = 77; faire(rallume, false)
    total += 1
    if f.bpm != 77 || !f.ecrits().isEmpty { rates.append("Synchro déjà éteinte : le tempo du FM-1 a été touché") }
    // START : le tempo d'avant revient, celui du Mac est remis aussitôt.
    faire(rallume, false); f.bpm = 95; f.bpmAuStart = 100
    rallume.reprendreTempo(); rallume.horloge(true); faire(rallume, true); rallume.transport(true); tourner(0.8)
    total += 1
    if f.bpm != 95 || !f.recus().contains("FA") { rates.append("après START : tempo \(f.bpm) au lieu de 95, \(f.recus())") }
    f.bpmAuStart = nil; rallume.transport(false); rallume.horloge(false); faire(rallume, false); f.oublier()
    // Éteinte avant d'avoir lu le tempo : rien à rendre.
    let vite = neuf()
    f.bpm = 88; vite.reprendreTempo(); vite.suivre(true); vite.suivre(false, eteinte: true); tourner(0.4)
    total += 1
    if f.bpm != 88 { rates.append("allumée puis éteinte aussitôt : tempo \(f.bpm) au lieu de 88") }
    // La même, sur un Mac resté au tempo d'une autre chanson (95) : c'est celui du FM-1 qui compte.
    faire(rallume, false); f.bpm = 95; rallume.reprendreTempo(); faire(rallume, true); faire(rallume, false); f.bpm = 88
    rallume.reprendreTempo(); rallume.suivre(true); rallume.suivre(false, eteinte: true); tourner(0.4)
    total += 1
    if f.bpm != 88 { rates.append("allumée puis éteinte aussitôt, Mac resté à 95 : tempo \(f.bpm) au lieu de 88") }
    // Arrêt après une lecture courte : KARMA a mesuré 152, l'écran le relit pendant que Synchro s'éteint (comme main.swift,
    // il en fait alors le tempo du Mac). Le FM-1 retrouve 160, et un vrai changement ensuite est suivi.
    let court = neuf()
    var allumee = true, vus = [Int]()
    court.bpmLu = { court.tempo(Double($0)) }
    court.bpmChange = { if !allumee { vus.append($0); court.tempo(Double($0)) } }
    f.bpm = 160; court.reprendreTempo(); faire(court, true); tourner(0.1); f.bpm = 152
    var annonces = [[UInt8]]()
    court.pousse = { c, o in if c == 23 { annonces.append(o) } }
    allumee = false; court.suivre(false, eteinte: true)
    for _ in 0..<3 { court.interroger(2, [1, 0]) { _ in }; tourner(0.01) }
    tourner(0.4)
    total += 1
    if f.bpm != 160 || vus.contains(152) { rates.append("tempo relu pendant l'arrêt : \(f.bpm) au lieu de 160, écran \(vus)") }
    total += 1
    if annonces.last != [1, 0, UInt8((160 + 8192) & 127), UInt8((160 + 8192) >> 7)] { rates.append("tempo rendu, pas annoncé à l'écran : \(annonces)") }
    f.bpm = 133; court.interroger(2, [1, 0]) { _ in }; tourner(0.2)
    total += 1
    if vus.last != 133 { rates.append("tempo changé après l'arrêt : écran \(vus) au lieu de 133") }
    // Tempo illisible en rallumant : l'ancien tempo du Mac n'est jamais écrit à la place.
    faire(rallume, false); f.bpm = 91
    var muets = 3
    f.autrement = { c, x in if muets > 0 && c == 2 && x == [1, 0] { muets -= 1; return [] }; return nil }
    rallume.reprendreTempo(); rallume.suivre(false, eteinte: true); tourner(1.6)
    f.autrement = nil
    total += 1
    if f.bpm != 91 || muets != 0 { rates.append("tempo illisible : \(f.bpm) écrit sur 91 (\(muets))") }
    f.sync = 0; memoire.removeObject(forKey: "syncOrigine"); f.oublier(); m.brancher(clavier: nil, fmNom: f.nom); tourner(0.2)

    // STOP envoyé avant de couper l'horloge.
    m.horloge(true); m.transport(true); tourner(0.3); f.oublier()
    m.transport(false); m.horloge(false); tourner(0.2)
    total += 1
    if f.recus() != ["FC"] { rates.append("STOP perdu : \(f.recus())") }

    memoire.removeObject(forKey: "syncOrigine")
    print("sync : \(total - rates.count)/\(total) | \(rates.isEmpty ? "OK" : "ÉCHEC \(rates)")")
    return rates.isEmpty ? 0 : 1
}

/// Le vrai FM-1, en lecture seule : INFO, puis 30 GET posés par 3 émetteurs en même temps.
func essaiPont() -> Int32 {
    let m = Midi(nom: "essai pont")
    m.protection = .lectureSeule
    RunLoop.main.run(until: Date().addingTimeInterval(0.4))
    guard m.brancher(clavier: nil) else { print("FM-1 injoignable en MIDI"); return 2 }
    guard let info = m.demande(1, []) else { print("pas de réponse à INFO"); return 1 }
    let version = String(decoding: info.prefix { $0 != 0 }, as: UTF8.self)
    var questions = [[UInt8]]()
    for i in 0..<30 { questions.append([UInt8(i % 2), UInt8(i / 2)]) }     // réglages de piste et globaux mêlés
    let seul = questions.map { m.demande(2, $0) }          // référence, une à la fois
    var recu = [[UInt8]?](repeating: nil, count: 30), infos = 0
    let v = NSLock(), groupe = DispatchGroup()
    for e in 0..<3 {
        DispatchQueue.global().async(group: groupe) {
            for i in stride(from: e, to: 30, by: 3) {
                let r = m.demande(2, questions[i])
                let inf = i % 9 == e ? m.demande(1, []) : nil
                v.lock(); recu[i] = r; if inf == info { infos += 1 }; v.unlock()
            }
        }
    }
    groupe.wait()
    var attendusInfos = 0, perdues = 0, melangees = 0
    for i in 0..<30 {
        if i % 9 == i % 3 { attendusInfos += 1 }
        if seul[i] == nil { perdues += 1 }
        guard let r = recu[i] else { perdues += 1; continue }
        let autre = seul[i].map { $0 != r } ?? false
        if Array(r.prefix(2)) != questions[i] || autre { melangees += 1 }
    }
    let ok = perdues == 0 && melangees == 0 && infos == attendusInfos
    print("\(version) | 30 GET, 3 émetteurs : \(recu.compactMap { $0 }.count)/30 réponses, \(melangees) mélangées, "
          + "\(perdues) perdues, INFO intercalés \(infos)/\(attendusInfos), \(m.reprisesFaites) reprises | \(ok ? "OK" : "ÉCHEC")")
    return ok ? 0 : 1
}
