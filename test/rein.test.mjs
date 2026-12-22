import test from 'node:test';
import assert from 'node:assert/strict';
import { lireParties } from '../scripts/ema.mjs';
import { choisirParties, cockcroft, lireRein, passagesRein, rubriquesRein, unitesTexte } from '../site/rein.js';

const p = (texte) => ({ texte });
const t = (texte, rang = 6) => ({ texte, titre: true, rang });
const tab = (texte) => ({ texte, tableau: true });
const textes = (extraits) => extraits.map((e) => e.unites.map((u) => u.texte));

test('garde tout le passage sous un titre rénal, tableau et notes compris', () => {
  const [e, ...reste] = passagesRein([
    p('Adultes : 300 mg par jour.'), t('Insuffisance rénale'), p('Réduire la dose.'), t('Adultes'), p('Une prise par jour.'),
    tab('30-60 | 150 mg'), p('* En deux prises.'), t('Insuffisance hépatique'), p('Aucune adaptation.')]);
  assert.equal(reste.length, 0);
  assert.deepEqual(e.unites.map((u) => u.texte), ['Insuffisance rénale', 'Réduire la dose.', 'Adultes', 'Une prise par jour.', '30-60 | 150 mg', '* En deux prises.']);
});
test('un tableau rénal hors section garde sa légende et ses notes', () => {
  assert.deepEqual(textes(passagesRein([p('Autre chose.'), p('Doses :'), tab('Clairance de la créatinine | Dose'), p('a Dose par jour.'), p('Prendre à jeun.')])),
    [['Doses :', 'Clairance de la créatinine | Dose', 'a Dose par jour.']]);
});
test('un titre sur la fonction rénale normale n\'ouvre pas de passage', () => {
  assert.deepEqual(passagesRein([t('Adultes dont la fonction rénale est normale'), p('1 g par jour.')]), []);
});
test('un tableau de PDF n\'est jamais recollé en phrases, même si peu de lignes ont deux colonnes', () => {
  const [u, ...reste] = unitesTexte(' Patients présentant une insuffisance rénale\n                                   La dose est\n modérée\n                                   de 300 mg\n Autres patients\n sans risque\n connu');
  assert.equal(reste.length, 0);
  assert.ok(u.tableau && u.brut.includes('\n'));
});
test('« surrénale » n\'est pas « rénale »', () => {
  assert.deepEqual(passagesRein([p('Insuffisance surrénale.')]), []);
});
test('une puce garde sa phrase d\'introduction', () => {
  assert.deepEqual(textes(passagesRein([p('Contre-indiqué en cas de :'), p('• grossesse,'), p('• insuffisance rénale sévère.')], { liste: true })),
    [['Contre-indiqué en cas de :'], ['• insuffisance rénale sévère.']]);
});
test('distingue une rubrique lue sans passage et une rubrique non lue', () => {
  const r = lireRein(rubriquesRein([t('4.2. Posologie et mode d\'administration', 5), p('Un comprimé par jour.'), t('4.3. Contre-indications', 5), t('4.4. Mises en garde', 5), p('Prudence.')]));
  assert.deepEqual(r.posologie, []);
  assert.equal(r.contreIndications, null);
});

const rcp = (nom, dose) => `1.    DÉNOMINATION DU MÉDICAMENT

${nom}

2.    COMPOSITION QUALITATIVE ET QUANTITATIVE

4.2   Posologie et mode d’administration

Insuffisance rénale
La dose est réduite chez les patients dont la clairance est basse, comme indiqué dans
                                     4
\fle tableau.

 Clairance (mL/min)      Dose
 < 30                    ${dose}
   25

4.3   Contre-indications
Hypersensibilité.
4.4   Mises en garde spéciales et précautions d’emploi
Prudence.
4.5   Interactions avec d’autres médicaments
Aucune.
`;
test('PDF européen : une partie par dosage, textes identiques regroupés, étiquetage ignoré', () => {
  const parties = lireParties(`${rcp('Exemplo 5 mg comprimés', '1 mg')}${rcp('Exemplo 10 mg comprimés', '1 mg')}${rcp('Exemplo 0,5 mg comprimés', '9 mg')}1.    DÉNOMINATION DU MÉDICAMENT\nExemplo 5 mg\n`);
  assert.deepEqual(parties.map((x) => x.nom), ['Exemplo 5 mg comprimés ; Exemplo 10 mg comprimés', 'Exemplo 0,5 mg comprimés']);
  const { propres, autres } = choisirParties(parties, 'EXEMPLO 5 mg, comprimé');
  assert.deepEqual([propres.length, autres.length, propres[0]], [1, 1, parties[0]]);
  assert.equal(choisirParties(parties, 'EXEMPLO 7 mg').propres.length, 2);
  const unites = unitesTexte(parties[0].rubriques['4.2']);
  assert.deepEqual(unites.map((u) => !!u.tableau), [false, false, true]);
  assert.match(unites[1].texte, /indiqué dans le tableau\.$/);
  assert.match(unites[2].brut, /< 30 {10,}1 mg\n {3}25/); // un nombre seul dans un tableau n'est pas un numéro de page
});
test('Cockcroft et Gault', () => {
  assert.equal(Math.round(cockcroft({ age: 80, poids: 60, creatinine: 100, femme: true })), 37);
  assert.equal(Math.round(cockcroft({ age: 80, poids: 60, creatinine: 100, femme: false })), 44);
  assert.equal(cockcroft({ age: 80, poids: 60, creatinine: 10, femme: true }), null); // mg/L saisi en µmol/L
  assert.equal(cockcroft({ age: NaN, poids: 60, creatinine: 100 }), null);
});
