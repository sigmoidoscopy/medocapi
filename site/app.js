import { blocs, charger, chargerEma, convertir } from './rcp.js';
import { memeClasse, trios } from './associations.js';
import { citations, lireRcp, niveauRcp, signature, termes } from './interactions-rcp.js';
import { AVIS, PREUVES, complementDanois, preparerDanemark } from './danemark.js';
import { NIVEAUX, preparer, substanceCommune, verifier, voieLocale } from './interactions.js';
import { repli, vueRcp } from './vue-rcp.js';
import { avertissementGrossesse, avertissementRein, brancherClairance, fichePassages } from './vue-passages.js';
import { estIndication } from './indications.js';
import { accueil, chargerIndications, indicationsAbsentes, vueIndications } from './vue-indications.js';
import { brancherPediatrie } from './vue-pediatrie.js';
import { lireQuestion } from './pediatrie.js';
import { chercherProche, lireQuestionClinique } from './question.js';
import { proposer, vueIncomprise, vueQuestion } from './vue-question.js';
import { STATUTS, avecStatut, buildIndex, debutDeNom, equivalents, estCommercialise, normalize, parMotEntier, search } from './search.js';

const PAGE = 50;
const ONGLETS = ['recherche', 'rupture', 'ordonnance', 'rein', 'grossesse', 'pediatrie'];
const $ = (id) => document.getElementById(id);
const state = { onglet: 'recherche', statut: 1, limite: PAGE, vue: null }; // vue : « nom » ou « indication » si elle a été choisie, null sinon
let index;
let thesaurus; // null si son chargement a échoué
let infosThesaurus;
let danemark; // base danoise ; null si son chargement a échoué
let infosDanemark;

/** Crée un élément ; les données ne passent que par du texte, jamais par du HTML. */
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== ''));
  return node;
}

const date = (iso) => iso.split('-').reverse().join('/');
const euros = (n) => n.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' });
const pluriel = (n, un, plusieurs) => `${n.toLocaleString('fr-FR')} ${n > 1 ? plusieurs : un}`;

const badges = (item) =>
  [...new Set(item.dispos.map((d) => d.statut))].sort()
    .map((s) => el('span', { className: `badge ${STATUTS[s].classe}` }, STATUTS[s].court));

function ligneDispo(item, d) {
  const pres = d.cip13 && item.presentations.find((p) => p.cip13 === d.cip13);
  const portee = d.cip13 ? (pres?.libelle || `CIP ${d.cip13}`) : 'toutes les présentations';
  const infos = [
    d.debut && `depuis le ${date(d.debut)}`,
    d.maj && `mis à jour le ${date(d.maj)}`,
    d.remise && `remise à disposition : ${date(d.remise)}`,
  ].filter(Boolean).join(', ');
  const li = el('li', {},
    el('strong', { className: STATUTS[d.statut].classe }, STATUTS[d.statut].long),
    ` (${portee})${infos ? ` : ${infos}` : ''}. `);
  if (d.lien) li.append(el('a', { href: d.lien, target: '_blank', rel: 'noopener' }, 'Fiche ANSM'));
  return li;
}

function bloc(titre, lignes) {
  return lignes.length ? [el('h3', {}, titre), el('ul', {}, ...lignes)] : [];
}

const officiel = (cis, texte) => el('a', {
  href: `https://base-donnees-publique.medicaments.gouv.fr/medicament/${cis}/extrait#tab-rcp`,
  target: '_blank', rel: 'noopener',
}, texte);

function fiche(item) {
  const eq = equivalents(index, item);
  const section = (titre, lignes) => (lignes.length ? repli(titre, () => [el('ul', {}, ...lignes)]) : null);
  // Ce qu'un prescripteur cherche d'abord : la dose. Une rupture passe avant, car elle change le choix ; le reste est replié.
  return el('div', { className: 'fiche' },
    ...bloc('Disponibilité (ANSM)', item.dispos.map((d) => ligneDispo(item, d))),
    el('h3', {}, 'Posologie'), vueRcp(item, officiel),
    section('Présentations, prix et remboursement', item.presentations.map((p) => el('li', {}, [
      p.libelle, `CIP ${p.cip13 || p.cip7}`, p.prix && euros(p.prix), p.taux && `remboursé ${p.taux}`,
      !/^déclaration de commercialisation$/i.test(p.etat) && p.etat,
    ].filter(Boolean).join(' · ')))),
    section(`Même groupe générique, commercialisés (${eq.length})`, eq.map((m) => {
      const li = el('li', {}, m.nom);
      for (const b of badges(m)) li.append(' ', b);
      return li;
    })),
    item.inconnu ? null : section('Composition, prescription et autres informations', [
      ...item.substances.map(([nom, dose]) => el('li', {}, `Substance : ${dose ? `${nom}, ${dose}` : nom}`)),
      ...item.conditions.map((c) => el('li', {}, `Prescription et délivrance : ${c}`)),
      item.voies.length ? el('li', {}, `Voie : ${item.voies.join(', ')}`) : null,
      item.titulaire ? el('li', {}, `Titulaire : ${item.titulaire}`) : null,
      el('li', {}, [item.amm, item.etat].filter(Boolean).join(' · ')),
      item.surveillance ? el('li', {}, 'Surveillance renforcée (▼)') : null,
      el('li', {}, `CIS ${item.cis} · `, officiel(item.cis, 'Fiche officielle et notice')),
    ].filter(Boolean)),
    boutonOrdonnance(item));
}

// L'ordonnance vit dans l'onglet du navigateur : rien n'est envoyé, et tout s'efface à sa fermeture.
// Certains cadres (aperçus, navigateurs verrouillés) refusent sessionStorage : la liste reste alors en mémoire.
let enMemoire = [];
const ordonnance = {
  lire() {
    try { return JSON.parse(sessionStorage.getItem('ordonnance')) ?? enMemoire; } catch { return enMemoire; }
  },
  ecrire(liste) {
    enMemoire = liste;
    try { sessionStorage.setItem('ordonnance', JSON.stringify(liste)); } catch { /* reste en mémoire */ }
    compterOrdonnance();
  },
};
const compterOrdonnance = () => {
  const n = ordonnance.lire().length;
  $('nb-ordonnance').textContent = n ? `(${n})` : '';
};

function boutonOrdonnance(item, apres) {
  const b = el('button', { type: 'button' });
  const etat = () => {
    const present = ordonnance.lire().includes(item.cis);
    b.textContent = present ? 'Déjà dans l\'ordonnance' : 'Ajouter à l\'ordonnance';
    b.disabled = present;
  };
  b.addEventListener('click', () => {
    ordonnance.ecrire([...new Set([...ordonnance.lire(), item.cis])]);
    etat();
    apres?.();
  });
  etat();
  return b;
}

function suggestion(item) {
  const b = boutonOrdonnance(item, () => { $('q').value = ''; saisie(); $('q').focus(); });
  b.setAttribute('aria-label', `${b.textContent} : ${item.nom}`);
  return el('li', { className: 'suggestion' }, el('div', {},
    el('span', { className: 'nom' }, item.nom),
    el('span', { className: 'sous' }, item.substances.map(([nom]) => nom).join(', '))), b);
}

const pastille = (n, texte = NIVEAUX[n].long) => el('span', { className: `pastille ${NIVEAUX[n].classe}` }, texte);

/** Les quatre niveaux, du plus grave au moins grave, avec le nombre d'interactions de l'ordonnance. */
function legende(interactions) {
  return el('ul', { className: 'legende' }, ...Object.keys(NIVEAUX).map((n) => {
    const nombre = interactions.filter((i) => i.niveaux[0] === n).length;
    return el('li', { className: nombre ? '' : 'aucune' }, pastille(n), ` ${nombre}`);
  }));
}

function carteInteraction(i) {
  const locales = [i.x, i.y].filter(voieLocale).map((m) => `${m.nom} (voie ${voieLocale(m)})`);
  return el('li', { className: `interaction ${NIVEAUX[i.niveaux[0]].classe}` },
    el('p', { className: 'niveau' }, ...i.niveaux.flatMap((n, k) => (k ? [' ou ', pastille(n)] : [pastille(n)])),
      i.niveaux.length > 1 ? ', selon le cas' : ''),
    el('p', { className: 'nom' }, `${i.x.nom} + ${i.y.nom}`),
    el('p', { className: 'sous' }, `Thésaurus : ${i.a} + ${i.b}`),
    i.risque ? el('p', {}, i.risque) : null,
    i.conduite ? el('p', {}, el('strong', {}, 'Conduite à tenir : '), i.conduite) : null,
    locales.length ? el('p', { className: 'sous' }, `Voie locale : ${locales.join(', ')}. Le passage dans le sang est à apprécier, le thésaurus vise surtout la voie générale.`) : null);
}

// RCP lus pour l'ordonnance : cis -> { item, recupere, rcp, atc } (item : la spécialité dont le RCP est lu),
// null si aucun n'est lisible, false si le réseau a manqué, undefined pendant le chargement.
const rcpLus = new Map();
let parSignature;

async function lireUnRcp(item) {
  const r = await charger(item.cis);
  const texte = r?.html ? blocs(convertir(r.html).contenu) : r?.ema ? (await chargerEma(r.ema))?.blocs : null;
  const rcp = texte && lireRcp(texte);
  return rcp?.interactions.length || rcp?.contreIndications.length ? { item, recupere: r.recupere, rcp } : null;
}

/** RCP du médicament, ou à défaut celui d'une spécialité qui a les mêmes substances. */
async function trouverRcp(item) {
  if (item.substances.some(([nom]) => /hom[ée]opath/i.test(nom))) return null;
  const propre = await lireUnRcp(item);
  if (propre) return propre;
  if (!parSignature) {
    parSignature = new Map();
    for (const m of index.items.filter(estCommercialise)) {
      const s = signature(thesaurus, m);
      if (!parSignature.has(s)) parSignature.set(s, []);
      parSignature.get(s).push(m);
    }
  }
  const s = signature(thesaurus, item);
  const memes = (s ? parSignature.get(s) ?? [] : [])
    .filter((m) => m !== item && m.voies.some((v) => item.voies.includes(v))).slice(0, 5);
  for (const m of memes) {
    const r = await lireUnRcp(m);
    if (r) return r;
  }
  return null;
}

function chargerRcps(items) {
  const nouveaux = items.filter((i) => !rcpLus.has(i.cis));
  for (const i of nouveaux) rcpLus.set(i.cis, undefined);
  if (!nouveaux.length) return;
  Promise.all(nouveaux.map((i) => trouverRcp(i).then((r) => rcpLus.set(i.cis, r), (err) => {
    console.error(err);
    rcpLus.set(i.cis, false);
  }))).then(() => { if (state.onglet === 'ordonnance') render(); });
}

/** Passages de chaque RCP qui citent un autre médicament de l'ordonnance, par paire. */
function croiserRcps(items) {
  const cherches = new Map(items.map((i) => [i, termes(thesaurus, i, rcpLus.get(i.cis)?.rcp?.atc)]));
  const paires = [];
  items.forEach((x, n) => {
    for (const y of items.slice(n + 1)) {
      if (signature(thesaurus, x) === signature(thesaurus, y)) continue; // déjà signalé comme doublon
      const passages = [];
      const communes = !!substanceCommune(thesaurus, x, y);
      for (const [de, sur] of [[x, y], [y, x]]) {
        const lu = rcpLus.get(de.cis);
        if (lu) for (const c of citations(lu.rcp, cherches.get(sur), { communes })) passages.push({ ...c, lu, sur });
      }
      const uniques = passages.filter((p, i) => passages.findIndex((q) => q.texte === p.texte) === i);
      if (uniques.length) paires.push({ x, y, passages: uniques });
    }
  });
  return paires;
}

const MAX_PASSAGES = 4;

/** Texte où la phrase qui donne le niveau est surlignée. */
function surligner(texte, phrase) {
  const i = phrase ? texte.indexOf(phrase) : -1;
  return i < 0 ? [texte] : [texte.slice(0, i), el('mark', {}, phrase), texte.slice(i + phrase.length)];
}

const pastilleRcp = ({ niveau, cas }) => [pastille(niveau, NIVEAUX[niveau].rcp), cas ? ' dans certains cas' : ''];

function passage({ lu, sur, rubrique, niveau, titre, texte, par, phrase, cas }) {
  return el('div', { className: 'passage' },
    el('p', { className: 'sous' }, `RCP de ${lu.item.nom}, rubrique ${rubrique}`,
      niveau ? (phrase ? ' : ' : ', classé sous ') : '', ...(niveau ? pastilleRcp({ niveau, cas }) : []),
      par === 'classe' ? ` : cite une classe ou une propriété de ${sur.nom.split(/[ ,]/)[0]}` : ''),
    titre ? el('p', { className: 'gras' }, titre) : null,
    el('p', {}, ...surligner(texte, phrase)));
}

function passagesPaire({ x, y, passages }, replie) {
  // Les passages qui donnent un niveau d'abord, dans l'ordre de gravité.
  const rang = (p) => (Object.keys(NIVEAUX).indexOf(p.niveau) + 5) % 5;
  const tries = [...passages].sort((a, b) => rang(a) - rang(b));
  const dit = niveauRcp(passages);
  const contenu = [...tries.slice(0, MAX_PASSAGES).map(passage),
    el('p', { className: 'sous' }, tries.length > MAX_PASSAGES ? `${pluriel(tries.length - MAX_PASSAGES, 'autre passage', 'autres passages')} dans les RCP. ` : '',
      ...[...new Set(passages.map((p) => p.lu.item))].flatMap((m) => [officiel(m.cis, `RCP officiel de ${m.nom.split(/[ ,]/)[0]}`), ' ']))];
  const nom = el(replie ? 'strong' : 'p', { className: 'nom' }, `${x.nom} + ${y.nom}`);
  const niveau = dit ? [el(replie ? 'span' : 'p', { className: 'niveau' }, ...pastilleRcp(dit), ', d\'après le RCP')] : [];
  return el('li', { className: `interaction ${dit ? NIVEAUX[dit.niveau].classe : ''}` },
    ...(replie ? [el('details', {}, el('summary', {}, nom, ' ', ...niveau), ...contenu)] : [...niveau, nom, ...contenu]));
}

/** Ce qui n'a pas pu être vérifié, médicament par médicament. */
function couverture(items, nonVerifies) {
  return items.map((item) => {
    const lu = rcpLus.get(item.cis);
    const manque = nonVerifies.find((n) => n.item === item);
    const notes = [];
    if (manque) {
      notes.push(manque.absentes.length ? `${manque.absentes.join(', ')} absent du thésaurus` : 'composition inconnue');
      if (manque.partiel) notes.push('ses autres substances y sont');
    }
    if (lu === null) notes.push('aucun RCP lisible');
    else if (lu === false) notes.push('RCP non chargé, connexion interrompue');
    else if (lu && lu.item !== item) notes.push(`RCP lu : celui de ${lu.item.nom}, mêmes substances`);
    if (!notes.length) return null;
    if (manque && !manque.partiel) notes.push(lu === null || lu === false ? 'interactions non vérifiées' : 'seuls les RCP sont consultés');
    return el('li', {}, `${item.nom} : ${notes.join(' ; ')}.`);
  }).filter(Boolean);
}

function reessayer(items) {
  const b = el('button', { type: 'button' }, 'Relire les RCP manquants');
  b.addEventListener('click', () => {
    for (const i of items) if (rcpLus.get(i.cis) === false) rcpLus.delete(i.cis);
    render();
  });
  return b;
}

const avertissement = () => el('div', { className: 'avis avertissement' }, el('strong', {}, 'Données partielles, logiciel non certifié'),
  el('p', {}, 'Cet outil n\'est pas un logiciel d\'aide à la prescription certifié. Des interactions peuvent manquer : '
    + 'l\'absence de résultat ne veut pas dire absence de risque. La décision revient au professionnel de santé.'));

/** Liste de l'ordonnance, avec un bouton pour retirer chaque médicament. */
function lignesOrdonnance(items) {
  return el('ul', { className: 'lignes' }, ...items.map((item) => {
    const b = el('button', { type: 'button' }, 'Retirer');
    b.setAttribute('aria-label', `Retirer ${item.nom}`);
    b.addEventListener('click', () => {
      ordonnance.ecrire(ordonnance.lire().filter((c) => c !== item.cis));
      render();
      $('q').focus();
    });
    return el('li', {}, el('span', { className: 'nom' }, item.nom),
      el('span', { className: 'badges' }, ...badges(item)), b);
  }));
}

/** Onglets « rein » et « grossesse » : une carte par médicament de l'ordonnance. */
function vuePassages(sujet, sur) {
  const items = ordonnance.lire().map((cis) => index.parCis.get(cis)).filter(Boolean);
  if (!items.length) return [el('p', {}, `Cherchez un médicament ci-dessus, puis ajoutez-le : ce que dit son RCP sur ${sur} s'affiche ici. La liste est la même que dans l'onglet Analyse d'ordonnance.`)];
  return [el('h2', {}, `${pluriel(items.length, 'médicament', 'médicaments')} de l'ordonnance`), lignesOrdonnance(items),
    ...items.map((item) => fichePassages(item, officiel, sujet))];
}

/** Carte de la base danoise : sans nos couleurs, car ses avis ne sont pas les niveaux français. */
function carteDanoise(i) {
  const locales = [i.x, i.y].filter(voieLocale).map((m) => `${m.nom} (voie ${voieLocale(m)})`);
  return el('li', { className: 'interaction' },
    el('p', {}, el('span', { className: 'pastille etrangere' }, `Avis danois : ${AVIS[i.avis].toLowerCase()}`)),
    el('p', { className: 'nom' }, `${i.x.nom} + ${i.y.nom}`),
    el('p', { className: 'sous' }, `Base danoise : ${i.a} + ${i.b}, ${PREUVES[i.preuves]}, fiche du ${date(i.date)}`),
    el('p', {}, i.effet),
    i.conduite ? el('p', {}, el('strong', {}, 'Conduite proposée au Danemark : '), i.conduite) : null,
    i.note ? el('p', { className: 'sous' }, `Note de traduction : ${i.note}`) : null,
    locales.length ? el('p', { className: 'sous' }, `Voie locale : ${locales.join(', ')}. Le passage dans le sang est à apprécier.`) : null,
    el('details', {}, el('summary', {}, 'Texte danois d\'origine'),
      el('p', { lang: 'da' }, i.danois.texte), i.danois.conduite ? el('p', { lang: 'da' }, i.danois.conduite) : null));
}

function blocDanois(items, connue) {
  if (!danemark) {
    return danemark === null
      ? [el('p', { className: 'note' }, 'Le complément étranger (base danoise) n\'a pas pu être chargé.')] : [];
  }
  const trouvees = complementDanois(thesaurus, danemark, items, connue);
  if (!trouvees.length) return [];
  return [el('h2', {}, 'Source étrangère : Danemark'),
    el('p', { className: 'note' }, 'Ces associations n\'ont été trouvées ni dans le thésaurus ni dans les RCP lus. L\'avis vient de la base de l\'agence danoise '
      + 'des médicaments (Lægemiddelstyrelsen) : il n\'a pas de valeur officielle en France, et les pratiques peuvent différer. Textes traduits du danois par une IA (Claude). ',
    el('a', { href: infosDanemark.page, target: '_blank', rel: 'noopener' }, 'Interaktionsdatabasen'), `, extrait du ${date(infosDanemark.extrait)}.`),
    el('ul', { className: 'interactions' }, ...trouvees.map(carteDanoise))];
}

function vueOrdonnance() {
  const items = ordonnance.lire().map((cis) => index.parCis.get(cis)).filter(Boolean);
  if (!items.length) {
    return [avertissement(), el('p', {}, 'Cherchez un médicament ci-dessus, puis ajoutez-le. Les interactions s\'affichent à partir de deux médicaments.')];
  }
  const vider = el('button', { type: 'button' }, 'Tout effacer');
  vider.addEventListener('click', () => { ordonnance.ecrire([]); render(); $('q').focus(); });
  const vue = [avertissement(), el('h2', {}, pluriel(items.length, 'médicament', 'médicaments')),
    lignesOrdonnance(items), vider];

  if (!thesaurus) {
    vue.push(el('p', { className: 'avis' }, thesaurus === null
      ? 'Le thésaurus des interactions n\'a pas pu être chargé : aucune interaction n\'est vérifiée. Rechargez la page.'
      : 'Chargement du thésaurus des interactions…'));
    return vue;
  }
  const { interactions, doublons, remarques, nonVerifies } = verifier(thesaurus, items);
  chargerRcps(items);
  const enCours = items.some((i) => rcpLus.get(i.cis) === undefined);
  const manques = couverture(items, nonVerifies);
  if (manques.length) vue.push(el('div', { className: 'avis' }, el('strong', {}, 'Vérification incomplète'), el('ul', {}, ...manques),
    items.some((i) => rcpLus.get(i.cis) === false) ? reessayer(items) : ''));
  if (doublons.length) {
    vue.push(el('div', { className: 'avis' }, el('strong', {}, 'Même substance en double'),
      el('ul', {}, ...doublons.map((d) => el('li', {}, `${d.substance} : ${d.x.nom} et ${d.y.nom}`)))));
  }
  for (const t of trios(thesaurus, items)) {
    vue.push(el('div', { className: 'avis trio' }, el('strong', {}, `Trio à risque : ${t.nom}`), el('p', {}, t.risque),
      el('ul', {}, ...t.roles.map((r) => el('li', {}, `${r.nom} : ${r.items.map((i) => i.nom).join(' ; ')}`))),
      t.conduite ? el('p', {}, el('strong', {}, 'Conduite à tenir (thésaurus, IEC et AINS) : '), t.conduite) : null));
  }
  const classes = memeClasse(thesaurus, items);
  if (classes.length) {
    vue.push(el('div', { className: 'avis' }, el('strong', {}, 'Même classe'),
      el('p', {}, 'Ces médicaments différents appartiennent à une même classe. L\'association peut être voulue (relais, fond et crise) : à vérifier.'),
      el('ul', {}, ...classes.map((c) => el('li', {}, `${c.nom} : ${c.items.map((i) => i.nom).join(' ; ')}`)))));
  }
  if (items.length > 1) {
    for (const r of remarques) {
      vue.push(el('details', { className: 'avis' }, el('summary', {}, el('strong', {}, 'Antivitamine K : remarque du thésaurus sur les antibiotiques et l\'INR')), el('p', {}, r)));
    }
    vue.push(el('h2', {}, interactions.length
      ? pluriel(interactions.length, 'interaction trouvée', 'interactions trouvées')
      : 'Aucune interaction trouvée dans le thésaurus'),
    interactions.length ? legende(interactions) : '',
    el('ul', { className: 'interactions' }, ...interactions.map(carteInteraction)));
  }
  if (items.length > 1) {
    const rangPaire = (p) => (Object.keys(NIVEAUX).indexOf(niveauRcp(p.passages)?.niveau) + 5) % 5;
    const paires = croiserRcps(items).sort((a, b) => rangPaire(a) - rangPaire(b));
    const dansThesaurus = (p) => interactions.some((i) => i.x === p.x && i.y === p.y);
    const nouvelles = paires.filter((p) => !dansThesaurus(p));
    const autres = paires.filter(dansThesaurus);
    vue.push(el('h2', {}, enCours ? 'Lecture des RCP…' : 'Dans les RCP seulement'));
    if (!enCours) {
      vue.push(el('p', { className: 'note' }, nouvelles.length
        ? 'Passages des rubriques 4.3 et 4.5 qui citent l\'autre médicament ou sa classe, sans entrée dans le thésaurus. '
          + 'La couleur n\'est donnée que si le RCP nomme l\'autre médicament et dit le niveau en toutes lettres. '
          + 'Sans couleur, le passage peut décrire un risque comme une absence d\'interaction : à lire.'
        : 'Aucun passage supplémentaire trouvé dans les rubriques 4.3 et 4.5 des RCP lus.'),
      el('ul', { className: 'interactions' }, ...nouvelles.map((p) => passagesPaire(p, false))));
      if (autres.length) {
        vue.push(el('h2', {}, 'Compléments des RCP aux interactions du thésaurus'),
          el('ul', { className: 'interactions' }, ...autres.map((p) => passagesPaire(p, true))));
      }
      const parmi = (liste, x, y) => liste.some((p) => p.x === x && p.y === y);
      vue.push(...blocDanois(items, (x, y) => parmi(interactions, x, y) || parmi(paires, x, y) || !!substanceCommune(thesaurus, x, y)));
    }
  }
  vue.push(el('p', { className: 'note' },
    'La dose, la voie, le patient, l\'alcool et le pamplemousse ne sont pas pris en compte. ',
    el('a', { href: infosThesaurus.page, target: '_blank', rel: 'noopener' }, `Thésaurus ANSM, version de ${infosThesaurus.version}`),
    ', la dernière : l\'ANSM ne le met plus à jour, ses niveaux sont donc figés à cette date. Les médicaments sont comparés deux à deux ; '
    + 'le seul trio recherché est IEC ou sartan, diurétique et AINS. RCP mis à jour régulièrement. L\'ordonnance reste dans cet onglet du navigateur et s\'efface à sa fermeture.'));
  return vue;
}

function carte(item) {
  const debut = state.onglet === 'rupture'
    && item.dispos.filter((d) => d.statut === state.statut).map((d) => d.debut).filter(Boolean).sort()[0];
  const sous = [item.substances.map(([nom]) => nom).join(', '), debut && `depuis le ${date(debut)}`,
    item.inconnu && "fiche absente de l'API", item.etat && !estCommercialise(item) ? item.etat : '']
    .filter(Boolean).join(' · ');
  const details = el('details', {}, el('summary', {},
    el('span', { className: 'nom' }, item.nom),
    el('span', { className: 'badges' }, ...badges(item)),
    el('span', { className: 'sous' }, sous)));
  details.addEventListener('toggle', () => {
    if (!details.open) return;
    if (details.children.length === 1) details.append(fiche(item));
    // Sur téléphone, l'en-tête occupe la moitié de l'écran : on remonte la fiche pour que la posologie soit visible.
    if (details.getBoundingClientRect().top > innerHeight * 0.35) details.scrollIntoView({ block: 'start' });
  });
  return el('li', {}, details);
}

/** Question sur un enfant que l'onglet Pédiatrie sait traiter : un médicament préparé, ou un besoin avec l'âge ou le poids. */
function questionPediatrie(clinique, q) {
  if (!clinique?.situations.some((s) => s.id === 'enfant')) return false;
  const { age, poids, besoin, meds } = lireQuestion(q);
  return meds.length > 0 || (!!besoin && (age != null || poids != null));
}

function render() {
  const q = $('q').value.trim();
  const rupture = state.onglet === 'rupture';
  for (const t of ONGLETS) {
    if (t === state.onglet) $(`tab-${t}`).setAttribute('aria-current', 'page');
    else $(`tab-${t}`).removeAttribute('aria-current');
  }
  const rein = state.onglet === 'rein';
  const grossesse = state.onglet === 'grossesse';
  const question = index && state.onglet === 'recherche' && q.length > 5 ? lireQuestionClinique(q, index.items) : null;
  // Une dose d'enfant demandée dans la recherche principale reçoit la réponse de l'onglet Pédiatrie, sur place.
  const enfant = questionPediatrie(question, q);
  const pediatrie = state.onglet === 'pediatrie' || enfant;
  const prescrire = rein || grossesse || state.onglet === 'ordonnance';
  $('filtres-rupture').hidden = !rupture;
  $('filtres-recherche').hidden = rupture || prescrire || pediatrie;
  $('ordonnance').hidden = state.onglet !== 'ordonnance';
  $('rein').hidden = !rein;
  $('grossesse').hidden = !grossesse;
  $('pediatrie').hidden = !pediatrie;
  $('q-label').textContent = state.onglet === 'pediatrie' ? 'Médicament, besoin ou question : « nourrisson de 9 mois, 8,5 kg, quel antiémétique ? »' : prescrire ? 'Ajouter un médicament : nom, substance active ou code' : rupture ? 'Filtrer la liste par nom, substance active ou code' : 'Médicament, indication, code, ou question : « tinzaparine 3500 UI insuffisant rénal »';
  // Sur téléphone, l'en-tête se réduit dès qu'on cherche : la réponse doit tenir au-dessus du clavier.
  document.body.classList.toggle('cherche', state.onglet === 'recherche' && q.length > 1);
  if (!index) return;

  let trouves = [];
  let resume;
  let indications = [];
  let parIndication = false;
  let reponse = [];
  if (question?.medicaments.length) {
    // L'enfant est traité par la réponse de pédiatrie ; les autres situations gardent leurs passages du RCP.
    const situations = enfant ? question.situations.filter((s) => s.id !== 'enfant') : question.situations;
    if (situations.length) reponse = vueQuestion({ ...question, situations }, { officiel, boutonOrdonnance });
  }
  if (rupture) {
    for (const b of $('filtres-rupture').children) b.setAttribute('aria-pressed', String(Number(b.dataset.statut) === state.statut));
    trouves = search(avecStatut(index.items, state.statut), q);
    resume = `${pluriel(trouves.length, 'spécialité', 'spécialités')} : ${STATUTS[state.statut].long.toLowerCase()}`;
  } else if (pediatrie) {
    // Sans calcul préparé, on propose les spécialités : leur fiche s'ouvre sur la posologie du RCP.
    const autres = rendrePediatrie(q);
    trouves = autres.length > 1 ? search(index.items, autres).filter((m) => estCommercialise(m) || m.dispos.length) : [];
    resume = autres.length > 1 ? pluriel(trouves.length, 'spécialité', 'spécialités') : '';
  } else if (reponse.length) {
    trouves = [...new Set(question.medicaments.flatMap((m) => m.items))].filter((m) => !$('commercialises').checked || estCommercialise(m) || m.dispos.length);
    resume = `${pluriel(trouves.length, 'spécialité correspondante', 'spécialités correspondantes')}, pour lire la posologie habituelle`;
  } else if (q.length < 2) {
    if (!prescrire && !q) indications = accueil((nom) => { $('q').value = nom; saisie(); });
    resume = prescrire ? '' : `Tapez au moins 2 caractères d'un nom ou d'une indication pour chercher parmi ${pluriel(index.items.length, 'spécialité', 'spécialités')}.`;
  } else {
    let tous = search(index.items, q);
    if (!prescrire) {
      indications = vueIndications(q);
      parIndication = indications.length > 0 && (state.vue ? state.vue === 'indication' : estIndication(q) || !debutDeNom(tous, q));
      // « HTA » ne doit pas proposer « naphtaline » quand l'indication répond déjà.
      if (indications.length) tous = tous.filter((m) => parMotEntier(m, q));
    }
    // « 3500ui », « 1g », « tinzaparne » : recherche tolérante quand rien ne répond à l'écriture exacte.
    const proche = tous.length || indications.length ? null : chercherProche(index.items, q);
    if (proche) tous = proche.items;
    if (proche && !tous.length && !question?.ignores.length) reponse = proposer(proche.propositions, (nom) => { $('q').value = nom; saisie(); });
    trouves = prescrire || $('commercialises').checked ? tous.filter((m) => estCommercialise(m) || m.dispos.length) : tous;
    const masques = tous.length - trouves.length;
    resume = pluriel(trouves.length, 'résultat', 'résultats')
      + (proche?.items.length ? ` pour « ${proche.lu} »` : '')
      + (masques ? `, ${pluriel(masques, 'non commercialisé masqué', 'non commercialisés masqués')}` : '')
      + (!prescrire && indicationsAbsentes() ? '. La recherche par indication n\'a pas pu être chargée.' : '');
  }
  if (!trouves.length && !indications.length && !enfant && question?.ignores.length) {
    const inconnu = question.ignores[0];
    reponse = vueIncomprise(question, (nom) => { $('q').value = $('q').value.split(/\s+/).map((m) => (normalize(m) === inconnu ? nom : m)).join(' '); saisie(); });
  }
  $('reponse').replaceChildren(...reponse);
  const deuxVues = state.onglet === 'recherche' && q.length >= 2 && !reponse.length && !enfant;
  $('vues').hidden = !deuxVues;
  $('vue-nom').textContent = `Par nom de médicament (${trouves.length.toLocaleString('fr-FR')})`;
  $('vue-nom').setAttribute('aria-pressed', String(!parIndication));
  $('vue-indication').textContent = indications.length ? 'Par indication' : 'Par indication (0)';
  $('vue-indication').setAttribute('aria-pressed', String(parIndication));
  $('vue-indication').disabled = !indications.length;
  if (deuxVues) $('filtres-recherche').hidden = parIndication;
  else if (reponse.length) $('filtres-recherche').hidden = true;
  $('indications').replaceChildren(...(deuxVues && !parIndication ? [] : indications));
  if (parIndication) { trouves = []; resume = ''; }
  $('resume').textContent = resume;
  $('resultats').replaceChildren(...trouves.slice(0, state.limite).map(prescrire ? suggestion : carte));
  if (rein) $('rein-liste').replaceChildren(...vuePassages('rein', 'la fonction rénale'));
  else if (grossesse) $('grossesse').replaceChildren(avertissementGrossesse(), ...vuePassages('grossesse', 'la grossesse et l\'allaitement'));
  else if (prescrire) $('ordonnance').replaceChildren(...vueOrdonnance());
  $('plus').hidden = trouves.length <= state.limite;
}

function lireAdresse(adresse = location.hash) {
  const [onglet, q = ''] = adresse.slice(1).split('/');
  state.onglet = ONGLETS.includes(onglet) ? onglet : 'recherche';
  state.limite = PAGE;
  state.vue = null;
  try { $('q').value = decodeURIComponent(q); } catch { $('q').value = ''; }
  render();
}

function saisie() {
  state.limite = PAGE;
  const q = $('q').value.trim();
  if (!q) state.vue = null;
  // Une question qui donne l'âge, le poids ou la clairance décrit un patient : elle ne va pas dans l'adresse ni dans l'historique.
  const patient = state.onglet === 'pediatrie' || (state.onglet === 'recherche' && index && lireQuestionClinique(q, index.items)?.personnel);
  const suite = q && !patient ? `/${encodeURIComponent(q)}` : '';
  try {
    history.replaceState(null, '', `#${state.onglet}${suite}`);
  } catch { /* adresse non modifiable dans certains cadres */ }
  render();
}

async function chargerThesaurus() {
  try {
    const res = await fetch('interactions.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    infosThesaurus = await res.json();
    thesaurus = preparer(infosThesaurus);
  } catch (err) {
    console.error(err);
    thesaurus = null;
  }
  if (state.onglet === 'ordonnance') render();
}

/** Complément facultatif : sans lui, le reste de l'analyse fonctionne. */
async function chargerDanemark() {
  try {
    const res = await fetch('danemark.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    infosDanemark = await res.json();
    danemark = preparerDanemark(infosDanemark);
  } catch (err) {
    console.error(err);
    danemark = null;
  }
  if (state.onglet === 'ordonnance') render();
}

const rendrePediatrie = brancherPediatrie($('enfant'), $('pediatrie-reponse'), {
  items: () => index?.items ?? [], carte, officiel, saisir: (texte) => { $('q').value = texte; saisie(); },
});
$('rein-avis').replaceChildren(avertissementRein());
brancherClairance($('clairance'), $('clairance-resultat'), () => { if (state.onglet === 'rein') render(); });

let delai;
// La touche « Rechercher » du téléphone ferme le clavier, qui cache la réponse.
$('q').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { clearTimeout(delai); saisie(); if (matchMedia('(pointer:coarse)').matches) $('q').blur(); } });
$('q').addEventListener('input', () => { clearTimeout(delai); delai = setTimeout(saisie, 120); });
$('commercialises').addEventListener('change', saisie);
for (const vue of ['nom', 'indication']) $(`vue-${vue}`).addEventListener('click', () => { state.vue = vue; state.limite = PAGE; render(); });
$('plus').addEventListener('click', () => { state.limite += PAGE; render(); });
window.addEventListener('hashchange', () => lireAdresse());
for (const t of ONGLETS) {
  $(`tab-${t}`).addEventListener('click', (e) => {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // ouverture dans un nouvel onglet
    e.preventDefault(); // dans un aperçu intégré, suivre le lien quitterait la page
    try { history.pushState(null, '', `#${t}`); } catch { /* adresse non modifiable */ }
    lireAdresse(`#${t}`);
  });
}
lireAdresse();

try {
  const res = await fetch('data/medicaments.json', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  index = buildIndex(data);
  $('nb-ruptures').textContent = `(${avecStatut(index.items, 1).length})`;
  $('filtres-rupture').append(...Object.entries(STATUTS).map(([code, s]) => {
    const b = el('button', { type: 'button' }, `${s.long} (${avecStatut(index.items, Number(code)).length})`);
    b.dataset.statut = code;
    b.addEventListener('click', () => { state.statut = Number(code); state.limite = PAGE; render(); });
    return b;
  }));
  const genere = new Date(data.genere);
  $('fraicheur').textContent = `Données récupérées le ${genere.toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}. `
    + `Dernière mise à jour ANSM sur les disponibilités : ${date(data.ruptures)}.`;
  if (Date.now() - genere > 3 * 86_400_000) {
    $('alerte').textContent = `Attention : ces données datent du ${genere.toLocaleDateString('fr-FR')}. Vérifiez les ruptures sur le site de l'ANSM.`;
    $('alerte').hidden = false;
  }
  render();
  compterOrdonnance();
  chargerThesaurus();
  chargerDanemark();
  chargerIndications(index, carte).then(() => { if (state.onglet === 'recherche') render(); });
} catch (err) {
  console.error(err);
  $('resume').textContent = '';
  $('alerte').textContent = 'Les données n\'ont pas pu être chargées. Rechargez la page ou réessayez plus tard.';
  $('alerte').hidden = false;
}
