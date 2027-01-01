// Repère dans un RCP ce qui concerne la fonction rénale, le foie, le sujet âgé ou l'enfant (4.2 à 4.4), ou la grossesse et l'allaitement (4.3, 4.4 et 4.6).
// Les passages sont rendus tels quels et dans l'ordre : aucune dose n'est calculée ni résumée.
// En cas de doute sur la fin d'un passage, on en montre trop plutôt que pas assez.
import { cle } from './interactions.js';

const RENAL = /\b(renal(e|es)?|renaux|creatinin\w*|dialys\w*|hemodialys\w*|predialys\w*|dfge?|tfge?|cl ?cr|clcreat|filtration glomerulaire|reins?|nephr\w*|anuri\w*|ckd|irc|irt)\b/;
// « Femmes en âge de procréer », « contraception » : souvent la seule trace d'un risque pour la grossesse en 4.3 et 4.4.
const GROSSESSE = /\b(femmes?|grossesses?|enceintes?|procreer|procreation|concevoir|conception|contracepti\w*|allait\w*|lactation|lait maternel|f(oe|e|\s?)t(us|al\w*|aux)|foeto\w*|embryo\w*|teratogen\w*|in utero|nouveau nes?)\b/;
const FOIE = /\b(hepati\w*|hepato\w*|foie|cirrho\w*|child|transaminases?)\b/;
const AGE = /\b(sujets?|patients?|personnes?|population|adultes?|hommes?|femmes?) (\w+ )?(tres )?agee?s?\b(?! (de )?(moins|\d))|\bagees?\b(?! (de )?(moins|\d))|\bgeriatri\w*|\b(6[5-9]|[78]\d) ans\b/;
const ENFANT = /\b(enfants?|nourrissons?|adolescent\w*|pediatri\w*|nouveau nes?|prematures?)\b|\b([1-9]|1[0-8]) ans\b|\bmois\b.*\bkg\b/;
// Titres qui ouvrent un autre sujet et ferment donc un passage sur le rein.
const AUTRE_SUJET = /hepati|ages?\b|agees?\b|pediatri|mode d administration|voie d administration|duree d|\bpoids\b|\bsexe\b|ethni|\brace|oubli|grossesse|cardiaque|surveillance therapeutique|arret du traitement/;
const AUTRE_QUE_REIN = new RegExp(`${AUTRE_SUJET.source}|\\b(renale?s?|renaux|dialys)|\\badultes?\\b`);
const NORMALE = /^(?!.*(insuffisan|altere|dialys|anormale)).*fonction renale (est )?normale/;
const PUCE = /^\s*([•●▪○◦·–-]|o(?=\s))\s*/;
// Seules ces puces servent d'intertitre : « • l'âge et la fonction rénale du patient » n'en est pas un.
const PUCE_TITRE = /insuffisan|altere|dialys|clairance/;
const NOTE = /^(\(?[a-z\d]\)?\s?(?=[A-ZÀ-Ü])|\(?[a-z\d]\)\s|[a-z]\s|\*|†|‡|#|\+|§|\(\d)/;
const MAX_SUITE = 40;

const estPuce = (u) => u.puce || PUCE.test(u.texte);
const court = (u) => !u.tableau && u.texte.length < 110 && !/[.;,]$/.test(u.texte);
export const estTitre = (u) => !u.tableau && (u.titre || (court(u) && !estPuce(u) && !/:$/.test(u.texte) && /^\p{Lu}/u.test(u.texte)));

/**
 * unites : paragraphes, puces et tableaux d'une rubrique, dans l'ordre, { texte, titre?, rang?, tableau?, puce? }.
 * Renvoie des extraits [{ contexte, unites, coupe }] : contexte est l'intertitre dont dépend l'extrait.
 */
export function passages(unites, { liste = false, motif = RENAL, autre = AUTRE_SUJET } = {}) {
  const concerne = (u) => motif.test(cle(u.texte));
  const garde = new Set();
  const coupes = new Set();
  unites.forEach((u, i) => {
    if (!concerne(u)) return;
    // « Adultes dont la fonction rénale est normale » ouvre la posologie habituelle, pas une adaptation.
    if (estTitre(u) && NORMALE.test(cle(u.texte))) return;
    garde.add(i);
    // « • Patients ayant une insuffisance rénale » sert parfois de titre.
    const ouvre = !liste && (estTitre(u) || (court(u) && estPuce(u) && !/:$/.test(u.texte) && PUCE_TITRE.test(cle(u.texte))));
    if (ouvre) {
      let j = i + 1;
      for (; j < unites.length; j++) {
        const v = unites[j];
        const titre = estTitre(v) || (estPuce(u) && estPuce(v) && court(v));
        if (titre && !concerne(v) && (autre.test(cle(v.texte)) || (v.rang && u.rang && v.rang < u.rang))) break;
        if (j - i > MAX_SUITE) { coupes.add(j - 1); break; }
        garde.add(j);
      }
    } else if (/:$/.test(u.texte)) {
      // « … de la manière suivante : » n'a de sens qu'avec la suite.
      for (let j = i + 1; j < unites.length && !unites[j].titre && (j === i + 1 || estPuce(unites[j]) || unites[j].tableau); j++) garde.add(j);
    }
    if (estPuce(u)) {
      let j = i - 1;
      while (j >= 0 && estPuce(unites[j])) j--;
      if (j >= 0 && /:$/.test(unites[j].texte)) garde.add(j);
    }
    if (u.tableau) {
      if (i && !unites[i - 1].tableau && (court(unites[i - 1]) || /:$/.test(unites[i - 1].texte))) garde.add(i - 1);
    }
  });
  // Les notes sous un tableau modifient ses doses : elles le suivent toujours.
  for (const i of [...garde]) {
    if (!unites[i].tableau) continue;
    for (let j = i + 1; j < unites.length && !unites[j].titre && (NOTE.test(unites[j].texte) || (unites[j].tableau && !unites[j - 1].titre)); j++) garde.add(j);
  }
  const extraits = [];
  let contexte = null;
  unites.forEach((u, i) => {
    if (garde.has(i)) {
      if (!garde.has(i - 1)) extraits.push({ contexte: estTitre(u) ? null : contexte, unites: [], coupe: false });
      extraits.at(-1).unites.push(u);
      if (coupes.has(i)) extraits.at(-1).coupe = true;
    }
    if (u.titre || (estTitre(u) && !unites[i + 1]?.tableau)) contexte = u.texte;
  });
  return extraits;
}

const RUBRIQUES = ['4.2', '4.3', '4.4', '4.6'];

/** Range les unités d'un RCP entier par rubrique ; une rubrique absente ou vide n'est pas dans le résultat. */
export function rubriquesRcp(unites) {
  const out = {};
  let courante = null;
  for (const u of unites) {
    const n = !u.tableau && /^(\d{1,2})\s?\.\s?(\d{1,2})?\s*\.?\s*(?=[A-ZÀ-Ü])/.exec(u.texte);
    if (n && (u.titre || u.texte.length < 110)) {
      const id = `${n[1]}.${n[2] ?? ''}`;
      courante = RUBRIQUES.includes(id) && !out[id] ? (out[id] = []) : null;
    } else courante?.push(u);
  }
  for (const id of RUBRIQUES) if (!out[id]?.length) delete out[id];
  return out;
}

/** Passages par rubrique ; null pour une rubrique qui n'a pas pu être lue, à ne pas confondre avec une liste vide. */
export function lireRein(rubriques) {
  const lire = (id, options) => (rubriques[id] ? passages(rubriques[id], options) : null);
  return { posologie: lire('4.2'), contreIndications: lire('4.3', { liste: true }), precautions: lire('4.4') };
}

/** Passages sur le foie, le sujet âgé ou l'enfant ; même forme que lireRein. */
export function lireSujet(rubriques, sujet) {
  const options = { motif: { foie: FOIE, age: AGE, enfant: ENFANT }[sujet], autre: AUTRE_QUE_REIN };
  const lire = (id, plus) => (rubriques[id] ? passages(rubriques[id], { ...options, ...plus }) : null);
  return { posologie: lire('4.2'), contreIndications: lire('4.3', { liste: true }), precautions: lire('4.4') };
}

const DIALYSE = /\b(pre|hemo)?dialys\w*|hemofiltration/;

/** Phrases et tableaux qui citent la dialyse, sous la forme que rend viserExtraits. */
export function viserDialyse(extraits) {
  const trouves = [];
  for (const { unites } of extraits ?? []) {
    unites.forEach((u, i) => {
      if (!DIALYSE.test(cle(u.texte))) return;
      if (u.tableau) { trouves.push({ unite: u, entier: true }); return; }
      const suite = [];
      if (estTitre(u) || /:$/.test(u.texte)) {
        for (let j = i + 1; j < unites.length && suite.length < 8 && !estTitre(unites[j]) && !unites[j].tableau; j++) suite.push(unites[j].texte);
      }
      if (trouves.at(-1)?.suite?.includes(u.texte)) return;
      trouves.push({ unite: u, textes: suite.length ? [u.texte] : u.texte.split(/(?<=[.;])\s+(?=[A-ZÀ-Ý«•])/).filter((p) => DIALYSE.test(cle(p))), suite });
    });
  }
  return { trouves, nonLus: 0 };
}

/** La rubrique 4.6 est donnée en entier : rien n'y est trié. */
export function lireGrossesse(rubriques) {
  const lire = (id, options) => (rubriques[id] ? passages(rubriques[id], { ...options, motif: GROSSESSE }) : null);
  return {
    grossesse: rubriques['4.6'] ? [{ contexte: null, unites: rubriques['4.6'], coupe: false }] : null,
    contreIndications: lire('4.3', { liste: true }), precautions: lire('4.4'),
  };
}

const propre = (s) => s.replace(/[\u0000-\u001f\u0080-\u00a0\s]+/g, ' ').trim();

/** Unités d'un RCP français converti par rcp.js. Un tableau reste entier : ses colonnes portent le sens. */
export function unitesHtml(contenu) {
  const out = [];
  const ajouter = (node, plus = {}) => {
    const texte = propre(node.textContent);
    if (texte) out.push({ texte, node, ...plus });
  };
  const parcourir = (parent) => {
    for (const node of parent.childNodes) {
      if (node.nodeType !== 1) { ajouter(node); continue; }
      if (/^H\d$/.test(node.tagName)) ajouter(node, { titre: true, rang: Number(node.tagName[1]) });
      else if (node.tagName === 'DIV' || node.tagName === 'TABLE') ajouter(node, { tableau: true });
      else if (node.tagName === 'UL' || node.tagName === 'OL') for (const li of node.children) ajouter(li, { puce: true });
      else if (node.querySelector('p,ul,ol,table')) parcourir(node);
      else ajouter(node, { titre: node.className === 'gras' && node.textContent.length < 200 && !PUCE.test(propre(node.textContent)), puce: node.className === 'puce' });
    }
  };
  parcourir(contenu);
  return out;
}

// Une colonne, ou une ligne très décalée : recoller ces lignes en phrases mélangerait les cases d'un tableau.
const COLONNES = /\S\s{3,}\S|^\s{16,}\S/;

/** Unités d'une rubrique de RCP européen (texte de pdftotext -layout). Un tableau garde ses alignements. */
export function unitesTexte(texte) {
  const blocs = [];
  let bloc = [];
  for (const l of [...texte.split('\n'), '']) {
    if (l.trim()) bloc.push(l.trimEnd());
    else if (bloc.length) { blocs.push(bloc); bloc = []; }
  }
  const out = [];
  for (const lignes of blocs) {
    const colonnes = lignes.some((l) => COLONNES.test(l.replace(PUCE, '')));
    const retrait = Math.min(...lignes.map((l) => l.search(/\S/)));
    const avant = out.at(-1);
    if (colonnes || (avant?.tableau && retrait >= 8)) {
      if (avant?.tableau) { avant.brut += `\n\n${lignes.join('\n')}`; avant.texte += ` ${propre(lignes.join(' '))}`; }
      else out.push({ tableau: true, brut: lignes.join('\n'), texte: propre(lignes.join(' ')) });
      continue;
    }
    let debut = true;
    lignes.forEach((brute, i) => {
      const l = propre(brute);
      const precedente = out.at(-1);
      // Une phrase coupée par un saut de page continue dans le bloc suivant.
      const suite = i === 0 && precedente && !precedente.tableau && !/[.:;]$/.test(precedente.texte) && /^\p{Ll}/u.test(l) && !PUCE.test(brute);
      // « Allaitement », collé sous la dernière phrase du paragraphe précédent.
      const intertitre = l.length < 45 && /^\p{Lu}/u.test(l) && !/[.,;:]$/.test(l) && /[.]$/.test(precedente?.texte ?? '');
      if ((debut && !suite) || intertitre || PUCE.test(brute)) out.push({ texte: l });
      else precedente.texte += ` ${l}`;
      debut = intertitre || l.length < 70 && !/[,;]$/.test(l) && /^\p{Lu}/u.test(propre(lignes[i + 1] ?? '')) && lignes[i + 1].search(/\S/) <= retrait;
    });
  }
  return out;
}

/** Parties d'un PDF européen (un RCP par dosage ou forme) : celles qui nomment le dosage de la spécialité, puis les autres. */
export function choisirParties(parties, nom) {
  if (parties.length < 2) return { propres: parties, autres: [] };
  const net = (s) => s.toLowerCase().replace(/\s+/g, ' ').replace(/(\d) (?=\d{3}\b)/g, '$1');
  const unite = 'mg|microgrammes?|µg|g|ui|unités|ml';
  const dose = new RegExp(`\\d+(?:[.,]\\d+)?\\s?(?:${unite})(?:\\s?/\\s?\\d*(?:[.,]\\d+)?\\s?(?:${unite}|heures?|h|dose)(?![a-zà-ÿ]))?`).exec(net(nom))?.[0];
  // Le dosage doit être entier : « 5 mg » ne désigne ni « 0,5 mg », ni « 5 mg/mL ».
  const motif = dose && new RegExp(`(?<![\\d.,/])${dose.replace(/\s/g, '').replace(/[.]/g, '\\.').replace(/(?<=\d)(?=[a-zµ])|(?=\/)|(?<=\/)/g, '\\s?')}(?!\\s?/|[a-zà-ÿ\\d])`);
  const propres = motif ? parties.filter((p) => motif.test(net(p.nom))) : [];
  // Dosage introuvable : rien ne permet de choisir, tout est montré.
  return propres.length ? { propres, autres: parties.filter((p) => !propres.includes(p)) } : { propres: parties, autres: [] };
}
