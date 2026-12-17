// pages/Produits/Produits.jsx
import { correspondRecherche } from "../../utils/recherche";
import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import {
  Plus, Search, Edit, Trash2, ChevronLeft, ChevronRight, Download, X, Grid, List,
  RefreshCw, Package, Save, AlertCircle, CheckCircle, Box, Tag, Filter, Building,
  Eye, MoreVertical, Layers, AlertTriangle, Info, Check, MapPin, Banknote, FileSpreadsheet, RotateCcw, Lock,
} from "lucide-react"; 
import ProduitService from "../../services/produitService";
import UniteVenteService from "../../services/uniteVenteService";
import CategorieService from "../../services/categorieService";
import MarqueService from "../../services/marqueService";
import ModeleService from "../../services/modeleService";
import UniteService from "../../services/uniteService";
import FournisseurService from "../../services/fournisseurService";
import CommandeAchatService from "../../services/commandeAchatService";
import ProduitEntrepotService from "../../services/produitEntrepotService";
import { useUser } from "../../context/AuthContext";
import SelectSearch from "../../components/SelectSearch/SelectSearch";
import { creerReference } from "../../components/SelectSearch/creerReference";
import StockSelector from "../../components/StockSelector/StockSelector";
import StockInputWithSelector from "../../components/StockSelector/StockInputWithSelector";
import ChoixEmplacement from "../../components/Emplacement/ChoixEmplacement";
import ImportProduits from "./ImportProduits";
import "./Produits.css";
import { useDisableNumberScroll } from "../../hooks/useDisableNumberScroll";
import { peutFaire } from '../../config/rolePermissions';
import { exporterCsvEnExcel } from "../../utils/exportExcel";
/* ============================================================
   CONSTANTES & UTILITAIRES
   ============================================================ */
const INITIAL_FORM_DATA = {
  nom: "", description: "", id_fournisseur: "", id_categorie: "", id_marque: "",
  id_modele: "", id_unite: "", prix_achat: "", prix_vente: "", quantite_stock: "",
  quantite_minimale: "", quantite_maximale: "", emplacement: "", rayon: "", etagere: "",
  id_emplacement_magasin: "", emplacement_change: false,
};

const INITIAL_FILTERS = {
  categorie: "", marque: "", modele: "", fournisseur: "", statut: "",
  stockMin: "", stockMax: "", prixMin: "", prixMax: "",
};

const ITEMS_PER_PAGE = 10;
const num = (v) => Number(v || 0);
// Prix en FCFA : jamais de décimales (« 1500.00 » de la base devient « 1500 »)
const prixEntier = (v) => (v === null || v === undefined || v === "" ? "" : String(Math.round(Number(v) || 0)));
const versPrix = (v) => Math.round(parseFloat(v) || 0);

// L'état du stock vient de la quantité (le statut enregistré n'est pas mis à jour
// par les inventaires, sorties, retours ou modifications de stock)
const avecStatut = (p) => ({ ...p, statut: num(p.quantite_stock) <= 0 ? "rupture" : "disponible" });


/** Le produit correspond-il aux filtres (hors état du stock) et à la recherche ? */
function correspond(p, f, recherche) {
  if (f.categorie && String(p.id_categorie) !== String(f.categorie)) return false;
  if (f.marque && String(p.id_marque) !== String(f.marque)) return false;
  if (f.modele && String(p.id_modele) !== String(f.modele)) return false;
  if (f.fournisseur && String(p.id_fournisseur) !== String(f.fournisseur)) return false;
  const q = num(p.quantite_stock);
  if (f.stockMin !== "" && q < Number(f.stockMin)) return false;
  if (f.stockMax !== "" && q > Number(f.stockMax)) return false;
  const prix = num(p.prix_vente);
  if (f.prixMin !== "" && prix < Number(f.prixMin)) return false;
  if (f.prixMax !== "" && prix > Number(f.prixMax)) return false;
  // Recherche tolérante : modèle sans tiret (« gn125 » trouve « GN-125 »), pluriel, accents
  return correspondRecherche([
    p.nom, p.description, p.fournisseur_nom, p.modele_nom, p.marque_nom, p.categorie_nom,
    p.reference, p.code_barre, p.emplacement,
  ], recherche);
}

const formatPrice = (value) =>
  num(value).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 });

const formatDate = (date) => {
  if (!date) return "N/A";
  const d = new Date(date);
  return isNaN(d) ? "N/A" : d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric" });
};

const isLow = (p) => num(p.quantite_stock) > 0 && num(p.quantite_stock) <= num(p.quantite_minimale);
const sansPrixComplet = (p) => !(num(p.prix_vente) > 0) || !(num(p.prix_achat) > 0);

// ton : ok | low | out
const getTone = (p) => (p.statut === "rupture" ? "out" : isLow(p) ? "low" : "ok");

// Niveau de remplissage du stock (barre + repère du seuil minimum)
const levelInfo = (p) => {
  const stock = num(p.quantite_stock);
  const min = num(p.quantite_minimale);
  const max = num(p.quantite_maximale);
  const ref = max > 0 ? max : min > 0 ? min * 3 : 0;
  if (!ref) return { pct: null, minPct: null, tone: getTone(p) };
  return {
    pct: Math.max(0, Math.min(100, (stock / ref) * 100)),
    minPct: min > 0 ? Math.min(100, (min / ref) * 100) : null,
    tone: getTone(p),
  };
};

const nameOf = (list, key, value) => {
  if (!value) return "";
  const item = list.find((x) => String(x[key]) === String(value));
  return item ? item.nom : "";
};

/* ============================================================
   PETITS COMPOSANTS
   ============================================================ */
const StockTag = ({ produit }) => {
  const tone = getTone(produit);
  const label =
    produit.statut === "rupture" ? "Rupture"
    : tone === "low" ? "Stock faible"
    : produit.statut === "disponible" ? "Disponible"
    : produit.statut || "Inconnu";
  return (
    <span className={`pr-tag pr-tag--${tone}`}>
      <i className="pr-tag-dot" />
      {label}
    </span>
  );
};

const LevelBar = ({ produit }) => {
  const lv = levelInfo(produit);
  if (lv.pct === null) return null;
  return (
    <div className={`pr-level pr-level--${lv.tone}`} title="Niveau de stock (le repère marque le seuil minimum)">
      <i style={{ width: `${lv.pct}%` }} />
      {lv.minPct !== null && <b style={{ left: `${lv.minPct}%` }} />}
    </div>
  );
};

const ActionsMenu = ({ menu, produit, canManage, onView, onEdit, onDelete, onClose }) => {
  if (!menu || !produit) return null;
  const style = { right: menu.right, ...(menu.up ? { bottom: menu.bottom } : { top: menu.top }) };
  const run = (fn) => () => { onClose(); fn(produit); };
  return createPortal(
    <div className="pr-menu" data-pr-menu style={style} role="menu">
      <button className="pr-menu-item" onClick={run(onView)} role="menuitem"><Eye size={15} /> Voir la fiche</button>
      {canManage && (
        <>
          <button className="pr-menu-item" onClick={run(onEdit)} role="menuitem"><Edit size={15} /> Modifier</button>
          <div className="pr-menu-sep" />
          <button className="pr-menu-item pr-menu-item--danger" onClick={run(onDelete)} role="menuitem"><Trash2 size={15} /> Supprimer</button>
        </>
      )}
    </div>,
    document.body
  );
};

/* ============================================================
   PAGE
   ============================================================ */
/* ============================================================
   CORBEILLE : mot de passe du patron avant de mettre des produits à la corbeille
   ============================================================ */
const ModalCorbeille = ({ cible, onClose, onDone, token }) => {
  const [password, setPassword] = useState("");
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  const champ = useRef(null);
  useEffect(() => { champ.current?.focus(); }, []);
  const valider = async (e) => {
    e.preventDefault();
    if (!password) { setErreur("Saisissez le mot de passe du patron."); return; }
    setEnCours(true); setErreur("");
    try {
      const r = cible.ids.length === 1 && !cible.tous
        ? await ProduitService.deleteProduit(token, cible.ids[0], password)
        : await ProduitService.mettreALaCorbeille(token, { ids: cible.ids, tous: cible.tous, password });
      if (r.success) onDone(r);
      else setErreur(r.message || "Impossible de mettre à la corbeille.");
    } catch (err) {
      setErreur(err.message || "Impossible de mettre à la corbeille.");
      setPassword("");
      champ.current?.focus();
    } finally {
      setEnCours(false);
    }
  };
  return (
    <div className="pr-overlay" role="dialog" aria-modal="true" aria-label="Mettre à la corbeille" onClick={() => !enCours && onClose()}>
      <form className="pr-cb-modal" onClick={(e) => e.stopPropagation()} onSubmit={valider}>
        <div className="pr-cb-head">
          <span className="pr-cb-ico"><Trash2 size={20} /></span>
          <div>
            <h3>Mettre à la corbeille ?</h3>
            <p>{cible.libelle}</p>
          </div>
        </div>
        <p className="pr-cb-info">
          Rien n'est effacé : les produits sont cachés du catalogue et de la vente, leurs ventes et
          leurs mouvements restent. Vous pourrez les remettre depuis la corbeille.
        </p>
        <label className="pr-cb-label" htmlFor="pr-cb-mdp"><Lock size={14} /> Mot de passe du patron</label>
        <input
          id="pr-cb-mdp" ref={champ} type="password" className="pr-input pr-cb-input" autoComplete="current-password"
          value={password} onChange={(e) => { setPassword(e.target.value); setErreur(""); }} disabled={enCours}
        />
        {erreur && <p className="pr-cb-err" role="alert"><AlertCircle size={15} /> {erreur}</p>}
        <div className="pr-cb-actions">
          <button type="button" className="pr-btn pr-btn--ghost" onClick={onClose} disabled={enCours}>Annuler</button>
          <button type="submit" className="pr-btn pr-btn--signal" disabled={enCours}>
            <Trash2 size={16} /> {enCours ? "En cours…" : "Mettre à la corbeille"}
          </button>
        </div>
      </form>
    </div>
  );
};

/* Corbeille : produits cachés, à remettre dans le catalogue */
const PanneauCorbeille = ({ token, onClose, onRestaure }) => {
  const [liste, setListe] = useState(null);
  const [erreur, setErreur] = useState("");
  const [enCours, setEnCours] = useState(false);
  // Vider : { ids } ou { tous }, puis mot de passe du patron
  const [aVider, setAVider] = useState(null);
  const [password, setPassword] = useState("");
  const [info, setInfo] = useState("");
  const charger = useCallback(async () => {
    try {
      const r = await ProduitService.getCorbeille(token);
      setListe(r.data || []);
    } catch (err) {
      setErreur(err.message || "Corbeille indisponible");
      setListe([]);
    }
  }, [token]);
  useEffect(() => { charger(); }, [charger]);
  const remettre = async (payload) => {
    setEnCours(true); setErreur("");
    try {
      setInfo("");
      const r = await ProduitService.restaurerCorbeille(token, payload);
      await charger();
      onRestaure(r);
    } catch (err) {
      setErreur(err.message || "Impossible de remettre ces produits");
    } finally {
      setEnCours(false);
    }
  };
  const vider = async (e) => {
    e.preventDefault();
    if (!password) { setErreur("Saisissez le mot de passe du patron."); return; }
    setEnCours(true); setErreur("");
    try {
      const r = await ProduitService.viderCorbeille(token, { ...aVider.payload, password });
      setAVider(null); setPassword("");
      setInfo(r.message || "Corbeille vidée");
      await charger();
    } catch (err) {
      setErreur(err.message || "Impossible de vider la corbeille");
      setPassword("");
    } finally {
      setEnCours(false);
    }
  };
  const dateFR = (d) => (d ? new Date(d).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  return (
    <div className="pr-overlay" role="dialog" aria-modal="true" aria-label="Corbeille" onClick={onClose}>
      <div className="pr-cb-panel" onClick={(e) => e.stopPropagation()}>
        <div className="pr-cb-head">
          <span className="pr-cb-ico"><Trash2 size={20} /></span>
          <div>
            <h3>Corbeille</h3>
            <p>{liste ? `${liste.length} produit${liste.length > 1 ? "s" : ""}` : "Chargement…"}</p>
          </div>
          <button className="pr-btn pr-btn--ghost pr-btn--icon pr-cb-close" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
        {info && <p className="pr-cb-ok" role="status"><CheckCircle size={15} /> {info}</p>}
        {aVider && (
          <form className="pr-cb-vider" onSubmit={vider}>
            <p className="pr-cb-info">
              <strong>{aVider.libelle}</strong> : supprimé{aVider.pluriel ? "s" : ""} pour de bon, on ne pourra plus les remettre.
              Un produit déjà vendu ou acheté est gardé en archive pour que les factures restent complètes, mais il ne revient plus.
            </p>
            <label className="pr-cb-label" htmlFor="pr-cb-mdp2"><Lock size={14} /> Mot de passe du patron</label>
            <input id="pr-cb-mdp2" type="password" className="pr-input pr-cb-input" autoComplete="current-password" autoFocus
              value={password} onChange={(e) => { setPassword(e.target.value); setErreur(""); }} disabled={enCours} />
            <div className="pr-cb-actions">
              <button type="button" className="pr-btn pr-btn--ghost" onClick={() => { setAVider(null); setPassword(""); setErreur(""); }} disabled={enCours}>Annuler</button>
              <button type="submit" className="pr-btn pr-btn--signal" disabled={enCours}><Trash2 size={16} /> {enCours ? "En cours…" : "Supprimer pour de bon"}</button>
            </div>
          </form>
        )}
        {erreur && <p className="pr-cb-err" role="alert"><AlertCircle size={15} /> {erreur}</p>}
        {liste && liste.length === 0 && <p className="pr-cb-vide">La corbeille est vide.</p>}
        {liste && liste.length > 0 && (
          <>
            <ol className="pr-cb-list">
              {liste.map((p, i) => (
                <li key={p.id_produit}>
                  <span className="pr-cb-n">{i + 1}</span>
                  <div className="pr-cb-nom">
                    <strong>{p.nom}</strong>
                    <small>
                      {[p.modele_nom, p.marque_nom].filter(Boolean).join(" · ") || "—"}
                      {" · "}stock {Number(p.quantite_stock || 0).toLocaleString("fr-FR")}
                    </small>
                    <small>Mis à la corbeille le {dateFR(p.supprime_le)}{p.supprime_par ? ` par ${p.supprime_par}` : ""}</small>
                  </div>
                  <button className="pr-btn pr-btn--ghost pr-btn--sm" onClick={() => remettre({ ids: [p.id_produit] })} disabled={enCours}>
                    <RotateCcw size={14} /> Remettre
                  </button>
                  <button
                    className="pr-btn pr-btn--ghost pr-btn--icon pr-btn--sm" title="Supprimer pour de bon" aria-label={`Supprimer ${p.nom} pour de bon`}
                    onClick={() => { setInfo(""); setErreur(""); setAVider({ payload: { ids: [p.id_produit] }, libelle: `« ${p.nom} »`, pluriel: false }); }} disabled={enCours}
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              ))}
            </ol>
            <div className="pr-cb-actions">
              <button
                className="pr-btn pr-btn--ghost" disabled={enCours}
                onClick={() => { setInfo(""); setErreur(""); setAVider({ payload: { tous: true }, libelle: `Les ${liste.length} produit${liste.length > 1 ? "s" : ""} de la corbeille`, pluriel: liste.length > 1 }); }}
              >
                <Trash2 size={16} /> Vider la corbeille
              </button>
              <button className="pr-btn pr-btn--signal" onClick={() => remettre({ tous: true })} disabled={enCours}>
                <RotateCcw size={16} /> Tout remettre ({liste.length})
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const Produits = () => {
  const { user, isAuthenticated } = useUser();
  const token = localStorage.getItem("token");
    useDisableNumberScroll(true);


  // ---------- Données ----------
  const [produits, setProduits] = useState([]);
  const [allProduits, setAllProduits] = useState([]); // non filtrés : sert aux statistiques
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const reqRef = useRef(0);

  const [categories, setCategories] = useState([]);
  const [marques, setMarques] = useState([]);
  const [modeles, setModeles] = useState([]);
  const [unites, setUnites] = useState([]);

  // Valeur du stock : magasin, chaque entrepôt du compte, ou le total
  const [valeursEntrepots, setValeursEntrepots] = useState([]); // [{ id_entrepot, nom, valeur, references }]
  const [choixValeur, setChoixValeur] = useState("tous"); // "tous" | "magasin" | "e:<id>"
  const [fournisseurs, setFournisseurs] = useState([]);

  // ---------- Liste ----------
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [viewMode, setViewMode] = useState(() =>
    typeof window !== "undefined" && window.innerWidth < 720 ? "grid" : "list"
  );
  const [showFilters, setShowFilters] = useState(false);
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState(INITIAL_FILTERS);
  const [onlyLow, setOnlyLow] = useState(false);
  // Produits sans prix d'achat ou sans prix de vente (souvent arrivés par l'import Excel)
  const [onlySansPrix, setOnlySansPrix] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [menu, setMenu] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  // ---------- Modals ----------
  const [showModal, setShowModal] = useState(false);
  const [editingProduit, setEditingProduit] = useState(null);
  const [formData, setFormData] = useState(INITIAL_FORM_DATA);
  const [saving, setSaving] = useState(false);
  const [unitesVente, setUnitesVente] = useState([]);
  const [duplicateWarning, setDuplicateWarning] = useState(null);
  const [currentStep, setCurrentStep] = useState(1);
  const [createdProduitId, setCreatedProduitId] = useState(null);
  const [opening, setOpening] = useState(false);

  const [produitToDelete, setProduitToDelete] = useState(null);
  // Corbeille : sélection de plusieurs produits, cible à confirmer (mot de passe), panneau de la corbeille
  const [selection, setSelection] = useState(() => new Set());
  const [cibleCorbeille, setCibleCorbeille] = useState(null);
  const [showCorbeille, setShowCorbeille] = useState(false);
  const [produitToView, setProduitToView] = useState(null);

  const canManage = !!user && peutFaire(user.role, "produits.modifier");
  // Valeur du stock : réservée au patron (ou à un rôle à qui il donne « stock.valeur »)
  const voitValeur = !!user && peutFaire(user.role, "stock.valeur");

  const showToast = (type, message) => {
    clearTimeout(toastTimer.current);
    setToast({ type, message });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  /* ---------- Debounces ---------- */
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchTerm), 250);
    return () => clearTimeout(t);
  }, [searchTerm]);

  // Filtres appliqués dans la page : une petite pause suffit (saisie des prix et quantités)
  useEffect(() => {
    const t = setTimeout(() => setAppliedFilters(filters), 250);
    return () => clearTimeout(t);
  }, [filters]);

  useEffect(() => { setCurrentPage(1); }, [debouncedSearch, appliedFilters, onlyLow, onlySansPrix]);

  /* ---------- Chargement ---------- */
  // Tout le catalogue est chargé une fois ; recherche et filtres s'appliquent dans la page
  // (immédiat, et les compteurs suivent les filtres)
  const loadProduits = useCallback(async () => {
    if (!token) return;
    const reqId = ++reqRef.current;
    setLoading(true);
    try {
      const response = await ProduitService.getAllProduits(token);
      if (reqId !== reqRef.current) return; // réponse obsolète
      if (response.success) {
        const liste = (response.data || []).map(avecStatut);
        setProduits(liste);
        setAllProduits(liste);
        setLoadError(null);
      } else {
        setLoadError(response.message || "Impossible de charger les produits");
      }
    } catch (err) {
      console.error("❌ LoadProduits error:", err);
      if (reqId === reqRef.current) setLoadError(err.message || "Impossible de charger les produits");
    } finally {
      if (reqId === reqRef.current) setLoading(false);
    }
  }, [token]);

  const reload = () => loadProduits();

  useEffect(() => {
    if (isAuthenticated && token) loadProduits();
  }, [isAuthenticated, token, loadProduits]);

  // Listes des formulaires (rechargées aussi après un import Excel, qui peut en créer)
  const chargerReferentiels = useCallback(() => {
    const safe = async (fn, set, label) => {
      try { const r = await fn(token); if (r.success) set(r.data || []); }
      catch (err) { console.error(`❌ ${label}:`, err); }
    };
    safe(CategorieService.getAllCategories, setCategories, "LoadCategories");
    safe(MarqueService.getAllMarques, setMarques, "LoadMarques");
    safe(ModeleService.getAllModeles, setModeles, "LoadModeles");
    safe(UniteService.getAllUnites, setUnites, "LoadUnites");
    safe(FournisseurService.getActiveFournisseurs, setFournisseurs, "LoadFournisseurs");
  }, [token]);

  useEffect(() => {
    if (!(isAuthenticated && token)) return;
    chargerReferentiels();
  }, [isAuthenticated, token, chargerReferentiels]);

  /* ---------- Menu d'actions ---------- */
  useEffect(() => {
    if (!menu) return undefined;
    const close = () => setMenu(null);
    const onDown = (e) => { if (!e.target.closest("[data-pr-menu],[data-pr-more]")) close(); };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);

  /* ---------- Échap + verrouillage du scroll ---------- */
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      if (menu) setMenu(null);
      else if (showModal && !saving) setShowModal(false);
      else if (produitToView) setProduitToView(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [menu, showModal, saving, produitToView]);

  useEffect(() => {
    document.body.style.overflow = showModal || produitToView ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [showModal, produitToView]);

  /* ============================================================
     STATS / FILTRES / PAGINATION
     ============================================================ */
  const stats = useMemo(() => {
    const total = allProduits.length;
    const disponibles = allProduits.filter((p) => p.statut === "disponible").length;
    const rupture = allProduits.filter((p) => p.statut === "rupture").length;
    const faible = allProduits.filter((p) => p.statut !== "rupture" && isLow(p)).length;
    const valeur = allProduits.reduce((s, p) => s + num(p.quantite_stock) * num(p.prix_achat), 0);
    const enStock = allProduits.filter((p) => p.statut !== "rupture").length;
    const sansPrix = allProduits.filter(sansPrixComplet).length;
    return { total, disponibles, rupture, faible, sansPrix, valeur, taux: total ? Math.round((enStock / total) * 100) : 0 };
  }, [allProduits]);

  // Entrepôts dont le compte est propriétaire, avec la valeur de leur stock (prix d'achat)
  useEffect(() => {
    if (!(isAuthenticated && token) || !voitValeur) return;
    let annule = false;
    (async () => {
      try {
        const r = await CommandeAchatService.getDestinations(token);
        const liste = (r && r.success && r.data) || [];
        const valeurs = await Promise.all(liste.map(async (e) => {
          try {
            const rp = await ProduitEntrepotService.getAllProduits(token, e.id_entrepot);
            const prods = (rp.data || rp.produits || []).filter((p) => p.actif !== 0 && p.actif !== false);
            return {
              id_entrepot: e.id_entrepot,
              nom: e.nom || `Entrepôt ${e.id_entrepot}`,
              valeur: prods.reduce((s, p) => s + num(p.quantite_stock) * num(p.prix_achat), 0),
              references: prods.length,
            };
          } catch {
            return null;
          }
        }));
        if (!annule) setValeursEntrepots(valeurs.filter(Boolean));
      } catch {
        // Pas d'entrepôt ou pas le droit : on garde la valeur du magasin seule
      }
    })();
    return () => { annule = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, token, voitValeur]);

  const valeurAffichee = useMemo(() => {
    const totalEntrepots = valeursEntrepots.reduce((s, e) => s + e.valeur, 0);
    const refsEntrepots = valeursEntrepots.reduce((s, e) => s + e.references, 0);
    if (choixValeur === "magasin" || valeursEntrepots.length === 0) {
      return { valeur: stats.valeur, sous: `Magasin · ${stats.total} référence${stats.total > 1 ? "s" : ""}` };
    }
    if (choixValeur.startsWith("e:")) {
      const e = valeursEntrepots.find((x) => `e:${x.id_entrepot}` === choixValeur);
      if (e) return { valeur: e.valeur, sous: `${e.nom} · ${e.references} référence${e.references > 1 ? "s" : ""}` };
    }
    return {
      valeur: stats.valeur + totalEntrepots,
      sous: `Magasin ${Math.round(stats.valeur).toLocaleString("fr-FR")} · Entrepôt${valeursEntrepots.length > 1 ? "s" : ""} ${Math.round(totalEntrepots).toLocaleString("fr-FR")} · ${stats.total + refsEntrepots} références`,
    };
  }, [choixValeur, valeursEntrepots, stats.valeur, stats.total]);

  // Produits qui correspondent à la recherche et aux filtres avancés
  const base = useMemo(
    () => allProduits.filter((p) => correspond(p, appliedFilters, debouncedSearch)),
    [allProduits, appliedFilters, debouncedSearch]
  );

  // Compteurs des boutons (Tous, Disponibles…) : ils suivent la recherche et les filtres
  const comptes = useMemo(() => ({
    total: base.length,
    disponibles: base.filter((p) => p.statut === "disponible").length,
    rupture: base.filter((p) => p.statut === "rupture").length,
    faible: base.filter((p) => p.statut !== "rupture" && isLow(p)).length,
    sansPrix: base.filter(sansPrixComplet).length,
  }), [base]);

  const visible = useMemo(() => {
    if (onlyLow) return base.filter((p) => p.statut !== "rupture" && isLow(p));
    if (onlySansPrix) return base.filter(sansPrixComplet);
    if (appliedFilters.statut) return base.filter((p) => p.statut === appliedFilters.statut);
    return base;
  }, [base, onlyLow, onlySansPrix, appliedFilters.statut]);

  const totalPages = Math.max(1, Math.ceil(visible.length / ITEMS_PER_PAGE));
  const page = Math.min(currentPage, totalPages);
  const firstIdx = (page - 1) * ITEMS_PER_PAGE;
  const currentItems = visible.slice(firstIdx, firstIdx + ITEMS_PER_PAGE);

  const activeFiltersCount = useMemo(
    () => Object.values(filters).filter((v) => v !== "").length + (onlyLow ? 1 : 0) + (onlySansPrix ? 1 : 0),
    [filters, onlyLow, onlySansPrix]
  );
  const hasFilters = activeFiltersCount > 0 || searchTerm.trim().length > 0;

  const handleFilterChange = (e) => {
    const { name, value } = e.target;
    setFilters((prev) => ({ ...prev, [name]: value }));
  };

  const setQuick = (statut, low, sansPrix = false) => {
    const next = { ...filters, statut };
    setFilters(next);
    setAppliedFilters(next); // application immédiate, sans attendre le debounce
    setOnlyLow(low);
    setOnlySansPrix(sansPrix);
  };

  const resetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setAppliedFilters(INITIAL_FILTERS);
    setOnlyLow(false);
    setOnlySansPrix(false);
    setSearchTerm("");
    setDebouncedSearch("");
  };

  const quickKey = onlySansPrix ? "sansprix" : onlyLow ? "faible" : filters.statut === "disponible" ? "disponible" : filters.statut === "rupture" ? "rupture" : "";
  const stages = [
    { key: "", label: "Tous", count: comptes.total, tone: "all", run: () => setQuick("", false) },
    { key: "disponible", label: "Disponibles", count: comptes.disponibles, tone: "ok", run: () => setQuick("disponible", false) },
    { key: "faible", label: "Stock faible", count: comptes.faible, tone: "low", run: () => setQuick("", true) },
    { key: "rupture", label: "En rupture", count: comptes.rupture, tone: "out", run: () => setQuick("rupture", false) },
    // Visible seulement s'il y en a : produits à qui il manque un prix
    ...(comptes.sansPrix > 0 || onlySansPrix
      ? [{ key: "sansprix", label: "Prix à compléter", count: comptes.sansPrix, tone: "low", run: () => setQuick("", false, true) }]
      : []),
  ];

  /* ============================================================
     FORMULAIRE
     ============================================================ */
  const uniteSelectionneeForm = useMemo(() => {
    if (!formData.id_unite) return null;
    const u = unites.find((x) => String(x.id_unite) === String(formData.id_unite));
    return u ? { nom: u.nom, symbole: u.symbole || "" } : null;
  }, [formData.id_unite, unites]);

  const handleInputChange = (e) => {
    const { name } = e.target;
    let { value } = e.target;
    // Prix : chiffres seulement (pas de virgule ni de point en FCFA)
    if (name === "prix_achat" || name === "prix_vente") value = String(value).replace(/[^\d]/g, "");
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === "nom" || name === "id_modele") setDuplicateWarning(null);
  };

  const handleAddUniteVente = () =>
    setUnitesVente((prev) => [
      ...prev,
      {
        id_unite_vente: null, nom: "", quantite_base: "", prix_vente: "", prix_achat: "",
        est_principal: prev.filter((u) => !u.isDeleted).length === 0, isNew: true, isDeleted: false,
      },
    ]);

  const handleUniteVenteChange = (index, field, brut) => {
    const value = field === "prix_achat" || field === "prix_vente" ? String(brut).replace(/[^\d]/g, "") : brut;
    setUnitesVente((prev) => prev.map((u, i) => (i === index ? { ...u, [field]: value } : u)));
  };

  const handleRemoveUniteVente = (index) =>
    setUnitesVente((prev) => {
      const target = prev[index];
      let next;
      if (target.id_unite_vente) next = prev.map((u, i) => (i === index ? { ...u, isDeleted: true } : u));
      else next = prev.filter((_, i) => i !== index);
      // Si l'unité principale disparaît, la première restante devient principale
      const actives = next.filter((u) => !u.isDeleted);
      if (actives.length > 0 && !actives.some((u) => u.est_principal)) {
        const firstId = next.findIndex((u) => !u.isDeleted);
        next = next.map((u, i) => (i === firstId ? { ...u, est_principal: true } : u));
      }
      return next;
    });

  const handleSetUnitePrincipale = (index) =>
    setUnitesVente((prev) => prev.map((u, i) => ({ ...u, est_principal: i === index })));

  const resetModal = () => {
    setShowModal(false);
    setEditingProduit(null);
    setFormData(INITIAL_FORM_DATA);
    setUnitesVente([]);
    setDuplicateWarning(null);
    setCurrentStep(1);
    setCreatedProduitId(null);
  };

  const handleAdd = () => {
    setEditingProduit(null);
    setFormData(INITIAL_FORM_DATA);
    setUnitesVente([]);
    setDuplicateWarning(null);
    setCurrentStep(1);
    setCreatedProduitId(null);
    setShowModal(true);
  };

  const handleEdit = async (produit) => {
    if (opening) return;
    setOpening(true);
    setEditingProduit(produit);
    setDuplicateWarning(null);
    setFormData({
      nom: produit.nom || "", description: produit.description || "",
      id_fournisseur: produit.id_fournisseur || "", id_categorie: produit.id_categorie || "",
      id_marque: produit.id_marque || "", id_modele: produit.id_modele || "", id_unite: produit.id_unite || "",
      prix_achat: prixEntier(produit.prix_achat), prix_vente: prixEntier(produit.prix_vente),
      quantite_stock: produit.quantite_stock ?? "", quantite_minimale: produit.quantite_minimale ?? "",
      quantite_maximale: produit.quantite_maximale ?? "", emplacement: produit.emplacement || "",
      rayon: produit.rayon || "", etagere: produit.etagere || "",
      id_emplacement_magasin: produit.id_emplacement_magasin || "", emplacement_change: false,
    });
    try {
      const res = await UniteVenteService.getByProduit(token, produit.id_produit);
      if (res.success && res.data && res.data.length > 0) {
        setUnitesVente(
          res.data.map((u) => ({
            id_unite_vente: u.id_unite_vente, nom: u.nom, quantite_base: u.quantite_base,
            prix_vente: prixEntier(u.prix_vente), prix_achat: prixEntier(u.prix_achat || 0),
            est_principal: u.est_principal === 1 || u.est_principal === true,
            isNew: false, isDeleted: false,
          }))
        );
      } else setUnitesVente([]); // produit sans unité de vente : on n'en ajoute aucune
    } catch (err) {
      console.error("❌ LoadUnitesVente:", err);
      setUnitesVente([]);
    } finally {
      setOpening(false);
    }
    setCurrentStep(1);
    setCreatedProduitId(produit.id_produit);
    setShowModal(true);
  };

  const buildUnitesPayload = () => {
    const actives = unitesVente.filter((u) => !u.isDeleted);
    return {
      unites_vente: actives.map((u) => ({
        id_unite_vente: u.id_unite_vente || null,
        nom: u.nom.trim(),
        quantite_base: parseFloat(u.quantite_base) || 1,
        prix_vente: versPrix(u.prix_vente),
        prix_achat: versPrix(u.prix_achat),
        est_principal: u.est_principal,
      })),
      unites_vente_deleted: unitesVente.filter((u) => u.isDeleted && u.id_unite_vente).map((u) => u.id_unite_vente),
    };
  };

  const buildBase = () => {
    const { id_emplacement_magasin, emplacement_change, ...reste } = formData;
    return {
    ...reste,
    nom: formData.nom.trim(),
    description: formData.description?.trim() || "",
    prix_achat: versPrix(formData.prix_achat),
    prix_vente: versPrix(formData.prix_vente),
    id_fournisseur: formData.id_fournisseur || null,
    id_categorie: formData.id_categorie || null,
    id_marque: formData.id_marque || null,
    id_modele: formData.id_modele || null,
    id_unite: formData.id_unite || null,
    };
  };

  const stockFields = () => ({
    quantite_stock: parseFloat(formData.quantite_stock) || 0,
    // Valeur à l'ouverture de la fiche : si elle n'a pas changé, le serveur garde le stock réel
    // (une vente faite pendant la modification n'est pas effacée)
    ...(editingProduit ? { quantite_stock_initiale: editingProduit.quantite_stock ?? null } : {}),
    quantite_minimale: parseFloat(formData.quantite_minimale) || 0,
    quantite_maximale: parseFloat(formData.quantite_maximale) || 0,
    emplacement: formData.emplacement?.trim() || "",
    rayon: formData.rayon?.trim() || "",
    etagere: formData.etagere?.trim() || "",
    // Envoyé seulement s'il a été choisi dans les listes (sinon on garde l'ancien texte tel quel)
    ...(formData.emplacement_change || formData.id_emplacement_magasin
      ? { id_emplacement_magasin: formData.id_emplacement_magasin || null }
      : {}),
  });

  // Étape 1 : fiche produit
  const handleSaveAndNext = async () => {
    if (!formData.nom.trim()) return showToast("warning", "Saisissez un nom de produit");
    if (!formData.id_unite) return showToast("warning", "Choisissez une unité de base");
    if (!formData.id_fournisseur) return showToast("warning", "Sélectionnez un fournisseur");

    for (const u of unitesVente.filter((x) => !x.isDeleted)) {
      if (!u.nom || !u.nom.trim()) return showToast("warning", "Toutes les unités de vente doivent avoir un nom");
      if (!u.quantite_base || parseFloat(u.quantite_base) <= 0)
        return showToast("warning", `La quantité de base de « ${u.nom} » doit être supérieure à 0`);
      if (!u.prix_vente || parseFloat(u.prix_vente) <= 0)
        return showToast("warning", `Le prix de vente de « ${u.nom} » doit être supérieur à 0`);
    }

    setSaving(true);
    setDuplicateWarning(null);
    try {
      // Création : le stock démarre à 0 (saisi à l'étape 2).
      // Modification : on renvoie les valeurs actuelles pour ne jamais remettre le stock à zéro.
      const stock = editingProduit
        ? stockFields()
        : { quantite_stock: 0, quantite_minimale: 0, quantite_maximale: 0, emplacement: "", rayon: "", etagere: "" };

      const data = { ...buildBase(), ...stock, ...buildUnitesPayload() };
      const response = editingProduit
        ? await ProduitService.updateProduit(token, editingProduit.id_produit, data)
        : await ProduitService.createProduit(token, data);

      if (response.success) {
        const idProduit = response.data?.id_produit || response.id_produit || editingProduit?.id_produit;
        setCreatedProduitId(idProduit);
        reload();

        // Synchronise les vrais identifiants d'unités renvoyés par le serveur et retire les unités supprimées
        const serveur = response.data?.unites_vente || [];
        setUnitesVente((prev) =>
          prev
            .filter((u) => !u.isDeleted)
            .map((u) => {
              const match = serveur.find((s) => s.nom && u.nom && s.nom.trim().toLowerCase() === u.nom.trim().toLowerCase());
              return match ? { ...u, id_unite_vente: match.id_unite_vente, isNew: false } : u;
            })
        );

        showToast("success", editingProduit ? "Produit modifié. Ajustez le stock ou passez cette étape." : "Produit créé. Vous pouvez saisir le stock.");
        setCurrentStep(2);
      } else if (response.isDuplicate) {
        setDuplicateWarning({ message: response.message, existingId: response.existingId });
      } else {
        showToast("error", response.message || "Erreur de sauvegarde");
      }
    } catch (err) {
      console.error("❌ Save error:", err);
      showToast("error", err.message || "Erreur de sauvegarde");
    } finally {
      setSaving(false);
    }
  };

  // Étape 2 : stock & emplacement
  const handleSaveStock = async () => {
    if (!createdProduitId) return showToast("error", "Produit introuvable pour la mise à jour");
    setSaving(true);
    try {
      const data = { ...buildBase(), ...stockFields(), ...buildUnitesPayload() };
      const response = await ProduitService.updateProduit(token, createdProduitId, data);
      if (response.success) {
        showToast("success", editingProduit ? "Produit et stock mis à jour" : "Stock enregistré");
        await reload();
        resetModal();
      } else showToast("error", response.message || "Erreur de sauvegarde du stock");
    } catch (err) {
      console.error("❌ SaveStock error:", err);
      showToast("error", err.message || "Erreur de sauvegarde du stock");
    } finally {
      setSaving(false);
    }
  };

  const handleSkipStock = () => {
    showToast("success", editingProduit ? "Produit modifié" : "Produit créé");
    resetModal();
  };

  // Supprimer un produit (menu ⋮) = le mettre à la corbeille, avec le mot de passe du patron
  useEffect(() => {
    if (!produitToDelete) return;
    setCibleCorbeille({ ids: [produitToDelete.id_produit], tous: false, libelle: `« ${produitToDelete.nom} »` });
    setProduitToDelete(null);
  }, [produitToDelete]);

  const basculerSelection = (id) => setSelection((s) => {
    const n = new Set(s);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  const corbeilleSelection = () => {
    const ids = [...selection];
    if (!ids.length) return;
    const tous = allProduits.length > 0 && allProduits.every((p) => selection.has(p.id_produit));
    setCibleCorbeille({
      ids, tous,
      libelle: tous
        ? `Tout le catalogue : ${ids.length} produit${ids.length > 1 ? "s" : ""}`
        : `${ids.length} produit${ids.length > 1 ? "s" : ""} sélectionné${ids.length > 1 ? "s" : ""}`,
    });
  };

  const apresCorbeille = async (r) => {
    setCibleCorbeille(null);
    setSelection(new Set());
    showToast("success", r.message || "Mis à la corbeille");
    await reload();
  };

  // L'export suit l'écran : recherche, filtres et boutons (Disponibles, Stock faible…)
  const descriptionFiltres = () => {
    const nomDe = (champ, id, cle) => {
      const p = allProduits.find((x) => String(x[cle]) === String(id));
      return p?.[champ] || "";
    };
    const f = appliedFilters;
    const morceaux = [];
    if (debouncedSearch.trim()) morceaux.push(`Recherche : « ${debouncedSearch.trim()} »`);
    if (f.fournisseur) morceaux.push(`Fournisseur : ${nomDe("fournisseur_nom", f.fournisseur, "id_fournisseur")}`);
    if (f.categorie) morceaux.push(`Catégorie : ${nomDe("categorie_nom", f.categorie, "id_categorie")}`);
    if (f.marque) morceaux.push(`Marque : ${nomDe("marque_nom", f.marque, "id_marque")}`);
    if (f.modele) morceaux.push(`Modèle : ${nomDe("modele_nom", f.modele, "id_modele")}`);
    if (onlyLow) morceaux.push("Stock faible");
    else if (onlySansPrix) morceaux.push("Sans prix");
    else if (f.statut) morceaux.push(f.statut === "rupture" ? "En rupture" : "Disponibles");
    if (f.stockMin !== "" || f.stockMax !== "") morceaux.push(`Stock ${f.stockMin !== "" ? `de ${f.stockMin} ` : ""}${f.stockMax !== "" ? `à ${f.stockMax}` : "et plus"}`.trim());
    if (f.prixMin !== "" || f.prixMax !== "") morceaux.push(`Prix de vente ${f.prixMin !== "" ? `de ${Math.round(f.prixMin)} ` : ""}${f.prixMax !== "" ? `à ${Math.round(f.prixMax)}` : "et plus"} FCFA`.trim());
    return morceaux.join("  ·  ");
  };

  const handleExport = async () => {
    try {
      if (!visible.length) return showToast("error", "Aucun produit à exporter avec ces filtres");
      const cel = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const entetes = [
        "ID", "Nom", "Description", "Fournisseur", "Catégorie",
        "Marque", "Modèle", "Unité", "Prix d'achat", "Prix de vente",
        "Stock", "Stock Min", "Stock Max", "Emplacement", "Rayon",
        "Étagère", "Statut", "Date de création",
        "Pièces dans 1 carton", "Prix d'achat d'un carton", "Prix de vente d'un carton",
      ];
      // Le carton : l'unité de vente « Carton », sinon le plus grand conditionnement actif
      const cartonDe = (p) => {
        const us = (p.unites_vente || []).filter((u) => u && u.actif !== 0 && u.actif !== false && num(u.quantite_base) > 1);
        const sa = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
        return us.find((u) => sa(u.nom) === "carton") || us.sort((a, b) => num(b.quantite_base) - num(a.quantite_base))[0] || null;
      };
      const lignes = visible.map((p) => {
        const c = cartonDe(p);
        return [
        p.id_produit, p.nom, p.description || "", p.fournisseur_nom || "", p.categorie_nom || "",
        p.marque_nom || "", p.modele_nom || "", p.unite_nom || "",
        Math.round(num(p.prix_achat)), Math.round(num(p.prix_vente)),
        num(p.quantite_stock), num(p.quantite_minimale), num(p.quantite_maximale),
        p.emplacement || "", p.rayon || "", p.etagere || "",
        p.statut === "rupture" ? "Rupture" : "Disponible",
        p.date_creation ? new Date(p.date_creation).toLocaleDateString("fr-FR") : "",
        c ? Math.round(num(c.quantite_base)) : "",
        c && num(c.prix_achat) > 0 ? Math.round(num(c.prix_achat)) : "",
        c && num(c.prix_vente) > 0 ? Math.round(num(c.prix_vente)) : "",
      ];
      });
      const donnees = [entetes.join(","), ...lignes.map((l) => l.map(cel).join(","))].join("\n");
      const sousTitre = descriptionFiltres();
      await exporterCsvEnExcel({
        donnees, titre: "Produits", sousTitre: sousTitre || undefined,
        fichier: `produits${sousTitre ? "_filtre" : ""}_${new Date().toISOString().split("T")[0]}.csv`,
      });
      showToast("success", sousTitre ? `Export terminé : ${visible.length} produit${visible.length > 1 ? "s" : ""} filtré${visible.length > 1 ? "s" : ""}` : "Export terminé");
    } catch (err) {
      console.error("❌ Export error:", err);
      showToast("error", "Erreur lors de l'export");
    }
  };

  const openMenu = (e, produit) => {
    e.stopPropagation();
    if (menu?.id === produit.id_produit) return setMenu(null);
    const r = e.currentTarget.getBoundingClientRect();
    setMenu({
      id: produit.id_produit,
      right: window.innerWidth - r.right,
      top: r.bottom + 6,
      bottom: window.innerHeight - r.top + 6,
      up: window.innerHeight - r.bottom < 170,
    });
  };
  const menuProduit = menu ? produits.find((p) => p.id_produit === menu.id) : null;

  const renderMore = (produit) => (
    <button
      className={`pr-more ${menu?.id === produit.id_produit ? "is-open" : ""}`}
      data-pr-more
      onClick={(e) => openMenu(e, produit)}
      aria-label={`Actions pour ${produit.nom}`}
      aria-haspopup="menu"
    >
      <MoreVertical size={17} />
    </button>
  );

  const stockProps = (p, variant) => ({
    idProduit: p.id_produit,
    stockBase: p.quantite_stock,
    unitesVente: p.unites_vente || [],
    uniteBase: { nom: p.unite_nom, symbole: p.unite_symbole },
    isLowStock: isLow(p),
    isRupture: p.statut === "rupture",
    variant,
  });

  /* ============================================================
     VUES
     ============================================================ */
  const renderEmpty = () => (
    <div className="pr-empty">
      <span className="pr-empty-icon"><Package size={30} /></span>
      {hasFilters ? (
        <>
          <h3>Aucun produit ne correspond</h3>
          <p>Modifiez la recherche ou retirez les filtres pour revoir tout le catalogue.</p>
          <button className="pr-btn pr-btn--ghost" onClick={resetFilters}>Retirer les filtres</button>
        </>
      ) : (
        <>
          <h3>Votre catalogue est vide</h3>
          <p>Ajoutez votre première pièce pour commencer à suivre le stock, ou importez toute votre fiche Excel d'un coup.</p>
          {canManage && <button className="pr-btn pr-btn--ghost" onClick={() => setShowImport(true)}><FileSpreadsheet size={17} /> Importer Excel</button>}
          {canManage && <button className="pr-btn pr-btn--signal" onClick={handleAdd}><Plus size={17} /> Nouveau produit</button>}
        </>
      )}
    </div>
  );

const renderTable = () => (
  <div className="pr-tablewrap">
    <table className="pr-table">
      <colgroup>
        {canManage && <col style={{ width: "40px" }} />}
        <col style={{ width: "44px" }} />
        <col />
        <col />
        <col />
        <col />
        <col />
        <col />
        <col />
        <col style={{ width: "56px" }} />
      </colgroup>
      <thead>
        <tr>
          {canManage && (
            <th className="pr-th-check">
              <input
                type="checkbox" className="pr-check" aria-label="Tout sélectionner sur cette page"
                checked={currentItems.length > 0 && currentItems.every((p) => selection.has(p.id_produit))}
                onChange={(e) => setSelection((s) => {
                  const n = new Set(s);
                  currentItems.forEach((p) => (e.target.checked ? n.add(p.id_produit) : n.delete(p.id_produit)));
                  return n;
                })}
              />
            </th>
          )}
          <th className="pr-th-index">#</th>
          <th>Produit</th>
          <th>Fournisseur</th>
          <th>Catégorie</th>
          <th>Marque</th>
          <th className="pr-num">Prix de vente</th>
          <th>Stock</th>
          <th>Statut</th>
          <th className="pr-col-act" />
        </tr>
      </thead>
      <tbody>
        {currentItems.map((p, index) => (
          <tr
            key={p.id_produit}
            className={`pr-row pr-tone-${getTone(p)}`}
            onClick={() => setProduitToView(p)}
          >
            {canManage && (
              <td className="pr-td-check" onClick={(e) => e.stopPropagation()}>
                <input type="checkbox" className="pr-check" aria-label={`Sélectionner ${p.nom}`}
                  checked={selection.has(p.id_produit)} onChange={() => basculerSelection(p.id_produit)} />
              </td>
            )}
            {/* 🆕 Numéro de ligne */}
            <td className="pr-td-index">{firstIdx + index + 1}</td>

            <td>
              <div className="pr-name">
                <strong title={p.nom}>{p.nom}</strong>
                {p.modele_nom && <small title={p.modele_nom}>{p.modele_nom}</small>}
              </div>
            </td>
            <td>
              <span className="pr-supplier">
                <Building size={14} />
                {p.fournisseur_nom || "—"}
              </span>
            </td>
            <td>
              {p.categorie_nom
                ? <span className="pr-chip"><Tag size={12} />{p.categorie_nom}</span>
                : <span className="pr-muted">—</span>}
            </td>
            <td>{p.marque_nom || <span className="pr-muted">—</span>}</td>
            <td className="pr-num pr-price">
              {formatPrice(p.prix_vente)} <small>FCFA</small>
            </td>
            <td className="pr-stockcell" onClick={(e) => e.stopPropagation()}>
              <StockSelector {...stockProps(p, "list")} />
              <LevelBar produit={p} />
            </td>
            <td><StockTag produit={p} /></td>
            <td className="pr-col-act" onClick={(e) => e.stopPropagation()}>
              {renderMore(p)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

  const renderGrid = () => (
    <div className="pr-grid">
      {currentItems.map((p) => (
        <article key={p.id_produit} className={`pr-card pr-tone-${getTone(p)} ${selection.has(p.id_produit) ? "is-selected" : ""}`}>
          {canManage && (
            <label className="pr-card-check" onClick={(e) => e.stopPropagation()}>
              <input type="checkbox" className="pr-check" aria-label={`Sélectionner ${p.nom}`}
                checked={selection.has(p.id_produit)} onChange={() => basculerSelection(p.id_produit)} />
            </label>
          )}
          <div className="pr-card-top" onClick={() => setProduitToView(p)}>
            <div className="pr-card-head">
              <StockTag produit={p} />
              <span className="pr-card-more" onClick={(e) => e.stopPropagation()}>{renderMore(p)}</span>
            </div>
            <h3 title={p.nom}>{p.nom}</h3>
            {p.modele_nom && <p className="pr-card-model">{p.modele_nom}</p>}
            <p className="pr-card-desc">{p.description || "Aucune description"}</p>
            <div className="pr-card-tags">
              {p.categorie_nom && <span className="pr-chip"><Tag size={12} />{p.categorie_nom}</span>}
              {p.marque_nom && <span className="pr-chip"><Box size={12} />{p.marque_nom}</span>}
            </div>
            {p.fournisseur_nom && <p className="pr-card-supplier"><Building size={14} />{p.fournisseur_nom}</p>}
          </div>
          <div className="pr-card-foot">
            <div className="pr-card-stock" onClick={(e) => e.stopPropagation()}>
              <span className="pr-card-label">Stock</span>
              <StockSelector {...stockProps(p, "grid")} />
              <LevelBar produit={p} />
            </div>
            <div className="pr-card-price" onClick={() => setProduitToView(p)}>
              <span className="pr-card-label">Prix de vente</span>
              <strong>{formatPrice(p.prix_vente)}</strong>
              <small>FCFA</small>
            </div>
          </div>
        </article>
      ))}
    </div>
  );

  /* ============================================================
     APERÇU ÉTIQUETTE (modal)
     ============================================================ */
  const fournisseurNom = nameOf(fournisseurs, "id_fournisseur", formData.id_fournisseur);
  const categorieNom = nameOf(categories, "id_categorie", formData.id_categorie);
  const marqueNom = nameOf(marques, "id_marque", formData.id_marque);
  const modeleNom = nameOf(modeles, "id_modele", formData.id_modele);
  const unitesActives = unitesVente.filter((u) => !u.isDeleted && u.nom);

  /* ============================================================
     RENDU
     ============================================================ */
  const v = produitToView;
  const marge = v ? num(v.prix_vente) - num(v.prix_achat) : 0;
  const margePct = v && num(v.prix_achat) > 0 ? Math.round((marge / num(v.prix_achat)) * 100) : null;
  const symb = v?.unite_symbole ? ` ${v.unite_symbole}` : "";

  return (
    <div className="pr-root">
      {toast && (
        <div className={`pr-toast pr-toast--${toast.type}`} role="status" aria-live="polite">
          {toast.type === "success" && <CheckCircle size={18} />}
          {toast.type === "error" && <AlertCircle size={18} />}
          {toast.type === "warning" && <AlertTriangle size={18} />}
          {toast.type === "info" && <Info size={18} />}
          <span>{toast.message}</span>
          <button onClick={() => setToast(null)} aria-label="Fermer"><X size={15} /></button>
        </div>
      )}

      {/* ---------- En-tête ---------- */}
      <header className="pr-head">
        <div className="pr-head-id">
          <span className="pr-head-mark"><Package size={23} /></span>
          <div>
            <h1>Produits</h1>
            <p>Catalogue des pièces et suivi du stock</p>
          </div>
        </div>
        <div className="pr-head-actions">
          <button className="pr-btn pr-btn--ghost pr-btn--icon" onClick={reload} disabled={loading} title="Actualiser" aria-label="Actualiser">
            <RefreshCw size={17} className={loading ? "pr-spin" : ""} />
          </button>
          <button className="pr-btn pr-btn--ghost" onClick={handleExport}><Download size={17} /> Exporter</button>
          {canManage && <button className="pr-btn pr-btn--ghost" onClick={() => setShowImport(true)}><FileSpreadsheet size={17} /> Importer Excel</button>}
          {canManage && <button className="pr-btn pr-btn--ghost" onClick={() => setShowCorbeille(true)}><Trash2 size={17} /> Corbeille</button>}
          {canManage && <button className="pr-btn pr-btn--signal" onClick={handleAdd}><Plus size={18} /> Nouveau produit</button>}
        </div>
      </header>

      {/* ---------- Registre ---------- */}
      <section className={`pr-ledger ${voitValeur ? "" : "pr-ledger--sans-valeur"}`} aria-label="Synthèse du stock">
        {voitValeur && (
        <div className="pr-ledger-cell pr-ledger-main">
          <div className="pr-ledger-top">
            <span className="pr-ledger-label">Valeur estimée du stock (prix d'achat)</span>
            {valeursEntrepots.length > 0 && (
              <select
                className="pr-ledger-choix"
                value={choixValeur}
                onChange={(e) => setChoixValeur(e.target.value)}
                aria-label="Stock à valoriser"
              >
                <option value="tous">Total (magasin et entrepôts)</option>
                <option value="magasin">Magasin</option>
                {valeursEntrepots.map((e) => (
                  <option key={e.id_entrepot} value={`e:${e.id_entrepot}`}>{e.nom}</option>
                ))}
              </select>
            )}
          </div>
          <strong className="pr-ledger-figure">{Math.round(valeurAffichee.valeur).toLocaleString("fr-FR")}<small>FCFA</small></strong>
          <span className="pr-ledger-sub">{valeurAffichee.sous}</span>
        </div>
        )}
        <div className="pr-ledger-cell">
          <span className="pr-ledger-label">À surveiller</span>
          <strong className="pr-ledger-mid">{stats.faible + stats.rupture}</strong>
          <span className="pr-ledger-sub">{stats.rupture} en rupture · {stats.faible} en stock faible</span>
        </div>
        <div className="pr-ledger-cell">
          <span className="pr-ledger-label">Références en stock</span>
          <strong className="pr-ledger-mid">{stats.taux}<small>%</small></strong>
          <div className="pr-gauge" role="img" aria-label={`${stats.taux}% des références en stock`}>
            {Array.from({ length: 10 }, (_, i) => <i key={i} className={i < Math.round(stats.taux / 10) ? "on" : ""} />)}
          </div>
        </div>
      </section>

      {/* ---------- Pipeline ---------- */}
      <nav className="pr-pipeline" aria-label="Filtrer par état du stock">
        {stages.map((s) => (
          <button key={s.key || "all"} className={`pr-stage pr-stage--${s.tone} ${quickKey === s.key ? "is-active" : ""}`} onClick={s.run} aria-pressed={quickKey === s.key}>
            <span className="pr-stage-count">{s.count}</span>
            <span className="pr-stage-label">{s.label}</span>
          </button>
        ))}
      </nav>

      {/* ---------- Barre d'outils ---------- */}
      <div className="pr-toolbar">
        <div className="pr-search">
          <Search size={17} className="pr-search-icon" />
          <input
            type="text"
            placeholder="Rechercher une pièce, une marque, un modèle (2 lettres minimum)"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Rechercher un produit"
          />
          {searchTerm && <button className="pr-search-clear" onClick={() => setSearchTerm("")} aria-label="Effacer"><X size={15} /></button>}
        </div>
        <button className={`pr-filterbtn ${showFilters ? "is-on" : ""}`} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          <Filter size={16} /> Filtres
          {activeFiltersCount > 0 && <span className="pr-filterbtn-count">{activeFiltersCount}</span>}
        </button>
        <div className="pr-seg" role="group" aria-label="Mode d'affichage">
          <button className={viewMode === "list" ? "is-on" : ""} onClick={() => setViewMode("list")} title="Vue liste" aria-pressed={viewMode === "list"}><List size={17} /></button>
          <button className={viewMode === "grid" ? "is-on" : ""} onClick={() => setViewMode("grid")} title="Vue fiches" aria-pressed={viewMode === "grid"}><Grid size={17} /></button>
        </div>
      </div>

      {showFilters && (
        <section className="pr-filters" aria-label="Filtres avancés">
          <div className="pr-filters-grid">
            <label className="pr-f"><span>Fournisseur</span>
              <select name="fournisseur" value={filters.fournisseur} onChange={handleFilterChange}>
                <option value="">Tous</option>
                {fournisseurs.map((f) => <option key={f.id_fournisseur} value={f.id_fournisseur}>{f.nom}</option>)}
              </select>
            </label>
            <label className="pr-f"><span>Catégorie</span>
              <select name="categorie" value={filters.categorie} onChange={handleFilterChange}>
                <option value="">Toutes</option>
                {categories.map((c) => <option key={c.id_categorie} value={c.id_categorie}>{c.nom}</option>)}
              </select>
            </label>
            <label className="pr-f"><span>Marque</span>
              <select name="marque" value={filters.marque} onChange={handleFilterChange}>
                <option value="">Toutes</option>
                {marques.map((m) => <option key={m.id_marque} value={m.id_marque}>{m.nom}</option>)}
              </select>
            </label>
            <label className="pr-f"><span>Modèle</span>
              <select name="modele" value={filters.modele} onChange={handleFilterChange}>
                <option value="">Tous</option>
                {modeles.map((m) => <option key={m.id_modele} value={m.id_modele}>{m.nom}</option>)}
              </select>
            </label>
            <label className="pr-f"><span>Stock minimum</span>
              <input type="number" name="stockMin" value={filters.stockMin} onChange={handleFilterChange} placeholder="Min" min="0" />
            </label>
            <label className="pr-f"><span>Stock maximum</span>
              <input type="number" name="stockMax" value={filters.stockMax} onChange={handleFilterChange} placeholder="Max" min="0" />
            </label>
            <label className="pr-f"><span>Prix min (FCFA)</span>
              <input type="number" name="prixMin" value={filters.prixMin} onChange={handleFilterChange} placeholder="Min" min="0" step="1" />
            </label>
            <label className="pr-f"><span>Prix max (FCFA)</span>
              <input type="number" name="prixMax" value={filters.prixMax} onChange={handleFilterChange} placeholder="Max" min="0" step="1" />
            </label>
          </div>
          <div className="pr-filters-foot">
            <span><strong>{visible.length}</strong> résultat{visible.length > 1 ? "s" : ""}</span>
            <button className="pr-btn pr-btn--ghost" onClick={resetFilters}><X size={15} /> Réinitialiser</button>
          </div>
        </section>
      )}

      {/* ---------- Contenu ---------- */}
      {loading && produits.length === 0 && !loadError ? (
        <div className="pr-state"><span className="pr-loader" /><p>Chargement des produits…</p></div>
      ) : loadError && produits.length === 0 ? (
        <div className="pr-state pr-state--error">
          <AlertCircle size={26} />
          <p>{loadError}</p>
          <button className="pr-btn pr-btn--dark" onClick={reload}>Réessayer</button>
        </div>
      ) : (
        <div className={loading ? "pr-content is-loading" : "pr-content"}>
          {canManage && selection.size > 0 && (
            <div className="pr-selbar" role="region" aria-label="Produits sélectionnés">
              <strong>{selection.size} sélectionné{selection.size > 1 ? "s" : ""}</strong>
              {visible.some((p) => !selection.has(p.id_produit)) && (
                <button className="pr-linkbtn" onClick={() => setSelection(new Set([...selection, ...visible.map((p) => p.id_produit)]))}>
                  Sélectionner les {visible.length} affichés
                </button>
              )}
              <span className="pr-selbar-sep" />
              <button className="pr-btn pr-btn--ghost pr-btn--sm" onClick={() => setSelection(new Set())}>Annuler</button>
              <button className="pr-btn pr-btn--signal pr-btn--sm" onClick={corbeilleSelection}><Trash2 size={15} /> Mettre à la corbeille</button>
            </div>
          )}
          <div className="pr-count">
            {visible.length} produit{visible.length > 1 ? "s" : ""}
            {hasFilters && <button className="pr-linkbtn" onClick={resetFilters}>Retirer les filtres</button>}
          </div>
          {currentItems.length === 0 ? renderEmpty() : viewMode === "grid" ? renderGrid() : renderTable()}

          {visible.length > ITEMS_PER_PAGE && (
            <div className="pr-pager">
              <span>{firstIdx + 1}–{Math.min(firstIdx + ITEMS_PER_PAGE, visible.length)} sur {visible.length}</span>
              <div className="pr-pager-ctrl">
                <button onClick={() => setCurrentPage(Math.max(page - 1, 1))} disabled={page === 1} aria-label="Page précédente"><ChevronLeft size={17} /></button>
                <span>Page {page} / {totalPages}</span>
                <button onClick={() => setCurrentPage(Math.min(page + 1, totalPages))} disabled={page === totalPages} aria-label="Page suivante"><ChevronRight size={17} /></button>
              </div>
            </div>
          )}
        </div>
      )}

      <ActionsMenu
        menu={menu}
        produit={menuProduit}
        canManage={canManage}
        onClose={() => setMenu(null)}
        onView={(p) => setProduitToView(p)}
        onEdit={handleEdit}
        onDelete={(p) => setProduitToDelete(p)}
      />

      {/* ============================================================
          MODAL : FICHE PRODUIT (2 étapes)
          ============================================================ */}
      {showModal && (
        <div className="pr-overlay" role="dialog" aria-modal="true" aria-label="Fiche produit">
          <div className="pr-sheet">
            <header className="pr-sheet-head">
              <div className="pr-sheet-title">
                <span className="pr-sheet-mark"><Package size={21} /></span>
                <div>
                  <h2>{editingProduit ? "Modifier le produit" : "Nouveau produit"}</h2>
                  <p>{currentStep === 1 ? "Identité, prix et conditionnements" : "Quantités en stock et emplacement (facultatif)"}</p>
                </div>
              </div>
              <ol className="pr-steps" aria-label="Étapes">
                <li className={currentStep === 1 ? "is-current" : "is-done"}><span>{currentStep === 1 ? 1 : <Check size={13} />}</span> Fiche</li>
                <li className={currentStep === 2 ? "is-current" : ""}><span>2</span> Stock</li>
              </ol>
              <button className="pr-sheet-close" onClick={() => !saving && setShowModal(false)} aria-label="Fermer"><X size={20} /></button>
            </header>

            <div className="pr-sheet-body">
              <div className="pr-sheet-main">
                {currentStep === 1 && (
                  <>
                    {duplicateWarning && (
                      <div className="pr-alert" role="alert">
                        <AlertTriangle size={18} />
                        <div>
                          <strong>Produit déjà existant</strong>
                          <p>{duplicateWarning.message}</p>
                          {duplicateWarning.existingId && (
                            <button
                              type="button"
                              className="pr-linkbtn"
                              onClick={() => {
                                const existing = allProduits.find((p) => p.id_produit === duplicateWarning.existingId)
                                  || produits.find((p) => p.id_produit === duplicateWarning.existingId);
                                if (existing) { resetModal(); setProduitToView(existing); }
                                else showToast("info", "Produit existant introuvable dans la liste actuelle.");
                              }}
                            >
                              Voir le produit existant
                            </button>
                          )}
                        </div>
                        <button type="button" className="pr-alert-close" onClick={() => setDuplicateWarning(null)} aria-label="Fermer"><X size={14} /></button>
                      </div>
                    )}

                    <section className="pr-block">
                      <h3><Info size={15} /> Informations générales</h3>
                      <div className="pr-field">
                        <label className="pr-lbl">Fournisseur <em>*</em></label>
                        <SelectSearch
                          options={fournisseurs}
                          value={formData.id_fournisseur}
                          onChange={handleInputChange}
                          placeholder="Sélectionner un fournisseur..."
                          optionLabel="nom"
                          optionValue="id_fournisseur"
                          name="id_fournisseur"
                          disabled={saving}
                          renderOption={(f) => (
                            <span><strong>{f.nom}</strong>{f.ville && ` — ${f.ville}`}{f.pays && ` (${f.pays})`}</span>
                          )}
                        />
                      </div>
                      <div className="pr-field">
                        <label className="pr-lbl" htmlFor="pr-nom">Nom du produit <em>*</em></label>
                        <input id="pr-nom" className="pr-input" type="text" name="nom" value={formData.nom} onChange={handleInputChange} placeholder="Ex : Bougie NGK CR8E" disabled={saving} maxLength={100} />
                      </div>
                      <div className="pr-field">
                        <label className="pr-lbl" htmlFor="pr-desc">Description</label>
                        <textarea id="pr-desc" className="pr-input pr-textarea" name="description" value={formData.description} onChange={handleInputChange} placeholder="Compatibilité, particularités…" rows="2" disabled={saving} maxLength={500} />
                      </div>
                      <div className="pr-grid4">
                        <div className="pr-field">
                          <SelectSearch options={categories} value={formData.id_categorie} onChange={handleInputChange} label="Catégorie" placeholder="Sélectionner..." optionLabel="nom" optionValue="id_categorie" name="id_categorie" disabled={saving} onCreate={creerReference("categorie", token, setCategories)} />
                        </div>
                        <div className="pr-field">
                          <SelectSearch options={marques} value={formData.id_marque} onChange={handleInputChange} label="Marque" placeholder="Sélectionner..." optionLabel="nom" optionValue="id_marque" name="id_marque" disabled={saving} onCreate={creerReference("marque", token, setMarques)} />
                        </div>
                        <div className="pr-field">
                          <SelectSearch options={modeles} value={formData.id_modele} onChange={handleInputChange} label="Modèle" placeholder="Sélectionner..." optionLabel="nom" optionValue="id_modele" name="id_modele" disabled={saving} onCreate={creerReference("modele", token, setModeles)} />
                        </div>
                        <div className="pr-field">
                          <SelectSearch
                            options={unites}
                            value={formData.id_unite}
                            onChange={handleInputChange}
                            label="Unité de base *"
                            placeholder="Sélectionner..."
                            optionLabel="nom"
                            optionValue="id_unite"
                            name="id_unite"
                            disabled={saving}
                            renderOption={(u) => <span>{u.nom} <small>({u.symbole})</small></span>}
                          />
                        </div>
                      </div>
                    </section>

                    <section className="pr-block">
                      <h3><Banknote size={15} /> Prix (FCFA)</h3>
                      <div className="pr-grid2">
                        <div className="pr-field">
                          <label className="pr-lbl" htmlFor="pr-pa">Prix d'achat</label>
                          <input id="pr-pa" className="pr-input" type="number" name="prix_achat" value={formData.prix_achat} onChange={handleInputChange} placeholder="0" step="1" min="0" disabled={saving} />
                          <small className="pr-hint">Prix proposé par le fournisseur</small>
                        </div>
                        <div className="pr-field">
                          <label className="pr-lbl" htmlFor="pr-pv">Prix de vente</label>
                          <input id="pr-pv" className="pr-input" type="number" name="prix_vente" value={formData.prix_vente} onChange={handleInputChange} placeholder="0" step="1" min="0" disabled={saving} />
                          <small className="pr-hint">Prix par défaut, en unité de base</small>
                        </div>
                      </div>
                    </section>

                    <section className="pr-block">
                      <div className="pr-block-head">
                        <h3><Layers size={15} /> Unités de vente</h3>
                        <button type="button" className="pr-btn pr-btn--sm pr-btn--dark" onClick={handleAddUniteVente} disabled={saving}><Plus size={14} /> Ajouter</button>
                      </div>
                      <p className="pr-hint">Les conditionnements dans lesquels vous vendez cette pièce (ex : bidon, carton, palette).</p>

                      {unitesVente.filter((u) => !u.isDeleted).length === 0 ? (
                        <div className="pr-units-empty">
                          <Box size={22} />
                          <p>Aucune unité de vente</p>
                          <small>Ajoutez-en une pour vendre autrement qu'à l'unité de base.</small>
                        </div>
                      ) : (
                        <div className="pr-units">
                          <div className="pr-unit pr-unit--head">
                            <span title="Unité principale">Princ.</span><span>Nom</span><span>Qté de base</span><span>Prix d'achat</span><span>Prix de vente</span><span />
                          </div>
                          {unitesVente.map((u, index) => {
                            if (u.isDeleted) return null;
                            return (
                              <div key={index} className={`pr-unit ${u.est_principal ? "is-main" : ""}`}>
                                <input type="radio" name="unite_principale" className="pr-radio" checked={!!u.est_principal} onChange={() => handleSetUnitePrincipale(index)} disabled={saving} title="Définir comme principale" aria-label="Unité principale" />
                                <input className="pr-input pr-input--sm" type="text" value={u.nom} onChange={(e) => handleUniteVenteChange(index, "nom", e.target.value)} placeholder="Ex : Carton" disabled={saving} maxLength={50} aria-label="Nom de l'unité" />
                                <input className="pr-input pr-input--sm" type="number" value={u.quantite_base} onChange={(e) => handleUniteVenteChange(index, "quantite_base", e.target.value)} placeholder="12" min="1" step="1" disabled={saving} aria-label="Quantité de base" />
                                <input className="pr-input pr-input--sm" type="number" value={u.prix_achat} onChange={(e) => handleUniteVenteChange(index, "prix_achat", e.target.value)} placeholder="0" min="0" step="1" disabled={saving} aria-label="Prix d'achat" />
                                <input className="pr-input pr-input--sm" type="number" value={u.prix_vente} onChange={(e) => handleUniteVenteChange(index, "prix_vente", e.target.value)} placeholder="0" min="0" step="1" disabled={saving} aria-label="Prix de vente" />
                                <button type="button" className="pr-ibtn pr-ibtn--no" onClick={() => handleRemoveUniteVente(index)} disabled={saving} title="Retirer" aria-label="Retirer l'unité"><Trash2 size={15} /></button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </>
                )}

                {currentStep === 2 && (
                  <>
                    <div className="pr-note">
                      <Info size={18} />
                      <div>
                        <strong>Stock et emplacement (facultatif)</strong>
                        <span>
                          {editingProduit
                            ? "Ajustez le stock ou l'emplacement, ou passez cette étape si rien ne change."
                            : "Renseignez-les maintenant ou complétez-les plus tard."}
                        </span>
                      </div>
                    </div>

                    <section className="pr-block">
                      <h3><Box size={15} /> Quantités</h3>
                      {!formData.id_unite && (
                        <div className="pr-alert" role="alert"><AlertTriangle size={16} /><div><p>Choisissez d'abord une <strong>unité de base</strong> à l'étape 1 pour saisir le stock.</p></div></div>
                      )}
                      <div className="pr-grid3">
                        {[
                          ["quantite_stock", "Stock actuel"],
                          ["quantite_minimale", "Stock minimum"],
                          ["quantite_maximale", "Stock maximum"],
                        ].map(([name, label]) => (
                          <div className="pr-field" key={name}>
                            <label className="pr-lbl">{label}</label>
                            <StockInputWithSelector
                              value={formData[name]}
                              onChange={handleInputChange}
                              name={name}
                              idProduit={createdProduitId || "new"}
                              unitesVente={unitesVente.filter((u) => !u.isDeleted)}
                              uniteBase={uniteSelectionneeForm}
                              disabled={saving || !formData.id_unite}
                              placeholder={!formData.id_unite ? "Choisir l'unité de base" : "0"}
                            />
                          </div>
                        ))}
                      </div>
                    </section>

                    <section className="pr-block">
                      <h3><MapPin size={15} /> Emplacement en magasin</h3>
                      <ChoixEmplacement
                        value={formData.id_emplacement_magasin}
                        disabled={saving}
                        peutAjouter={!(user?.type === "employe" && String(user?.role || "").toLowerCase() === "caissier")}
                        onChange={(id, noms) => setFormData((prev) => ({
                          ...prev, ...noms, id_emplacement_magasin: id || "", emplacement_change: true,
                        }))}
                      />
                      <p className="pr-hint-emp">Les listes se gèrent dans Catalogue &amp; Stock &gt; Emplacements.</p>
                    </section>
                  </>
                )}
              </div>

              {/* Aperçu étiquette */}
              <aside className="pr-sheet-side">
                <div className="pr-tagcard">
                  <div className="pr-tagcard-hole" />
                  <p className="pr-tagcard-meta">{fournisseurNom || "Fournisseur"}{categorieNom ? ` · ${categorieNom}` : ""}</p>
                  <h4>{formData.nom.trim() || "Nom du produit"}</h4>
                  <p className="pr-tagcard-sub">{[marqueNom, modeleNom].filter(Boolean).join(" — ") || "Marque — Modèle"}</p>
                  <div className="pr-tagcard-price">
                    <strong>{formatPrice(formData.prix_vente)}</strong>
                    <small>FCFA{uniteSelectionneeForm ? ` / ${uniteSelectionneeForm.nom}` : ""}</small>
                  </div>
                  {unitesActives.length > 0 && (
                    <ul className="pr-tagcard-units">
                      {unitesActives.map((u, i) => (
                        <li key={i}>
                          <span>{u.nom}{num(u.quantite_base) > 1 ? ` ×${num(u.quantite_base)}` : ""}{u.est_principal ? " (principale)" : ""}</span>
                          <b>{formatPrice(u.prix_vente)}</b>
                        </li>
                      ))}
                    </ul>
                  )}
                  {currentStep === 2 && (formData.emplacement || formData.rayon || formData.etagere) && (
                    <p className="pr-tagcard-loc"><MapPin size={13} /> {[formData.emplacement, formData.rayon, formData.etagere].filter(Boolean).join(" / ")}</p>
                  )}
                </div>
                <p className="pr-side-note">Aperçu de la fiche, mis à jour pendant la saisie.</p>
              </aside>
            </div>

            <footer className="pr-sheet-foot">
              {currentStep === 1 ? (
                <>
                  <button className="pr-btn pr-btn--ghost" onClick={() => setShowModal(false)} disabled={saving}>Annuler</button>
                  <button className="pr-btn pr-btn--signal" onClick={handleSaveAndNext} disabled={saving || !formData.id_fournisseur || !formData.nom.trim()}>
                    {saving ? (<><RefreshCw size={16} className="pr-spin" /> Enregistrement…</>) : (<><Save size={17} /> {editingProduit ? "Mettre à jour et continuer" : "Enregistrer et continuer"} <ChevronRight size={16} /></>)}
                  </button>
                </>
              ) : (
                <>
                  <button className="pr-btn pr-btn--ghost" onClick={handleSkipStock} disabled={saving}>Passer cette étape</button>
                  <button className="pr-btn pr-btn--signal" onClick={handleSaveStock} disabled={saving}>
                    {saving ? (<><RefreshCw size={16} className="pr-spin" /> Enregistrement…</>) : (<><Save size={17} /> Enregistrer le stock</>)}
                  </button>
                </>
              )}
            </footer>
          </div>
        </div>
      )}

      {/* ============================================================
          MODAL : FICHE DÉTAILLÉE
          ============================================================ */}
      {v && (
        <div className="pr-overlay" onClick={() => setProduitToView(null)} role="dialog" aria-modal="true" aria-label="Détails du produit">
          <div className="pr-detail" onClick={(e) => e.stopPropagation()}>
            <header className="pr-sheet-head">
              <div className="pr-sheet-title">
                <span className="pr-sheet-mark"><Package size={21} /></span>
                <div>
                  <h2>{v.nom}</h2>
                  <p>{v.modele_nom || v.description || "Aucune description"}</p>
                </div>
              </div>
              <div className="pr-detail-status">
                <StockTag produit={v} />
                <button className="pr-sheet-close" onClick={() => setProduitToView(null)} aria-label="Fermer"><X size={20} /></button>
              </div>
            </header>

            <div className="pr-detail-body">
              <div className="pr-prices">
                <div><span>Prix d'achat</span><strong>{formatPrice(v.prix_achat)} <small>FCFA</small></strong></div>
                <div><span>Prix de vente</span><strong>{formatPrice(v.prix_vente)} <small>FCFA</small></strong></div>
                <div className={marge < 0 ? "is-neg" : ""}>
                  <span>Marge unitaire</span>
                  <strong>{marge > 0 ? "+" : ""}{formatPrice(marge)} <small>FCFA{margePct !== null ? ` · ${margePct}%` : ""}</small></strong>
                </div>
              </div>

              <div className="pr-detail-cols">
                <section>
                  <h4><Box size={15} /> Stock</h4>
                  <div className="pr-detail-stock">
                    <StockSelector
                      idProduit={v.id_produit}
                      stockBase={v.quantite_stock}
                      unitesVente={v.unites_vente || []}
                      uniteBase={{ nom: v.unite_nom, symbole: v.unite_symbole }}
                      isLowStock={isLow(v)}
                      isRupture={v.statut === "rupture"}
                      variant="details"
                    />
                    <LevelBar produit={v} />
                  </div>
                  <dl>
                    <div><dt>Stock minimum</dt><dd>{num(v.quantite_minimale)}{symb}</dd></div>
                    <div><dt>Stock maximum</dt><dd>{num(v.quantite_maximale)}{symb}</dd></div>
                  </dl>
                </section>
                <section>
                  <h4><MapPin size={15} /> Emplacement</h4>
                  <div className="pr-loc">
                    <div><span>Emplacement</span><strong>{v.emplacement || "N/A"}</strong></div>
                    <div><span>Rayon</span><strong>{v.rayon || "N/A"}</strong></div>
                    <div><span>Étagère</span><strong>{v.etagere || "N/A"}</strong></div>
                  </div>
                </section>
              </div>

              <section>
                <h4><Tag size={15} /> Classification</h4>
                <dl className="pr-dl2">
                  <div><dt>Fournisseur</dt><dd>{v.fournisseur_nom || "N/A"}</dd></div>
                  <div><dt>Catégorie</dt><dd>{v.categorie_nom || "N/A"}</dd></div>
                  <div><dt>Marque</dt><dd>{v.marque_nom || "N/A"}</dd></div>
                  <div><dt>Modèle</dt><dd>{v.modele_nom || "N/A"}</dd></div>
                  <div><dt>Unité de base</dt><dd>{v.unite_nom || "N/A"}{v.unite_symbole && ` (${v.unite_symbole})`}</dd></div>
                  <div><dt>Créé le</dt><dd>{formatDate(v.date_creation)}</dd></div>
                </dl>
              </section>

              {Array.isArray(v.unites_vente) && v.unites_vente.filter((u) => u && u.nom).length > 0 && (
                <section>
                  <h4><Layers size={15} /> Unités de vente</h4>
                  <div className="pr-tablewrap pr-tablewrap--flat">
                    <table className="pr-table pr-table--compact">
                      <thead><tr><th>Unité</th><th className="pr-num">Contenu</th><th className="pr-num">Prix de vente</th></tr></thead>
                      <tbody>
                        {v.unites_vente.filter((u) => u && u.nom).map((u, i) => (
                          <tr key={u.id_unite_vente ?? i}>
                            <td><strong>{u.nom}</strong>{(u.est_principal === 1 || u.est_principal === true) && <span className="pr-main-flag">principale</span>}</td>
                            <td className="pr-num">{num(u.quantite_base) > 1 ? `${num(u.quantite_base)}${symb}` : "—"}</td>
                            <td className="pr-num pr-price">{u.prix_vente != null ? <>{formatPrice(u.prix_vente)} <small>FCFA</small></> : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}
            </div>

            <footer className="pr-sheet-foot">
              <button className="pr-btn pr-btn--ghost" onClick={() => setProduitToView(null)}>Fermer</button>
              {canManage && (
                <button className="pr-btn pr-btn--signal" onClick={() => { const p = v; setProduitToView(null); handleEdit(p); }}>
                  <Edit size={17} /> Modifier
                </button>
              )}
            </footer>
          </div>
        </div>
      )}

      {showImport && (
        <ImportProduits
          token={token}
          fournisseurs={fournisseurs}
          unites={unites}
          categories={categories}
          onClose={() => setShowImport(false)}
          onImported={() => {
            reload();
            chargerReferentiels();
          }}
        />
      )}

      {cibleCorbeille && (
        <ModalCorbeille token={token} cible={cibleCorbeille} onClose={() => setCibleCorbeille(null)} onDone={apresCorbeille} />
      )}
      {showCorbeille && (
        <PanneauCorbeille
          token={token}
          onClose={() => setShowCorbeille(false)}
          onRestaure={(r) => { showToast("success", r.message || "Produits remis"); reload(); }}
        />
      )}
    </div>
  );
};

export default Produits;
