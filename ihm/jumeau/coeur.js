// SPDX-License-Identifier: GPL-3.0-only
// Enveloppe du firmware en WebAssembly (karma.wasm) : utilisable dans un Worker comme sous Node.
export const LARGEUR = 240;
export const HAUTEUR = 240;
export const BOUTONS = ['FX', 'SEL', 'ENV', 'LFO', 'EDIT', 'GLO', 'HOME', 'SAVE', 'ARP', 'SEQ', 'PLAY', 'REC', 'OCT-', 'OCT+'];
export const ENCODEURS = ['SELECT', 'ALGORITHM', 'PRESETS', 'KNOB 1', 'KNOB 2', 'KNOB 3', 'KNOB 4'];
const PUSH = new Set([23, 24, 26, 32]);

export async function creerCoeur(octetsWasm) {
  const module = await WebAssembly.compile(octetsWasm);
  const imports = {};
  for (const i of WebAssembly.Module.imports(module)) (imports[i.module] ??= {})[i.name] = () => 0;
  const x = (await WebAssembly.instantiate(module, imports)).exports;
  x._initialize?.();
  x.kj_boot();

  const vue = (ptr, n) => new Uint8Array(x.memory.buffer, ptr, n);

  // Les trames F0 7D 46 4C cmd … F7 sorties depuis le dernier appel : [{cmd, octets}].
  const trames = () => {
    const n = x.kj_out_take();
    const brut = vue(x.kj_out_ptr(), n).slice();
    const liste = [];
    for (let debut = brut.indexOf(0xF0); debut >= 0; debut = brut.indexOf(0xF0, debut + 1)) {
      const fin = brut.indexOf(0xF7, debut);
      if (fin < 0) break;
      if (brut[debut + 1] === 0x7D && brut[debut + 2] === 0x46 && brut[debut + 3] === 0x4C) {
        liste.push({ cmd: brut[debut + 4], octets: brut.slice(debut + 5, fin) });
      }
      debut = fin;
    }
    return liste;
  };

  return {
    // -> {reponse: Uint8Array | null, pushs: [{cmd, octets}]}
    sysex(cmd, args = []) {
      const message = [0xF0, 0x7D, 0x46, 0x4C, cmd, ...args, 0xF7];
      vue(x.kj_in_ptr(), message.length).set(message);
      x.kj_sysex(message.length);
      let reponse = null;
      const pushs = [];
      for (const t of trames()) {
        if (t.cmd === cmd && !PUSH.has(t.cmd)) reponse = t.octets;
        else pushs.push(t);
      }
      return { reponse, pushs };
    },
    avancer(trames_, audio) {
      x.kj_run(trames_, audio ? 1 : 0);
      return trames();
    },
    attendre(ms) { x.kj_elapse(ms); },
    midi(octets) { return x.kj_midi(octets[0], octets[1] ?? 0, octets[2] ?? 0) === 1; },
    midiSortie() {
      const liste = [];
      for (let p = x.kj_midi_out(); p; p = x.kj_midi_out()) liste.push([(p >>> 8) & 255, (p >>> 16) & 255, (p >>> 24) & 255]);
      return liste;
    },
    boutons(masque) { x.kj_buttons(masque >>> 0); },
    touches(masque) { x.kj_keys(masque >>> 0); },
    encodeur(role, n) { x.kj_enc(role, n); },
    lecture(joue) { x.kj_transport(joue ? 1 : 0); },
    joue: () => x.kj_playing() === 1,
    DUREE: (22 * 32) / 44.1,           // ms de musique par trame (kj_loop : 22 blocs de 32 échantillons), pas 16
    enAttente: () => x.kj_transport_req() !== 0,
    pas: () => [0, 1, 2, 3].map((t) => x.kj_step(t)),
    // Notes qui sonnent : pistes 1 à 3 en numéros MIDI, piste 4 en voies de batterie (0..15).
    notes: () => [0, 1, 2, 3].map((t) => {
      const mots = new Uint32Array(x.memory.buffer, x.kj_notes(t), 4);
      const liste = [];
      for (let n = 0; n < 128; n++) if (mots[n >> 5] & (1 << (n & 31))) liste.push(n);
      return liste;
    }),
    leds: () => ({
      boutons: x.kj_led_buttons(0), boutonsFaibles: x.kj_led_buttons(1),
      touches: x.kj_led_keys(0), touchesFaibles: x.kj_led_keys(1),
    }),
    // `ms` de son (mono, 22 050 Hz, -1..1), le temps de la machine avance d'autant. Absent d'un vieux karma.wasm.
    son: x.kj_son && ((ms) => {
      const [masque, tours] = [x.kj_son_taille() - 1, Math.max(1, Math.round(ms / ((22 * 32) / 44.1)))];
      const sortie = new Float32Array(tours * 352);
      let k = 0;
      for (let i = 0; i < tours; i++) {
        let j = x.kj_son_ecrits();
        x.kj_run(1, 1);
        const [fin, tampon] = [x.kj_son_ecrits(), new Int16Array(x.memory.buffer, x.kj_son(), masque + 1)];
        for (; j !== fin; j = (j + 1) >>> 0) sortie[k++] = tampon[j & masque] / 32768;
      }
      x.kj_out_take();
      return sortie.subarray(0, k);
    }),
    // LA PRISE (rendu.js) : le son de l'USB, 16 bits stéréo à 44 100 Hz. tour() avance de 704 trames et rend une vue à copier
    // avant le tour suivant. depart(), fin() : les trames, depuis l'ouverture, où la lecture a commencé et fini ; null avant.
    prise: x.kj_prise && ((graine = 0) => {
      x.kj_prise(1, graine >>> 0);
      const lue = (v) => (v >>> 0 === 0xFFFFFFFF ? null : v >>> 0);
      return {
        tour() {
          x.kj_run(1, 1);
          x.kj_out_take();
          return new Int16Array(x.memory.buffer, x.kj_pcm_ptr(), 1408);
        },
        depart: () => lue(x.kj_prise_depart()),
        fin: () => lue(x.kj_prise_fin()),
      };
    }),
    modeChanson(oui) { x.kj_chanson(oui ? 1 : 0); },
    // Pendant une prise : STOP au bloc près après tant de trames de lecture ; n'entendre que ces pistes ([] : aucune), `fond` :
    // le bruit de DUST avec. Tout joue quand même : les notes sont celles du mix.
    arreterA(trames_) { x.kj_arreter_a(trames_); },
    seules(pistes, fond) { x.kj_seules(pistes.reduce((m, t) => m | (1 << t), 0), fond ? 1 : 0); },
    // Toute la machine, pour y revenir : le même départ rejoue les mêmes échantillons.
    photo: () => new Uint8Array(x.memory.buffer).slice(),
    revenir(photo) { new Uint8Array(x.memory.buffer).set(photo); },
    generationEcran: () => x.kj_screen_gen(),
    // RGB565 (octets dans l'ordre de l'écran : fort puis faible) -> RGBA.
    ecran() {
      const src = vue(x.kj_screen(), LARGEUR * HAUTEUR * 2);
      const rgba = new Uint8ClampedArray(LARGEUR * HAUTEUR * 4);
      for (let i = 0, j = 0; j < rgba.length; i += 2, j += 4) {
        const v = (src[i] << 8) | src[i + 1];
        rgba[j] = ((v >> 11) * 527 + 23) >> 6;
        rgba[j + 1] = (((v >> 5) & 63) * 259 + 33) >> 6;
        rgba[j + 2] = ((v & 31) * 527 + 23) >> 6;
        rgba[j + 3] = 255;
      }
      return rgba;
    },
    couperFlashApres(n) { x.kj_fail_flash(n); },
  };
}
