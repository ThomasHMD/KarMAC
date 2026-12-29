// Les versions de KARMA : au plus une lecture par jour de la dernière publiée, seulement FM-1 branché, et le départ
// vers la page officielle d'installation. L'appli n'écrit jamais le firmware.
import AppKit

private let depot = "https://github.com/eatyourgreensstudio-dotcom/karma-fm1"
private let apiDerniere = URL(string: "https://api.github.com/repos/eatyourgreensstudio-dotcom/karma-fm1/releases/latest")!
private let pageInstallateur = URL(string: "https://eatyourgreensstudio-dotcom.github.io/karma-fm1/webapp/installer/")!
/// La page parle au synthé en WebMIDI : Chromium seulement. Celui par défaut s'il l'est, sinon le premier installé.
private let chromiums = ["com.google.Chrome", "com.microsoft.edgemac", "com.brave.Browser", "company.thebrowser.Browser", "com.vivaldi.Vivaldi"]

/// Lue par la veille : ne pas rouvrir l'appli tant que le FM-1 n'est pas reparti puis revenu.
let marqueMaj = FileManager.default.homeDirectoryForCurrentUser
    .appendingPathComponent("Library/Caches/\(Bundle.main.bundleIdentifier ?? uidFm1).maj")

extension Appli {
    /// Ce que la page reçoit dans `etat`.
    func versionKarma() -> Any {
        guard let tag = reglages.string(forKey: "majTag") else { return NSNull() }
        var v: [String: Any] = ["tag": tag, "date": reglages.string(forKey: "majDate") ?? "", "notes": reglages.string(forKey: "majNotes") ?? ""]
        if let a = reglages.string(forKey: "majAvant") { v["avant"] = a }
        return v
    }

    /// Muet en cas d'échec ; l'essai compte pour la journée, réussi ou non. Rien n'est envoyé.
    func chercherVersion() {
        let maintenant = Date().timeIntervalSince1970
        guard !capture, !essaiSouris, midi.present, abs(maintenant - reglages.double(forKey: "majLu")) >= 86_400 else { return }
        reglages.set(maintenant, forKey: "majLu")
        var q = URLRequest(url: apiDerniere, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 10)
        q.setValue("FM-1", forHTTPHeaderField: "User-Agent")
        q.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        URLSession(configuration: .ephemeral).dataTask(with: q) { [weak self] d, r, _ in
            guard (r as? HTTPURLResponse)?.statusCode == 200, let d,
                  let o = (try? JSONSerialization.jsonObject(with: d)) as? [String: Any],
                  let tag = o["tag_name"] as? String, tag.count < 30 else { return }
            let notes = o["html_url"] as? String ?? ""
            DispatchQueue.main.async {
                guard let self else { return }
                self.reglages.set(tag, forKey: "majTag")
                self.reglages.set(o["published_at"] as? String ?? "", forKey: "majDate")
                self.reglages.set(notes.hasPrefix(depot + "/") ? notes : depot + "/releases", forKey: "majNotes")
                self.publier()
            }
        }.resume()
    }

    func notesKarma() {
        NSWorkspace.shared.open(reglages.string(forKey: "majNotes").flatMap(URL.init(string:)) ?? URL(string: depot + "/releases")!)
    }

    func versionAnnoncee() { reglages.removeObject(forKey: "majAvant"); publier() }

    /// La page officielle dans un navigateur qui sait parler au synthé, puis l'appli se ferme pour le laisser libre.
    func partirMettreAJour(avant: String, _ fin: @escaping (Any?, String?) -> Void) {
        let bureau = NSWorkspace.shared
        let defaut = bureau.urlForApplication(toOpen: pageInstallateur)
        let parDefaut = defaut.flatMap { Bundle(url: $0)?.bundleIdentifier }
        guard let navigateur = chromiums.contains(parDefaut ?? "") ? defaut
                : chromiums.prefix(3).lazy.compactMap({ bureau.urlForApplication(withBundleIdentifier: $0) }).first
        else { fin(nil, "Il faut Chrome, Edge ou Brave pour installer (Safari ne sait pas parler au FM-1). La sauvegarde est faite."); return }
        bureau.open([pageInstallateur], withApplicationAt: navigateur, configuration: NSWorkspace.OpenConfiguration()) { [weak self] _, panne in
            DispatchQueue.main.async {
                guard let self else { return }
                if panne != nil { fin(nil, "La page d’installation ne s’est pas ouverte. Réessaie."); return }
                self.reglages.set(String(avant.prefix(30)), forKey: "majAvant")
                try? "\(Date().timeIntervalSince1970) 0".write(to: marqueMaj, atomically: true, encoding: .utf8)
                fin([:], nil)
                self.quitterPourMettreAJour()
            }
        }
    }
}
