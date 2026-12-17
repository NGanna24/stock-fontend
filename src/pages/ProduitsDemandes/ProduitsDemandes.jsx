// pages/ProduitsDemandes/ProduitsDemandes.jsx
//
// Le cahier des produits demandés : ce que les clients cherchent et que la boutique n'a pas (ou plus).
//   - les produits les plus demandés en haut (sur 30 jours), pour savoir quoi commander ;
//   - quand un produit revient en stock, ses demandes passent « arrivé » : on rappelle les clients
//     (appel ou WhatsApp avec un message déjà écrit) puis on les marque servis ;
//   - une demande écrite à la main (produit absent du catalogue) peut être rattachée à un produit plus tard.
// Tout le monde dans la boutique y a accès.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  RefreshCw, X, AlertTriangle, ClipboardList, Plus, Phone, MessageCircle, Check, Ban, Trash2, Link2,
  ChevronLeft, ChevronRight, Truck, PackageCheck, Info, RotateCcw, ShoppingBasket,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useUser } from '../../context/AuthContext';
import DemandeProduitService, { EVENEMENT_DEMANDES, signalerDemandes } from '../../services/demandeProduitService';
import ProduitService from '../../services/produitService';
import ModalDemande from '../../components/DemandeProduit/ModalDemande';
import NomProduit from '../../components/NomProduit/NomProduit';
import '../Ventes/Ventes.css';
import './ProduitsDemandes.css';

// ============================================================
// AIDES
// ============================================================
const NBSP = ' ';
const montant = (v) => Math.round(Math.abs(Number(v) || 0)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
const pad = (n) => String(n).padStart(2, '0');
const dateHeure = (d) => {
  const x = new Date(d);
  return isNaN(x) ? '-' : `${pad(x.getDate())}/${pad(x.getMonth() + 1)}/${x.getFullYear()} à ${pad(x.getHours())}:${pad(x.getMinutes())}`;
};
const joursDepuis = (d) => {
  const x = new Date(d);
  if (isNaN(x)) return null;
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(x); b.setHours(0, 0, 0, 0);
  return Math.round((a - b) / 86400000);
};
const ilYa = (d) => {
  const j = joursDepuis(d);
  if (j === null) return '-';
  if (j <= 0) return "aujourd'hui";
  if (j === 1) return 'hier';
  return `il y a ${j} jours`;
};
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const prenom = (nom) => String(nom || '').trim().split(/\s+/)[0] || '';
const numeroInternational = (tel) => {
  let d = String(tel || '').trim();
  const plus = d.startsWith('+');
  d = d.replace(/\D/g, '');
  if (!d) return '';
  if (plus) return d;
  if (d.startsWith('00')) return d.slice(2);
  if (d.length === 10 || d.length === 8) return `225${d}`;
  return d;
};
/** « +2250707080910 » → « 07 07 08 09 10 » (affichage) */
const telLisible = (tel) => {
  const d = String(tel || '').replace(/\D/g, '');
  const local = d.startsWith('225') && d.length === 13 ? d.slice(3) : d.startsWith('226') && d.length === 11 ? d.slice(3) : d;
  return local.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
};
const nomComplet = (g) => [g.libelle, g.modele_nom].filter(Boolean).join(' ');

const ETATS = {
  attente: { label: 'À commander', r: 'attente' },
  commandee: { label: 'Commandé', r: 'commandee' },
  arrivee: { label: 'Arrivé : à prévenir', r: 'arrivee' },
  servie: { label: 'Servi', r: 'servie' },
  abandonnee: { label: 'Abandonné', r: 'abandonnee' },
};

const FILTRES = [
  { id: 'tous', label: 'Demandés', data: 'all' },
  { id: 'attente', label: 'À commander', data: 'attente' },
  { id: 'commandee', label: 'Commandés', data: 'commandee' },
  { id: 'arrivee', label: 'À prévenir', data: 'arrivee' },
  { id: 'sans', label: 'Hors catalogue', data: 'sans' },
];

const PAR_PAGE = 25;

const messageArrivee = (d, g, magasin) => {
  const nom = prenom(d.nomclient);
  const boutique = magasin?.nom || 'notre boutique';
  return `Bonjour${nom ? ` ${nom}` : ''}, c'est ${boutique}. Le produit que vous nous avez demandé est arrivé : ${nomComplet(g)}. Passez nous voir quand vous voulez, on vous le garde. Merci !`;
};

// ============================================================
// MODAL
// ============================================================
let lockDepth = 0;
const lockScroll = () => { if (lockDepth++ === 0) document.body.style.overflow = 'hidden'; };
const unlockScroll = () => { lockDepth = Math.max(0, lockDepth - 1); if (lockDepth === 0) document.body.style.overflow = ''; };

const Modal = ({ onClose, size = 'lg', busy = false, labelledBy, children }) => {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const avant = document.activeElement;
    lockScroll();
    ref.current?.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) onCloseRef.current?.(); };
    document.addEventListener('keydown', onKey);
    return () => {
      unlockScroll();
      document.removeEventListener('keydown', onKey);
      if (avant && typeof avant.focus === 'function' && document.contains(avant)) avant.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div className="vt pd-portail vt-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onCloseRef.current?.(); }}>
      <div ref={ref} className={`vt-modal vt-modal--${size}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy} aria-busy={busy || undefined} tabIndex={-1}>
        {busy && <div className="vt-busybar" />}
        {children}
      </div>
    </div>,
    document.body
  );
};

// ============================================================
// RATTACHER UNE DEMANDE ÉCRITE À LA MAIN À UN PRODUIT
// ============================================================
function Rattacher({ token, groupe, onFait, onErreur }) {
  const [catalogue, setCatalogue] = useState(null);
  const [texte, setTexte] = useState('');
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    ProduitService.getAllProduits(token)
      .then((r) => setCatalogue((r?.data || []).filter((p) => !p.supprime_le)))
      .catch(() => setCatalogue([]));
  }, [token]);
  const choix = useMemo(() => {
    const m = norm(texte).split(/[^a-z0-9]+/).filter(Boolean);
    if (!catalogue || !m.length) return [];
    return catalogue.filter((p) => {
      const t = norm([p.nom, p.modele_nom, p.marque_nom].filter(Boolean).join(' '));
      return m.every((x) => t.includes(x));
    }).slice(0, 6);
  }, [catalogue, texte]);
  const rattacher = async (p) => {
    setEnvoi(true);
    try {
      const r = await DemandeProduitService.associer(token, groupe.cle, p.id_produit);
      onFait(r.message);
    } catch (e) {
      onErreur(e.message);
      setEnvoi(false);
    }
  };
  return (
    <div className="pd-rattacher">
      <label htmlFor="pd-ratt" className="vt-label">Rattacher à un produit du catalogue</label>
      <p className="pd-aide">Une fois le produit créé dans Produits, rattachez-y ces demandes : Miyo vous préviendra quand il sera en stock.</p>
      <input id="pd-ratt" type="text" className="vt-input" placeholder="Chercher le produit" value={texte}
             onChange={(e) => setTexte(e.target.value)} disabled={envoi} autoComplete="off" />
      {catalogue === null && texte && <p className="pd-aide">Chargement du catalogue…</p>}
      {choix.length > 0 && (
        <ol className="pd-choix">
          {choix.map((p) => (
            <li key={p.id_produit}>
              <NomProduit nom={p.nom} modele={p.modele_nom} />
              <button type="button" className="vt-btn vt-btn--sm" onClick={() => rattacher(p)} disabled={envoi}>
                <Link2 size={14} /> Rattacher
              </button>
            </li>
          ))}
        </ol>
      )}
      {catalogue && texte && !choix.length && <p className="pd-aide">Aucun produit ne correspond.</p>}
    </div>
  );
}

// ============================================================
// DÉTAIL D'UN PRODUIT DEMANDÉ
// ============================================================
function ModalDetail({ token, groupe, magasin, onClose, onChange, toast, onCommander }) {
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState('');
  const g = groupe;

  const changer = async (data, message) => {
    setOccupe(true);
    setErreur('');
    try {
      const r = await DemandeProduitService.statut(token, data);
      toast(message || r.message);
      onChange();
    } catch (e) {
      setErreur(e.message);
    } finally {
      setOccupe(false);
    }
  };
  const supprimer = async (d) => {
    setOccupe(true);
    try {
      await DemandeProduitService.supprimer(token, d.id_demande);
      toast('Demande supprimée');
      onChange();
    } catch (e) {
      setErreur(e.message);
    } finally {
      setOccupe(false);
    }
  };
  const ouvertes = g.demandes.filter((d) => ['attente', 'commandee', 'arrivee'].includes(d.statut));

  return (
    <Modal onClose={onClose} labelledBy="pd-det-titre" busy={occupe}>
      <div className="vt-modal-head">
        <div className="vt-modal-titles">
          <h2 id="pd-det-titre" className="vt-modal-title">{g.libelle}</h2>
          <p className="vt-modal-sub">
            {[g.modele_nom, g.marque_nom].filter(Boolean).join(' · ') || (g.id_produit ? 'Produit du catalogue' : 'Pas au catalogue')}
          </p>
        </div>
        <button type="button" className="vt-iconbtn" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
      </div>
      <div className="vt-modal-body">
        {erreur && <div className="vt-error" role="alert"><AlertTriangle size={16} /><span>{erreur}</span></div>}
        <dl className="vt-facts pd-facts">
          <div><dt>Demandes</dt><dd>{g.nb_demandes}</dd></div>
          <div><dt>Sur 30 jours</dt><dd>{g.nb_30_jours}</dd></div>
          <div><dt>Quantité voulue</dt><dd>{g.quantite_totale}{g.unite ? ` ${g.unite}` : ''}</dd></div>
          <div><dt>En stock</dt><dd>{g.stock === null ? '-' : `${g.stock}${g.unite ? ` ${g.unite}` : ''}`}</dd></div>
          {g.fournisseur_nom && <div><dt>Fournisseur</dt><dd>{g.fournisseur_nom}</dd></div>}
          {g.prix_achat ? <div><dt>Prix d'achat</dt><dd>{montant(g.prix_achat)} FCFA</dd></div> : null}
        </dl>

        {ouvertes.length > 0 && (
          <div className="pd-actions-groupe">
            {g.id_produit && g.statut !== 'arrivee' && (
              <button type="button" className="vt-btn vt-btn--primary" disabled={occupe} onClick={() => onCommander([g.cle])}
                      title="Met ce produit dans le brouillon de commande de son fournisseur">
                <ShoppingBasket size={15} /> Ajouter à une commande
              </button>
            )}
            {g.statut === 'attente' && (
              <button type="button" className="vt-btn" disabled={occupe} onClick={() => changer({ cle: g.cle, statut: 'commandee' })}
                      title="Déjà commandé autrement (téléphone, visite au fournisseur)">
                <Truck size={15} /> Marquer commandé
              </button>
            )}
            {g.statut !== 'arrivee' && (
              <button type="button" className="vt-btn" disabled={occupe} onClick={() => changer({ cle: g.cle, statut: 'arrivee' })}>
                <PackageCheck size={15} /> Marquer arrivé
              </button>
            )}
            <button type="button" className="vt-btn" disabled={occupe} onClick={() => changer({ cle: g.cle, statut: 'servie' }, 'Toutes les demandes sont marquées servies')}>
              <Check size={15} /> Tout marquer servi
            </button>
            <button type="button" className="vt-btn" disabled={occupe} onClick={() => changer({ cle: g.cle, statut: 'abandonnee' }, 'Demandes abandonnées')}>
              <Ban size={15} /> Abandonner
            </button>
          </div>
        )}

        {!g.id_produit && <Rattacher token={token} groupe={g} onFait={(m) => { toast(m); onChange(true); }} onErreur={setErreur} />}

        <h3 className="vt-section-title">Clients qui l'ont demandé</h3>
        <ol className="pd-demandes">
          {g.demandes.map((d) => {
            const numero = numeroInternational(d.telephone);
            const ouverte = ['attente', 'commandee', 'arrivee'].includes(d.statut);
            return (
              <li key={d.id_demande} className={ouverte ? '' : 'is-fermee'}>
                <div className="pd-dem-corps">
                  <div className="pd-dem-haut">
                    <strong>{d.nomclient || (d.telephone ? telLisible(d.telephone) : 'Client sans nom')}</strong>
                    {d.nomclient && d.telephone && <span className="vt-num">{telLisible(d.telephone)}</span>}
                    <span className="pd-etat" data-r={ETATS[d.statut].r}>{ETATS[d.statut].label}</span>
                  </div>
                  <div className="pd-dem-sous">
                    {d.quantite > 1 ? `${d.quantite} voulus · ` : ''}{dateHeure(d.date_creation)}{d.cree_par_nom ? ` · noté par ${d.cree_par_nom}` : ''}
                    {d.libelle && norm(d.libelle) !== norm(nomComplet(g)) && !g.id_produit ? ` · « ${d.libelle} »` : ''}
                  </div>
                  {d.note && <div className="pd-dem-note">{d.note}</div>}
                </div>
                <div className="pd-dem-actions">
                  {numero && (
                    <>
                      <a className="vt-btn vt-btn--sm" href={`tel:+${numero}`} title="Appeler"><Phone size={14} /></a>
                      <a className="vt-btn vt-btn--sm pd-wa" title="WhatsApp" target="_blank" rel="noopener noreferrer"
                         href={`https://wa.me/${numero}?text=${encodeURIComponent(d.statut === 'arrivee' ? messageArrivee(d, g, magasin) : `Bonjour${prenom(d.nomclient) ? ` ${prenom(d.nomclient)}` : ''}, c'est ${magasin?.nom || 'notre boutique'}. `)}`}>
                        <MessageCircle size={14} /> {d.statut === 'arrivee' ? 'Prévenir' : 'WhatsApp'}
                      </a>
                    </>
                  )}
                  {ouverte ? (
                    <>
                      <button type="button" className="vt-btn vt-btn--sm" disabled={occupe} onClick={() => changer({ ids: [d.id_demande], statut: 'servie' }, 'Client servi')}>
                        <Check size={14} /> Servi
                      </button>
                      <button type="button" className="vt-iconbtn" disabled={occupe} onClick={() => changer({ ids: [d.id_demande], statut: 'abandonnee' }, 'Demande abandonnée')} title="Abandonner" aria-label="Abandonner">
                        <Ban size={15} />
                      </button>
                    </>
                  ) : (
                    <button type="button" className="vt-iconbtn" disabled={occupe} onClick={() => changer({ ids: [d.id_demande], statut: 'attente' }, 'Demande remise en attente')} title="Remettre en attente" aria-label="Remettre en attente">
                      <RotateCcw size={15} />
                    </button>
                  )}
                  <button type="button" className="vt-iconbtn" disabled={occupe} onClick={() => supprimer(d)} title="Supprimer (erreur de saisie)" aria-label="Supprimer">
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
      <div className="vt-modal-foot">
        <button type="button" className="vt-btn" onClick={onClose}>Fermer</button>
      </div>
    </Modal>
  );
}

// ============================================================
// PAGE
// ============================================================
export default function ProduitsDemandes() {
  const { token, user } = useUser();
  const navigate = useNavigate();
  const [vue, setVue] = useState('ouvertes');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [filtre, setFiltre] = useState('tous');
  const [recherche, setRecherche] = useState('');
  const [page, setPage] = useState(1);
  const [noter, setNoter] = useState(false);
  const [cleDetail, setCleDetail] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = (message, type = 'success', action = null) => {
    clearTimeout(toastTimer.current);
    setToast({ message, type, action });
    toastTimer.current = setTimeout(() => setToast(null), action ? 9000 : 4500);
  };

  // Met des produits demandés dans les brouillons de commande (un par fournisseur)
  const commander = async (cles) => {
    try {
      const r = await DemandeProduitService.commander(token, cles);
      setCleDetail(null);
      showToast(r.message || 'Ajouté à la commande', 'success', {
        libelle: 'Ouvrir les commandes',
        onClick: () => navigate(`/${user?.slug}/commandes-achat`),
      });
      signalerDemandes();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await DemandeProduitService.liste(token, vue);
      setData(r.data);
    } catch (e) {
      setError(e.message || 'Impossible de charger les produits demandés');
    } finally {
      setLoading(false);
    }
  }, [token, vue]);

  useEffect(() => { charger(); }, [charger]);
  useEffect(() => {
    window.addEventListener(EVENEMENT_DEMANDES, charger);
    return () => window.removeEventListener(EVENEMENT_DEMANDES, charger);
  }, [charger]);
  useEffect(() => { setPage(1); }, [filtre, recherche, vue]);

  const groupes = useMemo(() => data?.groupes || [], [data]);
  const test = useMemo(() => ({
    tous: () => true,
    attente: (g) => g.statut === 'attente',
    commandee: (g) => g.statut === 'commandee',
    arrivee: (g) => g.statut === 'arrivee',
    sans: (g) => !g.id_produit,
  }), []);
  const compte = (id) => groupes.filter(test[id]).length;

  const filtres = useMemo(() => {
    const m = norm(recherche).split(/[^a-z0-9]+/).filter(Boolean);
    return groupes.filter((g) => {
      if (!test[filtre](g)) return false;
      if (!m.length) return true;
      const t = norm([g.libelle, g.modele_nom, g.marque_nom, g.fournisseur_nom, ...g.demandes.map((d) => `${d.nomclient || ''} ${d.telephone || ''} ${d.libelle}`)].join(' '));
      return m.every((x) => t.includes(x));
    });
  }, [groupes, filtre, recherche, test]);

  const nbPages = Math.max(1, Math.ceil(filtres.length / PAR_PAGE));
  const pageCourante = Math.min(page, nbPages);
  const visibles = filtres.slice((pageCourante - 1) * PAR_PAGE, pageCourante * PAR_PAGE);
  const resume = data?.resume || { produits: 0, demandes: 0, a_prevenir: 0 };
  const detail = cleDetail ? groupes.find((g) => g.cle === cleDetail) : null;
  const aCommander = groupes.filter((g) => g.statut === 'attente' && g.id_produit);

  const actionRapide = async (g, statut, message) => {
    try {
      await DemandeProduitService.statut(token, { cle: g.cle, statut });
      showToast(message);
      signalerDemandes();
    } catch (e) {
      showToast(e.message, 'error');
    }
  };

  return (
    <div className="ventes-container vt pd">
      <header className="vt-head">
        <div>
          <h1 className="vt-title">Produits demandés</h1>
          <p className="vt-sub">Ce que vos clients cherchent et que vous n'avez pas. Les plus demandés en haut : c'est ce qu'il faut commander.</p>
        </div>
        <div className="vt-head-actions">
          <button type="button" className="vt-btn vt-btn--icon" onClick={charger} disabled={loading} aria-label="Rafraîchir" title="Rafraîchir">
            <RefreshCw size={16} className={loading ? 'vt-spin' : ''} />
          </button>
          <button type="button" className="vt-btn vt-btn--primary" onClick={() => setNoter(true)}>
            <Plus size={16} /> Noter une demande
          </button>
        </div>
      </header>

      <section className="vt-overview" aria-label="Synthèse">
        <div className="vt-ca">
          <span className="vt-label">{vue === 'ouvertes' ? 'Demandes en cours' : 'Demandes sur 90 jours'}</span>
          <strong className="vt-ca-value vt-num">{resume.demandes}</strong>
          <span className="vt-ca-note">
            {resume.a_prevenir > 0
              ? `${resume.a_prevenir} client${resume.a_prevenir > 1 ? 's' : ''} à prévenir : leur produit est arrivé`
              : `pour ${resume.produits} produit${resume.produits > 1 ? 's' : ''}`}
          </span>
        </div>
        <div className="vt-rail" role="group" aria-label="Filtrer les produits demandés">
          {FILTRES.map((f) => (
            <button key={f.id} type="button" className="vt-stage" data-r={f.data} aria-pressed={filtre === f.id}
                    onClick={() => setFiltre(filtre === f.id && f.id !== 'tous' ? 'tous' : f.id)}>
              <span className="vt-stage-count vt-num">{compte(f.id)}</span>
              <span className="vt-stage-label">{f.label}</span>
            </button>
          ))}
        </div>
      </section>

      {resume.a_prevenir > 0 && filtre !== 'arrivee' && (
        <p className="pd-info">
          <Info size={15} />
          <span>
            Des produits demandés sont revenus en stock. <button type="button" className="vt-link" onClick={() => setFiltre('arrivee')}>Voir les clients à prévenir</button>
          </span>
        </p>
      )}

      <div className="vt-toolbar">
        <div className="vt-search pd-search">
          <input type="text" className="vt-input vt-search-input" placeholder="Produit, modèle, client ou téléphone"
                 aria-label="Rechercher" value={recherche} onChange={(e) => setRecherche(e.target.value)} spellCheck={false} />
          {recherche && <button type="button" className="vt-search-clear" onClick={() => setRecherche('')} aria-label="Effacer"><X size={14} /></button>}
        </div>
        <label className="pd-histo">
          <input type="checkbox" checked={vue === 'toutes'} onChange={(e) => setVue(e.target.checked ? 'toutes' : 'ouvertes')} />
          Voir aussi les demandes servies et abandonnées (90 jours)
        </label>
        <span className="vt-count">{filtres.length} produit{filtres.length > 1 ? 's' : ''}</span>
        {aCommander.length > 1 && (
          <button type="button" className="vt-btn vt-btn--sm" onClick={() => commander(aCommander.map((g) => g.cle))}
                  title="Met tous les produits « À commander » dans les brouillons de commande, un par fournisseur">
            <ShoppingBasket size={14} /> Tout commander ({aCommander.length})
          </button>
        )}
      </div>

      {error && !loading && (
        <div className="vt-error" role="alert">
          <AlertTriangle size={16} /><span>{error}</span>
          <button type="button" className="vt-btn vt-btn--sm" onClick={charger}>Réessayer</button>
        </div>
      )}

      <div className="vt-table-wrap pd-wrap" aria-busy={loading || undefined}>
        {loading && data && <div className="vt-busybar" />}
        <table className="vt-table pd-table">
          <thead>
            <tr>
              <th>Produit</th>
              <th className="vt-th-right">Demandes</th>
              <th className="pd-col-hide">Dernière</th>
              <th className="vt-th-right pd-col-hide">En stock</th>
              <th>État</th>
              <th className="vt-th-right">Actions</th>
            </tr>
          </thead>
          <tbody style={{ counterReset: `ligne ${(pageCourante - 1) * PAR_PAGE}` }}>
            {loading && !data
              ? [0, 1, 2].map((i) => (
                  <tr key={i} className="vt-skel-row"><td colSpan={6}><span className="vt-skel" style={{ width: `${70 - i * 12}%` }} /></td></tr>
                ))
              : visibles.map((g) => (
                  <tr key={g.cle} onClick={() => setCleDetail(g.cle)} className="pd-ligne">
                    <td>
                      <NomProduit fort nom={g.libelle} modele={g.modele_nom} />
                      <div className="vt-cell-sub">
                        {g.id_produit
                          ? [g.marque_nom, g.fournisseur_nom].filter(Boolean).join(' · ') || 'Produit du catalogue'
                          : 'Pas au catalogue'}
                      </div>
                    </td>
                    <td className="vt-td-right">
                      <strong className="vt-num">{g.nb_demandes}</strong>
                      <div className="vt-cell-sub">
                        {g.nb_clients} client{g.nb_clients > 1 ? 's' : ''}{g.quantite_totale > g.nb_demandes ? ` · ${g.quantite_totale} voulus` : ''}
                      </div>
                    </td>
                    <td className="pd-col-hide">{ilYa(g.derniere)}</td>
                    <td className="vt-td-right vt-num pd-col-hide">{g.stock === null ? '-' : g.stock}</td>
                    <td><span className="pd-etat" data-r={ETATS[g.statut].r}>{ETATS[g.statut].label}</span></td>
                    <td className="vt-td-right" onClick={(e) => e.stopPropagation()}>
                      <div className="vt-actions">
                        {g.statut === 'attente' && g.id_produit && (
                          <button type="button" className="vt-btn vt-btn--sm" onClick={() => commander([g.cle])}
                                  title="Ajouter au brouillon de commande de son fournisseur">
                            <ShoppingBasket size={14} /> Commander
                          </button>
                        )}
                        {g.statut === 'attente' && !g.id_produit && (
                          <button type="button" className="vt-btn vt-btn--sm" onClick={() => actionRapide(g, 'commandee', `${g.libelle} : marqué commandé`)}>
                            <Truck size={14} /> Commandé
                          </button>
                        )}
                        {g.statut === 'arrivee' && (
                          <button type="button" className="vt-btn vt-btn--sm vt-btn--primary" onClick={() => setCleDetail(g.cle)}>
                            <Phone size={14} /> Prévenir
                          </button>
                        )}
                        <button type="button" className="vt-btn vt-btn--sm" onClick={() => setCleDetail(g.cle)}>Voir</button>
                      </div>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
        {data && !filtres.length && (
          <div className="vt-empty">
            <ClipboardList size={30} />
            <p className="vt-empty-title">{groupes.length ? 'Aucun produit pour ce choix' : 'Aucune demande pour le moment'}</p>
            <p className="vt-empty-text">
              {groupes.length
                ? 'Changez de filtre ou de recherche.'
                : "Quand un client demande un produit que vous n'avez pas, notez-le ici. Au fil des jours, vous verrez ce qui est le plus demandé."}
            </p>
            {!groupes.length && (
              <button type="button" className="vt-btn vt-btn--primary" onClick={() => setNoter(true)}><Plus size={16} /> Noter une demande</button>
            )}
          </div>
        )}
      </div>

      {nbPages > 1 && (
        <div className="vt-pager">
          <span className="vt-pager-info">Page {pageCourante} sur {nbPages}</span>
          <div className="vt-pager-ctrl">
            <button type="button" className="vt-iconbtn" disabled={pageCourante <= 1} onClick={() => setPage(pageCourante - 1)} aria-label="Page précédente"><ChevronLeft size={16} /></button>
            <span className="vt-pager-page vt-num">{pageCourante}</span>
            <button type="button" className="vt-iconbtn" disabled={pageCourante >= nbPages} onClick={() => setPage(pageCourante + 1)} aria-label="Page suivante"><ChevronRight size={16} /></button>
          </div>
        </div>
      )}

      {noter && (
        <ModalDemande token={token} onClose={() => setNoter(false)} onNotee={(m) => { setNoter(false); showToast(m); }} />
      )}
      {detail && (
        <ModalDetail
          token={token}
          groupe={detail}
          magasin={data?.magasin}
          onClose={() => setCleDetail(null)}
          onChange={(fermer) => { if (fermer) setCleDetail(null); signalerDemandes(); }}
          toast={showToast}
          onCommander={commander}
        />
      )}

      {toast && (
        <div className="vt-toast" data-type={toast.type} role="status" aria-live="polite">
          <span className="vt-toast-bar" />
          <span className="vt-toast-msg">{toast.message}</span>
          {toast.action && (
            <button type="button" className="vt-btn vt-btn--sm pd-toast-action" onClick={() => { setToast(null); toast.action.onClick(); }}>
              {toast.action.libelle}
            </button>
          )}
          <button type="button" className="vt-iconbtn vt-iconbtn--sm" onClick={() => setToast(null)} aria-label="Fermer"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}
