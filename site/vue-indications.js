// Affichage de la recherche par indication : situations préparées, puis médicaments groupés par classe.
import { chercherIndication, completerClasses, detailler, estPropose, preparerIndications, situations } from './indications.js';
import { SITUATIONS } from './situations.js';
import { STATUTS, normalize } from './search.js';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== ''));
  return node;
}
const majuscule = (s) => s[0].toUpperCase() + s.slice(1);

let ind; // undefined pendant le chargement, null s'il a échoué
let items;
let carte;

export async function chargerIndications(index, faireCarte) {
  carte = faireCarte;
  items = index.items.filter(estPropose);
  try {
    const res = await fetch('data/indications.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    ind = preparerIndications(await res.json());
    completerClasses(ind, items);
  } catch (err) {
    console.error(err);
    ind = null;
  }
}

/** Nom commercial sans dosage ni forme : « POLYDEXA, solution auriculaire » donne « POLYDEXA ». */
const marque = (item) => item.nom.split(/,| \d/)[0].trim();

function ligne({ nom, voies, items: liste, phrase, hopital }) {
  const marques = [...new Set(liste.map(marque))];
  const seule = marques.length === 1;
  // Pour un générique, le nom de la substance suffit : on ne cite que les vraies marques.
  const debut = normalize(nom).slice(0, 5);
  const propres = marques.filter((m) => !normalize(m).startsWith(debut) && !m.includes('/'));
  const sous = seule ? nom : propres.slice(0, 4).join(', ') + (propres.length > 4 ? '…' : '');
  const ruptures = liste.filter((i) => i.dispos.some((d) => d.statut === 1)).length;
  const details = el('details', {}, el('summary', {},
    el('span', { className: 'nom' }, seule ? marques[0] : majuscule(nom)),
    el('span', { className: 'badges' },
      hopital ? el('span', { className: 'badge arret' }, 'Hôpital') : null,
      ruptures ? el('span', { className: `badge ${STATUTS[1].classe}` }, liste.length === 1 ? 'Rupture' : `${ruptures} sur ${liste.length} en rupture`) : null),
    el('span', { className: 'sous' }, [sous, `voie ${voies.join(', ')}`, liste.length > 1 && `${liste.length} spécialités`].filter(Boolean).join(' · '))));
  details.addEventListener('toggle', () => {
    if (!details.open || details.children.length > 1) return;
    if (phrase) details.append(el('p', { className: 'cite' }, `RCP, rubrique 4.1 : « ${phrase} »`));
    const triees = [...liste].sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
    const cartes = triees.map(carte);
    details.append(el('ul', { className: 'specialites' }, ...cartes));
    // Une seule spécialité : sa fiche s'ouvre avec la ligne, sans second appui.
    if (cartes.length === 1) cartes[0].querySelector('details').open = true;
  });
  return el('li', {}, details);
}

const groupe = ({ titre, note, lignes }) => el('div', { className: 'groupe' }, el('h4', {}, titre), note ? el('p', { className: 'note' }, note) : null,
  lignes.length ? el('ul', {}, ...lignes.map(ligne)) : el('p', { className: 'note' }, 'Aucune spécialité trouvée dans les données du jour.'));

/** Bloc replié dont le contenu n'est construit qu'à l'ouverture. */
function repli(titre, ouvert, contenu, balise = 'h3') {
  const d = el('details', { className: 'repli' }, el('summary', {}, el(balise, {}, titre)));
  const remplir = () => { if (d.open && d.children.length === 1) d.append(...contenu()); };
  d.addEventListener('toggle', remplir);
  d.open = ouvert;
  remplir();
  return d;
}

function vueSituation(s, ouvert) {
  return repli(s.nom, ouvert, () => {
    const { groupes, reste } = detailler(ind, items, s);
    return [s.note ? el('p', {}, s.note) : '', el('div', { className: 'groupes' }, ...groupes.map(groupe)),
      reste.length ? repli('Autres médicaments dont le RCP cite cette indication, sans ordre de préférence', false,
        () => [el('div', { className: 'groupes' }, ...reste.map(groupe))], 'span') : '',
      el('p', { className: 'note' }, 'Sources : ', ...s.sources.flatMap((x, i) => [i ? ' ; ' : '',
        x.lien ? el('a', { href: x.lien, target: '_blank', rel: 'noopener' }, x.nom) : x.nom]), '.')];
  });
}

const rappel = () => el('p', { className: 'note' }, 'Aide au repérage, pas une recommandation : le tri est automatique et peut oublier ou mal classer un médicament. '
  + 'Vérifiez l\'indication, les contre-indications et la dose dans le RCP.');

/** Boutons des situations préparées, montrés quand rien n'est encore tapé. */
export function accueil(choisir) {
  if (!ind) return [];
  return [el('h2', {}, 'Ou choisissez une situation courante'), el('div', { className: 'situations' },
    ...[...SITUATIONS].sort((a, b) => a.nom.localeCompare(b.nom, 'fr')).map((s) => {
      const b = el('button', { type: 'button' }, s.nom);
      b.addEventListener('click', () => choisir(s.nom));
      return b;
    }))];
}

/** Résultats par indication, ou une liste vide. */
export function vueIndications(q) {
  if (!ind) return [];
  const { trouvees, exacte } = situations(q);
  const classes = exacte ? [] : chercherIndication(ind, items, q);
  if (!trouvees.length && !classes.length) return [];
  const vue = trouvees.map((s) => vueSituation(s, trouvees.length === 1));
  if (classes.length) {
    vue.push(repli(`Médicaments dont l'indication cite « ${q} », par classe`, !trouvees.length,
      () => [el('div', { className: 'groupes' }, ...classes.map(groupe))]));
  }
  return [...vue, rappel()];
}

export const indicationsAbsentes = () => ind === null;
