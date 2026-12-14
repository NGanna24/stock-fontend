// components/Entrepot/MouvementManuel.jsx
// Entrée ou sortie de stock dans un entrepôt, en deux étapes :
//   1. cocher les produits (pour une sortie : seulement ceux qui ont du stock) ;
//   2. pour chacun, l'unité (pièce, carton…) et la quantité, puis :
//      - entrée : provenance, bon de livraison, note ;
//      - sortie : motif obligatoire (casse, perte ou vol, périmé…), note.
// Tout ou rien : si un produit pose problème (stock insuffisant…), rien n'est enregistré.
import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownToLine, ArrowUpFromLine, ChevronLeft, Loader, Search, Trash2, X, Box } from 'lucide-react';
import TrModal, { fmtNum, decomposerQuantite } from '../Transfert/TrModal';
import MouvementEntrepotService from '../../services/mouvementEntrepotService';
import { correspondRecherche } from '../../utils/recherche';
import '../Transfert/Transfert.css';
import './EntrepotGestion.css';

export const MOTIFS_SORTIE = [
    { id: 'casse', libelle: 'Casse' },
    { id: 'perte', libelle: 'Perte ou vol' },
    { id: 'perime', libelle: 'Périmé' },
    { id: 'vente', libelle: 'Vente directe' },
    { id: 'usage', libelle: 'Usage interne' },
    { id: 'don', libelle: 'Don' },
    { id: 'retour_fournisseur', libelle: 'Retour au fournisseur' },
    { id: 'autre', libelle: 'Autre' },
];

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const num = (v) => Number(v || 0);

// Unités : les plus grandes d'abord (carton…), l'unité de base en dernier
const unitesDe = (p) => [
    ...(p.unites_vente || [])
        .filter((u) => num(u.quantite_base) > 1)
        .map((u) => ({ id: String(u.id_unite_vente), nom: u.nom, base: num(u.quantite_base) }))
        .sort((a, b) => b.base - a.base),
    { id: '', nom: p.unite_nom || 'Unité', base: 1 },
];

export default function MouvementManuel({ token, entrepotId, sens, produits, idsInitiaux = [], onClose, onDone, onError }) {
    const entree = sens === 'entree';
    const parId = useMemo(() => new Map(produits.map((p) => [p.id_produit_entrepot, p])), [produits]);
    const [choix, setChoix] = useState(() => Object.fromEntries(idsInitiaux.filter((id) => parId.has(id)).map((id) => [id, true])));
    const [etape, setEtape] = useState(idsInitiaux.length ? 'quantites' : 'choix');
    const [lignes, setLignes] = useState(() => idsInitiaux.filter((id) => parId.has(id)).map((id) => ({ id, id_unite_vente: '', quantite: '' })));
    const [q, setQ] = useState('');
    const [motif, setMotif] = useState('');
    const [provenance, setProvenance] = useState('');
    const [bl, setBl] = useState('');
    const [notes, setNotes] = useState('');
    const [saving, setSaving] = useState(false);
    const [erreur, setErreur] = useState(null);

    const proposes = useMemo(() => produits.filter((p) => entree || num(p.quantite_stock) > 0), [produits, entree]);
    const visibles = useMemo(() => {
        const t = norm(q.trim());
        if (!t) return proposes;
        // Chaque mot compte séparément : « amortisseur cg125 »
        return proposes.filter((p) => correspondRecherche([p.nom, p.marque_nom, p.modele_nom, p.categorie_nom, p.emplacement, p.rayon], q));
    }, [proposes, q]);
    const nbChoisis = Object.keys(choix).length;

    const basculer = (id) => setChoix((prev) => {
        const n = { ...prev };
        if (n[id]) delete n[id]; else n[id] = true;
        return n;
    });

    const continuer = () => {
        const deja = new Map(lignes.map((l) => [l.id, l]));
        setLignes(proposes.filter((p) => choix[p.id_produit_entrepot])
            .map((p) => deja.get(p.id_produit_entrepot) || { id: p.id_produit_entrepot, id_unite_vente: '', quantite: '' }));
        setErreur(null);
        setEtape('quantites');
    };

    const maj = (id, champ, v) => { setLignes((ls) => ls.map((l) => (l.id === id ? { ...l, [champ]: v } : l))); setErreur(null); };
    const retirer = (id) => {
        setLignes((ls) => ls.filter((l) => l.id !== id));
        setChoix((prev) => { const n = { ...prev }; delete n[id]; return n; });
    };

    const calc = (l) => {
        const p = parId.get(l.id);
        const us = unitesDe(p);
        const u = us.find((x) => x.id === l.id_unite_vente) || us[us.length - 1];
        const total = num(l.quantite) * u.base;
        return { p, us, u, total, depasse: !entree && total > num(p.quantite_stock) };
    };

    const valider = async () => {
        if (lignes.length === 0) return setErreur('Aucun produit choisi');
        for (const l of lignes) {
            const { p, depasse } = calc(l);
            if (!(num(l.quantite) > 0)) return setErreur(`Indiquez la quantité pour « ${p.nom} »`);
            if (depasse) return setErreur(`Stock insuffisant pour « ${p.nom} » : ${decomposerQuantite(p, p.quantite_stock).texte} dans l'entrepôt`);
        }
        if (!entree && !motif) return setErreur('Choisissez le motif de la sortie');
        setSaving(true);
        setErreur(null);
        try {
            const items = lignes.map((l) => ({ id_produit_entrepot: l.id, id_unite_vente: l.id_unite_vente || null, quantite: num(l.quantite) }));
            const res = entree
                ? await MouvementEntrepotService.entree(token, entrepotId, { items, provenance: provenance.trim() || null, bon_livraison: bl.trim() || null, notes: notes.trim() || null })
                : await MouvementEntrepotService.sortie(token, entrepotId, { items, motif, notes: notes.trim() || null });
            onDone?.(res);
        } catch (e) {
            setErreur(e.message);
            onError?.(e.message);
        } finally {
            setSaving(false);
        }
    };

    const Icone = entree ? ArrowDownToLine : ArrowUpFromLine;
    const titre = entree ? 'Entrée de marchandise' : 'Sortie de stock';

    if (etape === 'quantites') {
        return (
            <TrModal wide onClose={() => !saving && onClose()} title={titre}
                     subtitle={entree ? 'Marchandise arrivée hors commande : le stock augmente' : 'Le stock diminue : le motif reste dans les mouvements'}
                     footer={(
                         <>
                             <button className="tr-btn" onClick={() => setEtape('choix')} disabled={saving}><ChevronLeft size={15} /> Produits</button>
                             <button className="tr-btn tr-btn--primary" onClick={valider} disabled={saving || lignes.length === 0}>
                                 {saving ? <Loader className="tr-spin" size={15} /> : <Icone size={15} />}
                                 {entree ? `Enregistrer l'entrée (${lignes.length})` : `Enregistrer la sortie (${lignes.length})`}
                             </button>
                         </>
                     )}>
                {erreur && <div className="tr-alert tr-alert--err" role="alert"><AlertTriangle size={16} /><span>{erreur}</span></div>}

                <div className="trl-list">
                    <div className="trl-row trl-head"><span>N°</span><span>Produit</span><span>Unité</span><span>Quantité</span><span /></div>
                    {lignes.map((l, i) => {
                        const { p, us, u, total, depasse } = calc(l);
                        return (
                            <div key={l.id} className={`trl-row ${depasse ? 'is-over' : ''}`}>
                                <span className="trl-n">{i + 1}</span>
                                <div className="trl-prod">
                                    <b>{p.nom}</b>
                                    {(p.marque_nom || p.modele_nom) && <small className="trl-mm">{[p.marque_nom, p.modele_nom].filter(Boolean).join(' · ')}</small>}
                                    <small>En stock : {decomposerQuantite(p, p.quantite_stock).texte}</small>
                                </div>
                                <select className="tr-input" value={l.id_unite_vente} onChange={(e) => maj(l.id, 'id_unite_vente', e.target.value)}
                                        disabled={saving} aria-label={`Unité pour ${p.nom}`}>
                                    {us.map((x) => <option key={x.id} value={x.id}>{x.nom}{x.base > 1 ? ` (${fmtNum(x.base)})` : ''}</option>)}
                                </select>
                                <div className="trl-qte">
                                    <input className="tr-input" type="number" min="0" step="any" placeholder="0" value={l.quantite}
                                           onChange={(e) => maj(l.id, 'quantite', e.target.value)} disabled={saving}
                                           aria-label={`Quantité pour ${p.nom}`} autoFocus={i === 0} />
                                    {u.base > 1 && num(l.quantite) > 0 && <small>= {fmtNum(total)} {p.unite_nom || ''}</small>}
                                </div>
                                <button className="tr-btn trl-del" onClick={() => retirer(l.id)} disabled={saving} aria-label={`Retirer ${p.nom}`}>
                                    <Trash2 size={15} />
                                </button>
                            </div>
                        );
                    })}
                </div>

                <div className="eg-champs">
                    {entree ? (
                        <>
                            <div className="tr-field">
                                <label className="tr-lbl" htmlFor="mm-prov">Provenance (facultatif)</label>
                                <input id="mm-prov" className="tr-input" value={provenance} onChange={(e) => setProvenance(e.target.value)}
                                       maxLength={120} disabled={saving} placeholder="Ex : fournisseur, autre dépôt…" />
                            </div>
                            <div className="tr-field">
                                <label className="tr-lbl" htmlFor="mm-bl">N° du bon de livraison (facultatif)</label>
                                <input id="mm-bl" className="tr-input" value={bl} onChange={(e) => setBl(e.target.value)} maxLength={50} disabled={saving} />
                            </div>
                        </>
                    ) : (
                        <div className="tr-field">
                            <label className="tr-lbl" htmlFor="mm-motif">Motif <em>*</em></label>
                            <select id="mm-motif" className="tr-input" value={motif} onChange={(e) => { setMotif(e.target.value); setErreur(null); }} disabled={saving}>
                                <option value="">Choisir le motif…</option>
                                {MOTIFS_SORTIE.map((m) => <option key={m.id} value={m.id}>{m.libelle}</option>)}
                            </select>
                        </div>
                    )}
                    <div className="tr-field eg-champ-large">
                        <label className="tr-lbl" htmlFor="mm-notes">Note (facultatif)</label>
                        <input id="mm-notes" className="tr-input" value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} disabled={saving}
                               placeholder={entree ? 'Ex : arrivage du camion de lundi' : 'Ex : cartons mouillés pendant la pluie'} />
                    </div>
                </div>
            </TrModal>
        );
    }

    return (
        <TrModal wide onClose={onClose} title={titre}
                 subtitle={entree ? 'Cochez les produits qui arrivent dans l’entrepôt' : 'Cochez les produits qui sortent de l’entrepôt'}
                 footer={(
                     <>
                         <button className="tr-btn" onClick={onClose}>Annuler</button>
                         <button className="tr-btn tr-btn--primary" disabled={nbChoisis === 0} onClick={continuer}>
                             Continuer{nbChoisis > 0 ? ` (${nbChoisis})` : ''}
                         </button>
                     </>
                 )}>
            <div className="trx-search trp-search">
                <Search size={15} />
                <input type="text" placeholder="Nom, marque, modèle, emplacement…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
                {q && <button className="trx-clear" onClick={() => setQ('')} aria-label="Effacer la recherche"><X size={14} /></button>}
            </div>
            {visibles.length === 0 ? (
                <div className="trx-state trx-state--empty">
                    <Box size={28} />
                    <strong>{proposes.length === 0 ? (entree ? 'Aucun produit dans cet entrepôt' : 'Aucun produit en stock') : 'Aucun résultat'}</strong>
                </div>
            ) : (
                <div className="trp-list" role="list">
                    {visibles.map((p) => (
                        <label key={p.id_produit_entrepot} className={`trp-row ${choix[p.id_produit_entrepot] ? 'is-checked' : ''}`} role="listitem">
                            <input type="checkbox" checked={!!choix[p.id_produit_entrepot]} onChange={() => basculer(p.id_produit_entrepot)} />
                            <span className="trp-name">
                                <strong>{p.nom}</strong>
                                {(p.marque_nom || p.modele_nom) && <small className="trl-mm">{[p.marque_nom, p.modele_nom].filter(Boolean).join(' · ')}</small>}
                                <small>{[p.emplacement, p.rayon, p.etagere].filter(Boolean).join(' › ') || 'Non rangé'}</small>
                            </span>
                            <span className="trp-stock">{decomposerQuantite(p, p.quantite_stock).texte}</span>
                        </label>
                    ))}
                </div>
            )}
        </TrModal>
    );
}
