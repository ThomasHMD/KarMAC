// Pont vers l'appli (WKScriptMessageHandlerWithReply). Formes des appels : en tête de pont.js.

const envoyer = (message) => window.webkit.messageHandlers.fm1.postMessage(message);

export async function creerPont() {
  const abonnes = { push: new Set(), midi: new Set(), etat: new Set(), horloge: new Set(), son: new Set(), menu: new Set() };
  let dernierEtat;
  let derniereHorloge;

  const diffuser = (type, donnees) => {
    for (const fn of abonnes[type] ?? []) {
      try { fn(donnees); } catch (erreur) { console.error(erreur); }
    }
  };
  // Appelé par le Swift.
  window.__fm1 = (type, donnees) => {
    if (type === 'etat') dernierEtat = donnees;
    if (type === 'horloge') derniereHorloge = donnees;
    if (type === 'push') donnees = { cmd: donnees.cmd, octets: Uint8Array.from(donnees.octets) };
    diffuser(type, donnees);
  };

  const fichiers = {
    'fichiers.lire': async (args) => JSON.parse(await envoyer({ t: 'appeler', nom: 'fichiers.lire', args })),
    'fichiers.importer': async () => {
      const r = await envoyer({ t: 'appeler', nom: 'fichiers.importer', args: {} });
      return r.annule ? r : { nom: r.nom, contenu: JSON.parse(r.contenu) };
    },
  };
  const enTexte = (args) => (args.contenu === undefined || typeof args.contenu === 'string'
    ? args
    : { ...args, contenu: JSON.stringify(args.contenu, null, 1) });

  const pont = {
    natif: true,
    async sysex(cmd, args = [], { delai, reprises } = {}) {
      const octets = await envoyer({ t: 'sysex', cmd, args: Array.from(args), delai, reprises });
      return Uint8Array.from(octets);
    },
    sur(type, fn) {
      abonnes[type].add(fn);
      if (type === 'etat' && dernierEtat) fn(dernierEtat);
      if (type === 'horloge' && derniereHorloge) fn(derniereHorloge);
      return () => abonnes[type].delete(fn);
    },
    appeler(nom, args = {}) {
      return fichiers[nom]?.(args) ?? envoyer({ t: 'appeler', nom, args: enTexte(args) });
    },
  };

  // Pas de menu du clic droit dans l'appli.
  addEventListener('contextmenu', (e) => e.preventDefault());
  dernierEtat = await envoyer({ t: 'pret' });
  return pont;
}
