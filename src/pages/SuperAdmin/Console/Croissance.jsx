// pages/SuperAdmin/Console/Croissance.jsx
// Comment Miyo grandit et comment les magasins l'utilisent : le seul endroit avec les graphiques
// (évolution sur 12 mois, abonnements, activité, heures de vente, meilleurs magasins, villes).
// Remplace « Statistiques » et les graphiques de l'ancienne « Vue d'ensemble ».
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TrendingUp, CreditCard, Activity, Clock, Trophy, MapPin, ChevronRight } from 'lucide-react';
import { Courbe, Anneau, Jauge, Colonnes, court } from '../Suivi/graphiques';
import { Chargement, EnTete, Erreur, Panneau, fcfa, nombre, pluriel, useChargement } from '../Suivi/outils';
import { MOYENS, chargerPlateforme, serieDouzeMois } from './commun';
import './Console.css';

export default function Croissance() {
  const navigate = useNavigate();
  const { donnees, chargement, erreur, recharger } = useChargement(chargerPlateforme, []);
  const [vue, setVue] = useState('encaisse');

  const d = donnees || {};
  const st = d.stats || {};
  const ab = st.abonnements || {};
  const rv = d.rev || {};
  const rt = rv.totaux || {};
  const ap = d.ap || {};
  const jours = ap.jours || [];
  const douze = serieDouzeMois(st, rv);

  const ventes30 = jours.reduce((s, j) => s + j.ventes, 0);
  const actions30 = jours.reduce((s, j) => s + j.actions, 0);
  const heurePic = (ap.heures || []).reduce((m, h) => (h.ventes > (m?.ventes || 0) ? h : m), null);

  const VUES = {
    encaisse: { nom: 'Encaissé', format: fcfa, total: fcfa(douze.reduce((s, m) => s + m.encaisse, 0)), lib: 'encaissés sur 12 mois' },
    inscriptions: { nom: 'Nouveaux patrons', format: nombre, total: nombre(douze.reduce((s, m) => s + m.inscriptions, 0)), lib: 'inscrits sur 12 mois' },
    chiffre: { nom: "Chiffre d'affaires des magasins", format: fcfa, total: fcfa(douze.reduce((s, m) => s + m.chiffre, 0)), lib: 'vendus par les magasins sur 12 mois' },
  };
  const v = VUES[vue];

  const top = st.top_magasins || [];
  const maxTop = Math.max(1, ...top.map((m) => m.chiffre));

  return (
    <div className="su vd">
      <EnTete titre="Croissance" sous="Comment Miyo grandit et comment les magasins l'utilisent." chargement={chargement} onRecharger={recharger} />
      <Erreur texte={erreur} onRecharger={recharger} />

      {chargement && !donnees ? <Chargement /> : donnees && (
        <>
          <div className="vd-ligne vd-ligne--2-1">
            <Panneau
              titre="Évolution sur 12 mois"
              icone={TrendingUp}
              actions={(
                <div className="su-seg" role="group" aria-label="Valeur affichée">
                  {[['encaisse', 'Encaissé'], ['inscriptions', 'Inscriptions'], ['chiffre', 'Ventes des magasins']].map(([k, l]) => (
                    <button key={k} type="button" className={vue === k ? 'is-on' : ''} aria-pressed={vue === k} onClick={() => setVue(k)}>{l}</button>
                  ))}
                </div>
              )}
            >
              <Courbe serie={douze} series={[{ cle: vue, nom: v.nom }]} format={v.format} formatAxe={court} hauteur={330}
                total={{ valeur: v.total, libelle: v.lib }} />
            </Panneau>
            <Panneau titre="Abonnements" icone={CreditCard}
              actions={<button type="button" className="su-lien" onClick={() => navigate('/super-admin/argent')}>Gérer <ChevronRight size={14} /></button>}>
              <Anneau
                taille={170}
                donnees={[
                  { nom: 'Abonnés payants', valeur: ab.actifs, couleur: '#C2410C' },
                  { nom: "En période d'essai", valeur: ab.essai, couleur: '#FDBA74' },
                  { nom: 'Expirés', valeur: ab.expires, couleur: '#A8A29E' },
                ]}
                centre={{ valeur: `${ab.taux_conversion || 0} %`, libelle: 'conversion' }}
              />
              <ol className="vd-mini-liste">
                <li><span>À renouveler sous 30 jours</span><strong>{nombre(rt.nb_a_renouveler)} · {fcfa(rt.a_renouveler)}</strong></li>
                <li><span>Essais en cours</span><strong>{nombre(rt.nb_essais)} · {fcfa(rt.potentiel_essais)}</strong></li>
                <li><span>Moyen le plus utilisé</span><strong>{rv.par_moyen?.[0] ? (MOYENS[rv.par_moyen[0].moyen] || rv.par_moyen[0].moyen) : '-'}</strong></li>
              </ol>
            </Panneau>
          </div>

          <div className="vd-ligne vd-ligne--2-1">
            <Panneau titre="Activité des magasins" sous="Actions enregistrées chaque jour, 30 derniers jours" icone={Activity}
              actions={<button type="button" className="su-lien" onClick={() => navigate('/super-admin/journal')}>Voir le journal <ChevronRight size={14} /></button>}>
              <Courbe serie={jours} series={[{ cle: 'actions', nom: 'Actions' }, { cle: 'ventes', nom: 'Ventes', pointille: true }]} hauteur={250}
                total={{ valeur: nombre(actions30), libelle: `actions · ${pluriel(ventes30, 'vente')}` }} />
            </Panneau>
            <Panneau titre="Heures de vente" sous="Ventes par heure, 30 derniers jours" icone={Clock}>
              <Colonnes serie={(ap.heures || []).filter((h) => h.cle >= 6 && h.cle <= 22)} cle="ventes" nom="Ventes" hauteur={210} />
              {heurePic?.ventes > 0 && <p className="vd-note">Pic vers <strong>{heurePic.label}</strong> : évite de lancer une maintenance à cette heure-là.</p>}
            </Panneau>
          </div>

          <div className="vd-ligne vd-ligne--2">
            <Panneau titre="Meilleurs magasins" sous="Chiffre d'affaires sur 30 jours" icone={Trophy}>
              {top.length === 0 ? <p className="vd-vide">Aucune vente sur 30 jours.</p> : (
                <ol className="vd-top">
                  {top.slice(0, 8).map((m) => (
                    <li key={m.id_utilisateur}>
                      <button type="button" onClick={() => navigate(`/super-admin/patrons/${m.id_utilisateur}`)}>
                        <div className="vd-top-ligne">
                          <span className="vd-top-nom">{m.nom_magasin || m.fullname}</span>
                          <strong>{court(m.chiffre)} F</strong>
                        </div>
                        <div className="vd-top-piste"><span style={{ width: `${Math.max(4, (m.chiffre / maxTop) * 100)}%` }} /></div>
                        <small>{pluriel(m.ventes, 'vente')}{m.ville ? ` · ${m.ville}` : ''}</small>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </Panneau>
            <Panneau titre="Où sont les magasins" icone={MapPin}
              actions={<button type="button" className="su-lien" onClick={() => navigate('/super-admin/patrons?vue=carte')}>Carte <ChevronRight size={14} /></button>}>
              <div className="cs-villes">
                <Anneau taille={150} donnees={(st.villes || []).map((x) => ({ nom: x.ville || 'Non renseignée', valeur: x.n }))} centre={{ libelle: 'magasins' }} />
                <div className="vd-gps">
                  <Jauge valeur={ap.gps?.geo || 0} objectif={ap.gps?.total || 0} libelle="avec position GPS" />
                </div>
              </div>
            </Panneau>
          </div>
        </>
      )}
    </div>
  );
}
