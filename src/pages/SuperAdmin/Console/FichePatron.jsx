// pages/SuperAdmin/Console/FichePatron.jsx
// Une seule fiche par patron, en onglets :
//   Vue générale (compte, abonnement, activité) · Magasin (coordonnées, position GPS)
//   · Équipe et entrepôts · Données de test (effacer les essais ou supprimer le magasin).
// Remplace les deux fiches séparées « utilisateur » et « magasin ».
import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, LayoutDashboard, Store, Users, Warehouse, Eraser, UserRound, CheckCircle2, XCircle, ShieldAlert } from 'lucide-react';
import UtilisateurDetail from '../Utilisateurs/UtilisateurDetail';
import MagasinDetail from '../Magasins/MagasinDetail';
import NettoyageMagasin from '../Magasins/NettoyageMagasin';
import '../Magasins/MagasinDetail.css';
import UtilisateurAdminService from '../../../services/superAdmin/utilisateurAdminService';
import MagasinAdminService from '../../../services/superAdmin/magasinAdminService';
import SuiviAdminService from '../../../services/superAdmin/suiviAdminService';
import { Chargement, Erreur, Etat, Integre, Onglets, Panneau, dateCourte, dateHeure, nombre, useChargement } from '../Suivi/outils';
import { useOnglet } from './commun';
import './Console.css';

const ONGLETS = [
  { id: 'general', titre: 'Vue générale', icone: LayoutDashboard },
  { id: 'magasin', titre: 'Magasin', icone: Store },
  { id: 'equipe', titre: 'Équipe et entrepôts', icone: Users },
  { id: 'donnees', titre: 'Données de test', icone: Eraser },
];

export default function FichePatron() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [onglet, setOnglet] = useOnglet(ONGLETS.map((o) => o.id), 'general');
  const { donnees, erreur, recharger } = useChargement(() => UtilisateurAdminService.getDetail(id), [id]);
  const magasins = donnees?.magasins || [];
  const [idMagasin, setIdMagasin] = useState(null);

  // Magasin affiché : le premier du patron (un patron a en principe un seul magasin)
  useEffect(() => {
    if (magasins.length && !magasins.some((m) => String(m.id_magasin) === String(idMagasin))) {
      setIdMagasin(magasins[0].id_magasin);
    }
  }, [magasins, idMagasin]);

  const ouvrirMagasin = (idM) => { setIdMagasin(idM); setOnglet('magasin'); };
  const nom = donnees?.utilisateur?.fullname;

  return (
    <div className="su cs cs-fiche">
      <div className="cs-fiche-haut">
        <button type="button" className="su-btn su-btn--sm" onClick={() => navigate('/super-admin/patrons')}>
          <ArrowLeft size={15} /> Patrons
        </button>
        {nom && <span className="cs-fiche-nom">{nom}</span>}
        {magasins.length > 1 && (onglet === 'magasin' || onglet === 'donnees') && (
          <select className="cs-select" value={idMagasin || ''} onChange={(e) => setIdMagasin(e.target.value)} aria-label="Magasin">
            {magasins.map((m) => <option key={m.id_magasin} value={m.id_magasin}>{m.nom_commercial || `Magasin ${m.id_magasin}`}</option>)}
          </select>
        )}
      </div>
      <Onglets onglets={ONGLETS} actif={onglet} onChange={setOnglet} libelle="Sections de la fiche" />
      <Erreur texte={erreur} onRecharger={recharger} />

      <div className="cs-integre">
        <Integre>
          {onglet === 'general' && <UtilisateurDetail key={id} idUtilisateur={id} onOuvrirMagasin={ouvrirMagasin} />}
          {onglet === 'magasin' && (idMagasin
            ? <MagasinDetail key={idMagasin} idMagasin={idMagasin} sansNettoyage />
            : donnees && <Panneau><Etat icone={Store} titre="Aucun magasin" texte="Ce patron n'a pas encore de magasin enregistré." /></Panneau>)}
          {onglet === 'equipe' && <EquipeEtEntrepots id={id} />}
          {onglet === 'donnees' && (idMagasin
            ? <DonneesDeTest key={idMagasin} idMagasin={idMagasin} />
            : donnees && <Panneau><Etat icone={Store} titre="Aucun magasin" texte="Rien à effacer : ce patron n'a pas de magasin." /></Panneau>)}
        </Integre>
      </div>
    </div>
  );
}

/* ---------- Onglet « Équipe et entrepôts » ---------- */
function EquipeEtEntrepots({ id }) {
  const { donnees, chargement, erreur, recharger } = useChargement(() => SuiviAdminService.equipe(id), [id]);
  if (chargement && !donnees) return <Chargement />;
  const employes = donnees?.employes || [];
  const entrepots = donnees?.entrepots || [];
  return (
    <>
      <Erreur texte={erreur} onRecharger={recharger} />
      <Panneau titre="Employés" sous="Les comptes que le patron a créés pour son équipe" icone={UserRound} compte={employes.length} sansMarge>
        {employes.length === 0 ? <Etat icone={Users} titre="Aucun employé" texte="Le patron travaille seul pour l'instant." /> : (
          <div className="su-table-wrap">
            <table className="su-table">
              <thead><tr><th className="n">N°</th><th>Employé</th><th>Rôle</th><th>État</th><th className="cache-etroit">Dernière connexion</th></tr></thead>
              <tbody>
                {employes.map((e) => (
                  <tr key={e.id_employe}>
                    <td className="n" />
                    <td><span className="su-principal">{e.fullname}</span><span className="su-sous">{e.telephone || '-'}</span></td>
                    <td>{e.role || '-'}</td>
                    <td>
                      {e.bloque ? <span className="su-tag su-tag--danger"><ShieldAlert size={12} /> Bloqué</span>
                        : e.actif ? <span className="su-tag su-tag--brand"><CheckCircle2 size={12} /> Actif</span>
                        : <span className="su-tag"><XCircle size={12} /> Désactivé</span>}
                    </td>
                    <td className="nw cache-etroit">{e.derniere_connexion ? dateHeure(e.derniere_connexion) : 'Jamais'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panneau>
      <Panneau titre="Entrepôts" sous="Ceux dont il est propriétaire, et ceux qu'il a rejoints" icone={Warehouse} compte={entrepots.length} sansMarge>
        {entrepots.length === 0 ? <Etat icone={Warehouse} titre="Aucun entrepôt" /> : (
          <div className="su-table-wrap">
            <table className="su-table">
              <thead><tr><th className="n">N°</th><th>Entrepôt</th><th>Rôle du patron</th><th className="r">Produits</th><th className="r cache-etroit">Membres</th><th className="cache-etroit">Créé le</th></tr></thead>
              <tbody>
                {entrepots.map((e) => (
                  <tr key={e.id_entrepot}>
                    <td className="n" />
                    <td><span className="su-principal">{e.nom}</span><span className="su-sous">{e.ville || 'Ville non renseignée'}{e.actif ? '' : ' · désactivé'}</span></td>
                    <td>{e.proprietaire ? <span className="su-tag su-tag--brand">Propriétaire</span> : <span className="su-tag">Membre</span>}{!e.proprietaire && <span className="su-sous">Propriétaire : {e.proprietaire_nom}</span>}</td>
                    <td className="r">{nombre(e.nb_produits)}</td>
                    <td className="r cache-etroit">{nombre(e.nb_membres)}</td>
                    <td className="nw cache-etroit">{dateCourte(e.date_creation)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panneau>
    </>
  );
}

/* ---------- Onglet « Données de test » ---------- */
function DonneesDeTest({ idMagasin }) {
  const { donnees, chargement, erreur, recharger } = useChargement(() => MagasinAdminService.getDetail(idMagasin), [idMagasin]);
  if (chargement && !donnees) return <Chargement />;
  const magasin = donnees?.magasin;
  return (
    <>
      <Erreur texte={erreur} onRecharger={recharger} />
      {magasin && (
        <div className="md-page cs-nettoyage">
          <NettoyageMagasin magasin={magasin} onEfface={recharger} />
        </div>
      )}
    </>
  );
}
