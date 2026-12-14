// pages/SuperAdmin/Console/commun.jsx
// Éléments partagés par les pages de la console réorganisée :
// chargement des chiffres de la plateforme, tuile de chiffre clé, onglets dans l'adresse.
import React, { useCallback } from 'react';
import { Navigate, useLocation, useParams, useSearchParams } from 'react-router-dom';
import AdminService from '../../../services/superAdmin/adminService';
import SuiviAdminService from '../../../services/superAdmin/suiviAdminService';
import MagasinAdminService from '../../../services/superAdmin/magasinAdminService';
import { Mini } from '../Suivi/graphiques';
import { Chargement } from '../Suivi/outils';

export const MOYENS = { wave: 'Wave', orange: 'Orange Money', mtn: 'MTN MoMo', moov: 'Moov Money', banque: 'Banque', especes: 'Espèces', autre: 'Non précisé' };

export const salutation = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
};

// Évolution en %, seulement quand la base de comparaison est assez grande pour avoir un sens
export const ecart = (a, b, base = 1) => {
  if (!b || b < base) return null;
  const p = Math.round(((a - b) / b) * 100);
  return Math.abs(p) > 300 ? null : p;
};

export const initiales = (n = '') => n.split(' ').filter(Boolean).map((m) => m[0]).join('').slice(0, 2).toUpperCase() || '?';

/** Tous les chiffres de la plateforme, en un seul chargement (une source qui échoue n'empêche pas les autres) */
export async function chargerPlateforme() {
  const [dash, stats, rev, ap, act] = await Promise.allSettled([
    AdminService.getDashboard(),
    SuiviAdminService.statistiques(),
    SuiviAdminService.revenus(),
    SuiviAdminService.apercu(),
    SuiviAdminService.activite({ jours: 7, limite: 6 }),
  ]);
  const val = (r) => (r.status === 'fulfilled' && r.value?.success !== false ? r.value : null);
  if (!val(stats) && !val(dash)) throw new Error('Chargement impossible');
  return { success: true, dash: val(dash), stats: val(stats), rev: val(rev), ap: val(ap), act: val(act) };
}

/** Séries des 12 derniers mois, alignées par mois */
export const serieDouzeMois = (st = {}, rv = {}) => (st.inscriptions || []).map((m, i) => ({
  cle: m.cle,
  label: m.label,
  inscriptions: m.patrons,
  encaisse: rv.serie?.[i]?.total || 0,
  ventes: st.ventes?.[i]?.ventes || 0,
  chiffre: st.ventes?.[i]?.chiffre || 0,
}));

export function Tuile({ icone: Icone, libelle, valeur, unite, sous, tendance, serie, cle, onClick }) {
  return (
    <button type="button" className="vd-tuile" onClick={onClick}>
      <div className="vd-tuile-haut">
        <span className="vd-tuile-icone"><Icone size={17} /></span>
        <span className="vd-tuile-lib">{libelle}</span>
        {tendance != null && (
          <span className={`vd-tendance ${tendance >= 0 ? 'is-haut' : 'is-bas'}`}>{tendance >= 0 ? '+' : ''}{tendance} %</span>
        )}
      </div>
      <div className="vd-tuile-valeur">{valeur}{unite && <small>{unite}</small>}</div>
      <div className="vd-tuile-sous">{sous}</div>
      {serie && <div className="vd-tuile-mini"><Mini serie={serie} cle={cle} /></div>}
    </button>
  );
}

/** Onglet courant lu dans l'adresse (?onglet=…), avec une valeur par défaut */
export function useOnglet(ids, defaut) {
  const [params, setParams] = useSearchParams();
  const brut = params.get('onglet');
  const actif = ids.includes(brut) ? brut : defaut;
  const changer = useCallback((id) => {
    const p = new URLSearchParams(params);
    if (id === defaut) p.delete('onglet'); else p.set('onglet', id);
    setParams(p, { replace: false });
  }, [params, setParams, defaut]);
  return [actif, changer];
}

/* ---------- Anciennes adresses de la console -> nouvelles pages ---------- */

/** Redirige en gardant les paramètres (?patron=12…) et en ajoutant ceux de la nouvelle page */
export function Vers({ to, extra = {} }) {
  const { search } = useLocation();
  const p = new URLSearchParams(search);
  Object.entries(extra).forEach(([k, v]) => { if (!p.has(k)) p.set(k, v); });
  const qs = p.toString();
  return <Navigate to={`${to}${qs ? `?${qs}` : ''}`} replace />;
}

/** /super-admin/utilisateurs/12 -> /super-admin/patrons/12 */
export function VersFichePatron() {
  const { id } = useParams();
  return <Navigate to={`/super-admin/patrons/${id}`} replace />;
}

/** /super-admin/magasins/5 -> fiche de son patron, onglet Magasin */
export function VersFicheMagasin() {
  const { id } = useParams();
  const [cible, setCible] = React.useState(null);
  React.useEffect(() => {
    let actif = true;
    MagasinAdminService.getDetail(id)
      .then((r) => { if (actif) setCible(r?.magasin?.id_utilisateur ? `/super-admin/patrons/${r.magasin.id_utilisateur}?onglet=magasin` : '/super-admin/patrons'); })
      .catch(() => { if (actif) setCible('/super-admin/patrons'); });
    return () => { actif = false; };
  }, [id]);
  return cible ? <Navigate to={cible} replace /> : <div className="su"><Chargement /></div>;
}
