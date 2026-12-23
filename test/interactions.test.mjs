import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireInteractions } from '../scripts/thesaurus.mjs';
import { SYNONYMES, preparer, reconnaitre, verifier, voieLocale } from '../site/interactions.js';

const ref = preparer({
  substances: {
    WARFARINE: ['ANTIVITAMINES K'], IBUPROFENE: ['ANTI-INFLAMMATOIRES NON STEROIDIENS'], PARACETAMOL: [],
    'ACIDE FOLIQUE': ['FOLATES'], 'ACIDE': [], COLCHICINE: [], CLARITHROMYCINE: ['MACROLIDES'],
  },
  interactions: [
    { a: 'ANTIVITAMINES K', b: 'PARACETAMOL', niveaux: ['PE'], risque: '', conduite: '' },
    { a: 'ANTI-INFLAMMATOIRES NON STEROIDIENS', b: 'ANTIVITAMINES K', niveaux: ['CI', 'AD'], risque: '', conduite: '' },
    { a: 'COLCHICINE', b: 'MACROLIDES', niveaux: ['CI'], risque: '', conduite: '' },
  ],
});
const med = (nom, ...substances) => ({ cis: nom, nom, substances: substances.map((s) => [s, '']) });

test('reconnaît une substance malgré les accents et le sel, du plus précis au plus général', () => {
  assert.deepEqual(reconnaitre(ref, 'WARFARINE SODIQUE').map((s) => s.nom), ['WARFARINE']);
  assert.deepEqual(reconnaitre(ref, 'IBUPROFÈNE').map((s) => s.nom), ['IBUPROFENE']);
  assert.deepEqual(reconnaitre(ref, 'ACIDE FOLIQUE HYDRATÉ').map((s) => s.nom), ['ACIDE FOLIQUE', 'ACIDE']);
  assert.deepEqual(reconnaitre(ref, 'COLCHICINE POUR PRÉPARATIONS HOMÉOPATHIQUES'), []);
});
test('interactions par classe, dans les deux sens, la plus grave d\'abord', () => {
  const r = verifier(ref, [med('A', 'PARACÉTAMOL'), med('B', 'WARFARINE SODIQUE'), med('C', 'IBUPROFÈNE')]);
  assert.deepEqual(r.interactions.map((i) => [i.x.nom, i.y.nom, i.niveaux[0]]), [['B', 'C', 'CI'], ['A', 'B', 'PE']]);
  assert.deepEqual(r.nonVerifies, []);
});
test('un médicament non reconnu ou sans composition est signalé', () => {
  const r = verifier(ref, [med('A', 'PARACÉTAMOL', 'TRUCMUCHE'), med('B'), med('C', 'TRUCMUCHE')]);
  assert.deepEqual(r.nonVerifies.map((n) => [n.item.nom, n.partiel]), [['A', true], ['B', false], ['C', false]]);
});
test('même substance dans deux médicaments', () => {
  assert.equal(verifier(ref, [med('A', 'PARACÉTAMOL'), med('B', 'PARACÉTAMOL')]).doublons[0].substance, 'PARACETAMOL');
});

// Contrôles sur les vraies données extraites du thésaurus.
const reel = preparer(JSON.parse(readFileSync(new URL('../site/interactions.json', import.meta.url))));
const pire = (a, b) => verifier(reel, [a, b]).interactions[0]?.niveaux.join('/');
test('associations connues, avec les écritures de la BDPM', () => {
  assert.equal(reel.synonymes.length, Object.keys(SYNONYMES).length);
  for (const [a, b, niveau] of [
    ['WARFARINE SODIQUE', 'IBUPROFÈNE', 'AD'],
    ['DL-LYSINE (ACÉTYLSALICYLATE DE)', 'RIVAROXABAN', 'CI/AD/PC'],
    ['SIMVASTATINE', 'ITRACONAZOLE', 'CI'],
    ['VALPROATE DE SODIUM', 'LAMOTRIGINE', 'AD'],
    ['FUSIDATE DE SODIUM', 'ATORVASTATINE CALCIQUE TRIHYDRATÉE', 'CI'],
    ['ALLOPURINOL', 'AZATHIOPRINE', 'CI'],
    ['MÉTHOTREXATE', 'VIRUS VARICELLE SOUCHE OKA (VIVANT, ATTÉNUÉ)', 'CI'],
    ['PARACÉTAMOL', 'AMOXICILLINE TRIHYDRATÉE', undefined],
  ]) {
    assert.equal(pire(med('A', a), med('B', b)), niveau, `${a} + ${b}`);
    assert.equal(pire(med('B', b), med('A', a)), niveau, `${b} + ${a}`);
  }
});
test('un sel ou un vaccin recombinant ne déclenche pas une interaction qui ne le concerne pas', () => {
  assert.deepEqual(reconnaitre(reel, 'CLAVULANATE DE POTASSIUM'), []);
  assert.deepEqual(reconnaitre(reel, 'VIRUS VARICELLE-ZONA (RECOMBINANT)'), []);
  assert.deepEqual(reconnaitre(reel, 'OMÉPRAZOLE MAGNÉSIUM').map((s) => s.nom), ['omeprazole']);
});
test('entrées générales selon la voie, et voie locale signalée', () => {
  const macrogol = { ...med('A', 'MACROGOL 4000'), voies: ['orale'] };
  assert.equal(pire(macrogol, { ...med('B', 'PARACÉTAMOL'), voies: ['orale'] }), 'PC');
  assert.equal(pire(macrogol, { ...med('B', 'PARACÉTAMOL'), voies: ['intraveineuse'] }), undefined);
  assert.equal(voieLocale({ voies: ['cutanée'] }), 'cutanée');
  assert.equal(voieLocale({ voies: ['cutanée', 'orale'] }), '');
});
test('lecture du PDF : colonnes, titres et entrées', () => {
  const m = (x, y, taille, mot) => ({ x, y, taille, mot });
  const [r] = lireInteractions([[m(29, 50, 11.2, 'ABC'), m(32, 70, 8.9, '+'), m(40, 70, 8.9, 'XYZ'),
    m(97, 82, 7.8, 'Risque'), m(317, 82, 7.8, 'CONTRE-INDICATION'), m(97, 90, 7.8, 'grave.')]]);
  assert.equal(r.nom, 'ABC');
  assert.equal(r.entrees[0].avec, 'XYZ');
  assert.deepEqual(r.entrees[0].risque.map((l) => l.texte), ['Risque', 'grave.']);
  assert.deepEqual(r.entrees[0].conduite.map((l) => l.texte), ['CONTRE-INDICATION']);
});
test('règles écrites sous le titre des classes, et réserves de voie', () => {
  assert.equal(pire(med('A', 'CLOPIDOGREL'), med('B', 'TICAGRÉLOR')), 'PC');
  assert.equal(pire(med('A', 'DONÉPÉZIL'), med('B', 'PYRIDOSTIGMINE')), 'PC');
  assert.match(verifier(reel, [med('A', 'WARFARINE SODIQUE'), med('B', 'AMOXICILLINE')]).remarques[0], /INR/);
  const erythro = (voie) => ({ ...med('A', 'ÉRYTHROMYCINE'), voies: [voie] });
  assert.match(pire(erythro('intraveineuse'), med('B', 'CITALOPRAM')), /CI/);
  assert.equal(pire(erythro('orale'), med('B', 'CITALOPRAM')), undefined);
});
test('doublon signalé même si la substance est absente du thésaurus, sauf en homéopathie', () => {
  const doublon = (a, b) => verifier(reel, [med('A', a), med('B', b)]).doublons.map((d) => d.substance);
  assert.deepEqual(doublon('LÉVÉTIRACÉTAM', 'LÉVÉTIRACÉTAM'), ['levetiracetam']);
  assert.deepEqual(doublon('CHLORHYDRATE DE CÉTIRIZINE', 'CÉTIRIZINE (DICHLORHYDRATE DE)'), ['cetirizine']);
  assert.deepEqual(doublon('LÉVÉTIRACÉTAM', 'CÉTIRIZINE'), []);
  assert.deepEqual(doublon('ARNICA MONTANA POUR PRÉPARATIONS HOMÉOPATHIQUES', 'ARNICA MONTANA POUR PRÉPARATIONS HOMÉOPATHIQUES'), []);
});
test('un seul niveau quand le texte du thésaurus dit lequel s\'applique', () => {
  const niveaux = (a, b, motif) => verifier(reel, [med('A', a), med('B', b)]).interactions
    .find((i) => motif.test(`${i.a} ${i.b}`))?.niveaux.join('/');
  for (const [a, b, motif, attendu] of [
    ['ALPRAZOLAM', 'ZOPICLONE', /SÉDATIFS/, 'PC'],
    ['OXYBATE DE SODIUM', 'ALPRAZOLAM', /SÉDATIFS/, 'AD'],
    ['OXYBATE DE SODIUM', 'MORPHINE', /SÉDATIFS/, 'CI'],
    ['SACUBITRIL', 'PÉRINDOPRIL', /BRADYKININE/, 'CI'],
    ['VILDAGLIPTINE', 'PÉRINDOPRIL', /BRADYKININE/, 'PC'],
    ['VILDAGLIPTINE', 'SACUBITRIL', /BRADYKININE/, 'AD'],
    ['HALOPÉRIDOL', 'CITALOPRAM', /^NEUROLEPTIQUES.*TORSADES/, 'CI'],
    ['HALOPÉRIDOL', 'AMIODARONE', /^NEUROLEPTIQUES.*TORSADES/, 'AD'],
    ['ACIDE ACÉTYLSALICYLIQUE', 'RIVAROXABAN', /ANTICOAGULANTS ORAUX/, 'CI/AD/PC'],
  ]) {
    assert.equal(niveaux(a, b, motif), attendu, `${a} + ${b}`);
    assert.equal(niveaux(b, a, motif), attendu, `${b} + ${a}`);
  }
});
