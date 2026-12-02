// components/Facture/FormatChoiceModal.jsx
import React, { useEffect, useRef, useState } from 'react';
import { formatFacture } from '../../config/preferences';
import { Receipt, FileText, Download, Printer, Loader, X } from 'lucide-react';
import FacturePDFService from '../../services/facturePDFService';
import ApercuImpression from '../Impression/ApercuImpression';
import './FormatChoiceModal.css';

const FormatChoiceModal = ({ isOpen, factureData, action = 'print', onClose, onDone }) => {
  const [loading, setLoading] = useState(null); // 'ticket' | 'a4' | 'a5' | null
  const [error, setError] = useState(null);
  const [apercu, setApercu] = useState(null); // 'ticket' | 'a4' | 'a5' | null
  // Format choisi dans Paramètres : on saute la question
  const auto = useRef(false);

  useEffect(() => {
    if (!isOpen || !factureData) { auto.current = false; return; }
    const pref = formatFacture();
    if (pref === 'demander' || auto.current) return;
    auto.current = true;
    handleChoice(pref);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, factureData]);

  if (!isOpen || !factureData) return null;

  const isDownload = action === 'download';

  const title = isDownload
    ? 'Télécharger quelle version ?'
    : 'Imprimer quelle version ?';

  const subtitle = isDownload
    ? 'Choisissez le format du fichier PDF'
    : 'Choisissez le format à imprimer';

  const handleChoice = async (format) => {
    setLoading(format);
    setError(null);
    try {
      if (isDownload) {
        // Téléchargement
        if (format === 'ticket') {
          await FacturePDFService.downloadTicketPDF(factureData);
        } else if (format === 'a5') {
          await FacturePDFService.downloadA5PDF(factureData);
        } else {
          await FacturePDFService.downloadPDF(factureData);
        }
      } else {
        // Impression : on passe d'abord par l'aperçu (choix de l'imprimante + impression)
        setLoading(null);
        setApercu(format);
        return;
      }
      onDone?.(format);
    } catch (e) {
      console.error('FormatChoiceModal error:', e);
      setError(e.message || 'Erreur lors de l\'opération');
      setLoading(null);
    }
  };

  const canClose = !loading;

  if (apercu) {
    const ticket = apercu === 'ticket';
    const a5 = apercu === 'a5';
    return (
      <ApercuImpression
        titre={ticket ? 'Ticket' : a5 ? 'Facture A5' : 'Facture A4'}
        sousTitre={factureData.numero_facture}
        etroit={ticket}
        typeDocument={ticket ? 'ticket' : 'facture'}
        getBlob={() => FacturePDFService.getBlob(factureData, apercu)}
        fileName={FacturePDFService.fileNameFor(factureData, apercu)}
        printOptions={ticket ? (taille) => FacturePDFService.optionsTicketElectron(taille) : a5 ? { pageSize: 'A5' } : undefined}
        onClose={() => { setApercu(null); if (auto.current) onClose?.(); }}
        onPrinted={(res) => { if (!res?.fallback) onDone?.(apercu); }}
      />
    );
  }

  return (
    <div
      className="fcm-overlay"
      onClick={() => canClose && onClose?.()}
    >
      <div className="fcm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="fcm-header">
          <div className="fcm-header-text">
            <h2>{title}</h2>
            <p className="fcm-sub">
              Facture <strong>{factureData.numero_facture || '-'}</strong>
            </p>
          </div>
          <button
            type="button"
            className="fcm-close"
            onClick={() => canClose && onClose?.()}
            disabled={!canClose}
            aria-label="Fermer"
          >
            <X size={20} />
          </button>
        </div>

        <div className="fcm-body">
          <p className="fcm-question">{subtitle}</p>

          {error && (
            <div className="fcm-error" role="alert">
              {error}
            </div>
          )}

          <div className="fcm-choices">
            <button
              type="button"
              className="fcm-choice fcm-choice--ticket"
              onClick={() => handleChoice('ticket')}
              disabled={!!loading}
            >
              <span className="fcm-choice-icon">
                {loading === 'ticket' ? (
                  <Loader size={26} className="fcm-spin" />
                ) : (
                  <Receipt size={26} />
                )}
              </span>
              <span className="fcm-choice-title">Ticket</span>
              <span className="fcm-choice-sub">80mm thermique</span>
              <span className="fcm-choice-action">
                {isDownload ? (
                  <><Download size={13} /> Télécharger</>
                ) : (
                  <><Printer size={13} /> Imprimer</>
                )}
              </span>
            </button>

            <button
              type="button"
              className="fcm-choice fcm-choice--a4"
              onClick={() => handleChoice('a4')}
              disabled={!!loading}
            >
              <span className="fcm-choice-icon">
                {loading === 'a4' ? (
                  <Loader size={26} className="fcm-spin" />
                ) : (
                  <FileText size={26} />
                )}
              </span>
              <span className="fcm-choice-title">Facture A4</span>
              <span className="fcm-choice-sub">Format classique</span>
              <span className="fcm-choice-action">
                {isDownload ? (
                  <><Download size={13} /> Télécharger</>
                ) : (
                  <><Printer size={13} /> Imprimer</>
                )}
              </span>
            </button>

            <button
              type="button"
              className="fcm-choice fcm-choice--a5"
              onClick={() => handleChoice('a5')}
              disabled={!!loading}
            >
              <span className="fcm-choice-icon">
                {loading === 'a5' ? (
                  <Loader size={26} className="fcm-spin" />
                ) : (
                  <FileText size={22} />
                )}
              </span>
              <span className="fcm-choice-title">Facture A5</span>
              <span className="fcm-choice-sub">Modèle carnet</span>
              <span className="fcm-choice-action">
                {isDownload ? (
                  <><Download size={13} /> Télécharger</>
                ) : (
                  <><Printer size={13} /> Imprimer</>
                )}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default FormatChoiceModal;