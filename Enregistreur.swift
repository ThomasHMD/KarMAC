// « Enregistrer le son » : un IOProc à part, sur la même écoute que le relais (sans gain ; Ecoute.swift), et les appels
// `wav.*` du pont. Le son et les fichiers : Prise.swift. La page mène le « piste par piste » (ihm/composants/wav.js).
import AppKit
import AVFoundation
import CoreAudio
import Synchronization

private let limite = 3600.0                            // secondes au plus
private let marge: Int64 = 300_000_000                 // octets laissés libres sur le disque

private final class Contexte {
    let anneau: Anneau, gardes: Int
    let depart = Atomic<UInt64>(0)                     // heure machine du premier échantillon
    var trous: Trous                                   // pour l'écho de l'arrêt (Ecoute.swift)
    init(_ a: Anneau, taux: Int) {
        anneau = a; gardes = a.canaux; trous = Trous(taux: taux, voies: a.canaux)
    }
    deinit { trous.rendre() }
}

// Fil audio : ni allocation, ni verrou, ni appel système.
private let lecteur: AudioDeviceIOProc = { _, _, entree, heure, sortie, _, client in
    taire(UnsafeMutableAudioBufferListPointer(sortie))
    guard let client else { return noErr }
    Unmanaged<Contexte>.fromOpaque(client)._withUnsafeGuaranteedRef { c in
        let src = UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: entree))
        guard let premier = canal(src, 0), premier.trames > 0 else { return }
        let n = premier.trames
        if c.depart.load(ordering: .relaxed) == 0 { c.depart.store(heure.pointee.mHostTime, ordering: .releasing) }
        guard c.anneau.place(n) else { return }
        // Le FM-1 livre un seul flux entrelacé ; un autre arrangement s'enregistre tel quel.
        let filtre = c.gardes <= premier.pas && n <= Trous.place
        if filtre {
            var trous = c.trous
            trous.bloc(n, heure.pointee.mHostTime) { premier.p[$0 * premier.pas + $1] }
            c.trous = trous
        }
        for k in 0..<c.gardes {
            guard let s = canal(src, k) else { return }
            c.anneau.poser(k, s.p, pas: s.pas, trames: min(n, s.trames), volumes: filtre ? c.trous.volumes : nil)
        }
        c.anneau.valider(n)
    }
    return noErr
}

/// Une écoute du FM-1 : l'appareil, son IOProc et son brut.
final class Capture {
    let appareil: AudioObjectID, entrees: Int, taux: Int, brut: Brut, nom: String
    private let contexte: Contexte, ecoute: Ecoute

    init(_ fm: Appareil, temp: URL, nom: String) throws {
        appareil = fm.id; entrees = fm.entrees; self.nom = nom
        ecoute = try Ecoute(fm)
        taux = Int(ecoute.taux.rounded())
        guard taux > 0 else { throw PanneWav(message: "Le Mac n’arrive pas à écouter le FM-1.") }
        brut = try Brut(temp.appendingPathComponent(nom), canaux: Wav.gardes(fm.entrees), capacite: taux * 10)
        contexte = Contexte(brut.anneau, taux: taux)
        do { try ecoute.ouvrir(lecteur, Unmanaged.passUnretained(contexte).toOpaque()) } catch { arreter(); throw error }
    }

    var heure: UInt64 { contexte.depart.load(ordering: .acquiring) }
    var secondes: Double { Double(brut.trames) / Double(taux) }
    var perdues: Int { brut.anneau.perdues }
    /// La trame entendue à cette heure machine.
    func trame(_ h: UInt64) -> Int {
        let ns = Double(AudioConvertHostTimeToNanos(h)) - Double(AudioConvertHostTimeToNanos(heure))
        return max(0, Int((ns * Double(taux) / 1e9).rounded()))
    }
    /// L'appareil est toujours là, avec les mêmes canaux.
    var intact: Bool {
        lire(appareil, kAudioDevicePropertyDeviceIsAlive, UInt32(0)) != 0
            && canaux(appareil, kAudioDevicePropertyScopeInput) == entrees
    }

    /// À la même cadence.
    var aCadence: Bool { Int(lire(appareil, kAudioDevicePropertyNominalSampleRate, Float64(0)).rounded()) == taux }

    /// Arrête l'écoute puis finit le brut.
    func arreter() {
        ecoute.fermer()
        brut.fermer()
    }
}

/// L'état de l'enregistrement, tenu sur le fil principal ; les fichiers se fabriquent sur `file`.
final class Enregistreur {
    enum Mode: String { case direct, serie, calcul }
    private(set) var mode: Mode?
    let file = DispatchQueue(label: "fm1.wav")
    /// Essais (à la souris, ou paquet de développement avec FM1_DOSSIER) : les prises et leurs bruts vont là.
    private var essai = essaiSouris || paquetDev && environnement["FM1_DOSSIER"] != nil
        ? URL(fileURLWithPath: environnement["FM1_DOSSIER"] ?? NSTemporaryDirectory()).appendingPathComponent("wav") : nil
    static let reglageDossier = "dossierWav"           // UserDefaults : le chemin choisi ; absent, `parDefaut`
    static let parDefaut = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Music/FM-1/Enregistrements")
    private static let travail = FileManager.default.homeDirectoryForCurrentUser
        .appendingPathComponent("Library/Application Support/\(Bundle.main.bundleIdentifier ?? uidFm1)/en-cours")
    var lieu: Lieu {
        if let essai { return Lieu(choisi: nil, defaut: essai, travail: essai.appendingPathComponent(".en-cours")) }
        let choisi = UserDefaults.standard.string(forKey: Self.reglageDossier).flatMap { $0.hasPrefix("/") ? URL(fileURLWithPath: $0) : nil }
        return Lieu(choisi: choisi, defaut: Self.parDefaut, travail: Self.travail)
    }
    /// Le réglage, même quand son disque manque : `lieu.reel()` dit où ça va vraiment.
    var dossierLisible: String { let l = lieu; return Lieu.lisible(l.choisi ?? l.defaut) }
    private(set) var capture: Capture?
    private var calcul: Calcul?, blocsEnFile = 0, dernierBloc = 0.0
    private var temp: URL?, prise: Prise?, disques: [URL] = []           // où la place est surveillée
    private var clock = Date(), dernieresTrames = 0, avance = Date(), cadenceVue = Date(), disqueVu = Date.distantPast
    private(set) var ecritures = 0                     // fabrications en cours
    private(set) var numero = 0, dernier: [String: Any]?
    private(set) var coupure: String?                  // ce qui a coupé un « piste par piste » (débranché, fermeture…)
    private var pertes: String?, octetsPasses: Int64 = 0
    var changement: () -> Void = {}

    var occupe: Bool { mode != nil || ecritures > 0 }
    var secondes: Int { mode == .direct ? Int(capture?.secondes ?? 0) : 0 }

    /// `octets` : la place qu'il faudra, quand elle est connue d'avance.
    private func neuf(dossier: Bool, octets: Int64 = 0) throws {
        let lieu = lieu, (but, _) = lieu.reel()
        do { temp = try Wav.preparer(lieu.travail) }
        catch { throw PanneWav(message: "Impossible d’écrire dans \(Lieu.enClair(lieu.travail)).") }
        if but.path == lieu.defaut.path { try? FileManager.default.createDirectory(at: but, withIntermediateDirectories: true) }
        guard Lieu.refus(but) == nil else { jeter(); throw PanneWav(message: "Impossible d’écrire dans \(Lieu.enClair(but)).") }
        disques = Lieu.memeVolume(lieu.travail, but) ? [lieu.travail] : [lieu.travail, but]
        if let d = disques.first(where: { Lieu.libre($0) < marge + octets }) { jeter(); throw PanneWav(message: Lieu.plein(d) + ".") }
        prise = Prise(base: Wav.base(), taux: 0, dossier: dossier, voies: [])
        coupure = nil; pertes = nil; octetsPasses = 0
    }
    private func libre() -> Int64 { disques.map(Lieu.libre).min() ?? .max }
    private func ecouter(_ fm: Appareil, _ nom: String) throws {
        capture = try Capture(fm, temp: temp!, nom: nom)
        dernieresTrames = 0; avance = Date(); cadenceVue = Date()
    }
    /// Arrête tout et efface le dossier de travail.
    private func jeter() {
        capture?.arreter(); capture = nil
        if let calcul, let temp {                      // un bloc est peut-être en train de s'écrire
            calcul.abandonner()
            file.async { calcul.fermer(); try? FileManager.default.removeItem(at: temp) }
        } else if let temp { try? FileManager.default.removeItem(at: temp) }
        calcul = nil; temp = nil; prise = nil; mode = nil
    }

    // MARK: Ce que je joue

    func direct(_ fm: Appareil, noms: [String], dossier essai: URL? = nil) throws {
        guard !occupe else { throw PanneWav(message: "Un enregistrement est déjà en cours.") }
        if let essai { self.essai = essai }
        try neuf(dossier: fm.entrees >= 6)
        do {
            try ecouter(fm, "direct.brut")
            prise!.taux = capture!.taux
            prise!.voies = Wav.voies(brut: "direct.brut", entrees: fm.entrees, noms: noms)
            try Wav.noter(prise!, temp!)               // dès le départ : une coupure ne perd rien
        } catch { jeter(); throw error }
        mode = .direct
        changement()
    }

    // MARK: Piste par piste

    func serie() throws {
        guard !occupe else { throw PanneWav(message: "Un enregistrement est déjà en cours.") }
        try neuf(dossier: true)
        do { try Wav.noter(prise!, temp!) }            // dès le départ : appli tuée, la reprise sait quoi faire du brut
        catch { jeter(); throw error }
        mode = .serie
        changement()
    }
    func passe(_ fm: Appareil) throws {
        guard mode == .serie, capture == nil, coupure == nil else { throw PanneWav(message: coupure ?? "Enregistrement annulé.") }
        guard fm.entrees < 6 else { throw PanneWav(message: "Le FM-1 est passé sur STEMS.") }
        try ecouter(fm, "passe-\(prise!.voies.count + 1).brut")
        // Un seul taux pour tous les fichiers de la prise : à une autre cadence, un passage sortirait faux.
        if let c = capture, !prise!.voies.isEmpty, c.taux != prise!.taux {
            c.arreter(); capture = nil
            throw PanneWav(message: "Le FM-1 a changé de cadence en route (\(c.taux) Hz au lieu de \(prise!.taux) Hz).")
        }
        prise!.taux = capture!.taux
    }
    /// La passe est entière : elle sera un fichier, coupé à l'heure du départ envoyé à la machine.
    func garderPasse(_ nom: String, depart: UInt64, arret: UInt64) throws {
        guard mode == .serie, let c = capture else { throw PanneWav(message: coupure ?? "Enregistrement annulé.") }
        c.arreter(); capture = nil
        if c.brut.panne { throw PanneWav(message: "Le disque est plein.") }
        var v = Wav.voies(brut: c.nom, entrees: c.entrees, noms: [])[0]
        v.nom = Wav.propre(nom)
        v.debut = c.trame(depart)
        v.duree = max(0, c.trame(arret) - v.debut!)
        prise!.voies.append(v)
        if c.perdues > 0 { pertes = "Une partie du son a été perdue (le Mac était trop occupé)." }
        octetsPasses += Int64(c.brut.trames) * Int64(c.brut.anneau.canaux) * 4
        try Wav.noter(prise!, temp!)
    }

    // MARK: Un son calculé par la page (ni FM-1 ni micro)

    /// `voies` : un fichier pour chacune, dans un dossier ; aucune : un seul fichier.
    func calculer(_ nom: String, taux: Int, canaux: Int, trames: Int, voies: [String] = []) throws {
        guard !occupe else { throw PanneWav(message: "Un enregistrement est déjà en cours.") }
        try Calcul.verifier(taux: taux, canaux: canaux, trames: trames, voies: voies)
        try neuf(dossier: !voies.isEmpty, octets: Calcul.place(trames: trames, canaux: canaux, voies: voies.count))
        do { calcul = try Calcul(temp!, nom: nom, taux: taux, canaux: canaux, trames: trames, voies: voies) } catch { jeter(); throw error }
        mode = .calcul; blocsEnFile = 0; dernierBloc = ProcessInfo.processInfo.systemUptime
        changement()
    }
    /// Décodé et écrit sur `file`, dans l'ordre d'arrivée ; `fin` quand c'est fait. Un bloc refusé abandonne tout.
    func bloc(_ base64: String, _ fin: @escaping (String?) -> Void) throws {
        guard mode == .calcul, let c = calcul else { throw PanneWav(message: coupure ?? "Enregistrement annulé.") }
        blocsEnFile += 1
        file.async { [self] in
            var panne: String?
            do { try c.ajouter(base64) } catch { panne = (error as? PanneWav)?.message ?? error.localizedDescription }
            DispatchQueue.main.async { [self] in
                if calcul === c {
                    blocsEnFile -= 1; dernierBloc = ProcessInfo.processInfo.systemUptime
                    if let panne { abandonnerCalcul(panne) }
                }
                fin(panne)
            }
        }
    }
    func finirCalcul(_ rendu: @escaping ([String: Any]) -> Void) throws {
        guard mode == .calcul, let c = calcul, let temp else { throw PanneWav(message: coupure ?? "Enregistrement annulé.") }
        calcul = nil; self.temp = nil; prise = nil; mode = nil
        fabriquer(temp, muet: "Rien ne s’entend : aucun fichier n’est gardé.", avant: c.finir, rendu)
    }
    /// Le calcul s'arrête là, rien n'est gardé ; l'appel suivant de la page reçoit `cause`.
    func abandonnerCalcul(_ cause: String) {
        guard mode == .calcul else { return }
        jeter()
        coupure = cause
        changement()
    }

    // MARK: Fin

    /// Le « piste par piste » s'arrête là : la passe en cours est abandonnée, celles d'avant restent. La page finit.
    func couper(_ cause: String) {
        guard mode == .serie, coupure == nil else { return }
        coupure = cause
        capture?.arreter(); capture = nil
        changement()
    }

    func annuler() {
        guard mode != nil else { return }
        jeter(); changement()
    }

    /// Arrête l'écoute et fabrique les fichiers. `rendu` : {nom, duree, avis?} ou {erreur}.
    func terminer(avis: String? = nil, rendu: (([String: Any]) -> Void)? = nil) {
        guard let quoi = mode, quoi != .calcul, let temp, let prise else { rendu?(["erreur": "Rien à enregistrer."]); return }
        let c = capture
        c?.arreter()
        if quoi == .direct, let c, c.perdues > 0 { pertes = "Une partie du son a été perdue (le Mac était trop occupé)." }
        let avis = avis ?? coupure ?? pertes
        capture = nil; self.temp = nil; self.prise = nil; mode = nil
        if prise.voies.isEmpty {
            fabriquer(temp, muet: "", avant: { throw PanneWav(message: avis ?? "Rien n’a été enregistré.") }, rendu)
            return
        }
        fabriquer(temp, avis: avis, muet: (avis.map { $0 + " " } ?? "") + "Rien entendu : le MASTER du FM-1 est sans doute à zéro, ou USB AUDIO est sur MASTER. Rien n’est gardé.", rendu)
    }

    /// Les bruts de `temp` deviennent des fichiers, sur `file`. `avant` : un dernier contrôle ; il refuse, rien n'est gardé.
    private func fabriquer(_ temp: URL, avis: String? = nil, muet: String, avant: (() throws -> Void)? = nil, _ rendu: (([String: Any]) -> Void)?) {
        ecritures += 1
        changement()
        let lieu = lieu
        file.async { [self] in
            var r: [String: Any], pret = false
            do {
                try avant?(); pret = true
                if let f = try Wav.fabriquer(temp, dans: lieu) {
                    r = ["nom": f.nom, "duree": f.secondes, "gain": f.gainDb, "fichiers": f.fichiers, "chemin": f.url.path]
                    let dits = [avis, f.avis].compactMap { $0 }
                    if !dits.isEmpty { r["avis"] = dits.joined(separator: " ") }
                } else { r = ["erreur": muet] }
            } catch {
                NSLog("wav : %@", "\(error)")
                if !pret {
                    try? FileManager.default.removeItem(at: temp)
                    r = ["erreur": (error as? PanneWav)?.message ?? "Le fichier n’a pas pu être écrit (disque plein ?). Rien n’est gardé."]
                } else { r = ["erreur": "Le fichier n’a pas pu être écrit (disque plein ?). Libère de la place : il sera fini à la prochaine ouverture de l’appli."] }
            }
            DispatchQueue.main.async { [self] in
                ecritures -= 1
                rendu?(r)
                changement()
            }
        }
    }

    /// Le résultat d'une prise en direct, dit à la page une fois.
    func dire(_ r: [String: Any]) {
        numero += 1
        dernier = r.merging(["n": numero]) { a, _ in a }
        changement()
    }

    /// Quatre fois par seconde au moins : fin du FM-1, disque, limite d'une heure, page qui ne calcule plus.
    func surveiller() {
        if mode == .calcul, blocsEnFile == 0, ProcessInfo.processInfo.systemUptime - dernierBloc > Calcul.patience {      // veille non comptée
            abandonnerCalcul("Le calcul s’est arrêté en route : rien n’est gardé. Recommence.")
        }
        guard let c = capture else { return }
        if c.brut.trames != dernieresTrames { dernieresTrames = c.brut.trames; avance = Date() }
        var cause: String?
        // Une autre appli peut imposer 48 kHz un instant avant que 44,1 soit reposé : seul un changement qui dure coupe.
        if c.aCadence { cadenceVue = Date() }
        if !c.intact || Date().timeIntervalSince(cadenceVue) > 2 { cause = "Le FM-1 a été débranché ou son réglage son a changé." }
        else if Date().timeIntervalSince(avance) > 2 { cause = "Le FM-1 ne répond plus." }
        else if c.brut.panne { cause = "Le disque est plein." }
        else if c.secondes >= limite { cause = "Arrêté au bout d’une heure, la limite." }
        else if Date().timeIntervalSince(disqueVu) > 1 {
            disqueVu = Date()
            // La place des fichiers à fabriquer reste gardée : à peu près celle du brut.
            let brut = Int64(c.brut.trames) * Int64(c.brut.anneau.canaux) * 4
            if libre() < marge + brut + brut / 5 + octetsPasses { cause = "Le disque est presque plein." }
        }
        guard let cause else { return }
        if mode == .direct {
            terminer(avis: cause) { [self] r in dire(r) }
        } else { couper(cause) }
    }

    /// Fermeture de l'appli : ce qui a été joué est fini avant de sortir ; un son calculé incomplet se jette.
    func clore() {
        if mode == .calcul { jeter() } else if mode != nil { terminer() }
        file.sync {}
    }

    /// À l'ouverture : les prises qu'une coupure a laissées sont finies.
    func reprendre() {
        let lieu = lieu
        ecritures += 1
        file.async { [self] in
            let retrouvees = Wav.reprendre(lieu)
            DispatchQueue.main.async { [self] in
                ecritures -= 1
                if let f = retrouvees.last { dire(["nom": f.nom, "duree": f.secondes, "avis": "C’est une prise interrompue, retrouvée." + (f.avis.map { " " + $0 } ?? "")]) }
            }
        }
    }

    // MARK: Le dossier

    /// Le choix se fait dans le panneau de macOS ; il est essayé tout de suite, disque et autorisation compris.
    func choisirDossier(_ fenetre: NSWindow, _ fin: @escaping (Any?, String?) -> Void) {
        let p = NSOpenPanel()
        p.canChooseFiles = false; p.canChooseDirectories = true; p.canCreateDirectories = true; p.allowsMultipleSelection = false
        p.message = "Où mettre les enregistrements ?"; p.prompt = "Choisir"
        p.directoryURL = lieu.reel().dossier
        p.beginSheetModal(for: fenetre) { [self] r in
            guard r == .OK, let u = p.url else { fin(["annule": true], nil); return }
            DispatchQueue.global(qos: .userInitiated).async { [self] in
                let refus = Lieu.essayer(u)
                DispatchQueue.main.async { [self] in
                    if let refus { fin(nil, refus + "."); return }
                    guard !occupe else { fin(nil, "Un enregistrement est en cours : attends la fin, puis recommence."); return }
                    if u.path == Self.parDefaut.path { UserDefaults.standard.removeObject(forKey: Self.reglageDossier) }
                    else { UserDefaults.standard.set(u.path, forKey: Self.reglageDossier) }
                    fin(["dossier": dossierLisible], nil)
                }
            }
        }
    }
}

// MARK: - Les appels du pont

extension Appli {
    /// Ce que la page reçoit dans `etat`.
    func etatWav() -> [String: Any] {
        ["possible": fmAudio, "stems": fmEntrees >= 6, "mode": enregistreur.mode?.rawValue ?? NSNull() as Any,
         "secondes": enregistreur.secondes, "ecrit": enregistreur.ecritures > 0, "dossier": enregistreur.dossierLisible,
         "fini": enregistreur.dernier ?? NSNull() as Any]
    }

    private func fm1() throws -> Appareil {
        if (dev && !essaiSouris) || capture { throw Panne(message: "Essai : pas d’enregistrement.") }
        guard let fm = appareils().first(where: estFM1), vraiFm else { throw Panne(message: "Branche le FM-1.") }
        return fm
    }

    /// macOS demande le micro la première fois, y compris quand le son reste sur le FM-1.
    private func avecMicro(_ fin: @escaping (Any?, String?) -> Void, _ fait: @escaping () throws -> Void) {
        // Le paquet de développement n'a pas le micro, sauf lancé par le parcours : celui du terminal.
        if (dev && !essaiSouris) || capture { fin(nil, "Essai : pas d’enregistrement."); return }
        AVCaptureDevice.requestAccess(for: .audio) { ok in
            DispatchQueue.main.async {
                if !ok { fin(nil, "Micro refusé : autorise KarMAC - FM1 dans Réglages Système > Confidentialité > Micro, puis recommence."); return }
                do { try fait() } catch { fin(nil, (error as? PanneWav)?.message ?? (error as? Panne)?.message ?? error.localizedDescription) }
            }
        }
    }

    /// Attend (sans bloquer) que `pret` soit vrai ; au bout de `delai`, `fait(false)`. Une série coupée : erreur.
    private func attendre(_ delai: Double, _ fin: @escaping (Any?, String?) -> Void, _ pret: @escaping () -> Bool, _ fait: @escaping (Bool) -> Void) {
        let limite = Date().addingTimeInterval(delai)
        func voir() {
            guard enregistreur.mode == .serie, enregistreur.capture != nil else { fin(nil, enregistreur.coupure ?? "Enregistrement annulé."); return }
            let oui = pret()
            if oui || Date() > limite { fait(oui); return }
            RunLoop.main.add(Timer(timeInterval: 0.05, repeats: false) { _ in voir() }, forMode: .common)
        }
        voir()
    }

    func appelerWav(_ nom: String, _ a: [String: Any], _ fin: @escaping (Any?, String?) -> Void) throws {
        func oui() { publier(); fin([:], nil) }
        switch nom {
        case "wav.direct":
            let noms = a["noms"] as? [String] ?? []
            avecMicro(fin) { [self] in try enregistreur.direct(try fm1(), noms: noms); oui() }
        case "wav.arreter":
            guard enregistreur.mode == .direct else { oui(); return }
            enregistreur.terminer { [self] r in enregistreur.dire(r) }
            oui()
        case "wav.serie.debut":
            avecMicro(fin) { [self] in
                let fm = try fm1()
                guard fm.entrees < 6 else { throw Panne(message: "Le FM-1 est réglé sur STEMS : « Ce que je joue » sépare déjà les pistes.") }
                guard fmMidi else { throw Panne(message: "Branche le FM-1.") }
                try enregistreur.serie(); oui()
            }
        case "wav.passe.debut":
            guard let n = a["impulsions"] as? Int, n > 0, n < 1_000_000 else { throw Panne(message: "passe : impulsions manquantes") }
            midi.arreterApres(n)
            try enregistreur.passe(try fm1())
            // La queue de la passe d'avant doit s'être tue.
            attendre(8, fin, { [self] in
                guard let c = enregistreur.capture, c.heure != 0 else { return false }
                return c.brut.calmes(0.001) >= c.taux * 2 / 5
            }) { [self] _ in
                if enregistreur.capture?.heure == 0 { fin(nil, "Le Mac n’arrive pas à écouter le FM-1.") } else { oui() }
            }
        case "wav.passe.jouer":
            let titre = a["nom"] as? String ?? "Piste"
            guard let debut = enregistreur.capture?.heure else { throw Panne(message: enregistreur.coupure ?? "Enregistrement annulé.") }
            attendre(3, fin, { [self] in midi.lectureFaite().depart > debut }) { [self] parti in
                guard parti else { fin(nil, "Le FM-1 n’a pas démarré."); return }
                attendre(3600, fin, { [self] in !midi.lectureFaite().lance }) { [self] _ in
                    let l = midi.lectureFaite()
                    joue = false; publier()
                    let depuis = Date()
                    // La traîne : une seconde sous -60 dB de la crête, douze secondes au plus.
                    attendre(12, fin, { [self] in
                        guard let c = enregistreur.capture else { return false }
                        return Date().timeIntervalSince(depuis) > 0.5 && c.brut.calmes(max(c.brut.crete * 0.001, 2e-5)) >= c.taux
                    }) { [self] _ in
                        do { try enregistreur.garderPasse(titre, depart: l.depart, arret: l.arret); oui() }
                        catch { fin(nil, (error as? PanneWav)?.message ?? error.localizedDescription) }
                    }
                }
            }
        case "wav.serie.fin":
            guard enregistreur.mode == .serie else { throw Panne(message: "Enregistrement annulé.") }
            midi.arreterApres(0)
            enregistreur.terminer(avis: a["avis"] as? String) { r in
                if let e = r["erreur"] as? String { fin(nil, e) } else { fin(r, nil) }
            }
        case "wav.annuler":
            if enregistreur.mode != .calcul { midi.arreterApres(0) }
            enregistreur.annuler(); oui()
        case "wav.calcul.debut":
            guard let titre = a["nom"] as? String, let taux = a["taux"] as? Int, let canaux = a["canaux"] as? Int, let trames = a["trames"] as? Int
            else { throw Panne(message: "wav.calcul : nom, taux, canaux ou trames manquants") }
            try enregistreur.calculer(titre, taux: taux, canaux: canaux, trames: trames, voies: a["voies"] as? [String] ?? []); oui()
        case "wav.calcul.bloc":
            guard let octets = a["octets"] as? String else { throw Panne(message: "wav.calcul : octets manquants") }
            try enregistreur.bloc(octets) { panne in if let panne { fin(nil, panne) } else { fin([:], nil) } }
        case "wav.calcul.fin":
            try enregistreur.finirCalcul { r in
                if let e = r["erreur"] as? String { fin(nil, e) } else { fin(r, nil) }
            }
        case "wav.dossier.choisir":
            if essaiSouris { throw Panne(message: "refusé pendant un essai") }
            if dialogue { throw Panne(message: "un panneau de fichier est déjà ouvert") }
            if enregistreur.occupe { throw Panne(message: "Un enregistrement est en cours : attends la fin, puis recommence.") }
            dialogue = true
            enregistreur.choisirDossier(panneau.fenetre) { [self] r, e in dialogue = false; publier(); fin(r, e) }
        case "wav.prises":
            let lieu = enregistreur.lieu
            DispatchQueue.global(qos: .userInitiated).async {
                let l = Wav.prises(lieu.reel().dossier)
                DispatchQueue.main.async { fin(l, nil) }
            }
        case "wav.montrer":
            let quoi = a["nom"] as? String ?? ""
            guard !quoi.contains("/"), !quoi.hasPrefix(".") else { throw Panne(message: "nom refusé") }
            if capture || essaiSouris { oui(); return }
            // Une prise faite sans le disque choisi est restée dans le dossier par défaut.
            let lieu = enregistreur.lieu, (dossier, _) = lieu.reel()
            let url = [dossier, lieu.defaut].map { $0.appendingPathComponent(quoi) }.first { FileManager.default.fileExists(atPath: $0.path) }
            if !quoi.isEmpty, let url { NSWorkspace.shared.activateFileViewerSelecting([url]) }
            else {
                if dossier.path == lieu.defaut.path { try FileManager.default.createDirectory(at: dossier, withIntermediateDirectories: true) }
                NSWorkspace.shared.open(dossier)
            }
            oui()
        default: throw Panne(message: "appel inconnu : \(nom)")
        }
    }
}

// MARK: - `--essai-wav <secondes> <dossier>` : le vrai FM-1, sans rien lui envoyer

func essaiWav(_ secondes: Double, _ dossier: URL) -> Int32 {
    var permis: Bool?
    AVCaptureDevice.requestAccess(for: .audio) { permis = $0 }
    while permis == nil { RunLoop.main.run(until: Date().addingTimeInterval(0.05)) }
    guard permis == true else { print("Micro refusé à ce terminal : Réglages Système > Confidentialité > Micro."); return 3 }
    guard let fm = appareils().first(where: estFM1) else { print("FM-1 introuvable"); return 2 }
    let e = Enregistreur()
    var resultat: [String: Any]?
    do { try e.direct(fm, noms: ["Acid", "Elements", "Plaits"], dossier: dossier) }
    catch { print((error as? PanneWav)?.message ?? "\(error)"); return 1 }
    let c = e.capture!
    print("\(fm.nom) : \(fm.entrees) canaux, \(c.taux) Hz. \(secondes) s, joue maintenant.")
    let fin = Date().addingTimeInterval(secondes)
    while Date() < fin && e.mode != nil { RunLoop.main.run(until: Date().addingTimeInterval(0.1)); e.surveiller() }
    print("trames \(c.brut.trames) (\(String(format: "%.2f", c.secondes)) s) | crête \(c.brut.crete) | perdues \(c.perdues) | heure du premier échantillon \(c.heure)")
    if e.mode != nil { e.terminer { resultat = $0 } }         // sinon arrêté de lui-même : le résultat arrive dans `dernier`
    let limite = Date().addingTimeInterval(120)
    while resultat == nil && e.dernier == nil && Date() < limite { RunLoop.main.run(until: Date().addingTimeInterval(0.1)) }
    guard let r = resultat ?? e.dernier else { print("pas de résultat"); return 1 }
    if let erreur = r["erreur"] as? String { print(erreur); return 1 }
    print("\(r["chemin"] ?? "") | \(r["fichiers"] ?? []) | \(String(format: "%.2f", r["duree"] as? Double ?? 0)) s | gain \(String(format: "%.1f", r["gain"] as? Double ?? 0)) dB \(r["avis"] as? String ?? "")")
    return 0
}
