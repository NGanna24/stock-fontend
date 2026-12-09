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
  { cle: "achats", titre: "Achats et inventaires de la boutique", aide: "Commandes et paiements fournisseurs, réceptions, retours, inventaires, transferts reçus d'entrepôts d'autres patrons." },
  { cle: "clients", titre: "Clients", aide: "Possible seulement si les ventes sont aussi effacées." },
  { cle: "journal", titre: "Journal d'activité", aide: "Les actions faites pendant la formation." },
];

const STOCKS = [
  { cle: "avant", titre: "Remettre le stock d'avant les tests", aide: "Chaque produit retrouve son stock d'avant sa première opération effacée." },
  { cle: "zero", titre: "Remettre tout le stock à 0", aide: "Le client saisira son vrai stock par un inventaire." },
  { cle: "actuel", titre: "Garder le stock actuel, effacer l'historique", aide: "Les quantités ne changent pas. L'historique des mouvements est vidé et repart d'une ligne « Stock de départ » par produit." },
  { cle: "garder", titre: "Ne pas toucher au stock", aide: "Le stock et l'historique de ses mouvements restent tels quels." },
];

// Ce qu'on peut effacer dans chaque entrepôt choisi (compteurs renvoyés par le serveur)
const GROUPES_ENTREPOT = [
  { cle: "achats", titre: "Achats et mouvements manuels", aide: "Commandes, réceptions, retours fournisseurs, entrées, sorties et ajustements.", compteurs: ["commandes", "receptions", "retours", "entrees", "sorties", "ajustements"] },
  { cle: "transferts", titre: "Transferts vers les boutiques", aide: "Les demandes et bons de transfert partis de l'entrepôt.", compteurs: ["transferts"] },
  { cle: "inventaires", titre: "Inventaires", aide: "Les inventaires faits dans l'entrepôt.", compteurs: ["inventaires"] },
  { cle: "produits", titre: "Catalogue de l'entrepôt", aide: "Supprime tous les produits de l'entrepôt, et avec eux tout ce qui précède. Le stock repasse à 0.", compteurs: ["produits"] },
];
const ENTREPOT_DEFAUT = { ids: [], achats: true, transferts: true, inventaires: true, produits: false, stock: "avant" };

// Libellés du bilan renvoyé par le serveur (ce qui a vraiment été effacé ou remis)
const LIBELLES_BILAN = {
  ventes: "Ventes", factures: "Factures", paiements: "Paiements", retours_clients: "Retours clients",
  sorties_stock: "Sorties de stock (boutique)", sessions_caisse: "Sessions de caisse", relances: "Relances", alertes: "Alertes",
  depenses: "Dépenses", transferts: "Transferts reçus", retours_fournisseurs: "Retours fournisseurs", receptions: "Réceptions",
  paiements_fournisseurs: "Paiements fournisseurs", commandes_achat: "Commandes fournisseurs", entrees_stock: "Entrées de stock (boutique)",
  inventaires: "Inventaires (boutique)", ajustements: "Ajustements (boutique)", clients: "Clients", journal: "Lignes du journal",
  mouvements_stock: "Mouvements de stock effacés (boutique)", produits_stock_remis: "Produits dont le stock a été remis (boutique)",
  produits_stock_depart: "Lignes « Stock de départ » créées (boutique)",
  mouvements_entrepot: "Mouvements effacés (entrepôt)", produits_entrepot_stock_remis: "Produits dont le stock a été remis (entrepôt)",
  produits_entrepot_stock_depart: "Lignes « Stock de départ » créées (entrepôt)",
  entrepot_transferts: "Transferts (entrepôt)", entrepot_retours: "Retours fournisseurs (entrepôt)", entrepot_receptions: "Réceptions (entrepôt)",
  entrepot_commandes: "Commandes (entrepôt)", entrepot_entrees: "Entrées (entrepôt)", entrepot_sorties: "Sorties (entrepôt)",
  entrepot_ajustements: "Ajustements (entrepôt)", entrepot_inventaires: "Inventaires (entrepôt)", entrepot_produits: "Produits supprimés (entrepôt)",
};

function BilanNettoyage({ bilan, options }) {
  const lignes = Object.entries(bilan || {});
  const nbEntrepots = options?.entrepot?.ids ? options.entrepot.ids.length : null;
  return (
    <>
      <p className="md-nt-sous-titre">Ce qui a été fait</p>
      {nbEntrepots === 0 && <p className="md-hint">Aucun entrepôt n'était coché.</p>}
      {!lignes.length ? <p className="md-hint">Rien à effacer.</p> : (
        <ol className="md-nt-liste">
          {lignes.map(([cle, n]) => <li key={cle}>{LIBELLES_BILAN[cle] || cle} : {nombre(n)}</li>)}
        </ol>
      )}
    </>
  );
}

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
  const [options, setOptions] = useState({ ventes: true, depenses: true, achats: true, clients: false, journal: true, stock: "avant", entrepot: ENTREPOT_DEFAUT });
  const [confirmationNom, setConfirmationNom] = useState("");
  const [mdp, setMdp] = useState(["", "", ""]);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [resultat, setResultat] = useState(null);
  const champ = useRef(null);

  useEffect(() => {
    let actif = true;
    MagasinAdminService.resumeDonneesTest(magasin.id_magasin)
      .then((r) => {
        if (!actif) return;
        setResume(r?.data || null);
        // Par défaut, tous les entrepôts du patron sont cochés
        const ids = (r?.data?.entrepots || []).map((e) => e.id_entrepot);
        setOptions((o) => ({ ...o, entrepot: { ...o.entrepot, ids } }));
      })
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

  const oe = options.entrepot;
  const basculerEntrepot = (cle) => setOptions((o) => ({ ...o, entrepot: { ...o.entrepot, [cle]: !o.entrepot[cle] } }));
  const basculerIdEntrepot = (id) => setOptions((o) => {
    const ids = o.entrepot.ids.includes(id) ? o.entrepot.ids.filter((x) => x !== id) : [...o.entrepot.ids, id];
    return { ...o, entrepot: { ...o.entrepot, ids } };
  });
  const entrepotsChoisis = (resume?.entrepots || []).filter((e) => oe.ids.includes(e.id_entrepot));
  const compte = (cles) => entrepotsChoisis.reduce((s, e) => s + cles.reduce((t, k) => t + (Number(e.compteurs?.[k]) || 0), 0), 0);
  const rienEntrepot = !oe.ids.length || (!GROUPES_ENTREPOT.some((g) => oe[g.cle]) && oe.stock === "garder");
  const rienChoisi = !supprimer && !GROUPES.some((g) => options[g.cle]) && options.stock === "garder" && rienEntrepot;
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
              <p className="md-nt-sous-titre">Stock des produits de la boutique</p>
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

              {/* Entrepôts du patron : chacun se coche, puis on choisit quoi y effacer */}
              <p className="md-nt-sous-titre">Entrepôts</p>
              {!resume?.entrepots?.length ? (
                <p className="md-hint">Ce patron n'a pas d'entrepôt.</p>
              ) : (
                <>
                  <ol className="md-nt-liste">
                    {resume.entrepots.map((e) => (
                      <li key={e.id_entrepot}>
                        <label className="md-nt-option">
                          <input type="checkbox" checked={oe.ids.includes(e.id_entrepot)} onChange={() => basculerIdEntrepot(e.id_entrepot)} />
                          <span>
                            <strong>{e.nom}</strong> · {nombre(e.compteurs?.produits)} produit(s)
                            <small>
                              {nombre(e.compteurs?.mouvements)} mouvement(s) de stock, {nombre(e.compteurs?.receptions)} réception(s),
                              {" "}{nombre(e.compteurs?.transferts)} transfert(s), {nombre(e.compteurs?.inventaires)} inventaire(s)
                            </small>
                          </span>
                        </label>
                      </li>
                    ))}
                  </ol>
                  {oe.ids.length > 0 && (
                    <>
                      <p className="md-nt-sous-titre">À effacer dans {oe.ids.length > 1 ? `les ${oe.ids.length} entrepôts cochés` : "l'entrepôt coché"}</p>
                      <ol className="md-nt-liste">
                        {GROUPES_ENTREPOT.map((g) => (
                          <li key={g.cle}>
                            <label className="md-nt-option">
                              <input type="checkbox" checked={oe[g.cle] || (g.cle !== "produits" && oe.produits)}
                                disabled={g.cle !== "produits" && oe.produits} onChange={() => basculerEntrepot(g.cle)} />
                              <span>
                                <strong>{g.titre}</strong> · {nombre(compte(g.compteurs))} élément(s)
                                <small>{g.aide}</small>
                              </span>
                            </label>
                          </li>
                        ))}
                      </ol>
                      {!oe.produits && (
                        <>
                          <p className="md-nt-sous-titre">Stock des produits de l'entrepôt</p>
                          <ol className="md-nt-liste">
                            {STOCKS.map((s) => (
                              <li key={s.cle}>
                                <label className="md-nt-option">
                                  <input type="radio" name="stock_entrepot" checked={oe.stock === s.cle}
                                    onChange={() => setOptions((o) => ({ ...o, entrepot: { ...o.entrepot, stock: s.cle } }))} />
                                  <span><strong>{s.titre}</strong><small>{s.aide}</small></span>
                                </label>
                              </li>
                            ))}
                          </ol>
                        </>
                      )}
                    </>
                  )}
                </>
              )}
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
          {etape === 4 && !supprimer && (
            <BilanNettoyage bilan={resultat?.data?.bilan} options={resultat?.data?.options} />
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
