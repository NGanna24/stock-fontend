// pages/SuperAdmin/Console/Argent.jsx
// Tout l'argent des abonnements au même endroit, en 3 onglets :
//   Encaisser (paiements reçus, échéances, relances) · Revenus (graphiques) · Rapports (période, export, impression).
// Remplace les pages « Abonnements », « Revenus » et « Rapports ».
import React from 'react';
import { Wallet, LineChart, FileText } from 'lucide-react';
import Abonnements from '../Abonnements/Abonnements';
import Revenus from '../Suivi/Revenus';
import Rapports from '../Suivi/Rapports';
import { EnTete, Integre, Onglets } from '../Suivi/outils';
import { useOnglet } from './commun';
import './Console.css';

const ONGLETS = [
  { id: 'encaisser', titre: 'Encaisser', icone: Wallet },
  { id: 'revenus', titre: 'Revenus', icone: LineChart },
  { id: 'rapports', titre: 'Rapports', icone: FileText },
];

export default function Argent() {
  const [onglet, setOnglet] = useOnglet(ONGLETS.map((o) => o.id), 'encaisser');
  return (
    <div className="su cs">
      <EnTete titre="Argent" sous="Les paiements des patrons, ce qui est encaissé et ce qui est attendu." />
      <Onglets onglets={ONGLETS} actif={onglet} onChange={setOnglet} libelle="Sections de l'argent" />
      <Integre>
        {onglet === 'encaisser' && <Abonnements />}
        {onglet === 'revenus' && <Revenus />}
        {onglet === 'rapports' && <Rapports />}
      </Integre>
    </div>
  );
}
