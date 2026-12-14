// components/SuperAdmin/Header/Header.jsx
import React, { useState, useEffect, useRef, useMemo } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useSuperAdmin } from "../../../context/SuperAdminAuthContext";
import ConfirmModal from "../../ConfirmModal/ConfirmModal";
import { findSuperAdminEntry, SUPER_ADMIN_MENU } from "../Sidebar/Sidebar";
import {
  Search, Settings, ChevronDown, LogOut, User,
  Shield, CheckCircle, X, Sun, AlertTriangle, Store, Loader2
} from "lucide-react";
import SuiviAdminService from "../../../services/superAdmin/suiviAdminService";
import "./Header.css";

// Pages hors menu
const EXTRA_TITLES = {
  "/compte": "Mon compte",
};

const SuperAdminHeader = () => {
  const { superAdmin, logout } = useSuperAdmin();   // ✅ bon contexte
  const navigate = useNavigate();
  const location = useLocation();

  const [showDropdown, setShowDropdown] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const profileRef = useRef(null);
  const inputRef = useRef(null);
  const searchRef = useRef(null);

  // Recherche globale : patrons et magasins (nom, téléphone, e-mail, magasin, ville)
  const [resultats, setResultats] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [indexActif, setIndexActif] = useState(0);
  useEffect(() => {
    const q = searchTerm.trim();
    if (q.length < 2) { setResultats([]); setSearching(false); return undefined; }
    setSearching(true);
    let actif = true;
    const t = setTimeout(() => {
      SuiviAdminService.recherche(q)
        .then((r) => { if (actif) { setResultats(r?.resultats || []); setIndexActif(0); } })
        .catch(() => { if (actif) setResultats([]); })
        .finally(() => { if (actif) setSearching(false); });
    }, 250);
    return () => { actif = false; clearTimeout(t); };
  }, [searchTerm]);

  const ouvrirPatron = (r) => {
    navigate(`${basePath}/patrons/${r.id_utilisateur}`);
    setSearchTerm("");
    setResultats([]);
    setSearchOpen(false);
    inputRef.current?.blur();
  };

  // ✅ Nom depuis le contexte super-admin
  const userName = superAdmin?.fullname || "Super Admin";
  const userEmail = superAdmin?.email || "";

  // ✅ Base path fixe (plus de secretCode)
  const basePath = "/super-admin";

  /* ---------- Fil d'Ariane ---------- */
  const crumb = useMemo(() => {
    const rel = location.pathname.replace(basePath, "").replace(/\/+$/, "") || "/aujourdhui";
    const entry = findSuperAdminEntry(rel, SUPER_ADMIN_MENU);
    if (entry) {
      return {
        section: entry.section.section === "Principal" ? null : entry.section.section,
        title: entry.item.title,
      };
    }
    return EXTRA_TITLES[rel]
      ? { section: null, title: EXTRA_TITLES[rel] }
      : { section: null, title: "Console" };
  }, [location.pathname, basePath]);

  /* ---------- Fermeture au clic extérieur ---------- */
  useEffect(() => {
    const onDown = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setShowDropdown(false);
      }
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setShowDropdown(false);
      const tag = e.target.tagName;
      const typing = ["INPUT", "TEXTAREA", "SELECT"].includes(tag) || e.target.isContentEditable;
      const isSlash = e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey;
      const isK = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k";
      if (isSlash || isK) {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  /* ---------- Navigation ---------- */
  const go = (path) => {
    navigate(`${basePath}${path}`);
    setShowDropdown(false);
  };

  /* ---------- Déconnexion ---------- */
  const handleLogoutConfirm = async () => {
    setLoggingOut(true);
    try {
      await logout();                                    // ✅ logout super-admin
      navigate("/super-admin/login", { replace: true }); // ✅ bonne route
    } catch (err) {
      console.error("Erreur déconnexion:", err);
      navigate("/super-admin/login", { replace: true });
    } finally {
      setLoggingOut(false);
      setShowLogoutModal(false);
    }
  };

  /* ---------- Recherche ---------- */
  const handleSearch = (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); setIndexActif((i) => Math.min(i + 1, resultats.length - 1)); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setIndexActif((i) => Math.max(i - 1, 0)); }
    else if (e.key === "Enter" && resultats[indexActif]) ouvrirPatron(resultats[indexActif]);
    else if (e.key === "Escape") { setSearchOpen(false); inputRef.current?.blur(); }
  };

  const clearSearch = () => {
    setSearchTerm("");
    inputRef.current?.focus();
  };

  const initials = userName
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .substring(0, 2)
    .toUpperCase() || "SA";

  return (
    <>
      <header className="sa-hd">
        {/* Fil d'Ariane */}
        <div className="sa-hd-crumb">
          {crumb.section && <span className="sa-hd-crumb-section">{crumb.section}</span>}
          <h1>{crumb.title}</h1>
        </div>

        {/* Badge sécurisé */}
        <span className="sa-hd-badge">
          <CheckCircle size={12} />
          Session sécurisée
        </span>

        {/* Recherche */}
        <div className="sa-hd-search" ref={searchRef}>
          <Search size={18} className="sa-hd-search-icon" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Rechercher un patron, un magasin, un téléphone…"
            value={searchTerm}
            onChange={(e) => { setSearchTerm(e.target.value); setSearchOpen(true); }}
            onFocus={() => setSearchOpen(true)}
            onKeyDown={handleSearch}
            aria-label="Recherche globale admin"
            aria-expanded={searchOpen && searchTerm.trim().length >= 2}
            aria-controls="sa-hd-resultats"
            autoComplete="off"
          />
          {searchOpen && searchTerm.trim().length >= 2 && (
            <div className="sa-hd-resultats" id="sa-hd-resultats" role="listbox">
              {searching && resultats.length === 0 ? (
                <p className="sa-hd-resultats-vide"><Loader2 size={15} className="sa-hd-spin" /> Recherche…</p>
              ) : resultats.length === 0 ? (
                <p className="sa-hd-resultats-vide">Aucun patron ne correspond à « {searchTerm.trim()} »</p>
              ) : (
                <ol>
                  {resultats.map((r, i) => (
                    <li key={r.id_utilisateur}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={i === indexActif}
                        className={i === indexActif ? "is-actif" : ""}
                        onMouseEnter={() => setIndexActif(i)}
                        onClick={() => ouvrirPatron(r)}
                      >
                        <span className="sa-hd-res-n">{i + 1}</span>
                        <span className="sa-hd-res-txt">
                          <strong>{r.fullname}</strong>
                          <small><Store size={11} /> {r.nom_magasin || "Magasin sans nom"}{r.ville ? ` · ${r.ville}` : ""} · {r.telephone}</small>
                        </span>
                        {!r.actif && <span className="sa-hd-res-tag">Désactivé</span>}
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
          {searchTerm && (
            <button className="sa-hd-search-clear" onClick={clearSearch} aria-label="Effacer">
              <X size={14} />
            </button>
          )}
          {!searchTerm && <kbd className="sa-hd-search-kbd" aria-hidden="true">/</kbd>}
        </div>

        {/* Actions */}
        <div className="sa-hd-actions">
          <button
            className="sa-hd-btn"
            onClick={() => go("/aujourdhui")}
            title="À traiter aujourd'hui"
            aria-label="À traiter"
          >
            <AlertTriangle size={20} />
          </button>

          <button
            className="sa-hd-btn"
            onClick={() => go("/reglages")}
            title="Réglages de la plateforme"
            aria-label="Réglages"
          >
            <Settings size={20} />
          </button>

          {/* Profil */}
          <div className="sa-hd-profile" ref={profileRef}>
            <button
              className={`sa-hd-profile-btn ${showDropdown ? "is-open" : ""}`}
              onClick={() => setShowDropdown((s) => !s)}
              aria-haspopup="menu"
              aria-expanded={showDropdown}
            >
              <span className="sa-hd-logo">{initials}</span>
              <span className="sa-hd-profile-text">
                <strong>{userName}</strong>
                <small>Super Administrateur</small>
              </span>
              <ChevronDown size={17} className={`sa-hd-chev ${showDropdown ? "is-open" : ""}`} />
            </button>

            {showDropdown && (
              <div className="sa-hd-menu" role="menu">
                <div className="sa-hd-menu-head">
                  <span className="sa-hd-logo">{initials}</span>
                  <div>
                    <strong>Miyo Admin</strong>
                    <span>{userName}</span>
                    <small>{userEmail}</small>
                  </div>
                </div>
                <div className="sa-hd-menu-body">
                  <button
                    className="sa-hd-menu-item"
                    role="menuitem"
                    onClick={() => go("/aujourdhui")}
                  >
                    <Sun size={17} />
                    <span>Aujourd'hui</span>
                  </button>
                  <button
                    className="sa-hd-menu-item"
                    role="menuitem"
                    onClick={() => go("/compte")}
                  >
                    <User size={17} />
                    <span>Mon compte</span>
                  </button>
                  <button
                    className="sa-hd-menu-item"
                    role="menuitem"
                    onClick={() => go("/journal?onglet=connexions")}
                  >
                    <Shield size={17} />
                    <span>Connexions</span>
                  </button>
                  <button
                    className="sa-hd-menu-item"
                    role="menuitem"
                    onClick={() => go("/reglages")}
                  >
                    <Settings size={17} />
                    <span>Réglages</span>
                  </button>
                  <div className="sa-hd-menu-sep" />
                  <button
                    className="sa-hd-menu-item sa-hd-menu-item--logout"
                    role="menuitem"
                    onClick={() => {
                      setShowDropdown(false);
                      setShowLogoutModal(true);
                    }}
                  >
                    <LogOut size={17} />
                    <span>Déconnexion</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <ConfirmModal
        isOpen={showLogoutModal}
        onClose={() => !loggingOut && setShowLogoutModal(false)}
        onConfirm={handleLogoutConfirm}
        title="Se déconnecter ?"
        message="Vous allez être redirigé vers la page de connexion super-admin."
        type="warning"
        confirmLabel="Se déconnecter"
        cancelLabel="Annuler"
        loading={loggingOut}
      />
    </>
  );
};

export default SuperAdminHeader;