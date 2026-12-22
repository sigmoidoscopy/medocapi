// Interactions entre les médicaments d'une ordonnance, d'après le thésaurus de l'ANSM.
// Sans accès à la page (testé dans test/).
import { normalize } from './search.js';

// Du plus grave au moins grave ; les codes sont ceux du thésaurus.
export const NIVEAUX = {
  // Le thésaurus ne connaît qu'une contre-indication, qu'il définit comme absolue ; un RCP peut nuancer la sienne.
  CI: { long: 'Contre-indication absolue', rcp: 'Contre-indication', classe: 'ci' },
  AD: { long: 'Association déconseillée', classe: 'ad' },
  PE: { long: "Précaution d'emploi", classe: 'pe' },
  PC: { long: 'À prendre en compte', classe: 'pc' },
};
const RANG = Object.keys(NIVEAUX);

export const cle = (s) => normalize(s).replace(/[^a-z0-9]+/g, ' ').trim();

// Écritures de la BDPM qui diffèrent de celles du thésaurus : mots cherchés -> nom du thésaurus.
export const SYNONYMES = {
  acetylsalicylate: 'acide acetylsalicylique', alendronate: 'acide alendronique', risedronate: 'acide risedronique',
  ibandronate: 'acide ibandronique', zoledronate: 'acide zoledronique', pamidronate: 'acide pamidronique',
  clodronate: 'acide clodronique', oxidronate: 'acide oxidronique', valproate: 'acide valproique',
  divalproate: 'acide valproique', fusidate: 'acide fusidique', ascorbate: 'acide ascorbique',
  folinate: 'acide folinique', levofolinate: 'acide folinique', levofolinique: 'acide folinique',
  amidotrizoate: 'acide amidotrizoique', ioxitalamate: 'acide ioxitalamique', etodolique: 'etodolac',
  ursodeoxycholique: 'acide ursodesoxycholique', mycophenolique: 'mycophenolate mofetil', 'para aminosalicylique': 'p a s sodique',
  aminosalicylate: 'p a s sodique', colecalciferol: 'cholecalciferol', retinol: 'vitamine a', 'penicilline v': 'phenoxymethylpenicilline',
  thyroxine: 'levothyroxine', liothyronine: 'liothyronine sodique', thioguanine: 'tioguanine', cholestyramine: 'colestyramine',
  colistimethate: 'colistine', 'trinitrate glyceryle': 'trinitrine', remifentanyl: 'remifentanil', tedizolid: 'tedizolide',
  bupropione: 'bupropion', methylthioninium: 'bleu de methylene', isavuconazonium: 'isavuconazole', dexketoprofene: 'dexketoprofene trometamol',
  cyamepromazine: 'cyamemazine', mitomycine: 'mitomycine c', alteplase: 'alteplase recombinante', sevorane: 'sevoflurane',
  'peginterferon alfa 2a': 'peg-interferon alfa-2a', 'toxine botulinique': 'botulique (toxine)', 'polyvidone iodee': 'povidone iodee',
  'trioxyde arsenic': 'arsenieux', 'acide hydroxy 4 butyrique': 'oxybate de sodium', 'hydroxy 4 butyrate': 'oxybate de sodium',
  'hydroxyde aluminium': "oxyde d'aluminium", ferreux: 'fer', ferrique: 'fer', feredetate: 'fer', sennosides: 'sene',
  'citrate dipotassique': 'potassium (citrate de)', 'citrate monopotassique': 'potassium (citrate de)',
  'immunoglobuline equine lymphocyte': 'immunoglobulines equines antilymphocyte humain',
  'immunoglobuline lapin thymocytes': 'immunoglobuline de lapin anti-lymphocyte t humain',
  'virus rubeole vivant': 'virus rubeoleux', 'virus varicelle vivant': 'virus varicelle-zona',
};
// Sels et vaccins où le mot reconnu ne désigne pas la substance du thésaurus.
const EXCLUS = [
  [/clavulanate|hydroxyde|dichromate|tartrate/, 'potassium'],
  [/edetate|pentetate|folinate|pantothenate|fenoprofene/, 'calcium'],
  [/omeprazole/, 'magnesium'],
  [/dithiocarbamate/, 'zinc'],
  [/82sr/, 'strontium'],
  [/hynic/, 'octreotide'],
  [/recombinant/, 'virus varicelle zona'],
];

// Le thésaurus réserve ces classes à la voie injectable.
const INJECTABLE_SEULEMENT = { erythromycine: /torsad/, vincamine: /torsad/, 'amphotericine b': /hypokaliemiants/ };

const VIDES = new Set(['d', 'de', 'du', 'des', 'l', 'le', 'la', 'les', 'et', 'en', 'a', 'au']);
const mots = (k) => k.split(' ').filter((m) => m && !VIDES.has(m));

/** Thésaurus : { substances: { nom: [classes] }, renvois: { clé: [clés] }, interactions: [{ a, b, niveaux, risque, conduite }] } */
export function preparer(thesaurus) {
  const parEntite = new Map();
  const entites = (nom) => thesaurus.renvois?.[cle(nom)] ?? [cle(nom)];
  for (const i of thesaurus.interactions) {
    for (const [de, vers] of [[i.a, i.b], [i.b, i.a]]) {
      for (const x of entites(de)) {
        if (!parEntite.has(x)) parEntite.set(x, new Map());
        const cibles = parEntite.get(x);
        for (const y of entites(vers)) cibles.set(y, new Set([...cibles.get(y) ?? [], i]));
      }
    }
  }
  const substances = Object.entries(thesaurus.substances)
    .map(([nom, classes]) => ({ nom, cle: cle(nom), mots: mots(cle(nom)), classes: classes.map(cle) }));
  const parCle = new Map(substances.map((s) => [s.cle, s]));
  const synonymes = Object.entries(SYNONYMES)
    .map(([k, nom]) => ({ mots: mots(k), substance: parCle.get(cle(nom)) })).filter((s) => s.substance);
  return { substances, synonymes, parEntite, remarques: thesaurus.remarques ?? {}, cache: new Map() };
}

/**
 * Substances du thésaurus reconnues dans un nom de la BDPM, sel compris et dans n'importe quel ordre
 * (« CHLORHYDRATE DE X », « X (CHLORHYDRATE DE) »). Toutes sont gardées, de la plus précise à la plus générale.
 */
export function reconnaitre(ref, nom) {
  const k = cle(nom);
  if (!ref.cache.has(k)) {
    const presents = new Set(mots(k));
    const dedans = (s) => s.mots.length > 0 && s.mots.every((m) => presents.has(m));
    // L'homéopathie porte le nom de la souche, sans l'effet de la substance.
    const vues = /homeopathi|homepathi/.test(k) ? [] : [...ref.substances.filter(dedans),
      ...ref.synonymes.filter(dedans).map((s) => s.substance)];
    ref.cache.set(k, [...new Set(vues)]
      .filter((s) => !EXCLUS.some(([motif, exclue]) => s.cle === exclue && motif.test(k)))
      .sort((a, b) => b.mots.length - a.mots.length));
  }
  return ref.cache.get(k);
}

const parVoie = (item, motif) => (item.voies ?? []).some((v) => motif.test(normalize(v)));

/** Le thésaurus a aussi des entrées générales, fondées sur la voie d'administration. */
function entreesParVoie(item, connues) {
  const classes = [];
  if (parVoie(item, /^orale$/)) classes.push('medicaments administres par voie orale');
  if (parVoie(item, /vaginale/)) classes.push('medicaments utilises par voie vaginale');
  if (connues.has('fer') && parVoie(item, /intraveineuse|intramusculaire/)) classes.push('sels de fer par voie injectable');
  return classes.map((c) => ({ nom: c, cle: c, classes: [], generale: true }));
}

/** Ce que le thésaurus connaît d'un médicament, et ce qu'il n'en connaît pas. */
export function analyser(ref, item) {
  const connues = new Map();
  const absentes = new Set();
  for (const [nom] of item.substances) {
    const vues = reconnaitre(ref, nom);
    if (!vues.length) absentes.add(nom);
    for (const s of vues) {
      const reserve = item.voies?.length && !parVoie(item, /intraveineuse/) && INJECTABLE_SEULEMENT[s.cle];
      connues.set(s.cle, reserve ? { ...s, classes: s.classes.filter((c) => !reserve.test(c)) } : s);
    }
  }
  // La BDPM cite souvent le sel puis la substance seule : un seul des deux suffit.
  const uniques = [...absentes].filter((n) => ![...absentes]
    .some((o) => o !== n && mots(cle(o)).length < mots(cle(n)).length && mots(cle(o)).every((m) => mots(cle(n)).includes(m))));
  return { item, connues: [...connues.values()], generales: entreesParVoie(item, connues), absentes: uniques };
}

const pire = (i) => Math.min(...i.niveaux.map((n) => RANG.indexOf(n)));

function entre(ref, s1, s2) {
  const trouvees = new Set();
  const e2 = [s2.cle, ...s2.classes];
  for (const e1 of [s1.cle, ...s1.classes]) {
    const cibles = ref.parEntite.get(e1);
    if (cibles) for (const e of e2) for (const i of cibles.get(e) ?? []) trouvees.add(i);
  }
  return trouvees;
}

const LOCALES = /cutanee|ophtalmique|nasale|auriculaire|buccale|vaginale|inhalee|gingivale|articulaire/;
/** Voie locale d'un médicament, qui change souvent la portée d'une interaction. */
export const voieLocale = (item) => (item.voies?.length && item.voies.every((v) => LOCALES.test(normalize(v)))
  ? item.voies.join(', ') : '');

/** Toutes les paires de l'ordonnance, les plus graves d'abord. */
export function verifier(ref, items) {
  const analyses = items.map((i) => analyser(ref, i));
  const interactions = [];
  const doublons = [];
  analyses.forEach((x, n) => {
    for (const y of analyses.slice(n + 1)) {
      const trouvees = new Set();
      const communes = x.connues.filter((s) => y.connues.some((t) => t.cle === s.cle));
      if (communes.length) doublons.push({ x: x.item, y: y.item, substance: communes[0].nom });
      for (const s1 of [...x.connues, ...x.generales]) {
        for (const s2 of [...y.connues, ...y.generales]) {
          if (s1.cle !== s2.cle && !(s1.generale && s2.generale)) for (const i of entre(ref, s1, s2)) trouvees.add(i);
        }
      }
      for (const i of trouvees) interactions.push({ x: x.item, y: y.item, ...i });
    }
  });
  interactions.sort((a, b) => pire(a) - pire(b));
  return {
    interactions,
    doublons,
    remarques: Object.entries(ref.remarques)
      .filter(([classe]) => analyses.some((a) => a.connues.some((s) => s.classes.includes(classe)))).map(([, texte]) => texte),
    nonVerifies: analyses.filter((a) => a.absentes.length || !a.item.substances.length)
      .map(({ item, connues, absentes }) => ({ item, absentes, partiel: connues.length > 0 })),
  };
}
