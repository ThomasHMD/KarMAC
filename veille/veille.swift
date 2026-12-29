// Lanceur du branchement à chaud. launchd le démarre quand le FM-1 apparaît sur l'USB : il prend
// l'événement, ouvre l'appli sans la mettre au premier plan, puis s'arrête. Une exception : si l'utilisateur a
// quitté l'appli lui-même, il reste tant que le FM-1 est branché, et ne « réarme » l'ouverture qu'après
// un vrai débranchement (un redémarrage de la machine ou un réveil du Mac ne rouvre pas).
import Foundation
import IOKit
import XPC

// …/KarMAC - FM1.app/Contents/MacOS/FM-1-veille
let appli = URL(fileURLWithPath: Bundle.main.executablePath!).deletingLastPathComponent()
    .deletingLastPathComponent().deletingLastPathComponent()
let identifiant = Bundle.main.bundleIdentifier ?? "local.fm1-relais"
let marque = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Caches/\(identifiant).quittee")
let absenceVraie: UInt64 = 10                  // secondes débranché pour que l'appli se rouvre
/// Essai du paquet de développement : le FM-1 est « branché » tant que ce fichier existe.
let fauxBranchement = identifiant.hasSuffix(".dev") ? ProcessInfo.processInfo.environment["FM1_VEILLE_PRESENCE"] : nil

/// Secondes depuis le démarrage, veille du Mac non comptée.
func maintenant() -> UInt64 { clock_gettime_nsec_np(CLOCK_UPTIME_RAW) / 1_000_000_000 }

/// 0x1209/0x0001 est un identifiant d'essai partagé : le nom du produit doit aussi être le bon.
func fm1Branche() -> Bool {
    if let f = fauxBranchement { return FileManager.default.fileExists(atPath: f) }
    guard let filtre = IOServiceMatching("IOUSBHostDevice") as NSMutableDictionary? else { return false }
    filtre["idVendor"] = 4617; filtre["idProduct"] = 1
    var liste: io_iterator_t = 0
    guard IOServiceGetMatchingServices(kIOMainPortDefault, filtre, &liste) == KERN_SUCCESS else { return false }
    defer { IOObjectRelease(liste) }
    var oui = false
    while case let s = IOIteratorNext(liste), s != 0 {
        let nom = IORegistryEntryCreateCFProperty(s, "USB Product Name" as CFString, kCFAllocatorDefault, 0)?
            .takeRetainedValue() as? String
        if nom?.hasPrefix("FM-1") == true { oui = true }
        IOObjectRelease(s)
    }
    return oui
}

/// La marque tient la date (en secondes) où le FM-1 a été vu branché pour la dernière fois.
func quitteeEtToujoursLa() -> Bool {
    guard let t = (try? String(contentsOf: marque, encoding: .utf8)).flatMap({ UInt64($0.trimmingCharacters(in: .whitespacesAndNewlines)) })
    else { return false }
    let n = maintenant()
    if n >= t && n - t <= absenceVraie { return true }
    try? FileManager.default.removeItem(at: marque)        // périmée (redémarrage, ou débranché entre-temps)
    return false
}
func rafraichir() { try? "\(maintenant())".write(to: marque, atomically: true, encoding: .utf8) }

/// « début disparu » : posée par l'appli quand elle part mettre KARMA à jour (voir attente.swift).
let marqueMaj = marque.deletingPathExtension().appendingPathExtension("maj")
func lireAttente() -> Attente? {
    let m = (try? String(contentsOf: marqueMaj, encoding: .utf8))?.split(whereSeparator: \.isWhitespace) ?? []
    guard m.count == 2, let debut = Double(m[0]) else { return nil }
    if Date().timeIntervalSince1970 - debut > attenteMax { try? FileManager.default.removeItem(at: marqueMaj); return nil }
    return Attente(debut: debut, disparu: m[1] == "1")
}

var arret = DispatchWorkItem { exit(0) }
func arreterDans(_ secondes: Double) {
    arret.cancel()
    arret = DispatchWorkItem { exit(0) }
    DispatchQueue.main.asyncAfter(deadline: .now() + secondes, execute: arret)
}

var guette: DispatchSourceTimer?
func guetter() {
    guard guette == nil else { return }
    arret.cancel()
    var vu = maintenant()
    let t = DispatchSource.makeTimerSource(queue: .main)
    t.schedule(deadline: .now(), repeating: 1)
    t.setEventHandler {
        if !FileManager.default.fileExists(atPath: marque.path) { exit(0) }          // appli rouverte à la main
        if fm1Branche() { vu = maintenant(); rafraichir() }
        else if maintenant() - vu > absenceVraie {
            try? FileManager.default.removeItem(at: marque)
            NSLog("FM-1 débranché : la prochaine fois, l'appli se rouvrira")
            exit(0)
        }
    }
    t.resume(); guette = t
}

var majEnCours: DispatchSourceTimer?
func attendreMaj(_ depart: Attente) {
    guard majEnCours == nil else { return }
    arret.cancel(); guette?.cancel(); guette = nil
    var a = depart
    let t = DispatchSource.makeTimerSource(queue: .main)
    t.schedule(deadline: .now(), repeating: 1)
    t.setEventHandler {
        if !FileManager.default.fileExists(atPath: marqueMaj.path) { exit(0) }       // appli ouverte à la main
        let present = fm1Branche(), avant = a.disparu
        let quoi = suite(&a, present: present, maintenant: Date().timeIntervalSince1970)
        if a.disparu != avant { try? "\(a.debut) 1".write(to: marqueMaj, atomically: true, encoding: .utf8) }
        if quoi == .attendre { return }
        try? FileManager.default.removeItem(at: marqueMaj)
        majEnCours?.cancel(); majEnCours = nil
        if quoi == .rouvrir { ouvrir(); return }
        // Quinze minutes sans rien : comme une appli quittée, elle se rouvrira après un vrai débranchement.
        if present { rafraichir(); guetter() } else { exit(0) }
    }
    t.resume(); majEnCours = t
}

func ouvrir() {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: "/usr/bin/open")
    p.arguments = ["-g", appli.path]
    do { try p.run(); p.waitUntilExit(); NSLog("FM-1 branché : open -g %@ (%d)", appli.path, p.terminationStatus) }
    catch { NSLog("FM-1 branché, ouverture impossible : %@", error.localizedDescription) }
    arreterDans(2)
}

func brancher() {
    if majEnCours != nil { return }
    if let a = lireAttente() { attendreMaj(a); return }
    if quitteeEtToujoursLa() { guetter(); return }
    guard fm1Branche() else { arreterDans(2); return }
    ouvrir()
}

// Sans ce gestionnaire, l'événement reste en attente et launchd relance le lanceur en boucle.
xpc_set_event_stream_handler("com.apple.iokit.matching", .main) { _ in brancher() }
// Lancé sans événement (l'appli qu'on vient de quitter) : guetter le débranchement.
DispatchQueue.main.asyncAfter(deadline: .now() + 1) {
    if let a = lireAttente() { attendreMaj(a) } else if quitteeEtToujoursLa() { guetter() }
}
arreterDans(10)
dispatchMain()
