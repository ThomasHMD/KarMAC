// La télécommande : quelques ordres fixes donnés à l'appli ouverte depuis une commande (`FM-1 --pilote lecture`), sans
// toucher à la souris ni au clavier.
// Chaque ordre fait ce que fait son bouton, rien de plus, et s'annule de même (⌘Z) ; aucun n'écrit en mémoire permanente.
export const ORDRES = ['etat', 'lecture', 'arret', 'random', 'annuler'];

export function creerPilote(ctx) {
  const { karma, miroir } = ctx;
  let relais = null;
  let tempo = null;
  ctx.pont.sur('etat', (e) => { relais = e.relais ?? null; tempo = e.tempo ?? null; });
  const etat = () => ({
    connecte: Boolean(karma.etat.connecte), joue: Boolean(ctx.lecture.joue), synchro: Boolean(tempo?.synchro), bpm: karma.etat.globaux[0],
    pistes: karma.etat.pistes.map((_, i) => karma.nomSon(i)), surcharge: karma.etat.surcharge ?? null,
    relais: relais && { marche: relais.marche, retard: relais.retard }, tete: miroir ? { calee: Boolean(miroir.cale), decalage: miroir.decalage } : null,
  });
  return async (ordre, piste) => {
    if (!ORDRES.includes(ordre)) throw new Error(`ordre inconnu : ${ordre} (${ORDRES.join(', ')})`);
    if (ordre !== 'etat' && !karma.etat.pret) throw new Error('le FM-1 n’est pas prêt');
    if (ordre === 'lecture' && !ctx.lecture.joue) await ctx.lecture.basculer();
    if (ordre === 'arret' && ctx.lecture.joue) await ctx.lecture.arreter();
    if (ordre === 'annuler') await ctx.histoire.annuler();
    if (ordre === 'random') {
      if (![1, 2, 3, 4].includes(piste)) throw new Error('piste : 1 à 4');
      await ctx.hasard.tirer(piste - 1);
    }
    return etat();
  };
}
