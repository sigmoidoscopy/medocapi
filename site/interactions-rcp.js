// Cherche dans le RCP d'un médicament (rubriques 4.3 et 4.5) ce qui concerne un autre médicament.
// Le texte est cité tel quel, sans interpréter s'il décrit un risque ou une absence d'interaction.
import { analyser, cle, reconnaitre } from './interactions.js';

// Comment les RCP nomment la classe d'un médicament, d'après le début de son code ATC.
const PAR_ATC = [
  ['A02A', 'antiacides?|topiques gastro intestinaux'], ['A02BA', '(anti|antihistaminiques|antagonistes( des recepteurs)?) h2'],
  ['A02BC', 'ipp|inhibiteurs? de (la )?pompe a protons'], ['A06', 'laxatifs?'], ['A10A', 'insulines?'],
  ['A10B', 'antidiabetiques?|hypoglycemiants?'], ['A10BB', 'sulfamides? hypoglycemiants?|sulfonylurees?|sulphonylurees?'],
  ['A10BH', 'gliptines?|inhibiteurs? de (la )?(dpp|dipeptidyl)'], ['A10BJ', 'glp 1'], ['A10BK', 'sglt2|gliflozines?'],
  ['B01AA', 'anti ?vitamines? k|avk|coumarin\\w*|anticoagulants?'], ['B01AB', 'heparines?|hbpm|anticoagulants?'],
  ['B01AE', 'anticoagulants?'], ['B01AF', 'anticoagulants?'], ['B01AC', 'antiagregants?|antiplaquettaires?|agregation plaquettaire'],
  ['C01A', 'digitaliques?|glucosides cardiotoniques|digoxine'], ['C01B', 'anti ?arythmiques?'], ['C01D', 'nitres'],
  ['C02', 'anti ?hypertenseurs?'], ['C03', 'diuretiques?|anti ?hypertenseurs?(?! centraux| a action centrale)'], ['C07', 'beta ?bloquants?|anti ?hypertenseurs?(?! centraux| a action centrale)'],
  ['C08', 'inhibiteurs? calciques?|antagonistes? (des canaux calciques|du calcium|calciques)|anti ?hypertenseurs?(?! centraux| a action centrale)'],
  ['C09A', 'iec|inhibiteurs? de l enzyme de conversion|anti ?hypertenseurs?(?! centraux| a action centrale)'], ['C09B', 'iec|inhibiteurs? de l enzyme de conversion|diuretiques?|anti ?hypertenseurs?(?! centraux| a action centrale)'],
  ['C09C', 'ara ?ii|(antagonistes?|recepteurs?) (des recepteurs )?de l angiotensine|anti ?hypertenseurs?(?! centraux| a action centrale)'],
  ['C09D', 'ara ?ii|(antagonistes?|recepteurs?) (des recepteurs )?de l angiotensine|anti ?hypertenseurs?(?! centraux| a action centrale)'],
  ['C10AA', 'statines?|hmg coa'], ['C10AB', 'fibrates?'], ['C10B', 'statines?|hmg coa'],
  ['G03A', 'contracepti\\w+|estroprogestatifs?|oestroprogestatifs?'], ['G04BE', 'phosphodiesterase( de)? type 5|pde ?5'],
  ['H02', 'corticoides?|corticosteroides?|glucocorticoides?'], ['H03A', 'hormones? thyroidiennes?'],
  ['J01', 'antibiotiques?|antibiotherapie'], ['J01A', '(tetra)?cyclines?'], ['J01C', 'penicillines?|beta ?lactamines?'],
  ['J01D', 'cephalosporines?|beta ?lactamines?'], ['J01E', 'sulfamides?(?! hypoglyc)'], ['J01FA', 'macrolides?'],
  ['J01G', 'aminosides?|aminoglycosides?'], ['J01M', '(fluoro)?quinolones?'], ['J02A', 'azoles|(antifongiques?|antimycosiques?) azoles?'],
  ['J05AE', 'inhibiteurs? de (la )?proteases?|antiproteases?'], ['L01', 'cytotoxiques?|cytostatiques?|antineoplasiques?|chimiotherapie'],
  ['L04', 'immunosuppresseurs?|immunodepresseurs?'], ['M01A', 'ains|anti inflammatoires? non steroidiens?'],
  ['M03', 'myorelaxants?|curares?'], ['N02A', 'opioides?|opiaces?|morphiniques?|morphinomimetiques?'], ['N02CC', 'triptans?'],
  ['N03', 'anti ?epileptiques?|anticonvulsivants?'], ['N04B', 'dopaminergiques?'], ['N05A', 'neuroleptiques?|antipsychotiques?'],
  ['N05B', 'benzodiazepines?|anxiolytiques?'], ['N05C', 'benzodiazepines?|hypnotiques?|somniferes?'], ['N06A', 'antidepresseurs?'],
  ['N06AA', 'tricycliques?|imipraminiques?'], ['N06AB', 'isrs|recapture de la serotonine'], ['N06AX', 'irsna|recapture de la serotonine'],
  ['N06DA', 'anticholinesterasiques?|inhibiteurs? de l acetylcholinesterase'], ['N07BC', 'opioides?|opiaces?|morphiniques?'],
  ['R03AC', 'beta ?2( mimetiques?| agonistes?| stimulants?)?'], ['R06', 'antihistaminiques?(?! h2)'],
];
// Propriétés que le code ATC ne donne pas, d'après les classes du thésaurus.
const PAR_CLASSE = [
  [/^inhibiteurs puissants du cyp3a4/, 'inhibiteurs?( \\w+){0,4} (du|de) (la |l isoenzyme )?(cyp ?3a4?|cytochrome p450 3a4?)'],
  [/^inducteurs enzymatiques/, 'inducteurs?( \\w+){0,4}'],
  [/torsades de pointes|^torsadogenes/, 'torsad\\w+|(allonge\\w*|prolong\\w*)( \\w+){0,4} qtc?'],
  [/^hypokaliemiants/, 'hypokaliemi\\w+'], [/^hyperkaliemiants/, 'hyperkaliemi\\w+|epargneurs? de potassium'], [/^hyponatremiants/, 'hyponatremi\\w+'],
  [/syndrome serotoninergique/, 'serotoninergiques?'], [/^medicaments atropiniques/, 'atropiniques?|anticholinergiques?'],
  [/^medicaments sedatifs/, 'sedatifs?|depresseurs?( \\w+){0,2} (systeme nerveux|snc)'], [/^vaccins vivants/, 'vaccins?( \\w+){0,2} (vivants?|attenues?)'],
  [/seuil epileptogene/, 'seuil epileptogene|proconvulsivants?'], [/^medicaments nephrotoxiques/, 'nephrotoxiques?'],
  [/^medicaments ototoxiques/, 'ototoxiques?'], [/^bradycardisants/, 'bradycardisants?'], [/^citrates/, 'citrates?'],
  [/^topiques gastro/, 'antiacides?|topiques gastro intestinaux|adsorbants?'],
];

// Mots d'un nom BDPM qui ne désignent pas la substance elle-même.
const SELS = new Set(('acetate anhydre arginine base benzoate besilate besylate bromhydrate bromure calcique camsylate carbonate chlorhydrate chlorure citrate '
  + 'concentrat d de des di dichlorhydrate dihydrate dihydrogene diluee dimesilate disodique du embonate esilate et extrait fumarate gluconate hemi hemifumarate hemihydrate hemipentahydrate '
  + 'heptahydrate hexahydrate humaine humain hydrate hydratee hydrogenotartrate l la lactate le magnesique magnesium malate maleate meglumine mesilate mesylate micronise monohydrate '
  + 'monosodique nitrate oxalate palmitate pamoate pentahydrate phosphate pour potassique preparations propanediol propionate recombinant recombinante sec sesquihydrate sodique sodium '
  + 'solution stearate succinate sulfate tartrate tetrahydrate tosilate tosylate trihydrate trihydratee trisodique xinafoate zincique').split(' '));
// Présents partout dans les RCP (excipients, solutés, électrolytes) : leur nom seul ne dit rien.
const BANALS = new Set(['sodium chlorure', 'chlorure de sodium', 'glucose', 'eau', 'oxygene', 'azote', 'lysine', 'glycine', 'ethanol', 'alcool', 'glycerol', 'sorbitol', 'or', 'phosphore', 'mannitol']);

// « Antagonistes du calcium » ne parle pas du calcium.
const PRECISIONS = { calcium: '(?<!(?:antagonistes?|canaux|inhibiteurs?|bloqueurs?) (?:du |de |des )?)calcium' };

/** Nom d'une substance sans son sel : « CHLORHYDRATE DE METFORMINE » donne « metformine ». */
export const sansSel = (nom) => cle(nom).split(' ').filter((m) => !SELS.has(m) && !/^\d+$/.test(m)).join(' ');

function noms(ref, item) {
  const out = new Set();
  for (const s of analyser(ref, item).connues) {
    out.add(s.cle);
    const acide = /^acide (\w+)ique$/.exec(s.cle); // l'acide valproïque, le valproate
    if (acide) out.add(`${acide[1]}ate`);
  }
  for (const [nom] of item.substances) {
    const mots = cle(nom).split(' ').filter((m) => !SELS.has(m) && !/^\d+$/.test(m));
    if (mots.length && mots.length <= 3) out.add(mots.join(' '));
  }
  return [...out].filter((n) => (n.length > 3 || n === 'fer') && !BANALS.has(n));
}

/** Identique pour deux spécialités qui ont les mêmes substances, quel que soit le sel ; '' si rien n'est identifiable. */
export function signature(ref, item) {
  const { connues } = analyser(ref, item);
  const autres = item.substances.filter(([nom]) => !reconnaitre(ref, nom).length)
    .map(([nom]) => cle(nom).split(' ').filter((m) => !SELS.has(m)).join(' ')).filter(Boolean);
  return [...new Set([...connues.map((s) => s.cle), ...autres])].sort().join('|');
}

/** Expressions qui désignent un médicament dans le RCP d'un autre : ses substances, puis ses classes. */
export function termes(ref, item, atc) {
  if (item.substances.some(([n]) => /homeopathi|homepathi/.test(cle(n)))) return null;
  const substances = noms(ref, item);
  const classes = analyser(ref, item).connues.flatMap((s) => s.classes);
  const motifs = [
    ...PAR_ATC.filter(([debut]) => atc?.startsWith(debut)).map(([, m]) => m),
    ...PAR_CLASSE.filter(([c]) => classes.some((k) => c.test(k))).map(([, m]) => m),
  ];
  const mot = (liste) => (liste.length ? new RegExp(`(?<![a-z0-9])(?:${liste.join('|')})(?![a-z0-9])`) : null);
  return { substances: mot(substances.map((s) => PRECISIONS[s] ?? `${s}s?`)), classes: mot(motifs) };
}

const NIVEAUX = [
  [/^associations? contre indiquees?|^contre indications?\b/, 'CI'], [/^associations? deconseillees?/, 'AD'],
  [/^associations?( \w+)* precautions?( d)? emplois?|^precautions? d emploi/, 'PE'], [/^(associations? )?a prendre en compte/, 'PC'],
];

const HORS_NIVEAU = /^(autres (formes|interactions|informations|etudes)|etudes?|effets?|interactions?|informations?|donnees|mecanismes?|population)\b/;

/** blocs : paragraphes du RCP dans l'ordre, { texte, titre, rang } (rang du titre, 1 pour le plus important). Garde les rubriques 4.3 et 4.5 et le code ATC. */
export function lireRcp(blocs) {
  const rubriques = { 4.3: [], 4.5: [] };
  let atc = '';
  let courante = null;
  for (const b of blocs) {
    const texte = b.texte.replace(/[\u0000-\u001f\u0080-\u009f\s]+/g, ' ').trim();
    if (!texte) continue;
    const numero = /^(\d{1,2})\s?\.\s?(\d{1,2})?\s*\.?\s*(?=[A-ZÀ-Ü])/.exec(texte);
    if (numero && (b.titre || texte.length < 110)) {
      const id = `${numero[1]}.${numero[2] ?? ''}`;
      courante = rubriques[id] && !rubriques[id].length ? rubriques[id] : null;
      continue;
    }
    if (!atc) atc = /ATC\b[^A-Z]{0,12}([A-Z]\s?\d\s?\d(?:\s?[A-Z]){0,2}(?:\s?\d\s?\d)?)\b/.exec(texte)?.[1].replace(/\s/g, '') ?? '';
    courante?.push({ texte, k: cle(texte), rang: b.rang, titre: b.titre ?? (/^\+/.test(texte) || (texte.length < 90 && !/[.;,]$/.test(texte) && !/^[•●▪–-]\s/.test(texte))) });
  }
  return { contreIndications: rubriques['4.3'], interactions: rubriques['4.5'], atc };
}

// Assez long pour ne pas couper la conduite à tenir, souvent en fin de texte.
const LONGUEUR = 2000;
const couper = (s) => (s.length > LONGUEUR ? `${s.slice(0, LONGUEUR).replace(/\s\S*$/, '')} […]` : s);

/** Phrases du paragraphe qui contiennent le terme, avec la suivante pour le contexte. */
function phrases(texte, motif) {
  if (texte.length <= 400) return texte;
  const liste = texte.split(/(?<=[.;])\s+(?=[A-ZÀ-Ü«])/);
  const garde = new Set();
  liste.forEach((p, i) => { if (motif.test(cle(p))) garde.add(i).add(i + 1); });
  return [...garde].sort((a, b) => a - b).filter((i) => liste[i])
    .map((i, n, t) => (n && t[n - 1] !== i - 1 ? '[…] ' : '') + liste[i]).join(' ');
}

function extraits(blocs, motif, { ignorer, parTitre } = {}) {
  const out = [];
  let niveau = '';
  let rang = 0;
  let titre = '';
  for (let i = 0; i < blocs.length; i++) {
    const b = blocs[i];
    const n = b.titre && NIVEAUX.find(([m]) => m.test(b.k));
    if (n) { niveau = n[1]; rang = b.rang ?? 0; titre = ''; continue; }
    // Le niveau ne vaut plus sous un titre de même importance (« Études conduites avec d'autres médicaments ») :
    // mieux vaut ne rien annoncer que d'afficher à tort « Contre-indication ».
    if (b.titre && !/^\+/.test(b.texte) && ((b.rang && rang && b.rang <= rang) || HORS_NIVEAU.test(b.k))) niveau = '';
    if (b.titre) titre = b.texte;
    if (!motif.test(b.k) || ignorer?.test(b.k)) continue;
    // Sous « + Anti-inflammatoires », « réduction de l'effet antihypertenseur » ne vise pas les antihypertenseurs.
    if (parTitre && !b.titre && /^\+/.test(titre)) continue;
    if (!b.titre) {
      const texte = couper(phrases(b.texte, motif));
      const avant = out.at(-1);
      if (avant && avant.niveau === niveau && avant.titre === titre && avant.texte.length + texte.length < LONGUEUR) avant.texte += `\n${texte}`;
      else out.push({ niveau, titre, texte });
      continue;
    }
    const suite = [];
    while (i + 1 < blocs.length && !blocs[i + 1].titre) suite.push(blocs[++i].texte);
    if (suite.length) out.push({ niveau, titre: b.texte, texte: couper(suite.join('\n')) });
  }
  return out;
}

/** Passages du RCP qui citent un médicament. La substance prime ; la classe ne sert que si elle est seule citée. */
export function citations(rcp, cherches) {
  if (!cherches) return [];
  for (const [par, motif] of [['substance', cherches.substances], ['classe', cherches.classes]]) {
    if (!motif) continue;
    const trouves = [
      // « Hypersensibilité à… » ne parle pas d'une association.
      ...extraits(rcp.contreIndications, motif, { ignorer: /hypersensibilite|allergi/ }).map((e) => ({ ...e, niveau: '', rubrique: '4.3' })),
      ...extraits(rcp.interactions, motif, { parTitre: par === 'classe' }).map((e) => ({ ...e, rubrique: '4.5' })),
    ];
    if (trouves.length) return trouves.map((e) => ({ ...e, par }));
  }
  return [];
}
