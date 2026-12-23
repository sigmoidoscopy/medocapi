import test from 'node:test';
import assert from 'node:assert/strict';
import { resumerGrossesse } from '../site/resume-grossesse.js';

const t = (texte) => ({ texte, titre: true });
const p = (texte) => ({ texte });
const rcp = (grossesse, allaitement = 'Aucune donnée.', ci = []) => resumerGrossesse({
  '4.3': ci.map(p), '4.6': [t('Grossesse'), ...[grossesse].flat(), t('Allaitement'), p(allaitement)].map((u) => (typeof u === 'string' ? p(u) : u)),
});
const niveau = (...a) => rcp(...a).grossesse?.niveau ?? null;
const lait = (texte) => rcp('Aucune donnée.', texte).allaitement?.niveau ?? null;

test('grossesse : du plus strict au plus permissif', () => {
  assert.equal(niveau('X est contre-indiqué pendant la grossesse.'), 'ci');
  assert.equal(niveau('X BIOGARAN est contre-indiqué pendant la grossesse.'), 'ci'); // « …n est contre-indiqué » n'est pas une négation
  assert.equal(niveau('X n\'est pas contre-indiqué pendant la grossesse.'), 'possible');
  assert.equal(niveau('X est contre-indiqué aux 2ème et 3ème trimestres de la grossesse.'), 'ciTerme');
  assert.equal(niveau('X ne doit pas être utilisé pendant la grossesse.'), 'deconseille');
  assert.equal(niveau('X ne doit pas être utilisé pendant la grossesse sauf nécessité absolue.'), 'deconseilleSauf');
  assert.equal(niveau('L\'utilisation ne doit être envisagée au cours de la grossesse que si nécessaire.'), 'condition');
  assert.equal(niveau('Il est préférable de ne pas utiliser X pendant la grossesse.'), 'eviter');
  assert.equal(niveau('X peut être utilisé pendant la grossesse si besoin.'), 'possible');
});

test('grossesse : pas d\'étiquette quand le RCP ne conclut pas', () => {
  assert.equal(niveau('Le traitement ne doit pas être interrompu pendant la grossesse.'), null);
  assert.equal(niveau('Un retard de croissance intra-utérin est possible.'), null);
  assert.equal(niveau('Un arrêt brutal du traitement doit être évité pendant la grossesse.'), null);
  assert.deepEqual(resumerGrossesse({}), { grossesse: null, allaitement: null, contraception: [], lue: false });
});

test('le plus strict donne l\'étiquette, les autres conclusions restent citées avec leur trimestre', () => {
  const r = rcp([t('Premier trimestre'), 'X peut être utilisé.', t('Troisième trimestre'), 'X est contre-indiqué.']).grossesse;
  assert.equal(r.niveau, 'ciTerme');
  assert.deepEqual(r.citations.map((c) => c.contexte), ['Troisième trimestre', 'Premier trimestre']);
});

test('contre-indications (4.3) : générale, ou limitée à un cas', () => {
  assert.equal(niveau('Aucune donnée.', undefined, ['• Femmes enceintes ou allaitantes (voir rubrique 4.6).']), 'ci');
  assert.equal(niveau('Aucune donnée.', undefined, ['• Hystérosalpingographie en cas de grossesse.']), 'ciCas');
  assert.equal(niveau('Aucune donnée.', undefined, ['• Enfant de moins de 6 semaines (voir rubrique 4.6, Grossesse).']), null);
});

test('allaitement', () => {
  assert.equal(lait('L\'allaitement doit être interrompu pendant le traitement.'), 'arret');
  assert.equal(lait('Une décision doit être prise soit d\'interrompre l\'allaitement soit d\'interrompre le traitement.'), 'decision');
  assert.equal(lait('Interrompre l\'allaitement en cas de diarrhée chez le nourrisson.'), 'arretSi');
  assert.equal(lait('L\'allaitement est possible.'), 'possible');
});

test('contraception demandée par le RCP, distincte de la grossesse', () => {
  const r = rcp('Les femmes en âge de procréer doivent utiliser une contraception efficace et éviter toute grossesse.');
  assert.equal(r.grossesse, null);
  assert.equal(r.contraception.length, 1);
});

test('phrases qui ne parlent pas de la prise du médicament', () => {
  assert.equal(niveau('L\'administration de vaccins vivants aux nourrissons exposés in utero n\'est pas recommandée pendant douze mois.'), null);
  assert.equal(niveau('Il peut être utilisé avec des tératogènes connus, qui sont contre-indiqués pendant la grossesse.'), null);
  assert.equal(lait('Il est recommandé d\'éviter tout contact étroit entre la patiente et l\'enfant.'), null);
  assert.equal(niveau('Ce vaccin est contre-indiqué pendant la grossesse.'), 'ci');
});
