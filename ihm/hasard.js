// SPDX-License-Identifier: GPL-3.0-only
// Le bouton Random d'une piste : un son au hasard (jumeau/tirage.js le tire et l'écoute), posé en une fois, ⌘Z le retire.
//   ctx.hasard.tirer(piste) · possible(piste) -> null ou la raison · tire(piste) -> vrai tant que c'est ce son-là
import { PISTE_BATTERIE } from './karma.js';
import { moteurConnu } from './jumeau/tirage.js';
import { wasmDe } from './jumeau/jumeau.js';

const MEMOIRE = 'fm1.tirages';
const DIVISEURS = [1, 2, 4, 8, 3, 6];                      // Division 0..5, pas par temps ; 6..8 : des temps entiers
const KITS_A_REMPLIR = /^(USR|MY HEX)/;                    // les kits de l'utilisateur, souvent vides
const mediane = (l) => l.toSorted((a, b) => a - b)[Math.floor(l.length / 2)];

// Les notes que le tirage doit bien jouer, et combien de temps elles durent : celles de la séquence, sinon do 3, do 4, sol 4.
export function jeuDe(p, bpm) {
  const pas = (p.pas ?? []).slice(0, p.params[29]);
  const notes = [...new Set(pas.filter((x) => x.temps === 'note').flatMap((x) => x.notes))].toSorted((a, b) => a - b);
  if (!notes.length) return { notes: [48, 60, 67], duree: 400 };
  const div = p.params[30];
  const parPas = (60000 / Math.max(40, bpm)) * (div < 6 ? 1 / DIVISEURS[div] : 2 ** (div - 5));
  const longueurs = [];
  pas.forEach((x, i) => {
    if (x.temps !== 'note') return;
    let n = 0;
    while (pas[i + n + 1]?.temps === 'liaison') n++;
    longueurs.push((n + p.params[32] / 127) * parPas);
  });
  const trois = notes.length < 4 ? notes : [notes[0], mediane(notes), notes.at(-1)];
  return { notes: trois, duree: Math.max(110, Math.min(600, mediane(longueurs))) };
}

// Ce que la piste demande à la voix : des accords écrits ou le mode Accord, des slides. Tous les pas, même hors de la boucle.
export function besoinsDe(p) {
  const joues = (p.pas ?? []).filter((x) => x.temps === 'note');
  return { accords: p.params[49] !== 0 || joues.some((x) => x.notes.length > 1), slides: joues.some((x) => x.glisse) };
}

export function creerHasard(ctx) {
  const { karma } = ctx;
  let labo = null;                 // {version, ouverture, fermer} : un seul par version, même pendant son chargement
  const recents = {};              // piste -> derniers modèles ou kits sortis, pour ne pas y revenir tout de suite
  const enCours = new Map();       // piste -> un clic de plus attend
  let tirages = {};
  try { tirages = JSON.parse(globalThis.localStorage?.getItem(MEMOIRE) ?? '{}') ?? {}; } catch { /* sans mémoire */ }

  function ouvrirLabo() {
    const { version } = karma.etat.machine;
    if (labo?.version === version) return labo.ouverture;
    labo?.fermer('labo remplacé');
    const worker = new Worker(new URL('./jumeau/labo-worker.js', import.meta.url), { type: 'module' });
    const attentes = new Map();
    let n = 0;
    let ferme = '';                // la raison : rien ne doit attendre un worker arrêté
    const moi = { version };
    moi.fermer = (raison) => {
      ferme = raison;
      worker.terminate();
      for (const a of attentes.values()) a.reject(new Error(raison));
      attentes.clear();
      if (labo === moi) labo = null;                   // raté ou arrêté : le clic suivant recommence
    };
    worker.addEventListener('message', ({ data }) => {
      const a = attentes.get(data.id);
      attentes.delete(data.id);
      if (data.erreur) a?.reject(new Error(data.erreur)); else a?.resolve(data.resultat);
    });
    worker.addEventListener('error', () => moi.fermer('labo arrêté'));
    const demander = (message) => {
      if (ferme) return Promise.reject(new Error(ferme));
      const a = Promise.withResolvers();
      attentes.set(++n, a);
      worker.postMessage({ id: n, ...message });
      return a.promise;
    };
    labo = moi;
    moi.ouverture = (async () => {
      try {
        await demander({ wasm: await wasmDe(version) });
        return { demander };
      } catch (erreur) { moi.fermer(erreur.message); throw erreur; }
    })();
    return moi.ouverture;
  }

  const retenir = (piste, x, combien) => { recents[piste] = [x, ...(recents[piste] ?? []).filter((y) => y !== x)].slice(0, combien); };

  function kit() {
    const p = karma.etat.pistes[PISTE_BATTERIE];
    const { pE0 } = karma.etat.machine;
    const d = karma.desc(PISTE_BATTERIE, pE0);
    const passes = new Set([p.params[pE0], ...(recents[PISTE_BATTERIE] ?? [])]);
    const libres = d.noms.map((nom, k) => [nom, d.min + k]).filter(([nom, v]) => !KITS_A_REMPLIR.test(nom) && !passes.has(v));
    const [, v] = libres[Math.floor(Math.random() * libres.length)];
    retenir(PISTE_BATTERIE, v, 10);
    return ctx.transaction('Kit au hasard', () => karma.regler(PISTE_BATTERIE, pE0, v));
  }

  async function son(piste) {
    const p = karma.etat.pistes[piste];
    const { moteur, preset } = p;
    const nom = karma.etat.machine.moteurs[moteur];
    const { demander } = await ouvrirLabo();
    const r = await demander({
      demande: { piste, moteur, nom, presets: karma.etat.sons[moteur].presets, params: [...p.params], evite: recents[piste], ...jeuDe(p, karma.etat.globaux[0]), ...besoinsDe(p) },
    });
    if (karma.etat.pistes[piste].moteur !== moteur) return;                // le moteur a changé pendant le tirage
    if (r.modele !== null) retenir(piste, r.modele, nom === 'PLAITS' ? 5 : 2);
    const change = Object.entries(r.son).map(([id, v]) => [Number(id), v]).filter(([id, v]) => p.params[id] !== v);
    tirages[piste] = { moteur, preset, son: change.filter(([id]) => id >= karma.etat.machine.pE0) };       // avant : la carte se relit à chaque réglage
    try { globalThis.localStorage?.setItem(MEMOIRE, JSON.stringify(tirages)); } catch { /* sans mémoire */ }
    await ctx.transaction(`Son au hasard, piste ${piste + 1}`, () => karma.reglerSon(piste, change));
  }

  return {
    possible(piste) {
      const p = karma.etat.pistes[piste];
      if (!karma.etat.pret || !p) return 'Branche le FM-1.';
      return p.batterie || moteurConnu(karma.etat.machine.moteurs[p.moteur]) ? null : 'Pas de tirage au hasard pour ce moteur.';
    },
    // Reconnu à ses réglages : ⌘Z, un autre son ou une relance de l'appli n'ont rien à lui dire.
    tire(piste) {
      const [t, p] = [tirages[piste], karma.etat.pistes[piste]];
      if (!t || !p || p.moteur !== t.moteur || p.preset !== t.preset) return false;
      return t.son.filter(([id, v]) => p.params[id] === v).length * 2 >= t.son.length;
    },
    async tirer(piste) {
      if (this.possible(piste)) return;
      if (enCours.has(piste)) { enCours.set(piste, true); return; }
      enCours.set(piste, false);
      try {
        do {
          enCours.set(piste, false);
          await (piste === PISTE_BATTERIE ? kit() : son(piste));
        } while (enCours.get(piste));
      } catch (erreur) { ctx.dire(erreur.message, 'erreur'); } finally { enCours.delete(piste); }
    },
  };
}
