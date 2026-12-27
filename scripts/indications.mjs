// Rubrique 4.1 (indications) et classe pharmacothérapeutique d'un RCP (fonctions pures, testées).
import { traduire } from '../site/rcp.js';

const ENTITES = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘', laquo: '«', raquo: '»', ndash: '–', mdash: '—',
  oelig: 'œ', aelig: 'æ', deg: '°', micro: 'µ', le: '≤', ge: '≥', plusmn: '±', times: '×', reg: '®', middot: '·', bull: '•', alpha: 'α', beta: 'β' };
const ACCENTS = { grave: '\u0300', acute: '\u0301', circ: '\u0302', uml: '\u0308', cedil: '\u0327' };
function entite(nom) {
  const [, lettre, accent] = /^([a-z])(grave|acute|circ|uml|cedil)$/i.exec(nom) ?? [];
  return lettre ? (lettre + ACCENTS[accent.toLowerCase()]).normalize('NFC') : ENTITES[nom.toLowerCase()];
}
const decoder = (s) => s.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (tout, e) => {
  if (e[0] !== '#') return entite(e) ?? tout;
  const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
});
const nettoyer = (s) => s.replace(/\s+/g, ' ').replace(/^[\s·•●▪■□➢o\-–—*]+(?=\s)/, '').replace(/\s+([.,])/g, '$1').trim();

/** Paragraphes d'un RCP français. La police est suivie, car « ³ » en police Symbol veut dire « ≥ ». */
export function paragraphesHtml(html) {
  const out = [];
  const polices = [];
  let courant = '';
  const finir = () => { const t = nettoyer(courant); if (t) out.push(t); courant = ''; };
  for (const [, balise, texte] of html.replace(/<!--[\s\S]*?-->|<(style|script)\b[\s\S]*?<\/\1>/gi, '').matchAll(/(<[^>]*>)|([^<]+)/g)) {
    if (texte) { courant += traduire(decoder(texte), polices.at(-1)?.police ?? ''); continue; }
    const [, fin, nom] = /^<(\/?)\s*([a-z0-9]*)/i.exec(balise);
    if (/^(p|li|tr|div|h\d|br)$/i.test(nom)) finir();
    else if (/^t[dh]$/i.test(nom)) courant += ' ';
    if (!/^(span|font|p|b|i|u|em|strong)$/i.test(nom)) continue;
    if (fin) {
      const i = polices.findLastIndex((p) => p.nom === nom.toLowerCase());
      if (i >= 0) polices.length = i;
    } else {
      const police = /font-family\s*:\s*([^;>]+)/i.exec(decoder(balise))?.[1] ?? /\bface="([^"]+)"/i.exec(balise)?.[1];
      polices.push({ nom: nom.toLowerCase(), police: police ?? polices.at(-1)?.police ?? '' });
    }
  }
  finir();
  return out;
}

// Phrases communes à tous les anti-infectieux : elles ne disent rien de l'indication.
const GENERALITES = /^(il convient de tenir compte|il est n[ée]cessaire de tenir compte|l'attention doit [êe]tre|se r[ée]f[ée]rer aux recommandations|les? recommandations officielles)/i;

const ATC = /ATC\b[^A-Z]{0,12}([A-Z]\s?\d\s?\d(?:\s?[A-Z]){0,2}(?:\s?\d\s?\d)?)\b/;

/** Nom de la classe tel que le RCP l'écrit, sans le code. */
function nomClasse(texte) {
  const nom = /classe\s+pharmaco-?\s*th[ée]rapeutique\s*:?\s*([\s\S]*?)[\s,;.:()–-]*(?:code\s+)?ATC\b/i.exec(texte)?.[1] ?? '';
  return nom.length > 3 && nom.length < 160 ? nom.trim() : '';
}

/** { phrases, atc, classe } à partir des paragraphes d'un RCP ; phrases est vide si la rubrique 4.1 est introuvable. */
export function lireIndications(paragraphes) {
  const debut = paragraphes.findIndex((p) => /^4\.\s?1\.?\s*indications?\b/i.test(p));
  const fin = paragraphes.findIndex((p, i) => i > debut && /^4\.\s?2\.?\s*posologie/i.test(p));
  const phrases = debut < 0 || fin < 0 ? [] : paragraphes.slice(debut + 1, fin)
    .filter((p) => p.length > 2 && !GENERALITES.test(p));
  const i = paragraphes.findIndex((p, n) => n > fin && ATC.test(p));
  const texte = i < 0 ? '' : paragraphes.slice(Math.max(0, i - 2), i + 1).join(' ');
  return { phrases, atc: ATC.exec(texte)?.[1].replace(/\s/g, '') ?? '', classe: nomClasse(texte) };
}

/** Paragraphes d'une rubrique 4.1 gardée avec la mise en page du PDF européen. */
export function phrasesEma(texte) {
  const out = [];
  let suite = false;
  for (const ligne of texte.split('\n')) {
    const l = ligne.trim();
    if (!l) { suite = false; continue; }
    if (suite && !/^[•●▪–-]\s/.test(l)) out.push(`${out.pop()} ${l}`);
    else out.push(l);
    suite = true;
  }
  return out.map(nettoyer).filter((p) => p.length > 2 && !GENERALITES.test(p));
}

const minuscules = (s) => (s === s.toUpperCase() ? s.toLowerCase() : s);
const majuscule = (s) => s[0].toUpperCase() + s.slice(1);

/**
 * Données du site : { phrases, atc: { code: nom de classe }, medicaments: { cis: [code, ...numéros de phrase] } }.
 * Chaque phrase n'est écrite qu'une fois, car les génériques partagent leur RCP.
 */
export function assembler(lus) {
  const phrases = new Map();
  const noms = new Map();
  const medicaments = {};
  for (const [cis, { phrases: ps, atc, classe }] of lus) {
    if (!ps.length) continue;
    medicaments[cis] = [atc, ...ps.map((p) => {
      if (!phrases.has(p)) phrases.set(p, phrases.size);
      return phrases.get(p);
    })];
    const groupe = atc.slice(0, 5);
    if (groupe.length < 4 || !classe) continue;
    if (!noms.has(groupe)) noms.set(groupe, new Map());
    const nom = majuscule(minuscules(classe));
    noms.get(groupe).set(nom, (noms.get(groupe).get(nom) ?? 0) + 1);
  }
  // Les RCP n'écrivent pas tous la classe de la même façon : on garde l'écriture la plus fréquente, puis la plus courte.
  const atc = Object.fromEntries([...noms].sort().map(([k, m]) => [k,
    [...m].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0][0]]));
  return { phrases: [...phrases.keys()], atc, medicaments };
}
