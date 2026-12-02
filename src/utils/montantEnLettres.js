// utils/montantEnLettres.js
// Montant écrit en toutes lettres, comme sur un carnet de factures :
//   187500 -> « cent quatre-vingt-sept mille cinq cents francs CFA »
// Règles françaises : vingt et cent prennent un s quand ils terminent le nombre ou précèdent million / milliard
// (quatre-vingts, deux cents millions), pas devant mille (deux cent mille) ; mille est invariable.

const UNITES = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf',
  'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const DIZAINES = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

// 0 à 99
function deuxChiffres(n) {
  if (n < 20) return UNITES[n];
  const d = Math.floor(n / 10);
  let u = n % 10;
  if (d === 7 || d === 9) u += 10; // soixante-dix, quatre-vingt-dix
  const base = DIZAINES[d];
  if (u === 0) return d === 8 ? 'quatre-vingts' : base;
  if ((u === 1 || u === 11) && d !== 8 && d !== 9) return `${base} et ${UNITES[u]}`; // vingt et un, soixante et onze
  return `${base}-${UNITES[u]}`;
}

// 0 à 999 ; `fin` = le groupe termine le nombre (pour le s de cents / quatre-vingts)
function troisChiffres(n, fin) {
  const c = Math.floor(n / 100);
  const r = n % 100;
  let txt = '';
  if (c > 0) txt = c === 1 ? 'cent' : `${UNITES[c]} cent${r === 0 && fin ? 's' : ''}`;
  if (r > 0) {
    let reste = deuxChiffres(r);
    if (!fin && reste === 'quatre-vingts') reste = 'quatre-vingt';
    txt = txt ? `${txt} ${reste}` : reste;
  }
  return txt;
}

export function nombreEnLettres(valeur) {
  let n = Math.round(Math.abs(Number(valeur) || 0));
  if (n === 0) return 'zéro';
  const groupes = [
    [1e9, 'milliard'],
    [1e6, 'million'],
    [1e3, 'mille'],
  ];
  const morceaux = [];
  for (const [taille, mot] of groupes) {
    const g = Math.floor(n / taille);
    n %= taille;
    if (!g) continue;
    if (mot === 'mille') morceaux.push(g === 1 ? 'mille' : `${troisChiffres(g, false)} mille`);
    else morceaux.push(`${troisChiffres(g, true)} ${mot}${g > 1 ? 's' : ''}`);
  }
  if (n > 0) morceaux.push(troisChiffres(n, true));
  return morceaux.join(' ');
}

/** « cent quatre-vingt-sept mille cinq cents francs CFA » */
export function montantEnLettres(valeur) {
  const texte = nombreEnLettres(valeur);
  return `${texte.charAt(0).toUpperCase()}${texte.slice(1)} francs CFA`;
}

export default montantEnLettres;
