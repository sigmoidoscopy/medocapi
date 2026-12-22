import test from 'node:test';
import assert from 'node:assert/strict';
import { compactMedicament, decode, isoDate, parseDisponibilites } from '../scripts/transform.mjs';
import { avecStatut, buildIndex, equivalents, search } from '../site/search.js';

const med = (cis, nom, substance, extra = {}) => compactMedicament({
  cis, elementPharmaceutique: nom, etatComercialisation: 'Commercialisée',
  composition: [{ denominationSubstance: substance, dosage: '500 mg' }],
  presentation: [{ cip7: 1234567, cip13: 3400912345678, libelle: 'boîte', prix: 2.18 }], ...extra,
});
const dispo = parseDisponibilites([
  '60000001\t\t1\tRupture de stock\t01/12/2026\t16/12/2026\t\thttps://ansm.sante.fr/a',
  '60000002\t3400912345678\t2\tTension\t01/12/2026\t16/12/2026\t\tjavascript:alert(1)',
  '69999999\t\t1\tRupture de stock\t01/12/2026\t16/12/2026\t\thttps://ansm.sante.fr/x/medoc-perdu-10-mg',
  'ligne invalide',
].join('\r\n'));
const index = buildIndex({
  medicaments: [
    med(60000001, 'AMOXICILLINE BIOGARAN 500 mg, gélule', 'AMOXICILLINE', { generiques: [{ groupID: 7 }] }),
    med(60000002, 'CLAMOXYL 500 mg, gélule', 'AMOXICILLINE', { generiques: [{ groupID: 7 }] }),
    med(60000003, 'LÉVOTHYROX 25 microgrammes', 'LÉVOTHYROXINE'),
  ],
  disponibilites: dispo,
});
const noms = (r) => r.map((m) => m.nom.split(' ')[0]);

test('décode UTF-8 et Windows-1252', () => {
  assert.equal(decode(new TextEncoder().encode('arrêt')), 'arrêt');
  assert.equal(decode(Uint8Array.of(0x61, 0xea)), 'aê');
});
test('dates et lignes de disponibilité', () => {
  assert.equal(isoDate('16/12/2026'), '2026-12-16');
  assert.equal(isoDate(''), '');
  assert.equal(dispo.length, 3);
  assert.equal(dispo[1].lien, '');
});
test('recherche sans accents, par substance, en plusieurs mots, le nom avant la substance', () => {
  assert.deepEqual(noms(search(index.items, 'levothyrox')), ['LÉVOTHYROX']);
  assert.deepEqual(noms(search(index.items, 'amoxicilline 500')), ['AMOXICILLINE', 'CLAMOXYL']);
  assert.deepEqual(search(index.items, 'zzz'), []);
});
test('recherche par code CIP ou CIS', () => {
  assert.deepEqual(noms(search(index.items, '60000003')), ['LÉVOTHYROX']);
  assert.equal(search(index.items, '34009 123 456 78').length, 3);
});
test('ruptures : statut 1 seulement, y compris les spécialités absentes de l\'API', () => {
  assert.deepEqual(avecStatut(index.items, 1).map((m) => m.cis), ['60000001', '69999999']);
  assert.deepEqual(noms(search(index.items, 'perdu 10')), ['MEDOC']);
});
test('équivalents du même groupe générique', () => {
  assert.deepEqual(noms(equivalents(index, index.items[0])), ['CLAMOXYL']);
});
