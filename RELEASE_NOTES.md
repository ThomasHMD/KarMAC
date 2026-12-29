# v2.1.1: the crackle is gone / fini le crépitement

*🇫🇷 Version française plus bas.*

**The crackle**

If the sound coming out of the Mac turned harsh and gritty, and stayed that way until you reopened KarMAC, this is the fix.

- **Cause.** macOS keeps the last 250 ms of USB audio in a ring buffer. When the FM-1's USB goes quiet for an instant (KARMA saves your work by itself when stopped, about 40 ms), macOS can stay out of step: tiny slices of sound are replaced by what was playing exactly 250 ms earlier. I measured up to 460 per second. The FM-1 itself plays fine, and none of its counters show anything
- **Fix.** KarMAC now restarts its listening right after each of those saves, in the silence. If stale sound still gets through, it is detected and the listening restarts by itself, with a gap of about 0.2 s
- WAV recordings had the same flaw and get the same fix. In a live take, a repair leaves a short silence of the same length, so what follows stays in time. In a track-by-track recording, KarMAC stops the take and says so rather than give you tracks that no longer line up

The v2.1.0 notes put the gaps down to 48 kHz. Keeping 44.1 kHz does help the FM-1, but it was not the cause of this crackle.

Source only: build it with `./installer.sh` (macOS 15 or later, Command Line Tools).

---

## 🇫🇷 En français

**Le crépitement**

Si le son qui sort du Mac devenait râpeux et le restait jusqu'à la réouverture de KarMAC, voici le correctif.

- **La cause.** macOS garde les 250 dernières millisecondes de son USB dans une mémoire tournante. Quand l'USB du FM-1 se tait un instant (KARMA sauvegarde tout seul à l'arrêt, environ 40 ms), macOS peut rester décalé : de minuscules morceaux de son sont remplacés par ce qui jouait exactement 250 ms plus tôt. J'en ai mesuré jusqu'à 460 par seconde. Le FM-1, lui, joue bien, et aucun de ses compteurs ne montre quoi que ce soit
- **Le correctif.** KarMAC reprend son écoute juste après chacune de ces sauvegardes, dans le silence. Si du son périmé passe quand même, il est détecté et l'écoute reprend toute seule, avec une coupure d'environ 0,2 s
- Les enregistrements WAV avaient le même défaut et reçoivent le même correctif. Dans une prise en direct, une réparation laisse un court silence de la même durée : la suite reste en place. En piste par piste, KarMAC arrête la prise et le dit, plutôt que de rendre des pistes qui ne sont plus calées

Les notes de la v2.1.0 attribuaient les trous aux 48 kHz. Rester à 44,1 kHz aide bien le FM-1, mais ce n'était pas la cause de ce crépitement.

Code source seulement : compile-le avec `./installer.sh` (macOS 15 ou plus récent, Command Line Tools).
