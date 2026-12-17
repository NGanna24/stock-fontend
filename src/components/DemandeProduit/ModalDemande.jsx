// components/DemandeProduit/ModalDemande.jsx
//
// « Noter une demande » : un client demande un produit qu'on n'a pas (ou plus).
// On choisit le produit dans le catalogue, ou on écrit simplement ce qu'il demande.
// Le nom et le numéro du client sont facultatifs : ils servent à le rappeler quand le produit arrive.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ClipboardList, Loader, AlertTriangle, Info, Search } from 'lucide-react';
import ProduitService from '../../services/produitService';
import DemandeProduitService, { signalerDemandes } from '../../services/demandeProduitService';
import '../../pages/Ventes/Ventes.css';
import './DemandeProduit.css';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const mots = (s) => norm(s).split(/[^a-z0-9]+/).filter(Boolean);
const texteProduit = (p) => [p.nom, p.modele_nom, p.marque_nom, p.reference].filter(Boolean).join(' ');
const nomAvecModele = (p) => [p.nom, p.modele_nom].filter(Boolean).join(' ');

// Liste du catalogue gardée en mémoire quelques minutes (la fenêtre s'ouvre souvent)
let cache = { t: 0, liste: null };

let lockDepth = 0;
const lockScroll = () => { if (lockDepth++ === 0) document.body.style.overflow = 'hidden'; };
const unlockScroll = () => { lockDepth = Math.max(0, lockDepth - 1); if (lockDepth === 0) document.body.style.overflow = ''; };

/**
 * props :
 *   token, onClose(), onNotee(message)
 *   produitInitial : produit déjà choisi (ex. depuis la page Produits), facultatif
 *   libelleInitial : texte déjà tapé (ex. une recherche sans résultat), facultatif
 */
export default function ModalDemande({ token, onClose, onNotee, produitInitial = null, libelleInitial = '' }) {
  const [catalogue, setCatalogue] = useState(cache.liste);
  const [texte, setTexte] = useState(produitInitial ? nomAvecModele(produitInitial) : libelleInitial);
  const [produit, setProduit] = useState(produitInitial);
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(0);
  const [quantite, setQuantite] = useState('1');
  const [nomclient, setNomclient] = useState('');
  const [telephone, setTelephone] = useState('');
  const [note, setNote] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const ref = useRef(null);
  const champ = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const avant = document.activeElement;
    lockScroll();
    setTimeout(() => champ.current?.focus(), 30);
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) onCloseRef.current?.(); };
    document.addEventListener('keydown', onKey);
    return () => {
      unlockScroll();
      document.removeEventListener('keydown', onKey);
      if (avant && typeof avant.focus === 'function' && document.contains(avant)) avant.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (cache.liste && Date.now() - cache.t < 5 * 60 * 1000) return;
    let vivant = true;
    ProduitService.getAllProduits(token)
      .then((r) => {
        const liste = (Array.isArray(r?.data) ? r.data : []).filter((p) => !p.supprime_le);
        cache = { t: Date.now(), liste };
        if (vivant) setCatalogue(liste);
      })
      .catch(() => { if (vivant) setCatalogue([]); });
    return () => { vivant = false; };
  }, [token]);

  const suggestions = useMemo(() => {
    if (produit || !catalogue) return [];
    const m = mots(texte);
    if (!m.length) return [];
    return catalogue
      .filter((p) => { const t = norm(texteProduit(p)); return m.every((x) => t.includes(x)); })
      .sort((a, b) => (Number(a.quantite_stock) > 0) - (Number(b.quantite_stock) > 0) || String(a.nom).localeCompare(String(b.nom)))
      .slice(0, 8);
  }, [catalogue, texte, produit]);

  const choisir = (p) => {
    setProduit(p);
    setTexte(nomAvecModele(p));
    setOuvert(false);
  };
  const changerTexte = (v) => {
    setTexte(v);
    setProduit(null);
    setOuvert(true);
    setActif(0);
  };
  const onKeyDown = (e) => {
    if (!ouvert || !suggestions.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActif((i) => Math.min(i + 1, suggestions.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActif((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); choisir(suggestions[actif]); }
    else if (e.key === 'Escape') { e.preventDefault(); setOuvert(false); }
  };

  const enStock = produit ? Number(produit.quantite_stock) || 0 : 0;
  const pret = (produit || texte.trim()) && !envoi;

  const envoyer = async (e) => {
    e?.preventDefault();
    if (!pret) return;
    setEnvoi(true);
    setErreur('');
    try {
      const r = await DemandeProduitService.creer(token, {
        ...(produit ? { id_produit: produit.id_produit } : { libelle: texte.trim() }),
        quantite: parseInt(quantite, 10) || 1,
        nomclient: nomclient.trim() || null,
        telephone: telephone.trim() || null,
        note: note.trim() || null,
      });
      signalerDemandes();
      onNotee?.(r.message || 'Demande notée');
    } catch (err) {
      setErreur(err.message || "La demande n'a pas pu être notée");
      setEnvoi(false);
    }
  };

  return createPortal(
    <div className="vt vt-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <form ref={ref} className="vt-modal vt-modal--md dp-modal" role="dialog" aria-modal="true" aria-labelledby="dp-titre" onSubmit={envoyer}>
        {envoi && <div className="vt-busybar" />}
        <div className="vt-modal-head">
          <div className="vt-modal-titles">
            <h2 id="dp-titre" className="vt-modal-title">Noter une demande</h2>
            <p className="vt-modal-sub">Un client cherche un produit que vous n'avez pas : notez-le pour savoir quoi commander.</p>
          </div>
          <button type="button" className="vt-iconbtn" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>

        <div className="vt-modal-body dp-corps">
          <div className="vt-field dp-produit">
            <label htmlFor="dp-texte">Produit demandé</label>
            <div className="dp-recherche">
              <Search size={15} aria-hidden="true" />
              <input
                id="dp-texte" ref={champ} type="text" className="vt-input" autoComplete="off" spellCheck={false}
                placeholder="Nom, modèle ou marque (ex. rétroviseur CG125)"
                value={texte} maxLength={150}
                onChange={(e) => changerTexte(e.target.value)}
                onFocus={() => setOuvert(true)}
                onBlur={() => setTimeout(() => setOuvert(false), 150)}
                onKeyDown={onKeyDown}
                role="combobox" aria-expanded={ouvert && suggestions.length > 0} aria-controls="dp-liste" aria-autocomplete="list"
              />
              {texte && (
                <button type="button" className="vt-search-clear" onClick={() => { changerTexte(''); champ.current?.focus(); }} aria-label="Effacer">
                  <X size={14} />
                </button>
              )}
            </div>
            {ouvert && suggestions.length > 0 && (
              <ol id="dp-liste" className="dp-suggestions" role="listbox">
                {suggestions.map((p, i) => {
                  const st = Number(p.quantite_stock) || 0;
                  return (
                    <li key={p.id_produit} role="option" aria-selected={i === actif}
                        className={i === actif ? 'is-actif' : ''}
                        onMouseDown={(e) => { e.preventDefault(); choisir(p); }}
                        onMouseEnter={() => setActif(i)}>
                      <span className="dp-sug-num">{i + 1}</span>
                      <span className="dp-sug-nom">
                        <strong>{p.nom}</strong>
                        {(p.modele_nom || p.marque_nom) && <small>{[p.marque_nom, p.modele_nom].filter(Boolean).join(' · ')}</small>}
                      </span>
                      <span className={`dp-sug-stock ${st > 0 ? '' : 'is-rupture'}`}>{st > 0 ? `${st} en stock` : 'Rupture'}</span>
                    </li>
                  );
                })}
              </ol>
            )}
            {produit ? (
              <p className={`dp-aide ${enStock > 0 ? 'is-info' : ''}`}>
                {enStock > 0
                  ? <><Info size={14} /> Ce produit est en stock ({enStock}). La demande sera notée quand même.</>
                  : <>Produit du catalogue, en rupture. Miyo vous préviendra dès qu'il revient en stock.</>}
              </p>
            ) : texte.trim() && !(ouvert && suggestions.length) ? (
              <p className="dp-aide">Pas dans le catalogue : la demande est notée telle quelle. Vous pourrez la rattacher à un produit plus tard.</p>
            ) : null}
          </div>

          <div className="dp-ligne">
            <div className="vt-field dp-qte">
              <label htmlFor="dp-qte">Quantité</label>
              <input id="dp-qte" type="text" inputMode="numeric" className="vt-input" value={quantite}
                     onChange={(e) => setQuantite(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))} />
            </div>
            <div className="vt-field">
              <label htmlFor="dp-nom">Nom du client <span className="dp-facultatif">facultatif</span></label>
              <input id="dp-nom" type="text" className="vt-input" maxLength={150} value={nomclient} onChange={(e) => setNomclient(e.target.value)} />
            </div>
            <div className="vt-field">
              <label htmlFor="dp-tel">Téléphone <span className="dp-facultatif">facultatif</span></label>
              <input id="dp-tel" type="tel" className="vt-input" maxLength={30} placeholder="07 07 08 09 10" value={telephone} onChange={(e) => setTelephone(e.target.value)} />
            </div>
          </div>
          <p className="dp-aide">Avec son numéro, vous pourrez rappeler le client quand le produit arrive.</p>

          <div className="vt-field">
            <label htmlFor="dp-note">Note <span className="dp-facultatif">facultatif</span></label>
            <input id="dp-note" type="text" className="vt-input" maxLength={255} placeholder="Couleur, taille, prix proposé…" value={note} onChange={(e) => setNote(e.target.value)} />
          </div>

          {erreur && <div className="vt-error" role="alert"><AlertTriangle size={16} /><span>{erreur}</span></div>}
        </div>

        <div className="vt-modal-foot">
          <button type="button" className="vt-btn" onClick={onClose} disabled={envoi}>Annuler</button>
          <button type="submit" className="vt-btn vt-btn--primary" disabled={!pret}>
            {envoi ? <Loader size={16} className="vt-spin" /> : <ClipboardList size={16} />} Noter la demande
          </button>
        </div>
      </form>
    </div>,
    document.body
  );
}
