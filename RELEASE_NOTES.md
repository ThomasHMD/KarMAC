# v2.3.2: safer songs / des chansons plus sûres

*🇫🇷 Version française plus bas.*

Fixes only, found by reading the code again and by trying the Song window on a real FM-1.

**Your songs**

- A song loaded on the FM-1 right while KarMAC was saving another one could end up in the wrong slot. It no longer does
- A change made during an automatic save no longer detaches the song from its slot
- With Synchro on, a song loaded on the FM-1 keeps its own tempo: the Mac takes it
- Turning Synchro on, or playing from the Mac without it, no longer forces the previous song's tempo on the one you just opened
- Generators and play direction are kept as the FM-1 has them, even for tracks you never selected, and never come from another song
- A name you are typing is no longer erased when an automatic save ends

**Playing**

- **Lecture** checks LOOP MODE or SONG MODE on the FM-1 before it starts
- **▶ Toute la chanson** does not start if the new order could not be sent
- A stop is sent again when the FM-1's answer is lost
- With Synchro on, a song you stop and restart on the FM-1 is no longer cut short

**On screen**

- One late answer from the FM-1 no longer hides the three slots
- A lock set while the app reads the song again stays on screen
- The simulated screen shows the loops and the order of the open song
- A restore that worked is no longer reported as failed

Back up your FM-1 first all the same.

Source only: build it with `./installer.sh` (macOS 15 or later, Command Line Tools).

---

## 🇫🇷 En français

Des corrections seulement, trouvées en relisant le code et en essayant la fenêtre Chanson sur un vrai FM-1.

**Tes chansons**

- Une chanson chargée sur le FM-1 pendant que KarMAC en gardait une autre pouvait finir dans la mauvaise place. C'est corrigé
- Un changement fait pendant une garde automatique ne détache plus la chanson de sa place
- Synchro cochée, une chanson chargée sur le FM-1 garde son tempo : c'est le Mac qui le prend
- Cocher Synchro, ou lancer la lecture depuis le Mac sans elle, n'impose plus le tempo de la chanson d'avant à celle que tu viens d'ouvrir
- Les générateurs et le sens de lecture sont gardés tels que le FM-1 les a, même pour les pistes jamais choisies, et ne viennent jamais d'une autre chanson
- Un nom en cours de frappe n'est plus effacé quand une garde automatique finit

**Écouter**

- **Lecture** regarde si le FM-1 est en LOOP MODE ou en SONG MODE avant de partir
- **▶ Toute la chanson** ne part pas si le nouvel ordre n'a pas pu être envoyé
- Un arrêt est renvoyé quand la réponse du FM-1 se perd
- Synchro cochée, une chanson arrêtée puis relancée sur le FM-1 n'est plus coupée avant la fin

**À l'écran**

- Une seule réponse en retard du FM-1 ne fait plus disparaître les trois places
- Un verrou posé pendant une relecture reste affiché
- L'écran simulé montre les boucles et l'ordre de la chanson ouverte
- Une restauration réussie n'est plus annoncée comme ratée

Sauvegarde quand même ton FM-1 d'abord.

Code source seulement : compile-le avec `./installer.sh` (macOS 15 ou plus récent, Command Line Tools).
