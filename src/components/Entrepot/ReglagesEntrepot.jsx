// components/Entrepot/ReglagesEntrepot.jsx
// Réglages d'un entrepôt, en 3 parties :
//   Informations (nom, ville, adresse) · Code d'accès (copier, en créer un nouveau) · Membres.
// Propriétaire : il modifie, crée un nouveau code et retire des membres.
// Membre : il consulte et peut quitter l'entrepôt.
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Copy, Crown, KeyRound, Loader, LogOut, RefreshCw, Save, Store, UserMinus, Users } from 'lucide-react';
import TrModal, { fmtDate } from '../Transfert/TrModal';
import EntrepotService from '../../services/entrepotService';
import '../Transfert/Transfert.css';
import './EntrepotGestion.css';

const PARTIES = [
    { id: 'infos', titre: 'Informations', icone: Store },
    { id: 'code', titre: "Code d'accès", icone: KeyRound },
    { id: 'membres', titre: 'Membres', icone: Users },
];

export default function ReglagesEntrepot({ token, entrepot, estProprietaire, partieInitiale = 'infos', onClose, onSaved, onQuitte, onToast }) {
    const [partie, setPartie] = useState(partieInitiale);
    const [form, setForm] = useState({ nom: entrepot.nom || '', ville: entrepot.ville || '', adresse: entrepot.adresse || '' });
    const [code, setCode] = useState(entrepot.code_acces || '');
    const [membres, setMembres] = useState(null);
    const [occupe, setOccupe] = useState(false);
    const [erreur, setErreur] = useState(null);
    const [confirmation, setConfirmation] = useState(null); // { type: 'code' | 'retirer' | 'quitter', membre? }

    const id = entrepot.id_entrepot;

    useEffect(() => {
        if (partie !== 'membres' || membres) return undefined;
        let actif = true;
        EntrepotService.getMembres(token, id)
            .then((r) => { if (actif) setMembres(r?.data || []); })
            .catch((e) => { if (actif) { setMembres([]); setErreur(e.message); } });
        return () => { actif = false; };
    }, [partie, membres, token, id]);

    const action = async (fn) => {
        setOccupe(true);
        setErreur(null);
        try {
            await fn();
        } catch (e) {
            setErreur(e.message || 'Une erreur est survenue');
        } finally {
            setOccupe(false);
            setConfirmation(null);
        }
    };

    const enregistrer = () => action(async () => {
        if (!form.nom.trim()) throw new Error("Le nom de l'entrepôt est obligatoire");
        const r = await EntrepotService.update(token, id, { nom: form.nom.trim(), ville: form.ville.trim(), adresse: form.adresse.trim() });
        onToast?.('success', 'Entrepôt mis à jour');
        onSaved?.(r?.data);
    });

    const nouveauCode = () => action(async () => {
        const r = await EntrepotService.regenererCode(token, id);
        setCode(r?.data?.code_acces || '');
        onToast?.('success', "Nouveau code d'accès créé : l'ancien ne marche plus");
        onSaved?.({ ...entrepot, code_acces: r?.data?.code_acces });
    });

    const retirer = (m) => action(async () => {
        await EntrepotService.retirerMembre(token, id, m.id_membre);
        setMembres((liste) => (liste || []).filter((x) => x.id_membre !== m.id_membre));
        onToast?.('success', `${m.fullname} n'a plus accès à l'entrepôt`);
    });

    const quitter = () => action(async () => {
        await EntrepotService.quitter(token, id);
        onToast?.('success', `Vous avez quitté ${entrepot.nom}`);
        onQuitte?.();
    });

    const copier = async () => {
        try {
            await navigator.clipboard.writeText(code);
            onToast?.('success', "Code d'accès copié");
        } catch {
            onToast?.('error', 'Copie impossible : sélectionnez le code à la main');
        }
    };

    const pied = partie === 'infos' && estProprietaire ? (
        <>
            <button className="tr-btn" onClick={onClose} disabled={occupe}>Fermer</button>
            <button className="tr-btn tr-btn--primary" onClick={enregistrer} disabled={occupe}>
                {occupe ? <Loader className="tr-spin" size={15} /> : <Save size={15} />} Enregistrer
            </button>
        </>
    ) : <button className="tr-btn" onClick={onClose} disabled={occupe}>Fermer</button>;

    return (
        <TrModal wide onClose={() => !occupe && onClose()} title={`Réglages de ${entrepot.nom}`}
                 subtitle={estProprietaire ? 'Vous êtes le propriétaire de cet entrepôt' : `Propriétaire : ${entrepot.proprietaire_nom || '—'}`}
                 footer={pied}>
            <nav className="eg-seg" role="tablist" aria-label="Réglages">
                {PARTIES.map((p) => {
                    const Icone = p.icone;
                    return (
                        <button key={p.id} type="button" role="tab" aria-selected={partie === p.id}
                                className={partie === p.id ? 'is-on' : ''} onClick={() => { setPartie(p.id); setConfirmation(null); setErreur(null); }}>
                            <Icone size={15} /> {p.titre}
                        </button>
                    );
                })}
            </nav>

            {erreur && <div className="tr-alert tr-alert--err" role="alert"><AlertTriangle size={16} /><span>{erreur}</span></div>}

            {partie === 'infos' && (
                <div className="eg-form">
                    <div className="tr-field">
                        <label className="tr-lbl" htmlFor="eg-nom">Nom de l'entrepôt <em>*</em></label>
                        <input id="eg-nom" className="tr-input" value={form.nom} maxLength={150} disabled={!estProprietaire || occupe}
                               onChange={(e) => setForm({ ...form, nom: e.target.value })} />
                    </div>
                    <div className="tr-field">
                        <label className="tr-lbl" htmlFor="eg-ville">Ville</label>
                        <input id="eg-ville" className="tr-input" value={form.ville} maxLength={100} disabled={!estProprietaire || occupe}
                               onChange={(e) => setForm({ ...form, ville: e.target.value })} placeholder="Ex : Abengourou" />
                    </div>
                    <div className="tr-field">
                        <label className="tr-lbl" htmlFor="eg-adresse">Adresse</label>
                        <input id="eg-adresse" className="tr-input" value={form.adresse} maxLength={255} disabled={!estProprietaire || occupe}
                               onChange={(e) => setForm({ ...form, adresse: e.target.value })} placeholder="Quartier, rue, repère…" />
                    </div>
                    {!estProprietaire && <p className="eg-note">Seul le propriétaire peut modifier ces informations.</p>}
                </div>
            )}

            {partie === 'code' && (
                <div className="eg-form">
                    <p className="eg-note">Un autre compte Miyo saisit ce code (« Rejoindre un entrepôt ») pour devenir membre de {entrepot.nom}.</p>
                    <div className="eg-code">
                        <span>{code || '—'}</span>
                        <button type="button" className="tr-btn tr-btn--sm" onClick={copier} disabled={!code}><Copy size={14} /> Copier</button>
                    </div>
                    {estProprietaire && (confirmation?.type === 'code' ? (
                        <div className="tr-alert" role="alert">
                            <AlertTriangle size={16} />
                            <span>L'ancien code ne marchera plus. Les membres actuels gardent leur accès. Continuer ?</span>
                            <span className="eg-confirm">
                                <button className="tr-btn tr-btn--sm" onClick={() => setConfirmation(null)} disabled={occupe}>Non</button>
                                <button className="tr-btn tr-btn--sm tr-btn--primary" onClick={nouveauCode} disabled={occupe}><Check size={14} /> Oui, nouveau code</button>
                            </span>
                        </div>
                    ) : (
                        <button type="button" className="tr-btn" onClick={() => setConfirmation({ type: 'code' })}>
                            <RefreshCw size={15} /> Créer un nouveau code
                        </button>
                    ))}
                    {estProprietaire && <p className="eg-note">À faire si le code a circulé chez des personnes qui ne doivent pas rejoindre l'entrepôt.</p>}
                </div>
            )}

            {partie === 'membres' && (
                membres === null ? <div className="eg-etat"><Loader className="tr-spin" size={18} /> Chargement des membres…</div> : (
                    <>
                        <ol className="eg-membres">
                            {membres.map((m, i) => {
                                const proprio = m.role_membre === 'proprietaire';
                                const enConfirmation = confirmation?.type === 'retirer' && confirmation.membre.id_membre === m.id_membre;
                                return (
                                    <li key={m.id_membre}>
                                        <span className="eg-n">{i + 1}</span>
                                        <span className="eg-m-txt">
                                            <strong>{m.fullname}</strong>
                                            <small>{m.telephone || '—'} · membre depuis le {fmtDate(m.date_ajout)}</small>
                                        </span>
                                        {proprio ? <span className="eg-tag eg-tag--brand"><Crown size={12} /> Propriétaire</span> : <span className="eg-tag">Membre</span>}
                                        {estProprietaire && !proprio && (enConfirmation ? (
                                            <span className="eg-confirm">
                                                <button className="tr-btn tr-btn--sm" onClick={() => setConfirmation(null)} disabled={occupe}>Non</button>
                                                <button className="tr-btn tr-btn--sm tr-btn--danger" onClick={() => retirer(m)} disabled={occupe}>Retirer</button>
                                            </span>
                                        ) : (
                                            <button className="tr-btn tr-btn--sm" onClick={() => setConfirmation({ type: 'retirer', membre: m })}
                                                    title={`Retirer ${m.fullname}`}>
                                                <UserMinus size={14} /> Retirer
                                            </button>
                                        ))}
                                    </li>
                                );
                            })}
                        </ol>
                        {estProprietaire && <p className="eg-note">Un membre retiré n'a plus accès à l'entrepôt. Pour qu'il revienne, il doit saisir à nouveau le code d'accès.</p>}
                        {!estProprietaire && (confirmation?.type === 'quitter' ? (
                            <div className="tr-alert" role="alert">
                                <AlertTriangle size={16} />
                                <span>Vous n'aurez plus accès à {entrepot.nom}. Il faudra le code d'accès pour revenir.</span>
                                <span className="eg-confirm">
                                    <button className="tr-btn tr-btn--sm" onClick={() => setConfirmation(null)} disabled={occupe}>Rester</button>
                                    <button className="tr-btn tr-btn--sm tr-btn--danger" onClick={quitter} disabled={occupe}>Quitter</button>
                                </span>
                            </div>
                        ) : (
                            <button type="button" className="tr-btn eg-quitter" onClick={() => setConfirmation({ type: 'quitter' })}>
                                <LogOut size={15} /> Quitter l'entrepôt
                            </button>
                        ))}
                    </>
                )
            )}
        </TrModal>
    );
}
