// utils/uniteFacture.js
// Unité vendue affichée dans la colonne Qté des factures : « 2 Cartons », « 5 Pièces ».
// L'unité générique « Unité » n'est pas écrite (on garde juste le nombre).

/** Nom de l'unité vendue sur une ligne de vente ('' si aucune). */
export function nomUniteLigne(l) {
  const nom = String(l?.nom_unite_vente || l?.unite_vente_nom || l?.unite_nom || '').trim();
  return nom && !/^unit[ée]s?$/i.test(nom) ? nom : '';
}

/** Met le premier mot au pluriel au-delà de 1 (« Carton de 20 » → « Cartons de 20 »). */
function auPluriel(nom, qte) {
  if (!(Number(qte) > 1)) return nom;
  const espace = nom.indexOf(' ');
  const mot = espace > 0 ? nom.slice(0, espace) : nom;
  // Abréviations (kg, L, pc), sigles, mots déjà au pluriel : inchangés
  if (mot.length <= 3 || /[sxz]$/i.test(mot) || /[.\d]/.test(mot) || mot === mot.toUpperCase()) return nom;
  return espace > 0 ? `${mot}s${nom.slice(espace)}` : `${mot}s`;
}

/** Texte de la colonne Qté : « 2 Cartons » (format : mise en forme du nombre). */
export function quantiteAvecUnite(qte, ligne, format = (v) => String(v)) {
  const unite = nomUniteLigne(ligne);
  return unite ? `${format(qte)} ${auPluriel(unite, qte)}` : format(qte);
}
