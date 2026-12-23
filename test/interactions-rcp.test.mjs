import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireEma } from '../scripts/ema.mjs';
import { preparer } from '../site/interactions.js';
import { citations, lireRcp, niveauRcp, signature, termes } from '../site/interactions-rcp.js';

const ref = preparer(JSON.parse(readFileSync(new URL('../site/interactions.json', import.meta.url))));
const med = (...substances) => ({ substances: substances.map((s) => [s, '']) });
const rcp = lireRcp([
  { texte: '4.3. Contre-indications', titre: true },
  { texte: 'Hypersensibilité à l\'oméprazole.' },
  { texte: 'Association avec le millepertuis.' },
  { texte: '4.4. Mises en garde', titre: true },
  { texte: 'La digoxine n\'est pas dans la bonne rubrique.' },
  { texte: '4.5. Interactions avec d\'autres médicaments', titre: true },
  { texte: 'Associations déconseillées', titre: true },
  { texte: '+ Méthotrexate', titre: true },
  { texte: 'Risque de toxicité.' },
  { texte: 'Surveiller.' },
  { texte: '+ Anti-inflammatoires', titre: true },
  { texte: 'Réduction de l\'effet antihypertenseur.' },
  { texte: 'Associations à prendre en compte', titre: true },
  { texte: 'Les IPP et les antagonistes du calcium peuvent interagir.' },
  { texte: '4.6. Grossesse', titre: true },
  { texte: 'Paracétamol possible.' },
  { texte: '5.1. Propriétés', titre: true },
  { texte: 'Classe pharmacothérapeutique : antiépileptiques, code ATC : N03AX14.' },
]);
const cite = (substance, atc) => citations(rcp, termes(ref, med(substance), atc));

test('garde les rubriques 4.3 et 4.5 et le code ATC', () => {
  assert.equal(rcp.atc, 'N03AX14');
  assert.equal(rcp.contreIndications.length, 2);
  assert.deepEqual(cite('DIGOXINE'), []);
  assert.deepEqual(cite('PARACÉTAMOL'), []);
});
test('cite la substance avec son niveau, son titre et toute la conduite à tenir', () => {
  assert.deepEqual(cite('MÉTHOTREXATE DISODIQUE'), [{ niveau: 'AD', titre: '+ Méthotrexate', texte: 'Risque de toxicité.\nSurveiller.', rubrique: '4.5', par: 'substance' }]);
  assert.equal(cite('MILLEPERTUIS (EXTRAIT SEC DE)')[0].rubrique, '4.3');
});
test('à défaut, cite la classe donnée par le code ATC ; une hypersensibilité n\'est pas une association', () => {
  const [c, ...reste] = cite('OMÉPRAZOLE', 'A02BC01');
  assert.deepEqual([c.niveau, c.par, reste.length], ['PC', 'classe', 0]);
  assert.deepEqual(cite('CARBONATE DE CALCIUM'), []);
});
test('sous un titre « + X », la classe citée dans le texte n\'est pas le partenaire', () => {
  assert.deepEqual(cite('BISOPROLOL', 'C07AB07'), []);
});
test('le niveau ne déborde pas sur un titre qui sort de la liste des associations', () => {
  const r = lireRcp([
    { texte: '4.5. Interactions', titre: true, rang: 5 },
    { texte: 'Associations contre-indiquées', titre: true, rang: 6 },
    { texte: '+ Millepertuis', titre: true, rang: 6 }, { texte: 'Risque.' },
    { texte: 'Études conduites avec d\'autres médicaments', titre: true, rang: 6 }, { texte: 'Aucune interaction avec la cétirizine.' },
  ]);
  const niveau = (s) => citations(r, termes(ref, med(s)))[0].niveau;
  assert.equal(niveau('MILLEPERTUIS'), 'CI');
  assert.equal(niveau('CÉTIRIZINE'), '');
});
test('un paragraphe mis en forme de titre n\'est pas perdu', () => {
  const r = lireRcp([
    { texte: '4.5. Interactions', titre: true, rang: 5 },
    { texte: 'Lors de l\'association avec le métoclopramide, une diminution significative (environ 50 %) des concentrations plasmatiques a été observée.', titre: true, rang: 6 },
    { texte: 'Amiodarone et produits de contraste iodés :', titre: true, rang: 6 },
    { texte: 'En raison de leur teneur élevée en iode, ces produits peuvent provoquer une hyperthyroïdie ou une hypothyroïdie.', titre: true, rang: 6 },
    { texte: 'Associations à prendre en compte', titre: true, rang: 6 },
    { texte: '+ Fentanyl : un cas mortel d\'intoxication due à une interaction possible a été rapporté.' },
    { texte: '+ Autres analgésiques morphiniques agonistes (codéine, morphine, tramadol)' },
    { texte: '+ Losartan' }, { texte: 'Risque.' },
  ]);
  const premier = (s) => citations(r, termes(ref, med(s)))[0];
  assert.match(premier('MÉTOCLOPRAMIDE').texte, /environ 50 %/);
  assert.match(premier('AMIODARONE').texte, /^En raison de leur teneur/);
  assert.deepEqual([premier('FENTANYL').titre, premier('FENTANYL').niveau], ['+ Fentanyl', 'PC']);
  assert.match(premier('FENTANYL').texte, /^un cas mortel/);
  assert.equal(premier('TRAMADOL').niveau, 'PC');
  assert.equal(premier('LOSARTAN').texte, 'Risque.');
});
test('le niveau d\'un titre ne vaut pas pour le médicament qu\'il excepte', () => {
  const r = lireRcp([
    { texte: '4.5. Interactions', titre: true }, { texte: 'Associations contre-indiquées', titre: true },
    { texte: '+ Torsadogènes (sauf antiparasitaires, neuroleptiques et méthadone, voir « Associations déconseillées »)' }, { texte: 'Risque majoré.' },
    { texte: 'Associations déconseillées', titre: true }, { texte: '+ Méthadone' }, { texte: 'Risque majoré.' },
  ]);
  assert.equal(niveauRcp(citations(r, termes(ref, med('MÉTHADONE')))).niveau, 'AD');
});
test('un médicament homéopathique n\'est pas cherché', () => {
  assert.equal(termes(ref, med('BELLADONNA POUR PRÉPARATIONS HOMÉOPATHIQUES')), null);
});
test('mêmes substances, quel que soit le sel', () => {
  assert.equal(signature(ref, med('BÉSILATE D\'AMLODIPINE')), signature(ref, med('AMLODIPINE')));
  assert.equal(signature(ref, med('CHLORHYDRATE DE MÉMANTINE')), signature(ref, med('MÉMANTINE')));
  assert.notEqual(signature(ref, med('MÉMANTINE')), signature(ref, med('LÉVÉTIRACÉTAM')));
});
test('RCP européen : rubriques, intertitres, sauts de page', () => {
  const blocs = lireEma(['4.3   Contre-indications', '', 'Hypersensibilité à la substance active.', '', '4.4   Mises en garde', 'x',
    '4.5   Interactions avec d’autres médicaments et autres formes d’interactions', '', 'Méthotrexate',
    'L’administration concomitante de ce médicament et de méthotrexate augmente la', 'concentration du', '', '                 12', '\f', 'méthotrexate dans le sang.', '',
    '4.6   Fertilité', 'y', 'Classe : z, code ATC : A10BJ06'].join('\n'));
  const lu = lireRcp(blocs);
  assert.equal(lu.atc, 'A10BJ06');
  assert.deepEqual(citations(lu, termes(ref, med('MÉTHOTREXATE')))[0], { niveau: '', titre: 'Méthotrexate', rubrique: '4.5', par: 'substance',
    texte: 'L’administration concomitante de ce médicament et de méthotrexate augmente la concentration du méthotrexate dans le sang.' });
  assert.equal(lireEma('rien'), null);
});
test('niveau écrit dans une phrase qui nomme l\'autre médicament', () => {
  const dit = (texte, substance, { atc, titre, rubrique = '4.5', ...options } = {}) => {
    const r = lireRcp([{ texte: `${rubrique}. Rubrique`, titre: true }, ...(titre ? [{ texte: titre, titre: true }] : []), { texte }]);
    const [c] = citations(r, termes(ref, med(substance), atc), options);
    return c?.niveau ? c.niveau + (c.cas ? '*' : '') : '';
  };
  assert.equal(dit('Par mesure de précaution, l\'association d\'oméprazole doit être déconseillée.', 'OMÉPRAZOLE'), 'AD');
  assert.equal(dit('L\'administration concomitante de simvastatine est contre-indiquée.', 'SIMVASTATINE'), 'CI');
  assert.equal(dit('L\'administration concomitante de simvastatine n\'est pas contre-indiquée.', 'SIMVASTATINE'), '');
  assert.equal(dit('L\'association à des doses de simvastatine supérieures à 40 mg n\'est pas recommandée.', 'SIMVASTATINE'), 'AD*');
  assert.equal(dit('Aucun ajustement de dose n\'est recommandé avec la simvastatine.', 'SIMVASTATINE'), '');
  assert.equal(dit('Un ajustement de la dose n\'est pas recommandé en association avec la simvastatine.', 'SIMVASTATINE'), '');
  assert.equal(dit('Association avec la colchicine.', 'COLCHICINE', { rubrique: '4.3' }), 'CI');
  assert.equal(dit('Antécédents d\'asthme déclenché par l\'association avec la colchicine.', 'COLCHICINE', { rubrique: '4.3' }), '');
  assert.equal(dit('Association aux antiarythmiques autres que l\'amiodarone.', 'AMIODARONE', { rubrique: '4.3' }), '');
  assert.equal(dit('Association avec sacubitril/valsartan.', 'VALSARTAN', { rubrique: '4.3' }), '');
  assert.equal(dit('Cette association est contre-indiquée.', 'MÉTHOTREXATE', { titre: '+ Méthotrexate' }), 'CI');
  assert.equal(dit('L\'association aux IPP est déconseillée.', 'OMÉPRAZOLE', { atc: 'A02BC01' }), '');
  assert.equal(dit('L\'association de simvastatine est contre-indiquée.', 'SIMVASTATINE', { communes: true }), '');
});
test('niveau d\'une paire : le plus grave, sans tenir compte des passages sur la classe', () => {
  const p = (niveau, par, cas) => ({ niveau, par, cas });
  assert.deepEqual(niveauRcp([p('AD', 'substance', false), p('CI', 'substance', true), p('CI', 'classe', false)]), { niveau: 'CI', cas: true });
  assert.equal(niveauRcp([p('CI', 'classe', false), p('', 'substance')]), null);
});
