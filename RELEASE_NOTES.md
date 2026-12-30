# v2.3.0: SONG 1, 2 and 3 from the Mac / SONG 1, 2 et 3 depuis le Mac

*🇫🇷 Version française plus bas.*

The FM-1 keeps three songs, SONG 1 to 3, but only its own buttons could reach them. The song window now shows them and opens them in one click.

- **The three songs of the FM-1 are at the top of the window.** Click one to open it: the one you leave is kept first, in its place and on the Mac
- **Send a song from the Mac straight to SONG 1, 2 or 3**, without touching the one that is open
- **Everything is kept by itself**, a few seconds after your last change
- **▶ Ta boucle** plays the loop, **▶ Toute la chanson** plays the song from the first block to the last, then stops
- The order reads as what it is: the song, block after block. The loops A to D are what you build it from
- **New help**: seven pages, in the app and [here](https://github.com/ThomasHMD/KarMAC/blob/main/docs/HELP.md)
- **Loading and undoing are much faster** while KARMA shows its screen saver
- macOS no longer slows the app down when its window is hidden

**The three songs need a KARMA that opens them over USB.** I wrote that part and proposed it to KARMA: https://github.com/eatyourgreensstudio-dotcom/karma-fm1/pull/9. Until it is in a KARMA release, KarMAC says so in the window, and songs are kept and loaded from the Mac as before.

Before writing into SONG 1, 2 or 3, the app checks that the slot still holds what it knows. If not, it never writes by itself, and what you ask for is done only after a copy on the Mac.

**Tried on a real FM-1:** the app opens, reads the FM-1 and its three slots, and writes nothing until you ask: everything in the FM-1 is byte for byte the same before and after. **Not tried on a real FM-1 yet:** opening, sending and saving a song from the window. That ran only on the simulated FM-1. Back up your FM-1 first.

Source only: build it with `./installer.sh` (macOS 15 or later, Command Line Tools).

---

## 🇫🇷 En français

Le FM-1 garde trois chansons, SONG 1 à 3, mais seuls ses boutons y donnaient accès. La fenêtre Chanson les montre et les ouvre en un clic.

- **Les trois chansons du FM-1 sont en haut de la fenêtre.** Clique dessus pour en ouvrir une : celle que tu quittes est d'abord gardée, dans sa place et sur le Mac
- **Envoie une chanson du Mac directement dans SONG 1, 2 ou 3**, sans toucher à celle qui est ouverte
- **Tout se garde tout seul**, quelques secondes après ton dernier changement
- **▶ Ta boucle** joue la boucle, **▶ Toute la chanson** joue la chanson du premier bloc au dernier, puis s'arrête
- L'ordre se lit pour ce qu'il est : la chanson, bloc après bloc. Les boucles A à D servent à la construire
- **Nouvelle aide** : sept pages, dans l'appli et [ici](https://github.com/ThomasHMD/KarMAC/blob/main/docs/AIDE.fr.md)
- **Charger et annuler vont bien plus vite** pendant l'écran de veille de KARMA
- macOS ne ralentit plus l'appli quand sa fenêtre est cachée

**Les trois chansons demandent un KARMA qui les ouvre à l'USB.** J'ai écrit cette partie et je l'ai proposée à KARMA : https://github.com/eatyourgreensstudio-dotcom/karma-fm1/pull/9. Tant qu'elle n'est pas dans une version de KARMA, KarMAC le dit dans la fenêtre, et les chansons se gardent et se chargent depuis le Mac, comme avant.

Avant d'écrire dans SONG 1, 2 ou 3, l'appli vérifie que la place contient encore ce qu'elle y connaît. Sinon elle n'écrit jamais toute seule, et ce que tu demandes n'est fait qu'après une copie sur le Mac.

**Essayé sur un vrai FM-1 :** l'appli s'ouvre, lit le FM-1 et ses trois places, et n'écrit rien tant que tu ne demandes rien : tout le contenu du FM-1 est identique à l'octet avant et après. **Pas encore essayé sur un vrai FM-1 :** ouvrir, envoyer et garder une chanson depuis la fenêtre. Cela n'a tourné que sur le FM-1 simulé. Sauvegarde d'abord ton FM-1.

Code source seulement : compile-le avec `./installer.sh` (macOS 15 ou plus récent, Command Line Tools).
