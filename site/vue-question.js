// Réponse à une question clinique de la recherche principale : ce que dit le RCP du médicament nommé pour la situation du patient.
// La lecture de la question est dans question.js, celle du RCP dans rein.js, clairance.js et resume-grossesse.js.
import { enPlage, zonePassages } from './vue-passages.js';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null && c !== ''));
  return node;
}

const NOMS = { rein: 'Insuffisance rénale', foie: 'Insuffisance hépatique', age: 'Sujet âgé', enfant: 'Enfant', grossesse: 'Grossesse', allaitement: 'Allaitement' };
const nommer = (s, age) => [NOMS[s.id], s.dialyse && 'dialyse', s.clairance && enPlage(s.clairance), s.id === 'age' && age && `${age} ans`].filter(Boolean).join(', ');

/** Grossesse et allaitement se lisent dans la même rubrique : une seule réponse pour les deux. */
function regrouper(situations) {
  const g = situations.filter((s) => s.id === 'grossesse' || s.id === 'allaitement');
  const autres = situations.filter((s) => !g.includes(s));
  return g.length ? [...autres, { id: 'grossesse', titre: g.map((s) => NOMS[s.id]).join(' et '), allaitement: g[0].id === 'allaitement' }] : autres;
}

function blocRein(item, situation, officiel) {
  const reponse = el('div');
  const afficher = (s) => reponse.replaceChildren(...zonePassages(item, officiel, 'rein', s));
  afficher(situation);
  if (situation.dialyse) return [reponse];
  const exacte = situation.clairance?.[0] === situation.clairance?.[1] ? situation.clairance?.[0] : null;
  const champ = el('input', { inputMode: 'numeric', size: 5, value: exacte ?? '' });
  champ.addEventListener('input', () => {
    const n = Math.floor(Number(champ.value.trim().replace(',', '.') || NaN));
    afficher(n >= 0 && n <= 200 ? { clairance: [n, n] } : exacte == null ? situation : {});
  });
  return [el('div', { className: 'champs precision' }, el('label', {}, 'Clairance (mL/min)', champ),
    el('a', { href: '#rein' }, 'La calculer')), reponse];
}

function carteMedicament({ dose, doseAbsente, doseApprochee, items }, situations, { officiel, boutonOrdonnance }) {
  const corps = el('div');
  const titre = el('h2', {});
  const afficher = (item) => {
    titre.textContent = item.nom;
    corps.replaceChildren(...situations.flatMap((s) => [el('h3', {}, s.titre ?? nommer(s, s.age)),
      ...(s.id === 'rein' ? blocRein(item, s, officiel) : zonePassages(item, officiel, s.id, s))]), boutonOrdonnance(item));
  };
  const choix = el('select', {}, ...items.map((i, n) => el('option', { value: n }, i.nom)));
  choix.addEventListener('change', () => afficher(items[choix.value]));
  afficher(items[0]);
  return el('article', { className: 'interaction passages question' }, titre,
    doseAbsente ? el('p', { className: 'non-lu' }, el('strong', {}, `Dosage « ${dose.replace(/ u?i$/, ' UI')} » non trouvé. `), 'La réponse vient d\'un autre dosage : choisissez la bonne spécialité.') : null,
    doseApprochee ? el('p', { className: 'non-lu' }, `Vérifiez le dosage : « ${dose} » ne correspond pas exactement au nom de la spécialité.`) : null,
    items.length > 1 ? el('label', { className: 'choix' }, dose ? `RCP lu, parmi ${items.length} spécialités :` : `Dosage non précisé. RCP lu, parmi ${items.length} spécialités :`, choix) : null,
    corps);
}

/** lue : résultat de lireQuestionClinique, avec au moins un médicament. outils : { officiel(cis, texte), boutonOrdonnance(item) }. */
export function vueQuestion(lue, outils) {
  const situations = regrouper(lue.situations).map((s) => ({ ...s, age: lue.age }));
  return [
    el('p', { className: 'compris' }, el('strong', {}, 'Question comprise : '),
      [...lue.medicaments.map((m) => [m.mots.join(' '), m.dose?.replace(/ u?i$/, ' UI')].filter(Boolean).join(' ')), ...lue.situations.map((s) => nommer(s, lue.age).toLowerCase().replace('ml/min', 'mL/min'))].join(' + '),
      ...lue.corrections.map(([ecrit, lu]) => el('span', { className: 'non-lu' }, `. « ${ecrit} » lu « ${lu} »`)),
      lue.ignores.length ? el('span', { className: 'non-lu' }, `. Non pris en compte : ${lue.ignores.join(', ')}`) : '', '.'),
    ...lue.medicaments.map((m) => carteMedicament(m, situations, outils)),
    el('p', { className: 'note' }, 'Passages du RCP repérés automatiquement et cités tels quels, aucune dose n\'est calculée ici. Des passages peuvent manquer ou être inadaptés au patient. '
      + 'Logiciel non certifié : la décision revient au professionnel de santé.'),
  ];
}

/** Noms proches quand plusieurs médicaments différents sont possibles : le choix reste au médecin. */
export const proposer = (noms, choisir) => (noms.length ? [el('div', { className: 'situations' }, el('span', {}, 'Vouliez-vous dire :'), ...noms.map((nom) => {
  const b = el('button', { type: 'button' }, nom);
  b.addEventListener('click', () => choisir(nom));
  return b;
}))] : []);

/** La situation est comprise, mais pas le médicament. */
export const vueIncomprise = (lue, choisir) => [el('p', { className: 'invite' },
  `Situation comprise : ${lue.situations.map((s) => nommer(s, lue.age).toLowerCase()).join(', ')}. Médicament non reconnu : « ${lue.ignores.join(' ')} ». Vérifiez l'orthographe du nom ou de la substance.`), ...proposer(lue.propositions, choisir)];
