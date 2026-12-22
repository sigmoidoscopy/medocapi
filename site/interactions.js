// Interactions entre les médicaments d'une ordonnance, d'après le thésaurus de l'ANSM.
// Sans accès à la page (testé dans test/).
import { normalize } from './search.js';

// Du plus grave au moins grave ; les codes sont ceux du thésaurus.
export const NIVEAUX = {
  CI: { long: 'Contre-indication', classe: 'ci' },
  AD: { long: 'Association déconseillée', classe: 'ad' },
  PE: { long: "Précaution d'emploi", classe: 'pe' },
  PC: { long: 'À prendre en compte', classe: 'pc' },
};
const RANG = Object.keys(NIVEAUX);

export const cle = (s) => normalize(s).replace(/[^a-z0-9]+/g, ' ').trim();
const contient = (long, court) => ` ${long} `.includes(` ${court} `);

/** Thésaurus : { substances: { NOM: [classes] }, interactions: [{ a, b, niveaux, risque, conduite }] } */
export function preparer(thesaurus) {
  const parEntite = new Map();
  for (const i of thesaurus.interactions) {
    for (const [de, vers] of [[i.a, i.b], [i.b, i.a]]) {
      if (!parEntite.has(cle(de))) parEntite.set(cle(de), new Map());
      const cibles = parEntite.get(cle(de));
      if (!cibles.has(cle(vers))) cibles.set(cle(vers), new Set());
      cibles.get(cle(vers)).add(i);
    }
  }
  const substances = Object.entries(thesaurus.substances)
    .map(([nom, classes]) => ({ nom, cle: cle(nom), classes: classes.map(cle) }));
  return { substances, parEntite, cache: new Map() };
}

/** Substances du thésaurus reconnues dans un nom de la BDPM, sel compris (« CHLORHYDRATE DE X »). */
export function reconnaitre(ref, nom) {
  const k = cle(nom);
  if (!ref.cache.has(k)) {
    // L'homéopathie porte le nom de la souche, sans l'effet de la substance.
    const vus = /homeopathique/.test(k) ? [] : ref.substances.filter((s) => contient(k, s.cle));
    ref.cache.set(k, vus.filter((s) => !vus.some((t) => t !== s && t.cle !== s.cle && contient(t.cle, s.cle))));
  }
  return ref.cache.get(k);
}

/** Ce que le thésaurus connaît d'un médicament, et ce qu'il n'en connaît pas. */
export function analyser(ref, item) {
  const connues = new Map();
  const absentes = [];
  for (const [nom] of item.substances) {
    const vues = reconnaitre(ref, nom);
    if (!vues.length) absentes.push(nom);
    for (const s of vues) connues.set(s.cle, s);
  }
  return { item, connues: [...connues.values()], absentes };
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

/** Toutes les paires de l'ordonnance, les plus graves d'abord. */
export function verifier(ref, items) {
  const analyses = items.map((i) => analyser(ref, i));
  const interactions = [];
  const doublons = [];
  analyses.forEach((x, n) => {
    for (const y of analyses.slice(n + 1)) {
      const trouvees = new Set();
      for (const s1 of x.connues) {
        for (const s2 of y.connues) {
          if (s1.cle === s2.cle) doublons.push({ x: x.item, y: y.item, substance: s1.nom });
          else for (const i of entre(ref, s1, s2)) trouvees.add(i);
        }
      }
      for (const i of trouvees) interactions.push({ x: x.item, y: y.item, ...i });
    }
  });
  interactions.sort((a, b) => pire(a) - pire(b));
  return {
    interactions,
    doublons,
    nonVerifies: analyses.filter((a) => a.absentes.length || !a.item.substances.length)
      .map(({ item, connues, absentes }) => ({ item, absentes, partiel: connues.length > 0 })),
  };
}
