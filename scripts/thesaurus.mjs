// Lecture du thésaurus à partir de la position des mots (sortie de `pdftotext -bbox`).
import { cle } from '../site/interactions.js';

const MOT = /<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)<\/word>/g;
const ENTITES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const texte = (s) => s.replace(/&(\w+);/g, (m, e) => ENTITES[e] ?? m);

/** Une liste de mots { x, y, taille, mot } par page. */
export function lirePages(bbox) {
  return bbox.split('<page ').slice(1).map((p) => [...p.matchAll(MOT)]
    .map(([, x, y, , y2, mot]) => ({ x: +x, y: +y, taille: y2 - y, mot: texte(mot) })));
}

/** Regroupe des mots en lignes, de haut en bas. */
function lignes(mots) {
  const out = [];
  for (const m of [...mots].sort((a, b) => a.y - b.y || a.x - b.x)) {
    const l = out.at(-1);
    if (l && m.y - l.y < 3) l.mots.push(m);
    else out.push({ y: m.y, taille: m.taille, mots: [m] });
  }
  for (const l of out) {
    l.mots.sort((a, b) => a.x - b.x);
    l.x = l.mots[0].x;
    l.texte = l.mots.map((m) => m.mot).join(' ');
  }
  return out;
}

const COLONNE_CONDUITE = 312;
const COLONNE_RISQUE = 90;

/** Rubriques { nom, notes, entrees: [{ avec, risque: [lignes], conduite: [lignes] }] } */
export function lireInteractions(pages) {
  const rubriques = [];
  let cible = null; // rubrique ou entrée en cours, conservée d'une page à l'autre
  for (const mots of pages) {
    const corps = mots.filter((m) => m.y > 40 || m.taille > 10);
    const titre = (m) => m.taille > 10 && m.taille < 12;
    const partenaire = (m) => m.taille > 8.4 && m.taille <= 9.2;
    const petit = (m) => m.taille <= 8.4;
    const reperes = [
      ...lignes(corps.filter(titre)).map((l) => ({ ...l, genre: 'titre' })),
      ...lignes(corps.filter(partenaire)).map((l) => ({ ...l, genre: 'avec' })),
      ...lignes(corps.filter((m) => petit(m) && m.x < COLONNE_CONDUITE)).map((l) => ({ ...l, genre: l.x < COLONNE_RISQUE ? 'note' : 'risque' })),
      ...lignes(corps.filter((m) => petit(m) && m.x >= COLONNE_CONDUITE)).map((l) => ({ ...l, genre: 'conduite' })),
    ].sort((a, b) => a.y - b.y);
    let precedent = null;
    for (const l of reperes) {
      if (l.genre === 'titre') {
        if (precedent?.genre === 'titre' && l.y - precedent.y < 18) rubriques.at(-1).nom += ` ${l.texte}`;
        else { cible = { nom: l.texte, notes: [], entrees: [] }; rubriques.push(cible); }
      } else if (l.genre === 'avec') {
        if (/^\+/.test(l.texte)) {
          cible = { avec: l.texte.slice(1).trim(), risque: [], conduite: [] };
          rubriques.at(-1)?.entrees.push(cible);
        } else if (precedent?.genre === 'avec' && cible?.avec) cible.avec += ` ${l.texte}`;
        else continue; // numéro de page
      } else if (!cible) continue;
      else if (cible.risque) cible[l.genre === 'note' ? 'risque' : l.genre].push(l);
      else cible.notes.push(l.texte);
      precedent = l;
    }
  }
  return rubriques;
}

/** Index des substances ou des classes : [{ nom, detail }], le détail étant en retrait sous le nom. */
export function lireIndex(pages) {
  const out = [];
  for (const mots of pages.slice(1)) {
    const ls = lignes(mots);
    const marge = Math.min(...ls.map((l) => l.x));
    for (const l of ls) {
      if (/^Page \d+ sur \d+$/.test(l.texte)) continue;
      if (l.x < marge + 5) out.push({ nom: l.texte, detail: '' });
      else if (out.length) out.at(-1).detail += ` ${l.texte}`;
    }
  }
  return out.map((e) => ({ nom: e.nom, detail: e.detail.trim() }));
}

// Le niveau est la première ligne de la conduite à tenir.
const NIVEAUX = {
  'CONTRE-INDICATION': 'CI', CI: 'CI', 'Association DECONSEILLEE': 'AD', ASDEC: 'AD',
  "Précaution d'emploi": 'PE', PE: 'PE', 'A prendre en compte': 'PC', APEC: 'PC',
};

function niveaux(entree, nom) {
  return (entree.conduite[0]?.texte ?? '').split(' - ').map((n) => {
    if (!NIVEAUX[n]) throw new Error(`Niveau inconnu « ${n} » pour ${nom} + ${entree.avec}`);
    return NIVEAUX[n];
  });
}

/** Dans une entrée (acide acétylsalicylique + déférasirox), le PDF a perdu les « >= » écrits ailleurs pour les mêmes doses. */
const retablir = (s) => s.replace(/\([^\w<>(]+(?=(?:1g|500 mg) par prise)/g, '(>=').replace(/et\/ou[^\w<>]+(?=3g par jour)/g, 'et/ou >=');

/** Recolle les lignes coupées par la mise en page ; garde les listes et les paragraphes. */
function paragraphes(ls) {
  return ls.reduce((s, l, i) => {
    if (!i) return l.texte;
    const rupture = /^- /.test(l.texte) || l.y - ls[i - 1].y > 11 || /:$/.test(ls[i - 1].texte);
    return s + (rupture ? '\n' : /[^ ]-$/.test(s) ? '' : ' ') + l.texte;
  }, '');
}

// Partenaires qui ne portent pas le nom d'une substance ou d'une classe des index.
const RENVOIS = {
  'autres medicaments hyponatremiants': ['hyponatrémiants'],
  'autres medicaments a risque d angio oedeme': ['médicaments, bradykinine et angio-œdème'],
  'autres medicaments agissant sur l hemostase': ['antiagrégants plaquettaires', 'anticoagulants oraux',
    'héparines (doses curatives et/ou sujet âgé)', 'héparines (doses préventives)', 'thrombolytiques'],
};
// Traités par la voie d'administration dans site/interactions.js, ou sans médicament correspondant.
const HORS_INDEX = new Set(['medicaments administres par voie orale', 'medicaments utilises par voie vaginale',
  'sels de fer par voie injectable', 'theine', 'alcool boisson ou excipient', 'pamplemousse jus et fruit',
  'preservatifs en latex']);

// Règles écrites en toutes lettres sous le titre d'une classe, sans entrée dans le tableau.
const REGLES = {
  'antiagregants plaquettaires': { avec: 'AUTRES ANTIAGRÉGANTS PLAQUETTAIRES', niveaux: ['PC'], texte: /L.utilisation de plusieurs antiagrégants.*?régulière\./ },
  anticholinesterasiques: { avec: 'AUTRES ANTICHOLINESTÉRASIQUES', niveaux: ['PC'], texte: /Il convient de prendre en compte l'association d'un médicament anticholinestérasique.*?digestifs\./ },
};
// Texte général à afficher dès qu'un médicament de la classe est présent.
const REMARQUES = { 'antivitamines k': /De nombreux cas d.augmentation de l.activité des antivitamines K.*(?=\([^()]*fluindione)/ };

function extraire(rubrique, motif) {
  const trouve = motif.exec(rubrique.notes.join(' '));
  if (!trouve) throw new Error(`Texte introuvable sous ${rubrique.nom}`);
  return trouve[0].trim();
}

/** Données du site, avec la liste des points que le document n'a pas permis de confirmer. */
export function assembler(rubriques, indexSubstances, indexClasses) {
  const controles = [];
  const substances = new Map(); // clé -> { nom, classes }
  for (const { nom, detail } of indexSubstances) {
    const s = substances.get(cle(nom)) ?? { nom, classes: new Set() };
    const liste = detail.includes(':') ? detail.slice(detail.indexOf(':') + 1).split(' - ') : [];
    for (const c of liste) if (c.trim()) s.classes.add(c.trim());
    substances.set(cle(nom), s);
  }
  const connus = new Set([...substances.keys(), ...[...substances.values()].flatMap((s) => [...s.classes].map(cle))]);
  for (const { nom } of indexClasses) {
    // Le nom d'une classe peut être tronqué dans l'index.
    if (!HORS_INDEX.has(cle(nom)) && ![...connus].some((k) => k.startsWith(cle(nom)))) controles.push(`classe sans substance : ${nom}`);
  }

  const renvois = {};
  const interactions = new Map();
  const remarques = {};
  for (const { nom, entrees } of rubriques) {
    for (const e of entrees) {
      const k = cle(e.avec);
      if (!connus.has(k) && !HORS_INDEX.has(k)) {
        const sansAutres = k.replace(/^autres | autres$/, '');
        renvois[k] = RENVOIS[k]?.map(cle) ?? [sansAutres];
        for (const c of renvois[k]) if (!connus.has(c)) controles.push(`partenaire inconnu : ${nom} + ${e.avec}`);
      }
      const i = { a: nom, b: e.avec, niveaux: niveaux(e, nom), risque: retablir(paragraphes(e.risque)), conduite: retablir(paragraphes(e.conduite.slice(1))) };
      // Chaque interaction figure sous ses deux partenaires : l'une contrôle l'autre.
      const [x, y] = [cle(nom), k];
      const jumelle = interactions.get(`${y}|${x}`);
      if (!jumelle) { interactions.set(`${x}|${y}`, { i, vue: 1, renvoi: k in renvois || HORS_INDEX.has(k) }); continue; }
      jumelle.vue += 1;
      if (jumelle.i.niveaux.join() !== i.niveaux.join()) controles.push(`niveaux différents : ${nom} + ${e.avec}`);
    }
    if (entrees.length && !connus.has(cle(nom)) && !HORS_INDEX.has(cle(nom))) controles.push(`rubrique hors index : ${nom}`);
  }
  for (const { i, vue, renvoi } of interactions.values()) {
    if (vue === 1 && !renvoi && cle(i.a) !== cle(i.b)) controles.push(`présente une seule fois : ${i.a} + ${i.b}`);
  }
  for (const rubrique of rubriques.filter((r) => r.entrees.length)) {
    const k = cle(rubrique.nom);
    if (REMARQUES[k]) remarques[k] = extraire(rubrique, REMARQUES[k]);
    if (!REGLES[k]) continue;
    const { avec, niveaux: n, texte: motif } = REGLES[k];
    renvois[cle(avec)] = [k];
    interactions.set(`${k}|${cle(avec)}`, { i: { a: rubrique.nom, b: avec, niveaux: n, risque: extraire(rubrique, motif), conduite: '' } });
  }
  return {
    controles,
    donnees: {
      substances: Object.fromEntries([...substances.values()].map((s) => [s.nom, [...s.classes]])),
      renvois,
      remarques,
      interactions: [...interactions.values()].map(({ i }) => i),
    },
  };
}
