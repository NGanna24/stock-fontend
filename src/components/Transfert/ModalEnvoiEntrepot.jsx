// components/Transfert/ModalEnvoiEntrepot.jsx
// Envoi de produits de MON MAGASIN vers un entrepôt, en deux étapes :
//   1. choisir l'entrepôt et cocher les produits du magasin (en stock) ;
//   2. indiquer l'unité et la quantité de chacun, puis envoyer (tout ou rien).
// Mon entrepôt : le stock bouge tout de suite. Entrepôt dont je suis membre :
// l'envoi attend l'approbation de son propriétaire (rien ne bouge avant).
// Le produit est ajouté au produit identique de l'entrepôt, ou créé s'il n'y est pas.
import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ChevronLeft, Loader, Search, Send, Store, Trash2, X } from 'lucide-react';
import TrModal, { fmtNum, decomposerQuantite } from './TrModal';
import TransfertStockService from '../../services/transfertStockService';
import './Transfert.css';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const num = (v) => Number(v || 0);
const estProprio = (ent) => ent?.role_membre === 'proprietaire';

// Unités de vente d'abord (la plus grande en premier), unité de base en dernier
const unitesDe = (p) => [
    ...(p.unites_vente || [])
        .filter((u) => num(u.quantite_base) > 1)
        .map((u) => ({ id: String(u.id_unite_vente), nom: u.nom, base: num(u.quantite_base) || 1 }))
        .sort((a, b) => b.base - a.base),
    { id: '', nom: `${p.unite_nom || 'Unité'} (base)`, base: 1, estBase: true },
];

export default function ModalEnvoiEntrepot({ token, entrepots, entrepotInitial, onClose, onCreated, onError }) {
    const [idEntrepot, setIdEntrepot] = useState(String(entrepotInitial || entrepots[0]?.id_entrepot || ''));
    const [produits, setProduits] = useState([]);
    const [loading, setLoading] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [q, setQ] = useState('');
    const [choix, setChoix] = useState({});       // { [id_produit]: true }
    const [etape, setEtape] = useState('choix');  // 'choix' | 'quantites'
    const [lignes, setLignes] = useState([]);     // [{ id, id_unite_vente, quantite }]
    const [motif, setMotif] = useState('');
    const [saving, setSaving] = useState(false);

    const entrepot = entrepots.find((e) => String(e.id_entrepot) === idEntrepot);
    const proprio = estProprio(entrepot);

    useEffect(() => {
        if (!idEntrepot) return undefined;
        let annule = false;
        setLoading(true);
        setErreur(null);
        setChoix({});
        (async () => {
            try {
                const res = await TransfertStockService.produitsAEnvoyer(token, idEntrepot);
                if (!annule) setProduits(res?.produits || []);
            } catch (err) {
                if (!annule) {
                    setProduits([]);
                    setErreur(err.message || 'Impossible de charger les produits du magasin');
                }
            } finally {
                if (!annule) setLoading(false);
            }
        })();
        return () => { annule = true; };
    }, [token, idEntrepot]);

    const parId = useMemo(() => new Map(produits.map((p) => [p.id_produit, p])), [produits]);

    const visibles = useMemo(() => {
        const t = norm(q.trim());
        if (!t) return produits;
        return produits.filter((p) =>
            norm([p.nom, p.marque_nom, p.modele_nom, p.categorie_nom].filter(Boolean).join(' ')).includes(t));
    }, [produits, q]);

    const nbChoisis = Object.keys(choix).length;
    const basculer = (id) => setChoix((prev) => {
        const n = { ...prev };
        if (n[id]) delete n[id]; else n[id] = true;
        return n;
    });
    const toutCocher = visibles.length > 0 && visibles.every((p) => choix[p.id_produit]);
    const basculerTout = () => setChoix((prev) => {
        const n = { ...prev };
        visibles.forEach((p) => {
            if (toutCocher) delete n[p.id_produit];
            else n[p.id_produit] = true;
        });
        return n;
    });

    const continuer = () => {
        setLignes(produits
            .filter((p) => choix[p.id_produit])
            .map((p) => ({ id: p.id_produit, id_unite_vente: '', quantite: '' })));
        setErreur(null);
        setEtape('quantites');
    };

    const maj = (id, champ, valeur) => {
        setLignes((ls) => ls.map((l) => (l.id === id ? { ...l, [champ]: valeur } : l)));
        setErreur(null);
    };
    const retirer = (id) => {
        setLignes((ls) => ls.filter((l) => l.id !== id));
        setChoix((prev) => { const n = { ...prev }; delete n[id]; return n; });
    };

    const calc = (l) => {
        const p = parId.get(l.id);
        const u = unitesDe(p).find((x) => x.id === l.id_unite_vente) || unitesDe(p)[unitesDe(p).length - 1];
        const totalBase = num(l.quantite) * u.base;
        return { p, u, totalBase, depasse: totalBase > num(p.quantite_stock) };
    };

    const envoyer = async () => {
        if (lignes.length === 0) return setErreur('Aucun produit à envoyer');
        for (const l of lignes) {
            const { p, depasse } = calc(l);
            if (!(num(l.quantite) > 0)) return setErreur(`Indiquez la quantité pour « ${p.nom} »`);
            if (depasse) return setErreur(`Stock insuffisant pour « ${p.nom} » : ${decomposerQuantite(p, p.quantite_stock).texte} dans le magasin`);
        }
        setSaving(true);
        setErreur(null);
        try {
            const res = await TransfertStockService.createVersEntrepot(token, idEntrepot, {
                items: lignes.map((l) => ({
                    id_produit: l.id,
                    id_unite_vente: l.id_unite_vente || null,
                    quantite: num(l.quantite),
                })),
                motif: motif.trim() || null,
            });
            onCreated?.(res);
        } catch (err) {
            setErreur(err.message || "Erreur lors de l'envoi vers l'entrepôt");
            onError?.(err.message || "Erreur lors de l'envoi vers l'entrepôt");
        } finally {
            setSaving(false);
        }
    };

    /* ---------- Étape 2 : quantités ---------- */
    if (etape === 'quantites') {
        return (
            <TrModal
                wide
                onClose={() => !saving && onClose()}
                title={`Envoyer vers ${entrepot?.nom || "l'entrepôt"}`}
                subtitle={`${lignes.length} produit(s) du magasin`}
                footer={
                    <>
                        <button className="tr-btn" onClick={() => setEtape('choix')} disabled={saving}>
                            <ChevronLeft size={15} /> Retour
                        </button>
                        <button className="tr-btn tr-btn--primary" onClick={envoyer} disabled={saving || lignes.length === 0}>
                            {saving ? <Loader className="tr-spin" size={15} /> : <Send size={15} />}
                            {proprio ? `Envoyer ${lignes.length} produit(s)` : `Demander l'envoi (${lignes.length})`}
                        </button>
                    </>
                }
            >
                {erreur && (
                    <div className="tr-alert tr-alert--err" role="alert">
                        <AlertTriangle size={16} /><span>{erreur}</span>
                    </div>
                )}

                <div className="tr-info">
                    {proprio
                        ? "C'est votre entrepôt : le stock quitte le magasin et arrive dans l'entrepôt dès l'envoi."
                        : `Vous êtes membre : rien ne bouge tant que ${entrepot?.proprietaire_nom || 'le propriétaire'} n'a pas approuvé l'envoi.`}
                    {' '}Un produit déjà présent dans l'entrepôt est complété ; sinon il y est créé.
                </div>

                <div className="trl-list">
                    <div className="trl-row trl-head">
                        <span>N°</span><span>Produit</span><span>Unité</span><span>Quantité</span><span />
                    </div>
                    {lignes.map((l, i) => {
                        const { p, u, totalBase, depasse } = calc(l);
                        return (
                            <div key={l.id} className={`trl-row ${depasse ? 'is-over' : ''}`}>
                                <span className="trl-n">{i + 1}</span>
                                <div className="trl-prod">
                                    <b>{p.nom}</b>
                                    {p.modele_nom && <small className="trl-mm">{p.modele_nom}</small>}
                                    <small>
                                        Magasin : {decomposerQuantite(p, p.quantite_stock).texte}
                                        {' · '}
                                        {p.existe_dans_entrepot
                                            ? `Entrepôt : ${fmtNum(p.stock_entrepot)} ${p.unite_nom || ''}`
                                            : "Nouveau dans l'entrepôt"}
                                    </small>
                                </div>
                                <select
                                    className="tr-input"
                                    value={l.id_unite_vente}
                                    onChange={(e) => maj(l.id, 'id_unite_vente', e.target.value)}
                                    disabled={saving}
                                    aria-label={`Unité pour ${p.nom}`}
                                >
                                    {unitesDe(p).map((x) => (
                                        <option key={x.id} value={x.id}>{x.nom}{x.base > 1 ? ` (${fmtNum(x.base)})` : ''}</option>
                                    ))}
                                </select>
                                <div className="trl-qte">
                                    <input
                                        className="tr-input"
                                        type="number"
                                        min="0"
                                        step="any"
                                        placeholder="0"
                                        value={l.quantite}
                                        onChange={(e) => maj(l.id, 'quantite', e.target.value)}
                                        disabled={saving}
                                        aria-label={`Quantité pour ${p.nom}`}
                                    />
                                    {u.base > 1 && num(l.quantite) > 0 && (
                                        <small>= {fmtNum(totalBase)} {p.unite_nom || ''}</small>
                                    )}
                                </div>
                                <button className="tr-btn trl-del" onClick={() => retirer(l.id)} disabled={saving}
                                        title="Retirer" aria-label={`Retirer ${p.nom}`}>
                                    <Trash2 size={15} />
                                </button>
                            </div>
                        );
                    })}
                </div>

                <div className="tr-field" style={{ marginTop: 12 }}>
                    <label className="tr-lbl" htmlFor="tre-motif">Motif (facultatif)</label>
                    <input id="tre-motif" className="tr-input" value={motif} onChange={(e) => setMotif(e.target.value)}
                           maxLength={200} disabled={saving} placeholder="Ex : trop de stock au magasin" />
                </div>
            </TrModal>
        );
    }

    /* ---------- Étape 1 : entrepôt + produits ---------- */
    return (
        <TrModal
            wide
            onClose={onClose}
            title="Envoyer vers un entrepôt"
            subtitle="Choisissez l'entrepôt puis cochez les produits du magasin à y envoyer"
            footer={
                <>
                    <button className="tr-btn" onClick={onClose}>Annuler</button>
                    <button className="tr-btn tr-btn--primary" disabled={nbChoisis === 0} onClick={continuer}>
                        Continuer{nbChoisis > 0 ? ` (${nbChoisis})` : ''}
                    </button>
                </>
            }
        >
            <div className="tr-field">
                <label className="tr-lbl" htmlFor="tre-ent">Entrepôt de destination</label>
                <select id="tre-ent" className="tr-input" value={idEntrepot} onChange={(e) => setIdEntrepot(e.target.value)}>
                    {entrepots.map((e) => (
                        <option key={e.id_entrepot} value={e.id_entrepot}>
                            {e.nom}{estProprio(e) ? ' (mon entrepôt)' : ''}
                        </option>
                    ))}
                </select>
                {entrepot && (
                    <span className="trp-hint">
                        {proprio
                            ? "C'est votre entrepôt : l'envoi sera appliqué immédiatement."
                            : `Vous êtes membre : l'envoi devra être approuvé par ${entrepot.proprietaire_nom || 'le propriétaire'}.`}
                    </span>
                )}
            </div>

            <div className="trx-search trp-search">
                <Search size={15} />
                <input type="text" placeholder="Rechercher un produit du magasin…" value={q}
                       onChange={(e) => setQ(e.target.value)} autoFocus />
                {q && (
                    <button className="trx-clear" onClick={() => setQ('')} aria-label="Effacer la recherche">
                        <X size={14} />
                    </button>
                )}
            </div>

            {erreur && (
                <div className="tr-alert tr-alert--err" role="alert">
                    <AlertTriangle size={16} /><span>{erreur}</span>
                </div>
            )}

            {loading ? (
                <div className="trx-state"><Loader className="tr-spin" size={18} /> Chargement des produits du magasin…</div>
            ) : visibles.length === 0 ? (
                <div className="trx-state trx-state--empty">
                    <Store size={28} />
                    <strong>{produits.length === 0 ? 'Aucun produit en stock dans le magasin' : 'Aucun résultat'}</strong>
                </div>
            ) : (
                <div className="trp-list" role="list">
                    <label className="trp-row trp-row--head">
                        <input type="checkbox" checked={toutCocher} onChange={basculerTout} />
                        <span>{toutCocher ? 'Tout décocher' : 'Tout cocher'} ({visibles.length})</span>
                        <span className="trp-stock">Stock magasin</span>
                    </label>
                    {visibles.map((p) => (
                        <label key={p.id_produit} className={`trp-row ${choix[p.id_produit] ? 'is-checked' : ''}`} role="listitem">
                            <input type="checkbox" checked={!!choix[p.id_produit]} onChange={() => basculer(p.id_produit)} />
                            <span className="trp-name">
                                <strong>{p.nom}</strong>
                                <small>
                                    {[p.marque_nom, p.modele_nom].filter(Boolean).join(' · ')}
                                    {(p.marque_nom || p.modele_nom) ? ' · ' : ''}
                                    {p.existe_dans_entrepot ? "Déjà dans l'entrepôt" : "Sera créé dans l'entrepôt"}
                                </small>
                            </span>
                            <span className="trp-stock">
                                {fmtNum(p.quantite_stock)} {p.unite_symbole || p.unite_nom || ''}
                            </span>
                        </label>
                    ))}
                </div>
            )}
        </TrModal>
    );
}
