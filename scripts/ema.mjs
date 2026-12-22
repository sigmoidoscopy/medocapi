// Rubriques 4.3 et 4.5 d'un RCP européen, à partir du texte du PDF de l'EMA (`pdftotext -layout`).

const TITRES = {
  '4.3': /^\s*4\.\s?3\.?\s+Contre-?\s?indications?\s*$/i,
  '4.5': /^\s*4\.\s?5\.?\s+Interactions?\b/i,
};
const RUBRIQUE = /^\s*(4\.\s?[1-9]|5\.\s?[1-3]?|5)\.?\s+\p{Lu}/u;

/** Recolle les lignes d'un paragraphe ; une ligne courte suivie d'une majuscule est un intertitre. */
function paragraphes(lignes) {
  const large = Math.max(...lignes.map((l) => l.trim().length));
  const out = [];
  let debut = true;
  for (const [i, brute] of lignes.entries()) {
    const l = brute.trim();
    if (/^\d{1,3}$/.test(l)) continue; // numéro de page
    if (!l) {
      // Un saut de page au milieu d'une phrase n'est pas une fin de paragraphe.
      const suivante = lignes.slice(i + 1).find((s) => s.trim() && !/^\s*\d{1,3}\s*$/.test(s))?.trim() ?? '';
      if (!/^\p{Ll}/u.test(suivante)) debut = true;
      continue;
    }
    if (debut || /^[•●▪–-]\s/.test(l)) out.push(l);
    else out.push(`${out.pop()} ${l}`);
    debut = l.length < large * 0.7 && /^\p{Lu}/u.test(lignes[i + 1]?.trim() ?? '');
  }
  return out;
}

/** [{ texte, titre }], au format attendu par lireRcp ; null si les rubriques sont introuvables. */
export function lireEma(texte) {
  const lignes = texte.replace(/\f/g, '\n').split('\n');
  const blocs = [];
  for (const [numero, motif] of Object.entries(TITRES)) {
    // Le PDF répète le RCP pour chaque dosage : le premier suffit.
    const debut = lignes.findIndex((l) => motif.test(l));
    if (debut < 0) return null;
    let fin = debut + 1;
    while (fin < lignes.length && !RUBRIQUE.test(lignes[fin])) fin++;
    if (fin === lignes.length) return null;
    blocs.push({ texte: `${numero} ${numero === '4.3' ? 'Contre-indications' : 'Interactions'}`, titre: true });
    let contenu = lignes.slice(debut + 1, fin);
    if (numero === '4.5') while (contenu.length && /^\s*(formes?\s+)?(d.)?interactions?\s*$/i.test(contenu[0])) contenu = contenu.slice(1);
    const textes = paragraphes(contenu);
    if (!textes.length) return null;
    blocs.push(...textes.map((t) => ({ texte: t })));
  }
  const atc = /code\s+ATC\s*:?\s*([A-Z]\s?\d\s?\d(?:\s?[A-Z]){0,2}(?:\s?\d\s?\d)?)\b/i.exec(texte);
  if (atc) blocs.push({ texte: '5. Propriétés', titre: true }, { texte: `Code ATC : ${atc[1]}` });
  return blocs;
}
