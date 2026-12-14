// components/Entrepot/FicheStockPDF.jsx
// Documents imprimables de l'entrepôt, regroupés par emplacement :
//   - mode « stock »    : état du stock avec prix d'achat et valeur ;
//   - mode « comptage » : fiche de comptage pour l'inventaire (cases « Compté » et « Écart » à remplir à la main).
import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import { decomposerQuantite } from '../Transfert/TrModal';

const C = { ink: '#111827', muted: '#4B5563', soft: '#6B7280', line: '#D1D5DB', fond: '#F3F4F6', marque: '#C2410C' };
// Espaces fines des nombres français remplacées par des espaces simples (lisibles dans toutes les polices du PDF)
const propre = (t) => String(t ?? '').replace(/[  ]/g, ' ');
const nombre = (v) => propre(Math.round(Number(v || 0)).toLocaleString('fr-FR'));

const s = StyleSheet.create({
    page: { paddingTop: 30, paddingBottom: 46, paddingHorizontal: 30, fontFamily: 'Helvetica', fontSize: 9, color: C.ink },
    tete: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', borderBottomWidth: 2, borderBottomColor: C.marque, paddingBottom: 8, marginBottom: 12 },
    titre: { fontSize: 16, fontFamily: 'Helvetica-Bold' },
    sous: { fontSize: 9, color: C.muted, marginTop: 3 },
    droite: { textAlign: 'right', fontSize: 9, color: C.muted },
    zone: { marginTop: 10, marginBottom: 4, paddingVertical: 4, paddingHorizontal: 6, backgroundColor: C.fond, fontFamily: 'Helvetica-Bold', fontSize: 10 },
    ligne: { flexDirection: 'row', borderBottomWidth: 0.6, borderBottomColor: C.line, paddingVertical: 5, alignItems: 'center' },
    entete: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.ink, paddingBottom: 4, fontFamily: 'Helvetica-Bold', fontSize: 8, color: C.muted },
    n: { width: 22, color: C.soft },
    produit: { flex: 1, paddingRight: 6 },
    ou: { width: 84 },
    stock: { width: 110 },
    prix: { width: 62, textAlign: 'right' },
    valeur: { width: 70, textAlign: 'right' },
    case: { width: 62, height: 16, borderWidth: 0.8, borderColor: C.ink, marginLeft: 6 },
    caseTitre: { width: 62, marginLeft: 6, textAlign: 'center' },
    petit: { fontSize: 7.5, color: C.soft, marginTop: 1 },
    total: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10, fontFamily: 'Helvetica-Bold', fontSize: 10 },
    signatures: { flexDirection: 'row', marginTop: 24 },
    sign: { flex: 1, borderTopWidth: 0.8, borderTopColor: C.ink, paddingTop: 4, marginRight: 20, fontSize: 8.5, color: C.muted, height: 50 },
    pied: { position: 'absolute', bottom: 18, left: 30, right: 30, flexDirection: 'row', justifyContent: 'space-between', fontSize: 7.5, color: C.soft },
});

/** Regroupe les produits par emplacement (zone), les non rangés à la fin */
function parZone(produits) {
    const groupes = new Map();
    [...produits]
        .sort((a, b) => `${a.rayon || ''}${a.etagere || ''}${a.nom}`.localeCompare(`${b.rayon || ''}${b.etagere || ''}${b.nom}`, 'fr'))
        .forEach((p) => {
            const z = String(p.emplacement || '').trim() || 'Non rangé';
            if (!groupes.has(z)) groupes.set(z, []);
            groupes.get(z).push(p);
        });
    return [...groupes.entries()].sort(([a], [b]) => (a === 'Non rangé') - (b === 'Non rangé') || a.localeCompare(b, 'fr'));
}

export default function FicheStockPDF({ entrepot, produits, mode = 'stock', titreFiltre = null }) {
    const comptage = mode === 'comptage';
    const zones = parZone(produits);
    const total = produits.reduce((t, p) => t + Number(p.quantite_stock || 0) * Number(p.prix_achat || 0), 0);
    const date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
    let n = 0;

    return (
        <Document title={`${comptage ? 'Fiche de comptage' : 'État du stock'} - ${entrepot.nom}`} author="Miyo">
            <Page size="A4" style={s.page}>
                <View style={s.tete} fixed>
                    <View>
                        <Text style={s.titre}>{comptage ? 'FICHE DE COMPTAGE' : 'ÉTAT DU STOCK'}</Text>
                        <Text style={s.sous}>{propre(entrepot.nom)}{entrepot.ville ? ` · ${propre(entrepot.ville)}` : ''}{titreFiltre ? ` · ${propre(titreFiltre)}` : ''}</Text>
                    </View>
                    <View>
                        <Text style={s.droite}>{date}</Text>
                        <Text style={s.droite}>{produits.length} produit(s)</Text>
                    </View>
                </View>

                <View style={s.entete} fixed>
                    <Text style={s.n}>N°</Text>
                    <Text style={s.produit}>Produit</Text>
                    <Text style={s.ou}>Rayon · Étagère</Text>
                    <Text style={s.stock}>{comptage ? 'Stock affiché' : 'Stock'}</Text>
                    {comptage ? (
                        <>
                            <Text style={s.caseTitre}>Compté</Text>
                            <Text style={s.caseTitre}>Écart</Text>
                        </>
                    ) : (
                        <>
                            <Text style={s.prix}>Prix d'achat</Text>
                            <Text style={s.valeur}>Valeur</Text>
                        </>
                    )}
                </View>

                {zones.map(([zone, liste]) => (
                    <View key={zone}>
                        <Text style={s.zone} minPresenceAhead={30}>{propre(zone)} ({liste.length})</Text>
                        {liste.map((p) => {
                            n += 1;
                            return (
                                <View key={p.id_produit_entrepot} style={s.ligne} wrap={false}>
                                    <Text style={s.n}>{n}</Text>
                                    <View style={s.produit}>
                                        <Text>{propre(p.nom)}</Text>
                                        {(p.marque_nom || p.modele_nom) && <Text style={s.petit}>{propre([p.marque_nom, p.modele_nom].filter(Boolean).join(' · '))}</Text>}
                                    </View>
                                    <Text style={s.ou}>{propre([p.rayon, p.etagere].filter(Boolean).join(' · ') || '-')}</Text>
                                    <Text style={s.stock}>{propre(decomposerQuantite(p, p.quantite_stock).texte)}</Text>
                                    {comptage ? (
                                        <>
                                            <View style={s.case} />
                                            <View style={s.case} />
                                        </>
                                    ) : (
                                        <>
                                            <Text style={s.prix}>{nombre(p.prix_achat)}</Text>
                                            <Text style={s.valeur}>{nombre(Number(p.quantite_stock || 0) * Number(p.prix_achat || 0))}</Text>
                                        </>
                                    )}
                                </View>
                            );
                        })}
                    </View>
                ))}

                {comptage ? (
                    <View style={s.signatures} wrap={false}>
                        <Text style={s.sign}>Compté par (nom et signature)</Text>
                        <Text style={s.sign}>Vérifié par (nom et signature)</Text>
                    </View>
                ) : (
                    <View style={s.total} wrap={false}>
                        <Text>Valeur totale (prix d'achat) : {nombre(total)} FCFA</Text>
                    </View>
                )}

                <View style={s.pied} fixed>
                    <Text>Miyo · {propre(entrepot.nom)}</Text>
                    <Text render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`} />
                </View>
            </Page>
        </Document>
    );
}
