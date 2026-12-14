// components/SelectSearch/creerReference.js
// Ajout sur place d'une catégorie, d'une marque ou d'un modèle depuis un
// formulaire produit : on crée, on l'ajoute à la liste, et il est choisi.
import CategorieService from '../../services/categorieService';
import MarqueService from '../../services/marqueService';
import ModeleService from '../../services/modeleService';

const CREER = {
    categorie: (token, nom) => CategorieService.createCategory(token, { nom }),
    marque: (token, nom) => MarqueService.createMarque(token, { nom }),
    modele: (token, nom) => ModeleService.createModele(token, { nom }),
};

const parNom = (a, b) => String(a.nom || '').localeCompare(String(b.nom || ''), 'fr', { sensitivity: 'base' });

/** Renvoie la fonction onCreate de SelectSearch pour ce type de référence */
export const creerReference = (type, token, setListe) => async (nom) => {
    const r = await CREER[type](token, nom);
    const cree = r?.data || null;
    if (!cree) throw new Error(r?.message || "L'ajout n'a pas marché");
    setListe((liste) => [...(liste || []), cree].sort(parNom));
    return cree;
};
