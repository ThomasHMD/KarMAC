[English](README.md) | **Français**

# KarMAC

Un panneau de contrôle macOS pour le synthétiseur M-VAVE FM-1 sous firmware [KARMA](https://github.com/eatyourgreensstudio-dotcom/karma-fm1) : tous les réglages sur un écran, un séquenceur pas à pas en direct, des morceaux gardés sur le Mac, l'enregistrement en WAV et les sauvegardes. L'appli s'appelle **KarMAC - FM1**.

> **Sans le firmware KARMA sur ton FM-1, KarMAC ne sert à rien.** KARMA est le projet d'origine, par Ariel Muchnik : **<https://github.com/eatyourgreensstudio-dotcom/karma-fm1>**. Tout le mérite du son revient à KARMA et aux projets sur lesquels il est construit. KarMAC ne fait que lui parler en USB.

![Le panneau de KarMAC](docs/captures/panneau-2560x1280.png)

Je l'utilise avec **KARMA 3.2**, et avec la 3.1.6 avant. Je n'ai pas essayé d'autres versions. L'interface est **en français seulement**. Les captures viennent du simulateur intégré, avec une boucle de démonstration.

## Installation

macOS 15 ou plus récent et les Command Line Tools de Xcode. Je l'utilise sur un Mac Apple Silicon ; je ne l'ai pas essayé sur un Mac Intel.

```
xcode-select --install
git clone https://github.com/ThomasHMD/KarMAC.git
cd KarMAC
./installer.sh
```

`installer.sh` compile l'appli, l'installe dans `~/Applications/KarMAC - FM1.app` et ajoute un petit agent de session qui l'ouvre quand tu branches le FM-1. Pour retirer les deux (tes fichiers restent dans `~/Music/FM-1`) : `./installer.sh --retirer`.

- **Gatekeeper** : l'appli est signée en ad hoc et n'est pas notarisée. Passe par `git clone`, pas par le ZIP, qui met les fichiers en quarantaine.
- **Micro** : macOS voit le FM-1 comme un micro. Il demande l'accès la première fois, puis le retient d’une version à l’autre (l'appli est signée par son identifiant). Il sert à entendre le FM-1 sur tes enceintes, et à l'enregistrer quand tu le demandes.

## Branchement

1. Installe d'abord KARMA sur le FM-1, avec [son installateur](https://eatyourgreensstudio-dotcom.github.io/karma-fm1/webapp/installer/).
2. Relie le FM-1 avec un câble USB qui passe les données. L'appli s'ouvre toute seule et est faite pour se fermer quand tu débranches.
3. Un clavier MIDI doit être branché en USB au **Mac**. S'il est aussi relié à la prise MIDI du FM-1, allume **Deux câbles**.
4. Ferme l'éditeur web de KARMA pendant que l'appli tourne : le firmware répond à une question à la fois.

## Ce que ça fait

- **Tous les réglages**, synchronisés dans les deux sens, avec une bulle sur chacun ([liste](docs/PARAMETRES.md)). ⌘Z annule.
- **Random** sur chaque piste : un son au hasard mais jouable, essayé d'abord dans un KARMA simulé. La séquence ne bouge pas. Sur la batterie, il prend un autre kit d'usine.
- **96 sons DX7 par leur nom** : KARMA les cache sur la piste 3, derrière DX BANK A, B et C et le bouton HARM. La liste des sons montre chacun par son nom (E.PIANO 1, SITAR, STRINGS 2…) ; un clic règle la banque et le bouton, et le nom suit quand tu tournes HARM sur le FM-1.
- **Séquenceur en direct** : trois pistes de synthé et la batterie, des pads, l'enregistrement depuis un clavier MIDI. Glisser une note la déplace, Option en glissant ou ⌘D la duplique, tirer son bord change sa longueur. **Plusieurs notes à la fois** : le bouton Sélectionner, ou ⌘ en glissant, puis déplacer, copier ou effacer le tout.
- **Tonalité et gamme** du morceau, avec la transposition si tu veux. **Espace** lance et arrête la lecture ; **LOOP | SONG**, à côté de Lecture, choisit ce qu'elle joue : ta boucle ou toute la chanson.
- **Chansons** : les trois chansons du FM-1, SONG 1 à 3, s'ouvrent d'un clic, et celle que tu quittes se garde toute seule (il faut un KARMA qui les ouvre à l'USB, voir [Limites](#limites)). Voir ce que contiennent les boucles A à D, les charger, y sauver ta boucle, les vider, envoyer une boucle dans une autre chanson, régler leur ordre et leur durée à la souris, et garder des chansons entières sur le Mac, autant que tu veux. En SONG MODE, une bande montre où en est la chanson. Une **page blanche** repart de zéro, et un ⌘Z la reprend.
- **Aide** : sept pages dessinées, du modèle (trois chansons, quatre boucles) aux gestes, avec les vrais écrans de KARMA. [La lire ici](docs/AIDE.fr.md) (aussi [en anglais](docs/HELP.md)).
- **Enregistrement WAV** : « La chanson, d'un coup » la calcule sur le Mac en quelques secondes, sans que le FM-1 la joue, avec 5 à 15 secondes de plus avant et après si tu veux y entendre la texture (la pluie, le vent) ; « Ce que je joue » enregistre en direct ; « Piste par piste » calcule ta boucle, un fichier par piste avec ses effets, un pour la texture, et le mix. Les fichiers vont dans le dossier de ton choix.
- **Sauvegardes** dans `~/Music/FM-1/Sauvegardes/`, au format de l'éditeur web de KARMA.
- **Tempo et son** : une même horloge MIDI pour le FM-1 et ton clavier, et le son USB du FM-1 sur le Mac.
- **Mises à jour de KARMA** : FM-1 branché, l'appli demande à GitHub une fois par jour la dernière version publiée. Elle te prévient et ouvre l'installeur officiel. Elle n'écrit jamais le firmware.
- **Écran simulé** : KARMA n'envoie pas son écran par USB, l'appli fait donc tourner KARMA compilé en WebAssembly. C'est une simulation, pas forcément la page affichée sur ton FM-1.

![Le séquenceur en direct](docs/captures/sequenceur-2560x1280.png)

![La piste de batterie](docs/captures/batterie-2560x1280.png)

![Le menu de tonalité et de gamme](docs/captures/tonalite-2560x1280.png)

![La fenêtre Chanson](docs/captures/chanson.png)

![La fenêtre d'aide](docs/captures/aide.png)

![Le panneau d'enregistrement WAV](docs/captures/enregistrement.png)

![Le menu Branchements](docs/captures/branchements.png)

## Limites

- **L'appli écrit dans ton synthé** (réglages, séquences, projets, restauration). Sauvegarde d'abord ton FM-1 avec l'éditeur web de KARMA, et utilise-la à tes risques.
- Essayé sur un vrai FM-1 en KARMA 3.2 : lecture et arrêt, séquenceur (déplacer, dupliquer, plusieurs notes à la fois, annuler), LOOP | SONG, page blanche et retour, boucles gardées sur le Mac, la fenêtre Chanson (garder et charger une chanson, sauver et vider une boucle, l'ordre, ⌘Z), Random, WAV en direct, piste par piste et la chanson d'un coup, tempo.
- Pas essayé sur la vraie machine : le mode STEMS à 8 canaux, la restauration en mémoire permanente, le bouton de mise à jour de KARMA, la page ACID GEN, les raccourcis et panneaux du menu Fichier, le glisser-déposer de fichiers, le débranchement du câble appli ouverte, Deux câbles (ports MIDI virtuels seulement). L'arpégiateur de mon clavier (MiniLab, Sync = Ext) n'a pas été essayé avec la version actuelle.
- Écran de veille de KARMA 3.2 : après une minute sur la page HOME, le FM-1 répond plus lentement à l'USB, et la tête de lecture a alors environ 30 ms de retard. Laisser une autre page affichée devrait l'éviter (lu dans le code, pas essayé).
- Moteur PLAITS de KARMA : passer au modèle FOLD puis revenir au modèle d'avant plante le simulateur. Je ne l'ai pas essayé sur la machine. Random ne tire jamais FOLD. Signalé à l'auteur : https://github.com/eatyourgreensstudio-dotcom/karma-fm1/issues/6 (correction proposée : https://github.com/eatyourgreensstudio-dotcom/karma-fm1/pull/7).
- « La chanson, d'un coup » et « Piste par piste » viennent du simulateur, pas de la machine : le même KARMA et les mêmes réglages, donc les mêmes notes, mais pas la même prise à l'échantillon près. L'appli ne lit pas tes sons USR1 à USR4 : ils manquent dans la chanson, et une boucle qui s'en sert est jouée par le FM-1, une fois par piste. Les pistes superposées ne redonnent pas exactement le mix : le limiteur du MASTER, CLOUD et DUST agissent sur chacune à part.
- Les nouveautés de KARMA 3.2 (enregistrement d'échantillons, vocodeur, Bluetooth) n'ont pas de commande dans l'appli.
- **SONG 1 à 3 demandent un KARMA qui les ouvre à l'USB.** KARMA 3.2 ne le fait pas : j'ai écrit cette partie et je l'ai proposée, voir https://github.com/eatyourgreensstudio-dotcom/karma-fm1/pull/9. Sans elle, l'appli le dit, les chansons se gardent et se chargent depuis le Mac, le Mac ne peut pas passer le FM-1 en mode SONG (appuie sur HOME, SAVE, OCT−), et une chanson lancée depuis l'appli recommence jusqu'à l'arrêt.
- Chansons : La tête de lecture peut être fausse un court instant à chaque changement de boucle. Une chanson n'a qu'un tempo : KARMA garde celui en cours d'une boucle à l'autre, et peut l'écrire dans les boucles qu'il joue. Donne le même tempo à toutes les boucles d'une chanson (KarMAC te prévient quand ils diffèrent).

## Le simulateur et ses sources

Les deux binaires sont compilés à partir des sources de KARMA et de [`ihm/jumeau/karma_jumeau.c`](ihm/jumeau/karma_jumeau.c) :

- `ihm/jumeau/karma.wasm` : tag `v3.1.6`, commit `1d67ab9`.
- `ihm/jumeau/karma-3.2.wasm` : tag `v3.2` (commit `0856dd0`) et ma pull request https://github.com/eatyourgreensstudio-dotcom/karma-fm1/pull/9, branche [`songs-over-usb`](https://github.com/ThomasHMD/karma-fm1/tree/songs-over-usb), commit `59de3ff`.

[`ihm/jumeau/compiler.sh`](ihm/jumeau/compiler.sh) retouche un peu les sources de KARMA, sur une copie : il renomme `stem_take`, que le simulateur remplace par la sienne pour sortir chaque piste à part, et corrige deux lignes : une de `eng_prism.c`, pour que le défaut de FOLD ne plante pas le simulateur, et, pour la 3.2 seulement, une de `voice.c`, pour que les notes enchaînées d'un son PLAITS (dont les sons DX7) repartent au lieu de s'éteindre. Le KARMA 3.2 officiel a toujours ce second défaut. Pour recompiler il faut git, `zig` et `python3` avec Pillow, et des dossiers en dehors du dépôt :

```
KARMA_DEPOT=https://github.com/ThomasHMD/karma-fm1 KARMA_TAG=songs-over-usb KARMA_COMMIT=59de3ff sh outils/sources-karma.sh ~/karmac-32
KARMA_SORTIE=ihm/jumeau/karma-3.2.wasm sh ihm/jumeau/compiler.sh ~/karmac-32
sh outils/sources-karma.sh ~/karmac-316
sh ihm/jumeau/compiler.sh ~/karmac-316
```

La dernière commande recopie aussi les licences de la 3.1.6 sur celles de `ihm/jumeau/`.

## Essais

Sans synthé. Avec Node.js :

```
node essais/tout.mjs
node essais/gestes.mjs
node essais/calage.mjs
```

Les essais dans un navigateur prennent Google Chrome, ou un autre Chromium avec `CHROMIUM=<chemin>` :

```
node essais/compat.mjs
node essais/hasard.mjs
node essais/sequenceur.mjs
node essais/places.mjs
node essais/fiabilite.mjs
node essais/miroir.mjs
node essais/maj-karma.mjs
```

Les autres scripts de `essais/` attendent `essais/reference.json`, une sauvegarde exportée de ton propre FM-1, qui n'est pas fournie. Un contrôle de temps dans `tout.mjs` est serré et peut échouer de quelques millisecondes.

## Licence

KarMAC est un logiciel libre sous la licence publique générale GNU, version 3 seulement ([`LICENSE`](LICENSE)). Copyright (C) 2026 ThomasHMD. Le simulateur est dérivé de KARMA, lui-même en GPL-3.0-only. Code et polices de tiers : [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

## Avertissement

Projet indépendant, non affilié à M-VAVE, au projet KARMA, à Felucca (Hügelton Instruments) ni à Arturia, et sans leur caution. Les noms et marques appartiennent à leurs propriétaires. Aucune garantie.
