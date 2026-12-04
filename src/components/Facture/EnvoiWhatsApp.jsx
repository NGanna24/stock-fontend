// components/Facture/EnvoiWhatsApp.jsx
// Envoyer la facture en IMAGE sur le WhatsApp du client.
// 1. Miyo prépare l'image de la facture (ticket, A4 ou A5) dès l'ouverture.
// 2. « Copier l'image et ouvrir WhatsApp » : l'image est copiée et la discussion du
//    client s'ouvre avec le message déjà écrit.
// 3. Dans WhatsApp : Ctrl+V (l'image apparaît), puis Entrée.
// WhatsApp ne permet pas, gratuitement, de déposer une image tout seul dans une
// discussion : le collage (Ctrl+V) est la seule étape à faire.
// Sur téléphone (navigateur), le partage du téléphone envoie l'image directement.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { X, Loader, Download, Send, Receipt, FileText } from 'lucide-react';
import FacturePDFService from '../../services/facturePDFService';
import { pdfEnImage } from '../../utils/pdfEnImage';
import { formatFacture } from '../../config/preferences';
import './FormatChoiceModal.css';

const FORMATS = [
  { cle: 'ticket', libelle: 'Ticket', icone: Receipt, largeur: 640 },
  { cle: 'a4', libelle: 'Facture A4', icone: FileText, largeur: 1240 },
  { cle: 'a5', libelle: 'Facture A5', icone: FileText, largeur: 1100 },
];

const fcfa = (v) => `${Math.round(Number(v) || 0).toLocaleString('fr-FR').replace(/ | /g, ' ')} FCFA`;

/** Numéro au format international sans « + » (2250707070707), ou null. */
function numeroWhatsApp(brut, pays = 'CI') {
  const texte = String(brut || '').replace(/[\s\-().]/g, '');
  if (!texte) return null;
  const avecPlus = texte.startsWith('00') ? `+${texte.slice(2)}` : texte;
  const n = parsePhoneNumberFromString(avecPlus, pays);
  return n && n.isValid() ? n.number.replace('+', '') : null;
}

const estMobile = () => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '');

export default function EnvoiWhatsApp({ isOpen, factureData, onClose, onDone }) {
  const magasin = factureData?.magasin || {};
  const prefere = formatFacture();
  const [format, setFormat] = useState(['ticket', 'a4', 'a5'].includes(prefere) ? prefere : 'ticket');
  const [telephone, setTelephone] = useState('');
  const [message, setMessage] = useState('');
  const [image, setImage] = useState(null); // { blob, url, format }
  const [preparation, setPreparation] = useState(false);
  const [erreur, setErreur] = useState(null);
  const [etape, setEtape] = useState(null); // 'copiee' après l'ouverture de WhatsApp
  const demande = useRef(0);

  // Valeurs de départ à chaque ouverture
  useEffect(() => {
    if (!isOpen || !factureData) return;
    setTelephone(factureData.telephone || '');
    const client = factureData.nomclient && factureData.nomclient !== 'Client' ? ` ${factureData.nomclient}` : '';
    const boutique = magasin.nom_commercial ? ` de ${magasin.nom_commercial}` : '';
    setMessage(
      `Bonjour${client}, voici votre facture N° ${factureData.numero_facture || factureData.numero_commande || ''}${boutique} : ${fcfa(factureData.montant_total)}. Merci pour votre confiance.`
    );
    setEtape(null);
    setErreur(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, factureData]);

  // Image préparée dès l'ouverture (et à chaque changement de format) : le clic copie tout de suite
  useEffect(() => {
    if (!isOpen || !factureData) return undefined;
    const id = ++demande.current;
    setPreparation(true);
    setErreur(null);
    (async () => {
      try {
        const pdf = await FacturePDFService.getBlob(factureData, format);
        const largeur = FORMATS.find((f) => f.cle === format)?.largeur || 1240;
        const blob = await pdfEnImage(pdf, largeur);
        if (id !== demande.current) return;
        setImage((ancien) => {
          if (ancien?.url) URL.revokeObjectURL(ancien.url);
          return { blob, url: URL.createObjectURL(blob), format };
        });
      } catch (e) {
        console.error('Image facture :', e);
        if (id === demande.current) setErreur("Impossible de préparer l'image de la facture.");
      } finally {
        if (id === demande.current) setPreparation(false);
      }
    })();
    return undefined;
  }, [isOpen, factureData, format]);

  // Libère l'image à la fermeture
  useEffect(() => {
    if (isOpen) return undefined;
    setImage((ancien) => {
      if (ancien?.url) URL.revokeObjectURL(ancien.url);
      return null;
    });
    return undefined;
  }, [isOpen]);

  const numero = useMemo(() => numeroWhatsApp(telephone), [telephone]);
  const nomFichier = useMemo(
    () => FacturePDFService.fileNameFor(factureData || {}, format).replace(/\.pdf$/i, '.png'),
    [factureData, format]
  );

  if (!isOpen || !factureData) return null;

  const pret = !!image && image.format === format && !preparation;
  const telInvalide = telephone.trim() !== '' && !numero;

  const ouvrirDiscussion = () => {
    const texte = encodeURIComponent(message.trim());
    const api = window.electronAPI;
    if (api?.ouvrirWhatsApp) {
      // Logiciel : l'application WhatsApp s'ouvre directement sur la discussion
      api.ouvrirWhatsApp(numero ? `whatsapp://send?phone=${numero}&text=${texte}` : `whatsapp://send?text=${texte}`);
    } else {
      window.open(numero ? `https://wa.me/${numero}?text=${texte}` : `https://wa.me/?text=${texte}`, '_blank', 'noopener');
    }
  };

  const telecharger = () => {
    if (!image) return;
    const a = document.createElement('a');
    a.href = image.url;
    a.download = nomFichier;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const envoyer = async () => {
    if (!pret || telInvalide) return;
    setErreur(null);
    // Téléphone : le partage du système joint l'image directement dans WhatsApp
    if (estMobile() && navigator.canShare) {
      const fichier = new File([image.blob], nomFichier, { type: 'image/png' });
      if (navigator.canShare({ files: [fichier] })) {
        try {
          await navigator.share({ files: [fichier], text: message.trim() });
          onDone?.();
          return;
        } catch (e) {
          if (e?.name === 'AbortError') return;
        }
      }
    }
    // Ordinateur : image copiée, puis discussion ouverte (Ctrl+V dans WhatsApp)
    try {
      await navigator.clipboard.write([new window.ClipboardItem({ 'image/png': image.blob })]);
    } catch (e) {
      console.error('Copie image :', e);
      setErreur("L'image n'a pas pu être copiée. Utilisez « Enregistrer l'image » puis glissez-la dans WhatsApp.");
      ouvrirDiscussion();
      return;
    }
    ouvrirDiscussion();
    setEtape('copiee');
  };

  return (
    <div className="fcm-overlay" onClick={() => onClose?.()}>
      <div className="fcm-modal ewa-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="ewa-titre">
        <div className="fcm-header">
          <div className="fcm-header-text">
            <h2 id="ewa-titre">Envoyer sur WhatsApp</h2>
            <p className="fcm-sub">
              Facture <strong>{factureData.numero_facture || factureData.numero_commande || '-'}</strong> en image
            </p>
          </div>
          <button type="button" className="fcm-close" onClick={() => onClose?.()} aria-label="Fermer">
            <X size={20} />
          </button>
        </div>

        <div className="fcm-body ewa-body">
          {erreur && <div className="fcm-error" role="alert">{erreur}</div>}

          {etape === 'copiee' ? (
            <div className="ewa-etapes" role="status">
              <p className="ewa-etapes-titre">WhatsApp s'ouvre sur la discussion{numero ? ' du client' : ''}.</p>
              <ol>
                <li>Cliquez dans la zone de message, puis appuyez sur <kbd>Ctrl</kbd> + <kbd>V</kbd> : l'image de la facture apparaît.</li>
                <li>Appuyez sur <kbd>Entrée</kbd> pour l'envoyer.</li>
                {!numero && <li>Choisissez d'abord le client dans WhatsApp (aucun numéro saisi).</li>}
              </ol>
              <p className="ewa-aide">WhatsApp ne s'est pas ouvert ? Vérifiez qu'il est installé sur cet ordinateur, ou utilisez WhatsApp Web.</p>
            </div>
          ) : (
            <>
              <div className="ewa-champ">
                <label htmlFor="ewa-tel">Numéro WhatsApp du client</label>
                <input
                  id="ewa-tel"
                  type="tel"
                  className={`ewa-input ${telInvalide ? 'has-error' : ''}`}
                  value={telephone}
                  onChange={(e) => setTelephone(e.target.value)}
                  placeholder="07 07 07 07 07"
                  autoComplete="off"
                />
                {telInvalide && <small className="ewa-erreur">Numéro invalide : vérifiez-le (avec l'indicatif s'il n'est pas ivoirien, ex. +226…).</small>}
                {!telephone.trim() && <small className="ewa-aide">Sans numéro, vous choisirez le client dans WhatsApp.</small>}
              </div>

              <div className="ewa-champ">
                <span className="ewa-label">Version</span>
                <div className="ewa-formats" role="radiogroup" aria-label="Version de la facture">
                  {FORMATS.map((f) => {
                    const Icone = f.icone;
                    return (
                      <button
                        key={f.cle}
                        type="button"
                        role="radio"
                        aria-checked={format === f.cle}
                        className={`ewa-format ${format === f.cle ? 'is-actif' : ''}`}
                        onClick={() => setFormat(f.cle)}
                      >
                        <Icone size={15} /> {f.libelle}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ewa-champ">
                <label htmlFor="ewa-msg">Message</label>
                <textarea id="ewa-msg" className="ewa-input ewa-textarea" rows={3} value={message} onChange={(e) => setMessage(e.target.value)} />
              </div>

              <div className="ewa-apercu" aria-busy={preparation || undefined}>
                {preparation || !image ? (
                  <span className="ewa-apercu-attente"><Loader size={18} className="fcm-spin" /> Préparation de l'image…</span>
                ) : (
                  <img src={image.url} alt={`Facture ${factureData.numero_facture || ''}`} />
                )}
              </div>
            </>
          )}
        </div>

        <div className="ewa-pied">
          <button type="button" className="ewa-btn" onClick={telecharger} disabled={!pret}>
            <Download size={15} /> Enregistrer l'image
          </button>
          {etape === 'copiee' ? (
            <>
              <button type="button" className="ewa-btn" onClick={() => setEtape(null)}>Retour</button>
              <button type="button" className="ewa-btn ewa-btn--principal" onClick={() => { onDone?.(); onClose?.(); }}>Terminé</button>
            </>
          ) : (
            <button type="button" className="ewa-btn ewa-btn--principal" onClick={envoyer} disabled={!pret || telInvalide || !message.trim()}>
              {preparation ? <Loader size={15} className="fcm-spin" /> : <Send size={15} />}
              {estMobile() ? "Envoyer l'image" : "Copier l'image et ouvrir WhatsApp"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
