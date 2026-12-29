// L'écoute du FM-1 par le Mac : lue un peu plus tard que macOS ne le ferait. C'est ce retard qui supprime le crépitement.
import CoreAudio
import Foundation
import Synchronization

/// Saturé, le FM-1 livre moins de son que son horloge ne l'annonce (237 échantillons de moins pour un demi-tampon perdu), et
/// il se tait 12 ms quand KARMA sauvegarde. macOS lit pourtant à l'heure prévue, avec 68 échantillons de marge : il lit ce
/// qui n'est pas encore arrivé, et rend à la place le son d'il y a 250 ms (sa mémoire tournante). Des centaines de trous par
/// seconde, par rafales d'une demi-seconde. Ici, la lecture attend. Mesuré en jouant, onze secondes par essai : 594 trous
/// sans attendre, 249 à 2,5 ms, 58 à 5 ms, 12 à 7,5 ms, 0 à 10 ms.
///
/// macOS ne laisse régler cette attente (`latency-in`) que sur l'appareil qui donne l'horloge d'un appareil réuni : le FM-1
/// est donc seul dans le sien. Et il n'y en a qu'un pour toute l'appli : le son qu'on entend et l'enregistrement y ont chacun
/// leur fil. Deux appareils qui lisent le FM-1 en même temps se gênent, même en lisant tard : en jouant, 21 secondes, 0 trou
/// chez l'un et 8 chez l'autre.
final class Ecoute {
    // Trames : 16 ms à 44,1 kHz. `open -g --env FM1_ATTENTE=0` : l'ancien défaut, pour vérifier que le compteur le voit.
    static let attente = ProcessInfo.processInfo.environment["FM1_ATTENTE"].flatMap(Int.init) ?? 720
    static let bloc: UInt32 = 64

    /// L'appareil réuni, gardé tant que quelqu'un l'écoute.
    private final class Oreille {
        static let verrou = NSLock()
        static weak var courante: Oreille?
        static var numero = 0
        let fm: AudioObjectID
        private(set) var id = AudioObjectID(0)

        /// À appeler sous le verrou.
        init(_ fm: Appareil) throws {
            self.fm = fm.id
            Moteur.poser44100(fm.id)                    // un échec n'empêche pas l'écoute
            Oreille.numero += 1
            let d: [String: Any] = [
                kAudioAggregateDeviceNameKey: "Écoute FM-1",
                kAudioAggregateDeviceUIDKey: "\(uidAgregat).\(getpid()).\(Oreille.numero)",
                kAudioAggregateDeviceIsPrivateKey: 1,
                kAudioAggregateDeviceMainSubDeviceKey: fm.uid,
                kAudioAggregateDeviceSubDeviceListKey: [[kAudioSubDeviceUIDKey: fm.uid, kAudioSubDeviceExtraInputLatencyKey: Ecoute.attente] as [String: Any]],
            ]
            let s = AudioHardwareCreateAggregateDevice(d as CFDictionary, &id)
            guard s == noErr else { id = 0; throw Panne(message: "Échec : écoute du FM-1 (code \(s)).") }
            let fin = Date().addingTimeInterval(2)
            while canaux(id, kAudioDevicePropertyScopeInput) < fm.entrees {
                if Date() > fin { throw Panne(message: "Le Mac n'arrive pas à écouter le FM-1.") }
                usleep(10_000)
            }
            Moteur.poser44100(fm.id)                    // la création peut avoir changé la cadence
            var a = adresse(kAudioDevicePropertyBufferFrameSize), n = Ecoute.bloc
            AudioObjectSetPropertyData(id, &a, 0, nil, 4, &n)
            if lire(id, kAudioDevicePropertySafetyOffset, UInt32(0), kAudioDevicePropertyScopeInput) < UInt32(Ecoute.attente) {
                NSLog("son : macOS n'a pas pris l'attente de lecture")
            }
        }
        deinit { if id != 0 { AudioHardwareDestroyAggregateDevice(id) } }

        static func prendre(_ fm: Appareil) throws -> Oreille {
            verrou.lock(); defer { verrou.unlock() }
            if let o = courante, o.fm == fm.id, canaux(o.id, kAudioDevicePropertyScopeInput) == fm.entrees,
               lire(o.id, kAudioDevicePropertyDeviceIsAlive, UInt32(0)) != 0 { return o }
            let o = try Oreille(fm)
            courante = o
            return o
        }
    }

    private var oreille: Oreille?, proc: AudioDeviceIOProcID?
    var id: AudioObjectID { oreille?.id ?? 0 }

    /// Hors du fil principal si possible : la création peut prendre une seconde.
    init(_ fm: Appareil) throws { oreille = try Oreille.prendre(fm) }
    deinit { fermer() }

    var marge: UInt32 { lire(id, kAudioDevicePropertySafetyOffset, UInt32(0), kAudioDevicePropertyScopeInput) }
    var taux: Double { lire(id, kAudioDevicePropertyNominalSampleRate, Float64(0)) }

    func ouvrir(_ lecteur: AudioDeviceIOProc, _ client: UnsafeMutableRawPointer) throws {
        var s = AudioDeviceCreateIOProcID(id, lecteur, client, &proc)
        if s == noErr {
            for _ in 0..<3 {                            // macOS refuse parfois le premier départ
                s = AudioDeviceStart(id, proc)
                if s == noErr { return }
                usleep(50_000)
            }
        }
        fermer()
        throw Panne(message: "Le Mac n’arrive pas à écouter le FM-1 (code \(s)).")
    }
    /// Le fil audio est arrêté au retour ; l'appareil reste si un autre l'écoute encore.
    func fermer() {
        if let proc { AudioDeviceStop(id, proc); AudioDeviceDestroyIOProcID(id, proc) }
        proc = nil; oreille = nil
    }
}

/// Heure machine du dernier arrêt envoyé au FM-1 ; 0 dès que la lecture repart (Midi.swift l'écrit, les fils audio la lisent).
let arretEnvoye = Atomic<UInt64>(0)

/// Compte les trous restants (`--pilote etat`, `trous`) : une copie exacte du son d'il y a 250 ms, à toute cadence, alors
/// que juste avant et juste après le son est différent.
///
/// Et coupe l'écho de l'arrêt. KARMA sauvegarde son projet dès qu'une séquence arrêtée par le Mac se tait : l'USB s'interrompt
/// 11 ms, et macOS rend alors tout un tour de sa mémoire, soit le dernier quart de seconde joué. Le vrai son de ce moment est
/// perdu ; à la place, un silence. Seulement dans les trois secondes qui suivent un arrêt, tant que la lecture n'est pas
/// repartie, et un tour au plus par arrêt : pendant que ça joue, une copie exacte peut être de la musique (une boucle à
/// 120 BPM), et rien n'y touche.
struct Trous {
    private let fenetre = AudioConvertNanosToHostTime(3_000_000_000)      // pas `static` : le fil audio l'initialiserait
    private var arret: UInt64 = 0, arme = false, entame = false, reste = 0      // l'arrêt suivi ; son écho a commencé ; trames qu'il peut encore durer
    private var coupe = false, neuves = 0, gain: Float = 1
    private(set) var echos = 0
    static let place = 4096
    /// Le volume à donner à chaque trame du dernier bloc : 1, sauf pendant un écho.
    let volumes: UnsafeMutablePointer<Float>

    /// Un bloc : l'heure machine de sa première trame ; `x(i, c)` : la trame i, voie c.
    @inline(__always) mutating func bloc(_ n: Int, _ heure: UInt64, _ x: (Int, Int) -> Float) {
        let a = arretEnvoye.load(ordering: .relaxed)
        if a != arret {                                       // un nouvel arrêt ; ou la lecture repart : plus rien à couper
            arret = a; entame = false; reste = a != 0 ? trames + 128 : 0
            if a == 0 { coupe = false }
        }
        arme = a != 0 && heure >= a && heure - a < fenetre && reste > 0
        for i in 0..<n {
            let deja = coupe, v = poser { x(i, $0) }
            guard i < Trous.place else { continue }
            volumes[i] = v
            if coupe, !deja {                                // reconnu en 8 trames : le bloc n'est pas parti, on revient dessus
                let debut = i + 1 - suite
                for k in max(0, debut)...i { volumes[k] = 0 }
                for k in 1...32 where debut - k >= 0 { volumes[debut - k] *= Float(k) / 33 }
            }
        }
    }
    private let p: UnsafeMutablePointer<Float>
    let voies: Int, memoire: Int
    private(set) var trames = 1, taux = 0
    private var i = 0, suite = 0, ouvert = false, fort = false, varie = false, avant: Float = 0
    private var muette = false, bruyantes = 0      // la suite a commencé dans le silence ; ses trames depuis qu'on y entend quelque chose
    private var differentes = 0, change = 0       // juste avant : trames différentes d'affilée, et combien de fois l'écart a bougé
    private(set) var total = 0

    init(taux: Int, voies: Int) {
        self.voies = voies; memoire = 12000                    // 250 ms à 48 kHz, la plus haute cadence du FM-1
        p = .allocate(capacity: memoire * voies)
        p.initialize(repeating: 0, count: memoire * voies)
        volumes = .allocate(capacity: Trous.place); volumes.initialize(repeating: 1, count: Trous.place)
        caler(taux)
    }
    /// La mémoire de macOS dure 250 ms à toute cadence : le recul se compte en trames.
    mutating func caler(_ t: Int) {
        taux = t; trames = max(1, min(memoire, t / 4))
        i = 0; suite = 0; avant = 0; differentes = 0; change = 0; coupe = false; reste = 0
        p.update(repeating: 0, count: memoire * voies)
    }
    func rendre() { p.deallocate(); volumes.deallocate() }

    /// Une trame de plus ; `x(c)` : l'échantillon de la voie c. Rend le volume à lui donner : 1, sauf pendant un écho.
    @inline(__always) @discardableResult
    mutating func poser(_ x: (Int) -> Float) -> Float {
        let q = p + i * voies
        var ecart: Float = 0, haut: Float = 0
        for c in 0..<voies {
            let v = x(c)
            ecart = max(ecart, abs(v - q[c])); haut = max(haut, abs(v))
            q[c] = v
        }
        i += 1; if i == trames { i = 0 }
        if ecart == 0 {
            // Une boucle qui se répète tous les 250 ms sous des ondes carrées ne diffère que par paliers, ou un instant :
            // un vrai trou arrive au milieu d'un son partout différent.
            if suite == 0 { ouvert = avant > 0.001 && differentes >= 4 && change >= 3; fort = false; varie = false; muette = haut <= 0.0005; bruyantes = 0 }
            else if haut != dernier { varie = true }          // un palier (onde carrée) n'est pas un trou
            suite += 1
            if haut > 0.0005 { fort = true }
            if fort { bruyantes += 1 }
        } else {
            if ouvert, fort, varie, suite >= 3, suite <= 64, ecart > 0.001 { total += 1 }
            differentes = suite == 0 ? differentes + 1 : 1
            change = suite > 0 ? 0 : abs(ecart - avant) > 0.00005 ? change + 1 : 0
            suite = 0
        }
        dernier = haut; avant = ecart
        if coupe {
            // L'écho dure un tour, parfois interrompu de quelques trames ; il finit quand le son redevient neuf.
            neuves = ecart == 0 ? max(0, neuves - 2) : neuves + 1
            if neuves >= 12 || reste <= 0 { coupe = false }
        } else if arme, reste > 0, bruyantes >= 8, varie, ouvert || muette, ecart == 0 {
            coupe = true; neuves = 0; gain = 0
            if !entame { entame = true; echos += 1 }
        }
        if entame, reste > 0 { reste -= 1 }                            // un tour, et pas deux : après, plus rien n'est coupé
        if !coupe, gain < 1 { gain = min(1, gain + 1 / 441) }          // retour en 10 ms
        return gain
    }
    private var dernier: Float = 0
}
