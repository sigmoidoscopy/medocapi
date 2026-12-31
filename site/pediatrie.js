// Pédiatrie : lecture de la question, choix du schéma selon l'âge et le poids, calcul de la dose. Sans accès à la page (testé dans test/).
import { BESOINS, MEDICAMENTS } from './pediatrie-donnees.js';
import { normalize } from './search.js';

const nombreFr = (n, max = 2) => n.toLocaleString('fr-FR', { maximumFractionDigits: max });
// 5,25 / 0,05 donne 104,99999… : sans cette marge, l'arrondi vers le bas perdrait une unité.
const plancher = (x, pas) => Math.floor(x / pas + 1e-9) * pas;

export const ageEnClair = (mois) => (mois < 24 ? `${nombreFr(mois, 1)} mois` : `${nombreFr(Math.floor((mois / 12) * 10) / 10)} ans`);

export const correspond = (s, { age, poids }) => (!s.age || (age >= s.age[0] && age < s.age[1]))
  && (s.poidsMin == null || poids >= s.poidsMin) && (s.poidsPlus == null || poids > s.poidsPlus)
  && (s.poidsMax == null || poids <= s.poidsMax || (s.poidsMax % 1 > 0.85 && poids < Math.ceil(s.poidsMax)));

/** Schémas d'un médicament qui répondent au besoin : ceux qui le nomment, sinon ceux qui n'en nomment aucun. */
export function schemasPour(med, besoin) {
  if (!besoin) return med.schemas;
  const propres = med.schemas.filter((s) => s.pour?.includes(besoin));
  return propres.length ? propres : med.schemas.filter((s) => !s.pour);
}

const bornesPoids = (s) => [s.poidsMin != null && `${nombreFr(s.poidsMin)} kg ou plus`, s.poidsPlus != null && `plus de ${nombreFr(s.poidsPlus)} kg`,
  s.poidsMax != null && (s.poidsMax % 1 > 0.85 ? `moins de ${Math.ceil(s.poidsMax)} kg` : `${nombreFr(s.poidsMax)} kg au plus`)].filter(Boolean).join(', ');
const bornesAge = ([a, b]) => (a && b < 216 ? `de ${ageEnClair(a)} à moins de ${ageEnClair(b)}` : a ? `à partir de ${ageEnClair(a)}` : b < 216 ? `moins de ${ageEnClair(b)}` : '');
export const bornes = (s) => [s.age && bornesAge(s.age), bornesPoids(s)].filter(Boolean).join(', ');

/** { schemas } utilisables pour cet enfant, ou { raison } de l'écarter. */
export function evaluer(med, enfant, besoin) {
  if (med.exclu) return { schemas: [], raison: med.exclu };
  const possibles = schemasPour(med, besoin);
  const schemas = possibles.filter((s) => correspond(s, enfant));
  if (schemas.length) return { schemas };
  const parAge = possibles.filter((s) => !s.age || (enfant.age >= s.age[0] && enfant.age < s.age[1]));
  const utiles = parAge.length ? parAge : possibles;
  return { schemas: [], raison: `Prévu ici : ${[...new Set(utiles.map(bornes))].join(' ; ')}.` };
}

/** Dose d'un schéma calculé. choix : { dose par kg, prises }. Renvoie { erreur } si la dose sort de la fourchette. */
export function calculer(s, poids, choix = {}) {
  const base = s.parJour ?? s.parPrise;
  const [min, max, propose] = base;
  const dose = choix.dose ?? propose;
  const prises = choix.prises ?? s.prises[0];
  if (!(dose >= min && dose <= max)) return { erreur: `Hors de la fourchette de référence (${nombreFr(min, 3)}${min === max ? '' : ` à ${nombreFr(max, 3)}`}).` };
  const brutJour = s.parJour ? dose * poids : dose * poids * prises;
  let jour = brutJour;
  if (s.maxJour) jour = Math.min(jour, s.maxJour);
  if (s.maxPrise) jour = Math.min(jour, s.maxPrise * prises);
  return { dose, prises, brutJour, jour, prise: jour / prises, plafonne: jour < brutJour - 1e-9 };
}

/** Autres sources en désaccord, pour cet enfant : [{ source ou cis, texte }], avec la dose par prise calculée si la source donne une dose par kg. */
export function desaccords(s, enfant, unite) {
  return (s.autres ?? []).filter((a) => correspond(a, enfant)).map((a) => {
    const base = a.parJour ?? a.parPrise;
    if (!base) return { source: a.source, cis: a.cis, texte: a.texte };
    const f = (x) => nombreFr(x, 3);
    const [min, max] = base;
    const doses = [min, max].map((dose) => calculer(a, enfant.poids, { dose }));
    const n = a.prises[0];
    const parPrise = [...new Set(doses.map((c) => lisible(c.prise)))].join(' à ');
    const texte = `${min === max ? f(min) : `${f(min)} à ${f(max)}`} ${unite}/kg${a.parJour ? '/jour' : ' par prise'} en ${n} prise${n > 1 ? 's' : ''}`
      + `${a.maxJour ? `, ${f(a.maxJour)} ${unite} par jour au plus` : ''}, soit ${parPrise} ${unite} par prise pour cet enfant.${a.texte ? ` ${a.texte}` : ''}`;
    return { source: a.source, cis: a.cis, texte };
  });
}

/** Ce qu'il faut donner avec une forme : { texte, donne } ; donne est la quantité réelle, arrondie vers le bas. null si la forme ne convient pas. */
export function quantite(forme, prise, { age, poids }) {
  if (!forme.parMl && !forme.unite) return null;
  if (!correspond({ ...forme, age: forme.age }, { age, poids })) return null;
  if (forme.parMl) {
    const ml = plancher(prise / forme.parMl, 0.1);
    return ml > 0 ? { texte: `${nombreFr(ml, 1)} mL`, donne: ml * forme.parMl } : null;
  }
  const n = plancher(prise / forme.contient, forme.pas);
  if (!(n > 0)) return null;
  const entier = Math.floor(n);
  const texte = `${entier || ''}${n % 1 ? `${entier ? ' ' : ''}½` : ''} ${forme.unite}${n >= 2 ? 's' : ''}`;
  return { texte, donne: n * forme.contient };
}

/** Quantité lisible, arrondie vers le bas pour ne jamais dépasser la dose calculée. */
export function lisible(q) {
  const pas = q >= 100 ? 1 : q >= 1 ? 0.1 : 0.001;
  return nombreFr(plancher(q, pas), 3);
}

/** Limites très larges de poids pour l'âge : elles servent à repérer une faute de frappe, pas à juger la croissance. */
const POIDS = [[0, 1.5, 7], [3, 3, 11], [6, 4.5, 13], [12, 6, 17], [24, 7.5, 24], [48, 10, 36], [72, 12, 50], [96, 15, 68], [120, 18, 90], [144, 21, 115], [180, 27, 150], [216, 32, 180]];
export function poidsPlausible(age, poids) {
  const i = Math.max(0, POIDS.findLastIndex(([a]) => a <= age));
  const [a, bas, haut] = POIDS[i];
  const [b, bas2, haut2] = POIDS[i + 1] ?? [a + 1, bas, haut];
  const t = Math.min(1, (age - a) / (b - a));
  return poids >= bas + t * (bas2 - bas) && poids <= haut + t * (haut2 - haut);
}

const VIDES = new Set(('j ai un une le la les l d de du des et en ou pour chez avec est ce que quel quelle quels quelles qui dois puis je donner donne adapte adaptee adaptes possible '
  + 'nourrisson nourrissons enfant enfants bebe garcon fille petit petite patient patiente age agee pese pesant poids kg kilos ans an mois medicament medicaments traitement dose doses posologie '
  + 'prescrire prescription a au aux sirop il elle qu y mg sur ses son sa').split(' '));
const serrer = (s) => ` ${normalize(s).replace(/[^a-z0-9.]+/g, ' ').trim()} `;

/** Lit « nourrisson de 9 mois, 8,5 kg, quel antiémétique ? » : { age (mois), poids (kg), besoin, meds, reste }. */
export function lireQuestion(question) {
  let t = serrer(question);
  let poids = null;
  let age = null;
  const n = (s) => Number(s);
  t = t.replace(/ (\d+(?:\.\d+)?) ?(?:kg|kgs|kilos?|kilogrammes?)(?: ?(\d{3})(?: ?g(?:rammes?)?)?)? /, (_, kg, g) => { poids = n(kg) + (g ? n(g) / 1000 : 0); return ' '; });
  t = t.replace(/ (\d+(?:\.\d+)?) ?ans?(?: (?:et )?(demi|\d+(?: ?mois)?))? /, (_, ans, plus) => { age = n(ans) * 12 + (plus === 'demi' ? 6 : plus ? parseInt(plus, 10) : 0); return ' '; });
  if (age == null) t = t.replace(/ (\d+(?:\.\d+)?) ?mois /, (_, m) => { age = n(m); return ' '; });
  if (age == null) t = t.replace(/ (\d+(?:\.\d+)?) ?(semaines?|sem|jours?|j) /, (_, v, u) => { age = Math.floor((n(v) * (u[0] === 's' ? 7 : 1)) / 30.4 * 10) / 10; return ' '; });
  // Le plus long d'abord : « amoxicilline acide clavulanique » avant « amoxicilline ».
  const mots = [...BESOINS.flatMap((b) => [b.nom, ...b.synonymes].map((s) => ({ s: serrer(s), besoin: b.id }))),
    ...MEDICAMENTS.flatMap((m) => m.synonymes.map((s) => ({ s: serrer(s), med: m })))].sort((a, b) => b.s.length - a.s.length);
  let besoin = null;
  let meds = [];
  for (const { s, besoin: b, med } of mots) {
    const trouve = [s, s.replace(/ $/, 's '), s.replaceAll(' ', 's ').replace(/^s /, ' ')].find((x) => t.includes(x));
    if (!trouve) {
      // Même synonyme pour plusieurs formes (« vogalene ») : le premier passage l'a déjà retiré du texte.
      if (med && meds.some((x) => x.synonyme === s)) meds.push({ med, synonyme: s });
      continue;
    }
    if (b && !besoin) besoin = b;
    if (med && (!meds.length || meds[0].synonyme === s)) meds.push({ med, synonyme: s });
    t = t.replace(trouve, ' ');
  }
  meds = [...new Set(meds.map((x) => x.med))];
  const reste = t.split(' ').filter((m) => m && !VIDES.has(m)).join(' ');
  return { age, poids, besoin, meds, reste };
}

/** Réponse à une recherche : { retenus: [{ med, schemas }], ecartes: [{ med, raison }] }, dans l'ordre du fichier de données. */
export function chercher({ besoin, meds, age, poids }) {
  const liste = meds?.length ? meds : MEDICAMENTS.filter((m) => m.besoins.includes(besoin));
  const retenus = [];
  const ecartes = [];
  for (const med of liste) {
    const { schemas, raison } = evaluer(med, { age, poids }, meds?.length ? null : besoin);
    if (schemas.length) retenus.push({ med, schemas });
    else ecartes.push({ med, raison });
  }
  // Une alternative (« si allergie ») vient après la première intention.
  retenus.sort((a, b) => !!a.med.role?.[besoin] - !!b.med.role?.[besoin]);
  return { retenus, ecartes };
}

const comparable = (s) => s.toLowerCase().replace(/’/g, "'").replace(/[\u2010\u2011]/g, '-').replace(/[\s\u00ad]+/g, '');
/** Vrai si la phrase de référence se trouve encore dans le texte du RCP. */
export const phrasePresente = (texte, phrase) => comparable(texte).includes(comparable(phrase));
