// Onglets « Fonction rénale » et « Grossesse et allaitement » : ce que dit le RCP de chaque médicament, et calcul de la clairance.
import { charger, chargerEma, convertir, traduire } from './rcp.js';
import { FICHES_CRAT } from './crat.js';
import { cle } from './interactions.js';
import { sansSel } from './interactions-rcp.js';
import { ckdEpi, cockcroft, viserExtraits } from './clairance.js';
import { resumerGrossesse } from './resume-grossesse.js';
import { choisirParties, estTitre, lireGrossesse, lireRein, rubriquesRcp, unitesHtml, unitesTexte } from './rein.js';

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

const precautions = (liste, vises) => (liste?.length
  ? [el('details', {}, el('summary', {}, el('strong', {}, 'Mises en garde (4.4)')), ...liste.map((e) => extrait(e, vises)))]
  : rubrique('Mises en garde (4.4)', liste, RIEN));

let valeurs = null; // { clcr, dfg } arrondis à l'unité inférieure, ou null tant que le formulaire est incomplet
const enMl = (n) => `${n} mL/min`;

function ligneVisee({ section, cellules, incertain }) {
  return el('div', { className: 'ligne-visee' }, section ? el('p', { className: 'sous' }, section) : null,
    el('dl', {}, ...cellules.flatMap((c) => [el('dt', {}, c.titre || 'Tableau'), el('dd', {}, c.texte)])),
    incertain ? el('p', { className: 'gras' }, 'Plusieurs tranches partagent la même case : lisez la bonne ligne dans le tableau ci-dessous.') : null);
}

function citationVisee(t) {
  if (t.lignes) return t.lignes.map(ligneVisee);
  if (t.brut) {
    const lignes = t.unite.brut.split('\n');
    return [el('pre', { tabIndex: 0 }, t.brut.map((i) => lignes[i]).join('\n')), el('p', { className: 'sous' }, 'Une ligne de ce tableau : lisez-le en entier ci-dessous, avec le nom de ses colonnes.')];
  }
  return [el('blockquote', {}, el('p', {}, t.textes.join(' ')), ...t.suite.map((x) => el('p', { className: 'puce' }, x))),
    t.usuel ? el('p', { className: 'sous' }, 'Le RCP ne chiffre pas ce stade ici. Repères usuels : modérée de 30 à 59, sévère sous 30, terminale sous 15 mL/min.') : null];
}

const MAX_VISES = 6;

/** Encadré du haut : ce que le RCP dit pour la clairance calculée. Renvoie aussi les unités à surligner. */
function encadreRein({ contreIndications, posologie, precautions: garde }) {
  if (!valeurs) return { bloc: el('p', { className: 'invite' }, 'Remplissez le formulaire ci-dessus : les passages qui concernent la clairance du patient s\'afficheront ici en premier.'), vises: null };
  const groupes = [['Contre-indication (4.3)', 'ci', contreIndications], ['Posologie (4.2)', 'pe', posologie], ['Mise en garde (4.4)', 'pc', garde]]
    .map(([nom, couleur, extraits]) => ({ nom, couleur, ...viserExtraits(extraits, valeurs, grille) }));
  const vises = new Map(groupes.flatMap((g) => g.trouves.map((t) => [t.unite, t])));
  const nonLus = groupes.reduce((n, g) => n + g.nonLus, 0);
  const contenu = groupes.filter((g) => g.trouves.length).flatMap((g) => [
    // « L'association à l'aliskiren est contre-indiquée… » ne contre-indique pas le médicament lui-même.
    ...g.trouves.slice(0, MAX_VISES).map((t) => el('div', { className: 'vise-passage' },
      el('span', { className: `pastille ${g.couleur}` }, g.couleur === 'ci' && /associ|concomitan|coadministr|co-administr/i.test(t.unite.texte) ? 'Contre-indication d\'une association (4.3)' : g.nom),
      ...citationVisee(t).filter(Boolean))),
    g.trouves.length > MAX_VISES ? el('p', { className: 'sous' }, `${g.trouves.length - MAX_VISES} autres passages surlignés plus bas (${g.nom}).`) : null]);
  return { vises, bloc: el('section', { className: 'encadre' },
    el('h4', {}, `Pour une clairance de ${enMl(valeurs.clcr)} (DFG ${valeurs.dfg})`), ...contenu.filter(Boolean),
    contenu.length ? null : el('p', {}, 'Aucun seuil reconnu pour cette valeur dans ce RCP. Cela ne veut pas dire qu\'aucune adaptation n\'est nécessaire : lisez les passages ci-dessous.'),
    nonLus ? el('p', { className: 'gras' }, nonLus > 1 ? `${nonLus} tableaux n'ont pas pu être interprétés : à lire ci-dessous.` : 'Un tableau n\'a pas pu être interprété : à lire ci-dessous.') : null) };
}

const rcpEntier = (...contenu) => el('details', {}, el('summary', {}, el('strong', {}, 'Texte du RCP')), ...contenu.flat());

function conclusion(titre, r, lue) {
  const vide = lue ? 'Pas de conclusion repérée : lire le RCP' : 'Rubrique 4.6 non lue sur ce site : lire le RCP';
  return [el('h4', {}, titre, ' ', el('span', { className: `pastille ${r?.couleur ?? ''}` }, r?.libelle ?? vide)),
    ...(r?.citations ?? []).map((c) => el('blockquote', {}, el('p', {}, c.contexte ? el('strong', {}, `${c.contexte.replace(/\s*:$/, '')} : `) : null, c.texte, el('span', { className: 'sous' }, ` (${c.source})`)))),
    r?.reste ? el('p', { className: 'sous' }, `${r.reste} autre${r.reste > 1 ? 's' : ''} conclusion${r.reste > 1 ? 's' : ''} dans le texte du RCP.`) : null];
}

function resumeGrossesse(rubriques) {
  const r = resumerGrossesse(rubriques);
  return el('section', { className: 'encadre' }, ...[...conclusion('Grossesse', r.grossesse, r.lue), ...conclusion('Allaitement', r.allaitement, r.lue),
    ...(r.contraception.length ? [el('h4', {}, 'Contraception'), ...r.contraception.map((c) => el('blockquote', {}, el('p', {}, c.texte, el('span', { className: 'sous' }, ` (${c.source})`))))] : [])].filter(Boolean));
}

const SUJETS = {
  rein: {
    nom: 'fonction rénale',
    vue(rubriques) {
      const r = lireRein(rubriques);
      const { bloc, vises } = encadreRein(r);
      return [bloc, ...rubrique('Contre-indications (4.3)', r.contreIndications, RIEN, vises),
        ...rubrique('Posologie (4.2)', r.posologie, `${RIEN} Cela ne veut pas dire qu'aucune adaptation n'est nécessaire.`, vises),
        ...precautions(r.precautions, vises)];
    },
  },
  grossesse: {
    nom: 'grossesse',
    vue(rubriques) {
      const r = lireGrossesse(rubriques);
      return [resumeGrossesse(rubriques), rcpEntier(
        rubrique('Contre-indications (4.3)', r.contreIndications, `${RIEN} Cela ne veut pas dire que le médicament est autorisé : lire la rubrique 4.6.`),
        rubrique('Fertilité, grossesse et allaitement (4.6), texte entier', r.grossesse, RIEN)),
      ...precautions(r.precautions)];
    },
    liens: liensCrat,
  },
};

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

const partie = ({ nom, rubriques }, sujet, montrerNom) => el('div', {},
  montrerNom && nom ? el('p', { className: 'gras' }, `RCP de : ${nom}`) : null, ...sujet.vue(rubriques));

/** Carte d'un médicament pour un sujet, « rein » ou « grossesse ». officiel(cis, texte) crée le lien vers la fiche officielle. */
export function fichePassages(item, officiel, cleSujet) {
  const sujet = SUJETS[cleSujet];
  const zone = el('div', {}, el('p', {}, 'Lecture du RCP…'));
  if (!lus.has(item.cis)) lus.set(item.cis, lireSpecialite(item));
  lus.get(item.cis).then(({ recupere, ema, parties, autres }) => {
    const lien = ema ? el('a', { href: ema, target: '_blank', rel: 'noopener' }, 'RCP européen (PDF de l\'EMA)') : officiel(item.cis, 'RCP officiel');
    if (!parties.length) {
      zone.replaceChildren(el('p', { className: 'non-lu' }, el('strong', {}, `RCP non lu : ${sujet.nom} non vérifiée. `), lien));
      return;
    }
    zone.replaceChildren(...parties.map((p) => partie(p, sujet, parties.length + autres.length > 1)),
      autres.length ? el('details', {}, el('summary', {}, el('strong', {}, 'Autres dosages ou formes du même PDF')), ...autres.map((p) => partie(p, sujet, true))) : '',
      el('p', { className: 'note' }, 'Source : ', lien, `, récupéré le ${new Date(recupere).toLocaleDateString('fr-FR')}. Passages repérés automatiquement et cités tels quels. Il manque parfois un signe (< ou ≥) dans le texte officiel lui-même : vérifiez tout seuil incohérent.`));
  }).catch((err) => {
    console.error(err);
    lus.delete(item.cis);
    zone.replaceChildren(el('p', { className: 'non-lu' }, el('strong', {}, `RCP non chargé : ${sujet.nom} non vérifiée. `), officiel(item.cis, 'Le lire sur le site officiel')));
  });
  return el('article', { className: 'interaction passages' }, el('h3', {}, item.nom), sujet.liens?.(item), zone);
}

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
