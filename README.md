**English** | [Français](README.fr.md)

# KarMAC

A macOS control panel for the M-VAVE FM-1 synthesizer running the [KARMA](https://github.com/eatyourgreensstudio-dotcom/karma-fm1) firmware: every setting on one screen, a live step sequencer, songs kept on the Mac, WAV recording and backups. The app is called **KarMAC - FM1**.

> **Without the KARMA firmware on your FM-1, KarMAC is useless.** KARMA is the original project, by Ariel Muchnik: **<https://github.com/eatyourgreensstudio-dotcom/karma-fm1>**. All the credit for the sound goes to KARMA and the projects it is built on. KarMAC only talks to it over USB.

![The KarMAC panel](docs/captures/panneau-2560x1280.png)

I use it with **KARMA 3.2**, and I used it with 3.1.6 before. I have not tried other versions. The interface is **in French only**. The screenshots come from the built-in simulator, with a demo loop.

## Install

macOS 15 or later and the Xcode Command Line Tools. I use it on an Apple Silicon Mac; I have not tried it on an Intel Mac.

```
xcode-select --install
git clone https://github.com/ThomasHMD/KarMAC.git
cd KarMAC
./installer.sh
```

`installer.sh` builds the app, installs it as `~/Applications/KarMAC - FM1.app` and adds a small login agent that opens it when you plug in the FM-1. To remove both (your files stay in `~/Music/FM-1`): `./installer.sh --retirer`.

- **Gatekeeper**: the app is signed ad hoc and is not notarized. Use `git clone`, not the ZIP download, which quarantines the files.
- **Microphone**: macOS sees the FM-1 as a microphone. It asks for access the first time, and the app is signed so that the permission is kept after a rebuild. It is used to play the FM-1 on your speakers, and to record it when you ask.

## Plugging in

1. Install KARMA on the FM-1 first, with [its installer](https://eatyourgreensstudio-dotcom.github.io/karma-fm1/webapp/installer/).
2. Connect the FM-1 with a USB data cable. The app opens by itself and is meant to close when you unplug.
3. A MIDI keyboard must be connected to the **Mac** by USB. If it is also wired to the FM-1's MIDI socket, turn on **Two cables** ("Deux câbles").
4. Close the KARMA web editor while the app is running: the firmware answers one question at a time.

## What it does

- **All settings**, synchronised both ways, with a tooltip on each ([list](docs/PARAMETRES.md), French). ⌘Z undoes.
- **Random** on each track: a random but playable sound, tried first in a simulated KARMA. The sequence does not move. On the drums it picks another factory kit.
- **96 DX7 sounds by name**: KARMA hides them in track 3, behind DX BANK A, B and C and the HARM knob. The sound list shows each one by its name (E.PIANO 1, SITAR, STRINGS 2…); one click sets the bank and the knob, and the name follows when you turn HARM on the FM-1.
- **Live sequencer**: three synth tracks and drums, pads, recording from a MIDI keyboard. Drag a note to move it, Option-drag or ⌘D to duplicate it, pull its edge to change its length. **Several notes at once**: the select button ("Sélectionner"), or ⌘-drag, then move, copy or delete them together.
- **Key and scale** of the song, with optional transposition. **Space** starts and stops playback; **LOOP | SONG**, next to the play button, picks what it plays: your loop or the whole song.
- **Songs** ("Chanson"): the three songs of the FM-1, SONG 1 to 3, open in one click, and the one you leave is kept by itself (this needs a KARMA that opens them over USB, see [Limits](#limits)). See what loops A to D contain, load, store or empty them, send a loop to another song, set their order and length with the mouse, and keep whole songs on the Mac, as many as you want. A **blank page** ("Page blanche") starts over, and one ⌘Z takes it back. In SONG mode, a bar shows where the song is.
- **Help** ("Aide"): seven illustrated pages, from the model (three songs, four loops) to the gestures, with KARMA's own screens. [Read it here](docs/HELP.md) (also [in French](docs/AIDE.fr.md)).
- **WAV recording**: "La chanson, d'un coup" renders the whole song on the Mac in a few seconds, without the FM-1 playing it, with 5 to 15 more seconds before and after if you want to hear the texture there (rain, wind); "Ce que je joue" records live; "Piste par piste" (track by track) renders your loop, one file per track with its effects, one for the texture, and the mix. The files go to the folder of your choice.
- **Backups** in `~/Music/FM-1/Sauvegardes/`, in the format of the KARMA web editor.
- **Tempo and sound**: one MIDI clock for the FM-1 and your keyboard, and the FM-1's USB audio on the Mac.
- **KARMA updates**: with the FM-1 plugged in, the app asks GitHub once a day for the latest release. It tells you and opens the official installer. It never writes the firmware.
- **Simulated screen**: KARMA does not send its screen over USB, so the app runs KARMA compiled to WebAssembly. It is a simulation, not necessarily the page shown on your FM-1.

![The live sequencer](docs/captures/sequenceur-2560x1280.png)

![The drum track](docs/captures/batterie-2560x1280.png)

![The key and scale menu](docs/captures/tonalite-2560x1280.png)

![The song window](docs/captures/chanson.png)

![The help window](docs/captures/aide.png)

![The WAV recording panel](docs/captures/enregistrement.png)

![The connections menu](docs/captures/branchements.png)

## Limits

- **The app writes to your synth** (settings, sequences, projects, restore). Back up your FM-1 with the KARMA web editor first, and use it at your own risk.
- Tried on a real FM-1 with KARMA 3.2: play and stop, sequencer (move, duplicate, several notes at once, undo), LOOP | SONG, blank page and back, loops kept on the Mac, the song window (keep and load a song, store into and empty a loop, the order, ⌘Z), Random, WAV live, track by track and the whole song at once, tempo.
- Not tried on the real machine: the 8-channel STEMS mode, restoring to permanent memory, the KARMA update button, the ACID GEN page, the File menu shortcuts and panels, drag and drop of files, unplugging the cable while the app is open, Two cables (virtual MIDI ports only). My keyboard's arpeggiator (MiniLab, Sync = Ext) has not been tried with the current version.
- KARMA 3.2 screen saver: after one minute on the HOME page, the FM-1 answers more slowly over USB, and the playhead is then about 30 ms late. Leaving another page displayed should avoid it (read in the code, not tried).
- KARMA's PLAITS engine: going to the FOLD model and back to the previous one crashes the simulator. I have not tried it on the machine. Random never picks FOLD. Reported to the author: https://github.com/eatyourgreensstudio-dotcom/karma-fm1/issues/6 (proposed fix: https://github.com/eatyourgreensstudio-dotcom/karma-fm1/pull/7).
- "La chanson, d'un coup" and "Piste par piste" come from the simulator, not from the machine: the same KARMA and the same settings, so the same notes, but not the same take sample for sample. The app does not read your USR1 to USR4 sounds: they are missing from the song, and a loop that uses them is played by the FM-1 instead, once per track. The tracks laid over each other are not exactly the mix: the MASTER limiter, CLOUD and DUST work on each one separately.
- The new things of KARMA 3.2 (sample recording, vocoder, Bluetooth) have no controls in the app.
- **SONG 1 to 3 need a KARMA that opens them over USB.** KARMA 3.2 does not: I wrote that part and proposed it, see https://github.com/eatyourgreensstudio-dotcom/karma-fm1/pull/9. Without it, the app says so, songs are kept and loaded from the Mac, the Mac cannot switch the FM-1 to SONG mode (press HOME, SAVE, OCT−), and a song started from the app starts over until you stop it.
- Songs: The playhead can be wrong for a moment at each loop change. A song has one tempo: KARMA keeps the current one from loop to loop, and may write it into the loops it plays. Give all the loops of a song the same tempo (KarMAC warns you when they differ).

## The simulator and its sources

Both binaries are built from KARMA's sources plus [`ihm/jumeau/karma_jumeau.c`](ihm/jumeau/karma_jumeau.c):

- `ihm/jumeau/karma.wasm`: tag `v3.1.6`, commit `1d67ab9`.
- `ihm/jumeau/karma-3.2.wasm`: tag `v3.2` (commit `0856dd0`) plus my pull request https://github.com/eatyourgreensstudio-dotcom/karma-fm1/pull/9, branch [`songs-over-usb`](https://github.com/ThomasHMD/karma-fm1/tree/songs-over-usb), commit `59de3ff`.

[`ihm/jumeau/compiler.sh`](ihm/jumeau/compiler.sh) changes the KARMA sources slightly, on a copy: it renames `stem_take`, which the simulator replaces with its own to get each track separately, and fixes two lines: one in `eng_prism.c`, so that the FOLD bug does not crash the simulator, and, for 3.2 only, one in `voice.c`, so that tied notes of a PLAITS sound (the DX7 ones included) start again instead of fading out. The official KARMA 3.2 still has that second bug. To rebuild you need git, `zig` and `python3` with Pillow, and folders outside the repository:

```
KARMA_DEPOT=https://github.com/ThomasHMD/karma-fm1 KARMA_TAG=songs-over-usb KARMA_COMMIT=59de3ff sh outils/sources-karma.sh ~/karmac-32
KARMA_SORTIE=ihm/jumeau/karma-3.2.wasm sh ihm/jumeau/compiler.sh ~/karmac-32
sh outils/sources-karma.sh ~/karmac-316
sh ihm/jumeau/compiler.sh ~/karmac-316
```

The last command also copies the 3.1.6 licence files over those in `ihm/jumeau/`.

## Tests

No synth needed. With Node.js:

```
node essais/tout.mjs
node essais/gestes.mjs
node essais/calage.mjs
```

The browser tests use Google Chrome, or another Chromium with `CHROMIUM=<path>`:

```
node essais/compat.mjs
node essais/hasard.mjs
node essais/sequenceur.mjs
node essais/places.mjs
node essais/fiabilite.mjs
node essais/miroir.mjs
node essais/maj-karma.mjs
```

The other scripts in `essais/` expect `essais/reference.json`, a backup exported from your own FM-1, which is not included. One timing check in `tout.mjs` is tight and can fail by a few milliseconds.

## Licence

KarMAC is free software under the GNU General Public License, version 3 only ([`LICENSE`](LICENSE)). Copyright (C) 2026 ThomasHMD. The simulator is derived from KARMA, which is GPL-3.0-only. Third-party code and fonts: [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md).

## Disclaimer

An independent project, not affiliated with or endorsed by M-VAVE, the KARMA project, Felucca (Hügelton Instruments) or Arturia. Names and trademarks belong to their owners. There is no warranty.
