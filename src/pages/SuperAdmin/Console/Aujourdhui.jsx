// pages/SuperAdmin/Console/Aujourdhui.jsx
// Page d'accueil de la console : 4 chiffres clés, ce qui est à traiter (avec l'action directe),
// les derniers patrons inscrits et ce qui se passe dans les magasins.
// Remplace « Vue d'ensemble » et « Alertes » (les graphiques sont dans Croissance).
import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Store, Banknote, ShoppingCart, UserPlus, Activity, ChevronRight, AlertTriangle } from 'lucide-react';
import Alertes from '../Suivi/Alertes';
import { court } from '../Suivi/graphiques';
import { Chargement, EnTete, Erreur, Integre, Panneau, dateCourte, fcfa, nombre, pluriel, useChargement } from '../Suivi/outils';
import { Tuile, chargerPlateforme, ecart, initiales, salutation, serieDouzeMois } from './commun';
import './Console.css';

export default function Aujourdhui() {
  const navigate = useNavigate();
  const { donnees, chargement, erreur, recharger } = useChargement(chargerPlateforme, []);
  const [cle, setCle] = React.useState(0); // recharge aussi la liste « À traiter »

  const d = donnees || {};
  const st = d.stats || {};
  const tot = st.totaux || {};
  const rt = d.rev?.totaux || {};
  const jours = d.ap?.jours || [];
  const douze = serieDouzeMois(st, d.rev || {});

  const ventes30 = jours.reduce((s, j) => s + j.ventes, 0);
  const chiffre30 = jours.reduce((s, j) => s + j.chiffre, 0);
  const moitie = (k) => ecart(jours.slice(15).reduce((s, j) => s + j[k], 0), jours.slice(0, 15).reduce((s, j) => s + j[k], 0), 5);
  const inscritsMois = douze.length ? douze[douze.length - 1].inscriptions : 0;

  const derniers = d.dash?.derniers_utilisateurs || [];
  const evts = d.act?.evenements || [];

  const toutRecharger = () => { recharger(); setCle((k) => k + 1); };

  return (
    <div className="su vd">
      <EnTete
        titre={`${salutation()}, voici Miyo aujourd'hui`}
        sous={new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
        chargement={chargement}
        onRecharger={toutRecharger}
      />
      <Erreur texte={erreur} onRecharger={recharger} />

      {chargement && !donnees ? <Chargement /> : donnees && (
        <div className="vd-tuiles">
          <Tuile icone={Users} libelle="Patrons" valeur={nombre(tot.patrons)} sous={`${pluriel(inscritsMois, 'nouveau', 'nouveaux')} ce mois-ci · ${nombre(tot.employes)} employés`}
            serie={douze} cle="inscriptions" onClick={() => navigate('/super-admin/patrons')} />
          <Tuile icone={Store} libelle="Magasins actifs" valeur={nombre(tot.actifs_7j)} unite={`/ ${nombre(tot.magasins)}`}
            sous={`cette semaine · ${nombre(tot.actifs_30j)} sur 30 jours`} tendance={moitie('magasins')}
            serie={jours} cle="magasins" onClick={() => navigate('/super-admin/journal')} />
          <Tuile icone={Banknote} libelle="Encaissé ce mois-ci" valeur={court(rt.ce_mois)} unite="FCFA"
            sous={`Attendu par mois : ${fcfa(rt.revenu_mensuel)}`} tendance={ecart(rt.ce_mois, rt.mois_dernier)}
            serie={douze} cle="encaisse" onClick={() => navigate('/super-admin/argent?onglet=revenus')} />
          <Tuile icone={ShoppingCart} libelle="Ventes (30 jours)" valeur={nombre(ventes30)}
            sous={`${fcfa(chiffre30)} dans les magasins`} tendance={moitie('ventes')}
            serie={jours} cle="ventes" onClick={() => navigate('/super-admin/croissance')} />
        </div>
      )}

      {/* À traiter : la liste des alertes, avec le bouton d'action sur chaque ligne */}
      <h2 className="cs-titre"><AlertTriangle size={17} /> À traiter</h2>
      <div className="cs-traiter"><Integre><Alertes key={cle} /></Integre></div>

      {donnees && (
        <div className="vd-ligne vd-ligne--2">
          <Panneau titre="Derniers patrons inscrits" icone={UserPlus} sansMarge
            actions={<button type="button" className="su-lien" onClick={() => navigate('/super-admin/patrons')}>Tous les patrons <ChevronRight size={14} /></button>}>
            {derniers.length === 0 ? <p className="vd-vide">Aucun patron.</p> : (
              <ol className="vd-patrons">
                {derniers.slice(0, 6).map((u) => (
                  <li key={u.id_utilisateur}>
                    <button type="button" onClick={() => navigate(`/super-admin/patrons/${u.id_utilisateur}`)}>
                      <span className="vd-avatar">{initiales(u.fullname)}</span>
                      <span className="vd-patron-txt">
                        <strong>{u.fullname}</strong>
                        <small>{u.nom_magasin || 'Magasin pas encore renseigné'}{u.ville ? ` · ${u.ville}` : ''}</small>
                      </span>
                      <span className="vd-patron-date">
                        {dateCourte(u.date_creation)}
                        <small>{u.derniere_connexion ? 'Déjà connecté' : 'Jamais connecté'}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </Panneau>
          <Panneau titre="Ce qui se passe" sous="Dernières actions dans les magasins" icone={Activity} sansMarge
            actions={<button type="button" className="su-lien" onClick={() => navigate('/super-admin/journal')}>Tout voir <ChevronRight size={14} /></button>}>
            {evts.length === 0 ? <p className="vd-vide">Rien cette semaine.</p> : (
              <ol className="vd-fil">
                {evts.map((e, i) => (
                  <li key={i}>
                    <span className="vd-fil-txt">
                      <strong>{e.acteur_nom && /^[a-zà-ÿ]/.test(e.libelle || '') ? `${e.acteur_nom} ${e.libelle}` : e.libelle}</strong>
                      <small>{[e.nom_magasin, e.ville].filter(Boolean).join(' · ')}{e.montant ? ` · ${fcfa(e.montant)}` : ''}</small>
                    </span>
                    <span className="vd-fil-date">{(e.date_action || '').slice(11, 16)}<small>{dateCourte(e.date_action)}</small></span>
                  </li>
                ))}
              </ol>
            )}
          </Panneau>
        </div>
      )}
    </div>
  );
}
