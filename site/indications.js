// Recherche par indication, sur la rubrique 4.1 des RCP. Sans accès à la page (testé dans test/).
import { SELS, cle } from './interactions.js';
import { SITUATIONS, TERMES } from './situations.js';
import { estCommercialise, normalize } from './search.js';

// Noms de classes rédigés à la main, du code ATC le plus précis au plus général. Sans entrée ici, le nom vient des RCP.
const CLASSES = {
  A02A: 'Antiacides', A02BA: 'Antihistaminiques H2', A02BC: 'Inhibiteurs de la pompe à protons (IPP)', A02BX: 'Pansements et alginates', A03F: 'Antiémétiques prokinétiques', A04A: 'Antiémétiques',
  A06A: 'Laxatifs', A10A: 'Insulines', A10BA: 'Metformine', A10BB: 'Sulfamides hypoglycémiants', A10BD: 'Antidiabétiques oraux associés', A10BF: 'Inhibiteurs des alpha-glucosidases', A10BH: 'Gliptines (inhibiteurs de la DPP-4)',
  A10BJ: 'Analogues du GLP-1', A10BK: 'Gliflozines (inhibiteurs du SGLT2)', A10BX: 'Glinides et autres antidiabétiques', B01AA: 'Antivitamines K', B01AB: 'Héparines', B01AC: 'Antiagrégants plaquettaires',
  B01AE: 'Anticoagulants oraux directs (anti-IIa)', B01AF: 'Anticoagulants oraux directs (anti-Xa)', C01B: 'Antiarythmiques', C01A: 'Digitaliques', C01DA: 'Dérivés nitrés', C02A: 'Antihypertenseurs centraux', C02C: 'Alphabloquants antihypertenseurs', C03A: 'Diurétiques thiazidiques', C03B: 'Diurétiques apparentés aux thiazidiques',
  C03C: 'Diurétiques de l\'anse', C03D: 'Épargneurs de potassium', C03E: 'Diurétiques associés', C07A: 'Bêtabloquants', C07B: 'Bêtabloquants associés', C07F: 'Bêtabloquants associés', C08: 'Inhibiteurs calciques',
  C09A: 'Inhibiteurs de l\'enzyme de conversion (IEC)', C09B: 'IEC associés', C09C: 'Sartans (ARA II)', C09D: 'Sartans associés', C10AA: 'Statines', C10AB: 'Fibrates', C10B: 'Hypolipémiants associés',
  D01A: 'Antifongiques locaux', D01B: 'Antifongiques généraux', D10: 'Antiacnéiques', D06: 'Antibiotiques et antiviraux locaux', D07: 'Dermocorticoïdes', G03A: 'Contraceptifs hormonaux', G04BD: 'Anticholinergiques urinaires', G04BE: 'Inhibiteurs de la PDE5', G04CA: 'Alphabloquants', G04CB: 'Inhibiteurs de la 5-alpha-réductase',
  H02A: 'Corticoïdes généraux', J01A: 'Tétracyclines', J01CA: 'Pénicillines A et apparentées', J01CE: 'Pénicillines G et V', J01CF: 'Pénicillines M', J01CR: 'Pénicillines avec inhibiteur de bêta-lactamase', J01D: 'Céphalosporines et carbapénèmes',
  J01E: 'Sulfamides et triméthoprime', J01FA: 'Macrolides', J01FF: 'Lincosamides', J01FG: 'Synergistines', J01G: 'Aminosides', J01M: 'Quinolones', J02A: 'Antifongiques généraux', J05A: 'Antiviraux', J07: 'Vaccins',
  M01A: 'Anti-inflammatoires non stéroïdiens (AINS)', M02A: 'Anti-inflammatoires et antalgiques locaux', M03: 'Myorelaxants', M04A: 'Médicaments de la goutte', M05B: 'Traitements osseux', N02A: 'Opioïdes', N02BA: 'Aspirine et salicylés',
  N02BE: 'Paracétamol', N02CA: 'Dérivés de l\'ergot de seigle', N02CC: 'Triptans', N03A: 'Antiépileptiques', N04: 'Antiparkinsoniens', N05A: 'Antipsychotiques', N05BA: 'Benzodiazépines anxiolytiques', N05B: 'Autres anxiolytiques',
  N05CD: 'Benzodiazépines hypnotiques', N05CF: 'Hypnotiques apparentés aux benzodiazépines', N05C: 'Autres hypnotiques', N06AA: 'Antidépresseurs tricycliques', N06AB: 'Antidépresseurs ISRS', N06AX: 'Autres antidépresseurs', N07C: 'Antivertigineux', P01B: 'Antipaludiques', P02: 'Antiparasitaires internes', P03: 'Antiparasitaires externes', N07BA: 'Substituts nicotiniques et sevrage tabagique',
  R01A: 'Décongestionnants et autres médicaments du nez', R01AD: 'Corticoïdes par voie nasale', R03AC: 'Bêta-2 mimétiques inhalés', R03AK: 'Bêta-2 mimétiques et corticoïdes inhalés', R03AL: 'Bronchodilatateurs associés', R03BA: 'Corticoïdes inhalés', R03BB: 'Anticholinergiques inhalés',
  R03DC: 'Antileucotriènes', R03C: 'Bêta-2 mimétiques par voie générale', R05C: 'Mucolytiques et expectorants', R05D: 'Antitussifs', R06A: 'Antihistaminiques H1', S01A: 'Anti-infectieux ophtalmiques', S01B: 'Anti-inflammatoires ophtalmiques', S01E: 'Antiglaucomateux', S01G: 'Antiallergiques ophtalmiques',
  S02: 'Gouttes auriculaires', V01A: 'Désensibilisation',
};

const VIDES = new Set('a au aux avec chez d dans de des du en et l la le les ou par pour sur un une'.split(' '));
const serrer = (s) => cle(s.replace(/['’]/g, ' '));
/** Mots utiles, sans la marque du pluriel : « otites externes » et « otite externe » se valent. */
const motsUtiles = (s) => serrer(s).split(' ').filter((m) => m && !VIDES.has(m)).map((m) => (m.length > 4 ? m.replace(/(aux|[sx])$/, (f) => (f === 'aux' ? 'a' : '')) : m));
// « cancer » ne doit pas répondre à « can » : un mot court doit être entier.
const place = (texte, m) => texte.indexOf(` ${m}${m.length < 4 ? ' ' : ''}`);
/** Vrai si le texte cite tous les mots, autrement que comme facteur de risque (« … facteurs de risque tels que : hypertension »). */
function contient(texte, mots) {
  const places = mots.map((m) => place(texte, m));
  if (places.some((p) => p < 0)) return false;
  const risque = texte.search(/ facteurs?( s)? de risque/);
  return risque < 0 || Math.min(...places) < risque;
}

const NEGATION = /\b(n est pas (indique|recommande)|n est pas un traitement|n ont pas d indication|ne (doit|doivent) (pas|jamais)|ne pas utiliser|aucune etude|n a pas ete (etudie|etabli))/;

export function preparerIndications({ phrases, atc, medicaments }) {
  const textes = phrases.map((texte) => ({ texte,
    // Phrase par phrase : « Aucune étude n'a été menée dans l'otite externe » ne doit pas compter comme une indication.
    morceaux: texte.split(/(?<=[.;!?])\s+(?=\p{Lu}|-)/u).map((m) => ` ${serrer(m)} `).filter((m) => !NEGATION.test(m)) }));
  const parCis = new Map(Object.entries(medicaments).map(([cis, [code, ...ps]]) => [cis, { atc: code, phrases: ps.map((p) => textes[p]) }]));
  return { textes, parCis, noms: atc };
}

// En plus des sels : précisions de la BDPM qui ne changent pas la substance.
const SELS_PLUS = new Set([...SELS, ...('anhydres diisethionate dihydratee hemisuccinate hydrogenofumarate hydrogenomalate hydrogenosuccinate metasulfobenzoate monohydratee trometamol '
  + 'tert butylamine cilexetil medoxomil proxetil axetil').split(' ')]);
// Esters gardés, car la puissance ou l'usage peut en dépendre, mais écrits toujours après la substance.
const ESTERS = new Set('acetonide dipropionate furoate pivalate valerate'.split(' '));

function nommer(brut) {
  if (/clavulan/i.test(brut)) return 'acide clavulanique';
  const utiles = brut.toLowerCase().split(/[\s'’(),]+/).filter((m) => m && !SELS_PLUS.has(cle(m)) && !/^\d+$/.test(m));
  const noyau = utiles.filter((m) => m !== 'acide' && !ESTERS.has(cle(m)));
  // « FUSIDIQUE (ACIDE) » est un acide ; « BISOPROLOL (FUMARATE ACIDE DE) » n'en est pas un.
  const acide = utiles.includes('acide') && (utiles[0] === 'acide' || /ique$/.test(noyau[0] ?? '')) ? ['acide'] : [];
  return [...acide, ...noyau, ...utiles.filter((m) => ESTERS.has(cle(m)))].join(' ');
}

/** Substances d'un médicament, sels retirés, une seule fois : [{ cle, nom }]. */
export function principes(item) {
  if (!item.principes) {
    const vus = new Map();
    for (const [brut] of item.substances) {
      const nom = nommer(brut);
      if (cle(nom)) vus.set(cle(nom), nom);
    }
    // La BDPM cite souvent le sel puis la substance seule : on garde la plus courte.
    const dans = (petit, grand) => petit.length < grand.length && petit.every((m) => grand.includes(m));
    item.principes = [...vus].filter(([k]) => ![...vus.keys()].some((o) => dans(o.split(' '), k.split(' '))))
      .map(([k, nom]) => ({ cle: k, nom })).sort((a, b) => a.cle.localeCompare(b.cle));
    if (!item.principes.length) item.principes = item.substances.slice(0, 1).map(([nom]) => ({ cle: cle(nom), nom: nom.toLowerCase() }));
  }
  return item.principes;
}
const memeProduit = (item) => `${principes(item).map((p) => p.cle).join('+')}|${[...item.voies].sort().join()}`;
const homeopathie = (item) => item.substances.some(([nom]) => /hom[ée]opath/i.test(nom));

/** Donne aux RCP sans code ATC lisible celui d'une spécialité de mêmes substances et de même voie. */
export function completerClasses(ind, items) {
  const codes = new Map();
  for (const item of items) {
    const atc = ind.parCis.get(item.cis)?.atc;
    if (atc?.length >= 5 && !codes.has(memeProduit(item))) codes.set(memeProduit(item), atc);
  }
  for (const item of items) {
    const lu = ind.parCis.get(item.cis);
    if (lu && lu.atc.length < 5) lu.atc = codes.get(memeProduit(item)) ?? lu.atc;
  }
}

const commencePar = (liste, debuts) => debuts.some((d) => liste.some((p) => ` ${p.cle}`.includes(` ${d}`)));

/** Vrai si le médicament entre dans le filtre d'un groupe ; ind : son entrée dans les indications, si elle existe. */
export function retenu(filtre, item, ind) {
  const ps = principes(item);
  const atc = ind?.atc ?? '';
  const voies = item.voies.map(normalize);
  if (filtre.atc && !filtre.atc.some((a) => atc.startsWith(a))) return false;
  if (filtre.sansAtc?.some((a) => atc.startsWith(a))) return false;
  if (filtre.voies && !filtre.voies.some((v) => voies.includes(v))) return false;
  if (filtre.sansVoies?.some((v) => voies.includes(v))) return false;
  if (filtre.parmi && !commencePar(ps, filtre.parmi)) return false;
  if (filtre.sansParmi && commencePar(ps, filtre.sansParmi)) return false;
  if (filtre.dci && !(filtre.dci.length === ps.length && filtre.dci.every((d) => commencePar(ps, [d])))) return false;
  return !filtre.texte || !!ind?.phrases.some((p) => p.morceaux.some((m) => filtre.texte.test(m)));
}

/** Médicaments dont une phrase de la rubrique 4.1 contient tous les mots d'une des expressions : [{ item, ind, phrase }]. */
export function citant(ind, items, expressions, sauf = []) {
  const listes = expressions.map(motsUtiles).filter((l) => l.length);
  if (!listes.length) return [];
  const interdits = sauf.map(serrer);
  const visees = new Set(ind.textes.filter((t) => t.morceaux.some((m) => listes.some((l) => contient(m, l)) && !interdits.some((x) => m.includes(` ${x}`)))));
  return items.flatMap((item) => {
    if (homeopathie(item)) return [];
    const lu = ind.parCis.get(item.cis);
    const phrase = lu?.phrases.find((p) => visees.has(p));
    return phrase ? [{ item, ind: lu, phrase: phrase.texte }] : [];
  });
}

const hospitalier = (item) => item.conditions.some((c) => /r[ée]serv[ée] à l'usage hospitalier/i.test(c));

/** Une ligne par substance et par voie : [{ nom, voies, items, phrase, hopital }]. */
export function parSubstance(trouves) {
  const lignes = new Map();
  for (const { item, phrase } of trouves) {
    const k = memeProduit(item);
    if (!lignes.has(k)) lignes.set(k, { nom: principes(item).map((p) => p.nom).join(' + '), voies: item.voies, items: [], phrase });
    lignes.get(k).items.push(item);
  }
  return [...lignes.values()].map((l) => ({ ...l, hopital: l.items.every(hospitalier) }))
    .sort((a, b) => a.hopital - b.hopital || a.nom.localeCompare(b.nom, 'fr'));
}

function classe(ind, atc) {
  for (let n = 5; n >= 3; n--) if (CLASSES[atc.slice(0, n)]) return { cle: atc.slice(0, n), nom: CLASSES[atc.slice(0, n)] };
  const nom = ind.noms[atc.slice(0, 5)];
  return nom ? { cle: atc.slice(0, 5), nom } : { cle: '', nom: 'Classe non précisée' };
}

/** Groupes par classe, celles qui ont le plus de substances d'abord ; l'usage hospitalier et les classes inconnues à la fin. */
export function parClasse(ind, trouves) {
  const groupes = new Map();
  for (const t of trouves) {
    const c = classe(ind, t.ind.atc);
    if (!groupes.has(c.nom)) groupes.set(c.nom, { ...c, trouves: [] });
    groupes.get(c.nom).trouves.push(t);
  }
  return [...groupes.values()].map((g) => ({ titre: g.nom, inconnue: !g.cle, lignes: parSubstance(g.trouves) }))
    .map((g) => ({ ...g, ville: g.lignes.filter((l) => !l.hopital).length }))
    .sort((a, b) => a.inconnue - b.inconnue || b.ville - a.ville || b.lignes.length - a.lignes.length || a.titre.localeCompare(b.titre, 'fr'));
}

/** Situations préparées dont le nom ou un synonyme répond à la recherche ; exacte si c'est le nom entier. */
export function situations(q) {
  const mots = motsUtiles(q);
  if (!mots.length || serrer(q).length < 2) return { trouvees: [], exacte: false };
  const exactes = SITUATIONS.filter((s) => [s.nom, ...s.synonymes].some((n) => motsUtiles(n).join(' ') === mots.join(' ')));
  if (exactes.length) return { trouvees: exactes, exacte: true };
  if (serrer(q).length < 3) return { trouvees: [], exacte: false };
  const trouvees = SITUATIONS.filter((s) => [s.nom, ...s.synonymes].some((n) => { const t = ` ${motsUtiles(n).join(' ')}`; return mots.every((m) => t.includes(` ${m}`)); }));
  return { trouvees, exacte: false };
}

/** Vrai si la recherche est exactement une situation préparée ou une abréviation connue : « gale » passe avant les noms qui commencent ainsi. */
export const estIndication = (q) => situations(q).exacte || serrer(q) in TERMES;

/** Groupes d'une situation, puis le reste : les médicaments dont le RCP la cite sans entrer dans un groupe. */
export function detailler(ind, items, situation) {
  const cites = citant(ind, items, situation.mots, situation.sauf);
  const places = new Set();
  const groupes = situation.groupes.map((g) => {
    const trouves = g.filtres.flatMap((f) => (f.hors41
      ? items.map((item) => ({ item, ind: ind.parCis.get(item.cis) })) : cites).filter(({ item, ind: lu }) => retenu(f, item, lu)));
    for (const { item } of trouves) places.add(item);
    return { ...g, lignes: parSubstance([...new Map(trouves.map((t) => [t.item, t])).values()]) };
  });
  return { groupes, reste: parClasse(ind, cites.filter((c) => !places.has(c.item))) };
}

/** Recherche libre dans les indications, groupée par classe. */
export function chercherIndication(ind, items, q) {
  const terme = TERMES[serrer(q)] ?? q;
  if (serrer(terme).length < 3) return [];
  return parClasse(ind, citant(ind, items, [terme]));
}

export const estPropose = (item) => estCommercialise(item) || item.dispos.length > 0;
