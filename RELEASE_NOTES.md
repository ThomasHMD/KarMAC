# v2.1.0: cleaner sound, fewer surprises / un son plus propre, moins de surprises

*🇫🇷 Version française plus bas.*

**Sound**

- KarMAC now keeps the FM-1's USB audio at 44.1 kHz. At 48 kHz KARMA resamples by itself, and I measured about 80 gaps per second on mine, against 1 to 3 at 44.1
- Changing a sound no longer makes the output clip
- KarMAC tells you when the FM-1's processor is overloaded
- Mono outputs get both channels
- The playhead follows the sound you hear

**Random** now also draws the voice (Poly, Mono, Legato, Unison, glide), and recovers if its simulator failed to load.

**Fixes**

- A step or a setting changed while the app re-reads the FM-1 is no longer reverted on screen, and a generator setting can no longer land on the track you select next
- Moving or copying a locked note keeps its locks when all 24 are used
- No more stuck note when a key is released while ⌘ is held; a drum pad no longer cuts a held note of the same pitch
- Undo, backups and restores no longer wait forever while a generator rewrites its steps, and ⌘Z is ignored during a restore
- PLAY pressed on the FM-1 while a song loads: the previous state is put back
- Automatic copies never overwrite one you kept; an imported one is no longer treated as automatic
- Track-by-track recording: one sample rate for the whole take, interrupted takes are cleaned up, Sync is restored even after an unplug
- An aborted install no longer disables the automatic opening

New: a small remote control, `FM-1 --pilote etat|lecture|arret|random <1..4>|annuler`.

All of this is covered by the simulator tests; the main paths were also checked on a real FM-1. The mono output and an unplug in the middle of a recording were not tried on real hardware.

Source only: build it with `./installer.sh` (macOS 15 or later, Command Line Tools).

---

## 🇫🇷 En français

**Son**

- KarMAC garde maintenant le son USB du FM-1 à 44,1 kHz. À 48 kHz, KARMA convertit lui-même, et j'ai mesuré environ 80 trous par seconde sur le mien, contre 1 à 3 à 44,1
- Changer de son ne fait plus saturer la sortie
- KarMAC prévient quand le processeur du FM-1 est débordé
- Les sorties mono reçoivent les deux canaux
- La tête de lecture suit le son que tu entends

**Random** tire aussi la voix (Poly, Mono, Legato, Unisson, glide), et repart si son simulateur n'a pas pu se charger.

**Corrections**

- Un pas ou un réglage changé pendant que l'appli relit le FM-1 ne revient plus en arrière à l'écran, et un réglage de générateur ne peut plus partir sur la piste choisie juste après
- Déplacer ou copier une note verrouillée garde ses verrous quand les 24 sont pris
- Plus de note bloquée quand une touche est relâchée avec ⌘ tenu ; un pad de batterie ne coupe plus une note tenue de même hauteur
- Annuler, sauvegarder et restaurer n'attendent plus sans fin quand un générateur réécrit ses pas, et ⌘Z est ignoré pendant une restauration
- PLAY pressé sur le FM-1 pendant le chargement d'un morceau : l'état d'avant est remis
- Les copies automatiques n'écrasent plus une copie gardée ; une copie importée n'est plus traitée comme automatique
- Enregistrement piste par piste : une seule cadence pour toute la prise, prises interrompues nettoyées, Synchro rendue même après un débranchement
- Une installation abandonnée ne désactive plus l'ouverture automatique

Nouveau : une petite télécommande, `FM-1 --pilote etat|lecture|arret|random <1..4>|annuler`.

Tout est couvert par les essais sur simulateur ; les chemins principaux ont aussi été vérifiés sur un vrai FM-1. La sortie mono et un débranchement en plein enregistrement n'ont pas été essayés en vrai.

Code source seulement : compile-le avec `./installer.sh` (macOS 15 ou plus récent, Command Line Tools).
