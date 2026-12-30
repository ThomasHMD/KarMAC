// Le pont entre l'écran et la machine : natif dans l'appli, jumeau dans un navigateur.
//
//   import { pont } from './pont.js';
//
// Contrat commun aux deux :
//   pont.sysex(cmd, args, {delai, reprises}) -> Promise<Uint8Array>   octets après `cmd` ; rejet sans réponse.
//       delai en ms (300 par défaut, 3000 au moins pour les écritures en flash, qui ne sont jamais reprises),
//       reprises : 2 par défaut. `args` : octets de 0 à 127.
//   pont.sur('push' | 'midi' | 'etat' | 'horloge' | 'son' | 'menu', fn) -> fonction qui désabonne. 'etat' et 'horloge' rejouent le dernier
//   connu.
//       horloge {joue, compte, heure, bpm}  lecture lancée par l'appli, Synchro cochée : à chaque temps, START, STOP
//             (joue false) et changement de tempo. `compte` : impulsions 0xF8 (24 par temps) depuis START, 0 = premier
//             temps ; `heure` : l'instant de cette impulsion en ms depuis 1970 (envoyée environ 40 ms d'avance) ;
//             `bpm` : le tempo à partir de là. Une lecture lancée sur le FM-1 n'envoie rien (position inconnue).
//       son {quand}                   relais en marche : un son commence après 150 ms de silence ; `quand` : son arrivée à
//             l'entrée du Mac, en ms depuis 1970 (jamais émis par le jumeau)
//       menu {action}                 menu Fichier : 'garder' | 'importer' | 'exporter' | 'son' | 'finder'
//       push {cmd, octets}            octets après `cmd`, en Uint8Array
//       midi {source, octets, heure}  source 'fm1' | 'clavier' | 'ecran' ; `heure` : arrivée du message en ms depuis
//             1970, prise avant tout passage par la page (le séquenceur place les notes avec elle)
//       etat {connecte,
//             relais:{marche, message, sortie (uid, '' = celle du Mac), sortieMac (nom), sorties:[{uid, nom}],
//                     volume (0..2), niveau (0..1, de -60 à 0 dB), micro:'ok'|'attente'|'refuse', sature: ''|'ecoute'|'fm1',
//                     retard (ms du FM-1 à la sortie du Mac ; 0 : relais arrêté), trous (rendus par macOS), raccords (son
//                     manquant comblé), vides (réserve à sec), echos (de l'arrêt, coupés), depuis l'ouverture
//                     (Ecoute.swift, Reserve.swift)},
//             clavier:{choisi ('' = automatique, '-' = aucun), auto (nom|null), liste:[nom], branche:nom|null},
//             tempo:{possible, synchro, bpm, joue (demandé par l'appli ; la machine peut s'être arrêtée depuis : voir
//                    lecture.js), syncOrigine (SYNC d'avant, 0 INT, 1 USB, 2… ; null : non tenu)},
//             temoin: null | {texte, date, ecrits:[id], etat:'en cours'|'interrompue'}  restauration pas allée au bout,
//             infobulles (bool : infobulles des réglages ; retenu par l'appli, UserDefaults « infobulles », vrai par défaut),
//             maj: null | {tag, date, notes, avant?}  dernière version de KARMA lue sur GitHub (une fois par jour, FM-1
//                    branché) ; `avant` : version d'avant une mise à jour lancée d'ici, jusqu'à `maj.vu`}
//   pont.appeler(nom, args) -> Promise
//       relais.basculer {marche?} (retenu ; false : son sur le FM-1 seul, ni audio ni micro) | relais.sortie {uid} | relais.volume {volume} | infobulles.reglages {oui}
//       micro.reglages | clavier.choisir {nom} | clavier.direct {oui} (relié aussi au FM-1 : notes non renvoyées ; retenu) | tempo.synchro {synchro} | tempo.bpm {bpm} | tempo.lecture {joue?}
//       note {canal (0..15), note (0..127), velocite (0 = relâchée)}
//       tempo.reposer                            après une restauration des réglages : repose la synchro (case
//                                                cochée) ou rend l'origine (décochée) ; résout une fois fait, erreur si le
//                                                FM-1 ne l'a pas pris après quatre essais
//       occupe {oui: true, texte}                avant la première écriture en flash : l'appli retient sa fermeture
//       occupe {oui: false, ok?}                 après, réussite ou non (`ok: false` si la restauration a échoué) ;
//                                                sans cet appel l'appli reste « occupée » et le témoin reste posé
//       temoin.effacer                           l'utilisateur a vu la restauration interrompue et l'écarte
//       maj.partir {avant}                       ouvre la page officielle d'installation dans un navigateur Chromium et
//                                                quitte l'appli ; l'appli n'écrit jamais le firmware
//       maj.notes | maj.vu                       les notes de la version dans le navigateur | « installé » a été dit
//       wav.direct {noms:[3 synthés]} | wav.arreter      « Ce que je joue » ; le résultat arrive dans etat.wav.fini
//       wav.serie.debut, puis par passe wav.passe.debut {impulsions} (résout quand l'écoute est ouverte et calme), tempo.lecture,
//       wav.passe.jouer {nom} (la lecture s'arrête après les impulsions ; résout une fois la traîne prise) ;
//       wav.serie.fin {avis?} -> {nom, duree, avis?} | wav.annuler
//       wav.calcul.debut {nom, taux: 44100, canaux: 2, trames, voies?: [noms]}      « La chanson, d'un coup », « Piste par
//             piste » : le son vient de la page (jumeau/rendu.js), ni FM-1 ni micro. `nom` : sans date ni extension ; `trames` :
//             la longueur exacte, une heure au plus (un autre total est refusé à la fin). `voies` : un dossier, un fichier de
//             `trames` par nom, envoyés l'un après l'autre, sans bloc à cheval ; sans `nom`, le dossier porte la date.
//       wav.calcul.bloc {octets}                 dans l'ordre : base64 d'entiers 16 bits petit-boutistes, gauche et droite en
//                                                alternance. Résout une fois écrit : attendre avant d'envoyer le suivant.
//                                                Un bloc refusé, ou 60 s sans bloc, abandonne tout ; l'appel suivant dit pourquoi.
//       wav.calcul.fin {} -> {nom, duree, gain (dB), fichiers:[noms], chemin, avis?}  (rien dans etat.wav.fini)
//       wav.annuler                              rien n'est gardé ; sans effet une fois `wav.calcul.fin` appelé
//       wav.prises -> [{nom, duree, dossier}] | wav.montrer {nom ('' : le dossier)}
//       wav.dossier.choisir {} -> {dossier} (lisible, avec « ~ ») ou {annule: true} : où vont les enregistrements (retenu)
//             etat.wav {possible (ne vaut pas pour le calcul), stems, mode:null|'direct'|'serie'|'calcul',
//                       secondes (0 en calcul), ecrit, dossier (celui qui est choisi, même disque débranché : `avis` dit
//                       alors où est vraiment le fichier), fini: null | {n, nom, duree, avis?} | {n, erreur}}
//       fichiers.lister                          -> [{nom, titre, note, date, firmware, auto, taille, type}]
//                                                   (type : 'sauvegarde' | 'son' | 'autre' ; la plus récente d'abord)
//       fichiers.lire {nom}                      -> contenu (objet JSON)
//       fichiers.ecrire {nom, contenu, remplacer?, sansCorbeille?} -> {nom} (nom réellement écrit ; sans `remplacer`,
//                                                   jamais d'écrasement : « nom 2 » ; avec, l'ancien va à la Corbeille ;
//                                                   `sansCorbeille` : copie en direct, réécrit son fichier automatique d'un bloc)
//       fichiers.renommer {nom, nouveau}         -> {nom}
//       fichiers.corbeille {nom}                 -> {}
//       fichiers.exporter {nom} ou {contenu, propose} -> {chemin} ou {annule:true}
//       fichiers.importer                        -> {nom, contenu} ou {annule:true}
//       fichiers.montrer {nom?}                  -> {}
// `?jumeau` (posé par `--capture … --jumeau`) : le jumeau même dans l'appli, sans jamais toucher au FM-1.
const natif = Boolean(window.webkit?.messageHandlers?.fm1) && !new URLSearchParams(location.search).has('jumeau');
const module = await import(natif ? './pont-natif.js' : './pont-jumeau.js');

// pont-natif et pont-jumeau exportent `creerPont()` (ou un objet `pont` tout prêt).
export const pont = module.pont ?? await (module.creerPont ?? module.default)();
export default pont;
