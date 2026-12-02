// pages/SuperAdmin/Magasins/NettoyageMagasin.jsx
// Fiche magasin (console Super Admin) : après une formation,
//   - effacer les données de test (ventes, dépenses, achats…) en gardant le catalogue ;
//   - ou supprimer le magasin entier avec toutes ses données.
// Décision sensible : le mot de passe du Super Admin est demandé trois fois,
// et le serveur le vérifie trois fois avant de toucher à quoi que ce soit.
import React, { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, Eraser, Trash2, X, RefreshCw, AlertCircle, CheckCircle2, Lock } from "lucide-react";
import MagasinAdminService from "../../../services/superAdmin/magasinAdminService";

const GROUPES = [
  { cle: "ventes", titre: "Ventes et encaissements", aide: "Ventes, factures, paiements, caisse, retours clients, relances." },
  { cle: "depenses", titre: "Dépenses", aide: "Les catégories de dépenses sont gardées." },
  { cle: "achats", titre: "Achats, transferts et inventaires", aide: "Commandes et paiements fournisseurs, réceptions, retours, transferts, inventaires." },
  { cle: "clients", titre: "Clients", aide: "Possible seulement si les ventes sont aussi effacées." },
  { cle: "journal", titre: "Journal d'activité", aide: "Les actions faites pendant la formation." },
];

const STOCKS = [
  { cle: "avant", titre: "Remettre le stock d'avant les tests", aide: "Chaque produit retrouve son stock d'avant sa première opération effacée." },
  { cle: "zero", titre: "Remettre tout le stock à 0", aide: "Le client saisira son vrai stock par un inventaire." },
  { cle: "garder", titre: "Ne pas toucher au stock", aide: "Le stock et ses mouvements restent tels quels." },
];

const nombre = (n) => Math.round(Number(n) || 0).toLocaleString("fr-FR").replace(/[  ]/g, " ");
const totalGroupe = (lignes = []) => lignes.reduce((s, l) => s + (Number(l.nombre) || 0), 0);
const messageErreur = (e) => e?.response?.data?.message || e?.message || "Erreur inattendue";

/** Bandeau « zone sensible » avec les deux boutons */
export default function NettoyageMagasin({ magasin, onEfface }) {
  const [mode, setMode] = useState(null); // 'effacer' | 'supprimer' | null
  return (
    <section className="md-section md-zone">
      <h3 className="md-section-title"><AlertTriangle size={16} /> Zone sensible</h3>
      <p className="md-hint">
        Après une formation : efface les essais en gardant le catalogue, ou supprime le magasin entier.
        Ton mot de passe sera demandé trois fois.
      </p>
      <div className="md-zone-actions">
        <button className="md-btn md-btn--outline" onClick={() => setMode("effacer")}>
          <Eraser size={14} /> Effacer les données de test
        </button>
        <button className="md-btn md-btn--danger" onClick={() => setMode("supprimer")}>
          <Trash2 size={14} /> Supprimer le magasin
        </button>
      </div>
      {mode && (
        <FenetreNettoyage
          mode={mode}
          magasin={magasin}
          onClose={() => setMode(null)}
          onEfface={onEfface}
        />
      )}
    </section>
  );
}

function FenetreNettoyage({ mode, magasin, onClose, onEfface }) {
  const navigate = useNavigate();
  const supprimer = mode === "supprimer";
  const [etape, setEtape] = useState(0); // 0 = choix, 1 à 3 = mots de passe, 4 = terminé
  const [resume, setResume] = useState(null);
  const [chargement, setChargement] = useState(true);
  const [options, setOptions] = useState({ ventes: true, depenses: true, achats: true, clients: false, journal: true, stock: "avant" });
  const [confirmationNom, setConfirmationNom] = useState("");
  const [mdp, setMdp] = useState(["", "", ""]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [resultat, setResultat] = useState(null);
  const champ = useRef(null);

  useEffect(() => {
    let actif = true;
    MagasinAdminService.resumeDonneesTest(magasin.id_magasin)
      .then((r) => actif && setResume(r?.data || null))
      .catch((e) => actif && setErreur(messageErreur(e)))
      .finally(() => actif && setChargement(false));
    return () => { actif = false; };
  }, [magasin.id_magasin]);

  useEffect(() => { if (etape >= 1 && etape <= 3) champ.current?.focus(); }, [etape]);

  // Les mots de passe ne restent jamais en mémoire après la fermeture
  const fermer = () => {
    if (envoi) return;
    setMdp(["", "", ""]);
    onClose();
  };

  const basculer = (cle) => setOptions((o) => {
    const n = { ...o, [cle]: !o[cle] };
    if (cle === "ventes" && !n.ventes) n.clients = false; // les clients suivent les ventes
    if (cle === "clients" && n.clients) n.ventes = true;
    return n;
  });

  const rienChoisi = !supprimer && !GROUPES.some((g) => options[g.cle]) && options.stock === "garder";
  const nomOk = !supprimer || confirmationNom.trim().toLowerCase() === String(magasin.nom_commercial || "").trim().toLowerCase();

  const suivant = async () => {
    setErreur(null);
    if (etape === 0) {
      if (rienChoisi) return setErreur("Choisis au moins une chose à effacer.");
      if (!nomOk) return setErreur(`Tape exactement « ${magasin.nom_commercial} » pour confirmer.`);
      return setEtape(1);
    }
    if (!mdp[etape - 1]) return setErreur("Saisis ton mot de passe.");
    if (etape < 3) return setEtape(etape + 1);

    setEnvoi(true);
    try {
      const r = supprimer
        ? await MagasinAdminService.supprimerMagasin(magasin.id_magasin, { mots_de_passe: mdp, confirmation_nom: confirmationNom })
        : await MagasinAdminService.effacerDonneesTest(magasin.id_magasin, { mots_de_passe: mdp, options });
      setMdp(["", "", ""]);
      setResultat(r);
      setEtape(4);
      if (!supprimer) onEfface?.();
    } catch (e) {
      // Mot de passe faux ou refus : on reprend les trois confirmations depuis le début
      setMdp(["", "", ""]);
      setErreur(messageErreur(e));
      setEtape(1);
    } finally {
      setEnvoi(false);
    }
  };

  const titre = supprimer ? "Supprimer le magasin" : "Effacer les données de test";
  const Icone = supprimer ? Trash2 : Eraser;

  return (
    <div className="md-modal-bg" onClick={fermer}>
      <div className="md-modal md-modal--large" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={titre}>
        <div className="md-modal-head">
          <h3><Icone size={16} /> {titre} · {magasin.nom_commercial}</h3>
          <button className="md-modal-close" onClick={fermer} disabled={envoi}><X size={16} /></button>
        </div>

        <div className="md-modal-body">
          {erreur && <div className="md-alert md-alert--error"><AlertCircle size={14} /> {erreur}</div>}

          {/* Étape 0 : quoi effacer */}
          {etape === 0 && (chargement ? (
            <p className="md-hint"><RefreshCw size={12} className="md-spin" /> Lecture du contenu du magasin…</p>
          ) : supprimer ? (
            <>
              <p className="md-nt-texte">
                Seront supprimés <strong>définitivement</strong> : le compte du patron ({magasin.nom_patron || "—"}),
                ses employés, ses entrepôts et toutes les données du magasin. Rien ne pourra être récupéré.
              </p>
              {resume && (
                <ol className="md-nt-liste">
                  <li>{nombre(resume.gardes?.produits)} produits</li>
                  <li>{nombre(resume.gardes?.employes)} employés</li>
                  <li>{nombre(resume.gardes?.fournisseurs)} fournisseurs</li>
                  <li>{nombre(totalGroupe(resume.groupes?.ventes))} ventes, factures et encaissements</li>
                  <li>{nombre(resume.magasin?.nb_entrepots)} entrepôt(s) dont il est propriétaire</li>
                </ol>
              )}
              <label className="md-nt-champ">
                Pour confirmer, tape le nom du magasin : <strong>{magasin.nom_commercial}</strong>
                <input value={confirmationNom} onChange={(e) => setConfirmationNom(e.target.value)} autoComplete="off" />
              </label>
            </>
          ) : (
            <>
              <p className="md-nt-texte">
                Gardés : {nombre(resume?.gardes?.produits)} produits, {nombre(resume?.gardes?.fournisseurs)} fournisseurs,
                {" "}{nombre(resume?.gardes?.employes)} employés, les catégories et les réglages.
              </p>
              <ol className="md-nt-liste">
                {GROUPES.map((g) => (
                  <li key={g.cle}>
                    <label className="md-nt-option">
                      <input type="checkbox" checked={options[g.cle]} onChange={() => basculer(g.cle)} />
                      <span>
                        <strong>{g.titre}</strong> · {nombre(totalGroupe(resume?.groupes?.[g.cle]))} élément(s)
                        <small>{g.aide}</small>
                      </span>
                    </label>
                  </li>
                ))}
              </ol>
              <p className="md-nt-sous-titre">Stock des produits</p>
              <ol className="md-nt-liste">
                {STOCKS.map((s) => (
                  <li key={s.cle}>
                    <label className="md-nt-option">
                      <input type="radio" name="stock" checked={options.stock === s.cle} onChange={() => setOptions((o) => ({ ...o, stock: s.cle }))} />
                      <span><strong>{s.titre}</strong><small>{s.aide}</small></span>
                    </label>
                  </li>
                ))}
              </ol>
            </>
          ))}

          {/* Étapes 1 à 3 : le mot de passe, trois fois */}
          {etape >= 1 && etape <= 3 && (
            <div className="md-nt-mdp">
              <p className="md-nt-etape"><Lock size={14} /> Confirmation {etape} sur 3</p>
              <p className="md-nt-texte">
                {etape === 1 && "Décision sensible : saisis le mot de passe de ta console."}
                {etape === 2 && "Saisis-le une deuxième fois."}
                {etape === 3 && (supprimer
                  ? "Dernière confirmation : après ce mot de passe, le magasin sera supprimé définitivement."
                  : "Dernière confirmation : après ce mot de passe, les données choisies seront effacées.")}
              </p>
              <input
                ref={champ}
                type="password"
                autoComplete="current-password"
                value={mdp[etape - 1]}
                onChange={(e) => setMdp((m) => m.map((v, i) => (i === etape - 1 ? e.target.value : v)))}
                onKeyDown={(e) => e.key === "Enter" && !envoi && suivant()}
                disabled={envoi}
              />
            </div>
          )}

          {/* Étape 4 : terminé */}
          {etape === 4 && (
            <div className="md-alert md-alert--success">
              <CheckCircle2 size={14} /> {resultat?.message || "Terminé."}
            </div>
          )}
        </div>

        <div className="md-modal-foot">
          {etape === 4 ? (
            <button
              className="md-btn md-btn--primary"
              onClick={() => (supprimer ? navigate("/super-admin/magasins") : onClose())}
            >
              {supprimer ? "Retour à la liste des magasins" : "Fermer"}
            </button>
          ) : (
            <>
              <button className="md-btn md-btn--outline" onClick={fermer} disabled={envoi}>Annuler</button>
              <button
                className={`md-btn ${supprimer || etape === 3 ? "md-btn--danger-plein" : "md-btn--primary"}`}
                onClick={suivant}
                disabled={envoi || chargement || (etape === 0 && (rienChoisi || !nomOk))}
              >
                {envoi && <RefreshCw size={12} className="md-spin" />}
                {etape < 3 ? "Continuer" : supprimer ? "Supprimer définitivement" : "Effacer"}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
