# v2.2.0: a song editor / un éditeur de chansons

*🇫🇷 Version française plus bas.*

On the FM-1, a song is loops played one after the other. KarMAC now edits it in one window, opened with the **Chanson** button. It replaces the **Morceaux** menu, and what you had kept there is still listed, as loops.

**What you can do**

- See what your loop and loops A to D contain: notes, drums and sound names
- Load a loop from A to D, store yours there, or empty it
- Set the order and the length of each block with the mouse (or Option and arrow keys). KarMAC sends it to the FM-1 when you pause, and ⌘Z takes it back
- Keep whole songs on the Mac under a name (your loop, A to D and the order), with no limit on their number. KarMAC shows the current song and says when it has changed since you kept it; keeping it again updates it, and the old version goes to the Mac's Trash. A single loop can still be kept on its own
- Leave the window open while you work on the FM-1: it follows what you store or change there. If the cable comes out in the middle of a write, KarMAC checks what was written when you plug it back in and offers to put everything back in one click
- Open **Aide** (help): eight illustrated pages, one per thing you want to do on the FM-1 (a second loop, back to the verse, a chain, SONG 1 to 3…), with KARMA's own screens

**Fixes.** While the FM-1 was playing a song:

- the automatic copy kept the loop that was playing instead of yours
- ⌘Z could act on the wrong loop
- the track-by-track WAV recorded the song
- the playhead did not follow the loops

KarMAC now waits for Stop before copying or undoing, and track-by-track recording asks you to go back to LOOP mode.

**What KARMA does not let the Mac do**

- Switch to SONG mode. On the FM-1, press HOME, SAVE, OCT−: the screen says SONG MODE. Then start playback
- Read SONG 1 to 3
- Stop the song at its end when you start it from KarMAC: it starts over until you press Stop
- Give each loop of a song its own tempo: KARMA keeps the current one, and may write it into the loops it plays. KarMAC shows the tempo of each loop and warns you when they differ

**Checked** on the built-in simulator. The song window has not been tried on a real FM-1 yet.

Source only: build it with `./installer.sh` (macOS 15 or later, Command Line Tools).

---

## 🇫🇷 En français

Sur le FM-1, une chanson, ce sont des boucles jouées à la suite. KarMAC la modifie maintenant dans une fenêtre, ouverte par le bouton **Chanson**. Elle remplace le menu **Morceaux**, et ce que tu y avais gardé reste dans la liste, comme boucles.

**Ce que tu peux faire**

- Voir ce que contiennent ta boucle et les boucles A à D : notes, batterie et noms des sons
- Charger une boucle de A à D, y sauver la tienne, ou la vider
- Régler l'ordre et la durée de chaque bloc à la souris (ou Option et les flèches). KarMAC l'envoie au FM-1 quand tu t'arrêtes, et ⌘Z l'annule
- Garder des chansons entières sur le Mac sous un nom (ta boucle, A à D et l'ordre), sans limite de nombre. KarMAC affiche la chanson en cours et dit si elle a changé depuis que tu l'as gardée ; la garder à nouveau la met à jour, et l'ancienne version va à la Corbeille du Mac. Une boucle seule se garde toujours à part
- Laisser la fenêtre ouverte pendant que tu travailles sur le FM-1 : elle suit ce que tu y sauves ou y changes. Si le câble se débranche en pleine écriture, KarMAC regarde au rebranchement ce qui a été écrit et propose de tout remettre en un clic
- Ouvrir **Aide** : huit pages dessinées, une par chose que tu veux faire sur le FM-1 (une deuxième boucle, revenir au couplet, enchaîner, SONG 1 à 3…), avec les vrais écrans de KARMA

**Corrections.** Pendant que le FM-1 jouait une chanson :

- la copie automatique gardait la boucle en train de jouer au lieu de la tienne
- ⌘Z pouvait viser la mauvaise boucle
- le WAV piste par piste enregistrait la chanson
- la tête de lecture ne suivait pas les boucles

KarMAC attend maintenant l'arrêt pour copier ou annuler, et l'enregistrement piste par piste demande de revenir en mode LOOP.

**Ce que KARMA ne laisse pas faire depuis le Mac**

- Passer en mode SONG. Sur le FM-1, appuie sur HOME, SAVE, OCT− : l'écran dit SONG MODE. Lance ensuite la lecture
- Lire SONG 1 à 3
- Arrêter la chanson à la fin quand tu la lances depuis KarMAC : elle recommence jusqu'à ce que tu l'arrêtes
- Donner un tempo à chaque boucle d'une chanson : KARMA garde celui en cours, et peut l'écrire dans les boucles qu'il joue. KarMAC affiche le tempo de chaque boucle et te prévient quand ils diffèrent

**Vérifié** sur le simulateur intégré. La fenêtre Chanson n'a pas encore été essayée sur un vrai FM-1.

Code source seulement : compile-le avec `./installer.sh` (macOS 15 ou plus récent, Command Line Tools).
