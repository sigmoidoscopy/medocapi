import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CLASSES, memeClasse, trios } from '../site/associations.js';
import { cle, preparer } from '../site/interactions.js';

const thesaurus = JSON.parse(readFileSync(new URL('../site/interactions.json', import.meta.url)));
const ref = preparer(thesaurus);
const med = (nom, substances, voie = 'orale') => ({ cis: nom, nom, voies: [voie], substances: [substances].flat().map((s) => [s, '']) });
const classes = (...items) => memeClasse(ref, items).map((c) => `${c.nom} : ${c.items.map((i) => i.nom).join(' ')}`);

test('chaque classe existe dans le thésaurus ou a sa liste', () => {
  const connues = new Set(Object.values(thesaurus.substances).flat().map(cle));
  for (const c of CLASSES) {
    assert.ok(c.thesaurus || c.plus, c.nom);
    if (c.thesaurus) assert.ok(connues.has(c.thesaurus), c.nom);
  }
});
test('deux médicaments différents d\'une même classe', () => {
  assert.deepEqual(classes(med('A', 'OMÉPRAZOLE'), med('B', 'PANTOPRAZOLE SODIQUE SESQUIHYDRATÉ')), ['Inhibiteurs de la pompe à protons (IPP) : A B']);
  assert.deepEqual(classes(med('A', 'IBUPROFÈNE'), med('B', 'ACIDE TIAPROFÉNIQUE'), med('C', 'PARACÉTAMOL')), ['Anti-inflammatoires non stéroïdiens (AINS) : A B']);
  assert.deepEqual(classes(med('A', 'DAPAGLIFLOZINE PROPANEDIOL MONOHYDRATÉ'), med('B', ['METFORMINE', 'EMPAGLIFLOZINE'])), ['Gliflozines : A B']);
  assert.deepEqual(classes(med('A', 'INDACATÉROL (MALÉATE D\')', 'inhalée'), med('B', 'XINAFOATE DE SALMÉTÉROL', 'inhalée')), ['Bêta-2 mimétiques inhalés de longue durée : A B']);
});
test('pas de signalement pour la même substance, une voie locale ou une autre classe', () => {
  assert.deepEqual(classes(med('A', 'OMÉPRAZOLE'), med('B', 'OMÉPRAZOLE MAGNÉSIUM')), []);
  assert.deepEqual(classes(med('A', 'IBUPROFÈNE'), med('B', 'DICLOFÉNAC', 'cutanée')), []);
  assert.deepEqual(classes(med('A', 'FUROSÉMIDE'), med('B', 'SPIRONOLACTONE')), []);
});
test('trio IEC ou sartan, diurétique et AINS, y compris avec une association fixe', () => {
  const trio = (...items) => trios(ref, items).map((t) => t.roles.map((r) => r.items.map((i) => i.nom).join(' ')));
  assert.deepEqual(trio(med('A', 'RAMIPRIL'), med('B', 'FUROSÉMIDE'), med('C', 'KÉTOPROFÈNE')), [['A', 'B', 'C']]);
  assert.deepEqual(trio(med('A', ['IRBÉSARTAN', 'HYDROCHLOROTHIAZIDE']), med('C', 'IBUPROFÈNE')), [['A', 'A', 'C']]);
  assert.deepEqual(trio(med('A', 'RAMIPRIL'), med('B', 'FUROSÉMIDE'), med('C', 'PARACÉTAMOL')), []);
  assert.deepEqual(trio(med('A', 'RAMIPRIL'), med('B', 'FUROSÉMIDE'), med('C', 'IBUPROFÈNE', 'cutanée')), []);
  assert.match(trios(ref, [med('A', 'RAMIPRIL'), med('B', 'FUROSÉMIDE'), med('C', 'KÉTOPROFÈNE')])[0].conduite, /fonction rénale/);
});
