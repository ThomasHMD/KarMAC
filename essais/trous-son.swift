// Le son du FM-1 par le Mac, sans machine : trous reconnus dans un son fabriqué, jamais vus dans un son sain ; et la réserve,
// qui comble ce que le FM-1 n'a pas livré sans claquement ni silence.
//   Lancé par essais/trous-son.sh.
import CoreAudio
import Foundation

struct Panne: Error { let message: String }
struct Appareil { let id: AudioObjectID, uid: String, entrees: Int }
enum Moteur { static func poser44100(_ f: AudioObjectID) {} }
let uidAgregat = ""
func canaux(_ o: AudioObjectID, _ s: AudioObjectPropertyScope) -> Int { 0 }
func adresse(_ s: AudioObjectPropertySelector) -> AudioObjectPropertyAddress { .init(mSelector: s, mScope: kAudioObjectPropertyScopeGlobal, mElement: 0) }
func lire<T>(_ o: AudioObjectID, _ s: AudioObjectPropertySelector, _ d: T, _ p: AudioObjectPropertyScope = 0) -> T { d }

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

        // --- La réserve : une sortie à 48 kHz sur sa propre horloge, un FM-1 qui livre `manque` trames de moins par seconde,
        // d'un coup ou au fil de l'eau, par blocs de 64.
        struct Bilan { var raccords = 0, vides = 0, pire: Float = 0, creux: Float = 1, avance = 0.0, ecart = 0.0 }
        func passer(_ f: (Double) -> Double, secondes: Double = 12, derive: Double = 0, trou: (Double) -> Int = { _ in 0 }, sortie: Double = 48000, bloc: Int = 64, gigue: Double = 0) -> Bilan {
            let r = Reserve(avance: 115); var y: [Float] = [], t = 0.0, ecrit = 0.0, k = 0, b = Bilan(), somme = 0.0, tours = 0, dette = 0, seconde = -1.0
            var hasard: UInt32 = 7
            while t < secondes {
                hasard = hasard &* 1103515245 &+ 12345
                let retard = gigue * Double(hasard >> 16) / 65536
                while ecrit + retard <= t {
                    if ecrit.rounded(.down) != seconde { seconde = ecrit.rounded(.down); dette += trou(seconde) }
                    if dette >= 64 { dette -= 64 } else { for i in 0..<64 { let v = Float(f(Double(k + i) / 44100)); r.poser(i, v, v) }; r.valider(64); k += 64 }
                    ecrit += 64 / (44100 * (1 + derive))
                }
                r.rendre(bloc, pas: 44100 / sortie) { _, g, _ in y.append(g) }
                t += Double(bloc) / sortie; somme += r.trames; tours += 1
            }
            b.raccords = r.raccords.load(ordering: .relaxed); b.vides = r.vides.load(ordering: .relaxed); b.avance = somme / Double(tours); b.ecart = r.trames
            // après la première demi-seconde : le plus grand saut d'une trame à l'autre, et le creux le plus profond (10 ms)
            let d = Int(sortie / 2), m = Int(sortie / 100)
            for i in d..<y.count { b.pire = max(b.pire, abs(y[i] - 2 * y[i - 1] + y[i - 2])) }
            var i = d; while i + m < y.count { b.creux = min(b.creux, y[i..<(i + m)].map(abs).max()!); i += m }
            return b
        }
        func la(_ t: Double) -> Double { 0.5 * sin(2 * .pi * 440 * t) }
        func accordReel(_ t: Double) -> Double { 0.2 * (sin(2 * .pi * 130.81 * t) + sin(2 * .pi * 196 * t) + sin(2 * .pi * 261.63 * t)) }
        let limite = Float(0.5 * pow(2 * .pi * 440 / 48000, 2))          // courbure d'un la pur à 48 kHz
        let calme = passer(la)
        verifie("réserve au calme : ni raccord ni silence \(calme)", calme.raccords == 0 && calme.vides == 0 && calme.pire < limite * 1.1 && calme.creux > 0.49)
        for d in [0.0005, -0.0005] { let b = passer(la, secondes: 40, derive: d); verifie("horloges à \(d) près : suivies sans raccord \(b)", b.raccords == 0 && b.vides == 0 && b.pire < limite * 1.1) }
        let tremble = passer(la, gigue: 0.0007)
        verifie("0,7 ms de gigue : rien \(tremble)", tremble.raccords == 0 && tremble.vides == 0)
        for (nom, f) in [("la", la), ("accord", accordReel)] {
            for q in [256, 512, 1300] {
                let b = passer(f, trou: { $0 > 1 ? q : 0 })
                verifie("\(nom), \(q) trames de moins par seconde : comblé \(b)", b.raccords > 0 && b.vides == 0 && b.pire < 0.02 && b.creux > 0.15)
            }
        }
        let reste = passer(la, secondes: 20, trou: { $0 == 3 ? 1300 : 0 })
        verifie("après une panne, l’avance revient \(reste)", reste.vides <= 1 && abs(reste.ecart - (64 * 0.92 + 10 + 115)) < 120)
        let parti = passer(la, secondes: 6, trou: { $0 == 3 ? 44100 : 0 })
        verifie("FM-1 parti une seconde : silence, pas de bourdon \(parti)", parti.vides >= 1 && parti.raccords < 40)
        for (s, n) in [(44100.0, 64), (96000, 128), (48000, 512)] { let b = passer(la, sortie: s, bloc: n); verifie("sortie à \(Int(s)) par \(n) \(b)", b.raccords == 0 && b.vides == 0) }

        // --- Un jeu qui ressemble au vrai : une batterie sur une nappe, des blocs perdus ou en retard, toutes les sorties.
        struct Passage { var y: [Float] = [], raccords = 0, vides = 0, avance = 0.0, tard = 0 }
        /// `retard` : secondes ajoutées à l'arrivée d'un bloc ; `perdu` : ce bloc n'est pas livré, le son reprend où il en était.
        func jouer(_ f: (Double) -> Double, secondes: Double, entree: Int = 64, sortie: Double = 48000, bloc: Int = 64, perdu: (Int) -> Bool = { _ in false }, retard: (Int) -> Double = { _ in 0 }) -> Passage {
            let r = Reserve(avance: 115); var o = Passage(), t = 0.0, k = 0, source = 0, milieu = 0
            while t < secondes {
                while Double(k * entree) / 44100 + retard(k) <= t {
                    if !perdu(k) { for i in 0..<entree { let v = Float(f(Double(source + i) / 44100)); r.poser(i, v, v) }; r.valider(entree); source += entree }
                    k += 1
                }
                r.rendre(bloc, pas: 44100 / sortie) { _, g, _ in o.y.append(g) }
                t += Double(bloc) / sortie
                if t < secondes / 2 { milieu = r.raccords.load(ordering: .relaxed) }
            }
            o.raccords = r.raccords.load(ordering: .relaxed); o.vides = r.vides.load(ordering: .relaxed); o.avance = r.trames; o.tard = o.raccords - milieu
            return o
        }
        var graine: UInt64 = 42
        func alea() -> Double { graine = graine &* 6364136223846793005 &+ 1442695040888963407; return Double(graine >> 11) / Double(1 << 53) }
        let grains = (0..<4096).map { _ in alea() }
        /// Un coup bref toutes les 125 ms, sur un accord.
        func batterie(_ t: Double) -> Double {
            let p = t.truncatingRemainder(dividingBy: 0.125), i = Int(p * 44100)
            guard p < 0.004 else { return 0.175 * accordReel(t) }
            let signe = i % 2 == 0 ? 0.6 : -0.6, grain = 0.7 + 0.3 * grains[i & 4095], coup = signe * grain * exp(-p / 0.0007)
            return coup + 0.175 * accordReel(t)
        }
        /// Coups entendus après la première seconde, et ceux qui en suivent un autre de moins de 60 ms (doublés).
        func coups(_ y: [Float], _ taux: Double) -> (Int, Int) {
            var n = 0, haut = false, calme = 0, dernier = -1, doubles = 0
            for i in Int(taux)..<y.count {
                let a = abs(y[i])
                if !haut { if a > 0.3 { haut = true; n += 1; if dernier >= 0, Double(i - dernier) / taux < 0.06 { doubles += 1 }; dernier = i; calme = 0 } }
                else if a < 0.12 { calme += 1; if calme > Int(taux * 0.0008) { haut = false } } else { calme = 0 }
            }
            return (n, doubles)
        }
        func frappe(_ s: Double) -> Int { Int((s * 44100 / 64).rounded(.down)) }
        let frappes = jouer(batterie, secondes: 21), attendus = coups(frappes.y, 48000).0
        verifie("batterie au calme \(attendus) coups, \(frappes.raccords) raccords", (159...160).contains(attendus) && frappes.raccords == 0)
        var pris = Set<Int>()
        for _ in 0..<105 { let k = Int(alea() * 21 * 689); for j in 0..<4 { pris.insert(k + j) } }
        var doubles = 0, raccords = 0
        for d in [-1.0, -6, -4, -3, -2, 0, 1, 2, 3, 4, 6, 8, 12] {
            // -1 : au hasard, cinq fois par seconde ; sinon, à d ms d'une attaque sur quatre
            var ici = pris
            if d != -1 { ici = []; for c in stride(from: 2, to: 168, by: 4) { let k = frappe(Double(c) * 0.125 + d / 1000); for j in 0..<4 { ici.insert(k + j) } } }
            let o = jouer(batterie, secondes: 21, perdu: { ici.contains($0) }), c = coups(o.y, 48000)
            // le son perdu retarde la suite : quelques coups de moins en 20 s
            let retenus = attendus - Int((Double(ici.count * 64) / 44100 / 0.125).rounded(.up))
            verifie("batterie, demi-tampons perdus (\(d) ms) : \(c.0) coups sur \(retenus) à \(attendus), \(c.1) doublés, \(o.raccords) raccords, \(o.vides) vides", c.1 <= 1 && c.0 >= retenus - 1 && o.vides == 0 && o.raccords > 0)
            doubles += c.1; raccords += o.raccords
        }
        verifie("coups doublés : \(doubles) pour \(raccords) raccords", doubles * 200 < raccords)         // il y en avait un par raccord mal placé
        // Des graves : un raccord doit tomber une période entière plus loin, sans clic, sans front en trop, jamais plus fort.
        for hz in [41.2, 55, 80] {
            let o = jouer({ 0.5 * sin(2 * .pi * hz * $0) }, secondes: 21, perdu: { pris.contains($0) })
            var pire: Float = 0, haut: Float = 0
            for i in 48000..<o.y.count { pire = max(pire, abs(o.y[i] - 2 * o.y[i - 1] + o.y[i - 2])); haut = max(haut, abs(o.y[i])) }
            verifie("grave à \(hz) Hz : \(o.raccords) raccords, \(o.vides) vides, crête \(haut), courbure \(pire)", o.vides == 0 && o.raccords > 0 && o.raccords < 130 && haut < 0.505 && pire < 0.004)
            let s = jouer({ 0.8 * ($0 * hz).truncatingRemainder(dividingBy: 1) - 0.4 }, secondes: 21, perdu: { pris.contains($0) }), periode = 48000 / hz
            var fronts: [Int] = []; for i in 48000..<s.y.count where s.y[i] - s.y[i - 2] < -0.35 && i - (fronts.last ?? 0) > 8 { fronts.append(i) }
            let faux = zip(fronts, fronts.dropFirst()).filter { Double($1 - $0) < 0.5 * periode || Double($1 - $0) > 1.5 * periode }.count
            verifie("scie à \(hz) Hz : \(faux) fronts en trop ou avalés sur \(fronts.count), \(s.raccords) raccords", faux <= 1 && s.vides == 0)
        }
        for d in [0.0, 1, 2, 3, 5] {
            let o = jouer(batterie, secondes: 21, retard: { let p = (Double($0) * 64 / 44100).truncatingRemainder(dividingBy: 0.5); return abs(p - d / 1000) < 0.0008 ? 0.0015 : 0 }), c = coups(o.y, 48000)
            verifie("batterie, le Mac en retard de 1,5 ms à \(d) ms d’une attaque : \(c.0) coups, \(c.1) doublés, \(o.raccords) raccords", c.1 == 0 && c.0 >= attendus - 1 && o.vides == 0)
        }
        for ms in [1.0, 1.5, 2, 2.5] {
            var memo: [Int: Double] = [:]
            let o = jouer(la, secondes: 60, retard: { k in if let v = memo[k] { return v }; let v = alea() * ms / 1000; memo[k] = v; return v })
            verifie("\(ms) ms de gigue : l’avance s’adapte, \(o.raccords) raccords dont \(o.tard) dans la seconde moitié, avance \(Int(o.avance))", o.vides == 0 && o.tard <= 1)
        }
        for e in [128, 256, 512] {
            let o = jouer(la, secondes: 30, entree: e)
            verifie("écoute par blocs de \(e) : \(o.raccords) raccords, avance \(Int(o.avance))", o.raccords <= 3 && o.tard == 0 && o.vides == 0)
        }
        for (s, n) in [(16000.0, 64), (22050, 64), (32000, 64), (44100, 64), (48000, 64), (48000, 1024), (96000, 64), (192000, 64), (192000, 512)] {
            let m = Set((2..<20).flatMap { s in (0..<8).map { s * 689 + $0 } })
            let o = jouer(la, secondes: 20, sortie: s, bloc: n, perdu: { m.contains($0) }), courbe = Float(0.5 * pow(2 * .pi * 440 / s, 2))
            var pire: Float = 0; for i in Int(s)..<o.y.count { pire = max(pire, abs(o.y[i] - 2 * o.y[i - 1] + o.y[i - 2])) }
            verifie("sortie à \(Int(s)) par \(n), 512 trames perdues par seconde : \(o.raccords) raccords, \(o.vides) vides, courbure \(pire / courbe)", o.vides == 0 && o.raccords > 0 && pire < max(0.02, courbe * 3))
        }
        // L'écho de l'arrêt : 100 ms après, tout un tour de vieux son à la place de la traîne.
        let tic = Double(AudioConvertNanosToHostTime(1_000_000_000)) / 44100, stop = 66150
        // `reprise` : la lecture repart, l'appli oublie l'arrêt. `f` : le taux ; `v` : les voies ; `bloc` : trames par tour.
        func filtrer(_ x: [Float], arret: Int?, reprise: Int = .max, v: Int = 2, f: Int = 44100, bloc: Int = 64) -> (y: [Float], echos: Int, trous: Int) {
            let tic = tic * 44100 / Double(f)
            func heure(_ i: Int) -> UInt64 { UInt64(1e12 + Double(i) * tic) }
            arretEnvoye.store(arret.map(heure) ?? 0, ordering: .relaxed)
            var t = Trous(taux: f, voies: v), y = x; defer { t.rendre() }
            for b in stride(from: 0, to: x.count, by: bloc) {
                let m = min(bloc, x.count - b)
                if b >= reprise { arretEnvoye.store(0, ordering: .relaxed) }
                t.bloc(m, heure(b)) { $1 % 2 == 0 ? x[b + $0] : x[b + $0] * 0.8 }
                for i in 0..<m { y[b + i] = x[b + i] * t.volumes[i] }
            }
            return (y, t.echos, t.total)
        }
        func force(_ x: [Float], _ a: Int, _ b: Int) -> Float { x[a..<b].reduce(0) { max($0, abs($1)) } }
        let coups = (0..<n).map { i in bruit[(i * 7) % 9973] * exp(-Float(i % 5512) / 1500) }        // batterie forte, jamais deux fois la même
        for (nom, traine) in [("courte", 1500.0), ("longue", 20000), ("très longue", 90000)] {
            let joue = (0..<n).map { i -> Float in
                let k = i < stop ? 1 : exp(-Double(i - stop) / traine)
                return pas16((i < stop ? coups[i] : 0) + Float(k * riche(Double(i) / 44100)) * 0.6)
            }
            for (forme, coupures, place) in [("un tour", [Int](), 0), ("85 puis 5 neuves", [85], 9), ("10935 puis 5 neuves", [10935], 21), ("en fin de bloc", [], 29), ("en début de bloc", [], 32)] {
                let debut = stop + 4410 + place                  // 32 + place : le rang dans le bloc
                var x = joue
                for k in 0..<11025 where !coupures.contains(where: { k >= $0 && k < $0 + 5 }) { x[debut + k] = x[debut + k - 11025] }
                let o = filtrer(x, arret: stop), sans = filtrer(x, arret: nil), avant = force(x, debut, debut + 11025), apres = force(o.y, debut + ((32 + place) % 64 > 56 ? 8 : 0), debut + 11025)
                verifie("écho, traîne \(nom), \(forme) : \(o.echos) coupé, crête \(avant) puis \(apres)", o.echos == 1 && avant > 0.2 && apres < 0.02)
                verifie("écho, traîne \(nom), \(forme) : le reste intact", o.y[0..<(debut - 32)] == x[0..<(debut - 32)] && o.y[(debut + 11025 + 600)...] == x[(debut + 11025 + 600)...])
                verifie("sans arrêt, rien n’est touché", sans.y == x && sans.echos == 0)
                let vieux = filtrer(x, arret: debut - 44100 * 3 - 6000)
                verifie("arrêt trop ancien, rien n’est touché", vieux.y == x)
            }
            let o = filtrer(joue, arret: stop)
            verifie("arrêt sans sauvegarde, traîne \(nom) : rien n’est touché", o.y == joue && o.echos == 0)
        }
        for f in [110.0, 196, 261.63, 440, 1760] {
            let x = (0..<n).map { i in pas16(Float(carree(f, i, 0.3)) * (i < stop ? 1 : exp(-Float(i - stop) / 15000))) }
            verifie("arrêt, onde carrée \(f) qui s’éteint : rien n’est touché", filtrer(x, arret: stop).y == x)
            let y = (0..<n).map { i in pas16(Float(0.4 * sin(2 * .pi * f * Double(i) / 44100)) * (i < stop ? 1 : exp(-Float(i - stop) / 15000))) }
            verifie("arrêt, note \(f) qui s’éteint : rien n’est touché", filtrer(y, arret: stop).y == y)
        }
        // Une musique qui se répète exactement toutes les 250 ms, relancée une demi-seconde après l'arrêt : jamais touchée.
        // Relancée sur la machine (l'appli ne le sait pas) : un tour au plus.
        let coup = (0..<11025).map { 0.5 * sin(2 * .pi * 61 * Double($0) / 44100) * exp(-Double($0) / 5000) + 0.2 * Double(bruit[$0]) * exp(-Double($0) / 900) }
        let boucles: [(String, (Int) -> Double)] = [("coup", { coup[$0 % 11025] }), ("coup et carrée 440", { coup[$0 % 11025] * 0.6 + carree(440, $0, 0.15) }),
            ("coup et carrée 1760", { coup[$0 % 11025] * 0.6 + carree(1760, $0, 0.15) }), ("coup et carrée 987,77", { coup[$0 % 11025] * 0.6 + carree(987.77, $0, 0.15) })]
        for (nom, b) in boucles {
            for apres in [1500, 22050, 88200] {
                let r = stop + apres, x = (0..<(n * 2)).map { i -> Float in pas16(i < stop ? Float(b(i)) : i < r ? Float(b(i)) * exp(-Float(i - stop) / 3000) : Float(b(i - r))) }
                let o = filtrer(x, arret: stop, reprise: r - 1700)                  // l'ordre part 40 ms avant
                verifie("reprise \(apres) trames après l’arrêt, \(nom) : \(o.echos) coupé", o.y[(r - 1700 + 64)...] == x[(r - 1700 + 64)...])
                let m = filtrer(x, arret: stop), touche = zip(m.y, x).filter { $0 != $1 }.count
                verifie("reprise sur la machine, \(nom) : \(touche) trames touchées, \(m.echos) coupé", touche <= 11025 + 128 + 500 && m.echos <= 1)
            }
        }
        // Des coups courts, du silence entre eux : l'écho commence dans le silence.
        for (pas, traine) in [(5512, 300.0), (8000, 350)] {
            var x = (0..<n).map { i in pas16(i < stop ? bruit[(i * 7) % 9973] * exp(-Float(i % pas) / Float(traine)) : 0) }
            for i in (stop - 1000)..<n { x[i] = 0 }
            let debut = stop + 4410; for k in 0..<11025 { x[debut + k] = x[debut + k - 11025] }
            let o = filtrer(x, arret: stop)
            verifie("écho de coups espacés de \(pas) : \(o.echos) coupé, crête \(force(x, debut, debut + 11025)) puis \(force(o.y, debut, debut + 11025))", o.echos == 1 && force(x, debut, debut + 11025) > 0.1 && force(o.y, debut, debut + 11025) < 0.02)
        }
        for (f, v, b) in [(48000, 2, 64), (44100, 6, 64), (44100, 2, 512), (44100, 2, 4096), (44100, 1, 128)] {
            let debut = stop + 4410, tour = f / 4
            var x = (0..<n).map { i in pas16((i < stop ? coups[i] : 0) + Float((i < stop ? 1 : exp(-Double(i - stop) / 9000)) * riche(Double(i) / 44100)) * 0.6) }
            for k in 0..<tour { x[debut + k] = x[debut + k - tour] }
            let o = filtrer(x, arret: stop, v: v, f: f, bloc: b)
            verifie("écho à \(f), \(v) voies, blocs de \(b) : \(o.echos) coupé, crête \(force(o.y, debut + 8, debut + tour))", o.echos == 1 && force(o.y, debut + 8, debut + tour) < 0.02 && o.y[(debut + tour + 600)...] == x[(debut + tour + 600)...])
        }
        verifie("arrêt puis silence", filtrer((0..<n).map { $0 < stop ? coups[$0] : 0 }, arret: stop).echos == 0)
        print("trous du son : \(bons) réussis, \(rates) ratés")
        exit(rates == 0 ? 0 : 1)
    }
}
