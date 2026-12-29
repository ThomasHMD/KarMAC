// Le chien de garde du son, sans machine : trous reconnus dans un son fabriqué, jamais vus dans un son sain, et la décision.
//   Lancé par essais/trous-son.sh.
import CoreAudio
import Foundation

struct Appareil { let id: AudioObjectID, entrees: Int }
func adresse(_ s: AudioObjectPropertySelector) -> AudioObjectPropertyAddress { .init(mSelector: s, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0) }
func lire<T>(_ o: AudioObjectID, _ s: AudioObjectPropertySelector, _ d: T) -> T { d }
func canal(_ l: UnsafeMutableAudioBufferListPointer, _ n: Int) -> (p: UnsafeMutablePointer<Float>, pas: Int, trames: Int)? { nil }

@main struct Essai {
    static func compter(_ x: [Float], voies: Int = 2, taux: Int = 44100) -> Int {
        var t = Trous(taux: taux, voies: voies); defer { t.rendre() }
        for v in x { t.poser { $0 % 2 == 0 ? v : v * 0.8 } }
        return t.total
    }
    static func pas16(_ x: Float) -> Float { (x * 32768).rounded() / 32768 }
    static func main() {
        var bons = 0, rates = 0
        func verifie(_ nom: String, _ ok: Bool) { if ok { bons += 1 } else { rates += 1; print("RATÉ", nom) } }
        let n = 44100 * 3
        func son(_ f: (Double) -> Double) -> [Float] { (0..<n).map { pas16(Float(f(Double($0) / 44100))) } }
        // ce que fait macOS : à intervalles réguliers, des échantillons d'il y a 250 ms
        func trouer(_ x: [Float], tous: Int, long: Int, recul: Int = 11025) -> [Float] {
            var y = x; var i = 22050
            while i + long < y.count { for k in 0..<long { y[i + k] = y[i + k - recul] }; i += tous }
            return y
        }
        func riche(_ t: Double) -> Double { 0.3 * sin(2 * .pi * 97.3 * t) + 0.2 * sin(2 * .pi * 331.7 * t + 3 * sin(t)) + 0.05 * sin(2 * .pi * 2210.1 * t) }
        let sain = son(riche)
        verifie("son riche : aucun trou", compter(sain) == 0)
        for (tous, long) in [(353, 18), (353, 5), (220, 30), (4410, 12)] {
            let c = compter(trouer(sain, tous: tous, long: long)), attendu = (n - 22050) / tous
            verifie("trous de \(long) tous les \(tous) : \(c) sur \(attendu)", Double(c) > 0.85 * Double(attendu) && c <= attendu + 1)
        }
        verifie("trou d’un autre recul : pas le nôtre", compter(trouer(sain, tous: 353, long: 18, recul: 9000)) == 0)
        for f in [220.0, 440, 880, 4, 100, 261.63] {            // multiples de 4 Hz : le son se répète tous les 250 ms
            verifie("note tenue \(f)", compter(son { 0.5 * sin(2 * .pi * f * $0) }) == 0)
            verifie("note qui baisse \(f)", compter(son { 0.5 * exp(-$0) * sin(2 * .pi * f * $0) }) == 0)
        }
        for f in [130.81, 196, 440, 97.3] { verifie("onde carrée \(f)", compter(son { sin(2 * .pi * f * $0) > 0 ? 0.4 : -0.4 }) == 0) }
        verifie("silence", compter([Float](repeating: 0, count: n)) == 0)
        var g = SystemRandomNumberGenerator()
        verifie("souffle de quelques pas", compter((0..<n).map { _ in Float(Int.random(in: -3...3, using: &g)) / 32768 }) == 0)
        let bruit = (0..<n).map { _ in pas16(Float.random(in: -0.4...0.4, using: &g)) }
        verifie("bruit fort", compter(bruit) == 0)
        verifie("batterie qui se répète tous les 250 ms", compter((0..<n).map { bruit[$0 % 11025] * exp(-Float($0 % 11025) / 2000) }) <= 1)
        let motif = (0..<11025).map { 0.3 * sin(2 * .pi * 96 * Double($0) / 44100) * exp(-Double($0) / 3000) + Double.random(in: -0.05...0.05, using: &g) * exp(-Double($0) / 800) }
        for f in [110.0, 261.63, 440, 987.77, 1760] {           // 120 BPM : la boucle revient tous les 250 ms, une note tenue dessus
            let boucle = (0..<n).map { pas16(Float(motif[$0 % 11025] + (sin(2 * .pi * f * Double($0) / 44100) > 0 ? 0.2 : -0.2))) }
            verifie("boucle à 120 BPM et onde carrée \(f) : \(compter(boucle))", compter(boucle) < 8)
        }
        func carree(_ f: Double, _ i: Int, _ a: Double, _ largeur: Double = 0.5) -> Double { (f * Double(i) / 44100).truncatingRemainder(dividingBy: 1) < largeur ? a : -a }
        var pire = (0, 0.0)
        for k in 0..<60 {                                        // 60 à 4000 Hz
            let f = 60 * pow(4000.0 / 60, Double(k) / 59), c = compter((0..<n).map { pas16(Float(motif[$0 % 11025] + carree(f, $0, 0.2))) })
            if c > pire.0 { pire = (c, f) }
        }
        for f in [3436.0, 987.77] { let c = compter((0..<n).map { pas16(Float(motif[$0 % 11025] + carree(f, $0, 0.2))) }); if c > pire.0 { pire = (c, f) } }
        verifie("boucle et onde carrée, de 60 à 4000 Hz : \(pire)", pire.0 < 40)
        let accord = compter((0..<n).map { pas16(Float(motif[$0 % 11025] + carree(987.77, $0, 0.15) + carree(1318.51, $0, 0.15))) })
        verifie("boucle et deux carrées : \(accord)", accord < 40)
        let largeur = compter((0..<n).map { pas16(Float(motif[$0 % 11025] + carree(261.63, $0, 0.2, 0.5 + 0.3 * sin(Double($0) / 9000)))) })
        verifie("boucle et largeur variable : \(largeur)", largeur < 40)
        for db in [-10.0, -20, -30] {                            // un crépitement doit rester vu, même assez bas
            let g = pow(10, db / 20), c = compter(trouer(son { g * riche($0) / 0.55 }, tous: 353, long: 18))
            verifie("trous vus à \(Int(db)) dB : \(c) sur 313", c > 60)
        }
        verifie("boucle et modulation en marches", compter((0..<n).map { pas16(Float(motif[$0 % 11025] + 0.2 * sin(2 * .pi * 173.3 * Double($0 / 32 * 32) / 44100))) }) < 8)
        verifie("écrêté", compter(son { max(-0.5, min(0.5, 2 * riche($0))) }) == 0)
        verifie("48 kHz", { var t = Trous(taux: 48000, voies: 2); defer { t.rendre() }; for v in trouer(sain, tous: 384, long: 20, recul: 12000) { t.poser { _ in v } }; return t.total > 200 }())
        verifie("cadence changée en route : le recul suit", {
            var t = Trous(taux: 48000, voies: 2); defer { t.rendre() }
            for v in sain { t.poser { _ in v } }
            t.caler(44100)
            for v in trouer(sain, tous: 353, long: 18) { t.poser { _ in v } }
            return t.total > 250
        }())
        verifie("STEMS, six voies", compter(trouer(sain, tous: 353, long: 18), voies: 6) > 250)

        // la décision
        var d = GardeSon(), t = 0.0, k = 0
        func avancer(_ s: Double, _ parSeconde: Double) -> [(Double, Bool)] {
            var r: [(Double, Bool)] = []; var reste = 0.0
            for _ in 0..<Int(s * 15) { t += 1.0 / 15; reste += parSeconde / 15; k += Int(reste); reste -= Double(Int(reste))
                if let f = d.juger(k, t) { r.append((t, f)); d.repris(k, t) } }
            return r
        }
        verifie("sain : rien", avancer(20, 0).isEmpty)
        verifie("un accroc par seconde : rien", avancer(20, 1).isEmpty)
        let debut = t, r = avancer(1, 200)
        verifie("200 trous/s : reprise en moins d’une demi-seconde, simple d’abord", r.first.map { $0.0 - debut < 0.5 && !$0.1 } ?? false)
        verifie("toujours là : la suivante passe par 48 kHz", r.dropFirst().first?.1 == true)
        let suite = avancer(110, 200)
        verifie("rien n’y fait : trois reprises puis une par minute (\(suite.count))", suite.count <= 4)
        _ = avancer(80, 0)
        verifie("guéri puis cassé : on recommence par la reprise simple", avancer(1, 200).first?.1 == false)
        k = 0
        verifie("écoute neuve : le compte repart de zéro sans rien déclencher", d.juger(0, t + 100) == nil)
        print("trous du son : \(bons) réussis, \(rates) ratés")
        exit(rates == 0 ? 0 : 1)
    }
}
