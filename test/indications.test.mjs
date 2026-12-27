import test from 'node:test';
import assert from 'node:assert/strict';
import { assembler, lireIndications, paragraphesHtml, phrasesEma } from '../scripts/indications.mjs';
import { lireParties } from '../scripts/ema.mjs';
import { chercherIndication, completerClasses, detailler, estIndication, preparerIndications, principes, situations } from '../site/indications.js';
import { SITUATIONS } from '../site/situations.js';
import { debutDeNom, parMotEntier } from '../site/search.js';

const item = (cis, nom, voie, ...substances) => ({ cis, nom, voies: [voie], etat: 'Commercialisée', conditions: [], dispos: [], substances: substances.map((s) => [s, '']) });
const items = [
  item('1', 'POLYDEXA', 'auriculaire', 'NÉOMYCINE (SULFATE DE)', 'POLYMYXINE B (SULFATE DE)', 'DEXAMÉTHASONE (MÉTASULFOBENZOATE SODIQUE DE)'),
  item('2', 'CILOXADEX', 'auriculaire', 'DEXAMÉTHASONE', 'CIPROFLOXACINE', 'CHLORHYDRATE DE CIPROFLOXACINE'),
  item('3', 'OFLOCET', 'auriculaire', 'OFLOXACINE'),
  item('4', 'AMOXICILLINE X', 'orale', 'AMOXICILLINE TRIHYDRATÉE', 'AMOXICILLINE'),
  item('5', 'AUGMENTIN', 'orale', 'AMOXICILLINE', 'CLAVULANATE DE POTASSIUM', 'ACIDE CLAVULANIQUE'),
  item('6', 'ELIQUIS', 'orale', 'APIXABAN'),
  item('7', 'RAMIPRIL X', 'orale', 'RAMIPRIL'),
];
const lus = new Map([
  ['1', { atc: 'S02CA06', classe: '', phrases: ['Traitement local des otites externes d’origine bactérienne à tympan fermé. Ce médicament ne doit jamais être utilisé en cas de perforation tympanique.'] }],
  ['2', { atc: 'S02CA06', classe: '', phrases: ['Otorrhées sur aérateurs trans-tympaniques', 'Otites aiguës externes'] }],
  ['3', { atc: 'S02AA16', classe: '', phrases: ['Traitement local des otorrhées purulentes :', 'sur otites chroniques non ostéitiques à tympan ouvert.', 'Remarque : aucune étude n\'a été menée dans l\'otite externe.'] }],
  ['6', { atc: 'B01AF02', classe: '', phrases: ['Prévention des AVC chez les patients présentant un ou plusieurs facteurs de risque tels que : hypertension artérielle, diabète.'] }],
  ['7', { atc: '', classe: '', phrases: ['Traitement de l\'hypertension artérielle.'] }],
]);
const ind = preparerIndications(assembler(lus));
const groupes = (id) => detailler(ind, items, SITUATIONS.find((s) => s.id === id)).groupes.map((g) => g.lignes.flatMap((l) => l.items.map((i) => i.nom)));

test('rubrique 4.1 lue dans le HTML, avec entités et police Symbol', () => {
  const html = '<p class="AmmAnnexeTitre2">4.1. Indications th&eacute;rapeutiques</p><p><span style="font-family:Symbol">·</span> Otite chez l&#8217;enfant <span style=\'font-family:Symbol\'>³</span> 2 ans</p>'
    + '<p>Il convient de tenir compte des recommandations officielles.</p><p>4.2. Posologie et mode d\'administration</p><p>Classe pharmacothérapeutique : Médicaments otologiques, code ATC : S02CA06</p>';
  assert.deepEqual(lireIndications(paragraphesHtml(html)), { phrases: ['Otite chez l’enfant ≥ 2 ans'], atc: 'S02CA06', classe: 'Médicaments otologiques' });
  assert.deepEqual(lireIndications(['Sans rubrique']).phrases, []);
});
test('rubrique 4.1 des RCP européens', () => {
  const rcp = ['1. DÉNOMINATION DU MÉDICAMENT', 'X 5 mg', '2. COMPOSITION', '4.1 Indications thérapeutiques', 'X est indiqué dans', 'le diabète.', '', '• Autre usage', '4.2 Posologie', 'a', '4.3 Contre-indications', 'b', '4.4 Mises en garde', 'c', '4.5 Interactions', 'd'].join('\n');
  assert.deepEqual(phrasesEma(lireParties(rcp)[0].rubriques['4.1']), ['X est indiqué dans le diabète.', 'Autre usage']);
});
test('substances sans leur sel, une seule fois', () => {
  assert.deepEqual(principes(items[1]).map((p) => p.nom), ['ciprofloxacine', 'dexaméthasone']);
  assert.deepEqual(principes(items[4]).map((p) => p.nom), ['acide clavulanique', 'amoxicilline']);
  assert.deepEqual(principes(item('9', '', '', 'BISOPROLOL (FUMARATE ACIDE DE)')).map((p) => p.nom), ['bisoprolol']);
  assert.deepEqual(principes(item('9', '', '', 'FUSIDIQUE (ACIDE)')).map((p) => p.nom), ['acide fusidique']);
});
test('otite externe : aminoside réservé au tympan fermé, quinolones à part', () => {
  assert.deepEqual(groupes('otite-externe'), [['POLYDEXA'], ['CILOXADEX'], ['OFLOCET'], []]);
});
test('aucun aminoside dans un groupe « tympan ouvert »', () => {
  for (const g of SITUATIONS.flatMap((s) => s.groupes).filter((x) => /tympan ouvert/i.test(x.titre))) {
    assert.ok(g.filtres.every((f) => (f.dci ?? f.parmi).every((d) => !/mycine|framycetine/.test(d) || d === 'rifamycine')));
  }
});
test('amoxicilline seule et avec acide clavulanique ne se mélangent pas', () => {
  assert.deepEqual(groupes('sinusite').slice(0, 2), [['AMOXICILLINE X'], ['AUGMENTIN']]);
});
test('une phrase négative ou un facteur de risque ne compte pas comme indication', () => {
  const noms = (q) => chercherIndication(ind, items, q).flatMap((g) => g.lignes.flatMap((l) => l.items.map((i) => i.nom))).sort();
  assert.deepEqual(noms('otite externe'), ['CILOXADEX', 'POLYDEXA']);
  assert.deepEqual(noms('hypertension artérielle'), ['RAMIPRIL X']);
  assert.deepEqual(noms('perforation tympanique'), []);
});
test('situations trouvées par nom, synonyme ou début de mot', () => {
  const noms = (q) => situations(q).trouvees.map((s) => s.id);
  assert.deepEqual(noms('HTA'), ['hta']);
  assert.deepEqual(noms('otites externes'), ['otite-externe']);
  assert.deepEqual(noms('otite'), ['otite-externe', 'otite-moyenne']);
  assert.deepEqual(noms('doliprane'), []);
  assert.deepEqual(noms(''), []);
  assert.deepEqual(['gale', 'ic', 'amoxicilline', 'otite'].map(estIndication), [true, true, false, false]);
});
test('classe reprise d\'une spécialité de mêmes substances quand le RCP n\'a pas de code', () => {
  const deux = [item('a', 'A', 'orale', 'RAMIPRIL'), item('b', 'B', 'orale', 'RAMIPRIL')];
  const i = preparerIndications({ phrases: ['x'], atc: {}, medicaments: { a: ['', 0], b: ['C09AA05', 0] } });
  completerClasses(i, deux);
  assert.equal(i.parCis.get('a').atc, 'C09AA05');
});
test('chaque situation a des sources, des mots cherchés et des filtres utilisables', () => {
  assert.equal(new Set(SITUATIONS.map((s) => s.id)).size, SITUATIONS.length);
  for (const s of SITUATIONS) {
    assert.ok(s.sources.length && s.mots.length && s.groupes.length, s.id);
    for (const f of s.groupes.flatMap((g) => g.filtres)) {
      assert.ok(f.atc || f.dci || f.parmi || f.voies, s.id);
      // Une majuscule ou un accent ne correspondrait jamais au texte normalisé.
      for (const v of [...f.dci ?? [], ...f.parmi ?? [], ...f.voies ?? []]) assert.match(v, /^[a-z0-9 ]+$/);
    }
  }
});
test('« HTA » n\'est pas un mot de naphtaline, « amoxi » commence un nom', () => {
  const m = { nomNorm: 'naphtaline 5 %', subNorm: 'naphtaline', substances: [['NAPHTALINE', '']] };
  assert.equal(parMotEntier(m, 'hta'), false);
  assert.equal(debutDeNom([m], 'naph'), true);
  assert.equal(debutDeNom([m], 'taline'), false);
  const a = { nomNorm: 'amoxicilline almus 1 g, comprime', substances: [['AMOXICILLINE', '']] };
  assert.equal(debutDeNom([a], 'amoxicilline 1 g'), true);
});
