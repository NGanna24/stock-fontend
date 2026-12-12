// components/Facture/FactureA5PDF.jsx
// ============================================================
// FACTURE « CARNET » (A5 par défaut, ou A4 avec taille="A4")
// Reprend la page d'un carnet de factures : cadre du magasin en haut à gauche,
// N°, client et adresse à droite, tableau Réf / Désignation / Qté / PU TTC /
// Montant TTC avec ses lignes vides, Montant Total TTC, somme en lettres.
// A5 (148 x 210 mm) ou A4 : même page, agrandie de √2 en A4. Traits noirs, numéro en orange Miyo.
// Au-delà des lignes d'une page, le tableau continue sur la page suivante.
// ============================================================
import React from 'react';
import { Document, Page, Text, View, StyleSheet, Image } from '@react-pdf/renderer';
import { preparerFacture } from './FactureModeles';
import CachetSignature from '../Documents/CachetSignature';
import { montantEnLettres } from '../../utils/montantEnLettres';
import { quantiteAvecUnite } from '../../utils/uniteFacture';

const C = {
  encre: '#1C1917',
  encre2: '#44403C',
  gris: '#78716C',
  trait: '#1C1917',
  orange: '#C2410C',
};

const LIGNES_MIN = 20; // lignes du tableau sur une page, comme le carnet
const nombre = (n) => Math.round(Number(n) || 0).toLocaleString('fr-FR').replace(/[  ]/g, ' ');

const STYLES = {
  page: { paddingTop: 20, paddingBottom: 26, paddingHorizontal: 20, fontFamily: 'Helvetica', fontSize: 8, color: C.encre },

  // En-tête
  tete: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  cadre: { width: '54%', minHeight: 72, borderWidth: 0.8, borderColor: C.trait, padding: 6, flexDirection: 'row' },
  logo: { width: 40, height: 40, objectFit: 'contain', marginRight: 6 },
  cadreTxt: { flex: 1 },
  nom: { fontSize: 10.5, fontWeight: 'bold', marginBottom: 2 },
  slogan: { fontSize: 7, color: C.encre2, marginBottom: 2 },
  petit: { fontSize: 7, color: C.encre2, marginBottom: 1 },
  droite: { width: '43%' },
  titre: { flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'baseline', marginBottom: 2 },
  titreTxt: { fontSize: 11, fontWeight: 'bold', marginRight: 6 },
  numero: { fontSize: 11, fontWeight: 'bold', color: C.orange },
  date: { fontSize: 7.5, color: C.encre2, textAlign: 'right', marginBottom: 8 },
  champ: { flexDirection: 'row', alignItems: 'flex-end', marginBottom: 6 },
  champLib: { fontSize: 8, marginRight: 4 },
  champVal: { flex: 1, borderBottomWidth: 0.6, borderBottomColor: C.encre2, borderBottomStyle: 'dotted', fontSize: 8.5, fontWeight: 'bold', paddingBottom: 1, minHeight: 11 },

  // Tableau
  table: { borderLeftWidth: 0.8, borderRightWidth: 0.8, borderColor: C.trait },
  // Filet du haut sur l'en-tête : il se répète avec lui en haut de chaque page
  thead: { flexDirection: 'row', borderTopWidth: 0.8, borderBottomWidth: 0.8, borderColor: C.trait },
  th: { fontSize: 7.5, fontWeight: 'bold', textAlign: 'center', paddingVertical: 3 },
  tr: { flexDirection: 'row', borderBottomWidth: 0.5, borderBottomColor: C.trait, minHeight: 15 },
  td: { fontSize: 7.8, paddingVertical: 3, paddingHorizontal: 3 },
  sep: { borderRightWidth: 0.6, borderRightColor: C.trait },
  cR: { width: '14%' },
  cD: { width: '36%' },
  cQ: { width: '14%', textAlign: 'center' }, // « 2 Cartons »
  cP: { width: '17%', textAlign: 'right' },
  cM: { width: '19%', textAlign: 'right' },

  // Total
  totalLigne: { flexDirection: 'row' },
  totalLib: { width: '81%', textAlign: 'right', fontSize: 8.5, fontWeight: 'bold', paddingVertical: 4, paddingRight: 6 },
  totalVal: { width: '19%', borderWidth: 0.8, borderTopWidth: 0, borderColor: C.trait, textAlign: 'right', fontSize: 9, fontWeight: 'bold', paddingVertical: 4, paddingHorizontal: 3 },
  reglement: { fontSize: 7, color: C.encre2, textAlign: 'right', marginTop: 2 },

  // Somme en lettres et pied
  lettres: { flexDirection: 'row', alignItems: 'flex-end', marginTop: 8 },
  lettresLib: { fontSize: 7.5, fontStyle: 'italic', marginRight: 4 },
  lettresVal: { flex: 1, borderBottomWidth: 0.6, borderBottomColor: C.encre2, borderBottomStyle: 'dotted', fontSize: 8, fontWeight: 'bold', paddingBottom: 1 },
  signature: { alignItems: 'flex-end', marginTop: 6 },
  mention: { position: 'absolute', bottom: 12, left: 20, right: 20, textAlign: 'center', fontSize: 7.5, fontStyle: 'italic', color: C.encre2 },
  pageNum: { position: 'absolute', bottom: 12, right: 20, fontSize: 6.5, color: C.gris },
};

// Styles à l'échelle de la page : tailles, marges et traits multipliés par k (A4 = √2 × A5)
const agrandir = (styles, k) => Object.fromEntries(Object.entries(styles).map(([nom, regles]) => [
  nom,
  Object.fromEntries(Object.entries(regles).map(([cle, v]) => [cle, typeof v === 'number' ? Math.round(v * k * 100) / 100 : v])),
]));
const FEUILLES = {
  A5: StyleSheet.create(STYLES),
  A4: StyleSheet.create(agrandir(STYLES, Math.SQRT2)),
};

export default function FactureA5PDF({ data, taille = 'A5' }) {
  const format = taille === 'A4' ? 'A4' : 'A5';
  const s = FEUILLES[format];
  const Cellule = ({ style, children, dernier }) => (
    <Text style={[s.td, style, dernier ? {} : s.sep]}>{children}</Text>
  );
  const f = preparerFacture(data);
  const brutes = f.d.lignes || [];
  const lignes = f.lignes.map((l, i) => ({
    ...l,
    index: i,
    ref: brutes[i]?.modele_nom || brutes[i]?.reference || '',
  }));
  const vides = Math.max(0, LIGNES_MIN - lignes.length);
  const client = f.d.nomclient || '';

  return (
    <Document title={`${f.doc.bon ? 'Bon de commande' : 'Facture'} ${f.d.numero_facture || ''}`}>
      <Page size={format} style={s.page} wrap>
        {/* En-tête : magasin à gauche, facture et client à droite */}
        <View style={s.tete}>
          <View style={s.cadre}>
            {f.logo ? <Image src={f.logo} style={s.logo} /> : null}
            <View style={s.cadreTxt}>
              <Text style={s.nom}>{f.nom}</Text>
              {f.magasin.slogan ? <Text style={s.slogan}>{f.magasin.slogan}</Text> : null}
              {f.adresse ? <Text style={s.petit}>{f.adresse}</Text> : null}
              {f.telephones ? <Text style={s.petit}>Tél : {f.telephones}</Text> : null}
              {f.mentions.map((m) => <Text key={m} style={s.petit}>{m}</Text>)}
            </View>
          </View>

          <View style={s.droite}>
            <View style={[s.titre, f.doc.bon ? { flexDirection: 'column', alignItems: 'flex-end' } : {}]}>
              <Text style={[s.titreTxt, f.doc.bon ? { marginRight: 0, marginBottom: 2 } : {}]}>{f.doc.titre}</Text>
              <Text style={s.numero}>N° {f.d.numero_facture || ''}</Text>
            </View>
            <Text style={s.date}>Date : {f.date}</Text>
            <View style={s.champ}>
              <Text style={s.champLib}>{f.doc.tiersLib} :</Text>
              <Text style={s.champVal}>{client}</Text>
            </View>
            <View style={s.champ}>
              <Text style={s.champLib}>Adresse :</Text>
              <Text style={s.champVal}>{f.d.adresse || ''}</Text>
            </View>
            {f.d.telephone ? (
              <View style={s.champ}>
                <Text style={s.champLib}>Tél :</Text>
                <Text style={s.champVal}>{f.d.telephone}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Tableau du carnet */}
        <View style={s.table}>
          <View style={s.thead} fixed>
            <Text style={[s.th, s.cR, s.sep]}>Réf</Text>
            <Text style={[s.th, s.cD, s.sep]}>Désignation</Text>
            <Text style={[s.th, s.cQ, s.sep]}>Qté</Text>
            <Text style={[s.th, s.cP, s.sep, { textAlign: 'center' }]}>PU TTC</Text>
            <Text style={[s.th, s.cM, { textAlign: 'center' }]}>Montant TTC</Text>
          </View>
          {lignes.map((l) => (
            <View key={l.numero} style={s.tr} wrap={false}>
              <Cellule style={s.cR}>{l.ref}</Cellule>
              <Cellule style={s.cD}>{l.nom}{l.remise ? ` (remise ${l.remise} %)` : ''}</Cellule>
              <Cellule style={s.cQ}>{quantiteAvecUnite(l.qte, brutes[l.index] || {}, nombre)}</Cellule>
              <Cellule style={s.cP}>{nombre(l.prix)}</Cellule>
              <Cellule style={s.cM} dernier>{nombre(l.total)}</Cellule>
            </View>
          ))}
          {Array.from({ length: vides }, (_, i) => (
            <View key={`vide-${i}`} style={s.tr} wrap={false}>
              <Cellule style={s.cR}> </Cellule>
              <Cellule style={s.cD}> </Cellule>
              <Cellule style={s.cQ}> </Cellule>
              <Cellule style={s.cP}> </Cellule>
              <Cellule style={s.cM} dernier> </Cellule>
            </View>
          ))}
        </View>

        {/* Total, somme en lettres, cachet */}
        <View wrap={false}>
          <View style={s.totalLigne}>
            <Text style={s.totalLib}>Montant Total TTC</Text>
            <Text style={s.totalVal}>{nombre(f.total)}</Text>
          </View>
          {f.paye > 0 && f.reste > 0 ? (
            <Text style={s.reglement}>Déjà payé : {nombre(f.paye)} F · Reste à payer : {nombre(f.reste)} F</Text>
          ) : null}
          <View style={s.lettres}>
            <Text style={s.lettresLib}>{f.doc.bon ? 'Arrêté le présent bon de commande à la somme de :' : 'Arrêtée la présente facture à la somme de :'}</Text>
            <Text style={s.lettresVal}>{montantEnLettres(f.total)}</Text>
          </View>
          <View style={s.signature}>
            <CachetSignature type={f.doc.type} paiement={f.paiement} petit />
          </View>
        </View>

        {f.doc.bon ? null : <Text style={s.mention} fixed>Facturation de la TVA non autorisée</Text>}
        <Text
          style={s.pageNum}
          fixed
          render={({ pageNumber, totalPages }) => (totalPages > 1 ? `${pageNumber} / ${totalPages}` : '')}
        />
      </Page>
    </Document>
  );
}
