// Cherche dans le RCP d'un médicament (rubriques 4.3 et 4.5) ce qui concerne un autre médicament.
// Le texte est cité tel quel. Un niveau n'est donné que s'il est écrit en toutes lettres, dans un titre ou dans une phrase.
import { analyser, cle, reconnaitre, SELS, sansSel } from './interactions.js';

export { sansSel };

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

// Présents partout dans les RCP (excipients, solutés, électrolytes) : leur nom seul ne dit rien.
const BANALS = new Set(['sodium chlorure', 'chlorure de sodium', 'glucose', 'eau', 'oxygene', 'azote', 'lysine', 'glycine', 'ethanol', 'alcool', 'glycerol', 'sorbitol', 'or', 'phosphore', 'mannitol']);

// « Antagonistes du calcium » ne parle pas du calcium, ni « sacubitril/valsartan » du valsartan seul.
const PRECISIONS = { valsartan: '(?<!sacubitril )valsartan', calcium: '(?<!(?:antagonistes?|canaux|inhibiteurs?|bloqueurs?) (?:du |de |des )?)calcium' };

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

// Certains RCP mettent des paragraphes entiers en forme de titre : une phrase reste du texte, sinon son contenu serait perdu.
const estPhrase = (texte) => !/^\+/.test(texte) && ((texte.length > 90 && /[.;]$/.test(texte)) || texte.length > 300);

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
    const titre = b.titre ?? (/^\+/.test(texte) || (texte.length < 90 && !/[.;,]$/.test(texte) && !/^[•●▪–-]\s/.test(texte)));
    courante?.push({ texte, k: cle(texte), rang: b.rang, titre: titre && !estPhrase(texte) });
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
    // « + Fentanyl : un cas mortel… » : le titre porte lui-même le texte, avec ou sans paragraphe dessous.
    const [, nom, phrase] = /^(\+[^:]{1,150}?)\s*:\s*(.{40,})$/.exec(b.texte) ?? [];
    if (phrase) suite.unshift(phrase);
    else if (!suite.length && b.texte.length > 60 && !/:$/.test(b.texte)) suite.push(b.texte);
    // « Torsadogènes (sauf méthadone, voir Associations déconseillées) » : le niveau du titre ne vaut pas pour l'exception.
    const excepte = new RegExp(`\\b(?:sauf|excepte|hormis|a l exception)\\b(?: \\w+){0,8}? ${motif.source}(?! en )`).test(b.k);
    if (suite.length) out.push({ niveau: excepte ? '' : niveau, titre: nom ?? (suite[0] === b.texte ? '' : b.texte), texte: couper(suite.join('\n')) });
  }
  return out;
}

// Ce que dit une phrase de l'association. « N'est pas contre-indiqué » est retiré avant la recherche.
const NIE = /\b(?:n est|ne sont|n etait|ne semble|non) (?:\w+ )?(?:pas |plus )?(?:\w+ment )?contre indique\w*|(?:aucune|pas de|sans|autres?) contre indications?/g;
const DIT = [
  ['CI', /contre indique|contre indication|(?:ne (?:doit|doivent|devra|devront)|ne peut|ne peuvent) (?:\w+ )?(?:pas|jamais) etre (?:\w+ment )?(?:utilise|administre|pris|associe|co ?administre|prescrit|donne)\w*/],
  ['AD', /deconseille|(?:n est|ne sont|n etait) (?:donc |generalement |actuellement )*pas (?:\w+ment )?(?:recommande|conseille)|(?:doit|doivent|devra|devront|devrait|devraient) (?:\w+ )?etre (?:\w+ment )?evite|\b(?:est|sont) a eviter|ne (?:devrait|devraient) (?:\w+ )?pas etre (?:\w+ment )?(?:utilise|administre|pris|associe|co ?administre|prescrit)/],
];
// La phrase doit parler de l'association, pas d'un ajustement de dose ou d'une maladie.
const ASSOCIATION = /associ|concomitan|co ?administ|simultane|combinaison|conjoint|en meme temps|en cas de traitement|traites? par|recevant|prenant|sous traitement|\bavec\b|contre indique/;
const HORS_ASSOCIATION = /(?:ajust\w+|adaptation|modification|reduction|augmentation)\b.{0,40}(?:n est|ne sont) (?:\w+ )?pas (?:recommande|necessaire)|antecedents?|allergi|hypersensib|similarite|^pour (?:des|plus d) informations|(?:prenant|recevant) .{0,30}(?:co ?administre|associe)/;
// La conclusion ne vaut que pour certaines doses ou certains patients.
const CAS = /\bsauf\b|a moins|excepte|insuffisan|chez (?:les|des|le|l|un|certains)\b(?! (?:patients?|sujets?|personnes?) (?:traites?|prenant|recevant|sous))|\bdoses? .{0,30}(?:superieure|elevee|forte|plus de|\d)|\bmg\b|\ben cas d(?:e|u)?\b(?! (?:traitement|association|prise|administration|co))|lorsque|voie (?:iv|intraveineuse|injectable|parenterale)|(?:premiere|debut|pendant|dans les) .{0,20}(?:heures|jours|semaines)|\bsi\b/;

const decouper = (texte) => texte.split(/\n|(?=[↑↓])|(?<=[.;])\s+(?=[A-ZÀ-Ü«•-])/).map((p) => p.trim()).filter(Boolean);

// Sous un titre qui nomme l'autre médicament : « Cette association est contre-indiquée ».
const SOUS_TITRE = /^(?:cette|cet|l|une|leur) (?:association|utilisation|administration|prise|co ?administration|combinaison|traitement)(?: \w+ment)?(?: concomitante?| simultanee?| conjointe?)? (?:est|doit|devrait|n est|ne doit|ne devrait)|^(?:association |utilisation |co ?administration )?(?:contre indiquee?|deconseillee?)\b/;

/** Niveau dit en toutes lettres dans un passage : { niveau, phrase, cas }, ou null. La phrase doit citer l'autre médicament. */
export function conclusion({ titre, texte }, motif, rubrique) {
  const vues = [];
  const sousTitre = titre.length < 80 && motif.test(cle(titre));
  const exclu = new RegExp(`(?:autres? que|a l exception|sauf|excepte|hormis)(?: \\w+){0,2} ${motif.source}`);
  for (const p of decouper(texte)) {
    const k = cle(p.replace(/\(?voir (?:aussi |également )?rubriques?[^)]*\)?/gi, '')).replace(NIE, ' ');
    if (!(motif.test(k) || (sousTitre && SOUS_TITRE.test(k))) || HORS_ASSOCIATION.test(k) || exclu.test(k)) continue;
    const dit = ASSOCIATION.test(k) && DIT.find(([, m]) => m.test(k));
    if (dit) vues.push({ niveau: dit[0], phrase: p, cas: CAS.test(k) });
    else if (rubrique === '4.3' && /associ|concomitan|co ?administ|simultane|en cas de traitement|traites? par|recevant|prenant/.test(k)) vues.push({ niveau: 'CI', phrase: p, cas: CAS.test(k) });
  }
  // Le plus grave d'abord ; à niveau égal, une conclusion sans condition l'emporte.
  return vues.sort((a, b) => (a.niveau === b.niveau ? a.cas - b.cas : a.niveau === 'CI' ? -1 : 1))[0] ?? null;
}

/** Niveau d'une paire d'après les RCP : le plus grave des passages qui nomment l'autre médicament ; null si aucun ne conclut. */
export function niveauRcp(passages) {
  const surs = passages.filter((p) => p.niveau && p.par === 'substance');
  const niveau = ['CI', 'AD', 'PE', 'PC'].find((n) => surs.some((p) => p.niveau === n));
  return niveau ? { niveau, cas: surs.filter((p) => p.niveau === niveau).every((p) => p.cas) } : null;
}

/** Passages du RCP qui citent un médicament. La substance prime ; la classe ne sert que si elle est seule citée.
 * communes : les deux médicaments partagent une substance ; le RCP se nomme alors lui-même, et ses phrases ne donnent pas de niveau. */
export function citations(rcp, cherches, { communes = false } = {}) {
  if (!cherches) return [];
  for (const [par, motif] of [['substance', cherches.substances], ['classe', cherches.classes]]) {
    if (!motif) continue;
    const trouves = [
      // « Hypersensibilité à… » ne parle pas d'une association.
      ...extraits(rcp.contreIndications, motif, { ignorer: /hypersensibilite|allergi/ }).map((e) => ({ ...e, niveau: '', rubrique: '4.3' })),
      ...extraits(rcp.interactions, motif, { parTitre: par === 'classe' }).map((e) => ({ ...e, rubrique: '4.5' })),
    ];
    if (trouves.length) {
      return trouves.map((e) => {
        // Une phrase sur la classe vise souvent un seul de ses membres : elle est citée sans niveau.
        const dit = e.niveau || communes || par === 'classe' ? null : conclusion(e, motif, e.rubrique);
        return { ...e, par, ...(dit && { niveau: dit.niveau, phrase: dit.phrase, cas: dit.cas }) };
      });
    }
  }
  return [];
}
