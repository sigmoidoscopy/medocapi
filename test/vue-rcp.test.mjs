import test from 'node:test';
import assert from 'node:assert/strict';
import { blocsPdf } from '../site/vue-rcp.js';

test('texte de PDF : paragraphes recollés, intertitres et puces à la ligne, tableaux intacts', () => {
  const texte = ['Posologie', 'La dose initiale recommandée est de 10 mg par jour, à prendre', 'pendant ou en dehors des repas.', '',
    '•    5 mg le matin', '•    10 mg le soir', '', 'Clairance        Dose', '< 30             5 mg'].join('\n');
  assert.deepEqual(blocsPdf(texte), [
    { tableau: false, texte: 'Posologie\nLa dose initiale recommandée est de 10 mg par jour, à prendre pendant ou en dehors des repas.' },
    { tableau: false, texte: '•    5 mg le matin\n•    10 mg le soir' },
    { tableau: true, texte: 'Clairance        Dose\n< 30             5 mg' },
  ]);
});
