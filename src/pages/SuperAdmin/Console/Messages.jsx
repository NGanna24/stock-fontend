// pages/SuperAdmin/Console/Messages.jsx
// Messages sur les téléphones de tous ceux qui ont l'application Miyo (patrons et employés), en 3 onglets :
//   1. Envoyer : une annonce, tout de suite ou à une date choisie, et l'historique des annonces
//   2. Fêtes : le calendrier (Noël, Nouvel An, Tabaski…) et le message envoyé le matin de chaque fête
//   3. Automatiques : le bonjour du matin et le rappel de caisse du soir
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Send, PartyPopper, Sun, Clock, Plus, Pencil, Trash2, Info, AlertTriangle, CalendarClock, Users, Save, X,
} from 'lucide-react';
import ConfirmModal from '../../../components/ConfirmModal/ConfirmModal';
import MessagesAdminService from '../../../services/superAdmin/messagesAdminService';
import { Chargement, EnTete, Erreur, Etat, Onglets, dateHeure, nombre, useMessage } from '../Suivi/outils';
import { useOnglet } from './commun';
import '../Suivi/Suivi.css';
import './Console.css';
import './Messages.css';

const ONGLETS = [
  { id: 'envoyer', titre: 'Envoyer', icone: Send },
  { id: 'fetes', titre: 'Fêtes', icone: PartyPopper },
  { id: 'automatiques', titre: 'Automatiques', icone: Sun },
];
const CIBLES = [['tous', 'Tout le monde'], ['patrons', 'Patrons'], ['employes', 'Employés']];
const PAYS = [['tous', 'Tous les pays'], ['CI', "Côte d'Ivoire"], ['BF', 'Burkina Faso']];
const NOM_PAYS = { tous: 'Tous les pays', CI: "Côte d'Ivoire", BF: 'Burkina Faso' };
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const EXEMPLE = { prenom: 'Awa', boutique: 'Boutique Awa' };

const erreurDe = (e, defaut) => e?.response?.data?.message || defaut;

/** Même remplacement que sur le serveur, pour l'aperçu */
const remplir = (modele, { prenom = '', boutique = '', jour = '' } = {}) => String(modele || '')
  .replace(/ ?\{prenom\}/gi, prenom ? ` ${prenom}` : '')
  .replace(/\{boutique\}/gi, boutique || 'votre boutique')
  .replace(/\{jour\}/gi, jour)
  .trim();

function Interrupteur({ actif, onChange, libelle, id, desactive }) {
  return (
    <button type="button" id={id} role="switch" aria-checked={actif} aria-label={libelle} disabled={desactive}
      className={`pa-switch ${actif ? 'is-on' : ''}`} onClick={() => onChange(!actif)}>
      <span />
    </button>
  );
}

function Champ({ libelle, aide, children, id }) {
  return (
    <div className="pa-champ">
      <label htmlFor={id}>{libelle}</label>
      {children}
      {aide && <small>{aide}</small>}
    </div>
  );
}

function Segments({ valeur, options, onChange, libelle }) {
  return (
    <div className="su-seg" role="group" aria-label={libelle}>
      {options.map(([v, l]) => (
        <button key={v} type="button" className={valeur === v ? 'is-on' : ''} aria-pressed={valeur === v} onClick={() => onChange(v)}>{l}</button>
      ))}
    </div>
  );
}

/** Aperçu d'une notification telle qu'elle arrive sur le téléphone */
function Telephone({ titre, texte, quand = 'maintenant' }) {
  return (
    <div className="ms-tel">
      <div className="ms-notif">
        <span className="ms-notif-icone" aria-hidden="true">M</span>
        <div className="ms-notif-corps">
          <div className="ms-notif-haut"><span>Miyo</span><span>{quand}</span></div>
          <strong>{titre || 'Titre de la notification'}</strong>
          <p>{texte || 'Ton message apparaîtra ici.'}</p>
        </div>
      </div>
    </div>
  );
}

const AideVariables = () => (
  <small className="ms-aide">Écris <code>{'{prenom}'}</code> pour le prénom de chacun et <code>{'{boutique}'}</code> pour le nom de sa boutique.</small>
);

const heures = (de, a) => Array.from({ length: a - de + 1 }, (_, i) => de + i);
const libHeure = (h) => `${h} h`;

/* ================================================================== */
/* 1. ENVOYER                                                           */
/* ================================================================== */
const VIDE = { titre: '', texte: '', cible: 'tous', pays: 'tous', quand: 'maintenant', date_prevue: '' };

function Envoyer({ message }) {
  const [form, setForm] = useState(VIDE);
  const [compte, setCompte] = useState(null);
  const [annonces, setAnnonces] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [confirmer, setConfirmer] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [aAnnuler, setAAnnuler] = useState(null);
  const maj = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const charger = useCallback(async () => {
    setErreur(null);
    try { setAnnonces((await MessagesAdminService.annonces()).annonces || []); } catch (e) { setErreur(erreurDe(e, 'Chargement impossible')); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  useEffect(() => {
    let actif = true;
    setCompte(null);
    MessagesAdminService.destinataires(form.cible, form.pays)
      .then((r) => { if (actif) setCompte(r); })
      .catch(() => { if (actif) setCompte(false); });
    return () => { actif = false; };
  }, [form.cible, form.pays]);

  const programme = form.quand === 'plus_tard';
  const pret = form.titre.trim() && form.texte.trim() && (!programme || form.date_prevue);
  const personnes = compte ? compte.comptes : 0;

  const envoyer = async () => {
    setEnvoi(true);
    try {
      const r = await MessagesAdminService.envoyer({
        titre: form.titre, texte: form.texte, cible: form.cible, pays: form.pays,
        date_prevue: programme ? form.date_prevue : null,
      });
      message(r.message || 'Annonce envoyée');
      setForm(VIDE);
      setConfirmer(false);
      charger();
    } catch (e) {
      setConfirmer(false);
      message(erreurDe(e, "Envoi impossible"), true);
    } finally {
      setEnvoi(false);
    }
  };

  const annuler = async () => {
    try {
      await MessagesAdminService.annuler(aAnnuler.id_annonce);
      message('Annonce annulée');
      charger();
    } catch (e) {
      message(erreurDe(e, 'Annulation impossible'), true);
    } finally {
      setAAnnuler(null);
    }
  };

  const libelleCible = (a) => `${CIBLES.find(([v]) => v === a.cible)?.[1] || 'Tout le monde'} · ${NOM_PAYS[a.pays] || 'Tous les pays'}`;

  return (
    <>
      <section className="su-panneau pa-carte">
        <header className="pa-tete">
          <div>
            <h2><Send size={17} /> Nouvelle annonce</h2>
            <p>Le message arrive en notification sur le téléphone de chaque personne qui a l'application Miyo, et reste dans ses notifications. Utile pour une nouveauté, un conseil, une coupure prévue.</p>
          </div>
        </header>
        <div className="ms-grille">
          <div className="ms-colonne">
            <Champ id="ms-titre" libelle="Titre" aide={`${form.titre.length}/80 caractères. Court : il s'affiche en gras.`}>
              <input id="ms-titre" type="text" maxLength={80} value={form.titre} placeholder="Nouveau dans Miyo" onChange={(e) => maj('titre', e.target.value)} />
            </Champ>
            <Champ id="ms-texte" libelle="Message" aide={`${form.texte.length}/400 caractères`}>
              <textarea id="ms-texte" rows={4} maxLength={400} value={form.texte}
                placeholder="Bonjour {prenom}, vous pouvez maintenant imprimer vos factures en 4 modèles."
                onChange={(e) => maj('texte', e.target.value)} />
            </Champ>
            <AideVariables />
            <div className="pa-ligne">
              <Champ id="ms-cible" libelle="À qui">
                <Segments valeur={form.cible} options={CIBLES} onChange={(v) => maj('cible', v)} libelle="À qui" />
              </Champ>
              <Champ id="ms-pays" libelle="Pays">
                <Segments valeur={form.pays} options={PAYS} onChange={(v) => maj('pays', v)} libelle="Pays" />
              </Champ>
            </div>
            <div className="pa-ligne">
              <Champ id="ms-quand" libelle="Quand">
                <Segments valeur={form.quand} options={[['maintenant', 'Tout de suite'], ['plus_tard', 'À une date choisie']]} onChange={(v) => maj('quand', v)} libelle="Quand" />
              </Champ>
              {programme && (
                <Champ id="ms-date" libelle="Date et heure d'envoi" aide="Heure d'Abidjan. Part à 10 minutes près.">
                  <input id="ms-date" type="datetime-local" value={form.date_prevue} onChange={(e) => maj('date_prevue', e.target.value)} />
                </Champ>
              )}
            </div>
            <div className={`ms-compte ${compte && !compte.comptes ? 'is-vide' : ''}`}>
              <Users size={16} />
              {compte === null ? 'Calcul des destinataires…'
                : compte === false ? 'Nombre de destinataires indisponible'
                  : compte.comptes
                    ? <span><strong>{nombre(compte.comptes)}</strong> personne{compte.comptes > 1 ? 's' : ''} la recevront, sur <strong>{nombre(compte.telephones)}</strong> téléphone{compte.telephones > 1 ? 's' : ''}.</span>
                    : <span>Personne ne la recevra pour l'instant : aucun téléphone connecté pour ce choix.</span>}
            </div>
          </div>
          <div className="pa-apercu ms-apercu">
            <p>Ce que verra Awa (Boutique Awa)</p>
            <Telephone titre={remplir(form.titre, EXEMPLE)} texte={remplir(form.texte, EXEMPLE)} />
          </div>
        </div>
        <div className="pa-pied">
          <button type="button" className="su-btn" onClick={() => setForm(VIDE)} disabled={envoi || (!form.titre && !form.texte)}>Effacer</button>
          <button type="button" className="su-btn su-btn--primary" disabled={!pret || envoi || (!programme && compte && !compte.comptes)} onClick={() => setConfirmer(true)}>
            {programme ? <><CalendarClock size={15} /> Programmer</> : <><Send size={15} /> Envoyer{personnes ? ` à ${nombre(personnes)} personne${personnes > 1 ? 's' : ''}` : ''}</>}
          </button>
        </div>
      </section>

      <section className="su-panneau">
        <header className="su-panneau-tete">
          <div>
            <h2><Clock size={16} /> Annonces envoyées et programmées</h2>
            <p>Les 100 dernières.</p>
          </div>
        </header>
        <div className="su-panneau-corps">
          {erreur ? <Erreur texte={erreur} onRecharger={charger} />
            : annonces === null ? <Chargement />
              : !annonces.length ? <Etat icone={Send} titre="Aucune annonce" texte="Les annonces que tu envoies apparaîtront ici." />
                : (
                  <ol className="ms-liste">
                    {annonces.map((a) => (
                      <li key={a.id_annonce} className={a.statut === 'annulee' ? 'is-off' : ''}>
                        <div className="ms-liste-corps">
                          <div className="ms-liste-haut">
                            <strong>{a.titre}</strong>
                            {a.statut === 'programmee' && <span className="pa-etiquette">Programmée pour le {dateHeure(a.date_prevue)}</span>}
                            {a.statut === 'annulee' && <span className="pa-etiquette pa-etiquette--neutre">Annulée</span>}
                          </div>
                          <p>{a.texte}</p>
                          <small>
                            {libelleCible(a)}
                            {a.statut === 'envoyee' && ` · envoyée le ${dateHeure(a.envoyee_le)} · ${nombre(a.nb_comptes)} personne${a.nb_comptes > 1 ? 's' : ''}, ${nombre(a.nb_telephones)} téléphone${a.nb_telephones > 1 ? 's' : ''} atteint${a.nb_telephones > 1 ? 's' : ''}`}
                            {a.cree_par && ` · par ${a.cree_par}`}
                          </small>
                        </div>
                        {a.statut === 'programmee' && (
                          <button type="button" className="su-btn su-btn--sm" onClick={() => setAAnnuler(a)}><X size={14} /> Annuler</button>
                        )}
                      </li>
                    ))}
                  </ol>
                )}
        </div>
      </section>

      <ConfirmModal
        isOpen={confirmer}
        onClose={() => !envoi && setConfirmer(false)}
        onConfirm={envoyer}
        loading={envoi}
        type="warning"
        title={programme ? "Programmer l'annonce ?" : "Envoyer l'annonce maintenant ?"}
        message={programme
          ? `« ${form.titre} » partira le ${dateHeure(form.date_prevue.replace('T', ' '))} sur les téléphones (${CIBLES.find(([v]) => v === form.cible)?.[1].toLowerCase()}, ${NOM_PAYS[form.pays].toLowerCase()}).`
          : `« ${form.titre} » va arriver tout de suite sur ${nombre(personnes)} téléphone${personnes > 1 ? 's' : ''}. Une notification envoyée ne peut pas être reprise.`}
        confirmLabel={programme ? 'Programmer' : 'Envoyer'}
        cancelLabel="Revoir"
      />
      <ConfirmModal
        isOpen={!!aAnnuler}
        onClose={() => setAAnnuler(null)}
        onConfirm={annuler}
        type="warning"
        title="Annuler cette annonce ?"
        message={aAnnuler ? `« ${aAnnuler.titre} » ne partira pas.` : ''}
        confirmLabel="Annuler l'annonce"
        cancelLabel="Garder"
      />
    </>
  );
}

/* ================================================================== */
/* 2. FÊTES                                                             */
/* ================================================================== */
const aujourdhui = () => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); };

/** Prochaine date de la fête (null si elle est déjà passée pour de bon) */
function prochaine(f, ref = aujourdhui()) {
  const y = ref.getUTCFullYear();
  if (f.annee) {
    const d = new Date(Date.UTC(f.annee, f.mois - 1, f.jour));
    return d >= ref ? d : null;
  }
  const d = new Date(Date.UTC(y, f.mois - 1, f.jour));
  return d >= ref ? d : new Date(Date.UTC(y + 1, f.mois - 1, f.jour));
}

const dateLisible = (d) => `${JOURS[d.getUTCDay()]} ${d.getUTCDate()} ${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const dansJours = (d) => {
  const n = Math.round((d - aujourdhui()) / 86400000);
  return n === 0 ? "aujourd'hui" : n === 1 ? 'demain' : `dans ${n} jours`;
};

const NOUVELLE = { nom: '', jour: 1, mois: 1, chaque_annee: true, annee: new Date().getFullYear() + 1, pays: 'tous', heure: 8, titre: '', texte: '', actif: true, a_confirmer: false };

function EditeurFete({ fete, onFermer, onEnregistre, message }) {
  const [f, setF] = useState(() => (fete
    ? { ...fete, chaque_annee: !fete.annee, annee: fete.annee || new Date().getFullYear() + 1, actif: !!fete.actif, a_confirmer: !!fete.a_confirmer }
    : NOUVELLE));
  const [envoi, setEnvoi] = useState(false);
  const [err, setErr] = useState('');
  const maj = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const enregistrer = async () => {
    setEnvoi(true);
    setErr('');
    const donnees = {
      nom: f.nom, jour: Number(f.jour), mois: Number(f.mois), annee: f.chaque_annee ? null : Number(f.annee),
      pays: f.pays, heure: Number(f.heure), titre: f.titre, texte: f.texte, actif: f.actif, a_confirmer: f.a_confirmer,
    };
    try {
      const r = fete ? await MessagesAdminService.modifierFete(fete.id_fete, donnees) : await MessagesAdminService.ajouterFete(donnees);
      message(r.message || 'Fête enregistrée');
      onEnregistre();
    } catch (e) {
      setErr(erreurDe(e, 'Enregistrement impossible'));
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <section className="su-panneau pa-carte ms-editeur" aria-label={fete ? 'Modifier la fête' : 'Ajouter une fête'}>
      <header className="pa-tete">
        <div>
          <h2><PartyPopper size={17} /> {fete ? `Modifier : ${fete.nom}` : 'Ajouter une fête'}</h2>
          <p>Le message part le matin de la fête, à l'heure choisie, sur le téléphone de tous ceux du pays choisi. Ce jour-là, il remplace le bonjour du matin.</p>
        </div>
        <button type="button" className="su-btn su-icone" onClick={onFermer} aria-label="Fermer"><X size={16} /></button>
      </header>
      <div className="ms-grille">
        <div className="ms-colonne">
          <Champ id="fe-nom" libelle="Nom de la fête">
            <input id="fe-nom" type="text" maxLength={80} value={f.nom} placeholder="Fête des mères" onChange={(e) => maj('nom', e.target.value)} />
          </Champ>
          <div className="pa-ligne">
            <Champ id="fe-jour" libelle="Jour">
              <select id="fe-jour" className="ms-select" value={f.jour} onChange={(e) => maj('jour', e.target.value)}>
                {heures(1, 31).map((j) => <option key={j} value={j}>{j}</option>)}
              </select>
            </Champ>
            <Champ id="fe-mois" libelle="Mois">
              <select id="fe-mois" className="ms-select" value={f.mois} onChange={(e) => maj('mois', e.target.value)}>
                {MOIS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </Champ>
            <Champ id="fe-heure" libelle="Heure d'envoi">
              <select id="fe-heure" className="ms-select" value={f.heure} onChange={(e) => maj('heure', e.target.value)}>
                {heures(5, 19).map((h) => <option key={h} value={h}>{libHeure(h)}</option>)}
              </select>
            </Champ>
          </div>
          <div className="pa-ligne">
            <Champ id="fe-rep" libelle="Revient">
              <Segments valeur={f.chaque_annee ? 'oui' : 'non'} options={[['oui', 'Chaque année'], ['non', 'Une seule année']]}
                onChange={(v) => maj('chaque_annee', v === 'oui')} libelle="Revient chaque année" />
            </Champ>
            {!f.chaque_annee && (
              <Champ id="fe-annee" libelle="Année" aide="Pour les fêtes qui changent de date (Tabaski, Ramadan, Pâques).">
                <input id="fe-annee" type="number" min={2024} max={2100} value={f.annee} onChange={(e) => maj('annee', e.target.value)} />
              </Champ>
            )}
          </div>
          <Champ id="fe-pays" libelle="Pays">
            <Segments valeur={f.pays} options={PAYS} onChange={(v) => maj('pays', v)} libelle="Pays" />
          </Champ>
          <Champ id="fe-titre" libelle="Titre de la notification">
            <input id="fe-titre" type="text" maxLength={80} value={f.titre} placeholder="Bonne fête {prenom} !" onChange={(e) => maj('titre', e.target.value)} />
          </Champ>
          <Champ id="fe-texte" libelle="Message" aide={`${f.texte.length}/400 caractères`}>
            <textarea id="fe-texte" rows={3} maxLength={400} value={f.texte} onChange={(e) => maj('texte', e.target.value)} />
          </Champ>
          <AideVariables />
          <label className="ms-coche">
            <input type="checkbox" checked={f.a_confirmer} onChange={(e) => maj('a_confirmer', e.target.checked)} />
            Date à confirmer (la date officielle n'est pas encore annoncée)
          </label>
          <label className="ms-coche">
            <input type="checkbox" checked={f.actif} onChange={(e) => maj('actif', e.target.checked)} />
            Envoyer le message ce jour-là
          </label>
          {err && <div className="pa-alerte pa-alerte--danger"><AlertTriangle size={16} /> {err}</div>}
        </div>
        <div className="pa-apercu ms-apercu">
          <p>Ce que verra Awa (Boutique Awa)</p>
          <Telephone titre={remplir(f.titre, EXEMPLE)} texte={remplir(f.texte, EXEMPLE)} quand={libHeure(f.heure)} />
        </div>
      </div>
      <div className="pa-pied">
        <button type="button" className="su-btn" onClick={onFermer} disabled={envoi}>Annuler</button>
        <button type="button" className="su-btn su-btn--primary" onClick={enregistrer} disabled={envoi || !f.nom.trim() || !f.titre.trim() || !f.texte.trim()}>
          <Save size={15} /> Enregistrer
        </button>
      </div>
    </section>
  );
}

function Fetes({ message }) {
  const [fetes, setFetes] = useState(null);
  const [reglages, setReglages] = useState(null);
  const [erreur, setErreur] = useState(null);
  const [edition, setEdition] = useState(null); // null | 'nouvelle' | fête
  const [aSupprimer, setASupprimer] = useState(null);

  const charger = useCallback(async () => {
    setErreur(null);
    try {
      const [f, r] = await Promise.all([MessagesAdminService.fetes(), MessagesAdminService.reglages()]);
      setFetes(f.fetes || []);
      setReglages(r.reglages);
    } catch (e) { setErreur(erreurDe(e, 'Chargement impossible')); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const { aVenir, passees } = useMemo(() => {
    const liste = (fetes || []).map((f) => ({ ...f, prochaine: prochaine(f) }));
    return {
      aVenir: liste.filter((f) => f.prochaine).sort((a, b) => a.prochaine - b.prochaine || a.heure - b.heure),
      passees: liste.filter((f) => !f.prochaine),
    };
  }, [fetes]);

  const basculerTout = async (v) => {
    try {
      const r = await MessagesAdminService.enregistrerReglages({ fetes: { actif: v } });
      setReglages(r.reglages);
      message(v ? 'Messages de fête activés' : 'Messages de fête arrêtés');
    } catch (e) { message(erreurDe(e, 'Enregistrement impossible'), true); }
  };

  const basculer = async (f) => {
    try {
      await MessagesAdminService.modifierFete(f.id_fete, { ...f, actif: !f.actif });
      message(!f.actif ? `${f.nom} : message activé` : `${f.nom} : message arrêté`);
      charger();
    } catch (e) { message(erreurDe(e, 'Enregistrement impossible'), true); }
  };

  const supprimer = async () => {
    try {
      await MessagesAdminService.supprimerFete(aSupprimer.id_fete);
      message('Fête supprimée');
      charger();
    } catch (e) { message(erreurDe(e, 'Suppression impossible'), true); } finally { setASupprimer(null); }
  };

  if (erreur) return <Erreur texte={erreur} onRecharger={charger} />;
  if (!fetes || !reglages) return <Chargement />;

  const ligne = (f, i) => (
    <li key={f.id_fete} className={!f.actif || !f.prochaine ? 'is-off' : ''}>
      <span className="ms-num">{i + 1}</span>
      <div className="ms-liste-corps">
        <div className="ms-liste-haut">
          <strong>{f.nom}</strong>
          {f.pays !== 'tous' && <span className="pa-etiquette pa-etiquette--neutre">{NOM_PAYS[f.pays]}</span>}
          {f.a_confirmer ? <span className="pa-etiquette">Date à confirmer</span> : null}
          {!f.actif && <span className="pa-etiquette pa-etiquette--neutre">Arrêtée</span>}
        </div>
        <small className="ms-date">
          {f.prochaine
            ? <>{dateLisible(f.prochaine)} à {libHeure(f.heure)} · {dansJours(f.prochaine)}{f.annee ? '' : ' · chaque année'}</>
            : <>Passée ({f.jour} {MOIS[f.mois - 1]} {f.annee}) : ajoute la date de l'année prochaine</>}
        </small>
        <p><b>{remplir(f.titre, EXEMPLE)}</b> {remplir(f.texte, EXEMPLE)}</p>
      </div>
      <div className="ms-actions">
        <Interrupteur actif={!!f.actif} libelle={`Envoyer le message de ${f.nom}`} onChange={() => basculer(f)} />
        <button type="button" className="su-btn su-btn--sm su-icone" onClick={() => setEdition(f)} aria-label={`Modifier ${f.nom}`} title="Modifier"><Pencil size={14} /></button>
        <button type="button" className="su-btn su-btn--sm su-icone" onClick={() => setASupprimer(f)} aria-label={`Supprimer ${f.nom}`} title="Supprimer"><Trash2 size={14} /></button>
      </div>
    </li>
  );

  return (
    <>
      <section className="su-panneau pa-carte">
        <header className="pa-tete">
          <div>
            <h2><PartyPopper size={17} /> Messages de fête</h2>
            <p>Le matin de chaque fête, tout le monde reçoit un message (au lieu du bonjour habituel). Une fête du Burkina ne va qu'aux boutiques du Burkina (numéro en +226). Chacun peut couper ces messages dans les paramètres de l'application.</p>
          </div>
          <Interrupteur id="ms-fetes" actif={reglages.fetes.actif} libelle="Envoyer les messages de fête" onChange={basculerTout} />
        </header>
        {!reglages.fetes.actif && <div className="pa-alerte"><Info size={16} /> Aucun message de fête ne part tant que c'est arrêté.</div>}
        {aVenir.some((f) => f.a_confirmer) && (
          <div className="pa-alerte pa-alerte--neutre"><Info size={16} /> Les fêtes musulmanes dépendent de la lune : vérifie leur date quand elle est annoncée officiellement, puis enlève « à confirmer ».</div>
        )}
        <div className="pa-pied ms-pied-haut">
          <button type="button" className="su-btn su-btn--primary" onClick={() => setEdition('nouvelle')}><Plus size={15} /> Ajouter une fête</button>
        </div>
      </section>

      {edition && (
        <EditeurFete
          key={edition === 'nouvelle' ? 'n' : edition.id_fete}
          fete={edition === 'nouvelle' ? null : edition}
          message={message}
          onFermer={() => setEdition(null)}
          onEnregistre={() => { setEdition(null); charger(); }}
        />
      )}

      <section className="su-panneau">
        <header className="su-panneau-tete">
          <div>
            <h2><CalendarClock size={16} /> Prochaines fêtes</h2>
            <p>{aVenir.length} fête{aVenir.length > 1 ? 's' : ''}, de la plus proche à la plus lointaine.</p>
          </div>
        </header>
        <div className="su-panneau-corps">
          {aVenir.length ? <ol className="ms-liste ms-liste--num">{aVenir.map(ligne)}</ol>
            : <Etat icone={PartyPopper} titre="Aucune fête à venir" texte="Ajoute les fêtes pour lesquelles tu veux envoyer un message." />}
        </div>
      </section>

      {passees.length > 0 && (
        <section className="su-panneau">
          <header className="su-panneau-tete">
            <div>
              <h2><Clock size={16} /> Fêtes passées</h2>
              <p>Fêtes d'une seule année, déjà passées. Modifie-les pour l'année suivante, ou supprime-les.</p>
            </div>
          </header>
          <div className="su-panneau-corps">
            <ol className="ms-liste ms-liste--num">{passees.map(ligne)}</ol>
          </div>
        </section>
      )}

      <ConfirmModal
        isOpen={!!aSupprimer}
        onClose={() => setASupprimer(null)}
        onConfirm={supprimer}
        type="danger"
        title="Supprimer cette fête ?"
        message={aSupprimer ? `${aSupprimer.nom} sera retirée du calendrier et plus aucun message ne partira ce jour-là.` : ''}
        confirmLabel="Supprimer"
        cancelLabel="Garder"
      />
    </>
  );
}

/* ================================================================== */
/* 3. AUTOMATIQUES                                                      */
/* ================================================================== */
function Automatiques({ message }) {
  const [reglages, setReglages] = useState(null);
  const [form, setForm] = useState(null);
  const [exemple, setExemple] = useState('');
  const [erreur, setErreur] = useState(null);
  const [envoi, setEnvoi] = useState(false);

  const versForm = (r) => ({
    matin: { actif: r.matin.actif, heure: r.matin.heure, messages: r.matin.messages.join('\n') },
    caisse: { actif: r.caisse.actif, heure: r.caisse.heure },
  });

  const charger = useCallback(async () => {
    setErreur(null);
    try {
      const r = await MessagesAdminService.reglages();
      setReglages(r.reglages);
      setForm(versForm(r.reglages));
      setExemple(r.exemple_demain || '');
    } catch (e) { setErreur(erreurDe(e, 'Chargement impossible')); }
  }, []);
  useEffect(() => { charger(); }, [charger]);

  if (erreur) return <Erreur texte={erreur} onRecharger={charger} />;
  if (!form) return <Chargement />;

  const maj = (bloc, k, v) => setForm((f) => ({ ...f, [bloc]: { ...f[bloc], [k]: v } }));
  const lignes = form.matin.messages.split('\n').map((l) => l.trim()).filter(Boolean);
  const modifie = JSON.stringify(form) !== JSON.stringify(versForm(reglages));
  const demain = new Date(Date.now() + 86400000);
  const jourDemain = JOURS[demain.getDay()];

  const enregistrer = async () => {
    setEnvoi(true);
    try {
      const r = await MessagesAdminService.enregistrerReglages({
        matin: { actif: form.matin.actif, heure: Number(form.matin.heure), messages: lignes },
        caisse: { actif: form.caisse.actif, heure: Number(form.caisse.heure) },
      });
      message(r.message || 'Réglages enregistrés');
      charger();
    } catch (e) { message(erreurDe(e, 'Enregistrement impossible'), true); } finally { setEnvoi(false); }
  };

  return (
    <>
      <section className="su-panneau pa-carte">
        <header className="pa-tete">
          <div>
            <h2><Sun size={17} /> Bonjour du matin</h2>
            <p>Chaque matin, chacun reçoit un petit mot pour bien commencer la journée. Un message par jour, pris à tour de rôle dans la liste. Les jours de fête, c'est le message de fête qui part à la place. Chacun peut le couper dans les paramètres de l'application.</p>
          </div>
          <Interrupteur id="ms-matin" actif={form.matin.actif} libelle="Envoyer le bonjour du matin" onChange={(v) => maj('matin', 'actif', v)} />
        </header>
        <div className="ms-grille">
          <div className="ms-colonne">
            <Champ id="ms-matin-h" libelle="Heure d'envoi" aide="Heure d'Abidjan et de Ouagadougou.">
              <select id="ms-matin-h" className="ms-select" value={form.matin.heure} onChange={(e) => maj('matin', 'heure', e.target.value)}>
                {heures(5, 11).map((h) => <option key={h} value={h}>{libHeure(h)}</option>)}
              </select>
            </Champ>
            <Champ id="ms-matin-msg" libelle={`Messages (${lignes.length}), un par ligne`}
              aide="Le titre est toujours « Bon lundi Awa ! » (le jour et le prénom changent). Tu peux aussi écrire {jour} dans le message.">
              <textarea id="ms-matin-msg" rows={10} value={form.matin.messages} onChange={(e) => maj('matin', 'messages', e.target.value)} />
            </Champ>
            <AideVariables />
            {!lignes.length && <div className="pa-alerte"><Info size={16} /> Liste vide : les messages de départ de Miyo seront remis.</div>}
          </div>
          <div className="pa-apercu ms-apercu">
            <p>Demain, Awa recevra</p>
            <Telephone titre={`Bon ${jourDemain} Awa !`} texte={modifie ? remplir(lignes[0] || '', { ...EXEMPLE, jour: jourDemain }) : remplir(exemple, { ...EXEMPLE, jour: jourDemain })} quand={libHeure(form.matin.heure)} />
            {modifie && <small className="ms-aide">Aperçu avec le premier message de ta liste.</small>}
          </div>
        </div>
      </section>

      <section className="su-panneau pa-carte">
        <header className="pa-tete">
          <div>
            <h2><Clock size={16} /> Rappel de caisse le soir</h2>
            <p>Si la caisse est encore ouverte à cette heure, le patron (et l'employé qui l'a ouverte) reçoit un rappel pour la compter et la clôturer. Une seule fois par caisse.</p>
          </div>
          <Interrupteur id="ms-caisse" actif={form.caisse.actif} libelle="Envoyer le rappel de caisse" onChange={(v) => maj('caisse', 'actif', v)} />
        </header>
        <div className="ms-grille">
          <Champ id="ms-caisse-h" libelle="Heure du rappel">
            <select id="ms-caisse-h" className="ms-select" value={form.caisse.heure} onChange={(e) => maj('caisse', 'heure', e.target.value)}>
              {heures(17, 23).map((h) => <option key={h} value={h}>{libHeure(h)}</option>)}
            </select>
          </Champ>
          <div className="pa-apercu ms-apercu">
            <p>Ce que verra le patron</p>
            <Telephone titre="Caisse pas encore clôturée" texte="La caisse ouverte à 08 h 05 par Awa est toujours ouverte. Comptez l'argent et clôturez-la avant de fermer la boutique." quand={libHeure(form.caisse.heure)} />
          </div>
        </div>
      </section>

      <div className="pa-pied ms-pied-fixe">
        <button type="button" className="su-btn" onClick={() => setForm(versForm(reglages))} disabled={!modifie || envoi}>Annuler</button>
        <button type="button" className="su-btn su-btn--primary" onClick={enregistrer} disabled={!modifie || envoi}><Save size={15} /> Enregistrer</button>
      </div>
    </>
  );
}

/* ================================================================== */
export default function Messages() {
  const [onglet, setOnglet] = useOnglet(ONGLETS.map((o) => o.id), 'envoyer');
  const [vueMessage, message] = useMessage();
  return (
    <div className="su cs ms">
      <EnTete titre="Messages" sous="Notifications sur les téléphones de tous ceux qui utilisent Miyo : annonces, fêtes, bonjour du matin et rappel de caisse." />
      <Onglets onglets={ONGLETS} actif={onglet} onChange={setOnglet} libelle="Sections des messages" />
      {onglet === 'envoyer' && <Envoyer message={message} />}
      {onglet === 'fetes' && <Fetes message={message} />}
      {onglet === 'automatiques' && <Automatiques message={message} />}
      {vueMessage}
    </div>
  );
}
