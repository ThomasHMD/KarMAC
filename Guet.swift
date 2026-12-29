// Le chien de garde du son : macOS peut rendre des morceaux périmés du son du FM-1, et on le lui fait reprendre.
import CoreAudio
import Foundation
import Synchronization

/// Le pilote audio USB de macOS garde le son reçu dans une mémoire tournante de 250 ms. Quand l'USB du FM-1 se tait un
/// instant (KARMA sauvegarde tout seul à l'arrêt), l'écoute peut rester décalée : par endroits, de 3 à 45 échantillons, le
/// Mac relit ce qui jouait 250 ms plus tôt. Jusqu'à 400 trous par seconde, et rien ne s'arrange avant une écoute neuve.
/// Un trou se reconnaît sans erreur : la copie est exacte, alors que juste avant et juste après le son est différent.
struct Trous {
    private let p: UnsafeMutablePointer<Float>
    let voies: Int, place: Int
    private(set) var trames = 1, taux = 0
    private var i = 0, suite = 0, ouvert = false, fort = false, varie = false, avant: Float = 0
    private var differentes = 0, change = 0       // juste avant : trames différentes d'affilée, et combien de fois l'écart a bougé
    private(set) var total = 0

    init(taux: Int, voies: Int) {
        self.voies = voies; place = 12000                    // 250 ms à 48 kHz, la plus haute cadence du FM-1
        p = .allocate(capacity: place * voies)
        p.initialize(repeating: 0, count: place * voies)
        caler(taux)
    }
    /// La mémoire de macOS dure 250 ms à toute cadence : le recul se compte en trames.
    mutating func caler(_ t: Int) {
        taux = t; trames = max(1, min(place, t / 4))
        i = 0; suite = 0; avant = 0; differentes = 0; change = 0
        p.update(repeating: 0, count: place * voies)
    }
    func rendre() { p.deallocate() }

    /// Une trame de plus ; `x(c)` : l'échantillon de la voie c.
    @inline(__always)
    mutating func poser(_ x: (Int) -> Float) {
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
            if suite == 0 { ouvert = avant > 0.001 && differentes >= 4 && change >= 3; fort = false; varie = false }
            else if haut != dernier { varie = true }          // un palier (onde carrée) n'est pas un trou
            suite += 1
            if haut > 0.0005 { fort = true }
        } else {
            if ouvert, fort, varie, suite >= 3, suite <= 64, ecart > 0.001 { total += 1 }
            differentes = suite == 0 ? differentes + 1 : 1
            change = suite > 0 ? 0 : abs(ecart - avant) > 0.00005 ? change + 1 : 0
            suite = 0
        }
        dernier = haut; avant = ecart
    }
    private var dernier: Float = 0
}

/// Relance une écoute ; macOS refuse parfois le premier départ.
@discardableResult
func lancer(_ appareil: AudioObjectID, _ proc: AudioDeviceIOProcID) -> Bool {
    var s = noErr
    for _ in 0..<3 {
        s = AudioDeviceStart(appareil, proc)
        if s == noErr { return true }
        usleep(50_000)
    }
    NSLog("son : l'écoute ne repart pas (code %d)", s)
    return false
}

/// Les trous comptés depuis l'ouverture de l'appli : lu par le fil principal, écrit par le fil audio.
final class CompteTrous { let n = Atomic<Int>(0) }

/// Écoute le FM-1 à côté du relais, sans rien garder, et compte les trous.
final class Guet {
    private final class Fil {
        var trous: Trous
        let compte: CompteTrous, cadence: Atomic<Int>
        let p: UnsafeMutablePointer<UnsafeMutablePointer<Float>>, pas: UnsafeMutablePointer<Int>
        init(_ t: Trous, _ c: CompteTrous) {
            trous = t; compte = c; cadence = Atomic(t.taux)
            p = .allocate(capacity: t.voies); pas = .allocate(capacity: t.voies)
        }
        deinit { trous.rendre(); p.deallocate(); pas.deallocate() }
    }
    private static let lecteur: AudioDeviceIOProc = { _, _, entree, _, sortie, _, client in
        for b in UnsafeMutableAudioBufferListPointer(sortie) { if let d = b.mData { memset(d, 0, Int(b.mDataByteSize)) } }
        guard let client else { return noErr }
        Unmanaged<Fil>.fromOpaque(client)._withUnsafeGuaranteedRef { f in
            let src = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: entree))
            var t = f.trous, n = Int.max                // une copie : pas de contrôle d'accès à chaque trame
            for k in 0..<t.voies {
                guard let c = canal(src, k) else { return }
                f.p[k] = c.p; f.pas[k] = c.pas; n = min(n, c.trames)
            }
            let c = f.cadence.load(ordering: .relaxed), avant = t.total
            if c != t.taux { t.caler(c) }
            for i in 0..<n { t.poser { f.p[$0][i * f.pas[$0]] } }
            f.trous = t
            if t.total > avant { f.compte.n.add(t.total - avant, ordering: .relaxed) }
        }
        return noErr
    }

    let appareil: AudioObjectID
    private let fil: Fil
    private var proc: AudioDeviceIOProcID?

    init?(_ fm: Appareil, _ compte: CompteTrous) {
        appareil = fm.id
        let taux = Int(lire(fm.id, kAudioDevicePropertyNominalSampleRate, Float64(0)).rounded())
        guard taux > 0, fm.entrees > 0 else { return nil }
        fil = Fil(Trous(taux: taux, voies: min(fm.entrees, 6)), compte)
        guard AudioDeviceCreateIOProcID(fm.id, Guet.lecteur, Unmanaged.passUnretained(fil).toOpaque(), &proc) == noErr else { return nil }
    }
    /// macOS change parfois la cadence du FM-1 en route : sans cela, la comparaison se ferait au mauvais endroit.
    func suivreCadence() {
        let t = Int(lire(appareil, kAudioDevicePropertyNominalSampleRate, Float64(0)).rounded())
        if t > 0 { fil.cadence.store(t, ordering: .relaxed) }
    }
    func partir() { suivreCadence(); if let proc { lancer(appareil, proc) } }
    func pause() { if let proc { AudioDeviceStop(appareil, proc) } }
    func finir() {
        if let proc { AudioDeviceStop(appareil, proc); AudioDeviceDestroyIOProcID(appareil, proc) }
        proc = nil
    }
}

/// Quand reprendre l'écoute : huit trous en 0,35 s. Si une reprise n'a rien changé, la suivante passe par 48 kHz ; après
/// trois reprises pour rien, une par minute au plus (le défaut serait ailleurs).
struct GardeSon {
    private var vus: [(t: Double, n: Int)] = []
    private var reprise = -1e9, deSuite = 0

    /// nil : rien à faire ; sinon la reprise à faire, `true` : par 48 kHz.
    mutating func juger(_ n: Int, _ t: Double) -> Bool? {
        if let d = vus.last, n < d.n { vus = [] }               // écoute neuve : le compte repart
        vus.append((t, n)); vus.removeAll { t - $0.t > 0.35 }
        guard n - vus[0].n >= 8 else {
            if t - reprise > 10 { deSuite = 0 }
            return nil
        }
        if deSuite >= 3, t - reprise < 60 { return nil }
        return deSuite >= 1
    }
    /// L'écoute vient de reprendre.
    mutating func repris(_ n: Int, _ t: Double) { vus = [(t, n)]; reprise = t; deSuite += 1 }
    /// Reprise faite d'avance, dans un silence : elle ne compte pas parmi les réparations.
    mutating func neuf(_ n: Int, _ t: Double) { vus = [(t, n)] }
}
