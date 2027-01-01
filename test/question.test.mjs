import test from 'node:test';
import assert from 'node:assert/strict';
import { buildIndex } from '../site/search.js';
import { distance } from '../site/proche.js';
import { chercherProche, dosages, lireQuestionClinique } from '../site/question.js';
import { vise } from '../site/clairance.js';
import { lireSujet, viserDialyse } from '../site/rein.js';

const m = (cis, nom, substances, plus = {}) => ({ cis, nom, substances: substances.map((s) => [s, '']), voies: ['orale'], etat: 'Commercialisée', titulaire: '', groupes: [], presentations: [], conditions: [], ...plus });
const { items } = buildIndex({ disponibilites: [], medicaments: [
  m('1', 'INNOHEP 2 500 UI anti-Xa/0,25 ml, solution injectable', ['TINZAPARINE SODIQUE'], { voies: ['sous-cutanée'] }),
  m('2', 'INNOHEP 3 500 UI anti-Xa/0,35 ml, solution injectable', ['TINZAPARINE SODIQUE'], { voies: ['sous-cutanée'] }),
  m('3', 'AMOXICILLINE ACIDE CLAVULANIQUE TEST 1 g/125 mg, poudre', ['AMOXICILLINE', 'ACIDE CLAVULANIQUE']),
  m('4', 'AMOXICILLINE ZED 1 g, comprimé', ['AMOXICILLINE']),
  m('5', 'METFORMINE TEST 1000 mg, comprimé', ['CHLORHYDRATE DE METFORMINE']),
  m('6', 'NUROFEN ENFANTS 20 mg/ml, suspension', ['IBUPROFÈNE']),
  m('7', 'GASTROGRAFINE, solution buvable', ['AMIDOTRIZOATE']),
  m('8', 'GALENE BOIRON, degré de dilution', ['GALENE POUR PREPARATIONS HOMEOPATHIQUES'], { titulaire: 'BOIRON' }),
  m('9', 'FERRIPROX 100 mg/ml, solution', ['DÉFÉRIPRONE']), m('10', 'FER TEST 50 mg, comprimé', ['FER']),
] });
const lire = (q) => lireQuestionClinique(q, items);
const rein = (q) => lire(q).situations.find((s) => s.id === 'rein');

test('comprend l\'exemple : médicament, dosage collé et insuffisance rénale', () => {
  const r = lire('tinzaparine 3500ui insuffisant rénal');
  assert.deepEqual(r.situations, [{ id: 'rein' }]);
  assert.deepEqual(r.medicaments.map((x) => x.items.map((i) => i.cis)), [['2']]);
  assert.deepEqual(r.ignores, []);
  assert.equal(r.personnel, false);
});
test('lit la clairance, le stade et la dialyse', () => {
  assert.deepEqual(rein('innohep clairance à 25 ml/min').clairance, [25, 25]);
  assert.deepEqual(rein('metformine dfg < 30').clairance, [0, 29]);
  assert.deepEqual(rein('metformine DFG entre 30 et 45').clairance, [30, 45]);
  assert.deepEqual(rein('metformine insuffisance rénale chronique sévère').clairance, [0, 29]);
  assert.deepEqual(rein('metformine insuffisance rénale stade 3b').clairance, [30, 44]);
  assert.equal(rein('metformine dialysé').dialyse, true);
  // La valeur chiffrée l'emporte sur le mot.
  assert.deepEqual(rein('metformine insuffisance rénale sévère clairance 22').clairance, [22, 22]);
  assert.equal(lire('innohep clairance 25').personnel, true);
});
test('plusieurs situations, plusieurs médicaments, et négation', () => {
  assert.deepEqual(lire('metformine 82 ans clcr 40').situations.map((s) => s.id), ['rein', 'age']);
  assert.deepEqual(lire('metformine insuffisance rénale et hépatique').situations.map((s) => s.id), ['rein', 'foie']);
  assert.deepEqual(lire('metformine et innohep 3500 femme enceinte').medicaments.map((x) => x.items[0].cis), ['5', '2']);
  assert.equal(lire('metformine sans insuffisance rénale'), null);
  assert.deepEqual(lire('metformine 8 ans').situations.map((s) => s.id), ['enfant']);
});
test('signale ce qui n\'est pas compris, et un dosage introuvable', () => {
  const r = lire('tinzaparine 3000 ui insuffisant rénal créatinine 250');
  assert.equal(r.medicaments[0].doseAbsente, true);
  assert.deepEqual(r.ignores, ['créatinine 250']);
  assert.equal(r.personnel, true);
  assert.deepEqual(lire('xyzabcde insuffisant rénal').medicaments, []);
});
test('une maladie ou un nom de spécialité n\'est pas une question', () => {
  assert.equal(lire('nurofen enfants'), null);
  assert.equal(lire('tinzaparine 3500ui'), null);
  for (const q of ['gastro enfant', 'gale femme enceinte', 'insuffisance rénale chronique']) assert.deepEqual(lire(q).medicaments, [], q);
  assert.deepEqual(lire('fer grossesse').medicaments[0].items.map((i) => i.cis), ['10']);
});
test('dosages équivalents, et substance seule avant l\'association', () => {
  assert.deepEqual(dosages('1 g')[0].valeur, dosages('1000mg')[0].valeur);
  assert.equal(dosages('3 500 UI anti-Xa')[0].valeur, 3500);
  const cis = (q) => chercherProche(items, q).items.map((i) => i.cis);
  assert.deepEqual(cis('amoxicilline 1000mg'), ['4', '3']);
  assert.deepEqual(cis('tinzaparine 3500ui'), ['2']);
  // Dosage inconnu : tous les dosages du médicament, sans prétendre l'avoir trouvé.
  assert.deepEqual(cis('tinzaparine 3000ui'), ['1', '2']);
  assert.equal(chercherProche(items, 'tinzaparine 3000ui').lu, 'tinzaparine');
});
test('l\'écriture n\'a pas besoin d\'être exacte', () => {
  for (const q of ['tinzaparine3500ui insuffisant rénal', 'tinzaparine 3500uiinsuffisant rénal', 'Tinzaparine 3500 u.i. insufisance renale', 'tinzaparine 3.500 ui IR', 'tinzaparine 3500u insuf rénale',
    '3500ui tinzaparine insuffisant rénal', 'insuffisant rénal tinzaparine 3500', 'tinzaparne 3500ui insuffisant rénal', 'tinza 3500 insuffisant renalle', 'inohep 3500 iu insuffisant ré', 'innohep 0,35 ins rénale']) {
    const r = lire(q);
    assert.deepEqual([r?.medicaments[0]?.items.map((i) => i.cis), r?.situations.map((s) => s.id)], [['2'], ['rein']], q);
  }
  assert.deepEqual(lire('metphormine clerance 35').corrections, [['metphormine', 'metformine']]);
  assert.equal(lire('tinzaparine 3500 mg insuffisant rénal').medicaments[0].doseApprochee, true);
  assert.deepEqual(chercherProche(items, 'hypertention').propositions, ['hypertension']);
});
test('une maladie mal écrite ou inconnue ne devient pas un médicament', () => {
  for (const q of ['hypertention grossesse', 'douleur insuffisant rénal', 'lombalgie enceinte', 'angine allaitement', 'diarrhée enceinte', 'urticaire enceinte']) assert.deepEqual(lire(q).medicaments, [], q);
});
test('deux médicaments aussi proches l\'un que l\'autre sont proposés, pas choisis', () => {
  const { items: paire } = buildIndex({ disponibilites: [], medicaments: [m('1', 'CEFALINE 1 g', ['CEFALINE']), m('2', 'CEFACINE 1 g', ['CEFACINE'])] });
  const r = lireQuestionClinique('cefanine insuffisant rénal', paire);
  assert.deepEqual(r.medicaments, []);
  assert.deepEqual(r.propositions, ['cefacine', 'cefaline'].sort((a, b) => r.propositions.indexOf(a) - r.propositions.indexOf(b)));
  assert.equal(r.propositions.length, 2);
  assert.equal(distance('ramiprol', 'ramipril'), 1);
  assert.equal(distance('ab', 'ba'), 1);
});
test('une plage de clairance retient tout seuil qui la recoupe', () => {
  const v = (a, b, plus) => ({ clcr: [a, b], dfg: [a, b], ...plus });
  const seuil = 'Non recommandé si la clairance de la créatinine est < 30 ml/min.';
  assert.equal(vise(seuil, v(0, 59)), true);
  assert.equal(vise(seuil, v(30, 44)), false);
  assert.equal(vise('Contre-indiqué en cas d\'insuffisance rénale sévère.', v(30, 59)), false);
  const sans = 'La dose doit être réduite chez l\'insuffisant rénal.';
  assert.equal(vise(sans, v(0, 59)), false);
  assert.equal(vise(sans, v(0, 59, { sansStade: 'consigne' })), 'general');
  assert.equal(vise('Insuffisance rénale', v(0, 59, { sansStade: 'tout' })), 'general');
  assert.equal(vise('Insuffisance rénale légère : surveillance.', v(0, 29, { sansStade: 'consigne' })), false);
});
test('passages sur le foie, le sujet âgé, l\'enfant et la dialyse', () => {
  const t = (texte) => ({ texte, titre: true, rang: 6 });
  const p = (texte) => ({ texte });
  const r = { '4.2': [t('Insuffisance hépatique'), p('Réduire de moitié.'), t('Insuffisance rénale'), p('Espacer les prises.'), t('Hémodialyse'), p('Donner après la séance.'),
    t('Sujets âgés'), p('Débuter bas.'), t('Population pédiatrique'), p('Ne pas utiliser.')] };
  const dit = (s) => lireSujet(r, s).posologie.flatMap((e) => e.unites.map((u) => u.texte));
  assert.deepEqual(dit('foie'), ['Insuffisance hépatique', 'Réduire de moitié.']);
  assert.deepEqual(dit('age'), ['Sujets âgés', 'Débuter bas.']);
  assert.deepEqual(dit('enfant'), ['Population pédiatrique', 'Ne pas utiliser.']);
  assert.equal(lireSujet(r, 'foie').contreIndications, null);
  const [d] = viserDialyse([{ unites: r['4.2'] }]).trouves;
  assert.deepEqual([d.textes, d.suite], [['Hémodialyse'], ['Donner après la séance.']]);
});
