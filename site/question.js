// Question clinique dans la recherche principale : « tinzaparine 3500 UI insuffisant rénal ».
// Lecture par règles, sans accès à la page (testée dans test/) : médicament, dosage et situation du patient.
import { aLeMot, normalize, parMotEntier, search } from './search.js';
import { estIndication, estPropose } from './indications.js';
import { SELS, sansSel } from './interactions.js';

const NOMBRE = '\\d{1,3}(?: \\d{3})+|\\d+(?:\\.\\d+)?';
const UNITES = { kg: [1e6, 'mg'], g: [1000, 'mg'], gr: [1000, 'mg'], gramme: [1000, 'mg'], grammes: [1000, 'mg'], mg: [1, 'mg'], milligrammes: [1, 'mg'], 'µg': [0.001, 'mg'], ug: [0.001, 'mg'], mcg: [0.001, 'mg'],
  microgramme: [0.001, 'mg'], microgrammes: [0.001, 'mg'], ui: [1, 'ui'], unites: [1, 'ui'], u: [1, 'ui'], mui: [1e6, 'ui'], 'million ui': [1e6, 'ui'], 'millions ui': [1e6, 'ui'], "million d'ui": [1e6, 'ui'], "millions d'ui": [1e6, 'ui'], '%': [1, '%'] };
const DOSE = new RegExp(`(?<![\\w.])(${NOMBRE}) ?(${Object.keys(UNITES).sort((a, b) => b.length - a.length).join('|')})(?![a-zµ])`, 'g');
const propre = (s) => normalize(s).replace(/μ/g, 'µ').replace(/[\s\u00a0\u202f]+/g, ' ').replace(/’/g, '\'').replace(/\bul\b|u\.i\.?(?![a-z])/g, 'ui').trim();
const enDose = (n, u) => ({ valeur: Math.round(Number(n.replace(/ /g, '')) * UNITES[u][0] * 1e6) / 1e6, unite: UNITES[u][1], brut: Number(n.replace(/ /g, '')) });

/** Dosages écrits dans un texte, ramenés au mg ou à l'UI : « 1 g » et « 1000 mg » se valent. */
export const dosages = (texte) => [...propre(texte).matchAll(DOSE)].map((m) => enDose(m[1], m[2]));
const memeDose = (voulue, d) => (voulue.unite ? d.unite === voulue.unite && d.valeur === voulue.valeur : d.brut === voulue.valeur || (d.unite !== '%' && d.valeur === voulue.valeur));

const STADES = { legere: [60, 89], leger: [60, 89], moderee: [30, 59], modere: [30, 59], severe: [0, 29], grave: [0, 29], terminale: [0, 14], terminal: [0, 14],
  1: [90, 200], 2: [60, 89], 3: [30, 59], '3a': [45, 59], '3b': [30, 44], 4: [15, 29], 5: [0, 14] };
const STADE = '(?: chronique)?(?: (?:a un |au |de )?(?:stade )?(legere?|moderee?|severe|grave|terminale?)s?| stade (3 ?[ab]|[1-5]))?';
const VAL = '(\\d{1,3}(?:\\.\\d+)?)';
const ML = '(?: ?ml ?/ ?mi?n(?:ute)?(?: ?/ ?1\\.73 ?m ?[2²])?)';
// Chaque motif peut être précédé d'une négation : la situation est alors retirée de la question sans être retenue.
const NEGATION = '(?:\\b(?:sans|non|pas(?: (?:de|d\'))?) ?(?:une? )?)?';
const motif = (source) => new RegExp(`(${NEGATION})(?<!\\w)(?:${source})(?!\\w)`, 'g');

const entre = (a, b) => [Math.min(a, b), Math.max(a, b)].map(Math.floor);
function valeurs(signe, a, b) {
  const n = Number(a);
  if (b) return entre(n, Number(b));
  if (/^(<|inf|sous|moins|en d)/.test(signe ?? '')) return [0, Math.max(0, Math.ceil(n) - (/=|egal/.test(signe) ? 0 : 1))];
  if (/^(>|sup|plus|au d)/.test(signe ?? '')) return [Math.floor(n), 200];
  return [Math.floor(n), Math.floor(n)];
}
const SIGNE = '(<=?|>=?|inferieure?(?: ou egale?)? a|superieure?(?: ou egale?)? a|sous|moins de|plus de|en dessous de|au dessus de)';

/** Situations reconnues, dans l'ordre de lecture. lire(m) renvoie ce qui précise la situation. */
const SITUATIONS = [
  ['rein', motif(`(?:clairance|cl ?cr|clcreat|cl|dfge?|tfge?|debit de filtration glomerulaire)(?: de la creatinine(?:mie)?| creatinine)?(?: (?:a|de|est|=|:))* ?(?:entre )?${SIGNE}? ?${VAL}(?: ?(?:-|et|a) ?${VAL})?${ML}?`),
    (m) => ({ clairance: valeurs(m[2], m[3], m[4]) })],
  ['rein', motif(`${SIGNE}? ?${VAL}(?: ?(?:-|et|a) ?${VAL})?${ML}`), (m) => ({ clairance: valeurs(m[2], m[3], m[4]) })],
  ['rein', motif('(?:hemo|peritoneale? )?dialys\\w*(?: peritoneale)?|hemodialys\\w*'), () => ({ dialyse: true })],
  ['rein', motif(`insuffisan\\w* (?:renal\\w*|renaux)${STADE}`), (m) => (m[2] || m[3] ? { clairance: STADES[(m[2] ?? m[3]).replace(' ', '')] } : {})],
  ['rein', motif(`(?:irc?t?|mrc|maladie renale)${STADE}`), (m) => (m[2] || m[3] ? { clairance: STADES[(m[2] ?? m[3]).replace(' ', '')] } : /^irct/.test(m[0]) ? { clairance: [0, 14] } : {})],
  ['rein', motif('(?:fonction |atteinte )?(?:renale?|renaux)(?: alteree?)?|reins?'), () => ({})],
  ['foie', motif('insuffisan\\w* (?:hepat\\w*)(?: (?:legere?|moderee?|severe|grave)s?)?|(?:fonction |atteinte |maladie )?hepatiques?(?: alteree?)?|hepatopath\\w*|cirrho\\w*|child(?:[ -]pugh)?(?: [abc])?|foie|ih'), () => ({})],
  ['allaitement', motif('(?:femme )?allait\\w*|lactation'), () => ({})],
  ['grossesse', motif('(?:femme |patiente )?enceintes?|grossesses?|gestante?'), () => ({})],
];
const AGE = /(?<![\w.])(?:agee?s? de )?(\d{1,3}(?:\.\d+)?) ?(ans?|mois|semaines?|jours)(?!\w)/;
const AGE_MOT = motif('(?:(?:sujet|patient|personne)e?s? )?(?:tres )?agee?s?|geriatri\\w*|vieillards?');
const ENFANT = motif('(?:petits? )?enfants?|nourrissons?|bebes?|pediatri\\w*|nouveaux?[ -]nes?|adolescente?s?');
const VIDES = new Set(('j ai un une le la les l d de du des et en ou pour chez avec est ce que qu quel quelle quels quelles qui dois puis je on peut faut il elle son sa ses mon ma au aux a par si y n '
  + 'dose doses dosage posologie adapter adaptation adaptee ajuster ajustement donner prescrire prescription possible contre indique contreindique indication patient patiente patients femme homme sujet traitement medicament '
  + 'sous cas lors pendant sur comment combien quoi faire utiliser autorise autorisee ayant atteint atteinte presentant mg ui severe chronique').split(' '));

const mots = (s) => s.split(/[^a-z0-9]+/).filter(Boolean);
const debuts = new WeakMap(); // liste de spécialités -> mots qui peuvent ouvrir un nom de médicament

/** Mots par lesquels commence un nom, et mots des substances hors sels. */
function vocabulaire(items) {
  if (!debuts.has(items)) {
    const v = new Set();
    for (const i of items) {
      const [premier] = mots(i.nomNorm).filter((m) => m.length > 2);
      if (premier && !/^\d/.test(premier)) v.add(premier);
      for (const [nom] of i.substances) { const m = mots(normalize(nom)).find((x) => x.length > 2 && !SELS.has(x)); if (m) v.add(m); }
    }
    debuts.set(items, [...v].sort());
  }
  return debuts.get(items);
}
// « fer » est un mot entier ; un début de nom demande cinq lettres, sinon « anti » ou « rhino » ouvriraient un médicament.
const ouvre = (items, mot, entier) => mot.length > 2 && !PAS_UN_NOM.has(mot) && !/^\d/.test(mot) && vocabulaire(items).some((v) => v === mot || (!entier && mot.length > 4 && v.startsWith(mot)));
// Mots de noms de spécialités qui, dans une question, désignent plutôt une maladie ou une forme.
const PAS_UN_NOM = new Set('gastro herpes mycose rhino cholesterol helicobacter collyre pollens'.split(' '));
const HOMEOPATHIE = /hom[ée]opath|boiron|lehning|weleda|degre de dilution/;
const sansHomeopathie = new WeakMap();
function utiles(items) {
  if (!sansHomeopathie.has(items)) sansHomeopathie.set(items, items.filter((i) => !HOMEOPATHIE.test(`${i.nomNorm} ${i.subNorm} ${normalize(i.titulaire)}`)));
  return sansHomeopathie.get(items);
}
/** Spécialités qui portent le mot entier, sinon celles où il commence un mot : « fer » n'est pas Ferriprox. */
function avecMot(items, mot) {
  const exacts = items.filter((i) => aLeMot(i, mot));
  return exacts.length ? exacts : items.filter((i) => parMotEntier(i, mot));
}

/** Substances de la spécialité que la question ne nomme pas. */
const nonCitees = (i, noms) => [...new Set(i.substances.map(([nom]) => sansSel(nom)))].filter((s) => !noms.some((n) => ` ${s}`.includes(` ${n}`))).length;

/** Du plus proche de la demande au plus lointain : pas d'autre substance, voie orale, nom qui commence par le mot cherché. */
function classer(items, noms) {
  const rang = (i) => [
    estPropose(i) ? 0 : 1, nonCitees(i, noms),
    i.voies.includes('orale') ? 0 : 1, i.nomNorm.startsWith(noms[0]) ? 0 : 1, / \+ \d/.test(i.nomNorm) ? 1 : 0]; // « 15 mg + 20 mg » : boîte d'initiation
  return items.map((i) => ({ i, r: rang(i) }))
    .sort((a, b) => a.r.reduce((d, x, k) => d || x - b.r[k], 0) || a.i.nom.localeCompare(b.i.nom, 'fr', { numeric: true })).map((x) => x.i);
}

/** Médicaments nommés dans un texte : { medicaments: [{ mots, dose, doseAbsente, items }], ignores }. */
export function lireMedicaments(texte, toutes) {
  const items = utiles(toutes);
  const voulues = [];
  let t = propre(texte).replace(DOSE, (_, n, u) => { voulues.push({ ...enDose(n, u), ecrit: `${n} ${u}`, a: voulues.length }); return ` @${voulues.length - 1} `; });
  t = t.replace(new RegExp(`(?<![\\w.@])(${NOMBRE})(?![\\w.])`, 'g'), (_, n) => { voulues.push({ valeur: Number(n.replace(/ /g, '')), ecrit: n }); return ` @${voulues.length - 1} `; });
  // « herpès » ou « gastro » sont des indications avant d'être des débuts de nom (Herpesedermyl, Gastrografine).
  const indication = estIndication(t);
  const groupes = [];
  const ignores = [];
  for (const m of t.split(/[^a-z0-9@]+/).filter(Boolean)) {
    const g = groupes.at(-1);
    if (m[0] === '@') {
      const dose = voulues[Number(m.slice(1))];
      if (g && !g.dose) g.dose = dose;
      else ignores.push(dose.ecrit);
      continue;
    }
    if (g?.mots.at(-1) === 'vitamine' && /^[a-z]\d{0,2}$/.test(m)) { // « vitamine D » : la lettre compte
      const lettre = g.items.filter((i) => parMotEntier(i, 'vitamine') && new RegExp(`\\bvitamine ${m}`).test(`${i.nomNorm} ${i.subNorm}`));
      if (lettre.length) { g.items = lettre; g.mots.push(m); } else ignores.push(`vitamine ${m}`);
      continue;
    }
    if (VIDES.has(m)) continue;
    const communs = g && avecMot(g.items, m);
    if (communs?.length) { g.items = communs; g.mots.push(m); continue; }
    if (ouvre(items, m, indication)) {
      const trouves = avecMot(items, m);
      if (trouves.length) { groupes.push({ mots: [m], items: trouves }); continue; }
    }
    ignores.push(m);
  }
  const medicaments = groupes.map(({ mots: noms, dose, items: trouves }) => {
    const exacts = dose ? trouves.filter((i) => dosages(i.nom).some((d) => memeDose(dose, d))) : trouves;
    return { mots: noms, dose: dose?.ecrit ?? null, doseAbsente: !!dose && !exacts.length, items: classer(exacts.length ? exacts : trouves, noms) };
  });
  return { medicaments, ignores };
}

/** Recherche par nom qui comprend « 3500ui », « 1g » ou « 1000 mg » ; sert quand la recherche simple ne trouve rien. */
export function chercherAvecDose(items, q) {
  const { medicaments, ignores } = lireMedicaments(q, items);
  return medicaments.length === 1 && medicaments[0].dose && !medicaments[0].doseAbsente && !ignores.length ? medicaments[0].items : [];
}

/**
 * { medicaments, situations: [{ id, clairance?, dialyse? }], age (années), ignores, personnel } ;
 * null si la recherche n'est pas une question : pas de situation, ou un nom de spécialité écrit tel quel (« … enfants »).
 */
export function lireQuestionClinique(question, items) {
  let t = ` ${propre(question)} `.replace(/[?!;,]/g, ' ').replace(/insuffisan(\w*) (renal\w*|hepat\w*) (?:et|ou) (renal\w*|hepat\w*)/, 'insuffisan$1 $2 insuffisance $3');
  const situations = [];
  const ajouter = (id, plus = {}) => {
    const deja = situations.find((s) => s.id === id);
    if (!deja) situations.push({ id, ...plus });
    // Une clairance chiffrée, lue en premier, l'emporte sur « sévère ».
    else for (const [k, v] of Object.entries(plus)) deja[k] ??= v;
  };
  const retirer = (id, re, lire = () => ({})) => {
    t = t.replace(re, (...m) => { if (!m[1]) ajouter(id, lire(m)); return ' '; });
  };
  for (const [id, re, lire] of SITUATIONS) retirer(id, re, lire);
  let age = null;
  t = t.replace(AGE, (_, n, u) => { age = Number(n) / (u[0] === 'a' ? 1 : u[0] === 'm' ? 12 : u[0] === 's' ? 52 : 365); return ' '; });
  retirer('enfant', ENFANT);
  if (age != null && age >= 65) ajouter('age');
  retirer('age', AGE_MOT);
  let poids = null;
  t = t.replace(/(?<![\w.])(\d{1,3}(?:\.\d+)?) ?(?:kgs?|kilos?)(?!\w)/, (_, n) => { poids = Number(n); return ' '; });
  if ((age != null && age < 18) || (age == null && poids != null && poids <= 30)) ajouter('enfant');
  if (!situations.length || search(items, question).some((i) => parMotEntier(i, question))) return null;
  const { medicaments, ignores } = lireMedicaments(t.replace(/[<>=:]/g, ' '), items);
  if (poids != null && !situations.some((s) => s.id === 'enfant')) ignores.push(`${poids} kg`);
  if (age != null && age >= 18 && age < 65) ignores.push(`${age} ans`);
  return { medicaments, situations, age, ignores, personnel: age != null || poids != null || situations.some((s) => s.clairance) };
}
