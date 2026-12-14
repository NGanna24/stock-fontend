// components/Entrepot/FicheProduitEntrepot.jsx
// Fiche d'un produit de l'entrepôt, en panneau à droite :
// stock (cartons + pièces), emplacement, prix, valeur, et l'historique de ce produit
// (entrées, sorties, transferts, inventaires), avec les actions directes.
import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDownToLine, ArrowUpFromLine, Edit, History, Loader, MapPin, Send, X } from 'lucide-react';
import { decomposerQuantite, fmtNum } from '../Transfert/TrModal';
import MouvementEntrepotService from '../../services/mouvementEntrepotService';
import './EntrepotGestion.css';

const num = (v) => Number(v || 0);
const fcfa = (v) => `${Math.round(num(v)).toLocaleString('fr-FR')} FCFA`;
const dateHeure = (v) => (v ? new Date(v).toLocaleString('fr-FR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—');

export default function FicheProduitEntrepot({ token, entrepotId, produit: p, onClose, onEntree, onSortie, onTransferer, onModifier, cle }) {
    const [mvts, setMvts] = useState(null);
    const [erreur, setErreur] = useState(null);

    useEffect(() => {
        let actif = true;
        setMvts(null);
        MouvementEntrepotService.list(token, entrepotId, { id_produit_entrepot: p.id_produit_entrepot, limit: 30 })
            .then((r) => { if (actif) setMvts(r?.mouvements || []); })
            .catch((e) => { if (actif) { setMvts([]); setErreur(e.message); } });
        return () => { actif = false; };
    }, [token, entrepotId, p.id_produit_entrepot, cle]);

    useEffect(() => {
        const echap = (e) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', echap);
        return () => document.removeEventListener('keydown', echap);
    }, [onClose]);

    const stock = num(p.quantite_stock);
    const min = num(p.quantite_minimale);
    const etat = stock <= 0 ? { cle: 'out', lib: 'Rupture' } : min > 0 && stock <= min ? { cle: 'low', lib: 'Stock bas' } : { cle: 'ok', lib: 'En stock' };
    const ou = [p.emplacement, p.rayon, p.etagere].filter(Boolean).join(' › ');
    const grandes = (p.unites_vente || []).filter((u) => num(u.quantite_base) > 1);

    return createPortal(
        <div className="eg-fiche-fond" onMouseDown={onClose}>
            <aside className="eg-fiche" role="dialog" aria-label={`Fiche de ${p.nom}`} onMouseDown={(e) => e.stopPropagation()}>
                <header className="eg-fiche-tete">
                    <div>
                        <h3>{p.nom}</h3>
                        {(p.marque_nom || p.modele_nom) && (
                            <p className="eg-fiche-mm">
                                {p.marque_nom && <span>Marque : <b>{p.marque_nom}</b></span>}
                                {p.modele_nom && <span>Modèle : <b>{p.modele_nom}</b></span>}
                            </p>
                        )}
                        <p>{p.categorie_nom || 'Sans catégorie'}</p>
                    </div>
                    <button className="eg-fermer" onClick={onClose} aria-label="Fermer la fiche"><X size={18} /></button>
                </header>

                <div className="eg-fiche-corps">
                    <section className="eg-stock">
                        <span className={`eg-etat eg-etat--${etat.cle}`}>{etat.lib}</span>
                        <strong>{decomposerQuantite(p, stock).texte}</strong>
                        {grandes.length > 0 && <small>soit {fmtNum(stock)} {p.unite_nom || ''}</small>}
                        <small>
                            {min > 0 ? `Minimum ${decomposerQuantite(p, min).texte}` : 'Pas de minimum'}
                            {num(p.quantite_maximale) > 0 ? ` · maximum ${decomposerQuantite(p, p.quantite_maximale).texte}` : ''}
                        </small>
                    </section>

                    <div className="eg-actions">
                        <button className="eg-act" onClick={onEntree}><ArrowDownToLine size={16} /> Entrée</button>
                        <button className="eg-act" onClick={onSortie} disabled={stock <= 0}><ArrowUpFromLine size={16} /> Sortie</button>
                        <button className="eg-act" onClick={onTransferer} disabled={stock <= 0}><Send size={16} /> Transférer</button>
                        <button className="eg-act" onClick={onModifier}><Edit size={16} /> Modifier</button>
                    </div>

                    <dl className="eg-infos">
                        <div><dt><MapPin size={13} /> Emplacement</dt><dd>{ou || 'Non rangé'}</dd></div>
                        <div><dt>Prix d'achat</dt><dd>{fcfa(p.prix_achat)} / {p.unite_nom || 'unité'}</dd></div>
                        <div><dt>Prix de vente</dt><dd>{fcfa(p.prix_vente)} / {p.unite_nom || 'unité'}</dd></div>
                        {grandes.map((u) => (
                            <div key={u.id_unite_vente || u.nom}><dt>{u.nom} ({fmtNum(u.quantite_base)})</dt><dd>{fcfa(u.prix_vente || num(p.prix_vente) * num(u.quantite_base))}</dd></div>
                        ))}
                        <div><dt>Valeur du stock</dt><dd>{fcfa(stock * num(p.prix_achat))}</dd></div>
                        {p.fournisseur_nom && <div><dt>Fournisseur</dt><dd>{p.fournisseur_nom}</dd></div>}
                    </dl>

                    <h4 className="eg-h4"><History size={15} /> Historique</h4>
                    {mvts === null ? <div className="eg-etat"><Loader className="tr-spin" size={16} /> Chargement…</div>
                        : erreur ? <p className="eg-note">{erreur}</p>
                        : mvts.length === 0 ? <p className="eg-note">Aucun mouvement pour ce produit.</p> : (
                            <ol className="eg-histo">
                                {mvts.map((m) => (
                                    <li key={m.id}>
                                        <span className={`eg-delta ${m.variation_base > 0 ? 'is-plus' : m.variation_base < 0 ? 'is-moins' : ''}`}>
                                            {m.sens === 'entree' ? '+' : m.sens === 'sortie' ? '−' : ''}{m.variation?.texte || fmtNum(Math.abs(m.variation_base))}
                                        </span>
                                        <span className="eg-h-txt">
                                            <strong>{m.type_libelle}</strong>
                                            <small>{m.notes || '—'}</small>
                                        </span>
                                        <span className="eg-h-date">{dateHeure(m.date)}<small>{m.auteur || ''}</small></span>
                                    </li>
                                ))}
                            </ol>
                        )}
                </div>
            </aside>
        </div>,
        document.body
    );
}
