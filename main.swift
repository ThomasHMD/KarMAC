// Relais FM-1 -> enceintes du Mac. Mode d'emploi : README.md
import AppKit
import AVFoundation
import CoreAudio
import CoreMIDI

// MARK: - Lecture CoreAudio

func adresse(_ sel: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
    AudioObjectPropertyAddress(mSelector: sel, mScope: scope, mElement: kAudioObjectPropertyElementMain)
}

let systeme = AudioObjectID(kAudioObjectSystemObject)

func lire<T: BitwiseCopyable>(_ o: AudioObjectID, _ sel: AudioObjectPropertySelector, _ defaut: T,
             _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> T {
    var a = adresse(sel, scope), v = defaut, t = UInt32(MemoryLayout<T>.size)
    return AudioObjectGetPropertyData(o, &a, 0, nil, &t, &v) == noErr ? v : defaut
}

func texte(_ o: AudioObjectID, _ sel: AudioObjectPropertySelector) -> String {
    var a = adresse(sel), s: Unmanaged<CFString>?, t = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
    guard AudioObjectGetPropertyData(o, &a, 0, nil, &t, &s) == noErr, let s else { return "" }
    return s.takeRetainedValue() as String
}

func canaux(_ o: AudioObjectID, _ scope: AudioObjectPropertyScope) -> Int {
    var a = adresse(kAudioDevicePropertyStreamConfiguration, scope), t: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(o, &a, 0, nil, &t) == noErr, t > 0 else { return 0 }
    let m = UnsafeMutableRawPointer.allocate(byteCount: Int(t), alignment: 16)
    defer { m.deallocate() }
    guard AudioObjectGetPropertyData(o, &a, 0, nil, &t, m) == noErr else { return 0 }
    return UnsafeMutableAudioBufferListPointer(m.assumingMemoryBound(to: AudioBufferList.self))
        .reduce(0) { $0 + Int($1.mNumberChannels) }
}

struct Appareil: Equatable {
    let id: AudioObjectID, uid: String, nom: String, entrees: Int, sorties: Int
    init(_ id: AudioObjectID) {
        self.id = id
        uid = texte(id, kAudioDevicePropertyDeviceUID)
        nom = texte(id, kAudioObjectPropertyName)
        entrees = canaux(id, kAudioDevicePropertyScopeInput)
        sorties = canaux(id, kAudioDevicePropertyScopeOutput)
    }
}

let uidAgregat = "local.fm1-relais.agregat"

func appareils() -> [Appareil] {
    var a = adresse(kAudioHardwarePropertyDevices), t: UInt32 = 0
    guard AudioObjectGetPropertyDataSize(systeme, &a, 0, nil, &t) == noErr else { return [] }
    var ids = [AudioObjectID](repeating: 0, count: Int(t) / MemoryLayout<AudioObjectID>.size)
    guard AudioObjectGetPropertyData(systeme, &a, 0, nil, &t, &ids) == noErr else { return [] }
    return ids.map(Appareil.init).filter { !$0.uid.isEmpty && !$0.uid.hasPrefix(uidAgregat) }
}

func porteNomFM1(_ a: Appareil) -> Bool { a.nom.uppercased().contains("FM-1") }
func estFM1(_ a: Appareil) -> Bool { a.entrees > 0 && porteNomFM1(a) }
/// Jamais une sortie du relais : KARMA 3.2 est aussi une enceinte du Mac (USB, et « KARMA FM-1 » en Bluetooth), que
/// macOS peut montrer à part, sans entrée ; y renvoyer son propre son bouclerait.
func sortiePossible(_ a: Appareil) -> Bool { a.sorties > 0 && !porteNomFM1(a) }

// MARK: - Relais temps réel

struct Partage {
    var gain: Float = 1, gainActuel: Float = 0
    var crete: Float = 0, creteSortie: Float = 0
    var tours: UInt64 = 0, surcharges: UInt64 = 0
    var entree = 0, canauxEntree = 2, sortie = 0
    // Début de son après un silence : la page cale dessus un PLAY appuyé sur la machine.
    var silence = 0, seuilSilence = 7200            // échantillons de silence en cours ; 150 ms pour armer
    var ticsParTrame = 0.0                          // unités de temps hôte par échantillon
    var debuts: UInt64 = 0, debutHeure: UInt64 = 0
}

@inline(__always)
func canal(_ l: UnsafeMutableAudioBufferListPointer, _ n: Int) -> (p: UnsafeMutablePointer<Float>, pas: Int, trames: Int)? {
    var reste = n
    for b in l {
        let c = Int(b.mNumberChannels)
        if reste < c {
            guard let d = b.mData else { return nil }
            return (d.assumingMemoryBound(to: Float.self) + reste, c, Int(b.mDataByteSize) / (4 * c))
        }
        reste -= c
    }
    return nil
}

// Fil audio : ni allocation ni verrou ici.
let relais: AudioDeviceIOProc = { _, _, entree, heureEntree, sortie, _, client in
    guard let client else { return noErr }
    let e = client.assumingMemoryBound(to: Partage.self)
    let src = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: entree))
    let dst = UnsafeMutableAudioBufferListPointer(sortie)
    for b in dst { if let d = b.mData { memset(d, 0, Int(b.mDataByteSize)) } }
    let depart = e.pointee.gainActuel, cible = e.pointee.gain
    var crete = e.pointee.crete, creteSortie = e.pointee.creteSortie
    // Stéréo : 1 -> gauche, 2 -> droite. STEMS (8 canaux) : pistes 1 à 4 au centre, effets 5-6 en
    // stéréo ; 7-8 (ce que le Mac envoie au FM-1) jamais, ça ferait une boucle.
    let nb = e.pointee.canauxEntree, stems = nb >= 6
    let niveau: Float = stems ? 4 : 1        // les stems sortent ~15 dB sous le maximum
    if let premier = canal(src, e.pointee.entree) {
        var silence = e.pointee.silence
        let seuil = e.pointee.seuilSilence
        for i in 0..<premier.trames {
            var fort: Float = 0
            for c in 0..<min(nb, stems ? 6 : 2) {
                if let s = canal(src, e.pointee.entree + c) { fort = max(fort, abs(s.p[i * s.pas]) * niveau) }
            }
            if fort > 0.01 {
                if silence >= seuil {
                    e.pointee.debutHeure = heureEntree.pointee.mHostTime &+ UInt64(Double(i) * e.pointee.ticsParTrame)
                    e.pointee.debuts &+= 1
                }
                silence = 0
            } else if silence < seuil { silence = fort < 0.003 ? silence + 1 : 0 }   // armé : l'attaque qui monte ne désarme pas
        }
        e.pointee.silence = silence
    }
    // Sortie à un seul canal (le dernier de l'agrégat) : (gauche + droite) / 2, sinon la droite est perdue.
    let mono = canal(dst, e.pointee.sortie + 1) == nil
    let part: Float = mono ? 0.5 : 1
    for v in 0..<2 {
        guard let d = canal(dst, e.pointee.sortie + (mono ? 0 : v)) else { continue }
        for k in 0..<(stems ? 5 : 1) {
            let c = stems ? (k < 4 ? k : 4 + v) : min(v, nb - 1)
            guard let s = canal(src, e.pointee.entree + c) else { continue }
            let n = min(s.trames, d.trames)
            guard n > 0 else { continue }
            let pas = (cible - depart) / Float(n)
            for i in 0..<n {
                let x = s.p[i * s.pas] * niveau
                crete = max(crete, abs(x))
                d.p[i * d.pas] += x * (depart + pas * Float(i)) * part
            }
        }
        if mono && v == 0 { continue }                       // crête et écrêtage une fois la droite ajoutée
        for i in 0..<d.trames {
            let y = d.p[i * d.pas]
            creteSortie = max(creteSortie, abs(y))           // avant l'écrêtage : au-delà de 1, le son est rogné
            d.p[i * d.pas] = max(-1, min(1, y))
        }
    }
    e.pointee.gainActuel = cible
    e.pointee.crete = crete; e.pointee.creteSortie = creteSortie
    e.pointee.tours &+= 1
    return noErr
}

struct Panne: Error { let message: String }

// MARK: - Cadence du FM-1

// À 48 kHz, KARMA rééchantillonne lui-même le son USB : 80 trous par seconde ; à 44,1 kHz, 1 à 3. L'agrégat (horloge :
// la sortie, à 48 kHz) impose 48 au FM-1 : on repose 44,1 et macOS rééchantillonne à sa place.
private let cadenceChangee: AudioObjectPropertyListenerProc = { _, _, _, client in
    if let client { Unmanaged<VeilleCadence>.fromOpaque(client).takeUnretainedValue().verifier() }
    return noErr
}

/// Tant que le relais tourne, repose 44,1 kHz si quelqu'un change la cadence du FM-1, trois fois par minute au plus.
final class VeilleCadence {
    private let file = DispatchQueue(label: "fm1.cadence")
    private var appareil = AudioObjectID(0)
    private var reposes: [Date] = []

    func veiller(_ fm: AudioObjectID) {
        retirer()
        file.sync { appareil = fm }
        var a = adresse(kAudioDevicePropertyNominalSampleRate)
        AudioObjectAddPropertyListener(fm, &a, cadenceChangee, Unmanaged.passUnretained(self).toOpaque())
        verifier()                                  // changée entre la pose et l'écoute
    }
    func retirer() {
        let fm = file.sync { () -> AudioObjectID in let f = appareil; appareil = 0; return f }
        guard fm != 0 else { return }
        var a = adresse(kAudioDevicePropertyNominalSampleRate)
        AudioObjectRemovePropertyListener(fm, &a, cadenceChangee, Unmanaged.passUnretained(self).toOpaque())
    }
    func verifier() {
        file.async { [self] in
            guard appareil != 0 else { return }
            let taux = lire(appareil, kAudioDevicePropertyNominalSampleRate, Float64(0))
            guard taux > 0, taux != 44100 else { return }
            reposes.removeAll { -$0.timeIntervalSinceNow >= 60 }
            guard reposes.count < 3 else { return }
            reposes.append(Date())
            Moteur.poser44100(appareil)
        }
    }
}

final class Moteur {
    let partage = UnsafeMutablePointer<Partage>.allocate(capacity: 1)
    private(set) var fm: Appareil?, sortie: Appareil?
    private var agregat = AudioObjectID(0), proc: AudioDeviceIOProcID?
    private let veilleCadence = VeilleCadence()
    private var guet: Guet?                     // le chien de garde : trous rendus par macOS (Guet.swift)
    private let compteTrous = CompteTrous()
    private var repose = Date.distantPast
    var actif: Bool { proc != nil }

    init() { partage.initialize(to: Partage()) }

    /// Pose 44,1 kHz sur le FM-1 s'il le propose, et attend (1 s au plus) de le relire : le changement est asynchrone.
    @discardableResult
    static func poser44100(_ fm: AudioObjectID) -> Bool {
        var p = adresse(kAudioDevicePropertyAvailableNominalSampleRates), t: UInt32 = 0
        guard AudioObjectGetPropertyDataSize(fm, &p, 0, nil, &t) == noErr, t > 0 else { return false }
        var plages = [AudioValueRange](repeating: AudioValueRange(), count: Int(t) / MemoryLayout<AudioValueRange>.stride)
        guard AudioObjectGetPropertyData(fm, &p, 0, nil, &t, &plages) == noErr,
              plages.contains(where: { $0.mMinimum <= 44100 && $0.mMaximum >= 44100 }) else { return false }
        let lue = { lire(fm, kAudioDevicePropertyNominalSampleRate, Float64(0)) }
        if lue() == 44100 { return true }
        var a = adresse(kAudioDevicePropertyNominalSampleRate), taux = Float64(44100)
        guard AudioObjectSetPropertyData(fm, &a, 0, nil, UInt32(MemoryLayout<Float64>.size), &taux) == noErr else { return false }
        let fin = Date().addingTimeInterval(1)
        while lue() != 44100 {
            if Date() > fin { return false }
            usleep(20_000)
        }
        return true
    }

    // Un appareil agrégé privé réunit le FM-1 et la sortie : la sortie donne l'horloge,
    // macOS corrige la dérive du FM-1 (sans cela, un clic toutes les quelques secondes).
    func demarrer(_ fm: Appareil, _ sortie: Appareil) throws {
        arreter()
        Moteur.poser44100(fm.id)                    // un échec n'empêche pas le relais
        let d: [String: Any] = [
            kAudioAggregateDeviceNameKey: "Relais FM-1",
            kAudioAggregateDeviceUIDKey: "\(uidAgregat).\(getpid())",
            kAudioAggregateDeviceIsPrivateKey: 1,
            kAudioAggregateDeviceMainSubDeviceKey: sortie.uid,
            kAudioAggregateDeviceSubDeviceListKey: [
                [kAudioSubDeviceUIDKey: fm.uid, kAudioSubDeviceDriftCompensationKey: 1],
                [kAudioSubDeviceUIDKey: sortie.uid, kAudioSubDeviceDriftCompensationKey: 0],
            ],
        ]
        try verifier(AudioHardwareCreateAggregateDevice(d as CFDictionary, &agregat), "création du relais")
        do {
            let fin = Date().addingTimeInterval(2)
            while canaux(agregat, kAudioDevicePropertyScopeInput) < fm.entrees
                    || canaux(agregat, kAudioDevicePropertyScopeOutput) < fm.sorties + sortie.sorties {
                if Date() > fin { throw Panne(message: "Le Mac n'arrive pas à réunir le FM-1 et \(sortie.nom).") }
                usleep(20_000)
            }
            Moteur.poser44100(fm.id)                // la création de l'agrégat peut avoir remis 48
            var a = adresse(kAudioDevicePropertyBufferFrameSize), trames: UInt32 = 128
            AudioObjectSetPropertyData(agregat, &a, 0, nil, 4, &trames)
            partage.pointee.entree = 0
            partage.pointee.canauxEntree = fm.entrees
            partage.pointee.sortie = fm.sorties
            partage.pointee.gainActuel = 0
            partage.pointee.tours = 0
            let taux = lire(agregat, kAudioDevicePropertyNominalSampleRate, Float64(48000))
            partage.pointee.silence = 0
            partage.pointee.seuilSilence = Int(0.15 * taux)
            partage.pointee.ticsParTrame = Double(AudioConvertNanosToHostTime(1_000_000_000)) / taux
            var s = adresse(kAudioDeviceProcessorOverload)
            let p = partage
            AudioObjectAddPropertyListenerBlock(agregat, &s, nil) { _, _ in p.pointee.surcharges &+= 1 }
            try verifier(AudioDeviceCreateIOProcID(agregat, relais, partage, &proc), "ouverture du son")
            try verifier(AudioDeviceStart(agregat, proc), "départ du son")
            self.fm = fm; self.sortie = sortie
            guet = Guet(fm, compteTrous); guet?.partir()
            veilleCadence.veiller(fm.id)
        } catch { arreter(); throw error }
    }

    func arreter() {
        veilleCadence.retirer()
        guet?.finir(); guet = nil
        if let proc { AudioDeviceStop(agregat, proc); AudioDeviceDestroyIOProcID(agregat, proc) }
        if agregat != 0 { AudioHardwareDestroyAggregateDevice(agregat) }
        proc = nil; agregat = 0; fm = nil; sortie = nil
    }

    /// Trous comptés depuis l'ouverture de l'appli.
    var trous: Int { compteTrous.n.load(ordering: .relaxed) }

    /// Sans relais (son sur le FM-1 seul), une prise de son a besoin du chien de garde quand même. nil : plus besoin.
    func guetter(_ fm: Appareil?) {
        guard proc == nil else { return }
        guet?.finir(); guet = nil
        if let fm { guet = Guet(fm, compteTrous); guet?.partir() }
    }

    /// Une fois par seconde : le FM-1 est bien à 44,1 kHz (sinon reposé, toutes les 20 s au plus), et le guet compte au bon pas.
    func tenirCadence(_ branche: Appareil?) {
        guard let fm = fm ?? branche else { return }
        if lire(fm.id, kAudioDevicePropertyNominalSampleRate, Float64(44100)) != 44100, Date().timeIntervalSince(repose) > 20 {
            repose = Date(); Moteur.poser44100(fm.id)
        }
        guet?.suivreCadence()
    }

    /// Fait reprendre l'écoute à neuf : tout ce qui écoute le FM-1 s'arrête un instant (`prise` : l'enregistrement en
    /// cours), sinon macOS garde la même mémoire décalée. `fort` : passe aussi par 48 kHz. Rend la durée, en ms.
    func recaler(_ branche: Appareil?, prise: Capture?, fort: Bool) -> Double {
        guard let fm = fm ?? branche else { return 0 }
        let depart = Date()
        partage.pointee.gainActuel = 0                  // le son revient en fondu
        veilleCadence.retirer()
        if let proc { AudioDeviceStop(agregat, proc) }
        guet?.pause(); prise?.pause()
        // Une autre appli l'écoute encore : macOS n'a rien relâché, seul un changement de cadence l'y oblige.
        if fort || lire(fm.id, kAudioDevicePropertyDeviceIsRunningSomewhere, UInt32(0)) != 0 {
            var a = adresse(kAudioDevicePropertyNominalSampleRate), taux = Float64(48000)
            AudioObjectSetPropertyData(fm.id, &a, 0, nil, UInt32(MemoryLayout<Float64>.size), &taux)
            // 0,7 s par changement quand une autre appli écoute (mesuré) : partir avant laisserait le FM-1 à 48 kHz.
            let fin = Date().addingTimeInterval(1.5)
            while lire(fm.id, kAudioDevicePropertyNominalSampleRate, Float64(0)) != 48000, Date() < fin { usleep(5_000) }
            if Date() >= fin { repose = .distantPast }
        } else { usleep(Moteur.pause) }
        if !Moteur.poser44100(fm.id) { repose = .distantPast }     // reposé à la prochaine seconde
        guet?.partir(); prise?.partir()
        if let proc { lancer(agregat, proc); veilleCadence.veiller(fm.id) }     // refusé : `battement` repart après 3 s
        return -depart.timeIntervalSinceNow * 1000
    }
    static let pause: UInt32 = 20_000                   // 10 ms suffisent, mesuré

    func retardMs() -> Double {
        let taux: Double = lire(agregat, kAudioDevicePropertyNominalSampleRate, 48000)
        var t = Double(lire(agregat, kAudioDevicePropertyBufferFrameSize, UInt32(0))) * 2
        for sc in [kAudioDevicePropertyScopeInput, kAudioDevicePropertyScopeOutput] {
            t += Double(lire(agregat, kAudioDevicePropertyLatency, UInt32(0), sc))
            t += Double(lire(agregat, kAudioDevicePropertySafetyOffset, UInt32(0), sc))
        }
        return t / taux * 1000
    }

    private func verifier(_ s: OSStatus, _ quoi: String) throws {
        if s != noErr { throw Panne(message: "Échec : \(quoi) (code \(s)).") }
    }
}

// MARK: - Appli

let uidFm1 = "local.fm1-relais"
let environnement = ProcessInfo.processInfo.environment
let paquetDev = Bundle.main.bundleIdentifier?.hasSuffix(".dev") == true
/// Le paquet de développement peut viser un faux FM-1 (FM1_NOM="Faux FM", voir --faux-fm).
let nomFm = paquetDev ? environnement["FM1_NOM"] ?? "FM-1" : "FM-1"
let vraiFm = nomFm == "FM-1"
/// Essai à la souris (essais/parcours) : paquet de développement et FM1_SOURIS=1, jamais autrement.
let essaiSouris = paquetDev && environnement["FM1_SOURIS"] == "1"
let tailleSouris: NSSize = {      // FM1_TAILLE="1440x900" ; par défaut la fenêtre habituelle
    let n = (environnement["FM1_TAILLE"] ?? "").split(separator: "x").compactMap { Int($0) }
    return n.count == 2 && n.allSatisfy({ (200...8000).contains($0) }) ? NSSize(width: n[0], height: n[1]) : NSSize(width: 2560, height: 1308)
}()

/// Un seul programme à la fois parle au FM-1 (appli, développement, capture, essais) : verrou tenu jusqu'à la sortie.
func prendrePort(attendre secondes: Double) -> Bool {
    let chemin = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Caches/\(uidFm1).midi.lock").path
    let fd = open(chemin, O_CREAT | O_RDWR | O_CLOEXEC, 0o600)
    guard fd >= 0 else { return true }
    let limite = Date().addingTimeInterval(secondes)
    while flock(fd, LOCK_EX | LOCK_NB) != 0 {
        if Date() >= limite { close(fd); return false }
        usleep(100_000)
    }
    return true
}

/// L'utilisateur a quitté lui-même, FM-1 branché : la veille ne rouvre pas avant un vrai débranchement.
let marqueQuittee = FileManager.default.homeDirectoryForCurrentUser
    .appendingPathComponent("Library/Caches/\(Bundle.main.bundleIdentifier ?? uidFm1).quittee")

final class Appli: NSObject, NSApplicationDelegate, NSWindowDelegate {
    /// Paquet de développement : ni relais audio, ni micro, ni écriture en flash sur la vraie machine.
    let dev = paquetDev
    let capture: Bool, fichierCapture: URL?, tailleCapture: NSSize
    /// `--capture … --jumeau` : l'écran sur le jumeau, sans jamais toucher au FM-1 ; `requete` va à la page.
    let jumeau: Bool, requete: String
    let moteur = Moteur()                    // démarré et arrêté sur `son` seulement
    let enregistreur = Enregistreur()        // son propre IOProc sur le FM-1, à côté du relais
    private(set) var fmEntrees = 0
    private var wavAttendu = false
    let reglages = UserDefaults.standard
    lazy var midi = Midi(nom: capture ? "FM-1 capture" : "FM-1", memoire: vraiFm ? Midi.memoireSync : "local.fm1-relais.essai-sync")
    var panneau: Panneau!
    private var fichiers: Fichiers!
    var joue = false, fmMidi = false, fmAudio = false
    var marche = true, autorise = false, erreur: String?
    var derniersTours: UInt64 = 0, muetDepuis = Date(), activite: NSObjectProtocol?
    private var bpm = 120, niveau = 0.0, message = ""
    private var sature = "", satureJusqua = Date.distantPast
    private var sorties: [Appareil] = [], sortieMac: Appareil?
    private var claviers: [String] = [], clavierAuto: String?
    private var dernierEtat = NSDictionary()
    private var vu = false, absent = 0, dialogue = false, secondes = 0
    // Relais audio : sa mise en route peut prendre 2 s, jamais sur le fil principal.
    private let son = DispatchQueue(label: "fm1.son")
    private var relais: (fm: AudioObjectID, sortie: AudioObjectID)?
    private var relaisEnRoute = false, echecs = 0, pasAvant = Date.distantPast
    private var garde = GardeSon(), recalages = 0, reparations = 0, dernierRecalage = Date.distantPast, plusLongue = 0.0
    private var guetSeul = false, cadenceVue = Date.distantPast
    var recalageEnRoute = false, repriseDue = false            // une prise attend que l'écoute soit neuve (`quandCale`)
    private var retardRelais = 0.0          // ms, mesuré au départ du relais
    private var debutsVus: UInt64 = 0
    // Écriture annoncée par la page (restauration) et témoin d'une restauration interrompue.
    private var occupation: String?
    private var ecrits: [Int] = [], echecEcriture = false, douteux = false, temoinPose = false
    private var temoin: [String: Any]?, temoinAvant: [String: Any]?
    private var fichierTemoin: URL!
    // Fermeture
    private var nettoyage = false, repondu = false, forcer = false, fermetureAuto = false, attente = false
    private var parSignal = false, signaux: [DispatchSourceSignal] = []
    private var feuille: NSAlert?

    init(capture: URL?, taille: NSSize, jumeau: Bool, requete: String) {
        self.jumeau = jumeau; self.requete = requete
        fichierCapture = capture; self.capture = capture != nil; tailleCapture = taille
        super.init()
    }

    private var synchro: Bool { !capture && reglages.object(forKey: "synchro") as? Bool ?? !dev }
    private var clavierChoisi: String { reglages.string(forKey: "clavier") ?? (dev ? "-" : "") }

    func applicationDidFinishLaunching(_ n: Notification) {
        activite = ProcessInfo.processInfo.beginActivity(
            options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical], reason: "Son du FM-1")
        // Essais : FM1_IHM et FM1_DOSSIER remplacent l'écran et le dossier des sauvegardes (développement ou capture).
        let essai = dev || capture
        let ihm = essai ? environnement["FM1_IHM"].map { URL(fileURLWithPath: $0) } : nil
        let pages = ihm ?? Bundle.main.resourceURL!.appendingPathComponent("ihm")
        if jumeau, let f = fichierCapture {          // ni CoreMIDI, ni audio, ni fichiers : la page et son jumeau
            panneau = Panneau(self, ihm: pages, horsEcran: tailleCapture)
            panneau.capturer(vers: f)
            return
        }
        fichiers = Fichiers(dossier: (essai ? environnement["FM1_DOSSIER"].map { URL(fileURLWithPath: $0) } : nil)
            ?? FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Music/FM-1/Sauvegardes"))
        fichierTemoin = fichiers.dossier.deletingLastPathComponent().appendingPathComponent("restauration-en-cours.json")
        temoin = lireTemoin()                       // resté là : la restauration n'est pas allée au bout
        midi.protection = capture ? .lectureSeule : dev && vraiFm ? .sansFlash : .aucune
        midi.clavierDirect = reglages.bool(forKey: "clavierDirect")
        midi.travailPermis = dev && environnement["FM1_TRAVAIL"] == "1"
        marche = !dev && !capture                    // chaque ouverture : le son sur le Mac
        volume(reglages.object(forKey: "volume") as? Double ?? 1)

        NSApp.mainMenu = menus()
        panneau = Panneau(self, ihm: pages,
                          horsEcran: capture ? tailleCapture : essaiSouris ? tailleSouris : nil,
                          essaiSouris: essaiSouris && !capture)
        panneau.fenetre.delegate = self
        if !dev, !capture { Pilote.ecouter { [weak self] in self?.panneau } }

        for sel in [kAudioHardwarePropertyDevices, kAudioHardwarePropertyDefaultOutputDevice] {
            var a = adresse(sel)
            AudioObjectAddPropertyListenerBlock(systeme, &a, .main) { [weak self] _, _ in
                self?.echecs = 0; self?.pasAvant = .distantPast; self?.actualiser()
            }
        }
        repeter(1.0 / 15) { [weak self] in self?.battement() }
        actualiser()
        midi.changement = { [weak self] in self?.brancherMidi() }
        midi.bpmLu = { [weak self] b in self?.afficherBpm(b) }
        midi.bpmChange = { [weak self] b in if let self, !self.synchro, b != self.bpm { self.afficherBpm(b) } }
        midi.origineLue = { [weak self] in self?.publier() }
        midi.pousse = { [weak self] cmd, o in self?.panneau.emettre("push", ["cmd": Int(cmd), "octets": o.map(Int.init)]) }
        midi.noteLue = { [weak self] source, o, heure in self?.panneau.emettre("midi", ["source": source, "octets": o.map(Int.init), "heure": heure]) }
        midi.battre = { [weak self] joue, compte, heure, bpm in
            DispatchQueue.main.async { self?.panneau.emettre("horloge", ["joue": joue, "compte": compte, "heure": heure, "bpm": bpm]) }
        }
        brancherMidi()
        if marche { demanderMicro() }
        if let f = fichierCapture { panneau.capturer(vers: f); return }

        try? FileManager.default.removeItem(at: marqueQuittee)      // rouverte : la veille reprend son rôle
        try? FileManager.default.removeItem(at: marqueMaj)          // ouverte à la main : plus rien à attendre
        // kill, extinction, installer.sh : on passe par la fermeture ordinaire (SYNC rendu, notes relâchées).
        for s in [SIGTERM, SIGINT] {
            signal(s, SIG_IGN)
            let source = DispatchSource.makeSignalSource(signal: s, queue: .main)
            source.setEventHandler { [weak self] in self?.parSignal = true; self?.quitter() }
            source.resume(); signaux.append(source)
        }
        repeter(1) { [weak self] in self?.surveiller() }
        enregistreur.changement = { [weak self] in self?.publier() }
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.willSleepNotification, object: nil, queue: .main) { [weak self] _ in
            guard let self else { return }
            if self.enregistreur.mode == .direct { self.enregistreur.terminer(avis: "Arrêté par la mise en veille du Mac.") { self.enregistreur.dire($0) } }
            else { self.enregistreur.couper("Arrêté par la mise en veille du Mac.") }
        }
        if !dev { enregistreur.reprendre() }
    }

    /// Minuteur qui tourne aussi pendant une feuille ou une fermeture retenue.
    private func repeter(_ intervalle: Double, _ fait: @escaping () -> Void) {
        RunLoop.main.add(Timer(timeInterval: intervalle, repeats: true) { _ in fait() }, forMode: .common)
    }

    // MARK: Fermeture

    private var occupee: Bool { occupation != nil || midi.ecritureEnCours }

    /// `terminate` depuis la boucle principale, jamais depuis un bloc de la file principale (il la bloquerait).
    private func quitter() {
        RunLoop.main.perform(inModes: [.common]) { NSApp.terminate(nil) }
        CFRunLoopWakeUp(CFRunLoopGetMain())
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ a: NSApplication) -> Bool { true }
    func windowShouldClose(_ f: NSWindow) -> Bool { NSApp.terminate(nil); return false }
    func applicationDidResignActive(_ n: Notification) { if !jumeau { midi.relacherEcran() } }

    func applicationShouldTerminate(_ a: NSApplication) -> NSApplication.TerminateReply {
        if capture { return .terminateNow }
        if nettoyage { return .terminateLater }
        if occupee && !forcer {
            if parSignal { attendreFin(60) } else { demander() }
            return .terminateCancel
        }
        // En plein « piste par piste », la page remet d'abord les Mute et finit les pistes déjà prises.
        if enregistreur.mode == .serie && !forcer {
            attendreWav()
            return .terminateCancel
        }
        nettoyage = true
        if !parSignal && !fermetureAuto && midi.present { noterQuittee() }
        midi.abandonner()
        midi.relacher()
        if joue { midi.transport(false); joue = false }
        midi.horloge(false)
        let fin = { [weak self] in
            RunLoop.main.perform(inModes: [.common]) {
                guard let self, !self.repondu else { return }
                self.repondu = true
                NSApp.reply(toApplicationShouldTerminate: true)
            }
            CFRunLoopWakeUp(CFRunLoopGetMain())
        }
        // Sans réponse de la machine, on sort quand même : l'origine de SYNC reste notée pour la prochaine fois.
        midi.suivre(false) { _ in fin() }
        DispatchQueue.global().asyncAfter(deadline: .now() + 4) { fin() }
        return .terminateLater
    }

    private func attendreWav() {
        guard !wavAttendu else { return }
        wavAttendu = true
        enregistreur.couper("L’appli s’est fermée.")
        let limite = Date().addingTimeInterval(20)
        func voir() {
            if !enregistreur.occupe || Date() > limite { forcer = true; quitter(); return }
            RunLoop.main.add(Timer(timeInterval: 0.25, repeats: false) { _ in voir() }, forMode: .common)
        }
        voir()
    }

    func applicationWillTerminate(_ n: Notification) {
        if !capture { enregistreur.clore() }
        fichiers.file.sync {}
        son.sync { moteur.arreter() }
    }

    private func demander() {
        guard feuille == nil, !attente else { return }
        let a = NSAlert()
        a.messageText = occupation ?? "Une écriture dans le FM-1 est en cours."
        a.informativeText = "Quitter maintenant la laisserait à moitié faite."
        for t in ["Quitter quand c'est fini", "Rester dans KarMAC - FM1", "Quitter maintenant"] { a.addButton(withTitle: t) }
        feuille = a
        panneau.fenetre.deminiaturize(nil)
        a.beginSheetModal(for: panneau.fenetre) { [weak self] r in
            guard let self else { return }
            self.feuille = nil
            if r == .alertFirstButtonReturn { self.attendreFin(120) }
            if r == .alertThirdButtonReturn { self.forcer = true; self.quitter() }
        }
    }
    /// Quitte dès que l'écriture est finie, ou au bout du plafond.
    private func attendreFin(_ plafond: Double) {
        guard !attente else { return }
        attente = true
        let limite = Date().addingTimeInterval(plafond)
        func voir() {
            if !occupee || Date() > limite { forcer = true; quitter(); return }
            RunLoop.main.add(Timer(timeInterval: 0.25, repeats: false) { _ in voir() }, forMode: .common)
        }
        voir()
    }

    /// Sans marque « quittée » : la veille rouvre quand la mise à jour est passée.
    func quitterPourMettreAJour() {
        fermetureAuto = true
        lancerVeille(["-k"])
        quitter()
    }

    private func noterQuittee() {
        let instant = clock_gettime_nsec_np(CLOCK_UPTIME_RAW) / 1_000_000_000
        try? "\(instant)".write(to: marqueQuittee, atomically: true, encoding: .utf8)
        // La veille reste là tant que le FM-1 est branché, pour voir quand il est vraiment débranché.
        lancerVeille([])
    }

    private func lancerVeille(_ options: [String]) {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/launchctl")
        p.arguments = ["kickstart"] + options + ["gui/\(getuid())/\(Bundle.main.bundleIdentifier ?? uidFm1).veille"]
        p.standardError = FileHandle.nullDevice
        try? p.run()
    }

    /// Branchement à chaud : le FM-1 parti depuis plus de 6 s, l'appli se ferme (un redémarrage ou un passage
    /// en STEMS est plus court). Pas pendant un panneau de fichier, une écriture, ni après une restauration interrompue.
    private func surveiller() {
        secondes += 1
        chercherVersion()
        // Essai du paquet de développement : « débranche » au bout de n secondes.
        let coupe = dev && environnement["FM1_ESSAI_DEBRANCHE"].flatMap(Int.init).map { secondes > $0 } == true
        if (midi.present || fmAudio) && !coupe { vu = true; absent = 0; return }
        absent += 1
        if vu && absent > 6 && !dialogue && !occupee && !enregistreur.occupe && temoin == nil && !nettoyage {
            if dev { print("FM-1 absent depuis \(absent) s : fermeture") ; fflush(stdout) }
            fermetureAuto = true
            NSApp.terminate(nil)
        }
    }

    // MARK: Écriture annoncée et témoin

    private func lireTemoin() -> [String: Any]? {
        (try? Data(contentsOf: fichierTemoin)).flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] }
    }
    private func ecrireTemoin(_ t: [String: Any]?) {
        if capture { return }
        guard let t, let d = try? JSONSerialization.data(withJSONObject: t, options: [.prettyPrinted, .sortedKeys]) else {
            try? FileManager.default.removeItem(at: fichierTemoin); return
        }
        try? FileManager.default.createDirectory(at: fichierTemoin.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? d.write(to: fichierTemoin, options: .atomic)
    }
    private func temoinCourant(_ etat: String) -> [String: Any] {
        ["texte": occupation ?? "Restauration", "date": ISO8601DateFormatter().string(from: Date()), "ecrits": ecrits, "etat": etat]
    }

    /// Avant qu'une trame de restauration (BK_PUT) parte : le témoin est posé.
    func avantEcriture(_ cmd: UInt8) {
        guard cmd == 36, occupation != nil, !temoinPose, midi.protection == .aucune, midi.present else { return }
        temoinPose = true; temoinAvant = temoin
        ecrireTemoin(temoinCourant("en cours"))
    }
    /// Réponse (ou silence) à une trame de restauration : op, id, rc.
    func apresEcriture(_ cmd: UInt8, _ a: [UInt8], _ reponse: [UInt8]?) {
        guard cmd == 36, temoinPose, let op = a.first else { return }
        let ok = reponse.map { $0.count > 2 && $0[2] == 0 } ?? false
        if ok && op == 2 && a.count > 1 { ecrits.append(Int(a[1])); ecrireTemoin(temoinCourant("en cours")) }
        if !ok && op != 3 { echecEcriture = true }
        if reponse == nil && op == 2 { douteux = true }         // validé ou pas : on ne sait pas
    }

    private func occuper(_ oui: Bool, _ texte: String?, reussi: Bool) {
        if oui {
            occupation = texte.flatMap { $0.isEmpty ? nil : String($0.prefix(200)) } ?? "Écriture dans le FM-1 en cours."
            ecrits = []; echecEcriture = false; douteux = false; temoinPose = false
            return
        }
        guard occupation != nil else { return }
        if temoinPose {
            if douteux || (!ecrits.isEmpty && (echecEcriture || !reussi || !midi.present)) {
                temoin = temoinCourant("interrompue")
            } else if ecrits.isEmpty && (echecEcriture || !reussi) {
                temoin = temoinAvant                            // rien n'a été écrit cette fois
            } else {
                temoin = nil
            }
            ecrireTemoin(temoin)
        }
        occupation = nil; temoinPose = false
        if let feuille { panneau.fenetre.endSheet(feuille.window, returnCode: .alertFirstButtonReturn) }
        actualiser()
    }

    /// La page est morte : plus rien n'est tenu, et ce qu'elle écrivait est interrompu.
    func pageMorte() {
        guard !jumeau else { return }            // en capture sur le jumeau, le FM-1 n'est jamais ouvert
        midi.relacher()
        occuper(false, nil, reussi: false)
    }

    func actualiser() {
        let tous = appareils()
        let defaut = lire(systeme, kAudioHardwarePropertyDefaultOutputDevice, AudioObjectID(0))
        sorties = tous.filter(sortiePossible)
        let voulue = reglages.string(forKey: "sortie") ?? ""
        sortieMac = sorties.first { $0.id == defaut }
            // KARMA 3.2 est aussi une sortie : si macOS bascule dessus, on garde la dernière vraie sortie.
            ?? sorties.first { $0.uid == reglages.string(forKey: "derniereSortie") }
            ?? sorties.first { lire($0.id, kAudioDevicePropertyTransportType, UInt32(0)) == kAudioDeviceTransportTypeBuiltIn }
        if let sortieMac, !capture { reglages.set(sortieMac.uid, forKey: "derniereSortie") }
        let sortie = sorties.first { $0.uid == voulue } ?? sortieMac
        let fm = tous.first(where: estFM1)
        fmAudio = fm != nil && vraiFm
        fmEntrees = fmAudio ? fm!.entrees : 0

        if marche, autorise, let fm, let sortie {
            if (relais?.fm != fm.id || relais?.sortie != sortie.id) && !relaisEnRoute && Date() >= pasAvant {
                lancerRelais(fm, sortie)
            }
        } else {
            erreur = nil; echecs = 0; pasAvant = .distantPast
            if relais != nil { couperRelais() }
        }

        if temoin != nil && !midi.present { message = "Restauration interrompue : rebranche le FM-1 et relance-la." }
        else if dev || capture { message = "Essai : pas de relais audio." }
        else if !marche { message = "Le son reste sur le FM-1 (casque ou sortie). Son volume : le bouton MASTER." }
        else if micro == "refuse" { message = "Autorise \(Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "KarMAC - FM1") dans Confidentialité > Micro, puis rouvre l'appli." }
        else if fm == nil { message = "Branche le FM-1 en USB, le son partira tout seul." }
        else if !autorise { message = "Clique sur Autoriser dans la demande de micro." }
        else if let erreur { message = erreur }
        else if let sortie { message = "Le FM-1 sort sur \(sortie.nom)." }
        else { message = "Aucune sortie son trouvée." }
        publier()
    }

    private func lancerRelais(_ fm: Appareil, _ sortie: Appareil) {
        relaisEnRoute = true; relais = nil
        son.async { [moteur] in
            var panne: String?
            do { try moteur.demarrer(fm, sortie) } catch { panne = (error as? Panne)?.message ?? "\(error)" }
            let retard = panne == nil ? (moteur.retardMs() * 10).rounded() / 10 : 0
            DispatchQueue.main.async { [self] in
                relaisEnRoute = false; erreur = panne
                if let _ = panne {
                    echecs += 1
                    pasAvant = Date().addingTimeInterval([3, 10, 30][min(echecs, 3) - 1])
                } else {
                    retardRelais = retard.isFinite ? retard : 0
                    relais = (fm.id, sortie.id); echecs = 0; pasAvant = .distantPast
                    derniersTours = 0; muetDepuis = Date()
                }
                actualiser()
            }
        }
    }
    /// Seulement quand le son doit passer par le Mac : au casque sur le FM-1, l'appli n'a pas besoin du micro.
    private func demanderMicro() {
        AVCaptureDevice.requestAccess(for: .audio) { ok in
            DispatchQueue.main.async { self.autorise = ok; self.actualiser() }
        }
    }
    private func couperRelais() {
        relais = nil
        son.async { [moteur] in moteur.arreter() }
    }

    private var micro: String {
        if dev || capture { return "ok" }
        if [.denied, .restricted].contains(AVCaptureDevice.authorizationStatus(for: .audio)) { return "refuse" }
        return autorise ? "ok" : "attente"
    }

    func etat() -> [String: Any] {
        ["connecte": midi.present,
         "relais": ["marche": marche, "message": message, "sortie": reglages.string(forKey: "sortie") ?? "",
                    "sortieMac": sortieMac?.nom ?? "", "sorties": sorties.map { ["uid": $0.uid, "nom": $0.nom] },
                    "volume": Double(moteur.partage.pointee.gain), "niveau": niveau, "micro": micro, "sature": sature,
                    "retard": relais != nil && marche ? retardRelais : 0, "recalages": recalages, "reparations": reparations, "trous": moteur.trous,
                    "coupure": plusLongue] as [String: Any],
         "clavier": ["choisi": clavierChoisi, "auto": clavierAuto ?? NSNull(), "liste": claviers,
                     "branche": midi.nomClavier.isEmpty ? NSNull() : midi.nomClavier as Any, "direct": midi.clavierDirect] as [String: Any],
         "tempo": ["possible": fmMidi, "synchro": synchro, "bpm": bpm, "joue": joue,
                   "syncOrigine": midi.syncOrigine ?? NSNull() as Any] as [String: Any],
         "temoin": temoin ?? NSNull() as Any,
         "maj": versionKarma(),
         "wav": etatWav(),
         "infobulles": reglages.object(forKey: "infobulles") as? Bool ?? true]
    }

    func publier() {
        guard panneau != nil else { return }
        let e = etat()
        if !dernierEtat.isEqual(to: e) { dernierEtat = e as NSDictionary; panneau.emettre("etat", e) }
    }

    func battement() {
        // Quinze fois par seconde : la page a le début de son en moins de 100 ms.
        let debuts = moteur.partage.pointee.debuts
        if debuts != debutsVus {
            debutsVus = debuts
            let age = Double(AudioConvertHostTimeToNanos(AudioGetCurrentHostTime())) - Double(AudioConvertHostTimeToNanos(moteur.partage.pointee.debutHeure))
            if relais != nil { panneau.emettre("son", ["quand": Date().timeIntervalSince1970 * 1000 - age / 1e6]) }
        }
        let c = moteur.partage.pointee.crete; moteur.partage.pointee.crete = 0
        niveau = relais != nil && c > 0 ? (max(0, min(1, 1 + 20 * Double(log10(c)) / 60)) * 100).rounded() / 100 : 0
        enregistreur.surveiller()
        // « fm1 » : le FM-1 arrive déjà à fond ; « ecoute » : c'est l'Écoute qui fait écrêter. Tenu une seconde.
        let s = moteur.partage.pointee.creteSortie; moteur.partage.pointee.creteSortie = 0
        let aFond = c / (moteur.partage.pointee.canauxEntree >= 6 ? 4 : 1) >= 0.99       // les STEMS sont remontés de 4
        if relais != nil && (aFond || s > 1) { sature = aFond ? "fm1" : "ecoute"; satureJusqua = Date().addingTimeInterval(1) }
        else if relais == nil || Date() >= satureJusqua { sature = "" }
        surveillerSon()
        publier()
        guard marche, autorise, !relaisEnRoute else { return }
        if relais == nil {                       // échec précédent : nouvel essai, de plus en plus espacé
            if erreur != nil && Date() >= pasAvant { actualiser() }
            return
        }
        // Fil audio figé (sortie de veille, prise débranchée une seconde) : on repart.
        let t = moteur.partage.pointee.tours
        if t != derniersTours { derniersTours = t; muetDepuis = Date() }
        else if Date().timeIntervalSince(muetDepuis) > 3 {
            muetDepuis = Date(); couperRelais(); actualiser()
        }
    }

    /// macOS rend du son périmé : l'écoute reprend à neuf, toute seule.
    private func surveillerSon() {
        guard !dev, !capture, !relaisEnRoute, !recalageEnRoute else { return }
        // Le son reste sur le FM-1, mais une prise l'écoute : elle a son guet.
        let seul = relais == nil && enregistreur.capture != nil
        if seul != guetSeul {
            guetSeul = seul
            let fm = seul ? appareils().first(where: estFM1) : nil
            son.async { [moteur] in moteur.guetter(fm) }
        }
        if repriseDue, !passageEnCours { repriseDue = false; apresCoupure() }     // sans écoute, rien à reprendre
        guard relais != nil || seul else { return }
        guard !recalageEnRoute else { return }
        if -cadenceVue.timeIntervalSinceNow > 1 {
            cadenceVue = Date()
            let fm = relais == nil ? appareils().first(where: estFM1) : nil
            son.async { [moteur] in moteur.tenirCadence(fm) }
        }
        guard let fort = garde.juger(moteur.trous, Date().timeIntervalSinceReferenceDate) else { return }
        NSLog("son : trous rendus par macOS, écoute reprise%@", fort ? " par 48 kHz" : "")
        reparations += 1
        // « Piste par piste » : chaque passage est calé à l'heure près, une pause le fausserait.
        if passageEnCours { enregistreur.couper("Le son du FM-1 s’est coupé un instant pendant un passage. Recommence l’enregistrement.") }
        recaler(fort: fort, reparation: true)
    }
    private var passageEnCours: Bool { enregistreur.mode == .serie && enregistreur.capture != nil }

    /// Le FM-1 a coupé son USB (sa sauvegarde automatique, dans un silence) : écoute neuve avant la prochaine note.
    private func apresCoupure() {
        guard !dev, !capture, !relaisEnRoute, !recalageEnRoute, relais != nil || enregistreur.capture != nil else { return }
        // La reprise fait elle-même manquer des paquets : ne pas tourner en rond.
        guard Date().timeIntervalSince(dernierRecalage) > 2 else { return }
        if passageEnCours { repriseDue = true; return }      // la traîne d'un passage : après lui
        if environnement["FM1_SANS_REPRISE"] == "1" { return }  // essai du guet seul
        if niveau > 0 { return }                             // une note joue déjà : le guet reprendra, seulement s'il y a des trous
        recaler(fort: false)
    }
    private func recaler(fort: Bool, reparation: Bool = false) {
        recalageEnRoute = true; recalages += 1
        let prise = enregistreur.capture, fm = appareils().first(where: estFM1)
        son.async { [moteur] in
            let ms = moteur.recaler(fm, prise: prise, fort: fort)
            DispatchQueue.main.async { [self] in
                recalageEnRoute = false; dernierRecalage = Date(); plusLongue = max(plusLongue, ms.rounded())
                let t = Date().timeIntervalSinceReferenceDate
                if reparation {
                    garde.repris(moteur.trous, t)
                    enregistreur.signaler("Le son du FM-1 s’est coupé un instant pendant la prise : il y a un court silence.")
                } else { garde.neuf(moteur.trous, t) }
            }
        }
    }

    // MARK: Clavier et tempo

    func brancherMidi() {
        let choisi = clavierChoisi
        claviers = Midi.claviers(); clavierAuto = Midi.automatique()
        fmMidi = midi.brancher(clavier: capture || choisi == "-" ? nil : choisi.isEmpty ? clavierAuto : choisi, fmNom: nomFm)
        appliquerTempo()
    }
    func appliquerTempo() {
        if nettoyage { return }          // en train de quitter : ne pas reposer ce qu'on rend
        let oui = synchro && fmMidi
        if !oui { joue = false }
        // Synchro éteinte : le MiniLab garde l'horloge, au tempo du FM-1 (en Ext, son arpégiateur se tait sans elle).
        midi.horloge(oui || (!dev && !capture && midi.clavierSuitSeul), clavierSeul: !oui)
        if fmMidi && !capture { midi.suivre(oui) }
        publier()
    }
    func afficherBpm(_ b: Int) { bpm = b; midi.tempo(Double(b)); publier() }

    private func volume(_ v: Double) { moteur.partage.pointee.gain = Float(max(0, min(2, v))) }

    // MARK: Les appels du pont (pont.appeler)

    func appeler(_ nom: String, _ a: [String: Any], _ fin: @escaping (Any?, String?) -> Void) {
        func oui() { publier(); fin([:], nil) }
        if capture && (nom == "note" || nom == "occupe" || nom.hasPrefix("wav.") && nom != "wav.prises" || nom.hasPrefix("tempo.") || nom.hasPrefix("temoin.") || nom.hasPrefix("clavier.")) {
            fin(nil, "refusé pendant une capture"); return
        }
        if nom.hasPrefix("essai.") {
            guard essaiSouris && !capture else { fin(nil, "appel inconnu : \(nom)"); return }
            panneau.essai(nom, a, fin); return
        }
        do {
            switch nom {
            case "relais.basculer":
                marche = a["marche"] as? Bool ?? !marche
                if dev || capture { marche = false } else if marche && !autorise { demanderMicro() }
                actualiser(); oui()
            case "relais.reprendre": apresCoupure(); oui()          // le FM-1 a coupé son USB un instant, dans un silence
            case "relais.sortie": reglages.set(a["uid"] as? String ?? "", forKey: "sortie"); actualiser(); oui()
            case "relais.volume":
                guard let v = a["volume"] as? Double, v.isFinite else { throw Panne(message: "volume manquant") }
                volume(v); reglages.set(Double(moteur.partage.pointee.gain), forKey: "volume"); oui()
            case "infobulles.reglages":
                guard let o = a["oui"] as? Bool else { throw Panne(message: "infobulles : oui manquant") }
                reglages.set(o, forKey: "infobulles"); oui()
            case "micro.reglages":
                NSWorkspace.shared.open(URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone")!); oui()
            case "clavier.choisir": reglages.set(a["nom"] as? String ?? "", forKey: "clavier"); brancherMidi(); oui()
            case "clavier.direct":
                midi.clavierDirect = a["oui"] as? Bool ?? false
                reglages.set(midi.clavierDirect, forKey: "clavierDirect"); publier(); oui()
            case "tempo.synchro":
                guard let s = a["synchro"] as? Bool else { throw Panne(message: "synchro manquante") }
                reglages.set(s, forKey: "synchro"); if joue { midi.transport(false); joue = false }; appliquerTempo(); oui()
            case "tempo.reposer":                      // après une restauration des réglages de la machine
                guard fmMidi else { throw Panne(message: "FM-1 non branché") }
                midi.suivre(synchro, reposer: true) { ok in
                    DispatchQueue.main.async {
                        self.publier()
                        if ok { fin([:], nil) } else { fin(nil, "Réglages restaurés, mais SYNC n’a pas pu être reposé sur le FM-1 : vérifie-le sur la machine.") }
                    }
                }
            case "occupe":
                guard let o = a["oui"] as? Bool else { throw Panne(message: "occupe : oui manquant") }
                occuper(o, a["texte"] as? String, reussi: a["ok"] as? Bool ?? true); oui()
            case "temoin.effacer": temoin = nil; ecrireTemoin(nil); actualiser(); oui()
            case "maj.partir":
                if capture || essaiSouris { throw Panne(message: "refusé pendant un essai") }
                if joue { throw Panne(message: "La séquence joue. Arrête-la, puis recommence.") }
                if occupee || temoin != nil { throw Panne(message: "Une écriture dans le FM-1 n’est pas finie.") }
                partirMettreAJour(avant: a["avant"] as? String ?? "", fin)
            case "maj.notes": notesKarma(); oui()
            case "maj.vu": versionAnnoncee(); oui()
            case "tempo.bpm":
                guard let b = a["bpm"] as? Double, b.isFinite else { throw Panne(message: "bpm manquant") }
                afficherBpm(Int(max(40, min(240, b.rounded())))); oui()
            case "tempo.lecture":
                guard synchro && fmMidi else { throw Panne(message: "Lecture : coche Synchro, FM-1 branché") }
                joue = a["joue"] as? Bool ?? !joue; midi.transport(joue); oui()
            case "note":
                guard let c = a["canal"] as? Int, let n = a["note"] as? Int, let v = a["velocite"] as? Int,
                      (0...15).contains(c), (0...127).contains(n), (0...127).contains(v)
                else { throw Panne(message: "note : canal 0 à 15, note et vélocité 0 à 127") }
                midi.noteEcran(canal: UInt8(c), note: UInt8(n), velocite: UInt8(v)); oui()
            // Les fichiers se lisent et s'écrivent hors du fil principal.
            case "fichiers.lister": fichiers.enArrierePlan(fin) { [fichiers] in try fichiers!.lister() }
            case "fichiers.lire": fichiers.enArrierePlan(fin) { [fichiers] in try fichiers!.lire(a) }
            case "fichiers.ecrire": fichiers.enArrierePlan(fin) { [fichiers] in try fichiers!.ecrire(a) }
            case "fichiers.renommer": fichiers.enArrierePlan(fin) { [fichiers] in try fichiers!.renommer(a) }
            case "fichiers.corbeille": fichiers.enArrierePlan(fin) { [fichiers] in try fichiers!.corbeille(a) }
            case "fichiers.montrer": fin(try fichiers.montrer(a), nil)
            case "fichiers.exporter", "fichiers.importer":
                if capture { throw Panne(message: "refusé pendant une capture") }
                if dialogue { throw Panne(message: "un panneau de fichier est déjà ouvert") }
                let rendre: (Any?, String?) -> Void = { [weak self] r, e in self?.dialogue = false; fin(r, e) }
                dialogue = true
                if nom == "fichiers.importer" { fichiers.importer(panneau.fenetre, rendre) }
                else { do { try fichiers.exporter(a, panneau.fenetre, rendre) } catch { dialogue = false; throw error } }
            default:
                if nom.hasPrefix("wav.") { try appelerWav(nom, a, fin) } else { throw Panne(message: "appel inconnu : \(nom)") }
            }
        } catch { fin(nil, (error as? Panne)?.message ?? (error as? PanneWav)?.message ?? error.localizedDescription) }
    }
}

// MARK: - Icône (dessinée à la compilation)

func icone(_ dossier: String) {
    for (cote, noms) in [(16, ["16x16"]), (32, ["16x16@2x", "32x32"]), (64, ["32x32@2x"]), (128, ["128x128"]),
                         (256, ["128x128@2x", "256x256"]), (512, ["256x256@2x", "512x512"]), (1024, ["512x512@2x"])] {
        let r = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: cote, pixelsHigh: cote, bitsPerSample: 8, samplesPerPixel: 4,
                                 hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: r)
        let u = CGFloat(cote) / 1024
        let cadre = NSBezierPath(roundedRect: NSRect(x: 100 * u, y: 100 * u, width: 824 * u, height: 824 * u), xRadius: 185 * u, yRadius: 185 * u)
        NSColor(red: 0.09, green: 0.10, blue: 0.14, alpha: 1).setFill(); cadre.fill()
        let onde = NSBezierPath(); onde.lineWidth = 34 * u; onde.lineCapStyle = .round; onde.lineJoinStyle = .round
        for i in 0...300 {
            let t = CGFloat(i) / 300, x = 190 + 644 * t
            let y = 610 + 135 * sin(2 * .pi * 2 * t + 2.2 * sin(2 * .pi * 4 * t)) * sin(.pi * t)
            let q = NSPoint(x: x * u, y: y * u)
            i == 0 ? onde.move(to: q) : onde.line(to: q)
        }
        NSColor(red: 1, green: 0.55, blue: 0.2, alpha: 1).setStroke(); onde.stroke()
        let t = NSAttributedString(string: "FM-1", attributes: [.font: NSFont.systemFont(ofSize: 210 * u, weight: .heavy), .foregroundColor: NSColor.white])
        t.draw(at: NSPoint(x: (1024 * u - t.size().width) / 2, y: 190 * u))
        NSGraphicsContext.restoreGraphicsState()
        for n in noms { try! r.representation(using: .png, properties: [:])!.write(to: URL(fileURLWithPath: "\(dossier)/icon_\(n).png")) }
    }
}

// MARK: - Télécommande

/// `FM-1 --pilote <etat|lecture|arret|random|annuler|prise|finprise|pistes> [piste]` parle à l'appli ouverte par notification entre programmes :
/// rien à l'écran, et le port MIDI reste à elle seule. Les ordres permis sont dans ihm/pilote.js.
enum Pilote {
    static let demande = Notification.Name(uidFm1 + ".pilote"), reponse = Notification.Name(uidFm1 + ".pilote.reponse")

    @MainActor static func ecouter(_ panneau: @escaping @MainActor () -> Panneau?) {
        let c = DistributedNotificationCenter.default()
        _ = c.addObserver(forName: demande, object: nil, queue: .main) { n in
            let m = (n.object as? String ?? "").split(separator: "|", omittingEmptySubsequences: false).map(String.init)
            guard m.count == 3 else { return }
            MainActor.assumeIsolated {
                panneau()?.piloter(m[1], Int(m[2]) ?? 0) { r in
                    c.postNotificationName(reponse, object: m[0] + "|" + r, userInfo: nil, deliverImmediately: true)
                }
            }
        }
    }

    static func commander(_ ordre: String, _ piste: String) -> Int32 {
        guard !NSRunningApplication.runningApplications(withBundleIdentifier: uidFm1).isEmpty else { print("KarMAC n'est pas ouverte"); return 2 }
        let c = DistributedNotificationCenter.default(), id = UUID().uuidString
        var recu: String?
        let o = c.addObserver(forName: reponse, object: nil, queue: .main) { n in
            if let t = n.object as? String, t.hasPrefix(id + "|") { recu = String(t.dropFirst(id.count + 1)) }
        }
        defer { c.removeObserver(o) }
        c.postNotificationName(demande, object: "\(id)|\(ordre)|\(piste)", userInfo: nil, deliverImmediately: true)
        let fin = Date().addingTimeInterval(15)
        while recu == nil, Date() < fin { RunLoop.main.run(until: Date().addingTimeInterval(0.02)) }
        print(recu ?? "pas de réponse en 15 s")
        return recu.map { $0.hasPrefix("erreur") ? 1 : 0 } ?? 1
    }
}

// MARK: - Départ

let args = CommandLine.arguments
if args.count > 2, args[1] == "--icone" { icone(args[2]); exit(0) }
if args.count > 2, args[1] == "--pilote" { exit(Pilote.commander(args[2], args.count > 3 ? args[3] : "")) }
if args.count > 1, args[1] == "--essai-midi" { exit(essaiMidi()) }
if args.count > 1, args[1] == "--essai-file" { exit(essaiFile()) }
if args.count > 1, args[1] == "--essai-sync" { exit(essaiSync()) }
if args.count > 1, args[1] == "--faux-fm" { exit(fauxFm()) }
if args.count > 1, args[1] == "--essai-tempo" || args[1] == "--essai-pont" {    // vraie machine
    guard prendrePort(attendre: 10) else { print("FM-1 pris par l'appli ou un autre essai : la quitter d'abord"); exit(2) }
    exit(args[1] == "--essai-tempo" ? essaiTempo() : essaiPont())
}
if args.count > 3, args[1] == "--essai-wav" {   // --essai-wav <secondes> <dossier>
    exit(essaiWav(Double(args[2]) ?? 5, URL(fileURLWithPath: args[3])))
}
if args.count > 2, args[1] == "--essai" {   // --essai <secondes> [gain] [nom de sortie]
    let m = Moteur(), tous = appareils()
    let defaut = lire(systeme, kAudioHardwarePropertyDefaultOutputDevice, AudioObjectID(0))
    guard let fm = tous.first(where: estFM1) else { print("FM-1 introuvable"); exit(2) }
    guard let s = args.count > 4 ? tous.first(where: { $0.nom == args[4] && sortiePossible($0) }) : tous.first(where: { $0.id == defaut && sortiePossible($0) })
    else { print("sortie introuvable"); exit(2) }
    m.partage.pointee.gain = args.count > 3 ? Float(args[3]) ?? 1 : 1
    do { try m.demarrer(fm, s) } catch { print((error as? Panne)?.message ?? "\(error)"); exit(1) }
    let retard = m.retardMs()
    RunLoop.main.run(until: Date().addingTimeInterval(Double(args[2]) ?? 3))
    let p = m.partage.pointee
    m.arreter()
    print("\(fm.nom) -> \(s.nom) | tours \(p.tours) | crête entrée \(p.crete) | crête sortie \(p.creteSortie) | surcharges \(p.surcharges) | retard ~\(String(format: "%.1f", retard)) ms")
    exit(p.tours > 0 ? 0 : 1)
}

// --capture <fichier.png> [largeur hauteur] [--jumeau] [--piste 1..4] [--vue sequenceur] [--scenario casque…] [--bulle <module ou portee:id>] [--ouvrir tonalite|sauvegardes] [--survol <css>] : le panneau
// hors écran, en lecture seule ; --jumeau : sur le jumeau, le FM-1 n'est jamais ouvert.
var fichierCapture: URL?, tailleCapture = NSSize(width: 1440, height: 900)
let jumeauCapture = args.contains("--jumeau")
var parametres: [URLQueryItem] = jumeauCapture ? [URLQueryItem(name: "jumeau", value: "")] : []
for nom in ["bulle", "piste", "scenario", "vue", "ouvrir"] {
    if let i = args.firstIndex(of: "--\(nom)"), args.count > i + 1 { parametres.append(URLQueryItem(name: nom, value: args[i + 1])) }
}
var composants = URLComponents(); composants.queryItems = parametres
let requeteCapture = parametres.isEmpty ? "" : "?" + (composants.percentEncodedQuery ?? "")
if args.count > 2, args[1] == "--capture" {
    fichierCapture = URL(fileURLWithPath: args[2])
    if args.count > 4, let l = Int(args[3]), let h = Int(args[4]), (200...8000).contains(l), (200...8000).contains(h) {
        tailleCapture = NSSize(width: l, height: h)
    }
} else if NSRunningApplication.runningApplications(withBundleIdentifier: Bundle.main.bundleIdentifier ?? uidFm1)
            .contains(where: { $0.processIdentifier != getpid() }) {
    exit(0)      // un seul exemplaire
}
// Le port MIDI : une capture attend son tour, le développement cède la place à l'appli, et la fait passer.
if vraiFm && !(fichierCapture != nil && jumeauCapture) {
    if fichierCapture != nil || paquetDev {
        if (paquetDev && fichierCapture == nil && !NSRunningApplication.runningApplications(withBundleIdentifier: uidFm1).isEmpty)
            || !prendrePort(attendre: fichierCapture != nil ? 30 : 0) {
            fputs("FM-1 pris par l'appli ou un autre essai.\n", stderr); exit(1)
        }
    } else if !prendrePort(attendre: 0) {
        NSRunningApplication.runningApplications(withBundleIdentifier: uidFm1 + ".dev").forEach { _ = $0.terminate() }
        _ = prendrePort(attendre: 8)             // une capture ou un essai qui finit ; on s'ouvre de toute façon
    }
}

let appli = Appli(capture: fichierCapture, taille: tailleCapture, jumeau: fichierCapture != nil && jumeauCapture,
                  requete: fichierCapture == nil ? "" : requeteCapture)
NSApplication.shared.delegate = appli
NSApplication.shared.setActivationPolicy(fichierCapture == nil && !essaiSouris ? .regular : .accessory)
NSApplication.shared.run()
