// Résumé des rubriques 4.3 et 4.6 : une étiquette par sujet (grossesse, allaitement), toujours avec les phrases du RCP qui la justifient.
// L'étiquette retient la phrase la plus stricte. Sans phrase reconnue, il n'y a pas d'étiquette rassurante : le RCP est à lire.
import { cle } from './interactions.js';
import { estTitre } from './rein.js';

const ALLAITEMENT = /\ballait\w*|lait maternel|lait humain|lactation/;
const ENCEINTE = /grossesse|enceinte|f(oe|e) ?t(us|al|ale|aux)\b|trimestre|in utero|gestation/;
const CONTRACEPTION = /contracepti|procreer|procreation|test de grossesse|projet de grossesse|desir de grossesse|envisage\w* (une|de debuter une) grossesse/g;
const PROJET = /(?:toute|une|survenue d une|prevention de la|debut de|test de|projet de|desir de) grossesse|(?:tomber|devenir|etre|d etre) enceintes?/g;
const TERME = /trimestre|\bmois\b|semaines?|a terme|fin de (la )?grossesse|debut de (la )?grossesse|accouchement|pres du terme/;
const TOUT_TERME = /quel que soit le terme|quel qu en soit le terme|premier deuxieme et troisieme|toute la (duree de la )?grossesse/;

const NIE = /\b(?:n est|ne sont|n etait) (?:\w+ )?pas (?:\w+ment )?contre indique/;
const CI = /contre indique|contre indication/;
const CONDITION = /\bsauf\b|a moins|excepte|(?:que|qu|uniquement|seulement) (?:si|en cas|lorsqu\w*|apres|quand|dans l|dans les|a defaut|en l absence)|en dehors d|sans necessite|absolument necessaire|sans avoir|clairement necessaire|strictement necessaire|que si\b|a condition/;
const EXCEPTION = /\bsauf\b|a moins|excepte/;
const NE_PAS = /deconseill|(?:n est|ne sont|n etait) (?:donc |generalement |actuellement )*pas (?:(?!contre)\w+ )?(?:recommande|conseille|indique|justifie|souhaitable)|pas (?:etre )?(?:\w+ment )?(?:utilise|administre|pris|prise|prescri|employe|initie|debute|recevoir|prendre|utiliser|instaure|commence|envisage)|ne (?:sera|seront|devra|devront|devrait|devraient|doit|doivent) (?:\w+ )?pas (?!y avoir|faire|exclure|s envisager|tomber|constituer|entrainer|etre (?:\w+ment )?(?:arrete|interrompu|suspendu|realise|modifie|depasse|enceinte))|ne pas (?:utiliser|administrer|prendre|prescrire|employer)|ne se justifie pas/;
const SEULEMENT = /ne (?:doit|doivent|devra|devront|devrait|devraient|sera|seront|peut|peuvent|pourra|saurait) (?:\w+ )?(?:etre )?.{0,60}?\b(?:que|qu)\b|n (?:etre )?utilis\w+ .{0,60}\bqu\b|(?:uniquement|seulement) (?:si|en cas|lorsqu|apres|quand)|que si\b|benefice\w* .{0,80}(?:risque|justifi|superieur|l emporte)/;
const EVITER = /evite|preferable .{0,40}de ne pas/;
const PRUDENCE = /prudence|precaution|attention particuliere/;
const ARRET = /(?:traitement|medicament|administration|utilisation|\bil|\belle) .{0,60}(?:doit|doivent|devra|devrait) (?!pas)(?:\w+ )?etre (?:\w+ment )?(?:arrete|interrompu|suspendu)|arreter (?:immediatement )?le traitement/;
const POSSIBLE = /(?:peut|peuvent|pourra|pourront) (?:donc |ainsi |cependant |toutefois |neanmoins )*(?:etre )?(?:\w+ment )?(?:utilise|prescri|administre|envisage|poursuivi|pris|continue|maintenu|allaiter|employe|instaure)|(?:utilisation|administration|prescription|allaitement|traitement) .{0,50}(?:est|reste|sont) (?:donc )?(?:envisageable|possible|compatible)|compatible avec|(?:doit|devra|doivent) etre (?:\w+ment )?(?:poursuivi|maintenu)|aucun effet .{0,60}n est attendu|il n est pas necessaire d (?:arreter|interrompre)|sans danger/;
const PAS_ALLAITER = /allaitement .{0,60}(?:doit|doivent|devra|devrait|sera) (?:\w+ )?etre (?:\w+ment )?(?:arrete|interrompu|suspendu|evite|abandonne|exclu)|(?:interrompre|arreter|suspendre|cesser|eviter) (?:temporairement |provisoirement )?(?:l |leur |d )?allait|(?:ne|n) (?:doivent|doit|devraient|devrait|devront) (?:donc )?pas (?:etre )?allait|ne pas allaiter/;
const DECISION = /\b(?:decision|decider|choix) .{0,80}(?:prise|interrompre|arreter|poursuivre)|\bsoit\b .{0,80}\bsoit\b|(?:interrompre|arreter|suspendre|cesser) .{0,60}allait.{0,60}\bou\b.{0,60}(?:interrompre|arreter|suspendre|s abstenir|traitement|administ)/;

const COMMUNS = {
  deconseilleSauf: ['Déconseillé sauf nécessité', 'ad'], condition: ['Seulement si nécessaire', 'pc'],
  eviter: ['À éviter', 'pc'], prudence: ['Prudence', 'pc'],
};
const GROSSESSE = {
  ci: ['Contre-indiqué', 'ci'], ciSauf: ['Contre-indiqué, sauf exception', 'ci'], ciTerme: ['Contre-indiqué à certains termes', 'ci'],
  ciCas: ['Contre-indiqué dans certains cas', 'ci'], deconseille: ['Déconseillé', 'ad'], deconseilleTerme: ['Déconseillé à certains termes', 'ad'],
  arret: ['À arrêter en cas de grossesse', 'ad'], ...COMMUNS, possible: ['Utilisation possible', 'pe'],
};
const LAIT = {
  ci: ['Contre-indiqué', 'ci'], ciSauf: ['Contre-indiqué, sauf exception', 'ci'], ciCas: ['Contre-indiqué dans certains cas', 'ci'],
  arret: ['Ne pas allaiter pendant le traitement', 'ad'], deconseille: ['Déconseillé', 'ad'], decision: ['Choisir entre allaitement et traitement', 'pc'],
  ...COMMUNS, arretSi: ['Allaitement à interrompre dans certains cas', 'pc'], possible: ['Utilisation possible', 'pe'],
};

// Phrases qui parlent d'autre chose que de la prise du médicament : vaccins du nourrisson, autre médicament associé, irradiation de l'entourage.
const HORS_SUJET = /vaccin\w*.*(?:nourrisson|nouveau ne|enfant)|(?:nourrisson|nouveau ne|enfant).*vaccin|avec des (?:substances )?teratogenes|contact etroit/;

const terme = (k) => TERME.test(k) && !TOUT_TERME.test(k);

/** Conclusions communes aux deux sujets, une fois écartées les contre-indications et les arrêts. */
function niveauCommun(k) {
  // Sevrage, surdosage : la phrase ne conclut pas sur l'utilisation du médicament.
  if (/surdosage|arret (?:brutal|brusque|soudain)|(?:pour|afin d) eviter|que possible/.test(k)) return null;
  if (SEULEMENT.test(k)) return 'condition';
  if (EVITER.test(k)) return CONDITION.test(k) ? 'deconseilleSauf' : 'eviter';
  if (POSSIBLE.test(k) || NIE.test(k)) return PRUDENCE.test(k) ? 'prudence' : 'possible';
  return PRUDENCE.test(k) ? 'prudence' : null;
}

const interdit = (k) => CI.test(k) && !NIE.test(k);
const dePreference = (k) => /preferable .{0,40}de ne pas/.test(k) && !/deconseill/.test(k);

/** intertitre : « Premier trimestre », dont dépend la phrase. */
function niveauGrossesse(k, intertitre) {
  const enTerme = terme(`${k} ${intertitre}`);
  if (interdit(k)) return enTerme ? 'ciTerme' : EXCEPTION.test(k) ? 'ciSauf' : 'ci';
  if (NE_PAS.test(k) && !dePreference(k)) return CONDITION.test(k) ? 'deconseilleSauf' : enTerme ? 'deconseilleTerme' : 'deconseille';
  return ARRET.test(k) && ENCEINTE.test(k) ? 'arret' : niveauCommun(k);
}

function niveauAllaitement(k) {
  if (interdit(k)) return EXCEPTION.test(k) ? 'ciSauf' : 'ci';
  if (DECISION.test(k)) return 'decision';
  if (/(?:n est|ne sera|ne parait) pas (?:\w+ment )?necessaire/.test(k)) return 'possible';
  if (/s il est necessaire d interrompre/.test(k)) return null;
  if (PAS_ALLAITER.test(k)) return /^(?:si|en cas) |pourrai|diarrhee/.test(k) || POSSIBLE.test(k) ? 'arretSi' : dePreference(k) ? 'eviter' : CONDITION.test(k) ? 'deconseilleSauf' : 'arret';
  if (NE_PAS.test(k) && !dePreference(k)) return CONDITION.test(k) ? 'deconseilleSauf' : 'deconseille';
  return niveauCommun(k);
}

// Ce qui peut précéder « grossesse » ou « allaitement » dans une contre-indication sans la limiter à un cas particulier.
const NEUTRE = /^(?:.*contre indiquee?s?|\b(?:femmes?|patientes?|meres?|enceintes?|grossesses?|allaite\w*|procreer|susceptibles?|chez|pendant|durant|au|aux|cours|lors|en|cas|periode|de|du|des|d|la|le|les|l|un|une|toute|et|ou|qui|que|a|age|connue|suspectee?|o|premier|deuxieme|troisieme|trimestres?|tout|duree|totalite)\b|\s)*$/;
const MOTS = { grossesse: /grossesse|enceinte/, allaitement: ALLAITEMENT };

/** Contre-indication (4.3) sur la grossesse ou l'allaitement ; null si la ligne parle d'autre chose. */
function niveau43(k, sujet) {
  const m = MOTS[sujet].exec(k);
  if (!m || /poursuite de la grossesse|gestationnel|(?:enfant|nourrisson|nouveau ne)s? allait/.test(k)) return null;
  if (/deconseill/.test(k)) return sujet === 'grossesse' && terme(k) ? 'deconseilleTerme' : 'deconseille';
  if (sujet === 'grossesse' && terme(k)) return 'ciTerme';
  if (EXCEPTION.test(k)) return 'ciSauf';
  return NEUTRE.test(k.slice(0, m.index)) ? 'ci' : 'ciCas';
}

const phrases = (t) => t.split(/(?<=[.;!])\s+(?=[A-ZÀ-Ý«•])/).map((p) => p.trim()).filter(Boolean);

/** Sujets d'un texte : ceux qu'il nomme, sinon ceux de son intertitre. */
function sujets(k, defaut) {
  const nommes = [ENCEINTE.test(k.replace(/(?:test|projet|desir) de grossesse/g, '')) && 'grossesse', ALLAITEMENT.test(k) && 'allaitement'].filter(Boolean);
  return nommes.length ? nommes : defaut;
}

function conclure(citations, table) {
  const uniques = citations.filter((c, i) => citations.findIndex((d) => d.texte === c.texte) === i);
  if (!uniques.length) return null;
  const ordre = Object.keys(table);
  const niveau = uniques.map((c) => c.niveau).sort((a, b) => ordre.indexOf(a) - ordre.indexOf(b))[0];
  // La phrase qui donne l'étiquette vient d'abord ; les autres conclusions, même moins strictes, restent visibles.
  const tries = [...uniques.filter((c) => c.niveau === niveau), ...uniques.filter((c) => c.niveau !== niveau)];
  return { niveau, libelle: table[niveau][0], couleur: table[niveau][1], citations: tries.slice(0, 4), reste: Math.max(0, tries.length - 4) };
}

/** rubriques : { '4.3', '4.6' } de rubriquesRcp. Renvoie { grossesse, allaitement, contraception, lue } ; null = aucune conclusion repérée. */
export function resumerGrossesse(rubriques) {
  const lus = { grossesse: [], allaitement: [] };
  const contraception = [];
  for (const u of rubriques['4.3'] ?? []) {
    const k = cle(u.texte.replace(/\(?voir (?:aussi |également )?rubriques?[^)]*\)?/gi, ''));
    if (u.tableau) continue;
    if (/contracepti|procreer/.test(k)) { contraception.push({ texte: u.texte, source: '4.3' }); continue; }
    for (const s of Object.keys(MOTS)) {
      const niveau = niveau43(k, s);
      if (niveau) lus[s].push({ texte: u.texte, source: '4.3', niveau });
    }
  }
  let courants = [];
  let sousTitre = '';
  for (const u of rubriques['4.6'] ?? []) {
    const k = cle(u.texte);
    const titre = estTitre(u) && u.texte.length < 120; // certains RCP mettent des paragraphes entiers en gras
    if (titre || (u.texte.length < 80 && /:$/.test(u.texte))) {
      sousTitre = '';
      if (/fertilite|fecondite/.test(k) && !/grossesse|allaite/.test(k)) courants = [];
      else if (k.search(CONTRACEPTION) >= 0 && !/\bgrossesse$/.test(k)) courants = ['contraception'];
      else if (sujets(k, []).length && !/trimestre|\bmois\b/.test(k)) courants = sujets(k, []);
      else sousTitre = u.texte; // « Premier trimestre » : le sujet reste le même
      if (titre) continue;
    }
    if (u.tableau) continue;
    for (const p of phrases(u.texte)) {
      const q = cle(p);
      if (/contracepti/.test(q) && /\bdoi|devra|devront|necess|recommand|obligatoire|efficace/.test(q) && !/pas (?:necessaire|requis)|contracepti\w* (?:hormonal|oral)/.test(q)) contraception.push({ texte: p, source: '4.6' });
      // « Éviter toute grossesse pendant le traitement » vise la contraception, pas la femme enceinte.
      if ((q.search(CONTRACEPTION) >= 0 || q.search(PROJET) >= 0 || courants[0] === 'contraception') && !ENCEINTE.test(q.replace(CONTRACEPTION, '').replace(PROJET, ''))) continue;
      for (const s of sujets(q, courants)) {
        if (s === 'contraception' || HORS_SUJET.test(q)) continue;
        const niveau = s === 'grossesse' ? niveauGrossesse(q, cle(sousTitre)) : niveauAllaitement(q);
        if (niveau) lus[s].push({ texte: p, source: '4.6', niveau, contexte: sousTitre });
      }
    }
  }
  return {
    grossesse: conclure(lus.grossesse, GROSSESSE), allaitement: conclure(lus.allaitement, LAIT),
    contraception: contraception.filter((c, i) => contraception.findIndex((d) => d.texte === c.texte) === i).slice(0, 2), lue: !!rubriques['4.6'],
  };
}
