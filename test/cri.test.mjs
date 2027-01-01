import test from 'node:test';
import assert from 'node:assert/strict';
import { FICHES_CRI, fichesCri } from '../site/cri.js';

const classes = (...noms) => fichesCri({ substances: noms.map((n) => [n, '']) }).map((f) => f.classe);

test('CRI : la classe est trouvée par la substance', () => {
  assert.deepEqual(classes('CERTOLIZUMAB PÉGOL'), ['anti-TNF']);
  assert.deepEqual(classes('SÉCUKINUMAB'), ['anti-IL17']);
  assert.deepEqual(classes('MÉTHOTREXATE SODIQUE'), ['méthotrexate']);
  assert.deepEqual(classes('SULFATE D\'HYDROXYCHLOROQUINE'), ['hydroxychloroquine']);
  assert.deepEqual(classes('PARACÉTAMOL'), []);
  assert.deepEqual(classes('UPADACITINIB'), []); // pas dans la fiche anti-JAK de 2018
});

test('CRI : une substance par classe, fiches datées, recommandations plus récentes signalées', () => {
  const toutes = FICHES_CRI.flatMap((f) => f.substances);
  assert.equal(new Set(toutes).size, toutes.length);
  for (const f of FICHES_CRI) {
    assert.match(f.date, /20\d\d$/);
    assert.ok(f.url.startsWith('https://cri-net.com/'));
    assert.ok(f.points.some(([t]) => t === 'Pendant la grossesse') && f.points.some(([t]) => t === 'Allaitement'));
    assert.equal(Boolean(f.depuis), Number(f.date.slice(-4)) < 2025, f.classe);
  }
});
