// pages/SuperAdmin/Console/Journal.jsx
// Un seul journal, en 3 onglets : ce qui se passe dans les magasins, ce qui a été fait
// dans la console (audit), et les connexions (avec les comptes à surveiller).
// Remplace « Activité », « Journal d'audit » et la partie connexions de « Sécurité ».
import React from 'react';
import { Store, ShieldCheck, LogIn } from 'lucide-react';
import Activite from '../Suivi/Activite';
import Audit from '../Suivi/Audit';
import Securite from '../Suivi/Securite';
import { EnTete, Integre, Onglets } from '../Suivi/outils';
import { useOnglet } from './commun';
import './Console.css';

const ONGLETS = [
  { id: 'magasins', titre: 'Dans les magasins', icone: Store },
  { id: 'console', titre: 'Dans la console', icone: ShieldCheck },
  { id: 'connexions', titre: 'Connexions', icone: LogIn },
];

export default function Journal() {
  const [onglet, setOnglet] = useOnglet(ONGLETS.map((o) => o.id), 'magasins');
  return (
    <div className="su cs">
      <EnTete titre="Journal" sous="Qui a fait quoi, où et quand : magasins, console et connexions." />
      <Onglets onglets={ONGLETS} actif={onglet} onChange={setOnglet} libelle="Sections du journal" />
      <Integre>
        {onglet === 'magasins' && <Activite />}
        {onglet === 'console' && <Audit />}
        {onglet === 'connexions' && <Securite partie="connexions" />}
      </Integre>
    </div>
  );
}
