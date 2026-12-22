import test from 'node:test';
import assert from 'node:assert/strict';
import { preparer, reconnaitre, verifier } from '../site/interactions.js';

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

test('reconnaît une substance malgré les accents et le sel, garde le nom le plus précis', () => {
  assert.deepEqual(reconnaitre(ref, 'WARFARINE SODIQUE').map((s) => s.nom), ['WARFARINE']);
  assert.deepEqual(reconnaitre(ref, 'IBUPROFÈNE').map((s) => s.nom), ['IBUPROFENE']);
  assert.deepEqual(reconnaitre(ref, 'ACIDE FOLIQUE HYDRATÉ').map((s) => s.nom), ['ACIDE FOLIQUE']);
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
