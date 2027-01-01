// Onglets « Fonction rénale » et « Grossesse et allaitement » : ce que dit le RCP de chaque médicament, et calcul de la clairance.
import { charger, chargerEma, convertir, traduire } from './rcp.js';
import { FICHES_CRAT } from './crat.js';
import { EULAR, fichesCri } from './cri.js';
import { cle } from './interactions.js';
import { sansSel } from './interactions-rcp.js';
import { ckdEpi, cockcroft, viserExtraits } from './clairance.js';
import { resumerGrossesse } from './resume-grossesse.js';
import { choisirParties, estTitre, lireGrossesse, lireRein, lireSujet, rubriquesRcp, viserDialyse, unitesHtml, unitesTexte } from './rein.js';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== ''));
  return node;
}

const avertissement = (texte) => el('div', { className: 'avis avertissement' },
  el('strong', {}, 'Données partielles, logiciel non certifié'),
  el('p', {}, `${texte} La décision revient au professionnel de santé.`));

export const avertissementRein = () => avertissement('Cet outil cite les RCP et ne calcule aucune dose. Les passages surlignés sont repérés automatiquement et peuvent être inadaptés au patient. Des passages peuvent manquer : '
  + 'l\'absence de passage ne veut pas dire qu\'aucune adaptation n\'est nécessaire.');

export const avertissementGrossesse = () => avertissement('Le résumé est établi automatiquement à partir du RCP : il peut se tromper ou oublier une nuance, lisez la phrase citée. L\'avis du RCP peut différer de celui du CRAT, qui s\'appuie sur sa propre analyse '
  + 'des données : consultez les deux. Le CRAT est un service indépendant de ce site, qui ne reprend aucun de ses contenus.');

/** Lit le RCP d'une spécialité : { recupere, ema, parties, autres }, chaque partie étant { nom, rubriques }. */
async function lireSpecialite(item) {
  const r = await charger(item.cis);
  if (r?.html) {
    return { recupere: r.recupere, parties: [{ nom: '', rubriques: rubriquesRcp(unitesHtml(convertir(r.html).contenu)) }], autres: [] };
  }
  if (!r?.ema) return { parties: [], autres: [] };
  const lu = await chargerEma(r.ema);
  const { propres, autres } = choisirParties(lu?.parties ?? [], item.nom);
  const lire = (p) => ({
    nom: traduire(p.nom, ''),
    rubriques: Object.fromEntries(Object.entries(p.rubriques).map(([id, t]) => [id, unitesTexte(traduire(t, ''))]).filter(([, u]) => u.length)),
  });
  return { recupere: lu?.recupere, ema: r.ema, parties: propres.map(lire), autres: autres.map(lire) };
}

const lus = new Map(); // cis -> promesse

/** Cases d'un tableau HTML, cellules fusionnées répétées : [[{ lignes, td }]]. */
function grille(node) {
  const table = node.tagName === 'TABLE' ? node : node.querySelector('table');
  const out = [];
  [...(table?.rows ?? [])].forEach((tr, l) => {
    out[l] ??= [];
    let c = 0;
    for (const td of tr.cells) {
      while (out[l][c]) c++;
      const blocs = [...td.querySelectorAll('p,li')].filter((p) => !p.querySelector('p,li'));
      const lignes = (blocs.length ? blocs : [td]).map((p) => p.textContent.replace(/\s+/g, ' ').trim()).filter(Boolean);
      const cellule = { lignes, td };
      for (let dl = 0; dl < Math.min(td.rowSpan || 1, table.rows.length - l); dl++) {
        for (let dc = 0; dc < td.colSpan; dc++) (out[l + dl] ??= [])[c + dc] = cellule;
      }
      c += td.colSpan;
    }
  });
  return out;
}

/** vise : ce que viserExtraits a trouvé dans cette unité, à surligner. */
function unite(u, vise) {
  const classe = (...noms) => [...noms, vise && !u.tableau ? 'vise' : ''].filter(Boolean).join(' ');
  if (u.node) {
    const copie = u.node.cloneNode(true);
    if (/^H\d$/.test(copie.tagName ?? '') || copie.nodeType !== 1) return el('p', { className: classe(copie.nodeType === 1 ? 'gras' : '') }, u.texte);
    if (copie.tagName === 'LI') return el('p', { className: classe('puce') }, '• ', ...copie.childNodes);
    if (vise?.lignes) {
      const cases = grille(copie);
      for (const { cible } of vise.lignes) for (const [l, c] of cible) cases[l]?.[c]?.td.classList.add('vise');
    } else if (vise) copie.classList.add('vise');
    return copie;
  }
  if (u.brut) {
    const morceaux = u.brut.split('\n').flatMap((l, i) => [i ? '\n' : '', vise?.brut?.includes(i) ? el('mark', {}, l) : l]);
    const pre = el('pre', { tabIndex: 0 }, ...morceaux);
    pre.setAttribute('role', 'region');
    pre.setAttribute('aria-label', 'Tableau du RCP');
    return pre;
  }
  return el('p', { className: classe(estTitre(u) ? 'gras' : '') }, u.texte);
}

const extrait = (e, vises) => el('div', { className: 'passage' },
  e.contexte ? el('p', { className: 'sous' }, `Sous « ${e.contexte} »`) : null,
  ...e.unites.map((u) => unite(u, vises?.get(u))),
  e.coupe ? el('p', { className: 'gras' }, 'Passage coupé ici : lire la suite dans le RCP.') : null);

function rubrique(titre, extraits, vide, vises) {
  if (extraits?.length) return [el('h4', {}, titre), ...extraits.map((e) => extrait(e, vises))];
  return [el('h4', {}, titre), el('p', { className: 'non-trouve' }, extraits ? vide : 'Rubrique non lue sur ce site : à vérifier dans le RCP.')];
}

const RIEN = 'Aucun passage sur ce sujet repéré dans cette rubrique.';

const precautions = (liste, vises, ouvert = false) => (liste?.length
  ? [el('details', { open: ouvert }, el('summary', {}, el('strong', {}, 'Mises en garde (4.4)')), ...liste.map((e) => extrait(e, vises)))]
  : rubrique('Mises en garde (4.4)', liste, RIEN));

let valeurs = null; // { clcr, dfg } arrondis à l'unité inférieure, ou null tant que le formulaire est incomplet
const enMl = (n) => `${n} mL/min`;

function ligneVisee({ section, cellules, incertain }) {
  return el('div', { className: 'ligne-visee' }, section ? el('p', { className: 'sous' }, section) : null,
    el('dl', {}, ...cellules.flatMap((c) => [el('dt', {}, c.titre || 'Tableau'), el('dd', {}, c.texte)])),
    incertain ? el('p', { className: 'gras' }, 'Plusieurs tranches partagent la même case : lisez la bonne ligne dans le tableau ci-dessous.') : null);
}

function citationVisee(t) {
  if (t.entier) return [unite(t.unite)];
  if (t.lignes) return t.lignes.map(ligneVisee);
  if (t.brut) {
    const lignes = t.unite.brut.split('\n');
    return [el('pre', { tabIndex: 0 }, t.brut.map((i) => lignes[i]).join('\n')), el('p', { className: 'sous' }, 'Une ligne de ce tableau : lisez-le en entier ci-dessous, avec le nom de ses colonnes.')];
  }
  return [el('blockquote', {}, el('p', {}, t.textes.join(' ')), ...t.suite.map((x) => el('p', { className: 'puce' }, x))),
    t.usuel ? el('p', { className: 'sous' }, 'Le RCP ne chiffre pas ce stade ici. Repères usuels : modérée de 30 à 59, sévère sous 30, terminale sous 15 mL/min.') : null];
}

const MAX_VISES = 6;

export const enPlage = ([a, b]) => (a === b ? enMl(a) : a === 0 ? `moins de ${enMl(b + 1)}` : b >= 200 ? `${enMl(a)} ou plus` : `${a} à ${enMl(b)}`);
const TOUTE = [0, 59]; // « insuffisant rénal » sans autre précision

/**
 * Encadré du haut : ce que le RCP dit pour la clairance calculée. Renvoie aussi les unités à surligner.
 * patient : situation écrite dans la recherche, { clairance: [min, max]?, dialyse? } ; absent, la clairance vient du formulaire de l'onglet.
 */
function encadreRein({ contreIndications, posologie, precautions: garde }, patient) {
  const plage = patient && !(patient.dialyse && !patient.clairance) ? patient.clairance ?? TOUTE : null;
  const v = patient ? plage && { clcr: plage, dfg: plage } : valeurs;
  const pour = (couleur) => (patient && plage?.[1] < 60 ? { ...v, sansStade: couleur === 'ci' ? 'tout' : 'consigne' } : v);
  if (!v && !patient) return { bloc: el('p', { className: 'invite' }, 'Remplissez le formulaire ci-dessus : les passages qui concernent la clairance du patient s\'afficheront ici en premier.'), vises: null };
  const groupes = [['Contre-indication (4.3)', 'ci', contreIndications], ['Posologie (4.2)', 'pe', posologie], ['Mise en garde (4.4)', 'pc', garde]]
    .map(([nom, couleur, extraits]) => ({ nom, couleur, ...(v ? viserExtraits(extraits, pour(couleur), grille) : viserDialyse(extraits)) }));
  // Question : les seuils et les tableaux d'abord, « à diminuer selon la clairance » ensuite, et chaque phrase une seule fois.
  if (patient) for (const g of groupes) {
    g.tous = g.trouves;
    const dits = g.trouves.map((t) => t.textes && [...t.textes, ...t.suite].join(' ').replace(/[^\p{L}\d]+/gu, ' '));
    g.trouves = g.trouves.filter((t, i) => !dits[i] || dits.indexOf(dits[i]) === i).sort((a, b) => !!a.general - !!b.general);
  }
  const vises = new Map(groupes.flatMap((g) => (g.tous ?? g.trouves).map((t) => [t.unite, t])));
  const nonLus = groupes.reduce((n, g) => n + g.nonLus, 0);
  const contenu = groupes.filter((g) => g.trouves.length).flatMap((g) => [
    // « L'association à l'aliskiren est contre-indiquée… » ne contre-indique pas le médicament lui-même.
    ...g.trouves.slice(0, MAX_VISES).map((t) => el('div', { className: 'vise-passage' },
      el('span', { className: `pastille ${g.couleur}` }, g.couleur === 'ci' && /associ|concomitan|coadministr|co-administr/i.test(t.unite.texte) ? 'Contre-indication d\'une association (4.3)' : g.nom),
      ...citationVisee(t).filter(Boolean))),
    g.trouves.length > MAX_VISES ? el('p', { className: 'sous' }, `${g.trouves.length - MAX_VISES} autres passages surlignés plus bas (${g.nom}).`) : null]);
  return { vises, complet: contenu.length > 0 && !nonLus, bloc: el('section', { className: 'encadre' },
    el('h4', {}, !patient ? `Pour une clairance de ${enMl(v.clcr)} (DFG ${v.dfg})` : v ? `RCP, clairance ou DFG : ${enPlage(v.clcr)}` : 'En dialyse'), ...contenu.filter(Boolean),
    contenu.length ? null : el('p', {}, v ? 'Aucun seuil reconnu pour cette valeur dans ce RCP.' : 'La dialyse n\'est pas citée dans les passages repérés de ce RCP.', ' Cela ne veut pas dire qu\'aucune adaptation n\'est nécessaire : lisez les passages ci-dessous.'),
    nonLus ? el('p', { className: 'gras' }, nonLus > 1 ? `${nonLus} tableaux n'ont pas pu être interprétés : à lire ci-dessous.` : 'Un tableau n\'a pas pu être interprété : à lire ci-dessous.') : null) };
}

const rcpEntier = (...contenu) => el('details', {}, el('summary', {}, el('strong', {}, 'Texte du RCP')), ...contenu.flat());

function conclusion(titre, r, lue) {
  const vide = lue ? 'Pas de conclusion repérée : lire le RCP' : 'Rubrique 4.6 non lue sur ce site : lire le RCP';
  return [el('h4', {}, titre, ' ', el('span', { className: `pastille ${r?.couleur ?? ''}` }, r?.libelle ?? vide)),
    ...(r?.citations ?? []).map((c) => el('blockquote', {}, el('p', {}, c.contexte ? el('strong', {}, `${c.contexte.replace(/\s*:$/, '')} : `) : null, c.texte, el('span', { className: 'sous' }, ` (${c.source})`)))),
    r?.reste ? el('p', { className: 'sous' }, `${r.reste} autre${r.reste > 1 ? 's' : ''} conclusion${r.reste > 1 ? 's' : ''} dans le texte du RCP.`) : null];
}

function resumeGrossesse(rubriques, allaitementDabord) {
  const r = resumerGrossesse(rubriques);
  const grossesse = conclusion('Grossesse', r.grossesse, r.lue);
  const allaitement = conclusion('Allaitement', r.allaitement, r.lue);
  return el('section', { className: 'encadre' }, ...[...(allaitementDabord ? [allaitement, grossesse] : [grossesse, allaitement]).flat(),
    ...(r.contraception.length ? [el('h4', {}, 'Contraception'), ...r.contraception.map((c) => el('blockquote', {}, el('p', {}, c.texte, el('span', { className: 'sous' }, ` (${c.source})`))))] : [])].filter(Boolean));
}

/** Réponse à une question : ce que le RCP dit d'abord, les rubriques muettes ensuite, en une ligne. */
function reponse({ contreIndications, posologie, precautions: garde }, vises) {
  const rubriques = [['Contre-indications (4.3)', contreIndications], ['Posologie (4.2)', posologie]];
  const dites = rubriques.filter(([, e]) => e?.length);
  const muettes = [...rubriques, ['Mises en garde (4.4)', garde]].filter(([, e]) => !e?.length);
  const noms = (liste) => liste.map(([nom]) => nom).join(', ');
  const nonLues = muettes.filter(([, e]) => !e);
  const vides = muettes.filter(([, e]) => e);
  return [...dites.flatMap(([nom, e]) => rubrique(nom, e, '', vises)),
    ...(garde?.length ? precautions(garde, vises, !dites.length) : []),
    vides.length ? el('p', { className: 'non-trouve' }, `Aucun passage sur ce sujet repéré dans : ${noms(vides)}. Cela ne veut pas dire qu'il n'y a aucune précaution à prendre.`) : null,
    nonLues.length ? el('p', { className: 'non-lu' }, `Non lu sur ce site, à vérifier dans le RCP : ${noms(nonLues)}.`) : null].filter(Boolean);
}
const sujetSimple = (id, nom) => ({ nom, vue: (rubriques) => reponse(lireSujet(rubriques, id)) });

const SUJETS = {
  foie: sujetSimple('foie', 'insuffisance hépatique'),
  age: sujetSimple('age', 'sujet âgé'),
  enfant: sujetSimple('enfant', 'pédiatrie'),
  rein: {
    nom: 'fonction rénale',
    vue(rubriques, patient) {
      const r = lireRein(rubriques);
      const { bloc, vises, complet } = encadreRein(r, patient);
      // L'encadré répond : le reste des passages est replié, sauf si un tableau n'a pas été compris ou si rien n'a été trouvé.
      if (patient) return [bloc, el('details', { open: !complet }, el('summary', {}, el('strong', {}, 'Tous les passages du RCP sur la fonction rénale')), ...reponse(r, vises))];
      return [bloc, ...rubrique('Contre-indications (4.3)', r.contreIndications, RIEN, vises),
        ...rubrique('Posologie (4.2)', r.posologie, `${RIEN} Cela ne veut pas dire qu'aucune adaptation n'est nécessaire.`, vises),
        ...precautions(r.precautions, vises)];
    },
  },
  grossesse: {
    nom: 'grossesse',
    vue(rubriques, patient) {
      const r = lireGrossesse(rubriques);
      return [resumeGrossesse(rubriques, patient?.allaitement), rcpEntier(
        rubrique('Contre-indications (4.3)', r.contreIndications, `${RIEN} Cela ne veut pas dire que le médicament est autorisé : lire la rubrique 4.6.`),
        rubrique('Fertilité, grossesse et allaitement (4.6), texte entier', r.grossesse, RIEN)),
      ...precautions(r.precautions)];
    },
    liens: (item) => [liensCrat(item), ...syntheseCri(item)],
  },
};

/** Synthèse des fiches du CRI, écrite par nous : date toujours visible, recommandations plus récentes signalées. */
function syntheseCri(item) {
  const externe = (href, texte) => el('a', { href, target: '_blank', rel: 'noopener' }, texte);
  return fichesCri(item).map((f) => el('section', { className: 'encadre cri' },
    el('h4', {}, `Avis du CRI : ${f.classe} (${f.date})`),
    el('dl', {}, ...f.points.flatMap(([titre, texte]) => [el('dt', {}, titre), el('dd', {}, texte)])),
    f.depuis ? el('p', {}, el('strong', {}, 'Depuis cette fiche : '), 'selon l\'', externe(EULAR, 'EULAR (2025)'), `, ${f.depuis}`) : null,
    el('p', { className: 'sous' }, 'Synthèse rédigée pour ce site, pour un usage en rhumatologie ; elle n\'engage pas le CRI. ', externe(f.url, 'Lire la fiche du CRI (PDF)'))));
}

/** Le CRAT n'est ni copié ni lu : lien direct vers les fiches connues, sinon vers sa propre recherche. */
function liensCrat(item) {
  const noms = [...new Set(item.substances.map(([nom]) => sansSel(nom)).filter(Boolean))].slice(0, 6);
  if (!noms.length || item.substances.some(([nom]) => /hom[ée]opath/i.test(nom))) return null;
  const lien = (href, texte) => [el('a', { href, target: '_blank', rel: 'noopener' }, texte), ' '];
  return el('p', { className: 'crat' }, ...noms.flatMap((nom) => {
    const connues = FICHES_CRAT[cle(nom)] ?? [];
    const fiches = Array.isArray(connues) ? connues.map((n, i) => [n, connues.length > 1 ? ` (page ${i + 1})` : '']) : Object.entries(connues).map(([sujet, n]) => [n, ` (${sujet})`]);
    return [...fiches.flatMap(([n, precision]) => lien(`https://www.lecrat.fr/${n}/`, `Fiche CRAT : ${nom}${precision}`)),
      ...lien(`https://www.lecrat.fr/?s=${encodeURIComponent(nom)}`, fiches.length ? 'Recherche CRAT' : `Chercher « ${nom} » sur le site du CRAT`)];
  }));
}

const partie = ({ nom, rubriques }, sujet, montrerNom, patient) => el('div', {},
  montrerNom && nom ? el('p', { className: 'gras' }, `RCP de : ${nom}`) : null, ...sujet.vue(rubriques, patient));

/** Ce que dit le RCP sur un sujet. officiel(cis, texte) crée le lien vers la fiche officielle ; patient : voir encadreRein. */
export function zonePassages(item, officiel, cleSujet, patient) {
  const sujet = SUJETS[cleSujet];
  const zone = el('div', {}, el('p', {}, 'Lecture du RCP…'));
  if (!lus.has(item.cis)) lus.set(item.cis, lireSpecialite(item));
  lus.get(item.cis).then(({ recupere, ema, parties, autres }) => {
    const lien = ema ? el('a', { href: ema, target: '_blank', rel: 'noopener' }, 'RCP européen (PDF de l\'EMA)') : officiel(item.cis, 'RCP officiel');
    if (!parties.length) {
      zone.replaceChildren(el('p', { className: 'non-lu' }, el('strong', {}, `RCP non lu : ${sujet.nom} non vérifiée. `), lien));
      return;
    }
    zone.replaceChildren(...parties.map((p) => partie(p, sujet, parties.length + autres.length > 1, patient)),
      autres.length ? el('details', {}, el('summary', {}, el('strong', {}, 'Autres dosages ou formes du même PDF')), ...autres.map((p) => partie(p, sujet, true, patient))) : '',
      el('p', { className: 'note' }, 'Source : ', lien, `, récupéré le ${new Date(recupere).toLocaleDateString('fr-FR')}. Passages repérés automatiquement et cités tels quels. Il manque parfois un signe (< ou ≥) dans le texte officiel lui-même : vérifiez tout seuil incohérent.`));
  }).catch((err) => {
    console.error(err);
    lus.delete(item.cis);
    zone.replaceChildren(el('p', { className: 'non-lu' }, el('strong', {}, `RCP non chargé : ${sujet.nom} non vérifiée. `), officiel(item.cis, 'Le lire sur le site officiel')));
  });
  return [...(sujet.liens?.(item) ?? []), zone].filter(Boolean);
}

/** Carte d'un médicament de l'ordonnance pour un sujet, « rein » ou « grossesse ». */
export const fichePassages = (item, officiel, cleSujet) => el('article', { className: 'interaction passages' },
  el('h3', {}, item.nom), ...zonePassages(item, officiel, cleSujet));

/** Calcule la clairance à chaque saisie ; apresChangement() réaffiche les cartes quand sa valeur change. */
export function brancherClairance(form, sortie, apresChangement) {
  const nombre = (nom) => Number(form.elements[nom].value.trim().replace(',', '.') || NaN);
  const retenir = (nouvelles) => {
    if (nouvelles?.clcr === valeurs?.clcr && nouvelles?.dfg === valeurs?.dfg) return;
    valeurs = nouvelles;
    apresChangement();
  };
  const calculer = () => {
    const { sexe, unite: u } = form.elements;
    const complet = sexe.value && ['age', 'poids', 'creatinine'].every((n) => form.elements[n].value.trim());
    if (!complet) { sortie.textContent = ''; retenir(null); return; }
    const patient = { age: nombre('age'), poids: nombre('poids'), creatinine: nombre('creatinine') * Number(u.value), femme: sexe.value === 'f' };
    const [clcr, dfg] = [cockcroft(patient), ckdEpi(patient)];
    if (clcr == null || dfg == null) {
      sortie.textContent = 'Vérifiez les valeurs et l\'unité : l\'une d\'elles est hors des limites prévues (adulte de 18 à 120 ans).';
      retenir(null);
      return;
    }
    // Arrondi vers le bas : 29,6 doit rester sous un seuil de 30.
    const v = { clcr: Math.floor(clcr), dfg: Math.floor(dfg) };
    sortie.replaceChildren(el('strong', {}, `Clairance (Cockcroft) : ${enMl(v.clcr)}`), el('br'), el('span', { className: 'dfg' }, `DFG estimé (CKD-EPI 2009) : ${v.dfg} mL/min/1,73 m²`));
    retenir(v);
  };
  form.addEventListener('input', calculer);
  form.addEventListener('submit', (e) => e.preventDefault());
}
