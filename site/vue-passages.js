// Onglets « Fonction rénale » et « Grossesse » : ce que dit le RCP de chaque médicament, et calcul de la clairance.
import { charger, chargerEma, convertir, traduire } from './rcp.js';
import { sansSel } from './interactions-rcp.js';
import { choisirParties, cockcroft, estTitre, lireGrossesse, lireRein, rubriquesRcp, unitesHtml, unitesTexte } from './rein.js';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== ''));
  return node;
}

const avertissement = (texte) => el('div', { className: 'avis avertissement' },
  el('strong', {}, 'Données partielles, logiciel non certifié'),
  el('p', {}, `${texte} La décision revient au professionnel de santé.`));

export const avertissementRein = () => avertissement('Cet outil cite les RCP et ne calcule aucune dose. Des passages peuvent manquer : '
  + 'l\'absence de passage ne veut pas dire qu\'aucune adaptation n\'est nécessaire.');

export const avertissementGrossesse = () => avertissement('Cet outil cite les RCP. Leur avis peut différer de celui du CRAT, qui s\'appuie sur sa propre analyse '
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

function unite(u) {
  if (u.node) {
    const copie = u.node.cloneNode(true);
    return /^H\d$/.test(copie.tagName ?? '') || copie.nodeType !== 1 ? el('p', { className: copie.nodeType === 1 ? 'gras' : '' }, u.texte) : copie.tagName === 'LI' ? el('p', { className: 'puce' }, '• ', ...copie.childNodes) : copie;
  }
  if (u.brut) {
    const pre = el('pre', { tabIndex: 0 }, u.brut);
    pre.setAttribute('role', 'region');
    pre.setAttribute('aria-label', 'Tableau du RCP');
    return pre;
  }
  return el('p', { className: estTitre(u) ? 'gras' : '' }, u.texte);
}

const extrait = (e) => el('div', { className: 'passage' },
  e.contexte ? el('p', { className: 'sous' }, `Sous « ${e.contexte} »`) : null,
  ...e.unites.map(unite),
  e.coupe ? el('p', { className: 'gras' }, 'Passage coupé ici : lire la suite dans le RCP.') : null);

function rubrique(titre, extraits, vide) {
  if (extraits?.length) return [el('h4', {}, titre), ...extraits.map(extrait)];
  return [el('h4', {}, titre), el('p', { className: 'non-trouve' }, extraits ? vide : 'Rubrique non lue sur ce site : à vérifier dans le RCP.')];
}

const RIEN = 'Aucun passage sur ce sujet repéré dans cette rubrique.';

const precautions = (liste) => (liste?.length
  ? [el('details', {}, el('summary', {}, el('strong', {}, 'Mises en garde (4.4)')), ...liste.map(extrait))]
  : rubrique('Mises en garde (4.4)', liste, RIEN));

const SUJETS = {
  rein: {
    nom: 'fonction rénale',
    vue(rubriques) {
      const r = lireRein(rubriques);
      return [...rubrique('Contre-indications (4.3)', r.contreIndications, RIEN),
        ...rubrique('Posologie (4.2)', r.posologie, `${RIEN} Cela ne veut pas dire qu'aucune adaptation n'est nécessaire.`),
        ...precautions(r.precautions)];
    },
  },
  grossesse: {
    nom: 'grossesse',
    vue(rubriques) {
      const r = lireGrossesse(rubriques);
      return [...rubrique('Contre-indications (4.3)', r.contreIndications, `${RIEN} Cela ne veut pas dire que le médicament est autorisé : lire la rubrique 4.6.`),
        ...rubrique('Fertilité, grossesse et allaitement (4.6), texte entier', r.grossesse, RIEN),
        ...precautions(r.precautions)];
    },
    liens: liensCrat,
  },
};

/** Le CRAT n'est ni copié ni lu : le lien ouvre sa propre recherche, sur le nom de chaque substance. */
function liensCrat(item) {
  const noms = [...new Set(item.substances.map(([nom]) => sansSel(nom)).filter(Boolean))].slice(0, 6);
  if (!noms.length || item.substances.some(([nom]) => /hom[ée]opath/i.test(nom))) return null;
  return el('p', { className: 'crat' }, ...noms.flatMap((nom) => [el('a', {
    href: `https://www.lecrat.fr/?s=${encodeURIComponent(nom)}`, target: '_blank', rel: 'noopener',
  }, `Chercher « ${nom} » sur le site du CRAT`), ' ']));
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

export function brancherClairance(form, sortie) {
  const nombre = (nom) => Number(form.elements[nom].value.trim().replace(',', '.') || NaN);
  const calculer = () => {
    const { sexe, unite: u } = form.elements;
    const complet = sexe.value && ['age', 'poids', 'creatinine'].every((n) => form.elements[n].value.trim());
    if (!complet) { sortie.textContent = ''; return; }
    const cl = cockcroft({ age: nombre('age'), poids: nombre('poids'), creatinine: nombre('creatinine') * Number(u.value), femme: sexe.value === 'f' });
    sortie.replaceChildren(cl == null ? 'Vérifiez les valeurs et l\'unité : l\'une d\'elles est hors des limites prévues (adulte de 18 à 120 ans).'
      : el('strong', {}, `Clairance estimée : ${cl.toLocaleString('fr-FR', { maximumFractionDigits: 0 })} mL/min`));
  };
  form.addEventListener('input', calculer);
  form.addEventListener('submit', (e) => e.preventDefault());
}
