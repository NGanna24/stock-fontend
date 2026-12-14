// pages/Ventes/Ventes.jsx
import React, {
  useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback,
} from "react";
import {
  Plus, Search, Eye, ChevronLeft, ChevronRight, Download, X, Check, RefreshCw,
  Grid, List, AlertTriangle, Trash2, Wallet, Loader, ChevronDown, CreditCard,
  Building, Coins, Printer, MoreVertical, Box, FileText, ShoppingBag,
  CheckCircle, User, XCircle, Lock, Clock, PauseCircle, MessageCircle,
} from "lucide-react";
import CommandeVenteService from "../../services/commandeVenteService";
import CaisseService from "../../services/caisseService";
import ProduitService from "../../services/produitService";
import UniteVenteService from "../../services/uniteVenteService";
import MagasinService from "../../services/magasinService";
import ClientService from "../../services/clientService";
import { PAYS_TELEPHONE, analyserTelephone, formaterTelephone, indicatifParDefaut } from "../../utils/telephone";
import { useUser } from "../../context/AuthContext";
import { useNavigate } from "react-router-dom";
import ConfirmModal from "../../components/ConfirmModal/ConfirmModal";
import FormatChoiceModal from '../../components/Facture/FormatChoiceModal';
import EnvoiWhatsApp from '../../components/Facture/EnvoiWhatsApp';
import {
  useHorsLigne, estHorsLigne, estErreurReseau, verifierConnexion, preparer as preparerHorsLigne,
  memoriserMagasin, magasinHorsLigne, rechercherProduits as rechercherProduitsHL,
  unitesVente as unitesVenteHL, stockRestant as stockRestantHL, creerVente as creerVenteHL,
  ajouterPaiement as ajouterPaiementHL,
} from '../../offline/horsLigne';
import { CATALOGUE_MODES, infoMode, libelleMode, useModesPaiement, useModeValide } from '../../config/modesPaiement';

import "./Ventes.css";
import { hasAccess, peutFaire, remiseMax } from '../../config/rolePermissions';

import { exporterExcel } from "../../utils/exportExcel";
import NomProduit from "../../components/NomProduit/NomProduit";
// ============================================================
// HELPERS
// ============================================================
const NBSP = "\u00A0";

const formatMontant = (value) => {
  if (value === undefined || value === null) return `0${NBSP}FCFA`;
  const num = typeof value === "string" ? parseFloat(value.replace(/,/g, "")) : value;
  if (isNaN(num)) return `0${NBSP}FCFA`;
  const formatted = Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${formatted}${NBSP}FCFA`;
};

const formatDateFR = (date) => {
  if (!date) return "-";
  try {
    const d = new Date(date);
    if (isNaN(d.getTime())) return "-";
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  } catch {
    return "-";
  }
};

const toNum = (v) => {
  if (v === "" || v === null || v === undefined) return NaN;
  return parseFloat(String(v).replace(",", "."));
};
const DECIMAL_RE = /^\d*[.,]?\d*$/;

// ============================================================
// HELPERS DE PAIEMENT
// ============================================================
const getMontantPaye = (commande) => {
  if (!commande) return 0;
  if (Array.isArray(commande.paiements) && commande.paiements.length > 0) {
    return commande.paiements.reduce(
      (sum, p) => sum + (parseFloat(p.montant) || 0),
      0
    );
  }
  return parseFloat(commande.total_paye) || 0;
};

const getResteAPayer = (commande) => {
  if (!commande) return 0;
  const total = parseFloat(commande.montant_total) || 0;
  const paye = getMontantPaye(commande);
  return Math.max(0, total - paye);
};

const isFacturePayee = (commande) => {
  if (!commande) return false;
  if (commande.statut_facture === "payee") return true;
  const montant = parseFloat(commande.montant_total) || 0;
  const paye = getMontantPaye(commande);
  return montant > 0 && paye >= montant;
};

const isFacturePartiellementPayee = (commande) => {
  if (!commande) return false;
  if (commande.statut_facture === "partiellement_payee") return true;
  const montant = parseFloat(commande.montant_total) || 0;
  const paye = getMontantPaye(commande);
  return montant > 0 && paye > 0 && paye < montant;
};

const PAIEMENT_LABELS = {
  en_attente: "Non payée",
  payee: "Soldée",
  partiellement_payee: "Partielle",
  en_retard: "En retard",
  annulee: "Annulée",
};

const paiementInfo = (c) => {
  if (!c.statut_facture && !c.numero_facture && !c.id_facture) return null;
  let key = c.statut_facture || "en_attente";
  if (isFacturePayee(c)) key = "payee";
  else if (key !== "annulee" && key !== "en_retard" && isFacturePartiellementPayee(c)) {
    key = "partiellement_payee";
  }
  const montant = parseFloat(c.montant_total) || 0;
  const paye = getMontantPaye(c);
  const ratio = key === "payee" ? 1 : montant > 0 ? Math.min(1, paye / montant) : 0;
  let label = PAIEMENT_LABELS[key] || PAIEMENT_LABELS.en_attente;
  if (key === "partiellement_payee" && ratio > 0) label = `${label}${NBSP}${Math.round(ratio * 100)}${NBSP}%`;
  return { key, label, ratio };
};

// ============================================================
// STATUTS DE COMMANDE
// ============================================================
const STATUTS = [
  { value: "en_attente", label: "En attente" },
  { value: "confirmee", label: "Confirmée" },
  { value: "en_preparation", label: "En préparation" },
  { value: "expediee", label: "Expédiée" },
  { value: "livree", label: "Livrée" },
  { value: "annulee", label: "Annulée" },
];

// Modes de paiement : ceux choisis par la boutique dans Paramètres (useModesPaiement)

// ============================================================
// VERROU DE SCROLL
// ============================================================
let lockDepth = 0;
const lockScroll = () => {
  if (lockDepth++ === 0) {
    const gap = window.innerWidth - document.documentElement.clientWidth;
    document.body.dataset.vtPad = document.body.style.paddingRight || "";
    document.body.style.overflow = "hidden";
    if (gap > 0) document.body.style.paddingRight = `${gap}px`;
  }
};
const unlockScroll = () => {
  lockDepth = Math.max(0, lockDepth - 1);
  if (lockDepth === 0) {
    document.body.style.overflow = "";
    document.body.style.paddingRight = document.body.dataset.vtPad || "";
    delete document.body.dataset.vtPad;
  }
};

// ============================================================
// MENU ANCRÉ
// ============================================================
const AnchoredMenu = ({
  open, anchorRef, onClose, width = 200, align = "left",
  matchWidth = false, keepFocus = false, estHeight = 240, className = "", children,
}) => {
  const menuRef = useRef(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [pos, setPos] = useState(null);

  useLayoutEffect(() => {
    if (!open) { setPos(null); return; }
    const a = anchorRef.current;
    if (!a) return;
    const r = a.getBoundingClientRect();
    const gap = 6;
    const pad = 8;
    const w = matchWidth ? r.width : width;
    const below = window.innerHeight - r.bottom - gap - pad;
    const above = r.top - gap - pad;
    const flip = below < estHeight && above > below;
    let left = align === "right" ? r.right - w : r.left;
    left = Math.min(Math.max(pad, left), Math.max(pad, window.innerWidth - w - pad));
    setPos(
      flip
        ? { left, width: w, bottom: window.innerHeight - r.top + gap, maxHeight: Math.max(120, above) }
        : { left, width: w, top: r.bottom + gap, maxHeight: Math.max(120, below) }
    );
  }, [open, anchorRef, width, align, matchWidth, estHeight]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => {
      const t = e.target;
      if (menuRef.current?.contains(t) || anchorRef.current?.contains(t)) return;
      closeRef.current();
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); closeRef.current(); }
    };
    const onScroll = (e) => {
      if (menuRef.current && menuRef.current.contains(e.target)) return;
      closeRef.current();
    };
    const onResize = () => closeRef.current();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open, anchorRef]);

  if (!open || !pos) return null;

  const style = { left: pos.left, width: pos.width, maxHeight: pos.maxHeight };
  if (pos.bottom !== undefined) style.bottom = pos.bottom; else style.top = pos.top;

  return (
    <div
      ref={menuRef}
      className={`vt-menu ${className}`}
      style={style}
      role="menu"
      onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
    >
      {children}
    </div>
  );
};

// ============================================================
// MODAL
// ============================================================
const Modal = ({ onClose, dismissable = true, size = "md", busy = false, labelledBy, children }) => {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const previous = document.activeElement;
    lockScroll();
    if (ref.current && !ref.current.contains(document.activeElement)) {
      ref.current.focus({ preventScroll: true });
    }
    return () => {
      unlockScroll();
      if (previous && typeof previous.focus === "function" && document.contains(previous)) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  useEffect(() => {
    if (!dismissable) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented) onCloseRef.current?.();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [dismissable]);

  return (
    <div
      className="vt-overlay"
      onMouseDown={(e) => {
        if (dismissable && e.target === e.currentTarget) onCloseRef.current?.();
      }}
    >
      <div
        ref={ref}
        className={`vt-modal vt-modal--${size}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-busy={busy || undefined}
        tabIndex={-1}
      >
        {busy && <div className="vt-busybar" />}
        {children}
      </div>
    </div>
  );
};

const ModalHead = ({ id, title, sub, onClose, disabled, children }) => (
  <div className="vt-modal-head">
    <div className="vt-modal-titles">
      <h2 id={id} className="vt-modal-title">{title}</h2>
      {sub && <p className="vt-modal-sub">{sub}</p>}
    </div>
    {children}
    <button
      type="button"
      className="vt-iconbtn"
      onClick={() => !disabled && onClose()}
      aria-label="Fermer"
    >
      <X size={18} />
    </button>
  </div>
);

// ============================================================
// PETITS COMPOSANTS
// ============================================================
const PaiementTag = ({ info }) =>
  info ? (
    <span className="vt-pay">
      <span className="vt-pay-label" data-p={info.key}>{info.label}</span>
      <span className="vt-meter" aria-hidden="true">
        <i data-p={info.key} style={{ width: `${Math.round(info.ratio * 100)}%` }} />
      </span>
    </span>
  ) : (
    <span className="vt-muted">-</span>
  );

const StatutMenu = ({ commande, onSelect, updatingStatut, canManage, peutRembourser, peutAnnuler = true }) => {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  const current = STATUTS.find((s) => s.value === commande.statut) || STATUTS[0];
  const locked = commande.statut === "livree" || commande.statut === "annulee";
  const updating = updatingStatut === commande.id_commande;

  if (!canManage || locked) {
    return (
      <span
        className="vt-status"
        data-s={current.value}
        title={locked ? "Statut verrouillé" : undefined}
      >
        <i className="vt-dot" />
        {current.label}
        {locked && (
          <svg className="vt-lock" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
        )}
      </span>
    );
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="vt-status vt-status--btn"
        data-s={current.value}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Changer le statut"
        onClick={() => !updating && setOpen((o) => !o)}
      >
        <i className="vt-dot" />
        <span>{current.label}</span>
        {updating ? <Loader size={12} className="vt-spin" /> : <ChevronDown size={12} className="vt-chev" />}
      </button>
      <AnchoredMenu open={open} anchorRef={btnRef} onClose={() => setOpen(false)} width={210} estHeight={260}>
        <div className="vt-menu-title">Changer le statut</div>
        {STATUTS.map((s) => {
          const isCurrent = s.value === commande.statut;
          // Annuler : action réglée par le propriétaire ; une vente encaissée demande en plus le droit de rembourser
          const reserve = s.value === "annulee" && (!peutAnnuler || (getMontantPaye(commande) > 0 && !peutRembourser));
          return (
            <button
              key={s.value}
              type="button"
              role="menuitem"
              className="vt-menu-item"
              data-s={s.value}
              disabled={isCurrent || reserve}
              title={reserve ? (peutAnnuler ? "Vente déjà encaissée : votre rôle ne permet pas de rembourser le client" : "Votre rôle ne permet pas d'annuler une vente") : undefined}
              onClick={() => {
                onSelect(commande.id_commande, s.value, commande);
                setOpen(false);
              }}
            >
              <i className="vt-dot" />
              <span>{s.label}</span>
              {reserve && <small className="vt-menu-hint">Non autorisé</small>}
              {isCurrent && <Check size={14} className="vt-menu-check" />}
            </button>
          );
        })}
      </AnchoredMenu>
    </>
  );
};

const RowMenu = ({ commande, canPrint, canDelete, onPrint, onWhatsApp, onDelete }) => {
  const [open, setOpen] = useState(false);
  const btnRef = useRef(null);
  if (!canPrint && !canDelete) return null;
  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="vt-iconbtn"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Autres actions pour ${commande.numero_commande}`}
        title="Autres actions"
        onClick={() => setOpen((o) => !o)}
      >
        <MoreVertical size={18} />
      </button>
      <AnchoredMenu open={open} anchorRef={btnRef} onClose={() => setOpen(false)} width={210} align="right" estHeight={150}>
        {canPrint && (
          <button type="button" role="menuitem" className="vt-menu-item" onClick={() => { setOpen(false); onPrint(commande); }}>
            <Printer size={15} /><span>Imprimer la facture</span>
          </button>
        )}
        {canPrint && onWhatsApp && (
          <button type="button" role="menuitem" className="vt-menu-item" onClick={() => { setOpen(false); onWhatsApp(commande); }}>
            <MessageCircle size={15} /><span>Envoyer sur WhatsApp</span>
          </button>
        )}
        {canDelete && (
          <button type="button" role="menuitem" className="vt-menu-item vt-menu-item--danger" onClick={() => { setOpen(false); onDelete(commande); }}>
            <Trash2 size={15} /><span>Supprimer</span>
          </button>
        )}
      </AnchoredMenu>
    </>
  );
};

// ============================================================
// COMPOSANT PRINCIPAL
// ============================================================
const Ventes = () => {
  const MODES_PAIEMENT = useModesPaiement();
  const { user, isAuthenticated } = useUser();
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  // ---------- Données ----------
  const [commandes, setCommandes] = useState([]);
  const [loading, setLoading] = useState(!!token);
  const [error, setError] = useState(null);
  const [magasin, setMagasin] = useState(null);
  // Indicatif du téléphone client : celui du pays du magasin, sauf si on en choisit un autre
  const [indicatifChoisi, setIndicatifChoisi] = useState(null);

  // ---------- Liste ----------
  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatut, setFilterStatut] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;
  const [viewMode, setViewMode] = useState("list");
  const searchRef = useRef(null);

  // ---------- Modals ----------
  const [showModal, setShowModal] = useState(false);
  const [showPaiementModal, setShowPaiementModal] = useState(false);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showFactureModal, setShowFactureModal] = useState(false);
  const [showFormatChoice, setShowFormatChoice] = useState(false);
  const [formatChoiceAction, setFormatChoiceAction] = useState(null);
  // Facture choisie dans le tableau (sinon : la facture de la vente en cours)
  const [factureAImprimer, setFactureAImprimer] = useState(null);
  const [selectedCommande, setSelectedCommande] = useState(null);
  const [commandeToDelete, setCommandeToDelete] = useState(null);
  const [commandeEnCours, setCommandeEnCours] = useState(null);
  const [factureGeneree, setFactureGeneree] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [updatingStatut, setUpdatingStatut] = useState(null);
  const [annulationAConfirmer, setAnnulationAConfirmer] = useState(null);

  // ---------- Mode hors ligne ----------
  const hl = useHorsLigne();

  // ---------- Caisse obligatoire avant de vendre (réglage du magasin, activé par défaut) ----------
  const [caisse, setCaisse] = useState({ obligatoire: false, ouverte: true, fond: "", aCloturer: false, jour: null });
  const [caisseModal, setCaisseModal] = useState(null); // null | { suite: 'nouvelle' | 'finaliser' }
  const [fondCaisse, setFondCaisse] = useState("");
  const [ouvertureCaisse, setOuvertureCaisse] = useState(false);
  const [erreurCaisse, setErreurCaisse] = useState(null);

  // ---------- Toast ----------
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const showToast = useCallback((message, type = "info") => {
    clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // ---------- Alerte générique ----------
  const [alertModal, setAlertModal] = useState({
    isOpen: false, title: "", message: "", details: null, type: "warning",
  });
  const showAlert = (title, message, type = "warning", details = null) =>
    setAlertModal({ isOpen: true, title, message, type, details });
  const closeAlert = () => setAlertModal((prev) => ({ ...prev, isOpen: false }));

  // ---------- Formulaire de vente ----------
  const [formData, setFormData] = useState({ nomclient: "", telephone: "", lignes: [] });
  // ---------- Ventes en attente (panier gardé sur le serveur, repris plus tard) ----------
  const [venteAttenteId, setVenteAttenteId] = useState(null); // vente reprise depuis l'attente
  const [ventesAttente, setVentesAttente] = useState([]);
  const [showAttente, setShowAttente] = useState(false);
  const [choixFermeture, setChoixFermeture] = useState(false);
  const [miseEnAttente, setMiseEnAttente] = useState(false);
  const [repriseEnCours, setRepriseEnCours] = useState(null);
  const [supprAttente, setSupprAttente] = useState(null);
  // Facture envoyée en image sur WhatsApp
  const [factureWhatsApp, setFactureWhatsApp] = useState(null);
  const indicatifTel = indicatifChoisi || indicatifParDefaut(magasin, user);
  const analyseTel = formData.telephone.trim() ? analyserTelephone(formData.telephone, indicatifTel) : null;
  const telFormate = analyseTel?.norme ? formaterTelephone(formData.telephone, indicatifTel) : formData.telephone.trim();
  // Fiche client choisie dans la recherche (dette, plafond de crédit)
  const [clientChoisi, setClientChoisi] = useState(null);
  const [produitSearch, setProduitSearch] = useState("");
  const [produitSearchResults, setProduitSearchResults] = useState([]);
  const [showProduitDropdown, setShowProduitDropdown] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const [selectedProduit, setSelectedProduit] = useState(null);
  const [isSearching, setIsSearching] = useState(false);
  const [quantite, setQuantite] = useState("");
  const [prixVente, setPrixVente] = useState("");
  const [adding, setAdding] = useState(false);
  const [unitesVente, setUnitesVente] = useState([]);
  const [selectedUnite, setSelectedUnite] = useState(null);
  const [loadingUnites, setLoadingUnites] = useState(false);

  // ---------- Autocomplete client ----------
  const [clientSearch, setClientSearch] = useState("");
  const [clientResults, setClientResults] = useState([]);
  const [showClientDropdown, setShowClientDropdown] = useState(false);
  const [isSearchingClient, setIsSearchingClient] = useState(false);
  const [activeClientIdx, setActiveClientIdx] = useState(0);

  const comboRef = useRef(null);
  const clientComboRef = useRef(null);
  const inputRef = useRef(null);
  const qteRef = useRef(null);
  const telRef = useRef(null);
  const searchDebounce = useRef(null);
  const searchReq = useRef(0);
  const unitReq = useRef(0);
  const clientSearchDebounce = useRef(null);
  const clientSearchReq = useRef(0);

  // ---------- Paiement ----------
  const [paiementData, setPaiementData] = useState({ mode_paiement: "especes", montant: "" });
  useModeValide(MODES_PAIEMENT, paiementData.mode_paiement, (v) => setPaiementData((p) => ({ ...p, mode_paiement: v })));

  const canManage = !!user && hasAccess(user.role, "commandes-clients");
  // Droits réglés par le propriétaire (Rôles et permissions)
  const peutAnnuler = !!user && peutFaire(user.role, "ventes.annuler");
  const peutModifierPrix = !!user && peutFaire(user.role, "ventes.modifier_prix");
  // Baisse de prix maximum du rôle (null = sans limite) ; le serveur la vérifie aussi
  const baisseMax = user ? remiseMax(user.role) : null;
  const peutRembourser = !!user && peutFaire(user.role, "ventes.rembourser");

  // ============================================================
  // HELPERS FORMAT
  // ============================================================
  const openFormatChoice = (action) => {
    setFormatChoiceAction(action);
    setShowFormatChoice(true);
  };

  const closeFormatChoice = () => {
    setShowFormatChoice(false);
    setFormatChoiceAction(null);
    setFactureAImprimer(null);
  };

  // ============================================================
  // EFFETS
  // ============================================================
  useEffect(() => {
    if (isAuthenticated && token) {
      loadCommandes();
      loadProduits();
      loadMagasin();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, token]);

  useEffect(() => { setCurrentPage(1); }, [searchTerm, filterStatut]);

  // Retour de la connexion, ou ventes hors ligne enregistrées : on rafraîchit la liste
  useEffect(() => {
    if (!hl.enLigne || !isAuthenticated || !token) return;
    loadCommandes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hl.enLigne]);
  useEffect(() => {
    const surSynchro = () => loadCommandes();
    window.addEventListener('miyo:ventes-synchronisees', surSynchro);
    return () => window.removeEventListener('miyo:ventes-synchronisees', surSynchro);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => () => {
    clearTimeout(toastTimer.current);
    clearTimeout(searchDebounce.current);
    clearTimeout(clientSearchDebounce.current);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (selectedProduit && !loadingUnites && selectedUnite) {
      qteRef.current?.focus();
    }
  }, [selectedProduit, loadingUnites, selectedUnite]);

  useEffect(() => {
    if (!showProduitDropdown) return;
    document.getElementById(`vt-opt-${activeIdx}`)?.scrollIntoView({ block: "nearest" });
  }, [activeIdx, showProduitDropdown]);

  useEffect(() => {
    if (!showClientDropdown) return;
    document.getElementById(`vt-client-opt-${activeClientIdx}`)?.scrollIntoView({ block: "nearest" });
  }, [activeClientIdx, showClientDropdown]);

  // ============================================================
  // CHARGEMENT
  // ============================================================
  const loadCommandes = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await CommandeVenteService.getAllCommandes(token);
      if (response.success) setCommandes(response.data || []);
      else setError(response.message || "Erreur lors du chargement des commandes");
    } catch (err) {
      console.error("LoadCommandes error:", err);
      setError(
        estErreurReseau(err)
          ? "Pas de connexion internet : la liste des ventes sera mise à jour au retour de la connexion. Vous pouvez quand même vendre."
          : err.message || "Erreur lors du chargement des commandes"
      );
    } finally {
      setLoading(false);
    }
  };

  const loadProduits = async () => {
    try {
      await ProduitService.getAllProduits(token);
    } catch (err) {
      console.error("LoadProduits error:", err);
    }
  };

  const loadMagasin = async () => {
    try {
      const res = await MagasinService.getMonMagasin(token);
      if (res.success) {
        setMagasin(res.magasin);
        // Prépare la vente sans internet : catalogue + fiche du magasin gardés sur l'appareil
        memoriserMagasin(res.magasin).catch(() => {});
        preparerHorsLigne().catch(() => {});
      }
    } catch (err) {
      console.error("LoadMagasin error:", err);
      const local = await magasinHorsLigne().catch(() => null);
      if (local) setMagasin(local);
    }
  };

  // ============================================================
  // AUTOCOMPLETE CLIENT
  // ============================================================
  const rechercherClients = (texte) => {
    setClientSearch(texte);
    setActiveClientIdx(0);

    clearTimeout(clientSearchDebounce.current);
    const rid = ++clientSearchReq.current;

    if (texte.trim().length < 2) {
      setClientResults([]);
      setShowClientDropdown(false);
      setIsSearchingClient(false);
      return;
    }

    setIsSearchingClient(true);
    setShowClientDropdown(true);

    clientSearchDebounce.current = setTimeout(async () => {
      try {
        const res = await ClientService.search(token, texte, 10);
        if (rid !== clientSearchReq.current) return;
        setClientResults(res.success ? (res.data || []) : []);
      } catch (err) {
        console.error("Recherche client:", err);
        if (rid === clientSearchReq.current) setClientResults([]);
      } finally {
        if (rid === clientSearchReq.current) setIsSearchingClient(false);
      }
    }, 300);
  };

  const selectClient = (client) => {
    setFormData((prev) => ({
      ...prev,
      nomclient: client.nom || "",
      telephone: client.telephone || "",
    }));
    setClientChoisi(client.id_client ? client : null);
    setClientSearch(client.nom);
    setShowClientDropdown(false);
    setClientResults([]);
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const onClientKeyDown = (e) => {
    const n = clientResults.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!showClientDropdown && n) { setShowClientDropdown(true); return; }
      if (n) setActiveClientIdx((i) => (i + 1) % n);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (n) setActiveClientIdx((i) => (i - 1 + n) % n);
    } else if (e.key === "Enter") {
      if (showClientDropdown && clientResults[activeClientIdx]) {
        e.preventDefault();
        selectClient(clientResults[activeClientIdx]);
      }
    } else if (e.key === "Escape") {
      setShowClientDropdown(false);
    }
  };

  // ============================================================
  // FORMULAIRE DE VENTE
  // ============================================================
  const resetComposer = () => {
    searchReq.current++;
    unitReq.current++;
    clearTimeout(searchDebounce.current);
    setSelectedProduit(null);
    setSelectedUnite(null);
    setUnitesVente([]);
    setProduitSearch("");
    setQuantite("");
    setPrixVente("");
    setProduitSearchResults([]);
    setShowProduitDropdown(false);
    setIsSearching(false);
    setActiveIdx(0);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Un autre numéro = un autre client : on détache la fiche choisie
    if (name === "telephone" && clientChoisi && value.replace(/\D/g, "") !== String(clientChoisi.telephone || "").replace(/\D/g, "")) {
      setClientChoisi(null);
    }
  };

  const rechercherProduits = (texte) => {
    setProduitSearch(texte);
    setSelectedProduit(null);
    setSelectedUnite(null);
    setUnitesVente([]);
    setActiveIdx(0);

    clearTimeout(searchDebounce.current);
    const rid = ++searchReq.current;

    if (texte.length < 2) {
      setProduitSearchResults([]);
      setShowProduitDropdown(false);
      setIsSearching(false);
      return;
    }

    setIsSearching(true);
    setShowProduitDropdown(true);

    searchDebounce.current = setTimeout(async () => {
      try {
        if (estHorsLigne()) {
          // Sans internet : recherche dans le catalogue gardé sur l'appareil
          const locaux = await rechercherProduitsHL(texte);
          if (rid === searchReq.current) setProduitSearchResults(locaux);
          return;
        }
        const response = await ProduitService.getProduitsByModele(token, texte);
        if (rid !== searchReq.current) return;
        if (response.success && response.data) {
          setProduitSearchResults(
            response.data.filter((p) => (parseFloat(p.quantite_stock) || 0) > 0)
          );
        } else {
          setProduitSearchResults([]);
        }
      } catch (err) {
        console.error("Recherche produit:", err);
        if (rid !== searchReq.current) return;
        if (estErreurReseau(err)) {
          verifierConnexion();
          setProduitSearchResults(await rechercherProduitsHL(texte).catch(() => []));
        } else {
          setProduitSearchResults([]);
        }
      } finally {
        if (rid === searchReq.current) setIsSearching(false);
      }
    }, 300);
  };

  const selectProduit = async (produit) => {
    const rid = ++unitReq.current;
    searchReq.current++;
    clearTimeout(searchDebounce.current);
    setIsSearching(false);
    setSelectedProduit(produit);
    setProduitSearch(produit.nom + (produit.modele_nom ? ` - ${produit.modele_nom}` : ""));
    setShowProduitDropdown(false);
    setSelectedUnite(null);
    setUnitesVente([]);
    setPrixVente("");
    setQuantite("");
    setLoadingUnites(true);

    const uniteBase = {
      id_unite_vente: null,
      nom: produit.unite_nom || produit.unite_symbole || "Unité",
      symbole: produit.unite_symbole || "",
      quantite_base: 1,
      prix_vente: produit.prix_vente || 0,
      prix_achat: produit.prix_achat || 0,
      est_principal: false,
      est_unite_base: true,
    };

    try {
      let perso;
      if (produit._horsLigne || estHorsLigne()) {
        perso = await unitesVenteHL(produit.id_produit);
      } else {
        try {
          const res = await UniteVenteService.getByProduit(token, produit.id_produit);
          perso = res.success && res.data ? res.data : [];
        } catch (e) {
          if (!estErreurReseau(e)) throw e;
          perso = await unitesVenteHL(produit.id_produit);
        }
      }
      if (rid !== unitReq.current) return;
      setUnitesVente([uniteBase, ...perso]);
      const principale = perso.find((u) => u.est_principal === 1 || u.est_principal === true);
      const defaut = principale || uniteBase;
      setSelectedUnite(defaut);
      setPrixVente(String(defaut.prix_vente || 0));
    } catch (err) {
      console.error("Erreur chargement unités:", err);
      if (rid !== unitReq.current) return;
      const fallback = { ...uniteBase, est_principal: true };
      setUnitesVente([fallback]);
      setSelectedUnite(fallback);
      setPrixVente(String(fallback.prix_vente || 0));
    } finally {
      if (rid === unitReq.current) setLoadingUnites(false);
    }
  };

  const handleUniteChange = (uniteId) => {
    const unite = unitesVente.find((u) => u.id_unite_vente === uniteId);
    if (unite) {
      setSelectedUnite(unite);
      setPrixVente(String(unite.prix_vente || 0));
    }
  };

  const calculerUnitesBase = () => {
    const q = toNum(quantite);
    if (!selectedUnite || isNaN(q)) return 0;
    return q * (parseFloat(selectedUnite.quantite_base) || 1);
  };

  const ajouterProduit = async () => {
    if (adding) return;

    if (!selectedProduit) {
      showAlert("Produit non sélectionné", "Veuillez sélectionner un produit avant de l'ajouter.");
      return;
    }
    if (!selectedUnite) {
      showAlert("Unité manquante", "Veuillez sélectionner une unité de vente.");
      return;
    }
    const qte = toNum(quantite);
    if (!(qte > 0)) {
      showAlert("Quantité invalide", "Veuillez saisir une quantité supérieure à 0.");
      return;
    }

    setAdding(true);
    try {
      let stockDisponible = parseFloat(selectedProduit.quantite_stock) || 0;
      if (estHorsLigne() || selectedProduit._horsLigne) {
        // Stock connu sur l'appareil, moins les ventes hors ligne pas encore envoyées
        stockDisponible = await stockRestantHL(selectedProduit.id_produit);
      } else {
        try {
          const fresh = await ProduitService.getProduitById(token, selectedProduit.id_produit);
          if (fresh.success && fresh.data) stockDisponible = parseFloat(fresh.data.quantite_stock) || 0;
        } catch {
          console.warn("Impossible de rafraîchir le stock");
        }
      }

      const qteBase = parseFloat(selectedUnite.quantite_base) || 1;
      const unitesNecessaires = qte * qteBase;
      // Nom de l'unité de base du produit (Pièce, Litre…), au pluriel si besoin
      const ub = (n) => {
        const nom = (selectedProduit.unite_nom || "unité").toLowerCase();
        return Math.abs(n) > 1 && !/[sxz]$/.test(nom) ? `${nom}s` : nom;
      };

      const dejaReserve = formData.lignes
        .filter((l) => l.id_produit === selectedProduit.id_produit)
        .reduce((sum, l) => sum + (parseFloat(l.quantite_totale_base) || 0), 0);
      const stockRestant = stockDisponible - dejaReserve;

      if (unitesNecessaires > stockRestant) {
        const maxConditionnements = Math.max(0, Math.floor(stockRestant / qteBase));
        showAlert(
          "Stock insuffisant",
          `Vous demandez ${quantite} ${selectedUnite.nom}(s) = ${unitesNecessaires} ${ub(unitesNecessaires)}.`,
          "danger",
          <>
            <div className="detail-section">
              <span className="detail-label">Stock disponible</span>
              <ul>
                <li>Stock total : <strong>{stockDisponible} {ub(stockDisponible)}</strong></li>
                <li>Déjà au panier : <strong>{dejaReserve} {ub(dejaReserve)}</strong></li>
                <li>Restant : <strong>{stockRestant} {ub(stockRestant)}</strong></li>
              </ul>
            </div>
            <div className="detail-section">
              <span className="detail-label">Maximum possible</span>
              <p><strong>{maxConditionnements} {selectedUnite.nom}(s)</strong></p>
            </div>
          </>
        );
        return;
      }

      // Sans le droit de modifier le prix : prix du catalogue (le serveur fait de même)
      const prix = (peutModifierPrix ? toNum(prixVente) : 0) || parseFloat(selectedUnite.prix_vente) || 0;
      if (prix <= 0) {
        showAlert("Prix non défini", "Le prix de vente de ce produit n'est pas renseigné. Veuillez saisir un prix.");
        return;
      }
      const prixCatalogueUnite = parseFloat(selectedUnite.prix_vente) || 0;
      if (baisseMax !== null && prixCatalogueUnite > 0) {
        const plancher = Math.ceil(prixCatalogueUnite * (1 - baisseMax / 100));
        if (prix < plancher - 0.5) {
          showAlert(
            "Prix trop bas",
            `Votre rôle permet de baisser le prix de ${baisseMax.toLocaleString("fr-FR")} % au maximum. Pour ce produit : au moins ${formatMontant(plancher)}.`
          );
          return;
        }
      }

      const nouvelle = {
        id_produit: selectedProduit.id_produit,
        produit_nom: selectedProduit.nom,
        modele_nom: selectedProduit.modele_nom || "",
        id_unite_vente: selectedUnite.id_unite_vente,
        nom_unite_vente: selectedUnite.nom,
        quantite_base: qteBase,
        quantite_totale_base: unitesNecessaires,
        quantite: qte,
        prix_vente: prix,
        unite: selectedUnite.nom,
        total: qte * prix,
      };

      setFormData((prev) => {
        const idx = prev.lignes.findIndex(
          (l) => l.id_produit === nouvelle.id_produit && l.id_unite_vente === nouvelle.id_unite_vente
        );
        if (idx !== -1) {
          return {
            ...prev,
            lignes: prev.lignes.map((l, i) =>
              i !== idx
                ? l
                : {
                    ...l,
                    quantite: l.quantite + qte,
                    quantite_totale_base: l.quantite_totale_base + unitesNecessaires,
                    total: (l.quantite + qte) * l.prix_vente,
                  }
            ),
          };
        }
        return { ...prev, lignes: [...prev.lignes, nouvelle] };
      });

      resetComposer();
      requestAnimationFrame(() => inputRef.current?.focus());
    } finally {
      setAdding(false);
    }
  };

  const removeLigne = (index) =>
    setFormData((prev) => ({ ...prev, lignes: prev.lignes.filter((_, i) => i !== index) }));

  const calculerTotal = () => formData.lignes.reduce((sum, l) => sum + (l.total || 0), 0);

  const onComboKeyDown = (e) => {
    const n = produitSearchResults.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (!showProduitDropdown && n) { setShowProduitDropdown(true); return; }
      if (n) setActiveIdx((i) => (i + 1) % n);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      if (n) setActiveIdx((i) => (i - 1 + n) % n);
    } else if (e.key === "Enter") {
      if (showProduitDropdown && produitSearchResults[activeIdx]) {
        e.preventDefault();
        selectProduit(produitSearchResults[activeIdx]);
      }
    }
  };

  const onAddKeyDown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); ajouterProduit(); }
  };

  // ============================================================
  // ACTIONS
  // ============================================================
  // ---------- Caisse : état, blocage et ouverture sur place ----------
  const chargerCaisse = useCallback(async () => {
    if (estHorsLigne()) return null;
    try {
      const r = await CaisseService.courante(token);
      const d = r?.data || {};
      const etat = {
        obligatoire: d.obligatoire !== false,
        ouverte: !!d.session,
        fond: d.derniere_cloture ? String(Math.round(Number(d.derniere_cloture.fond_initial) || 0)) : "",
        // Caisse d'un jour passé : à clôturer avant toute vente d'aujourd'hui
        aCloturer: !!d.session?.a_cloturer,
        jour: d.session?.jour_caisse || null,
      };
      setCaisse(etat);
      return etat;
    } catch {
      return null; // en cas d'erreur, le serveur refusera la vente s'il le faut
    }
  }, [token]);

  useEffect(() => { chargerCaisse(); }, [chargerCaisse]);

  const caisseBloque = ((caisse.obligatoire && !caisse.ouverte) || caisse.aCloturer) && !estHorsLigne();
  const jourCaisse = caisse.jour ? caisse.jour.split("-").reverse().slice(0, 2).join("/") : "d'hier";
  const allerClotureCaisse = () => navigate(`/${user?.slug}/caisse`);
  // Caisse d'hier encore ouverte : on la clôture d'abord (page Caisse)
  const exigerCaisseDuJour = (etat) => {
    if (!etat?.aCloturer || estHorsLigne()) return false;
    showToast(`Clôturez d'abord la caisse du ${etat.jour ? etat.jour.split("-").reverse().slice(0, 2).join("/") : "jour précédent"}.`, "warning");
    allerClotureCaisse();
    return true;
  };

  const demanderOuvertureCaisse = (suite = null, fond = caisse.fond) => {
    setFondCaisse(fond || "");
    setErreurCaisse(null);
    setCaisseModal({ suite });
  };

  const ouvrirCaisseEtContinuer = async () => {
    const montant = Number(String(fondCaisse).replace(/\s/g, "").replace(",", "."));
    if (!Number.isFinite(montant) || montant < 0) {
      setErreurCaisse("Saisissez le fond de caisse (0 si la caisse est vide).");
      return;
    }
    setOuvertureCaisse(true);
    setErreurCaisse(null);
    try {
      await CaisseService.ouvrir(token, montant, "Ouverte depuis la page Ventes");
      await chargerCaisse();
      const suite = caisseModal?.suite;
      setCaisseModal(null);
      showToast("Caisse ouverte", "success");
      if (suite === "nouvelle") ouvrirNouvelleVente();
      if (suite === "finaliser") handleFinaliserVente();
    } catch (err) {
      setErreurCaisse(err.status === 403
        ? "Vous n'avez pas le droit d'ouvrir la caisse : demandez à un responsable de l'ouvrir."
        : err.message || "Impossible d'ouvrir la caisse.");
    } finally {
      setOuvertureCaisse(false);
    }
  };

  // « Nouvelle vente » : on vérifie d'abord que la caisse est ouverte
  const handleAdd = async () => {
    const etat = await chargerCaisse() || caisse;
    if (exigerCaisseDuJour(etat)) return;
    if (etat && etat.obligatoire && !etat.ouverte && !estHorsLigne()) {
      demanderOuvertureCaisse("nouvelle", etat.fond);
      return;
    }
    ouvrirNouvelleVente();
  };

  const ouvrirNouvelleVente = () => {
    setFormData({ nomclient: "", telephone: "", lignes: [] });
    setVenteAttenteId(null);
    setChoixFermeture(false);
    setIndicatifChoisi(null);
    setClientChoisi(null);
    resetComposer();
    setClientSearch("");
    setClientResults([]);
    setShowClientDropdown(false);
    setActiveClientIdx(0);
    clearTimeout(clientSearchDebounce.current);
    clientSearchReq.current++;
    setCommandeEnCours(null);
    setFactureGeneree(null);
    setError(null);
    setShowModal(true);
  };

  // ============================================================
  // VENTES EN ATTENTE
  // ============================================================
  const chargerAttente = useCallback(async () => {
    if (!token || estHorsLigne()) return;
    try {
      const res = await CommandeVenteService.listeAttente(token);
      if (res.success) setVentesAttente(res.data || []);
    } catch (err) {
      console.error("Ventes en attente:", err);
    }
  }, [token]);

  useEffect(() => {
    if (canManage) chargerAttente();
  }, [canManage, chargerAttente]);

  // Fermer la fenêtre de vente : avec des produits au panier, on demande quoi faire
  const fermerVente = () => {
    if (saving) return;
    if (formData.lignes.length > 0) setChoixFermeture(true);
    else setShowModal(false);
  };

  const viderVente = () => {
    setFormData({ nomclient: "", telephone: "", lignes: [] });
    setVenteAttenteId(null);
    setClientChoisi(null);
    setClientSearch("");
    resetComposer();
  };

  const mettreEnAttente = async () => {
    if (formData.lignes.length === 0 || miseEnAttente) return;
    if (estHorsLigne()) {
      showToast("Hors connexion : impossible de mettre la vente en attente. Terminez-la ou réessayez une fois reconnecté.", "error");
      return;
    }
    setMiseEnAttente(true);
    try {
      const contenu = {
        nomclient: formData.nomclient,
        telephone: formData.telephone,
        lignes: formData.lignes,
        indicatif: indicatifChoisi || null,
        client: clientChoisi || null,
      };
      const res = await CommandeVenteService.enregistrerAttente(token, venteAttenteId, contenu);
      if (!res.success) throw new Error(res.message || "Impossible de mettre la vente en attente");
      setChoixFermeture(false);
      setShowModal(false);
      viderVente();
      showToast("Vente mise en attente. Reprenez-la avec le bouton « En attente ».", "success");
      chargerAttente();
    } catch (err) {
      showToast(err.message || "Impossible de mettre la vente en attente", "error");
    } finally {
      setMiseEnAttente(false);
    }
  };

  // Quitter sans garder : une vente reprise de l'attente est aussi retirée de la liste
  const abandonnerVente = async () => {
    const id = venteAttenteId;
    setChoixFermeture(false);
    setShowModal(false);
    viderVente();
    if (id) {
      try {
        await CommandeVenteService.supprimerAttente(token, id);
      } catch (err) {
        console.error("Suppression vente en attente:", err);
      }
      chargerAttente();
    }
  };

  // Vente finalisée : elle n'est plus en attente
  const terminerAttente = (id) => {
    if (!id) return;
    setVenteAttenteId(null);
    CommandeVenteService.supprimerAttente(token, id)
      .catch((err) => console.error("Suppression vente en attente:", err))
      .finally(chargerAttente);
  };

  const reprendreAttente = async (v) => {
    if (repriseEnCours) return;
    if (showModal && formData.lignes.length > 0) {
      showToast("Terminez ou mettez en attente la vente ouverte avant d'en reprendre une autre.", "warning");
      return;
    }
    const etat = await chargerCaisse() || caisse;
    if (exigerCaisseDuJour(etat)) { setShowAttente(false); return; }
    if (etat && etat.obligatoire && !etat.ouverte && !estHorsLigne()) {
      setShowAttente(false);
      demanderOuvertureCaisse(null, etat.fond);
      showToast("Ouvrez la caisse, puis reprenez la vente en attente.", "warning");
      return;
    }
    setRepriseEnCours(v.id_vente_attente);
    try {
      const res = await CommandeVenteService.detailAttente(token, v.id_vente_attente);
      const c = res?.data?.contenu;
      if (!res.success || !c || !Array.isArray(c.lignes)) throw new Error(res?.message || "Vente en attente illisible");
      ouvrirNouvelleVente();
      // Panier fait sur le téléphone : on complète les champs du logiciel (total, unité)
      const lignes = c.lignes.map((l) => {
        const quantite = Number(l.quantite) || 0;
        const prix = Number(l.prix_vente) || 0;
        const base = Number(l.quantite_base) || 1;
        return {
          ...l,
          quantite,
          prix_vente: prix,
          quantite_base: base,
          quantite_totale_base: Number(l.quantite_totale_base) || quantite * base,
          nom_unite_vente: l.nom_unite_vente || l.unite || "Unité",
          unite: l.unite || l.nom_unite_vente || "Unité",
          total: quantite * prix,
        };
      });
      setFormData({ nomclient: c.nomclient || "", telephone: c.telephone || "", lignes });
      setIndicatifChoisi(c.indicatif || null);
      setClientChoisi(c.client || null);
      setClientSearch(c.nomclient || "");
      setVenteAttenteId(v.id_vente_attente);
      setShowAttente(false);
    } catch (err) {
      showToast(err.message || "Impossible de reprendre cette vente", "error");
      chargerAttente();
    } finally {
      setRepriseEnCours(null);
    }
  };

  const supprimerAttente = async (v) => {
    try {
      await CommandeVenteService.supprimerAttente(token, v.id_vente_attente);
      setSupprAttente(null);
      showToast("Vente en attente supprimée", "success");
    } catch (err) {
      showToast(err.message || "Suppression impossible", "error");
    }
    chargerAttente();
  };

  const handleView = async (commande) => {
    setSelectedCommande(commande);
    setShowDetailModal(true);
    try {
      const res = await CommandeVenteService.getCommandeById(token, commande.id_commande);
      if (res.success && res.data) {
        setSelectedCommande((prev) =>
          prev && prev.id_commande === commande.id_commande ? { ...prev, ...res.data } : prev
        );
      }
    } catch (err) {
      console.warn("Détails complets indisponibles:", err);
    }
  };

  const handleChangeStatut = async (id, statut, commande = null) => {
    if (updatingStatut === id) return;
    // L'annulation remet le stock et rembourse ce qui a été payé : on confirme d'abord
    if (statut === "annulee" && commande) {
      setAnnulationAConfirmer(commande);
      return;
    }
    setUpdatingStatut(id);
    try {
      const response = await CommandeVenteService.updateStatut(token, id, statut);
      if (response.success) {
        await loadCommandes();
        const patch = (prev) =>
          prev && prev.id_commande === id ? { ...prev, ...(response.data || {}), statut } : prev;
        setSelectedCommande(patch);
        setCommandeEnCours(patch);
        const label = STATUTS.find((s) => s.value === statut)?.label || statut;
        showToast(statut === "annulee" ? response.message : `Statut modifié : ${label}`, "success");
      } else {
        showToast(response.message || "Erreur lors du changement", "error");
      }
    } catch (err) {
      console.error("Change statut error:", err);
      showToast(err.message || "Erreur lors du changement", "error");
    } finally {
      setUpdatingStatut(null);
    }
  };

  const confirmerAnnulation = async () => {
    const c = annulationAConfirmer;
    if (!c) return;
    await handleChangeStatut(c.id_commande, "annulee");
    setAnnulationAConfirmer(null);
  };

  const handleImprimerDepuisListe = async (commande, mode = "print") => {
    try {
      const res = await CommandeVenteService.getCommandeById(token, commande.id_commande);
      if (!res.success) {
        showToast("Impossible de charger la facture", "error");
        return;
      }
      // Comme après une vente : on demande Ticket ou Facture A4 (avec aperçu)
      const donnees = {
        ...res.data,
        lignes: mapLignesFacture(res.data.lignes),
        magasin: magasin || null,
        utilisateur_nom: res.data.utilisateur_nom || user?.fullname || "",
      };
      if (mode === "whatsapp") {
        setFactureWhatsApp(donnees);
        return;
      }
      setFactureAImprimer(donnees);
      setFormatChoiceAction("print");
      setShowFormatChoice(true);
    } catch (err) {
      console.error("Print error:", err);
      showToast(err.message || "Erreur lors de l'impression", "error");
    }
  };

  const mapLignesFacture = (lignes) =>
    (lignes || []).map((l) => ({ ...l, unite_symbole: l.unite_symbole || l.nom_unite_vente || "" }));

  /** Vente sans internet : gardée sur l'appareil avec un numéro provisoire, envoyée plus tard. */
  const finaliserHorsLigne = async () => {
    const vente = await creerVenteHL({
      nomclient: formData.nomclient.trim(),
      telephone: telFormate,
      indicatif: indicatifTel,
      mode_paiement: "especes",
      lignes: formData.lignes,
    });
    const aujourdHui = new Date().toISOString().split("T")[0];
    const magasinLocal = (await magasinHorsLigne().catch(() => null)) || (magasin ? { ...magasin, logo_url: null } : null);
    const facture = {
      id_facture: null,
      id_local: vente.id_local,
      hors_ligne: true,
      numero_facture: vente.numero_provisoire,
      numero_commande: vente.numero_provisoire,
      date_facture: aujourdHui,
      date_echeance: aujourdHui,
      nomclient: vente.nomclient || "Client",
      telephone: vente.telephone || "",
      montant_total: vente.montant_total,
      mode_paiement: "especes",
      statut: "en_attente",
      notes: "Vente faite hors ligne : numéro provisoire, le numéro définitif sera attribué à l'envoi.",
      lignes: mapLignesFacture(vente.lignes.map((l) => ({ ...l, montant_total: l.quantite * l.prix_vente }))),
      paiements: [],
      total_paye: 0,
      reste_a_payer: vente.montant_total,
      id_commande: null,
      magasin: magasinLocal,
      utilisateur_nom: user?.fullname || user?.nom || "",
    };
    setFactureGeneree(facture);
    setCommandeEnCours({
      id_local: vente.id_local,
      hors_ligne: true,
      numero_commande: vente.numero_provisoire,
      nomclient: vente.nomclient,
      telephone: vente.telephone,
      montant_total: vente.montant_total,
    });
    setShowModal(false);
    terminerAttente(venteAttenteId); // vendue : retirée des ventes en attente
    setShowFactureModal(true);
    showToast(`Vente ${vente.numero_provisoire} gardée sur l'appareil : elle sera envoyée au retour d'internet`, "info");
  };

  const handleFinaliserVente = async () => {
    if (!formData.nomclient.trim()) {
      showAlert("Client manquant", "Veuillez saisir le nom du client.");
      return;
    }

    if (!formData.telephone.trim()) {
      showAlert("Téléphone manquant", "Veuillez saisir le numéro de téléphone du client.");
      return;
    }
    if (analyseTel?.erreur) {
      showAlert("Numéro invalide", `${analyseTel.erreur}. Vérifiez le numéro ou choisissez le bon pays à côté du champ.`);
      telRef.current?.focus();
      return;
    }
    if (formData.lignes.length === 0) {
      showAlert("Panier vide", "Veuillez ajouter au moins un produit à la vente.");
      return;
    }

    setSaving(true);
    setError(null);

    if (estHorsLigne()) {
      try {
        await finaliserHorsLigne();
      } catch (err) {
        console.error("Vente hors ligne:", err);
        showAlert("Vente non enregistrée", err.message || "Impossible d'enregistrer la vente sur cet appareil.", "danger");
      } finally {
        setSaving(false);
      }
      return;
    }

    try {
      const data = {
        nomclient: formData.nomclient.trim(),
        telephone: telFormate,
        indicatif: indicatifTel,
        id_client: clientChoisi?.id_client || null,
        date_commande: new Date().toISOString().split("T")[0],
        notes: null,
        mode_paiement: "especes",
        date_echeance: null,
        lignes: formData.lignes.map((l) => ({
          id_produit: l.id_produit,
          id_unite_vente: l.id_unite_vente,
          nom_unite_vente: l.nom_unite_vente,
          quantite_base: l.quantite_base,
          quantite: l.quantite,
          quantite_totale_base: l.quantite_totale_base,
          prix_vente: l.prix_vente,
          remise: 0,
        })),
      };

      const commandeResponse = await CommandeVenteService.createCommande(token, data);
      if (!commandeResponse.success) {
        throw new Error(commandeResponse.message || "Erreur lors de la création");
      }
      const commande = commandeResponse.data;

      const completeRes = await CommandeVenteService.getCommandeById(token, commande.id_commande);
      if (!completeRes.success) throw new Error("Impossible de récupérer les détails");
      const c = completeRes.data;

      const facture = {
        id_facture: c.id_facture || Date.now(),
        numero_facture: c.numero_facture || `FV-${Date.now()}`,
        date_facture: c.date_facture || new Date().toISOString().split("T")[0],
        date_echeance:
          c.date_echeance ||
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
        nomclient: c.nomclient || "Client",
        telephone: c.telephone || "",
        montant_total: parseFloat(c.montant_total) || 0,
        mode_paiement: c.mode_paiement || "especes",
        statut: c.statut_facture || "en_attente",
        notes: c.notes || `Facture pour commande ${c.numero_commande}`,
        lignes: mapLignesFacture(c.lignes),
        paiements: c.paiements || [],
        total_paye: c.total_paye || 0,
        reste_a_payer: parseFloat(c.montant_total) - (c.total_paye || 0),
        numero_commande: c.numero_commande,
        id_commande: c.id_commande,
        magasin,
        utilisateur_nom: user?.fullname || user?.nom || "",
      };

      setFactureGeneree(facture);
      setCommandeEnCours(commande);
      setShowModal(false);
      terminerAttente(venteAttenteId); // vendue : retirée des ventes en attente
      setShowFactureModal(true);

      loadCommandes();
      loadProduits();
    } catch (err) {
      console.error("Finaliser error:", err);
      if (err.code === "CAISSE_A_CLOTURER") {
        // Le jour a changé pendant la vente : le panier reste ouvert, on clôture d'abord la caisse d'hier
        await chargerCaisse();
        showToast(err.message, "warning");
        return;
      }
      if (err.code === "CAISSE_FERMEE") {
        // Caisse fermée entre-temps : on garde le panier et on propose de l'ouvrir
        const etat = await chargerCaisse();
        demanderOuvertureCaisse("finaliser", etat?.fond);
        return;
      }
      if (estErreurReseau(err)) {
        // La connexion a coupé pendant l'envoi : la vente a peut-être été reçue.
        // On ne l'enregistre PAS hors ligne automatiquement (risque de doublon).
        verifierConnexion();
        showAlert(
          "Connexion perdue",
          "La connexion a coupé pendant l'enregistrement. Vérifiez dans la liste si la vente apparaît. Si elle n'y est pas, cliquez à nouveau sur « Générer la facture » : elle sera enregistrée sur cet appareil et envoyée au retour d'internet.",
          "warning"
        );
        return;
      }
      setError(err.message || "Erreur lors de la finalisation");
      showAlert("Erreur", err.message || "Erreur lors de la finalisation de la vente.", "danger");
    } finally {
      setSaving(false);
    }
  };

  // ============================================================
  // PAIEMENT
  // ============================================================
  const handlePayer = async () => {
    if (!commandeEnCours || !factureGeneree) {
      showAlert("Aucune facture", "Aucune facture à payer.");
      return;
    }

    const resteAPayer =
      factureGeneree.reste_a_payer !== undefined
        ? factureGeneree.reste_a_payer
        : factureGeneree.montant_total;

    if (resteAPayer <= 0) {
      showAlert("Facture déjà payée", "Cette facture est déjà totalement payée.", "success");
      setShowPaiementModal(false);
      return;
    }

    const montant = paiementData.montant ? toNum(paiementData.montant) : resteAPayer;
    if (!(montant > 0) || montant > resteAPayer + 0.001) {
      showAlert(
        "Montant invalide",
        `Le montant doit être supérieur à 0 et ne pas dépasser le reste à payer (${formatMontant(resteAPayer)}).`
      );
      return;
    }

    setSaving(true);
    setError(null);

    if (commandeEnCours.id_local) {
      // Vente hors ligne : le paiement est gardé avec la vente et envoyé avec elle
      try {
        const v = await ajouterPaiementHL(commandeEnCours.id_local, {
          montant,
          mode_paiement: paiementData.mode_paiement || "especes",
        });
        const paye = v.paiements.reduce((s, p) => s + p.montant, 0);
        const reste = Math.max(0, v.montant_total - paye);
        const statut = reste <= 0.001 ? "payee" : "partiellement_payee";
        setFactureGeneree((prev) => ({
          ...prev,
          statut,
          total_paye: paye,
          reste_a_payer: reste,
          paiements: v.paiements.map((p) => ({ montant: p.montant, mode_paiement: p.mode_paiement, date_paiement: p.date.split("T")[0] })),
        }));
        if (statut === "payee") {
          setShowPaiementModal(false);
          setCommandeEnCours(null);
          setPaiementData({ mode_paiement: "especes", montant: "" });
          setShowFactureModal(true);
          showToast("Vente payée et gardée sur l'appareil (envoi au retour d'internet)", "success");
        } else {
          setPaiementData((p) => ({ ...p, montant: "" }));
          showToast(`Paiement partiel gardé sur l'appareil. Reste : ${formatMontant(reste)}`, "success");
        }
      } catch (err) {
        showAlert("Paiement non enregistré", err.message || "Erreur lors du paiement", "danger");
      } finally {
        setSaving(false);
      }
      return;
    }

    try {
      const paiementResponse = await CommandeVenteService.addPaiement(
        token,
        commandeEnCours.id_commande,
        {
          id_facture: factureGeneree.id_facture,
          date_paiement: new Date().toISOString().split("T")[0],
          montant,
          mode_paiement: paiementData.mode_paiement || "especes",
          note: `Paiement pour facture ${factureGeneree.numero_facture}`,
          reference: null,
        }
      );
      if (!paiementResponse.success) {
        throw new Error(paiementResponse.message || "Erreur lors du paiement");
      }

      const completeRes = await CommandeVenteService.getCommandeById(token, commandeEnCours.id_commande);

      let nouveauTotalPaye = 0;
      let nouveauStatutFacture = "en_attente";
      let nouveauReste = 0;
      let donneesFraiches = null;

      if (completeRes.success) {
        donneesFraiches = completeRes.data;
        nouveauTotalPaye = parseFloat(donneesFraiches.total_paye) || 0;
        const nouveauMontantTotal = parseFloat(donneesFraiches.montant_total) || 0;
        nouveauStatutFacture = donneesFraiches.statut_facture || "en_attente";
        nouveauReste = Math.max(0, nouveauMontantTotal - nouveauTotalPaye);

        setFactureGeneree((prev) => ({
          ...prev,
          statut: nouveauStatutFacture,
          total_paye: nouveauTotalPaye,
          reste_a_payer: nouveauReste,
          paiements: donneesFraiches.paiements || [],
          lignes: mapLignesFacture(donneesFraiches.lignes),
          magasin,
        }));

        setSelectedCommande((prev) =>
          prev && prev.id_commande === donneesFraiches.id_commande
            ? {
                ...prev,
                ...donneesFraiches,
                total_paye: nouveauTotalPaye,
                statut_facture: nouveauStatutFacture,
                paiements: donneesFraiches.paiements || [],
              }
            : prev
        );

        setCommandeEnCours((prev) =>
          prev
            ? {
                ...prev,
                ...donneesFraiches,
                total_paye: nouveauTotalPaye,
                statut_facture: nouveauStatutFacture,
              }
            : prev
        );

        setCommandes((prev) =>
          prev.map((c) =>
            c.id_commande === donneesFraiches.id_commande
              ? {
                  ...c,
                  statut_facture: nouveauStatutFacture,
                  total_paye: nouveauTotalPaye,
                }
              : c
          )
        );
      }

      await loadCommandes();

      if (nouveauStatutFacture === "payee" || nouveauReste <= 0) {
        setShowPaiementModal(false);
        setCommandeEnCours(null);
        setPaiementData({ mode_paiement: "especes", montant: "" });
        setShowFactureModal(true);
        showToast("Facture totalement payée", "success");
      } else {
        setPaiementData((p) => ({ ...p, montant: "" }));
        showToast(`Paiement partiel enregistré. Reste : ${formatMontant(nouveauReste)}`, "success");
      }
    } catch (err) {
      console.error("Payer error:", err);
      setError(err.message || "Erreur lors du paiement");
      showToast(err.message || "Erreur lors du paiement", "error");
    } finally {
      setSaving(false);
    }
  };

  const preparerPaiement = async (commande) => {
    if (!commande?.id_commande) {
      showAlert("Commande invalide", "Impossible de préparer le paiement pour cette commande.", "danger");
      return;
    }
    try {
      const fullResponse = await CommandeVenteService.getCommandeById(token, commande.id_commande);
      if (!fullResponse.success) throw new Error("Commande non trouvée");
      const c = fullResponse.data;

      if (!c.id_facture) {
        showAlert("Facture manquante", "Aucune facture n'est associée à cette commande.");
        return;
      }

      const montantTotal = parseFloat(c.montant_total) || 0;
      const totalPaye = getMontantPaye(c);
      const reste = Math.max(0, montantTotal - totalPaye);

      if (reste <= 0) {
        showAlert("Facture déjà payée", "Cette facture est déjà totalement payée.", "success");
        return;
      }

      setCommandeEnCours(c);
      setFactureGeneree({
        id_facture: c.id_facture,
        numero_facture: c.numero_facture,
        date_facture: c.date_facture,
        date_echeance: c.date_echeance,
        nomclient: c.nomclient,
        telephone: c.telephone,
        montant_total: montantTotal,
        statut: c.statut_facture || "en_attente",
        lignes: mapLignesFacture(c.lignes),
        paiements: c.paiements || [],
        total_paye: totalPaye,
        reste_a_payer: reste,
        numero_commande: c.numero_commande,
        id_commande: c.id_commande,
        mode_paiement: c.mode_paiement || "especes",
        magasin,
      });

      setSelectedCommande((prev) =>
        prev && prev.id_commande === c.id_commande ? { ...prev, ...c } : prev
      );

      setPaiementData({ mode_paiement: "especes", montant: "" });
      setShowPaiementModal(true);
      setShowDetailModal(false);
    } catch (err) {
      console.error("preparerPaiement:", err);
      showAlert("Erreur", err.message || "Erreur lors de la préparation du paiement.", "danger");
    }
  };

  const confirmDelete = (commande) => {
    setCommandeToDelete(commande);
    setShowDeleteModal(true);
  };

  const handleDelete = async () => {
    if (!commandeToDelete) return;
    setDeleting(true);
    try {
      const response = await CommandeVenteService.deleteCommande(token, commandeToDelete.id_commande);
      if (response.success) {
        await loadCommandes();
        setShowDeleteModal(false);
        setCommandeToDelete(null);
        showToast("Commande supprimée", "success");
      } else {
        showToast(response.message || "Erreur suppression", "error");
      }
    } catch (err) {
      console.error("Delete error:", err);
      showToast(err.message || "Erreur suppression", "error");
    } finally {
      setDeleting(false);
    }
  };

  const handleExport = async () => {
    try {
      const response = await CommandeVenteService.exportCommandes(token);
      if (response.success && response.data) {
        const headers = ["N°", "Numéro", "Date", "Client", "Téléphone", "Facture", "Montant", "Statut", "Notes"];
        const rows = response.data.map((c, i) => [
          i + 1, c.numero, c.date, c.client || "-", c.telephone || "-",
          c.facture || "-", formatMontant(c.montant), c.statut, c.notes || "",
        ]);
        await exporterExcel({ titre: 'Ventes', fichier: `ventes_${new Date().toISOString().split("T")[0]}.csv`, entetes: headers, lignes: rows });
      }
    } catch (err) {
      console.error("Export error:", err);
      showAlert("Erreur d'exportation", "Une erreur est survenue lors de l'exportation des données.", "danger");
    }
  };

  // ============================================================
  // DONNÉES DÉRIVÉES
  // ============================================================
  const canPay = (c) =>
    canManage && c.statut !== "livree" && c.statut !== "annulee" && !isFacturePayee(c);

  const stats = useMemo(() => {
    const par = {};
    STATUTS.forEach((s) => { par[s.value] = 0; });
    let totalCA = 0;
    let aEncaisser = 0;
    commandes.forEach((c) => {
      if (par[c.statut] !== undefined) par[c.statut]++;
      if (c.statut !== "annulee") {
        const m = parseFloat(c.montant_total);
        if (!isNaN(m)) totalCA += m;
        if (!isFacturePayee(c)) aEncaisser++;
      }
    });
    return { total: commandes.length, par, totalCA, aEncaisser };
  }, [commandes]);

  const filteredCommandes = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return commandes.filter((c) => {
      const matchSearch =
        !q ||
        [c.numero_commande, c.nomclient, c.telephone, c.numero_facture, c.notes].some((f) =>
          f?.toLowerCase().includes(q)
        );
      const matchStatut = filterStatut ? c.statut === filterStatut : true;
      return matchSearch && matchStatut;
    });
  }, [commandes, searchTerm, filterStatut]);

  const totalPages = Math.max(1, Math.ceil(filteredCommandes.length / itemsPerPage));
  const page = Math.min(currentPage, totalPages);
  const startIdx = (page - 1) * itemsPerPage;
  const currentItems = filteredCommandes.slice(startIdx, startIdx + itemsPerPage);

  const composerReady = !!selectedProduit && !!selectedUnite && !loadingUnites;
  const manques = [];
  if (!formData.nomclient.trim()) manques.push("le nom du client");
  if (!formData.telephone.trim()) manques.push("le téléphone");
  else if (analyseTel?.erreur) manques.push("un numéro de téléphone valide");
  if (formData.lignes.length === 0) manques.push("au moins un produit");

  const factureReste = factureGeneree
    ? factureGeneree.reste_a_payer !== undefined
      ? parseFloat(factureGeneree.reste_a_payer)
      : parseFloat(factureGeneree.montant_total) || 0
    : 0;
  const factureEstPayee = factureGeneree ? factureGeneree.statut === "payee" || factureReste <= 0 : false;

  // ============================================================
  // RENDUS PARTIELS
  // ============================================================
  const renderActions = (commande) => (
    <div className="vt-actions">
      {canPay(commande) && (
        <button type="button" className="vt-btn vt-btn--sm vt-btn--cash" onClick={() => preparerPaiement(commande)}>
          <Wallet size={14} />
          {isFacturePartiellementPayee(commande) ? "Compléter" : "Encaisser"}
        </button>
      )}
      <button
        type="button"
        className="vt-iconbtn"
        onClick={() => handleView(commande)}
        aria-label={`Voir ${commande.numero_commande}`}
        title="Voir le détail"
      >
        <Eye size={17} />
      </button>
      <RowMenu
        commande={commande}
        canPrint={!!commande.id_facture}
        canDelete={canManage && peutAnnuler}
        onPrint={handleImprimerDepuisListe}
        onWhatsApp={(c) => handleImprimerDepuisListe(c, "whatsapp")}
        onDelete={confirmDelete}
      />
    </div>
  );

  const renderSkeleton = () =>
    Array.from({ length: itemsPerPage }).map((_, i) => (
      <tr key={`sk-${i}`} className="vt-skel-row" aria-hidden="true">
        {[60, 70, 50, 55, 65, 50, 60].map((w, j) => (
          <td key={j}><span className="vt-skel" style={{ width: `${w}%` }} /></td>
        ))}
      </tr>
    ));

  const renderEmpty = () => (
    <div className="vt-empty">
      <ShoppingBag size={30} />
      <p className="vt-empty-title">
        {commandes.length === 0 ? "Aucune vente enregistrée" : "Aucune commande ne correspond"}
      </p>
      <p className="vt-empty-text">
        {commandes.length === 0
          ? canManage ? "Créez la première vente pour la voir apparaître ici." : "Les ventes apparaîtront ici dès qu'elles seront créées."
          : "Modifiez la recherche ou le statut sélectionné."}
      </p>
      {commandes.length > 0 && (
        <button
          type="button"
          className="vt-btn vt-btn--sm"
          onClick={() => { setSearchTerm(""); setFilterStatut(""); }}
        >
          Effacer les filtres
        </button>
      )}
    </div>
  );

const renderListView = () => (
  <div className="vt-table-wrap" aria-busy={loading || undefined}>
    {loading && commandes.length > 0 && <div className="vt-busybar" />}
    <table className="vt-table vt-table--sans-num">
      <colgroup>
        <col style={{ width: "36px" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "17%" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "13%" }} />
        <col style={{ width: "13%" }} />
        <col style={{ width: "12%" }} />
        <col style={{ width: "17%" }} />
      </colgroup>
      <thead>
        <tr>
          <th className="vt-th-index">#</th>
          <th>Commande</th>
          <th>Client</th>
          <th>Facture</th>
          <th className="vt-th-right">Montant</th>
          <th>Statut</th>
          <th>Paiement</th>
          <th className="vt-th-right">Actions</th>
        </tr>
      </thead>
      <tbody>
        {loading && commandes.length === 0
          ? renderSkeleton()
          : currentItems.map((commande, index) => (
              <tr key={commande.id_commande}>
                {/* 🆕 Colonne numéro */}
                <td className="vt-td-index">{startIdx + index + 1}</td>

                {/* Commande */}
                <td>
                  <button
                    type="button"
                    className="vt-link vt-cell-main"
                    onClick={() => handleView(commande)}
                  >
                    {commande.numero_commande}
                  </button>
                  <div className="vt-cell-sub">
                    {formatDateFR(commande.date_commande)}
                  </div>
                </td>

                {/* Client */}
                <td>
                  <div className="vt-cell-main" title={commande.nomclient || ""}>
                    {commande.nomclient || "-"}
                  </div>
                  <div className="vt-cell-sub">
                    {commande.telephone || "-"}
                  </div>
                </td>

                {/* Facture */}
                <td>
                  <div className="vt-cell-main vt-cell-main--plain">
                    {commande.numero_facture || "-"}
                  </div>
                </td>

                {/* Montant */}
                <td className="vt-td-right">
                  <div className="vt-cell-main vt-num">
                    {formatMontant(commande.montant_total)}
                  </div>
                </td>

                {/* Statut */}
                <td>
                  <StatutMenu
                    commande={commande}
                    onSelect={handleChangeStatut}
                    updatingStatut={updatingStatut}
                    canManage={canManage}
                    peutRembourser={peutRembourser}
                    peutAnnuler={peutAnnuler}
                  />
                </td>

                {/* Paiement */}
                <td>
                  <PaiementTag info={paiementInfo(commande)} />
                </td>

                {/* Actions */}
                <td className="vt-td-right">
                  {renderActions(commande)}
                </td>
              </tr>
            ))}
      </tbody>
    </table>
    {!loading && currentItems.length === 0 && renderEmpty()}
  </div>
);

  const renderGridView = () => (
    <div className="vt-tickets" aria-busy={loading || undefined}>
      {loading && commandes.length > 0 && <div className="vt-busybar" />}
      {!loading && currentItems.length === 0 && renderEmpty()}
      {currentItems.map((commande) => (
        <article key={commande.id_commande} className="vt-ticket">
          <header className="vt-ticket-head">
            <button type="button" className="vt-link" onClick={() => handleView(commande)}>
              {commande.numero_commande}
            </button>
            <span className="vt-cell-sub">{formatDateFR(commande.date_commande)}</span>
          </header>
          <div className="vt-ticket-client">
            <User size={15} />
            <div>
              <div className="vt-cell-main">{commande.nomclient || "Client inconnu"}</div>
              <div className="vt-cell-sub">{commande.telephone || "-"}</div>
            </div>
          </div>
          <div className="vt-ticket-sep" />
          <div className="vt-ticket-amount vt-num">{formatMontant(commande.montant_total)}</div>
          <div className="vt-cell-sub">{commande.numero_facture ? `Facture ${commande.numero_facture}` : "Facture non générée"}</div>
          <div className="vt-ticket-tags">
            <StatutMenu
              commande={commande}
              onSelect={handleChangeStatut}
              updatingStatut={updatingStatut}
              canManage={canManage}
              peutRembourser={peutRembourser}
                    peutAnnuler={peutAnnuler}
            />
            <PaiementTag info={paiementInfo(commande)} />
          </div>
          <footer className="vt-ticket-foot">{renderActions(commande)}</footer>
        </article>
      ))}
    </div>
  );

  // ============================================================
  // RENDU
  // ============================================================
  return (
    <div className="ventes-container vt">
      {/* ---------- En-tête ---------- */}
      <header className="vt-head">
        <div>
          <h1 className="vt-title">Ventes</h1>
          <p className="vt-sub">
            {stats.total} commande{stats.total > 1 ? "s" : ""}, dont {stats.aEncaisser} à encaisser
          </p>
        </div>
        <div className="vt-head-actions">
          <button type="button" className="vt-btn" onClick={handleExport}>
            <Download size={16} /> Exporter
          </button>
          <button
            type="button"
            className="vt-btn vt-btn--icon"
            onClick={loadCommandes}
            disabled={loading}
            aria-label="Rafraîchir"
            title="Rafraîchir"
          >
            <RefreshCw size={16} className={loading ? "vt-spin" : ""} />
          </button>
          {canManage && (
            <button
              type="button"
              className="vt-btn"
              onClick={() => { chargerAttente(); setShowAttente(true); }}
              title="Ventes commencées et gardées pour plus tard"
            >
              <Clock size={16} /> En attente
              {ventesAttente.length > 0 && <span className="vt-attente-compte">{ventesAttente.length}</span>}
            </button>
          )}
          {canManage && (
            <button type="button" className="vt-btn vt-btn--primary" onClick={handleAdd}>
              <Plus size={16} /> Nouvelle vente
            </button>
          )}
        </div>
      </header>

      {/* ---------- Caisse fermée : ventes bloquées ---------- */}
      {caisseBloque && (caisse.aCloturer ? (
        <div className="vt-error vt-caisse-fermee" role="alert">
          <Lock size={16} />
          <span><strong>La caisse du {jourCaisse} n'est pas clôturée.</strong> Comptez le tiroir et clôturez-la, puis ouvrez la caisse d'aujourd'hui pour vendre.</span>
          <button type="button" className="vt-btn vt-btn--primary vt-btn--sm" onClick={allerClotureCaisse}>
            Clôturer la caisse
          </button>
        </div>
      ) : (
        <div className="vt-error vt-caisse-fermee" role="alert">
          <Lock size={16} />
          <span><strong>La caisse n'est pas ouverte.</strong> Ouvrez-la pour pouvoir enregistrer des ventes.</span>
          <button type="button" className="vt-btn vt-btn--primary vt-btn--sm" onClick={() => demanderOuvertureCaisse(null)}>
            Ouvrir la caisse
          </button>
        </div>
      ))}

      {/* ---------- Chiffre d'affaires ---------- */}
      <section className="vt-overview" aria-label="Synthèse des ventes">
        <div className="vt-ca">
          <span className="vt-label">Chiffre d'affaires</span>
          <strong className="vt-ca-value vt-num" title={formatMontant(stats.totalCA)}>
            {formatMontant(stats.totalCA)}
          </strong>
          <span className="vt-ca-note">Commandes annulées exclues</span>
        </div>

        <div className="vt-rail" role="group" aria-label="Filtrer par statut">
          <button
            type="button"
            className="vt-stage vt-stage--all"
            data-s="all"
            aria-pressed={filterStatut === ""}
            onClick={() => setFilterStatut("")}
          >
            <span className="vt-stage-count vt-num">{stats.total}</span>
            <span className="vt-stage-label">Toutes</span>
          </button>
          {STATUTS.map((s) => (
            <button
              key={s.value}
              type="button"
              className={`vt-stage ${s.value === "annulee" ? "vt-stage--apart" : ""}`}
              data-s={s.value}
              aria-pressed={filterStatut === s.value}
              onClick={() => setFilterStatut(filterStatut === s.value ? "" : s.value)}
            >
              <span className="vt-stage-count vt-num">{stats.par[s.value]}</span>
              <span className="vt-stage-label">{s.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ---------- Recherche ---------- */}
      <div className="vt-toolbar">
        <div className="vt-search">
          <input
            ref={searchRef}
            type="text"
            className="vt-input vt-search-input"
            placeholder="Numéro, client, téléphone, facture ou notes"
            aria-label="Rechercher une commande"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            spellCheck={false}
          />
          {searchTerm ? (
            <button type="button" className="vt-search-clear" onClick={() => setSearchTerm("")} aria-label="Effacer la recherche">
              <X size={14} />
            </button>
          ) : (
            <kbd className="vt-kbd">Ctrl K</kbd>
          )}
        </div>
        <span className="vt-count" aria-live="polite">
          {filteredCommandes.length} résultat{filteredCommandes.length > 1 ? "s" : ""}
        </span>
        <div className="vt-seg" role="group" aria-label="Mode d'affichage">
          <button type="button" aria-pressed={viewMode === "list"} onClick={() => setViewMode("list")} title="Liste" aria-label="Affichage en liste">
            <List size={16} />
          </button>
          <button type="button" aria-pressed={viewMode === "grid"} onClick={() => setViewMode("grid")} title="Tickets" aria-label="Affichage en tickets">
            <Grid size={16} />
          </button>
        </div>
      </div>

      {/* ---------- Erreur ---------- */}
      {error && !loading && !showModal && (
        <div className="vt-error" role="alert">
          <AlertTriangle size={16} />
          <span>{error}</span>
          <button type="button" className="vt-btn vt-btn--sm" onClick={loadCommandes}>Réessayer</button>
        </div>
      )}

      {/* ---------- Contenu ---------- */}
      {viewMode === "grid" ? renderGridView() : renderListView()}

      {/* ---------- Pagination ---------- */}
      <nav className="vt-pager" aria-label="Pagination">
        <span className="vt-pager-info">
          {filteredCommandes.length === 0
            ? "0 commande"
            : `${startIdx + 1} à ${Math.min(startIdx + itemsPerPage, filteredCommandes.length)} sur ${filteredCommandes.length}`}
        </span>
        <div className="vt-pager-ctrl">
          <button
            type="button"
            className="vt-iconbtn vt-iconbtn--boxed"
            onClick={() => setCurrentPage(Math.max(page - 1, 1))}
            disabled={page === 1}
            aria-label="Page précédente"
          >
            <ChevronLeft size={18} />
          </button>
          <span className="vt-pager-page">Page {page} sur {totalPages}</span>
          <button
            type="button"
            className="vt-iconbtn vt-iconbtn--boxed"
            onClick={() => setCurrentPage(Math.min(page + 1, totalPages))}
            disabled={page === totalPages}
            aria-label="Page suivante"
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </nav>

      {/* ============================================================
          MODAL : NOUVELLE VENTE
          ============================================================ */}
      {showModal && (
        <Modal
          size="sale"
          busy={saving}
          labelledBy="vt-sale-title"
          dismissable={!saving && !alertModal.isOpen && !choixFermeture && formData.lignes.length === 0}
          onClose={fermerVente}
        >
          <ModalHead
            id="vt-sale-title"
            title={venteAttenteId ? "Vente reprise" : "Nouvelle vente"}
            sub={venteAttenteId ? "Reprise depuis les ventes en attente" : "Le ticket se remplit à droite au fur et à mesure"}
            onClose={fermerVente}
            disabled={saving}
          />

          <div className="vt-sale">
            <div className="vt-sale-main">
              {error && (
                <div className="vt-error" role="alert">
                  <AlertTriangle size={16} /><span>{error}</span>
                </div>
              )}

              <section className="vt-section">
                <h3 className="vt-section-title">Client</h3>

                {/* 🔍 Autocomplete client basé sur l'historique des ventes */}
                <div className="vt-field vt-field--full" style={{ marginBottom: 12 }}>
                  <label htmlFor="vt-client-search">
                    Rechercher un client existant
                  </label>
                  <div className="vt-combo" ref={clientComboRef}>
                    <Search size={16} className="vt-combo-icon" />
                    <input
                      id="vt-client-search"
                      type="text"
                      className="vt-input vt-combo-input"
                      placeholder="Nom, téléphone ou n° client (CL-…)"
                      value={clientSearch}
                      onChange={(e) => rechercherClients(e.target.value)}
                      onFocus={() => {
                        if (clientSearch.trim().length >= 2) setShowClientDropdown(true);
                      }}
                      onKeyDown={onClientKeyDown}
                      readOnly={saving}
                      autoComplete="off"
                      spellCheck={false}
                    />
                    <span className="vt-combo-end">
                      {isSearchingClient
                        ? <Loader size={15} className="vt-spin" />
                        : <ChevronDown size={16} />}
                    </span>
                  </div>

                  <AnchoredMenu
                    open={showClientDropdown}
                    anchorRef={clientComboRef}
                    onClose={() => setShowClientDropdown(false)}
                    matchWidth
                    keepFocus
                    estHeight={280}
                    className="vt-menu--list"
                  >
                    {isSearchingClient && clientResults.length === 0 ? (
                      <div className="vt-menu-note">
                        <Loader size={15} className="vt-spin" /> Recherche en cours…
                      </div>
                    ) : clientResults.length === 0 ? (
                      <div className="vt-menu-note">
                        Aucun client trouvé — saisissez-le ci-dessous : sa fiche sera créée avec son numéro.
                      </div>
                    ) : (
                      clientResults.map((c, i) => (
                        <button
                          key={`${c.nom}-${c.telephone}-${i}`}
                          id={`vt-client-opt-${i}`}
                          type="button"
                          className={`vt-option ${i === activeClientIdx ? "is-active" : ""}`}
                          onMouseEnter={() => setActiveClientIdx(i)}
                          onClick={() => selectClient(c)}
                        >
                          <span className="vt-option-main">
                            <span className="vt-option-name">{c.nom}</span>
                            <span className="vt-option-sub">
                              {c.code_client ? `${c.code_client} · ` : ""}{c.nb_ventes ?? c.nb_commandes} vente{(c.nb_ventes ?? c.nb_commandes) > 1 ? "s" : ""}
                              {c.du > 0.009 && <span className={`vt-client-du ${c.depasse_plafond ? "is-ko" : ""}`}> · doit {formatMontant(c.du)}</span>}
                            </span>
                          </span>
                          <span className="vt-option-stock">{c.telephone || "—"}</span>
                        </button>
                      ))
                    )}
                  </AnchoredMenu>
                </div>

                {/* Champs classiques (toujours éditables pour les nouveaux clients) */}
                <div className="vt-grid-2">
                  <div className="vt-field">
                    <label htmlFor="vt-nom">Nom du client</label>
                    <input
                      id="vt-nom"
                      type="text"
                      name="nomclient"
                      className="vt-input"
                      value={formData.nomclient}
                      onChange={handleInputChange}
                      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); telRef.current?.focus(); } }}
                      placeholder="Koné Mondésir"
                      readOnly={saving}
                      autoComplete="off"
                      autoFocus
                    />
                  </div>
                  <div className="vt-field">
                    <label htmlFor="vt-tel">Téléphone</label>
                    <div className={`vt-tel ${analyseTel?.erreur ? "is-erreur" : ""}`}>
                      <select
                        className="vt-input vt-tel-pays"
                        aria-label="Pays du numéro"
                        title="Pays du numéro"
                        value={indicatifTel}
                        onChange={(e) => { setIndicatifChoisi(e.target.value); telRef.current?.focus(); }}
                        disabled={saving}
                      >
                        {PAYS_TELEPHONE.map((p) => <option key={p.code} value={p.indicatif}>{p.code} +{p.indicatif}</option>)}
                      </select>
                      <input
                        id="vt-tel"
                        ref={telRef}
                        type="tel"
                        inputMode="tel"
                        name="telephone"
                        className="vt-input"
                        value={formData.telephone}
                        onChange={handleInputChange}
                        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); inputRef.current?.focus(); } }}
                        placeholder={PAYS_TELEPHONE.find((p) => p.indicatif === indicatifTel)?.exemple || "07 07 08 09 10"}
                        readOnly={saving}
                        autoComplete="off"
                        aria-invalid={analyseTel?.erreur ? "true" : undefined}
                        aria-describedby="vt-tel-aide"
                      />
                    </div>
                    <small id="vt-tel-aide" className={`vt-tel-aide ${analyseTel?.erreur ? "is-erreur" : ""}`} aria-live="polite">
                      {!analyseTel ? "Le numéro est vérifié selon le pays choisi."
                        : analyseTel.erreur ? analyseTel.erreur
                        : `Sera enregistré : ${telFormate}`}
                    </small>
                  </div>
                </div>

                {clientChoisi && (() => {
                  const plafond = clientChoisi.plafond_credit;
                  const du = clientChoisi.du || 0;
                  const apres = du + calculerTotal();
                  const depasse = plafond != null && du > plafond + 0.009;
                  const depasseraSiCredit = plafond != null && !depasse && apres > plafond + 0.009;
                  return (
                    <p className={`vt-client-info ${depasse ? "is-ko" : depasseraSiCredit ? "is-warn" : ""}`}>
                      {depasse || depasseraSiCredit ? <AlertTriangle size={14} /> : <User size={14} />}
                      <span>
                        {depasse
                          ? `${clientChoisi.nom} doit déjà ${formatMontant(du)}, au-dessus de son plafond de crédit (${formatMontant(plafond)}). Encaissez cette vente plutôt que de la faire à crédit.`
                          : depasseraSiCredit
                            ? `Si cette vente n'est pas payée, ${clientChoisi.nom} devra ${formatMontant(apres)}, au-dessus de son plafond (${formatMontant(plafond)}).`
                            : du > 0.009
                              ? `Fiche client : doit déjà ${formatMontant(du)}${plafond != null ? ` (plafond ${formatMontant(plafond)})` : ""}.`
                              : `Fiche client : rien à payer${plafond != null ? ` · plafond ${formatMontant(plafond)}` : ""}.`}
                      </span>
                    </p>
                  );
                })()}
              </section>

              <section className="vt-section">
                <h3 className="vt-section-title">Produit</h3>

                <div className="vt-combo" ref={comboRef}>
                  <Search size={16} className="vt-combo-icon" />
                  <input
                    ref={inputRef}
                    type="text"
                    name="produit_search"
                    className="vt-input vt-combo-input"
                    role="combobox"
                    aria-expanded={showProduitDropdown}
                    aria-controls="vt-listbox"
                    aria-autocomplete="list"
                    placeholder="Rechercher par nom, modèle ou marque"
                    value={produitSearch}
                    onChange={(e) => rechercherProduits(e.target.value)}
                    onFocus={() => {
                      if (produitSearch.length >= 2 && !selectedProduit) setShowProduitDropdown(true);
                    }}
                    onKeyDown={onComboKeyDown}
                    readOnly={saving}
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <span className="vt-combo-end">
                    {isSearching ? <Loader size={15} className="vt-spin" /> : <ChevronDown size={16} />}
                  </span>
                </div>

                <AnchoredMenu
                  open={showProduitDropdown}
                  anchorRef={comboRef}
                  onClose={() => setShowProduitDropdown(false)}
                  matchWidth
                  keepFocus
                  estHeight={280}
                  className="vt-menu--list"
                >
                  <div id="vt-listbox" role="listbox">
                    {isSearching && produitSearchResults.length === 0 ? (
                      <div className="vt-menu-note"><Loader size={15} className="vt-spin" /> Recherche en cours</div>
                    ) : produitSearchResults.length === 0 ? (
                      <div className="vt-menu-note">Aucun produit en stock pour cette recherche</div>
                    ) : (
                      produitSearchResults.map((p, i) => (
                        <button
                          key={p.id_produit}
                          id={`vt-opt-${i}`}
                          type="button"
                          role="option"
                          aria-selected={i === activeIdx}
                          className={`vt-option ${i === activeIdx ? "is-active" : ""}`}
                          onMouseEnter={() => setActiveIdx(i)}
                          onClick={() => selectProduit(p)}
                        >
                          <span className="vt-option-main">
                            <span className="vt-option-name">{p.nom}</span>
                            {p.modele_nom && <span className="vt-option-sub">{p.modele_nom}</span>}
                          </span>
                          <span className="vt-option-stock">{p.quantite_stock} en stock</span>
                          <span className="vt-option-price vt-num">{formatMontant(p.prix_vente)}</span>
                        </button>
                      ))
                    )}
                  </div>
                </AnchoredMenu>

                <div className={`vt-picked ${selectedProduit ? "is-set" : ""}`}>
                  {selectedProduit ? (
                    <>
                      <Check size={16} />
                      <div className="vt-picked-name">
                        <strong>{selectedProduit.nom}</strong>
                        {selectedProduit.modele_nom && <span>{selectedProduit.modele_nom}</span>}
                      </div>
                      <span className="vt-picked-stock">{selectedProduit.quantite_stock} en stock</span>
                      <button
                        type="button"
                        className="vt-iconbtn vt-iconbtn--sm"
                        onClick={() => { resetComposer(); inputRef.current?.focus(); }}
                        aria-label="Changer de produit"
                        title="Changer de produit"
                      >
                        <X size={14} />
                      </button>
                    </>
                  ) : (
                    <span className="vt-muted">Aucun produit sélectionné</span>
                  )}
                </div>

                <div className="vt-units" role="radiogroup" aria-label="Unité de vente">
                  {!selectedProduit ? (
                    <p className="vt-units-note">Les unités de vente du produit apparaîtront ici.</p>
                  ) : loadingUnites ? (
                    <>
                      <span className="vt-unit vt-unit--skel" />
                      <span className="vt-unit vt-unit--skel" />
                    </>
                  ) : unitesVente.length === 0 ? (
                    <p className="vt-units-note vt-units-note--warn">
                      <AlertTriangle size={14} /> Aucune unité de vente disponible
                    </p>
                  ) : (
                    unitesVente.map((unite, idx) => (
                      <button
                        key={unite.id_unite_vente ?? `base-${idx}`}
                        type="button"
                        role="radio"
                        aria-checked={selectedUnite?.id_unite_vente === unite.id_unite_vente}
                        className={`vt-unit ${selectedUnite?.id_unite_vente === unite.id_unite_vente ? "is-active" : ""}`}
                        onClick={() => handleUniteChange(unite.id_unite_vente)}
                      >
                        <Box size={15} />
                        <span className="vt-unit-text">
                          <span className="vt-unit-name">
                            {unite.nom}
                            {unite.est_unite_base && <small>base</small>}
                          </span>
                          <span className="vt-unit-price vt-num">{formatMontant(unite.prix_vente)}</span>
                          {unite.quantite_base > 1 && (
                            <span className="vt-unit-base">{unite.quantite_base} unités de base</span>
                          )}
                        </span>
                      </button>
                    ))
                  )}
                </div>

                <div className="vt-add">
                  <div className="vt-field">
                    <label htmlFor="vt-qte">Quantité</label>
                    <input
                      id="vt-qte"
                      ref={qteRef}
                      type="text"
                      inputMode="decimal"
                      name="quantite_ajout"
                      className="vt-input vt-num"
                      placeholder="0"
                      value={quantite}
                      readOnly={!composerReady}
                      tabIndex={composerReady ? 0 : -1}
                      onChange={(e) => DECIMAL_RE.test(e.target.value) && setQuantite(e.target.value)}
                      onKeyDown={onAddKeyDown}
                      autoComplete="off"
                    />
                  </div>
                  <div className="vt-field">
                    <label htmlFor="vt-prix">Prix de vente{selectedUnite ? `, ${selectedUnite.nom}` : ""}</label>
                    <input
                      id="vt-prix"
                      type="text"
                      inputMode="decimal"
                      className="vt-input vt-num"
                      placeholder="Automatique"
                      value={prixVente}
                      readOnly={!composerReady || !peutModifierPrix}
                      tabIndex={composerReady && peutModifierPrix ? 0 : -1}
                      aria-describedby={!peutModifierPrix ? "vt-add-hint" : undefined}
                      title={!peutModifierPrix ? "Prix du catalogue : votre rôle ne permet pas de le modifier" : undefined}
                      onChange={(e) => DECIMAL_RE.test(e.target.value) && setPrixVente(e.target.value)}
                      onKeyDown={onAddKeyDown}
                      autoComplete="off"
                    />
                  </div>
                  <button
                    type="button"
                    className="vt-btn vt-btn--primary vt-add-btn"
                    onClick={ajouterProduit}
                    disabled={!composerReady || !quantite || adding}
                  >
                    {adding ? <Loader size={16} className="vt-spin" /> : <Plus size={16} />}
                    Ajouter
                  </button>
                </div>

                <p id="vt-add-hint" className="vt-add-hint" aria-live="polite">
                  {composerReady && quantite && !isNaN(toNum(quantite)) && !isNaN(toNum(prixVente))
                    ? `Sous-total ${formatMontant(toNum(quantite) * toNum(prixVente))}${
                        selectedUnite.quantite_base > 1 ? `, soit ${calculerUnitesBase()} ${(selectedProduit?.unite_nom || "unité").toLowerCase()}(s)` : ""
                      }${!peutModifierPrix ? " · prix du catalogue" : ""}`
                    : !peutModifierPrix
                      ? "Prix du catalogue appliqué : votre rôle ne permet pas de le modifier"
                      : baisseMax !== null && composerReady && parseFloat(selectedUnite?.prix_vente) > 0
                        ? `Baisse maximum ${baisseMax.toLocaleString("fr-FR")} % : au moins ${formatMontant(Math.ceil(parseFloat(selectedUnite.prix_vente) * (1 - baisseMax / 100)))}`
                        : "\u00A0"}
                </p>
              </section>
            </div>

            {/* ---------- Ticket ---------- */}
            <aside className="vt-receipt" aria-label="Ticket de la vente">
              <div className="vt-receipt-head">
                <span>TICKET DE VENTE</span>
                <span>{formData.lignes.length} ligne{formData.lignes.length > 1 ? "s" : ""}</span>
              </div>
              <dl className="vt-receipt-client">
                <div><dt>Client</dt><dd>{formData.nomclient || "-"}</dd></div>
                <div><dt>Tél.</dt><dd>{formData.telephone || "-"}</dd></div>
              </dl>

              <ul className="vt-receipt-lines">
                {formData.lignes.length === 0 ? (
                  <li className="vt-receipt-empty">Le ticket est vide.<br />Ajoutez un produit pour commencer.</li>
                ) : (
                  formData.lignes.map((l, i) => (
                    <li key={`${l.id_produit}-${l.id_unite_vente ?? "base"}`} className="vt-rl">
                      <div className="vt-rl-main">
                        <span className="vt-rl-name">
                          {l.produit_nom}{l.modele_nom ? ` ${l.modele_nom}` : ""}
                        </span>
                        <span className="vt-rl-meta">
                          {l.quantite} {l.nom_unite_vente}
                          {l.quantite_base > 1 ? ` (${l.quantite_base})` : ""} x {formatMontant(l.prix_vente)}
                        </span>
                      </div>
                      <span className="vt-rl-total">{formatMontant(l.total)}</span>
                      <button
                        type="button"
                        className="vt-rl-remove"
                        onClick={() => removeLigne(i)}
                        aria-label={`Retirer ${l.produit_nom}`}
                        title="Retirer"
                      >
                        <X size={14} />
                      </button>
                    </li>
                  ))
                )}
              </ul>

              <div className="vt-receipt-total">
                <span>TOTAL</span>
                <strong>{formatMontant(calculerTotal())}</strong>
              </div>
            </aside>
          </div>

          <div className="vt-modal-foot">
            <p className="vt-foot-hint" aria-live="polite">
              {manques.length > 0 ? `Il manque ${manques.join(", ")}.` : "La vente est prête à être facturée."}
            </p>
            <div className="vt-foot-actions">
              <button type="button" className="vt-btn" onClick={fermerVente} disabled={saving}>
                Annuler
              </button>
              <button
                type="button"
                className="vt-btn"
                onClick={mettreEnAttente}
                disabled={saving || miseEnAttente || formData.lignes.length === 0}
                title="Garder ce panier pour terminer la vente plus tard"
              >
                {miseEnAttente ? <Loader size={16} className="vt-spin" /> : <PauseCircle size={16} />}
                Mettre en attente
              </button>
              <button
                type="button"
                className="vt-btn vt-btn--primary"
                onClick={handleFinaliserVente}
                disabled={saving || manques.length > 0}
              >
                {saving ? <Loader size={16} className="vt-spin" /> : <Check size={16} />}
                {saving ? "Enregistrement" : "Générer la facture"}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {/* ============================================================
          QUITTER UNE VENTE COMMENCÉE
          ============================================================ */}
      {showModal && choixFermeture && (
        <Modal size="md" labelledBy="vt-quitter-title" busy={miseEnAttente} onClose={() => !miseEnAttente && setChoixFermeture(false)}>
          <ModalHead
            id="vt-quitter-title"
            title="Quitter cette vente ?"
            sub={`Le panier contient ${formData.lignes.length} produit${formData.lignes.length > 1 ? "s" : ""} (${formatMontant(calculerTotal())}).`}
            onClose={() => setChoixFermeture(false)}
            disabled={miseEnAttente}
          />
          <div className="vt-modal-body">
            <p className="vt-attente-aide">
              Mettez-la en attente pour la terminer plus tard : rien n'est vendu ni retiré du stock avant la facture.
            </p>
          </div>
          <div className="vt-modal-foot vt-modal-foot--end">
            <button type="button" className="vt-btn" onClick={() => setChoixFermeture(false)} disabled={miseEnAttente}>
              Continuer la vente
            </button>
            <button type="button" className="vt-btn vt-btn--danger" onClick={abandonnerVente} disabled={miseEnAttente}>
              <Trash2 size={16} /> Supprimer la vente
            </button>
            <button type="button" className="vt-btn vt-btn--primary" onClick={mettreEnAttente} disabled={miseEnAttente}>
              {miseEnAttente ? <Loader size={16} className="vt-spin" /> : <PauseCircle size={16} />}
              Mettre en attente
            </button>
          </div>
        </Modal>
      )}

      {/* ============================================================
          VENTES EN ATTENTE
          ============================================================ */}
      {showAttente && (
        <Modal size="md" labelledBy="vt-attente-title" onClose={() => { setShowAttente(false); setSupprAttente(null); }}>
          <ModalHead
            id="vt-attente-title"
            title="Ventes en attente"
            sub="Ventes commencées et gardées pour plus tard, sur tous les postes de la boutique"
            onClose={() => { setShowAttente(false); setSupprAttente(null); }}
          />
          <div className="vt-modal-body">
            {ventesAttente.length === 0 ? (
              <div className="vt-attente-vide">
                <Clock size={22} />
                <p>Aucune vente en attente.</p>
                <small>Dans une vente, « Mettre en attente » garde le panier pour plus tard.</small>
              </div>
            ) : (
              <ol className="vt-attente-liste">
                {ventesAttente.map((v, i) => (
                  <li key={v.id_vente_attente} className="vt-attente-ligne">
                    <span className="vt-attente-num">{i + 1}</span>
                    <div className="vt-attente-info">
                      <strong>{v.nomclient || "Client non saisi"}</strong>
                      <small>
                        {v.nb_lignes} produit{v.nb_lignes > 1 ? "s" : ""} · {formatMontant(v.montant)}
                        {v.auteur ? ` · par ${v.auteur}` : ""}
                        {v.date_maj ? ` · ${new Date(v.date_maj).toLocaleString("fr-FR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" })}` : ""}
                      </small>
                    </div>
                    {supprAttente === v.id_vente_attente ? (
                      <div className="vt-attente-actions">
                        <span className="vt-attente-confirm">Supprimer ?</span>
                        <button type="button" className="vt-btn vt-btn--sm" onClick={() => setSupprAttente(null)}>Non</button>
                        <button type="button" className="vt-btn vt-btn--sm vt-btn--danger" onClick={() => supprimerAttente(v)}>Oui</button>
                      </div>
                    ) : (
                      <div className="vt-attente-actions">
                        <button
                          type="button"
                          className="vt-iconbtn"
                          onClick={() => setSupprAttente(v.id_vente_attente)}
                          aria-label={`Supprimer la vente en attente de ${v.nomclient || "client"}`}
                          title="Supprimer"
                        >
                          <Trash2 size={16} />
                        </button>
                        <button
                          type="button"
                          className="vt-btn vt-btn--sm vt-btn--primary"
                          onClick={() => reprendreAttente(v)}
                          disabled={!!repriseEnCours}
                        >
                          {repriseEnCours === v.id_vente_attente ? <Loader size={14} className="vt-spin" /> : null}
                          Reprendre
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </div>
        </Modal>
      )}

      {/* ============================================================
          MODAL : PAIEMENT
          ============================================================ */}
      {caisseModal && (
        <Modal
          size="sm"
          busy={ouvertureCaisse}
          labelledBy="vt-caisse-title"
          dismissable={!ouvertureCaisse}
          onClose={() => setCaisseModal(null)}
        >
          <ModalHead
            id="vt-caisse-title"
            title="Ouvrez la caisse pour vendre"
            sub="Le magasin demande une caisse ouverte avant chaque vente"
            onClose={() => setCaisseModal(null)}
            disabled={ouvertureCaisse}
          />
          <div className="vt-modal-body">
            {erreurCaisse && (
              <div className="vt-error" role="alert">
                <AlertTriangle size={16} /><span>{erreurCaisse}</span>
              </div>
            )}
            <p className="vt-caisse-texte">
              La caisse du jour n'est pas encore ouverte. Comptez l'argent présent dans la caisse et saisissez-le :
              {caisseModal.suite === "finaliser" ? " la vente sera enregistrée juste après." : " vous pourrez ensuite vendre."}
            </p>
            <div className="vt-field vt-field--spaced">
              <label htmlFor="vt-fond-caisse">Fond de caisse (FCFA)</label>
              <input
                id="vt-fond-caisse"
                className="vt-input vt-num"
                inputMode="numeric"
                autoFocus
                value={fondCaisse}
                onChange={(e) => setFondCaisse(e.target.value.replace(/[^\d\s]/g, ""))}
                onKeyDown={(e) => e.key === "Enter" && !ouvertureCaisse && ouvrirCaisseEtContinuer()}
                placeholder="0"
              />
              <small className="vt-hint">L'argent déjà dans la caisse avant la première vente du jour.</small>
            </div>
          </div>
          <div className="vt-modal-foot vt-modal-foot--end">
            <button type="button" className="vt-btn" onClick={() => setCaisseModal(null)} disabled={ouvertureCaisse}>Plus tard</button>
            <button type="button" className="vt-btn vt-btn--primary" onClick={ouvrirCaisseEtContinuer} disabled={ouvertureCaisse}>
              {ouvertureCaisse ? <Loader size={16} className="vt-spin" /> : <Lock size={16} />}
              {caisseModal.suite === "finaliser" ? "Ouvrir la caisse et enregistrer" : "Ouvrir la caisse"}
            </button>
          </div>
        </Modal>
      )}

      {showPaiementModal && commandeEnCours && factureGeneree && (
        <Modal
          size="sm"
          busy={saving}
          labelledBy="vt-pay-title"
          dismissable={!saving && !alertModal.isOpen}
          onClose={() => setShowPaiementModal(false)}
        >
          <ModalHead
            id="vt-pay-title"
            title="Encaisser la facture"
            sub={`Facture ${factureGeneree.numero_facture}, commande ${commandeEnCours.numero_commande}`}
            onClose={() => setShowPaiementModal(false)}
            disabled={saving}
          />
          <div className="vt-modal-body">
            {error && (
              <div className="vt-error" role="alert">
                <AlertTriangle size={16} /><span>{error}</span>
              </div>
            )}

            <div className="vt-due">
              <span className="vt-due-client"><User size={15} /> {commandeEnCours.nomclient || "Client"}</span>
              <span className="vt-due-label">Reste à payer</span>
              <strong className="vt-due-amount vt-num">{formatMontant(factureReste)}</strong>
              <dl className="vt-due-detail">
                <div><dt>Total facture</dt><dd className="vt-num">{formatMontant(factureGeneree.montant_total)}</dd></div>
                <div><dt>Déjà payé</dt><dd className="vt-num">{formatMontant(getMontantPaye(factureGeneree))}</dd></div>
              </dl>
            </div>

            <div className="vt-field vt-field--spaced">
              <label htmlFor="vt-montant">Montant encaissé</label>
              <div className="vt-inline">
                <input
                  id="vt-montant"
                  type="text"
                  inputMode="decimal"
                  className="vt-input vt-num"
                  placeholder={String(Math.round(factureReste))}
                  value={paiementData.montant}
                  onChange={(e) =>
                    DECIMAL_RE.test(e.target.value) &&
                    setPaiementData((p) => ({ ...p, montant: e.target.value }))
                  }
                  readOnly={saving}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="vt-btn"
                  onClick={() => setPaiementData((p) => ({ ...p, montant: "" }))}
                  disabled={saving || !paiementData.montant}
                >
                  Tout le solde
                </button>
              </div>
              <small className="vt-hint">Laissez vide pour encaisser la totalité du reste à payer.</small>
            </div>

            <div className="vt-field">
              <span className="vt-field-label" id="vt-mode-label">Mode de paiement</span>
              <div className="vt-modes" role="radiogroup" aria-labelledby="vt-mode-label">
                {MODES_PAIEMENT.map(({ value, label, Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={paiementData.mode_paiement === value}
                    className={`vt-mode ${paiementData.mode_paiement === value ? "is-active" : ""}`}
                    onClick={() => setPaiementData((p) => ({ ...p, mode_paiement: value }))}
                  >
                    <Icon size={20} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="vt-modal-foot vt-modal-foot--end">
            <button
              type="button"
              className="vt-btn"
              onClick={() => { setShowPaiementModal(false); setCommandeEnCours(null); }}
              disabled={saving}
            >
              Annuler
            </button>
            <button type="button" className="vt-btn vt-btn--cash vt-btn--lg" onClick={handlePayer} disabled={saving}>
              {saving ? <Loader size={16} className="vt-spin" /> : <Wallet size={16} />}
              {saving
                ? "Paiement en cours"
                : `Encaisser ${formatMontant(paiementData.montant ? toNum(paiementData.montant) || 0 : factureReste)}`}
            </button>
          </div>
        </Modal>
      )}

      {/* ============================================================
          MODAL : FACTURE
          ============================================================ */}
      {showFactureModal && factureGeneree && (
        <Modal
          size="lg"
          labelledBy="vt-fac-title"
          dismissable={!alertModal.isOpen}
          onClose={() => setShowFactureModal(false)}
        >
          <ModalHead
            id="vt-fac-title"
            title={`Facture ${factureGeneree.numero_facture}`}
            sub={`Commande ${factureGeneree.numero_commande}`}
            onClose={() => setShowFactureModal(false)}
          >
            <PaiementTag
              info={{
                key: factureEstPayee ? "payee" : factureGeneree.statut === "partiellement_payee" ? "partiellement_payee" : "en_attente",
                label: factureEstPayee ? "Soldée" : factureGeneree.statut === "partiellement_payee" ? "Partielle" : "Non payée",
                ratio: factureEstPayee
                  ? 1
                  : factureGeneree.montant_total > 0
                  ? Math.min(1, getMontantPaye(factureGeneree) / factureGeneree.montant_total)
                  : 0,
              }}
            />
          </ModalHead>

          <div className="vt-modal-body">
            <dl className="vt-facts">
              <div><dt>Client</dt><dd>{factureGeneree.nomclient}</dd></div>
              <div><dt>Téléphone</dt><dd>{factureGeneree.telephone || "-"}</dd></div>
              <div><dt>Date</dt><dd>{formatDateFR(factureGeneree.date_facture)}</dd></div>
              <div><dt>Échéance</dt><dd>{formatDateFR(factureGeneree.date_echeance)}</dd></div>
            </dl>

            <div className="vt-doc-scroll">
              <table className="vt-doc">
                <thead>
                  <tr>
                    <th>Produit</th>
                    <th>Unité</th>
                    <th className="vt-th-right">Qté</th>
                    <th className="vt-th-right">Prix unitaire</th>
                    <th className="vt-th-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {factureGeneree.lignes?.map((ligne, index) => (
                    <tr key={index}>
                      <td><NomProduit nom={ligne.produit_nom} modele={ligne.modele_nom} /></td>
                      <td>
                        {ligne.nom_unite_vente || ligne.unite_nom || "Unité"}
                        {ligne.quantite_base > 1 && ` (${ligne.quantite_base})`}
                      </td>
                      <td className="vt-td-right vt-num">{ligne.quantite}</td>
                      <td className="vt-td-right vt-num">{formatMontant(ligne.prix_vente)}</td>
                      <td className="vt-td-right vt-num">{formatMontant(ligne.montant_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="vt-sums">
              <div><span>Total</span><strong className="vt-num">{formatMontant(factureGeneree.montant_total)}</strong></div>
              {getMontantPaye(factureGeneree) > 0 && (
                <div><span>Déjà payé</span><span className="vt-num">{formatMontant(getMontantPaye(factureGeneree))}</span></div>
              )}
              <div className="vt-sums-due">
                <span>Reste à payer</span>
                <strong className="vt-num">{formatMontant(Math.max(0, factureReste))}</strong>
              </div>
            </div>

            <div className="vt-facture-actions">
              {factureEstPayee ? (
                <div className="vt-paid-banner">
                  <CheckCircle size={18} />
                  <span>Cette facture est entièrement payée</span>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    className="vt-btn vt-btn--cash"
                    onClick={() => {
                      setShowFactureModal(false);
                      setPaiementData({ mode_paiement: "especes", montant: "" });
                      setShowPaiementModal(true);
                    }}
                  >
                    <Wallet size={16} />
                    {factureGeneree.statut === "partiellement_payee" ? "Compléter le paiement" : "Encaisser maintenant"}
                  </button>
                  <button
                    type="button"
                    className="vt-btn"
                    onClick={async () => {
                      setShowFactureModal(false);
                      await loadCommandes();
                      await loadProduits();
                      showToast(
                        `Commande ${commandeEnCours?.numero_commande} enregistrée. Facture ${factureGeneree?.numero_facture} en attente de paiement.`,
                        "success"
                      );
                      setCommandeEnCours(null);
                      setFactureGeneree(null);
                      setFormData({ nomclient: "", telephone: "", lignes: [] });
    setClientChoisi(null);
                    }}
                  >
                    Enregistrer sans payer
                  </button>
                </>
              )}

              <button
                type="button"
                className="vt-btn"
                onClick={() => setFactureWhatsApp(factureGeneree)}
                disabled={!factureGeneree}
                title="Envoyer la facture en image sur le WhatsApp du client"
              >
                <MessageCircle size={16} />
                WhatsApp
              </button>

              <button
                type="button"
                className="vt-btn"
                onClick={() => openFormatChoice('download')}
                title="Télécharger la facture en PDF"
              >
                <Download size={16} />
                Télécharger
              </button>

              <button
                type="button"
                className="vt-btn vt-btn--primary"
                onClick={() => openFormatChoice('print')}
                title="Imprimer la facture"
              >
                <Printer size={16} />
                Imprimer
              </button>
            </div>
          </div>

          <div className="vt-modal-foot vt-modal-foot--end">
            <button type="button" className="vt-btn" onClick={() => setShowFactureModal(false)}>Fermer</button>
          </div>
        </Modal>
      )}

      {/* ============================================================
          MODAL : DÉTAILS
          ============================================================ */}
      {showDetailModal && selectedCommande && (
        <Modal
          size="lg"
          labelledBy="vt-det-title"
          dismissable={!alertModal.isOpen}
          onClose={() => setShowDetailModal(false)}
        >
          <ModalHead
            id="vt-det-title"
            title={selectedCommande.numero_commande}
            sub={`Commande du ${formatDateFR(selectedCommande.date_commande)}`}
            onClose={() => setShowDetailModal(false)}
          >
            <div className="vt-head-tags">
              <StatutMenu
                commande={selectedCommande}
                onSelect={handleChangeStatut}
                updatingStatut={updatingStatut}
                canManage={canManage}
                peutRembourser={peutRembourser}
                    peutAnnuler={peutAnnuler}
              />
              <PaiementTag info={paiementInfo(selectedCommande)} />
            </div>
          </ModalHead>

          <div className="vt-modal-body">
            <div className="vt-det-grid">
              <section>
                <h3 className="vt-section-title">Client</h3>
                <dl className="vt-kv">
                  <div><dt>Nom</dt><dd>{selectedCommande.nomclient || "-"}</dd></div>
                  <div><dt>Téléphone</dt><dd>{selectedCommande.telephone || "-"}</dd></div>
                  {selectedCommande.vendeur_nom && <div><dt>Vendu par</dt><dd>{selectedCommande.vendeur_nom}</dd></div>}
                </dl>
              </section>
              <section>
                <h3 className="vt-section-title">Facturation</h3>
                <dl className="vt-kv">
                  <div><dt>Facture</dt><dd>{selectedCommande.numero_facture || "Non générée"}</dd></div>
                  <div><dt>Mode de paiement</dt><dd>{selectedCommande.mode_paiement || "-"}</dd></div>
                  <div><dt>Montant total</dt><dd className="vt-num vt-kv-strong">{formatMontant(selectedCommande.montant_total)}</dd></div>
                  <div><dt>Déjà payé</dt><dd className="vt-num">{formatMontant(getMontantPaye(selectedCommande))}</dd></div>
                  <div>
                    <dt>Reste à payer</dt>
                    <dd className="vt-num" style={{ color: getResteAPayer(selectedCommande) > 0 ? "#dc2626" : "#1C1917" }}>
                      {formatMontant(getResteAPayer(selectedCommande))}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            {selectedCommande.lignes?.length > 0 && (
              <section className="vt-det-block">
                <h3 className="vt-section-title">Produits</h3>
                <div className="vt-doc-scroll">
                  <table className="vt-doc">
                    <thead>
                      <tr>
                        <th>Produit</th>
                        <th>Unité</th>
                        <th className="vt-th-right">Qté</th>
                        <th className="vt-th-right">Prix unitaire</th>
                        <th className="vt-th-right">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedCommande.lignes.map((ligne, index) => (
                        <tr key={index}>
                          <td>
                            <NomProduit nom={ligne.produit_nom} modele={ligne.modele_nom} />
                            {ligne.marque_nom && <span className="vt-muted"> {ligne.marque_nom}</span>}
                          </td>
                          <td>
                            {ligne.nom_unite_vente || ligne.unite_nom || "Unité"}
                            {ligne.quantite_base > 1 && ` (${ligne.quantite_base})`}
                          </td>
                          <td className="vt-td-right vt-num">{ligne.quantite}</td>
                          <td className="vt-td-right vt-num">
                            {formatMontant(ligne.prix_vente)}
                            {(() => {
                              // Trace : prix vendu sous le prix du catalogue
                              const cat = parseFloat(ligne.prix_catalogue);
                              const vendu = parseFloat(ligne.prix_vente) * (1 - (parseFloat(ligne.remise) || 0) / 100);
                              return cat > 0 && vendu < cat - 0.5 ? (
                                <span className="vt-prix-baisse">catalogue {formatMontant(cat)} · −{Math.round((1 - vendu / cat) * 100)} %</span>
                              ) : null;
                            })()}
                          </td>
                          <td className="vt-td-right vt-num">{formatMontant(ligne.montant_total)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan="4">Total</td>
                        <td className="vt-td-right vt-num">{formatMontant(selectedCommande.montant_total)}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            )}

            {selectedCommande.paiements?.length > 0 && (
              <section className="vt-det-block">
                <h3 className="vt-section-title">Paiements reçus</h3>
                <div className="vt-doc-scroll">
                  <table className="vt-doc">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Mode</th>
                        <th>Référence</th>
                        <th className="vt-th-right">Montant</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedCommande.paiements.map((paiement, index) => (
                        <tr key={index}>
                          <td>{formatDateFR(paiement.date_paiement)}</td>
                          <td>{paiement.mode_paiement}</td>
                          <td>{paiement.reference || "-"}</td>
                          <td className="vt-td-right vt-num">{formatMontant(paiement.montant)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>

          <div className="vt-modal-foot">
            <div>
              {isFacturePayee(selectedCommande) && selectedCommande.statut !== "annulee" && (
                <span className="vt-paid-banner vt-paid-banner--inline">
                  <CheckCircle size={16} /> Payée
                </span>
              )}
            </div>
            <div className="vt-foot-actions">
              <button type="button" className="vt-btn" onClick={() => setShowDetailModal(false)}>Fermer</button>
              {canPay(selectedCommande) && (
                <button type="button" className="vt-btn vt-btn--cash" onClick={() => preparerPaiement(selectedCommande)}>
                  <Wallet size={16} />
                  {isFacturePartiellementPayee(selectedCommande) ? "Compléter le paiement" : "Encaisser"}
                </button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* ============================================================
          MODAL : SUPPRESSION
          ============================================================ */}
      {showDeleteModal && (
        <Modal
          size="sm"
          busy={deleting}
          labelledBy="vt-del-title"
          dismissable={!deleting}
          onClose={() => setShowDeleteModal(false)}
        >
          <ModalHead
            id="vt-del-title"
            title="Supprimer cette commande ?"
            onClose={() => setShowDeleteModal(false)}
            disabled={deleting}
          />
          <div className="vt-modal-body">
            <div className="vt-danger-note">
              <AlertTriangle size={20} />
              <div>
                <p>
                  La commande <strong>{commandeToDelete?.numero_commande}</strong> de{" "}
                  <strong>{commandeToDelete?.nomclient || "client inconnu"}</strong> sera supprimée.
                </p>
                <p className="vt-danger-warn">Cette action est irréversible.</p>
              </div>
            </div>
          </div>
          <div className="vt-modal-foot vt-modal-foot--end">
            <button type="button" className="vt-btn" onClick={() => setShowDeleteModal(false)} disabled={deleting}>
              Annuler
            </button>
            <button type="button" className="vt-btn vt-btn--danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? <Loader size={16} className="vt-spin" /> : <Trash2 size={16} />}
              {deleting ? "Suppression" : "Supprimer"}
            </button>
          </div>
        </Modal>
      )}

      {/* ============================================================
          MODAL : ANNULATION D'UNE VENTE
          ============================================================ */}
      {annulationAConfirmer && (() => {
        const c = annulationAConfirmer;
        const paye = getMontantPaye(c);
        const occupe = updatingStatut === c.id_commande;
        return (
          <Modal
            size="sm"
            busy={occupe}
            labelledBy="vt-annul-title"
            dismissable={!occupe}
            onClose={() => setAnnulationAConfirmer(null)}
          >
            <ModalHead
              id="vt-annul-title"
              title="Annuler cette vente ?"
              onClose={() => setAnnulationAConfirmer(null)}
              disabled={occupe}
            />
            <div className="vt-modal-body">
              <div className="vt-danger-note">
                <AlertTriangle size={20} />
                <div>
                  <p>
                    La vente <strong>{c.numero_commande}</strong> de{" "}
                    <strong>{c.nomclient || "client inconnu"}</strong> sera annulée et les articles
                    reviendront en stock.
                  </p>
                  {paye > 0 && (
                    <p>
                      Le client a déjà payé <strong className="vt-num">{formatMontant(paye)}</strong> :
                      ce montant sera enregistré comme <strong>remboursé</strong>, avec le même moyen
                      de paiement. Rendez-lui cet argent.
                    </p>
                  )}
                  <p className="vt-danger-warn">Une vente annulée ne peut pas être rétablie.</p>
                </div>
              </div>
            </div>
            <div className="vt-modal-foot vt-modal-foot--end">
              <button type="button" className="vt-btn" onClick={() => setAnnulationAConfirmer(null)} disabled={occupe}>
                Garder la vente
              </button>
              <button type="button" className="vt-btn vt-btn--danger" onClick={confirmerAnnulation} disabled={occupe}>
                {occupe ? <Loader size={16} className="vt-spin" /> : <XCircle size={16} />}
                {occupe ? "Annulation" : paye > 0 ? "Annuler et rembourser" : "Annuler la vente"}
              </button>
            </div>
          </Modal>
        );
      })()}

      {/* ---------- Alerte générique ---------- */}
      <ConfirmModal
        isOpen={alertModal.isOpen}
        onClose={closeAlert}
        onConfirm={closeAlert}
        title={alertModal.title}
        message={alertModal.message}
        details={alertModal.details}
        type={alertModal.type}
        confirmLabel="Compris"
        cancelLabel="Fermer"
      />

      {/* ---------- Toast ---------- */}
      {toast && (
        <div className="vt-toast" data-type={toast.type} role="status" aria-live="polite">
          <span className="vt-toast-bar" />
          <span className="vt-toast-msg">{toast.message}</span>
          <button type="button" className="vt-iconbtn vt-iconbtn--sm" onClick={() => setToast(null)} aria-label="Fermer">
            <X size={14} />
          </button>
        </div>
      )}

      {/* ---------- Facture en image sur WhatsApp ---------- */}
      <EnvoiWhatsApp
        isOpen={!!factureWhatsApp}
        factureData={factureWhatsApp}
        onClose={() => setFactureWhatsApp(null)}
        onDone={() => showToast("Facture prête à envoyer sur WhatsApp", "success")}
      />

      {/* ---------- Choix du format ---------- */}
      <FormatChoiceModal
        isOpen={showFormatChoice}
        factureData={factureAImprimer || factureGeneree}
        action={formatChoiceAction}
        onClose={closeFormatChoice}
        onDone={(format) => {
          const actionLabel = formatChoiceAction === 'download' ? 'téléchargé' : 'imprimé';
          const formatLabel = format === 'ticket' ? 'Ticket' : 'Facture A4';
          showToast(`${formatLabel} ${actionLabel} avec succès`, 'success');
          closeFormatChoice();
        }}
      />
    </div>
  );
};

export default Ventes;