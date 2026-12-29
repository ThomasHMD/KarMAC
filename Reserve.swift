// La réserve entre l'écoute du FM-1 et la sortie du Mac. Deux horloges différentes, et un FM-1 qui, saturé, livre moins de
// son que prévu (jusqu'à 1 300 échantillons par seconde) : la sortie, elle, n'attend pas. Ici, la sortie suit la cadence du
// FM-1 en douceur, et ce qui manque se comble d'un morceau du son juste passé, raccordé en fondu là où il se ressemble.
import CoreAudio
import Foundation
import Synchronization

/// Stéréo. Un fil écrit (`poser` puis `valider`), un autre lit (`rendre`) : ni verrou ni allocation dans les deux.
final class Reserve {
    private static let taille = 32768, masque = taille - 1      // trames : 0,74 s
    private static let prises = 16, phases = 256                // l'interpolation : sinus cardinal fenêtré
    // Toutes les durées sont en trames du FM-1 (44 100 par seconde), quelle que soit la cadence de la sortie.
    static let fondu = 96, plusCourt = 88, etendue = 1000       // le raccord ; le recul cherché, jusqu'à une période d'un mi grave (41 Hz)
    private static let veille = 656                             // 15 ms : ce qu'on regarde avant un son pour y voir une attaque
    private static let garde = 48, bord = 11                    // ce qui reste toujours après un tour : de quoi raccorder ; l'interpolation
    private static let patience = 1764.0                        // 40 ms sans rien recevoir : le FM-1 est parti, on se tait
    private static let bloc = 64, distance: Float = 0.0002      // blocs attendus de l'écoute ; à ressemblance égale, le raccord le plus court

    private let son: UnsafeMutablePointer<Float>, table: UnsafeMutablePointer<Float>, mono: UnsafeMutablePointer<Float>, crete: UnsafeMutablePointer<Float>
    private let ecrites = Atomic<Int>(0), grain = Atomic<Int>(Reserve.bloc)      // `grain` : la taille réelle des blocs reçus
    // Le fil de la sortie.
    private var lu = 0.0, ancien = 0.0, reste = 0, long = 1      // position ; pendant un fondu : l'ancienne
    private var vues = 0, sans = 0.0              // ce qui était écrit au tour d'avant, temps passé depuis que rien n'arrive
    private var amorce = false, debut = 0, gain: Float = 0, niveau = 0.0
    private var large = 0.0, juge = 0.0, remis = 0.0        // avance ajoutée quand le Mac livre en retard ; temps avant d'en juger, son repassé d'ici là
    private var dernier: (Float, Float) = (0, 0), queue: (Float, Float) = (0, 0)       // dernière trame sortie ; ce qui s'en éteint encore
    let raccords = Atomic<Int>(0), vides = Atomic<Int>(0)
    /// Trames d'avance visées au moment où la sortie se sert (en plus de ce qu'elle prend).
    let avance: Int

    init(avance: Int) {
        self.avance = avance
        son = .allocate(capacity: 2 * Reserve.taille); son.initialize(repeating: 0, count: 2 * Reserve.taille)
        mono = .allocate(capacity: Reserve.taille); mono.initialize(repeating: 0, count: Reserve.taille)
        crete = .allocate(capacity: Reserve.taille / 8); crete.initialize(repeating: 0, count: Reserve.taille / 8)
        let p = Reserve.prises, f = Reserve.phases
        table = .allocate(capacity: (f + 1) * p)
        for k in 0...f {
            var somme = 0.0, ligne = [Double](repeating: 0, count: p)
            for i in 0..<p {
                let x = Double(i - (p / 2 - 1)) - Double(k) / Double(f), u = x / Double(p / 2)
                let s = x == 0 ? 0.94 : sin(.pi * x * 0.94) / (.pi * x)
                ligne[i] = abs(u) >= 1 ? 0 : s * (0.42 + 0.5 * cos(.pi * u) + 0.08 * cos(2 * .pi * u))
                somme += ligne[i]
            }
            for i in 0..<p { table[k * p + i] = Float(ligne[i] / somme) }
        }
    }
    deinit { son.deallocate(); table.deallocate(); mono.deallocate(); crete.deallocate() }

    // MARK: Le fil de l'écoute

    @inline(__always) func poser(_ i: Int, _ g: Float, _ d: Float) {
        let k = 2 * ((ecrites.load(ordering: .relaxed) + i) & Reserve.masque)
        son[k] = g; son[k + 1] = d
    }
    func valider(_ n: Int) { grain.store(n, ordering: .relaxed); ecrites.store(ecrites.load(ordering: .relaxed) + n, ordering: .releasing) }

    // MARK: Le fil de la sortie

    /// Trames d'avance en ce moment, lissées (pour dire le retard du relais).
    var trames: Double { niveau }

    /// `n` trames pour la sortie ; `pas` : trames du FM-1 par trame de sortie (44 100 / 48 000).
    @inline(__always) func rendre(_ n: Int, pas nominal: Double, _ sortir: (Int, Float, Float) -> Void) {
        let w = ecrites.load(ordering: .acquiring), demi = Reserve.prises / 2, passe = Double(n) * nominal
        let besoin = Int(passe * 1.004) + demi + 2
        let cible = besoin + avance + max(0, grain.load(ordering: .relaxed) - Reserve.bloc) + Int(large)
        let chute = Float(exp(-0.055 * nominal)), montee = Float(nominal / 118)            // éteindre et rallumer : 0,4 et 2,7 ms
        if amorce, w - Int(lu) > Reserve.taille / 2 { amorce = false; gain = 0 }          // sortie restée en plan : on se recale
        if !amorce, w - debut >= cible {
            amorce = true; lu = Double(w - cible); reste = 0; gain = 0; niveau = Double(cible); queue = dernier
        }
        guard amorce else { eteindre(n, chute, sortir); return }

        if w != vues { vues = w; sans = 0 } else { sans += passe }
        var ici = w - Int(lu)
        if reste == 0 {
            if ici < besoin + Reserve.garde { if sans < Reserve.patience { reculer(w, besoin, max(1, passe), nominal) } }
            else if ici > cible + 1300 { avancer(w, cible, nominal) }
            ici = w - Int(lu)
        }
        niveau += (Double(ici) - niveau) * min(0.5, passe / 15000)
        // Une demi-seconde après : si l'avance est remontée de tout le son repassé, rien ne manquait, c'est le Mac qui
        // livrait en retard. On en garde un peu plus (3 ms au plus), rendu en deux minutes.
        if juge > 0 {
            juge -= passe
            if juge <= 0 { if niveau - Double(cible) > 0.7 * remis - 106 { large = min(132, large + 44) }; remis = 0 }
        }
        large = max(0, large - passe * 0.000025)
        // L'horloge du FM-1 dérive de 0,05 % : 0,3 % de correction au plus, inaudible.
        let pas = nominal * (1 + max(-0.003, min(0.003, (niveau - Double(cible)) * 0.00002)))
        for i in 0..<n {
            guard Int(lu) + demi < w, reste == 0 || Int(ancien) + demi < w else {          // plus rien : silence en fondu
                amorce = false; debut = w; vides.add(1, ordering: .relaxed)
                eteindre(n - i, chute) { sortir(i + $0, $1, $2) }
                return
            }
            var (g, d) = lire(lu)
            if reste > 0 {
                let b = 1 - Float(reste) / Float(long), a = 1 - b
                let (ga, da) = lire(ancien)
                g = a * ga + b * g; d = a * da + b * d         // jamais plus fort que les deux
                ancien += pas; reste -= 1
            }
            if gain < 1 {
                gain = min(1, gain + montee)
                queue.0 *= chute; queue.1 *= chute
                g = g * gain + queue.0; d = d * gain + queue.1
            }
            sortir(i, g, d); dernier = (g, d)
            lu += pas
        }
    }

    private func eteindre(_ n: Int, _ chute: Float, _ sortir: (Int, Float, Float) -> Void) {
        for i in 0..<n {
            dernier.0 *= chute; dernier.1 *= chute
            if abs(dernier.0) + abs(dernier.1) < 1e-5 { dernier = (0, 0) }
            sortir(i, dernier.0, dernier.1)
        }
    }

    @inline(__always) private func lire(_ t: Double) -> (Float, Float) {
        let p = Reserve.prises, i = Int(t), f = (t - Double(i)) * Double(Reserve.phases), k = Int(f), r = Float(f - Double(k))
        let c = table + k * p; var g: Float = 0, d: Float = 0, q = i - (p / 2 - 1)
        for j in 0..<p {
            let h = c[j] + (c[j + p] - c[j]) * r, m = 2 * (q & Reserve.masque)
            g += h * son[m]; d += h * son[m + 1]; q += 1
        }
        return (g, d)
    }

    // MARK: Les raccords

    /// Il manque du son : repasser un peu de ce qui vient de sonner, pris là où il ressemble le plus à la suite. Pas un coup
    /// deux fois : le morceau repassé commence après le sommet de la dernière attaque, et le fondu finit avant la prochaine.
    private func reculer(_ w: Int, _ besoin: Int, _ passe: Double, _ nominal: Double) {
        let ici = Int(lu), libre = w - ici - Reserve.bord, vue = min(Reserve.fondu, libre), connu = ici - debut - Reserve.prises
        guard libre >= 16 else { return }                             // trop tard : `rendre` s'éteint en fondu
        // Pas d'autre raccord avant la fin du fondu : il faut de quoi tenir jusque-là.
        let pendant = Int((ceil(Double(vue) / passe) - 1) * passe), manque = besoin + Reserve.garde + 1 + pendant - (w - ici)
        var court = max(Reserve.plusCourt, manque), loin = min(court + Reserve.etendue, connu)
        guard loin > court else { return }                            // trop tôt
        let base = min(loin + Reserve.veille, connu)                  // place de `ici` dans la copie
        copier(ici - base, base + vue)
        let (sommet, apres) = attaques(base, vue), attendre = libre >= besoin + 8
        if apres < 8, attendre { return }                             // le coup part à l'instant : après lui
        var f = max(8, min(vue, apres))
        if sommet >= 0 {
            let permis = base - sommet - 8                            // reculer de plus rejouerait le coup
            if permis > court { loin = min(loin, permis) }
            else {
                f = min(f, max(8, Int(passe)))                        // fini avant le tour suivant : un petit recul suffit
                let peu = max(8, besoin + 28 - (w - ici))             // de quoi tenir jusqu'au tour suivant
                if permis > peu { loin = permis; court = peu - 1 }
                else if attendre { return }                           // le coup sonne encore : on attend le tour d'après
                else if permis > 8 { loin = permis; court = permis - 1 }
            }
        }
        let place = chercher(reference: base, premier: base - loin, dernier: base - court, trames: f)
        remis += Double(base - place)
        raccorder(Double(ici - base + place) + (lu - Double(ici)), f, nominal)
    }
    /// Trop d'avance (l'écoute a pris un paquet de retard d'un coup) : sauter en avant, de la même façon, jamais par-dessus une attaque.
    private func avancer(_ w: Int, _ cible: Int, _ nominal: Double) {
        let ici = Int(lu), f = Reserve.fondu, base = min(Reserve.veille, ici - debut - Reserve.prises)
        guard base > 0 else { return }
        var loin = min(w - ici - cible, Reserve.plusCourt + Reserve.etendue)
        copier(ici - base, base + loin + f)
        let coup = attaques(base, loin + f).apres
        if coup < loin + f { loin = min(loin, coup - f - 8) }         // le fondu finit avant le coup
        guard loin > Reserve.plusCourt else { return }                // on attend qu'il soit passé
        let place = chercher(reference: base, premier: base + Reserve.plusCourt, dernier: base + loin, trames: f)
        raccorder(Double(ici - base + place) + (lu - Double(ici)), f, nominal)
    }
    private func raccorder(_ t: Double, _ f: Int, _ nominal: Double) {
        ancien = lu; lu = t; long = max(1, Int(Double(f) / nominal)); reste = long
        juge = 22050
        raccords.add(1, ordering: .relaxed)
    }
    private func copier(_ depuis: Int, _ n: Int) {
        for i in 0..<n { let k = 2 * ((depuis + i) & Reserve.masque); mono[i] = son[k] + son[k + 1] }
    }
    /// Une attaque : presque deux fois plus fort que tout ce qui sonnait 2 à 15 ms avant (plus d'une demi-période d'un grave tenu).
    /// Rend la fin du sommet de la dernière commencée avant `ici` (-1 : aucune ; il peut être après `ici`), et la distance de
    /// la première qui commence après (très loin s'il n'y en a pas).
    private func attaques(_ ici: Int, _ suite: Int) -> (sommet: Int, apres: Int) {
        let p = 8, n = (ici + suite) / p
        var sommet = -1, haut: Float = 0, depart = -1000
        for k in 0..<n {
            var h: Float = 0
            for i in (k * p)..<(k * p + p) { h = max(h, abs(mono[i])) }
            crete[k] = h
            guard k > 12 else { continue }
            var avant: Float = 0.005
            for q in max(0, k - Reserve.veille / p)..<(k - 12) { avant = max(avant, crete[q]) }
            guard h > 1.8 * avant else { continue }
            if k * p - depart > 200 {                                 // une nouvelle attaque
                if k * p >= ici { return (sommet, k * p - ici) }
                depart = k * p; haut = 0
            }
            if h > haut { haut = h; sommet = k * p + p }              // elle monte encore
        }
        return (sommet, .max)
    }
    /// Entre `premier` et `dernier` (places dans la copie), celle dont les `trames` trames s'écartent le moins de celles de
    /// `reference`, à peine pénalisée par la distance.
    private func chercher(reference: Int, premier: Int, dernier: Int, trames f: Int) -> Int {
        let x = mono + reference
        var ea: Float = 1e-9, eb: Float = 0, mieux = -Float.infinity, place = premier
        for i in 0..<f { ea += x[i] * x[i]; eb += mono[premier + i] * mono[premier + i] }
        for q in premier..<max(premier + 1, dernier) {
            let m = mono + q
            var s: Float = 0
            for i in 0..<f { s += x[i] * m[i] }
            let note = (2 * s - eb) / ea - Float(abs(q - reference)) * Reserve.distance
            if note > mieux { mieux = note; place = q }
            eb += m[f] * m[f] - m[0] * m[0]
        }
        return place
    }
}
