// Tempo commun au FM-1 et au clavier, notes du clavier vers le FM-1, et toutes les questions SysEx à KARMA.
import CoreAudio
import CoreMIDI
import Foundation

func nomMidi(_ o: MIDIObjectRef) -> String {
    var s: Unmanaged<CFString>?
    guard MIDIObjectGetStringProperty(o, kMIDIPropertyDisplayName, &s) == noErr else { return "" }
    return s?.takeRetainedValue() as String? ?? ""
}

/// La Roland MC-101 n'est pas une sortie pour le son du FM-1, et choisie comme clavier elle lui enverrait sa séquence.
func autreMachine(_ nom: String) -> Bool { nom.localizedCaseInsensitiveContains("MC-101") }

func maintenantNs() -> Double { Double(AudioConvertHostTimeToNanos(AudioGetCurrentHostTime())) }

// MARK: - Protocole de l'éditeur KARMA (F0 7D 46 4C <cmd> … F7)

enum Sysex {
    /// Ce que l'appli a le droit d'envoyer. Les poussées (23, 24, 26, 32) ne sont jamais des questions.
    static let permises: Set<UInt8> = Set([1...22, 25...25, 27...31, 33...42, 68...76, 90...90, 93...95].flatMap { $0.map(UInt8.init) })
    static let poussees: Set<UInt8> = [23, 24, 26, 32]
    /// `r` répond-elle bien à la question `cmd a` ? Tout ce que la réponse reprend de la question est comparé
    /// (indices compris) : une réponse en retard ne passe pas pour la suivante.
    static func repond(_ cmd: UInt8, _ a: [UInt8], _ r: [UInt8]) -> Bool {
        func memes(_ n: Int) -> Bool { let k = min(n, a.count); return r.count >= k && r.prefix(k).elementsEqual(a.prefix(k)) }
        switch cmd {
        case 38: return memes(3)                 // piste, pas, réglage
        case 12: return memes(3)                 // emplacement, début de l'adresse
        case 2, 3, 5, 9, 30, 31, 36, 40, 42, 68, 69, 74, 76: return memes(2)
        case 6, 7, 10, 11, 13, 14, 16, 17, 18, 19, 20, 21, 27, 28, 29, 33, 37, 39, 41, 71, 73: return memes(1)
        case 95:                                 // les places SONG : la liste, ou l'écho de l'ordre et son statut
            return a.isEmpty ? r.count > 3 : r.count == 3 && memes(2)
        case 35:                                 // id, rc, adresse (5), longueur (2)
            guard a.count >= 8, r.count >= 9, r[0] == a[0], r[2..<7].elementsEqual(a[1..<6]) else { return false }
            return r[1] != 0 || r[7..<9].elementsEqual(a[6..<8])
        default: return true
        }
    }
    /// Écrit en mémoire flash (long, pas à rejouer à l'aveugle).
    static func flash(_ cmd: UInt8, _ a: [UInt8]) -> Bool {
        cmd == 9 ? a.first == 1 : cmd == 95 ? a.first == 1 || a.first == 2 : [11, 12, 13, 14, 18, 19, 21, 36, 69, 71, 74, 75].contains(cmd)
    }
    /// Remplace ce qui est en cours, tempo compris : une boucle chargée (9), une place ouverte (95), ta boucle écrite (36).
    /// KARMA l'annonce (24) à condition d'être suivi (22) : le tempo est relu dans tous les cas.
    static func remplace(_ cmd: UInt8, _ a: [UInt8]) -> Bool { (cmd == 9 && a.first == 0) || (cmd == 95 && a.first == 1) || (cmd == 36 && a == [2, 0]) }
    /// Ne change rien à ses réglages. Le choix de piste (27) passe : KARMA le fait pour lire les moteurs, puis le remet.
    static func lecture(_ cmd: UInt8, _ a: [UInt8]) -> Bool {
        switch cmd {
        case 1, 2, 4, 5, 6, 10, 15, 16, 17, 22, 25, 27, 29, 34, 35, 37, 39, 41, 68, 70, 72, 73, 90, 93, 94: true
        case 9: a.first == 2
        case 95: a.isEmpty
        case 28, 33: a.count == 1
        case 30, 31: a.count == 2
        default: false
        }
    }
}

struct ErreurSysex: Error { let message: String }

/// Ce que l'appli refuse d'envoyer, en plus de la liste blanche.
enum Protection { case aucune, sansFlash, lectureSeule }

final class Midi {
    private var client = MIDIClientRef(), entree = MIDIPortRef(), sortie = MIDIPortRef()
    // Points d'accès : écrits sur `file`, lus aussi par le fil MIDI (un UInt32, lecture atomique).
    var fm = MIDIEndpointRef(0), clavierDest = MIDIEndpointRef(0)
    private var fmSrc = MIDIEndpointRef(0), clavierSrc = MIDIEndpointRef(0)
    private(set) var nomClavier = ""
    var changement: () -> Void = {}          // appareils branchés ou débranchés
    var bpmLu: (Int) -> Void = { _ in }      // tempo du FM-1, lu une fois à la connexion
    var bpmChange: (Int) -> Void = { _ in }  // tempo du FM-1 changé depuis (sur lui, ou par l'écran)
    var pousse: (UInt8, [UInt8]) -> Void = { _, _ in }        // poussées de KARMA, sur le fil principal
    var noteLue: (String, [UInt8], Double) -> Void = { _, _, _ in }  // messages de canal reçus, avec leur heure (ms depuis 1970)
    var protection = Protection.aucune
    var travailPermis = false                // essais : le travail en cours (objet 0, mémoire vive) malgré `sansFlash`
    var origineLue: () -> Void = {}                          // `syncOrigine` a changé, sur le fil principal
    var present: Bool { fm != 0 && fmSrc != 0 }
    /// Le clavier est aussi relié au FM-1 par sa prise MIDI : ses notes y arrivent déjà, l'appli ne les renvoie pas.
    /// Elle les montre et les enregistre toujours, et lui donne l'horloge.
    var clavierDirect: Bool {
        get { verrouNotes.lock(); defer { verrouNotes.unlock() }; return direct }
        set {
            verrouNotes.lock(); let change = direct != newValue; direct = newValue; verrouNotes.unlock()
            if change && newValue { relacher() }       // ce que l'appli tenait encore
        }
    }

    private let file = DispatchQueue(label: "fm1.midi", qos: .userInteractive)
    private let questions = DispatchQueue(label: "fm1.questions")   // suites de questions (suivre, trouver)
    private let uneALaFois = DispatchQueue(label: "fm1.sysex")      // la file unique : une question en vol

    /// L'origine de SYNC, commune à l'appli, à sa version de développement et aux essais sur la vraie machine.
    static let memoireSync = "local.fm1-relais.sync"
    private let memoire: UserDefaults

    init(nom: String = "FM-1", memoire: String = Midi.memoireSync) {
        self.memoire = UserDefaults(suiteName: memoire) ?? .standard
        MIDIClientCreateWithBlock(nom as CFString, &client) { [weak self] n in
            guard n.pointee.messageID == .msgSetupChanged else { return }
            DispatchQueue.main.async { self?.changement() }
        }
        MIDIOutputPortCreate(client, "sortie" as CFString, &sortie)
        MIDIInputPortCreateWithProtocol(client, "entrée" as CFString, ._1_0, &entree) { [weak self] liste, qui in
            for p in liste.unsafeSequence() { self?.recevoir(Array(p.words()), qui == nil) }
        }
    }

    // MARK: Appareils

    static func claviers() -> [String] {
        (0..<MIDIGetNumberOfSources()).map { nomMidi(MIDIGetSource($0)) }.filter { n in
            !n.isEmpty && !autreMachine(n) && !["FM-1", "IAC", "MCU", "ALV", "DIN THRU", "Réseau", "Network"].contains { n.localizedCaseInsensitiveContains($0) }
        }
    }
    static func estMiniLab(_ nom: String) -> Bool { nom.localizedCaseInsensitiveContains("minilab") }
    static func automatique() -> String? {
        let c = claviers()
        return c.first(where: estMiniLab) ?? c.first
    }
    /// Sans Synchro, l'horloge ne va qu'à un MiniLab, et tant que le FM-1 est là : un clavier qui a son propre
    /// séquenceur (KeyStep) se mettrait à jouer tout seul.
    var clavierSuitSeul: Bool { fm != 0 && Midi.estMiniLab(nomClavier) }

    /// `clavier` : nom du port, ou nil pour aucun. Rend vrai si le FM-1 est là.
    @discardableResult
    func brancher(clavier: String?, fmNom: String = "FM-1") -> Bool {
        let src = (0..<MIDIGetNumberOfSources()).map(MIDIGetSource), dst = (0..<MIDIGetNumberOfDestinations()).map(MIDIGetDestination)
        let s1 = src.first { nomMidi($0).contains(fmNom) } ?? 0, d1 = dst.first { nomMidi($0).contains(fmNom) } ?? 0
        let s2 = clavier.flatMap { c in src.first { nomMidi($0) == c } } ?? 0
        let d2 = clavier.flatMap { c in dst.first { nomMidi($0) == c } } ?? 0
        nomClavier = s2 == 0 ? "" : clavier ?? ""
        let nouveauFm = d1 != fm && d1 != 0
        if s1 != fmSrc {
            if fmSrc != 0 { MIDIPortDisconnectSource(entree, fmSrc) }
            if s1 != 0 { MIDIPortConnectSource(entree, s1, nil) }
            fmSrc = s1
        }
        if s2 != clavierSrc {
            if clavierSrc != 0 { MIDIPortDisconnectSource(entree, clavierSrc); relacher() }
            if s2 != 0 { MIDIPortConnectSource(entree, s2, UnsafeMutableRawPointer(bitPattern: 1)) }
            clavierSrc = s2
        }
        let nouveauClavier = d2 != 0 && d2 != clavierDest
        let repete = Midi.estMiniLab(nomClavier)
        file.sync { fm = d1; clavierDest = d2; clavierRepete = repete }
        if nouveauClavier { reveillerClavier() }
        if nouveauFm { questions.async { self.ids = nil; self.bpmRepris = false }; file.async { self.tempoLu = false; self.muetJusqua = 0 } }
        if d1 == 0 {
            verrou.lock(); arrivee?.signal(); verrou.unlock()                        // débranché : on n'attend plus
            verrouNotes.lock(); tenuesClavier = []; tenuesEcran = []; canaux = []; verrouNotes.unlock()
        }
        return d1 != 0
    }

    private func envoyer(_ o: [UInt8], a dest: MIDIEndpointRef, quand: MIDITimeStamp = 0) {
        guard dest != 0 else { return }
        let taille = max(256, o.count + 64)          // une écriture de sauvegarde dépasse 256 octets
        let m = UnsafeMutableRawPointer.allocate(byteCount: taille, alignment: 8); defer { m.deallocate() }
        let l = m.bindMemory(to: MIDIPacketList.self, capacity: 1), p = MIDIPacketListInit(l)
        _ = MIDIPacketListAdd(l, taille, p, quand, o.count, o)
        MIDISend(sortie, dest, l)
    }

    // MARK: Notes tenues

    private let verrouNotes = NSLock()
    private var dernierClavier = 0.0         // dernier message du clavier (ns)
    private var direct = false
    private var tenuesClavier = Set<Int>(), tenuesEcran = Set<Int>(), canaux = Set<UInt8>()   // canal << 8 | note

    private func suivreNote(_ st: UInt8, _ d1: UInt8, _ d2: UInt8, ecran: Bool) {
        let type = st >> 4, cle = Int(st & 15) << 8 | Int(d1)
        guard type == 8 || type == 9 || (type == 0xB && d1 == 64) else { return }
        verrouNotes.lock(); defer { verrouNotes.unlock() }
        canaux.insert(st & 15)
        if type == 0xB { return }
        let tient = type == 9 && d2 > 0
        if ecran { if tient { tenuesEcran.insert(cle) } else { tenuesEcran.remove(cle) } }
        else { if tient { tenuesClavier.insert(cle) } else { tenuesClavier.remove(cle) } }
    }

    /// Relâche les notes du clavier et de l'écran, puis pédale (CC 64) à 0 et All Notes Off (CC 123)
    /// sur les canaux qui ont servi. Rien n'est envoyé si rien n'a été joué.
    func relacher() {
        verrouNotes.lock()
        let notes = tenuesClavier.union(tenuesEcran), servis = canaux
        tenuesClavier = []; tenuesEcran = []; canaux = []
        verrouNotes.unlock()
        for c in notes.sorted() { envoyer([0x80 | UInt8(c >> 8), UInt8(c & 127), 0], a: fm) }
        for c in servis.sorted() { envoyer([0xB0 | c, 64, 0], a: fm); envoyer([0xB0 | c, 123, 0], a: fm) }
    }
    /// Seulement les notes de l'écran (l'appli passe à l'arrière-plan, la page repart).
    func relacherEcran() {
        verrouNotes.lock(); let notes = tenuesEcran; verrouNotes.unlock()
        for c in notes { noteEcran(canal: UInt8(c >> 8), note: UInt8(c & 127), velocite: 0) }
    }

    // MARK: Réception

    private var tampon = [UInt8](), reponse: [UInt8]?
    private var attendu: (cmd: UInt8, args: [UInt8])?, arrivee: DispatchSemaphore?, enVolEcran = false
    private let verrou = NSLock()

    private func signaler(_ source: String, _ o: [UInt8]) {
        let heure = Date().timeIntervalSince1970 * 1000          // à l'arrivée : le fil principal peut tarder
        DispatchQueue.main.async { self.noteLue(source, o, heure) }
    }

    /// Une trame complète venue du FM-1 (sans F0 ni F7) : poussée d'un côté, réponse attendue de l'autre.
    private func trame(_ t: [UInt8]) {
        guard t.count >= 4, t.starts(with: [0x7D, 0x46, 0x4C]) else { return }
        let cmd = t[3], corps = Array(t.dropFirst(4))
        // Le tempo du FM-1 change (poussée 23, réponse à une écriture 3) : le clavier le suit même sans Synchro. Un projet
        // remplacé ne l'annonce pas, il demande seulement de tout relire (24) : on lit alors le tempo (réponse 2).
        if cmd == 24 { relireBpm() }
        if [2, 3, 23].contains(cmd), corps.count >= 4, corps[0] == 1 {
            verrou.lock(); let leBpm = idBpm == corps[1] && !bpmMuet; verrou.unlock()
            let b = (Int(corps[2]) | Int(corps[3]) << 7) - 8192
            if leBpm && b > 0 { DispatchQueue.main.async { self.bpmChange(b) } }
        }
        if Sysex.poussees.contains(cmd) { DispatchQueue.main.async { self.pousse(cmd, corps) }; return }
        verrou.lock(); defer { verrou.unlock() }
        guard let a = attendu, a.cmd == cmd, Sysex.repond(cmd, a.args, corps) else { return }
        attendu = nil; reponse = corps; arrivee?.signal()
    }

    private func recevoir(_ mots: [UInt32], _ duFm: Bool) {
        var i = 0
        while i < mots.count {
            let w = mots[i], type = w >> 28
            if type == 2 {
                let st = UInt8(w >> 16 & 0xFF), d1 = UInt8(w >> 8 & 0x7F), d2 = UInt8(w & 0x7F)
                signaler(duFm ? "fm1" : "clavier", [st, d1, d2])
                if duFm { i += 1; continue }
                verrouNotes.lock(); dernierClavier = maintenantNs(); let dejaLa = direct; verrouNotes.unlock()
                if dejaLa { i += 1; continue }
                suivreNote(st, d1, d2, ecran: false)
                // Notes, pression, pitch bend, pédale. Les autres CC non : KARMA prend les CC 1-8 et 70-77
                // pour ses propres boutons (la molette changerait de preset, le CC 73 rouvrirait MASTER).
                switch st >> 4 {
                case 0x8, 0x9, 0xA, 0xE: envoyer([st, d1, d2], a: fm)
                case 0xD: envoyer([st, d1], a: fm)
                case 0xB where [64, 120, 123].contains(d1): envoyer([st, d1, d2], a: fm)
                default: break
                }
            } else if type == 3, duFm, i + 1 < mots.count {
                let n = Int(w >> 16 & 0xF), etat = w >> 20 & 0xF
                let o = [w >> 8, w, mots[i + 1] >> 24, mots[i + 1] >> 16, mots[i + 1] >> 8, mots[i + 1]].map { UInt8($0 & 0x7F) }
                if etat <= 1 { tampon = [] }
                tampon += o.prefix(n)
                if etat == 0 || etat == 3 { trame(tampon); tampon = [] }
            }
            i += type == 3 || type == 4 ? 2 : type == 5 ? 4 : 1
        }
    }

    // MARK: Questions à KARMA (protocole de son éditeur, SysEx 7D 46 4C)

    // Le firmware jette une trame qui arrive pendant qu'une autre attend : tout passe par `uneALaFois`.
    private var enEcriture = 0, abandon = false
    private(set) var reprisesFaites = 0
    /// Une écriture en flash est en route : ne pas fermer l'appli maintenant.
    var ecritureEnCours: Bool { verrou.lock(); defer { verrou.unlock() }; return enEcriture > 0 }
    /// À la fermeture : les questions de l'écran encore en file échouent tout de suite.
    func abandonner() {
        verrou.lock(); defer { verrou.unlock() }
        abandon = true
        if enVolEcran && attendu != nil { attendu = nil; arrivee?.signal() }   // celle en vol aussi
    }

    private func refus(_ cmd: UInt8, _ a: [UInt8]) -> String? {
        if !Sysex.permises.contains(cmd) { return "commande \(cmd) refusée" }
        // Un octet ≥ 128 (F7, F0…) fabriquerait une autre trame, par exemple celle de la mise à jour.
        if a.contains(where: { $0 > 127 }) || a.count > 700 { return "octets refusés (0 à 127, 700 au plus)" }
        if protection == .lectureSeule && !Sysex.lecture(cmd, a) { return "commande \(cmd) refusée : lecture seule" }
        let travail = travailPermis && cmd == 36 && a.count > 1 && a[1] == 0
        if protection == .sansFlash && Sysex.flash(cmd, a) && !travail { return "commande \(cmd) refusée : pas d'écriture en flash ici" }
        return nil
    }

    /// Met une question dans la file. `fin` est appelée sur la file, avec les octets qui suivent `cmd`.
    func interroger(_ cmd: UInt8, _ a: [UInt8], delai: Double? = nil, reprises: Int? = nil, ecran: Bool = false,
                    fin: @escaping (Result<[UInt8], ErreurSysex>) -> Void) {
        if let r = refus(cmd, a) { fin(.failure(ErreurSysex(message: r))); return }
        let flash = Sysex.flash(cmd, a)
        if flash { verrou.lock(); enEcriture += 1; verrou.unlock() }
        uneALaFois.async { [self] in
            let r = echanger(cmd, a, delai: flash ? max(delai ?? 3, 3) : delai ?? 0.3,
                             essais: flash ? 1 : 1 + max(0, reprises ?? 2), ecran: ecran)
            if flash { verrou.lock(); enEcriture -= 1; verrou.unlock() }
            if case .success = r, Sysex.remplace(cmd, a) { relireBpm() }
            fin(r)
        }
    }

    private func echanger(_ cmd: UInt8, _ a: [UInt8], delai: Double, essais: Int, ecran: Bool) -> Result<[UInt8], ErreurSysex> {
        for essai in 0..<essais {
            verrou.lock()
            if essai > 0 { reprisesFaites += 1 }
            if ecran && abandon { verrou.unlock(); return .failure(ErreurSysex(message: "l'appli se ferme")) }
            let signal = DispatchSemaphore(value: 0), dest = fm
            reponse = nil; arrivee = signal
            attendu = (cmd, a); enVolEcran = ecran
            verrou.unlock()
            guard dest != 0 else { return .failure(ErreurSysex(message: "FM-1 non branché")) }
            envoyer([0xF0, 0x7D, 0x46, 0x4C, cmd] + a + [0xF7], a: dest)
            _ = signal.wait(timeout: .now() + delai)
            verrou.lock()
            let r = reponse; reponse = nil; attendu = nil; arrivee = nil
            verrou.unlock()
            if let r { return .success(r) }
        }
        return .failure(ErreurSysex(message: "pas de réponse à la commande \(cmd)"))
    }

    /// La même, en attendant la réponse. Jamais depuis `uneALaFois`.
    func demande(_ cmd: UInt8, _ a: [UInt8], reprises: Int = 2) -> [UInt8]? {
        let fini = DispatchSemaphore(value: 0)
        var r: [UInt8]?
        interroger(cmd, a, reprises: reprises) { x in r = try? x.get(); fini.signal() }
        fini.wait()
        return r
    }

    /// Une note jouée sur le clavier de l'écran (vélocité 0 : relâchée).
    func noteEcran(canal: UInt8, note: UInt8, velocite: UInt8) {
        let o = [(velocite > 0 ? 0x90 : 0x80) | canal & 15, note & 127, velocite & 127]
        suivreNote(o[0], o[1], o[2], ecran: true)
        envoyer(o, a: fm)
        signaler("ecran", o)
    }

    // MARK: Tempo et synchro de KARMA

    private var ids: (bpm: UInt8, sync: UInt8)?
    private var idBpm: UInt8?                                       // le même, lu par le fil MIDI (sous `verrou`)
    private var bpmRepris = false, demandeSync = 0
    private var bpmMuet = false                                    // on compare, l'écran n'a pas à le voir (sous `verrou`)
    private var bpmMac: Int?                                        // le tempo que donne le Mac (sous `verrou`) ; nil : pas encore lu
    private var bpmARendre: Int?                                    // le même, retenu dès que Synchro s'éteint (sous `verrou`)
    private var origine: Int?, derniereOrigine: Int?

    /// Le SYNC réglé avant que l'appli ne mette USB (nil : la machine n'est pas tenue).
    var syncOrigine: Int? { verrou.lock(); defer { verrou.unlock() }; return origine }
    private func noter(_ v: Int?) {
        verrou.lock(); origine = v; if let v { derniereOrigine = v }; verrou.unlock()
        DispatchQueue.main.async { self.origineLue() }
    }
    private var enAttente: Int? { memoire.object(forKey: "syncOrigine") as? Int }

    private func lireGlobal(_ id: UInt8) -> Int? {
        guard let r = demande(2, [1, id]), r.count >= 4 else { return nil }
        return (Int(r[2]) | Int(r[3]) << 7) - 8192
    }
    @discardableResult private func ecrireGlobal(_ id: UInt8, _ v: Int) -> Bool {
        let u = v + 8192
        return demande(3, [1, id, UInt8(u & 0x7F), UInt8(u >> 7 & 0x7F)]) != nil
    }
    // Les numéros changent selon la version de KARMA : on les retrouve par leur nom.
    private func trouver() -> (bpm: UInt8, sync: UInt8)? {
        if let ids { return ids }
        var b: UInt8?, s: UInt8?
        var muets = 0
        for i in 0..<UInt8(60) where (b == nil || s == nil) && muets < 2 {
            guard let r = demande(5, [1, i], reprises: 1), r.count > 9 else { muets += 1; continue }
            muets = 0
            let nom = String(decoding: r[9...].prefix { $0 != 0 }, as: UTF8.self)
            if nom == "BPM" { b = i } else if nom == "SYNC" { s = i }
        }
        if let b, let s { ids = (b, s); verrou.lock(); idBpm = b; verrou.unlock() }
        return ids
    }

    private func relireBpm() {
        verrou.lock(); let id = idBpm; verrou.unlock()
        if let id { interroger(2, [1, id]) { _ in } }       // la réponse passe par `trame`
    }
    private func reprendreBpm(_ g: (bpm: UInt8, sync: UInt8)) {
        if !bpmRepris, let b = lireGlobal(g.bpm) {
            bpmRepris = true
            verrou.lock(); bpmMac = b; if bpmARendre != nil { bpmARendre = b }; verrou.unlock()      // éteinte avant d'avoir lu : l'ancien ne vaut plus
            DispatchQueue.main.async { self.bpmLu(b) }
        }
    }
    /// Synchro qu'on allume : le Mac part du tempo que le FM-1 a maintenant, pas de celui de la dernière fois. Pas une
    /// impulsion pour lui avant de l'avoir lu.
    func reprendreTempo() {
        questions.async { self.bpmRepris = false }
        file.async { self.tempoLu = false; self.muetJusqua = 0 }
    }
    private func tenirTempo() { questions.asyncAfter(deadline: .now() + 0.15) { if let g = self.ids { self.rendreTempo(g) } } }
    /// Le FM-1 au tempo du Mac, tout de suite. KARMA suit un changement en quelques temps, et repart à chaque START du tempo
    /// de l'horloge d'avant (`mclk.mbpm`, seq.c) : arrêté là, ou une boucle finie entre-temps, le mauvais tempo y resterait.
    /// Appelée quand Synchro s'éteint et juste après chaque START.
    private func rendreTempo(_ g: (bpm: UInt8, sync: UInt8)) {
        guard bpmRepris else { return }          // pas encore lu depuis que Synchro s'est rallumée : celui du Mac est l'ancien
        verrou.lock(); let b = bpmARendre ?? bpmMac; bpmMuet = true; verrou.unlock()
        let lu = lireGlobal(g.bpm)
        if let b, let lu, lu != b, ecrireGlobal(g.bpm, b) {
            // KARMA n'annonce pas ce qu'on lui écrit : l'écran, qui a vu passer le tempo mesuré, l'apprend d'ici.
            let u = b + 8192
            DispatchQueue.main.async { self.pousse(23, [1, g.bpm, UInt8(u & 0x7F), UInt8(u >> 7 & 0x7F)]) }
        }
        verrou.lock(); bpmMuet = bpmARendre != nil; verrou.unlock()
    }
    /// SYNC = USB (1). Jamais d'écriture sans origine lue ; rien à écrire s'il y est déjà.
    private func poser(_ g: (bpm: UInt8, sync: UInt8)) -> Bool {
        guard let lu = lireGlobal(g.sync) else { return false }
        // Une origine en attente (appli tuée, débranchement) fait foi tant que la machine est restée sur USB.
        let depart = (lu == 1 ? enAttente : nil) ?? lu
        if depart == 1 { memoire.removeObject(forKey: "syncOrigine") } else { memoire.set(depart, forKey: "syncOrigine") }
        noter(depart)
        reprendreBpm(g)
        if lu != 1 { ecrireGlobal(g.sync, 1) }
        return bpmRepris                 // tempo illisible : on réessaie, l'horloge l'attend
    }
    /// Rend son SYNC à la machine ; l'origine n'est oubliée qu'après relecture.
    private func rendre(_ g: (bpm: UInt8, sync: UInt8), _ voulu: Int?) -> Bool {
        reprendreBpm(g)
        guard let v = voulu else { noter(nil); return true }
        guard let lu = lireGlobal(g.sync) else { return false }
        if lu == 1 && v != 1 {
            ecrireGlobal(g.sync, v)
            guard lireGlobal(g.sync) == v else { return false }
        }                                 // autre que USB : réglage repris à la main, on n'y touche pas
        memoire.removeObject(forKey: "syncOrigine"); noter(nil)
        return true
    }

    /// Tient SYNC = USB (ou le rend). `reposer` : après une restauration des réglages. `fin` : sur un fil de côté, avec
    /// la réussite, une fois les essais faits. `eteinte` : Synchro était allumée jusque-là, le tempo est rendu aussi.
    func suivre(_ oui: Bool, reposer: Bool = false, eteinte: Bool = false, attendre: Bool = false, fin: ((Bool) -> Void)? = nil) {
        // L'écran relit le tempo pendant que Synchro s'éteint : celui que KARMA vient de mesurer n'est ni montré, ni pris
        // pour celui du Mac, jusqu'à ce que le bon soit rendu.
        verrou.lock(); demandeSync += 1; let n = demandeSync; bpmARendre = !oui && eteinte ? bpmMac : nil; bpmMuet = bpmARendre != nil; verrou.unlock()
        func essai(_ reste: Int) {
            verrou.lock(); let perime = n != demandeSync, derniere = derniereOrigine; verrou.unlock()
            var fait = true
            if !perime && fm != 0 {
                if let g = trouver() {
                    fait = oui ? poser(g) : rendre(g, enAttente ?? (reposer ? derniere : nil))
                    if fait && !oui && eteinte { rendreTempo(g) }
                }
                else { fait = false }
            } else if !perime && reste < 3 { fait = false }       // débranché entre deux essais : toujours pas fait
            // Machine encore en démarrage : on réessaie.
            if !fait && reste > 0 && !attendre { questions.asyncAfter(deadline: .now() + 2) { essai(reste - 1) } }
            else {
                verrou.lock(); if n == demandeSync { bpmARendre = nil; bpmMuet = false }; verrou.unlock()
                fin?(fait)
            }
        }
        if attendre { questions.sync { essai(0) } } else { questions.async { essai(3) } }
    }
    func lireBpm() -> Int? { questions.sync { trouver().flatMap { lireGlobal($0.bpm) } } }
    func ecrireBpm(_ v: Int) { questions.sync { if let g = trouver() { ecrireGlobal(g.bpm, v) } } }
    func lireSync() -> Int? { questions.sync { trouver().flatMap { lireGlobal($0.sync) } } }

    // MARK: Horloge : 24 impulsions par temps, envoyées 40 ms d'avance avec leur heure exacte

    private var minuteur: DispatchSourceTimer?
    private var prochain = 0.0, pas = 60e9 / (120 * 24), ordre: UInt8?
    private var compte = 0, reveil = false      // impulsions depuis le dernier premier temps
    /// Le FM-1 garde le tempo qu'il mesure sur notre horloge : pas une impulsion pour lui tant que le sien n'est pas lu
    /// (8 s au plus). KARMA 3.2, écran de veille allumé, répond assez lentement pour qu'il ait le temps d'en mesurer un faux.
    private var tempoLu = false, muetJusqua = 0.0
    private var dernierStart: MIDITimeStamp = 0
    /// Lecture lancée d'ici, pour dire à l'écran où en est la machine (événement `horloge` du pont) : à chaque temps,
    /// START, STOP et changement de tempo. `heure` : l'instant de l'impulsion `compte`, en ms depuis 1970.
    var battre: (_ joue: Bool, _ compte: Int, _ heure: Double, _ bpm: Double) -> Void = { _, _, _, _ in }
    private var lance = false, tempoChange = false

    private func dire(_ impulsionNs: Double) {
        battre(lance, compte, Date().timeIntervalSince1970 * 1000 + (impulsionNs - maintenantNs()) / 1e6, 60e9 / (pas * 24))
    }
    /// STOP : le dernier mot, daté de maintenant.
    private func arreter() {
        guard lance else { return }
        lance = false
        dire(maintenantNs())
    }

    /// En Sync = Ext, l'arpégiateur du MiniLab ignore l'horloge tant qu'il n'a pas reçu START (mesuré). On le lui envoie seul, sur un temps, sans lancer le séquenceur du FM-1. Un START peut se perdre
    /// (clavier passé de Int à Ext, réveil) : muet depuis une mesure, il en reçoit un autre au début de la suivante.
    /// Un arpégiateur qui joue n'est jamais interrompu, et rien ne s'entend s'il ne joue pas. Ces START répétés ne vont
    /// qu'au MiniLab : ailleurs ils relanceraient un séquenceur que l'on vient d'arrêter.
    private func reveillerClavier() { file.asyncAfter(deadline: .now() + 0.5) { self.reveil = true } }

    // « Piste par piste » : la lecture s'arrête après N impulsions, juste avant le premier temps du tour suivant.
    private var arretApres = 0, dernierArret: MIDITimeStamp = 0
    func arreterApres(_ impulsions: Int) { file.sync { arretApres = impulsions } }
    /// Heures machine du dernier START et de l'arrêt programmé, et la lecture lancée d'ici est-elle en cours.
    func lectureFaite() -> (depart: MIDITimeStamp, arret: MIDITimeStamp, lance: Bool) { file.sync { (dernierStart, dernierArret, lance) } }

    func tempo(_ bpm: Double) { verrou.lock(); bpmMac = Int(bpm); verrou.unlock(); file.async { self.tempoLu = true; let p = 60e9 / (bpm * 24); if p != self.pas { self.pas = p; self.tempoChange = true } } }
    /// STOP part tout de suite : l'horloge peut être coupée juste après.
    func transport(_ joue: Bool) {
        file.async { [self] in
            if joue { ordre = 0xFA; return }
            ordre = nil; arretApres = 0
            arreter()
            // Jamais avant un START déjà programmé.
            let quand = max(AudioGetCurrentHostTime(), dernierStart + AudioConvertNanosToHostTime(1_000_000))
            arretEnvoye.store(quand, ordering: .relaxed)
            envoyer([0xFC], a: fm, quand: quand)
        }
    }

    private var clavierRepete = false           // un MiniLab : START répété tant qu'il est muet (écrit sur `file`)
    private var fmSuit = false                  // l'horloge va aussi au FM-1 (Synchro)
    private var clavierMuet: Bool {
        verrouNotes.lock(); defer { verrouNotes.unlock() }
        return maintenantNs() - dernierClavier > 96 * pas
    }

    /// `clavierSeul` : Synchro éteinte, le clavier garde le tempo du FM-1 (sans horloge, en Ext, il est muet).
    func horloge(_ marche: Bool, clavierSeul: Bool = false) {
        file.async { [self] in
            fmSuit = marche && !clavierSeul
            if !fmSuit { ordre = nil; arreter() }
            guard marche != (minuteur != nil) else { return }
            minuteur?.cancel(); minuteur = nil
            guard marche else { envoyer([0xFC], a: clavierDest); arreter(); return }
            prochain = 0; compte = 0; reveil = true
            let t = DispatchSource.makeTimerSource(flags: .strict, queue: file)
            t.schedule(deadline: .now(), repeating: .milliseconds(10), leeway: .milliseconds(1))
            t.setEventHandler { [self] in
                let m = maintenantNs()
                if prochain < m - 100e6 { prochain = m + 20e6 }      // départ, ou sortie de veille
                if muetJusqua == 0 { muetJusqua = m + 8e9 }
                let pourFm = tempoLu || m > muetJusqua
                while prochain < m + 40e6 {
                    if let o = ordre, pourFm {
                        // START juste avant l'impulsion qui devient le premier temps, pour les deux à la fois.
                        // STOP ne va qu'au FM-1 : l'arpégiateur du clavier reste jouable.
                        let h = AudioConvertNanosToHostTime(UInt64(prochain - 2e6))
                        envoyer([o], a: fm, quand: h)
                        if o == 0xFA { arretEnvoye.store(0, ordering: .relaxed); compte = 0; reveil = true; dernierStart = h; lance = true; tenirTempo() }
                        ordre = nil
                    }
                    if (reveil && compte % 24 == 0) || (compte > 0 && compte % 96 == 0 && clavierRepete && clavierMuet) {
                        envoyer([0xFA], a: clavierDest, quand: AudioConvertNanosToHostTime(UInt64(prochain - 2e6)))
                        reveil = false
                    }
                    if lance && arretApres > 0 && compte >= arretApres {
                        dernierArret = AudioConvertNanosToHostTime(UInt64(prochain - 2e6))
                        arretEnvoye.store(dernierArret, ordering: .relaxed)
                        envoyer([0xFC], a: fm, quand: dernierArret)
                        arretApres = 0
                        arreter()
                    }
                    let h = AudioConvertNanosToHostTime(UInt64(prochain))
                    if fmSuit && pourFm { envoyer([0xF8], a: fm, quand: h) }
                    envoyer([0xF8], a: clavierDest, quand: h)
                    if lance && (compte % 24 == 0 || tempoChange) { dire(prochain) }
                    tempoChange = false
                    prochain += pas; compte += 1
                }
            }
            t.resume(); minuteur = t
        }
    }
}
