// utils/recherche.js
// Recherche tolérante, la même partout dans Miyo :
//   - sans majuscules ni accents (« amortisseur » trouve « Amortisseur ») ;
//   - chaque mot cherché séparément (« piston cd110 » trouve « Piston » du modèle « CD110 ») ;
//   - sans espaces ni tirets (« gn125 » trouve « GN-125 » ou « GN 125 », « ap125 » trouve « AP125-30 ») ;
//   - le pluriel ne compte pas (« amortisseurs » trouve « Amortisseur »).

export const sansAccent = (v) => String(v ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const serre = (v) => sansAccent(v).replace(/[^a-z0-9+]/g, "");
// Pluriel retiré seulement sur les mots, pas sur les codes (CG125S reste CG125S)
const singulier = (mot) => (mot.length > 3 && !/\d/.test(mot) && /[sx]$/.test(mot) && !/ss$/.test(mot) ? mot.slice(0, -1) : mot);

/**
 * @param {Array} champs     les textes du produit (nom, modèle, marque…)
 * @param {string} recherche ce que l'utilisateur a tapé
 */
export function correspondRecherche(champs, recherche) {
  const mots = sansAccent(recherche).split(/\s+/).filter(Boolean);
  if (!mots.length) return true;
  const texte = sansAccent(champs.filter((c) => c !== null && c !== undefined && c !== "").join(" "));
  const texteSerre = serre(texte);
  return mots.every((m) => {
    const s = singulier(m);
    return texte.includes(m) || texte.includes(s) || (serre(s) && texteSerre.includes(serre(s)));
  });
}

/** Clé de comparaison d'un nom de produit : « Amortisseurs », « amortisseur » et « AMORTISSEUR » donnent la même clé. */
export function cleTexte(v) {
  return sansAccent(v)
    .replace(/[^a-z0-9+]+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map(singulier)
    .join("");
}
