import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { preparer } from '../site/interactions.js';
import { AVIS, PREUVES, complementDanois, preparerDanemark } from '../site/danemark.js';
import { comparer, lireExtrait } from '../scripts/verifier-danemark.mjs';

const lire = (f) => JSON.parse(readFileSync(new URL(`../site/${f}`, import.meta.url)));
const ref = preparer(lire('interactions.json'));
const donnees = lire('danemark.json');
const danemark = preparerDanemark(donnees);
const med = (nom, ...substances) => ({ cis: nom, nom, voies: ['orale'], substances: substances.map((s) => [s, '']) });
const chercher = (items, connue = () => false) => complementDanois(ref, danemark, items, connue);

test('trouve une paire dans les deux sens, malgré le sel', () => {
  const a = med('A', 'CHLORHYDRATE D\'AMIODARONE');
  const r = med('R', 'RIVAROXABAN');
  for (const items of [[a, r], [r, a]]) {
    const [i, ...reste] = chercher(items);
    assert.equal(reste.length, 0);
    assert.equal(i.avis, 'precautions');
    assert.match(i.effet, /rivaroxaban/);
    assert.deepEqual([i.x, i.y], items);
  }
});
test('se tait quand une source française parle déjà de la paire, ou sans paire connue', () => {
  const items = [med('A', 'AMIODARONE'), med('R', 'RIVAROXABAN')];
  assert.deepEqual(chercher(items, (x, y) => x === items[0] && y === items[1]), []);
  assert.deepEqual(chercher([med('P', 'PARACÉTAMOL'), med('R', 'RIVAROXABAN')]), []);
  assert.deepEqual(chercher([med('H', 'AMIODARONE POUR PRÉPARATIONS HOMÉOPATHIQUES'), items[1]]), []);
});
test('relie les noms danois aux écritures françaises', () => {
  const cas = [['HYDROXYDE D\'ALUMINIUM', 'CHLORHYDRATE DE SOTALOL'], ['HÉPARINE SODIQUE', 'AMIODARONE'],
    ['MYCOPHÉNOLATE MOFÉTIL', 'SIROLIMUS'], ['SULFATE FERREUX', 'CAPTOPRIL']];
  for (const [a, b] of cas) assert.equal(chercher([med('A', a), med('B', b)]).length, 1, `${a} + ${b}`);
});
test('les plus stricts d\'abord', () => {
  const r = chercher([med('T', 'TERBINAFINE'), med('P', 'PAROXÉTINE'), med('C', 'CLOMIPRAMINE')]);
  assert.deepEqual(r.map((i) => i.avis), ['eviter', 'precautions']);
});
test('le fichier est complet et sans doublon', () => {
  assert.equal(danemark.size, donnees.interactions.flatMap((i) => i.paires).length);
  for (const i of donnees.interactions) {
    assert.ok(AVIS[i.avis] && PREUVES[i.preuves] && i.effet && i.danois.texte, i.paires[0].join(' + '));
    assert.equal(i.paires.length, i.danois.noms.length);
    assert.equal(!i.conduite, !i.danois.conduite, i.paires[0].join(' + '));
    assert.match(i.date, /^\d{4}-\d\d-\d\d$/);
  }
});
test('repère les fiches danoises qui ont changé', () => {
  const xml = (texte) => `<STOFFER><STOF><ID_Stof>1</ID_Stof><Navn>a</Navn></STOF><STOF><ID_Stof>2</ID_Stof><Navn>b</Navn></STOF></STOFFER>
<REKOMMANDATIONER><REKOMMANDATION><ID_Rekommandation>r</ID_Rekommandation><Tekst>Kombinationen b&#248;r undg&#229;s.</Tekst></REKOMMANDATION></REKOMMANDATIONER>
<DOKUMENTATIONSGRADER><DOKUMENTATIONSGRAD><ID_Dokumentationsgrad>d</ID_Dokumentationsgrad><Navn>dokumenteret</Navn></DOKUMENTATIONSGRAD></DOKUMENTATIONSGRADER>
<NIVEAU3ER><NIVEAU3><ID_Stof1>2</ID_Stof1><ID_Stof2>1</ID_Stof2><ID_Rekommandation>r</ID_Rekommandation><ID_Dokumentationsgrad>d</ID_Dokumentationsgrad>
<Tekst><![CDATA[<b>${texte}</b>]]></Tekst><Rekommandationstekst></Rekommandationstekst></NIVEAU3></NIVEAU3ER>`;
  const fiche = (...noms) => ({ avis: 'eviter', preuves: 'bonne', danois: { noms: [noms], texte: 'Øger', conduite: '' } });
  const d = { interactions: [fiche('a', 'b')] };
  assert.deepEqual(comparer(d, lireExtrait(xml('&#216;ger'))), []);
  assert.deepEqual(comparer(d, lireExtrait(xml('Nedsætter'))), [{ noms: ['a', 'b'], change: ['texte : Nedsætter'] }]);
  assert.deepEqual(comparer({ interactions: [fiche('a', 'c')] }, lireExtrait(xml('x')))[0].change, ['disparue']);
});
