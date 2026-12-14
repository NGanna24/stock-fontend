// pages/SuperAdmin/Console/Reglages.jsx
// Réglages de la plateforme (maintenance, annonce, application mobile, tarif)
// et comptes de la console. « Mon compte » est à part (menu de ton nom, en haut à droite).
import React from 'react';
import Parametres from '../Suivi/Parametres';

export default function Reglages() {
  return <Parametres mode="plateforme" />;
}
