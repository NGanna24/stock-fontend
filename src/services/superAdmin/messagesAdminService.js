// services/superAdmin/messagesAdminService.js
// Messages envoyés sur les téléphones (le jeton est ajouté par SuperAdminAuthContext).
import axios from 'axios';
import API_URL from '../../config/api';

const M = API_URL.ADMIN.MESSAGES;
const lire = async (url, params) => (await axios.get(url, { params })).data;

const MessagesAdminService = {
    annonces: () => lire(M.ANNONCES),
    destinataires: (cible, pays) => lire(M.DESTINATAIRES, { cible, pays }),
    envoyer: async (donnees) => (await axios.post(M.ANNONCES, donnees)).data,
    annuler: async (id) => (await axios.delete(M.ANNONCE(id))).data,

    fetes: () => lire(M.FETES),
    ajouterFete: async (donnees) => (await axios.post(M.FETES, donnees)).data,
    modifierFete: async (id, donnees) => (await axios.put(M.FETE(id), donnees)).data,
    supprimerFete: async (id) => (await axios.delete(M.FETE(id))).data,

    reglages: () => lire(M.REGLAGES),
    enregistrerReglages: async (donnees) => (await axios.put(M.REGLAGES, donnees)).data,
};

export default MessagesAdminService;
