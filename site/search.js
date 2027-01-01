// Logique de recherche, sans accès à la page (testée dans test/).

export const STATUTS = {
  1: { court: 'Rupture', long: 'Rupture de stock', classe: 'rupture' },
  2: { court: 'Tension', long: "Tension d'approvisionnement", classe: 'tension' },
  3: { court: 'Arrêt', long: 'Arrêt de commercialisation', classe: 'arret' },
  4: { court: 'Remise à disposition', long: 'Remise à disposition', classe: 'remise' },
};

export const normalize = (s) =>
  s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/œ/g, 'oe').replace(/(\d),(\d)/g, '$1.$2');

export const estCommercialise = (m) => /^commercialis/i.test(m.etat);

export function buildIndex({ medicaments, disponibilites }) {
  const parCis = new Map();
  const parGroupe = new Map();
  for (const m of medicaments) {
    const item = { ...m, dispos: [] };
    item.nomNorm = normalize(m.nom);
    item.subNorm = normalize(m.substances.map(([nom]) => nom).join(' '));
    item.codes = [m.cis, ...m.presentations.flatMap((p) => [p.cip13, p.cip7])].filter(Boolean);
    parCis.set(m.cis, item);
    for (const g of m.groupes) {
      if (!parGroupe.has(g)) parGroupe.set(g, []);
      parGroupe.get(g).push(item);
    }
  }
  for (const d of disponibilites) {
    // Une spécialité signalée par l'ANSM mais absente de l'API doit rester visible.
    // Son nom est alors tiré de l'adresse de la fiche ANSM.
    if (!parCis.has(d.cis)) {
      const nom = d.lien.split('/').at(-1).replace(/-/g, ' ').trim().toUpperCase() || `Spécialité CIS ${d.cis}`;
      parCis.set(d.cis, {
        cis: d.cis, nom, forme: '', voies: [], amm: '', etat: '',
        titulaire: '', surveillance: false, substances: [], conditions: [], groupes: [], presentations: [],
        nomNorm: normalize(nom), subNorm: '', codes: [d.cis, d.cip13].filter(Boolean), dispos: [], inconnu: true,
      });
    }
    parCis.get(d.cis).dispos.push(d);
  }
  return { items: [...parCis.values()], parCis, parGroupe };
}

function score(item, query, tokens) {
  if (!tokens.length) return 1;
  const code = query.replace(/\s/g, '');
  if (/^\d{7,13}$/.test(code)) return item.codes.some((c) => c.startsWith(code)) ? 10 : 0;
  const hay = `${item.nomNorm} ${item.subNorm}`;
  if (!tokens.every((t) => hay.includes(t))) return 0;
  if (item.nomNorm.startsWith(query)) return 5;
  if (item.nomNorm.startsWith(tokens[0])) return 4;
  if (item.subNorm.startsWith(tokens[0])) return 3;
  if (hay.includes(` ${tokens[0]}`)) return 2;
  return 1;
}

export function search(items, text) {
  const query = normalize(text).trim();
  const tokens = query.split(/\s+/).filter(Boolean);
  return items
    .map((item) => ({ item, s: score(item, query, tokens) }))
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s || a.item.nom.localeCompare(b.item.nom, 'fr', { numeric: true }))
    .map((r) => r.item);
}

const textes = new WeakMap(); // recalculé à chaque frappe sur 15 000 spécialités, sinon
const texteDe = (item) => {
  if (!textes.has(item)) textes.set(item, ` ${item.nomNorm} ${item.subNorm} `.replace(/[^a-z0-9.]+/g, ' '));
  return textes.get(item);
};
const motsDe = (text) => normalize(text).split(/[^a-z0-9.]+/).filter(Boolean);

/** Vrai si chaque mot cherché commence un mot du nom ou des substances, ou si la recherche est un code. */
export const parMotEntier = (item, text) => /^[\d\s]+$/.test(text) || motsDe(text).every((m) => texteDe(item).includes(` ${m}`));

/** Vrai si le mot, déjà normalisé, figure en entier dans le nom ou les substances. */
export const aLeMot = (item, mot) => texteDe(item).includes(` ${mot} `);

/** Vrai si un des médicaments trouvés porte un nom, ou une substance, qui commence par le premier mot cherché (« amoxicilline 1 g »). */
export function debutDeNom(items, text) {
  const debut = motsDe(text)[0] ?? '';
  return items.some((i) => [i.nomNorm, ...i.substances.map(([nom]) => normalize(nom))].some((n) => n.replace(/[^a-z0-9.]+/g, ' ').startsWith(debut)));
}

export const avecStatut = (items, statut) => items.filter((i) => i.dispos.some((d) => d.statut === statut));

/** Autres spécialités commercialisées des mêmes groupes génériques. */
export function equivalents(index, item) {
  const out = new Set(item.groupes.flatMap((g) => index.parGroupe.get(g) ?? []));
  out.delete(item);
  return [...out].filter(estCommercialise).sort((a, b) => a.nom.localeCompare(b.nom, 'fr', { numeric: true }));
}
