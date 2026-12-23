// Complément étranger : interactions de la base danoise, seulement là où les sources françaises se taisent.
// Sans accès à la page (testé dans test/).
import { cle, reconnaitre, sansSel } from './interactions.js';

// Du plus strict au moins strict. Ce sont les mots de la base danoise, pas les niveaux français.
export const AVIS = {
  eviter: 'À éviter',
  dose: 'Possible en ajustant la dose',
  decaler: 'Possible en décalant les prises',
  precautions: 'Possible avec des précautions',
};
export const PREUVES = {
  forte: 'interaction bien documentée',
  bonne: 'interaction documentée',
  limitee: 'documentation limitée',
  faible: 'interaction peu documentée',
};

// La base danoise a un seul nom là où le thésaurus en a plusieurs.
const EQUIVALENTS = {
  'oxyde d aluminium': 'aluminium', 'phosphate d aluminium': 'aluminium',
  'heparine sodique': 'heparine', 'heparine calcique': 'heparine',
  'mycophenolate mofetil': 'acide mycophenolique', 'mycophenolate sodique': 'acide mycophenolique',
  'peg interferon alfa 2a': 'peginterferon alfa 2a',
};

const signe = (a, b) => [a, b].sort().join('|');

export function preparerDanemark(donnees) {
  const parPaire = new Map();
  for (const i of donnees.interactions) for (const [a, b] of i.paires) parPaire.set(signe(a, b), { ...i, a, b });
  return parPaire;
}

function noms(ref, item) {
  const trouves = new Set();
  for (const [nom] of item.substances) {
    if (/homeopathi|homepathi/.test(cle(nom))) continue;
    for (const k of [...reconnaitre(ref, nom).map((s) => s.cle), sansSel(nom)]) if (k) trouves.add(EQUIVALENTS[k] ?? k);
  }
  return [...trouves];
}

/** Paires signalées par la base danoise, hors celles dont `connue(x, y)` dit qu'une source française parle déjà. */
export function complementDanois(ref, danemark, items, connue) {
  const cherches = items.map((i) => noms(ref, i));
  const rang = Object.keys(AVIS);
  const trouvees = [];
  items.forEach((x, n) => items.slice(n + 1).forEach((y, m) => {
    if (connue(x, y)) return;
    const vues = new Set();
    for (const a of cherches[n]) {
      for (const b of cherches[n + 1 + m]) {
        const i = a !== b && danemark.get(signe(a, b));
        if (i && !vues.has(i.effet)) {
          vues.add(i.effet);
          trouvees.push({ ...i, x, y });
        }
      }
    }
  }));
  return trouvees.sort((i, j) => rang.indexOf(i.avis) - rang.indexOf(j.avis));
}
