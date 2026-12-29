// La décision de la veille pendant une mise à jour (veille/attente.swift), sans matériel ni fichier : lancé par maj-karma.mjs.
@main struct Essai {
    static func main() {
        var rates = 0, faits = 0
        func dit(_ quoi: String, _ ok: Bool) { faits += 1; if !ok { rates += 1; print("✗   \(quoi)") } }
        /// Une histoire : (seconde, FM-1 présent) ; rend la première décision qui n'est pas « attendre » et sa seconde.
        func jouer(_ presence: (Int) -> Bool, jusqua: Int = 1200) -> (Suite, Int) {
            var a = Attente(debut: 0)
            for t in 0...jusqua {
                let s = suite(&a, present: presence(t), maintenant: Double(t))
                if s != .attendre { return (s, t) }
            }
            return (.attendre, jusqua)
        }
        // installation ordinaire : branché, parti de 30 à 119 s (chargeur et écriture), revenu
        dit("rouvre 20 s après le retour", jouer { $0 < 30 || $0 >= 120 } == (.rouvrir, 140))
        dit("tant qu'il n'est pas parti, rien, puis abandon au bout de 15 min", jouer { _ in true } == (.abandonner, 901))
        dit("un retour bref ne suffit pas : le délai repart", jouer { $0 < 10 || ($0 >= 40 && $0 < 55) || $0 >= 70 } == (.rouvrir, 90))
        dit("19 s de retour puis reparti : toujours rien à 70 s", jouer({ $0 < 10 || ($0 >= 40 && $0 < 59) }, jusqua: 70).0 == .attendre)
        dit("jamais revenu : abandon", jouer { $0 < 10 } == (.abandonner, 901))
        var a = Attente(debut: 0, disparu: true)                 // veille relancée : l'absence déjà vue est retenue
        dit("absence retenue par la marque", suite(&a, present: true, maintenant: 5) == .attendre && suite(&a, present: true, maintenant: 25) == .rouvrir)
        print("\(faits - rates) / \(faits)")
        if rates > 0 { fatalError("veille") }
    }
}
