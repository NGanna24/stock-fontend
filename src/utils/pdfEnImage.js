// utils/pdfEnImage.js
// Transforme un PDF (facture, ticket) en une seule image PNG : les pages sont mises
// l'une sous l'autre. Sert à envoyer la facture en image sur WhatsApp (plus rapide
// à ouvrir qu'un PDF sur un téléphone).

let pdfjsCharge = null;
async function pdfjs() {
  if (!pdfjsCharge) {
    pdfjsCharge = import('pdfjs-dist').then((mod) => {
      // pdfjs-dist 3 est un module UMD : exports à la racine ou sous `default`
      const lib = mod?.GlobalWorkerOptions ? mod : (mod?.default || mod);
      lib.GlobalWorkerOptions.workerSrc = `${process.env.PUBLIC_URL || ''}/pdf.worker.min.js`;
      return lib;
    });
  }
  return pdfjsCharge;
}

/**
 * @param {Blob} blob PDF
 * @param {number} largeur largeur de l'image en pixels (lisible sur téléphone)
 * @returns {Promise<Blob>} image PNG
 */
export async function pdfEnImage(blob, largeur = 1240) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
  try {
    const pages = [];
    const max = Math.min(doc.numPages, 6); // au-delà, l'image deviendrait illisible
    for (let i = 1; i <= max; i++) {
      const page = await doc.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: largeur / base.width });
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      const ctx = c.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      pages.push(c);
    }
    const ecart = pages.length > 1 ? 16 : 0;
    const final = document.createElement('canvas');
    final.width = Math.max(...pages.map((p) => p.width));
    final.height = pages.reduce((h, p) => h + p.height, 0) + ecart * (pages.length - 1);
    const ctx = final.getContext('2d');
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(0, 0, final.width, final.height);
    let y = 0;
    for (const p of pages) {
      ctx.drawImage(p, 0, y);
      y += p.height + ecart;
    }
    return await new Promise((ok, ko) =>
      final.toBlob((b) => (b ? ok(b) : ko(new Error("Impossible de créer l'image"))), 'image/png')
    );
  } finally {
    doc.destroy();
  }
}
