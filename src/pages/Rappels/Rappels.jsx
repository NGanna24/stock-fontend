// pages/Rappels/Rappels.jsx
//
// Rappels : les tâches à ne pas oublier (« payer le loyer », « appeler le fournisseur »).
//   - à l'heure choisie, une notification arrive sur le téléphone de la personne concernée ;
//   - un rappel peut revenir chaque jour, chaque semaine ou chaque mois : « Fait » le passe à la fois suivante ;
//   - le patron peut confier un rappel à un employé ; un employé voit les siens.
// Tout le monde dans la boutique y a accès.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Plus, X, AlertTriangle, AlarmClock, Check, Pencil, Trash2, Clock, Repeat, User, RefreshCw, Loader,
} from 'lucide-react';
import { useUser } from '../../context/AuthContext';
import RappelService, { EVENEMENT_RAPPELS, signalerRappels } from '../../services/rappelService';
import '../Ventes/Ventes.css';
import './Rappels.css';

// ============================================================
// AIDES (dates en heure locale)
// ============================================================
const pad = (n) => String(n).padStart(2, '0');
const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const JOURS_LONG = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const REPETITIONS = [
  { id: 'aucune', label: 'Une seule fois' },
  { id: 'jour', label: 'Chaque jour' },
  { id: 'semaine', label: 'Chaque semaine' },
  { id: 'mois', label: 'Chaque mois' },
];
const LIB_REPETITION = { jour: 'Chaque jour', semaine: 'Chaque semaine', mois: 'Chaque mois' };

const versChamp = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const heureDe = (d) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const debutJour = (d) => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const ecartJours = (d) => Math.round((debutJour(d) - debutJour(new Date())) / 86400000);

/** « aujourd'hui à 18:00 », « demain à 08:00 », « lun. 22/12 à 09:00 » */
const quand = (v) => {
  const d = new Date(v);
  if (isNaN(d)) return '';
  const j = ecartJours(d);
  const h = heureDe(d);
  if (j === 0) return `aujourd'hui à ${h}`;
  if (j === 1) return `demain à ${h}`;
  if (j === -1) return `hier à ${h}`;
  return `${JOURS[d.getDay()]} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}${d.getFullYear() !== new Date().getFullYear() ? `/${d.getFullYear()}` : ''} à ${h}`;
};

/** Raccourcis : dans 1 heure, ce soir, demain matin, lundi matin */
const raccourcis = () => {
  const now = new Date();
  const liste = [];
  const dans1h = new Date(now.getTime() + 60 * 60000);
  dans1h.setSeconds(0, 0);
  liste.push({ label: 'Dans 1 heure', date: dans1h });
  const soir = new Date(now); soir.setHours(18, 0, 0, 0);
  if (soir > now) liste.push({ label: 'Ce soir 18 h', date: soir });
  const demain = new Date(now); demain.setDate(demain.getDate() + 1); demain.setHours(8, 0, 0, 0);
  liste.push({ label: 'Demain 8 h', date: demain });
  const lundi = new Date(now); lundi.setDate(lundi.getDate() + ((8 - lundi.getDay()) % 7 || 7)); lundi.setHours(8, 0, 0, 0);
  if (ecartJours(lundi) > 1) liste.push({ label: 'Lundi 8 h', date: lundi });
  return liste;
};

// ============================================================
// MODAL
// ============================================================
let lockDepth = 0;
const lockScroll = () => { if (lockDepth++ === 0) document.body.style.overflow = 'hidden'; };
const unlockScroll = () => { lockDepth = Math.max(0, lockDepth - 1); if (lockDepth === 0) document.body.style.overflow = ''; };

function Fenetre({ titre, sous, onClose, children, pied, busy }) {
  const ref = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    const avant = document.activeElement;
    lockScroll();
    const onKey = (e) => { if (e.key === 'Escape' && !e.defaultPrevented) onCloseRef.current?.(); };
    document.addEventListener('keydown', onKey);
    return () => {
      unlockScroll();
      document.removeEventListener('keydown', onKey);
      if (avant && typeof avant.focus === 'function' && document.contains(avant)) avant.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <div className="vt vt-overlay" onMouseDown={(e) => { if (e.target === e.currentTarget) onCloseRef.current?.(); }}>
      <div ref={ref} className="vt-modal vt-modal--md rpl-modal" role="dialog" aria-modal="true" aria-labelledby="rpl-fen-titre">
        {busy && <div className="vt-busybar" />}
        <div className="vt-modal-head">
          <div className="vt-modal-titles">
            <h2 id="rpl-fen-titre" className="vt-modal-title">{titre}</h2>
            {sous && <p className="vt-modal-sub">{sous}</p>}
          </div>
          <button type="button" className="vt-iconbtn" onClick={onClose} aria-label="Fermer"><X size={18} /></button>
        </div>
        <div className="vt-modal-body">{children}</div>
        {pied && <div className="vt-modal-foot">{pied}</div>}
      </div>
    </div>,
    document.body
  );
}

// ============================================================
// FORMULAIRE (nouveau / modifier)
// ============================================================
function FormRappel({ token, rappel, personnes, estPatron, onClose, onFait }) {
  const depart = rappel ? new Date(rappel.date_rappel) : raccourcis()[0].date;
  const [titre, setTitre] = useState(rappel?.titre || '');
  const [jour, setJour] = useState(versChamp(depart));
  const [heure, setHeure] = useState(heureDe(depart));
  const [repetition, setRepetition] = useState(rappel?.repetition || 'aucune');
  const [pour, setPour] = useState(rappel?.pour_type === 'employe' && rappel?.pour_id ? String(rappel.pour_id) : 'moi');
  const [note, setNote] = useState(rappel?.note || '');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState('');
  const champ = useRef(null);
  useEffect(() => { setTimeout(() => champ.current?.focus(), 30); }, []);

  const choisir = (d) => { setJour(versChamp(d)); setHeure(heureDe(d)); };
  const dateChoisie = new Date(`${jour}T${heure || '08:00'}`);
  const dansLePasse = !isNaN(dateChoisie) && dateChoisie < new Date() && !rappel;

  const enregistrer = async (e) => {
    e?.preventDefault();
    if (!titre.trim() || envoi) return;
    setEnvoi(true);
    setErreur('');
    const data = { titre: titre.trim(), note: note.trim() || null, date_rappel: `${jour}T${heure}`, repetition, pour };
    try {
      const r = rappel ? await RappelService.modifier(token, rappel.id_rappel, data) : await RappelService.creer(token, data);
      onFait(r.message || 'Rappel enregistré');
    } catch (err) {
      setErreur(err.message);
      setEnvoi(false);
    }
  };

  return (
    <Fenetre
      titre={rappel ? 'Modifier le rappel' : 'Nouveau rappel'}
      sous="Une notification arrive sur le téléphone à l'heure choisie."
      onClose={onClose}
      busy={envoi}
      pied={(
        <>
          <button type="button" className="vt-btn" onClick={onClose} disabled={envoi}>Annuler</button>
          <button type="button" className="vt-btn vt-btn--primary" onClick={enregistrer} disabled={!titre.trim() || !jour || !heure || envoi}>
            {envoi ? <Loader size={16} className="vt-spin" /> : <AlarmClock size={16} />} Enregistrer
          </button>
        </>
      )}
    >
      <form className="rpl-form" onSubmit={enregistrer}>
        <div className="vt-field">
          <label htmlFor="rpl-titre">Ce qu'il ne faut pas oublier</label>
          <input id="rpl-titre" ref={champ} type="text" className="vt-input" maxLength={150} value={titre}
                 placeholder="Payer le loyer, appeler le fournisseur…" onChange={(e) => setTitre(e.target.value)} />
        </div>

        <div className="vt-field">
          <span className="vt-field-label">Quand</span>
          <div className="rpl-chips" role="group" aria-label="Raccourcis">
            {raccourcis().map((r) => (
              <button key={r.label} type="button" className={`rpl-chip ${versChamp(r.date) === jour && heureDe(r.date) === heure ? 'is-on' : ''}`}
                      onClick={() => choisir(r.date)}>{r.label}</button>
            ))}
          </div>
          <div className="rpl-ligne">
            <input type="date" className="vt-input" aria-label="Jour" value={jour} onChange={(e) => setJour(e.target.value)} />
            <input type="time" className="vt-input" aria-label="Heure" value={heure} onChange={(e) => setHeure(e.target.value)} />
          </div>
          {!isNaN(dateChoisie) && (
            <p className={`rpl-aide ${dansLePasse ? 'is-alerte' : ''}`}>
              {dansLePasse ? 'Cette heure est déjà passée : le rappel sera tout de suite « en retard ».' : `Rappel ${quand(dateChoisie)} (${JOURS_LONG[dateChoisie.getDay()]})`}
            </p>
          )}
        </div>

        <div className="vt-field">
          <span className="vt-field-label">Répéter</span>
          <div className="rpl-chips" role="group" aria-label="Répéter">
            {REPETITIONS.map((r) => (
              <button key={r.id} type="button" className={`rpl-chip ${repetition === r.id ? 'is-on' : ''}`} aria-pressed={repetition === r.id}
                      onClick={() => setRepetition(r.id)}>{r.label}</button>
            ))}
          </div>
        </div>

        {estPatron && personnes.length > 0 && (
          <div className="vt-field">
            <label htmlFor="rpl-pour">Pour qui</label>
            <select id="rpl-pour" className="vt-input" value={pour} onChange={(e) => setPour(e.target.value)}>
              <option value="moi">Moi</option>
              {personnes.map((p) => <option key={p.id_employe} value={p.id_employe}>{p.fullname}</option>)}
            </select>
            <p className="rpl-aide">La notification arrive sur le téléphone de cette personne.</p>
          </div>
        )}

        <div className="vt-field">
          <label htmlFor="rpl-note">Détail <span className="rpl-facultatif">facultatif</span></label>
          <textarea id="rpl-note" className="vt-input rpl-note" rows={2} maxLength={500} value={note}
                    placeholder="Montant, numéro à appeler…" onChange={(e) => setNote(e.target.value)} />
        </div>

        {erreur && <div className="vt-error" role="alert"><AlertTriangle size={16} /><span>{erreur}</span></div>}
      </form>
    </Fenetre>
  );
}

// ============================================================
// PAGE
// ============================================================
export default function Rappels() {
  const { token, user } = useUser();
  const estPatron = !user?.type || user?.type !== 'employe';
  const [vue, setVue] = useState('actifs');
  const [liste, setListe] = useState(null);
  const [personnes, setPersonnes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [form, setForm] = useState(null); // null | 'nouveau' | rappel
  const [reporter, setReporter] = useState(null);
  const [occupe, setOccupe] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const showToast = (message, type = 'success') => {
    clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), 4500);
  };
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await RappelService.liste(token, vue);
      setListe(Array.isArray(r.data) ? r.data : []);
    } catch (e) {
      setError(e.message || 'Impossible de charger les rappels');
    } finally {
      setLoading(false);
    }
  }, [token, vue]);
  useEffect(() => { charger(); }, [charger]);
  useEffect(() => {
    window.addEventListener(EVENEMENT_RAPPELS, charger);
    // L'heure avance : la liste se remet à jour chaque minute (« en retard »)
    const t = setInterval(() => setListe((l) => (l ? [...l] : l)), 60000);
    return () => { window.removeEventListener(EVENEMENT_RAPPELS, charger); clearInterval(t); };
  }, [charger]);
  useEffect(() => {
    if (!estPatron) return;
    RappelService.personnes(token).then((r) => setPersonnes(r.data || [])).catch(() => {});
  }, [token, estPatron]);

  const groupes = useMemo(() => {
    if (!liste || vue !== 'actifs') return [];
    const maintenant = new Date();
    const g = { retard: [], aujourdhui: [], demain: [], plus_tard: [] };
    for (const r of liste) {
      const d = new Date(r.date_rappel);
      if (d <= maintenant) g.retard.push(r);
      else if (ecartJours(d) === 0) g.aujourdhui.push(r);
      else if (ecartJours(d) === 1) g.demain.push(r);
      else g.plus_tard.push(r);
    }
    return [
      { id: 'retard', titre: 'En retard', liste: g.retard },
      { id: 'aujourdhui', titre: "Aujourd'hui", liste: g.aujourdhui },
      { id: 'demain', titre: 'Demain', liste: g.demain },
      { id: 'plus_tard', titre: 'Plus tard', liste: g.plus_tard },
    ].filter((x) => x.liste.length);
  }, [liste, vue]);

  const agir = async (r, action, message) => {
    setOccupe(r.id_rappel);
    try {
      const res = await action();
      showToast(message || res.message);
      signalerRappels();
    } catch (e) {
      showToast(e.message, 'error');
    } finally {
      setOccupe(null);
    }
  };
  const fait = (r) => agir(r, () => RappelService.fait(token, r.id_rappel),
    r.repetition === 'aucune' ? 'Bravo, c\'est fait' : 'Fait. Le prochain rappel est noté');
  const reporterDe = (r, data, libelle) => { setReporter(null); agir(r, () => RappelService.reporter(token, r.id_rappel, data), `Rappel reporté : ${libelle}`); };
  const supprimer = (r) => agir(r, () => RappelService.supprimer(token, r.id_rappel), 'Rappel supprimé');

  const enRetard = groupes.find((g) => g.id === 'retard')?.liste.length || 0;
  const aujourdhui = groupes.find((g) => g.id === 'aujourdhui')?.liste.length || 0;
  let numero = 0;

  const ligne = (r, section) => {
    numero += 1;
    const d = new Date(r.date_rappel);
    return (
      <li key={r.id_rappel} className={`rpl-item ${section === 'retard' ? 'is-retard' : ''} ${vue === 'faits' ? 'is-fait' : ''}`}>
        <span className="rpl-num">{numero}</span>
        <div className="rpl-corps">
          <strong className="rpl-titre">{r.titre}</strong>
          {r.note && <p className="rpl-note-txt">{r.note}</p>}
          <div className="rpl-meta">
            {vue === 'faits'
              ? <span><Check size={13} /> fait {quand(r.fait_le)}{r.fait_par_nom ? ` par ${r.fait_par_nom}` : ''}</span>
              : <span className={section === 'retard' ? 'rpl-quand-retard' : 'rpl-quand'}><Clock size={13} /> {quand(d)}</span>}
            {r.repetition !== 'aucune' && <span><Repeat size={13} /> {LIB_REPETITION[r.repetition]}</span>}
            {r.pour_type === 'employe' && r.pour_nom && <span><User size={13} /> pour {r.pour_nom}</span>}
          </div>
        </div>
        <div className="rpl-actions">
          {vue === 'actifs' ? (
            <>
              <button type="button" className="vt-btn vt-btn--sm vt-btn--primary" disabled={occupe === r.id_rappel} onClick={() => fait(r)}>
                <Check size={14} /> Fait
              </button>
              <button type="button" className="vt-btn vt-btn--sm" onClick={() => setReporter(r)}>
                <Clock size={14} /> Reporter
              </button>
              <button type="button" className="vt-iconbtn" onClick={() => setForm(r)} aria-label="Modifier" title="Modifier"><Pencil size={15} /></button>
              <button type="button" className="vt-iconbtn" onClick={() => supprimer(r)} aria-label="Supprimer" title="Supprimer"><Trash2 size={15} /></button>
            </>
          ) : (
            <button type="button" className="vt-btn vt-btn--sm" onClick={() => reporterDe(r, { minutes: 60 }, 'dans 1 heure')}>
              Remettre à faire
            </button>
          )}
        </div>
      </li>
    );
  };

  return (
    <div className="ventes-container vt rpl">
      <header className="vt-head">
        <div>
          <h1 className="vt-title">Rappels</h1>
          <p className="vt-sub">Ce qu'il ne faut pas oublier. Une notification arrive sur le téléphone à l'heure choisie.</p>
        </div>
        <div className="vt-head-actions">
          <button type="button" className="vt-btn vt-btn--icon" onClick={charger} disabled={loading} aria-label="Rafraîchir" title="Rafraîchir">
            <RefreshCw size={16} className={loading ? 'vt-spin' : ''} />
          </button>
          <button type="button" className="vt-btn vt-btn--primary" onClick={() => setForm('nouveau')}>
            <Plus size={16} /> Nouveau rappel
          </button>
        </div>
      </header>

      <section className="vt-overview" aria-label="Synthèse">
        <div className="vt-ca">
          <span className="vt-label">{vue === 'actifs' ? 'À faire' : 'Faits (60 jours)'}</span>
          <strong className="vt-ca-value vt-num">{liste ? liste.length : '-'}</strong>
          <span className="vt-ca-note">
            {vue === 'actifs'
              ? (enRetard ? `${enRetard} en retard` : 'Rien en retard') + (aujourdhui ? ` · ${aujourdhui} aujourd'hui` : '')
              : 'Les rappels faits restent ici 60 jours'}
          </span>
        </div>
        <div className="vt-rail" role="group" aria-label="Choisir la liste">
          <button type="button" className="vt-stage" data-r="all" aria-pressed={vue === 'actifs'} onClick={() => setVue('actifs')}>
            <span className="vt-stage-count vt-num">{vue === 'actifs' && liste ? liste.length : '·'}</span>
            <span className="vt-stage-label">À faire</span>
          </button>
          <button type="button" className="vt-stage" data-r="fait" aria-pressed={vue === 'faits'} onClick={() => setVue('faits')}>
            <span className="vt-stage-count vt-num">{vue === 'faits' && liste ? liste.length : '·'}</span>
            <span className="vt-stage-label">Faits</span>
          </button>
        </div>
      </section>

      {error && !loading && (
        <div className="vt-error" role="alert">
          <AlertTriangle size={16} /><span>{error}</span>
          <button type="button" className="vt-btn vt-btn--sm" onClick={charger}>Réessayer</button>
        </div>
      )}

      {liste && !liste.length && (
        <div className="vt-empty rpl-vide">
          <AlarmClock size={30} />
          <p className="vt-empty-title">{vue === 'actifs' ? 'Aucun rappel' : 'Rien de fait ces 60 derniers jours'}</p>
          {vue === 'actifs' && (
            <>
              <p className="vt-empty-text">Notez ce que vous ne voulez pas oublier : payer le loyer, relancer un fournisseur, faire l'inventaire… Miyo vous le rappelle à l'heure dite.</p>
              <button type="button" className="vt-btn vt-btn--primary" onClick={() => setForm('nouveau')}><Plus size={16} /> Nouveau rappel</button>
            </>
          )}
        </div>
      )}

      {vue === 'actifs'
        ? groupes.map((g) => (
            <section key={g.id} className={`rpl-section rpl-section--${g.id}`}>
              <h2 className="rpl-section-titre">{g.titre} <span>{g.liste.length}</span></h2>
              <ol className="rpl-liste">{g.liste.map((r) => ligne(r, g.id))}</ol>
            </section>
          ))
        : liste && liste.length > 0 && (
            <section className="rpl-section">
              <ol className="rpl-liste">{liste.map((r) => ligne(r, 'fait'))}</ol>
            </section>
          )}

      {form && (
        <FormRappel
          token={token}
          rappel={form === 'nouveau' ? null : form}
          personnes={personnes}
          estPatron={estPatron}
          onClose={() => setForm(null)}
          onFait={(m) => { setForm(null); showToast(m); signalerRappels(); }}
        />
      )}

      {reporter && (
        <Fenetre titre="Reporter le rappel" sous={reporter.titre} onClose={() => setReporter(null)}
                 pied={<button type="button" className="vt-btn" onClick={() => setReporter(null)}>Annuler</button>}>
          <ol className="rpl-reports">
            {[
              { label: 'Dans 1 heure', data: { minutes: 60 } },
              { label: 'Dans 3 heures', data: { minutes: 180 } },
              ...raccourcis().filter((x) => x.label !== 'Dans 1 heure').map((x) => ({ label: x.label, data: { date_rappel: `${versChamp(x.date)}T${heureDe(x.date)}` } })),
              { label: 'Dans une semaine', data: { minutes: 60 * 24 * 7 } },
            ].map((o) => (
              <li key={o.label}>
                <button type="button" className="vt-btn rpl-report" onClick={() => reporterDe(reporter, o.data, o.label.toLowerCase())}>{o.label}</button>
              </li>
            ))}
          </ol>
        </Fenetre>
      )}

      {toast && (
        <div className="vt-toast" data-type={toast.type} role="status" aria-live="polite">
          <span className="vt-toast-bar" />
          <span className="vt-toast-msg">{toast.message}</span>
          <button type="button" className="vt-iconbtn vt-iconbtn--sm" onClick={() => setToast(null)} aria-label="Fermer"><X size={14} /></button>
        </div>
      )}
    </div>
  );
}
