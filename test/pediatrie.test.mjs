import test from 'node:test';
import assert from 'node:assert/strict';
import { BESOINS, MEDICAMENTS } from '../site/pediatrie-donnees.js';
import { calculer, chercher, correspond, desaccords, evaluer, lireQuestion, phrasePresente, poidsPlausible, quantite } from '../site/pediatrie.js';

const med = (id) => MEDICAMENTS.find((m) => m.id === id);
const ids = (liste) => liste.map((x) => x.med.id);

test('amoxicilline à 90 mg/kg/j en 3 prises : la formule demandée par Thomas', () => {
  const s = med('amoxicilline').schemas.find((x) => x.titre.startsWith('Autres infections'));
  const c = calculer(s, 10);
  assert.deepEqual([c.dose, c.prises, c.jour, c.prise], [90, 3, 900, 300]);
  assert.equal(quantite(med('amoxicilline').formes[1], c.prise, { age: 12, poids: 10 }).texte, '6 mL');
  assert.ok(calculer(s, 10, { dose: 91 }).erreur);
  assert.ok(calculer(s, 10, { dose: NaN }).erreur);
});

test('plafonds et arrondi vers le bas', () => {
  const c = calculer(med('azithromycine').schemas[0], 30);
  assert.deepEqual([c.prise, c.plafonne], [500, true]);
  assert.equal(calculer(med('cefuroxime').schemas[0], 30, { dose: 15 }).prise, 250);
  const vogalene = calculer(med('metopimazine').schemas[0], 8.5);
  assert.equal(quantite(med('metopimazine').formes[0], vogalene.prise, { age: 9, poids: 8.5 }).texte, '2,8 mL');
  const suppo = quantite(med('metopimazine-suppo').formes[0], 8.5 / 3, { age: 9, poids: 8.5 });
  assert.deepEqual(suppo, { texte: '½ suppositoire', donne: 2.5 });
  // Tableau du RCP : 15 kg, 6 gouttes de tramadol ; 45 kg, 18 gouttes.
  for (const [poids, n] of [[15, 6], [20, 8], [30, 12], [45, 18]]) assert.equal(quantite(med('tramadol').formes[0], calculer(med('tramadol').schemas[0], poids).prise, { age: 60, poids }).texte, `${n} gouttes`);
});

test('exemples chiffrés des RCP retrouvés par le calcul', () => {
  const ml = (id, forme, poids, choix) => quantite(med(id).formes[forme], calculer(med(id).schemas.find((s) => !s.pour && !s.texte), poids, choix).prise, { age: 24, poids }).texte;
  assert.equal(ml('paracetamol', 0, 13), '8,1 mL'); // 8,13 mL
  assert.equal(ml('cefuroxime', 0, 14), '5,6 mL');
  assert.equal(ml('cefuroxime', 0, 14, { dose: 15 }), '8,4 mL');
  assert.equal(ml('betamethasone', 0, 25), '150 gouttes');
  assert.equal(ml('betamethasone', 0, 25, { dose: 0.3 }), '600 gouttes');
});

test('recherche inverse : antiémétique pour 9 mois et 8,5 kg', () => {
  const lu = lireQuestion('j\'ai un nourrisson de 9 mois, pour 8,5 kg, quel anti émétique est adapté');
  assert.deepEqual([lu.age, lu.poids, lu.besoin, lu.meds.length, lu.reste], [9, 8.5, 'vomissements', 0, '']);
  const { retenus, ecartes } = chercher(lu);
  assert.deepEqual(ids(retenus), ['metopimazine', 'metopimazine-suppo']);
  assert.ok(['domperidone', 'metoclopramide', 'ondansetron', 'dimenhydrinate'].every((id) => ids(ecartes).includes(id)));
});

test('lecture de l\'âge, du poids et du médicament', () => {
  const lu = (q) => { const r = lireQuestion(q); return [r.age, r.poids, r.besoin, r.meds.map((m) => m.id).join(), r.reste]; };
  assert.deepEqual(lu('Doliprane 2 ans et demi 13kg'), [30, 13, null, 'paracetamol,paracetamol-suppo', '']);
  assert.deepEqual(lu('amoxicilline 3 ans 14 kg otite'), [36, 14, 'otite', 'amoxicilline', '']);
  assert.deepEqual(lu('augmentin 3kg500 3 semaines')[1], 3.5);
  assert.deepEqual(lu('amoxicilline acide clavulanique')[3], 'amox-clav');
  assert.deepEqual(lu('levetiracetam 5 ans'), [60, null, null, '', 'levetiracetam']);
  assert.deepEqual(lu('antiémétiques')[2], 'vomissements');
  assert.deepEqual(lu('vogalène')[3], 'metopimazine,metopimazine-suppo,metopimazine-lyoc');
  assert.deepEqual(lu('dimenhydrinate')[3], 'dimenhydrinate');
});

test('bornes d\'âge et de poids', () => {
  const ok = (id, age, poids, besoin) => evaluer(med(id), { age, poids }, besoin).schemas.length;
  assert.equal(ok('ibuprofene', 2, 5), 0);
  assert.equal(ok('ibuprofene', 3, 6), 1);
  assert.equal(ok('domperidone', 144, 34), 0);
  assert.equal(ok('domperidone', 144, 35), 1);
  assert.equal(ok('amoxicilline', 30, 13, 'angine'), 0);
  assert.equal(ok('amoxicilline', 150, 39.95), 5);
  assert.equal(ok('amoxicilline', 150, 40), 0);
  assert.equal(ok('metopimazine', 40, 15), 1);
  assert.equal(ok('metopimazine', 40, 15.1), 1);
  assert.equal(ok('ivermectine', 30, 14), 0);
});

test('pas de chevauchement entre paliers', () => {
  for (const m of MEDICAMENTS) {
    for (const titre of new Set(m.schemas.map((s) => s.titre))) {
      const serie = m.schemas.filter((s) => s.titre === titre);
      const ages = [0, ...serie.flatMap((s) => s.age ?? [])].flatMap((a) => [a, a + 0.5]).filter((a) => a < 216);
      const poidsVus = [5, ...serie.flatMap((s) => [s.poidsMin, s.poidsPlus, s.poidsMax])].filter((x) => x != null).flatMap((x) => [x - 0.05, x, x + 0.05, x + 0.1]);
      for (const age of ages) for (const poids of poidsVus) {
        const n = serie.filter((s) => correspond(s, { age, poids })).length;
        assert.ok(n <= 1, `${m.id} : ${n} schémas à ${age} mois et ${poids} kg`);
      }
    }
  }
});

test('données complètes : source, besoins connus, dose proposée dans la fourchette', () => {
  const connus = new Set(BESOINS.map((b) => b.id));
  for (const m of MEDICAMENTS) {
    assert.ok(m.besoins.every((b) => connus.has(b)), m.id);
    assert.ok(m.exclu || m.schemas.length, m.id);
    for (const s of m.schemas) {
      assert.ok(s.ref || s.source, `${m.id} sans source`);
      assert.equal([s.texte, s.parJour, s.parPrise].filter(Boolean).length, 1, m.id);
      if (!s.texte) assert.ok(!calculer(s, 10).erreur && m.unite, m.id);
    }
  }
  for (const b of BESOINS) assert.ok(MEDICAMENTS.some((m) => m.besoins.includes(b.id)), b.id);
});

test('poids invraisemblable et phrase de RCP modifiée', () => {
  assert.ok(poidsPlausible(9, 8.5) && poidsPlausible(0, 3.2) && poidsPlausible(200, 60));
  assert.ok(!poidsPlausible(9, 85) && !poidsPlausible(108, 8.5));
  assert.ok(phrasePresente('Dose : 20 à 30 mg/kg/jour, l’enfant', "20 à 30 mg/kg/jour, l'enfant"));
  assert.ok(!phrasePresente('20 à 40 mg/kg/jour', '20 à 30 mg/kg/jour'));
});

test('doses croisées avec le Collège de pédiatrie et la SP2A', () => {
  const m = (id) => MEDICAMENTS.find((x) => x.id === id);
  const titres = (id, age, poids, besoin) => evaluer(m(id), { age, poids }, besoin).schemas.map((s) => s.texte ?? s.titre);
  assert.match(titres('salbutamol', 48, 16, 'asthme')[0], /^2 à 6 bouffées/);
  assert.match(titres('salbutamol', 72, 20, 'asthme')[0], /^4 à 10 bouffées/);
  assert.match(titres('salbutamol-neb', 48, 16, 'asthme')[0], /2,5 mg/);
  assert.match(titres('salbutamol-neb', 48, 16.5, 'asthme')[0], /5 mg/);
  // Pneumonie : 90 × 12 ÷ 3 = 360 mg.
  assert.equal(calculer(evaluer(m('amoxicilline'), { age: 24, poids: 12 }, 'antibiotique').schemas[0], 12).prise, 360);
  const [crise, ...autres] = evaluer(m('prednisolone'), { age: 120, poids: 30 }, 'asthme').schemas;
  assert.equal(autres.length, 0);
  assert.equal(calculer(crise, 30, { dose: 2 }).jour, 40);
  assert.deepEqual(titres('prednisolone', 120, 30, 'corticoide'), ['Traitement d\'attaque, fourchette du RCP']);
});

test('désaccords : autre source nommée, dose calculée, affichée seulement si elle diffère', () => {
  const d = (id, age, poids, besoin) => desaccords(evaluer(med(id), { age, poids }, besoin).schemas[0], { age, poids }, 'mg').map((x) => x.texte);
  assert.match(d('clarithromycine', 60, 12, 'angine')[0], /30 mg\/kg\/jour en 2 prises.*soit 180 mg par prise/);
  assert.match(d('clarithromycine', 100, 25, 'angine')[0], /soit 250 mg par prise/);
  assert.equal(d('cefpodoxime', 60, 18, 'angine').length, 0);
  assert.match(d('cefpodoxime', 120, 30, 'angine')[0], /soit 120 mg par prise/);
  assert.equal(d('amoxicilline', 12, 10, 'otite').length, 2);
  assert.equal(d('amoxicilline', 36, 14, 'otite').length, 1);
  assert.equal(evaluer(med('cefixime'), { age: 4, poids: 6 }).schemas.length, 1);
  for (const m of MEDICAMENTS) for (const s of m.schemas ?? []) for (const a of s.autres ?? []) assert.ok(a.cis || a.source?.lien, `${m.id} : autre source sans lien`);
});
