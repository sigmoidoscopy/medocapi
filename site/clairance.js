// Repère, dans les passages du RCP, les seuils de fonction rénale qui comprennent une valeur donnée.
// Le texte est cité tel quel : le site montre où lire, il ne calcule pas de dose.
// Un seuil douteux (autre unité, enfant, colonne incertaine) n'est pas retenu, et un tableau non compris est signalé.
import { cle } from './interactions.js';

const N = '(\\d{1,3}(?:\\.\\d+)?)';
const OP = '(>=|<=|>|<)?\\s*';
const UNITE = '(?:\\s*ml\\s*\\/\\s*min(?:\\s*\\/\\s*1\\.73\\s*m\\s*[²2])?)?';
const INTERVALLE = new RegExp(`${OP}${N}${UNITE}\\s*(-|a|et|jusqu'a)\\s*${OP}${N}`, 'g');
const ENCADREE = new RegExp(`${N}${UNITE}\\s*(<=|<|>=|>)\\s*(c[l1]\\s*cr\\w*|clairance[a-z ]*|dfge?)\\s*(<=|<|>=|>)\\s*${N}`, 'g');
const BORNE = new RegExp(`(>=|<=|>|<)\\s*${N}`, 'g');
// Juste après un nombre, ces unités disent qu'il ne s'agit pas d'une clairance.
const AUTRE_UNITE = /^\s*(ml\s*\/\s*min\s*\/\s*kg|m[gm]|g\b|kg|[µμu]?mol|micro|ans?\b|mois|semaines?|jours?|heures?|h\b|%|ui\b|ml(?!\s*\/\s*min)|fois|m2|cm|comprim|prises?|doses?|patients)/;
const MESURE = /clairance|cl\s*cr|c[l1]cr|cockcroft|dfg|filtration|ml\s*\/\s*min/;

/** Écriture commune : sans accents, opérateurs en signes, tirets simples, virgule décimale en point. */
const normaliser = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[‐‑‒–—−]/g, '-').replace(/’/g, '\'').replace(/≥|⩾/g, '>=').replace(/≤|⩽/g, '<=').replace(/(\d),(\d)/g, '$1.$2').replace(/ml\s*\/\s*mn\b/g, 'ml/min').replace(/\s+/g, ' ')
  .replace(/superieure?s? ou egale?s? a|(?:au moins|a partir de)(?= \d)/g, '>=').replace(/inferieure?s? ou egale?s? a/g, '<=')
  .replace(/superieure?s? a|au[- ]dessus de|plus de(?= \d)/g, '>').replace(/inferieure?s? a|en[- ]dessous de|au[- ]dessous de|moins de(?= \d)/g, '<');

const mesureDe = (t) => {
  const dfg = Math.max(t.lastIndexOf('dfg'), t.lastIndexOf('filtration'));
  const cl = Math.max(t.lastIndexOf('clairance'), t.search(/c[l1]\s?cr(?!.*c[l1]\s?cr)/), t.lastIndexOf('cockcroft'));
  return dfg > cl ? 'dfg' : 'clcr';
};

/**
 * Seuils d'un texte : [{ min, max, minExclu, maxExclu, mesure }]. cellule : texte d'une colonne de clairance, où l'unité
 * est dans l'en-tête ; ailleurs, le nombre doit être suivi de mL/min ou précédé de près par « clairance » ou « DFG ».
 */
export function seuils(texte, { cellule = false, mesure } = {}) {
  let t = normaliser(texte);
  const out = [];
  const retenir = (m, fin, plage) => {
    const suite = t.slice(fin);
    if (AUTRE_UNITE.test(suite)) return false;
    const avant = t.slice(Math.max(0, m.index - 90), m.index);
    if (!cellule && !/^\s*\)?\s*ml\s*\/\s*min/.test(suite) && !/ml\s*\/\s*min/.test(m[0]) && !/(clairance|c[l1]\s?cr|dfge?|filtration)[^.;\d]*$/.test(avant)) return false;
    out.push({ ...plage, mesure: mesure ?? mesureDe(t.slice(0, fin + 25)) });
    return true;
  };
  // « 40 < ClCr < 80 »
  t = t.replace(ENCADREE, (brut, a, op1, mot, op2, b, index) => {
    if (op1[0] !== op2[0]) return brut;
    const [min, max, bas, haut] = op1[0] === '<' ? [a, b, op1, op2] : [b, a, op2, op1];
    out.push({ min: Number(min), max: Number(max), minExclu: bas.length === 1, maxExclu: haut.length === 1, mesure: mesure ?? mesureDe(t.slice(0, index + brut.length)) });
    return '#'.repeat(brut.length);
  });
  t = t.replace(INTERVALLE, (...m) => {
    const [brut, op1, a, lien, op2, b] = m;
    const index = m.at(-2);
    // « 30 et 60 » n'est un intervalle qu'après « entre », ou avec des signes : « >= 30 et < 60 ».
    if (lien === 'et' && !op1 && !op2 && !/entre\s*$/.test(t.slice(0, index))) return brut;
    if (lien === 'et' && op1 && op2 && op1[0] === op2[0]) return brut;
    const [x, y] = [Number(a), Number(b)];
    if (x === y) return brut;
    const plage = x < y
      ? { min: x, max: y, minExclu: op1 === '>', maxExclu: op2 === '<' }
      : { min: y, max: x, minExclu: op2 === '>', maxExclu: op1 === '<' };
    retenir({ index, 0: brut }, index + brut.length, plage);
    return '#'.repeat(brut.length); // mêmes positions, mais plus relu comme une borne seule
  });
  for (const m of t.matchAll(BORNE)) {
    const v = Number(m[2]);
    retenir(m, m.index + m[0].length, m[1][0] === '<' ? { min: 0, max: v, minExclu: false, maxExclu: m[1] === '<' } : { min: v, max: Infinity, minExclu: m[1] === '>', maxExclu: false });
  }
  return out;
}

/** Une valeur peut être un nombre ou une plage [min, max] (« sévère ») : un seuil la concerne alors dès qu'il la recoupe. */
const plage = (v) => (Array.isArray(v) ? v : [v, v]);
const comprend = (s, valeurs) => {
  const v = valeurs[s.mesure];
  if (v == null) return false;
  const [bas, haut] = plage(v);
  return (s.minExclu ? haut > s.min : haut >= s.min) && (s.maxExclu ? bas < s.max : bas <= s.max);
};

// Sans chiffre dans le RCP, repères usuels des stades de la maladie rénale chronique.
const STADES = { legere: [60, 90], moderee: [30, 60], modere: [30, 60], severe: [0, 30], grave: [0, 30], terminale: [0, 15] };
const STADE = 'legere|moderee?|severe|grave|terminale';
const GRAVITE_SEULE = new RegExp(`insuffisan\\w* (?:renal\\w*|renaux)(?: chronique)? (?:${STADE})`);
const GRAVITE = new RegExp(`insuffisan\\w* (?:renal\\w*|renaux)(?: (?:ou|et|et ou) hepatiques?)?(?: chronique)? (${STADE})s?(?: (?:a|ou|et) (${STADE})s?)?\\b`, 'g');

// « Chez l'insuffisant rénal, la dose doit être réduite » : sans stade, la phrase vaut pour toute insuffisance rénale.
const SANS_STADE = /insuffisan\w* (?:renal\w*|renaux)|(?:fonction renale|reins?) (?:est )?(?:alteree?|diminuee?|reduite)|alteration de la fonction renale/;
const CONSIGNE = /contre indi|recommand|deconseill|adapt|ajust|redui|diminu|posologi|\bdoses?\b|pruden|precaution|surveill|necessaire|evite/;

/** Vrai si une phrase vise la valeur ; 'usuel' si c'est par un mot (« sévère ») et non par un seuil chiffré, 'general' si aucun stade n'est donné. */
export function vise(phrase, valeurs) {
  const chiffres = seuils(phrase);
  if (chiffres.length) return chiffres.some((s) => comprend(s, valeurs));
  if (/ml\s*\/\s*min/i.test(phrase)) return false; // seuil chiffré mais non compris : pas de repli sur le mot
  for (const m of cle(phrase).matchAll(GRAVITE)) {
    const plages = [m[1], m[2]].filter(Boolean).map((g) => STADES[g]);
    const [bas, haut] = plage(valeurs.clcr);
    if (haut >= Math.min(...plages.map((p) => p[0])) && bas < Math.max(...plages.map((p) => p[1]))) return 'usuel';
  }
  // sansStade : 'consigne' retient les phrases qui disent quoi faire, 'tout' sert aux contre-indications, souvent réduites à « Insuffisance rénale ».
  if (valeurs.sansStade && !GRAVITE_SEULE.test(cle(phrase)) && SANS_STADE.test(cle(phrase)) && (valeurs.sansStade === 'tout' || CONSIGNE.test(cle(phrase)))) return 'general';
  return false;
}

const debutSeuil = (texte, mesure) => {
  const t = normaliser(texte).trim();
  return /^(\(?\s*)?(>|<|\d|entre|de |cl|dfg)/.test(t) ? seuils(texte, { cellule: true, mesure }) : [];
};

/**
 * grille : lignes de cellules { lignes: [texte], ...}, cellules fusionnées répétées. Renvoie null si aucune colonne de clairance
 * n'est reconnue, sinon les lignes visées [{ section, cellules: [{ titre, texte }], cible: [[ligne, colonne, n° de ligne interne]] }].
 */
export function lignesVisees(grille, valeurs) {
  return parColonne(grille, valeurs) ?? parColonne(grille[0]?.map((_, c) => grille.map((l) => l[c])) ?? [], valeurs, true);
}

function parColonne(grille, valeurs, transposee = false) {
  const largeur = Math.max(0, ...grille.map((l) => l.length));
  const texte = (l, c) => grille[l]?.[c]?.lignes.join(' ') ?? '';
  for (let c = 0; c < largeur; c++) {
    let entete = -1;
    for (let l = 0; l < grille.length && l < 5; l++) {
      if (MESURE.test(normaliser(texte(l, c))) && !debutSeuil(texte(l, c)).length) entete = l;
    }
    const titre = entete >= 0 ? normaliser(grille.slice(0, entete + 1).map((_, l) => texte(l, c)).join(' ')) : '';
    const premiere = entete + 1;
    const lisible = (l) => (entete >= 0 || /ml\s*\/\s*min/i.test(texte(l, c))) && grille[l]?.[c]?.lignes.some((x) => debutSeuil(x).length);
    if (!grille.some((_, l) => l >= premiere && lisible(l))) continue;
    // « Clairance » en titre au-dessus de plusieurs colonnes, une par tranche : ce sens de lecture n'est pas le bon.
    const surPlusieurs = entete >= 0 && grille[entete].filter((x, k) => x === grille[entete][c] && debutSeuil(texte(premiere, k)).length).length > 1;
    if (surPlusieurs) return null;
    const mesure = titre ? mesureDe(titre) : undefined;
    // Titres sur deux étages : « Dose journalière » puis « Dose initiale | Dose maximale », sous la même case de clairance.
    let finTitres = Math.max(premiere, 1);
    while (entete >= 0 && finTitres < grille.length && (grille[finTitres][c] === grille[entete][c] || !texte(finTitres, c))) finTitres++;
    const titres = grille[0].map((_, k) => [...new Set(grille.slice(0, finTitres).map((_, l) => texte(l, k)).filter(Boolean))].join(' – '));
    const visees = [];
    let section = '';
    for (let l = premiere; l < grille.length; l++) {
      const ligne = grille[l];
      if (ligne.every((x) => x === ligne[0]) && ligne[0]) { section = texte(l, 0); continue; }
      const seuil = ligne[c];
      if (!seuil) continue;
      seuil.lignes.forEach((x, i) => {
        if (!debutSeuil(x, mesure).some((s) => comprend(s, valeurs))) return;
        const n = seuil.lignes.length;
        // Plusieurs tranches dans une même case : on ne prend la ligne de même rang que si le compte est identique.
        const choisir = (k) => (n > 1 && ligne[k]?.lignes.length === n ? i : null);
        const cellules = ligne.map((x2, k) => ({ titre: titres[k], texte: choisir(k) != null ? x2.lignes[i] : texte(l, k), seul: n > 1 && k !== c && choisir(k) == null && !!x2 }));
        // Si aucune autre case n'a le même nombre de lignes, la dose exacte est incertaine.
        visees.push({ section, cellules: cellules.filter((x2, k) => k === c || (x2.texte && ligne[k] !== ligne[k - 1])), incertain: n > 1 && !ligne.some((_, k) => k !== c && choisir(k) != null),
          cible: ligne.map((_, k) => (transposee ? [k, l, choisir(k)] : [l, k, choisir(k)])) });
      });
    }
    return visees;
  }
  return null;
}

const ENFANT = /enfant|pediatri|nourrisson|adolescen|nouveau ne/;

/** Tableau de PDF : numéros des lignes dont la première colonne comprend la valeur ; null si cette colonne n'est pas une clairance. */
export function lignesTexteVisees(brut, valeurs) {
  const lignes = brut.split('\n');
  let titre = '';
  let lu = false;
  let enfant = false;
  const out = [];
  lignes.forEach((l, i) => {
    // Plusieurs tableaux peuvent se suivre dans le même bloc, l'un pour l'adulte, l'autre pour l'enfant.
    if (/^\s*tableau\s*\d/i.test(l)) { titre = ''; enfant = false; }
    if (ENFANT.test(cle(l))) enfant = true;
    if (/adulte/.test(cle(l))) enfant = false;
    const premiere = l.trim().split(/\s{3,}/)[0];
    const aGauche = l.search(/\S/) < 12;
    const s = aGauche && l.trim() ? debutSeuil(premiere, titre ? mesureDe(titre) : undefined) : [];
    if (s.length && (MESURE.test(titre) || /ml\s*\/\s*min/i.test(premiere))) {
      if (enfant) return;
      lu = true;
      if (s.some((x) => comprend(x, valeurs))) out.push(i);
    } else if (aGauche && !s.length) titre += ` ${normaliser(premiere)}`;
  });
  return lu ? out : null;
}

const adulte = (t) => !ENFANT.test(cle(t)) || /adulte/.test(cle(t));
const decouper = (t) => t.split(/(?<=[.;])\s+(?=[A-ZÀ-Ý«•])/);

/**
 * extraits : sortie de passages(). Renvoie { trouves, nonLus } : trouves = [{ unite, textes | lignes | brut, usuel, suite }],
 * nonLus = nombre de tableaux dont les tranches n'ont pas été comprises. grille(node) donne les cellules d'un tableau HTML.
 */
export function viserExtraits(extraits, valeurs, grille) {
  const trouves = [];
  let nonLus = 0;
  for (const e of extraits ?? []) {
    let contexte = e.contexte ?? '';
    for (let i = 0; i < e.unites.length; i++) {
      const u = e.unites[i];
      if (u.tableau) {
        if (!MESURE.test(normaliser(u.texte))) continue;
        if (!adulte(contexte) || !adulte(e.unites[i - 1]?.texte ?? '') || !adulte(u.texte) || !seuils(u.texte, { cellule: true }).length) continue;
        const lignes = u.brut ? lignesTexteVisees(u.brut, valeurs) : lignesVisees(grille(u.node), valeurs);
        if (!lignes) nonLus++;
        else if (lignes.length) trouves.push(u.brut ? { unite: u, brut: lignes } : { unite: u, lignes });
        continue;
      }
      if (u.titre || (u.texte.length < 90 && !/[.;:,]$/.test(u.texte) && !/^[•●-]/.test(u.texte))) contexte = u.texte;
      if (!adulte(u.texte) || !adulte(`${contexte} ${u.texte}`)) continue;
      const phrases = decouper(u.texte);
      const textes = [];
      let usuel = false;
      let general = true;
      phrases.forEach((p, k) => {
        const v = vise(p, valeurs);
        if (!v) return;
        if (v === 'usuel') usuel = true;
        if (v !== 'general') general = false;
        if (textes.at(-1) !== p) textes.push(p);
        const suivante = phrases[k + 1]; // « Chez ces patients, la dose… »
        if (suivante && !seuils(suivante).length && !vise(suivante, valeurs)) textes.push(suivante);
      });
      if (!textes.length) continue;
      const suite = [];
      // Un titre ou une phrase qui annonce une liste n'a de sens qu'avec ce qui suit.
      if (/:$/.test(u.texte) || contexte === u.texte) {
        for (let j = i + 1; j < e.unites.length && suite.length < 8; j++) {
          const s = e.unites[j];
          if (s.titre || s.tableau || seuils(s.texte).length) break;
          if (/:$/.test(u.texte) && suite.length && !s.puce && !/^[•●▪–-]/.test(s.texte)) break;
          suite.push(s.texte);
        }
      }
      trouves.push({ unite: u, textes, suite, usuel, general });
    }
  }
  return { trouves, nonLus };
}

const BORNES = { age: [18, 120], poids: [25, 350], creatinine: [20, 2500] };
const plausible = (valeurs, noms) => noms.every((k) => valeurs[k] >= BORNES[k][0] && valeurs[k] <= BORNES[k][1]);

/** Clairance de la créatinine en mL/min (Cockcroft et Gault, adulte), créatinine en µmol/L ; null si une valeur manque ou est invraisemblable. */
export function cockcroft({ age, poids, creatinine, femme }) {
  if (!plausible({ age, poids, creatinine }, ['age', 'poids', 'creatinine'])) return null;
  return ((140 - age) * poids * (femme ? 1.04 : 1.23)) / creatinine;
}

/** DFG estimé en mL/min/1,73 m² (CKD-EPI 2009, sans facteur ethnique), créatinine en µmol/L. */
export function ckdEpi({ age, creatinine, femme }) {
  if (!plausible({ age, creatinine }, ['age', 'creatinine'])) return null;
  const r = creatinine / 88.4 / (femme ? 0.7 : 0.9);
  return 141 * Math.min(r, 1) ** (femme ? -0.329 : -0.411) * Math.max(r, 1) ** -1.209 * 0.993 ** age * (femme ? 1.018 : 1);
}
