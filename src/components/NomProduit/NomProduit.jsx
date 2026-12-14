import "./NomProduit.css";

/**
 * Nom du produit avec son modèle juste en dessous.
 * Exemple : « Amortisseur - Yuxing » puis « CG125 ».
 */
export default function NomProduit({ nom, modele, className = "", fort = false }) {
  const Nom = fort ? "strong" : "span";
  return (
    <span className={`np ${className}`.trim()}>
      <Nom className="np-nom">{nom || "-"}</Nom>
      {modele ? <span className="np-modele">{modele}</span> : null}
    </span>
  );
}

/** Version texte (titres, infobulles, recherche) : « Amortisseur - Yuxing CG125 ». */
export const nomEtModele = (nom, modele) => [nom, modele].filter(Boolean).join(" ");
