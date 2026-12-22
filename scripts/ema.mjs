// Rubriques d'un RCP européen, à partir du texte du PDF de l'EMA (`pdftotext -layout`).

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

const TITRES_PARTIES = [/^\s*4\.\s?2\.?\s+Posologie/i, /^\s*4\.\s?3\.?\s+Contre/i, /^\s*4\.\s?4\.?\s+Mises?\s+en\s+garde/i, /^\s*4\.\s?5\.?\s+Interactions?/i];

/**
 * Rubriques 4.2 à 4.4 et 4.6 (fonction rénale, grossesse et allaitement), avec leur mise en page. Le PDF contient un RCP par dosage
 * ou par forme, et la posologie peut y différer : chacun est gardé, les textes identiques sont regroupés.
 */
export function lireParties(texte) {
  // Seul le nombre en bas de page est un numéro de page : ailleurs, un nombre isolé peut être une dose de tableau.
  const lignes = texte.split('\f').flatMap((page) => page.replace(/\n\s*\d{1,3}\s*$/, '').split('\n'));
  const debuts = lignes.flatMap((l, i) => (/^\s*1\.\s+D[ÉE]NOMINATION DU M[ÉE]DICAMENT/i.test(l) ? [i] : []));
  const parties = new Map();
  debuts.forEach((debut, n) => {
    const rcp = lignes.slice(debut, debuts[n + 1]);
    const bornes = TITRES_PARTIES.map((m) => rcp.findIndex((l) => m.test(l) && l.trim().length < 100));
    if (bornes.some((b, i) => b < 0 || (i && b <= bornes[i - 1]))) return; // étiquetage, ou RCP illisible
    const fin = rcp.findIndex((l) => /^\s*2\.\s+COMPOSITION/i.test(l));
    const nom = rcp.slice(1, fin < 0 ? 4 : fin).map((l) => l.trim()).filter(Boolean).join(' ; ');
    const extraire = (de, a) => rcp.slice(de + 1, a).join('\n').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').replace(/^\n+|\n+$/g, '');
    const rubriques = Object.fromEntries(['4.2', '4.3', '4.4'].map((id, i) => [id, extraire(bornes[i], bornes[i + 1])]));
    // Vide si la rubrique est introuvable : le site la signale alors comme non lue.
    const [de, a] = [/^\s*4\.\s?6\.?\s+\p{Lu}/u, /^\s*4\.\s?7\.?\s+\p{Lu}/u]
      .map((m) => rcp.findIndex((l, i) => i > bornes[3] && m.test(l) && l.trim().length < 100));
    rubriques['4.6'] = de > 0 && a > de ? extraire(de, a) : '';
    const k = JSON.stringify(rubriques);
    if (parties.has(k)) parties.get(k).nom += ` ; ${nom}`;
    else parties.set(k, { nom, rubriques });
  });
  return [...parties.values()];
}
