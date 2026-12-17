// services/rappelService.js — rappels (tâches à ne pas oublier, avec notification sur le téléphone)
import API_URL from '../config/api';
import axios from 'axios';

const U = API_URL.RAPPELS;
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

/** Évènement : la page et le menu se rafraîchissent après un changement */
export const EVENEMENT_RAPPELS = 'miyo:rappels';
export const signalerRappels = () => window.dispatchEvent(new CustomEvent(EVENEMENT_RAPPELS));

const RappelService = {
    /** vue : 'actifs' | 'faits' */
    liste: (token, vue = 'actifs') => req(axios.get(U.LISTE, { headers: entetes(token), params: { vue } })),
    compte: (token) => req(axios.get(U.COMPTE, { headers: entetes(token) })),
    personnes: (token) => req(axios.get(U.PERSONNES, { headers: entetes(token) })),
    /** { titre, note?, date_rappel: 'AAAA-MM-JJTHH:MM', repetition?, pour? } */
    creer: (token, data) => req(axios.post(U.LISTE, data, { headers: entetes(token) })),
    modifier: (token, id, data) => req(axios.put(U.UN(id), data, { headers: entetes(token) })),
    fait: (token, id) => req(axios.patch(U.FAIT(id), {}, { headers: entetes(token) })),
    /** { minutes } ou { date_rappel } */
    reporter: (token, id, data) => req(axios.patch(U.REPORTER(id), data, { headers: entetes(token) })),
    supprimer: (token, id) => req(axios.delete(U.UN(id), { headers: entetes(token) })),
};

export default RappelService;
