// services/brouillonCommandeService.js — commandes fournisseur commencées et pas encore validées
import API_URL from '../config/api';
import axios from 'axios';

const U = API_URL.BROUILLONS_COMMANDE;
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

const BrouillonCommandeService = {
    /** destination : 'magasin' ou 'e:<id_entrepot>' */
    liste: (token, destination) => req(axios.get(U.LISTE, { headers: entetes(token), params: destination ? { destination } : {} })),
    detail: (token, id) => req(axios.get(U.UN(id), { headers: entetes(token) })),
    /** id null = nouveau ; contenu = { id_fournisseur, date_commande, lignes } */
    enregistrer: (token, id, { destination, contenu }) => req(id
        ? axios.put(U.UN(id), { destination, contenu }, { headers: entetes(token) })
        : axios.post(U.LISTE, { destination, contenu }, { headers: entetes(token) })),
    supprimer: (token, id) => req(axios.delete(U.UN(id), { headers: entetes(token) })),
};

export default BrouillonCommandeService;
