// La télécommande : quelques ordres fixes donnés à l'appli ouverte depuis une commande (`FM-1 --pilote lecture`), sans
// toucher à la souris ni au clavier.
// Chaque ordre fait ce que fait son bouton, rien de plus, et s'annule de même (⌘Z) ; aucun n'écrit dans la mémoire permanente du FM-1.
// `prise` et `finprise` : le bouton « Ce que je joue » (un WAV dans ~/Music/FM-1/Enregistrements) ; `enregistrer-pistes` :
// « Piste par piste », deux minutes de son environ. `finprise` arrête l'un comme l'autre.
export const ORDRES = ['etat', 'lecture', 'arret', 'random', 'annuler', 'prise', 'finprise', 'enregistrer-pistes'];

export function creerPilote(ctx) {
  const { karma, miroir } = ctx;
  let relais = null;
  let tempo = null;
  let wav = null;
  ctx.pont.sur('etat', (e) => { relais = e.relais ?? null; tempo = e.tempo ?? null; wav = e.wav ?? null; });
  const etat = () => ({
    connecte: Boolean(karma.etat.connecte), joue: Boolean(ctx.lecture.joue), synchro: Boolean(tempo?.synchro), bpm: karma.etat.globaux[0],
    pistes: karma.etat.pistes.map((_, i) => karma.nomSon(i)), surcharge: karma.etat.surcharge ?? null,
    relais: relais && { marche: relais.marche, retard: relais.retard, trous: relais.trous ?? 0, raccords: relais.raccords ?? 0, vides: relais.vides ?? 0, echos: relais.echos ?? 0, volume: relais.volume }, tete: miroir ? { calee: Boolean(miroir.cale), decalage: miroir.decalage } : null, prise: wav?.mode ?? null,
  });
  return async (ordre, piste) => {
    if (!ORDRES.includes(ordre)) throw new Error(`ordre inconnu : ${ordre} (${ORDRES.join(', ')})`);
    if (ordre !== 'etat' && !karma.etat.pret) throw new Error('le FM-1 n’est pas prêt');
    if (ordre === 'lecture' && !ctx.lecture.joue) await ctx.lecture.basculer();
    if (ordre === 'arret' && ctx.lecture.joue) await ctx.lecture.arreter();
    if (ordre === 'annuler') await ctx.histoire.annuler();
    if (ordre === 'prise' && !wav?.mode) await ctx.pont.appeler('wav.direct', { noms: [0, 1, 2].map((i) => karma.nomSon(i)) });
    if (ordre === 'finprise' && wav?.mode === 'direct') await ctx.pont.appeler('wav.arreter');
    if (ordre === 'finprise') ctx.arreterSerie?.();
    if (ordre === 'enregistrer-pistes' && !wav?.mode) ctx.pisteParPiste();
    if (ordre === 'random') {
      if (![1, 2, 3, 4].includes(piste)) throw new Error('piste : 1 à 4');
      await ctx.hasard.tirer(piste - 1);
    }
    return etat();
  };
}
