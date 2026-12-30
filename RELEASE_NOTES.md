# v2.5.0: your loop track by track, without playing it / ta boucle piste par piste, sans la jouer

*🇫🇷 Version française plus bas.*

**Track by track, rendered by the Mac**

- In the **WAV** menu, "Piste par piste" (track by track) no longer plays your loop once per track. The Mac renders it all in a few seconds and the FM-1 stays silent
- You get a folder: one file per track with its own effects, one for the texture (rain, wind, vinyl…) when there is one, and the mix
- Every file has the same length and starts on the first beat. The random notes and the DUCK are those of the mix
- Laid over each other in your music software, they come close to the mix, not exactly: the MASTER limiter works on each track separately, so the sum can be louder. Turn the tracks down a little if it clips
- A loop that uses your USR1 to USR4 sounds is still played by the FM-1, once per track, because the app does not read them. The menu says so

Back up your FM-1 first all the same.

Source only: build it with `./installer.sh` (macOS 15 or later, Command Line Tools).

---

## 🇫🇷 En français

**Piste par piste, calculée par le Mac**

- Dans le menu **WAV**, **Piste par piste** ne joue plus ta boucle une fois par piste. Le Mac calcule tout en quelques secondes et le FM-1 se tait
- Tu obtiens un dossier : un fichier par piste avec ses effets, un pour la texture (la pluie, le vent, le vinyle…) s'il y en a une, et le mix
- Tous les fichiers ont la même longueur et commencent sur le premier temps. Les notes tirées au sort et le DUCK sont ceux du mix
- Superposés dans ton logiciel de musique, ils s'approchent du mix, sans être pareils : le limiteur du MASTER agit sur chaque piste à part, donc la somme peut être plus forte. Baisse un peu les pistes si ça sature
- Une boucle qui se sert de tes sons USR1 à USR4 est toujours jouée par le FM-1, une fois par piste, parce que l'appli ne les lit pas. Le menu le dit

Sauvegarde quand même ton FM-1 d'abord.

Code source seulement : compile-le avec `./installer.sh` (macOS 15 ou plus récent, Command Line Tools).
