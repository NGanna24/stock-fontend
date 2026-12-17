// services/demandeProduitService.js — le cahier des produits demandés par les clients
import API_URL from '../config/api';
import axios from 'axios';

const U = API_URL.DEMANDES_PRODUITS;
const entetes = (token) => ({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' });

const req = async (promise) => {
    try {
        return (await promise).data;
    } catch (error) {
        if (error.response) {
            const { status, data } = error.response;
            if (status === 401) throw new Error('Session expirée. Veuillez vous reconnecter.');
            throw new Error(data?.message || `Erreur ${status}`);
        }
        throw new Error('Serveur injoignable. Vérifiez votre connexion.');
    }
};

/** Nouvel évènement : la page et le menu se rafraîchissent après une demande notée */
export const EVENEMENT_DEMANDES = 'miyo:demandes-produits';
export const signalerDemandes = () => window.dispatchEvent(new CustomEvent(EVENEMENT_DEMANDES));

const DemandeProduitService = {
    /** vue : 'ouvertes' | 'toutes' → { groupes, resume } */
    liste: (token, vue = 'ouvertes') => req(axios.get(U.LISTE, { headers: entetes(token), params: { vue } })),
    compte: (token) => req(axios.get(U.COMPTE, { headers: entetes(token) })),
    /** { id_produit?, libelle?, quantite?, nomclient?, telephone?, note? } */
    creer: (token, data) => req(axios.post(U.LISTE, data, { headers: entetes(token) })),
    modifier: (token, id, data) => req(axios.put(U.UNE(id), data, { headers: entetes(token) })),
    /** { ids?: [], cle?: 'p:12', statut } */
    statut: (token, data) => req(axios.patch(U.STATUT, data, { headers: entetes(token) })),
    associer: (token, cle, id_produit) => req(axios.patch(U.ASSOCIER, { cle, id_produit }, { headers: entetes(token) })),
    supprimer: (token, id) => req(axios.delete(U.UNE(id), { headers: entetes(token) })),
    /** Met les produits (cles 'p:<id>') dans les brouillons de commande, un par fournisseur */
    commander: (token, cles) => req(axios.post(U.COMMANDER, { cles }, { headers: entetes(token) })),
};

export default DemandeProduitService;
