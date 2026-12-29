# v2.1.2: the real cause of the crackle / la vraie cause du crépitement

*🇫🇷 Version française plus bas.*

v2.1.1 announced that the crackle was gone. It was not: I had found the symptom, not the cause, and restarting the audio after each save changed nothing when the FM-1 was busy. Sorry about that. If you use v2.1.0 or v2.1.1, update.

**The cause.** When a sequence and held notes push the FM-1 to its limit, its USB audio arrives late. macOS reads it on schedule anyway, with a margin of 1.5 ms. What has not arrived yet is replaced by what was playing exactly 250 ms earlier: hundreds of tiny slices of old sound.

**The fix**

- KarMAC now reads the FM-1 about 16 ms later, so late audio has time to arrive
- What the FM-1 never delivered is filled with a piece of the sound just played, chosen where it matches best and faded in. It is picked to avoid repeating a drum hit
- Listening and WAV recording now share a single audio input. Two of them disturbed each other, and the recordings had gaps you could not hear while playing
- Pressing Stop in KarMAC could replay the last quarter of a second, drum hit included. KARMA saves the project right after a stop sent by the Mac, and macOS then returns a full 250 ms of old sound. KarMAC now mutes it, while listening and in recordings. The real sound of that moment is lost, so a long reverb tail keeps a short dip
- KarMAC no longer restarts its audio by itself: no more 0.2 s silences, and the orange microphone light stays steady

**The price.** The sound reaches the Mac's speakers about 26 ms after the FM-1, up from about 10.

**Checked** on my FM-1: sequence with 18 held notes, WAV takes, then sounds heavy enough to overload it for 18 seconds (68 gaps filled). No old sound and no silence while playing. The echo after Stop was checked on track-by-track recordings.

`FM-1 --pilote etat` now reports `trous` (old sound returned by macOS), `raccords` (gaps filled), `vides` (silences) and `echos` (echoes muted after a stop).

Source only: build it with `./installer.sh` (macOS 15 or later, Command Line Tools).

---

## 🇫🇷 En français

La v2.1.1 annonçait la fin du crépitement. C'était faux : j'avais trouvé le symptôme, pas la cause, et relancer l'écoute après chaque sauvegarde ne changeait rien quand le FM-1 était chargé. Désolé. Si tu utilises la v2.1.0 ou la v2.1.1, mets à jour.

**La cause.** Quand une séquence et des notes tenues poussent le FM-1 à bout, son son USB arrive en retard. macOS le lit quand même à l'heure prévue, avec 1,5 ms de marge. Ce qui n'est pas encore arrivé est remplacé par ce qui jouait exactement 250 ms plus tôt : des centaines de minuscules morceaux de vieux son.

**Le correctif**

- KarMAC lit maintenant le FM-1 environ 16 ms plus tard : le son en retard a le temps d'arriver
- Ce que le FM-1 n'a jamais livré est comblé par un morceau du son juste passé, choisi là où il ressemble le plus, avec un fondu. Il est pris de façon à ne pas répéter un coup de batterie
- L'écoute et l'enregistrement WAV partagent une seule entrée audio. À deux, elles se gênaient, et les enregistrements avaient des trous qu'on n'entendait pas en jouant
- Un appui sur Stop dans KarMAC pouvait faire réentendre le dernier quart de seconde, coup de batterie compris. KARMA sauvegarde le projet juste après un arrêt envoyé par le Mac, et macOS rend alors 250 ms de vieux son. KarMAC le coupe maintenant, à l'écoute comme dans les enregistrements. Le vrai son de ce moment est perdu : une longue réverbération garde un petit creux
- KarMAC ne relance plus son écoute tout seul : plus de silences de 0,2 s, et le voyant orange du micro reste fixe

**Le prix.** Le son arrive aux enceintes du Mac environ 26 ms après le FM-1, contre 10 environ avant.

**Vérifié** sur mon FM-1 : séquence avec 18 notes tenues, prises WAV, puis des sons assez lourds pour le déborder pendant 18 secondes (68 manques comblés). Aucun vieux son, aucun silence pendant le jeu. L'écho après Stop a été vérifié sur des enregistrements piste par piste.

`FM-1 --pilote etat` donne maintenant `trous` (vieux son rendu par macOS), `raccords` (manques comblés), `vides` (silences) et `echos` (échos coupés après un arrêt).

Code source seulement : compile-le avec `./installer.sh` (macOS 15 ou plus récent, Command Line Tools).
