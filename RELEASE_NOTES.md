# v2.7.2: DX7 sounds sorted by type / sons DX7 rangés par type

*🇫🇷 Version française plus bas.*

**DX7 sounds**

- The 96 DX7 sounds of track 3 are now sorted by type: bass, keys, organ, plucked, bell, percussion, strings, brass, pad, synth
- A **DX7** button next to the search shows only these

**Fixed**

- Stopping playback could leave the FM-1 at a wrong tempo (152 instead of 160, for instance) when the Mac was busy. The app now gives the FM-1 its tempo back
- WAV export and Random: tied notes of a DX7 sound no longer fade out. The official KARMA (3.2 and 3.2.1) still has this bug on the FM-1 itself, so on those notes the export sounds better than the machine

Source only: build it with `./installer.sh` (macOS 15 or later, Command Line Tools).

---

## 🇫🇷 En français

**Sons DX7**

- Les 96 sons DX7 de la piste 3 sont rangés par type : basse, clavier, orgue, pincé, cloche, percussion, cordes, cuivres, nappe, synthé
- Un bouton **DX7** à côté de la recherche ne montre qu'eux

**Corrigé**

- Arrêter la lecture pouvait laisser le FM-1 à un mauvais tempo (152 au lieu de 160, par exemple) quand le Mac était chargé. L'appli lui rend maintenant le sien
- Export WAV et Random : les notes enchaînées d'un son DX7 ne s'éteignent plus. Le KARMA officiel (3.2 et 3.2.1) a toujours ce défaut sur le FM-1 lui-même : sur ces notes-là, l'export sonne mieux que la machine

Sources seulement : à compiler avec `./installer.sh` (macOS 15 ou plus récent, Command Line Tools).
