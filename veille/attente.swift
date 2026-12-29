// Pendant une mise à jour de KARMA le FM-1 disparaît (il redémarre en « Felucca Update », un autre identifiant USB),
// puis revient : l'appli ne doit pas se rouvrir avant, elle parlerait au synthé pendant l'écriture. Sans effet de
// bord : essais/maj-veille.swift.

struct Attente: Equatable {
    let debut: Double              // secondes depuis 1970
    var disparu = false
    var revenu: Double?
}

enum Suite { case attendre, rouvrir, abandonner }

let attenteStable = 20.0, attenteMax = 900.0

func suite(_ a: inout Attente, present: Bool, maintenant: Double) -> Suite {
    if maintenant - a.debut > attenteMax { return .abandonner }
    if !present { a.disparu = true; a.revenu = nil; return .attendre }
    guard a.disparu else { return .attendre }
    let depuis = a.revenu ?? maintenant
    a.revenu = depuis
    return maintenant - depuis >= attenteStable ? .rouvrir : .attendre
}
