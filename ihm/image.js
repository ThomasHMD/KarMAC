// SPDX-License-Identifier: GPL-3.0-only
// « À la prochaine image », même quand la page n'est pas visible : WebKit suspend alors requestAnimationFrame (écran
// du Mac éteint, fenêtre cachée) et l'écran resterait vide. Un minuteur prend le relais ; `f` ne passe qu'une fois.
export const image = (f) => {
  let minuterie;
  let demande;
  let fait = false;
  const une = () => {
    if (fait) return;
    fait = true;
    clearTimeout(minuterie);
    cancelAnimationFrame(demande);          // page cachée : sinon les rappels s'empilent et passent tous au réveil
    f();
  };
  minuterie = setTimeout(une, 250);
  demande = requestAnimationFrame(une);
};
