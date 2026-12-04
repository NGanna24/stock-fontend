// config/regimesFiscaux.js
// Régimes d'imposition de Côte d'Ivoire, selon le chiffre d'affaires annuel TTC (Code général des impôts).
export const REGIMES_FISCAUX = [
  { value: '', label: 'Non défini' },
  { value: 'tce', label: "Taxe communale de l'entreprenant (CA jusqu'à 5 millions)" },
  { value: 'tee', label: "Taxe d'État de l'entreprenant – TEE (5 à 50 millions)" },
  { value: 'rme', label: 'Régime des microentreprises – RME (50 à 200 millions)' },
  { value: 'rsi', label: "Réel simplifié d'imposition – RSI (200 à 500 millions)" },
  { value: 'rni', label: "Réel normal d'imposition – RNI (plus de 500 millions)" },
];

// Anciens choix (avant les régimes ivoiriens) : affichés tant qu'ils ne sont pas remplacés
const ANCIENS = { forfait: 'Forfait (ancien choix)', simplifie: 'Simplifié (ancien choix)', reel: 'Réel (ancien choix)' };

/** Libellé d'un régime enregistré. */
export function libelleRegime(valeur) {
  if (!valeur) return 'Non défini';
  return REGIMES_FISCAUX.find((r) => r.value === valeur)?.label || ANCIENS[valeur] || valeur;
}

/** Choix de la liste : les régimes ivoiriens, plus l'ancien choix du magasin s'il en a un. */
export function choixRegimes(valeurActuelle) {
  if (!valeurActuelle || REGIMES_FISCAUX.some((r) => r.value === valeurActuelle)) return REGIMES_FISCAUX;
  return [...REGIMES_FISCAUX, { value: valeurActuelle, label: libelleRegime(valeurActuelle) }];
}
